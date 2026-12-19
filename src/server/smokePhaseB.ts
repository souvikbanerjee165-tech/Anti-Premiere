import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  analyzeVoiceoverAlignment,
  distributeWordsAcrossSpeech,
} from './audioAlignment';

function writeTestWav(filePath: string): Promise<void> {
  const sr = 16000;
  const totalSec = 4.0;
  const numSamples = sr * totalSec;
  const buf = Buffer.alloc(44 + numSamples * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + numSamples * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(numSamples * 2, 40);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sr;
    let amp = 0;
    // Speech burst 1: 0.2s - 1.4s (loud emphasis near 0.9s)
    if (t >= 0.2 && t <= 1.4) {
      amp = t >= 0.8 && t <= 1.0 ? 0.65 : 0.28;
    }
    // Silence pause: 1.4s - 2.3s (0.9s pause!)
    // Speech burst 2: 2.3s - 3.6s
    else if (t >= 2.3 && t <= 3.6) {
      amp = 0.30;
    }
    const sample = amp > 0 ? Math.sin(2 * Math.PI * 220 * t) * amp : 0;
    buf.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }
  return fs.writeFile(filePath, buf);
}

async function run() {
  const tmpWav = path.join(os.tmpdir(), `anti-premiere-phaseb-${Date.now()}.wav`);
  await writeTestWav(tmpWav);
  try {
    const res = await analyzeVoiceoverAlignment(
      tmpWav,
      'bn',
      'এক দুই তিন চার পাঁচ ছয়',
    );
    assert.ok(res.speechSegments.length === 2, `Expected 2 speech segments, got ${JSON.stringify(res.speechSegments)}`);
    assert.ok(res.pauses.length === 1, `Expected 1 pause, got ${JSON.stringify(res.pauses)}`);
    assert.ok(res.pauses[0].durationSec >= 0.6, `Expected pause >= 0.6s, got ${res.pauses[0].durationSec}`);
    assert.ok(res.emphasisPoints.length >= 1, 'Expected at least 1 emphasis point');
    assert.ok(res.wordTimings.length >= 1, `Expected aligned word timings, got ${res.wordTimings.length}`);

    // Verify silence-skipping distributor never places a word inside the silence gap (1.55s - 2.2s)
    const dist = distributeWordsAcrossSpeech('এক দুই তিন চার পাঁচ ছয়', res.speechSegments);
    assert.equal(dist.length, 6, 'Expected 6 distributed words');
    const wordsInGap = dist.filter((w) => w.startSec > 1.55 && w.startSec < 2.2);
    assert.equal(wordsInGap.length, 0, `Words should skip silence gap: ${JSON.stringify(wordsInGap)}`);

    console.log(
      '[SmokePhaseB] Passed all assertions!',
      JSON.stringify({
        mode: res.mode,
        speechSegments: res.speechSegments,
        pauses: res.pauses,
        emphasisPoints: res.emphasisPoints,
        whisperWordCount: res.wordTimings.length,
        distributedWords: dist,
      }),
    );
  } finally {
    await fs.unlink(tmpWav).catch(() => {});
  }
}

run().catch((err) => {
  console.error('[SmokePhaseB] Failed:', err);
  process.exit(1);
});
