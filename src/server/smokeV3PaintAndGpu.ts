import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { renderStill, selectComposition } from '@remotion/renderer';
import { VideoBlueprintSchema } from '../shared/schema';
import { isHttpUrl, sanitizeRawBlueprint } from './agentTools';
import {
  getRemotionServeUrl,
  normalizeBlueprintForRender,
  renderFinalVideo,
} from './remotionRunner';
import { APP_ROOT, getProjectDir } from './storage';

async function run() {
  const serverOrigin = 'http://127.0.0.1:4321';
  const tempProjectId = '__smoke_v3_gpu';
  const tempProjectDir = getProjectDir(tempProjectId);
  const workspaceDir = path.join(APP_ROOT, 'workspace');
  await fs.mkdir(workspaceDir, { recursive: true });
  await fs.mkdir(tempProjectDir, { recursive: true });

  try {
    // 1. Verify YouTube URL guard in inspect_reference_media helper
    assert.equal(isHttpUrl('https://www.youtube.com/watch?v=id00R-3OmJ0'), true);
    assert.equal(isHttpUrl('http://youtu.be/DNHWEWIszUs'), true);
    assert.equal(isHttpUrl('H:\\Whataspp Automation\\sample.mp4'), false);
    console.log('[SmokeV3] isHttpUrl passed all checks.');

    // 2. Verify sanitizeRawBlueprint auto-converts pixel microBeats into 0-100%
    const rawWithPixels = {
      meta: {
        title: 'Sanitizer Test',
        aspectRatio: '16:9',
        durationSec: 6,
      },
      scenes: [
        {
          id: 's1',
          kind: 'collage',
          startSec: 0,
          endSec: 6,
          microBeats: [
            {
              atSec: 0.5,
              durationSec: 2,
              kind: 'rough_circle',
              x: 960,
              y: 540,
              width: 384,
              height: 216,
            },
            {
              atSec: 2.5,
              kind: 'rough_arrow',
              x: 200,
              y: 300,
              toX: 1440,
              toY: 810,
            },
          ],
          paintPanel: {
            props: [
              {
                kind: 'custom_svg',
                x: 960,
                y: 540,
                scale: 5,
                svgMarkup: '<circle cx="120" cy="120" r="40" onclick="alert(1)" /><script>bad()</script>',
              },
            ],
          },
        },
      ],
    };

    const sanitized = sanitizeRawBlueprint(rawWithPixels, '16:9');
    const validatedSanitized = VideoBlueprintSchema.parse(sanitized);
    assert.equal(validatedSanitized.scenes[0].microBeats?.[0].x, 50);
    assert.equal(validatedSanitized.scenes[0].microBeats?.[0].y, 50);
    assert.equal(validatedSanitized.scenes[0].microBeats?.[0].width, 20);
    assert.equal(validatedSanitized.scenes[0].microBeats?.[0].height, 20);
    assert.equal(validatedSanitized.scenes[0].paintPanel?.props[0].scale, 2.5);
    assert.equal(
      validatedSanitized.scenes[0].paintPanel?.props[0].svgMarkup?.includes('<script'),
      false,
    );
    console.log('[SmokeV3] sanitizeRawBlueprint pixel-to-% & SVG sanitization passed.');

    // 3. Build 2-scene 16:9 Paint Explainer (AXXOR style) blueprint
    const paintBlueprint = VideoBlueprintSchema.parse({
      meta: {
        title: 'কেন মানুষ বিড়াল এত ভালোবাসে?',
        language: 'bn',
        stylePreset: 'paint_explainer',
        aspectRatio: '16:9',
        fps: 30,
        durationSec: 6,
        channelWatermark: 'Anti-premiere Paint',
      },
      scenes: [
        {
          id: 'paint-scene-1',
          kind: 'paint_panel',
          startSec: 0,
          endSec: 3,
          transition: 'cut',
          subtitle: 'ঘরোয়া বিড়াল আর বন্য বিড়ালের পার্থক্যটা ঠিক কোথায়?',
          paintPanel: {
            layout: 'split_compare',
            canvasColor: '#d4d4d4',
            leftTitle: 'ঘরোয়া (DOMESTIC)',
            rightTitle: 'বন্য (WILD)',
            actors: [
              {
                name: 'Host',
                role: 'narrator',
                position: 'center',
                expression: 'curious',
                pose: 'shrugging',
                hairStyle: 'tuft',
                isSpeaking: true,
              },
            ],
            props: [
              { kind: 'cat_domestic', x: 25, y: 58, scale: 1.3, label: 'আরামপ্রিয় বিড়াল' },
              { kind: 'cat_wild', x: 75, y: 58, scale: 1.3, label: 'শিকারি বন্য বিড়াল' },
            ],
          },
        },
        {
          id: 'paint-scene-2',
          kind: 'paint_panel',
          startSec: 3,
          endSec: 6,
          transition: 'slide',
          subtitle: 'বিজ্ঞানীরা বলছেন বিড়ালের বড় চোখ আমাদের মস্তিষ্কে ভালোবাসা জাগায়',
          paintPanel: {
            layout: 'diagram',
            canvasColor: '#d4d4d4',
            topTitle: 'কেন মানুষ বিড়াল ভালোবাসে?',
            handdrawnBullets: [
              'শিশুসুলভ বড় চোখ ও গোল মুখ (Baby Schema)',
              'বিড়ালের ডাক মানুষের মস্তিষ্ককে আকৃষ্ট করে',
            ],
            actors: [
              {
                name: 'বিজ্ঞানী',
                role: 'scientist',
                position: 'right',
                hairStyle: 'glasses',
                expression: 'happy',
                pose: 'pointing_left',
                isSpeaking: true,
                speechBubble: 'একদম শিশুর মতো!',
              },
            ],
            props: [
              { kind: 'baby_face', x: 34, y: 62, scale: 0.95, label: 'শিশুর মুখ' },
              { kind: 'cat_face', x: 56, y: 62, scale: 0.95, label: 'বিড়ালের মুখ' },
            ],
          },
        },
      ],
    });

    const serveUrl = await getRemotionServeUrl();
    const normalizedForRender = normalizeBlueprintForRender(paintBlueprint, serverOrigin);
    const inputProps = { blueprint: normalizedForRender, assetBaseUrl: serverOrigin };
    const composition = await selectComposition({
      serveUrl,
      id: 'AntiPremiereVideo',
      inputProps,
    });

    const outSplit = path.join(workspaceDir, 'smoke-v3-paint-split.png');
    const outScientist = path.join(workspaceDir, 'smoke-v3-paint-scientist.png');

    await renderStill({
      composition,
      serveUrl,
      output: outSplit,
      frame: 40,
      inputProps,
      imageFormat: 'png',
      chromiumOptions: { gl: 'angle' },
    });
    console.log(`[SmokeV3] Rendered still 1: ${outSplit}`);

    await renderStill({
      composition,
      serveUrl,
      output: outScientist,
      frame: 132,
      inputProps,
      imageFormat: 'png',
      chromiumOptions: { gl: 'angle' },
    });
    console.log(`[SmokeV3] Rendered still 2: ${outScientist}`);

    // 4. Test real RTX GPU MP4 encoding (first 60 frames = 2 seconds)
    const stages: string[] = [];
    const t0 = Date.now();
    const mp4Res = await renderFinalVideo(
      tempProjectId,
      paintBlueprint,
      (_pct, stage) => {
        if (stages[stages.length - 1] !== stage) stages.push(stage);
      },
      serverOrigin,
      [0, 59],
    );
    const elapsedSec = ((Date.now() - t0) / 1000).toFixed(2);
    const stat = await fs.stat(mp4Res.outputPath);
    assert.ok(stat.size > 10_000, `Expected non-empty MP4 >10KB, got ${stat.size}`);
    console.log(
      `[SmokeV3] MP4 encode finished in ${elapsedSec}s (${Math.round(stat.size / 1024)} KB). Stages sample: ${stages.slice(0, 6).join(' | ')}`,
    );
  } finally {
    await fs.rm(tempProjectDir, { recursive: true, force: true }).catch(() => {});
    console.log('[SmokeV3] Cleaned up temporary GPU test project.');
  }
}

run().catch((err) => {
  console.error('[SmokeV3] Fatal error:', err);
  process.exit(1);
});
