#!/usr/bin/env node
/** Rebuild only private, reviewed SVG inputs with the pinned ArtCraft CLI. */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAME_ROOT, TOOLCHAIN, inside, resolveCli, parseCliOutput, sha256, inspectPng, publish } from './build-ability-art.mjs';

export const COMBAT_ART_JOBS = Object.freeze([
  ['aegis-ability', 4, 256], ['sword-ability', 4, 256], ['mika-ability', 4, 256],
  ['vesper-ability', 4, 256], ['nox-ability', 4, 256], ['sword-fx', 4, 256], ['impact', 2, 128],
].map(([id, rows, cell]) => Object.freeze({ id, columns: 8, rows, cell })));
const SOURCE = 'reference/source-assets/overload/artcraft/combat';
const RUNTIME = 'public/assets/overload/artcraft/combat';
const PROVENANCE = SOURCE + '/provenance.json';
const PIPELINE_INPUTS = Object.freeze([
  'scripts/artcraft/build-combat-art.mjs',
  'scripts/artcraft/build-ability-art.mjs',
  'scripts/artcraft/toolchain.json',
  'scripts/build-performance-assets.py',
  SOURCE + '/author-combat.mjs',
  SOURCE + '/materials.json',
]);
const expectedPaths = job => ({
  source: SOURCE + '/' + job.id + '.svg',
  native: SOURCE + '/native/' + job.id + '.vectorcraft',
  runtime: RUNTIME + '/' + job.id + '.png',
  performance: RUNTIME + '/performance/' + job.id + '.png',
});
const hashFile = file => sha256(readFileSync(file));
const json = value => JSON.stringify(value, null, 2) + '\n';

export function inspectCombatPng(bytes, job, scale = 1) {
  return inspectPng(bytes, { abilityArt: {
    width: job.columns * job.cell * scale,
    height: job.rows * job.cell * scale,
    maxPngBytes: 4 * 1024 * 1024,
  } });
}
export function validateCombatSource(bytes, job) {
  const source=bytes.toString('utf8');
  if (bytes.length > 8_000_000 || !source.includes('width="'+job.columns*job.cell+'"')
    || !source.includes('height="'+job.rows*job.cell+'"')) throw new Error(job.id + ': unreviewed source dimensions.');
  if (/<!DOCTYPE|<!ENTITY|<(?:script|foreignObject)\b|\bon\w+\s*=/i.test(source)
    || [...source.matchAll(/(?:href)\s*=\s*["']([^"']*)["']/gi)].some(m=>!/^#[\w-]+$/.test(m[1]) && !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(m[1]))
    || [...source.matchAll(/url\(([^)]*)\)/gi)].some(m=>!m[1].trim().replace(/^["']|["']$/g,'').startsWith('#'))) {
    throw new Error(job.id + ': source must use only self-contained vectors and embedded PNG materials.');
  }
  for (const image of source.matchAll(/<image\b[^>]*>/gi)) {
    const href=image[0].match(/(?:href)\s*=\s*["'](data:image\/png;base64,([A-Za-z0-9+/]+={0,2}))["']/i);
    if(!href)throw new Error(job.id + ': image material requires an embedded PNG.');
    const png=Buffer.from(href[2],'base64');
    if(!png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw new Error(job.id + ': invalid embedded PNG.');
  }
}

export function checkCombatArt(root=GAME_ROOT) {
  const report=JSON.parse(readFileSync(inside(root,PROVENANCE),'utf8'));
  if (report.schemaVersion !== 2 || report.assets.length !== COMBAT_ART_JOBS.length
    || new Set(report.assets.map(asset=>asset.id)).size !== COMBAT_ART_JOBS.length) throw new Error('Incomplete combat provenance.');
  if (report.tool.version !== TOOLCHAIN.vectorcraft.version
    || report.tool.sha256 !== TOOLCHAIN.vectorcraft.windowsX64.executableSha256
    || report.tool.archiveSha256 !== TOOLCHAIN.vectorcraft.windowsX64.archiveSha256) throw new Error('Unpinned combat tool provenance.');
  if (!Array.isArray(report.pipeline) || report.pipeline.length !== PIPELINE_INPUTS.length) throw new Error('Incomplete pipeline provenance.');
  for (const relative of PIPELINE_INPUTS) {
    const input=report.pipeline.find(entry=>entry.path===relative);
    if (!input || input.sha256!==hashFile(inside(root,relative))) throw new Error('Combat pipeline changed: '+relative);
  }
  for (const job of COMBAT_ART_JOBS) {
    const record=report.assets.find(item=>item.id===job.id);
    if (!record) throw new Error('Missing provenance: '+job.id);
    if(record.columns!==job.columns || record.rows!==job.rows || record.cell!==job.cell) throw new Error('Unreviewed grid: '+job.id);
    const expected=expectedPaths(job);
    for (const kind of ['source','native','runtime','performance']) {
      const asset=record[kind];
      if(asset?.path!==expected[kind]) throw new Error(job.id+' unexpected '+kind+' path.');
      const bytes=readFileSync(inside(root,asset.path));
      if (sha256(bytes)!==asset.sha256) throw new Error(job.id+' '+kind+' hash changed.');
      if (kind==='source') validateCombatSource(bytes,job);
      if (kind==='runtime'||kind==='performance') inspectCombatPng(bytes,job,kind==='performance'?.5:1);
    }
  }
  return { status:'verified', tool:report.tool.version, assets:report.assets.length, renderedCells:COMBAT_ART_JOBS.reduce((n,j)=>n+j.columns*j.rows,0) };
}

export function buildCombatArt({root=GAME_ROOT,cli,python=process.env.ARTCRAFT_PYTHON||'python'}={}) {
  const tool=resolveCli(root,cli);
  const jobs=COMBAT_ART_JOBS.map(job=>({...job,source:inside(root,SOURCE+'/'+job.id+'.svg')}));
  for(const job of jobs)validateCombatSource(readFileSync(job.source),job);
  const staging=inside(root,'tmp/artcraft-combat');
  mkdirSync(staging,{recursive:true});
  const stage=mkdtempSync(path.join(staging,'run-'));
  const report={schemaVersion:2,tool,pipeline:PIPELINE_INPUTS.map(relative=>({path:relative,sha256:hashFile(inside(root,relative))})),authoring:'Eight original temporal vector layers rendered in VectorCraft over preserved six-pose approved VFX materials embedded inside private SVG/native documents; canonical cell-by-cell LANCZOS performance derivative.',assets:[]};
  for(const job of jobs) {
    const png=path.join(stage,job.id+'.png'), native=path.join(stage,job.id+'.vectorcraft'), sourceHash=hashFile(job.source);
    const result=spawnSync(tool.path,['run','--in',job.source,'--export',native,'--export',png,'--scale','1'],{cwd:root,encoding:'utf8',windowsHide:true,timeout:120000,maxBuffer:16*1024*1024});
    writeFileSync(path.join(stage,job.id+'.stdout.log'),String(result.stdout||''));
    writeFileSync(path.join(stage,job.id+'.stderr.log'),String(result.stderr||''));
    const output=parseCliOutput(result), info=inspectCombatPng(readFileSync(png),job);
    const nativeBytes=readFileSync(native);
    // Raster-bearing native documents include a JSON header plus an image payload.
    // Reopen with VectorCraft to verify editable objects and embedded materials.
    const nativeInspection=spawnSync(tool.path,['info',native],{cwd:root,encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:1024*1024});
    if(nativeInspection.error||nativeInspection.status!==0||String(nativeInspection.stderr||'').trim())throw new Error(job.id+': native reopen failed.');
    const nativeInfo=JSON.parse(nativeInspection.stdout);
    if(nativeInfo.warnings?.length || nativeInfo.artboards?.length!==1
      || nativeInfo.artboards[0].rect[2]!==job.columns*job.cell
      || nativeInfo.artboards[0].rect[3]!==job.rows*job.cell
      || (job.id!=='impact' && nativeInfo.kinds?.Image!==32)) throw new Error(job.id+': native materials or artboard did not survive.');
    if(hashFile(job.source)!==sourceHash)throw new Error(job.id+': source changed during render.');
    report.assets.push({id:job.id,columns:job.columns,rows:job.rows,cell:job.cell,
      source:{path:SOURCE+'/'+job.id+'.svg',sha256:sourceHash},
      native:{path:SOURCE+'/native/'+job.id+'.vectorcraft',sha256:sha256(nativeBytes),bytes:nativeBytes.length,inspection:nativeInfo},
      runtime:{path:RUNTIME+'/'+job.id+'.png',...info},output});
  }
  // Use the canonical frame-isolated derivative function with only this staging
  // directory as ASSETS. Existing runtime assets are never written by this job.
  const py = [
    'import importlib.util,sys,json,hashlib',
    'from pathlib import Path',
    'from PIL import Image,ImageStat',
    "spec=importlib.util.spec_from_file_location('combat_performance',sys.argv[1])",
    'm=importlib.util.module_from_spec(spec);sys.modules[spec.name]=m;spec.loader.exec_module(m)',
    'm.ASSETS=Path(sys.argv[2])',
    'report=[]',
    'for job in json.loads(sys.argv[3]):',
    " target,size=m.resize_job(m.Job(job['id']+'.png','performance/'+job['id']+'.png',.5,job['columns'],job['rows']))",
    " full=Image.open(m.ASSETS/(job['id']+'.png')).convert('RGBA')",
    ' frame_hashes=[]',
    " for row in range(job['rows']):",
    '  hashes=[]',
    "  for col in range(job['columns']):",
    "   cell=job['cell'];frame=full.crop((col*cell,row*cell,(col+1)*cell,(row+1)*cell));alpha=frame.getchannel('A');bbox=alpha.getbbox()",
    "   if not bbox or min(bbox[0],bbox[1],cell-bbox[2],cell-bbox[3])<2:raise ValueError(job['id']+' frame content reaches cell edge')",
    "   if ImageStat.Stat(alpha).mean[0]>65:raise ValueError(job['id']+' too opaque for combat readability')",
    '   hashes.append(hashlib.sha256(frame.tobytes()).hexdigest())',
    "  if len(set(hashes))!=8:raise ValueError(job['id']+' row has repeated animation artwork')",
    '  frame_hashes.append(hashes)',
    " report.append({'id':job['id'],'frameHashes':frame_hashes,'transparentGutters':True,'maximumMeanAlpha':65})",
    "Path(sys.argv[2],'pixels.json').write_text(json.dumps(report,indent=2))",
  ].join('\n');
  const resize=spawnSync(python,['-c',py,inside(root,'scripts/build-performance-assets.py'),stage,JSON.stringify(COMBAT_ART_JOBS)],{cwd:root,encoding:'utf8',windowsHide:true,timeout:120000});
  if(resize.error||resize.status!==0)throw new Error('Combat performance/pixel check failed: '+(resize.error?.message||resize.stderr));
  const pixels=JSON.parse(readFileSync(path.join(stage,'pixels.json'),'utf8'));
  for(const job of jobs) {
    const record=report.assets.find(item=>item.id===job.id);
    record.performance={path:RUNTIME+'/performance/'+job.id+'.png',...inspectCombatPng(readFileSync(path.join(stage,'performance',job.id+'.png')),job,.5)};
    record.pixelReview=pixels.find(item=>item.id===job.id);
    if(hashFile(job.source)!==record.source.sha256)throw new Error(job.id+': source changed before publish.');
  }
  // Stage every output, including provenance, before the shared atomic publisher.
  // Backups are retained in stage; a partial write restores every prior destination.
  for (const input of report.pipeline) {
    if(hashFile(inside(root,input.path))!==input.sha256) throw new Error('Pipeline changed during build: '+input.path);
  }
  const pairs=[];
  for(const job of jobs) {
    const record=report.assets.find(item=>item.id===job.id);
    for(const [kind,source] of [['native',job.id+'.vectorcraft'],['runtime',job.id+'.png'],['performance','performance/'+job.id+'.png']]) {
      pairs.push({source:path.join(stage,source),relative:record[kind].path});
    }
  }
  const stagedReport=path.join(stage,'provenance.json');
  writeFileSync(stagedReport,json(report));
  pairs.push({source:stagedReport,relative:PROVENANCE});
  pairs.push({source:stagedReport,relative:'qa/artcraft-combat/build-report.json'});
  publish(root,stage,pairs);
  return checkCombatArt(root);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const args=process.argv.slice(2), option=name=>{const i=args.indexOf(name);return i<0?undefined:args[i+1]};
    console.log(json(args.includes('--check')?checkCombatArt():args.includes('--dry-run')?COMBAT_ART_JOBS:buildCombatArt({cli:option('--cli'),python:option('--python')})));
  } catch(error) { console.error(error.message);process.exitCode=1; }
}
