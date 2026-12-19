import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { VideoScene } from '../../shared/schema';
import { FONT_BENGALI, FONT_DISPLAY } from '../fonts';

interface TimelineStageProps {
  scene: VideoScene;
  width: number;
  height: number;
}

export const TimelineStage: React.FC<TimelineStageProps> = ({ scene, width, height }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isPortrait = height > width;

  const events = scene.timeline?.events ?? [
    { year: '১৯৪৭', title: 'দেশভাগ ও নতুন মানচিত্র' },
    { year: '১৯৫২', title: 'ভাষা আন্দোলন' },
    { year: '১৯৭১', title: 'স্বাধীনতা যুদ্ধ', active: true },
  ];

  const spineProgress = interpolate(frame, [4, 28], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background:
          scene.backgroundColor ||
          'radial-gradient(circle at 50% 45%, #162033 0%, #070a10 82%)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: isPortrait ? '18% 7% 22%' : '12% 7% 16%',
      }}
    >
      {/* Spine + Nodes */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          display: 'flex',
          flexDirection: isPortrait ? 'column' : 'row',
          alignItems: isPortrait ? 'stretch' : 'center',
          justifyContent: 'space-between',
          gap: isPortrait ? 20 : 18,
        }}
      >
        {/* Connecting Spine */}
        {!isPortrait ? (
          <div
            style={{
              position: 'absolute',
              left: '4%',
              right: '4%',
              top: '50%',
              height: 6,
              backgroundColor: 'rgba(148, 163, 184, 0.2)',
              borderRadius: 99,
              transform: 'translateY(-50%)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: '100%',
                height: '100%',
                background: 'linear-gradient(90deg, #38bdf8, #facc15)',
                transformOrigin: 'left center',
                transform: `scaleX(${spineProgress})`,
              }}
            />
          </div>
        ) : null}

        {events.map((ev, idx) => {
          const itemSpring = spring({
            frame: Math.max(0, frame - idx * 5 - 4),
            fps,
            config: { damping: 14, stiffness: 145 },
          });
          const isActive = Boolean(ev.active);

          return (
            <div
              key={`${ev.year}-${idx}`}
              style={{
                position: 'relative',
                flex: 1,
                zIndex: isActive ? 5 : 2,
                opacity: itemSpring,
                transform: `translateY(${(1 - itemSpring) * 24}px) scale(${isActive ? 1.05 : 1})`,
                backgroundColor: isActive
                  ? 'rgba(250, 204, 21, 0.14)'
                  : 'rgba(15, 23, 42, 0.88)',
                border: isActive
                  ? '2.5px solid #facc15'
                  : '1.5px solid rgba(56, 189, 248, 0.3)',
                borderRadius: 14,
                padding: isPortrait ? '14px 18px' : '22px 18px',
                boxShadow: isActive
                  ? '0 0 32px rgba(250, 204, 21, 0.28), 0 12px 30px rgba(0,0,0,0.65)'
                  : '0 10px 26px rgba(0,0,0,0.55)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                textAlign: isPortrait ? 'left' : 'center',
              }}
            >
              <div
                style={{
                  alignSelf: isPortrait ? 'flex-start' : 'center',
                  padding: '4px 14px',
                  borderRadius: 999,
                  backgroundColor: isActive ? '#facc15' : '#38bdf8',
                  color: '#090d14',
                  fontFamily: FONT_DISPLAY,
                  fontSize: isPortrait ? 24 : 26,
                  fontWeight: 900,
                }}
              >
                {ev.year}
              </div>
              <div
                style={{
                  fontFamily: FONT_BENGALI,
                  fontSize: isPortrait ? 25 : 24,
                  fontWeight: 800,
                  color: '#ffffff',
                  lineHeight: 1.32,
                }}
              >
                {ev.title}
              </div>
              {ev.detail ? (
                <div
                  style={{
                    fontFamily: FONT_BENGALI,
                    fontSize: 18,
                    color: '#cbd5e1',
                    lineHeight: 1.4,
                  }}
                >
                  {ev.detail}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
};
