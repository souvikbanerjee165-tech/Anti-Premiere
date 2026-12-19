import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { LightLeak } from '@remotion/light-leaks';
import type { MicroBeat, SpeechSegment, StylePreset, VideoBlueprint, VideoScene } from '../shared/schema';
import { SHOW_BIBLES } from '../shared/editorialGrammar';
import { FONT_BENGALI } from './fonts';
import { MapStage } from './components/MapStage';
import { CartoonStage } from './components/CartoonStage';
import { PaintPanelStage } from './components/PaintPanelStage';
import { CollageStage } from './components/CollageStage';
import { TitleCardStage } from './components/TitleCardStage';
import { NewspaperStage } from './components/NewspaperStage';
import { TimelineStage } from './components/TimelineStage';
import { StatChartStage } from './components/StatChartStage';
import { ComparisonStage } from './components/ComparisonStage';
import { QuoteStage } from './components/QuoteStage';
import { TitleOverlay } from './components/TitleOverlay';
import { SubtitleBar } from './components/SubtitleBar';
import { FilmOverlay } from './components/FilmOverlay';
import { MicroBeatsOverlay } from './components/MicroBeatsOverlay';

export interface MainCompositionProps {
  blueprint: VideoBlueprint;
  assetBaseUrl?: string;
}

function resolveAssetUrl(url: string | undefined, assetBaseUrl: string): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('/') && assetBaseUrl) {
    return `${assetBaseUrl}${url}`;
  }
  return url;
}

function renderStage(
  scene: VideoScene,
  width: number,
  height: number,
  assetBaseUrl: string,
): React.ReactNode {
  switch (scene.kind) {
    case 'collage': {
      const resolvedCollage = scene.collage
        ? {
            ...scene.collage,
            characterUrl: resolveAssetUrl(scene.collage.characterUrl, assetBaseUrl),
            altCharacterUrl: resolveAssetUrl(scene.collage.altCharacterUrl, assetBaseUrl),
            backgroundPhotoUrl: resolveAssetUrl(
              scene.collage.backgroundPhotoUrl ?? scene.imageUrl,
              assetBaseUrl,
            ),
            evidencePhotoUrl: resolveAssetUrl(scene.collage.evidencePhotoUrl, assetBaseUrl),
          }
        : undefined;
      return (
        <CollageStage
          scene={scene}
          width={width}
          height={height}
          resolvedCollage={resolvedCollage}
        />
      );
    }
    case 'paint_panel': {
      const resolvedProps = scene.paintPanel?.props?.map((prop) => ({
        ...prop,
        imageUrl: resolveAssetUrl(prop.imageUrl, assetBaseUrl),
      }));
      return (
        <PaintPanelStage
          scene={scene}
          width={width}
          height={height}
          resolvedProps={resolvedProps}
        />
      );
    }
    case 'cartoon_2d':
      return <CartoonStage scene={scene} width={width} height={height} />;
    case 'title_card':
      return <TitleCardStage scene={scene} width={width} height={height} />;
    case 'newspaper':
      return <NewspaperStage scene={scene} width={width} height={height} />;
    case 'timeline':
      return <TimelineStage scene={scene} width={width} height={height} />;
    case 'stat_chart':
      return <StatChartStage scene={scene} width={width} height={height} />;
    case 'comparison':
      return <ComparisonStage scene={scene} width={width} height={height} />;
    case 'quote_card':
    case 'ken_burns':
      return (
        <QuoteStage
          scene={scene}
          width={width}
          height={height}
          resolvedImageUrl={resolveAssetUrl(scene.imageUrl, assetBaseUrl)}
        />
      );
    case 'map':
    default:
      return <MapStage scene={scene} width={width} height={height} assetBaseUrl={assetBaseUrl} />;
  }
}

