// Three vaults, one carried key and four fixed synchronization windows.
// All counters use the mission clock, which stops during guardian fights.
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const inside = (a, b) => distance(a, b) <= b.radius;
const keys = {
  a: { name: '기록', benefit: '스킬 대기 −3초', angle: -Math.PI / 2 },
  b: { name: '생존', benefit: '내구도 8% 회복', angle: .2 },
  c: { name: '판결', benefit: '공명 +30', angle: Math.PI },
};
const point = (kind,x,y,radius,required=0,duration=0) => ({
  kind,x,y,radius,hold:0,required,duration,life:duration,open:duration===0,done:false,
});
const hint = (m,label,detail,tone='normal',value=0) => {
  m.tactical={label,detail,tone,value:Math.min(1, Math.max(0,value))};
};
const op = () => ({phase:'vault',socket:null,trace:null,flash:null,beat:0,parries:0,precise:0,order:[],linked:[]});

function confirmation(m, socket, kind, extra={}) {
  socket.done=true;
  m.keyOps.flash={kind:socket.kind,x:socket.x,y:socket.y,radius:socket.radius,life:.65,duration:.65};
  return {kind,x:socket.x,y:socket.y,...extra};
}

function vault(m,p,dt) {
  const k=m.keyOps;
  const target=m.nodes.find(n=>!n.complete && inside(p,n));
  const node=target || m.nodes.filter(n=>!n.complete).sort((a,b)=>distance(a,p)-distance(b,p))[0];
  if (!node) return;
  const spec=keys[node.id];
  if (k.focus!==node.id) {
    k.focus=node.id;
    k.socket=point('vault',node.x+89*Math.cos(spec.angle),node.y+89*Math.sin(spec.angle),53,.55);
    k.socket.done=!!node.decoded;
  }
  const socket=k.socket;
  m.message=target ? spec.name+' 키 해독 중' : '인증고로 이동 · 키 '+m.deposited+'/3';
  if (!target) {
    socket.hold=0;
    hint(m, spec.name+' 키', '귀환선 통과 시 '+spec.benefit);
    return;
  }
  node.charge=Math.min(6,node.charge+dt);
  if (!socket.done) {
    socket.hold=inside(p,socket) ? socket.hold+dt : 0;
    if (socket.hold+1e-6>=socket.required) {
      node.decoded=true;
      node.charge=Math.min(6,node.charge+1.5);
      m.signals.push(confirmation(m,socket,'decode',{key:node.id}));
    }
  }
  if (socket.done) hint(m,'해독 가속','해독 시간 1.5초 단축','success',1);
  else hint(m,'해독 가속','청록색 원 안에 0.55초','ready',socket.hold/socket.required);
  if (node.charge<6-1e-6) return;
  node.complete=true;
  node.charge=6;
  m.carrying=node.id;
  m.milestones.push(node.label+' 키 회수');
  k.phase='carry';
  k.trace={x:node.x,y:node.y,x2:m.hub.x,y2:m.hub.y};
  k.socket=point('carry', (node.x+m.hub.x)/2,(node.y+m.hub.y)/2,94);
}

function carry(m,p) {
  const k=m.keyOps, id=m.carrying, spec=keys[id];
  // Save partial return progress but never pay it again for backtracking.
  const node=m.nodes.find(n=>n.id===id);
  const remaining=Math.max(0,distance(p,m.hub)-m.hub.radius);
  node.returned=Math.max(node.returned||0,1-remaining/(distance(node,m.hub)-m.hub.radius));
  if (!k.socket || k.socket.kind!=='carry') {
    k.socket=point('carry',(node.x+m.hub.x)/2,(node.y+m.hub.y)/2,94);
  }
  const gate=k.socket;
  if (!gate.done && inside(p,gate)) {
    k.linked.push(id);
    m.signals.push(confirmation(m,gate,'returnGate',{key:id}));
  }
  m.message=spec.name+' 키 운반 · 중앙 접속대로';
  if (gate.done) hint(m,'귀환선 통과',spec.benefit,'success',1);
  else hint(m,'청록 원 통과',spec.benefit,'ready',node.returned);
  if (!inside(p,m.hub)) return;
  k.order.push(id);
  k.phase='vault';
  k.trace=k.socket=null;
  k.focus=null;
  m.carrying=null;
  m.deposited++;
  m.milestones.push(spec.name+' 키 전달 · '+m.deposited+'/3');
}

