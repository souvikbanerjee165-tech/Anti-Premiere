import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_DISPLAY, FONT_BENGALI } from '../fonts';

interface TitleOverlayProps {
  headline?: string;
  subheadline?: string;
  yearBadge?: string;
  isPortrait: boolean;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  headline,
  subheadline,
  yearBadge,
  isPortrait,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (!headline && !yearBadge && !subheadline) return null;

  const entrance = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 150, mass: 0.7 },
  });

  const opacity = interpolate(frame, [0, 8], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const translateY = interpolate(entrance, [0, 1], [-24, 0]);

  return (
    <div
      style={{
        position: 'absolute',
        top: isPortrait ? '7.5%' : '6%',
        left: '6%',
        right: '6%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        opacity,
        transform: `translateY(${translateY}px)`,
        pointerEvents: 'none',
        zIndex: 25,
      }}
    >
      {yearBadge ? (
        <div
          style={{
            marginBottom: 12,
            padding: '6px 22px',
            borderRadius: 999,
            background: 'linear-gradient(135deg, #facc15 0%, #f97316 100%)',
            color: '#090d14',
            fontFamily: FONT_DISPLAY,
            fontSize: isPortrait ? 34 : 30,
            fontWeight: 900,
            boxShadow: '0 6px 24px rgba(250, 204, 21, 0.45)',
          }}
        >
          {yearBadge}
        </div>
      ) : null}

      {headline ? (
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: isPortrait ? 54 : 48,
            fontWeight: 800,
            lineHeight: 1.24,
            color: '#fde047',
            textShadow:
              '0 4px 0 #090d14, 0 8px 24px rgba(0, 0, 0, 0.95), -2px -2px 0 #090d14, 2px -2px 0 #090d14, -2px 2px 0 #090d14, 2px 2px 0 #090d14',
            maxWidth: '94%',
          }}
        >
          {headline}
        </div>
      ) : null}

      {subheadline ? (
        <div
          style={{
            marginTop: 10,
            fontFamily: FONT_BENGALI,
            fontSize: isPortrait ? 28 : 24,
            fontWeight: 700,
            color: '#e2e8f0',
            backgroundColor: 'rgba(9, 13, 20, 0.78)',
            padding: '6px 18px',
            borderRadius: 12,
            border: '1px solid rgba(255,255,255,0.14)',
          }}
        >
          {subheadline}
        </div>
      ) : null}
    </div>
  );
};
