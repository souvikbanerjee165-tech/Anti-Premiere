import type {
  MicroBeat,
  SfxKind,
  StylePreset,
  TextureStyle,
  VideoBlueprint,
  VideoScene,
} from './schema';

export interface ShowBible {
  id: StylePreset;
  label: string;
  bgColor: string;
  surfaceColor: string;
  inkColor: string;
  mutedInk: string;
  accentColor: string;
  alertColor: string;
  defaultTexture: TextureStyle;
  captionBg: string;
  captionBorder: string;
}

export const SHOW_BIBLES: Record<StylePreset, ShowBible> = {
  map_explainer: {
    id: 'map_explainer',
    label: 'Vox Tactical Atlas',
    bgColor: '#080c14',
    surfaceColor: '#111827',
    inkColor: '#f8fafc',
    mutedInk: '#cbd5e1',
    accentColor: '#facc15',
    alertColor: '#ef4444',
    defaultTexture: 'dark_paper',
    captionBg: 'rgba(8, 12, 20, 0.90)',
    captionBorder: 'rgba(250, 204, 21, 0.42)',
  },
  kinetic_doc: {
    id: 'kinetic_doc',
    label: 'Investigative Archive',
    bgColor: '#0c0f16',
    surfaceColor: '#171c28',
    inkColor: '#f8fafc',
    mutedInk: '#cbd5e1',
    accentColor: '#eab308',
    alertColor: '#dc2626',
    defaultTexture: 'parchment',
    captionBg: 'rgba(10, 13, 20, 0.92)',
    captionBorder: 'rgba(234, 179, 8, 0.40)',
  },
  paint_explainer: {
    id: 'paint_explainer',
    label: 'AXXOR Sketch Essay',
    bgColor: '#d4d4d4',
    surfaceColor: '#ffffff',
    inkColor: '#111111',
    mutedInk: '#334155',
    accentColor: '#facc15',
    alertColor: '#dc2626',
    defaultTexture: 'clean',
    captionBg: 'rgba(15, 18, 24, 0.92)',
    captionBorder: 'rgba(17, 17, 17, 0.85)',
  },
  cartoon_2d: {
    id: 'cartoon_2d',
    label: 'Editorial Storyboard',
    bgColor: '#101522',
    surfaceColor: '#1a2235',
    inkColor: '#f8fafc',
    mutedInk: '#cbd5e1',
    accentColor: '#38bdf8',
    alertColor: '#f97316',
    defaultTexture: 'dark_paper',
    captionBg: 'rgba(12, 16, 26, 0.90)',
    captionBorder: 'rgba(56, 189, 248, 0.40)',
  },
};

export interface EditorialReport {
  showBible: string;
  cutsCount: number;
  transitionsCount: number;
  downgradedTransitions: number;
  keptSfxCount: number;
  mutedSfxCount: number;
  trimmedMicroBeats: number;
  fixedSplitActors: number;
  notes: string[];
}

const MIN_SFX_GAP_SEC = 4.0;
const MIN_BEAT_GAP_SEC = 2.0;
const CLUTTER_FREE_KINDS = new Set<VideoScene['kind']>(['title_card', 'quote_card', 'newspaper']);

function isMotivatedSceneSfx(scene: VideoScene, sfx: SfxKind): boolean {
  if (sfx === 'none') return false;
  if (scene.startSec === 0 && sfx === 'impact') return true;
  switch (sfx) {
    case 'highlighter':
      return scene.kind === 'newspaper';
    case 'whoosh':
      return scene.kind === 'map' || Boolean(scene.isActBoundary);
    case 'impact':
      return scene.kind === 'title_card' || scene.mood === 'shocked' || Boolean(scene.isActBoundary);
    case 'pop':
      return scene.kind === 'stat_chart' || scene.kind === 'comparison' || scene.kind === 'paint_panel';
    case 'chime':
      return scene.kind === 'timeline' || scene.kind === 'quote_card';
    default:
      return false;
  }
}

function isMotivatedBeatSfx(beat: MicroBeat, sfx: SfxKind): boolean {
  if (sfx === 'none') return false;
  switch (sfx) {
    case 'highlighter':
      return beat.kind === 'rough_underline' || beat.kind === 'rough_box';
    case 'impact':
      return beat.kind === 'stamp' || beat.kind === 'punch_zoom';
    case 'pop':
      return beat.kind === 'callout_pill' || beat.kind === 'rough_circle';
    case 'whoosh':
      return beat.kind === 'rough_arrow';
    default:
      return false;
  }
}

