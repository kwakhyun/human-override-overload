import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateSync } from 'node:zlib';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { TOOLCHAIN, buildAbilityArt, checkAbilityArt, createJobs, inspectPng, inside, parseCliOutput, resolveCli, sha256, validateSource } from '../scripts/artcraft/build-ability-art.mjs';

const source = '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"></svg>';
function png(width = 128, height = 128) {
  function chunk(type, data) {
    const head = Buffer.alloc(8), crc = Buffer.alloc(4);
    head.writeUInt32BE(data.length); head.write(type, 4);
    let value = 0xffffffff;
    for (const byte of Buffer.concat([Buffer.from(type), data])) {
      value ^= byte;
      for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
    }
    crc.writeUInt32BE((value ^ 0xffffffff) >>> 0);
    return Buffer.concat([head, data, crc]);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.alloc((width * 4 + 1) * height))), chunk('IEND', Buffer.alloc(0))]);
}
function result(warnings = []) {
  return { status: 0, stdout: [
    { step: 'open', result: { warnings: [] } },
    { step: 'export', result: { format: 'vectorcraft', warnings: [] } },
    { step: 'export', result: { format: 'png', warnings } },
  ].map(row => JSON.stringify(row)).join('\n'), stderr: '' };
}
function fixture(t) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'artcraft-pipeline-test-')));
  t.after(() => {
    const parent = realpathSync(tmpdir());
    assert.equal(path.dirname(root), parent);
    assert.ok(path.basename(root).startsWith('artcraft-pipeline-test-'));
    rmSync(root, { recursive: true, force: true });
  });
  const config = structuredClone(TOOLCHAIN);
  config.abilityArt.count = 2;
  const paths = Object.fromEntries(['alpha', 'beta'].map(id => [id, './assets/overload/ui/abilities/' + id + '.png']));
  const cli = path.join(root, 'fixture-cli.exe');
  writeFileSync(cli, 'nonexecutable fixture');
  config.vectorcraft.windowsX64.executableSha256 = sha256(readFileSync(cli));
  const jobs = createJobs(root, paths, config);
  for (const job of jobs) {
    mkdirSync(path.dirname(job.source), { recursive: true });
    mkdirSync(path.dirname(job.runtime), { recursive: true });
    writeFileSync(job.source, source);
    writeFileSync(job.runtime, 'prior-' + job.id);
  }
  const execute = (_cli, args, options) => {
    assert.equal(options.windowsHide, true);
    assert.equal(args[0], 'run');
    assert.deepEqual(args.slice(-2), ['--scale', '1']);
    writeFileSync(args[4], JSON.stringify({ fixture: path.basename(args[2]) }));
    writeFileSync(args[6], png());
    return result();
  };
  return { root, config, paths, cli, jobs, execute };
}

test('ability jobs require complete manifest ownership and safe unique filenames', t => {
  const f = fixture(t);
  assert.equal(createJobs(f.root, f.paths, f.config).length, 2);
  assert.throws(() => createJobs(f.root, { alpha: f.paths.alpha }, f.config), /exactly 2/);
  assert.throws(() => createJobs(f.root, { ...f.paths, alpha: './assets/other/alpha.png' }, f.config), /Unexpected runtime path/);
  assert.throws(() => createJobs(f.root, { '../escape': '', beta: f.paths.beta }, f.config), /Unsafe ability id/);
  assert.throws(() => createJobs(f.root, { con: '', beta: f.paths.beta }, f.config), /Unsafe ability id/);
  assert.throws(() => createJobs(f.root, { alpha: f.paths.alpha, ALPHA: './assets/overload/ui/abilities/ALPHA.png' }, f.config), /Duplicate ability filename/);
  for (const name of ['../escape', 'C:/escape', '/escape', 'reference/../escape', 'reference\\escape', 'reference/file:stream']) assert.throws(() => inside(f.root, name), /Unsafe asset path/);
});

test('existing directory links cannot redirect artwork outside the project', t => {
  const f = fixture(t), outside = path.join(f.root, 'sibling');
  mkdirSync(outside);
  const isolated = path.join(f.root, 'isolated');
  mkdirSync(isolated);
  symlinkSync(outside, path.join(isolated, 'linked'), 'junction');
  assert.throws(() => inside(isolated, 'linked/output.png'), /escapes project/);
});

test('source contract rejects incorrect dimensions and external resource reads', () => {
  assert.doesNotThrow(() => validateSource(Buffer.from(source), 'fixture'));
  assert.throws(() => validateSource(Buffer.from(source.replace('width="128"', 'width="256"')), 'fixture'), /must declare/);
  for (const fragment of ['<image href="private.png"/>', '<script/>', '<use href="https://example.invalid"/>', '<path fill="url(https://example.invalid)"/>', '<!DOCTYPE svg>']) {
    assert.throws(() => validateSource(Buffer.from(source.replace('</svg>', fragment + '</svg>')), 'fixture'), /self-contained/);
  }
});

