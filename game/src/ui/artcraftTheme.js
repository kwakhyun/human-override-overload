import { ARTCRAFT_UI_PATHS } from '../game/assets/manifest.ts';

// DOM-only decorative assets share manifest ownership and keep every existing
// panel usable if the optional background image fails to load.
export function applyArtcraftTheme(root = document.documentElement) {
  const variables = {
    '--artcraft-panel-grain': ARTCRAFT_UI_PATHS.panelGrain,
    '--artcraft-command-frame': ARTCRAFT_UI_PATHS.commandFrame,
    '--artcraft-action-rail': ARTCRAFT_UI_PATHS.actionRail,
  };
  for (const [name, source] of Object.entries(variables)) {
    root.style.setProperty(name, `url(${JSON.stringify(source)})`);
  }
}
