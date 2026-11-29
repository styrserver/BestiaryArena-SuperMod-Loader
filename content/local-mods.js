// Polyfill for Chrome and Firefox WebExtensions
if (typeof window.browser === 'undefined') {
  window.browser = window.chrome;
}

window.browserAPI = window.browserAPI || (typeof browser !== 'undefined' ? browser : (typeof chrome !== 'undefined' ? chrome : null));

// `window.BESTIARY_DEBUG` (legacy back-compat flag, still read by a few mods) is
// owned by content/ba-logger.js — it is kept in sync with the `verbose` log level,
// including live changes. Only seed it here if ba-logger has not run yet.
if (typeof window !== 'undefined' && typeof window.BESTIARY_DEBUG === 'undefined') {
  window.BESTIARY_DEBUG = localStorage.getItem('ba-log-level') === 'verbose'
    || (localStorage.getItem('bestiary-debug') === 'true' && !localStorage.getItem('ba-log-level'));
}

console.log('[Local Mods] Loader initializing');

// Console verbosity and uncaught-error capture are handled globally by
// content/ba-logger.js (injected into this MAIN world before this file).

if (typeof window.localMods === 'undefined') {
  window.localMods = [];
}

let executedMods = {};
const batchAttemptedMods = new Set(); // Includes failures, so catch-up never retries them
let isInitializing = false;
let initializationPromise = null;
let isBatchExecuting = false; // Flag to prevent duplicate executions during batch operations
let executionTriggered = false;
let initExecutionFallbackTimer = null;

// Get the base URL for mods from a message from the injector
let modBaseUrl = '';

// Embedded fallback when dynamic import of mod-registry.js fails (e.g. Orion iOS).
// Keep in sync with content/mod-registry.js
const FALLBACK_DATABASE_MODS = [
  'welcome.js', 'inventory-database.js', 'creature-database.js', 'equipment-database.js', 'tool-runs.js',
  'wiki-export-loader.js', 'maps-database.js', 'equipment-lua-export.js', 'creature-lua-export.js',
  'maps-lua-export.js', 'regions-lua-export.js', 'player-equipment-database.js', 'firebase-admins.js'
];
const FALLBACK_OFFICIAL_MODS = [
  'Bestiary_Automator.js', 'Board Analyzer.js', 'Custom_Display.js', 'Hero_Editor.js',
  'Highscore_Improvements.js', 'Setup_Manager.js',
  'Team_Copier.js', 'Tick_Tracker.js', 'Turbo Mode.js', 'Usage_List.js'
];
const FALLBACK_SUPER_MODS = [
  'Autoseller.js', 'Autoscroller.js', 'Battle_Helper.js', 'Better Analytics.js', 'Better Bestiary.js', 'Better Boosted Maps.js',
  'Better Cauldron.js', 'Better Codex.js', 'Better Daycare.js', 'Better Exaltation Chest.js', 'Better Forge.js', 'Better Highscores.js',
  'Better Hy\'genie.js', 'Better Rune Recycler.js', 'Better Setups.js', 'Better Tasker.js',
  'Better Teleporter.js', 'Better Yasir.js', 'Cyclopedia.js', 'Dice_Roller.js', 'Depot Manager.js', 'Hunt Analyzer.js',
  'Mod Settings.js', 'Outfiter.js', 'Raid_Hunter.js', 'Manual Runner.js',
  'RunTracker.js', 'Stamina Optimizer.js', 'Awaken Tracker.js'
];
const FALLBACK_OT_MODS = ['Challenges.js', 'Quests.js', 'Guilds.js', 'VIP List.js', 'Map_Editor.js'];
const WELCOME_MOD_PATH = 'database/welcome.js';
const LEGACY_WELCOME_MOD_PATH = 'database/Welcome.js';

function normalizeWelcomeModSavedStates(savedModStates) {
  if (!savedModStates || typeof savedModStates !== 'object') return;
  if (savedModStates[WELCOME_MOD_PATH] === undefined && savedModStates[LEGACY_WELCOME_MOD_PATH] === true) {
    savedModStates[WELCOME_MOD_PATH] = true;
  }
  delete savedModStates[LEGACY_WELCOME_MOD_PATH];
  savedModStates[WELCOME_MOD_PATH] = true;
}

function ensureWelcomeModAlwaysEnabled(mods) {
  if (!Array.isArray(mods)) return;
  for (const mod of mods) {
    if (mod.name === WELCOME_MOD_PATH) {
      mod.enabled = true;
    }
  }
}

const FALLBACK_DEFAULT_ENABLED_MODS = [
  'database/welcome.js', 'database/inventory-database.js', 'database/creature-database.js',
  'database/equipment-database.js', 'database/tool-runs.js', 'database/wiki-export-loader.js', 'database/maps-database.js',
  'database/player-equipment-database.js', 'database/firebase-admins.js',
  'Official Mods/Bestiary_Automator.js', 'Official Mods/Board Analyzer.js',
  'Official Mods/Highscore_Improvements.js',
  'Official Mods/Setup_Manager.js', 'Official Mods/Usage_List.js',
  'Super Mods/Autoseller.js', 'Super Mods/Cyclopedia.js', 'Super Mods/Hunt Analyzer.js',
  'Super Mods/Mod Settings.js', 'Super Mods/RunTracker.js', 'Super Mods/Outfiter.js'
];

function getFallbackAllMods() {
  return [
    ...FALLBACK_DATABASE_MODS.map(name => `database/${name}`),
    ...FALLBACK_OFFICIAL_MODS.map(name => `Official Mods/${name}`),
    ...FALLBACK_SUPER_MODS.map(name => `Super Mods/${name}`),
    ...FALLBACK_OT_MODS.map(name => `OT Mods/${name}`)
  ];
}

let fallbackBundledModPaths = null;
function getFallbackBundledModPathSet() {
  if (!fallbackBundledModPaths) {
    fallbackBundledModPaths = new Set(getFallbackAllMods());
  }
  return fallbackBundledModPaths;
}

function isKnownBundledModPath(modName) {
  return getFallbackBundledModPathSet().has(modName);
}

// Flag 4 guard: the Orion/iOS fallback arrays above are hand-copied from
// content/mod-registry.js. When the real registry DOES load, assert the copies
// still match it — a console.error always prints and lands in the popup Error Log,
// so a forgotten fallback update (which only breaks browsers that can't import the
// module) surfaces the first time any developer runs the extension.
function assertFallbackMatchesRegistry(registry) {
  if (!registry) return;
  const pairs = [
    ['FALLBACK_DATABASE_MODS', 'DATABASE_MODS', FALLBACK_DATABASE_MODS],
    ['FALLBACK_OFFICIAL_MODS', 'OFFICIAL_MODS', FALLBACK_OFFICIAL_MODS],
    ['FALLBACK_SUPER_MODS', 'SUPER_MODS', FALLBACK_SUPER_MODS],
    ['FALLBACK_OT_MODS', 'OT_MODS', FALLBACK_OT_MODS],
    ['FALLBACK_DEFAULT_ENABLED_MODS', 'DEFAULT_ENABLED_MODS', FALLBACK_DEFAULT_ENABLED_MODS],
    ['defaultEnabledMods', 'DEFAULT_ENABLED_MODS', defaultEnabledMods]
  ];
  for (const [localName, key, fallback] of pairs) {
    const authoritative = registry[key];
    if (!Array.isArray(authoritative) || !Array.isArray(fallback)) continue;
    const mismatch =
      authoritative.length !== fallback.length ||
      authoritative.some((v, i) => v !== fallback[i]);
    if (mismatch) {
      console.error(
        `[Mod Registry] ${localName} in content/local-mods.js is out of sync with ` +
        `content/mod-registry.js ${key}. Update the local array to match (these copies are ` +
        `used on browsers that cannot import the registry module, e.g. Orion/iOS).`,
        { registry: authoritative, local: fallback }
      );
    }
  }
}

function createFallbackRegistry() {
  return {
    getAllMods: getFallbackAllMods,
    DEFAULT_ENABLED_MODS: FALLBACK_DEFAULT_ENABLED_MODS
  };
}

function clearInitExecutionFallbackTimer() {
  if (initExecutionFallbackTimer) {
    clearTimeout(initExecutionFallbackTimer);
    initExecutionFallbackTimer = null;
  }
}

