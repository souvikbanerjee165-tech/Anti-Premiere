import {
  GoogleGenAI,
  Type,
  createPartFromFunctionResponse,
  createPartFromUri,
  type Content,
  type FunctionDeclaration,
  type Part,
} from '@google/genai';
import fs from 'node:fs/promises';
import path from 'node:path';
import { searchGeoRegions } from '../shared/geoCatalog';
import { SHOW_BIBLES, enforceEditorialGrammar } from '../shared/editorialGrammar';
import {
  VideoBlueprintSchema,
  type AgentEvent,
  type AspectRatio,
  type DirectorBrief,
  type SeriesStyleProfile,
  type StylePreset,
  type VideoBlueprint,
  type VideoLanguage,
} from '../shared/schema';
import { generateContentWithFailover, uploadFileAndWait } from './geminiClient';
import { getAudioDurationSec, scanReferenceFolder } from './mediaUtils';
import {
  analyzeVoiceoverAlignment,
  distributeWordsAcrossSpeech,
  type VoiceoverAlignmentResult,
} from './audioAlignment';
import { renderFinalVideo, renderPreviewStills } from './remotionRunner';
import {
  getProjectMeta,
  saveProjectBlueprint,
  syncChapterStatusInParent,
  syncShortStatusInParent,
  updateProjectMeta,
} from './storage';
import { findMatchingCharacters, listLocalPhotos } from './visualVault';
import { fetchWikimediaImages } from './wikimediaClient';
import { critiquePreviewStills } from './visionCritic';

const TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'inspect_reference_media',
    description:
      'Inspects the reference YouTube URL, video file, or scans a reference folder attached to this project. Extracts visual pacing, color mood, and factual beats without copying frames.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mode: {
          type: Type.STRING,
          description: 'Use "youtube" for a YouTube URL, "file" for a local video file, or "folder" to scan a local folder.',
        },
        pathOverride: {
          type: Type.STRING,
          description: 'Optional explicit local video path, folder path, or YouTube URL.',
        },
      },
      required: ['mode'],
    },
  },
  {
    name: 'analyze_voiceover_audio',
    description:
      'Reads exact duration in seconds from the uploaded voiceover audio file and generates timestamped narration beats so scenes match the spoken audio.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        languageHint: {
          type: Type.STRING,
          description: 'Language code hint such as bn, hi, or en.',
        },
      },
    },
  },
  {
    name: 'find_matching_characters',
    description:
      'Searches the user local Character Vault (H:\\Anti-Premiere-Assets\\characters) by gender, ageGroup, angle, role, or query. Returns matching local cutout URLs.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        gender: { type: Type.STRING, description: 'male | female | neutral' },
        ageGroup: { type: Type.STRING, description: 'child | young | middle_aged | elderly' },
        angle: { type: Type.STRING, description: 'front | left_3q | right_3q | side | closeup | full_body' },
        role: { type: Type.STRING, description: 'Role keyword e.g. host, politician, soldier' },
        query: { type: Type.STRING, description: 'Free-text keyword search' },
      },
    },
  },
  {
    name: 'list_local_photos',
    description:
      'Lists user-uploaded or local B-roll photos and textures in H:\\Anti-Premiere-Assets\\photos and textures.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Optional filter keyword' },
      },
    },
  },
  {
    name: 'fetch_wikimedia_images',
    description:
      'Searches Wikimedia Commons for free copyright-safe historical/documentary photos and downloads them locally into the project for use in Collage or Ken Burns scenes.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Search query e.g. "Dhaka parliament", "1971 Bangladesh", "Maurya Ashoka"' },
        limit: { type: Type.NUMBER, description: '1 to 3 images to download locally' },
      },
      required: ['query'],
    },
  },
  {
    name: 'lookup_geo_regions',
    description:
      'Looks up country or historical region names (English, Bengali, or Hindi) in the offline GeoJSON catalog. Returns exact valid regionId, centroid [lon, lat], and recommended zoom.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        queries: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description:
            'List of country or historical region names, e.g. ["India", "বাংলাদেশ", "Afghanistan", "Tibet", "Maurya Empire"].',
        },
      },
      required: ['queries'],
    },
  },
  {
    name: 'write_video_blueprint',
    description:
      'Validates and writes the complete Remotion VideoBlueprint JSON to disk and refreshes the live Studio player.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        blueprint: {
          type: Type.OBJECT,
          description:
            'Complete VideoBlueprint object with meta, script, and scenes[]. Each map scene should have cameraFrom, cameraTo, highlights, optional borderLines, optional badges, headline, yearBadge, and subtitle.',
          properties: {
            meta: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                language: { type: Type.STRING },
                stylePreset: { type: Type.STRING },
                aspectRatio: { type: Type.STRING },
                fps: { type: Type.NUMBER },
                durationSec: { type: Type.NUMBER },
                channelWatermark: { type: Type.STRING },
              },
              required: ['title', 'language', 'stylePreset', 'aspectRatio', 'durationSec'],
            },
            script: { type: Type.STRING },
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  kind: { type: Type.STRING },
                  startSec: { type: Type.NUMBER },
                  endSec: { type: Type.NUMBER },
                  headline: { type: Type.STRING },
                  subheadline: { type: Type.STRING },
                  yearBadge: { type: Type.STRING },
                  subtitle: { type: Type.STRING },
                  cameraFrom: {
                    type: Type.OBJECT,
                    properties: {
                      lon: { type: Type.NUMBER },
                      lat: { type: Type.NUMBER },
                      zoom: { type: Type.NUMBER },
                    },
                  },
                  cameraTo: {
                    type: Type.OBJECT,
                    properties: {
                      lon: { type: Type.NUMBER },
                      lat: { type: Type.NUMBER },
                      zoom: { type: Type.NUMBER },
                    },
                  },
                  highlights: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        regionId: { type: Type.STRING },
                        color: { type: Type.STRING },
                        label: { type: Type.STRING },
                        flag: { type: Type.STRING },
                        opacity: { type: Type.NUMBER },
                        pulse: { type: Type.BOOLEAN },
                      },
                      required: ['regionId', 'color', 'label'],
                    },
                  },
                  borderLines: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        color: { type: Type.STRING },
                        dashed: { type: Type.BOOLEAN },
                        points: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.ARRAY,
                            items: { type: Type.NUMBER },
                          },
                        },
                      },
                    },
                  },
                  badges: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        icon: { type: Type.STRING },
                        label: { type: Type.STRING },
                        accentColor: { type: Type.STRING },
                        lonLat: {
                          type: Type.ARRAY,
                          items: { type: Type.NUMBER },
                        },
                        screenPos: {
                          type: Type.OBJECT,
                          properties: {
                            x: { type: Type.NUMBER },
                            y: { type: Type.NUMBER },
                          },
                        },
                      },
                      required: ['icon'],
                    },
                  },
                  characters: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        role: { type: Type.STRING },
                        position: { type: Type.STRING },
                        shirtColor: { type: Type.STRING },
                        skinColor: { type: Type.STRING },
                        expression: { type: Type.STRING },
                        pose: { type: Type.STRING },
                        isSpeaking: { type: Type.BOOLEAN },
                      },
                      required: ['name'],
                    },
                  },
                  backgroundColor: { type: Type.STRING },
                  sfx: {
                    type: Type.STRING,
                    description: 'Optional sound effect on scene entry: none | whoosh | pop | impact | highlighter | chime',
                  },
                  transition: {
                    type: Type.STRING,
                    description: 'Use "cut" for ~80-85% of scenes. Only use fade | slide | wipe | light_leak on genuine Act/chapter/time-jump boundaries (isActBoundary=true).',
                  },
                  isActBoundary: {
                    type: Type.BOOLEAN,
                    description: 'Set true ONLY when starting a major new Act, chapter, or time-jump (authorizes motivated transitions/SFX).',
                  },
                  editorialNote: {
                    type: Type.STRING,
                    description: 'Optional concise editor motivation for this cut/visual choice.',
                  },
                  texture: {
                    type: Type.STRING,
                    description: 'Background tactile texture: dark_paper | parchment | blueprint | corkboard | clean',
                  },
                  mood: {
                    type: Type.STRING,
                    description: 'Mood/camera energy: explaining | serious | shocked | tension | triumph',
                  },
                  collage: {
                    type: Type.OBJECT,
                    description: 'Required when kind="collage". 2.5D parallax cutout stage with character angles and evidence card.',
                    properties: {
                      mood: { type: Type.STRING },
                      characterUrl: { type: Type.STRING },
                      altCharacterUrl: { type: Type.STRING },
                      angleSwapAtSec: { type: Type.NUMBER },
                      characterSide: { type: Type.STRING },
                      characterStickerBorder: { type: Type.BOOLEAN },
                      backgroundPhotoUrl: { type: Type.STRING },
                      evidencePhotoUrl: { type: Type.STRING },
                      evidenceTitle: { type: Type.STRING },
                      evidencePoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                      reactionTag: { type: Type.STRING },
                    },
                  },
                  microBeats: {
                    type: Type.ARRAY,
                    description: 'Timed visual changes every 2-3 seconds inside the scene. ALL coordinates MUST be percentages (0-100), NOT pixel values!',
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        atSec: { type: Type.NUMBER },
                        durationSec: { type: Type.NUMBER },
                        kind: { type: Type.STRING, description: 'rough_circle | rough_underline | rough_arrow | rough_box | stamp | callout_pill | punch_zoom' },
                        text: { type: Type.STRING },
                        x: { type: Type.NUMBER, description: 'Horizontal center position as PERCENTAGE 0-100 (NEVER pixels like 540 or 960)' },
                        y: { type: Type.NUMBER, description: 'Vertical center position as PERCENTAGE 0-100 (NEVER pixels)' },
                        width: { type: Type.NUMBER, description: 'Box/circle width as PERCENTAGE 4-90 (NEVER pixels)' },
                        height: { type: Type.NUMBER, description: 'Box/circle height as PERCENTAGE 4-80 (NEVER pixels)' },
                        toX: { type: Type.NUMBER, description: 'Arrow target X as PERCENTAGE 0-100' },
                        toY: { type: Type.NUMBER, description: 'Arrow target Y as PERCENTAGE 0-100' },
                        color: { type: Type.STRING },
                        sfx: { type: Type.STRING },
                      },
                      required: ['atSec', 'kind'],
                    },
                  },
                  paintPanel: {
                    type: Type.OBJECT,
                    description: 'Required when kind="paint_panel" (AXXOR / Paint Explainer stick-figure comic panel on #d4d4d4 light-gray canvas).',
                    properties: {
                      layout: { type: Type.STRING, description: 'single | split_compare | diagram | scene_room' },
                      canvasColor: { type: Type.STRING, description: 'Background color, default #d4d4d4' },
                      topTitle: { type: Type.STRING },
                      leftTitle: { type: Type.STRING },
                      rightTitle: { type: Type.STRING },
                      captionStyle: { type: Type.STRING, description: 'comic_strip | clean_dark' },
                      handdrawnBullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                      actors: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            name: { type: Type.STRING },
                            role: { type: Type.STRING, description: 'narrator | scientist | mom | baby | caveman | citizen | boss' },
                            position: { type: Type.STRING, description: 'left | center | right' },
                            outfitColor: { type: Type.STRING },
                            pantsColor: { type: Type.STRING },
                            hairStyle: { type: Type.STRING, description: 'none | tuft | bun | spiky | glasses | hat | beard' },
                            expression: { type: Type.STRING, description: 'happy | smug | shocked | confused | angry | sad | sleepy | curious' },
                            pose: { type: Type.STRING, description: 'idle | explaining | pointing_left | pointing_right | shrugging | arms_up | sitting' },
                            isSpeaking: { type: Type.BOOLEAN },
                            speechBubble: { type: Type.STRING },
                          },
                        },
                      },
                      props: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            kind: {
                              type: Type.STRING,
                              description: 'cat_domestic | cat_wild | baby_face | cat_face | brain | heart | campfire | lightbulb | money | phone | earth | chart_up | clock | vault_image | custom_svg',
                            },
                            label: { type: Type.STRING },
                            x: { type: Type.NUMBER, description: 'PERCENTAGE 5-95' },
                            y: { type: Type.NUMBER, description: 'PERCENTAGE 10-90' },
                            scale: { type: Type.NUMBER, description: '0.4 to 2.2' },
                            imageUrl: { type: Type.STRING, description: 'Local Vault URL when kind="vault_image"' },
                            svgMarkup: { type: Type.STRING, description: 'Clean inline SVG elements (no <script>) when kind="custom_svg" inside viewBox="0 0 240 240"' },
                          },
                        },
                      },
                    },
                  },
                  newspaper: {
                    type: Type.OBJECT,
                    description: 'Required when kind="newspaper". Shows clipping card with animated yellow highlighter.',
                    properties: {
                      publication: { type: Type.STRING },
                      date: { type: Type.STRING },
                      articleTitle: { type: Type.STRING },
                      highlightedSnippet: { type: Type.STRING },
                      bodyExcerpt: { type: Type.STRING },
                      sourceCitation: { type: Type.STRING },
                    },
                  },
                  timeline: {
                    type: Type.OBJECT,
                    description: 'Required when kind="timeline". Horizontal milestone timeline (2-7 events).',
                    properties: {
                      events: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            year: { type: Type.STRING },
                            title: { type: Type.STRING },
                            detail: { type: Type.STRING },
                            active: { type: Type.BOOLEAN },
                          },
                        },
                      },
                    },
                  },
                  statChart: {
                    type: Type.OBJECT,
                    description: 'Required when kind="stat_chart". Hero number counter + animated bar chart.',
                    properties: {
                      heroNumber: { type: Type.STRING },
                      heroLabel: { type: Type.STRING },
                      sourceCitation: { type: Type.STRING },
                      bars: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            label: { type: Type.STRING },
                            value: { type: Type.NUMBER },
                            displayValue: { type: Type.STRING },
                            color: { type: Type.STRING },
                          },
                        },
                      },
                    },
                  },
                  comparison: {
                    type: Type.OBJECT,
                    description: 'Required when kind="comparison". Left vs Right split-screen.',
                    properties: {
                      leftTitle: { type: Type.STRING },
                      leftColor: { type: Type.STRING },
                      leftPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                      rightTitle: { type: Type.STRING },
                      rightColor: { type: Type.STRING },
                      rightPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                  },
                  quote: {
                    type: Type.OBJECT,
                    description: 'Required when kind="quote_card".',
                    properties: {
                      text: { type: Type.STRING },
                      author: { type: Type.STRING },
                      roleOrSource: { type: Type.STRING },
                    },
                  },
                  imageUrl: { type: Type.STRING },
                },
                required: ['id', 'kind', 'startSec', 'endSec'],
              },
            },
          },
          required: ['meta', 'script', 'scenes'],
        },
      },
      required: ['blueprint'],
    },
  },
  {
    name: 'render_preview_stills',
    description:
      'Renders 2 to 3 PNG still frames from the saved Remotion blueprint so the creator can visually verify typography, colors, and map framing.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        timestampsSec: {
          type: Type.ARRAY,
          items: { type: Type.NUMBER },
          description: 'Timestamps in seconds to render preview stills.',
        },
      },
    },
  },
  {
    name: 'critique_preview_stills',
    description:
      'Runs Gemini Vision Art-Director QA on the latest rendered PNG preview frames to catch text overlap, poor readability, clutter, bad framing, or style flaws before final export.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        focusNote: {
          type: Type.STRING,
          description: 'Optional area to check closely (e.g. Bengali subtitle contrast or split_compare alignment).',
        },
      },
    },
  },
  {
    name: 'render_final_video',
    description:
      'Renders the full MP4 video locally using Remotion and FFmpeg. Only call this when autoRender is requested or the user asked to render the final MP4.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        reason: {
          type: Type.STRING,
          description: 'Short description of the video being rendered.',
        },
      },
    },
  },
];

