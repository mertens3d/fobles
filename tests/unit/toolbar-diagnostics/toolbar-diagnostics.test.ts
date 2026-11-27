import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { Window, type HTMLButtonElement } from "happy-dom";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import type { ActivityEvent } from "../../../src/content/shared/activity/activity.types.ts";
import type { WorkProgressSnapshot } from "../../../src/content/foundation/workers/progress/work-progress.types.ts";
import type { StructuralSettings } from "../../../src/shared/structural/structural.types.ts";
import type { ToolbarDiagnosticsServices } from "../../../src/content/toolbar/diagnostics/toolbar-diagnostics.types.ts";
import type { WorkerPoolStatus } from "../../../src/content/foundation/workers/pool/pool.types.ts";

const require = createRequire(import.meta.url);
// Agent: One bundle, so the test drives the same progress registry and activity bus the toolbar subscribes to.
const bundled = await build({
  stdin: {
    contents: `export { ToolbarDiagnostics } from "./src/content/toolbar/diagnostics/toolbar-diagnostics.tsx";
      export { WorkProgressFooter } from "./src/content/shared/ui/reference-controls/work-progress-footer.tsx";
      export { WORKER_TASK_MANAGER_TOGGLE_EVENT } from "./src/content/shared/ui/work-progress/work-progress.const.ts";
      export { normalizeStructuralSettings } from "./src/shared/structural/structural-settings.ts";
      export { registerWorkProgress } from "./src/content/foundation/workers/progress/work-progress-registry.ts";
      export { pickRelevantWorkProgress, workProgressPercent } from "./src/content/foundation/workers/progress/work-progress-snapshot.ts";
      export { emitActivity } from "./src/content/shared/activity/activity-events.ts";`,
    resolveDir: fileURLToPath(new URL("../../../", import.meta.url)),
  },
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
  jsx: "automatic",
  plugins: [{
    name: "diagnostic-test-dependencies",
    setup(builder) {
      builder.onResolve({ filter: /^react(?:\/.*)?$/ }, (args) => ({
        path: pathToFileURL(require.resolve(args.path)).href, external: true,
      }));
    },
  }],
});
const {
  ToolbarDiagnostics,
  WorkProgressFooter,
  WORKER_TASK_MANAGER_TOGGLE_EVENT,
  emitActivity,
  normalizeStructuralSettings,
  pickRelevantWorkProgress,
  registerWorkProgress,
  workProgressPercent,
} = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString("base64")}`) as
  typeof import("../../../src/content/toolbar/diagnostics/toolbar-diagnostics.tsx") &
  typeof import("../../../src/content/shared/ui/reference-controls/work-progress-footer.tsx") &
  typeof import("../../../src/content/shared/ui/work-progress/work-progress.const.ts") &
  typeof import("../../../src/shared/structural/structural-settings.ts") &
  typeof import("../../../src/content/foundation/workers/progress/work-progress-registry.ts") &
  typeof import("../../../src/content/foundation/workers/progress/work-progress-snapshot.ts") &
  typeof import("../../../src/content/shared/activity/activity-events.ts");

const BLANK_TASK = "\u00a0";

function snapshot(
  sessionId: string,
  status: WorkProgressSnapshot["status"],
  workClass: WorkProgressSnapshot["workClass"],
  startedAt: number,
): WorkProgressSnapshot {
  return { sessionId, label: sessionId, completed: 0, max: 0, startedAt, status, workClass };
}

function workerActivity(requestId: string, activityId: string, state: ActivityEvent["state"]): Omit<ActivityEvent, "timestamp"> {
  return { activityId, requestId, kind: "get-quick-info", label: "Reading Quick Info", source: "worker", state };
}

async function update(action: () => void): Promise<void> {
  await act(async () => {
    action();
    await Promise.resolve();
  });
}

function sessionText(container: { querySelector: (selector: string) => { textContent: string | null } | null }): string {
  return container.querySelector(".fobles-work-progress-session")?.textContent ?? "";
}

function taskText(container: { querySelector: (selector: string) => { textContent: string | null } | null }): string {
  return container.querySelector(".fobles-work-progress-task")?.textContent ?? "";
}

void test("pickRelevantWorkProgress prefers active, then foreground, then newest, and falls back to a settled session", () => {
  assert.deepEqual(pickRelevantWorkProgress([]), { primary: undefined, others: 0 });
  const settledOld = snapshot("settled-old", "idle", "background", 1);
  const settledNew = snapshot("settled-new", "idle", "background", 2);
  const settledForeground = snapshot("settled-foreground", "idle", "foreground", 1);
  assert.deepEqual(pickRelevantWorkProgress([settledOld, settledNew]), { primary: settledNew, others: 0 });
  assert.equal(pickRelevantWorkProgress([settledNew, settledForeground]).primary, settledForeground);
  const activeBackground = snapshot("active-background", "active", "background", 0);
  const activeForeground = snapshot("active-foreground", "active", "foreground", 0);
  assert.deepEqual(
    pickRelevantWorkProgress([settledForeground, activeBackground, activeForeground]),
    { primary: activeForeground, others: 1 },
  );
});

void test("workProgressPercent shows settled sessions without work as complete", () => {
  assert.equal(workProgressPercent({ completed: 0, max: 0, status: "idle" }), 100);
  assert.equal(workProgressPercent({ completed: 0, max: 0, status: "active" }), 0);
  assert.equal(workProgressPercent({ completed: 1, max: 4, status: "active" }), 25);
});

void test("toolbar shares progress with tool footers and clears completed job details without changing its rows", async () => {
  const win = new Window();
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "window", { configurable: true, value: win });
  Object.defineProperty(globalThis, "document", { configurable: true, value: win.document });
  const environment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  environment.IS_REACT_ACT_ENVIRONMENT = true;
  const container = win.document.createElement("div");
  const root = createRoot(container as unknown as HTMLElement);
  let monitorToggles = 0;
  win.addEventListener(WORKER_TASK_MANAGER_TOGGLE_EVENT, () => { monitorToggles += 1; });
  let settingsListener: ((settings: StructuralSettings) => void) | undefined;
  const defaults = normalizeStructuralSettings(undefined);
  const services: ToolbarDiagnosticsServices = {
    getSettings: () => Promise.resolve(defaults),
    watchSettings: (listener) => {
      settingsListener = listener;
      return () => {
        settingsListener = undefined;
      };
    },
  };
  try {
    assert.equal(defaults.showToolbarDiagnostics, false);
    await update(() => {
      root.render(createElement(ToolbarDiagnostics, { services }));
    });
    assert.equal(container.innerHTML, "");

    await update(() => {
      settingsListener?.({ ...defaults, showToolbarDiagnostics: true });
    });
    assert.equal(sessionText(container), BLANK_TASK);
    assert.equal(taskText(container), "Idle");
    const toolbarButton = container.querySelector<HTMLButtonElement>("button.fobles-work-progress")!;
    assert.ok(toolbarButton);
    assert.equal(container.querySelectorAll("button").length, 1);
    assert.equal(toolbarButton.querySelector("div, button"), null);
    assert.match(toolbarButton.title, /Click for Worker Monitor/);
    await update(() => toolbarButton.click());
    assert.equal(monitorToggles, 1);

    const audit = registerWorkProgress("audit-session", "foreground");
    await update(() => {
      audit.describe({ title: "Auditing", target: "Search" });
      emitActivity(workerActivity("audit-session", "audit-task", "started"));
    });
    assert.match(sessionText(container), /Auditing "Search"/);
    assert.match(sessionText(container), /0 \/ 1/);
    assert.equal(taskText(container), "Reading Quick Info");
    assert.equal(container.querySelector(".fobles-work-progress")?.getAttribute("data-status"), "active");
    assert.equal(container.querySelector(".fobles-work-progress")?.getAttribute("data-mode"), "foreground");

    await update(() => {
      emitActivity(workerActivity("audit-session", "audit-task", "completed"));
    });
    assert.equal(sessionText(container), BLANK_TASK);
    assert.equal(container.querySelector(".fobles-work-progress-count"), null);
    assert.equal(container.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow"), "0");
    assert.doesNotMatch(container.querySelector(".fobles-work-progress")?.getAttribute("title") ?? "", /Auditing|Search|1 \/ 1/);
    assert.equal(taskText(container), "Idle");
    assert.equal(container.querySelector(".fobles-work-progress")?.getAttribute("data-status"), "idle");
    assert.equal(container.querySelector(".fobles-work-progress")?.getAttribute("data-mode"), "idle");

    const discovery = registerWorkProgress("discovery-session", "background");
    await update(() => {
      discovery.describe({ title: "Mapping Item Context" });
      emitActivity(workerActivity("discovery-session", "discovery-task", "started"));
    });
    assert.match(sessionText(container), /Mapping Item Context/);
    assert.doesNotMatch(sessionText(container), /more/);
    assert.equal(container.querySelector(".fobles-work-progress")?.getAttribute("data-mode"), "background");

    const poolStatus: WorkerPoolStatus = {
      hostTabId: 1, activeBackground: 0, activeForeground: 0, activeTasks: [], capacity: 3,
      maxBackgroundActive: 1, maxWorkers: 3, queuedBackground: 1, queuedForeground: 0,
      queuedTasks: [{ requestId: "discovery-session", taskId: "next-task", type: "get-children",
        url: "https://sitecore.example/editor", workClass: "background", phase: "queued" }],
      workerCount: 1, workers: [], backgroundCooldownRemainingMs: 3000,
    };
    await update(() => {
      emitActivity({ source: "worker-pool", activityId: "pool", kind: "pool", label: "Pool",
        state: "started", poolStatus });
    });
    assert.equal(taskText(container), "Cooldown");
    assert.match(sessionText(container), /Mapping Item Context/);
    assert.equal(container.querySelector(".fobles-work-progress")?.getAttribute("data-mode"), "background");

    await update(() => {
      emitActivity({ source: "worker-pool", activityId: "pool", kind: "pool", label: "Pool",
        state: "started", poolStatus: { ...poolStatus, backgroundCooldownRemainingMs: 0 } });
    });
    assert.equal(taskText(container), "Reading Quick Info");

    await update(() => {
      emitActivity(workerActivity("discovery-session", "discovery-task", "completed"));
    });
    assert.equal(sessionText(container), BLANK_TASK);
    assert.equal(taskText(container), "Idle");

    await update(() => {
      discovery.dispose();
      audit.dispose();
    });
    assert.equal(sessionText(container), BLANK_TASK);
    assert.equal(taskText(container), "Idle");
    assert.equal(container.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow"), "0");

    await update(() => {
      settingsListener?.({ ...defaults, showToolbarDiagnostics: false });
    });
    assert.equal(container.innerHTML, "");
    await update(() => {
      root.render(createElement(WorkProgressFooter, { workSessionId: "audit-session" }));
    });
    const footerButton = container.querySelector<HTMLButtonElement>(".fobles-reference-graph-toolbar-footer > button.fobles-work-progress")!;
    assert.ok(footerButton);
    assert.equal(container.querySelectorAll("button").length, 1);
    assert.match(footerButton.title, /Click for Worker Monitor/);
    await update(() => footerButton.click());
    assert.equal(monitorToggles, 2);
  } finally {
    await update(() => {
      root.unmount();
    });
    assert.equal(settingsListener, undefined);
    if (previousWindow) {
      Object.defineProperty(globalThis, "window", previousWindow);
    } else {
      Reflect.deleteProperty(globalThis, "window");
    }
    if (previousDocument) {
      Object.defineProperty(globalThis, "document", previousDocument);
    } else {
      Reflect.deleteProperty(globalThis, "document");
    }
    delete environment.IS_REACT_ACT_ENVIRONMENT;
    await win.happyDOM.close();
  }
});