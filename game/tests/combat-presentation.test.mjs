import assert from "node:assert/strict";
import test from "node:test";
import { PLAYABLE_CHARACTERS } from "../src/game/content/characters.js";
import { resolveCharacterDialogueLine } from "../src/game/content/characterDialogue.js";

import {
  SCENARIO_SCRIPT,
  localizeBossName,
  localizeObjective,
  localizeSpeakerName,
  resolveEventSound,
  resolveNarrativePortrait,
} from "../src/ui/combat/combatPresentation.js";

test("combat presentation localizes authored HUD identifiers without touching simulation state", () => {
  assert.equal(localizeBossName("MIRROR TYRANT"), "거울 폭군 · MIRROR TYRANT");
  assert.equal(localizeSpeakerName("LARK"), "세라");
  assert.equal(
    localizeObjective("PURGE ALL HOSTILES", { enemiesRemaining: 3, expedition: {} }),
    "남은 적 3기 처치",
  );
  assert.equal(
    localizeObjective("ADVANCE", { expedition: { clearTransition: { phase: "panic" } } }),
    "소버린 비상 신호 · 추론핵 추격",
  );
});

test("all five leads answer every combat cue under their own name, including the two lines at Moss's door", () => {
  const answers = Object.values(PLAYABLE_CHARACTERS);
  assert.equal(answers.length, 5);
  let leadCues = 0;
  for (const [beat, lines] of Object.entries(SCENARIO_SCRIPT)) {
    for (const [index, source] of lines.entries()) {
      const cue = beat + "/" + index;
      const leadLine = source.speaker === "AEGIS";
      const replies = new Set();
      if (leadLine) leadCues++;
      for (const lead of answers) {
        const line = resolveCharacterDialogueLine(source, beat, index, lead.id);
        assert.equal(line.speaker, leadLine ? lead.name : source.speaker, cue);
        assert.ok(line.text.trim(), cue);
        if (leadLine) {
          replies.add(line.text);
          if (lead.id === "nox") assert.match(line.text, /(?:니다|시오|니까|군요|지요|습니다|십시오)[.!?]$/, cue);
          if (lead.id === "yuna") assert.match(line.text, /(?:요|죠|니다)[.!?]$/, cue);
        } else if (source.text.includes("이지스")) {
          assert.ok(line.text.includes(lead.koreanName), cue);
          if (lead.id !== "aegis") assert.ok(!line.text.includes("이지스"), cue);
        } else {
          assert.equal(line.text, source.text, cue);
        }
      }
      if (leadLine) assert.equal(replies.size, answers.length, cue);
    }
  }
  assert.ok(leadCues >= 23);
  assert.equal(SCENARIO_SCRIPT["moss-trace"].filter(line => line.speaker === "AEGIS").length, 2);
});

test("combat presentation resolves character portraits and event sounds from declarative mappings", () => {
  assert.deepEqual(
    resolveNarrativePortrait("MIKA", { mikaPortrait: { src: "/mika.webp" } }, null, 1),
    {
      assetKey: "mikaPortrait",
      variant: "mika",
      alt: "미카 상반신 일러스트",
      source: "/mika.webp",
      mode: "standalone",
    },
  );
  assert.equal(resolveEventSound({ type: "shot", kind: "vesperVectorNeedle" }), "rail");
  assert.equal(resolveEventSound({ type: "bossPatternFire", pattern: "depthCollapse" }), "emp");
});
