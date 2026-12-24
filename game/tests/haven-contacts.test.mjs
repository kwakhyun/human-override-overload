import assert from 'node:assert/strict';
import test from 'node:test';
import { BASE_NPCS } from '../src/game/content/campaign.js';
import { contactDialogue, contactStatus, stationFor } from '../src/ui/campaign/havenContacts.js';

test('the four hosts lead to distinct stations and expose real inventory and selected support', () => {
  const slot = {progression:{researchData:7,equipmentParts:21},flightOperations:{activePlanId:'lifeline-corridor'}};
  const stations = Object.keys(BASE_NPCS).map(id => stationFor(id));
  assert.equal(new Set(stations.map(s=>s.art)).size,4);
  assert.deepEqual(contactStatus('hana',slot),['연구 자료',7]);
  assert.deepEqual(contactStatus('ilya',slot),['장비 부품',21]);
  assert.deepEqual(contactStatus('lark',slot),['적용 중','긴급 보급 지원']);
  assert.deepEqual(contactStatus('lark',{flightOperations:{activePlanId:'missing'}}),['적용 중','선행 정찰 지원']);
  assert.equal(contactStatus('hana',{}).at(-1),0);
});

test('Hana reacts to the actual campaign milestone without leaking future plot or replacing Sera’s route alert', () => {
  const talk = (...completedRegionIds) => contactDialogue(BASE_NPCS.hana, {completedRegionIds}).join(' ');
  assert.doesNotMatch(talk(),/오답 엔진|소버린|방주/);
  assert.match(talk('wrong-engine-core'),/WRONG ENGINE/);
  assert.match(talk('wrong-engine-core','abyssal-archive'),/심해 기록고/);
  assert.match(talk('wrong-engine-core','eclipse-relay'),/호송 중/);
  assert.match(talk('wrong-engine-core','eclipse-relay','ark-transit'),/내린 승객/);
  assert.doesNotMatch(talk('wrong-engine-core','eclipse-relay','ark-transit','sovereign-throne'),/호송 중/);
  const alert = {...BASE_NPCS.lark,dialogue:BASE_NPCS.lark.milestoneDialogue};
  assert.equal(contactDialogue(alert,{}),BASE_NPCS.lark.milestoneDialogue);
  assert.match(contactDialogue(alert,{loadout:{characterId:'yuna'}})[0],/^유나,/);
  assert.match(alert.dialogue[0],/^이지스,/);
  assert.deepEqual(contactDialogue(null,{}),[]);
});
