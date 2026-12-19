import { removeBackground } from '@imgly/background-removal-node';
import { GoogleGenAI } from '@google/genai';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { CastingSuggestion, VaultAsset } from '../shared/schema';
import { ASSETS_PACK_ROOT } from './audioLibrary';
import { extractJsonFromText, generateContentWithFailover } from './geminiClient';
import { getMimeType } from './mediaUtils';

export const VAULT_CATALOG_PATH = path.join(ASSETS_PACK_ROOT, 'catalog.json');
export const VAULT_SUBDIRS: Record<VaultAsset['kind'], string> = {
  character: path.join(ASSETS_PACK_ROOT, 'characters'),
  photo: path.join(ASSETS_PACK_ROOT, 'photos'),
  texture: path.join(ASSETS_PACK_ROOT, 'textures'),
};

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

function inferTagsFromFilename(filename: string): Partial<VaultAsset> {
  const lower = filename.toLowerCase();
  const gender: VaultAsset['gender'] = /\b(female|woman|girl|lady|she|her)\b/.test(lower)
    ? 'female'
    : /\b(male|man|boy|guy|he|him|host)\b/.test(lower)
      ? 'male'
      : 'unknown';

  const ageGroup: VaultAsset['ageGroup'] = /\b(child|kid)\b/.test(lower)
    ? 'child'
    : /\b(old|elder|elderly|senior|aged|grandpa|grandma)\b/.test(lower)
      ? 'elderly'
      : /\b(middle|mid|40s|50s)\b/.test(lower)
        ? 'middle_aged'
        : /\b(young|20s|30s|youth)\b/.test(lower)
          ? 'young'
          : 'unknown';

  const angle: VaultAsset['angle'] = /\b(left|left_3q)\b/.test(lower)
    ? 'left_3q'
    : /\b(right|right_3q)\b/.test(lower)
      ? 'right_3q'
      : /\b(side|profile)\b/.test(lower)
        ? 'side'
        : /\b(close|closeup|face)\b/.test(lower)
          ? 'closeup'
          : /\b(full|body)\b/.test(lower)
            ? 'full_body'
            : /\b(front)\b/.test(lower)
              ? 'front'
              : 'unknown';

  const stem = path
    .parse(filename)
    .name.replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const tokens = stem
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 1);

  return {
    label: stem || filename,
    gender,
    ageGroup,
    angle,
    role: tokens.find((t) => !['male', 'female', 'young', 'old', 'left', 'right', 'front'].includes(t)) || '',
    tags: Array.from(new Set(tokens)),
  };
}

function makeAssetId(relPath: string): string {
  return crypto.createHash('sha1').update(relPath).digest('hex').slice(0, 12);
}

async function ensureVaultFolders(): Promise<void> {
  await fs.mkdir(ASSETS_PACK_ROOT, { recursive: true });
  for (const dir of Object.values(VAULT_SUBDIRS)) {
    await fs.mkdir(dir, { recursive: true });
  }
}

async function readCatalogFile(): Promise<VaultAsset[]> {
  try {
    const raw = await fs.readFile(VAULT_CATALOG_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as VaultAsset[]) : [];
  } catch {
    return [];
  }
}

async function writeCatalogFile(assets: VaultAsset[]): Promise<void> {
  await ensureVaultFolders();
  await fs.writeFile(VAULT_CATALOG_PATH, JSON.stringify(assets, null, 2), 'utf-8');
}

export async function syncAndListVault(): Promise<VaultAsset[]> {
  await ensureVaultFolders();
  const existing = await readCatalogFile();
  const byRelPath = new Map(existing.map((a) => [a.relPath, a]));
  const synced: VaultAsset[] = [];

  for (const [kind, dir] of Object.entries(VAULT_SUBDIRS) as Array<[VaultAsset['kind'], string]>) {
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
    const allFiles = new Set(entries.filter((e) => e.isFile()).map((e) => e.name));

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!IMAGE_EXTS.has(ext)) continue;
      // Generated cutouts belong to their parent asset rather than duplicating cards
      if (entry.name.endsWith('-cutout.png')) continue;

      const folderName = kind === 'character' ? 'characters' : kind === 'photo' ? 'photos' : 'textures';
      const relPath = `${folderName}/${entry.name}`;
      const url = `/assets-pack/${folderName}/${encodeURIComponent(entry.name)}`;

      const stem = path.parse(entry.name).name;
      const cutoutName = `${stem}-cutout.png`;
      const hasCutout = allFiles.has(cutoutName);
      const cutoutUrl = hasCutout
        ? `/assets-pack/${folderName}/${encodeURIComponent(cutoutName)}`
        : undefined;

      const prev = byRelPath.get(relPath);
      if (prev) {
        synced.push({
          ...prev,
          url,
          cutoutUrl: cutoutUrl ?? prev.cutoutUrl,
        });
      } else {
        const inferred = inferTagsFromFilename(entry.name);
        const stat = await fs.stat(path.join(dir, entry.name));
        synced.push({
          id: makeAssetId(relPath),
          kind,
          filename: entry.name,
          relPath,
          url,
          cutoutUrl,
          label: inferred.label || entry.name,
          gender: inferred.gender || 'unknown',
          ageGroup: inferred.ageGroup || 'unknown',
          angle: inferred.angle || 'unknown',
          role: inferred.role || '',
          tags: inferred.tags || [],
          createdAt: stat.birthtime.toISOString(),
        });
      }
    }
  }

  synced.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  await writeCatalogFile(synced);
  return synced;
}

