import {
  GoogleGenAI,
  createPartFromUri,
  type GenerateContentParameters,
  type GenerateContentResponse,
  type Part,
} from '@google/genai';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DirectorBriefSchema,
  DocumentaryPlanSchema,
  SeriesPlanSchema,
  SeriesStyleProfileSchema,
  type AspectRatio,
  type DirectorBrief,
  type DocumentaryPlan,
  type SeriesPlan,
  type SeriesStyleProfile,
  type StylePreset,
  type VideoLanguage,
} from '../shared/schema';
import { getMimeType, scanReferenceFolder } from './mediaUtils';
import { buildVaultSummaryForPrompt, matchCastingSuggestions } from './visualVault';

const FAILOVER_MODELS = [
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
  'gemini-3.7-flash',
  'gemini-2.5-flash',
];

export function isTransientGeminiError(err: unknown): boolean {
  const anyErr = err as { status?: number; code?: number; message?: string } | undefined;
  const code = anyErr?.status ?? anyErr?.code;
  if (code === 503 || code === 429 || code === 500 || code === 502 || code === 504) {
    return true;
  }
  const msg = anyErr?.message ?? String(err ?? '');
  return /"code"\s*:\s*(503|429|500|502|504)|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|ECONNRESET|ETIMEDOUT|fetch failed/i.test(
    msg,
  );
}

export async function generateContentWithFailover(
  ai: GoogleGenAI,
  primaryModel: string,
  params: Omit<GenerateContentParameters, 'model'>,
  onStatus?: (msg: string) => void,
): Promise<{ response: GenerateContentResponse; usedModel: string }> {
  const chain = Array.from(new Set([primaryModel, ...FAILOVER_MODELS].filter(Boolean)));
  let lastError: unknown;

  for (let mIdx = 0; mIdx < chain.length; mIdx++) {
    const model = chain[mIdx];
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const response = await ai.models.generateContent({
          ...params,
          model,
        });
        return { response, usedModel: model };
      } catch (err) {
        lastError = err;
        if (!isTransientGeminiError(err)) {
          throw err;
        }

        if (attempt === 1) {
          onStatus?.(`${model} busy (503/high demand) — retrying in 1.2s...`);
          await new Promise((r) => setTimeout(r, 1200));
        } else if (mIdx < chain.length - 1) {
          const nextModel = chain[mIdx + 1];
          onStatus?.(`${model} still busy — failing over to ${nextModel}...`);
        }
      }
    }
  }

  throw lastError;
}

export interface UploadedGeminiFile {
  name: string;
  uri: string;
  mimeType: string;
}

export const FALLBACK_MODELS = [
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-3.7-flash',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
];

const PREFERRED_MODEL_ORDER = [
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-3.7-flash',
  'gemini-2.5-flash',
];

