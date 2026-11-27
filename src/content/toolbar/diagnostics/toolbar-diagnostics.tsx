// @source-path [fobles] src/content/toolbar/diagnostics/toolbar-diagnostics.tsx

import { useEffect, useState } from "react";
import { getStructuralSettings, watchStructuralSettings } from "../../../shared/structural/structural-settings";
import { pickRelevantWorkProgress } from "../../foundation/workers/progress/work-progress-snapshot";
import { useWorkProgressSnapshots } from "../../shared/ui/work-progress/use-work-progress";
import { WorkProgress } from "../../shared/ui/work-progress/work-progress";
import { TOOLBAR_DIAGNOSTICS } from "./toolbar-diagnostics.const";
import { observeToolbarDiagnostics } from "./toolbar-diagnostics-subscription";
import type { ToolbarDiagnosticsProps } from "./toolbar-diagnostics.types";
import type { ToolbarDiagnosticsServices, ToolbarDiagnosticsState } from "./toolbar-diagnostics.types";

const services: ToolbarDiagnosticsServices = {
  getSettings: getStructuralSettings,
  watchSettings: watchStructuralSettings,
};

// Agent: Shows the most relevant registered work session (active first, then foreground, then most recent) with the
// Agent: same WorkProgress display and snapshot the Worker Monitor and owner footers use; other active sessions are counted.
// Agent: Mounted only while diagnostics are enabled, so the progress subscription lives only that long.
function ToolbarWorkProgress() {
  const { primary, others } = pickRelevantWorkProgress(useWorkProgressSnapshots());
  return (
    <section className={TOOLBAR_DIAGNOSTICS.CLASS} aria-label={TOOLBAR_DIAGNOSTICS.LABEL}>
      <WorkProgress snapshot={primary} others={others} idleLabel={TOOLBAR_DIAGNOSTICS.IDLE} />
    </section>
  );
}

export function ToolbarDiagnostics({ services: dependencies = services }: ToolbarDiagnosticsProps) {
  const [state, setState] = useState<ToolbarDiagnosticsState>({ enabled: false });
  useEffect(() => observeToolbarDiagnostics(dependencies, setState), [dependencies]);
  return state.enabled ? <ToolbarWorkProgress /> : null;
}
