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

function setupSync(t, signedIn = true) {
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
  if (!signedIn) memory.clear();
  return {
    storage,
    events,
    start(options) { stop = startCampaignCloudSync({ storage, ...options }); },
    save(campaign, elapsed = 700) {
      saveCampaign(campaign, storage);
      events.dispatchEvent(new CustomEvent(CAMPAIGN_SAVE_EVENT, { detail: { campaign } }));
      t.mock.timers.tick(elapsed);
    },
  };
}

test("a new visitor only requests cloud storage on first save and recovers without an online event", async t => {
  const { start, save } = setupSync(t, false);
  const calls = [];
  const statuses = [];
  start({
    onStatus: status => statuses.push(status),
    fetchImpl: async (_url, { method = "GET" }) => {
      calls.push(method);
      if (method === "POST") return Response.json({ profile: { id: "fixture" }, token: "fixture" });
      if (calls.length === 2) return Response.json({}, { status: 503 });
      return Response.json({ revision: method === "GET" ? 0 : 1 });
    },
  });
  await nextTurn();
  assert.deepEqual(calls, []);
  save(withEcho(3, 1, 45000, 28));
  await nextTurn();
  assert.deepEqual(calls, ["POST", "PUT"]);
  assert.equal(statuses.at(-1), "offline");
  t.mock.timers.tick(5000);
  await nextTurn();
  t.mock.timers.tick(700);
  await nextTurn();
  assert.deepEqual(calls, ["POST", "PUT", "GET", "PUT"]);
  assert.equal(statuses.at(-1), "synced");
  t.mock.timers.tick(60000);
  await nextTurn();
  assert.equal(calls.length, 4);
});

test("leaving before debounce sends the last save once and lets it finish in the background", async t => {
  const { start, events, save } = setupSync(t);
  const uploads = [];
  start({
    fetchImpl: async (_url, request) => {
      if (request.method !== "PUT") return Response.json({ revision: 0, campaign: null });
      uploads.push(request);
      return Response.json({ revision: 1 });
    },
  });
  await nextTurn();
  save(withEcho(4, 1, 47000, 26), 100);
  events.dispatchEvent(new Event("pagehide"));
  await nextTurn();
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0].keepalive, true);
  t.mock.timers.tick(2000);
  await nextTurn();
  assert.equal(uploads.length, 1);
});

test("a static preview without an API does not poll missing endpoints", async t => {
  const { start, save } = setupSync(t, false);
  let requests = 0;
  start({
    fetchImpl: async () => {
      requests++;
      return Response.json({}, { status: 404 });
    },
  });
  save(withEcho(3, 1, 45000, 28));
  await nextTurn();
  save(withEcho(4, 1, 47000, 26));
  t.mock.timers.tick(60000);
  await nextTurn();
  assert.equal(requests, 1);
});

test("an edit during restore waits for remote slots and uploads a single merged document", async t => {
  const { start, save } = setupSync(t);
  const remote = Promise.withResolvers();
  const uploads = [];
  start({
    fetchImpl: async (_url, request) => {
      if (request.method !== "PUT") return remote.promise;
      uploads.push(JSON.parse(request.body));
      return Response.json({ revision: 8 });
    },
  });
  save(withEcho(3, 1, 45000, 28));
  await nextTurn();
  assert.equal(uploads.length, 0);
  const second = "2026-08-29T02:00:00.000Z";
  remote.resolve(Response.json({ revision: 7, campaign: campaignWithSlots(null, second) }));
  await nextTurn();
  t.mock.timers.tick(700);
  await nextTurn();
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0].expectedRevision, 7);
  assert.equal(uploads[0].campaign.slots[0].echoRecord.bestScore, 45000);
  assert.equal(uploads[0].campaign.slots[1].updatedAt, second);
});

// Every request is served from memory. Hold the first upload past the
// second save's debounce deadline, then settle it in both possible ways.
for (const firstFails of [false, true]) {
  test("a newer save drains after a slow " + (firstFails ? "failed" : "successful") + " cloud upload", async t => {
    const { start, save, storage } = setupSync(t);
    const initial = withEcho(2, 0, 0, 0, 0);
    saveCampaign(initial, storage);
    const first = Promise.withResolvers();
    const uploads = [];
    start({
      fetchImpl: async (_url, request) => {
        if (request.method !== "PUT") return Response.json({ revision: 3, campaign: initial });
        uploads.push(JSON.parse(request.body));
        if (uploads.length === 1) return first.promise;
        // No new local update follows this failure. There must be no hot retry.
        return Response.json({}, { status: 503 });
      },
    });
    await nextTurn();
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
