// Start Vite first. Uses isolated browser saves and never contacts the cloud.
// The scene accessor is injected only into this browser's Vite response.
// This checks transitions and persistence, not encounter balance.
import assert from "node:assert/strict";
import { launchQaBrowser } from "../scripts/qa-browser.mjs";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  CAMPAIGN_SAVE_KEY, createCampaignSlot, createEmptyCampaign, consumeCampaignPostVictoryStep,
} from "../src/game/save/campaignSave.js";

const root = process.env.LAST_ECHO_QA_URL || "http://127.0.0.1:4174";
const output = new URL("../qa/last-echo/", import.meta.url);
await mkdir(output, { recursive: true });
const browser = await launchQaBrowser();
const errors = [];

async function capture(page, label) {
  await page.evaluate(() => Promise.all([...document.images].map(img => img.decode().catch(() => {}))));
  await page.screenshot({ path: fileURLToPath(new URL(label + ".png", output)) });
  const geometry = await page.locator(".last-echo").evaluate(el => ({
    width: el.clientWidth, content: el.scrollWidth, height: el.clientHeight, overflow: el.scrollHeight - el.clientHeight,
    broken: [...el.querySelectorAll("img")].filter(i => !i.naturalWidth).map(i => i.src),
  }));
  console.log(label, geometry);
  assert.equal(geometry.content, geometry.width);
  assert.deepEqual(geometry.broken, []);
}

async function run(guest) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" });
  await context.route("**/api/**", route => route.fulfill({ status: 503, body: "{}" }));
  await context.route("**/OverloadScene.ts*", async route => {
    const response = await route.fetch();
    const source = await response.text();
    const hook = "this.gameInput = createSwarmInput();";
    assert.ok(source.includes(hook));
    await route.fulfill({ response, body: source.replace(hook, hook + " window.__echoTestScene = this;") });
  });
  if (!guest) {
    const campaign = consumeCampaignPostVictoryStep(createCampaignSlot(createEmptyCampaign(), "slot-1"), "slot-1", "prologue");
    await context.addInitScript(({ key, campaign }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(campaign));
    }, { key: CAMPAIGN_SAVE_KEY, campaign });
  }
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on("pageerror", error => { errors.push(error.message); console.log(error.message); });
  const label = guest ? "guest" : "slot";
  try {
    await page.goto(root);
    await page.locator(".echo-entry").waitFor();
    if (!guest) {
      await page.locator(".intro-start").click();
      await page.locator(".save-slot-card").first().click();
      await page.locator(".home-base-screen").waitFor();
    }
    await page.locator(".echo-entry").click();
    await page.locator(".last-echo").waitFor();
    assert.equal(await page.locator(".echo-members b").innerText(), "유나 · 이지스");
    if (guest) {
      for (const [name,width,height] of [["desktop",1366,768],["portrait",390,844],["small",320,568],["landscape",844,390],["tablet",768,1024]]) {
        await page.setViewportSize({width,height});
        await capture(page, name);
      }
      await page.setViewportSize({width:1366,height:768});
      await page.getByRole("button",{name:"다음 분대"}).click();
      await page.getByRole("button",{name:"이전 분대"}).click();
      await page.locator(".echo-record").click();
      await page.keyboard.press("Escape");
      await page.locator(".echo-dialog").waitFor({state:"hidden"});
      if (process.env.LAST_ECHO_LAYOUT_ONLY) return;
    }
    for (let stage = 1; stage <= 3; stage++) {
      const hard = !guest || stage === 2;
      await page.locator(hard ? ".echo-route[data-risk=high]" : ".echo-route[data-risk=normal]").click();
      await capture(page, label + "-" + stage);
      await page.locator(".echo-deploy .echo-launch").click();
      await page.locator(".combat-runtime-shell.is-live .route-objective").waitFor({timeout:60000});
      await page.waitForFunction(() => window.__echoTestScene?.state.time > 0);
      assert.equal(await page.evaluate(() => window.__echoTestScene.state.player.characterId), "yuna");
      assert.match(await page.locator(".route-objective").innerText(), new RegExp("잔향 구조전.*" + stage + " / 3"));
      if (stage === 1) {
        await page.keyboard.press("Escape");
        await page.locator(".expedition-pause").waitFor();
        await page.locator(".pause-resume").click();
      }
      // Clear the wave in isolation. Let the real transition run, then
      // deliver a lethal lightning hit through the real support skill.
      const id = await page.evaluate(() => {
        const s = window.__echoTestScene.state;
        if (s.levelupPending) window.__echoTestScene.chooseReward(s.rewardOptions[0].id);
        s.enemies.length = 0;
        s.spawnedEnemies = s.killedEnemies = s.stats.kills = s.enemyBudget;
        s.levelFlow.nextOfferAt = Infinity;
        return s.signalRun;
      });
      assert.equal(id, stage * 2 - (hard ? 0 : 1));
      await page.waitForFunction(() => window.__echoTestScene.state.boss.active);
      await page.evaluate(() => {
        const s = window.__echoTestScene.state;
        s.boss.hp = 1;
        s.build.skills.chain = 3;
        s.support.chainCooldown = 0;
      });
      await page.locator(".last-echo").waitFor();
      if (stage === 1) {
        await page.keyboard.press("Escape");
        await page.locator(".echo-dialog").waitFor();
        await page.keyboard.press("Escape");
      }
    }
    await capture(page,label + "-result");
    assert.equal(await page.locator(".echo-console h1").innerText(), guest ? "세 번의 노크" : "고래의 노래");
    await page.locator(".echo-record").click();
    await page.locator(".echo-dialog").waitFor();
    await capture(page,label + "-log");
    const record = await page.evaluate(({campaignKey,guest}) => {
      if (guest) return JSON.parse(localStorage.getItem("human-override.last-echo.v1.guest"));
      return JSON.parse(localStorage.getItem(campaignKey)).slots[0].echoRecord;
    }, {campaignKey:CAMPAIGN_SAVE_KEY,guest});
    assert.equal(record.clears, 1);
    assert.equal(record.endingMask, guest ? 1 : 4);
    assert.ok(record.bestScore > 0 && record.bestTime > 0);
    await page.keyboard.press("Escape");
    await page.locator(".echo-result .echo-secondary").click();
    if (!guest) {
      await page.locator(".story-screen").waitFor();
      assert.equal(await page.locator(".story-screen h1").innerText(), "줄의 이쪽 끝");
      await page.locator(".story-exit").click();
      await page.locator(".yuna-welcome .yuna-keep").click();
    }
    await page.locator(guest ? ".intro-start" : ".home-base-screen").waitFor();
    console.log(label, record);
  } catch (error) {
    console.error(await page.locator("body").innerText().catch(() => ""));
    await page.screenshot({path:fileURLToPath(new URL(label + "-failure.png",output))});
    throw error;
  } finally {
    await context.close();
  }
}
try {
  await run(true);
  if (!process.env.LAST_ECHO_LAYOUT_ONLY) await run(false);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
