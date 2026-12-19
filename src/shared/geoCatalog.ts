import { geoArea, geoBounds, geoCentroid } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, Geometry, MultiPolygon, Polygon, Position } from 'geojson';
import countries50m from 'world-atlas/countries-50m.json';

export interface GeoRegionEntry {
  id: string;
  name: string;
  aliases: string[];
  centroid: [number, number];
  recommendedZoomPortrait: number;
  recommendedZoomLandscape: number;
  feature: Feature<Geometry>;
  isCustomHistorical?: boolean;
}

function normalizeRingWinding(ring: Position[]): Position[] {
  const closed =
    ring.length > 0 &&
    (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1])
      ? [...ring, ring[0]]
      : [...ring];

  const testFeature: Feature<Polygon> = {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [closed],
    },
  };

  // d3-geo spherical polygons with area > 2*PI represent the inverted complement of the globe.
  if (geoArea(testFeature) > 2 * Math.PI) {
    return [...closed].reverse();
  }
  return closed;
}

function makeCustomPolygon(
  id: string,
  name: string,
  ring: Position[],
): Feature<Polygon> {
  return {
    type: 'Feature',
    id,
    properties: { name },
    geometry: {
      type: 'Polygon',
      coordinates: [normalizeRingWinding(ring)],
    },
  };
}

const REGION_ALIASES: Record<string, string[]> = {
  India: ['india', 'ভারত', 'হিন্দুস্তান', 'bharat', 'hindustan', 'भारत'],
  Bangladesh: ['bangladesh', 'বাংলাদেশ', 'bangla', 'east bengal', 'বাংলা', 'बांग्लादेश'],
  Pakistan: ['pakistan', 'পাকিস্তান', 'पाकिस्तान'],
  Afghanistan: ['afghanistan', 'আফগানিস্তান', 'afghan', 'अफगानिस्तान'],
  Nepal: ['nepal', 'নেপাল', 'नेपाल'],
  Bhutan: ['bhutan', 'ভুটান', 'भूटान'],
  Myanmar: ['myanmar', 'burma', 'মায়ানমার', 'মিয়ানমার', 'বার্মা', 'म्यांमार'],
  China: ['china', 'চীন', 'चीन'],
  'Sri Lanka': ['sri lanka', 'শ্রীলঙ্কা', 'ceylon', 'श्रीलंका'],
  'United States of America': ['usa', 'us', 'united states', 'america', 'আমেরিকা', 'যুক্তরাষ্ট্র'],
  'United Kingdom': ['uk', 'britain', 'great britain', 'england', 'british', 'যুক্তরাজ্য', 'ব্রিটেন', 'ইংল্যান্ড'],
  Russia: ['russia', 'রাশিয়া', 'ussr', 'সোভিয়েত'],
  Iran: ['iran', 'ইরান', 'persia'],
  Turkey: ['turkey', 'turkiye', 'তুরস্ক'],
  Israel: ['israel', 'ইসরায়েল'],
  Palestine: ['palestine', 'ফিলিস্তিন'],
  Ukraine: ['ukraine', 'ইউক্রেন'],
  Japan: ['japan', 'জাপান'],
  France: ['france', 'ফ্রান্স'],
  Germany: ['germany', 'জার্মানি'],
  SaudiArabia: ['saudi arabia', 'সৌদি আরব'],
  'Saudi Arabia': ['saudi arabia', 'সৌদি আরব'],
  Egypt: ['egypt', 'মিশর'],
};

