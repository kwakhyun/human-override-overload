import { useRef } from "react";
import { useDialogFocusTrap } from "../useDialogFocusTrap.js";

// The idle limit restarts for every file, even on a slow connection.
export function watchBattleLoad(onFailure, idleMs = 25000) {
  let timer;
  let active = true;
  function stop() {
    active = false;
    clearTimeout(timer);
  }
  function fail(reason) {
    if (!active) return;
    stop();
    onFailure(reason);
  }
  function progress() {
    if (!active) return;
    clearTimeout(timer);
    timer = setTimeout(() => fail("timeout"), idleMs);
  }
  progress();
  return { progress, fail, stop };
}

export function BattleLoadFailure({ reason, onRetry, onBack, backLabel }) {
  const ref = useRef(null);
  useDialogFocusTrap(ref, true);
  const reload = reason === "module";
  return (
    <section ref={ref} className="battle-load-failure" role="alertdialog" aria-modal="true" aria-labelledby="battle-failure-title" aria-describedby="battle-failure-copy">
      <div>
        <h2 id="battle-failure-title">{reason === "boss" ? "보스 구역 연결이 끊겼습니다" : "전투를 시작하지 못했습니다"}</h2>
        <p id="battle-failure-copy">{reload
          ? "전투 프로그램을 불러오지 못했습니다. 연결을 확인한 뒤 게임을 다시 열어 주세요."
          : reason === "boss" ? "다시 시도하면 현재 레벨과 획득한 보상을 유지한 채 보스전으로 이어집니다. 복귀하면 이번 작전이 종료됩니다."
          : reason === "runtime" ? "전투 화면을 열지 못했습니다. 다른 탭을 닫고 다시 시도해 주세요."
          : "전투 자료를 불러오지 못했습니다. 연결을 확인하고 다시 시도해 주세요."}</p>
        <footer>
          {onBack && <button type="button" onClick={onBack}>{backLabel || "기지로 복귀"}</button>}
          <button type="button" data-dialog-initial-focus onClick={reload ? () => window.location.reload() : onRetry}>
            {reload ? "게임 다시 열기" : "다시 시도"}
          </button>
        </footer>
      </div>
    </section>
  );
}
