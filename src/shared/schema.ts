import { z } from 'zod';

export const VideoLanguageSchema = z.enum(['bn', 'hi', 'en']);
export type VideoLanguage = z.infer<typeof VideoLanguageSchema>;

export const StylePresetSchema = z.enum([
  'map_explainer',
  'cartoon_2d',
  'kinetic_doc',
  'paint_explainer',
]);
export type StylePreset = z.infer<typeof StylePresetSchema>;

export const AspectRatioSchema = z.enum(['9:16', '16:9']);
export type AspectRatio = z.infer<typeof AspectRatioSchema>;

export const IconKindSchema = z.enum([
  'crown',
  'soldier',
  'swords',
  'treaty',
  'shield',
  'scroll',
  'star',
  'globe',
  'alert',
  'flag',
  'arrow',
]);
export type IconKind = z.infer<typeof IconKindSchema>;

export const WordTimingSchema = z.object({
  word: z.string(),
  startSec: z.number().min(0),
  endSec: z.number().min(0),
});
export type WordTiming = z.infer<typeof WordTimingSchema>;

export const SpeechSegmentSchema = z.object({
  startSec: z.number().min(0),
  endSec: z.number().min(0),
});
export type SpeechSegment = z.infer<typeof SpeechSegmentSchema>;

export const VideoMetaSchema = z.object({
  title: z.string().min(1),
  language: VideoLanguageSchema.default('bn'),
  stylePreset: StylePresetSchema.default('map_explainer'),
  aspectRatio: AspectRatioSchema.default('9:16'),
  fps: z.number().int().min(24).max(60).default(30),
  durationSec: z.number().min(3).max(3600),
  channelWatermark: z.string().optional(),
  audioUrl: z.string().optional(),
  audioVolume: z.number().min(0).max(1.5).default(1),
  bgMusicUrl: z.string().optional(),
  bgMusicVolume: z.number().min(0).max(1).default(0.14),
  showBible: z.string().optional(),
  speechSegments: z.array(SpeechSegmentSchema).optional(),
  wordTimings: z.array(WordTimingSchema).optional(),
});
export type VideoMeta = z.infer<typeof VideoMetaSchema>;

export const CameraSchema = z.object({
  lon: z.number().min(-180).max(180),
  lat: z.number().min(-85).max(85),
  zoom: z.number().min(0.4).max(18),
});
export type MapCamera = z.infer<typeof CameraSchema>;

export const MapHighlightSchema = z.object({
  regionId: z.string().min(1),
  color: z.string().default('#facc15'),
  label: z.string().default(''),
  flag: z.string().optional(),
  opacity: z.number().min(0.1).max(1).default(0.86),
  pulse: z.boolean().optional(),
});
export type MapHighlight = z.infer<typeof MapHighlightSchema>;

export const BorderLineSchema = z.object({
  name: z.string().default(''),
  color: z.string().default('#ef4444'),
  points: z.array(z.tuple([z.number(), z.number()])).min(2),
  dashed: z.boolean().optional(),
});
export type BorderLine = z.infer<typeof BorderLineSchema>;

export const IconBadgeSchema = z.object({
  icon: IconKindSchema,
  label: z.string().optional(),
  lonLat: z.tuple([z.number(), z.number()]).optional(),
  screenPos: z
    .object({
      x: z.number().min(5).max(95),
      y: z.number().min(8).max(92),
    })
    .optional(),
  accentColor: z.string().optional(),
});
export type IconBadge = z.infer<typeof IconBadgeSchema>;

export const CartoonCharacterSchema = z.object({
  name: z.string().min(1),
  role: z.enum(['speaker', 'listener']).default('speaker'),
  position: z.enum(['left', 'center', 'right']).default('left'),
  shirtColor: z.string().default('#ef4444'),
  skinColor: z.string().default('#f2c094'),
  expression: z.enum(['neutral', 'happy', 'shocked', 'thinking']).default('neutral'),
  pose: z.enum(['idle', 'hand_up', 'pointing']).default('idle'),
  isSpeaking: z.boolean().default(false),
});
export type CartoonCharacter = z.infer<typeof CartoonCharacterSchema>;

