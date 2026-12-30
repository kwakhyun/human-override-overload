import './terminal-mission.css';

function ProgressMarks({completed, total}) {
  if (!total) return null;
  return <span className="mission-marks" aria-label={`${total}개 중 ${completed}개 완료`}>
    {Array.from({length:total}, (_,i)=><i key={i} data-done={i<completed} />)}
  </span>;
}

// Zoom the minimap only while working inside a small objective. Preserve
// north-up orientation and the actual radii of all interaction zones.
export function MissionInset({ mission, player, enemies }) {
  const target = mission.targets[0];
  const { markers, inner } = mission.detail;
  const unit = 36 / target.radius;
  const x = world => 50 + (world - target.x) * unit;
  const y = world => 50 + (world - target.y) * unit;
  return <svg className="mission-inset" viewBox="0 0 100 100">
    <path d="M0 50H100 M50 0V100" stroke="#648595" opacity=".35"/>
    <circle cx="50" cy="50" r="36" fill="#113241" stroke="#7cd8db" strokeWidth="2"/>
    {inner > 0 && <circle cx="50" cy="50" r={inner * unit} fill="#061320" stroke="#719399" strokeDasharray="4 3"/>}
    {mission.ark && <path d="M50 42L56 50 50 58 44 50Z" fill="#83dfec"/>}
    {markers.map((m, i) => <g key={i} transform={`translate(${x(m.x)} ${y(m.y)})`}
      stroke={m.kind === 'guard' ? '#ffcf76' : '#79ffbf'} strokeWidth="2.5" fill="#21625c">
      <circle r={m.radius * unit} strokeDasharray={m.kind === 'pad' ? '5 2' : undefined} />
      {m.kind === 'repair' && <path d="M-6 0H6 M0 -6V6" strokeWidth="4" />}
      {m.kind === 'counter' && <circle r="5" fill="#abffdc" />}
    </g>)}
    {enemies.map(enemy => <circle key={enemy.id} cx={x(enemy.x * 4096)} cy={y(enemy.y * 4096)}
      r={enemy.elite ? 4 : 2.9} fill="#ff7089" stroke="#47121a"/>)}
    <path d="M0 -8L7 7 0 4 -7 7Z" transform={`translate(${x(player.x * 4096)} ${y(player.y * 4096)})`}
      stroke="#02131a" strokeWidth="2" fill="#fff" />
  </svg>;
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
        : pulse && mission.sniper && alert ? <time>저격 · 옆으로</time>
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