export interface AgentRunParams {
  projectId: string;
  apiKey: string;
  model: string;
  prompt: string;
  stylePreset: StylePreset;
  aspectRatio: AspectRatio;
  language: VideoLanguage;
  channelWatermark?: string;
  referencePath?: string;
  referenceFolder?: string;
  referenceYoutubeUrl?: string;
  voiceoverPath?: string;
  voiceoverUrl?: string;
  voiceoverDurationSec?: number;
  bgMusicUrl?: string;
  bgMusicVolume?: number;
  approvedBrief?: DirectorBrief | null;
  styleProfile?: SeriesStyleProfile | null;
  currentBlueprint?: VideoBlueprint | null;
  autoRender?: boolean;
  serverOrigin: string;
}

export function isHttpUrl(val?: string): boolean {
  return Boolean(val && /^https?:\/\//i.test(val.trim()));
}

function clampNum(val: number, min: number, max: number): number {
  return Number(Math.min(max, Math.max(min, val)).toFixed(2));
}

function sanitizeSvgMarkup(markup: unknown): string | undefined {
  if (typeof markup !== 'string') return undefined;
  return markup
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .trim();
}

export function sanitizeRawBlueprint(raw: unknown, aspectRatio: AspectRatio): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.scenes)) return raw;

  const canvasW = aspectRatio === '9:16' ? 1080 : 1920;
  const canvasH = aspectRatio === '9:16' ? 1920 : 1080;

  const normalizeX = (n: unknown, min = 0, max = 100): number | undefined => {
    if (typeof n !== 'number' || Number.isNaN(n)) return undefined;
    const pct = n > max ? (n / canvasW) * 100 : n;
    return clampNum(pct, min, max);
  };

  const normalizeY = (n: unknown, min = 0, max = 100): number | undefined => {
    if (typeof n !== 'number' || Number.isNaN(n)) return undefined;
    const pct = n > max ? (n / canvasH) * 100 : n;
    return clampNum(pct, min, max);
  };

  return {
    ...obj,
    scenes: obj.scenes.map((scene) => {
      if (!scene || typeof scene !== 'object') return scene;
      const s = { ...(scene as Record<string, unknown>) };

      if (Array.isArray(s.microBeats)) {
        s.microBeats = s.microBeats.map((b) => {
          if (!b || typeof b !== 'object') return b;
          const beat = { ...(b as Record<string, unknown>) };
          if (beat.x !== undefined) beat.x = normalizeX(beat.x, 0, 100);
          if (beat.y !== undefined) beat.y = normalizeY(beat.y, 0, 100);
          if (beat.toX !== undefined) beat.toX = normalizeX(beat.toX, 0, 100);
          if (beat.toY !== undefined) beat.toY = normalizeY(beat.toY, 0, 100);
          if (beat.width !== undefined) beat.width = normalizeX(beat.width, 4, 90);
          if (beat.height !== undefined) beat.height = normalizeY(beat.height, 4, 80);
          if (typeof beat.durationSec === 'number') {
            beat.durationSec = Math.max(0.4, beat.durationSec);
          }
          return beat;
        });
      }

      if (s.paintPanel && typeof s.paintPanel === 'object') {
        const pp = { ...(s.paintPanel as Record<string, unknown>) };
        if (Array.isArray(pp.props)) {
          pp.props = pp.props.map((p) => {
            if (!p || typeof p !== 'object') return p;
            const prop = { ...(p as Record<string, unknown>) };
            if (prop.x !== undefined) prop.x = normalizeX(prop.x, 0, 100);
            if (prop.y !== undefined) prop.y = normalizeY(prop.y, 0, 100);
            if (typeof prop.scale === 'number' && !Number.isNaN(prop.scale)) {
              prop.scale = clampNum(prop.scale, 0.3, 2.5);
            }
            if (prop.svgMarkup !== undefined) {
              prop.svgMarkup = sanitizeSvgMarkup(prop.svgMarkup);
            }
            return prop;
          });
        }
        s.paintPanel = pp;
      }

      return s;
    }),
  };
}