// Lock strikes at the start of the beat. Pick a socket on the far side
// of the pilot so no strike intersects its center, even after a slow input.
function prepareSync(m,p,index) {
  const k=m.keyOps, h=m.hub;
  const preferred=keys[k.order[index%3]||'a'].angle + (index===3?Math.PI:0);
  const dx=p.x-h.x, dy=p.y-h.y;
  const side=dx*Math.cos(preferred)+dy*Math.sin(preferred);
  const angle=side>0 ? preferred+Math.PI : preferred;
  const nx=Math.cos(angle),ny=Math.sin(angle);
  const tx=-ny,ty=nx;
  k.beat=index+1;
  k.socket=point('sync',h.x+nx*111,h.y+ny*111,54,0,2.6);
  const add=shape=>m.hazards.push({id:++m.serial,elapsed:0,warning:2.6,fired:false,sync:k.beat,shape});
  const stripe=(x,y,w)=>add({kind:'line',x:x-tx*370,y:y-ty*370,x2:x+tx*370,y2:y+ty*370,width:w});
  if (index===0) add({kind:'circle',x:p.x,y:p.y,radius:74});
  if (index===1) stripe(p.x,p.y,100);
  if (index===2) {
    add({kind:'circle',x:h.x+tx*87,y:h.y+ty*87,radius:75});
    add({kind:'circle',x:h.x-tx*87,y:h.y-ty*87,radius:75});
  }
  if (index===3) {
    stripe(h.x,h.y,74);
    add({kind:'circle',x:p.x,y:p.y,radius:72});
  }
  m.signals.push({kind:'syncWarning',beat:k.beat,x:k.socket.x,y:k.socket.y});
}

// A movement skill resolves after the regular mission update. Test its
// actual landing this frame, even on the last frame of an open window.
export function counterAtSocket(m,p) {
  const k=m.keyOps, s=k?.socket;
  if (m.complete || k?.phase!=='sync' || !s?.open || s.done || !inside(p,s) || !inside(p,m.hub)) return;
  s.precise=!s.wasInside;
  if (s.precise) k.precise++;
  k.parries++;
  m.hazards=m.hazards.filter(h=>h.sync!==k.beat);
  return confirmation(m,s,'syncCounter',{beat:k.beat,precise:s.precise});
}

function sync(m,p,dt,rendReady) {
  const k=m.keyOps;
  const inRange=inside(p,m.hub);
  if (k.phase!=='sync') {
    k.phase='sync';
    // The four scripted checks replace random orbital blasts only while
    // linking. No double punishment at the last handoff.
    m.hazards.length=0;
    k.socket=null;
  }
  if (inRange && k.beat<4 && m.channel+1e-6>=k.beat*4) prepareSync(m,p,k.beat);
  else if (k.socket) k.socket.life=Math.max(0,k.socket.life-dt);
  const s=k.socket;
  m.message=inRange?'최종 접속 · 역류 '+k.beat+'/4':'중앙으로 복귀 · 진행 유지';
  if (s) {
    s.open=s.life<=1.1+1e-6 && s.life>1e-6;
    const counter=counterAtSocket(m,p);
    if (counter) m.signals.push(counter);
    const touching=inRange && inside(p,s);
    s.wasInside=touching;
    if (!inRange) hint(m,'접속 일시정지','원 밖에서도 공격 주의','danger');
    else if (s.done && s.precise) hint(m,'정밀 차단 '+k.precise+'회','사격 차단 · 대시 −0.8초','success',1);
    else if (s.done) hint(m,'역류 차단 '+k.parries+'회','주변 탄막 제거 · 다시 이동','success',1);
    else if (s.open) hint(m,'지금 진입',rendReady?'청록 원을 조준해 참격':'청록 원에서 사격 차단','ready',s.life/1.1);
    else if (s.life>1.1) hint(m,touching?'차단 대기':'역류 예고',touching?'원 안 유지 · 탄막 제거':'원이 작아질 때 들어가면 정밀 차단','normal',(2.6-s.life)/1.5);
    else hint(m,'차단 기회 종료','원 안을 돌며 회피','danger');
  }
  if (inRange) m.channel=Math.min(16,m.channel+dt);
  if (m.channel>=16-1e-6) { m.complete=true; m.channel=16; }
}

export function stepKeyMission(state,m,dt) {
  const k=m.keyOps??=op();
  if (k.flash && (k.flash.life-=dt)<=0) k.flash=null;
  if (m.deposited<3) {
    if (!m.carrying) vault(m,state.player,dt);
    if (m.carrying) carry(m,state.player);
    if (!m.carrying && k.phase==='vault' && !k.focus && m.deposited<3) vault(m,state.player,0);
  }
  if (m.deposited===3) sync(m,state.player,dt,
    state.player.mainWeaponId==='beam-sword' && state.manualAbilities?.aegisWard?.cooldown<=0);
  // One quarter per delivery, the last quarter for the 16-second channel.
  const partial=m.nodes.reduce((total,n)=>total+(!n.complete?n.charge/6*.125:0),0);
  const travel=m.carrying?(m.nodes.find(n=>n.id===m.carrying)?.returned||0):0;
  m.progress=Math.min(1,m.deposited*.25+partial+(m.carrying ? .125*(1+travel):0)+m.channel/64);
}
