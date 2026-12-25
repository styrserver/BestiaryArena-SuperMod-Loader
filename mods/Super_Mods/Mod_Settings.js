// =======================
// 1. Configuration
// =======================
'use strict';


// Default configuration
const defaultConfig = {
  enabled: true,
  showStaminaTimer: false,
  showSettingsButton: true,
  enableMaxCreatures: false,
  enableSealed: false,
  maxCreaturesColor: 'prismatic',
  sealedCreaturesColor: 'prismatic',
  enableMaxShinies: false,
  maxShiniesColor: 'prismatic',
  showAdvancedStatsOnHover: false,
  showAbilityOnHover: false,
  useOldOutfits: false,
  showSetupLabels: false,
  showPerfOverlay: false,
  perfOverlayMinimized: false,
  perfOverlayPos: null, // { x, y } px from top-left after a drag; null = top-left default
  perfOverlaySize: null, // { w, h } px after a resize; null = default widths. h only applies while maximized
  enableSetupShortcutsAndHover: true,
  hotkeySetupSource: 'betterSetups', // 'betterSetups' | 'setupManager'
  enableShinyEnemies: false,
  enableEasterEggs: true,
  enableAutoplayRefresh: false,
  alwaysNavigateMaxFloor: false,
  autoplayRefreshMinutes: 30,
  disableAutoReload: false,
  enableLagRefresh: false,
  lagRefreshMinutes: 2,
  disableQuestHelpers: false,
  muteAllGameSounds: false,
  removeWebsiteFooter: false,
  hideStopAfterDefeat: false,
  hidePowerSavingMode: false,
  persistPowerSavingMode: false,
  powerSavingModeEnabled: false,
  compactNavBar: false,
  customBackgroundImageUrl: '', // a preset URL, or CUSTOM_BACKGROUND_UPLOAD_MARKER when an uploaded image is selected (the image itself lives in IndexedDB, not here)
  customBackgroundFit: 'repeat', // 'repeat' | 'cover' | 'contain' | 'stretch' — effective fit of whichever background is currently active
  customBackgroundFitByKey: {}, // preset key (or 'custom') -> remembered fit, so switching backgrounds doesn't reset each one's fit to default
  showLastVisitedMapButton: false,
  alwaysOpenHuntAnalyzer: false,
  enablePlayercount: true,
  includeRunDataByDefault: true,
  includeHuntDataByDefault: true,
  persistentInventory: false,
  inventoryWidgetPinned: null,
  inventoryWidgetLeft: null,
  inventoryWidgetTop: null,
  inventoryHorizontalLayout: false,
  inventoryWidgetLocked: false,
  inventoryItemsPerColumn: 4, // 4 | 2 | 1 — vertical columns / horizontal strip height
  inventoryBorderStyle: 'Original',
  modButtonDisplay: 'text', // 'text' or 'icon'
  modButtonBarLayout: 'horizontal', // 'horizontal', 'vertical', or 'hidden'
  modButtonBarCorner: 'bottom-right', // 'bottom-right', 'bottom-left', 'top-right', 'top-left'
  modButtonBarScale: 1, // 0.5-1.5, right-click menu of the bar's toggle (content/client.js)
  vipListInterface: 'modal', // 'modal' or 'panel'
  enableVipListChat: false, // Enable messaging/chat feature in VIP List (controls both VIP List chat and Global Chat)
  vipListMessageFilter: 'all', // 'all' or 'friends' - who can send messages
  autoHideNonShinyNonAwakenedMonsters: false,
  enableFirebaseRunsUpload: false, // Enable uploading best runs to Firebase
  firebaseRunsPassword: '', // Encryption password for Firebase runs (stored encrypted)
  runsSiteEnabled: false, // Admin-only: show suggested runs from the private runs repository in Highscore Improvements
  runsSiteRepo: '', // owner/name of that repository, typed by the admin (nothing is pre-filled)
  runsSiteToken: '', // the admin's own GitHub token, never shipped
  autoUploadRuns: false, // Automatically upload when new best run is recorded
  firebaseUploadRegions: {}, // regionId -> false when disabled; missing keys = enabled (all ON by default)
  lastFirebaseUploadedMapHashes: {}, // "s<season>:<mapKey>" -> payload hash for delta Firebase uploads (v2)
  firebaseRunsLegacyMigratedFor: '', // "<player name>#<migration version>" whose pre-per-season Firebase record was already checked/copied
  hotkeyOpenInventory: 'i', // KeyboardEvent.key id: letter/digit, or e.g. f1, insert, home, pageup
  hotkeyOpenQuestLog: 'q',
  hotkeyOpenStore: 's',
  hotkeyOpenTrophyRoom: 't',
  hotkeyOpenDaycare: 'd',
  hotkeyOpenBestiary: 'b',
  hotkeyOpenCodex: '1', // every letter already has a default, so Codex uses a digit
  hotkeyOpenDrMephistopheles: 'e',
  hotkeyOpenForge: 'f',
  hotkeyOpenHygenie: 'h',
  hotkeyOpenMountainFortress: 'm',
  hotkeyOpenArsenal: 'a',
  hotkeyOpenMonstrousCauldron: 'o',
  hotkeyOpenCyclopedia: 'c',
  hotkeyOpenMonsterSqueezer: 'x',
  hotkeyOpenRunes: 'n',
  hotkeyOpenDragonPlant: 'l',
  hotkeyOpenPawAndFurSociety: 'w',
  hotkeyReturnToMap: 'g',
  hotkeyFloorUp: 'pageup',
  hotkeyFloorDown: 'pagedown',
  hotkeyCycleBestiaryEquipmentTab: 'tab',
  hotkeyResetCurrentMapDefault: 'r',
  hotkeyCycleBattleStyle: 'v',
  hotkeyPreviousMap: 'j',
  hotkeyNextMap: 'k',
  hotkeyStartOrSkip: 'z',
  hotkeyToggleTurboMode: 'y',
  hotkeyOpenBetterTeleporter: 'p',
  hotkeyAutoSetup: 'u',
  hotkeySetupSlot1: 'f1',
  hotkeySetupSlot2: 'f2',
  hotkeySetupSlot3: 'f3',
  hotkeySetupSlot4: 'f4',
  hotkeySetupSlot5: 'f6',
  hotkeySetupSlot6: 'f7',
  hotkeySetupSlot7: 'f8',
  hotkeySetupSlot8: 'f9',
  enableHotkeys: false
};

// Storage key for this mod
const STORAGE_KEY = 'better-ui-config';

// Passwords must never reach the console (it is copied into bug reports).
function redactedConfigForLog(cfg) {
  return {
    ...cfg,
    firebaseRunsPassword: cfg.firebaseRunsPassword ? '***' : '',
    runsSiteToken: cfg.runsSiteToken ? '***' : ''
  };
}

// Load config from localStorage
let config;
// Raw saved JSON (before defaults are merged) so legacy-key migrations can tell "never saved" from "default".
let rawSavedConfig = {};
try {
  const savedConfig = localStorage.getItem(STORAGE_KEY);
  if (savedConfig) {
    rawSavedConfig = JSON.parse(savedConfig) || {};
    config = Object.assign({}, defaultConfig, rawSavedConfig);
  } else {
    config = Object.assign({}, defaultConfig);
    console.log('[Mod Settings] No saved config, using defaults:', config);
  }
} catch (error) {
  console.error('[Mod Settings] Error loading config from localStorage:', error);
  config = Object.assign({}, defaultConfig);
}
// The first runs-site build stored a site URL and login; drop them so they do not linger.
for (const key of ['runsSiteUrl', 'runsSiteUsername', 'runsSitePassword']) delete config[key];
window.betterUIConfig = config;
delete config.enableFavorites;
delete config.favoriteSymbol;
delete config.enableAntiIdleSounds;
// Legacy migrations. Defaults are already merged in, so these must look at the raw saved JSON.
if (rawSavedConfig.hotkeyOpenCyclopedia === undefined && config.hotkeyOpenMonstrousCauldron === 'c') {
  config.hotkeyOpenMonstrousCauldron = 'o';
}
if (rawSavedConfig.hotkeyOpenBetterTeleporter === undefined && rawSavedConfig.hotkeyOpenRoomHopper !== undefined) {
  config.hotkeyOpenBetterTeleporter = rawSavedConfig.hotkeyOpenRoomHopper;
}
delete config.hotkeyOpenRunesPlantPawDefaultsApplied;
delete config.hotkeyOpenRoomHopper;
for (const hotkeyConfigKey of Object.keys(defaultConfig)) {
  if (hotkeyConfigKey.startsWith('hotkey') && hotkeyConfigKey !== 'hotkeySetupSource') {
    config[hotkeyConfigKey] = sanitizeStoredHotkey(config[hotkeyConfigKey], '');
  }
}
if (config.enableHotkeys === undefined) config.enableHotkeys = false;
if (config.enableSetupShortcutsAndHover === undefined) config.enableSetupShortcutsAndHover = true;
if (config.hotkeySetupSource !== 'setupManager') config.hotkeySetupSource = 'betterSetups';
if (config.persistentInventory === undefined) {
  config.persistentInventory = config.defaultInventorySticky === true;
}
if (config.inventoryWidgetPinned === undefined) {
  // Old Sticky Inventory always forced pin; otherwise leave unset until the user pins.
  config.inventoryWidgetPinned = config.defaultInventorySticky === true ? true : null;
}
// Repair: a prior bug saved pinned=false whenever inventory was open unpinned, wiping sticky intent.
if (
  config.persistentInventory &&
  config.inventoryWidgetPinned === false &&
  config.defaultInventorySticky === true
) {
  config.inventoryWidgetPinned = true;
}
// Persistent Inventory implies restore-on-init; null pinned was never written on drag-save.
if (config.persistentInventory && config.inventoryWidgetPinned == null) {
  config.inventoryWidgetPinned = true;
}
if (!Number.isFinite(config.inventoryWidgetLeft)) config.inventoryWidgetLeft = null;
if (!Number.isFinite(config.inventoryWidgetTop)) config.inventoryWidgetTop = null;
if (config.inventoryHorizontalLayout !== true) config.inventoryHorizontalLayout = false;
if (config.inventoryWidgetLocked !== true) config.inventoryWidgetLocked = false;
{
  const cols = Number(config.inventoryItemsPerColumn);
  config.inventoryItemsPerColumn = cols === 1 || cols === 2 || cols === 4 ? cols : 4;
}
if (config.persistentInventory && config.inventoryWidgetPinned === true) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch (_) {
    // Best effort; in-memory values still drive this session.
  }
}
// Legacy translate storage is wiped (do not convert — values were often corrupted).
delete config.inventoryWidgetTranslateX;
delete config.inventoryWidgetTranslateY;
if (config.alwaysNavigateMaxFloor === undefined) config.alwaysNavigateMaxFloor = false;
if (config.autoHideNonShinyNonAwakenedMonsters === undefined) config.autoHideNonShinyNonAwakenedMonsters = false;
if (config.disableQuestHelpers === undefined) config.disableQuestHelpers = false;
ensureFirebaseUploadRegionsConfig();

// Last visited map feature globals
const LAST_MAP_STORAGE_KEY = 'mod-settings-map-history';
let mapHistory = []; // Array of {roomId, roomName} objects, most recent first
let lastMapButton = null;
let mapChangeUnsubscribe = null;
let isNavigatingViaButton = false;
let mapFloorSyncLastRoomId = null;
let mapFloorSyncTimeoutId = null;
const REPLAY_MAX_FLOOR_GUARD_MS = 5000;
let replayMaxFloorGuardUntil = 0;
let replayFloorGuardHookInstalled = false;
let autoHideMonstersInProgress = false;
const initState = {
  inProgress: false,
  initialized: false
};

// =======================
// 2. Helper Functions
// =======================

const ANALYSIS_BLOCKING_MODS = ['Board Analyzer', 'Manual Runner'];
const ANALYSIS_PAUSE_INVENTORY_ATTR = 'data-ba-analysis-inventory-hidden';

let isPausedForAnalysis = false;
let analysisCoordinationUnsubscribe = null;
let analysisCoordinationSetupTimer = null;

// Check if Board Analyzer / Manual Runner / Autoscroller should skip cosmetic DOM work
function isBlockedByAnalysisMods() {
  return window.ModCoordination?.isModActive('Board Analyzer') ||
         window.ModCoordination?.isModActive('Manual Runner') ||
         window.ModCoordination?.isModActive('Autoscroller');
}

// location.reload() is async, so a second trigger can arrive before the page unloads. A time window rather
// than a one-way flag: a reload the browser cancels must not block every later one.
const RELOAD_REPEAT_GUARD_MS = 10000;
let lastReloadAt = 0;

// Every automatic refresh goes through here so "disable auto-reload" always wins.
function reloadBrowser(reason) {
  if (config.disableAutoReload) {
    console.log(`[Mod Settings] Auto-reload disabled - skipping refresh (${reason})`);
    return;
  }
  if (Date.now() - lastReloadAt < RELOAD_REPEAT_GUARD_MS) return;
  lastReloadAt = Date.now();
  console.log(`[Mod Settings] Refreshing browser: ${reason}`);
  recordAutoRefresh(reason);
  location.reload();
}

// Survives the reload (localStorage) so the debugger report can show why and when each automatic refresh happened.
const AUTO_REFRESH_LOG_KEY = 'ba-auto-refresh-log';
const AUTO_REFRESH_LOG_MAX = 20;

function readAutoRefreshLog() {
  try {
    const list = JSON.parse(localStorage.getItem(AUTO_REFRESH_LOG_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch (_) {
    return [];
  }
}

// Busiest mods by timer time since page load (not the debugger's baseline), so it works with the overlay off.
function topModTimersSinceLoad() {
  const byMod = window.BestiaryModTimings?.byMod || {};
  const upMs = Math.max(1, performance.now());
  return Object.entries(byMod)
    .filter(([, rec]) => rec.calls > 0)
    .sort(([, a], [, b]) => b.ms - a.ms)
    .slice(0, 3)
    .map(([name, rec]) => ({ name, pct: Number((rec.ms / upMs * 100).toFixed(2)), maxMs: Math.round(rec.max) }));
}

// A mod that piles up timers, observers or subscribers runs more callbacks the longer the page lives, so its
// rate in an early window is compared with its rate just before the refresh. Averages since load hide that.
const MOD_RATE_SAMPLE_MS = 5 * 60 * 1000;
let modRateSampleTimer = null;
let modRateEarly = [];  // samples at 5 and 10 minutes
let modRateRecent = []; // the last two samples

function sampleModTimings() {
  const byMod = {};
  Object.entries(window.BestiaryModTimings?.byMod || {}).forEach(([name, rec]) => { byMod[name] = rec.calls; });
  return { t: performance.now(), byMod };
}

function startModRateSampling() {
  if (modRateSampleTimer) return;
  modRateSampleTimer = setInterval(() => {
    const sample = sampleModTimings();
    if (modRateEarly.length < 2) modRateEarly.push(sample);
    modRateRecent = [...modRateRecent, sample].slice(-2);
  }, MOD_RATE_SAMPLE_MS);
}

function stopModRateSampling() {
  clearInterval(modRateSampleTimer);
  modRateSampleTimer = null;
  modRateEarly = [];
  modRateRecent = [];
}

// The mods whose callbacks per minute grew most, 5-10 minutes after load against the last 5-10 minutes.
function modRateGrowth() {
  // Under 15 minutes the two windows would overlap.
  if (modRateEarly.length < 2 || modRateRecent.length < 2 || modRateRecent[0].t < modRateEarly[1].t) return [];
  const [from, to] = modRateEarly;
  const recent = modRateRecent[0];
  const now = sampleModTimings();
  const perMin = (a, b, name) => Math.round(((b.byMod[name] || 0) - (a.byMod[name] || 0)) / ((b.t - a.t) / 60000));
  return Object.keys(now.byMod)
    .map((name) => ({ name, early: perMin(from, to, name), late: perMin(recent, now, name) }))
    .filter((m) => m.late > m.early)
    .sort((a, b) => (b.late - b.early) - (a.late - a.early))
    .slice(0, 3);
}

function recordAutoRefresh(reason) {
  try {
    const lag = perfLagStats(); // null while the debugger is off: only it samples lag
    const entry = {
      ts: Date.now(),
      version: window.BESTIARY_EXTENSION_VERSION,
      reason: String(reason),
      fps: typeof perfOverlay?.fps === 'number' ? Math.round(perfOverlay.fps) : null,
      dom: document.getElementsByTagName('*').length,
      heapMB: performance?.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
      uptimeMin: Math.round(performance.now() / 60000),
      lag: lag && { p95: Math.round(lag.p95), worst: Math.round(lag.worst), bad: lag.bad, n: lag.n },
      timers: topModTimersSinceLoad(),
      growth: modRateGrowth(),
      domChanges: perfDomChangeStats() // null while the debugger is off
    };
    const list = readAutoRefreshLog();
    list.push(entry);
    localStorage.setItem(AUTO_REFRESH_LOG_KEY, JSON.stringify(list.slice(-AUTO_REFRESH_LOG_MAX)));
  } catch (_) { /* storage unavailable: the refresh still happens */ }
}

function formatAutoRefreshLog() {
  const list = readAutoRefreshLog();
  if (!list.length) return '';
  // Entries saved by older versions have no version, lag or timers.
  const rows = list.map((e) => {
    const detail = [];
    if (e.lag) detail.push(`lag p95 ${e.lag.p95}ms, worst ${e.lag.worst}ms, ${e.lag.bad}/${e.lag.n} over ${PERF_LAG_BAD_MS}ms`);
    if (e.timers?.length) {
      detail.push(`timers since load: ${e.timers.map((m) => `${m.name} ${m.pct}% (max ${m.maxMs}ms)`).join(', ')}`);
    }
    if (e.growth?.length) {
      detail.push(`callbacks/min early -> before refresh: ${e.growth.map((m) => `${m.name} ${m.early} -> ${m.late}`).join(', ')}`);
    }
    // A block per saved refresh would drown the report: only the newest shows its DOM change places.
    if (e.domChanges && e === list[list.length - 1]) detail.push(perfFormatDomChanges(e.domChanges).join('\n      '));
    return `  ${new Date(e.ts).toISOString()}  v${e.version || '?'}  ${e.reason}  | fps ${e.fps ?? '?'}, DOM ${e.dom}` +
      `${e.heapMB != null ? `, heap ${e.heapMB}MB` : ''}, page up ${e.uptimeMin}min` +
      (detail.length ? `\n      ${detail.join(' | ')}` : '');
  });
  return `== Auto refreshes (last ${list.length}, newest last) ==\n${rows.join('\n')}`;
}

function isAnalysisBlockingModActive() {
  if (!window.ModCoordination) return false;
  return ANALYSIS_BLOCKING_MODS.some((name) => window.ModCoordination.isModActive(name));
}

// =======================
// 3. DOM Selectors & Constants
// =======================

// DOM selectors
const SELECTORS = {
  STAMINA_DIV: 'div[title="Stamina"]',
  STAMINA_PARENT_SPAN: 'span[data-full]',
  STAMINA_CHILD_SPANS: 'span',
  HEADER_SLOT: '#header-slot',
  CREATURE_IMG: 'img[alt="creature"]',
  STAR_TIER_4: 'img[src*="star-tier-4.png"], img[src*="star-tier-shiny.png"], img[src*="star-tier-hundo.png"], img.tier-stars[alt="star tier"]',
  RARITY_DIV: '.has-rarity, .rarity-shiny, .rarity-hundo, .rarity-awaken',
  RARITY_TEXT: '.has-rarity-text',
  LEVEL_SPAN: '.pixel-font-16.text-whiteExp span'
};

/** Resolves the main game nav <ul> (matches Autoseller: layout uses nav.grow / floating HUD on some viewports). */
function getPrimaryGameNavUl() {
  const headerSlot = document.getElementById('header-slot');
  const nav =
    headerSlot?.querySelector('nav') ||
    document.querySelector('nav.shrink-0') ||
    document.querySelector('nav.grow') ||
    document.querySelector('div.z-floatingHud nav');
  if (!nav) return null;
  const ul = nav.querySelector('ul.flex.items-center');
  return ul || null;
}

/** Responsive label spans inside nav buttons (Tailwind sm:inline and/or @[…]:inline). */
function isNavBarLabelSpan(span) {
  if (!span.classList.contains('hidden')) return false;
  const cn = typeof span.className === 'string' ? span.className : String(span.className);
  if (cn.includes('sm:inline')) return true;
  if (/\[[^\]]+\]:inline/.test(cn)) return true;
  return false;
}

/** All nav roots that may host the main bar (header vs mobile floating HUD can differ). */
function getNavElementsForCompactBar() {
  const navs = new Set();
  const headerSlot = document.getElementById('header-slot');
  const hNav = headerSlot?.querySelector('nav');
  if (hNav) navs.add(hNav);
  const nShrink = document.querySelector('nav.shrink-0');
  if (nShrink) navs.add(nShrink);
  const nGrow = document.querySelector('nav.grow');
  if (nGrow) navs.add(nGrow);
  document.querySelectorAll('div.z-floatingHud nav').forEach(n => navs.add(n));
  return [...navs];
}

/**
 * Elements to search for header/nav buttons (inventory, Trophy Room, etc.).
 * Layouts vary: `<nav>`, `#header-slot` only, or `<header>` with `ul.pixel-font-16.flex.items-center` (see createSettingsButton).
 */
function getNavButtonSearchRoots() {
  const roots = [];
  const seen = new Set();
  const add = (el) => {
    if (!el || seen.has(el)) return;
    if (el.nodeType !== 1) return;
    seen.add(el);
    roots.push(el);
  };
  for (const nav of getNavElementsForCompactBar()) {
    add(nav);
  }
  const headerSlot = document.getElementById('header-slot');
  if (headerSlot) {
    add(headerSlot.querySelector('ul.flex.items-center'));
    headerSlot.querySelectorAll('ul').forEach((ul) => add(ul));
  }
  const headerEl = document.querySelector('header');
  if (headerEl) {
    add(headerEl.querySelector('ul.pixel-font-16.flex.items-center'));
    add(headerEl.querySelector('ul.flex.items-center'));
    headerEl.querySelectorAll('ul').forEach((ul) => add(ul));
  }
  add(document.querySelector('header ul.pixel-font-16.flex.items-center'));
  const banner = document.querySelector('[role="banner"]');
  if (banner && banner !== headerEl) {
    banner.querySelectorAll('ul').forEach((ul) => add(ul));
  }
  return roots;
}

// Game constants
const GAME_CONSTANTS = {
  MAX_STAT_VALUE: 20,
  MAX_LEVEL: 50,
  AWAKENED_MAX_LEVEL: 99,
  MAX_TOTAL_GENES: 100,
  MAX_TIER: 4,
  ELITE_RARITY_LEVEL: 6,
  STAMINA_REGEN_MINUTES: 1
};

// Modal dimensions
const MODAL_CONFIG = {
  width: 650,
  maxWidth: 650,
  height: 550,
  leftColumnWidth: 150,
  rightColumnWidth: 440,
  viewportPadding: 16,
  minWidth: 280,
  minHeight: 280
};

// Settings search index. Per tab: entries of [label key, ...extra keys that are also searched].
// The first key is the text shown in the result and located in the tab when clicked.
// Admin-only rows are left out on purpose. tools/check-mod-lists.mjs checks every key exists.
const SB = 'mods.betterUI.';
const SETTINGS_SEARCH_INDEX = {
  ui: [
    [SB + 'interfaceSectionModBar', SB + 'modButtonDisplay'],
    [SB + 'inventoryBorderStyle'],
    [SB + 'inventoryItemsPerColumn'],
    [SB + 'interfaceSectionNavigation'],
    [SB + 'interfaceSectionSetup'],
    [SB + 'hideStopAfterDefeat', SB + 'interfaceSectionAutoplaySession'],
    [SB + 'hidePowerSavingMode', SB + 'hidePowerSavingModeWarning'],
    [SB + 'interfaceSectionPageLayout'],
    [SB + 'customBackgroundTitle', SB + 'customBackgroundPresetsLabel', SB + 'customBackgroundUploadLabel', SB + 'customBackgroundFitLabel', SB + 'customBackgroundResetButton'],
    [SB + 'outfiterLabel', SB + 'outfiterDescription']
  ],
  creatures: [
    [SB + 'enableMaxCreatures'],
    [SB + 'enableSealed'],
    [SB + 'enableShinies'],
    [SB + 'shinyEnemies', SB + 'shinyEnemiesWarning'],
    [SB + 'useOldOutfits', SB + 'useOldOutfitsWarning'],
    [SB + 'autoHideNonShinyNonAwakenedMonsters', SB + 'autoHideNonShinyNonAwakenedMonstersWarning'],
    [SB + 'showAdvancedStatsOnHover'],
    [SB + 'showAbilityOnHover']
  ],
  'depot-manager': [
    [SB + 'enableFavorites'],
    ['mods.depot.defaultFavoriteSymbol'],
    [SB + 'resetDepotManager']
  ],
  hotkeys: [
    [SB + 'enableHotkeys'],
    [SB + 'hotkeysSectionGeneral'],
    [SB + 'sectionBattle'],
    [SB + 'hotkeysSectionMods'],
    [SB + 'hotkeysSectionSetups'],
    [SB + 'hotkeySetupSource']
  ],
  gameplay: [
    [SB + 'persistPowerSavingMode', SB + 'persistPowerSavingModeWarning'],
    [SB + 'useApiForStaminaRefill', SB + 'useApiForStaminaRefillWarning'],
    [SB + 'autoRefreshTitle', SB + 'autoRefreshEvery', SB + 'autoplayRefreshWarning'],
    [SB + 'lagRefreshLabel', SB + 'lagRefreshWarning'],
    [SB + 'persistAutomatorAutoRefill', SB + 'persistAutomatorAutoRefillWarning'],
    [SB + 'disableAutoReload', SB + 'disableAutoReloadWarning'],
    [SB + 'muteAllGameSoundsLabel', SB + 'muteAllGameSoundsTooltip'],
    [SB + 'disableRunTracker', SB + 'disableRunTrackerWarning'],
    [SB + 'alwaysNavigateMaxFloor', SB + 'alwaysNavigateMaxFloorWarning'],
    [SB + 'enableEasterEggs', SB + 'enableEasterEggsWarning'],
    ['mods.turbo.configTitle', 'mods.turbo.speedFactor']
  ],
  advanced: [
    [SB + 'showPerfOverlay'],
    [SB + 'firebaseBestRunsUploadTitle', SB + 'firebaseBestRunsUploadLabel', SB + 'firebaseBestRunsUploadTooltip', SB + 'firebaseRunsPasswordLabel', SB + 'firebaseUploadRegionsLabel'],
    [SB + 'firebaseAutoUploadRunsLabel']
  ],
  remote: [
    ['mods.betterUI.remotePair', 'mods.betterUI.remoteTitle', 'mods.betterUI.remoteDesc'],
    ['mods.betterUI.remoteEnabled', 'mods.betterUI.remoteTitle'],
    ['mods.betterUI.remoteTwoStep', 'mods.betterUI.remoteTitle']
  ],
  'hunt-analyzer': [
    [SB + 'huntPersistLabel', SB + 'huntPersistTooltip'],
    [SB + 'huntIncludeCreatureSellLabel', SB + 'huntIncludeCreatureSellTooltip'],
    [SB + 'huntIncludeDragonPlantCollectLabel', SB + 'huntIncludeDragonPlantCollectTooltip'],
    [SB + 'huntIncludeDisenchantedEquipmentsLabel', SB + 'huntIncludeDisenchantedEquipmentsTooltip'],
    [SB + 'huntShowRatesLabel', SB + 'huntShowRatesTooltip'],
    [SB + 'huntSortLabel'],
    [SB + 'huntVisibilityTitle', SB + 'huntVisibilityDesc']
  ],
  'vip-list': [
    [SB + 'vipListInterface'],
    [SB + 'enableVipListChat', SB + 'vipListChatPrivacyNote'],
    [SB + 'vipListMessageFilter']
  ],
  'ot-mods': [
    [SB + 'disableQuestHelpers', SB + 'disableQuestHelpersWarning'],
    [SB + 'resetAllQuests', SB + 'resetAllQuestsWarning']
  ],
  'mod-coordination': [
    [SB + 'modCoordinationDescription', SB + 'modCoordinationWarning']
  ],
  toasts: [
    [SB + 'toastsDescription']
  ],
  backup: [
    [SB + 'backupExportOptions', SB + 'backupIncludeRunData', SB + 'backupIncludeHuntData'],
    [SB + 'backupExportButton'],
    [SB + 'backupImportButton'],
    [SB + 'resetAllSettings']
  ]
};

// Labels that continue after a number input ("Refresh when laggy, for [5] minutes"): the result adds the tail
const SETTINGS_SEARCH_TAIL = {
  [SB + 'lagRefreshLabel']: SB + 'autoplayRefreshMinutesText',
  [SB + 'autoRefreshEvery']: SB + 'autoplayRefreshMinutesText'
};

function getModSettingsModalDimensions() {
  const pad = MODAL_CONFIG.viewportPadding * 2;
  const maxW = MODAL_CONFIG.maxWidth;
  return {
    width: Math.max(
      MODAL_CONFIG.minWidth,
      Math.min(MODAL_CONFIG.width, maxW, window.innerWidth - pad)
    ),
    height: Math.max(
      MODAL_CONFIG.minHeight,
      Math.min(MODAL_CONFIG.height, window.innerHeight - pad)
    )
  };
}

function getModSettingsColumnWidths(modalWidth) {
  const cappedWidth = Math.min(modalWidth, MODAL_CONFIG.maxWidth);
  const contentWidth = cappedWidth - 30;
  if (cappedWidth >= MODAL_CONFIG.width) {
    return {
      contentWidth: MODAL_CONFIG.width - 30,
      leftWidth: MODAL_CONFIG.leftColumnWidth,
      rightWidth: MODAL_CONFIG.rightColumnWidth
    };
  }
  const leftWidth = Math.min(
    MODAL_CONFIG.leftColumnWidth,
    Math.max(90, Math.floor(contentWidth * 0.32))
  );
  const rightWidth = Math.max(120, contentWidth - leftWidth - 18);
  return { contentWidth, leftWidth, rightWidth };
}

function applyModSettingsModalLayout(dialog, elements, dimensions) {
  if (!dialog) return;

  const width = Math.min(dimensions.width, MODAL_CONFIG.maxWidth);
  const height = dimensions.height;
  const { leftWidth, rightWidth } = getModSettingsColumnWidths(width);

  dialog.style.width = `${width}px`;
  dialog.style.minWidth = '0';
  dialog.style.maxWidth = `${MODAL_CONFIG.maxWidth}px`;
  dialog.style.height = `${height}px`;
  dialog.style.minHeight = '0';
  dialog.style.maxHeight = `${height}px`;
  dialog.style.boxSizing = 'border-box';
  dialog.style.overflow = 'hidden';
  dialog.classList.remove('max-w-[300px]');

  let contentWrapper = null;
  const children = Array.from(dialog.children);
  for (const child of children) {
    if (child !== dialog.firstChild && child.tagName === 'DIV') {
      contentWrapper = child;
      break;
    }
  }
  if (!contentWrapper) {
    contentWrapper = dialog.querySelector(':scope > div');
  }
  if (contentWrapper) {
    contentWrapper.style.height = '100%';
    contentWrapper.style.display = 'flex';
    contentWrapper.style.flexDirection = 'column';
    contentWrapper.style.flex = '1 1 0';
    contentWrapper.style.minHeight = '0';
    contentWrapper.style.minWidth = '0';
    contentWrapper.style.maxWidth = '100%';
    contentWrapper.style.overflow = 'hidden';
  }

  const contentContainer = dialog.querySelector('.widget-bottom');
  if (contentContainer) {
    Object.assign(contentContainer.style, {
      flex: '1 1 auto',
      minHeight: '0',
      overflowY: 'hidden',
      overflowX: 'hidden',
      display: 'flex',
      flexDirection: 'column'
    });
  }

  if (elements?.content) {
    Object.assign(elements.content.style, {
      flex: '1 1 auto',
      minHeight: '0',
      height: '100%',
      maxHeight: 'none',
      width: '100%',
      minWidth: '0',
      maxWidth: '100%',
      boxSizing: 'border-box',
      overflow: 'hidden'
    });
  }

  if (elements?.mainContent) {
    Object.assign(elements.mainContent.style, {
      flex: '1 1 0',
      minHeight: '0',
      height: 'auto',
      maxHeight: 'none',
      overflow: 'hidden'
    });
  }

  if (elements?.leftColumn) {
    Object.assign(elements.leftColumn.style, {
      width: `${leftWidth}px`,
      minWidth: `${leftWidth}px`,
      maxWidth: `${leftWidth}px`,
      flex: `0 0 ${leftWidth}px`
    });
  }

  if (elements?.rightColumn) {
    Object.assign(elements.rightColumn.style, {
      width: `${rightWidth}px`,
      minWidth: '0',
      maxWidth: `${rightWidth}px`,
      flex: `1 1 0`,
      overflowX: 'hidden'
    });
  }
}

function clearModSettingsModalLayoutCleanup() {
  if (modSettingsModalLayoutCleanup) {
    modSettingsModalLayoutCleanup();
    modSettingsModalLayoutCleanup = null;
  }
}

function clearModSettingsModalWatchers() {
  dismissSettingsInlinePrompt();
  for (const cleanup of modSettingsModalWatchCleanups) {
    try {
      cleanup();
    } catch (_) { /* ignore */ }
  }
  modSettingsModalWatchCleanups = [];
}

// In-modal confirmation / text prompt. Replaces native confirm()/prompt()/alert(): the panel appears
// under the control that asked, and goes away when answered, on tab switch, or when the modal closes.
let settingsInlinePrompt = null;
const SETTINGS_PROMPT_TONES = {
  danger: 'background: #8b1e1e; border: 1px solid #c0392b; color: #fff;',
  primary: 'background: #2d5a8a; border: 1px solid #4a9eff; color: #fff;',
  neutral: 'background: #333; border: 1px solid #555; color: #ccc;'
};

function dismissSettingsInlinePrompt() {
  const active = settingsInlinePrompt;
  if (!active) return;
  settingsInlinePrompt = null;
  active.panel.remove();
  active.resolve({ choice: null, text: '' });
}

/**
 * Show a panel under `anchor` and resolve `{ choice, text }` (choice is null on cancel or dismissal).
 * options: { html | text, buttons: [{ value, label, tone, needsInput }], input: { placeholder, match } }
 * `html` is inserted as markup, so callers must escape any data in it. A `needsInput` button stays
 * disabled until the field is non-empty (and equals `input.match` when given).
 */
function askInSettingsModal(anchor, options) {
  dismissSettingsInlinePrompt();
  const host = anchor?.closest?.('div') || anchor?.parentElement;
  if (!host) return Promise.resolve({ choice: null, text: '' });

  const panel = document.createElement('div');
  panel.setAttribute('role', 'alertdialog');
  panel.style.cssText = 'width: 100%; box-sizing: border-box; margin: 8px 0; padding: 12px; border-radius: 8px; background: rgba(255,0,0,0.1); border: 1px solid rgba(255,0,0,0.3);';

  const message = document.createElement('div');
  message.style.cssText = 'color: #e78284; font-size: 14px; white-space: pre-line; margin-bottom: 10px;';
  if (options.html) message.innerHTML = options.html;
  else message.textContent = options.text || '';
  panel.appendChild(message);

  let input = null;
  if (options.input) {
    input = document.createElement('input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.placeholder = options.input.placeholder || '';
    input.style.cssText = 'display: block; width: 100%; box-sizing: border-box; margin-bottom: 10px; background: #222; color: #fff; border: 1px solid #555; border-radius: 4px; padding: 6px 8px; pointer-events: auto;';
    panel.appendChild(input);
  }

  const row = document.createElement('div');
  row.style.cssText = 'display: flex; flex-wrap: wrap; gap: 8px;';
  panel.appendChild(row);

  return new Promise((resolve) => {
    const settle = (choice) => {
      if (settingsInlinePrompt?.panel === panel) settingsInlinePrompt = null;
      const text = input ? input.value : '';
      panel.remove();
      resolve({ choice, text });
    };
    const makeButton = (label, tone) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.style.cssText = `${SETTINGS_PROMPT_TONES[tone] || SETTINGS_PROMPT_TONES.neutral} border-radius: 4px; padding: 5px 12px; cursor: pointer; pointer-events: auto;`;
      row.appendChild(button);
      return button;
    };
    const gated = [];
    for (const def of options.buttons || []) {
      const button = makeButton(def.label, def.tone || 'primary');
      button.addEventListener('click', () => settle(def.value));
      if (def.needsInput && input) gated.push(button);
    }
    const cancelButton = makeButton(options.cancelLabel || t('common.cancel'), 'neutral');
    cancelButton.addEventListener('click', () => settle(null));

    const refresh = () => {
      if (!input) return;
      const typed = input.value;
      const ok = typed.trim() !== '' && (!options.input.match || typed === options.input.match);
      for (const button of gated) {
        button.disabled = !ok;
        button.style.opacity = ok ? '1' : '0.5';
        button.style.cursor = ok ? 'pointer' : 'not-allowed';
      }
    };
    if (input) {
      input.addEventListener('input', refresh);
      input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Escape') settle(null);
        else if (e.key === 'Enter') gated.find((b) => !b.disabled)?.click();
      });
      refresh();
    }

    settingsInlinePrompt = { panel, resolve };
    host.insertAdjacentElement('afterend', panel);
    (input || cancelButton).focus();
    panel.scrollIntoView?.({ block: 'nearest' });
  });
}

/** Yes/no version of askInSettingsModal. Resolves true only when the confirm button is pressed. */
async function confirmInSettingsModal(anchor, { html, text, confirmLabel, tone = 'danger', input } = {}) {
  const { choice } = await askInSettingsModal(anchor, {
    html,
    text,
    input,
    buttons: [{ value: true, label: confirmLabel, tone, needsInput: !!input }]
  });
  return choice === true;
}

function clearModSettingsModalCoordinationSubs() {
  for (const unsub of modSettingsModalCoordinationUnsubscribers) {
    try {
      unsub?.();
    } catch (_) { /* ignore */ }
  }
  modSettingsModalCoordinationUnsubscribers = [];
}

/** Tear down settings-modal timers, bus subscriptions, resize, and capture mode. Idempotent. */
function teardownSettingsModal() {
  closeCustomBackgroundDeleteMenu();
  clearModSettingsModalWatchers();
  clearModSettingsModalCoordinationSubs();
  clearModSettingsModalLayoutCleanup();
  if (typeof hotkeysState.detachHotkeyCapture === 'function') {
    try {
      hotkeysState.detachHotkeyCapture();
    } catch (_) { /* ignore */ }
  }
  modSettingsSelectCategoryHandler = null;
  modSettingsFirebaseUploadStateUpdater = null;
  modSettingsModalInstance = null;
}

function getModSettingsDialog(modalRef) {
  if (modalRef?.element) return modalRef.element;
  if (modalRef instanceof HTMLElement) return modalRef;
  return document.querySelector('div[role="dialog"][data-state="open"]');
}

function setupModSettingsModalResponsiveLayout(modalRef, elements) {
  clearModSettingsModalLayoutCleanup();
  const apply = () => applyModSettingsModalLayout(getModSettingsDialog(modalRef), elements, getModSettingsModalDimensions());
  requestAnimationFrame(() => apply());
  const onResize = () => apply();
  window.addEventListener('resize', onResize);
  modSettingsModalLayoutCleanup = () => {
    window.removeEventListener('resize', onResize);
  };
}

// Timer element styles
const TIMER_STYLES = {
  opacity: '0.7',
  fontSize: '0.75em',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '3px',
  whiteSpace: 'nowrap',
  marginLeft: '5px'
};

// Throttle settings
const THROTTLE_SETTINGS = {
  DOM_CHECK: 1000,  // 1 second for DOM mutation throttle
  UPDATE: 10000     // 10 seconds for update throttle
};

/** Region display name via maps-database (state.utils.REGIONS[].name). */
function resolveRegionDisplayName(region) {
  if (!region) return 'Unknown Region';
  if (typeof globalThis.mapsDatabase?.getRegionDisplayNameFromRegion === 'function') {
    return globalThis.mapsDatabase.getRegionDisplayNameFromRegion(region);
  }
  const id = region.id;
  if (!id) return region.name || 'Unknown Region';
  if (typeof globalThis.mapsDatabase?.getRegionDisplayName === 'function') {
    return globalThis.mapsDatabase.getRegionDisplayName(id);
  }
  if (region.name) return region.name;
  return String(id).replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase());
}

const FIREBASE_UPLOAD_OTHER_REGION_ID = '__other__';

function getRunTrackerOtherMapKeys(allRuns) {
  const runEntries = allRuns?.runs;
  if (!runEntries || typeof runEntries !== 'object') return [];

  const processedMapKeys = new Set();
  try {
    const regions = globalThis.state?.utils?.REGIONS;
    const roomNames = globalThis.state?.utils?.ROOM_NAME;

    if (regions && Array.isArray(regions) && roomNames) {
      regions.forEach((region) => {
        if (!region.rooms) return;
        region.rooms.forEach((room) => {
          const roomId = room.id;
          const roomName = roomNames[roomId] || roomId;
          const mapKey = `map_${roomName.toLowerCase().replace(/\s+/g, '_')}`;

          if (runEntries[mapKey]) {
            processedMapKeys.add(mapKey);
            return;
          }

          for (const [key, mapData] of Object.entries(runEntries)) {
            if (processedMapKeys.has(key)) continue;
            const allRunsInMap = [
              ...(mapData.speedrun || []),
              ...(mapData.rank || []),
              ...(mapData.floor || [])
            ];
            if (allRunsInMap.some((run) => run.mapId === roomId || run.mapId === room.id)) {
              processedMapKeys.add(key);
              break;
            }
          }
        });
      });
    }
  } catch (error) {
    console.warn('[Mod Settings] Error resolving run map regions:', error);
  }

  return Object.keys(runEntries).filter((mapKey) => !processedMapKeys.has(mapKey));
}

function hasFirebaseUploadOtherMapsRuns() {
  if (!window.RunTrackerAPI?.getAllRuns) return false;
  return getRunTrackerOtherMapKeys(window.RunTrackerAPI.getAllRuns()).length > 0;
}

function getFirebaseUploadRegionEntries() {
  const entries = [];
  const seen = new Set();

  if (typeof globalThis.mapsDatabase?.getRegionsInOrder === 'function') {
    for (const region of globalThis.mapsDatabase.getRegionsInOrder()) {
      if (!region?.id || seen.has(region.id)) continue;
      seen.add(region.id);
      entries.push({
        id: region.id,
        name: resolveRegionDisplayName(region)
      });
    }
  } else {
    const regions = globalThis.state?.utils?.REGIONS;
    if (Array.isArray(regions)) {
      regions.forEach((region) => {
        if (!region?.id || seen.has(region.id)) return;
        seen.add(region.id);
        entries.push({
          id: region.id,
          name: resolveRegionDisplayName(region)
        });
      });
    }
  }

  if (hasFirebaseUploadOtherMapsRuns()) {
    entries.push({
      id: FIREBASE_UPLOAD_OTHER_REGION_ID,
      name: t('mods.betterUI.firebaseUploadOtherMapsRegion')
    });
  }
  return entries;
}

function isFirebaseUploadRegionEnabled(regionId) {
  const regions = config.firebaseUploadRegions;
  if (!regions || typeof regions !== 'object') return true;
  return regions[regionId] !== false;
}

function ensureFirebaseUploadRegionsConfig() {
  if (!config.firebaseUploadRegions || typeof config.firebaseUploadRegions !== 'object') {
    config.firebaseUploadRegions = {};
  }
}

function initFirebaseUploadRegionToggles(container) {
  const listEl = container?.querySelector('#firebase-upload-regions-list');
  const headerBtn = container?.querySelector('#firebase-upload-regions-header');
  const panelEl = container?.querySelector('#firebase-upload-regions-panel');
  const chevronEl = container?.querySelector('#firebase-upload-regions-chevron');
  const hintEl = container?.querySelector('#firebase-upload-regions-expand-hint');
  if (!listEl) return;

  const setRegionsPanelExpanded = (expanded) => {
    if (!panelEl || !headerBtn) return;
    panelEl.hidden = !expanded;
    headerBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    if (chevronEl) {
      chevronEl.textContent = expanded ? '▾' : '▸';
    }
    if (hintEl) {
      hintEl.textContent = expanded
        ? t('mods.betterUI.firebaseUploadRegionsCollapseHint')
        : t('mods.betterUI.firebaseUploadRegionsExpandHint');
    }
    headerBtn.title = expanded
      ? t('mods.betterUI.firebaseUploadRegionsCollapseHint')
      : t('mods.betterUI.firebaseUploadRegionsExpandHint');
  };

  if (headerBtn && panelEl && !headerBtn.dataset.collapsibleBound) {
    headerBtn.dataset.collapsibleBound = '1';
    setRegionsPanelExpanded(false);
    headerBtn.addEventListener('mouseenter', () => {
      headerBtn.style.borderColor = 'rgba(255, 170, 0, 0.65)';
      headerBtn.style.background = 'rgba(255, 170, 0, 0.1)';
    });
    headerBtn.addEventListener('mouseleave', () => {
      headerBtn.style.borderColor = 'rgba(255, 170, 0, 0.35)';
      headerBtn.style.background = 'rgba(255, 255, 255, 0.05)';
    });
    headerBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setRegionsPanelExpanded(panelEl.hidden);
    });
  }

  ensureFirebaseUploadRegionsConfig();
  listEl.innerHTML = '';

  for (const { id, name } of getFirebaseUploadRegionEntries()) {
    const label = document.createElement('label');
    label.style.cssText = 'display: flex; align-items: center; gap: 8px; cursor: pointer;';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'ba-check firebase-upload-region-toggle';
    checkbox.dataset.regionId = id;
    checkbox.checked = isFirebaseUploadRegionEnabled(id);
    checkbox.style.cursor = 'pointer';

    const span = document.createElement('span');
    span.style.fontSize = '13px';
    span.style.color = '#ccc';
    span.textContent = name;
    if (id === FIREBASE_UPLOAD_OTHER_REGION_ID) {
      span.title = t('mods.betterUI.firebaseUploadOtherMapsRegionTooltip');
      span.style.cursor = 'help';
    }

    label.appendChild(checkbox);
    label.appendChild(span);
    listEl.appendChild(label);

    checkbox.addEventListener('change', () => {
      ensureFirebaseUploadRegionsConfig();
      if (checkbox.checked) {
        delete config.firebaseUploadRegions[id];
      } else {
        config.firebaseUploadRegions[id] = false;
      }
      saveConfig();
      console.log('[Mod Settings] Firebase upload region', id, checkbox.checked ? 'enabled' : 'disabled');
    });
  }
}

// Timeout/Delay settings (in milliseconds)
const TIMEOUT_DELAYS = {
  TAB_REAPPLY: 100,
  INIT_RETRY: 500,
  OBSERVER_RETRY: 1000,
  CONTAINER_DEBOUNCE: 200,
  /** Creature stat / advanced hover tooltip delay (matches Depot Manager). */
  HOVER_TOOLTIP_SHOW: 150
};

/** Vanilla bestiary filter input — same id as Depot Manager. */
const BESTIARY_SEARCH_INPUT_ID = 'monster-input-id';

// Use shared translation system via API
const t = (key) => api.i18n.t(key);

// Toast mute list (Mod Settings > Toasts). content/ba-shared.js reads the same localStorage key: it filters by
// the displayed mod name, so the names are re-resolved from the ids every load (the language may have changed).
const TOAST_MUTE_KEY = 'ba-toast-muted';
// [locale namespace, key of the mod name, registry name]: the name is the same string the mod passes as `mod` to
// BAToast.show; the tab only lists mods whose registry entry is enabled (null = always on).
const TOAST_SOURCES = [
  ['automator', 'modName', 'Official Mods/Bestiary Automator.js'],
  ['autoseller', 'modName', 'Super Mods/Autoseller.js'],
  ['awakenTracker', 'modName', 'Super Mods/Awaken Tracker.js'],
  ['battleHelper', 'modName', 'Super Mods/Battle Helper.js'],
  ['betterBoostedMaps', 'modName', 'Super Mods/Better Boosted Maps.js'],
  ['betterCauldron', 'modName', 'Super Mods/Better Cauldron.js'],
  ['betterCodex', 'modName', 'Super Mods/Better Codex.js'],
  ['betterExaltationChest', 'modName', 'Super Mods/Better Exaltation Chest.js'],
  ['betterSetups', 'modName', 'Super Mods/Better Setups.js'],
  ['betterTasker', 'modName', 'Super Mods/Better Tasker.js'],
  ['betterYasir', 'modName', 'Super Mods/Better Yasir.js'],
  ['betterUI', 'modName', null],
  ['boardAnalyzer', 'modName', 'Official Mods/Board Analyzer.js'],
  ['challenges', 'modName', 'OT Mods/Challenges.js'],
  ['guilds', 'modName', 'OT Mods/Guilds.js'],
  ['highscore', 'modName', 'Official Mods/Highscore Improvements.js'],
  ['huntAnalyzer', 'buttonText', 'Super Mods/Hunt Analyzer.js'],
  ['manualRunner', 'modName', 'Super Mods/Manual Runner.js'],
  ['mapEditor', 'modName', 'OT Mods/Map Editor.js'],
  ['quests', 'modName', 'OT Mods/Quests.js'],
  ['raidHunter', 'modName', 'Super Mods/Raid Hunter.js'],
  ['setupManager', 'modName', 'Official Mods/Setup Manager.js'],
  ['staminaOptimizer', 'modName', 'Super Mods/Stamina Optimizer.js'],
  ['teamCopier', 'modName', 'Official Mods/Team Copier.js'],
  ['welcome', 'modName', null]
];
const toastSourceName = (id) => {
  const source = TOAST_SOURCES.find(([ns]) => ns === id);
  return source ? t(`mods.${source[0]}.${source[1]}`) : '';
};

function readMutedToastIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(TOAST_MUTE_KEY) || 'null');
    return Array.isArray(parsed?.ids) ? parsed.ids : [];
  } catch (error) {
    return [];
  }
}

/** Saves the muted ids plus their current display names (what BAToast filters on). */
function writeMutedToastIds(ids) {
  const known = ids.filter((id) => TOAST_SOURCES.some(([ns]) => ns === id));
  try {
    if (known.length) localStorage.setItem(TOAST_MUTE_KEY, JSON.stringify({ ids: known, names: known.map(toastSourceName) }));
    else localStorage.removeItem(TOAST_MUTE_KEY);
  } catch (error) {
    console.error('[Mod Settings] Could not save the toast mute list:', error);
  }
}

// Helper for dynamic translation with placeholders
const tReplace = (key, replacements) => {
  let text = t(key);
  Object.entries(replacements).forEach(([placeholder, value]) => {
    text = text.replace(`{${placeholder}}`, value);
  });
  return text;
};

// Display names of the shared skins/themes (border styles, Hunt Analyzer themes, backgrounds).
const THEME_NAME_KEYS = {
  Original: 'common.themeOriginal',
  Demonic: 'common.themeDemonic',
  Frosty: 'common.themeFrosty',
  Venomous: 'common.themeVenomous',
  Divine: 'common.themeDivine',
  Undead: 'common.themeUndead',
  Prismatic: 'common.themePrismatic',
  Dark: 'common.themeDark',
  Regular: 'common.themeRegular'
};
const translateThemeName = (name) => (THEME_NAME_KEYS[name] ? t(THEME_NAME_KEYS[name]) : name);

// =======================
// 3. Global State
// =======================

// Track timeouts for cleanup
const activeTimeouts = new Set();

let bestiarySearchStyleListeners = null;
let bestiarySearchStylePendingTimeout = null;

// Observer state
const observers = {
  stamina: null,
  tab: null,
  creature: null,
  scrollLock: null,
  compactNavBar: null,
  autoplaySessionCheckboxes: null,
  inventoryModButtons: null,
  persistentInventory: null
};

// Timer state
const timerState = {
  element: null,
  lastValue: null,
  updateThrottle: null,
  lastUpdateTime: 0
};

// UI state
const uiState = {
  settingsButton: null
};

const persistentInventoryState = {
  restoreStarted: false,
  restoreComplete: false,
  restoring: false,
  dragActive: false,
  positionApplied: false,
  savePositionTimeout: null,
  restoreTimeouts: [],
  boundDragRoot: null,
  onPointerDown: null,
  onPointerMove: null,
  onPointerUp: null,
  dragOrigin: null,
  restoreStartedAt: 0,
  lastRestoreStepAt: 0,
  openedInventory: false,
  clickedPin: false,
  lastPinClickAt: 0,
  lastOpenAttemptAt: 0,
  pinClickAttempts: 0,
  horizontalLayoutCss: null,
  positionStyleCss: null
};

const PERSISTENT_INVENTORY_STYLE_ID = 'mod-settings-persistent-inventory-style';
const PERSISTENT_INVENTORY_RESTORE_STYLE_ID = 'mod-settings-persistent-inventory-restore-style';
const PERSISTENT_INVENTORY_ATTR = 'data-ba-persistent-inventory';
const PERSISTENT_INVENTORY_RESTORING_ATTR = 'data-ba-persistent-inventory-restoring';
const INVENTORY_HORIZONTAL_ATTR = 'data-ba-inventory-horizontal';
const INVENTORY_HORIZONTAL_STYLE_ID = 'mod-settings-inventory-horizontal-style';
const CUSTOM_BACKGROUND_STYLE_ID = 'mod-settings-custom-background-style';
const INVENTORY_COLUMNS_STYLE_ID = 'mod-settings-inventory-columns-style';
const INVENTORY_COLUMNS_ATTR = 'data-ba-inventory-columns';
const INVENTORY_FILLER_HIDDEN_ATTR = 'data-ba-inventory-filler-hidden';
const INVENTORY_NARROW_ATTR = 'data-ba-inventory-narrow';
const INVENTORY_LAYOUT_TOGGLE_CLASS = 'ba-inventory-layout-toggle';
const INVENTORY_LOCK_TOGGLE_CLASS = 'ba-inventory-lock-toggle';
const INVENTORY_HEADER_ACTIONS_CLASS = 'ba-inventory-header-actions';
const INVENTORY_TITLE_CLASS = 'ba-inventory-title';
const INVENTORY_HOTKEY_BADGE_CLASS = 'ba-inventory-hotkey-badge';
const INVENTORY_HOTKEY_BADGE_STYLE_ID = 'mod-settings-inventory-hotkey-badge-style';
const INVENTORY_SLOT_PX = 34;

function getInventoryItemsPerColumn() {
  const cols = Number(config.inventoryItemsPerColumn);
  return cols === 1 || cols === 2 || cols === 4 ? cols : 4;
}

function logPersistentInventory(_message, _details) {
  // Intentionally quiet — restore/drag paths used to flood the console.
}

const EXPECTED_INVENTORY_MOD_BUTTON_CLASSES = [
  'auto-inventory-button',
  'autoscroller-inventory-button',
  'better-forge-inventory-button',
  'better-rune-recycler-inventory-button',
  'depot-manager-inventory-button'
];

const inventoryModButtonsState = {
  knownClasses: new Set(),
  verifyDebounceTimeout: null,
  lastRecoveryAt: 0,
  missingRetryCount: new Map()
};

// Hotkeys state
const hotkeysState = {
  keydownListener: null,
  /** Which config key is being rebound (nav + setup slots) or null */
  hotkeyCaptureMode: null,
  /** Removes active hotkey capture listeners (keydown + outside click). */
  detachHotkeyCapture: null
};

/** Stable id from KeyboardEvent.key (letters/digits, F1–F24, Insert, Home, PageUp, …). */
function normalizeHotkeyIdentifierFromKey(key) {
  if (key == null || key === '') return '';
  if (key === ' ') return 'space';
  return key.toLowerCase();
}

function sanitizeStoredHotkey(raw, fallback = 'i') {
  if (raw == null || typeof raw !== 'string') return fallback;
  const s = raw.trim();
  if (!s) return fallback;
  return s.toLowerCase();
}

function isBattleActiveForHotkeys() {
  try {
    const boardContext = globalThis.state?.board?.getSnapshot?.().context;
    const gameStarted = boardContext?.gameStarted === true;
    const mode = typeof boardContext?.mode === 'string' ? boardContext.mode.toLowerCase() : '';
    const isSupportedMode = mode === 'manual' || mode === 'autoplay';
    return gameStarted && isSupportedMode;
  } catch {
    return false;
  }
}

/** Short label for the hotkey button (syncs visually with Reset-sized control). */
function formatHotkeyForDisplay(id, fallbackWhenEmpty = 'i') {
  const safe = sanitizeStoredHotkey(id, fallbackWhenEmpty);
  if (safe === '') return '—';
  if (safe.length === 1) return safe.toUpperCase();
  const fn = safe.match(/^f(\d{1,2})$/);
  if (fn) return `F${fn[1]}`;
  const map = {
    insert: 'Ins',
    delete: 'Del',
    home: 'Home',
    end: 'End',
    pageup: 'PgUp',
    pagedown: 'PgDn',
    arrowup: '↑',
    arrowdown: '↓',
    arrowleft: '←',
    arrowright: '→',
    space: 'Spc',
    escape: 'Esc',
    enter: 'Ent',
    tab: 'Tab',
    backspace: 'BS'
  };
  return map[safe] || (safe.length <= 4 ? safe.toUpperCase() : safe.slice(0, 4).toUpperCase());
}

// Keys that can never be bound: modifiers, lock/IME/unidentified keys, and keys the game UI needs
// for confirming dialogs and moving focus (Enter, arrows). Escape/Delete/Backspace are handled by capture itself.
const IGNORED_HOTKEY_IDS = new Set([
  'control', 'shift', 'alt', 'altgraph', 'meta', 'os', 'super', 'hyper', 'contextmenu', 'dead', 'help',
  'capslock', 'numlock', 'scrolllock', 'fn', 'fnlock', 'pause', 'printscreen',
  'unidentified', 'process', 'compose',
  'enter', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'
]);

function isTypingIntoInput(target) {
  if (!target) return false;
  const tag = target.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target.isContentEditable) return true;
  if (typeof target.closest === 'function' && target.closest('[contenteditable="true"]')) return true;
  return false;
}

function normalizeForLabelMatch(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

function findGameNavButtonByLabel(label) {
  const normalizedLabel = normalizeForLabelMatch(label);
  if (!normalizedLabel) return null;

  for (const root of getNavButtonSearchRoots()) {
    const buttons = root.querySelectorAll('button');
    for (const button of buttons) {
      const aria = normalizeForLabelMatch(button.getAttribute('aria-label'));
      const title = normalizeForLabelMatch(button.getAttribute('title'));
      const text = normalizeForLabelMatch((button.textContent || '').replace(/\s+/g, ' ').trim());
      if (aria.includes(normalizedLabel) || title.includes(normalizedLabel) || text.includes(normalizedLabel)) {
        return button;
      }
    }
  }

  return null;
}

/** First nav button matching any of the search substrings (aria / title / text). */
function findGameNavButtonBySearchTerms(terms) {
  if (!Array.isArray(terms)) return null;
  for (const term of terms) {
    const btn = findGameNavButtonByLabel(term);
    if (btn) return btn;
  }
  return null;
}

function getInventoryNavSearchTerms() {
  const terms = ['inventory', 'inventario', 'inventário'];
  try {
    const localized = t('mods.betterUI.inventory');
    if (localized) terms.push(String(localized));
  } catch (_) {
    // Locale helper may be unavailable during early boot.
  }
  return terms;
}

function findInventoryNavButton() {
  const byLabel = findGameNavButtonBySearchTerms(getInventoryNavSearchTerms());
  if (byLabel) return byLabel;

  for (const root of getNavButtonSearchRoots()) {
    const img =
      root.querySelector('img[src*="inventory.png"]') ||
      root.querySelector('img[alt="inventory" i]') ||
      root.querySelector('img[alt="Inventário" i]') ||
      root.querySelector('img[alt="Inventario" i]');
    const button = img?.closest?.('button');
    if (button) return button;
  }

  const fallbackImg = document.querySelector(
    'header img[src*="inventory.png"], #header-slot img[src*="inventory.png"], [role="banner"] img[src*="inventory.png"], nav img[src*="inventory.png"]'
  );
  return fallbackImg?.closest?.('button') || null;
}

function openInventoryFromHotkey() {
  // Locale-independent path used by other mods (e.g. Autoseller).
  try {
    const currentMode = globalThis.state?.menu?.getSnapshot?.()?.context?.mode;
    if (currentMode === 'inventory') {
      return;
    }
    if (globalThis.state?.menu?.send) {
      globalThis.state.menu.send({
        type: 'setState',
        fn: (prev) => ({ ...prev, mode: 'inventory' })
      });
      return;
    }
  } catch (_) {
    // Fall through to DOM click.
  }

  const inventoryButton = findInventoryNavButton();
  if (!inventoryButton) {
    console.warn('[Mod Settings] Inventory hotkey pressed but inventory button was not found');
    return;
  }

  inventoryButton.click();
}

function openQuestLogFromHotkey() {
  const btn = findGameNavButtonBySearchTerms(['quest', 'quests', 'quest log']);
  if (!btn) {
    console.warn('[Mod Settings] Quest log hotkey pressed but no matching nav button was found');
    return;
  }
  btn.click();
}

function openStoreFromHotkey() {
  const btn = findGameNavButtonBySearchTerms(['store', 'shop']);
  if (!btn) {
    console.warn('[Mod Settings] Store hotkey pressed but no matching nav button was found');
    return;
  }
  btn.click();
}

function findTrophyRoomNavButton() {
  const terms = ['trophy room', 'sala de trof'];
  let btn = findGameNavButtonBySearchTerms(terms);
  if (btn) return btn;
  const candidates = document.querySelectorAll('header button, #header-slot button, [role="banner"] button');
  for (const b of candidates) {
    const text = (b.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
    for (const t of terms) {
      if (text.includes(t)) return b;
    }
  }
  return null;
}

function openTrophyRoomFromHotkey() {
  const btn = findTrophyRoomNavButton();
  if (!btn) {
    console.warn('[Mod Settings] Trophy Room hotkey pressed but no matching nav button was found');
    return;
  }
  btn.click();
}

/** Milliseconds to wait after opening Inventory before sub-tab slot buttons are queryable. */
const INVENTORY_SUBTAB_HOTKEY_SETTLE_MS = 200;

/**
 * Tab in the inventory ribbon: prefer `.container-inventory-4`, then fallbacks via `querySelector` + `closest('button')`.
 * @param {string} innerSelector - `button.querySelector` argument (comma = OR in CSS).
 * @param {string[]} fallbackSelectors - Element selectors; first match with an ancestor `button` wins.
 */
function findInventorySubtabButton(innerSelector, fallbackSelectors) {
  const container = document.querySelector('.container-inventory-4');
  if (container) {
    const inGrid = Array.from(container.querySelectorAll('button')).find((btn) => btn.querySelector(innerSelector));
    if (inGrid) return inGrid;
  }
  for (const sel of fallbackSelectors) {
    const el = document.querySelector(sel);
    if (el) {
      const btn = el.closest('button');
      if (btn) return btn;
    }
  }
  return null;
}

/**
 * Opens an inventory sub-tab; if missing from the DOM, opens inventory first and retries after {@link INVENTORY_SUBTAB_HOTKEY_SETTLE_MS}.
 */
function openInventorySubtabFromHotkey(findTab, warnMessage) {
  let tab = findTab();
  if (tab) {
    tab.click();
    return;
  }
  openInventoryFromHotkey();
  scheduleTimeout(() => {
    tab = findTab();
    if (tab) {
      tab.click();
      return;
    }
    console.warn(warnMessage);
  }, INVENTORY_SUBTAB_HOTKEY_SETTLE_MS);
}

/** Daycare tab inside Inventory (same selector as Bestiary_Automator.js auto-daycare flow). */
function findDaycareInventoryTabButton() {
  return document.querySelector('button:has(img[alt="daycare"]), button:has(img[alt="Daycare"])');
}

function openDaycareFromHotkey() {
  // Inventory must be open for the daycare icon tab to exist (see Bestiary_Automator: inventory click, then daycare click).
  openInventorySubtabFromHotkey(
    findDaycareInventoryTabButton,
    '[Mod Settings] Daycare hotkey: daycare tab button not found after opening inventory'
  );
}

/** Arsenal tab: equipment container icon (img[src*="equipment-container"] or alt "equipments"). */
function findArsenalInventoryTabButton() {
  return findInventorySubtabButton(
    'img[src*="equipment-container"], img[alt="equipments"]',
    ['img[src*="equipment-container"]', 'img[alt="equipments"]']
  );
}

function openArsenalFromHotkey() {
  openInventorySubtabFromHotkey(
    findArsenalInventoryTabButton,
    '[Mod Settings] Arsenal hotkey: tab button not found after opening inventory'
  );
}

/** Monstrous Cauldron tab: sprite item id 43672. */
function findMonstrousCauldronInventoryTabButton() {
  return findInventorySubtabButton('.sprite.item.id-43672, img[alt="43672"]', [
    '.sprite.item.id-43672',
    'img[alt="43672"]'
  ]);
}

function openMonstrousCauldronFromHotkey() {
  openInventorySubtabFromHotkey(
    findMonstrousCauldronInventoryTabButton,
    '[Mod Settings] Monstrous Cauldron hotkey: tab button not found after opening inventory'
  );
}

/** Monster Squeezer tab (img[src*="monster-squeezer-portrait-mini"] or alt "monster squeezer"). */
function findMonsterSqueezerInventoryTabButton() {
  return findInventorySubtabButton(
    'img[src*="monster-squeezer-portrait-mini"], img[alt="monster squeezer"]',
    ['img[src*="monster-squeezer-portrait-mini"]', 'img[alt="monster squeezer"]']
  );
}

function openMonsterSqueezerFromHotkey() {
  openInventorySubtabFromHotkey(
    findMonsterSqueezerInventoryTabButton,
    '[Mod Settings] Monster Squeezer hotkey: tab button not found after opening inventory'
  );
}

/**
 * Bestiary tab inside Inventory: sprite item id 10327 (same as Depot Manager.getInventoryAnchorButton / Challenges.js).
 */
function findBestiaryInventoryTabButton() {
  return findInventorySubtabButton('.sprite.item.id-10327, img[alt="10327"]', [
    '.sprite.item.id-10327',
    'img[alt="10327"]'
  ]);
}

function openBestiaryFromHotkey() {
  openInventorySubtabFromHotkey(
    findBestiaryInventoryTabButton,
    '[Mod Settings] Bestiary hotkey: Bestiary tab button not found after opening inventory'
  );
}

/** Codex tab inside Inventory: codex icon (img[src*="/icons/codex.png"] or alt "codex"). */
function findCodexInventoryTabButton() {
  return findInventorySubtabButton('img[src*="/icons/codex.png"], img[alt="codex"]', [
    'img[alt="codex"]'
  ]);
}

function openCodexFromHotkey() {
  openInventorySubtabFromHotkey(
    findCodexInventoryTabButton,
    '[Mod Settings] Codex hotkey: Codex tab button not found after opening inventory'
  );
}

/** Forge tab inside Inventory: forge-mini icon (img[src*="forge-mini"] or alt "the forge"). */
function findForgeInventoryTabButton() {
  return findInventorySubtabButton('img[src*="forge-mini"], img[alt="the forge"]', [
    'img[src*="forge-mini"]',
    'img[alt="the forge"]'
  ]);
}

function openForgeFromHotkey() {
  openInventorySubtabFromHotkey(
    findForgeInventoryTabButton,
    '[Mod Settings] Forge hotkey: Forge tab button not found after opening inventory'
  );
}

/** Mountain Fortress tab inside Inventory (img[src*="mountainfortress"] or alt "mountain fortress"). */
function findMountainFortressInventoryTabButton() {
  return findInventorySubtabButton('img[src*="mountainfortress"], img[alt="mountain fortress"]', [
    'img[src*="mountainfortress"]',
    'img[alt="mountain fortress"]'
  ]);
}

function openMountainFortressFromHotkey() {
  openInventorySubtabFromHotkey(
    findMountainFortressInventoryTabButton,
    '[Mod Settings] Mountain Fortress hotkey: tab button not found after opening inventory'
  );
}

/** Hy'genie tab inside Inventory: sprite item id 42363 (inventory slot button with .sprite.item.id-42363). */
function findHygenieInventoryTabButton() {
  return findInventorySubtabButton('.sprite.item.id-42363, img[alt="42363"]', [
    '.sprite.item.id-42363',
    'img[alt="42363"]'
  ]);
}

function openHygenieFromHotkey() {
  openInventorySubtabFromHotkey(
    findHygenieInventoryTabButton,
    "[Mod Settings] Hy'genie hotkey: tab button not found after opening inventory"
  );
}

/** Dr. Mephistopheles tab inside Inventory: doctor portrait (img[src*="doctor"] / alt "doctor"). */
function findDrMephistophelesInventoryTabButton() {
  return findInventorySubtabButton(
    'img[src*="doctor"], img[alt="doctor"], .sprite.item.id-50241, img[alt="50241"]',
    [
      'img[src*="/assets/misc/doctor.png"]',
      'img[alt="doctor"]',
      'img[src*="doctor"]',
      '.sprite.item.id-50241',
      'img[alt="50241"]'
    ]
  );
}

function openDrMephistophelesFromHotkey() {
  openInventorySubtabFromHotkey(
    findDrMephistophelesInventoryTabButton,
    '[Mod Settings] Dr. Mephistopheles hotkey: tab button not found after opening inventory'
  );
}

/** Runes tab inside Inventory: sprite item id 21445. */
function findRunesInventoryTabButton() {
  return findInventorySubtabButton('.sprite.item.id-21445, img[alt="21445"]', [
    '.sprite.item.id-21445',
    'img[alt="21445"]'
  ]);
}

function openRunesFromHotkey() {
  openInventorySubtabFromHotkey(
    findRunesInventoryTabButton,
    '[Mod Settings] Runes hotkey: tab button not found after opening inventory'
  );
}

/** Dragon Plant tab inside Inventory: sprite item id 37021. */
function findDragonPlantInventoryTabButton() {
  return findInventorySubtabButton('.sprite.item.id-37021, img[alt="37021"]', [
    '.sprite.item.id-37021',
    'img[alt="37021"]'
  ]);
}

function openDragonPlantFromHotkey() {
  openInventorySubtabFromHotkey(
    findDragonPlantInventoryTabButton,
    '[Mod Settings] Dragon Plant hotkey: tab button not found after opening inventory'
  );
}

/** Paw and Fur Society tab inside Inventory: sprite item id 35572. */
function findPawAndFurSocietyInventoryTabButton() {
  return findInventorySubtabButton('.sprite.item.id-35572, img[alt="35572"]', [
    '.sprite.item.id-35572',
    'img[alt="35572"]'
  ]);
}

function openPawAndFurSocietyFromHotkey() {
  openInventorySubtabFromHotkey(
    findPawAndFurSocietyInventoryTabButton,
    '[Mod Settings] Paw and Fur Society hotkey: tab button not found after opening inventory'
  );
}

/** Inventory ribbon portraits that have a matching Mod Settings hotkey (shown top-left on the slot). */
const INVENTORY_HOTKEY_BADGE_ENTRIES = [
  { configKey: 'hotkeyOpenArsenal', find: findArsenalInventoryTabButton },
  { configKey: 'hotkeyOpenBestiary', find: findBestiaryInventoryTabButton },
  { configKey: 'hotkeyOpenDaycare', find: findDaycareInventoryTabButton },
  { configKey: 'hotkeyOpenDragonPlant', find: findDragonPlantInventoryTabButton },
  { configKey: 'hotkeyOpenDrMephistopheles', find: findDrMephistophelesInventoryTabButton },
  { configKey: 'hotkeyOpenForge', find: findForgeInventoryTabButton },
  { configKey: 'hotkeyOpenHygenie', find: findHygenieInventoryTabButton },
  { configKey: 'hotkeyOpenMonsterSqueezer', find: findMonsterSqueezerInventoryTabButton },
  { configKey: 'hotkeyOpenMonstrousCauldron', find: findMonstrousCauldronInventoryTabButton },
  { configKey: 'hotkeyOpenMountainFortress', find: findMountainFortressInventoryTabButton },
  { configKey: 'hotkeyOpenPawAndFurSociety', find: findPawAndFurSocietyInventoryTabButton },
  { configKey: 'hotkeyOpenRunes', find: findRunesInventoryTabButton }
];

function ensureInventoryHotkeyBadgeStyle() {
  const styleEl = ensureStyleTag(INVENTORY_HOTKEY_BADGE_STYLE_ID);
  const css =
    `.${INVENTORY_HOTKEY_BADGE_CLASS}{` +
    `position:absolute;top:1px;left:1px;z-index:4;pointer-events:none;` +
    `box-sizing:border-box;min-width:10px;padding:0 2px;` +
    `line-height:1.1;font-size:9px;font-weight:700;color:#fff;` +
    `font-family:'Yalla','Trebuchet MS',Arial,sans-serif;letter-spacing:0;` +
    `text-align:center;` +
    `background:rgba(0,0,0,0.72);border:1px solid rgba(0,0,0,0.9);` +
    `text-shadow:-1px 0 0 #000,1px 0 0 #000,0 -1px 0 #000,0 1px 0 #000;}`;
  if (styleEl.textContent !== css) styleEl.textContent = css;
}

function getInventorySlotHotkeyBadgeHost(button) {
  if (!(button instanceof HTMLElement)) return null;
  const slot =
    button.querySelector(':scope > .container-slot') || button.querySelector('.container-slot');
  if (!slot) return null;
  return (
    slot.querySelector(':scope > .has-rarity') ||
    slot.querySelector(':scope > .relative.grid') ||
    slot.querySelector(':scope > .relative') ||
    slot
  );
}

function clearInventoryHotkeyBadges(scope = document) {
  scope.querySelectorAll?.(`.${INVENTORY_HOTKEY_BADGE_CLASS}`)?.forEach((el) => el.remove());
}

/**
 * Show bound nav hotkeys on matching inventory portraits (top-left), when Hotkeys are enabled.
 */
function refreshInventoryHotkeyBadges() {
  ensureInventoryHotkeyBadgeStyle();
  const container = document.querySelector('.container-inventory-4');
  if (!container) return;

  if (!config.enableHotkeys) {
    clearInventoryHotkeyBadges(container);
    return;
  }

  const keptBadges = new Set();

  for (const { configKey, find } of INVENTORY_HOTKEY_BADGE_ENTRIES) {
    const boundId = sanitizeStoredHotkey(config[configKey], '');
    if (!boundId) continue;

    const label = formatHotkeyForDisplay(boundId, '');
    if (!label || label === '—') continue;

    let button = null;
    try {
      button = typeof find === 'function' ? find() : null;
    } catch (_) {
      button = null;
    }
    if (!(button instanceof HTMLElement) || !container.contains(button)) continue;

    const host = getInventorySlotHotkeyBadgeHost(button);
    if (!host) continue;

    if (host.style.position !== 'relative' && host.style.position !== 'absolute') {
      const computed = window.getComputedStyle?.(host)?.position;
      if (!computed || computed === 'static') {
        host.style.position = 'relative';
      }
    }

    let badge = host.querySelector(`:scope > .${INVENTORY_HOTKEY_BADGE_CLASS}`);
    if (!badge) {
      badge = document.createElement('span');
      badge.className = INVENTORY_HOTKEY_BADGE_CLASS;
      badge.setAttribute('translate', 'no');
      badge.setAttribute('aria-hidden', 'true');
      host.appendChild(badge);
    }
    if (badge.textContent !== label) badge.textContent = label;
    keptBadges.add(badge);
  }

  container.querySelectorAll(`.${INVENTORY_HOTKEY_BADGE_CLASS}`).forEach((el) => {
    if (!keptBadges.has(el)) el.remove();
  });
}

/** Same action as the Last Visited Map / Return to Map nav button (caller must gate on `showLastVisitedMapButton`). */
function triggerReturnToMapFromHotkey() {
  try {
    navigateToLastMap();
  } catch (error) {
    console.warn('[Mod Settings] Return to map hotkey failed:', error);
  }
}

function getCurrentRoomIdForHotkey() {
  try {
    const boardContext = globalThis.state?.board?.getSnapshot?.()?.context;
    const selectedRoom = boardContext?.selectedMap?.selectedRoom;
    const roomId = selectedRoom?.id;
    return typeof roomId === 'string' && roomId.length > 0 ? roomId : null;
  } catch (error) {
    console.warn('[Mod Settings] Could not read current room id for hotkey:', error);
    return null;
  }
}

function resetCurrentMapToDefaultFromHotkey() {
  const roomId = getCurrentRoomIdForHotkey();
  if (!roomId) {
    console.warn('[Mod Settings] Reset current map hotkey: current room id not found');
    return;
  }
  try {
    globalThis.state?.board?.send?.({
      type: 'selectRoomById',
      roomId
    });
  } catch (error) {
    console.warn('[Mod Settings] Reset current map hotkey failed:', error);
  }
}

function getCurrentBoardFloorForHotkey() {
  try {
    const floor = Number(globalThis.state?.board?.get?.()?.context?.floor);
    if (!Number.isFinite(floor)) return null;
    return Math.max(0, Math.min(15, Math.floor(floor)));
  } catch (error) {
    console.warn('[Mod Settings] Could not read current floor for hotkey:', error);
    return null;
  }
}

function setBoardFloorFromHotkey(nextFloor) {
  try {
    globalThis.state?.board?.trigger?.setState?.({
      fn: (prev) => ({ ...prev, floor: nextFloor })
    });
    return true;
  } catch (error) {
    console.warn('[Mod Settings] Could not set floor for hotkey:', error);
    return false;
  }
}

/** @returns {boolean} true when the floor actually changed (so the key is consumed). */
function changeFloorFromHotkey(delta) {
  const currentFloor = getCurrentBoardFloorForHotkey();
  if (currentFloor === null) return false;
  const boundedFloor = Math.max(0, Math.min(15, currentFloor + delta));
  if (boundedFloor === currentFloor) return false;
  return setBoardFloorFromHotkey(boundedFloor);
}

function isInventorySubtabButtonActive(button) {
  if (!button) return false;
  if (button.getAttribute('aria-selected') === 'true') return true;
  if (button.getAttribute('aria-pressed') === 'true') return true;
  if (button.getAttribute('data-state') === 'open' || button.getAttribute('data-state') === 'active') return true;
  const className = typeof button.className === 'string' ? button.className : String(button.className || '');
  return className.includes('frame-pressed') || className.includes('surface-pressed');
}

function isElementVisibleForHotkey(element) {
  if (!element) return false;
  if (element.hidden) return false;
  const style = window.getComputedStyle(element);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  if (element.getClientRects().length === 0) return false;
  return true;
}

function findBestiaryEquipmentTabsForCycling() {
  const tabLists = Array.from(document.querySelectorAll('[role="tablist"]'))
    .filter((tabList) => isElementVisibleForHotkey(tabList));

  for (const tabList of tabLists) {
    const tabs = Array.from(tabList.querySelectorAll('button[role="tab"]'));
    const bestiaryTab =
      tabs.find((btn) => /-trigger-monster$/.test(btn.id || '')) ||
      tabs.find((btn) => (btn.textContent || '').trim().toLowerCase().includes('bestiary'));
    const equipmentTab =
      tabs.find((btn) => /-trigger-equip$/.test(btn.id || '')) ||
      tabs.find((btn) => {
        const label = (btn.textContent || '').trim().toLowerCase();
        return label.includes('arsenal') || label.includes('equipment');
      });
    if (!bestiaryTab || !equipmentTab) continue;
    if (!isElementVisibleForHotkey(bestiaryTab) || !isElementVisibleForHotkey(equipmentTab)) continue;
    return { bestiaryTab, equipmentTab };
  }

  return { bestiaryTab: null, equipmentTab: null };
}

/** @returns {boolean} true when a tab was switched (so the key is consumed; otherwise Tab keeps normal focus behavior). */
function cycleBestiaryEquipmentTabFromHotkey() {
  const { bestiaryTab, equipmentTab } = findBestiaryEquipmentTabsForCycling();
  const bestiaryButton = bestiaryTab;
  const equipmentButton = equipmentTab;
  if (!bestiaryButton && !equipmentButton) {
    console.warn('[Mod Settings] Cycle Bestiary/Equipment hotkey: visible Bestiary/Arsenal tab pair not found');
    return false;
  }
  const bestiaryActive = isInventorySubtabButtonActive(bestiaryButton);
  const equipmentActive = isInventorySubtabButtonActive(equipmentButton);
  const activeButton = bestiaryActive ? bestiaryButton : equipmentActive ? equipmentButton : bestiaryButton;
  const nextButton = activeButton === bestiaryButton ? equipmentButton : bestiaryButton;
  if (!nextButton) {
    console.warn('[Mod Settings] Cycle Bestiary/Equipment hotkey: next tab button missing');
    return false;
  }
  activateTabButtonFromHotkey(nextButton);
  return true;
}

function activateTabButtonFromHotkey(button) {
  if (!button) return;
  try {
    button.focus?.({ preventScroll: true });
  } catch (error) {
    // Focus is best effort only.
  }

  const pointerPayload = { bubbles: true, cancelable: true, composed: true };
  const mousePayload = { bubbles: true, cancelable: true, composed: true, button: 0 };

  // Some tab implementations react to pointer/mouse down rather than plain click.
  button.dispatchEvent(new PointerEvent('pointerdown', pointerPayload));
  button.dispatchEvent(new MouseEvent('mousedown', mousePayload));
  button.dispatchEvent(new PointerEvent('pointerup', pointerPayload));
  button.dispatchEvent(new MouseEvent('mouseup', mousePayload));
  button.dispatchEvent(new MouseEvent('click', mousePayload));

  if (button.getAttribute('aria-selected') === 'true') return;

  // Keyboard fallback for tab widgets that only switch on key interaction.
  // Keep events non-bubbling so global game hotkeys don't react to synthetic keys.
  button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: false, cancelable: true }));
  button.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: false, cancelable: true }));
  if (button.getAttribute('aria-selected') === 'true') return;

  button.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: false, cancelable: true }));
  button.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: false, cancelable: true }));
}

const BATTLE_MODE_CYCLE_ORDER = ['manual', 'autoplay', 'sandbox'];

function cycleBattleStyleFromHotkey() {
  try {
    const board = globalThis.state?.board;
    const currentMode = board?.getSnapshot?.()?.context?.mode;
    const currentIdx = BATTLE_MODE_CYCLE_ORDER.indexOf(currentMode);
    const nextMode = BATTLE_MODE_CYCLE_ORDER[(currentIdx + 1) % BATTLE_MODE_CYCLE_ORDER.length];
    board?.send?.({ type: 'setPlayMode', mode: nextMode });
  } catch (error) {
    console.warn('[Mod Settings] Cycle battle style hotkey failed:', error);
  }
}

function getMapCycleRoomIdsForHotkey() {
  try {
    const roomsFromDatabase = globalThis.mapsDatabase?.getAllMaps?.();
    const roomsFromState = globalThis.state?.utils?.ROOMS;
    const rooms = Array.isArray(roomsFromDatabase) ? roomsFromDatabase : (Array.isArray(roomsFromState) ? roomsFromState : []);
    return rooms
      .map((room) => room?.id)
      .filter((roomId) => typeof roomId === 'string' && roomId.length > 0);
  } catch (error) {
    console.warn('[Mod Settings] Could not build ordered map list for hotkeys:', error);
    return [];
  }
}

function cycleMapFromHotkey(direction) {
  const roomIds = getMapCycleRoomIdsForHotkey();
  if (roomIds.length === 0) {
    console.warn('[Mod Settings] Map cycle hotkey: no maps available');
    return;
  }
  const currentRoomId = getCurrentRoomIdForHotkey();
  if (!currentRoomId) {
    console.warn('[Mod Settings] Map cycle hotkey: current room id not found');
    return;
  }
  const currentIndex = roomIds.indexOf(currentRoomId);
  if (currentIndex === -1) {
    console.warn('[Mod Settings] Map cycle hotkey: current room is not in ordered map list:', currentRoomId);
    return;
  }
  const step = direction === 'previous' ? -1 : 1;
  const targetIndex = (currentIndex + step + roomIds.length) % roomIds.length;
  const targetRoomId = roomIds[targetIndex];
  if (!targetRoomId || targetRoomId === currentRoomId) return;
  try {
    globalThis.state?.board?.send?.({
      type: 'selectRoomById',
      roomId: targetRoomId
    });
  } catch (error) {
    console.warn(`[Mod Settings] ${direction === 'previous' ? 'Previous' : 'Next'} map hotkey failed:`, error);
  }
}

function goToPreviousMapFromHotkey() {
  cycleMapFromHotkey('previous');
}

function goToNextMapFromHotkey() {
  cycleMapFromHotkey('next');
}

function findBoardControlButtonFromHotkey({
  texts,
  candidateSelector,
  requireManualSibling = false
}) {
  const candidates = document.querySelectorAll(candidateSelector);
  const matches = (button) => {
    if (!button || button.disabled) return false;
    const text = (button.textContent || '').trim().toLowerCase();
    if (!texts.some((t) => text === t || text.includes(t))) return false;
    let node = button.parentElement;
    while (node) {
      if (node.classList && node.classList.contains('sm:order-3')) return true;
      node = node.parentElement;
    }
    if (requireManualSibling) {
      const container = button.parentElement;
      return !!(container && container.querySelector('img[alt="Manual"]'));
    }
    return false;
  };
  for (const button of candidates) {
    if (matches(button)) return button;
  }
  for (const button of document.querySelectorAll('button')) {
    if (matches(button)) return button;
  }
  return null;
}

function findBoardStartButtonFromHotkey() {
  return findBoardControlButtonFromHotkey({
    texts: ['start', 'fight', 'iniciar', 'lutar', 'jogar', 'começar'],
    candidateSelector: 'button[data-full="false"][data-state="closed"]',
    requireManualSibling: true
  });
}

function findBoardSkipButtonFromHotkey() {
  return findBoardControlButtonFromHotkey({
    texts: ['skip', 'pular'],
    candidateSelector: 'button[data-full="false"][data-state="closed"]',
    requireManualSibling: false
  });
}

function findBoardStopButtonFromHotkey() {
  return findBoardControlButtonFromHotkey({
    texts: ['stop', 'parar'],
    candidateSelector: 'button[data-state="closed"]',
    requireManualSibling: false
  });
}

function triggerStartOrSkipFromHotkey() {
  const stopButton = findBoardStopButtonFromHotkey();
  if (stopButton) {
    stopButton.click();
    return;
  }
  const skipButton = findBoardSkipButtonFromHotkey();
  if (skipButton) {
    skipButton.click();
    return;
  }
  const startButton = findBoardStartButtonFromHotkey();
  if (startButton) {
    startButton.click();
    return;
  }
  console.warn('[Mod Settings] Start/Skip hotkey pressed but no matching board button was found');
}

const TURBO_MODE_MOD_NAME = 'Official Mods/Turbo Mode.js';
const BETTER_TELEPORTER_MOD_NAME = 'Super Mods/Better Teleporter.js';
const RUN_TRACKER_MOD_NAME = 'Super Mods/RunTracker.js';
const HUNT_ANALYZER_MOD_NAME = 'Super Mods/Hunt Analyzer.js';
const VIP_LIST_MOD_NAME = 'OT Mods/VIP List.js';
const DEPOT_MANAGER_MOD_NAME = 'Super Mods/Depot Manager.js';
const OT_MOD_REGISTRY_NAMES = [
  'OT Mods/Challenges.js',
  'OT Mods/Quests.js',
  'OT Mods/Guilds.js',
  'OT Mods/VIP List.js'
];
const QUESTS_MOD_NAME = 'OT Mods/Quests.js';

/** @type {((categoryId: string) => void) | null} */
let modSettingsSelectCategoryHandler = null;
/** @type {(() => void) | null} */
let modSettingsFirebaseUploadStateUpdater = null;
/** @type {(() => void) | null} */
let modSettingsModalLayoutCleanup = null;
/** @type {Array<() => void>} */
let modSettingsModalWatchCleanups = [];
/** @type {Array<() => void>} */
let modSettingsModalCoordinationUnsubscribers = [];
/** @type {{ close: () => void, element?: HTMLElement } | null} */
let modSettingsModalInstance = null;

function getLocalModByName(modName) {
  return Array.isArray(window.localMods)
    ? window.localMods.find((mod) => mod && mod.name === modName)
    : null;
}

function isLocalModEnabledInRegistry(modName) {
  return getLocalModByName(modName)?.enabled === true;
}

function isTurboModeModEnabled() {
  return isLocalModEnabledInRegistry(TURBO_MODE_MOD_NAME)
    || !!document.getElementById('turbo-mod-button');
}

function isRunTrackerModEnabled() {
  return isLocalModEnabledInRegistry(RUN_TRACKER_MOD_NAME)
    || (window.RunTrackerAPI && window.RunTrackerAPI._initialized === true);
}

function isHuntAnalyzerModEnabled() {
  return isLocalModEnabledInRegistry(HUNT_ANALYZER_MOD_NAME)
    || !!window.HuntAnalyzerState
    || !!window.HuntAnalyzerAPI;
}

function isVipListModEnabled() {
  return isLocalModEnabledInRegistry(VIP_LIST_MOD_NAME)
    || !!window.VIPList;
}

function isDepotManagerModEnabled() {
  return isLocalModEnabledInRegistry(DEPOT_MANAGER_MOD_NAME)
    || !!window.depotManager;
}

function isQuestsModEnabled() {
  return isLocalModEnabledInRegistry(QUESTS_MOD_NAME)
    || typeof window.resetAllQuests === 'function';
}

function isAnyOtModEnabled() {
  if (OT_MOD_REGISTRY_NAMES.some(isLocalModEnabledInRegistry)) {
    return true;
  }
  return !!(window.Challenges || window.Guilds || window.VIPList || isQuestsModEnabled());
}

function applyModDependentCheckboxRow({ disabledTitle, disabled, warningEl, labelEl, checkboxEl }) {
  if (warningEl) {
    warningEl.hidden = !disabled;
    warningEl.title = disabled ? disabledTitle : '';
    warningEl.style.display = disabled ? 'inline-flex' : 'none';
  }
  if (labelEl) {
    labelEl.style.opacity = disabled ? '0.5' : '1';
    labelEl.style.cursor = disabled ? 'not-allowed' : 'pointer';
    labelEl.title = disabled ? disabledTitle : '';
  }
  if (checkboxEl) {
    checkboxEl.disabled = disabled;
  }
}

function applyModDependentSection({ disabledTitle, disabled, sectionEl, warningEl, controlEls = [] }) {
  if (warningEl) {
    warningEl.hidden = !disabled;
    warningEl.title = disabled ? disabledTitle : '';
    warningEl.style.display = disabled ? 'inline-flex' : 'none';
  }
  if (sectionEl) {
    sectionEl.style.opacity = disabled ? '0.5' : '1';
    sectionEl.title = disabled ? disabledTitle : '';
  }
  for (const controlEl of controlEls) {
    if (!controlEl) continue;
    controlEl.disabled = disabled;
    controlEl.style.pointerEvents = disabled ? 'none' : 'auto';
    controlEl.title = disabled ? disabledTitle : '';
  }
}

const RUN_TRACKER_SETTINGS_DISABLED_TITLE_KEY = 'mods.betterUI.runTrackerSettingsDisabledTitle';
const FIREBASE_RUNS_SETTINGS_DISABLED_TITLE_KEY = 'mods.betterUI.firebaseRunsDisabledTitle';
const BACKUP_RUN_DATA_DISABLED_TITLE_KEY = 'mods.betterUI.backupRunDataDisabledTitle';
const BACKUP_HUNT_DATA_DISABLED_TITLE_KEY = 'mods.betterUI.backupHuntDataDisabledTitle';
const QUESTS_RESET_DISABLED_TITLE_KEY = 'mods.betterUI.questsResetDisabledTitle';

function updateOtModsSettingsAvailability() {
  const disabled = !isQuestsModEnabled();
  applyModDependentSection({
    disabledTitle: t(QUESTS_RESET_DISABLED_TITLE_KEY),
    disabled,
    sectionEl: document.getElementById('ot-mods-quests-section'),
    warningEl: document.getElementById('reset-all-quests-unavailable-warning'),
    controlEls: [document.getElementById('reset-all-quests-btn')]
  });
}

function updateModSettingsMenuVisibility() {
  const leftMenu = document.getElementById('mod-settings-left-menu');
  if (!leftMenu) return;

  const modAvailabilityByCategory = {
    'depot-manager': isDepotManagerModEnabled(),
    'hunt-analyzer': isHuntAnalyzerModEnabled(),
    'vip-list': isVipListModEnabled(),
    'ot-mods': isAnyOtModEnabled()
  };

  let selectedCategory = leftMenu.dataset.selectedCategory || 'creatures';
  let needsReselect = false;

  leftMenu.querySelectorAll('[data-mod-settings-category]').forEach((menuItem) => {
    const categoryId = menuItem.dataset.modSettingsCategory;
    const requiresMod = menuItem.dataset.requiresMod === 'true';
    const available = !requiresMod || modAvailabilityByCategory[categoryId] === true;
    menuItem.hidden = !available;
    // the native `flex` class outranks the [hidden] attribute, so hide explicitly
    menuItem.style.display = available ? '' : 'none';
    if (!available && categoryId === selectedCategory) {
      needsReselect = true;
    }
  });

  if (needsReselect && typeof modSettingsSelectCategoryHandler === 'function') {
    leftMenu.dataset.selectedCategory = 'creatures';
    modSettingsSelectCategoryHandler('creatures');
  }
}

function updateRunTrackerSettingsAvailability() {
  const disabled = !isRunTrackerModEnabled();
  applyModDependentCheckboxRow({
    disabledTitle: t(RUN_TRACKER_SETTINGS_DISABLED_TITLE_KEY),
    disabled,
    warningEl: document.getElementById('run-tracker-unavailable-warning'),
    labelEl: document.getElementById('run-tracker-toggle-label'),
    checkboxEl: document.getElementById('run-tracker-toggle')
  });
}

function updateFirebaseRunsSettingsAvailability() {
  const section = document.getElementById('firebase-runs-settings-section');
  const warning = document.getElementById('firebase-runs-unavailable-warning');
  const disabled = !isRunTrackerModEnabled();
  const controlEls = [
    document.getElementById('firebase-runs-upload-toggle'),
    document.getElementById('auto-upload-runs-toggle'),
    document.getElementById('firebase-runs-password'),
    document.getElementById('upload-runs-btn'),
    document.getElementById('download-runs-btn'),
    document.getElementById('delete-runs-btn'),
    ...(section ? Array.from(section.querySelectorAll('.firebase-upload-region-toggle')) : [])
  ];

  applyModDependentSection({
    disabledTitle: t(FIREBASE_RUNS_SETTINGS_DISABLED_TITLE_KEY),
    disabled,
    sectionEl: section,
    warningEl: warning,
    controlEls
  });

  if (!disabled && typeof modSettingsFirebaseUploadStateUpdater === 'function') {
    modSettingsFirebaseUploadStateUpdater();
  }
}

function updateBackupModExportAvailability() {
  const runTrackerDisabled = !isRunTrackerModEnabled();
  applyModDependentCheckboxRow({
    disabledTitle: t(BACKUP_RUN_DATA_DISABLED_TITLE_KEY),
    disabled: runTrackerDisabled,
    warningEl: document.getElementById('export-run-data-unavailable-warning'),
    labelEl: document.getElementById('export-run-data-label'),
    checkboxEl: document.getElementById('export-run-data')
  });

  const huntAnalyzerDisabled = !isHuntAnalyzerModEnabled();
  applyModDependentCheckboxRow({
    disabledTitle: t(BACKUP_HUNT_DATA_DISABLED_TITLE_KEY),
    disabled: huntAnalyzerDisabled,
    warningEl: document.getElementById('export-hunt-analyzer-unavailable-warning'),
    labelEl: document.getElementById('export-hunt-analyzer-label'),
    checkboxEl: document.getElementById('export-hunt-analyzer')
  });
}

function syncModDependentSettingsAvailability() {
  updateModSettingsMenuVisibility();
  updateReturnToMapHotkeyAvailability();
  updateTurboModeHotkeyAvailability();
  updateTurboSpeedSettingsAvailability();
  updateCyclopediaHotkeyAvailability();
  updateBetterTeleporterHotkeyAvailability();
  updateRunTrackerSettingsAvailability();
  updateFirebaseRunsSettingsAvailability();
  updateBackupModExportAvailability();
  updateOtModsSettingsAvailability();
}

const TURBO_SCRIPT_CONFIG_HASH = 'local_Official Mods/Turbo Mode.js';
const TURBO_DEFAULT_TICK_INTERVAL_MS = 62.5;
const TURBO_SPEED_SETTINGS_DISABLED_TITLE_KEY = 'mods.betterUI.turboSpeedDisabledTitle';

function getTurboSpeedupFactor() {
  if (window.turboMode && typeof window.turboMode.getSpeed === 'function') {
    return Math.max(window.turboMode.getSpeed(), 2);
  }
  return Math.max(window.__turboState?.speedupFactor ?? 5, 2);
}

function setTurboSpeedupFactor(newFactor) {
  const value = Math.max(2, Math.min(10, parseInt(newFactor, 10) || 5));
  if (window.turboMode && typeof window.turboMode.setSpeed === 'function') {
    window.turboMode.setSpeed(value);
    return;
  }
  if (window.__turboState) {
    window.__turboState.speedupFactor = value;
  }
  const speedLabel = document.getElementById('turbo-speed-value');
  if (speedLabel) {
    speedLabel.textContent = `${value}x`;
  }
  if (typeof api !== 'undefined' && api?.service?.updateScriptConfig) {
    api.service.updateScriptConfig(TURBO_SCRIPT_CONFIG_HASH, {
      active: window.__turboState?.active ?? false,
      speedupFactor: value
    });
  }
}

function updateTurboSpeedSettingsAvailability() {
  const section = document.getElementById('turbo-speed-settings-section');
  const warning = document.getElementById('turbo-speed-settings-unavailable-warning');
  const slider = document.getElementById('turbo-speed-slider');
  const disabled = !isTurboModeModEnabled();

  if (warning) {
    warning.hidden = !disabled;
    warning.title = disabled ? t(TURBO_SPEED_SETTINGS_DISABLED_TITLE_KEY) : '';
  }
  if (section) {
    section.style.opacity = disabled ? '0.5' : '1';
    section.title = disabled ? t(TURBO_SPEED_SETTINGS_DISABLED_TITLE_KEY) : '';
  }
  if (slider) {
    slider.disabled = disabled;
    slider.style.pointerEvents = disabled ? 'none' : 'auto';
    slider.title = disabled ? t(TURBO_SPEED_SETTINGS_DISABLED_TITLE_KEY) : '';
  }
}

function triggerToggleTurboModeFromHotkey() {
  if (!isTurboModeModEnabled()) {
    console.warn('[Mod Settings] Turbo Mode toggle hotkey pressed but Turbo Mode mod is disabled');
    return;
  }

  const turboButton = document.getElementById('turbo-mod-button');
  if (turboButton && typeof turboButton.click === 'function' && !turboButton.disabled) {
    turboButton.click();
    return;
  }

  console.warn('[Mod Settings] Turbo Mode toggle hotkey pressed but Turbo Mode button was not available');
}

function isCyclopediaModEnabled() {
  return typeof window.__cyclopediaOpen === 'function'
    || !!document.querySelector('.cyclopedia-header-btn');
}

function openCyclopediaFromHotkey() {
  if (!isCyclopediaModEnabled()) {
    console.warn('[Mod Settings] Cyclopedia hotkey pressed but Cyclopedia mod is disabled');
    return;
  }
  if (typeof window.__cyclopediaOpen === 'function') {
    window.__cyclopediaOpen();
    return;
  }
  const cyclopediaButton = document.querySelector('.cyclopedia-header-btn');
  if (cyclopediaButton && typeof cyclopediaButton.click === 'function' && !cyclopediaButton.disabled) {
    cyclopediaButton.click();
    return;
  }
  console.warn('[Mod Settings] Cyclopedia hotkey pressed but Cyclopedia button was not available');
}

function isBetterTeleporterModEnabled() {
  return isLocalModEnabledInRegistry(BETTER_TELEPORTER_MOD_NAME)
    || typeof window.__betterTeleporterOpen === 'function';
}

function openBetterTeleporterFromHotkey() {
  if (isBetterTeleporterModEnabled()) {
    if (typeof window.__betterTeleporterOpen === 'function') {
      window.__betterTeleporterOpen();
      return;
    }
    console.warn('[Mod Settings] Better Teleporter hotkey pressed but teleporter open handler was not available');
    return;
  }
  openGnomishTeleporterFromHotkey();
}

/** Native board Manual (goto) buttons used by the in-game Gnomish Teleporter. */
function findGnomishTeleporterGotoButtons() {
  const buttons = [];
  const seen = new Set();
  for (const img of document.querySelectorAll('button img[src*="goto.png"][alt="Manual"]')) {
    const btn = img.closest('button');
    if (!btn || btn.closest('[role="dialog"]') || seen.has(btn)) continue;
    seen.add(btn);
    buttons.push(btn);
  }
  return buttons;
}

function openGnomishTeleporterFromHotkey() {
  const buttons = findGnomishTeleporterGotoButtons();
  for (const button of buttons) {
    try {
      button.click();
      return;
    } catch (error) {
      console.warn('[Mod Settings] Gnomish Teleport hotkey: failed to click goto button:', error);
    }
  }
  console.warn('[Mod Settings] Gnomish Teleport hotkey: goto button not found');
}

/**
 * Ordered Setup/Save buttons from the stored-setups bar (same detection as Better Setups.js).
 * @returns {HTMLButtonElement[]}
 */
function findBetterSetupMainActionButtonsInOrder() {
  const setupContainer = document.querySelector('.mb-2.flex.items-center.gap-2');
  if (!setupContainer) return [];
  const out = [];
  for (const btn of setupContainer.querySelectorAll('button')) {
    const label = (btn.textContent || '').trim();
    if (!label.includes('Setup (') && !label.includes('Save (')) continue;
    if (btn.classList.contains('edit-label-btn')) continue;
    out.push(btn);
  }
  return out;
}

function clickBetterSetupSlotFromHotkey(zeroBasedSlotIndex) {
  const buttons = findBetterSetupMainActionButtonsInOrder();
  const btn = buttons[zeroBasedSlotIndex];
  if (!btn) {
    console.warn(
      `[Mod Settings] Setup hotkey slot ${zeroBasedSlotIndex + 1}: no matching button (found ${buttons.length} setup/save button(s))`
    );
    return;
  }
  const setupName = getBetterSetupSlotDisplayName(btn, zeroBasedSlotIndex);
  btn.click();
  showSetupLoadedFromHotkeyToast(setupName);
}

/**
 * Setup Manager map shortcut buttons for non-auto-setup saved setups only.
 * Skips Auto-Setup and any saved setup that matches Auto-setup (those stay on hotkeyAutoSetup / U).
 * @returns {HTMLButtonElement[]}
 */
function findSetupManagerSavedSetupButtonsInOrder() {
  const buttons = document.querySelectorAll('button.setup-manager-map-shortcut-btn');
  const out = [];
  for (const btn of buttons) {
    if ((btn.dataset.setupName || '') === 'Auto-Setup') continue;
    if (btn.dataset.matchesAutoSetup === 'true') continue;
    out.push(btn);
  }
  return out;
}

function clickSetupManagerSlotFromHotkey(zeroBasedSlotIndex) {
  const buttons = findSetupManagerSavedSetupButtonsInOrder();
  const btn = buttons[zeroBasedSlotIndex];
  if (!btn) {
    console.warn(
      `[Mod Settings] Setup Manager hotkey slot ${zeroBasedSlotIndex + 1}: no matching saved setup button (found ${buttons.length})`
    );
    return;
  }
  // Setup Manager's own click handler already toasts "Successfully loaded {name}".
  btn.click();
}

function clickSetupSlotFromHotkey(zeroBasedSlotIndex) {
  if (config.hotkeySetupSource === 'setupManager') {
    clickSetupManagerSlotFromHotkey(zeroBasedSlotIndex);
    return;
  }
  clickBetterSetupSlotFromHotkey(zeroBasedSlotIndex);
}

function escapeHtmlForToast(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getBetterSetupSlotDisplayName(btn, zeroBasedSlotIndex) {
  const label = ((btn && btn.textContent) || '').replace(/\s+/g, ' ').trim();
  const match = label.match(/(?:Setup|Save)\s*\(([^)]*)\)/i);
  if (match) {
    const inner = (match[1] || '').trim();
    if (inner) return inner;
  }
  if (label) return label;
  return `Setup ${zeroBasedSlotIndex + 1}`;
}

function showSetupLoadedFromHotkeyToast(setupName) {
  const name = String(setupName || '').trim();
  if (!name) return;
  try {
    createToast({
      message: `<span class="text-valid">${tReplace('mods.betterUI.hotkeySetupLoaded', {
        name: escapeHtmlForToast(name)
      })}</span>`,
      type: 'success',
      duration: 3000
    });
  } catch (error) {
    console.warn('[Mod Settings] Could not show setup loaded toast:', error);
  }
}

/**
 * Find the game Auto-setup button (same detection as Stamina Optimizer's findAutoSetupButton).
 * @returns {HTMLButtonElement|null}
 */
function findAutoSetupButtonFromHotkey() {
  const autoSetupTexts = [
    t('common.autoSetup'),
    t('common.autoSetup'),
    t('common.autoSetup'),
    'Auto-setup',
    'Auto setup',
    'Autosetup',
    'Autoconfigurar'
  ]
    .filter((text) => typeof text === 'string' && text.trim() && !text.includes('.'))
    .map((text) => text.trim().toLowerCase());

  for (const button of document.querySelectorAll('button')) {
    const buttonText = (button.textContent || '').trim();
    const normalizedText = buttonText.toLowerCase();
    const hasAutoSetupText = autoSetupTexts.some((candidate) => normalizedText.includes(candidate));
    const hasWandIcon = !!button.querySelector('svg.lucide-wand-sparkles');
    if (hasAutoSetupText || (hasWandIcon && normalizedText.includes('auto'))) {
      return button;
    }
  }
  return null;
}

function clickAutoSetupFromHotkey() {
  const btn = findAutoSetupButtonFromHotkey();
  if (!btn) {
    console.warn('[Mod Settings] Auto-setup hotkey pressed but Auto-setup button was not found');
    return;
  }
  btn.click();
  showSetupLoadedFromHotkeyToast(t('common.autoSetup'));
}

/**
 * General navigation hotkeys: single source for English UI order, `config` keys, modal capture button IDs, and keydown dispatch.
 */
const NAV_HOTKEY_ENTRIES = [
  {
    configKey: 'hotkeyOpenArsenal',
    captureId: 'hotkey-open-arsenal-capture-btn',
    resetId: 'hotkey-open-arsenal-reset-btn',
    labelKey: 'mods.betterUI.hotkeyLabelArsenal',
    initialDisplay: 'A',
    open: openArsenalFromHotkey
  },
  {
    configKey: 'hotkeyOpenBestiary',
    captureId: 'hotkey-open-bestiary-capture-btn',
    resetId: 'hotkey-open-bestiary-reset-btn',
    labelKey: 'mods.betterUI.hotkeyLabelBestiary',
    initialDisplay: 'B',
    open: openBestiaryFromHotkey
  },
  {
    configKey: 'hotkeyOpenCodex',
    captureId: 'hotkey-open-codex-capture-btn',
    resetId: 'hotkey-open-codex-reset-btn',
    labelKey: 'mods.betterUI.hotkeyLabelCodex',
    initialDisplay: '1',
    open: openCodexFromHotkey
  },
  {
    configKey: 'hotkeyOpenDaycare',
    captureId: 'hotkey-open-daycare-capture-btn',
    resetId: 'hotkey-open-daycare-reset-btn',
    labelKey: 'mods.betterUI.hotkeyLabelDaycare',
    initialDisplay: 'D',
    open: openDaycareFromHotkey
  },
  {
    configKey: 'hotkeyOpenDragonPlant',
    captureId: 'hotkey-open-dragon-plant-capture-btn',
    resetId: 'hotkey-open-dragon-plant-reset-btn',
    labelKey: 'mods.betterUI.hotkeyLabelDragonPlant',
    initialDisplay: 'L',
    open: openDragonPlantFromHotkey
  },
  {
    configKey: 'hotkeyOpenDrMephistopheles',
    captureId: 'hotkey-open-dr-mephistopheles-capture-btn',
    resetId: 'hotkey-open-dr-mephistopheles-reset-btn',
    labelKey: 'mods.betterUI.hotkeyLabelDrMephistopheles',
    initialDisplay: 'E',
    open: openDrMephistophelesFromHotkey
  },
  {
    configKey: 'hotkeyOpenForge',
    captureId: 'hotkey-open-forge-capture-btn',
    resetId: 'hotkey-open-forge-reset-btn',
    labelKey: 'mods.betterUI.hotkeyLabelForge',
    initialDisplay: 'F',
    open: openForgeFromHotkey
  },
  {
    configKey: 'hotkeyOpenHygenie',
    captureId: 'hotkey-open-hygenie-capture-btn',
    resetId: 'hotkey-open-hygenie-reset-btn',
    labelKey: 'mods.betterUI.hotkeyLabelHygenie',
    initialDisplay: 'H',
    open: openHygenieFromHotkey
  },
  {
    configKey: 'hotkeyOpenInventory',
    captureId: 'hotkey-open-inventory-capture-btn',
    resetId: 'hotkey-open-inventory-reset-btn',
    labelKey: 'mods.betterUI.hotkeyLabelOpenInventory',
    initialDisplay: 'I',
    open: openInventoryFromHotkey
  },
  {
    configKey: 'hotkeyOpenMonsterSqueezer',
    captureId: 'hotkey-open-monster-squeezer-capture-btn',
    resetId: 'hotkey-open-monster-squeezer-reset-btn',
    labelKey: 'mods.betterUI.hotkeyLabelMonsterSqueezer',
    initialDisplay: 'X',
    open: openMonsterSqueezerFromHotkey
  },
  {
    configKey: 'hotkeyOpenMonstrousCauldron',
    captureId: 'hotkey-open-monstrous-cauldron-capture-btn',
    resetId: 'hotkey-open-monstrous-cauldron-reset-btn',
    labelKey: 'mods.betterUI.hotkeyLabelMonstrousCauldron',
    initialDisplay: 'O',
    open: openMonstrousCauldronFromHotkey
  },
  {
    configKey: 'hotkeyOpenMountainFortress',
    captureId: 'hotkey-open-mountain-fortress-capture-btn',
    resetId: 'hotkey-open-mountain-fortress-reset-btn',
    labelKey: 'mods.betterUI.hotkeyLabelMountainFortress',
    initialDisplay: 'M',
    open: openMountainFortressFromHotkey
  },
  {
    configKey: 'hotkeyOpenPawAndFurSociety',
    captureId: 'hotkey-open-paw-and-fur-society-capture-btn',
    resetId: 'hotkey-open-paw-and-fur-society-reset-btn',
    labelKey: 'mods.betterUI.hotkeyLabelPawAndFurSociety',
    initialDisplay: 'W',
    open: openPawAndFurSocietyFromHotkey
  },
  {
    configKey: 'hotkeyOpenQuestLog',
    captureId: 'hotkey-open-quest-log-capture-btn',
    resetId: 'hotkey-open-quest-log-reset-btn',
    labelKey: 'mods.betterUI.hotkeyLabelOpenQuestLog',
    initialDisplay: 'Q',
    open: openQuestLogFromHotkey
  },
  {
    configKey: 'hotkeyOpenRunes',
    captureId: 'hotkey-open-runes-capture-btn',
    resetId: 'hotkey-open-runes-reset-btn',
    labelKey: 'mods.betterUI.hotkeyLabelRunes',
    initialDisplay: 'N',
    open: openRunesFromHotkey
  },
  {
    configKey: 'hotkeyOpenStore',
    captureId: 'hotkey-open-store-capture-btn',
    resetId: 'hotkey-open-store-reset-btn',
    labelKey: 'mods.betterUI.hotkeyLabelOpenStore',
    initialDisplay: 'S',
    open: openStoreFromHotkey
  },
  {
    configKey: 'hotkeyOpenTrophyRoom',
    captureId: 'hotkey-open-trophy-room-capture-btn',
    resetId: 'hotkey-open-trophy-room-reset-btn',
    labelKey: 'mods.betterUI.hotkeyLabelTrophyRoom',
    initialDisplay: 'T',
    open: openTrophyRoomFromHotkey
  }
];

const NAV_HOTKEY_BINDING_KEYS = NAV_HOTKEY_ENTRIES.map((e) => e.configKey);
const HOTKEY_ALLOWLIST_DURING_BATTLE_KEYS = [
  ...NAV_HOTKEY_BINDING_KEYS,
  'hotkeyCycleBestiaryEquipmentTab',
  'hotkeyStartOrSkip',
  'hotkeyToggleTurboMode'
];
const NAV_HOTKEY_UI_ROWS = NAV_HOTKEY_ENTRIES.map(({ configKey, captureId, resetId, labelKey, initialDisplay }) => ({
  configKey,
  captureId,
  resetId,
  labelKey,
  initialDisplay,
  displayFallback: ''
}));

const MODAL_HOTKEY_WHITELIST = Object.freeze([
  {
    modPath: 'mods/Super Mods/Better Analytics.js',
    isActive: () => {
      // Better Analytics piggybacks on the Impact Analyzer open panel.
      return Boolean(document.querySelector('div[data-state="open"] button[aria-controls*="ally"]'));
    }
  }
]);

function isHotkeyAllowlistedDuringBattle(pressedId) {
  if (!pressedId) return false;
  for (const configKey of HOTKEY_ALLOWLIST_DURING_BATTLE_KEYS) {
    const boundId = sanitizeStoredHotkey(config[configKey], '');
    if (boundId && pressedId === boundId) return true;
  }
  return false;
}

function isAnyModalOpenForHotkeyBlocking() {
  const candidates = document.querySelectorAll(
    [
      '[role="dialog"][data-state="open"]',
      '[role="alertdialog"][data-state="open"]',
      '.modal[data-state="open"]',
      '.modal-overlay',
      '.modal-bg'
    ].join(', ')
  );
  for (const node of candidates) {
    if (!node || !(node instanceof Element)) continue;
    const style = window.getComputedStyle(node);
    if (style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0') {
      return true;
    }
  }
  return false;
}

function isWhitelistedModalContextActive() {
  for (const entry of MODAL_HOTKEY_WHITELIST) {
    try {
      if (typeof entry?.isActive === 'function' && entry.isActive() === true) {
        return true;
      }
    } catch (error) {
      console.warn('[Mod Settings] Modal whitelist check failed for', entry?.modPath || 'unknown mod', error);
    }
  }
  return false;
}

/**
 * True while the Map Editor (OT_Mods/Map_Editor.js) is open — panel, sandbox test, or a
 * loaded custom-map DOM session. The editor binds its own battlefield hotkeys, so all
 * Mod Settings hotkeys must stand down for the duration.
 */
function isMapEditorOpenForHotkeyBlocking() {
  try {
    if (typeof window.MapEditor?.isOpen === 'function' && window.MapEditor.isOpen() === true) {
      return true;
    }
  } catch (_) {
    // fall through to the DOM check
  }
  const panel = document.getElementById('map-editor-panel');
  if (!panel) return false;
  try {
    return window.getComputedStyle(panel).display !== 'none';
  } catch (_) {
    return true;
  }
}

/**
 * An arrow key bound to a hotkey must never also drive the control that still has focus
 * (e.g. the floor changer after a mouse click, which would change floor and reset the board).
 * Blur that control and swallow the native arrow behaviour; the hotkey handlers run as usual.
 */
function lockArrowHotkeyFromFocusedControl(event, pressedId) {
  if (!pressedId.startsWith('arrow')) return;
  const bound = Object.keys(config).some(
    (key) => key.startsWith('hotkey') && sanitizeStoredHotkey(config[key], '') === pressedId
  );
  if (!bound) return;
  const target = event.target;
  if (!(target instanceof Element) || target === document.body || target === document.documentElement) return;
  event.preventDefault();
  event.stopPropagation();
  if (typeof target.blur === 'function') target.blur();
}

function handleGlobalHotkeys(event) {
  if (!event || event.repeat) return;
  // Ignore synthetic keyboard events dispatched by mods/scripts.
  // This prevents tab-activation fallback key events from re-triggering global hotkeys.
  if (event.isTrusted === false) return;
  if (!config.enableHotkeys) return;
  if (hotkeysState.hotkeyCaptureMode !== null) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (isTypingIntoInput(event.target)) return;
  if (isAnyModalOpenForHotkeyBlocking() && !isWhitelistedModalContextActive()) return;
  // The Map Editor owns the keyboard while it is open (tile nav, PageUp/PageDown floor
  // moves, Delete) — every Mod Settings hotkey would collide, and this listener runs
  // first on window-capture and would stopPropagation() the key before the editor sees
  // it. Bail out entirely so the editor's own handler gets the event.
  if (isMapEditorOpenForHotkeyBlocking()) return;

  const pressedId = normalizeHotkeyIdentifierFromKey(event.key);
  if (!pressedId) return;
  lockArrowHotkeyFromFocusedControl(event, pressedId);
  if (isBattleActiveForHotkeys() && !isHotkeyAllowlistedDuringBattle(pressedId)) return;

  for (const { configKey, open } of NAV_HOTKEY_ENTRIES) {
    const boundId = sanitizeStoredHotkey(config[configKey], '');
    if (boundId && pressedId === boundId) {
      event.preventDefault();
      event.stopPropagation();
      open();
      return;
    }
  }
  const returnMapId = sanitizeStoredHotkey(config.hotkeyReturnToMap, '');
  if (returnMapId && pressedId === returnMapId) {
    // Shift+key = next map; it does not depend on the Last Visited Map button.
    if (event.shiftKey) {
      event.preventDefault();
      event.stopPropagation();
      goToNextMapFromHotkey();
      return;
    }
    if (!config.showLastVisitedMapButton) return;
    event.preventDefault();
    event.stopPropagation();
    triggerReturnToMapFromHotkey();
    return;
  }
  // Floor and tab-cycle keys (PageUp/PageDown/Tab by default) have native meanings: only consume them when they acted.
  const floorUpId = sanitizeStoredHotkey(config.hotkeyFloorUp, '');
  if (floorUpId && pressedId === floorUpId) {
    if (changeFloorFromHotkey(1)) {
      event.preventDefault();
      event.stopPropagation();
    }
    return;
  }
  const floorDownId = sanitizeStoredHotkey(config.hotkeyFloorDown, '');
  if (floorDownId && pressedId === floorDownId) {
    if (changeFloorFromHotkey(-1)) {
      event.preventDefault();
      event.stopPropagation();
    }
    return;
  }
  const cycleBestiaryEquipmentId = sanitizeStoredHotkey(config.hotkeyCycleBestiaryEquipmentTab, '');
  if (cycleBestiaryEquipmentId && pressedId === cycleBestiaryEquipmentId) {
    if (cycleBestiaryEquipmentTabFromHotkey()) {
      event.preventDefault();
      event.stopPropagation();
    }
    return;
  }
  const resetCurrentMapId = sanitizeStoredHotkey(config.hotkeyResetCurrentMapDefault, '');
  if (resetCurrentMapId && pressedId === resetCurrentMapId) {
    event.preventDefault();
    event.stopPropagation();
    resetCurrentMapToDefaultFromHotkey();
    return;
  }
  const cycleBattleStyleId = sanitizeStoredHotkey(config.hotkeyCycleBattleStyle, '');
  if (cycleBattleStyleId && pressedId === cycleBattleStyleId) {
    event.preventDefault();
    event.stopPropagation();
    cycleBattleStyleFromHotkey();
    return;
  }
  const previousMapId = sanitizeStoredHotkey(config.hotkeyPreviousMap, '');
  if (previousMapId && pressedId === previousMapId) {
    event.preventDefault();
    event.stopPropagation();
    goToPreviousMapFromHotkey();
    return;
  }
  const nextMapId = sanitizeStoredHotkey(config.hotkeyNextMap, '');
  if (nextMapId && pressedId === nextMapId) {
    event.preventDefault();
    event.stopPropagation();
    goToNextMapFromHotkey();
    return;
  }
  const startOrSkipId = sanitizeStoredHotkey(config.hotkeyStartOrSkip, '');
  if (startOrSkipId && pressedId === startOrSkipId) {
    event.preventDefault();
    event.stopPropagation();
    triggerStartOrSkipFromHotkey();
    return;
  }
  const toggleTurboModeId = sanitizeStoredHotkey(config.hotkeyToggleTurboMode, '');
  if (toggleTurboModeId && pressedId === toggleTurboModeId) {
    event.preventDefault();
    event.stopPropagation();
    triggerToggleTurboModeFromHotkey();
    return;
  }
  const openCyclopediaId = sanitizeStoredHotkey(config.hotkeyOpenCyclopedia, '');
  if (openCyclopediaId && pressedId === openCyclopediaId) {
    event.preventDefault();
    event.stopPropagation();
    openCyclopediaFromHotkey();
    return;
  }
  const openBetterTeleporterId = sanitizeStoredHotkey(config.hotkeyOpenBetterTeleporter, '');
  if (openBetterTeleporterId && pressedId === openBetterTeleporterId) {
    event.preventDefault();
    event.stopPropagation();
    openBetterTeleporterFromHotkey();
    return;
  }
  const autoSetupId = sanitizeStoredHotkey(config.hotkeyAutoSetup, '');
  if (autoSetupId && pressedId === autoSetupId) {
    event.preventDefault();
    event.stopPropagation();
    clickAutoSetupFromHotkey();
    return;
  }
  for (let i = 0; i < 8; i++) {
    const setupCfgKey = `hotkeySetupSlot${i + 1}`;
    const setupKeyId = sanitizeStoredHotkey(config[setupCfgKey], '');
    if (setupKeyId && pressedId === setupKeyId) {
      event.preventDefault();
      event.stopPropagation();
      clickSetupSlotFromHotkey(i);
      return;
    }
  }
}

function initHotkeys() {
  dedupeHotkeyBindings();
  if (hotkeysState.keydownListener) {
    window.removeEventListener('keydown', hotkeysState.keydownListener, true);
  }

  hotkeysState.keydownListener = handleGlobalHotkeys;
  window.addEventListener('keydown', hotkeysState.keydownListener, true);
}

function cleanupHotkeys() {
  if (typeof hotkeysState.detachHotkeyCapture === 'function') {
    hotkeysState.detachHotkeyCapture();
  }
  if (!hotkeysState.keydownListener) return;
  window.removeEventListener('keydown', hotkeysState.keydownListener, true);
  hotkeysState.keydownListener = null;
}

const HOTKEY_CAPTURE_IDLE_CLASS =
  'focus-style-visible hotkey-capture-btn pixel-font-14 flex shrink-0 cursor-pointer items-center justify-center tracking-wide text-whiteRegular frame-1 surface-regular px-2 py-0.5 pb-[3px]';
const HOTKEY_CAPTURE_ACTIVE_CLASS =
  'focus-style-visible hotkey-capture-btn pixel-font-14 flex shrink-0 cursor-pointer items-center justify-center tracking-wide text-whiteExp frame-pressed-1 surface-regular px-2 py-0.5 pb-[3px]';
const HOTKEY_RESET_BUTTON_CLASS =
  'focus-style-visible hotkey-reset-btn pixel-font-14 frame-1 active:frame-pressed-1 surface-regular px-2 py-0.5 pb-[3px] text-whiteRegular';
const RETURN_TO_MAP_HOTKEY_DISABLED_TITLE_KEY = 'mods.betterUI.returnToMapHotkeyDisabledTitle';
const TURBO_MODE_HOTKEY_DISABLED_TITLE_KEY = 'mods.betterUI.turboHotkeyDisabledTitle';
const CYCLOPEDIA_HOTKEY_DISABLED_TITLE_KEY = 'mods.betterUI.cyclopediaHotkeyDisabledTitle';

const HOTKEY_BATTLE_UI_ROWS = [
  {
    configKey: 'hotkeyFloorUp',
    captureId: 'hotkey-floor-up-capture-btn',
    resetId: 'hotkey-floor-up-reset-btn',
    displayFallback: '',
    labelText: 'Floor up',
    labelKey: 'mods.betterUI.hotkeyLabelFloorUp',
    initialDisplay: 'PageUp',
    marginTop: true
  },
  {
    configKey: 'hotkeyFloorDown',
    captureId: 'hotkey-floor-down-capture-btn',
    resetId: 'hotkey-floor-down-reset-btn',
    displayFallback: '',
    labelText: 'Floor down',
    labelKey: 'mods.betterUI.hotkeyLabelFloorDown',
    initialDisplay: 'PageDown',
    marginTop: true
  },
  {
    configKey: 'hotkeyCycleBestiaryEquipmentTab',
    captureId: 'hotkey-cycle-bestiary-equipment-capture-btn',
    resetId: 'hotkey-cycle-bestiary-equipment-reset-btn',
    displayFallback: '',
    labelText: 'Cycle Bestiary/Equipment tab',
    labelKey: 'mods.betterUI.hotkeyLabelCycleBestiaryTab',
    initialDisplay: 'Tab',
    marginTop: true
  },
  {
    configKey: 'hotkeyCycleBattleStyle',
    captureId: 'hotkey-cycle-battle-style-capture-btn',
    resetId: 'hotkey-cycle-battle-style-reset-btn',
    displayFallback: '',
    labelText: 'Cycle battle style',
    labelKey: 'mods.betterUI.hotkeyLabelCycleBattleStyle',
    initialDisplay: 'V',
    marginTop: true
  },
  {
    configKey: 'hotkeyPreviousMap',
    captureId: 'hotkey-previous-map-capture-btn',
    resetId: 'hotkey-previous-map-reset-btn',
    displayFallback: '',
    labelText: 'Previous map',
    labelKey: 'mods.betterUI.hotkeyLabelPreviousMap',
    initialDisplay: 'J',
    marginTop: true
  },
  {
    configKey: 'hotkeyNextMap',
    captureId: 'hotkey-next-map-capture-btn',
    resetId: 'hotkey-next-map-reset-btn',
    displayFallback: '',
    labelText: 'Next map',
    labelKey: 'mods.betterUI.hotkeyLabelNextMap',
    initialDisplay: 'K',
    marginTop: true
  },
  {
    configKey: 'hotkeyStartOrSkip',
    captureId: 'hotkey-start-or-skip-capture-btn',
    resetId: 'hotkey-start-or-skip-reset-btn',
    displayFallback: '',
    labelText: 'Start/Skip button',
    labelKey: 'mods.betterUI.hotkeyLabelStartSkip',
    initialDisplay: 'Z',
    marginTop: true
  },
  {
    configKey: 'hotkeyResetCurrentMapDefault',
    captureId: 'hotkey-reset-current-map-capture-btn',
    resetId: 'hotkey-reset-current-map-reset-btn',
    displayFallback: '',
    labelKey: 'mods.betterUI.hotkeyLabelResetCurrentMapDefault',
    initialDisplay: 'R',
    marginTop: true
  }
];

const HOTKEY_MODS_GATED_UI_ROWS = [
  {
    configKey: 'hotkeyReturnToMap',
    captureId: 'hotkey-return-to-map-capture-btn',
    resetId: 'hotkey-return-to-map-reset-btn',
    displayFallback: '',
    initialDisplay: 'G',
    marginTop: false,
    rowId: 'hotkey-return-to-map-row',
    labelId: 'hotkey-return-to-map-label'
  },
  {
    configKey: 'hotkeyToggleTurboMode',
    captureId: 'hotkey-toggle-turbo-mode-capture-btn',
    resetId: 'hotkey-toggle-turbo-mode-reset-btn',
    displayFallback: '',
    initialDisplay: 'Y',
    marginTop: true,
    rowId: 'hotkey-toggle-turbo-mode-row',
    labelId: 'hotkey-toggle-turbo-mode-label'
  },
  {
    configKey: 'hotkeyOpenCyclopedia',
    captureId: 'hotkey-open-cyclopedia-capture-btn',
    resetId: 'hotkey-open-cyclopedia-reset-btn',
    displayFallback: '',
    initialDisplay: 'C',
    marginTop: true,
    rowId: 'hotkey-open-cyclopedia-row',
    labelId: 'hotkey-open-cyclopedia-label'
  },
  {
    configKey: 'hotkeyOpenBetterTeleporter',
    captureId: 'hotkey-open-better-teleporter-capture-btn',
    resetId: 'hotkey-open-better-teleporter-reset-btn',
    displayFallback: '',
    initialDisplay: 'P',
    marginTop: true,
    rowId: 'hotkey-open-better-teleporter-row',
    labelId: 'hotkey-open-better-teleporter-label'
  }
];

function getModsGatedHotkeyLabelHtml(row) {
  switch (row.configKey) {
    case 'hotkeyReturnToMap':
      return `
                  <span id="hotkey-return-to-map-unavailable-warning" hidden style="cursor: help; margin-right: 6px; color: #f0c36d; font-size: 12px; display: inline-flex; align-items: center; justify-content: center; line-height: 1;">${window.BANativeIcon.html('exclamationmark', 14)}</span>
                  ${t('mods.betterUI.hotkeyLabelReturnToMap')}
                  <span style="cursor: help; margin-left: 6px; color: #ffffff; font-size: 10px; display: inline-flex; align-items: center; justify-content: center; width: 12px; height: 12px; border: 1px solid #ffffff; border-radius: 50%; line-height: 1;" title="${t('mods.betterUI.hotkeyReturnToMapShiftHint')}">i</span>
                `;
    case 'hotkeyToggleTurboMode':
      return `
                  <span id="hotkey-toggle-turbo-mode-unavailable-warning" hidden style="cursor: help; margin-right: 6px; color: #f0c36d; font-size: 12px; display: inline-flex; align-items: center; justify-content: center; line-height: 1;">${window.BANativeIcon.html('exclamationmark', 14)}</span>
                  ${t('mods.betterUI.hotkeyLabelToggleTurbo')}
                `;
    case 'hotkeyOpenCyclopedia':
      return `
                  <span id="hotkey-open-cyclopedia-unavailable-warning" hidden style="cursor: help; margin-right: 6px; color: #f0c36d; font-size: 12px; display: inline-flex; align-items: center; justify-content: center; line-height: 1;">${window.BANativeIcon.html('exclamationmark', 14)}</span>
                  ${t('mods.betterUI.hotkeyLabelCyclopedia')}
                `;
    case 'hotkeyOpenBetterTeleporter':
      return `
                  <span id="hotkey-open-better-teleporter-unavailable-warning" hidden style="cursor: help; margin-right: 6px; color: #f0c36d; font-size: 12px; display: inline-flex; align-items: center; justify-content: center; line-height: 1;">${window.BANativeIcon.html('exclamationmark', 14)}</span>
                  <span id="hotkey-open-better-teleporter-name">${t('mods.betterUI.hotkeyLabelBetterTeleporter')}</span>
                `;
    default:
      return '';
  }
}

const MODS_HOTKEY_UI_ROWS = HOTKEY_BATTLE_UI_ROWS.concat(HOTKEY_MODS_GATED_UI_ROWS);

const SETUP_HOTKEY_UI_ROWS = [
  { configKey: 'hotkeyAutoSetup', captureId: 'hotkey-auto-setup-capture-btn', resetId: 'hotkey-auto-setup-reset-btn', displayFallback: '' },
  { configKey: 'hotkeySetupSlot1', captureId: 'hotkey-setup-slot-1-capture-btn', resetId: 'hotkey-setup-slot-1-reset-btn', displayFallback: '' },
  { configKey: 'hotkeySetupSlot2', captureId: 'hotkey-setup-slot-2-capture-btn', resetId: 'hotkey-setup-slot-2-reset-btn', displayFallback: '' },
  { configKey: 'hotkeySetupSlot3', captureId: 'hotkey-setup-slot-3-capture-btn', resetId: 'hotkey-setup-slot-3-reset-btn', displayFallback: '' },
  { configKey: 'hotkeySetupSlot4', captureId: 'hotkey-setup-slot-4-capture-btn', resetId: 'hotkey-setup-slot-4-reset-btn', displayFallback: '' },
  { configKey: 'hotkeySetupSlot5', captureId: 'hotkey-setup-slot-5-capture-btn', resetId: 'hotkey-setup-slot-5-reset-btn', displayFallback: '' },
  { configKey: 'hotkeySetupSlot6', captureId: 'hotkey-setup-slot-6-capture-btn', resetId: 'hotkey-setup-slot-6-reset-btn', displayFallback: '' },
  { configKey: 'hotkeySetupSlot7', captureId: 'hotkey-setup-slot-7-capture-btn', resetId: 'hotkey-setup-slot-7-reset-btn', displayFallback: '' },
  { configKey: 'hotkeySetupSlot8', captureId: 'hotkey-setup-slot-8-capture-btn', resetId: 'hotkey-setup-slot-8-reset-btn', displayFallback: '' }
];

const MODS_HOTKEY_BINDING_KEYS = MODS_HOTKEY_UI_ROWS.map((r) => r.configKey);
const SETUP_HOTKEY_BINDING_KEYS = SETUP_HOTKEY_UI_ROWS.map((r) => r.configKey);
const ALL_HOTKEY_BINDING_KEYS = NAV_HOTKEY_BINDING_KEYS.concat(MODS_HOTKEY_BINDING_KEYS).concat(SETUP_HOTKEY_BINDING_KEYS);

const ALL_HOTKEY_UI_ROWS = NAV_HOTKEY_UI_ROWS.concat(MODS_HOTKEY_UI_ROWS).concat(SETUP_HOTKEY_UI_ROWS);

function hotkeyConfigRowHtml({
  captureId,
  resetId,
  labelHtml,
  initialDisplay,
  rowClass = 'hotkey-inventory-row',
  rowId,
  rowStyle,
  labelStyle,
  marginTop = true,
  labelId
}) {
  const margin = marginTop ? ' margin-top: 12px;' : '';
  const idAttr = rowId ? ` id="${rowId}"` : '';
  const labelAttrs = labelId ? ` id="${labelId}"` : '';
  return `
            <div${idAttr} class="${rowClass}" style="${rowStyle}${margin}">
              <span${labelAttrs} style="${labelStyle}">${labelHtml}</span>
              <button type="button" id="${captureId}" title="${t('mods.betterUI.hotkeyCaptureTitle')}" style="pointer-events: auto;">
                ${initialDisplay}
              </button>
              <button type="button" id="${resetId}" style="pointer-events: auto;">
                ${t('common.reset')}
              </button>
            </div>`;
}

function bindAllHotkeyUiRowsInModal(content, rows = ALL_HOTKEY_UI_ROWS) {
  for (const row of rows) {
    bindHotkeyConfigRowInModal(
      content.querySelector(`#${row.captureId}`),
      content.querySelector(`#${row.resetId}`),
      row.configKey,
      defaultConfig[row.configKey] ?? '',
      row.displayFallback ?? ''
    );
  }
}

function effectiveNavHotkeyBinding(configKey) {
  return sanitizeStoredHotkey(config[configKey], '');
}

/** Clears the same key from other hotkey rows (nav + mods + setups) so only one row owns it. Returns the cleared config keys. */
function clearConflictingNavHotkeys(boundId, exceptConfigKey) {
  const cleared = [];
  if (!boundId) return cleared;
  for (const k of ALL_HOTKEY_BINDING_KEYS) {
    if (k === exceptConfigKey) continue;
    if (effectiveNavHotkeyBinding(k) === boundId) {
      config[k] = '';
      cleared.push(k);
    }
  }
  return cleared;
}

const HOTKEY_ROW_LABEL_KEYS = {
  hotkeyReturnToMap: 'mods.betterUI.hotkeyLabelReturnToMap',
  hotkeyToggleTurboMode: 'mods.betterUI.hotkeyLabelToggleTurbo',
  hotkeyOpenCyclopedia: 'mods.betterUI.hotkeyLabelCyclopedia',
  hotkeyOpenBetterTeleporter: 'mods.betterUI.hotkeyLabelBetterTeleporter',
  hotkeyAutoSetup: 'common.autoSetup'
};

function getHotkeyRowLabelText(configKey) {
  const row = ALL_HOTKEY_UI_ROWS.find((r) => r.configKey === configKey);
  const labelKey = row?.labelKey || HOTKEY_ROW_LABEL_KEYS[configKey];
  if (labelKey) return t(labelKey);
  const slot = /^hotkeySetupSlot(\d+)$/.exec(configKey);
  return slot ? t('mods.betterUI.hotkeySetupLabel').replace('{n}', slot[1]) : configKey;
}

/** Toast telling the player which hotkey rows lost their key to a new binding. */
function notifyHotkeysMoved(boundId, clearedConfigKeys) {
  if (!clearedConfigKeys.length) return;
  try {
    const key = formatHotkeyForDisplay(boundId, '');
    for (const k of clearedConfigKeys) {
      createToast({
        message: escapeHtmlForToast(
          tReplace('mods.betterUI.hotkeyMovedFrom', { key, name: getHotkeyRowLabelText(k) })
        ),
        type: 'info',
        duration: 3000
      });
    }
  } catch (error) {
    console.warn('[Mod Settings] Could not show hotkey moved toast:', error);
  }
}

/**
 * Startup pass: if two rows hold the same key (e.g. a new default colliding with a custom binding),
 * keep the customised one (else the first) and clear the rest, so dispatch order never decides silently.
 */
function dedupeHotkeyBindings() {
  const owners = new Map();
  let changed = false;
  for (const k of ALL_HOTKEY_BINDING_KEYS) {
    const id = effectiveNavHotkeyBinding(k);
    if (!id) continue;
    const prev = owners.get(id);
    if (prev === undefined) {
      owners.set(id, k);
      continue;
    }
    const prevIsDefault = effectiveNavHotkeyBinding(prev) === sanitizeStoredHotkey(defaultConfig[prev], '');
    const loser = prevIsDefault && effectiveNavHotkeyBinding(k) !== sanitizeStoredHotkey(defaultConfig[k], '') ? prev : k;
    config[loser] = '';
    if (loser === prev) owners.set(id, k);
    changed = true;
  }
  if (changed) saveConfig();
}

function clearHotkeyCaptureForcedSize(captureButton) {
  if (!captureButton) return;
  ['width', 'height', 'min-width', 'max-width', 'min-height', 'max-height'].forEach((prop) => {
    captureButton.style.removeProperty(prop);
  });
}

function sizeHotkeyCaptureToResetButton(captureButton, resetButton) {
  if (!captureButton || !resetButton) return;
  const r = resetButton.getBoundingClientRect();
  // While #hotkeys-bindings-container is [hidden], layout is suppressed and rect is ~0; Math.max(1,0) locked 1×1px buttons.
  if (r.width < 4 || r.height < 4) {
    clearHotkeyCaptureForcedSize(captureButton);
    return;
  }
  const w = Math.round(r.width);
  const h = Math.round(r.height);
  const wPx = `${w}px`;
  const hPx = `${h}px`;
  captureButton.style.setProperty('width', wPx, 'important');
  captureButton.style.setProperty('height', hPx, 'important');
  captureButton.style.setProperty('min-width', wPx, 'important');
  captureButton.style.setProperty('max-width', wPx, 'important');
  captureButton.style.setProperty('min-height', hPx, 'important');
  captureButton.style.setProperty('max-height', hPx, 'important');
  captureButton.style.setProperty('box-sizing', 'border-box', 'important');
  captureButton.style.setProperty('flex-shrink', '0', 'important');
}

function updateHotkeyRowAvailability({
  labelId,
  warningId,
  captureId,
  resetId,
  disabled,
  disabledTitle
}) {
  const label = document.getElementById(labelId);
  const warning = document.getElementById(warningId);
  const captureButton = document.getElementById(captureId);
  const resetButton = document.getElementById(resetId);

  if (label) {
    label.style.color = disabled ? '#888' : '#ccc';
    label.title = disabled ? disabledTitle : '';
  }
  if (warning) {
    warning.hidden = !disabled;
    warning.title = disabledTitle;
    warning.style.display = disabled ? 'inline-flex' : 'none';
    warning.style.color = '#f0c36d';
    warning.style.opacity = '1';
    warning.style.filter = 'none';
  }
  if (captureButton) {
    captureButton.disabled = false;
    captureButton.setAttribute('aria-disabled', disabled ? 'true' : 'false');
    captureButton.title = disabled ? disabledTitle : t('mods.betterUI.hotkeyCaptureTitle');
    captureButton.style.cursor = disabled ? 'not-allowed' : '';
    captureButton.style.opacity = disabled ? '0.65' : '';
  }
  if (resetButton) {
    resetButton.disabled = false;
    resetButton.setAttribute('aria-disabled', disabled ? 'true' : 'false');
    resetButton.title = disabled ? disabledTitle : '';
    resetButton.style.cursor = disabled ? 'not-allowed' : '';
    resetButton.style.opacity = disabled ? '0.65' : '';
  }
}

function updateReturnToMapHotkeyAvailability() {
  updateHotkeyRowAvailability({
    labelId: 'hotkey-return-to-map-label',
    warningId: 'hotkey-return-to-map-unavailable-warning',
    captureId: 'hotkey-return-to-map-capture-btn',
    resetId: 'hotkey-return-to-map-reset-btn',
    disabled: !config.showLastVisitedMapButton,
    disabledTitle: t(RETURN_TO_MAP_HOTKEY_DISABLED_TITLE_KEY)
  });
}

function updateTurboModeHotkeyAvailability() {
  updateHotkeyRowAvailability({
    labelId: 'hotkey-toggle-turbo-mode-label',
    warningId: 'hotkey-toggle-turbo-mode-unavailable-warning',
    captureId: 'hotkey-toggle-turbo-mode-capture-btn',
    resetId: 'hotkey-toggle-turbo-mode-reset-btn',
    disabled: !isTurboModeModEnabled(),
    disabledTitle: t(TURBO_MODE_HOTKEY_DISABLED_TITLE_KEY)
  });
}

function updateCyclopediaHotkeyAvailability() {
  updateHotkeyRowAvailability({
    labelId: 'hotkey-open-cyclopedia-label',
    warningId: 'hotkey-open-cyclopedia-unavailable-warning',
    captureId: 'hotkey-open-cyclopedia-capture-btn',
    resetId: 'hotkey-open-cyclopedia-reset-btn',
    disabled: !isCyclopediaModEnabled(),
    disabledTitle: t(CYCLOPEDIA_HOTKEY_DISABLED_TITLE_KEY)
  });
}

function updateBetterTeleporterHotkeyAvailability() {
  const row = document.getElementById('hotkey-open-better-teleporter-row');
  if (!row) {
    return;
  }

  const betterEnabled = isBetterTeleporterModEnabled();

  const nameEl = document.getElementById('hotkey-open-better-teleporter-name');
  if (nameEl) {
    nameEl.textContent = betterEnabled
      ? t('mods.betterUI.hotkeyLabelBetterTeleporter')
      : t('mods.betterUI.hotkeyLabelGnomishTeleport');
  }

  // Usable in both modes: Better Teleporter (Mods) or native Gnomish Teleport (General).
  updateHotkeyRowAvailability({
    labelId: 'hotkey-open-better-teleporter-label',
    warningId: 'hotkey-open-better-teleporter-unavailable-warning',
    captureId: 'hotkey-open-better-teleporter-capture-btn',
    resetId: 'hotkey-open-better-teleporter-reset-btn',
    disabled: false,
    disabledTitle: ''
  });

  if (betterEnabled) {
    const modsSection = document.getElementById('hotkeys-mods-section');
    if (modsSection && (row.parentElement !== modsSection || modsSection.lastElementChild !== row)) {
      modsSection.appendChild(row);
    }
    return;
  }

  const hygenieRow = document.getElementById('hotkey-open-hygenie-capture-btn')
    ?.closest('.hotkey-inventory-row');
  if (hygenieRow?.parentElement && row.nextElementSibling !== hygenieRow) {
    hygenieRow.parentElement.insertBefore(row, hygenieRow);
  }
}

function syncAllNavHotkeyCaptureDisplays() {
  for (const row of ALL_HOTKEY_UI_ROWS) {
    const cap = document.getElementById(row.captureId);
    const res = document.getElementById(row.resetId);
    if (cap) {
      cap.textContent = formatHotkeyForDisplay(config[row.configKey], row.displayFallback);
      cap.className = HOTKEY_CAPTURE_IDLE_CLASS;
    }
    if (res) res.className = HOTKEY_RESET_BUTTON_CLASS;
    if (cap && res) sizeHotkeyCaptureToResetButton(cap, res);
  }
  syncModDependentSettingsAvailability();
  refreshInventoryHotkeyBadges();
  scheduleTimeout(() => {
    for (const row of ALL_HOTKEY_UI_ROWS) {
      const cap = document.getElementById(row.captureId);
      const res = document.getElementById(row.resetId);
      if (cap && res) sizeHotkeyCaptureToResetButton(cap, res);
    }
    syncModDependentSettingsAvailability();
    refreshInventoryHotkeyBadges();
  }, 0);
}

/**
 * Hotkeys tab: capture + reset row. configKey is e.g. hotkeyOpenInventory; defaultKeyForReset is the key restored by Reset (e.g. 'i', 'q', 's').
 */
function bindHotkeyConfigRowInModal(captureButton, resetButton, configKey, defaultKeyForReset, displayFallback) {
  if (!captureButton) return;

  const syncHotkeyCaptureSizeToReset = () => {
    sizeHotkeyCaptureToResetButton(captureButton, resetButton);
  };

  const applyCaptureLook = (mode) => {
    captureButton.className = mode === 'capture' ? HOTKEY_CAPTURE_ACTIVE_CLASS : HOTKEY_CAPTURE_IDLE_CLASS;
    syncHotkeyCaptureSizeToReset();
  };

  const applyCaptureLabel = () => {
    captureButton.textContent = formatHotkeyForDisplay(config[configKey], displayFallback);
    applyCaptureLook('idle');
  };

  captureButton.style.pointerEvents = 'auto';
  if (resetButton) {
    resetButton.className = HOTKEY_RESET_BUTTON_CLASS;
    resetButton.style.pointerEvents = 'auto';
    resetButton.style.marginLeft = '14px';
  }

  applyCaptureLabel();
  scheduleTimeout(syncHotkeyCaptureSizeToReset, 0);

  captureButton.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (captureButton.getAttribute('aria-disabled') === 'true') return;
    if (hotkeysState.hotkeyCaptureMode !== null) return;

    hotkeysState.hotkeyCaptureMode = configKey;
    captureButton.textContent = '…';
    applyCaptureLook('capture');

    let captureEnded = false;
    const detachHotkeyCapture = () => {
      captureEnded = true;
      window.removeEventListener('keydown', onCaptureKeydown, true);
      document.removeEventListener('pointerdown', onCapturePointerDown, true);
      hotkeysState.hotkeyCaptureMode = null;
      if (hotkeysState.detachHotkeyCapture === detachHotkeyCapture) {
        hotkeysState.detachHotkeyCapture = null;
      }
    };

    const onCaptureKeydown = (keydownEvent) => {
      keydownEvent.preventDefault();
      keydownEvent.stopPropagation();
      detachHotkeyCapture();

      if (keydownEvent.key === 'Escape') {
        applyCaptureLabel();
        return;
      }

      if (keydownEvent.key === 'Delete' || keydownEvent.key === 'Backspace') {
        config[configKey] = '';
        saveConfig();
        syncAllNavHotkeyCaptureDisplays();
        return;
      }

      const boundId = normalizeHotkeyIdentifierFromKey(keydownEvent.key);
      if (!boundId || IGNORED_HOTKEY_IDS.has(boundId)) {
        applyCaptureLabel();
        return;
      }

      const movedFrom = clearConflictingNavHotkeys(boundId, configKey);
      config[configKey] = boundId;
      saveConfig();
      syncAllNavHotkeyCaptureDisplays();
      notifyHotkeysMoved(boundId, movedFrom);
    };

    const onCapturePointerDown = (pointerEvent) => {
      if (captureButton.contains(pointerEvent.target) || resetButton?.contains(pointerEvent.target)) return;
      detachHotkeyCapture();
      applyCaptureLabel();
    };

    hotkeysState.detachHotkeyCapture = detachHotkeyCapture;
    window.addEventListener('keydown', onCaptureKeydown, true);
    scheduleTimeout(() => {
      // The capture may already have ended (key pressed right away): do not leave a stale listener behind.
      if (captureEnded) return;
      document.addEventListener('pointerdown', onCapturePointerDown, true);
    }, 0);
  });

  if (resetButton) {
    resetButton.addEventListener('click', (event) => {
      event.preventDefault();
      if (resetButton.getAttribute('aria-disabled') === 'true') return;
      if (typeof hotkeysState.detachHotkeyCapture === 'function') {
        hotkeysState.detachHotkeyCapture();
      }
      config[configKey] = defaultKeyForReset;
      const movedFrom = clearConflictingNavHotkeys(sanitizeStoredHotkey(defaultKeyForReset, ''), configKey);
      saveConfig();
      syncAllNavHotkeyCaptureDisplays();
      notifyHotkeysMoved(sanitizeStoredHotkey(defaultKeyForReset, ''), movedFrom);
    });
  }
}

// Subscriptions state
const subscriptions = {
  autoplayRefreshGame: null
};


// FPS + API request-rate overlay (server rate limit: 30 requests / 10 s)
const PERF_RATE_WINDOW_MS = 10000;
const PERF_RATE_LIMIT = 30;
const PERF_OVERLAY_REFRESH_MS = 500;
const PERF_FPS_GOOD = 60;

// A gap this long between animation frames means the tab was hidden or suspended, not that the game is slow.
const FRAME_GAP_MS = 5000;

// One requestAnimationFrame loop for everything that needs the frame rate (the debugger and the lag refresh).
// onFrame(ts, dt) runs every frame; onSample(fps, ts) once per sampleMs; onGap() after a FRAME_GAP_MS pause,
// when the FPS window restarts instead of counting the pause as slow frames.
function createFrameSampler({ sampleMs, onFrame, onSample, onGap }) {
  let rafId = 0;
  let last = 0;
  let windowStart = 0;
  let frames = 0;
  const tick = (ts) => {
    rafId = requestAnimationFrame(tick);
    const dt = last ? ts - last : 0;
    last = ts;
    if (dt > FRAME_GAP_MS) {
      windowStart = 0;
      if (onGap) onGap();
    } else if (dt > 0 && onFrame) {
      onFrame(ts, dt);
    }
    if (!windowStart) {
      windowStart = ts;
      frames = 0;
      return;
    }
    frames++;
    const elapsed = ts - windowStart;
    if (elapsed < sampleMs) return;
    const fps = (frames * 1000) / elapsed;
    windowStart = ts;
    frames = 0;
    onSample(fps, ts);
  };
  return {
    start() {
      if (!rafId) rafId = requestAnimationFrame(tick);
    },
    stop() {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      last = 0;
      windowStart = 0;
      frames = 0;
    }
  };
}

const perfOverlay = {
  ui: null, // panel nodes ({ el, frame, header, body, ... }) while the overlay is on; null when off
  panelControls: null, // window.BAPanel handle (drag, resize, keep-in-viewport) while the overlay is on
  sampler: null, // createFrameSampler() handle while the overlay is on
  refreshTimer: null,
  fps: 0,
  copyBtnResetTimer: null,
  clearArmed: false, // Clear All asks for a second click (like Hunt Analyzer's) before dropping the data
  clearArmTimer: null,
  requests: [], // entries inside the last 10s: { perf, ts, method, path, caller, status, ms }
  captures: [], // frozen snapshots taken when the limit is reached (newest last)
  captureArmed: true,
  peak: 0,
  rateLimited: 0,
  originalFetch: null,
  fetchWrapper: null,
  active: false,
  layoutKey: '',
  lastRenderAt: 0, // performance.now() of the last render, so the 1s timer only fills gaps
  styleEl: null,
  frameDts: [], // { t, dt } rAF deltas inside the last PERF_FRAME_WINDOW_MS
  heap: [], // { t, v } usedJSHeapSize samples inside the last PERF_HEAP_WINDOW_MS (Chromium only)
  dom: 0,
  domAt: -Infinity,
  domFirst: null, // first DOM node count seen, to report growth since the overlay started
  domPeak: 0, // highest DOM node count seen since the overlay started
  domPeakAt: 0, // Date.now() of that peak
  domChanges: null, // DOM change batch counter, see startPerfDomChangeObserver
  domBase: null, // Map of body-child owner -> node count taken with domFirst, to show which owner grew
  loafDropped: 0, // slow frames pushed out by the PERF_MAX_LOAF cap (not by age) this session
  loaf: [], // slow frames inside the last PERF_CPU_WINDOW_MS: { perf, ts, dur, blocking, scripts[] }
  loafObserver: null,
  loafType: null, // 'long-animation-frame' (per-script attribution) | 'longtask' (totals only) | null
  timerBase: null, // perfSnapshotModTimers() at start/Clear
  timerBaseAt: 0,
  lagSamples: [], // { t, lag } timer lateness inside the last PERF_LAG_WINDOW_MS (works in every browser, Firefox included)
  lagTimer: null,
  stalls: [], // worst PERF_MAX_STALLS late ticks since start/Clear, with what the page was doing
  gameEvents: [], // recent battle start/end/result changes { at, name }, matched to stalls
  inputs: [], // recent clicks and key presses { at, name }, matched to stalls
  gameSubs: null, // store subscriptions feeding gameEvents
  worker: null, // second ticker off the main thread, to tell a blocked page from a slow browser/machine
  workerReady: false,
  workerLate: [] // { at, lag } late worker ticks (epoch ms)
};
// A timer that asks to fire every PERF_LAG_TICK_MS fires late by exactly the time the main thread was busy.
// Firefox has neither long-animation-frame nor longtask, so this is the only blocking measure it can give.
const PERF_LAG_TICK_MS = 50;
const PERF_LAG_WINDOW_MS = 60000;
const PERF_LAG_BAD_MS = 100;
const PERF_STALL_MIN_MS = 250;
const PERF_MAX_STALLS = 10;
const PERF_EVENT_LOOKBACK_MS = 2000;
const PERF_MAX_GAME_EVENTS = 50;
const PERF_MAX_INPUTS = 50;
const PERF_MAX_STALL_INPUTS = 4; // newest inputs listed per stall
const PERF_INPUT_EVENTS = ['pointerdown', 'click', 'contextmenu', 'keydown'];
const PERF_MAX_WORKER_LATE = 500;
const PERF_FRAME_WINDOW_MS = 10000;
const PERF_HEAP_WINDOW_MS = 60000;
// Slow frames are kept for 15 minutes (max PERF_MAX_LOAF) and saved across refreshes, like the rate-limit captures.
const PERF_CPU_WINDOW_MS = 15 * 60 * 1000;
const PERF_CPU_WINDOW_LABEL = '15 min';
const PERF_MAX_LOAF_SCRIPTS = 10; // scripts kept per saved frame
const PERF_JANK_MS = 50;
const PERF_MAX_LOAF = 100;
// Game icons (/assets/icons, same files the other mods use): warning = triangle.
function perfIcon(name) {
  return `<img src="/assets/icons/${name}.png" alt="" class="pixelated" ` +
    `style="display:inline-block;vertical-align:-1px;image-rendering:pixelated;">`;
}
const PERF_LINE_CSS = window.BAClip.css; // ellipsis one-liner that keeps the first letter (content/ba-shared.js)
// Details list columns, shared by the title row and the rows so they always line up.
const PERF_COL_SCRIPT = 'flex:0 0 56px;text-align:right;';
const PERF_COL_REQ = 'flex:0 0 40px;text-align:right;';
const PERF_COL_LAYOUT = 'flex:0 0 52px;text-align:right;';
const PERF_WIDTH_COMPACT = '250px'; // two columns of pixel-font stats ("heap 103MB" | "nodes 5.1k") without clipping
const PERF_WIDTH_MAXIMIZED = '380px';
const PERF_STYLE_ID = 'mod-settings-perf-style';
const PERF_OVERLAY_ID = 'mod-settings-perf-overlay';

// t() returns the raw key until translations load, so fall back to English for that first moment.
// The overlay re-renders every second, so labels switch to the translation as soon as it is ready.
function perfT(key, fallback) {
  const v = t(`mods.betterUI.${key}`);
  return !v || v === `mods.betterUI.${key}` ? fallback : v;
}

// innerHTML only when the markup differs from what was last written (the render runs twice a second).
function perfSetHtml(node, html) {
  if (node._perfHtml === html) return;
  node._perfHtml = html;
  node.innerHTML = html;
}

function perfSetText(node, text) {
  if (node && node.textContent !== text) node.textContent = text;
}

function perfSetMinimizeButton(btn, minimized) {
  const icon = minimized ? 'plus' : 'minus';
  if (btn.dataset.icon !== icon) {
    btn.dataset.icon = icon;
    window.BAPanelStyle.setIcon(btn, icon);
  }
  btn.title = minimized ? perfT('debuggerMaximize', 'Maximize') : perfT('debuggerMinimize', 'Minimize');
}

// Static labels (title, Details, Clear All and tooltips). The report text itself stays English: it is pasted to maintainers.
function perfApplyLabels() {
  const l = perfOverlay.ui && perfOverlay.ui.labels;
  if (!l) return;
  perfSetText(l.title, perfT('debuggerTitle', 'Debugger'));
  perfSetText(l.details, t('common.details') === 'common.details' ? 'Details' : t('common.details'));
  const armed = perfOverlay.clearArmed;
  const confirmReset = t('mods.huntAnalyzer.confirmReset');
  perfSetBtnTone(l.clearBtn, armed ? 'red' : 'gray');
  perfSetText(l.clearBtn, armed
    ? (confirmReset === 'mods.huntAnalyzer.confirmReset' ? 'Confirm reset' : confirmReset)
    : perfT('debuggerClearAll', 'Clear All'));
  l.restoreBtn.title = perfT('debuggerMaximize', 'Maximize');
  l.closeBtn.title = perfT('debuggerCloseTip', 'Turn the debugger off (it can be turned back on in Mod Settings)');
  l.clearBtn.title = perfT('debuggerClearTip', 'Clear the collected data, including what is saved for after a refresh');
}

// Clear All turns red while armed (second click confirms), like Awaken Tracker's confirm buttons.
function perfSetBtnTone(btn, tone) {
  btn.classList.toggle('perf-confirm', tone === 'red');
}

// Shared panel button (BAPanelStyle): game frame, pressed frame and focus ring come from its classes.
function perfMakeButton(css, onClick) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `perf-btn ${window.BAPanelStyle.classes.button}`;
  btn.style.cssText = css;
  btn.addEventListener('click', onClick);
  return btn;
}

// A framed section inside the panel (BAPanelStyle inset: pressed frame on a dark surface).
function perfSection(css) {
  const s = document.createElement('div');
  s.className = window.BAPanelStyle.classes.inset;
  s.style.cssText = `box-sizing:border-box;margin:2px;${css}`;
  return s;
}

function perfSetMinimized(minimized) {
  config.perfOverlayMinimized = minimized;
  saveConfig();
  renderPerfOverlay();
}

// Drops all collected data and restarts the counters (start, Clear All and stop all begin from here).
function perfResetData() {
  perfOverlay.requests = [];
  perfOverlay.captures = [];
  perfOverlay.captureArmed = true;
  perfOverlay.peak = 0;
  perfOverlay.rateLimited = 0;
  perfOverlay.loaf = [];
  perfOverlay.loafDropped = 0;
  perfOverlay.domFirst = null;
  perfOverlay.domBase = null;
  perfOverlay.domPeak = 0;
  perfOverlay.domPeakAt = 0;
  perfOverlay.frameDts = [];
  perfOverlay.heap = [];
  perfOverlay.lagSamples = [];
  perfOverlay.stalls = [];
  perfOverlay.gameEvents = [];
  perfOverlay.inputs = [];
  perfOverlay.workerLate = [];
  perfResetDomChanges();
  perfOverlay.timerBase = perfSnapshotModTimers();
  perfOverlay.timerBaseAt = Date.now();
}

// The loader (content/local-mods.js) times every mod's setTimeout / setInterval / requestAnimationFrame callbacks,
// event listeners and game store subscribers into window.BestiaryModTimings. Those totals only grow, so the debugger diffs against a
// baseline taken at start/Clear.
function perfSnapshotModTimers() {
  const snap = {};
  const byMod = (window.BestiaryModTimings && window.BestiaryModTimings.byMod) || {};
  Object.keys(byMod).forEach((k) => { snap[k] = { ...byMod[k] }; });
  return snap;
}

function perfDescribeModTimers() {
  const byMod = (window.BestiaryModTimings && window.BestiaryModTimings.byMod) || {};
  const base = perfOverlay.timerBase || {};
  const secs = Math.max(1, (Date.now() - perfOverlay.timerBaseAt) / 1000);
  const rows = Object.keys(byMod).map((k) => ({
    name: k,
    calls: byMod[k].calls - ((base[k] && base[k].calls) || 0),
    ms: byMod[k].ms - ((base[k] && base[k].ms) || 0),
    obsMs: (byMod[k].obsMs || 0) - ((base[k] && base[k].obsMs) || 0),
    subMs: (byMod[k].subMs || 0) - ((base[k] && base[k].subMs) || 0),
    evtMs: (byMod[k].evtMs || 0) - ((base[k] && base[k].evtMs) || 0),
    max: byMod[k].max
  })).filter((r) => r.calls > 0).sort((a, b) => b.ms - a.ms).slice(0, 12);
  return rows.map((r) =>
    `  ${String(Math.round(r.ms)).padStart(7)}ms (${(r.ms / secs / 10).toFixed(2)}% of one core)  ${String(r.calls).padStart(6)}x  ` +
    `avg ${(r.ms / r.calls).toFixed(2)}ms  max ever ${Math.round(r.max)}ms  observers ${Math.round(r.obsMs)}ms  subscribers ${Math.round(r.subMs)}ms  listeners ${Math.round(r.evtMs)}ms  [${r.name}${r.name === 'Mod_Settings' ? ' *' : ''}]`);
}

function perfPageState() {
  let board = null;
  try { board = globalThis.state?.board?.getSnapshot?.().context; } catch (e) { /* game not ready */ }
  return `${document.hasFocus() ? 'focused' : 'unfocused'}, mode ${board?.mode || '?'}, ` +
    `battle ${board?.gameStarted ? 'running' : 'idle'}${window.__turboState?.active ? ', turbo' : ''}, DOM ${perfOverlay.dom}`;
}

function perfRecordStall(lag, modMsBefore) {
  const stalls = perfOverlay.stalls;
  if (lag < PERF_STALL_MIN_MS || (stalls.length >= PERF_MAX_STALLS && lag <= stalls[stalls.length - 1].lag)) return;
  const at = Date.now();
  stalls.push({ at, lag, state: `${perfPageState()} | ${perfGameEventsNear(at - lag, at)} | ${perfInputsNear(at - lag, at)} | ${perfModTimeSince(modMsBefore)} | ${perfSlowModCalls(at - lag, at)}` });
  stalls.sort((a, b) => b.lag - a.lag);
  if (stalls.length > PERF_MAX_STALLS) stalls.pop();
}

// Entries from PERF_EVENT_LOOKBACK_MS before a stall until it ended, timed relative to the stall start.
function perfEntriesNear(entries, from, to) {
  return entries
    .filter((e) => e.at >= from - PERF_EVENT_LOOKBACK_MS && e.at <= to)
    .map((e) => `${e.name} ${e.at < from ? '' : '+'}${Math.round(e.at - from)}ms`);
}

function perfGameEventsNear(from, to) {
  return perfEntriesNear(perfOverlay.gameEvents, from, to).join(', ') || 'no battle change nearby';
}

function perfInputsNear(from, to) {
  const near = perfEntriesNear(perfOverlay.inputs, from, to).slice(-PERF_MAX_STALL_INPUTS);
  return near.length ? `input: ${near.join(', ')}` : 'no input nearby';
}

// Remembers what was clicked or pressed. The report gets pasted to others, so keys typed into a text field are never
// recorded. A real click is already covered by its pointerdown or keydown; a click sent by a script is marked as such.
function perfRecordInput(event) {
  const { type, target, isTrusted } = event;
  if ((type === 'click' && isTrusted) || (type === 'keydown' && event.repeat)) return;
  let name;
  if (type === 'keydown') {
    name = target?.isContentEditable || target?.matches?.('input, textarea, select') ? 'key in a field' : `key ${event.key}`;
  } else {
    const control = target?.closest?.('button, a, [role="tab"], [role="menuitem"], [role="option"]');
    const label = control ? (control.textContent || control.title || '').trim().replace(/\s+/g, ' ').slice(0, 24) : '';
    const el = control || target;
    name = `${type === 'contextmenu' ? 'right-click' : 'click'} ${el?.tagName ? perfElementKey(el) : 'page'}${label ? ` "${label}"` : ''}`;
  }
  if (!isTrusted) name = `script ${name}`;
  // The event may have waited for a busy page, so use the time it was made, not the time it arrived.
  perfOverlay.inputs.push({ at: Date.now() - (performance.now() - event.timeStamp), name });
  if (perfOverlay.inputs.length > PERF_MAX_INPUTS) perfOverlay.inputs.shift();
}

function startPerfInputLog() {
  PERF_INPUT_EVENTS.forEach((type) => window.addEventListener(type, perfRecordInput, { capture: true, passive: true }));
}

function stopPerfInputLog() {
  PERF_INPUT_EVENTS.forEach((type) => window.removeEventListener(type, perfRecordInput, true));
}

// Total timed ms per mod so far; the lag tick keeps the previous one to diff against.
function perfModMs() {
  const ms = {};
  const byMod = window.BestiaryModTimings?.byMod || {};
  Object.keys(byMod).forEach((name) => { ms[name] = byMod[name].ms; });
  return ms;
}

// All timed mod callback time since the previous lag tick, so many short calls show up too. A mod callback that
// triggers another one (a store send) counts in both.
function perfModTimeSince(before) {
  const rows = Object.entries(perfModMs())
    .map(([name, ms]) => [name, ms - (before[name] || 0)])
    .filter(([, ms]) => ms > 0)
    .sort((a, b) => b[1] - a[1]);
  const total = rows.reduce((sum, [, ms]) => sum + ms, 0);
  const top = rows.slice(0, 5).filter(([, ms]) => ms >= 1).map(([name, ms]) => `${name} ${Math.round(ms)}`);
  return `mod time ${Math.round(total)}ms${top.length ? ` (${top.join(', ')})` : ''}`;
}

// Slow mod callbacks that ran during a stall (content/local-mods.js records them). None means the time went to the
// game, the browser, or mod code that is not timed (promise continuations, explicit window.setTimeout).
function perfSlowModCalls(from, to) {
  const calls = (window.BestiaryModTimings?.slow || [])
    .filter((c) => c.at >= from && c.at - c.ms <= to)
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 5)
    .map((c) => `${c.mod} ${c.what} ${Math.round(c.ms)}ms`);
  return calls.length ? `mod calls: ${calls.join(', ')}` : 'no slow mod call';
}

// The stores may not exist yet when the debugger starts, so the lag tick retries until they do.
function startPerfGameEvents() {
  const { board, gameTimer } = globalThis.state || {};
  if (perfOverlay.gameSubs || !board?.subscribe || !gameTimer?.subscribe) return;
  const watch = (store, read, describe) => {
    let last = read(store.getSnapshot().context);
    return store.subscribe(({ context }) => {
      const value = read(context);
      if (value === last) return;
      last = value;
      perfOverlay.gameEvents.push({ at: Date.now(), name: describe(value) });
      if (perfOverlay.gameEvents.length > PERF_MAX_GAME_EVENTS) perfOverlay.gameEvents.shift();
    });
  };
  perfOverlay.gameSubs = [
    watch(board, (c) => c.gameStarted === true, (on) => (on ? 'battle start' : 'battle stop')),
    watch(gameTimer, (c) => c.state, (state) => `timer ${state}`)
  ];
}

function stopPerfGameEvents() {
  perfOverlay.gameSubs?.forEach((sub) => sub?.unsubscribe?.());
  perfOverlay.gameSubs = null;
}

// The same tick inside a Worker. It computes its own lateness, so a blocked main thread only delays delivery.
function startPerfLagWorker() {
  if (perfOverlay.worker) return;
  const source = `postMessage({ ready: true });
    let expected;
    (function tick() {
      expected = performance.now() + ${PERF_LAG_TICK_MS};
      setTimeout(() => {
        const lag = performance.now() - expected;
        if (lag > ${PERF_LAG_BAD_MS}) postMessage({ at: Date.now(), lag });
        tick();
      }, ${PERF_LAG_TICK_MS});
    })();`;
  let url = null;
  try {
    url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    const worker = new Worker(url);
    worker.onmessage = ({ data }) => {
      if (data.ready) {
        perfOverlay.workerReady = true;
        URL.revokeObjectURL(url);
        return;
      }
      perfOverlay.workerLate.push(data);
      if (perfOverlay.workerLate.length > PERF_MAX_WORKER_LATE) perfOverlay.workerLate.shift();
    };
    worker.onerror = (event) => {
      event.preventDefault();
      URL.revokeObjectURL(url);
      stopPerfLagWorker();
    };
    perfOverlay.worker = worker;
  } catch (e) {
    if (url) URL.revokeObjectURL(url);
    console.log('[Mod Settings] Debugger worker tick unavailable:', e);
  }
}

function stopPerfLagWorker() {
  perfOverlay.worker?.terminate();
  perfOverlay.worker = null;
  perfOverlay.workerReady = false;
}

// Worst worker lateness among ticks that overlap [from, to] (epoch ms).
function perfWorkerLagBetween(from, to) {
  return perfOverlay.workerLate.reduce((max, w) =>
    (w.at >= from && w.at - w.lag <= to ? Math.max(max, w.lag) : max), 0);
}

function perfDescribeStalls() {
  const ready = perfOverlay.workerReady;
  const now = Date.now();
  const workerLine = ready
    ? `Worker tick (off the main thread), last ${PERF_LAG_WINDOW_MS / 1000}s: worst ${Math.round(perfWorkerLagBetween(now - PERF_LAG_WINDOW_MS, now))}ms late`
    : 'Worker tick: unavailable (blocked or not started)';
  const rows = perfOverlay.stalls.map((s) =>
    `  ${new Date(s.at).toISOString()}  ${Math.round(s.lag)}ms` +
    (ready ? ` (worker ${Math.round(perfWorkerLagBetween(s.at - s.lag, s.at))}ms)` : '') +
    ` | ${s.state}`);
  return [
    workerLine,
    `Worst stalls over ${PERF_STALL_MIN_MS}ms since start (page late but worker on time = page blocked or its timers throttled; both late = whole browser or machine):`,
    ...(rows.length ? rows : ['  (none)'])
  ];
}

// Self-rescheduling setTimeout (not setInterval) so a long block cannot queue a burst of catch-up ticks.
// Hidden tabs throttle timers to ~1s, which is not real lag, so those ticks are skipped.
function startPerfLagSampler() {
  if (perfOverlay.lagTimer) return;
  startPerfLagWorker();
  startPerfInputLog();
  let expected = performance.now() + PERF_LAG_TICK_MS;
  let wasHidden = document.hidden;
  let modMs = perfModMs();
  const tick = () => {
    const now = performance.now();
    startPerfGameEvents();
    if (!document.hidden && !wasHidden) {
      perfOverlay.lagSamples.push({ t: now, lag: Math.max(0, now - expected) });
      perfRecordStall(now - expected, modMs);
      const cutoff = now - PERF_LAG_WINDOW_MS;
      let drop = 0;
      while (drop < perfOverlay.lagSamples.length && perfOverlay.lagSamples[drop].t < cutoff) drop++;
      if (drop) perfOverlay.lagSamples.splice(0, drop);
    }
    wasHidden = document.hidden;
    modMs = perfModMs();
    expected = performance.now() + PERF_LAG_TICK_MS;
    perfOverlay.lagTimer = setTimeout(tick, PERF_LAG_TICK_MS);
  };
  perfOverlay.lagTimer = setTimeout(tick, PERF_LAG_TICK_MS);
}

function stopPerfLagSampler() {
  stopPerfLagWorker();
  stopPerfGameEvents();
  stopPerfInputLog();
  if (perfOverlay.lagTimer) {
    clearTimeout(perfOverlay.lagTimer);
    perfOverlay.lagTimer = null;
  }
}

function perfLagStats() {
  const s = perfOverlay.lagSamples;
  if (!s.length) return null;
  const sorted = s.map((x) => x.lag).sort((a, b) => a - b);
  return {
    n: s.length,
    p95: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))],
    worst: sorted[sorted.length - 1],
    bad: sorted.reduce((n, v) => n + (v > PERF_LAG_BAD_MS ? 1 : 0), 0)
  };
}

const PERF_MAX_CAPTURES = 5;
const PERF_STORAGE_KEY = 'mod-settings-perf-captures';
const PERF_PERSIST_MIN_MS = 5 * 60 * 1000;
const PERF_PERSIST_SETTLE_MS = 1500;
let perfPersistTimer = null;
let perfLastPersistAt = 0;
let perfPersistDirty = false;

// Captures are the evidence of a limit hit, so they survive a page refresh. Writes are at most one
// per PERF_PERSIST_MIN_MS (later changes coalesce into one trailing write); the first one waits a
// moment so still-pending requests get their status/ms filled in.
function perfPersistNow() {
  clearTimeout(perfPersistTimer);
  perfPersistTimer = null;
  perfPersistDirty = false;
  perfLastPersistAt = Date.now();
  const round1 = (v) => Math.round(v * 10) / 10;
  writeJSONToStorage(PERF_STORAGE_KEY, {
    captures: perfOverlay.captures,
    peak: perfOverlay.peak,
    rateLimited: perfOverlay.rateLimited,
    // Slow frames, trimmed: perf timestamps are meaningless after a reload (ts is rebuilt on restore), and a
    // script URL is only worth keeping where the name alone can't identify the source.
    loaf: perfOverlay.loaf.slice(-PERF_MAX_LOAF).map((f) => ({
      ts: f.ts,
      dur: round1(f.dur),
      blocking: round1(f.blocking),
      scripts: f.scripts.slice(0, PERF_MAX_LOAF_SCRIPTS).map((s) => ({
        source: s.source, name: s.name, dur: round1(s.dur), forced: round1(s.forced), invoker: s.invoker,
        url: s.source === 'other' ? s.url : ''
      }))
    }))
  });
}

function perfPersistSoon() {
  perfPersistDirty = true;
  if (perfPersistTimer) return;
  const wait = Math.max(PERF_PERSIST_SETTLE_MS, perfLastPersistAt + PERF_PERSIST_MIN_MS - Date.now());
  perfPersistTimer = setTimeout(perfPersistNow, wait);
}

// A refresh/close must not lose an unsaved capture, so flush it once on the way out.
function perfFlushOnPageHide() {
  if (perfPersistDirty) perfPersistNow();
}

function perfRestorePersisted() {
  const saved = readJSONFromStorage(PERF_STORAGE_KEY, null);
  if (!saved || !Array.isArray(saved.captures)) return;
  perfOverlay.captures = saved.captures
    .filter((c) => c && Array.isArray(c.requests) && c.requests.length)
    .slice(-PERF_MAX_CAPTURES);
  perfOverlay.peak = Number(saved.peak) || 0;
  perfOverlay.rateLimited = Number(saved.rateLimited) || 0;
  // Rebuild each frame's performance.now() timestamp from its wall-clock one so the age window keeps working.
  const nowPerf = performance.now();
  const nowWall = Date.now();
  perfOverlay.loaf = (Array.isArray(saved.loaf) ? saved.loaf : [])
    .filter((f) => f && Number.isFinite(f.ts) && Array.isArray(f.scripts) && nowWall - f.ts < PERF_CPU_WINDOW_MS)
    .slice(-PERF_MAX_LOAF)
    .map((f) => ({ ...f, perf: nowPerf - (nowWall - f.ts) }));
}

// First click arms the button, a second click within 4s (or none outside it) clears; any other click disarms.
function perfDisarmClear() {
  clearTimeout(perfOverlay.clearArmTimer);
  perfOverlay.clearArmTimer = null;
  document.removeEventListener('pointerdown', perfClearOutsideHandler, true);
  if (!perfOverlay.clearArmed) return;
  perfOverlay.clearArmed = false;
  if (perfOverlay.ui) perfApplyLabels();
}

function perfClearOutsideHandler(event) {
  const btn = perfOverlay.ui && perfOverlay.ui.labels.clearBtn;
  if (event.target !== btn) perfDisarmClear();
}

function perfOnClearClick() {
  if (!perfOverlay.clearArmed) {
    perfOverlay.clearArmed = true;
    perfApplyLabels();
    perfOverlay.clearArmTimer = setTimeout(perfDisarmClear, 4000);
    document.addEventListener('pointerdown', perfClearOutsideHandler, true);
    return;
  }
  perfDisarmClear();
  clearPerfData();
}

// Drops everything collected so far, in memory and in storage (the "Clear" button).
function clearPerfData() {
  clearTimeout(perfPersistTimer);
  perfPersistTimer = null;
  perfPersistDirty = false;
  perfResetData();
  try { localStorage.removeItem(PERF_STORAGE_KEY); } catch (_) { /* storage unavailable */ }
  renderPerfOverlay();
}

function perfParseApiRequest(input, init) {
  try {
    const raw = typeof input === 'string' ? input : (input && input.url) || String(input);
    const u = new URL(raw, window.location.href);
    if (u.origin !== window.location.origin || !u.pathname.startsWith('/api/')) return null;
    const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    return { method, path: u.pathname.replace(/^\/api\/trpc\//, 'trpc:') };
  } catch (_) {
    return null;
  }
}

// Other mods' fetch patches sit between the real caller and us; skip them so they don't claim the request.
const PERF_FETCH_WRAPPER_FN = /^(window\.|globalThis\.)?fetch$|fetch.*(wrapper|hook|patch|intercept)|(wrapper|hook|patched).*fetch/i;

// Walks the stack above the wrapper. source = who made the nearest relevant frame:
// 'mod' (/bestiary-mod/<Mod>.js), 'native' (the game's /_next/static chunks), else 'other' (loader/extension).
// caller = up to 4 distinct "File.js:line" frames.
function perfClassifyStack() {
  const frames = String(new Error().stack || '').split('\n').slice(1);
  const chain = [];
  let source = null;
  let name = null;
  for (const f of frames) {
    // our own frames (classifier + wrapper) live in Mod_Settings.js and would otherwise be classed as MOD
    if (f.includes('perfCountingFetch') || f.includes('perfClassifyStack')) continue;
    // Chrome frames: "at fn (url:l:c)"; Firefox/Safari frames: "fn@url:l:c"
    const fm = f.match(/^\s*at\s+(?:async\s+)?(.+?)\s+\(/) || f.match(/^\s*([^@\s]+)@/);
    if (fm && PERF_FETCH_WRAPPER_FN.test(fm[1])) continue;
    const mod = f.match(/bestiary-mod\/([^:)\s]+):(\d+)/);
    const nat = !mod && f.match(/\/_next\/static\/[^)\s]*?([^/:)\s]+\.js):(\d+)/);
    const oth = !mod && !nat && f.match(/\/([^/:)\s]+\.(?:js|mjs)):(\d+)/);
    const m = mod || nat || oth;
    if (!m) continue;
    if (!source) {
      source = mod ? 'mod' : nat ? 'native' : 'other';
      // native chunk names are hashed noise, so native requests are just "game"
      name = nat ? 'game' : m[1].replace(/\.m?js$/, '');
    }
    const tag = `${m[1]}:${m[2]}`;
    if (!chain.includes(tag)) chain.push(tag);
    if (chain.length >= 4) break;
  }
  return { source: source || 'other', name: name || 'unknown', caller: chain.join(' < ') || 'unknown' };
}

const PERF_SOURCE_LABEL = { mod: 'MOD', native: 'NATIVE', other: 'OTHER' };
// One Dark palette shared with Hunt Analyzer and Awaken Tracker.
const PERF_C = { text: '#ABB2BF', good: '#98C379', warn: '#E5C07B', bad: '#E06C75', info: '#61AFEF', purple: '#C678DD' };
const PERF_RGB = { good: [152, 195, 121], warn: [229, 192, 123], bad: [224, 108, 117] };
const PERF_SOURCE_COLOR = { mod: PERF_C.info, native: PERF_C.purple, other: PERF_C.text };

function perfEscape(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function perfCurrentRate(now) {
  const cutoff = now - PERF_RATE_WINDOW_MS;
  const reqs = perfOverlay.requests;
  while (reqs.length && reqs[0].perf < cutoff) reqs.shift();
  return reqs.length;
}

function perfTakeCapture(reason) {
  if (!perfOverlay.requests.length) return;
  perfOverlay.captures.push({
    reason,
    ts: Date.now(),
    // same entry objects, so status/ms of still-pending requests fill in later
    requests: perfOverlay.requests.slice()
  });
  if (perfOverlay.captures.length > PERF_MAX_CAPTURES) perfOverlay.captures.shift();
  perfPersistSoon();
  renderPerfOverlay();
}

function perfFormatCaptures() {
  const tally = (list, key) => {
    const counts = new Map();
    list.forEach((r) => counts.set(r[key], (counts.get(r[key]) || 0) + 1));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `  ${n}x ${k}`).join('\n');
  };
  const blocks = perfOverlay.captures.slice().reverse().map((cap, i) => {
    const reqs = cap.requests;
    const t0 = reqs[0].perf;
    const lines = reqs.map((r) =>
      `+${String(Math.round(r.perf - t0)).padStart(5)}ms  [${PERF_SOURCE_LABEL[r.source]} ${r.name}] ${r.method} ${r.path}  ` +
      `${r.status == null ? 'pending' : r.status}${r.ms == null ? '' : ` ${r.ms}ms`}  <- ${r.caller}`
    );
    return [
      `=== Capture ${i + 1}/${perfOverlay.captures.length} (${cap.reason}) at ${new Date(cap.ts).toISOString()} - ${reqs.length} API requests in 10s ===`,
      'By mod/source:', tally(reqs.map((r) => ({ s: `${PERF_SOURCE_LABEL[r.source]} ${r.name}` })), 's'),
      'By mod/source + endpoint:',
      tally(reqs.map((r) => ({ s: `${PERF_SOURCE_LABEL[r.source]} ${r.name} -> ${r.path}` })), 's'),
      'Timeline:', ...lines
    ].join('\n');
  });
  return `Bestiary Arena API request log (limit ${PERF_RATE_LIMIT}/10s, 429s seen: ${perfOverlay.rateLimited})\n\n${blocks.join('\n\n')}`;
}

async function copyPerfCaptures() {
  const text = perfFormatReport();
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch (_) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;';
    document.body.appendChild(ta);
    ta.select();
    try { ok = document.execCommand('copy'); } catch (__) { /* ignore */ }
    ta.remove();
  }
  if (!perfOverlay.ui) return;
  perfOverlay.ui.copyBtn.textContent = ok ? perfT('debuggerCopied', 'Copied!') : perfT('debuggerCopyFailed', 'Copy failed');
  clearTimeout(perfOverlay.copyBtnResetTimer);
  perfOverlay.copyBtnResetTimer = setTimeout(() => {
    perfOverlay.copyBtnResetTimer = null;
    renderPerfOverlay();
  }, 1500);
}

function installPerfFetchHook() {
  if (perfOverlay.fetchWrapper) return;
  const original = window.fetch;
  perfOverlay.originalFetch = original;
  perfOverlay.fetchWrapper = function perfCountingFetch(input, init) {
    const info = perfOverlay.active ? perfParseApiRequest(input, init) : null;
    const startedAt = performance.now();
    const promise = original.apply(this, arguments);
    if (info) {
      const { source, name, caller } = perfClassifyStack();
      const entry = {
        perf: startedAt, ts: Date.now(), method: info.method, path: info.path,
        source, name, caller, status: null, ms: null
      };
      perfOverlay.requests.push(entry);
      const rate = perfCurrentRate(startedAt);
      if (rate >= PERF_RATE_LIMIT && perfOverlay.captureArmed) {
        perfOverlay.captureArmed = false;
        perfTakeCapture(`reached ${rate} requests`);
      } else if (rate < PERF_RATE_LIMIT) {
        perfOverlay.captureArmed = true;
      }
      promise.then((res) => {
        entry.status = res ? res.status : '?';
        entry.ms = Math.round(performance.now() - startedAt);
        if (perfOverlay.captures.length) perfPersistSoon();
        if (res && res.status === 429) {
          perfOverlay.rateLimited++;
          const last = perfOverlay.captures[perfOverlay.captures.length - 1];
          if (!last || Date.now() - last.ts > PERF_RATE_WINDOW_MS) perfTakeCapture('got HTTP 429');
        }
      }, () => {
        entry.status = 'network error';
        entry.ms = Math.round(performance.now() - startedAt);
      });
    }
    return promise;
  };
  window.fetch = perfOverlay.fetchWrapper;
}

function uninstallPerfFetchHook() {
  // Only restore if nobody wrapped us afterwards; otherwise the wrapper stays as a pass-through (active=false).
  if (perfOverlay.fetchWrapper && window.fetch === perfOverlay.fetchWrapper) {
    window.fetch = perfOverlay.originalFetch;
    perfOverlay.fetchWrapper = null;
    perfOverlay.originalFetch = null;
  }
}

// --- Script-time metrics -------------------------------------------------------------------------
// Slow frames come from the browser itself (Long Animation Frames API, Chromium): each one lists the
// scripts that ran in it with their sourceURL, which for mods is the /bestiary-mod/<Mod>.js trailer
// local-mods.js appends. No timer/listener patching, so no overhead when nothing is slow.

function perfClassifyScriptUrl(url, invoker) {
  const mod = url.match(/bestiary-mod\/([^/?#]+?)(?:\.m?js)?(?:[?#]|$)/);
  if (mod) return { source: 'mod', name: mod[1] };
  if (url.includes('/_next/static/') || url.startsWith(window.location.origin)) {
    return { source: 'native', name: /^Worker/.test(invoker || '') ? 'game worker' : 'game' };
  }
  const seg = url.match(/\/([^/?#]+)(?:[?#]|$)/);
  return { source: 'other', name: seg ? seg[1].replace(/\.m?js$/, '') : (invoker || 'unknown') };
}

function perfOnSlowFrames(list) {
  if (!perfOverlay.active) return;
  for (const e of list.getEntries()) {
    const scripts = (e.scripts || []).map((s) => ({
      ...perfClassifyScriptUrl(s.sourceURL || '', s.invoker),
      dur: s.duration,
      forced: s.forcedStyleAndLayoutDuration || 0,
      invoker: s.invoker || s.invokerType || '',
      url: s.sourceURL || ''
    }));
    // ts is when the frame started, not when the observer reported it (reports arrive in batches, so frames
    // of different lengths would otherwise share one timestamp).
    perfOverlay.loaf.push({ perf: e.startTime, ts: Math.round(performance.timeOrigin + e.startTime), dur: e.duration, blocking: e.blockingDuration || 0, scripts });
  }
  if (perfOverlay.loaf.length > PERF_MAX_LOAF) {
    perfOverlay.loafDropped += perfOverlay.loaf.length - PERF_MAX_LOAF;
    perfOverlay.loaf.splice(0, perfOverlay.loaf.length - PERF_MAX_LOAF);
  }
  perfPersistSoon();
}

function startPerfSlowFrameObserver() {
  const types = (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes) || [];
  const type = types.includes('long-animation-frame') ? 'long-animation-frame' : types.includes('longtask') ? 'longtask' : null;
  perfOverlay.loafType = type;
  if (!type) return;
  try {
    perfOverlay.loafObserver = new PerformanceObserver(perfOnSlowFrames);
    perfOverlay.loafObserver.observe({ type, buffered: false });
  } catch (_) {
    perfOverlay.loafObserver = null;
    perfOverlay.loafType = null;
  }
}

function perfFrameStats(now) {
  const dts = perfOverlay.frameDts;
  while (dts.length && dts[0].t < now - PERF_FRAME_WINDOW_MS) dts.shift();
  if (!dts.length) return { p95: 0, worst: 0, jank: 0 };
  const sorted = dts.map((d) => d.dt).sort((a, b) => a - b);
  return {
    p95: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))],
    worst: sorted[sorted.length - 1],
    jank: sorted.reduce((n, v) => n + (v > PERF_JANK_MS ? 1 : 0), 0)
  };
}

// Heap sampled at most once a second; the DOM node count (a full tree walk) only every 5s.
function perfSampleMemory(now) {
  const mem = performance.memory;
  const heap = perfOverlay.heap;
  if (mem && (!heap.length || now - heap[heap.length - 1].t >= 1000)) {
    heap.push({ t: now, v: mem.usedJSHeapSize });
  }
  while (heap.length && heap[0].t < now - PERF_HEAP_WINDOW_MS) heap.shift();
  if (now - perfOverlay.domAt >= 5000) {
    perfOverlay.dom = document.getElementsByTagName('*').length;
    perfOverlay.domAt = now;
    if (perfOverlay.dom > perfOverlay.domPeak) {
      perfOverlay.domPeak = perfOverlay.dom;
      perfOverlay.domPeakAt = Date.now();
    }
    if (perfOverlay.domFirst === null) {
      perfOverlay.domFirst = perfOverlay.dom;
      perfOverlay.domBase = perfDomCensus();
    }
  }
}

// Node count per direct child of <body>, <head> and <html>, keyed by id, else first class, else tag. Mods append
// their panels, toasts and tooltips straight to <body> and their styles to <head>, so a growing key points at the
// owner. The game's React root is split by element path.
function perfElementKey(el) {
  if (el.id) return `#${el.id}`;
  const cls = typeof el.className === 'string'
    ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((c) => c.slice(0, 18)).join('.')
    : '';
  return el.tagName.toLowerCase() + (cls ? `.${cls}` : '');
}

function perfDomCensus() {
  const census = new Map();
  const add = (key, el) => census.set(key, (census.get(key) || 0) + el.getElementsByTagName('*').length + 1);
  // The React root is one huge entry, so it is split by element path to a fixed depth (mods inject buttons and
  // panels into the game's own tree). The depth does not depend on node counts, so the baseline and a later
  // census always use the same keys. Same-looking siblings share a key and their counts add up.
  const walk = (el, path, depth) => {
    if (depth === 0 || !el.children.length) {
      add(path, el);
      return;
    }
    for (const child of el.children) walk(child, `${path} > ${perfElementKey(child)}`, depth - 1);
  };
  for (const el of document.body.children) {
    if (el.id === '__next') walk(el, perfElementKey(el), 4);
    else add(perfElementKey(el), el);
  }
  // Everything outside <body> counts toward the total too.
  for (const el of document.head.children) add(`head > ${perfElementKey(el)}`, el);
  for (const el of document.documentElement.children) {
    if (el !== document.head && el !== document.body) add(`html > ${perfElementKey(el)}`, el);
  }
  return census;
}

// "owner: now (+delta)" lines, biggest growth first, then biggest owners; only owners that grew or are large.
function perfDescribeDomCensus() {
  const base = perfOverlay.domBase;
  if (!base) return [];
  const rows = [...perfDomCensus()].map(([key, n]) => ({ key, n, d: n - (base.get(key) || 0) }));
  base.forEach((n, key) => {
    if (!rows.some((r) => r.key === key)) rows.push({ key, n: 0, d: -n });
  });
  rows.sort((a, b) => b.d - a.d || b.n - a.n);
  return rows.filter((r) => r.d !== 0 || r.n >= 100).slice(0, 15)
    .map((r) => `  ${r.key}: ${r.n} (${r.d >= 0 ? '+' : ''}${r.d})`);
}

// Every mod that watches the page runs once per batch of DOM changes, so a batch rate that climbs over a session
// slows all of them. This counts, per place in the page, how many batches touched it: the second 5 minutes of a
// session ("early") against the last 5-10 minutes names what started changing more often.
const PERF_DOM_CHANGE_BUCKET_MS = 5 * 60 * 1000;
const PERF_DOM_CHANGE_ROWS = 5;

function perfNewDomChangeBucket(now) {
  return { start: now, batches: 0, places: new Map() };
}

function perfResetDomChanges() {
  if (!perfOverlay.domChanges) return;
  Object.assign(perfOverlay.domChanges, { current: perfNewDomChangeBucket(performance.now()), previous: null, early: null, done: 0 });
}

// The body child (or head) the node sits under, plus the changed node itself when it is deeper.
function perfDomPlace(node) {
  if (!node.isConnected) return '(already removed)';
  const chain = [];
  for (let el = node; el && el !== document.body && el !== document.documentElement; el = el.parentElement) chain.unshift(el);
  if (!chain.length) return node.tagName.toLowerCase();
  // The React root holds the whole game, so it is named a few levels deeper.
  const depth = chain[0].id === '__next' ? 5 : 1;
  const owner = chain.slice(0, depth).map(perfElementKey).join(' > ');
  return chain.length > depth ? `${owner} .. ${perfElementKey(node)}` : owner;
}

function perfRotateDomChanges(now) {
  const state = perfOverlay.domChanges;
  if (now - state.current.start < PERF_DOM_CHANGE_BUCKET_MS) return;
  state.current.end = now;
  state.done += 1;
  if (state.done === 2) state.early = state.current;
  state.previous = state.current;
  state.current = perfNewDomChangeBucket(now);
}

function perfOnDomChanges(mutations) {
  const state = perfOverlay.domChanges;
  if (!state) return;
  perfRotateDomChanges(performance.now());
  const places = new Set();
  const seen = new Set();
  for (const { target } of mutations) {
    if (seen.has(target)) continue;
    seen.add(target);
    // The debugger redraws itself twice a second; it is not part of what is being measured.
    if (perfOverlay.ui?.el.contains(target)) continue;
    places.add(perfDomPlace(target));
  }
  if (!places.size) return;
  const bucket = state.current;
  bucket.batches += 1;
  places.forEach((place) => bucket.places.set(place, (bucket.places.get(place) || 0) + 1));
}

function startPerfDomChangeObserver() {
  const observer = new MutationObserver(perfOnDomChanges);
  perfOverlay.domChanges = { observer };
  perfResetDomChanges();
  observer.observe(document.documentElement, { childList: true, subtree: true });
}

function stopPerfDomChangeObserver() {
  perfOverlay.domChanges?.observer.disconnect();
  perfOverlay.domChanges = null;
}

// Batches per minute, in total and per place. "early" is null until 10 minutes have passed.
function perfDomChangeStats() {
  const state = perfOverlay.domChanges;
  if (!state) return null;
  const now = performance.now();
  perfRotateDomChanges(now);
  const late = [state.previous, state.current].filter((b) => b && b !== state.early);
  const minutes = (b) => ((b.end || now) - b.start) / 60000;
  const lateMin = late.reduce((n, b) => n + minutes(b), 0);
  if (lateMin <= 0) return null;
  const lateRate = (read) => Math.round(late.reduce((n, b) => n + read(b), 0) / lateMin);
  const earlyRate = (read) => (state.early ? Math.round(read(state.early) / minutes(state.early)) : null);
  const names = new Set(late.flatMap((b) => [...b.places.keys()]));
  const places = [...names].map((name) => {
    const read = (b) => b.places.get(name) || 0;
    return { name, early: earlyRate(read), late: lateRate(read) };
  });
  // Biggest rise first once there is something to compare with, busiest first before that.
  places.sort((a, b) => (b.late - (b.early || 0)) - (a.late - (a.early || 0)));
  return {
    early: earlyRate((b) => b.batches),
    late: lateRate((b) => b.batches),
    places: places.slice(0, PERF_DOM_CHANGE_ROWS)
  };
}

function perfFormatDomChanges(stats) {
  if (!stats) return [];
  const rate = (r) => (r.early === null ? `${r.late}` : `${r.early} -> ${r.late}`);
  return [
    `DOM change batches/min${stats.early === null ? '' : ' (early -> recent)'}: ${rate(stats)}`,
    ...stats.places.map((p) => `  ${rate(p)}  ${p.name}`)
  ];
}

// Folds the slow frames of the last minute into one row per (source, script).
function perfAggregateCpu(now) {
  const cutoff = now - PERF_CPU_WINDOW_MS;
  while (perfOverlay.loaf.length && perfOverlay.loaf[0].perf < cutoff) perfOverlay.loaf.shift();
  const groups = new Map();
  let frameMs = 0;
  let scriptMs = 0;
  let blockingMs = 0;
  for (const f of perfOverlay.loaf) {
    frameMs += f.dur;
    blockingMs += f.blocking || 0;
    for (const s of f.scripts) {
      scriptMs += s.dur;
      const key = `${s.source}|${s.name}`;
      let g = groups.get(key);
      if (!g) {
        g = { source: s.source, name: s.name, total: 0, n: 0, max: 0, forced: 0, invokers: new Map(), url: s.url };
        groups.set(key, g);
      }
      g.total += s.dur;
      g.n++;
      g.forced += s.forced;
      if (s.dur > g.max) g.max = s.dur;
      g.invokers.set(s.invoker, (g.invokers.get(s.invoker) || 0) + s.dur);
    }
  }
  return {
    frames: perfOverlay.loaf.length,
    frameMs,
    scriptMs,
    blockingMs,
    groups: [...groups.values()].sort((a, b) => b.total - a.total)
  };
}

function perfTopInvokers(g, limit) {
  return [...g.invokers.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit)
    .map(([inv, ms]) => `${inv || '(unknown)'} ${Math.round(ms)}ms`);
}

// Frame scripts folded by (name, trigger): "Hunt_Analyzer 13× FrameRequestCallback 148ms", biggest first.
function perfDescribeFrameScripts(scripts) {
  const groups = new Map();
  scripts.forEach((s) => {
    const key = `${s.name}|${s.invoker}`;
    const g = groups.get(key) || { name: s.name, invoker: s.invoker, n: 0, ms: 0 };
    g.n++;
    g.ms += s.dur;
    groups.set(key, g);
  });
  const sorted = [...groups.values()].sort((a, b) => b.ms - a.ms);
  const shown = sorted.slice(0, 5).map((g) => `${g.name} ${g.n > 1 ? `${g.n}× ` : ''}${g.invoker || '?'} ${Math.round(g.ms)}ms`);
  if (sorted.length > 5) shown.push(`+${sorted.length - 5} more`);
  return shown.join('; ') || 'no script attributed (style/layout/paint/GC)';
}

// Where and on what the report was made, so a pasted report can be reproduced.
function perfReportContext() {
  const lines = [
    `Generated: ${new Date().toISOString()}`,
    `Extension: v${window.BESTIARY_EXTENSION_VERSION || '?'}`,
    `Page: ${window.location.pathname}${window.location.search}`,
    `Browser: ${navigator.userAgent}`,
    `Viewport: ${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio}x`
  ];
  try {
    lines.push(`Log level: ${globalThis.BestiaryLogger.getLevel()}`);
  } catch (_) { /* logger unavailable */ }
  try {
    // Same underscore form as the script names in the Script time rows, so the two lists can be matched.
    const mods = (window.localMods || []).filter((m) => m && m.enabled).map((m) => String(m.name).replace(/\s+/g, '_'));
    if (mods.length) lines.push(`Mods enabled (${mods.length}): ${mods.join(', ')}`);
  } catch (_) { /* mod list unavailable */ }
  lines.push(
    `Windows: frames ${PERF_FRAME_WINDOW_MS / 1000}s, memory ${PERF_HEAP_WINDOW_MS / 1000}s, slow frames ${PERF_CPU_WINDOW_LABEL} ` +
    `(max ${PERF_MAX_LOAF}), API requests ${PERF_RATE_WINDOW_MS / 1000}s`
  );
  return lines.join('\n');
}

function perfFormatCpuReport() {
  const now = performance.now();
  const agg = perfAggregateCpu(now);
  const stats = perfFrameStats(now);
  const heap = perfOverlay.heap;
  const mb = (v) => `${(v / 1048576).toFixed(0)}MB`;
  // min/max tells a GC drop from a leak: a leak's floor keeps rising, a GC dip shows a wide range.
  const heapLine = heap.length
    ? `JS heap ${mb(heap[heap.length - 1].v)} (${heap.length > 1 ? `${((heap[heap.length - 1].v - heap[0].v) / 1048576).toFixed(1)}MB` : 'n/a'} over ${Math.round((heap[heap.length - 1].t - heap[0].t) / 1000)}s, ` +
      `min ${mb(Math.min(...heap.map((h) => h.v)))} max ${mb(Math.max(...heap.map((h) => h.v)))}), `
    : '';
  const domGrowth = perfOverlay.domFirst === null ? '' : ` (${perfOverlay.dom - perfOverlay.domFirst >= 0 ? '+' : ''}${perfOverlay.dom - perfOverlay.domFirst} since the overlay started)`;
  const domCensus = perfDescribeDomCensus();
  const first = perfOverlay.loaf[0];
  const last = perfOverlay.loaf[perfOverlay.loaf.length - 1];
  const coverage = first
    ? `covers ${new Date(first.ts).toISOString()} to ${new Date(last.ts).toISOString()}` +
      (perfOverlay.loafDropped ? `; ${perfOverlay.loafDropped} older frame${perfOverlay.loafDropped === 1 ? '' : 's'} dropped by the ${PERF_MAX_LOAF}-frame cap this session, so shares below cover only these` : '')
    : 'no frames';
  const lag = perfLagStats();
  const lines = [
    `== Frames (last ${PERF_FRAME_WINDOW_MS / 1000}s) ==`,
    `${perfOverlay.fps} FPS, p95 ${stats.p95.toFixed(1)}ms, worst ${stats.worst.toFixed(1)}ms, ${stats.jank} frame${stats.jank === 1 ? '' : 's'} over ${PERF_JANK_MS}ms`,
    '',
    `== Main-thread lag (last ${PERF_LAG_WINDOW_MS / 1000}s; ${PERF_LAG_TICK_MS}ms timer lateness = time the page could not react, visible tab only) ==`,
    lag
      ? `p95 ${lag.p95.toFixed(0)}ms, worst ${lag.worst.toFixed(0)}ms, ${lag.bad} of ${lag.n} ticks over ${PERF_LAG_BAD_MS}ms (clicks and server replies wait this long)`
      : 'no samples yet (tab hidden or just started)',
    ...perfDescribeStalls(),
    '',
    `== Mod callback time (since ${new Date(perfOverlay.timerBaseAt).toISOString()}; time inside each mod's own setTimeout/setInterval/requestAnimationFrame, Mutation/ResizeObserver, event listener, game store subscriber, board.on and battle event callbacks, works in every browser) ==`,
    ...(perfDescribeModTimers().length
      ? perfDescribeModTimers()
      : ['(nothing recorded yet; mods that call window.setTimeout explicitly or run after an await are not counted)']),
    ...(perfDescribeModTimers().some((line) => line.endsWith('*]')) ? ['* = includes this debugger itself'] : []),
    '',
    `== Memory (last ${PERF_HEAP_WINDOW_MS / 1000}s) ==`,
    `${heapLine}${perfOverlay.dom} DOM nodes${domGrowth}` +
      (perfOverlay.domPeak > perfOverlay.dom ? `, peak ${perfOverlay.domPeak} at ${new Date(perfOverlay.domPeakAt).toISOString()}` : ''),
    ...(domCensus.length ? ['DOM nodes by owner (now, change since the overlay started):', ...domCensus] : []),
    ...perfFormatDomChanges(perfDomChangeStats()),
    '',
    `== Script time (last ${PERF_CPU_WINDOW_LABEL}; slow frames only, source: ${perfOverlay.loafType || 'unsupported in this browser'}) ==`,
    `${perfOverlay.loafType ? `${agg.frames} slow frames` : 'slow frames n/a'} (${coverage}), ${Math.round(agg.frameMs)}ms total, ${Math.round(agg.blockingMs)}ms blocking input, ${Math.round(agg.scriptMs)}ms in scripts (rest = style/layout/paint/GC)`,
    'total ms | share | calls | max ms | forced layout (share of its script time) | triggers'
  ];
  agg.groups.forEach((g) => {
    const share = agg.scriptMs ? Math.round((g.total / agg.scriptMs) * 100) : 0;
    const layoutShare = g.total ? Math.round((g.forced / g.total) * 100) : 0;
    lines.push(
      `${String(Math.round(g.total)).padStart(7)}ms ${String(share).padStart(3)}%  ${String(g.n).padStart(4)}x  max ${Math.round(g.max)}ms  ` +
      `layout ${Math.round(g.forced)}ms (${layoutShare}%)  [${PERF_SOURCE_LABEL[g.source]} ${g.name}${g.name === 'Mod_Settings' ? ' *' : ''}]  <- ${perfTopInvokers(g, 3).join(', ')}`
    );
  });
  if (agg.groups.some((g) => g.name === 'Mod_Settings')) lines.push('* = this debugger itself');
  if (!agg.groups.length) lines.push(perfOverlay.loafType === 'long-animation-frame' ? '(no slow frames)' : '(not measurable in this browser: no long-animation-frame, Chromium 123+ only. Empty here does NOT mean fast; use the Main-thread lag section above)');
  lines.push('', 'Slowest frames (scripts folded by name and trigger):');
  perfOverlay.loaf.slice().sort((a, b) => b.dur - a.dur).slice(0, 10).forEach((f) => {
    lines.push(`  ${Math.round(f.dur)}ms (${Math.round(f.blocking || 0)}ms blocking) at ${new Date(f.ts).toISOString()}: ${perfDescribeFrameScripts(f.scripts)}`);
  });
  return lines.join('\n');
}

function perfFormatReport() {
  const reqs = perfOverlay.requests;
  const tally = new Map();
  reqs.forEach((r) => {
    const k = `[${PERF_SOURCE_LABEL[r.source]} ${r.name}] ${r.method} ${r.path}`;
    const t = tally.get(k) || { n: 0, done: 0, sum: 0, max: 0 };
    t.n++;
    if (typeof r.ms === 'number') {
      t.done++;
      t.sum += r.ms;
      if (r.ms > t.max) t.max = r.ms;
    }
    tally.set(k, t);
  });
  const apiLines = [...tally.entries()].sort((a, b) => b[1].n - a[1].n).map(([k, t]) =>
    `  ${t.n}x ${k}${t.done ? `  avg ${Math.round(t.sum / t.done)}ms max ${t.max}ms` : '  pending'}`);
  const parts = [
    `BESTIARY ARENA DEBUGGER REPORT\n${perfReportContext()}`,
    perfFormatCpuReport(),
    // The game and the mods share this quota; a full one breaks saves and can crash the page.
    `== Storage ==
${globalThis.BestiaryLogger?.describeLocalStorageUsage?.() || 'unavailable'}`,
    // Only the last 10s are listed, so peak and the last limit hit say whether a burst happened before the copy.
    [`== API requests (last ${PERF_RATE_WINDOW_MS / 1000}s; limit ${PERF_RATE_LIMIT}, 429s seen: ${perfOverlay.rateLimited}) ==`,
      `${reqs.length} requests now; peak ${perfOverlay.peak}/${PERF_RATE_LIMIT} per ${PERF_RATE_WINDOW_MS / 1000}s` +
      (perfOverlay.captures.length ? `; limit last hit ${new Date(perfOverlay.captures[perfOverlay.captures.length - 1].ts).toISOString()}` : '; limit never hit'),
      ...apiLines].join('\n')
  ];
  if (perfOverlay.captures.length) parts.push(`== Limit-hit captures ==\n${perfFormatCaptures()}`);
  const refreshLog = formatAutoRefreshLog();
  if (refreshLog) parts.push(refreshLog);
  // Mods can add their own timings (window.BestiaryPerfReportProviders: functions returning a line or lines).
  try {
    const extra = (window.BestiaryPerfReportProviders || [])
      .map((fn) => { try { return fn(); } catch (_) { return ''; } })
      .filter(Boolean);
    if (extra.length) parts.push(`== Mod timings (what the mods measured themselves) ==\n${extra.join('\n')}`);
  } catch (_) { /* optional section */ }
  return parts.join('\n\n');
}

// health 1 = green, 0 = red, passing through gold; same palette Hunt Analyzer / Awaken Tracker use
function perfHealthColor(health) {
  const h = Math.max(0, Math.min(1, health));
  const [from, to, t] = h < 0.5 ? [PERF_RGB.bad, PERF_RGB.warn, h * 2] : [PERF_RGB.warn, PERF_RGB.good, (h - 0.5) * 2];
  return `rgb(${from.map((c, i) => Math.round(c + (to[i] - c) * t)).join(',')})`;
}

// Details: one row per (source, script) merging script time (last 15 min) and API requests (last 10s),
// biggest script-time spender first. The row background fills to its share of script time.
function renderPerfAdvanced(now) {
  const advanced = !config.perfOverlayMinimized; // the list is always open when maximized
  perfOverlay.ui.list.style.display = advanced ? 'flex' : 'none';
  if (!advanced) return;
  const agg = perfAggregateCpu(now);
  const rows = new Map();
  const rowFor = (source, name) => {
    const key = `${source}|${name}`;
    let r = rows.get(key);
    if (!r) {
      r = { source, name, group: null, reqs: 0, limited: 0, endpoints: new Map() };
      rows.set(key, r);
    }
    return r;
  };
  agg.groups.forEach((g) => { rowFor(g.source, g.name).group = g; });
  perfOverlay.requests.forEach((q) => {
    const r = rowFor(q.source, q.name);
    r.reqs++;
    if (q.status === 429) r.limited++;
    const ep = (q.method === 'GET' ? '' : q.method + ' ') + q.path.replace(/^trpc:/, '');
    r.endpoints.set(ep, (r.endpoints.get(ep) || 0) + 1);
  });
  const sorted = [...rows.values()]
    .sort((a, b) => ((b.group ? b.group.total : 0) - (a.group ? a.group.total : 0)) || (b.reqs - a.reqs))
    .slice(0, 40);
  const html = sorted.map((r) => {
    const g = r.group;
    const pct = g && agg.scriptMs ? Math.round((g.total / agg.scriptMs) * 100) : 0;
    const color = PERF_SOURCE_COLOR[r.source];
    const eps = [...r.endpoints.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([ep, n]) => `${n}× ${ep}`);
    const tip = [
      g ? `${pct}% of script time · ${g.n} calls · max ${Math.round(g.max)}ms · forced layout ${Math.round(g.forced)}ms` : `no slow script in the last ${PERF_CPU_WINDOW_LABEL}`,
      ...(g ? perfTopInvokers(g, 3) : []),
      ...eps,
      g ? g.url : ''
    ].filter(Boolean).join('\n');
    // Four fixed columns (script time, requests, name, layout) shared with the title row; the name ellipsizes.
    return (
      `<div style="display:flex;align-items:baseline;gap:4px;padding:0 3px;margin-bottom:1px;` +
      `background:linear-gradient(90deg,${color}44 ${pct}%,transparent ${pct}%)" title="${perfEscape(tip)}">` +
      `<b style="${PERF_COL_SCRIPT}white-space:nowrap">${g ? Math.round(g.total) + 'ms' : '–'}</b>` +
      `<b style="${PERF_COL_REQ}white-space:nowrap;opacity:${r.reqs ? 1 : .4}">${r.reqs ? r.reqs + 'r' : '–'}</b>` +
      `<span style="flex:1 1 0;min-width:0;${PERF_LINE_CSS}color:${color}">${perfEscape(r.name)}` +
      (r.limited ? ` <span style="color:${PERF_C.bad}" title="${perfT('perfTip429', 'Requests that got HTTP 429')}">429×${r.limited}</span>` : '') + `</span>` +
      `<span style="${PERF_COL_LAYOUT}white-space:nowrap;color:${PERF_C.warn}">${g && g.forced >= 5 ? Math.round(g.forced) + 'ms' : ''}</span></div>`
    );
  }).join('');
  const reqCount = perfOverlay.requests.length;
  const ui = perfOverlay.ui;
  // Title row on top, scrolling rows in the middle (game scrollbar), totals pinned at the bottom (like a table's total row).
  // Each part keeps its own node, so the scroll position survives a rewrite and unchanged markup costs nothing.
  const dim = 'opacity:.6;';
  const stat = (label, value) => `<span style="white-space:nowrap"><span style="${dim}">${label}</span> <b>${value}</b></span>`;
  perfSetHtml(ui.listTitle,
    `<span style="${PERF_COL_SCRIPT}${dim}" title="${perfT('perfTipScript', 'Script time in slow frames (last {window})').replace('{window}', PERF_CPU_WINDOW_LABEL)}">Script</span>` +
    `<span style="${PERF_COL_REQ}${dim}" title="${perfT('perfTipReq', 'API requests in the last 10s')}">Req</span>` +
    `<span style="flex:1 1 0;min-width:0;${dim}" title="${perfT('perfTipName', 'Mod or part of the game. The bar behind a row is its share of all script time.')}">Name</span>` +
    `<span style="${PERF_COL_LAYOUT}${dim}" title="${perfT('perfTipLayout', 'Forced style/layout time caused by its scripts (shown from 5ms)')}">Layout</span>`);
  perfSetHtml(ui.listRows, html || '<div style="opacity:.6;padding:0 3px">nothing slow yet</div>');
  ui.listTotals.title = `${Math.round(agg.scriptMs)}ms of ${Math.round(agg.frameMs)}ms in slow frames was script; the rest was style/layout/paint/GC (last ${PERF_CPU_WINDOW_LABEL}, saved across refreshes).`;
  perfSetHtml(ui.listTotals,
    (perfOverlay.loafType ? stat('Slow frames', `${agg.frames}`) : '') +
    stat('Script', `${Math.round(agg.scriptMs)} / ${Math.round(agg.frameMs)}ms`) +
    stat('Requests', reqCount));
}

// The one-line culprit for the compact view: top script when frames are janky, else top API requester when
// the request budget is nearly spent. Null while everything is healthy.
// modOnly (minimized view): only name other mods, since the game's own scripts and requests can't be fixed from here
// and the debugger itself would just be noise.
function perfFindSuspect(now, janky, rateHigh, modOnly) {
  if (janky) {
    const g = perfAggregateCpu(now).groups.find((x) => !modOnly || (x.source === 'mod' && x.name !== 'Mod_Settings'));
    // Short total ("3.4s/15m") so the name keeps its room in a narrow panel.
    const total = g && (g.total >= 1000 ? `${(g.total / 1000).toFixed(1)}s` : `${Math.round(g.total)}ms`);
    if (g) return { source: g.source, name: g.name, text: `${total}/${PERF_CPU_WINDOW_LABEL.replace(' ', '')}`, tip: `${total} of script time in slow frames over the last ${PERF_CPU_WINDOW_LABEL}\n${perfTopInvokers(g, 3).join('\n')}` };
  }
  if (rateHigh) {
    const counts = new Map();
    perfOverlay.requests.forEach((r) => {
      if (modOnly && (r.source !== 'mod' || r.name === 'Mod_Settings')) return;
      const k = `${r.source}|${r.name}`;
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top) {
      const [source, name] = top[0].split('|');
      return { source, name, text: `${top[1]} req/10s`, tip: perfT('perfTipTopRequester', 'Biggest API requester in the last 10s') };
    }
  }
  return null;
}

function renderPerfOverlay() {
  const ui = perfOverlay.ui;
  if (!ui) return;
  const now = performance.now();
  perfOverlay.lastRenderAt = now;
  const rate = perfCurrentRate(now);
  if (rate > perfOverlay.peak) perfOverlay.peak = rate;
  const rateColor = perfHealthColor(1 - rate / PERF_RATE_LIMIT);
  const fpsColor = perfHealthColor(perfOverlay.fps / PERF_FPS_GOOD);
  const fill = Math.min(100, Math.round((rate / PERF_RATE_LIMIT) * 100));
  const lastCap = perfOverlay.captures[perfOverlay.captures.length - 1];
  perfSampleMemory(now);
  const fs = perfFrameStats(now);
  const heap = perfOverlay.heap;
  const heapNow = heap.length ? heap[heap.length - 1].v / 1048576 : 0;
  const heapDelta = heap.length > 1 ? heapNow - heap[0].v / 1048576 : 0;
  // Minimized: only an alert for what is wrong right now, and not for the game's own scripts. Maximized names those too.
  const compact = !!config.perfOverlayMinimized;
  const full = !compact;
  // The alert slot is always reserved so the panel keeps one fixed size and never jumps: it holds at most ONE
  // alert, most urgent first, or a quiet status when all is well.
  const alertRow = (color, text, tip) =>
    `<div style="display:flex;gap:4px" title="${perfEscape(tip || '')}"><span style="flex:none">${perfIcon('warning')}</span>` +
    `<span style="flex:1 1 0;min-width:0;${PERF_LINE_CSS}color:${color}">${text}</span></div>`;
  const lag = perfOverlay.fps < 30 || fs.p95 > 33;
  const rateHigh = rate >= PERF_RATE_LIMIT * 2 / 3;
  let alertHtml = '';
  if (lastCap && Date.now() - lastCap.ts < 60000) {
    alertHtml = alertRow(PERF_C.bad, `API limit hit ${new Date(lastCap.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`, perfT('perfTipLimitReached', 'The request limit was reached in the last minute'));
  } else {
    const s = perfFindSuspect(now, lag, rateHigh, compact);
    if (s) alertHtml = alertRow(PERF_SOURCE_COLOR[s.source], `${perfEscape(s.name)} <span style="color:${PERF_C.text}">${s.text}</span>`, s.tip);
    else if (lag) alertHtml = alertRow(PERF_C.bad, `Lag: p95 ${fs.p95.toFixed(0)}ms`, perfT('perfTipLag', 'Frame time over the last 10s is high'));
    else if (heapDelta > 30) alertHtml = alertRow(PERF_C.warn, `Memory +${heapDelta.toFixed(0)}MB/min`, perfT('perfTipHeap', 'JS heap grew quickly over the last minute'));
  }
  if (!alertHtml) {
    alertHtml = `<div style="${PERF_LINE_CSS}line-height:16px;opacity:.7" title="${perfT('perfTipNoIssues', 'No problems detected right now')}">` +
      `<span style="color:${PERF_C.good}">✓</span> No issues` +
      (full && perfOverlay.rateLimited ? ` · <span style="color:${PERF_C.bad}">429×${perfOverlay.rateLimited} seen</span>` : '') + `</div>`;
  }
  // Two-column grid, the same in both views, grouped by topic: rendering (FPS, p95, max, jank), API (req, peak),
  // memory (heap, nodes). Left cells align left, right cells align right; label is dim, value is colored by health.
  const cell = (label, value, color, tip, right) =>
    `<div style="${PERF_LINE_CSS}${right ? 'text-align:right;' : ''}" title="${perfEscape(tip)}">` +
    `<span style="opacity:.6">${label}</span> <b style="color:${color}">${value}</b></div>`;
  const nodes = perfOverlay.dom >= 1000 ? `${(perfOverlay.dom / 1000).toFixed(1)}k` : perfOverlay.dom;
  // The heap change only appears maximized, and says over what period: a drop is just garbage collection.
  const heapText = !heap.length ? '–'
    : `${heapNow.toFixed(0)}MB` + (full ? ` <span style="font-weight:normal;color:${heapDelta > 20 ? PERF_C.bad : PERF_C.text}">(${heapDelta >= 0 ? '+' : ''}${heapDelta.toFixed(0)}/min)</span>` : '');
  // Short titles when minimized (narrow panel), spelled out when maximized.
  const L = (long, short) => (full ? long : short);
  const cells =
    cell('FPS', perfOverlay.fps, fpsColor, 'Frames per second') +
    cell(L('Frame p95', 'p95'), `${fs.p95.toFixed(0)}ms`, perfHealthColor(1 - (fs.p95 - 16.7) / 33), 'Frame time: 95% of frames in the last 10s were faster than this', true) +
    cell(L('Worst frame', 'max'), `${fs.worst.toFixed(0)}ms`, perfHealthColor(1 - fs.worst / 200), 'Slowest frame in the last 10s') +
    cell(L('Jank frames', 'jank'), fs.jank, fs.jank ? PERF_C.bad : PERF_C.text, `Frames slower than ${PERF_JANK_MS}ms in the last 10s`, true) +
    cell(L('Requests', 'req'), `${rate}/${PERF_RATE_LIMIT}`, rateColor, 'API requests in the last 10s') +
    cell(L('Peak requests', 'peak'), `${perfOverlay.peak}/${PERF_RATE_LIMIT}`, perfHealthColor(1 - perfOverlay.peak / PERF_RATE_LIMIT), 'Highest request count in any 10s since the debugger started', true) +
    cell(L('JS heap', 'heap'), heapText, PERF_C.text, 'JS heap in use, and its change over the last minute (Chromium only)') +
    cell(L('DOM nodes', 'nodes'), nodes, PERF_C.text, 'DOM nodes on the page', true);
  // Budget bar (maximized only): how much of the 30-per-10s allowance is in use right now.
  const budgetBar = full
    ? `<div style="height:4px;margin:3px 0;border-radius:2px;background:rgba(255,255,255,.15);overflow:hidden" title="${perfT('perfTipBudget', 'Share of the request limit in use right now')}">` +
      `<div style="height:100%;width:${fill}%;background:${rateColor}"></div></div>`
    : '';
  perfSetHtml(ui.body,
    `<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:8px;white-space:nowrap">${cells}</div>` +
    budgetBar +
    `<div style="height:16px;margin-top:2px;overflow:hidden">${alertHtml}</div>`);
  ui.frame.style.boxShadow = '0 2px 10px rgba(0,0,0,.6)' + (perfOverlay.captures.length
    ? `, 0 0 0 1px ${PERF_C.bad}`
    : rate >= PERF_RATE_LIMIT * 2 / 3 ? `, 0 0 0 1px ${rateColor}` : '');
  // Minimized hides the title bar; a discreet arrow (shown on hover) maximizes again.
  ui.header.style.display = compact ? 'none' : 'flex';
  ui.restoreBtn.style.display = compact ? 'block' : 'none';
  ui.detailsSection.style.display = compact ? 'none' : 'flex';
  // Minimized: the outer frame is the only border (a framed body inside it drew a second, doubled border).
  ui.body.className = compact ? '' : window.BAPanelStyle.classes.inset;
  ui.body.style.padding = compact ? '4px 6px' : '4px';
  ui.body.style.margin = compact ? '0' : '2px';
  perfSetMinimizeButton(ui.minBtn, compact);
  const size = config.perfOverlaySize;
  const customH = !!(full && size && size.h);
  // While a grip is dragged BAPanel owns the size; the next render must not snap it back to the saved one.
  if (!ui.el.classList.contains('resizing')) {
    ui.el.style.width = compact ? PERF_WIDTH_COMPACT : size && size.w ? `${Math.max(PERF_MIN_W, size.w)}px` : PERF_WIDTH_MAXIMIZED;
    ui.el.style.height = customH ? `${size.h}px` : '';
  }
  // With a custom height the list fills the panel; otherwise it is capped and the panel hugs its content.
  ui.list.style.maxHeight = customH ? 'none' : 'min(240px, 40vh)';
  // Only the Details section absorbs a custom height; otherwise it hugs its content, and the other sections never shrink.
  ui.detailsSection.style.flex = customH ? '1 1 0' : '0 0 auto';
  ui.detailsSection.style.minHeight = customH ? '190px' : ''; // frame + padding + button + the list's 120px minimum
  ui.el.querySelectorAll(':scope > [data-dir]').forEach((h) => { h.style.display = compact ? 'none' : ''; });
  renderPerfAdvanced(now);
  const btn = ui.copyBtn;
  const caps = perfOverlay.captures.length;
  ui.footer.style.display = compact ? 'none' : 'flex'; // Copy report is the main action: always there when maximized
  perfSetBtnTone(btn, caps ? 'red' : 'gray');
  if (!perfOverlay.copyBtnResetTimer) {
    perfSetText(btn, caps ? perfT('debuggerCopyReportHits', 'Copy report ({n} hits)').replace('{n}', caps) : perfT('debuggerCopyReport', 'Copy report'));
  }
  perfApplyLabels();
  // A wider/taller layout (maximize) must not push the panel off-screen.
  const layoutKey = `${full}|${caps > 0}`;
  if (layoutKey !== perfOverlay.layoutKey) {
    perfOverlay.layoutKey = layoutKey;
    const rect = ui.el.getBoundingClientRect();
    if (rect.right > window.innerWidth || rect.bottom > window.innerHeight) {
      setPerfOverlayPosition(ui.el, rect.left, rect.top);
    }
  }
}

function createPerfSampler() {
  return createFrameSampler({
    sampleMs: PERF_OVERLAY_REFRESH_MS,
    // A gap over 1s is a throttled or hidden tab, not a slow frame (the slow-frame list never shows it).
    onFrame: (ts, dt) => {
      if (dt < 1000) perfOverlay.frameDts.push({ t: ts, dt });
    },
    onSample: (fps) => {
      perfOverlay.fps = Math.round(fps);
      renderPerfOverlay();
    }
  });
}

function setPerfOverlayPosition(el, x, y) {
  const maxX = Math.max(0, window.innerWidth - el.offsetWidth);
  const maxY = Math.max(0, window.innerHeight - el.offsetHeight);
  const cx = Math.min(Math.max(0, x), maxX);
  const cy = Math.min(Math.max(0, y), maxY);
  el.style.left = cx + 'px';
  el.style.top = cy + 'px';
  el.style.bottom = 'auto';
  return { x: cx, y: cy };
}

// Size limits for the shared edge/corner grips (window.BAPanel).
const PERF_MIN_W = 270; // narrower clips the frame-stats and memory lines
const PERF_MAX_W = 520;
const PERF_MIN_H = 400; // header + stats + Details button + 120px list + footer, with 6px frames

function startPerfOverlay() {
  if (perfOverlay.active) return;
  perfOverlay.active = true;
  perfResetData();
  perfRestorePersisted();
  window.addEventListener('pagehide', perfFlushOnPageHide);
  perfOverlay.dom = 0;
  perfOverlay.domAt = -Infinity;
  startPerfSlowFrameObserver();
  startPerfDomChangeObserver();
  startPerfLagSampler();
  installPerfFetchHook();
  const PanelStyle = window.BAPanelStyle;
  PanelStyle.ensureStyles();
  // Same shell as Hunt Analyzer / Awaken Tracker (window.BAPanelStyle, content/client.js): a fixed shell (z-index 150,
  // above the board UI but below native menus and modals) around one game frame. Width is fixed so text can
  // ellipsize instead of resizing the panel on every refresh, and max-width keeps it inside narrow viewports.
  const el = document.createElement('div');
  el.id = PERF_OVERLAY_ID;
  el.className = PanelStyle.classes.shell;
  el.style.cssText = `left:6px;top:6px;width:${PERF_WIDTH_COMPACT};max-width:calc(100vw - 12px);`;
  const frame = document.createElement('div');
  frame.className = PanelStyle.classes.frame;
  frame.style.cssText = `padding:0;cursor:move;text-align:left;color:${PERF_C.text};`; // pixel-font-14 comes from the shared frame class
  el.appendChild(frame);
  // Values are <b>: the pixel font has no bold, so keep them regular and let the colour carry the emphasis.
  const styleEl = document.createElement('style');
  styleEl.id = PERF_STYLE_ID;
  styleEl.textContent =
    `#${PERF_OVERLAY_ID} b{font-weight:normal}` +
    `#${PERF_OVERLAY_ID} .perf-btn{min-height:25px;transition:filter .15s}` + // font and colour: the shared pixel-font-14 / text-whiteRegular classes
    `#${PERF_OVERLAY_ID} .perf-icon-btn{min-height:19px;height:19px;min-width:20px;padding:0 6px;flex:none}` +
    `#${PERF_OVERLAY_ID} .perf-btn.perf-confirm{background-color:#8b0000;background-image:none;color:#fff}` +
    `#${PERF_OVERLAY_ID} .perf-btn.perf-confirm:hover{filter:brightness(1.12)}` +
    `#${PERF_OVERLAY_ID} .perf-restore{opacity:0;transition:opacity .15s,color .15s}` +
    `#${PERF_OVERLAY_ID}:hover .perf-restore{opacity:1}` +
    `#${PERF_OVERLAY_ID} .perf-restore:hover{color:${PERF_C.bad}!important}`;
  document.head.appendChild(styleEl);
  perfOverlay.styleEl = styleEl;
  // Titled bar like the siblings' headers (it is also the drag handle), with minimize and close buttons
  // (close turns the overlay off and unticks the setting).
  const header = perfSection('display:flex;align-items:center;gap:4px;flex:none;padding:3px;cursor:move;user-select:none;');
  const title = document.createElement('span'); // text is set by perfApplyLabels
  title.className = 'pixel-font-16 text-whiteBrightest';
  title.style.cssText = `flex:1 1 0;min-width:0;${PERF_LINE_CSS}`; // white like the siblings' titles
  const iconBtnCss = 'cursor:pointer;';
  const closeBtn = perfMakeButton(iconBtnCss, () => {
    config.showPerfOverlay = false;
    saveConfig();
    const toggle = document.getElementById('perf-overlay-toggle');
    if (toggle) toggle.checked = false;
    stopPerfOverlay();
  });
  closeBtn.classList.add('perf-icon-btn');
  PanelStyle.setIcon(closeBtn, 'x');
  const minBtn = perfMakeButton(iconBtnCss, () => perfSetMinimized(!config.perfOverlayMinimized));
  minBtn.classList.add('perf-icon-btn');
  header.append(title, minBtn, closeBtn);
  // Bare "+" like Setup Manager's map-shortcuts toggle (no frame, text shadow); only visible while the panel is hovered.
  const restoreBtn = document.createElement('button');
  restoreBtn.type = 'button';
  restoreBtn.className = 'perf-restore';
  restoreBtn.textContent = '+';
  restoreBtn.style.cssText =
    "display:none;position:absolute;top:-2px;right:3px;z-index:2;cursor:pointer;padding:0;margin:0;min-width:0;min-height:0;" +
    "background:none;border:none;border-radius:0;color:#fff;font:bold 20px/1 'Courier New',monospace;text-shadow:1px 1px 0 #000,0 0 3px #000;";
  restoreBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    perfSetMinimized(false);
  });
  // body is rewritten every refresh; the buttons are persistent siblings so clicks are never lost mid-render.
  // Same layering as the siblings: regular frame, dark inset header, dark inset content sections.
  const body = perfSection('flex:none;padding:4px;');
  // Section title like Hunt Analyzer's (centred, accent colour); not a button, so it cannot be collapsed.
  const detailsTitle = document.createElement('div'); // text is set by perfApplyLabels
  detailsTitle.className = 'pixel-font-16 text-whiteBrightest';
  detailsTitle.style.cssText = `flex:none;text-align:center;margin-bottom:3px;${PERF_LINE_CSS}`;
  const list = document.createElement('div');
  list.className = PanelStyle.classes.inset;
  list.style.cssText =
    'display:none;flex-direction:column;flex:1 1 auto;min-height:120px;box-sizing:border-box;margin-top:4px;padding:0 2px;max-height:min(240px,40vh);' +
    'overflow:hidden;cursor:default;'; // title row, scrolling rows and totals are children (see renderPerfAdvanced)
  const listTitle = document.createElement('div');
  listTitle.style.cssText = 'display:flex;align-items:baseline;gap:4px;flex:none;padding:0 3px 1px;border-bottom:1px solid rgba(255,255,255,.15);';
  const listRows = document.createElement('div');
  listRows.style.cssText = 'padding-top:2px;';
  const listScroll = PanelStyle.scrollArea(listRows); // the game's own scrollbar, like the siblings' lists
  listScroll.style.flex = '1 1 auto';
  listScroll.style.minHeight = '0';
  const listTotals = document.createElement('div');
  listTotals.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:space-between;column-gap:8px;flex:none;padding:2px 3px 0;border-top:1px solid rgba(255,255,255,.15);';
  list.append(listTitle, listScroll, listTotals);
  // Two equal-width buttons, like Hunt Analyzer's Clear All / Copy Log row.
  const rowBtnCss = `flex:1 1 0;min-width:0;cursor:pointer;${PERF_LINE_CSS}`;
  const clearBtn = perfMakeButton(rowBtnCss, perfOnClearClick);
  const copyBtn = perfMakeButton(rowBtnCss, copyPerfCaptures);
  const footer = perfSection('display:none;flex:none;gap:8px;padding:4px;');
  footer.append(clearBtn, copyBtn); // Clear All first, like Hunt Analyzer's Clear All / Copy Log row
  // The Details title and its list share one framed section, like Hunt Analyzer's titled display sections.
  const detailsSection = perfSection('flex:0 0 auto;display:flex;flex-direction:column;padding:4px;overflow:hidden;');
  detailsSection.append(detailsTitle, list);
  frame.append(header, body, detailsSection, footer);
  el.appendChild(restoreBtn);
  document.body.appendChild(el);
  perfOverlay.ui = {
    el, frame, header, body, detailsSection, list, listTitle, listRows, listTotals, footer, copyBtn, minBtn, restoreBtn,
    labels: { title, closeBtn, clearBtn, restoreBtn, details: detailsTitle } // translatable, refreshed every render
  };
  const size = config.perfOverlaySize;
  if (size && size.w) el.style.width = `${size.w}px`;
  const pos = config.perfOverlayPos;
  if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
    setPerfOverlayPosition(el, pos.x, pos.y);
  }
  // Drag by the header, resize from the edges and corners (BAPanel keeps the panel in the viewport and has no
  // document listeners). The minimized view has no header: it drags by its body, and has a fixed size, so its grips are hidden.
  perfOverlay.panelControls?.destroy();
  perfOverlay.panelControls = window.BAPanel.attach(el, {
    dragHandle: el,
    limits: () => ({
      minWidth: PERF_MIN_W,
      maxWidth: Math.max(PERF_MIN_W, Math.min(PERF_MAX_W, window.innerWidth - 12)),
      minHeight: PERF_MIN_H,
      maxHeight: Math.max(PERF_MIN_H, window.innerHeight - 12)
    }),
    resizeLabel: perfT('resize', 'Resize'),
    onSave: ({ left, top, width, height }) => {
      config.perfOverlayPos = { x: left, y: top };
      if (width) config.perfOverlaySize = { w: width, h: height };
      saveConfig();
    }
  });
  renderPerfOverlay();
  perfOverlay.sampler = createPerfSampler();
  perfOverlay.sampler.start();
  // rAF is paused in background tabs; keep the request counter's window ageing out regardless.
  // Only renders when the frame tick has not (it is the one that keeps the panel fresh while the tab is visible).
  perfOverlay.refreshTimer = setInterval(() => {
    if (performance.now() - perfOverlay.lastRenderAt >= 900) renderPerfOverlay();
  }, 1000);
}

function stopPerfOverlay() {
  perfOverlay.active = false;
  if (perfOverlay.sampler) {
    perfOverlay.sampler.stop();
    perfOverlay.sampler = null;
  }
  if (perfOverlay.refreshTimer) {
    clearInterval(perfOverlay.refreshTimer);
    perfOverlay.refreshTimer = null;
  }
  clearTimeout(perfOverlay.copyBtnResetTimer);
  perfOverlay.copyBtnResetTimer = null;
  perfDisarmClear();
  window.removeEventListener('pagehide', perfFlushOnPageHide);
  if (perfPersistDirty) perfPersistNow();
  if (perfOverlay.panelControls) {
    perfOverlay.panelControls.destroy();
    perfOverlay.panelControls = null;
  }
  if (perfOverlay.ui) {
    perfOverlay.ui.el.remove();
    perfOverlay.ui = null;
    perfOverlay.layoutKey = '';
  }
  if (perfOverlay.styleEl) {
    perfOverlay.styleEl.remove();
    perfOverlay.styleEl = null;
  }
  perfResetData();
  stopPerfDomChangeObserver();
  if (perfOverlay.loafObserver) {
    perfOverlay.loafObserver.disconnect();
    perfOverlay.loafObserver = null;
  }
  perfOverlay.loafType = null;
  stopPerfLagSampler();
  uninstallPerfFetchHook();
}

// Playercount state
const PLAYER_COUNT_POLL_MS = 60000;
const PLAYER_ONLINE_RECORD_CHECK_MS = 15 * 60 * 1000;
const PLAYER_ONLINE_RECORD_TOAST_COOLDOWN_MS = 2 * 60 * 1000;
const PLAYER_ONLINE_RECORD_HISTORY_LIMIT = 5;

const playercountState = {
  currentPlayerCount: null,
  lastUpdateTime: null,
  onlineRecord: null,
  onlineRecordFetchSucceeded: false,
  recordToastBaselineReady: false,
  lastRecordToastAt: 0,
  updateInterval: null,
  recordCheckInterval: null,
  navOrderObserver: null
};

// Global update tracking
let lastGlobalUpdate = 0; // Track last global update across all observers
const GLOBAL_UPDATE_DEBOUNCE = 300; // Global debounce for all styling updates (ms)

// Pending async callbacks that need cancellation
const pendingAsyncCallbacks = {
  creatureObserver: null,
  battleBoardObserver: null
};

// Color options for max creatures (Tibia-themed)
const COLOR_OPTIONS = {
  prismatic: {
    name: 'Prismatic',
    textColor: 'rgb(255 128 255)',
    borderGradient: 'linear-gradient(135deg, #ff0000, #ff8000, #ffff00, #80ff00, #00ff80, #0080ff, #8000ff, #ff0080)',
    starColor: 'linear-gradient(135deg, #ff0000, #ff8000, #ffff00, #80ff00, #00ff80, #0080ff, #8000ff, #ff0080)'
  },
  demon: {
    name: 'Demonic',
    textColor: 'rgb(220 20 60)',
    borderGradient: 'linear-gradient(135deg, #8b0000, #dc143c, #ff1744, #b71c1c)',
    starColor: 'linear-gradient(135deg, #5a0000, #8b0000, #dc143c, #ff1744)'
  },
  ice: {
    name: 'Frosty',
    textColor: 'rgb(100 200 255)',
    borderGradient: 'linear-gradient(135deg, #0d47a1, #1976d2, #42a5f5, #80d8ff)',
    starColor: 'linear-gradient(135deg, #01579b, #0277bd, #29b6f6, #b3e5fc)'
  },
  poison: {
    name: 'Venomous',
    textColor: 'rgb(0 255 0)',
    borderGradient: 'linear-gradient(135deg, #1b5e20, #2e7d32, #43a047, #66bb6a)',
    starColor: 'linear-gradient(135deg, #0d3d0d, #1b5e20, #388e3c, #81c784)'
  },
  gold: {
    name: 'Divine',
    textColor: 'rgb(255 215 0)',
    borderGradient: 'linear-gradient(135deg, #f57f17, #fbc02d, #ffd54f, #fff59d)',
    starColor: 'linear-gradient(135deg, #f9a825, #fdd835, #ffee58, #fff9c4)'
  },
  undead: {
    name: 'Undead',
    textColor: 'rgb(200 150 255)',
    borderGradient: 'linear-gradient(135deg, #4a148c, #6a1b9a, #8e24aa, #ab47bc)',
    starColor: 'linear-gradient(135deg, #311b92, #512da8, #673ab7, #9575cd)'
  }
};

// =======================
// 4. Utility Functions
// =======================

// Calculate level from experience points
function getLevelFromExp(exp) {
  const expValue = Number(exp);
  if (!Number.isFinite(expValue) || expValue <= 0) return 1;
  const expToCurrentLevel = globalThis.state?.utils?.expToCurrentLevel;
  if (typeof expToCurrentLevel === 'function') {
    const level = Number(expToCurrentLevel(expValue));
    if (Number.isFinite(level) && level > 0) return Math.floor(level);
  }
  return 1;
}

// Chrome flexbox fix helper
function applyChromeFlex() {
  const headerSlot = document.querySelector(SELECTORS.HEADER_SLOT);
  if (!headerSlot) return;
  
  const headerContainer = headerSlot.querySelector('div');
  if (!headerContainer || !headerContainer.classList.contains('flex')) return;
  
  // Prevent flex wrapping
  headerContainer.style.flexWrap = 'nowrap';
  
  // Fix stamina button to prevent timer wrapping
  const staminaButton = headerContainer.querySelector('button[title="Stamina"]');
  if (!staminaButton) return;
  
  const staminaDiv = staminaButton.querySelector('div');
  if (staminaDiv) {
    staminaDiv.style.flexWrap = 'nowrap';
    staminaDiv.style.whiteSpace = 'nowrap';
    staminaDiv.style.minWidth = '0';
    staminaDiv.style.flexShrink = '0';
    staminaDiv.style.overflow = 'hidden';
  }
  
  console.log('[Mod Settings] Applied flex-nowrap fix for Chrome compatibility');
}

// Monster utility functions
function isEliteMonster(monster) {
  return monster.ad === GAME_CONSTANTS.MAX_STAT_VALUE && 
         monster.ap === GAME_CONSTANTS.MAX_STAT_VALUE && 
         monster.armor === GAME_CONSTANTS.MAX_STAT_VALUE && 
         monster.hp === GAME_CONSTANTS.MAX_STAT_VALUE && 
         monster.magicResist === GAME_CONSTANTS.MAX_STAT_VALUE && 
         monster.tier === GAME_CONSTANTS.MAX_TIER;
}

function getCreatureGameId(imgElement) {
  // Match both regular and shiny portraits: /46.png or /46-shiny.png
  const match = imgElement.src.match(/\/(\d+)(?:-shiny)?\.png$/);
  return match ? parseInt(match[1], 10) : null;
}

function isShinyCreature(imgElement) {
  return imgElement.src.includes('-shiny.png');
}

/** Max-creatures star (mod) or game elite overlay (`data-rarity="6"`). */
function inferWantsEliteFromCreatureSlot(containerSlot) {
  if (!containerSlot) return false;
  if (containerSlot.querySelector('img[data-max-creatures="true"]')) return true;
  const rarityEl = containerSlot.querySelector('.has-rarity');
  const r = parseInt(rarityEl?.getAttribute('data-rarity') || '', 10);
  if (r === GAME_CONSTANTS.ELITE_RARITY_LEVEL) return true;
  const textRarityEl = containerSlot.querySelector('.has-rarity-text');
  const r2 = parseInt(textRarityEl?.getAttribute('data-rarity') || '', 10);
  return r2 === GAME_CONSTANTS.ELITE_RARITY_LEVEL;
}

/**
 * Keep in sync with Depot Manager `bestiaryDuplicateDomAmbiguous` (same predicate).
 * @param {boolean} wantsElite
 * @param {number} rarityOverlay - parsed `data-rarity` (NaN if missing)
 */
function bestiaryDuplicateDomAmbiguous(wantsElite, rarityOverlay) {
  if (wantsElite) return false;
  if (rarityOverlay === GAME_CONSTANTS.ELITE_RARITY_LEVEL) return false;
  return !Number.isFinite(rarityOverlay) || rarityOverlay < GAME_CONSTANTS.ELITE_RARITY_LEVEL;
}

/**
 * When the slot shows no elite signal and overlay rarity is not 6, max-tier and elite often look identical
 * (same data-rarity). Match duplicates by game list order only (exp → name → createdAt).
 */
function creatureSlotDomAmbiguousDuplicates(containerSlot) {
  if (!containerSlot) return true;
  const wantsElite = inferWantsEliteFromCreatureSlot(containerSlot);
  const rarityEl = containerSlot.querySelector('.has-rarity');
  const r = parseInt(rarityEl?.getAttribute('data-rarity') || '', 10);
  return bestiaryDuplicateDomAmbiguous(wantsElite, r);
}

/**
 * Portrait src and level are authoritative for duplicate disambiguation (shiny path, level span).
 * Prevents picking a shiny save instance when the cell shows a non-shiny portrait (or vice versa).
 */
function filterMonstersForCreaturePortrait(monsters, creatureImg, displayedLevel) {
  if (!Array.isArray(monsters) || !creatureImg) return monsters;
  const wantsShiny = creatureImg.src.includes('-shiny');
  let out = monsters.filter((m) => Boolean(m.shiny) === wantsShiny);
  if (out.length === 0) out = monsters;
  if (displayedLevel != null && Number.isFinite(displayedLevel)) {
    const byLevel = out.filter((m) => getLevelFromExp(m.exp || 0) === displayedLevel);
    if (byLevel.length > 0) out = byLevel;
  }
  return out;
}

function getPlayerMonsters() {
  return globalThis.state?.player?.getSnapshot()?.context?.monsters || [];
}

// DOM utility functions
function getVisibleCreatures() {
  return document.querySelectorAll(SELECTORS.CREATURE_IMG);
}

function getCreatureElements(parentElement) {
  return {
    starImg: parentElement.querySelector(SELECTORS.STAR_TIER_4),
    rarityDiv: parentElement.querySelector(SELECTORS.RARITY_DIV),
    textRarityEl: parentElement.querySelector(SELECTORS.RARITY_TEXT),
    levelEl: parentElement.querySelector(SELECTORS.LEVEL_SPAN)
  };
}

function getCreatureLevel(levelElement) {
  return levelElement?.textContent.trim();
}

// Check if scroll is locked at level 2 or above (modals/dialogs)
// Level 1 (context menus) still get styling; higher locks block bulk portrait updates
// When unlocked, the attribute is removed (returns null), which evaluates to false
function isScrollLocked() {
  const scrollLocked = document.body.getAttribute('data-scroll-locked');
  return scrollLocked >= '2';
}

function shouldSkipScrollLocked(options) {
  return !options?.ignoreScrollLock && isScrollLocked();
}

// CSS template system
const CSS_TEMPLATES = {
  maxCreatures: (colorOption, colorKey) => `
    .has-rarity[data-rarity="${GAME_CONSTANTS.ELITE_RARITY_LEVEL}"][data-max-creatures="true"][data-max-creatures-color="${colorKey}"] {
      border: 2px solid;
      border-image: ${colorOption.borderGradient} 1;
      background: linear-gradient(135deg, rgba(255,255,255,0.1), rgba(255,255,255,0.05));
      box-shadow: 0 0 6px ${colorOption.textColor}30, inset 0 0 6px ${colorOption.textColor}15;
    }
    .rarity-shiny[data-max-creatures="true"][data-max-creatures-color="${colorKey}"],
    .rarity-hundo[data-max-creatures="true"][data-max-creatures-color="${colorKey}"],
    .rarity-awaken[data-max-creatures="true"][data-max-creatures-color="${colorKey}"] {
      border: 2px solid;
      border-image: ${colorOption.borderGradient} 1;
      box-shadow: 0 0 6px ${colorOption.textColor}30, inset 0 0 6px ${colorOption.textColor}15;
    }
    .has-rarity-text[data-rarity="${GAME_CONSTANTS.ELITE_RARITY_LEVEL}"][data-max-creatures="true"][data-max-creatures-color="${colorKey}"] {
      --tw-text-opacity: 1;
      color: ${colorOption.textColor};
      text-shadow: 0 0 8px ${colorOption.textColor}, 0 0 16px ${colorOption.textColor}80;
    }
    img[data-max-creatures="true"][data-max-creatures-color="${colorKey}"] {
      background: ${colorOption.starColor};
      background-clip: content-box;
      border-radius: 2px;
      box-shadow: 0 0 6px ${colorOption.textColor}60;
      filter: brightness(1.2) saturate(1.3);
    }
  `,
  maxShinies: (colorOption, colorKey) => `
    .has-rarity[data-max-shinies="true"][data-max-shinies-color="${colorKey}"] {
      border: 2px solid;
      border-image: ${colorOption.borderGradient} 1;
      background: linear-gradient(135deg, rgba(255,255,255,0.1), rgba(255,255,255,0.05));
      box-shadow: 0 0 6px ${colorOption.textColor}30, inset 0 0 6px ${colorOption.textColor}15;
    }
    .rarity-shiny[data-max-shinies="true"][data-max-shinies-color="${colorKey}"],
    .rarity-hundo[data-max-shinies="true"][data-max-shinies-color="${colorKey}"],
    .rarity-awaken[data-max-shinies="true"][data-max-shinies-color="${colorKey}"] {
      border: 2px solid;
      border-image: ${colorOption.borderGradient} 1;
      box-shadow: 0 0 6px ${colorOption.textColor}30, inset 0 0 6px ${colorOption.textColor}15;
    }
    .has-rarity-text[data-max-shinies="true"][data-max-shinies-color="${colorKey}"] {
      --tw-text-opacity: 1;
      color: ${colorOption.textColor};
      text-shadow: 0 0 8px ${colorOption.textColor}, 0 0 16px ${colorOption.textColor}80;
    }
    img[alt="creature"][data-max-shinies="true"][data-max-shinies-color="${colorKey}"] {
      filter: brightness(1.2) saturate(1.3);
      box-shadow: 0 0 6px ${colorOption.textColor}60;
    }
  `
};

function generateMaxCreaturesCSS(colorOption, colorKey) {
  return CSS_TEMPLATES.maxCreatures(colorOption, colorKey);
}

function generateMaxShiniesCSS(colorOption, colorKey) {
  return CSS_TEMPLATES.maxShinies(colorOption, colorKey);
}

function generateSealedCreaturesCSS(colorOption, colorKey) {
  return `
    .rarity-sealed[data-sealed-creatures="true"][data-sealed-creatures-color="${colorKey}"] {
      border: 2px solid;
      border-image: ${colorOption.borderGradient} 1;
      background: linear-gradient(135deg, rgba(255,255,255,0.1), rgba(255,255,255,0.05));
      box-shadow: 0 0 6px ${colorOption.textColor}30, inset 0 0 6px ${colorOption.textColor}15;
      opacity: 0.8;
    }
  `;
}

function upsertFeatureStyle({ idPrefix, colorKey, cssText, replaceAllColors = false }) {
  if (replaceAllColors) {
    Object.keys(COLOR_OPTIONS).forEach((color) => {
      document.getElementById(`${idPrefix}-${color}-style`)?.remove();
    });
  } else if (document.getElementById(`${idPrefix}-${colorKey}-style`)) {
    return;
  }
  const styleId = `${idPrefix}-${colorKey}-style`;
  const style = ensureStyleTag(styleId, { root: document.head });
  style.textContent = cssText;
}

// Helper function to get inventory border style HTML based on setting
function getInventoryBorderStyle(borderStyleName) {
  if (!borderStyleName || borderStyleName === 'Original') {
    return '';
  }
  
  // Map display names to COLOR_OPTIONS keys
  const styleMap = {
    'Demonic': 'demon',
    'Frosty': 'ice',
    'Venomous': 'poison',
    'Divine': 'gold',
    'Undead': 'undead',
    'Prismatic': 'prismatic'
  };
  
  const colorKey = styleMap[borderStyleName];
  if (!colorKey || !COLOR_OPTIONS[colorKey]) {
    return '';
  }
  
  const colorOption = COLOR_OPTIONS[colorKey];
  const borderStyle = [
    'border: 2px solid',
    `border-image: ${colorOption.borderGradient} 1`,
    'background: linear-gradient(135deg, rgba(255,255,255,0.1), rgba(255,255,255,0.05))',
    `box-shadow: 0 0 6px ${colorOption.textColor}30, inset 0 0 6px ${colorOption.textColor}15`
  ].join('; ');
  
  return `<div class="has-rarity absolute inset-0 z-1 opacity-80 pointer-events-none" data-rarity="5" data-max-shinies="true" data-max-shinies-color="${colorKey}" data-mod-inventory-border="true" style="${borderStyle}"></div>`;
}

function normalizeInventoryModSlotHoverClasses(slot) {
  if (!(slot instanceof HTMLElement)) return;
  let className = slot.className || '';
  className = className
    .replace(/data-\[disabled=true\]/g, "data-[disabled='true']")
    .replace(/data-\[highlighted=true\]/g, "data-[highlighted='true']")
    .replace(/data-\[hoverable=true\]/g, "data-[hoverable='true']");
  if (className !== slot.className) {
    slot.className = className;
  }
}

// Expose globally for other mods
window.getInventoryBorderStyle = getInventoryBorderStyle;

function refreshInventoryModButtonBorderStyle(options = {}) {
  const forceBorderRebuild = options.forceBorderRebuild === true;
  const borderHtml = getInventoryBorderStyle(config.inventoryBorderStyle);
  const wantsCustomBorder = Boolean(borderHtml);

  const inventoryModButtons = Array.from(document.querySelectorAll('button')).filter((button) => {
    if (!(button instanceof HTMLElement)) return false;
    return Array.from(button.classList).some((className) => className.endsWith('-inventory-button'));
  });

  inventoryModButtons.forEach((button) => {
    const slot = button.querySelector(':scope > .container-slot');
    if (!slot) return;
    normalizeInventoryModSlotHoverClasses(slot);

    const existingBorder = slot.querySelector(':scope > [data-mod-inventory-border="true"]');
    if (!wantsCustomBorder) {
      existingBorder?.remove();
      // Original: do not clip the native white hover border.
      if (slot.style.overflow === 'hidden') {
        slot.style.removeProperty('overflow');
      }
      return;
    }

    if (slot.style.position !== 'relative') {
      slot.style.position = 'relative';
    }
    if (slot.style.overflow !== 'hidden') {
      slot.style.overflow = 'hidden';
    }
    if (forceBorderRebuild || !existingBorder) {
      existingBorder?.remove();
      slot.insertAdjacentHTML('beforeend', borderHtml);
    }
  });
}

function refreshModBarButtonLabels() {
  if (window.BestiaryModAPI?.ui?.refreshModButtonLabels) {
    window.BestiaryModAPI.ui.refreshModButtonLabels();
  }
}

function getInventoryModButtonClassesInDom() {
  const classes = new Set();
  document.querySelectorAll('button').forEach((button) => {
    if (!(button instanceof HTMLElement)) return;
    button.classList.forEach((className) => {
      if (className.endsWith('-inventory-button')) {
        classes.add(className);
      }
    });
  });
  return classes;
}

function trackInventoryModButtons() {
  const classesInDom = getInventoryModButtonClassesInDom();
  classesInDom.forEach((className) => inventoryModButtonsState.knownClasses.add(className));
  return classesInDom;
}

function triggerInventoryModButtonsRecovery() {
  const inventoryContainer = document.querySelector('.container-inventory-4');
  if (!inventoryContainer) return false;

  // Use a hidden button-shaped probe so mods that specifically watch for
  // "button.focus-style-visible" insertions (like Autoscroller) are nudged.
  const probe = document.createElement('button');
  probe.type = 'button';
  probe.className = 'focus-style-visible active:opacity-70';
  probe.setAttribute('data-mod-settings-inventory-refresh', 'true');
  probe.tabIndex = -1;
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'display:none !important; width:0; height:0; padding:0; margin:0; border:0;';
  inventoryContainer.appendChild(probe);
  scheduleTimeout(() => probe.remove(), 0);
  return true;
}

function verifyInventoryModButtonsIntegrity(source = 'unknown') {
  // Keep mod inventory slot hover/border styles in sync (independent of Persistent Inventory).
  refreshInventoryModButtonBorderStyle();
  refreshInventoryHotkeyBadges();
  applyInventoryColumnsStyle();
  hideTrailingInventoryEmptySlots();

  if (!config.persistentInventory) return;
  if (!findInventoryWidgetRoot()) return;

  const classesInDom = trackInventoryModButtons();
  const baselineClasses = Array.from(inventoryModButtonsState.knownClasses).filter((className) =>
    EXPECTED_INVENTORY_MOD_BUTTON_CLASSES.includes(className)
  );
  const missingClasses = baselineClasses.filter((className) => !classesInDom.has(className));
  if (missingClasses.length === 0) {
    inventoryModButtonsState.missingRetryCount.clear();
    return;
  }

  const recoverableMissingClasses = missingClasses.filter((className) => {
    const retries = inventoryModButtonsState.missingRetryCount.get(className) || 0;
    return retries < 4;
  });
  if (recoverableMissingClasses.length === 0) return;

  if (recoverableMissingClasses.includes('autoscroller-inventory-button')) {
    try {
      window.Autoscroller?.reinjectButton?.('mod-settings-missing-check');
      window.dispatchEvent(new CustomEvent('autoscroller:reinject-button'));
    } catch (error) {
      console.warn('[Mod Settings] Persistent inventory: autoscroller reinject hook failed', error);
    }
  }

  if (recoverableMissingClasses.includes('auto-inventory-button')) {
    try {
      window.DiceRoller?.reinjectButton?.('mod-settings-missing-check');
      window.dispatchEvent(new CustomEvent('dice-roller:reinject-button'));
    } catch (error) {
      console.warn('[Mod Settings] Persistent inventory: dice roller reinject hook failed', error);
    }
  }

  if (recoverableMissingClasses.includes('better-forge-inventory-button')) {
    try {
      window.BetterForge?.reinjectButton?.('mod-settings-missing-check');
      window.dispatchEvent(new CustomEvent('better-forge:reinject-button'));
    } catch (error) {
      console.warn('[Mod Settings] Persistent inventory: better forge reinject hook failed', error);
    }
  }

  const now = Date.now();
  if (now - inventoryModButtonsState.lastRecoveryAt < 1500) return;
  inventoryModButtonsState.lastRecoveryAt = now;

  console.log('[Mod Settings] Persistent inventory: missing mod inventory buttons, forcing refresh', {
    source,
    missingClasses: recoverableMissingClasses
  });

  const triggered = triggerInventoryModButtonsRecovery();
  if (!triggered) return;

  recoverableMissingClasses.forEach((className) => {
    const retries = inventoryModButtonsState.missingRetryCount.get(className) || 0;
    inventoryModButtonsState.missingRetryCount.set(className, retries + 1);
  });

  scheduleTimeout(() => {
    refreshInventoryModButtonBorderStyle();
    const updatedClasses = trackInventoryModButtons();
    recoverableMissingClasses.forEach((className) => {
      if (updatedClasses.has(className)) {
        inventoryModButtonsState.missingRetryCount.delete(className);
      }
    });
  }, 120);
}

function startInventoryModButtonsObserver() {
  if (isPausedForAnalysis) return null;
  if (observers.inventoryModButtons) return observers.inventoryModButtons;

  const observer = new MutationObserver(() => {
    if (isPausedForAnalysis) return;
    if (inventoryModButtonsState.verifyDebounceTimeout) {
      clearTimeout(inventoryModButtonsState.verifyDebounceTimeout);
      activeTimeouts.delete(inventoryModButtonsState.verifyDebounceTimeout);
    }

    inventoryModButtonsState.verifyDebounceTimeout = scheduleTimeout(() => {
      inventoryModButtonsState.verifyDebounceTimeout = null;
      verifyInventoryModButtonsIntegrity('mutation-observer');
    }, 120);
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true, ignoreBoardChurn: true
  });

  trackInventoryModButtons();
  scheduleTimeout(() => verifyInventoryModButtonsIntegrity('observer-start'), 250);
  return observer;
}

// Parse stamina values from DOM elements
function parseStaminaValues(parentSpan) {
  const staminaSpans = parentSpan.querySelectorAll(SELECTORS.STAMINA_CHILD_SPANS);
  if (staminaSpans.length < 2) {
    return null;
  }
  
  const currentStamina = parseInt(staminaSpans[0].textContent.trim());
  const maxStaminaText = staminaSpans[1].textContent.trim();
  const maxStamina = parseInt(maxStaminaText.replace('/', ''));
  
  if (isNaN(currentStamina) || isNaN(maxStamina)) {
    return null;
  }
  
  return { current: currentStamina, max: maxStamina };
}

// Calculate time until stamina is full
function calculateStaminaReadyTime(current, max) {
  if (current >= max) {
    return t('mods.betterUI.staminaFullText');
  }
  
  const minutesRemaining = max - current;
  if (minutesRemaining <= 0) {
    return t('mods.betterUI.staminaFullText');
  }
  
  const readyTime = new Date(Date.now() + minutesRemaining * GAME_CONSTANTS.STAMINA_REGEN_MINUTES * 60000);
  
  const hours = readyTime.getHours().toString().padStart(2, '0');
  const minutes = readyTime.getMinutes().toString().padStart(2, '0');
  
  return `${hours}:${minutes}`;
}

// Check if update should be throttled
function shouldThrottleUpdate() {
  const now = Date.now();
  if (now - timerState.lastUpdateTime < THROTTLE_SETTINGS.UPDATE) {
    return true;
  }
  timerState.lastUpdateTime = now;
  return false;
}

// Check if global styling update should be skipped (prevents redundant observer triggers)
function shouldSkipGlobalUpdate(source = 'unknown') {
  const now = Date.now();
  const timeSinceLastUpdate = now - lastGlobalUpdate;
  
  if (timeSinceLastUpdate < GLOBAL_UPDATE_DEBOUNCE) {
    console.log(`[Mod Settings] Skipping ${source} update - recent global update ${timeSinceLastUpdate}ms ago`);
    return true;
  }
  
  lastGlobalUpdate = now;
  return false;
}

// Schedule timeout and track it for cleanup
function scheduleTimeout(callback, delay) {
  const timeoutId = setTimeout(callback, delay);
  activeTimeouts.add(timeoutId);
  return timeoutId;
}

// Disconnect observer helper for cleanup
function disconnectObserver(observer, name, options = {}) {
  if (observer) {
    try {
      observer.disconnect();
      if (!options.silent) {
        console.log(`[Mod Settings] ${name} observer disconnected`);
      }
    } catch (error) {
      console.warn(`[Mod Settings] Error disconnecting ${name} observer:`, error);
    }
  }
  return null;
}

// Create throttled MutationObserver with leading+trailing execution
function createThrottledObserver(processCallback, throttleDelay = 50) {
  let lastProcessTime = 0;
  let pendingTimer = null;
  let pendingMutations = [];
  
  return new MutationObserver((mutations) => {
    const now = Date.now();
    
    pendingMutations.push(...mutations);
    
    // Leading edge: Execute immediately if enough time has passed
    if (now - lastProcessTime >= throttleDelay) {
      const mutationsToProcess = [...pendingMutations];
      pendingMutations = [];
      processCallback(mutationsToProcess);
      lastProcessTime = now;
    } else {
      // Trailing edge: Schedule for later to catch final mutations
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        activeTimeouts.delete(pendingTimer);
      }
      
      pendingTimer = scheduleTimeout(() => {
        const mutationsToProcess = [...pendingMutations];
        pendingMutations = [];
        processCallback(mutationsToProcess);
        lastProcessTime = Date.now();
        activeTimeouts.delete(pendingTimer);
        pendingTimer = null;
      }, throttleDelay - (now - lastProcessTime));
    }
  });
}

function saveConfig() {
  try {
    // Save to localStorage
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    // Update global exposure
    window.betterUIConfig = config;
    // The background worker can't read page localStorage; the injector mirrors this
    // flag into extension storage so its browser-error-page recovery honours it.
    window.postMessage({ from: 'BA_AUTO_RELOAD_PREF', disabled: config.disableAutoReload === true }, window.location.origin);
    console.log('[Mod Settings] Configuration saved to localStorage:', redactedConfigForLog(config));
  } catch (error) {
    console.error('[Mod Settings] Error saving config:', error);
  }
}

function notifySetupShortcutsAndHoverChanged(enabled) {
  window.dispatchEvent(new CustomEvent('betterUISetupShortcutsAndHoverChanged', {
    detail: { enabled: enabled === true }
  }));
}

function notifyQuestHelpersChanged(disabled) {
  window.dispatchEvent(new CustomEvent('betterUIQuestHelpersChanged', {
    detail: { disabled: disabled === true }
  }));
}

// Shared localStorage JSON read/write — every settings sub-feature that persists its own
// small blob (depot, automator, hunt analyzer, mod coordination, map history) used to
// hand-roll its own try/JSON.parse/fallback and JSON.stringify/setItem; centralized here so
// error handling only needs to change in one place.
function readJSONFromStorage(key, fallback, { onError } = {}) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : (typeof fallback === 'function' ? fallback() : fallback);
  } catch (error) {
    if (onError) onError(error);
    return typeof fallback === 'function' ? fallback() : fallback;
  }
}

function writeJSONToStorage(key, value, { onError } = {}) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    if (onError) onError(error);
    return false;
  }
}

// Shared "get style tag by id, create + append if missing" — several features each inject
// their own single <style> tag and used to hand-roll this same lookup/create/append dance.
function ensureStyleTag(id, { root = document.documentElement } = {}) {
  let styleEl = document.getElementById(id);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = id;
    root.appendChild(styleEl);
  }
  return styleEl;
}

const DEPOT_CONFIG_STORAGE_KEY = 'depot-manager-config';
const DEPOT_DEFAULT_CONFIG = {
  enableFavorites: false,
  favoriteSymbol: 'star',
  enableCreatureDepot: true
};

function readDepotConfigFromStorage() {
  const raw = readJSONFromStorage(DEPOT_CONFIG_STORAGE_KEY, null);
  return raw ? Object.assign({}, DEPOT_DEFAULT_CONFIG, raw) : { ...DEPOT_DEFAULT_CONFIG };
}

function writeDepotConfigToStorage(next) {
  const ok = writeJSONToStorage(DEPOT_CONFIG_STORAGE_KEY, next, {
    onError: (e) => console.error('[Mod Settings] Error saving Depot config:', e)
  });
  if (!ok) return;
  if (typeof window !== 'undefined') {
    window.depotManagerConfig = next;
  }
  if (window.depotManager && typeof window.depotManager.reloadDepotConfigFromStorage === 'function') {
    window.depotManager.reloadDepotConfigFromStorage();
  }
}

// =======================
// 4.4. Private runs repository (admin-only suggested runs in Highscore Improvements)
// =======================
// Reads a private GitHub repository of analysed board solutions through the contents API.
// Firebase admins only (config/admins): the repository is private, so the admin types its
// name and their own token in Mod Settings; nothing is shipped. Requests go through the
// background worker (BestiaryModAPI.util.fetchRunsRepoFile).
//
// solution-index.json summarises every solution (map, floor, runs, victories, min ticks, rank
// points, ...), so ranking runs from that one file. A solution's board lives in its own small
// file and is fetched only for the few runs that are actually shown.

const RUNS_REPO_INDEX_PATH = 'solution-index.json';
const RUNS_REPO_INDEX_TTL_MS = 10 * 60 * 1000;
const RUNS_REPO_ADMIN_RECHECK_MS = 30 * 1000;
const RUNS_SITE_MAX_PER_CATEGORY = 3; // runs listed per category in Highscore Improvements
const RUNS_SITE_BEST_MAX_TRIES = 8; // credited candidates whose boards are checked per automatic pick
const RUNS_SITE_MAX_LOADS = 24; // board files downloaded per pick or goal while looking for credited runs

let runsSiteAdmin = false;
let runsSiteAdminKnown = false; // Firebase answered; a definite answer is never asked for again
let runsSiteAdminCheckedAt = 0;
let runsSiteIndex = null; // { at, byMap: Map<mapName, solution[]>, floorSets: Map<mapName, { from, to }[]>, count }
let runsSiteIndexPromise = null;
const runsSiteBoards = new Map(); // solution path -> Promise<{ board, credit }>

// The popup hides admin-only patch notes from everyone else; it cannot ask Firebase itself, so the
// answer is mirrored into extension storage by the injector. (Cosmetic only, not an access check.)
function mirrorAdminStatus(isAdmin) {
  window.postMessage({ from: 'BA_ADMIN_STATUS', isAdmin: isAdmin === true }, window.location.origin);
}

// Admin status is checked lazily: the admins API may not be loaded yet when a mod first asks, so it
// retries (at most every RUNS_REPO_ADMIN_RECHECK_MS) only while that API cannot answer.
function runsSiteRefreshAdmin() {
  if (runsSiteAdminKnown || Date.now() - runsSiteAdminCheckedAt < RUNS_REPO_ADMIN_RECHECK_MS) return Promise.resolve(runsSiteAdmin);
  runsSiteAdminCheckedAt = Date.now();
  return getPlayerAdminStatus().then((status) => {
    if (status !== null) {
      runsSiteAdminKnown = true;
      runsSiteAdmin = status;
      mirrorAdminStatus(status);
    }
    return runsSiteAdmin;
  }, () => runsSiteAdmin);
}

function runsSiteIsEnabled() {
  runsSiteRefreshAdmin();
  return !!(runsSiteAdmin && config.runsSiteEnabled && config.runsSiteRepo && config.runsSiteToken);
}

// Accepts "owner/name" or a pasted github.com URL.
function runsSiteNormalizeRepo(value) {
  const repo = String(value || '').trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '');
  return /^[\w.-]+\/[\w.-]+$/.test(repo) ? repo : '';
}

function runsSiteFetchFile(path) {
  return window.BestiaryModAPI.util.fetchRunsRepoFile(config.runsSiteRepo, path, config.runsSiteToken);
}

async function runsSiteLoadIndex(force) {
  if (!force && runsSiteIndex && Date.now() - runsSiteIndex.at < RUNS_REPO_INDEX_TTL_MS) return runsSiteIndex;
  runsSiteIndexPromise ??= (async () => {
    const data = JSON.parse(await runsSiteFetchFile(RUNS_REPO_INDEX_PATH));
    const byMap = new Map();
    for (const [path, summary] of Object.entries(data.solutions || {})) {
      if (!byMap.has(summary.map)) byMap.set(summary.map, []);
      byMap.get(summary.map).push({ path, ...summary });
    }
    // Category keys are "<map>" or, for maps whose floors differ in enemies, tiles or team size,
    // "<map> floors 0–5" / "<map> floor 3": each such key is one floor set.
    const floorSets = new Map();
    for (const key of Object.keys(data.categories || {})) {
      const m = key.match(/^(.*?)(?: floors? (\d+)(?:[–-](\d+))?)?$/);
      const from = m[2] === undefined ? 0 : Number(m[2]);
      const to = m[2] === undefined ? Infinity : Number(m[3] ?? m[2]);
      if (!floorSets.has(m[1])) floorSets.set(m[1], []);
      floorSets.get(m[1]).push({ from, to });
    }
    for (const sets of floorSets.values()) sets.sort((a, b) => a.from - b.from);
    runsSiteIndex = { at: Date.now(), byMap, floorSets, count: Object.keys(data.solutions || {}).length };
    return runsSiteIndex;
  })();
  try {
    return await runsSiteIndexPromise;
  } finally {
    runsSiteIndexPromise = null;
  }
}

// The solutions of one room and its floor sets ({ solutions, floorSets }), or null when the map is
// not covered. A solution belongs to the floor set that contains its floor.
function runsSiteMapFor(index, roomCode) {
  // King of the Hill is fought against the reigning player's board, which changes every reign: a stored
  // setup says nothing there, so the repository is never consulted for it. Only the game's own room
  // type "king" counts; every other room keeps going through the repository.
  if ((globalThis.state?.utils?.ROOMS || []).find?.((r) => r?.id === roomCode)?.type === 'king') return null;
  const name = globalThis.state?.utils?.ROOM_NAME?.[roomCode];
  const floorSets = name ? index.floorSets.get(name) : null;
  let solutions = floorSets ? index.byMap.get(name) : null;
  if (!solutions?.length) return null;
  const regions = new Set(solutions.map((s) => s.region));
  if (regions.size > 1) {
    // The same map name in several regions: pick the room's own region when it can be resolved.
    const room = (globalThis.state?.utils?.ROOMS || []).find?.((r) => r?.id === roomCode);
    const regionId = room?.region ?? room?.regionId;
    const region = (globalThis.state?.utils?.REGIONS || []).find?.((r) => r?.id === regionId)?.name;
    if (!region) return null;
    solutions = solutions.filter((s) => s.region === region);
  }
  return { solutions: solutions.concat(runsSiteOwnSolutions(name)), floorSets };
}

// The player's own RunTracker runs of this map, as candidates beside the repository's: the player may
// already hold the best run. Same summary shape as an index entry; the board is built here and kept in
// runsSiteOwnBoards (path "own:..."). A run is credited to the player by definition, so the credits
// check never skips it. It has one observed win, so its odds read 100%: the repository's simulated odds
// are the more honest number, which is why own runs have no tick chance and are never marked reliable.
const runsSiteOwnBoards = new Map();
const RUNS_SITE_NO_TICKS = 999999; // a stored run without a tick count sorts last
const RUNS_SITE_KEEP_CASE = new Map([['thalas', 'Thalas'], ['the pale count', 'The Pale Count']]);

function runsSiteMyName() {
  return String(globalThis.state?.player?.getSnapshot?.().context?.name || '').trim();
}

// RunTracker setup pieces -> { board, combos } in the repository's board shape, or null when a piece
// lacks what applying needs. RunTracker does not store awakened; like its replays, level > 50 means it.
function runsSiteOwnBoardOf(pieces) {
  const board = [];
  const combos = [];
  for (const piece of pieces) {
    const stats = piece.monsterStats;
    if (!piece.monsterName || !stats || !Number.isFinite(piece.tile)) return null;
    const monster = String(piece.monsterName).toLowerCase();
    const level = piece.level || 50;
    const stat = piece.equipmentStat || 'ap';
    const equipment = piece.equipmentName ? { name: String(piece.equipmentName).toLowerCase(), stat, tier: piece.equipmentTier || 5 } : undefined;
    board.push({
      tile: piece.tile,
      monster: { name: RUNS_SITE_KEEP_CASE.get(monster) || monster, awakened: level > 50, level, hp: stats.hp, ad: stats.ad, ap: stats.ap, armor: stats.armor, magicResist: stats.magicResist },
      equipment
    });
    combos.push([monster, equipment?.name || null, stat]);
  }
  return { board, combos };
}

function runsSiteOwnSolutions(roomName) {
  const stored = window.RunTrackerAPI?.getRuns?.(`map_${roomName.toLowerCase().replace(/\s+/g, '_')}`);
  const me = runsSiteMyName();
  if (!stored || !me) return [];
  // Only this season's runs (the world record they are compared with is this season's), and only runs
  // made by this player: RunTracker can import other players' runs, which must keep their credits.
  const season = window.BestiaryModAPI?.util?.getCurrentSeason?.();
  const isMine = (run) => {
    const by = String(run.credits || run.player || '').trim();
    return !by || /^you$/i.test(by) || runsSiteIsCredited(by);
  };
  const merged = new Map();
  for (const category of ['speedrun', 'rank', 'floor']) {
    for (const run of stored[category] || []) {
      if (!run?.setup?.pieces?.length || !isMine(run) || (season && (run.season ?? 1) !== season)) continue;
      const own = runsSiteOwnBoardOf(run.setup.pieces);
      if (!own) continue;
      const floor = Number(run.floor) || 0;
      // Above floor 0 only floorTicks is comparable: `time` (the reward screen's gameTicks) is the whole
      // battle, not the ticks the floor record and the repository count.
      const time = Number(floor > 0 ? run.floorTicks : run.time);
      const ticks = time > 0 ? time : RUNS_SITE_NO_TICKS;
      const points = floor === 0 && run.points > 0 ? run.points : 0;
      const key = `${floor}:${JSON.stringify(own.board)}`;
      const known = merged.get(key);
      if (known) {
        // The same setup in several categories: it achieved the best of each.
        known.minTicks = Math.min(known.minTicks, ticks);
        known.rankPoints = Math.max(known.rankPoints, points);
        known.rankCount = known.rankPoints > 0 ? 1 : 0;
        continue;
      }
      let hash = 5381;
      for (let i = 0; i < key.length; i++) hash = ((hash * 33) ^ key.charCodeAt(i)) >>> 0;
      const path = `own:${roomName}:${floor}:${hash.toString(36)}`;
      runsSiteOwnBoards.set(path, { board: own.board, credit: me });
      merged.set(key, { path, own: true, map: roomName, floor, runs: 1, victories: 1, combos: own.combos, minTicks: ticks, rankPoints: points, rankCount: points > 0 ? 1 : 0 });
    }
  }
  return [...merged.values()];
}

// Index summary -> the shape the Highscore UI renders. Chances are fractions in [0, 1].
function runsSiteToRun(summary) {
  const runs = summary.runs || 0;
  const wins = summary.victories || 0;
  return {
    path: summary.path,
    floor: summary.floor,
    ticks: summary.minTicks,
    winrate: runs ? wins / runs : null,
    // Given a win, how often it lands on the listed (fastest) tick count.
    tickChance: wins ? (summary.maintenance?.minTicksCount ?? 0) / wins : null,
    rankPoints: summary.rankPoints > 0 ? summary.rankPoints : null,
    rankChance: runs ? (summary.rankCount ?? 0) / runs : null
  };
}

function runsSiteLoadBoard(run) {
  if (runsSiteOwnBoards.has(run.path)) return Promise.resolve(runsSiteOwnBoards.get(run.path));
  if (!runsSiteBoards.has(run.path)) {
    const load = runsSiteFetchFile(run.path).then((text) => {
      const file = JSON.parse(text);
      return { board: file.config.board, credit: file.credits || '' };
    });
    runsSiteBoards.set(run.path, load);
    load.catch(() => runsSiteBoards.delete(run.path));
  }
  return runsSiteBoards.get(run.path);
}

// Anti-theft: a repository run that would beat the world record is only offered to the player named
// in its credits. Credits may list several names ("A, B & C"); each is compared whole and
// case-insensitively, so "Dan" never matches "Daniel".
function runsSiteIsCredited(credit) {
  const me = runsSiteMyName().toLowerCase();
  if (!me || typeof credit !== 'string') return false;
  return credit.split(/[,;&/+|]|\band\b/i).some((name) => name.trim().toLowerCase() === me);
}

// The room's current world records ({ tick, rank, floor } entries, each null when unset), or null when
// they cannot be fetched (then every run counts as record-breaking: fail closed).
async function runsSiteWorldRecords(roomCode) {
  try {
    const highscores = (await window.BestiaryModAPI.util.fetchTrophyRoomData())?.highscores || {};
    return { tick: highscores.tick?.[roomCode] || null, rank: highscores.rank?.[roomCode] || null, floor: highscores.floor?.[roomCode] || null };
  } catch (_) {
    return null;
  }
}

// Would this solution, made for `floor`, beat the world record of that goal? Unknown numbers count as yes.
function runsSiteBeatsWorldRecord(goal, summary, floor, wrs) {
  const wr = wrs?.[goal === 'ticks' ? 'tick' : goal];
  if (!wr) return true;
  const ticks = summary.minTicks;
  if (goal === 'ticks') return !(Number(wr.ticks) > 0) || ticks < wr.ticks;
  if (goal === 'rank') {
    const wrPoints = Number(wr.rank ?? wr.rankPoints);
    if (!Number.isFinite(wrPoints)) return true;
    return summary.rankPoints > wrPoints || (summary.rankPoints === wrPoints && !(Number(wr.ticks) > 0 && ticks >= wr.ticks));
  }
  const wrFloor = Number(wr.floor);
  if (!Number.isFinite(wrFloor)) return true;
  const wrTicks = Number(wr.floorTicks ?? wr.ticks);
  return floor > wrFloor || (floor === wrFloor && !(wrTicks > 0 && summary.floor === floor && ticks >= wrTicks));
}

// Credits matter only for a run that would set a new world record (a tie is not one).
function runsSiteMayOffer(goal, summary, floor, credit, wrs) {
  return !runsSiteBeatsWorldRecord(goal, summary, floor, wrs) || runsSiteIsCredited(credit);
}

// The floor a goal scores a solution on: floor 0 for ticks and rank, the run's own floor for floor.
const runsSiteGoalFloor = (goal, summary) => (goal === 'floor' ? summary.floor : 0);

// Reliable = it nearly always wins and nearly always hits the listed ticks.
function runsSiteIsReliable(run) {
  return (run.winrate ?? 0) >= 0.9 && (run.tickChance ?? 0) >= 0.5;
}

// Winrate of one solution on a given floor, from its [floor, runs, victories] tuples. Rank and
// high-floor solutions carry no tuples: their own numbers describe the floor they were made for.
function runsSiteWinrateAt(summary, floor) {
  const row = (summary.floors || []).find((entry) => entry[0] === floor);
  if (row) return row[1] ? row[2] / row[1] : null;
  return floor === summary.floor && summary.runs ? summary.victories / summary.runs : null;
}

// How many of each monster and item (by name; items also by stat) the player owns. Cached per roster.
let runsSiteRosterCache = { monsters: null, equips: null, counts: null };

function runsSiteRosterCounts() {
  const { monsters, equips } = globalThis.state.player.getSnapshot().context;
  if (runsSiteRosterCache.monsters === monsters && runsSiteRosterCache.equips === equips) return runsSiteRosterCache.counts;
  const utils = globalThis.state.utils;
  const nameOf = (get, id) => { try { return get(id).metadata.name.toLowerCase(); } catch (_) { return null; } };
  const monsterCounts = new Map();
  const equipCounts = new Map();
  const bump = (map, key) => map.set(key, (map.get(key) || 0) + 1);
  for (const m of monsters || []) { const name = nameOf(utils.getMonster, m.gameId); if (name) bump(monsterCounts, name); }
  for (const e of equips || []) { const name = nameOf(utils.getEquipment, e.gameId); if (name) bump(equipCounts, `${name}|${e.stat}`); }
  runsSiteRosterCache = { monsters, equips, counts: { monsterCounts, equipCounts } };
  return runsSiteRosterCache.counts;
}

// Cheap pre-check from the index's [monster, item, stat] combos, so candidates the player cannot
// possibly field are dropped without downloading their boards. Levels, genes and tiers are left to
// the exact check afterwards.
function runsSiteRosterCovers(combos) {
  if (!combos?.length) return true;
  const { monsterCounts, equipCounts } = runsSiteRosterCounts();
  const needMonsters = new Map();
  const needEquips = new Map();
  for (const [monster, equip, stat] of combos) {
    needMonsters.set(monster, (needMonsters.get(monster) || 0) + 1);
    if (equip) needEquips.set(`${equip}|${stat}`, (needEquips.get(`${equip}|${stat}`) || 0) + 1);
  }
  for (const [name, n] of needMonsters) if ((monsterCounts.get(name) || 0) < n) return false;
  for (const [key, n] of needEquips) if ((equipCounts.get(key) || 0) < n) return false;
  return true;
}

// What "best" means is the game's own scoring, the same ordering the Cyclopedia runs tables use
// (ticks: fewest; rank: most S+ points, then fewest ticks; floor: highest floor, then fewest
// ticks). No odds thresholds on purpose: the best run is the best run, however rarely it comes off.
// The only requirement is evidence that the run can happen at all (a simulated win, or for rank a
// simulated run that reached its S+ points); the odds break ties and are shown next to every run.
// Both consumers use these rules: the automatic setups (runsSiteBestFor) and the Highscore list
// (runsSiteSuggest).
//
// `designed` = the run was made for this floor, so its ticks are the ticks on this floor. A run made
// for another floor only has odds on this one (floors tuples), not ticks, so it never competes on ticks.
const RUNS_SITE_GOALS = {
  // fewest ticks on floor 0
  ticks: {
    usable: (entry) => entry.designed,
    order: (a, b) => (a.summary.minTicks - b.summary.minTicks) || (b.rate - a.rate),
    beats: (summary, yours) => summary.minTicks < (yours.ticks ?? Infinity)
  },
  // most S+ rank points on floor 0, then fewest ticks
  rank: {
    usable: (entry) => entry.designed && entry.summary.rankPoints > 0 && (entry.summary.rankCount ?? 0) > 0,
    order: (a, b) => (b.summary.rankPoints - a.summary.rankPoints) || (a.summary.minTicks - b.summary.minTicks) || (b.rate - a.rate),
    beats: (summary, yours) => summary.rankPoints > (yours.rank ?? 0) ||
      (summary.rankPoints === (yours.rank ?? 0) && summary.minTicks < (yours.rankTicks ?? Infinity))
  },
  // on the highest floor that has a usable run: runs made for that floor by fewest ticks, then
  // runs made for other floors by their odds on it
  floor: {
    usable: () => true,
    order: (a, b) => (Number(b.designed) - Number(a.designed)) ||
      (a.designed ? a.summary.minTicks - b.summary.minTicks : 0) || (b.rate - a.rate),
    beats: (summary, yours) => summary.floor > (yours.floor ?? -1) ||
      (summary.floor === (yours.floor ?? -1) && summary.minTicks < (yours.floorTicks ?? Infinity))
  }
};

// A solution as a candidate for one floor: its odds there, and whether it was made for that floor.
function runsSiteEntryAt(summary, floor) {
  return { summary, rate: runsSiteWinrateAt(summary, floor), designed: summary.floor === floor };
}

/**
 * Runs that beat the player's current best, per goal, with their boards loaded, for the Highscore
 * list: the same candidates and ordering as the automatic setups, over every floor of the map.
 * yours: { ticks, rank, rankTicks, floor, floorTicks } (null where unplayed)
 * Returns null when the map is not covered.
 */
async function runsSiteSuggest(roomCode, yours) {
  const index = await runsSiteLoadIndex(false);
  const map = runsSiteMapFor(index, roomCode);
  if (!map) return null;
  const picked = {};
  const wrs = await runsSiteWorldRecords(roomCode);
  await Promise.all(Object.entries(RUNS_SITE_GOALS).map(async ([goal, rule]) => {
    const candidates = map.solutions
      .map((summary) => runsSiteEntryAt(summary, runsSiteGoalFloor(goal, summary)))
      .filter((entry) => (entry.rate ?? 0) > 0 && rule.usable(entry) && rule.beats(entry.summary, yours))
      .sort(rule.order)
      .slice(0, RUNS_SITE_MAX_LOADS)
      .map((entry) => ({ summary: entry.summary, run: runsSiteToRun(entry.summary) }));
    // Boards are cached, so a solution shared by several goals is downloaded once. Load in batches,
    // best first; a run that would beat the world record is kept only if the player is in its credits.
    const kept = [];
    for (let i = 0; i < candidates.length && kept.length < RUNS_SITE_MAX_PER_CATEGORY; i += RUNS_SITE_MAX_PER_CATEGORY) {
      const batch = candidates.slice(i, i + RUNS_SITE_MAX_PER_CATEGORY);
      await Promise.all(batch.map(async ({ run }) => Object.assign(run, await runsSiteLoadBoard(run))));
      kept.push(...batch
        .filter(({ summary, run }) => runsSiteMayOffer(goal, summary, runsSiteGoalFloor(goal, summary), run.credit, wrs))
        .map(({ run }) => run));
    }
    picked[goal] = kept.slice(0, RUNS_SITE_MAX_PER_CATEGORY);
  }));
  return picked;
}

// One floor, one goal: the first suitable candidate the player can field, or null.
async function runsSitePickFor(roomCode, solutions, goal, rule, floor, wrs) {
  const entries = solutions.map((summary) => runsSiteEntryAt(summary, floor));
  const suitable = entries.filter((entry) => (entry.rate ?? 0) > 0 && rule.usable(entry));
  const owned = suitable.filter((entry) => runsSiteRosterCovers(entry.summary.combos));
  const ranked = owned.sort(rule.order).slice(0, RUNS_SITE_MAX_LOADS);
  let tried = 0;
  let uncredited = 0;
  for (const { summary, rate } of ranked) {
    if (tried >= RUNS_SITE_BEST_MAX_TRIES) break;
    const run = runsSiteToRun(summary);
    Object.assign(run, await runsSiteLoadBoard(run));
    // Would break the world record but the player is not in its credits: skip to the next best run
    // (does not use up a try).
    const mayOffer = runsSiteMayOffer(goal, summary, floor, run.credit, wrs);
    if (!mayOffer) { uncredited++; continue; }
    tried++;
    const check = runsSiteApplyRun({ roomCode, floor, board: run.board, apply: false });
    if (check.ok) {
      return { run, floor, winrate: rate, setup: check.setup, substituted: check.substituted, counts: { suitable: suitable.length, owned: owned.length } };
    }
  }
  return { none: { suitable: suitable.length, owned: owned.length, checked: tried, uncredited } };
}

/**
 * The run to use automatically for one goal, for the floor set of the floor on screen (maps whose
 * floors differ in enemies, tiles or team size have several; most have one covering every floor):
 *   'ticks' - the fewest ticks on floor 0 or, in a floor set without floor 0, on the highest floor
 *             that set has runs for
 *   'rank'  - the most S+ rank points, on those same floors (the repository only has S+ points
 *             for floor 0, so sets without it have none)
 *   'floor' - the best run on the highest floor of the set that has one the player can field
 * Maps with a single floor set: ticks and rank are about floor 0. In every case the first candidate
 * the player can field is taken. Returns { run, floor, winrate, setup, substituted } or null (map not covered, no such run in this floor set, or nothing fieldable). The log line
 * (Verbose level) says which of those it was.
 * `setup` is the autoSetupBoard piece list: [{ tileIndex, monsterId, equipId }].
 */
// A pick is looked up on every room/floor/roster change and by the prefetch; log it only when it differs
// from the last line for the same room and goal.
const runsSiteLastLog = new Map();
function runsSiteLogPick(tag, message) {
  if (runsSiteLastLog.get(tag) === message) return;
  runsSiteLastLog.set(tag, message);
  console.log(tag, message);
}

async function runsSiteBestFor(roomCode, goal, currentFloor = 0) {
  const rule = RUNS_SITE_GOALS[goal];
  if (!rule) throw new Error(`Unknown goal: ${goal}`);
  const tag = `[Mod Settings] Private runs ${roomCode} ${goal}:`;
  const index = await runsSiteLoadIndex(false);
  const map = runsSiteMapFor(index, roomCode);
  if (!map) {
    console.log(tag, 'map not in the repository');
    return null;
  }
  const set = map.floorSets.find((s) => currentFloor >= s.from && currentFloor <= s.to) || map.floorSets[0];
  const solutions = map.solutions.filter((s) => s.floor >= set.from && s.floor <= set.to);
  let floors;
  if (goal === 'ticks' || goal === 'rank') {
    // Floor 0, or for a later floor set the highest floor its runs were made for.
    floors = solutions.length ? [set.from === 0 ? 0 : Math.max(...solutions.map((s) => s.floor))] : [];
  } else {
    // Runs made for floor 0 also carry odds for the floors above it (floors tuples), so the highest
    // floor with a run is the highest any of them reaches, within this set.
    const reached = solutions.flatMap((s) => [s.floor, ...(s.floors || []).map((f) => f[0])]);
    const highest = Math.min(set.to, Math.max(0, ...reached));
    floors = Array.from({ length: Math.max(0, highest - Math.max(set.from, 1) + 1) }, (_, i) => highest - i);
  }
  if (!floors.length) {
    runsSiteLogPick(tag, `no ${goal} setup applies to floors ${set.from}-${set.to === Infinity ? 'max' : set.to}`);
    return null;
  }
  let last = null;
  const wrs = await runsSiteWorldRecords(roomCode);
  for (const floor of floors) {
    const result = await runsSitePickFor(roomCode, solutions, goal, rule, floor, wrs);
    if (!result.none) {
      runsSiteLogPick(tag, `picked ${result.run.path} for floor ${floor} (${solutions.length} solutions in floors ${set.from}-${set.to === Infinity ? 'max' : set.to}, ${result.counts.suitable} suitable, ${result.counts.owned} covered by your roster)`);
      return result;
    }
    last = result.none;
  }
  const why = !last || last.suitable === 0 ? 'no suitable run'
    : last.owned === 0 ? 'your roster lacks the monsters or items of every suitable run'
    : last.checked === 0 && last.uncredited > 0 ? `you are not in the credits of any of the ${last.uncredited} best covered runs that beat the world record`
    : 'no covered run matched your exact levels, genes or item tiers';
  runsSiteLogPick(tag, `none (${solutions.length} solutions, floors ${floors[0]}..${floors[floors.length - 1]}): ${why}`);
  return null;
}

// Self-contained on purpose: the same function is applied by the mod and serialised
// (Function.prototype.toString) into the "Copy run" console snippet, so it must not
// reference anything outside its own body. `run` = { roomCode, floor, board, apply }.
function runsSiteApplyRun(run) {
  const utils = globalThis.state.utils;
  const keepCase = new Set(['Thalas', 'The Pale Count']);
  const index = (getter, normalize) => {
    const map = new Map();
    for (let i = 1; ; i++) {
      let name;
      try { name = getter(i).metadata.name; } catch (_) { break; }
      map.set(normalize(name), i);
    }
    return map;
  };
  // Name tables never change during a session; build them once (the function refers to itself
  // by name, which also holds in the copied console snippet).
  runsSiteApplyRun.ids ??= {
    monsters: index(utils.getMonster, (n) => (keepCase.has(n) ? n : n.toLowerCase())),
    equips: index(utils.getEquipment, (n) => n.toLowerCase())
  };
  const monsterIds = runsSiteApplyRun.ids.monsters;
  const equipIds = runsSiteApplyRun.ids.equips;
  const { monsters, equips } = globalThis.state.player.getSnapshot().context;
  const levelOf = (m) => utils.expToCurrentLevel(m.exp) ?? 50;
  const genes = ['hp', 'ad', 'ap', 'armor', 'magicResist'];
  const geneSum = (m) => genes.reduce((s, g) => s + m[g], 0);
  const usedMonsters = new Set();
  const usedEquips = new Set();
  const missing = [];
  const substituted = [];
  const setup = [];
  for (const piece of run.board) {
    const want = piece.monster;
    const gameId = monsterIds.get(want.name);
    const awakened = Boolean(want.awakened);
    const wantLevel = want.level ?? 50;
    const pool = monsters.filter((m) => !usedMonsters.has(m.id) && m.gameId === gameId && (m.tier === 6) === awakened);
    const exact = pool.find((m) => levelOf(m) === wantLevel && genes.every((g) => m[g] === want[g]));
    const monster = exact || pool.slice().sort((a, b) => levelOf(b) - levelOf(a) || geneSum(b) - geneSum(a))[0];
    if (!monster) {
      missing.push(`${awakened ? 'awakened ' : ''}${want.name}`);
      continue;
    }
    if (!exact) substituted.push(want.name);
    usedMonsters.add(monster.id);
    let equipId;
    if (piece.equipment) {
      const gear = piece.equipment;
      const owned = equips.filter((e) => !usedEquips.has(e.id) && e.gameId === equipIds.get(gear.name) && e.stat === gear.stat);
      const item = owned.find((e) => e.tier === gear.tier) || owned.filter((e) => e.tier > gear.tier).sort((a, b) => b.tier - a.tier)[0];
      if (item) {
        usedEquips.add(item.id);
        equipId = item.id;
        if (item.tier !== gear.tier) substituted.push(gear.name);
      } else {
        missing.push(`${gear.name} (${gear.stat} T${gear.tier})`);
      }
    }
    setup.push({ tileIndex: piece.tile, monsterId: monster.id, equipId });
  }
  const ok = missing.length === 0;
  if (ok && run.apply !== false) {
    globalThis.state.board.send({ type: 'selectRoomById', roomId: run.roomCode });
    globalThis.state.board.trigger.setState({ fn: (state) => ({ ...state, floor: run.floor }) });
    globalThis.state.board.send({ type: 'autoSetupBoard', setup });
  }
  return { ok, missing, substituted, setup };
}

const runsSiteApi = {
  isEnabled: runsSiteIsEnabled,
  isAdmin: runsSiteRefreshAdmin,
  suggest: runsSiteSuggest,
  bestFor: runsSiteBestFor,
  isReliable: runsSiteIsReliable,
  // Warm the index and boards of the three automatic setups for a map about to be visited, so Better
  // Setups has them ready on arrival. Fire and forget; resolves to nothing, never throws.
  async prefetch(roomCode, floor = 0) {
    try {
      if (!runsSiteIsEnabled() || !roomCode) return;
      await Promise.all(Object.keys(RUNS_SITE_GOALS).map((goal) => runsSiteBestFor(roomCode, goal, floor)));
    } catch (error) {
      console.warn('[Mod Settings] Private runs prefetch failed:', error);
    }
  },
  // Dry run: can the player field this run? -> { ok, missing, substituted }
  // The player's own RunTracker runs of a room as candidates, with boards, for testing:
  // BestiaryRunsSite.own(roomCode) -> run[]; pass one to check() / apply().
  own: (roomCode) => runsSiteOwnSolutions(globalThis.state?.utils?.ROOM_NAME?.[roomCode] || '')
    .map((summary) => ({ ...runsSiteToRun(summary), ...runsSiteOwnBoards.get(summary.path) })),
  check: (roomCode, run) => runsSiteApplyRun({ roomCode, floor: run.floor, board: run.board, apply: false }),
  apply: (roomCode, run) => runsSiteApplyRun({ roomCode, floor: run.floor, board: run.board }),
  buildSnippet: (roomCode, run) =>
    `(${runsSiteApplyRun.toString()})(${JSON.stringify({ roomCode, floor: run.floor, board: run.board })});`,
  async test() {
    const index = await runsSiteLoadIndex(true);
    return { maps: index.byMap.size, solutions: index.count };
  },
  reset() {
    runsSiteIndex = null;
    runsSiteBoards.clear();
    runsSiteOwnBoards.clear();
  }
};

// =======================
// 4.5. Firebase Best Runs Upload Functions
// =======================

// Firebase configuration
const FIREBASE_RUNS_CONFIG = {
  firebaseUrl: 'https://vip-list-messages-default-rtdb.europe-west1.firebasedatabase.app'
};

// Get current player name
function getCurrentPlayerName() {
  try {
    const playerState = globalThis.state?.player?.getSnapshot?.()?.context;
    if (playerState?.name) {
      return playerState.name;
    }
    // Fallback methods
    if (window.gameState && window.gameState.player && window.gameState.player.name) {
      return window.gameState.player.name;
    }
    if (window.api && window.api.gameState && window.api.gameState.getPlayerName) {
      return window.api.gameState.getPlayerName();
    }
  } catch (error) {
    console.error('[Mod Settings] Error getting current player name:', error);
  }
  return null;
}

// Hash username for Firebase key
async function hashUsername(username) {
  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(username.toLowerCase());
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  } catch (error) {
    console.error('[Mod Settings] Error hashing username:', error);
    throw error;
  }
}

// Derive encryption key from password
async function deriveEncryptionKey(password) {
  try {
    const encoder = new TextEncoder();
    const passwordData = encoder.encode(password);
    
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      passwordData,
      { name: 'PBKDF2' },
      false,
      ['deriveBits', 'deriveKey']
    );
    
    const salt = encoder.encode('firebase-runs-salt');
    const key = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt,
        iterations: 100000,
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    
    return key;
  } catch (error) {
    console.error('[Mod Settings] Error deriving encryption key:', error);
    throw error;
  }
}

// Sanitize data to remove circular references and limit depth
function sanitizeRunsData(data, maxDepth = 10, currentDepth = 0) {
  if (currentDepth > maxDepth) {
    return null;
  }
  
  if (data === null || data === undefined) {
    return data;
  }
  
  if (typeof data !== 'object') {
    return data;
  }
  
  if (Array.isArray(data)) {
    return data.map(item => sanitizeRunsData(item, maxDepth, currentDepth + 1));
  }
  
  const sanitized = {};
  for (const [key, value] of Object.entries(data)) {
    // Skip functions and undefined values
    if (typeof value === 'function' || value === undefined) {
      continue;
    }
    
    // Recursively sanitize nested objects
    sanitized[key] = sanitizeRunsData(value, maxDepth, currentDepth + 1);
  }
  
  return sanitized;
}

// Encrypt runs data
async function encryptRunsData(data, password) {
  try {
    // Sanitize data to remove circular references
    const sanitizedData = sanitizeRunsData(data);
    
    // Stringify with error handling
    let jsonString;
    try {
      jsonString = JSON.stringify(sanitizedData);
    } catch (stringifyError) {
      console.error('[Mod Settings] Error stringifying data:', stringifyError);
      throw new Error('Failed to serialize run data. Data may contain circular references or be too large.');
    }
    
    const key = await deriveEncryptionKey(password);
    const encoder = new TextEncoder();
    const dataBytes = encoder.encode(jsonString);
    
    const iv = crypto.getRandomValues(new Uint8Array(12));
    
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv },
      key,
      dataBytes
    );
    
    const combined = new Uint8Array(iv.length + encrypted.byteLength);
    combined.set(iv, 0);
    combined.set(new Uint8Array(encrypted), iv.length);
    
    // Use a safer base64 encoding method for large arrays
    // Convert Uint8Array to base64 without spreading
    let binary = '';
    const len = combined.length;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(combined[i]);
    }
    
    return btoa(binary);
  } catch (error) {
    console.error('[Mod Settings] Error encrypting runs data:', error);
    throw error;
  }
}

// Decrypt runs data
async function decryptRunsData(encryptedText, password) {
  try {
    if (!encryptedText || typeof encryptedText !== 'string') {
      return null;
    }
    
    let combined;
    try {
      combined = Uint8Array.from(atob(encryptedText), c => c.charCodeAt(0));
    } catch (e) {
      console.error('[Mod Settings] Error decoding base64:', e);
      return null;
    }
    
    if (combined.length < 13) {
      console.error('[Mod Settings] Encrypted data too short');
      return null;
    }
    
    const key = await deriveEncryptionKey(password);
    
    const iv = combined.slice(0, 12);
    const encrypted = combined.slice(12);
    
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv },
      key,
      encrypted
    );
    
    const decoder = new TextDecoder();
    const jsonStr = decoder.decode(decrypted);
    return JSON.parse(jsonStr);
  } catch (error) {
    console.error('[Mod Settings] Error decrypting runs data:', error);
    return null;
  }
}

// Offline / blocked network is the player's connection, not a mod bug: warn (level-gated, never
// stored in the Error Log) instead of error. Timestamp lets callers that only see a generic failure
// (e.g. auto-upload) tell it apart.
let lastNetworkFetchErrorAt = 0;
function isNetworkFetchError(error) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  return error instanceof TypeError && /NetworkError|Failed to fetch|Load failed|network/i.test(error.message || '');
}
function reportFetchError(message, error) {
  if (isNetworkFetchError(error)) {
    lastNetworkFetchErrorAt = Date.now();
    console.warn(`${message} (network unavailable)`, error);
  } else {
    console.error(message, error);
  }
}
function recentlyHadNetworkFetchError(withinMs = 15000) {
  return Date.now() - lastNetworkFetchErrorAt < withinMs;
}

// Firebase service functions
const FirebaseRunsService = {
  async get(path, errorContext, defaultReturn = null) {
    try {
      const response = await fetch(`${path}.json`);
      if (!response.ok) {
        if (response.status === 404) {
          return defaultReturn;
        }
        throw new Error(`Failed to ${errorContext}: ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      reportFetchError(`[Mod Settings] Error ${errorContext}:`, error);
      return defaultReturn;
    }
  },

  // Like get(), but network/HTTP errors throw (404 still returns null) so callers can tell
  // "record missing" from "read failed".
  async getStrict(path, errorContext) {
    const response = await fetch(`${path}.json`);
    if (!response.ok) {
      if (response.status === 404) {
        return null;
      }
      throw new Error(`Failed to ${errorContext}: ${response.status}`);
    }
    return await response.json();
  },

  async put(path, data, errorContext) {
    const options = {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    };
    const response = await fetch(`${path}.json`, options);
    if (!response.ok) {
      throw new Error(`Failed to ${errorContext}: ${response.status}`);
    }
    return await response.json();
  },

  async delete(path, errorContext) {
    const options = {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' }
    };
    const response = await fetch(`${path}.json`, options);
    if (!response.ok) {
      throw new Error(`Failed to ${errorContext}: ${response.status}`);
    }
    return true;
  },

  async patch(path, data, errorContext) {
    const options = {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    };
    const response = await fetch(`${path}.json`, options);
    if (!response.ok) {
      throw new Error(`Failed to ${errorContext}: ${response.status}`);
    }
    return await response.json();
  }
};

const FIREBASE_RUNS_VERSION_V2 = '2.0';

// Firebase RTDB rejects keys containing . $ # [ ] / with HTTP 400 (e.g. "map_amazon.com_warehouse").
// Chunks carry their own real map key inside the encrypted payload, so the remote key is only an id.
function toFirebaseKey(mapKey) {
  return String(mapKey).replace(/[.$#\[\]\/]/g, '_');
}

function hashMapRunsPayload(mapData) {
  // Must stay short: these are persisted in config (localStorage) per map per season.
  // Storing the raw JSON here overflowed the localStorage quota (QuotaExceededError).
  try {
    const str = JSON.stringify(mapData);
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return `${str.length.toString(36)}-${(h2 >>> 0).toString(36)}${(h1 >>> 0).toString(36)}`;
  } catch (e) {
    return String(Date.now());
  }
}

async function decryptBestRunsFromFirebaseRecord(remoteData, password) {
  if (!remoteData || !password) {
    return null;
  }

  if (remoteData.version === FIREBASE_RUNS_VERSION_V2 && remoteData.maps && typeof remoteData.maps === 'object') {
    const merged = {
      runs: {},
      metadata: remoteData.metadata || {},
      playerName: remoteData.playerName,
      uploadedAt: remoteData.lastUpdated
    };
    for (const [mapKey, entry] of Object.entries(remoteData.maps)) {
      if (!entry || !entry.encrypted) {
        continue;
      }
      const chunk = await decryptRunsData(entry.encrypted, password);
      if (!chunk) {
        continue;
      }
      if (chunk.runs && chunk.runs[mapKey]) {
        merged.runs[mapKey] = chunk.runs[mapKey];
      } else if (chunk.runs && typeof chunk.runs === 'object') {
        Object.assign(merged.runs, chunk.runs);
      }
    }
    return merged;
  }

  if (remoteData.encrypted) {
    return decryptRunsData(remoteData.encrypted, password);
  }

  return null;
}

// One record per season per player: best-runs/<hashedName>/seasons/<season>. Uploading a new season
// never touches earlier seasons' records.
async function uploadBestRunsToFirebase(playerName, bestRuns, password, options = {}) {
  const forceFull = options.forceFull === true;
  try {
    const season = Number(bestRuns.metadata?.season) || 1;
    await migrateLegacyFirebaseRuns(playerName);
    const path = await getBestRunsSeasonFirebasePath(playerName, season);
    // Only `version` and `metadata` are needed here. The full season record holds every map's encrypted
    // runs (0.5-1 MB per player), so never download it just to decide between full and delta upload.
    const [remoteVersion, remoteMetadata] = await Promise.all([
      FirebaseRunsService.get(`${path}/version`, 'fetch runs version for delta upload', null),
      FirebaseRunsService.get(`${path}/metadata`, 'fetch runs metadata for delta upload', null)
    ]);
    const remote = remoteVersion == null ? null : { version: remoteVersion, metadata: remoteMetadata || {} };
    const now = Date.now();
    const mapHashes = {};
    // Drop legacy entries that stored the full JSON payload instead of a short hash.
    for (const [k, v] of Object.entries(config.lastFirebaseUploadedMapHashes || {})) {
      if (typeof v === 'string' && v.length <= 40) {
        mapHashes[k] = v;
      }
    }
    // Hash cache is per season: the same mapKey has different runs in each season.
    const hashKey = (mapKey) => `s${season}:${mapKey}`;
    const needsFullUpload = forceFull || !remote || remote.version !== FIREBASE_RUNS_VERSION_V2;

    if (needsFullUpload) {
      const maps = {};
      for (const [mapKey, mapData] of Object.entries(bestRuns.runs || {})) {
        const encrypted = await encryptRunsData({ runs: { [mapKey]: mapData } }, password);
        maps[toFirebaseKey(mapKey)] = { encrypted, lastUpdated: now };
        mapHashes[hashKey(mapKey)] = hashMapRunsPayload(mapData);
      }
      await FirebaseRunsService.put(path, {
        version: FIREBASE_RUNS_VERSION_V2,
        lastUpdated: now,
        metadata: bestRuns.metadata || {},
        playerName: bestRuns.playerName || playerName,
        maps
      }, 'upload runs to Firebase (v2 full)');
      config.lastFirebaseUploadedMapHashes = mapHashes;
      console.log('[Mod Settings] Full v2 upload to Firebase:', Object.keys(maps).length, 'map(s)');
      return true;
    }

    let changedCount = 0;
    for (const [mapKey, mapData] of Object.entries(bestRuns.runs || {})) {
      const payloadHash = hashMapRunsPayload(mapData);
      if (mapHashes[hashKey(mapKey)] === payloadHash) {
        continue;
      }
      const encrypted = await encryptRunsData({ runs: { [mapKey]: mapData } }, password);
      await FirebaseRunsService.patch(
        `${path}/maps/${toFirebaseKey(mapKey)}`,
        { encrypted, lastUpdated: now },
        `upload map ${mapKey} to Firebase`
      );
      mapHashes[hashKey(mapKey)] = payloadHash;
      changedCount++;
    }

    // PATCH replaces the whole `metadata` child, so rewriting it drops legacy keys left by older uploads
    // (lastCleanup, migration flags, totalReplays) even when no map changed.
    const newMetadata = bestRuns.metadata || {};
    const hasStaleMetadata = Object.keys(remote.metadata || {}).some((k) => !(k in newMetadata));

    if (changedCount > 0 || hasStaleMetadata) {
      await FirebaseRunsService.patch(path, {
        version: FIREBASE_RUNS_VERSION_V2,
        lastUpdated: now,
        metadata: bestRuns.metadata || {},
        playerName: bestRuns.playerName || playerName
      }, 'update runs metadata on Firebase');
      config.lastFirebaseUploadedMapHashes = mapHashes;
      console.log('[Mod Settings] Delta upload to Firebase:', changedCount, 'map(s) changed');
    } else {
      console.log('[Mod Settings] Delta upload skipped — no map changes');
    }
    return true;
  } catch (error) {
    reportFetchError('[Mod Settings] Error uploading runs to Firebase:', error);
    return false;
  }
}

// Get Firebase path for best runs
async function getBestRunsFirebasePath(playerName) {
  const hashedName = await hashUsername(playerName);
  return `${FIREBASE_RUNS_CONFIG.firebaseUrl}/best-runs/${hashedName}`;
}

async function getBestRunsSeasonFirebasePath(playerName, season) {
  return `${await getBestRunsFirebasePath(playerName)}/seasons/${Number(season) || 1}`;
}

// Moves one player's legacy root record (best-runs/<hash>) into seasons/<its season>, then removes the
// legacy root fields once the season record is confirmed. Returns true when a season record was created.
// Strict reads: a failed read throws (never looks like "no record"), so callers can retry later.
async function migrateLegacyRootRecord(rootPath, playerName) {
  const legacy = await FirebaseRunsService.getStrict(rootPath, 'fetch legacy runs for migration');
  let migrated = false;
  if (legacy && legacy.version === FIREBASE_RUNS_VERSION_V2 && legacy.maps) {
    const seasonPath = `${rootPath}/seasons/${Number(legacy.metadata?.season) || 1}`;
    const existing = await FirebaseRunsService.getStrict(seasonPath, 'check season record for migration');
    if (!existing) {
      await FirebaseRunsService.put(seasonPath, {
        version: FIREBASE_RUNS_VERSION_V2,
        lastUpdated: legacy.lastUpdated,
        metadata: legacy.metadata || {},
        playerName: legacy.playerName || playerName,
        maps: legacy.maps
      }, 'migrate legacy runs to season record');
      migrated = true;
      console.log('[Mod Settings] Migrated legacy Firebase runs to season', Number(legacy.metadata?.season) || 1);
    }
    // Contract: remove the legacy root fields only once the season record is confirmed (re-read from
    // Firebase) to hold every legacy map. PATCH with nulls leaves the sibling `seasons` node untouched.
    const seasonRecord = await FirebaseRunsService.getStrict(seasonPath, 'verify season record before legacy cleanup');
    const seasonMaps = seasonRecord && seasonRecord.maps;
    // Safe when the season record holds every legacy map, or is at least as new as the legacy one
    // (a later upload may have legitimately dropped maps, e.g. pruned empty-board runs).
    const supersedes = seasonMaps && (
      Object.keys(legacy.maps).every((k) => seasonMaps[k])
      || Number(seasonRecord.lastUpdated) >= Number(legacy.lastUpdated)
    );
    if (supersedes) {
      await FirebaseRunsService.patch(rootPath, {
        version: null, maps: null, metadata: null, lastUpdated: null, playerName: null
      }, 'remove legacy runs after migration');
      console.log('[Mod Settings] Removed legacy Firebase runs record after migration');
    } else {
      console.log('[Mod Settings] Legacy Firebase migration: season record older and missing legacy maps, legacy fields kept');
    }
  } else {
    console.log('[Mod Settings] Legacy Firebase migration: no legacy record, nothing to do');
  }
  return migrated;
}

// Rewrites one season record's `metadata` to the upload allowlist (season, gameVersion,
// totalMaps). Maps are encrypted, so run totals can't be recomputed here; the stale local-storage
// `totalRuns` is dropped and the next real upload from that player writes the correct one.
// Returns true when the record was rewritten.
async function cleanSeasonRecordMetadata(seasonPath, season) {
  const record = await FirebaseRunsService.getStrict(seasonPath, 'read season record for metadata cleanup');
  if (!record || !record.maps) return false;
  const old = record.metadata || {};
  const next = { season: Number(old.season) || Number(old.gameSeason) || season };
  if (old.gameVersion != null) next.gameVersion = old.gameVersion;
  next.totalMaps = Object.keys(record.maps).length;
  const dirty = Object.keys(old).some((k) => !(k in next))
    || Object.keys(next).some((k) => old[k] !== next[k]);
  if (!dirty) return false;
  await FirebaseRunsService.put(`${seasonPath}/metadata`, next, 'clean season record metadata');
  return true;
}

// Admin-only: migrates every player's legacy root record and cleans every season record's metadata.
// Idempotent and per-player fault tolerant. Never deletes maps (they are encrypted, so only their
// owner can judge them) and never touches a record it cannot fully verify.
async function adminCleanupAllBestRuns(onProgress) {
  const name = getCurrentPlayerName();
  const isAdmin = name && typeof window.FirebaseAdminsAPI?.isPlayerAdminAsync === 'function'
    && await window.FirebaseAdminsAPI.isPlayerAdminAsync(name);
  if (!isAdmin) return { error: 'Not a Firebase admin' };

  const root = `${FIREBASE_RUNS_CONFIG.firebaseUrl}/best-runs`;
  const shallowKeys = async (url) => {
    const response = await fetch(`${url}.json?shallow=true`);
    if (!response.ok) throw new Error(`Shallow read failed: ${response.status}`);
    return Object.keys((await response.json()) || {});
  };

  const stats = { players: 0, migrated: 0, metadataCleaned: 0, failed: 0 };
  let hashes;
  try {
    hashes = await shallowKeys(root);
  } catch (error) {
    return { error: error.message };
  }

  for (const hash of hashes) {
    stats.players++;
    const rootPath = `${root}/${hash}`;
    try {
      if (await migrateLegacyRootRecord(rootPath, null)) stats.migrated++;
      for (const season of await shallowKeys(`${rootPath}/seasons`)) {
        if (await cleanSeasonRecordMetadata(`${rootPath}/seasons/${season}`, Number(season) || 1)) {
          stats.metadataCleaned++;
        }
      }
    } catch (error) {
      stats.failed++;
      console.error('[Mod Settings] Admin best-runs cleanup failed for', hash, error);
    }
    if (typeof onProgress === 'function') onProgress(stats.players, hashes.length);
  }
  return stats;
}

// Copies the pre-per-season record (best-runs/<hash>) into seasons/<its season>. Maps are copied as
// encrypted blobs, so no password is needed. The old root fields are deleted only after the season
// record is re-read and confirmed to contain every legacy map. Skips the copy when that season already
// has a record; remembers the check per player so it runs once.
async function migrateLegacyFirebaseRuns(playerName) {
  if (!playerName) {
    console.log('[Mod Settings] Legacy Firebase migration: no player name yet, skipped');
    return false;
  }
  // Versioned done-marker: flags written by the copy-only version (plain player name) don't match,
  // so those players re-run once to get the legacy-root cleanup. Bump the suffix to force another pass.
  const doneTag = `${playerName}#3`;
  if (config.firebaseRunsLegacyMigratedFor === doneTag) {
    console.log('[Mod Settings] Legacy Firebase migration: already checked for', playerName);
    return false;
  }
  try {
    console.log('[Mod Settings] Legacy Firebase migration: checking', playerName);
    const rootPath = await getBestRunsFirebasePath(playerName);
    const migrated = await migrateLegacyRootRecord(rootPath, playerName);
    config.firebaseRunsLegacyMigratedFor = doneTag;
    saveConfig();
    return migrated;
  } catch (error) {
    console.error('[Mod Settings] Error migrating legacy Firebase runs:', error);
    return false;
  }
}

// Fetch one season's runs record from Firebase
async function fetchRunsFromFirebase(playerName, season) {
  try {
    const seasonNum = Number(season) || 1;
    const seasonPath = await getBestRunsSeasonFirebasePath(playerName, seasonNum);
    const data = await FirebaseRunsService.get(seasonPath, 'fetch runs from Firebase', null);
    if (data) {
      return data;
    }
    // Pre-per-season uploads live at the player root; only valid for the season they were made in.
    const legacy = await FirebaseRunsService.get(await getBestRunsFirebasePath(playerName), 'fetch legacy runs from Firebase', null);
    if (legacy && legacy.version === FIREBASE_RUNS_VERSION_V2 && legacy.maps
      && (Number(legacy.metadata?.season) || 1) === seasonNum) {
      return legacy;
    }
    return null;
  } catch (error) {
    console.error('[Mod Settings] Error fetching runs from Firebase:', error);
    return null;
  }
}

// Delete runs from Firebase
async function deleteRunsFromFirebase(playerName) {
  try {
    const path = await getBestRunsFirebasePath(playerName);
    await FirebaseRunsService.delete(path, 'delete runs from Firebase');
    config.lastFirebaseUploadedMapHashes = {};
    console.log('[Mod Settings] Successfully deleted runs from Firebase');
    return true;
  } catch (error) {
    console.error('[Mod Settings] Error deleting runs from Firebase:', error);
    return false;
  }
}

function isGazerMonsterForHide(monster) {
  const db = window.creatureDatabase;
  if (typeof db?.isGazerMonster === 'function') return db.isGazerMonster(monster);
  const name = monster?.metadata?.name ?? '';
  return String(name).toLowerCase().includes('gazer');
}

async function hideNonShinyAndNonAwakenedMonsters(onProgress = null) {
  const monsters = globalThis.state?.player?.getSnapshot?.()?.context?.monsters;
  if (!Array.isArray(monsters) || window.ModCoordination?.isModActive('Battle Helper')) {
    throw new Error('Player monsters not available');
  }

  const monstersToHide = monsters.filter((monster) => {
    if (monster?.hidden === true) return false;
    if (isGazerMonsterForHide(monster)) return true;
    const isAwakened = Number(monster?.tier) === 6;
    const isShiny = monster?.shiny === true;
    return !isAwakened && !isShiny;
  });

  let hiddenCount = 0;
  let totalToHide = monstersToHide.length;
  if (typeof onProgress === 'function') {
    onProgress({
      hiddenCount: 0,
      totalToHide,
      currentMonsterId: null
    });
  }

  // A creature can be sold or devoured (e.g. by Autoseller) while this slow loop works through the list.
  const stillOwned = (id) => !!globalThis.state?.player?.getSnapshot?.()?.context?.monsters?.some((m) => m.id === id);

  for (const monster of monstersToHide) {
    if (!stillOwned(monster.id)) {
      totalToHide--;
      continue;
    }
    if (typeof onProgress === 'function') {
      onProgress({
        hiddenCount,
        totalToHide,
        currentMonsterId: monster.id
      });
    }

    const sendHideRequest = (m) => fetch('https://bestiaryarena.com/api/trpc/game.hideMonster?batch=1', {
      method: 'POST',
      mode: 'cors',
      credentials: 'include',
      headers: {
        'content-type': 'application/json',
        'x-game-version': String(globalThis.state?.GAME_VERSION ?? '1')
      },
      body: JSON.stringify({
        0: {
          json: {
            hidden: true,
            monsterId: m.id
          }
        }
      })
    });
    let response = await sendHideRequest(monster);

    if (response.status === 429) {
      // Rate limited: back off once, then re-send this monster before giving up.
      const retryAfterMs = Math.min(10000, (Number(response.headers.get('retry-after')) || 3) * 1000);
      await new Promise((resolve) => setTimeout(resolve, retryAfterMs));
      response = await sendHideRequest(monster);
    }
    // 404 is also the answer for a creature the server no longer has: skip it. An unknown procedure stays fatal.
    const notFoundBody = response.status === 404 ? await response.text() : null;
    if (notFoundBody !== null && !/procedure/i.test(notFoundBody)) {
      console.warn('[Mod Settings] Auto-hide skipped a creature the server did not find:', monster.id, notFoundBody.slice(0, 300));
      totalToHide--;
      await new Promise((resolve) => setTimeout(resolve, 500));
      continue;
    }
    if (!response.ok) {
      throw new Error(`Hide request failed (${response.status})`);
    }

    hiddenCount++;
    if (typeof onProgress === 'function') {
      onProgress({
        hiddenCount,
        totalToHide,
        currentMonsterId: monster.id
      });
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  return {
    hiddenCount,
    totalToHide,
    skippedCount: monsters.length - totalToHide,
    totalCount: monsters.length
  };
}

async function runAutoHideNonShinyAndNonAwakenedMonsters(source = 'manual') {
  if (autoHideMonstersInProgress) {
    console.log('[Mod Settings] Auto-hide already in progress, skipping:', source);
    return null;
  }

  autoHideMonstersInProgress = true;
  try {
    const result = await hideNonShinyAndNonAwakenedMonsters();

    if (result && result.totalToHide > 0) {
      createToast({
        message: tReplace('mods.betterUI.autoHideComplete', { hidden: result.hiddenCount, total: result.totalToHide }),
        type: 'success',
        duration: 2500
      });
    }

    return result;
  } catch (error) {
    console.error('[Mod Settings] Auto-hide failed:', error);
    createToast({
      message: t('mods.betterUI.autoHideFailed'),
      type: 'error',
      duration: 2500
    });
    return null;
  } finally {
    autoHideMonstersInProgress = false;
  }
}

// Extract seed from replayLink string
function extractSeedFromReplayLink(replayLink) {
  if (!replayLink) return 'N/A';
  try {
    const replayMatch = replayLink.match(/"seed":(-?\d+)/);
    return replayMatch ? replayMatch[1] : 'N/A';
  } catch (e) {
    return 'N/A';
  }
}

function formatFloorsClearedReplayComment(uniqueFloors, floorSeeds) {
  const seeds = floorSeeds && typeof floorSeeds === 'object' ? floorSeeds : {};
  return `Floors cleared with this setup: ${uniqueFloors.map((floor) => {
    const pct = 100 + Number(floor) * 20;
    const raw = seeds[floor] ?? seeds[String(floor)];
    const sn = Number(raw);
    return Number.isFinite(sn) ? `${pct}% (${sn})` : `${pct}%`;
  }).join(', ')}`;
}

function enrichReplayLinkForExport(replayLink, runData = {}, fallbackCredits = '') {
  if (!replayLink || typeof replayLink !== 'string') return replayLink;
  try {
    const match = replayLink.match(/\$replay\((\{.*\})\)/);
    if (!match || !match[1]) return replayLink;
    const replayJson = JSON.parse(match[1]);

    const resolvedCredits = (
      (typeof replayJson.credits === 'string' && replayJson.credits.trim())
      || (typeof runData.credits === 'string' && runData.credits.trim())
      || (typeof runData.player === 'string' && runData.player.trim() && !/^you$/i.test(runData.player.trim()) && runData.player.trim())
      || (typeof runData.userName === 'string' && runData.userName.trim())
      || (typeof fallbackCredits === 'string' && fallbackCredits.trim() && !/^local$/i.test(fallbackCredits.trim()) && fallbackCredits.trim())
    );
    const creditsValue = resolvedCredits || undefined;

    let commentsValue = (typeof replayJson.comments === 'string' && replayJson.comments.trim())
      ? replayJson.comments.trim()
      : undefined;
    if (!commentsValue) {
      if (typeof runData.comments === 'string' && runData.comments.trim()) {
        commentsValue = runData.comments.trim();
      } else {
        const floorHistoryValues = Array.isArray(runData.floorHistory) ? runData.floorHistory : [];
        const normalizedFloors = floorHistoryValues
          .map((value) => Number(value))
          .filter((value) => Number.isFinite(value) && value > 0);
        const runFloorValue = Number(runData.floor);
        if (Number.isFinite(runFloorValue) && runFloorValue > 0) normalizedFloors.push(runFloorValue);
        const replayFloorValue = Number(replayJson.floor);
        if (Number.isFinite(replayFloorValue) && replayFloorValue > 0) normalizedFloors.push(replayFloorValue);
        const uniqueFloors = Array.from(new Set(normalizedFloors)).sort((a, b) => a - b);
        if (uniqueFloors.length > 1) {
          commentsValue = formatFloorsClearedReplayComment(uniqueFloors, runData.floorSeeds);
        }
      }
    }

    // Keep replay key order aligned with Cyclopedia exports.
    const orderedReplay = {};
    if (replayJson.region !== undefined && replayJson.region !== null) orderedReplay.region = replayJson.region;
    if (replayJson.map !== undefined && replayJson.map !== null) orderedReplay.map = replayJson.map;
    orderedReplay.floor = replayJson.floor !== undefined && replayJson.floor !== null ? replayJson.floor : 0;
    orderedReplay.season = String(getRunSeasonValue({
      ...runData,
      season: replayJson.season,
      timestamp: replayJson.timestamp !== undefined ? replayJson.timestamp : runData.timestamp,
      date: replayJson.date !== undefined ? replayJson.date : runData.date
    }));
    if (creditsValue) orderedReplay.credits = creditsValue;
    if (commentsValue) orderedReplay.comments = commentsValue;
    const replayTimestamp = Number(replayJson.timestamp);
    orderedReplay.timestamp = Number.isFinite(replayTimestamp) && replayTimestamp > 0 ? replayTimestamp : Date.now();
    const boardForNormalization = Array.isArray(replayJson.board) ? replayJson.board : [];
    const normalizedReplay = (typeof window.$normalizeReplayConfig === 'function')
      ? window.$normalizeReplayConfig({ board: boardForNormalization })
      : null;
    orderedReplay.board = Array.isArray(normalizedReplay?.board)
      ? normalizedReplay.board
      : boardForNormalization;
    orderedReplay.seed = replayJson.seed;

    return `$replay(${JSON.stringify(orderedReplay)})`;
  } catch (error) {
    return replayLink;
  }
}

// Helper function to build temp run object for replayLink generation
function buildTempRunForReplayLink(run, contextRegionName) {
  return {
    seed: run.seed,
    timestamp: run.timestamp,
    mapName: run.mapName,
    mapId: run.mapId,
    regionName: contextRegionName || run.regionName,
    floor: run.floor !== undefined && run.floor !== null ? run.floor : 0,
    credits: run.credits,
    comments: run.comments,
    player: run.player,
    userName: run.userName,
    floorHistory: Array.isArray(run.floorHistory) ? [...run.floorHistory] : undefined,
    floorSeeds: run.floorSeeds && typeof run.floorSeeds === 'object' ? { ...run.floorSeeds } : undefined,
    setup: run.setup ? {
      pieces: (run.setup.pieces || []).map(piece => ({
        tile: piece.tile,
        monsterName: piece.monsterName,
        monsterId: piece.monsterId,
        equipmentName: piece.equipmentName,
        equipId: piece.equipId,
        level: piece.level,
        equipmentStat: piece.equipmentStat,
        equipmentTier: piece.equipmentTier,
        monsterStats: piece.monsterStats
      }))
    } : null
  };
}

// Helper function to clean and prepare a run for upload
function cleanRunForUpload(bestRun, contextRegionName, baseFields) {
  const tempRun = buildTempRunForReplayLink(bestRun, contextRegionName);
  const replayLink = generateReplayLink(tempRun);
  
  const cleanRun = {
    ...baseFields,
    season: getRunSeasonValue(bestRun),
    date: bestRun.date,
    mapName: bestRun.mapName,
    replayLink: replayLink
  };
  
  // Add floorTicks if available
  if (bestRun.floorTicks !== undefined && bestRun.floorTicks !== null) {
    cleanRun.floorTicks = bestRun.floorTicks;
  }
  
  // Preserve grouped floor coverage for floor exports when available.
  if (Array.isArray(bestRun.floorHistory) && bestRun.floorHistory.length > 0) {
    cleanRun.floorHistory = [...bestRun.floorHistory];
  }
  if (bestRun.floorSeeds && typeof bestRun.floorSeeds === 'object' && Object.keys(bestRun.floorSeeds).length > 0) {
    cleanRun.floorSeeds = { ...bestRun.floorSeeds };
  }
  
  return cleanRun;
}

const SEASON_2_START_UTC_MS = Date.UTC(2026, 3, 30, 12, 0, 0); // 2026-04-30 12:00:00 UTC

function getRunSeasonValue(run) {
  // Trust explicit season first; timestamps can be rewritten by imports/exports.
  const season = Number(run?.season);
  if (Number.isFinite(season) && season > 0) {
    return season;
  }

  const timestamp = Number(run?.timestamp);
  if (Number.isFinite(timestamp) && timestamp > 0) {
    return timestamp >= SEASON_2_START_UTC_MS ? 2 : 1;
  }

  // Fallback when only date (YYYY-MM-DD) exists; no time granularity for cutoff day.
  const runDate = typeof run?.date === 'string' ? run.date.trim() : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(runDate)) {
    const parsedDate = Date.parse(`${runDate}T00:00:00Z`);
    if (Number.isFinite(parsedDate)) {
      return parsedDate >= SEASON_2_START_UTC_MS ? 2 : 1;
    }
  }

  return 1;
}

function detectCurrentSeasonFromRuns(allRuns) {
  let latestSeason = 1;
  try {
    for (const mapData of Object.values(allRuns?.runs || {})) {
      const categories = [mapData?.speedrun, mapData?.rank, mapData?.floor];
      for (const runs of categories) {
        if (!Array.isArray(runs)) continue;
        for (const run of runs) {
          const season = getRunSeasonValue(run);
          if (season > latestSeason) {
            latestSeason = season;
          }
        }
      }
    }
  } catch (error) {
    console.warn('[Mod Settings] Failed to detect current season, using season 1:', error);
  }
  return latestSeason;
}

// Game-reported season (number) and version (string) from globalThis.state; null if not yet available.
function getGameSeasonAndVersion() {
  const util = window.BestiaryModAPI?.util;
  return { gameSeason: util?.getCurrentSeason?.() ?? null, gameVersion: util?.getGameVersion?.() ?? null };
}

// The game's own season; inferred from stored runs only while the game state is unavailable.
function getCurrentSeason(allRuns) {
  return Number(getGameSeasonAndVersion().gameSeason) || detectCurrentSeasonFromRuns(allRuns);
}

function getRunsForSeason(runs, targetSeason) {
  if (!Array.isArray(runs)) return [];
  return runs.filter(run => getRunSeasonValue(run) === targetSeason);
}

function getYourRoomsForUploadValidation() {
  if (window.currentSpeedrunRankData?.yourRooms) {
    return window.currentSpeedrunRankData.yourRooms;
  }
  return globalThis.state?.player?.getSnapshot?.()?.context?.rooms || {};
}

// Always fresh world records; the shared API helper collapses calls within its 2s cooldown.
async function fetchUploadValidationLeaderboardData() {
  try {
    // Public endpoint: per-room #1 tick/rank/floor records in one request (no login needed)
    const highscores = (await window.BestiaryModAPI.util.fetchTrophyRoomData())?.highscores || {};
    return {
      best: highscores.tick || {},
      yourRooms: getYourRoomsForUploadValidation(),
      roomsHighscores: { rank: highscores.rank || {}, floor: highscores.floor || {} }
    };
  } catch (error) {
    console.warn('[Mod Settings] Error fetching trophy room highscores for run validation:', error);
    return { best: {}, yourRooms: getYourRoomsForUploadValidation(), roomsHighscores: null };
  }
}

function runSetupHasLevel1Creature(run) {
  return Boolean(run?.setup?.pieces?.some((piece) => piece?.level === 1));
}

function normalizeUserFloorDataForUploadValidation(room) {
  if (!room) return { floor: null, floorTicks: null };
  let floor = room?.floor;
  let floorTicks = room?.floorTicks;
  if ((floor === undefined || floor === null) && (floorTicks === undefined || floorTicks === null)) {
    floor = 0;
    floorTicks = room?.ticks || 0;
  }
  return { floor, floorTicks };
}

function normalizeBestFloorDataForUploadValidation(roomKey, roomsHighscores, best) {
  const bestFloorData = roomsHighscores?.floor?.[roomKey];
  let floor = bestFloorData?.floor;
  let floorTicks = bestFloorData?.floorTicks || bestFloorData?.ticks;
  if ((floor === undefined || floor === null) && (floorTicks === undefined || floorTicks === null)) {
    floor = 0;
    floorTicks = best?.[roomKey]?.ticks || 0;
  }
  return { floor, floorTicks };
}

function getRunFloorCompareTicksForUploadValidation(run) {
  if (!run) return null;
  if (run.floorTicks !== undefined && run.floorTicks !== null) {
    const floorTicks = Number(run.floorTicks);
    if (Number.isFinite(floorTicks) && floorTicks > 0) return floorTicks;
  }
  if (run.time !== undefined && run.time !== null) {
    const time = Number(run.time);
    if (Number.isFinite(time) && time > 0) return time;
  }
  return null;
}

function shouldCompareFloorRunTicksForUploadValidation(run, benchmarkFloor) {
  const runFloor = Number(run?.floor);
  const bench = Number(benchmarkFloor);
  if (!Number.isFinite(bench) || bench <= 0) return false;
  if (!Number.isFinite(runFloor) || runFloor <= 0) return false;
  return runFloor >= bench;
}

function resolveLeaderboardRoomKey(mapKey, mapName, mapData) {
  const runs = [
    ...(mapData?.speedrun || []),
    ...(mapData?.rank || []),
    ...(mapData?.floor || [])
  ];
  const mapId = runs.find((run) => run?.mapId)?.mapId;
  if (mapId) return mapId;

  const roomNames = globalThis.state?.utils?.ROOM_NAME;
  if (roomNames) {
    const target = (mapName || mapKey.replace(/^map_/, '').replace(/_/g, ' ')).toLowerCase();
    for (const [roomId, name] of Object.entries(roomNames)) {
      if (String(name).toLowerCase() === target) return roomId;
    }
  }
  return mapKey;
}

function buildMapRunValidationContext(mapKey, mapName, mapData, leaderboardData, season) {
  const roomKey = resolveLeaderboardRoomKey(mapKey, mapName, mapData);
  const yourRooms = leaderboardData?.yourRooms || {};
  const best = leaderboardData?.best || {};
  const yourRoom = yourRooms?.[roomKey];
  const { floor: yourFloor, floorTicks: yourFloorTicks } = normalizeUserFloorDataForUploadValidation(yourRoom);
  const { floor: wrFloor, floorTicks: wrFloorTicks } = normalizeBestFloorDataForUploadValidation(
    roomKey,
    leaderboardData?.roomsHighscores,
    best
  );
  return {
    season,
    yourTicks: yourRooms?.[roomKey]?.ticks || 0,
    yourBestRank: yourRooms?.[roomKey]?.rank || 0,
    wrTicks: season >= 2 ? (best?.[roomKey]?.ticks || 0) : 0,
    yourFloor: Number(yourFloor) || 0,
    yourFloorTicks: Number(yourFloorTicks) || 0,
    wrFloor: Number(wrFloor) || 0,
    wrFloorTicks: season >= 2 ? (Number(wrFloorTicks) || 0) : 0
  };
}

function getRunMightBeInvalidReasons(run, {
  season,
  category,
  yourTicks,
  wrTicks,
  yourBestRank,
  yourFloor,
  yourFloorTicks,
  wrFloor,
  wrFloorTicks
}) {
  if (season < 2) return [];

  const reasons = [];
  if (category === 'speedrun' || category === 'rank') {
    if (yourTicks > 0 && run.time < yourTicks) reasons.push('faster than your best time');
    if (wrTicks > 0 && run.time < wrTicks) reasons.push('faster than world record');
  }
  if (category === 'rank' && yourBestRank > 0 && run.points > yourBestRank) {
    reasons.push('higher than your profile best');
  }
  if (category === 'floor') {
    const runTicks = getRunFloorCompareTicksForUploadValidation(run);
    if (runTicks !== null) {
      if (shouldCompareFloorRunTicksForUploadValidation(run, yourFloor)
        && yourFloorTicks > 0
        && runTicks < yourFloorTicks) {
        reasons.push('faster than your best floor time');
      }
      if (shouldCompareFloorRunTicksForUploadValidation(run, wrFloor)
        && wrFloorTicks > 0
        && runTicks < wrFloorTicks) {
        reasons.push('faster than floor world record');
      }
    }
  }
  if (runSetupHasLevel1Creature(run)) reasons.push('has level 1 creatures');
  return reasons;
}

function isRunMightBeInvalid(run, context, category) {
  return getRunMightBeInvalidReasons(run, { ...context, category }).length > 0;
}

function findFirstValidRunForUpload(runs, context, category) {
  if (!Array.isArray(runs)) return null;
  for (const run of runs) {
    if (!isRunMightBeInvalid(run, context, category)) {
      return run;
    }
  }
  return null;
}

// Helper function to update Firebase status display
function updateFirebaseStatus(statusDiv, message, color = '#7f8fa4') {
  if (statusDiv) {
    statusDiv.textContent = message;
    statusDiv.style.color = color;
  }
}

// Settings UI for the private runs repository (section 4.4). Admin-only: the section stays
// hidden until the Firebase admin check passes. The elements live in the settings modal, so
// their listeners go away with it.
function initRunsSiteSettings(content) {
  const section = content.querySelector('#runs-site-settings-section');
  const toggle = content.querySelector('#runs-site-toggle');
  const repoInput = content.querySelector('#runs-site-repo');
  const tokenInput = content.querySelector('#runs-site-token');
  const saveBtn = content.querySelector('#runs-site-save-btn');
  const statusDiv = content.querySelector('#runs-site-status');
  if (!section || !toggle || !repoInput || !tokenInput || !saveBtn) return;

  runsSiteApi.isAdmin().then((allowed) => {
    section.style.display = allowed ? 'block' : 'none';
  }).catch(() => {});

  toggle.checked = !!config.runsSiteEnabled;
  repoInput.value = config.runsSiteRepo || '';
  if (config.runsSiteToken) tokenInput.placeholder = t('mods.betterUI.runsSiteTokenSetPlaceholder');

  toggle.addEventListener('change', () => {
    config.runsSiteEnabled = toggle.checked;
    saveConfig();
    window.dispatchEvent(new CustomEvent('betterSetupsPrivateRunsChanged'));
  });

  saveBtn.addEventListener('click', async () => {
    const repo = runsSiteNormalizeRepo(repoInput.value);
    const token = tokenInput.value.trim() || config.runsSiteToken;
    if (!repo || !token) {
      updateFirebaseStatus(statusDiv, t('mods.betterUI.runsSiteMissingCredentials'), '#dc3545');
      return;
    }
    const previous = { repo: config.runsSiteRepo, token: config.runsSiteToken };
    config.runsSiteRepo = repo;
    config.runsSiteToken = token;
    runsSiteApi.reset();
    saveBtn.disabled = true;
    updateFirebaseStatus(statusDiv, t('mods.betterUI.runsSiteTesting'), '#7f8fa4');
    try {
      const { maps, solutions } = await runsSiteApi.test();
      saveConfig();
      repoInput.value = repo;
      tokenInput.value = '';
      tokenInput.placeholder = t('mods.betterUI.runsSiteTokenSetPlaceholder');
      updateFirebaseStatus(statusDiv, tReplace('mods.betterUI.runsSiteConnected', { maps, solutions }), '#4ade80');
      window.dispatchEvent(new CustomEvent('betterSetupsPrivateRunsChanged'));
    } catch (error) {
      config.runsSiteRepo = previous.repo;
      config.runsSiteToken = previous.token;
      runsSiteApi.reset();
      updateFirebaseStatus(statusDiv, tReplace('mods.betterUI.runsSiteFailed', { error: error.message }), '#dc3545');
    } finally {
      saveBtn.disabled = false;
    }
  });
}

function normalizeReplayEntityName(name, id, idToNameMap, lookupFromGameState) {
  if (typeof name === 'string' && name.trim()) {
    return name.trim().toLowerCase();
  }

  const lookupId = id ?? (typeof name === 'number' && Number.isFinite(name) ? name : null);
  if (lookupId != null) {
    const mappedName = idToNameMap?.get?.(Number(lookupId)) ?? idToNameMap?.get?.(lookupId);
    if (typeof mappedName === 'string' && mappedName.trim()) {
      return mappedName.trim().toLowerCase();
    }

    const resolvedName = lookupFromGameState?.(lookupId);
    if (typeof resolvedName === 'string' && resolvedName.trim()) {
      return resolvedName.trim().toLowerCase();
    }
  }

  return null;
}

function resolveReplayMonsterName(piece) {
  return normalizeReplayEntityName(
    piece.monsterName,
    piece.monsterId,
    window.monsterGameIdsToNames,
    (monsterId) => globalThis.state?.utils?.getMonster?.(monsterId)?.metadata?.name
  ) || 'unknown monster';
}

function resolveReplayEquipmentName(piece) {
  return normalizeReplayEntityName(
    piece.equipmentName,
    piece.equipId,
    window.equipmentGameIdsToNames,
    (equipId) => globalThis.state?.utils?.getEquipment?.(equipId)?.metadata?.name
  ) || 'unknown equipment';
}

// Generate $replay link from run data
function generateReplayLink(runData) {
  try {
    if (!runData || !runData.seed) {
      return null;
    }
    
    const board = [];
    const normalizeMonster = (monster) => {
      if (typeof window.$normalizeReplayMonster === 'function') {
        return window.$normalizeReplayMonster(monster);
      }
      if (!monster || typeof monster !== 'object') return monster;
      const level = Number(monster.level);
      const awakened = monster.awakened === true || (Number.isFinite(level) && level > 50);
      return { ...monster, awakened };
    };
    if (runData.setup && runData.setup.pieces) {
      runData.setup.pieces.forEach(piece => {
        const boardPiece = {
          tile: piece.tile || 0
        };
        
        // Add monster as object with name and stats
        const monsterName = resolveReplayMonsterName(piece);
        boardPiece.monster = normalizeMonster({
          name: monsterName,
          level: piece.level || 1,
          hp: piece.monsterStats?.hp || 20,
          ad: piece.monsterStats?.ad || 20,
          ap: piece.monsterStats?.ap || 20,
          armor: piece.monsterStats?.armor || 20,
          magicResist: piece.monsterStats?.magicResist || 20
        });
        
        // Add equipment as object if available
        if (piece.equipmentName || piece.equipId) {
          const equipmentName = resolveReplayEquipmentName(piece);
          boardPiece.equipment = {
            name: equipmentName,
            stat: piece.equipmentStat || 'ap',
            tier: piece.equipmentTier || 5
          };
        }
        
        board.push(boardPiece);
      });
    }
    
    // Build replayData in the correct order: region, map, floor, season, board, seed
    const replayData = {};
    
    // Add region if available
    if (runData.regionName) {
      replayData.region = runData.regionName;
    }
    
    // Add map
    replayData.map = runData.mapName || runData.mapId || '';
    
    // Add floor (default to 0 if not specified)
    if (runData.floor !== undefined && runData.floor !== null) {
      replayData.floor = runData.floor;
    } else {
      replayData.floor = 0; // Default to 0 if floor not specified
    }
    replayData.season = String(getRunSeasonValue(runData));
    const replayTimestamp = Number(runData.timestamp);
    replayData.timestamp = Number.isFinite(replayTimestamp) && replayTimestamp > 0 ? replayTimestamp : Date.now();

    // Preserve run credits if available.
    const replayCredits = (
      (typeof runData.credits === 'string' && runData.credits.trim())
      || (typeof runData.player === 'string' && runData.player.trim() && !/^you$/i.test(runData.player.trim()) && runData.player.trim())
      || (typeof runData.userName === 'string' && runData.userName.trim())
    );
    const creditsValue = replayCredits || undefined;

    // Add floor-history comment when this setup has multiple cleared floors.
    let commentsValue;
    if (typeof runData.comments === 'string' && runData.comments.trim()) {
      commentsValue = runData.comments.trim();
    } else {
      const floorHistoryValues = Array.isArray(runData.floorHistory) ? runData.floorHistory : [];
      const normalizedFloors = floorHistoryValues
        .map((value) => Number(value))
        .filter((value) => Number.isFinite(value) && value > 0);
      const runFloorValue = Number(runData.floor);
      if (Number.isFinite(runFloorValue) && runFloorValue > 0) {
        normalizedFloors.push(runFloorValue);
      }
      const uniqueFloors = Array.from(new Set(normalizedFloors)).sort((a, b) => a - b);
      if (uniqueFloors.length > 1) {
        commentsValue = formatFloorsClearedReplayComment(uniqueFloors, runData.floorSeeds);
      }
    }

    // Keep replay key order aligned with Cyclopedia exports.
    const orderedReplayData = {};
    if (replayData.region !== undefined && replayData.region !== null) orderedReplayData.region = replayData.region;
    orderedReplayData.map = replayData.map;
    orderedReplayData.floor = replayData.floor;
    orderedReplayData.season = replayData.season;
    if (creditsValue) orderedReplayData.credits = creditsValue;
    if (commentsValue) orderedReplayData.comments = commentsValue;
    orderedReplayData.timestamp = replayData.timestamp;
    orderedReplayData.board = board;
    orderedReplayData.seed = runData.seed;

    return `$replay(${JSON.stringify(orderedReplayData)})`;
  } catch (error) {
    console.error('[Mod Settings] Error generating replay link:', error);
    return null;
  }
}

// Format runs as text with $replay links
// Helper function to format date in EU format: YYYY/M/D HH:mm
function formatEUDateTime(timestamp) {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  return `${year}/${month}/${day} ${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
}

function formatRunsAsText(runsData) {
  try {
    const playerName = runsData.playerName || 'Unknown Player';
    const currentPlayerName = getCurrentPlayerName();
    const exportCreditsFallback = (
      (typeof currentPlayerName === 'string' && currentPlayerName.trim() && currentPlayerName.trim())
      || (typeof runsData.playerName === 'string' && runsData.playerName.trim() && !/^local$/i.test(runsData.playerName.trim()) && runsData.playerName.trim())
      || ''
    );
    const timestamp = formatEUDateTime(Date.now());
    
    let text = `========================================\n`;
    text += `Best Runs - ${playerName}\n`;
    text += `Generated: ${timestamp}\n`;
    const { season, gameVersion } = runsData.metadata || {};
    if (season != null) text += `Season: ${season}\n`;
    if (gameVersion != null) text += `Game Version: ${gameVersion}\n`;
    text += `========================================\n\n`;

    if (!runsData.runs || Object.keys(runsData.runs).length === 0) {
      text += `No runs available.\n`;
      return text;
    }
    
    // Runs are already sorted by region when uploaded, so just iterate through them in order
    // Group by region for display (if we can determine regions)
    const regionGroups = {};
    
    try {
      const regions = globalThis.state?.utils?.REGIONS;
      const roomNames = globalThis.state?.utils?.ROOM_NAME;
      
      if (regions && Array.isArray(regions) && roomNames) {
        // Create a map of mapKey -> region name
        const mapKeyToRegion = {};
        
        regions.forEach(region => {
          if (!region.rooms) return;
          
          const regionName = resolveRegionDisplayName(region);
          
          region.rooms.forEach(room => {
            const roomId = room.id;
            const roomName = roomNames[roomId] || roomId;
            const mapKey = `map_${roomName.toLowerCase().replace(/\s+/g, '_')}`;
            mapKeyToRegion[mapKey] = regionName;
            
            // Also check by mapId
            for (const [key, mapData] of Object.entries(runsData.runs)) {
              if (mapKeyToRegion[key]) continue;
              
              const allRunsInMap = [
                ...(mapData.speedrun || []),
                ...(mapData.rank || []),
                ...(mapData.floor || [])
              ];
              
              const hasMatchingRoomId = allRunsInMap.some(run => {
                return run.mapId === roomId || run.mapId === room.id;
              });
              
              if (hasMatchingRoomId) {
                mapKeyToRegion[key] = regionName;
              }
            }
          });
        });
        
        // Create maps with region and room order for sorting
        const mapKeyToRegionOrder = {};
        const mapKeyToRoomOrder = {};
        
        regions.forEach((region, regionIndex) => {
          if (!region.rooms) return;
          
          region.rooms.forEach((room, roomIndex) => {
            const roomId = room.id;
            const roomName = roomNames[roomId] || roomId;
            const mapKey = `map_${roomName.toLowerCase().replace(/\s+/g, '_')}`;
            
            // Check if this mapKey exists in runs
            if (runsData.runs[mapKey]) {
              mapKeyToRegionOrder[mapKey] = regionIndex;
              mapKeyToRoomOrder[mapKey] = roomIndex;
            } else {
              // Also check by mapId
              for (const [key, mapData] of Object.entries(runsData.runs)) {
                if (mapKeyToRegionOrder[key] !== undefined) continue; // Already assigned
                
                const allRunsInMap = [
                  ...(mapData.speedrun || []),
                  ...(mapData.rank || []),
                  ...(mapData.floor || [])
                ];
                
                const hasMatchingRoomId = allRunsInMap.some(run => {
                  return run.mapId === roomId || run.mapId === room.id;
                });
                
                if (hasMatchingRoomId) {
                  mapKeyToRegionOrder[key] = regionIndex;
                  mapKeyToRoomOrder[key] = roomIndex;
                  break;
                }
              }
            }
          });
        });
        
        // Iterate through runs and group by region
        for (const [mapKey, mapData] of Object.entries(runsData.runs)) {
          const regionName = mapKeyToRegion[mapKey] || 'Other Maps';
          
          if (!regionGroups[regionName]) {
            regionGroups[regionName] = [];
          }
          
          // Get map name
          const allRuns = [
            ...(mapData.speedrun || []),
            ...(mapData.rank || []),
            ...(mapData.floor || [])
          ];
          
          let mapName = mapKey.replace('map_', '').replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
          if (allRuns.length > 0 && allRuns[0].mapName) {
            mapName = allRuns[0].mapName;
          } else if (allRuns.length > 0 && allRuns[0].mapId && roomNames) {
            mapName = roomNames[allRuns[0].mapId] || mapName;
          }
          
          regionGroups[regionName].push({
            mapKey: mapKey,
            mapName: mapName,
            data: mapData,
            regionOrder: mapKeyToRegionOrder[mapKey] !== undefined ? mapKeyToRegionOrder[mapKey] : 9999,
            roomOrder: mapKeyToRoomOrder[mapKey] !== undefined ? mapKeyToRoomOrder[mapKey] : 9999
          });
        }
        
        // Sort maps within each region by room order
        for (const regionName of Object.keys(regionGroups)) {
          regionGroups[regionName].sort((a, b) => {
            if (a.regionOrder !== b.regionOrder) {
              return a.regionOrder - b.regionOrder;
            }
            return a.roomOrder - b.roomOrder;
          });
        }
      } else {
        // Fallback: no region grouping, just iterate
        for (const [mapKey, mapData] of Object.entries(runsData.runs)) {
          const allRuns = [
            ...(mapData.speedrun || []),
            ...(mapData.rank || []),
            ...(mapData.floor || [])
          ];
          
          let mapName = mapKey.replace('map_', '').replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
          if (allRuns.length > 0 && allRuns[0].mapName) {
            mapName = allRuns[0].mapName;
          }
          
          if (!regionGroups['All Maps']) {
            regionGroups['All Maps'] = [];
          }
          
          regionGroups['All Maps'].push({
            mapKey: mapKey,
            mapName: mapName,
            data: mapData
          });
        }
      }
    } catch (error) {
      console.warn('[Mod Settings] Error grouping maps by region, using simple iteration:', error);
      // Fallback: just iterate through runs
      for (const [mapKey, mapData] of Object.entries(runsData.runs)) {
        const allRuns = [
          ...(mapData.speedrun || []),
          ...(mapData.rank || []),
          ...(mapData.floor || [])
        ];
        
        let mapName = mapKey.replace('map_', '').replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
        if (allRuns.length > 0 && allRuns[0].mapName) {
          mapName = allRuns[0].mapName;
        }
        
        if (!regionGroups['All Maps']) {
          regionGroups['All Maps'] = [];
        }
        
        regionGroups['All Maps'].push({
          mapKey: mapKey,
          mapName: mapName,
          data: mapData
        });
      }
    }
    
    // Sort regions by their order in REGIONS, then display
    const sortedRegionEntries = Object.entries(regionGroups).sort((a, b) => {
      const regionNameA = a[0];
      const regionNameB = b[0];
      
      // Get region order from REGIONS
      let regionOrderA = 9999;
      let regionOrderB = 9999;
      
      try {
        const regions = globalThis.state?.utils?.REGIONS;
        if (regions && Array.isArray(regions)) {
        regions.forEach((region, index) => {
          const regionId = resolveRegionDisplayName(region);
            if (regionId === regionNameA) {
              regionOrderA = index;
            }
            if (regionId === regionNameB) {
              regionOrderB = index;
            }
          });
        }
      } catch (error) {
        // Silently fail
      }
      
      return regionOrderA - regionOrderB;
    });
    
    // Display by region (maps are sorted within each region)
    for (const [regionName, maps] of sortedRegionEntries) {
      if (Object.keys(regionGroups).length > 1) {
        text += `REGION: ${regionName}\n`;
        text += `========================================\n\n`;
      }
      
      for (const map of maps) {
        const mapData = map.data;
        const mapName = map.mapName;
      
      text += `MAP: ${mapName}\n`;
      text += `----------------------------------------\n`;
      
      // Speedrun category
      if (mapData.speedrun && mapData.speedrun.length > 0) {
        const bestSpeedrun = mapData.speedrun[0];
        const speedrunReplayLink = enrichReplayLinkForExport(bestSpeedrun.replayLink, bestSpeedrun, exportCreditsFallback);
        text += `SPEEDRUN:\n`;
        text += `  Time: ${bestSpeedrun.time || 'N/A'} ticks\n`;
        text += `  Seed: ${extractSeedFromReplayLink(speedrunReplayLink)}\n`;
        text += `  Date: ${bestSpeedrun.date || 'N/A'}\n`;
        if (speedrunReplayLink) {
          text += `  ${speedrunReplayLink}\n`;
        }
        text += `\n`;
      }
      
      // Rank category
      if (mapData.rank && mapData.rank.length > 0) {
        const bestRank = mapData.rank[0];
        const rankReplayLink = enrichReplayLinkForExport(bestRank.replayLink, bestRank, exportCreditsFallback);
        text += `RANK:\n`;
        text += `  Points: ${bestRank.points || 'N/A'}\n`;
        text += `  Time: ${bestRank.time || 'N/A'} ticks\n`;
        text += `  Seed: ${extractSeedFromReplayLink(rankReplayLink)}\n`;
        text += `  Date: ${bestRank.date || 'N/A'}\n`;
        if (rankReplayLink) {
          text += `  ${rankReplayLink}\n`;
        }
        text += `\n`;
      }
      
      // Floor category (all setups per map — multiple distinct clears to floor 15)
      if (mapData.floor && mapData.floor.length > 0) {
        const floorRuns = mapData.floor;
        text += `FLOOR${floorRuns.length > 1 ? ` (${floorRuns.length} setups)` : ''}:\n`;
        floorRuns.forEach((floorRun, floorIdx) => {
          if (floorRuns.length > 1) {
            text += `  --- Setup ${floorIdx + 1} ---\n`;
          }
          const floorReplayLink = enrichReplayLinkForExport(floorRun.replayLink, floorRun, exportCreditsFallback);
          const hist = Array.isArray(floorRun.floorHistory)
            ? floorRun.floorHistory.filter((n) => Number.isFinite(Number(n)) && Number(n) > 0)
            : [];
          const peak = floorRun.floor !== undefined && floorRun.floor !== null && Number(floorRun.floor) > 0
            ? Number(floorRun.floor)
            : null;
          const floorsDisplay = hist.length > 0
            ? [...hist].sort((a, b) => Number(b) - Number(a)).join(', ')
            : (peak != null ? String(peak) : 'N/A');
          text += `  Floors: ${floorsDisplay}\n`;
          if (floorRun.floorTicks) {
            text += `  Floor Ticks: ${floorRun.floorTicks} ticks\n`;
          }
          text += `  Seed: ${extractSeedFromReplayLink(floorReplayLink)}\n`;
          text += `  Date: ${floorRun.date || 'N/A'}\n`;
          if (floorReplayLink) {
            text += `  ${floorReplayLink}\n`;
          }
        });
        text += `\n`;
      }
      
        text += `========================================\n\n`;
      }
      
      text += `\n`;
    }
    
    return text;
  } catch (error) {
    console.error('[Mod Settings] Error formatting runs as text:', error);
    return 'Error formatting runs data.';
  }
}

// Upload best runs to Firebase (options.forceFull: true for manual full rebuild)
async function uploadBestRuns(options = {}) {
  try {
    // Rate limiting: prevent uploads more than once every 3 seconds
    const now = Date.now();
    const lastUpload = config.lastFirebaseRunsUpload || 0;
    const timeSinceLastUpload = now - lastUpload;
    const minUploadInterval = 3000; // 3 seconds in milliseconds
    
    if (timeSinceLastUpload < minUploadInterval) {
      const remainingMs = minUploadInterval - timeSinceLastUpload;
      const remainingSeconds = (remainingMs / 1000).toFixed(1);
      return { success: false, rateLimited: true, retryInMs: remainingMs, error: `Please wait ${remainingSeconds} seconds before uploading again` };
    }
    
    const playerName = getCurrentPlayerName();
    if (!playerName) {
      console.error('[Mod Settings] Cannot upload runs: Player name not found');
      return { success: false, error: 'Player name not found' };
    }
    
    if (!config.firebaseRunsPassword) {
      console.error('[Mod Settings] Cannot upload runs: Password not set');
      return { success: false, error: 'Password not set' };
    }

    const enabledRegionCount = getFirebaseUploadRegionEntries().filter((entry) => isFirebaseUploadRegionEnabled(entry.id)).length;
    if (enabledRegionCount === 0) {
      return { success: false, error: t('mods.betterUI.firebaseRunsNoRegionsSelected') };
    }
    
    if (!window.RunTrackerAPI || !window.RunTrackerAPI.getAllRuns) {
      console.error('[Mod Settings] Cannot upload runs: RunTracker not available');
      return { success: false, error: 'RunTracker not available' };
    }

    if (typeof window.RunTrackerAPI.pruneInvalidEmptySetupRuns === 'function') {
      await window.RunTrackerAPI.pruneInvalidEmptySetupRuns();
    }
    
    // Get all runs from RunTracker
    const allRuns = window.RunTrackerAPI.getAllRuns();
    const currentSeason = getCurrentSeason(allRuns);
    const leaderboardData = currentSeason >= 2
      ? await fetchUploadValidationLeaderboardData()
      : { best: {}, yourRooms: getYourRoomsForUploadValidation() };

    // Best speedrun + rank per map; all floor setups per map for current season (multiple clears to floor 15)
    // Sort by region and map order before storing. Floor runs: dedupe by replay hash within this upload only
    // (full Firebase PUT must include each setup every time; cross-upload Set would drop them on re-upload).
    const pendingFloorReplayConfigHashes = new Set();
    const isDuplicateFloorReplayUpload = async (replayLink) => {
      const hashReplay = window.RunTrackerAPI?.hashReplayLinkForUpload;
      if (typeof hashReplay !== 'function') {
        return false;
      }
      const h = await hashReplay(replayLink);
      if (!h) return false;
      if (pendingFloorReplayConfigHashes.has(h)) {
        return true;
      }
      pendingFloorReplayConfigHashes.add(h);
      return false;
    };

    const bestRuns = {
      runs: {},
      // Explicit allowlist: local RunTracker metadata (migration flags, legacy lastCleanup, whole-storage
      // totals) must not leak into the cloud record. Counts are filled in below from the uploaded runs.
      metadata: {
        season: currentSeason,
        gameVersion: getGameSeasonAndVersion().gameVersion,
        totalMaps: 0,
        totalRuns: 0
      },
      playerName: playerName,
      uploadedAt: Date.now()
    };
    
    // First, collect all best runs with their region info
    const runsWithRegion = [];
    const processedMapKeys = new Set();
    
    try {
      const regions = globalThis.state?.utils?.REGIONS;
      const roomNames = globalThis.state?.utils?.ROOM_NAME;
      
      if (regions && Array.isArray(regions) && roomNames) {
        // Create a reverse lookup: mapKey -> roomId
        const mapKeyToRoomId = {};
        Object.keys(roomNames).forEach(roomId => {
          const roomName = roomNames[roomId];
          const mapKey = `map_${roomName.toLowerCase().replace(/\s+/g, '_')}`;
          mapKeyToRoomId[mapKey] = roomId;
        });
        
        // Iterate through regions in order
        regions.forEach(region => {
          if (!region.rooms) return;
          
          const regionName = resolveRegionDisplayName(region);
          
          region.rooms.forEach(room => {
            const roomId = room.id;
            const roomName = roomNames[roomId] || roomId;
            const mapKey = `map_${roomName.toLowerCase().replace(/\s+/g, '_')}`;
            
            if (allRuns.runs[mapKey]) {
              runsWithRegion.push({
                mapKey: mapKey,
                mapName: roomName,
                regionName: regionName,
                regionId: region.id,
                regionOrder: regions.indexOf(region),
                roomOrder: region.rooms.indexOf(room),
                mapData: allRuns.runs[mapKey]
              });
              processedMapKeys.add(mapKey);
            } else {
              // Also try matching by roomId if we have mapId in run data
              for (const [key, mapData] of Object.entries(allRuns.runs || {})) {
                if (processedMapKeys.has(key)) continue;
                
                const allRunsInMap = [
                  ...(mapData.speedrun || []),
                  ...(mapData.rank || []),
                  ...(mapData.floor || [])
                ];
                
                const hasMatchingRoomId = allRunsInMap.some(run => {
                  return run.mapId === roomId || run.mapId === room.id;
                });
                
                if (hasMatchingRoomId) {
                  runsWithRegion.push({
                    mapKey: key,
                    mapName: roomName,
                    regionName: regionName,
                    regionId: region.id,
                    regionOrder: regions.indexOf(region),
                    roomOrder: region.rooms.indexOf(room),
                    mapData: mapData
                  });
                  processedMapKeys.add(key);
                  break;
                }
              }
            }
          });
        });
        
        // Add any maps that weren't found in regions
        for (const [mapKey, mapData] of Object.entries(allRuns.runs || {})) {
          if (!processedMapKeys.has(mapKey)) {
            const allRunsInMap = [
              ...(mapData.speedrun || []),
              ...(mapData.rank || []),
              ...(mapData.floor || [])
            ];
            
            let mapName = mapKey.replace('map_', '').replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
            if (allRunsInMap.length > 0 && allRunsInMap[0].mapName) {
              mapName = allRunsInMap[0].mapName;
            } else if (allRunsInMap.length > 0 && allRunsInMap[0].mapId && roomNames) {
              mapName = roomNames[allRunsInMap[0].mapId] || mapName;
            }
            
            runsWithRegion.push({
              mapKey: mapKey,
              mapName: mapName,
              regionName: 'Other Maps',
              regionId: FIREBASE_UPLOAD_OTHER_REGION_ID,
              regionOrder: 9999, // Put at the end
              roomOrder: 9999,
              mapData: mapData
            });
          }
        }
        
        // Sort by region order, then by room order
        runsWithRegion.sort((a, b) => {
          if (a.regionOrder !== b.regionOrder) {
            return a.regionOrder - b.regionOrder;
          }
          return a.roomOrder - b.roomOrder;
        });
      } else {
        // Fallback: just use all runs in original order
        for (const [mapKey, mapData] of Object.entries(allRuns.runs || {})) {
          runsWithRegion.push({
            mapKey: mapKey,
            mapName: mapKey.replace('map_', '').replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
            regionName: 'Unknown Region',
            regionId: FIREBASE_UPLOAD_OTHER_REGION_ID,
            regionOrder: 0,
            roomOrder: 0,
            mapData: mapData
          });
        }
      }
    } catch (error) {
      console.warn('[Mod Settings] Error sorting runs by region, using original order:', error);
      // Fallback: just use all runs in original order
      for (const [mapKey, mapData] of Object.entries(allRuns.runs || {})) {
        runsWithRegion.push({
          mapKey: mapKey,
          mapName: mapKey.replace('map_', '').replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
          regionName: 'Unknown Region',
          regionId: FIREBASE_UPLOAD_OTHER_REGION_ID,
          regionOrder: 0,
          roomOrder: 0,
          mapData: mapData
        });
      }
    }
    
    // Extract best speedrun/rank per map; all floor setups for current season (now in sorted order)
    for (const { mapKey, mapData, regionName: contextRegionName, regionId, mapName } of runsWithRegion) {
      if (!isFirebaseUploadRegionEnabled(regionId)) {
        continue;
      }
      const validationContext = buildMapRunValidationContext(
        mapKey,
        mapName,
        mapData,
        leaderboardData,
        currentSeason
      );
      const cleanMapData = {
        speedrun: [],
        rank: [],
        floor: []
      };
      
      // Clean speedrun runs - skip "might be invalid" entries, use next valid run
      const currentSeasonSpeedruns = getRunsForSeason(mapData.speedrun, currentSeason);
      const bestSpeedrun = findFirstValidRunForUpload(currentSeasonSpeedruns, validationContext, 'speedrun');
      if (bestSpeedrun) {
        const cleanSpeedrun = cleanRunForUpload(bestSpeedrun, contextRegionName, {
          time: bestSpeedrun.time
        });
        cleanMapData.speedrun = [cleanSpeedrun];
      }
      
      // Clean rank runs - skip "might be invalid" entries, use next valid run
      const currentSeasonRankRuns = getRunsForSeason(mapData.rank, currentSeason);
      const bestRank = findFirstValidRunForUpload(currentSeasonRankRuns, validationContext, 'rank');
      if (bestRank) {
        const cleanRank = cleanRunForUpload(bestRank, contextRegionName, {
          points: bestRank.points,
          time: bestRank.time
        });
        cleanMapData.rank = [cleanRank];
      }
      
      // Clean floor runs — upload every setup for this season (RunTracker keeps one row per setup)
      const currentSeasonFloorRuns = getRunsForSeason(mapData.floor, currentSeason);
      if (currentSeasonFloorRuns.length > 0) {
        cleanMapData.floor = [];
        const floorCandidates = currentSeasonFloorRuns.filter(
          (run) => run.floor !== undefined && run.floor !== null && run.floor > 0
        );
        for (const floorRun of floorCandidates) {
          if (isRunMightBeInvalid(floorRun, validationContext, 'floor')) {
            continue;
          }
          const cleanFloor = cleanRunForUpload(floorRun, contextRegionName, {
            floor: floorRun.floor,
            floorTicks: floorRun.floorTicks
          });
          if (await isDuplicateFloorReplayUpload(cleanFloor.replayLink)) {
            continue;
          }
          cleanMapData.floor.push(cleanFloor);
        }
      }
      
      bestRuns.runs[mapKey] = cleanMapData;
    }
    
    // Sort runs by region order before storing
    // JavaScript objects maintain insertion order, so we'll create a new ordered object
    let orderedRuns = {};
    
    try {
      const regions = globalThis.state?.utils?.REGIONS;
      const roomNames = globalThis.state?.utils?.ROOM_NAME;
      
      if (regions && Array.isArray(regions) && roomNames) {
        // Create a map of mapKey -> region order for sorting
        const mapKeyToRegionOrder = {};
        const mapKeyToRoomOrder = {};
        
        regions.forEach((region, regionIndex) => {
          if (!region.rooms) return;
          
          region.rooms.forEach((room, roomIndex) => {
            const roomId = room.id;
            const roomName = roomNames[roomId] || roomId;
            const mapKey = `map_${roomName.toLowerCase().replace(/\s+/g, '_')}`;
            
            if (bestRuns.runs[mapKey]) {
              mapKeyToRegionOrder[mapKey] = regionIndex;
              mapKeyToRoomOrder[mapKey] = roomIndex;
            } else {
              // Also check by mapId
              for (const [key, mapData] of Object.entries(bestRuns.runs)) {
                if (mapKeyToRegionOrder[key] !== undefined) continue; // Already assigned
                
                const allRunsInMap = [
                  ...(mapData.speedrun || []),
                  ...(mapData.rank || []),
                  ...(mapData.floor || [])
                ];
                
                const hasMatchingRoomId = allRunsInMap.some(run => {
                  return run.mapId === roomId || run.mapId === room.id;
                });
                
                if (hasMatchingRoomId) {
                  mapKeyToRegionOrder[key] = regionIndex;
                  mapKeyToRoomOrder[key] = roomIndex;
                  break;
                }
              }
            }
          });
        });
        
        // Sort map keys by region order, then by room order
        const sortedMapKeys = Object.keys(bestRuns.runs).sort((a, b) => {
          const regionOrderA = mapKeyToRegionOrder[a] !== undefined ? mapKeyToRegionOrder[a] : 9999;
          const regionOrderB = mapKeyToRegionOrder[b] !== undefined ? mapKeyToRegionOrder[b] : 9999;
          
          if (regionOrderA !== regionOrderB) {
            return regionOrderA - regionOrderB;
          }
          
          const roomOrderA = mapKeyToRoomOrder[a] !== undefined ? mapKeyToRoomOrder[a] : 9999;
          const roomOrderB = mapKeyToRoomOrder[b] !== undefined ? mapKeyToRoomOrder[b] : 9999;
          
          return roomOrderA - roomOrderB;
        });
        
        // Build ordered runs object (maintains insertion order in modern JS)
        sortedMapKeys.forEach(mapKey => {
          orderedRuns[mapKey] = bestRuns.runs[mapKey];
        });
      } else {
        // Fallback: keep original order
        orderedRuns = bestRuns.runs;
      }
    } catch (error) {
      console.warn('[Mod Settings] Error sorting runs by region during upload, using original order:', error);
      orderedRuns = bestRuns.runs;
    }
    
    // Replace runs with ordered version
    bestRuns.runs = orderedRuns;
    bestRuns.metadata.totalMaps = Object.keys(bestRuns.runs).length;
    bestRuns.metadata.totalRuns = Object.values(bestRuns.runs).reduce(
      (n, m) => n + (m.speedrun?.length || 0) + (m.rank?.length || 0) + (m.floor?.length || 0),
      0
    );

    const success = await uploadBestRunsToFirebase(
      playerName,
      bestRuns,
      config.firebaseRunsPassword,
      { forceFull: options?.forceFull === true }
    );
    
    if (success) {
      config.lastFirebaseRunsUpload = Date.now();
      saveConfig();
      return { success: true };
    } else {
      return { success: false, error: 'Upload failed' };
    }
  } catch (error) {
    console.error('[Mod Settings] Error uploading best runs:', error);
    return { success: false, error: error.message };
  }
}

// Fetch player runs from Firebase
async function fetchPlayerRuns(playerName, password, season = null) {
  try {
    if (!playerName || !password) {
      return null;
    }

    const seasonToFetch = Number(season)
      || getCurrentSeason(window.RunTrackerAPI?.getAllRuns?.());
    const remoteData = await fetchRunsFromFirebase(playerName, seasonToFetch);
    if (!remoteData) {
      return null;
    }
    
    const decryptedData = await decryptBestRunsFromFirebaseRecord(remoteData, password);
    return decryptedData;
  } catch (error) {
    console.error('[Mod Settings] Error fetching player runs:', error);
    return null;
  }
}

// Download runs as .txt file
async function downloadRunsAsTxt(playerName, password, source = 'local') {
  try {
    let runsData = null;
    
    if (source === 'firebase') {
      if (!playerName || !password) {
        console.error('[Mod Settings] Player name and password required for Firebase source');
        return { success: false, error: 'Player name and password required' };
      }
      runsData = await fetchPlayerRuns(playerName, password);
      if (!runsData) {
        return { success: false, error: 'Failed to fetch or decrypt runs' };
      }
    } else {
      // Local source - same export rules as Firebase upload (best speedrun/rank; all floor setups)
      if (!window.RunTrackerAPI || !window.RunTrackerAPI.getAllRuns) {
        return { success: false, error: 'RunTracker not available' };
      }

      if (typeof window.RunTrackerAPI.pruneInvalidEmptySetupRuns === 'function') {
        await window.RunTrackerAPI.pruneInvalidEmptySetupRuns();
      }

      const allRuns = window.RunTrackerAPI.getAllRuns();
      const currentSeason = getCurrentSeason(allRuns);
      const leaderboardData = currentSeason >= 2
        ? await fetchUploadValidationLeaderboardData()
        : { best: {}, yourRooms: getYourRoomsForUploadValidation() };

      // Best per map for speedrun/rank; all floor setups per map for current season
      const bestRuns = {
        runs: {},
        metadata: {
          ...(allRuns.metadata || {}),
          season: currentSeason,
          gameVersion: getGameSeasonAndVersion().gameVersion
        },
        playerName: 'local', // Use 'local' for local downloads since it's the user's own data
        uploadedAt: Date.now()
      };
      
      // Extract runs per map (same logic as upload)
      // First, build a map of mapKey -> regionName (same as upload logic)
      const mapKeyToRegionName = {};
      
      try {
        const regions = globalThis.state?.utils?.REGIONS;
        const roomNames = globalThis.state?.utils?.ROOM_NAME;
        
        if (regions && Array.isArray(regions) && roomNames) {
          // Create a reverse lookup: mapKey -> roomId
          const mapKeyToRoomId = {};
          Object.keys(roomNames).forEach(roomId => {
            const roomName = roomNames[roomId];
            const mapKey = `map_${roomName.toLowerCase().replace(/\s+/g, '_')}`;
            mapKeyToRoomId[mapKey] = roomId;
          });
          
          // Iterate through regions to find which region each map belongs to
          regions.forEach(region => {
            if (!region.rooms) return;
            
            const regionName = resolveRegionDisplayName(region);
            
            region.rooms.forEach(room => {
              const roomId = room.id;
              const roomName = roomNames[roomId] || roomId;
              const mapKey = `map_${roomName.toLowerCase().replace(/\s+/g, '_')}`;
              
              if (allRuns.runs[mapKey]) {
                mapKeyToRegionName[mapKey] = regionName;
              } else {
                // Also try matching by roomId if we have mapId in run data
                for (const [key, mapData] of Object.entries(allRuns.runs || {})) {
                  if (mapKeyToRegionName[key]) continue; // Already assigned
                  
                  const allRunsInMap = [
                    ...(mapData.speedrun || []),
                    ...(mapData.rank || []),
                    ...(mapData.floor || [])
                  ];
                  
                  const hasMatchingRoomId = allRunsInMap.some(run => {
                    return run.mapId === roomId || run.mapId === room.id;
                  });
                  
                  if (hasMatchingRoomId) {
                    mapKeyToRegionName[key] = regionName;
                    break;
                  }
                }
              }
            });
          });
        }
      } catch (error) {
        console.warn('[Mod Settings] Error determining regions for local download:', error);
      }
      
      for (const [mapKey, mapData] of Object.entries(allRuns.runs || {})) {
        const cleanMapData = {
          speedrun: [],
          rank: [],
          floor: []
        };
        
        // Get the correct region name for this map
        const contextRegionName = mapKeyToRegionName[mapKey] || null;
        const mapName = mapKey.replace('map_', '').replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
        const validationContext = buildMapRunValidationContext(
          mapKey,
          mapName,
          mapData,
          leaderboardData,
          currentSeason
        );
        
        // Best valid speedrun — skip "might be invalid" entries
        const currentSeasonSpeedruns = getRunsForSeason(mapData.speedrun, currentSeason);
        const bestSpeedrun = findFirstValidRunForUpload(currentSeasonSpeedruns, validationContext, 'speedrun');
        if (bestSpeedrun && bestSpeedrun.time !== undefined && bestSpeedrun.time !== null) {
          const cleanSpeedrun = cleanRunForUpload(bestSpeedrun, contextRegionName, {
            time: bestSpeedrun.time
          });
          cleanMapData.speedrun = [cleanSpeedrun];
        }
        
        // Best valid rank — skip "might be invalid" entries
        const currentSeasonRankRuns = getRunsForSeason(mapData.rank, currentSeason);
        const bestRank = findFirstValidRunForUpload(currentSeasonRankRuns, validationContext, 'rank');
        if (bestRank && bestRank.points !== undefined && bestRank.points !== null) {
          const cleanRank = cleanRunForUpload(bestRank, contextRegionName, {
            points: bestRank.points,
            time: bestRank.time
          });
          cleanMapData.rank = [cleanRank];
        }
        
        // All floor setups for current season — same as upload
        const currentSeasonFloorRuns = getRunsForSeason(mapData.floor, currentSeason);
        if (currentSeasonFloorRuns.length > 0) {
          cleanMapData.floor = currentSeasonFloorRuns
            .filter((run) => run.floor !== undefined && run.floor !== null && run.floor > 0)
            .filter((run) => !isRunMightBeInvalid(run, validationContext, 'floor'))
            .map((floorRun) =>
              cleanRunForUpload(floorRun, contextRegionName, {
                floor: floorRun.floor,
                floorTicks: floorRun.floorTicks
              })
            );
        }
        
        // Only add map if it has at least one run
        if (cleanMapData.speedrun.length > 0 || cleanMapData.rank.length > 0 || cleanMapData.floor.length > 0) {
          bestRuns.runs[mapKey] = cleanMapData;
        }
      }
      
      runsData = bestRuns;
    }
    
    // Format as text
    const textContent = formatRunsAsText(runsData);
    
    // Create blob and download
    const blob = new Blob([textContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    // For local downloads, use 'local' as filename; for Firebase, use the actual player name
    const safePlayerName = (source === 'local') 
      ? 'local'
      : ((runsData.playerName && typeof runsData.playerName === 'string' && runsData.playerName.trim()) 
          ? runsData.playerName.trim().replace(/[^a-zA-Z0-9_-]/g, '_') 
          : 'unknown');
    a.download = `best-runs-${safePlayerName}-${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    if (a.parentNode) {
      a.parentNode.removeChild(a);
    }
    URL.revokeObjectURL(url);
    
    console.log('[Mod Settings] Successfully downloaded runs as .txt');
    return { success: true };
  } catch (error) {
    console.error('[Mod Settings] Error downloading runs as .txt:', error);
    return { success: false, error: error.message };
  }
}

// Auto-upload hook for RunTracker
// RunTracker fires `runtracker:runsUpdated` on every stored change (new, replaced, or improved
// record), so listen to that instead of polling the run count (replacements keep the count equal).
let autoUploadListening = false;
let autoUploadDebounceTimer = null;
let autoUploadInFlight = false;
let autoUploadDirty = false;
const AUTO_UPLOAD_DEBOUNCE_MS = 4000; // > uploadBestRuns' 3s rate limit

function autoUploadEnabled() {
  return !!(config.autoUploadRuns && config.enableFirebaseRunsUpload && config.firebaseRunsPassword);
}

async function runAutoUpload() {
  autoUploadDebounceTimer = null;
  if (!autoUploadEnabled()) return;
  if (autoUploadInFlight) {
    autoUploadDirty = true;
    return;
  }
  autoUploadInFlight = true;
  try {
    const result = await uploadBestRuns();
    if (result.success) {
      console.log('[Mod Settings] Auto-upload successful');
    } else if (result.rateLimited) {
      // Not a failure: retry once the cooldown has passed.
      if (autoUploadDebounceTimer) clearTimeout(autoUploadDebounceTimer);
      autoUploadDebounceTimer = setTimeout(runAutoUpload, Math.max(500, result.retryInMs + 250));
    } else {
      if (recentlyHadNetworkFetchError()) {
        console.warn('[Mod Settings] Auto-upload failed (network unavailable):', result.error);
      } else {
        console.error('[Mod Settings] Auto-upload failed:', result.error);
      }
    }
  } finally {
    autoUploadInFlight = false;
    if (autoUploadDirty) {
      autoUploadDirty = false;
      handleAutoUploadRunsUpdated();
    }
  }
}

function handleAutoUploadRunsUpdated() {
  if (!autoUploadEnabled()) return;
  if (autoUploadDebounceTimer) clearTimeout(autoUploadDebounceTimer);
  autoUploadDebounceTimer = setTimeout(runAutoUpload, AUTO_UPLOAD_DEBOUNCE_MS);
}

function startAutoUploadMonitor() {
  if (!config.autoUploadRuns || !config.enableFirebaseRunsUpload) {
    return;
  }
  if (autoUploadListening) return;
  window.addEventListener('runtracker:runsUpdated', handleAutoUploadRunsUpdated);
  autoUploadListening = true;
}

function stopAutoUploadMonitor() {
  if (autoUploadListening) {
    window.removeEventListener('runtracker:runsUpdated', handleAutoUploadRunsUpdated);
    autoUploadListening = false;
  }
  if (autoUploadDebounceTimer) {
    clearTimeout(autoUploadDebounceTimer);
    autoUploadDebounceTimer = null;
  }
  autoUploadDirty = false;
}

// One-time copy of the pre-per-season Firebase record into its season slot
if (config.enableFirebaseRunsUpload) {
  scheduleTimeout(() => {
    migrateLegacyFirebaseRuns(getCurrentPlayerName());
  }, 5000);
}

// Start monitor if enabled
if (config.autoUploadRuns && config.enableFirebaseRunsUpload) {
  // Wait a bit for RunTracker to initialize
  scheduleTimeout(() => {
    startAutoUploadMonitor();
  }, 5000);
}

// =======================
// 5. Backup Functions
// =======================

// Safe DOM element removal helper
function safeRemoveElement(element) {
  if (element && element.parentNode && element.parentNode.contains(element)) {
    element.parentNode.removeChild(element);
  } else if (element && element.remove) {
    element.remove();
  }
}

// Toast creation function
function createToast({ message, type = 'info', duration = 5000, icon = null }) {
  // Messages are trusted HTML built by this mod (spans, <br>, emoji); BAToast takes it as a node.
  const template = document.createElement('template');
  template.innerHTML = message;
  const handle = window.BAToast?.show({ mod: t('mods.betterUI.modName'), message: template.content, type, duration, icon });
  return { remove: () => handle?.remove() };
}

// Format storage size (KB to MB conversion when >= 1000 KB)
function formatStorageSize(kb) {
  if (kb >= 1000) {
    const mb = (kb / 1024).toFixed(2);
    return `${mb} MB`;
  }
  return `${kb} KB`;
}

// Utility function to generate user-friendly summary
function generateConfigSummary(data, isImport = false) {
  const summary = [];
  
  // Count enabled/disabled mods
  if (data.localMods && data.localMods.length > 0) {
    const enabledMods = data.localMods.filter(mod => mod.enabled).length;
    const disabledMods = data.localMods.length - enabledMods;
    summary.push(tReplace('mods.betterUI.summaryMods', { count: data.localMods.length, enabled: enabledMods, disabled: disabledMods }));
  }
  
  // Add manual mods if any
  if (data.manualMods && data.manualMods.length > 0) {
    summary.push(tReplace('mods.betterUI.summaryCustomMods', { count: data.manualMods.length }));
  }
  
  // Add game data info
  if (data.gameLocalStorage && Object.keys(data.gameLocalStorage).length > 0) {
    const gameDataItems = [];
    if (data.gameLocalStorage['stored-setup-labels']) {
      try {
        const setupLabels = JSON.parse(data.gameLocalStorage['stored-setup-labels']);
        gameDataItems.push(tReplace('mods.betterUI.summarySetupLabelsCount', { count: setupLabels.length }));
      } catch (e) {
        gameDataItems.push(t('mods.betterUI.summarySetupLabels'));
      }
    }
    if (data.gameLocalStorage['stored-setups']) {
      gameDataItems.push(t('mods.betterUI.summarySavedSetups'));
    }
    if (data.gameLocalStorage['autoseller-settings']) {
      gameDataItems.push(t('mods.betterUI.summaryAutosellerSettings'));
    }
    if (data.gameLocalStorage['bestiary-automator-config']) {
      gameDataItems.push(t('mods.betterUI.summaryAutomatorConfig'));
    }
    
    if (gameDataItems.length > 0) {
      summary.push(tReplace('mods.betterUI.summaryGameData', { items: gameDataItems.join(', ') }));
    } else {
      summary.push(tReplace('mods.betterUI.summaryGameSettings', { count: Object.keys(data.gameLocalStorage).length }));
    }
  }
  
  // Add run data info
  if (data.runData && data.runData.metadata) {
    const runStats = data.runData.metadata;
    if (runStats.totalRuns > 0) {
      const estimatedSizeKB = Math.round((runStats.totalRuns * 1115) / 1024);
      summary.push(tReplace('mods.betterUI.summaryRunData', { runs: runStats.totalRuns, maps: runStats.totalMaps, size: formatStorageSize(estimatedSizeKB) }));
    }
  }
  
  // Add Hunt Analyzer data info (stored sessions may be pruned; prefer lifetime battle count)
  if (data.huntAnalyzerData && data.huntAnalyzerData.data) {
    const huntData = data.huntAnalyzerData.data;
    const storedSessions = huntData.sessions ? huntData.sessions.length : 0;
    const lifetimeBattles = Math.max(
      storedSessions,
      huntData.session?.count || 0,
      (huntData.totals?.wins || 0) + (huntData.totals?.losses || 0)
    );
    if (lifetimeBattles > 0 || storedSessions > 0) {
      const estimatedSizeKB = Math.round((JSON.stringify(huntData).length) / 1024);
      const detail = storedSessions > 0 && storedSessions < lifetimeBattles
        ? tReplace('mods.betterUI.summaryHuntBattlesStored', { count: lifetimeBattles, stored: storedSessions })
        : tReplace('mods.betterUI.summaryHuntBattles', { count: lifetimeBattles });
      summary.push(tReplace('mods.betterUI.summaryHuntAnalyzer', { detail, size: formatStorageSize(estimatedSizeKB) }));
    }
  }
  
  // Add settings info
  const settings = [];
  if (data.locale && data.locale !== 'en-US') {
    settings.push(tReplace('mods.betterUI.summaryLanguage', { locale: data.locale }));
  }
  if (settings.length > 0) {
    summary.push(tReplace('mods.betterUI.summarySettings', { items: settings.join(', ') }));
  }
  
  return summary;
}

// Ask Hunt Analyzer to flush in-memory state into localStorage before export.
async function flushHuntAnalyzerBeforeExport() {
  const saveCandidates = [
    window.HuntAnalyzerAPI?.saveData,
    window.saveHuntAnalyzerData,
    window.HuntAnalyzerState?.saveData
  ];

  for (const candidate of saveCandidates) {
    if (typeof candidate !== 'function') continue;
    try {
      await candidate();
      console.log('[Mod Settings] Hunt Analyzer data flush completed before export');
      return true;
    } catch (error) {
      console.warn('[Mod Settings] Hunt Analyzer flush attempt failed:', error);
    }
  }

  return false;
}

async function readHuntAnalyzerDataForExport() {
  if (typeof window.HuntAnalyzerAPI?.exportAll === 'function') {
    try {
      return await window.HuntAnalyzerAPI.exportAll();
    } catch (error) {
      console.warn('[Mod Settings] Hunt Analyzer exportAll failed, falling back to localStorage:', error);
    }
  }

  const huntData = localStorage.getItem('huntAnalyzerData');
  const huntState = localStorage.getItem('huntAnalyzerState');
  const huntSettings = localStorage.getItem('huntAnalyzerSettings');
  if (!huntData && !huntState && !huntSettings) return null;

  return {
    data: huntData ? JSON.parse(huntData) : null,
    state: huntState ? JSON.parse(huntState) : null,
    settings: huntSettings ? JSON.parse(huntSettings) : null
  };
}

// Export configuration function
async function exportConfiguration(modal) {
  try {
    // Show loading state
    const exportBtn = document.getElementById('export-config-btn');
    if (exportBtn) {
      exportBtn.textContent = `⏳ ${t('mods.betterUI.backupExporting')}`;
      exportBtn.disabled = true;
    }
    
    // Get all active scripts and their configs
    const activeScripts = await api.service.getActiveScripts();
    
    // Get local mods from background script with fallback to page context
    const localModsData = await new Promise(resolve => {
      // Use postMessage bridge to avoid chrome.runtime.sendMessage() error from webpage context
      const messageId = 'getLocalMods_' + Date.now() + '_' + Math.random();
      let responseHandler = null;
      let timeoutId = null;
      
      // Set up response listener
      responseHandler = (event) => {
        if (event.source !== window) return;
        if (event.data && event.data.from === 'BESTIARY_EXTENSION' && event.data.id === messageId) {
          clearTimeout(timeoutId);
          window.removeEventListener('message', responseHandler);
          
          if (event.data.response && event.data.response.success && event.data.response.mods && event.data.response.mods.length > 0) {
            resolve(event.data.response.mods);
          } else {
            // Fallback: try to get mods from current page context
            if (window.localMods && Array.isArray(window.localMods) && window.localMods.length > 0) {
              resolve(window.localMods);
            } else {
              resolve([]);
            }
          }
        }
      };
      
      // Set up timeout fallback
      timeoutId = setTimeout(() => {
        window.removeEventListener('message', responseHandler);
        // Fallback: try to get mods from current page context
        if (window.localMods && Array.isArray(window.localMods) && window.localMods.length > 0) {
          resolve(window.localMods);
        } else {
          resolve([]);
        }
      }, 5000);
      
      window.addEventListener('message', responseHandler);
      
      // Send request via postMessage bridge
      window.postMessage({
        from: 'BESTIARY_CLIENT',
        id: messageId,
        message: {
          action: 'getLocalMods'
        }
      }, '*');
    });
    
    // One read of extension storage; everything below picks what it needs from it
    const allStorageData = await new Promise(resolve => {
      if (window.browserAPI && window.browserAPI.storage && window.browserAPI.storage.local) {
        window.browserAPI.storage.local.get(null, result => {
          resolve(result || {});
        });
      } else {
        resolve({});
      }
    });
    const manualModsData = allStorageData.manualMods || [];
    const localModsConfigData = allStorageData.localModsConfig || {};
    const localeData = allStorageData.locale || 'en-US';
     
    // Get run data if checkbox is checked
    let runData = null;
    const runDataCheckbox = document.getElementById('export-run-data');
    const includeRunData = !!(runDataCheckbox && runDataCheckbox.checked);
    
    if (includeRunData) {
      try {
        if (window.RunTrackerAPI) {
          runData = window.RunTrackerAPI.getAllRuns();
        } else {
          runData = allStorageData.ba_local_runs || null;
        }
        if (runData) {
          console.log('[Mod Settings] Including Run Tracker data in export');
        }
      } catch (error) {
        console.warn('[Mod Settings] Could not read Run Tracker data:', error);
      }
    }
    
    // Script caches go to scriptCaches; the rest goes to modLocalStorage, minus internal snapshots and opted-out run data
    const scriptCaches = {};
    const modLocalStorage = {};
     
    Object.keys(allStorageData).forEach(key => {
      if (key.startsWith('script_')) {
        scriptCaches[key] = allStorageData[key];
      } else if (key.startsWith('__ba_') || (key === 'ba_local_runs' && !includeRunData)) {
        // the pre-import safety snapshot would nest inside every export; run data only goes out when asked for
      } else {
        modLocalStorage[key] = allStorageData[key];
      }
    });
    
    // Get game localStorage data (setup labels, mod data, etc.)
    let gameLocalStorage = {};
    try {
      // Access the game page's localStorage directly
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) {
          try {
            // Skip Hunt Analyzer data - it's handled separately
            if (key === 'huntAnalyzerData' || key === 'huntAnalyzerState' || key === 'huntAnalyzerSettings') {
              continue;
            }
            const value = localStorage.getItem(key);
            gameLocalStorage[key] = value;
          } catch (e) {
            console.warn('Could not read localStorage key:', key, e);
          }
        }
      }
      
      console.log(`[Mod Settings] Captured ${Object.keys(gameLocalStorage).length} localStorage items from game`);
    } catch (error) {
      console.log('[Mod Settings] Could not access game localStorage:', error);
    }
    
    // The Mod Settings config holds credentials; a backup that gets shared must not carry them.
    try {
      if (gameLocalStorage[STORAGE_KEY]) {
        const exportedConfig = JSON.parse(gameLocalStorage[STORAGE_KEY]);
        delete exportedConfig.firebaseRunsPassword;
        delete exportedConfig.runsSiteToken;
        gameLocalStorage[STORAGE_KEY] = JSON.stringify(exportedConfig);
      }
    } catch (_) {
      delete gameLocalStorage[STORAGE_KEY];
    }
    
    // Get Hunt Analyzer data if checkbox is checked
    let huntAnalyzerData = null;
    const huntAnalyzerCheckbox = document.getElementById('export-hunt-analyzer');
    
    if (huntAnalyzerCheckbox && huntAnalyzerCheckbox.checked) {
      try {
        await flushHuntAnalyzerBeforeExport();
        huntAnalyzerData = await readHuntAnalyzerDataForExport();
        if (huntAnalyzerData) {
          console.log('[Mod Settings] Including Hunt Analyzer data in export');
        }
      } catch (error) {
        console.warn('[Mod Settings] Could not read Hunt Analyzer data:', error);
      }
    }
    
    // Create export data
    const exportData = {
      timestamp: new Date().toISOString(),
      activeScripts: activeScripts || [],
      localMods: localModsData || [],
      manualMods: manualModsData || [],
      localModsConfig: localModsConfigData || {},
      locale: localeData || 'en-US',
      runData: runData,
      scriptCaches: scriptCaches,
      modLocalStorage: modLocalStorage,
      gameLocalStorage: gameLocalStorage,
      huntAnalyzerData: huntAnalyzerData,
      exportInfo: {
        totalActiveScripts: (activeScripts || []).length,
        totalLocalMods: (localModsData || []).length,
        totalManualMods: (manualModsData || []).length,
        hasRunData: !!runData,
        hasScriptCaches: Object.keys(scriptCaches).length > 0,
        hasModLocalStorage: Object.keys(modLocalStorage).length > 0,
        hasGameLocalStorage: Object.keys(gameLocalStorage).length > 0,
        hasHuntAnalyzerData: !!huntAnalyzerData
      }
    };
    
    // Create and download file
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bestiary-arena-config-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    if (a.parentNode) {
      a.parentNode.removeChild(a);
    }
    URL.revokeObjectURL(url);
    
    // Create user-friendly export summary
    const summary = generateConfigSummary(exportData);
    
    // Reset button state
    if (exportBtn) {
      exportBtn.textContent = `📤 ${t('mods.betterUI.backupExportButton')}`;
      exportBtn.disabled = false;
    }
    
    // Show success message using toast
    try {
      createToast({
        message: `<span class="text-valid">${window.BANativeIcon.html('yes', 14)} ${t('mods.betterUI.backupExportSuccess')}</span><br><span class="text-whiteHighlight">📦 ${t('mods.betterUI.backupWhatWasSaved')}</span><br>• ${summary.join('<br>• ')}`,
        type: 'success',
        duration: 8000
      });
    } catch (toastError) {
      console.error('[Mod Settings] Could not show export success toast:', toastError);
    }
    
    // Close the modal after successful export
    try {
      if (modal && typeof modal.close === 'function') {
        modal.close();
      } else {
        // Fallback: remove modal elements from DOM
        document.querySelectorAll('.modal-bg, .modal-content, .modal-overlay, [role="dialog"]').forEach(el => {
          safeRemoveElement(el);
        });
      }
    } catch (closeError) {
      console.warn('[Mod Settings] Could not close modal after export:', closeError);
    }
    
  } catch (error) {
    console.error('[Mod Settings] Error exporting configuration:', error);
    
    // Reset button state
    const exportBtn = document.getElementById('export-config-btn');
    if (exportBtn) {
      exportBtn.textContent = `📤 ${t('mods.betterUI.backupExportButton')}`;
      exportBtn.disabled = false;
    }
    
    // Show error message using toast
    try {
      createToast({
        message: `<span class="text-invalid">${window.BANativeIcon.html('no', 14)} ${t('mods.betterUI.backupExportFailedTitle')}</span><br><span class="text-whiteHighlight">${tReplace('mods.betterUI.backupExportFailed', { error: error.message })}</span>`,
        type: 'error',
        duration: 6000
      });
    } catch (toastError) {
      console.error('[Mod Settings] Could not show export error toast:', toastError);
    }
  }
}

// Recovery helper for the pre-import safety snapshot written by importConfiguration().
// Run from the DevTools console: `await window.__baRestorePreimportBackup()` restores only
// keys that are currently missing; pass `true` to overwrite existing keys too.
async function restorePreimportBackup(overwriteExisting = false) {
  if (!window.browserAPI?.storage?.local) {
    console.error('[Mod Settings] No extension storage available');
    return { restored: 0, error: 'no-storage' };
  }
  const stored = await new Promise(resolve => {
    window.browserAPI.storage.local.get('__ba_preimport_backup', r => resolve(r && r.__ba_preimport_backup));
  });
  if (!stored || !stored.data) {
    console.warn('[Mod Settings] No __ba_preimport_backup found');
    return { restored: 0, error: 'no-backup' };
  }
  const keys = Object.keys(stored.data);
  let restored = 0, skipped = 0;
  for (const k of keys) {
    if (!overwriteExisting && localStorage.getItem(k) !== null) { skipped++; continue; }
    try { localStorage.setItem(k, stored.data[k]); restored++; }
    catch (e) { console.error('[Mod Settings] Could not restore key', k, e); }
  }
  console.log(`[Mod Settings] Pre-import backup from ${new Date(stored.when).toLocaleString()} (${stored.origin}): restored ${restored}, skipped ${skipped} existing. Reload the page to pick them up.`);
  return { restored, skipped, when: stored.when, keys };
}
try { window.__baRestorePreimportBackup = restorePreimportBackup; } catch (_) {}

// Import configuration function
async function importConfiguration(modal) {
  try {
    // Create file input
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.style.display = 'none';
    
    input.onchange = async (event) => {
      const file = event.target.files[0];
      if (!file) return;
      
      try {
        const text = await file.text();
        const importData = JSON.parse(text);
        
        // Validate import data
        if (!importData.activeScripts) {
          throw new Error('Invalid configuration file format');
        }
        
        // Create user-friendly confirmation info
        const confirmInfo = generateConfigSummary(importData, true);
        
        const confirmMessage = confirmInfo.length > 0 
          ? `${t('mods.betterUI.backupImportConfirm')}\n\n📦 ${t('mods.betterUI.backupWhatWillBeImported')}\n• ${confirmInfo.join('\n• ')}`
          : `${t('mods.betterUI.backupImportConfirm')}\n\n📦 ${t('mods.betterUI.backupBasicConfigImported')}`;
        
        // Ask inside the settings modal, under the Import button.
        const confirmed = await confirmInSettingsModal(document.getElementById('import-config-btn'), {
          html: `<div style="white-space: pre-line; color: #a6adc8; margin-bottom: 10px;">${escapeHtmlForToast(confirmMessage)}</div>
            <strong>${window.BANativeIcon.html('exclamationmark', 14)} ${t('mods.betterUI.backupWarningLabel')}</strong> ${t('mods.betterUI.backupImportOverwriteWarning')}`,
          confirmLabel: t('mods.betterUI.backupImportButton')
        });
        
        if (!confirmed) return;
       
        // Show loading state
        const importBtn = document.getElementById('import-config-btn');
        if (importBtn) {
          importBtn.textContent = `⏳ ${t('mods.betterUI.backupImporting')}`;
          importBtn.disabled = true;
        }
        
        // Import the data using browser storage API
        if (window.browserAPI && window.browserAPI.storage) {
          // Import active scripts to sync storage
          if (window.browserAPI.storage.sync) {
            await new Promise(resolve => {
              window.browserAPI.storage.sync.set({ activeScripts: importData.activeScripts }, resolve);
            });
          }
          
          // Save localMods using background script via postMessage bridge
          if (importData.localMods && importData.localMods.length > 0) {
            await new Promise(resolve => {
              const messageId = 'registerLocalMods_' + Date.now() + '_' + Math.random();
              let responseHandler = null;
              let timeoutId = null;
              
              // Set up response listener
              responseHandler = (event) => {
                if (event.source !== window) return;
                if (event.data && event.data.from === 'BESTIARY_EXTENSION' && 
                    event.data.message && event.data.message.action === 'registerLocalMods') {
                  clearTimeout(timeoutId);
                  window.removeEventListener('message', responseHandler);
                  resolve();
                }
              };
              
              // Set up timeout fallback
              timeoutId = setTimeout(() => {
                window.removeEventListener('message', responseHandler);
                resolve(); // Resolve anyway to continue import
              }, 5000);
              
              window.addEventListener('message', responseHandler);
              
              // Send request via postMessage bridge
              window.postMessage({
                from: 'BESTIARY_CLIENT',
                id: messageId,
                message: {
                  action: 'registerLocalMods',
                  mods: importData.localMods
                }
              }, '*');
            });
          }
          
          if (window.browserAPI.storage.local) {
            // Batch import basic settings
            const basicSettings = {
              manualMods: importData.manualMods,
              localModsConfig: importData.localModsConfig
            };
            
            // Add optional settings if they exist
            if (importData.locale) {
              basicSettings.locale = importData.locale;
            }
            
            await new Promise(resolve => {
              window.browserAPI.storage.local.set(basicSettings, resolve);
            });
          }
          
          // Import script caches if available
          if (importData.scriptCaches && Object.keys(importData.scriptCaches).length > 0 && window.browserAPI.storage.local) {
            await new Promise(resolve => {
              window.browserAPI.storage.local.set(importData.scriptCaches, resolve);
            });
          }
          
          // Import mod localStorage data if available
          if (importData.modLocalStorage && Object.keys(importData.modLocalStorage).length > 0 && window.browserAPI.storage.local) {
            await new Promise(resolve => {
              window.browserAPI.storage.local.set(importData.modLocalStorage, resolve);
            });
          }
           
          // Import run data if available
          if (importData.runData) {
            if (window.RunTrackerAPI) {
              await window.RunTrackerAPI.importRuns(importData.runData);
            } else if (window.browserAPI.storage.local) {
              await new Promise(resolve => {
                window.browserAPI.storage.local.set({ ba_local_runs: importData.runData }, resolve);
              });
            }
          }
        }
        
        // Import game localStorage data if available.
        // MERGE semantics: keys present in the import are written over the top; keys the
        // user already has that the import does NOT mention are left untouched. (The old
        // code did localStorage.clear() first, which silently destroyed anything not in the
        // imported file — e.g. Map Editor session saves — with only a non-persisted
        // in-memory "backup" that was thrown away on success.)
        if (importData.gameLocalStorage && Object.keys(importData.gameLocalStorage).length > 0) {
          try {
            const importedKeys = Object.keys(importData.gameLocalStorage);
            const importedKeySet = new Set(importedKeys);

            // Keys the local store has that the import doesn't carry. Merge won't delete
            // these, but snapshot them anyway as a recoverable safety net so a future
            // change of these semantics (or a manual cleanup) can't cause silent data loss.
            const orphanKeys = [];
            for (let i = 0; i < localStorage.length; i++) {
              const key = localStorage.key(i);
              if (key && !importedKeySet.has(key)) orphanKeys.push(key);
            }
            if (orphanKeys.length > 0 && window.browserAPI?.storage?.local) {
              const snapshot = {};
              orphanKeys.forEach(k => { snapshot[k] = localStorage.getItem(k); });
              try {
                await new Promise(resolve => {
                  window.browserAPI.storage.local.set({
                    '__ba_preimport_backup': { when: Date.now(), origin: location.origin, data: snapshot }
                  }, resolve);
                });
                console.log(`[Mod Settings] Snapshotted ${orphanKeys.length} local-only key(s) to chrome.storage.local __ba_preimport_backup before import`);
              } catch (snapErr) {
                console.warn('[Mod Settings] Could not write pre-import backup:', snapErr);
              }
            }

            // Track originals of the keys we're about to change, so a mid-write failure
            // rolls back cleanly without touching unrelated keys.
            const changed = {};
            let failedKey = null;
            for (const key of importedKeys) {
              changed[key] = localStorage.getItem(key); // null if it didn't exist
              try {
                localStorage.setItem(key, importData.gameLocalStorage[key]);
              } catch (e) {
                console.warn('[Mod Settings] Could not set localStorage key:', key, e);
                failedKey = key;
                break;
              }
            }

            if (failedKey) {
              // Roll back only what we touched
              Object.keys(changed).forEach(k => {
                try {
                  if (changed[k] === null) localStorage.removeItem(k);
                  else localStorage.setItem(k, changed[k]);
                } catch (restoreError) {
                  console.error('[Mod Settings] Failed to roll back localStorage key:', k, restoreError);
                }
              });
              throw new Error(`Failed to set localStorage key: ${failedKey} (quota?). No changes applied.`);
            }

            console.log(`[Mod Settings] Merged ${importedKeys.length} game localStorage item(s) (kept ${orphanKeys.length} existing local-only key(s))`);
          } catch (error) {
            console.log('[Mod Settings] Could not merge game localStorage:', error);
            // The settings modal closes and the page reloads right after import, so warn with a toast.
            // Type 'error' because muted mods still show those: a partly failed import must not be silenceable.
            createToast({
              message: `<span class="text-invalid">${window.BANativeIcon.html('exclamationmark', 14)} ${escapeHtmlForToast(tReplace('mods.betterUI.backupGameDataImportWarning', { error: error.message }))}</span>`,
              type: 'error',
              duration: 10000
            });
          }
        }
        
        // Import Hunt Analyzer data if available
        if (importData.huntAnalyzerData) {
          try {
            if (typeof window.HuntAnalyzerAPI?.importAll === 'function') {
              await window.HuntAnalyzerAPI.importAll(importData.huntAnalyzerData);
            } else {
              if (importData.huntAnalyzerData.data) {
                localStorage.setItem('huntAnalyzerData', JSON.stringify(importData.huntAnalyzerData.data));
              }
              if (importData.huntAnalyzerData.state) {
                localStorage.setItem('huntAnalyzerState', JSON.stringify(importData.huntAnalyzerData.state));
              }
              if (importData.huntAnalyzerData.settings) {
                localStorage.setItem('huntAnalyzerSettings', JSON.stringify(importData.huntAnalyzerData.settings));
              }
            }
          } catch (error) {
            console.warn('[Mod Settings] Could not import Hunt Analyzer data:', error);
          }
        }
        
        // Reset button state
        if (importBtn) {
          importBtn.textContent = `📥 ${t('mods.betterUI.backupImportButton')}`;
          importBtn.disabled = false;
        }
        
        // Create user-friendly import summary
        const importSummary = generateConfigSummary(importData, true);
        
        // Show success message using toast
        try {
          createToast({
            message: `<span class="text-valid">${window.BANativeIcon.html('yes', 14)} ${t('mods.betterUI.backupImportSuccess')}</span><br><span class="text-whiteHighlight">📦 ${t('mods.betterUI.backupWhatWasRestored')}</span><br>• ${importSummary.join('<br>• ')}<br><br><span class="text-warning">🔄 ${t('mods.betterUI.backupRefreshingSoon')}</span>`,
            type: 'success',
            duration: 10000
          });
        } catch (toastError) {
          console.error('[Mod Settings] Could not show import success toast:', toastError);
        }
       
        // Close the configurator modal
        try {
          if (modal && typeof modal.close === 'function') {
            modal.close();
          } else {
            document.querySelectorAll('.modal-bg, .modal-content, .modal-overlay, [role="dialog"]').forEach(el => {
              safeRemoveElement(el);
            });
          }
        } catch (closeError) {
          console.warn('[Mod Settings] Could not close modal:', closeError);
        }
        
        // Auto-refresh after 1 second
        setTimeout(() => {
          window.location.reload();
        }, 1000);
       
      } catch (error) {
        console.error('[Mod Settings] Error importing configuration:', error);
        
        // Reset button state
        const importBtn = document.getElementById('import-config-btn');
        if (importBtn) {
          importBtn.textContent = `📥 ${t('mods.betterUI.backupImportButton')}`;
          importBtn.disabled = false;
        }
        
        // Show error message using toast
        try {
          createToast({
            message: `<span class="text-invalid">${window.BANativeIcon.html('no', 14)} ${t('mods.betterUI.backupImportFailedTitle')}</span><br><span class="text-whiteHighlight">${tReplace('mods.betterUI.backupImportFailed', { error: error.message })}</span>`,
            type: 'error',
            duration: 6000
          });
        } catch (toastError) {
          console.error('[Mod Settings] Could not show error toast:', toastError);
        }
      }
     
      // Clean up
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
    };
    
    document.body.appendChild(input);
    input.click();
  } catch (error) {
    console.error('[Mod Settings] Error setting up import:', error);
    try {
      createToast({
        message: `<span class="text-invalid">${window.BANativeIcon.html('no', 14)} ${t('mods.betterUI.backupImportSetupErrorTitle')}</span><br><span class="text-whiteHighlight">${tReplace('mods.betterUI.backupImportSetupFailed', { error: error.message })}</span>`,
        type: 'error',
        duration: 6000
      });
    } catch (toastError) {
      console.error('[Mod Settings] Could not show setup error toast:', toastError);
    }
  }
}

// Reset all settings function
async function resetAllSettings(modal) {
  try {
    // Ask inside the settings modal, under the Reset button.
    const confirmed = await confirmInSettingsModal(document.getElementById('reset-all-settings-btn'), {
      html: `<div style="color: #a6adc8; margin-bottom: 10px;">${t('mods.betterUI.resetAllIntro')}</div>
        <div style="color: #4dabf7; margin-bottom: 10px;"><strong>💾 ${t('mods.betterUI.resetAllRecommendationLabel')}</strong> ${t('mods.betterUI.resetAllRecommendation')}</div>
        <div style="color: #ffc107; margin-bottom: 10px;"><strong>${window.BANativeIcon.html('exclamationmark', 14)} ${t('mods.betterUI.resetAllNoteLabel')}</strong> ${t('mods.betterUI.resetAllNote')}</div>
        <div><strong>${window.BANativeIcon.html('exclamationmark', 14)} ${t('mods.betterUI.backupWarningLabel')}</strong> ${t('mods.betterUI.resetAllWarning')}</div>`,
      confirmLabel: t('mods.betterUI.resetAllSettings')
    });
    
    if (!confirmed) return;
    
    // Show loading state
    const resetBtn = document.getElementById('reset-all-settings-btn');
    if (resetBtn) {
      resetBtn.textContent = `⏳ ${t('mods.betterUI.resetting')}`;
      resetBtn.disabled = true;
    }
    
    // Preserve mods in popup (manualMods and localMods)
    let preservedManualMods = [];
    let preservedLocalMods = [];
    
    if (window.browserAPI && window.browserAPI.storage) {
      // Get manualMods and localMods before clearing
      if (window.browserAPI.storage.local) {
        const localData = await new Promise(resolve => {
          window.browserAPI.storage.local.get(['manualMods', 'localMods'], result => {
            resolve(result);
          });
        });
        preservedManualMods = localData.manualMods || [];
        preservedLocalMods = localData.localMods || [];
      }
      
      // Clear all extension storage
      if (window.browserAPI.storage.local) {
        await new Promise(resolve => {
          window.browserAPI.storage.local.clear(resolve);
        });
      }
      
      if (window.browserAPI.storage.sync) {
        await new Promise(resolve => {
          window.browserAPI.storage.sync.clear(resolve);
        });
      }
      
      // Restore preserved mods
      if (preservedManualMods.length > 0 || preservedLocalMods.length > 0) {
        const restoreData = {};
        if (preservedManualMods.length > 0) {
          restoreData.manualMods = preservedManualMods;
        }
        if (preservedLocalMods.length > 0) {
          restoreData.localMods = preservedLocalMods;
        }
        
        if (window.browserAPI.storage.local) {
          await new Promise(resolve => {
            window.browserAPI.storage.local.set(restoreData, resolve);
          });
        }
      }
    }
    
    // Clear localStorage (game data)
    try {
      localStorage.clear();
      console.log('[Mod Settings] Cleared localStorage');
    } catch (error) {
      console.warn('[Mod Settings] Could not clear localStorage:', error);
    }
    
    // Reset button state
    if (resetBtn) {
      resetBtn.textContent = `🔄 ${t('mods.betterUI.resetAllSettings')}`;
      resetBtn.disabled = false;
    }
    
    // Show success message
    try {
      createToast({
        message: `<span class="text-valid">${window.BANativeIcon.html('yes', 14)} ${t('mods.betterUI.resetAllSuccess')}</span><br><span class="text-whiteHighlight">${t('mods.betterUI.resetAllSuccessDetail')}</span><br><span class="text-warning">⚠️ ${tReplace('mods.betterUI.resetAllModsPreserved', { count: preservedManualMods.length + preservedLocalMods.length })}</span><br><br><span class="text-warning">🔄 ${t('mods.betterUI.backupRefreshingSoon')}</span>`,
        type: 'success',
        duration: 10000
      });
    } catch (toastError) {
      console.error('[Mod Settings] Could not show reset success toast:', toastError);
    }
    
    // Close the configurator modal
    try {
      if (modal && typeof modal.close === 'function') {
        modal.close();
      } else {
        document.querySelectorAll('.modal-bg, .modal-content, .modal-overlay, [role="dialog"]').forEach(el => {
          safeRemoveElement(el);
        });
      }
    } catch (closeError) {
      console.warn('[Mod Settings] Could not close modal:', closeError);
    }
    
    // Auto-refresh after 1 second
    setTimeout(() => {
      window.location.reload();
    }, 1000);
    
  } catch (error) {
    console.error('[Mod Settings] Error resetting settings:', error);
    
    // Reset button state
    const resetBtn = document.getElementById('reset-all-settings-btn');
    if (resetBtn) {
      resetBtn.textContent = `🔄 ${t('mods.betterUI.resetAllSettings')}`;
      resetBtn.disabled = false;
    }
    
    // Show error message
    try {
      createToast({
        message: `<span class="text-invalid">${window.BANativeIcon.html('no', 14)} ${t('mods.betterUI.resetAllFailedTitle')}</span><br><span class="text-whiteHighlight">${tReplace('mods.betterUI.resetAllFailed', { error: error.message })}</span>`,
        type: 'error',
        duration: 6000
      });
    } catch (toastError) {
      console.error('[Mod Settings] Could not show reset error toast:', toastError);
    }
  }
}

// Create settings event handler for checkboxes
function createSettingsCheckboxHandler(configKey, onEnable, onDisable) {
  return (checkbox) => {
    // Set initial state from config
    checkbox.checked = config[configKey];
    if (checkbox.dataset.modSettingsBound === 'true') return;
    checkbox.dataset.modSettingsBound = 'true';
    
    checkbox.addEventListener('change', () => {
      config[configKey] = checkbox.checked;
      saveConfig();
      
      if (config[configKey]) {
        onEnable?.();
      } else {
        onDisable?.();
      }

      // Keep border priority consistent immediately after toggles:
      // Maxed > Shiny > Sealed.
      if (configKey === 'enableMaxCreatures' || configKey === 'enableMaxShinies' || configKey === 'enableSealed') {
        reapplyCreatureCosmeticPriority();
      }
      
      console.log('[Mod Settings] Setting updated:', { [configKey]: config[configKey] });
    });
  };
}

/** Shared reader for Bestiary Automator localStorage config. */
function getAutomatorConfigFromStorage() {
  return readJSONFromStorage('bestiary-automator-config', {});
}

/** Shared writer for Bestiary Automator localStorage config. */
function writeAutomatorConfigToStorage(nextConfig) {
  return writeJSONToStorage('bestiary-automator-config', nextConfig, {
    onError: (e) => console.error('[Mod Settings] Error updating Bestiary Automator config:', e)
  });
}

/** Save one Bestiary Automator setting to its stored config and, if the Automator is loaded, to its runtime config. */
function setAutomatorConfigValue(key, value) {
  const automatorConfig = getAutomatorConfigFromStorage();
  automatorConfig[key] = value;
  if (writeAutomatorConfigToStorage(automatorConfig)) {
    console.log(`[Mod Settings] Updated Bestiary Automator localStorage ${key}:`, value);
  }
  if (typeof window.bestiaryAutomator?.updateConfig === 'function') {
    window.bestiaryAutomator.updateConfig({ [key]: value });
    console.log('[Mod Settings] Updated Bestiary Automator runtime config');
  }
}

function readHuntAnalyzerSettings() {
  return readJSONFromStorage('huntAnalyzerSettings', {}, {
    onError: (e) => console.error('[Mod Settings] Error reading Hunt Analyzer settings:', e)
  });
}

function updateHuntAnalyzerSettings(mutator) {
  try {
    const settings = readHuntAnalyzerSettings();
    mutator(settings);
    localStorage.setItem('huntAnalyzerSettings', JSON.stringify(settings));
    return settings;
  } catch (error) {
    console.error('[Mod Settings] Error updating Hunt Analyzer settings:', error);
    return null;
  }
}

function syncHuntAnalyzerRuntimeSetting(key, value) {
  if (window.HuntAnalyzerState?.settings) {
    window.HuntAnalyzerState.settings[key] = value;
  }
}

// Same order as the panel: left column top to bottom (Win/Loss and Idle sit on the right of their row), then the totals.
const HUNT_ANALYZER_VISIBILITY_SECTIONS = [
  ['huntVisStatsSection', [['sessions', 'huntVisSessions'], ['winLoss', 'huntVisWinLoss'], ['playtime', 'huntVisPlaytime'], ['goldRate', 'huntVisGoldRate'], ['runeRate', 'huntVisRuneRate'], ['equipmentRate', 'huntVisEquipmentRate'], ['creatureRate', 'huntVisCreatureRate'], ['staminaRate', 'huntVisStaminaRate'], ['expRate', 'huntVisExpRate'], ['lootLuck', 'huntVisLootLuck']]],
  ['huntVisTotalsSection', [['goldTotal', 'huntVisGoldTotal'], ['runesTotal', 'huntVisRunesTotal'], ['dustTotal', 'huntVisDustTotal'], ['shinyTotal', 'huntVisShinyTotal'], ['sealedTotal', 'huntVisSealedTotal']]]
];

const HUNT_ANALYZER_SETTINGS_STYLE_ID = 'mod-settings-hunt-analyzer-style';

// Layout for the Hunt Analyzer page: options wrap and the visibility toggles flow into as many columns as fit,
// so a narrow modal (mobile, small window) never clips a label.
function ensureHuntAnalyzerSettingsStyle() {
  ensureStyleTag(HUNT_ANALYZER_SETTINGS_STYLE_ID).textContent = `
    .ms-ha-option { display: flex; align-items: flex-start; gap: 10px; min-width: 0; cursor: pointer; }
    .ms-ha-option input { flex: 0 0 auto; margin: 3px 0 0; cursor: pointer; }
    .ms-ha-option > span { min-width: 0; overflow-wrap: anywhere; }
    .ms-ha-field { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }
    .ms-ha-field select { max-width: 100%; }
    .ms-ha-group-title { display: block; color: #aaa; font-size: 12px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; }
    .ms-ha-vis-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 4px 12px; margin-top: 4px; }
  `;
}

// One checkbox row; the label markup comes from the caller (plain or warning-coloured).
function huntAnalyzerOptionHtml(id, labelHtml) {
  return `
          <div style="margin-bottom: 12px;">
            <label class="ms-ha-option">
              <input type="checkbox" id="${id}" class="ba-check">
              ${labelHtml}
            </label>
          </div>`;
}

function huntAnalyzerPlainLabelHtml(labelKey, tooltipKey) {
  return `<span style="cursor: help; font-size: 16px; color: #fff;" title="${escapeHtmlForToast(t(tooltipKey))}">${t(labelKey)}</span>`;
}

function huntAnalyzerVisibilitySectionsHtml() {
  return HUNT_ANALYZER_VISIBILITY_SECTIONS.map(([sectionKey, rows]) => `
            <div style="margin-bottom: 10px;">
              <span class="ms-ha-group-title">${t('mods.betterUI.' + sectionKey)}</span>
              <div class="ms-ha-vis-grid">${rows.map(([visKey, labelKey]) => `
                <label class="ms-ha-option">
                  <input type="checkbox" class="ba-check ha-visibility-toggle" data-vis-key="${visKey}">
                  <span style="font-size: 13px;">${t('mods.betterUI.' + labelKey)}</span>
                </label>`).join('')}
              </div>
            </div>`).join('');
}

function setHuntAnalyzerVisibility(visKey, visible) {
  updateHuntAnalyzerSettings((s) => {
    if (!s.visibility) s.visibility = {};
    s.visibility[visKey] = visible;
  });
  const runtime = window.HuntAnalyzerState?.settings;
  if (runtime) {
    if (!runtime.visibility) runtime.visibility = {};
    runtime.visibility[visKey] = visible;
  }
  window.applyHuntAnalyzerVisibility?.();
  console.log('[Mod Settings] Updated Hunt Analyzer visibility', visKey + ':', visible);
}

function bindHuntAnalyzerCheckbox(checkbox, {
  settingsKey,
  defaultChecked = false,
  confirmChange,
  onAfterWrite
}) {
  if (!checkbox) return;
  const settings = readHuntAnalyzerSettings();
  const stored = settings[settingsKey];
  checkbox.checked = stored === undefined ? defaultChecked : !!stored;
  checkbox.addEventListener('change', async () => {
    const newValue = checkbox.checked;
    // confirmChange returns true (no question) or a promise of the user's answer; the box
    // stays at its old value until they confirm.
    const answer = confirmChange ? confirmChange(newValue, checkbox) : true;
    if (answer !== true) {
      checkbox.checked = !newValue;
      if (!(await answer)) return;
      checkbox.checked = newValue;
    }
    updateHuntAnalyzerSettings((s) => { s[settingsKey] = newValue; });
    syncHuntAnalyzerRuntimeSetting(settingsKey, newValue);
    onAfterWrite?.(newValue);
    console.log(`[Mod Settings] Updated Hunt Analyzer ${settingsKey}:`, newValue);
  });
}

function isAutomatorSeamlessAutoplayEnabled() {
  return getAutomatorConfigFromStorage().autoPlayAfterDefeat === true;
}

function isAutomatorThresholdsEnabled() {
  return getAutomatorConfigFromStorage().thresholdsEnabled !== false;
}

const WARNING_LABEL_COLOR = '#ffaa00';
const WARNING_LABEL_EMOJI = '⚠️';

/** Strip a leading warning emoji so we can re-apply it consistently. */
function stripLeadingWarningEmoji(text) {
  return String(text ?? '').replace(/^\s*⚠️\s*/u, '').trim();
}

/** Always prefix label text with ⚠️ (idempotent if already present). */
function withLeadingWarningEmoji(text) {
  const cleaned = stripLeadingWarningEmoji(text);
  return cleaned ? `${WARNING_LABEL_EMOJI} ${cleaned}` : WARNING_LABEL_EMOJI;
}

/**
 * Yellow warning option label with leading ⚠️.
 * Use for Mod Settings checkboxes/titles that carry a caution tooltip.
 */
function warningLabelSpanHtml(labelText, { title = '', extraStyle = '', extraAttrs = '' } = {}) {
  const cleaned = stripLeadingWarningEmoji(labelText);
  const icon = window.BANativeIcon.html('exclamationmark', 16, 4);
  const text = cleaned ? `${icon}${cleaned}` : icon;
  const titleAttr = title ? ` title="${title}"` : '';
  const attrs = extraAttrs ? ` ${extraAttrs}` : '';
  const style = `cursor: help; font-size: 16px; color: ${WARNING_LABEL_COLOR};${extraStyle ? ` ${extraStyle}` : ''}`;
  return `<span style="${style}"${titleAttr}${attrs}>${text}</span>`;
}

/**
 * Grey-out / disable visual for exclusive settings checkboxes
 * (Hide Stop, Persistent Powersaver, stamina API, etc.).
 */
function applyExclusiveCheckboxLock(checkbox, {
  locked,
  lockedChecked,
  unlockedChecked,
  lockMessage,
  unlockedTitle = '',
}) {
  if (!checkbox) return;
  const label = checkbox.closest('label');
  const span = label?.querySelector('span');

  if (locked) {
    checkbox.disabled = true;
    checkbox.checked = !!lockedChecked;
    checkbox.title = lockMessage || '';
    if (label) {
      label.style.cursor = 'not-allowed';
      label.style.opacity = '0.5';
    }
    if (span) {
      span.style.cursor = 'help';
      span.title = lockMessage || '';
    }
    return;
  }

  checkbox.disabled = false;
  checkbox.checked = !!unlockedChecked;
  checkbox.title = '';
  if (label) {
    label.style.cursor = 'pointer';
    label.style.opacity = '1';
  }
  if (span) {
    if (unlockedTitle) {
      span.style.cursor = 'help';
      span.title = unlockedTitle;
    } else {
      span.style.cursor = '';
      span.removeAttribute('title');
    }
  }
}

/** HTML attrs for exclusive checkbox labels rendered into settings templates. */
function getExclusiveCheckboxHtmlState({ locked, checked, lockMessage, unlockedTitle = '' }) {
  const labelStyle = locked ? 'cursor: not-allowed; opacity: 0.5;' : 'cursor: pointer;';
  const inputExtra = locked
    ? `disabled title="${lockMessage}"`
    : '';
  const spanTitle = locked ? lockMessage : unlockedTitle;
  return { labelStyle, inputExtra, spanTitle, checked: !!checked };
}

/** Poll while the settings modal containing `content` is open. */
function watchSettingsModalWhileOpen(content, onTick, intervalMs = 1000) {
  if (!content || typeof onTick !== 'function') return null;

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    clearInterval(timer);
    const idx = modSettingsModalWatchCleanups.indexOf(cleanup);
    if (idx >= 0) modSettingsModalWatchCleanups.splice(idx, 1);
  };

  // The tick also detects a closed modal, so no body-wide MutationObserver is needed.
  const timer = setInterval(() => {
    if (!document.contains(content)) {
      cleanup();
      return;
    }
    if (document.hidden) return;
    onTick();
  }, intervalMs);

  modSettingsModalWatchCleanups.push(cleanup);
  return timer;
}

/**
 * Bind a settings checkbox that can be locked by an exclusivity rule.
 * @param {object} opts
 * @param {HTMLInputElement} opts.checkbox
 * @param {HTMLElement} [opts.content] - modal content root (enables poll while open)
 * @param {() => boolean} opts.isLocked
 * @param {() => boolean} opts.getLockedChecked
 * @param {() => boolean} opts.getUnlockedChecked
 * @param {() => string} opts.getLockMessage
 * @param {() => string} [opts.getUnlockedTitle]
 * @param {(checked: boolean) => void} opts.onUnlockedChange
 * @param {() => void} [opts.onBeforeRefresh] - e.g. enforce forced config
 */
function bindExclusiveSettingsCheckbox({
  checkbox,
  content,
  isLocked,
  getLockedChecked,
  getUnlockedChecked,
  getLockMessage,
  getUnlockedTitle,
  onUnlockedChange,
  onBeforeRefresh,
}) {
  if (!checkbox) return;

  // Writes the DOM only when the lock state, text or checked value differ from the last apply.
  let lastKey = null;
  const refresh = () => {
    onBeforeRefresh?.();
    const locked = !!isLocked();
    const expectedChecked = locked ? !!getLockedChecked() : !!getUnlockedChecked();
    const lockMessage = getLockMessage() || '';
    const unlockedTitle = getUnlockedTitle?.() || '';
    const key = `${locked}|${expectedChecked}|${lockMessage}|${unlockedTitle}`;
    if (key === lastKey && checkbox.disabled === locked && checkbox.checked === expectedChecked) return;
    lastKey = key;
    applyExclusiveCheckboxLock(checkbox, {
      locked,
      lockedChecked: !!getLockedChecked(),
      unlockedChecked: !!getUnlockedChecked(),
      lockMessage,
      unlockedTitle,
    });
  };

  refresh();

  if (checkbox.dataset.modSettingsExclusiveBound !== 'true') {
    checkbox.dataset.modSettingsExclusiveBound = 'true';
    checkbox.addEventListener('change', () => {
      if (isLocked()) {
        refresh();
        return;
      }
      onUnlockedChange(!!checkbox.checked);
      refresh();
    });
  }

  if (content) {
    watchSettingsModalWhileOpen(content, refresh);
  }
}

// Create settings event handler for dropdowns
function createSettingsDropdownHandler(configKey, onChangeCallback) {
  return (dropdown) => {
    // Set initial state from config; an unknown stored value falls back to the first option
    dropdown.value = config[configKey];
    if (dropdown.selectedIndex < 0 && dropdown.options.length) dropdown.selectedIndex = 0;
    if (dropdown.dataset.modSettingsBound === 'true') return;
    dropdown.dataset.modSettingsBound = 'true';

    dropdown.addEventListener('change', () => {
      config[configKey] = dropdown.value;
      saveConfig();
      onChangeCallback?.();
      console.log('[Mod Settings] Setting updated:', { [configKey]: config[configKey] });
    });
  };
}

// Show settings modal
function showSettingsModal() {
  try {
    // Open only if the modal is really in the page. A stale instance (modal removed by something
    // else, e.g. another mod's modal or Escape) must not swallow the click as a "close".
    if (document.querySelector('.mod-settings-modal-root')) {
      if (modSettingsModalInstance && typeof modSettingsModalInstance.close === 'function') {
        modSettingsModalInstance.close();
      } else {
        teardownSettingsModal();
      }
      return;
    }

    teardownSettingsModal();

    const modalDimensions = getModSettingsModalDimensions();
    const columnWidths = getModSettingsColumnWidths(modalDimensions.width);

    // Create main content container with tabs
    const content = document.createElement('div');
    content.className = 'mod-settings-modal-root';
    
    // Apply sizing and layout styles to content (matching Autoscroller pattern)
    Object.assign(content.style, {
      width: '100%',
      height: '100%',
      minWidth: '0',
      maxWidth: '100%',
      minHeight: '0',
      maxHeight: 'none',
      boxSizing: 'border-box',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column',
      flex: '1 1 auto',
      border: '6px solid transparent',
      borderImage: 'url("' + window.BAAssets.url('3-frame') + '") 6 fill',
      backgroundImage: 'url("' + window.BAAssets.url('background-dark') + '")',
      padding: '8px'
    });
    
    // Create main content container with 2-column layout
    const mainContent = document.createElement('div');
    mainContent.className = 'mod-settings-main-panel';
    Object.assign(mainContent.style, {
      display: 'flex',
      flexDirection: 'row',
      gap: '8px',
      height: 'auto',
      flex: '1 1 0',
      minHeight: '0',
      maxHeight: 'none',
      overflow: 'hidden'
    });
    
    // Left column - Options
    const leftColumn = document.createElement('div');
    leftColumn.id = 'mod-settings-left-menu';
    leftColumn.dataset.selectedCategory = 'creatures';
    // Native Codex sidebar look: inset dark panel, buttons inside a padded grid
    leftColumn.className = 'frame-pressed-1 surface-dark';
    Object.assign(leftColumn.style, {
      width: `${columnWidths.leftWidth}px`,
      minWidth: `${columnWidths.leftWidth}px`,
      maxWidth: `${columnWidths.leftWidth}px`,
      height: '100%',
      flex: `0 0 ${columnWidths.leftWidth}px`,
      display: 'block',
      padding: '0px',
      margin: '0px',
      overflowY: 'auto',
      overflowX: 'hidden',
      scrollbarWidth: 'none',
      minHeight: '0px',
      boxSizing: 'border-box'
    });
    const leftNav = document.createElement('nav');
    leftNav.className = 'grid gap-1 p-1';
    leftColumn.appendChild(leftNav);
    
    // Right column - Checkboxes
    const rightColumn = document.createElement('div');
    Object.assign(rightColumn.style, {
      width: `${columnWidths.rightWidth}px`,
      minWidth: '0',
      maxWidth: `${columnWidths.rightWidth}px`,
      flex: '1 1 0',
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      overflowY: 'auto',
      overflowX: 'hidden',
      padding: '2px 12px 2px 6px', // left room so the search highlight box fits before the column edge
      boxSizing: 'border-box'
    });
    
    // Helper function to apply menu item styling
    // Frame and text colour come from native classes keyed on data-active
    function applyMenuItemStyle(element, selected) {
      element.dataset.active = selected ? 'true' : 'false';
      element.setAttribute('aria-current', selected ? 'true' : 'false');
    }

    function applyAdvancedActionButtonStyle(button, options = {}) {
      if (!button) return;
      const { fullWidth = false, variant = 'gray' } = options;
      const variantClassMap = {
        gray: ['frame-1', 'surface-regular', 'text-whiteRegular'],
        blue: ['frame-1-blue', 'surface-blue', 'text-whiteHighlight'],
        green: ['frame-1-green', 'surface-green', 'text-whiteHighlight'],
        red: ['frame-1-red', 'surface-red', 'text-whiteHighlight']
      };

      button.classList.add(
        'focus-style-visible',
        'pixel-font-16',
        'flex',
        'items-center',
        'justify-center',
        'tracking-wide'
      );
      (variantClassMap[variant] || variantClassMap.gray).forEach((className) => button.classList.add(className));

      Object.assign(button.style, {
        pointerEvents: 'auto',
        borderRadius: '2px',
        border: 'none',
        borderImage: '',
        background: '',
        color: '',
        fontSize: '13px',
        lineHeight: '1.2',
        padding: '2px 6px 3px 6px',
        minHeight: '24px',
        filter: 'none',
        transition: 'filter 0.15s ease, opacity 0.15s ease',
        fontFamily: '"Yalla", "Trebuchet MS", Arial, sans-serif',
        fontWeight: 'normal',
        textAlign: 'center'
      });

      if (fullWidth) {
        button.style.width = '100%';
      }

      if (button.dataset.advancedFramedStyleBound === 'true') return;
      button.dataset.advancedFramedStyleBound = 'true';

      button.addEventListener('mouseenter', () => {
        if (button.disabled) return;
        button.style.filter = 'brightness(1.15)';
      });
      button.addEventListener('mouseleave', () => {
        button.style.filter = 'none';
      });
      button.addEventListener('mousedown', () => {
        if (button.disabled) return;
        button.style.filter = 'brightness(0.95)';
      });
      button.addEventListener('mouseup', () => {
        if (button.disabled) return;
        button.style.filter = 'brightness(1.15)';
      });
    }
    
    // Create menu items for left column
    let menuItems = [
      { id: 'creatures', label: t('mods.betterUI.menuCreatures'), selected: true },
      { id: 'depot-manager', label: t('mods.depot.title'), selected: false, requiresMod: true },
      { id: 'ui', label: t('mods.betterUI.menuUI'), selected: false },
      { id: 'gameplay', label: t('mods.betterUI.menuGameplay'), selected: false },
      { id: 'hotkeys', label: t('mods.betterUI.menuHotkeys'), selected: false },
      { id: 'hunt-analyzer', label: t('mods.betterUI.menuHuntAnalyzer'), selected: false, requiresMod: true },
      { id: 'vip-list', label: t('mods.betterUI.menuVipList'), selected: false, requiresMod: true },
      { id: 'ot-mods', label: t('mods.betterUI.menuOtMods'), selected: false, requiresMod: true },
      { id: 'mod-coordination', label: t('mods.betterUI.menuModCoordination'), selected: false },
      { id: 'toasts', label: t('mods.betterUI.menuToasts'), selected: false },
      ...(window.SuperModLink?.isAvailable() ? [{ id: 'remote', label: t('mods.betterUI.menuRemote'), selected: false }] : []),
      { id: 'advanced', label: t('common.advanced'), selected: false },
      { id: 'backup', label: t('mods.betterUI.menuBackup'), selected: false }
    ];

    // Global settings search. Declared before selectModSettingsCategory: the menu-visibility
    // update can call it while the modal is still being built (temporal dead zone otherwise).
    const searchBar = document.createElement('div');
    searchBar.className = 'flex gap-1.5';
    Object.assign(searchBar.style, { flex: '0 0 auto', marginBottom: '8px' });
    const searchWrap = document.createElement('div');
    searchWrap.className = 'frame-pressed-1 flex h-[21px] rounded-sm focus-within:ring-2 focus-within:ring-messageOut w-full';
    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.autocomplete = 'off';
    // Chrome ignores autocomplete="off" on a bare text input and fills the saved email into it
    searchInput.name = 'ba-mod-settings-filter';
    searchInput.setAttribute('data-lpignore', 'true');
    searchInput.setAttribute('data-1p-ignore', 'true');
    searchInput.setAttribute('data-form-type', 'other');
    searchInput.readOnly = true;
    searchInput.addEventListener('focus', () => { searchInput.readOnly = false; }, { once: true });
    searchInput.className = 'focus-style-visible pixel-font-16 bg-grayRegular p-1 py-0.5 text-whiteRegular selection:bg-whiteDarker selection:text-whiteExp placeholder:text-whiteDark/60 w-full !ring-transparent';
    searchInput.placeholder = t('mods.betterUI.settingsSearchPlaceholder');
    searchInput.style.paddingLeft = '9px'; // the pressed frame border covers the first glyph otherwise
    const searchClear = document.createElement('button');
    searchClear.type = 'button';
    searchClear.disabled = true;
    searchClear.title = t('mods.betterUI.settingsSearchClear');
    searchClear.dataset.cuelumePress = 'true';
    searchClear.className = 'focus-style-visible flex items-center justify-center tracking-wide text-whiteRegular disabled:cursor-not-allowed disabled:text-whiteDark/60 disabled:grayscale-50 frame-1 active:frame-pressed-1 surface-regular gap-1 px-2 py-0.5 pb-[3px] pixel-font-14 [&_svg]:size-[11px] [&_svg]:mb-[1px] [&_svg]:mt-[2px]';
    searchClear.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="stroke-1" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>';
    searchWrap.appendChild(searchInput);
    searchWrap.appendChild(searchClear);
    searchBar.appendChild(searchWrap);
    // too short a window: the bar would squeeze the settings, so leave it out
    if (modalDimensions.height < 380) searchBar.style.display = 'none';
    let searchActive = false;

    const resetSettingsSearchState = () => {
      searchActive = false;
      searchInput.value = '';
      searchClear.disabled = true;
    };

    const selectModSettingsCategory = (categoryId) => {
      resetSettingsSearchState();
      leftColumn.dataset.selectedCategory = categoryId;
      menuItems.forEach((mi) => {
        const miElement = leftColumn.querySelector(`[data-mod-settings-category="${mi.id}"]`);
        if (miElement) {
          applyMenuItemStyle(miElement, mi.id === categoryId);
        }
      });
      updateRightColumn(categoryId);
    };

    modSettingsSelectCategoryHandler = selectModSettingsCategory;
    
    menuItems.forEach(item => {
      const menuItem = document.createElement('button');
      menuItem.type = 'button';
      menuItem.className = 'focus-style-visible frame-1 surface-regular flex items-center gap-1.5 px-1.5 py-[3px] text-left active:frame-pressed-1 data-[active=\'true\']:frame-pressed-1 data-[active=\'true\']:text-whiteBrightest';
      menuItem.dataset.cuelumePress = 'true';
      menuItem.dataset.modSettingsCategory = item.id;
      if (item.requiresMod) {
        menuItem.dataset.requiresMod = 'true';
      }
      menuItem.style.cursor = 'pointer';
      // extra left room so the first glyph is not clipped by the frame border
      menuItem.style.paddingLeft = '8px';
      menuItem.style.minWidth = '0';

      const span = document.createElement('span');
      span.className = 'ba-clip'; // ellipsis that keeps the first letter (see BAClip in content/ba-shared.js)
      span.textContent = item.label;
      menuItem.appendChild(span);

      applyMenuItemStyle(menuItem, item.selected);
      
      menuItem.addEventListener('click', () => {
        if (item.requiresMod) {
          const modAvailabilityByCategory = {
            'depot-manager': isDepotManagerModEnabled(),
            'hunt-analyzer': isHuntAnalyzerModEnabled(),
            'vip-list': isVipListModEnabled(),
            'ot-mods': isAnyOtModEnabled()
          };
          if (!modAvailabilityByCategory[item.id]) return;
        }
        selectModSettingsCategory(item.id);
      });
      
      leftNav.appendChild(menuItem);
    });

    updateModSettingsMenuVisibility();
    
    // Function to update right column content based on selected category
    function updateRightColumn(categoryId) {
      clearModSettingsModalWatchers();
      clearModSettingsModalCoordinationSubs();
      rightColumn.innerHTML = '';
      const settingsSelectAttrs = 'class="ba-select pixel-font-14" style="width: fit-content; pointer-events: auto;"';
      // Shared look for every settings tab: section title, divider, hint text, option row.
      const settingsSectionTitleStyle =
        'margin: 0 0 12px 0; color: #e8e8e8; font-size: 16px; font-weight: 600; text-align: left; padding-left: 8px;';
      const settingsSectionWrapperStyle =
        'margin-top: 18px; padding-top: 18px; border-top: 1px solid rgba(255,255,255,0.12); margin-bottom: 15px; contain: layout paint;';
      const settingsOptionStyle = 'margin-bottom: 15px;';
      const settingsHintStyle = 'color: #9aa5b5; font-size: 12px; line-height: 1.4;';
      const settingsCheckboxRowHtml = (id, labelHtml) => `
            <div style="${settingsOptionStyle}">
              <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                <input type="checkbox" class="ba-check" id="${id}">
                ${labelHtml}
              </label>
            </div>`;;
      
      if (categoryId === 'ui') {
        const uiContent = document.createElement('div');
        const uiSectionWrapperStyle = settingsSectionWrapperStyle;
        const uiSectionTitleStyle = settingsSectionTitleStyle;
        const uiOptionStyle = settingsOptionStyle;
        const uiCheckboxRowHtml = (id, labelKey) => settingsCheckboxRowHtml(id, `<span>${t(labelKey)}</span>`);
        const hideStopLocked = isAutomatorSeamlessAutoplayEnabled();
        const hideStopUi = getExclusiveCheckboxHtmlState({
          locked: hideStopLocked,
          checked: hideStopLocked || !!config.hideStopAfterDefeat,
          lockMessage: t('mods.betterUI.hideStopAfterDefeatSeamlessLock'),
        });
        uiContent.innerHTML = `
          <div style="margin-bottom: 15px;">
            <h4 style="${uiSectionTitleStyle}">${t('mods.betterUI.interfaceSectionModBar')}</h4>
            <div style="${uiOptionStyle} display: flex; align-items: center; gap: 10px;">
              <span style="color: #ccc;">${t('mods.betterUI.modButtonDisplay')}</span>
              <select id="mod-button-display-selector" ${settingsSelectAttrs}>
                <option value="text">${t('mods.betterUI.modButtonDisplayText')}</option>
                <option value="icon">${t('mods.betterUI.modButtonDisplayIcon')}</option>
              </select>
            </div>
            <div style="${uiOptionStyle} display: flex; align-items: center; gap: 10px;">
              <span style="color: #ccc;">${t('mods.betterUI.inventoryBorderStyle')}</span>
              <select id="inventory-border-style-selector" ${settingsSelectAttrs}>
                <option value="Original">${t('common.themeOriginal')}</option>
                <option value="Demonic">${t('common.themeDemonic')}</option>
                <option value="Frosty">${t('common.themeFrosty')}</option>
                <option value="Venomous">${t('common.themeVenomous')}</option>
                <option value="Divine">${t('common.themeDivine')}</option>
                <option value="Undead">${t('common.themeUndead')}</option>
                <option value="Prismatic">${t('common.themePrismatic')}</option>
              </select>
            </div>
            <div style="${uiOptionStyle} display: flex; align-items: center; gap: 10px;">
              <span style="color: #ccc;">${t('mods.betterUI.inventoryItemsPerColumn')}</span>
              <select id="inventory-items-per-column-selector" ${settingsSelectAttrs}>
                <option value="4">4</option>
                <option value="2">2</option>
                <option value="1">1</option>
              </select>
            </div>
            ${uiCheckboxRowHtml('persistent-inventory-toggle', 'mods.betterUI.persistentInventory')}
          </div>
          <div style="${uiSectionWrapperStyle}">
            <h4 style="${uiSectionTitleStyle}">${t('mods.betterUI.interfaceSectionNavigation')}</h4>
            ${uiCheckboxRowHtml('compact-nav-bar-toggle', 'mods.betterUI.compactNavBar')}
            ${uiCheckboxRowHtml('last-visited-map-toggle', 'mods.betterUI.showReturnToMapButton')}
            ${uiCheckboxRowHtml('stamina-timer-toggle', 'mods.betterUI.showStaminaTimer')}
            ${uiCheckboxRowHtml('playercount-toggle', 'mods.betterUI.showPlayersOnline')}
          </div>
          <div style="${uiSectionWrapperStyle}">
            <h4 style="${uiSectionTitleStyle}">${t('mods.betterUI.interfaceSectionSetup')}</h4>
            ${uiCheckboxRowHtml('setup-labels-toggle', 'mods.betterUI.showSetupLabels')}
            ${uiCheckboxRowHtml('setup-shortcuts-hover-toggle', 'mods.betterUI.enableSetupShortcutsAndHover')}
          </div>
          <div style="${uiSectionWrapperStyle}">
            <h4 style="${uiSectionTitleStyle}">${t('mods.betterUI.interfaceSectionAutoplaySession')}</h4>
            <div style="${uiOptionStyle}">
              <label style="display: flex; align-items: center; gap: 10px; ${hideStopUi.labelStyle}">
                <input type="checkbox" class="ba-check" id="hide-stop-after-defeat-toggle" ${hideStopUi.checked ? 'checked' : ''} ${hideStopUi.inputExtra}>
                <span style="${hideStopUi.spanStyle}" ${hideStopUi.spanTitleAttr}>${t('mods.betterUI.hideStopAfterDefeat')}</span>
              </label>
            </div>
            <div style="${uiOptionStyle}">
              <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                <input type="checkbox" class="ba-check" id="hide-power-saving-mode-toggle">
                ${warningLabelSpanHtml(t('mods.betterUI.hidePowerSavingMode'), { title: t('mods.betterUI.hidePowerSavingModeWarning') })}
              </label>
            </div>
          </div>
          <div style="${uiSectionWrapperStyle}">
            <h4 style="${uiSectionTitleStyle}">${t('mods.betterUI.interfaceSectionPageLayout')}</h4>
            ${uiCheckboxRowHtml('remove-footer-toggle', 'mods.betterUI.hideWebsiteFooter')}
          </div>
          <div style="${uiSectionWrapperStyle}">
            <h4 style="${uiSectionTitleStyle}">${t('mods.betterUI.customBackgroundTitle')}</h4>
            <div style="${uiOptionStyle}">
              <span style="color: #ccc; font-size: 13px; display: block; margin-bottom: 6px;">${t('mods.betterUI.customBackgroundPresetsLabel')}</span>
              <div id="custom-background-preset-list" style="display: flex; flex-wrap: wrap; gap: 8px;">
                <div class="custom-background-preset-swatch" data-preset-key="none" title="${t('mods.betterUI.customBackgroundPresetNone')}" style="width: 48px; height: 48px; border-radius: 4px; cursor: pointer; box-sizing: border-box; border: 2px solid transparent; background: #222; display: flex; align-items: center; justify-content: center; color: #888; font-size: 9px; text-align: center; line-height: 1.1; pointer-events: auto;">${t('mods.betterUI.customBackgroundPresetNone')}</div>
                ${getCustomBackgroundThemePresets().map((preset) => `
                <div class="custom-background-preset-swatch" data-preset-key="${preset.key}" data-preset-url="${preset.url.replace(/"/g, '&quot;')}" title="${translateThemeName(preset.name).replace(/"/g, '&quot;')}" style="width: 48px; height: 48px; border-radius: 4px; cursor: pointer; box-sizing: border-box; border: 2px solid transparent; background-image: url('${preset.url}'); background-repeat: repeat; pointer-events: auto;"></div>
                `).join('')}
              </div>
            </div>
            <div style="${uiOptionStyle}">
              <label style="display: flex; flex-direction: column; gap: 5px;">
                <span style="color: #ccc; font-size: 13px;">${t('mods.betterUI.customBackgroundUploadLabel')}</span>
                <input type="file" id="custom-background-file-input" accept="image/*" style="pointer-events: auto; color: #ccc; max-width: 260px;" onclick="event.stopPropagation();">
              </label>
            </div>
            <div style="${uiOptionStyle} display: flex; align-items: center; gap: 10px;">
              <span style="color: #ccc;">${t('mods.betterUI.customBackgroundFitLabel')}</span>
              <select id="custom-background-fit-selector" ${settingsSelectAttrs}>
                <option value="repeat">${t('mods.betterUI.customBackgroundFitRepeat')}</option>
                <option value="cover">${t('mods.betterUI.customBackgroundFitCover')}</option>
                <option value="contain">${t('mods.betterUI.customBackgroundFitContain')}</option>
                <option value="stretch">${t('mods.betterUI.customBackgroundFitStretch')}</option>
              </select>
            </div>
            <div id="custom-background-status" style="font-size: 12px; color: #9aa5b5;" hidden></div>
            <div style="${uiOptionStyle}">
              <button type="button" id="custom-background-reset-btn" class="focus-style-visible hotkey-reset-btn pixel-font-14 frame-1 active:frame-pressed-1 surface-regular px-2 py-0.5 pb-[3px] text-whiteRegular" style="pointer-events: auto;" onclick="event.stopPropagation();">
                ${t('mods.betterUI.customBackgroundResetButton')}
              </button>
            </div>
          </div>
          <div style="${uiSectionWrapperStyle}">
            <h4 style="${uiSectionTitleStyle}">${t('mods.betterUI.interfaceSectionExtras')}</h4>
            <div style="${uiOptionStyle}">
              <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;" title="${t('mods.betterUI.outfiterDescription')}">
                <input type="checkbox" class="ba-check" id="outfiter-toggle">
                <span>${t('mods.betterUI.outfiterLabel')}</span>
                <span id="outfiter-refresh-warning" hidden title="${t('mods.betterUI.outfiterNeedsRefresh')}" style="cursor: help;">${window.BANativeIcon.html('exclamationmark', 14)}</span>
              </label>
            </div>
            ${uiCheckboxRowHtml('welcome-page-toggle', 'mods.betterUI.welcomePageLabel')}
          </div>
        `;
        rightColumn.appendChild(uiContent);
      } else if (categoryId === 'creatures') {
        const creaturesContent = document.createElement('div');
        const colorOptionsHtml = [
          ['prismatic', 'themePrismatic'], ['demon', 'themeDemonic'], ['ice', 'themeFrosty'],
          ['poison', 'themeVenomous'], ['gold', 'themeDivine'], ['undead', 'themeUndead']
        ].map(([value, key]) => `<option value="${value}">${t(`common.${key}`)}</option>`).join('');
        // Color rows sit indented under the toggle they belong to.
        const colorRowHtml = (selectId) => `
          <div style="margin: 0 0 15px 28px; display: flex; align-items: center; gap: 10px;">
            <span style="color: #ccc;">${t('common.color')}</span>
            <select id="${selectId}" ${settingsSelectAttrs}>${colorOptionsHtml}</select>
          </div>`;
        creaturesContent.innerHTML = `
          ${settingsCheckboxRowHtml('rainbow-tiers-toggle', `<span>${t('mods.betterUI.enableMaxCreatures')}</span>`)}
          ${colorRowHtml('color-picker')}
          ${settingsCheckboxRowHtml('sealed-toggle', `<span>${t('mods.betterUI.enableSealed')}</span>`)}
          ${colorRowHtml('sealed-color-picker')}
          ${settingsCheckboxRowHtml('shinies-toggle', `<span>${t('mods.betterUI.enableShinies')}</span>`)}
          ${colorRowHtml('shiny-color-picker')}
          ${settingsCheckboxRowHtml('shiny-enemies-toggle', `${warningLabelSpanHtml(t('mods.betterUI.shinyEnemies'), { title: t('mods.betterUI.shinyEnemiesWarning') })}`)}
          ${settingsCheckboxRowHtml('old-outfits-toggle', `${warningLabelSpanHtml(t('mods.betterUI.useOldOutfits'), { title: t('mods.betterUI.useOldOutfitsWarning') })}`)}
          ${settingsCheckboxRowHtml('auto-hide-non-shiny-awakened-monsters-toggle', `${warningLabelSpanHtml(t('mods.betterUI.autoHideNonShinyNonAwakenedMonsters'), { title: t('mods.betterUI.autoHideNonShinyNonAwakenedMonstersWarning') })}`)}
          ${settingsCheckboxRowHtml('advanced-stats-hover-toggle', `<span>${t('mods.betterUI.showAdvancedStatsOnHover')}</span>`)}
          ${settingsCheckboxRowHtml('ability-hover-toggle', `<span>${t('mods.betterUI.showAbilityOnHover')}</span>`)}
        `;
        rightColumn.appendChild(creaturesContent);
      } else if (categoryId === 'depot-manager') {
        const depotContent = document.createElement('div');
        depotContent.innerHTML = `
          ${settingsCheckboxRowHtml('depot-enable-favorites-toggle', `<span>${t('mods.betterUI.enableFavorites')}</span>`)}
          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
            <span style="color: #ccc;">${t('mods.depot.defaultFavoriteSymbol')}</span>
            <select id="depot-favorite-symbol-select" ${settingsSelectAttrs}>
              <option value="hp">HP</option>
              <option value="attackdamage">AD</option>
              <option value="abilitypower">AP</option>
              <option value="attackspeed">APS</option>
              <option value="armor">ARM</option>
              <option value="magicresist">MR</option>
              <option value="speed">SPD</option>
              <option value="star">${t('mods.betterUI.favoriteSymbolStar')}</option>
              <option value="shinystar">${t('mods.betterUI.favoriteSymbolShiny')}</option>
              <option value="raid">${t('mods.betterUI.favoriteSymbolRaid')}</option>
              <option value="enemy">${t('mods.betterUI.favoriteSymbolEnemy')}</option>
              <option value="trophy">${t('mods.betterUI.favoriteSymbolTrophy')}</option>
              <option value="stamina">${t('mods.betterUI.favoriteSymbolStamina')}</option>
              <option value="gold">${t('mods.betterUI.favoriteSymbolGold')}</option>
              <option value="dust">${t('mods.betterUI.favoriteSymbolDust')}</option>
              <option value="check">${t('mods.betterUI.favoriteSymbolCheck')}</option>
              <option value="cross">${t('mods.betterUI.favoriteSymbolCross')}</option>
            </select>
          </div>
          <div style="margin-top: 14px;">
            <button id="depot-reset-manager-btn" class="btn btn-secondary">
              ${t('mods.betterUI.resetDepotManager')}
            </button>
          </div>
        `;
        rightColumn.appendChild(depotContent);
      } else if (categoryId === 'hotkeys') {
        const hotkeyRowStyle =
          'display: flex; align-items: center; gap: 10px; flex-wrap: nowrap; width: 100%; min-width: 0; box-sizing: border-box;';
        const hotkeyLabelStyle =
          'color: #ccc; flex: 1 1 auto; min-width: 0; max-width: 200px; ' + window.BAClip.css;
        // Setup rows come from SETUP_HOTKEY_UI_ROWS (auto-setup first, then slots 1-8), the same table the binder uses.
        const setupHotkeyRowHtml = (row, marginTop) => hotkeyConfigRowHtml({
          captureId: row.captureId,
          resetId: row.resetId,
          labelHtml: getHotkeyRowLabelText(row.configKey),
          initialDisplay: formatHotkeyForDisplay(config[row.configKey], row.displayFallback),
          rowClass: 'hotkey-setup-row',
          rowStyle: hotkeyRowStyle,
          labelStyle: hotkeyLabelStyle,
          marginTop
        });
        const autoSetupHotkeyRowHtml = setupHotkeyRowHtml(SETUP_HOTKEY_UI_ROWS[0], false);
        const setupHotkeyRowsHtml = SETUP_HOTKEY_UI_ROWS.slice(1)
          .map((row, index) => setupHotkeyRowHtml(row, index > 0))
          .join('');
        const generalHotkeyRowsHtml = NAV_HOTKEY_ENTRIES.map((entry, index) =>
          hotkeyConfigRowHtml({
            captureId: entry.captureId,
            resetId: entry.resetId,
            labelHtml: t(entry.labelKey),
            initialDisplay: entry.initialDisplay,
            rowStyle: hotkeyRowStyle,
            labelStyle: hotkeyLabelStyle,
            marginTop: index > 0
          })
        ).join('');
        const battleHotkeyRowsHtml = HOTKEY_BATTLE_UI_ROWS.map((row) =>
          hotkeyConfigRowHtml({
            captureId: row.captureId,
            resetId: row.resetId,
            labelHtml: row.labelKey ? t(row.labelKey) : row.labelText,
            initialDisplay: row.initialDisplay,
            rowStyle: hotkeyRowStyle,
            labelStyle: hotkeyLabelStyle,
            marginTop: row.marginTop !== false
          })
        ).join('');
        const modsGatedHotkeyRowsHtml = HOTKEY_MODS_GATED_UI_ROWS.map((row) =>
          hotkeyConfigRowHtml({
            captureId: row.captureId,
            resetId: row.resetId,
            labelHtml: getModsGatedHotkeyLabelHtml(row),
            initialDisplay: row.initialDisplay,
            rowStyle: hotkeyRowStyle,
            labelStyle: hotkeyLabelStyle,
            marginTop: row.marginTop,
            rowId: row.rowId,
            labelId: row.labelId
          })
        ).join('');
        const hotkeysContent = document.createElement('div');
        hotkeysContent.innerHTML = `
          ${settingsCheckboxRowHtml('enable-hotkeys-toggle', `<span>${t('mods.betterUI.enableHotkeys')}</span>`)}
          <div id="hotkeys-bindings-container">
          <div id="hotkeys-general-section-wrapper" style="${settingsSectionWrapperStyle}">
            <h4 style="${settingsSectionTitleStyle}">${t('mods.betterUI.hotkeysSectionGeneral')}</h4>
            ${generalHotkeyRowsHtml}
          </div>
          <div id="hotkeys-battle-section-wrapper" style="${settingsSectionWrapperStyle}">
            <div>
            <h4 style="${settingsSectionTitleStyle}">${t('mods.betterUI.sectionBattle')}</h4>
            </div>
            ${battleHotkeyRowsHtml}
          </div>
          <div id="hotkeys-mods-section-wrapper" style="${settingsSectionWrapperStyle}">
            <h4 style="${settingsSectionTitleStyle}">${t('mods.betterUI.hotkeysSectionMods')}</h4>
            <div id="hotkeys-mods-section">
              ${modsGatedHotkeyRowsHtml}
            </div>
          </div>
          <div id="hotkeys-setups-section-wrapper" style="${settingsSectionWrapperStyle}">
            <h4 style="${settingsSectionTitleStyle}">${t('mods.betterUI.hotkeysSectionSetups')}</h4>
            ${autoSetupHotkeyRowHtml}
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin: 12px 0;">
              <span style="color: #ccc;">${t('mods.betterUI.hotkeySetupSource')}</span>
              <select id="hotkey-setup-source-select" ${settingsSelectAttrs}>
                <option value="betterSetups">${t('mods.betterUI.hotkeySetupSourceBetterSetups')}</option>
                <option value="setupManager">${t('mods.betterUI.hotkeySetupSourceSetupManager')}</option>
              </select>
            </div>
            <div id="hotkeys-setups-section">${setupHotkeyRowsHtml}</div>
          </div>
          </div>
        `;
        rightColumn.appendChild(hotkeysContent);
      } else if (categoryId === 'gameplay') {
        // Read Bestiary Automator config values BEFORE creating HTML to ensure correct initial state
        const parsedAutomatorConfig = getAutomatorConfigFromStorage();
        const useApiForStaminaRefill = !!parsedAutomatorConfig.useApiForStaminaRefill;
        const persistAutoRefill = !!parsedAutomatorConfig.persistAutoRefillOnRefresh;
        const thresholdsEnabled = parsedAutomatorConfig.thresholdsEnabled !== false;
        const persistPowerUi = getExclusiveCheckboxHtmlState({
          locked: !!config.hidePowerSavingMode,
          checked: !!config.persistPowerSavingMode && !config.hidePowerSavingMode,
          lockMessage: t('mods.betterUI.persistPowerSavingModeHideLock'),
          unlockedTitle: t('mods.betterUI.persistPowerSavingModeWarning'),
        });
        const staminaApiUi = getExclusiveCheckboxHtmlState({
          locked: thresholdsEnabled,
          checked: thresholdsEnabled ? true : useApiForStaminaRefill,
          lockMessage: t('mods.betterUI.useApiForStaminaRefillThresholdsLock'),
          unlockedTitle: t('mods.betterUI.useApiForStaminaRefillWarning'),
        });

        const turboSpeedupFactor = getTurboSpeedupFactor();

        const gameplayContent = document.createElement('div');
        gameplayContent.innerHTML = `
          <div style="margin-bottom: 15px;">
            <div style="color: #ccc; margin-bottom: 6px;">${t('mods.betterUI.autoRefreshTitle')}</div>
            <label style="display: flex; align-items: center; gap: 10px; flex-wrap: nowrap; white-space: nowrap; cursor: pointer; margin-bottom: 6px;">
              <input type="checkbox" class="ba-check" id="autoplay-refresh-toggle">
              ${warningLabelSpanHtml(t('mods.betterUI.autoRefreshEvery'), { title: t('mods.betterUI.autoplayRefreshWarning') })}
              <input type="number" class="ba-num pixel-font-14" id="autoplay-refresh-minutes" min="1" max="120" style="width: 50px; height: 25px; pointer-events: auto;" onclick="event.stopPropagation();">
              <span style="color: #ccc;">${t('mods.betterUI.autoplayRefreshMinutesText')}</span>
            </label>
            <label style="display: flex; align-items: center; gap: 10px; flex-wrap: nowrap; white-space: nowrap; cursor: pointer;">
              <input type="checkbox" class="ba-check" id="lag-refresh-toggle">
              ${warningLabelSpanHtml(t('mods.betterUI.lagRefreshLabel'), { title: t('mods.betterUI.lagRefreshWarning') })}
              <input type="number" class="ba-num pixel-font-14" id="lag-refresh-minutes" min="1" max="30" style="width: 50px; height: 25px; pointer-events: auto;" onclick="event.stopPropagation();">
              <span style="color: #ccc;">${t('mods.betterUI.autoplayRefreshMinutesText')}</span>
            </label>
          </div>
          <div style="margin-bottom: 15px;">
            <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
              <input type="checkbox" class="ba-check" id="persist-automator-autorefill-toggle" ${persistAutoRefill ? 'checked' : ''}>
              ${warningLabelSpanHtml(t('mods.betterUI.persistAutomatorAutoRefill'), { title: t('mods.betterUI.persistAutomatorAutoRefillWarning') })}
            </label>
          </div>
          <div style="margin-bottom: 15px;">
            <label style="display: flex; align-items: center; gap: 10px; ${persistPowerUi.labelStyle}">
              <input type="checkbox" class="ba-check" id="persist-power-saving-mode-toggle" ${persistPowerUi.checked ? 'checked' : ''} ${persistPowerUi.inputExtra}>
              ${warningLabelSpanHtml(t('mods.betterUI.persistPowerSavingMode'), { title: persistPowerUi.spanTitle })}
            </label>
          </div>
          <div style="margin-bottom: 15px;">
            <label style="display: flex; align-items: center; gap: 10px; ${staminaApiUi.labelStyle}">
              <input type="checkbox" class="ba-check" id="automator-api-stamina-refill-toggle" ${staminaApiUi.checked ? 'checked' : ''} ${staminaApiUi.inputExtra}>
              ${warningLabelSpanHtml(t('mods.betterUI.useApiForStaminaRefill'), { title: staminaApiUi.spanTitle })}
            </label>
          </div>
          ${settingsCheckboxRowHtml('disable-auto-reload-toggle', `${warningLabelSpanHtml(t('mods.betterUI.disableAutoReload'), { title: t('mods.betterUI.disableAutoReloadWarning') })}`)}
          ${settingsCheckboxRowHtml('mute-all-game-sounds-toggle', `${warningLabelSpanHtml(t('mods.betterUI.muteAllGameSoundsLabel'), { title: t('mods.betterUI.muteAllGameSoundsTooltip') })}`)}
          <div style="margin-bottom: 15px;">
            <label id="run-tracker-toggle-label" style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
              <span id="run-tracker-unavailable-warning" hidden style="cursor: help; color: #f0c36d; font-size: 12px; display: inline-flex; align-items: center;">${window.BANativeIcon.html('exclamationmark', 14)}</span>
              <input type="checkbox" class="ba-check" id="run-tracker-toggle">
              ${warningLabelSpanHtml(t('mods.betterUI.disableRunTracker'), { title: t('mods.betterUI.disableRunTrackerWarning') })}
            </label>
          </div>
          ${settingsCheckboxRowHtml('always-navigate-max-floor-toggle', `${warningLabelSpanHtml(t('mods.betterUI.alwaysNavigateMaxFloor'), { title: t('mods.betterUI.alwaysNavigateMaxFloorWarning') })}`)}
          ${settingsCheckboxRowHtml('enable-easter-eggs-toggle', `${warningLabelSpanHtml(t('mods.betterUI.enableEasterEggs'), { title: t('mods.betterUI.enableEasterEggsWarning') })}`)}
          <div id="turbo-speed-settings-section" style="${settingsSectionWrapperStyle}">
            <h4 style="${settingsSectionTitleStyle} display: flex; align-items: center; gap: 6px;">
              <span id="turbo-speed-settings-unavailable-warning" hidden style="cursor: help; color: #f0c36d; font-size: 12px;">${window.BANativeIcon.html('exclamationmark', 14)}</span>
              ${t('mods.turbo.configTitle')}
              ${warningLabelSpanHtml('', { title: tReplace('mods.betterUI.turboSpeedTooltip', { ms: TURBO_DEFAULT_TICK_INTERVAL_MS }) })}
            </h4>
            <div style="display: flex; flex-direction: column; margin-bottom: 12px;">
              <div style="display: flex; justify-content: space-between; margin-bottom: 5px; color: #ccc;">
                <span>${t('mods.turbo.speedFactor')}</span>
                <span id="turbo-speed-value">${turboSpeedupFactor}x</span>
              </div>
              <input type="range" id="turbo-speed-slider" min="2" max="10" step="1" value="${turboSpeedupFactor}" style="width: 100%; pointer-events: auto;" onclick="event.stopPropagation();">
            </div>
          </div>
        `;
        rightColumn.appendChild(gameplayContent);
      } else if (categoryId === 'advanced') {
        const advancedContent = document.createElement('div');
        advancedContent.innerHTML = `
          <div id="debug-section" style="margin-top: 0; padding-bottom: 20px; border-bottom: 1px solid rgba(255,255,255,0.1);">
            <h4 style="margin: 0 0 10px 0; color: #ffaa00; font-size: 14px;">${t('mods.betterUI.debugSectionTitle')}</h4>
            <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
              <input type="checkbox" class="ba-check" id="perf-overlay-toggle">
              <span style="color: #ccc;">${t('mods.betterUI.showPerfOverlay')}</span>
            </label>
          </div>
          <div id="firebase-runs-settings-section" style="margin-top: 20px; padding-top: 0;">
            <div style="margin-bottom: 15px; text-align: center;">
              <h4 style="margin: 0 0 15px 0; color: #ffaa00; font-size: 14px; cursor: help; display: inline-flex; align-items: center; gap: 6px; justify-content: center;" title="${t('mods.betterUI.firebaseBestRunsUploadTooltip')}">
                <span id="firebase-runs-unavailable-warning" hidden style="cursor: help; color: #f0c36d; font-size: 12px;">${window.BANativeIcon.html('exclamationmark', 14)}</span>
                ${window.BANativeIcon.html('exclamationmark', 16, 4)}${stripLeadingWarningEmoji(t('mods.betterUI.firebaseBestRunsUploadTitle'))}
              </h4>
            </div>
          ${settingsCheckboxRowHtml('firebase-runs-upload-toggle', `<span>${t('mods.betterUI.firebaseBestRunsUploadLabel')}</span>`)}
          ${settingsCheckboxRowHtml('auto-upload-runs-toggle', `<span>${t('mods.betterUI.firebaseAutoUploadRunsLabel')}</span>`)}
            <div id="firebase-upload-regions-section" style="margin-bottom: 15px;">
              <button type="button" id="firebase-upload-regions-header" aria-expanded="false" title="${t('mods.betterUI.firebaseUploadRegionsExpandHint')}" style="background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 170, 0, 0.35); border-radius: 4px; padding: 8px 10px; margin: 0; color: #eee; font-size: 13px; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; text-align: left; pointer-events: auto; transition: background 0.15s ease, border-color 0.15s ease;" onclick="event.stopPropagation();">
                <span style="display: flex; align-items: center; gap: 8px; min-width: 0;">
                  <span id="firebase-upload-regions-chevron" aria-hidden="true" style="color: #ffaa00; font-size: 13px; width: 14px; display: inline-block; flex-shrink: 0;">▸</span>
                  <span style="font-weight: 600; color: #ffaa00;">${t('mods.betterUI.firebaseUploadRegionsLabel')}</span>
                </span>
                <span id="firebase-upload-regions-expand-hint" style="color: #9aa5b5; font-size: 11px; white-space: nowrap; flex-shrink: 0;">${t('mods.betterUI.firebaseUploadRegionsExpandHint')}</span>
              </button>
              <div id="firebase-upload-regions-panel" hidden style="margin-top: 8px; padding: 10px 10px 4px 14px; border-left: 2px solid rgba(255, 170, 0, 0.25);">
                <p style="color: #9aa5b5; font-size: 11px; margin: 0 0 8px 0;">${t('mods.betterUI.firebaseUploadRegionsDesc')}</p>
                <div id="firebase-upload-regions-list" style="display: flex; flex-direction: column; gap: 4px; max-height: 180px; overflow-y: auto; padding-right: 4px;">
                </div>
              </div>
            </div>
            <div style="margin-bottom: 15px;">
              <label style="display: flex; flex-direction: column; gap: 5px;">
                <span style="color: #ccc; font-size: 13px;">${t('mods.betterUI.firebaseRunsPasswordLabel')}</span>
                <input type="password" id="firebase-runs-password" placeholder="${t('mods.betterUI.firebaseRunsPasswordPlaceholder')}" maxlength="20" style="width: 100%; padding: 6px; border: 1px solid #555; background: #2a2a2a; color: #fff; border-radius: 4px; pointer-events: auto;" onclick="event.stopPropagation();">
              </label>
              <div id="firebase-runs-password-hint" style="display: none; margin-top: 6px; font-size: 12px; font-weight: 600; color: #ffaa00;">${t('mods.betterUI.firebaseRunsPasswordHint')}</div>
            </div>
            <div style="margin-bottom: 15px; display: flex; gap: 8px; flex-wrap: nowrap;">
              <button id="upload-runs-btn" class="btn btn-primary" style="flex: 1; min-width: 0; pointer-events: auto; opacity: 0.5; cursor: not-allowed;" disabled onclick="event.stopPropagation();">
                ${t('mods.betterUI.firebaseRunsUploadButton')}
              </button>
              <button id="download-runs-btn" class="btn btn-secondary" style="flex: 1; min-width: 0; pointer-events: auto;" onclick="event.stopPropagation();">
                ${t('mods.betterUI.firebaseRunsDownloadButton')}
              </button>
              <button id="delete-runs-btn" class="btn btn-secondary" style="flex: 1; min-width: 0; pointer-events: auto;" onclick="event.stopPropagation();">
                ${t('common.delete')}
              </button>
            </div>
            <div id="firebase-runs-status" style="margin-top: 10px; font-size: 12px; color: #9aa5b5; min-height: 20px;">
            </div>
          </div>
          <div id="runs-site-settings-section" style="display: none; margin-top: 20px; padding-top: 20px; border-top: 1px solid rgba(255,255,255,0.1);">
            <h4 style="margin: 0 0 10px 0; color: #ff6b6b; font-size: 14px; text-align: center;">${t('mods.betterUI.runsSiteTitle')}</h4>
            <p style="margin: 0 0 12px 0; font-size: 11px; color: #888;">${t('mods.betterUI.runsSiteDesc')}</p>
            <div style="margin-bottom: 12px;">
              <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                <input type="checkbox" class="ba-check" id="runs-site-toggle">
                <span style="color: #ccc;">${t('mods.betterUI.runsSiteEnableLabel')}</span>
              </label>
            </div>
            <div style="display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px;">
              <input type="text" id="runs-site-repo" autocomplete="off" placeholder="${t('mods.betterUI.runsSiteRepoPlaceholder')}" style="width: 100%; padding: 6px; border: 1px solid #555; background: #2a2a2a; color: #fff; border-radius: 4px; pointer-events: auto;" onclick="event.stopPropagation();">
              <input type="password" id="runs-site-token" autocomplete="off" placeholder="${t('mods.betterUI.runsSiteTokenPlaceholder')}" style="width: 100%; padding: 6px; border: 1px solid #555; background: #2a2a2a; color: #fff; border-radius: 4px; pointer-events: auto;" onclick="event.stopPropagation();">
            </div>
            <button type="button" id="runs-site-save-btn" class="btn btn-secondary" style="width: 100%; pointer-events: auto;" onclick="event.stopPropagation();">${t('mods.betterUI.runsSiteSaveButton')}</button>
            <div id="runs-site-status" style="margin-top: 10px; font-size: 12px; color: #9aa5b5; min-height: 20px;"></div>
          </div>
          <div id="guild-skill-admin-section" style="margin-top: 20px; padding-top: 20px; border-top: 1px solid rgba(255,255,255,0.1); display: none;">
            <h4 style="margin: 0 0 10px 0; color: #ff6b6b; font-size: 14px;">Guild skill admin</h4>
            <p style="margin: 0 0 12px 0; font-size: 11px; color: #888;">Only names in Firebase <code>config/admins</code>. Deletes <strong>player-skills</strong> and <strong>player-equipment</strong> for <strong>all players</strong>.</p>
            <div style="margin-bottom: 12px;">
              <button type="button" id="guild-skill-reset-btn" class="btn btn-secondary" style="width: 100%; pointer-events: auto; color: #ffb4b4;">Reset all players — skills &amp; equipment</button>
            </div>
            <div id="guild-skill-reset-status" style="font-size: 12px; color: #9aa5b5; min-height: 18px;"></div>
          </div>
          <div id="challenges-admin-section" style="margin-top: 20px; padding-top: 20px; border-top: 1px solid rgba(255,255,255,0.1); display: none;">
            <h4 style="margin: 0 0 10px 0; color: #ff6b6b; font-size: 14px;">Challenges admin</h4>
            <p style="margin: 0 0 12px 0; font-size: 11px; color: #888;">Only names in Firebase <code>config/admins</code>. Clears Firebase challenge data for <strong>all players</strong>. Solo personal runs in localStorage are not affected.</p>
            <div style="display: flex; flex-direction: column; gap: 10px; margin-bottom: 12px;">
              <button type="button" id="challenges-clear-solo-btn" class="btn btn-secondary" style="width: 100%; pointer-events: auto; color: #ffb4b4;">Clear solo global leaderboard</button>
              <button type="button" id="challenges-clear-multiplayer-btn" class="btn btn-secondary" style="width: 100%; pointer-events: auto; color: #ffb4b4;">Clear multiplayer queue, matches &amp; ratings</button>
            </div>
            <div id="challenges-admin-status" style="font-size: 12px; color: #9aa5b5; min-height: 18px;"></div>
          </div>
          <div id="best-runs-admin-section" style="margin-top: 20px; padding-top: 20px; border-top: 1px solid rgba(255,255,255,0.1); display: none;">
            <h4 style="margin: 0 0 10px 0; color: #ff6b6b; font-size: 14px;">Best runs admin</h4>
            <p style="margin: 0 0 12px 0; font-size: 11px; color: #888;">Only names in Firebase <code>config/admins</code>. Moves every player's legacy best-runs record into its season and rewrites each season's <strong>metadata</strong> to the current format. Maps are never deleted.</p>
            <div style="margin-bottom: 12px;">
              <button type="button" id="best-runs-cleanup-btn" class="btn btn-secondary" style="width: 100%; pointer-events: auto; color: #ffb4b4;">Clean up &amp; migrate all best runs</button>
            </div>
            <div id="best-runs-admin-status" style="font-size: 12px; color: #9aa5b5; min-height: 18px;"></div>
          </div>
          <div id="admin-signin-section" style="margin-top: 20px; padding-top: 20px; border-top: 1px solid rgba(255,255,255,0.1); display: none;">
            <h4 style="margin: 0 0 10px 0; color: #ff6b6b; font-size: 14px;">Admin sign-in (chat moderation)</h4>
            <p style="margin: 0 0 8px 0; font-size: 11px; color: #888;">Needed to mute, ban and moderate chat. Only a refresh token is kept, never the password.</p>
            <div id="admin-signin-form" style="display: flex; flex-direction: column; gap: 4px; margin-bottom: 8px;">
              <label for="admin-signin-email" style="font-size: 12px; color: #bbb;">Admin email</label>
              <input type="email" id="admin-signin-email" autocomplete="username" style="width: 100%; padding: 6px; border: 1px solid #555; background: #2a2a2a; color: #fff; border-radius: 4px; pointer-events: auto;" onclick="event.stopPropagation();">
              <label for="admin-signin-password" style="font-size: 12px; color: #bbb;">Password (not stored)</label>
              <input type="password" id="admin-signin-password" autocomplete="current-password" style="width: 100%; padding: 6px; border: 1px solid #555; background: #2a2a2a; color: #fff; border-radius: 4px; pointer-events: auto;" onclick="event.stopPropagation();">
            </div>
            <button type="button" id="admin-signin-btn" class="btn btn-secondary" style="width: 100%; pointer-events: auto;"></button>
            <div id="admin-signin-status" style="font-size: 12px; color: #9aa5b5; min-height: 18px; margin-top: 4px;"></div>
          </div>
        `;
        rightColumn.appendChild(advancedContent);
      } else if (categoryId === 'remote') {
        const remoteContent = document.createElement('div');
        remoteContent.innerHTML = `
          <div id="remote-link-section" style="display: none;">
            <h4 style="margin: 0 0 10px 0; color: #ffaa00; font-size: 14px;">${t('mods.betterUI.remoteTitle')}</h4>
            <p style="margin: 0 0 8px 0; font-size: 11px; color: #888;">${t('mods.betterUI.remoteDesc')}</p>
            ${settingsCheckboxRowHtml('remote-link-on', `<span>${t('mods.betterUI.remoteEnabled')}</span>`)}
            ${settingsCheckboxRowHtml('remote-link-two-step', `<span>${t('mods.betterUI.remoteTwoStep')}</span>`)}
            <div id="remote-link-status" style="font-size: 12px; color: #9aa5b5; margin-bottom: 8px;"></div>
            <div id="remote-link-phones"></div>
            <button type="button" id="remote-link-pair" class="btn btn-secondary" style="width: 100%; pointer-events: auto;">${t('mods.betterUI.remotePair')}</button>
            <div id="remote-link-pairing" style="display: none; margin-top: 8px; padding: 8px; background: rgba(0,0,0,0.3); text-align: center;">
              <div id="remote-link-pairing-text" style="font-size: 12px; color: #ccc;"></div>
              <div id="remote-link-code" style="margin: 8px 0; font-size: 20px; color: #ffe066; user-select: text;"></div>
              <div style="display: flex; gap: 8px;">
                <button type="button" id="remote-link-yes" class="btn btn-secondary" style="flex: 1; pointer-events: auto;"></button>
                <button type="button" id="remote-link-no" class="btn btn-secondary" style="flex: 1; pointer-events: auto;"></button>
              </div>
            </div>
          </div>
        `;
        rightColumn.appendChild(remoteContent);
      } else if (categoryId === 'hunt-analyzer') {
        ensureHuntAnalyzerSettingsStyle();
        const huntAnalyzerContent = document.createElement('div');
        huntAnalyzerContent.innerHTML = `${huntAnalyzerOptionHtml('hunt-analyzer-persist-toggle',
            warningLabelSpanHtml(t('mods.betterUI.huntPersistLabel'), { title: escapeHtmlForToast(t('mods.betterUI.huntPersistTooltip')) }))}${
          huntAnalyzerOptionHtml('hunt-analyzer-creature-sell-value-toggle',
            huntAnalyzerPlainLabelHtml('mods.betterUI.huntIncludeCreatureSellLabel', 'mods.betterUI.huntIncludeCreatureSellTooltip'))}${
          huntAnalyzerOptionHtml('hunt-analyzer-dragon-plant-collect-toggle',
            huntAnalyzerPlainLabelHtml('mods.betterUI.huntIncludeDragonPlantCollectLabel', 'mods.betterUI.huntIncludeDragonPlantCollectTooltip'))}${
          huntAnalyzerOptionHtml('hunt-analyzer-disenchant-value-toggle',
            huntAnalyzerPlainLabelHtml('mods.betterUI.huntIncludeDisenchantedEquipmentsLabel', 'mods.betterUI.huntIncludeDisenchantedEquipmentsTooltip'))}${
          huntAnalyzerOptionHtml('hunt-analyzer-show-rates-toggle',
            huntAnalyzerPlainLabelHtml('mods.betterUI.huntShowRatesLabel', 'mods.betterUI.huntShowRatesTooltip'))}
          <div class="ms-ha-field" style="margin-bottom: 15px;">
            <span style="color: #ccc;">${t('mods.betterUI.huntSortLabel')}</span>
            <select id="hunt-analyzer-sort-selector" ${settingsSelectAttrs}>
              <option value="quantity">${t('mods.betterUI.huntSortQuantity')}</option>
              <option value="rarity">${t('mods.betterUI.huntSortRarity')}</option>
              <option value="default">${t('mods.betterUI.huntSortDefault')}</option>
            </select>
          </div>

          <div style="${settingsSectionWrapperStyle}">
            <h4 style="${settingsSectionTitleStyle}">${t('mods.betterUI.huntVisibilityTitle')}</h4>
            <p style="color: #9aa5b5; font-size: 12px; margin: 4px 0 10px 0;">${t('mods.betterUI.huntVisibilityDesc')}</p>
${huntAnalyzerVisibilitySectionsHtml()}
          </div>
        `;
        rightColumn.appendChild(huntAnalyzerContent);
      } else if (categoryId === 'vip-list') {
        const vipListContent = document.createElement('div');
        vipListContent.innerHTML = `
          <div style="margin-bottom: 15px; display: flex; align-items: center; gap: 10px;">
            <span style="color: #ccc;">${t('mods.betterUI.vipListInterface')}</span>
            <select id="vip-list-interface-selector" ${settingsSelectAttrs}>
              <option value="modal">${t('mods.betterUI.vipListInterfaceModal')}</option>
              <option value="panel">${t('mods.betterUI.vipListInterfacePanel')}</option>
            </select>
          </div>
          <div style="margin-bottom: 15px;">
            <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
              <input type="checkbox" class="ba-check" id="enable-vip-list-chat-toggle">
              <span>${t('mods.betterUI.enableVipListChat')}</span>
            </label>
            <p style="color: #9aa5b5; font-size: 12px; margin: 4px 0 0 32px;">${t('mods.betterUI.vipListChatPrivacyNote')}</p>
          </div>
          <div style="margin-bottom: 15px; display: flex; align-items: center; gap: 10px;">
            <span style="color: #ccc;">${t('mods.betterUI.vipListMessageFilter')}</span>
            <select id="vip-list-message-filter-selector" ${settingsSelectAttrs}>
              <option value="all">${t('common.all')}</option>
              <option value="friends">${t('mods.betterUI.vipListMessageFilterFriends')}</option>
            </select>
          </div>
        `;
        rightColumn.appendChild(vipListContent);
        
        // Add footer at the bottom
        const vipListFooter = document.createElement('div');
        vipListFooter.style.cssText = 'margin-top: auto; padding-top: 10px;';
        vipListFooter.innerHTML = `
          <a href="https://github.com/styrserver/BestiaryArena-SuperMod-Loader/blob/main/docs/chat_documentation.md" target="_blank" rel="noopener noreferrer" style="color: #4a9eff; text-decoration: none; font-size: 13px;">📖 ${t('mods.betterUI.vipListChatDocumentation')}</a>
        `;
        rightColumn.appendChild(vipListFooter);
      } else if (categoryId === 'ot-mods') {
        const otModsContent = document.createElement('div');
        otModsContent.innerHTML = `
          ${settingsCheckboxRowHtml('disable-quest-helpers-toggle', `${warningLabelSpanHtml(t('mods.betterUI.disableQuestHelpers'), { title: t('mods.betterUI.disableQuestHelpersWarning') })}`)}
          <div id="ot-mods-quests-section" style="${settingsSectionWrapperStyle}">
            <h4 style="${settingsSectionTitleStyle} display: flex; align-items: center; gap: 6px;">
              <span id="reset-all-quests-unavailable-warning" hidden style="cursor: help; color: #f0c36d; font-size: 12px;">${window.BANativeIcon.html('exclamationmark', 14)}</span>
              ${t('mods.betterUI.otModsQuestsSectionTitle')}
            </h4>
            <p style="margin: 0 0 12px 0; color: #9aa5b5; font-size: 12px; line-height: 1.4;">
              ${t('mods.betterUI.resetAllQuestsWarning')}
            </p>
            <button type="button" id="reset-all-quests-btn" class="btn btn-secondary" style="color: #dc3545;">
              ${t('mods.betterUI.resetAllQuests')}
            </button>
            <p id="reset-all-quests-status" style="margin: 10px 0 0 0; color: #9aa5b5; font-size: 12px; min-height: 16px;"></p>
          </div>
        `;
        rightColumn.appendChild(otModsContent);
      } else if (categoryId === 'mod-coordination') {
        const modCoordinationContent = document.createElement('div');
        modCoordinationContent.innerHTML = `
          <div style="margin-bottom: 15px;">
            <div style="display: flex; align-items: flex-start; gap: 8px; padding: 10px; background: rgba(255, 193, 7, 0.1); border: 1px solid rgba(255, 193, 7, 0.3); border-radius: 4px; margin-bottom: 15px;">
              <span style="font-size: 18px; color: #ffc107; flex-shrink: 0;">${window.BANativeIcon.html('exclamationmark', 14)}</span>
              <p style="color: #ffc107; margin: 0; font-size: 13px; line-height: 1.4;">
                ${t('mods.betterUI.modCoordinationWarning')}
              </p>
            </div>
            <p style="color: #9aa5b5; margin: 0 0 10px 0; font-size: 13px;">
              ${t('mods.betterUI.modCoordinationDescription')}
            </p>
            <div id="mod-coordination-list" style="display: flex; flex-direction: column; gap: 4px;">
              <!-- Mod priority inputs will be dynamically generated here -->
            </div>
          </div>
        `;
        rightColumn.appendChild(modCoordinationContent);
        
        // Load and display mod priorities
        scheduleTimeout(() => {
          const { refreshRow } = loadAndDisplayModPriorities(modCoordinationContent);
          
          // Keep the status column live while the tab is open; cleared on category leave / modal close.
          if (window.ModCoordination) {
            const onStateChanged = (data) => refreshRow(data.modName);
            modSettingsModalCoordinationUnsubscribers = [
              window.ModCoordination.on('modEnabledChanged', onStateChanged),
              window.ModCoordination.on('modActiveChanged', onStateChanged)
            ];
          }
        }, 0);
      } else if (categoryId === 'toasts') {
        const toastsContent = document.createElement('div');
        const description = document.createElement('p');
        description.style.cssText = 'color: #9aa5b5; margin: 0 0 10px 0; font-size: 13px;';
        description.textContent = t('mods.betterUI.toastsDescription');
        const bulkRow = document.createElement('div');
        bulkRow.style.cssText = 'display: flex; gap: 8px; margin-bottom: 12px;';
        const list = document.createElement('div');
        list.style.cssText = 'display: flex; flex-direction: column; gap: 8px;';
        const boxes = [];
        const shownIds = new Set();
        const saveToastChoices = () => {
          const before = new Set(readMutedToastIds());
          // a disabled mod has no checkbox: keep its saved choice for when it is enabled again
          const muted = [...before].filter((id) => !shownIds.has(id))
            .concat(boxes.filter((box) => !box.checked).map((box) => box.dataset.toastSource));
          writeMutedToastIds(muted);
          // a mod just switched off loses the toasts it still has on screen
          muted.filter((id) => !before.has(id)).forEach((id) => window.BAToast?.clearMod(toastSourceName(id)));
        };
        const mutedToastIds = new Set(readMutedToastIds());
        TOAST_SOURCES.filter(([, , registryName]) => !registryName || isLocalModEnabledInRegistry(registryName))
          .map(([ns]) => ({ id: ns, name: toastSourceName(ns) }))
          .sort((a, b) => a.name.localeCompare(b.name))
          .forEach(({ id, name }) => {
            const label = document.createElement('label');
            label.style.cssText = 'display: flex; align-items: center; gap: 10px; cursor: pointer;';
            const box = document.createElement('input');
            box.type = 'checkbox';
            box.dataset.toastSource = id;
            box.className = 'ba-check';
            box.checked = !mutedToastIds.has(id);
            box.addEventListener('change', saveToastChoices);
            const text = document.createElement('span');
            text.textContent = name;
            label.append(box, text);
            list.appendChild(label);
            boxes.push(box);
            shownIds.add(id);
          });
        [['toastsShowAll', true], ['toastsHideAll', false]].forEach(([key, checked]) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = t(`mods.betterUI.${key}`);
          applyAdvancedActionButtonStyle(button, { variant: 'gray' });
          button.addEventListener('click', () => {
            boxes.forEach((box) => { box.checked = checked; });
            saveToastChoices();
          });
          bulkRow.appendChild(button);
        });
        toastsContent.append(description, bulkRow, list);
        rightColumn.appendChild(toastsContent);
      } else if (categoryId === 'backup') {
        const backupContent = document.createElement('div');
        backupContent.innerHTML = `
          <div style="margin-bottom: 15px;">
            <h4 style="${settingsSectionTitleStyle}">${t('mods.betterUI.backupExportOptions')}</h4>
            
            <label id="export-run-data-label" style="display: flex; align-items: center; gap: 8px; cursor: pointer; margin-bottom: 8px;">
              <span id="export-run-data-unavailable-warning" hidden style="cursor: help; color: #f0c36d; font-size: 12px; display: inline-flex; align-items: center;">${window.BANativeIcon.html('exclamationmark', 14)}</span>
              <input type="checkbox" class="ba-check" id="export-run-data" checked>
              <span>${t('mods.betterUI.backupIncludeRunData')}</span>
            </label>
            <div id="run-data-info" style="margin-left: 28px; margin-bottom: 10px; font-size: 12px; color: #9aa5b5; display: none;">
            </div>
            
            <label id="export-hunt-analyzer-label" style="display: flex; align-items: center; gap: 8px; cursor: pointer; margin-bottom: 8px;">
              <span id="export-hunt-analyzer-unavailable-warning" hidden style="cursor: help; color: #f0c36d; font-size: 12px; display: inline-flex; align-items: center;">${window.BANativeIcon.html('exclamationmark', 14)}</span>
              <input type="checkbox" class="ba-check" id="export-hunt-analyzer" checked>
              <span>${t('mods.betterUI.backupIncludeHuntData')}</span>
            </label>
            <div id="hunt-analyzer-info" style="margin-left: 28px; margin-bottom: 15px; font-size: 12px; color: #9aa5b5; display: none;">
            </div>
          </div>
          
          <div style="${settingsSectionWrapperStyle}">
            <h4 style="${settingsSectionTitleStyle}">${t('mods.betterUI.backupActions')}</h4>
            <div style="display: flex; flex-direction: column; gap: 8px; align-items: flex-start;">
              <button id="export-config-btn" class="btn btn-primary">
                📤 ${t('mods.betterUI.backupExportButton')}
              </button>
              <button id="import-config-btn" class="btn btn-secondary">
                📥 ${t('mods.betterUI.backupImportButton')}
              </button>
              <button id="reset-all-settings-btn" class="btn btn-secondary" style="color: #dc3545; margin-top: 8px;">
                🔄 ${t('mods.betterUI.resetAllSettings')}
              </button>
            </div>
          </div>
        `;
        rightColumn.appendChild(backupContent);
      }
      
      // Re-attach event handlers for the new content
      scheduleTimeout(() => {
        attachEventHandlers(content);
      }, 0);
    }
    
    // Initialize with Creatures category selected
    updateRightColumn('creatures');
    
    // Add columns to main content
    mainContent.appendChild(leftColumn);
    mainContent.appendChild(rightColumn);

    // ---- Settings search behaviour ----
    const normSearch = (s) => String(s || '').toLowerCase();
    const searchLabel = (key) => {
      const v = t(key);
      return !v || v === key ? '' : String(v).replace(/:\s*$/, '');
    };
    const isSearchTabAvailable = (id) => {
      const byTab = {
        'depot-manager': isDepotManagerModEnabled,
        'hunt-analyzer': isHuntAnalyzerModEnabled,
        'vip-list': isVipListModEnabled,
        'ot-mods': isAnyOtModEnabled
      };
      return !byTab[id] || byTab[id]() === true;
    };

    // Find the rendered row for a setting and flash it
    function highlightSetting(text) {
      const needle = normSearch(text);
      if (!needle) return;
      let best = null;
      rightColumn.querySelectorAll('label, span, p, h3, h4, div, button').forEach((el) => {
        if (!normSearch(el.textContent).includes(needle)) return;
        if (!best || best.contains(el)) best = el; // keep the deepest match
      });
      if (!best) return;
      const target = best.closest('label') || best;
      // scroll vertically only: scrollIntoView also shifts the column sideways and pushes the row's left edge out of view
      const rowBox = target.getBoundingClientRect();
      const colBox = rightColumn.getBoundingClientRect();
      rightColumn.scrollTo({
        top: rightColumn.scrollTop + (rowBox.top - colBox.top) - (colBox.height - rowBox.height) / 2,
        left: 0,
        behavior: 'smooth'
      });
      // Overlay box in the column's content coordinates: nothing in the row moves, and the box can be
      // larger than the row without being clipped (left edge clamped to the column's own edge).
      if (getComputedStyle(rightColumn).position === 'static') rightColumn.style.position = 'relative';
      const left = Math.max(0, rowBox.left - colBox.left + rightColumn.scrollLeft - 4);
      const right = Math.min(rightColumn.scrollWidth, rowBox.right - colBox.left + rightColumn.scrollLeft + 4);
      const overlay = document.createElement('div');
      Object.assign(overlay.style, {
        position: 'absolute',
        left: `${left}px`,
        top: `${rowBox.top - colBox.top + rightColumn.scrollTop - 4}px`,
        width: `${right - left}px`,
        height: `${rowBox.height + 8}px`,
        boxSizing: 'border-box',
        border: '2px solid #f8c810',
        pointerEvents: 'none',
        zIndex: '5'
      });
      rightColumn.appendChild(overlay);
      scheduleTimeout(() => overlay.remove(), 1600);
    }

    function openSearchResult(result) {
      selectModSettingsCategory(result.tabId); // also clears the search state
      if (!result.tabOnly) scheduleTimeout(() => highlightSetting(result.label), 80);
    }

    function runSettingsSearch(query) {
      const tokens = normSearch(query).split(/\s+/).filter(Boolean);
      searchClear.disabled = tokens.length === 0;
      if (!tokens.length) {
        if (searchActive) selectModSettingsCategory(leftColumn.dataset.selectedCategory || 'creatures');
        return;
      }
      const matches = (hay) => tokens.every((tk) => hay.includes(tk));
      const results = [];
      menuItems.forEach((mi) => {
        if (!isSearchTabAvailable(mi.id)) return;
        // tab names are not listed as results; typing one still finds that tab's settings (see hay below)
        (SETTINGS_SEARCH_INDEX[mi.id] || []).forEach((entry) => {
          const label = searchLabel(entry[0]);
          if (!label) return;
          const hay = normSearch(entry.map(searchLabel).join(' ') + ' ' + mi.label);
          const tail = SETTINGS_SEARCH_TAIL[entry[0]] ? searchLabel(SETTINGS_SEARCH_TAIL[entry[0]]) : '';
          if (matches(hay)) results.push({ tabId: mi.id, tabLabel: mi.label, label, display: tail ? `${label} … ${tail}` : label, tabOnly: false });
        });
      });

      searchActive = true;
      clearModSettingsModalWatchers();
      clearModSettingsModalCoordinationSubs();
      rightColumn.innerHTML = '';
      if (!results.length) {
        const empty = document.createElement('div');
        empty.className = 'pixel-font-14 text-whiteDark';
        empty.style.padding = '6px';
        empty.textContent = t('mods.betterUI.settingsSearchNoResults');
        rightColumn.appendChild(empty);
        return;
      }
      const list = document.createElement('div');
      list.className = 'grid gap-1';
      list.style.gridTemplateColumns = 'minmax(0, 1fr)'; // lets long labels shrink to an ellipsis
      results.slice(0, 60).forEach((result) => {
        const row = document.createElement('button');
        row.type = 'button';
        row.dataset.cuelumePress = 'true';
        row.className = 'focus-style-visible frame-1 surface-regular flex items-center gap-1.5 px-1.5 py-[3px] text-left active:frame-pressed-1';
        row.style.paddingLeft = '8px';
        row.style.minWidth = '0';
        row.title = result.display || result.label;
        // one line: the label gets an ellipsis, the tab name stays visible on the right
        const name = document.createElement('span');
        name.className = 'ba-clip';
        Object.assign(name.style, { minWidth: '0', flex: '1 1 auto' });
        name.textContent = result.display || result.label;
        row.appendChild(name);
        row.addEventListener('click', () => openSearchResult(result));
        list.appendChild(row);
      });
      rightColumn.appendChild(list);
    }

    searchInput.addEventListener('input', () => runSettingsSearch(searchInput.value));
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && searchInput.value) {
        e.stopPropagation();
        searchInput.value = '';
        runSettingsSearch('');
      }
    });
    searchClear.addEventListener('click', () => {
      searchInput.value = '';
      runSettingsSearch('');
      searchInput.focus();
    });

    // Add search bar and main content to content
    content.appendChild(searchBar);
    content.appendChild(mainContent);
    
    // Function to attach event handlers to dynamically loaded content
    function attachEventHandlers(content) {
      const staminaCheckbox = content.querySelector('#stamina-timer-toggle');
      if (staminaCheckbox) {
        createSettingsCheckboxHandler('showStaminaTimer',
          () => {
            if (timerState.element) {
              timerState.element.style.display = 'inline';
            } else {
              updateStaminaTimer();
            }
          },
          () => {
            if (timerState.element) {
              timerState.element.style.display = 'none';
            }
          }
        )(staminaCheckbox);
      }
    
      const depotFavoritesToggle = content.querySelector('#depot-enable-favorites-toggle');
      const depotSymbolSelect = content.querySelector('#depot-favorite-symbol-select');
      const depotResetButton = content.querySelector('#depot-reset-manager-btn');
      if (depotFavoritesToggle && depotSymbolSelect) {
        const depotCfg = readDepotConfigFromStorage();
        depotFavoritesToggle.checked = !!depotCfg.enableFavorites;
        const sym = depotCfg.favoriteSymbol;
        depotSymbolSelect.value = depotSymbolSelect.querySelector(`option[value="${sym}"]`) ? sym : DEPOT_DEFAULT_CONFIG.favoriteSymbol;
        depotFavoritesToggle.addEventListener('change', () => {
          const d = readDepotConfigFromStorage();
          d.enableFavorites = depotFavoritesToggle.checked;
          writeDepotConfigToStorage(d);
        });
        depotSymbolSelect.addEventListener('change', () => {
          const d = readDepotConfigFromStorage();
          d.favoriteSymbol = depotSymbolSelect.value;
          writeDepotConfigToStorage(d);
        });
      }
      if (depotResetButton) {
        applyAdvancedActionButtonStyle(depotResetButton, { variant: 'red' });
        depotResetButton.addEventListener('click', async () => {
          const confirmed = await confirmInSettingsModal(depotResetButton, {
            text: t('mods.betterUI.depotResetWarning'),
            confirmLabel: t('mods.betterUI.resetDepotManager')
          });
          if (!confirmed) return;
          try {
            // Only the Depot Manager's own reset clears creature meta and the live layout too.
            if (typeof window.depotManager?.resetDepotCreatureIds !== 'function') {
              throw new Error('Depot Manager is not loaded');
            }
            window.depotManager.resetDepotCreatureIds();
            createToast({
              message: `<span class="text-valid">${window.BANativeIcon.html('yes', 14)} ${t('mods.betterUI.depotResetToastSuccess')}</span>`,
              type: 'success',
              duration: 2500
            });
          } catch (error) {
            console.error('[Mod Settings] Failed to reset Depot Manager:', error);
            createToast({
              message: `<span class="text-invalid">${window.BANativeIcon.html('no', 14)} ${t('mods.betterUI.depotResetToastFailed')}</span>`,
              type: 'error',
              duration: 2500
            });
          }
        });
      }

      const rainbowCheckbox = content.querySelector('#rainbow-tiers-toggle');
      if (rainbowCheckbox) {
        createSettingsCheckboxHandler('enableMaxCreatures', applyMaxCreatures, removeMaxCreatures)(rainbowCheckbox);
      }

      const sealedCheckbox = content.querySelector('#sealed-toggle');
      if (sealedCheckbox) {
        createSettingsCheckboxHandler('enableSealed', applySealedCreatures, removeSealedCreatures)(sealedCheckbox);
      }

      const sealedColorPicker = content.querySelector('#sealed-color-picker');
      if (sealedColorPicker) {
        createSettingsDropdownHandler('sealedCreaturesColor', reapplyCreatureCosmeticPriority)(sealedColorPicker);
      }
      
      const colorPicker = content.querySelector('#color-picker');
      if (colorPicker) {
        createSettingsDropdownHandler('maxCreaturesColor', reapplyCreatureCosmeticPriority)(colorPicker);
      }
      
      const shiniesCheckbox = content.querySelector('#shinies-toggle');
      if (shiniesCheckbox) {
        createSettingsCheckboxHandler('enableMaxShinies', applyMaxShinies, removeMaxShinies)(shiniesCheckbox);
      }
      
      const shinyColorPicker = content.querySelector('#shiny-color-picker');
      if (shinyColorPicker) {
        createSettingsDropdownHandler('maxShiniesColor', reapplyCreatureCosmeticPriority)(shinyColorPicker);
      }
      
      const setupLabelsCheckbox = content.querySelector('#setup-labels-toggle');
      if (setupLabelsCheckbox) {
        createSettingsCheckboxHandler('showSetupLabels',
          () => {
            window.BASetupBar.setVisible(true);
            console.log('[Mod Settings] Setup labels shown');
          },
          () => {
            window.BASetupBar.setVisible(false);
            console.log('[Mod Settings] Setup labels hidden');
          }
        )(setupLabelsCheckbox);
      }

      const setupShortcutsHoverCheckbox = content.querySelector('#setup-shortcuts-hover-toggle');
      if (setupShortcutsHoverCheckbox) {
        createSettingsCheckboxHandler('enableSetupShortcutsAndHover',
          () => notifySetupShortcutsAndHoverChanged(true),
          () => notifySetupShortcutsAndHoverChanged(false)
        )(setupShortcutsHoverCheckbox);
      }
      
      const shinyEnemiesCheckbox = content.querySelector('#shiny-enemies-toggle');
      if (shinyEnemiesCheckbox) {
        createSettingsCheckboxHandler('enableShinyEnemies',
          () => {
            startBattleBoardObserver();
            applyShinyEnemies();
          },
          removeShinyEnemies
        )(shinyEnemiesCheckbox);
      }

      const advancedStatsHoverCheckbox = content.querySelector('#advanced-stats-hover-toggle');
      if (advancedStatsHoverCheckbox) {
        createSettingsCheckboxHandler('showAdvancedStatsOnHover', applyAdvancedStatsOnHover, resyncCreatureHoverTooltips)(advancedStatsHoverCheckbox);
      }

      const abilityHoverCheckbox = content.querySelector('#ability-hover-toggle');
      if (abilityHoverCheckbox) {
        createSettingsCheckboxHandler('showAbilityOnHover', applyAdvancedStatsOnHover, resyncCreatureHoverTooltips)(abilityHoverCheckbox);
      }

      const oldOutfitsCheckbox = content.querySelector('#old-outfits-toggle');
      if (oldOutfitsCheckbox) {
        createSettingsCheckboxHandler('useOldOutfits', () => applyOldOutfits(), removeOldOutfits)(oldOutfitsCheckbox);
      }

      const autoHideMonstersCheckbox = content.querySelector('#auto-hide-non-shiny-awakened-monsters-toggle');
      if (autoHideMonstersCheckbox) {
        createSettingsCheckboxHandler(
          'autoHideNonShinyNonAwakenedMonsters',
          () => runAutoHideNonShinyAndNonAwakenedMonsters('settings-toggle')
        )(autoHideMonstersCheckbox);
      }

      const lastVisitedMapCheckbox = content.querySelector('#last-visited-map-toggle');
      if (lastVisitedMapCheckbox) {
        createSettingsCheckboxHandler('showLastVisitedMapButton',
          () => {
            console.log('[Mod Settings] Last visited map button enabled');
            loadLastVisitedMap();
            subscribeToMapChanges();
            addLastMapNavButton();
            updateReturnToMapHotkeyAvailability();
          },
          () => {
            console.log('[Mod Settings] Last visited map button disabled');
            if (!config.alwaysNavigateMaxFloor) {
              unsubscribeFromMapChanges();
            }
            removeLastMapNavButton();
            updateReturnToMapHotkeyAvailability();
          }
        )(lastVisitedMapCheckbox);
      }
      
      const compactNavBarCheckbox = content.querySelector('#compact-nav-bar-toggle');
      if (compactNavBarCheckbox) {
        createSettingsCheckboxHandler('compactNavBar',
          applyCompactNavBar,
          removeCompactNavBar
        )(compactNavBarCheckbox);
      }
      
      const playercountCheckbox = content.querySelector('#playercount-toggle');
      if (playercountCheckbox) {
        createSettingsCheckboxHandler('enablePlayercount',
          () => {
            removeHeaderLinks();
            addPlayercountHeaderButton();
          },
          () => {
            clearPlayerCountIntervals();
            stopPlayercountNavOrderObserver();
            // Hide in place — never removeChild from the React-rendered nav <ul>
            // (see .claude/CLAUDE.md). addPlayercountHeaderButton() re-shows it.
            const btn = document.querySelector('.playercount-header-btn');
            const li = btn && btn.closest('li');
            if (li) li.style.display = 'none';
            restoreHeaderLinks();
          }
        )(playercountCheckbox);
      }

      const removeFooterCheckbox = content.querySelector('#remove-footer-toggle');
      if (removeFooterCheckbox) {
        createSettingsCheckboxHandler('removeWebsiteFooter',
          hideWebsiteFooter,
          showWebsiteFooter
        )(removeFooterCheckbox);
      }

      // Custom Background handlers
      const customBackgroundFileInput = content.querySelector('#custom-background-file-input');
      const customBackgroundFitSelector = content.querySelector('#custom-background-fit-selector');
      const customBackgroundResetBtn = content.querySelector('#custom-background-reset-btn');
      const customBackgroundStatus = content.querySelector('#custom-background-status');
      const customBackgroundPresetList = content.querySelector('#custom-background-preset-list');

      if (customBackgroundFitSelector) {
        customBackgroundFitSelector.value = config.customBackgroundFit || 'repeat';
      }

      const setCustomBackgroundStatus = (message, isError) => {
        if (!customBackgroundStatus) return;
        customBackgroundStatus.textContent = message || '';
        customBackgroundStatus.style.color = isError ? '#e06c75' : '#7f8fa4';
        customBackgroundStatus.style.marginBottom = message ? '15px' : '0';
        customBackgroundStatus.hidden = !message;
      };

      // A swatch's "target value" is what gets written to config.customBackgroundImageUrl
      // when clicked: the marker for the uploaded-image swatch (its actual bytes live in
      // IndexedDB, not in this attribute), or the preset's own URL otherwise.
      const getCustomBackgroundSwatchTarget = (swatch) =>
        swatch.dataset.presetKey === 'custom' ? CUSTOM_BACKGROUND_UPLOAD_MARKER : (swatch.dataset.presetUrl || '');

      const updateCustomBackgroundPresetHighlight = () => {
        content.querySelectorAll('.custom-background-preset-swatch').forEach((swatch) => {
          const isNone = swatch.dataset.presetKey === 'none';
          const active = isNone
            ? !config.customBackgroundImageUrl
            : config.customBackgroundImageUrl === getCustomBackgroundSwatchTarget(swatch);
          swatch.style.borderColor = active ? '#ffaa00' : 'transparent';
        });
      };

      const bindCustomBackgroundPresetSwatch = (swatch) => {
        swatch.addEventListener('click', () => {
          if (swatch.dataset.presetKey === 'none') {
            config.customBackgroundImageUrl = '';
            config.customBackgroundFit = 'repeat';
          } else {
            config.customBackgroundImageUrl = getCustomBackgroundSwatchTarget(swatch);
            config.customBackgroundFit = getCustomBackgroundFitForKey(swatch.dataset.presetKey);
          }
          saveConfig();
          if (customBackgroundFitSelector) customBackgroundFitSelector.value = config.customBackgroundFit || 'repeat';
          setCustomBackgroundStatus('');
          applyCustomBackgroundStyle();
          updateCustomBackgroundPresetHighlight();
        });
      };

      // Keeps the uploaded-image swatch (right after "None") in sync with the in-memory
      // customBackgroundUploadedImageCache — creating it on first upload, updating its
      // thumbnail on re-upload, and removing it if there's no uploaded image at all.
      const ensureCustomBackgroundUploadSwatch = () => {
        if (!customBackgroundPresetList) return;
        let swatch = customBackgroundPresetList.querySelector('.custom-background-preset-swatch[data-preset-key="custom"]');
        if (!customBackgroundUploadedImageCache) {
          if (swatch) swatch.remove();
          return;
        }
        if (!swatch) {
          swatch = document.createElement('div');
          swatch.className = 'custom-background-preset-swatch';
          swatch.dataset.presetKey = 'custom';
          swatch.title = t('mods.betterUI.customBackgroundPresetCustom');
          Object.assign(swatch.style, {
            width: '48px',
            height: '48px',
            borderRadius: '4px',
            cursor: 'pointer',
            boxSizing: 'border-box',
            border: '2px solid transparent',
            backgroundRepeat: 'no-repeat',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            pointerEvents: 'auto'
          });
          bindCustomBackgroundPresetSwatch(swatch);
          swatch.addEventListener('contextmenu', (event) => {
            event.preventDefault();
            event.stopPropagation();
            showCustomBackgroundDeleteMenu(event.clientX, event.clientY);
          });
          const noneSwatch = customBackgroundPresetList.querySelector('.custom-background-preset-swatch[data-preset-key="none"]');
          if (noneSwatch) {
            noneSwatch.insertAdjacentElement('afterend', swatch);
          } else {
            customBackgroundPresetList.insertBefore(swatch, customBackgroundPresetList.firstChild);
          }
        }
        swatch.style.backgroundImage = `url('${customBackgroundUploadedImageCache}')`;
      };

      if (customBackgroundFileInput) {
        customBackgroundFileInput.addEventListener('change', () => {
          const file = customBackgroundFileInput.files && customBackgroundFileInput.files[0];
          if (!file) return;

          if (!/^image\//i.test(file.type)) {
            setCustomBackgroundStatus(t('mods.betterUI.customBackgroundFileInvalidType'), true);
            customBackgroundFileInput.value = '';
            return;
          }
          if (file.size > CUSTOM_BACKGROUND_MAX_UPLOAD_BYTES) {
            setCustomBackgroundStatus(t('mods.betterUI.customBackgroundFileTooLarge'), true);
            customBackgroundFileInput.value = '';
            return;
          }

          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl = typeof reader.result === 'string' ? reader.result : '';
            if (!isValidCustomBackgroundUrl(dataUrl)) {
              setCustomBackgroundStatus(t('mods.betterUI.customBackgroundFileInvalidType'), true);
              customBackgroundFileInput.value = '';
              return;
            }
            customBackgroundUploadedImageCache = dataUrl;
            config.customBackgroundImageUrl = CUSTOM_BACKGROUND_UPLOAD_MARKER;
            config.customBackgroundFit = getCustomBackgroundFitForKey('custom');
            saveConfig();
            setCustomBackgroundUploadInDb(dataUrl).catch((error) => {
              console.error('[Mod Settings] Failed to save uploaded background to IndexedDB:', error);
              // The bytes were not stored: drop the marker so a reload does not point at nothing.
              customBackgroundUploadedImageCache = null;
              config.customBackgroundImageUrl = '';
              config.customBackgroundFit = 'repeat';
              saveConfig();
              if (customBackgroundFitSelector) customBackgroundFitSelector.value = 'repeat';
              ensureCustomBackgroundUploadSwatch();
              clearCustomBackgroundStyle();
              updateCustomBackgroundPresetHighlight();
              setCustomBackgroundStatus(t('mods.betterUI.customBackgroundSaveFailed'), true);
            });
            setCustomBackgroundStatus('');
            if (customBackgroundFitSelector) customBackgroundFitSelector.value = config.customBackgroundFit;
            ensureCustomBackgroundUploadSwatch();
            applyCustomBackgroundStyle();
            updateCustomBackgroundPresetHighlight();
            customBackgroundFileInput.value = '';
          };
          reader.onerror = () => {
            setCustomBackgroundStatus(t('mods.betterUI.customBackgroundFileReadError'), true);
            customBackgroundFileInput.value = '';
          };
          reader.readAsDataURL(file);
        });
      }

      if (customBackgroundFitSelector) {
        customBackgroundFitSelector.addEventListener('change', () => {
          setCustomBackgroundFitForKey(resolveCustomBackgroundActiveKey(), customBackgroundFitSelector.value);
          saveConfig();
          applyCustomBackgroundStyle();
        });
      }

      content.querySelectorAll('.custom-background-preset-swatch').forEach(bindCustomBackgroundPresetSwatch);

      if (customBackgroundResetBtn) {
        // Reset deletes the uploaded image for good, so the first click only arms the button.
        const resetLabel = customBackgroundResetBtn.textContent;
        let resetArmed = false;
        let resetArmTimeout = null;
        const disarmReset = () => {
          resetArmed = false;
          if (resetArmTimeout) clearTimeout(resetArmTimeout);
          resetArmTimeout = null;
          customBackgroundResetBtn.textContent = resetLabel;
        };
        customBackgroundResetBtn.addEventListener('click', (event) => {
          event.stopPropagation();
          if (customBackgroundUploadedImageCache && !resetArmed) {
            resetArmed = true;
            customBackgroundResetBtn.textContent = t('mods.betterUI.customBackgroundResetConfirm');
            resetArmTimeout = scheduleTimeout(disarmReset, 5000);
            return;
          }
          disarmReset();
          config.customBackgroundImageUrl = '';
          config.customBackgroundFit = 'repeat';
          config.customBackgroundFitByKey = {};
          saveConfig();
          clearCustomBackgroundStyle();
          customBackgroundUploadedImageCache = null;
          deleteCustomBackgroundUploadFromDb().catch((error) => {
            console.error('[Mod Settings] Failed to delete uploaded background from IndexedDB:', error);
          });
          if (customBackgroundFileInput) customBackgroundFileInput.value = '';
          if (customBackgroundFitSelector) customBackgroundFitSelector.value = 'repeat';
          setCustomBackgroundStatus('');
          ensureCustomBackgroundUploadSwatch();
          updateCustomBackgroundPresetHighlight();
        });
      }

      ensureCustomBackgroundUploadSwatch();
      updateCustomBackgroundPresetHighlight();

      const hideStopAfterDefeatCheckbox = content.querySelector('#hide-stop-after-defeat-toggle');
      if (hideStopAfterDefeatCheckbox) {
        bindExclusiveSettingsCheckbox({
          checkbox: hideStopAfterDefeatCheckbox,
          content,
          isLocked: isAutomatorSeamlessAutoplayEnabled,
          getLockedChecked: () => true,
          getUnlockedChecked: () => !!config.hideStopAfterDefeat,
          getLockMessage: () => t('mods.betterUI.hideStopAfterDefeatSeamlessLock'),
          onBeforeRefresh: enforceHideStopAfterDefeatForSeamlessAutoplay,
          onUnlockedChange: (checked) => {
            config.hideStopAfterDefeat = checked;
            saveConfig();
            applyAutoplaySessionCheckboxVisibility();
          },
        });
      }

      const hidePowerSavingModeCheckbox = content.querySelector('#hide-power-saving-mode-toggle');
      if (hidePowerSavingModeCheckbox) {
        createSettingsCheckboxHandler(
          'hidePowerSavingMode',
          disableAndWipePowerSavingMode,
          () => {
            applyAutoplaySessionCheckboxVisibility();
            updatePersistPowerSavingModeCheckboxState();
          }
        )(hidePowerSavingModeCheckbox);
      }

      const persistentInventoryCheckbox = content.querySelector('#persistent-inventory-toggle');
      if (persistentInventoryCheckbox) {
        createSettingsCheckboxHandler(
          'persistentInventory',
          () => {
            initializePersistentInventoryConfigForEnable();
            applyPersistentInventory();
          },
          () => disablePersistentInventory()
        )(persistentInventoryCheckbox);
      }
      
      const inventoryBorderStyleSelector = content.querySelector('#inventory-border-style-selector');
      if (inventoryBorderStyleSelector) {
        createSettingsDropdownHandler('inventoryBorderStyle', () =>
          refreshInventoryModButtonBorderStyle({ forceBorderRebuild: true })
        )(inventoryBorderStyleSelector);
      }

      const inventoryItemsPerColumnSelector = content.querySelector('#inventory-items-per-column-selector');
      if (inventoryItemsPerColumnSelector) {
        createSettingsDropdownHandler('inventoryItemsPerColumn', () => {
          config.inventoryItemsPerColumn = getInventoryItemsPerColumn();
          saveConfig();
          applyInventoryColumnsStyle();
          // Rebuild horizontal CSS (row count follows this setting).
          persistentInventoryState.horizontalLayoutCss = null;
          const root = findInventoryWidgetRoot();
          if (root && config.persistentInventory) {
            applyInventoryHorizontalLayout(root);
            void root.offsetHeight;
            if (
              config.inventoryWidgetPinned === true &&
              getSavedInventoryWidgetPosition().left != null
            ) {
              applyInventoryWidgetPosition(root);
            }
          }
        })(inventoryItemsPerColumnSelector);
      }

      const modButtonDisplaySelector = content.querySelector('#mod-button-display-selector');
      if (modButtonDisplaySelector) {
        createSettingsDropdownHandler('modButtonDisplay', refreshModBarButtonLabels)(modButtonDisplaySelector);
      }

      const enableHotkeysCheckbox = content.querySelector('#enable-hotkeys-toggle');
      const hotkeysBindingsContainer = content.querySelector('#hotkeys-bindings-container');
      const updateHotkeysBindingsVisibility = () => {
        if (hotkeysBindingsContainer) {
          hotkeysBindingsContainer.hidden = !config.enableHotkeys;
        }
        if (config.enableHotkeys) {
          scheduleTimeout(() => syncAllNavHotkeyCaptureDisplays(), 0);
        } else {
          refreshInventoryHotkeyBadges();
        }
      };
      if (enableHotkeysCheckbox) {
        createSettingsCheckboxHandler(
          'enableHotkeys',
          updateHotkeysBindingsVisibility,
          updateHotkeysBindingsVisibility
        )(enableHotkeysCheckbox);
      }
      updateHotkeysBindingsVisibility();

      bindAllHotkeyUiRowsInModal(content);
      const hotkeySetupSourceSelect = content.querySelector('#hotkey-setup-source-select');
      if (hotkeySetupSourceSelect) {
        createSettingsDropdownHandler('hotkeySetupSource')(hotkeySetupSourceSelect);
      }
      syncModDependentSettingsAvailability();

      const vipListInterfaceSelector = content.querySelector('#vip-list-interface-selector');
      if (vipListInterfaceSelector) {
        createSettingsDropdownHandler('vipListInterface')(vipListInterfaceSelector);
      }
      
      const vipListMessageFilterSelector = content.querySelector('#vip-list-message-filter-selector');
      if (vipListMessageFilterSelector) {
        createSettingsDropdownHandler('vipListMessageFilter')(vipListMessageFilterSelector);
      }
      
      const enableVipListChatCheckbox = content.querySelector('#enable-vip-list-chat-toggle');
      if (enableVipListChatCheckbox) {
        // Config write and save come from the shared handler; this part tells a running VIP List mod.
        const applyVipListChat = () => {
          const enabled = config.enableVipListChat === true;
          window.VIPList?.updateMessagingConfig?.({ enabled });
          window.VIPList?.updateGlobalChatState?.(enabled);
        };
        createSettingsCheckboxHandler('enableVipListChat', applyVipListChat, applyVipListChat)(enableVipListChatCheckbox);
      }

      const turboSpeedSlider = content.querySelector('#turbo-speed-slider');
      const turboSpeedValue = content.querySelector('#turbo-speed-value');
      if (turboSpeedSlider) {
        const initialTurboSpeed = getTurboSpeedupFactor();
        turboSpeedSlider.value = String(initialTurboSpeed);
        if (turboSpeedValue) {
          turboSpeedValue.textContent = `${initialTurboSpeed}x`;
        }
        turboSpeedSlider.addEventListener('input', () => {
          const value = parseInt(turboSpeedSlider.value, 10);
          setTurboSpeedupFactor(value);
          if (turboSpeedValue) {
            turboSpeedValue.textContent = `${value}x`;
          }
        });
      }

      const autoplayRefreshCheckbox = content.querySelector('#autoplay-refresh-toggle');
      if (autoplayRefreshCheckbox) {
        createSettingsCheckboxHandler('enableAutoplayRefresh',
          startAutoplayRefreshMonitor,
          () => {
            stopAutoplayRefreshMonitor();
            if (!config.enableLagRefresh) cancelSafeReload();
          }
        )(autoplayRefreshCheckbox);
      }

      const autoplayRefreshMinutesInput = content.querySelector('#autoplay-refresh-minutes');
      if (autoplayRefreshMinutesInput) {
        autoplayRefreshMinutesInput.value = config.autoplayRefreshMinutes;

        // 'change' (not 'input'): commit once typing is done, and show the clamped value.
        autoplayRefreshMinutesInput.addEventListener('change', () => {
          const minutes = Math.max(1, Math.min(120, parseInt(autoplayRefreshMinutesInput.value, 10) || 30));
          autoplayRefreshMinutesInput.value = minutes;
          config.autoplayRefreshMinutes = minutes;
          saveConfig();
          if (config.enableAutoplayRefresh) {
            stopAutoplayRefreshMonitor();
            startAutoplayRefreshMonitor();
          }
        });
      }

      const lagRefreshCheckbox = content.querySelector('#lag-refresh-toggle');
      if (lagRefreshCheckbox) {
        createSettingsCheckboxHandler('enableLagRefresh',
          startLagRefreshMonitor,
          () => {
            stopLagRefreshMonitor();
            if (!config.enableAutoplayRefresh) cancelSafeReload();
          }
        )(lagRefreshCheckbox);
      }
      const lagRefreshMinutesInput = content.querySelector('#lag-refresh-minutes');
      if (lagRefreshMinutesInput) {
        lagRefreshMinutesInput.value = config.lagRefreshMinutes;
        // The monitor reads config on every sample, so no restart is needed.
        lagRefreshMinutesInput.addEventListener('change', () => {
          const minutes = Math.max(1, Math.min(30, parseInt(lagRefreshMinutesInput.value, 10) || 2));
          lagRefreshMinutesInput.value = minutes;
          config.lagRefreshMinutes = minutes;
          saveConfig();
        });
      }

      const persistAutomatorAutoRefillCheckbox = content.querySelector('#persist-automator-autorefill-toggle');
      if (persistAutomatorAutoRefillCheckbox) {
        // State lives in Bestiary Automator's own config, not ours.
        persistAutomatorAutoRefillCheckbox.checked = !!getAutomatorConfigFromStorage().persistAutoRefillOnRefresh;
        persistAutomatorAutoRefillCheckbox.addEventListener('change', () => {
          setAutomatorConfigValue('persistAutoRefillOnRefresh', persistAutomatorAutoRefillCheckbox.checked);
        });
      }

      const persistPowerSavingModeCheckbox = content.querySelector('#persist-power-saving-mode-toggle');
      if (persistPowerSavingModeCheckbox) {
        bindExclusiveSettingsCheckbox({
          checkbox: persistPowerSavingModeCheckbox,
          content,
          isLocked: () => !!config.hidePowerSavingMode,
          getLockedChecked: () => false,
          getUnlockedChecked: () => !!config.persistPowerSavingMode,
          getLockMessage: () => t('mods.betterUI.persistPowerSavingModeHideLock'),
          getUnlockedTitle: () => t('mods.betterUI.persistPowerSavingModeWarning'),
          onUnlockedChange: (checked) => {
            config.persistPowerSavingMode = checked;
            if (config.persistPowerSavingMode) {
              // Session gating keeps the live box off while idle — enabling Persistent
              // Powersaver means the user wants it on during fights, not "remember unchecked".
              config.powerSavingModeEnabled = true;
            }
            saveConfig();
            applyAutoplaySessionCheckboxFeatures();
          },
        });
      }

      const automatorApiStaminaRefillCheckbox = content.querySelector('#automator-api-stamina-refill-toggle');
      if (automatorApiStaminaRefillCheckbox) {
        bindExclusiveSettingsCheckbox({
          checkbox: automatorApiStaminaRefillCheckbox,
          content,
          isLocked: isAutomatorThresholdsEnabled,
          getLockedChecked: () => true,
          getUnlockedChecked: () => !!getAutomatorConfigFromStorage().useApiForStaminaRefill,
          getLockMessage: () => t('mods.betterUI.useApiForStaminaRefillThresholdsLock'),
          getUnlockedTitle: () => t('mods.betterUI.useApiForStaminaRefillWarning'),
          onUnlockedChange: (newValue) => setAutomatorConfigValue('useApiForStaminaRefill', newValue),
        });
      }
      
      const disableAutoReloadCheckbox = content.querySelector('#disable-auto-reload-toggle');
      if (disableAutoReloadCheckbox) {
        createSettingsCheckboxHandler('disableAutoReload')(disableAutoReloadCheckbox);
      }
      
      const muteAllGameSoundsCheckbox = content.querySelector('#mute-all-game-sounds-toggle');
      if (muteAllGameSoundsCheckbox) {
        createSettingsCheckboxHandler('muteAllGameSounds', enableMuteAllGameSounds, disableMuteAllGameSounds)(muteAllGameSoundsCheckbox);
      }

      const disableQuestHelpersCheckbox = content.querySelector('#disable-quest-helpers-toggle');
      if (disableQuestHelpersCheckbox) {
        const notifyQuestHelpers = () => notifyQuestHelpersChanged(config.disableQuestHelpers);
        createSettingsCheckboxHandler('disableQuestHelpers', notifyQuestHelpers, notifyQuestHelpers)(disableQuestHelpersCheckbox);
      }

      const resetAllQuestsBtn = content.querySelector('#reset-all-quests-btn');
      const resetAllQuestsStatus = content.querySelector('#reset-all-quests-status');
      if (resetAllQuestsBtn) {
        applyAdvancedActionButtonStyle(resetAllQuestsBtn, { variant: 'red' });

        resetAllQuestsBtn.addEventListener('click', async () => {
          if (!isQuestsModEnabled() || typeof window.resetAllQuests !== 'function') {
            if (resetAllQuestsStatus) {
              resetAllQuestsStatus.textContent = t('mods.betterUI.resetAllQuestsUnavailable');
            }
            return;
          }

          const confirmed = await confirmInSettingsModal(resetAllQuestsBtn, {
            text: t('mods.betterUI.resetAllQuestsWarning'),
            confirmLabel: t('mods.betterUI.resetAllQuests')
          });
          if (!confirmed) return;

          resetAllQuestsBtn.disabled = true;
          if (resetAllQuestsStatus) {
            resetAllQuestsStatus.textContent = t('mods.betterUI.resetAllQuestsRunning');
            resetAllQuestsStatus.style.color = '#9aa5b5';
          }

          try {
            await window.resetAllQuests();
            if (resetAllQuestsStatus) {
              resetAllQuestsStatus.textContent = t('mods.betterUI.resetAllQuestsSuccess');
              resetAllQuestsStatus.style.color = '#7dcea0';
            }
            createToast({
              message: `<span class="text-valid">${window.BANativeIcon.html('yes', 14)} ${t('mods.betterUI.resetAllQuestsSuccess')}</span>`,
              type: 'success',
              duration: 3000
            });
          } catch (error) {
            console.error('[Mod Settings] Failed to reset all quests:', error);
            if (resetAllQuestsStatus) {
              resetAllQuestsStatus.textContent = t('mods.betterUI.resetAllQuestsFailed');
              resetAllQuestsStatus.style.color = '#dc3545';
            }
            createToast({
              message: `<span class="text-invalid">${window.BANativeIcon.html('no', 14)} ${t('mods.betterUI.resetAllQuestsFailed')}</span>`,
              type: 'error',
              duration: 3000
            });
          } finally {
            resetAllQuestsBtn.disabled = false;
            updateOtModsSettingsAvailability();
          }
        });
      }
      updateOtModsSettingsAvailability();
      
      const runTrackerCheckbox = content.querySelector('#run-tracker-toggle');
      if (runTrackerCheckbox) {
        // Checkbox is reversed: checked = disabled, unchecked = enabled
        // Default to enabled (false = not disabled) if not set
        runTrackerCheckbox.checked = config.enableRunTracker === false;
        
        runTrackerCheckbox.addEventListener('change', async () => {
          // Checked means disabled, so enableRunTracker should be false
          const disabled = runTrackerCheckbox.checked;
          config.enableRunTracker = !disabled;
          saveConfig();

          if (!window.RunTrackerAPI) {
            console.warn('[Mod Settings] RunTracker API not available');
            return;
          }
          try {
            if (disabled) {
              await window.RunTrackerAPI.disable();
            } else {
              await window.RunTrackerAPI.enable();
            }
            console.log(`[Mod Settings] Run Tracker ${disabled ? 'disabled' : 'enabled'}`);
          } catch (error) {
            // The tracker did not change state: put the checkbox and saved setting back.
            console.error('[Mod Settings] Run Tracker toggle failed:', error);
            runTrackerCheckbox.checked = !disabled;
            config.enableRunTracker = disabled;
            saveConfig();
          }
        });
      }

      const alwaysNavigateMaxFloorCheckbox = content.querySelector('#always-navigate-max-floor-toggle');
      if (alwaysNavigateMaxFloorCheckbox) {
        const syncMaxFloorNavigation = () => {
          if (config.alwaysNavigateMaxFloor || config.showLastVisitedMapButton) {
            installReplayFloorGuardHook();
            subscribeToMapChanges();
          } else {
            unsubscribeFromMapChanges();
          }
          if (config.alwaysNavigateMaxFloor) {
            applyBestCompletedFloorForCurrentMap('settings-toggle');
          }
        };
        createSettingsCheckboxHandler('alwaysNavigateMaxFloor', syncMaxFloorNavigation, syncMaxFloorNavigation)(alwaysNavigateMaxFloorCheckbox);
      }

      const enableEasterEggsCheckbox = content.querySelector('#enable-easter-eggs-toggle');
      if (enableEasterEggsCheckbox) {
        createSettingsCheckboxHandler('enableEasterEggs', startEasterEggWatcher, stopEasterEggWatcher)(enableEasterEggsCheckbox);
      }

      
      // Firebase Best Runs Upload handlers
      const syncAutoUploadMonitor = () => {
        if (config.enableFirebaseRunsUpload && config.autoUploadRuns) startAutoUploadMonitor();
        else stopAutoUploadMonitor();
      };
      const firebaseRunsUploadToggle = content.querySelector('#firebase-runs-upload-toggle');
      if (firebaseRunsUploadToggle) {
        createSettingsCheckboxHandler('enableFirebaseRunsUpload', syncAutoUploadMonitor, syncAutoUploadMonitor)(firebaseRunsUploadToggle);
      }
      const autoUploadRunsToggle = content.querySelector('#auto-upload-runs-toggle');
      if (autoUploadRunsToggle) {
        createSettingsCheckboxHandler('autoUploadRuns', syncAutoUploadMonitor, syncAutoUploadMonitor)(autoUploadRunsToggle);
      }

      initFirebaseUploadRegionToggles(content);
      initRunsSiteSettings(content);
      const runsSiteSaveBtn = content.querySelector('#runs-site-save-btn');
      if (runsSiteSaveBtn) applyAdvancedActionButtonStyle(runsSiteSaveBtn, { variant: 'blue' });
      
      const firebaseRunsPasswordInput = content.querySelector('#firebase-runs-password');
      const uploadRunsBtn = content.querySelector('#upload-runs-btn');
      if (uploadRunsBtn) applyAdvancedActionButtonStyle(uploadRunsBtn, { variant: 'blue' });
      const downloadRunsBtn = content.querySelector('#download-runs-btn');
      if (downloadRunsBtn) applyAdvancedActionButtonStyle(downloadRunsBtn, { variant: 'green' });
      const deleteRunsBtn = content.querySelector('#delete-runs-btn');
      if (deleteRunsBtn) applyAdvancedActionButtonStyle(deleteRunsBtn, { variant: 'red' });
      const statusDiv = content.querySelector('#firebase-runs-status');
      
      // Function to update upload button and checkbox states
      const updateUploadButtonState = () => {
        if (!isRunTrackerModEnabled()) {
          updateFirebaseRunsSettingsAvailability();
          return;
        }

        const hasPassword = config.firebaseRunsPassword && config.firebaseRunsPassword.length >= 5;

        // Make the missing password obvious: amber input + hint until one is saved
        const passwordHint = content.querySelector('#firebase-runs-password-hint');
        if (passwordHint) passwordHint.style.display = hasPassword ? 'none' : 'block';
        if (firebaseRunsPasswordInput) {
          firebaseRunsPasswordInput.style.border = hasPassword ? '1px solid #555' : '2px solid #ffaa00';
          firebaseRunsPasswordInput.style.boxShadow = hasPassword ? 'none' : '0 0 6px rgba(255, 170, 0, 0.5)';
        }

        if (uploadRunsBtn) {
          uploadRunsBtn.disabled = !hasPassword;
          uploadRunsBtn.style.opacity = hasPassword ? '1' : '0.5';
          uploadRunsBtn.style.cursor = hasPassword ? 'pointer' : 'not-allowed';
          uploadRunsBtn.style.filter = 'none';
          uploadRunsBtn.title = hasPassword ? '' : t('mods.betterUI.firebaseRunsPasswordRequiredTooltip');
        }
        
        // Both toggles need a saved password; drop them back to off when it is gone
        [[firebaseRunsUploadToggle, 'enableFirebaseRunsUpload'], [autoUploadRunsToggle, 'autoUploadRuns']].forEach(([toggle, configKey]) => {
          if (!toggle) return;
          toggle.disabled = !hasPassword;
          const label = toggle.closest('label');
          if (label) {
            label.style.opacity = hasPassword ? '1' : '0.5';
            label.style.cursor = hasPassword ? 'pointer' : 'not-allowed';
          }
          if (!hasPassword && toggle.checked) {
            toggle.checked = false;
            config[configKey] = false;
            saveConfig();
            stopAutoUploadMonitor();
          }
        });

        const regionSection = content.querySelector('#firebase-upload-regions-section');
        const regionPanel = content.querySelector('#firebase-upload-regions-panel');
        const regionHeader = content.querySelector('#firebase-upload-regions-header');
        const regionToggles = content.querySelectorAll('.firebase-upload-region-toggle');
        if (regionSection) {
          regionSection.style.opacity = hasPassword ? '1' : '0.5';
        }
        if (regionPanel) {
          regionPanel.style.pointerEvents = hasPassword ? 'auto' : 'none';
        }
        if (regionHeader) {
          regionHeader.style.pointerEvents = 'auto';
          regionHeader.style.cursor = 'pointer';
        }
        regionToggles.forEach((toggle) => {
          toggle.disabled = !hasPassword;
        });
      };
      modSettingsFirebaseUploadStateUpdater = updateUploadButtonState;
      
      if (firebaseRunsPasswordInput) {
        // Don't show the actual password, but show if one is set
        if (config.firebaseRunsPassword) {
          firebaseRunsPasswordInput.placeholder = t('mods.betterUI.firebaseRunsPasswordSetPlaceholder');
        } else {
          firebaseRunsPasswordInput.placeholder = t('mods.betterUI.firebaseRunsPasswordPlaceholder');
        }
        
        // Track if password was just saved to prevent double-saving on blur
        let passwordJustSaved = false;
        
        // Function to save password with validation
        const savePassword = () => {
          // Skip if we just saved (prevents double-saving when Enter triggers blur)
          if (passwordJustSaved) {
            passwordJustSaved = false;
            return;
          }
          
          const password = firebaseRunsPasswordInput.value.trim();
          
          // Don't save if password is empty (user just clicked away without entering anything)
          if (!password) {
            return;
          }
          
          // Validate password length
          if (password.length < 5) {
            updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsPasswordMinLength'), '#dc3545');
            firebaseRunsPasswordInput.focus();
            return;
          }
          
          if (password.length > 20) {
            updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsPasswordMaxLength'), '#dc3545');
            firebaseRunsPasswordInput.focus();
            return;
          }
          
          // Check if password is changing (not first time setting)
          const passwordChanged = config.firebaseRunsPassword && config.firebaseRunsPassword !== password;
          
          // Password is valid, save it
          config.firebaseRunsPassword = password;
          saveConfig();
          firebaseRunsPasswordInput.placeholder = t('mods.betterUI.firebaseRunsPasswordSetPlaceholder');
          firebaseRunsPasswordInput.value = '';
          
          // Update upload button state
          updateUploadButtonState();
          
          // If password changed and upload is enabled, re-upload to Firebase with new password
          if (passwordChanged && config.enableFirebaseRunsUpload) {
            updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsPasswordChanged'), '#7f8fa4');
            
            // Re-upload with new password
            uploadBestRuns({ forceFull: true }).then(result => {
              if (result.success) {
                const date = formatEUDateTime(config.lastFirebaseRunsUpload);
                updateFirebaseStatus(statusDiv, tReplace('mods.betterUI.firebaseRunsPasswordChangedReuploaded', { date }), '#4ade80');
              } else {
                updateFirebaseStatus(statusDiv, tReplace('mods.betterUI.firebaseRunsPasswordSavedReuploadFailed', { error: result.error || t('mods.betterUI.firebaseRunsUploadFailed') }), '#ffaa00');
              }
            }).catch(error => {
              console.error('[Mod Settings] Error re-uploading after password change:', error);
              updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsPasswordSavedReuploadFailedUnknown'), '#ffaa00');
            });
          } else {
            // Clear status or show success
            updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsPasswordSaved'), '#4ade80');
            scheduleTimeout(() => {
              if (statusDiv && statusDiv.textContent === t('mods.betterUI.firebaseRunsPasswordSaved')) {
                statusDiv.textContent = '';
              }
            }, 2000);
          }
          
          console.log('[Mod Settings] Firebase runs password updated' + (passwordChanged ? ' (password changed, re-uploading)' : ''));
        };
        
        // Save on blur
        firebaseRunsPasswordInput.addEventListener('blur', savePassword);
        
        // Save on Enter key press
        firebaseRunsPasswordInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            passwordJustSaved = true; // Mark that we're about to save
            savePassword();
            firebaseRunsPasswordInput.blur(); // Remove focus after saving
          }
        });
      }
      
      // Initialize upload button state
      updateUploadButtonState();
      
      // uploadRunsBtn is already defined above, just add the click handler
      if (uploadRunsBtn) {
        uploadRunsBtn.addEventListener('click', async (e) => {
          e.preventDefault();
          e.stopPropagation();
          
          // Double-check password before uploading
          if (!config.firebaseRunsPassword || config.firebaseRunsPassword.length < 5) {
            updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsPasswordNotSet'), '#dc3545');
            return;
          }
          
          updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsUploading'), '#7f8fa4');
          
          try {
            const result = await uploadBestRuns({ forceFull: true });
            if (result.success) {
              const date = formatEUDateTime(config.lastFirebaseRunsUpload);
              updateFirebaseStatus(statusDiv, tReplace('mods.betterUI.firebaseRunsLastUploaded', { date }), '#4ade80');
            } else {
              updateFirebaseStatus(statusDiv, tReplace('common.errorDetail', { error: result.error || t('mods.betterUI.firebaseRunsUploadFailed') }), '#dc3545');
            }
          } catch (error) {
            console.error('[Mod Settings] Firebase runs upload failed:', error);
            updateFirebaseStatus(statusDiv, tReplace('common.errorDetail', { error: error?.message || t('mods.betterUI.firebaseRunsUploadFailed') }), '#dc3545');
          }
        });
      }
      
      // downloadRunsBtn is already defined above, just add the click handler
      if (downloadRunsBtn) {
        downloadRunsBtn.addEventListener('click', async (e) => {
          e.preventDefault();
          e.stopPropagation();
          
          // Ask for the source; the Firebase choice needs "PlayerName:Password" in the field first.
          const { choice: source, text: input } = await askInSettingsModal(downloadRunsBtn, {
            text: t('mods.betterUI.firebaseRunsDownloadFromFirebase'),
            input: { placeholder: t('mods.betterUI.firebaseRunsEnterPlayerPassword') },
            buttons: [
              { value: 'firebase', label: t('mods.betterUI.firebaseRunsDownloadFirebaseButton'), tone: 'primary', needsInput: true },
              { value: 'local', label: t('mods.betterUI.firebaseRunsDownloadLocalButton'), tone: 'primary' }
            ]
          });
          if (!source) {
            updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsDownloadCancelled'), '#7f8fa4');
            return;
          }

          try {
            let playerName = null;
            let password = null;
            if (source === 'firebase') {
              // Parse input (format: PlayerName:Password)
              const parts = input.split(':');
              if (parts.length !== 2) {
                updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsInvalidFormat'), '#dc3545');
                return;
              }
              playerName = parts[0].trim();
              password = parts[1].trim();
              if (!playerName || !password) {
                updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsPlayerPasswordRequired'), '#dc3545');
                return;
              }
              updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsDownloadingFromFirebase'), '#7f8fa4');
            } else {
              updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsDownloadingLocal'), '#7f8fa4');
            }
            
            const result = await downloadRunsAsTxt(playerName, password, source);
            if (result.success) {
              updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsDownloadedSuccessfully'), '#4ade80');
            } else {
              updateFirebaseStatus(statusDiv, tReplace('common.errorDetail', { error: result.error || t('mods.betterUI.firebaseRunsDownloadFailed') }), '#dc3545');
            }
          } catch (error) {
            console.error('[Mod Settings] Firebase runs download failed:', error);
            updateFirebaseStatus(statusDiv, tReplace('common.errorDetail', { error: error?.message || t('mods.betterUI.firebaseRunsDownloadFailed') }), '#dc3545');
          }
        });
      }
      
      // deleteRunsBtn is already defined above, just add the click handler
      if (deleteRunsBtn) {
        deleteRunsBtn.addEventListener('click', async (e) => {
          e.preventDefault();
          e.stopPropagation();
          
          const playerName = getCurrentPlayerName();
          if (!playerName) {
            updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsPlayerNameNotFound'), '#dc3545');
            return;
          }
          
          const confirmed = await confirmInSettingsModal(deleteRunsBtn, {
            text: t('mods.betterUI.firebaseRunsDeleteConfirm'),
            confirmLabel: t('common.delete')
          });
          if (!confirmed) return;
          
          updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsDeleting'), '#7f8fa4');
          
          try {
            const success = await deleteRunsFromFirebase(playerName);
            if (!success) {
              updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsDeleteFailed'), '#dc3545');
              return;
            }
            // Clear last upload time, switch uploads off and forget the password
            config.lastFirebaseRunsUpload = null;
            config.enableFirebaseRunsUpload = false;
            config.autoUploadRuns = false;
            config.firebaseRunsPassword = '';
            saveConfig();
            stopAutoUploadMonitor();
            
            if (firebaseRunsUploadToggle) firebaseRunsUploadToggle.checked = false;
            if (autoUploadRunsToggle) autoUploadRunsToggle.checked = false;
            if (firebaseRunsPasswordInput) {
              firebaseRunsPasswordInput.placeholder = t('mods.betterUI.firebaseRunsPasswordPlaceholder');
              firebaseRunsPasswordInput.value = '';
            }
            updateUploadButtonState();
            
            updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsDeletedSuccessfully'), '#4ade80');
          } catch (error) {
            console.error('[Mod Settings] Firebase runs delete failed:', error);
            updateFirebaseStatus(statusDiv, t('mods.betterUI.firebaseRunsDeleteFailed'), '#dc3545');
          }
        });
      }
      
      // Update status on load
      if (statusDiv && config.lastFirebaseRunsUpload) {
        const date = formatEUDateTime(config.lastFirebaseRunsUpload);
        updateFirebaseStatus(statusDiv, tReplace('mods.betterUI.firebaseRunsLastUploaded', { date }), '#4ade80');
      }

      const guildSkillAdminSection = content.querySelector('#guild-skill-admin-section');
      const guildSkillResetBtn = content.querySelector('#guild-skill-reset-btn');
      const guildSkillResetStatus = content.querySelector('#guild-skill-reset-status');
      const showGuildSkillAdminTools = async () => {
        if (!guildSkillAdminSection) return;
        let allowed = false;
        if (typeof window.Guilds?.canRunGuildAdminToolsAsync === 'function') {
          allowed = await window.Guilds.canRunGuildAdminToolsAsync();
        } else if (typeof window.Guilds?.canRunGuildAdminTools === 'function') {
          allowed = window.Guilds.canRunGuildAdminTools();
        }
        guildSkillAdminSection.style.display = allowed ? 'block' : 'none';
      };
      showGuildSkillAdminTools().catch(() => {});
      if (guildSkillResetBtn) applyAdvancedActionButtonStyle(guildSkillResetBtn, { variant: 'red' });
      if (guildSkillResetBtn) {
        guildSkillResetBtn.addEventListener('click', async (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!window.Guilds || typeof window.Guilds.runGlobalSkillResetIfAllowed !== 'function') {
            if (guildSkillResetStatus) guildSkillResetStatus.textContent = 'Guilds mod not loaded.';
            return;
          }
          const label = 'DELETE player-skills and player-equipment for ALL players';
          const confirmed = await confirmInSettingsModal(guildSkillResetBtn, {
            text: `${label}?\n\nThis cannot be undone. Type RESET to confirm.`,
            confirmLabel: 'Delete',
            input: { placeholder: 'RESET', match: 'RESET' }
          });
          if (!confirmed) {
            if (guildSkillResetStatus) guildSkillResetStatus.textContent = 'Cancelled.';
            return;
          }
          guildSkillResetBtn.disabled = true;
          if (guildSkillResetStatus) guildSkillResetStatus.textContent = 'Running global reset...';
          try {
            const result = await window.Guilds.runGlobalSkillResetIfAllowed();
            if (guildSkillResetStatus) {
              guildSkillResetStatus.textContent = result.error
                ? `Reset failed: ${result.error}`
                : `Reset OK (${result.deleted}/2 Firebase trees deleted). Reload the game.`;
            }
          } catch (err) {
            if (guildSkillResetStatus) guildSkillResetStatus.textContent = `Reset error: ${err.message}`;
          } finally {
            guildSkillResetBtn.disabled = false;
          }
        });
      }

      const challengesAdminSection = content.querySelector('#challenges-admin-section');
      const challengesClearSoloBtn = content.querySelector('#challenges-clear-solo-btn');
      const challengesClearMultiplayerBtn = content.querySelector('#challenges-clear-multiplayer-btn');
      const challengesAdminStatus = content.querySelector('#challenges-admin-status');
      const showChallengesAdminTools = async () => {
        if (!challengesAdminSection) return;
        let allowed = false;
        if (typeof window.Challenges?.canRunChallengesAdminToolsAsync === 'function') {
          allowed = await window.Challenges.canRunChallengesAdminToolsAsync();
        } else if (typeof window.Challenges?.canRunChallengesAdminTools === 'function') {
          allowed = window.Challenges.canRunChallengesAdminTools();
        }
        challengesAdminSection.style.display = allowed ? 'block' : 'none';
      };
      showChallengesAdminTools().catch(() => {});
      if (challengesClearSoloBtn) applyAdvancedActionButtonStyle(challengesClearSoloBtn, { variant: 'red' });
      if (challengesClearMultiplayerBtn) applyAdvancedActionButtonStyle(challengesClearMultiplayerBtn, { variant: 'red' });
      const runChallengesAdminClear = async (btn, label, runFn, successTotal) => {
        if (!window.Challenges || typeof runFn !== 'function') {
          if (challengesAdminStatus) challengesAdminStatus.textContent = 'Challenges mod not loaded.';
          return;
        }
        const confirmed = await confirmInSettingsModal(btn, {
          text: `${label}?\n\nThis cannot be undone. Type RESET to confirm.`,
          confirmLabel: 'Delete',
          input: { placeholder: 'RESET', match: 'RESET' }
        });
        if (!confirmed) {
          if (challengesAdminStatus) challengesAdminStatus.textContent = 'Cancelled.';
          return;
        }
        btn.disabled = true;
        if (challengesAdminStatus) challengesAdminStatus.textContent = 'Running clear...';
        try {
          const result = await runFn.call(window.Challenges);
          if (challengesAdminStatus) {
            challengesAdminStatus.textContent = result.error
              ? `Clear failed: ${result.error}`
              : `Clear OK (${result.deleted}/${successTotal} Firebase trees deleted). Reload the game.`;
          }
        } catch (err) {
          if (challengesAdminStatus) challengesAdminStatus.textContent = `Clear error: ${err.message}`;
        } finally {
          btn.disabled = false;
        }
      };
      if (challengesClearSoloBtn) {
        challengesClearSoloBtn.addEventListener('click', async (e) => {
          e.preventDefault();
          e.stopPropagation();
          await runChallengesAdminClear(
            challengesClearSoloBtn,
            'DELETE the solo challenges global leaderboard for ALL players',
            window.Challenges?.runClearSoloRecordsIfAllowed,
            1
          );
        });
      }
      if (challengesClearMultiplayerBtn) {
        challengesClearMultiplayerBtn.addEventListener('click', async (e) => {
          e.preventDefault();
          e.stopPropagation();
          await runChallengesAdminClear(
            challengesClearMultiplayerBtn,
            'DELETE multiplayer queue, matches, player-match links, and ratings for ALL players',
            window.Challenges?.runClearMultiplayerRecordsIfAllowed,
            4
          );
        });
      }

      const bestRunsAdminSection = content.querySelector('#best-runs-admin-section');
      const bestRunsCleanupBtn = content.querySelector('#best-runs-cleanup-btn');
      const bestRunsAdminStatus = content.querySelector('#best-runs-admin-status');
      if (bestRunsAdminSection) {
        const adminName = getCurrentPlayerName();
        const adminApi = window.FirebaseAdminsAPI;
        if (adminName && typeof adminApi?.isPlayerAdminAsync === 'function') {
          adminApi.isPlayerAdminAsync(adminName).then((allowed) => {
            bestRunsAdminSection.style.display = allowed ? 'block' : 'none';
          }).catch(() => {});
        }
      }
      if (bestRunsCleanupBtn) {
        applyAdvancedActionButtonStyle(bestRunsCleanupBtn, { variant: 'red' });
        bestRunsCleanupBtn.addEventListener('click', async (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!await confirmInSettingsModal(bestRunsCleanupBtn, {
            text: 'Migrate and clean up best-runs data for ALL players?\n\nLegacy records are moved into their season and season metadata is rewritten. Maps are not deleted.',
            confirmLabel: 'Run cleanup'
          })) return;
          bestRunsCleanupBtn.disabled = true;
          if (bestRunsAdminStatus) bestRunsAdminStatus.textContent = 'Running cleanup...';
          try {
            const result = await adminCleanupAllBestRuns((done, total) => {
              if (bestRunsAdminStatus) bestRunsAdminStatus.textContent = `Running cleanup... ${done}/${total} players`;
            });
            if (bestRunsAdminStatus) {
              bestRunsAdminStatus.textContent = result.error
                ? `Cleanup failed: ${result.error}`
                : `Done: ${result.players} players, ${result.migrated} migrated, ${result.metadataCleaned} season records cleaned, ${result.failed} failed.`;
            }
          } catch (err) {
            if (bestRunsAdminStatus) bestRunsAdminStatus.textContent = `Cleanup error: ${err.message}`;
          } finally {
            bestRunsCleanupBtn.disabled = false;
          }
        });
      }

      // SuperMods Remote for everyone: pair a phone with a one-time code (engine: window.SuperModLink in content/client.js).
      const linkSection = content.querySelector('#remote-link-section');
      const link = window.SuperModLink;
      if (linkSection && link?.isAvailable()) {
        const el = (name) => content.querySelector('#remote-link-' + name);
        const onBox = el('on');
        const twoStepBox = el('two-step');
        const yesBtn = el('yes');
        const noBtn = el('no');
        let pairError = '';
        const renderLink = () => {
          const info = link.getInfo();
          onBox.checked = info.on;
          onBox.closest('div').style.display = info.phones.length ? '' : 'none'; // no phone: nothing to allow, and pairing switches it on
          twoStepBox.checked = info.twoStep;
          const live = info.phones.some((phone) => phone.connected);
          const key = pairError || (!info.phones.length ? 'remoteNoPhones' : !info.on ? 'remoteOff' : live ? 'remoteConnected'
            : { online: 'remoteReady', waiting: 'remoteOtherTab' }[info.status] || 'remoteConnecting');
          el('status').textContent = t('mods.betterUI.' + key);
          el('status').style.color = pairError ? '#ff6b6b' : live ? '#4ade80' : '#9aa5b5';
          el('phones').replaceChildren(...info.phones.map((phone) => {
            const row = document.createElement('div');
            row.style.cssText = 'display: flex; gap: 8px; align-items: center; margin-bottom: 8px; font-size: 12px; color: #ccc;';
            const label = document.createElement('span');
            label.style.cssText = 'flex: 1; min-width: 0; overflow-wrap: anywhere;';
            const used = phone.connected ? t('mods.betterUI.remoteConnected')
              : phone.lastUsed ? tReplace('mods.betterUI.remoteLastUsed', { date: new Date(phone.lastUsed).toLocaleString() }) : t('mods.betterUI.remoteNeverUsed');
            label.textContent = phone.name + ' - ' + used;
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.textContent = t('common.remove');
            applyAdvancedActionButtonStyle(remove, { variant: 'red' });
            remove.addEventListener('click', () => link.removePhone(phone.id));
            row.append(label, remove);
            return row;
          }));
          const pairing = info.pairing;
          el('pair').style.display = pairing || info.phones.length ? 'none' : ''; // one phone: remove it to pair another
          el('pairing').style.display = pairing ? '' : 'none';
          if (!pairing) return;
          el('pairing-text').textContent = pairing.request
            ? tReplace('mods.betterUI.remoteAsk', { name: pairing.request })
            : t('mods.betterUI.remoteEnterCode') + ' ' + pairing.link.split('#')[0].replace('https://', '');
          el('code').textContent = pairing.request ? '' : pairing.code;
          yesBtn.textContent = t('mods.betterUI.' + (pairing.request ? 'remoteAllow' : 'remoteCopyLink'));
          noBtn.textContent = t('mods.betterUI.' + (pairing.request ? 'remoteDeny' : 'remoteCancel'));
        };
        applyAdvancedActionButtonStyle(el('pair'), { variant: 'green' });
        applyAdvancedActionButtonStyle(yesBtn, { variant: 'green' });
        applyAdvancedActionButtonStyle(noBtn, { variant: 'red' });
        onBox.addEventListener('change', () => link.setOn(onBox.checked));
        twoStepBox.addEventListener('change', () => link.setTwoStep(twoStepBox.checked));
        el('pair').addEventListener('click', () => {
          pairError = '';
          link.startPairing().catch((error) => {
            if (error.message !== 'max-phones') console.error('[SuperMods Remote] Pairing could not start:', error);
            pairError = error.message === 'max-phones' ? 'remoteTooMany' : 'remotePairFailed';
            link.cancelPairing('could not start');
            renderLink();
          });
        });
        yesBtn.addEventListener('click', async () => {
          const pairing = link.getInfo().pairing;
          if (pairing?.request) { link.answerPairing(true).catch((error) => console.error('[SuperMods Remote] Pairing failed:', error)); return; }
          if (!pairing?.link) return;
          try {
            await navigator.clipboard.writeText(pairing.link);
            yesBtn.textContent = t('mods.betterUI.remoteCopied');
          } catch (_) { /* no clipboard access: the code is still on screen */ }
        });
        noBtn.addEventListener('click', () => (link.getInfo().pairing?.request ? link.answerPairing(false) : link.cancelPairing()));
        const stopLinkUpdates = link.onChange(renderLink);
        // Closing the settings also ends an open pairing: nobody could press Allow any more.
        modSettingsModalWatchCleanups.push(() => { stopLinkUpdates(); link.cancelPairing('settings closed'); });
        linkSection.style.display = 'block';
        renderLink();
      }

      // Admin sign-in for chat moderation (window.SuperModRemote in content/client.js holds the token).
      const adminSignInSection = content.querySelector('#admin-signin-section');
      const adminSignIn = window.SuperModRemote;
      if (adminSignInSection && adminSignIn) {
        const signInForm = content.querySelector('#admin-signin-form');
        const signInEmail = content.querySelector('#admin-signin-email');
        const signInPassword = content.querySelector('#admin-signin-password');
        const signInBtn = content.querySelector('#admin-signin-btn');
        const signInStatus = content.querySelector('#admin-signin-status');
        const renderSignIn = (error = '') => {
          const signedIn = adminSignIn.isSignedIn();
          signInForm.style.display = signedIn ? 'none' : 'flex';
          signInBtn.textContent = signedIn ? 'Sign out' : 'Sign in';
          signInStatus.textContent = error || (signedIn ? 'Signed in' : 'Not signed in');
          signInStatus.style.color = error ? '#ff6b6b' : signedIn ? '#4ade80' : '#9aa5b5';
        };
        signInBtn.addEventListener('click', async (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (adminSignIn.isSignedIn()) { adminSignIn.signOut(); renderSignIn(); return; }
          signInBtn.disabled = true;
          try {
            await adminSignIn.signIn(signInEmail.value.trim(), signInPassword.value);
            renderSignIn();
          } catch (error) {
            renderSignIn('Sign-in failed: ' + error.message);
          } finally {
            signInPassword.value = '';
            signInBtn.disabled = false;
          }
        });
        [signInEmail, signInPassword].forEach((input) => input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); signInBtn.click(); } }));
        applyAdvancedActionButtonStyle(signInBtn, { fullWidth: true });
        renderSignIn();
        const adminName = getCurrentPlayerName();
        const adminApi = window.FirebaseAdminsAPI;
        if (adminName && typeof adminApi?.isPlayerAdminAsync === 'function') {
          adminApi.isPlayerAdminAsync(adminName).then((allowed) => {
            if (allowed) adminSignInSection.style.display = 'block';
          }).catch(() => {});
        }
      }

      const perfOverlayCheckbox = content.querySelector('#perf-overlay-toggle');
      if (perfOverlayCheckbox) {
        createSettingsCheckboxHandler('showPerfOverlay', startPerfOverlay, stopPerfOverlay)(perfOverlayCheckbox);
      }

      // Extras (moved from the popup): these write the same page-side flags the
      // popup used to inject, so they work regardless of which tab is focused.
      const bindPageFlagCheckbox = (selector, storageKey, windowKey, action, isEnabled, onChange) => {
        const checkbox = content.querySelector(selector);
        if (!checkbox) return;
        try {
          checkbox.checked = isEnabled(localStorage.getItem(storageKey));
        } catch (_) {}
        checkbox.addEventListener('change', () => {
          const enabled = checkbox.checked;
          try {
            localStorage.setItem(storageKey, String(enabled));
          } catch (_) {}
          window[windowKey] = enabled;
          window.postMessage({ from: 'BESTIARY_EXTENSION', action, enabled }, '*');
          onChange?.(enabled);
        });
      };
      // Apply Outfiter live and verify it; if that cannot be confirmed, show the refresh warning.
      const outfiterWarning = content.querySelector('#outfiter-refresh-warning');
      bindPageFlagCheckbox('#outfiter-toggle', 'outfiter-enabled', 'OUTFITER_ENABLED', 'updateOutfiterMode', (v) => v === 'true', (enabled) => {
        if (!outfiterWarning) return;
        let applied = false;
        try {
          applied = window.Outfiter?.setEnabled?.(enabled) === true;
        } catch (error) {
          console.error('[Mod Settings] Outfiter live toggle failed:', error);
        }
        console.log('[Mod Settings] Outfiter live toggle:', { enabled, applied, outfiterLoaded: !!window.Outfiter?.setEnabled });
        outfiterWarning.hidden = applied;
      });
      // The welcome page is on unless explicitly disabled.
      bindPageFlagCheckbox('#welcome-page-toggle', 'welcome-enabled', 'WELCOME_ENABLED', 'updateWelcomeMode', (v) => v !== 'false');

      // Hunt Analyzer settings
      bindHuntAnalyzerCheckbox(content.querySelector('#hunt-analyzer-persist-toggle'), {
        settingsKey: 'persistData',
        defaultChecked: false,
        // Turning persistence off deletes every saved session: ask first, restore the box on cancel.
        confirmChange: (newValue, checkbox) => newValue || confirmInSettingsModal(checkbox, {
          text: t('mods.betterUI.huntPersistOffConfirm'),
          confirmLabel: t('mods.betterUI.huntPersistOffConfirmButton')
        }),
        onAfterWrite: (newValue) => {
          if (newValue) return;
          // Direct removal covers the case where Hunt Analyzer has not loaded yet; the API call also clears IndexedDB.
          localStorage.removeItem('huntAnalyzerData');
          window.HuntAnalyzerAPI?.clearPersistedStorage?.().catch((err) => {
            console.warn('[Mod Settings] Could not clear Hunt Analyzer IndexedDB:', err);
          });
        }
      });

      bindHuntAnalyzerCheckbox(content.querySelector('#hunt-analyzer-creature-sell-value-toggle'), {
        settingsKey: 'includeCreatureSellValue',
        defaultChecked: true
      });

      bindHuntAnalyzerCheckbox(content.querySelector('#hunt-analyzer-dragon-plant-collect-toggle'), {
        settingsKey: 'includeDragonPlantCollect',
        defaultChecked: true
      });

      bindHuntAnalyzerCheckbox(content.querySelector('#hunt-analyzer-disenchant-value-toggle'), {
        settingsKey: 'includeDisenchantedEquipments',
        defaultChecked: true
      });

      bindHuntAnalyzerCheckbox(content.querySelector('#hunt-analyzer-show-rates-toggle'), {
        settingsKey: 'showDropRates',
        defaultChecked: true,
        // Redraw the loot/creature grids so the rate badges appear or disappear right away
        onAfterWrite: () => window.refreshHuntAnalyzerGrids?.()
      });
      
      const huntAnalyzerSortSelector = content.querySelector('#hunt-analyzer-sort-selector');
      if (huntAnalyzerSortSelector) {
        const savedSort = readHuntAnalyzerSettings().gridSortBy;
        huntAnalyzerSortSelector.value = ['rarity', 'default'].includes(savedSort) ? savedSort : 'quantity';
        huntAnalyzerSortSelector.addEventListener('change', () => {
          const newSort = huntAnalyzerSortSelector.value;
          updateHuntAnalyzerSettings((s) => { s.gridSortBy = newSort; });
          syncHuntAnalyzerRuntimeSetting('gridSortBy', newSort);
          window.refreshHuntAnalyzerGrids?.();
          console.log('[Mod Settings] Updated Hunt Analyzer gridSortBy:', newSort);
        });
      }

      // Hunt Analyzer visibility toggles
      const currentVisibility = readHuntAnalyzerSettings().visibility || {};
      content.querySelectorAll('.ha-visibility-toggle').forEach((toggle) => {
        const visKey = toggle.dataset.visKey;
        if (!visKey) return;
        toggle.checked = currentVisibility[visKey] !== false;
        toggle.addEventListener('change', () => setHuntAnalyzerVisibility(visKey, toggle.checked));
      });

      // Backup settings
      const showBackupInfo = (infoEl, text) => {
        infoEl.style.display = 'block';
        infoEl.textContent = text;
      };
      const exportRunDataCheckbox = content.querySelector('#export-run-data');
      const runDataInfo = content.querySelector('#run-data-info');
      if (exportRunDataCheckbox && runDataInfo) {
        // Set default from config
        exportRunDataCheckbox.checked = config.includeRunDataByDefault;
        
        // Save preference when changed
        exportRunDataCheckbox.addEventListener('change', () => {
          config.includeRunDataByDefault = exportRunDataCheckbox.checked;
          saveConfig();
        });
        
        const showRunDataInfo = (runData) => {
          const runStats = runData?.metadata;
          if (runStats?.totalRuns > 0) {
            const estimatedSizeKB = Math.round((runStats.totalRuns * 1115) / 1024);
            showBackupInfo(runDataInfo, tReplace('mods.betterUI.backupFoundRuns', {
              runs: runStats.totalRuns,
              maps: runStats.totalMaps,
              size: formatStorageSize(estimatedSizeKB)
            }));
          } else {
            showBackupInfo(runDataInfo, t('mods.betterUI.backupNoDataFound'));
          }
        };
        try {
          if (window.RunTrackerAPI) {
            showRunDataInfo(window.RunTrackerAPI.getAllRuns());
          } else if (window.browserAPI?.storage?.local) {
            window.browserAPI.storage.local.get('ba_local_runs', (result) => showRunDataInfo(result?.ba_local_runs));
          } else {
            showRunDataInfo(null);
          }
        } catch (e) {
          console.log('[Mod Settings] Could not check for Run Data:', e);
          showRunDataInfo(null);
        }
      }
      
      const exportHuntAnalyzerCheckbox = content.querySelector('#export-hunt-analyzer');
      const huntAnalyzerInfo = content.querySelector('#hunt-analyzer-info');
      if (exportHuntAnalyzerCheckbox && huntAnalyzerInfo) {
        // Set default from config
        exportHuntAnalyzerCheckbox.checked = config.includeHuntDataByDefault;
        
        // Save preference when changed
        exportHuntAnalyzerCheckbox.addEventListener('change', () => {
          config.includeHuntDataByDefault = exportHuntAnalyzerCheckbox.checked;
          saveConfig();
        });
        
        // Check for Hunt Analyzer data and update info
        try {
          const huntData = localStorage.getItem('huntAnalyzerData');
          if (!huntData) {
            showBackupInfo(huntAnalyzerInfo, t('mods.betterUI.backupNoDataFound'));
          } else {
            const parsed = JSON.parse(huntData);
            const storedSessions = parsed.sessions ? parsed.sessions.length : 0;
            const lifetimeBattles = Math.max(
              storedSessions,
              parsed.session?.count || 0,
              (parsed.totals?.wins || 0) + (parsed.totals?.losses || 0)
            );
            const hasTotals = parsed.totals && (
              parsed.totals.gold > 0 || parsed.totals.experience > 0 || parsed.totals.staminaSpent > 0
            );
            const hasTime = parsed.timeTracking?.accumulatedTimeMs > 0;
            if (lifetimeBattles > 0 || hasTotals || hasTime) {
              const estimatedSizeKB = Math.round(huntData.length / 1024);
              showBackupInfo(huntAnalyzerInfo, tReplace('mods.betterUI.backupFoundSessions', {
                sessions: lifetimeBattles,
                size: formatStorageSize(estimatedSizeKB)
              }));
            } else {
              showBackupInfo(huntAnalyzerInfo, t('mods.betterUI.backupNoSessionsFound'));
            }
          }
        } catch (e) {
          console.log('[Mod Settings] Could not check for Hunt Analyzer data:', e);
          showBackupInfo(huntAnalyzerInfo, t('mods.betterUI.backupNoDataFound'));
        }
      }
      
      const exportBtn = content.querySelector('#export-config-btn');
      if (exportBtn) {
        exportBtn.addEventListener('click', () => {
          exportConfiguration(modalRef);
        });
      }
      
      const importBtn = content.querySelector('#import-config-btn');
      if (importBtn) {
        importBtn.addEventListener('click', () => {
          importConfiguration(modalRef);
        });
      }
      
      const resetBtn = content.querySelector('#reset-all-settings-btn');
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          resetAllSettings(modalRef);
        });
      }

      syncModDependentSettingsAvailability();
    }
    
    // Attach event handlers to the initial content
    attachEventHandlers(content);
    
    // Store modal reference for button handlers
    let modalRef = null;
    
    // Create modal using the API
    modalRef = api.ui.components.createModal({
      title: t('mods.betterUI.settingsTitle'),
      width: modalDimensions.width,
      height: modalDimensions.height,
      content: content,
      buttons: [
        {
          text: t('common.close'),
          primary: true,
          closeOnClick: true,
          onClick: () => {
            console.log('[Mod Settings] Settings modal closed');
            teardownSettingsModal();
          }
        }
      ]
    });

    // Overlay dismiss only calls close() — wrap so teardown always runs.
    if (modalRef && typeof modalRef.close === 'function') {
      const nativeClose = modalRef.close.bind(modalRef);
      modalRef.close = () => {
        teardownSettingsModal();
        nativeClose();
      };
    }
    modSettingsModalInstance = modalRef;
    
    if (modalRef?.element) {
      modalRef.element.style.maxWidth = `${MODAL_CONFIG.maxWidth}px`;
      modalRef.element.style.overflow = 'hidden';
    }
    
    const modalLayoutElements = { content, mainContent, leftColumn, rightColumn };
    setupModSettingsModalResponsiveLayout(modalRef, modalLayoutElements);
    
    // Inject auto-save indicator into the modal footer
    scheduleTimeout(() => {
      const modalElement = document.querySelector('div[role="dialog"][data-state="open"]');
      if (modalElement) {
        const footer = modalElement.querySelector('.flex.justify-end.gap-2');
        if (footer) {
          // Create auto-save indicator
          const autoSaveIndicator = document.createElement('div');
          autoSaveIndicator.className = 'pixel-font-16 text-valid';
          autoSaveIndicator.style.cssText = `
            font-size: 11px;
            font-style: italic;
            margin-right: auto;
          `;
          autoSaveIndicator.textContent = t('common.settingsAutoSave');
          
          // Modify footer to use space-between layout
          footer.style.cssText = `
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 2px;
          `;
          
          // Insert auto-save indicator at the beginning
          footer.insertBefore(autoSaveIndicator, footer.firstChild);
        }
      }
    }, 100);
    
  } catch (error) {
    console.error('[Mod Settings] Error showing settings modal:', error);
  }
}

// Create settings button in header
function createSettingsButton() {
  addOrShowHeaderNavItem({
    selector: '.mod-settings-header-btn',
    label: 'Settings button',
    buildLi: () => {
      const li = document.createElement('li');
      li.className = 'hover:text-whiteExp';
      const btn = document.createElement('button');
      btn.textContent = t('mods.betterUI.settingsHeaderButton');
      btn.className = 'mod-settings-header-btn';
      btn.onclick = showSettingsModal;
      li.appendChild(btn);
      return li;
    },
    onReady: (li) => {
      uiState.settingsButton = li.querySelector('.mod-settings-header-btn');
      placeSettingsBeforeCyclopedia(li);
    }
  });
}

// Keep the Settings nav <li> immediately before Cyclopedia's nav <li>.
// Both are mod-appended foreign nodes that sit after the game's own React
// children, so reordering them relative to each other stays on the React-safe
// side of the rule in .claude/CLAUDE.md (never move a *native* child). If
// Cyclopedia hasn't injected its button yet it appends after us later, which is
// already the desired order.
function placeSettingsBeforeCyclopedia(li) {
  try {
    const ul = li?.parentElement;
    if (!ul) return;
    const cyclopediaLi = ul.querySelector('.cyclopedia-header-btn')?.closest('li');
    if (!cyclopediaLi || cyclopediaLi === li) return;
    // Only act when we're currently positioned after Cyclopedia.
    if (li.compareDocumentPosition(cyclopediaLi) & Node.DOCUMENT_POSITION_PRECEDING) {
      ul.insertBefore(li, cyclopediaLi);
    }
  } catch (err) {
    console.error('[Mod Settings] placeSettingsBeforeCyclopedia failed:', err);
  }
}
// 7. Rainbow Tiers Functions
// =======================

// Apply data attributes to elements for styling
function applyDataAttributes(elements, prefix, colorKey, extraAttributes = {}) {
  Object.entries(elements).forEach(([key, element]) => {
    if (!element) return;
    
    element.setAttribute(`data-${prefix}`, 'true');
    element.setAttribute(`data-${prefix}-color`, colorKey);
    
    // Apply any extra attributes specific to this element
    if (extraAttributes[key]) {
      Object.entries(extraAttributes[key]).forEach(([attr, value]) => {
        element.setAttribute(attr, value);
      });
    }
  });
}

// Generic styling helper to reduce duplication
function applySpecialStyling(options) {
  const {
    name,
    configColorKey,
    getEligibleFn,
    applyStylingFn,
    injectCSSFn,
    removeFn
  } = options;
  
  try {
    removeFn();
    const visibleCreatures = getVisibleCreatures();
    const eligible = getEligibleFn(visibleCreatures);
    const colorKey = config[configColorKey];
    const colorOption = COLOR_OPTIONS[colorKey] || COLOR_OPTIONS.prismatic;
    
    eligible.forEach(item => applyStylingFn(item, colorKey));
    injectCSSFn(colorOption, colorKey);
  } catch (error) {
    console.error(`[Mod Settings] Error applying ${name}:`, error);
  }
}

function reapplyCreatureCosmeticPriority() {
  if (isBlockedByAnalysisMods()) return;
  removeMaxCreatures();
  removeMaxShinies();
  removeSealedCreatures();
  if (config.enableMaxCreatures) applyMaxCreatures();
  if (config.enableMaxShinies) applyMaxShinies();
  if (config.enableSealed) applySealedCreatures();
  notifyBetterUICreatureCosmeticsChanged();
}

function ensureMaxCreaturesCSS(colorOption, colorKey) {
  upsertFeatureStyle({
    idPrefix: 'max-creatures',
    colorKey,
    cssText: generateMaxCreaturesCSS(colorOption, colorKey)
  });
}

function ensureMaxShiniesCSS(colorOption, colorKey) {
  upsertFeatureStyle({
    idPrefix: 'max-shinies',
    colorKey,
    cssText: generateMaxShiniesCSS(colorOption, colorKey)
  });
}

function ensureSealedCreaturesCSS(colorOption, colorKey) {
  upsertFeatureStyle({
    idPrefix: 'sealed-creatures',
    colorKey,
    cssText: generateSealedCreaturesCSS(colorOption, colorKey)
  });
}

function removeCreatureCosmeticsInRoot(root) {
  if (!root) return;
  clearCreatureCosmeticsCheckedMarks(root);

  root.querySelectorAll('img[data-max-creatures="true"]').forEach((starImg) => {
    starImg.removeAttribute('data-max-creatures');
    starImg.removeAttribute('data-max-creatures-color');
  });
  root.querySelectorAll(
    '.has-rarity[data-max-creatures="true"], .rarity-shiny[data-max-creatures="true"], .rarity-hundo[data-max-creatures="true"], .rarity-awaken[data-max-creatures="true"]'
  ).forEach((rarityDiv) => {
    if (rarityDiv.classList.contains('has-rarity')) {
      rarityDiv.setAttribute('data-rarity', '5');
    } else {
      rarityDiv.removeAttribute('data-rarity');
    }
    rarityDiv.removeAttribute('data-max-creatures');
    rarityDiv.removeAttribute('data-max-creatures-color');
  });
  root.querySelectorAll('.has-rarity-text[data-max-creatures="true"]').forEach((textRarityEl) => {
    textRarityEl.setAttribute('data-rarity', '5');
    textRarityEl.removeAttribute('data-max-creatures');
    textRarityEl.removeAttribute('data-max-creatures-color');
  });

  root.querySelectorAll('img[alt="creature"][data-max-shinies="true"]').forEach((img) => {
    img.removeAttribute('data-max-shinies');
    img.removeAttribute('data-max-shinies-color');
  });
  root.querySelectorAll(
    '.has-rarity[data-max-shinies="true"], .rarity-shiny[data-max-shinies="true"], .rarity-hundo[data-max-shinies="true"], .rarity-awaken[data-max-shinies="true"]'
  ).forEach((rarityDiv) => {
    if (rarityDiv.hasAttribute('data-dynamic-created')) {
      rarityDiv.remove();
      return;
    }
    if (rarityDiv.classList.contains('has-rarity')) {
      const originalRarity = rarityDiv.getAttribute('data-original-rarity') || '5';
      rarityDiv.setAttribute('data-rarity', originalRarity);
    } else {
      rarityDiv.removeAttribute('data-rarity');
    }
    rarityDiv.removeAttribute('data-max-shinies');
    rarityDiv.removeAttribute('data-max-shinies-color');
    rarityDiv.removeAttribute('data-original-rarity');
  });
  root.querySelectorAll('.has-rarity-text[data-max-shinies="true"]').forEach((textRarityEl) => {
    textRarityEl.removeAttribute('data-max-shinies');
    textRarityEl.removeAttribute('data-max-shinies-color');
  });

  root.querySelectorAll('.rarity-sealed[data-sealed-creatures="true"]').forEach((sealedOverlay) => {
    sealedOverlay.removeAttribute('data-sealed-creatures');
    sealedOverlay.removeAttribute('data-sealed-creatures-color');
  });
}

function notifyBetterUICreatureCosmeticsChanged() {
  window.dispatchEvent(new CustomEvent('betterUICreatureCosmeticsChanged'));
}

function clearCreatureCosmeticsCheckedMarks(root) {
  if (!root) return;
  root.querySelectorAll('button[data-better-ui-cosmetics-checked="true"]').forEach((button) => {
    button.removeAttribute('data-better-ui-cosmetics-checked');
  });
}

function markCreatureCosmeticsChecked(imgEl) {
  imgEl?.closest('button')?.setAttribute('data-better-ui-cosmetics-checked', 'true');
}

function getUnprocessedCreatureImages(root) {
  if (!root) return [];
  return [...root.querySelectorAll('img[alt="creature"]')].filter((imgEl) => {
    const button = imgEl.closest('button');
    return button && !button.hasAttribute('data-better-ui-cosmetics-checked');
  });
}

function applyCreatureCosmeticsIncrementalIn(root) {
  if (!root || isBlockedByAnalysisMods()) return;

  const filterOptions = { ignoreScrollLock: true };
  let pending = getUnprocessedCreatureImages(root);
  if (!pending.length) return;

  if (config.enableMaxCreatures) {
    const colorKey = config.maxCreaturesColor;
    const colorOption = COLOR_OPTIONS[colorKey] || COLOR_OPTIONS.prismatic;
    filterEligibleCreatures(pending, filterOptions).forEach((item) => {
      applyStylingToCreature(item, colorKey);
      markCreatureCosmeticsChecked(item.imgEl);
    });
    ensureMaxCreaturesCSS(colorOption, colorKey);
    pending = getUnprocessedCreatureImages(root);
  }

  if (config.enableMaxShinies && pending.length) {
    const colorKey = config.maxShiniesColor;
    const colorOption = COLOR_OPTIONS[colorKey] || COLOR_OPTIONS.prismatic;
    filterEligibleShinies(pending, filterOptions).forEach((item) => {
      applyShinyStyling(item, colorKey);
      markCreatureCosmeticsChecked(item.imgEl);
    });
    ensureMaxShiniesCSS(colorOption, colorKey);
    pending = getUnprocessedCreatureImages(root);
  }

  if (config.enableSealed && pending.length) {
    const colorKey = config.sealedCreaturesColor;
    const colorOption = COLOR_OPTIONS[colorKey] || COLOR_OPTIONS.prismatic;
    filterEligibleSealedCreatures(pending, filterOptions).forEach((item) => {
      applySealedStyling(item, colorKey);
      markCreatureCosmeticsChecked(item.imgEl);
    });
    ensureSealedCreaturesCSS(colorOption, colorKey);
    pending = getUnprocessedCreatureImages(root);
  }

  pending.forEach((imgEl) => markCreatureCosmeticsChecked(imgEl));
}

function applyCreatureCosmeticsInRoot(root) {
  if (!root || isBlockedByAnalysisMods()) return;

  const visibleCreatures = root.querySelectorAll('img[alt="creature"]');
  if (!visibleCreatures.length) return;

  clearCreatureCosmeticsCheckedMarks(root);
  removeCreatureCosmeticsInRoot(root);

  const filterOptions = { ignoreScrollLock: true };

  if (config.enableMaxCreatures) {
    const colorKey = config.maxCreaturesColor;
    const colorOption = COLOR_OPTIONS[colorKey] || COLOR_OPTIONS.prismatic;
    filterEligibleCreatures(visibleCreatures, filterOptions).forEach((item) => {
      applyStylingToCreature(item, colorKey);
    });
    ensureMaxCreaturesCSS(colorOption, colorKey);
  }
  if (config.enableMaxShinies) {
    const colorKey = config.maxShiniesColor;
    const colorOption = COLOR_OPTIONS[colorKey] || COLOR_OPTIONS.prismatic;
    filterEligibleShinies(visibleCreatures, filterOptions).forEach((item) => {
      applyShinyStyling(item, colorKey);
    });
    ensureMaxShiniesCSS(colorOption, colorKey);
  }
  if (config.enableSealed) {
    const colorKey = config.sealedCreaturesColor;
    const colorOption = COLOR_OPTIONS[colorKey] || COLOR_OPTIONS.prismatic;
    filterEligibleSealedCreatures(visibleCreatures, filterOptions).forEach((item) => {
      applySealedStyling(item, colorKey);
    });
    ensureSealedCreaturesCSS(colorOption, colorKey);
  }

  visibleCreatures.forEach((imgEl) => markCreatureCosmeticsChecked(imgEl));
}

window.BetterUIApplyCreatureCosmeticsIn = applyCreatureCosmeticsInRoot;
window.BetterUIApplyCreatureCosmeticsIncrementalIn = applyCreatureCosmeticsIncrementalIn;
window.BetterUIRemoveCreatureCosmeticsIn = removeCreatureCosmeticsInRoot;

// Apply max creatures styling to elite monsters
// Helper functions for applyMaxCreatures
function filterEligibleCreatures(visibleCreatures, options = {}) {
  if (shouldSkipScrollLocked(options)) return [];

  const allMonsters = getPlayerMonsters();
  const depotIdMap =
    typeof window !== 'undefined' && typeof window.depotManager?.getBestiaryCreatureIdMap === 'function'
      ? window.depotManager.getBestiaryCreatureIdMap()
      : null;
  const monstersById = new Map((Array.isArray(allMonsters) ? allMonsters : []).map((m) => [String(m.id), m]));

  const eligibleCreatures = [];

  visibleCreatures.forEach((imgEl) => {
    const gameId = getCreatureGameId(imgEl);
    if (!gameId) return;

    const button = imgEl.closest('button');
    if (!button) return;
    const elements = getCreatureElements(imgEl.parentElement);
    const starSrc = typeof elements.starImg?.src === 'string' ? elements.starImg.src : '';
    const hasGameMaxStar =
      starSrc.includes('star-tier-shiny.png') || starSrc.includes('star-tier-hundo.png');

    // Game max stars: shiny (shiny lvl 99 + genes) or hundo (non-shiny lvl 99 + genes).
    if (hasGameMaxStar && elements.starImg && elements.rarityDiv) {
      eligibleCreatures.push({
        imgEl,
        gameId,
        monster: null,
        elements
      });
      return;
    }

    let monster = null;
    if (button.closest('#monster-scroll') && depotIdMap) {
      const uid = depotIdMap.get(imgEl);
      if (uid != null) monster = monstersById.get(String(uid)) || null;
      if (!monster) monster = scoreMatchMonsterForCreatureButton(button, allMonsters);
    } else {
      monster = resolveMonsterForButtonOnDemand(button);
    }

    if (!monster || monster.tier !== GAME_CONSTANTS.MAX_TIER) return;
    const levelText = getCreatureLevel(elements.levelEl);
    let level = Number(monster.level);
    if (!Number.isFinite(level)) {
      level = getLevelFromExp(monster.exp || 0);
    }
    if (!Number.isFinite(level)) {
      level = Number(levelText);
    }

    let totalGenes = Number(monster.totalgenes ?? monster.totalGenes ?? monster.genesTotal);
    if (!Number.isFinite(totalGenes) && monster.genes && typeof monster.genes === 'object') {
      totalGenes = Number(monster.genes.hp || 0) +
        Number(monster.genes.ad || 0) +
        Number(monster.genes.ap || 0) +
        Number(monster.genes.armor || 0) +
        Number(monster.genes.magicResist || 0);
    }
    if (!Number.isFinite(totalGenes)) {
      totalGenes = Number(monster.hp || 0) +
        Number(monster.ad || 0) +
        Number(monster.ap || 0) +
        Number(monster.armor || 0) +
        Number(monster.magicResist || 0);
    }
    const isMaxCreature =
      Number.isFinite(level) &&
      Number.isFinite(totalGenes) &&
      totalGenes >= GAME_CONSTANTS.MAX_TOTAL_GENES &&
      (level === GAME_CONSTANTS.MAX_LEVEL || level === GAME_CONSTANTS.AWAKENED_MAX_LEVEL);

    if (isMaxCreature && elements.starImg && elements.rarityDiv) {
      eligibleCreatures.push({
        imgEl,
        gameId,
        monster,
        elements
      });
    }
  });

  return eligibleCreatures;
}

function applyStylingToCreature(creature, colorKey) {
  const { elements } = creature;

  const extraAttributes = {};
  if (elements.rarityDiv?.classList.contains('has-rarity')) {
    extraAttributes.rarityDiv = { 'data-rarity': GAME_CONSTANTS.ELITE_RARITY_LEVEL.toString() };
  }
  if (elements.textRarityEl) {
    extraAttributes.textRarityEl = { 'data-rarity': GAME_CONSTANTS.ELITE_RARITY_LEVEL.toString() };
  }
  
  // Apply styling with data attributes
  applyDataAttributes(
    { starImg: elements.starImg, rarityDiv: elements.rarityDiv, textRarityEl: elements.textRarityEl },
    'max-creatures',
    colorKey,
    extraAttributes
  );
}

function injectMaxCreaturesCSS(colorOption, colorKey) {
  upsertFeatureStyle({
    idPrefix: 'max-creatures',
    colorKey,
    cssText: generateMaxCreaturesCSS(colorOption, colorKey),
    replaceAllColors: true
  });
}

function filterEligibleSealedCreatures(visibleCreatures, options = {}) {
  if (shouldSkipScrollLocked(options)) return [];
  const eligibleCreatures = [];

  visibleCreatures.forEach((imgEl) => {
    const containerSlot = imgEl.closest('.container-slot');
    if (!containerSlot) return;
    const sealedOverlay = containerSlot.querySelector('.rarity-sealed');
    if (!sealedOverlay) return;
    if (config.enableMaxCreatures && containerSlot.querySelector('[data-max-creatures="true"]')) return;
    if (config.enableMaxShinies && isShinyCreature(imgEl)) return;
    eligibleCreatures.push({ imgEl, sealedOverlay });
  });

  return eligibleCreatures;
}

function applySealedStyling(sealedCreature, colorKey) {
  const { sealedOverlay } = sealedCreature;
  applyDataAttributes(
    { sealedOverlay },
    'sealed-creatures',
    colorKey
  );
}

function injectSealedCreaturesCSS(colorOption, colorKey) {
  upsertFeatureStyle({
    idPrefix: 'sealed-creatures',
    colorKey,
    cssText: generateSealedCreaturesCSS(colorOption, colorKey),
    replaceAllColors: true
  });
}

function applySealedCreatures() {
  if (isBlockedByAnalysisMods()) return;

  applySpecialStyling({
    name: 'sealed creatures',
    configColorKey: 'sealedCreaturesColor',
    getEligibleFn: filterEligibleSealedCreatures,
    applyStylingFn: applySealedStyling,
    injectCSSFn: injectSealedCreaturesCSS,
    removeFn: removeSealedCreatures
  });
}

function removeSealedCreatures() {
  try {
    document.querySelectorAll('.rarity-sealed[data-sealed-creatures="true"]').forEach((sealedOverlay) => {
      sealedOverlay.removeAttribute('data-sealed-creatures');
      sealedOverlay.removeAttribute('data-sealed-creatures-color');
    });
  } catch (error) {
    console.error('[Mod Settings] Error removing sealed creatures styling:', error);
  }
}

function applyMaxCreatures() {
  // Skip if Board Analyzer or Autoscroller is running
  if (isBlockedByAnalysisMods()) {
    return;
  }
  
  applySpecialStyling({
    name: 'max creatures',
    configColorKey: 'maxCreaturesColor',
    getEligibleFn: filterEligibleCreatures,
    applyStylingFn: applyStylingToCreature,
    injectCSSFn: injectMaxCreaturesCSS,
    removeFn: removeMaxCreatures
  });
}

// Remove max creatures styling from all monsters
function removeMaxCreatures() {
  try {
    // Reset max creatures stars back to original state
    getVisibleCreatures().forEach((imgEl) => {
      const starImg = imgEl.parentElement.querySelector('img[data-max-creatures="true"]');
      if (starImg) {
        starImg.removeAttribute('data-max-creatures');
        starImg.removeAttribute('data-max-creatures-color');
      }
    });

    // Reset all max creatures borders (regular + shiny overlays)
    document.querySelectorAll(
      '.has-rarity[data-max-creatures="true"], .rarity-shiny[data-max-creatures="true"], .rarity-hundo[data-max-creatures="true"], .rarity-awaken[data-max-creatures="true"]'
    ).forEach((rarityDiv) => {
      if (rarityDiv.classList.contains('has-rarity')) {
        rarityDiv.setAttribute('data-rarity', '5');
      } else {
        rarityDiv.removeAttribute('data-rarity');
      }
      rarityDiv.removeAttribute('data-max-creatures');
      rarityDiv.removeAttribute('data-max-creatures-color');
    });

    // Reset all max creatures text colors
    document.querySelectorAll('.has-rarity-text[data-max-creatures="true"]').forEach((textRarityEl) => {
      textRarityEl.setAttribute('data-rarity', '5');
      textRarityEl.removeAttribute('data-max-creatures');
      textRarityEl.removeAttribute('data-max-creatures-color');
    });
  } catch (error) {
    console.error('[Mod Settings] Error removing max creatures styling:', error);
  }
}

// =======================
// 8. Max Shinies Functions
// =======================

// Apply max shinies styling to shiny creatures
function filterEligibleShinies(visibleCreatures, options = {}) {
  if (shouldSkipScrollLocked(options)) return [];
  
  const eligibleShinies = [];
  
  visibleCreatures.forEach((imgEl) => {
    if (!isShinyCreature(imgEl)) return;
    const containerSlot = imgEl.closest('.container-slot');
    const starImg = containerSlot?.querySelector('img[alt="star tier"]');
    const starSrc = typeof starImg?.src === 'string' ? starImg.src : '';
    const hasGameMaxStar =
      starSrc.includes('star-tier-shiny.png') || starSrc.includes('star-tier-hundo.png');
    const alreadyMaxStyled = Boolean(containerSlot?.querySelector('[data-max-creatures="true"]'));
    if (config.enableMaxCreatures && (hasGameMaxStar || alreadyMaxStyled)) return;
    
    const elements = getCreatureElements(imgEl.parentElement);
    
    // All shinies qualify, regardless of stats or level or DOM structure
    eligibleShinies.push({
      imgEl,
      elements
    });
  });
  
  return eligibleShinies;
}

function applyShinyStyling(shiny, colorKey) {
  const { elements, imgEl } = shiny;
  
  // Create .has-rarity element if missing
  if (!elements.rarityDiv) {
    const rarityDiv = document.createElement('div');
    rarityDiv.className = 'has-rarity absolute inset-0 z-1 opacity-80';
    rarityDiv.setAttribute('data-rarity', '5');
    rarityDiv.setAttribute('data-dynamic-created', 'true'); // Mark as dynamically created
    imgEl.parentElement.appendChild(rarityDiv);
    elements.rarityDiv = rarityDiv;
  }
  
  const extraAttributes = {};
  if (elements.rarityDiv.classList.contains('has-rarity')) {
    extraAttributes.rarityDiv = {
      'data-original-rarity': elements.rarityDiv.getAttribute('data-rarity') || '5'
    };
  }
  
  // Apply styling with data attributes
  applyDataAttributes(
    { imgEl, rarityDiv: elements.rarityDiv, textRarityEl: elements.textRarityEl },
    'max-shinies',
    colorKey,
    extraAttributes
  );
}

function injectMaxShiniesCSS(colorOption, colorKey) {
  upsertFeatureStyle({
    idPrefix: 'max-shinies',
    colorKey,
    cssText: generateMaxShiniesCSS(colorOption, colorKey),
    replaceAllColors: true
  });
}

function applyMaxShinies() {
  // Skip if Board Analyzer or Autoscroller is running
  if (isBlockedByAnalysisMods()) {
    return;
  }
  
  applySpecialStyling({
    name: 'max shinies',
    configColorKey: 'maxShiniesColor',
    getEligibleFn: filterEligibleShinies,
    applyStylingFn: applyShinyStyling,
    injectCSSFn: injectMaxShiniesCSS,
    removeFn: removeMaxShinies
  });
}

function removeMaxShinies() {
  try {
    // Reset all shiny creature images
    document.querySelectorAll('img[alt="creature"][data-max-shinies="true"]').forEach((img) => {
      img.removeAttribute('data-max-shinies');
      img.removeAttribute('data-max-shinies-color');
    });
    
    // Reset all shiny borders (regular + shiny overlays)
    document.querySelectorAll(
      '.has-rarity[data-max-shinies="true"], .rarity-shiny[data-max-shinies="true"], .rarity-hundo[data-max-shinies="true"], .rarity-awaken[data-max-shinies="true"]'
    ).forEach((rarityDiv) => {
      // If this was dynamically created, remove it completely
      if (rarityDiv.hasAttribute('data-dynamic-created')) {
        rarityDiv.remove();
        return;
      }
      
      // Otherwise, restore original state
      if (rarityDiv.classList.contains('has-rarity')) {
        const originalRarity = rarityDiv.getAttribute('data-original-rarity') || '5';
        rarityDiv.setAttribute('data-rarity', originalRarity);
      } else {
        rarityDiv.removeAttribute('data-rarity');
      }
      rarityDiv.removeAttribute('data-max-shinies');
      rarityDiv.removeAttribute('data-max-shinies-color');
      rarityDiv.removeAttribute('data-original-rarity');
    });
    
    // Reset all shiny text colors
    document.querySelectorAll('.has-rarity-text[data-max-shinies="true"]').forEach((textRarityEl) => {
      textRarityEl.removeAttribute('data-max-shinies');
      textRarityEl.removeAttribute('data-max-shinies-color');
    });
  } catch (error) {
    console.error('[Mod Settings] Error removing max shinies styling:', error);
  }
}

// =======================
// 9. Advanced Creature Hover
// =======================

function getCreatureHoverTargetButtons() {
  const images = document.querySelectorAll('img[alt="creature"]');
  const buttons = new Set();

  images.forEach((img) => {
    const button = img.closest('button');
    if (button) {
      buttons.add(button);
    }
  });

  return [...buttons];
}

function isInventoryCreatureButton(button) {
  if (!button) return false;
  if (!button.querySelector('img[alt="creature"]')) return false;
  if (button.closest('[role="menu"]') || button.closest('[role="dialog"]')) return false;
  return Boolean(
    button.closest('#monster-scroll') ||
    button.closest('.tab-picker-scroll') ||
    button.closest('[id*="monster-scroll"]')
  );
}

// Equipment arsenal hover (Show ability on hover) — grid resolution mirrors Depot Manager;
// effect text mirrors Cyclopedia (description HTML or EffectComponent).
function resolveEquipmentHoverGrid() {
  const isInsideDialog = (node) => !!node?.closest?.('[role="dialog"], [data-radix-dialog-content]');
  const directScroll =
    document.getElementById('equip-scroll') ||
    document.querySelector('[id*="equip"][id*="scroll"]') ||
    document.querySelector('[id*="arsenal"][id*="scroll"]');
  if (directScroll && !isInsideDialog(directScroll)) {
    const viewport = directScroll.querySelector('[data-radix-scroll-area-viewport]');
    const grid =
      viewport?.querySelector('div.flex.flex-wrap') || directScroll.querySelector('div.flex.flex-wrap');
    if (grid) return grid;
  }
  const viewports = Array.from(document.querySelectorAll('[data-radix-scroll-area-viewport]'));
  let bestGrid = null;
  let bestCount = 0;
  for (const viewport of viewports) {
    if (isInsideDialog(viewport)) continue;
    const grid = viewport.querySelector('div.flex.flex-wrap');
    if (!grid) continue;
    const count = grid.querySelectorAll('button .sprite.item, button img[alt="stat type"]').length;
    if (count > bestCount) {
      bestCount = count;
      bestGrid = grid;
    }
  }
  return bestCount > 0 ? bestGrid : null;
}

function getPlayerEquipmentRowsForHover() {
  try {
    const playerSnapshot = globalThis.state?.player?.getSnapshot?.();
    const equips = playerSnapshot?.context?.equips || [];
    if (!Array.isArray(equips) || equips.length === 0) return [];
    return equips
      .filter((equip) => equip && equip.gameId != null)
      .map((equip, index) => {
        let equipData = null;
        try {
          equipData = globalThis.state?.utils?.getEquipment?.(equip.gameId) || null;
        } catch (e) {
          /* ignore */
        }
        const name = equipData?.metadata?.name || `Equipment ${equip.gameId}`;
        const spriteId =
          equipData?.metadata?.spriteId != null ? String(equipData.metadata.spriteId) : '';
        return {
          id: String(equip.id || `equip_${index}`),
          gameId: equip.gameId,
          name,
          spriteId,
          stat: String(equip.stat || 'unknown'),
          tier: Number(equip.tier || 1)
        };
      });
  } catch (error) {
    return [];
  }
}

function normalizeEquipmentStatForHover(statRaw) {
  const s = String(statRaw || '').toLowerCase().trim();
  const map = {
    hp: 'heal',
    heal: 'heal',
    ad: 'attackdamage',
    attackdamage: 'attackdamage',
    ap: 'abilitypower',
    abilitypower: 'abilitypower',
    arm: 'armor',
    armor: 'armor',
    mr: 'magicresist',
    magicresist: 'magicresist',
    aps: 'attackspeed',
    attackspeed: 'attackspeed',
    spd: 'speed',
    speed: 'speed'
  };
  return map[s] || s;
}

function getEquipmentSpriteIdFromInventoryButton(button) {
  const sprite = button?.querySelector?.('.sprite.item');
  if (!sprite) return '';
  for (const cls of Array.from(sprite.classList)) {
    const m = /^id-(\d+)$/.exec(cls);
    if (m) return m[1];
  }
  return '';
}

function getEquipmentTierFromInventoryButton(button) {
  const directTierRaw = button?.getAttribute?.('data-tier') || '';
  const directTier = Number.parseInt(directTierRaw, 10);
  if (Number.isFinite(directTier) && directTier > 0) return directTier;

  const rarityRaw = button?.querySelector?.('.has-rarity')?.getAttribute?.('data-rarity') || '';
  const rarityTier = Number.parseInt(rarityRaw, 10);
  if (Number.isFinite(rarityTier) && rarityTier > 0) return rarityTier;

  const buttonRarityRaw = button?.getAttribute?.('data-rarity') || '';
  const buttonRarityTier = Number.parseInt(buttonRarityRaw, 10);
  if (Number.isFinite(buttonRarityTier) && buttonRarityTier > 0) return buttonRarityTier;

  return 1;
}

function getEquipmentStatFromInventoryButton(button) {
  const src = button?.querySelector('img[alt="stat type"]')?.getAttribute('src') || '';
  const filename = src.split('/').pop() || '';
  const key = filename.replace('.png', '').trim().toLowerCase();
  return normalizeEquipmentStatForHover(key);
}

function resolveEquipmentGameIdFromInventoryButton(button) {
  const directId = button?.getAttribute?.('data-equipment-id');
  if (directId) {
    const rows = getPlayerEquipmentRowsForHover();
    const row = rows.find((r) => String(r.id) === String(directId));
    if (row?.gameId != null) return row.gameId;
  }

  const spriteId = getEquipmentSpriteIdFromInventoryButton(button);
  const tier = getEquipmentTierFromInventoryButton(button);
  const statNorm = getEquipmentStatFromInventoryButton(button);
  const depotEquipSet = getDepotEquipmentIdSetForHover();
  const rows = getPlayerEquipmentRowsForHover().filter(
    (r) => !depotEquipSet || !depotEquipSet.has(String(r.id))
  );

  if (spriteId) {
    const matches = rows.filter(
      (r) =>
        String(r.spriteId) === String(spriteId) &&
        Number(r.tier) === Number(tier) &&
        normalizeEquipmentStatForHover(r.stat) === statNorm
    );
    if (matches.length === 1) return matches[0].gameId;
    if (matches.length > 1) {
      const visibleButtons = getVisibleArsenalEquipmentButtonsForHover();
      let sameVisualBefore = 0;
      for (const btn of visibleButtons) {
        if (btn === button) break;
        if (
          getEquipmentSpriteIdFromInventoryButton(btn) === spriteId &&
          getEquipmentTierFromInventoryButton(btn) === tier &&
          getEquipmentStatFromInventoryButton(btn) === statNorm
        ) {
          sameVisualBefore += 1;
        }
      }
      const pick = matches[Math.min(sameVisualBefore, matches.length - 1)];
      if (pick?.gameId != null) return pick.gameId;
    }
  }

  const nameFromAttr = button?.getAttribute?.('data-equipment')?.trim() || '';
  const title = String(button?.getAttribute?.('title') || '');
  const nameFromTitle = title.includes('|') ? title.split('|')[0].trim() : title.trim();
  const name = nameFromAttr || nameFromTitle;

  if (name) {
    const map = window.BestiaryModAPI?.utility?.maps?.equipmentNamesToGameIds;
    if (map?.get) {
      const gid = map.get(name.toLowerCase());
      if (gid != null) return gid;
    }
    const byNameTier = rows.filter(
      (r) => r.name === name && Number(r.tier) === Number(tier)
    );
    if (byNameTier.length > 0) return byNameTier[0].gameId;
  }

  if (spriteId && typeof globalThis.state?.utils?.getEquipment === 'function') {
    const utils = globalThis.state.utils;
    let emptyStreak = 0;
    for (let i = 0; i < 20000; i++) {
      try {
        const eq = utils.getEquipment(i);
        if (!eq) {
          emptyStreak++;
          if (emptyStreak > 80) break;
          continue;
        }
        emptyStreak = 0;
        if (eq?.metadata?.spriteId != null && String(eq.metadata.spriteId) === String(spriteId)) {
          return i;
        }
      } catch (e) {
        emptyStreak++;
        if (emptyStreak > 80) break;
      }
    }
  }

  return null;
}

function isEquipmentHoverCandidateButton(button) {
  if (!button) return false;
  if (button.querySelector('img[alt="creature"]')) return false;
  if (!(button.querySelector('.sprite.item') || button.querySelector('img[alt="stat type"]'))) return false;
  if (
    button.closest('[role="menu"]') ||
    button.closest('[role="dialog"]') ||
    button.closest('[data-radix-dialog-content]')
  ) {
    return false;
  }
  return true;
}

function getDepotCreatureIdSetForHover() {
  return typeof window !== 'undefined' && typeof window.depotManager?.getDepotCreatureIdSet === 'function'
    ? window.depotManager.getDepotCreatureIdSet()
    : null;
}

function getDepotEquipmentIdSetForHover() {
  return typeof window !== 'undefined' && typeof window.depotManager?.getDepotEquipmentIdSet === 'function'
    ? window.depotManager.getDepotEquipmentIdSet()
    : null;
}

function isArsenalEquipmentButtonVisibleForHover(button) {
  if (!button) return false;
  const slot = button.closest('div.flex[data-state]') || button;
  if (slot.getAttribute('data-depot-equipment-hidden') === 'true') return false;
  return window.getComputedStyle(slot).display !== 'none';
}

function getEquipmentHoverTargetButtons() {
  const grid = resolveEquipmentHoverGrid();
  if (!grid) return [];
  return Array.from(grid.querySelectorAll(':scope button')).filter(
    (btn) => isEquipmentHoverCandidateButton(btn) && grid.contains(btn)
  );
}

function getVisibleArsenalEquipmentButtonsForHover() {
  return getEquipmentHoverTargetButtons().filter(isArsenalEquipmentButtonVisibleForHover);
}

/**
 * Hover resolution traces (depot vs fiber vs sequential). Enabled when any of:
 * - Extension popup **Mod debug** (`bestiary-debug` in localStorage → `window.BESTIARY_DEBUG`)
 * - `localStorage.setItem('mod-settings-debug-hover','1')` (Mod Settings–only override)
 * - `window.__MOD_SETTINGS_DEBUG_HOVER__ = true`
 */
function isAdvancedHoverDebugEnabled() {
  try {
    if (typeof window !== 'undefined' && window.__MOD_SETTINGS_DEBUG_HOVER__ === true) return true;
    // Injected by local-mods `with (context)` (same flag as Depot Manager uses).
    if (typeof BESTIARY_DEBUG !== 'undefined' && BESTIARY_DEBUG === true) return true;
    if (typeof window !== 'undefined' && window.BESTIARY_DEBUG === true) return true;
    if (localStorage.getItem('bestiary-debug') === 'true') return true;
    return localStorage.getItem('mod-settings-debug-hover') === '1';
  } catch (e) {
    return false;
  }
}

/**
 * Grid slot position under #monster-scroll (for comparing DOM order vs resolvers).
 */
function getBestiaryHoverSlotDomContext(button) {
  const slot = button?.closest?.('#monster-scroll .flex.flex-wrap.gap-1 > div.flex');
  if (!slot || !slot.parentElement) return null;
  const grid = slot.parentElement;
  const siblings = Array.from(grid.children).filter((el) => el.classList?.contains?.('flex'));
  const domIndex = siblings.indexOf(slot);
  return {
    domIndex: domIndex >= 0 ? domIndex : null,
    siblingSlotCount: siblings.length,
    dataDepotCreatureId: slot.getAttribute('data-depot-creature-id'),
    dataDepotHidden: slot.getAttribute('data-depot-hidden'),
    slotDisplay: window.getComputedStyle(slot).display
  };
}

/**
 * Player monsters that match the portrait cell's obvious visuals (same species / level / shiny / rarity band).
 */
function listHoverVisualTwinCandidates(creatureImg, button, monsters) {
  if (!creatureImg || !button || !Array.isArray(monsters)) return [];
  const gameId = getCreatureGameId(creatureImg);
  if (!gameId) return [];
  const levelSpan = button.querySelector('span[translate="no"]');
  const displayedLevel = levelSpan ? parseInt(levelSpan.textContent, 10) : NaN;
  const slot = creatureImg.closest('.container-slot');
  const wantsElite = inferWantsEliteFromCreatureSlot(slot);
  const wantsShiny = creatureImg.src.includes('-shiny');
  const rarityEl = slot?.querySelector('.has-rarity');
  const wantsRarity = parseInt(rarityEl?.getAttribute('data-rarity') || '', 10);
  const rarityFromMonster = (m) => {
    if (isEliteMonster(m)) return 6;
    const tier = Number(m?.tier || 1);
    return Math.max(1, Math.min(5, tier + 1));
  };
  return monsters
    .filter((m) => {
      if (m.gameId !== gameId) return false;
      if (Number.isFinite(displayedLevel) && getLevelFromExp(m.exp || 0) !== displayedLevel) return false;
      if (Boolean(m.shiny) !== wantsShiny) return false;
      if (isEliteMonster(m) !== wantsElite) return false;
      if (Number.isFinite(wantsRarity) && rarityFromMonster(m) !== wantsRarity) return false;
      return true;
    })
    .map((m) => monsterHoverDebugSnapshot(m));
}

/**
 * When debug is on, one grouped log per hover: compares depot UID → monster, React fiber, weak map,
 * onDemand, and visible-only sequential (duplicate-safe baseline for filtered grids).
 */
function logHoveredCreatureResolutionCompare(button) {
  if (!isAdvancedHoverDebugEnabled() || !button) return;
  const creatureImg = button.querySelector('img[alt="creature"]');
  if (!creatureImg) return;
  const monsters = getPlayerMonsters();
  if (!Array.isArray(monsters)) return;

  const gameId = getCreatureGameId(creatureImg);
  const portrait = (creatureImg.src || '').split('/').pop() || '';
  const inMonsterScroll = Boolean(button.closest('#monster-scroll'));
  const domCtx = inMonsterScroll ? getBestiaryHoverSlotDomContext(button) : null;

  const depotMap =
    typeof window !== 'undefined' && typeof window.depotManager?.getBestiaryCreatureIdMap === 'function'
      ? window.depotManager.getBestiaryCreatureIdMap()
      : null;
  const depotUidRaw = depotMap?.get(creatureImg);
  const depotUid = depotUidRaw != null ? String(depotUidRaw) : null;
  const monsterFromDepotUid = depotUid ? monsters.find((m) => String(m.id) === depotUid) : null;

  const taggedSlot = button.closest('div.flex[data-depot-creature-id]');
  const taggedAttrId = taggedSlot?.getAttribute('data-depot-creature-id');
  const monsterFromTaggedSlot =
    taggedAttrId && Array.isArray(monsters)
      ? monsters.find((m) => String(m.id) === String(taggedAttrId))
      : null;

  const fiberM = resolveMonsterFromReactFiber(button);
  const weakM = advancedHoverState.resolvedByImg.get(creatureImg);
  const onDemandM = resolveMonsterForButtonOnDemand(button);

  let sequentialVisibleM = null;
  if (inMonsterScroll) {
    const visibleScrollImgs = getVisibleInventoryCreatureImgsForHover().filter((img) =>
      img.closest('#monster-scroll')
    );
    const resolved = resolveHoverCreaturesSequentially(visibleScrollImgs, monsters);
    const hit = resolved.find((r) => r.imgEl === creatureImg);
    sequentialVisibleM = hit?.monster || null;
  }

  // Mirror getMonsterInfoFromButton: DOM slot tag beats scroll weakMap/fiber ordering.
  const chosenForTooltip = monsterFromTaggedSlot
    ? monsterFromTaggedSlot
    : inMonsterScroll
      ? onDemandM || weakM || fiberM
      : fiberM || weakM || onDemandM;
  const chosenId = chosenForTooltip ? String(chosenForTooltip.id) : null;

  const summary = {
    depotMapUid: depotUid,
    monsterIfDepotUidHonored: monsterFromDepotUid ? String(monsterFromDepotUid.id) : null,
    slotDataDepotCreatureId: taggedAttrId || null,
    monsterIfSlotTagHonored: monsterFromTaggedSlot ? String(monsterFromTaggedSlot.id) : null,
    reactFiber: fiberM ? String(fiberM.id) : null,
    rebuildWeakMap: weakM ? String(weakM.id) : null,
    onDemand: onDemandM ? String(onDemandM.id) : null,
    visibleOnlySequential: sequentialVisibleM ? String(sequentialVisibleM.id) : null,
    tooltipChosen: chosenId
  };

  const referenceIds = [
    summary.monsterIfDepotUidHonored,
    summary.monsterIfSlotTagHonored,
    summary.reactFiber,
    summary.visibleOnlySequential
  ].filter(Boolean);
  const mismatch =
    referenceIds.length > 0 && chosenId && referenceIds.some((rid) => rid !== chosenId);

  const label = `[Mod Settings][hover-compare] ${portrait} gameId=${gameId}${mismatch ? ' ⚠ ID MISMATCH' : ''}`;
  console.groupCollapsed(label);
  // Use console.info (not .log): local-mods.js silences console.log unless bestiary-debug is on — but when
  // hover debug is enabled via mod-settings-debug-hover alone, info still prints.
  console.info(
    'enable',
    'Extension: Mod debug in popup sets bestiary-debug / BESTIARY_DEBUG; optional: mod-settings-debug-hover=1'
  );
  console.info('domSlot', domCtx);
  console.info('idSummary (what each resolver says)', summary);
  console.info('statSnapshots', {
    tooltipShows: monsterHoverDebugSnapshot(chosenForTooltip),
    ifSlotDataDepotIdWereUsed: monsterHoverDebugSnapshot(monsterFromTaggedSlot),
    ifPortraitDepotMapUidWereUsed: monsterHoverDebugSnapshot(monsterFromDepotUid),
    reactFiber: monsterHoverDebugSnapshot(fiberM),
    visibleOnlySequential: monsterHoverDebugSnapshot(sequentialVisibleM)
  });
  const twins = listHoverVisualTwinCandidates(creatureImg, button, monsters);
  if (twins.length > 1) {
    console.info(`visualTwinCandidates (${twins.length} instances match this cell's portrait/level/shiny/rarity)`, twins);
  }
  const seqDbg = advancedHoverState.debugByImg.get(creatureImg);
  if (seqDbg) console.info('visibleSequentialInternal', seqDbg);

  if (
    depotUid &&
    monsterFromDepotUid &&
    chosenId &&
    String(monsterFromDepotUid.id) !== chosenId &&
    !monsterFromTaggedSlot
  ) {
    console.warn('Tooltip creature ≠ depot map UID on this portrait img (tagged slot not overriding)', {
      depotUid,
      expectedMonsterId: String(monsterFromDepotUid.id),
      tooltipMonsterId: chosenId
    });
  }
  if (
    inMonsterScroll &&
    sequentialVisibleM &&
    chosenId &&
    String(sequentialVisibleM.id) !== chosenId
  ) {
    console.warn(
      'Tooltip creature ≠ visible-only sequential (duplicate order: depot map vs visible DOM order)',
      { sequentialId: String(sequentialVisibleM.id), tooltipId: chosenId }
    );
  }
  if (fiberM && chosenId && String(fiberM.id) !== chosenId) {
    console.info('React fiber id ≠ tooltip (expected when #monster-scroll prefers depot map over fiber)', {
      fiberId: String(fiberM.id),
      tooltipId: chosenId
    });
  }
  if (
    depotUid &&
    taggedAttrId &&
    String(depotUid) !== String(taggedAttrId) &&
    monsterFromDepotUid &&
    monsterFromTaggedSlot &&
    String(monsterFromDepotUid.id) !== String(monsterFromTaggedSlot.id)
  ) {
    console.warn('Portrait depot map UID ≠ slot data-depot-creature-id (two sources of truth disagree)', {
      depotMapUid: depotUid,
      slotAttrId: taggedAttrId
    });
  }
  console.groupEnd();
}

function monsterHoverDebugSnapshot(m) {
  if (!m) return null;
  const hp = m.hp || 0;
  const ad = m.ad || 0;
  const ap = m.ap || 0;
  const armor = m.armor || 0;
  const magicResist = m.magicResist || 0;
  const barMax = 20;
  return {
    id: m.id,
    gameId: m.gameId,
    level: getLevelFromExp(m.exp || 0),
    hp,
    ad,
    ap,
    armor,
    magicResist,
    barPctVs20: {
      hp: Math.round(Math.min(100, Math.max(0, (hp / barMax) * 100))),
      ad: Math.round(Math.min(100, Math.max(0, (ad / barMax) * 100))),
      ap: Math.round(Math.min(100, Math.max(0, (ap / barMax) * 100))),
      armor: Math.round(Math.min(100, Math.max(0, (armor / barMax) * 100))),
      magicResist: Math.round(Math.min(100, Math.max(0, (magicResist / barMax) * 100)))
    }
  };
}

const advancedHoverState = {
  resolvedByImg: new WeakMap(),
  debugByImg: new WeakMap(),
  sequence: 0,
  delegatedBound: false,
  delegatedHandler: null,
  activeTooltip: null,
  activeCleanup: null,
  activeButton: null,
  activeToken: 0,
  activeResizeObserver: null
};

const equipmentHoverDelegationState = {
  delegatedBound: false,
  delegatedHandler: null
};

function destroyActiveAdvancedHoverTooltip() {
  if (advancedHoverState.activeResizeObserver) {
    try { advancedHoverState.activeResizeObserver.disconnect(); } catch (error) { /* noop */ }
    advancedHoverState.activeResizeObserver = null;
  }
  if (advancedHoverState.activeTooltip) {
    advancedHoverState.activeTooltip.remove();
    advancedHoverState.activeTooltip = null;
  }
  if (advancedHoverState.activeCleanup) {
    try {
      advancedHoverState.activeCleanup();
    } catch (error) {
      // Best effort cleanup.
    }
    advancedHoverState.activeCleanup = null;
  }
  advancedHoverState.activeButton = null;
}

function isVisibleInventoryCreatureImgForHover(img) {
  const button = img.closest('button');
  if (!isInventoryCreatureButton(button)) return false;
  const slot = img.closest('div.flex');
  if (!slot) return true;
  const style = window.getComputedStyle(slot);
  return style.display !== 'none';
}

function getVisibleInventoryCreatureImgsForHover() {
  return Array.from(document.querySelectorAll('img[alt="creature"]')).filter(isVisibleInventoryCreatureImgForHover);
}

/** Visible #monster-scroll order: how many same gameId portraits appear strictly before this img. */
function countSameGameIdPrecedingInMonsterScroll(creatureImg, gameId) {
  if (!creatureImg || !gameId) return 0;
  let before = 0;
  // Runs once per duplicate portrait, so match gameId first: the visibility check (computed style) is the slow part.
  for (const img of document.querySelectorAll('img[alt="creature"]')) {
    if (getCreatureGameId(img) !== gameId) continue;
    if (!img.closest('#monster-scroll') || !isVisibleInventoryCreatureImgForHover(img)) continue;
    if (img === creatureImg) return before;
    before++;
  }
  return before;
}

/** Total gene points (0-100): sum of the five flat stats, matching the game's own gene concept. */
function totalGenesForMonster(m) {
  return (m.hp || 0) + (m.ad || 0) + (m.ap || 0) + (m.armor || 0) + (m.magicResist || 0);
}

/**
 * The native grid sorts same-species duplicates by level desc, then total genes desc — verified
 * against a live mismatch (see [Mod Settings][hover-compare] debug logs). createdAt/name have no
 * relationship to the game's actual order and previously caused wrong-instance stat tooltips
 * whenever two+ owned creatures shared species/level/shiny/elite/rarity.
 */
function sortMonstersByVisualOrder(monsters) {
  return monsters.slice().sort((a, b) => {
    const levelA = getLevelFromExp(a.exp || 0);
    const levelB = getLevelFromExp(b.exp || 0);
    if (levelB !== levelA) return levelB - levelA;
    const genesDiff = totalGenesForMonster(b) - totalGenesForMonster(a);
    if (genesDiff !== 0) return genesDiff;
    // Full tie (identical level + genes): no known game criterion distinguishes these visually;
    // fall back to a stable, deterministic order so repeated hovers don't flip-flop.
    return String(a.id).localeCompare(String(b.id));
  });
}

function resolveHoverCreaturesSequentially(creatures, monsters) {
  const gameIdBuckets = new Map();
  const gameIdIndexMap = new Map();
  const resolved = [];

  for (const creatureImg of creatures) {
    const gameId = getCreatureGameId(creatureImg);
    if (!gameId) {
      const seq = advancedHoverState.sequence++;
      resolved.push({ imgEl: creatureImg, monster: null });
      advancedHoverState.debugByImg.set(creatureImg, {
        sequence: seq,
        gameId: null,
        displayedLevel: null,
        wantsElite: false,
        baseIdx: null,
        finalIdx: null,
        bucketLength: 0,
        chosenMonsterId: null,
        chosenStats: null,
        candidates: []
      });
      continue;
    }

    if (!gameIdBuckets.has(gameId)) {
      const matching = monsters.filter((m) => m.gameId === gameId);
      gameIdBuckets.set(gameId, sortMonstersByVisualOrder(matching));
      gameIdIndexMap.set(gameId, 0);
    }

    const bucket = gameIdBuckets.get(gameId) || [];
    let idx = gameIdIndexMap.get(gameId) || 0;
    let selected = bucket[idx] || null;

    // If duplicates exist, use visible level + elite marker as tie-breakers,
    // but only within the unconsumed tail of the bucket.
    const button = creatureImg.closest('button');
    const levelSpan = button?.querySelector('span[translate="no"]');
    const displayedLevel = levelSpan ? parseInt(levelSpan.textContent, 10) : null;
    const slot = creatureImg.closest('.container-slot');
    const wantsElite = inferWantsEliteFromCreatureSlot(slot);
    const wantsShiny = creatureImg.src.includes('-shiny');
    const rarityEl = slot?.querySelector('.has-rarity');
    const wantsRarity = parseInt(rarityEl?.getAttribute('data-rarity') || '', 10);
    const baseIdx = idx;
    const ambiguousDom = creatureSlotDomAmbiguousDuplicates(slot);

    if (bucket.length > 1) {
      const tail = bucket.slice(idx);
      const tailOrFull = tail.length > 0 ? tail : bucket;
      const narrowed = filterMonstersForCreaturePortrait(tailOrFull, creatureImg, displayedLevel);
      const scoredCandidates = narrowed.length > 0 ? narrowed : tailOrFull;

      if (ambiguousDom && scoredCandidates.length > 1) {
        const inTail = scoredCandidates.filter((m) => bucket.indexOf(m) >= idx);
        if (inTail.length > 0) {
          inTail.sort((a, b) => bucket.indexOf(a) - bucket.indexOf(b));
          const pick = inTail[0];
          idx = bucket.indexOf(pick);
          selected = pick;
        }
      } else {
        const rarityFromMonster = (m) => {
          if (isEliteMonster(m)) return 6;
          const tier = Number(m?.tier || 1);
          return Math.max(1, Math.min(5, tier + 1));
        };

        let bestGlobalIdx = -1;
        let bestScore = -Infinity;
        for (let i = 0; i < scoredCandidates.length; i++) {
          const m = scoredCandidates[i];
          const globalIdx = bucket.indexOf(m);
          if (globalIdx < idx) continue;
          let score = 0;
          if (displayedLevel && getLevelFromExp(m.exp || 0) === displayedLevel) score += 100;
          if (isEliteMonster(m) === wantsElite) score += 40;
          if (Boolean(m.shiny) === wantsShiny) score += 20;
          if (Number.isFinite(wantsRarity) && rarityFromMonster(m) === wantsRarity) score += 15;
          score -= (globalIdx - idx) * 0.001;
          if (score > bestScore) {
            bestScore = score;
            bestGlobalIdx = globalIdx;
          }
        }
        if (bestGlobalIdx >= 0) {
          idx = bestGlobalIdx;
          selected = bucket[idx];
        }
      }
    }

    gameIdIndexMap.set(gameId, idx + 1);
    const seq = advancedHoverState.sequence++;
    resolved.push({ imgEl: creatureImg, monster: selected });
    advancedHoverState.debugByImg.set(creatureImg, {
      sequence: seq,
      gameId,
      displayedLevel,
      wantsElite,
      wantsShiny,
      wantsRarity: Number.isFinite(wantsRarity) ? wantsRarity : null,
      ambiguousDom,
      baseIdx,
      finalIdx: idx,
      bucketLength: bucket.length,
      chosenMonsterId: selected?.id || null,
      chosenStats: selected ? {
        hp: selected.hp || 0,
        ad: selected.ad || 0,
        ap: selected.ap || 0,
        armor: selected.armor || 0,
        magicResist: selected.magicResist || 0
      } : null,
      candidates: bucket.map((m, i) => ({
        i,
        id: m.id,
        level: getLevelFromExp(m.exp || 0),
        elite: isEliteMonster(m),
        shiny: Boolean(m.shiny),
        rarity: isEliteMonster(m) ? 6 : Math.max(1, Math.min(5, Number(m?.tier || 1) + 1)),
        hp: m.hp || 0,
        ad: m.ad || 0,
        ap: m.ap || 0,
        armor: m.armor || 0,
        magicResist: m.magicResist || 0
      }))
    });
  }

  return resolved;
}

function rebuildAdvancedHoverResolvedMap() {
  const monsters = getPlayerMonsters();
  const byId = new Map((Array.isArray(monsters) ? monsters : []).map((m) => [String(m.id), m]));
  const visibleImgs = getVisibleInventoryCreatureImgsForHover();

  const depotIdMap =
    typeof window !== 'undefined' && typeof window.depotManager?.getBestiaryCreatureIdMap === 'function'
      ? window.depotManager.getBestiaryCreatureIdMap()
      : null;

  const monsterScrollImgs = [];
  const otherInventoryImgs = [];
  for (const img of visibleImgs) {
    if (img.closest('#monster-scroll')) monsterScrollImgs.push(img);
    else otherInventoryImgs.push(img);
  }

  advancedHoverState.resolvedByImg = new WeakMap();

  for (const img of monsterScrollImgs) {
    const uid = depotIdMap?.get(img);
    let monster = uid != null ? byId.get(String(uid)) : null;
    if (!monster) {
      const button = img.closest('button');
      monster = scoreMatchMonsterForCreatureButton(button, monsters);
    }
    if (monster) advancedHoverState.resolvedByImg.set(img, monster);
  }

  if (otherInventoryImgs.length > 0) {
    const resolved = resolveHoverCreaturesSequentially(otherInventoryImgs, monsters);
    resolved.forEach(({ imgEl, monster }) => {
      if (monster) advancedHoverState.resolvedByImg.set(imgEl, monster);
    });
  }
}

function scoreMatchMonsterForCreatureButton(button, monstersArg) {
  const creatureImg = button?.querySelector?.('img[alt="creature"]');
  if (!creatureImg) return null;
  const gameId = getCreatureGameId(creatureImg);
  if (!gameId) return null;
  let pool = Array.isArray(monstersArg) ? monstersArg.filter((m) => m.gameId === gameId) : [];
  if (pool.length === 0) return null;

  const depotSet = button.closest('#monster-scroll') ? getDepotCreatureIdSetForHover() : null;
  if (depotSet && depotSet.size > 0) {
    pool = pool.filter((m) => !depotSet.has(String(m.id)));
    if (pool.length === 0) return null;
  }

  const levelSpan = button.querySelector('span[translate="no"]');
  const displayedLevel = levelSpan ? parseInt(levelSpan.textContent, 10) : null;
  const slot = creatureImg.closest('.container-slot');
  const wantsElite = inferWantsEliteFromCreatureSlot(slot);
  const wantsShiny = creatureImg.src.includes('-shiny');
  const rarityEl = slot?.querySelector('.has-rarity');
  const wantsRarity = parseInt(rarityEl?.getAttribute('data-rarity') || '', 10);

  const rarityFromMonster = (m) => {
    if (isEliteMonster(m)) return 6;
    const tier = Number(m?.tier || 1);
    return Math.max(1, Math.min(5, tier + 1));
  };

  let poolUse = filterMonstersForCreaturePortrait(pool, creatureImg, displayedLevel);
  if (poolUse.length === 0) poolUse = pool;

  if (
    poolUse.length > 1 &&
    creatureSlotDomAmbiguousDuplicates(slot) &&
    button.closest('#monster-scroll')
  ) {
    const sorted = sortMonstersByVisualOrder(poolUse);
    const k = countSameGameIdPrecedingInMonsterScroll(creatureImg, gameId);
    return sorted[Math.min(k, sorted.length - 1)] || null;
  }

  let best = null;
  let bestScore = -Infinity;
  for (const m of poolUse) {
    let score = 0;
    if (displayedLevel && getLevelFromExp(m.exp || 0) === displayedLevel) score += 100;
    if (isEliteMonster(m) === wantsElite) score += 40;
    if (Boolean(m.shiny) === wantsShiny) score += 20;
    if (Number.isFinite(wantsRarity) && rarityFromMonster(m) === wantsRarity) score += 15;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

/**
 * #monster-scroll: Depot Manager full-grid id map (depot + visual match) — not visible-only sequential,
 * which breaks after search/hidden depot. Other inventory UIs keep sequential over their visible imgs.
 */
function resolveMonsterForButtonOnDemand(button) {
  const creatureImg = button?.querySelector?.('img[alt="creature"]');
  if (!creatureImg) return null;
  const monsters = getPlayerMonsters();

  if (button.closest('#monster-scroll')) {
    const depotMap =
      typeof window !== 'undefined' && typeof window.depotManager?.getBestiaryCreatureIdMap === 'function'
        ? window.depotManager.getBestiaryCreatureIdMap()
        : null;
    if (depotMap) {
      const uid = depotMap.get(creatureImg);
      if (uid != null && Array.isArray(monsters)) {
        const tagged = monsters.find((m) => String(m.id) === String(uid));
        if (tagged) return tagged;
      }
    }
    return scoreMatchMonsterForCreatureButton(button, monsters);
  }

  const visibleImgs = getVisibleInventoryCreatureImgsForHover().filter(
    (img) => !img.closest('#monster-scroll')
  );
  if (visibleImgs.length > 0) {
    const resolved = resolveHoverCreaturesSequentially(visibleImgs, monsters);
    const hit = resolved.find((r) => r.imgEl === creatureImg);
    if (hit?.monster) return hit.monster;
  }

  return scoreMatchMonsterForCreatureButton(button, monsters);
}

function getReactFiberNode(el) {
  if (!el) return null;
  const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'));
  return key ? el[key] : null;
}

function findMonsterIdInObject(value, seen = new Set(), depth = 0) {
  if (!value || typeof value !== 'object' || seen.has(value) || depth > 4) return null;
  seen.add(value);

  // Direct keys commonly used in board/setup objects
  if (typeof value.monsterId === 'string' || typeof value.monsterId === 'number') return value.monsterId;
  if (typeof value.databaseId === 'string' || typeof value.databaseId === 'number') return value.databaseId;
  if (value.piece && (typeof value.piece.monsterId === 'string' || typeof value.piece.monsterId === 'number')) return value.piece.monsterId;

  for (const child of Object.values(value)) {
    const found = findMonsterIdInObject(child, seen, depth + 1);
    if (found != null) return found;
  }
  return null;
}

function resolveMonsterFromReactFiber(button) {
  try {
    const fiber = getReactFiberNode(button);
    if (!fiber) return null;
    const monsters = getPlayerMonsters();
    if (!Array.isArray(monsters) || monsters.length === 0) return null;

    let node = fiber;
    let hops = 0;
    while (node && hops < 35) {
      const props = node.memoizedProps || node.pendingProps || null;
      const maybeId = props ? findMonsterIdInObject(props) : null;
      if (maybeId != null) {
        const match = monsters.find((m) => String(m.id) === String(maybeId));
        if (match) {
          return match;
        }
      }
      node = node.return || null;
      hops += 1;
    }
  } catch (error) {
    // Silent fallback to heuristic resolver.
  }
  return null;
}

function getEquipmentForMonster(monster) {
  if (!monster) return null;
  const equipId = monster.equipId ?? monster.equip?.gameId;
  if (!equipId) return null;

  const equipment = {
    id: equipId,
    name: `Equipment ${equipId}`,
    stat: monster.equip?.stat || null,
    tier: monster.equip?.tier || null
  };

  try {
    const equips = globalThis.state?.player?.getSnapshot?.()?.context?.equips || [];
    const matchedById = equips.find((e) => String(e?.id) === String(equipId));
    const matchedByGameId = equips.find((e) => String(e?.gameId) === String(equipId));
    const matched = matchedById || matchedByGameId;
    if (matched) {
      equipment.stat = equipment.stat || matched.stat || null;
      equipment.tier = equipment.tier || matched.tier || null;
      equipment.id = matched.gameId || equipId;
    }
  } catch (error) {
    // Best effort lookup only.
  }

  try {
    const equipData = globalThis.state?.utils?.getEquipment?.(equipment.id);
    if (equipData?.metadata?.name) {
      equipment.name = equipData.metadata.name;
    }
    if (equipData?.metadata?.spriteId) {
      equipment.spriteId = equipData.metadata.spriteId;
    }
  } catch (error) {
    // Name fallback is good enough.
  }

  return equipment;
}

function getMonsterInfoFromButton(button) {
  const creatureImg = button.querySelector('img[alt="creature"]');
  if (!creatureImg) return null;

  // Best source when Depot Manager tagged a hidden depot slot with unique creature id.
  const slotWithId = button.closest('div.flex[data-depot-creature-id]');
  const taggedId = slotWithId?.getAttribute('data-depot-creature-id');
  const slotIsDepotHidden =
    slotWithId?.getAttribute('data-depot-hidden') === 'true' ||
    (slotWithId && window.getComputedStyle(slotWithId).display === 'none');
  const monsters = getPlayerMonsters();
  if (taggedId && slotIsDepotHidden && Array.isArray(monsters)) {
    const taggedMonster = monsters.find((m) => String(m.id) === String(taggedId));
    if (taggedMonster) {
      const gameIdTagged = getCreatureGameId(creatureImg);
      return {
        gameId: gameIdTagged,
        creatureName: (() => {
          try {
            return globalThis.state?.utils?.getMonster?.(gameIdTagged)?.metadata?.name || `Creature ${gameIdTagged}`;
          } catch (error) {
            return `Creature ${gameIdTagged}`;
          }
        })(),
        level: getLevelFromExp(taggedMonster.exp || 0),
        hp: taggedMonster.hp || 0,
        ad: taggedMonster.ad || 0,
        ap: taggedMonster.ap || 0,
        armor: taggedMonster.armor || 0,
        magicResist: taggedMonster.magicResist || 0,
        equipment: getEquipmentForMonster(taggedMonster)
      };
    }
  }

  const gameId = getCreatureGameId(creatureImg);
  const inMonsterScroll = Boolean(button.closest('#monster-scroll'));
  const monsterFromFiber = resolveMonsterFromReactFiber(button);
  const monsterFromMap = advancedHoverState.resolvedByImg.get(creatureImg);
  const monsterFromOnDemand = resolveMonsterForButtonOnDemand(button);

  // Bestiary grid: depot / visual map must beat React fiber — fiber often points at the wrong duplicate.
  let monster = null;
  if (inMonsterScroll) {
    monster = monsterFromOnDemand || monsterFromMap || monsterFromFiber;
  } else {
    monster = monsterFromFiber || monsterFromMap || monsterFromOnDemand;
  }

  if (!monster) return null;

  const level = (() => {
    try {
      return globalThis.state?.utils?.expToCurrentLevel ? globalThis.state.utils.expToCurrentLevel(monster.exp || 0) : 1;
    } catch (error) {
      return 1;
    }
  })();

  return {
    gameId,
    creatureName: (() => {
      try {
        return globalThis.state?.utils?.getMonster?.(gameId)?.metadata?.name || `Creature ${gameId}`;
      } catch (error) {
        return `Creature ${gameId}`;
      }
    })(),
    level,
    hp: monster.hp || 0,
    ad: monster.ad || 0,
    ap: monster.ap || 0,
    armor: monster.armor || 0,
    magicResist: monster.magicResist || 0,
    equipment: getEquipmentForMonster(monster)
  };
}

function getAbilityInfoForGameId(gameId) {
  if (!gameId) return null;
  try {
    const monsterData = globalThis.state?.utils?.getMonster?.(gameId);
    const skill = monsterData?.metadata?.skill;
    if (!skill) return null;
    const icon = skill.icon || (skill.src ? `https://bestiaryarena.com/assets/spells/${skill.src}.png` : null);
    return {
      name: skill.name || 'Ability',
      icon,
      TooltipContent: skill.TooltipContent || null
    };
  } catch (error) {
    return null;
  }
}

// One grouped console line per ability-tooltip render when hover debug is on —
// see isAdvancedHoverDebugEnabled(). Explains the EN/PT localisation state.
function hoverI18nDebug(...args) {
  if (!isAdvancedHoverDebugEnabled()) return;
  try { console.info('[Mod Settings][hover-i18n]', ...args); } catch (e) { /* noop */ }
}

// "en" | "pt" — matches how the game's locale context keys off `"en" === locale`.
function detectGameLocale() {
  try {
    const lang = (document.documentElement.getAttribute('lang') || '').toLowerCase();
    if (lang.startsWith('pt')) return 'pt';
    if (lang.startsWith('en')) return 'en';
    if (location.pathname.includes('/pt/') || location.pathname.startsWith('/pt')) return 'pt';
  } catch (e) { /* noop */ }
  return 'en';
}

// The game localises ability tooltips through a React context Provider mounted
// high in ITS component tree. globalThis.state.utils.createUIComponent renders
// into a brand-new, detached React root with no Provider above it, so the game's
// useI18n() hook falls back to its DEFAULT context ({ isEn: true, translate: x=>x })
// and every ability description comes out English regardless of /pt/. Pull the
// Provider (and the game's React) out of the webpack registry so we can wrap the
// component in it ourselves. IDs are from the current game build and may change —
// every failure path is logged and we fall back to the plain (English) render.
const GAME_I18N_PROVIDER_MODULE_ID = 27468;
const GAME_REACT_MODULE_IDS = [67294, 72408];
let gameI18nBridge = null;          // set once, on success — { React, LocaleProvider }
let cachedWebpackRequire = null;
let gameI18nBridgeFailLogged = false;

function getWebpackRequire() {
  if (typeof cachedWebpackRequire === 'function') return cachedWebpackRequire;
  const registry = typeof window !== 'undefined' ? window.webpackChunk_N_E : null;
  if (!Array.isArray(registry) || typeof registry.push !== 'function') return null;
  try {
    registry.push([['ba-mod-settings-i18n-probe'], {}, (req) => { cachedWebpackRequire = req; }]);
  } catch (e) { /* noop */ }
  return typeof cachedWebpackRequire === 'function' ? cachedWebpackRequire : null;
}

// Returns { React, LocaleProvider } on success, else null (retries next call —
// webpack may not be ready the first time). Only the first failure is logged.
function getGameI18nBridge() {
  if (gameI18nBridge) return gameI18nBridge;
  const fail = (why) => {
    if (!gameI18nBridgeFailLogged) { gameI18nBridgeFailLogged = true; hoverI18nDebug('bridge unavailable:', why); }
    return null;
  };
  try {
    const webpackRequire = getWebpackRequire();
    if (!webpackRequire) return fail('__webpack_require__ not reachable (webpack not ready or global renamed)');

    const tryRequire = (id) => { try { return webpackRequire(id); } catch (e) { return null; } };

    const i18nMod = tryRequire(GAME_I18N_PROVIDER_MODULE_ID);
    const LocaleProvider = i18nMod && i18nMod.$;
    if (typeof LocaleProvider !== 'function' || !/["']en["']\s*===/.test(String(LocaleProvider))) {
      return fail(`locale Provider not at module ${GAME_I18N_PROVIDER_MODULE_ID} (game build changed?)`);
    }

    let React = null;
    for (const id of GAME_REACT_MODULE_IDS) {
      const mod = tryRequire(id);
      const candidate = mod && (typeof mod.createElement === 'function' ? mod : mod.default);
      if (candidate && typeof candidate.createElement === 'function') { React = candidate; break; }
    }
    if (!React) return fail('game React not resolved from webpack');

    gameI18nBridge = { React, LocaleProvider };
    hoverI18nDebug('bridge ready — game i18n Provider + React resolved from webpack');
    return gameI18nBridge;
  } catch (err) {
    return fail('extraction threw: ' + (err && err.message));
  }
}

function createAdvancedHoverStatRow(label, value, maxValue, barColor = 'rgb(96, 192, 96)') {
  const statRow = document.createElement('div');
  statRow.setAttribute('data-transparent', 'false');
  statRow.className = 'pixel-font-16 whitespace-nowrap text-whiteRegular';

  const topRow = document.createElement('div');
  topRow.className = 'flex justify-between';

  const labelSpan = document.createElement('span');
  labelSpan.textContent = label;
  topRow.appendChild(labelSpan);

  const valueSpan = document.createElement('span');
  valueSpan.className = 'text-right text-whiteExp';
  valueSpan.style.width = '3ch';
  valueSpan.textContent = value.toString();
  topRow.appendChild(valueSpan);

  statRow.appendChild(topRow);

  const barRow = document.createElement('div');
  barRow.className = 'relative';

  const barOuter = document.createElement('div');
  barOuter.className = 'frame-pressed-1 relative h-1 w-full overflow-hidden border border-solid border-black bg-black gene-stats-bar-filled';
  barOuter.style.animationDelay = '700ms';

  const barFillWrap = document.createElement('div');
  barFillWrap.className = 'absolute left-0 top-0 flex h-full w-full';

  const barFill = document.createElement('div');
  barFill.className = 'h-full shrink-0';
  const percentage = Math.min(100, Math.max(0, (value / maxValue) * 100));
  barFill.style.width = `${percentage}%`;
  barFill.style.background = barColor;

  barFillWrap.appendChild(barFill);
  barOuter.appendChild(barFillWrap);

  const barRight = document.createElement('div');
  barRight.className = 'absolute left-full top-1/2 z-[201] -translate-y-1/2';
  barRight.style.display = 'block';

  const skillBar = document.createElement('div');
  skillBar.className = 'relative text-skillBar';

  const spill1 = document.createElement('div');
  spill1.className = 'spill-particles absolute left-full h-px w-0.5 bg-current';
  const spill2 = document.createElement('div');
  spill2.className = 'spill-particles-2 absolute left-full h-px w-0.5 bg-current';

  skillBar.appendChild(spill1);
  skillBar.appendChild(spill2);
  barRight.appendChild(skillBar);

  barRow.appendChild(barOuter);
  barRow.appendChild(barRight);
  statRow.appendChild(barRow);

  return statRow;
}

function createEquipmentIconForTooltip(equipment) {
  if (!equipment?.spriteId) return null;
  const options = {
    itemId: equipment.spriteId,
    stat: equipment.stat || 'ad',
    tier: equipment.tier || 1,
    onClick: () => {}
  };
  const factory = api?.ui?.components?.createItemPortrait;
  if (typeof factory !== 'function') return null;
  try {
    return factory(options);
  } catch (error) {
    return null;
  }
}

function buildAdvancedStatsTooltip(info) {
  const mountedComponents = [];
  const tooltip = document.createElement('div');
  tooltip.className = 'mod-settings-advanced-hover-tooltip';
  tooltip.style.cssText = `
    position: fixed;
    display: none;
    z-index: 10000;
    pointer-events: none;
  `;

  const tooltipContent = document.createElement('div');
  tooltipContent.className = 'frame-pressed-1 surface-dark flex shrink-0 flex-col gap-1.5 px-2 py-1 pb-2';

  if (config.showAdvancedStatsOnHover) {
    // These labels mirror the game's own genes tooltip, which hard-codes them in
    // English on every locale (verified in the game bundle) — so we leave them in
    // English too rather than inventing a translation the game doesn't have. Only
    // content that comes straight from the game (the ability name and description
    // below) is localised, by the game itself.
    tooltipContent.appendChild(createAdvancedHoverStatRow('Hitpoints', info.hp, 20));
    tooltipContent.appendChild(createAdvancedHoverStatRow('Attack', info.ad, 20));
    tooltipContent.appendChild(createAdvancedHoverStatRow('Ability Power', info.ap, 20));
    tooltipContent.appendChild(createAdvancedHoverStatRow('Armor', info.armor, 20));
    tooltipContent.appendChild(createAdvancedHoverStatRow('Magic Resist', info.magicResist, 20));

    const equipmentRow = document.createElement('div');
    equipmentRow.className = 'flex items-center gap-2 pt-1';
    const equipmentLabel = document.createElement('span');
    equipmentLabel.className = 'pixel-font-16 text-whiteRegular';
    equipmentLabel.textContent = t('mods.betterUI.hoverEquipmentLabel');
    equipmentRow.appendChild(equipmentLabel);

    const equipIcon = createEquipmentIconForTooltip(info.equipment);
    if (equipIcon) {
      equipmentRow.appendChild(equipIcon);
    } else {
      const noEquip = document.createElement('span');
      noEquip.className = 'pixel-font-16 text-whiteDark';
      noEquip.textContent = 'none';
      equipmentRow.appendChild(noEquip);
    }
    tooltipContent.appendChild(equipmentRow);
  }

  if (config.showAbilityOnHover) {
    const abilityInfo = getAbilityInfoForGameId(info.gameId);
    if (abilityInfo) {
      if (config.showAdvancedStatsOnHover) {
        const divider = document.createElement('div');
        divider.style.cssText = 'height: 1px; background: rgba(255,255,255,0.2); margin: 2px 0;';
        tooltipContent.appendChild(divider);
      }

      const abilityHeader = document.createElement('div');
      abilityHeader.className = 'flex items-center gap-2 pt-1';
      const abilityLabel = document.createElement('span');
      abilityLabel.className = 'pixel-font-16 text-whiteExp';
      abilityLabel.textContent = abilityInfo.name || 'Ability';
      abilityHeader.appendChild(abilityLabel);
      tooltipContent.appendChild(abilityHeader);

      const pushAbilityBlock = (title, awaken) => {
        const root = document.createElement('div');
        root.classList.add('tooltip-prose');
        root.classList.add('pixel-font-14');
        root.style.cssText = 'max-width: 200px; color: #fff; line-height: 1.1;';
        tooltipContent.appendChild(root);

        const createUIComponent = globalThis.state?.utils?.createUIComponent;
        if (typeof createUIComponent !== 'function' || !abilityInfo.TooltipContent) {
          root.textContent = t('mods.betterUI.hoverAbilityUnavailable');
          root.className = 'pixel-font-14 text-whiteDark';
          hoverI18nDebug('ability block: createUIComponent / TooltipContent unavailable');
          return;
        }

        const props = awaken ? { awaken: true } : undefined;
        const gameLocale = detectGameLocale();
        // Wrap the game's TooltipContent in its own locale Provider so its
        // useI18n() hook sees the real locale instead of the detached-root default
        // (which is always English). Only needed off the English locale.
        let renderComponent = abilityInfo.TooltipContent;
        let localeWrapped = false;
        if (gameLocale !== 'en') {
          const bridge = getGameI18nBridge();
          if (bridge) {
            const { React, LocaleProvider } = bridge;
            const Inner = abilityInfo.TooltipContent;
            renderComponent = (innerProps) =>
              React.createElement(LocaleProvider, { locale: gameLocale },
                React.createElement(Inner, innerProps));
            localeWrapped = true;
          }
        }

        try {
          const component = props
            ? createUIComponent(root, renderComponent, props)
            : createUIComponent(root, renderComponent);
          if (component && typeof component.mount === 'function') {
            component.mount();
            mountedComponents.push(component);
            const blockquotes = root.querySelectorAll('blockquote');
            blockquotes.forEach((bq) => {
              bq.style.setProperty('font-size', '10px', 'important');
            });
          } else {
            root.textContent = t('mods.betterUI.hoverAbilityUnavailable');
            root.className = 'pixel-font-14 text-whiteDark';
          }
        } catch (error) {
          root.textContent = t('mods.betterUI.hoverAbilityUnavailable');
          root.className = 'pixel-font-14 text-whiteDark';
          hoverI18nDebug('ability block: render threw —', error && error.message);
        }

        if (isAdvancedHoverDebugEnabled()) {
          // React 18 createRoot().render() is async — read the text on the next
          // tick so the sample reflects what actually rendered.
          setTimeout(() => {
            const sample = (root.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 140);
            hoverI18nDebug({
              gameId: info.gameId,
              gameLocale,
              localeWrapped,
              bridge: gameLocale === 'en'
                ? 'not needed (English)'
                : (getGameI18nBridge() ? 'active' : 'UNAVAILABLE — ability text falls back to English'),
              looksPortuguese: /\b(habilidade|alvo|inimig|ataqu|caus\w+ dano|cura\w*|adaga|torna|fica|aliad)/i.test(sample),
              renderedTextSample: sample
            });
          }, 50);
        }
      };

      pushAbilityBlock('Awakened', true);
    }
  }

  tooltip.appendChild(tooltipContent);

  return {
    tooltip,
    cleanup: () => {
      mountedComponents.forEach((component) => {
        try {
          component?.unmount?.();
        } catch (error) {
          // Best effort cleanup.
        }
      });
    }
  };
}

function buildEquipmentEffectTooltip(gameId, tier = 1) {
  if (gameId == null) return null;
  let equipData = null;
  try {
    equipData = globalThis.state?.utils?.getEquipment?.(gameId);
  } catch (error) {
    return null;
  }
  if (!equipData) return null;

  const effectTier =
    window.equipmentDatabase?.clampEquipmentTier?.(tier) ??
    (Number.isFinite(Number(tier)) ? Math.min(5, Math.max(1, Number(tier))) : 1);

  const mountedComponents = [];
  const tooltip = document.createElement('div');
  tooltip.className = 'mod-settings-advanced-hover-tooltip';
  tooltip.style.cssText = `
    position: fixed;
    display: none;
    z-index: 10000;
    pointer-events: none;
  `;

  const tooltipContent = document.createElement('div');
  tooltipContent.className = 'frame-pressed-1 surface-dark flex shrink-0 flex-col gap-1.5 px-2 py-1 pb-2';

  const abilityHeader = document.createElement('div');
  abilityHeader.className = 'flex items-center gap-2 pt-1';
  const abilityLabel = document.createElement('span');
  abilityLabel.className = 'pixel-font-16 text-whiteExp';
  abilityLabel.textContent = equipData?.metadata?.name || 'Equipment';
  abilityHeader.appendChild(abilityLabel);
  tooltipContent.appendChild(abilityHeader);

  const root = document.createElement('div');
  root.classList.add('tooltip-prose');
  root.classList.add('pixel-font-14');
  root.style.cssText = 'max-width: 200px; color: #e6d7b0; line-height: 1.1;';
  tooltipContent.appendChild(root);

  if (equipData?.metadata?.description) {
    root.innerHTML = equipData.metadata.description;
  } else if (equipData?.metadata?.EffectComponent) {
    const component = window.equipmentDatabase?.mountEquipmentEffectComponent?.(
      root,
      equipData.metadata.EffectComponent,
      effectTier
    );
    if (component) {
      mountedComponents.push(component);
      root.querySelectorAll('blockquote').forEach((bq) => {
        bq.style.setProperty('font-size', '10px', 'important');
      });
    } else {
      root.textContent = t('mods.betterUI.hoverEffectUnavailable');
      root.className = 'pixel-font-14 text-whiteDark';
    }
  } else {
    root.textContent = t('mods.betterUI.hoverNoDescription');
    root.className = 'pixel-font-14 text-whiteDark';
  }

  tooltip.appendChild(tooltipContent);

  return {
    tooltip,
    cleanup: () => {
      mountedComponents.forEach((component) => {
        try {
          component?.unmount?.();
        } catch (error) {
          // Best effort cleanup.
        }
      });
    }
  };
}

function attachEquipmentAbilityHoverTooltip(button) {
  if (!button || button.dataset.equipmentEffectHoverAttached === 'true') return;
  if (!config.showAbilityOnHover) return;
  const grid = resolveEquipmentHoverGrid();
  if (!grid || !grid.contains(button) || !isEquipmentHoverCandidateButton(button)) return;

  /** @type {ReturnType<typeof setTimeout> | null} */
  let showTimeout = null;

  const destroyTooltip = () => {
    if (showTimeout) {
      clearTimeout(showTimeout);
      showTimeout = null;
    }
    if (advancedHoverState.activeButton === button) {
      destroyActiveAdvancedHoverTooltip();
    }
  };

  const show = () => {
    if (showTimeout) clearTimeout(showTimeout);
    const token = ++advancedHoverState.activeToken;
    destroyActiveAdvancedHoverTooltip();
    showTimeout = setTimeout(() => {
      showTimeout = null;
      if (token !== advancedHoverState.activeToken) return;
      destroyTooltip();
      const equipGameId = resolveEquipmentGameIdFromInventoryButton(button);
      if (equipGameId == null) return;
      const tier = getEquipmentTierFromInventoryButton(button);
      const built = buildEquipmentEffectTooltip(equipGameId, tier);
      if (!built) return;
      advancedHoverState.activeTooltip = built.tooltip;
      advancedHoverState.activeCleanup = built.cleanup;
      advancedHoverState.activeButton = button;
      presentAdvancedStatsTooltip(advancedHoverState.activeTooltip, button);
    }, TIMEOUT_DELAYS.HOVER_TOOLTIP_SHOW);
  };
  const hide = () => {
    destroyTooltip();
  };
  const move = () => {
    if (advancedHoverState.activeButton === button && advancedHoverState.activeTooltip && advancedHoverState.activeTooltip.style.display === 'block') {
      positionAdvancedStatsTooltip(advancedHoverState.activeTooltip, button);
    }
  };

  button.addEventListener('mouseenter', show);
  button.addEventListener('mouseleave', hide);
  button.addEventListener('mousemove', move);

  button.dataset.equipmentEffectHoverAttached = 'true';
  button._equipmentEffectHover = {
    get tooltip() {
      return advancedHoverState.activeButton === button ? advancedHoverState.activeTooltip : null;
    },
    show,
    hide,
    move,
    cleanup: destroyTooltip
  };
}

function ensureEquipmentHoverDelegation() {
  if (equipmentHoverDelegationState.delegatedBound || !config.showAbilityOnHover) return;
  const handler = (event) => {
    if (!config.showAbilityOnHover) return;
    const grid = resolveEquipmentHoverGrid();
    if (!grid) return;
    const button = event.target?.closest?.('button');
    if (!button || !grid.contains(button)) return;
    if (!isEquipmentHoverCandidateButton(button)) return;
    if (button.dataset.equipmentEffectHoverAttached === 'true') return;
    attachEquipmentAbilityHoverTooltip(button);
  };
  document.addEventListener('mouseover', handler, true);
  equipmentHoverDelegationState.delegatedHandler = handler;
  equipmentHoverDelegationState.delegatedBound = true;
}

function teardownEquipmentHoverDelegation() {
  if (!equipmentHoverDelegationState.delegatedBound || !equipmentHoverDelegationState.delegatedHandler) return;
  document.removeEventListener('mouseover', equipmentHoverDelegationState.delegatedHandler, true);
  equipmentHoverDelegationState.delegatedHandler = null;
  equipmentHoverDelegationState.delegatedBound = false;
}

function positionAdvancedStatsTooltip(tooltip, button) {
  const rect = button.getBoundingClientRect();
  const tooltipRect = tooltip.getBoundingClientRect();

  let left = rect.right + 8;
  let top = rect.top;

  if (left + tooltipRect.width > window.innerWidth - 8) {
    left = rect.left - tooltipRect.width - 8;
  }
  if (top + tooltipRect.height > window.innerHeight - 8) {
    top = window.innerHeight - tooltipRect.height - 8;
  }
  if (top < 8) top = 8;

  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

// Show + place the hover tooltip, then keep it placed as its content settles.
// The ability block mounts a game React component asynchronously, so its height
// at first paint is smaller than final — without this the tooltip renders clipped
// at the bottom of the viewport and only jumps up once a mousemove re-positions
// it. Position once now, again after layout, and on every resize.
function presentAdvancedStatsTooltip(tooltip, button) {
  document.body.appendChild(tooltip);
  tooltip.style.visibility = 'hidden';
  tooltip.style.display = 'block';
  positionAdvancedStatsTooltip(tooltip, button);
  tooltip.style.visibility = '';

  const reposition = () => {
    if (advancedHoverState.activeTooltip === tooltip && document.body.contains(tooltip)) {
      positionAdvancedStatsTooltip(tooltip, button);
    }
  };
  requestAnimationFrame(() => { reposition(); requestAnimationFrame(reposition); });

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(reposition);
    try { ro.observe(tooltip); } catch (error) { /* noop */ }
    advancedHoverState.activeResizeObserver = ro;
  }
}

function attachAdvancedStatsTooltip(button) {
  if (!button || button.dataset.advancedStatsHoverAttached === 'true') return;
  if (!isInventoryCreatureButton(button)) return;

  /** @type {ReturnType<typeof setTimeout> | null} */
  let showTimeout = null;

  const destroyTooltip = () => {
    if (showTimeout) {
      clearTimeout(showTimeout);
      showTimeout = null;
    }
    if (advancedHoverState.activeButton === button) {
      destroyActiveAdvancedHoverTooltip();
    }
  };

  const show = () => {
    if (showTimeout) clearTimeout(showTimeout);
    const token = ++advancedHoverState.activeToken;
    // Ensure only one tooltip can ever exist while hovering between slots.
    destroyActiveAdvancedHoverTooltip();
    showTimeout = setTimeout(() => {
      showTimeout = null;
      if (token !== advancedHoverState.activeToken) return;
      // Always rebuild fresh so stats are up to date when hovering.
      destroyTooltip();
      rebuildAdvancedHoverResolvedMap();
      logHoveredCreatureResolutionCompare(button);
      const info = getMonsterInfoFromButton(button);
      if (!info) return;
      const built = buildAdvancedStatsTooltip(info);
      advancedHoverState.activeTooltip = built.tooltip;
      advancedHoverState.activeCleanup = built.cleanup;
      advancedHoverState.activeButton = button;
      presentAdvancedStatsTooltip(advancedHoverState.activeTooltip, button);
    }, TIMEOUT_DELAYS.HOVER_TOOLTIP_SHOW);
  };
  const hide = () => {
    destroyTooltip();
  };
  const move = () => {
    if (advancedHoverState.activeButton === button && advancedHoverState.activeTooltip && advancedHoverState.activeTooltip.style.display === 'block') {
      positionAdvancedStatsTooltip(advancedHoverState.activeTooltip, button);
    }
  };

  button.addEventListener('mouseenter', show);
  button.addEventListener('mouseleave', hide);
  button.addEventListener('mousemove', move);

  button.dataset.advancedStatsHoverAttached = 'true';
  button._advancedStatsHover = {
    get tooltip() { return advancedHoverState.activeButton === button ? advancedHoverState.activeTooltip : null; },
    show,
    hide,
    move,
    cleanup: destroyTooltip
  };
}

function isCreatureHoverTooltipEnabled() {
  return Boolean(config.showAdvancedStatsOnHover || config.showAbilityOnHover);
}

function ensureAdvancedHoverDelegation() {
  if (advancedHoverState.delegatedBound) return;
  const handler = (event) => {
    if (!isCreatureHoverTooltipEnabled()) return;
    const button = event.target?.closest?.('button[data-picked]');
    if (!button || !isInventoryCreatureButton(button)) return;
    if (button.dataset.advancedStatsHoverAttached === 'true') return;
    rebuildAdvancedHoverResolvedMap();
    attachAdvancedStatsTooltip(button);
  };
  document.addEventListener('mouseover', handler, true);
  advancedHoverState.delegatedHandler = handler;
  advancedHoverState.delegatedBound = true;
}

function teardownAdvancedHoverDelegation() {
  if (!advancedHoverState.delegatedBound || !advancedHoverState.delegatedHandler) return;
  document.removeEventListener('mouseover', advancedHoverState.delegatedHandler, true);
  advancedHoverState.delegatedHandler = null;
  advancedHoverState.delegatedBound = false;
}

/** After either hover toggle is switched off: rebuild if the other is still on, else tear down. */
function resyncCreatureHoverTooltips() {
  removeAdvancedStatsOnHover();
  if (isCreatureHoverTooltipEnabled()) applyAdvancedStatsOnHover();
}

function applyAdvancedStatsOnHover() {
  if (isCreatureHoverTooltipEnabled()) {
    rebuildAdvancedHoverResolvedMap();
    getCreatureHoverTargetButtons().forEach(attachAdvancedStatsTooltip);
    ensureAdvancedHoverDelegation();
  }
  if (config.showAbilityOnHover) {
    getEquipmentHoverTargetButtons().forEach(attachEquipmentAbilityHoverTooltip);
    ensureEquipmentHoverDelegation();
  }
}

function removeAdvancedStatsOnHover() {
  teardownAdvancedHoverDelegation();
  teardownEquipmentHoverDelegation();
  destroyActiveAdvancedHoverTooltip();
  document.querySelectorAll('button[data-advanced-stats-hover-attached="true"]').forEach((button) => {
    const refs = button._advancedStatsHover;
    if (refs) {
      button.removeEventListener('mouseenter', refs.show);
      button.removeEventListener('mouseleave', refs.hide);
      button.removeEventListener('mousemove', refs.move);
      refs.cleanup?.();
      refs.tooltip?.remove();
      delete button._advancedStatsHover;
    }
    button.removeAttribute('data-advanced-stats-hover-attached');
  });
  document.querySelectorAll('button[data-equipment-effect-hover-attached="true"]').forEach((button) => {
    const refs = button._equipmentEffectHover;
    if (refs) {
      button.removeEventListener('mouseenter', refs.show);
      button.removeEventListener('mouseleave', refs.hide);
      button.removeEventListener('mousemove', refs.move);
      refs.cleanup?.();
      refs.tooltip?.remove();
      delete button._equipmentEffectHover;
    }
    button.removeAttribute('data-equipment-effect-hover-attached');
  });
}

// =======================
// 10. Shiny Enemies
// =======================

// Helper: Resolve combat/database id from a board entity (native + custom villains).
function resolveBoardEntityGameId(entity) {
  if (!entity || typeof entity !== 'object') return null;
  const raw = entity.gameId ?? entity.monsterId ?? entity.databaseId
    ?? entity.metadata?.gameId ?? entity.metadata?.id;
  const gameId = Number(raw);
  return Number.isFinite(gameId) ? gameId : null;
}

function safeGetMonster(gameId) {
  if (gameId == null || !globalThis.state?.utils?.getMonster) return null;
  try {
    return globalThis.state.utils.getMonster(gameId);
  } catch (_) {
    return null;
  }
}

function isBoardVillainEntity(entity) {
  return !!entity && entity.villain === true;
}

// Helper: Get sprite ID from monster metadata (handles item-type monsters)
function getSpriteIdForEnemy(enemy) {
  if (!enemy || typeof enemy !== 'object') return null;

  if (enemy.outfitSpriteId != null) {
    const outfitSpriteId = Number(enemy.outfitSpriteId);
    if (Number.isFinite(outfitSpriteId)) return outfitSpriteId;
  }

  const gameId = resolveBoardEntityGameId(enemy);
  if (gameId == null) return null;

  let spriteId = gameId;
  const monster = safeGetMonster(gameId);
  if (monster?.metadata?.spriteId != null) {
    spriteId = monster.metadata.spriteId;
  }
  return spriteId;
}

function getEnemyCreatureName(enemy) {
  if (!enemy || typeof enemy !== 'object') return null;
  const gameId = resolveBoardEntityGameId(enemy);
  const monster = gameId != null ? safeGetMonster(gameId) : null;
  return monster?.metadata?.name ?? enemy.nickname ?? enemy.name ?? null;
}

// Helper: Extract sprite ID from DOM element's class list
function extractSpriteIdFromClasses(element) {
  const classList = Array.from(element.classList);
  const idClass = classList.find(cls => cls.startsWith('id-'));
  return idClass ? idClass.replace('id-', '') : null;
}

// Helper: Check if creature is in the unobtainable list
// Handles numbered variants like "Dwarf Henchman 4" only — not distinct species that share a prefix (e.g. "Orc" vs "Orc Spearman")
function isCreatureUnobtainable(creatureName) {
  if (!creatureName) return false;
  const UNOBTAINABLE_CREATURES = window.creatureDatabase?.UNOBTAINABLE_CREATURES || [];
  const creatureNameLower = creatureName.toLowerCase();
  return UNOBTAINABLE_CREATURES.some(c => {
    const unobtainableLower = c.toLowerCase();
    if (unobtainableLower === creatureNameLower) return true;
    if (!creatureNameLower.startsWith(unobtainableLower + ' ')) return false;
    const suffix = creatureNameLower.slice(unobtainableLower.length + 1);
    return /^\d+$/.test(suffix);
  });
}

// Helper: Skip shiny enemy overlay when the creature has no shiny sprite assets
function shouldSkipShinyEnemy(creatureName) {
  if (!creatureName) return false;
  if (isCreatureUnobtainable(creatureName)) return true;
  return window.creatureDatabase?.creatureHasShinyVariant?.(creatureName) === false;
}

// Helper: Check if a battle container is an enemy (red health bar)
function isEnemyByHealthBar(battleContainer) {
  const healthBar = battleContainer.querySelector('.h-full.shrink-0');
  return healthBar && healthBar.style.background &&
         healthBar.style.background.includes('rgb(255, 102, 102)');
}

// =======================
// Easter Egg: Demon skin roll for The Annihilator Quest
// =======================
// Skins enemies with the game's own native Demon outfit: swaps each enemy sprite's
// `id-<outfitId>` class for Demon's, so the native sizing/animation CSS does the rest.
// Native Demon art: https://bestiaryarena.com/assets/OUTFIT/35-idle.webp
const EASTER_EGG_DEMON_OUTFIT_ID = 35;
const EASTER_EGG_DEMON_ORIGINAL_ID_ATTR = 'easterEggOriginalIdClass';
const EASTER_EGG_DEMON_CHANCE = 0.05;
const EASTER_EGG_ANNIHILATOR_QUEST_NAME = 'The Annihilator Quest';

// Each demon-skinned enemy independently rolls this chance, once, to shout a taunt above
// its own sprite for a few seconds.
const EASTER_EGG_SHOUT_CHANCE = 0.5;
const EASTER_EGG_SHOUT_DURATION_MS = 5000;
const EASTER_EGG_SHOUT_CLASS = 'easter-egg-demon-shout';
const EASTER_EGG_DEMON_QUOTES = [
  'Your soul will be mine!',
  'CHAMEK ATH UTHUL ARAK!',
  'I SMELL FEEEEAAAAAR!',
  'Your resistance is futile!',
  'MUHAHAHAHA!'
];
let easterEggShoutStylesEnsured = false;
let easterEggLastSpriteSummaryLog = '';

let easterEggDemonObserver = null;
let easterEggNewGameUnsub = null;
let easterEggEndGameUnsub = null;
let easterEggActiveThisBattle = false;
let easterEggBattleWorld = null;

function isAnnihilatorQuestRoomActive() {
  try {
    const selectedRoom = globalThis.state?.board?.getSnapshot()?.context?.selectedMap?.selectedRoom;
    if (!selectedRoom) return false;
    const roomNames = globalThis.state?.utils?.ROOM_NAME || {};
    const roomName = selectedRoom.name || roomNames[selectedRoom.id] || '';
    return roomName === EASTER_EGG_ANNIHILATOR_QUEST_NAME;
  } catch (error) {
    console.warn('[Mod Settings] Error checking Annihilator Quest room:', error);
    return false;
  }
}

// Same fixed-position, tile-anchored floating-text approach as Quests.js's sign-reader
// bubble (right-click "read" feedback) — mounted on document.body (escapes per-tile
// z-index stacking) and positioned from the anchor's own getBoundingClientRect(), but red
// instead of green and auto-removed after EASTER_EGG_SHOUT_DURATION_MS instead of staying
// until dismissed.
function ensureEasterEggShoutStyles() {
  if (easterEggShoutStylesEnsured) return;
  const styleId = `${EASTER_EGG_SHOUT_CLASS}-styles`;
  if (document.getElementById(styleId)) {
    easterEggShoutStylesEnsured = true;
    return;
  }
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = `
    .${EASTER_EGG_SHOUT_CLASS} {
      position: fixed;
      transform: translate(-50%, -100%);
      width: max-content;
      max-width: 220px;
      pointer-events: none;
      z-index: 2147483647;
      text-align: center;
      font-size: 16px;
      line-height: 1.2;
      color: #ff3b3b;
      text-shadow: -1px 0 #000, 1px 0 #000, 0 -1px #000, 0 1px #000;
      user-select: none;
    }
  `;
  document.head.appendChild(style);
  easterEggShoutStylesEnsured = true;
}

function showEasterEggDemonShout(anchorElement) {
  if (!anchorElement) return;
  try {
    ensureEasterEggShoutStyles();
    const rect = anchorElement.getBoundingClientRect();
    const quote = EASTER_EGG_DEMON_QUOTES[Math.floor(Math.random() * EASTER_EGG_DEMON_QUOTES.length)];
    const bubble = document.createElement('div');
    bubble.className = `${EASTER_EGG_SHOUT_CLASS} pixel-font-16 revert-pixel-font-spacing`;
    bubble.style.left = `${rect.left + rect.width / 2}px`;
    bubble.style.top = `${rect.top + 14}px`;
    bubble.textContent = quote;
    document.body.appendChild(bubble);
    console.log(
      `[Mod Settings] Easter Egg: shout bubble mounted "${quote}" at ` +
      `(${Math.round(rect.left + rect.width / 2)}, ${Math.round(rect.top - 6)}) ` +
      `[anchor rect: ${Math.round(rect.width)}x${Math.round(rect.height)}]`
    );
    setTimeout(() => {
      if (bubble.parentNode) bubble.remove();
    }, EASTER_EGG_SHOUT_DURATION_MS + 60);
  } catch (error) {
    console.error('[Mod Settings] Error showing Easter Egg demon shout:', error);
  }
}

// Renames every live enemy actor to "Demon" (Lv.666), matching custom-battles.js's own
// applyConfiguredActorDisplayNames — mutating actor.name/nickname/metadata.name on a LIVE
// world.grid.actors entry is enough for React to re-render the outlined HUD name+level
// tag through the canvas font pipeline, no DOM/canvas manipulation needed. Renamed once
// per actor object (a plain marker property on the actor itself, harmless — actors are
// discarded after the battle) so repeated observer passes don't reprocess it.
// NOTE: unlike the sprite skin (pure CSS), actor.level is also read elsewhere for combat
// math on a freshly-created actor — here the actor already exists mid-battle and this
// quest's outcome is resolved server-side (RunTracker reads serverResults after the
// fact), so this should only affect the displayed label, not the already-decided result.
// Watch for HP-bar/stat-tooltip weirdness if that assumption turns out wrong.
function applyDemonEasterEggRenames() {
  if (!easterEggActiveThisBattle) return;
  try {
    let actors = easterEggBattleWorld?.grid?.actors;
    if (!Array.isArray(actors) || !actors.length) {
      const ctx = globalThis.state?.board?.getSnapshot?.()?.context;
      actors = ctx?.world?.grid?.actors;
    }
    if (!Array.isArray(actors) || !actors.length) {
      console.warn('[Mod Settings] Easter Egg: no live actors found to rename (neither event.world nor ctx.world had any)');
      return;
    }

    actors.forEach((actor) => {
      if (!actor || actor.villain !== true) return;
      if (actor.__easterEggDemonRenamed) return;
      actor.__easterEggDemonRenamed = true;

      const originalName = String(actor.name || actor.nickname || '').trim() || 'unknown';
      const originalLevel = actor.level;
      try {
        actor.name = 'Demon';
        actor.nickname = 'Demon';
        if (actor.metadata && typeof actor.metadata === 'object') {
          actor.metadata.name = 'Demon';
        }
        actor.level = 666;
        console.log(
          `[Mod Settings] Easter Egg: renamed "${originalName}" (Lv.${originalLevel}) to "Demon" (Lv.666)`
        );
      } catch (error) {
        console.warn(`[Mod Settings] Easter Egg: failed to rename actor "${originalName}"`, error);
      }
    });
  } catch (error) {
    console.error('[Mod Settings] Error renaming Easter Egg demon actors:', error);
  }
}

function swapSpriteToDemonOutfit(sprite) {
  const demonIdClass = `id-${EASTER_EGG_DEMON_OUTFIT_ID}`;
  if (sprite.classList.contains(demonIdClass)) return;
  const previousIdClass = Array.from(sprite.classList).find((cls) => /^id-\d+$/.test(cls));
  if (previousIdClass && !sprite.dataset[EASTER_EGG_DEMON_ORIGINAL_ID_ATTR]) {
    sprite.dataset[EASTER_EGG_DEMON_ORIGINAL_ID_ATTR] = previousIdClass;
  }
  if (previousIdClass) sprite.classList.remove(previousIdClass);
  sprite.classList.add(demonIdClass);
}

// The game rewrites a sprite's whole class string when it starts/stops moving, which puts
// the original id back. Swap again straight from the mutation callback (no throttle) so
// it happens before the browser paints.
const easterEggClassObserver = new MutationObserver((mutations) => {
  if (!easterEggActiveThisBattle) return;
  mutations.forEach(({ target }) => swapSpriteToDemonOutfit(target));
});

// Tags every currently-rendered enemy creature's .sprite.outfit with the demon overlay
// class. Re-run on a light MutationObserver (same enemy-detection approach as
// applyShinyEnemies: red health bar under a [data-name] container) so newly-spawned or
// re-rendered enemy sprites pick up the skin too, for the whole battle.
function applyDemonEasterEggSprites() {
  if (!easterEggActiveThisBattle) return;
  if (isBlockedByAnalysisMods()) return;
  try {
    applyDemonEasterEggRenames();

    let enemyContainerCount = 0;
    let spriteCount = 0;
    document.querySelectorAll('[data-name]').forEach((container) => {
      if (container.closest('[role="dialog"]')) return;
      if (!isEnemyByHealthBar(container)) return;
      enemyContainerCount++;
      container.querySelectorAll('.sprite.outfit').forEach((sprite) => {
        spriteCount++;
        // The transform-flash effect is triggered from applyDemonEasterEggRenames()
        // instead, keyed off the live actor's own tileIndex — a real board coordinate,
        // unlike this sprite's DOM rect (see that function; also fixes the shout bubble
        // anchor below, which needs a real on-screen box, just not a tile index).
        swapSpriteToDemonOutfit(sprite);
        // Re-observing the same node just replaces its options, so this is safe every pass.
        easterEggClassObserver.observe(sprite, { attributes: true, attributeFilter: ['class'] });
        // Roll the shout exactly once per sprite DOM node — the node persists for the
        // whole battle (position updates via CSS transform, not re-mounting), so a
        // dataset marker set here survives every later re-sync pass without re-rolling.
        if (!sprite.dataset.easterEggShoutRolled) {
          sprite.dataset.easterEggShoutRolled = '1';
          const shoutRoll = Math.random();
          const shoutHit = shoutRoll < EASTER_EGG_SHOUT_CHANCE;
          console.log(
            `[Mod Settings] Easter Egg shout roll for "${container.getAttribute('data-name') || 'unknown'}": ` +
            `${shoutRoll.toFixed(4)} (need < ${EASTER_EGG_SHOUT_CHANCE}) — ${shoutHit ? 'HIT, shouting' : 'no hit'}`
          );
          if (shoutHit) {
            showEasterEggDemonShout(sprite);
          }
        }
      });
    });
    if (enemyContainerCount > 0) {
      const summary = `${spriteCount}-${enemyContainerCount}`;
      if (summary !== easterEggLastSpriteSummaryLog) {
        easterEggLastSpriteSummaryLog = summary;
        console.log(`[Mod Settings] Easter Egg: ${spriteCount} demon sprite(s) tagged across ${enemyContainerCount} enemy container(s)`);
      }
    } else if (easterEggLastSpriteSummaryLog) {
      easterEggLastSpriteSummaryLog = '';
      console.log('[Mod Settings] Easter Egg: no enemy containers found this pass (0 demon sprites tagged)');
    }
  } catch (error) {
    console.error('[Mod Settings] Error applying Easter Egg demon sprites:', error);
  }
}

function removeDemonEasterEggSprites() {
  try {
    easterEggClassObserver.disconnect();
    document.querySelectorAll('[data-easter-egg-original-id-class]').forEach((sprite) => {
      const originalIdClass = sprite.dataset[EASTER_EGG_DEMON_ORIGINAL_ID_ATTR];
      const currentIdClass = Array.from(sprite.classList).find((cls) => /^id-\d+$/.test(cls));
      if (currentIdClass && currentIdClass !== originalIdClass) sprite.classList.remove(currentIdClass);
      if (originalIdClass) sprite.classList.add(originalIdClass);
      delete sprite.dataset[EASTER_EGG_DEMON_ORIGINAL_ID_ATTR];
      delete sprite.dataset.easterEggShoutRolled;
    });
    document.querySelectorAll(`.${EASTER_EGG_SHOUT_CLASS}`).forEach((bubble) => bubble.remove());
    easterEggLastSpriteSummaryLog = '';
  } catch (error) {
    console.error('[Mod Settings] Error removing Easter Egg demon sprites:', error);
  }
}

// The store emits exactly one `newGame` per battle, so every call is one roll.
function handleEasterEggBattleStart(source, event) {
  if (!config.enableEasterEggs || isBlockedByAnalysisMods()) return;
  allyEggPaused = false;
  // custom-battles.js's own getActiveBattleWorld() prefers the world handed directly by
  // the newGame event over re-reading state.board's context afterwards — the
  // rename step silently found zero live actors because ctx.world isn't reliably
  // repopulated after the fact, only the event payload carries it.
  if (event?.world?.grid?.actors) {
    followAllyEggTeam(event.world);
    easterEggBattleWorld = event.world;
  }
  // Clear any demon skin left over from a previous battle in case that battle's
  // endGame never fired.
  easterEggActiveThisBattle = false;
  removeDemonEasterEggSprites();

  if (!isAnnihilatorQuestRoomActive()) {
    console.log(`[Mod Settings] Easter Egg (${source}): not The Annihilator Quest, skipping roll`);
    return;
  }

  const roll = Math.random();
  easterEggActiveThisBattle = roll < EASTER_EGG_DEMON_CHANCE;
  console.log(
    `[Mod Settings] Easter Egg (${source}): rolled ${roll.toFixed(4)} (need < ${EASTER_EGG_DEMON_CHANCE}) — ` +
    `${easterEggActiveThisBattle ? 'HIT, applying demon skin' : 'no hit'}`
  );
  if (easterEggActiveThisBattle) {
    // Rename now, before the name labels first render: a label only picks up a later
    // rename when something else re-renders it (HP change etc.).
    applyDemonEasterEggRenames();
    scheduleTimeout(() => applyDemonEasterEggSprites(), 100);
  }
}

// =======================
// Easter Egg: your own character walks the board as an ally
// =======================
// Same idea as the King of the Hill king: a decoration, not a board actor, drawn exactly like his animated
// `sprite`. The server renders any look as a sheet at
//   https://api.bestiaryarena.com/sprites/<version>/playerLook/<outfit>-<head>-<body>-<legs>-<feet>-<mount>/{idle,moving}.png
// (mount 0 = none). Columns are the directions north, east, south, west; rows are the animation frames
// (idle 1 row, moving 8 rows of 300 ms). The game's own `.sprite.outfit` CSS picks the column from the
// direction class, so the markup below is the same as the game's sprite component.
const ALLY_EGG_TILES = [31, 46];
// Tile 46 is the tile straight below tile 31 on the board, so walking there is "south" and back is "north".
const ALLY_EGG_WALK_DIRECTIONS = ['north', 'south']; // direction when arriving at slot 0 / slot 1
const ALLY_EGG_REST_DIRECTION = 'east';
const ALLY_EGG_ID = 'mod-settings-ally-egg';
const ALLY_EGG_HUD_ID = 'mod-settings-ally-egg-hud';
const ALLY_EGG_HUD_Z = 20000; // the game's ACTOR_HUD_ALIVE layer
const ALLY_EGG_ALLY_COLOR = '#60c060'; // the game's "ally" colour (the king's HUD uses the "villain" #ff6666)
// Speech like a creature's "Ti says: ss?" (the game's message entity): two stacked lines, "<name> says:" then the
// sentence, colour "message" (#f0f000), z 40000 (MONSTER_SOUND), 3 s. The game fades it out over the last 250 ms;
// the ally's is removed at once.
const ALLY_EGG_SAY_ID = 'mod-settings-ally-egg-say';
const ALLY_EGG_SAY_COLOR = '#f0f000';
const ALLY_EGG_SAY_Z = 40000;
const ALLY_EGG_SAY_MS = 3000;
const ALLY_EGG_SAY_CHANCE = 0.3; // per rest
const ALLY_EGG_SAYINGS = [
  'hunted',
  'plx blessed shield',
  'leave or hunted',
  'come venore',
  'have bp uh? 3k? come carlin',
  'leave',
  'buy bp sd 5k',
  'u gm?',
  'help! pk!',
  'sell bp hmm 1k ea no travel',
  'come kill botter ank larvas pls',
  'pls 150 gp for boat travel',
  'fast hands? come thais dp'
];
const ALLY_EGG_STEP_MS = 600;
const ALLY_EGG_REST_MIN_MS = 2000;
const ALLY_EGG_REST_MAX_MS = 5000;
const ALLY_EGG_SPRITE_SIZE = 64;
const ALLY_EGG_SPRITE_VERSION_FALLBACK = '1.815cd7ca5119';
const ALLY_EGG_MOVING_FRAMES_MS = [300, 300, 300, 300, 300, 300, 300, 300];
let allyEggTimer = null;
let allyEggSayDelayTimer = null;
let allyEggSayTimer = null;
let allyEggSayLast = '';
let allyEggSayBag = []; // sentences not said yet in this round
let allyEggTileIndex = 0;
let allyEggLookKey = '';
let allyEggSheets = null;
let allyEggPose = { state: 'idle', direction: ALLY_EGG_REST_DIRECTION };
let allyEggBroken = false;
// Like the king: keeps walking through the fight and stands still once the battle has a result,
// until the next battle starts.
let allyEggPaused = false;
// Like the king, whose bar is the summed HP of the villains: the ally's bar is the summed HP of your own team as it
// stood at battle start (later summons do not count). Full outside a battle, never empty (one pixel stays).
const ALLY_EGG_HP_MIN = 1 / 25;
let allyEggTeam = [];
let allyEggTeamUnsubs = [];
// The king's death, for when your team loses: grim reaper on his tile, and 500 ms later the sprite and HUD are gone,
// with a bleed effect, a red blood pool and a human corpse left behind until the setup board is back.
const ALLY_EGG_DEATH_CLASS = 'mod-settings-ally-egg-death';
const ALLY_EGG_DIES_AFTER_MS = 500;
const ALLY_EGG_EFFECT_GRIM_REAPER = 264;
const ALLY_EGG_EFFECT_BLEED = 1;
const ALLY_EGG_ITEM_BLOOD_POOL = 2886;
const ALLY_EGG_ITEM_CORPSE = { male: 111, female: 4247 };
let allyEggDead = false;
let allyEggDeathTimer = null;

function getAllyEggHpPercent() {
  let current = 0;
  let max = 0;
  for (const { hp } of allyEggTeam) {
    current += hp.currentHP;
    max += hp.max;
  }
  return max > 0 ? Math.min(1, Math.max(current / max, ALLY_EGG_HP_MIN)) : 1;
}

function renderAllyEggHp() {
  const fill = document.querySelector(`#${ALLY_EGG_HUD_ID} [data-ally-egg-hp]`);
  if (!fill) return;
  const width = `${100 * getAllyEggHpPercent()}%`;
  if (fill.style.width !== width) fill.style.width = width;
}

function unfollowAllyEggTeam() {
  allyEggTeamUnsubs.forEach(unsubscribePowerSavingHandle);
  allyEggTeamUnsubs = [];
  allyEggTeam = [];
}

function followAllyEggTeam(world) {
  unfollowAllyEggTeam();
  if (globalThis.state?.board?.getSnapshot?.()?.context?.selectedMap?.selectedRoom?.type !== 'king') return;
  allyEggTeam = world.grid.actors.filter((actor) => actor?.hp && !actor.villain);
  allyEggTeamUnsubs = allyEggTeam.map((actor) => actor.subscribe(renderAllyEggHp));
  allyEggTeamUnsubs.push(world.onGameEnd.once((winner) => {
    if (winner === 'villains') killAllyEgg();
  }));
  renderAllyEggHp();
}

// The game's own effect and item markup: its CSS sizes, crops and animates both by the id class.
function createAllyEggSprite(kind, spriteId, { cropX = 0, opacity, zIndex } = {}) {
  const sprite = document.createElement('div');
  sprite.className = `sprite ${kind} relative id-${spriteId}`;
  if (opacity != null) sprite.style.opacity = String(opacity);
  if (zIndex != null) sprite.style.zIndex = String(zIndex);
  const viewport = document.createElement('div');
  viewport.className = 'viewport';
  const img = document.createElement('img');
  img.className = 'spritesheet';
  img.alt = '';
  img.dataset.cropped = String(cropX > 0);
  img.style.setProperty('--cropX', String(cropX));
  img.style.setProperty('--cropY', '0');
  if (kind === 'effect') {
    img.style.setProperty('--finalOpacity', '0');
    img.style.animationIterationCount = '1';
  }
  img.src = `/assets/${kind.toUpperCase()}/${spriteId}.webp`;
  viewport.appendChild(img);
  sprite.appendChild(viewport);
  return sprite;
}

function isAllyEggFemale() {
  try {
    const flags = globalThis.state.player.getSnapshot().context.flags;
    return new globalThis.state.utils.Flags(flags).isSet('alt');
  } catch (_) {
    return false;
  }
}

function killAllyEgg() {
  const node = document.getElementById(ALLY_EGG_ID);
  const tile = getAllyEggTile(allyEggTileIndex);
  if (allyEggDead || !node || !tile) return;
  allyEggDead = true;
  allyEggPaused = true;
  if (allyEggTimer) clearTimeout(allyEggTimer);
  allyEggTimer = null;
  setAllyEggPose(node, 'idle', ALLY_EGG_REST_DIRECTION);
  const effects = document.createElement('div');
  effects.className = `${ALLY_EGG_DEATH_CLASS} pointer-events-none absolute size-scaled-sprite *:absolute *:bottom-0 *:right-0`;
  effects.style.right = node.style.right;
  effects.style.bottom = node.style.bottom;
  effects.style.zIndex = '10000'; // the game's AREA_EFFECTS layer
  effects.appendChild(createAllyEggSprite('effect', ALLY_EGG_EFFECT_GRIM_REAPER));
  node.parentElement.appendChild(effects);
  allyEggDeathTimer = setTimeout(() => {
    allyEggDeathTimer = null;
    node.style.display = 'none';
    const hud = document.getElementById(ALLY_EGG_HUD_ID);
    if (hud) hud.style.display = 'none';
    effects.appendChild(createAllyEggSprite('effect', ALLY_EGG_EFFECT_BLEED, { opacity: 0.8 }));
    // Pool and corpse lie on the tile itself (z = the game's BLOOD and ITEM layers inside a tile).
    const corpse = createAllyEggSprite('item', isAllyEggFemale() ? ALLY_EGG_ITEM_CORPSE.female : ALLY_EGG_ITEM_CORPSE.male,
      { opacity: 0.4, zIndex: 1000 });
    const pool = createAllyEggSprite('item', ALLY_EGG_ITEM_BLOOD_POOL, { cropX: 2, opacity: 0.4, zIndex: 100 });
    for (const remains of [pool, corpse]) {
      remains.classList.add(ALLY_EGG_DEATH_CLASS);
      tile.appendChild(remains);
    }
  }, ALLY_EGG_DIES_AFTER_MS);
}

function getAllyEggTile(slot) {
  return document.getElementById(`tile-index-${ALLY_EGG_TILES[slot]}`);
}

// The sprite version and the moving frame timings are the server's: read them from the live king's sprite.
function readAllyEggKingSprite() {
  try {
    const reigns = globalThis.state?.raids?.getSnapshot?.()?.context?.kingOfTheHill;
    for (const reign of reigns || []) {
      const sprite = (reign.holder?.king ?? reign.holder?.defaultKing)?.sprite;
      const version = sprite?.idle?.src?.match(/\/sprites\/([^/]+)\/playerLook\//)?.[1];
      if (version) return { version, movingFramesMs: sprite.moving?.frameDurationsMs };
    }
  } catch (_) { /* fall through to the defaults */ }
  return null;
}

// The king drawn on the board comes from the board's own reign; the raids store is the fallback.
function getAllyEggKingName(boardContext, roomId) {
  const reign = boardContext?.kingOfTheHillReign
    ?? globalThis.state?.raids?.getSnapshot?.()?.context?.kingOfTheHill?.find((r) => r.roomId === roomId);
  return reign?.holder?.king?.name ?? null;
}

function buildAllyEggSheets(p) {
  const live = readAllyEggKingSprite();
  const version = live?.version || ALLY_EGG_SPRITE_VERSION_FALLBACK;
  const movingFrames = Array.isArray(live?.movingFramesMs) && live.movingFramesMs.length > 1
    ? live.movingFramesMs : ALLY_EGG_MOVING_FRAMES_MS;
  const look = [p.outfitId, p.head, p.body, p.legs, p.feet, p.mountId ?? 0].join('-');
  const base = `https://api.bestiaryarena.com/sprites/${version}/playerLook/${look}`;
  return {
    key: `${version}/${look}/${movingFrames.join(',')}`,
    idle: { src: `${base}/idle.png`, frames: [0] },
    moving: { src: `${base}/moving.png`, frames: movingFrames }
  };
}

// Same as the game's sprite component: class `sprite outfit <state> <direction>`, sheet sized by CSS vars, a
// frame-stepping animation on the image. The moving frames are squeezed into one step (600 ms).
function setAllyEggPose(node, state, direction) {
  allyEggPose = { state, direction };
  const sprite = node?.querySelector('.sprite.outfit');
  const sheet = allyEggSheets?.[state];
  const img = sprite?.querySelector('img');
  if (!sprite || !sheet || !img) return;
  sprite.className = `sprite outfit pointer-events-none ${state} ${direction}`;
  sprite.style.setProperty('--size', `${ALLY_EGG_SPRITE_SIZE}px`);
  sprite.style.setProperty('--sWidth', `${4 * ALLY_EGG_SPRITE_SIZE}px`);
  sprite.style.setProperty('--sHeight', `${sheet.frames.length * ALLY_EGG_SPRITE_SIZE}px`);
  if (img.getAttribute('src') !== sheet.src) img.src = sheet.src;
  if (img._allyEggAnimation) {
    img._allyEggAnimation.cancel();
    img._allyEggAnimation = null;
  }
  if (sheet.frames.length < 2) return;
  const total = sheet.frames.reduce((sum, ms) => sum + ms, 0);
  const durations = state === 'moving' ? sheet.frames.map((ms) => ms * ALLY_EGG_STEP_MS / total) : sheet.frames;
  const length = durations.reduce((sum, ms) => sum + ms, 0);
  const step = (i) => `translateY(${-100 * i / durations.length}%)`;
  let at = 0;
  const keyframes = durations.map((ms, i) => {
    const frame = { offset: at / length, transform: step(i), easing: 'step-end' };
    at += ms;
    return frame;
  });
  keyframes.push({ offset: 1, transform: step(durations.length - 1) });
  img._allyEggAnimation = img.animate(keyframes, { duration: length, iterations: Infinity });
}

function placeAllyEgg(node, slot) {
  const tile = getAllyEggTile(slot);
  if (!tile) return false;
  const computed = getComputedStyle(tile);
  node.style.right = tile.style.right || computed.right;
  node.style.bottom = tile.style.bottom || computed.bottom;
  const hud = document.getElementById(ALLY_EGG_HUD_ID);
  if (hud) {
    hud.style.right = node.style.right;
    hud.style.bottom = node.style.bottom;
  }
  // Match the King of the Hill king's stacking when he is on the board; else sit just above the tile.
  const kingSprite = document.querySelector('#viewport .sprite.outfit img.actor, #viewport canvas[data-outfit], #viewport canvas[data-mount]');
  const kingZ = kingSprite && !node.contains(kingSprite)
    ? parseInt(getComputedStyle(kingSprite.closest('div[style*="z-index"]') || kingSprite.parentElement).zIndex, 10) : NaN;
  node.style.zIndex = String(Number.isFinite(kingZ) ? kingZ : (parseInt(computed.zIndex, 10) || 0) + 2);
  return true;
}

// Like the game's message entity it stays on the tile where it was said: the ally walks on, the text does not
// follow. The 32px tile box is anchored on the ally's current tile; the text sits on top of where the name and HP
// bar are (same centre line, bottom edge 8px above the tile top, overlapping the HUD). The outfit art fills
// only the lower part of its 64px box, so the sprite's top edge would leave a big gap.
function sayAllyEgg() {
  const node = document.getElementById(ALLY_EGG_ID);
  const tile = getAllyEggTile(allyEggTileIndex);
  if (allyEggPaused || !allyEggProfile || !node || !tile || document.getElementById(ALLY_EGG_SAY_ID)) return;
  const computed = getComputedStyle(tile);
  const box = document.createElement('div');
  box.id = ALLY_EGG_SAY_ID;
  box.className = 'absolute pointer-events-none';
  box.style.cssText = 'width:calc(32px * var(--zoomFactor));height:calc(32px * var(--zoomFactor));' +
    `z-index:${ALLY_EGG_SAY_Z};`;
  box.style.right = tile.style.right || computed.right;
  box.style.bottom = tile.style.bottom || computed.bottom;
  const column = document.createElement('div');
  column.className = 'revert-pixel-font-spacing-tight';
  column.style.cssText = 'position:absolute;left:50%;bottom:calc(100% + 8px);transform:translateX(-50%);' +
    'display:grid;place-items:center;';
  // Shuffle bag: every sentence once per round, and the first of a new round is never the one just said.
  if (allyEggSayBag.length === 0) {
    const last = allyEggSayLast;
    allyEggSayBag = ALLY_EGG_SAYINGS.slice().sort(() => Math.random() - 0.5);
    if (allyEggSayBag.length > 1 && allyEggSayBag[allyEggSayBag.length - 1] === last) allyEggSayBag.unshift(allyEggSayBag.pop());
  }
  const sentence = allyEggSayBag.pop();
  allyEggSayLast = sentence;
  for (const text of [`${allyEggProfile.name} says:`, sentence]) {
    const line = document.createElement('span');
    line.className = 'pixel-font-16';
    line.style.cssText = `white-space:nowrap;color:${ALLY_EGG_SAY_COLOR};` +
      'text-shadow:-1px 0 #000,1px 0 #000,0 -1px #000,0 1px #000;';
    line.textContent = text;
    column.appendChild(line);
  }
  box.appendChild(column);
  node.parentElement.appendChild(box);
  allyEggSayTimer = setTimeout(() => {
    allyEggSayTimer = null;
    box.remove();
  }, ALLY_EGG_SAY_MS);
}

function scheduleAllyEggStep() {
  if (allyEggTimer || allyEggPaused) return;
  if (!allyEggSayDelayTimer && Math.random() < ALLY_EGG_SAY_CHANCE) {
    allyEggSayDelayTimer = setTimeout(() => {
      allyEggSayDelayTimer = null;
      sayAllyEgg();
    }, 300 + Math.random() * 1200);
  }
  const rest = ALLY_EGG_REST_MIN_MS + Math.random() * (ALLY_EGG_REST_MAX_MS - ALLY_EGG_REST_MIN_MS);
  allyEggTimer = setTimeout(() => {
    allyEggTimer = null;
    const node = document.getElementById(ALLY_EGG_ID);
    if (!node || allyEggPaused) return;
    allyEggTileIndex = 1 - allyEggTileIndex;
    setAllyEggPose(node, 'moving', ALLY_EGG_WALK_DIRECTIONS[allyEggTileIndex]);
    placeAllyEgg(node, allyEggTileIndex);
    allyEggTimer = setTimeout(() => {
      allyEggTimer = null;
      setAllyEggPose(document.getElementById(ALLY_EGG_ID), 'idle', ALLY_EGG_REST_DIRECTION);
      scheduleAllyEggStep();
    }, ALLY_EGG_STEP_MS);
  }, rest);
}

// The ally wears the outfit the server has for you (serverSide.profilePageData), not the live player state,
// so local-only Outfiter outfits never show up.
let allyEggProfile = null;
let allyEggProfileFetchedAt = 0;
let allyEggProfileLoading = false;
const ALLY_EGG_PROFILE_RETRY_MS = 60000;

async function loadAllyEggProfile(name) {
  if (allyEggProfileLoading || Date.now() - allyEggProfileFetchedAt < ALLY_EGG_PROFILE_RETRY_MS) return;
  allyEggProfileLoading = true;
  allyEggProfileFetchedAt = Date.now();
  try {
    const url = `https://bestiaryarena.com/api/trpc/serverSide.profilePageData?batch=1&input=${encodeURIComponent(JSON.stringify({ 0: { json: name } }))}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json())?.[0]?.result?.data?.json;
    if (json?.outfitId != null) {
      allyEggProfile = {
        name,
        outfitId: json.outfitId,
        head: json.head, body: json.body, legs: json.legs, feet: json.feet,
        mountId: json.mountId ?? null
      };
    }
  } catch (error) {
    console.warn('[Mod Settings] Easter Egg ally: profile fetch failed', error);
  } finally {
    allyEggProfileLoading = false;
  }
}

function applyAllyEasterEgg() {
  try {
    if (!config.enableEasterEggs || isBlockedByAnalysisMods() || allyEggBroken) {
      removeAllyEasterEgg();
      return;
    }
    // Only on the King of the Hill board (room type "king"), never on other maps.
    const boardContext = globalThis.state?.board?.getSnapshot?.()?.context;
    const room = boardContext?.selectedMap?.selectedRoom;
    // Back on the setup board: alive, walking and at full HP again, as for the king.
    if (!boardContext?.gameStarted) {
      if (allyEggDead) removeAllyEasterEgg();
      allyEggPaused = false;
      if (allyEggTeamUnsubs.length) {
        unfollowAllyEggTeam();
        renderAllyEggHp();
      }
    }
    if (room?.type !== 'king') {
      removeAllyEasterEgg();
      return;
    }
    const myName = globalThis.state?.player?.getSnapshot?.()?.context?.name;
    // You are the king: you already stand on the board.
    if (myName && getAllyEggKingName(boardContext, room.id) === myName) {
      removeAllyEasterEgg();
      return;
    }
    if (myName && allyEggProfile?.name !== myName) {
      allyEggProfile = null;
      loadAllyEggProfile(myName);
    }
    const p = allyEggProfile;
    const home = getAllyEggTile(0);
    if (!p || p.outfitId == null || !home?.parentElement || !getAllyEggTile(1)) {
      removeAllyEasterEgg();
      return;
    }
    let node = document.getElementById(ALLY_EGG_ID);
    if (node && node.parentElement !== home.parentElement) {
      removeAllyEasterEgg();
      node = null;
    }
    if (!node) {
      node = document.createElement('div');
      node.id = ALLY_EGG_ID;
      node.className = 'absolute pointer-events-none';
      // Same box as the king: 64px at the board zoom, anchored on the tile's bottom-right.
      node.style.width = 'calc(64px * var(--zoomFactor))';
      node.style.height = 'calc(64px * var(--zoomFactor))';
      node.style.transition = `right ${ALLY_EGG_STEP_MS}ms linear, bottom ${ALLY_EGG_STEP_MS}ms linear`;
      const sprite = document.createElement('div');
      sprite.className = 'sprite outfit pointer-events-none idle east';
      sprite.style.cssText = 'position:absolute;right:0;bottom:0;';
      const viewport = document.createElement('div');
      viewport.className = 'viewport';
      const img = document.createElement('img');
      img.className = 'actor spritesheet';
      img.alt = '';
      img.onerror = () => {
        allyEggBroken = true;
        console.warn('[Mod Settings] Easter Egg ally: sprite failed to load, giving up', img.src);
        removeAllyEasterEgg();
      };
      viewport.appendChild(img);
      sprite.appendChild(viewport);
      // Name and HP bar: the game's actor HUD, in the ally colour. The game centres a 192px column on the
      // tile and puts its bottom edge on the tile's top edge; name = 16px pixel font, bar = 27px x 4px with a
      // 1px black border. It is its own layer (z 20000) so it stays above the creatures.
      const hud = document.createElement('div');
      hud.id = ALLY_EGG_HUD_ID;
      hud.className = 'absolute pointer-events-none';
      hud.style.width = 'calc(32px * var(--zoomFactor))';
      hud.style.height = 'calc(32px * var(--zoomFactor))';
      hud.style.zIndex = String(ALLY_EGG_HUD_Z);
      hud.style.transition = node.style.transition;
      const column = document.createElement('div');
      column.style.cssText = 'position:absolute;left:50%;bottom:100%;transform:translateX(-50%);width:192px;' +
        'display:flex;flex-direction:column;align-items:center;';
      const nameEl = document.createElement('span');
      nameEl.className = 'pixel-font-16 text-center';
      nameEl.style.cssText = `white-space:nowrap;color:${ALLY_EGG_ALLY_COLOR};` +
        'text-shadow:-1px 0 #000,1px 0 #000,0 -1px #000,0 1px #000;';
      nameEl.textContent = p.name;
      const bar = document.createElement('div');
      bar.style.cssText = 'position:relative;width:27px;height:4px;box-sizing:border-box;border:1px solid #000;background:#000;';
      const fillWrap = document.createElement('div');
      fillWrap.style.cssText = 'position:absolute;left:0;top:0;display:flex;width:100%;height:100%;';
      const fill = document.createElement('div');
      fill.dataset.allyEggHp = '';
      fill.style.cssText = `height:100%;flex-shrink:0;width:${100 * getAllyEggHpPercent()}%;background:${ALLY_EGG_ALLY_COLOR};`;
      fillWrap.appendChild(fill);
      bar.appendChild(fillWrap);
      column.append(nameEl, bar);
      hud.appendChild(column);
      node.append(sprite);
      allyEggTileIndex = 0;
      allyEggLookKey = '';
      allyEggPose = { state: 'idle', direction: ALLY_EGG_REST_DIRECTION };
      home.parentElement.append(node, hud);
      placeAllyEgg(node, 0);
    }
    scheduleAllyEggStep();

    const sheets = buildAllyEggSheets(p);
    if (sheets.key === allyEggLookKey) return;
    allyEggLookKey = sheets.key;
    allyEggSheets = sheets;
    setAllyEggPose(node, allyEggPose.state, allyEggPose.direction);
  } catch (error) {
    console.error('[Mod Settings] Error applying Easter Egg ally:', error);
  }
}

function removeAllyEasterEgg() {
  if (allyEggTimer) {
    clearTimeout(allyEggTimer);
    allyEggTimer = null;
  }
  for (const handle of [allyEggSayDelayTimer, allyEggSayTimer]) if (handle) clearTimeout(handle);
  allyEggSayDelayTimer = null;
  allyEggSayTimer = null;
  document.getElementById(ALLY_EGG_SAY_ID)?.remove();
  if (allyEggDeathTimer) clearTimeout(allyEggDeathTimer);
  allyEggDeathTimer = null;
  allyEggDead = false;
  document.querySelectorAll(`.${ALLY_EGG_DEATH_CLASS}`).forEach((el) => el.remove());
  allyEggLookKey = '';
  allyEggPaused = false;
  document.getElementById(ALLY_EGG_ID)?.remove();
  document.getElementById(ALLY_EGG_HUD_ID)?.remove();
}


function startEasterEggWatcher() {
  if (!config.enableEasterEggs) {
    console.log('[Mod Settings] Easter Egg: watcher not started (setting disabled)');
    return;
  }
  if (easterEggNewGameUnsub || easterEggEndGameUnsub || easterEggDemonObserver) {
    console.log('[Mod Settings] Easter Egg: watcher already running, skipping duplicate start');
    return;
  }
  if (typeof globalThis.state?.board?.on !== 'function') {
    console.warn('[Mod Settings] Easter Egg: watcher not started (state.board.on unavailable)');
    return;
  }

  easterEggNewGameUnsub = globalThis.state.board.on('newGame', (event) => handleEasterEggBattleStart('newGame', event));

  easterEggEndGameUnsub = globalThis.state.board.on('endGame', () => {
    allyEggPaused = true;
    easterEggActiveThisBattle = false;
    removeDemonEasterEggSprites();
  });

  easterEggDemonObserver = createThrottledObserver(() => {
    applyDemonEasterEggSprites();
    applyAllyEasterEgg();
  }, 150);
  easterEggDemonObserver.observe(document.body, { childList: true, subtree: true });
  applyAllyEasterEgg();

}

function stopEasterEggWatcher() {
  if (easterEggNewGameUnsub) {
    try { unsubscribePowerSavingHandle(easterEggNewGameUnsub); } catch (_) { /* ignore */ }
    easterEggNewGameUnsub = null;
  }
  if (easterEggEndGameUnsub) {
    try { unsubscribePowerSavingHandle(easterEggEndGameUnsub); } catch (_) { /* ignore */ }
    easterEggEndGameUnsub = null;
  }
  easterEggDemonObserver = disconnectObserver(easterEggDemonObserver, 'Easter Egg demon');
  easterEggActiveThisBattle = false;
  easterEggBattleWorld = null;
  removeDemonEasterEggSprites();
  removeAllyEasterEgg();
  unfollowAllyEggTeam();
  allyEggProfile = null;
  allyEggBroken = false;
}

function applyShinyEnemies() {
  // Skip if Board Analyzer or Autoscroller is running
  if (isBlockedByAnalysisMods()) {
    return;
  }
  
  try {
    // Get board configuration from game state
    const boardSnapshot = globalThis.state?.board?.getSnapshot();
    const boardConfig = boardSnapshot?.context?.boardConfig;
    
    if (!boardConfig || !Array.isArray(boardConfig)) {
      console.log('[Mod Settings] No board configuration available yet (not in a game)');
      return;
    }
    
    
    // Filter for enemies (villain: true); skip null holes from transitional board state.
    const enemies = boardConfig.filter(isBoardVillainEntity);
    
    if (enemies.length === 0) {
      console.log('[Mod Settings] No enemies found on board - start a battle to see shiny enemies!');
      return;
    }
    
    let appliedCount = 0;
    let skippedCount = 0;
    
    // Group enemies by spriteId to handle cases where multiple enemies or allies share the same sprite
    const enemySpriteCount = new Map();
    enemies.forEach(enemy => {
      const spriteId = getSpriteIdForEnemy(enemy);
      if (spriteId == null) return;
      enemySpriteCount.set(spriteId, (enemySpriteCount.get(spriteId) || 0) + 1);
    });
    
    enemies.forEach(enemy => {
      const spriteId = getSpriteIdForEnemy(enemy);
      if (spriteId == null) return;

      const creatureName = getEnemyCreatureName(enemy);
      
      if (shouldSkipShinyEnemy(creatureName)) {
        skippedCount++;
        return;
      }
      
      // Find the DOM element for this enemy using spriteId
      const selector = `.sprite.id-${spriteId}`;
      // Document-wide by class only, so this can also match non-battle sprites that happen
      // to reuse the same outfit/spriteId — e.g. the Quests mod's board-NPC decorations
      // (data-quests-board-npc-menu-bound, set on every one of them regardless of which
      // NPC) rendered with a real creature's outfit id for their board sprite. Filtering
      // those out BEFORE slicing to N (not just skipping them during the forEach below)
      // matters: otherwise a decoration occupying an early DOM position steals one of the
      // N slots meant for actual enemies, silently leaving a real enemy un-shined too.
      const allSprites = Array.from(document.querySelectorAll(selector))
        .filter((spriteDiv) => !spriteDiv.closest('[data-quests-board-npc-menu-bound]'));

      // Only apply to the first N sprites where N = number of enemies with this spriteId
      const numEnemiesWithThisSprite = enemySpriteCount.get(spriteId) || 0;
      const spritesToMakeShiny = allSprites.slice(0, numEnemiesWithThisSprite);
      
      spritesToMakeShiny.forEach(spriteDiv => {
        // Skip sprites inside modals/dialogs (e.g., Bestiary)
        if (spriteDiv.closest('[role="dialog"]')) return;
        
        const spriteImg = spriteDiv.querySelector('img.spritesheet[data-shiny]');
        if (spriteImg && spriteImg.getAttribute('data-shiny') === 'false') {
          spriteImg.setAttribute('data-shiny', 'true');
          appliedCount++;
        }
      });
    });
    
    // Also apply shiny to all item sprites in battle (e.g., sleeping Bear uses item sprite 7175)
    // These are state-based sprite variations that don't match the creature's main spriteId
    const itemSprites = document.querySelectorAll('.sprite.item img.spritesheet[data-shiny]');
    itemSprites.forEach(img => {
      // Skip sprites inside modals/dialogs (e.g., Bestiary)
      if (img.closest('[role="dialog"]')) return;
      
      const battleContainer = img.closest('[data-name]');
      if (battleContainer && isEnemyByHealthBar(battleContainer)) {
        const creatureName = battleContainer.getAttribute('data-name');
        if (shouldSkipShinyEnemy(creatureName)) {
          return;
        }
        if (img.getAttribute('data-shiny') === 'false') {
          img.setAttribute('data-shiny', 'true');
          appliedCount++;
        }
      }
    });
    
    // Apply shiny to visual-only summons (e.g., War Wolf) not in boardConfig
    const allBattleContainers = document.querySelectorAll('[data-name]');
    
    allBattleContainers.forEach(container => {
      // Skip containers inside modals/dialogs (e.g., Bestiary)
      if (container.closest('[role="dialog"]')) return;
      
      const creatureName = container.getAttribute('data-name');
      
      if (isEnemyByHealthBar(container)) {
        if (shouldSkipShinyEnemy(creatureName)) {
          return;
        }
        
        const outfitSprites = container.querySelectorAll('.sprite.outfit img.spritesheet[data-shiny]');
        
        outfitSprites.forEach(spriteImg => {
          if (spriteImg.getAttribute('data-shiny') === 'false') {
            spriteImg.setAttribute('data-shiny', 'true');
            appliedCount++;
          }
        });
      }
    });
    
    // Only log when something actually happened and result is different from last time
    if (appliedCount > 0) {
      const currentResult = `${appliedCount}-${skippedCount}`;
      if (lastShinyEnemiesLogResult !== currentResult) {
        lastShinyEnemiesLogResult = currentResult;
      }
    }
  } catch (error) {
    console.error('[Mod Settings] Error applying shiny enemies:', error);
  }
}

function removeShinyEnemies() {
  try {
    // Reset all actor sprites to non-shiny (simpler approach for removal)
    const allActorSprites = document.querySelectorAll('img.actor.spritesheet[data-shiny="true"]');
    
    allActorSprites.forEach(spriteImg => {
      spriteImg.setAttribute('data-shiny', 'false');
    });
    
    console.log('[Mod Settings] Shiny enemies removed from', allActorSprites.length, 'sprites');
    
    // Stop the battle board observer
    stopBattleBoardObserver();
  } catch (error) {
    console.error('[Mod Settings] Error removing shiny enemies:', error);
  }
}

// =======================
// 11. Autoplay Session Checkbox Visibility
// =======================

const STOP_AFTER_DEFEAT_LABEL_MARKERS = [
  'stop after a defeat',
  'parar apos uma derrota',
  'parar depois de uma derrota',
];

const POWER_SAVING_MODE_LABEL_MARKERS = [
  'power saving mode',
  // Current pt-BR game string (not "modo de…")
  'economia de energia',
  'modo de economia de energia',
  'modo economia de energia',
  // Legacy rename (text-node approach); CSS ::after keeps the original game text in the DOM
  'persistent powersaver',
  'powersaver persistente',
];

const PERSIST_PS_IN_GAME_LABEL_ATTR = 'data-mod-settings-persist-ps-label';
const PERSIST_PS_IN_GAME_TITLE_ATTR = 'data-mod-settings-persist-ps-title';
const PERSIST_PS_IN_GAME_ORIG_TEXT_ATTR = 'data-mod-settings-persist-ps-orig-text';
const PERSIST_PS_PREF_CHECKBOX_ATTR = 'data-mod-settings-persist-ps-pref-checkbox';
const PERSIST_PS_IN_GAME_STYLE_ID = 'mod-settings-persist-ps-label-style';
/** Keeps React from restoring the game label text (which would re-open a wide flex gap). */
let persistPsLabelTextObserver = null;
let persistPsLabelTextObserved = null;

function labelTextMatchesMarkers(labelText, markers) {
  const normalized = normalizeForLabelMatch(labelText).replace(/\s+/g, ' ').trim();
  if (!normalized) return false;
  return markers.some((marker) => normalized.includes(normalizeForLabelMatch(marker)));
}

function ensurePersistentPowersaverInGameLabelStyle() {
  const style = ensureStyleTag(PERSIST_PS_IN_GAME_STYLE_ID, { root: document.head });
  // Title via ::after. Game text cleared in JS. Real game checkbox hidden; custom
  // preference checkbox shown. gap:0 + pref margin = one normal gap.
  style.textContent = `
label[${PERSIST_PS_IN_GAME_LABEL_ATTR}="true"] {
  gap: 0 !important;
  cursor: help;
  position: relative;
}
/* Real game checkbox sits under the custom one (real hit box for synthetic clicks). */
label[${PERSIST_PS_IN_GAME_LABEL_ATTR}="true"] > button[role="checkbox"]:not([${PERSIST_PS_PREF_CHECKBOX_ATTR}]) {
  position: absolute !important;
  left: 0 !important;
  top: 50% !important;
  transform: translateY(-50%) !important;
  width: 12px !important;
  height: 12px !important;
  margin: 0 !important;
  opacity: 0 !important;
  pointer-events: none !important;
  z-index: 0 !important;
}
label[${PERSIST_PS_IN_GAME_LABEL_ATTR}="true"] > button[${PERSIST_PS_PREF_CHECKBOX_ATTR}="true"] {
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  margin-right: 0.375rem;
  cursor: pointer;
  pointer-events: auto;
  position: relative;
  z-index: 1;
}
label[${PERSIST_PS_IN_GAME_LABEL_ATTR}="true"]::after {
  content: attr(${PERSIST_PS_IN_GAME_TITLE_ATTR});
  font-size: 16px;
  line-height: normal;
  color: #fff;
}
`;
}

function getNativePowerSavingModeLabelText() {
  const renamed = normalizeForLabelMatch(t('mods.betterUI.persistPowerSavingMode'));
  if (renamed.includes('powersaver persistente') || renamed.includes('persistente')) {
    return 'Economia de energia';
  }
  return 'Power saving mode';
}

function stopPersistentPowersaverLabelTextObserver() {
  if (persistPsLabelTextObserver) {
    try {
      persistPsLabelTextObserver.disconnect();
    } catch (_) { /* ignore */ }
    persistPsLabelTextObserver = null;
  }
  persistPsLabelTextObserved = null;
}

function isPersistentPowersaverInGameActive() {
  return !!config.persistPowerSavingMode && !config.hidePowerSavingMode;
}

function clearPersistPsLabelTextNodes(label, { saveOriginal = false } = {}) {
  if (!label) return;
  for (const child of label.childNodes) {
    if (child.nodeType !== Node.TEXT_NODE) continue;
    const raw = child.textContent || '';
    if (!raw.trim()) continue;
    if (saveOriginal && !label.getAttribute(PERSIST_PS_IN_GAME_ORIG_TEXT_ATTR)) {
      label.setAttribute(PERSIST_PS_IN_GAME_ORIG_TEXT_ATTR, raw);
    }
    child.textContent = '';
  }
}

/**
 * Empty the game’s trailing text node in place (same node — does not remount the checkbox).
 * React may restore the string; the observer clears it again so no flex-width gap returns.
 */
function suppressPersistentPowersaverGameLabelText(label) {
  if (!label) return;
  clearPersistPsLabelTextNodes(label, { saveOriginal: true });

  if (persistPsLabelTextObserved === label && persistPsLabelTextObserver) return;

  stopPersistentPowersaverLabelTextObserver();
  persistPsLabelTextObserved = label;
  persistPsLabelTextObserver = new MutationObserver(() => {
    if (!label.isConnected || label.getAttribute(PERSIST_PS_IN_GAME_LABEL_ATTR) !== 'true') {
      stopPersistentPowersaverLabelTextObserver();
      return;
    }
    clearPersistPsLabelTextNodes(label, { saveOriginal: true });
  });
  persistPsLabelTextObserver.observe(label, {
    characterData: true,
    childList: true,
    subtree: true,
  });
}

function restorePersistentPowersaverGameLabelText(label) {
  stopPersistentPowersaverLabelTextObserver();
  if (!label) return;
  removePersistPsPrefCheckbox(label);
  const original =
    label.getAttribute(PERSIST_PS_IN_GAME_ORIG_TEXT_ATTR) || getNativePowerSavingModeLabelText();
  let hasText = false;
  for (const child of label.childNodes) {
    if (child.nodeType !== Node.TEXT_NODE) continue;
    child.textContent = original;
    hasText = true;
    break;
  }
  if (!hasText) {
    const button = findGamePowerSavingModeCheckboxInLabel(label);
    const textNode = document.createTextNode(original);
    if (button) button.after(textNode);
    else label.appendChild(textNode);
  }
  label.removeAttribute(PERSIST_PS_IN_GAME_ORIG_TEXT_ATTR);
}

function findGamePowerSavingModeCheckboxInLabel(label) {
  if (!label) return null;
  for (const btn of label.querySelectorAll('button[role="checkbox"]')) {
    if (btn.getAttribute(PERSIST_PS_PREF_CHECKBOX_ATTR) === 'true') continue;
    return btn;
  }
  return null;
}

function removePersistPsPrefCheckbox(label) {
  if (!label) return;
  for (const btn of label.querySelectorAll(`[${PERSIST_PS_PREF_CHECKBOX_ATTR}="true"]`)) {
    btn.remove();
  }
}

function syncPersistPsPrefCheckboxUI(button) {
  if (!button) return;
  const checked = config.powerSavingModeEnabled === true;
  button.setAttribute('aria-checked', checked ? 'true' : 'false');
  button.dataset.state = checked ? 'checked' : 'unchecked';
  let mark = button.querySelector('[data-mod-settings-persist-ps-check-mark]');
  if (checked) {
    if (!mark) {
      mark = document.createElement('span');
      mark.dataset.modSettingsPersistPsCheckMark = 'true';
      mark.dataset.state = 'checked';
      mark.style.pointerEvents = 'none';
      mark.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-check size-full stroke-3" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>';
      button.appendChild(mark);
    } else {
      mark.dataset.state = 'checked';
    }
  } else if (mark) {
    mark.remove();
  }
}

function togglePowerSavingModePreferenceFromInGame(event) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  if (!isPersistentPowersaverInGameActive()) return;

  config.powerSavingModeEnabled = !config.powerSavingModeEnabled;
  saveConfig();

  console.log('[Mod Settings] Power saving: preference checkbox', {
    checked: config.powerSavingModeEnabled === true,
  });

  const label = findPowerSavingModeCheckboxLabel();
  const prefBtn = label?.querySelector(`[${PERSIST_PS_PREF_CHECKBOX_ATTR}="true"]`);
  syncPersistPsPrefCheckboxUI(prefBtn);

  // Preference off → drop live Power saving immediately; on → re-apply session gating.
  if (!config.powerSavingModeEnabled) {
    clearPowerSavingOffDebounce();
    uncheckPowerSavingModeCheckboxPreservingPreference();
  }
  schedulePersistedPowerSavingModeRestore(0);
}

function ensurePersistPsPrefCheckbox(label) {
  if (!label) return null;
  let prefBtn = label.querySelector(`[${PERSIST_PS_PREF_CHECKBOX_ATTR}="true"]`);
  const gameBtn = findGamePowerSavingModeCheckboxInLabel(label);

  if (!prefBtn) {
    prefBtn = document.createElement('button');
    prefBtn.type = 'button';
    prefBtn.setAttribute('role', 'checkbox');
    prefBtn.setAttribute(PERSIST_PS_PREF_CHECKBOX_ATTR, 'true');
    prefBtn.value = 'on';
    prefBtn.className =
      gameBtn?.className ||
      'shrink-0 disabled:text-whiteDark/60 bg-grayRegular focus-style-visible frame-pressed-1 size-3 text-whiteRegular disabled:dithered-background disabled:cursor-not-allowed disabled:bg-grayBrightest';
    prefBtn.addEventListener('click', togglePowerSavingModePreferenceFromInGame);
    if (gameBtn) gameBtn.after(prefBtn);
    else label.insertBefore(prefBtn, label.firstChild);
  }

  if (label.dataset.modSettingsPersistPsLabelClickBound !== 'true') {
    label.dataset.modSettingsPersistPsLabelClickBound = 'true';
    // Title clicks toggle preference. Ignore any checkbox (real or custom) —
    // synthetic game-checkbox clicks must not flip powerSavingModeEnabled.
    label.addEventListener(
      'click',
      (e) => {
        if (label.getAttribute(PERSIST_PS_IN_GAME_LABEL_ATTR) !== 'true') return;
        if (powerSavingModeRestorePending) return;
        if (e.target.closest('button[role="checkbox"]')) return;
        togglePowerSavingModePreferenceFromInGame(e);
      },
      true
    );
  }

  syncPersistPsPrefCheckboxUI(prefBtn);
  return prefBtn;
}

function findPowerSavingModeCheckboxLabel() {
  for (const label of findAutoplaySessionCheckboxLabels()) {
    if (label.getAttribute(PERSIST_PS_IN_GAME_LABEL_ATTR) === 'true') return label;
    if (labelTextMatchesMarkers(label.textContent, POWER_SAVING_MODE_LABEL_MARKERS)) {
      return label;
    }
  }
  const byAttr = document.querySelector(`label[${PERSIST_PS_IN_GAME_LABEL_ATTR}="true"]`);
  if (byAttr) return byAttr;
  for (const label of document.querySelectorAll('label')) {
    if (!findGamePowerSavingModeCheckboxInLabel(label)) continue;
    if (labelTextMatchesMarkers(label.textContent, POWER_SAVING_MODE_LABEL_MARKERS)) {
      return label;
    }
  }
  return null;
}

/**
 * While Persistent Powersaver is on: white title, custom preference checkbox
 * (powerSavingModeEnabled), real game checkbox hidden but still session-driven.
 */
function applyPersistentPowersaverInGameLabel() {
  const label = findPowerSavingModeCheckboxLabel();
  if (!label) return;

  const shouldRename = isPersistentPowersaverInGameActive();
  if (!shouldRename) {
    if (label.hasAttribute(PERSIST_PS_IN_GAME_LABEL_ATTR)) {
      label.removeAttribute(PERSIST_PS_IN_GAME_LABEL_ATTR);
      label.removeAttribute(PERSIST_PS_IN_GAME_TITLE_ATTR);
      label.removeAttribute('title');
      label.style.removeProperty('color');
      label.style.removeProperty('cursor');
      restorePersistentPowersaverGameLabelText(label);
    } else {
      stopPersistentPowersaverLabelTextObserver();
      removePersistPsPrefCheckbox(label);
    }
    label.removeAttribute('data-mod-settings-persist-ps-orig-color');
    return;
  }

  ensurePersistentPowersaverInGameLabelStyle();
  const renamed = t('mods.betterUI.persistPowerSavingMode');
  const tooltip = t('mods.betterUI.persistPowerSavingModeInGameTooltip');
  if (label.getAttribute(PERSIST_PS_IN_GAME_TITLE_ATTR) !== renamed) {
    label.setAttribute(PERSIST_PS_IN_GAME_TITLE_ATTR, renamed);
  }
  if (label.getAttribute('title') !== tooltip) {
    label.setAttribute('title', tooltip);
  }
  if (label.getAttribute(PERSIST_PS_IN_GAME_LABEL_ATTR) !== 'true') {
    label.setAttribute(PERSIST_PS_IN_GAME_LABEL_ATTR, 'true');
  }
  suppressPersistentPowersaverGameLabelText(label);
  ensurePersistPsPrefCheckbox(label);
  label.removeAttribute('data-mod-settings-persist-ps-orig-color');
}

function findAutoplaySessionWidgetBottom() {
  const autoplaySessions = document.querySelectorAll('div[data-autosetup]');
  for (const session of autoplaySessions) {
    const widgetBottom = session.querySelector('.widget-bottom[data-minimized="false"]');
    if (widgetBottom) return widgetBottom;
  }

  const autoplayButtons = Array.from(document.querySelectorAll('button.widget-top, button.widget-top-text'));
  for (const button of autoplayButtons) {
    if (!button.querySelector('img[alt="Autoplay"]')) continue;
    const widgetBottom = button.parentElement?.querySelector('.widget-bottom[data-minimized="false"]');
    if (widgetBottom) return widgetBottom;
  }

  for (const widgetBottom of document.querySelectorAll('.widget-bottom[data-minimized="false"]')) {
    let parent = widgetBottom.parentElement;
    while (parent && parent !== document.body) {
      for (const btn of parent.querySelectorAll('button')) {
        if (btn.querySelector('img[alt="Autoplay"]')) {
          return widgetBottom;
        }
      }
      parent = parent.parentElement;
    }
  }

  return null;
}

function findAutoplaySessionCheckboxLabels() {
  const widgetBottom = findAutoplaySessionWidgetBottom();
  if (!widgetBottom) return [];

  const searchRoot = widgetBottom.parentElement || widgetBottom;
  return Array.from(searchRoot.querySelectorAll('label')).filter(
    (label) => label.querySelector('button[role="checkbox"]')
  );
}

function setSessionCheckboxLabelHidden(label, hidden, markerKey) {
  if (!label) return;
  const attr = `data-mod-settings-hidden-${markerKey}`;
  if (hidden) {
    label.style.display = 'none';
    label.setAttribute(attr, 'true');
    return;
  }
  if (label.getAttribute(attr) === 'true') {
    label.style.display = '';
    label.removeAttribute(attr);
  }
}

function findPowerSavingModeCheckboxButton() {
  const label = findPowerSavingModeCheckboxLabel();
  return findGamePowerSavingModeCheckboxInLabel(label);
}

function isPowerSavingModeCheckboxChecked(button) {
  if (!button) return false;
  return button.getAttribute('aria-checked') === 'true' || button.dataset.state === 'checked';
}

/**
 * Turn off the in-game Power saving mode checkbox if it is currently checked.
 */
function forceDisableGamePowerSavingMode() {
  const result = uncheckPowerSavingModeCheckboxPreservingPreference();
  if (result === 'missing') {
    setLivePowerSavingModeEnabled(false);
    return;
  }
  if (result === 'off') return;
  // Retry once if the first synthetic click did not take.
  setTimeout(() => {
    if (isPowerSavingModeCheckboxChecked(findPowerSavingModeCheckboxButton())) {
      uncheckPowerSavingModeCheckboxPreservingPreference();
    }
  }, 120);
}

/**
 * When Seamless autoplay is on, force Hide Stop after a defeat so the session
 * checkbox stays hidden (Automator owns defeat handling).
 */
function enforceHideStopAfterDefeatForSeamlessAutoplay() {
  if (!isAutomatorSeamlessAutoplayEnabled()) return false;
  if (config.hideStopAfterDefeat) return false;
  config.hideStopAfterDefeat = true;
  saveConfig();
  applyAutoplaySessionCheckboxVisibility();
  console.log('[Mod Settings] Seamless autoplay on — enabled Hide Stop after a defeat');
  return true;
}

function updateHideStopAfterDefeatCheckboxState(checkboxEl = null) {
  const checkbox = checkboxEl || document.querySelector('#hide-stop-after-defeat-toggle');
  applyExclusiveCheckboxLock(checkbox, {
    locked: isAutomatorSeamlessAutoplayEnabled(),
    lockedChecked: true,
    unlockedChecked: !!config.hideStopAfterDefeat,
    lockMessage: t('mods.betterUI.hideStopAfterDefeatSeamlessLock'),
  });
}

function updatePersistPowerSavingModeCheckboxState(checkboxEl = null) {
  const checkbox = checkboxEl || document.querySelector('#persist-power-saving-mode-toggle');
  const baseWarning = t('mods.betterUI.persistPowerSavingModeWarning');
  const lockMessage = t('mods.betterUI.persistPowerSavingModeHideLock');
  applyExclusiveCheckboxLock(checkbox, {
    locked: !!config.hidePowerSavingMode,
    lockedChecked: false,
    unlockedChecked: !!config.persistPowerSavingMode,
    lockMessage,
    unlockedTitle: baseWarning,
  });
}

/**
 * Used when enabling Hide Power saving mode: hide the checkbox, force Power saving off,
 * and wipe Persistent Powersaver + its saved on/off state.
 */
function disableAndWipePowerSavingMode() {
  config.persistPowerSavingMode = false;
  config.powerSavingModeEnabled = false;
  saveConfig();

  // Clear persist before clicking off so restore logic cannot turn it back on.
  forceDisableGamePowerSavingMode();
  applyAutoplaySessionCheckboxVisibility();
  updatePersistPowerSavingModeCheckboxState();
  console.log('[Mod Settings] Hide Power saving mode: disabled Power saving and wiped Persistent Powersaver config');
}

let powerSavingModeRestorePending = false;
let powerSavingRestoreDebounceTimer = null;
let powerSavingStateObserver = null;
let powerSavingObservedButton = null;
let livePowerSavingModeEnabled = false;
let powerSavingOverlaysSuppressed = false;
let powerSavingOverlayRestoreObserver = null;
let powerSavingOverlayRestoreTimer = null;
let powerSavingSessionUnsubscribe = null;
let lastPowerSavingSessionActive = null;
let powerSavingTrackedRoomId = null;
/** After a map switch, force Power saving off until a new fight. */
let powerSavingSuspendedAfterMapChange = false;
let powerSavingSuspendSeenIdle = false;
let powerSavingLastGameStarted = null;
let powerSavingLastResumeVisible = false;
let powerSavingMapChangeOffTimers = [];
/**
 * When we leave an active fight, wait this long before turning Power saving off.
 * If a new fight starts in time, cancel — never force ON/OFF mid-window (stops flicker).
 * Duration = Automator fasterAutoplayMs + 1s (covers the between-fight gap).
 */
let powerSavingOffDebounceTimer = null;
const POWER_SAVING_OFF_DEBOUNCE_EXTRA_MS = 1000;
const POWER_SAVING_FASTER_AUTOPLAY_MS_DEFAULT = 100;
const POWER_SAVING_FASTER_AUTOPLAY_MS_MIN = 10;
const POWER_SAVING_FASTER_AUTOPLAY_MS_MAX = 180000;
/** Re-arms while waiting between fights (defeat gaps); caps so pause can't loop forever. */
let powerSavingGapHoldCount = 0;
const POWER_SAVING_GAP_HOLD_MAX = 3;

function getPowerSavingOffDebounceMs() {
  const raw = Number(getAutomatorConfigFromStorage().fasterAutoplayMs);
  const fasterMs = Number.isFinite(raw)
    ? Math.max(
        POWER_SAVING_FASTER_AUTOPLAY_MS_MIN,
        Math.min(POWER_SAVING_FASTER_AUTOPLAY_MS_MAX, raw)
      )
    : POWER_SAVING_FASTER_AUTOPLAY_MS_DEFAULT;
  return fasterMs + POWER_SAVING_OFF_DEBOUNCE_EXTRA_MS;
}

/**
 * Autoplay control row: [Start|Pause|Resume] + Autoplay menu (or pause in slot 1).
 * Scoped like Better Tasker / Hunt Analyzer — never scan the whole page for "Start".
 */
function findAutoplayControlRowForPowerSaving() {
  for (const flexContainer of document.querySelectorAll('div.flex')) {
    const buttons = flexContainer.querySelectorAll('button');
    if (buttons.length < 2) continue;
    const second = buttons[1];
    if (second.querySelector('img[alt="Autoplay"], img[src*="autoplay.png"]')) {
      return { primary: buttons[0], secondary: second };
    }
    if (second.querySelector('svg.lucide-pause')) {
      return { primary: buttons[0], secondary: second, pauseInSecondary: true };
    }
  }
  return null;
}

function getAutoplayPrimaryButtonTextForPowerSaving() {
  const row = findAutoplayControlRowForPowerSaving();
  return (row?.primary?.textContent || '').trim();
}

function normalizeAutoplayControlLabel(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function isAutoplayPauseButtonVisibleForPowerSaving() {
  const row = findAutoplayControlRowForPowerSaving();
  if (!row) return false;
  if (row.pauseInSecondary) return true;
  return !!row.primary?.querySelector('svg.lucide-pause');
}

/** True when autoplay row shows Resume/Retomar (session paused, not running). */
function isAutoplayPausedInDomForPowerSaving() {
  const row = findAutoplayControlRowForPowerSaving();
  if (!row) return false;
  if (isAutoplayPauseButtonVisibleForPowerSaving()) return false;
  const text = normalizeAutoplayControlLabel(row.primary?.textContent);
  return (
    text === 'resume' ||
    text === 'retomar' ||
    text.includes('resume') ||
    text.includes('retomar')
  );
}

/** True only when the autoplay row itself shows Start/Iniciar (session fully stopped). */
function isAutoplayFullyStoppedInDomForPowerSaving() {
  const row = findAutoplayControlRowForPowerSaving();
  if (!row) return false;
  if (isAutoplayPauseButtonVisibleForPowerSaving()) return false;
  if (isAutoplayPausedInDomForPowerSaving()) return false;
  const text = normalizeAutoplayControlLabel(row.primary?.textContent);
  return (
    text === 'start' ||
    text === 'iniciar' ||
    text.includes('start') ||
    text.includes('iniciar')
  );
}

function getPowerSavingBoardRoomId(ctx) {
  const roomId = ctx?.selectedMap?.selectedRoom?.id;
  return typeof roomId === 'string' && roomId.length > 0 ? roomId : null;
}

/** Force the live checkbox off after a map switch; retry while the session widget remounts. */
function clearPowerSavingMapChangeOffRetries() {
  for (const id of powerSavingMapChangeOffTimers) {
    try {
      clearTimeout(id);
    } catch (_) { /* ignore */ }
  }
  powerSavingMapChangeOffTimers = [];
}

/**
 * Uncheck the in-game Power saving checkbox without touching saved preference.
 * Uses full pointer/mouse events (plain click() is often ignored while the goblin screen is up).
 * @returns {'off'|'on'|'missing'}
 */
function uncheckPowerSavingModeCheckboxPreservingPreference() {
  const button = findPowerSavingModeCheckboxButton();
  if (!button) return 'missing';
  if (!isPowerSavingModeCheckboxChecked(button)) {
    setLivePowerSavingModeEnabled(false);
    return 'off';
  }

  clickPowerSavingModeCheckbox(button, () => {
    const stillOn = isPowerSavingModeCheckboxChecked(button);
    setLivePowerSavingModeEnabled(stillOn);
  });
  return 'on';
}

/**
 * Synthetic activate for the (visually hidden) game Power saving checkbox.
 * Single activation only (dispatch+click() would toggle twice → stuck off).
 * Label preference handler ignores checkbox targets / restorePending.
 */
function clickPowerSavingModeCheckbox(button, afterMs = null) {
  if (!button) return;
  powerSavingModeRestorePending = true;
  // Real 12×12 under the custom checkbox — briefly enable hit-testing for Radix.
  button.style.setProperty('pointer-events', 'auto', 'important');
  button.style.setProperty('opacity', '0.01', 'important');
  try {
    const pointerPayload = { bubbles: true, cancelable: true, composed: true };
    const mousePayload = { bubbles: true, cancelable: true, composed: true, button: 0 };
    try {
      button.focus?.({ preventScroll: true });
    } catch (_) { /* ignore */ }
    button.dispatchEvent(new PointerEvent('pointerdown', pointerPayload));
    button.dispatchEvent(new MouseEvent('mousedown', mousePayload));
    button.dispatchEvent(new PointerEvent('pointerup', { ...pointerPayload, buttons: 0 }));
    button.dispatchEvent(new MouseEvent('mouseup', { ...mousePayload, buttons: 0 }));
    // One click only — a second click() would immediately undo the toggle.
    button.dispatchEvent(new MouseEvent('click', { ...mousePayload, buttons: 0 }));
  } finally {
    setTimeout(() => {
      powerSavingModeRestorePending = false;
      button.style.removeProperty('pointer-events');
      button.style.removeProperty('opacity');
      if (typeof afterMs === 'function') afterMs();
    }, 100);
  }
}

function queuePowerSavingOffAfterMapChange() {
  if (!config.persistPowerSavingMode) return;
  clearPowerSavingOffDebounce();
  clearPowerSavingMapChangeOffRetries();

  let attempts = 0;
  const maxAttempts = 15;

  const attempt = () => {
    attempts += 1;
    const result = uncheckPowerSavingModeCheckboxPreservingPreference();
    const goblinUp = !!document.getElementById('autoplay-goblin');
    // missing + no goblin = already off / widget gone — treat as success
    const done = (result === 'off' || result === 'missing') && !goblinUp;

    if (done || attempts >= maxAttempts) {
      if (!done && attempts >= maxAttempts) {
        console.warn(
          '[Mod Settings] Map change: could not uncheck Power saving mode after retries',
          { result, goblinUp }
        );
      }
      return;
    }

    const id = setTimeout(() => {
      powerSavingMapChangeOffTimers = powerSavingMapChangeOffTimers.filter((t) => t !== id);
      attempt();
    }, 200);
    powerSavingMapChangeOffTimers.push(id);
  };

  attempt();
}

/**
 * Map switches should drop live Power saving immediately (preference unchanged).
 * Stays off until we've seen gameStarted clear, then a new battle — or fully stopped.
 */
function syncPowerSavingTrackedRoom(ctx) {
  const roomId = getPowerSavingBoardRoomId(ctx);
  if (!roomId) return false;
  if (!powerSavingTrackedRoomId) {
    powerSavingTrackedRoomId = roomId;
    return false;
  }
  if (roomId === powerSavingTrackedRoomId) return false;

  powerSavingTrackedRoomId = roomId;
  powerSavingSuspendedAfterMapChange = true;
  powerSavingSuspendSeenIdle = ctx?.gameStarted !== true;
  clearPowerSavingOffDebounce();
  lastPowerSavingSessionActive = false;
  queuePowerSavingOffAfterMapChange();
  return true;
}

/**
 * True only while a fight is actually running (not between fights, not paused).
 * Between-fight / pause gaps use OFF debounce instead of faking "still active".
 * @see docs/game_state.md board context (gameStarted, mode)
 */
function isPowerSavingActiveSession() {
  try {
    const ctx = globalThis.state?.board?.getSnapshot?.().context;
    if (!ctx) return false;
    syncPowerSavingTrackedRoom(ctx);

    const mode = typeof ctx.mode === 'string' ? ctx.mode.toLowerCase() : '';
    const gameStarted = ctx.gameStarted === true;
    if (powerSavingLastGameStarted === null) {
      powerSavingLastGameStarted = gameStarted;
    } else if (gameStarted !== powerSavingLastGameStarted) {
      console.log(
        gameStarted
          ? '[Mod Settings] Power saving: battle started'
          : '[Mod Settings] Power saving: battle stopped',
        { mode: ctx.mode }
      );
      powerSavingLastGameStarted = gameStarted;
    }

    if (powerSavingSuspendedAfterMapChange) {
      if (!gameStarted) {
        powerSavingSuspendSeenIdle = true;
      }
      if (isAutoplayFullyStoppedInDomForPowerSaving()) {
        powerSavingSuspendedAfterMapChange = false;
        powerSavingSuspendSeenIdle = false;
        return false;
      }
      if (powerSavingSuspendSeenIdle && gameStarted) {
        powerSavingSuspendedAfterMapChange = false;
        powerSavingSuspendSeenIdle = false;
      } else {
        return false;
      }
    }

    if (mode === 'autoplay') {
      const resumeVisible = isAutoplayPausedInDomForPowerSaving();
      if (resumeVisible && !powerSavingLastResumeVisible) {
        console.log('[Mod Settings] Power saving: autoplay paused (Resume visible)', {
          button: getAutoplayPrimaryButtonTextForPowerSaving(),
          gameStarted,
        });
      } else if (!resumeVisible && powerSavingLastResumeVisible) {
        console.log('[Mod Settings] Power saving: autoplay unpaused (Resume gone)', {
          button: getAutoplayPrimaryButtonTextForPowerSaving(),
        });
      }
      powerSavingLastResumeVisible = resumeVisible;

      // Paused or fully stopped → not an active fight (OFF debounce decides later).
      if (resumeVisible || isAutoplayFullyStoppedInDomForPowerSaving()) {
        return false;
      }
      return gameStarted;
    }

    powerSavingLastResumeVisible = false;
    return gameStarted;
  } catch (_) {
    return false;
  }
}

/**
 * Preference (`powerSavingModeEnabled`) stays saved while Persistent Powersaver is on;
 * the live game checkbox only targets ON during an active fight.
 * While OFF debounce is pending we do not sync at all (see restorePersistedPowerSavingMode).
 */
function getEffectivePowerSavingModeDesired() {
  if (!config.persistPowerSavingMode) return false;
  if (!config.powerSavingModeEnabled) return false;
  if (powerSavingSuspendedAfterMapChange) return false;
  return isPowerSavingActiveSession();
}

function unsubscribePowerSavingHandle(sub) {
  if (!sub) return;
  try {
    if (typeof sub === 'function') sub();
    else if (typeof sub.unsubscribe === 'function') sub.unsubscribe();
  } catch (_) { /* ignore */ }
}

function clearPowerSavingOffDebounce() {
  if (powerSavingOffDebounceTimer) {
    clearTimeout(powerSavingOffDebounceTimer);
    powerSavingOffDebounceTimer = null;
  }
  powerSavingGapHoldCount = 0;
}

function isPowerSavingOffDebouncePending() {
  return powerSavingOffDebounceTimer != null;
}

/**
 * Autoplay still mid-session (not Start, not Resume). Defeat gaps often hide Pause
 * briefly, so we do not require it — gapHold cap limits how long we wait.
 */
function shouldHoldPowerSavingThroughAutoplayGap() {
  try {
    const ctx = globalThis.state?.board?.getSnapshot?.().context;
    const mode = typeof ctx?.mode === 'string' ? ctx.mode.toLowerCase() : '';
    if (mode !== 'autoplay') return false;
    if (isAutoplayPausedInDomForPowerSaving()) return false;
    if (isAutoplayFullyStoppedInDomForPowerSaving()) return false;
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Keep the game Power saving checkbox ON through a defeat/between-fight gap.
 * Overlay hold alone is not enough — when the game unchecks, the goblin screen drops
 * and the battlefield flashes even if Highscores stay suppressed.
 */
function ensurePowerSavingCheckboxOnDuringGap() {
  if (!config.persistPowerSavingMode || !config.powerSavingModeEnabled) return;
  if (powerSavingModeRestorePending) return;
  const button = findPowerSavingModeCheckboxButton();
  if (!button) return;
  if (isPowerSavingModeCheckboxChecked(button)) {
    setLivePowerSavingModeEnabled(true);
    return;
  }
  console.log('[Mod Settings] Power saving: re-assert ON during gap (goblin dropped)');
  clickPowerSavingModeCheckbox(button, () => {
    setLivePowerSavingModeEnabled(true);
  });
}

/**
 * After leaving a fight: wait, then decide.
 * Keep goblin/checkbox ON through the gap (game often unchecks on defeat).
 * Overlays stay suppressed until we decide to disable.
 */
function schedulePowerSavingOffDebounce() {
  if (powerSavingOffDebounceTimer) return;
  if (config.powerSavingModeEnabled) {
    setLivePowerSavingModeEnabled(true);
    ensurePowerSavingCheckboxOnDuringGap();
  }
  const debounceMs = getPowerSavingOffDebounceMs();
  console.log('[Mod Settings] Power saving: OFF debounce armed', {
    ms: debounceMs,
    fasterAutoplayMs: debounceMs - POWER_SAVING_OFF_DEBOUNCE_EXTRA_MS,
    gapHold: powerSavingGapHoldCount,
  });
  powerSavingOffDebounceTimer = setTimeout(() => {
    powerSavingOffDebounceTimer = null;
    if (!config.persistPowerSavingMode) return;
    if (isPowerSavingActiveSession()) {
      lastPowerSavingSessionActive = true;
      powerSavingGapHoldCount = 0;
      console.log('[Mod Settings] Power saving: OFF debounce ended — fight active, keeping/enabling');
      schedulePersistedPowerSavingModeRestore(0);
      return;
    }
    // Defeat gap: keep holding a few times (Pause often missing). Cap at 3 (~4s total after first wait).
    if (config.powerSavingModeEnabled && shouldHoldPowerSavingThroughAutoplayGap()) {
      powerSavingGapHoldCount += 1;
      if (powerSavingGapHoldCount <= POWER_SAVING_GAP_HOLD_MAX) {
        console.log('[Mod Settings] Power saving: OFF debounce ended — autoplay gap, holding', {
          gapHold: powerSavingGapHoldCount,
          max: POWER_SAVING_GAP_HOLD_MAX,
        });
        setLivePowerSavingModeEnabled(true);
        ensurePowerSavingCheckboxOnDuringGap();
        schedulePowerSavingOffDebounce();
        return;
      }
      console.log('[Mod Settings] Power saving: OFF debounce ended — gap hold cap, disabling', {
        gapHold: powerSavingGapHoldCount,
      });
    }
    powerSavingGapHoldCount = 0;
    lastPowerSavingSessionActive = false;
    console.log('[Mod Settings] Power saving: OFF debounce ended — disabling');
    uncheckPowerSavingModeCheckboxPreservingPreference();
    setLivePowerSavingModeEnabled(false);
  }, debounceMs);
}

function stopPowerSavingSessionListener() {
  clearPowerSavingOffDebounce();
  clearPowerSavingMapChangeOffRetries();
  if (powerSavingSessionUnsubscribe) {
    try {
      powerSavingSessionUnsubscribe();
    } catch (_) { /* ignore */ }
    powerSavingSessionUnsubscribe = null;
  }
  lastPowerSavingSessionActive = null;
  powerSavingTrackedRoomId = null;
  powerSavingSuspendedAfterMapChange = false;
  powerSavingSuspendSeenIdle = false;
  powerSavingLastGameStarted = null;
  powerSavingLastResumeVisible = false;
}

function ensurePowerSavingSessionListener() {
  if (powerSavingSessionUnsubscribe) return;
  const board = globalThis.state?.board;
  if (!board) return;

  const onSessionMaybeChanged = () => {
    if (!config.persistPowerSavingMode) return;
    // Board Analyzer/Manual Runner drives gameStarted true/false hundreds of times per
    // run against a hidden board — none of that is a real session change worth reacting
    // to (checkbox click + MutationObserver churn on a display:none element).
    if (isAnalysisBlockingModActive()) return;

    try {
      const ctx = board.getSnapshot?.().context;
      // syncPowerSavingTrackedRoom queues OFF retries itself when the room changes.
      if (syncPowerSavingTrackedRoom(ctx)) {
        console.log('[Mod Settings] Power saving: map changed — forcing off');
        return;
      }
    } catch (_) { /* ignore */ }

    const active = isPowerSavingActiveSession();

    if (active) {
      // Fight running: cancel pending OFF and apply ON immediately.
      clearPowerSavingOffDebounce();
      if (lastPowerSavingSessionActive === true) return;
      lastPowerSavingSessionActive = true;
      console.log('[Mod Settings] Power saving: enabling (session active)');
      schedulePersistedPowerSavingModeRestore(50);
      return;
    }

    // Not in a fight: arm OFF debounce once, then leave the checkbox alone until it fires.
    if (lastPowerSavingSessionActive === true || isPowerSavingOffDebouncePending()) {
      if (lastPowerSavingSessionActive === true) {
        lastPowerSavingSessionActive = false;
      }
      // Hold overlays through the gap (defeat often unchecks the game box immediately).
      if (config.powerSavingModeEnabled) {
        setLivePowerSavingModeEnabled(true);
      }
      schedulePowerSavingOffDebounce();
    }
    // Otherwise already idle with no pending debounce — nothing to do.
  };

  const subs = [];
  try {
    if (typeof board.subscribe === 'function') {
      const sub = board.subscribe(onSessionMaybeChanged);
      if (sub) subs.push(sub);
    }
  } catch (_) { /* ignore */ }

  if (typeof board.on === 'function') {
    for (const evt of ['endGame', 'newGame']) {
      try {
        const sub = board.on(evt, () => {
          onSessionMaybeChanged();
        });
        if (sub) subs.push(sub);
      } catch (_) { /* ignore */ }
    }
  }

  if (!subs.length) return;

  powerSavingSessionUnsubscribe = () => {
    for (const sub of subs) unsubscribePowerSavingHandle(sub);
  };
  try {
    syncPowerSavingTrackedRoom(board.getSnapshot?.().context);
  } catch (_) { /* ignore */ }
  lastPowerSavingSessionActive = isPowerSavingActiveSession();
}

function getLivePowerSavingModeEnabled() {
  return livePowerSavingModeEnabled === true;
}

function isPowerSavingAutoplayScreenActive() {
  return !!document.getElementById('autoplay-goblin');
}

function isNormalBattlefieldReady() {
  // Power saving replaces the board with the goblin screen — #tiles only exists on the real battlefield
  return !isPowerSavingAutoplayScreenActive() && !!document.getElementById('tiles');
}

function cancelPendingPowerSavingOverlayRestore() {
  if (powerSavingOverlayRestoreObserver) {
    try {
      powerSavingOverlayRestoreObserver.disconnect();
    } catch (_) {}
    powerSavingOverlayRestoreObserver = null;
  }
  if (powerSavingOverlayRestoreTimer) {
    clearTimeout(powerSavingOverlayRestoreTimer);
    powerSavingOverlayRestoreTimer = null;
  }
}

function dispatchPowerSavingModeChanged(enabled) {
  try {
    window.dispatchEvent(
      new CustomEvent('ba-power-saving-mode-changed', {
        detail: { enabled: enabled === true },
      })
    );
  } catch (error) {
    console.warn('[Mod Settings] Failed to dispatch power saving event:', error);
  }
  if (window.ModCoordination && typeof window.ModCoordination.emit === 'function') {
    try {
      window.ModCoordination.emit('powerSavingModeChanged', { enabled: enabled === true });
    } catch (_) {}
  }
}

/** Apply overlay suppress/restore + notify mods. `suppressed=true` means hide battle overlays. */
function setPowerSavingOverlaysSuppressed(suppressed) {
  const next = suppressed === true;
  if (powerSavingOverlaysSuppressed === next) {
    return;
  }
  powerSavingOverlaysSuppressed = next;
  applyPowerSavingBattleOverlayVisibility(next);
  dispatchPowerSavingModeChanged(next);
}

function schedulePowerSavingOverlayRestoreWhenBattlefieldReady() {
  cancelPendingPowerSavingOverlayRestore();

  if (isNormalBattlefieldReady()) {
    setPowerSavingOverlaysSuppressed(false);
    return;
  }

  // Keep overlays suppressed while the "Autoplaying..." goblin screen is still up
  // ("will resume after this battle"), or until #tiles is back on the real board.
  console.log('[Mod Settings] Power saving off — waiting for battlefield before restoring overlays');

  const watchRoot = document.getElementById('viewport') || document.body;
  powerSavingOverlayRestoreObserver = new MutationObserver(() => {
    if (livePowerSavingModeEnabled) {
      cancelPendingPowerSavingOverlayRestore();
      return;
    }
    if (!isNormalBattlefieldReady()) {
      return;
    }
    cancelPendingPowerSavingOverlayRestore();
    // Brief settle so the normal board can mount before Custom Display re-applies
    powerSavingOverlayRestoreTimer = setTimeout(() => {
      powerSavingOverlayRestoreTimer = null;
      if (livePowerSavingModeEnabled) return;
      if (!isNormalBattlefieldReady()) {
        schedulePowerSavingOverlayRestoreWhenBattlefieldReady();
        return;
      }
      console.log('[Mod Settings] Battlefield restored — re-enabling power-saving-suppressed overlays');
      setPowerSavingOverlaysSuppressed(false);
    }, 200);
  });
  powerSavingOverlayRestoreObserver.observe(watchRoot, {
    childList: true,
    subtree: true,
  });
}

function setLivePowerSavingModeEnabled(enabled, { force = false } = {}) {
  const next = enabled === true;
  if (!force && livePowerSavingModeEnabled === next) {
    return;
  }
  livePowerSavingModeEnabled = next;

  if (next) {
    cancelPendingPowerSavingOverlayRestore();
    setPowerSavingOverlaysSuppressed(true);
    return;
  }

  // Unchecking: defer restore until #autoplay-goblin / Autoplaying screen is gone
  schedulePowerSavingOverlayRestoreWhenBattlefieldReady();
}

function applyPowerSavingBattleOverlayVisibility(enabled) {
  // Better Highscores leaderboard overlay
  try {
    if (typeof window.BetterHighscores?.setPowerSavingSuppressed === 'function') {
      window.BetterHighscores.setPowerSavingSuppressed(enabled);
    } else {
      document
        .querySelectorAll('.better-highscores-container, .better-highscores-restore-btn')
        .forEach((el) => {
          if (enabled) {
            if (el.dataset.powerSavingPrevDisplay == null) {
              el.dataset.powerSavingPrevDisplay = el.style.display || '';
            }
            el.style.display = 'none';
          } else if (el.dataset.powerSavingPrevDisplay != null) {
            el.style.display = el.dataset.powerSavingPrevDisplay;
            delete el.dataset.powerSavingPrevDisplay;
          }
        });
    }
  } catch (error) {
    console.warn('[Mod Settings] Error toggling Better Highscores for power saving:', error);
  }

  // Setup Manager map shortcuts overlay
  try {
    const setupContext =
      window.modLoader?.getModContext?.('setup-manager') ||
      window.modLoader?.getModContext?.('Setup Manager');
    const setupExports = setupContext?.exports;
    if (typeof setupExports?.setPowerSavingSuppressed === 'function') {
      setupExports.setPowerSavingSuppressed(enabled);
    } else {
      document.querySelectorAll('.setup-manager-map-shortcuts, .setup-manager-map-shortcut-preview').forEach((el) => {
        if (enabled) {
          if (el.dataset.powerSavingPrevDisplay == null) {
            el.dataset.powerSavingPrevDisplay = el.style.display || '';
          }
          el.style.display = 'none';
        } else if (el.dataset.powerSavingPrevDisplay != null) {
          el.style.display = el.dataset.powerSavingPrevDisplay;
          delete el.dataset.powerSavingPrevDisplay;
        }
      });
    }
  } catch (error) {
    console.warn('[Mod Settings] Error toggling Setup Manager shortcuts for power saving:', error);
  }

  // Custom Display performance/grid overlays
  try {
    const customDisplayContext =
      window.modLoader?.getModContext?.('custom-display') ||
      window.modLoader?.getModContext?.('Custom Display');
    const customDisplayExports = customDisplayContext?.exports;
    if (typeof customDisplayExports?.setPowerSavingSuppressed === 'function') {
      customDisplayExports.setPowerSavingSuppressed(enabled);
    } else {
      document
        .querySelectorAll(
          '#custom-display-hitbox-overlay, #custom-display-grid-overlay, #custom-display-perf-styles, .custom-display-tile-overlay'
        )
        .forEach((el) => {
          if (enabled) {
            if (el.tagName === 'STYLE') {
              el.remove();
              return;
            }
            if (el.dataset.powerSavingPrevDisplay == null) {
              el.dataset.powerSavingPrevDisplay = el.style.display || '';
            }
            el.style.display = 'none';
          } else if (el.dataset.powerSavingPrevDisplay != null) {
            el.style.display = el.dataset.powerSavingPrevDisplay;
            delete el.dataset.powerSavingPrevDisplay;
          }
        });
    }
  } catch (error) {
    console.warn('[Mod Settings] Error toggling Custom Display for power saving:', error);
  }
}

let missingPowerSavingButtonSince = null;

function syncLivePowerSavingModeFromDom() {
  // During OFF debounce, ignore DOM (defeat often unchecks; overlays must stay held).
  if (isPowerSavingOffDebouncePending()) return;

  const button = findPowerSavingModeCheckboxButton();
  if (!button) {
    // Goblin screen still up means Power saving is still on — don't fake "off" on remount.
    if (document.getElementById('autoplay-goblin')) {
      missingPowerSavingButtonSince = null;
      if (!livePowerSavingModeEnabled) {
        setLivePowerSavingModeEnabled(true);
      }
      return;
    }
    // Session widget may briefly remount — only clear after it's gone for a bit.
    if (!livePowerSavingModeEnabled) {
      missingPowerSavingButtonSince = null;
      return;
    }
    if (!missingPowerSavingButtonSince) missingPowerSavingButtonSince = Date.now();
    const missingMs = Date.now() - missingPowerSavingButtonSince;
    if (missingMs < 500) {
      // The page may not change again on its own, so look once more when the wait is over.
      scheduleAutoplaySessionCheckboxFeatures(500 - missingMs);
      return;
    }
    missingPowerSavingButtonSince = null;
    setLivePowerSavingModeEnabled(false);
    return;
  }
  missingPowerSavingButtonSince = null;
  setLivePowerSavingModeEnabled(isPowerSavingModeCheckboxChecked(button));
}

window.baPowerSavingMode = {
  isEnabled: getLivePowerSavingModeEnabled,
  areOverlaysSuppressed: () => powerSavingOverlaysSuppressed === true,
  setEnabled: setLivePowerSavingModeEnabled,
};

function schedulePowerSavingMismatchRetry(button, delayMs = 150) {
  setTimeout(() => {
    if (!config.persistPowerSavingMode) return;
    if (isPowerSavingOffDebouncePending()) return;
    if (!button?.isConnected) return;
    if (isPowerSavingModeCheckboxChecked(button) === getEffectivePowerSavingModeDesired()) return;
    schedulePersistedPowerSavingModeRestore(delayMs);
  }, delayMs);
}

function restorePersistedPowerSavingMode() {
  if (!config.persistPowerSavingMode) return;
  // During OFF debounce: leave the live checkbox alone — decide only when the timer fires.
  if (isPowerSavingOffDebouncePending()) return;

  const button = findPowerSavingModeCheckboxButton();
  if (!button) {
    if (powerSavingSuspendedAfterMapChange && config.powerSavingModeEnabled) {
      schedulePersistedPowerSavingModeRestore(200);
    }
    return;
  }

  ensurePowerSavingModePersistListener();
  ensurePowerSavingSessionListener();

  const desired = getEffectivePowerSavingModeDesired();
  const checked = isPowerSavingModeCheckboxChecked(button);
  if (checked === desired) return;

  console.log('[Mod Settings] Power saving: sync checkbox', {
    desired,
    checked,
    goblinUp: !!document.getElementById('autoplay-goblin'),
  });

  if (!desired) {
    // Preference off or map switch: force OFF now. Otherwise debounce, then decide.
    if (!config.powerSavingModeEnabled || powerSavingSuspendedAfterMapChange) {
      uncheckPowerSavingModeCheckboxPreservingPreference();
      schedulePowerSavingMismatchRetry(button, 150);
      return;
    }
    schedulePowerSavingOffDebounce();
    return;
  }

  clickPowerSavingModeCheckbox(button, () => {
    setLivePowerSavingModeEnabled(isPowerSavingModeCheckboxChecked(button));
    schedulePowerSavingMismatchRetry(button, 150);
  });
}

function schedulePersistedPowerSavingModeRestore(delayMs = 75) {
  if (powerSavingRestoreDebounceTimer) {
    clearTimeout(powerSavingRestoreDebounceTimer);
  }
  powerSavingRestoreDebounceTimer = setTimeout(() => {
    powerSavingRestoreDebounceTimer = null;
    restorePersistedPowerSavingMode();
  }, delayMs);
}

function ensurePowerSavingModePersistListener() {
  const button = findPowerSavingModeCheckboxButton();
  if (!button) return;

  if (button.dataset.modSettingsPowerSavingPersistBound !== 'true') {
    button.dataset.modSettingsPowerSavingPersistBound = 'true';
    button.addEventListener('click', () => {
      if (powerSavingModeRestorePending) return;
      // Live checkbox is session-gated; preference is controlled by the custom checkbox.
      setLivePowerSavingModeEnabled(isPowerSavingModeCheckboxChecked(button));
    });
  }

  if (powerSavingObservedButton !== button) {
    if (powerSavingStateObserver) {
      powerSavingStateObserver.disconnect();
      powerSavingStateObserver = null;
    }
    powerSavingObservedButton = button;
    powerSavingStateObserver = new MutationObserver(() => {
      if (powerSavingModeRestorePending) return;
      // Defeat / end-of-fight: game often unchecks Power saving. Keep goblin ON while
      // OFF debounce is pending; don't restore battlefield overlays mid-gap.
      if (isPowerSavingOffDebouncePending()) {
        if (config.powerSavingModeEnabled) {
          ensurePowerSavingCheckboxOnDuringGap();
        }
        return;
      }

      const checked = isPowerSavingModeCheckboxChecked(button);

      // Observer can fire before board session events on defeat — hold overlays and
      // arm OFF debounce instead of flashing the battlefield.
      if (
        !checked &&
        config.persistPowerSavingMode &&
        config.powerSavingModeEnabled &&
        livePowerSavingModeEnabled &&
        !isPowerSavingActiveSession()
      ) {
        lastPowerSavingSessionActive = false;
        setLivePowerSavingModeEnabled(true);
        ensurePowerSavingCheckboxOnDuringGap();
        schedulePowerSavingOffDebounce();
        return;
      }

      setLivePowerSavingModeEnabled(checked);
      // Game remounted/reset the checkbox — re-apply session-gated persisted state.
      if (
        config.persistPowerSavingMode &&
        checked !== getEffectivePowerSavingModeDesired()
      ) {
        schedulePersistedPowerSavingModeRestore(50);
      }
    });
    powerSavingStateObserver.observe(button, {
      attributes: true,
      attributeFilter: ['aria-checked', 'data-state'],
    });
  }
}

function applyAutoplaySessionCheckboxVisibility() {
  for (const label of findAutoplaySessionCheckboxLabels()) {
    if (labelTextMatchesMarkers(label.textContent, STOP_AFTER_DEFEAT_LABEL_MARKERS)) {
      setSessionCheckboxLabelHidden(label, !!config.hideStopAfterDefeat, 'stopAfterDefeat');
      continue;
    }

    if (labelTextMatchesMarkers(label.textContent, POWER_SAVING_MODE_LABEL_MARKERS)) {
      setSessionCheckboxLabelHidden(label, !!config.hidePowerSavingMode, 'powerSavingMode');
    }
  }
  applyPersistentPowersaverInGameLabel();
}

function applyAutoplaySessionCheckboxFeatures() {
  enforceHideStopAfterDefeatForSeamlessAutoplay();
  applyAutoplaySessionCheckboxVisibility();
  updateHideStopAfterDefeatCheckboxState();
  ensurePowerSavingModePersistListener();
  ensurePowerSavingSessionListener();
  schedulePersistedPowerSavingModeRestore(0);
  syncLivePowerSavingModeFromDom();
}

let autoplaySessionFeaturesDebounceTimer = null;

function scheduleAutoplaySessionCheckboxFeatures(delayMs = 50) {
  if (autoplaySessionFeaturesDebounceTimer) {
    clearTimeout(autoplaySessionFeaturesDebounceTimer);
  }
  autoplaySessionFeaturesDebounceTimer = setTimeout(() => {
    autoplaySessionFeaturesDebounceTimer = null;
    applyAutoplaySessionCheckboxFeatures();
  }, delayMs);
}

function startAutoplaySessionCheckboxObserver() {

  const observer = new MutationObserver(() => {
    scheduleAutoplaySessionCheckboxFeatures();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true, ignoreBoardChurn: true
  });

  return observer;
}

// =======================
// 12. Website Footer Functions
// =======================

// Hide website footer
function hideWebsiteFooter() {
  const footer = document.querySelector('footer.mt-5');
  if (footer) {
    footer.style.display = 'none';
  }
}

// Show website footer
function showWebsiteFooter() {
  const footer = document.querySelector('footer.mt-5');
  if (footer) {
    footer.style.display = '';
    console.log('[Mod Settings] Website footer shown');
  }
}

// =======================
// 11. Compact Nav Bar Functions
// =======================

// Apply compact nav bar (hide text, show only icons)
function applyCompactNavBar() {
  const navs = getNavElementsForCompactBar();
  if (navs.length === 0) {
    console.log('[Mod Settings] No nav elements found for compact bar');
    return;
  }

  navs.forEach(nav => {
    nav.querySelectorAll('button').forEach(button => {
      button.querySelectorAll('span').forEach(span => {
        if (isNavBarLabelSpan(span)) {
          span.style.display = 'none';
          span.setAttribute('data-compact-nav-hidden', 'true');
        }
      });
    });
  });

  console.log('[Mod Settings] Compact nav bar applied - text hidden');
}

function isInventoryWidgetHeader(header) {
  if (!header) return false;
  if (header.querySelector('img[alt="inventory" i], img[alt="Inventário" i], img[alt="Inventario" i], img[src*="inventory.png"]')) {
    return true;
  }
  const labelText = normalizeForLabelMatch(header.textContent);
  return labelText.includes('inventory') || labelText.includes('inventario');
}

function isInventoryWidgetPinned() {
  const root = findInventoryWidgetRoot();
  // Prefer icons inside the inventory widget — after pinning, aria-label/button may remount away.
  if (root?.querySelector('svg.lucide-pin-off')) return true;
  if (root?.querySelector('svg.lucide-pin')) return false;

  const pinButton = getInventoryWidgetPinButton();
  if (!pinButton) return null;
  const icon = pinButton.querySelector('svg');
  if (!icon) return null;
  if (icon.classList.contains('lucide-pin-off')) return true;
  if (icon.classList.contains('lucide-pin')) return false;
  return null;
}

function getInventoryWidgetPinButton() {
  const root = findInventoryWidgetRoot();
  if (root) {
    const inRoot =
      root.querySelector('button[aria-label="Pin widget"]') ||
      root.querySelector('button[aria-label="Unpin widget"]') ||
      root.querySelector('button[aria-label*="Pin" i]') ||
      root.querySelector('button[aria-label*="Fixar" i]') ||
      root.querySelector('button[aria-label*="Desafixar" i]') ||
      root.querySelector('button:has(svg.lucide-pin-off), button:has(svg.lucide-pin)');
    if (inRoot) return inRoot;
  }

  const inventoryHeaders = Array.from(
    document.querySelectorAll(
      '#game-sidebar-id h2.widget-top-text, #game-sidebar-id .widget-top.widget-top-text, [role="dialog"] h2.widget-top-text, [role="dialog"] .widget-top.widget-top-text, h2.widget-top-text, .widget-top.widget-top-text'
    )
  );
  for (const header of inventoryHeaders) {
    if (!isInventoryWidgetHeader(header)) continue;
    const pinBtn =
      header.querySelector('button[aria-label="Pin widget"], button[aria-label="Unpin widget"]') ||
      header.parentElement?.querySelector?.('button[aria-label="Pin widget"], button[aria-label="Unpin widget"]') ||
      header.querySelector('button[aria-label*="Fixar" i], button[aria-label*="Desafixar" i]') ||
      header.parentElement?.querySelector?.('button[aria-label*="Fixar" i], button[aria-label*="Desafixar" i]') ||
      header.querySelector('button:has(svg.lucide-pin-off), button:has(svg.lucide-pin)') ||
      header.parentElement?.querySelector?.('button:has(svg.lucide-pin-off), button:has(svg.lucide-pin)');
    if (pinBtn) return pinBtn;
  }
  return null;
}

function findInventoryWidgetRoot() {
  const grid = document.querySelector('.container-inventory-4');
  if (grid) {
    let el = grid.parentElement;
    while (el && el !== document.body) {
      if (el.classList?.contains('fixed')) {
        return el;
      }
      el = el.parentElement;
    }
  }

  const headers = document.querySelectorAll(
    '.widget-top.widget-top-text[aria-roledescription="draggable"], .widget-top.widget-top-text'
  );
  for (const header of headers) {
    if (!isInventoryWidgetHeader(header)) continue;
    let el = header.parentElement;
    while (el && el !== document.body) {
      if (el.classList?.contains('fixed')) {
        return el;
      }
      el = el.parentElement;
    }
  }
  return null;
}

function getInventoryWidgetDragHandle(root = findInventoryWidgetRoot()) {
  if (!root) return null;
  return root.querySelector(
    '.widget-top[aria-roledescription="draggable"], .widget-top.widget-top-text[role="button"], .widget-top.widget-top-text'
  );
}

function clampInventoryLeftTop(root, left, top) {
  const rect = root.getBoundingClientRect();
  const width = Math.max(40, root.offsetWidth || Math.round(rect.width) || 280);
  const height = Math.max(40, root.offsetHeight || Math.round(rect.height) || 200);
  const margin = 8;
  const minLeft = margin;
  const minTop = margin;
  const maxLeft = Math.max(minLeft, Math.round(window.innerWidth - width - margin));
  const maxTop = Math.max(minTop, Math.round(window.innerHeight - height - margin));
  const clamped = {
    left: Math.min(maxLeft, Math.max(minLeft, Math.round(left))),
    top: Math.min(maxTop, Math.max(minTop, Math.round(top)))
  };
  if (clamped.left !== Math.round(left) || clamped.top !== Math.round(top)) {
    logPersistentInventory('clamped off-screen position', {
      requested: { left, top },
      clamped,
      viewport: { w: window.innerWidth, h: window.innerHeight },
      size: { width, height }
    });
  }
  return clamped;
}

function getSavedInventoryWidgetPosition() {
  const left = config.inventoryWidgetLeft;
  const top = config.inventoryWidgetTop;
  if (!Number.isFinite(left) || !Number.isFinite(top)) {
    return { left: null, top: null };
  }
  return { left: Math.round(left), top: Math.round(top) };
}

function buildPersistentInventoryPositionStyleCss(left, top) {
  return (
    `[${PERSISTENT_INVENTORY_ATTR}="1"]{` +
    `left:${left}px!important;top:${top}px!important;right:auto!important;bottom:auto!important;` +
    `transform:none!important;}`
  );
}

function ensurePersistentInventoryPositionStyle(left, top) {
  const css = buildPersistentInventoryPositionStyleCss(left, top);
  if (persistentInventoryState.positionStyleCss === css) {
    return;
  }
  const styleEl = ensureStyleTag(PERSISTENT_INVENTORY_STYLE_ID);
  styleEl.textContent = css;
  persistentInventoryState.positionStyleCss = css;
}

function clearPersistentInventoryPositionStyle() {
  document.getElementById(PERSISTENT_INVENTORY_STYLE_ID)?.remove();
  persistentInventoryState.positionStyleCss = null;
  document.querySelectorAll(`[${PERSISTENT_INVENTORY_ATTR}]`).forEach((el) => {
    el.removeAttribute(PERSISTENT_INVENTORY_ATTR);
    el.style.removeProperty('left');
    el.style.removeProperty('top');
    el.style.removeProperty('right');
    el.style.removeProperty('bottom');
    el.style.removeProperty('transform');
  });
}

function buildInventoryHorizontalLayoutStyleCss() {
  const colWidth = INVENTORY_SLOT_PX;
  const itemsPerColumn = getInventoryItemsPerColumn();
  return (
    `.${INVENTORY_HEADER_ACTIONS_CLASS}{` +
    `margin-left:auto;flex-shrink:0;display:inline-flex;align-items:center;gap:0;}` +
    `.${INVENTORY_LAYOUT_TOGGLE_CLASS},.${INVENTORY_LOCK_TOGGLE_CLASS}{` +
    `display:inline-flex;align-items:center;justify-content:center;` +
    `width:16px;height:16px;padding:0;box-sizing:border-box;color:#c0c0c0;` +
    `background:transparent;border:0;cursor:pointer;position:relative;z-index:2;line-height:0;}` +
    `.${INVENTORY_LAYOUT_TOGGLE_CLASS}:hover{color:#e8e8e8;}` +
    `.${INVENTORY_LAYOUT_TOGGLE_CLASS}:disabled,.${INVENTORY_LAYOUT_TOGGLE_CLASS}[aria-disabled="true"]{` +
    `color:#666;cursor:not-allowed;opacity:0.55;}` +
    `.${INVENTORY_LAYOUT_TOGGLE_CLASS}:disabled:hover,` +
    `.${INVENTORY_LAYOUT_TOGGLE_CLASS}[aria-disabled="true"]:hover{color:#666;}` +
    `.${INVENTORY_LOCK_TOGGLE_CLASS}[aria-pressed="false"]{color:#a0e0a0;}` +
    `.${INVENTORY_LOCK_TOGGLE_CLASS}[aria-pressed="false"]:hover{color:#b8f0b8;}` +
    `.${INVENTORY_LOCK_TOGGLE_CLASS}[aria-pressed="true"]{color:#f0a0a0;}` +
    `.${INVENTORY_LOCK_TOGGLE_CLASS}[aria-pressed="true"]:hover{color:#ffb3b3;}` +
    `.${INVENTORY_LAYOUT_TOGGLE_CLASS} svg,.${INVENTORY_LOCK_TOGGLE_CLASS} svg{` +
    `width:12px;height:12px;display:block;pointer-events:none;}` +
    `.widget-top.widget-top-text:has(.${INVENTORY_HEADER_ACTIONS_CLASS}){` +
    `height:19px!important;min-height:19px!important;max-height:19px!important;` +
    `box-sizing:border-box;overflow:hidden;}` +
    `[${INVENTORY_HORIZONTAL_ATTR}="1"]{` +
    `max-width:calc(100vw - 16px)!important;height:auto!important;}` +
    `[${INVENTORY_HORIZONTAL_ATTR}="1"] .widget-bottom{` +
    `height:auto!important;max-height:none!important;overflow:visible!important;}` +
    `[${INVENTORY_HORIZONTAL_ATTR}="1"] .widget-bottom > div{` +
    `height:auto!important;max-height:none!important;overflow:visible!important;}` +
    `[${INVENTORY_HORIZONTAL_ATTR}="1"] [data-radix-scroll-area-viewport]{` +
    `overflow-x:auto!important;overflow-y:hidden!important;` +
    `height:auto!important;max-height:none!important;width:100%!important;}` +
    `[${INVENTORY_HORIZONTAL_ATTR}="1"] [data-radix-scroll-area-viewport] > div{` +
    `display:block!important;min-width:max-content!important;width:max-content!important;` +
    `height:auto!important;}` +
    `[${INVENTORY_HORIZONTAL_ATTR}="1"] .container-inventory-4{` +
    `display:grid!important;grid-template-columns:none!important;` +
    `grid-template-rows:repeat(${itemsPerColumn},auto)!important;` +
    `grid-auto-flow:column!important;grid-auto-columns:${colWidth}px!important;` +
    `width:max-content!important;min-width:0!important;height:auto!important;}` +
    `[${INVENTORY_HORIZONTAL_ATTR}="1"] .scrollbar-element[data-orientation="vertical"]{` +
    `display:none!important;}`
  );
}

function buildInventoryColumnsStyleCss() {
  const cols = getInventoryItemsPerColumn();
  const colWidth = INVENTORY_SLOT_PX;
  // Extra chrome: scrollbar gutter + frame padding so 1/2-col grids aren't clipped.
  const chromeX = 20;
  const fitWidth = cols * colWidth + chromeX;
  // Vertical (default) inventory: N columns. Horizontal strip overrides rows separately.
  let css =
    `.container-inventory-4{` +
    `display:grid!important;` +
    `grid-template-columns:repeat(${cols},${colWidth}px)!important;` +
    `width:max-content!important;max-width:100%!important;}` +
    `.${INVENTORY_TITLE_CLASS}{` +
    `min-width:0;${window.BAClip.css}` +
    `flex:1 1 0%;line-height:1;}`;

  // Narrower than default 4-col: shrink widget to the grid and ellipsis the title.
  // Uses INVENTORY_NARROW_ATTR (not persistent-inventory) so width survives drag
  // when data-ba-persistent-inventory is temporarily removed.
  if (cols === 1 || cols === 2) {
    css +=
      `[${INVENTORY_NARROW_ATTR}="${cols}"]{` +
      `width:${fitWidth}px!important;min-width:0!important;max-width:calc(100vw - 16px)!important;}` +
      `[${INVENTORY_NARROW_ATTR}="${cols}"] ` +
      `.widget-top.widget-top-text:has(.${INVENTORY_HEADER_ACTIONS_CLASS}){` +
      `width:100%!important;min-width:0!important;max-width:100%!important;` +
      `box-sizing:border-box;overflow:hidden;gap:0!important;column-gap:0!important;}` +
      `[${INVENTORY_NARROW_ATTR}="${cols}"] .${INVENTORY_HEADER_ACTIONS_CLASS}{` +
      `margin-left:0;gap:0;}` +
      `[${INVENTORY_NARROW_ATTR}="${cols}"] ` +
      `.widget-bottom{width:100%!important;min-width:0!important;max-width:100%!important;}` +
      `[${INVENTORY_NARROW_ATTR}="${cols}"] ` +
      `[data-radix-scroll-area-viewport]{width:100%!important;}`;
  }

  // 1-col header is too tight for "Inventory" + two toggles; drop the label so both icons fit.
  if (cols === 1) {
    // Hide the native title text without touching React's text node: collapse the
    // header's font-size and restore it on the element children (icons/toggles).
    css +=
      `[${INVENTORY_NARROW_ATTR}="1"] .widget-top.widget-top-text{font-size:0!important;}` +
      `[${INVENTORY_NARROW_ATTR}="1"] .widget-top.widget-top-text > *{font-size:16px;}`;
  }

  return css;
}

function isInventoryEmptyFillerSlot(node) {
  if (!(node instanceof HTMLElement)) return false;
  if (node.tagName !== 'DIV') return false;
  if (!node.classList.contains('container-slot')) return false;
  // Real inventory cells are buttons; game pads are bare div.container-slot.
  if (node.matches('button, button *')) return false;
  // Any nested button means this is not an empty pad.
  if (node.querySelector('button')) return false;
  // Empty pads have no item chrome (sprite / rarity / icon img).
  if (node.querySelector('.sprite, .has-rarity, img')) return false;
  return true;
}

function clearInventoryFillerHidden(node) {
  if (!(node instanceof HTMLElement)) return;
  if (!node.hasAttribute(INVENTORY_FILLER_HIDDEN_ATTR)) return;
  node.removeAttribute(INVENTORY_FILLER_HIDDEN_ATTR);
  node.style.removeProperty('display');
}

function clearAllInventoryFillerHidden(scope = document) {
  const root = scope instanceof HTMLElement ? scope : document;
  if (root.hasAttribute?.(INVENTORY_FILLER_HIDDEN_ATTR)) {
    clearInventoryFillerHidden(root);
  }
  root.querySelectorAll?.(`[${INVENTORY_FILLER_HIDDEN_ATTR}]`).forEach((el) => {
    clearInventoryFillerHidden(el);
  });
}

function hideTrailingInventoryEmptySlots(scope = document) {
  // Only when Persistent Inventory is on; otherwise restore any previously hidden pads.
  if (!config.persistentInventory) {
    clearAllInventoryFillerHidden(scope);
    return;
  }

  const grids = new Set();
  if (scope instanceof HTMLElement && scope.classList.contains('container-inventory-4')) {
    grids.add(scope);
  }
  if (scope.querySelectorAll) {
    scope.querySelectorAll('.container-inventory-4').forEach((g) => grids.add(g));
  }

  for (const grid of grids) {
    const children = Array.from(grid.children);
    let trailingStart = children.length;
    for (let i = children.length - 1; i >= 0; i--) {
      if (!isInventoryEmptyFillerSlot(children[i])) break;
      trailingStart = i;
    }

    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (!(child instanceof HTMLElement)) continue;
      if (i >= trailingStart && trailingStart < children.length) {
        child.setAttribute(INVENTORY_FILLER_HIDDEN_ATTR, '1');
        child.style.setProperty('display', 'none', 'important');
      } else if (child.hasAttribute(INVENTORY_FILLER_HIDDEN_ATTR)) {
        clearInventoryFillerHidden(child);
      }
    }
  }
}

function applyInventoryColumnsStyle() {
  const cols = getInventoryItemsPerColumn();
  config.inventoryItemsPerColumn = cols;
  const css = buildInventoryColumnsStyleCss();
  let styleEl = document.getElementById(INVENTORY_COLUMNS_STYLE_ID);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = INVENTORY_COLUMNS_STYLE_ID;
    document.documentElement.appendChild(styleEl);
  }
  if (styleEl.textContent !== css) {
    styleEl.textContent = css;
  }
  const colsAttr = String(cols);
  document.querySelectorAll('.container-inventory-4').forEach((grid) => {
    if (grid.getAttribute(INVENTORY_COLUMNS_ATTR) !== colsAttr) {
      grid.setAttribute(INVENTORY_COLUMNS_ATTR, colsAttr);
    }
  });
  const root = findInventoryWidgetRoot();
  if (root) {
    if (root.getAttribute(INVENTORY_COLUMNS_ATTR) !== colsAttr) {
      root.setAttribute(INVENTORY_COLUMNS_ATTR, colsAttr);
    }
    const wantsNarrow =
      (cols === 1 || cols === 2) &&
      config.inventoryHorizontalLayout !== true &&
      !root.hasAttribute(INVENTORY_HORIZONTAL_ATTR);
    if (wantsNarrow) {
      if (root.getAttribute(INVENTORY_NARROW_ATTR) !== colsAttr) {
        root.setAttribute(INVENTORY_NARROW_ATTR, colsAttr);
      }
    } else if (root.hasAttribute(INVENTORY_NARROW_ATTR)) {
      root.removeAttribute(INVENTORY_NARROW_ATTR);
    }
    ensureInventoryTitleEllipsisSpan(getInventoryWidgetDragHandle(root));
  }
}

function clearInventoryColumnsStyle() {
  document.getElementById(INVENTORY_COLUMNS_STYLE_ID)?.remove();
  document.querySelectorAll(`[${INVENTORY_COLUMNS_ATTR}]`).forEach((el) => {
    el.removeAttribute(INVENTORY_COLUMNS_ATTR);
  });
  document.querySelectorAll(`[${INVENTORY_NARROW_ATTR}]`).forEach((el) => {
    el.removeAttribute(INVENTORY_NARROW_ATTR);
  });
  document.querySelectorAll(`.${INVENTORY_TITLE_CLASS}`).forEach((el) => {
    const parent = el.parentNode;
    if (!parent) {
      el.remove();
      return;
    }
    parent.insertBefore(document.createTextNode(el.textContent || ''), el);
    el.remove();
  });
}

// =======================
// Custom Background
// =======================

const CUSTOM_BACKGROUND_MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8MB raw file — safe because uploads live in IndexedDB, not localStorage
const CUSTOM_BACKGROUND_UPLOAD_MARKER = 'indexeddb:custom-upload';
const CUSTOM_BACKGROUND_DB_NAME = 'ba-mod-settings-custom-background';
const CUSTOM_BACKGROUND_DB_STORE = 'uploads';
const CUSTOM_BACKGROUND_DB_KEY = 'uploadedImage';

// In-memory cache of the uploaded background (populated from IndexedDB on init, or
// immediately on a fresh upload). The data: URI itself never touches localStorage/config —
// only this marker string does — since localStorage's ~5-10MB per-origin quota is shared
// with every other mod's settings, while IndexedDB's quota is far larger.
let customBackgroundUploadedImageCache = null;

function openCustomBackgroundDb() {
  return new Promise((resolve, reject) => {
    try {
      const request = indexedDB.open(CUSTOM_BACKGROUND_DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(CUSTOM_BACKGROUND_DB_STORE)) {
          request.result.createObjectStore(CUSTOM_BACKGROUND_DB_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    } catch (error) {
      reject(error);
    }
  });
}

async function getCustomBackgroundUploadFromDb() {
  const db = await openCustomBackgroundDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(CUSTOM_BACKGROUND_DB_STORE, 'readonly');
      const request = tx.objectStore(CUSTOM_BACKGROUND_DB_STORE).get(CUSTOM_BACKGROUND_DB_KEY);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

async function setCustomBackgroundUploadInDb(dataUrl) {
  const db = await openCustomBackgroundDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(CUSTOM_BACKGROUND_DB_STORE, 'readwrite');
      tx.objectStore(CUSTOM_BACKGROUND_DB_STORE).put(dataUrl, CUSTOM_BACKGROUND_DB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

async function deleteCustomBackgroundUploadFromDb() {
  const db = await openCustomBackgroundDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(CUSTOM_BACKGROUND_DB_STORE, 'readwrite');
      tx.objectStore(CUSTOM_BACKGROUND_DB_STORE).delete(CUSTOM_BACKGROUND_DB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

// Loads the cached upload from IndexedDB on startup, migrating a raw data: URI that an
// earlier version of this feature stored directly in config/localStorage (if present).
async function loadCustomBackgroundUploadCache() {
  if (typeof config.customBackgroundUploadedImage === 'string' && config.customBackgroundUploadedImage) {
    const legacyDataUrl = config.customBackgroundUploadedImage;
    try {
      await setCustomBackgroundUploadInDb(legacyDataUrl);
      customBackgroundUploadedImageCache = legacyDataUrl;
    } catch (error) {
      console.error('[Mod Settings] Failed to migrate legacy custom background to IndexedDB:', error);
      customBackgroundUploadedImageCache = legacyDataUrl;
    }
    if (config.customBackgroundImageUrl === legacyDataUrl) {
      config.customBackgroundImageUrl = CUSTOM_BACKGROUND_UPLOAD_MARKER;
    }
    delete config.customBackgroundUploadedImage;
    saveConfig();
    return;
  }
  try {
    customBackgroundUploadedImageCache = await getCustomBackgroundUploadFromDb();
  } catch (error) {
    console.error('[Mod Settings] Failed to load custom background from IndexedDB:', error);
    customBackgroundUploadedImageCache = null;
  }
  // Self-heal: if the active selection is the uploaded image but it failed to load
  // (IndexedDB unavailable/cleared), don't leave the UI claiming an active background
  // that will never render.
  if (!customBackgroundUploadedImageCache && config.customBackgroundImageUrl === CUSTOM_BACKGROUND_UPLOAD_MARKER) {
    config.customBackgroundImageUrl = '';
    config.customBackgroundFit = 'repeat';
    saveConfig();
  }
}

function isValidCustomBackgroundUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  const trimmed = url.trim();
  if (trimmed.includes("'") || trimmed.includes('\\') || /[\r\n]/.test(trimmed)) return false;
  return /^https?:\/\/\S+$/i.test(trimmed) || /^data:image\/\S+$/i.test(trimmed);
}

function buildCustomBackgroundCss() {
  const isCustomUpload = config.customBackgroundImageUrl === CUSTOM_BACKGROUND_UPLOAD_MARKER;
  const url = isCustomUpload ? customBackgroundUploadedImageCache : config.customBackgroundImageUrl;
  if (!isValidCustomBackgroundUrl(url)) return '';

  const fitRules = {
    repeat: 'background-repeat: repeat; background-size: auto; background-position: 0 0;',
    cover: 'background-repeat: no-repeat; background-size: cover; background-position: center center;',
    contain: 'background-repeat: no-repeat; background-size: contain; background-position: center center;',
    stretch: 'background-repeat: no-repeat; background-size: 100% 100%; background-position: center center;'
  };
  const fit = fitRules[config.customBackgroundFit] ? config.customBackgroundFit : 'repeat';

  return `body.checkered { background-image: url('${url.trim()}') !important; ${fitRules[fit]} }`;
}

function applyCustomBackgroundStyle() {
  const css = buildCustomBackgroundCss();
  if (!css) {
    clearCustomBackgroundStyle();
    return;
  }
  const styleEl = ensureStyleTag(CUSTOM_BACKGROUND_STYLE_ID);
  if (styleEl.textContent !== css) {
    styleEl.textContent = css;
  }
}

function clearCustomBackgroundStyle() {
  document.getElementById(CUSTOM_BACKGROUND_STYLE_ID)?.remove();
}

const CUSTOM_BACKGROUND_ASSET_ORIGIN = 'https://bestiaryarena.com';

// The game's own tiled panel-background textures (same assets Hunt Analyzer's themes draw
// from), offered here as flat, deduplicated preset swatches — one entry per distinct image.
const CUSTOM_BACKGROUND_PRESETS_LIST = [
  { key: 'darker', name: 'Original', asset: window.BAAssets.url('background-darker') },
  { key: 'dark', name: 'Dark', asset: window.BAAssets.url('background-dark') },
  { key: 'regular', name: 'Regular', asset: window.BAAssets.url('background-regular') },
  { key: 'blue', name: 'Frosty', asset: window.BAAssets.url('background-blue') },
  { key: 'green', name: 'Venomous', asset: window.BAAssets.url('background-green') },
  { key: 'red', name: 'Demonic', asset: window.BAAssets.url('background-red') }
];

function resolveCustomBackgroundAssetUrl(asset) {
  if (typeof asset !== 'string' || !asset) return '';
  if (/^https?:\/\//i.test(asset)) return asset;
  return CUSTOM_BACKGROUND_ASSET_ORIGIN + (asset.startsWith('/') ? asset : `/${asset}`);
}

function getCustomBackgroundThemePresets() {
  return CUSTOM_BACKGROUND_PRESETS_LIST.map((p) => ({
    key: p.key,
    name: p.name,
    url: resolveCustomBackgroundAssetUrl(p.asset)
  }));
}

// Per-background fit memory — 'none' aside, every selectable background (each preset key,
// plus 'custom' for the uploaded image) remembers its own fit so switching between them
// doesn't reset the others back to the default.
function resolveCustomBackgroundActiveKey() {
  const url = config.customBackgroundImageUrl;
  if (!url) return 'none';
  if (url === CUSTOM_BACKGROUND_UPLOAD_MARKER) return 'custom';
  const preset = CUSTOM_BACKGROUND_PRESETS_LIST.find((p) => resolveCustomBackgroundAssetUrl(p.asset) === url);
  return preset ? preset.key : 'custom';
}

function getDefaultCustomBackgroundFitForKey(key) {
  return key === 'custom' ? 'cover' : 'repeat';
}

function getCustomBackgroundFitForKey(key) {
  const stored = config.customBackgroundFitByKey && config.customBackgroundFitByKey[key];
  return stored || getDefaultCustomBackgroundFitForKey(key);
}

function setCustomBackgroundFitForKey(key, fit) {
  if (!config.customBackgroundFitByKey || typeof config.customBackgroundFitByKey !== 'object') {
    config.customBackgroundFitByKey = {};
  }
  config.customBackgroundFitByKey[key] = fit;
  config.customBackgroundFit = fit;
}

// ── Right-click "Delete" menu for the uploaded-image swatch ────────────────
const CUSTOM_BACKGROUND_DELETE_MENU_ID = 'mod-settings-custom-background-delete-menu';

function handleCustomBackgroundDeleteMenuOutsideClick(event) {
  const menu = document.getElementById(CUSTOM_BACKGROUND_DELETE_MENU_ID);
  if (menu && !menu.contains(event.target)) closeCustomBackgroundDeleteMenu();
}

function handleCustomBackgroundDeleteMenuEscape(event) {
  if (event.key === 'Escape') closeCustomBackgroundDeleteMenu();
}

function closeCustomBackgroundDeleteMenu() {
  document.getElementById(CUSTOM_BACKGROUND_DELETE_MENU_ID)?.remove();
  document.removeEventListener('mousedown', handleCustomBackgroundDeleteMenuOutsideClick, true);
  document.removeEventListener('keydown', handleCustomBackgroundDeleteMenuEscape, true);
}

function updateAllCustomBackgroundPresetSwatchHighlights() {
  document.querySelectorAll('.custom-background-preset-swatch').forEach((swatch) => {
    const isNone = swatch.dataset.presetKey === 'none';
    const targetValue = swatch.dataset.presetKey === 'custom'
      ? CUSTOM_BACKGROUND_UPLOAD_MARKER
      : (swatch.dataset.presetUrl || '');
    const active = isNone ? !config.customBackgroundImageUrl : config.customBackgroundImageUrl === targetValue;
    swatch.style.borderColor = active ? '#ffaa00' : 'transparent';
  });
}

function deleteCustomBackgroundUpload() {
  const wasActive = config.customBackgroundImageUrl === CUSTOM_BACKGROUND_UPLOAD_MARKER;
  customBackgroundUploadedImageCache = null;
  if (config.customBackgroundFitByKey) delete config.customBackgroundFitByKey.custom;
  if (wasActive) {
    config.customBackgroundImageUrl = '';
    config.customBackgroundFit = 'repeat';
    clearCustomBackgroundStyle();
  }
  saveConfig();
  deleteCustomBackgroundUploadFromDb().catch((error) => {
    console.error('[Mod Settings] Failed to delete uploaded background from IndexedDB:', error);
  });
  document.querySelectorAll('.custom-background-preset-swatch[data-preset-key="custom"]').forEach((el) => el.remove());
  updateAllCustomBackgroundPresetSwatchHighlights();
  if (wasActive) {
    const fitSelector = document.getElementById('custom-background-fit-selector');
    if (fitSelector) fitSelector.value = config.customBackgroundFit;
  }
}

function showCustomBackgroundDeleteMenu(x, y) {
  closeCustomBackgroundDeleteMenu();

  const menu = document.createElement('div');
  menu.id = CUSTOM_BACKGROUND_DELETE_MENU_ID;
  menu.className = 'pixel-font-14';
  Object.assign(menu.style, {
    position: 'fixed',
    left: `${x}px`,
    top: `${y}px`,
    zIndex: '200002',
    background: "url('" + window.BAAssets.url('background-dark') + "') repeat",
    border: '4px solid transparent',
    borderImage: 'url("' + window.BAAssets.url('4-frame') + '") 6 fill stretch',
    borderRadius: '6px',
    padding: '4px',
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.5)'
  });

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pixel-font-14';
  button.textContent = t('mods.betterUI.customBackgroundDeleteUpload');
  Object.assign(button.style, {
    width: '170px',
    height: '28px',
    fontSize: '13px',
    lineHeight: '1.2',
    backgroundColor: '#4a2a2a',
    color: '#ff8a8a',
    border: '1px solid #e06c75',
    borderRadius: '4px',
    cursor: 'pointer',
    pointerEvents: 'auto',
    textShadow: '1px 1px 0px rgba(0,0,0,0.8)'
  });
  button.addEventListener('mouseenter', () => { button.style.backgroundColor = '#3a1a1a'; });
  button.addEventListener('mouseleave', () => { button.style.backgroundColor = '#4a2a2a'; });
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    deleteCustomBackgroundUpload();
    closeCustomBackgroundDeleteMenu();
  });

  menu.appendChild(button);
  document.body.appendChild(menu);

  const rect = menu.getBoundingClientRect();
  if (rect.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - rect.width - 8)}px`;
  if (rect.bottom > window.innerHeight - 8) menu.style.top = `${Math.max(8, window.innerHeight - rect.height - 8)}px`;

  setTimeout(() => {
    document.addEventListener('mousedown', handleCustomBackgroundDeleteMenuOutsideClick, true);
    document.addEventListener('keydown', handleCustomBackgroundDeleteMenuEscape, true);
  }, 0);
}

function ensureInventoryTitleEllipsisSpan(handle) {
  // Intentionally a no-op. This used to replaceChild() React's own title text node
  // with a wrapper <span>, which left React holding a stale node and crashed the app
  // with "Node.insertBefore / removeChild ... not a child of this node" on the next
  // render of the inventory header (see .claude/CLAUDE.md). Narrow-mode title
  // hiding is done in CSS now (buildInventoryColumnsStyleCss).
  return;
  // eslint-disable-next-line no-unreachable
  if (!handle || handle.querySelector(`.${INVENTORY_TITLE_CLASS}`)) return;
  for (const node of Array.from(handle.childNodes)) {
    if (node.nodeType !== Node.TEXT_NODE) continue;
    const text = node.textContent || '';
    if (!text.trim()) continue;
    const span = document.createElement('span');
    span.className = INVENTORY_TITLE_CLASS;
    span.textContent = text;
    handle.replaceChild(span, node);
    return;
  }
}

function ensureInventoryHorizontalLayoutStyle() {
  applyInventoryColumnsStyle();
  const css = buildInventoryHorizontalLayoutStyleCss();
  if (persistentInventoryState.horizontalLayoutCss === css) {
    return;
  }
  let styleEl = document.getElementById(INVENTORY_HORIZONTAL_STYLE_ID);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = INVENTORY_HORIZONTAL_STYLE_ID;
    document.documentElement.appendChild(styleEl);
  }
  styleEl.textContent = css;
  persistentInventoryState.horizontalLayoutCss = css;
}

function clearInventoryHorizontalLayoutStyle() {
  document.getElementById(INVENTORY_HORIZONTAL_STYLE_ID)?.remove();
  persistentInventoryState.horizontalLayoutCss = null;
  document.querySelectorAll(`[${INVENTORY_HORIZONTAL_ATTR}]`).forEach((el) => {
    el.removeAttribute(INVENTORY_HORIZONTAL_ATTR);
  });
}

function getInventoryLayoutToggleIconSvg(horizontal) {
  // Vertical layout → columns icon (switch to horizontal). Horizontal → rows icon.
  if (horizontal) {
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
      'class="lucide lucide-rows-2" aria-hidden="true">' +
      '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 12h18"/></svg>'
    );
  }
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
    'class="lucide lucide-columns-2" aria-hidden="true">' +
    '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M12 3v18"/></svg>'
  );
}

function getInventoryLockToggleIconSvg(locked) {
  if (locked) {
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
      'class="lucide lucide-lock" aria-hidden="true">' +
      '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>'
    );
  }
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
    'class="lucide lucide-lock-open" aria-hidden="true">' +
    '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>'
  );
}

function updateInventoryLayoutToggleLabel(button) {
  if (!button) return;
  const horizontal = config.inventoryHorizontalLayout === true;
  const locked = config.inventoryWidgetLocked === true;
  const pressed = horizontal ? 'true' : 'false';
  if (button.getAttribute('aria-pressed') !== pressed) {
    button.innerHTML = getInventoryLayoutToggleIconSvg(horizontal);
    button.setAttribute('aria-pressed', pressed);
  }
  if (locked) {
    button.disabled = true;
    button.setAttribute('aria-disabled', 'true');
    button.title = t('mods.betterUI.inventoryUnlockToChangeLayout');
  } else {
    button.disabled = false;
    button.removeAttribute('aria-disabled');
    button.title = horizontal ? t('mods.betterUI.inventoryLayoutVertical') : t('mods.betterUI.inventoryLayoutHorizontal');
  }
  button.setAttribute('aria-label', button.title);
}

function updateInventoryLockToggleLabel(button) {
  if (!button) return;
  const locked = config.inventoryWidgetLocked === true;
  const pressed = locked ? 'true' : 'false';
  if (button.getAttribute('aria-pressed') !== pressed) {
    button.innerHTML = getInventoryLockToggleIconSvg(locked);
    button.title = locked
      ? t('mods.betterUI.inventoryUnlockPosition')
      : t('mods.betterUI.inventoryLockPosition');
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', pressed);
  }
}

function stopInventoryHeaderControlDrag(event) {
  // Do not preventDefault — that can suppress the following click.
  event.stopPropagation();
  if (typeof event.stopImmediatePropagation === 'function') {
    event.stopImmediatePropagation();
  }
}

function ensureInventoryHeaderActions(handle) {
  if (!handle) return null;
  ensureInventoryTitleEllipsisSpan(handle);
  let actions = handle.querySelector(`.${INVENTORY_HEADER_ACTIONS_CLASS}`);
  if (!actions) {
    actions = document.createElement('span');
    actions.className = INVENTORY_HEADER_ACTIONS_CLASS;
    handle.appendChild(actions);
  }
  return actions;
}

function inventoryHorizontalLayoutNeedsSync(root = findInventoryWidgetRoot()) {
  if (!root) return false;
  const handle = getInventoryWidgetDragHandle(root);
  if (!handle) return false;
  const wantsHorizontal = config.inventoryHorizontalLayout === true;
  const hasHorizontalAttr = root.hasAttribute(INVENTORY_HORIZONTAL_ATTR);
  const actions = handle.querySelector(`.${INVENTORY_HEADER_ACTIONS_CLASS}`);
  const hasLayoutToggle = !!actions?.querySelector(`.${INVENTORY_LAYOUT_TOGGLE_CLASS}`);
  const hasLockToggle = !!actions?.querySelector(`.${INVENTORY_LOCK_TOGGLE_CLASS}`);
  return !hasLayoutToggle || !hasLockToggle || wantsHorizontal !== hasHorizontalAttr;
}

function injectInventoryLayoutToggle(root = findInventoryWidgetRoot()) {
  if (!config.persistentInventory) return;
  const handle = getInventoryWidgetDragHandle(root);
  if (!handle) return;

  ensureInventoryHorizontalLayoutStyle();
  const actions = ensureInventoryHeaderActions(handle);
  if (!actions) return;

  let lockButton = actions.querySelector(`.${INVENTORY_LOCK_TOGGLE_CLASS}`);
  if (!lockButton) {
    lockButton = document.createElement('button');
    lockButton.type = 'button';
    lockButton.className = INVENTORY_LOCK_TOGGLE_CLASS;
    lockButton.addEventListener('pointerdown', stopInventoryHeaderControlDrag, true);
    lockButton.addEventListener('mousedown', stopInventoryHeaderControlDrag, true);
    lockButton.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (typeof event.stopImmediatePropagation === 'function') {
        event.stopImmediatePropagation();
      }
      config.inventoryWidgetLocked = !config.inventoryWidgetLocked;
      saveConfig();
      updateInventoryLockToggleLabel(lockButton);
      updateInventoryLayoutToggleLabel(actions.querySelector(`.${INVENTORY_LAYOUT_TOGGLE_CLASS}`));
      logPersistentInventory('position lock', { locked: config.inventoryWidgetLocked === true });
    });
    actions.appendChild(lockButton);
  }
  updateInventoryLockToggleLabel(lockButton);

  let button = actions.querySelector(`.${INVENTORY_LAYOUT_TOGGLE_CLASS}`);
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.className = INVENTORY_LAYOUT_TOGGLE_CLASS;
    button.addEventListener('pointerdown', stopInventoryHeaderControlDrag, true);
    button.addEventListener('mousedown', stopInventoryHeaderControlDrag, true);
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (typeof event.stopImmediatePropagation === 'function') {
        event.stopImmediatePropagation();
      }
      if (config.inventoryWidgetLocked === true || button.disabled) return;
      config.inventoryHorizontalLayout = !config.inventoryHorizontalLayout;
      saveConfig();
      const liveRoot = findInventoryWidgetRoot() || root;
      applyInventoryHorizontalLayout(liveRoot);
      void liveRoot?.offsetHeight;
      // Re-place with final size so clamp matches the new layout.
      if (
        liveRoot &&
        Number.isFinite(config.inventoryWidgetLeft) &&
        Number.isFinite(config.inventoryWidgetTop)
      ) {
        applyInventoryWidgetPosition(liveRoot);
      }
      updateInventoryLayoutToggleLabel(button);
    });
    actions.appendChild(button);
  }
  updateInventoryLayoutToggleLabel(button);
}

function removeInventoryLayoutToggle(root = findInventoryWidgetRoot()) {
  const scope = root || document;
  scope.querySelectorAll?.(`.${INVENTORY_HEADER_ACTIONS_CLASS}`).forEach((el) => el.remove());
  document.querySelectorAll(`.${INVENTORY_HEADER_ACTIONS_CLASS}`).forEach((el) => el.remove());
  scope.querySelectorAll?.(`.${INVENTORY_LAYOUT_TOGGLE_CLASS}`).forEach((el) => el.remove());
  document.querySelectorAll(`.${INVENTORY_LAYOUT_TOGGLE_CLASS}`).forEach((el) => el.remove());
  scope.querySelectorAll?.(`.${INVENTORY_LOCK_TOGGLE_CLASS}`).forEach((el) => el.remove());
  document.querySelectorAll(`.${INVENTORY_LOCK_TOGGLE_CLASS}`).forEach((el) => el.remove());
}

function applyInventoryHorizontalLayout(root = findInventoryWidgetRoot()) {
  if (!config.persistentInventory) {
    clearInventoryHorizontalLayoutStyle();
    removeInventoryLayoutToggle();
    return false;
  }
  if (!root) return false;

  ensureInventoryHorizontalLayoutStyle();
  injectInventoryLayoutToggle(root);

  const wantsHorizontal = config.inventoryHorizontalLayout === true;
  if (wantsHorizontal) {
    if (!root.hasAttribute(INVENTORY_HORIZONTAL_ATTR)) {
      root.setAttribute(INVENTORY_HORIZONTAL_ATTR, '1');
    }
  } else if (root.hasAttribute(INVENTORY_HORIZONTAL_ATTR)) {
    root.removeAttribute(INVENTORY_HORIZONTAL_ATTR);
  }
  // Narrow fit depends on horizontal vs vertical.
  applyInventoryColumnsStyle();

  return true;
}

function applyInventoryWidgetPosition(root = findInventoryWidgetRoot()) {
  if (!config.persistentInventory || !root || persistentInventoryState.dragActive) {
    return false;
  }
  const saved = getSavedInventoryWidgetPosition();
  if (saved.left == null || saved.top == null) {
    logPersistentInventory('skip apply (no saved left/top)');
    return true; // nothing to place — count as done
  }
  const measuredWidth = root.offsetWidth || Math.round(root.getBoundingClientRect().width) || 0;
  if (measuredWidth < 40) {
    logPersistentInventory('skip apply (widget not laid out yet)', { measuredWidth });
    return false;
  }

  const { left, top } = clampInventoryLeftTop(root, saved.left, saved.top);
  ensurePersistentInventoryPositionStyle(left, top);
  if (!root.hasAttribute(PERSISTENT_INVENTORY_ATTR)) {
    root.setAttribute(PERSISTENT_INVENTORY_ATTR, '1');
  }
  const leftPx = `${left}px`;
  const topPx = `${top}px`;
  if (root.style.left !== leftPx) root.style.left = leftPx;
  if (root.style.top !== topPx) root.style.top = topPx;
  if (root.style.right !== 'auto') root.style.right = 'auto';
  if (root.style.bottom !== 'auto') root.style.bottom = 'auto';
  if (root.style.transform !== 'none') root.style.transform = 'none';
  logPersistentInventory('applied position', {
    left,
    top,
    elapsedMs: persistentInventoryState.restoreStartedAt
      ? Date.now() - persistentInventoryState.restoreStartedAt
      : null
  });
  return true;
}

function saveInventoryWidgetPinnedFromDom() {
  if (!config.persistentInventory || persistentInventoryState.restoring) {
    return false;
  }
  const pinned = isInventoryWidgetPinned();
  // Only persist real pin reads; never treat "inventory closed" / unknown as unpinned.
  if (pinned !== true && pinned !== false) {
    return false;
  }
  if (config.inventoryWidgetPinned === pinned) {
    return false;
  }
  config.inventoryWidgetPinned = pinned;
  saveConfig();
  logPersistentInventory('saved pin state', { pinned });
  return true;
}

function bindPersistentInventoryPinButtonListener(root = findInventoryWidgetRoot()) {
  if (!config.persistentInventory) return;
  const scope = root || document;
  const pinButton = scope.querySelector?.('button[aria-label="Pin widget"]') || getInventoryWidgetPinButton();
  if (!pinButton || pinButton.dataset.baPersistentPinBound === '1') return;
  pinButton.dataset.baPersistentPinBound = '1';
  pinButton.addEventListener('click', () => {
    scheduleTimeout(() => {
      if (!config.persistentInventory || persistentInventoryState.restoring) return;
      saveInventoryWidgetPinnedFromDom();
    }, 60);
  });
}

function setPersistentInventoryRestoringVisual(active, root = findInventoryWidgetRoot()) {
  const styleEl = document.getElementById(PERSISTENT_INVENTORY_RESTORE_STYLE_ID);
  if (active) {
    const el = ensureStyleTag(PERSISTENT_INVENTORY_RESTORE_STYLE_ID);
    el.textContent =
      `[${PERSISTENT_INVENTORY_RESTORING_ATTR}="1"] button.widget-top-button,` +
      `[${PERSISTENT_INVENTORY_RESTORING_ATTR}="1"] button[aria-label="Pin widget"],` +
      `[${PERSISTENT_INVENTORY_RESTORING_ATTR}="1"] button[aria-label="Unpin widget"],` +
      `[${PERSISTENT_INVENTORY_RESTORING_ATTR}="1"] button[aria-label*="Fixar" i],` +
      `[${PERSISTENT_INVENTORY_RESTORING_ATTR}="1"] button[aria-label*="Desafixar" i]{` +
      'display:block!important;visibility:visible!important;pointer-events:all!important;opacity:1!important;}';
    if (root) {
      root.setAttribute(PERSISTENT_INVENTORY_RESTORING_ATTR, '1');
    }
    return;
  }
  styleEl?.remove();
  document.querySelectorAll(`[${PERSISTENT_INVENTORY_RESTORING_ATTR}]`).forEach((node) => {
    node.removeAttribute(PERSISTENT_INVENTORY_RESTORING_ATTR);
  });
}

function isInventoryWidgetReadyForPin(root = findInventoryWidgetRoot()) {
  if (!root) return false;
  const dialogState = root.getAttribute('data-state');
  if (dialogState && dialogState !== 'open') return false;
  const grid = root.querySelector('.container-inventory-4');
  if (!grid) return false;
  const width = grid.offsetWidth || Math.round(grid.getBoundingClientRect().width) || 0;
  return width >= 40;
}

function withProgrammaticClickTarget(button, fn) {
  if (!button || typeof fn !== 'function') return false;
  const hadHidden = button.classList.contains('hidden');
  const prevDisplay = button.style.display;
  const prevVisibility = button.style.visibility;
  const prevPointerEvents = button.style.pointerEvents;
  const prevOpacity = button.style.opacity;
  if (hadHidden) button.classList.remove('hidden');
  button.style.display = 'block';
  button.style.visibility = 'visible';
  button.style.pointerEvents = 'all';
  button.style.opacity = '1';
  try {
    button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return fn(button) === true;
  } finally {
    if (hadHidden) button.classList.add('hidden');
    button.style.display = prevDisplay;
    button.style.visibility = prevVisibility;
    button.style.pointerEvents = prevPointerEvents;
    button.style.opacity = prevOpacity;
  }
}

function triggerWidgetPinButton(button) {
  return withProgrammaticClickTarget(button, (target) => {
    const rect = target.getBoundingClientRect();
    const clientX = Math.round(rect.left + Math.max(1, rect.width) / 2);
    const clientY = Math.round(rect.top + Math.max(1, rect.height) / 2);
    const pointerBase = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX,
      clientY,
      button: 0,
      buttons: 1,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true
    };
    const mouseBase = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX,
      clientY,
      button: 0,
      buttons: 1
    };
    try {
      target.focus?.({ preventScroll: true });
    } catch (_) {
      // Focus is best effort only.
    }
    const clickTarget = target.querySelector('svg') || target;
    const targets = clickTarget === target ? [target] : [target, clickTarget];
    for (const el of targets) {
      el.dispatchEvent(new PointerEvent('pointerover', pointerBase));
      el.dispatchEvent(new PointerEvent('pointerenter', pointerBase));
      el.dispatchEvent(new MouseEvent('mouseover', mouseBase));
      el.dispatchEvent(new MouseEvent('mouseenter', mouseBase));
      el.dispatchEvent(new PointerEvent('pointerdown', pointerBase));
      el.dispatchEvent(new MouseEvent('mousedown', mouseBase));
      el.dispatchEvent(new PointerEvent('pointerup', { ...pointerBase, buttons: 0 }));
      el.dispatchEvent(new MouseEvent('mouseup', { ...mouseBase, buttons: 0 }));
      el.dispatchEvent(new MouseEvent('click', { ...mouseBase, buttons: 0 }));
    }
    try {
      target.click();
    } catch (_) {
      // Native click is best effort after synthetic events.
    }
    return true;
  });
}

function clearPersistentInventoryRestoreTimeouts() {
  persistentInventoryState.restoreTimeouts.forEach((timeoutId) => {
    clearTimeout(timeoutId);
    activeTimeouts.delete(timeoutId);
  });
  persistentInventoryState.restoreTimeouts = [];
}

function schedulePersistentInventoryRestoreStep(fn, delay) {
  const timeoutId = scheduleTimeout(fn, delay);
  persistentInventoryState.restoreTimeouts.push(timeoutId);
  return timeoutId;
}

/**
 * Pinned restore only: open inventory → pin if needed → place at saved left/top once.
 * If left/top are null, still open+pin but skip position apply.
 */
function runPersistentInventoryRestoreAttempt() {
  const elapsedMs = persistentInventoryState.restoreStartedAt
    ? Date.now() - persistentInventoryState.restoreStartedAt
    : 0;

  if (!config.persistentInventory) {
    logPersistentInventory('restore attempt skipped (feature off)', { elapsedMs });
    return true;
  }

  // Not pinned → leave the game alone. Only listen so a later pin/drag can be saved.
  if (config.inventoryWidgetPinned !== true) {
    const root = findInventoryWidgetRoot();
    logPersistentInventory('restore idle (not pinned in config)', {
      elapsedMs,
      inventoryOpen: Boolean(root),
      configPinned: config.inventoryWidgetPinned
    });
    if (root) {
      bindPersistentInventoryDragListeners();
      bindPersistentInventoryPinButtonListener(root);
    }
    return true;
  }

  const root = findInventoryWidgetRoot();
  if (!root) {
    const shouldRetryOpen =
      !persistentInventoryState.openedInventory ||
      elapsedMs - (persistentInventoryState.lastOpenAttemptAt || 0) > 700;
    if (shouldRetryOpen) {
      logPersistentInventory(
        persistentInventoryState.openedInventory
          ? 'inventory still closed → retry open'
          : 'inventory closed → opening',
        { elapsedMs }
      );
      persistentInventoryState.openedInventory = true;
      persistentInventoryState.lastOpenAttemptAt = elapsedMs;
      openInventoryFromHotkey();
    } else {
      logPersistentInventory('waiting for inventory root after open', { elapsedMs });
    }
    return false;
  }

  setPersistentInventoryRestoringVisual(true, root);

  if (!isInventoryWidgetReadyForPin(root)) {
    logPersistentInventory('waiting for inventory widget ready', { elapsedMs });
    return false;
  }

  const pinned = isInventoryWidgetPinned();
  const hasPinButton = Boolean(getInventoryWidgetPinButton());
  const saved = getSavedInventoryWidgetPosition();
  logPersistentInventory('inventory open', {
    elapsedMs,
    pinned,
    hasPinButton,
    clickedPin: persistentInventoryState.clickedPin,
    saved
  });

  if (pinned === false) {
    const pinButton = getInventoryWidgetPinButton();
    if (!pinButton) {
      logPersistentInventory('pin button missing', { elapsedMs });
      return false;
    }
    const attempts = persistentInventoryState.pinClickAttempts || 0;
    const canClickPin =
      attempts < 10 &&
      (!persistentInventoryState.lastPinClickAt ||
        elapsedMs - persistentInventoryState.lastPinClickAt > 350);
    if (canClickPin) {
      persistentInventoryState.pinClickAttempts = attempts + 1;
      persistentInventoryState.clickedPin = true;
      persistentInventoryState.lastPinClickAt = elapsedMs;
      const clicked = triggerWidgetPinButton(pinButton);
      logPersistentInventory('clicking pin', {
        elapsedMs,
        attempt: persistentInventoryState.pinClickAttempts,
        clicked,
        rect: pinButton.getBoundingClientRect()
      });
    } else {
      logPersistentInventory('waiting for pin to stick', {
        elapsedMs,
        attempts: persistentInventoryState.pinClickAttempts
      });
    }
    return false;
  }

  persistentInventoryState.pinClickAttempts = 0;

  // After pin click the control often remounts/disappears briefly — treat as done
  // only when the pin control is gone (not when it still shows unpinned).
  if (pinned !== true) {
    if (persistentInventoryState.clickedPin && pinned == null && !hasPinButton) {
      logPersistentInventory('pin control unavailable after click → treating as pinned', {
        elapsedMs,
        hasPinButton
      });
    } else {
      logPersistentInventory('pin state unknown', { elapsedMs, pinned, hasPinButton });
      return false;
    }
  }

  // Layout first (horizontal vs vertical changes height/width). Clamping while tall
  // pushes top upward; then switching to a short strip leaves it too high.
  applyInventoryHorizontalLayout(root);
  void root.offsetHeight; // force reflow so clamp uses final size

  if (!persistentInventoryState.positionApplied) {
    const applied = applyInventoryWidgetPosition(root);
    if (!applied) {
      return false;
    }
    persistentInventoryState.positionApplied = true;
  }

  bindPersistentInventoryDragListeners();
  bindPersistentInventoryPinButtonListener(root);
  setPersistentInventoryRestoringVisual(false, root);
  logPersistentInventory('restore complete', {
    elapsedMs,
    pinned: pinned === true ? true : 'assumed-after-click',
    saved: getSavedInventoryWidgetPosition()
  });
  return true;
}

function applyPersistentInventory() {
  if (!config.persistentInventory) return;
  if (isPausedForAnalysis || isAnalysisBlockingModActive()) return;

  startPersistentInventoryObserver();
  applyInventoryHorizontalLayout(findInventoryWidgetRoot());

  // Feature on but not pinned: do not open, close, pin, or move the inventory.
  if (config.inventoryWidgetPinned !== true) {
    logPersistentInventory('apply skipped (config not pinned)', {
      configPinned: config.inventoryWidgetPinned,
      saved: getSavedInventoryWidgetPosition()
    });
    clearPersistentInventoryRestoreTimeouts();
    persistentInventoryState.restoreStarted = false;
    persistentInventoryState.restoreComplete = true;
    persistentInventoryState.restoring = false;
    persistentInventoryState.positionApplied = false;
    bindPersistentInventoryDragListeners();
    applyInventoryHorizontalLayout(findInventoryWidgetRoot());
    return;
  }

  clearPersistentInventoryRestoreTimeouts();
  persistentInventoryState.restoreStarted = true;
  persistentInventoryState.restoreComplete = false;
  persistentInventoryState.restoring = true;
  persistentInventoryState.positionApplied = false;
  persistentInventoryState.restoreStartedAt = Date.now();
  persistentInventoryState.openedInventory = false;
  persistentInventoryState.clickedPin = false;
  persistentInventoryState.lastPinClickAt = 0;
  persistentInventoryState.lastOpenAttemptAt = 0;
  persistentInventoryState.pinClickAttempts = 0;

  logPersistentInventory('restore started', {
    saved: getSavedInventoryWidgetPosition(),
    configPinned: config.inventoryWidgetPinned
  });

  const attemptDelays = [0, 50, 100, 200, 350, 550, 800, 1200, 1800, 2500, 3200, 4000];
  attemptDelays.forEach((delay, index) => {
    schedulePersistentInventoryRestoreStep(() => {
      if (!config.persistentInventory) return;
      if (config.inventoryWidgetPinned !== true) {
        persistentInventoryState.restoreComplete = true;
        persistentInventoryState.restoring = false;
        setPersistentInventoryRestoringVisual(false);
        logPersistentInventory('restore aborted (config unpinned mid-run)');
        return;
      }
      persistentInventoryState.lastRestoreStepAt = Date.now();
      logPersistentInventory(`restore step #${index + 1}`, {
        delayMs: delay,
        elapsedMs: Date.now() - persistentInventoryState.restoreStartedAt
      });
      const done = runPersistentInventoryRestoreAttempt();
      if (done || index === attemptDelays.length - 1) {
        persistentInventoryState.restoreComplete = done;
        persistentInventoryState.restoring = false;
        setPersistentInventoryRestoringVisual(false);
        if (done) {
          clearPersistentInventoryRestoreTimeouts();
        }
        if (config.inventoryWidgetPinned === true) {
          bindPersistentInventoryDragListeners();
        }
        logPersistentInventory('restore finished', {
          success: done,
          elapsedMs: Date.now() - persistentInventoryState.restoreStartedAt,
          saved: getSavedInventoryWidgetPosition()
        });
      }
    }, delay);
  });
}

function unbindPersistentInventoryDragListeners() {
  const root = persistentInventoryState.boundDragRoot;
  if (root && persistentInventoryState.onPointerDown) {
    root.removeEventListener('pointerdown', persistentInventoryState.onPointerDown, true);
  }
  if (persistentInventoryState.onPointerMove) {
    window.removeEventListener('pointermove', persistentInventoryState.onPointerMove, true);
  }
  if (persistentInventoryState.onPointerUp) {
    window.removeEventListener('pointerup', persistentInventoryState.onPointerUp, true);
    window.removeEventListener('pointercancel', persistentInventoryState.onPointerUp, true);
  }
  persistentInventoryState.boundDragRoot = null;
  persistentInventoryState.onPointerDown = null;
  persistentInventoryState.onPointerMove = null;
  persistentInventoryState.onPointerUp = null;
  persistentInventoryState.dragOrigin = null;
  persistentInventoryState.dragActive = false;
}

/**
 * Own the drag with left/top. The game uses dnd-kit transforms; mixing that with a
 * restored left/top makes the panel snap back (transform clears, left/top stay).
 */
function bindPersistentInventoryDragListeners() {
  if (!config.persistentInventory) return;
  const root = findInventoryWidgetRoot();
  if (!root) return;
  if (persistentInventoryState.boundDragRoot === root && persistentInventoryState.onPointerDown) {
    return;
  }
  unbindPersistentInventoryDragListeners();

  persistentInventoryState.onPointerMove = (event) => {
    if (!persistentInventoryState.dragActive || !persistentInventoryState.dragOrigin) return;
    const liveRoot = findInventoryWidgetRoot() || root;
    const { startClientX, startClientY, originLeft, originTop } = persistentInventoryState.dragOrigin;
    const nextLeft = originLeft + (event.clientX - startClientX);
    const nextTop = originTop + (event.clientY - startClientY);
    const clamped = clampInventoryLeftTop(liveRoot, nextLeft, nextTop);
    liveRoot.style.left = `${clamped.left}px`;
    liveRoot.style.top = `${clamped.top}px`;
    liveRoot.style.right = 'auto';
    liveRoot.style.bottom = 'auto';
    liveRoot.style.transform = 'none';
  };

  persistentInventoryState.onPointerUp = () => {
    if (!persistentInventoryState.dragActive) return;
    window.removeEventListener('pointermove', persistentInventoryState.onPointerMove, true);
    const liveRoot = findInventoryWidgetRoot() || root;
    const rect = liveRoot.getBoundingClientRect();
    const clamped = clampInventoryLeftTop(liveRoot, rect.left, rect.top);
    liveRoot.style.left = `${clamped.left}px`;
    liveRoot.style.top = `${clamped.top}px`;
    liveRoot.style.right = 'auto';
    liveRoot.style.bottom = 'auto';
    liveRoot.style.transform = 'none';
    // Re-lock at the drop spot so a React re-render cannot snap it away.
    ensurePersistentInventoryPositionStyle(clamped.left, clamped.top);
    liveRoot.setAttribute(PERSISTENT_INVENTORY_ATTR, '1');
    config.inventoryWidgetLeft = clamped.left;
    config.inventoryWidgetTop = clamped.top;
    // Dragging a persistent inventory means we should restore it pinned next load.
    config.inventoryWidgetPinned = true;
    saveConfig();
    logPersistentInventory('saved position', clamped);
    persistentInventoryState.dragOrigin = null;
    persistentInventoryState.dragActive = false;
    bindPersistentInventoryPinButtonListener(liveRoot);
  };

  persistentInventoryState.onPointerDown = (event) => {
    if (event.button != null && event.button !== 0) return;
    const handle = getInventoryWidgetDragHandle(root);
    if (!handle || !handle.contains(event.target)) return;
    if (event.target.closest?.('button[aria-label="Pin widget"], button[aria-label="Unpin widget"]')) return;
    if (event.target.closest?.('button:has(svg.lucide-pin), button:has(svg.lucide-pin-off)')) return;
    if (event.target.closest?.(`.${INVENTORY_LAYOUT_TOGGLE_CLASS}`)) return;
    if (event.target.closest?.(`.${INVENTORY_LOCK_TOGGLE_CLASS}`)) return;
    if (event.target.closest?.(`.${INVENTORY_HEADER_ACTIONS_CLASS}`)) return;

    // Locked: block game dnd-kit drag without starting our own move.
    if (config.inventoryWidgetLocked === true) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    // Stop dnd-kit from starting a transform drag.
    event.preventDefault();
    event.stopPropagation();

    const liveRoot = findInventoryWidgetRoot() || root;
    const rect = liveRoot.getBoundingClientRect();
    const startLeft = Math.round(rect.left);
    const startTop = Math.round(rect.top);

    document.getElementById(PERSISTENT_INVENTORY_STYLE_ID)?.remove();
    persistentInventoryState.positionStyleCss = null;
    liveRoot.removeAttribute(PERSISTENT_INVENTORY_ATTR);
    liveRoot.style.left = `${startLeft}px`;
    liveRoot.style.top = `${startTop}px`;
    liveRoot.style.right = 'auto';
    liveRoot.style.bottom = 'auto';
    liveRoot.style.transform = 'none';

    persistentInventoryState.dragActive = true;
    persistentInventoryState.dragOrigin = {
      startClientX: event.clientX,
      startClientY: event.clientY,
      originLeft: startLeft,
      originTop: startTop
    };

    window.addEventListener('pointermove', persistentInventoryState.onPointerMove, true);
    logPersistentInventory('drag begin (mod-owned left/top)', {
      left: startLeft,
      top: startTop
    });
  };

  root.addEventListener('pointerdown', persistentInventoryState.onPointerDown, true);
  window.addEventListener('pointerup', persistentInventoryState.onPointerUp, true);
  window.addEventListener('pointercancel', persistentInventoryState.onPointerUp, true);
  persistentInventoryState.boundDragRoot = root;
}

function startPersistentInventoryObserver() {
  if (!config.persistentInventory) return null;
  if (isPausedForAnalysis || isAnalysisBlockingModActive()) return null;
  if (observers.persistentInventory) return observers.persistentInventory;

  let debounceTimeout = null;
  const observer = new MutationObserver(() => {
    if (isPausedForAnalysis) return;
    if (!config.persistentInventory || persistentInventoryState.dragActive) return;
    if (debounceTimeout) {
      clearTimeout(debounceTimeout);
      activeTimeouts.delete(debounceTimeout);
    }
    debounceTimeout = scheduleTimeout(() => {
      debounceTimeout = null;
      if (!config.persistentInventory || persistentInventoryState.dragActive) return;
      const root = findInventoryWidgetRoot();
      if (!root) return;
      // During restore: help drive open/pin/place attempts.
      if (persistentInventoryState.restoring) {
        runPersistentInventoryRestoreAttempt();
        return;
      }
      // After restore: rebind listeners. Re-place only if the widget remounted
      // (e.g. inventory refresh) — never fight a live drag or post-drop settle.
      const remounted =
        !persistentInventoryState.boundDragRoot ||
        persistentInventoryState.boundDragRoot !== root ||
        !document.contains(persistentInventoryState.boundDragRoot);
      if (
        remounted &&
        config.inventoryWidgetPinned === true
      ) {
        if (isInventoryWidgetPinned() === false) {
          const pinButton = getInventoryWidgetPinButton();
          if (pinButton) triggerWidgetPinButton(pinButton);
        }
        // Layout before position so clamp uses the final widget size.
        applyInventoryHorizontalLayout(root);
        void root.offsetHeight;
        if (getSavedInventoryWidgetPosition().left != null) {
          applyInventoryWidgetPosition(root);
        }
      }
      bindPersistentInventoryPinButtonListener(root);
      bindPersistentInventoryDragListeners();
      if (inventoryHorizontalLayoutNeedsSync(root)) {
        applyInventoryHorizontalLayout(root);
        void root.offsetHeight;
        if (
          config.inventoryWidgetPinned === true &&
          getSavedInventoryWidgetPosition().left != null &&
          !persistentInventoryState.dragActive
        ) {
          applyInventoryWidgetPosition(root);
        }
      } else if (!document.getElementById(INVENTORY_HORIZONTAL_STYLE_ID)) {
        ensureInventoryHorizontalLayoutStyle();
      }
    }, 120);
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true, ignoreBoardChurn: true
  });

  observers.persistentInventory = observer;
  return observer;
}

function stopPersistentInventoryObserver() {
  clearPersistentInventoryRestoreTimeouts();
  if (observers.persistentInventory) {
    observers.persistentInventory.disconnect();
    observers.persistentInventory = null;
  }
  unbindPersistentInventoryDragListeners();
  clearPersistentInventoryPositionStyle();
  clearInventoryHorizontalLayoutStyle();
  removeInventoryLayoutToggle();
  setPersistentInventoryRestoringVisual(false);
  persistentInventoryState.restoreStarted = false;
  persistentInventoryState.restoreComplete = false;
  persistentInventoryState.restoring = false;
  persistentInventoryState.positionApplied = false;
  persistentInventoryState.openedInventory = false;
  persistentInventoryState.clickedPin = false;
  persistentInventoryState.lastPinClickAt = 0;
  persistentInventoryState.lastOpenAttemptAt = 0;
  persistentInventoryState.pinClickAttempts = 0;
  persistentInventoryState.restoreStartedAt = 0;
  if (persistentInventoryState.savePositionTimeout) {
    clearTimeout(persistentInventoryState.savePositionTimeout);
    activeTimeouts.delete(persistentInventoryState.savePositionTimeout);
    persistentInventoryState.savePositionTimeout = null;
  }
}

function clearPersistentInventorySavedConfig() {
  config.persistentInventory = false;
  config.inventoryWidgetPinned = null;
  config.inventoryWidgetLeft = null;
  config.inventoryWidgetTop = null;
  config.inventoryHorizontalLayout = false;
  config.inventoryWidgetLocked = false;
  // Prevent sticky→pinned repair from reviving state on next load.
  if (config.defaultInventorySticky !== undefined) {
    config.defaultInventorySticky = false;
  }
  delete config.inventoryWidgetTranslateX;
  delete config.inventoryWidgetTranslateY;
  saveConfig();
  logPersistentInventory('cleared saved config (feature disabled)');
}

function initializePersistentInventoryConfigForEnable() {
  config.inventoryWidgetPinned = true;
  config.inventoryWidgetLeft = null;
  config.inventoryWidgetTop = null;
  config.inventoryHorizontalLayout = false;
  config.inventoryWidgetLocked = false;
  delete config.inventoryWidgetTranslateX;
  delete config.inventoryWidgetTranslateY;
  saveConfig();
}

function disablePersistentInventory() {
  stopPersistentInventoryObserver();
  clearAllInventoryFillerHidden();
  clearPersistentInventorySavedConfig();
}

const OLD_OUTFITS_STYLE_ID = 'mod-settings-old-outfits-style';
// Set on dialogs that keep the current art. Tagged from JS because `:has()` in a style sheet
// makes Firefox re-check it on every DOM change (~0.4s freeze at each battle start).
const OLD_OUTFITS_SKIP_ATTR = 'data-ba-current-art';
// Bestiary details layout (Better Bestiary off), Victory/reward "Creature drop" icon, Codex search.
const OLD_OUTFITS_SKIP_CONTENT = '[class*="246px_1fr"], img[alt="Creature"][src$="/icons/enemy.png"], #codex-search';
let oldOutfitsDialogObserver = null;

function tagCurrentArtDialogs() {
  document.querySelectorAll('[role="dialog"]').forEach((dialog) => {
    dialog.toggleAttribute(OLD_OUTFITS_SKIP_ATTR, !!dialog.querySelector(OLD_OUTFITS_SKIP_CONTENT));
  });
}

// Re-scope the game's old-outfits CSS to the whole page (shinies too: no old shiny sheets
// exist). `:root:root` outranks the game's `.spritesheet[data-shiny=true]` rules. The
// Cyclopedia modal is excluded: only its own Old button changes sprites there. The Quest Log
// list (its scroll viewport is tagged by Quests.js) and the Codex keep the current art too.
function applyOldOutfits(attempt = 0) {
  if (document.getElementById(OLD_OUTFITS_STYLE_ID)) return;
  const cssText = window.creatureDatabase?.buildOldOutfitsCss?.(
    ':root:root',
    // The Bestiary keeps the current art too: its details portrait is positioned for the current sprites (an inline `translate`), so old
    // sheets sit off-centre there. The dialog is recognised by its enhanced mark, or by its content (tagCurrentArtDialogs).
    `:is([data-cyclopedia-dialog="1"], [data-quests-scroll-bound], [data-better-bestiary-enhanced], [${OLD_OUTFITS_SKIP_ATTR}])`
  );
  if (!cssText) {
    // Database or game stylesheet may not be ready yet on a cold load: retry for ~5s.
    if (attempt < 10) {
      scheduleTimeout(() => { if (config.useOldOutfits) applyOldOutfits(attempt + 1); }, 500);
    } else {
      console.error('[Mod Settings] Old outfits: game stylesheet rule not found');
    }
    return;
  }
  const style = document.createElement('style');
  style.id = OLD_OUTFITS_STYLE_ID;
  style.textContent = cssText;
  document.head.appendChild(style);
  if (!oldOutfitsDialogObserver) {
    // Not throttled: the tag must be set before the dialog is first painted.
    oldOutfitsDialogObserver = new MutationObserver(tagCurrentArtDialogs);
    oldOutfitsDialogObserver.observe(document.body, { childList: true, subtree: true, ignoreBoardChurn: true });
    tagCurrentArtDialogs();
  }
}

function removeOldOutfits() {
  document.getElementById(OLD_OUTFITS_STYLE_ID)?.remove();
  oldOutfitsDialogObserver?.disconnect();
  oldOutfitsDialogObserver = null;
  document.querySelectorAll(`[${OLD_OUTFITS_SKIP_ATTR}]`).forEach((el) => el.removeAttribute(OLD_OUTFITS_SKIP_ATTR));
}

// Remove compact nav bar (show text again)
function removeCompactNavBar() {
  document.querySelectorAll('[data-compact-nav-hidden="true"]').forEach(span => {
    span.style.display = '';
    span.removeAttribute('data-compact-nav-hidden');
  });
  console.log('[Mod Settings] Compact nav bar removed - text shown');
}

// Start observer for compact nav bar
function startCompactNavBarObserver() {

  const observer = new MutationObserver(() => {
    if (!config.compactNavBar) return;

    let needsUpdate = false;
    outer: for (const nav of getNavElementsForCompactBar()) {
      for (const button of nav.querySelectorAll('button')) {
        for (const span of button.querySelectorAll('span')) {
          if (isNavBarLabelSpan(span) && span.style.display !== 'none') {
            needsUpdate = true;
            break outer;
          }
        }
      }
    }
    if (needsUpdate) {
      applyCompactNavBar();
    }
  });
  
  observer.observe(document.body, {
    childList: true,
    subtree: true, ignoreBoardChurn: true
  });
  
  return observer;
}

// =======================
// 12. Stamina Timer Functions
// =======================

// Update stamina timer display
function updateStaminaTimer() {
  const staminaDiv = document.querySelector(SELECTORS.STAMINA_DIV);
  if (!staminaDiv) {
    console.log('[Mod Settings] Stamina button not found');
    return;
  }
  
  try {
    // Find the parent span that contains the stamina values
    const parentSpan = staminaDiv.querySelector(SELECTORS.STAMINA_PARENT_SPAN);
    if (!parentSpan) {
      console.log('[Mod Settings] Parent stamina span not found');
      return;
    }
    
    // Parse stamina values
    const staminaValues = parseStaminaValues(parentSpan);
    if (!staminaValues) {
      console.log('[Mod Settings] Invalid stamina values');
      return;
    }
    
    const { current: currentStamina, max: maxStamina } = staminaValues;
    
    // Check if stamina value changed
    const staminaChanged = timerState.lastValue !== currentStamina;
    if (staminaChanged) {
      const oldValue = timerState.lastValue;
      timerState.lastValue = currentStamina;
      
      // Check throttle
      if (shouldThrottleUpdate()) {
        return;
      }
      
      // Calculate ready time
      const readyTime = calculateStaminaReadyTime(currentStamina, maxStamina);
      
      // Update timer only if stamina changed
      updateTimerDisplay(readyTime);
    }
  } catch (error) {
    console.error('[Mod Settings] Error updating stamina timer:', error);
  }
}

// Helper function to update timer display
function updateTimerDisplay(readyTime) {
  // Check if timer should be shown based on config
  if (!config.showStaminaTimer) {
    console.log('[Mod Settings] Timer display skipped (disabled in config)');
    return;
  }
  
  // Find or create timer element
  if (!timerState.element) {
    
    // Create timer element with styles
    timerState.element = document.createElement('span');
    timerState.element.className = 'better-ui-stamina-timer';
    Object.assign(timerState.element.style, TIMER_STYLES);
    
    // Insert within the parent span to keep it inline
    const staminaDiv = document.querySelector(SELECTORS.STAMINA_DIV);
    if (staminaDiv) {
      const parentSpan = staminaDiv.querySelector(SELECTORS.STAMINA_PARENT_SPAN);
      if (parentSpan) {
        // Fix Chrome wrapping: ensure parent span stays inline
        parentSpan.style.display = 'inline-flex';
        parentSpan.style.flexWrap = 'nowrap';
        parentSpan.style.whiteSpace = 'nowrap';
        parentSpan.style.alignItems = 'center';
        
        // Insert at the end of the parent span to keep it inline with stamina values
        parentSpan.appendChild(timerState.element);
      }
    }
  }
  
  // Update timer text
  const setStaminaTimerText = (el, text) => {
    const icon = document.createElement('span');
    icon.style.cssText = 'display:inline-flex;flex-shrink:0;';
    window.BAPanelStyle.setIcon(icon, 'clock', 12);
    el.replaceChildren(icon, document.createTextNode(text));
  };
  if (readyTime === t('mods.betterUI.staminaFullText')) {
    setStaminaTimerText(timerState.element, t('mods.betterUI.staminaFullText'));
  } else {
    setStaminaTimerText(timerState.element, readyTime);
  }
}

// Initialize stamina timer with retry logic
function initStaminaTimer() {
  
  const tryInit = () => {
    const staminaDiv = document.querySelector(SELECTORS.STAMINA_DIV);
    if (!staminaDiv) {
      console.log('[Mod Settings] Stamina button not found, retrying in 500ms');
      scheduleTimeout(tryInit, TIMEOUT_DELAYS.INIT_RETRY);
      return;
    }
    
    // Fix Chrome flexbox wrapping
    applyChromeFlex();
    
    
    // Initial update
    updateStaminaTimer();
    
    // Also update when stamina changes (observe only the stamina values span)
    const staminaSpan = staminaDiv.querySelector(SELECTORS.STAMINA_PARENT_SPAN);
    if (staminaSpan) {
      observers.stamina = new MutationObserver((mutations) => {
        // Throttle updates to prevent spam
        if (timerState.updateThrottle) return;
        timerState.updateThrottle = setTimeout(() => {
          activeTimeouts.delete(timerState.updateThrottle);
          timerState.updateThrottle = null;
          updateStaminaTimer();
        }, THROTTLE_SETTINGS.DOM_CHECK);
        activeTimeouts.add(timerState.updateThrottle);
      });
      
      observers.stamina.observe(staminaSpan, {
        childList: true,
        subtree: true,
        characterData: true
      });
    }
    
  };
  
  tryInit();
}

// Setup tab observer to reapply max creatures when switching tabs
function initTabObserver() {
  try {
    // Disconnect existing observer if any
    if (observers.tab) {
      observers.tab.disconnect();
    }
    
    // Find the tab list
    const tabList = document.querySelector('div[role="tablist"]');
    if (!tabList) {
      console.warn('[Mod Settings] Tab list not found, tab observer not initialized');
      return;
    }
    
    // Create observer to watch for tab changes
    observers.tab = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        // Check if a tab's state changed
        if (mutation.type === 'attributes' && mutation.attributeName === 'data-state') {
          const target = mutation.target;
          const newState = target.getAttribute('data-state');
          const tabId = target.getAttribute('id');
          
          // If Bestiary tab became active, check if we need to reapply
          if (newState === 'active' && tabId && tabId.includes('monster')) {
            console.log('[Mod Settings] Bestiary tab activated, checking if update needed...');
            
            // Check global debounce to prevent redundant updates
            if (shouldSkipGlobalUpdate('tab-change')) {
              return;
            }
            
            if (config.enableMaxCreatures) {
              console.log('[Mod Settings] Reapplying max creatures');
              scheduleTimeout(() => {
                applyMaxCreatures();
              }, TIMEOUT_DELAYS.TAB_REAPPLY);
            } else {
              console.log('[Mod Settings] Max creatures disabled, skipping');
            }
            if (config.enableSealed) {
              console.log('[Mod Settings] Reapplying sealed creatures');
              scheduleTimeout(() => {
                applySealedCreatures();
              }, TIMEOUT_DELAYS.TAB_REAPPLY);
            } else {
              console.log('[Mod Settings] Sealed creatures disabled, skipping');
            }
            if (config.enableMaxShinies) {
              console.log('[Mod Settings] Reapplying max shinies');
              scheduleTimeout(() => {
                applyMaxShinies();
              }, TIMEOUT_DELAYS.TAB_REAPPLY);
            } else {
              console.log('[Mod Settings] Max shinies disabled, skipping');
            }
            if (config.enableShinyEnemies) {
              console.log('[Mod Settings] Reapplying shiny enemies');
              scheduleTimeout(() => {
                applyShinyEnemies();
              }, TIMEOUT_DELAYS.TAB_REAPPLY);
            }
            window.depotManager?.notifyFavoriteGridRefresh?.('tab');
          }
        }
      });
    });
    
    // Observe all tab buttons for attribute changes
    const tabButtons = tabList.querySelectorAll('button[role="tab"]');
    tabButtons.forEach((button) => {
      observers.tab.observe(button, {
        attributes: true,
        attributeFilter: ['data-state']
      });
    });
    
  } catch (error) {
    console.error('[Mod Settings] Error initializing tab observer:', error);
  }
}

// Start observer for creature container changes (search filtering)
function startCreatureContainerObserver(options = {}) {
  const quiet = options.quiet === true;
  if (isPausedForAnalysis) return;

  // Find the creature container
  const creatureContainer = document.querySelector('[data-testid="monster-grid"]') || 
                           document.querySelector('.grid') ||
                           document.querySelector('[class*="grid"]');
  
  if (!creatureContainer) {
    if (!quiet) {
      console.log('[Mod Settings] Creature container not found, retrying in 1 second...');
    }
    scheduleTimeout(() => startCreatureContainerObserver(options), TIMEOUT_DELAYS.OBSERVER_RETRY);
    return;
  }
  
  // Disconnect existing observer if any
  if (observers.creature) {
    observers.creature.disconnect();
  }
  
  observers.creature = new MutationObserver((mutations) => {
    if (isPausedForAnalysis) return;
    let shouldUpdate = false;
    
    mutations.forEach(mutation => {
      // Check for child list changes (creatures being added/removed/filtered)
      if (mutation.type === 'childList') {
        shouldUpdate = true;
      }
    });
    
    if (shouldUpdate) {
      
      // Debounce the updates to avoid excessive calls
      if (observers.creature.updateTimeout) {
        clearTimeout(observers.creature.updateTimeout);
        activeTimeouts.delete(observers.creature.updateTimeout);
      }
      observers.creature.updateTimeout = setTimeout(() => {
        // Check global debounce to prevent redundant updates from other observers
        if (shouldSkipGlobalUpdate('creature-observer')) {
          // Reconnect observer even if skipping
          if (observers.creature && creatureContainer) {
            observers.creature.observe(creatureContainer, {
              childList: true,
              subtree: true
            });
          }
          activeTimeouts.delete(observers.creature.updateTimeout);
          observers.creature.updateTimeout = null;
          return;
        }
        
        // Temporarily disconnect observer to prevent infinite loop
        if (observers.creature) {
          observers.creature.disconnect();
        }
        
        // Use requestIdleCallback for non-critical cosmetic updates (with fallback)
        const scheduleUpdate = window.requestIdleCallback || requestAnimationFrame;
        
        // Store the callback ID for cleanup
        pendingAsyncCallbacks.creatureObserver = scheduleUpdate(() => {
          // Clear the reference when it runs
          pendingAsyncCallbacks.creatureObserver = null;
          
          // Re-apply max creatures styling if enabled
          if (config.enableMaxCreatures) {
            applyMaxCreatures();
          }

          if (config.enableSealed) {
            applySealedCreatures();
          }
          
          // Re-apply max shinies styling if enabled
          if (config.enableMaxShinies) {
            applyMaxShinies();
          }
          
          // Re-apply shiny enemies if enabled
          if (config.enableShinyEnemies) {
            applyShinyEnemies();
          }

          if (isCreatureHoverTooltipEnabled()) {
            applyAdvancedStatsOnHover();
          }
          
          window.depotManager?.notifyFavoriteGridRefresh?.('creature');
          
          // Reconnect observer
          if (observers.creature && creatureContainer) {
            observers.creature.observe(creatureContainer, {
              childList: true,
              subtree: true
            });
          }
        }, { timeout: 1000 }); // Fallback timeout for requestIdleCallback
        
        // Clean up the timeout reference
        activeTimeouts.delete(observers.creature.updateTimeout);
        observers.creature.updateTimeout = null;
      }, TIMEOUT_DELAYS.CONTAINER_DEBOUNCE);
      activeTimeouts.add(observers.creature.updateTimeout);
    }
  });
  
  // Start observing (only childList changes, no attributes)
  observers.creature.observe(creatureContainer, {
    childList: true,
    subtree: true
  });
  
  if (!quiet) {
  }
}

/**
 * Bestiary search often toggles visibility without childList mutations, so max creatures / shinies /
 * hover never refresh. Mirror Depot Manager: debounce reapply on search input + focusout.
 */
function scheduleInventoryCosmeticsAfterBestiarySearch() {
  if (bestiarySearchStylePendingTimeout !== null) {
    clearTimeout(bestiarySearchStylePendingTimeout);
    activeTimeouts.delete(bestiarySearchStylePendingTimeout);
  }
  bestiarySearchStylePendingTimeout = setTimeout(() => {
    bestiarySearchStylePendingTimeout = null;
    if (isBlockedByAnalysisMods()) return;
    if (config.enableMaxCreatures) applyMaxCreatures();
    if (config.enableSealed) applySealedCreatures();
    if (config.enableMaxShinies) applyMaxShinies();
    if (isCreatureHoverTooltipEnabled()) applyAdvancedStatsOnHover();
  }, TIMEOUT_DELAYS.CONTAINER_DEBOUNCE);
  activeTimeouts.add(bestiarySearchStylePendingTimeout);
}

function onBestiarySearchInputForCosmetics(event) {
  if (event.target?.id !== BESTIARY_SEARCH_INPUT_ID) return;
  scheduleInventoryCosmeticsAfterBestiarySearch();
}

function startMonsterBestiarySearchCosmeticsListener() {
  if (bestiarySearchStyleListeners) return;
  bestiarySearchStyleListeners = {
    input: onBestiarySearchInputForCosmetics,
    focusout: onBestiarySearchInputForCosmetics
  };
  document.addEventListener('input', bestiarySearchStyleListeners.input, true);
  document.addEventListener('focusout', bestiarySearchStyleListeners.focusout, true);
}

function stopMonsterBestiarySearchCosmeticsListener() {
  if (!bestiarySearchStyleListeners) return;
  document.removeEventListener('input', bestiarySearchStyleListeners.input, true);
  document.removeEventListener('focusout', bestiarySearchStyleListeners.focusout, true);
  bestiarySearchStyleListeners = null;
  if (bestiarySearchStylePendingTimeout !== null) {
    clearTimeout(bestiarySearchStylePendingTimeout);
    activeTimeouts.delete(bestiarySearchStylePendingTimeout);
    bestiarySearchStylePendingTimeout = null;
  }
}

// Start observer for scroll lock state changes
function initScrollLockObserver(options = {}) {
  const quiet = options.quiet === true;
  // Track previous scroll lock state
  let previouslyLocked = isScrollLocked();
  let scrollUnlockDebounce = null;
  
  observers.scrollLock = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      if (mutation.type === 'attributes' && mutation.attributeName === 'data-scroll-locked') {
        const currentlyLocked = isScrollLocked();
        
        // Detect transition from locked to unlocked (attribute is removed when unlocked)
        if (previouslyLocked && !currentlyLocked) {
          // Clear any pending update
          if (scrollUnlockDebounce) {
            clearTimeout(scrollUnlockDebounce);
            activeTimeouts.delete(scrollUnlockDebounce);
          }
          
          // Debounce the update to handle multiple rapid unlock events
          scrollUnlockDebounce = scheduleTimeout(() => {
            // Re-apply all enabled features
            if (config.enableMaxCreatures) {
              applyMaxCreatures();
            }

            if (config.enableSealed) {
              applySealedCreatures();
            }
            
            if (config.enableMaxShinies) {
              applyMaxShinies();
            }
            
            if (config.enableShinyEnemies) {
              applyShinyEnemies();
            }

            if (isCreatureHoverTooltipEnabled()) {
              applyAdvancedStatsOnHover();
            }
            
            window.depotManager?.notifyFavoriteGridRefresh?.('scroll');
            
            scrollUnlockDebounce = null;
          }, GLOBAL_UPDATE_DEBOUNCE);
        }
        
        previouslyLocked = currentlyLocked;
      }
    });
  });
  
  // Observe document.body for data-scroll-locked attribute changes
  observers.scrollLock.observe(document.body, {
    attributes: true,
    attributeFilter: ['data-scroll-locked']
  });
  
  if (!quiet) {
  }
}

// Start observer for battle board changes (for shiny enemies)
let battleBoardObserver = null;
let boardStateUnsubscribe = null;

function startBattleBoardObserver(options = {}) {
  const quiet = options.quiet === true;
  if (!config.enableShinyEnemies) return;
  if (isPausedForAnalysis) return;
  
  if (!quiet) {
  }
  
  // Disconnect existing observer if any
  if (battleBoardObserver) {
    battleBoardObserver.disconnect();
  }
  
  // Unsubscribe from existing board state listeners to prevent duplicates
  if (boardStateUnsubscribe) {
    try {
      boardStateUnsubscribe();
      boardStateUnsubscribe = null;
    } catch (error) {
      console.warn('[Mod Settings] Error unsubscribing previous board state listeners:', error);
    }
  }
  
  let shinyUpdateDebounce = null;
  let attributeChangeDebounce = null;
  
  const processBattleMutations = (mutations) => {
    // Skip if Board Analyzer / Manual Runner / Autoscroller is running
    if (isBlockedByAnalysisMods() || isPausedForAnalysis) {
      return;
    }
    
    let spritesChanged = false;
    let attributesChanged = false;
    
    for (const mutation of mutations) {
      if (mutation.type === 'childList') {
        // Track removed nodes for sprite change detection
        mutation.removedNodes.forEach(node => {
          if (node.nodeType === 1) {
            const spriteImg = node.querySelector?.('img.spritesheet[data-shiny="true"]');
            if (spriteImg) {
              spritesChanged = true;
            }
          }
        });
        
        // Check if any added nodes contain actor sprites
        mutation.addedNodes.forEach(node => {
          if (node.nodeType === 1) { // Element node
            // Check if node has data-name attribute (battle creature container)
            const isCreatureContainer = node.getAttribute && node.getAttribute('data-name');
            
            // Also check if node contains a container with data-name (nested)
            const nestedContainer = node.querySelector ? node.querySelector('[data-name]') : null;
            
            if (isCreatureContainer || nestedContainer) {
              const containerNode = isCreatureContainer ? node : nestedContainer;
              const creatureName = containerNode.getAttribute('data-name');
              
              // Wait for sprite to be added (they're added asynchronously)
              const checkForSprite = (attempts = 0) => {
                const spriteImg = containerNode.querySelector('img.spritesheet[data-shiny]');
                
                if (spriteImg) {
                  // Skip sprites inside modals/dialogs (e.g., Bestiary)
                  if (spriteImg.closest('[role="dialog"]')) {
                    return;
                  }
                  
                  const dataShiny = spriteImg.getAttribute('data-shiny');
                  const spriteContainer = spriteImg.closest('.sprite');
                  const spriteId = spriteContainer ? parseInt(extractSpriteIdFromClasses(spriteContainer), 10) : null;
                  
                  if (shouldSkipShinyEnemy(creatureName)) {
                    return;
                  }
                  
                  // Check if this sprite belongs to an enemy by checking boardConfig
                  const boardConfig = globalThis.state?.board?.getSnapshot()?.context?.boardConfig;
                  let isEnemy = false;
                  
                  if (boardConfig && spriteId) {
                    isEnemy = boardConfig.some(entity => {
                      if (!isBoardVillainEntity(entity)) return false;
                      const entitySpriteId = getSpriteIdForEnemy(entity);
                      return entitySpriteId != null && entitySpriteId === spriteId;
                    });
                  }
                  
                  if (isEnemy && dataShiny === 'false' && !shouldSkipShinyEnemy(creatureName)) {
                    spriteImg.setAttribute('data-shiny', 'true');
                  } else if (!isEnemy) {
                    // NOT in boardConfig as enemy - check if it's a visual summon by health bar
                    const isVisualEnemy = isEnemyByHealthBar(containerNode);
                    
                    if (isVisualEnemy && dataShiny === 'false' && !shouldSkipShinyEnemy(creatureName)) {
                      spriteImg.setAttribute('data-shiny', 'true');
                    }
                  }
                  
                  spritesChanged = true;
                } else if (attempts < 3) {
                  // Sprite not found yet - retry after delay
                  setTimeout(() => checkForSprite(attempts + 1), 50);
                }
              };
              
              // Start checking for sprite
              checkForSprite();
            }
            // Also check if it's a sprite or contains sprites (for other battle updates)
            else if (node.matches && (node.matches('.sprite.outfit') || node.matches('.sprite.item') || node.matches('img.spritesheet'))) {
              spritesChanged = true;
            } else if (node.querySelectorAll) {
              const sprites = node.querySelectorAll('.sprite.outfit, .sprite.item, img.spritesheet');
              if (sprites.length > 0) {
                spritesChanged = true;
              }
            }
          }
        });
      } else if (mutation.type === 'attributes' && mutation.attributeName === 'data-shiny') {
        // Detect when data-shiny attribute changes from true to false
        const target = mutation.target;
        const oldValue = mutation.oldAttributeValue;
        const newValue = target.getAttribute('data-shiny');
        
        if (oldValue === 'true' && newValue === 'false') {
          // Skip sprites inside modals/dialogs (e.g., Bestiary) - even during transformations
          if (target.closest('[role="dialog"]')) {
            return;
          }
          
          // Find the sprite outfit to get creature info
          const spriteOutfit = target.closest('.sprite.outfit');
          const classList = spriteOutfit ? Array.from(spriteOutfit.classList) : [];
          const idClass = classList.find(cls => cls.startsWith('id-'));
          const spriteId = idClass ? parseInt(idClass.replace('id-', ''), 10) : null;
          
          if (!spriteId) return;
          
          // Check if this sprite belongs to an enemy (villain)
          const boardConfig = globalThis.state?.board?.getSnapshot()?.context?.boardConfig;
          if (boardConfig) {
            // Find the enemy entity that matches this spriteId
            let matchedEnemy = null;
            for (const entity of boardConfig) {
              if (!isBoardVillainEntity(entity)) continue;

              const entitySpriteId = getSpriteIdForEnemy(entity);
              if (entitySpriteId == null) continue;

              if (entitySpriteId === spriteId) {
                matchedEnemy = entity;
                break;
              }
            }
            
            if (matchedEnemy) {
              const creatureName = getEnemyCreatureName(matchedEnemy);
              
              if (!shouldSkipShinyEnemy(creatureName)) {
                // Re-apply shiny immediately to enemy
                target.setAttribute('data-shiny', 'true');
                attributesChanged = true;
              }
            }
          }
        }
      }
    }
    
    // Handle attribute changes with minimal delay (fast re-injection)
    if (attributesChanged) {
      if (attributeChangeDebounce) {
        clearTimeout(attributeChangeDebounce);
        activeTimeouts.delete(attributeChangeDebounce);
      }
      
      attributeChangeDebounce = scheduleTimeout(() => {
        applyShinyEnemies();
        attributeChangeDebounce = null;
      }, 20); // Fast 20ms for attribute changes
    }
    
    // Handle sprite/DOM changes with longer delay (batch new summons)
    if (spritesChanged && !attributesChanged) {
      if (shinyUpdateDebounce) {
        clearTimeout(shinyUpdateDebounce);
        activeTimeouts.delete(shinyUpdateDebounce);
      }
      
      shinyUpdateDebounce = scheduleTimeout(() => {
        const scheduleUpdate = window.requestIdleCallback || requestAnimationFrame;
        
        // Store the callback ID for cleanup
        pendingAsyncCallbacks.battleBoardObserver = scheduleUpdate(() => {
          // Clear the reference when it runs
          pendingAsyncCallbacks.battleBoardObserver = null;
          
          applyShinyEnemies();
        }, { timeout: 500 });
        shinyUpdateDebounce = null;
      }, 100); // Reduced from 200ms to 100ms
    }
  };
  
  battleBoardObserver = createThrottledObserver(processBattleMutations, 100);
  
  // Observe the entire document body for changes
  battleBoardObserver.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['data-shiny'],
    attributeOldValue: true
  });
  
  if (!quiet) {
  }
  
  // Variables to store unsubscribe functions
  let newGameUnsubscribe, endGameUnsubscribe, boardConfigUnsubscribe;
  
  // Listen for board state changes (new games and game end)
  if (globalThis.state?.board?.on) {
    try {
      newGameUnsubscribe = globalThis.state.board.on('newGame', (event) => {
        if (isBlockedByAnalysisMods() || isPausedForAnalysis) return;
        console.log('[Mod Settings] New game started, re-applying shiny enemies...');
        scheduleTimeout(() => {
          applyShinyEnemies();
        }, 100);
      });
      
      // Listen for game end event
      endGameUnsubscribe = globalThis.state.board.on('endGame', (event) => {
        if (isBlockedByAnalysisMods() || isPausedForAnalysis) return;
        console.log('[Mod Settings] Game ended, re-applying shiny enemies...');
        scheduleTimeout(() => {
          applyShinyEnemies();
        }, 100);
      });
      
      if (!quiet) {
      }
    } catch (error) {
      console.error('[Mod Settings] Error setting up board state listeners:', error);
    }
  }
  
  // Subscribe to boardConfig changes to catch dynamically summoned enemies
  if (globalThis.state?.board?.subscribe) {
    try {
      let lastEnemyCount = 0;
      
      boardConfigUnsubscribe = globalThis.state.board.subscribe((state) => {
        if (isBlockedByAnalysisMods() || isPausedForAnalysis) return;
        
        const boardConfig = state.context?.boardConfig;
        if (!boardConfig || !Array.isArray(boardConfig)) return;
        
        const enemies = boardConfig.filter(isBoardVillainEntity);
        const currentEnemyCount = enemies.length;
        
        // Detect when new enemies are added (e.g., summoned by Trolls or Orc Riders)
        if (currentEnemyCount > lastEnemyCount && lastEnemyCount > 0) {
          scheduleTimeout(() => {
            applyShinyEnemies();
          }, 20);
        }
        
        lastEnemyCount = currentEnemyCount;
      });
      
      if (!quiet) {
      }
    } catch (error) {
      console.error('[Mod Settings] Error setting up board config subscription:', error);
    }
  }
  
  // Store all unsubscribe functions
  boardStateUnsubscribe = () => {
    unsubscribePowerSavingHandle(newGameUnsubscribe);
    unsubscribePowerSavingHandle(endGameUnsubscribe);
    unsubscribePowerSavingHandle(boardConfigUnsubscribe);
  };
}

function stopBattleBoardObserver() {
  try {
    if (battleBoardObserver) {
      battleBoardObserver.disconnect();
      battleBoardObserver = null;
      console.log('[Mod Settings] Battle board observer stopped');
    }
    
    if (boardStateUnsubscribe) {
      boardStateUnsubscribe();
      boardStateUnsubscribe = null;
      console.log('[Mod Settings] Board state listener removed');
    }
  } catch (error) {
    console.error('[Mod Settings] Error stopping battle board observer:', error);
  }
}

// =======================
// 13. Autoplay Refresh Monitor
// =======================

// Parse autoplay time from text content (supports English and Portuguese)
function parseAutoplayTime(textContent) {
  // The autoplay session widget has changed label formats over time
  // ("Autoplay session (mm:ss)", "Sessão autoplay (…)", and now
  // "Session (1 run) (1:08)"), so instead of matching a fixed label we scan
  // for the last parenthesised time token of the form (mm:ss) or (h:mm:ss).
  // "(1 run)" has no colon and is ignored.
  if (typeof textContent !== 'string') return null;
  const timePattern = /\((\d+):(\d{1,2})(?::(\d{1,2}))?\)/g;
  let match, last = null;
  while ((match = timePattern.exec(textContent)) !== null) {
    last = match;
  }
  if (last) {
    if (last[3] !== undefined) {
      const hours = parseInt(last[1]);
      const minutes = parseInt(last[2]);
      const seconds = parseInt(last[3]);
      return (hours * 60) + minutes + (seconds / 60);
    }
    const minutes = parseInt(last[1]);
    const seconds = parseInt(last[2]);
    return minutes + (seconds / 60);
  }
  return null;
}

// Board inactivity tracking variables
let lastBoardActivityTime = Date.now();
let boardInactivityTimer = null;

// Internal timer tracking for refresh monitor (independent of autoplay session time)
let internalTimerStartTime = null;

// Periodic check interval for refresh monitor
let autoplayRefreshCheckInterval = null;

// Track last logged shiny enemies result to prevent duplicate logs
let lastShinyEnemiesLogResult = null;

// Reset board activity timer when board state changes
function resetBoardActivityTimer() {
  lastBoardActivityTime = Date.now();
}

// Reset internal timer when a new game starts
function resetInternalTimer() {
  internalTimerStartTime = Date.now();
}

// Get the autoplay session timer from the DOM
function getAutoplaySessionTime() {
  try {
    // Look for the autoplay session button directly
    const autoplayButton = document.querySelector('button.widget-top-text img[alt="Autoplay"]');
    if (autoplayButton) {
      const button = autoplayButton.closest('button');
      if (button) {
        const time = parseAutoplayTime(button.textContent);
        if (time !== null) return time;
      }
    }
    
    // Fallback: Look for the autoplay session button in the widget-top area
    const autoplaySessions = document.querySelectorAll('div[data-autosetup]');
    for (const session of autoplaySessions) {
      const widgetTop = session.querySelector('.widget-top');
      if (widgetTop) {
        const time = parseAutoplayTime(widgetTop.textContent);
        if (time !== null) return time;
      }
    }
    return 0;
  } catch (error) {
    console.error('[Mod Settings] Error getting autoplay session time:', error);
    return 0;
  }
}

// Start monitoring the autoplay session timer
function startAutoplayRefreshMonitor(options = {}) {
  const quiet = options.quiet === true;
  try {
    if (!quiet) {
    }
    
    // Clear any existing monitoring
    stopAutoplayRefreshMonitor({ quiet: true });
    
    // Check if game state is available
    if (!globalThis.state) {
      if (!quiet) {
        console.log('[Mod Settings] Game state not available, cannot start autoplay refresh monitor');
      }
      return;
    }
    
    if (!quiet) {
    }
    
    // Listen for new game events to start monitoring autoplay session
    if (globalThis.state.board) {
      // Listen for newGame event as documented in game_state.md
      subscriptions.autoplayRefreshGame = globalThis.state.board.on('newGame', (event) => {
        if (isBlockedByAnalysisMods()) return;

        
        // Reset board activity timer on new game
        resetBoardActivityTimer();

        // NOTE: do NOT reset the internal timer here. It is an independent
        // stopwatch that starts when the monitor starts / autoplay begins
        // (see startAutoplayRefreshMonitor and the board subscription below). During
        // autoplay a newGame event fires every ~20-40s, so resetting it here
        // meant it could never accumulate to autoplayRefreshMinutes and the
        // timed refresh never triggered in 'internal'/'both' mode.

        // Check autoplay session timer and refresh if needed on each new game
        checkAutoplayRefreshThreshold();
        
        // Check if Hunt Analyzer should be opened (with a small delay to ensure button is created)
        scheduleTimeout(() => {
          checkAndOpenHuntAnalyzer();
        }, 100);
      });
      
      // Track board activity, and restart the stopwatch when the play mode switches to autoplay (no event for that).
      // Not updated during analysis, so a Board Analyzer run in sandbox does not count as a new autoplay session.
      let lastPlayMode = globalThis.state.board.getSnapshot()?.context?.mode;
      subscriptions.autoplayRefreshBoardState = globalThis.state.board.subscribe((state) => {
        if (isBlockedByAnalysisMods()) return;
        resetBoardActivityTimer();
        const mode = state?.context?.mode;
        if (mode === 'autoplay' && lastPlayMode !== 'autoplay') resetInternalTimer();
        lastPlayMode = mode;
      });
      
      if (!quiet) {
      }
    }
    
    // Also check immediately if a game is already running
    if (globalThis.state.gameTimer) {
      const gameTimerState = globalThis.state.gameTimer.getSnapshot();
      if (!quiet) {
      }
      if (gameTimerState.context.state === 'playing') {
        if (!quiet) {
          console.log('[Mod Settings] Game already running, checking autoplay refresh threshold');
        }
        checkAutoplayRefreshThreshold();
      }
    }
    
    // Initialize board activity timer
    resetBoardActivityTimer();
    
    if (quiet) {
      internalTimerStartTime = Date.now();
    } else {
      resetInternalTimer();
    }
    
    // Set up periodic check interval (check every 10 seconds)
    autoplayRefreshCheckInterval = setInterval(() => {
      checkAutoplayRefreshThreshold();
    }, 10000); // Check every 10 seconds
    
    if (!quiet) {
      const testTime = getAutoplaySessionTime();
    }
  } catch (error) {
    console.error('[Mod Settings] Error starting autoplay refresh monitor:', error);
  }
}

// Check if Hunt Analyzer should be opened and open it if needed
function checkAndOpenHuntAnalyzer() {
  try {
    if (!config.alwaysOpenHuntAnalyzer) {
      return;
    }
    
    // Check if Hunt Analyzer panel is already open
    const huntAnalyzerPanel = document.getElementById('mod-autoplay-analyzer-panel');
    if (huntAnalyzerPanel) {
      console.log('[Mod Settings] Hunt Analyzer is already open, skipping auto-open');
      return;
    }
    
    // Check if Hunt Analyzer button exists - try multiple selectors
    let huntAnalyzerButton = document.querySelector('[data-mod-id="mod-autoplay-button"]');
    if (!huntAnalyzerButton) {
      // Try alternative selector for the button
      huntAnalyzerButton = document.querySelector('button[title*="Hunt Analyzer"]');
    }
    if (!huntAnalyzerButton) {
      // Try finding by text content
      const buttons = document.querySelectorAll('button');
      huntAnalyzerButton = Array.from(buttons).find(btn => 
        btn.textContent.includes('Hunt Analyzer') || 
        btn.textContent.includes('Analyzer')
      );
    }
    if (!huntAnalyzerButton) {
      console.log('[Mod Settings] Hunt Analyzer button not found, cannot auto-open');
      // Debug: Log available buttons for troubleshooting
      const allButtons = document.querySelectorAll('button');
      console.log('[Mod Settings] Available buttons:', Array.from(allButtons).map(btn => ({
        text: btn.textContent,
        title: btn.title,
        id: btn.id,
        className: btn.className
      })));
      return;
    }
    
    // Open Hunt Analyzer by clicking the button
    console.log('[Mod Settings] Auto-opening Hunt Analyzer on new game');
    huntAnalyzerButton.click();
  } catch (error) {
    console.error('[Mod Settings] Error checking/opening Hunt Analyzer:', error);
  }
}

// Check autoplay session timer and refresh if needed
function checkAutoplayRefreshThreshold() {
  try {
    if (isBlockedByAnalysisMods()) return;

    // Whichever comes first: an independent stopwatch, the session widget, or a board that stopped changing.
    if (internalTimerStartTime === null) resetInternalTimer();
    const limit = config.autoplayRefreshMinutes;
    const internalMinutes = (Date.now() - internalTimerStartTime) / 60000;
    const sessionMinutes = getAutoplaySessionTime();
    const inactivityMinutes = (Date.now() - lastBoardActivityTime) / 60000;
    let reason = '';
    if (internalMinutes >= limit) reason = 'internal timer';
    else if (sessionMinutes > 0 && sessionMinutes >= limit) reason = 'session time';
    else if (inactivityMinutes >= limit) reason = 'board inactivity';
    const thresholdReached = reason !== '';

    if (thresholdReached) {
      console.log(`[Mod Settings] Autoplay refresh threshold reached (${reason}).`);
      reloadWhenSafe(`autoplay ${reason}`);
    }
  } catch (error) {
    console.error('[Mod Settings] Error checking autoplay refresh threshold:', error);
  }
}

// Reloads once a battle has ended and no window is open, so a refresh never cuts a run in half.
// A window left open (or a battle that never ends) only delays it by SAFE_RELOAD_MAX_WAIT_MS.
const SAFE_RELOAD_MAX_WAIT_MS = 2 * 60 * 1000;
let safeReloadTimer = null;

function isSafeToReload() {
  const battleRunning = globalThis.state?.board?.getSnapshot?.()?.context?.gameStarted === true;
  return !battleRunning && !document.querySelector('div[role="dialog"]');
}

function cancelSafeReload() {
  if (safeReloadTimer) {
    clearInterval(safeReloadTimer);
    safeReloadTimer = null;
  }
}

function reloadWhenSafe(reason) {
  if (safeReloadTimer) return;
  const since = Date.now();
  const attempt = () => {
    if (!isSafeToReload() && Date.now() - since < SAFE_RELOAD_MAX_WAIT_MS) return;
    cancelSafeReload();
    reloadBrowser(reason);
  };
  safeReloadTimer = setInterval(attempt, 250);
  attempt();
}

// Reloads the page when the frame rate during battles stays well under what it was shortly after page load,
// for config.lagRefreshMinutes. Compares like with like (battle seconds only), so a fast menu or a 165Hz screen
// does not matter. A reload only clears lag that builds up over time; the cooldown stops a loop when it does not.
const LAG_REFRESH_COOLDOWN_MS = 10 * 60 * 1000;
const LAG_REFRESH_STORAGE_KEY = 'ba-lag-refresh-at';
const LAG_BASELINE_SAMPLES = 90; // battle seconds measured after load
const LAG_WINDOW_SAMPLES = 30; // battle seconds averaged against the baseline
const LAG_DROP_RATIO = 0.5; // lagging = average under this share of the baseline
const LAG_MIN_BASELINE_FPS = 30; // a slower baseline means the page started laggy: use LAG_FLOOR_FPS instead
const LAG_FLOOR_FPS = 20;
let lagRefreshSampler = null;

function lagRefreshInCooldown() {
  try {
    const last = Number(sessionStorage.getItem(LAG_REFRESH_STORAGE_KEY));
    return last > 0 && Date.now() - last < LAG_REFRESH_COOLDOWN_MS;
  } catch (_) {
    return false;
  }
}

function startLagRefreshMonitor() {
  stopLagRefreshMonitor();
  const baselineSamples = [];
  const recent = [];
  let baseline = 0;
  let lowSince = 0;
  lagRefreshSampler = createFrameSampler({
    sampleMs: 1000,
    onGap: () => {
      lowSince = 0;
      recent.length = 0;
    },
    onSample: (fps, ts) => {
      // Analysis mods run the game flat out on purpose; outside a battle the frame rate says nothing about the game.
      if (isBlockedByAnalysisMods() || globalThis.state?.board?.getSnapshot?.()?.context?.gameStarted !== true) return;
      if (!baseline) {
        baselineSamples.push(fps);
        if (baselineSamples.length >= LAG_BASELINE_SAMPLES) {
          // 25th percentile: a few fast seconds must not set a bar the game can rarely reach again.
          baseline = baselineSamples.sort((a, b) => a - b)[Math.floor(baselineSamples.length / 4)];
        }
        return;
      }
      recent.push(fps);
      if (recent.length > LAG_WINDOW_SAMPLES) recent.shift();
      if (recent.length < LAG_WINDOW_SAMPLES) return;
      const avg = recent.reduce((sum, v) => sum + v, 0) / recent.length;
      const limit = baseline >= LAG_MIN_BASELINE_FPS ? baseline * LAG_DROP_RATIO : LAG_FLOOR_FPS;
      if (avg >= limit) {
        lowSince = 0;
        return;
      }
      if (!lowSince) lowSince = ts;
      if (ts - lowSince < config.lagRefreshMinutes * 60000) return;
      lowSince = 0;
      if (lagRefreshInCooldown()) return;
      try {
        sessionStorage.setItem(LAG_REFRESH_STORAGE_KEY, String(Date.now()));
      } catch (_) { /* cooldown unavailable; the minutes window still spaces reloads */ }
      reloadWhenSafe(`FPS ${avg.toFixed(0)} vs ${baseline.toFixed(0)} at load for ${config.lagRefreshMinutes} min`);
    }
  });
  lagRefreshSampler.start();
}

function stopLagRefreshMonitor() {
  if (lagRefreshSampler) {
    lagRefreshSampler.stop();
    lagRefreshSampler = null;
  }
}

// Native title="" tooltips cannot be sized by page code, so long ones (the warning texts) stretch across the screen.
// While the pointer rests on an element with a title, the title is moved to data-ba-title (silencing the native
// tooltip) and shown in our own box with a max width, then put back when the pointer leaves.
// A tap also sends a mouseover, with no mouseout after it: the box would open on every button press and stay. After a
// touch only elements that are not controls show it, so info and warning icons can still be tapped to read.
// Panels that draw their own tooltips from titles opt out with data-ba-own-tooltips.
const TITLE_TOOLTIP_DELAY_MS = 400;
const TITLE_TOOLTIP_CONTROLS = 'button, a[href], input, select, textarea, summary, [role="button"], [role="tab"], [role="menuitem"], [role="option"]';
const TITLE_TOOLTIP_ID = 'ba-title-tooltip';
const titleTooltip = { active: false, touch: false, target: null, box: null, showTimer: null, watchTimer: null };

function hideTitleTooltip() {
  clearTimeout(titleTooltip.showTimer);
  clearInterval(titleTooltip.watchTimer);
  titleTooltip.showTimer = null;
  titleTooltip.watchTimer = null;
  const el = titleTooltip.target;
  if (el) {
    const text = el.getAttribute('data-ba-title');
    // A re-render may have set a fresh title meanwhile; keep that one.
    if (text !== null && !el.hasAttribute('title')) el.setAttribute('title', text);
    el.removeAttribute('data-ba-title');
    titleTooltip.target = null;
  }
  if (titleTooltip.box) {
    titleTooltip.box.remove();
    titleTooltip.box = null;
  }
}

function showTitleTooltip(el, x, y) {
  const text = el.getAttribute('data-ba-title');
  if (!text) return;
  const box = document.createElement('div');
  box.id = TITLE_TOOLTIP_ID;
  box.textContent = text;
  box.style.cssText =
    'position:fixed;z-index:2147483000;pointer-events:none;left:0;top:0;box-sizing:border-box;' +
    'max-width:min(320px,calc(100vw - 16px));padding:6px 8px;white-space:pre-wrap;overflow-wrap:anywhere;' +
    'background:#1f1f1f;color:#e6e6e6;border:1px solid #666;box-shadow:0 2px 8px rgba(0,0,0,.6);font-size:13px;line-height:1.3;';
  document.body.appendChild(box);
  const w = box.offsetWidth;
  const h = box.offsetHeight;
  let left = x + 12;
  let top = y + 18;
  if (left + w > window.innerWidth - 8) left = window.innerWidth - 8 - w;
  if (top + h > window.innerHeight - 8) top = y - h - 8;
  box.style.left = `${Math.max(8, left)}px`;
  box.style.top = `${Math.max(8, top)}px`;
  titleTooltip.box = box;
  // No mouseout arrives when React removes the hovered element, so check it is still there.
  titleTooltip.watchTimer = setInterval(() => {
    if (!titleTooltip.target || !document.contains(titleTooltip.target)) hideTitleTooltip();
  }, 500);
}

// Runs before the mouseover of the same pointer, so a mouse on a touch laptop gets its tooltips back at once.
function onTitleTooltipPointerOver(e) {
  titleTooltip.touch = e.pointerType === 'touch';
}

function onTitleTooltipOver(e) {
  const el = e.target instanceof Element ? e.target.closest('[title], [data-ba-title]') : null;
  if (el === titleTooltip.target) return;
  hideTitleTooltip();
  if (!el || !el.getAttribute('title')) return;
  if (el.closest('[data-ba-own-tooltips]')) return;
  if (titleTooltip.touch && el.closest(TITLE_TOOLTIP_CONTROLS)) return;
  el.setAttribute('data-ba-title', el.getAttribute('title'));
  el.removeAttribute('title');
  titleTooltip.target = el;
  const { clientX, clientY } = e;
  titleTooltip.showTimer = setTimeout(() => {
    titleTooltip.showTimer = null;
    if (titleTooltip.target === el) showTitleTooltip(el, clientX, clientY);
  }, TITLE_TOOLTIP_DELAY_MS);
}

function onTitleTooltipOut(e) {
  if (!e.relatedTarget) hideTitleTooltip(); // pointer left the window
}

function initTitleTooltips() {
  if (titleTooltip.active) return;
  titleTooltip.active = true;
  document.addEventListener('pointerover', onTitleTooltipPointerOver, true);
  document.addEventListener('mouseover', onTitleTooltipOver, true);
  document.addEventListener('mouseout', onTitleTooltipOut, true);
  document.addEventListener('pointerdown', hideTitleTooltip, true);
  document.addEventListener('keydown', hideTitleTooltip, true);
  window.addEventListener('wheel', hideTitleTooltip, { capture: true, passive: true });
}

function removeTitleTooltips() {
  if (!titleTooltip.active) return;
  titleTooltip.active = false;
  hideTitleTooltip();
  document.removeEventListener('pointerover', onTitleTooltipPointerOver, true);
  document.removeEventListener('mouseover', onTitleTooltipOver, true);
  document.removeEventListener('mouseout', onTitleTooltipOut, true);
  document.removeEventListener('pointerdown', hideTitleTooltip, true);
  document.removeEventListener('keydown', hideTitleTooltip, true);
  window.removeEventListener('wheel', hideTitleTooltip, true);
}

// Stop monitoring the autoplay session timer
function stopAutoplayRefreshMonitor(options = {}) {
  const quiet = options.quiet === true;
  try {
    if (subscriptions.autoplayRefreshGame) {
      unsubscribePowerSavingHandle(subscriptions.autoplayRefreshGame);
      subscriptions.autoplayRefreshGame = null;
      if (!quiet) {
        console.log('[Mod Settings] Autoplay refresh game subscription stopped');
      }
    }
    
    if (subscriptions.autoplayRefreshBoardState) {
      // state.board.subscribe() returns an {unsubscribe} object, not a bare function.
      unsubscribePowerSavingHandle(subscriptions.autoplayRefreshBoardState);
      subscriptions.autoplayRefreshBoardState = null;
      if (!quiet) {
        console.log('[Mod Settings] Autoplay refresh board state subscription stopped');
      }
    }
    
    // Clear board inactivity timer
    if (boardInactivityTimer) {
      clearTimeout(boardInactivityTimer);
      boardInactivityTimer = null;
    }
    
    // Clear periodic check interval
    if (autoplayRefreshCheckInterval) {
      clearInterval(autoplayRefreshCheckInterval);
      autoplayRefreshCheckInterval = null;
    }
    
    // Clear internal timer
    internalTimerStartTime = null;
    
    if (!quiet) {
      console.log('[Mod Settings] Autoplay refresh monitor stopped');
    }
  } catch (error) {
    console.error('[Mod Settings] Error stopping autoplay refresh monitor:', error);
  }
}

function requestTabMuted(muted) {
  return new Promise((resolve) => {
    const messageId = 'setTabMuted_' + Date.now() + '_' + Math.random();
    let responseHandler = null;
    let timeoutId = null;

    responseHandler = (event) => {
      if (event.source !== window) return;
      if (event.data && event.data.from === 'BESTIARY_EXTENSION' && event.data.id === messageId) {
        clearTimeout(timeoutId);
        window.removeEventListener('message', responseHandler);
        resolve(event.data.response || { success: false, error: 'No response' });
      }
    };

    timeoutId = setTimeout(() => {
      window.removeEventListener('message', responseHandler);
      resolve({ success: false, error: 'Timed out waiting for tab mute response' });
    }, 3000);

    window.addEventListener('message', responseHandler);
    window.postMessage({
      from: 'BESTIARY_CLIENT',
      id: messageId,
      message: {
        action: 'setTabMuted',
        muted: !!muted
      }
    }, '*');
  });
}

// In-page mute for browsers without tab muting (iOS/Orion). The game's sounds are synthesized WebAudio
// nodes wired to ctx.destination, so while muted we simply refuse that one connection.
let pageMuteOriginalConnect = null;
let pageMuteWrapper = null;

function setPageSoundMute(muted) {
  if (typeof AudioNode === 'undefined') return;
  if (!muted) {
    if (pageMuteWrapper && AudioNode.prototype.connect === pageMuteWrapper) {
      AudioNode.prototype.connect = pageMuteOriginalConnect;
    }
    pageMuteWrapper = null;
    pageMuteOriginalConnect = null;
    return;
  }
  if (pageMuteWrapper) return;
  const original = AudioNode.prototype.connect;
  pageMuteOriginalConnect = original;
  pageMuteWrapper = function (destination, ...rest) {
    if (typeof AudioDestinationNode !== 'undefined' && destination instanceof AudioDestinationNode) return destination;
    return original.call(this, destination, ...rest);
  };
  AudioNode.prototype.connect = pageMuteWrapper;
}

function enableMuteAllGameSounds() {
  setPageSoundMute(true);
  requestTabMuted(true)
    .then((response) => {
      if (response && response.success) {
      } else {
        console.warn('[Mod Settings] Failed to mute tab:', response?.error || response);
      }
    })
    .catch((error) => {
      console.error('[Mod Settings] Error enabling mute all game sounds:', error);
    });
}

function disableMuteAllGameSounds() {
  setPageSoundMute(false);
  requestTabMuted(false)
    .then((response) => {
      if (response && response.success) {
        if (response.skipped) {
          console.log('[Mod Settings] Mute all game sounds disabled (left manual tab mute alone)');
        } else {
          console.log('[Mod Settings] Mute all game sounds disabled (browser tab unmuted)');
        }
      } else {
        console.warn('[Mod Settings] Failed to unmute tab:', response?.error || response);
      }
    })
    .catch((error) => {
      console.error('[Mod Settings] Error disabling mute all game sounds:', error);
    });
}

// =======================
// 14. Playercount Functions
// =======================

function getPlayerOnlineHighscorePath() {
  return `${FIREBASE_RUNS_CONFIG.firebaseUrl}/player-online-highscore`;
}

function getPlayerOnlineHighscoreHistoryPath() {
  return `${FIREBASE_RUNS_CONFIG.firebaseUrl}/player-online-highscore-history`;
}

function normalizePlayerOnlineHighscoreEntry(data) {
  if (!data || typeof data !== 'object') {
    return null;
  }
  const peak = Number(data.peak);
  if (!Number.isFinite(peak) || peak < 0) {
    return null;
  }
  const achievedAt = Number(data.achievedAt);
  return {
    peak: Math.floor(peak),
    achievedAt: Number.isFinite(achievedAt) && achievedAt > 0 ? achievedAt : null
  };
}

function normalizePlayerOnlineHighscore(data) {
  return normalizePlayerOnlineHighscoreEntry(data);
}

function normalizePlayerOnlineHighscoreHistory(data) {
  const rawEntries = Array.isArray(data)
    ? data
    : (data && typeof data === 'object' ? Object.values(data) : []);

  const byPeak = new Map();
  for (const item of rawEntries) {
    const entry = normalizePlayerOnlineHighscoreEntry(item);
    if (!entry) continue;
    const existing = byPeak.get(entry.peak);
    if (!existing || (entry.achievedAt || 0) >= (existing.achievedAt || 0)) {
      byPeak.set(entry.peak, entry);
    }
  }

  return Array.from(byPeak.values())
    .sort((a, b) => {
      if (b.peak !== a.peak) return b.peak - a.peak;
      return (b.achievedAt || 0) - (a.achievedAt || 0);
    })
    .slice(0, PLAYER_ONLINE_RECORD_HISTORY_LIMIT);
}

function getBestPlayerOnlineHighscore(record, history = []) {
  let best = record ? { ...record } : null;
  for (const entry of history) {
    if (!best || entry.peak > best.peak) {
      best = { ...entry };
    }
  }
  return best;
}

function buildPlayerOnlineHighscoreHistory(nextRecord, previousHistory = []) {
  const byPeak = new Map();
  const candidates = [
    nextRecord,
    ...previousHistory
  ];

  for (const item of candidates) {
    const entry = normalizePlayerOnlineHighscoreEntry(item);
    if (!entry) continue;
    const existing = byPeak.get(entry.peak);
    if (!existing || (entry.achievedAt || 0) >= (existing.achievedAt || 0)) {
      byPeak.set(entry.peak, entry);
    }
  }

  return Array.from(byPeak.values())
    .sort((a, b) => {
      if (b.peak !== a.peak) return b.peak - a.peak;
      return (b.achievedAt || 0) - (a.achievedAt || 0);
    })
    .slice(0, PLAYER_ONLINE_RECORD_HISTORY_LIMIT);
}

function playerOnlineHighscoreHistoryNeedsWrite(nextHistory, previousHistory = []) {
  if (nextHistory.length !== previousHistory.length) {
    return true;
  }
  return nextHistory.some((entry, index) => {
    const prev = previousHistory[index];
    return !prev || prev.peak !== entry.peak || prev.achievedAt !== entry.achievedAt;
  });
}

async function fetchPlayerOnlineFirebaseJson(path, errorContext) {
  const response = await fetch(`${path}.json`);
  if (!response.ok) {
    if (response.status === 404) {
      return null;
    }
    throw new Error(`Failed to ${errorContext}: ${response.status}`);
  }
  return response.json();
}

async function fetchPlayerOnlineHighscore() {
  try {
    const [recordData, historyData] = await Promise.all([
      fetchPlayerOnlineFirebaseJson(
        getPlayerOnlineHighscorePath(),
        'fetch player online highscore'
      ),
      fetchPlayerOnlineFirebaseJson(
        getPlayerOnlineHighscoreHistoryPath(),
        'fetch player online highscore history'
      )
    ]);

    playercountState.onlineRecordFetchSucceeded = true;
    const record = normalizePlayerOnlineHighscore(recordData);
    const history = normalizePlayerOnlineHighscoreHistory(historyData);
    const best = getBestPlayerOnlineHighscore(record, history);

    if (best) {
      playercountState.onlineRecord = {
        peak: best.peak,
        achievedAt: best.achievedAt,
        history
      };
      return playercountState.onlineRecord;
    }

    return null;
  } catch (error) {
    playercountState.onlineRecordFetchSucceeded = false;
    if (error instanceof TypeError) {
      console.warn('[Mod Settings] Error fetching player online highscore (network):', error);
    } else {
      console.error('[Mod Settings] Error fetching player online highscore:', error);
    }
    return playercountState.onlineRecord;
  }
}

async function updatePlayerOnlineHighscoreIfHigher(count) {
  if (!Number.isFinite(count) || count < 0) {
    return playercountState.onlineRecord;
  }

  let latestRecord;
  try {
    const [recordData, historyData] = await Promise.all([
      fetchPlayerOnlineFirebaseJson(
        getPlayerOnlineHighscorePath(),
        'fetch player online highscore'
      ),
      fetchPlayerOnlineFirebaseJson(
        getPlayerOnlineHighscoreHistoryPath(),
        'fetch player online highscore history'
      )
    ]);
    playercountState.onlineRecordFetchSucceeded = true;
    const record = normalizePlayerOnlineHighscore(recordData);
    const history = normalizePlayerOnlineHighscoreHistory(historyData);
    const best = getBestPlayerOnlineHighscore(record, history);
    latestRecord = best
      ? { peak: best.peak, achievedAt: best.achievedAt, history, remotePeak: record?.peak ?? null }
      : { peak: 0, achievedAt: null, history, remotePeak: null };
  } catch (error) {
    playercountState.onlineRecordFetchSucceeded = false;
    console.warn('[Mod Settings] Skipping player online highscore update because latest record could not be fetched');
    if (error instanceof TypeError) {
      console.warn('[Mod Settings] Error fetching player online highscore (network):', error);
    } else {
      console.error('[Mod Settings] Error fetching player online highscore:', error);
    }
    return playercountState.onlineRecord;
  }

  const protectedPeak = latestRecord.peak || 0;
  const newPeak = Math.max(Math.floor(count), protectedPeak);
  const isNewPeak = newPeak > protectedPeak;
  const needsHeal =
    latestRecord.remotePeak != null &&
    Number.isFinite(latestRecord.remotePeak) &&
    latestRecord.remotePeak < protectedPeak;

  const achievedAt = isNewPeak
    ? Date.now()
    : (latestRecord.achievedAt || Date.now());
  const nextRecord = { peak: newPeak, achievedAt };
  const nextHistory = buildPlayerOnlineHighscoreHistory(nextRecord, latestRecord.history || []);
  const needsHistoryWrite = playerOnlineHighscoreHistoryNeedsWrite(
    nextHistory,
    latestRecord.history || []
  );

  if (!isNewPeak && !needsHeal && !needsHistoryWrite) {
    if (protectedPeak > 0) {
      playercountState.onlineRecord = {
        peak: protectedPeak,
        achievedAt: latestRecord.achievedAt,
        history: nextHistory
      };
    }
    return playercountState.onlineRecord;
  }

  try {
    const writes = [];
    if (isNewPeak || needsHeal) {
      writes.push(
        FirebaseRunsService.put(
          getPlayerOnlineHighscorePath(),
          nextRecord,
          'update player online highscore'
        )
      );
    }
    if (needsHistoryWrite) {
      writes.push(
        FirebaseRunsService.put(
          getPlayerOnlineHighscoreHistoryPath(),
          nextHistory,
          'update player online highscore history'
        )
      );
    }
    await Promise.all(writes);

    playercountState.onlineRecord = {
      peak: nextRecord.peak,
      achievedAt: nextRecord.achievedAt,
      history: nextHistory
    };
    if (isNewPeak) {
      console.log(`[Mod Settings] Player online highscore updated: ${nextRecord.peak}`);
    } else if (needsHeal) {
      console.log(`[Mod Settings] Player online highscore restored from history: ${nextRecord.peak}`);
    }
    return playercountState.onlineRecord;
  } catch (error) {
    console.error('[Mod Settings] Error updating player online highscore:', error);
    return playercountState.onlineRecord;
  }
}

async function fetchLivePlayerCount() {
  try {
    const response = await fetch("/api/player-count");
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const countText = await response.text();
    const count = parseInt(countText, 10);

    if (isNaN(count)) {
      throw new Error('Invalid player count data received');
    }

    playercountState.currentPlayerCount = count;
    playercountState.lastUpdateTime = new Date();
    return count;
  } catch (error) {
    reportFetchError('[Mod Settings] Error fetching player count:', error);
    return null;
  }
}

function maybeShowPlayerOnlineRecordToast(count) {
  if (!playercountState.recordToastBaselineReady) {
    return;
  }
  if (!Number.isFinite(count) || count < 0) {
    return;
  }

  const knownPeak = playercountState.onlineRecord?.peak;
  if (knownPeak == null || !Number.isFinite(knownPeak) || count <= knownPeak) {
    return;
  }

  const now = Date.now();
  if (now - playercountState.lastRecordToastAt < PLAYER_ONLINE_RECORD_TOAST_COOLDOWN_MS) {
    return;
  }

  playercountState.lastRecordToastAt = now;
  playercountState.onlineRecord = {
    peak: Math.floor(count),
    achievedAt: now,
    history: playercountState.onlineRecord?.history || []
  };

  try {
    createToast({
      message: `<span class="text-valid">${tReplace('mods.betterUI.playerOnlineRecordToast', {
        record: formatPlayerOnlineRecordPeak(count)
      })}</span>`,
      type: 'success',
      duration: 5000
    });
  } catch (toastError) {
    console.warn('[Mod Settings] Could not show player online record toast:', toastError);
  }
}

async function runPlayerOnlineRecordCheck() {
  let count = playercountState.currentPlayerCount;
  if (count === null) {
    count = await fetchLivePlayerCount();
    if (count === null) {
      return;
    }
  }

  // Toast before sync so a successful write does not raise the local peak first.
  maybeShowPlayerOnlineRecordToast(count);
  // Always run the full update path on the 15-minute check so history can seed
  // and a corrupted lower main peak can be restored from history.
  await updatePlayerOnlineHighscoreIfHigher(count);
  updatePlayerCountDisplay(count);
}

function formatPlayerOnlineRecordPeak(peak) {
  return Number(peak).toLocaleString('en-US');
}

function formatPlayerOnlineRecordTimestamp(timestampMs) {
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Berlin',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      hourCycle: 'h23'
    }).formatToParts(date).map(({ type, value }) => [type, value])
  );

  return `${parts.month} ${parts.day} ${parts.year}, ${parts.hour}:${parts.minute}:${parts.second} CET`;
}

function buildPlayerCountTooltip() {
  const record = playercountState.onlineRecord;
  if (!record || !Number.isFinite(record.peak)) {
    return '';
  }

  const when = record.achievedAt
    ? formatPlayerOnlineRecordTimestamp(record.achievedAt)
    : null;

  return tReplace('mods.betterUI.playerOnlineRecordTooltip', {
    record: formatPlayerOnlineRecordPeak(record.peak),
    when: when || t('mods.betterUI.playerOnlineRecordUnknownTime')
  });
}

function updatePlayerCountDisplay(count) {
  const playerCountBtn = document.querySelector('.playercount-header-btn');
  if (!playerCountBtn) return;

  if (count !== null) {
    playerCountBtn.innerHTML = `<span class="pixel-font-16 text-white animate-in fade-in">Online: <span class="text-ally/80">${count}</span></span>`;
    playerCountBtn.title = buildPlayerCountTooltip();
    playerCountBtn.style.color = 'inherit';
  } else {
    playerCountBtn.innerHTML = `<span class="pixel-font-16 text-white animate-in fade-in">Online: <span class="text-invalid">?</span></span>`;
    playerCountBtn.title = buildPlayerCountTooltip();
    playerCountBtn.style.color = 'inherit';
  }
}

function clearPlayerCountIntervals() {
  if (playercountState.updateInterval) {
    clearInterval(playercountState.updateInterval);
    activeTimeouts.delete(playercountState.updateInterval);
    playercountState.updateInterval = null;
  }
  if (playercountState.recordCheckInterval) {
    clearInterval(playercountState.recordCheckInterval);
    activeTimeouts.delete(playercountState.recordCheckInterval);
    playercountState.recordCheckInterval = null;
  }
}

// Start periodic updates
function startPlayerCountUpdates() {
  clearPlayerCountIntervals();
  playercountState.recordToastBaselineReady = false;
  playercountState.lastRecordToastAt = 0;

  fetchPlayerOnlineHighscore().finally(async () => {
    const count = await fetchLivePlayerCount();
    updatePlayerCountDisplay(count);
    const syncCount = count ?? playercountState.onlineRecord?.peak ?? null;
    if (syncCount !== null) {
      // Always run the full update path so history can seed and a lower
      // corrupted main peak can be restored even when live count is below peak.
      await updatePlayerOnlineHighscoreIfHigher(syncCount);
      updatePlayerCountDisplay(count);
    }
    // Enable toasts only after init so the first sync never notifies.
    playercountState.recordToastBaselineReady = true;
  });

  playercountState.updateInterval = setInterval(async () => {
    const count = await fetchLivePlayerCount();
    maybeShowPlayerOnlineRecordToast(count);
    updatePlayerCountDisplay(count);
  }, PLAYER_COUNT_POLL_MS);

  playercountState.recordCheckInterval = setInterval(() => {
    runPlayerOnlineRecordCheck();
  }, PLAYER_ONLINE_RECORD_CHECK_MS);

  activeTimeouts.add(playercountState.updateInterval);
  activeTimeouts.add(playercountState.recordCheckInterval);
}

// ---------------------------------------------------------------------------
// Header nav <ul> helpers
//
// The header <ul> is React-rendered. A foreign <li> spliced *between* the game's
// own <li>s can desync React's insert anchors on its next commit ->
// "Node.insertBefore" client-side crash, and deleting a native <li> does the
// same. So: mod buttons are only ever *appended* at the end, and "removing" one
// means hiding it in place (see .claude/CLAUDE.md).
// ---------------------------------------------------------------------------

const HEADER_NAV_UL_SELECTOR = 'header ul.pixel-font-16.flex.items-center';

function getHeaderNavUl() {
  return document.querySelector(HEADER_NAV_UL_SELECTOR);
}

/**
 * Append a mod button to the header nav <ul>, or just re-show it if it is
 * already present (cleanup hides in place rather than removing). Retries every
 * 500ms until the <ul> exists.
 *
 * @param {object} opts
 * @param {string} opts.selector  CSS selector matching the button when present
 * @param {() => HTMLLIElement} opts.buildLi  builds the <li> (with its button)
 * @param {(li: HTMLLIElement, created: boolean) => void} [opts.onReady]
 * @param {string} [opts.label]  short name for logging
 */
function addOrShowHeaderNavItem({ selector, buildLi, onReady, label }) {
  const tryInsert = () => {
    const headerUl = getHeaderNavUl();
    if (!headerUl) {
      scheduleTimeout(tryInsert, 500);
      return;
    }
    let li = headerUl.querySelector(selector)?.closest('li') || null;
    const created = !li;
    if (li) {
      li.style.display = '';
      if (label) console.log(`[Mod Settings] ${label} re-shown in nav.`);
    } else {
      li = buildLi();
      // Always append at the end — never splice between the game's own <li>s.
      headerUl.appendChild(li);
    }
    try {
      onReady?.(li, created);
    } catch (err) {
      console.error(`[Mod Settings] ${label || 'nav item'} onReady failed:`, err);
    }
  };
  tryInsert();
}

// Move a still-present, visible mod <li> back to the end of its <ul>.
// appendChild of an existing child relocates it — and moving a *foreign* node to
// the trailing position is toward the React-safe state (all foreign nodes after
// the game's own), never away from it.
function moveNavItemToEnd(li) {
  const ul = li?.parentElement;
  if (!ul || ul.lastElementChild === li || li.style.display === 'none') return;
  ul.appendChild(li);
}

// The Online counter should always sit at the far right of the nav, even when
// another mod appends its button after ours. A childList observer scoped to the
// nav <ul> (cheap — fires only when its direct children change) nudges it back.
function keepPlayercountNavItemLast(li) {
  moveNavItemToEnd(li);
  if (playercountState.navOrderObserver || !li?.parentElement) return;
  playercountState.navOrderObserver = new MutationObserver(() => {
    const current = getHeaderNavUl()?.querySelector('.playercount-header-btn')?.closest('li');
    if (current) moveNavItemToEnd(current);
  });
  playercountState.navOrderObserver.observe(li.parentElement, { childList: true });
}

function stopPlayercountNavOrderObserver() {
  if (playercountState.navOrderObserver) {
    playercountState.navOrderObserver.disconnect();
    playercountState.navOrderObserver = null;
  }
}

// Hide (do NOT remove) the Wiki and Discord links in the header.
//
// The header <ul> is React-rendered. Deleting a native <li> from it changes the
// child-node list React tracks, so the next time that component re-renders,
// React's commit phase calls parent.insertBefore(newNode, anchor) with an anchor
// we removed -> `NotFoundError: Node.insertBefore` -> full client-side crash.
// Setting `display:none` keeps the node in the tree, so reconciliation stays
// consistent while the link is still visually gone.
function removeHeaderLinks() {
  const tryRemove = () => {
    const headerUl = document.querySelector('header ul.pixel-font-16.flex.items-center');
    if (!headerUl) {
      const timeoutId = setTimeout(tryRemove, 500);
      activeTimeouts.add(timeoutId);
      return;
    }

    const hideLi = (li, label) => {
      if (!li || li.dataset.modSettingsHidden === 'true') return;
      li.style.display = 'none';
      li.dataset.modSettingsHidden = 'true';
    };

    // Hide Wiki link
    const wikiLi = Array.from(headerUl.children).find(
      el => el.querySelector('a') && el.querySelector('a').href && el.querySelector('a').href.includes('bestiaryarena.wiki.gg')
    );
    hideLi(wikiLi, 'Wiki');

    // Hide Discord link
    const discordLi = Array.from(headerUl.children).find(
      el => el.querySelector('a') && el.querySelector('a').href && el.querySelector('a').href.includes('discord.gg')
    );
    hideLi(discordLi, 'Discord');
  };
  tryRemove();
}

/** Undo removeHeaderLinks(): show the Wiki/Discord links again (hidden in place, never removed). */
function restoreHeaderLinks() {
  document.querySelectorAll('header ul li[data-mod-settings-hidden="true"]').forEach((li) => {
    li.style.display = '';
    delete li.dataset.modSettingsHidden;
  });
}

// Add Playercount button to the header (kept pinned to the far right).
function addPlayercountHeaderButton() {
  addOrShowHeaderNavItem({
    selector: '.playercount-header-btn',
    label: 'Playercount button',
    buildLi: () => {
      const li = document.createElement('li');
      const btn = document.createElement('span');
      btn.innerHTML = '<span class="pixel-font-16 text-white animate-in fade-in">Online: <span class="text-invalid">?</span></span>';
      btn.className = 'playercount-header-btn';
      btn.title = t('mods.betterUI.playerCountLoading');
      li.appendChild(btn);
      return li;
    },
    onReady: (li) => {
      keepPlayercountNavItemLast(li);
      startPlayerCountUpdates();
    }
  });
}

// =======================
// 15. Mod Coordination Priority Management
// =======================

const MOD_COORDINATION_STORAGE_KEY = 'mod-coordination-priorities';

// Load saved priority overrides from localStorage
function loadModPriorities() {
  return readJSONFromStorage(MOD_COORDINATION_STORAGE_KEY, {}, {
    onError: (e) => console.error('[Mod Settings] Error loading mod priorities:', e)
  });
}

// Save priority overrides to localStorage
function saveModPriorities(priorities) {
  const ok = writeJSONToStorage(MOD_COORDINATION_STORAGE_KEY, priorities, {
    onError: (e) => console.error('[Mod Settings] Error saving mod priorities:', e)
  });
  if (ok) console.log('[Mod Settings] Mod priorities saved:', priorities);
}

// Load and display mod priorities in the UI. Returns { refreshRow(modName) } for live status updates.
function loadAndDisplayModPriorities(container) {
  const noRows = { refreshRow() {} };
  const listContainer = container.querySelector('#mod-coordination-list');
  if (!listContainer) return noRows;
  
  // Clear existing content (the description paragraph lives outside this container)
  listContainer.innerHTML = '';
  
  // Get all registered mods from ModCoordination
  if (!window.ModCoordination) {
    listContainer.innerHTML = `<p style="color: #888; font-size: 13px;">${t('mods.betterUI.modCoordinationNotAvailable')}</p>`;
    return noRows;
  }
  
  const allMods = window.ModCoordination.getAllMods();
  if (allMods.length === 0) {
    listContainer.innerHTML = `<p style="color: #888; font-size: 13px;">${t('mods.betterUI.modCoordinationNoMods')}</p>`;
    return noRows;
  }
  
  // modName -> { input, statusSpan, resetBtn, defaultPriority, accepted }
  // accepted is the last value ModCoordination took, so a refused edit can go back to it.
  const rows = new Map();
  
  const refreshRow = (modName) => {
    const row = rows.get(modName);
    const state = window.ModCoordination?.getModState(modName);
    if (!row || !state) return;
    const current = Number(row.input.value);
    updatePriorityStatus(row.statusSpan, state, row.defaultPriority, current);
    row.resetBtn.style.display = current === row.defaultPriority ? 'none' : 'block';
  };
  
  // The one place a priority changes: apply it, keep the saved overrides in step, refresh the row.
  const setPriority = (modName, requested) => {
    const row = rows.get(modName);
    if (!row || !window.ModCoordination) return false;
    const value = Math.max(0, Math.min(255, Math.round(requested)));
    const previous = row.accepted;
    if (!window.ModCoordination.updateModPriority(modName, value)) {
      console.error(`[Mod Settings] Failed to update priority for ${modName}`);
      row.input.value = previous;
      return false;
    }
    row.accepted = value;
    row.input.value = value;
    const saved = loadModPriorities();
    if (value === row.defaultPriority) delete saved[modName];
    else saved[modName] = value;
    saveModPriorities(saved);
    refreshRow(modName);
    console.log(`[Mod Settings] Updated priority for ${modName}: ${previous} → ${value}`);
    return true;
  };
  
  allMods.forEach(mod => {
    const defaultPriority = mod.defaultPriority ?? mod.priority;
    
    const modRow = document.createElement('div');
    modRow.style.cssText = 'display: flex; align-items: center; gap: 6px; padding: 4px 0; border-bottom: 1px solid rgba(255,255,255,0.1);';
    
    const nameLabel = document.createElement('span');
    nameLabel.textContent = mod.name;
    nameLabel.style.cssText = 'flex: 1; color: #ccc; font-size: 12px; min-width: 100px; ' + window.BAClip.css;
    
    const priorityInput = document.createElement('input');
    priorityInput.type = 'number';
    priorityInput.min = '0';
    priorityInput.max = '255';
    priorityInput.step = '1';
    priorityInput.value = mod.priority;
    priorityInput.className = 'ba-num pixel-font-14';
    priorityInput.style.cssText = 'width: 50px; height: 22px;';
    
    const statusSpan = document.createElement('span');
    statusSpan.style.cssText = 'font-size: 10px; color: #888; min-width: 70px; text-align: right;';
    
    const resetBtn = document.createElement('button');
    resetBtn.textContent = t('common.reset');
    resetBtn.style.cssText = 'padding: 2px 6px; font-size: 10px; background: #333; color: #ccc; border: 1px solid #555; border-radius: 3px; cursor: pointer; opacity: 0.7;';
    resetBtn.title = t('mods.betterUI.modCoordinationResetTooltip');
    
    rows.set(mod.name, { input: priorityInput, statusSpan, resetBtn, defaultPriority, accepted: mod.priority });
    
    priorityInput.addEventListener('change', () => {
      const typed = parseInt(priorityInput.value, 10);
      if (!Number.isFinite(typed)) {
        priorityInput.value = rows.get(mod.name).accepted; // empty or invalid: keep the old value
        return;
      }
      setPriority(mod.name, typed);
    });
    resetBtn.addEventListener('click', () => setPriority(mod.name, defaultPriority));
    
    modRow.appendChild(nameLabel);
    modRow.appendChild(priorityInput);
    modRow.appendChild(statusSpan);
    modRow.appendChild(resetBtn);
    listContainer.appendChild(modRow);
    refreshRow(mod.name);
  });
  
  // Add info text at bottom
  const infoTextElement = document.createElement('p');
  infoTextElement.style.cssText = 'margin-top: 15px; color: #888; font-size: 12px; font-style: italic;';
  infoTextElement.textContent = t('mods.betterUI.modCoordinationChangesInfo');
  listContainer.appendChild(infoTextElement);
  
  // Add reset all button at bottom
  const resetAllContainer = document.createElement('div');
  resetAllContainer.style.cssText = 'margin-top: 15px; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.1);';
  
  const resetAllBtn = document.createElement('button');
  resetAllBtn.textContent = t('mods.betterUI.modCoordinationResetAll');
  resetAllBtn.style.cssText = 'padding: 6px 12px; font-size: 12px; background: #333; color: #ccc; border: 1px solid #555; border-radius: 4px; cursor: pointer; width: 100%; transition: transform 120ms ease, background-color 180ms ease, border-color 180ms ease, color 180ms ease, box-shadow 180ms ease;';
  resetAllBtn.title = t('mods.betterUI.modCoordinationResetAllTooltip');
  const resetAllDefaultText = resetAllBtn.textContent;
  const resetAllDefaultStyle = {
    background: '#333',
    color: '#ccc',
    borderColor: '#555',
    boxShadow: 'none',
    transform: 'translateY(0)'
  };
  let resetAllFeedbackTimeout = null;
  
  resetAllBtn.addEventListener('click', () => {
    let resetCount = 0;
    for (const [modName, row] of rows) {
      if (row.accepted !== row.defaultPriority && setPriority(modName, row.defaultPriority)) resetCount++;
    }
    
    if (resetCount > 0) {
      console.log(`[Mod Settings] Reset ${resetCount} mod priority(ies) to default`);
      
      // Visual success feedback so users know their click worked.
      resetAllBtn.textContent = `\u2713 ${resetAllDefaultText} (${resetCount})`;
      resetAllBtn.style.background = '#14532d';
      resetAllBtn.style.color = '#dcfce7';
      resetAllBtn.style.borderColor = '#22c55e';
      resetAllBtn.style.boxShadow = '0 0 0 1px rgba(34,197,94,0.35), 0 0 10px rgba(34,197,94,0.25)';
    } else {
      console.log('[Mod Settings] No mod priorities to reset');
      resetAllBtn.textContent = t('mods.betterUI.modCoordinationNoChanges');
      resetAllBtn.style.background = '#374151';
      resetAllBtn.style.color = '#e5e7eb';
      resetAllBtn.style.borderColor = '#6b7280';
      resetAllBtn.style.boxShadow = '0 0 0 1px rgba(156,163,175,0.25)';
    }
    
    // Press/click animation.
    resetAllBtn.style.transform = 'scale(0.97)';
    scheduleTimeout(() => {
      resetAllBtn.style.transform = 'translateY(0)';
    }, 120);
    
    // Restore default button look/text after a short delay.
    if (resetAllFeedbackTimeout) {
      clearTimeout(resetAllFeedbackTimeout);
    }
    resetAllFeedbackTimeout = scheduleTimeout(() => {
      resetAllBtn.textContent = resetAllDefaultText;
      resetAllBtn.style.background = resetAllDefaultStyle.background;
      resetAllBtn.style.color = resetAllDefaultStyle.color;
      resetAllBtn.style.borderColor = resetAllDefaultStyle.borderColor;
      resetAllBtn.style.boxShadow = resetAllDefaultStyle.boxShadow;
      resetAllBtn.style.transform = resetAllDefaultStyle.transform;
      resetAllFeedbackTimeout = null;
    }, 1200);
  });
  
  resetAllContainer.appendChild(resetAllBtn);
  listContainer.appendChild(resetAllContainer);
  
  return { refreshRow };
}

// Update priority status indicator. defaultPriority is the mod's own default, not a saved override.
function updatePriorityStatus(statusSpan, mod, defaultPriority, currentPriority) {
  if (mod.active) {
    statusSpan.textContent = t('mods.betterUI.modCoordinationStatusActive');
    statusSpan.style.color = '#4ade80';
  } else if (mod.enabled) {
    statusSpan.textContent = t('mods.betterUI.modCoordinationStatusEnabled');
    statusSpan.style.color = '#60a5fa';
  } else {
    statusSpan.textContent = t('mods.betterUI.modCoordinationStatusDisabled');
    statusSpan.style.color = '#888';
  }
  
  if (currentPriority !== defaultPriority) {
    statusSpan.textContent += t('mods.betterUI.modCoordinationStatusModified');
    statusSpan.style.color = '#fbbf24';
  }
}

// =======================
// 16. Initialization
// =======================

function hidePersistentInventoryForAnalysis() {
  const root = findInventoryWidgetRoot();
  if (!root) return;
  if (root.getAttribute(ANALYSIS_PAUSE_INVENTORY_ATTR) === '1') return;
  root.setAttribute(ANALYSIS_PAUSE_INVENTORY_ATTR, '1');
  root.style.setProperty('display', 'none', 'important');
  stopPersistentInventoryObserver();
}

function restorePersistentInventoryAfterAnalysis() {
  const hiddenRoots = document.querySelectorAll(`[${ANALYSIS_PAUSE_INVENTORY_ATTR}="1"]`);
  let restoredExisting = false;
  hiddenRoots.forEach((el) => {
    el.style.removeProperty('display');
    el.removeAttribute(ANALYSIS_PAUSE_INVENTORY_ATTR);
    restoredExisting = true;
  });
  if (!config.persistentInventory) return;

  // Soft restore: widget was only hidden — do not re-run open/pin retry spam.
  if (restoredExisting) {
    const root = findInventoryWidgetRoot();
    if (root) {
      applyInventoryHorizontalLayout(root);
      if (
        config.inventoryWidgetPinned === true &&
        getSavedInventoryWidgetPosition().left != null
      ) {
        applyInventoryWidgetPosition(root);
      }
      bindPersistentInventoryDragListeners();
      bindPersistentInventoryPinButtonListener(root);
      startPersistentInventoryObserver();
      return;
    }
  }

  applyPersistentInventory();
}

function pauseModSettingsForAnalysis() {
  if (isPausedForAnalysis) return;
  isPausedForAnalysis = true;
  console.log('[Mod Settings] Board Analyzer/Manual Runner active - pausing laggy features');

  hidePersistentInventoryForAnalysis();

  const silent = { silent: true };
  if (observers.creature?.updateTimeout) {
    clearTimeout(observers.creature.updateTimeout);
    activeTimeouts.delete(observers.creature.updateTimeout);
    observers.creature.updateTimeout = null;
  }
  observers.creature = disconnectObserver(observers.creature, 'Creature container', silent);
  battleBoardObserver = disconnectObserver(battleBoardObserver, 'Battle board', silent);
  if (boardStateUnsubscribe) {
    try {
      boardStateUnsubscribe();
    } catch (_) { /* ignore */ }
    boardStateUnsubscribe = null;
  }
  if (observers.inventoryModButtons) {
    observers.inventoryModButtons.disconnect();
    observers.inventoryModButtons = null;
  }
  if (inventoryModButtonsState.verifyDebounceTimeout) {
    clearTimeout(inventoryModButtonsState.verifyDebounceTimeout);
    activeTimeouts.delete(inventoryModButtonsState.verifyDebounceTimeout);
    inventoryModButtonsState.verifyDebounceTimeout = null;
  }
  observers.scrollLock = disconnectObserver(observers.scrollLock, 'Scroll lock', silent);
  if (observers.stamina) {
    observers.stamina.disconnect();
  }

  clearPlayerCountIntervals();
  stopPlayercountNavOrderObserver();
  stopAutoplayRefreshMonitor({ quiet: true });
  stopAutoUploadMonitor();
}

function resumeModSettingsAfterAnalysis() {
  if (!isPausedForAnalysis) return;
  isPausedForAnalysis = false;
  console.log('[Mod Settings] Analysis finished - resuming Mod Settings features');

  restorePersistentInventoryAfterAnalysis();

  startCreatureContainerObserver({ quiet: true });
  if (config.enableShinyEnemies) {
    startBattleBoardObserver({ quiet: true });
  }
  observers.inventoryModButtons = startInventoryModButtonsObserver();
  initScrollLockObserver({ quiet: true });
  if (config.showStaminaTimer && observers.stamina) {
    const staminaDiv = document.querySelector(SELECTORS.STAMINA_DIV);
    const staminaSpan = staminaDiv?.querySelector(SELECTORS.STAMINA_PARENT_SPAN);
    if (staminaSpan) {
      observers.stamina.observe(staminaSpan, {
        childList: true,
        subtree: true,
        characterData: true
      });
    }
  }

  if (config.enablePlayercount) {
    startPlayerCountUpdates();
  }
  if (config.enableAutoplayRefresh) {
    startAutoplayRefreshMonitor({ quiet: true });
  }
  if (config.autoUploadRuns && config.enableFirebaseRunsUpload) {
    startAutoUploadMonitor();
  }
}

function handleAnalysisModCoordination() {
  try {
    const blocking = isAnalysisBlockingModActive();
    if (blocking && !isPausedForAnalysis) {
      pauseModSettingsForAnalysis();
    } else if (!blocking && isPausedForAnalysis) {
      resumeModSettingsAfterAnalysis();
    }
  } catch (error) {
    console.error('[Mod Settings] Error in Board Analyzer coordination:', error);
  }
}

function setupAnalysisModCoordination() {
  if (analysisCoordinationUnsubscribe) return;
  if (!window.ModCoordination) {
    if (analysisCoordinationSetupTimer) clearTimeout(analysisCoordinationSetupTimer);
    analysisCoordinationSetupTimer = setTimeout(setupAnalysisModCoordination, 500);
    return;
  }
  analysisCoordinationSetupTimer = null;
  try {
    analysisCoordinationUnsubscribe = window.ModCoordination.on('modActiveChanged', (data) => {
      if (ANALYSIS_BLOCKING_MODS.includes(data.modName)) {
        handleAnalysisModCoordination();
      }
    });
    handleAnalysisModCoordination();
  } catch (error) {
    console.error('[Mod Settings] Analysis coordination setup failed:', error);
  }
}

function teardownAnalysisModCoordination() {
  if (analysisCoordinationSetupTimer) {
    clearTimeout(analysisCoordinationSetupTimer);
    analysisCoordinationSetupTimer = null;
  }
  if (analysisCoordinationUnsubscribe) {
    try {
      analysisCoordinationUnsubscribe();
    } catch (_) { /* ignore */ }
    analysisCoordinationUnsubscribe = null;
  }
  if (isPausedForAnalysis) {
    resumeModSettingsAfterAnalysis();
  }
}

function initBetterUI() {
  if (initState.inProgress) {
    console.log('[Mod Settings] Initialization already in progress, skipping duplicate call');
    return;
  }
  // The module body and exports.init() both call this by design; the second call is a silent no-op.
  if (initState.initialized) return;

  initState.inProgress = true;
  try {
    writeMutedToastIds(readMutedToastIds()); // re-resolve the muted display names in the current language
    
    const features = [
      { name: 'Stamina Timer', enabled: config.showStaminaTimer, init: initStaminaTimer },
      { name: 'Settings Button', enabled: config.showSettingsButton, init: createSettingsButton }
    ];
    
    features.forEach(feature => {
      if (feature.enabled) {
        feature.init();
      } else {
        console.log(`[Mod Settings] ${feature.name} disabled in config`);
      }
    });
    
    if (config.enableMaxCreatures || config.enableMaxShinies || config.enableSealed) {
      console.log('[Mod Settings] Applying creature cosmetic borders by priority');
      reapplyCreatureCosmeticPriority();
    }
    
    if (config.enableShinyEnemies) {
      startBattleBoardObserver();
      applyShinyEnemies();
    }

    if (config.enableEasterEggs) {
      startEasterEggWatcher();
    }

    if (isCreatureHoverTooltipEnabled()) {
      applyAdvancedStatsOnHover();
    }
    
    if (config.enableLagRefresh) startLagRefreshMonitor();
    initTitleTooltips();

    if (config.enableAutoplayRefresh) {
      startAutoplayRefreshMonitor();
    } else {
      console.log('[Mod Settings] Autoplay refresh disabled in config');
    }
    
    if (config.muteAllGameSounds) {
      enableMuteAllGameSounds();
    } else {
      console.log('[Mod Settings] Mute all game sounds disabled in config');
    }

    if (config.autoHideNonShinyNonAwakenedMonsters) {
      scheduleTimeout(() => {
        runAutoHideNonShinyAndNonAwakenedMonsters('init');
      }, 1200);
    }
    
    if (config.enablePlayercount) {
      removeHeaderLinks();
      addPlayercountHeaderButton();
    } else {
      console.log('[Mod Settings] Playercount disabled in config');
    }
    
    initTabObserver();
    startCreatureContainerObserver();
    startMonsterBestiarySearchCosmeticsListener();
    initScrollLockObserver();
    
    window.BASetupBar.setVisible(config.showSetupLabels);

    if (config.showPerfOverlay) startPerfOverlay();

    // Subscribe once for map-dependent features
    if (config.showLastVisitedMapButton || config.alwaysNavigateMaxFloor) {
      scheduleTimeout(() => {
        installReplayFloorGuardHook();
        subscribeToMapChanges();
        if (config.showLastVisitedMapButton) {
          loadLastVisitedMap();
          addLastMapNavButton();
          console.log('[Mod Settings] Last visited map button enabled');
        }
        if (config.alwaysNavigateMaxFloor) {
          applyBestCompletedFloorForCurrentMap('init');
        }
      }, 2000); // Delay to ensure navigation bar is loaded
    }
    
    // Apply compact nav bar if enabled and start observer
    if (config.compactNavBar) {
      scheduleTimeout(() => {
        applyCompactNavBar();
        observers.compactNavBar = startCompactNavBarObserver();
        console.log('[Mod Settings] Compact nav bar applied:', config.compactNavBar);
      }, 1000); // Delay to ensure DOM is ready
    } else {
      // Start observer even if disabled, so it can react if enabled later
      scheduleTimeout(() => {
        observers.compactNavBar = startCompactNavBarObserver();
      }, 1000);
    }
    
    // Apply custom background if enabled (loads any uploaded image from IndexedDB first)
    loadCustomBackgroundUploadCache()
      .catch((error) => console.error('[Mod Settings] Custom background cache load failed:', error))
      .then(() => applyCustomBackgroundStyle());

    if (config.useOldOutfits) applyOldOutfits();

    // Hide website footer if enabled
    if (config.removeWebsiteFooter) {
      scheduleTimeout(() => {
        hideWebsiteFooter();
      }, 1000); // Delay to ensure DOM is ready
    }

    scheduleTimeout(() => {
      applyAutoplaySessionCheckboxFeatures();
      observers.autoplaySessionCheckboxes = startAutoplaySessionCheckboxObserver();
    }, 1000);

    applyPersistentInventory();
    applyInventoryColumnsStyle();
    observers.inventoryModButtons = startInventoryModButtonsObserver();
    scheduleTimeout(() => {
      refreshModBarButtonLabels();
    }, 500);

    initHotkeys();
    
    console.log('[Mod Settings] Initialization completed');
    
    // Check if Hunt Analyzer should be opened on initialization
    scheduleTimeout(() => {
      checkAndOpenHuntAnalyzer();
    }, 500); // Small delay to ensure all mods are loaded
    setupAnalysisModCoordination();
    initState.initialized = true;
  } catch (error) {
    console.error('[Mod Settings] Initialization error:', error);
  } finally {
    initState.inProgress = false;
  }
}

// Initialize the mod immediately
initBetterUI();

// Expose config globally for other mods to access
window.betterUIConfig = config;

// =======================
// 16. Cleanup
// =======================

function cleanupBetterUI() {
  console.log('[Mod Settings] Cleanup called');
  try {
    teardownAnalysisModCoordination();
    const openModal = modSettingsModalInstance;
    if (openModal && typeof openModal.close === 'function') {
      try {
        openModal.close();
      } catch (_) { /* ignore */ }
    } else {
      teardownSettingsModal();
    }
    document.getElementById(HUNT_ANALYZER_SETTINGS_STYLE_ID)?.remove();
    closeCustomBackgroundDeleteMenu();
    stopAutoUploadMonitor();
    stopEasterEggWatcher();

    if (powerSavingRestoreDebounceTimer) {
      clearTimeout(powerSavingRestoreDebounceTimer);
      powerSavingRestoreDebounceTimer = null;
    }
    if (autoplaySessionFeaturesDebounceTimer) {
      clearTimeout(autoplaySessionFeaturesDebounceTimer);
      autoplaySessionFeaturesDebounceTimer = null;
    }
    if (powerSavingStateObserver) {
      try {
        powerSavingStateObserver.disconnect();
      } catch (_) { /* ignore */ }
      powerSavingStateObserver = null;
      powerSavingObservedButton = null;
    }
    stopPowerSavingSessionListener();
    stopPersistentPowersaverLabelTextObserver();
    cancelPendingPowerSavingOverlayRestore();

    // Cancel pending async callbacks
    const cancelIdleCallback = window.cancelIdleCallback || cancelAnimationFrame;
    if (pendingAsyncCallbacks.creatureObserver) {
      try {
        cancelIdleCallback(pendingAsyncCallbacks.creatureObserver);
        pendingAsyncCallbacks.creatureObserver = null;
        console.log('[Mod Settings] Creature observer callback cancelled');
      } catch (error) {
        console.warn('[Mod Settings] Error canceling creature observer callback:', error);
      }
    }
    if (pendingAsyncCallbacks.battleBoardObserver) {
      try {
        cancelIdleCallback(pendingAsyncCallbacks.battleBoardObserver);
        pendingAsyncCallbacks.battleBoardObserver = null;
        console.log('[Mod Settings] Battle board observer callback cancelled');
      } catch (error) {
        console.warn('[Mod Settings] Error canceling battle board observer callback:', error);
      }
    }
    
    activeTimeouts.forEach(timeoutId => {
      try {
        clearTimeout(timeoutId);
        clearInterval(timeoutId);
      } catch (error) {
        console.warn('[Mod Settings] Error clearing timeout/interval:', error);
      }
    });
    activeTimeouts.clear();
    
    if (timerState.updateThrottle) {
      clearTimeout(timerState.updateThrottle);
      timerState.updateThrottle = null;
    }
    
    stopPerfOverlay();
    observers.stamina = disconnectObserver(observers.stamina, 'Stamina');
    observers.tab =disconnectObserver(observers.tab, 'Tab');
    observers.creature = disconnectObserver(observers.creature, 'Creature container');
    observers.scrollLock = disconnectObserver(observers.scrollLock, 'Scroll lock');
    observers.compactNavBar = disconnectObserver(observers.compactNavBar, 'Compact nav bar');
    observers.autoplaySessionCheckboxes = disconnectObserver(
      observers.autoplaySessionCheckboxes,
      'Autoplay session checkboxes'
    );
    observers.inventoryModButtons = disconnectObserver(observers.inventoryModButtons, 'Inventory mod buttons');
    clearInventoryColumnsStyle();
    clearCustomBackgroundStyle();
    removeOldOutfits();
    stopPersistentInventoryObserver();
    inventoryModButtonsState.missingRetryCount.clear();
    inventoryModButtonsState.knownClasses.clear();
    stopMonsterBestiarySearchCosmeticsListener();
    // Remove the two document-wide capture 'mouseover' hover-delegation listeners +
    // per-button tooltip listeners (only config toggles removed these before, not cleanup).
    removeAdvancedStatsOnHover();
    battleBoardObserver = disconnectObserver(battleBoardObserver, 'Battle board');
    
    // Unsubscribe from board state events
    if (boardStateUnsubscribe) {
      try {
        boardStateUnsubscribe();
      } catch (error) {
        console.warn('[Mod Settings] Error unsubscribing board state listeners:', error);
      }
      boardStateUnsubscribe = null;
    }
    
    stopAutoplayRefreshMonitor();
    stopLagRefreshMonitor();
    cancelSafeReload();
    removeTitleTooltips();
    disableMuteAllGameSounds();
    unsubscribeFromMapChanges();
    removeLastMapNavButton();
    cleanupHotkeys();
    
    // Cleanup playercount — hide the <li> in place, never removeChild from the
    // React-rendered nav <ul> (see .claude/CLAUDE.md). Re-enable re-shows it.
    clearPlayerCountIntervals();
    stopPlayercountNavOrderObserver();
    const playercountBtn = document.querySelector('.playercount-header-btn');
    const playercountLi = playercountBtn && playercountBtn.closest('li');
    if (playercountLi) {
      playercountLi.style.display = 'none';
      console.log('[Mod Settings] Playercount button hidden');
    }
    
    window.BAToast?.clearMod(t('mods.betterUI.modName'));
    
    // Clean up any remaining modals
    try {
      document.querySelectorAll('[role="dialog"][data-state="open"]').forEach(modal => {
        safeRemoveElement(modal);
      });
      document.querySelectorAll('.modal-bg, .modal-overlay').forEach(el => {
        safeRemoveElement(el);
      });
      console.log('[Mod Settings] Remaining modals cleaned up');
    } catch (error) {
      console.warn('[Mod Settings] Error cleaning up modals:', error);
    }
    
    if (timerState.element && timerState.element.parentNode) {
      try {
        timerState.element.parentNode.removeChild(timerState.element);
      } catch (error) {
        console.warn('[Mod Settings] Error removing stamina timer:', error);
      }
    }
    timerState.element = null;
    
    if (uiState.settingsButton) {
      try {
        // Hide the <li> in place — never removeChild from the React-rendered nav
        // <ul> (see .claude/CLAUDE.md). createSettingsButton() re-shows it.
        const liParent = uiState.settingsButton.closest('li');
        if (liParent) liParent.style.display = 'none';
        console.log('[Mod Settings] Settings button hidden in header');
      } catch (error) {
        console.warn('[Mod Settings] Error hiding settings button:', error);
      }
    }
    uiState.settingsButton = null;
    
    try {
      removeMaxCreatures();
      
      Object.keys(COLOR_OPTIONS).forEach(color => {
        const style = document.getElementById(`max-creatures-${color}-style`);
        if (style && style.parentNode) {
          style.parentNode.removeChild(style);
        }
      });
      console.log('[Mod Settings] Max creatures styles removed');
    } catch (error) {
      console.warn('[Mod Settings] Error cleaning up max creatures:', error);
    }
    
    try {
      removeSealedCreatures();
      
      Object.keys(COLOR_OPTIONS).forEach(color => {
        const style = document.getElementById(`sealed-creatures-${color}-style`);
        if (style && style.parentNode) {
          style.parentNode.removeChild(style);
        }
      });
      console.log('[Mod Settings] Sealed creatures styles removed');
    } catch (error) {
      console.warn('[Mod Settings] Error cleaning up sealed creatures:', error);
    }
    
    try {
      removeMaxShinies();
      
      Object.keys(COLOR_OPTIONS).forEach(color => {
        const style = document.getElementById(`max-shinies-${color}-style`);
        if (style && style.parentNode) {
          style.parentNode.removeChild(style);
        }
      });
      console.log('[Mod Settings] Max shinies styles removed');
    } catch (error) {
      console.warn('[Mod Settings] Error cleaning up max shinies:', error);
    }
    
    try {
      showWebsiteFooter();
      console.log('[Mod Settings] Website footer restored');
    } catch (error) {
      console.warn('[Mod Settings] Error restoring website footer:', error);
    }
    
    // Reset header container styles
    const headerSlot = document.querySelector(SELECTORS.HEADER_SLOT);
    if (headerSlot) {
      const headerContainer = headerSlot.querySelector('div');
      if (headerContainer && headerContainer.classList.contains('flex')) {
        // Remove inline flex-wrap style to restore original behavior
        headerContainer.style.flexWrap = '';
        
        // Reset stamina button styles
        const staminaButton = headerContainer.querySelector('button[title="Stamina"]');
        if (staminaButton) {
          const staminaDiv = staminaButton.querySelector('div');
          if (staminaDiv) {
            staminaDiv.style.flexWrap = '';
            staminaDiv.style.whiteSpace = '';
            staminaDiv.style.minWidth = '';
            staminaDiv.style.flexShrink = '';
            staminaDiv.style.overflow = '';
            
            // Reset parent span styles
            const parentSpan = staminaDiv.querySelector(SELECTORS.STAMINA_PARENT_SPAN);
            if (parentSpan) {
              parentSpan.style.display = '';
              parentSpan.style.flexWrap = '';
              parentSpan.style.whiteSpace = '';
              parentSpan.style.alignItems = '';
            }
          }
        }
        
        console.log('[Mod Settings] Header container and stamina button styles reset');
      }
    }
    
    // Reset state variables
    timerState.element = null;
    timerState.lastValue = null;
    timerState.updateThrottle = null;
    timerState.lastUpdateTime = 0;
    
    // Reset UI state
    uiState.settingsButton = null;
    
    // Reset subscriptions
    subscriptions.autoplayRefreshGame = null;
    
    // Reset playercount state
    playercountState.currentPlayerCount = null;
    playercountState.lastUpdateTime = null;
    playercountState.onlineRecord = null;
    playercountState.onlineRecordFetchSucceeded = false;
    playercountState.recordToastBaselineReady = false;
    playercountState.lastRecordToastAt = 0;
    playercountState.updateInterval = null;
    playercountState.recordCheckInterval = null;
    
    // Reset global update tracking
    lastGlobalUpdate = 0;
    
    // Clean up global exposure
    if (window.betterUIConfig) {
      delete window.betterUIConfig;
      console.log('[Mod Settings] Global config reference removed');
    }
    initState.initialized = false;
    initState.inProgress = false;
    
    console.log('[Mod Settings] Cleanup completed');
  } catch (error) {
    console.error('[Mod Settings] Cleanup error:', error);
    initState.inProgress = false;
  }
}

// =======================
// Last Visited Map Functions
// =======================

function clampAscensionFloor(floor) {
  if (typeof floor !== 'number' || Number.isNaN(floor)) return 0;
  if (floor < 0) return 0;
  if (floor > 15) return 15;
  return Math.floor(floor);
}

function markReplayFloorGuard(replayConfig) {
  try {
    if (!replayConfig || typeof replayConfig !== 'object') return;
    if (!Object.prototype.hasOwnProperty.call(replayConfig, 'floor')) return;
    replayMaxFloorGuardUntil = Date.now() + REPLAY_MAX_FLOOR_GUARD_MS;
  } catch (error) {
    console.warn('[Mod Settings] Could not mark replay floor guard:', error);
  }
}

function shouldSkipMaxFloorSync(source = 'unknown') {
  if (Date.now() <= replayMaxFloorGuardUntil) {
    console.log(`[Mod Settings] Skipping max-floor sync during replay (${source})`);
    return true;
  }
  if (window.ModCoordination?.isProgrammaticNavigation()) {
    console.log(`[Mod Settings] Skipping max-floor sync during programmatic navigation (${source})`);
    return true;
  }
  return false;
}

function installReplayFloorGuardHook() {
  try {
    if (replayFloorGuardHookInstalled) return;
    replayFloorGuardHookInstalled = true;

    const wrapReplayFn = (target, key) => {
      if (!target || typeof target[key] !== 'function' || target[key].__modSettingsReplayGuardWrapped) return;
      const original = target[key];
      const wrapped = function wrappedReplayWithFloorGuard(config) {
        markReplayFloorGuard(config);
        return original.apply(this, arguments);
      };
      wrapped.__modSettingsReplayGuardWrapped = true;
      target[key] = wrapped;
    };

    wrapReplayFn(window, '$replay');
    if (window.BestiaryModAPI?.utility) {
      wrapReplayFn(window.BestiaryModAPI.utility, 'replay');
    }
  } catch (error) {
    console.warn('[Mod Settings] Could not install replay floor guard hook:', error);
  }
}

function getBestCompletedFloorForRoom(roomId) {
  try {
    if (!roomId) return 0;
    const playerRooms = globalThis.state?.player?.getSnapshot?.()?.context?.rooms;
    const roomStats = playerRooms?.[roomId];
    return clampAscensionFloor(roomStats?.floor);
  } catch (error) {
    console.error('[Mod Settings] Error reading best completed floor:', error);
    return 0;
  }
}

function applyBestCompletedFloorForRoom(roomId, source = 'unknown') {
  try {
    if (!roomId) return;
    if (shouldSkipMaxFloorSync(source)) return;

    const targetFloor = getBestCompletedFloorForRoom(roomId);
    const currentFloor = clampAscensionFloor(globalThis.state?.board?.getSnapshot?.()?.context?.floor);
    if (currentFloor === targetFloor) return;

    if (mapFloorSyncTimeoutId) {
      clearTimeout(mapFloorSyncTimeoutId);
      mapFloorSyncTimeoutId = null;
    }

    mapFloorSyncTimeoutId = setTimeout(() => {
      mapFloorSyncTimeoutId = null;
      if (shouldSkipMaxFloorSync(source)) return;
      try {
        // Native setFloor also rebuilds the floor's enemy layout (boardConfig); setState({ floor }) only changes the number.
        globalThis.state.board.send({ type: 'setFloor', floor: targetFloor });
        console.log(`[Mod Settings] Applied max floor ${targetFloor} for ${roomId} (${source})`);
      } catch (error) {
        console.error('[Mod Settings] Failed applying max floor:', error);
      }
    }, 120);
  } catch (error) {
    console.error('[Mod Settings] Error applying max floor for room:', error);
  }
}

function applyBestCompletedFloorForCurrentMap(source = 'unknown') {
  try {
    const roomId = globalThis.state?.board?.getSnapshot?.()?.context?.selectedMap?.selectedRoom?.id;
    if (!roomId) return;
    applyBestCompletedFloorForRoom(roomId, source);
  } catch (error) {
    console.error('[Mod Settings] Error applying max floor for current map:', error);
  }
}

// Load map history from localStorage
const loadLastVisitedMap = () => {
  const saved = readJSONFromStorage(LAST_MAP_STORAGE_KEY, null, {
    onError: (e) => console.error('[Mod Settings] Error loading map history:', e)
  });
  if (saved) {
    mapHistory = saved;
    console.log('[Mod Settings] Loaded map history:', mapHistory);
  }
};

// Save map to history
const saveLastVisitedMap = (roomId, roomName) => {
  try {
    // Remove this map if it already exists in history
    mapHistory = mapHistory.filter(map => map.roomId !== roomId);

    // Add to beginning of history
    mapHistory.unshift({ roomId, roomName });

    // Keep only last 5 maps to avoid excessive storage
    if (mapHistory.length > 5) {
      mapHistory = mapHistory.slice(0, 5);
    }

    localStorage.setItem(LAST_MAP_STORAGE_KEY, JSON.stringify(mapHistory));
    console.log('[Mod Settings] Saved map to history:', { roomId, roomName }, 'History:', mapHistory);
    updateLastMapButton();
  } catch (error) {
    console.error('[Mod Settings] Error saving map to history:', error);
  }
};

// Navigate to previous map in history
const navigateToLastMap = () => {
  if (!mapHistory || mapHistory.length === 0) {
    createToast({
      message: t('mods.betterUI.mapHistoryEmpty'),
      type: 'info',
      duration: 3000
    });
    return;
  }

  // Get current map
  let currentMapId = null;
  try {
    const boardContext = globalThis.state?.board?.getSnapshot()?.context;
    if (boardContext?.selectedMap?.selectedRoom?.id) {
      currentMapId = boardContext.selectedMap.selectedRoom.id;
    }
  } catch (error) {
    console.error('[Mod Settings] Error getting current map:', error);
  }

  // Find the current map's index in history
  let currentIndex = -1;
  for (let i = 0; i < mapHistory.length; i++) {
    if (mapHistory[i].roomId === currentMapId) {
      currentIndex = i;
      break;
    }
  }

  // Determine next map to navigate to
  let targetMap = null;
  if (currentIndex >= 0) {
    // Current map is in history - go to next one (wrap around)
    const nextIndex = (currentIndex + 1) % mapHistory.length;
    targetMap = mapHistory[nextIndex];
  } else {
    // Current map not in history - go to first map
    targetMap = mapHistory[0];
  }

  // If somehow we still don't have a target (shouldn't happen), use first map
  if (!targetMap) {
    targetMap = mapHistory[0];
  }

  // Don't navigate if target is the same as current (only one map in history)
  if (targetMap.roomId === currentMapId) {
    createToast({
      message: t('mods.betterUI.mapHistoryNoOther'),
      type: 'info',
      duration: 3000
    });
    return;
  }

  try {
    console.log('[Mod Settings] Navigating to previous map:', targetMap, 'Current:', currentMapId);
    isNavigatingViaButton = true; // Set flag to prevent saving this navigation
    globalThis.state.board.send({
      type: 'selectRoomById',
      roomId: targetMap.roomId
    });
    // Reset flag after a short delay to allow navigation to complete
    setTimeout(() => { isNavigatingViaButton = false; }, 1000);
  } catch (error) {
    console.error('[Mod Settings] Error navigating to previous map:', error);
    isNavigatingViaButton = false; // Reset flag on error
    createToast({
      message: t('mods.betterUI.mapHistoryNavigateFailed'),
      type: 'error',
      duration: 2000
    });
  }
};

// Update the last map button appearance
const updateLastMapButton = () => {
  if (!lastMapButton) return;

  // Get current map
  let currentMapId = null;
  try {
    const boardContext = globalThis.state?.board?.getSnapshot()?.context;
    if (boardContext?.selectedMap?.selectedRoom?.id) {
      currentMapId = boardContext.selectedMap.selectedRoom.id;
    }
  } catch (error) {
    // Ignore errors when getting current map
  }

  // Find the current map's index in history
  let currentIndex = -1;
  for (let i = 0; i < mapHistory.length; i++) {
    if (mapHistory[i].roomId === currentMapId) {
      currentIndex = i;
      break;
    }
  }

  // Determine next map to navigate to (same logic as navigateToLastMap)
  let targetMap = null;
  if (currentIndex >= 0) {
    // Current map is in history - go to next one (wrap around)
    const nextIndex = (currentIndex + 1) % mapHistory.length;
    targetMap = mapHistory[nextIndex];
  } else {
    // Current map not in history - go to first map
    targetMap = mapHistory[0];
  }

  if (targetMap && targetMap.roomId !== currentMapId) {
    // Get room name from utils if not stored
    let roomName = targetMap.roomName;
    if (!roomName) {
      const roomNames = globalThis.state?.utils?.ROOM_NAME || {};
      roomName = roomNames[targetMap.roomId] || targetMap.roomId;
    }
    lastMapButton.title = tReplace('mods.betterUI.mapHistoryReturnTo', { room: roomName });
    lastMapButton.style.opacity = '1';
  } else {
    lastMapButton.title = t('mods.betterUI.mapHistoryNoOtherShort');
    lastMapButton.style.opacity = '0.5'; // Dim the button but keep it visible
  }
};

// Add last map button to navigation bar
const addLastMapNavButton = () => {
  if (!config.showLastVisitedMapButton) {
    console.log('[Mod Settings] Last map button disabled in config');
    return;
  }

  function tryInsert() {
    const ul = getPrimaryGameNavUl();
    if (!ul) {
      setTimeout(tryInsert, 500);
      return;
    }

    // Check if button already exists
    if (ul.querySelector('.last-map-nav-btn')) {
      console.log('[Mod Settings] Last map button already exists');
      return;
    }

    const li = document.createElement('li');
    li.className = 'hover:text-whiteExp';

    const btn = document.createElement('button');
    btn.className = 'last-map-nav-btn focus-style-visible pixel-font-16 relative my-px flex items-center gap-1.5 border border-solid border-transparent px-1 py-0.5 active:frame-pressed-1 data-[selected="true"]:frame-pressed-1 hover:text-whiteExp data-[selected="true"]:text-whiteExp sm:px-2 sm:py-0.5';
    btn.setAttribute('data-selected', 'false');
    btn.innerHTML = '<div class="relative flex"><img alt="into" src="/assets/icons/into.png" width="5" height="7" class="pixelated"><img alt="into" src="/assets/icons/into.png" width="5" height="7" class="pixelated"><img alt="into" src="/assets/icons/into.png" width="5" height="7" class="pixelated"></div>';

    // Get proper tooltip text
    let tooltipText = t('mods.betterUI.mapHistoryEmptyShort');
    if (mapHistory && mapHistory.length > 0) {
      // Get current map
      let currentMapId = null;
      try {
        const boardContext = globalThis.state?.board?.getSnapshot()?.context;
        if (boardContext?.selectedMap?.selectedRoom?.id) {
          currentMapId = boardContext.selectedMap.selectedRoom.id;
        }
      } catch (error) {
        // Ignore errors
      }

      // Find the current map's index in history
      let currentIndex = -1;
      for (let i = 0; i < mapHistory.length; i++) {
        if (mapHistory[i].roomId === currentMapId) {
          currentIndex = i;
          break;
        }
      }

      // Determine next map to navigate to (same logic as navigateToLastMap)
      let targetMap = null;
      if (currentIndex >= 0) {
        // Current map is in history - go to next one (wrap around)
        const nextIndex = (currentIndex + 1) % mapHistory.length;
        targetMap = mapHistory[nextIndex];
      } else {
        // Current map not in history - go to first map
        targetMap = mapHistory[0];
      }

      if (targetMap && targetMap.roomId !== currentMapId) {
        let roomName = targetMap.roomName;
        if (!roomName) {
          const roomNames = globalThis.state?.utils?.ROOM_NAME || {};
          roomName = roomNames[targetMap.roomId] || targetMap.roomId;
        }
        tooltipText = tReplace('mods.betterUI.mapHistoryReturnTo', { room: roomName });
      } else {
        tooltipText = t('mods.betterUI.mapHistoryNoOtherShort');
      }
    }
    btn.title = tooltipText;

    btn.style.color = '#3b82f6'; // Blue color

    // Check if there are any maps in history besides current
    let hasTargetMap = false;
    if (mapHistory && mapHistory.length > 0) {
      let currentMapId = null;
      try {
        const boardContext = globalThis.state?.board?.getSnapshot()?.context;
        if (boardContext?.selectedMap?.selectedRoom?.id) {
          currentMapId = boardContext.selectedMap.selectedRoom.id;
        }
      } catch (error) {
        // Ignore errors
      }

      // Find the current map's index in history
      let currentIndex = -1;
      for (let i = 0; i < mapHistory.length; i++) {
        if (mapHistory[i].roomId === currentMapId) {
          currentIndex = i;
          break;
        }
      }

      // Determine next map to navigate to
      let targetMap = null;
      if (currentIndex >= 0) {
        const nextIndex = (currentIndex + 1) % mapHistory.length;
        targetMap = mapHistory[nextIndex];
      } else {
        targetMap = mapHistory[0];
      }

      hasTargetMap = targetMap && targetMap.roomId !== currentMapId;
    }
    btn.style.opacity = hasTargetMap ? '1' : '0.5'; // Dim if no target map available
    btn.onclick = navigateToLastMap;

    lastMapButton = btn;

    li.appendChild(btn);
    ul.appendChild(li);

    // Update button state
    updateLastMapButton();

    console.log('[Mod Settings] Last map navigation button added');
  }
  tryInsert();
};

// Remove last map button
const removeLastMapNavButton = () => {
  const existingButton = document.querySelector('.last-map-nav-btn');
  if (existingButton) {
    existingButton.parentElement?.remove();
    lastMapButton = null;
    console.log('[Mod Settings] Last map button removed');
  }
};

// Subscribe to map changes
const subscribeToMapChanges = () => {
  try {
    if (globalThis.state && globalThis.state.board) {
      if (mapChangeUnsubscribe) return;
      const handleBoardChange = (state) => {
        try {
          const boardContext = state.context;
          const selectedMap = boardContext?.selectedMap;

          if (selectedMap && selectedMap.selectedRoom) {
            const roomId = selectedMap.selectedRoom.id;
            const roomChanged = roomId && roomId !== mapFloorSyncLastRoomId;
            if (roomChanged) {
              mapFloorSyncLastRoomId = roomId;
              if (config.alwaysNavigateMaxFloor) {
                applyBestCompletedFloorForRoom(roomId, 'map-navigation');
              }
            }

            // Skip saving if we're navigating via the button
            if (isNavigatingViaButton) {
              console.log('[Mod Settings] Skipping map save - navigating via button');
            } else {
              // Get room name from utils if not in selectedRoom
              let roomName = selectedMap.selectedRoom.name;
              if (!roomName) {
                const roomNames = globalThis.state?.utils?.ROOM_NAME || {};
                roomName = roomNames[roomId] || roomId;
              }

              // Skip sewers (default map) and save any other map
              if (roomId && roomId !== 'rkswrs') {
                // Only save if it's not already the most recent in history
                if (mapHistory.length === 0 || mapHistory[0].roomId !== roomId) {
                  console.log('[Mod Settings] Saving new map:', roomId, roomName);
                  saveLastVisitedMap(roomId, roomName);
                }
              }
            }
          }
        } catch (error) {
          console.error('[Mod Settings] Error in map tracking:', error);
        }
      };

      // Subscribe using .subscribe()
      mapChangeUnsubscribe = globalThis.state.board.subscribe(handleBoardChange);
      console.log('[Mod Settings] Subscribed to map changes');
    }
  } catch (error) {
    console.error('[Mod Settings] Error subscribing to map changes:', error);
  }
};

// Unsubscribe from map changes
const unsubscribeFromMapChanges = () => {
  if (mapChangeUnsubscribe) {
    // state.board.subscribe() returns an {unsubscribe} object, not a bare function.
    unsubscribePowerSavingHandle(mapChangeUnsubscribe);
    mapChangeUnsubscribe = null;
    console.log('[Mod Settings] Unsubscribed from map changes');
  }
  mapFloorSyncLastRoomId = null;
  if (mapFloorSyncTimeoutId) {
    clearTimeout(mapFloorSyncTimeoutId);
    mapFloorSyncTimeoutId = null;
  }
};

// =======================
// Admin: room-script drift check
// =======================
// The game's room scripts (special villain rules) are minified code, so the notes in
// mapsDatabase.ROOM_SCRIPT_NOTES are hand-written. For Firebase admins, compare the live game's
// scripts with those notes (same logic as tools/check-room-scripts.mjs) at most once a day and
// report drift to the Error Log. Non-admins never run it or make the requests.
const ROOM_SCRIPT_CHECK_STORAGE_KEY = 'ba-room-script-check-last';
// Signature of the problems already alerted, so unchanged drift is not re-downloaded every day.
const ROOM_SCRIPT_CHECK_REPORTED_KEY = 'ba-room-script-check-reported';
const ROOM_SCRIPT_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const ROOM_SCRIPT_CHECK_DELAY_MS = 20000;
let roomScriptCheckTimer = null;

function downloadTextFile(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function getLoadedGameChunkUrls() {
  const urls = new Set();
  Array.from(document.scripts, (script) => script.src).forEach((src) => urls.add(src));
  try {
    performance.getEntriesByType('resource').forEach((entry) => urls.add(entry.name));
  } catch (_) { /* ignore */ }
  return [...urls].filter((url) => url && url.includes('/_next/static/chunks/') && url.endsWith('.js'));
}

// true / false once the Firebase admins API has answered, null while it cannot yet (no player name or
// the admins API not loaded).
async function getPlayerAdminStatus() {
  const name = getCurrentPlayerName();
  if (!name || typeof window.FirebaseAdminsAPI?.isPlayerAdminAsync !== 'function') return null;
  return !!(await window.FirebaseAdminsAPI.isPlayerAdminAsync(name));
}

async function isCurrentPlayerFirebaseAdmin() {
  return (await getPlayerAdminStatus()) === true;
}

// Remind Firebase admins to re-run the tools/ drift checks once the game has been redeployed since
// they last ran. database/tool-runs.js records the game build each tool last ran against (written by
// the tools themselves); the live build is Next's `__NEXT_DATA__.buildId`.
const TOOL_RUN_REMINDER_KEY = 'ba-tool-run-reminder-build';

async function runAdminToolRunReminder() {
  const toolRuns = window.toolRuns;
  const liveBuild = window.__NEXT_DATA__?.buildId;
  if (!toolRuns?.runs || !liveBuild) return;
  const stale = Object.keys(toolRuns.runs).filter((key) => toolRuns.runs[key]?.buildId !== liveBuild);
  if (stale.length === 0) return;
  if (!(await isCurrentPlayerFirebaseAdmin())) return;
  // One reminder per live build, not one per page load.
  try {
    if (localStorage.getItem(TOOL_RUN_REMINDER_KEY) === liveBuild) return;
    localStorage.setItem(TOOL_RUN_REMINDER_KEY, liveBuild);
  } catch (_) { /* storage unavailable: remind on every load */ }
  createToast({
    message: 'The game was updated since the tools last ran. Run: node tools/check-all.mjs',
    type: 'warning',
    duration: 15000
  });
}

// Hand-written name lists in database/* (event creatures, boosted-map equipment...)
// must still name things the game has. Compared with the live registries, the same ones the databases
// scan (state.utils.getMonster / getEquipment / ROOM_NAME), so nothing is downloaded. The comparison
// is mapsDatabase.diffHardcodedNames, shared with tools/check-database-names.mjs.
const NAME_LIST_CHECK_STORAGE_KEY = 'ba-name-list-check-last';
const NAME_LIST_CHECK_REPORTED_KEY = 'ba-name-list-check-reported';

/** Lists to check, read from the databases' own exposed globals. A list a database does not expose is skipped. */
function collectHardcodedNameLists() {
  const creatureDb = window.creatureDatabase;
  const equipmentDb = window.equipmentDatabase;
  const lists = [];
  const add = (source, list, kind, names) => { if (Array.isArray(names) && names.length) lists.push({ source, list, kind, names }); };
  // CYCLOPEDIA_HIDDEN_CREATURES is left to tools/check-database-names.mjs: it hides summons such as
  // Dwarf Henchman, which the game defines but getMonster() has no id for, so a registry scan cannot
  // tell them from removed creatures.
  for (const list of ['NON_SCROLL_CREATURES']) {
    add('creature-database.js', list, 'creature', creatureDb?.[list]);
  }
  for (const list of ['SHINY_ALIAS_CREATURES', 'BOSS_ALIAS_CREATURES']) {
    add('creature-database.js', `${list}.baseSpecies`, 'creature', creatureDb?.[list]?.map((entry) => entry.baseSpecies));
  }
  const boosted = Object.entries(equipmentDb?.HARDCODED_BOOSTED_MAP || {});
  add('equipment-database.js', 'HARDCODED_BOOSTED_MAP', 'equipment', boosted.map(([item]) => item));
  add('equipment-database.js', 'HARDCODED_BOOSTED_MAP maps', 'map', boosted.flatMap(([, maps]) => String(maps).split(/,\s*/).filter(Boolean)));
  return lists;
}

/** Problems found, or null while the live registries are not ready (an empty registry proves nothing). */
function findStaleDatabaseNames() {
  const mapsDb = window.mapsDatabase;
  const rooms = globalThis.state?.utils?.ROOM_NAME;
  const creatures = new Set((window.creatureDatabase?.getAllMonstersWithPortraits?.() || []).map((m) => m?.metadata?.name).filter(Boolean));
  const equipment = new Set(window.equipmentDatabase?.ALL_EQUIPMENT || []);
  if (typeof mapsDb?.diffHardcodedNames !== 'function' || !rooms || !creatures.size || !equipment.size) return null;
  const maps = new Set(Object.values(rooms));
  return mapsDb.diffHardcodedNames(collectHardcodedNameLists(), {
    hasCreature: (name) => creatures.has(name),
    hasEquipment: (name) => equipment.has(name),
    hasMap: (name) => maps.has(name),
    rooms,
    eventRooms: Object.entries(mapsDb.EVENT_TO_ROOM_MAPPING || {})
  });
}

async function runAdminNameListCheck() {
  if (!(await isCurrentPlayerFirebaseAdmin())) return;
  try {
    const last = Number(localStorage.getItem(NAME_LIST_CHECK_STORAGE_KEY)) || 0;
    if (Date.now() - last < ROOM_SCRIPT_CHECK_INTERVAL_MS) return;
  } catch (_) { /* storage unavailable: just run */ }
  const problems = findStaleDatabaseNames();
  if (!problems) return; // registries not ready: retried on the next load
  try { localStorage.setItem(NAME_LIST_CHECK_STORAGE_KEY, String(Date.now())); } catch (_) { /* ignore */ }
  if (problems.length === 0) {
    try { localStorage.removeItem(NAME_LIST_CHECK_REPORTED_KEY); } catch (_) { /* ignore */ }
    console.info('[Mod Settings] Database name check: all hardcoded names exist in the game');
    return;
  }
  const lines = problems.map((p) => `${p.kind} ${p.message}`);
  window.BestiaryLoaderErrorLog?.report(
    'Database name check',
    `${problems.length} hardcoded name(s) in database/* no longer match the game`,
    lines.join('\n')
  );
  // Toast once per distinct set of problems (the Error Log entry repeats daily).
  const signature = lines.join('|');
  try {
    if (localStorage.getItem(NAME_LIST_CHECK_REPORTED_KEY) === signature) return;
    localStorage.setItem(NAME_LIST_CHECK_REPORTED_KEY, signature);
  } catch (_) { /* storage unavailable: toast every load */ }
  createToast({
    message: `${problems.length} hardcoded name(s) in database/* no longer match the game. See the Error Log.`,
    type: 'warning',
    duration: 15000
  });
}

async function runAdminRoomScriptCheck() {
  const mapsDb = window.mapsDatabase;
  if (typeof mapsDb?.extractRoomScripts !== 'function' || typeof mapsDb?.diffRoomScripts !== 'function') return;
  if (!(await isCurrentPlayerFirebaseAdmin())) return;
  try {
    const last = Number(localStorage.getItem(ROOM_SCRIPT_CHECK_STORAGE_KEY)) || 0;
    if (Date.now() - last < ROOM_SCRIPT_CHECK_INTERVAL_MS) return;
  } catch (_) { /* storage unavailable: just run */ }

  try {
    const urls = getLoadedGameChunkUrls();
    const texts = await Promise.all(urls.map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url} -> HTTP ${response.status}`);
      return response.text();
    }));
    const sources = mapsDb.readRoomScriptSources(texts);
    const gameScripts = await mapsDb.extractRoomScripts(sources);
    const problems = mapsDb.diffRoomScripts(gameScripts);
    // Only a completed check starts the 24h wait; a failed one is retried on the next load.
    try { localStorage.setItem(ROOM_SCRIPT_CHECK_STORAGE_KEY, String(Date.now())); } catch (_) { /* ignore */ }
    if (problems.length === 0) {
      try { localStorage.removeItem(ROOM_SCRIPT_CHECK_REPORTED_KEY); } catch (_) { /* ignore */ }
      console.info('[Mod Settings] Room script check: all notes up to date');
      return;
    }
    window.BestiaryLoaderErrorLog?.report(
      'Room script check',
      `${problems.length} game room script(s) need their ROOM_SCRIPT_NOTES reviewed`,
      problems.map((p) => `${p.kind} ${p.message}`).join('\n')
    );

    // Toast + .txt report once per distinct set of problems (the Error Log entry repeats daily).
    const signature = mapsDb.roomScriptProblemsSignature(problems);
    let alreadyAlerted = false;
    try { alreadyAlerted = localStorage.getItem(ROOM_SCRIPT_CHECK_REPORTED_KEY) === signature; } catch (_) { /* ignore */ }
    if (alreadyAlerted) return;
    try { localStorage.setItem(ROOM_SCRIPT_CHECK_REPORTED_KEY, signature); } catch (_) { /* ignore */ }
    let downloaded = false;
    try {
      downloadTextFile(
        `room-script-report-${new Date().toISOString().slice(0, 10)}.txt`,
        mapsDb.buildRoomScriptReport(problems, sources, gameScripts)
      );
      downloaded = true;
    } catch (error) {
      console.warn('[Mod Settings] Room script report download failed:', error);
    }
    createToast({
      message: downloaded
        ? `${problems.length} room script(s) changed in the game. Report downloaded: paste it to Claude.`
        : `${problems.length} room script(s) changed in the game. See the Error Log in the popup.`,
      type: 'warning',
      duration: 15000
    });
  } catch (error) {
    console.warn('[Mod Settings] Room script check failed:', error);
  }
}

function scheduleAdminRoomScriptCheck() {
  if (roomScriptCheckTimer) return;
  roomScriptCheckTimer = setTimeout(() => {
    roomScriptCheckTimer = null;
    runAdminRoomScriptCheck();
    runAdminToolRunReminder().catch((error) => console.warn('[Mod Settings] Tool run reminder failed:', error));
    runAdminNameListCheck().catch((error) => console.warn('[Mod Settings] Database name check failed:', error));
  }, ROOM_SCRIPT_CHECK_DELAY_MS);
}

// Tell players when a newer SuperMod Loader version exists. One toast per day until they update, because the
// stores can lag behind GitHub main (review delay); clicking it opens the extension popup (or the store page
// when the browser refuses).
const EXT_UPDATE_TOAST_KEY = 'ba-ext-update-toasted';
// Re-check for tabs left open. Keep this longer than the cache in background.js (30 minutes), or a re-check can
// land just inside it and get the old answer.
const EXT_UPDATE_RECHECK_MS = 60 * 60 * 1000;
let extUpdateCheckTimer = null;

async function runExtensionUpdateCheck() {
  const util = window.BestiaryModAPI?.util;
  if (typeof util?.checkExtensionUpdate !== 'function') return;
  const { latest, newer } = await util.checkExtensionUpdate();
  if (!newer) return;
  try {
    const toasted = `${latest}|${new Date().toDateString()}`;
    if (localStorage.getItem(EXT_UPDATE_TOAST_KEY) === toasted) return;
    localStorage.setItem(EXT_UPDATE_TOAST_KEY, toasted);
  } catch (_) { /* storage unavailable: toast on every check */ }
  window.BAToast?.show({
    mod: t('mods.betterUI.modName'),
    message: tReplace('mods.betterUI.extensionUpdateToast', { version: latest }),
    type: 'info',
    duration: 15000,
    onClick: () => {
      util.openExtensionPopup().catch((error) => console.warn('[Mod Settings] Could not open the extension:', error));
    }
  });
}

function startExtensionUpdateChecks() {
  if (extUpdateCheckTimer) return;
  const check = () => {
    runExtensionUpdateCheck().catch((error) => console.warn('[Mod Settings] Extension update check failed:', error));
  };
  extUpdateCheckTimer = setInterval(check, EXT_UPDATE_RECHECK_MS);
  check();
}

function cancelExtensionUpdateCheck() {
  if (extUpdateCheckTimer) {
    clearInterval(extUpdateCheckTimer);
    extUpdateCheckTimer = null;
  }
}

function cancelAdminRoomScriptCheck() {
  if (roomScriptCheckTimer) {
    clearTimeout(roomScriptCheckTimer);
    roomScriptCheckTimer = null;
  }
}

// =======================
// 18. Exports & Lifecycle Management
// =======================

// Proper exports following mod development guide
exports = {
  init: function() {
    try {
      initBetterUI();
      startModRateSampling();
      window.BestiaryRunsSite = runsSiteApi;
      runsSiteRefreshAdmin();
      scheduleAdminRoomScriptCheck();
      startExtensionUpdateChecks();
      return true;
    } catch (error) {
      console.error('[Mod Settings] Initialization error:', error);
      return false;
    }
  },
  
  cleanup: function() {
    try {
      cancelAdminRoomScriptCheck();
      cancelExtensionUpdateCheck();
      stopModRateSampling();
      if (window.BestiaryRunsSite === runsSiteApi) delete window.BestiaryRunsSite;
      cleanupBetterUI();
      try { if (window.__baRestorePreimportBackup === restorePreimportBackup) delete window.__baRestorePreimportBackup; } catch (_) {}
      return true;
    } catch (error) {
      console.error('[Mod Settings] Cleanup error:', error);
      return false;
    }
  },
  
  updateConfig: function(newConfig) {
    try {
      Object.assign(config, newConfig);
      return true;
    } catch (error) {
      console.error('[Mod Settings] Config update error:', error);
      return false;
    }
  }
};

// Auto-initialize if running in mod context
if (typeof context !== 'undefined' && context.api) {
  exports.init();
}
