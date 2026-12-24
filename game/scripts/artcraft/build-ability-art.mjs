#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const GAME_ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const TOOLCHAIN = JSON.parse(readFileSync(new URL('./toolchain.json', import.meta.url), 'utf8'));
const slash = value => value.replaceAll('\\', '/');
export const sha256 = data => createHash('sha256').update(data).digest('hex');
const fileHash = file => sha256(readFileSync(file));
const json = value => JSON.stringify(value, null, 2) + '\n';

// Check both spelling and existing parents, including Windows junctions.
export function inside(root, relative) {
  if (typeof relative !== 'string' || !relative || relative.includes('\\') || path.isAbsolute(relative)
    || path.win32.isAbsolute(relative) || relative.split('/').some(part => !part || part === '.' || part === '..' || part.includes(':'))) {
    throw new Error('Unsafe asset path: ' + relative);
  }
  const absoluteRoot = realpathSync(root), target = path.resolve(absoluteRoot, relative);
  let existing = target;
  while (!existsSync(existing)) existing = path.dirname(existing);
  const offset = path.relative(absoluteRoot, realpathSync(existing));
  if (offset === '..' || offset.startsWith('..' + path.sep) || path.isAbsolute(offset)) throw new Error('Asset path escapes project: ' + relative);
  return target;
}