const CUSTOM_HISTORICAL_SPECS: Array<{
  id: string;
  name: string;
  aliases: string[];
  ring: Position[];
}> = [
  {
    id: 'Tibet',
    name: 'Tibet',
    aliases: ['tibet', 'তিব্বত', 'তিব্বত অঞ্চল', 'तिब्बत'],
    ring: [
      [78.5, 34.0],
      [81.0, 35.5],
      [86.5, 36.0],
      [92.0, 35.5],
      [97.5, 33.5],
      [99.0, 30.5],
      [97.5, 28.2],
      [94.0, 29.0],
      [91.5, 27.9],
      [88.9, 27.6],
      [85.0, 28.4],
      [81.2, 30.2],
      [78.8, 32.0],
    ],
  },
  {
    id: 'Maurya Empire',
    name: 'Maurya Empire',
    aliases: ['maurya empire', 'maurya', 'মৌর্য সাম্রাজ্য', 'মৌর্য', 'मौर्य साम्राज्य'],
    ring: [
      [62.0, 34.5],
      [67.5, 36.0],
      [72.0, 35.2],
      [77.0, 32.5],
      [82.5, 29.0],
      [88.5, 26.8],
      [91.8, 25.0],
      [89.5, 22.0],
      [85.2, 19.5],
      [80.8, 15.8],
      [77.5, 13.0],
      [75.0, 15.0],
      [72.8, 19.5],
      [69.0, 23.0],
      [67.0, 25.0],
      [63.0, 27.5],
      [61.5, 31.5],
    ],
  },
  {
    id: 'British India',
    name: 'British India',
    aliases: ['british india', 'ব্রিটিশ ভারত', 'british raj', 'ब्रिटिश भारत'],
    ring: [
      [61.5, 25.2],
      [63.5, 29.5],
      [66.8, 31.2],
      [70.2, 34.5],
      [74.5, 36.8],
      [78.5, 35.2],
      [80.8, 30.2],
      [88.2, 27.9],
      [92.0, 27.8],
      [97.2, 28.1],
      [97.5, 24.5],
      [94.5, 21.5],
      [92.3, 20.8],
      [89.5, 21.8],
      [85.2, 19.3],
      [80.3, 13.0],
      [77.5, 8.1],
      [75.0, 12.8],
      [72.8, 19.0],
      [68.8, 22.8],
      [66.8, 24.8],
    ],
  },
];

function computeRecommendedZoom(feat: Feature<Geometry>): {
  portrait: number;
  landscape: number;
} {
  const [[minLon, minLat], [maxLon, maxLat]] = geoBounds(feat);
  let lonSpan = Math.abs(maxLon - minLon);
  if (lonSpan > 180) {
    // Handle antimeridian-crossing countries gracefully
    lonSpan = 60;
  }
  const latSpan = Math.max(1.5, Math.abs(maxLat - minLat));
  const effectiveSpan = Math.max(2.5, lonSpan, latSpan * 1.15);

  const portrait = Math.min(12, Math.max(1.1, Number((58 / effectiveSpan).toFixed(2))));
  const landscape = Math.min(12, Math.max(1.1, Number((82 / effectiveSpan).toFixed(2))));
  return { portrait, landscape };
}

function safeCentroid(feat: Feature<Geometry>): [number, number] {
  const c = geoCentroid(feat);
  if (Number.isFinite(c[0]) && Number.isFinite(c[1])) {
    return [Number(c[0].toFixed(2)), Number(c[1].toFixed(2))];
  }
  return [78.96, 22.59];
}

let cachedCatalog: GeoRegionEntry[] | null = null;
let cachedBaseFeatures: Feature<Geometry>[] | null = null;

function initCatalog(): void {
  if (cachedCatalog && cachedBaseFeatures) return;

  const topology = countries50m as unknown as Topology<{
    countries: GeometryCollection<{ name?: string }>;
  }>;
  const fc = feature(topology, topology.objects.countries);

  const entries: GeoRegionEntry[] = [];
  const baseFeatures: Feature<Geometry>[] = [];

  for (const feat of fc.features) {
    const rawName = String(feat.properties?.name ?? feat.id ?? 'Unknown').trim();
    if (!rawName || rawName === 'Antarctica') continue;

    // Ensure polygon rings match d3-geo winding if needed
    baseFeatures.push(feat);

    const centroid = safeCentroid(feat);
    const zooms = computeRecommendedZoom(feat);
    const aliases = [rawName.toLowerCase(), ...(REGION_ALIASES[rawName] ?? [])];

    entries.push({
      id: rawName,
      name: rawName,
      aliases: Array.from(new Set(aliases)),
      centroid,
      recommendedZoomPortrait: zooms.portrait,
      recommendedZoomLandscape: zooms.landscape,
      feature: feat,
    });
  }

  // Add East Pakistan / West Pakistan aliases referencing Bangladesh & Pakistan geometry
  const bdEntry = entries.find((e) => e.id === 'Bangladesh');
  if (bdEntry) {
    entries.push({
      ...bdEntry,
      id: 'East Pakistan',
      name: 'East Pakistan',
      aliases: ['east pakistan', 'পূর্ব পাকিস্তান', 'पूर्वी पाकिस्तान'],
      isCustomHistorical: true,
    });
  }
  const pkEntry = entries.find((e) => e.id === 'Pakistan');
  if (pkEntry) {
    entries.push({
      ...pkEntry,
      id: 'West Pakistan',
      name: 'West Pakistan',
      aliases: ['west pakistan', 'পশ্চিম পাকিস্তান', 'पश्चिमी पाकिस्तान'],
      isCustomHistorical: true,
    });
  }

  for (const spec of CUSTOM_HISTORICAL_SPECS) {
    const feat = makeCustomPolygon(spec.id, spec.name, spec.ring);
    const centroid = safeCentroid(feat);
    const zooms = computeRecommendedZoom(feat);
    entries.push({
      id: spec.id,
      name: spec.name,
      aliases: spec.aliases.map((a) => a.toLowerCase()),
      centroid,
      recommendedZoomPortrait: zooms.portrait,
      recommendedZoomLandscape: zooms.landscape,
      feature: feat,
      isCustomHistorical: true,
    });
  }

  cachedBaseFeatures = baseFeatures;
  cachedCatalog = entries;
}