const GAME_STATE_POLL_INTERVAL_MS = 250;
const GAME_STATE_MAX_WAIT_MS = 10000;
const HYDRATION_SETTLE_MS = 750;
const LOAD_READY_LOG_INTERVAL_MS = 2000;
let reactHydrationErrorDetected = false;

function isReactHydrationErrorMessage(message) {
  const text = String(message || '');
  return text.includes('Minified React error #418') || text.includes('Minified React error #423');
}

function hasReactHydrationError() {
  return !!(window.__BA_REACT_HYDRATION_ERROR__ || reactHydrationErrorDetected);
}

function markReactHydrationError(source, message) {
  window.__BA_REACT_HYDRATION_ERROR__ = true;
  reactHydrationErrorDetected = true;
  console.warn(`[Local Mods] React hydration error detected (${source}):`, message);
}

function resetReactHydrationErrorFlag() {
  window.__BA_REACT_HYDRATION_ERROR__ = false;
  reactHydrationErrorDetected = false;
}

function installReactHydrationErrorListener() {
  if (window.__BA_HYDRATION_ERROR_LISTENER__) {
    return;
  }
  window.__BA_HYDRATION_ERROR_LISTENER__ = true;
  window.__BA_REACT_HYDRATION_ERROR__ = window.__BA_REACT_HYDRATION_ERROR__ || false;
  window.addEventListener('error', (event) => {
    if (isReactHydrationErrorMessage(event?.message)) {
      markReactHydrationError('window.error', event.message);
    }
  });
}

installReactHydrationErrorListener();

function isGameStateReady() {
  try {
    const state = globalThis.state;
    if (!state?.player?.getSnapshot || !state?.board?.getSnapshot) {
      return false;
    }
    const boardCtx = state.board.getSnapshot()?.context;
    const playerCtx = state.player.getSnapshot()?.context;
    return !!(boardCtx && playerCtx);
  } catch {
    return false;
  }
}

function modRequiresGameState(modName) {
  return modName && !modName.startsWith('database/');
}

function prefersRelaxedLoader() {
  return window.BestiaryPlatform?.prefersRelaxedLoader?.() ?? false;
}

function getBrowserExtensionApi() {
  return window.browserAPI || window.chrome || window.browser;
}

function getExtensionUrlApi() {
  return typeof BestiaryExtensionUrl !== 'undefined' ? BestiaryExtensionUrl : null;
}

function encodeModPathFallback(relativePath) {
  return String(relativePath).split('/').map((segment) => {
    if (!segment) return segment;
    try {
      segment = decodeURIComponent(segment);
    } catch {
      // keep as-is
    }
    return encodeURIComponent(segment);
  }).join('/');
}

