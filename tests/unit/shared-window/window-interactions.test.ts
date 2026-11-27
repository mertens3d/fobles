import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test, type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { Window as HappyWindow, type HTMLButtonElement, type HTMLDivElement } from "happy-dom";
import { act, createElement, Fragment, type MouseEvent } from "react";
import { createRoot } from "react-dom/client";
import type { ToolbarContext } from "../../../src/content/toolbar/toolbarcontext.types.ts";

const require = createRequire(import.meta.url);
const bundled = await build({
  stdin: {
    contents: `export { FoblesWindow } from "./src/content/shared/dialog/fobles-window.tsx";
      export { WorkerIframeWindow } from "./src/content/shell/worker-iframes/worker-iframe-window.tsx";
      export { setToolbarContext } from "./src/content/toolbar/toolbar-store.ts";
      export { handleToolbarClose } from "./src/content/toolbar/handlers.ts";
      export { cancelTemporaryToolbarHide } from "./src/content/toolbar/toolbar-visibility.ts";
      export { getRuntimeSettings } from "./src/content/runtime-settings/runtime-settings.ts";`,
    resolveDir: fileURLToPath(new URL("../../../", import.meta.url)),
  },
  bundle: true, write: false, platform: "node", format: "esm", jsx: "automatic",
  plugins: [{
    name: "window-test-react",
    setup(builder) {
      builder.onResolve({ filter: /^react(?:\/.*)?$/ }, (args) => ({
        path: pathToFileURL(require.resolve(args.path)).href, external: true,
      }));
    },
  }],
});
const { FoblesWindow, WorkerIframeWindow, setToolbarContext, handleToolbarClose, cancelTemporaryToolbarHide, getRuntimeSettings } =
  await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString("base64")}`) as
  typeof import("../../../src/content/shared/dialog/fobles-window.tsx") &
  typeof import("../../../src/content/shell/worker-iframes/worker-iframe-window.tsx") &
  typeof import("../../../src/content/toolbar/toolbar-store.ts") &
  typeof import("../../../src/content/toolbar/handlers.ts") &
  typeof import("../../../src/content/toolbar/toolbar-visibility.ts") &
  typeof import("../../../src/content/runtime-settings/runtime-settings.ts");

function environment(t: TestContext) {
  const win = new HappyWindow({ width: 1200, height: 800 });
  const writes: Record<string, unknown>[] = [];
  const storage = {
    get: () => Promise.resolve({}),
    set: (values: Record<string, unknown>) => {
      writes.push(values);
      return Promise.resolve();
    },
  };
  const globals = {
    window: win, document: win.document, Element: win.Element,
    HTMLElement: win.HTMLElement, HTMLDivElement: win.HTMLDivElement,
    chrome: { storage: { local: storage, sync: storage } }, IS_REACT_ACT_ENVIRONMENT: true,
  };
  const previous = new Map(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.entries(globals).forEach(([key, value]) => Object.defineProperty(globalThis, key, { configurable: true, value }));
  t.after(async () => {
    await win.happyDOM.close();
    previous.forEach((descriptor, key) => {
      if (descriptor) {
        Object.defineProperty(globalThis, key, descriptor);
      } else {
        Reflect.deleteProperty(globalThis, key);
      }
    });
  });
  return { win, writes };
}

async function update(action: () => void): Promise<void> {
  await act(async () => {
    action();
    await Promise.resolve();
  });
}

void test("minimized windows drag without restoring, redock on another minimize, and restore on request", async (t) => {
  const { win } = environment(t);
  const container = win.document.createElement("div");
  win.document.body.appendChild(container);
  const root = createRoot(container as unknown as HTMLElement);
  const props = {
    className: "test-window", defaultWidth: 400, defaultHeight: 300, minWidth: 200, minHeight: 150,
    title: "Test", children: "Content",
  };
  function render(restoreRequest?: number): void {
    root.render(createElement(Fragment, null,
      createElement(FoblesWindow, { ...props, id: "first", storageKey: "first", restoreRequest }),
      createElement(FoblesWindow, { ...props, id: "second", storageKey: "second" }),
    ));
  }
  try {
    await update(() => render());
    const first = container.querySelector<HTMLDivElement>("#first")!;
    const second = container.querySelector<HTMLDivElement>("#second")!;
    const original = { left: first.style.left, top: first.style.top, width: first.style.width, height: first.style.height };
    await update(() => first.querySelector<HTMLButtonElement>(".fobles-window-collapse")!.click());
    assert.ok(first.classList.contains("is-collapsed"));
    Object.defineProperty(first, "getBoundingClientRect", { value: () => ({ left: 12, top: 700, width: 300, height: 34 }) });
    const titlebar = first.querySelector(".fobles-window-titlebar")!;
    Object.defineProperties(titlebar, {
      setPointerCapture: { value() {} }, releasePointerCapture: { value() {} },
    });
    await update(() => titlebar.dispatchEvent(new win.PointerEvent("pointerdown", {
      bubbles: true, button: 0, pointerId: 1, clientX: 20, clientY: 710,
    })));
    await update(() => titlebar.dispatchEvent(new win.PointerEvent("pointermove", {
      bubbles: true, pointerId: 1, clientX: 120, clientY: 610,
    })));
    await update(() => titlebar.dispatchEvent(new win.PointerEvent("pointerup", { bubbles: true, pointerId: 1 })));
    assert.ok(first.classList.contains("is-collapsed"));
    assert.equal(first.style.getPropertyValue("--fobles-window-collapsed-left"), "112px");
    assert.equal(first.style.getPropertyValue("--fobles-window-collapsed-top"), "600px");
    await update(() => second.dispatchEvent(new win.PointerEvent("pointerdown", { bubbles: true, pointerId: 2 })));
    assert.equal(first.style.getPropertyValue("--fobles-window-collapsed-left"), "112px");
    await update(() => second.querySelector<HTMLButtonElement>(".fobles-window-collapse")!.click());
    assert.equal(first.style.getPropertyValue("--fobles-window-collapsed-left"), "12px");
    assert.equal(second.style.getPropertyValue("--fobles-window-collapsed-left"), "316px");
    await update(() => render(1));
    assert.equal(first.classList.contains("is-collapsed"), false);
    assert.deepEqual({ left: first.style.left, top: first.style.top, width: first.style.width, height: first.style.height }, original);
  } finally {
    await update(() => root.unmount());
  }
});

void test("Ctrl+close hides locally for the configured duration; persistent close cancels restoration", (t) => {
  const { win, writes } = environment(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  getRuntimeSettings().ui.temporaryOffDurationMs = 50;
  let visible = true;
  const context: ToolbarContext = {
    doc: win.document as unknown as Document, win: win as unknown as Window,
    placement: { corner: "upper-left", offsetX: 0, offsetY: 0 },
    setVisible: (next) => { visible = next; }, setPlacement() {}, onToggleFeatures() {},
  };
  setToolbarContext(context.doc, context);
  const close = (ctrlKey: boolean) => handleToolbarClose({ ctrlKey } as MouseEvent, context);
  close(true);
  assert.equal(visible, false);
  assert.ok(win.document.documentElement.classList.contains("fobles-ui-hidden"));
  assert.equal(writes.length, 0);
  t.mock.timers.tick(49);
  assert.equal(visible, false);
  t.mock.timers.tick(1);
  assert.equal(visible, true);
  assert.equal(win.document.documentElement.classList.contains("fobles-ui-hidden"), false);
  close(true);
  close(false);
  t.mock.timers.tick(50);
  assert.equal(visible, false);
  assert.deepEqual(writes, [{ foblesNavVisible: false }]);
  cancelTemporaryToolbarHide(context.doc);
});

void test("Worker Iframes restores saved visibility after delayed runtime settings and adopts staging", async (t) => {
  const { win } = environment(t);
  let resolveSettings!: (value: Record<string, unknown>) => void;
  const pendingSettings = new Promise<Record<string, unknown>>((resolve) => { resolveSettings = resolve; });
  const originalGet = chrome.storage.local.get;
  chrome.storage.local.get = ((keys: string[]) => keys.includes("fobles-runtime-settings")
    ? pendingSettings : Promise.resolve({})) as typeof chrome.storage.local.get;
  getRuntimeSettings().workerPool.hideWorkerIframes = true;
  const staging = win.document.createElement("div");
  staging.id = "fobles-worker-iframe-container";
  staging.className = "fobles-worker-iframe-container fobles-worker-iframe-container--hidden";
  const iframe = win.document.createElement("iframe");
  staging.append(iframe);
  win.document.body.append(staging);
  const container = win.document.createElement("div");
  win.document.body.append(container);
  const root = createRoot(container as unknown as HTMLElement);
  try {
    await update(() => root.render(createElement(WorkerIframeWindow)));
    assert.equal(container.querySelector("#fobles-worker-iframes"), null);
    assert.equal(staging.parentElement, win.document.body);
    await update(() => resolveSettings({
      "fobles-runtime-settings": { workerPool: { hideWorkerIframes: false } },
    }));
    assert.ok(container.querySelector("#fobles-worker-iframes"));
    assert.equal(staging.parentElement?.className, "fobles-worker-iframe-window-content");
    assert.ok(staging.classList.contains("fobles-worker-iframe-container--visible"));
    assert.equal(staging.classList.contains("fobles-worker-iframe-container--hidden"), false);
    assert.equal(staging.firstElementChild, iframe);
  } finally {
    await update(() => root.unmount());
    chrome.storage.local.get = originalGet;
  }
});