export const SfxKindSchema = z.enum([
  'none',
  'whoosh',
  'pop',
  'impact',
  'highlighter',
  'chime',
]);
export type SfxKind = z.infer<typeof SfxKindSchema>;

export const NewspaperDataSchema = z.object({
  publication: z.string().optional(),
  date: z.string().optional(),
  articleTitle: z.string(),
  highlightedSnippet: z.string(),
  bodyExcerpt: z.string().optional(),
  sourceCitation: z.string().optional(),
});
export type NewspaperData = z.infer<typeof NewspaperDataSchema>;

export const TimelineEventSchema = z.object({
  year: z.string(),
  title: z.string(),
  detail: z.string().optional(),
  active: z.boolean().optional(),
});

export const TimelineDataSchema = z.object({
  events: z.array(TimelineEventSchema).min(2).max(7),
});
export type TimelineData = z.infer<typeof TimelineDataSchema>;

export const StatBarSchema = z.object({
  label: z.string(),
  value: z.number(),
  displayValue: z.string().optional(),
  color: z.string().optional(),
});

export const StatChartDataSchema = z.object({
  heroNumber: z.string().optional(),
  heroLabel: z.string().optional(),
  bars: z.array(StatBarSchema).optional(),
  sourceCitation: z.string().optional(),
});
export type StatChartData = z.infer<typeof StatChartDataSchema>;

export const ComparisonDataSchema = z.object({
  leftTitle: z.string(),
  leftColor: z.string().optional(),
  leftPoints: z.array(z.string()).min(1),
  rightTitle: z.string(),
  rightColor: z.string().optional(),
  rightPoints: z.array(z.string()).min(1),
});
export type ComparisonData = z.infer<typeof ComparisonDataSchema>;

export const QuoteDataSchema = z.object({
  text: z.string(),
  author: z.string(),
  roleOrSource: z.string().optional(),
});
export type QuoteData = z.infer<typeof QuoteDataSchema>;

export const SceneKindSchema = z.enum([
  'map',
  'title_card',
  'cartoon_2d',
  'newspaper',
  'timeline',
  'stat_chart',
  'comparison',
  'quote_card',
  'ken_burns',
  'collage',
  'paint_panel',
]);
export type SceneKind = z.infer<typeof SceneKindSchema>;

export const PaintActorSchema = z.object({
  name: z.string().default('Host'),
  role: z
    .enum(['narrator', 'scientist', 'mom', 'baby', 'caveman', 'citizen', 'boss'])
    .default('narrator'),
  position: z.enum(['left', 'center', 'right']).default('right'),
  outfitColor: z.string().default('#ffffff'),
  pantsColor: z.string().default('#1e293b'),
  hairStyle: z
    .enum(['none', 'tuft', 'bun', 'spiky', 'glasses', 'hat', 'beard'])
    .default('none'),
  expression: z
    .enum(['happy', 'smug', 'shocked', 'confused', 'angry', 'sad', 'sleepy', 'curious'])
    .default('happy'),
  pose: z
    .enum(['idle', 'explaining', 'pointing_left', 'pointing_right', 'shrugging', 'arms_up', 'sitting'])
    .default('explaining'),
  isSpeaking: z.boolean().default(true),
  speechBubble: z.string().optional(),
});
export type PaintActor = z.infer<typeof PaintActorSchema>;

export const PaintPropSchema = z.object({
  kind: z
    .enum([
      'cat_domestic',
      'cat_wild',
      'baby_face',
      'cat_face',
      'brain',
      'heart',
      'campfire',
      'lightbulb',
      'money',
      'phone',
      'earth',
      'chart_up',
      'clock',
      'vault_image',
      'custom_svg',
    ])
    .default('lightbulb'),
  label: z.string().optional(),
  x: z.number().min(0).max(100).default(35),
  y: z.number().min(0).max(100).default(55),
  scale: z.number().min(0.3).max(2.5).default(1),
  imageUrl: z.string().optional(),
  svgMarkup: z.string().optional(),
});
export type PaintProp = z.infer<typeof PaintPropSchema>;

