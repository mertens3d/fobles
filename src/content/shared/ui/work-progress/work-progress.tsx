// @source-path [fobles] src/content/shared/ui/work-progress/work-progress.tsx

import { workProgressPercent } from "../../../foundation/workers/progress/work-progress-snapshot";
import type { WorkProgressSnapshot } from "../../../foundation/workers/progress/work-progress.types";
import { handleWorkProgressClick } from "./handlers";
import { WORK_PROGRESS_TEXT } from "./work-progress.const";
import type { WorkProgressProps } from "./work-progress.types";

function taskText(snapshot: WorkProgressSnapshot): string {
  return snapshot.coolingDown ? WORK_PROGRESS_TEXT.COOLDOWN : snapshot.status === "active"
    ? snapshot.currentTask?.label ?? WORK_PROGRESS_TEXT.WAITING
    : WORK_PROGRESS_TEXT.IDLE;
}

export function WorkProgress({ snapshot, idleLabel = WORK_PROGRESS_TEXT.IDLE, others = 0 }: WorkProgressProps) {
  const status = snapshot?.status ?? "idle";
  const active = status === "active";
  const label = active ? snapshot?.label ?? idleLabel : idleLabel;
  const percent = active && snapshot ? workProgressPercent(snapshot) : 0;
  const count = active && snapshot ? `${snapshot.completed} / ${snapshot.max}` : "";
  const title = `${count ? `${label}: ${count}` : label}. ${WORK_PROGRESS_TEXT.MONITOR_HINT}`;
  return (
    <button type="button" className="fobles-work-progress" data-status={status}
      data-mode={status === "active" ? snapshot?.workClass : "idle"}
      title={title} aria-label={title} onClick={handleWorkProgressClick}>
      <span className="fobles-work-progress-body">
        <span className="fobles-work-progress-session">
          <span className="fobles-work-progress-track" role="progressbar" aria-label={label} aria-valuemin={0}
            aria-valuemax={100} aria-valuenow={percent}>
            <span className="fobles-work-progress-value" style={{ width: `${percent}%` }} />
          </span>
          <span className="fobles-work-progress-label">{active ? label : WORK_PROGRESS_TEXT.BLANK_TASK}</span>
          {count ? <span className="fobles-work-progress-count">{count}</span> : null}
          {active && others > 0 ? <span className="fobles-work-progress-more">+{others} more</span> : null}
        </span>
        <span className="fobles-work-progress-task">{active && snapshot ? taskText(snapshot) : idleLabel}</span>
      </span>
    </button>
  );
}