export async function listAvailableModels(apiKey: string): Promise<string[]> {
  if (!apiKey.trim()) return FALLBACK_MODELS;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey.trim())}`,
    );
    if (!res.ok) return FALLBACK_MODELS;
    const data = (await res.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const filtered = Array.from(
      new Set(
        (data.models ?? [])
          .filter(
            (m) =>
              m.name &&
              m.supportedGenerationMethods?.includes('generateContent') &&
              /gemini/i.test(m.name) &&
              !/embedding|imagen|veo|tts|robotics|image|transcribe|nano-banana|computer-use/i.test(
                m.name,
              ),
          )
          .map((m) => m.name!.replace(/^models\//, '')),
      ),
    );

    if (filtered.length === 0) return FALLBACK_MODELS;

    return filtered.sort((a, b) => {
      const ia = PREFERRED_MODEL_ORDER.indexOf(a);
      const ib = PREFERRED_MODEL_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  } catch {
    return FALLBACK_MODELS;
  }
}

export async function uploadFileAndWait(
  ai: GoogleGenAI,
  filePath: string,
  mimeType?: string,
): Promise<UploadedGeminiFile> {
  const resolvedMime = mimeType || getMimeType(filePath);
  const displayName = path.basename(filePath);
  const uploaded = await ai.files.upload({
    file: filePath,
    config: {
      mimeType: resolvedMime,
      displayName,
    },
  });

  if (!uploaded.name || !uploaded.uri) {
    throw new Error(`Gemini Files API did not return file metadata for ${displayName}`);
  }

  let current = uploaded;
  const deadline = Date.now() + 120_000;
  while (current.state === 'PROCESSING') {
    if (Date.now() > deadline) {
      throw new Error(`Timed out waiting for Gemini to process ${displayName}`);
    }
    await new Promise((r) => setTimeout(r, 1500));
    current = await ai.files.get({ name: uploaded.name });
  }

  if (current.state === 'FAILED') {
    throw new Error(`Gemini file processing failed for ${displayName}`);
  }

  return {
    name: current.name!,
    uri: current.uri!,
    mimeType: current.mimeType || resolvedMime,
  };
}

export function extractJsonFromText(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('Model response did not contain valid JSON');
  }
}

export interface DirectorBriefInput {
  apiKey: string;
  model: string;
  prompt: string;
  stylePreset: StylePreset;
  aspectRatio: AspectRatio;
  language: VideoLanguage;
  referencePath?: string;
  referenceFolder?: string;
  referenceYoutubeUrl?: string;
  voiceoverPath?: string;
  voiceoverDurationSec?: number;
  previousBrief?: DirectorBrief | null;
  feedback?: string;
}

export async function generateDirectorBrief(input: DirectorBriefInput): Promise<DirectorBrief> {
  const ai = new GoogleGenAI({ apiKey: input.apiKey.trim() });
  const parts: Part[] = [];

  let refFileToAnalyze = input.referencePath;
  let folderListingNote = '';

  if (input.referenceYoutubeUrl) {
    parts.push(createPartFromUri(input.referenceYoutubeUrl, 'video/*'));
    folderListingNote = `Reference YouTube URL attached directly: ${input.referenceYoutubeUrl}`;
  } else {
    if (!refFileToAnalyze && input.referenceFolder) {
      try {
        const items = await scanReferenceFolder(input.referenceFolder);
        if (items.length > 0) {
          refFileToAnalyze = items[0].path;
          folderListingNote = `Reference folder "${input.referenceFolder}" contains ${items.length} videos (${items
            .slice(0, 5)
            .map((i) => i.name)
            .join(', ')}). Analyzing "${items[0].name}" as primary style/topic reference.`;
        }
      } catch {
        folderListingNote = `Reference folder "${input.referenceFolder}" could not be read.`;
      }
    }

    if (refFileToAnalyze) {
      try {
        await fs.access(refFileToAnalyze);
        const uploadedRef = await uploadFileAndWait(ai, refFileToAnalyze);
        parts.push(createPartFromUri(uploadedRef.uri, uploadedRef.mimeType));
      } catch (err) {
        folderListingNote += ` Note: Reference file upload skipped (${(err as Error).message}).`;
      }
    }
  }

  if (input.voiceoverPath) {
    try {
      await fs.access(input.voiceoverPath);
      const uploadedAudio = await uploadFileAndWait(ai, input.voiceoverPath);
      parts.push(createPartFromUri(uploadedAudio.uri, uploadedAudio.mimeType));
    } catch (err) {
      folderListingNote += ` Note: Voiceover upload skipped (${(err as Error).message}).`;
    }
  }

  const langLabel =
    input.language === 'bn'
      ? 'Bengali (বাংলা script, natural spoken tone suitable for YouTube Shorts/Reels)'
      : input.language === 'hi'
        ? 'Hindi (Devanagari)'
        : 'English';

  const vaultSummary = await buildVaultSummaryForPrompt();

  const systemPrompt = `You are the Creative Director of "Anti-premiere", a local Remotion video production studio.
Your job in Stage 1 is to inspect any uploaded reference video and/or voiceover audio and propose a clear, original, hookable production plan BEFORE automated tool-calling builds the video.

