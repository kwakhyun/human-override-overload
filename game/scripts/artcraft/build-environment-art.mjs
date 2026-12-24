#!/usr/bin/env node
// Rasterization wrapper only: all original vectors and authored coordinates stay private.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { GAME_ROOT, TOOLCHAIN, buildAbilityArt, checkAbilityArt, createJobs, sha256 } from './build-ability-art.mjs';

export const ENVIRONMENT_STYLES = Object.freeze(['transit', 'glass', 'archive', 'foundry', 'storm', 'gene', 'eclipse', 'ark', 'throne']);
export function environmentConfig(group) {
  const metal = group === 'metal';
  if (group !== 'metal' && group !== 'floors') throw new Error('Unknown environment group.');
  const source = 'reference/source-assets/overload/artcraft/environments';
  return { ...TOOLCHAIN, environmentPipelineSha256: sha256(readFileSync(fileURLToPath(import.meta.url))), abilityArt: { count: metal ? 1 : 9, width: metal ? 512 : 1024, height: metal ? 512 : 1024,
    maxPngBytes: 2 * 1024 * 1024, pngColorTypes: [2, 6], sourceDirectory: source, nativeDirectory: source + '/native',
    runtimeDirectory: 'public/assets/overload/artcraft/environments', provenancePath: source + '/provenance-' + group + '.json',
    reportPath: 'qa/artcraft-environments/' + group + '.json', stagingDirectory: 'tmp/artcraft-environments/' + group } };
}
export function environmentPaths(manifest) {
  if (!manifest?.floorByStyle || Object.keys(manifest.floorByStyle).length !== ENVIRONMENT_STYLES.length) throw new Error('Environment manifest must own all nine styles.');
  const floors = Object.fromEntries(ENVIRONMENT_STYLES.map(style => {
    const expected = './assets/overload/artcraft/environments/' + style + '-deck.png';
    if (manifest.floorByStyle[style] !== expected) throw new Error('Unexpected deck path for ' + style);
    return [style + '-deck', expected];
  }));
  if (manifest.metal !== './assets/overload/artcraft/environments/machined-metal.png') throw new Error('Unexpected machined metal path.');
  return { floors, metal: { 'machined-metal': manifest.metal } };
}
async function loadPaths() {
  const source = readFileSync(path.join(GAME_ROOT, 'src/game/assets/manifest.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
  const manifest = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
  return environmentPaths(manifest.ARTCRAFT_ENVIRONMENT_PATHS);
}
async function main(args) {
  let mode = 'build', cli;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--cli') { cli = args[++i]; if (!cli || cli.startsWith('--')) throw new Error('--cli requires a path.'); }
    else if (args[i] === '--check' || args[i] === '--dry-run') { if (mode !== 'build') throw new Error('Choose one mode.'); mode = args[i].slice(2); }
    else throw new Error('Unknown option: ' + args[i]);
  }
  const paths = await loadPaths(), results = [];
  for (const group of ['floors', 'metal']) {
    const config = environmentConfig(group), options = { root: GAME_ROOT, paths: paths[group], config, cli };
    if (mode === 'dry-run') results.push({ group, jobs: createJobs(GAME_ROOT, paths[group], config).map(({ id, sourcePath, nativePath, runtimePath }) => ({ id, sourcePath, nativePath, runtimePath })) });
    else if (mode === 'check') results.push({ group, ...await checkAbilityArt(options) });
    else results.push({ group, status: (await buildAbilityArt(options)).status });
  }
  console.log(JSON.stringify({ mode, results }, null, 2));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}
