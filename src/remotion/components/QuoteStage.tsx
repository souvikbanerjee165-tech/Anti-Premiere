import React from 'react';
import { Img, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { VideoScene } from '../../shared/schema';
import { FONT_BENGALI, FONT_DISPLAY } from '../fonts';

interface QuoteStageProps {
  scene: VideoScene;
  width: number;
  height: number;
  resolvedImageUrl?: string;
}

export const QuoteStage: React.FC<QuoteStageProps> = ({
  scene,
  width,
  height,
  resolvedImageUrl,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const isPortrait = height > width;

  if (scene.kind === 'ken_burns') {
    const scale = interpolate(frame, [0, Math.max(1, durationInFrames - 1)], [1.0, 1.14], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    const panX = interpolate(frame, [0, Math.max(1, durationInFrames - 1)], [-18, 18], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });

    return (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: scene.backgroundColor || '#070a10',
          overflow: 'hidden',
        }}
      >
        {resolvedImageUrl ? (
          <Img
            src={resolvedImageUrl}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: `scale(${scale}) translateX(${panX}px)`,
              filter: 'brightness(0.75) contrast(1.06)',
            }}
          />
        ) : (
          <div
            style={{
              position: 'absolute',
              inset: -40,
              background:
                'radial-gradient(circle at 40% 35%, #1e3a5f 0%, #0f172a 55%, #06090f 100%)',
              transform: `scale(${scale}) translateX(${panX}px)`,
            }}
          />
        )}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(7,10,16,0.55) 0%, rgba(7,10,16,0.15) 45%, rgba(7,10,16,0.78) 100%)',
          }}
        />
      </div>
    );
  }

  // quote_card
  const data = scene.quote ?? {
    text: scene.headline || scene.subtitle || 'ইতিহাস কেবল ঘটনা নয়, এটি আমাদের বর্তমানের আয়না।',
    author: scene.subheadline || 'গবেষণা সূত্র',
    roleOrSource: scene.yearBadge,
  };

  const pop = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 120 },
  });

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background:
          scene.backgroundColor ||
          'radial-gradient(circle at 50% 42%, #1d263b 0%, #070a10 82%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isPortrait ? '14% 7% 20%' : '8% 12% 14%',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 1180,
          backgroundColor: 'rgba(15, 23, 42, 0.88)',
          border: '1.5px solid rgba(250, 204, 21, 0.38)',
          borderRadius: 20,
          padding: isPortrait ? '34px 28px' : '48px 56px',
          boxShadow: '0 26px 70px rgba(0, 0, 0, 0.72)',
          transform: `scale(${0.9 + 0.1 * pop})`,
          opacity: pop,
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
        }}
      >
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 78,
            lineHeight: 0.6,
            color: '#facc15',
            opacity: 0.85,
          }}
        >
          “
        </div>

        <div
          style={{
            fontFamily: FONT_BENGALI,
            fontSize: isPortrait ? 36 : 40,
            fontWeight: 800,
            lineHeight: 1.4,
            color: '#ffffff',
          }}
        >
          {data.text}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            borderTop: '1px solid rgba(148, 163, 184, 0.25)',
            paddingTop: 16,
            fontFamily: FONT_BENGALI,
          }}
        >
          <span style={{ fontSize: 24, fontWeight: 800, color: '#facc15' }}>
            — {data.author}
          </span>
          {data.roleOrSource ? (
            <span style={{ fontSize: 20, color: '#94a3b8' }}>({data.roleOrSource})</span>
          ) : null}
        </div>
      </div>
    </div>
  );
};
