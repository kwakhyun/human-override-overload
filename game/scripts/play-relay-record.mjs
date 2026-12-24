// Installed in the page after the production scene is ready. Observe the
// existing bridge without draining events, changing the game or entering a room.
export function installRelayReader() {
  const initial=window.scene, s=initial.state;
  const log=[], casts=new Set(), screenshots=[], secured=new Set();
  let entry=null, minBossHP=null, damageAtEntry=0, pending='', firstHit=null;
  const clock=()=>Number(s.time.toFixed(3));
  const profile=()=>({
    time:clock(),phase:s.phase,hp:s.player.hp,bossHp:s.boss.hp,
    stage:s.boss.stage,cast:s.boss.activePattern?.type,
  });
  window.relayQA={
    record(e) {
      if(e.type==='bossIntro'){
        entry={...profile(),damage:s.stats.damageTaken,fieldDodges:s.stats.perfectDodges,level:s.player.level};
        damageAtEntry=s.stats.damageTaken;
        minBossHP=s.player.hp;
      }
      if(e.type==='bossPatternTelegraph')casts.add(e.pattern);
      if(e.type==='bossParrySuccess')pending=e.perfect?'perfect-parry':'parry';
      if(e.type==='bossRageCounter')pending=e.perfect?'perfect-rage':'rage-counter';
      if(e.type==='helioEvade'||e.type==='chronoEvade')pending='precision-evade';
      if(e.type==='chronoRewind')pending='rewind-'+e.pattern;
      if(e.type==='playerHit'&&entry&&!firstHit)firstHit=profile();
      if(/^(boss|helio|chrono|scenario|midBoss|missionSignal|objectiveCheckpoint|rewardChosen|manualAbilityActivated|playerHit|perfectDodge|loss|win)/.test(e.type)){
        const data=Object.fromEntries(Object.entries(e).filter(([,v])=>['number','string','boolean'].includes(typeof v)));
        log.push({...profile(),...data,playerHp:s.player.hp});
      }
    },
    shot() {
      const b=s.boss, p=b.activePattern;
      if(s.status!=='running')return s.status;
      if(s.expedition.awaitingBossEntry)return 'gate';
      if(s.phase!=='boss')return '';
      minBossHP=Math.min(minBossHP??s.player.hp,s.player.hp);
      if(initial.narrativePaused)return 'boss-dialogue';
      if(p?.counter?.secured)secured.add(b.patternIndex);
      if(pending){const shot=pending; pending=''; return shot;}
      const h=p?.chrono||p?.helio;
      if(h?.blocker && h.goal)return 'mine-detour';
      if(h?.blocker)return 'mine-forecast';
      const timer=b.parryWindow||b.rageWarning;
      const left=h?.phase==='warning'?h.remaining:timer?.life;
      if(h?.spent && h.order>1 && h.phase==='warning')return 'followup-'+p.type;
      if(left<=.24+1e-6)return b.rageWarning?'rage-perfect-window':'perfect-window';
      if(left<=.52+1e-6)return b.rageWarning?'rage-parry-window':'parry-window';
      if(b.rageWarning)return 'rage';
      if(b.breach && b.weakness>0)return 'breach';
      if(p?.counter?.secured)return 'counter-secured';
      if(b.weakness>.2)return 'counter-open';
      if(p?.phase==='active'||h?.phase==='active')return 'fire-'+p.type;
      if(p?.phase==='warning'||h?.phase==='warning')return 'warning-'+p.type;
      return '';
    },
    capture(shot) {
      const b=s.boss;
      screenshots.push({...profile(),shot,remaining:b.activePattern?.chrono?.remaining??b.activePattern?.helio?.remaining??b.parryWindow?.life??b.rageWarning?.life});
    },
    result() {
      const b=s.boss, stats=s.stats;
      const terminal=log.filter(e=>e.type==='bossParrySuccess'&&e.terminal);
      return {
        sameScene:window.scene===initial,sameState:window.scene.state===s,
        events:window.run.events,log,screenshots,entry,firstHit,stage:b.stage,bossDead:b.dead,
        casts:[...casts],captured:secured.size,parries:stats.bossParries,perfect:stats.perfectParries,
        terminalParries:terminal.length,terminalPerfect:terminal.filter(e=>e.perfect).length,
        rage:stats.rageCounters,breaches:stats.bossBreaches,patternsHit:stats.bossPatternsHit,avoided:stats.bossPatternsDodged,
        fail:stats.defeatSource||window.run.reason||null,death:s.status==='defeat'?profile():null,
        fieldTime:entry?.time,fieldDodges:entry?.fieldDodges,minBossHP,
        bossTime:entry?Number((clock()-entry.time).toFixed(3)):null,
        remaining:entry?b.hp/b.maxHp:null,bossDamage:entry?entry.bossHp-b.hp:0,
        taken:entry?stats.damageTaken-damageAtEntry:0,
      };
    },
  };
}
