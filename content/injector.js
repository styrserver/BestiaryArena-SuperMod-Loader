// Polyfill for Chrome and Firefox WebExtensions
if (typeof window.browser === 'undefined') {
  window.browser = window.chrome;
}

window.browserAPI = window.browserAPI || (typeof browser !== 'undefined' ? browser : (typeof chrome !== 'undefined' ? chrome : null));

// Console verbosity is owned by content/ba-logger.js (loaded before this file in
// the manifest); it also keeps `window.BESTIARY_DEBUG` (legacy alias) in sync with
// the `verbose` level. Only seed it if ba-logger somehow has not run yet.
if (typeof window.BESTIARY_DEBUG === 'undefined') {
  window.BESTIARY_DEBUG = localStorage.getItem('ba-log-level') === 'verbose'
    || (localStorage.getItem('bestiary-debug') === 'true' && !localStorage.getItem('ba-log-level'));
}

// Match upstream Chrome: inject only in the top frame (game document), not ad/utility iframes.
const IS_TOP_FRAME = window === window.top;

// The private window of the Speedrun tab (Challenges) opens the game with #speedrun=<category>. Every game tab of that
// private session then gets only the timer (content/speedrun.js) and no mods. localStorage of a private session is
// its own and is gone when its windows close, so the normal window never gets this flag. A browser that does not tell
// whether the tab is private only marks this one tab. So does Orion on iOS, which calls its private tabs not private.
/** The player name that the Speedrun tab left in the extension's storage. '' when there is none or a phone browser does not answer: the timer must load anyway. */
async function readSpeedrunName() {
  try {
    const stored = await Promise.race([
      browserAPI.storage.local.get('speedrun-player-name'),
      new Promise((resolve) => setTimeout(resolve, 2000))
    ]);
    return stored?.['speedrun-player-name'] || '';
  } catch (error) {
    console.warn('[Injector] Could not read the player name for the speedrun:', error);
    return '';
  }
}
let speedrunNameReady = Promise.resolve();
const SPEEDRUN_ONLY = (() => {
  const isPrivate = browserAPI?.extension?.inIncognitoContext;
  if (isPrivate === false && !getExtensionUrlApi()?.isIOS()) return false;
  const store = isPrivate ? localStorage : sessionStorage;
  const match = window.location.hash.match(/^#speedrun(?:=([a-z0-9-]*)(?:\/.*)?)?$/);
  if (match) {
    console.log('[Injector] Speedrun link opened, private tab:', isPrivate);
    const saveProfile = (name) => store.setItem('ba-speedrun', JSON.stringify({ name, category: match[1] || '', fresh: true }));
    saveProfile('');
    // A name in the link (versions before 6.1.4) is ignored
    speedrunNameReady = readSpeedrunName().then(saveProfile);
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  }
  return store.getItem('ba-speedrun') !== null;
})();
// What the extension may still ask of a speedrun tab; everything else could start a mod there.
const SPEEDRUN_ACTIONS = new Set(['checkAPI', 'getDeviceInfo', 'updateLogLevel']);

const LOADER_ERROR_STORAGE_KEY = 'ba-loader-errors';
const MAX_LOADER_ERRORS = 300;
// Drop an identical error (same source + message + detail) if one was already
// recorded within this window. Native code and some mods can emit the exact same
// failure hundreds of times in a burst, which otherwise floods the log.
const LOADER_ERROR_DEDUPE_MS = 10000;
// Read at load: the version that produced the errors, even if the extension updates while the tab stays open.
const LOADER_VERSION = browserAPI?.runtime?.getManifest?.().version;
let loaderErrorBuffer = [];
let loaderErrorFlushTimer = null;
const loaderErrorLastSeen = new Map();

function getLoaderErrorContext() {
  const ua = navigator.userAgent || '';
  return {
    mobile: /iPhone|iPad|iPod|Android|Orion/i.test(ua),
    ua: ua.slice(0, 120)
  };
}

function getDeviceInfo() {
  const ua = navigator.userAgent || '';
  const mobile = window.BestiaryPlatform?.isMobileWebExtension?.()
    ?? /iPhone|iPad|iPod|Android|Orion/i.test(ua);
  return {
    userAgent: ua,
    platform: navigator.platform || 'unknown',
    language: navigator.language || '',
    mobile,
    url: location.href
  };
}

function appendLoaderError(entry) {
  if (!IS_TOP_FRAME) return;
  if ((entry.level || 'error') !== 'error') return;
  try {
    const now = Date.now();
    // Flag fatal client-side crashes for the runtime crash-recovery watcher even
    // when Next.js never renders a readable error page (its root error boundary
    // can re-throw while rendering its own fallback, leaving the React root blank).
    // Every recorded error from both worlds funnels through here, so this is the
    // one reliable cross-world signal.
    if (/client-side exception|Node\.insertBefore|is not a child of this node|Minified React error #(?:418|423|425)/i
      .test(`${entry.source || ''} ${entry.message || ''} ${entry.detail || ''}`)) {
      window.__BA_RUNTIME_CRASH_SIGNAL__ = true;
    }
    // \x1f (unit separator) joins the fields so ordinary punctuation in a message
    // can't forge a collision with a different source/detail split.
    const signature = `${entry.source || 'unknown'}\x1f${entry.message || ''}\x1f${entry.detail || ''}`;
    const lastSeen = loaderErrorLastSeen.get(signature);
    if (lastSeen != null && now - lastSeen < LOADER_ERROR_DEDUPE_MS) {
      // Keep the timestamp of the entry we actually recorded so a persistent
      // error still lands in the log at most once per window, not never.
      return;
    }
    loaderErrorLastSeen.set(signature, now);
    if (loaderErrorLastSeen.size > MAX_LOADER_ERRORS * 2) {
      for (const [key, ts] of loaderErrorLastSeen) {
        if (now - ts >= LOADER_ERROR_DEDUPE_MS) loaderErrorLastSeen.delete(key);
      }
    }
    const fullEntry = {
      ts: now,
      version: LOADER_VERSION,
      level: entry.level || 'error',
      source: entry.source || 'unknown',
      message: entry.message || '',
      detail: entry.detail || undefined,
      ...getLoaderErrorContext()
    };
    loaderErrorBuffer.push(fullEntry);
    if (loaderErrorBuffer.length > MAX_LOADER_ERRORS) {
      loaderErrorBuffer = loaderErrorBuffer.slice(-MAX_LOADER_ERRORS);
    }
    scheduleLoaderErrorFlush();
  } catch {
    // ignore logging failures
  }
}

function scheduleLoaderErrorFlush() {
  if (loaderErrorFlushTimer) return;
  loaderErrorFlushTimer = setTimeout(flushLoaderErrorsToStorage, 300);
}

function flushLoaderErrorsToStorage(callback) {
  if (loaderErrorFlushTimer) {
    clearTimeout(loaderErrorFlushTimer);
    loaderErrorFlushTimer = null;
  }
  if (!browserAPI?.storage?.local) {
    if (callback) callback(loaderErrorBuffer.slice());
    return;
  }
  if (loaderErrorBuffer.length === 0) {
    if (callback) {
      browserAPI.storage.local.get([LOADER_ERROR_STORAGE_KEY], (result) => {
        callback(Array.isArray(result[LOADER_ERROR_STORAGE_KEY]) ? result[LOADER_ERROR_STORAGE_KEY] : []);
      });
    }
    return;
  }
  browserAPI.storage.local.get([LOADER_ERROR_STORAGE_KEY], (result) => {
    const existing = Array.isArray(result[LOADER_ERROR_STORAGE_KEY]) ? result[LOADER_ERROR_STORAGE_KEY] : [];
    const merged = [...existing, ...loaderErrorBuffer].slice(-MAX_LOADER_ERRORS);
    loaderErrorBuffer = [];
    browserAPI.storage.local.set({ [LOADER_ERROR_STORAGE_KEY]: merged }, () => {
      if (callback) callback(merged);
    });
  });
}

function getMergedLoaderErrors(callback) {
  flushLoaderErrorsToStorage((stored) => {
    const merged = [...stored, ...loaderErrorBuffer].slice(-MAX_LOADER_ERRORS);
    callback(merged);
  });
}

function clearStoredLoaderErrors(callback) {
  loaderErrorBuffer = [];
  if (loaderErrorFlushTimer) {
    clearTimeout(loaderErrorFlushTimer);
    loaderErrorFlushTimer = null;
  }
  if (browserAPI?.storage?.local) {
    browserAPI.storage.local.set({ [LOADER_ERROR_STORAGE_KEY]: [] }, callback || (() => {}));
  } else if (callback) {
    callback();
  }
}

// Mirror Mod Settings' "Disable auto-reload" into extension storage. The background
// worker's browser-error-page recovery (background.js scheduleDeadTabRecovery) can't
// read the page's localStorage, and by the time it runs no page code is alive.
const AUTO_RELOAD_DISABLED_STORAGE_KEY = 'ba-disable-auto-reload';
let mirroredAutoReloadDisabled = null;

function mirrorAutoReloadDisabled(disabled) {
  if (!IS_TOP_FRAME || !browserAPI?.storage?.local) return;
  const value = disabled === true;
  if (value === mirroredAutoReloadDisabled) return;
  mirroredAutoReloadDisabled = value;
  try {
    browserAPI.storage.local.set({ [AUTO_RELOAD_DISABLED_STORAGE_KEY]: value });
  } catch {
    // ignore storage failures
  }
}

// Mirror "this player is a Firebase admin" (reported by Mod Settings) for the popup, which hides
// admin-only patch notes from everyone else. Cosmetic: nothing is protected by it.
const ADMIN_STATUS_STORAGE_KEY = 'ba-is-admin';
let mirroredAdminStatus = null;

function mirrorAdminStatus(isAdmin) {
  if (!IS_TOP_FRAME || !browserAPI?.storage?.local) return;
  const value = isAdmin === true;
  if (value === mirroredAdminStatus) return;
  mirroredAdminStatus = value;
  try {
    browserAPI.storage.local.set({ [ADMIN_STATUS_STORAGE_KEY]: value });
  } catch {
    // ignore storage failures
  }
}

try {
  const savedModSettings = JSON.parse(localStorage.getItem('better-ui-config') || 'null');
  mirrorAutoReloadDisabled(savedModSettings?.disableAutoReload === true);
} catch {
  mirrorAutoReloadDisabled(false);
}

// Board Advisor (removed December 2025) left its sandbox runs behind, up to 1 GB, and nothing reads them anymore.
// Deleting a database that does not exist is a harmless no-op, so this needs no "already done" flag.
if (IS_TOP_FRAME) {
  try {
    const request = indexedDB.deleteDatabase('BestiaryArena_SandboxRuns');
    request.onerror = () => console.warn('Could not delete the old Board Advisor database:', request.error);
  } catch (error) {
    console.warn('Could not delete the old Board Advisor database:', error);
  }
}

window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  if (event.data?.from === 'BA_LOADER_ERROR' && event.data.entry) {
    appendLoaderError(event.data.entry);
  } else if (event.data?.from === 'BA_AUTO_RELOAD_PREF') {
    mirrorAutoReloadDisabled(event.data.disabled);
  } else if (event.data?.from === 'BA_ADMIN_STATUS') {
    mirrorAdminStatus(event.data.isAdmin);
  }
});

