// Terminal Orbit is objective-driven. These definitions are shared by the map,
// deterministic simulation and asset manifest; completion never depends on kills.
function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
export const TERMINAL_REGION_IDS = Object.freeze(['eclipse-relay', 'ark-transit', 'sovereign-throne']);
export const TERMINAL_PATTERNS = freeze({
  'eclipse-relay': ['eclipseShelter', 'relayCrossfire', 'eclipseShelter', 'solarSweep'],
  'ark-transit': ['railBarrage', 'wakeMines', 'gravityWake', 'railBarrage', 'gravityWake', 'wakeMines'],
  'sovereign-throne': ['verdictGrid', 'memoryReplay', 'throneCollapse', 'verdictGrid'],
});

const rows = [
  { id: 'eclipse-relay', order: 7, name: 'ECLIPSE RELAY', koreanName: '일식 중계항',
    summary: '일식 포격을 피해 중계기 세 곳을 점령하고 지상과 궤도의 통신을 복구하세요.',
    description: '궤도 방주에서 구조 신호가 왔습니다. 중계기 세 곳을 원하는 순서로 점령한 뒤 중앙 송신대에서 14초간 신호를 보내세요.',
    objective: '중계기 3곳 점령 → 중앙 송신 → 헬리오스 격파',
    missionKind: 'relays', bossName: 'HELIO JUDGE', bossKo: '헬리오스 심판관', bossId: 'helio-judge',
    chamber: '일식 관측실', bossHp: 2400000, difficultyScalar: 2.35,
    prerequisiteRegionIds: ['neon-foundry', 'storm-spire', 'gene-vault'], unlockRegionIds: ['ark-transit'],
    enemies: '붉은 표식이 뜬 적이 있으면 점령이 멈춥니다. 해당 적을 처치하거나 원 안에서 대시하세요.',
    danger: '헬리오스가 공격할 때 작은 돌파 원 안에서 0.4초 버티세요. 다음 위치는 점선으로 표시됩니다. 연속 공격 중 패링은 한 번뿐입니다. 금색 신호에 맞추면 대시가 회복됩니다.',
    tip: '서쪽에서는 중앙에 머물고 동쪽에서는 바깥쪽을 따라 도세요. 남쪽에서는 두 접점을 모두 밟으세요. 조율을 마치고 대시하면 3.2초간 방해를 막습니다.',
    color: '#f4c978', secondary: '#75e6ee', rewards: [20, 20, 4],
  },
  { id: 'ark-transit', order: 8, name: 'ARK TRANSIT', koreanName: '방주 운송로',
    summary: '두 항로 중 하나를 골라 생존자들이 탄 방주를 도킹 베이까지 호송하세요.',
    description: '실종자로 기록된 사람들이 방주에 살아 있습니다. 방주 곁에서 적을 막으세요. 위쪽 항로는 짧지만 포격이 잦고, 아래쪽은 길지만 이동 중에 선체를 수리할 수 있습니다.',
    objective: '방주 접근 → 항로 선택 → 수송 완료 → 레비아탄 격파',
    missionKind: 'escort', bossName: 'CHRONO LEVIATHAN', bossKo: '크로노 레비아탄', bossId: 'chrono-leviathan',
    chamber: '방주 도킹 베이', bossHp: 2800000, difficultyScalar: 2.5,
    prerequisiteRegionIds: ['eclipse-relay'], unlockRegionIds: ['sovereign-throne'],
    enemies: '방주에 적이 붙으면 선체가 손상되고 이동이 멈춥니다. 호위 원 안에서 가까운 적부터 처치하세요.',
    danger: '1번 선로를 벗어났다가 청록색으로 바뀌면 돌아오세요. 기뢰가 터진 자리에 남은 잔향을 회수하거나 파문의 틈을 두 번 통과하면 반격 시간이 늘어납니다.',
    tip: '갈림길에서 원하는 항로의 원 안에 0.45초 머무르세요. 고속 항로에서는 선두에서 포격을 막고, 정비 항로에서는 후미를 수리한 뒤 선두로 돌아오세요. 보스전에서 쓸 지원이 충전됩니다.',
    color: '#77d9ee', secondary: '#ffb77c', rewards: [22, 22, 5],
  },
  { id: 'sovereign-throne', order: 9, name: 'SOVEREIGN THRONE', koreanName: '주권의 왕좌',
    summary: '인증 키 세 개를 중앙에 전달해 소버린의 판결 권한을 차단하세요.',
    description: '인증고의 작은 원 안에서는 키를 더 빨리 해독합니다. 키를 들고 귀환선을 지나세요. 기록 키는 스킬 대기시간을 줄이고, 생존 키는 내구도를 회복하며, 판결 키는 공명을 채웁니다.',
    objective: '인증 키 3개 회수·운반 → 최종 접속 → 소버린 격파',
    missionKind: 'keys', bossName: 'NULL SOVEREIGN', bossKo: '널 소버린', bossId: 'null-sovereign',
    chamber: '최종 판결실', bossHp: 3400000, difficultyScalar: 2.7,
    prerequisiteRegionIds: ['ark-transit'], unlockRegionIds: [],
    enemies: '이동하는 동안 경비대가 계속 몰려옵니다. 인증 키는 한 번에 하나씩만 운반할 수 있습니다.',
    danger: '반전 판결 때는 방금 폭발한 칸으로, 경로 재판 때는 지나온 길 밖으로 피하세요. 왕좌 붕괴 때는 피난 원을 따라 움직이세요.',
    tip: '최종 접속 16초 동안 역류가 네 번 일어납니다. 청록색 원에 들어가면 주변 탄환이 사라집니다. 원이 작아진 뒤 들어가면 적의 사격까지 끊습니다. 밖으로 나가도 접속한 시간은 유지됩니다.',
    color: '#ceadff', secondary: '#ff667f', rewards: [24, 24, 6],
  },
];

