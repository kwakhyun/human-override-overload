import './terminal-mission.css';

function ProgressMarks({completed, total}) {
  if (!total) return null;
  return <span className="mission-marks" aria-label={`${total}개 중 ${completed}개 완료`}>
    {Array.from({length:total}, (_,i)=><i key={i} data-done={i<completed} />)}
  </span>;
}

export function TerminalMissionReadout({ mission }) {
  if (!mission || mission.complete) return null;
  const {ark, tactical, channeling, count, total, routeLabel, nextImpact} = mission;
  const target = mission.targets[0];
  const inRange = !!target && target.distance <= target.radius;
  const fork = ark && !mission.route && mission.targets.length === 2;
  const seconds = (mission.kind==='keys' ? 16 : 14)-mission.channel;
  const phase = mission.kind==='keys' ? '전달' : ark ? '경유지' : '점령';
  const hull = ark ? Math.ceil(ark.hp / ark.maxHp * 100) : null;
  const pulse = mission.kind==='keys' && channeling;
  const alert = nextImpact != null && !ark;
  const destination = fork ? '항로 선택' : inRange && ark ? routeLabel : ark ? '방주' : target?.label;
  const text = fork ? '' : !inRange ? target?.distance+'m' : channeling
    ? Math.max(0,Math.ceil(seconds))+'초 남음'
    : !ark ? Math.floor(target.progress*100)+'%' : '';
  return <section className="terminal-mission-readout" aria-label="작전 목표 안내">
    <div className="mission-status">
      {target && <span className="mission-destination">
        {!inRange && <i aria-hidden="true" style={{transform:`rotate(${target.angle}rad)`}}>➜</i>}
        {destination} {text}
      </span>}
      {ark ? <strong data-danger={hull<32}>선체 {hull}%{mission.reservedShield?' + 방호':''}</strong>
        : pulse ? <strong>차단 {mission.counters}회</strong>
        : <strong>{phase} {count}/{total}</strong>}
      {alert ? <time>{pulse?'역류':'포격'} {Math.max(.1,Math.ceil(nextImpact*10)/10).toFixed(1)}초</time>
        : mission.sniper ? <time>저격 · 옆으로</time>
        : mission.kind==='relays' ? <strong>충전 {mission.relayCharges}/3</strong>
        : ark && tactical?.alert ? <time>{tactical.alert}</time>
        : ark && mission.route ? <strong className="ark-reserve" data-route={mission.route}>충전 {ark.charges ?? 0}/3</strong>
        : <ProgressMarks completed={pulse?mission.counters:count} total={pulse?4:total}/>}
    </div>
    {tactical?.label && <div className="mission-tactic" data-tone={tactical.tone}>
      <b>{tactical.label}</b>
      <span>{tactical.detail}</span>
      {tactical.value>0 && <i style={{transform:`scaleX(${tactical.value})`}}/>}
    </div>}
  </section>;
}