// ba-logger.js routes every console.error / console.warn / uncaught error in this
// isolated world here. Drain anything it buffered before this point, then keep
// receiving new entries.
globalThis.__BA_recordLoaderError = appendLoaderError;
if (Array.isArray(globalThis.__BA_LOGGER_PENDING__)) {
  const pending = globalThis.__BA_LOGGER_PENDING__.splice(0);
  for (const entry of pending) appendLoaderError(entry);
}

if (!IS_TOP_FRAME) {
  console.log('[Injector] Skipping subframe — mod loader runs in the top frame only');
}

// Catch React hydration failures as early as possible (before mod scripts run).
if (IS_TOP_FRAME && !window.__BA_HYDRATION_ERROR_LISTENER__) {
  window.__BA_HYDRATION_ERROR_LISTENER__ = true;
  window.__BA_REACT_HYDRATION_ERROR__ = false;
  window.addEventListener('error', (event) => {
    const msg = event?.message || '';
    if (msg.includes('Minified React error #418') || msg.includes('Minified React error #423')) {
      window.__BA_REACT_HYDRATION_ERROR__ = true;
      console.warn('[Injector] React hydration error detected:', msg);
    }
  });
}

// Recover from Next.js runtime error pages ("Application error: a client-side exception…").
if (IS_TOP_FRAME && !window.__BA_RUNTIME_CRASH_RECOVERY__) {
  window.__BA_RUNTIME_CRASH_RECOVERY__ = true;

  const CRASH_RECOVERY_RETRY_KEY = 'ba-runtime-crash-retry-times';
  const CRASH_RECOVERY_RETRY_COUNT_LEGACY_KEY = 'ba-runtime-crash-retry-count';
  const MAX_CRASH_RECOVERY_RETRIES = 3;
  const CRASH_RECOVERY_WINDOW_MS = 60 * 1000;
  // Escalating backoff: reload almost immediately the first time, then give the
  // page progressively more room so a deterministic-on-load crash can't burn the
  // whole retry budget in a few seconds. Index is clamped to the last entry.
  const CRASH_RECOVERY_DELAYS_MS = [600, 5000, 15000];
  let crashRecoveryScheduled = false;
  let crashRecoveryLimitLogged = false;
  let crashRecoveryDisabledLogged = false;
  let crashRecoveryRelaxedLogged = false;

  // Recovery decisions are console.warn (level-gated, never stored). Mirror each
  // one into the Error Log so "why didn't the page auto-refresh?" is answerable
  // from a captured log. Dedupe in appendLoaderError keeps repeats to one/window.
  function recordRecoveryDiagnostic(message, detail) {
    try {
      appendLoaderError({ level: 'error', source: 'Injector', message, detail });
    } catch {
      // ignore logging failures
    }
  }

  function readCrashRecoveryRetryTimes() {
    try {
      const raw = sessionStorage.getItem(CRASH_RECOVERY_RETRY_KEY);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      const cutoff = Date.now() - CRASH_RECOVERY_WINDOW_MS;
      return parsed.filter((stamp) => typeof stamp === 'number' && stamp > cutoff);
    } catch {
      return [];
    }
  }

  function writeCrashRecoveryRetryTimes(stamps) {
    try {
      sessionStorage.setItem(CRASH_RECOVERY_RETRY_KEY, JSON.stringify(stamps));
      sessionStorage.removeItem(CRASH_RECOVERY_RETRY_COUNT_LEGACY_KEY);
    } catch {
      // ignore storage failures
    }
  }

  function getCrashRecoveryRetryCount() {
    return readCrashRecoveryRetryTimes().length;
  }

  function incrementCrashRecoveryRetryCount() {
    const nextStamps = readCrashRecoveryRetryTimes();
    nextStamps.push(Date.now());
    writeCrashRecoveryRetryTimes(nextStamps);
    return nextStamps.length;
  }

  function resetCrashRecoveryRetryCount() {
    try {
      sessionStorage.removeItem(CRASH_RECOVERY_RETRY_KEY);
      sessionStorage.removeItem(CRASH_RECOVERY_RETRY_COUNT_LEGACY_KEY);
    } catch {
      // ignore storage failures
    }
  }

  window.__BA_RESET_CRASH_RECOVERY_RETRY__ = resetCrashRecoveryRetryCount;

  function isRuntimeAutoReloadDisabled() {
    try {
      return window.betterUIConfig?.disableAutoReload === true;
    } catch {
      return false;
    }
  }

  function isNextJsClientErrorPage() {
    if (document.querySelector('.next-error-h1')) return true;

    const bodyText = document.body?.innerText || '';
    if (/application error:\s*a client-side exception/i.test(bodyText)) return true;

    const headings = document.querySelectorAll('h1, h2');
    for (const heading of headings) {
      const text = (heading.textContent || '').toLowerCase();
      if (text.includes('client-side exception') || text.includes('application error')) {
        return true;
      }
    }

    // Fallback for the blank-page case: a fatal client-side error was recorded
    // this session and the React root has been torn down to nothing. Next.js's
    // own error page never rendered, so none of the checks above can see it.
    if (window.__BA_RUNTIME_CRASH_SIGNAL__) {
      const root = document.getElementById('__next') || document.querySelector('#root');
      if (root && root.childElementCount === 0) {
        return true;
      }
    }

    return false;
  }

  function scheduleCrashRecoveryReload() {
    if (!isNextJsClientErrorPage() || crashRecoveryScheduled) return;

    if (isRuntimeAutoReloadDisabled()) {
      if (!crashRecoveryDisabledLogged) {
        crashRecoveryDisabledLogged = true;
        console.warn('[Injector] Runtime crash detected but auto-reload is disabled in Mod Settings');
        recordRecoveryDiagnostic('Runtime crash detected — auto-reload skipped (disabled in Mod Settings)');
      }
      return;
    }

    if (window.BestiaryPlatform?.prefersRelaxedLoader?.()) {
      if (!crashRecoveryRelaxedLogged) {
        crashRecoveryRelaxedLogged = true;
        console.warn('[Injector] Runtime crash detected (relaxed loader: no auto-refresh)');
        recordRecoveryDiagnostic('Runtime crash detected — auto-reload skipped (relaxed loader)');
      }
      return;
    }

    const retryCount = getCrashRecoveryRetryCount();
    if (retryCount >= MAX_CRASH_RECOVERY_RETRIES) {
      if (!crashRecoveryLimitLogged) {
        crashRecoveryLimitLogged = true;
        console.warn('[Injector] Runtime crash detected — auto-refresh retry limit reached');
        recordRecoveryDiagnostic(
          `Runtime crash detected — auto-reload skipped (retry limit ${MAX_CRASH_RECOVERY_RETRIES} reached in ${Math.round(CRASH_RECOVERY_WINDOW_MS / 1000)}s window)`
        );
      }
      return;
    }

    crashRecoveryScheduled = true;
    const attempt = incrementCrashRecoveryRetryCount();
    const delayMs = CRASH_RECOVERY_DELAYS_MS[Math.min(attempt - 1, CRASH_RECOVERY_DELAYS_MS.length - 1)];
    console.warn(
      `[Injector] Next.js client error page detected — refreshing in ${Math.round(delayMs / 1000)}s (${attempt}/${MAX_CRASH_RECOVERY_RETRIES})`
    );
    recordRecoveryDiagnostic(
      `Runtime crash detected — auto-reloading in ${Math.round(delayMs / 1000)}s (attempt ${attempt}/${MAX_CRASH_RECOVERY_RETRIES})`
    );
    setTimeout(() => {
      window.location.reload();
    }, delayMs);
  }

  function onPossibleCrashDomChange() {
    if (!isNextJsClientErrorPage()) {
      crashRecoveryLimitLogged = false;
      crashRecoveryDisabledLogged = false;
      crashRecoveryRelaxedLogged = false;
      // Game is rendering again — drop a stale crash signal so a brief empty root
      // during later navigation can't combine with it into a false positive.
      const root = document.getElementById('__next') || document.querySelector('#root');
      if (window.__BA_RUNTIME_CRASH_SIGNAL__ && root && root.childElementCount > 0) {
        window.__BA_RUNTIME_CRASH_SIGNAL__ = false;
      }
      return;
    }

    scheduleCrashRecoveryReload();
  }

  const crashObserver = new MutationObserver(() => onPossibleCrashDomChange());
  const startCrashRecoveryObserver = () => {
    if (!document.documentElement) return;
    crashObserver.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true
    });
    onPossibleCrashDomChange();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startCrashRecoveryObserver, { once: true });
  } else {
    startCrashRecoveryObserver();
  }

  // Fallback poll in case React unmounts without a mutation the observer catches.
  setInterval(onPossibleCrashDomChange, 3000);
}

