/* Arc-style Cmd+T for Zen, as a WebExtension experiment.
 *
 * Press Cmd+T with nothing typed and the command bar lists ONLY the recent
 * tabs of the current space (plus Essentials), most recent first, with the
 * previous tab already highlighted. So Cmd+T, Enter jumps back to the last
 * page, and Down arrow goes further back. Typing gives the normal results.
 *
 * Runs in Zen's parent process (privileged), which is why it needs
 * extensions.experiments.enabled = true and, being unsigned,
 * xpinstall.signatures.required = false. Disabling or removing the add-on
 * unregisters it immediately.
 */

/* global ChromeUtils, Services */

const { ExtensionCommon } = ChromeUtils.importESModule(
  "resource://gre/modules/ExtensionCommon.sys.mjs"
);

const PROVIDER_NAME = "ArcStyleRecentTabs";
const MAX_RESULTS = 8;
const SKIP_URL = /^about:(blank|newtab|home)$/;

// Messages go to the Browser Console (Cmd+Shift+J): routine ones only when
// zen.arc-cmdt.debug is true in about:config, errors always.
function log(msg, always = false) {
  try {
    if (always || Services.prefs.getBoolPref("zen.arc-cmdt.debug", false)) {
      Services.console.logStringMessage("[arc-cmdt] " + msg);
    }
  } catch (e) {}
}

function tabUrl(tab) {
  try {
    return tab.linkedBrowser?.currentURI?.spec || "";
  } catch (e) {
    return "";
  }
}

// Tabs of the active space (and Essentials), most recently used first.
// Switching is done by url + container, so each pair is listed once, and
// pairs matching the current tab are left out (they would switch nowhere).
function recentTabs(win) {
  const { gBrowser, gZenWorkspaces } = win;
  const space = gZenWorkspaces.activeWorkspace;
  const current = gBrowser.selectedTab;
  const key = (url, tab) => url + "|" + (tab.userContextId || 0);
  const seen = new Set([key(tabUrl(current), current)]);
  const candidates = [...gBrowser.tabs]
    .filter(
      tab =>
        tab !== current &&
        !tab.closing &&
        !tab.hasAttribute("zen-empty-tab") &&
        !tab.hasAttribute("zen-glance-tab") &&
        (tab.hasAttribute("zen-essential") ||
          tab.getAttribute("zen-workspace-id") === space)
    )
    .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
  const result = [];
  for (const tab of candidates) {
    const url = tabUrl(tab);
    if (!url || SKIP_URL.test(url) || seen.has(key(url, tab))) {
      continue;
    }
    seen.add(key(url, tab));
    result.push({ tab, url });
    if (result.length >= MAX_RESULTS) {
      break;
    }
  }
  return result;
}

let registered = null; // { instance, provider }
let pendingObserver = null;

function register() {
  if (registered) {
    return;
  }
  const { UrlbarProvider, UrlbarUtils } = ChromeUtils.importESModule(
    "moz-src:///browser/components/urlbar/UrlbarUtils.sys.mjs"
  );
  const { UrlbarShared } = ChromeUtils.importESModule(
    "chrome://browser/content/urlbar/UrlbarShared.mjs"
  );
  const { UrlbarResult } = ChromeUtils.importESModule(
    "chrome://browser/content/urlbar/UrlbarResult.mjs"
  );
  const { ProvidersManager } = ChromeUtils.importESModule(
    "moz-src:///browser/components/urlbar/UrlbarProvidersManager.sys.mjs"
  );

  class ArcStyleRecentTabs extends UrlbarProvider {
    #windows = new WeakMap();

    get name() {
      return PROVIDER_NAME;
    }

    get type() {
      return UrlbarShared.PROVIDER_TYPE.PROFILE;
    }

    // Top sites use 1. Being higher means that while this provider is active
    // (Cmd+T, nothing typed) no other provider adds results.
    getPriority() {
      return 2;
    }

    async isActive(queryContext, controller) {
      if (
        queryContext.isPrivate ||
        queryContext.searchString ||
        queryContext.searchMode ||
        queryContext.restrictSource
      ) {
        return false;
      }
      const win = controller?.browserWindow;
      if (
        !win ||
        win.closed ||
        !win.gBrowser ||
        !win.gZenWorkspaces ||
        !win.gURLBar?.hasAttribute("zen-newtab") // only the Cmd+T command bar
      ) {
        return false;
      }
      this.#windows.set(queryContext, win);
      return true;
    }

    async startQuery(queryContext, addCallback) {
      const win = this.#windows.get(queryContext);
      if (!win || win.closed) {
        return;
      }
      const recent = recentTabs(win);
      log("Cmd+T opened: " + recent.length + " recent tabs listed");
      recent.forEach(({ tab, url }, i) => {
        const first = i === 0;
        const userContextId = tab.userContextId || 0;
        addCallback(
          this,
          new UrlbarResult({
            type: UrlbarShared.RESULT_TYPE.TAB_SWITCH,
            source: UrlbarShared.RESULT_SOURCE.TABS,
            // The first one is the heuristic result, which the command bar
            // pre-selects without touching the text, so Enter picks it.
            heuristic: first,
            group: first
              ? UrlbarShared.RESULT_GROUP.HEURISTIC_FALLBACK
              : UrlbarShared.RESULT_GROUP.GENERAL,
            payload: {
              url,
              title: tab.label || url,
              icon:
                (typeof tab.image === "string" && tab.image) ||
                UrlbarShared.getIconForUrl(url),
              userContext: UrlbarUtils.getUserContextData(userContextId),
              frecency: MAX_RESULTS - i,
            },
          })
        );
      });
    }
  }

  const instance = ProvidersManager.getInstanceForSap("urlbar");
  const existing = instance.getProvider(PROVIDER_NAME);
  if (existing) {
    // Left over from an earlier copy of this add-on (e.g. after an update).
    instance.unregisterProvider(existing);
  }
  const provider = new ArcStyleRecentTabs();
  instance.registerProvider(provider);
  registered = { instance, provider };
  log("registered");
}

function start() {
  try {
    register();
  } catch (e) {
    // Too early in startup for the URL bar modules: try again once the
    // first browser window has finished starting.
    log("waiting for the first window: " + e);
    pendingObserver = {
      observe() {
        Services.obs.removeObserver(pendingObserver, "browser-delayed-startup-finished");
        pendingObserver = null;
        try {
          register();
        } catch (e2) {
          log("FAILED to register: " + e2 + "\n" + (e2.stack || ""), true);
        }
      },
    };
    Services.obs.addObserver(pendingObserver, "browser-delayed-startup-finished");
  }
}

function stop() {
  if (pendingObserver) {
    Services.obs.removeObserver(pendingObserver, "browser-delayed-startup-finished");
    pendingObserver = null;
  }
  if (registered) {
    registered.instance.unregisterProvider(registered.provider);
    registered = null;
    log("unregistered");
  }
}

this.arcCmdt = class extends ExtensionCommon.ExtensionAPI {
  onStartup() {
    start();
  }

  onShutdown(isAppShutdown) {
    if (!isAppShutdown) {
      stop();
    }
  }

  getAPI() {
    return { arcCmdt: {} };
  }
};