export const PaintPanelDataSchema = z.object({
  layout: z.enum(['single', 'split_compare', 'diagram', 'scene_room']).default('single'),
  canvasColor: z.string().default('#d4d4d4'),
  topTitle: z.string().optional(),
  leftTitle: z.string().optional(),
  rightTitle: z.string().optional(),
  actors: z.array(PaintActorSchema).default([]),
  props: z.array(PaintPropSchema).default([]),
  handdrawnBullets: z.array(z.string()).optional(),
  captionStyle: z.enum(['clean_dark', 'comic_strip']).default('comic_strip'),
});
export type PaintPanelData = z.infer<typeof PaintPanelDataSchema>;

export const TransitionKindSchema = z.enum(['cut', 'fade', 'slide', 'wipe', 'light_leak']);
export type TransitionKind = z.infer<typeof TransitionKindSchema>;

export const TextureStyleSchema = z.enum([
  'dark_paper',
  'parchment',
  'blueprint',
  'corkboard',
  'clean',
]);
export type TextureStyle = z.infer<typeof TextureStyleSchema>;

export const MoodKindSchema = z.enum([
  'explaining',
  'serious',
  'shocked',
  'tension',
  'triumph',
]);
export type MoodKind = z.infer<typeof MoodKindSchema>;

export const MicroBeatSchema = z.object({
  atSec: z.number().min(0),
  durationSec: z.number().min(0.4).default(2.2),
  kind: z.enum([
    'rough_circle',
    'rough_underline',
    'rough_arrow',
    'rough_box',
    'stamp',
    'callout_pill',
    'punch_zoom',
  ]),
  text: z.string().optional(),
  x: z.number().min(0).max(100).optional(),
  y: z.number().min(0).max(100).optional(),
  width: z.number().min(4).max(90).optional(),
  height: z.number().min(4).max(80).optional(),
  toX: z.number().min(0).max(100).optional(),
  toY: z.number().min(0).max(100).optional(),
  color: z.string().optional(),
  sfx: SfxKindSchema.optional(),
});
export type MicroBeat = z.infer<typeof MicroBeatSchema>;

export const CollageDataSchema = z.object({
  mood: MoodKindSchema.default('explaining'),
  characterUrl: z.string().optional(),
  altCharacterUrl: z.string().optional(),
  angleSwapAtSec: z.number().min(0).optional(),
  characterSide: z.enum(['left', 'right', 'center']).default('left'),
  characterStickerBorder: z.boolean().default(true),
  backgroundPhotoUrl: z.string().optional(),
  evidencePhotoUrl: z.string().optional(),
  evidenceTitle: z.string().optional(),
  evidencePoints: z.array(z.string()).optional(),
  reactionTag: z.string().optional(),
});
export type CollageData = z.infer<typeof CollageDataSchema>;

export const CharacterGenderSchema = z.enum(['male', 'female', 'neutral', 'unknown']);
export const CharacterAgeSchema = z.enum(['child', 'young', 'middle_aged', 'elderly', 'unknown']);
export const CharacterAngleSchema = z.enum([
  'front',
  'left_3q',
  'right_3q',
  'side',
  'closeup',
  'full_body',
  'unknown',
]);

export const VaultAssetSchema = z.object({
  id: z.string(),
  kind: z.enum(['character', 'photo', 'texture']),
  filename: z.string(),
  relPath: z.string(),
  url: z.string(),
  cutoutUrl: z.string().optional(),
  label: z.string(),
  gender: CharacterGenderSchema.default('unknown'),
  ageGroup: CharacterAgeSchema.default('unknown'),
  angle: CharacterAngleSchema.default('unknown'),
  role: z.string().default(''),
  tags: z.array(z.string()).default([]),
  createdAt: z.string(),
});
export type VaultAsset = z.infer<typeof VaultAssetSchema>;

export const CastingSuggestionSchema = z.object({
  roleTitle: z.string(),
  gender: CharacterGenderSchema.default('neutral'),
  ageGroup: CharacterAgeSchema.default('young'),
  recommendedAngles: z.array(z.string()).default(['front', 'left_3q']),
  whyNeeded: z.string(),
  suggestedPrompt: z.string(),
  matchedVaultIds: z.array(z.string()).default([]),
});
export type CastingSuggestion = z.infer<typeof CastingSuggestionSchema>;

