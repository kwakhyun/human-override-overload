export function GuardianCue({ field, ultimate }) {
  const { phase, life, duration, breakValue } = field;
  const charging = phase === 'windup';
  const open = phase === 'recover' || phase === 'stagger';
  const beat = Math.min(1, Math.max(0, charging ? breakValue : life / (duration || 1)));
  const move = open ? (phase === 'stagger' ? '장갑 파괴' : '재정비') : field.move || '교전 중';
  const ready = ultimate?.rank > 0 && ultimate.cooldown <= 0;
  const tip = ready && phase === 'idle'
    ? `공격 예고 중 궁극기 적중 · 차단 +${field.counterPercent}%` : field.advice;
  const tone = open ? 'open' : charging ? 'windup' : 'active';
  return <section className={`duel-cue is-${tone}`} aria-label="중간 보스 대응">
    <header>{move}{charging && <sup className={field.countered ? 'is-amplified' : undefined}>
      {field.countered ? '강화 차단' : '차단'} {Math.floor(beat * 100)}%
    </sup>}</header>
    <p>{tip}</p>
    <time>{life > 0 ? `${(Math.ceil(life * 10) / 10).toFixed(1)}초` : ''}</time>
    <footer aria-hidden="true" style={{ '--beat': `${beat * 100}%`, '--perfect':'0%', '--reflect':'0%' }}><i/></footer>
  </section>;
}

export function FieldCue({ field, mission }) {
  if (!field || (mission && !field.notice)) return null;
  const { kind, advice, life } = field;
  return <section className={`field-cue is-${kind}`}>
    <span>{mission ? field.notice : advice}</span>
    {life > 0 && <time>{kind === 'volley' ? '발사' : `${field.direction}쪽 증원`} {(Math.ceil(life * 10) / 10).toFixed(1)}초</time>}
  </section>;
}
