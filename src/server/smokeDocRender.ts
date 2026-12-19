import fs from 'node:fs/promises';
import path from 'node:path';
import { VideoBlueprintSchema, type VideoBlueprint } from '../shared/schema';
import { ensureStarterAudioLibrary } from './audioLibrary';
import { renderFinalVideo, renderPreviewStills, stitchChapterVideos } from './remotionRunner';
import { seedSampleProjectIfEmpty, WORKSPACE_ROOT } from './storage';

const DOC_SMOKE_BLUEPRINT: VideoBlueprint = VideoBlueprintSchema.parse({
  meta: {
    title: 'বাংলার অর্থনৈতিক রূপান্তর — তথ্যচিত্র',
    language: 'bn',
    stylePreset: 'kinetic_doc',
    aspectRatio: '16:9',
    fps: 30,
    durationSec: 12,
    channelWatermark: 'Anti-premiere Doc Lab',
    audioVolume: 1,
    bgMusicVolume: 0.14,
  },
  script:
    'ঐতিহাসিক নথি এবং পরিসংখ্যান বলছে, গত কয়েক দশকে দক্ষিণ এশিয়ার অর্থনীতিতে বড় পরিবর্তন এসেছে।',
  scenes: [
    {
      id: 'doc-newspaper',
      kind: 'newspaper',
      startSec: 0,
      endSec: 3,
      sfx: 'highlighter',
      subtitle: 'আর্কাইভের এই রিপোর্টেই লুকিয়ে আছে পুরো ঘটনার আসল সূত্র।',
      newspaper: {
        publication: 'ECONOMIC ARCHIVE',
        date: 'DECEMBER 1971',
        articleTitle: 'যুদ্ধবিধ্বস্ত অর্থনীতি থেকে নতুন যাত্রার শুরু',
        highlightedSnippet: 'মাত্র পাঁচ দশকে রপ্তানি ও মানবসম্পদ উন্নয়নে ঐতিহাসিক উল্লম্ফন',
        bodyExcerpt: 'গবেষণা প্রতিবেদনের তথ্য অনুযায়ী, অবকাঠামো ও শিল্প খাতে ধারাবাহিক বিনিয়োগ এই পরিবর্তন এনেছে।',
        sourceCitation: 'Google Deep Research Report (2026)',
      },
    },
    {
      id: 'doc-statchart',
      kind: 'stat_chart',
      startSec: 3,
      endSec: 6,
      sfx: 'pop',
      headline: 'গুরুত্বপূর্ণ প্রবৃদ্ধির তুলনা',
      subtitle: 'সংখ্যাগুলো স্পষ্টভাবে দেখিয়ে দেয় কোথায় কতটা পরিবর্তন হয়েছে।',
      statChart: {
        heroNumber: '460B+',
        heroLabel: 'মোট অর্থনীতির আকার (ডলার সমমান)',
        bars: [
          { label: 'শিল্প ও উৎপাদন খাত', value: 82, displayValue: '৮২%', color: '#facc15' },
          { label: 'ডিজিটাল ও সেবা খাত', value: 64, displayValue: '৬৪%', color: '#38bdf8' },
          { label: 'কৃষি আধুনিকায়ন', value: 49, displayValue: '৪৯%', color: '#10b981' },
        ],
        sourceCitation: 'Deep Research Synthesis',
      },
    },
    {
      id: 'doc-timeline',
      kind: 'timeline',
      startSec: 6,
      endSec: 9,
      sfx: 'chime',
      headline: 'ইতিহাসের প্রধান মোড়',
      subtitle: 'প্রতিটি দশকেই তৈরি হয়েছে নতুন মাইলফলক।',
      timeline: {
        events: [
          { year: '১৯৭১', title: 'স্বাধীনতা ও পুনর্গঠন' },
          { year: '১৯৯০', title: 'শিল্প ও রপ্তানি সম্প্রসারণ' },
          { year: '২০২৬', title: 'ডিজিটাল অর্থনীতির যুগ', active: true },
        ],
      },
    },
    {
      id: 'doc-comparison',
      kind: 'comparison',
      startSec: 9,
      endSec: 12,
      sfx: 'whoosh',
      headline: 'প্রচলিত ধারণা বনাম বাস্তব তথ্য',
      subtitle: 'দাবি আর তথ্যের পার্থক্য এখানেই স্পষ্ট।',
      comparison: {
        leftTitle: 'প্রচলিত ভুল ধারণা',
        leftColor: '#ef4444',
        leftPoints: ['কেবল একটি খাতের ওপর নির্ভরতা', 'দীর্ঘমেয়াদী পরিকল্পনার অভাব'],
        rightTitle: 'গবেষণার বাস্তব তথ্য',
        rightColor: '#10b981',
        rightPoints: ['বহুমুখী শিল্প ও প্রবাসী আয়', 'প্রযুক্তি ও অবকাঠামোগত রূপান্তর'],
      },
    },
  ],
});

async function run(): Promise<void> {
  await ensureStarterAudioLibrary();
  await seedSampleProjectIfEmpty();
  await fs.mkdir(WORKSPACE_ROOT, { recursive: true });

  console.log('1/3 Rendering 16:9 documentary preview stills (newspaper + stat_chart)...');
  const { previewPaths } = await renderPreviewStills(
    'sample-south-asia',
    DOC_SMOKE_BLUEPRINT,
    [1.4, 4.4],
    'http://127.0.0.1:4321',
  );
  await fs.copyFile(previewPaths[0], path.join(WORKSPACE_ROOT, 'smoke-doc-newspaper.png'));
  await fs.copyFile(previewPaths[1], path.join(WORKSPACE_ROOT, 'smoke-doc-statchart.png'));
  console.log('Saved documentary stills in workspace/.');

  console.log('2/3 Rendering two short documentary test MP4 segments...');
  const { outputPath: seg1 } = await renderFinalVideo(
    'sample-south-asia',
    DOC_SMOKE_BLUEPRINT,
    undefined,
    'http://127.0.0.1:4321',
    [0, 44],
  );
  const seg1Copy = path.join(WORKSPACE_ROOT, 'doc-ch1.mp4');
  await fs.copyFile(seg1, seg1Copy);

  const { outputPath: seg2 } = await renderFinalVideo(
    'sample-south-asia',
    DOC_SMOKE_BLUEPRINT,
    undefined,
    'http://127.0.0.1:4321',
    [90, 134],
  );
  const seg2Copy = path.join(WORKSPACE_ROOT, 'doc-ch2.mp4');
  await fs.copyFile(seg2, seg2Copy);

  console.log('3/3 Stitching segments with Remotion bundled ffmpeg.exe...');
  const stitched = await stitchChapterVideos('sample-south-asia', [seg1Copy, seg2Copy]);
  const stat = await fs.stat(stitched.outputPath);
  console.log(`Stitched documentary MP4 ready: ${stitched.outputPath} (${stat.size} bytes)`);
}

run().catch((err) => {
  console.error('Documentary smoke render failed:', err);
  process.exit(1);
});