function getExtensionUrlApi() {
  return typeof BestiaryExtensionUrl !== 'undefined' ? BestiaryExtensionUrl : null;
}

async function fetchModContentInContentScript(modName) {
  const extUrl = getExtensionUrlApi();
  const getURL = browserAPI.runtime.getURL.bind(browserAPI.runtime);
  const resourcePath = extUrl?.resolveBundledModPath
    ? extUrl.resolveBundledModPath(modName)
    : (modName.startsWith('database/') || modName.startsWith('mods/') ? modName : `mods/${modName}`);

  if (extUrl?.fetchExtensionResourceText) {
    return extUrl.fetchExtensionResourceText(getURL, resourcePath);
  }

  const modUrl = extUrl
    ? extUrl.getExtensionResourceUrl(getURL, resourcePath)
    : getURL(resourcePath);
  const response = await fetch(modUrl);
  if (!response.ok) {
    throw new Error(`HTTP error! Status: ${response.status} (${modUrl})`);
  }
  return response.text();
}

function postExtensionBridgeResponse(requestId, response) {
  window.postMessage({
    from: 'BESTIARY_EXTENSION',
    id: requestId,
    response
  }, '*');
}

function getInjectedScriptUrl(file) {
  const extUrl = getExtensionUrlApi();
  const getURL = browserAPI.runtime.getURL.bind(browserAPI.runtime);
  return extUrl ? extUrl.getExtensionResourceUrl(getURL, file) : getURL(file);
}

