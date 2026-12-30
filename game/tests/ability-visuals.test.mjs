import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import * as Phosphor from '@phosphor-icons/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createSwarmState, getSwarmHud } from '../src/swarm/engine.js';
import { CAMPAIGN_REGIONS } from '../src/game/content/campaign.js';
import { getPlayableCharacter } from '../src/game/content/characters.js';

// Compile the real JSX in memory so these checks exercise rendered semantics,
// without starting a browser or emitting a production build.
const compiled = await build({
  stdin: {
    contents: `export { ExpeditionCombatDock } from './src/ui/combat/ExpeditionCombatDock.jsx';
export { AbilityGuideScreen, BaseFacilityPanel, SaveSlotScreen, campaignCompletion } from './src/ui/campaign/CampaignScreens.jsx';
export { AbilityIcon } from './src/ui/abilities/AbilityIcon.jsx';`,
    resolveDir: fileURLToPath(new URL('../', import.meta.url)),
    sourcefile: 'ability-ui-test-entry.jsx',
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
  packages: 'external',
  jsx: 'automatic',
  loader: { '.css': 'empty' },
  logLevel: 'silent',
});
const compiledModule = { exports: {} };
const require = createRequire(import.meta.url);
new Function('require', 'module', 'exports', compiled.outputFiles[0].text)(
  (specifier) => specifier === '@phosphor-icons/react' ? Phosphor : require(specifier), compiledModule, compiledModule.exports,
);
const { ExpeditionCombatDock, AbilityGuideScreen, BaseFacilityPanel, SaveSlotScreen, campaignCompletion, AbilityIcon } = compiledModule.exports;
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const inputSlots = ['empPulse', 'aegisWard', 'stratosRun', 'helixTempest'];
const loadouts = [
  ['aegis', 'pulse-rifle'], ['aegis', 'beam-sword'],
  ['mika', 'pulse-rifle'], ['vesper', 'pulse-rifle'], ['nox', 'pulse-rifle'],
];

test('every combat loadout and roster use artwork for their actual engine skill identities', () => {
  const seen = new Set();
  for (const [characterId, mainWeaponId] of loadouts) {
    const hud = getSwarmHud(createSwarmState({ characterId, mainWeaponId }));
    const combat = render(ExpeditionCombatDock, { hud });
    const roster = render(BaseFacilityPanel, { facility: {
      id: 'augmentation', selectedCharacterId: characterId, mainWeaponId,
      characters: [{ ...getPlayableCharacter(characterId), unlocked: true, portraitSource: './test-portrait.webp' }],
      completedRegionIds: [],
    } });
    for (const slot of inputSlots) {
      const id = hud.abilities[slot].id;
      seen.add(id);
      for (const markup of [combat, roster]) {
        assert.ok(markup.includes(`data-ability-icon="${id}"`), `${characterId} ${mainWeaponId}: ${id}`);
        assert.ok(markup.includes(`src="./assets/overload/ui/abilities/${id}.png"`));
      }
    }
    const name = getPlayableCharacter(characterId).koreanName;
    assert.ok(combat.includes(`${name} 내구도`));
    assert.ok(combat.includes(`aria-label="${name} 체력"`));
    assert.equal((combat.match(/data-combat-ability=/g) || []).length, 5);
  }
  assert.equal(seen.size, 20);
});

test('rifle and sword guides share their combat artwork while movement stays a vector', () => {
  for (const [guideType, id] of [['rifle', 'empPulse'], ['sword', 'spectralSwordArray']]) {
    const markup = render(AbilityGuideScreen, { guideType });
    assert.ok(markup.includes(`data-ability-icon="${id}"`));
    assert.ok(markup.includes(`src="./assets/overload/ui/abilities/${id}.png"`));
  }
  const fallback = render(AbilityIcon, { abilityId: 'dash' });
  assert.ok(fallback.includes('<svg'));
  assert.ok(!fallback.includes('<img'));
});

test('campaign progress counts distinct known regions and does not complete at sector six', () => {
  const all = Object.keys(CAMPAIGN_REGIONS);
  const original = all.filter((id) => CAMPAIGN_REGIONS[id].order <= 6);
  assert.equal(all.length, 9);
  assert.deepEqual(campaignCompletion(original), { completed: 6, total: 9, progress: 67, complete: false });
  assert.deepEqual(campaignCompletion([...all, ...all, 'unknown-region']), { completed: 9, total: 9, progress: 100, complete: true });
  assert.deepEqual(campaignCompletion(['unknown-region']), { completed: 0, total: 9, progress: 0, complete: false });
  assert.deepEqual(campaignCompletion(null), { completed: 0, total: 9, progress: 0, complete: false });
  const partial = render(SaveSlotScreen, { slots: [{ completedRegionIds: original }] });
  assert.ok(partial.includes('해방 구역 6 / 9'));
  assert.ok(partial.includes('전체 달성률 67%'));
  assert.ok(partial.includes('is-in-progress'));
  assert.ok(!partial.includes('is-clear'));
  const finished = render(SaveSlotScreen, { slots: [{ completedRegionIds: [...all, ...all] }] });
  assert.ok(finished.includes('해방 구역 9 / 9'));
  assert.ok(finished.includes('width:100%'));
  assert.ok(finished.includes('is-clear'));
});