export const TERMINAL_CAMPAIGN = freeze(Object.fromEntries(rows.map(row => {
  const path = `./assets/overload/terminal-orbit/${row.id}`;
  return [row.id, Object.freeze({ ...row, clusterId: 'terminal-orbit', chapterId: 'chapter-04',
    chapterLabel: `CHAPTER ${String(row.order).padStart(2, '0')}`, enemyBudget: 1200,
    threatProfile: { label: '궤도 경비대 · 지속 증원', composition: '기동 드론 · 소총병 · 저격수', bossSignatures: row.danger },
    victoryRewards: { firstClear: { researchData: row.rewards[0], equipmentParts: row.rewards[1], augmentationCores: row.rewards[2] },
      repeatClear: { researchData: 10, equipmentParts: 8, augmentationCores: 3 } },
    boss: { id: row.bossId, name: row.bossName, maxHp: row.bossHp, phaseThresholds: [.7, .38], patterns: TERMINAL_PATTERNS[row.id] },
    assets: { dom: {
      thumbnail: { key: `${row.id}-scene`, path: `./assets/overload/campaign/routes/${row.id}.webp` },
      bossPortrait: { key: `${row.id}-forms`, path: `${path}/boss-forms.png` },
    }, battle: {
      sectors: [{ key: `${row.id}-floor`, path: `${path}/floor.webp` }],
      bossRoom: { key: `${row.id}-floor`, path: `${path}/floor.webp` },
      bossForms: { key: `${row.id}-forms`, path: `${path}/boss-forms.png`, columns: 3, rows: 1 },
    } },
  })];
})));

export const TERMINAL_COMBAT_CONFIGS = freeze(Object.fromEntries(rows.map(row => [row.id, {
  id: row.id, chapterId: 'chapter-04', bossName: row.bossName, enemyBudget: 1200,
  bossHp: row.bossHp, difficultyScalar: row.difficultyScalar, objective: row.objective, chamber: row.chamber,
  deploymentBeat: `${row.id}-deployment`, encounterBeat: `${row.id}-encounter`, victoryBeat: `${row.id}-destroyed`,
  traces: false,
}])));
