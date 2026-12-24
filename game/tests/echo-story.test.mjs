import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { getCampaignRegions } from '../src/game/content/campaign.js';
import {
  STORY_ART, STORY_EPISODES, availableStoryEpisodes, isStoryAvailable, storyReadingTime,
} from '../src/game/content/storyEpisodes.js';
import {
  createCampaignSlot, createEmptyCampaign, getCampaignPostVictorySteps, getCampaignSlot,
  recordEchoVictory, sanitizeCampaign,
} from '../src/game/save/campaignSave.js';
import { recordSignals, SIGNAL_ROUTES } from '../src/operations/signalRun.js';

const echoIds = ['echo-knock', 'echo-names', 'echo-song'];
const regions = getCampaignRegions().map(region => region.id);

test('old archives still expose only the original ten episodes after the campaign finale', () => {
  const campaign = availableStoryEpisodes(regions);
  assert.equal(campaign.length, 10);
  assert.ok(campaign.every(([, episode]) => !episode.endingBit));
  for (const mask of [undefined, null, -1, 0, '1', 1.5, NaN, 8]) {
    assert.deepEqual(availableStoryEpisodes(regions, { endingMask: mask }), campaign);
  }
  assert.equal(isStoryAvailable('toString', regions), false);
});

test('each ending bit independently unlocks its own epilogue even before the first region', () => {
  for (let mask = 0; mask <= 7; mask++) {
    const record = Object.freeze({ endingMask: mask, clears: 99 });
    const expected = echoIds.filter((_, i) => mask & (1 << i));
    const recruit = mask ? ['yuna-recruit'] : [];
    assert.equal(isStoryAvailable('yuna-recruit', [], record), Boolean(mask));
    assert.deepEqual(availableStoryEpisodes([], record).map(([id]) => id), ['prologue', ...recruit, ...expected]);
    assert.equal(availableStoryEpisodes(regions, record).length, 10 + recruit.length + expected.length);
    for (const id of echoIds) assert.equal(isStoryAvailable(id, [], record), expected.includes(id));
  }
});

test('all route combinations feed the matching story through a saved slot without touching progression', () => {
  const seed = createCampaignSlot(createEmptyCampaign(), 'slot-1');
  const checkpoint = getCampaignPostVictorySteps(seed, 'slot-1');
  for (let choices = 0; choices < 8; choices++) {
    const legs = [0, 1, 2].map(i => {
      const route = SIGNAL_ROUTES[i * 2 + ((choices >> i) & 1)];
      return { route, won: true, signals: route.signals, score: 100, kills: 10, time: 60 };
    });
    const recovered = legs.reduce((sum, leg) => sum + leg.signals, 0);
    const id = echoIds[Math.max(0, recovered - 4)];
    const record = recordSignals(null, legs);
    const updated = recordEchoVictory(seed, 'slot-1', record);
    const restored = sanitizeCampaign(JSON.parse(JSON.stringify(updated)));
    const slot = getCampaignSlot(restored, 'slot-1');
    assert.deepEqual(availableStoryEpisodes(slot.completedRegionIds, slot.echoRecord).map(([key]) => key), ['prologue', 'yuna-recruit', id]);
    assert.deepEqual(getCampaignPostVictorySteps(restored, 'slot-1'), [...checkpoint, 'yuna-recruit']);
    assert.deepEqual(slot.progression, getCampaignSlot(seed, 'slot-1').progression);
  }
});

test('each epilogue uses its own runtime painting, not another locked ending', async () => {
  const unique = new Set();
  for (const id of ['yuna-recruit', ...echoIds]) {
    const episode = STORY_EPISODES[id];
    assert.ok(episode.lines.some(line => line.speaker === '유나'));
    assert.ok(episode.lines.every(line => line.text.trim().length && line.art === episode.lines[0].art));
    const file = STORY_ART[episode.lines[0].art];
    unique.add(file);
    const image = await readFile(new URL(`../public${file}`, import.meta.url));
    assert.equal(image.subarray(8, 12).toString(), 'WEBP');
  }
  assert.equal(unique.size, echoIds.length + 1);
});

test('AUTO reading time scales with Korean dialogue length and pauses, with bounded dwell', () => {
  assert.equal(storyReadingTime('똑.'), 3000);
  assert.equal(storyReadingTime('글'.repeat(300)), 14000);
  assert.ok(storyReadingTime('다시 한번 그 말을 듣고 싶어서 기다렸어요…') > storyReadingTime('다시 한번 그 말을 듣고 싶어서 기다렸어요'));
});
