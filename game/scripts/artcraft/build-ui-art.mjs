#!/usr/bin/env node
// Reuses the pinned, transactional VectorCraft exporter; artwork stays private.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { GAME_ROOT, TOOLCHAIN, buildAbilityArt, checkAbilityArt, createJobs, inside, sha256, validateSource } from './build-ability-art.mjs';

const PLATES = Object.freeze([
  { key: 'panelGrain', id: 'panel-grain', width: 512, height: 512 },
  { key: 'commandFrame', id: 'command-frame', width: 768, height: 512 },
  { key: 'actionRail', id: 'action-rail', width: 768, height: 160 },
]);
const provenancePath = 'reference/source-assets/overload/artcraft/ui/provenance.json';
const scriptHash = () => sha256(readFileSync(fileURLToPath(import.meta.url)));
const configFor = plate => ({
  ...TOOLCHAIN,
  abilityArt: {
    count: 1, width: plate.width, height: plate.height, maxPngBytes: 196608,
    sourceDirectory: 'reference/source-assets/overload/artcraft/ui',
    nativeDirectory: 'reference/source-assets/overload/artcraft/ui/native',
    runtimeDirectory: 'public/assets/overload/artcraft/ui',
    provenancePath: `reference/source-assets/overload/artcraft/ui/${plate.id}.provenance.json`,
    reportPath: `qa/artcraft-ui-art/${plate.id}.json`,
    stagingDirectory: 'tmp/artcraft-ui',
  },
});
async function loadPaths() {
  const source = readFileSync(inside(GAME_ROOT, 'src/game/assets/manifest.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
  const manifest = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
  const paths = manifest.ARTCRAFT_UI_PATHS;
  if (!paths || Object.keys(paths).length !== PLATES.length) throw new Error('ARTCRAFT_UI_PATHS must own exactly three UI plates.');
  for (const plate of PLATES) createJobs(GAME_ROOT, { [plate.id]: paths[plate.key] }, configFor(plate));
  return paths;
}
async function main(args) {
  let mode = 'build', cli;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--cli') { cli = args[++index]; if (!cli || cli.startsWith('--')) throw new Error('--cli requires a path'); }
    else if (arg === '--check' || arg === '--dry-run') { if (mode !== 'build') throw new Error('Choose one mode'); mode = arg.slice(2); }
    else if (arg === '--help') { console.log('node scripts/artcraft/build-ui-art.mjs [--cli PATH] [--check | --dry-run]'); return; }
    else throw new Error('Unknown option: ' + arg);
  }
  const paths = await loadPaths();
  if (mode === 'dry-run') {
    console.log(JSON.stringify({ mode, plates: PLATES.map(plate => ({ ...plate, jobs: createJobs(GAME_ROOT, { [plate.id]: paths[plate.key] }, configFor(plate)) })) }, null, 2));
    return;
  }
  if (mode === 'check') {
    const checkpoint = JSON.parse(readFileSync(inside(GAME_ROOT, provenancePath), 'utf8'));
    if (checkpoint.schemaVersion !== 1 || checkpoint.pipelineSha256 !== scriptHash() || checkpoint.plates?.length !== PLATES.length) throw new Error('UI pipeline changed; regenerate ArtCraft UI art.');
    for (const plate of PLATES) {
      const config = configFor(plate);
      await checkAbilityArt({ paths: { [plate.id]: paths[plate.key] }, config });
      const actual = sha256(readFileSync(inside(GAME_ROOT, config.abilityArt.provenancePath)));
      if (checkpoint.plates.find(item => item.key === plate.key)?.provenanceSha256 !== actual) throw new Error(plate.id + ': combined provenance differs');
    }
    console.log(JSON.stringify({ status: 'passed', count: PLATES.length, cliRequired: false }));
    return;
  }
  // Preflight every input before any plate is published. Each native/PNG pair is
  // transactionally published by the shared exporter, with rollback backups.
  const jobs = PLATES.flatMap(plate => createJobs(GAME_ROOT, { [plate.id]: paths[plate.key] }, configFor(plate)));
  for (const job of jobs) validateSource(readFileSync(job.source), job.id, configFor(PLATES.find(plate => plate.id === job.id)));
  const checkpoint = { schemaVersion: 1, pipelineSha256: scriptHash(), tool: { name: 'VectorCraft', version: TOOLCHAIN.vectorcraft.version }, plates: [] };
  for (const plate of PLATES) {
    const config = configFor(plate);
    const report = await buildAbilityArt({ cli, paths: { [plate.id]: paths[plate.key] }, config });
    checkpoint.plates.push({ ...plate, provenancePath: config.abilityArt.provenancePath, provenanceSha256: sha256(readFileSync(inside(GAME_ROOT, config.abilityArt.provenancePath))), runtime: report.assets[0].runtime });
  }
  writeFileSync(inside(GAME_ROOT, provenancePath), JSON.stringify(checkpoint, null, 2) + '\n');
  console.log(JSON.stringify({ status: 'passed', count: PLATES.length, bytes: checkpoint.plates.reduce((sum, plate) => sum + plate.runtime.bytes, 0), provenancePath }));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });

