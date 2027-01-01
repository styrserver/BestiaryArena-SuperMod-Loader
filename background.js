/**
 * BestiaryArena SuperMod Loader - background.js
 * 
 * Supports loading mods from:
 * - base64: Inline base64-encoded scripts
 * - URL: Direct HTTP(S) links
 * - GitHub: owner/repo/branch/path
 * - Gist: Gist hash
 * 
 * SECURITY WARNING:
 * - Remote and dynamic scripts are potentially dangerous.
 * - All scripts are fetched and executed in the extension context.
 * - Users should only load mods from trusted sources.
 * 
 * See documentation below for each function.
 */
try {
  if (typeof importScripts === 'function') {
    importScripts('content/ba-logger.js');
  }
} catch (error) {
  console.error('Background: Failed to load ba-logger.js:', error);
}

try {
  if (typeof BestiaryExtensionUrl === 'undefined' && typeof importScripts === 'function') {
    importScripts('content/extension-url.js');
  }
} catch (error) {
  console.error('Background: Failed to load extension-url.js:', error);
}

try {
  if (typeof BestiaryModRegistry === 'undefined' && typeof importScripts === 'function') {
    importScripts('content/mod-registry.js');
  }
} catch (error) {
  console.error('Background: Failed to load mod-registry.js:', error);
}

// Polyfill for browser API (Firefox/Chromium separation)
const browserAPI = (function() {
  if (typeof browser !== 'undefined') {
    return browser;
  } else if (typeof chrome !== 'undefined') {
    return chrome;
  } else {
    console.error('No browser API available');
    return null;
  }
})();

const scriptCache = {};

let modToggleQueue = Promise.resolve();
let registeredTabs = new Set(); // Track which tabs have received local mods

const LOADER_ERROR_STORAGE_KEY = 'ba-loader-errors';
const MAX_LOADER_ERRORS = 300;

function appendBackgroundLoaderError(entry) {
  if (!browserAPI?.storage?.local) return;
  if ((entry.level || 'error') !== 'error') return;
  const fullEntry = {
    ts: entry.ts || Date.now(),
    version: browserAPI.runtime.getManifest().version,
    level: entry.level || 'error',
    source: entry.source || 'background',
    message: entry.message || '',
    detail: entry.detail || undefined
  };
  browserAPI.storage.local.get([LOADER_ERROR_STORAGE_KEY], (result) => {
    const existing = Array.isArray(result[LOADER_ERROR_STORAGE_KEY]) ? result[LOADER_ERROR_STORAGE_KEY] : [];
    existing.push(fullEntry);
    browserAPI.storage.local.set({ [LOADER_ERROR_STORAGE_KEY]: existing.slice(-MAX_LOADER_ERRORS) });
  });
}

// content/ba-logger.js (loaded via importScripts above) proxies console.* and
// captures uncaught errors in the worker; route everything it produces here.
globalThis.__BA_recordLoaderError = appendBackgroundLoaderError;
if (Array.isArray(globalThis.__BA_LOGGER_PENDING__)) {
  for (const entry of globalThis.__BA_LOGGER_PENDING__.splice(0)) appendBackgroundLoaderError(entry);
}

function resolveMessageTabId(message, sender) {
  if (message && message.tabId != null) return message.tabId;
  if (sender && sender.tab && sender.tab.id != null) return sender.tab.id;
  return null;
}

function sendMessageToResolvedTab(message, sender, payload) {
  const tabId = resolveMessageTabId(message, sender);
  if (tabId == null) {
    console.warn('[Background] No tab context for tabs.sendMessage:', payload?.action);
    return false;
  }
  browserAPI.tabs.sendMessage(tabId, payload);
  return true;
}

/** Allow a fresh delivery for this tab (new navigation / content-script inject). */
function clearTabModDelivery(tabId) {
  if (tabId == null) return;
  if (registeredTabs.delete(tabId)) {
    console.log(`Cleared mod loader delivery state for tab ${tabId}`);
  }
}

/** Push remote scripts + stored local mod states to a tab (once per page load). */
function deliverModLoaderToTab(tabId, enabledScripts) {
  if (registeredTabs.has(tabId)) {
    console.log(`Tab ${tabId} already received mod loader payload, skipping duplicate delivery`);
    return Promise.resolve(false);
  }

  browserAPI.tabs.sendMessage(tabId, {
    action: 'loadScripts',
    scripts: enabledScripts
  });

  return getLocalMods().then((mods) => {
    browserAPI.tabs.sendMessage(tabId, {
      action: 'registerLocalMods',
      mods
    });

    registeredTabs.add(tabId);
    console.log(`Delivered mod loader payload to tab ${tabId}:`, {
      remoteScripts: enabledScripts.length,
      localMods: mods.length
    });
    return true;
  }).catch((error) => {
    // The page then runs its own fallback; nothing is saved.
    console.error('[Background] Could not read mod states, not delivering them:', error);
    return false;
  });
}

const GITHUB_OPTIONAL_ORIGINS = [
  '*://*.gist.githubusercontent.com/*',
  '*://gist.githubusercontent.com/*',
  '*://*.raw.githubusercontent.com/*',
  '*://raw.githubusercontent.com/*'
];

async function hasGitHubHostAccess() {
  if (!browserAPI || !browserAPI.permissions) {
    return true;
  }
  try {
    return await browserAPI.permissions.contains({ origins: GITHUB_OPTIONAL_ORIGINS });
  } catch (error) {
    console.error('Error checking GitHub host permissions:', error);
    return false;
  }
}

