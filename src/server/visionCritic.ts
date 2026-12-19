import fs from 'node:fs/promises';
import { GoogleGenAI, type Part } from '@google/genai';
import type { AspectRatio, VideoBlueprint, VideoLanguage } from '../shared/schema';
import { extractJsonFromText, generateContentWithFailover } from './geminiClient';

export interface VisionCriticIssue {
  frameIndex: number;
  severity: 'critical' | 'minor';
  category: 'overlap' | 'readability' | 'clutter' | 'framing' | 'style' | 'relevance';
  description: string;
  fixSuggestion: string;
}

export interface VisionCriticReport {
  overallScore: number;
  passed: boolean;
  issues: VisionCriticIssue[];
  summary: string;
}

export async function critiquePreviewStills(input: {
  apiKey: string;
  model: string;
  previewPaths: string[];
  blueprint: VideoBlueprint;
  aspectRatio: AspectRatio;
  language: VideoLanguage;
}): Promise<{ report: VisionCriticReport; usedModel: string }> {
  const ai = new GoogleGenAI({ apiKey: input.apiKey.trim() });

  const parts: Part[] = [];
  let loadedCount = 0;

  for (let i = 0; i < Math.min(4, input.previewPaths.length); i++) {
    try {
      const buf = await fs.readFile(input.previewPaths[i]);
      parts.push({
        inlineData: {
          mimeType: 'image/png',
          data: buf.toString('base64'),
        },
      });
      parts.push({ text: `Preview Frame #${i + 1}` });
      loadedCount++;
    } catch {
      // skip unreadable frame
    }
  }

  if (loadedCount === 0) {
    return {
      report: {
        overallScore: 0,
        passed: true,
        issues: [],
        summary: 'No preview PNG frames were readable on disk for visual QA.',
      },
      usedModel: input.model,
    };
  }

  const sceneBrief = input.blueprint.scenes
    .slice(0, 12)
    .map((s) => `${s.id} [${s.startSec}-${s.endSec}s] ${s.kind}: "${s.headline || s.subtitle || ''}"`)
    .join('\n');

  parts.push({
    text: `You are a ruthless Senior Video Art Director doing final visual QA on ${loadedCount} rendered Remotion preview frames.
Video title: "${input.blueprint.meta.title}" | Aspect Ratio: ${input.aspectRatio} | Language: ${input.language} | Style: ${input.blueprint.meta.stylePreset}
Scenes summary:
${sceneBrief}

Inspect EVERY frame carefully for:
1. Overlapping or clipped text/badges/labels/actors (e.g. actor overlapping a split_compare center line, stamp covering headline).
2. Poor Bengali/Hindi/English readability or weak contrast.
3. Visual clutter (too many simultaneous badges/annotations competing for attention).
4. Bad framing or awkward empty space.
5. Style inconsistency vs the chosen Show Bible preset.

Return ONLY strict JSON matching:
{
  "overallScore": number (1 to 10),
  "passed": boolean (true if overallScore >= 7 and zero critical issues),
  "issues": [
    {
      "frameIndex": number (1-based frame index),
      "severity": "critical" | "minor",
      "category": "overlap" | "readability" | "clutter" | "framing" | "style" | "relevance",
      "description": "Specific visual flaw seen in that PNG",
      "fixSuggestion": "Exact blueprint change to fix it"
    }
  ],
  "summary": "1-2 sentence overall art-direction verdict"
}`,
  });

  const { response, usedModel } = await generateContentWithFailover(ai, input.model, {
    contents: [{ role: 'user', parts }],
    config: {
      responseMimeType: 'application/json',
      temperature: 0.25,
    },
  });

  const text = response.text;
  if (!text) {
    return {
      report: {
        overallScore: 7,
        passed: true,
        issues: [],
        summary: 'Vision critic returned an empty response; continuing.',
      },
      usedModel,
    };
  }

  const parsed = extractJsonFromText(text) as Partial<VisionCriticReport>;
  const score = Math.max(1, Math.min(10, Number(parsed.overallScore ?? 7)));
  const issues = Array.isArray(parsed.issues) ? parsed.issues.slice(0, 8) : [];
  const hasCritical = issues.some((i) => i?.severity === 'critical');

  return {
    report: {
      overallScore: score,
      passed: typeof parsed.passed === 'boolean' ? parsed.passed && !hasCritical : score >= 7 && !hasCritical,
      issues,
      summary: String(parsed.summary || 'Visual QA completed.'),
    },
    usedModel,
  };
}
