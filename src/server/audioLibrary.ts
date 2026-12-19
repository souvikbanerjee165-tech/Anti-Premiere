import fs from 'node:fs/promises';
import path from 'node:path';
import { WORKSPACE_ROOT } from './storage';

export const LIBRARY_ROOT = path.join(WORKSPACE_ROOT, 'library');
export const SFX_DIR = path.join(LIBRARY_ROOT, 'sfx');
export const MUSIC_DIR = path.join(LIBRARY_ROOT, 'music');
export const ASSETS_PACK_ROOT = 'H:\\Anti-Premiere-Assets';

const SAMPLE_RATE = 44100;

function writeMonoWav(samples: Float32Array): Buffer {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  return buf;
}

function generateWhoosh(): Float32Array {
  const dur = 0.36;
  const len = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(len);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const env = Math.sin(Math.PI * t) ** 1.4;
    const noise = Math.random() * 2 - 1;
    // Sweep low-pass cutoff up then down
    const alpha = 0.04 + 0.35 * Math.sin(Math.PI * t);
    lp = lp + alpha * (noise - lp);
    out[i] = lp * env * 0.65;
  }
  return out;
}

function generatePop(): Float32Array {
  const dur = 0.12;
  const len = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const norm = i / len;
    const freq = 520 - 340 * norm;
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const env = Math.sin(Math.PI * Math.min(1, norm / 0.15)) * Math.exp(-t * 28);
    out[i] = Math.sin(phase) * env * 0.7;
  }
  return out;
}

function generateImpact(): Float32Array {
  const dur = 0.65;
  const len = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const freq = 95 * Math.exp(-t * 3.5) + 38;
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const attack = Math.min(1, i / (SAMPLE_RATE * 0.012));
    const decay = Math.exp(-t * 5.2);
    const click = (Math.random() * 2 - 1) * Math.exp(-t * 45) * 0.25;
    out[i] = (Math.sin(phase) * 0.8 + click) * attack * decay;
  }
  return out;
}

function generateHighlighter(): Float32Array {
  const dur = 0.45;
  const len = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(len);
  let prev = 0;
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const env = Math.sin(Math.PI * t) ** 0.8;
    const raw = Math.random() * 2 - 1;
    // Soft band-shaped brush texture
    const hp = raw - prev * 0.85;
    prev = raw;
    lp = lp + 0.18 * (hp - lp);
    out[i] = lp * env * 0.45;
  }
  return out;
}

function generateChime(): Float32Array {
  const dur = 0.55;
  const len = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(len);
  const f1 = 587.33; // D5
  const f2 = 880.0; // A5
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const attack = Math.min(1, i / (SAMPLE_RATE * 0.008));
    const decay = Math.exp(-t * 5.8);
    const sig =
      0.55 * Math.sin(2 * Math.PI * f1 * t) +
      0.3 * Math.sin(2 * Math.PI * f2 * t) +
      0.15 * Math.sin(2 * Math.PI * (f1 * 2) * t);
    out[i] = sig * attack * decay * 0.55;
  }
  return out;
}

const STARTER_SFX: Record<string, () => Float32Array> = {
  'whoosh.wav': generateWhoosh,
  'pop.wav': generatePop,
  'impact.wav': generateImpact,
  'highlighter.wav': generateHighlighter,
  'chime.wav': generateChime,
};

export const SFX_CATEGORIES = [
  'hits',
  'risers',
  'paper',
  'ui_clicks',
  'transitions',
  'ambience',
] as const;
export type SfxCategory = (typeof SFX_CATEGORIES)[number];

const KIND_TO_CATEGORY: Record<string, SfxCategory[]> = {
  impact: ['hits'],
  whoosh: ['transitions', 'risers'],
  highlighter: ['paper'],
  pop: ['ui_clicks'],
  chime: ['ui_clicks', 'risers'],
};

const AUDIO_EXT_RE = /\.(wav|mp3|m4a|ogg)$/i;

