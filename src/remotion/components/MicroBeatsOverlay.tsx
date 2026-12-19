import React, { useMemo } from 'react';
import { Audio, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import rough from 'roughjs';
import { evolvePath } from '@remotion/paths';
import type { MicroBeat } from '../../shared/schema';
import { FONT_BENGALI, FONT_DISPLAY } from '../fonts';

interface MicroBeatsOverlayProps {
  beats: MicroBeat[];
  width: number;
  height: number;
  assetBaseUrl: string;
}

function resolveAssetUrl(url: string | undefined, assetBaseUrl: string): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('/') && assetBaseUrl) {
    return `${assetBaseUrl}${url}`;
  }
  return url;
}

const SingleMicroBeat: React.FC<{
  beat: MicroBeat;
  index: number;
  width: number;
  height: number;
  durationInFrames: number;
}> = ({ beat, index, width, height, durationInFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const color = beat.color || '#facc15';
  const cx = ((beat.x ?? 50) / 100) * width;
  const cy = ((beat.y ?? 50) / 100) * height;
  const wPx = ((beat.width ?? 22) / 100) * width;
  const hPx = ((beat.height ?? 14) / 100) * height;
  const tx = ((beat.toX ?? Math.min(88, (beat.x ?? 35) + 18)) / 100) * width;
  const ty = ((beat.toY ?? Math.min(82, (beat.y ?? 45) + 10)) / 100) * height;

  const drawProgress = interpolate(frame, [0, Math.max(8, Math.min(18, durationInFrames * 0.45))], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const fadeOut =
    durationInFrames > 10
      ? interpolate(frame, [durationInFrames - 7, durationInFrames - 1], [1, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      : 1;

  const seed = Math.max(1, Math.round((index + 1) * 173 + beat.atSec * 29));

  const roughPaths = useMemo(() => {
    if (beat.kind === 'stamp' || beat.kind === 'callout_pill' || beat.kind === 'punch_zoom') {
      return [];
    }
    const gen = rough.generator();
    const drawables = [];

    if (beat.kind === 'rough_circle') {
      drawables.push(
        gen.ellipse(cx, cy, Math.max(36, wPx), Math.max(30, hPx), {
          stroke: color,
          strokeWidth: 4.5,
          roughness: 1.9,
          bowing: 1.5,
          fill: 'none',
          disableMultiStroke: false,
          seed,
        }),
      );
    } else if (beat.kind === 'rough_box') {
      drawables.push(
        gen.rectangle(cx - wPx / 2, cy - hPx / 2, Math.max(40, wPx), Math.max(30, hPx), {
          stroke: color,
          strokeWidth: 4.2,
          roughness: 1.7,
          bowing: 1.3,
          fill: `${color}1e`,
          fillStyle: 'hachure',
          hachureAngle: -41,
          hachureGap: 14,
          fillWeight: 1.2,
          seed,
        }),
      );
    } else if (beat.kind === 'rough_underline') {
      const x1 = cx - wPx / 2;
      const x2 = cx + wPx / 2;
      drawables.push(
        gen.line(x1, cy, x2, cy - 2, {
          stroke: color,
          strokeWidth: 5,
          roughness: 1.6,
          seed,
        }),
      );
      drawables.push(
        gen.line(x1 + 8, cy + 8, x2 - 6, cy + 6, {
          stroke: color,
          strokeWidth: 3.2,
          roughness: 1.8,
          seed: seed + 1,
        }),
      );
    } else if (beat.kind === 'rough_arrow') {
      const dx = tx - cx;
      const dy = ty - cy;
      const midX = (cx + tx) / 2 - dy * 0.16;
      const midY = (cy + ty) / 2 + dx * 0.12 - 14;
      drawables.push(
        gen.curve(
          [
            [cx, cy],
            [midX, midY],
            [tx, ty],
          ],
          {
            stroke: color,
            strokeWidth: 4.6,
            roughness: 1.5,
            bowing: 1.4,
            seed,
          },
        ),
      );
      const angle = Math.atan2(ty - midY, tx - midX);
      const headLen = Math.max(18, Math.min(30, width * 0.018));
      const wingA = angle + Math.PI * 0.78;
      const wingB = angle - Math.PI * 0.78;
      drawables.push(
        gen.line(tx, ty, tx + Math.cos(wingA) * headLen, ty + Math.sin(wingA) * headLen, {
          stroke: color,
          strokeWidth: 4.6,
          roughness: 1.2,
          seed: seed + 2,
        }),
      );
      drawables.push(
        gen.line(tx, ty, tx + Math.cos(wingB) * headLen, ty + Math.sin(wingB) * headLen, {
          stroke: color,
          strokeWidth: 4.6,
          roughness: 1.2,
          seed: seed + 3,
        }),
      );
    }

    return drawables.flatMap((d) => gen.toPaths(d));
  }, [beat.kind, cx, cy, wPx, hPx, tx, ty, color, seed, width]);

  if (beat.kind === 'punch_zoom') {
    const flashOpacity = interpolate(frame, [0, 3, 10], [0.22, 0.06, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    if (flashOpacity <= 0.005) return null;
    return (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: '#ffffff',
          opacity: flashOpacity,
          mixBlendMode: 'overlay',
        }}
      />
    );
  }

  if (beat.kind === 'stamp') {
    const slam = spring({ frame, fps, config: { damping: 11, stiffness: 260, mass: 0.7 } });
    const scale = interpolate(slam, [0, 1], [2.25, 1]);
    const opacity = interpolate(frame, [0, 3], [0, 1], { extrapolateRight: 'clamp' }) * fadeOut;

    return (
      <div
        style={{
          position: 'absolute',
          left: cx,
          top: cy,
          transform: `translate(-50%, -50%) rotate(-9deg) scale(${scale})`,
          opacity,
          padding: '10px 26px',
          border: `5px solid ${color}`,
          borderRadius: 10,
          backgroundColor: 'rgba(10, 12, 18, 0.72)',
          boxShadow: `0 0 0 3px rgba(10,12,18,0.75), 0 12px 30px rgba(0,0,0,0.6), inset 0 0 18px ${color}33`,
        }}
      >
        <div
          style={{
            border: `2px dashed ${color}`,
            padding: '6px 18px',
            color,
            fontFamily: FONT_DISPLAY,
            fontSize: width > height ? 38 : 34,
            fontWeight: 900,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
            textShadow: `0 2px 14px ${color}66`,
          }}
        >
          {beat.text || 'BREAKING'}
        </div>
      </div>
    );
  }

  if (beat.kind === 'callout_pill') {
    const pop = spring({ frame, fps, config: { damping: 14, stiffness: 210 } });
    const translateY = interpolate(pop, [0, 1], [18, 0]);
    const scale = interpolate(pop, [0, 1], [0.86, 1]);
    const opacity = interpolate(frame, [0, 5], [0, 1], { extrapolateRight: 'clamp' }) * fadeOut;

    return (
      <div
        style={{
          position: 'absolute',
          left: cx,
          top: cy,
          transform: `translate(-50%, -50%) translateY(${translateY}px) scale(${scale})`,
          opacity,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '10px 20px',
          borderRadius: 999,
          backgroundColor: 'rgba(9, 14, 24, 0.92)',
          border: `2px solid ${color}`,
          boxShadow: `0 12px 32px rgba(0,0,0,0.65), 0 0 18px ${color}33`,
          maxWidth: width * 0.65,
        }}
      >
        <span
          style={{
            width: 11,
            height: 11,
            borderRadius: '50%',
            backgroundColor: color,
            flexShrink: 0,
            boxShadow: `0 0 10px ${color}`,
          }}
        />
        <span
          style={{
            fontFamily: FONT_BENGALI,
            fontSize: width > height ? 24 : 26,
            fontWeight: 700,
            color: '#f8fafc',
            lineHeight: 1.25,
          }}
        >
          {beat.text || 'Key Detail'}
        </span>
      </div>
    );
  }

  // Hand-drawn roughjs SVG annotations
  const labelOpacity = interpolate(frame, [5, 11], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  }) * fadeOut;

  return (
    <div style={{ position: 'absolute', inset: 0, opacity: fadeOut }}>
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        {roughPaths.map((p, pIdx) => {
          if (!p.d) return null;
          const isFill = Boolean(p.fill && p.fill !== 'none');
          if (isFill) {
            return (
              <path
                key={pIdx}
                d={p.d}
                fill={p.fill}
                stroke={p.stroke}
                strokeWidth={p.strokeWidth}
                opacity={drawProgress}
              />
            );
          }
          const evolved = evolvePath(Math.max(0.001, Math.min(1, drawProgress)), p.d);
          return (
            <path
              key={pIdx}
              d={p.d}
              fill="none"
              stroke={p.stroke || color}
              strokeWidth={p.strokeWidth || 4}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={evolved.strokeDasharray}
              strokeDashoffset={evolved.strokeDashoffset}
              style={{ filter: `drop-shadow(0 0 8px ${color}55)` }}
            />
          );
        })}
      </svg>

      {beat.text ? (
        <div
          style={{
            position: 'absolute',
            left: beat.kind === 'rough_arrow' ? cx : cx,
            top:
              beat.kind === 'rough_underline'
                ? cy - 46
                : beat.kind === 'rough_arrow'
                  ? cy - 36
                  : Math.max(36, cy - hPx / 2 - 44),
            transform: 'translate(-50%, 0)',
            opacity: labelOpacity,
            padding: '6px 14px',
            borderRadius: 10,
            backgroundColor: 'rgba(9, 13, 22, 0.9)',
            border: `1.5px solid ${color}`,
            color: '#fef08a',
            fontFamily: FONT_BENGALI,
            fontSize: width > height ? 22 : 23,
            fontWeight: 700,
            whiteSpace: 'nowrap',
            boxShadow: '0 8px 20px rgba(0,0,0,0.55)',
          }}
        >
          {beat.text}
        </div>
      ) : null}
    </div>
  );
};

export const MicroBeatsOverlay: React.FC<MicroBeatsOverlayProps> = ({
  beats,
  width,
  height,
  assetBaseUrl,
}) => {
  const { fps } = useVideoConfig();

  if (!beats || beats.length === 0) return null;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 26,
      }}
    >
      {beats.map((beat, idx) => {
        const from = Math.max(0, Math.round(beat.atSec * fps));
        const durationInFrames = Math.max(10, Math.round((beat.durationSec ?? 2.2) * fps));
        const sfxUrl =
          beat.sfx && beat.sfx !== 'none'
            ? resolveAssetUrl(`/library/sfx/${beat.sfx}.wav`, assetBaseUrl)
            : undefined;

        return (
          <Sequence key={`${beat.kind}-${idx}-${beat.atSec}`} from={from} durationInFrames={durationInFrames}>
            {sfxUrl ? <Audio src={sfxUrl} volume={0.22} /> : null}
            <SingleMicroBeat
              beat={beat}
              index={idx}
              width={width}
              height={height}
              durationInFrames={durationInFrames}
            />
          </Sequence>
        );
      })}
    </div>
  );
};
