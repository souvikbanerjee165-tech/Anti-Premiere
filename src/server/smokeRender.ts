import fs from 'node:fs/promises';
import path from 'node:path';
import { SAMPLE_BLUEPRINT } from '../shared/sampleBlueprint';
import { renderFinalVideo, renderPreviewStills } from './remotionRunner';
import { seedSampleProjectIfEmpty, WORKSPACE_ROOT } from './storage';

async function runSmokeTest(): Promise<void> {
  await seedSampleProjectIfEmpty();
  await fs.mkdir(WORKSPACE_ROOT, { recursive: true });

  console.log('1/2 Rendering Bengali preview still at 14.5s (1971 Bangladesh scene)...');
  const { previewPaths } = await renderPreviewStills(
    'sample-south-asia',
    SAMPLE_BLUEPRINT,
    [14.8],
    'http://127.0.0.1:4321',
  );
  const stillDest = path.join(WORKSPACE_ROOT, 'smoke-still.png');
  await fs.copyFile(previewPaths[0], stillDest);
  console.log('Preview still saved:', stillDest);

  console.log('2/2 Rendering 3-second smoke test MP4 (frames 0..89)...');
  const { outputPath } = await renderFinalVideo(
    'sample-south-asia',
    SAMPLE_BLUEPRINT,
    (pct, stage) => {
      if (pct % 25 === 0 || pct === 100) {
        console.log(`  Render progress: ${pct}% (${stage})`);
      }
    },
    'http://127.0.0.1:4321',
    [0, 89],
  );
  console.log('Smoke test MP4 saved:', outputPath);
}

runSmokeTest().catch((err) => {
  console.error('Smoke render failed:', err);
  process.exit(1);
});
