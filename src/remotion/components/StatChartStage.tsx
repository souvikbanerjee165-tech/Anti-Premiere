import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { VideoScene } from '../../shared/schema';
import { FONT_BENGALI, FONT_DISPLAY } from '../fonts';

interface StatChartStageProps {
  scene: VideoScene;
  width: number;
  height: number;
}

function formatAnimatedHero(hero: string, progress: number): string {
  const match = hero.match(/^([^\d]*)([\d,.]+)(.*)$/);
  if (!match) return hero;
  const [, prefix, numStr, suffix] = match;
  const cleaned = Number(numStr.replace(/,/g, ''));
  if (!Number.isFinite(cleaned)) return hero;
  const hasDecimal = numStr.includes('.');
  const decimals = hasDecimal ? (numStr.split('.')[1]?.length ?? 1) : 0;
  const current = cleaned * progress;
  const formatted = hasDecimal
    ? current.toFixed(decimals)
    : Math.round(current).toLocaleString('en-US');
  return `${prefix}${formatted}${suffix}`;
}

export const StatChartStage: React.FC<StatChartStageProps> = ({ scene, width, height }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isPortrait = height > width;

  const data = scene.statChart ?? {
    heroNumber: '74%',
    heroLabel: scene.headline || 'গুরুত্বপূর্ণ পরিসংখ্যান',
    bars: [
      { label: 'বিভাগ ১', value: 74, displayValue: '74%', color: '#facc15' },
      { label: 'বিভাগ ২', value: 42, displayValue: '42%', color: '#38bdf8' },
    ],
    sourceCitation: 'Research Data',
  };

  const countProgress = interpolate(frame, [2, 30], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

  const bars = data.bars ?? [];
  const maxVal = Math.max(1, ...bars.map((b) => Math.abs(b.value)));
  const defaultPalette = ['#facc15', '#38bdf8', '#10b981', '#f97316', '#a855f7'];

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background:
          scene.backgroundColor ||
          'radial-gradient(circle at 50% 35%, #182338 0%, #070a10 82%)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        padding: isPortrait ? '18% 8% 22%' : '12% 12% 14%',
        gap: isPortrait ? 26 : 30,
      }}
    >
      {/* Hero Number Callout */}
      {data.heroNumber ? (
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: isPortrait ? 92 : 108,
              fontWeight: 900,
              lineHeight: 1.05,
              color: '#facc15',
              textShadow: '0 8px 34px rgba(250, 204, 21, 0.35)',
            }}
          >
            {formatAnimatedHero(data.heroNumber, countProgress)}
          </div>
          {data.heroLabel ? (
            <div
              style={{
                marginTop: 8,
                fontFamily: FONT_BENGALI,
                fontSize: isPortrait ? 30 : 32,
                fontWeight: 700,
                color: '#e2e8f0',
              }}
            >
              {data.heroLabel}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Animated Bar Comparison */}
      {bars.length > 0 ? (
        <div
          style={{
            width: '100%',
            maxWidth: 1120,
            backgroundColor: 'rgba(15, 23, 42, 0.78)',
            border: '1px solid rgba(148, 163, 184, 0.25)',
            borderRadius: 16,
            padding: isPortrait ? '20px 22px' : '28px 36px',
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
            boxShadow: '0 20px 50px rgba(0,0,0,0.6)',
          }}
        >
          {bars.map((bar, idx) => {
            const barAnim = spring({
              frame: Math.max(0, frame - idx * 4 - 6),
              fps,
              config: { damping: 16, stiffness: 120 },
            });
            const pct = Math.max(6, Math.min(100, (Math.abs(bar.value) / maxVal) * 100));
            const color = bar.color || defaultPalette[idx % defaultPalette.length];

            return (
              <div key={`${bar.label}-${idx}`} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontFamily: FONT_BENGALI,
                    fontSize: isPortrait ? 23 : 24,
                    fontWeight: 700,
                    color: '#f1f5f9',
                  }}
                >
                  <span>{bar.label}</span>
                  <span style={{ color }}>{bar.displayValue ?? String(bar.value)}</span>
                </div>
                <div
                  style={{
                    width: '100%',
                    height: isPortrait ? 26 : 30,
                    backgroundColor: 'rgba(255,255,255,0.07)',
                    borderRadius: 999,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${pct * barAnim}%`,
                      height: '100%',
                      background: color,
                      borderRadius: 999,
                      boxShadow: `0 0 18px ${color}66`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {data.sourceCitation ? (
        <div
          style={{
            alignSelf: 'flex-end',
            maxWidth: 1120,
            fontFamily: FONT_BENGALI,
            fontSize: 18,
            color: '#94a3b8',
          }}
        >
          সূত্র: {data.sourceCitation}
        </div>
      ) : null}
    </div>
  );
};
