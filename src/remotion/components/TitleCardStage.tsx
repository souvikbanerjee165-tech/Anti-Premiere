import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { VideoScene } from '../../shared/schema';
import { FONT_BENGALI, FONT_DISPLAY } from '../fonts';

interface TitleCardStageProps {
  scene: VideoScene;
  width: number;
  height: number;
}

export const TitleCardStage: React.FC<TitleCardStageProps> = ({ scene, width, height }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isPortrait = height > width;

  const pop = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 130 },
  });

  const opacity = interpolate(frame, [0, 10], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background:
          scene.backgroundColor ||
          'radial-gradient(circle at 50% 40%, #1e293b 0%, #090d16 75%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '10%',
        textAlign: 'center',
      }}
    >
      <div
        style={{
          opacity,
          transform: `scale(${0.86 + 0.14 * pop})`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 20,
        }}
      >
        {scene.yearBadge ? (
          <div
            style={{
              padding: '8px 28px',
              borderRadius: 999,
              backgroundColor: '#facc15',
              color: '#090d14',
              fontFamily: FONT_DISPLAY,
              fontSize: isPortrait ? 38 : 34,
              fontWeight: 900,
            }}
          >
            {scene.yearBadge}
          </div>
        ) : null}

        {scene.headline ? (
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: isPortrait ? 68 : 60,
              fontWeight: 800,
              lineHeight: 1.24,
              color: '#ffffff',
              textShadow: '0 8px 30px rgba(0,0,0,0.8)',
            }}
          >
            {scene.headline}
          </div>
        ) : null}

        {scene.subheadline ? (
          <div
            style={{
              fontFamily: FONT_BENGALI,
              fontSize: isPortrait ? 34 : 28,
              fontWeight: 600,
              color: '#cbd5e1',
              maxWidth: 820,
              lineHeight: 1.4,
            }}
          >
            {scene.subheadline}
          </div>
        ) : null}
      </div>
    </div>
  );
};
