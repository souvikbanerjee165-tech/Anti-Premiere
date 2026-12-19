import React, { useMemo } from 'react';
import { Img, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { noise2D } from '@remotion/noise';
import rough from 'roughjs';
import type { PaintActor, PaintPanelData, PaintProp, VideoScene } from '../../shared/schema';
import { FONT_BENGALI, FONT_DISPLAY } from '../fonts';

interface PaintPanelStageProps {
  scene: VideoScene;
  width: number;
  height: number;
  resolvedProps?: PaintProp[];
}

const OUTLINE_TEXT_SHADOW = [
  '-3px -3px 0 #111111',
  '3px -3px 0 #111111',
  '-3px 3px 0 #111111',
  '3px 3px 0 #111111',
  '0 4px 0 #111111',
].join(', ');

const StickActorSvg: React.FC<{
  actor: PaintActor;
  index: number;
  xPx: number;
  yPx: number;
  scale: number;
  fps: number;
}> = ({ actor, index, xPx, yPx, scale, fps }) => {
  const frame = useCurrentFrame();
  const boilStep = Math.floor(frame / 4);
  const wiggleDeg = noise2D(`actor-rot-${index}`, boilStep * 0.4, index) * 0.85;
  const wiggleY = noise2D(`actor-y-${index}`, index, boilStep * 0.4) * 1.6;

  const entry = spring({
    frame: Math.max(0, frame - index * 3),
    fps,
    config: { damping: 13, stiffness: 190 },
  });
  const popScale = interpolate(entry, [0, 1], [0.84, 1]);

  const roleScale = actor.role === 'baby' ? 0.72 : 1;
  const isBlinking = (frame + index * 19) % 72 > 68;
  const mouthOpen = actor.isSpeaking ? (Math.sin((frame / fps) * Math.PI * 11) > -0.2 ? 9 : 3) : 2;
  const gestureBob = actor.pose === 'explaining' && actor.isSpeaking ? Math.sin(frame / 6) * 5 : 0;

  const isScientist = actor.role === 'scientist';
  const hasShirt = actor.role === 'mom' || actor.role === 'citizen' || actor.role === 'boss';
  const isSitting = actor.pose === 'sitting';

  // Eyes geometry
  const renderEyes = () => {
    if (isBlinking || actor.expression === 'sleepy') {
      return (
        <g stroke="#111111" strokeWidth="4.5" strokeLinecap="round" fill="none">
          <path d="M98 84 Q107 88 116 84" />
          <path d="M132 84 Q141 88 150 84" />
        </g>
      );
    }

    const rEye = actor.expression === 'shocked' ? 10 : 8.5;
    const pupilDx = actor.pose === 'pointing_left' ? -2 : actor.pose === 'pointing_right' ? 2 : 0.8;

    return (
      <g>
        <circle cx="107" cy="84" r={rEye} fill="#ffffff" stroke="#111111" strokeWidth="3.5" />
        <circle cx={107 + pupilDx} cy="84" r="3.6" fill="#111111" />
        <circle cx="141" cy="84" r={rEye} fill="#ffffff" stroke="#111111" strokeWidth="3.5" />
        <circle cx={141 + pupilDx} cy="84" r="3.6" fill="#111111" />
        {actor.expression === 'smug' ? (
          <g fill="#ffffff" stroke="#111111" strokeWidth="3">
            <path d="M97 80 H117 L117 75 Q107 72 97 75 Z" />
            <path d="M131 80 H151 L151 75 Q141 72 131 75 Z" />
          </g>
        ) : null}
      </g>
    );
  };

  // Eyebrows
  const renderBrows = () => {
    if (actor.expression === 'angry') {
      return (
        <g stroke="#111111" strokeWidth="4" strokeLinecap="round">
          <line x1="97" y1="67" x2="117" y2="73" />
          <line x1="151" y1="67" x2="131" y2="73" />
        </g>
      );
    }
    if (actor.expression === 'sad' || actor.expression === 'confused') {
      return (
        <g stroke="#111111" strokeWidth="3.8" strokeLinecap="round" fill="none">
          <path d="M97 72 Q107 66 116 69" />
          <path d="M132 69 Q142 66 151 72" />
        </g>
      );
    }
    if (actor.expression === 'shocked' || actor.expression === 'curious') {
      return (
        <g stroke="#111111" strokeWidth="3.8" strokeLinecap="round" fill="none">
          <path d="M98 66 Q107 59 116 66" />
          <path d="M132 66 Q141 59 150 66" />
        </g>
      );
    }
    if (actor.expression === 'smug') {
      return (
        <g stroke="#111111" strokeWidth="3.8" strokeLinecap="round" fill="none">
          <path d="M98 71 Q107 67 116 71" />
          <path d="M132 68 Q141 64 150 68" />
        </g>
      );
    }
    return null;
  };

  // Mouth
  const renderMouth = () => {
    if (actor.expression === 'shocked') {
      return (
        <ellipse
          cx="124"
          cy="108"
          rx="8"
          ry={actor.isSpeaking ? mouthOpen + 2 : 10}
          fill="#7f1d1d"
          stroke="#111111"
          strokeWidth="3.5"
        />
      );
    }
    if (actor.isSpeaking && mouthOpen > 4) {
      return (
        <path
          d={`M111 103 Q124 ${104 + mouthOpen * 1.4} 137 103 Q124 ${101} 111 103 Z`}
          fill="#7f1d1d"
          stroke="#111111"
          strokeWidth="3.2"
        />
      );
    }
    if (actor.expression === 'happy' || actor.expression === 'smug') {
      return (
        <path
          d="M110 103 Q124 114 138 103"
          fill="none"
          stroke="#111111"
          strokeWidth="4"
          strokeLinecap="round"
        />
      );
    }
    if (actor.expression === 'angry' || actor.expression === 'sad') {
      return (
        <path
          d="M111 110 Q124 100 137 110"
          fill="none"
          stroke="#111111"
          strokeWidth="4"
          strokeLinecap="round"
        />
      );
    }
    return (
      <path
        d="M114 106 Q124 103 134 107"
        fill="none"
        stroke="#111111"
        strokeWidth="3.8"
        strokeLinecap="round"
      />
    );
  };

  // Arms based on pose
  const renderArms = () => {
    if (actor.pose === 'pointing_left') {
      return (
        <g stroke="#111111" strokeWidth="6" strokeLinecap="round" fill="none">
          <path d={`M114 156 L58 ${146 + gestureBob} L48 ${142 + gestureBob}`} />
          <path d="M134 156 L158 208" />
        </g>
      );
    }
    if (actor.pose === 'pointing_right') {
      return (
        <g stroke="#111111" strokeWidth="6" strokeLinecap="round" fill="none">
          <path d="M114 156 L92 208" />
          <path d={`M134 156 L190 ${146 + gestureBob} L200 ${142 + gestureBob}`} />
        </g>
      );
    }
    if (actor.pose === 'arms_up' || actor.pose === 'shrugging') {
      return (
        <g stroke="#111111" strokeWidth="6" strokeLinecap="round" fill="none">
          <path d={`M112 156 L78 ${126 + gestureBob} L70 112`} />
          <path d={`M136 156 L170 ${126 + gestureBob} L178 112`} />
        </g>
      );
    }
    if (actor.pose === 'explaining') {
      return (
        <g stroke="#111111" strokeWidth="6" strokeLinecap="round" fill="none">
          <path d={`M112 156 L74 ${168 + gestureBob} L64 ${156 + gestureBob}`} />
          <path d="M136 156 L160 205" />
        </g>
      );
    }
    return (
      <g stroke="#111111" strokeWidth="6" strokeLinecap="round" fill="none">
        <path d="M114 156 L88 212" />
        <path d="M134 156 L160 212" />
      </g>
    );
  };

  return (
    <div
      style={{
        position: 'absolute',
        left: xPx,
        top: yPx + wiggleY,
        transform: `translate(-50%, -50%) scale(${scale * roleScale * popScale}) rotate(${wiggleDeg}deg)`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        pointerEvents: 'none',
        zIndex: 14,
      }}
    >
      {actor.speechBubble ? (
        <div
          style={{
            position: 'relative',
            marginBottom: 8,
            padding: '8px 16px',
            borderRadius: 14,
            backgroundColor: '#ffffff',
            border: '3.5px solid #111111',
            color: '#111111',
            fontFamily: FONT_BENGALI,
            fontSize: 20,
            fontWeight: 800,
            maxWidth: 260,
            textAlign: 'center',
            boxShadow: '4px 4px 0 #111111',
          }}
        >
          {actor.speechBubble}
        </div>
      ) : null}

      <svg width="248" height="310" viewBox="0 0 248 310" overflow="visible">
        {/* Ground shadow */}
        <ellipse cx="124" cy="296" rx="52" ry="9" fill="rgba(0,0,0,0.14)" />

        {/* Legs */}
        {isSitting ? (
          <g stroke="#111111" strokeWidth="6.5" strokeLinecap="round" fill="none">
            <path d="M114 220 L84 252 L92 288" stroke={hasShirt ? actor.pantsColor : '#111111'} />
            <path d="M134 220 L166 252 L160 288" stroke={hasShirt ? actor.pantsColor : '#111111'} />
          </g>
        ) : (
          <g strokeLinecap="round" fill="none">
            <line
              x1="114"
              y1="220"
              x2="104"
              y2="290"
              stroke={hasShirt ? actor.pantsColor : '#111111'}
              strokeWidth={hasShirt ? '12' : '6.5'}
            />
            <line
              x1="134"
              y1="220"
              x2="144"
              y2="290"
              stroke={hasShirt ? actor.pantsColor : '#111111'}
              strokeWidth={hasShirt ? '12' : '6.5'}
            />
            {hasShirt ? (
              <g stroke="#111111" strokeWidth="4">
                <line x1="94" y1="290" x2="109" y2="290" strokeLinecap="round" />
                <line x1="139" y1="290" x2="154" y2="290" strokeLinecap="round" />
              </g>
            ) : null}
          </g>
        )}

        {/* Arms behind torso slightly */}
        {renderArms()}

        {/* Torso / Outfit */}
        {isScientist ? (
          <g>
            <path
              d="M92 146 L156 146 L166 232 L82 232 Z"
              fill={actor.outfitColor || '#ffffff'}
              stroke="#111111"
              strokeWidth="5"
              strokeLinejoin="round"
            />
            <line x1="124" y1="146" x2="124" y2="232" stroke="#111111" strokeWidth="4" />
            <path d="M106 146 L118 176 L124 166" fill="none" stroke="#111111" strokeWidth="3.5" />
            <path d="M142 146 L130 176 L124 166" fill="none" stroke="#111111" strokeWidth="3.5" />
            <rect x="135" y="182" width="16" height="14" fill="none" stroke="#111111" strokeWidth="3" />
          </g>
        ) : hasShirt ? (
          <path
            d="M96 146 L152 146 L158 224 L90 224 Z"
            fill={actor.outfitColor || '#f97316'}
            stroke="#111111"
            strokeWidth="5"
            strokeLinejoin="round"
          />
        ) : actor.role === 'baby' ? (
          <g>
            <line x1="124" y1="136" x2="124" y2="200" stroke="#111111" strokeWidth="6.5" strokeLinecap="round" />
            <path
              d="M98 198 H150 Q152 226 124 228 Q96 226 98 198 Z"
              fill="#e0f2fe"
              stroke="#111111"
              strokeWidth="4.5"
            />
          </g>
        ) : (
          <line
            x1="124"
            y1="138"
            x2="124"
            y2="222"
            stroke="#111111"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
        )}

        {/* Head */}
        <circle cx="124" cy="90" r="48" fill="#ffffff" stroke="#111111" strokeWidth="5.5" />

        {/* Facial Details */}
        {renderEyes()}
        {renderBrows()}
        {renderMouth()}

        {/* Hair / Accessories */}
        {actor.hairStyle === 'bun' ? (
          <g>
            <circle cx="152" cy="40" r="18" fill="#854d0e" stroke="#111111" strokeWidth="4.5" />
            <path
              d="M78 74 C86 38, 162 38, 170 74 C146 54, 102 54, 78 74 Z"
              fill="#854d0e"
              stroke="#111111"
              strokeWidth="4"
            />
          </g>
        ) : null}

        {actor.hairStyle === 'tuft' ? (
          <path
            d="M122 42 Q118 24 128 20 M126 42 Q134 25 142 26"
            fill="none"
            stroke="#111111"
            strokeWidth="4"
            strokeLinecap="round"
          />
        ) : null}

        {actor.hairStyle === 'spiky' ? (
          <path
            d="M84 62 L94 34 L110 48 L124 24 L138 48 L154 34 L164 62"
            fill="#1e293b"
            stroke="#111111"
            strokeWidth="4"
            strokeLinejoin="round"
          />
        ) : null}

        {actor.hairStyle === 'glasses' ? (
          <g fill="rgba(186, 230, 253, 0.35)" stroke="#111111" strokeWidth="3.5">
            <circle cx="107" cy="84" r="14" />
            <circle cx="141" cy="84" r="14" />
            <line x1="121" y1="84" x2="127" y2="84" />
          </g>
        ) : null}

        {actor.hairStyle === 'hat' ? (
          <g stroke="#111111" strokeWidth="4.5">
            <rect x="86" y="20" width="76" height="26" rx="4" fill="#334155" />
            <line x1="72" y1="46" x2="176" y2="46" strokeWidth="6" strokeLinecap="round" />
          </g>
        ) : null}

        {actor.hairStyle === 'beard' ? (
          <path
            d="M90 112 Q124 148 158 112 Q144 134 124 134 Q104 134 90 112 Z"
            fill="#334155"
            stroke="#111111"
            strokeWidth="3.5"
          />
        ) : null}
      </svg>
    </div>
  );
};

const BuiltInDoodleSvg: React.FC<{ prop: PaintProp }> = ({ prop }) => {
  if (prop.kind === 'vault_image' && prop.imageUrl) {
    return (
      <div
        style={{
          width: 240,
          height: 220,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Img
          src={prop.imageUrl}
          style={{
            maxWidth: '100%',
            maxHeight: '100%',
            objectFit: 'contain',
            filter: 'drop-shadow(0 8px 14px rgba(0,0,0,0.22))',
          }}
        />
      </div>
    );
  }

  if (prop.kind === 'custom_svg' && prop.svgMarkup) {
    return (
      <svg width="240" height="240" viewBox="0 0 240 240" overflow="visible">
        <g dangerouslySetInnerHTML={{ __html: prop.svgMarkup }} />
      </svg>
    );
  }

  return (
    <svg width="240" height="220" viewBox="0 0 240 220" overflow="visible">
      {prop.kind === 'cat_domestic' ? (
        <g stroke="#111111" strokeWidth="4.5" strokeLinejoin="round" strokeLinecap="round">
          {/* Blue pillow */}
          <ellipse cx="76" cy="176" rx="52" ry="22" fill="#60a5fa" />
          {/* Chubby orange cat body */}
          <ellipse cx="136" cy="144" rx="54" ry="48" fill="#fb923c" />
          {/* Stripes */}
          <path d="M168 124 Q176 130 184 124 M172 142 Q180 148 188 142" fill="none" />
          {/* Cat head */}
          <circle cx="132" cy="84" r="36" fill="#fb923c" />
          <polygon points="104,60 100,32 124,48" fill="#fb923c" />
          <polygon points="160,60 164,32 140,48" fill="#fb923c" />
          <circle cx="118" cy="80" r="8" fill="#ffffff" />
          <circle cx="119" cy="80" r="3.5" fill="#111111" />
          <circle cx="144" cy="80" r="8" fill="#ffffff" />
          <circle cx="145" cy="80" r="3.5" fill="#111111" />
          <path d="M126 94 Q131 100 136 94" fill="none" />
          {/* Curled tail */}
          <path d="M90 170 Q68 190 110 194" fill="none" stroke="#ea580c" strokeWidth="14" />
          <path d="M90 170 Q68 190 110 194" fill="none" stroke="#111111" strokeWidth="4.5" />
        </g>
      ) : prop.kind === 'cat_wild' ? (
        <g stroke="#111111" strokeWidth="4.5" strokeLinejoin="round" strokeLinecap="round">
          {/* Grass */}
          <path d="M40 192 L32 152 M56 192 L64 146 M174 192 L182 150 M190 192 L202 158" fill="none" stroke="#84cc16" strokeWidth="6" />
          {/* Lean wildcat body */}
          <ellipse cx="132" cy="126" rx="46" ry="26" fill="#d4b46a" />
          <line x1="100" y1="146" x2="94" y2="192" strokeWidth="6" />
          <line x1="118" y1="146" x2="114" y2="192" strokeWidth="6" />
          <line x1="148" y1="146" x2="150" y2="192" strokeWidth="6" />
          <line x1="166" y1="146" x2="172" y2="192" strokeWidth="6" />
          <path d="M178 122 Q212 104 206 144" fill="none" strokeWidth="8" />
          {/* Head */}
          <circle cx="78" cy="88" r="28" fill="#d4b46a" />
          <polygon points="58,68 54,42 74,60" fill="#d4b46a" />
          <polygon points="94,68 100,42 82,60" fill="#d4b46a" />
          <circle cx="68" cy="84" r="6" fill="#fef08a" />
          <circle cx="68" cy="84" r="2.5" fill="#111111" />
          <circle cx="86" cy="84" r="6" fill="#fef08a" />
          <circle cx="86" cy="84" r="2.5" fill="#111111" />
        </g>
      ) : prop.kind === 'baby_face' ? (
        <g stroke="#111111" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M120 44 Q112 24 122 18 M124 44 Q134 26 142 28" fill="none" />
          <circle cx="52" cy="116" r="14" fill="#fed7aa" />
          <circle cx="188" cy="116" r="14" fill="#fed7aa" />
          <circle cx="120" cy="112" r="68" fill="#fed7aa" />
          <circle cx="94" cy="106" r="16" fill="#ffffff" />
          <circle cx="96" cy="106" r="8" fill="#111111" />
          <circle cx="99" cy="102" r="3" fill="#ffffff" stroke="none" />
          <circle cx="146" cy="106" r="16" fill="#ffffff" />
          <circle cx="144" cy="106" r="8" fill="#111111" />
          <circle cx="147" cy="102" r="3" fill="#ffffff" stroke="none" />
          <ellipse cx="76" cy="132" rx="10" ry="6" fill="#fda4af" stroke="none" />
          <ellipse cx="164" cy="132" rx="10" ry="6" fill="#fda4af" stroke="none" />
          <path d="M108 144 Q120 132 132 144 Z" fill="#9f1239" />
        </g>
      ) : prop.kind === 'cat_face' ? (
        <g stroke="#111111" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="64,74 58,24 102,48" fill="#ea580c" />
          <polygon points="176,74 182,24 138,48" fill="#ea580c" />
          <circle cx="120" cy="114" r="66" fill="#f97316" />
          <ellipse cx="120" cy="132" rx="26" ry="20" fill="#ffedd5" stroke="none" />
          <circle cx="94" cy="104" r="17" fill="#ffffff" />
          <circle cx="96" cy="104" r="9" fill="#111111" />
          <circle cx="99" cy="99" r="3.2" fill="#ffffff" stroke="none" />
          <circle cx="146" cy="104" r="17" fill="#ffffff" />
          <circle cx="144" cy="104" r="9" fill="#111111" />
          <circle cx="147" cy="99" r="3.2" fill="#ffffff" stroke="none" />
          <polygon points="112,122 128,122 120,131" fill="#f472b6" />
          <path d="M106 140 Q113 147 120 138 Q127 147 134 140" fill="none" />
          <path d="M62 120 H88 M60 132 H88 M152 120 H178 M152 132 H180" fill="none" strokeWidth="3.2" />
        </g>
      ) : prop.kind === 'heart' ? (
        <path
          d="M120 186 C120 186 42 134 42 82 C42 54 66 36 90 36 C106 36 116 46 120 56 C124 46 134 36 150 36 C174 36 198 54 198 82 C198 134 120 186 120 186 Z"
          fill="#ef4444"
          stroke="#111111"
          strokeWidth="6"
          strokeLinejoin="round"
        />
      ) : prop.kind === 'brain' ? (
        <g stroke="#111111" strokeWidth="5" strokeLinecap="round" fill="#f9a8d4">
          <path d="M120 44 C78 44 52 72 52 108 C52 140 76 164 114 164 H126 C164 164 188 140 188 108 C188 72 162 44 120 44 Z" />
          <line x1="120" y1="46" x2="120" y2="164" />
          <path d="M78 86 Q98 78 96 102 M162 86 Q142 78 144 102 M82 126 Q102 122 104 140 M158 126 Q138 122 136 140" fill="none" />
        </g>
      ) : prop.kind === 'campfire' ? (
        <g stroke="#111111" strokeWidth="4.5" strokeLinejoin="round">
          <rect x="64" y="160" width="112" height="20" rx="6" transform="rotate(-12 120 170)" fill="#92400e" />
          <rect x="64" y="160" width="112" height="20" rx="6" transform="rotate(12 120 170)" fill="#78350f" />
          <path d="M120 34 C156 80 172 124 148 164 H92 C68 124 84 80 120 34 Z" fill="#f97316" />
          <path d="M120 76 C140 104 146 134 132 164 H108 C94 134 100 104 120 76 Z" fill="#facc15" />
        </g>
      ) : prop.kind === 'money' ? (
        <g stroke="#111111" strokeWidth="5" strokeLinejoin="round">
          <rect x="44" y="64" width="152" height="92" rx="10" fill="#4ade80" />
          <circle cx="120" cy="110" r="28" fill="#86efac" />
          <text x="120" y="122" textAnchor="middle" fontSize="36" fontWeight="900" fill="#111111" stroke="none">
            ৳
          </text>
        </g>
      ) : prop.kind === 'phone' ? (
        <g stroke="#111111" strokeWidth="5" strokeLinejoin="round">
          <rect x="74" y="26" width="92" height="168" rx="16" fill="#334155" />
          <rect x="84" y="42" width="72" height="128" rx="6" fill="#38bdf8" />
          <circle cx="120" cy="182" r="5" fill="#94a3b8" />
        </g>
      ) : prop.kind === 'earth' ? (
        <g stroke="#111111" strokeWidth="5">
          <circle cx="120" cy="110" r="70" fill="#38bdf8" />
          <path d="M84 68 Q106 80 96 106 Q78 120 88 148 Q112 152 114 124 Q138 114 148 90 Q128 60 84 68 Z" fill="#4ade80" />
          <path d="M148 124 Q170 130 166 154 Q146 164 148 124 Z" fill="#4ade80" />
        </g>
      ) : prop.kind === 'chart_up' ? (
        <g stroke="#111111" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M46 176 H196 M46 176 V42" fill="none" />
          <rect x="66" y="128" width="24" height="48" fill="#fbbf24" />
          <rect x="106" y="98" width="24" height="78" fill="#fb923c" />
          <rect x="146" y="64" width="24" height="112" fill="#22c55e" />
          <path d="M62 114 L112 80 L176 42 M156 40 L178 40 L176 62" fill="none" stroke="#ef4444" strokeWidth="6" />
        </g>
      ) : prop.kind === 'clock' ? (
        <g stroke="#111111" strokeWidth="5.5" strokeLinecap="round">
          <circle cx="120" cy="110" r="68" fill="#ffffff" />
          <line x1="120" y1="110" x2="120" y2="66" />
          <line x1="120" y1="110" x2="154" y2="122" stroke="#ef4444" />
          <circle cx="120" cy="110" r="5" fill="#111111" />
        </g>
      ) : (
        /* Default Lightbulb */
        <g stroke="#111111" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M120 20 V34 M64 44 L76 54 M176 44 L164 54 M44 96 H60 M180 96 H196" fill="none" stroke="#eab308" />
          <path d="M84 114 C72 96 76 50 120 50 C164 50 168 96 156 114 C146 128 142 138 142 150 H98 C98 138 94 128 84 114 Z" fill="#fef08a" />
          <rect x="98" y="150" width="44" height="24" rx="5" fill="#94a3b8" />
        </g>
      )}
    </svg>
  );
};

export const PaintPanelStage: React.FC<PaintPanelStageProps> = ({
  scene,
  width,
  height,
  resolvedProps,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isPortrait = height > width;

  const panel: PaintPanelData = scene.paintPanel ?? {
    layout: 'single',
    canvasColor: '#d4d4d4',
    topTitle: scene.headline,
    actors: [
      {
        name: 'Host',
        role: 'narrator',
        position: 'right',
        outfitColor: '#ffffff',
        pantsColor: '#1e293b',
        hairStyle: 'none',
        expression: 'happy',
        pose: 'explaining',
        isSpeaking: true,
      },
    ],
    props: resolvedProps ?? [],
    captionStyle: 'comic_strip',
  };

  const propsList = resolvedProps ?? panel.props ?? [];
  const boilStep = Math.floor(frame / 4);

  const dividerPaths = useMemo(() => {
    if (panel.layout !== 'split_compare') return [];
    const gen = rough.generator();
    const xPos = isPortrait ? width * 0.5 : width * 0.5;
    const d = gen.line(xPos, height * 0.14, xPos, height * 0.84, {
      stroke: '#111111',
      strokeWidth: 5.5,
      roughness: 1.7,
      bowing: 1.4,
      seed: 42,
    });
    return gen.toPaths(d);
  }, [panel.layout, width, height, isPortrait]);

  const titlePop = spring({ frame, fps, config: { damping: 14, stiffness: 180 } });

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundColor: panel.canvasColor || '#d4d4d4',
        overflow: 'hidden',
      }}
    >
      {/* Subtle Paper Sketch Texture */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: 0.25,
          backgroundImage: 'radial-gradient(rgba(0,0,0,0.08) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
          pointerEvents: 'none',
        }}
      />

      {/* Simple Room Backdrop (if layout === 'scene_room') */}
      {panel.layout === 'scene_room' ? (
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <div
            style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              height: '28%',
              backgroundColor: '#a8a29e',
              borderTop: '5px solid #111111',
            }}
          />
          {/* Wall Framed Sun Painting */}
          <div
            style={{
              position: 'absolute',
              top: '18%',
              left: '16%',
              width: 120,
              height: 92,
              backgroundColor: '#fef9c3',
              border: '5px solid #111111',
              boxShadow: '4px 4px 0 rgba(0,0,0,0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: '50%',
                backgroundColor: '#facc15',
                border: '3px solid #111111',
              }}
            />
          </div>
          {/* Window */}
          <div
            style={{
              position: 'absolute',
              top: '16%',
              right: '14%',
              width: 150,
              height: 118,
              backgroundColor: '#bae6fd',
              border: '5px solid #111111',
            }}
          >
            <div
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                bottom: 0,
                width: 34,
                backgroundColor: '#fef08a',
                borderRight: '4px solid #111111',
              }}
            />
            <div
              style={{
                position: 'absolute',
                right: 0,
                top: 0,
                bottom: 0,
                width: 34,
                backgroundColor: '#fef08a',
                borderLeft: '4px solid #111111',
              }}
            />
          </div>
        </div>
      ) : null}

      {/* Split Compare Rough Divider + Left / Right Headers */}
      {panel.layout === 'split_compare' ? (
        <>
          <svg
            width={width}
            height={height}
            style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 6 }}
          >
            {dividerPaths.map((p, i) =>
              p.d ? (
                <path
                  key={i}
                  d={p.d}
                  fill="none"
                  stroke={p.stroke || '#111111'}
                  strokeWidth={p.strokeWidth || 5.5}
                  strokeLinecap="round"
                />
              ) : null,
            )}
          </svg>

          {panel.leftTitle ? (
            <div
              style={{
                position: 'absolute',
                top: isPortrait ? '13%' : '8%',
                left: 0,
                width: '50%',
                textAlign: 'center',
                fontFamily: FONT_DISPLAY,
                fontSize: isPortrait ? 40 : 54,
                fontWeight: 900,
                color: '#111111',
                letterSpacing: '0.03em',
                zIndex: 8,
              }}
            >
              {panel.leftTitle}
            </div>
          ) : null}

          {panel.rightTitle ? (
            <div
              style={{
                position: 'absolute',
                top: isPortrait ? '13%' : '8%',
                right: 0,
                width: '50%',
                textAlign: 'center',
                fontFamily: FONT_DISPLAY,
                fontSize: isPortrait ? 40 : 54,
                fontWeight: 900,
                color: '#111111',
                letterSpacing: '0.03em',
                zIndex: 8,
              }}
            >
              {panel.rightTitle}
            </div>
          ) : null}
        </>
      ) : null}

      {/* Bold AXXOR Yellow Black-Outlined Top Title */}
      {panel.topTitle || (panel.layout !== 'split_compare' && scene.headline) ? (
        <div
          style={{
            position: 'absolute',
            top: isPortrait ? '8%' : '5.5%',
            left: '5%',
            right: '5%',
            textAlign: 'center',
            transform: `scale(${interpolate(titlePop, [0, 1], [0.9, 1])})`,
            zIndex: 16,
            pointerEvents: 'none',
          }}
        >
          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: isPortrait ? 52 : 66,
              fontWeight: 900,
              color: '#facc15',
              lineHeight: 1.15,
              textShadow: OUTLINE_TEXT_SHADOW,
              letterSpacing: '0.02em',
            }}
          >
            {panel.topTitle || scene.headline}
          </span>
        </div>
      ) : null}

      {/* Hand-drawn Bullets Card (Diagram mode) */}
      {panel.handdrawnBullets && panel.handdrawnBullets.length > 0 ? (
        <div
          style={{
            position: 'absolute',
            top: isPortrait ? '24%' : '22%',
            left: '6%',
            maxWidth: isPortrait ? '88%' : '46%',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            zIndex: 10,
          }}
        >
          {panel.handdrawnBullets.slice(0, 4).map((b, i) => {
            const bPop = spring({
              frame: Math.max(0, frame - 6 - i * 8),
              fps,
              config: { damping: 14, stiffness: 170 },
            });
            return (
              <div
                key={i}
                style={{
                  transform: `translateY(${interpolate(bPop, [0, 1], [16, 0])}px)`,
                  opacity: interpolate(bPop, [0, 1], [0, 1]),
                  backgroundColor: '#ffffff',
                  border: '4px solid #111111',
                  borderRadius: 12,
                  padding: '10px 16px',
                  boxShadow: '5px 5px 0 #111111',
                  fontFamily: FONT_BENGALI,
                  fontSize: isPortrait ? 22 : 24,
                  fontWeight: 800,
                  color: '#111111',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <span style={{ color: '#ea580c', fontWeight: 900 }}>✓</span>
                <span>{b}</span>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Doodle Props */}
      {propsList.map((prop, idx) => {
        const pop = spring({
          frame: Math.max(0, frame - idx * 5),
          fps,
          config: { damping: 12, stiffness: 210 },
        });
        const px = ((prop.x ?? 35) / 100) * width;
        const py = ((prop.y ?? 55) / 100) * height;
        const rot = noise2D(`prop-${idx}`, boilStep * 0.4, idx) * 1.1;

        return (
          <div
            key={`${prop.kind}-${idx}`}
            style={{
              position: 'absolute',
              left: px,
              top: py,
              transform: `translate(-50%, -50%) scale(${(prop.scale ?? 1) * interpolate(pop, [0, 1], [0.75, 1])}) rotate(${rot}deg)`,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              zIndex: 11,
              pointerEvents: 'none',
            }}
          >
            <BuiltInDoodleSvg prop={prop} />
            {prop.label ? (
              <div
                style={{
                  marginTop: 4,
                  padding: '4px 12px',
                  borderRadius: 8,
                  backgroundColor: '#ffffff',
                  border: '3px solid #111111',
                  fontFamily: FONT_BENGALI,
                  fontSize: isPortrait ? 20 : 22,
                  fontWeight: 800,
                  color: '#111111',
                  boxShadow: '3px 3px 0 #111111',
                }}
              >
                {prop.label}
              </div>
            ) : null}
          </div>
        );
      })}

      {/* Stick-Figure Actors */}
      {(panel.actors ?? []).map((actor, idx) => {
        const anchorX =
          actor.position === 'left'
            ? width * 0.22
            : actor.position === 'right'
              ? width * 0.78
              : width * 0.5;
        const anchorY = isPortrait ? height * 0.62 : height * 0.58;
        const actorScale = isPortrait ? 1.0 : 1.15;

        return (
          <StickActorSvg
            key={`${actor.name}-${idx}`}
            actor={actor}
            index={idx}
            xPx={anchorX}
            yPx={anchorY}
            scale={actorScale}
            fps={fps}
          />
        );
      })}
    </div>
  );
};
