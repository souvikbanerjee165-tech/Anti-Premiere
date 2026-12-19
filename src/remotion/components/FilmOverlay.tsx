import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { noise2D } from '@remotion/noise';
import type { TextureStyle } from '../../shared/schema';

interface FilmOverlayProps {
  texture?: TextureStyle;
  width: number;
  height: number;
  isLandscape?: boolean;
  sceneStartFrame?: number;
  totalDurationFrames?: number;
}

const DUST_SEEDS = Array.from({ length: 14 }, (_, idx) => ({
  idx,
  baseX: ((idx * 73 + 19) % 94) + 3,
  baseY: ((idx * 47 + 31) % 90) + 5,
  size: (idx % 3) + 1.5,
  alpha: 0.12 + (idx % 4) * 0.05,
}));

export const FilmOverlay: React.FC<FilmOverlayProps> = ({
  texture = 'dark_paper',
  width,
  height,
  isLandscape = false,
  sceneStartFrame = 0,
  totalDurationFrames = 0,
}) => {
  const frame = useCurrentFrame();
  const isClean = texture === 'clean';

  const grainOffsetX = Math.round(noise2D('grain-x', frame * 0.73, 1.1) * 14);
  const grainOffsetY = Math.round(noise2D('grain-y', 2.3, frame * 0.67) * 14);

  const globalFrame = sceneStartFrame + frame;
  const globalProgress =
    totalDurationFrames > 1
      ? Math.max(0, Math.min(1, globalFrame / (totalDurationFrames - 1)))
      : 0;

  let textureLayerStyle: React.CSSProperties = {};
  let vignetteGradient =
    'radial-gradient(ellipse at center, rgba(0,0,0,0) 56%, rgba(3,5,10,0.48) 100%)';

  if (texture === 'dark_paper') {
    textureLayerStyle = {
      backgroundImage: [
        'radial-gradient(rgba(255,255,255,0.055) 1px, transparent 1px)',
        'linear-gradient(125deg, rgba(148,163,184,0.03) 0%, rgba(15,23,42,0.06) 50%, rgba(0,0,0,0.12) 100%)',
      ].join(', '),
      backgroundSize: '26px 26px, 100% 100%',
    };
  } else if (texture === 'parchment') {
    textureLayerStyle = {
      backgroundColor: 'rgba(217, 179, 118, 0.07)',
      backgroundImage: [
        'repeating-linear-gradient(0deg, rgba(120,76,24,0.035) 0px, rgba(120,76,24,0.035) 1px, transparent 1px, transparent 18px)',
        'radial-gradient(circle at 20% 25%, rgba(251,191,36,0.08), transparent 55%)',
      ].join(', '),
    };
    vignetteGradient =
      'radial-gradient(ellipse at center, rgba(0,0,0,0) 52%, rgba(45,24,8,0.52) 100%)';
  } else if (texture === 'blueprint') {
    textureLayerStyle = {
      backgroundColor: 'rgba(14, 116, 144, 0.06)',
      backgroundImage: [
        'linear-gradient(to right, rgba(56, 189, 248, 0.085) 1px, transparent 1px)',
        'linear-gradient(to bottom, rgba(56, 189, 248, 0.085) 1px, transparent 1px)',
        'linear-gradient(to right, rgba(56, 189, 248, 0.14) 1px, transparent 1px)',
        'linear-gradient(to bottom, rgba(56, 189, 248, 0.14) 1px, transparent 1px)',
      ].join(', '),
      backgroundSize: '28px 28px, 28px 28px, 140px 140px, 140px 140px',
    };
    vignetteGradient =
      'radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(4,19,34,0.52) 100%)';
  } else if (texture === 'corkboard') {
    textureLayerStyle = {
      backgroundColor: 'rgba(180, 118, 62, 0.065)',
      backgroundImage: [
        'radial-gradient(rgba(245, 194, 130, 0.09) 1.2px, transparent 1.2px)',
        'radial-gradient(rgba(45, 22, 6, 0.09) 1.5px, transparent 1.5px)',
      ].join(', '),
      backgroundSize: '22px 22px, 31px 31px',
      backgroundPosition: '0 0, 11px 9px',
    };
    vignetteGradient =
      'radial-gradient(ellipse at center, rgba(0,0,0,0) 54%, rgba(36,18,6,0.52) 100%)';
  } else {
    vignetteGradient =
      'radial-gradient(ellipse at center, rgba(0,0,0,0) 64%, rgba(2,4,9,0.34) 100%)';
  }

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 25,
        overflow: 'hidden',
      }}
    >
      {/* Tactile Editorial Texture */}
      {!isClean ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            ...textureLayerStyle,
          }}
        />
      ) : null}

      {/* Moving Subtle Analog Grain Lattice */}
      {!isClean ? (
        <div
          style={{
            position: 'absolute',
            inset: -24,
            opacity: 0.045,
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.75) 0.65px, transparent 0.65px), radial-gradient(rgba(0,0,0,0.85) 0.65px, transparent 0.65px)',
            backgroundSize: '19px 19px, 23px 23px',
            backgroundPosition: `${grainOffsetX}px ${grainOffsetY}px, ${-grainOffsetY}px ${grainOffsetX}px`,
            mixBlendMode: 'overlay',
          }}
        />
      ) : null}

      {/* Floating Organic Dust Motes */}
      {!isClean
        ? DUST_SEEDS.map((mote) => {
            const dx = noise2D(`dust-x-${mote.idx}`, frame * 0.012, mote.idx * 0.5) * 32;
            const dy = noise2D(`dust-y-${mote.idx}`, mote.idx * 0.7, frame * 0.011) * 26;
            const twinkle = interpolate(
              noise2D(`dust-a-${mote.idx}`, frame * 0.03, 0.3),
              [-1, 1],
              [0.35, 1],
            );
            const leftPx = (mote.baseX / 100) * width + dx;
            const topPx = (mote.baseY / 100) * height + dy;
            return (
              <div
                key={mote.idx}
                style={{
                  position: 'absolute',
                  left: leftPx,
                  top: topPx,
                  width: mote.size,
                  height: mote.size,
                  borderRadius: '50%',
                  backgroundColor: texture === 'blueprint' ? '#bae6fd' : '#fef3c7',
                  opacity: mote.alpha * twinkle,
                  boxShadow: '0 0 6px rgba(255,255,255,0.3)',
                }}
              />
            );
          })
        : null}

      {/* Vignette Framing */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: vignetteGradient,
        }}
      />

      {/* Documentary Top Progress Bar (16:9 / long form) */}
      {isLandscape && totalDurationFrames > 0 ? (
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 4,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${(globalProgress * 100).toFixed(3)}%`,
              background: 'linear-gradient(90deg, #f59e0b 0%, #facc15 65%, #fef08a 100%)',
              boxShadow: '0 0 12px rgba(250, 204, 21, 0.75)',
            }}
          />
        </div>
      ) : null}
    </div>
  );
};