Strict Originality Rules:
- If a reference video is attached, NEVER copy its frames or translate it word-for-word. Extract only the core historical/factual knowledge, visual pacing, color mood, and storytelling hook mechanics, then re-imagine it freshly in ${langLabel}.
- If a voiceover audio file is attached (exact duration: ${input.voiceoverDurationSec ? `${input.voiceoverDurationSec}s` : 'unknown'}), transcribe its narration cleanly and divide the visual scenes so their timestamps cover 0 to ${input.voiceoverDurationSec ?? 45} seconds seamlessly.
- If NO voiceover is attached yet, write a crisp, high-retention ${langLabel} script (max 60 seconds, ~120-145 words for 60s or proportional to requested duration) ready for the creator to paste into Google AI Studio TTS.
- Keep scene count tight and purposeful (4 to 8 scenes for <=60s). Use the 3-Beat Hook Formula for the first 5 seconds: 0-1.5s striking visual claim -> 1.5-3.5s proof tease/question -> 3.5-5s open loop into the story. Build visual continuity (keep one evolving map/dossier across connected sentences instead of random jump-style switches).
- Also propose 1 to 3 "castingSuggestions" describing helpful ${input.stylePreset === 'paint_explainer' ? 'flat pastel cartoon doodle props with thick black outlines on plain #d4d4d4 gray background (so Remove BG isolates them for AXXOR Paint Explainer panels)' : 'human/3D character cutouts'} the user can generate & upload to their local Vault (if not already present). NEVER claim to generate images via API; instead give clean copy-paste prompts.

${vaultSummary}

