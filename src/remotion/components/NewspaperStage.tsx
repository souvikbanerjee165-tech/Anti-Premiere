import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { VideoScene } from '../../shared/schema';
import { FONT_BENGALI, FONT_DISPLAY } from '../fonts';

interface NewspaperStageProps {
  scene: VideoScene;
  width: number;
  height: number;
}

export const NewspaperStage: React.FC<NewspaperStageProps> = ({ scene, width, height }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isPortrait = height > width;

  const data = scene.newspaper ?? {
    publication: 'আর্কাইভ রিপোর্ট',
    date: scene.yearBadge || '১৯৭১',
    articleTitle: scene.headline || 'গুরুত্বপূর্ণ ঐতিহাসিক প্রতিবেদন',
    highlightedSnippet: scene.subtitle || 'গবেষণা ও প্রমাণের মূল অংশ',
    bodyExcerpt: scene.subheadline || 'সরকারি নথিপত্র ও সংবাদপত্রে প্রকাশিত তথ্যের ভিত্তিতে বিশ্লেষণ।',
    sourceCitation: 'Deep Research Archive',
  };

  const cardSpring = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 120, mass: 0.8 },
  });

  const highlightSweep = interpolate(frame, [10, 34], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

  const translateY = interpolate(cardSpring, [0, 1], [48, 0]);
  const rotateDeg = interpolate(cardSpring, [0, 1], [-3.2, -1.2]);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background:
          scene.backgroundColor ||
          'radial-gradient(circle at 50% 40%, #1c2434 0%, #090c12 80%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isPortrait ? '12% 6% 20%' : '6% 12% 14%',
        overflow: 'hidden',
      }}
    >
      {/* Editorial Grid Backdrop */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />

      {/* Newsprint Card */}
      <div
        style={{
          position: 'relative',
          width: isPortrait ? '100%' : '82%',
          maxWidth: 1180,
          backgroundColor: '#f6f1e4',
          color: '#1e1b18',
          borderRadius: 10,
          padding: isPortrait ? '28px 26px' : '38px 48px',
          boxShadow: '0 28px 70px rgba(0, 0, 0, 0.78), 0 0 0 1px rgba(255,255,255,0.1)',
          transform: `translateY(${translateY}px) rotate(${rotateDeg}deg) scale(${0.92 + 0.08 * cardSpring})`,
          display: 'flex',
          flexDirection: 'column',
          gap: isPortrait ? 14 : 18,
        }}
      >
        {/* Top Masthead */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '3px solid #1e1b18',
            paddingBottom: 10,
            fontFamily: FONT_DISPLAY,
          }}
        >
          <span
            style={{
              fontSize: isPortrait ? 20 : 22,
              fontWeight: 900,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: '#991b1b',
            }}
          >
            {data.publication || 'ARCHIVE REPORT'}
          </span>
          <span
            style={{
              fontSize: isPortrait ? 18 : 20,
              fontWeight: 700,
              color: '#475569',
            }}
          >
            {data.date || scene.yearBadge || ''}
          </span>
        </div>

        {/* Headline */}
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: isPortrait ? 38 : 44,
            fontWeight: 800,
            lineHeight: 1.25,
            color: '#0f172a',
          }}
        >
          {data.articleTitle}
        </div>

        {/* Highlighted Evidence Snippet with Animated Yellow Marker */}
        <div
          style={{
            position: 'relative',
            display: 'inline-block',
            padding: '10px 14px',
            borderRadius: 6,
            overflow: 'hidden',
            backgroundColor: 'rgba(226, 232, 240, 0.5)',
            borderLeft: '5px solid #ca8a04',
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundColor: 'rgba(250, 204, 21, 0.62)',
              transformOrigin: 'left center',
              transform: `scaleX(${highlightSweep})`,
              zIndex: 0,
            }}
          />
          <div
            style={{
              position: 'relative',
              zIndex: 1,
              fontFamily: FONT_BENGALI,
              fontSize: isPortrait ? 28 : 30,
              fontWeight: 800,
              lineHeight: 1.42,
              color: '#090d14',
            }}
          >
            {data.highlightedSnippet}
          </div>
        </div>

        {data.bodyExcerpt ? (
          <div
            style={{
              fontFamily: FONT_BENGALI,
              fontSize: isPortrait ? 22 : 23,
              lineHeight: 1.5,
              color: '#475569',
              borderTop: '1px solid #cbd5e1',
              paddingTop: 12,
            }}
          >
            {data.bodyExcerpt}
          </div>
        ) : null}

        {data.sourceCitation ? (
          <div
            style={{
              alignSelf: 'flex-end',
              fontFamily: FONT_BENGALI,
              fontSize: 17,
              fontWeight: 700,
              color: '#334155',
              backgroundColor: '#e2e8f0',
              padding: '4px 12px',
              borderRadius: 999,
            }}
          >
            সূত্র: {data.sourceCitation}
          </div>
        ) : null}
      </div>
    </div>
  );
};