function joinModBaseUrlFallback(baseUrl, relativePath) {
  const path = encodeModPathFallback(String(relativePath).replace(/^\//, ''));
  return baseUrl.endsWith('/') ? baseUrl + path : baseUrl + '/' + path;
}

function resolveBundledModPath(modName) {
  const extUrl = getExtensionUrlApi();
  if (extUrl?.resolveBundledModPath) {
    return extUrl.resolveBundledModPath(modName);
  }
  let filesystemPath = String(modName || '')
    .replace(/^Official Mods\//, 'Official_Mods/')
    .replace(/^Super Mods\//, 'Super_Mods/')
    .replace(/^OT Mods\//, 'OT_Mods/');
  const parts = filesystemPath.split('/');
  const file = parts.pop();
  if (file) {
    parts.push(file.replace(/ /g, '_'));
  }
  filesystemPath = parts.join('/');
  if (filesystemPath.startsWith('database/') || filesystemPath.startsWith('mods/')) {
    return filesystemPath;
  }
  return `mods/${filesystemPath}`;
}

function getModUrlFromExtensionApi(modName) {
  const api = getBrowserExtensionApi();
  if (!api?.runtime?.getURL) {
    return null;
  }
  try {
    const extUrl = getExtensionUrlApi();
    const logicalPath = resolveBundledModPath(modName);
    if (extUrl) {
      return extUrl.getExtensionResourceUrl(api.runtime.getURL.bind(api.runtime), logicalPath);
    }
    return api.runtime.getURL(logicalPath);
  } catch (error) {
    console.warn('Error getting URL from browser API:', error);
    return null;
  }
}

function useStrictLoaderCompletion() {
  return window.BestiaryPlatform?.useStrictLoaderCompletion?.() ?? true;
}

function getLoadReadySettleMs() {
  return prefersRelaxedLoader() ? 250 : HYDRATION_SETTLE_MS;
}

function waitForGameState(maxWaitMs = GAME_STATE_MAX_WAIT_MS) {
  return new Promise((resolve) => {
    if (isGameStateReady()) {
      resolve(true);
      return;
    }
    const start = Date.now();
    const tick = () => {
      if (isGameStateReady()) {
        resolve(true);
        return;
      }
      if (Date.now() - start >= maxWaitMs) {
        resolve(false);
        return;
      }
      setTimeout(tick, GAME_STATE_POLL_INTERVAL_MS);
    };
    setTimeout(tick, GAME_STATE_POLL_INTERVAL_MS);
  });
}

function waitForLoadReady(maxWaitMs = GAME_STATE_MAX_WAIT_MS) {
  return new Promise((resolve) => {
    const start = Date.now();
    let gameStateSeenAt = null;
    let lastLogAt = 0;
    const requiredSettleMs = getLoadReadySettleMs();

    const tick = () => {
      const elapsed = Date.now() - start;

      if (hasReactHydrationError() && useStrictLoaderCompletion()) {
        console.warn('[Local Mods] Aborting load-ready wait — React hydration error already detected');
        resolve(false);
        return;
      }

      const gameReady = isGameStateReady();
      const docReady = document.readyState === 'complete';

      if (gameReady && gameStateSeenAt === null) {
        gameStateSeenAt = Date.now();
        console.log('[Local Mods] Game state became ready, waiting for page settle...');
      }

      const settleMs = gameStateSeenAt ? Date.now() - gameStateSeenAt : 0;
      const settled = gameReady && docReady && gameStateSeenAt !== null && settleMs >= requiredSettleMs;

      if (settled) {
        console.log(`[Local Mods] Page load ready after ${elapsed}ms (game state + document complete + ${requiredSettleMs}ms settle)`);
        resolve(true);
        return;
      }

      if (elapsed - lastLogAt >= LOAD_READY_LOG_INTERVAL_MS) {
        lastLogAt = elapsed;
        console.log(
          `[Local Mods] Still waiting for page ready... ${Math.round(elapsed / 1000)}s ` +
          `(game: ${gameReady}, document: ${docReady}, settle: ${settleMs}ms/${requiredSettleMs}ms)`
        );
      }

      if (elapsed >= maxWaitMs) {
        if (prefersRelaxedLoader()) {
          console.warn(`[Local Mods] Relaxed loader: page ready timeout after ${maxWaitMs}ms — continuing`);
          resolve(true);
          return;
        }
        console.warn(
          `[Local Mods] Page ready timeout after ${maxWaitMs}ms (game: ${gameReady}, document: ${docReady})`
        );
        resolve(gameReady);
        return;
      }

      setTimeout(tick, GAME_STATE_POLL_INTERVAL_MS);
    };

    console.log('[Local Mods] Waiting for page ready (game state + document complete + settle)...');
    setTimeout(tick, GAME_STATE_POLL_INTERVAL_MS);
  });
}

function markExecutionTriggered() {
  executionTriggered = true;
  clearInitExecutionFallbackTimer();
}

function isModApiReadyForExecution() {
  return !!(window.BestiaryModAPI?.ui?.addButton);
}

function whenModApiReady(callback) {
  if (isModApiReadyForExecution()) {
    callback();
    return;
  }

  let done = false;
  const runOnce = () => {
    if (done) return;
    done = true;
    document.removeEventListener('bestiary-mod-api-ready', onReady);
    callback();
  };

  const onReady = () => {
    document.removeEventListener('bestiary-mod-api-ready', onReady);
    if (isModApiReadyForExecution()) {
      runOnce();
    } else if (prefersRelaxedLoader() && window.BestiaryModAPI) {
      console.warn('[Local Mods] Relaxed loader: proceeding without ui.addButton');
      runOnce();
    }
  };
  document.addEventListener('bestiary-mod-api-ready', onReady);

  if (prefersRelaxedLoader()) {
    setTimeout(() => {
      if (done) return;
      if (isModApiReadyForExecution() || window.BestiaryModAPI) {
        console.warn('[Local Mods] Relaxed loader: API wait timeout, proceeding');
        runOnce();
      } else {
        // Give-up branch: drop the listener so it can't leak if the event never fires.
        document.removeEventListener('bestiary-mod-api-ready', onReady);
      }
    }, 5000);
  }
}

function scheduleInitExecutionFallback() {
  clearInitExecutionFallbackTimer();
  initExecutionFallbackTimer = setTimeout(() => {
    initExecutionFallbackTimer = null;
    if (executionTriggered || isBatchExecuting) {
      return;
    }
    if (Object.keys(executedMods).length > 0) {
      return;
    }
    const enabledMods = window.localMods.filter(mod => mod.enabled);
    if (enabledMods.length === 0) {
      return;
    }
    console.log('[Local Mods] No background execution yet; running init fallback for', enabledMods.length, 'mods');
    triggerModExecution(enabledMods, 'init-fallback');
  }, 1500);
}

function triggerModExecution(mods, source) {
  if (!mods || mods.length === 0) {
    return;
  }
  if (isBatchExecuting) {
    console.log(`[Local Mods] Skipping execution from ${source} — batch already in progress`);
    return;
  }

  const toRun = mods.filter(mod => mod.enabled && !executedMods[mod.name]);
  if (toRun.length === 0) {
    markExecutionTriggered();
    console.log(`[Local Mods] Skipping execution from ${source} — nothing left to run`);
    setTimeout(() => sendCompletionSignal([]), 500);
    return;
  }

  whenModApiReady(() => {
    if (isBatchExecuting) {
      console.log(`[Local Mods] Skipping execution from ${source} — batch started while waiting for API`);
      return;
    }
    const pending = toRun.filter(mod => !executedMods[mod.name]);
    if (pending.length === 0) {
      markExecutionTriggered();
      return;
    }
    markExecutionTriggered();
    console.log(`[Local Mods] Executing ${pending.length} mod(s) (source: ${source})`);
    executeModsInOrder(pending);
  });
}

// Ensure API is created immediately
window.localModsAPI = {
  getLocalMods: () => window.localMods,
  executeLocalMod: null // Will be defined later
};

function getModUrl(modName) {
  const extensionUrl = getModUrlFromExtensionApi(modName);
  if (extensionUrl) {
    return extensionUrl;
  }

  if (!modBaseUrl) {
    console.warn('No base URL available for mod file:', modName);
    return null;
  }

  const extUrl = getExtensionUrlApi();
  const resourcePath = resolveBundledModPath(modName);
  if (resourcePath.startsWith('database/')) {
    const baseUrl = modBaseUrl.endsWith('mods/') ? modBaseUrl.replace('mods/', '') : modBaseUrl;
    return extUrl ? extUrl.joinExtensionBaseUrl(baseUrl, resourcePath) : joinModBaseUrlFallback(baseUrl, resourcePath);
  }

  const relativePath = resourcePath.startsWith('mods/') ? resourcePath.slice('mods/'.length) : resourcePath;
  return extUrl ? extUrl.joinExtensionBaseUrl(modBaseUrl, relativePath) : joinModBaseUrlFallback(modBaseUrl, relativePath);
}

async function fetchModContentViaBackground(modName) {
  return new Promise((resolve, reject) => {
    const messageId = `mod_content_${Date.now()}_${Math.random()}`;
    const timeoutId = setTimeout(() => {
      window.removeEventListener('message', responseHandler);
      reject(new Error(`getModContent timeout for ${modName}`));
    }, 20000);

    const responseHandler = (event) => {
      if (event.source !== window) return;
      if (event.data && event.data.from === 'BESTIARY_EXTENSION' && event.data.id === messageId) {
        clearTimeout(timeoutId);
        window.removeEventListener('message', responseHandler);
        const response = event.data.response;
        if (response && response.success && response.content) {
          resolve(response.content);
        } else {
          reject(new Error(response?.error || 'Background failed to load mod content'));
        }
      }
    };

    window.addEventListener('message', responseHandler);
    window.postMessage({
      from: 'BESTIARY_CLIENT',
      id: messageId,
      message: { action: 'getModContent', modName }
    }, '*');
  });
}

async function tryDirectModFetch(modUrl) {
  if (!modUrl) {
    return null;
  }
  const response = await fetch(modUrl);
  if (!response.ok) {
    throw new Error(`HTTP error! Status: ${response.status}`);
  }
  return response.text();
}

async function tryRuntimeModFetch(modName) {
  const api = window.browserAPI || window.chrome || window.browser;
  if (!api?.runtime?.sendMessage) {
    return null;
  }
  return new Promise((resolve, reject) => {
    api.runtime.sendMessage({ action: 'getModContent', modName }, (response) => {
      const lastError = chrome.runtime?.lastError || browser.runtime?.lastError;
      if (lastError) {
        reject(new Error(lastError.message));
        return;
      }
      if (response?.success && response.content) {
        resolve(response.content);
      } else {
        reject(new Error(response?.error || 'Invalid background response'));
      }
    });
  });
}

async function getLocalModContent(modName) {
  try {
    const modUrl = getModUrl(modName);

    if (prefersRelaxedLoader()) {
      try {
        return await fetchModContentViaBackground(modName);
      } catch (bridgeError) {
        console.warn(`Content-script bridge failed for ${modName} (relaxed):`, bridgeError);
      }

      if (modUrl) {
        try {
          return await tryDirectModFetch(modUrl);
        } catch (directError) {
          console.warn(`Direct fetch failed for ${modName} (relaxed):`, directError);
        }
      }

      try {
        const content = await tryRuntimeModFetch(modName);
        if (content) return content;
      } catch (runtimeError) {
        console.warn(`Runtime getModContent failed for ${modName} (relaxed):`, runtimeError);
      }

      return null;
    }

    // Desktop path: direct fetch from page (fastest when supported)
    if (modUrl) {
      try {
        return await tryDirectModFetch(modUrl);
      } catch (directError) {
        console.warn(`Direct fetch failed for ${modName}, trying background:`, directError);
        window.BestiaryPlatform?.setPageExtensionFetchWorks?.(false);
      }
    }

    // Mobile / Orion / Firefox fallback: background reads extension files
    try {
      return await fetchModContentViaBackground(modName);
    } catch (bridgeError) {
      console.warn(`Background bridge failed for ${modName}:`, bridgeError);
    }

    // Last resort when runtime is reachable from this context
    try {
      const content = await tryRuntimeModFetch(modName);
      if (content) return content;
    } catch (runtimeError) {
      console.warn(`Runtime getModContent failed for ${modName}:`, runtimeError);
    }

    return null;
  } catch (error) {
    console.error(`Error fetching local mod ${modName}:`, error);
    return null;
  }
}

async function checkFileExists(modName) {
  try {
    if (prefersRelaxedLoader()) {
      if (isKnownBundledModPath(modName)) {
        console.log(`[Local Mods] Relaxed loader: assuming bundled mod exists: ${modName}`);
        return true;
      }
      try {
        const content = await fetchModContentViaBackground(modName);
        return !!content;
      } catch (backgroundError) {
        console.warn(`[Local Mods] Relaxed loader existence check failed for ${modName}:`, backgroundError);
        return false;
      }
    }

    const modUrl = getModUrl(modName);
    if (!modUrl) {
      return isKnownBundledModPath(modName);
    }

    try {
      const response = await fetch(modUrl, { method: 'HEAD' });
      if (response.ok) {
        return true;
      }
    } catch (headError) {
      console.warn(`HEAD check failed for ${modName}:`, headError);
    }

    // GET probe when HEAD is blocked (common on mobile WebExtensions)
    try {
      const response = await fetch(modUrl, { method: 'GET' });
      if (response.ok) {
        return true;
      }
    } catch (getError) {
      console.warn(`GET check failed for ${modName}:`, getError);
    }

    if (isKnownBundledModPath(modName)) {
      return true;
    }

    try {
      const content = await fetchModContentViaBackground(modName);
      return !!content;
    } catch (backgroundError) {
      console.warn(`Background existence check failed for ${modName}:`, backgroundError);
      return false;
    }
  } catch (error) {
    console.error(`Error checking if file exists: ${modName}`, error);
    return isKnownBundledModPath(modName);
  }
}

// Import mod registry
let MOD_REGISTRY = null;

// Load mod registry dynamically
async function loadModRegistry() {
  if (MOD_REGISTRY) return MOD_REGISTRY;
  
  try {
    // This script runs in PAGE CONTEXT (injected), not as a content script
    // So we need to use getModUrl() which constructs URLs from modBaseUrl
    // The modBaseUrl is set by the injector before this script loads
    
    let registryUrl = getBrowserExtensionApi()?.runtime?.getURL?.('content/mod-registry.js') || null;

    if (!registryUrl && modBaseUrl) {
      const baseUrl = modBaseUrl.replace(/mods\/$/, '');
      const extUrl = getExtensionUrlApi();
      registryUrl = extUrl
        ? extUrl.joinExtensionBaseUrl(baseUrl, 'content/mod-registry.js')
        : baseUrl + 'content/mod-registry.js';
      console.log('[Mod Registry] Using modBaseUrl to construct registry path');
    }

    if (!registryUrl) {
      throw new Error('Extension base URL not available for mod registry');
    }

    const extUrl = getExtensionUrlApi();
    if (extUrl) {
      registryUrl = extUrl.normalizeExtensionResourceUrl(registryUrl);
    }
    
    console.log('[Mod Registry] Attempting to load from:', registryUrl);
    
    // Try to import the registry module
    const module = await import(registryUrl);
    MOD_REGISTRY = module;
    console.log('[Mod Registry] Successfully loaded mod registry');
    assertFallbackMatchesRegistry(module);
    return module;
  } catch (error) {
    console.warn('[Mod Registry] Dynamic import failed, using embedded fallback:', error);
    console.warn('[Mod Registry] modBaseUrl was:', modBaseUrl);
    MOD_REGISTRY = createFallbackRegistry();
    return MOD_REGISTRY;
  }
}

async function listAllModFiles() {
  // Only include .js files from Official Mods, Super Mods, and OT Mods
  // User-generated scripts are handled separately via localStorage
  const registry = await loadModRegistry();
  return registry.getAllMods();
}

// List of mods to enable by default - can be overridden by registry
let defaultEnabledMods = [
  'database/welcome.js',
  'database/inventory-database.js',
  'database/creature-database.js',
  'database/equipment-database.js',
  'database/tool-runs.js',
  'database/wiki-export-loader.js',
  'database/maps-database.js',
  'database/player-equipment-database.js',
  'database/firebase-admins.js',
  'Official Mods/Bestiary_Automator.js',
  'Official Mods/Board Analyzer.js',
  'Official Mods/Highscore_Improvements.js',
  'Official Mods/Setup_Manager.js',
  'Official Mods/Usage_List.js',
  // Super Mods enabled by default (user-toggleable in popup)
  'Super Mods/Autoseller.js',
  'Super Mods/Cyclopedia.js',
  'Super Mods/Hunt Analyzer.js',
  // Hidden Super Mods - enabled by default since users can't toggle them in popup
  'Super Mods/Mod Settings.js',
  'Super Mods/RunTracker.js',
  'Super Mods/Outfiter.js'
  // All other mods are disabled by default - users must manually enable them
];

// Update defaultEnabledMods from registry if available
async function getDefaultEnabledMods() {
  try {
    const registry = await loadModRegistry();
    if (registry && registry.DEFAULT_ENABLED_MODS) {
      return registry.DEFAULT_ENABLED_MODS;
    }
  } catch (error) {
    console.warn('[Mod Registry] Could not load default enabled mods from registry:', error);
  }
  return defaultEnabledMods;
}

// Key for localStorage user-generated scripts
const MANUAL_MODS_KEY = 'manualMods';



// Helper function to get user-generated scripts from localStorage
async function getManualMods() {
  return new Promise(resolve => {
    console.log('getManualMods: Requesting manual mods from background script...');
    
    // Use message passing to get manual mods from background script
    const messageId = 'manual_mods_' + Date.now() + '_' + Math.random();
    
    // Set up a listener for the response
    let responseHandler = (event) => {
      if (event.source !== window) return;
      if (event.data && event.data.from === 'BESTIARY_EXTENSION' && event.data.id === messageId) {
        clearTimeout(timeoutId);
        window.removeEventListener('message', responseHandler);
        const mods = event.data.response?.mods || [];
        console.log(`getManualMods: Received ${mods.length} manual mods from background script:`, mods.map(m => m.name));
        resolve(mods);
      }
    };
    
    // Fallback timeout in case no response
    const timeoutId = setTimeout(() => {
      window.removeEventListener('message', responseHandler);
      console.warn('getManualMods: No response from background script, trying direct storage access...');
      
      // Try direct storage access as fallback
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(['manualMods'], result => {
          const mods = result.manualMods || [];
          console.log(`getManualMods: Fallback - Found ${mods.length} manual mods in direct storage access:`, mods.map(m => m.name));
          resolve(mods);
        });
      } else if (typeof browser !== 'undefined' && browser.storage && browser.storage.local) {
        browser.storage.local.get(['manualMods'], result => {
          const mods = result.manualMods || [];
          console.log(`getManualMods: Fallback - Found ${mods.length} manual mods in direct storage access:`, mods.map(m => m.name));
          resolve(mods);
        });
      } else {
        console.warn('getManualMods: No storage API available, using empty array');
        resolve([]);
      }
    }, 2000); // Further reduced timeout for faster fallback
    
    window.addEventListener('message', responseHandler);
    
    // Send request to background script via content_injector
    window.postMessage({
      from: 'BESTIARY_CLIENT',
      id: messageId,
      message: {
        action: 'getManualMods'
      }
    }, '*');
  });
}

// Optimized initialization function with proper sequencing
async function initLocalMods() {
  if (isInitializing) {
    console.log('Initialization already in progress, waiting...');
    return initializationPromise;
  }
  
  if (initializationPromise) {
    console.log('Using existing initialization promise');
    return initializationPromise;
  }
  
  isInitializing = true;
  initializationPromise = (async () => {
    try {
      console.log('Initializing local mods...');
      if (!modBaseUrl) {
        console.warn('Mod base URL not set, waiting for extension communication');
        return;
      }
      

      
      const modFiles = await listAllModFiles();
      const enabledByDefault = await getDefaultEnabledMods();
      
      // Get saved mod states from storage to preserve user toggles
      let savedModStates = {};
      try {
        // Try sync storage first
        if (window.browserAPI && window.browserAPI.storage && window.browserAPI.storage.sync) {
          const syncData = await window.browserAPI.storage.sync.get('localMods');
          if (syncData.localMods && syncData.localMods.length > 0) {
            syncData.localMods.forEach(mod => {
              savedModStates[mod.name] = mod.enabled;
            });
            console.log('[Local Mods] Loaded saved states from sync storage:', Object.keys(savedModStates).length, 'mods');
          }
        }
        // Fallback to local storage
        if (Object.keys(savedModStates).length === 0 && window.browserAPI && window.browserAPI.storage && window.browserAPI.storage.local) {
          const localData = await window.browserAPI.storage.local.get('localMods');
          if (localData.localMods && localData.localMods.length > 0) {
            localData.localMods.forEach(mod => {
              savedModStates[mod.name] = mod.enabled;
            });
            console.log('[Local Mods] Loaded saved states from local storage:', Object.keys(savedModStates).length, 'mods');
          }
        }
      } catch (error) {
        console.warn('[Local Mods] Could not load saved mod states:', error);
      }

      normalizeWelcomeModSavedStates(savedModStates);
      
      let validMods = [];
      
      // Process file-based mods (Official and Super Mods)
      for (const file of modFiles) {
        const exists = await checkFileExists(file);
        if (exists) {
          // Use saved state if available, otherwise check defaultEnabledMods
          const enabled = file === WELCOME_MOD_PATH
            ? true
            : savedModStates.hasOwnProperty(file)
              ? savedModStates[file]
              : enabledByDefault.includes(file);
          
          const displayKey = file.replace('.js','').replace(/_/g,' ');
          const normalizedPath = String(file).toLowerCase();
          const key = normalizedPath === 'official mods/highscore_improvements.js'
            ? 'Highscores'
            : displayKey;

          validMods.push({
            name: file,
            key,
            enabled: enabled,
            type: 'file'
          });
        }
      }
      
      // Process user-generated scripts from localStorage
      const manualMods = await getManualMods();
      
      manualMods.forEach((manualMod) => {
        validMods.push({
          name: `User Mods/${manualMod.name}.js`,
          key: manualMod.name,
          enabled: manualMod.enabled !== false, // Default to enabled unless explicitly disabled
          type: 'manual',
          content: manualMod.content,
          originalName: manualMod.name
        });
      });
      
      if (validMods.length === 0) {
        console.warn('No valid local mods found!');
      } else {
        console.log(`[Local Mods] Found ${validMods.length} mods (${validMods.filter(m => m.type === 'file').length} file, ${validMods.filter(m => m.type === 'manual').length} manual; ${validMods.filter(m => m.enabled).length} enabled by page defaults/saved state)`);
      }
      
      window.localMods = validMods.map(mod => ({
        name: mod.name,
        displayName: mod.key,
        isLocal: true,
        enabled: mod.enabled,
        type: mod.type,
        content: mod.content,
        originalName: mod.originalName
      }));
      ensureWelcomeModAlwaysEnabled(window.localMods);
      
      // Sort mods in the correct order before registering
      window.localMods = window.localMods.sort((a, b) => {
        const getModOrder = (modName) => {
          if (modName.startsWith('database/')) return 0;
          if (modName.startsWith('Official Mods/')) return 1;
          if (modName.startsWith('Super Mods/')) return 2;
          if (modName.startsWith('OT Mods/')) return 3;
          if (modName.startsWith('User Mods/')) return 4;
          return 5; // Unknown mods go last
        };
        
        const orderA = getModOrder(a.name);
        const orderB = getModOrder(b.name);
        
        if (orderA !== orderB) {
          return orderA - orderB;
        }
        
        // Within the same category, maintain alphabetical order
        return a.name.localeCompare(b.name);
      });
      
      // Register mods with the extension
      window.postMessage({
        from: 'BESTIARY_CLIENT',
        message: {
          action: 'registerLocalMods',
          mods: window.localMods
        }
      }, '*');
      
      // Prefer background-driven execution (preserves stored enable/disable states)
      console.log('[Local Mods] Init complete — waiting for background registerLocalMods before execution');
      scheduleInitExecutionFallback();
      
      return window.localMods;
    } finally {
      isInitializing = false;
    }
  })();
  
  return initializationPromise;
}

// Optimized execution function with better error handling and deduplication
// Big content scripts that only a few mods use are injected on demand, right before such a mod runs, so
// players who do not use those mods do not download and parse them on every page load.
const MOD_SCRIPT_DEPENDENCIES = {
  'OT Mods/Challenges.js': [{ file: 'content/custom-battles.js', global: 'CustomBattles' }],
  'OT Mods/Quests.js': [{ file: 'content/custom-battles.js', global: 'CustomBattles' }],
  'OT Mods/Map_Editor.js': [{ file: 'content/custom-battles.js', global: 'CustomBattles' }],
  'Super Mods/Better Highscores.js': [{ file: 'content/event-competition.js', global: 'EventCompetition' }]
};
const onDemandScriptRequests = new Map();

function requestContentScriptInjection(file) {
  return new Promise((resolve, reject) => {
    const id = 'inject_script_' + Date.now() + '_' + Math.random();
    const timeoutId = setTimeout(() => {
      window.removeEventListener('message', onResponse);
      reject(new Error('timed out waiting for the injector'));
    }, 10000);
    function onResponse(event) {
      if (event.source !== window || event.data?.from !== 'BESTIARY_EXTENSION' || event.data.id !== id) return;
      clearTimeout(timeoutId);
      window.removeEventListener('message', onResponse);
      if (event.data.response?.success) resolve();
      else reject(new Error(event.data.response?.error || 'injection failed'));
    }
    window.addEventListener('message', onResponse);
    window.postMessage({ from: 'BESTIARY_CLIENT', id, message: { action: 'injectContentScript', file } }, '*');
  });
}

function ensureContentScript({ file, global }) {
  if (window[global]) return Promise.resolve();
  if (!onDemandScriptRequests.has(file)) {
    onDemandScriptRequests.set(file, (async () => {
      await requestContentScriptInjection(file);
      // The script element has loaded; give the IIFE a moment to publish its global
      for (let attempt = 0; attempt < 20 && !window[global]; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      if (!window[global]) throw new Error('window.' + global + ' missing after loading ' + file);
    })().catch((error) => {
      onDemandScriptRequests.delete(file);
      throw error;
    }));
  }
  return onDemandScriptRequests.get(file);
}

async function ensureModScripts(modName) {
  const dependencies = MOD_SCRIPT_DEPENDENCIES[modName];
  if (!dependencies) return;
  for (const dependency of dependencies) {
    try {
      await ensureContentScript(dependency);
    } catch (error) {
      console.error('[Local Mods] Could not load ' + dependency.file + ' for ' + modName + ':', error);
    }
  }
}

// Per-mod callback attribution for the debugger (Firefox has no long-animation-frame, so this is the only way to name
// the mod that blocks the main thread there). Instead of patching the global timers, each mod body gets its own
// setTimeout / setInterval / requestAnimationFrame / MutationObserver / ResizeObserver through `with (context)`: they
// forward to the real one and time the callback into window.BestiaryModTimings.byMod[label] (obsMs = observer share).
// Only bare names are covered; an explicit `window.setTimeout(...)` in a mod and event listeners are not attributed.
// The game stores are shared globals, so their subscribe() / board.on() and each battle world's events are wrapped
// instead (subMs = subscriber share). Single calls over SLOW_MOD_CALL_MS also land in `slow`, to match them to stalls.
window.BestiaryModTimings = window.BestiaryModTimings || { byMod: Object.create(null), slow: [] };
const SLOW_MOD_CALL_MS = 30;
const MAX_SLOW_MOD_CALLS = 100;
function timeModCallback(label, fn, shareKey, what) {
  const byMod = window.BestiaryModTimings.byMod;
  const rec = byMod[label] || (byMod[label] = { calls: 0, ms: 0, max: 0, obsMs: 0, subMs: 0 });
  return function (...args) {
    const t0 = performance.now();
    try {
      return fn.apply(this, args);
    } finally {
      const d = performance.now() - t0;
      rec.calls++;
      rec.ms += d;
      if (shareKey) rec[shareKey] += d;
      if (d > rec.max) rec.max = d;
      if (d >= SLOW_MOD_CALL_MS) {
        const slow = window.BestiaryModTimings.slow;
        slow.push({ at: Date.now(), ms: d, mod: label, what: what || (shareKey === 'obsMs' ? 'observer' : 'timer') });
        if (slow.length > MAX_SLOW_MOD_CALLS) slow.shift();
      }
    }
  };
}

// Name of the mod whose source is on the stack, or undefined (the game's own code).
function callingModLabel() {
  return new Error().stack?.match(/\/bestiary-mod\/([\w.-]+)\.js/)?.[1];
}

// Replaces owner[method] so a callback registered by a mod is timed; `at` is the callback's argument position.
// `nested` stops a method that registers through another wrapped one (once -> subscribe) from counting twice.
let registeringTimedCallback = false;
function timeRegistrations(owner, method, at, describe) {
  const original = owner?.[method];
  if (typeof original !== 'function' || original.__baTimed) return;
  const wrapper = function (...args) {
    const nested = registeringTimedCallback;
    const label = !nested && typeof args[at] === 'function' && callingModLabel();
    if (label) args[at] = timeModCallback(label, args[at], 'subMs', describe(args));
    registeringTimedCallback = true;
    try {
      return original.apply(this, args);
    } finally {
      registeringTimedCallback = nested;
    }
  };
  wrapper.__baTimed = true;
  owner[method] = wrapper;
}

// A battle world's emitters are new objects every battle.
function timeWorldEvents(event) {
  const world = event?.world;
  const emitters = [['onGameStart', world?.onGameStart], ['onGameEnd', world?.onGameEnd]];
  Object.entries(world?.grid || {}).forEach(([key, value]) => {
    if (/^onActor/.test(key)) emitters.push([key, value]);
  });
  emitters.forEach(([name, emitter]) => {
    timeRegistrations(emitter, 'subscribe', 0, () => `world ${name}`);
    timeRegistrations(emitter, 'once', 0, () => `world ${name}`);
  });
}

// Only callbacks registered from a mod's own source (its sourceURL is in the stack) are timed; the game's own
// subscribers pass through untouched.
function timeStoreSubscribers() {
  ['board', 'player', 'game', 'gameTimer', 'daily'].forEach((name) => {
    timeRegistrations(globalThis.state?.[name], 'subscribe', 0, () => `${name} subscribe`);
  });
  const board = globalThis.state?.board;
  if (typeof board?.on !== 'function' || board.on.__baTimed) return;
  // Registered before any mod's listener, so a world's emitters are wrapped before mods subscribe to them.
  board.on('newGame', timeWorldEvents);
  board.on('emitNewGame', timeWorldEvents);
  timeRegistrations(board, 'on', 1, ([eventName]) => `board ${eventName}`);
}

function createModTimerShims(label) {
  timeStoreSubscribers();
  const shim = (name) => (cb, ...rest) => window[name](typeof cb === 'function' ? timeModCallback(label, cb) : cb, ...rest);
  const shims = {
    setTimeout: shim('setTimeout'),
    setInterval: shim('setInterval'),
    requestAnimationFrame: shim('requestAnimationFrame')
  };
  ['MutationObserver', 'ResizeObserver'].forEach((name) => {
    const Native = window[name];
    if (typeof Native !== 'function') return;
    shims[name] = class extends Native {
      constructor(cb) {
        super(typeof cb === 'function' ? timeModCallback(label, cb, 'obsMs') : cb);
      }
    };
  });
  return shims;
}

async function executeLocalMod(modNameOrObject, forceExecution = false) {
  // Handle both string (mod name) and object (mod object) parameters
  const isModObject = typeof modNameOrObject === 'object' && modNameOrObject !== null;
  const modName = isModObject ? modNameOrObject.name : modNameOrObject;
  const mod = isModObject ? modNameOrObject : window.localMods.find(m => m.name === modNameOrObject);

  // Label the eval'd mod body so DevTools shows "<Mod Name>.js:123" instead of an
  // anonymous "VM123:456", and so stack traces / the Error Log carry the mod name.
  // The `//# sourceURL=` directive stops at the first whitespace, so the label must
  // contain none — collapse spaces / apostrophes / other punctuation to "_".
  const modSourceLabel = String(modName)
    .replace(/^.*[\\/]/, '')      // drop any path prefix
    .replace(/\.jsx?$/i, '')      // drop extension
    .replace(/[^\w.-]+/g, '_')    // spaces & punctuation -> _
    .replace(/^_+|_+$/g, '')      // trim leading/trailing _
    || 'mod';
  // Must be an ABSOLUTE same-origin https URL, not a bare "bestiary-mod/<name>.js".
  // WebKit (Orion on iOS) treats `//# sourceURL=` as the script's real resource URL
  // and derives that script's origin / fetch base from it. A scheme-less value left
  // mod code in an opaque origin, so every cross-origin `fetch()` from a mod (all the
  // Firebase sync calls) failed with `TypeError: Load failed`. Anchoring it to the
  // page origin keeps mods same-origin with the game — fetch works — while DevTools
  // and the Error Log still show "<Mod_Name>.js:123". Chrome/Firefox treat sourceURL
  // as a label only and are unaffected either way.
  const modSourceOrigin =
    (typeof window !== 'undefined' && window.location && /^https?:$/.test(window.location.protocol))
      ? window.location.origin
      : 'https://bestiaryarena.com';
  const modSourceUrl = `${modSourceOrigin}/bestiary-mod/${modSourceLabel}.js`;
  
  // If already executed, log and exit (but allow a forced re-execution if needed)
  if (executedMods[modName] && !forceExecution) {
    return executedMods[modName];
  }

  // Check if the mod exists and is enabled
  if (!mod) {
    console.error(`Cannot execute mod ${modName}: mod not found in local mods list`);
    return null;
  }
  
  if (!mod.enabled && !forceExecution) {
    return null;
  }

  await ensureModScripts(modName);

  let content = null;
  
  // Check if this is a user-generated script (manual mod)
  if (mod && mod.type === 'manual' && mod.content) {
    // Use the content directly from the mod object
    content = mod.content;
  } else {
    // Fetch content from file for file-based mods
    if (!modBaseUrl) {
      console.error(`Cannot execute mod ${modName}: mod base URL not set yet`);
      return null;
    }
    
    content = await getLocalModContent(modName);
    
    if (!content) {
      console.error(`Failed to load local mod: ${modName}`);
      return null;
    }
  }
  
  try {
    // Wait until mod-bar API is ready (ui.addButton survives UI component merge)
    if (!isModApiReadyForExecution()) {
      console.warn(`Mod API UI not ready yet, will retry executing mod: ${modName}`);
      
      let retryCount = 0;
      let retryDone = false;
      const maxRetries = 20;
      const finishRetry = () => {
        if (retryDone) return;
        retryDone = true;
        document.removeEventListener('bestiary-mod-api-ready', onReady);
        executeLocalMod(modNameOrObject, forceExecution);
      };
      const checkAndExecute = () => {
        if (retryDone) return;
        retryCount++;
        if (isModApiReadyForExecution()) {
          console.log(`Mod API UI ready on retry ${retryCount}, executing mod: ${modName}`);
          finishRetry();
        } else if (retryCount < maxRetries) {
          setTimeout(checkAndExecute, 300);
        } else {
          retryDone = true;
          document.removeEventListener('bestiary-mod-api-ready', onReady);
          console.error(`Mod API UI not ready after ${maxRetries} retries, giving up on mod: ${modName}`);
        }
      };

      const onReady = () => {
        document.removeEventListener('bestiary-mod-api-ready', onReady);
        if (retryDone) return;
        if (isModApiReadyForExecution()) {
          finishRetry();
        } else {
          setTimeout(checkAndExecute, 300);
        }
      };
      document.addEventListener('bestiary-mod-api-ready', onReady);
      setTimeout(checkAndExecute, 300);
      return null;
    }

    // Get saved config for the mod via page communication
    let modConfig = {};
    try {
      const configId = generateMessageId();
      
      // Request mod config via message to the injector
      window.postMessage({
        from: 'BESTIARY_CLIENT',
        id: configId,
        message: {
          action: 'getLocalModConfig',
          modName: modName
        }
      }, '*');

      // Wait for config response before executing
      return new Promise((resolve) => {
        const responseHandler = (event) => {
          if (event.source !== window) return;
          if (event.data && event.data.from === 'BESTIARY_EXTENSION' && event.data.id === configId) {
            window.removeEventListener('message', responseHandler);
            clearTimeout(timeoutId);
            
            if (event.data.response && event.data.response.success) {
              modConfig = event.data.response.config || {};
            }
            
            // Include enabled state in config
            modConfig.enabled = mod.enabled;
            
            executeModWithConfig();
          }
        };
        
        const executeModWithConfig = () => {
          try {
            const scriptContext = {
              hash: `local_${modName}`,
              config: modConfig,
              api: window.BestiaryModAPI,
              // Add debug flag to context
              BESTIARY_DEBUG: window.BESTIARY_DEBUG || localStorage.getItem('bestiary-debug') === 'true',
              // Seed exports so a bare `exports = {…}` inside `with (context)` binds to
              // THIS property (and `return context.exports` sees it), not a stray global.
              exports: {},
              ...createModTimerShims(modSourceLabel)
            };

            const scriptFunction = new Function('context', `
              // Console verbosity is handled globally by content/ba-logger.js.
              with (context) {
                ${content}
              }
              // Return any exports
              return context.exports;
              //# sourceURL=${modSourceUrl}
            `);
            
            const scriptResult = scriptFunction(scriptContext);
            executedMods[modName] = {
              name: modName,
              exports: scriptResult,
              context: scriptContext
            };
            
            resolve(executedMods[modName]);
          } catch (error) {
            // Size and ending tell a cut-off copy apart from a browser rejecting complete code.
            console.error(`Error executing mod ${modName} (${content.length} chars, ends ${JSON.stringify(content.slice(-40))}):`, error);
            resolve(null);
          }
        };
        
        // Add event listener for config response
        window.addEventListener('message', responseHandler);
        
        // Timeout fallback after 1 second
        const timeoutId = setTimeout(() => {
          window.removeEventListener('message', responseHandler);
          console.warn(`Config timeout for mod ${modName}, proceeding with default config`);
          modConfig.enabled = mod.enabled;
          executeModWithConfig();
        }, 1000);
      });
    } catch (error) {
      console.warn(`Could not load config for mod ${modName}:`, error);
      
      const scriptContext = {
        hash: `local_${modName}`,
        config: { enabled: mod.enabled },
        api: window.BestiaryModAPI,
        // Add debug flag to context
        BESTIARY_DEBUG: window.BESTIARY_DEBUG || localStorage.getItem('bestiary-debug') === 'true',
        // See note above: seed exports so bare `exports = {…}` binds to context.exports.
        exports: {},
        ...createModTimerShims(modSourceLabel)
      };

      const scriptFunction = new Function('context', `
        // Console verbosity is handled globally by content/ba-logger.js.
        with (context) {
          ${content}
        }
        // Return any exports
        return context.exports;
        //# sourceURL=${modSourceUrl}
      `);
      
      const scriptResult = scriptFunction(scriptContext);
      executedMods[modName] = {
        name: modName,
        exports: scriptResult,
        context: scriptContext
      };
      
      return executedMods[modName];
    }
  } catch (error) {
    console.error(`Error executing local mod ${modName}:`, error);
    throw error;
  }
}

async function runModBatch(mods, forceExecution, results) {
  for (const mod of mods) {
    if (mod.enabled || forceExecution) {
      batchAttemptedMods.add(mod.name);
      try {
        const result = await executeLocalMod(mod, forceExecution);
        if (result) {
          results.push({ mod: mod.name, success: true, result });
        } else {
          results.push({ mod: mod.name, success: false, error: 'Failed to load or execute' });
        }
      } catch (error) {
        console.error(`Failed to execute mod ${mod.name}:`, error);
        results.push({ mod: mod.name, success: false, error: error.message });
      }
    }
  }
}

// Optimized batch execution function
async function executeModsInOrder(mods, forceExecution = false) {
  if (isBatchExecuting) {
    console.log('[Local Mods] Batch execution already in progress, skipping duplicate call');
    return [];
  }
  
  isBatchExecuting = true;
  console.log(`[Local Mods] Executing ${mods.length} mods in order...`);

  window.postMessage({
    from: 'LOCAL_MODS_LOADER',
    action: 'modBatchExecutionStarted',
    modCount: mods.length
  }, '*');
  
  try {
    const results = [];
    const databaseMods = mods.filter(mod => mod.name.startsWith('database/'));
    const gameMods = mods.filter(mod => !mod.name.startsWith('database/'));

    await runModBatch(databaseMods, forceExecution, results);

    if (gameMods.length > 0) {
      if (hasReactHydrationError() && useStrictLoaderCompletion()) {
        console.warn('[Local Mods] Skipping game-dependent mods — React hydration error already detected');
      } else {
        console.log(`[Local Mods] Waiting for page ready before ${gameMods.length} game-dependent mod(s)...`);
        const maxWait = prefersRelaxedLoader() ? 5000 : GAME_STATE_MAX_WAIT_MS;
        const ready = await waitForLoadReady(maxWait);
        if (!ready) {
          console.warn('[Local Mods] Page not ready after max wait — executing game mods anyway (Welcome may refresh)');
        } else {
          console.log('[Local Mods] Page ready — executing game-dependent mods');
        }
        if (!hasReactHydrationError() || !useStrictLoaderCompletion()) {
          await runModBatch(gameMods, forceExecution, results);
        } else {
          console.warn('[Local Mods] Skipping game-dependent mods — React hydration error detected during wait');
        }
      }
    }
    
    const failed = results.filter(r => !r.success).length;
    console.log(`[Local Mods] Batch complete: ${results.length} mods${failed ? `, ${failed} failed` : ''}`);
    
    // Send completion signal to Welcome mod after a delay to ensure all mods are fully loaded and listeners are set up
    setTimeout(() => {
      sendCompletionSignal(results);
    }, 500); // Increased delay to ensure Welcome mod is ready
    
    return results;
  } finally {
    // isBatchExecuting stays true until sendCompletionSignal runs
  }
}

// Generate unique ID for messages
let messageIdCounter = 0;
function generateMessageId() {
  return `mod_msg_${Date.now()}_${messageIdCounter++}`;
}

// ---- Load failure: error toast, then auto-retry by page refresh ----
const MOD_LOAD_RETRY_KEY = 'mod-load-retry-count';
const MAX_MOD_LOAD_RETRIES = 3;
const MOD_LOAD_REFRESH_DELAY_MS = 3000;
let loadFailureHandled = false;

function getModLoadRetryCount() {
  try {
    return parseInt(sessionStorage.getItem(MOD_LOAD_RETRY_KEY) || '0', 10) || 0;
  } catch {
    return 0;
  }
}

function resetModLoadRetryCount() {
  try {
    sessionStorage.removeItem(MOD_LOAD_RETRY_KEY);
  } catch {
    // ignore storage failures
  }
}

// A refresh is only safe while the retry count survives it; otherwise it would loop forever.
function storeModLoadRetryCount(count) {
  try {
    sessionStorage.setItem(MOD_LOAD_RETRY_KEY, String(count));
    return true;
  } catch {
    return false;
  }
}

function handleModLoadFailure(errors) {
  if (!Array.isArray(errors) || errors.length === 0 || loadFailureHandled) return false;
  loadFailureHandled = true;

  const retryCount = getModLoadRetryCount();
  console.warn(
    `[Mod Loader] Load failure (${errors.length} error(s)): ${errors.map((e) => e.mod || 'unknown').join(', ')}`,
    `(retry ${retryCount}/${MAX_MOD_LOAD_RETRIES})`
  );

  const relaxed = prefersRelaxedLoader();
  const willRetry = !relaxed && retryCount < MAX_MOD_LOAD_RETRIES && storeModLoadRetryCount(retryCount + 1);
  const names = [...new Set(errors.map((e) => String(e.mod || 'unknown').split('/').pop().replace(/\.js$/i, '')))];
  let message = `Loading failed (${errors.length}): ${names.join(', ')}`;
  if (willRetry) {
    message += `. Refreshing in ${MOD_LOAD_REFRESH_DELAY_MS / 1000}s (${retryCount + 1}/${MAX_MOD_LOAD_RETRIES})`;
  } else if (!relaxed) {
    message += '. Auto-retry limit reached';
  }

  window.BAToast?.show({
    mod: window.BestiaryModAPI?.i18n?.t?.('mods.welcome.modName') || 'SuperMod Loader',
    message,
    type: 'error',
    duration: willRetry ? MOD_LOAD_REFRESH_DELAY_MS : 8000
  });

  if (willRetry) {
    setTimeout(() => window.location.reload(), MOD_LOAD_REFRESH_DELAY_MS);
  }
  return true;
}

// welcome.js reports problems it detects itself
window.BestiaryLoaderFailure = { handle: handleModLoadFailure, resetRetryCount: resetModLoadRetryCount };

// Simple completion signal - send once when all mods are done
let completionSignalSent = false;
let lastCompletionErrors = [];

function schedulePostBatchCatchup() {
  const pending = (window.localMods || []).filter(mod => mod.enabled && !executedMods[mod.name] && !batchAttemptedMods.has(mod.name));
  if (pending.length === 0) {
    return;
  }
  console.log(`[Local Mods] ${pending.length} enabled mod(s) not yet executed — scheduling catch-up batch`);
  resetCompletionSignal();
  setTimeout(() => triggerModExecution(pending, 'post-batch-catchup'), 0);
}

function sendCompletionSignal(results = []) {
  if (completionSignalSent) {
    return; // Only send once
  }
  
  const errors = results
    .filter(r => !r.success)
    .map(r => ({ mod: r.mod, error: r.error || 'Failed to load or execute' }));

  const ranGameMods = results.some(r => modRequiresGameState(r.mod));
  if (useStrictLoaderCompletion() && ranGameMods && !isGameStateReady()) {
    errors.push({ mod: 'loader', error: 'Game state not ready (board/player unavailable)' });
    console.warn('[Local Mods] Game state still not ready after mod batch — reporting to Welcome for refresh');
  } else if (!useStrictLoaderCompletion() && ranGameMods && !isGameStateReady()) {
    console.warn('[Local Mods] Relaxed loader: game state not ready at completion (non-fatal)');
  }

  if (useStrictLoaderCompletion() && hasReactHydrationError()) {
    errors.push({ mod: 'loader', error: 'React hydration error detected (#418/#423)' });
    console.warn('[Local Mods] React hydration error detected — reporting to Welcome for refresh');
  } else if (!useStrictLoaderCompletion() && hasReactHydrationError()) {
    console.warn('[Local Mods] Relaxed loader: hydration error detected at completion (non-fatal)');
  }

  console.log('[Local Mods] All mods completed - sending signal', errors.length ? `with ${errors.length} error(s)` : 'successfully');
  completionSignalSent = true;
  lastCompletionErrors = errors;

  if (errors.length > 0 && window.BestiaryLoaderErrorLog) {
    window.BestiaryLoaderErrorLog.report(
      'loader',
      `Load completed with ${errors.length} error(s)`,
      errors.map((entry) => `${entry.mod}: ${entry.error}`).join('\n'),
      'error'
    );
  }

  if (errors.length > 0) {
    handleModLoadFailure(errors);
  } else {
    resetModLoadRetryCount();
    window.__BA_RESET_CRASH_RECOVERY_RETRY__?.();
  }
  
  window.postMessage({
    from: 'LOCAL_MODS_LOADER',
    action: 'allModsLoaded',
    errors
  }, '*');
  
  isBatchExecuting = false;
  schedulePostBatchCatchup();
}

// Reset completion signal flag (for testing/reloading)
function resetCompletionSignal() {
  completionSignalSent = false;
  lastCompletionErrors = [];
  loadFailureHandled = false;
}

// Call one executed mod's exports.cleanup(), swallowing any error/rejection.
function runExecutedModCleanup(modName) {
  const cleanup = executedMods[modName]?.exports?.cleanup;
  if (typeof cleanup !== 'function') return;
  try {
    const result = cleanup();
    if (result && typeof result.catch === 'function') {
      result.catch((err) => console.error(`[Local Mods] ${modName} cleanup() rejected:`, err));
    }
  } catch (err) {
    console.error(`[Local Mods] ${modName} cleanup() threw:`, err);
  }
}

// Tear down every executed mod before a soft reload re-runs their bodies — otherwise
// each reload duplicates every listener / timer / observer / subscription the mods set up.
function runAllExecutedModCleanups(reason) {
  const names = Object.keys(executedMods);
  if (names.length === 0) return;
  console.log(`[Local Mods] Running cleanup for ${names.length} mod(s) before ${reason}`);
  // Reverse of load order: unwind in the opposite order things were set up.
  for (const modName of names.reverse()) {
    runExecutedModCleanup(modName);
  }
}

document.addEventListener('reloadLocalMods', () => {
  console.log('[Local Mods] Reloading...');
  runAllExecutedModCleanups('reload');
  window.localMods = [];
  executedMods = {};
  batchAttemptedMods.clear();
  initializationPromise = null; // Reset initialization promise
  executionTriggered = false;
  clearInitExecutionFallbackTimer();
  resetCompletionSignal(); // Reset completion signal flag
  resetReactHydrationErrorFlag();
  initLocalMods();
});

// Expose API functions immediately so they're available
window.localModsAPI.executeLocalMod = executeLocalMod;
window.localModsAPI.executeModsInOrder = executeModsInOrder;
window.localModsAPI.isBatchExecuting = () => isBatchExecuting;
window.localModsAPI.wasCompletionSignalSent = () => completionSignalSent;
window.localModsAPI.getLastLoadErrors = () => lastCompletionErrors;
window.localModsAPI.isGameStateReady = isGameStateReady;
window.localModsAPI.waitForGameState = waitForGameState;
window.localModsAPI.waitForLoadReady = waitForLoadReady;
window.localModsAPI.hasReactHydrationError = hasReactHydrationError;

window.addEventListener('message', function(event) {
  if (event.source !== window) return;
  
  if (event.data && event.data.from === 'BESTIARY_EXTENSION') {
    if (event.data.modBaseUrl) {
      modBaseUrl = event.data.modBaseUrl;
      
      // Now that we have the base URL, we can initialize
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initLocalMods);
      } else {
        initLocalMods();
      }
    }
    
    if (event.data.message && event.data.message.action === 'registerLocalMods') {
      clearInitExecutionFallbackTimer();
      if (event.data.message.mods && Array.isArray(event.data.message.mods)) {
        // Merge with existing mods instead of replacing to avoid dropping file-based mods
        const incoming = event.data.message.mods;
        const existingByName = new Map(window.localMods.map(m => [m.name, m]));
        
        // Update or add from incoming
        for (const inc of incoming) {
          const prev = existingByName.get(inc.name);
          if (prev) {
            // Preserve type/content/displayName from existing; update enabled state from incoming
            prev.enabled = inc.enabled;
          } else {
            existingByName.set(inc.name, inc);
          }
        }
        
        // Sort mods in the correct order: Database -> Official -> Super -> OT -> User
        const sortedMods = Array.from(existingByName.values()).sort((a, b) => {
          const getModOrder = (modName) => {
            if (modName.startsWith('database/')) return 0;
            if (modName.startsWith('Official Mods/')) return 1;
            if (modName.startsWith('Super Mods/')) return 2;
            if (modName.startsWith('OT Mods/')) return 3;
            if (modName.startsWith('User Mods/')) return 4;
            return 5; // Unknown mods go last
          };
          
          const orderA = getModOrder(a.name);
          const orderB = getModOrder(b.name);
          
          if (orderA !== orderB) {
            return orderA - orderB;
          }
          
          // Within the same category, maintain alphabetical order
          return a.name.localeCompare(b.name);
        });
        
        window.localMods = sortedMods;
        ensureWelcomeModAlwaysEnabled(window.localMods);
        
        // Execute all enabled mods from stored states in correct order
        const enabledMods = window.localMods.filter(mod => mod.enabled);
        console.log(`[Local Mods] registerLocalMods: ${enabledMods.length}/${window.localMods.length} enabled`);
        if (enabledMods.length > 0 && !isBatchExecuting) {
          triggerModExecution(enabledMods, 'background-registerLocalMods');
        } else if (isBatchExecuting) {
          console.log('[Local Mods] Skipping execution — batch already in progress');
        } else {
          console.log('[Local Mods] No enabled mods found in stored states');
          setTimeout(() => sendCompletionSignal([]), 500);
        }
      }
    }
    
    if (event.data.message && event.data.message.action === 'executeLocalMod') {
      const modName = event.data.message.name;
      const force = !!event.data.message.force;
      
      // Skip if we're in batch execution mode to prevent duplicates
      if (isBatchExecuting && !force) {
        return;
      }
      
      // If this is a force execution, allow it
      if (force) {
        executeLocalMod(modName, force).catch(err => {
          console.error(`Error executing local mod ${modName} on request:`, err);
        });
        return;
      }
      
      // For normal execution, check if we should use batch execution instead
      const enabledMods = window.localMods.filter(mod => mod.enabled);
      if (enabledMods.length > 1 && !isBatchExecuting) {
        triggerModExecution(enabledMods, 'executeLocalMod-batch');
      } else {
        executeLocalMod(modName, force).catch(err => {
          console.error(`Error executing local mod ${modName} on request:`, err);
        });
      }
    }
    
    if (event.data.message && event.data.message.action === 'updateLocalModState') {
      const modName = event.data.message.name;
      const enabled = event.data.message.enabled;
      console.log(`[Local Mods] State update: ${modName} -> ${enabled}`);
      
      // Find the mod in our local list and update its state
      const modIndex = window.localMods.findIndex(mod => mod.name === modName);
      if (modIndex !== -1) {
        window.localMods[modIndex].enabled = enabled;

        if (enabled && !executedMods[modName]) {
          // Re-enable: run it if it hasn't been executed yet.
          executeLocalMod(modName).catch(error => {
            console.error(`Error auto-executing mod ${modName}:`, error);
          });
        } else if (!enabled && executedMods[modName]) {
          // Disable: actually tear the mod down (it used to keep running). Mods that
          // wire their own updateLocalModState listener may also self-clean — every
          // audited cleanup() is idempotent and this call is error-swallowed, so a
          // double call is harmless. Drop the record so a re-enable re-runs the body.
          console.log(`[Local Mods] Disabling ${modName} — running cleanup()`);
          runExecutedModCleanup(modName);
          delete executedMods[modName];
        }
      } else {
        console.error(`Cannot update state: mod ${modName} not found in local mods list`);
      }
    }
  }
});

console.log('[Local Mods] Loader setup complete — waiting for mod base URL');