function injectScript(file) {
  const script = document.createElement('script');
  const scriptUrl = getInjectedScriptUrl(file);
  const extUrl = getExtensionUrlApi();
  const scriptType = extUrl ? extUrl.scriptLoadTypeForFile(file) : 'text/javascript';

  script.setAttribute('type', scriptType);
  script.setAttribute('src', scriptUrl);

  console.debug(`[Injector] +${file}`);

  script.onload = function() {
    this.remove();
  };
  script.onerror = function(error) {
    const detail = extUrl ? extUrl.formatScriptLoadError(error, scriptUrl) : String(error);
    console.error(`[Injector] ✗ ERROR loading script ${file} (URL: ${scriptUrl}):`, detail);
  };
  (document.head || document.documentElement).appendChild(script);
  return script; // Return the script element
}

// Scripts the page may request after startup (see local-mods.js ensureModScripts). Only these can be
// injected on demand; anything else is refused.
const ON_DEMAND_CONTENT_SCRIPTS = new Set([
  'content/custom-battles.js',
  'content/event-competition.js'
]);
const onDemandScriptLoads = new Map();

function injectOnDemandScript(file) {
  if (!ON_DEMAND_CONTENT_SCRIPTS.has(file)) {
    return Promise.reject(new Error('Script is not injectable on demand: ' + file));
  }
  if (!onDemandScriptLoads.has(file)) {
    onDemandScriptLoads.set(file, new Promise((resolve, reject) => {
      const script = injectScript(file);
      const previousOnload = script.onload;
      const previousOnerror = script.onerror;
      script.onload = function () {
        previousOnload?.call(this);
        resolve();
      };
      script.onerror = function (error) {
        previousOnerror?.call(this, error);
        onDemandScriptLoads.delete(file);
        reject(new Error('Failed to load ' + file));
      };
    }));
  }
  return onDemandScriptLoads.get(file);
}

// Directly inject important extension URLs into the page
function injectExtensionURLs() {
  // Instead of using inline scripts (which violate CSP), use postMessage
  const extensionBaseUrl = browserAPI.runtime.getURL('');
  const modsBaseUrl = browserAPI.runtime.getURL('mods/');
  
  // Send URLs via postMessage which doesn't violate CSP
  window.postMessage({
    from: 'BESTIARY_EXTENSION',
    modBaseUrl: modsBaseUrl,
    extensionBaseUrl: extensionBaseUrl,
    extensionVersion: LOADER_VERSION,
    action: 'setExtensionURLs'
  }, '*');
}

let clientInjected = false;
let localModsInjected = false;

// First inject extension URLs directly
if (IS_TOP_FRAME) {
  injectExtensionURLs();
}

