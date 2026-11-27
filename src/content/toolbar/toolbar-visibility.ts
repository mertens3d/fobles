// @source-path [fobles] src/content/toolbar/toolbar-visibility.ts

import { getRuntimeSettings } from "../runtime-settings/runtime-settings";
import { setToolbarStoreVisible } from "./toolbar-store";
import type { ToolbarContext } from "./toolbarcontext.types";

const temporaryHideTimers = new WeakMap<Document, ReturnType<typeof setTimeout>>();

export function cancelTemporaryToolbarHide(doc: Document): void {
  const timer = temporaryHideTimers.get(doc);
  if (timer !== undefined) {
    clearTimeout(timer);
    temporaryHideTimers.delete(doc);
  }
}

export function temporarilyHideToolbar(context: ToolbarContext): void {
  cancelTemporaryToolbarHide(context.doc);
  context.setVisible(false);
  setToolbarStoreVisible(context.doc, false);
  const timer = setTimeout(() => {
    temporaryHideTimers.delete(context.doc);
    context.setVisible(true);
    setToolbarStoreVisible(context.doc, true);
  }, getRuntimeSettings().ui.temporaryOffDurationMs);
  temporaryHideTimers.set(context.doc, timer);
}