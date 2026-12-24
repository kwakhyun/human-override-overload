import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { HOME_BASE, getCampaignRegions, getRegionClusters } from "../src/game/content/campaign.js";
import { DEFENSE_STAGES } from "../src/defense/content.js";

const file = path => readFile(new URL("../" + path, import.meta.url));

test("the world, every region and each defense front use their own published illustration", async () => {
  const catalog = {
    "nightjar-operations": [
      HOME_BASE.assets.airshipConsole.path,
      ...getRegionClusters().map(cluster => cluster.previewPath),
      ...getCampaignRegions().map(region => region.assets.dom.thumbnail.path),
    ],
    "defense-fronts": DEFENSE_STAGES.map(stage => stage.previewPath),
  };

  const seen = new Map();
  for (const [name, routes] of Object.entries(catalog)) {
    const { images } = JSON.parse(await file("docs/art/" + name + ".json"));
    assert.deepEqual(
      routes.map(route => route.replace(/^\.\//, "public/")).sort(),
      images.map(image => image.path).sort(),
      name,
    );
    for (const { path } of images) {
      const bytes = await file(path);
      assert.equal(bytes.toString("ascii", 0, 4), "RIFF", path);
      assert.equal(bytes.toString("ascii", 8, 12), "WEBP", path);
      assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, path);
      const hash = createHash("sha256").update(bytes).digest("hex");
      assert.ok(!seen.has(hash), path + " duplicates " + seen.get(hash));
      seen.set(hash, path);
    }
  }
});