// Then inject platform.js (loader behavior) and client.js which contains the API
if (!IS_TOP_FRAME) {
  console.log('Bestiary Arena Mod Loader - Subframe skipped');
} else if (SPEEDRUN_ONLY) {
  console.log('[Injector] Speedrun window: only the timer runs here, no mods');
  // speedrun.js reads the name once when it starts
  injectScript('content/ba-shared.js').addEventListener('load', () => speedrunNameReady.then(() => injectScript('content/speedrun.js')));
} else {
function startInjectionChain() {
const clientScript = injectScript('content/client.js');
clientScript.onload = function() {
  clientInjected = true;
  // Inject again to ensure URLs are available
  injectExtensionURLs();

  // Sandbox utils (window.mapNamesToIds and friends) observe document.body, so wait for the DOM.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => injectScript('content/ba-sandbox-utils.mjs'), { once: true });
  } else {
    injectScript('content/ba-sandbox-utils.mjs');
  }
  
  // Check if API is ready immediately, otherwise wait briefly
  const checkAPIReady = () => {
    if (window.BestiaryModAPI && window.BestiaryModAPI.ready) {
      // API is ready, proceed immediately
      loadModCoordination();
    } else {
      // Wait a short time for API to initialize (reduced from 500ms to 100ms)
      setTimeout(() => {
        loadModCoordination();
      }, 100);
    }
  };
  
  function loadModCoordination() {
    // Load mod coordination system BEFORE local-mods.js
    const modCoordinationScript = injectScript('content/mod-coordination.mjs');
    modCoordinationScript.onload = function() {

      // IIFE scripts may execute asynchronously; poll briefly for window.ModCoordination
      let retries = 0;
      const checkModCoordination = setInterval(() => {
        retries++;
        if (window.ModCoordination) {
          clearInterval(checkModCoordination);
          // custom-battles.js and event-competition.js are no longer part of the startup chain: local-mods.js asks for
          // them (injectContentScript) right before it runs a mod that needs them.
          injectLocalMods();
        } else if (retries >= 10) {
          clearInterval(checkModCoordination);
          // Continue anyway - the script may have loaded in a different context
          injectLocalMods();
        }
      }, 50);
    };
    modCoordinationScript.onerror = function(error) {
      const extUrl = getExtensionUrlApi();
      const detail = extUrl ? extUrl.formatScriptLoadError(error, getInjectedScriptUrl('content/mod-coordination.mjs')) : error;
      console.error('[Injector] ✗ ERROR loading mod-coordination.mjs:', detail);
      // Continue anyway
      injectLocalMods();
    };
    
    function injectLocalMods(retriesLeft = 1) {
      // local-mods.js reads window.BestiaryModRegistry, so the registry loads first
      const registryScript = injectScript('content/mod-registry.js');
      const logLoaded = registryScript.onload;
      const logFailed = registryScript.onerror;
      registryScript.onload = function() {
        logLoaded?.call(this);
        injectLocalModsScript();
      };
      registryScript.onerror = function(error) {
        logFailed?.call(this, error);
        this.remove();
        if (retriesLeft > 0) {
          injectLocalMods(retriesLeft - 1);
        } else {
          console.error('[Injector] mod-registry.js did not load: no mods will run until the page is refreshed');
        }
      };
    }

    function injectLocalModsScript() {
      // Then inject local-mods.js to set up local mods
      const localModsScript = injectScript('content/local-mods.js');
      localModsScript.onload = function() {
        localModsInjected = true;
        // Inject URLs once more after both scripts are loaded
        injectExtensionURLs();
        
        // Let the background script know we're ready for mods
        browserAPI.runtime.sendMessage({ action: 'contentScriptReady' }, function() {});
      };
    }
  }
  
  // Start checking immediately
  checkAPIReady();
};
}

function beginPageInjection() {
  // Chrome's manifest loads this one into the page itself. A Manifest V2 build cannot, so it is injected here.
  if (browserAPI.runtime.getManifest().manifest_version === 2) injectScript('content/ba-combat.js');
  // Shared helpers (BAAssets, BAWait, BAToast, BAQuantityInput): before client.js, the databases and every mod.
  const sharedScript = injectScript('content/ba-shared.js');
  sharedScript.onload = injectPlatformScript;
  sharedScript.onerror = function(error) {
    console.warn('[Injector] ba-shared.js failed to load; databases, toasts and game images will not work:', error);
    injectPlatformScript();
  };
}

function injectPlatformScript() {
  const platformScript = injectScript('content/platform.js');
  platformScript.onload = startInjectionChain;
  platformScript.onerror = function(error) {
    const extUrl = getExtensionUrlApi();
    const detail = extUrl ? extUrl.formatScriptLoadError(error, getInjectedScriptUrl('content/platform.js')) : error;
    console.warn('[Injector] platform.js failed to load, continuing without platform detection:', detail);
    startInjectionChain();
  };
}

function injectExtensionUrlThenChain() {
  const pageExtensionUrlScript = injectScript('content/extension-url.js');
  pageExtensionUrlScript.onload = beginPageInjection;
  pageExtensionUrlScript.onerror = function(error) {
    const extUrl = getExtensionUrlApi();
    const detail = extUrl ? extUrl.formatScriptLoadError(error, getInjectedScriptUrl('content/extension-url.js')) : error;
    console.warn('[Injector] extension-url.js failed to load in page context, continuing:', detail);
    beginPageInjection();
  };
}

// ba-logger.js must be the first script in the MAIN world so its console proxy is
// in place before any loader or mod code runs there. A load failure must never
// block the rest of the chain.
const pageLoggerScript = injectScript('content/ba-logger.js');
pageLoggerScript.onload = injectExtensionUrlThenChain;
pageLoggerScript.onerror = function(error) {
  const extUrl = getExtensionUrlApi();
  const detail = extUrl ? extUrl.formatScriptLoadError(error, getInjectedScriptUrl('content/ba-logger.js')) : error;
  console.warn('[Injector] ba-logger.js failed to load in page context, continuing:', detail);
  injectExtensionUrlThenChain();
};

} // IS_TOP_FRAME (injection chain)


