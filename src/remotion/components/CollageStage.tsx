import React from 'react';
import { Img, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { noise2D } from '@remotion/noise';
import type { CollageData, MoodKind, VideoScene } from '../../shared/schema';
import { FONT_BENGALI, FONT_DISPLAY } from '../fonts';

interface CollageStageProps {
  scene: VideoScene;
  width: number;
  height: number;
  resolvedCollage?: CollageData;
}

const MOOD_ACCENTS: Record<
  MoodKind,
  { rim: string; glow: string; badgeBg: string; badgeText: string }
> = {
  explaining: {
    rim: '#facc15',
    glow: 'rgba(250, 204, 21, 0.22)',
    badgeBg: 'rgba(250, 204, 21, 0.16)',
    badgeText: '#fef08a',
  },
  serious: {
    rim: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.22)',
    badgeBg: 'rgba(56, 189, 248, 0.16)',
    badgeText: '#bae6fd',
  },
  shocked: {
    rim: '#ef4444',
    glow: 'rgba(239, 68, 68, 0.28)',
    badgeBg: 'rgba(239, 68, 68, 0.24)',
    badgeText: '#fecaca',
  },
  tension: {
    rim: '#f97316',
    glow: 'rgba(249, 115, 22, 0.26)',
    badgeBg: 'rgba(249, 115, 22, 0.2)',
    badgeText: '#fed7aa',
  },
  triumph: {
    rim: '#10b981',
    glow: 'rgba(16, 185, 129, 0.24)',
    badgeBg: 'rgba(16, 185, 129, 0.2)',
    badgeText: '#a7f3d0',
  },
};