const SceneTransitionWrapper: React.FC<{
  scene: VideoScene;
  width: number;
  height: number;
  children: React.ReactNode;
}> = ({ scene, width, height, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const kind = scene.transition ?? 'cut';

  let opacity = 1;
  let transform: string | undefined;
  let clipPath: string | undefined;

  if (kind === 'fade') {
    opacity = interpolate(frame, [0, 8], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
  } else if (kind === 'slide') {
    const s = spring({ frame, fps, config: { damping: 20, stiffness: 185 } });
    const tx = interpolate(s, [0, 1], [width * 0.14, 0]);
    opacity = interpolate(frame, [0, 6], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    transform = `translateX(${tx}px)`;
  } else if (kind === 'wipe') {
    const pct = interpolate(frame, [0, 9], [0, 100], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    clipPath = `inset(0 ${Math.max(0, 100 - pct)}% 0 0)`;
  }

  const showLightLeak = kind === 'light_leak' && frame < 18;
  const leakOpacity = showLightLeak
    ? interpolate(frame, [0, 5, 18], [0, 0.48, 0], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      })
    : 0;

  return (
    <AbsoluteFill style={{ opacity, transform, clipPath }}>
      {children}
      {showLightLeak ? (
        <AbsoluteFill style={{ opacity: leakOpacity, mixBlendMode: 'screen', pointerEvents: 'none', zIndex: 38 }}>
          <LightLeak seed={3} hueShift={24} width={width} height={height} />
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

const HIDE_TOP_OVERLAY_KINDS = new Set([
  'collage',
  'paint_panel',
  'title_card',
  'newspaper',
  'comparison',
  'quote_card',
]);

const PunchZoomWrapper: React.FC<{
  beats?: MicroBeat[];
  children: React.ReactNode;
}> = ({ beats, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  let zoomScale = 1;
  if (beats && beats.length > 0) {
    for (const beat of beats) {
      if (beat.kind !== 'punch_zoom') continue;
      const startFrame = Math.max(0, Math.round(beat.atSec * fps));
      const durFrames = Math.max(10, Math.round((beat.durationSec ?? 1.4) * fps));
      if (frame >= startFrame && frame <= startFrame + durFrames) {
        const punch = interpolate(
          frame,
          [startFrame, startFrame + Math.min(6, Math.round(durFrames * 0.25)), startFrame + durFrames],
          [1, 1.06, 1],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
        );
        zoomScale = Math.max(zoomScale, punch);
      }
    }
  }

  return (
    <AbsoluteFill
      style={zoomScale > 1.001 ? { transform: `scale(${zoomScale})` } : undefined}
    >
      {children}
    </AbsoluteFill>
  );
};

function computeDuckedMusicVolume(
  frame: number,
  fps: number,
  baseVolume: number,
  speechSegments?: SpeechSegment[],
): number {
  if (!speechSegments || speechSegments.length === 0) return baseVolume;
  const sec = frame / Math.max(1, fps);
  const rampSec = 0.28; // Smooth editorial fade down/up around speech

  // Duck factor: 0 = full pause swell (1.4x base), 1 = full duck under voice (0.52x base)
  let duckFactor = 0;
  for (const seg of speechSegments) {
    if (sec >= seg.startSec && sec <= seg.endSec) {
      duckFactor = 1;
      break;
    }
    if (sec >= seg.startSec - rampSec && sec < seg.startSec) {
      const p = (sec - (seg.startSec - rampSec)) / rampSec;
      duckFactor = Math.max(duckFactor, p);
    } else if (sec > seg.endSec && sec <= seg.endSec + rampSec) {
      const p = 1 - (sec - seg.endSec) / rampSec;
      duckFactor = Math.max(duckFactor, p);
    }
  }

  const pauseVol = Math.min(0.4, baseVolume * 1.45);
  const speechVol = Math.max(0.03, baseVolume * 0.52);
  return Number((pauseVol + (speechVol - pauseVol) * duckFactor).toFixed(4));
}

export const MainComposition: React.FC<MainCompositionProps> = ({
  blueprint,
  assetBaseUrl = '',
}) => {
  const { width, height, fps, durationInFrames: totalDurationFrames } = useVideoConfig();
  const isPortrait = height > width;
  const sortedScenes = [...blueprint.scenes].sort((a, b) => a.startSec - b.startSec);

  const biblePreset = (blueprint.meta.showBible || blueprint.meta.stylePreset || 'map_explainer') as StylePreset;
  const bible = SHOW_BIBLES[biblePreset] ?? SHOW_BIBLES.map_explainer;

  const mainAudio = resolveAssetUrl(blueprint.meta.audioUrl, assetBaseUrl);
  const bgMusic = resolveAssetUrl(blueprint.meta.bgMusicUrl, assetBaseUrl);
  const baseMusicVol = blueprint.meta.bgMusicVolume ?? 0.14;
  const speechSegments = blueprint.meta.speechSegments;

  return (
    <AbsoluteFill style={{ backgroundColor: bible.bgColor || '#070a10' }}>
      {mainAudio ? <Audio src={mainAudio} volume={blueprint.meta.audioVolume ?? 1} /> : null}
      {bgMusic ? (
        <Audio
          src={bgMusic}
          volume={(f) => computeDuckedMusicVolume(f, fps, baseMusicVol, speechSegments)}
          loop
        />
      ) : null}

      {sortedScenes.map((scene) => {
        const from = Math.max(0, Math.round(scene.startSec * fps));
        const durationInFrames = Math.max(1, Math.round((scene.endSec - scene.startSec) * fps));
        const sfxUrl =
          scene.sfx && scene.sfx !== 'none'
            ? resolveAssetUrl(`/library/sfx/${scene.sfx}.wav`, assetBaseUrl)
            : undefined;

        return (
          <Sequence key={scene.id} from={from} durationInFrames={durationInFrames}>
            <SceneTransitionWrapper scene={scene} width={width} height={height}>
              {sfxUrl ? <Audio src={sfxUrl} volume={0.24} /> : null}
              <PunchZoomWrapper beats={scene.microBeats}>
                {renderStage(scene, width, height, assetBaseUrl)}
              </PunchZoomWrapper>

              <MicroBeatsOverlay
                beats={scene.microBeats ?? []}
                width={width}
                height={height}
                assetBaseUrl={assetBaseUrl}
              />

              <FilmOverlay
                texture={scene.texture ?? (scene.kind === 'paint_panel' ? 'clean' : 'dark_paper')}
                width={width}
                height={height}
                isLandscape={!isPortrait}
                sceneStartFrame={from}
                totalDurationFrames={totalDurationFrames}
              />

              {!HIDE_TOP_OVERLAY_KINDS.has(scene.kind) ? (
                <TitleOverlay
                  headline={scene.headline}
                  subheadline={scene.subheadline}
                  yearBadge={scene.yearBadge}
                  isPortrait={isPortrait}
                />
              ) : null}

              <SubtitleBar
                subtitle={scene.subtitle}
                isPortrait={isPortrait}
                sceneStartSec={scene.startSec}
                sceneEndSec={scene.endSec}
                wordTimings={blueprint.meta.wordTimings}
                captionBg={bible.captionBg}
                captionBorder={bible.captionBorder}
              />
            </SceneTransitionWrapper>
          </Sequence>
        );
      })}

      {/* Channel Watermark Badge */}
      {blueprint.meta.channelWatermark ? (
        <div
          style={{
            position: 'absolute',
            top: isPortrait ? 34 : 26,
            right: isPortrait ? 34 : 36,
            padding: '6px 14px',
            borderRadius: 999,
            backgroundColor: 'rgba(9, 13, 20, 0.72)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            color: '#e2e8f0',
            fontFamily: FONT_BENGALI,
            fontSize: 18,
            fontWeight: 700,
            letterSpacing: '0.02em',
            zIndex: 40,
            pointerEvents: 'none',
          }}
        >
          {blueprint.meta.channelWatermark}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
