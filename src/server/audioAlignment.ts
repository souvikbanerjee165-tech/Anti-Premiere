import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { SpeechSegment, VideoLanguage, WordTiming } from '../shared/schema';
import { findRemotionFfmpeg } from './remotionRunner';

const execFileAsync = promisify(execFile);

export interface VoiceoverAlignmentResult {
  mode: 'whisper_exact' | 'ffmpeg_energy';
  durationSec: number;
  speechSegments: SpeechSegment[];
  pauses: Array<{ startSec: number; endSec: number; durationSec: number }>;
  emphasisPoints: number[];
  wordTimings: WordTiming[];
  transcript?: string;
}

const WINDOW_SEC = 0.05; // 50ms RMS energy resolution
const SAMPLE_RATE = 16000;

function findWavDataChunk(wavBuf: Buffer): { offset: number; length: number } {
  let pos = 12; // Skip "RIFF" + size + "WAVE"
  while (pos + 8 <= wavBuf.length) {
    const id = wavBuf.toString('ascii', pos, pos + 4);
    const size = wavBuf.readUInt32LE(pos + 4);
    if (id === 'data') {
      return { offset: pos + 8, length: Math.min(size, wavBuf.length - (pos + 8)) };
    }
    pos += 8 + size + (size % 2);
  }
  return { offset: Math.min(44, wavBuf.length), length: Math.max(0, wavBuf.length - 44) };
}

/**
 * Extracts exact speech/pause segments and vocal energy emphasis peaks
 * from any voiceover file using Remotion's bundled FFmpeg (100% offline).
 */
export async function analyzeAcousticEnergy(audioPath: string): Promise<{
  durationSec: number;
  speechSegments: SpeechSegment[];
  pauses: Array<{ startSec: number; endSec: number; durationSec: number }>;
  emphasisPoints: number[];
}> {
  const ffmpegPath = await findRemotionFfmpeg();
  const tmpWav = path.join(
    os.tmpdir(),
    `anti-premiere-align-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.wav`,
  );

  let wavBuf: Buffer;
  try {
    await execFileAsync(ffmpegPath, [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      audioPath,
      '-ac',
      '1',
      '-ar',
      String(SAMPLE_RATE),
      '-c:a',
      'pcm_s16le',
      '-f',
      'wav',
      tmpWav,
    ]);
    wavBuf = await fs.readFile(tmpWav);
  } finally {
    await fs.unlink(tmpWav).catch(() => {});
  }

  const dataChunk = findWavDataChunk(wavBuf);
  const pcmBuf = wavBuf.subarray(dataChunk.offset, dataChunk.offset + dataChunk.length);
  const totalSamples = Math.floor(pcmBuf.length / 2);
  const durationSec = Number((totalSamples / SAMPLE_RATE).toFixed(2));
  const winSamples = Math.floor(SAMPLE_RATE * WINDOW_SEC);
  const numWins = Math.max(1, Math.floor(totalSamples / winSamples));

  const rms: number[] = new Array(numWins);
  let maxRms = 0;
  for (let w = 0; w < numWins; w++) {
    let sumSq = 0;
    const start = w * winSamples;
    for (let i = 0; i < winSamples; i++) {
      const sample = pcmBuf.readInt16LE((start + i) * 2) / 32768;
      sumSq += sample * sample;
    }
    const val = Math.sqrt(sumSq / winSamples);
    rms[w] = val;
    if (val > maxRms) maxRms = val;
  }

  // Adaptive threshold based on voice peak & floor
  const sorted = [...rms].sort((a, b) => a - b);
  const noiseFloor = sorted[Math.floor(sorted.length * 0.12)] ?? 0;
  const threshold = Math.max(0.012, Math.min(maxRms * 0.16, noiseFloor * 3.2 + 0.01));

  // Build raw speech segments with small hangover (0.18s) so words don't chop
  const rawSegments: SpeechSegment[] = [];
  let inSpeech = false;
  let segStart = 0;
  let silentCount = 0;
  const hangoverWins = Math.round(0.18 / WINDOW_SEC);

  for (let w = 0; w < numWins; w++) {
    const t = w * WINDOW_SEC;
    if (rms[w] >= threshold) {
      if (!inSpeech) {
        inSpeech = true;
        segStart = t;
      }
      silentCount = 0;
    } else if (inSpeech) {
      silentCount++;
      if (silentCount >= hangoverWins) {
        const segEnd = Math.max(segStart + 0.05, t - (hangoverWins - 1) * WINDOW_SEC);
        rawSegments.push({
          startSec: Number(segStart.toFixed(2)),
          endSec: Number(segEnd.toFixed(2)),
        });
        inSpeech = false;
        silentCount = 0;
      }
    }
  }
  if (inSpeech) {
    rawSegments.push({
      startSec: Number(segStart.toFixed(2)),
      endSec: durationSec,
    });
  }

  // Fallback if audio is extremely quiet
  const speechSegments =
    rawSegments.length > 0 ? rawSegments : [{ startSec: 0, endSec: Math.max(0.5, durationSec) }];

  // Derive natural pauses (>= 0.28s) as prime human-edit cut points
  const pauses: Array<{ startSec: number; endSec: number; durationSec: number }> = [];
  for (let i = 0; i < speechSegments.length - 1; i++) {
    const pStart = speechSegments[i].endSec;
    const pEnd = speechSegments[i + 1].startSec;
    const pDur = Number((pEnd - pStart).toFixed(2));
    if (pDur >= 0.28) {
      pauses.push({ startSec: pStart, endSec: pEnd, durationSec: pDur });
    }
  }

  // Peak vocal emphasis moments (spaced >= 2.5s apart)
  const emphasisPoints: number[] = [];
  const emphasisThreshold = Math.max(threshold * 2.1, maxRms * 0.62);
  let lastPeak = -99;
  for (let w = 1; w < numWins - 1; w++) {
    const t = w * WINDOW_SEC;
    if (
      rms[w] >= emphasisThreshold &&
      rms[w] >= rms[w - 1] &&
      rms[w] >= rms[w + 1] &&
      t - lastPeak >= 2.5
    ) {
      emphasisPoints.push(Number(t.toFixed(2)));
      lastPeak = t;
    }
  }

  return { durationSec, speechSegments, pauses, emphasisPoints };
}