export async function resolveCustomPackSfxPath(sfxId: string): Promise<string | null> {
  const cleanId = path.parse(sfxId).name.toLowerCase();
  const baseDir = path.join(ASSETS_PACK_ROOT, 'audio', 'sfx');

  // 1. Exact filename match in root or any category folder
  for (const dir of [baseDir, ...SFX_CATEGORIES.map((c) => path.join(baseDir, c))]) {
    const files = (await safeReadDir(dir)).filter((f) => AUDIO_EXT_RE.test(f));
    const exact = files.find((f) => path.parse(f).name.toLowerCase() === cleanId);
    if (exact) return path.join(dir, exact);
  }

  // 2. Category override match (drop any real file into hits/, paper/, transitions/, ui_clicks/, risers/)
  const mappedCats = KIND_TO_CATEGORY[cleanId] ?? [];
  for (const cat of mappedCats) {
    const dir = path.join(baseDir, cat);
    const files = (await safeReadDir(dir))
      .filter((f) => AUDIO_EXT_RE.test(f))
      .sort((a, b) => a.localeCompare(b));
    if (files.length > 0) {
      return path.join(dir, files[0]);
    }
  }

  return null;
}

export async function ensureStarterAudioLibrary(): Promise<void> {
  await fs.mkdir(SFX_DIR, { recursive: true });
  await fs.mkdir(MUSIC_DIR, { recursive: true });

  // Create categorized real SFX pack drop folders in H:\Anti-Premiere-Assets\audio\sfx\
  const packSfxRoot = path.join(ASSETS_PACK_ROOT, 'audio', 'sfx');
  await fs.mkdir(packSfxRoot, { recursive: true }).catch(() => {});
  for (const cat of SFX_CATEGORIES) {
    await fs.mkdir(path.join(packSfxRoot, cat), { recursive: true }).catch(() => {});
  }

  const sfxReadmePath = path.join(packSfxRoot, 'README.md');
  const sfxReadme = `# Curated Real SFX Library (Phase D)

Drop real royalty-free \`.wav\` / \`.mp3\` / \`.m4a\` / \`.ogg\` sound effects into the category folders below.
**Anti-premiere automatically prefers your real files here over the starter synthetic WAVs** — zero code changes required!

| Folder | Replaces / Maps To | Recommended Real Sounds |
|---|---|---|
| \`hits/\` | \`impact\` | Subtle sub-bass drops, soft cinematic thuds |
| \`transitions/\` | \`whoosh\` | Muted air whooshes, film wipes, camera swishes |
| \`paper/\` | \`highlighter\` | Real marker strokes, paper slides, archive folder turns |
| \`ui_clicks/\` | \`pop\`, \`chime\` | Crisp mechanical clicks, soft wooden pops, camera shutters |
| \`risers/\` | \`whoosh\` fallback | Subtle tension swells, documentary build-ups |
| \`ambience/\` | Background beds | Subtle room tone, vinyl crackle, newsroom hum |
`;
  await fs.writeFile(sfxReadmePath, sfxReadme, 'utf8').catch(() => {});

  for (const [filename, gen] of Object.entries(STARTER_SFX)) {
    const target = path.join(SFX_DIR, filename);
    try {
      await fs.access(target);
    } catch {
      const wav = writeMonoWav(gen());
      await fs.writeFile(target, wav);
    }
  }
}

async function safeReadDir(dir: string): Promise<string[]> {
  try {
    return await fs.readdir(dir);
  } catch {
    return [];
  }
}