Return ONLY valid JSON matching this exact shape:
{
  "summary": "1-2 sentence overview of the video concept",
  "detectedStyle": "What visual/pacing style was detected from reference or chosen preset",
  "recommendedPreset": "map_explainer" | "cartoon_2d" | "kinetic_doc" | "paint_explainer",
  "estimatedDurationSec": number,
  "script": "Full script in target language",
  "scenesPlan": [
    {
      "startSec": number,
      "endSec": number,
      "visualGoal": "Camera move, collage character, roughjs annotation, highlights, border lines, or charts",
      "regions": ["Country or Region names if map scene"],
      "narration": "Exact spoken line or subtitle beat for this time slice"
    }
  ],
  "castingSuggestions": [
    {
      "roleTitle": "e.g. Young Bengali Narrator Host",
      "gender": "male" | "female" | "neutral",
      "ageGroup": "child" | "young" | "middle_aged" | "elderly",
      "recommendedAngles": ["front", "left_3q"],
      "whyNeeded": "Why this character boosts retention",
      "suggestedPrompt": "Detailed prompt for user's own AI/3D generator (neutral plain background, waist-up)"
    }
  ],
  "notes": "Any production tips or questions for the creator"
}`;

  const userInstructions = [
    `Requested Style Preset: ${input.stylePreset}`,
    `Aspect Ratio: ${input.aspectRatio}`,
    `Target Language: ${langLabel}`,
    `Creator Direction: ${input.prompt || 'Create an engaging map explainer inspired by the reference.'}`,
    folderListingNote,
    input.previousBrief
      ? `Previous Draft Plan:\n${JSON.stringify(input.previousBrief, null, 2)}`
      : '',
    input.feedback ? `Creator Revision Feedback (MUST APPLY): ${input.feedback}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  parts.push({ text: userInstructions });

  const { response } = await generateContentWithFailover(ai, input.model, {
    contents: [{ role: 'user', parts }],
    config: {
      systemInstruction: systemPrompt,
      responseMimeType: 'application/json',
      temperature: 0.5,
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error('Gemini returned an empty response while generating the Director Brief.');
  }

  const parsed = extractJsonFromText(text);
  const validated = DirectorBriefSchema.parse(parsed);
  validated.castingSuggestions = await matchCastingSuggestions(validated.castingSuggestions);
  return validated;
}

export interface SeriesPlanInput {
  apiKey: string;
  model: string;
  prompt: string;
  stylePreset: StylePreset;
  aspectRatio: AspectRatio;
  language: VideoLanguage;
  shortCountMode: 'auto' | 1 | 2 | 3;
  contentYoutubeUrl?: string;
  contentFilePath?: string;
  contentFolder?: string;
  styleReferenceYoutubeUrl?: string;
  styleReferencePath?: string;
  previousPlan?: SeriesPlan | null;
  feedback?: string;
}

export async function extractStyleProfileFromMedia(
  ai: GoogleGenAI,
  model: string,
  opts: { youtubeUrl?: string; filePath?: string },
): Promise<SeriesStyleProfile> {
  const parts: Part[] = [];
  if (opts.youtubeUrl) {
    parts.push(createPartFromUri(opts.youtubeUrl, 'video/*'));
  } else if (opts.filePath) {
    await fs.access(opts.filePath);
    const uploaded = await uploadFileAndWait(ai, opts.filePath);
    parts.push(createPartFromUri(uploaded.uri, uploaded.mimeType));
  }

  parts.push({
    text: `Inspect this reference video strictly for its EDITING & VISUAL STYLE (not to copy frames).
Return ONLY JSON matching:
{
  "visualStyle": "Short description of aesthetic (e.g. dark relief topographic map with vivid glowing region fills)",
  "colorPalette": ["#090d14", "#facc15", "#10b981", "#ef4444"],
  "pacingSecondsPerBeat": number,
  "cameraMotionStyle": "How camera zooms/pans and transitions behave",
  "hookTechnique": "How the first 3 seconds grab attention",
  "typographyMood": "Headline & caption visual styling",
  "editingNotes": "Actionable guidance for Remotion rendering"
}`,
  });

  const { response: resp } = await generateContentWithFailover(ai, model, {
    contents: [{ role: 'user', parts }],
    config: { responseMimeType: 'application/json', temperature: 0.3 },
  });

  const raw = resp.text;
  if (!raw) throw new Error('Failed to extract style profile from reference media');
  return SeriesStyleProfileSchema.parse(extractJsonFromText(raw));
}

export async function generateSeriesPlan(input: SeriesPlanInput): Promise<SeriesPlan> {
  const ai = new GoogleGenAI({ apiKey: input.apiKey.trim() });

  let extractedStyle: SeriesStyleProfile | null = null;
  if (input.styleReferenceYoutubeUrl || input.styleReferencePath) {
    extractedStyle = await extractStyleProfileFromMedia(ai, input.model, {
      youtubeUrl: input.styleReferenceYoutubeUrl,
      filePath: input.styleReferencePath,
    });
  }

  const parts: Part[] = [];
  let sourceType: 'youtube' | 'file' | 'folder' | 'prompt' = 'prompt';
  let sourceLabel = 'Custom Creative Prompt';
  let sourceUrl: string | undefined;
  let extraContext = '';

  let fileToAnalyze = input.contentFilePath;
  if (!input.contentYoutubeUrl && !fileToAnalyze && input.contentFolder) {
    const items = await scanReferenceFolder(input.contentFolder);
    if (items.length > 0) {
      fileToAnalyze = items[0].path;
      sourceType = 'folder';
      sourceLabel = `${path.basename(input.contentFolder)} (${items[0].name})`;
      extraContext = `Scanned folder "${input.contentFolder}" (${items.length} videos). Primary video: ${items[0].name}.`;
    }
  }

  if (input.contentYoutubeUrl) {
    parts.push(createPartFromUri(input.contentYoutubeUrl, 'video/*'));
    sourceType = 'youtube';
    sourceUrl = input.contentYoutubeUrl;
    sourceLabel = input.contentYoutubeUrl;
  } else if (fileToAnalyze) {
    await fs.access(fileToAnalyze);
    const uploaded = await uploadFileAndWait(ai, fileToAnalyze);
    parts.push(createPartFromUri(uploaded.uri, uploaded.mimeType));
    if (sourceType !== 'folder') {
      sourceType = 'file';
      sourceLabel = path.basename(fileToAnalyze);
    }
  }

  const langLabel =
    input.language === 'bn'
      ? 'Bengali (natural spoken বাংলা with proper । and , pauses for AI Studio TTS)'
      : input.language === 'hi'
        ? 'Hindi (Devanagari)'
        : 'English';

  const countInstruction =
    input.shortCountMode === 'auto'
      ? 'Decide intelligently whether the video has enough distinct, high-impact narrative arcs for 1, 2, or 3 standalone Shorts (max 3). Do NOT pad weak filler — if 1 or 2 Shorts capture everything strong, recommend 1 or 2.'
      : `Create EXACTLY ${input.shortCountMode} standalone Short episode(s) covering the strongest points of the source.`;

  const vaultSummary = await buildVaultSummaryForPrompt();

  const systemPrompt = `You are the Senior Showrunner & Creative Director of "Anti-premiere".
Your job is to watch/compress a source video (e.g., a 3–5 minute viral YouTube video) and turn its most important facts, twists, and insights into 1 to 3 ultra-engaging vertical/wide Short episodes in ${langLabel}.

Strict Rules:
1. NEVER copy frames or translate line-by-line. Compress, restructure, and write original, hookable scripts tailored for Shorts/Reels retention (~40 to 58 seconds each, ~95 to 140 spoken words).
2. ${countInstruction}
3. CRITICAL for "voiceoverScript": Write ONLY clean, natural spoken words ready to copy-paste straight into Google AI Studio TTS! Do NOT include [visual cues], timestamps, "Narrator:", asterisks, or markdown inside voiceoverScript.
4. For each Short, also provide "scenesPlan" (4 to 7 cohesive visual beats covering 0s to estimatedDurationSec) following a **3-Beat Hook (0-5s)** and restrained human-edited storytelling (${input.stylePreset === 'paint_explainer' ? 'Paint/AXXOR stick-figure actors, expressive reactions, split comparisons, and simple flat doodle props' : 'evolving map/collage stages, evidence cards, and purposeful transitions only at major twists'}).
5. ${extractedStyle ? 'A dedicated Editing Style Reference was already analyzed below — adopt its styleProfile closely.' : 'Also extract a "styleProfile" capturing the visual/editing style inspiration (from the attached video if map/visual, or adapted cleanly to the chosen preset).'}
6. Propose 1 to 3 "castingSuggestions" describing helpful ${input.stylePreset === 'paint_explainer' ? 'Paint-style black-outline flat doodle props on #d4d4d4 gray background' : 'human/3D character angles'} the creator can generate & upload to their local Vault.

${vaultSummary}

Return ONLY valid JSON matching this schema:
{
  "sourceType": "${sourceType}",
  "sourceUrl": ${sourceUrl ? `"${sourceUrl}"` : 'null'},
  "sourceLabel": "${sourceLabel.replace(/"/g, '\\"')}",
  "overallSummary": "Concise summary of the core takeaways compressed from the source",
  "recommendedShortCount": 1 | 2 | 3,
  "reasoningForCount": "Why 1, 2, or 3 Shorts is optimal for this material",
  "styleProfile": {
    "visualStyle": string,
    "colorPalette": ["#hex", ...],
    "pacingSecondsPerBeat": number,
    "cameraMotionStyle": string,
    "hookTechnique": string,
    "typographyMood": string,
    "editingNotes": string
  },
  "castingSuggestions": [
    {
      "roleTitle": string,
      "gender": "male" | "female" | "neutral",
      "ageGroup": "child" | "young" | "middle_aged" | "elderly",
      "recommendedAngles": ["front", "left_3q"],
      "whyNeeded": string,
      "suggestedPrompt": string
    }
  ],
  "shorts": [
    {
      "id": "short-1",
      "index": 1,
      "title": "Short episode title in target language",
      "hookLine": "Opening 3-second hook line",
      "whyItWorks": "Why viewers stay/binge to next part",
      "estimatedDurationSec": number,
      "voiceoverScript": "Clean TTS-ready spoken script ONLY",
      "ttsNotes": "Voice tone/pacing guidance for AI Studio TTS",
      "scenesPlan": [
        {
          "startSec": number,
          "endSec": number,
          "visualGoal": "Map camera zoom, highlights, borders, badges, or cartoon poses",
          "regions": ["India", "Bangladesh"],
          "narration": "Spoken beat for this time slice"
        }
      ]
    }
  ]
}`;

  const userInstructions = [
    `Style Preset: ${input.stylePreset} | Aspect Ratio: ${input.aspectRatio} | Target Language: ${langLabel}`,
    `Creator Direction: ${input.prompt || 'Compress the most compelling facts from this video into hookable Shorts.'}`,
    extraContext,
    extractedStyle
      ? `Pre-extracted Editing Style Profile (use this as styleProfile):\n${JSON.stringify(extractedStyle, null, 2)}`
      : '',
    input.previousPlan
      ? `Previous Series Plan:\n${JSON.stringify(input.previousPlan, null, 2)}`
      : '',
    input.feedback ? `Creator Revision Feedback (MUST APPLY): ${input.feedback}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  parts.push({ text: userInstructions });

  const { response: resp } = await generateContentWithFailover(ai, input.model, {
    contents: [{ role: 'user', parts }],
    config: {
      systemInstruction: systemPrompt,
      responseMimeType: 'application/json',
      temperature: 0.45,
    },
  });

  const text = resp.text;
  if (!text) {
    throw new Error('Gemini returned an empty response while planning the Short series.');
  }

  const parsedJson = extractJsonFromText(text) as Record<string, unknown>;
  if (parsedJson.sourceUrl === null) {
    delete parsedJson.sourceUrl;
  }
  const validated = SeriesPlanSchema.parse({
    ...parsedJson,
    sourceType,
    sourceUrl: sourceUrl ?? (typeof parsedJson.sourceUrl === 'string' ? parsedJson.sourceUrl : undefined),
    sourceLabel: sourceLabel || String(parsedJson.sourceLabel || 'Source'),
  });

  // Preserve uploaded audio & linked child projects if revising an existing Series Plan
  if (input.previousPlan) {
    const prevById = new Map(input.previousPlan.shorts.map((s) => [s.id, s]));
    validated.shorts = validated.shorts.map((short) => {
      const prev = prevById.get(short.id);
      if (!prev) return short;
      return {
        ...short,
        linkedProjectId: prev.linkedProjectId,
        voiceoverFilename: prev.voiceoverFilename,
        voiceoverDurationSec: prev.voiceoverDurationSec,
        voiceoverUrl: prev.voiceoverUrl,
        buildStatus: prev.buildStatus,
        outputUrl: prev.outputUrl,
        outputPath: prev.outputPath,
      };
    });
  }

  validated.castingSuggestions = await matchCastingSuggestions(validated.castingSuggestions);
  return validated;
}

export interface DocumentaryPlanInput {
  apiKey: string;
  model: string;
  prompt: string;
  targetDurationMin: number;
  aspectRatio: AspectRatio;
  language: VideoLanguage;
  stylePreset?: StylePreset;
  referenceYoutubeUrl?: string;
  referencePath?: string;
  referenceFolder?: string;
  researchPdfPath?: string;
  researchPdfFilename?: string;
  styleReferenceYoutubeUrl?: string;
  styleReferencePath?: string;
  previousPlan?: DocumentaryPlan | null;
  feedback?: string;
}

export async function generateDocumentaryPlan(
  input: DocumentaryPlanInput,
): Promise<DocumentaryPlan> {
  const ai = new GoogleGenAI({ apiKey: input.apiKey.trim() });

  let extractedStyle: SeriesStyleProfile | null = null;
  if (input.styleReferenceYoutubeUrl || input.styleReferencePath) {
    extractedStyle = await extractStyleProfileFromMedia(ai, input.model, {
      youtubeUrl: input.styleReferenceYoutubeUrl,
      filePath: input.styleReferencePath,
    });
  }

  const parts: Part[] = [];
  let sourceNotes = '';

  if (input.researchPdfPath) {
    await fs.access(input.researchPdfPath);
    const uploadedPdf = await uploadFileAndWait(ai, input.researchPdfPath, 'application/pdf');
    parts.push(createPartFromUri(uploadedPdf.uri, 'application/pdf'));
    sourceNotes += `Deep Research PDF attached (${input.researchPdfFilename || path.basename(input.researchPdfPath)}). Prioritize facts, figures, dates, and citations from this PDF.\n`;
  }

  if (input.referenceYoutubeUrl) {
    parts.push(createPartFromUri(input.referenceYoutubeUrl, 'video/*'));
    sourceNotes += `Reference YouTube video attached: ${input.referenceYoutubeUrl}. Study its storytelling structure, pacing, and visual hooks without copying frames.\n`;
  } else {
    let localVideo = input.referencePath;
    if (!localVideo && input.referenceFolder) {
      const items = await scanReferenceFolder(input.referenceFolder);
      if (items.length > 0) localVideo = items[0].path;
    }
    if (localVideo) {
      await fs.access(localVideo);
      const uploadedVid = await uploadFileAndWait(ai, localVideo);
      parts.push(createPartFromUri(uploadedVid.uri, uploadedVid.mimeType));
      sourceNotes += `Reference video attached: ${path.basename(localVideo)}.\n`;
    }
  }

  const langLabel =
    input.language === 'bn'
      ? 'Bengali (natural, authoritative, conversational বাংলা like Dhruv Rathee / Nitish Rajput style explainers with proper । and , pauses)'
      : input.language === 'hi'
        ? 'Hindi (Devanagari)'
        : 'English';

  const targetSecTotal = Math.round(input.targetDurationMin * 60);
  const recommendedChapters = input.targetDurationMin <= 5 ? '4 to 5' : input.targetDurationMin <= 10 ? '5 to 7' : '6 to 9';

  const vaultSummary = await buildVaultSummaryForPrompt();

  const systemPrompt = `You are the Lead Documentary Showrunner for "Anti-premiere" — creating faceless long-form explainer documentaries (Nitish Rajput / Dhruv Rathee / Johnny Harris style) in ${langLabel}.

Strict Rules:
1. Synthesize the Deep Research PDF (if provided) and the Reference Video (if provided) into an ORIGINAL, gripping, well-fact-checked documentary outline. NEVER plagiarize verbatim scripts or copy video frames.
2. Total target runtime: ~${input.targetDurationMin} minutes (~${targetSecTotal} seconds). Split into ${recommendedChapters} logical chapters (Hook, Historical Context, Deep Analysis, Hard Evidence, Turning Point / Twist, Conclusion).
3. CRITICAL for each chapter's "voiceoverScript": Write ONLY clean, natural spoken narration ready to paste straight into Google AI Studio TTS! Do NOT include [visual cues], timestamps, "Narrator:", or markdown inside voiceoverScript. Aim for ~125-145 spoken words per minute of chapter duration.
4. For each chapter's "scenesPlan", plan rich visual variety using our Remotion documentary toolkit:
   - "paint_panel": AXXOR / Paint Explainer stick-figure comic panel on #d4d4d4 light-gray canvas with split comparisons & doodle props
   - "collage": 2.5D parallax character cutout + evidence card + roughjs arrows/circles (Nitish Rajput signature style!)
   - "map": animated map zoom/pan + country highlights + border lines
   - "newspaper": archive clipping card with yellow highlighter sweep across key evidence
   - "timeline": multi-year horizontal milestone timeline
   - "stat_chart": animated counting hero statistic + comparison bars
   - "comparison": VS split-screen contrast
   - "quote_card": key quote or official statement callout
   - "title_card": dramatic chapter opener (mark as Act boundary — clean breathing room, no clutter)
   Explicitly name which scene kind fits each beat inside visualGoal! Favor cohesive evolving scenes (e.g. hold the same map or collage across connected sentences) rather than random rapid style switching. Use a **3-Beat Hook** in Chapter 1's opening 5 seconds.
5. Extract concrete facts/stats from the PDF into each chapter's "keyFactsFromPdf" array when a PDF is present.
6. Propose 2 to 4 "castingSuggestions" describing helpful ${input.stylePreset === 'paint_explainer' ? 'flat cartoon doodle props with thick black ink outlines on plain #d4d4d4 background for Paint Explainer panels' : 'human/3D character roles & angles'} the creator should generate & upload to their Vault (with copy-paste generator prompts).

${vaultSummary}

Return ONLY valid JSON matching:
{
  "title": "Compelling documentary title in target language",
  "targetDurationMin": ${input.targetDurationMin},
  "sourceYoutubeUrl": ${input.referenceYoutubeUrl ? `"${input.referenceYoutubeUrl}"` : 'null'},
  "pdfFilename": ${input.researchPdfFilename ? `"${input.researchPdfFilename.replace(/"/g, '\\"')}"` : 'null'},
  "executiveSummary": "2-3 sentence summary of the documentary thesis",
  "thumbnailIdeas": ["High-CTR Bengali thumbnail concept 1", "Concept 2", "Concept 3"],
  "styleProfile": {
    "visualStyle": string,
    "colorPalette": ["#090d14", "#facc15", "#10b981", "#ef4444"],
    "pacingSecondsPerBeat": number,
    "cameraMotionStyle": string,
    "hookTechnique": string,
    "typographyMood": string,
    "editingNotes": string
  },
  "castingSuggestions": [
    {
      "roleTitle": string,
      "gender": "male" | "female" | "neutral",
      "ageGroup": "child" | "young" | "middle_aged" | "elderly",
      "recommendedAngles": ["front", "left_3q"],
      "whyNeeded": string,
      "suggestedPrompt": string
    }
  ],
  "chapters": [
    {
      "id": "ch-1",
      "index": 1,
      "title": "Chapter title in target language",
      "purpose": "hook" | "context" | "analysis" | "evidence" | "twist" | "conclusion",
      "estimatedDurationSec": number,
      "voiceoverScript": "Clean TTS-ready Bengali narration ONLY",
      "ttsNotes": "Delivery tone/pacing tip for AI Studio TTS",
      "keyFactsFromPdf": ["Fact/citation 1", "Fact/citation 2"],
      "scenesPlan": [
        {
          "startSec": number,
          "endSec": number,
          "visualGoal": "Include exact visual type e.g. [newspaper] / [stat_chart] / [timeline] / [map] / [comparison] and what it displays",
          "regions": ["Country names if map scene"],
          "narration": "Line spoken during this beat"
        }
      ]
    }
  ]
}`;

  const userInstructions = [
    `Aspect Ratio: ${input.aspectRatio} | Requested Style: ${input.stylePreset || 'kinetic_doc'} | Target Language: ${langLabel} | Target Length: ${input.targetDurationMin} minutes`,
    `Creator Direction: ${input.prompt || 'Create an in-depth, gripping, faceless documentary with strong hooks and verified facts.'}`,
    sourceNotes,
    extractedStyle
      ? `Pre-extracted Editing Style Profile (use this as styleProfile):\n${JSON.stringify(extractedStyle, null, 2)}`
      : '',
    input.previousPlan
      ? `Previous Documentary Plan:\n${JSON.stringify(input.previousPlan, null, 2)}`
      : '',
    input.feedback ? `Creator Revision Feedback (MUST APPLY): ${input.feedback}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  parts.push({ text: userInstructions });

  const { response: resp } = await generateContentWithFailover(ai, input.model, {
    contents: [{ role: 'user', parts }],
    config: {
      systemInstruction: systemPrompt,
      responseMimeType: 'application/json',
      temperature: 0.45,
    },
  });

  const text = resp.text;
  if (!text) {
    throw new Error('Gemini returned an empty response while planning the documentary.');
  }

  const parsedJson = extractJsonFromText(text) as Record<string, unknown>;
  if (parsedJson.sourceYoutubeUrl === null) delete parsedJson.sourceYoutubeUrl;
  if (parsedJson.pdfFilename === null) delete parsedJson.pdfFilename;

  const validated = DocumentaryPlanSchema.parse({
    ...parsedJson,
    sourceYoutubeUrl:
      input.referenceYoutubeUrl ??
      (typeof parsedJson.sourceYoutubeUrl === 'string' ? parsedJson.sourceYoutubeUrl : undefined),
    pdfFilename:
      input.researchPdfFilename ??
      (typeof parsedJson.pdfFilename === 'string' ? parsedJson.pdfFilename : undefined),
  });

  if (input.previousPlan) {
    const prevById = new Map(input.previousPlan.chapters.map((c) => [c.id, c]));
    validated.chapters = validated.chapters.map((ch) => {
      const prev = prevById.get(ch.id);
      if (!prev) return ch;
      return {
        ...ch,
        linkedProjectId: prev.linkedProjectId,
        voiceoverFilename: prev.voiceoverFilename,
        voiceoverDurationSec: prev.voiceoverDurationSec,
        voiceoverUrl: prev.voiceoverUrl,
        buildStatus: prev.buildStatus,
        outputUrl: prev.outputUrl,
        outputPath: prev.outputPath,
      };
    });
    validated.stitchedOutputPath = input.previousPlan.stitchedOutputPath;
    validated.stitchedOutputUrl = input.previousPlan.stitchedOutputUrl;
  }

  validated.castingSuggestions = await matchCastingSuggestions(validated.castingSuggestions);
  return validated;
}