/** Extension resource path for a bundled mod (database/* or mods/*). */
function resolveModResourcePath(modName) {
  if (typeof BestiaryExtensionUrl !== 'undefined' && BestiaryExtensionUrl.resolveBundledModPath) {
    return BestiaryExtensionUrl.resolveBundledModPath(modName);
  }
  if (!modName || typeof modName !== 'string') {
    throw new Error('Invalid mod name');
  }
  const filesystemPath = String(modName)
    .replace(/^Official Mods\//, 'Official_Mods/')
    .replace(/^Super Mods\//, 'Super_Mods/')
    .replace(/^OT Mods\//, 'OT_Mods/');
  if (filesystemPath.startsWith('database/') || filesystemPath.startsWith('mods/')) {
    return filesystemPath;
  }
  return `mods/${filesystemPath}`;
}

function isServiceWorkerContext() {
  try {
    return typeof ServiceWorkerGlobalScope !== 'undefined' &&
      typeof self !== 'undefined' &&
      self instanceof ServiceWorkerGlobalScope;
  } catch {
    return false;
  }
}

const WELCOME_MOD_PATH = 'database/welcome.js';

function ensureWelcomeModAlwaysEnabled(mods) {
  if (!Array.isArray(mods)) return false;
  let changed = false;
  for (const mod of mods) {
    if (mod.name === WELCOME_MOD_PATH && !mod.enabled) {
      mod.enabled = true;
      changed = true;
    }
  }
  return changed;
}

const BUNDLED_MOD_PREFIXES = ['database/', 'Official Mods/', 'Super Mods/', 'OT Mods/'];

function buildBundledModEntry(modPath, defaultEnabledMods) {
  const fileName = modPath.split('/').pop();
  return {
    name: modPath,
    displayName: fileName.replace('.js', '').replace(/_/g, ' '),
    isLocal: true,
    enabled: defaultEnabledMods.includes(modPath),
    type: 'file'
  };
}

function getModOrder(modName) {
  if (modName.startsWith('database/')) return 0;
  if (modName.startsWith('Official Mods/')) return 1;
  if (modName.startsWith('Super Mods/')) return 2;
  if (modName.startsWith('OT Mods/')) return 3;
  if (modName.startsWith('User Mods/')) return 4;
  return 5;
}

function sortLocalModsList(mods) {
  return [...mods].sort((a, b) => {
    const orderA = getModOrder(a.name);
    const orderB = getModOrder(b.name);
    if (orderA !== orderB) return orderA - orderB;
    return a.name.localeCompare(b.name);
  });
}

const isUserMod = (mod) => mod.name.startsWith('User Mods/');

// Only writer of the stored `localMods`. User Mods are left out: `manualMods` owns them, with their source code.
// chrome.storage.sync allows 8 KB per item, so it carries the on/off states only.
// Returns false if a stale sync copy is left behind, which would override this save on the next read.
async function saveLocalMods(mods) {
  const entries = mods.filter((mod) => !isUserMod(mod)).map(({ content, ...entry }) => entry);
  await browserAPI.storage.local.set({ localMods: entries });
  try {
    await browserAPI.storage.sync.set({ localMods: entries.map(({ name, enabled }) => ({ name, enabled })) });
  } catch (syncError) {
    console.warn('[Background] sync write of localMods failed, keeping local only:', syncError?.message || syncError);
    try {
      await browserAPI.storage.sync.remove('localMods');
    } catch (removeError) {
      console.error('[Background] Could not drop the stale synced mod states:', removeError);
      return false;
    }
  }
  return true;
}

async function reconcileBundledMods(storedMods) {
  const bundledPaths = BestiaryModRegistry.getAllMods();
  const defaultEnabledMods = BestiaryModRegistry.DEFAULT_ENABLED_MODS;
  const byName = new Map(storedMods.map((mod) => [mod.name, mod]));
  let changed = false;

  // Drop stored entries for bundled files that were renamed or removed, or the page keeps trying to load them.
  const bundled = new Set(bundledPaths);
  for (const name of byName.keys()) {
    if (BUNDLED_MOD_PREFIXES.some((prefix) => name.startsWith(prefix)) && !bundled.has(name)) {
      byName.delete(name);
      changed = true;
    }
  }

  for (const modPath of bundledPaths) {
    if (!byName.has(modPath)) {
      byName.set(modPath, buildBundledModEntry(modPath, defaultEnabledMods));
      changed = true;
    }
  }

  if (!changed) return storedMods;

  const merged = sortLocalModsList(Array.from(byName.values()));
  await saveLocalMods(merged);
  console.log('[Background] Reconciled stored mods with mod-registry');
  return merged;
}

// Enhanced function to handle multiple mod sources
function parseModSource(source) {
  // Check if it's a base64 encoded content
  if (source.startsWith('base64:')) {
    return {
      type: 'base64',
      content: source.substring(7)
    };
  }
  
  // Check if it's a direct URL
  if (source.startsWith('http://') || source.startsWith('https://')) {
    return {
      type: 'url',
      url: source
    };
  }
  
  // Check if it's a GitHub raw file path (format: owner/repo/branch/path/to/file)
  if (source.includes('/') && !source.includes('://')) {
    const parts = source.split('/');
    if (parts.length >= 4) {
      const [owner, repo, branch, ...filePath] = parts;
      return {
        type: 'github',
        url: `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath.join('/')}`
      };
    }
  }
  
  // Default: treat as GitHub Gist hash
  return {
    type: 'gist',
    url: `https://gist.githubusercontent.com/raw/${source}?cache=${Date.now()}`
  };
}

function isTrustedSource(url) {
  // Only allow githubusercontent.com / gist.githubusercontent.com
  return /^https:\/\/(gist\.githubusercontent\.com|raw\.githubusercontent\.com)\//.test(url);
}

async function fetchScript(source) {
  try {
    const parsedSource = parseModSource(source);
    let url;
    
    switch (parsedSource.type) {
      case 'base64':
        // Decode base64 content
        try {
          const decodedContent = atob(parsedSource.content);
          if (decodedContent.length > 1024 * 1024) {
            throw new Error('Script too large (max 1MB)');
          }
          scriptCache[source] = decodedContent;
          await browserAPI.storage.local.set({ [`script_${source}`]: decodedContent });
          return decodedContent;
        } catch (error) {
          throw new Error('Invalid base64 content');
        }
        
      case 'url':
      case 'github':
      case 'gist':
      default:
        url = parsedSource.url;
        // Security: Validate mod source
        if (!isTrustedSource(url)) {
          console.error('Refusing to load a mod from an untrusted source:', url);
          return null;
        }
        break;
    }

    if (!await hasGitHubHostAccess()) {
      const cached = await browserAPI.storage.local.get(`script_${source}`);
      if (cached[`script_${source}`]) {
        scriptCache[source] = cached[`script_${source}`];
        return cached[`script_${source}`];
      }
      throw new Error('GitHub host access not granted. Open the extension popup to allow remote mod downloads.');
    }

    console.log('Fetching script from:', url);
    
    const response = await fetch(url, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache'
      }
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
    
    const scriptContent = await response.text();
    
    if (scriptContent.length > 1024 * 1024) {
      throw new Error('Script too large (max 1MB)');
    }
    
    scriptCache[source] = scriptContent;
    await browserAPI.storage.local.set({ [`script_${source}`]: scriptContent });
    
    return scriptContent;
  } catch (error) {
    console.error('Error fetching script:', error);
    return null;
  }
}

async function getScript(hash, forceRefresh = false) {
  // If force refresh is true, bypass cache and get from network
  if (forceRefresh) {
    console.log(`Force refreshing script: ${hash}`);
    return await fetchScript(hash);
  }
  
  // Otherwise try memory cache first
  if (scriptCache[hash]) {
    return scriptCache[hash];
  }
  
  // Then try stored cache
  const storedScripts = await browserAPI.storage.local.get(`script_${hash}`);
  if (storedScripts[`script_${hash}`]) {
    scriptCache[hash] = storedScripts[`script_${hash}`];
    return scriptCache[hash];
  }
  
  // Finally fetch from network
  return await fetchScript(hash);
}

async function getActiveScripts() {
  const data = await browserAPI.storage.sync.get('activeScripts');
  return data.activeScripts || [];
}

async function setActiveScripts(activeScripts) {
  await browserAPI.storage.sync.set({ activeScripts });
}

// Rejects when the stored states cannot be read. Never return [] for a failure: callers would treat every mod as
// new and save the defaults over the user's choices.
async function getLocalMods() {
  // Check if manual mods exist
  const manualData = await browserAPI.storage.local.get('manualMods');
  const manualMods = manualData.manualMods || [];
  
  // First try to get from sync storage
  let syncData = {};
  try {
    syncData = await browserAPI.storage.sync.get('localMods');
  } catch (syncError) {
    console.warn('[Background] sync read of localMods failed, using local:', syncError?.message || syncError);
  }
  
  // local holds the full entries; synced on/off states win over it
  const localCopy = (await browserAPI.storage.local.get('localMods')).localMods || [];
  const stored = new Map(localCopy.map((mod) => [mod.name, mod]));
  for (const { name, enabled } of syncData.localMods || []) {
    stored.set(name, { ...(stored.get(name) || buildBundledModEntry(name, [])), enabled });
  }
  let mods = Array.from(stored.values()).filter((mod) => !isUserMod(mod));
  // Mirror to local only when it differs (avoid a write per read)
  if (JSON.stringify(localCopy) !== JSON.stringify(mods)) {
    await browserAPI.storage.local.set({ localMods: mods });
  }
  
  // Convert manual mods to the same format as file-based mods
  const convertedManualMods = manualMods.map(mod => ({
    name: `User Mods/${mod.name}.js`,
    displayName: mod.name,
    isLocal: true,
    enabled: mod.enabled !== false,
    type: 'manual',
    content: mod.content,
    description: mod.description,
    originalName: mod.name,
    gistHash: mod.gistHash,
    autoUpdate: !!mod.autoUpdate,
    lastAutoUpdate: mod.lastAutoUpdate,
    autoUpdateFailed: !!mod.autoUpdateFailed
  }));
  
  // Match stored bundled mods to mod-registry (files can be added, renamed or removed by an update).
  mods = await reconcileBundledMods(mods);

  // Combine file-based mods and manual mods without duplicates,
  // but PREFER the manual mod entry (so its enabled state wins)
  const byName = new Map(mods.map(m => [m.name, m]));
  for (const man of convertedManualMods) {
    byName.set(man.name, man);
  }
  const result = sortLocalModsList(Array.from(byName.values()));
  if (ensureWelcomeModAlwaysEnabled(result)) {
    await saveLocalMods(result);
  }
  return result;
}

console.log('Bestiary Arena Mod Loader - Background script initialized');
console.log('Background context:', isServiceWorkerContext() ? 'MV3 service worker' : 'persistent background page');
console.log('Using browserAPI:', typeof browserAPI);

// Service worker initialization for Chrome
if (typeof self !== 'undefined' && self.addEventListener) {
  self.addEventListener('install', (event) => {
    console.log('Service worker installing...');
    self.skipWaiting();
  });
  
  self.addEventListener('activate', (event) => {
    console.log('Service worker activating...');
    event.waitUntil(self.clients.claim());
  });
}

// Log granted permissions
if (browserAPI && browserAPI.permissions) {
  browserAPI.permissions.getAll().then(perms => {
    console.log('Current permissions:', perms);
  }).catch(error => {
    console.error('Error checking permissions:', error);
  });
}

// Log the extension base URL
try {
  const extensionUrl = browserAPI.runtime.getURL('');
  console.log('Extension base URL:', extensionUrl);
} catch (error) {
  console.error('Error getting extension URL:', error);
}

// Private runs repository (Mod Settings → Private runs repository, Firebase admins only). The
// page world cannot call the GitHub API with the admin's token itself, so it asks us. Only the
// contents endpoint of one owner/name repository is ever requested; the token arrives with each
// request and is never stored here.
const RUNS_REPO_PATTERN = /^[\w.-]+\/[\w.-]+$/;

async function fetchRunsRepoFile(repo, path, token) {
  if (!RUNS_REPO_PATTERN.test(String(repo || ''))) throw new Error('Repository must look like owner/name');
  const parts = String(path || '').split('/');
  if (parts.some(part => !part || part === '..')) throw new Error('Invalid path');
  if (!token) throw new Error('Missing token');
  const url = `https://api.github.com/repos/${repo}/contents/${parts.map(encodeURIComponent).join('/')}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github.raw+json',
      'X-GitHub-Api-Version': '2022-11-28'
    },
    credentials: 'omit',
    cache: 'no-cache' // revalidates by ETag, so an unchanged file costs a 304
  });
  if (res.status === 401 || res.status === 403) throw new Error('GitHub refused the token (wrong token or no access)');
  if (res.status === 404) throw new Error('Not found: check the repository name and the token access');
  if (!res.ok) throw new Error(`GitHub → ${res.status}`);
  return res.text();
}

// Extension update check: the repo's main manifest.json against the installed version. main can be a
// little ahead of the stores (review delay), so this only says a newer version exists.
const EXT_UPDATE_MANIFEST_URL = 'https://raw.githubusercontent.com/styrserver/BestiaryArena-SuperMod-Loader/main/manifest.json';
const EXT_UPDATE_CACHE_KEY = 'extUpdateCheck';
// Short, so a release is noticed soon; it only stops quick reloads and several tabs from each making a request.
const EXT_UPDATE_CACHE_MS = 30 * 60 * 1000;
const EXT_STORE_URL_CHROME = 'https://chromewebstore.google.com/detail/bestiaryarena-supermod-lo/hloidpjbdbbhhkihgeeddnofmpgbffjd';
const EXT_STORE_URL_FIREFOX = 'https://addons.mozilla.org/en-US/firefox/addon/bestiaryarena-supermod-loader/';

function isNewerVersion(latest, current) {
  const a = String(latest).split('.').map(Number);
  const b = String(current).split('.').map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff) return diff > 0;
  }
  return false;
}

async function checkExtensionUpdate() {
  const current = browserAPI.runtime.getManifest().version;
  const stored = (await browserAPI.storage.local.get(EXT_UPDATE_CACHE_KEY))[EXT_UPDATE_CACHE_KEY];
  let latest = stored?.latest;
  if (!latest || Date.now() - stored.at > EXT_UPDATE_CACHE_MS) {
    try {
      const res = await fetch(EXT_UPDATE_MANIFEST_URL, { credentials: 'omit', cache: 'no-cache' });
      if (!res.ok) throw new Error(`GitHub → ${res.status}`);
      latest = (await res.json()).version;
      await browserAPI.storage.local.set({ [EXT_UPDATE_CACHE_KEY]: { at: Date.now(), latest } });
    } catch (error) {
      console.warn('[Background] Extension update check failed:', error);
      if (!latest) return { current, latest: null, newer: false };
    }
  }
  return { current, latest, newer: isNewerVersion(latest, current) };
}

// openPopup() needs a recent user gesture on older Chrome and in Firefox; when it is refused the store page opens,
// unless the caller turned that off.
async function openExtensionPopup(storeFallback) {
  try {
    await browserAPI.action.openPopup();
    return 'popup';
  } catch (error) {
    console.info('[Background] openPopup refused:', error?.message || error);
    if (!storeFallback) return 'refused';
    const isFirefox = !!browserAPI.runtime.getManifest().browser_specific_settings?.gecko;
    await browserAPI.tabs.create({ url: isFirefox ? EXT_STORE_URL_FIREFOX : EXT_STORE_URL_CHROME });
    return 'store';
  }
}

const PRIVATE_GAME_URL = 'https://bestiaryarena.com/game#speedrun';

// The game in a private window: its own cookies, so the player's login in the normal window is untouched.
// The speedrun category travels in the link. `playerName`, under which the run is saved, goes through the extension's storage,
// which normal and private windows share: a name in the link could be edited to someone else's (read in content/injector.js).
// Resolves { result, url }; result is 'opened', 'notAllowed' (the player has to allow the extension there first) or
// 'unsupported' (phones: the player opens `url` in a private tab).
async function openPrivateGame(playerName, category) {
  await browserAPI.storage.local.set({ 'speedrun-player-name': String(playerName || '').slice(0, 60) });
  const url = `${PRIVATE_GAME_URL}=${encodeURIComponent(String(category || ''))}`;
  // Orion on iOS has no documented windows.create, and its answers about private tabs are not reliable
  if (BestiaryExtensionUrl.isIOS() || !browserAPI.extension?.isAllowedIncognitoAccess) return { result: 'unsupported', url };
  if (!await browserAPI.extension.isAllowedIncognitoAccess()) return { result: 'notAllowed', url };
  if (!browserAPI.windows?.create) return { result: 'unsupported', url };
  await browserAPI.windows.create({ url, incognito: true, state: 'maximized' });
  return { result: 'opened', url };
}

browserAPI.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'openPrivateGame') {
    openPrivateGame(message.playerName, message.category)
      .then(({ result, url }) => sendResponse({ success: true, result, url }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (message.action === 'checkExtensionUpdate') {
    checkExtensionUpdate()
      .then(result => sendResponse({ success: true, ...result }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (message.action === 'openExtensionPopup') {
    openExtensionPopup(message.storeFallback !== false)
      .then(opened => sendResponse({ success: true, opened }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (message.action === 'fetchRunsRepoFile') {
    fetchRunsRepoFile(message.repo, message.path, message.token)
      .then(text => sendResponse({ success: true, text }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  // Handle service worker wake-up for Chrome
  if (message.action === 'ping') {
    console.log('Background script pinged, responding...');
    sendResponse({ success: true, timestamp: Date.now() });
    return false;
  }

  if (message.action === 'getScript') {
    getScript(message.hash)
      .then(scriptContent => {
        sendResponse({ success: true, scriptContent });
      })
      .catch(error => {
        sendResponse({ success: false, error: error.message });
      });
    return true;
  }
  
  if (message.action === 'getActiveScripts') {
    getActiveScripts()
      .then(scripts => {
        sendResponse({ success: true, scripts });
      })
      .catch(error => {
        sendResponse({ success: false, error: error.message });
      });
    return true;
  }
  
  if (message.action === 'registerScript') {
    // Always force refresh when registering a script to get latest version
    getScript(message.hash, true)
      .then(scriptContent => {
        if (!scriptContent) {
          sendResponse({ 
            success: false, 
            error: 'Failed to fetch script content. Check the Gist hash and your internet connection.' 
          });
          return;
        }
        
        return getActiveScripts()
          .then(scripts => {
            const existingIndex = scripts.findIndex(s => s.hash === message.hash);
            if (existingIndex !== -1) {
              scripts[existingIndex] = { ...scripts[existingIndex], ...message.config };
            } else {
              scripts.push({
                hash: message.hash,
                name: message.name || `Script ${message.hash.substring(0, 8)}`,
                enabled: true,
                config: message.config || {}
              });
            }
            return setActiveScripts(scripts);
          })
          .then(() => {
            sendResponse({ success: true });
          });
      })
      .catch(error => {
        sendResponse({ success: false, error: error.message });
      });
    return true;
  }
  
  if (message.action === 'toggleScript') {
    getActiveScripts()
      .then(scripts => {
        const script = scripts.find(s => s.hash === message.hash);
        if (script) {
          script.enabled = message.enabled;
          return setActiveScripts(scripts);
        }
        throw new Error('Script not found');
      })
      .then(() => {
        sendResponse({ success: true });
      })
      .catch(error => {
        sendResponse({ success: false, error: error.message });
      });
    return true;
  }
  
  if (message.action === 'updateScriptConfig') {
    getActiveScripts()
      .then(scripts => {
        if (message.hash && message.hash.startsWith('local_')) {
          const localModName = message.hash.replace('local_', '');
          browserAPI.storage.local.get('localModsConfig', (data) => {
            const configs = data.localModsConfig || {};
            configs[localModName] = message.config;
            browserAPI.storage.local.set({ localModsConfig: configs });
            
            sendResponse({ success: true });
          });
          return true;
        }
        
        const script = scripts.find(s => s.hash === message.hash);
        if (script) {
          script.config = { ...script.config, ...message.config };
          return setActiveScripts(scripts);
        }
        throw new Error('Script not found');
      })
      .then(() => {
        sendResponse({ success: true });
      })
      .catch(error => {
        sendResponse({ success: false, error: error.message });
      });
    return true;
  }
  
  if (message.action === 'removeScript') {
    getActiveScripts()
      .then(scripts => {
        const newScripts = scripts.filter(s => s.hash !== message.hash);
        return setActiveScripts(newScripts);
      })
      .then(() => {
        sendResponse({ success: true });
      })
      .catch(error => {
        sendResponse({ success: false, error: error.message });
      });
    return true;
  }

  if (message.action === 'registerLocalMods') {
    console.log('Background: Registering local mods:', message.mods);
    
    // Get existing mods to preserve enabled states
    getLocalMods().then(async existingMods => {
      const newMods = message.mods || [];
      
      // Create a map of existing mod states
      const existingModStates = {};
      existingMods.forEach(mod => {
        existingModStates[mod.name] = mod.enabled;
      });
      
      const defaultEnabledMods = BestiaryModRegistry.DEFAULT_ENABLED_MODS;
      // Process incoming mods, preserving enabled states from existing mods
      const localMods = newMods.map(mod => ({
        name: mod.name,
        displayName: mod.displayName || mod.name,
        isLocal: true,
        // If mod existed before, use its previous enabled state, otherwise check if it should be enabled by default
        enabled: existingModStates.hasOwnProperty(mod.name) ? existingModStates[mod.name] : defaultEnabledMods.includes(mod.name),
        // Preserve type and content for manual mods
        type: mod.type,
        content: mod.content,
        originalName: mod.originalName
      }));
      ensureWelcomeModAlwaysEnabled(localMods);

      console.log('Background: Processed local mods with preserved states:', localMods);

      await saveLocalMods(localMods);
      sendResponse({ success: true, mods: localMods });
    }).catch((error) => {
      console.error('[Background] Could not register local mods, stored states left unchanged:', error);
      sendResponse({ success: false, error: error.message });
    });
    
    return true;
  }

  if (message.action === 'getManualMods') {
    console.log('Background: Getting manual mods');
    
    // Get manual mods from storage
    browserAPI.storage.local.get(['manualMods'], result => {
      const manualMods = result.manualMods || [];
      console.log('Background: Found manual mods:', manualMods.map(m => m.name));
      console.log('Background: Sending response with', manualMods.length, 'mods');
      sendResponse({ success: true, mods: manualMods });
    });
    
    return true; // Keep message channel open for async response
  }

  if (message.action === 'executeLocalMod') {
    sendMessageToResolvedTab(message, sender, {
      action: 'executeLocalMod',
      name: message.name
    });
    sendResponse({ success: true });
    return false;
  }

  if (message.action === 'getModContent') {
    const resourcePath = resolveModResourcePath(message.modName);
    const getURL = browserAPI.runtime.getURL.bind(browserAPI.runtime);
    const modUrl = BestiaryExtensionUrl?.getExtensionResourceUrl?.(getURL, resourcePath)
      || getURL(resourcePath);
    console.log(`Background: Fetching mod content from: ${modUrl}`);

    const deliverContent = (content) => {
      console.log(`Background: Successfully loaded mod content, length: ${content.length} bytes`);
      sendResponse({ success: true, content });
    };

    const deliverError = (error) => {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`Background: Error fetching mod content:`, errorMessage);
      appendBackgroundLoaderError({
        level: 'error',
        source: 'getModContent',
        message: `Failed to fetch ${message.modName}`,
        detail: `${errorMessage} (${modUrl})`
      });
      sendResponse({ success: false, error: errorMessage, url: modUrl });
    };

    try {
      if (BestiaryExtensionUrl?.fetchExtensionResourceText) {
        BestiaryExtensionUrl.fetchExtensionResourceText(getURL, resourcePath)
          .then(deliverContent)
          .catch(deliverError);
      } else {
        fetch(modUrl)
          .then((response) => {
            if (!response.ok) {
              throw new Error(`HTTP error! Status: ${response.status}`);
            }
            return response.text();
          })
          .then(deliverContent)
          .catch(deliverError);
      }
    } catch (error) {
      deliverError(error);
    }
    return true;
  }

  if (message.action === 'executeScript') {
    const tabId = resolveMessageTabId(message, sender);
    const deliverScript = async (targetTabId) => {
      if (targetTabId == null) {
        sendResponse({ success: false, error: 'No target tab found' });
        return;
      }
      try {
        const scriptContent = await getScript(message.hash);
        if (!scriptContent) {
          sendResponse({ success: false, error: 'Script content not found' });
          return;
        }

        const scripts = await getActiveScripts();
        const script = scripts.find(s => s.hash === message.hash);

        if (!script) {
          sendResponse({ success: false, error: 'Script not found in active scripts' });
          return;
        }

        browserAPI.tabs.sendMessage(targetTabId, {
          action: 'executeScript',
          hash: message.hash,
          scriptContent: scriptContent,
          config: script.config || {}
        });

        sendResponse({ success: true });
      } catch (error) {
        console.error('Error executing script:', error);
        sendResponse({ success: false, error: error.message });
      }
    };

    if (tabId != null) {
      deliverScript(tabId);
    } else {
      sendResponse({ success: false, error: 'No target tab found' });
    }
    return true;
  }

  if (message.action === 'getLocale') {
    getTranslations(message.locale)
      .then((translations) => sendResponse({ success: true, translations }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (message.action === 'getLocalModConfig') {
    // For mods that use context.config, read from game localStorage instead of extension storage
    // This ensures mods get the actual current settings, not stale defaults
    if (message.modName === 'Super Mods/Autoseller.js') {
      const requestAutosellerConfig = (targetTabId) => {
        if (targetTabId == null) {
          sendResponse({ success: true, config: {} });
          return;
        }
        browserAPI.tabs.sendMessage(targetTabId, {
          action: 'getGameLocalStorage',
          key: 'autoseller-settings'
        }, (response) => {
          if (response && response.success && response.value) {
            try {
              const settings = JSON.parse(response.value);
              sendResponse({ success: true, config: settings });
            } catch (e) {
              sendResponse({ success: true, config: {} });
            }
          } else {
            sendResponse({ success: true, config: {} });
          }
        });
      };

      const tabId = resolveMessageTabId(message, sender);
      requestAutosellerConfig(tabId);
      return true; // Keep the message channel open for async response
    } else if (message.modName === 'Official Mods/Turbo Mode.js') {
      browserAPI.storage.local.get('localModsConfig', (data) => {
        const configs = data.localModsConfig || {};
        const config = configs[message.modName] || {};
        const legacy = configs['DOM_Turbo_with_ticks.js'] || {};
        const merged = { ...legacy, ...config };
        if (legacy.speedupFactor !== undefined && config.speedupFactor === undefined) {
          configs[message.modName] = merged;
          browserAPI.storage.local.set({ localModsConfig: configs });
        }
        sendResponse({ success: true, config: merged });
      });
      return true;
    } else {
      // For other mods, use the existing extension storage system
      browserAPI.storage.local.get('localModsConfig', (data) => {
        const configs = data.localModsConfig || {};
        const config = configs[message.modName] || {};
        sendResponse({ success: true, config });
      });
      return true;
    }
  }

  if (message.action === 'gameLocalStorageResponse') {
    sendResponse({ success: true });
    return false;
  }

  if (message.action === 'toggleLocalMod') {
    // One at a time: each toggle rewrites the whole list
    modToggleQueue = modToggleQueue.then(async () => {
      if (isUserMod(message)) {
        const manualMods = (await browserAPI.storage.local.get('manualMods')).manualMods || [];
        const originalName = message.name.replace('User Mods/', '').replace('.js', '');
        const manualMod = manualMods.find(mod => mod.name === originalName);
        if (!manualMod) throw new Error('Manual mod not found');
        manualMod.enabled = message.enabled;
        await browserAPI.storage.local.set({ manualMods });
      } else {
        const mods = await getLocalMods();
        const mod = mods.find(m => m.name === message.name);
        if (!mod) throw new Error('Local mod not found');
        mod.enabled = message.enabled;
        if (!await saveLocalMods(mods)) throw new Error('Could not save the mod setting, try again');
      }
      console.log(`Toggled local mod ${message.name} to ${message.enabled}`);
      sendResponse({ success: true });
      sendMessageToResolvedTab(message, sender, {
        action: 'updateLocalModState',
        name: message.name,
        enabled: message.enabled
      });
    }).catch((error) => {
      sendResponse({ success: false, error: error.message });
    });
    return true;
  }

  if (message.action === 'runCommunityAutoUpdate') {
    runCommunityModAutoUpdate().then(sendResponse);
    return true;
  }

  if (message.action === 'getLocalMods') {
    getLocalMods()
      .then(mods => {
        sendResponse({ success: true, mods });
      })
      .catch(error => {
        sendResponse({ success: false, error: error.message });
      });
    return true;
  }

  if (message.action === 'setTabMuted') {
    const tabId = resolveMessageTabId(message, sender);
    if (tabId == null) {
      sendResponse({ success: false, error: 'No tab context for setTabMuted' });
      return false;
    }

    const muted = !!message.muted;
    const applyMute = () => {
      browserAPI.tabs.update(tabId, { muted }, () => {
        if (browserAPI.runtime.lastError) {
          sendResponse({ success: false, error: browserAPI.runtime.lastError.message });
          return;
        }
        sendResponse({ success: true, muted });
      });
    };

    if (!muted) {
      // Don't clear a mute the user set manually from the browser UI.
      browserAPI.tabs.get(tabId, (tab) => {
        if (browserAPI.runtime.lastError) {
          sendResponse({ success: false, error: browserAPI.runtime.lastError.message });
          return;
        }
        if (tab?.mutedInfo?.reason === 'user') {
          sendResponse({ success: true, skipped: true, muted: true });
          return;
        }
        applyMute();
      });
    } else {
      applyMute();
    }
    return true;
  }
  
  if (message.action === 'contentScriptReady') {
    console.log('Content script reported ready in tab:', sender.tab.id);

    // New content-script inject = new page load. Tab IDs survive reload, so clear the
    // once-per-load guard; otherwise iOS/Orion (and desktop) never re-deliver until the
    // browser process restarts and wipes the in-memory Set.
    clearTabModDelivery(sender.tab.id);
    cancelDeadTabRecovery(sender.tab.id, 'page is running again');

    getActiveScripts().then((scripts) => {
      const enabledScripts = scripts.filter((s) => s.enabled);
      deliverModLoaderToTab(sender.tab.id, enabledScripts);
    });

    sendResponse({ success: true });
    return false;
  }

  if (message.action === 'getVersion') {
    try {
      const manifest = browserAPI.runtime.getManifest();
      sendResponse({ success: true, version: manifest.version });
    } catch (error) {
      sendResponse({ success: false, error: error.message });
    }
    return false;
  }

  if (message.action === 'getLoaderErrors') {
    browserAPI.storage.local.get([LOADER_ERROR_STORAGE_KEY], (result) => {
      sendResponse({
        success: true,
        errors: Array.isArray(result[LOADER_ERROR_STORAGE_KEY]) ? result[LOADER_ERROR_STORAGE_KEY] : []
      });
    });
    return true;
  }

  if (message.action === 'clearLoaderErrors') {
    browserAPI.storage.local.set({ [LOADER_ERROR_STORAGE_KEY]: [] }, () => {
      sendResponse({ success: true });
    });
    return true;
  }
});

// Clean up registered tabs when they're closed
browserAPI.tabs.onRemoved.addListener((tabId) => {
  clearTabModDelivery(tabId);
  cancelDeadTabRecovery(tabId);
});

// ---------------------------------------------------------------------------
// Browser error-page recovery
//
// When a game tab finishes loading but no content script answers (checkAPI and the
// injection/messaging fallbacks all fail), the tab is almost always showing the
// browser's own network error page (Firefox about:neterror, Chrome chrome-error://)
// — the server or network was down at the moment the page (re)loaded. Content
// scripts never run there, so the in-page crash watcher, autoplay refresh and every
// mod reload are gone. This worker is the only code left: probe the server with
// backoff and reload the tab once it answers.
// ---------------------------------------------------------------------------
const AUTO_RELOAD_DISABLED_STORAGE_KEY = 'ba-disable-auto-reload'; // mirrored by injector.js
const TAB_RECOVERY_ALARM_PREFIX = 'ba-tab-recovery:';
// Chrome alarms fire no sooner than 30s; the tail entry repeats until recovery.
const TAB_RECOVERY_PROBE_DELAYS_MS = [30000, 60000, 120000, 300000];
const TAB_RECOVERY_MAX_RELOADS = 6;
const TAB_RECOVERY_PROBE_URL = 'https://bestiaryarena.com/';
const TAB_RECOVERY_PROBE_TIMEOUT_MS = 10000;
const tabRecoveryState = new Map(); // tabId -> { probes, reloads, timer, limitLogged }

// Recovery decisions are console.warn (level-gated, never stored). Only failures
// (cancelled, skipped, gave up) are mirrored into the Error Log; routine progress
// (checking, reloading, recovered) stays console-only so it doesn't read as an error.
function recordTabRecoveryDiagnostic(message, { failure = true } = {}) {
  console.warn(`[Background] ${message}`);
  if (failure) appendBackgroundLoaderError({ level: 'error', source: 'Tab recovery', message });
}

function getTabRecoveryState(tabId) {
  let state = tabRecoveryState.get(tabId);
  if (!state) {
    state = { probes: 0, reloads: 0, timer: null, limitLogged: false };
    tabRecoveryState.set(tabId, state);
  }
  return state;
}

function clearTabRecoveryTimer(tabId, state) {
  if (state?.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }
  try {
    browserAPI.alarms?.clear(`${TAB_RECOVERY_ALARM_PREFIX}${tabId}`);
  } catch {
    // ignore
  }
}

function cancelDeadTabRecovery(tabId, reason) {
  const state = tabRecoveryState.get(tabId);
  if (!state) return;
  clearTabRecoveryTimer(tabId, state);
  tabRecoveryState.delete(tabId);
  if (reason) recordTabRecoveryDiagnostic(`Tab ${tabId} recovered (${reason})`, { failure: false });
}

function isAutoReloadDisabledInStorage() {
  return new Promise((resolve) => {
    try {
      browserAPI.storage.local.get([AUTO_RELOAD_DISABLED_STORAGE_KEY], (result) => {
        resolve(result?.[AUTO_RELOAD_DISABLED_STORAGE_KEY] === true);
      });
    } catch {
      resolve(false);
    }
  });
}

function getTabSafe(tabId) {
  return new Promise((resolve) => {
    try {
      browserAPI.tabs.get(tabId, (tab) => {
        resolve(browserAPI.runtime.lastError ? null : tab);
      });
    } catch {
      resolve(null);
    }
  });
}

function tabHasContentScript(tabId) {
  return new Promise((resolve) => {
    try {
      browserAPI.tabs.sendMessage(tabId, { action: 'checkAPI' }, () => {
        resolve(!browserAPI.runtime.lastError);
      });
    } catch {
      resolve(false);
    }
  });
}

let lastProbeFailure = '';

async function isGameServerReachable() {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeout = controller ? setTimeout(() => controller.abort(), TAB_RECOVERY_PROBE_TIMEOUT_MS) : null;
  try {
    const response = await fetch(TAB_RECOVERY_PROBE_URL, {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller?.signal
    });
    // Any HTTP answer below 500 means the server is up enough to serve the game.
    if (response.status >= 500) lastProbeFailure = `HTTP ${response.status}`;
    return response.status < 500;
  } catch (error) {
    lastProbeFailure = `${error?.name || 'Error'}: ${error?.message || error}`;
    return false;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

/** Tab finished loading with no content script — start (or continue) probing. */
function scheduleDeadTabRecovery(tabId) {
  if (tabId == null) return;
  const state = getTabRecoveryState(tabId);
  if (state.timer) return; // already waiting
  if (state.reloads >= TAB_RECOVERY_MAX_RELOADS) {
    if (!state.limitLogged) {
      state.limitLogged = true;
      recordTabRecoveryDiagnostic(
        `Tab ${tabId} still on a browser error page after ${TAB_RECOVERY_MAX_RELOADS} reloads — giving up`
      );
    }
    return;
  }

  const delayMs = TAB_RECOVERY_PROBE_DELAYS_MS[Math.min(state.probes, TAB_RECOVERY_PROBE_DELAYS_MS.length - 1)];
  if (state.probes === 0) {
    recordTabRecoveryDiagnostic(
      `Tab ${tabId} loaded with no content script (likely a browser network error page) — checking server in ${Math.round(delayMs / 1000)}s`,
      { failure: false }
    );
  }
  state.probes += 1;

  if (browserAPI.alarms) {
    // MV3 service workers are killed when idle, taking setTimeout with them.
    state.timer = true;
    browserAPI.alarms.create(`${TAB_RECOVERY_ALARM_PREFIX}${tabId}`, { when: Date.now() + delayMs });
  } else {
    state.timer = setTimeout(() => runDeadTabRecoveryProbe(tabId), delayMs);
  }
}

async function runDeadTabRecoveryProbe(tabId) {
  // A restarted MV3 worker loses the in-memory state; the alarm alone means "keep going".
  const state = getTabRecoveryState(tabId);
  state.timer = null;

  const tab = await getTabSafe(tabId);
  if (!tab || !tab.url || !isBestiaryAllowedForModInjectionUrl(tab.url)) {
    // Say why: a silent cancel here looks identical to "recovery never ran".
    recordTabRecoveryDiagnostic(
      `Tab ${tabId} recovery cancelled — ${tab ? `tab URL no longer a game URL (${String(tab.url).slice(0, 120)})` : 'tab is gone'}`
    );
    cancelDeadTabRecovery(tabId);
    return;
  }
  if (await tabHasContentScript(tabId)) {
    cancelDeadTabRecovery(tabId, 'page is running again');
    return;
  }
  if (await isAutoReloadDisabledInStorage()) {
    recordTabRecoveryDiagnostic(`Tab ${tabId} on a browser error page — reload skipped (auto-reload disabled in Mod Settings)`);
    cancelDeadTabRecovery(tabId);
    return;
  }
  if (!(await isGameServerReachable())) {
    // Expected while offline: console only, so a long outage doesn't flood the Error Log.
    console.warn(`[Background] Tab ${tabId} recovery probe #${state.probes} failed: ${lastProbeFailure}`);
    scheduleDeadTabRecovery(tabId);
    return;
  }

  state.reloads += 1;
  state.probes = 0;
  recordTabRecoveryDiagnostic(
    `Game server reachable again — reloading tab ${tabId} (reload ${state.reloads}/${TAB_RECOVERY_MAX_RELOADS})`,
    { failure: false }
  );
  try {
    browserAPI.tabs.reload(tabId);
  } catch (error) {
    console.warn('[Background] Tab recovery reload failed:', error);
  }
}

// Community mods installed from a gist can opt in (`autoUpdate`) to pick up new gist
// revisions. Runs from an alarm, so it works without the popup being open; the new
// script is used on the next game page load.
const COMMUNITY_AUTOUPDATE_ALARM = 'community-mod-autoupdate';
const COMMUNITY_AUTOUPDATE_PERIOD_MIN = 360;

// Resolves `{ success, reason? }` so the popup can tell the user why nothing updated.
// reason: 'permission' (GitHub host access missing) | 'rateLimit' (GitHub API limit hit).
async function runCommunityModAutoUpdate() {
  let reason;
  try {
    const { manualMods = [] } = await browserAPI.storage.local.get('manualMods');
    const targets = manualMods.filter((m) => m.autoUpdate && m.gistHash);
    if (!targets.length) return { success: true };
    if (browserAPI.permissions?.contains) {
      const granted = await browserAPI.permissions.contains({ origins: ['*://gist.githubusercontent.com/*'] });
      if (!granted) {
        const failed = new Set(targets.map((m) => m.gistHash));
        const fresh = (await browserAPI.storage.local.get('manualMods')).manualMods || [];
        for (const mod of fresh) {
          if (mod.autoUpdate && failed.has(mod.gistHash)) mod.autoUpdateFailed = true;
        }
        await browserAPI.storage.local.set({ manualMods: fresh });
        return { success: false, reason: 'permission' };
      }
    }

    const updates = new Map();
    for (const mod of targets) {
      try {
        const headers = mod.etag ? { 'If-None-Match': mod.etag } : {};
        // no-cache: api.github.com answers with max-age=60, which could hide a fresh revision.
        const res = await fetch(`https://api.github.com/gists/${mod.gistHash}`, { headers, cache: 'no-cache' });
        if (res.status === 304) {
          updates.set(mod.gistHash, { autoUpdateFailed: false });
          continue;
        }
        if (!res.ok) {
          if (res.status === 429 || (res.status === 403 && res.headers.get('X-RateLimit-Remaining') === '0')) {
            reason = 'rateLimit';
          }
          updates.set(mod.gistHash, { autoUpdateFailed: true });
          continue;
        }
        const gist = await res.json();
        const revision = gist.history?.[0]?.version;
        const etag = res.headers.get('ETag');
        if (!revision || revision === mod.revision) {
          updates.set(mod.gistHash, { autoUpdateFailed: false, ...(etag && { etag }) });
          continue;
        }
        // The unpinned /raw/<hash> URL is CDN-cached for minutes and can return the old code
        // while we record the new revision. The API's raw_url is pinned to the revision.
        const rawUrl = Object.values(gist.files || {})[0]?.raw_url || `https://gist.githubusercontent.com/raw/${mod.gistHash}`;
        const raw = await fetch(rawUrl, { cache: 'no-store' });
        const content = raw.ok ? await raw.text() : '';
        if (!content) {
          updates.set(mod.gistHash, { autoUpdateFailed: true });
          continue;
        }
        const description = (gist.description || '').trim();
        updates.set(mod.gistHash, {
          content, revision, etag,
          autoUpdateFailed: false,
          lastAutoUpdate: Date.now(),
          ...(description && { description })
        });
      } catch (error) {
        console.warn('[Background] Community mod auto-update check failed:', mod.name, error);
        updates.set(mod.gistHash, { autoUpdateFailed: true });
      }
    }
    if (!updates.size) return { success: true };

    // Re-read right before writing so concurrent popup edits are not clobbered.
    const fresh = (await browserAPI.storage.local.get('manualMods')).manualMods || [];
    let changed = false;
    for (const mod of fresh) {
      const update = mod.autoUpdate && mod.gistHash && updates.get(mod.gistHash);
      if (update) {
        Object.assign(mod, update);
        changed = true;
      }
    }
    if (changed) await browserAPI.storage.local.set({ manualMods: fresh });
    return reason ? { success: false, reason } : { success: true };
  } catch (error) {
    console.warn('[Background] Community mod auto-update failed:', error);
    return { success: false };
  }
}

async function ensureCommunityAutoUpdateAlarm() {
  try {
    if (!browserAPI.alarms) return;
    const existing = await browserAPI.alarms.get(COMMUNITY_AUTOUPDATE_ALARM);
    if (!existing) {
      browserAPI.alarms.create(COMMUNITY_AUTOUPDATE_ALARM, {
        delayInMinutes: 1,
        periodInMinutes: COMMUNITY_AUTOUPDATE_PERIOD_MIN
      });
    }
  } catch (error) {
    console.warn('[Background] Could not schedule community mod auto-update:', error);
  }
}
ensureCommunityAutoUpdateAlarm();

if (browserAPI.alarms?.onAlarm) {
  browserAPI.alarms.onAlarm.addListener((alarm) => {
    if (alarm?.name === COMMUNITY_AUTOUPDATE_ALARM) {
      runCommunityModAutoUpdate();
      return;
    }
    if (!alarm?.name?.startsWith(TAB_RECOVERY_ALARM_PREFIX)) return;
    const tabId = Number(alarm.name.slice(TAB_RECOVERY_ALARM_PREFIX.length));
    if (Number.isInteger(tabId)) runDeadTabRecoveryProbe(tabId);
  });
}

// Mirrors content_scripts matches in the manifest — only inject on allowlisted game URLs
// (e.g. /game and /pt/game). Without this, tabs.onUpdated would inject injector.js on any
// bestiaryarena.com page when checkAPI fails.
const BESTIARY_MOD_INJECTION_MATCH_PATTERNS = (() => {
  try {
    const patterns = new Set();
    for (const entry of browserAPI.runtime.getManifest().content_scripts || []) {
      for (const pattern of entry.matches || []) {
        patterns.add(pattern);
      }
    }
    return [...patterns];
  } catch {
    return [];
  }
})();

const BESTIARY_MOD_INJECTION_EXCLUDE_PATTERNS = (() => {
  try {
    const patterns = new Set();
    for (const entry of browserAPI.runtime.getManifest().content_scripts || []) {
      for (const pattern of entry.exclude_matches || []) {
        patterns.add(pattern);
      }
    }
    return [...patterns];
  } catch {
    return [];
  }
})();

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function urlMatchesChromeMatchPattern(url, pattern) {
  const match = pattern.match(/^(\*|https?|file|ftp):\/\/([^/]+)(\/.*)$/);
  if (!match) return false;

  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    return false;
  }

  const [, schemePattern, hostPattern, pathPattern] = match;
  const scheme = parsedUrl.protocol.replace(':', '');

  if (schemePattern !== '*') {
    if (schemePattern !== scheme) return false;
  } else if (!['http', 'https', 'file', 'ftp'].includes(scheme)) {
    return false;
  }

  let hostRegex;
  if (hostPattern === '*') {
    hostRegex = /^.*$/;
  } else if (hostPattern.startsWith('*.')) {
    const suffix = escapeRegExp(hostPattern.slice(2));
    hostRegex = new RegExp(`^(.+\\.)?${suffix}$`);
  } else {
    hostRegex = new RegExp(`^${escapeRegExp(hostPattern)}$`);
  }
  if (!hostRegex.test(parsedUrl.hostname)) return false;

  const pathRegex = new RegExp(`^${pathPattern.split('*').map(escapeRegExp).join('.*')}$`);
  return pathRegex.test(parsedUrl.pathname);
}

function isBestiaryAllowedForModInjectionUrl(url) {
  try {
    const hostname = new URL(url).hostname;
    if (!hostname.endsWith('bestiaryarena.com')) return false;
    if (BESTIARY_MOD_INJECTION_EXCLUDE_PATTERNS.some((pattern) => urlMatchesChromeMatchPattern(url, pattern))) {
      return false;
    }
    if (BESTIARY_MOD_INJECTION_MATCH_PATTERNS.length > 0) {
      return BESTIARY_MOD_INJECTION_MATCH_PATTERNS.some(
        (pattern) => urlMatchesChromeMatchPattern(url, pattern)
      );
    }
    const path = new URL(url).pathname.replace(/\/+$/, '') || '/';
    return path === '/game' || path === '/pt/game';
  } catch {
    return false;
  }
}

browserAPI.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  // Same-tab reload keeps the tabId. Clear delivery state as soon as a game (or
  // non-game) navigation starts so contentScriptReady / complete can deliver again.
  if (changeInfo.status === 'loading' && tab.url && tab.url.match(/bestiaryarena\.com/)) {
    clearTabModDelivery(tabId);
    if (!isBestiaryAllowedForModInjectionUrl(tab.url)) {
      return;
    }
  }

  if (changeInfo.status === 'complete' && tab.url && tab.url.match(/bestiaryarena\.com/)) {
    if (!isBestiaryAllowedForModInjectionUrl(tab.url)) {
      return;
    }
    console.log(`Tab ${tabId} updated with URL ${tab.url}`);
    
    // First refresh all scripts to get latest versions
    refreshAllScripts().then(enabledScripts => {
      console.log(`Refreshed ${enabledScripts.length} active scripts`);
      
      // Delay slightly to ensure the page has fully loaded
      setTimeout(() => {
        browserAPI.tabs.sendMessage(tabId, { action: 'checkAPI' }, response => {
          if (browserAPI.runtime.lastError) {
            console.log('Content script not functioning, injecting manually:', browserAPI.runtime.lastError);
            
            const deliverSoon = () => setTimeout(() => {
              console.log(`Sending ${enabledScripts.length} active scripts to tab ${tabId}`);
              deliverModLoaderToTab(tabId, enabledScripts);
            }, 1000);

            // Ask the content script to start the loader; on failure the tab is probably on an error page.
            const initializeViaMessaging = (onInitialized) => {
              browserAPI.tabs.sendMessage(tabId, { action: 'initializeModLoader' }, () => {
                if (!browserAPI.runtime.lastError) {
                  console.log("Successfully initialized mod loader via messaging");
                  if (onInitialized) onInitialized();
                } else {
                  // Expected while the tab is on an error page or mid-reload; dead-tab recovery handles it.
                  console.warn("Failed to initialize via messaging:", browserAPI.runtime.lastError);
                  scheduleDeadTabRecovery(tabId);
                }
              });
            };

            if (browserAPI.scripting) {
              browserAPI.scripting.executeScript({
                target: { tabId },
                files: ['content/injector.js']
              }).then(() => {
                console.log('Injector script injected via scripting API');
                deliverSoon();
              }).catch(error => {
                console.error("Error injecting injector script:", error);
                console.error("Details:", error.message);
                console.error("Current tab URL:", tab.url);
                console.error("Make sure your extension has permission for this domain in the manifest.json");
                initializeViaMessaging();
              });
            } else {
              // Firefox MV2: the scripting API is not available, rely on content scripts.
              console.log('scripting API not available, relying on content scripts');
              initializeViaMessaging(deliverSoon);
            }
          } else {
            console.log('Content script already functioning; waiting for contentScriptReady to deliver mods');
            cancelDeadTabRecovery(tabId, 'page is running again');
          }
        });
      }, 500);
    });
  }
});

// Helper to get asset URL in extension context
function getAssetUrl(path) {
  if (browserAPI && browserAPI.runtime && typeof browserAPI.runtime.getURL === 'function') {
    return BestiaryExtensionUrl.getExtensionResourceUrl(
      browserAPI.runtime.getURL.bind(browserAPI.runtime),
      path
    );
  }
  return path;
}

/** The texts of one language; only these two files exist, whatever the page asks for. */
async function getTranslations(locale) {
  const file = locale === 'pt-BR' ? 'pt-BR' : 'en-US';
  const response = await fetch(getAssetUrl(`assets/locales/${file}.json`));
  return response.json();
}

// Force refresh all active scripts from their source
async function refreshAllScripts() {
  console.log('Refreshing all active scripts');
  const scripts = await getActiveScripts();
  
  for (const script of scripts) {
    console.log(`Refreshing script: ${script.hash}`);
    await getScript(script.hash, true);
  }
  
  return scripts.filter(s => s.enabled);
}
 