// What a script on the game page may ask the extension to do: only what the loader and the bundled mods send.
// Anything else is refused, so a page script cannot register, enable or remove remote scripts. Add an action
// here when a bundled mod needs a new one (tools/check-mod-lists.mjs checks the two stay in step).
const PAGE_ACTIONS = new Set([
  'checkExtensionUpdate',
  'fetchRunsRepoFile',
  'getActiveScripts',
  'getLocalModConfig',
  'getLocalMods',
  'getLocale',
  'getManualMods',
  'getModContent',
  'getVersion',
  'injectContentScript',
  'openExtensionPopup',
  'openPrivateGame',
  'registerLocalMods',
  'setTabMuted',
  'updateScriptConfig'
]);

window.addEventListener('message', function(event) {
  if (event.source !== window) return;
  
  if (!event.data || !event.data.from || event.data.from !== 'BESTIARY_CLIENT') return;
  
  // debug (not .log): fires once per mod per page load (~50+ times) as routine
  // protocol chatter — Verbose-only so Info level stays readable.
  const message = event.data.message;
  
  if (message.action) {
    // Response-only messages from the page; not extension API requests
    if (message.action === 'gameLocalStorageResponse') {
      return;
    }

    if (!PAGE_ACTIONS.has(message.action)) {
      console.warn('[Injector] Refused a request from the page:', message.action);
      window.postMessage({
        from: 'BESTIARY_EXTENSION',
        id: event.data.id,
        response: { success: false, error: 'Not available to page scripts: ' + message.action }
      }, '*');
      return;
    }

    if (message.action === 'getModContent') {
      if (!IS_TOP_FRAME) {
        return;
      }
      fetchModContentInContentScript(message.modName)
        .then((content) => {
          postExtensionBridgeResponse(event.data.id, { success: true, content });
        })
        .catch((contentScriptError) => {
          console.warn('[Injector] Content-script mod fetch failed, trying background:', contentScriptError);
          browserAPI.runtime.sendMessage(message, function(response) {
            if (browserAPI.runtime.lastError) {
              postExtensionBridgeResponse(event.data.id, {
                success: false,
                error: browserAPI.runtime.lastError.message
              });
              return;
            }
            postExtensionBridgeResponse(event.data.id, response);
          });
        });
      return;
    }

    if (message.action === 'injectContentScript') {
      if (!IS_TOP_FRAME) {
        return;
      }
      injectOnDemandScript(message.file)
        .then(() => postExtensionBridgeResponse(event.data.id, { success: true }))
        .catch((error) => postExtensionBridgeResponse(event.data.id, { success: false, error: String(error?.message || error) }));
      return;
    }

    if (message.action === 'registerLocalMods') {
      browserAPI.runtime.sendMessage(message, function(response) {

        if (browserAPI.runtime.lastError) {
          console.error('Background script error:', browserAPI.runtime.lastError);
          return;
        }

        // The saved states could not be read: say so, or local-mods.js would run the default mods instead.
        if (!response?.success) {
          window.postMessage({
            from: 'BESTIARY_EXTENSION',
            message: { action: 'registerLocalMods', statesUnavailable: true }
          }, '*');
          return;
        }

        // local-mods.js listens for message.action, not id/response pairs
        window.postMessage({
          from: 'BESTIARY_EXTENSION',
          message: {
            action: 'registerLocalMods',
            mods: response.mods
          }
        }, '*');
      });
      return;
    }

    browserAPI.runtime.sendMessage(message, function(response) {
      if (!response || response.success === false) console.debug('[Injector] bg → failed:', message.action, response);

      // Check for Chrome runtime errors
      if (browserAPI.runtime.lastError) {
        console.error('Background script error:', browserAPI.runtime.lastError);
        window.postMessage({
          from: 'BESTIARY_EXTENSION',
          id: event.data.id,
          response: { success: false, error: browserAPI.runtime.lastError.message }
        }, '*');
        return;
      }
      
      window.postMessage({
        from: 'BESTIARY_EXTENSION',
        id: event.data.id,
        response
      }, '*');
    });
  }
});

