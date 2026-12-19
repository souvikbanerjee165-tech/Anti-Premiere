import fs from 'node:fs/promises';
import path from 'node:path';
import { getProjectUploadsDir } from './storage';

export interface WikimediaImageResult {
  url: string;
  title: string;
  attribution: string;
}

export async function fetchWikimediaImages(
  projectId: string,
  query: string,
  limit = 2,
): Promise<WikimediaImageResult[]> {
  const safeLimit = Math.min(3, Math.max(1, limit));
  const apiUrl =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
    `&gsrnamespace=6&gsrsearch=${encodeURIComponent(query)}&gsrlimit=${safeLimit * 3}` +
    `&prop=imageinfo&iiprop=url|mime|extmetadata&iiurlwidth=1280&format=json&origin=*`;

  const resp = await fetch(apiUrl, {
    headers: {
      'User-Agent': 'Anti-premiere-Local-Studio/2.0 (educational documentary renderer)',
    },
  });

  if (!resp.ok) {
    throw new Error(`Wikimedia search failed (${resp.status})`);
  }

  const data = (await resp.json()) as {
    query?: {
      pages?: Record<
        string,
        {
          title?: string;
          imageinfo?: Array<{
            url?: string;
            thumburl?: string;
            mime?: string;
            extmetadata?: {
              LicenseShortName?: { value?: string };
              Artist?: { value?: string };
            };
          }>;
        }
      >;
    };
  };

  const pages = Object.values(data.query?.pages ?? {});
  const uploadsDir = getProjectUploadsDir(projectId);
  await fs.mkdir(uploadsDir, { recursive: true });

  const results: WikimediaImageResult[] = [];

  for (const page of pages) {
    if (results.length >= safeLimit) break;
    const info = page.imageinfo?.[0];
    if (!info) continue;
    const mime = info.mime || '';
    if (mime !== 'image/jpeg' && mime !== 'image/png') continue;

    const downloadUrl = info.thumburl || info.url;
    if (!downloadUrl) continue;

    try {
      const imgResp = await fetch(downloadUrl, {
        headers: { 'User-Agent': 'Anti-premiere-Local-Studio/2.0' },
      });
      if (!imgResp.ok) continue;

      const arrBuf = await imgResp.arrayBuffer();
      if (arrBuf.byteLength < 4000 || arrBuf.byteLength > 15_000_000) continue;

      const ext = mime === 'image/png' ? '.png' : '.jpg';
      const cleanTitle = (page.title || 'wikimedia')
        .replace(/^File:/i, '')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 40);
      const filename = `wiki-${Date.now()}-${cleanTitle}${ext}`;
      await fs.writeFile(path.join(uploadsDir, filename), Buffer.from(arrBuf));

      const license = info.extmetadata?.LicenseShortName?.value || 'Wikimedia Commons';
      results.push({
        url: `/media/${projectId}/uploads/${filename}`,
        title: (page.title || query).replace(/^File:/i, ''),
        attribution: license.replace(/<[^>]+>/g, ''),
      });
    } catch {
      // Skip failed individual download and try next candidate
    }
  }

  return results;
}