export async function listAudioLibrary(): Promise<{
  sfx: Array<{ id: string; name: string; url: string; category?: string; isCustomPack?: boolean }>;
  music: Array<{ name: string; url: string }>;
  categories: string[];
}> {
  await ensureStarterAudioLibrary();
  const sfxMap = new Map<
    string,
    { id: string; name: string; url: string; category?: string; isCustomPack?: boolean }
  >();
  const musicMap = new Map<string, { name: string; url: string }>();

  // 1. Real categorized SFX packs in H:\Anti-Premiere-Assets\audio\sfx\<category>\
  const packSfxRoot = path.join(ASSETS_PACK_ROOT, 'audio', 'sfx');
  for (const cat of SFX_CATEGORIES) {
    const catFiles = (await safeReadDir(path.join(packSfxRoot, cat))).filter((f) =>
      AUDIO_EXT_RE.test(f),
    );
    for (const f of catFiles) {
      sfxMap.set(`${cat}/${f}`, {
        id: path.parse(f).name,
        name: `[${cat}] ${f}`,
        category: cat,
        isCustomPack: true,
        url: `/assets-pack/audio/sfx/${cat}/${encodeURIComponent(f)}`,
      });
    }
  }

  // 2. Root custom SFX files in H:\Anti-Premiere-Assets\audio\sfx\
  const packSfx = (await safeReadDir(packSfxRoot)).filter((f) => AUDIO_EXT_RE.test(f));
  for (const f of packSfx) {
    sfxMap.set(f, {
      id: path.parse(f).name,
      name: f,
      category: 'custom',
      isCustomPack: true,
      url: `/assets-pack/audio/sfx/${encodeURIComponent(f)}`,
    });
  }

  // 3. Starter fallback WAVs in workspace/library/sfx
  const localSfx = (await safeReadDir(SFX_DIR)).filter((f) => AUDIO_EXT_RE.test(f));
  for (const f of localSfx) {
    if (!sfxMap.has(f)) {
      sfxMap.set(f, {
        id: path.parse(f).name,
        name: f,
        category: 'starter',
        isCustomPack: false,
        url: `/library/sfx/${encodeURIComponent(f)}`,
      });
    }
  }

  const localMusic = (await safeReadDir(MUSIC_DIR)).filter((f) => AUDIO_EXT_RE.test(f));
  for (const f of localMusic) {
    musicMap.set(f, {
      name: f,
      url: `/library/music/${encodeURIComponent(f)}`,
    });
  }

  const packMusic = (await safeReadDir(path.join(ASSETS_PACK_ROOT, 'audio', 'music'))).filter(
    (f) => AUDIO_EXT_RE.test(f),
  );
  for (const f of packMusic) {
    if (!musicMap.has(f)) {
      musicMap.set(f, {
        name: f,
        url: `/assets-pack/audio/music/${encodeURIComponent(f)}`,
      });
    }
  }

  return {
    sfx: Array.from(sfxMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
    music: Array.from(musicMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
    categories: [...SFX_CATEGORIES],
  };
}

export async function getAssetsPackInventory(): Promise<{
  rootPath: string;
  exists: boolean;
  skills: string[];
  motionPacks: string[];
  maps: {
    indiaFilesCount: number;
    bangladeshAvailable: boolean;
  };
  flagsCount: number;
  audio: { sfxCount: number; musicCount: number };
}> {
  let exists = false;
  try {
    await fs.access(ASSETS_PACK_ROOT);
    exists = true;
  } catch {
    exists = false;
  }

  const skills = await safeReadDir(path.join(ASSETS_PACK_ROOT, 'skills', 'remotion-skills', 'skills'));
  const motionPacks = await safeReadDir(path.join(ASSETS_PACK_ROOT, 'motion-packs'));
  const indiaGeo = await safeReadDir(path.join(ASSETS_PACK_ROOT, 'maps', 'india-maps-data', 'geojson'));
  const bdFiles = await safeReadDir(path.join(ASSETS_PACK_ROOT, 'maps', 'bangladesh-geojson'));
  const flagFiles = (await safeReadDir(path.join(ASSETS_PACK_ROOT, 'flags', 'circle-flags', 'flags'))).filter(
    (f) => f.endsWith('.svg'),
  );
  const audio = await listAudioLibrary();

  return {
    rootPath: ASSETS_PACK_ROOT,
    exists,
    skills: skills.sort(),
    motionPacks: motionPacks.sort(),
    maps: {
      indiaFilesCount: indiaGeo.length,
      bangladeshAvailable: bdFiles.length > 0,
    },
    flagsCount: flagFiles.length,
    audio: {
      sfxCount: audio.sfx.length,
      musicCount: audio.music.length,
    },
  };
}
