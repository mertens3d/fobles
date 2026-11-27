import { DEFAULT_TOOLBAR_PLACEMENT, SELECTORS, TOOLBAR_CORNERS } from "../constants/fobles-b.const";
import { type AllowedPage } from "../constants/constants.types";
import { MESSAGE, STORAGE } from "../constants/extension.const";
import type { ToolbarPlacement } from "../constants/constants.types";
import { extensionLog, setExtensionDebugEnabled } from "./logger";
import { getDebugSettings } from "../shared/debug-settings";
import { getPlacementForPage, setPlacementForPage } from "./toolbar-placement";
import { getFoblesNavVisible, setFoblesNavVisible } from "../shared/nav-settings";
import { getFoblesState, setFoblesState as setPersistedFoblesState } from "./state";
import type { MessageRequest } from "./content.types";
import { findAllowedPage, isKickUsersPath } from "./guard";
// import { resumeKickAllUsers } from "./features/jump-flyout";
import { injectToolbar, setToolbarPlacement, setToolbarVisible, type ToolbarContext } from "./toolbar";
import { applyPowerShellIseTabIdentity } from "./ise-tab-title";
import { toggleLightningBolt } from "./feature-toggle";

let foblesUiActive = false;
let foblesNavPlacement: ToolbarPlacement = DEFAULT_TOOLBAR_PLACEMENT;
let foblesNavVisible = true;
let pageEligible = false;
let currentAllowedPage: AllowedPage | null = null;
let toggleMessagesListening = false;

function getToolbarContext(): ToolbarContext {
  return {
    doc: document,
    win: window,
    placement: foblesNavPlacement,
    setPlacement: (placement) => {
      foblesNavPlacement = placement;
      if (currentAllowedPage) {
        void setPlacementForPage(currentAllowedPage.id, placement);
      }
    },
    setVisible: (visible) => {
      foblesNavVisible = visible;
    },
    onToggleFeatures: toggleLightningBolt,
  };
}

function showFoblesToolbar(): void {
  if (foblesUiActive) {
    return;
  }
  extensionLog.info("Activating Fobles UI");
  setPersistedFoblesState(true);
  injectToolbar(getToolbarContext());
  foblesUiActive = true;
}

function hideFoblesToolbar(): void {
  if (!foblesUiActive) {
    return;
  }
  extensionLog.info("Deactivating Fobles UI");
  setPersistedFoblesState(false);
  injectToolbar(getToolbarContext());
  foblesUiActive = false;
}

function notifyCurrentPageReady(): void {
  if (window.top !== window || !chrome.runtime?.sendMessage) {
    return;
  }
  void chrome.runtime.sendMessage({ action: MESSAGE.ACTION.PAGE_READY });
}

function listenForToggleMessages(): void {
  if (toggleMessagesListening) {
    return;
  }
  toggleMessagesListening = true;
  chrome.runtime?.onMessage?.addListener((request: MessageRequest, _sender: unknown, _sendResponse: unknown) => {
    if (request.action === MESSAGE.ACTION.TOGGLE_FOBLES) {
      const nextVisible = !foblesNavVisible;
      extensionLog.info("Hotkey triggered: toggle-fobles (nav visibility)", { nextVisible });
      void setFoblesNavVisible(nextVisible);
    } else if (request.action === MESSAGE.ACTION.TOGGLE_LBOLT) {
      extensionLog.info("Hotkey triggered: toggle-lbolt");
      toggleLightningBolt();
    }
  });
}

function listenForStorageChanges(): void {
  chrome.storage?.onChanged?.addListener((changes, areaName) => {
    if (areaName !== "sync") {
      return;
    }
    if (changes[STORAGE.KEY.DEBUG_LOGGING] || changes[STORAGE.KEY.SHOW_RELOAD_EXTENSION_BUTTON]) {
      void reconcileCurrentPage();
    }
    if (!pageEligible) {
      return;
    }
    const change = changes[STORAGE.KEY.FOBLES_NAV_VISIBLE];
    if (typeof change?.newValue === "boolean") {
      setToolbarVisible(getToolbarContext(), change.newValue);
    }
    if (!currentAllowedPage) {
      return;
    }
    const positionKey = `${STORAGE.KEY.FOBLES_NAV_POSITION}_${currentAllowedPage.id}`;
    const placement = changes[positionKey]?.newValue as ToolbarPlacement | undefined;
    if (
      placement &&
      TOOLBAR_CORNERS.includes(placement.corner) &&
      typeof placement.offsetX === "number" &&
      typeof placement.offsetY === "number"
    ) {
      setToolbarPlacement(getToolbarContext(), placement);
    }
  });
}

async function reconcileCurrentPage(): Promise<void> {
  const debug = await getDebugSettings();
  setExtensionDebugEnabled(debug.debugLogging);
  const allowedPage = findAllowedPage(window.location.pathname);
  currentAllowedPage = allowedPage;
  pageEligible = allowedPage !== null;
  const kickUsersPath = isKickUsersPath(window.location.pathname);
  if (!allowedPage) {
    document.querySelector(SELECTORS.TOOLBAR_CONTAINER)?.remove();
    return;
  }
  applyPowerShellIseTabIdentity();
  notifyCurrentPageReady();
  listenForToggleMessages();
  [foblesNavVisible, foblesNavPlacement] = await Promise.all([
    getFoblesNavVisible(),
    getPlacementForPage(allowedPage.id, allowedPage.defaultPlacement),
  ]);
  const shouldInitialize = getFoblesState();
  if (shouldInitialize || kickUsersPath) {
    showFoblesToolbar();
    setToolbarVisible(getToolbarContext(), foblesNavVisible);
  } else {
    extensionLog.debug("Fobles UI not activated: persisted state is OFF");
    setPersistedFoblesState(false);
    foblesUiActive = false;
  }
  // resumeKickAllUsers(document);
}

export function startToolbarRuntime(): void {
  listenForStorageChanges();
  void reconcileCurrentPage();
}
