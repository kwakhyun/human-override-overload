import {test} from 'node:test';
import assert from 'node:assert/strict';
import {steerStick,combatPress,readTouchControls,storeTouchControls} from '../src/ui/combat/touchControl.js';
import {detectMobileRuntime} from '../src/platform/mobileRuntime.ts';

test('small drift stays still and a long drag slides the centre for rapid turns',()=>{
  assert.equal(steerStick(0,0,3,0,42,.1).activeMagnitude,0);
  const right=steerStick(0,0,180,0,42,.1);
  assert.equal(right.activeMagnitude,1);
  assert.equal(right.startX,138);
  assert.equal(right.knobX,42);
  const left=steerStick(right.startX,right.startY,128,0,42,.1);
  assert.equal(left.unitX,-1);
  assert.ok(left.activeMagnitude>0 && left.activeMagnitude<1);
  const diagonal=steerStick(0,0,300,400,42,.1);
  assert.equal(diagonal.activeMagnitude,1);
  assert.equal(Math.hypot(diagonal.knobX,diagonal.knobY),42);
  assert.equal(Math.hypot(diagonal.unitX,diagonal.unitY),1);
});

test('a second finger fires once on contact, without losing keyboard and mouse clicks',()=>{
  let presses=0;
  const handlers=combatPress(()=>presses++);
  const currentTarget={dataset:{}};
  const finger={currentTarget,timeStamp:120,isPrimary:false,pointerType:'touch',preventDefault(){}};
  handlers.onPointerDown(finger);
  assert.equal(presses,1);
  handlers.onClick({currentTarget,detail:1,timeStamp:165,nativeEvent:{}});
  handlers.onClick({currentTarget,detail:1,timeStamp:1600,nativeEvent:{pointerType:'touch'}});
  assert.equal(presses,1);
  handlers.onPointerDown({...finger,pointerType:'mouse'});
  handlers.onClick({currentTarget,detail:1,timeStamp:380,nativeEvent:{pointerType:'mouse'}});
  handlers.onClick({currentTarget,detail:0,timeStamp:455});
  assert.equal(presses,3);
});

test('touch preferences survive re-entry and unavailable storage has safe defaults',()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const values=new Map();
  const set=storage=>Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage});
  try {
    set({getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)});
    const options={quickDash:false,hand:'left'};
    storeTouchControls(options);
    assert.deepEqual(readTouchControls(),options);
    storeTouchControls({hand:'unknown',quickDash:'false'});
    assert.deepEqual(readTouchControls(),{hand:'right',quickDash:true});
    set(null);
    storeTouchControls(options);
    assert.deepEqual(readTouchControls(),{hand:'right',quickDash:true});
  } finally {
    if(original) Object.defineProperty(globalThis,'localStorage',original);
    else delete globalThis.localStorage;
  }
});

test('both orientations keep auto aim on phones, while a primary mouse retains aiming',()=>{
  const profile=(pointer,portrait,points)=>detectMobileRuntime({
    navigator:{maxTouchPoints:points},
    matchMedia:query=>({matches:query==='(pointer: '+pointer+')'||(portrait && query==='(orientation: portrait)')}),
  });
  for(const portrait of [true,false]){
    const phone=profile('coarse',portrait,5);
    assert.equal(phone.autoAim,true);
    assert.equal(phone.portrait,portrait);
    assert.equal(profile('fine',portrait,10).autoAim,false);
    assert.equal(profile('fine',portrait,0).touchOptimized,false);
  }
});
