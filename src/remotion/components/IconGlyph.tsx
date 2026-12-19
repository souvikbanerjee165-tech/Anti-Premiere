import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { IconKind } from '../../shared/schema';
import { FONT_BENGALI } from '../fonts';

interface IconGlyphProps {
  icon: IconKind;
  label?: string;
  x: number;
  y: number;
  accentColor?: string;
  delayFrames?: number;
  size?: number;
}

function renderSvgPath(icon: IconKind, color: string): React.ReactNode {
  switch (icon) {
    case 'crown':
      return (
        <path
          d="M4 18h16l1.5-9-5 4-4.5-7-4.5 7-5-4L4 18zm1 2h14v2H5v-2z"
          fill={color}
        />
      );
    case 'soldier':
      return (
        <g fill={color}>
          <path d="M7 10c0-3.2 2.2-5.5 5-5.5s5 2.3 5 5.5H7z" />
          <circle cx="12" cy="13" r="3.2" />
          <path d="M6.5 20.5c.4-2.8 2.6-4.2 5.5-4.2s5.1 1.4 5.5 4.2H6.5z" />
        </g>
      );
    case 'swords':
      return (
        <g stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M5 19L19 5M15 5h4v4M4 15l5 5M5 5l14 14M9 5H5v4M20 15l-5 5" />
        </g>
      );
    case 'treaty':
      return (
        <g fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 4h10l3 3v13H6V4z" />
          <path d="M9 10h6M9 14h6M9 17h4" />
        </g>
      );
    case 'shield':
      return (
        <path
          d="M12 3l7 3v5c0 4.8-3 8.8-7 10-4-1.2-7-5.2-7-10V6l7-3z"
          fill="none"
          stroke={color}
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
      );
    case 'scroll':
      return (
        <g fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 5h10a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2z" />
          <path d="M9 10h6M9 14h4" />
        </g>
      );
    case 'star':
      return (
        <path
          d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3z"
          fill={color}
        />
      );
    case 'globe':
      return (
        <g fill="none" stroke={color} strokeWidth="1.9">
          <circle cx="12" cy="12" r="8.5" />
          <ellipse cx="12" cy="12" rx="3.8" ry="8.5" />
          <path d="M3.5 12h17M5 8h14M5 16h14" />
        </g>
      );
    case 'alert':
      return (
        <g fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4L3.5 19h17L12 4z" />
          <path d="M12 10v4M12 17h.01" />
        </g>
      );
    case 'flag':
      return (
        <g fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 21V4M6 5h11l-2 3.5L17 12H6" fill={color} fillOpacity="0.25" />
        </g>
      );
    case 'arrow':
    default:
      return (
        <g fill="none" stroke={color} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </g>
      );
  }
}

export const IconGlyph: React.FC<IconGlyphProps> = ({
  icon,
  label,
  x,
  y,
  accentColor = '#facc15',
  delayFrames = 6,
  size = 68,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const progress = spring({
    frame: Math.max(0, frame - delayFrames),
    fps,
    config: { damping: 12, stiffness: 170, mass: 0.7 },
  });

  const opacity = interpolate(frame - delayFrames, [0, 8], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        transform: `translate(-50%, -50%) scale(${0.4 + 0.6 * progress})`,
        opacity,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        pointerEvents: 'none',
        zIndex: 15,
      }}
    >
      <div
        style={{
          width: size,
          height: size,
          borderRadius: '9999px',
          background: 'rgba(11, 15, 25, 0.92)',
          border: `3px solid ${accentColor}`,
          boxShadow: `0 0 24px ${accentColor}66, 0 8px 20px rgba(0,0,0,0.65)`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24">
          {renderSvgPath(icon, accentColor)}
        </svg>
      </div>
      {label ? (
        <div
          style={{
            marginTop: 8,
            padding: '4px 12px',
            borderRadius: 999,
            background: 'rgba(9, 13, 20, 0.92)',
            border: `1.5px solid ${accentColor}99`,
            color: '#f8fafc',
            fontFamily: FONT_BENGALI,
            fontSize: 21,
            fontWeight: 700,
            whiteSpace: 'nowrap',
            boxShadow: '0 4px 14px rgba(0,0,0,0.65)',
          }}
        >
          {label}
        </div>
      ) : null}
    </div>
  );
};
