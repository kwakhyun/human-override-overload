// Slide the stick centre after reaching the rim. A long drag should still
// need only one radius of travel to steer back through neutral.
export function steerStick(startX,startY,x,y,radius,deadzone) {
  const dx=x-startX, dy=y-startY;
  const length=Math.hypot(dx,dy);
  const travel=Math.min(length,radius);
  const unitX=length ? dx/length : 0, unitY=length ? dy/length : 0;
  return {
    startX:x-unitX*travel, startY:y-unitY*travel,
    knobX:unitX*travel, knobY:unitY*travel, unitX, unitY,
    activeMagnitude:Math.max(0,(travel/radius-deadzone)/(1-deadzone)),
  };
}

// Touch must fire on contact, including a non-primary thumb. Browsers may
// later send a synthetic mouse click after a cooldown or tutorial advances.
export function combatPress(activate) {
  return {
    onPointerDown(event) {
      if (event.pointerType !== 'touch') return;
      event.preventDefault();
      event.currentTarget.dataset.lastTouch=String(event.timeStamp);
      activate();
    },
    onClick(event) {
      const time=Number(event.currentTarget.dataset.lastTouch);
      if (event.detail && (event.nativeEvent?.pointerType==='touch' ||
        (Number.isFinite(time) && event.timeStamp-time<800 && !event.nativeEvent?.pointerType))) return;
      activate();
    },
  };
}

const key='overload.touch-controls.v1';
export function readTouchControls() {
  let saved;
  try { saved=JSON.parse(localStorage.getItem(key)); } catch { /* ephemeral settings */ }
  return {hand:saved?.hand==='left'?'left':'right',quickDash:saved?.quickDash!==false};
}
export function storeTouchControls(next) {
  try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* keep the active run usable */ }
}