/**
 * Distributes spoken words evenly across ACTIVE speech segments only
 * (pausing cleanly during silences) when Whisper isn't installed yet.
 */
export function distributeWordsAcrossSpeech(
  text: string,
  speechSegments: SpeechSegment[],
): WordTiming[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0 || speechSegments.length === 0) return [];

  const totalSpeechSec = speechSegments.reduce(
    (sum, s) => sum + Math.max(0.05, s.endSec - s.startSec),
    0,
  );
  if (totalSpeechSec <= 0.05) return [];

  const secPerWord = totalSpeechSec / words.length;
  const out: WordTiming[] = [];

  let segIdx = 0;
  let segCursor = speechSegments[0].startSec;

  for (const word of words) {
    while (
      segIdx < speechSegments.length - 1 &&
      segCursor >= speechSegments[segIdx].endSec - 0.01
    ) {
      segIdx++;
      segCursor = speechSegments[segIdx].startSec;
    }
    const seg = speechSegments[segIdx];
    const startSec = Number(segCursor.toFixed(2));
    const endSec = Number(Math.min(seg.endSec, segCursor + secPerWord).toFixed(2));
    out.push({
      word,
      startSec,
      endSec: Math.max(Number((startSec + 0.04).toFixed(2)), endSec),
    });
    segCursor += secPerWord;
  }

  return out;
}

/**
 * Attempts local word-level transcription via `py -m faster_whisper` (GPU/RTX 3060 auto-detected).
 * Returns null gracefully if faster-whisper is not installed on the system.
 */
async function tryLocalFasterWhisper(
  audioPath: string,
  language: VideoLanguage,
): Promise<{ wordTimings: WordTiming[]; transcript: string } | null> {
  const pyScript = `
import json, sys
try:
    from faster_whisper import WhisperModel
except Exception:
    sys.exit(42)

device = "cpu"
compute = "int8"
try:
    import torch
    if torch.cuda.is_available():
        device = "cuda"
        compute = "float16"
except Exception:
    pass

model = WhisperModel("small", device=device, compute_type=compute)
segments, _info = model.transcribe(sys.argv[1], language=sys.argv[2], word_timestamps=True, vad_filter=True)
words = []
texts = []
for seg in segments:
    texts.append((seg.text or "").strip())
    for w in (seg.words or []):
        tok = (w.word or "").strip()
        if tok:
            words.append({"word": tok, "startSec": round(float(w.start), 2), "endSec": round(float(w.end), 2)})
print(json.dumps({"transcript": " ".join(texts).strip(), "words": words}, ensure_ascii=False))
`;

  try {
    const { stdout } = await execFileAsync('py', ['-c', pyScript, audioPath, language], {
      maxBuffer: 16 * 1024 * 1024,
      timeout: 180_000,
    });
    const parsed = JSON.parse(stdout.trim()) as {
      transcript?: string;
      words?: WordTiming[];
    };
    if (Array.isArray(parsed.words) && parsed.words.length > 0) {
      return {
        wordTimings: parsed.words,
        transcript: parsed.transcript || '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function analyzeVoiceoverAlignment(
  audioPath: string,
  language: VideoLanguage = 'bn',
  fallbackScript?: string,
): Promise<VoiceoverAlignmentResult> {
  const acoustic = await analyzeAcousticEnergy(audioPath);

  const whisperRes = await tryLocalFasterWhisper(audioPath, language);
  if (whisperRes) {
    return {
      mode: 'whisper_exact',
      durationSec: acoustic.durationSec,
      speechSegments: acoustic.speechSegments,
      pauses: acoustic.pauses,
      emphasisPoints: acoustic.emphasisPoints,
      wordTimings: whisperRes.wordTimings,
      transcript: whisperRes.transcript,
    };
  }

  return {
    mode: 'ffmpeg_energy',
    durationSec: acoustic.durationSec,
    speechSegments: acoustic.speechSegments,
    pauses: acoustic.pauses,
    emphasisPoints: acoustic.emphasisPoints,
    wordTimings: fallbackScript
      ? distributeWordsAcrossSpeech(fallbackScript, acoustic.speechSegments)
      : [],
  };
}