test('PNG validation refuses bad dimensions, missing alpha, truncation and excessive size', () => {
  assert.equal(inspectPng(png()).width, 128);
  assert.throws(() => inspectPng(png(64)), /Expected 128x128/);
  const opaque = png(); opaque[25] = 2;
  assert.throws(() => inspectPng(opaque), /RGBA/);
  assert.throws(() => inspectPng(png().subarray(0, -1)), /missing complete|Truncated/);
  assert.throws(() => inspectPng(Buffer.alloc(TOOLCHAIN.abilityArt.maxPngBytes + 1)), /file size/);
  assert.throws(() => inspectPng(Buffer.from('not a png')), /header/);
});

test('CLI result checking rejects warnings, errors, partial steps and diagnostic stderr', () => {
  assert.equal(parseCliOutput(result()).length, 3);
  assert.throws(() => parseCliOutput(result(['unsupported SVG filter'])), /unsupported SVG filter/);
  assert.throws(() => parseCliOutput({ ...result(), status: 1 }), /failed/);
  assert.throws(() => parseCliOutput({ ...result(), stderr: 'warning: font substitution' }), /stderr/);
  assert.throws(() => parseCliOutput({ ...result(), stdout: 'not JSON' }), /non-JSON/);
  assert.throws(() => parseCliOutput({ ...result(), stdout: '{"step":"open"}' }), /two exports/);
  assert.throws(() => parseCliOutput({ ...result(), stdout: result().stdout.replace('"format":"png"', '"format":"png","success":false') }), /success/);
});

test('all outputs and hashes are published together and --check needs no executable', async t => {
  const f = fixture(t);
  const before = f.jobs.map(job => readFileSync(job.source));
  const report = await buildAbilityArt(f);
  assert.equal(report.status, 'passed');
  assert.equal(report.assets.length, 2);
  f.jobs.forEach((job, index) => assert.deepEqual(readFileSync(job.source), before[index]));
  unlinkSync(f.cli);
  assert.deepEqual(await checkAbilityArt(f), { status: 'passed', count: 2, cliRequired: false });
  writeFileSync(f.jobs[0].source, source + '\n');
  await assert.rejects(checkAbilityArt(f), /source path\/hash differs/);
  writeFileSync(f.jobs[0].source, before[0]);
  writeFileSync(f.jobs[1].runtime, 'corrupt');
  await assert.rejects(checkAbilityArt(f), /runtime path\/hash differs/);
});

test('a later render warning leaves all prior runtime files and sources untouched', async t => {
  const f = fixture(t);
  let calls = 0;
  await assert.rejects(buildAbilityArt({ ...f, execute: (...args) => {
    f.execute(...args);
    return ++calls === 2 ? result(['unsupported effect']) : result();
  } }), /unsupported effect/);
  f.jobs.forEach(job => {
    assert.equal(readFileSync(job.runtime, 'utf8'), 'prior-' + job.id);
    assert.equal(readFileSync(job.source, 'utf8'), source);
    assert.equal(existsSync(job.native), false);
  });
  assert.equal(existsSync(inside(f.root, f.config.abilityArt.provenancePath)), false);
  assert.equal(JSON.parse(readFileSync(inside(f.root, f.config.abilityArt.reportPath), 'utf8')).status, 'failed');
});

test('changed sources during rendering fail before publication', async t => {
  const f = fixture(t);
  await assert.rejects(buildAbilityArt({ ...f, execute: (...args) => {
    const answer = f.execute(...args);
    writeFileSync(f.jobs[0].source, source + '\n');
    return answer;
  } }), /source changed during generation/);
  f.jobs.forEach(job => assert.equal(readFileSync(job.runtime, 'utf8'), 'prior-' + job.id));
});

test('publication rollback restores old outputs and preserves an existing pending file', async t => {
  const f = fixture(t), pending = f.jobs[1].runtime + '.artcraft-pending';
  writeFileSync(pending, 'other run');
  await assert.rejects(buildAbilityArt(f), /Pending output already exists/);
  f.jobs.forEach(job => {
    assert.equal(readFileSync(job.runtime, 'utf8'), 'prior-' + job.id);
    assert.equal(existsSync(job.native), false);
  });
  assert.equal(readFileSync(pending, 'utf8'), 'other run');
});

test('an explicit executable override still requires the pinned checksum', t => {
  const f = fixture(t);
  assert.equal(resolveCli(f.root, f.cli, f.config).version, TOOLCHAIN.vectorcraft.version);
  writeFileSync(f.cli, 'changed binary');
  assert.throws(() => resolveCli(f.root, f.cli, f.config), /does not match/);
});
