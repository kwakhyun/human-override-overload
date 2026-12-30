// Exercise failure cases only on the local preview, in an isolated browser.
import { launchQaBrowser } from './qa-browser.mjs';
import { CAMPAIGN_SAVE_KEY } from '../src/game/save/campaignSave.js';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const dir = fileURLToPath(new URL('../qa/journey/recovery/', import.meta.url));
await mkdir(dir, { recursive: true });
const browser = await launchQaBrowser();
const page = await browser.newPage({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, locale: 'ko-KR' });
const errors = [];
const tap = selector => page.locator(selector).first().tap();
const visible = selector => page.locator(selector).first().waitFor({ timeout: 20000 });
const shot = name => page.screenshot({ path: dir + name + '.jpg', quality: 88 });
let campaign, revision = 0, sessions = 0, failTexture = false;
const gate = Promise.withResolvers();
page.setDefaultTimeout(10000);
page.on('pageerror', e => errors.push(e.message));
try {
  await page.route('**/api/v1/**', async route => {
    const req = route.request();
    if (req.method() === 'POST') {
      sessions++;
      return route.fulfill({ json: { profile: { id: 'fixture' }, token: 'fixture' } });
    }
    if (req.method() === 'GET') await gate.promise;
    if (req.method() === 'PUT') {
      assert.equal(req.postDataJSON().expectedRevision, revision);
      campaign = req.postDataJSON().campaign;
      revision++;
    }
    return route.fulfill({ json: { revision, campaign } });
  });
  await page.route(/\.(png|webp)(\?|$)/i, route => {
    const req = route.request();
    if (failTexture && req.resourceType() === 'xhr' && (failTexture === true || failTexture === req.url())) {
      console.log('interrupt', new URL(req.url()).pathname);
      failTexture = req.url();
      return route.abort('failed');
    }
    return route.continue();
  });
  await page.addInitScript(key => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key && !sessionStorage.getItem('qaDenied')) {
        sessionStorage.setItem('qaDenied', 'true');
        throw new DOMException('Full', 'QuotaExceededError');
      }
      return write.call(this, name, value);
    };
  }, CAMPAIGN_SAVE_KEY);
  await page.goto('http://127.0.0.1:4175/', { waitUntil: 'domcontentloaded' });
  await tap('.intro-start');
  assert.equal(sessions, 0);
  await tap('.save-slot-card.is-empty');
  await visible('.story-exit');
  await visible('.campaign-write-warning');
  await shot('denied');
  await tap('.campaign-write-warning button');
  await page.locator('.campaign-write-warning').waitFor({ state: 'hidden' });
  await tap('.story-exit');
  await visible('.home-base-screen');
  await page.waitForTimeout(1300);
  assert.equal(sessions, 1);
  assert.ok(campaign?.slots[0]?.homeBaseUnlocked);
  const savedRevision = revision;
  console.log('local write retry OK');
  await page.evaluate(key => localStorage.removeItem(key), CAMPAIGN_SAVE_KEY);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await tap('.intro-start');
  await visible('.save-slot-card:disabled');
  await page.keyboard.press('1');
  await shot('pending');
  assert.equal(await page.locator('.save-slot-card:disabled').count(), 3);
  gate.resolve();
  await tap('.save-slot-card.has-data');
  await visible('.home-base-screen');
  await page.waitForTimeout(1000);
  assert.equal(revision, savedRevision);
  assert.equal(sessions, 1);
  console.log('cloud-only restore, no duplicate upload OK');
  await tap('.base-defense-action');
  await visible('.defense-stage-card');
  failTexture = true;
  await tap('.defense-stage-card');
  await visible('.battle-load-failure');
  await shot('defense');
  failTexture = false;
  await tap('.battle-load-failure [data-dialog-initial-focus]');
  await tap('.defense-guide-skip');
  await tap('[data-defense-tower="pulseSentry"]');
  await tap('[data-defense-wave]');
  await visible('[data-defense-wave][aria-label*="일시 정지"]');
  await shot('wave');
  console.log('defense retry, build and launch OK');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await tap('.echo-entry');
  await visible('.echo-deploy .echo-launch');
  failTexture = true;
  await tap('.echo-deploy .echo-launch');
  await visible('.battle-load-failure');
  await shot('echo');
  failTexture = false;
  await tap('.battle-load-failure [data-dialog-initial-focus]');
  await visible('.combat-runtime-shell.is-live canvas');
  assert.equal(await page.locator('.phaser-host > canvas:not([data-regional-terrain])').count(), 1);
  await tap('[data-combat-ability="sonarBeacon"]');
  await visible('[data-combat-ability="sonarBeacon"][data-skill-state="cooling"]');
  await shot('echo-live');
  console.log('echo retry OK');
  assert.deepEqual(errors, []);
} catch (error) {
  await shot('error');
  console.log((await page.locator('body').innerText()).slice(0, 450), errors);
  throw error;
} finally {
  gate.resolve();
  await browser.close();
}
