import {
  CAMPAIGN_SAVE_EVENT,
  loadCampaign,
  sanitizeCampaign,
  saveCampaign,
} from "./campaignSave.js";

export const CLOUD_SAVE_IDENTITY_KEY = "human-override.overload.cloud-save.v1";
export const CLOUD_SAVE_STATUS_EVENT = "human-override:cloud-save-status";

const SESSION_ENDPOINT = "/api/v1/session";
const SAVE_ENDPOINT = "/api/v1/save";
const SYNC_DEBOUNCE_MS = 650;

function isoTime(value) {
  const time = new Date(value || 0).getTime();
  return Number.isFinite(time) ? time : 0;
}

function campaignUpdatedAt(campaign) {
  return Math.max(0, ...sanitizeCampaign(campaign).slots.map((slot) => isoTime(slot?.updatedAt)));
}

function sameDocument(left, right) {
  return JSON.stringify(sanitizeCampaign(left)) === JSON.stringify(sanitizeCampaign(right));
}

function mergeEchoRecords(left, right) {
  const endingMask = left.endingMask | right.endingMask;
  // A replay may already be counted on both devices. Distinct endings
  // establish a lower bound without adding the shared history twice.
  const distinctEndings = [1, 2, 4].filter(bit => endingMask & bit).length;
  return {
    endingMask,
    clears: Math.max(left.clears, right.clears, distinctEndings),
    bestScore: Math.max(left.bestScore, right.bestScore),
    bestTime: left.bestTime && right.bestTime
      ? Math.min(left.bestTime, right.bestTime) : left.bestTime || right.bestTime,
  };
}

export function mergeCampaignDocuments(localCampaign, remoteCampaign) {
  const local = sanitizeCampaign(localCampaign);
  const remote = sanitizeCampaign(remoteCampaign);
  return sanitizeCampaign({
    version: local.version,
    slots: local.slots.map((localSlot, index) => {
      const remoteSlot = remote.slots[index];
      if (!localSlot) return remoteSlot;
      if (!remoteSlot) return localSlot;
      const newest = isoTime(remoteSlot.updatedAt) > isoTime(localSlot.updatedAt) ? remoteSlot : localSlot;
      // Recreating a slot starts a different campaign at the same index.
      if (localSlot.createdAt !== remoteSlot.createdAt) return newest;
      const seen = "yuna-recruit-seen";
      const hasSeenRecruitment = localSlot.storyFlags.includes(seen) || remoteSlot.storyFlags.includes(seen);
      return {
        ...newest,
        storyFlags: hasSeenRecruitment && !newest.storyFlags.includes(seen)
          ? [...newest.storyFlags, seen] : newest.storyFlags,
        echoRecord: mergeEchoRecords(localSlot.echoRecord, remoteSlot.echoRecord),
      };
    }),
  });
}

function dispatchStatus(status, details = {}) {
  if (typeof globalThis?.dispatchEvent !== "function" || typeof globalThis?.CustomEvent !== "function") return;
  globalThis.dispatchEvent(new CustomEvent(CLOUD_SAVE_STATUS_EVENT, { detail: { status, ...details } }));
}

function readIdentity(storage) {
  try {
    const value = JSON.parse(storage.getItem(CLOUD_SAVE_IDENTITY_KEY) || "null");
    return value?.profileId && value?.token ? value : null;
  } catch {
    return null;
  }
}

function writeIdentity(storage, identity) {
  if (identity) storage.setItem(CLOUD_SAVE_IDENTITY_KEY, JSON.stringify(identity));
  else storage.removeItem(CLOUD_SAVE_IDENTITY_KEY);
}

