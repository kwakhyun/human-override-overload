import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate as nextTurn } from "node:timers/promises";
import { CAMPAIGN_SAVE_EVENT, saveCampaign } from "../src/game/save/campaignSave.js";
import { CLOUD_SAVE_IDENTITY_KEY, mergeCampaignDocuments, startCampaignCloudSync } from "../src/game/save/cloudCampaignSync.js";

function campaignWithSlots(firstUpdatedAt, secondUpdatedAt) {
  return {
    version: 2,
    slots: [
      firstUpdatedAt ? { updatedAt: firstUpdatedAt, completedRegionIds: [] } : null,
      secondUpdatedAt ? { updatedAt: secondUpdatedAt, completedRegionIds: [] } : null,
      null,
    ],
  };
}

test("cloud campaign merge keeps the newest version of each independent save slot", () => {
  const local = campaignWithSlots("2026-08-29T02:00:00.000Z", "2026-08-29T01:00:00.000Z");
  const remote = campaignWithSlots("2026-08-29T01:00:00.000Z", "2026-08-29T03:00:00.000Z");
  const merged = mergeCampaignDocuments(local, remote);

  assert.equal(merged.slots[0].updatedAt, "2026-08-29T02:00:00.000Z");
  assert.equal(merged.slots[1].updatedAt, "2026-08-29T03:00:00.000Z");
});

function withEcho(day, endingMask, bestScore, bestTime, clears = 1) {
  const campaign = campaignWithSlots(new Date(Date.UTC(2026, 6, day)).toISOString());
  campaign.slots[0].createdAt = "2026-07-01T00:00:00.000Z";
  campaign.slots[0].echoRecord = { endingMask, bestScore, bestTime, clears };
  return campaign;
}

test("matching campaign slots preserve independent endings and best records without counting shared history twice", () => {
  const local = withEcho(2, 1, 50000, 20);
  const remote = withEcho(3, 4, 45000, 30);
  const merged = mergeCampaignDocuments(local, remote);
  assert.equal(merged.slots[0].updatedAt, remote.slots[0].updatedAt);
  assert.deepEqual(merged.slots[0].echoRecord, { endingMask: 5, bestScore: 50000, bestTime: 20, clears: 2 });
  assert.deepEqual(mergeCampaignDocuments(remote, local), merged);
  assert.deepEqual(mergeCampaignDocuments(merged, local), merged);
  const withReplays = mergeCampaignDocuments(merged, withEcho(4, 1, 52000, 0, 5));
  assert.deepEqual(withReplays.slots[0].echoRecord, { endingMask: 5, bestScore: 52000, bestTime: 20, clears: 5 });
  assert.equal(local.slots[0].echoRecord.endingMask, 1);
});

test("matching slots recover Yuna's pending recruitment exactly once across devices", () => {
  const local = withEcho(2, 4, 64000, 32);
  const remote = withEcho(3, 0, 0, 0, 0);
  const pending = mergeCampaignDocuments(local, remote);
  assert.deepEqual(pending.slots[0].pendingPostVictorySteps, ["yuna-recruit"]);
  assert.ok(pending.slots[0].storyFlags.includes("yuna-unlocked"));
  local.slots[0].storyFlags = ["yuna-recruit-seen"];
  const completed = mergeCampaignDocuments(local, pending);
  assert.deepEqual(completed.slots[0].pendingPostVictorySteps, []);
  assert.ok(completed.slots[0].storyFlags.includes("yuna-recruit-seen"));
  assert.deepEqual(mergeCampaignDocuments(completed, local), completed);
});

test("a replacement campaign in the same slot cannot inherit previous Last Echo progress", () => {
  const old = withEcho(2, 7, 60000, 30, 3);
  const fresh = withEcho(4, 0, 0, 0, 0);
  fresh.slots[0].createdAt = fresh.slots[0].updatedAt;
  assert.deepEqual(mergeCampaignDocuments(old, fresh).slots[0].echoRecord, fresh.slots[0].echoRecord);
});

// Every request is served from memory. Hold the first upload past the
// second save's debounce deadline, then settle it in both possible ways.
for (const firstFails of [false, true]) {
  test("a newer save drains after a slow " + (firstFails ? "failed" : "successful") + " cloud upload", async t => {
    const events = new EventTarget();
    let stop;
    t.after(() => stop?.());
    for (const name of ["addEventListener", "removeEventListener"]) {
      const prior = Object.getOwnPropertyDescriptor(globalThis, name);
      Object.defineProperty(globalThis, name, { configurable: true, value: events[name].bind(events) });
      t.after(() => {
        if (prior) Object.defineProperty(globalThis, name, prior);
        else delete globalThis[name];
      });
    }
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const memory = new Map([[CLOUD_SAVE_IDENTITY_KEY, JSON.stringify({ profileId: "test", token: "test" })]]);
    const storage = { getItem: key => memory.get(key), setItem: (key, value) => memory.set(key, value) };
    const initial = withEcho(2, 0, 0, 0, 0);
    saveCampaign(initial, storage);
    const first = Promise.withResolvers();
    const uploads = [];
    stop = startCampaignCloudSync({
      storage,
      fetchImpl: async (_url, request) => {
        if (request.method !== "PUT") return Response.json({ revision: 3, campaign: initial });
        uploads.push(JSON.parse(request.body));
        if (uploads.length === 1) return first.promise;
        // No new local update follows this failure. There must be no hot retry.
        return Response.json({}, { status: 503 });
      },
    });
    await nextTurn();
    const save = campaign => {
      saveCampaign(campaign, storage);
      events.dispatchEvent(new CustomEvent(CAMPAIGN_SAVE_EVENT, { detail: { campaign } }));
      t.mock.timers.tick(700);
    };
    save(withEcho(3, 1, 45000, 28));
    await nextTurn();
    const latest = withEcho(4, 5, 78000, 23, 2);
    save(latest);
    await nextTurn();
    assert.equal(uploads.length, 1);
    if (firstFails) first.reject(new Error("offline"));
    else first.resolve(Response.json({ revision: 4 }));
    await nextTurn();
    t.mock.timers.tick(2000);
    await nextTurn();
    assert.equal(uploads.length, 2);
    assert.equal(uploads[1].expectedRevision, firstFails ? 3 : 4);
    assert.deepEqual(uploads[1].campaign.slots[0].echoRecord, latest.slots[0].echoRecord);
  });
}