browserAPI.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (SPEEDRUN_ONLY && !SPEEDRUN_ACTIONS.has(message.action)) {
    sendResponse({ success: false, error: 'Speedrun window: mods are off' });
    return false;
  }

  if (message.action === 'checkAPI') {
    // Use postMessage instead of inline script to work around CSP
    window.postMessage({
      from: 'BESTIARY_EXTENSION_API_CHECK',
      action: 'checkAPI'
    }, '*');
    
    const apiCheckTimeout = setTimeout(() => {
      window.removeEventListener('message', listener);
      sendResponse({ hasAPI: false, error: 'checkAPI timed out' });
    }, 5000);

    const listener = function(event) {
      if (event.source !== window) return;
      if (!event.data || event.data.from !== 'BESTIARY_API_CHECK') return;

      clearTimeout(apiCheckTimeout);
      window.removeEventListener('message', listener);
      sendResponse(event.data.result);
    };

    window.addEventListener('message', listener);

    return true;
  }

  if (message.action === 'getGameLocalStorage') {
    const timeoutId = setTimeout(() => {
      window.removeEventListener('message', listener);
      sendResponse({ success: false, error: 'getGameLocalStorage timed out' });
    }, 5000);

    const listener = function(event) {
      if (event.source !== window) return;
      if (!event.data || event.data.from !== 'BESTIARY_CLIENT') return;
      const clientMessage = event.data.message;
      if (!clientMessage || clientMessage.action !== 'gameLocalStorageResponse') return;

      clearTimeout(timeoutId);
      window.removeEventListener('message', listener);
      sendResponse({
        success: !!clientMessage.success,
        value: clientMessage.value,
        data: clientMessage.data,
        error: clientMessage.error
      });
    };

    window.addEventListener('message', listener);
    window.postMessage({
      from: 'BESTIARY_EXTENSION',
      message: {
        action: 'getGameLocalStorage',
        key: message.key
      }
    }, '*');
    return true;
  }

  if (message.action === 'restoreGameLocalStorage') {
    console.log('Restoring game localStorage data...');
    try {
      // Clear existing localStorage
      localStorage.clear();
      
      // Set new localStorage data
      const gameData = message.data;
      Object.keys(gameData).forEach(key => {
        try {
          localStorage.setItem(key, gameData[key]);
        } catch (e) {
          console.warn('Could not set localStorage key:', key, e);
        }
      });
      
      console.log('Restored', Object.keys(gameData).length, 'game localStorage items');
      sendResponse({ success: true, count: Object.keys(gameData).length });
    } catch (error) {
      console.error('Error restoring game localStorage:', error);
      sendResponse({ success: false, error: error.message });
    }
    return false;
  }

  if (message.action === 'clearGameLocalStorage') {
    console.log('Clearing game localStorage data...');
    try {
      // Clear existing localStorage
      localStorage.clear();
      
      console.log('Cleared game localStorage');
      sendResponse({ success: true });
    } catch (error) {
      console.error('Error clearing game localStorage:', error);
      sendResponse({ success: false, error: error.message });
    }
    return false;
  }

  if (message.action === 'loadScripts') {
    console.debug('[Injector] loadScripts:', message.scripts?.length || 0);
    window.postMessage({
      from: 'BESTIARY_EXTENSION',
      message: {
        action: 'loadScripts',
        scripts: message.scripts
      }
    }, '*');
    
    (message.scripts || []).forEach(script => {
      browserAPI.runtime.sendMessage({
        action: 'getScript',
        hash: script.hash
      }, function(response) {
        if (response && response.success && response.scriptContent) {
          console.log(`Executing script: ${script.hash}`);
          window.postMessage({
            from: 'BESTIARY_EXTENSION',
            message: {
              action: 'executeScript',
              hash: script.hash,
              scriptContent: response.scriptContent,
              config: script.config
            }
          }, '*');
        } else {
          console.error(`Failed to get script content for ${script.hash}:`, response);
        }
      });
    });

    sendResponse({ success: true });
    return false;
  }

  if (message.action === 'executeLocalMod') {
    console.log(`Executing local mod: ${message.name}`);
    window.postMessage({
      from: 'BESTIARY_EXTENSION',
      message: {
        action: 'executeLocalMod',
        name: message.name
      }
    }, '*');
    
    sendResponse({ success: true });
    return false;
  }

  if (message.action === 'updateLogLevel') {
    // Apply immediately in this isolated world and forward to the MAIN world.
    try { globalThis.BestiaryLogger?.setLevel(message.level); } catch { /* ignore */ }
    window.BESTIARY_DEBUG = message.level === 'verbose';
    try {
      window.postMessage({ from: 'BESTIARY_EXTENSION', action: 'updateLogLevel', level: message.level }, '*');
    } catch { /* ignore */ }
    sendResponse({ success: true });
    return false;
  }
  
  if (message.action === 'getDeviceInfo') {
    sendResponse({ success: true, info: getDeviceInfo() });
    return false;
  }

  if (message.action === 'getLoaderErrors') {
    getMergedLoaderErrors((errors) => {
      sendResponse({ success: true, errors });
    });
    return true;
  }

  if (message.action === 'clearLoaderErrors') {
    clearStoredLoaderErrors(() => {
      sendResponse({ success: true });
    });
    return true;
  }

  if (message.action === 'getStorageSizes') {
    // Calculate localStorage and IndexedDB sizes
    (async () => {
      try {
        let localStorageSize = 0;
        let indexedDBSize = 0;
        
        // Calculate localStorage size
        try {
          const localStorageData = JSON.stringify(localStorage);
          localStorageSize = new Blob([localStorageData]).size;
        } catch (e) {
          console.warn('Could not calculate localStorage size:', e);
        }
        
        // Calculate IndexedDB size (estimate)
        try {
          const databases = await window.indexedDB.databases();
          for (const dbInfo of databases) {
            if (dbInfo.name.includes('bestiary')) {
              const request = indexedDB.open(dbInfo.name);
              await new Promise((resolve, reject) => {
                request.onsuccess = async (event) => {
                  const db = event.target.result;
                  try {
                    for (const storeName of db.objectStoreNames) {
                      const transaction = db.transaction(storeName, 'readonly');
                      const store = transaction.objectStore(storeName);
                      const getAllRequest = store.getAll();
                      await new Promise((resolveStore) => {
                        getAllRequest.onsuccess = () => {
                          const data = getAllRequest.result;
                          indexedDBSize += new Blob([JSON.stringify(data)]).size;
                          resolveStore();
                        };
                        getAllRequest.onerror = () => resolveStore();
                      });
                    }
                  } catch (e) {
                    console.warn('Error reading IndexedDB store:', e);
                  }
                  db.close();
                  resolve();
                };
                request.onerror = () => resolve();
              });
            }
          }
        } catch (e) {
          console.warn('Could not calculate IndexedDB size:', e);
        }
        
        sendResponse({ 
          success: true, 
          localStorageSize, 
          indexedDBSize 
        });
      } catch (error) {
        console.error('Error calculating storage sizes:', error);
        sendResponse({ success: false, error: error.message });
      }
    })();
    return true; // Async response
  }
  
  if (message.action === 'executeScript') {
    console.log(`Executing script: ${message.hash}`);
    window.postMessage({
      from: 'BESTIARY_EXTENSION',
      message: {
        action: 'executeScript',
        hash: message.hash,
        scriptContent: message.scriptContent,
        config: message.config || {}
      }
    }, '*');
    
    sendResponse({ success: true });
    return false;
  }
  
  if (message.action === 'reloadLocalMods') {
    console.log('Reloading local mods');
    
    // Resend mod base URL first
    const modsBaseUrl = browserAPI.runtime.getURL('mods/');
    window.postMessage({
      from: 'BESTIARY_EXTENSION',
      modBaseUrl: modsBaseUrl
    }, '*');
    
    // Then send reload message
    window.postMessage({
      from: 'BESTIARY_EXTENSION',
      message: {
        action: 'reloadLocalMods'
      }
    }, '*');
    
    sendResponse({ success: true });
    return false;
  }
  
  if (message.action === 'registerLocalMods') {
    console.debug('[Injector] registering local mods:', message.mods?.length);
    window.postMessage({
      from: 'BESTIARY_EXTENSION',
      message: {
        action: 'registerLocalMods',
        mods: message.mods
      }
    }, '*');
    
    sendResponse({ success: true });
    return false;
  }
});