async function readJson(response) {
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(payload?.error?.message || `Cloud save request failed (${response.status})`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

export function startCampaignCloudSync(options = {}) {
  const storage = options.storage ?? (() => {
    try { return globalThis.localStorage; } catch { return null; }
  })();
  const fetchImpl = options.fetchImpl ?? globalThis.fetch?.bind(globalThis);
  if (!storage || !fetchImpl || typeof globalThis?.addEventListener !== "function") {
    options.onStatus?.("offline");
    return () => {};
  }

  let stopped = false;
  let revision = 0;
  let identity = readIdentity(storage);
  let pendingCampaign = null;
  let debounceTimer = null;
  let flushing = null;
  let restoring = null;
  let retryTimer = null;
  let localOnly = false;
  const latestLocal = () => options.getUnsavedCampaign?.() ?? loadCampaign(storage);
  let retryDelay = 5000;

  function status(value, details) {
    if (stopped) return;
    options.onStatus?.(value);
    dispatchStatus(value, details);
    clearTimeout(retryTimer);
    if (value === "synced") retryDelay = 5000;
    if (value === "offline") {
      // A service outage doesn't necessarily produce a browser "online" event.
      retryTimer = setTimeout(initialize, retryDelay);
      retryDelay = Math.min(60000, retryDelay * 2);
    }
  }

  function unavailable(error) {
    // Static previews have no save service. Avoid polling a missing endpoint.
    if (error.status === 404) {
      localOnly = true;
      pendingCampaign = null;
      status("local");
      return;
    }
    status("offline", { message: error.message });
  }

  async function request(url, init) {
    // Small saves can finish even if the tab closes during the PUT.
    const keepalive = init.method === "PUT" && new Blob([init.body]).size <= 60 * 1024;
    if (AbortSignal.timeout) return fetchImpl(url, { ...init, keepalive, signal: AbortSignal.timeout(8000) });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      return await fetchImpl(url, { ...init, keepalive, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async function createIdentity() {
    const payload = await readJson(await request(SESSION_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ client: "web" }),
    }));
    if (stopped) throw new Error("Cloud sync stopped");
    const next = { profileId: payload.profile.id, token: payload.token };
    writeIdentity(storage, next);
    identity = next;
    revision = 0;
    return identity;
  }

  async function ensureIdentity() {
    return identity || createIdentity();
  }

  async function authorizedFetch(url, init = {}, retrySession = true) {
    const currentIdentity = await ensureIdentity();
    if (stopped) throw new Error("Cloud sync stopped");
    const response = await request(url, {
      ...init,
      headers: { ...init.headers, authorization: `Bearer ${currentIdentity.token}` },
    });
    if (stopped) throw new Error("Cloud sync stopped");
    if (response.status === 401 && retrySession) {
      identity = null;
      writeIdentity(storage, null);
      await createIdentity();
      return authorizedFetch(url, init, false);
    }
    return response;
  }

  function applyMergedCampaign(merged, currentLocal) {
    if (!stopped && !sameDocument(merged, currentLocal)) {
      // A queued upload must not undo the merge after conflict recovery.
      if (pendingCampaign) pendingCampaign = merged;
      const saved = saveCampaign(merged, storage, { notify: false });
      options.onLocalSave?.(saved, merged);
      options.onCampaign?.(merged);
    }
  }

  async function upload(campaign, retryConflict = true) {
    const sanitized = sanitizeCampaign(campaign);
    const response = await authorizedFetch(SAVE_ENDPOINT, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        campaign: sanitized,
        expectedRevision: revision,
        clientUpdatedAt: new Date(campaignUpdatedAt(sanitized) || Date.now()).toISOString(),
      }),
    });
    if (response.status === 409 && retryConflict) {
      const remotePayload = await readJson(await authorizedFetch(SAVE_ENDPOINT));
      revision = Number(remotePayload.revision || 0);
      const local = latestLocal();
      const merged = mergeCampaignDocuments(local, remotePayload.campaign || local);
      applyMergedCampaign(merged, local);
      return upload(merged, false);
    }
    const payload = await readJson(response);
    revision = Number(payload.revision || revision);
    if (!pendingCampaign) status("synced", { revision, updatedAt: payload.updatedAt });
  }

  async function flush() {
    debounceTimer = null;
    if (stopped || restoring || flushing || !pendingCampaign) return flushing;
    const campaign = pendingCampaign;
    pendingCampaign = null;
    status("syncing", { revision });
    flushing = upload(campaign)
      .catch((error) => {
        pendingCampaign ??= campaign;
        unavailable(error);
      })
      .finally(() => {
        flushing = null;
        // A newer save's debounce can expire during an outstanding PUT.
        // Only drain that newer save. Keep a failed snapshot for reconnect.
        if (!stopped && !debounceTimer && pendingCampaign && pendingCampaign !== campaign) void flush();
      });
    return flushing;
  }

  function scheduleUpload(campaign) {
    if (stopped || localOnly) return;
    pendingCampaign = sanitizeCampaign(campaign);
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(flush, SYNC_DEBOUNCE_MS);
  }

  async function restore() {
    status("connecting");
    try {
      const remotePayload = await readJson(await authorizedFetch(SAVE_ENDPOINT));
      if (stopped) return;
      revision = Number(remotePayload.revision || 0);
      const local = latestLocal();
      const merged = remotePayload.campaign ? mergeCampaignDocuments(local, remotePayload.campaign) : local;
      applyMergedCampaign(merged, local);
      if (merged.slots.some(Boolean) && !sameDocument(merged, remotePayload.campaign)) {
        status("syncing", { revision });
        scheduleUpload(merged);
      } else {
        pendingCampaign = null;
        status("synced", { revision, updatedAt: remotePayload.updatedAt });
      }
    } catch (error) {
      unavailable(error);
    }
  }

  function initialize() {
    if (stopped || localOnly || restoring || flushing) return;
    if (!identity && !loadCampaign(storage).slots.some(Boolean)) {
      // A new visitor has nothing to restore. Create the guest on first save.
      status("local");
      return;
    }
    restoring = restore().finally(() => { restoring = null; });
  }

  const handleSaved = (event) => scheduleUpload(event.detail?.campaign || loadCampaign(storage));
  const handleOnline = () => initialize();
  const flushSoon = () => {
    if (!debounceTimer || !pendingCampaign) return;
    clearTimeout(debounceTimer);
    void flush();
  };
  const handleVisibility = () => {
    if (globalThis.document?.hidden) flushSoon();
  };
  globalThis.addEventListener(CAMPAIGN_SAVE_EVENT, handleSaved);
  globalThis.addEventListener("online", handleOnline);
  globalThis.addEventListener("pagehide", flushSoon);
  globalThis.document?.addEventListener("visibilitychange", handleVisibility);
  void initialize();

  return () => {
    stopped = true;
    clearTimeout(debounceTimer);
    clearTimeout(retryTimer);
    globalThis.removeEventListener(CAMPAIGN_SAVE_EVENT, handleSaved);
    globalThis.removeEventListener("online", handleOnline);
    globalThis.removeEventListener("pagehide", flushSoon);
    globalThis.document?.removeEventListener("visibilitychange", handleVisibility);
  };
}
