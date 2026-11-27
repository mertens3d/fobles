// @source-path [fobles] src/content/shared/ui/work-progress/handlers.ts

import type { MouseEvent } from "react";
import { WORKER_TASK_MANAGER_TOGGLE_EVENT } from "./work-progress.const";

export function handleWorkProgressClick(event: MouseEvent<HTMLButtonElement>): void {
  const win = event.currentTarget.ownerDocument.defaultView;
  if (win) {
    win.dispatchEvent(new win.CustomEvent(WORKER_TASK_MANAGER_TOGGLE_EVENT));
  }
}