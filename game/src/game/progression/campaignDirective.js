import { getCampaignRegions } from "../content/campaign.js";

// Guidance follows the same region and briefing gates as the campaign.
export function getCampaignDirective(slot) {
  const regions = getCampaignRegions();
  const completed = new Set(slot?.completedRegionIds || []);
  const flags = new Set(slot?.storyFlags || []);
  const cleared = regions.filter((region) => completed.has(region.id)).length;
  if (cleared === regions.length) return {
    title: "모든 권역 해방 완료", detail: "최고 기록을 경신하거나 기지 방어전에서 새 전술을 시험하세요.",
    action: "최고 기록에 도전", target: "regions", cleared, total: regions.length,
  };
  const next = regions.find((region) => !completed.has(region.id)
    && slot?.unlockedRegionIds?.includes(region.id)
    && (!region.briefingFlag || flags.has(region.briefingFlag)));
  return {
    title: next ? `${next.koreanName} 작전 준비` : "다음 작전을 준비하세요",
    detail: next ? `작전 지도에서 ${next.koreanName} 구역을 선택하세요.` : "전투원과 장비를 확인한 뒤 출격하세요.",
    action: cleared === 0 ? "첫 작전 준비" : "다음 작전 준비", target: "regions",
    regionId: next?.id || null, cleared, total: regions.length,
  };
}
