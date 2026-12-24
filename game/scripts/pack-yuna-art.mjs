// Offline production task. Either install sharp locally or set SHARP_PATH.
import { createRequire } from 'node:module';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const sharp = createRequire(import.meta.url)(process.env.SHARP_PATH || 'sharp');
const check = process.argv.includes('--check');
const source = name => fileURLToPath(new URL('../reference/source-assets/overload/yuna/'+name+'.png',import.meta.url));
const write = async (name, bytes) => {
  const dest = fileURLToPath(new URL('../public/assets/overload/'+name,import.meta.url));
  if (check) {
    if (!bytes.equals(await readFile(dest))) throw new Error('Art does not match the source: '+name);
  } else {
    await mkdir(dirname(dest), {recursive:true});
    await writeFile(dest,bytes);
  }
};

await write('portraits/anime-v1/yuna.webp',await sharp(source('portrait'))
  .resize(960,1280,{fit:'contain',background:'#00000000',position:'bottom'})
  .webp({quality:94,alphaQuality:100}).toBuffer());
await write('horizon/boarding.webp',await sharp(source('boarding')).webp({quality:91}).toBuffer());

// Source-space pelvis center and ground line in each 362 px cell. One scale
// per painting preserves the change in stride and the barrel's recoil.
const poses = [
  [[151,333],[513,333],[875,333],[1238,333]],
  [[162,681],[517,680],[875,684],[1238,682]],
  [[153,1054],[521,1054],[886,1054],[1244,1054]],
  [[157,338],[526,338],[877,338],[1240,338]],
  [[169,693],[524,693],[885,693],[1249,693]],
  [[164,1057],[530,1057],[877,1057],[1242,1057]]
];
const cells = [];
for (let row=0; row<6; row++) {
  for (let column=0; column<4; column++) {
    const left = column*362, top = (row%3)*362;
    const scale = row < 3 ? .307 : .29;
    const size = Math.round(362*scale);
    const [x,y] = poses[row][column];
    const raw = {width:362,height:362,channels:4};
    const pixels = await sharp(source(row<3 ? 'right' : 'other'))
      .extract({left,top,width:362,height:362}).ensureAlpha().raw().toBuffer();
    for (let i=3; i<pixels.length; i+=4) if (pixels[i]<66) pixels[i]=0;
    const input = await sharp(pixels,{raw}).resize(size,size).png().toBuffer();
    cells.push({input,left:128*column+64-Math.round((x-left)*scale),top:128*row+112-Math.round((y-top)*scale)});
  }
}
const atlas = await sharp({create:{width:512,height:768,channels:4,background:'#00000000'}})
  .composite(cells).png().toBuffer();
await write('quality-v3/yuna-operative.png',await sharp(atlas).png({compressionLevel:9}).toBuffer());
await write('quality-v3/performance/yuna-operative.png',await sharp(atlas).resize(384,576).png({compressionLevel:9}).toBuffer());

const quadrants = [
  ['sonarBeacon',90,46,435,604], ['rescueBuoy',652,49,570,564],
  ['tidalTow',10,802,595,373], ['whaleSong',641,660,582,593],
];
for (const [name,left,top,width,height] of quadrants) {
  const pixels = await sharp(source('icons')).extract({left,top,width,height}).ensureAlpha().raw().toBuffer();
  // Discard the soft bloom before downsampling so small HUD symbols stay clear.
  for (let i=3; i<pixels.length; i+=4) pixels[i]=Math.floor(Math.max(0,Math.min(1,(pixels[i]-156)/72))*255);
  const glyph = await sharp(pixels,{raw:{width,height,channels:4}})
    .resize(104,104,{fit:'contain',background:'#00000000'})
    .extend({top:12,left:12,bottom:12,right:12,background:'#00000000'}).png().toBuffer();
  await write('ui/abilities/'+name+'.png',glyph);
}
console.log(check ? 'Verified all eight Yuna assets.' : 'Packed all eight Yuna assets.');
