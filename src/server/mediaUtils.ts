import fs from 'node:fs/promises';
import path from 'node:path';
import { parseFile } from 'music-metadata';

const VIDEO_EXTS = new Set(['.mp4', '.mov', '.mkv', '.webm', '.m4v', '.avi']);
const AUDIO_EXTS = new Set(['.mp3', '.wav', '.m4a', '.ogg', '.aac', '.flac', '.webm']);

export interface ScannedVideoItem {
  name: string;
  path: string;
  sizeBytes: number;
  sizeMb: string;
  modifiedAt: string;
}

export async function getAudioDurationSec(filePath: string): Promise<number> {
  const metadata = await parseFile(filePath);
  const sec = metadata.format.duration;
  if (!sec || !Number.isFinite(sec) || sec <= 0) {
    throw new Error('Could not determine audio duration from file metadata');
  }
  return Number(sec.toFixed(2));
}

export async function scanReferenceFolder(folderPath: string): Promise<ScannedVideoItem[]> {
  const resolved = path.resolve(folderPath.trim());
  const stat = await fs.stat(resolved);
  if (!stat.isDirectory()) {
    throw new Error(`Not a directory: ${resolved}`);
  }

  const entries = await fs.readdir(resolved, { withFileTypes: true });
  const results: ScannedVideoItem[] = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!VIDEO_EXTS.has(ext)) continue;

    const fullPath = path.join(resolved, entry.name);
    const fstat = await fs.stat(fullPath);
    results.push({
      name: entry.name,
      path: fullPath,
      sizeBytes: fstat.size,
      sizeMb: (fstat.size / (1024 * 1024)).toFixed(1),
      modifiedAt: fstat.mtime.toISOString(),
    });
  }

  return results.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
}

export function isVideoFile(filePath: string): boolean {
  return VIDEO_EXTS.has(path.extname(filePath).toLowerCase());
}

export function isAudioFile(filePath: string): boolean {
  return AUDIO_EXTS.has(path.extname(filePath).toLowerCase());
}

export function isPdfFile(filePath: string): boolean {
  return path.extname(filePath).toLowerCase() === '.pdf';
}

export function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.mp4':
    case '.m4v':
      return 'video/mp4';
    case '.mov':
      return 'video/quicktime';
    case '.mkv':
      return 'video/x-matroska';
    case '.webm':
      return 'video/webm';
    case '.avi':
      return 'video/x-msvideo';
    case '.mp3':
      return 'audio/mpeg';
    case '.wav':
      return 'audio/wav';
    case '.m4a':
      return 'audio/mp4';
    case '.ogg':
      return 'audio/ogg';
    case '.aac':
      return 'audio/aac';
    case '.flac':
      return 'audio/flac';
    case '.pdf':
      return 'application/pdf';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    default:
      return 'application/octet-stream';
  }
}

export function normalizeYoutubeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    let videoId: string | null = null;

    if (host === 'youtu.be') {
      videoId = parsed.pathname.replace(/^\/+/, '').split('/')[0] || null;
    } else if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v');
      } else if (parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.slice('/shorts/'.length).split('/')[0] || null;
      } else if (parsed.pathname.startsWith('/embed/')) {
        videoId = parsed.pathname.slice('/embed/'.length).split('/')[0] || null;
      }
    }

    if (videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return `https://www.youtube.com/watch?v=${videoId}`;
    }
    return null;
  } catch {
    return null;
  }
}
