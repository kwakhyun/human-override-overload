function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

export const DEFAULT_MAIN_WEAPON_ID = "pulse-rifle";
export const BEAM_SWORD_UNLOCK_REGION_ID = "glass-dune";

export const MAIN_WEAPONS = deepFreeze({
  "pulse-rifle": {
    id: "pulse-rifle",
    name: "PULSE RIFLE",
    koreanName: "펄스 소총",
    role: "원거리 제압",
    description: "조준한 방향으로 펄스탄을 연사합니다. 레벨이 오르면 산탄, 레일탄, 유도 로켓을 추가할 수 있습니다.",
    treeLabel: "사격 통제 트리",
    unlockRegionId: null,
  },
  "beam-sword": {
    id: "beam-sword",
    name: "BEAM SWORD",
    koreanName: "빔 소드",
    role: "근접 광역 섬멸",
    description: "가까운 적을 자동으로 벱니다. 레벨이 오르면 초승달 검기, 거대 검신, 섬광 돌진참 등을 익힐 수 있습니다.",
    treeLabel: "공명 검술 트리",
    unlockRegionId: BEAM_SWORD_UNLOCK_REGION_ID,
    unlockDescription: "유리 사구 최초 클리어",
  },
});

const ORDERED_MAIN_WEAPONS = Object.freeze(Object.values(MAIN_WEAPONS));

export function sanitizeMainWeaponId(value) {
  return Object.prototype.hasOwnProperty.call(MAIN_WEAPONS, value) ? value : DEFAULT_MAIN_WEAPON_ID;
}

export function getMainWeapon(value) {
  return MAIN_WEAPONS[sanitizeMainWeaponId(value)];
}

export function getMainWeapons() {
  return ORDERED_MAIN_WEAPONS;
}

export function isMainWeaponUnlocked(mainWeaponId, completedRegionIds = []) {
  const weapon = getMainWeapon(mainWeaponId);
  if (!weapon.unlockRegionId) return true;
  return Array.isArray(completedRegionIds) && completedRegionIds.includes(weapon.unlockRegionId);
}

export function sanitizeMainWeaponIdForProgression(value, completedRegionIds = []) {
  const weaponId = sanitizeMainWeaponId(value);
  return isMainWeaponUnlocked(weaponId, completedRegionIds) ? weaponId : DEFAULT_MAIN_WEAPON_ID;
}
