// @source-path [fobles] src/content/toolbar/handlers.ts

import type { MouseEvent } from "react";
import { setFoblesNavVisible } from "../../shared/nav-settings";
import { setToolbarStoreVisible } from "./toolbar-store";
import { cancelTemporaryToolbarHide, temporarilyHideToolbar } from "./toolbar-visibility";
import type { ToolbarContext } from "./toolbarcontext.types";

export function handleToolbarClose(event: MouseEvent, context: ToolbarContext): void {
  if (event.ctrlKey) {
    temporarilyHideToolbar(context);
  } else {
    cancelTemporaryToolbarHide(context.doc);
    context.setVisible(false);
    setToolbarStoreVisible(context.doc, false);
    void setFoblesNavVisible(false);
  }
}