export function getBaseWorldFeatures(): Feature<Geometry>[] {
  initCatalog();
  return cachedBaseFeatures!;
}

export function getAllGeoEntries(): GeoRegionEntry[] {
  initCatalog();
  return cachedCatalog!;
}

export function findGeoRegion(query: string): GeoRegionEntry | undefined {
  initCatalog();
  const q = query.trim().toLowerCase();
  if (!q) return undefined;

  // 1. Exact id/name match
  const exact = cachedCatalog!.find(
    (e) => e.id.toLowerCase() === q || e.name.toLowerCase() === q,
  );
  if (exact) return exact;

  // 2. Exact alias match
  const aliasExact = cachedCatalog!.find((e) => e.aliases.includes(q));
  if (aliasExact) return aliasExact;

  // 3. Partial match
  return cachedCatalog!.find(
    (e) =>
      e.name.toLowerCase().includes(q) ||
      e.aliases.some((a) => a.includes(q) || q.includes(a)),
  );
}

export function searchGeoRegions(queries: string[]): Array<{
  query: string;
  found: boolean;
  regionId?: string;
  name?: string;
  centroid?: [number, number];
  recommendedZoomPortrait?: number;
  recommendedZoomLandscape?: number;
}> {
  return queries.map((query) => {
    const match = findGeoRegion(query);
    if (!match) {
      return { query, found: false };
    }
    return {
      query,
      found: true,
      regionId: match.id,
      name: match.name,
      centroid: match.centroid,
      recommendedZoomPortrait: match.recommendedZoomPortrait,
      recommendedZoomLandscape: match.recommendedZoomLandscape,
    };
  });
}

export type GeoFeatureUnion = Feature<Polygon | MultiPolygon | Geometry>;

export const REGION_ISO2_MAP: Record<string, string> = {
  India: 'in',
  Bangladesh: 'bd',
  'East Pakistan': 'pk',
  'West Pakistan': 'pk',
  Pakistan: 'pk',
  Afghanistan: 'af',
  Nepal: 'np',
  Bhutan: 'bt',
  Myanmar: 'mm',
  China: 'cn',
  'Sri Lanka': 'lk',
  'United States of America': 'us',
  'United Kingdom': 'gb',
  Russia: 'ru',
  Iran: 'ir',
  Turkey: 'tr',
  Israel: 'il',
  Palestine: 'ps',
  Ukraine: 'ua',
  Japan: 'jp',
  France: 'fr',
  Germany: 'de',
  'Saudi Arabia': 'sa',
  Egypt: 'eg',
  Tibet: 'bo',
};

export function getRegionFlagCode(regionId: string): string | undefined {
  if (REGION_ISO2_MAP[regionId]) return REGION_ISO2_MAP[regionId];
  const entry = findGeoRegion(regionId);
  if (entry && REGION_ISO2_MAP[entry.id]) {
    return REGION_ISO2_MAP[entry.id];
  }
  return undefined;
}