export const SceneSchema = z.object({
  id: z.string().min(1),
  kind: SceneKindSchema.default('map'),
  startSec: z.number().min(0),
  endSec: z.number().positive(),
  headline: z.string().optional(),
  subheadline: z.string().optional(),
  yearBadge: z.string().optional(),
  subtitle: z.string().optional(),
  sfx: SfxKindSchema.optional(),
  transition: TransitionKindSchema.optional(),
  isActBoundary: z.boolean().optional(),
  editorialNote: z.string().optional(),
  texture: TextureStyleSchema.optional(),
  mood: MoodKindSchema.optional(),
  collage: CollageDataSchema.optional(),
  microBeats: z.array(MicroBeatSchema).optional(),
  cameraFrom: CameraSchema.optional(),
  cameraTo: CameraSchema.optional(),
  highlights: z.array(MapHighlightSchema).default([]),
  borderLines: z.array(BorderLineSchema).default([]),
  badges: z.array(IconBadgeSchema).default([]),
  characters: z.array(CartoonCharacterSchema).optional(),
  paintPanel: PaintPanelDataSchema.optional(),
  newspaper: NewspaperDataSchema.optional(),
  timeline: TimelineDataSchema.optional(),
  statChart: StatChartDataSchema.optional(),
  comparison: ComparisonDataSchema.optional(),
  quote: QuoteDataSchema.optional(),
  imageUrl: z.string().optional(),
  backgroundColor: z.string().optional(),
});
export type VideoScene = z.infer<typeof SceneSchema>;

export const VideoBlueprintSchema = z.object({
  meta: VideoMetaSchema,
  script: z.string().default(''),
  scenes: z.array(SceneSchema).min(1),
});
export type VideoBlueprint = z.infer<typeof VideoBlueprintSchema>;

export const DirectorScenePlanSchema = z.object({
  startSec: z.number().min(0),
  endSec: z.number().positive(),
  visualGoal: z.string(),
  regions: z.array(z.string()).default([]),
  narration: z.string(),
});

export const DirectorBriefSchema = z.object({
  summary: z.string(),
  detectedStyle: z.string(),
  recommendedPreset: StylePresetSchema,
  estimatedDurationSec: z.number().min(3).max(180),
  script: z.string(),
  scenesPlan: z.array(DirectorScenePlanSchema).min(1),
  castingSuggestions: z.array(CastingSuggestionSchema).default([]),
  notes: z.string().default(''),
});
export type DirectorBrief = z.infer<typeof DirectorBriefSchema>;

export const SeriesStyleProfileSchema = z.object({
  visualStyle: z.string(),
  colorPalette: z.array(z.string()).default([]),
  pacingSecondsPerBeat: z.number().default(4.5),
  cameraMotionStyle: z.string(),
  hookTechnique: z.string(),
  typographyMood: z.string(),
  editingNotes: z.string().default(''),
});
export type SeriesStyleProfile = z.infer<typeof SeriesStyleProfileSchema>;

export const ShortEpisodeSchema = z.object({
  id: z.string(),
  index: z.number().int().min(1).max(3),
  title: z.string(),
  hookLine: z.string(),
  whyItWorks: z.string().default(''),
  estimatedDurationSec: z.number().min(10).max(90),
  voiceoverScript: z.string(),
  ttsNotes: z.string().default(''),
  scenesPlan: z.array(DirectorScenePlanSchema).min(1),
  linkedProjectId: z.string().optional(),
  voiceoverFilename: z.string().optional(),
  voiceoverDurationSec: z.number().optional(),
  voiceoverUrl: z.string().optional(),
  buildStatus: z
    .enum(['script_ready', 'audio_uploaded', 'building', 'ready', 'rendered', 'error'])
    .default('script_ready'),
  outputUrl: z.string().optional(),
  outputPath: z.string().optional(),
});
export type ShortEpisode = z.infer<typeof ShortEpisodeSchema>;

