import React from 'react';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { CartoonCharacter, VideoScene } from '../../shared/schema';
import { FONT_BENGALI } from '../fonts';

interface CartoonStageProps {
  scene: VideoScene;
  width: number;
  height: number;
}

const CharacterSprite: React.FC<{
  char: CartoonCharacter;
  x: number;
  y: number;
  scale: number;
}> = ({ char, x, y, scale }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const bounce = char.isSpeaking ? Math.sin((frame / fps) * Math.PI * 5) * 4 : 0;
  const mouthOpen = char.isSpeaking ? (Math.sin((frame / fps) * Math.PI * 12) > -0.15 ? 10 : 3) : 2;
  const isBlinking = frame % 75 > 71;

  const pop = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 140 },
  });

  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y + bounce,
        transform: `translate(-50%, -50%) scale(${scale * (0.88 + 0.12 * pop)})`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
      }}
    >
      <svg width="240" height="360" viewBox="0 0 240 360">
        {/* Shadow */}
        <ellipse cx="120" cy="342" rx="68" ry="12" fill="rgba(0,0,0,0.35)" />

        {/* Legs */}
        <rect x="86" y="250" width="24" height="82" rx="10" fill="#1e293b" />
        <rect x="130" y="250" width="24" height="82" rx="10" fill="#1e293b" />

        {/* Torso / Shirt */}
        <rect x="70" y="152" width="100" height="112" rx="28" fill={char.shirtColor} stroke="#0f172a" strokeWidth="5" />

        {/* Left Arm */}
        {char.pose === 'hand_up' ? (
          <path d="M74 166 Q38 110 56 76" fill="none" stroke={char.skinColor} strokeWidth="20" strokeLinecap="round" />
        ) : (
          <path d="M74 168 Q48 205 64 238" fill="none" stroke={char.skinColor} strokeWidth="20" strokeLinecap="round" />
        )}

        {/* Right Arm */}
        {char.pose === 'pointing' ? (
          <path d="M166 168 Q210 156 226 144" fill="none" stroke={char.skinColor} strokeWidth="20" strokeLinecap="round" />
        ) : (
          <path d="M166 168 Q192 205 176 238" fill="none" stroke={char.skinColor} strokeWidth="20" strokeLinecap="round" />
        )}

        {/* Head */}
        <circle cx="120" cy="94" r="64" fill={char.skinColor} stroke="#0f172a" strokeWidth="5" />

        {/* Hair cap */}
        <path d="M60 78 C64 28, 176 28, 180 78 C156 58, 84 58, 60 78 Z" fill="#1e1b18" />

        {/* Eyes */}
        {isBlinking ? (
          <>
            <path d="M88 88 H106" stroke="#0f172a" strokeWidth="5" strokeLinecap="round" />
            <path d="M134 88 H152" stroke="#0f172a" strokeWidth="5" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="97" cy="88" r="9" fill="#ffffff" stroke="#0f172a" strokeWidth="3" />
            <circle cx="98" cy="88" r="4.5" fill="#0f172a" />
            <circle cx="143" cy="88" r="9" fill="#ffffff" stroke="#0f172a" strokeWidth="3" />
            <circle cx="144" cy="88" r="4.5" fill="#0f172a" />
          </>
        )}

        {/* Eyebrows */}
        {char.expression === 'shocked' ? (
          <>
            <path d="M86 70 Q97 62 108 70" stroke="#0f172a" strokeWidth="4.5" fill="none" strokeLinecap="round" />
            <path d="M132 70 Q143 62 154 70" stroke="#0f172a" strokeWidth="4.5" fill="none" strokeLinecap="round" />
          </>
        ) : (
          <>
            <path d="M86 75 H108" stroke="#0f172a" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M132 75 H154" stroke="#0f172a" strokeWidth="4.5" strokeLinecap="round" />
          </>
        )}

        {/* Mouth */}
        {char.expression === 'happy' && !char.isSpeaking ? (
          <path d="M98 118 Q120 138 142 118" fill="none" stroke="#0f172a" strokeWidth="5" strokeLinecap="round" />
        ) : char.expression === 'shocked' && !char.isSpeaking ? (
          <ellipse cx="120" cy="124" rx="12" ry="15" fill="#7f1d1d" stroke="#0f172a" strokeWidth="4" />
        ) : (
          <ellipse cx="120" cy="122" rx="18" ry={mouthOpen} fill="#7f1d1d" stroke="#0f172a" strokeWidth="4" />
        )}
      </svg>

      <div
        style={{
          marginTop: -6,
          padding: '4px 12px',
          borderRadius: 999,
          backgroundColor: 'rgba(9, 13, 20, 0.85)',
          color: '#f8fafc',
          fontFamily: FONT_BENGALI,
          fontSize: 20,
          fontWeight: 700,
          border: '1px solid rgba(255,255,255,0.2)',
        }}
      >
        {char.name}
      </div>
    </div>
  );
};

export const CartoonStage: React.FC<CartoonStageProps> = ({ scene, width, height }) => {
  const isPortrait = height > width;
  const characters: CartoonCharacter[] = scene.characters?.length
    ? scene.characters
    : [
        {
          name: 'কথক',
          role: 'speaker',
          position: 'left',
          shirtColor: '#e11d48',
          skinColor: '#f3c69f',
          expression: 'happy',
          pose: 'hand_up',
          isSpeaking: true,
        },
        {
          name: 'শ্রোতা',
          role: 'listener',
          position: 'right',
          shirtColor: '#2563eb',
          skinColor: '#eab68d',
          expression: 'thinking',
          pose: 'idle',
          isSpeaking: false,
        },
      ];

  const posXMap: Record<'left' | 'center' | 'right', number> = {
    left: width * 0.28,
    center: width * 0.5,
    right: width * 0.72,
  };

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: scene.backgroundColor || 'linear-gradient(180deg, #38bdf8 0%, #bae6fd 52%, #475569 52%, #1e293b 100%)',
        overflow: 'hidden',
      }}
    >
      {/* Distant stylized hills & ground */}
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        <ellipse cx={width * 0.2} cy={height * 0.53} rx={width * 0.35} ry={height * 0.08} fill="#15803d" opacity="0.85" />
        <ellipse cx={width * 0.8} cy={height * 0.53} rx={width * 0.38} ry={height * 0.09} fill="#166534" opacity="0.85" />
        <rect x="0" y={height * 0.52} width={width} height={height * 0.48} fill="#334155" />
        <rect x="0" y={height * 0.52} width={width} height={14} fill="#16a34a" />
      </svg>

      {characters.map((char, idx) => (
        <CharacterSprite
          key={`${char.name}-${idx}`}
          char={char}
          x={posXMap[char.position]}
          y={height * (isPortrait ? 0.56 : 0.6)}
          scale={isPortrait ? 1.25 : 1.05}
        />
      ))}
    </div>
  );
};
