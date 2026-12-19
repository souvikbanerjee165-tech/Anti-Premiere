import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import type { VideoBlueprint } from '../shared/schema';
import { APP_ROOT, getProjectDir, getProjectPreviewsDir } from './storage';

const execFileAsync = promisify(execFile);

const GPU_CHROMIUM_OPTIONS = { gl: 'angle' as const };
let bundlePromise: Promise<string> | null = null;

export async function getRemotionServeUrl(): Promise<string> {
  if (!bundlePromise) {
    const entryPoint = path.join(APP_ROOT, 'src', 'remotion', 'index.ts');
    bundlePromise = bundle({
      entryPoint,
      onProgress: (pct) => {
        if (pct === 100) {
          console.log('[Remotion] Bundle ready.');
        }
      },
    }).catch((err) => {
      bundlePromise = null;
      throw err;
    });
  }
  return bundlePromise;
}

export function normalizeBlueprintForRender(
  blueprint: VideoBlueprint,
  serverOrigin: string,
): VideoBlueprint {
  const resolveUrl = (u?: string) => (u && u.startsWith('/') ? `${serverOrigin}${u}` : u);

  return {
    ...blueprint,
    meta: {
      ...blueprint.meta,
      audioUrl: resolveUrl(blueprint.meta.audioUrl),
      bgMusicUrl: resolveUrl(blueprint.meta.bgMusicUrl),
    },
    scenes: blueprint.scenes.map((s) => ({
      ...s,
      imageUrl: resolveUrl(s.imageUrl),
      collage: s.collage
        ? {
            ...s.collage,
            characterUrl: resolveUrl(s.collage.characterUrl),
            altCharacterUrl: resolveUrl(s.collage.altCharacterUrl),
            backgroundPhotoUrl: resolveUrl(s.collage.backgroundPhotoUrl),
            evidencePhotoUrl: resolveUrl(s.collage.evidencePhotoUrl),
          }
        : undefined,
      paintPanel: s.paintPanel
        ? {
            ...s.paintPanel,
            props: (s.paintPanel.props ?? []).map((p) => ({
              ...p,
              imageUrl: resolveUrl(p.imageUrl),
            })),
          }
        : undefined,
    })),
  };
}

export async function renderPreviewStills(
  projectId: string,
  blueprint: VideoBlueprint,
  timestampsSec: number[],
  serverOrigin = 'http://127.0.0.1:4321',
): Promise<{ previewUrls: string[]; previewPaths: string[] }> {
  const serveUrl = await getRemotionServeUrl();
  const renderBlueprint = normalizeBlueprintForRender(blueprint, serverOrigin);
  const inputProps = { blueprint: renderBlueprint, assetBaseUrl: serverOrigin };

  const composition = await selectComposition({
    serveUrl,
    id: 'AntiPremiereVideo',
    inputProps,
  });

  const previewsDir = getProjectPreviewsDir(projectId);
  await fs.mkdir(previewsDir, { recursive: true });

  const safeTimestamps =
    timestampsSec.length > 0
      ? timestampsSec.slice(0, 4)
      : [
          0.8,
          Math.max(1, blueprint.meta.durationSec * 0.45),
          Math.max(1.5, blueprint.meta.durationSec * 0.85),
        ];

  const previewUrls: string[] = [];
  const previewPaths: string[] = [];
  const stamp = Date.now();

  for (let i = 0; i < safeTimestamps.length; i++) {
    const frame = Math.min(
      Math.max(0, composition.durationInFrames - 1),
      Math.max(0, Math.round(safeTimestamps[i] * composition.fps)),
    );
    const filename = `still-${i + 1}-${stamp}.png`;
    const outPath = path.join(previewsDir, filename);

    try {
      await renderStill({
        composition,
        serveUrl,
        output: outPath,
        frame,
        inputProps,
        imageFormat: 'png',
        chromiumOptions: GPU_CHROMIUM_OPTIONS,
      });
    } catch (gpuErr) {
      console.warn(
        `[Remotion] Still GPU (ANGLE) render failed, retrying software GL: ${(gpuErr as Error).message}`,
      );
      await renderStill({
        composition,
        serveUrl,
        output: outPath,
        frame,
        inputProps,
        imageFormat: 'png',
      });
    }

    previewPaths.push(outPath);
    previewUrls.push(`/media/${projectId}/previews/${filename}`);
  }

  return { previewUrls, previewPaths };
}

