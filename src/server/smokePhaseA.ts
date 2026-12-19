import assert from 'node:assert/strict';
import { enforceEditorialGrammar } from '../shared/editorialGrammar';
import { VideoBlueprintSchema } from '../shared/schema';

function run() {
  const noisy = VideoBlueprintSchema.parse({
    meta: {
      title: 'Noisy AI Draft',
      stylePreset: 'map_explainer',
      aspectRatio: '16:9',
      durationSec: 20,
    },
    scenes: [
      {
        id: 's1',
        kind: 'map',
        startSec: 0,
        endSec: 4,
        transition: 'light_leak',
        sfx: 'impact',
        microBeats: [
          { atSec: 0.5, kind: 'rough_circle', x: 50, y: 50, sfx: 'pop' },
          { atSec: 1.0, kind: 'stamp', x: 40, y: 40, sfx: 'impact' },
          { atSec: 3.1, kind: 'callout_pill', x: 60, y: 60, sfx: 'pop' },
        ],
      },
      {
        id: 's2',
        kind: 'map',
        startSec: 4,
        endSec: 8,
        transition: 'slide',
        sfx: 'chime', // unmotivated for map
      },
      {
        id: 's3',
        kind: 'newspaper',
        startSec: 8,
        endSec: 12,
        transition: 'wipe',
        sfx: 'highlighter',
        microBeats: [{ atSec: 1.0, kind: 'stamp', x: 50, y: 50 }],
      },
      {
        id: 's4',
        kind: 'title_card',
        startSec: 12,
        endSec: 16,
        isActBoundary: true,
        transition: 'fade',
        sfx: 'impact',
        headline: 'Act 2',
      },
      {
        id: 's5',
        kind: 'paint_panel',
        startSec: 16,
        endSec: 20,
        transition: 'light_leak',
        sfx: 'whoosh',
        paintPanel: {
          layout: 'split_compare',
          actors: [{ name: 'Host', position: 'center' }],
        },
      },
    ],
  });

  const { blueprint, report } = enforceEditorialGrammar(noisy);

  // Scene 0 must always be a clean cut & keep hook impact
  assert.equal(blueprint.scenes[0].transition, 'cut');
  assert.equal(blueprint.scenes[0].sfx, 'impact');
  // Show Bible locked on meta
  assert.equal(blueprint.meta.showBible, 'map_explainer');
  // Scene 1: max 1 beat for 4s duration, close stamp & third beat trimmed
  assert.equal(blueprint.scenes[0].microBeats?.length, 1);
  // Scene 2: transition downgraded & unmotivated chime muted
  assert.equal(blueprint.scenes[1].transition, 'cut');
  assert.equal(blueprint.scenes[1].sfx, 'none');
  // Scene 3: newspaper clutter removed, motivated highlighter kept (>=4s after 0s)
  assert.equal(blueprint.scenes[2].microBeats?.length, 0);
  assert.equal(blueprint.scenes[2].sfx, 'highlighter');
  // Scene 4: Act boundary allowed a transition!
  assert.equal(blueprint.scenes[3].transition, 'fade');
  // Scene 5: split_compare center actor shifted off center divider
  assert.equal(blueprint.scenes[4].paintPanel?.actors[0].position, 'left');
  // Back-to-back transition downgraded
  assert.equal(blueprint.scenes[4].transition, 'cut');

  console.log('[SmokePhaseA] Passed all assertions!', JSON.stringify(report));
}

run();