export const SeriesPlanSchema = z.object({
  sourceType: z.enum(['youtube', 'file', 'folder', 'prompt']),
  sourceUrl: z.string().optional(),
  sourceLabel: z.string(),
  overallSummary: z.string(),
  recommendedShortCount: z.number().int().min(1).max(3),
  reasoningForCount: z.string(),
  styleProfile: SeriesStyleProfileSchema,
  castingSuggestions: z.array(CastingSuggestionSchema).default([]),
  shorts: z.array(ShortEpisodeSchema).min(1).max(3),
});
export type SeriesPlan = z.infer<typeof SeriesPlanSchema>;

export const DocumentaryChapterSchema = z.object({
  id: z.string(),
  index: z.number().int().min(1).max(12),
  title: z.string(),
  purpose: z
    .enum(['hook', 'context', 'analysis', 'evidence', 'twist', 'conclusion'])
    .default('analysis'),
  estimatedDurationSec: z.number().min(15).max(360),
  voiceoverScript: z.string(),
  ttsNotes: z.string().default(''),
  keyFactsFromPdf: z.array(z.string()).default([]),
  scenesPlan: z.array(DirectorScenePlanSchema).min(1),
  linkedProjectId: z.string().optional(),
  voiceoverFilename: z.string().optional(),
  voiceoverDurationSec: z.number().optional(),
  voiceoverUrl: z.string().optional(),
  buildStatus: z
    .enum(['script_ready', 'audio_uploaded', 'building', 'ready', 'rendering', 'rendered', 'error'])
    .default('script_ready'),
  outputUrl: z.string().optional(),
  outputPath: z.string().optional(),
});
export type DocumentaryChapter = z.infer<typeof DocumentaryChapterSchema>;

export const DocumentaryPlanSchema = z.object({
  title: z.string(),
  targetDurationMin: z.number().min(2).max(30),
  sourceYoutubeUrl: z.string().optional(),
  pdfFilename: z.string().optional(),
  executiveSummary: z.string(),
  thumbnailIdeas: z.array(z.string()).default([]),
  styleProfile: SeriesStyleProfileSchema,
  castingSuggestions: z.array(CastingSuggestionSchema).default([]),
  chapters: z.array(DocumentaryChapterSchema).min(2).max(12),
  stitchedOutputUrl: z.string().optional(),
  stitchedOutputPath: z.string().optional(),
});
export type DocumentaryPlan = z.infer<typeof DocumentaryPlanSchema>;

export interface ProjectMeta {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  referencePath?: string;
  referenceFolder?: string;
  referenceYoutubeUrl?: string;
  referenceKind?: 'none' | 'file' | 'folder' | 'youtube';
  researchPdfPath?: string;
  researchPdfFilename?: string;
  bgMusicUrl?: string;
  seriesParentId?: string;
  shortId?: string;
  shortIndex?: number;
  docParentId?: string;
  chapterId?: string;
  chapterIndex?: number;
  voiceoverPath?: string;
  voiceoverFilename?: string;
  voiceoverDurationSec?: number;
  voiceoverUrl?: string;
  status: 'draft' | 'planned' | 'building' | 'ready' | 'rendering' | 'rendered' | 'error';
  outputUrl?: string;
  outputPath?: string;
  previewUrls: string[];
  lastPrompt?: string;
  lastError?: string;
}

export type AgentEvent =
  | { type: 'status'; timestamp: string; message: string }
  | { type: 'thought'; timestamp: string; text: string }
  | { type: 'tool_call'; timestamp: string; toolName: string; args: Record<string, unknown> }
  | { type: 'tool_result'; timestamp: string; toolName: string; ok: boolean; summary: string; data?: unknown }
  | { type: 'blueprint_updated'; timestamp: string; blueprint: VideoBlueprint }
  | { type: 'preview_ready'; timestamp: string; previewUrls: string[] }
  | { type: 'render_progress'; timestamp: string; progress: number; stage?: string }
  | { type: 'render_complete'; timestamp: string; outputUrl: string; outputPath: string }
  | { type: 'error'; timestamp: string; message: string }
  | { type: 'done'; timestamp: string; summary: string };