function normalizeBlueprint(
  raw: VideoBlueprint,
  params: AgentRunParams,
): VideoBlueprint {
  const sorted = [...raw.scenes].sort((a, b) => a.startSec - b.startSec);
  const targetDuration = params.voiceoverDurationSec
    ? Math.max(3, Number(params.voiceoverDurationSec.toFixed(2)))
    : Math.max(3, raw.meta.durationSec);

  // Enforce gapless contiguous timeline
  let cursor = 0;
  const fixedScenes = sorted.map((scene, idx) => {
    const startSec = idx === 0 ? 0 : cursor;
    const rawSpan = Math.max(1.5, scene.endSec - scene.startSec);
    const isLast = idx === sorted.length - 1;
    const endSec = isLast
      ? Math.max(startSec + 1.5, targetDuration)
      : Number((startSec + rawSpan).toFixed(2));
    cursor = endSec;
    return {
      ...scene,
      startSec: Number(startSec.toFixed(2)),
      endSec: Number(endSec.toFixed(2)),
    };
  });

  const finalDuration = fixedScenes[fixedScenes.length - 1]?.endSec ?? targetDuration;

  return {
    ...raw,
    meta: {
      ...raw.meta,
      fps: raw.meta.fps || 30,
      durationSec: finalDuration,
      aspectRatio: raw.meta.aspectRatio || params.aspectRatio,
      language: raw.meta.language || params.language,
      stylePreset: raw.meta.stylePreset || params.stylePreset,
      channelWatermark: raw.meta.channelWatermark ?? params.channelWatermark,
      audioUrl: params.voiceoverUrl || raw.meta.audioUrl,
      audioVolume: raw.meta.audioVolume ?? 1,
      bgMusicUrl: params.bgMusicUrl || raw.meta.bgMusicUrl,
      bgMusicVolume: params.bgMusicVolume ?? raw.meta.bgMusicVolume ?? 0.14,
    },
    scenes: fixedScenes,
  };
}

