import React, { useMemo } from 'react';
import { Easing, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { evolvePath } from '@remotion/paths';
import { geoGraticule10, geoMercator, geoPath } from 'd3-geo';
import type { VideoScene } from '../../shared/schema';
import { findGeoRegion, getBaseWorldFeatures, getRegionFlagCode } from '../../shared/geoCatalog';
import { FONT_BENGALI } from '../fonts';
import { IconGlyph } from './IconGlyph';

interface MapStageProps {
  scene: VideoScene;
  width: number;
  height: number;
  assetBaseUrl?: string;
}

export const MapStage: React.FC<MapStageProps> = ({
  scene,
  width,
  height,
  assetBaseUrl = '',
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const camFrom = scene.cameraFrom ?? { lon: 78.5, lat: 23.5, zoom: 2.5 };
  const camTo = scene.cameraTo ?? camFrom;

  const camProgress = interpolate(frame, [0, Math.max(1, durationInFrames - 1)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });

  const lon = interpolate(camProgress, [0, 1], [camFrom.lon, camTo.lon]);
  const lat = interpolate(camProgress, [0, 1], [camFrom.lat, camTo.lat]);
  const zoom = interpolate(camProgress, [0, 1], [camFrom.zoom, camTo.zoom]);

  const baseScale = Math.min(width, height) * 0.42;

  const { projection, pathGen, graticulePath, baseLandPaths } = useMemo(() => {
    const proj = geoMercator()
      .center([lon, lat])
      .scale(baseScale * zoom)
      .translate([width / 2, height / 2]);

    const pg = geoPath(proj);
    const grat = pg(geoGraticule10()) ?? '';
    const baseFeatures = getBaseWorldFeatures();
    const lands = baseFeatures
      .map((f, idx) => ({
        key: String(f.id ?? f.properties?.name ?? idx),
        d: pg(f) ?? '',
      }))
      .filter((item) => item.d.length > 0);

    return {
      projection: proj,
      pathGen: pg,
      graticulePath: grat,
      baseLandPaths: lands,
    };
  }, [lon, lat, zoom, baseScale, width, height]);

  const highlightReveal = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 120, mass: 0.8 },
  });

  const borderDrawProgress = interpolate(
    frame,
    [4, Math.max(18, Math.round(durationInFrames * 0.45))],
    [0, 1],
    {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.cubic),
    },
  );

  const pulseWave = 0.5 + 0.5 * Math.sin((frame / fps) * Math.PI * 3);

  const resolvedHighlights = (scene.highlights ?? [])
    .map((hl) => {
      const entry = findGeoRegion(hl.regionId);
      if (!entry) return null;
      const d = pathGen(entry.feature) ?? '';
      if (!d) return null;
      const projected = projection(entry.centroid);
      return { hl, entry, d, projected };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundColor: scene.backgroundColor || '#070a10',
        overflow: 'hidden',
      }}
    >
      {/* Subtle atmospheric ocean gradient */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(circle at 50% 45%, rgba(28, 45, 72, 0.34) 0%, rgba(7, 10, 16, 0.96) 76%)',
        }}
      />

      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        <defs>
          <filter id="land-relief" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#000000" floodOpacity="0.65" />
          </filter>
          <filter id="highlight-glow" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="7" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="border-glow" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Lat/Lon Grid */}
        <path
          d={graticulePath}
          fill="none"
          stroke="#192334"
          strokeWidth={1}
          strokeOpacity={0.55}
        />

        {/* World Base Landmasses */}
        <g filter="url(#land-relief)">
          {baseLandPaths.map((land) => (
            <path
              key={land.key}
              d={land.d}
              fill="#353d49"
              stroke="#141a24"
              strokeWidth={1.1}
              strokeLinejoin="round"
            />
          ))}
        </g>

        {/* Highlighted Regions */}
        {resolvedHighlights.map(({ hl, entry, d }, index) => {
          const itemDelay = index * 3;
          const fade = interpolate(frame - itemDelay, [0, 10], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          });
          const activeOpacity = (hl.opacity ?? 0.86) * fade * (0.4 + 0.6 * highlightReveal);
          const strokeWidth = hl.pulse ? 2.4 + pulseWave * 2.4 : 2.2;

          return (
            <g key={`${entry.id}-${index}`} filter={hl.pulse ? 'url(#highlight-glow)' : undefined}>
              <path
                d={d}
                fill={hl.color}
                fillOpacity={activeOpacity}
                stroke="#ffffff"
                strokeOpacity={0.85 * fade}
                strokeWidth={strokeWidth}
                strokeLinejoin="round"
              />
            </g>
          );
        })}

        {/* Animated Border Lines (e.g., Durand Line, Radcliffe Line, McMahon Line) */}
        {(scene.borderLines ?? []).map((line, idx) => {
          const coords = line.points
            .map((pt) => projection(pt))
            .filter((p): p is [number, number] => p !== null);

          if (coords.length < 2) return null;

          const pathD = coords
            .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`)
            .join(' ');

          const evolved = line.dashed ? null : evolvePath(borderDrawProgress, pathD);

          return (
            <g key={`border-${idx}`} filter="url(#border-glow)">
              <path
                d={pathD}
                fill="none"
                stroke={line.color}
                strokeWidth={6}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={line.dashed ? '14 10' : evolved?.strokeDasharray}
                strokeDashoffset={line.dashed ? 0 : evolved?.strokeDashoffset}
                strokeOpacity={line.dashed ? borderDrawProgress : 0.95}
              />
            </g>
          );
        })}
      </svg>

      {/* Projected Country/Region Labels */}
      {resolvedHighlights.map(({ hl, entry, projected }, index) => {
        if (!hl.label || !projected) return null;
        const [rawX, rawY] = projected;
        const clampedX = Math.min(width - 90, Math.max(90, rawX));
        const clampedY = Math.min(height - 240, Math.max(210, rawY));

        const pop = spring({
          frame: Math.max(0, frame - index * 3 - 2),
          fps,
          config: { damping: 14, stiffness: 160, mass: 0.65 },
        });

        const iso2 = getRegionFlagCode(entry.id);
        const flagSvgUrl = iso2
          ? `${assetBaseUrl}/assets-pack/flags/circle-flags/flags/${iso2}.svg`
          : undefined;

        return (
          <div
            key={`label-${entry.id}-${index}`}
            style={{
              position: 'absolute',
              left: clampedX,
              top: clampedY,
              transform: `translate(-50%, -50%) scale(${0.7 + 0.3 * pop})`,
              opacity: pop,
              padding: '5px 14px',
              borderRadius: 10,
              backgroundColor: 'rgba(8, 12, 20, 0.88)',
              border: `2px solid ${hl.color}`,
              color: '#ffffff',
              fontFamily: FONT_BENGALI,
              fontSize: width > height ? 24 : 26,
              fontWeight: 800,
              letterSpacing: '0.01em',
              whiteSpace: 'nowrap',
              boxShadow: '0 6px 18px rgba(0,0,0,0.75)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              pointerEvents: 'none',
            }}
          >
            {flagSvgUrl && hl.flag ? (
              <Img
                src={flagSvgUrl}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: '999px',
                  objectFit: 'cover',
                  boxShadow: '0 0 0 1.5px rgba(255,255,255,0.45)',
                }}
              />
            ) : null}
            <span>{hl.label}</span>
            {!flagSvgUrl && hl.flag ? <span style={{ fontSize: '1.05em' }}>{hl.flag}</span> : null}
          </div>
        );
      })}

      {/* Border Line Name Tags */}
      {(scene.borderLines ?? []).map((line, idx) => {
        if (!line.name || line.points.length < 2) return null;
        const midPt = line.points[Math.floor(line.points.length / 2)];
        const proj = projection(midPt);
        if (!proj) return null;

        return (
          <div
            key={`border-tag-${idx}`}
            style={{
              position: 'absolute',
              left: Math.min(width - 110, Math.max(110, proj[0])),
              top: Math.min(height - 220, Math.max(200, proj[1] - 32)),
              transform: 'translate(-50%, -50%)',
              opacity: borderDrawProgress,
              padding: '4px 12px',
              borderRadius: 999,
              backgroundColor: line.color,
              color: '#090d14',
              fontFamily: FONT_BENGALI,
              fontSize: 20,
              fontWeight: 800,
              whiteSpace: 'nowrap',
              boxShadow: '0 4px 16px rgba(0,0,0,0.65)',
              pointerEvents: 'none',
            }}
          >
            {line.name}
          </div>
        );
      })}

      {/* Icon Badges */}
      {(scene.badges ?? []).map((badge, idx) => {
        let bx = width * 0.5;
        let by = height * 0.25;
        if (badge.lonLat) {
          const p = projection(badge.lonLat);
          if (p) {
            bx = Math.min(width - 80, Math.max(80, p[0]));
            by = Math.min(height - 230, Math.max(190, p[1]));
          }
        } else if (badge.screenPos) {
          bx = (badge.screenPos.x / 100) * width;
          by = (badge.screenPos.y / 100) * height;
        }

        return (
          <IconGlyph
            key={`badge-${idx}`}
            icon={badge.icon}
            label={badge.label}
            x={bx}
            y={by}
            accentColor={badge.accentColor}
            delayFrames={6 + idx * 4}
          />
        );
      })}
    </div>
  );
};