async function runRenderPass(opts: {
  composition: Awaited<ReturnType<typeof selectComposition>>;
  serveUrl: string;
  outPath: string;
  inputProps: { blueprint: VideoBlueprint; assetBaseUrl: string };
  frameRange?: [number, number];
  concurrency: number;
  useGpu: boolean;
  onProgress?: (pct: number, stage: string) => void;
}) {
  const tag = opts.useGpu ? 'GPU' : 'CPU';
  await renderMedia({
    composition: opts.composition,
    serveUrl: opts.serveUrl,
    codec: 'h264',
    pixelFormat: 'yuv420p',
    ...(opts.useGpu
      ? {
          hardwareAcceleration: 'if-possible' as const,
          videoBitrate: '8M',
          chromiumOptions: GPU_CHROMIUM_OPTIONS,
        }
      : {
          hardwareAcceleration: 'disable' as const,
          crf: 18,
        }),
    outputLocation: opts.outPath,
    inputProps: opts.inputProps,
    frameRange: opts.frameRange,
    concurrency: opts.concurrency,
    onProgress: ({ progress, renderedFrames, encodedFrames }) => {
      const pct = Math.min(99, Math.max(3, Math.round(progress * 100)));
      const stage =
        encodedFrames > 0
          ? `Encoding (${tag}) ${encodedFrames}/${opts.composition.durationInFrames}`
          : `Rendering (${tag}) ${renderedFrames}/${opts.composition.durationInFrames}`;
      opts.onProgress?.(pct, stage);
    },
  });
}

export async function renderFinalVideo(
  projectId: string,
  blueprint: VideoBlueprint,
  onProgress?: (pct: number, stage: string) => void,
  serverOrigin = 'http://127.0.0.1:4321',
  frameRange?: [number, number],
): Promise<{ outputPath: string; outputUrl: string }> {
  const serveUrl = await getRemotionServeUrl();
  const renderBlueprint = normalizeBlueprintForRender(blueprint, serverOrigin);
  const inputProps = { blueprint: renderBlueprint, assetBaseUrl: serverOrigin };

  onProgress?.(2, 'Selecting composition');
  const composition = await selectComposition({
    serveUrl,
    id: 'AntiPremiereVideo',
    inputProps,
  });

  const outPath = path.join(getProjectDir(projectId), 'output.mp4');
  const concurrency = Math.max(4, Math.min(12, Math.floor(os.cpus().length * 0.75)));

  try {
    console.log(
      `[Remotion] Rendering with RTX GPU acceleration (ANGLE + h264_nvenc), concurrency=${concurrency}`,
    );
    await runRenderPass({
      composition,
      serveUrl,
      outPath,
      inputProps,
      frameRange,
      concurrency,
      useGpu: true,
      onProgress,
    });
  } catch (gpuErr) {
    console.warn(
      `[Remotion] GPU render pass failed, falling back to CPU libx264: ${(gpuErr as Error).message}`,
    );
    onProgress?.(5, 'GPU fallback → retrying CPU libx264');
    await runRenderPass({
      composition,
      serveUrl,
      outPath,
      inputProps,
      frameRange,
      concurrency: Math.max(2, Math.min(8, Math.floor(os.cpus().length / 2))),
      useGpu: false,
      onProgress,
    });
  }

  onProgress?.(100, 'Complete');
  return {
    outputPath: outPath,
    outputUrl: `/media/${projectId}/output.mp4?t=${Date.now()}`,
  };
}

export async function findRemotionFfmpeg(): Promise<string> {
  const candidate = path.join(
    APP_ROOT,
    'node_modules',
    '@remotion',
    'compositor-win32-x64-msvc',
    'ffmpeg.exe',
  );
  try {
    await fs.access(candidate);
    return candidate;
  } catch {
    return 'ffmpeg';
  }
}

export async function stitchChapterVideos(
  parentProjectId: string,
  chapterMp4Paths: string[],
): Promise<{ outputPath: string; outputUrl: string }> {
  if (chapterMp4Paths.length === 0) {
    throw new Error('No rendered chapter MP4 files provided to stitch.');
  }
  for (const p of chapterMp4Paths) {
    await fs.access(p);
  }

  const ffmpegBin = await findRemotionFfmpeg();
  const parentDir = getProjectDir(parentProjectId);
  const concatFile = path.join(parentDir, 'chapters-concat.txt');
  const outPath = path.join(parentDir, 'documentary-final.mp4');

  const lines = chapterMp4Paths.map(
    (p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`,
  );
  await fs.writeFile(concatFile, lines.join('\n'), 'utf-8');

  try {
    await execFileAsync(ffmpegBin, [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concatFile,
      '-c',
      'copy',
      '-movflags',
      '+faststart',
      outPath,
    ]);
  } catch {
    // Fallback re-encode if chapter audio streams differ slightly
    await execFileAsync(ffmpegBin, [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concatFile,
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-ar',
      '44100',
      '-ac',
      '2',
      '-movflags',
      '+faststart',
      outPath,
    ]);
  }

  return {
    outputPath: outPath,
    outputUrl: `/media/${parentProjectId}/documentary-final.mp4?t=${Date.now()}`,
  };
}