export async function updateVaultAsset(
  id: string,
  patch: Partial<Pick<VaultAsset, 'label' | 'gender' | 'ageGroup' | 'angle' | 'role' | 'tags'>>,
): Promise<VaultAsset> {
  const assets = await syncAndListVault();
  const idx = assets.findIndex((a) => a.id === id);
  if (idx === -1) throw new Error(`Vault asset "${id}" not found`);

  const updated: VaultAsset = {
    ...assets[idx],
    ...patch,
    tags: Array.isArray(patch.tags) ? patch.tags : assets[idx].tags,
  };
  assets[idx] = updated;
  await writeCatalogFile(assets);
  return updated;
}

export async function deleteVaultAsset(id: string): Promise<void> {
  const assets = await syncAndListVault();
  const target = assets.find((a) => a.id === id);
  if (!target) return;

  const fullPath = path.join(ASSETS_PACK_ROOT, target.relPath);
  await fs.rm(fullPath, { force: true });

  const stem = path.parse(target.filename).name;
  const folder = path.dirname(fullPath);
  await fs.rm(path.join(folder, `${stem}-cutout.png`), { force: true });

  await writeCatalogFile(assets.filter((a) => a.id !== id));
}

export async function createLocalCutout(id: string): Promise<VaultAsset> {
  const assets = await syncAndListVault();
  const idx = assets.findIndex((a) => a.id === id);
  if (idx === -1) throw new Error(`Vault asset "${id}" not found`);

  const asset = assets[idx];
  const fullPath = path.join(ASSETS_PACK_ROOT, asset.relPath);
  const bytes = await fs.readFile(fullPath);
  const blobInput = new Blob([bytes], { type: getMimeType(fullPath) });

  const resultBlob = await removeBackground(blobInput, {
    output: { format: 'image/png' },
  });
  const arrayBuf = await resultBlob.arrayBuffer();

  const stem = path.parse(asset.filename).name;
  const cutoutFilename = `${stem}-cutout.png`;
  const folder = path.dirname(fullPath);
  await fs.writeFile(path.join(folder, cutoutFilename), Buffer.from(arrayBuf));

  const folderName = path.basename(folder);
  const cutoutUrl = `/assets-pack/${folderName}/${encodeURIComponent(cutoutFilename)}?t=${Date.now()}`;
  const updated: VaultAsset = {
    ...asset,
    cutoutUrl,
  };
  assets[idx] = updated;
  await writeCatalogFile(assets);
  return updated;
}

export async function autoTagVaultAssetWithGemini(
  id: string,
  apiKey: string,
  model: string,
): Promise<VaultAsset> {
  const assets = await syncAndListVault();
  const asset = assets.find((a) => a.id === id);
  if (!asset) throw new Error(`Vault asset "${id}" not found`);

  const fullPath = path.join(ASSETS_PACK_ROOT, asset.relPath);
  const bytes = await fs.readFile(fullPath);
  const mimeType = getMimeType(fullPath);
  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });

  const { response } = await generateContentWithFailover(ai, model, {
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              data: bytes.toString('base64'),
              mimeType,
            },
          },
          {
            text: `Analyze this ${asset.kind} asset so an automated video editor can cast/use it accurately.
Return ONLY JSON:
{
  "label": "Short descriptive title (3-5 words)",
  "gender": "male" | "female" | "neutral" | "unknown",
  "ageGroup": "child" | "young" | "middle_aged" | "elderly" | "unknown",
  "angle": "front" | "left_3q" | "right_3q" | "side" | "closeup" | "full_body" | "unknown",
  "role": "1-2 word role e.g. bengali_host, politician, soldier, farmer, student, photo_broll",
  "tags": ["keyword1", "keyword2", "keyword3", "keyword4"]
}`,
          },
        ],
      },
    ],
    config: { responseMimeType: 'application/json', temperature: 0.2 },
  });

  if (!response.text) throw new Error('Gemini returned empty auto-tag response');
  const parsed = extractJsonFromText(response.text) as Record<string, unknown>;

  return updateVaultAsset(id, {
    label: typeof parsed.label === 'string' && parsed.label ? parsed.label : asset.label,
    gender: ['male', 'female', 'neutral', 'unknown'].includes(String(parsed.gender))
      ? (parsed.gender as VaultAsset['gender'])
      : asset.gender,
    ageGroup: ['child', 'young', 'middle_aged', 'elderly', 'unknown'].includes(String(parsed.ageGroup))
      ? (parsed.ageGroup as VaultAsset['ageGroup'])
      : asset.ageGroup,
    angle: ['front', 'left_3q', 'right_3q', 'side', 'closeup', 'full_body', 'unknown'].includes(
      String(parsed.angle),
    )
      ? (parsed.angle as VaultAsset['angle'])
      : asset.angle,
    role: typeof parsed.role === 'string' ? parsed.role : asset.role,
    tags: Array.isArray(parsed.tags) ? parsed.tags.map(String) : asset.tags,
  });
}