export const CollageStage: React.FC<CollageStageProps> = ({
  scene,
  width,
  height,
  resolvedCollage,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const isPortrait = height > width;

  const collage: CollageData = resolvedCollage ??
    scene.collage ?? {
      mood: scene.mood ?? 'explaining',
      characterSide: 'left',
      characterStickerBorder: true,
    };

  const mood: MoodKind = collage.mood ?? scene.mood ?? 'explaining';
  const palette = MOOD_ACCENTS[mood];

  // Backdrop slow Ken Burns drift (0.25x parallax)
  const bgScale = interpolate(frame, [0, Math.max(1, durationInFrames - 1)], [1.03, 1.12], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const bgPanX = interpolate(frame, [0, Math.max(1, durationInFrames - 1)], [-14, 14], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Mood-driven local camera & motion expressions (zero API image generation needed!)
  let stageScale = 1;
  let stageShakeX = 0;
  let stageShakeY = 0;
  let stageFilter = 'contrast(1.04) saturate(1.04)';

  if (mood === 'shocked') {
    const punch = interpolate(frame, [0, 5, 14], [1.0, 1.13, 1.06], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    stageScale = punch;
    if (frame < 18) {
      const decay = 1 - frame / 18;
      stageShakeX = noise2D('shock-x', frame * 0.95, 1) * 10 * decay;
      stageShakeY = noise2D('shock-y', 2, frame * 0.95) * 8 * decay;
    }
    stageFilter = 'contrast(1.12) saturate(1.1)';
  } else if (mood === 'tension') {
    stageScale = interpolate(frame, [0, Math.max(1, durationInFrames - 1)], [1.0, 1.075], {
      extrapolateRight: 'clamp',
    });
    stageShakeX = noise2D('tension-x', frame * 0.25, 3) * 2.5;
    stageFilter = 'contrast(1.1) brightness(0.95)';
  } else if (mood === 'serious') {
    stageScale = interpolate(frame, [0, Math.max(1, durationInFrames - 1)], [1.0, 1.055], {
      extrapolateRight: 'clamp',
    });
    stageFilter = 'contrast(1.08) saturate(0.94)';
  } else if (mood === 'triumph') {
    stageScale = interpolate(frame, [0, 16], [0.97, 1.03], { extrapolateRight: 'clamp' });
    stageFilter = 'contrast(1.06) saturate(1.12)';
  }

  // Character angle swap at mid-scene or specified timestamp
  const swapFrame =
    collage.angleSwapAtSec !== undefined
      ? Math.max(6, Math.round(collage.angleSwapAtSec * fps))
      : Math.max(18, Math.round(durationInFrames * 0.52));
  const useAltAngle = Boolean(collage.altCharacterUrl) && frame >= swapFrame;
  const activeCharacterUrl = useAltAngle ? collage.altCharacterUrl : collage.characterUrl;

  const charEntry = spring({ frame, fps, config: { damping: 14, stiffness: 165 } });
  const swapBounce = useAltAngle
    ? spring({
        frame: Math.max(0, frame - swapFrame),
        fps,
        config: { damping: 12, stiffness: 260 },
      })
    : 1;

  // Breathing bob + subtle 10fps paper-cutout stop-motion tilt when explaining
  const bobY =
    mood === 'explaining' || mood === 'triumph'
      ? Math.sin(frame / 11) * 6
      : mood === 'tension'
        ? Math.sin(frame / 7) * 3
        : 0;
  const stepFrame = Math.floor(frame / 3);
  const paperWiggleDeg =
    mood === 'explaining'
      ? noise2D('char-rot', stepFrame * 0.45, 7) * 1.4
      : mood === 'shocked' && frame < 14
        ? noise2D('char-shock', frame * 0.7, 2) * 2.2
        : 0;

  const stickerFilter = collage.characterStickerBorder
    ? 'drop-shadow(3px 0 0 #f8fafc) drop-shadow(-3px 0 0 #f8fafc) drop-shadow(0 3px 0 #f8fafc) drop-shadow(0 -3px 0 #f8fafc) drop-shadow(0 18px 30px rgba(0,0,0,0.72))'
    : 'drop-shadow(0 20px 36px rgba(0,0,0,0.75))';

  const hasEvidence = Boolean(
    collage.evidenceTitle ||
      collage.evidencePhotoUrl ||
      (collage.evidencePoints && collage.evidencePoints.length > 0),
  );

  // Character anchor coordinates
  const side = collage.characterSide ?? 'left';
  const charContainerStyle: React.CSSProperties = isPortrait
    ? {
        position: 'absolute',
        bottom: '18%',
        left: side === 'left' ? '6%' : side === 'right' ? 'auto' : '50%',
        right: side === 'right' ? '6%' : 'auto',
        transform: `translate(${side === 'center' ? '-50%' : '0'}, ${interpolate(charEntry, [0, 1], [60, 0]) + bobY}px) rotate(${paperWiggleDeg}deg) scale(${interpolate(swapBounce, [0, 1], [0.93, 1])})`,
        width: side === 'center' ? '72%' : '56%',
        height: hasEvidence ? '44%' : '56%',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        zIndex: 12,
      }
    : {
        position: 'absolute',
        bottom: '6%',
        left: side === 'left' ? '5%' : side === 'right' ? 'auto' : '50%',
        right: side === 'right' ? '5%' : 'auto',
        transform: `translate(${side === 'center' ? '-50%' : '0'}, ${interpolate(charEntry, [0, 1], [54, 0]) + bobY}px) rotate(${paperWiggleDeg}deg) scale(${interpolate(swapBounce, [0, 1], [0.94, 1])})`,
        width: side === 'center' ? '44%' : '40%',
        height: '78%',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        zIndex: 12,
      };

  // Evidence card sits opposite to character
  const evidenceEntry = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: { damping: 16, stiffness: 140 },
  });
  const evidenceSlideY = interpolate(evidenceEntry, [0, 1], [34, 0]);
  const evidenceTilt = side === 'right' ? -1.4 : 1.4;

  const evidenceStyle: React.CSSProperties = isPortrait
    ? {
        position: 'absolute',
        top: scene.headline ? '16%' : '9%',
        left: '7%',
        right: '7%',
        transform: `translateY(${evidenceSlideY}px) rotate(${evidenceTilt * 0.6}deg)`,
        zIndex: 10,
      }
    : {
        position: 'absolute',
        top: scene.headline ? '19%' : '13%',
        left: side === 'right' ? '6%' : side === 'left' ? '46%' : '56%',
        right: side === 'right' ? '47%' : '6%',
        transform: `translateY(${evidenceSlideY}px) rotate(${evidenceTilt}deg)`,
        zIndex: 10,
      };

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundColor: scene.backgroundColor || '#090d16',
        overflow: 'hidden',
      }}
    >
      {/* Animated Camera Layer (mood zooms & shakes here so headline never clips at edge) */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          filter: stageFilter,
          transform: `translate(${stageShakeX}px, ${stageShakeY}px) scale(${stageScale})`,
        }}
      >
        {/* Parallax 0.25x Background Photo or Editorial Backdrop */}
        {collage.backgroundPhotoUrl ? (
          <Img
            src={collage.backgroundPhotoUrl}
            style={{
              position: 'absolute',
              inset: -24,
              width: 'calc(100% + 48px)',
              height: 'calc(100% + 48px)',
              objectFit: 'cover',
              transform: `scale(${bgScale}) translateX(${bgPanX}px)`,
              filter: 'blur(3.5px) brightness(0.48) contrast(1.12) saturate(0.88)',
            }}
          />
        ) : (
          <div
            style={{
              position: 'absolute',
              inset: -40,
              background: `radial-gradient(circle at ${side === 'right' ? '72%' : '28%'} 45%, ${palette.glow} 0%, #0d1424 48%, #070a12 100%)`,
              transform: `scale(${bgScale})`,
            }}
          />
        )}

        {/* Atmospheric Contrast Wash */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(6,9,16,0.72) 0%, rgba(6,9,16,0.22) 48%, rgba(6,9,16,0.84) 100%)',
          }}
        />

        {/* Rim Halo behind Character */}
        <div
          style={{
            position: 'absolute',
            left: side === 'right' ? (isPortrait ? '55%' : '66%') : side === 'left' ? '14%' : '36%',
            bottom: isPortrait ? '22%' : '14%',
            width: isPortrait ? 380 : 480,
            height: isPortrait ? 380 : 480,
            borderRadius: '50%',
            background: `radial-gradient(circle, ${palette.glow} 0%, rgba(0,0,0,0) 70%)`,
            filter: 'blur(22px)',
            pointerEvents: 'none',
          }}
        />

        {/* Evidence / Dossier Card Layer */}
        {hasEvidence ? (
          <div style={evidenceStyle}>
            <div
              style={{
                backgroundColor: 'rgba(248, 246, 238, 0.96)',
                color: '#0f172a',
                borderRadius: 14,
                padding: isPortrait ? '16px 18px' : '22px 24px',
                border: '2px solid rgba(15, 23, 42, 0.16)',
                boxShadow: '0 24px 54px rgba(0,0,0,0.68)',
                position: 'relative',
              }}
            >
              {/* Masking Tape Detail */}
              <div
                style={{
                  position: 'absolute',
                  top: -11,
                  left: '50%',
                  transform: 'translateX(-50%) rotate(-2deg)',
                  width: 96,
                  height: 22,
                  backgroundColor: 'rgba(250, 204, 21, 0.72)',
                  borderRadius: 3,
                  boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
                }}
              />

              {collage.evidenceTitle ? (
                <div
                  style={{
                    fontFamily: FONT_BENGALI,
                    fontSize: isPortrait ? 25 : 27,
                    fontWeight: 800,
                    color: '#0f172a',
                    borderBottom: `3px solid ${palette.rim}`,
                    paddingBottom: 8,
                    marginBottom: 12,
                  }}
                >
                  {collage.evidenceTitle}
                </div>
              ) : null}

              {collage.evidencePhotoUrl ? (
                <div
                  style={{
                    width: '100%',
                    height: isPortrait ? 200 : 250,
                    borderRadius: 10,
                    overflow: 'hidden',
                    border: '2px solid #cbd5e1',
                    marginBottom: collage.evidencePoints?.length ? 12 : 0,
                    backgroundColor: '#1e293b',
                  }}
                >
                  <Img
                    src={collage.evidencePhotoUrl}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                    }}
                  />
                </div>
              ) : null}

              {collage.evidencePoints && collage.evidencePoints.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {collage.evidencePoints.slice(0, 4).map((pt, idx) => {
                    const ptPop = interpolate(frame, [8 + idx * 7, 15 + idx * 7], [0, 1], {
                      extrapolateLeft: 'clamp',
                      extrapolateRight: 'clamp',
                    });
                    return (
                      <div
                        key={idx}
                        style={{
                          opacity: ptPop,
                          transform: `translateX(${interpolate(ptPop, [0, 1], [12, 0])}px)`,
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 10,
                          fontFamily: FONT_BENGALI,
                          fontSize: isPortrait ? 20 : 21,
                          fontWeight: 700,
                          color: '#1e293b',
                          lineHeight: 1.35,
                        }}
                      >
                        <span
                          style={{
                            width: 9,
                            height: 9,
                            borderRadius: '50%',
                            backgroundColor: mood === 'shocked' ? '#dc2626' : '#d97706',
                            marginTop: 8,
                            flexShrink: 0,
                          }}
                        />
                        <span>{pt}</span>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Cutout Character Layer */}
        {activeCharacterUrl ? (
          <div style={charContainerStyle}>
            <Img
              src={activeCharacterUrl}
              style={{
                maxWidth: '100%',
                maxHeight: '100%',
                objectFit: 'contain',
                filter: stickerFilter,
              }}
            />

            {collage.reactionTag ? (
              <div
                style={{
                  position: 'absolute',
                  top: '12%',
                  right: side === 'right' ? 'auto' : '-4%',
                  left: side === 'right' ? '-4%' : 'auto',
                  padding: '7px 16px',
                  borderRadius: 999,
                  backgroundColor: palette.badgeBg,
                  border: `2px solid ${palette.rim}`,
                  color: palette.badgeText,
                  fontFamily: FONT_BENGALI,
                  fontSize: isPortrait ? 20 : 22,
                  fontWeight: 800,
                  boxShadow: '0 10px 24px rgba(0,0,0,0.6)',
                  transform: 'rotate(-6deg)',
                  whiteSpace: 'nowrap',
                }}
              >
                {collage.reactionTag}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Editorial Scene Headline Header (Pinned Cleanly Inside Frame) */}
      {scene.headline ? (
        <div
          style={{
            position: 'absolute',
            top: isPortrait ? 68 : 34,
            left: isPortrait ? '6%' : '5%',
            maxWidth: isPortrait ? '84%' : '56%',
            zIndex: 18,
          }}
        >
          {scene.yearBadge ? (
            <div
              style={{
                display: 'inline-block',
                marginBottom: 6,
                padding: '4px 12px',
                borderRadius: 6,
                backgroundColor: palette.rim,
                color: '#090d16',
                fontFamily: FONT_DISPLAY,
                fontSize: 16,
                fontWeight: 900,
                letterSpacing: '0.06em',
              }}
            >
              {scene.yearBadge}
            </div>
          ) : null}
          <div
            style={{
              fontFamily: FONT_BENGALI,
              fontSize: isPortrait ? 36 : 38,
              fontWeight: 800,
              color: '#f8fafc',
              lineHeight: 1.24,
              textShadow: '0 4px 18px rgba(0,0,0,0.85)',
            }}
          >
            {scene.headline}
          </div>
          {scene.subheadline ? (
            <div
              style={{
                marginTop: 4,
                fontFamily: FONT_BENGALI,
                fontSize: isPortrait ? 21 : 20,
                fontWeight: 500,
                color: palette.badgeText,
              }}
            >
              {scene.subheadline}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