export async function loadAbilityPaths(root = GAME_ROOT) {
  // Match scripts/lib/runtime-assets.mjs: evaluate the manifest, including computed paths.
  const source = readFileSync(inside(root, 'src/game/assets/manifest.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
  const manifest = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
  return manifest.ABILITY_ICON_PATHS;
}

export function createJobs(root, paths, config = TOOLCHAIN) {
  const art = config.abilityArt;
  if (!paths || Array.isArray(paths) || typeof paths !== 'object' || Object.keys(paths).length !== art.count) {
    throw new Error('ABILITY_ICON_PATHS must contain exactly ' + art.count + ' abilities.');
  }
  const filenames = new Set();
  return Object.entries(paths).sort(([a], [b]) => a.localeCompare(b, 'en')).map(([id, runtime]) => {
    if (!/^[a-zA-Z][a-zA-Z0-9-]{0,63}$/.test(id) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(id)) throw new Error('Unsafe ability id: ' + id);
    if (filenames.has(id.toLowerCase())) throw new Error('Duplicate ability filename: ' + id);
    filenames.add(id.toLowerCase());
    const expected = './' + art.runtimeDirectory.replace(/^public\//, '') + '/' + id + '.png';
    if (runtime !== expected) throw new Error('Unexpected runtime path for ' + id + ': expected ' + expected);
    const sourcePath = art.sourceDirectory + '/' + id + '.svg';
    const nativePath = art.nativeDirectory + '/' + id + '.vectorcraft';
    const runtimePath = art.runtimeDirectory + '/' + id + '.png';
    return { id, sourcePath, nativePath, runtimePath, source: inside(root, sourcePath), native: inside(root, nativePath), runtime: inside(root, runtimePath) };
  });
}

export function validateSource(bytes, id, config = TOOLCHAIN) {
  if (!bytes.length || bytes.length > 256 * 1024) throw new Error(id + ': SVG source size is invalid.');
  const source = bytes.toString('utf8'), svg = source.match(/<svg\b([^>]*)>/i)?.[1];
  const dimension = name => svg?.match(new RegExp('\\b' + name + '\\s*=\\s*["\\x27]([0-9.]+)(?:px)?["\\x27]', 'i'))?.[1];
  if (!svg || Number(dimension('width')) !== config.abilityArt.width || Number(dimension('height')) !== config.abilityArt.height) {
    throw new Error(id + ': SVG must declare ' + config.abilityArt.width + 'x' + config.abilityArt.height + '.');
  }
  const externalLink = /(?:href)\s*=\s*["'](?!#)/i.test(source);
  const externalUrl = [...source.matchAll(/url\(([^)]*)\)/gi)].some(match => !match[1].trim().replace(/^["']|["']$/g, '').startsWith('#'));
  if (/<!DOCTYPE|<!ENTITY|<(?:script|image|foreignObject)\b|\bon\w+\s*=/i.test(source) || externalLink || externalUrl) {
    throw new Error(id + ': SVG must be self-contained vector artwork without external resources or scripts.');
  }
}

export function inspectPng(bytes, config = TOOLCHAIN) {
  const art = config.abilityArt;
  if (bytes.length < 64 || bytes.length > art.maxPngBytes || !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    || bytes.readUInt32BE(8) !== 13 || bytes.toString('ascii', 12, 16) !== 'IHDR') throw new Error('Invalid PNG header or file size.');
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  if (width !== art.width || height !== art.height || bytes[24] !== 8 || !(art.pngColorTypes || [6]).includes(bytes[25])) throw new Error('Expected ' + art.width + 'x' + art.height + ' 8-bit RGBA PNG.');
  let position = 8, hasData = false, complete = false;
  while (position + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(position), type = bytes.toString('ascii', position + 4, position + 8);
    if (position + length + 12 > bytes.length) throw new Error('Truncated PNG chunk.');
    if (type === 'IDAT' && length > 0) hasData = true;
    position += length + 12;
    if (type === 'IEND') { complete = length === 0 && position === bytes.length; break; }
  }
  if (!hasData || !complete) throw new Error('PNG is missing complete image data.');
  return { width, height, bytes: bytes.length, sha256: sha256(bytes) };
}

export function parseCliOutput(result) {
  if (result.error || result.signal || result.status !== 0) throw new Error('VectorCraft failed: ' + (result.error?.message || result.stderr || result.signal || 'exit ' + result.status));
  const stderr = String(result.stderr || '').trim();
  if (stderr) throw new Error('VectorCraft stderr must be reviewed: ' + stderr);
  const rows = String(result.stdout || '').split(/\r?\n/).filter(line => line.trim()).map(line => {
    try { return JSON.parse(line); } catch { throw new Error('VectorCraft returned non-JSON output: ' + line.slice(0, 200)); }
  });
  if (rows.length !== 3 || rows[0]?.step !== 'open' || rows[1]?.step !== 'export' || rows[2]?.step !== 'export') throw new Error('VectorCraft did not report one open and two exports.');
  function visit(value, location = 'result') {
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      if ((/warning|error/i.test(key) && child != null && child !== false && child !== '' && !(Array.isArray(child) && !child.length))
        || ((key === 'ok' || key === 'success') && child === false)) throw new Error('VectorCraft ' + location + '.' + key + ': ' + JSON.stringify(child));
      visit(child, location + '.' + key);
    }
  }
  rows.forEach(row => visit(row));
  return rows;
}

export function resolveCli(root, cli, config = TOOLCHAIN) {
  const pin = config.vectorcraft.windowsX64;
  const candidate = path.resolve(cli || process.env.VECTORCRAFT_CLI || path.join(root, '..', '.codex-tools', 'artcraft', pin.directory, pin.executable));
  if (!existsSync(candidate) || !statSync(candidate).isFile()) throw new Error('VectorCraft CLI missing: ' + candidate + '. Run scripts/artcraft/install-vectorcraft.ps1 or pass --cli PATH.');
  const hash = fileHash(candidate);
  if (hash !== pin.executableSha256) throw new Error('VectorCraft executable does not match the pinned Windows x64 release. Review and update toolchain.json deliberately.');
  return { path: candidate, sha256: hash, version: config.vectorcraft.version, release: config.vectorcraft.release, archiveSha256: pin.archiveSha256 };
}

function writeJson(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, json(value));
}
function assertSourceHashes(jobs, hashes) {
  for (const job of jobs) if (fileHash(job.source) !== hashes.get(job.id)) throw new Error(job.id + ': source changed during generation; no outputs published.');
}

// Validate the complete batch first; retain backups and rollback if publishing fails.
export function publish(root, stage, pairs) {
  const applied = [];
  try {
    for (const [index, pair] of pairs.entries()) {
      const destination = inside(root, pair.relative);
      mkdirSync(path.dirname(destination), { recursive: true });
      const backup = existsSync(destination) ? path.join(stage, 'backup-' + index) : null;
      if (backup) copyFileSync(destination, backup);
      const pending = destination + '.artcraft-pending';
      if (existsSync(pending)) throw new Error('Pending output already exists: ' + pending);
      applied.push({ destination, backup, pending });
      copyFileSync(pair.source, pending);
      renameSync(pending, destination);
    }
  } catch (error) {
    const failures = [];
    for (const entry of applied.reverse()) {
      try {
        if (entry.backup) copyFileSync(entry.backup, entry.destination);
        else if (existsSync(entry.destination)) unlinkSync(entry.destination);
        if (existsSync(entry.pending)) unlinkSync(entry.pending);
      } catch (rollbackError) { failures.push(rollbackError.message); }
    }
    if (failures.length) throw new Error(error.message + '; rollback requires review: ' + failures.join('; '));
    throw error;
  }
}

export async function buildAbilityArt({ root = GAME_ROOT, cli, paths, config = TOOLCHAIN, execute = spawnSync } = {}) {
  const jobs = createJobs(root, paths || await loadAbilityPaths(root), config), tool = resolveCli(root, cli, config);
  const hashes = new Map();
  for (const job of jobs) {
    const bytes = readFileSync(job.source);
    validateSource(bytes, job.id, config);
    hashes.set(job.id, sha256(bytes));
  }
  const stageRoot = inside(root, config.abilityArt.stagingDirectory);
  mkdirSync(stageRoot, { recursive: true });
  const stage = mkdtempSync(path.join(stageRoot, 'run-'));
  const report = { schemaVersion: 1, status: 'running', tool, staging: slash(path.relative(root, stage)), assets: [] };
  try {
    for (const job of jobs) {
      const native = path.join(stage, job.id + '.vectorcraft'), png = path.join(stage, job.id + '.png');
      const args = ['run', '--in', job.source, '--export', native, '--export', png, '--scale', '1'];
      const result = execute(tool.path, args, { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 60_000, maxBuffer: 8 * 1024 * 1024 });
      writeFileSync(path.join(stage, job.id + '.stdout.log'), String(result.stdout || ''));
      writeFileSync(path.join(stage, job.id + '.stderr.log'), String(result.stderr || ''));
      let output;
      try { output = parseCliOutput(result); } catch (error) { throw new Error(job.id + ': ' + error.message); }
      const pngInfo = inspectPng(readFileSync(png), config), nativeBytes = readFileSync(native);
      if (!nativeBytes.length || nativeBytes.length > 4 * 1024 * 1024) throw new Error(job.id + ': invalid editable document size.');
      JSON.parse(nativeBytes.toString('utf8'));
      report.assets.push({ id: job.id, source: { path: job.sourcePath, sha256: hashes.get(job.id) }, native: { path: job.nativePath, sha256: sha256(nativeBytes), bytes: nativeBytes.length }, runtime: { path: job.runtimePath, ...pngInfo }, output });
    }
    assertSourceHashes(jobs, hashes);
    const provenance = {
      schemaVersion: 1,
      tool: { name: 'VectorCraft', version: tool.version, release: tool.release, archiveSha256: tool.archiveSha256, executableSha256: tool.sha256 },
      pipelineSha256: fileHash(fileURLToPath(import.meta.url)),
      toolchainSha256: sha256(json(config)),
      command: ['run', '--in', '<source.svg>', '--export', '<editable.vectorcraft>', '--export', '<runtime.png>', '--scale', '1'],
      assets: report.assets.map(({ output, ...asset }) => asset),
    };
    const stagedProvenance = path.join(stage, 'provenance.json');
    writeJson(stagedProvenance, provenance);
    const pairs = jobs.flatMap(job => [
      { source: path.join(stage, job.id + '.vectorcraft'), relative: job.nativePath },
      { source: path.join(stage, job.id + '.png'), relative: job.runtimePath },
    ]);
    pairs.push({ source: stagedProvenance, relative: config.abilityArt.provenancePath });
    publish(root, stage, pairs);
    report.status = 'passed';
    writeJson(inside(root, config.abilityArt.reportPath), report);
    return report;
  } catch (error) {
    report.status = 'failed';
    report.error = error.message;
    writeJson(inside(root, config.abilityArt.reportPath), report);
    throw error;
  }
}

export async function checkAbilityArt({ root = GAME_ROOT, paths, config = TOOLCHAIN } = {}) {
  const jobs = createJobs(root, paths || await loadAbilityPaths(root), config);
  const provenance = JSON.parse(readFileSync(inside(root, config.abilityArt.provenancePath), 'utf8'));
  if (provenance.schemaVersion !== 1 || provenance.tool?.version !== config.vectorcraft.version
    || provenance.tool?.executableSha256 !== config.vectorcraft.windowsX64.executableSha256
    || provenance.pipelineSha256 !== fileHash(fileURLToPath(import.meta.url)) || provenance.toolchainSha256 !== sha256(json(config))) throw new Error('ArtCraft toolchain or pipeline changed; regenerate ability art.');
  if (!Array.isArray(provenance.assets) || provenance.assets.length !== jobs.length || new Set(provenance.assets.map(asset => asset.id)).size !== jobs.length) throw new Error('ArtCraft provenance has missing or duplicate abilities.');
  for (const job of jobs) {
    const recorded = provenance.assets.find(asset => asset.id === job.id);
    if (!recorded) throw new Error(job.id + ': missing provenance.');
    for (const key of ['source', 'native', 'runtime']) {
      if (recorded[key]?.path !== job[key + 'Path'] || fileHash(job[key]) !== recorded[key]?.sha256) throw new Error(job.id + ': ' + key + ' path/hash differs from provenance.');
    }
    validateSource(readFileSync(job.source), job.id, config);
    inspectPng(readFileSync(job.runtime), config);
  }
  return { status: 'passed', count: jobs.length, cliRequired: false };
}

async function main(args) {
  let cli, mode = 'build';
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--cli') { cli = args[++index]; if (!cli || cli.startsWith('--')) throw new Error('--cli needs an executable path.'); }
    else if (arg === '--check' || arg === '--dry-run') { if (mode !== 'build') throw new Error('Choose only one of --check and --dry-run.'); mode = arg.slice(2); }
    else if (arg === '--help') { console.log('node scripts/artcraft/build-ability-art.mjs [--cli PATH] [--dry-run | --check]'); return; }
    else throw new Error('Unknown option: ' + arg);
  }
  if (mode === 'check') console.log(json(await checkAbilityArt()));
  else if (mode === 'dry-run') {
    const jobs = createJobs(GAME_ROOT, await loadAbilityPaths(GAME_ROOT));
    console.log(json({ mode, cli: cli || process.env.VECTORCRAFT_CLI || '../.codex-tools/artcraft/' + TOOLCHAIN.vectorcraft.windowsX64.directory + '/' + TOOLCHAIN.vectorcraft.windowsX64.executable, jobs: jobs.map(({ id, sourcePath, nativePath, runtimePath }) => ({ id, sourcePath, nativePath, runtimePath, command: ['run', '--in', sourcePath, '--export', '<staging>/' + id + '.vectorcraft', '--export', '<staging>/' + id + '.png', '--scale', '1'] })) }));
  } else {
    const report = await buildAbilityArt({ cli });
    console.log('ArtCraft: generated and verified ' + report.assets.length + ' ability icons. Report: ' + TOOLCHAIN.abilityArt.reportPath);
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}