export async function findMatchingCharacters(filter: {
  gender?: string;
  ageGroup?: string;
  angle?: string;
  role?: string;
  query?: string;
}): Promise<Array<VaultAsset & { preferredUrl: string; score: number }>> {
  const all = await syncAndListVault();
  const chars = all.filter((a) => a.kind === 'character');
  const q = (filter.query || '').trim().toLowerCase();
  const roleQ = (filter.role || '').trim().toLowerCase();

  const scored = chars.map((c) => {
    let score = c.cutoutUrl ? 2 : 0; // slightly prefer transparent cutouts
    if (filter.gender && filter.gender !== 'unknown' && c.gender === filter.gender) score += 5;
    if (filter.ageGroup && filter.ageGroup !== 'unknown' && c.ageGroup === filter.ageGroup) score += 4;
    if (filter.angle && filter.angle !== 'unknown' && c.angle === filter.angle) score += 3;
    if (roleQ && (c.role.toLowerCase().includes(roleQ) || c.label.toLowerCase().includes(roleQ))) {
      score += 4;
    }
    if (
      q &&
      (c.label.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q)))
    ) {
      score += 4;
    }
    return {
      ...c,
      preferredUrl: c.cutoutUrl || c.url,
      score,
    };
  });

  return scored.sort((a, b) => b.score - a.score);
}

export async function listLocalPhotos(query?: string): Promise<VaultAsset[]> {
  const all = await syncAndListVault();
  const photos = all.filter((a) => a.kind === 'photo' || a.kind === 'texture');
  if (!query?.trim()) return photos;
  const q = query.trim().toLowerCase();
  const matches = photos.filter(
    (p) =>
      p.label.toLowerCase().includes(q) ||
      p.filename.toLowerCase().includes(q) ||
      p.tags.some((t) => t.toLowerCase().includes(q)),
  );
  return matches.length > 0 ? matches : photos;
}

export async function buildVaultSummaryForPrompt(): Promise<string> {
  const all = await syncAndListVault();
  const chars = all.filter((a) => a.kind === 'character');
  const photos = all.filter((a) => a.kind === 'photo');

  if (chars.length === 0 && photos.length === 0) {
    return 'Local Character & Photo Vault is currently empty.';
  }

  const charLines = chars
    .slice(0, 15)
    .map(
      (c) =>
        `- id:${c.id} | "${c.label}" | gender:${c.gender} | age:${c.ageGroup} | angle:${c.angle} | role:${c.role || 'general'} | cutout:${Boolean(c.cutoutUrl)}`,
    );
  const photoLines = photos.slice(0, 12).map((p) => `- "${p.label}" (${p.url})`);

  return [
    chars.length > 0 ? `Available Characters in Vault (${chars.length}):\n${charLines.join('\n')}` : '',
    photos.length > 0 ? `Available Local Photos (${photos.length}):\n${photoLines.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export async function matchCastingSuggestions(
  suggestions: CastingSuggestion[],
): Promise<CastingSuggestion[]> {
  if (!suggestions.length) return [];
  const all = await syncAndListVault();
  const chars = all.filter((a) => a.kind === 'character');

  return suggestions.map((s) => {
    const matched = chars
      .filter((c) => {
        const genderMatch =
          s.gender === 'neutral' || s.gender === 'unknown' || c.gender === s.gender;
        const ageMatch = s.ageGroup === 'unknown' || c.ageGroup === s.ageGroup || c.ageGroup === 'unknown';
        const roleLower = s.roleTitle.toLowerCase();
        const roleHint =
          !c.role ||
          roleLower.includes(c.role.toLowerCase()) ||
          c.tags.some((t) => roleLower.includes(t.toLowerCase()));
        return genderMatch && ageMatch && roleHint;
      })
      .map((c) => c.id);

    return {
      ...s,
      matchedVaultIds: matched,
    };
  });
}
