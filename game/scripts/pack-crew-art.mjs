// Offline normalization for the original crew. Input coordinates are in each
// 256px cell, not atlas space. The actor's pelvis and ground plane remain
// stable when the hair, skirt, blade and coat extend across the frame.
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const sharp = createRequire(import.meta.url)(process.env.SHARP_PATH || 'sharp');
const check = process.argv.includes('--check');
const url = path => fileURLToPath(new URL('../'+path,import.meta.url));
const output = async (path, data) => {
  const filename = url(path);
  if (check) assert.ok((await readFile(filename)).equals(Buffer.from(data)), 'Regenerate '+path);
  else {
    await mkdir(dirname(filename),{recursive:true});
    await writeFile(filename,data);
  }
};

// One scale per strip. Each entry stores the pelvis x, barrel tip/hand x and
// tip/hand y. Numeric baselines retain the airborne strides and the knee drop.
const art = {
  aegis: { side:128, floor:[226,222,225,227,225,225], points:[
    [[114,208,126],[114,208,126],[114,208,126],[114,208,126]],
    [[120,208,128],[123,211,128],[123,208,128],[123,208,123]],
    [[114,209,122],[115,210,118],[113,207,96],[114,211,122]],
    [[114,187,189],[114,160,122],[114,182,104],[114,208,106]],
    [[116,192,76],[115,192,45],[115,192,41],[116,197,44]],
    [[117,181,171],[116,180,172],[116,181,160],[117,182,176]],
  ]},
  'aegis-sword': { side:119, floor:[243,230,231,238,228,227], points:[
    [[138,190,237],[136,189,237],[134,188,237],[131,184,237]],
    [[125,31,194],[126,30,184],[126,30,173],[126,28,185]],
    [[139,18,99],[126,21,100],[124,247,189],[124,229,211]],
    [[126,157,218],[120,82,19],[116,75,15],[127,249,149]],
    [[124,219,208],[114,194,101],[111,201,27],[107,198,34]],
    [[120,207,192],[115,194,180],[111,205,224],[114,206,227]],
  ]},
  mika: { side:124, floor:[236,234,230,229,229,229], points:[
    [[133,185,184],[131,185,184],[132,185,184],[132,185,184]],
    [[130,172,168],[130,84,155],[131,79,162],[131,82,160]],
    [[121,90,130],[120,89,128],[120,201,112],[120,199,115]],
    [[126,181,64],[128,198,88],[128,204,113],[127,204,126]],
    [[120,179,104],[119,178,87],[118,185,61],[118,187,49]],
    [[125,178,177],[123,85,148],[123,184,174],[123,182,164]],
  ]},
  vesper: { side:137, floor:[217,217,217,217,215,215], points:[
    [[122,224,125],[122,224,121],[122,224,120],[122,224,126]],
    [[124,223,126],[124,223,126],[124,223,126],[124,223,126]],
    [[118,222,113],[119,223,104],[117,207,65],[119,222,114]],
    [[115,199,170],[114,200,168],[119,216,132],[119,225,135]],
    [[116,198,81],[115,196,62],[115,197,39],[115,194,35]],
    [[117,193,169],[117,189,171],[117,183,181],[117,187,177]],
  ]},
  nox: { side:128, floor:[226,224,227,228,226,227], points:[
    [[125,220,131],[125,220,131],[125,220,131],[125,220,131]],
    [[124,216,130],[124,217,130],[124,217,130],[124,217,129]],
    [[122,219,129],[122,217,118],[120,210,89],[122,218,130]],
    [[123,197,208],[123,188,120],[123,195,100],[123,191,110]],
    [[127,196,80],[127,200,42],[127,202,34],[127,201,43]],
    [[126,197,151],[126,192,176],[126,190,190],[126,191,195]],
  ]},
};

const emitters = {};
const recipes=JSON.parse(await readFile(url('scripts/crew-motion-recipes.json'),'utf8'));
const legacy=JSON.parse(await readFile(url('scripts/sprite-quality-recipes.json'),'utf8'));
assert.deepEqual(recipes.map(r=>r.id).sort(),Object.keys(art).map(k=>k+'-operative').sort());
for (const [name,{side,floor,points}] of Object.entries(art)) {
  const recipe=recipes.find(r=>r.id===name+'-operative');
  assert.ok(!legacy.some(r=>r.id===recipe.id), 'Multiple packers for '+recipe.id);
  assert.deepEqual([recipe.columns,recipe.rows,recipe.cell,recipe.performanceCell],[4,6,128,96]);
  const source=sharp(url(recipe.sourcePath));
  const meta=await source.metadata();
  assert.deepEqual([meta.width,meta.height,meta.hasAlpha],[1024,1536,true],name+' sheet');
  const frames=[], anchors=[];
  for (let row=0;row<6;row++) {
    anchors[row]=[];
    for (let col=0;col<4;col++) {
      const [pivot,tipX,tipY]=points[row][col];
      const {data,info}=await source.clone().extract({left:col*256,top:row*256,width:256,height:256})
        .ensureAlpha().raw().toBuffer({resolveWithObject:true});
      // Ignore faint transparent model noise around the outer contour.
      for (let i=3;i<data.length;i+=4) if (data[i]<52) data[i]=0;
      const raw={width:256,height:256,channels:info.channels};
      const normalized=await sharp(data,{raw}).resize(side,side).raw().toBuffer();
      let left=side,top=side,right=0,bottom=0;
      for(let y=0;y<side;y++) for(let x=0;x<side;x++){
        const i=4*(y*side+x)+3;
        if(normalized[i]<14){normalized[i]=0;continue;}
        left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      }
      const dx=64-Math.round(pivot*side/256),dy=112-Math.round(floor[row]*side/256);
      const edges=[left+dx,top+dy,127-right-dx,127-bottom-dy];
      assert.ok(Math.min(...edges)>=3 && bottom-top>60,name+' cell '+row+'/'+col+' margins '+edges);
      const input=await sharp(normalized,{raw:{width:side,height:side,channels:4}}).extract({
        left,top,width:right-left+1,height:bottom-top+1}).png().toBuffer();
      frames.push({input,left:128*col+dx+left,top:128*row+dy+top});
      anchors[row].push([Math.round(tipX*side/256)+dx,Math.round(tipY*side/256)+dy]);
    }
  }
  const atlas=await sharp({create:{width:512,height:768,channels:4,background:'#00000000'}})
    .composite(frames).png({compressionLevel:9}).toBuffer();
  const performance=await sharp(atlas).resize(384,576).png({compressionLevel:9}).toBuffer();
  await output('public/assets/overload/quality-v3/'+name+'-operative.png',atlas);
  await output('public/assets/overload/quality-v3/performance/'+name+'-operative.png',performance);
  emitters[name==='aegis-sword'?'sword':name]=anchors;
  console.log(name,frames.length,atlas.length,performance.length);
}
const rows=Object.entries(emitters).map(([id,a])=>'  '+id+': [\n    '+a.map(row=>JSON.stringify(row)).join(',\n    ')+',\n  ],').join('\n');
await output('src/phaser/view/animation/crewEmitters.js','// Generated by scripts/pack-crew-art.mjs from artist-selected points.\nexport const anchors = {\n'+rows+'\n};\n');