export async function runAgentToolLoop(
  params: AgentRunParams,
  emit: (event: AgentEvent) => void,
): Promise<void> {
  const ai = new GoogleGenAI({ apiKey: params.apiKey.trim() });
  const nowIso = () => new Date().toISOString();

  await updateProjectMeta(params.projectId, { status: 'building', lastError: undefined });
  emit({ type: 'status', timestamp: nowIso(), message: 'Initializing Anti-premiere Agent...' });

  let latestBlueprint: VideoBlueprint | null = params.currentBlueprint ?? null;
  let latestAlignment: VoiceoverAlignmentResult | null = null;
  let latestPreviewPaths: string[] = [];
  let criticRuns = 0;
  let renderedFinalMp4 = false;
  let activeModel = params.model;

  const showBible = SHOW_BIBLES[params.stylePreset] ?? SHOW_BIBLES.map_explainer;

  const systemInstruction = `You are the Senior Documentary Editor & Showrunner for "Anti-premiere". You build cohesive, human-edited Remotion video blueprints by calling local tools step-by-step.

LOCKED SHOW BIBLE (${showBible.label}):
- backgroundColor: ${showBible.bgColor} | surface: ${showBible.surfaceColor} | ink: ${showBible.inkColor}
- accentColor: ${showBible.accentColor} | alertColor: ${showBible.alertColor} | defaultTexture: ${showBible.defaultTexture}
- Stick to this ONE cohesive palette & hierarchy across the entire video. Never throw random rainbow colors at unrelated elements.

Available workflow rules:
1. If a reference video, YouTube URL, or folder is configured (${params.referenceYoutubeUrl || params.referencePath || params.referenceFolder || 'none'}), call inspect_reference_media first to gather style cues and factual points.
2. If a voiceover file is attached (${params.voiceoverPath ? `YES, ${params.voiceoverDurationSec ?? '?'}s` : 'NO'}), call analyze_voiceover_audio to get exact timestamped narration beats.
3. Call find_matching_characters and list_local_photos to check what character cutouts/angles and photos the user uploaded in their local Vault. If historical/real-world photos are helpful and missing, call fetch_wikimedia_images to fetch free archival photos locally (NEVER generate images).
4. For map explainer or kinetic scenes mentioning countries/regions, ALWAYS call lookup_geo_regions first so every regionId, lon/lat, and zoom level is grounded in the offline GeoJSON catalog! Never guess regionId spelling.
5. Call write_video_blueprint following STRICT HUMAN-EDITED EDITORIAL GRAMMAR (do NOT make random TikTok spam!):
   - Supported scene kinds:
     * "paint_panel" (paintPanel: { layout: "single"|"split_compare"|"diagram"|"scene_room", canvasColor: "#d4d4d4", topTitle, leftTitle, rightTitle, actors: [{ name, role, position, outfitColor, pantsColor, hairStyle, expression, pose, isSpeaking, speechBubble }], props: [{ kind, label, x, y, scale, imageUrl, svgMarkup }], handdrawnBullets }) — AXXOR / Paint Explainer minimalist 2D stick-figure style on bright #d4d4d4 canvas! In split_compare, keep actors on "left" or "right" (never "center").
     * "collage" (collage: { mood, characterUrl, altCharacterUrl, angleSwapAtSec, characterSide, characterStickerBorder, backgroundPhotoUrl, evidencePhotoUrl, evidenceTitle, evidencePoints, reactionTag }) — use local cutouts from find_matching_characters!
     * "map" (cameraFrom, cameraTo, highlights, borderLines, badges)
     * "newspaper" (newspaper: { publication, date, articleTitle, highlightedSnippet, bodyExcerpt, sourceCitation } — animates a yellow highlighter sweep)
     * "timeline" (timeline: { events: [{ year, title, detail, active }] })
     * "stat_chart" (statChart: { heroNumber, heroLabel, bars: [{ label, value, displayValue, color }], sourceCitation })
     * "comparison" (comparison: { leftTitle, leftColor, leftPoints, rightTitle, rightColor, rightPoints })
     * "quote_card" (quote: { text, author, roleOrSource })
     * "title_card" (headline, subheadline, yearBadge)
     * "cartoon_2d" (characters[])
     * "ken_burns" (imageUrl from Wikimedia/local photos + slow zoom/pan)
   - ${params.stylePreset === 'paint_explainer' ? 'PAINT EXPLAINER MODE ACTIVE: Predominantly use kind="paint_panel" (canvasColor "#d4d4d4") mimicking AXXOR / Paint Explainer videos! Swap actor expressions, poses, and clean layouts (single, split_compare, diagram, scene_room) naturally with each spoken thought. Combine built-in props (cat_domestic, cat_wild, baby_face, cat_face, brain, heart, campfire, lightbulb, money, phone, earth, chart_up, clock), uploaded Vault doodle props (kind="vault_image"), OR clean thick-outline custom_svg markup!' : 'EVOLVING STAGE & RESTRAINT RULE: Hold ONE cohesive visual world (e.g., the same map zoomed progressively, or one dossier collage) across related sentences instead of randomly hopping scene kinds every 3s. Use at most 1-2 motivated "microBeats" per scene (spaced >=2s apart; ZERO clutter on title_card/quote_card/newspaper). All microBeats x/y/width/height/toX/toY are PERCENTAGES 0-100, NEVER pixel coordinates!'}
   - 80/20 TRANSITION RESTRAINT: Use transition="cut" for ~80-85% of scenes. Only use "fade", "slide", "wipe", or "light_leak" when isActBoundary=true (major Act/chapter/time-jump). Never put flashy transitions back-to-back.
   - AUDIO RESTRAINT (MAX 1 SFX PER 4-6 SECONDS): Most scenes should use sfx="none" so the voiceover breathes! Only fire SFX when genuinely motivated: "whoosh" (map camera pan/Act boundary), "highlighter" (newspaper/underline), "pop" (stat_chart/comparison/callout), "impact" (hook/stamp/shocked reveal), "chime" (timeline/quote).
   - 3-BEAT HOOK (FIRST 5 SECONDS): Start immediately at 0s with a compelling visual anomaly/claim -> proof tease or high-stakes question -> open loop into Act 1. Never open with a slow logo intro.
   - Supported badge icons ONLY: crown, soldier, swords, treaty, shield, scroll, star, globe, alert, flag, arrow.
   - Anti-clutter: max 1 hero visual + 1 concise text focus per frame (Bengali/Hindi/English headlines under 8 words, subtitles under 15 words).
6. After write_video_blueprint succeeds, call render_preview_stills to produce real PNG frames, then call critique_preview_stills once to visually inspect them for overlap, readability, clutter, or framing issues. If passed=false, fix only those flagged scenes via write_video_blueprint and re-render preview stills once.
7. ${params.autoRender ? 'Finally, call render_final_video to encode the final MP4.' : 'Do NOT call render_final_video unless the creator explicitly asked for immediate MP4 export; stop after render_preview_stills + critique_preview_stills so the creator can preview live in the Remotion Player first.'}
8. If a tool returns an error, inspect it and fix your arguments on the next tool call.`;

  const initialUserContext = [
    `Creative Direction: ${params.prompt}`,
    `Settings: preset=${params.stylePreset}, aspectRatio=${params.aspectRatio}, language=${params.language}, autoRender=${Boolean(params.autoRender)}`,
    params.referenceYoutubeUrl ? `Reference YouTube URL: ${params.referenceYoutubeUrl}` : '',
    params.referencePath ? `Reference Video File: ${params.referencePath}` : '',
    params.referenceFolder ? `Reference Folder: ${params.referenceFolder}` : '',
    params.styleProfile
      ? `Target Editing Style Profile:\n${JSON.stringify(params.styleProfile, null, 2)}`
      : '',
    params.voiceoverPath
      ? `Voiceover Audio Uploaded: ${path.basename(params.voiceoverPath)} (exact duration: ${params.voiceoverDurationSec}s)`
      : 'No voiceover uploaded yet (generate timed scenes & script ready for AI Studio TTS).',
    params.approvedBrief
      ? `Approved Stage-1 Director Brief:\n${JSON.stringify(params.approvedBrief, null, 2)}`
      : '',
    params.currentBlueprint
      ? `Existing Blueprint (if modifying/refining):\n${JSON.stringify(params.currentBlueprint, null, 2)}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const contents: Content[] = [{ role: 'user', parts: [{ text: initialUserContext }] }];

  const MAX_TURNS = 14;
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const { response, usedModel } = await generateContentWithFailover(
      ai,
      activeModel,
      {
        contents,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
          temperature: 0.4,
        },
      },
      (msg) => emit({ type: 'status', timestamp: nowIso(), message: msg }),
    );
    if (usedModel !== activeModel) {
      activeModel = usedModel;
      emit({
        type: 'status',
        timestamp: nowIso(),
        message: `Switched active agent model to ${activeModel}.`,
      });
    }

    const candidateContent = response.candidates?.[0]?.content;
    if (candidateContent) {
      contents.push(candidateContent);
    }

    if (response.text && response.text.trim()) {
      emit({ type: 'thought', timestamp: nowIso(), text: response.text.trim() });
    }

    const calls = response.functionCalls;
    if (!calls || calls.length === 0) {
      const nextStatus = renderedFinalMp4 ? 'rendered' : latestBlueprint ? 'ready' : 'draft';
      const updatedMeta = await updateProjectMeta(params.projectId, {
        status: nextStatus,
      });
      await syncShortStatusInParent(updatedMeta, {
        buildStatus: renderedFinalMp4 ? 'rendered' : latestBlueprint ? 'ready' : 'script_ready',
      });
      await syncChapterStatusInParent(updatedMeta, {
        buildStatus: renderedFinalMp4 ? 'rendered' : latestBlueprint ? 'ready' : 'script_ready',
      });
      emit({
        type: 'done',
        timestamp: nowIso(),
        summary: response.text?.trim() || 'Build complete.',
      });
      return;
    }

    const responseParts: Part[] = [];

    for (const call of calls) {
      const toolName = call.name || 'unknown_tool';
      const args = (call.args ?? {}) as Record<string, unknown>;

      emit({ type: 'tool_call', timestamp: nowIso(), toolName, args });

      let resultObj: Record<string, unknown>;
      let ok = true;
      let summary = '';

      try {
        if (toolName === 'inspect_reference_media') {
          const override =
            typeof args.pathOverride === 'string' && args.pathOverride.trim()
              ? args.pathOverride.trim()
              : undefined;
          const targetYoutubeUrl = isHttpUrl(override)
            ? override
            : isHttpUrl(params.referencePath)
              ? params.referencePath
              : params.referenceYoutubeUrl;
          let targetFile = isHttpUrl(override)
            ? undefined
            : override || (isHttpUrl(params.referencePath) ? undefined : params.referencePath);
          let scannedFiles: Array<{ name: string; path: string; sizeMb: string }> = [];

          if (
            (args.mode === 'folder' || (!targetFile && !targetYoutubeUrl)) &&
            ((override && !isHttpUrl(override)) || params.referenceFolder)
          ) {
            const folder =
              override && !isHttpUrl(override) ? override : params.referenceFolder!;
            scannedFiles = await scanReferenceFolder(folder);
            if (!targetFile && scannedFiles.length > 0) {
              targetFile = scannedFiles[0].path;
            }
          }

          if (!targetFile && targetYoutubeUrl) {
            const { response: analysisResp, usedModel } = await generateContentWithFailover(
              ai,
              activeModel,
              {
                contents: [
                  {
                    role: 'user',
                    parts: [
                      createPartFromUri(targetYoutubeUrl, 'video/*'),
                      {
                        text: 'Analyze this YouTube reference video for style and factual inspiration ONLY (do NOT copy frames). Return concise JSON with: { "visualStyle": string, "colorPalette": string[], "pacingSecondsPerBeat": number, "keyFacts": string[], "hookTechnique": string }.',
                      },
                    ],
                  },
                ],
                config: { responseMimeType: 'application/json' },
              },
              (msg) => emit({ type: 'status', timestamp: nowIso(), message: msg }),
            );
            activeModel = usedModel;
            resultObj = {
              hasReference: true,
              analyzedYoutubeUrl: targetYoutubeUrl,
              analysis: analysisResp.text || '{}',
            };
            summary = `Analyzed YouTube reference video`;
          } else if (!targetFile) {
            resultObj = {
              hasReference: false,
              message: 'No reference video, YouTube URL, or folder was provided. Proceed using creator direction.',
            };
            summary = 'No reference attached — proceeding from brief.';
          } else {
            await fs.access(targetFile);
            const uploaded = await uploadFileAndWait(ai, targetFile);
            const { response: analysisResp, usedModel } = await generateContentWithFailover(
              ai,
              activeModel,
              {
                contents: [
                  {
                    role: 'user',
                    parts: [
                      createPartFromUri(uploaded.uri, uploaded.mimeType),
                      {
                        text: 'Analyze this reference video for style and factual inspiration ONLY (do NOT copy frames). Return concise JSON with: { "visualStyle": string, "colorPalette": string[], "pacingSecondsPerBeat": number, "keyFacts": string[], "hookTechnique": string }.',
                      },
                    ],
                  },
                ],
                config: { responseMimeType: 'application/json' },
              },
              (msg) => emit({ type: 'status', timestamp: nowIso(), message: msg }),
            );
            activeModel = usedModel;
            resultObj = {
              hasReference: true,
              analyzedFile: path.basename(targetFile),
              folderFiles: scannedFiles.slice(0, 8),
              analysis: analysisResp.text || '{}',
            };
            summary = `Analyzed reference video "${path.basename(targetFile)}"`;
          }
        } else if (toolName === 'analyze_voiceover_audio') {
          if (!params.voiceoverPath) {
            resultObj = {
              hasVoiceover: false,
              message: 'No voiceover audio uploaded. Build scenes for script timing.',
            };
            summary = 'No voiceover audio uploaded.';
          } else {
            const durationSec = await getAudioDurationSec(params.voiceoverPath);
            latestAlignment = await analyzeVoiceoverAlignment(
              params.voiceoverPath,
              params.language,
              params.approvedBrief?.script,
            );
            const uploadedAudio = await uploadFileAndWait(ai, params.voiceoverPath);
            const { response: audioResp, usedModel } = await generateContentWithFailover(
              ai,
              activeModel,
              {
                contents: [
                  {
                    role: 'user',
                    parts: [
                      createPartFromUri(uploadedAudio.uri, uploadedAudio.mimeType),
                      {
                        text: `Listen carefully to this ${durationSec}s voiceover audio (language hint: ${String(args.languageHint || params.language)}). Return concise JSON: { "durationSec": ${durationSec}, "transcript": string, "beats": [{ "startSec": number, "endSec": number, "text": string, "topic": string }] } covering 0 to ${durationSec}s. Align scene cuts close to these natural speech pauses whenever possible: ${JSON.stringify(latestAlignment.pauses.slice(0, 12))}.`,
                      },
                    ],
                  },
                ],
                config: { responseMimeType: 'application/json' },
              },
              (msg) => emit({ type: 'status', timestamp: nowIso(), message: msg }),
            );
            activeModel = usedModel;
            resultObj = {
              hasVoiceover: true,
              durationSec,
              alignmentMode: latestAlignment.mode,
              speechSegmentCount: latestAlignment.speechSegments.length,
              naturalPauses: latestAlignment.pauses.slice(0, 16),
              emphasisPointsSec: latestAlignment.emphasisPoints.slice(0, 12),
              wordTimingCount: latestAlignment.wordTimings.length,
              analysis: audioResp.text || '{}',
            };
            summary = `Analyzed voiceover (${durationSec}s, ${latestAlignment.mode}, ${latestAlignment.pauses.length} pauses, ${latestAlignment.wordTimings.length} words)`;
          }
        } else if (toolName === 'find_matching_characters') {
          const matches = await findMatchingCharacters({
            gender: typeof args.gender === 'string' ? args.gender : undefined,
            ageGroup: typeof args.ageGroup === 'string' ? args.ageGroup : undefined,
            angle: typeof args.angle === 'string' ? args.angle : undefined,
            role: typeof args.role === 'string' ? args.role : undefined,
            query: typeof args.query === 'string' ? args.query : undefined,
          });
          resultObj = {
            count: matches.length,
            characters: matches.slice(0, 8).map((m) => ({
              id: m.id,
              label: m.label,
              url: m.preferredUrl,
              gender: m.gender,
              ageGroup: m.ageGroup,
              angle: m.angle,
              role: m.role,
              hasCutout: Boolean(m.cutoutUrl),
            })),
          };
          summary = `Found ${matches.length} character(s) in Vault`;
        } else if (toolName === 'list_local_photos') {
          const photos = await listLocalPhotos(
            typeof args.query === 'string' ? args.query : undefined,
          );
          resultObj = {
            count: photos.length,
            photos: photos.slice(0, 12).map((p) => ({
              id: p.id,
              kind: p.kind,
              label: p.label,
              url: p.url,
              tags: p.tags,
            })),
          };
          summary = `Found ${photos.length} local photo/texture asset(s)`;
        } else if (toolName === 'fetch_wikimedia_images') {
          const query = String(args.query || '').trim();
          const limit = typeof args.limit === 'number' ? args.limit : 2;
          const images = await fetchWikimediaImages(params.projectId, query, limit);
          resultObj = { count: images.length, images };
          summary = `Downloaded ${images.length} Wikimedia photo(s) for "${query}"`;
        } else if (toolName === 'lookup_geo_regions') {
          const queries = Array.isArray(args.queries)
            ? args.queries.map((q) => String(q))
            : [];
          const matches = searchGeoRegions(queries);
          resultObj = { matches };
          const foundCount = matches.filter((m) => m.found).length;
          summary = `Resolved ${foundCount}/${matches.length} regions in offline GeoJSON catalog`;
        } else if (toolName === 'write_video_blueprint') {
          const sanitizedCandidate = sanitizeRawBlueprint(args.blueprint, params.aspectRatio);
          const validation = VideoBlueprintSchema.safeParse(sanitizedCandidate);
          if (!validation.success) {
            ok = false;
            const issues = validation.error.issues
              .slice(0, 8)
              .map((i) => `${i.path.join('.')}: ${i.message}`)
              .join('; ');
            resultObj = { ok: false, validationErrors: issues };
            summary = `Blueprint schema validation failed: ${issues}`;
          } else {
            const normalized = normalizeBlueprint(validation.data, params);
            // Auto-attach voiceover speech segments (for auto music ducking) & pause-aware word timings
            if (params.voiceoverPath && !latestAlignment) {
              try {
                latestAlignment = await analyzeVoiceoverAlignment(
                  params.voiceoverPath,
                  params.language,
                  normalized.script || params.approvedBrief?.script,
                );
              } catch (alignErr) {
                emit({
                  type: 'status',
                  timestamp: nowIso(),
                  message: `Audio alignment skipped: ${(alignErr as Error).message}`,
                });
              }
            }
            if (latestAlignment) {
              normalized.meta.speechSegments = latestAlignment.speechSegments;
              if (latestAlignment.wordTimings.length > 0) {
                normalized.meta.wordTimings = latestAlignment.wordTimings;
              } else {
                const combinedText =
                  normalized.script?.trim() ||
                  normalized.scenes
                    .map((s) => s.subtitle?.trim() || '')
                    .filter(Boolean)
                    .join(' ');
                if (combinedText) {
                  normalized.meta.wordTimings = distributeWordsAcrossSpeech(
                    combinedText,
                    latestAlignment.speechSegments,
                  );
                }
              }
            }
            const { blueprint: polished, report: editorialReport } =
              enforceEditorialGrammar(normalized);
            latestBlueprint = await saveProjectBlueprint(params.projectId, polished);
            emit({ type: 'blueprint_updated', timestamp: nowIso(), blueprint: latestBlueprint });
            resultObj = {
              ok: true,
              durationSec: latestBlueprint.meta.durationSec,
              sceneCount: latestBlueprint.scenes.length,
              editorialReport,
            };
            const trimInfo =
              editorialReport.downgradedTransitions ||
              editorialReport.mutedSfxCount ||
              editorialReport.trimmedMicroBeats
                ? ` [Editorial polish: ${editorialReport.cutsCount} cuts/${editorialReport.transitionsCount} trans, ${editorialReport.keptSfxCount} SFX kept/${editorialReport.mutedSfxCount} muted, ${editorialReport.trimmedMicroBeats} clutter trimmed]`
                : ` [Editorial polish: clean — ${editorialReport.cutsCount} cuts, ${editorialReport.keptSfxCount} SFX]`;
            summary = `Saved blueprint (${latestBlueprint.scenes.length} scenes, ${latestBlueprint.meta.durationSec}s)${trimInfo}`;
          }
        } else if (toolName === 'render_preview_stills') {
          if (!latestBlueprint) {
            ok = false;
            resultObj = {
              ok: false,
              error: 'No blueprint has been saved yet. Call write_video_blueprint first.',
            };
            summary = 'Preview failed: blueprint not written yet.';
          } else {
            const ts = Array.isArray(args.timestampsSec)
              ? args.timestampsSec.map(Number).filter(Number.isFinite)
              : [
                  0.8,
                  Math.max(1, latestBlueprint.meta.durationSec * 0.48),
                  Math.max(1.5, latestBlueprint.meta.durationSec * 0.85),
                ];
            const { previewUrls, previewPaths } = await renderPreviewStills(
              params.projectId,
              latestBlueprint,
              ts,
              params.serverOrigin,
            );
            latestPreviewPaths = previewPaths;
            await updateProjectMeta(params.projectId, { previewUrls, status: 'ready' });
            emit({ type: 'preview_ready', timestamp: nowIso(), previewUrls });
            resultObj = { ok: true, previewUrls };
            summary = `Rendered ${previewUrls.length} preview frames`;
          }
        } else if (toolName === 'critique_preview_stills') {
          if (!latestBlueprint || latestPreviewPaths.length === 0) {
            ok = false;
            resultObj = {
              ok: false,
              error: 'No preview frames available yet. Call render_preview_stills first.',
            };
            summary = 'Vision QA skipped: no preview frames rendered yet.';
          } else if (criticRuns >= 2) {
            resultObj = {
              ok: true,
              skipped: true,
              message: 'Maximum QA iterations reached (2). Proceed with current best frames.',
            };
            summary = 'Vision QA cap reached (2 passes).';
          } else {
            criticRuns++;
            const { report, usedModel } = await critiquePreviewStills({
              apiKey: params.apiKey,
              model: activeModel,
              previewPaths: latestPreviewPaths,
              blueprint: latestBlueprint,
              aspectRatio: params.aspectRatio,
              language: params.language,
            });
            activeModel = usedModel;
            resultObj = { ok: true, ...report };
            summary = `Vision QA ${report.overallScore}/10 (${report.passed ? 'PASS' : 'NEEDS FIX'}): ${report.issues.length} issue(s) — ${report.summary}`;
          }
        } else if (toolName === 'render_final_video') {
          if (!latestBlueprint) {
            ok = false;
            resultObj = {
              ok: false,
              error: 'No blueprint saved yet. Call write_video_blueprint first.',
            };
            summary = 'Render failed: no blueprint.';
          } else {
            await updateProjectMeta(params.projectId, { status: 'rendering' });
            const { outputPath, outputUrl } = await renderFinalVideo(
              params.projectId,
              latestBlueprint,
              (progress, stage) => {
                emit({ type: 'render_progress', timestamp: nowIso(), progress, stage });
              },
              params.serverOrigin,
            );
            const updatedMeta = await updateProjectMeta(params.projectId, {
              status: 'rendered',
              outputPath,
              outputUrl,
            });
            await syncShortStatusInParent(updatedMeta, {
              buildStatus: 'rendered',
              outputPath,
              outputUrl,
            });
            await syncChapterStatusInParent(updatedMeta, {
              buildStatus: 'rendered',
              outputPath,
              outputUrl,
            });
            renderedFinalMp4 = true;
            emit({ type: 'render_complete', timestamp: nowIso(), outputUrl, outputPath });
            resultObj = { ok: true, outputUrl, outputPath };
            summary = `Rendered final MP4 to ${outputPath}`;
          }
        } else {
          ok = false;
          resultObj = { error: `Unknown tool: ${toolName}` };
          summary = `Unknown tool: ${toolName}`;
        }
      } catch (err) {
        ok = false;
        const msg = err instanceof Error ? err.message : String(err);
        resultObj = { ok: false, error: msg };
        summary = `${toolName} error: ${msg}`;
      }

      emit({
        type: 'tool_result',
        timestamp: nowIso(),
        toolName,
        ok,
        summary,
        data: ok ? resultObj : undefined,
      });

      responseParts.push(
        createPartFromFunctionResponse(
          call.id ?? `${toolName}-${turn}`,
          toolName,
          resultObj,
        ),
      );
    }

    contents.push({ role: 'user', parts: responseParts });
  }

  const finalMeta = await getProjectMeta(params.projectId).catch(() => null);
  await updateProjectMeta(params.projectId, {
    status: latestBlueprint ? 'ready' : 'error',
    lastError: 'Agent reached maximum tool turns.',
  });
  if (finalMeta) {
    await syncShortStatusInParent(finalMeta, {
      buildStatus: latestBlueprint ? 'ready' : 'error',
    });
    await syncChapterStatusInParent(finalMeta, {
      buildStatus: latestBlueprint ? 'ready' : 'error',
    });
  }
  emit({
    type: 'done',
    timestamp: nowIso(),
    summary: 'Agent completed maximum turn budget.',
  });
}