window.addEventListener('message', function(event) {
  if (event.source !== window) return;
  if (!event.data || event.data.from !== 'BESTIARY_EXTENSION') return;
  
  const message = event.data.message;
  
  if (message && message.action === 'executeLocalMod') {
    if (window.localModsAPI && typeof window.localModsAPI.executeLocalMod === 'function') {
      console.log(`Forwarding executeLocalMod to localModsAPI: ${message.name}`);
      window.localModsAPI.executeLocalMod(message.name);
    }
  }
  
  if (message && message.action === 'reloadLocalMods') {
    console.log('Forwarding reloadLocalMods event');
    if (window.localModsAPI) {
      document.dispatchEvent(new CustomEvent('reloadLocalMods'));
    } else {
      console.error('localModsAPI not available for reloading mods');
    }
  }
});

// Replay-data check + hashchange handler are registered once at the end of this file.

// Listen for executeFunction messages from our own script
window.addEventListener('message', function(event) {
  if (event.source !== window) return;
  if (!event.data || event.data.from !== 'BESTIARY_INJECTOR') return;
  
  if (event.data.action === 'executeFunction') {
    try {
      const fnName = event.data.function;
      const args = event.data.args || [];
      
      console.log(`Executing function: ${fnName} with args:`, args);
      
      if (typeof window[fnName] === 'function') {
        window[fnName].apply(window, args);
      } else {
        console.error(`Function ${fnName} not found in window scope`);
      }
    } catch (error) {
      console.error('Error executing function:', error);
    }
  }
});

// INJECTOR SCRIPT
// This script is responsible for handling URL shared team parameters and storing them in localStorage
// The actual application of the team configuration is done by the TeamCopier mod

// Decompress compact format (V2)
function decompressCompactFormat(compressedData) {
  try {
    // Restore base64 padding if needed
    let base64 = compressedData;
    // Add padding if necessary
    base64 = base64.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) {
      base64 += '=';
    }
    
    // Decode base64
    const jsonStr = atob(base64);
    
    // Parse JSON
    const compactData = JSON.parse(jsonStr);
    
    // Extract data from compact format
    const [region, map, seed, compactBoard] = compactData;
    
    // Rebuild the board data
    const board = compactBoard.map(piece => {
      const [
        tile,
        monsterName,
        hp,
        ad,
        ap,
        armor,
        magicResist,
        equipName,
        equipStat,
        equipTier
      ] = piece;
      
      return {
        tile,
        monster: {
          name: monsterName,
          hp,
          ad,
          ap,
          armor,
          magicResist
        },
        equipment: {
          name: equipName,
          stat: equipStat,
          tier: equipTier
        }
      };
    });
    
    // Construct full board data
    const boardData = {
      region,
      map,
      seed,
      board
    };
    
    // Only include seed if it's not 0
    if (seed === 0) {
      delete boardData.seed;
    }
    
    return boardData;
  } catch (error) {
    console.error('Error decompressing compact format data:', error);
    throw new Error('Unable to decompress compact format data');
  }
}

// Helper function to decompress data from URL
function decompressData(compressedData) {
  try {
    // Check for compact format first (v2 format)
    if (compressedData.startsWith('v2-')) {
      return decompressCompactFormat(compressedData.substring(3));
    }
    
    // Then try decompressing as base64
    return JSON.parse(decodeURIComponent(atob(compressedData)));
  } catch (error) {
    console.log('Failed to decompress using base64, trying direct JSON parse:', error);
    
    // Fallback to directly decoding JSON (for older URLs)
    try {
      return JSON.parse(decodeURIComponent(compressedData));
    } catch (fallbackError) {
      console.error('Failed to decompress data using fallback method:', fallbackError);
      throw new Error('Unable to decompress replay data');
    }
  }
}

// Show error notification
function showErrorNotification(message) {
  try {
    const notification = document.createElement('div');
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      left: 50%;
      transform: translateX(-50%);
      background-color: rgba(200, 0, 0, 0.8);
      color: white;
      padding: 10px 20px;
      border-radius: 4px;
      z-index: 10000;
      font-family: sans-serif;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
      border: 1px solid rgba(255, 255, 255, 0.2);
      max-width: 80%;
      text-align: center;
    `;
    
    notification.textContent = message;
    document.body.appendChild(notification);
    
    // Remove after 5 seconds
    setTimeout(() => {
      if (notification.parentNode) {
        notification.parentNode.removeChild(notification);
      }
    }, 5000);
  } catch (error) {
    console.error('Error showing error notification:', error);
  }
}

// Check for replay data in URL
function checkForReplayData() {
  const hash = window.location.hash;
  if (hash && hash.startsWith('#replay=')) {
    console.log('Found replay parameter in URL');
    try {
      // Extract the data
      const encodedData = hash.substring('#replay='.length);
      // Try to decompress the data
      const boardData = decompressData(encodedData);
      
      console.log('Successfully decompressed replay data from URL');
      
      // Store the data in localStorage for the mod to use
      localStorage.setItem('BESTIARY_REPLAY_DATA', JSON.stringify(boardData));
      
      // Set flag indicating this page was loaded with a share code
      localStorage.setItem('BESTIARY_LOADED_WITH_SHARE', 'true');
      
      // Navigate to clean URL to prevent replay data persisting in browser history
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, null, window.location.pathname);
      }
    } catch (error) {
      console.error('Error processing replay data from URL:', error);
      // Show error notification once DOM is available
      setTimeout(() => {
        showErrorNotification('Error loading shared configuration. Invalid or corrupted data.');
      }, 1000);
      localStorage.removeItem('BESTIARY_LOADED_WITH_SHARE');
    }
  }
}

// Check for replay data immediately
checkForReplayData();

// Also listen for page changes to handle SPA navigation
window.addEventListener('hashchange', checkForReplayData); 