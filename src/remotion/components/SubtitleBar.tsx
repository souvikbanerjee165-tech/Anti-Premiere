import React from 'react';
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import type { WordTiming } from '../../shared/schema';
import { FONT_SUBTITLE } from '../fonts';

interface SubtitleBarProps {
  subtitle?: string;
  isPortrait: boolean;
  sceneStartSec?: number;
  sceneEndSec?: number;
  wordTimings?: WordTiming[];
  captionBg?: string;
  captionBorder?: string;
}

export const SubtitleBar: React.FC<SubtitleBarProps> = ({
  subtitle,
  isPortrait,
  sceneStartSec = 0,
  sceneEndSec = 0,
  wordTimings,
  captionBg = 'rgba(8, 12, 20, 0.90)',
  captionBorder = 'rgba(250, 204, 21, 0.42)',
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  if (!subtitle || !subtitle.trim()) return null;

  const currentSec = sceneStartSec + frame / Math.max(1, fps);

  // Use exact audio-aligned word timings overlapping this scene whenever available
  const sceneWords =
    wordTimings && wordTimings.length > 0 && sceneEndSec > sceneStartSec
      ? wordTimings.filter(
          (w) => w.endSec >= sceneStartSec - 0.05 && w.startSec <= sceneEndSec + 0.05,
        )
      : [];

  const useExactSync = sceneWords.length >= 2;
  const fallbackWords = subtitle.trim().split(/\s+/);

  const opacity = interpolate(frame, [0, 6], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const slide = interpolate(frame, [0, 8], [10, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  let activeIdx = 0;
  let renderWords: string[] = fallbackWords;

  if (useExactSync) {
    renderWords = sceneWords.map((w) => w.word);
    // Find word actively spoken right now (or most recently finished during a pause)
    const foundExact = sceneWords.findIndex(
      (w) => currentSec >= w.startSec - 0.04 && currentSec <= w.endSec + 0.08,
    );
    if (foundExact >= 0) {
      activeIdx = foundExact;
    } else {
      let lastSpoken = -1;
      for (let i = 0; i < sceneWords.length; i++) {
        if (currentSec >= sceneWords[i].startSec) lastSpoken = i;
      }
      activeIdx = Math.max(0, lastSpoken);
    }
  } else {
    const activeWordPos = interpolate(
      frame,
      [2, Math.max(5, durationInFrames - 4)],
      [0, Math.max(0, fallbackWords.length - 0.05)],
      {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      },
    );
    activeIdx = Math.floor(activeWordPos);
  }

  return (
    <div
      style={{
        position: 'absolute',
        bottom: isPortrait ? '13.5%' : '8%',
        left: '6%',
        right: '6%',
        display: 'flex',
        justifyContent: 'center',
        opacity,
        transform: `translateY(${slide}px)`,
        pointerEvents: 'none',
        zIndex: 30,
      }}
    >
      <div
        style={{
          backgroundColor: captionBg,
          border: `1.5px solid ${captionBorder}`,
          borderRadius: 16,
          padding: isPortrait ? '14px 24px' : '12px 26px',
          maxWidth: isPortrait ? '94%' : '76%',
          boxShadow: '0 12px 32px rgba(0,0,0,0.72)',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontFamily: FONT_SUBTITLE,
            fontSize: isPortrait ? 33 : 28,
            fontWeight: 700,
            lineHeight: 1.44,
          }}
        >
          {renderWords.map((word, idx) => {
            const isActive = idx === activeIdx;
            const isSpoken = idx < activeIdx;

            return (
              <span
                key={`${idx}-${word}`}
                style={{
                  display: 'inline-block',
                  marginRight: idx < renderWords.length - 1 ? '0.28em' : 0,
                  color: isActive ? '#facc15' : isSpoken ? '#ffffff' : '#cbd5e1',
                  transform: isActive ? 'scale(1.06)' : 'scale(1)',
                  textShadow: isActive
                    ? '0 0 12px rgba(250, 204, 21, 0.42)'
                    : '0 2px 6px rgba(0,0,0,0.65)',
                }}
              >
                {word}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
};
