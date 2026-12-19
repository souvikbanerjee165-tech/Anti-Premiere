import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { renderStill, selectComposition } from '@remotion/renderer';
import { VideoBlueprintSchema } from '../shared/schema';
import { getRemotionServeUrl, normalizeBlueprintForRender } from './remotionRunner';
import { APP_ROOT, getProjectDir } from './storage';
import { VAULT_SUBDIRS, syncAndListVault } from './visualVault';
import { fetchWikimediaImages } from './wikimediaClient';

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function buildTransparentSilhouettePng(width = 320, height = 440): Buffer {
  const raw = Buffer.alloc(height * (1 + width * 4), 0);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      const dxHead = x - width / 2;
      const dyHead = y - 105;
      const inHead = dxHead * dxHead + dyHead * dyHead <= 56 * 56;
      const inNeck = Math.abs(x - width / 2) <= 20 && y >= 150 && y <= 190;
      const normTorsoX = (x - width / 2) / 96;
      const normTorsoY = (y - 310) / 140;
      const inTorso = y >= 182 && normTorsoX * normTorsoX + normTorsoY * normTorsoY <= 1.0;

      if (inHead || inNeck || inTorso) {
        // Warm studio bust silhouette with subtle shading so sticker border pops
        raw[px] = inHead ? 245 : 30;
        raw[px + 1] = inHead ? 196 : 64;
        raw[px + 2] = inHead ? 158 : 118;
        raw[px + 3] = 255;
      } else {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

async function run() {
  const serverOrigin = 'http://127.0.0.1:4321';
  const tempCharPath = path.join(VAULT_SUBDIRS.character, '__smoke_char.png');
  const tempWikiProjectId = '__smoke_wiki';
  const tempWikiProjectDir = getProjectDir(tempWikiProjectId);
  const workspaceDir = path.join(APP_ROOT, 'workspace');
  await fs.mkdir(workspaceDir, { recursive: true });
  await fs.mkdir(path.dirname(tempCharPath), { recursive: true });

  await fs.writeFile(tempCharPath, buildTransparentSilhouettePng());

  try {
    const assets = await syncAndListVault();
    const smokeChar = assets.find((a) => a.filename === '__smoke_char.png');
    if (!smokeChar) {
      throw new Error('syncAndListVault did not discover __smoke_char.png');
    }
    console.log(`[SmokeV2] Vault discovered temp char: ${smokeChar.url} (total assets: ${assets.length})`);

    let wikiUrl: string | undefined;
    try {
      const wikiRes = await fetchWikimediaImages(tempWikiProjectId, 'India Gate New Delhi', 1);
      console.log(`[SmokeV2] Wikimedia query returned ${wikiRes.length} results`);
      if (wikiRes.length > 0) {
        wikiUrl = wikiRes[0].url;
        console.log(`[SmokeV2] First Wikimedia local URL: ${wikiUrl}`);
      }
    } catch (err) {
      console.warn(`[SmokeV2] Wikimedia fetch skipped/failed: ${(err as Error).message}`);
    }

    const blueprint = VideoBlueprintSchema.parse({
      meta: {
        title: 'Anti-premiere v2 Smoke Test',
        aspectRatio: '16:9',
        fps: 30,
        durationSec: 8,
        stylePreset: 'kinetic_doc',
        language: 'bn',
        audioVolume: 1,
        bgMusicVolume: 0.14,
        channelWatermark: 'Anti-premiere v2',
      },
      scenes: [
        {
          id: 'scene-collage-1',
          startSec: 0,
          endSec: 4,
          kind: 'collage',
          transition: 'cut',
          sfx: 'whoosh',
          texture: 'parchment',
          mood: 'shocked',
          headline: 'দিল্লির ঐতিহাসিক তথ্য ফাঁস!',
          subheadline: '১৯১১ সালের অজানা দলিল ও প্রামাণ্য চিত্র',
          yearBadge: '1911',
          subtitle: 'ইতিহাসের পাতায় লুকিয়ে থাকা এই সত্য আপনাকে অবাক করবে',
          backgroundColor: '#090d16',
          collage: {
            mood: 'shocked',
            characterUrl: smokeChar.url,
            characterSide: 'left',
            characterStickerBorder: true,
            backgroundPhotoUrl: wikiUrl,
            evidencePhotoUrl: wikiUrl,
            evidenceTitle: 'গোপন দলিল ও প্রমাণ',
            evidencePoints: [
              'প্রথম নথি: রাজধানী স্থানান্তরের মূল পরিকল্পনা',
              'দ্বিতীয় নথি: স্থাপত্য ও কৌশলগত কারণ',
              'তৃতীয় নথি: দক্ষিণ এশিয়ার মানচিত্রে প্রভাব',
            ],
            reactionTag: '⚡ বড় চমক!',
          },
          microBeats: [
            {
              atSec: 0.3,
              durationSec: 2.8,
              kind: 'rough_arrow',
              x: 34,
              y: 56,
              toX: 48,
              toY: 42,
              color: '#ef4444',
              text: 'প্রমাণ দেখুন',
              sfx: 'whoosh',
            },
            {
              atSec: 0.4,
              durationSec: 2.8,
              kind: 'stamp',
              x: 78,
              y: 23,
              color: '#dc2626',
              text: 'CLASSIFIED',
              sfx: 'impact',
            },
            {
              atSec: 0.5,
              durationSec: 2.8,
              kind: 'callout_pill',
              x: 24,
              y: 28,
              color: '#facc15',
              text: 'মূল সূত্র: আর্কাইভ ১৯১১',
              sfx: 'pop',
            },
          ],
        },
        {
          id: 'scene-map-2',
          startSec: 4,
          endSec: 8,
          kind: 'map',
          transition: 'slide',
          sfx: 'chime',
          texture: 'blueprint',
          mood: 'serious',
          headline: 'মানচিত্র ও কৌশলগত অবস্থান',
          subheadline: 'দক্ষিণ এশিয়ার পরিবর্তনশীল ভূরাজনীতি',
          yearBadge: '2026',
          subtitle: 'দক্ষিণ এশিয়ার মানচিত্রে প্রতিটি পরিবর্তন খুব দ্রুত ঘটেছে',
          backgroundColor: '#06111e',
          cameraFrom: { lon: 82, lat: 23, zoom: 3.5 },
          cameraTo: { lon: 84, lat: 24, zoom: 4.1 },
          highlights: [
            { regionId: 'India', color: '#38bdf8', label: 'India' },
            { regionId: 'Bangladesh', color: '#facc15', label: 'Bangladesh' },
          ],
          badges: [
            { lonLat: [77.2, 28.6], icon: 'star', label: 'New Delhi', accentColor: '#facc15' },
            { lonLat: [90.4, 23.8], icon: 'flag', label: 'Dhaka', accentColor: '#38bdf8' },
          ],
          microBeats: [
            {
              atSec: 0.3,
              durationSec: 3.0,
              kind: 'rough_circle',
              x: 52,
              y: 44,
              width: 18,
              height: 22,
              color: '#facc15',
              text: 'কেন্দ্রবিন্দু',
              sfx: 'pop',
            },
            {
              atSec: 0.4,
              durationSec: 3.0,
              kind: 'rough_underline',
              x: 20,
              y: 34,
              width: 24,
              height: 6,
              color: '#38bdf8',
              text: 'গুরুত্বপূর্ণ অঞ্চল',
              sfx: 'highlighter',
            },
            {
              atSec: 0.5,
              durationSec: 3.0,
              kind: 'rough_box',
              x: 76,
              y: 54,
              width: 22,
              height: 24,
              color: '#10b981',
              text: 'বিস্তারিত তথ্য',
              sfx: 'none',
            },
            {
              atSec: 0.8,
              durationSec: 1.5,
              kind: 'punch_zoom',
              x: 50,
              y: 50,
              color: '#facc15',
              sfx: 'impact',
            },
          ],
        },
      ],
    });

    const serveUrl = await getRemotionServeUrl();
    const renderBlueprint = normalizeBlueprintForRender(blueprint, serverOrigin);
    const inputProps = { blueprint: renderBlueprint, assetBaseUrl: serverOrigin };
    const composition = await selectComposition({
      serveUrl,
      id: 'AntiPremiereVideo',
      inputProps,
    });

    const outCollage = path.join(workspaceDir, 'smoke-v2-collage.png');
    const outAnnotations = path.join(workspaceDir, 'smoke-v2-annotations.png');

    await renderStill({
      composition,
      serveUrl,
      output: outCollage,
      frame: 42,
      inputProps,
      imageFormat: 'png',
    });
    console.log(`[SmokeV2] Rendered ${outCollage}`);

    await renderStill({
      composition,
      serveUrl,
      output: outAnnotations,
      frame: 162,
      inputProps,
      imageFormat: 'png',
    });
    console.log(`[SmokeV2] Rendered ${outAnnotations}`);
  } finally {
    await fs.unlink(tempCharPath).catch(() => {});
    await fs.rm(tempWikiProjectDir, { recursive: true, force: true }).catch(() => {});
    await syncAndListVault();
    console.log('[SmokeV2] Cleaned up temporary fixture & resynced vault.');
  }
}

run().catch((err) => {
  console.error('[SmokeV2] Fatal error:', err);
  process.exit(1);
});
