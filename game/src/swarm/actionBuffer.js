// Buttons and keyboard edges use the same small grace period at the end of
// recovery. An edge can survive a HUD refresh, never a tag or scene change.
export const ACTION_BUFFER_SECONDS = .15;

export function takeAction(state, action, pressed, secondsLeft) {
  const buffer = state.bufferedActions;
  if (state.player.dead || state.player.stunTimer > 0 || state.expedition?.clearTransition) {
    delete buffer[action];
    return pressed;
  }
  if (pressed && secondsLeft > 0 && secondsLeft <= ACTION_BUFFER_SECONDS) {
    buffer[action] = state.time + ACTION_BUFFER_SECONDS;
    return false;
  }
  if (buffer[action] === undefined) return pressed;
  if (!pressed && secondsLeft > 0 && state.time <= buffer[action]) return false;
  delete buffer[action];
  return pressed || secondsLeft <= 0;
}
