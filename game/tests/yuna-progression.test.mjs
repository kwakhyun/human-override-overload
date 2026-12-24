import assert from "node:assert/strict";
import test from "node:test";

import { getCampaignRegions } from "../src/game/content/campaign.js";
import { resolveCharacterDialogueLine } from "../src/game/content/characterDialogue.js";
import { getCharacterSkillRanks } from "../src/game/content/characterSkills.js";
import { isCharacterUnlocked, getUnlockedPlayableCharacters } from "../src/game/content/characters.js";
import { resolveSortieRoster } from "../src/game/content/sortieFormation.js";
import {
  completeRegion, consumeCampaignPostVictoryStep, createCampaignSlot, createEmptyCampaign,
  getCampaignCharacter, getCampaignCombatBonuses, getCampaignPostVictorySteps,
  getCampaignUpgradeStatus, purchaseCampaignUpgrade, recordEchoVictory,
  sanitizeCampaign, setCampaignCharacter,
} from "../src/game/save/campaignSave.js";
import { SCENARIO_SCRIPT } from "../src/ui/combat/combatPresentation.js";

const slot = "slot-1";
const upgrade = "yuna-skill-link";
const episode = "yuna-recruit";
const reload = campaign => sanitizeCampaign(JSON.parse(JSON.stringify(campaign)));

function seed() {
  return consumeCampaignPostVictoryStep(createCampaignSlot(createEmptyCampaign(), slot), slot, "prologue");
}

test("regional victories, malformed records and pending steps alone cannot recruit Yuna", () => {
  const regions = getCampaignRegions().map(region => region.id);
  for (const echoRecord of [null, {}, { clears: 0, endingMask: 1 }, { clears: 1.5, endingMask: 2 },
    { clears: 1, endingMask: -1 }, { clears: 1, endingMask: 8 }, { clears: 1, endingMask: "2" }]) {
    assert.equal(isCharacterUnlocked("yuna", regions, echoRecord), false);
    const campaign = seed();
    Object.assign(campaign.slots[0], {
      echoRecord, pendingPostVictorySteps: [episode], loadout: { characterId: "yuna" },
    });
    const restored = reload(campaign);
    assert.equal(getCampaignCharacter(restored, slot), "aegis");
    assert.deepEqual(getCampaignPostVictorySteps(restored, slot), []);
    assert.equal(getCampaignUpgradeStatus(restored, slot, upgrade).reason, "character-locked");
    assert.equal(getCampaignCharacter(setCampaignCharacter(restored, slot, "yuna"), slot), "aegis");
  }
  const roster = { characterId: "yuna", partyCharacterIds: ["yuna", "aegis"] };
  assert.deepEqual(resolveSortieRoster(roster), ["aegis"]);
  assert.deepEqual(resolveSortieRoster({ ...roster, yunaUnlocked: true }), ["yuna", "aegis"]);
});

test("any historic ending unlocks Yuna and queues one boarding scene in that slot alone", () => {
  for (const endingMask of [1, 2, 4]) {
    const old = createCampaignSlot(seed(), "slot-2");
    old.slots[0].echoRecord = { endingMask, clears: 1 };
    delete old.slots[0].pendingPostVictorySteps;
    const campaign = reload(old);
    assert.ok(campaign.slots[0].storyFlags.includes("yuna-unlocked"));
    assert.deepEqual(getCampaignPostVictorySteps(campaign, slot), [episode]);
    assert.equal(getCampaignCharacter(campaign, slot), "aegis");
    assert.deepEqual(getUnlockedPlayableCharacters([], campaign.slots[0].echoRecord).map(c => c.id), ["aegis", "yuna"]);
    const seen = consumeCampaignPostVictoryStep(campaign, slot, episode);
    const selected = setCampaignCharacter(seen, slot, "yuna");
    const rerun = reload(recordEchoVictory(selected, slot, { endingMask, clears: 2 }));
    assert.equal(getCampaignCharacter(rerun, slot), "yuna");
    assert.ok(rerun.slots[0].storyFlags.includes("yuna-recruit-seen"));
    assert.deepEqual(getCampaignPostVictorySteps(rerun, slot), []);
    assert.equal(getCampaignCombatBonuses(rerun, slot).yunaLink, 1);
    assert.deepEqual(rerun.slots[1], old.slots[1]);
  }
});

test("unique endings raise Yuna's rank cap, with normal costs and no free cores", () => {
  let campaign = recordEchoVictory(seed(), slot, { endingMask: 1, clears: 1 });
  assert.equal(getCampaignUpgradeStatus(campaign, slot, upgrade).reason, "insufficient-funds");
  campaign.slots[0].progression.augmentationCores = 6;
  for (let rank = 1; rank <= 3; rank++) {
    if (rank > 1) {
      const blocked = purchaseCampaignUpgrade(campaign, slot, upgrade);
      assert.equal(blocked.reason, "rank-locked");
      const status = getCampaignUpgradeStatus(blocked.campaign, slot, upgrade);
      assert.equal(status.requiredEchoEndings, rank);
      assert.equal(status.requirementLabel, rank + "개 구역 해방 또는 잔향 결말 " + rank + "개");
      campaign = recordEchoVictory(campaign, slot, { endingMask: 1 << (rank - 1), clears: rank + 1 });
    }
    const status = getCampaignUpgradeStatus(campaign, slot, upgrade);
    assert.equal(status.echoEndings, rank);
    assert.equal(status.cost, rank);
    assert.equal(status.purchasable, true);
    const purchase = purchaseCampaignUpgrade(campaign, slot, upgrade);
    assert.ok(purchase.ok);
    campaign = reload(purchase.campaign);
    assert.equal(getCharacterSkillRanks(campaign.slots[0].progression).yuna, rank);
    assert.equal(campaign.slots[0].progression.augmentationCores, [6, 5, 3, 0][rank]);
    if (rank === 1) campaign = recordEchoVictory(campaign, slot, { endingMask: 1, clears: 2 });
  }
  assert.equal(getCampaignUpgradeStatus(campaign, slot, upgrade).reason, "max-rank");
  assert.deepEqual(campaign.slots[0].completedRegionIds, []);
});

test("regions can also raise the cap and never stack with ending count", () => {
  let campaign = recordEchoVictory(seed(), slot, { endingMask: 4, clears: 1 });
  for (const id of ["wrong-engine-core", "glass-dune"]) {
    campaign = completeRegion(campaign, slot, id, { status: "victory", runId: id });
    const purchase = purchaseCampaignUpgrade(campaign, slot, upgrade);
    assert.ok(purchase.ok);
    campaign = purchase.campaign;
  }
  assert.equal(getCampaignUpgradeStatus(campaign, slot, upgrade).reason, "rank-locked");
  campaign = completeRegion(campaign, slot, "abyssal-archive", { status: "victory", runId: "third" });
  assert.equal(getCampaignUpgradeStatus(campaign, slot, upgrade).purchasable, true);
});

test("every campaign battle beat speaks in the selected Yuna lead's voice", () => {
  let count = 0;
  for (const [beat, lines] of Object.entries(SCENARIO_SCRIPT)) {
    for (const [index, source] of lines.entries()) {
      const line = resolveCharacterDialogueLine(source, beat, index, "yuna");
      assert.doesNotMatch(line.text, /이지스/, beat);
      if (source.speaker !== "AEGIS") continue;
      assert.equal(line.speaker, "YUNA", beat);
      assert.notEqual(line.text, source.text);
      count++;
    }
  }
  assert.ok(count >= 23);
});
