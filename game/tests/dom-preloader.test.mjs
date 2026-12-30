import assert from "node:assert/strict";
import test from "node:test";

test("DOM image warmup decodes each URL once and reports unique progress", async () => {
  const OriginalImage = globalThis.Image;
  let constructions = 0;
  let decodes = 0;

  class FakeImage {
    constructor() {
      constructions += 1;
    }

    async decode() {
      decodes += 1;
    }

    set src(value) {
      this.currentSrc = value;
      queueMicrotask(() => this.onload?.());
    }
  }

  globalThis.Image = FakeImage;
  try {
    const { preloadDomImage, preloadDomImages } = await import(`../src/game/assets/domPreloader.js?test=${Date.now()}`);
    const first = preloadDomImage("./asset-a.webp");
    const duplicate = preloadDomImage("./asset-a.webp");
    assert.equal(first, duplicate);
    await first;

    const progress = [];
    const result = await preloadDomImages(["./asset-a.webp", "./asset-b.webp", "./asset-b.webp"], (value) => progress.push(value));
    assert.deepEqual(result, { loaded: 2, failed: 0, total: 2 });
    assert.equal(constructions, 2);
    assert.equal(decodes, 2);
    assert.deepEqual(progress, [0, 0.5, 1]);
  } finally {
    if (OriginalImage === undefined) delete globalThis.Image;
    else globalThis.Image = OriginalImage;
  }
});

test("slow art releases navigation and failed URLs can load again", async t => {
  const original = globalThis.Image;
  let attempts = 0;
  t.after(() => { if (original) globalThis.Image = original; else delete globalThis.Image; });
  globalThis.Image = class {
    set src(_) {
      if (++attempts > 1) queueMicrotask(() => this.onload?.());
    }
  };
  const {waitForSurface, preloadDomImage} = await import(`../src/game/assets/domPreloader.js?stall=${Date.now()}`);
  t.mock.timers.enable({apis:["setTimeout"]});
  const progress = [];
  const opening = waitForSurface(["test.webp"], value => progress.push(value), 700);
  const pending = preloadDomImage("test.webp");
  t.mock.timers.tick(701);
  await opening;
  assert.equal(attempts,1);
  t.mock.timers.tick(8000);
  assert.equal((await pending).ok, false);
  assert.equal((await preloadDomImage("test.webp")).ok, true);
  assert.equal(attempts,2);
  assert.deepEqual(progress,[0]);
});

test("DOM image warmup does not remain blocked by a hanging decode", async () => {
  const OriginalImage = globalThis.Image;

  class HangingDecodeImage {
    decode() {
      return new Promise(() => {});
    }

    set src(value) {
      this.currentSrc = value;
      queueMicrotask(() => this.onload?.());
    }
  }

  globalThis.Image = HangingDecodeImage;
  try {
    const { preloadDomImage } = await import(`../src/game/assets/domPreloader.js?hanging=${Date.now()}`);
    const startedAt = Date.now();
    const result = await preloadDomImage("./hanging-decode.webp");
    assert.equal(result.ok, true);
    assert.ok(Date.now() - startedAt < 1_500, "decode timeout must release navigation promptly");
  } finally {
    if (OriginalImage === undefined) delete globalThis.Image;
    else globalThis.Image = OriginalImage;
  }
});