export function enforceEditorialGrammar(blueprint: VideoBlueprint): {
  blueprint: VideoBlueprint;
  report: EditorialReport;
} {
  const preset: StylePreset = blueprint.meta.stylePreset || 'map_explainer';
  const bible = SHOW_BIBLES[preset] ?? SHOW_BIBLES.map_explainer;

  const notes: string[] = [];
  let cutsCount = 0;
  let transitionsCount = 0;
  let downgradedTransitions = 0;
  let keptSfxCount = 0;
  let mutedSfxCount = 0;
  let trimmedMicroBeats = 0;
  let fixedSplitActors = 0;

  const totalScenes = blueprint.scenes.length;
  const maxTransitions = Math.max(1, Math.floor(totalScenes * 0.22));
  let lastWasTransition = false;
  let lastSfxTimeSec = -999;

  const cleanedScenes: VideoScene[] = blueprint.scenes.map((origScene, idx) => {
    const scene: VideoScene = {
      ...origScene,
      backgroundColor: origScene.backgroundColor || bible.bgColor,
      texture:
        origScene.kind === 'paint_panel'
          ? origScene.texture ?? 'clean'
          : origScene.texture ?? bible.defaultTexture,
    };

    const sceneDur = Math.max(0.5, scene.endSec - scene.startSec);

    // 1. Transition restraint (~80-85% hard cuts, transitions only on Act/section boundaries)
    const requestedTransition = scene.transition ?? 'cut';
    const isBoundary =
      idx > 0 &&
      (Boolean(scene.isActBoundary) ||
        scene.kind === 'title_card' ||
        (origScene.kind !== blueprint.scenes[idx - 1].kind && scene.startSec - blueprint.scenes[idx - 1].startSec >= 6.5));

    if (idx === 0 || requestedTransition === 'cut') {
      scene.transition = 'cut';
      cutsCount++;
      lastWasTransition = false;
    } else if (isBoundary && !lastWasTransition && transitionsCount < maxTransitions) {
      scene.transition = requestedTransition;
      transitionsCount++;
      lastWasTransition = true;
    } else {
      scene.transition = 'cut';
      cutsCount++;
      downgradedTransitions++;
      lastWasTransition = false;
    }

    // 2. Scene SFX audio budget (max 1 SFX per ~4s, strictly motivated)
    const reqSceneSfx: SfxKind = scene.sfx ?? 'none';
    if (reqSceneSfx !== 'none') {
      const gapOk = scene.startSec - lastSfxTimeSec >= MIN_SFX_GAP_SEC || idx === 0;
      const motivated = isMotivatedSceneSfx(scene, reqSceneSfx);
      if (gapOk && motivated) {
        scene.sfx = reqSceneSfx;
        lastSfxTimeSec = scene.startSec;
        keptSfxCount++;
      } else {
        scene.sfx = 'none';
        mutedSfxCount++;
      }
    }

    // 3. Anti-clutter micro-beat budget
    if (Array.isArray(scene.microBeats) && scene.microBeats.length > 0) {
      if (CLUTTER_FREE_KINDS.has(scene.kind)) {
        trimmedMicroBeats += scene.microBeats.length;
        scene.microBeats = [];
      } else {
        const maxForScene = Math.min(2, Math.max(1, Math.floor(sceneDur / 2.5)));
        const sortedBeats = [...scene.microBeats].sort((a, b) => a.atSec - b.atSec);
        const keptBeats: MicroBeat[] = [];
        let lastBeatSec = -999;

        for (const rawBeat of sortedBeats) {
          if (keptBeats.length >= maxForScene) {
            trimmedMicroBeats++;
            continue;
          }
          if (rawBeat.atSec >= sceneDur - 0.35 || rawBeat.atSec - lastBeatSec < MIN_BEAT_GAP_SEC) {
            trimmedMicroBeats++;
            continue;
          }

          const beat: MicroBeat = {
            ...rawBeat,
            // Lock micro-beat highlight colors to Show Bible accent/alert palette
            color:
              rawBeat.kind === 'stamp' || rawBeat.kind === 'rough_arrow'
                ? rawBeat.color || bible.alertColor
                : rawBeat.color || bible.accentColor,
          };

          const reqBeatSfx: SfxKind = beat.sfx ?? 'none';
          if (reqBeatSfx !== 'none') {
            const absTime = scene.startSec + beat.atSec;
            const gapOk = absTime - lastSfxTimeSec >= MIN_SFX_GAP_SEC;
            const motivated = isMotivatedBeatSfx(beat, reqBeatSfx);
            if (gapOk && motivated) {
              beat.sfx = reqBeatSfx;
              lastSfxTimeSec = absTime;
              keptSfxCount++;
            } else {
              beat.sfx = 'none';
              mutedSfxCount++;
            }
          }

          keptBeats.push(beat);
          lastBeatSec = beat.atSec;
        }
        scene.microBeats = keptBeats;
      }
    }

    // 4. Paint Explainer split_compare cleanliness (never slice a stick figure down the center line)
    if (scene.kind === 'paint_panel' && scene.paintPanel) {
      const pp = { ...scene.paintPanel };
      pp.canvasColor = pp.canvasColor || bible.bgColor;
      if (pp.layout === 'split_compare' && Array.isArray(pp.actors)) {
        pp.actors = pp.actors.map((actor) => {
          if (actor.position === 'center') {
            fixedSplitActors++;
            return { ...actor, position: 'left' as const };
          }
          return actor;
        });
      }
      scene.paintPanel = pp;
    }

    return scene;
  });

  if (downgradedTransitions > 0) {
    notes.push(`Downgraded ${downgradedTransitions} unmotivated transition(s) to clean hard cuts.`);
  }
  if (mutedSfxCount > 0) {
    notes.push(`Muted ${mutedSfxCount} repetitive/unmotivated SFX trigger(s) to respect audio breathing room.`);
  }
  if (trimmedMicroBeats > 0) {
    notes.push(`Trimmed ${trimmedMicroBeats} cluttered/overlapping micro-beat(s).`);
  }
  if (fixedSplitActors > 0) {
    notes.push(`Shifted ${fixedSplitActors} center actor(s) off the split_compare divider line.`);
  }

  return {
    blueprint: {
      ...blueprint,
      meta: {
        ...blueprint.meta,
        showBible: bible.id,
      },
      scenes: cleanedScenes,
    },
    report: {
      showBible: bible.label,
      cutsCount,
      transitionsCount,
      downgradedTransitions,
      keptSfxCount,
      mutedSfxCount,
      trimmedMicroBeats,
      fixedSplitActors,
      notes,
    },
  };
}
