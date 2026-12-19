import React from 'react';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { VideoScene } from '../../shared/schema';
import { FONT_BENGALI, FONT_DISPLAY } from '../fonts';

interface ComparisonStageProps {
  scene: VideoScene;
  width: number;
  height: number;
}

export const ComparisonStage: React.FC<ComparisonStageProps> = ({ scene, width, height }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isPortrait = height > width;

  const data = scene.comparison ?? {
    leftTitle: 'আগে / দাবি',
    leftColor: '#ef4444',
    leftPoints: ['প্রথম দিকের পরিস্থিতি', 'সীমিত তথ্য'],
    rightTitle: 'বাস্তবতা / তথ্য',
    rightColor: '#10b981',
    rightPoints: ['গবেষণালব্ধ প্রমাণ', 'চূড়ান্ত ফলাফল'],
  };

  const leftColor = data.leftColor || '#ef4444';
  const rightColor = data.rightColor || '#10b981';

  const cardSpring = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 130 },
  });

  const vsSpring = spring({
    frame: Math.max(0, frame - 6),
    fps,
    config: { damping: 10, stiffness: 180 },
  });

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background:
          scene.backgroundColor ||
          'radial-gradient(circle at 50% 45%, #161d2f 0%, #070a10 82%)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        padding: isPortrait ? '16% 6% 20%' : '8% 8% 14%',
        gap: 20,
      }}
    >
      {scene.headline ? (
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: isPortrait ? 42 : 44,
            fontWeight: 800,
            color: '#facc15',
            textAlign: 'center',
          }}
        >
          {scene.headline}
        </div>
      ) : null}

      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 1400,
          display: 'grid',
          gridTemplateColumns: isPortrait ? '1fr' : '1fr 1fr',
          gap: isPortrait ? 20 : 28,
          alignItems: 'stretch',
        }}
      >
        {/* Left Card */}
        <div
          style={{
            backgroundColor: 'rgba(15, 23, 42, 0.9)',
            border: `2px solid ${leftColor}`,
            borderRadius: 16,
            padding: isPortrait ? '20px 22px' : '28px 30px',
            transform: `translateX(${(1 - cardSpring) * -40}px)`,
            opacity: cardSpring,
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: isPortrait ? 30 : 32,
              fontWeight: 800,
              color: leftColor,
              borderBottom: `2px solid ${leftColor}44`,
              paddingBottom: 10,
            }}
          >
            {data.leftTitle}
          </div>
          {data.leftPoints.map((pt, i) => (
            <div
              key={i}
              style={{
                fontFamily: FONT_BENGALI,
                fontSize: isPortrait ? 24 : 25,
                lineHeight: 1.4,
                color: '#f1f5f9',
                display: 'flex',
                gap: 10,
              }}
            >
              <span style={{ color: leftColor, fontWeight: 900 }}>•</span>
              <span>{pt}</span>
            </div>
          ))}
        </div>

        {/* Right Card */}
        <div
          style={{
            backgroundColor: 'rgba(15, 23, 42, 0.9)',
            border: `2px solid ${rightColor}`,
            borderRadius: 16,
            padding: isPortrait ? '20px 22px' : '28px 30px',
            transform: `translateX(${(1 - cardSpring) * 40}px)`,
            opacity: cardSpring,
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: isPortrait ? 30 : 32,
              fontWeight: 800,
              color: rightColor,
              borderBottom: `2px solid ${rightColor}44`,
              paddingBottom: 10,
            }}
          >
            {data.rightTitle}
          </div>
          {data.rightPoints.map((pt, i) => (
            <div
              key={i}
              style={{
                fontFamily: FONT_BENGALI,
                fontSize: isPortrait ? 24 : 25,
                lineHeight: 1.4,
                color: '#f1f5f9',
                display: 'flex',
                gap: 10,
              }}
            >
              <span style={{ color: rightColor, fontWeight: 900 }}>•</span>
              <span>{pt}</span>
            </div>
          ))}
        </div>

        {/* Center VS Badge (landscape) */}
        {!isPortrait ? (
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              transform: `translate(-50%, -50%) scale(${0.5 + 0.5 * vsSpring})`,
              width: 68,
              height: 68,
              borderRadius: '999px',
              backgroundColor: '#facc15',
              color: '#090d14',
              fontFamily: FONT_DISPLAY,
              fontWeight: 900,
              fontSize: 24,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 28px rgba(250, 204, 21, 0.65)',
              border: '4px solid #090d14',
            }}
          >
            VS
          </div>
        ) : null}
      </div>
    </div>
  );
};
