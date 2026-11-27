# Worker iframe host

## Agents: layout and focus isolation

- `worker-iframe-host.ts` appends the hidden staging container directly to the host body when no diagnostic Worker Iframes window supplies a container. Its styles live in `content/styles/_iframe-workers.scss`.
- Keep hidden staging fixed at viewport `top: 0; left: 0`, clipped to 1px. An absolutely positioned container without coordinates uses its body-end static position: native child focus can then scroll the host to expose it.
- Confirmed on the live SPE ISE: loading a native Content Editor worker calls `scContentEditor.onLoad()` → `focusActiveItem()` → `contentTreeInnerPanel.focus()` (Content Editor.js line 1939). With the old absolute staging, that call changed host scrollY 0 → 117 while the ribbon's offsetTop remained 94 and viewport Y changed 94 → -23. The iframe was 152px high.
- With viewport-fixed staging, the same native worker load and active-tree focus preserved starting scrollY values 0, 53, and 117. Keep native worker focus/readiness/task behavior intact; do not override Sitecore focus methods or restore/reset host scrolling after load.
- Readiness is announced by `worker-tab-handler.ts` after the Sitecore item document stabilizes, not by an iframe load handler. Fobles does not focus or activate iframe workers on readiness; ownership only adds the worker banner.
- Worker Iframes window visibility must reconcile after `initializeRuntimeSettings()` resolves; an initial synchronous read can still contain the default `hideWorkerIframes: true` even when saved settings request the window. Run container attachment again when visibility changes so an existing hidden staging container is adopted by the visible diagnostic window.