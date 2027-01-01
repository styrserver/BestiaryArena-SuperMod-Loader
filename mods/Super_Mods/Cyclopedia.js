/**
 * Cyclopedia — in-game encyclopedia mod for Bestiary Arena.
 *
 * Required globals: creatureDatabase, mapsDatabase, equipmentDatabase,
 *   inventoryDatabase, context.api.ui.components
 *
 * Lifecycle: exports.init() → open/close modal (activeModalLifetime) → exports.cleanup()
 * Preserved across modal close: the data caches in cyclopediaState.cache (each entry has its own age limit)
 *
 * Kept fallbacks (intentional):
 *   - buildCyclopediaMonsterNameMap empty Map if creatureDatabase not hydrated yet
 *   - getYourRoomsForCyclopediaSeason bootstrap before profile cache on first paint
 *   - Better Bestiary cross-mod contracts (window.BetterBestiary.isOpen, simulateEscapePresses)
 *
 * RANKINGS API (CONFIG.RANKINGS_API_URL; read-only, PostgreSQL-backed, used by the Rankings tab)
 *   Base URL: https://bestiary-arena-ranking.vercel.app  (NOT bestiaryarena.com — that is the game server, /api/trpc only)
 *   Auth: none. Methods: GET, OPTIONS only. CORS origin from API_CORS_ORIGIN env (default *).
 *   Override in browser: localStorage.setItem('cyclopedia_rankings_api_url', 'https://<host>/api/v1/rankings')
 *
 *   GET /api/v1/rankings — leaderboard for one season
 *     season     default 2; 0 = lifetime / all-time. For season > 0 players come from lifetime stats; per-season
 *                rankPoints/ticks/floors are used when a player_stats row exists, else lifetime values fall back.
 *     qualified  default true = only players who completed every ladder map (mapsRequired, currently 82; ~80 rows).
 *                qualified=false = everyone with synced stats (~600+).
 *     limit      1–5000; omitted = all matching rows.      offset  default 0; `rank` = offset + index.
 *     sort       level (default) | name | rankPoints | timeSum | floors | successfulRuns | dailySeashell |
 *                huntingTasks | raids | perfectCreatures | bisEquipment | allCards
 *     order      desc (default) | asc.      search  case-insensitive username substring (`name` alias).
 *     200 → { total, limit|null, offset, rankings: [{ rank, name, level, successfulRuns, rankPoints, timeSum, floors,
 *             dailySeashell, huntingTasks, raids, perfectCreatures, bisEquipment, allCards }], timestamp }
 *     Default sort level desc, then name asc. Cache-Control: public, s-maxage=300, stale-while-revalidate=600.
 *     Errors: 400 {error:"Invalid season|limit|offset|sort|order"}, 405 Method not allowed, 500 {error}.
 *
 *   GET /api/v1/maps — every ROOMS room with victory totals, sorted by totalCount desc
 *     200 → { mapsRequired, maps: [{ roomId, name|null, ladder, raid, players (>=1 victory), totalCount }], timestamp }
 *
 *   GET /api/v1/maps/rankings — per-map leaderboard (only players with count > 0).
 *     No ?room = every room's #1 in one call ({ rooms:[{ roomId, total, rankings }] }); ?top=N (max 25) per room.
 *     room (required, `roomId` alias; e.g. kof), limit default 100 (1–5000), offset, search,
 *     sort count (default) | name | rankPoints | ticks | floor, order desc (default) | asc.
 *     200 → { room: {roomId,name,ladder,raid}, total, limit, offset,
 *             rankings: [{ rank, name, count, rankPoints, floor, ticks, rankTicks, floorTicks }], timestamp }
 *     rankPoints/floor/ticks/rankTicks/floorTicks = player's personal bests on that room (same as profile `rooms`).
 *     Refreshed with each profile sync (every 6h). Errors: 400 Invalid room|limit|offset|sort|order.
 *
 *   GET /api/v1/health — 200 { ok, playerCount, qualifiedCount, mapsRequired, lifetimeStatsCount (season=0 rows),
 *     lastSyncAt|null }; 503 { ok:false, error:"Database unavailable" }.
 *
 *   Server env (Vercel): DATABASE_URL (required, PostgreSQL), API_CORS_ORIGIN (optional).
 *
 * SECTION INDEX (incremental refactor — line numbers shift as code moves):
 *   1. Configuration & Constants
 *   2. Formatting & Small UI Helpers (FormatUtils, debounce, profile HTML, search bar)
 *   3. Global State & Configuration
 *   4. Lifecycle Managers
 *   5. Creature & Equipment Resolution
 *   5b. Cyclopedia API
 *   5c. Characters Tab Caching Utilities
 *   6. Home Search (CyclopediaHomeSearch)
 *   7. DOM/CSS Injection & Entry Points
 *   8. Layout Utilities & Modal Shell
 *   9. Shared Render Components (incl. createStartPage)
 *  10. Tab Implementations (10b–10f)
 *  11. Modal Orchestration & Teardown
 *  12. Exports & Lifecycle Management
 */
// =======================
// 1. Configuration
// =======================
'use strict';

function formatFloorsClearedReplayComment(uniqueFloors, floorSeeds) {
  const seeds = floorSeeds && typeof floorSeeds === 'object' ? floorSeeds : {};
  return `Floors cleared with this setup: ${uniqueFloors.map((floor) => {
    const pct = 100 + Number(floor) * 20;
    const raw = seeds[floor] ?? seeds[String(floor)];
    const sn = Number(raw);
    return Number.isFinite(sn) ? `${pct}% (${sn})` : `${pct}%`;
  }).join(', ')}`;
}

/** Drops the "12% " or "<1% " prefix that Tier / Usage sort modes add to a list row label. */
function stripCyclopediaPercentPrefix(label) {
  return String(label ?? '').trim().replace(/^<?\d+%\s+/, '');
}

/** Ids of the style sheets added to the page; `cleanupCyclopedia` removes them. */
const cyclopediaStyleIds = new Set();
function injectCyclopediaStyle(styleId, cssText) {
  cyclopediaStyleIds.add(styleId);
  if (document.getElementById(styleId)) return;
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = cssText;
  document.head.appendChild(style);
}

function buildLocalRunReplayFields(run) {
  const fields = {};
  fields.floor = (run.floor !== undefined && run.floor !== null) ? run.floor : 0;
  const replayTimestamp = Number(run?.timestamp);
  fields.timestamp = Number.isFinite(replayTimestamp) && replayTimestamp > 0 ? replayTimestamp : Date.now();

  const snap = globalThis.state?.player?.getSnapshot?.();
  const ctx = snap?.context;
  const replayCredits = (
    (typeof run.credits === 'string' && run.credits.trim())
    || (typeof run.player === 'string' && run.player.trim() && !/^you$/i.test(run.player.trim()) && run.player.trim())
    || (typeof run.userName === 'string' && run.userName.trim())
    || (typeof ctx?.playerName === 'string' && ctx.playerName.trim())
    || (typeof ctx?.name === 'string' && ctx.name.trim())
  );
  if (replayCredits) fields.credits = replayCredits;

  if (typeof run.comments === 'string' && run.comments.trim()) {
    fields.comments = run.comments.trim();
  } else {
    const floorHistoryValues = Array.isArray(run?.floorHistory) ? run.floorHistory : [];
    const normalizedFloors = floorHistoryValues
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value) && value > 0);
    const runFloorValue = Number(run?.floor);
    if (Number.isFinite(runFloorValue) && runFloorValue > 0) {
      normalizedFloors.push(runFloorValue);
    }
    const uniqueFloors = Array.from(new Set(normalizedFloors)).sort((a, b) => a - b);
    if (uniqueFloors.length > 1) {
      fields.comments = formatFloorsClearedReplayComment(uniqueFloors, run.floorSeeds);
    }
  }

  if (run.setup?.pieces?.length > 0) {
    fields.board = run.setup.pieces.map((piece) => {
      const boardPiece = {
        tile: piece.tile,
        monster: {
          name: piece.monsterName || piece.monsterId || 'unknown monster',
          level: piece.level || 1,
          hp: piece.monsterStats?.hp || 20,
          ad: piece.monsterStats?.ad || 20,
          ap: piece.monsterStats?.ap || 20,
          armor: piece.monsterStats?.armor || 20,
          magicResist: piece.monsterStats?.magicResist || 20
        }
      };
      if (piece.equipmentName || piece.equipId) {
        boardPiece.equipment = {
          name: piece.equipmentName || piece.equipId || 'unknown equipment',
          stat: piece.equipmentStat || 'ap',
          tier: piece.equipmentTier || 5
        };
      }
      return boardPiece;
    });
  }

  return fields;
}

const START_PAGE_CONFIG = {
  API_TIMEOUT: 10000,
  PROFILE_COLUMN_MIN_WIDTH: '250px',
  PROFILE_COLUMN_MAX_WIDTH: '330px',
  SEARCH_COLUMN_MIN_WIDTH: '150px',
  API_BASE_URL: 'https://bestiaryarena.com/api/trpc/serverSide.profilePageData',
  PROFILE_PAGE_URL: 'https://bestiaryarena.com/profile/',
  RANKINGS_API_URL: 'https://bestiary-arena-ranking.vercel.app/api/v1/rankings',
  RANKINGS_PAGE_SIZE: 50,
  RANKINGS_PREFETCH_LIMIT: 500
};
const inventoryTooltips = (typeof window !== 'undefined' && window.inventoryTooltips) || {};
const inventoryDatabase = (typeof window !== 'undefined' && window.inventoryDatabase) || {};

// Layout dimensions and spacing constants
const LAYOUT_CONSTANTS = {
  LEFT_COLUMN_MIN_WIDTH: '200px',
  LEFT_COLUMN_MAX_WIDTH: '220px',
  MODAL_WIDTH: 1000,
  MODAL_HEIGHT: 750,
  MODAL_VIEWPORT_PADDING: 16,
  MODAL_MIN_WIDTH: 280,
  MODAL_MIN_HEIGHT: 360
};

const CYCLOPEDIA_DETAIL_COLUMN_STYLE = { padding: '0', margin: '0', height: '100%', overflow: 'hidden', boxSizing: 'border-box', minHeight: '0' };
const CYCLOPEDIA_LIST_COLUMN_STYLE = {
  padding: '0', margin: '0', height: '100%', display: 'flex', flexDirection: 'column',
  boxSizing: 'border-box', overflowX: 'hidden', overflowY: 'hidden', minHeight: '0'
};

/** Shared two-column tab shell: fixed left list + flexible right detail (Bestiary pattern). */
const CYCLOPEDIA_TAB_LAYOUT = {
  container: {
    display: 'flex',
    flexDirection: 'row',
    width: '100%',
    height: '100%',
    minWidth: '0',
    minHeight: '0',
    alignItems: 'stretch',
    justifyContent: 'flex-start',
    gap: '2px',
    overflow: 'hidden',
    boxSizing: 'border-box',
    flex: '1 1 auto'
  },
  leftCol: {
    flex: '1 1 200px',
    minWidth: LAYOUT_CONSTANTS.LEFT_COLUMN_MIN_WIDTH,
    maxWidth: LAYOUT_CONSTANTS.LEFT_COLUMN_MAX_WIDTH,
    ...CYCLOPEDIA_LIST_COLUMN_STYLE
  },
  /** Home tab profile column: grows from 250px up to 300px before search column takes space. */
  startPageLeftCol: {
    width: START_PAGE_CONFIG.PROFILE_COLUMN_MIN_WIDTH,
    minWidth: START_PAGE_CONFIG.PROFILE_COLUMN_MIN_WIDTH,
    maxWidth: START_PAGE_CONFIG.PROFILE_COLUMN_MAX_WIDTH,
    flex: `1 0 ${START_PAGE_CONFIG.PROFILE_COLUMN_MIN_WIDTH}`,
    ...CYCLOPEDIA_LIST_COLUMN_STYLE
  },
  /** Home tab search column: fills remaining space but never below 150px. */
  startPageRightCol: {
    flex: '1 1 0',
    minWidth: START_PAGE_CONFIG.SEARCH_COLUMN_MIN_WIDTH,
    ...CYCLOPEDIA_DETAIL_COLUMN_STYLE
  },
  rightCol: {
    flex: '1 1 0',
    minWidth: '0',
    ...CYCLOPEDIA_DETAIL_COLUMN_STYLE
  },
  box: {
    flex: '1 1 0',
    minHeight: '0'
  }
};

// Color scheme constants for UI theming
/**
 * The game's own palette (its `text-<name>` colours), the fallback for `gameColor`. Values read from the game's palette table; `gameColor` prefers
 * the live colour of the game's `text-<name>` class, so a game update that changes one is followed.
 */
const GAME_PALETTE = {
  whiteBrightest: '#f4f4f4', whiteHighlight: '#dfdfdf', whiteRegular: '#c0c0c0', whiteDark: '#909090', whiteDarker: '#808080',
  villain: '#ff6666', ally: '#60c060', valid: '#60c060', warning: '#ff6666', invalid: '#ff6666', quote: '#909090'
};
const gameColorCache = new Map();
/** A game palette colour by name: its live `text-<name>` colour if the game's stylesheet defines the class, else the palette value above. */
function gameColor(name) {
  if (gameColorCache.has(name)) return gameColorCache.get(name);
  let value = GAME_PALETTE[name];
  try {
    const host = document.body || document.documentElement;
    if (host) {
      const read = (cls) => {
        const probe = document.createElement('span');
        probe.className = cls;
        probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;';
        host.appendChild(probe);
        const color = getComputedStyle(probe).color;
        probe.remove();
        return color;
      };
      const live = read(`text-${name}`);
      // an unknown class inherits the page colour: only a colour that differs from that is the game's
      if (live && live !== read('text-ba-no-such-colour')) {
        const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(live);
        if (m) value = `#${[m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('')}`;
      }
    }
  } catch { /* keep the palette value */ }
  if (value) gameColorCache.set(name, value);
  return value;
}

const COLOR_CONSTANTS = {
  PRIMARY: '#ffe066',
  TEXT: '#fff',
  ERROR: gameColor('villain'),
  WARNING: gameColor('whiteDark'),
  PERFECT: '#FFD700',
  MAX_AWAKENED: '#D8B4FF',
  HUNDO: '#A4D8FF',
  AWAKENED: '#FFB347',
  UNOWNED: gameColor('whiteDarker'),
  HOVER: gameColor('whiteDark')
};

// pixel-font classes for in-modal game panels; Trebuchet lives in cyclopedia-box/subnav injected CSS
const FONT_CONSTANTS = {
  SIZES: { TITLE: 'pixel-font-16', SMALL: 'pixel-font-14' }
};

/** Dense list-row text rhythm shared by the Location / Found in rows. */
const CYCLOPEDIA_ROW_TEXT_STYLE = {
  lineHeight: '1',
  letterSpacing: '.0625rem',
  wordSpacing: '-.1875rem'
};

/** Column frame: the game's inset panel. Where columns are nested, only the innermost ones show it (CYCLOPEDIA_NATIVE_CSS). */
const CYCLOPEDIA_COL_CLASS = `cyclopedia-col ${window.BAPanelStyle.classes.inset}`;
/** Standard Cyclopedia column/box header; its look is in CYCLOPEDIA_NATIVE_CSS. */
const CYCLOPEDIA_WIDGET_TITLE_CLASS = 'cyclopedia-title pixel-font-16 text-whiteBrightest';

/** Header with narrow toggle buttons to the right of its title (Creatures, creature name, Ability). */
function createCyclopediaTitleRow(...children) {
  const row = document.createElement('div');
  row.className = 'cyclopedia-title-row';
  row.append(...children);
  return row;
}

/** Icon button for a title row. */
function createCyclopediaTitleToggle(iconSrc, label, iconExtraStyle = '') {
  const button = document.createElement('button');
  button.type = 'button';
  button.title = label;
  const img = document.createElement('img');
  img.src = iconSrc;
  img.alt = label;
  img.className = 'pixelated';
  img.style.cssText = iconExtraStyle;
  button.appendChild(img);
  setCyclopediaToggleActive(button, false);
  return button;
}

/** Green "active" look shared by the title-bar toggle buttons. */
function setCyclopediaToggleActive(button, active) {
  const { button: normal, buttonPrimary } = window.BAPanelStyle.classes;
  button.setAttribute('aria-pressed', String(active));
  button.className = `cyclopedia-title-toggle ${active ? buttonPrimary : normal}`;
  button.setAttribute('aria-pressed', String(!!active));
}

const CYCLOPEDIA_OLD_SPRITES_CLASS = 'cyclopedia-old-sprites';
const CYCLOPEDIA_OLD_SPRITES_STYLE_ID = 'cyclopedia-old-sprites-style';

/** Injects the game's old-outfit CSS, scoped to `.cyclopedia-old-sprites` (doubled to outrank `[data-shiny=true]`). */
function ensureCyclopediaOldSpritesStyle() {
  if (document.getElementById(CYCLOPEDIA_OLD_SPRITES_STYLE_ID)) return;
  const scope = `.${CYCLOPEDIA_OLD_SPRITES_CLASS}.${CYCLOPEDIA_OLD_SPRITES_CLASS}`;
  const cssText = window.creatureDatabase?.buildOldOutfitsCss?.(scope);
  if (!cssText) return;
  const style = document.createElement('style');
  style.id = CYCLOPEDIA_OLD_SPRITES_STYLE_ID;
  style.textContent = cssText;
  document.head.appendChild(style);
}

function createCyclopediaWidgetTitle(text, extraStyle = {}) {
  const titleEl = document.createElement('h2');
  titleEl.className = CYCLOPEDIA_WIDGET_TITLE_CLASS;
  Object.assign(titleEl.style, extraStyle);
  if (text != null && text !== '') titleEl.textContent = text;
  return titleEl;
}

/**
 * Text of the window in the game language: `mods.cyclopedia.<key>` from the locale files, `{name}` filled in from `params`.
 * Call it while drawing: the locale files are not loaded yet when this file runs. Names used to find or compare things
 * (boxes, lists, regions, item groups) stay English inside; see getCyclopediaListText.
 */
function ui(key, params = null) {
  return api.i18n.t(`mods.cyclopedia.${key}`, params);
}

const CYCLOPEDIA_LIST_TEXTS = {
  Categories: () => ui('lists.categories'),
  Characters: () => ui('tabs.characters'),
  Creatures: () => api.i18n.t('common.creatures'),
  Equipment: () => api.i18n.t('common.equipment'),
  Leaderboards: () => ui('lists.leaderboards'),
  Maps: () => ui('tabs.maps'),
  'Player Information': () => ui('playerInformation'),
  Rankings: () => ui('rankings'),
  Regions: () => ui('lists.regions'),
  Summary: () => api.i18n.t('common.summary'),
  Unobtainable: () => ui('unobtainable')
};

/** What a list box or a row of it shows for its internal (English) name. */
function getCyclopediaListText(name) {
  return CYCLOPEDIA_LIST_TEXTS[name]?.() ?? localizeCyclopediaItemText(name);
}

/** An item, group or category name, or an item text, of inventory-database.js in the game language. */
function localizeCyclopediaItemText(text) {
  return inventoryDatabase.localize(text);
}

/** A chance between 0 and 1 as a percentage in the game's number format. */
function formatCyclopediaChance(chance, decimals) {
  return `${api.i18n.formatNumber(chance * 100, decimals)}%`;
}

// Configuration constants - inventory data now imported from inventory-database.js
const INVENTORY_CONFIG = inventoryDatabase;
const CURRENCY_CONFIG = {};

// Level / gene thresholds of the creature tiers: Perfect (level 50), Hundo and Shiny (level 99), 100 total genes.
const CYCLOPEDIA_CAPS = { perfectLevel: 50, maxLevel: 99, maxGenes: 100 };

const creatureDbRef = (typeof window !== 'undefined' && window.creatureDatabase) || {};
const mapsDbRef = (typeof globalThis !== 'undefined' && globalThis.mapsDatabase) || {};
const itemKeyGroups = inventoryDatabase.itemKeyGroups || {};

const MONSTER_STATS_CONFIG = creatureDbRef.MONSTER_STAT_DISPLAY_CONFIG || [];
const HIDE_FROM_CYCLOPEDIA = creatureDbRef.CYCLOPEDIA_HIDDEN_CREATURES || [];

/**
 * Removes the lore quote (`blockquote` plus its leading separator) from an ability tooltip, but
 * only while other ability text remains. A creature whose tooltip is only a quote (e.g.
 * Orshabaal) keeps it, so the Ability box is never left empty.
 */
function removeLoreBlocksKeepingOnlyContent(root) {
  const loreBlocks = root.querySelectorAll('blockquote');
  if (!loreBlocks.length) return;
  const rest = root.cloneNode(true);
  rest.querySelectorAll('blockquote').forEach((block) => block.remove());
  if (!rest.textContent.trim()) return;
  loreBlocks.forEach((loreBlock) => {
    const previous = loreBlock.previousElementSibling;
    if (previous && previous.classList && previous.classList.contains('separator')) {
      previous.remove();
    }
    loreBlock.remove();
  });
}

function getCyclopediaUnobtainableCreatures() {
  return (window.creatureDatabase?.UNOBTAINABLE_CREATURES || [])
    .filter(name => !HIDE_FROM_CYCLOPEDIA.includes(name));
}

function isCyclopediaCreatureUnobtainable(creatureName) {
  const lower = String(creatureName || '').toLowerCase();
  return getCyclopediaUnobtainableCreatures().some((name) => name.toLowerCase() === lower);
}

function getCyclopediaObtainableCreatures() {
  return (window.creatureDatabase?.ALL_CREATURES || [])
    .filter(name => !HIDE_FROM_CYCLOPEDIA.includes(name));
}

/** Obtainable species + Cyclopedia-only entries (e.g. Albino Gazer = shiny Mystic Gazer). */
function getCyclopediaAllCreatures() {
  const db = window.creatureDatabase;
  if (typeof db?.getCyclopediaCreatureNames === 'function') {
    return db.getCyclopediaCreatureNames(db.ALL_CREATURES);
  }
  const base = (db?.ALL_CREATURES?.length ? db.ALL_CREATURES : getCyclopediaObtainableCreatures())
    .filter((name) => !HIDE_FROM_CYCLOPEDIA.includes(name));
  const extra = db?.CYCLOPEDIA_EXTRA_CREATURES ?? [];
  return [...new Set([...base, ...extra])].sort((a, b) => a.localeCompare(b));
}

const CYCLOPEDIA_GAZERS_CATEGORY = 'Gazers';
const CYCLOPEDIA_STORE_CATEGORY = 'Store';

function isCyclopediaGazerCreatureName(creatureName) {
  const db = window.creatureDatabase;
  if (typeof db?.isGazerCreatureName === 'function') {
    return db.isGazerCreatureName(creatureName);
  }
  return false;
}

function isCyclopediaCreatureAwakenable(creatureName) {
  const db = window.creatureDatabase;
  if (typeof db?.isCreatureAwakenableName === 'function') {
    return db.isCreatureAwakenableName(creatureName);
  }
  return false;
}

/** Gazer species shown in the Inventory tab (not Bestiary). */
function getCyclopediaGazerNames() {
  const db = window.creatureDatabase;
  if (typeof db?.getGazerCreatureNames === 'function') {
    return db.getGazerCreatureNames(db.ALL_CREATURES);
  }
  return getCyclopediaAllCreatures().filter((name) => isCyclopediaGazerCreatureName(name));
}

/** Bestiary tab creature list (excludes gazers). */
function getCyclopediaBestiaryCreatures() {
  return getCyclopediaAllCreatures().filter((name) => !isCyclopediaGazerCreatureName(name));
}

function getCyclopediaInventoryCategories() {
  const categories = { ...(INVENTORY_CONFIG?.categories || {}) };
  categories[CYCLOPEDIA_GAZERS_CATEGORY] = getCyclopediaGazerNames();
  return categories;
}

function cyclopediaResolveCreatureQuery(creatureName) {
  const db = window.creatureDatabase;
  if (typeof db?.resolveCreatureDisplay === 'function') {
    return db.resolveCreatureDisplay(creatureName);
  }
  return {
    displayName: creatureName,
    gameId: null,
    baseSpecies: creatureName,
    forceShiny: false,
    shinyOnly: false,
    nonShinyOnly: false
  };
}

const HARDCODED_BOOSTED_MAP = window.equipmentDatabase?.HARDCODED_BOOSTED_MAP || {};

/** Full equipment catalog (filled by equipment-database.js after game state is ready). */
function getCyclopediaAllEquipmentNames() {
  const db = window.equipmentDatabase;
  if (Array.isArray(db?.ALL_EQUIPMENT) && db.ALL_EQUIPMENT.length > 0) {
    return db.ALL_EQUIPMENT;
  }
  return [];
}

/** Resolve equipment display name → game id (BestiaryModAPI → equipmentDatabase). */
function resolveCyclopediaEquipmentGameId(equipmentName) {
  if (!equipmentName) return null;
  const key = String(equipmentName).trim().toLowerCase();
  if (!key) return null;
  const fromApi = window.BestiaryModAPI?.utility?.maps?.equipmentNamesToGameIds?.get?.(key);
  if (fromApi != null) return fromApi;
  const fromDb = window.equipmentDatabase?.getEquipmentNameMap?.()?.get?.(key);
  if (fromDb?.gameId != null) return fromDb.gameId;
  return null;
}

const GAME_KEYS = {
  CURRENCY: itemKeyGroups.currency || [],
  UPGRADE: itemKeyGroups.upgrade || [],
  COIN_PACK: itemKeyGroups.coinPack || []
};

const NavigationHandler = {
  /** Selects the room in the game and closes the Cyclopedia, which would cover it. */
  navigateToMapByRoomId(roomId) {
    if (!globalThis.state?.board || !roomId) return;
    globalThis.state.board.send({ type: 'selectRoomById', roomId });
    closeCyclopediaModal();
  },

  navigateToProfile(playerName) {
    window.open(`https://bestiaryarena.com/profile/${encodeURIComponent(playerName)}`, '_blank');
  }
};

function cyclopediaGetRegionDisplayName(regionId) {
  if (typeof mapsDbRef.getRegionDisplayName === 'function') {
    return mapsDbRef.getRegionDisplayName(regionId);
  }
  const raw = String(regionId ?? '').trim();
  if (!raw) return 'Unknown Region';
  return raw.replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase());
}

function getCyclopediaRegionsList() {
  const stateRegions = globalThis.state?.utils?.REGIONS;
  const ordered = mapsDbRef.getRegionsInOrder?.();
  if (Array.isArray(ordered) && ordered.length > 0 && Array.isArray(stateRegions)) {
    const byId = new Map(stateRegions.map((region) => [region.id, region]));
    const result = [];
    for (const entry of ordered) {
      const full = byId.get(entry.id);
      if (full) result.push(full);
    }
    for (const region of stateRegions) {
      if (!result.some((r) => r.id === region.id)) result.push(region);
    }
    return result;
  }
  return Array.isArray(stateRegions) ? stateRegions : [];
}

function getCyclopediaRegionIds() {
  return getCyclopediaRegionsList()
    .map((region) => region?.id)
    .filter(Boolean);
}

function findCyclopediaRegionById(regionId) {
  if (!regionId) return null;
  return getCyclopediaRegionsList().find((region) => region.id === regionId) || null;
}

/**
 * Region display name for a saved run: the name RunTracker already stored, else the region that
 * owns the map, else whatever region the board currently has selected.
 */
function resolveRunRegionName(run, mapId) {
  if (run.regionName) return run.regionName;
  try {
    const foundRegion = findCyclopediaRegionByMapId(mapId);
    if (foundRegion) return cyclopediaGetRegionDisplayName(foundRegion.id);
    const selectedRegion = globalThis.state?.board?.getSnapshot()?.context?.selectedMap?.selectedRegion;
    if (selectedRegion?.name) return selectedRegion.name;
    if (selectedRegion?.id) return cyclopediaGetRegionDisplayName(selectedRegion.id);
  } catch (e) {
    console.warn('[Cyclopedia] Error getting region from game state:', e);
  }
  return 'Unknown Region';
}

function findCyclopediaRegionByMapId(mapId) {
  if (!mapId) return null;
  const regions = getCyclopediaRegionsList();
  for (const region of regions) {
    if (region.rooms?.some((room) => room.id === mapId)) {
      return region;
    }
  }
  return null;
}

// Multi-floor rooms (type: 'multi', e.g. The Annihilator Quest "edanni") aren't listed in
// any region's room array, but room ids share a 2-letter region prefix ("rk" Rookgaard,
// "cr" Carlin, "ed" Edron) — infer the region from the siblings that share it.
function findCyclopediaRegionByRoomIdPrefix(mapId) {
  if (typeof mapId !== 'string' || mapId.length < 3) return null;
  const prefix = mapId.slice(0, 2);
  let best = null;
  let bestCount = 0;
  for (const region of getCyclopediaRegionsList()) {
    const count = region.rooms?.filter((room) => typeof room?.id === 'string' && room.id.startsWith(prefix)).length || 0;
    if (count > bestCount) {
      best = region;
      bestCount = count;
    }
  }
  return best;
}

function getCyclopediaMapsInRegion(regionId) {
  const region = findCyclopediaRegionById(regionId);
  if (!region?.rooms) return [];
  const roomNames = globalThis.state?.utils?.ROOM_NAME || {};
  return region.rooms.map((room) => ({
    id: room.id,
    name: roomNames[room.id] || room.id,
    region: region.id
  }));
}

function getCyclopediaRoomByMapId(mapId) {
  if (!mapId) return null;
  const fromDb = mapsDbRef.getMapById?.(mapId);
  if (fromDb) return fromDb;
  const fromRooms = globalThis.state?.utils?.ROOMS?.[mapId];
  if (fromRooms) return fromRooms;
  const region = findCyclopediaRegionByMapId(mapId);
  return region?.rooms?.find((room) => room.id === mapId) || null;
}

/**
 * Stamina cost to show for a room: the flat staminaCost of a single-floor room, or - for multi-floor quest rooms
 * (type 'multi'), which have no top-level staminaCost - the cost per floor from room.floorRules, as one number when
 * every floor costs the same and as "min-max" when they differ. `floors` (a Set/array of floor indices, as in a
 * creature or item's location) limits that to the floors it actually appears on. Null when the room has no stamina data.
 */
function getCyclopediaRoomStaminaLabel(roomId, floors = null) {
  const floorFilter = floors && (floors.size ?? floors.length) ? new Set(floors) : null;
  const candidates = [getCyclopediaRoomByMapId(roomId), globalThis.state?.utils?.ROOMS?.[roomId]];
  for (const room of candidates) {
    if (!room) continue;
    if (typeof room.staminaCost === 'number') return String(room.staminaCost);
    if (Array.isArray(room.floorRules)) {
      const costs = room.floorRules
        .filter((rule, floorIndex) => !floorFilter || floorFilter.has(floorIndex))
        .map((rule) => rule?.staminaCost)
        .filter((cost) => typeof cost === 'number');
      if (costs.length) {
        const min = Math.min(...costs);
        const max = Math.max(...costs);
        return min === max ? String(min) : `${min}-${max}`;
      }
    }
  }
  return null;
}

function getCyclopediaRoomDisplayName(roomIdOrKey) {
  const room = getCyclopediaRoomByMapId(roomIdOrKey);
  const code = room?.id ?? (typeof roomIdOrKey === 'string' && !/^\d+$/.test(roomIdOrKey) ? roomIdOrKey : null);
  const roomNames = globalThis.state?.utils?.ROOM_NAME || {};
  if (code && roomNames[code]) return roomNames[code];
  return code || String(roomIdOrKey ?? '');
}

function getCyclopediaRoomIdToRegionIdMap() {
  const map = new Map();
  getCyclopediaRegionsList().forEach((region) => {
    const regionId = region?.id;
    if (!regionId || !Array.isArray(region.rooms)) return;
    region.rooms.forEach((room) => {
      if (room?.id) map.set(room.id, regionId);
    });
  });
  return map;
}

function resolveCyclopediaRoomRegionName(roomIdOrKey) {
  const room = getCyclopediaRoomByMapId(roomIdOrKey);
  const mapCode = room?.id ?? (typeof roomIdOrKey === 'string' ? roomIdOrKey : null);
  const region = (mapCode && findCyclopediaRegionByMapId(mapCode))
    || (room?.region && findCyclopediaRegionById(room.region))
    || (mapCode && findCyclopediaRegionByRoomIdPrefix(mapCode));
  if (region?.id) return cyclopediaGetRegionDisplayName(region.id);
  return cyclopediaGetRegionDisplayName('Unknown Region');
}

function cyclopediaGetMonsterPortraitUrl(gameId, isShiny = false) {
  if (gameId == null) return '';
  if (window.creatureDatabase?.getMonsterPortraitUrl) {
    return window.creatureDatabase.getMonsterPortraitUrl(gameId, isShiny === true);
  }
  return `/assets/portraits/${gameId}${isShiny ? '-shiny' : ''}.png`;
}

// ---------------------------------------------------------------------------
// Ability scene (Cyclopedia ability-icon hover preview)
// Sections: constants -> caster style / panel registry -> geometry, timeline, hit tiles (pure) -> DOM builders
// (floor, caster, missiles, effects) -> grid -> scene (play / reset) -> hover panel (attachCyclopediaAbilityScenePreview).
// ---------------------------------------------------------------------------

/** Layout numbers of the ability scene (px; the *Ms entries are milliseconds). */
/** Creature drawn as the victim on the target tile (game id 119, the villain Ti: the same dummy as SCENE_TEMPLATE_DUMMY_ID in creature-database.js, used by the push scenes). */
const CYCLOPEDIA_SCENE_DUMMY_ID = 119;
/** The Dead Tree (game id 75): an object, drawn from its item sprite; only scenes that need a real tree use it (the Black Knight's). */
const CYCLOPEDIA_SCENE_TREE_ID = 75;
/** Creature drawn for an ally: on the target tile (`allyTarget` in the scene data, e.g. Sheep healing) and as a `mates` entry without an `id` (Tortoise): game id 117, Astronis. */
const CYCLOPEDIA_SCENE_ALLY_DUMMY_ID = 117;
/** The Dead Tree's item sprite (`deadTree` in the game's sprite table), used when the live table cannot be read. */
const CYCLOPEDIA_SCENE_DUMMY_ITEM_ID = 3634;
/** How big the Dead Tree is drawn, as a fraction of its native size (64px art = 2 tiles). */
const CYCLOPEDIA_SCENE_DUMMY_SCALE = 1;

/** Scene layers (z-index inside the grid): the game stacks actor effects and area effects over actors, missiles over both. */
const CYCLOPEDIA_SCENE_Z = { ground: 0, creature: 1, effect: 2, missile: 3, number: 4 };

/**
 * Keyframe easing that HOLDS a value until the next keyframe (`steps(1,end)`). Without it the browser interpolates between
 * the keyframes: opacity slides (a slow fade) and a transform glides. Careful: the easing covers the stretch to the NEXT
 * keyframe, so never put it on a keyframe whose next one moves a property that should animate (a projectile's flight).
 */
const CYCLOPEDIA_SCENE_HOLD = { easing: 'steps(1,end)' };

/**
 * Natively a sprite of `size` px sits with its BOTTOM-RIGHT on the tile (`absolute bottom-0 right-0`), so its centre is this
 * far (px, same on both axes) from the tile centre: negative = up-left for sprites bigger than the tile.
 */
const cyclopediaNativeCenterOffset = (size) => (CYCLOPEDIA_SCENE_LAYOUT.cell - size) / 2;

const CYCLOPEDIA_SCENE_LAYOUT = {
  cell: 36, // tile size (24 -> 36: scene 50% bigger)
  boardCols: 15, // the game board: tile numbers are row * 15 + col, origin tile = 82
  boardRows: 11,
  padding: 1, // tiles the grid reaches past the farthest hit tile
  minHalf: 2, // at least 5 x 5 so a one-tile ability still has room for the caster and projectile
  maxRange: 5, // a ranged caster stands at most this far from the target (Minotaur Mage's range is 99: the grid would be 199 x 199)
  burstCells: 3, // "large*" burst effect size in tiles
  casterFill: 2, // caster box as a multiple of one tile (the box carries frame padding, so the art is smaller)
  playDelayMs: 150, // shown to playing: the scene is frozen at its first frame while it fades in (fadeMs), then plays
  openDelayMs: 150, // hover to showing, and the fade-in: the game's own tooltip timings (its tooltip wrapper: delayDuration 150, animate-in)
  fadeMs: 150
};

/** Ground sprite the scene tiles use: game sprite id, and how many crop variants per axis its sheet has (4 x 4 = 16). */
const CYCLOPEDIA_SCENE_FLOOR = { id: 351, crops: 4 };

/** Preferred scene ground: sprite 409, with the crop/bank variants the game's own maps place it with (read live). */
const CYCLOPEDIA_SCENE_FLOOR_PREFERRED_ID = 409;
let cyclopediaSceneFloorVariants;

/** Distinct { cropX, cropY, bank } configs of the preferred ground across every game room; [] until the rooms are ready. */
function getCyclopediaSceneFloorVariants() {
  if (cyclopediaSceneFloorVariants) return cyclopediaSceneFloorVariants;
  const rooms = globalThis.state?.utils?.ROOMS;
  const list = Array.isArray(rooms) ? rooms : rooms && typeof rooms === 'object' ? Object.values(rooms) : [];
  if (!list.length) return [];
  const found = new Map();
  const visit = (entry) => {
    if (!entry || entry.id !== CYCLOPEDIA_SCENE_FLOOR_PREFERRED_ID) return;
    const v = { cropX: Number(entry.cropX) || 0, cropY: Number(entry.cropY) || 0, bank: entry.bank ?? null };
    const key = `${v.cropX}|${v.cropY}|${v.bank}`;
    if (!found.has(key)) found.set(key, v);
  };
  const scan = (data) => {
    if (!Array.isArray(data?.tiles)) return;
    data.tiles.forEach((layer) => (Array.isArray(layer) ? layer.forEach(visit) : visit(layer)));
  };
  list.forEach((room) => {
    scan(room?.file?.data);
    if (Array.isArray(room?.floorFiles)) room.floorFiles.forEach((f) => scan(f?.data));
  });
  cyclopediaSceneFloorVariants = Array.from(found.values()).sort((a, b) => a.cropY - b.cropY || a.cropX - b.cropX);
  cyclopediaSceneLog('floor variants', () => ({ id: CYCLOPEDIA_SCENE_FLOOR_PREFERRED_ID, count: cyclopediaSceneFloorVariants.length, variants: cyclopediaSceneFloorVariants }));
  return cyclopediaSceneFloorVariants;
}

/** Loop timing (ms). The loop is the ability's cooldown, but never idles more than `idle` after the last animation. */
const CYCLOPEDIA_SCENE_TIMING = {
  minLoop: 1500, idle: 1200, endPad: 200, missileStagger: 100, effectStagger: 120, minEffect: 500, msPerFrame: 60,
  maxEffect: 1500, flight: creatureDbRef.SCENE_MISSILE_MS ?? 225, selfFlight: 120, landFlash: 60, stageStagger: 250
};

/** Game asset URL: origin-relative so it follows the page the mod runs on. */
const CYCLOPEDIA_SCENE_ASSET_BASE = '/assets';

const cyclopediaSceneProbedUrls = new Set();

/** Scene panels live on <body>, outside the Cyclopedia modal: tracked so cleanup can remove a panel left open. */
const cyclopediaScenePanels = new Set();
function removeCyclopediaScenePanels() {
  cyclopediaScenePanels.forEach((panel) => { try { panel.remove(); } catch (_) {} });
  cyclopediaScenePanels.clear();
  document.getElementById(CYCLOPEDIA_SCENE_CASTER_STYLE_ID)?.remove();
}

/** The caster is the creature art alone: strips the frame (background, border, shadow, outline) the game's creature box draws, pseudo-elements included. */
const CYCLOPEDIA_SCENE_CASTER_STYLE_ID = 'cyclopedia-scene-caster-style';
function ensureCyclopediaSceneCasterStyle() {
  if (document.getElementById(CYCLOPEDIA_SCENE_CASTER_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = CYCLOPEDIA_SCENE_CASTER_STYLE_ID;
  const sel = '[data-ability-scene-caster]';
  // Outside the outfit node (the creature art itself) the box's background IMAGE goes too (the black fill can be an
  // image, which background-color alone does not clear); inside it only colours and frame lines are cleared.
  const frame = `${sel}:not(.outfit), ${sel} *:not(.outfit):not(.outfit *), ${sel}::before, ${sel}::after,`
    + ` ${sel} *:not(.outfit):not(.outfit *)::before, ${sel} *:not(.outfit):not(.outfit *)::after`;
  style.textContent = `${frame} { background: none !important; }`
    + ` ${sel}, ${sel} *, ${sel}::before, ${sel}::after, ${sel} *::before, ${sel} *::after {`
    + ' background-color: transparent !important; border: 0 !important; box-shadow: none !important; outline: none !important; }';
  // The creature art is scaled to the scene's tile size (1.125x and more): scale it with hard pixel edges, as the game does, never smoothed (that blurred Orc Leader).
  style.textContent += ` ${sel} img, ${sel} canvas, ${sel} .spritesheet { image-rendering: pixelated !important; }`;
  document.head.appendChild(style);
}

/** Loads a scene asset once per URL to log its real size (and error out loudly if the URL is wrong). */
/** `ms` into a loop of `D` ms as an animation keyframe offset, held just under `max` so a key never lands on the loop's end (1) before its own turn. */
const cyclopediaFrac = (ms, D, max = 0.99) => Math.min(max, ms / D);

/** CSS for an `E`px square centred on the tile at `col`, `row` of a grid of `cell`px tiles (a burst effect, a big overlay). */
function cyclopediaCentredBoxCss(col, row, E, cell) {
  return `position:absolute;width:${E}px;height:${E}px;left:${col * cell + cell / 2 - E / 2}px;top:${row * cell + cell / 2 - E / 2}px;`;
}

/** A debug line about how a scene was built, at log level verbose only (the data object is only made inside `build`). */
function cyclopediaSceneLog(label, build) {
  if (globalThis.BestiaryLogger?.getLevel?.() !== 'verbose') return;
  console.log(`[Cyclopedia][ability-scene] ${label}`, ...(build ? [build()] : []));
}

function probeCyclopediaSceneAsset(label, url, expected) {
  // Diagnostic only (a second download of an image the scene loads anyway): verbose log level only.
  if (globalThis.BestiaryLogger?.getLevel?.() !== 'verbose') return;
  if (cyclopediaSceneProbedUrls.has(url)) return;
  cyclopediaSceneProbedUrls.add(url);
  const img = new Image();
  img.onload = () => {
    // expected: { w, h } exact size, or { ratio } = frames stacked vertically (height / width, square frames)
    const ok = !expected || (expected.ratio != null
      ? Math.round(img.naturalHeight / img.naturalWidth) === expected.ratio
      : img.naturalWidth === expected.w && (!expected.h || img.naturalHeight === expected.h));
    console.log(`[Cyclopedia][ability-scene] asset ${ok ? 'ok' : 'SIZE MISMATCH'}`, {
      label, url, w: img.naturalWidth, h: img.naturalHeight, expected: expected ?? null
    });
  };
  img.onerror = () => console.error('[Cyclopedia] Ability scene asset failed to load:', label, url);
  img.src = url;
}

/** Frame (col,row in the 3x3 sheet) of a missile heading from (fromCol,fromRow) to (toCol,toRow), screen coordinates. */
function cyclopediaMissileFrame(fromCol, fromRow, toCol, toRow) {
  const deg = Math.atan2(-(toRow - fromRow), toCol - fromCol) * 180 / Math.PI; // 0 = east, 90 = north
  const octant = ((Math.round(deg / 45) % 8) + 8) % 8; // 0 E, 1 NE, 2 N, 3 NW, 4 W, 5 SW, 6 S, 7 SE
  const frames = [[2, 1], [2, 0], [1, 0], [0, 0], [0, 1], [0, 2], [1, 2], [2, 2]];
  return { octant, col: frames[octant][0], row: frames[octant][1] };
}

/** Puts `el` on the grid tile (col,row), one tile in size. */
function placeCyclopediaSceneEl(el, col, row) {
  const cell = CYCLOPEDIA_SCENE_LAYOUT.cell;
  el.style.position = 'absolute';
  el.style.left = `${col * cell}px`;
  el.style.top = `${row * cell}px`;
  el.style.width = `${cell}px`;
  el.style.height = `${cell}px`;
  el.style.boxSizing = 'border-box';
  return el;
}

// ---- Pure computation (no DOM) ----

/**
 * Grid size and anchor tiles. A square window around the origin tile ('+') that reaches `padding` tiles past the
 * farthest hit tile; `a: 'target'` masks sit around a target in the middle with the caster in the bottom-right corner,
 * `a: 'self'` masks sit around the caster in the middle.
 */
/**
 * How far from the scene's centre (the target tile; the caster in a self-anchored scene) its spelled-out AREA reaches: the tiles of its flashes, and of an effect that covers 3 or more tiles at the same moment (a wave,
 * a burst). An effect on one creature's tile (a `poof` on a Ti, notes on an ally) is not an area and does not widen the grid. The grid always keeps one more tile around that (`L.padding`).
 */
function cyclopediaSceneAreaReach(scene) {
  if (scene.fullBoard) return 0; // the spell covers the whole board (the awakened Dragon's fireball): the grid IS the board, no margin beyond it
  let reach = 0;
  const take = (t) => { if (Array.isArray(t) && t.length === 2 && t.every(Number.isFinite)) reach = Math.max(reach, Math.abs(t[0]), Math.abs(t[1])); };
  (scene.flashes || []).forEach((f) => (f.tiles || []).forEach(take));
  const waves = new Map();
  (scene.effects || []).forEach((e) => {
    if (!e.tiles?.length) return;
    const key = `${e.n}@${Math.round(e.at ?? -1)}`;
    waves.set(key, [...(waves.get(key) || []), ...e.tiles]);
  });
  waves.forEach((tiles) => { if (tiles.length >= 3) tiles.forEach(take); });
  return reach;
}

function computeCyclopediaSceneGeometry(masks, range = null, melee = false, gridHalf = 0, casterOffset = null) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const selfAnchored = masks[0].a === 'self';
  // Several masks of one anchor are stages of one ability (a wave that widens ring by ring): they share the origin
  // tile and the grid is sized for the widest.
  const stages = masks.map((mask) => {
    const rows = mask.rows;
    const centerRow = Math.max(0, rows.findIndex((row) => row.includes('+')));
    const centerCol = Math.max(0, rows[centerRow].indexOf('+'));
    const maskW = Math.max(...rows.map((row) => row.length));
    const reach = Math.max(centerCol, maskW - 1 - centerCol, centerRow, rows.length - 1 - centerRow);
    return { mask, rows, centerRow, centerCol, maskW, maskH: rows.length, reach };
  });
  const reach = Math.max(...stages.map((s) => s.reach));
  // A ranged creature's caster stands `range` tiles from the target (the grid grows to hold it); others keep the
  // caster in the corner.
  const ranged = !selfAnchored && Number.isFinite(range) && range > 0;
  if (ranged) range = Math.min(range, L.maxRange);
  // `gridHalf`: a scene that spells its area out in effects (no mask) says how far around the centre the grid must reach.
  const half = Math.max(reach + L.padding, L.minHalf, ranged ? range : 0, gridHalf);
  const cols = half * 2 + 1;
  const rowsN = half * 2 + 1;
  const midCol = Math.floor(cols / 2);
  const midRow = Math.floor(rowsN / 2);
  // A melee caster (no range, no projectile) stands right next to its target, on the tile to its right (tile 83 for target 82).
  const meleeNext = melee && !selfAnchored && !ranged;
  const dist = ranged ? range : (meleeNext ? 1 : half);
  return {
    stages, selfAnchored, reach, cols, rowsN, midCol, midRow,
    // The caster stands to the EAST of the target (the target's art may hang over the tiles to its west): a melee one on the
    // next tile (83 for target 82), a ranged one `range` tiles out on the diagonal; both face the target.
    // `casterOffset` [dCol, dRow] (self-anchored scenes): the caster starts that far from the middle of the board, where the spell happens (the Cyclops Drone starts two tiles east and jumps to the middle). `tiles`, `{ target: ... }`
    // and anchor-'target' entries then count from the middle; `to`, `on` and the other caster-relative entries from where the caster stands.
    casterCol: selfAnchored ? midCol + (casterOffset?.[0] || 0) : midCol + dist,
    casterRow: selfAnchored ? midRow + (casterOffset?.[1] || 0) : meleeNext ? midRow : midRow + dist
  };
}

/**
 * Timing close to the game's: the projectile flies at about 70ms per tile (several projectiles leave a beat apart);
 * effects play for their frames (~60ms each, the game's own fire effect runs 600ms): effects on the caster at the
 * start, the others one after another from the landing. The loop is the ability's real cooldown, but ends shortly
 * after the last animation instead of idling for a long cooldown. `T` holds the same moments as fractions of the loop.
 */
function computeCyclopediaSceneTimeline(scene, geo) {
  const TM = CYCLOPEDIA_SCENE_TIMING;
  const tilesToTarget = Math.max(Math.abs(geo.midCol - geo.casterCol), Math.abs(geo.midRow - geo.casterRow));
  const missiles = geo.selfAnchored ? [] : (scene.missiles || []);
  const missileFlightMs = missiles.length ? TM.flight : TM.selfFlight; // the game's missiles all take the same time
  const lead = scene.lead || 0; // the attack starts this far into the loop (e.g. Orc Spearman picks up its spear first)
  const flightMs = lead + missileFlightMs + Math.max(0, missiles.filter((m) => !m.sim).length - 1) * TM.missileStagger; // last projectile lands (`sim` ones leave together)
  let areaEffects = 0;
  const effectPlan = (scene.effects || []).map((effect) => {
    const frames = Math.max(1, Number(effect.f) || 1);
    const onSelf = effect.w === 'self'; // plays on the caster (buffs), not on the target / the hit tiles
    // `at` = a fixed start time (ms) written in the scene data (e.g. Rat's transform, a few seconds into the loop).
    // `land` = right when the hit lands (does not take a place in the area-effect stagger, like the blood on the target).
    // `at` can also be `land+4000`: a time counted from the landing (the Witch's frogs turning back).
    const startMs = typeof effect.at === 'string' ? resolveCyclopediaSceneTime(effect.at, flightMs) : Number.isFinite(effect.at) ? effect.at : effect.land ? flightMs : onSelf ? 0 : flightMs + (areaEffects++) * TM.effectStagger;
    const gameMs = globalThis.creatureDatabase?.getEffectSheet?.(effect.id)?.ms; // the game's own length of this effect
    const lengthMs = effect.ms || gameMs || Math.max(TM.minEffect, Math.min(frames * TM.msPerFrame, TM.maxEffect));
    return { effect, frames, onSelf, startMs, endMs: startMs + lengthMs };
  });
  // Stage k of a multi-mask ability (a widening wave) starts k * stageStagger after the landing; area effects follow.
  const stageDelayMs = (geo.stages.length - 1) * TM.stageStagger;
  effectPlan.forEach((p) => { if (!p.onSelf && !p.effect.b) p.endMs += stageDelayMs; });
  const hitEndMs = Math.max(flightMs + stageDelayMs + TM.minEffect, ...effectPlan.filter((p) => !p.onSelf).map((p) => p.endMs));
  const overlayEndMs = (scene.overlays || []).map((o) => (o.held || o.kind === 'loop' ? 0 : o.kind === 'glow' || o.kind === 'circle' ? (o.at || 0) + 300 : o.kind === 'rune' ? o.at + o.ms + (o.outMs || 0) : o.kind === 'trap' ? (o.closeAt ?? o.at) + 400 : o.kind === 'chipKnife' ? o.at + 1000 : o.kind === 'fade' ? o.outAt + o.outMs : o.kind === 'roar' ? o.at + 500 : o.kind === 'dark' || o.kind === 'haze' ? o.until + 400 : o.kind === 'bonk' ? o.at + 1000 : o.kind === 'say' ? o.at + o.ms : o.kind === 'float' ? o.at + o.ms + 300 : Math.max(...[].concat(o.at)) + (o.kind === 'drop' || o.kind === 'timed' || o.kind === 'fall' || o.kind === 'ping' ? o.ms : o.fadeMs))).concat((scene.mates || []).map((m) => (m.grow ? m.grow.at + 300 : m.dies ? m.dies.at : m.at || 0)))
    .map((end) => (Number.isFinite(end) ? end : 0)) // an overlay kind with no end rule must not turn the whole timeline into NaN (the scene would not play)
    .concat((scene.flights || []).map((f) => (f.at || 0) + cyclopediaFlightMs(Math.max(Math.abs((f.to?.[0] ?? 0) - f.from[0]), Math.abs((f.to?.[1] ?? 0) - f.from[1])))));
  const flashEndMs = (scene.flashes || []).map((f) => f.at + (f.ms ?? 1100));
  const numberEndMs = (scene.numbers || []).map((n) => resolveCyclopediaSceneTime(n.at, flightMs) + 1000);
  const iconEndMs = (scene.statusIcons || []).map((i) => (i.at || 0) + 1150);
  const stunEndMs = [...(scene.stuns || []), ...(scene.bars || [])].map((b) => (b.until ?? b.at + b.ms) + 300);
  // A walking mate has to finish its walk inside the loop, and the loop then waits a second on its last tile.
  const mateWalkEndMs = (scene.mates || []).filter((m) => m.walk).map((m) => m.walk.at + cyclopediaMateStepTimes(m).reduce((sum, t) => sum + t.stepMs + t.wait, 0) + 1000);
  const fleeEndMs = planCyclopediaSceneFlee(scene, geo)?.endMs ?? 0;
  const activeMs = Math.max(hitEndMs, fleeEndMs, scene.holdMs || 0, ...iconEndMs, ...stunEndMs, ...mateWalkEndMs, scene.transform?.until ?? scene.transform?.at ?? 0, ...flashEndMs, ...numberEndMs, ...overlayEndMs, ...effectPlan.map((p) => p.endMs));
  const duration = Math.max(activeMs + TM.endPad, TM.minLoop, Math.min(scene.cooldownMs ?? Infinity, activeMs + TM.idle));
  const T = {
    duration,
    land: flightMs / duration,
    landEnd: (flightMs + TM.landFlash) / duration,
    end: hitEndMs / duration
  };
  return { missiles, missileFlightMs, flightMs, lead, effectPlan, duration, activeMs, tilesToTarget, T };
}

/**
 * Hit tiles: the mask's 'X' / '+' tiles around the origin, or (mask.line) the straight run of tiles from the caster
 * to the target (chain/electric abilities whose length depends on the distance).
 */
function computeCyclopediaSceneHitTiles(stage, geo) {
  const { mask, rows, centerCol, centerRow } = stage;
  const { selfAnchored, casterCol, casterRow, midCol, midRow } = geo;
  const hitTiles = [];
  if (mask.line && !selfAnchored) {
    const steps = Math.max(Math.abs(midCol - casterCol), Math.abs(midRow - casterRow));
    for (let i = 1; i <= steps; i++) {
      hitTiles.push([
        Math.round(casterCol + ((midCol - casterCol) * i) / steps),
        Math.round(casterRow + ((midRow - casterRow) * i) / steps)
      ]);
    }
  } else {
    rows.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        if (row[c] === 'X' || row[c] === '+') hitTiles.push([midCol + (c - centerCol), midRow + (r - centerRow)]);
      }
    });
  }
  return hitTiles;
}

// ---- DOM builders (one per layer) ----

/**
 * Floor: dark bordered tiles with a small index (tile numbers are the game board's, row by row; tiles outside the
 * board have no number), each carrying the game's own ground sprite (same markup the Map Editor places:
 * `.sprite.item.id-N` + `img.spritesheet` with --cropX/--cropY picking one of the sheet's 4x4 variants), varied per
 * tile. The game's stylesheet paints it; if it does not (sprite not known to the page), the tile keeps its dark
 * fallback colour. `fit` scales the sprites to the tile once laid out (the scene starts hidden); idempotent.
 */
function buildCyclopediaSceneFloor(geo) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const { cols, rowsN, midCol, midRow } = geo;
  const layer = document.createElement('div');
  layer.style.cssText = `display:grid;grid-template-columns:repeat(${cols},${L.cell}px);grid-auto-rows:${L.cell}px;`;
  const labelPx = Math.max(5, Math.floor(L.cell / 3.4));
  const floor = CYCLOPEDIA_SCENE_FLOOR;
  const variants = getCyclopediaSceneFloorVariants();
  const spriteId = variants.length ? CYCLOPEDIA_SCENE_FLOOR_PREFERRED_ID : floor.id;
  let firstSprite = null;
  for (let i = 0; i < cols * rowsN; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const tile = document.createElement('div');
    tile.style.cssText = 'position:relative;box-sizing:border-box;overflow:hidden;'
      + 'border:1px solid rgba(255,255,255,0.3);background:rgba(0,0,0,0.5);';
    const sprite = document.createElement('div');
    sprite.className = `sprite item relative id-${spriteId}`;
    sprite.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none;'
      + 'transform:scale(var(--scene-tile-scale,1));';
    const viewport = document.createElement('div');
    viewport.className = 'viewport';
    viewport.style.overflow = 'hidden';
    const img = document.createElement('img');
    img.alt = String(spriteId);
    img.className = 'spritesheet';
    img.setAttribute('data-cropped', 'true');
    if (variants.length) {
      // A spread of the game's own variants per tile.
      const v = variants[(i * 5 + row * 3 + col * 7) % variants.length];
      img.style.setProperty('--cropX', String(v.cropX));
      img.style.setProperty('--cropY', String(v.cropY));
      if (v.bank != null) { sprite.setAttribute('data-bank', String(v.bank)); sprite.style.setProperty('--bank', String(v.bank)); }
    } else {
      img.style.setProperty('--cropX', String((i * 5 + row * 3) % floor.crops));
      img.style.setProperty('--cropY', String((row * 7 + col * 11) % floor.crops));
    }
    viewport.appendChild(img);
    sprite.appendChild(viewport);
    tile.appendChild(sprite);
    if (!firstSprite) firstSprite = sprite;

    const label = document.createElement('div');
    const boardCol = Math.floor(L.boardCols / 2) + (col - midCol);
    const boardRow = Math.floor(L.boardRows / 2) + (row - midRow);
    label.textContent = boardCol >= 0 && boardCol < L.boardCols && boardRow >= 0 && boardRow < L.boardRows
      ? String(boardRow * L.boardCols + boardCol) : '';
    label.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;'
      + 'background:rgba(0,0,0,0.25);color:rgba(255,255,255,0.9);'
      + `font-family:"Press Start 2P","VT323",monospace;font-size:${labelPx}px;line-height:1;`
      + 'text-shadow:0 0 2px #000,0 0 3px #000;pointer-events:none;';
    tile.appendChild(label);
    layer.appendChild(tile);
  }
  let fitted = false;
  const fit = () => {
    if (fitted) return;
    const w = firstSprite.offsetWidth; // 32px * the page zoom natively
    if (!w) return;
    fitted = true;
    const scale = L.cell / w;
    layer.style.setProperty('--scene-tile-scale', String(scale));
    const img = firstSprite.querySelector('img');
    const cs = getComputedStyle(img);
    cyclopediaSceneLog('floor sprite', () => ({
      id: floor.id, nativePx: w, scale: Number(scale.toFixed(3)),
      painted: img.naturalWidth > 0 || (cs.content && cs.content !== 'none' && cs.content !== 'normal'),
      naturalSize: [img.naturalWidth, img.naturalHeight], content: String(cs.content).slice(0, 90)
    }));
  };
  return { layer, fit };
}

/** Tint of an area's tiles: damage (orange) and buff / heal (the game's `ally` green): a flash says `kind: 'buff'`. */
const CYCLOPEDIA_SCENE_AREA_COLORS = { damage: 'rgba(255,110,30,0.4)', buff: 'rgba(96,192,96,0.4)' };

/** One layer holding a tile per hit tile, so a big area runs one animation (or none), not one per tile. */
function buildCyclopediaSceneHitLayer(hitTiles, background) {
  const layer = document.createElement('div');
  layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
  hitTiles.forEach(([col, row]) => {
    const tile = placeCyclopediaSceneEl(document.createElement('div'), col, row);
    tile.style.background = background;
    layer.appendChild(tile);
  });
  return layer;
}

/**
 * Caster: the same creature sprite the Cyclopedia shows. Its box is scaled past one tile (casterFill), is not clipped
 * and sits above the neighbouring tiles; its frame's own background is dropped so the floor shows through. `fit`
 * measures the box once displayed (idempotent).
 */
function buildCyclopediaSceneCaster(geo, createCaster) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const tile = placeCyclopediaSceneEl(document.createElement('div'), geo.casterCol, geo.casterRow);
  tile.style.overflow = 'visible';
  tile.style.zIndex = String(CYCLOPEDIA_SCENE_Z.creature);
  let fit = () => {};
  try {
    const sprite = createCaster?.();
    if (sprite) {
      sprite.style.position = 'absolute';
      sprite.style.left = '50%';
      sprite.style.top = '50%';
      sprite.style.margin = '0';
      sprite.style.transform = 'translate(-50%,-50%)';
      sprite.style.pointerEvents = 'none';
      ensureCyclopediaSceneCasterStyle();
      sprite.setAttribute('data-ability-scene-caster', 'true');
      tile.appendChild(sprite);
      let fitted = false;
      fit = () => {
        if (fitted) return;
        // Native size and placement: the game draws an outfit `--size` px (32 = one tile, 64 = two) with its BOTTOM-RIGHT
        // on the tile. Measure the outfit's real art box (not the padded frame around it) and scale / shift to match.
        const outfit = sprite.querySelector('.outfit');
        const tileRect = tile.getBoundingClientRect();
        if (outfit && tileRect.width) {
          sprite.style.transform = 'translate(-50%,-50%)';
          const o = outfit.getBoundingClientRect();
          if (o.width) {
            fitted = true;
            const unit = tileRect.width; // one tile in screen px (the panel may be scaled to fit the window)
            const ps = unit / L.cell;
            const size = parseFloat(getComputedStyle(outfit).getPropertyValue('--size')) || 32;
            // The outfit box is `--size` square for almost every creature, but the Elf Scout's is 32 wide and 64 tall (a rule of its own in the game's stylesheet): take the
            // box's own width and height (game px at zoom 1), so a tall sprite is not scaled up by its height.
            const gw = outfit.offsetWidth || size;
            const gh = outfit.offsetHeight || size;
            // The art keeps its NATIVE pixel size (gw x gh game px, times the panel's own screen scale `ps`): the scene's tiles are 36px, so scaling it to a tile (1.125x) gave it half pixels and a
            // blurry look. It sits where the game puts it, bottom-right on its tile, with the tile's spare room (36 - 32 px) shared evenly around a one-tile sprite.
            const targetW = gw * ps;
            const targetH = gh * ps;
            const margin = (unit - 32 * ps) / 2;
            const s = targetW / o.width;
            const cx = tileRect.x + unit / 2;
            const cy = tileRect.y + unit / 2;
            const dx = (tileRect.right - margin - targetW / 2 - cx - s * (o.x + o.width / 2 - cx)) / ps;
            const dy = (tileRect.bottom - margin - targetH / 2 - cy - s * (o.y + o.height / 2 - cy)) / ps;
            sprite.style.transform = `translate(-50%,-50%) translate(${dx}px,${dy}px) scale(${s})`;
            cyclopediaSceneLog('caster native fit', () => ({ size, box: [gw, gh], scale: Number(s.toFixed(3)), dx: Number(dx.toFixed(1)), dy: Number(dy.toFixed(1)) }));
            return;
          }
          // An outfit that is not laid out yet (hidden panel, sheet still loading): try again at the next fit, never settle for the generic frame fit below.
          cyclopediaSceneLog('caster fit waits for the outfit box', () => ({ classes: outfit.className }));
          return;
        }
        const w = sprite.offsetWidth;
        const h = sprite.offsetHeight;
        if (!w || !h) return;
        fitted = true;
        const scale = (L.cell * L.casterFill) / Math.max(w, h);
        sprite.style.transform = `translate(-50%,-50%) scale(${scale})`;
        cyclopediaSceneLog('caster fit (no outfit element)', () => ({ w, h, scale: Number(scale.toFixed(3)), classes: sprite.className }));
      };
    } else {
      cyclopediaSceneLog('no caster sprite');
    }
  } catch (casterError) {
    console.error('[Cyclopedia] Error building ability-scene caster:', casterError);
  }
  return { tile, fit };
}

/**
 * A stat slider that follows the scene's time (`apSlider` in the scene data): the Ability Power runs from `from` to `to` over `ms` (starting at `at`), and the bonus it gives
 * (`min(base + perAp * AP, cap)` percent) is read out beside it, so the scene shows how much AP the cap needs (Deer: 60 AP is +40%, 220 AP the +80% cap). The bar fills as the AP
 * rises and the figures change every `step` AP; the scene's loop is held `holdMs` past the end so the last value stays on screen. Returns the element for under the grid.
 */
function buildCyclopediaSceneApSlider(sl, D) {
  const wrap = document.createElement('div');
  wrap.setAttribute('data-ability-scene-slider', 'true');
  wrap.style.cssText = 'align-self:stretch;display:flex;flex-direction:column;gap:2px;padding:2px 0;pointer-events:none;';
  const readout = document.createElement('div');
  readout.className = 'pixel-font-16';
  readout.style.cssText = 'display:grid;line-height:1;';
  const steps = [];
  for (let ap = sl.from; ap < sl.to; ap += sl.step) steps.push(ap);
  steps.push(sl.to);
  const colors = { ap: CYCLOPEDIA_SCENE_NUMBER_COLORS.abilityPower || '#c084fc', bonus: '#14b8a6' };
  steps.forEach((ap, i) => {
    const bonus = Math.min(sl.base + sl.perAp * ap, sl.cap);
    const atCap = sl.base + sl.perAp * ap >= sl.cap;
    const row = document.createElement('div');
    row.style.cssText = 'grid-area:1/1;display:flex;justify-content:space-between;opacity:0;';
    const left = document.createElement('span');
    left.textContent = `${ap} AP`;
    left.style.color = colors.ap;
    const right = document.createElement('span');
    right.textContent = `+${window.BestiaryModAPI.i18n.formatNumber(bonus, { maximumFractionDigits: 1 })}% attack speed${atCap ? ` (${ui('max')})` : ''}`;
    right.style.color = atCap ? '#ffffff' : colors.bonus;
    row.append(left, right);
    readout.appendChild(row);
    // each figure shows from its moment of the slide until the next (the last one to the end of the loop)
    const from = sl.at + (sl.ms * i) / steps.length;
    const until = i === steps.length - 1 ? null : sl.at + (sl.ms * (i + 1)) / steps.length;
    showCyclopediaBetween(row, D, i === 0 ? 0 : from, until);
  });
  wrap.appendChild(readout);
  const track = document.createElement('div');
  track.style.cssText = 'height:4px;background:#000;border:1px solid #000;overflow:hidden;';
  const fill = document.createElement('div');
  fill.style.cssText = `height:100%;width:100%;background:${colors.ap};transform-origin:left center;transform:scaleX(0);`;
  const f = (ms) => Math.min(0.998, Math.max(0, ms / D));
  fill.animate([{ offset: 0, transform: 'scaleX(0)' }, { offset: f(sl.at), transform: 'scaleX(0)' }, { offset: f(sl.at + sl.ms), transform: 'scaleX(1)' }, { offset: 1, transform: 'scaleX(1)' }],
    { duration: D, iterations: Infinity, easing: 'linear' });
  track.appendChild(fill);
  wrap.appendChild(track);
  cyclopediaSceneLog('ap slider', () => ({ from: sl.from, to: sl.to, atMs: sl.at, ms: sl.ms, steps: steps.length }));
  return wrap;
}

/**
 * A subtle green progress bar for the scene's loop of `D` ms: a 2px, barely-there track (its negative bottom margin pulls it into the panel's 10px padding, close to the bottom edge) the width of the scene with a fill that grows from
 * left to right and restarts with the loop. It is a Web Animation like the rest, so it pauses, rewinds and plays with the scene.
 */
function buildCyclopediaSceneProgressBar(D) {
  const track = document.createElement('div');
  track.setAttribute('data-ability-scene-progress', 'true');
  track.style.cssText = 'align-self:stretch;height:2px;margin:1px 0 -6px;background:rgba(255,255,255,0.06);overflow:hidden;pointer-events:none;';
  const fill = document.createElement('div');
  fill.style.cssText = 'width:100%;height:100%;background:#60c060;opacity:0.55;transform-origin:left center;transform:scaleX(0);';
  fill.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: D, iterations: Infinity, easing: 'linear' });
  track.appendChild(fill);
  return track;
}

/**
 * The game's `flinch` on a creature that is hit: translate 0 2px -> 0 -1px -> 0 over 100ms (px of a 32px tile, scaled to the
 * preview's tile), starting `atMs` into the loop of `D` ms.
 */
/**
 * The Cyclops Drone's jump to another tile (the game's `squash-factor` 1000ms ease-in, `--squash` 0.5): the creature vanishes from where it stood and FALLS onto the new tile from far above, stretched, then lands
 * squashed flat and wide, bounces tall and thin and settles. Drawn with the individual `translate` / `scale` / `filter` properties so it adds to the walking path (`transform`) and the show / hide windows (opacity)
 * of the walking copies. The keyframes are the game's, with its 0.5 squash worked out.
 */
// `kind`: 'factor' (the Drone: `squash-factor` 1000ms with --squash 0.5) or 'squash' (the Nightstalker's blink: the plain `squash` keyframes, 600ms, full squash).
const CYCLOPEDIA_SCENE_JUMPS = {
  factor: { ms: 1000, keys: [[0, -9999, 0.75, 1.25, 0], [0.11, -197, 0.705, 1.295, 0.1], [0.3, -18, 0.625, 1.375, 1], [0.35, -2, 1.35, 0.65, 1], [0.46, 2, 1.4, 0.6, 1], [0.54, 2, 0.9, 1.1, 1], [0.66, 0, 1.1, 0.9, 1], [0.78, 0, 0.975, 1.025, 1], [1, 0, 1, 1, 1]] },
  squash: { ms: 600, keys: [[0, -9999, 0.5, 1.5, 0], [0.11, -197, 0.41, 1.59, 0.1], [0.3, -18, 0.25, 1.75, 1], [0.35, -2, 1.7, 0.3, 1], [0.46, 2, 1.8, 0.2, 1], [0.54, 2, 0.8, 1.2, 1], [0.66, 0, 1.2, 0.8, 1], [0.78, 0, 0.95, 1.05, 1], [1, 0, 1, 1, 1]] }
};
function animateCyclopediaJump(el, D, atMs, kind = 'factor') {
  const { ms, keys: KEYS } = CYCLOPEDIA_SCENE_JUMPS[kind] || CYCLOPEDIA_SCENE_JUMPS.factor;
  const f = (ms) => Math.min(0.999, Math.max(0, ms / D));
  const rest = { translate: '0 0', scale: '1 1', filter: 'opacity(1)' };
  const keys = [{ offset: 0, ...rest, ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(atMs), ...rest }];
  KEYS.forEach(([p, ty, sx, sy, op]) => keys.push({ offset: f(atMs + p * ms), translate: `0 ${ty}%`, scale: `${sx} ${sy}`, filter: `opacity(${op})` }));
  keys.push({ offset: 1, ...rest });
  el.animate(keys, { duration: D, iterations: Infinity });
}

function animateCyclopediaFlinch(el, D, atMs) {
  const k = CYCLOPEDIA_SCENE_LAYOUT.cell / 32;
  const points = [[0, 2 * k], [40, -1 * k], [100, 0]];
  const keys = [{ offset: 0, translate: '0 0', ...CYCLOPEDIA_SCENE_HOLD }];
  [].concat(atMs).forEach((t) => points.forEach(([ms, y]) => keys.push({ offset: Math.min(0.999, (t + ms) / D), translate: `0 ${y}px` })));
  keys.push({ offset: 1, translate: '0 0' });
  el.animate(keys, { duration: D, iterations: Infinity });
}

/** Game palette colours (hex) for the floating damage / heal numbers: the damage types and a few named hit colours. */
const CYCLOPEDIA_SCENE_NUMBER_COLORS = {
  physical: '#c03030', magic: '#cc33ff', true: '#ffffff', heal: '#6699ff',
  fire: '#ff9900', earth: '#00ff00', zombie: '#999999', awaken: '#fd8740', holy: '#ffff00', hpBlack: '#600000', death: '#990000', 'stamina-low': '#c66100', ice: '#99ffff', drowning: '#00ffff', 'stamina-medium': '#f0f000', energy: '#cc33ff', damage: '#c03030', healing: '#6699ff'
};

/** The game's `chip-out` keyframes (a damage number, 1s linear): [ms, translateX %, its min px (at 32px), translateY %, opacity]. */
const CYCLOPEDIA_SCENE_CHIP_OUT = [[0, 0, 0, 0, 1], [150, 25, 4, -80, 1], [250, 35, 5, -90, 1], [400, 45, 6, -95, 1], [500, 50, 7, -100, 1],
  [650, 65, 8, -75, 1], [750, 75, 9, 100, 0], [1000, 75, 9, 100, 0]];
/** The game's `floating` keyframes (a heal number, 1s linear): [ms, translateY %, opacity]. */
const CYCLOPEDIA_SCENE_FLOATING = [[0, 0, 1], [500, -50, 1], [750, -100, 0], [1000, -100, 0]];

/**
 * Draws text the way the game's text component does: its pixel font in a palette colour with a black outline (the game draws the
 * coloured glyphs and a black outline layer on a canvas; a 1px black text-shadow ring stands in). Used by the floating numbers
 * and the passive chips' counters.
 */
function styleCyclopediaOutlinedText(el, color, sizePx) {
  el.classList.add('pixel-font-16'); // the game's pixel font family, letter / word spacing and line height
  Object.assign(el.style, {
    fontSize: `${sizePx}px`, color,
    textShadow: '-1px 0 #000,1px 0 #000,0 -1px #000,0 1px #000,-1px -1px #000,1px 1px #000,-1px 1px #000,1px -1px #000'
  });
}

/**
 * Resolves a time in the scene data to ms: a number as it is, 'land' (+ an offset: 'land+375') = when the hit lands, 'hit' = when
 * the charge reaches its target (`hitMs`, the push scenes).
 */
function resolveCyclopediaSceneTime(at, flightMs, hitMs = 0) {
  if (typeof at !== 'string') return at || 0;
  const offset = parseInt(at.replace(/^[a-z]+/, ''), 10) || 0;
  return (at.startsWith('hit') ? hitMs : flightMs) + offset;
}

/**
 * The status icons the game pops up above a creature (`statusIcons` in the scene data: `{ at ms, on: 'target' | 'self' | [dCol, dRow], icon, up? }`, `up` = px (at 32px tiles) to lift it, to stack it over another icon).
 * From the actor component: a small `/assets/icons/<icon>.png` (`debuff` 11px, 10px in from the right; `poison` 9px, 11px in and 6px up)
 * sits bottom-right on the creature's tile and plays the stylesheet's `poisonExclamation` keyframes once, 1150ms ease-out: it drops in
 * from above with a squash and stretch bounce and fades. The icon keeps its own pixel size (the scene's 1.125x scale would give it half pixels); only its place scales. The keyframes are copied here as Web Animations so the scene can pause and loop them.
 */
const CYCLOPEDIA_SCENE_STATUS_ICON_ZOOM = 2; // status icons are drawn at 2x their own pixels
const CYCLOPEDIA_SCENE_STATUS_ICONS = {
  debuff: { px: 11, right: 10, up: 0 },
  poison: { px: 9, right: 11, up: 6 },
  slow: { px: 9, right: 11, up: 6, anim: 'slow' },
  taunt: { w: 4, h: 9, right: 14, up: 8, anim: 'taunt', file: 'exclamationmark' },
  buff: { px: 11, right: 10, up: 0, anim: 'taunt' }, // a creature that gets a buff (`onBuff`): the same bounce as the taunt mark // the exclamation mark a taunted creature gets (the game's `onTaunt`)
  'heal-reduction': { w: 9, h: 10, right: 11, up: 0 }
};
/** The game's `poisonExclamation`, `slowExclamation` and `tauntExclamation` keyframes: [fraction, translate Y %, opacity | null, transform]. */
const CYCLOPEDIA_SCENE_EXCLAMATIONS = {
  poison: [[0, -300, 0, 'none'], [0.1, -105, 1, 'none'], [0.2, -100, null, 'scale3d(1.25,.75,1)'], [0.3, -100, null, 'scale3d(.75,1.25,1)'],
    [0.4, -100, null, 'scale3d(1.15,.85,1)'], [0.5, -100, null, 'scale3d(.95,1.05,1)'], [0.9, -100, 1, 'scale3d(1.05,.95,1)'], [1, -100, 0, 'scale3d(1.02,.98,1)']],
  taunt: [[0, 0, 1, 'none'], // the game's 0% keyframe sets no opacity: the mark is already visible on the creature when it starts to rise
    [0.1, -105, 1, 'none'], [0.2, -100, null, 'scale3d(1.25,.75,1)'], [0.3, -100, null, 'scale3d(.75,1.25,1)'],
    [0.4, -100, null, 'scale3d(1.15,.85,1)'], [0.5, -100, null, 'scale3d(.95,1.05,1)'], [0.9, -100, 1, 'scale3d(1.05,.95,1)'], [1, -300, 0, 'scale3d(1.02,.98,1)']],
  slow: [[0, -300, 0, 'none'], [0.1, -105, 1, 'none'], [0.2, -100, null, 'perspective(700px)'], [0.3, -100, null, 'perspective(700px) translateZ(150px)'],
    [0.4, -100, null, 'perspective(700px) translateZ(150px)'], [0.5, -100, null, 'perspective(700px) scale3d(.95,.95,.95)'], [0.9, -100, 1, 'perspective(700px)'], [1, -50, 0, 'perspective(700px)']]
};
function createCyclopediaStatusIcon(col, row, D, icon) {
  const spec = CYCLOPEDIA_SCENE_STATUS_ICONS[icon.icon] || CYCLOPEDIA_SCENE_STATUS_ICONS.debuff;
  const tile = placeCyclopediaSceneEl(document.createElement('div'), col, row);
  tile.style.zIndex = String(CYCLOPEDIA_SCENE_Z.number);
  tile.style.pointerEvents = 'none';
  const img = document.createElement('img');
  img.alt = icon.icon;
  img.src = `${CYCLOPEDIA_SCENE_ASSET_BASE}/icons/${spec.file || icon.icon}.png`; // `file`: the icon's file when it is not named like the status (taunt: exclamationmark)
  img.className = 'pixelated';
  // Drawn at a whole-number multiple of the icon's own pixels (the scene's 1.125x scale would blur a 4px-wide sprite), but CENTRED where the game puts its centre on
  // the 32px tile (`right` / `up` are the game's margins for the native size): the position scales with the tile, the size does not.
  const z = CYCLOPEDIA_SCENE_STATUS_ICON_ZOOM;
  const [iw, ih] = [(spec.w ?? spec.px) * z, (spec.h ?? spec.px) * z];
  const cell = CYCLOPEDIA_SCENE_LAYOUT.cell;
  const centerX = (cell * (32 - spec.right - (spec.w ?? spec.px) / 2)) / 32;
  const centerY = (cell * ((icon.up ?? spec.up) + (spec.h ?? spec.px) / 2)) / 32; // from the tile's bottom
  img.style.cssText = `position:absolute;left:${centerX - iw / 2}px;bottom:${centerY - ih / 2}px;width:${iw}px;height:${ih}px;max-width:none;image-rendering:pixelated;opacity:0;`;
  tile.appendChild(img);
  const t0 = icon.at || 0;
  cyclopediaSceneLog('status icon', () => ({ icon: icon.icon, atMs: t0, col, row, px: [(spec.w ?? spec.px) * CYCLOPEDIA_SCENE_STATUS_ICON_ZOOM, (spec.h ?? spec.px) * CYCLOPEDIA_SCENE_STATUS_ICON_ZOOM], up: icon.up ?? spec.up, right: spec.right }));
  const at = (ms) => Math.min(0.999, Math.max(0, ms / D));
  const frames = [{ offset: 0, opacity: 0, translate: '0 -300%', ...CYCLOPEDIA_SCENE_HOLD }];
  CYCLOPEDIA_SCENE_EXCLAMATIONS[spec.anim || 'poison'].forEach(([f, y, opacity, transform]) => frames.push({
    offset: at(t0 + f * 1150), translate: `0 ${y}%`, transform, ...(opacity == null ? {} : { opacity }), easing: 'ease-out'
  }));
  const lastFrame = CYCLOPEDIA_SCENE_EXCLAMATIONS[spec.anim || 'poison'].slice(-1)[0];
  frames.push({ offset: 1, opacity: 0, translate: `0 ${lastFrame[1]}%` });
  img.animate(frames, { duration: D, iterations: Infinity });
  return tile;
}

/**
 * The game's stun bar (`stuns` in the scene data: `{ at ms, ms, on }`): while a creature is stunned its HUD shows the stun cooldown as a bar just above its
 * head: the game draws it 27 x 4 px (+ a 1px black border); here it is 2px thin by choice, black with a 1px border, filled with the `stun` colour (#fef08a) and draining over the stun (`invertBar`), only while the stun lasts
 * (`visibleOnlyWhileInProgress`). animateCyclopediaShake: the game's `shaking` keyframes (100ms, ease-out) on the dummy when a stun lands.
 */
function createCyclopediaStunBar(col, row, D, bar) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const tile = placeCyclopediaSceneEl(document.createElement('div'), col, row);
  tile.style.zIndex = String(CYCLOPEDIA_SCENE_Z.number);
  tile.style.pointerEvents = 'none';
  const w = Math.round((27 * L.cell) / 32);
  const wrap = document.createElement('div');
  wrap.style.cssText = `position:absolute;left:${Math.round((L.cell - w) / 2)}px;top:${bar.y || 0}px;width:${w}px;height:2px;box-sizing:content-box;background:#000;border:1px solid #000;opacity:0;`;
  const fill = document.createElement('div');
  // `color` (default the stun colour) and `fill: true` (a charge: the bar fills up, as a cooldown bar does when it is not inverted) turn it into the game's other HUD bars.
  fill.style.cssText = `height:100%;width:100%;background:${bar.color || '#fef08a'};transform-origin:left;`;
  wrap.appendChild(fill);
  tile.appendChild(wrap);
  const f = (ms) => Math.min(0.998, Math.max(0, ms / D));
  if (bar.levels) {
    // `levels` [[ms, fraction, colour], ...] with `until`: a resource bar (Orc Berserker's rage) shown from `at` until `until`; its fill and colour step to each level at its time.
    showCyclopediaBetween(wrap, D, bar.at, bar.until);
    // `smooth`: the fill slides linearly from one level to the next (a cooldown bar filling up) instead of stepping; two levels a millisecond apart make a jump.
    const hold = (key, value, smooth = false) => bar.levels.map(([ms, frac, color]) => ({ offset: f(ms), [key]: value(frac, color), ...(smooth ? {} : CYCLOPEDIA_SCENE_HOLD) }));
    fill.animate([{ offset: 0, transform: `scaleX(${bar.levels[0][1]})`, ...(bar.smooth ? {} : CYCLOPEDIA_SCENE_HOLD) }, ...hold('transform', (frac) => `scaleX(${frac})`, bar.smooth), { offset: 1, transform: `scaleX(${bar.levels[bar.levels.length - 1][1]})` }], { duration: D, iterations: Infinity });
    fill.animate([{ offset: 0, backgroundColor: bar.levels[0][2], ...CYCLOPEDIA_SCENE_HOLD }, ...hold('backgroundColor', (frac, color) => color), { offset: 1, backgroundColor: bar.levels[bar.levels.length - 1][2] }], { duration: D, iterations: Infinity });
    return tile;
  }
  showCyclopediaBetween(wrap, D, bar.at, bar.at + bar.ms);
  const [from, to] = bar.fill ? [0, 1] : [1, 0];
  fill.animate([{ offset: 0, transform: `scaleX(${from})`, ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(bar.at), transform: `scaleX(${from})` }, { offset: f(bar.at + bar.ms), transform: `scaleX(${to})` }, { offset: 1, transform: `scaleX(${to})` }],
    { duration: D, iterations: Infinity, easing: 'linear' });
  cyclopediaSceneLog('stun bar', () => ({ atMs: bar.at, ms: bar.ms, col, row, px: [w, 2] }));
  return tile;
}

/** The game's `shaking` keyframes: [fraction of its 100ms, translate X px]. */
const CYCLOPEDIA_SCENE_SHAKING = [[0, 1], [0.16, -1], [0.33, 1], [0.41, -2], [0.5, 2], [0.66, -1], [0.83, 1], [1, 0]];
// `factor` is the game's `--shake` style (4 for a pushed creature, 1 by default) and `ms` the length (the game's `shaking` 100ms, `shaking-factor` 125ms for the Cyclops Drone's push).
/** The game's `bounceJump` keyframes: [fraction, translate Y as a fraction of the element's height]. */
const CYCLOPEDIA_SCENE_BOUNCE_JUMP = [[0, 0], [0.075, -0.8], [0.125, -0.9], [0.2, -0.95], [0.25, -1], [0.3, -0.95], [0.375, -0.9], [0.425, -0.8], [0.5, 0], [0.575, -0.2], [0.625, -0.22], [0.7, -0.25], [0.75, -0.27], [0.8, -0.25], [0.875, -0.22], [0.925, -0.2], [1, 0]];
/** A hop (`bounceJump`, `ms` linear) with a shake (`shaking`, `shakeMs`) over its start, sampled every 20ms into one `translate` animation (both set the same property). */
function animateCyclopediaHop(el, D, atMs, ms = 500, shakeMs = 100) {
  const k = CYCLOPEDIA_SCENE_LAYOUT.cell / 32;
  const cell = CYCLOPEDIA_SCENE_LAYOUT.cell;
  const lerp = (table, p) => { for (let i = 1; i < table.length; i++) if (p <= table[i][0]) { const [p0, v0] = table[i - 1]; const [p1, v1] = table[i]; return v0 + ((v1 - v0) * (p - p0)) / (p1 - p0 || 1); } return table[table.length - 1][1]; };
  const f = (t) => Math.min(0.998, Math.max(0, t / D));
  const keys = [{ offset: 0, translate: '0 0', ...CYCLOPEDIA_SCENE_HOLD }];
  for (let t = 0; t <= ms; t += 20) {
    const y = lerp(CYCLOPEDIA_SCENE_BOUNCE_JUMP, t / ms) * cell;
    const x = t <= shakeMs ? lerp(CYCLOPEDIA_SCENE_SHAKING, t / shakeMs) * k : 0;
    keys.push({ offset: f(atMs + t), translate: `${x}px ${y}px` });
  }
  keys.push({ offset: 1, translate: '0 0' });
  el.animate(keys, { duration: D, iterations: Infinity });
}

function animateCyclopediaShake(el, D, times, factor = 1, ms = 100) {
  const k = CYCLOPEDIA_SCENE_LAYOUT.cell / 32;
  const keys = [{ offset: 0, translate: '0 0', ...CYCLOPEDIA_SCENE_HOLD }];
  times.forEach((t) => CYCLOPEDIA_SCENE_SHAKING.forEach(([p, x]) => keys.push({ offset: Math.min(0.998, (t + p * ms) / D), translate: `${x * k * factor}px 0`, easing: 'ease-out' })));
  keys.push({ offset: 1, translate: '0 0' });
  el.animate(keys, { duration: D, iterations: Infinity });
}

/** The game's stat icons (`/assets/icons/<name>.png`) for a damage type; true damage has none. */
const CYCLOPEDIA_SCENE_DAMAGE_ICONS = { physical: 'attackdamage', magic: 'abilitypower' };

/**
 * The game's floating damage / heal number on a creature (`numbers` in the scene data), with the word `text` ('dmg', 'heal')
 * in place of the figure. From the actor component and the stylesheet: the pixel font (shrunk to 9px, 12px on a crit, so a word
 * fits a tile) in the damage type's palette colour; a damage number hops up and over and fades (`chip-out`, 1s linear), a heal
 * drifts up and fades (`floating`, 1s). `n` = { at ms, text, kind: 'damage' | 'heal', type | color, crit }.
 */
function createCyclopediaNumber(col, row, D, n) {
  const k = CYCLOPEDIA_SCENE_LAYOUT.cell / 32;
  const heal = n.kind === 'heal';
  const tile = placeCyclopediaSceneEl(document.createElement('div'), col, row);
  tile.style.cssText += `display:flex;align-items:center;justify-content:${heal ? 'flex-start' : 'center'};pointer-events:none;`;
  tile.style.zIndex = String(CYCLOPEDIA_SCENE_Z.number);
  const text = document.createElement('span');
  text.textContent = n.text || (heal ? 'heal' : 'dmg');
  const dtype = n.dtype ?? n.type;
  // The game's own colours: an ability's explicit colour (fire, earth, holy...), else by type (physical `damage`, magic `energy`, true `whiteExp`), heals `healing`.
  const color = CYCLOPEDIA_SCENE_NUMBER_COLORS[n.color || (heal ? 'heal' : n.type || 'physical')] || n.color || '#ffffff';
  const sizePx = (n.crit ? 12 : 9) * k; // the game: 16px, 32px on a crit (damage and heal alike), here much smaller so a word fits a tile
  styleCyclopediaOutlinedText(text, color, sizePx);
  Object.assign(text.style, { display: 'inline-block', whiteSpace: 'nowrap', height: `${sizePx}px` });
  // The game's stat icon for the damage type (the one its tooltips draw next to a damage figure): attack damage for physical, ability power for
  // magic. True damage and heals have none in the game.
  const iconFile = !heal ? CYCLOPEDIA_SCENE_DAMAGE_ICONS[dtype] : null;
  const wrap = document.createElement('span');
  Object.assign(wrap.style, { display: 'inline-flex', alignItems: 'center', gap: `${k}px`, whiteSpace: 'nowrap', opacity: '0' });
  if (iconFile) {
    const icon = document.createElement('img');
    icon.src = `${CYCLOPEDIA_SCENE_ASSET_BASE}/icons/${iconFile}.png`;
    icon.alt = dtype;
    icon.className = 'pixelated';
    icon.style.cssText = `width:${sizePx * 0.9}px;height:${sizePx * 0.9}px;max-width:none;image-rendering:pixelated;`;
    wrap.appendChild(icon);
  }
  wrap.appendChild(text);
  tile.appendChild(wrap);
  const offset = (ms) => Math.min(0.999, Math.max(0, ms / D));
  const keys = heal
    ? CYCLOPEDIA_SCENE_FLOATING.map(([ms, y, opacity]) => [ms, `translateY(${y}%)`, opacity])
    : CYCLOPEDIA_SCENE_CHIP_OUT.map(([ms, x, minPx, y, opacity]) => [ms, `translate(max(${x}%, ${Math.round(minPx * k * 100) / 100}px), ${y}%)`, opacity]);
  const t0 = n.at || 0;
  wrap.animate(
    [{ offset: 0, opacity: 0, ...CYCLOPEDIA_SCENE_HOLD },
      ...keys.map(([ms, transform, opacity]) => ({ offset: offset(t0 + ms), transform, opacity })),
      { offset: 1, opacity: 0 }],
    { duration: D, iterations: Infinity, easing: 'linear' }
  );
  return tile;
}

/**
 * Shows `el` only inside the given `windows` ([[fromMs, untilMs | null], ...], sorted) of the loop `D` ms: appears and vanishes at
 * once (the holds), `null` = to the end of the loop. For things present only part of the time (a passive chip while a state lasts).
 */
function showCyclopediaWindows(el, D, rawWindows) {
  // Windows that overlap or arrive out of order are merged first: the keyframe offsets must never go backwards (that throws and the whole scene fails to open).
  const windows = [];
  [...rawWindows].sort((a, b) => a[0] - b[0]).forEach(([from, until]) => {
    const prev = windows[windows.length - 1];
    if (prev && prev[1] != null && from <= prev[1]) prev[1] = until == null ? null : Math.max(prev[1], until);
    else windows.push([from, until]);
  });
  const at = (ms) => Math.min(0.998, Math.max(0, ms / D));
  const keys = [{ offset: 0, opacity: windows[0][0] <= 0 ? 1 : 0, ...CYCLOPEDIA_SCENE_HOLD }];
  windows.forEach(([from, until]) => {
    if (from > 0) keys.push({ offset: at(from), opacity: 1, ...CYCLOPEDIA_SCENE_HOLD });
    if (until != null) keys.push({ offset: at(until), opacity: 0, ...CYCLOPEDIA_SCENE_HOLD });
  });
  const last = windows[windows.length - 1];
  keys.push({ offset: 1, opacity: last[1] == null ? 1 : 0 });
  el.animate(keys, { duration: D, iterations: Infinity });
}

/**
 * The game's passive chips (the actor panel's passive component), side by side as in its row: each a `frame-3 surface-darker` box
 * with the passive's 32px icon (`/assets/spells/<src>.png`) and, if it has a counter, the counter at the bottom-right
 * (`pixel-font-16`, `whiteExp`) over a 25% black backdrop. `passives` = [{ src, windows?, counts?: [{ at ms, n }] }]: a chip with
 * `windows` ([[from, until | null], ...] ms, or the name of a window list the grid provides, like Bear's 'asleep') is there only
 * then; a counter shows `n` (a number or text like '1%') from its `at` on. The row sits under the grid, in the panel's layout.
 */
function buildCyclopediaScenePassives(passives, D, namedWindows = {}) {
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:2px;align-self:flex-start;';
  passives.forEach((passive) => {
    const chip = document.createElement('div');
    chip.className = passive.equip ? '' : 'frame-3 surface-darker'; // an equipment portrait already has its own slot frame
    const inner = document.createElement('div');
    inner.style.cssText = 'position:relative;';
    const img = document.createElement('img');
    img.src = `${CYCLOPEDIA_SCENE_ASSET_BASE}/spells/${passive.src}.png`;
    img.alt = 'ability';
    img.width = 32;
    img.height = 32;
    img.className = 'pixelated';
    img.style.cssText = 'display:block;width:32px;height:32px;max-width:none;';
    if (passive.equip) {
      // `equip` { spriteId, stat, tiers: [{ tier, from, until }] }: an equipment piece drawn the way the Equipment tab does it (the game's
      // `createItemPortrait`, with its tier colour), one portrait per tier in turn: a piece whose tier changes (Scorpion's awakened debuff).
      inner.style.cssText += 'width:32px;height:32px;';
      passive.equip.tiers.forEach((stage) => {
        const portrait = cyclopediaCreateItemPortrait(passive.equip.spriteId, { stat: passive.equip.stat, tier: stage.tier, sizePx: 32 });
        if (!portrait) return;
        const holder = document.createElement('div');
        holder.style.cssText = 'position:absolute;inset:0;';
        holder.appendChild(portrait);
        inner.appendChild(holder);
        showCyclopediaBetween(holder, D, stage.from || 0, stage.until ?? null);
      });
    } else {
      inner.appendChild(img);
    }
    const counts = passive.counts || [];
    if (counts.length) {
      const backdrop = document.createElement('div');
      backdrop.style.cssText = 'pointer-events:none;position:absolute;inset:0;background:#000;opacity:0.25;';
      inner.appendChild(backdrop);
    }
    counts.forEach((c, i) => {
      const holder = document.createElement('div');
      holder.style.cssText = 'position:absolute;bottom:0;right:0;padding:0 2px;z-index:1;line-height:1;pointer-events:none;opacity:0;';
      const text = document.createElement('span');
      styleCyclopediaOutlinedText(text, '#ffffff', 16); // `whiteExp`, with the game's outline
      text.textContent = String(c.n);
      holder.appendChild(text);
      inner.appendChild(holder);
      showCyclopediaBetween(holder, D, c.at || 0, counts[i + 1]?.at ?? null);
    });
    chip.appendChild(inner);
    const windows = typeof passive.windows === 'string' ? namedWindows[passive.windows] : passive.windows;
    if (windows?.length) showCyclopediaWindows(chip, D, windows);
    // `right`: the chip sits at the right end of the row (the row then spans the panel's width).
    // Only the FIRST right chip takes the free space (`margin-left:auto`), so several (the Charlatan's equipment) sit together at the far right.
    if (passive.right) { if (!row.querySelector('[data-scene-chip-right]')) chip.style.marginLeft = 'auto'; chip.setAttribute('data-scene-chip-right', 'true'); row.style.alignSelf = 'stretch'; }
    row.appendChild(chip);
  });
  return row;
}

/**
 * Shows `el` (opacity `opacity`) from `fromMs` until `untilMs` of the loop `D` ms, hidden otherwise; no `untilMs` = stays shown
 * to the end of the loop. `fromMs` <= 0 = shown from the first frame. The shared "visible between two times" pattern (corpses,
 * target boxes, the sleeping costume...): the holds make it appear and vanish at once, never fade.
 */
function showCyclopediaBetween(el, D, fromMs, untilMs, opacity = 1) {
  const at = (ms) => Math.min(0.998, Math.max(0, ms / D));
  const on = fromMs > 0
    ? [{ offset: 0, opacity: 0, ...CYCLOPEDIA_SCENE_HOLD }, { offset: at(fromMs), opacity, ...(untilMs == null ? {} : CYCLOPEDIA_SCENE_HOLD) }]
    : [{ offset: 0, opacity, ...(untilMs == null ? {} : CYCLOPEDIA_SCENE_HOLD) }];
  const off = untilMs == null ? [{ offset: 1, opacity }] : [{ offset: at(untilMs), opacity: 0 }, { offset: 1, opacity: 0 }];
  el.animate([...on, ...off], { duration: D, iterations: Infinity });
}

/**
 * The game's target highlight (the actor component's `highlightBorder`): a tile-sized box with a 2px solid border at 60% opacity,
 * drawn under the creature. Red (`hpCriticallyLow`, #ff0000) around the target of the selected creature or of a villain, green
 * (`earth`, #00ff00) around the ally a creature follows (what Sheep heals).
 */
function createCyclopediaTargetBorder(col, row, color) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const border = placeCyclopediaSceneEl(document.createElement('div'), col, row);
  border.style.border = `${(2 * L.cell) / 32}px solid ${color}`;
  border.style.opacity = '0.6';
  border.style.zIndex = String(CYCLOPEDIA_SCENE_Z.ground);
  border.style.pointerEvents = 'none';
  return border;
}

/**
 * Makes a built creature (`buildCyclopediaSceneCaster` result) grow to `grow.scale` over 300ms at `grow.at` ms of the loop `D`,
 * and returns its fit function. It scales around the BOTTOM-RIGHT corner of its tile, where the game anchors every sprite (an actor sits bottom-right on its tile): its feet stay stuck there and it
 * grows up and to the left, away from the corner, so it neither slides off its tile nor drifts to the right. (Scaling the tile around its own centre would swing a 64px sprite, which hangs over the tile, off to the side.)
 */
function growCyclopediaSceneTile(built, D, grow) {
  const at = cyclopediaFrac(grow.at, D, 0.99);
  const end = Math.min(0.995, (grow.at + 300) / D);
  built.tile.animate(
    [{ offset: 0, transform: 'scale(1)', ...CYCLOPEDIA_SCENE_HOLD }, { offset: at, transform: 'scale(1)' },
      { offset: end, transform: `scale(${grow.scale})` }, { offset: 1, transform: `scale(${grow.scale})` }],
    { duration: D, iterations: Infinity }
  );
  built.tile.style.transformOrigin = '100% 100%'; // the tile's bottom-right corner: the feet stay put
  return () => built.fit();
}

/**
 * Allies standing beside the caster (`mates` in the scene data: creature game `id`, tile offset `dx`, `dy`): they only stand
 * (facing south). `grow: { at, scale }` scales one up at `at` ms over 300ms, like the game's `transform: scale()` style on
 * the Turtle Shell's new holder. Returns [{ tile, fit }].
 */
/**
 * A creature that turns into another outfit for a while (the Witch's frog): a second body in `form.outfit` (a game outfit id) on the same
 * tile from `form.at` to `form.until` ms, while the normal body is hidden. Returns the second body ({ tile, fit }).
 */
function buildCyclopediaSceneForm(col, row, D, form, baseTile, createCaster, facing) {
  const body = buildCyclopediaSceneCaster({ casterCol: col, casterRow: row }, () => swapCyclopediaOutfit(createCaster(CYCLOPEDIA_SCENE_ALLY_DUMMY_ID), form.outfit));
  body.tile.style.opacity = '0';
  showCyclopediaBetween(body.tile, D, form.at, form.until);
  holdCyclopediaSceneStill(body.tile, facing);
  const gone = cyclopediaFrac(form.at, D, 0.99);
  const back = Math.min(0.995, Math.max(gone, form.until / D));
  baseTile.animate(
    [{ offset: 0, opacity: 1, ...CYCLOPEDIA_SCENE_HOLD }, { offset: gone, opacity: 0 }, { offset: back, opacity: 0 }, { offset: Math.min(0.998, back + 0.002), opacity: 1 }, { offset: 1, opacity: 1 }],
    { duration: D, iterations: Infinity }
  );
  return body;
}

function buildCyclopediaSceneMates(geo, timeline, mates, createCaster) {
  const D = timeline.duration;
  return mates.map((mate) => {
    // `anchor: 'target'`: `dx` / `dy` count from the target tile, not from the caster (a caster standing in a far corner).
    const [baseCol, baseRow] = mate.anchor === 'target' ? [geo.midCol, geo.midRow] : [geo.casterCol, geo.casterRow];
    const built = buildCyclopediaSceneCaster({ casterCol: baseCol + (mate.dx || 0), casterRow: baseRow + (mate.dy || 0) }, () => (mate.outfit ? swapCyclopediaOutfit(createCaster(CYCLOPEDIA_SCENE_ALLY_DUMMY_ID), mate.outfit) : mate.item ? createCaster({ item: mate.item }) : createCaster(mate.id ?? CYCLOPEDIA_SCENE_ALLY_DUMMY_ID)));
    // `at`: it only appears then (a summon, with its own `teleportBlue` effect); `outfit`: a game outfit id for a creature without a
    // monster id (Troll-Trained Salamander).
    if (mate.at > 0) { built.tile.style.opacity = '0'; showCyclopediaBetween(built.tile, D, mate.at); }
    holdCyclopediaSceneStill(built.tile, mate.facing); // `facing` ('north' | 'south' | 'east' | 'west'): default south
    let corpseTile = null;
    if (mate.dies) {
      // Killed at `dies.at` ms: it is gone and its corpse (item `dies.corpse`, the game's Human corpse by default) lies there.
      // `dies.until`: it is revived then (Ghost's ally) and stands there again.
      const at = cyclopediaFrac(mate.dies.at, D, 0.99);
      const back = Number.isFinite(mate.dies.until) ? cyclopediaFrac(mate.dies.until, D, 0.998) : null;
      // `walk`: from `walk.at` the walking / standing copies below take over, so this one is gone again.
      const gone = mate.walk ? cyclopediaFrac(mate.walk.at, D, 0.998) : null;
      // a mate that only appears at `mate.at` (a summon) is not there before it: this animation replaces the plain show-from-`at` one above
      const appear = mate.at > 0 ? Math.min(at, mate.at / D) : 0;
      built.tile.animate([{ offset: 0, opacity: appear > 0 ? 0 : 1, ...CYCLOPEDIA_SCENE_HOLD }, ...(appear > 0 ? [{ offset: appear, opacity: 1, ...CYCLOPEDIA_SCENE_HOLD }] : []), { offset: at, opacity: 0, ...(back == null ? {} : CYCLOPEDIA_SCENE_HOLD) },
        ...(back == null ? [{ offset: 1, opacity: 0 }]
          : gone == null ? [{ offset: back, opacity: 1, ...CYCLOPEDIA_SCENE_HOLD }, { offset: 1, opacity: 1 }]
            : [{ offset: back, opacity: 1, ...CYCLOPEDIA_SCENE_HOLD }, { offset: gone, opacity: 0, ...CYCLOPEDIA_SCENE_HOLD }, { offset: 1, opacity: 0 }])], { duration: D, iterations: Infinity });
      if (mate.dies.corpse !== false) { // `corpse: false`: it leaves none (Frost Troll's Snowman)
        corpseTile = placeCyclopediaSceneEl(document.createElement('div'), baseCol + (mate.dx || 0), baseRow + (mate.dy || 0));
        corpseTile.style.zIndex = String(CYCLOPEDIA_SCENE_Z.ground);
        corpseTile.style.pointerEvents = 'none';
        corpseTile.appendChild(createCyclopediaCorpseSprite(mate.dies.corpse ?? 111));
        showCyclopediaBetween(corpseTile, D, mate.dies.at, Number.isFinite(mate.dies.until) ? mate.dies.until : null);
      }
    }
    // `walk` { at, steps: [[dCol, dRow], ...] }: from `at` ms it walks tile by tile (straight steps, at its own speed) and then stands
    // facing the way it went (a melee ally going to the enemy it attacks).
    let walker = null;
    if (mate.walk) {
      const w = mate.walk;
      const times = cyclopediaMateStepTimes(mate);
      const facingOf = ([dx, dy]) => (dx ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north'));
      const keys = cyclopediaMateWalkKeys(mate, D); // the path; the phases below are the poses along it
      const phases = [];
      let t = w.at;
      w.steps.forEach((st, i) => {
        const { glideMs, stepMs, wait } = times[i];
        if (wait) { phases.push({ pose: 'stand', facing: i ? facingOf(w.steps[i - 1]) : facingOf(st), from: t, until: t + wait }); t += wait; }
        phases.push({ pose: 'walk', facing: facingOf(st), from: t, until: t + stepMs, glideMs });
        t += stepMs;
      });
      phases.push({ pose: 'stand', facing: facingOf(w.steps[w.steps.length - 1]), from: t, until: null });
      const mateGeo = { casterCol: baseCol + (mate.dx || 0), casterRow: baseRow + (mate.dy || 0) };
      walker = buildCyclopediaSceneWalker(mateGeo, () => (mate.outfit ? swapCyclopediaOutfit(createCaster(CYCLOPEDIA_SCENE_ALLY_DUMMY_ID), mate.outfit) : mate.item ? createCaster({ item: mate.item }) : createCaster(mate.id ?? CYCLOPEDIA_SCENE_ALLY_DUMMY_ID)), D, { phases, keys, glideMs: times[0].glideMs });
      if (!mate.dies) showCyclopediaBetween(built.tile, D, Math.max(mate.at || 0, 0), w.at); // a summon that walks is not there before it appears (`mate.at`)
    }
    // `bouncyFall`: a summon drops onto its tile at `mate.at` the game's way (`bouncyFall 300ms linear`: from 80% of a tile above, it lands at 40%, bounces and settles).
    if (mate.bouncyFall && mate.at > 0) {
      const f = (ms) => cyclopediaFrac(ms, D, 0.998);
      const frames = [[0, -80], [0.1, -70], [0.2, -50], [0.3, -20], [0.4, 0], [0.5, -8], [0.6, -10], [0.8, -8], [0.9, -5], [1, 0]];
      built.tile.animate([{ offset: 0, translate: '0 -80%', ...CYCLOPEDIA_SCENE_HOLD }, ...frames.map(([p, y]) => ({ offset: f(mate.at + p * 300), translate: `0 ${y}%` })), { offset: 1, translate: '0 0' }],
        { duration: D, iterations: Infinity, easing: 'linear' });
    }
    // `pulse` [ms, ...]: the game's `pulse` style (its `pulsate` keyframes: brightness 100% -> 200% and back, 300ms, twice) when it is buffed (a creature on Dragon Lord's fire field).
    // Drawn as a brightness() filter so it does not clash with the opacity animations that show and hide the walking copies.
    if (mate.pulse) {
      const f = (ms) => cyclopediaFrac(ms, D, 0.998);
      const keys = [{ offset: 0, filter: 'opacity(1)', ...CYCLOPEDIA_SCENE_HOLD }];
      mate.pulse.forEach((t) => [0, 150, 300, 450, 600].forEach((d, i) => keys.push({ offset: f(t + d), filter: i % 2 ? 'brightness(2)' : 'brightness(1)' })));
      keys.push({ offset: 1, filter: 'opacity(1)' });
      [built.tile, ...(walker?.tiles || [])].forEach((tile) => tile.animate(keys, { duration: D, iterations: Infinity }));
    }
    // `tint` { at, until?, filter }: a status that colours it from `at` ms, until `until` if given (the game's poison filter on a creature hit by Scorpion's bomb,
    // the ice glow on a lupine until its stunning attack).
    if (mate.tint) {
      const t = mate.tint;
      // `ramp` ms: the filter fades in over that long and, with `until`, back out over the same (the game's `spiderGrayscale`: 10% in, 10% out).
      const at = (ms) => cyclopediaFrac(ms, D, 0.99);
      const keys = t.ramp
        ? [{ offset: 0, filter: 'none', ...CYCLOPEDIA_SCENE_HOLD }, { offset: at(t.at), filter: 'none' }, { offset: at(t.at + t.ramp), filter: t.filter, ...CYCLOPEDIA_SCENE_HOLD },
          ...(t.until ? [{ offset: at(t.until - t.ramp), filter: t.filter }, { offset: at(t.until), filter: 'none', ...CYCLOPEDIA_SCENE_HOLD }, { offset: 1, filter: 'none' }] : [{ offset: 1, filter: t.filter }])]
        : [{ offset: 0, filter: 'none', ...CYCLOPEDIA_SCENE_HOLD }, { offset: cyclopediaFrac(t.at, D, 0.99), filter: t.filter, ...(t.until ? CYCLOPEDIA_SCENE_HOLD : {}) },
          ...(t.until ? [{ offset: cyclopediaFrac(t.until, D, 0.995), filter: 'none' }, { offset: 1, filter: 'none' }] : [{ offset: 1, filter: t.filter }])];
      [built.tile, ...(walker?.tiles || [])].forEach((tile) => tile.animate(keys, { duration: D, iterations: Infinity }));
    }
    // `form` { outfit, at, until }: it turns into another outfit between `at` and `until` ms (an enemy of the Witch's, as a frog).
    const formTimes = mate.form ? { ...mate.form, at: resolveCyclopediaSceneTime(mate.form.at, timeline.flightMs), until: resolveCyclopediaSceneTime(mate.form.until, timeline.flightMs) } : null; // `land+4000` style times, as the dummy's `dummyForm`
    const formBody = formTimes ? buildCyclopediaSceneForm(baseCol + (mate.dx || 0), baseRow + (mate.dy || 0), D, formTimes, built.tile, createCaster, mate.facing) : null;
    const baseFit = mate.grow ? growCyclopediaSceneTile(built, D, mate.grow) : built.fit;
    const fit = walker || formBody ? () => { baseFit(); walker?.fit(); formBody?.fit(); } : baseFit;
    // `shake` { at, factor, ms }: it shakes (the game's `shaking-factor`) when it stops: a creature the Cyclops Drone pushed a short way (--shake 4, 125ms).
    // `hop` { at, ms, shakeMs }: the game's `bounceJump` (a hop up and a smaller bounce, `ms` long, linear) with a `shaking` 100ms over its start: a creature the Thalas hook drops next to it after a long pull.
    if (mate.hop) [built.tile, ...(walker?.tiles || [])].forEach((tile) => animateCyclopediaHop(tile, D, mate.hop.at, mate.hop.ms ?? 500, mate.hop.shakeMs ?? 100));
    if (mate.shake) [built.tile, ...(walker?.tiles || [])].forEach((tile) => animateCyclopediaShake(tile, D, [mate.shake.at], mate.shake.factor ?? 1, mate.shake.ms ?? 100));
    return { tile: built.tile, fit, corpseTile, extraTiles: [...(walker?.tiles || []), ...(formBody ? [formBody.tile] : [])] };
  });
}

/**
 * One sprite from a game item sheet (`/assets/ITEM/{id}.webp`: `frames` frames one tile tall and `wTiles` tiles wide, stacked vertically) that
 * steps through its frames once per `loopMs`, the way the game's own animated items do. Shared by ground items and overlays.
 */
/** The blood sheet's crop (cropX, cropY in tiles) for a blood colour: the game's `bloodColor` table (`none` has no mark). */
const CYCLOPEDIA_BLOOD_CROP = { blue: [1, 0], red: [2, 0], orange: [3, 0], green: [0, 1], yellow: [1, 1], white: [2, 1], purple: [3, 1], black: [0, 2] };
/**
 * Blood on the floor of one tile (the game's `hp.bleed`): the splash item 2889 or the pool item 2886, cut to the creature's blood colour from the 4 x 3 sheet, 40% opacity, from `fromMs` until `untilMs`
 * (the end of the loop when none). Added to `grid`.
 */
function addCyclopediaBloodDecal(grid, D, id, col, row, fromMs, untilMs, color = 'red') {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const [cx, cy] = CYCLOPEDIA_BLOOD_CROP[color] || [];
  if (cx === undefined) return; // `none`: nothing on the ground
  const holder = placeCyclopediaSceneEl(document.createElement('div'), col, row);
  holder.style.pointerEvents = 'none';
  holder.style.zIndex = String(CYCLOPEDIA_SCENE_Z.ground);
  const art = document.createElement('div');
  art.style.cssText = `position:absolute;inset:0;opacity:0.4;background:url(${CYCLOPEDIA_SCENE_ASSET_BASE}/ITEM/${id}.webp) -${cx * L.cell}px -${cy * L.cell}px / ${4 * L.cell}px ${3 * L.cell}px no-repeat;image-rendering:pixelated;`;
  holder.appendChild(art);
  holder.style.opacity = '0';
  showCyclopediaBetween(holder, D, fromMs, untilMs);
  grid.appendChild(holder);
}

/**
 * A corpse lying on its tile (the game's `corpseId` item sprite) at its NATIVE size: the item's PNG is as many 32px tiles wide and tall as it is (a Human corpse is one, the Ancient Scarab's is 2 x 2) and, like
 * every item, sits with its BOTTOM-RIGHT on the tile (a bigger one reaches up and left). Sized once the image has loaded.
 */
function createCyclopediaCorpseSprite(id) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const img = document.createElement('img');
  img.alt = '';
  img.src = `${CYCLOPEDIA_SCENE_ASSET_BASE}/ITEM/${id}.webp`;
  img.style.cssText = `position:absolute;left:0;top:0;width:${L.cell}px;height:${L.cell}px;image-rendering:pixelated;max-width:none;`;
  img.onload = () => {
    const [w, h] = [(img.naturalWidth / 32) * L.cell, (img.naturalHeight / 32) * L.cell];
    img.style.left = `${L.cell - w}px`;
    img.style.top = `${L.cell - h}px`;
    img.style.width = `${w}px`;
    img.style.height = `${h}px`;
  };
  return img;
}

/**
 * A game misc sheet whose frames are stacked and timed by CSS keyframes (`at`: percent of `ms` per frame): a 64px sprite anchored on the bottom-right of its tile
 * (2 x 2 tiles, clipped as the game's viewport clips it), played from `startMs` of every loop of `D`. `w` / `frameH` / `sheetH` are the sheet's own pixels.
 */
function createCyclopediaMiscStrip({ src, w, frameH, sheetH, ms, at }, D, startMs) {
  const cell = CYCLOPEDIA_SCENE_LAYOUT.cell;
  const k = cell / 32;
  const url = `${CYCLOPEDIA_SCENE_ASSET_BASE}/misc/${src}.png`;
  probeCyclopediaSceneAsset(`misc ${src}`, url, { ratio: sheetH / w });
  const el = document.createElement('div');
  el.style.cssText = `position:absolute;left:${-cell}px;top:${-cell}px;width:${2 * cell}px;height:${2 * cell}px;`
    + `background:url(${url}) 0 0 / ${w * k}px ${sheetH * k}px no-repeat;image-rendering:pixelated;`;
  const frame = (n, offset) => ({ offset, backgroundPositionY: `${-n * frameH * k}px`, easing: 'step-end' });
  const q = (t) => Math.min(0.999, t / D);
  el.animate([frame(0, 0), ...at.map((pc, n) => frame(n, q(startMs + (pc / 100) * ms))), frame(at.length - 1, 1)], { duration: D, iterations: Infinity });
  return el;
}

function createCyclopediaItemSheet(id, frames = 1, loopMs = 1000, wTiles = 1, keys = null, delay = 0, hTiles = 1) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const n = Math.max(1, frames);
  const w = L.cell * wTiles; // a frame wider or taller than the tile hangs to the left / up: native sprites are anchored bottom-right
  const h = L.cell * hTiles;
  const sheet = document.createElement('div');
  sheet.style.cssText = `position:absolute;left:${L.cell - w}px;top:${L.cell - h}px;width:${w}px;height:${h}px;`
    + `background:url(${CYCLOPEDIA_SCENE_ASSET_BASE}/ITEM/${id}.webp) 0 0 / ${w}px ${h * n}px no-repeat;image-rendering:pixelated;`;
  if (keys) {
    // The game's own schedule for an item whose frames are not evenly timed (the firefly): frame f from percent p of the loop on.
    sheet.animate(
      [...keys.map(([pct, frame]) => ({ offset: pct / 100, backgroundPositionY: `${-h * frame}px`, ...CYCLOPEDIA_SCENE_HOLD })), { offset: 1, backgroundPositionY: `${-h * keys[keys.length - 1][1]}px` }],
      { duration: loopMs, iterations: Infinity, delay, fill: 'both' }
    );
  } else if (n > 1) {
    sheet.animate([{ backgroundPositionY: '0px' }, { backgroundPositionY: `${-h * n}px` }],
      { duration: loopMs, iterations: Infinity, easing: `steps(${n},end)` });
  }
  return sheet;
}

/**
 * Items shown on the caster's tile (`overlays` in the scene data): the game's own item sprites with their own animations, e.g.
 * Tortoise's Turtle Shell. `kind: 'drop'` falls in from the tile above over `ms`, fading out after `fadeDelay` over
 * `fadeMs` (the game's `translateFromAbove` + `fadeOut`); `kind: 'aura'` fades in over `fadeMs` and stays, under the
 * creature. Both start at `at` ms, at opacity `op` (the game's `opacity-50`); `f` frames of one tile loop every `loopMs`.
 * Returns the elements to add to the grid.
 */
function buildCyclopediaSceneOverlays(geo, timeline, overlays) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const D = timeline.duration;
  const f = (ms) => Math.min(0.998, Math.max(0, ms / D));
  return overlays.map((ov) => {
    const baseCol = ov.anchor === 'target' ? geo.midCol : geo.casterCol; // `anchor: 'target'`: offsets from the target tile
    const baseRow = ov.anchor === 'target' ? geo.midRow : geo.casterRow;
    const tile = placeCyclopediaSceneEl(document.createElement('div'), baseCol + (ov.dx || 0), baseRow + (ov.dy || 0));
    tile.style.pointerEvents = 'none';
    tile.style.opacity = '0';
    tile.style.zIndex = String(ov.over ? CYCLOPEDIA_SCENE_Z.effect : ov.kind === 'aura' || ov.kind === 'timed' || ov.kind === 'glow' || ov.kind === 'circle' || ov.kind === 'trap' || ov.kind === 'rune' || ov.kind === 'fade' || ov.ground ? CYCLOPEDIA_SCENE_Z.ground : ov.kind === 'fall' ? CYCLOPEDIA_SCENE_Z.creature : CYCLOPEDIA_SCENE_Z.effect);
    if (ov.kind === 'rune') {
      // Elf's Wild Growth rune (the game's `wildGrowth` item, a 64px sprite at 60% opacity): it fades in over 300ms while it drops in from above (`translateFromTopElastic`,
      // 500ms, linear: it falls, overshoots and settles), stays and is removed at once after `ms` (no fade-out); `ms` is how long it lasts from `at`.
      const sheet = ov.strip ? createCyclopediaMiscStrip(ov.strip, D, ov.at) : createCyclopediaItemSheet(ov.id, ov.f ?? 1, ov.loopMs ?? 1000, ov.w || 2, null, 0, ov.h || 2); // `f` frames per `loopMs` for an animated one (the Dwarf's barrel: 4 per 200ms)
      tile.appendChild(sheet);
      tile.style.opacity = '1';
      const op = ov.op ?? 0.6;
      sheet.style.opacity = '0';
      // the rune fades in as it falls, stays, and is removed at once when the root ends (no fade-out: the entity is removed from the grid)
      const ramp = (from, to, t0, ms) => [0.25, 0.5, 0.75, 1].map((p) => ({ offset: f(t0 + p * ms), opacity: from + (to - from) * p }));
      const fadeMs = ov.fadeMs ?? 300; // `fadeMs` / `dropMs` / `drop: 'soft'`: the Dwarf's barrel (fadeIn 500ms + translateFromTopElasticSoft 600ms: it starts half a tile up and falls late)
      const dropMs = ov.dropMs ?? 500;
      sheet.animate([{ offset: 0, opacity: 0, ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(ov.at), opacity: 0, easing: 'linear' }, ...ramp(0, op, ov.at, fadeMs).map((k) => ({ ...k, easing: 'linear' })),
        ...(ov.outMs
          ? [{ offset: f(ov.at + ov.ms), opacity: op, easing: 'ease-out' }, { offset: f(ov.at + ov.ms + ov.outMs), opacity: 0 }, { offset: 1, opacity: 0 }] // `outMs`: it fades out (the Geomancer's stones, 700ms)
          : [{ offset: f(ov.at + ov.ms), opacity: op, ...CYCLOPEDIA_SCENE_HOLD }, { offset: Math.min(0.999, f(ov.at + ov.ms) + 0.0005), opacity: 0 }, { offset: 1, opacity: 0 }])], { duration: D, iterations: Infinity, easing: 'linear' });
      if (ov.dx === -1 && ov.dy === -1) { cyclopediaSceneLog('rune', () => ({ atMs: ov.at, lastsMs: ov.ms, removedAtMs: ov.at + ov.ms, loopMs: D })); }
      if (ov.strip) return tile; // its fall is in its own sheet
      const first = ov.drop === 'soft' ? -50 : -100;
      const drop = [[0, first], [0.4, first], [0.6, 11.75], [0.62, 9.27], [0.7, -2.39], [0.72, -2.35], [0.8, 0.39], [0.82, 0.52], [0.9, -0.1], [0.92, -0.08], [1, 0]];
      sheet.animate([{ offset: 0, translate: `0 ${first}%`, ...CYCLOPEDIA_SCENE_HOLD }, ...drop.map(([p, y]) => ({ offset: f(ov.at + p * dropMs), translate: `0 ${y}%` })), { offset: 1, translate: '0 0' }],
        { duration: D, iterations: Infinity, easing: 'linear' });
      return tile;
    }
    if (ov.kind === 'trap') {
      // The Hunter's trap (the game's `hunterTrap` item: `/assets/misc/trap-spritesheet.png`, 4 frames of 32px stacked): it lies open on its tile from `at`; when something steps on it (`closeAt`) it SNAPS shut
      // (`trap-close`, 200ms, steps(3): frames 0 -> 3, held shut). The game re-arms it (frame 0 again) after the Hunter's next cast: not drawn.
      const sheet = document.createElement('div');
      sheet.style.cssText = `position:absolute;inset:0;background:url(${CYCLOPEDIA_SCENE_ASSET_BASE}/misc/trap-spritesheet.png) 0 0 / ${L.cell}px ${4 * L.cell}px no-repeat;image-rendering:pixelated;`;
      tile.appendChild(sheet);
      tile.style.opacity = '1';
      const close = ov.closeAt;
      sheet.animate([{ offset: 0, backgroundPositionY: '0px', ...CYCLOPEDIA_SCENE_HOLD }, ...(Number.isFinite(close) ? [{ offset: f(close), backgroundPositionY: '0px', easing: 'steps(3,end)' }, { offset: f(close + 200), backgroundPositionY: `${-3 * L.cell}px` }] : []), { offset: 1, backgroundPositionY: Number.isFinite(close) ? `${-3 * L.cell}px` : '0px' }], { duration: D, iterations: Infinity });
      showCyclopediaBetween(tile, D, ov.at, null);
      return tile;
    }
    if (ov.kind === 'chipKnife') {
      // Amazon's pulled knife (the game's `chippingKnife`, 1000ms linear, on the tile ABOVE the target, right edge on the tile): the `orcleaderknife` picture spins up and over to the right and falls away
      // (translate and rotate keyframes read from the game's stylesheet), fading out in the last 40%. A glow follows it: crimson, or the energy colour when two knives were pulled (`strong`).
      const pic = document.createElement('div');
      const glow = ov.strong ? (gameColor('energy') || '#a020f0') : '#dc143c';
      pic.style.cssText = `position:absolute;left:0;top:${-L.cell}px;width:${L.cell}px;height:${L.cell}px;background:url(${CYCLOPEDIA_SCENE_ASSET_BASE}/misc/orcleaderknife.png) 0 0 / 100% 100% no-repeat;image-rendering:pixelated;filter:drop-shadow(0 0 5px ${glow});opacity:0;`;
      tile.appendChild(pic);
      tile.style.opacity = '1';
      const frames = [[0, 'translate(0,0) rotate(0deg)', 1], [200, 'translate(90%,-100%) rotate(432deg)', 1], [400, 'translate(170%,-90%) rotate(792deg)', 1], [600, 'translate(220%,40%) rotate(1116deg)', 1],
        [700, 'translate(230%,140%) rotate(1404deg)', 0.5], [800, 'translate(260%,180%) rotate(1656deg)', 0], [1000, 'translate(260%,180%) rotate(1656deg)', 0]];
      pic.animate([{ offset: 0, opacity: 0, transform: frames[0][1], ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(ov.at), opacity: 0, transform: frames[0][1] },
        ...frames.map(([ms, transform, opacity]) => ({ offset: f(ov.at + ms), opacity, transform })), { offset: 1, opacity: 0 }], { duration: D, iterations: Infinity, easing: 'linear' });
      return tile;
    }
    if (ov.kind === 'float') {
      // Elf Arcanist's ritual book (the game's `bookstand-arcanist` JSX: the `ritualBookstand` item, 64px, hung bottom-right on the tile above the caster): it fades in while it
      // slides down over 300ms (`fadeInDownwards`), bobs 7% of its height every 1.5s (`floating2`) and, `ms` after `at`, fades out while it rises over 300ms (`fadeOutUpwards`).
      // The three animations move the same property, so the keyframes are sampled every 25ms (the in and out use the `ease` curve, approximated by a smoothstep).
      // Options: `inMs` (the slide-in length, default 300), `bobDelay` (the bobbing starts that long after `at`), `pulse` (the game's `pulsate`: brightness 100% -> 200% -> 100%, 300ms, twice, from `at`),
      // `src` (a picture under /assets, one tile or `w` x `h` tiles, instead of the item sheet `id`: Orc Leader's knife, /assets/misc/orcleaderknife.png).
      const hPx = L.cell * (ov.h || 1);
      const inMs = ov.inMs ?? 300;
      if (ov.src) {
        const pic = document.createElement('div');
        const [pw, ph] = [L.cell * (ov.w || 1), hPx];
        pic.style.cssText = `position:absolute;left:${L.cell - pw}px;top:${L.cell - ph}px;width:${pw}px;height:${ph}px;background:url(${CYCLOPEDIA_SCENE_ASSET_BASE}/${ov.src}) 0 0 / 100% 100% no-repeat;image-rendering:pixelated;`;
        tile.appendChild(pic);
      } else {
        tile.appendChild(createCyclopediaItemSheet(ov.id, ov.f, ov.loopMs, ov.w || 1, null, 0, ov.h || 1));
      }
      const ease = (p) => p * p * (3 - 2 * p);
      const keysF = [{ offset: 0, opacity: 0, translate: `0 ${-hPx}px`, ...CYCLOPEDIA_SCENE_HOLD }];
      for (let t = ov.at; t <= ov.at + ov.ms + 300; t += 25) {
        const rise = t < ov.at + inMs ? 1 - ease((t - ov.at) / inMs) : t > ov.at + ov.ms ? ease((t - ov.at - ov.ms) / 300) : 0;
        const bobT = Math.max(0, t - ov.at - (ov.bobDelay || 0));
        const bob = (1 - Math.cos((2 * Math.PI * (bobT % 1500)) / 1500)) / 2;
        const op = t < ov.at + inMs ? ease((t - ov.at) / inMs) : t > ov.at + ov.ms ? 1 - ease((t - ov.at - ov.ms) / 300) : 1;
        const pulse = ov.pulse && t - ov.at < 600 ? 1 + (1 - Math.cos((2 * Math.PI * ((t - ov.at) % 300)) / 300)) / 2 : 1;
        keysF.push({ offset: f(t), opacity: op, translate: `0 ${-(rise * hPx + 0.07 * hPx * bob)}px`, ...(ov.pulse ? { filter: `brightness(${pulse})` } : {}) });
      }
      keysF.push({ offset: Math.min(0.999, f(ov.at + ov.ms + 300) + 0.0005), opacity: 0, translate: `0 ${-hPx}px` }, { offset: 1, opacity: 0, translate: `0 ${-hPx}px` });
      tile.animate(keysF, { duration: D, iterations: Infinity, easing: 'linear' });
      return tile;
    }
    if (ov.kind === 'bonk') {
      // The Knight's weapon bonk (the game's `ekBonk`, 1000ms ease-in): the weapon (item `id`, one tile, bottom-right on the tile above the hit creature) fades in while it lifts and tilts
      // (30%: 40% of its height up, 8deg; 37%: 48% up, 11deg), is gone by 55% and has swung away by the end. Once per hit, from `at`.
      tile.appendChild(createCyclopediaItemSheet(ov.id, 1, 1000, 1, null, 0, 1));
      const c = L.cell;
      const key = (p, opacity, y, rot, ease = 'ease-in') => ({ offset: f(ov.at + p * 1000), opacity, transform: `translateY(${y * c}px) rotate(${rot}deg)`, easing: ease });
      tile.animate([{ offset: 0, opacity: 0, transform: 'translateY(0) rotate(0deg)', ...CYCLOPEDIA_SCENE_HOLD }, key(0, 0, 0, 0), key(0.3, 1, -0.4, 8), key(0.35, 1, -0.45, 10), key(0.37, 1, -0.48, 11), key(0.55, 0, -0.5, 60), key(1, 0, -0.5, 60, 'steps(1,end)'),
        { offset: 1, opacity: 0, transform: 'translateY(0) rotate(0deg)' }], { duration: D, iterations: Infinity });
      return tile;
    }
    if (ov.kind === 'dark' || ov.kind === 'haze') {
      // Omruc's darkness (the game's `lO` entity: a black box over the whole board at 40%, its opacity fading in and out over 400ms): from `at` until `until`.
      const clip = document.createElement('div');
      clip.style.cssText = `position:absolute;left:${-geo.casterCol * L.cell}px;top:${-geo.casterRow * L.cell}px;width:${geo.cols * L.cell}px;height:${geo.rowsN * L.cell}px;pointer-events:none;opacity:0;`
        + (ov.image ? `background:url(${CYCLOPEDIA_SCENE_ASSET_BASE}/${ov.image}) 0 0 / 100% 100% no-repeat;` : 'background:rgba(0,0,0,0.4);'); // `image`: a picture over the board instead of the black layer (the Pale Count's red haze)
      tile.appendChild(clip);
      tile.style.opacity = '1';
      clip.animate([{ offset: 0, opacity: 0, ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(ov.at), opacity: 0, easing: 'ease-out' }, { offset: f(ov.at + 400), opacity: 1, ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(ov.until), opacity: 1, easing: 'ease-out' },
        { offset: f(ov.until + 400), opacity: 0 }, { offset: 1, opacity: 0 }], { duration: D, iterations: Infinity });
      return tile;
    }
    if (ov.kind === 'roar') {
      // Orc Warlord's war cry ring (the game's `ox` entity): a round box as wide as the whole board with a 2px ally-green border (70%) and a faint white radial fill, centred on the caster,
      // that grows from nothing to 160% and fades out to 200% over 500ms (`warlordRoar`, ease-in), once from `at`.
      const size = L.cell * geo.cols;
      // The game's board clips it: the ring lives in a box the size of the grid (placed over it from the caster's tile) that cuts off everything outside.
      const clip = document.createElement('div');
      clip.style.cssText = `position:absolute;left:${-geo.casterCol * L.cell}px;top:${-geo.casterRow * L.cell}px;width:${geo.cols * L.cell}px;height:${geo.rowsN * L.cell}px;overflow:hidden;pointer-events:none;`;
      const ring = document.createElement('div');
      ring.style.cssText = `position:absolute;left:${geo.casterCol * L.cell + (L.cell - size) / 2}px;top:${geo.casterRow * L.cell + (L.cell - size) / 2}px;width:${size}px;height:${size}px;box-sizing:border-box;border-radius:50%;`
        + 'border:2px solid rgba(96,192,96,0.7);background:radial-gradient(#ffffff30,#ffffff10);pointer-events:none;opacity:0;';
      clip.appendChild(ring);
      tile.appendChild(clip);
      tile.style.opacity = '1';
      ring.animate([{ offset: 0, opacity: 0, transform: 'scale(0)', ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(ov.at), opacity: 1, transform: 'scale(0)', easing: 'ease-in' }, { offset: f(ov.at + 400), opacity: 1, transform: 'scale(1.6)' },
        { offset: f(ov.at + 500), opacity: 0, transform: 'scale(2)', ...CYCLOPEDIA_SCENE_HOLD }, { offset: 1, opacity: 0, transform: 'scale(2)' }], { duration: D, iterations: Infinity });
      return tile;
    }
    if (ov.kind === 'say') {
      // A creature's spoken line (the game's `ti` text entity: its pixel font, palette colour `color` (default `sound`, orange), centred on the tile, lasting `ms` (3000) and fading out
      // over the last 200ms (from ms - 250); it shakes into place (`superImpact`, 300ms: 6px down, 3 up, 2 down, 1 up, 0) at `at`).
      const k = L.cell / 32;
      const text = document.createElement('span');
      text.textContent = ov.text;
      styleCyclopediaOutlinedText(text, ov.color || '#ff6600', (ov.size || 11) * k);
      text.style.cssText += ';position:absolute;left:50%;top:50%;white-space:nowrap;pointer-events:none;';
      const shake = document.createElement('div');
      shake.style.cssText = 'position:absolute;inset:0;';
      shake.appendChild(text);
      text.style.transform = 'translate(-50%,-50%)';
      tile.appendChild(shake);
      tile.style.opacity = '1';
      const ms = ov.ms ?? 3000;
      text.animate([{ offset: 0, opacity: 0, ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(ov.at), opacity: 1, ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(ov.at + Math.max(ms - 250, 0)), opacity: 1 },
        { offset: f(ov.at + Math.max(ms - 250, 0) + 200), opacity: 0, ...CYCLOPEDIA_SCENE_HOLD }, { offset: 1, opacity: 0 }], { duration: D, iterations: Infinity });
      shake.animate([{ offset: 0, translate: '0 6px', ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(ov.at), translate: '0 6px' }, { offset: f(ov.at + 120), translate: `0 ${-3 * k}px` }, { offset: f(ov.at + 180), translate: `0 ${2 * k}px` },
        { offset: f(ov.at + 240), translate: `0 ${-1 * k}px` }, { offset: f(ov.at + 300), translate: '0 0' }, { offset: 1, translate: '0 0' }], { duration: D, iterations: Infinity });
      return tile;
    }
    if (ov.kind === 'circle') {
      // Polar Bear's snow circle (the game's `Aura`): a round box `ov.tiles` across (160 game px = 5 tiles) with a 3px border and a faint fill, zooming in from nothing and fading
      // in over 300ms from `at`, gone at `until`.
      const size = L.cell * ov.tiles;
      const disc = document.createElement('div');
      disc.style.cssText = `position:absolute;left:${(L.cell - size) / 2}px;top:${(L.cell - size) / 2}px;width:${size}px;height:${size}px;box-sizing:border-box;border-radius:50%;`
        + `border:3px solid ${ov.border};background:${ov.fill};pointer-events:none;opacity:0;`;
      // `whirl` (the Yeti's snowstorm): three layers of the game's snow-particle sheet spin inside it (`animate-spinningGlowing`, 0.7s / 1.2s / 2.2s a turn), blurred with a black glow
      // and clipped to a ring with a hole in the middle, so the whole circle looks like a whirlwind.
      if (ov.whirl) {
        const clip = 'polygon(100% 50%, 100% 100%, 0 100%, 0 0, 100% 0, 100% 50%, 56% 50%,55.48% 47.56%,54.01% 45.54%,51.85% 44.29%,49.37% 44.03%,47% 44.8%,45.15% 46.47%,44.13% 48.75%,44.13% 51.25%,45.15% 53.53%,47% 55.2%,49.37% 55.97%,51.85% 55.71%,54.01% 54.46%,55.48% 52.44%,56% 50%)';
        [0.7, 1.2, 2.2].forEach((secs) => {
          const layer = document.createElement('div');
          layer.className = 'absolute inset-0 size-full animate-spinningGlowing rounded-full';
          layer.style.cssText = `animation-duration:${secs}s;filter:blur(3px) drop-shadow(0 0 5px black);clip-path:${clip};background-image:url(${CYCLOPEDIA_SCENE_ASSET_BASE}/filters/snowparticles.svg);`;
          disc.appendChild(layer);
        });
      }
      tile.appendChild(disc);
      tile.style.opacity = '1';
      const end = ov.until ?? D;
      if (ov.still) { // the game's `transition-opacity` (150ms), no zoom
        disc.animate([{ offset: 0, opacity: 0, ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(ov.at || 0), opacity: 0 }, { offset: f((ov.at || 0) + 150), opacity: 1 }, { offset: f(end), opacity: 1 }, { offset: f(end + 150), opacity: 0 }, { offset: 1, opacity: 0 }], { duration: D, iterations: Infinity });
        return tile;
      }
      disc.animate([{ offset: 0, opacity: 0, transform: 'scale(0)', ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(ov.at || 0), opacity: 0, transform: 'scale(0)' },
        { offset: f((ov.at || 0) + 300), opacity: 1, transform: 'scale(1)', ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(end), opacity: 0, transform: 'scale(1)' }, { offset: 1, opacity: 0, transform: 'scale(1)' }], { duration: D, iterations: Infinity });
      return tile;
    }
    if (ov.kind === 'glow') {
      // Deer's lamp (the game's `UtevoLux` area effect): a disc of `ov.color` centred on the tile, `ov.range` x 80 game px across (80 / 32 = 2.5 tiles per range), a radial
      // gradient (colour to 25%, then fading out by 70%), growing from nothing (`zoom-in-0`) and fading in from `at` ms.
      const size = L.cell * 2.5 * ov.range;
      const disc = document.createElement('div');
      disc.style.cssText = `position:absolute;left:${(L.cell - size) / 2}px;top:${(L.cell - size) / 2}px;width:${size}px;height:${size}px;pointer-events:none;`
        + `background:radial-gradient(circle at center, ${ov.color} 0%, ${ov.color} 25%, transparent 70%);opacity:0;`;
      tile.appendChild(disc);
      tile.style.opacity = '1';
      disc.animate([{ offset: 0, opacity: 0, transform: 'scale(0)', ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(ov.at || 0), opacity: 0, transform: 'scale(0)' },
        { offset: f((ov.at || 0) + 300), opacity: 1, transform: 'scale(1)' }, { offset: 1, opacity: 1, transform: 'scale(1)' }], { duration: D, iterations: Infinity });
      return tile;
    }
    if (ov.kind === 'ping') {
      // The Ghoul's pulse: a radial gradient circle (`ov.size` px of a 32px tile) that expands to double size and fades over 1s (the
      // game's `animate-ping`: 75% -> scale 2 / opacity 0, cubic-bezier(0, 0, .2, 1)), once per pulse in `ov.at` (a list of ms).
      const size = ((ov.size || 52) * L.cell) / 32;
      const disc = document.createElement('div');
      disc.style.cssText = `position:absolute;left:${(L.cell - size) / 2}px;top:${(L.cell - size) / 2}px;width:${size}px;height:${size}px;`
        + `border-radius:50%;background:radial-gradient(circle at center, ${ov.color} 0%, ${ov.color} 30%, transparent 70%);opacity:0;pointer-events:none;`;
      tile.appendChild(disc);
      tile.style.opacity = '1';
      const times = Array.isArray(ov.at) ? ov.at : [ov.at];
      const keysP = [{ offset: 0, opacity: 0, transform: 'scale(1)', ...CYCLOPEDIA_SCENE_HOLD }];
      times.forEach((t) => {
        keysP.push({ offset: f(t), opacity: 1, transform: 'scale(1)', easing: 'cubic-bezier(0,0,0.2,1)' });
        keysP.push({ offset: f(t + ov.ms * 0.75), opacity: 0, transform: 'scale(2)', ...CYCLOPEDIA_SCENE_HOLD });
      });
      keysP.push({ offset: 1, opacity: 0, transform: 'scale(1)' });
      disc.animate(keysP, { duration: D, iterations: Infinity });
      return tile;
    }
    const sheet = createCyclopediaItemSheet(ov.id, ov.f, ov.loopMs, ov.w || 1, ov.keys, ov.delay || 0, ov.h || 1); // `w` / `h`: frame size in tiles
    if (ov.mirror) sheet.style.transform = 'scaleX(-1)';
    tile.appendChild(sheet);
    if (ov.filter) sheet.style.filter = ov.filter;
    if (ov.kind === 'loop') { tile.style.opacity = '0'; showCyclopediaBetween(tile, D, ov.at || 0, ov.until ?? null, ov.op ?? 1); return tile; } // an animated item that stays (from `at`)
    const op = ov.op ?? 1;
    // `held`: already on when the loop starts (a shell worn from the start): lit from the first frame, until `until` if given.
    // `timed`: appears at `at`, fully visible for 80% of `ms`, then fades out (the game's `fadeOutAtEnd`): Spider's webs for the stun.
    // `fall`: drops in from the tile above over 300ms (the game's `bouncyFall 300ms linear`), stays until `at + ms`, then fades out over
    // 330ms (Snake's statues).
    const keys = ov.kind === 'fall'
      ? [{ offset: 0, opacity: 0, transform: `translateY(${-L.cell}px)`, ...CYCLOPEDIA_SCENE_HOLD },
        { offset: f(ov.at), opacity: 1, transform: `translateY(${-L.cell}px)` },
        { offset: f(ov.at + 300), opacity: 1, transform: 'translateY(0)' },
        { offset: f(ov.at + ov.ms - 330), opacity: 1, transform: 'translateY(0)' },
        { offset: f(ov.at + ov.ms), opacity: 0, transform: 'translateY(0)' },
        { offset: 1, opacity: 0, transform: 'translateY(0)' }]
      : ov.kind === 'fade'
      // `fade`: an entity that fades in over `fadeMs` from `at` (the game's `fadeIn`, `ease` default ease-in), stays, fades out over `outMs` from `outAt` (`fadeOut`, `outEase` default ease-in) and is gone:
      // the ritual candles, the Orc Shaman's dust cloud. `drift` { from: [x, y], to: [x, y] } (percent of its own size) slides it while it fades in and keeps the end position (`fadeInCloud`).
      ? (() => {
        const [d0, d1] = ov.drift ? [ov.drift.from, ov.drift.to] : [[0, 0], [0, 0]];
        const at = (p) => ({ translate: `${p[0]}% ${p[1]}%` });
        return [{ offset: 0, opacity: 0, ...at(d0), ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(ov.at), opacity: 0, ...at(d0), easing: ov.ease || 'ease-in' }, { offset: f(ov.at + ov.fadeMs), opacity: op, ...at(d1), ...CYCLOPEDIA_SCENE_HOLD },
          { offset: f(ov.outAt), opacity: op, ...at(d1), easing: ov.outEase || 'ease-in' }, { offset: f(ov.outAt + ov.outMs), opacity: 0, ...at(d1) }, { offset: 1, opacity: 0, ...at(d1) }];
      })()
      : ov.kind === 'timed'
      ? [{ offset: 0, opacity: 0, ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(ov.at), opacity: 1, ...CYCLOPEDIA_SCENE_HOLD },
        { offset: f(ov.at + ov.ms * 0.8), opacity: 1 }, { offset: f(ov.at + ov.ms), opacity: 0 }, { offset: 1, opacity: 0 }]
      : ov.held
      ? [{ offset: 0, opacity: op, ...CYCLOPEDIA_SCENE_HOLD }, ...(Number.isFinite(ov.until) ? [{ offset: f(ov.until), opacity: 0 }] : []), { offset: 1, opacity: Number.isFinite(ov.until) ? 0 : op }]
      : ov.kind === 'drop'
      ? [{ offset: 0, opacity: 0, transform: `translateY(${-L.cell}px)`, ...CYCLOPEDIA_SCENE_HOLD },
        { offset: f(ov.at), opacity: op, transform: `translateY(${-L.cell}px)` },
        { offset: f(ov.at + ov.fadeDelay), opacity: op, transform: `translateY(${-L.cell * (1 - ov.fadeDelay / ov.ms)}px)` },
        { offset: f(ov.at + ov.ms), opacity: 0, transform: 'translateY(0)', ...CYCLOPEDIA_SCENE_HOLD },
        { offset: 1, opacity: 0, transform: 'translateY(0)' }]
      : [{ offset: 0, opacity: 0, ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(ov.at), opacity: 0 },
        // `until`: the aura goes when the holder dies (the game removes it at once); the hold keeps it fully lit until then.
        ...(Number.isFinite(ov.until)
          ? [{ offset: f(ov.at + ov.fadeMs), opacity: op, ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(ov.until), opacity: 0 }, { offset: 1, opacity: 0 }]
          : [{ offset: f(ov.at + ov.fadeMs), opacity: op }, { offset: 1, opacity: op }])];
    // a drift is a percentage of the SPRITE (w x h cells), not of the one-cell tile: it moves the sheet, the opacity stays on the tile
    if (ov.kind === 'fade' && ov.drift) {
      const [sw, sh] = [(ov.w || 1) * L.cell, (ov.h || 1) * L.cell];
      sheet.animate(keys.map(({ translate, offset, easing }) => { const [px, py] = translate.split(' ').map((v) => parseFloat(v)); return { offset, easing, transform: `translate(${(px * sw) / 100}px,${(py * sh) / 100}px)` }; }), { duration: D, iterations: Infinity });
      tile.animate(keys.map(({ translate, ...rest }) => rest), { duration: D, iterations: Infinity });
      return tile;
    }
    tile.animate(keys, { duration: D, iterations: Infinity });
    return tile;
  });
}

/**
 * An item lying on the ground next to the target (`ground` in the scene data: item sprite `id`, `f` animation frames of one tile
 * each, one loop per `ms`, offset `dx`, `dy` tiles from the target): the Orc Spearman's spear after the throw. It animates
 * the way the game's item sheet does (steps through its frames). With `pickupAt` it is picked up then (gone until the next
 * throw starts); without, it stays on the ground.
 */
function buildCyclopediaSceneGroundItem(geo, timeline, gd) {
  const tile = placeCyclopediaSceneEl(document.createElement('div'), geo.midCol + (gd.dx || 0), geo.midRow + (gd.dy || 0));
  tile.style.zIndex = String(CYCLOPEDIA_SCENE_Z.creature); // same layer as the dummy but added after it: visible even under the tree's overhang
  tile.style.pointerEvents = 'none';
  const sheet = createCyclopediaItemSheet(gd.id, gd.f, gd.ms);
  tile.appendChild(sheet);
  if (Number.isFinite(gd.pickupAt)) {
    // Picked up at `pickupAt`, back on the ground when the next throw starts (`lead`): gone in between.
    const D = timeline.duration;
    const off = Math.min(0.99, Math.max(0, gd.pickupAt) / D);
    const on = Math.min(0.995, Math.max(off, timeline.lead / D));
    tile.animate(
      // `pickupAt` 0 = already picked up when the loop starts (hidden from the first frame).
      [...(off > 0 ? [{ offset: 0, opacity: 1, ...CYCLOPEDIA_SCENE_HOLD }] : []),
        { offset: off, opacity: 0, ...CYCLOPEDIA_SCENE_HOLD }, { offset: on, opacity: 1 }, { offset: 1, opacity: 1 }],
      { duration: D, iterations: Infinity }
    );
  }
  return tile;
}

/** Gives a creature sprite (the preview's `createCaster()` result) another game outfit: the same box with `id-<outfit>` as its sprite. */
function swapCyclopediaOutfit(sprite, outfit) {
  sprite?.querySelectorAll('.outfit').forEach((el) => {
    el.className = el.className.replace(/\bid-\d+\b/, `id-${outfit}`);
  });
  return sprite;
}

/**
 * A creature that turns into another form (Rat -> Cave Rat): a second caster in the other outfit (`tf.outfit` = the game's
 * outfit sprite id) on the caster tile, shown from `tf.at` to `tf.until` (ms) while the normal caster hides; it grows in
 * with a bright flash like the game's `ratGrow`.
 */
function buildCyclopediaSceneTransform(geo, timeline, tf, createCaster, normalTile) {
  const { duration: D } = timeline;
  if (!tf.outfit) {
    // No other form: the creature is gone from `at` to `until` (dies), then fades back in over `fade` ms (Skeleton's revive).
    const gone = cyclopediaFrac(tf.at, D, 0.99);
    // No `until` = it stays dead (Tortoise's holder): back only when the loop restarts.
    const back = Number.isFinite(tf.until) ? Math.min(0.995, Math.max(gone, tf.until / D)) : 0.995;
    const shown = Math.min(0.998, back + (tf.fade || 0) / D);
    normalTile.animate(
      [{ offset: 0, opacity: 1, ...CYCLOPEDIA_SCENE_HOLD }, { offset: gone, opacity: 0 }, { offset: back, opacity: 0 }, { offset: shown, opacity: 1 }, { offset: 1, opacity: 1 }],
      { duration: D, iterations: Infinity }
    );
    if (!tf.corpse) return null;
    // The corpse (the game's `corpseId` item sprite, one tile) lies where it died until the revive.
    const corpse = placeCyclopediaSceneEl(document.createElement('div'), geo.casterCol, geo.casterRow);
    corpse.style.zIndex = String(CYCLOPEDIA_SCENE_Z.ground);
    corpse.style.pointerEvents = 'none';
    corpse.style.opacity = '0';
    corpse.appendChild(createCyclopediaCorpseSprite(tf.corpse)); // native size, bottom-right on the tile
    showCyclopediaBetween(corpse, D, tf.at, Number.isFinite(tf.until) ? tf.until : null);
    return { tile: corpse, fit: () => {} };
  }
  const form = buildCyclopediaSceneCaster(geo, () => {
    return swapCyclopediaOutfit(createCaster(), tf.outfit);
  });
  const at = cyclopediaFrac(tf.at, D, 0.99);
  const until = Math.min(0.995, Math.max(at, tf.until / D));
  const grow = Math.min(until, at + 300 / D);
  const hold = CYCLOPEDIA_SCENE_HOLD;
  form.tile.style.opacity = '0';
  form.tile.animate(
    [{ offset: 0, opacity: 0, scale: 1, ...hold }, { offset: at, opacity: 1, scale: 0.5, filter: 'brightness(10)' },
      { offset: (at + grow) / 2, opacity: 1, scale: 0.75, filter: 'brightness(3)' }, { offset: grow, opacity: 1, scale: 1, filter: 'brightness(1)', ...hold },
      { offset: until, opacity: 0, scale: 1 }, { offset: 1, opacity: 0, scale: 1 }],
    { duration: D, iterations: Infinity }
  );
  normalTile.animate(
    [{ offset: 0, opacity: 1, ...hold }, { offset: at, opacity: 0, ...hold }, { offset: until, opacity: 1 }, { offset: 1, opacity: 1 }],
    { duration: D, iterations: Infinity }
  );
  return form;
}

/**
 * Sizes and centres a missile from its own sheet once it loads. The sheet is 3 x 3 frames of 32px (one tile) or 64px
 * (two tiles, the Enchanted Spear), drawn at the game's scale (`cell / 32`); some sheets also do not centre the sprite in
 * its frame (the spear sits in the bottom-right 32px), so the sprite is measured in the frame `dir` and the box shifted to
 * put the sprite, not the frame, on the caster tile. Small offsets (a pixel or two of hand-drawn jitter) are left alone.
 * The box stays hidden until then so a wrong size never flashes.
 */
function placeCyclopediaMissileSprite(missile, url, dir, cell, col, row) {
  const img = new Image();
  img.onload = () => {
    try {
      const f = img.naturalWidth / 3;
      if (!f || img.naturalHeight !== img.naturalWidth) return;
      const M = (cell * f) / 32;
      let ox = 0;
      let oy = 0;
      const canvas = document.createElement('canvas');
      canvas.width = f;
      canvas.height = f;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, -dir.col * f, -dir.row * f);
      const px = ctx.getImageData(0, 0, f, f).data;
      let x0 = f, y0 = f, x1 = -1, y1 = -1;
      for (let y = 0; y < f; y++) for (let x = 0; x < f; x++) {
        if (px[(y * f + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      if (x1 >= 0) {
        const cx = (x0 + x1 + 1) / 2 - f / 2;
        const cy = (y0 + y1 + 1) / 2 - f / 2;
        if (Math.abs(cx) > f / 8 || Math.abs(cy) > f / 8) { ox = cx; oy = cy; }
      }
      Object.assign(missile.style, {
        width: `${M}px`, height: `${M}px`,
        left: `${col * cell + cell / 2 - M / 2 - (ox * M) / f}px`,
        top: `${row * cell + cell / 2 - M / 2 - (oy * M) / f}px`,
        background: `url(${url}) ${-dir.col * M}px ${-dir.row * M}px / ${M * 3}px ${M * 3}px no-repeat`,
        visibility: 'visible'
      });
      cyclopediaSceneLog('missile sized from its sheet', () => ({ url, frame: f, px: M, offCentre: [ox, oy] }));
    } catch (_) { /* sheet not readable: the missile stays hidden */ }
  };
  img.src = url;
}

/**
 * Projectiles (target-anchored only): the game's missile sheet (/assets/MISSILE/{id}.webp, 96x96, eight 32px direction
 * frames in a 3x3 layout), facing from the caster to the target, one after another.
 */
function buildCyclopediaSceneMissiles(geo, timeline) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const TM = CYCLOPEDIA_SCENE_TIMING;
  const { casterCol, casterRow, midCol, midRow } = geo;
  const { duration, missileFlightMs, lead } = timeline;
  let staggered = 0;
  return timeline.missiles.map((missileInfo) => {
    // `to` = [dCol, dRow] offset from the target tile (a spray's side bolts); `sim` = leaves with the previous one.
    const toCol = midCol + (missileInfo.to ? missileInfo.to[0] : 0);
    const toRow = midRow + (missileInfo.to ? missileInfo.to[1] : 0);
    const dir = cyclopediaMissileFrame(casterCol, casterRow, toCol, toRow);
    const dx = (toCol - casterCol) * L.cell;
    const dy = (toRow - casterRow) * L.cell;
    const index = missileInfo.sim ? Math.max(0, staggered - 1) : staggered++;
    const leaveF = (lead + index * TM.missileStagger) / duration;
    const landF = (lead + index * TM.missileStagger + missileFlightMs) / duration;
    const goneF = (lead + index * TM.missileStagger + missileFlightMs + TM.landFlash) / duration;
    return createCyclopediaMissile({ info: missileInfo, fromCol: casterCol, fromRow: casterRow, dx, dy, dir, leaveF, landF, goneF, duration });
  });
}

/**
 * One projectile: the sheet's frame facing `dir`, flying from tile (fromCol, fromRow) by (dx, dy) px, leaving at `leaveF`,
 * landing at `landF` and gone at `goneF` (fractions of the loop `duration`). Shared by the caster's shots and a shooter's.
 */
function createCyclopediaMissile({ info, fromCol, fromRow, dx, dy, dir, leaveF, landF, goneF, duration }) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const url = info.src ? `${CYCLOPEDIA_SCENE_ASSET_BASE}/${info.src}` : `${CYCLOPEDIA_SCENE_ASSET_BASE}/MISSILE/${info.id}.webp`; // `src`: a sheet outside /assets/MISSILE (Thalas's arrows)
  cyclopediaSceneLog('missile', () => ({ name: info.n, id: info.id, url, octant: dir.octant, frame: [dir.col, dir.row] }));
  probeCyclopediaSceneAsset(`missile ${info.n}`, url, { w: 96, h: 96 });
  const missile = document.createElement('div');
  missile.style.cssText = `position:absolute;left:${fromCol * L.cell}px;top:${fromRow * L.cell}px;width:${L.cell}px;height:${L.cell}px;`
    + 'image-rendering:pixelated;pointer-events:none;opacity:0;visibility:hidden;';
  missile.style.zIndex = String(CYCLOPEDIA_SCENE_Z.missile);
  placeCyclopediaMissileSprite(missile, url, dir, L.cell, fromCol, fromRow);
  if (info.filter) missile.style.filter = info.filter; // the game tints some missiles (the Orc Shaman's holy missile: hue-rotate)
  missile.animate(
    // `steps(1,end)` holds the hidden state until it leaves; only when it waits (leaveF > 0): on the first keyframe of an
    // immediate projectile it would also hold the flight (the easing covers the stretch to the next keyframe).
    [{ transform: 'translate(0,0)', opacity: leaveF > 0 ? 0 : 1, offset: 0, ...(leaveF > 0 ? CYCLOPEDIA_SCENE_HOLD : {}) },
      ...(leaveF > 0 ? [{ transform: 'translate(0,0)', opacity: 1, offset: leaveF }] : []),
      { transform: `translate(${dx}px,${dy}px)`, opacity: 1, offset: landF, ...CYCLOPEDIA_SCENE_HOLD },
      { transform: `translate(${dx}px,${dy}px)`, opacity: 0, offset: goneF },
      { transform: 'translate(0,0)', opacity: 0, offset: 1 }],
    { duration, iterations: Infinity, easing: 'linear' }
  );
  return missile;
}

/**
 * A creature that always faces its target, whose target changes over time: one copy per look, shown in its window and turned to face the tile it looks
 * at, with the red target box (the game's highlight of a creature's target) on that tile. `looks`: [{ from = 0, until, at }], `at` = 'caster' or [dCol, dRow]
 * from the target tile; `until` (the last window's end) closes them all, e.g. when the creature dies. Returns { elements, fit }.
 */
function buildCyclopediaSceneLooks(geo, createCaster, D, { col, row, id, looks, until = null }) {
  const elements = [];
  const built = looks.map((look) => {
    const [tc, tr] = look.at === 'caster' ? [geo.casterCol, geo.casterRow] : [geo.midCol + look.at[0], geo.midRow + look.at[1]];
    const [dx, dy] = [tc - col, tr - row];
    const from = look.from || 0;
    const to = look.until == null ? until : (until == null ? look.until : Math.min(look.until, until));
    const copy = buildCyclopediaSceneCaster({ casterCol: col, casterRow: row }, () => createCaster(id));
    holdCyclopediaSceneStill(copy.tile, Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north'));
    showCyclopediaBetween(copy.tile, D, from, to);
    const box = createCyclopediaTargetBorder(tc, tr, '#ff0000');
    showCyclopediaBetween(box, D, from, to, 0.6);
    elements.push(box, copy.tile);
    return copy;
  });
  return { elements, fit: () => built.forEach((b) => b.fit()) };
}

/**
 * A shooter (`attacker` in the scene data: creature game `id`, tile offset `dx`, `dy` from the scene centre, projectile `shot`
 * { n, id }, `aim` = the tile it shoots at from the scene centre (default the centre), `at` ms into the loop): a creature that
 * stands still, faces its target and fires - Ti killing the Skeleton, or Rotworm's ally. Returns { tile, fit, shot }: the creature's tile and the projectile, which lands `flight` ms later.
 */
function buildCyclopediaSceneShooter(geo, timeline, ak, createCaster) {
  const col = geo.midCol + (ak.dx || 0);
  const row = geo.midRow + (ak.dy || 0);
  const creature = buildCyclopediaSceneCaster({ casterCol: col, casterRow: row }, () => createCaster(ak.id));
  const [aimX, aimY] = ak.aim || [0, 0]; // the tile it shoots at, from the scene centre (default: the centre)
  const toAimX = aimX - (ak.dx || 0);
  const toAimY = aimY - (ak.dy || 0);
  const facing = Math.abs(toAimX) >= Math.abs(toAimY) ? (toAimX >= 0 ? 'east' : 'west') : (toAimY > 0 ? 'south' : 'north');
  holdCyclopediaSceneStill(creature.tile, facing);
  const shot = buildCyclopediaSceneFlight(geo, timeline, { shot: ak.shot, from: [ak.dx || 0, ak.dy || 0], to: [aimX, aimY], at: ak.at || 0 });
  // The shooter's target is highlighted red while it aims, until the shot lands (the target dies or is hit).
  const aimBorder = createCyclopediaTargetBorder(geo.midCol + aimX, geo.midRow + aimY, '#ff0000');
  const landMs = (ak.at || 0) + cyclopediaFlightMs(Math.max(Math.abs(toAimX), Math.abs(toAimY)));
  // `aims` [{ from, until, at }]: who it looks at and has as its target over time (`at`: 'caster' or [dCol, dRow] from the target tile), e.g. Ti looks at
  // the Frost Troll, then at the Snowman that taunts it, then at the Frost Troll again. Without it the creature looks at `aim` the whole time.
  let looks = null;
  const firstAt = 0;
  if (ak.aims) {
    looks = buildCyclopediaSceneLooks(geo, createCaster, timeline.duration, { col, row, id: ak.id, looks: ak.aims, until: ak.dies?.at ?? null });
    creature.tile.style.display = 'none';
  } else {
    showCyclopediaBetween(aimBorder, timeline.duration, 0, ak.until ?? landMs, 0.6);
  }
  if (looks) aimBorder.style.display = 'none';
  // `dies` { at, corpse }: killed (by the revived ally): gone from then on, its corpse (item `corpse`, the game's Human corpse by default) lies there.
  let corpseTile = null;
  if (ak.dies) {
    if (!looks) showCyclopediaBetween(creature.tile, timeline.duration, firstAt, ak.dies.at);
    corpseTile = placeCyclopediaSceneEl(document.createElement('div'), col, row);
    corpseTile.style.zIndex = String(CYCLOPEDIA_SCENE_Z.ground);
    corpseTile.style.pointerEvents = 'none';
    corpseTile.appendChild(createCyclopediaItemSheet(ak.dies.corpse ?? 111));
    showCyclopediaBetween(corpseTile, timeline.duration, ak.dies.at);
  }
  return { tile: creature.tile, fit: () => { creature.fit(); looks?.fit(); }, shot, aimBorder, corpseTile, extra: looks ? looks.elements : [] };
}

/**
 * Flight time (ms) of a projectile. The game's missile component plays every missile over the same 225ms (its `xr` constant) whatever the distance, unless a creature sets its own
 * `animationDuration` (the Water Elemental's orb: 130 to 175ms a hop): so the distance does not matter. `tiles` is kept for the callers.
 */
function cyclopediaFlightMs(tiles) {
  void tiles;
  return CYCLOPEDIA_SCENE_TIMING.flight;
}

/**
 * A free-flying projectile (`flights` in the scene data: `shot` { n, id }, tiles `from` and `to` as [dCol, dRow] from the
 * scene centre, `at` ms into the loop): e.g. the rot flying from a dead unit to Rotworm. Also what a shooter fires.
 */
function buildCyclopediaSceneFlight(geo, timeline, flight) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const TM = CYCLOPEDIA_SCENE_TIMING;
  const [fromCol, fromRow] = [geo.midCol + flight.from[0], geo.midRow + flight.from[1]];
  const [toCol, toRow] = [geo.midCol + (flight.to?.[0] ?? 0), geo.midRow + (flight.to?.[1] ?? 0)];
  const dir = cyclopediaMissileFrame(fromCol, fromRow, toCol, toRow);
  const ms = flight.ms ?? cyclopediaFlightMs(Math.max(Math.abs(toCol - fromCol), Math.abs(toRow - fromRow))); // `ms`: a flight with its own duration
  const D = timeline.duration;
  const at = flight.at || 0;
  return createCyclopediaMissile({
    info: flight.shot, fromCol, fromRow, dx: (toCol - fromCol) * L.cell, dy: (toRow - fromRow) * L.cell, dir,
    leaveF: at / D, landF: (at + ms) / D, goneF: (at + ms + TM.landFlash) / D, duration: D
  });
}

/**
 * The steps of a mate's `walk` with their times: [{ glideMs, stepMs }, ...]. A mate buffed on the way (`walk.speedBonusAfter` { step, bonus }: the
 * awakened fire field's +30 speed) walks the steps after `step` faster: the game sets a step's length when it starts, so the buff first counts for the next one.
 */
function cyclopediaMateStepTimes(mate) {
  const w = mate.walk;
  return w.steps.map((_, i) => {
    const bonus = w.speedBonusAfter && i > w.speedBonusAfter.step ? w.speedBonusAfter.bonus : 0;
    // `speed`: a fixed speed (a creature pushed at 255, Wyvern's screech); `speedScale`: a slow (x0.5)
    // a third entry of a step is a pause (ms) BEFORE it: the Bride's heart stands still while she charges her bite
    return { ...cyclopediaSceneStepTimes(w.speed ?? (mate.baseSpeed != null ? (mate.baseSpeed + bonus) * (w.speedScale ?? 1) : null), 280), wait: w.steps[i][2] || 0 };
  });
}

/**
 * A creature's walking step at a speed stat, as the game times it: the glide to the next tile and one walk cycle last `glideMs`
 * (`getStepDuration`); the next step may start `stepMs` after the last (that time in whole ticks, the walk cooldown). Without a speed:
 * `fallbackMs` for both.
 */
function cyclopediaSceneStepTimes(speed, fallbackMs) {
  const db = globalThis.creatureDatabase;
  const glideMs = speed != null && db?.walkStepDurationMs ? db.walkStepDurationMs(speed) : fallbackMs;
  const stepMs = speed != null && db?.walkStepTicks ? db.walkStepTicks(speed) * 62.5 : glideMs;
  return { glideMs, stepMs };
}

/**
 * `casterFlee` { at, from?, speedBonus }: the path of a creature fleeing the target, as the game's flee routine walks it. Each step it takes the
 * tile (north, south, east or west only: creatures never step diagonally) that keeps it farthest from the enemy (best `-1 / distance`);
 * when its own tile wins it stops and faces the enemy. A step lasts the creature's walking step at its speed (+ `speedBonus`: the awakened Wasp's +25). Returns { at, steps: [{ x, y (offset from the caster's
 * tile after the step), facing, from, walkMs (until the next step may start), glideMs (the glide and one walk cycle), waitMs }], endMs, restFacing } or null.
 */
function planCyclopediaSceneFlee(scene, geo) {
  const f = scene.casterFlee;
  if (!f) return null;
  const speed = scene.baseSpeed != null ? scene.baseSpeed + (f.speedBonus || 0) : null;
  const { glideMs, stepMs } = cyclopediaSceneStepTimes(speed, 280);
  // `steps` [[dCol, dRow], ...]: an explicit path instead of the flee routine (a creature that walks on its own: the Firestarter laying its fire trail), at the same step times.
  if (f.steps?.length) {
    let [x, y, t] = [0, 0, f.at || 0];
    // a step may carry its own speed bonus as a third entry ([dCol, dRow, bonus]): Rorc runs at its speed to its target and +100 faster when it flees after the hit
    // a fourth entry is a pause (ms) BEFORE the step: the Black Knight stands to chop a tree and throw its spear between its runs
    const steps = f.steps.map(([dc, dr, bonus, wait]) => {
      x += dc; y += dr; t += wait || 0;
      const own = bonus === undefined || scene.baseSpeed == null ? { glideMs, stepMs } : cyclopediaSceneStepTimes(scene.baseSpeed + bonus, 280);
      const step = { x, y, facing: dc !== 0 ? (dc > 0 ? 'east' : 'west') : (dr > 0 ? 'south' : 'north'), from: t, walkMs: own.stepMs, glideMs: own.glideMs, waitMs: 0 };
      t += own.stepMs;
      return step;
    });
    // `restFacing` in the scene data: it stands facing something else than the way it walked (the Werefox turns to its target)
    return { at: f.at || 0, glideMs, steps, endMs: t, restFacing: f.restFacing ?? steps[steps.length - 1].facing };
  }
  // The enemies it flees from: `from` [[dCol, dRow], ...] from the caster's tile, else the target tile. The game sums -1 / distance over all of them.
  const enemies = (f.from || [[geo.midCol - geo.casterCol, geo.midRow - geo.casterRow]]).map(([dc, dr]) => [geo.casterCol + dc, geo.casterRow + dr]);
  const score = (c, r) => enemies.reduce((sum, [ec, er]) => sum - 1 / Math.hypot(c - ec, r - er), 0);
  let [col, row] = [geo.casterCol, geo.casterRow];
  const steps = [];
  let t = f.at || 0;
  for (let guard = 0; guard < 40; guard++) {
    let best = null;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const [c, r] = [col + dc, row + dr];
        if ((!dc && !dr) || (dc && dr) || c < 0 || r < 0 || c >= geo.cols || r >= geo.rowsN || enemies.some(([ec, er]) => ec === c && er === r)) continue;
        const sc = score(c, r);
        // ties (the game picks one at random): prefer the lower, then the right-hand tile
        if (!best || sc > best.sc + 1e-9 || (Math.abs(sc - best.sc) <= 1e-9 && (dr > best.dr || (dr === best.dr && dc > best.dc)))) best = { dc, dr, sc };
      }
    }
    if (!best || best.sc <= score(col, row) + 1e-9) break;
    col += best.dc; row += best.dr;
    steps.push({ x: col - geo.casterCol, y: row - geo.casterRow, facing: best.dc !== 0 ? (best.dc > 0 ? 'east' : 'west') : (best.dr > 0 ? 'south' : 'north'), from: t, walkMs: stepMs, glideMs, waitMs: 0 });
    t += stepMs;
  }
  // standing at the end it faces the nearest enemy
  const [nc, nr] = enemies.reduce((best, e) => (Math.abs(e[0] - col) + Math.abs(e[1] - row) < Math.abs(best[0] - col) + Math.abs(best[1] - row) ? e : best), enemies[0]);
  const [tx, ty] = [nc - col, nr - row];
  return { at: f.at || 0, glideMs: steps[0]?.glideMs ?? 0, steps, endMs: t, restFacing: Math.abs(tx) >= Math.abs(ty) ? (tx >= 0 ? 'east' : 'west') : (ty > 0 ? 'south' : 'north') };
}

/**
 * The translate keyframes of a planned walk (`planCyclopediaSceneFlee`): the caster's offset from its starting tile over the loop `D`. Shared by the walking copies of the creature and by everything
 * that must follow it (its cooldown / stun / charge bars).
 */
function cyclopediaCasterPathKeys(flee, D) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const at = (ms) => cyclopediaFrac(ms, D, 0.998);
  const cell = (x, y) => `translate(${x * L.cell}px,${y * L.cell}px)`;
  const keys = [{ offset: 0, transform: 'translate(0,0)', ...CYCLOPEDIA_SCENE_HOLD }, { offset: at(flee.at), transform: 'translate(0,0)' }];
  let prev = { x: 0, y: 0, end: flee.at };
  flee.steps.forEach((st) => {
    if (st.from > prev.end + 1) keys.push({ offset: at(st.from), transform: cell(prev.x, prev.y) }); // a pause: hold the last tile until this step starts
    prev = { x: st.x, y: st.y, end: st.from + st.walkMs };
    keys.push({ offset: at(st.from + st.glideMs), transform: cell(st.x, st.y) });
    if (st.walkMs > st.glideMs) keys.push({ offset: at(st.from + st.walkMs), transform: cell(st.x, st.y) });
  });
  const last = flee.steps[flee.steps.length - 1];
  // Without a keyframe at the end the animation would glide back to the start: hold the last tile to the end of the loop.
  if (last) keys.push({ offset: 1, transform: cell(last.x, last.y) });
  return keys;
}

/** The translate keyframes of a walking mate (`mate.walk`), the same path its walking copies take: anything on that creature (its numbers, bars, icons) follows it. */
function cyclopediaMateWalkKeys(mate, D) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const w = mate.walk;
  const times = cyclopediaMateStepTimes(mate);
  const at = (ms) => cyclopediaFrac(ms, D, 0.998);
  const cell = (x, y) => `translate(${x * L.cell}px,${y * L.cell}px)`;
  const keys = [{ offset: 0, transform: 'translate(0,0)', ...CYCLOPEDIA_SCENE_HOLD }, { offset: at(w.at), transform: 'translate(0,0)' }];
  let [x, y, t] = [0, 0, w.at];
  w.steps.forEach((st, i) => {
    const { glideMs, stepMs, wait } = times[i];
    if (wait) { keys.push({ offset: at(t), transform: cell(x, y) }); t += wait; keys.push({ offset: at(t), transform: cell(x, y) }); }
    x += st[0]; y += st[1];
    keys.push({ offset: at(t + glideMs), transform: cell(x, y) });
    if (stepMs > glideMs) keys.push({ offset: at(t + stepMs), transform: cell(x, y) });
    t += stepMs;
  });
  keys.push({ offset: 1, transform: cell(x, y) });
  return keys;
}

/** A creature that only stands: faces `facing` (default south), never walks in place while the scene plays. */
function holdCyclopediaSceneStill(tile, facing = 'south') {
  tile.querySelectorAll('.outfit').forEach((outfit) => {
    outfit.setAttribute('data-scene-still', 'true');
    outfit.classList.remove('moving', 'north', 'south', 'east', 'west');
    outfit.classList.add('idle', facing);
    const img = outfit.querySelector('img.spritesheet');
    if (img) { img.alt = facing; img.style.animationPlayState = 'paused'; }
  });
}

/** The game sets a moving sprite's walk-cycle length to the creature's step duration (`animationDuration` on its <img>): one cycle per step. */
function setCyclopediaSceneWalkCycle(tile, ms) {
  if (!(ms > 0)) return;
  tile.querySelectorAll('.outfit img.spritesheet').forEach((img) => { img.style.animationDuration = `${ms}ms`; });
}

/**
 * A creature that walks and stands in turn along one path. The game shows `moving` while a step lasts and `idle` otherwise, and the sprite
 * only has one state at a time, so one copy of the creature per (pose, facing) is shown in its phases while all follow the same path.
 * `phases`: [{ pose: 'walk' | 'stand', facing, from, until (ms, null = to the end) }], `keys`: the path's translate keyframes (offsets of
 * the loop `D` ms, the last at 1), `glideMs`: the walk cycle's length. Returns { tiles, fit }.
 */
function buildCyclopediaSceneWalker(geo, createCaster, D, { phases, keys, glideMs }) {
  const copies = new Map();
  const built = [];
  phases.forEach(({ pose, facing, from, until, glideMs: phaseGlide }) => {
    const cycleMs = phaseGlide ?? glideMs; // a walk whose speed changes midway (a buffed creature) has walking copies of different cycle lengths
    const key = `${pose}-${facing}-${pose === 'walk' ? cycleMs : 0}`;
    if (!copies.has(key)) {
      const copy = buildCyclopediaSceneCaster(geo, createCaster);
      built.push(copy);
      setCyclopediaSceneFacing(copy.tile, facing);
      if (pose === 'stand') idleCyclopediaSceneCreature(copy.tile);
      else setCyclopediaSceneWalkCycle(copy.tile, cycleMs);
      copies.set(key, { tile: copy.tile, windows: [] });
    }
    copies.get(key).windows.push([from, until]);
  });
  copies.forEach(({ tile, windows }) => {
    tile.animate(keys, { duration: D, iterations: Infinity, easing: 'linear' });
    showCyclopediaWindows(tile, D, windows);
  });
  return { tiles: built.map((b) => b.tile), fit: () => built.forEach((b) => b.fit()) };
}

/** Like holdCyclopediaSceneStill but keeps the way the creature already faces: it just stays in its idle pose while the scene plays. */
function idleCyclopediaSceneCreature(tile) {
  tile.querySelectorAll('.outfit').forEach((outfit) => {
    outfit.setAttribute('data-scene-still', 'true');
    outfit.classList.remove('moving');
    outfit.classList.add('idle');
    const img = outfit.querySelector('img.spritesheet');
    if (img) img.style.animationPlayState = 'paused';
  });
}

/**
 * How the game draws effect sheet `id`, read from its stylesheet (creatureDatabase.getEffectSheet, snapshotted by
 * tools/check-ability-scenes.mjs): a frame is `w` x `h` px (at tile size `cell`) and sits with its BOTTOM-RIGHT on the tile,
 * the sheet holds `n` frames stacked, and `schedule` says which frame shows when (ms from the start); the effect is gone
 * after `ms`. Without data (not snapshotted yet): square tile-sized frames, one every `msPerFrame`, centred on the tile.
 */
function cyclopediaSceneEffectPlan(id, cell, fallbackFrames = 1, opts = {}) {
  const plan = cyclopediaSceneEffectPlanBase(id, cell, fallbackFrames);
  // `ms`: the effect plays for that long instead of its own length (the game sets an `animationDuration` on some); `reverse`: its frames play backwards (`animationDirection: reverse`).
  if (opts.ms && plan.ms) { const k = opts.ms / plan.ms; plan.schedule = plan.schedule.map(({ ms, frame }) => ({ ms: ms * k, frame })); plan.ms = opts.ms; }
  if (opts.reverse && plan.n > 1) { const last = plan.schedule[plan.schedule.length - 1].frame; plan.schedule = plan.schedule.map(({ ms, frame }) => ({ ms, frame: last - frame })); }
  return plan;
}
function cyclopediaSceneEffectPlanBase(id, cell, fallbackFrames = 1) {
  const meta = globalThis.creatureDatabase?.getEffectSheet?.(id) ?? null;
  if (!meta) {
    const n = Math.max(1, fallbackFrames);
    const per = CYCLOPEDIA_SCENE_TIMING.msPerFrame;
    return { meta: false, w: cell, h: cell, sw: cell, n, ms: n * per, schedule: Array.from({ length: n }, (_, i) => ({ ms: i * per, frame: i })) };
  }
  const k = cell / 32;
  const ms = meta.ms || 600;
  let schedule;
  if (meta.keys) schedule = meta.keys.map(([pct, frame]) => ({ ms: (pct / 100) * ms, frame }));
  else if (meta.steps) schedule = Array.from({ length: meta.steps }, (_, i) => ({ ms: (i * ms) / meta.steps, frame: Math.floor(meta.from + (i * (meta.to - meta.from)) / meta.steps) }));
  else schedule = [{ ms: 0, frame: 0 }];
  return { meta: true, w: meta.w * k, h: meta.h * k, sw: (meta.sw || meta.w) * k, n: meta.n, ms, schedule };
}

/** Top-left (px) of a plan's box on tile (col,row): bottom-right on the tile with data, centred without. */
function cyclopediaSceneEffectRect(plan, col, row, cell) {
  if (!plan.meta) return { left: col * cell + cell / 2 - plan.w / 2, top: row * cell + cell / 2 - plan.h / 2 };
  return { left: (col + 1) * cell - plan.w, top: (row + 1) * cell - plan.h };
}

/** Inline CSS of a plan's element (box, sheet as background at frame 0). */
function cyclopediaSceneEffectCss(plan, url, col, row, cell, extra = '') {
  const r = cyclopediaSceneEffectRect(plan, col, row, cell);
  return `position:absolute;width:${plan.w}px;height:${plan.h}px;left:${r.left}px;top:${r.top}px;`
    + `background:url(${url}) 0 0 / ${plan.sw}px ${plan.h * plan.n}px no-repeat;image-rendering:pixelated;opacity:0;pointer-events:none;${extra}`;
}

/** Web Animations keyframes of a plan starting `startMs` into a loop of `durationMs` (visible only while it plays). */
function cyclopediaSceneEffectKeyframes(plan, startMs, durationMs, opacity = 1) {
  const at = (ms) => Math.min(0.998, Math.max(0, ms / durationMs));
  const lastFrame = plan.schedule[plan.schedule.length - 1].frame;
  const keys = [];
  // `steps(1,end)` holds the value until the next keyframe: without it the opacity slides 0 -> 1 over the whole wait (a slow fade-in).
  if (startMs > 0) keys.push({ offset: 0, opacity: 0, backgroundPositionY: '0px', ...CYCLOPEDIA_SCENE_HOLD });
  plan.schedule.forEach(({ ms, frame }) => keys.push({ offset: at(startMs + ms), opacity, backgroundPositionY: `${-frame * plan.h}px`, ...CYCLOPEDIA_SCENE_HOLD }));
  keys.push({ offset: Math.max(at(startMs + plan.ms), keys[keys.length - 1].offset), opacity: 0, backgroundPositionY: `${-lastFrame * plan.h}px` });
  keys.push({ offset: 1, opacity: 0, backgroundPositionY: `${-lastFrame * plan.h}px` });
  return keys;
}

/**
 * Effects: the game's sheets (/assets/EFFECT/{id}.webp, square frames stacked vertically) on the timeline's schedule.
 * A burst effect (`b` in the data: the game's "large*" effects) is one big animation on the origin tile; any other
 * effect covers every tile of the hit area, each tile starting with its stage; an effect on the caster
 * (`w: 'self'`) plays on the caster tile.
 */
function buildCyclopediaSceneEffects(geo, timeline, stageTiles) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const { casterCol, casterRow, midCol, midRow } = geo;
  const { duration } = timeline;
  const stageDelayMs = (geo.stages.length - 1) * CYCLOPEDIA_SCENE_TIMING.stageStagger;
  const areaSpots = [];
  const seen = new Set();
  stageTiles.forEach((tiles, k) => tiles.forEach(([col, row]) => {
    if (seen.has(`${col},${row}`)) return;
    seen.add(`${col},${row}`);
    areaSpots.push([col, row, k * CYCLOPEDIA_SCENE_TIMING.stageStagger]);
  }));
  const out = [];
  timeline.effectPlan.forEach(({ effect, frames, onSelf, startMs, endMs }) => {
    const burst = effect.b === 1;
    // `to` = [dCol, dRow]: plays on the tile that far from the caster (e.g. the heal on the ally next to Tortoise).
    // `tiles` = a list of [dCol, dRow] from the TARGET tile (an area spelled out, when the scene has several casts of different sizes).
    const spots = effect.tiles ? effect.tiles.map(([dx, dy]) => [midCol + dx, midRow + dy, 0]) : effect.to ? [[casterCol + effect.to[0], casterRow + effect.to[1], 0]] : onSelf ? [[casterCol, casterRow, 0]] : burst ? [[midCol, midRow, 0]] : areaSpots;
    // `src`: a sheet outside /assets/EFFECT (the awakened Monk's aura is /assets/misc/monk-aura-awaken.png); its size still comes from the stylesheet.
    const effectUrl = effect.src ? `${CYCLOPEDIA_SCENE_ASSET_BASE}/${effect.src}` : `${CYCLOPEDIA_SCENE_ASSET_BASE}/EFFECT/${effect.id}.webp`;
    // An explicit `sz` is a hand-sized burst (centred, square frames); everything else is drawn the way the game's
    // stylesheet plays the sheet (frame size, frame order, timing, bottom-right on the tile).
    const plan = effect.sz ? null : cyclopediaSceneEffectPlan(effect.id, L.cell, frames, { ms: effect.ms, reverse: effect.reverse });
    if (plan && effect.z) { plan.w *= effect.z; plan.h *= effect.z; plan.sw *= effect.z; } // `z` = the game's `zoom` style on the effect
    const E = L.cell * (effect.sz || L.burstCells);
    cyclopediaSceneLog('effect', () => ({ name: effect.n, id: effect.id, url: effectUrl, frames, burst, fromGameCss: !!plan?.meta, px: plan ? [plan.w, plan.h] : E, tiles: spots.length }));
    probeCyclopediaSceneAsset(`effect ${effect.n}`, effectUrl, plan?.meta ? { w: Math.round(plan.sw / (effect.z || 1) / (L.cell / 32)) } : { ratio: frames });
    spots.forEach(([col, row, delayMs]) => {
      const fx = document.createElement('div');
      if (plan) {
        // `tx` = the game's `translate: <tx*100>% 0` style on the effect (a fraction of the frame width); `ty` lifts it
        // (negative = up, a fraction of the frame height) when the caster is drawn centred on its tile rather than bottom-right.
        // Natively an effect is anchored bottom-right on its actor's TILE (a 32px one sits exactly on it, a 64px one reaches one tile
        // up and left): no shift to centre it on the dummy's art.
        const tx = effect.tx || 0;
        const ty = effect.ty || 0;
        fx.style.cssText = cyclopediaSceneEffectCss(plan, effectUrl, col, row, L.cell,
          (tx || ty ? `translate:${tx * 100}% ${ty * 100}%;` : '') + (effect.filter ? `filter:${effect.filter};` : ''));
        fx.animate(cyclopediaSceneEffectKeyframes(plan, startMs + delayMs, duration, effect.opacity ?? 1), { duration, iterations: Infinity });
        // `grow` { at, to }: the effect holds its size until `at` (a fraction of its length), then scales up to `to` x by its end (the Blue Djinn's burst: the game's `blueDjinnScale`, 1 -> 5 over the last 43% of 700ms).
        if (effect.grow) {
          const t0 = startMs + delayMs;
          const f = (ms) => Math.min(0.998, Math.max(0, ms / duration));
          const len = plan.ms || 700;
          fx.animate([{ offset: 0, scale: '1', ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(t0 + effect.grow.at * len), scale: '1' }, { offset: f(t0 + len), scale: String(effect.grow.to) }, { offset: 1, scale: String(effect.grow.to) }],
            { duration, iterations: Infinity });
        }
        // `glide` { dx, dy, ms }: an effect on a creature that is walking onto this tile: it starts on the tile it came from and moves with it over `ms`
        // (the game draws an effect inside the actor's own moving container).
        if (effect.glide) {
          const g = effect.glide;
          const from = `translate(${-g.dx * L.cell}px,${-g.dy * L.cell}px)`;
          const t0 = startMs + delayMs;
          const f = (ms) => Math.min(0.998, Math.max(0, ms / duration));
          fx.animate([{ offset: 0, transform: from, ...CYCLOPEDIA_SCENE_HOLD }, { offset: f(t0), transform: from }, { offset: f(t0 + g.ms), transform: 'translate(0,0)' }, { offset: 1, transform: 'translate(0,0)' }],
            { duration, iterations: Infinity });
        }
        out.push(fx);
        return;
      }
      const startF = (startMs + delayMs) / duration;
      const endF = ((onSelf || burst ? endMs : endMs - stageDelayMs + delayMs)) / duration;
      fx.style.cssText = cyclopediaCentredBoxCss(col, row, E, L.cell)
        + `background:url(${effectUrl}) 0 0 / ${E}px ${E * frames}px no-repeat;`
        + 'image-rendering:pixelated;opacity:0;pointer-events:none;';
      fx.animate(
        [...(startF > 0 ? [{ offset: 0, opacity: 0, backgroundPositionY: '0px', ...CYCLOPEDIA_SCENE_HOLD }] : []),
          { offset: startF, opacity: 1, backgroundPositionY: '0px', easing: `steps(${frames},end)` },
          { offset: endF - 0.001, opacity: 1, backgroundPositionY: `${-E * frames}px` },
          { offset: endF, opacity: 0, backgroundPositionY: `${-E * frames}px` },
          { offset: 1, opacity: 0, backgroundPositionY: '0px' }],
        { duration, iterations: Infinity }
      );
      out.push(fx);
    });
  });
  // Above the creatures (the game stacks actor / area effects over actors, missiles over both): casters and dummies sit at 1.
  out.forEach((el) => { el.style.zIndex = String(CYCLOPEDIA_SCENE_Z.effect); });
  return out;
}

// ---- Grid and scene ----

/**
 * One grid for the masks of one anchor of an ability (several masks = stages that follow one another, like a wave
 * widening ring by ring): layers bottom to top: floor, hit flash per stage, preview, target ring, caster, projectiles,
 * effects.
 */
/**
 * The creature's regular attacks at its real attack delay (`autoAttack` { delayMs, missile } on a scene part, from the game's class and snapshot): the same attack every
 * `delayMs` (the first one a delay in, as the Elf's arrow was), a missile flight (when it has one) landing as a physical "dmg" with blood on the target. An attack that would
 * land within 400ms of a hit the scene already shows is left out (the ability replaces it there). Only for a scene with a target creature on the board.
 * Returns a scene part with the attacks added to its `numbers`, `flights` and `effects`.
 */
function addCyclopediaSceneAutoAttacks(scene, geo) {
  const aa = scene.autoAttack;
  if (!aa || scene.noAutoAttack || geo.selfAnchored || scene.noDummy || scene.allyTarget || scene.dummyHidden) return scene;
  const dist = Math.max(Math.abs(geo.casterCol - geo.midCol), Math.abs(geo.casterRow - geo.midRow));
  if (!aa.missile && !aa.ranged && dist > 1) return scene; // a MELEE normal attack needs the creature next to its target: one standing far off (a Dragon casting its fireball from the corner) does not strike from there
  const flightMs = aa.missile ? cyclopediaFlightMs(dist) : 0;
  const abilityLand = (scene.lead || 0) + ((scene.missiles || []).length ? cyclopediaFlightMs(dist) : 0);
  const known = [(scene.numbers || []).filter((n) => n.on === 'target' || n.on == null).map((n) => (typeof n.at === 'string' ? abilityLand + (parseInt(n.at.replace(/^[a-z]+/, ''), 10) || 0) : n.at || 0))].flat();
  const endMs = Math.max(2 * aa.delayMs + 400, ...[...(scene.numbers || []), ...(scene.effects || []), ...(scene.flights || [])].map((e) => (Number.isFinite(e.at) ? e.at : 0)), scene.holdMs || 0);
  const attacks = [];
  for (let t = aa.delayMs; t <= endMs; t += aa.delayMs) {
    const land = t + flightMs;
    if (!known.some((k) => Math.abs(k - land) < 400)) attacks.push({ t, land });
  }
  if (!attacks.length) return scene;
  const from = [geo.casterCol - geo.midCol, geo.casterRow - geo.midRow];
  cyclopediaSceneLog('auto attacks', () => ({ delayMs: aa.delayMs, missile: aa.missile?.n ?? null, attackMs: attacks.map((a) => a.land) }));
  return {
    ...scene,
    // `autoAttackAs` { type, crit, noBlood }: the plain attack is not a plain physical hit in this scene (the awakened Elf's arrows at a trapped enemy are true-damage crits)
    numbers: [...(scene.numbers || []), ...attacks.map((a) => ({ at: a.land, kind: 'damage', on: 'target', type: scene.autoAttackAs?.type || aa.type || 'physical', dtype: scene.autoAttackAs?.type || aa.type || 'physical', ...(scene.autoAttackAs?.crit ? { crit: true } : {}) }))],
    flights: [...(scene.flights || []), ...(aa.missile ? attacks.map((a) => ({ shot: aa.missile, from, to: [0, 0], at: a.t })) : [])],
    effects: [...(scene.effects || []), ...(scene.autoAttackAs?.noBlood ? [] : attacks.map((a) => ({ n: 'bleed', id: 1, f: 6, tiles: [[0, 0]], at: a.land })))],
    holdMs: Math.max(scene.holdMs || 0, attacks[attacks.length - 1].land + 700)
  };
}

/**
 * Every ability starts its loop with ONE SECOND of cooldown left: the first cast is at 1s, not earlier. The cast is the scene's `cooldownCastAt`, else its first projectile / effect / `lead`; a scene that casts sooner
 * is moved later as a whole (`warpCyclopediaSceneStart`) by the difference, and the cooldown bar starts that far from full. Scenes without a cooldown, and the push / charge grids (Bear, walls, arena) keep their timing.
 */
const CYCLOPEDIA_SCENE_FIRST_CAST_MS = 1000;
function cyclopediaSceneCastAt(scene) {
  const times = [scene.lead, ...(scene.flights || []).map((fl) => fl.at), ...(scene.effects || []).map((e) => e.at)].filter((t) => Number.isFinite(t));
  return scene.cooldownCastAt ?? (times.length ? Math.min(...times) : 0);
}
function cyclopediaSceneStartShift(scene) {
  if (scene.push || !(scene.cooldownMs > 0)) return 0;
  const castAt = cyclopediaSceneCastAt(scene);
  return castAt > 0 ? Math.max(0, CYCLOPEDIA_SCENE_FIRST_CAST_MS - castAt) : 0; // a cast at 0 was moved by `lead` instead
}
/** Moves everything on `root` that loops over `D` ms later by `S` ms: the loop grows to D + S and every keyframe after the first keeps its distance in ms (the first keyframe is the state the scene starts in). */
function warpCyclopediaSceneStart(root, D, S) {
  if (!(S > 0)) return;
  const D2 = D + S;
  root.getAnimations({ subtree: true }).forEach((anim) => {
    if (typeof CSSAnimation !== 'undefined' && anim instanceof CSSAnimation) return; // sprite walk cycles and the like run on their own clock
    const timing = anim.effect?.getTiming?.();
    if (!timing || timing.iterations !== Infinity || Math.abs(timing.duration - D) > 0.5) return;
    const keys = anim.effect.getKeyframes();
    if (!keys.length) return;
    // a keyframe without an offset is spaced evenly (its computed offset); one at the very start stays there (a state the scene starts in), one at the end stays at the end
    anim.effect.setKeyframes(keys.map(({ computedOffset, ...k }) => { const o = k.offset ?? computedOffset; return { ...k, offset: o <= 0 ? 0 : o >= 1 ? 1 : (o * D + S) / D2 }; }));
    anim.effect.updateTiming({ duration: D2 });
  });
}

function createCyclopediaAbilityGrid(masks, sceneIn, createCaster) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const geo = computeCyclopediaSceneGeometry(masks, sceneIn.range, !sceneIn.range && !(sceneIn.missiles || []).length, Math.max(sceneIn.gridHalf || 0, cyclopediaSceneAreaReach(sceneIn) ? cyclopediaSceneAreaReach(sceneIn) + CYCLOPEDIA_SCENE_LAYOUT.padding : 0), sceneIn.casterOffset || null); // an area spelled out in effect / flash tiles keeps one tile of margin too
  // A scene that casts at once (no explicit times: the extracted ones) starts its attack 1s in (`lead`); one with its own times is moved later as a whole when its loop is first shown (`warpCyclopediaSceneStart`).
  const castsAtOnce = !sceneIn.push && sceneIn.cooldownMs > 0 && cyclopediaSceneCastAt(sceneIn) <= 0;
  const scene = addCyclopediaSceneAutoAttacks(castsAtOnce ? { ...sceneIn, lead: (sceneIn.lead || 0) + CYCLOPEDIA_SCENE_FIRST_CAST_MS } : sceneIn, geo);
  const timeline = computeCyclopediaSceneTimeline(scene, geo);
  // Each stage keeps only the tiles no earlier stage already covers (a ring mask repeats its origin tile).
  const covered = new Set();
  const stageTiles = geo.stages.map((stage) => computeCyclopediaSceneHitTiles(stage, geo)
    .filter((tile) => !covered.has(tile.join(',')))
    .map((tile) => { covered.add(tile.join(',')); return tile; }));
  const { T } = timeline;
  cyclopediaSceneLog('grid', () => ({
    anchor: masks[0].a, stages: geo.stages.map((s) => [s.maskW, s.maskH]), cols: geo.cols, rows: geo.rowsN, cell: L.cell, reach: geo.reach,
    padding: L.padding, originTileIndex: Math.floor(L.boardRows / 2) * L.boardCols + Math.floor(L.boardCols / 2)
  }));
  cyclopediaSceneLog('timing', () => ({
    cooldownMs: scene.cooldownMs ?? null, durationMs: timeline.duration, flightMs: timeline.flightMs,
    activeMs: timeline.activeMs, tilesToTarget: timeline.tilesToTarget
  }));

  const grid = document.createElement('div');
  grid.style.cssText = `position:relative;width:${geo.cols * L.cell}px;height:${geo.rowsN * L.cell}px;overflow:visible;`;

  const floor = buildCyclopediaSceneFloor(geo);
  grid.appendChild(floor.layer);

  // Hit area of an AoE (more than one tile), flashing when the projectile lands; stage k lights up k * stageStagger later and stays
  // lit to the end. A single-target hit gets no flash: the effects on the target show it.
  const isAoe = stageTiles.flat().length > 1;
  (isAoe ? stageTiles : []).forEach((tiles, k) => {
    const landF = T.land + (k * CYCLOPEDIA_SCENE_TIMING.stageStagger) / T.duration;
    const flashLayer = buildCyclopediaSceneHitLayer(tiles, CYCLOPEDIA_SCENE_AREA_COLORS.damage);
    flashLayer.style.opacity = '0';
    flashLayer.animate(
      // Shows at the landing and goes off at the end: no slow fade in or out (`steps(1,end)` holds each value).
      [{ opacity: 0, offset: 0, ...CYCLOPEDIA_SCENE_HOLD }, { opacity: 1, offset: landF, ...CYCLOPEDIA_SCENE_HOLD },
        { opacity: 0, offset: T.end }, { opacity: 0, offset: 1 }],
      { duration: T.duration, iterations: Infinity }
    );
    grid.appendChild(flashLayer);
  });


  // The target highlight (see createCyclopediaTargetBorder): red around an enemy target, green around the ally Sheep heals.
  if (!geo.selfAnchored) grid.appendChild(createCyclopediaTargetBorder(geo.midCol, geo.midRow, scene.allyTarget ? '#00ff00' : '#ff0000'));
  // A dummy (the villain Ti, like the push scenes use) stands on the target tile so the hit has something to land on.
  // `noDummy`: no creature stands on the target tile at the start (the scene brings its own target, which walks: Mummy's Ti).
  const dummy = geo.selfAnchored || scene.noDummy ? null : buildCyclopediaSceneCaster({ casterCol: geo.midCol, casterRow: geo.midRow },
    () => createCaster(scene.allyTarget ? CYCLOPEDIA_SCENE_ALLY_DUMMY_ID : CYCLOPEDIA_SCENE_DUMMY_ID));
  if (dummy) grid.appendChild(dummy.tile);
  // A status that colours the target (`dummyTint` in the scene data: Wasp's poison, the game's own style filter on the actor):
  // applied at `tint.at` and kept to the end of the loop. Only the dummy is tinted, never the effects played on it.
  if (dummy && scene.dummyTint) {
    const at = Math.min(0.99, scene.dummyTint.at / timeline.duration);
    dummy.tile.animate(
      [{ offset: 0, filter: 'none', ...CYCLOPEDIA_SCENE_HOLD }, { offset: at, filter: scene.dummyTint.filter }, { offset: 1, filter: scene.dummyTint.filter }],
      { duration: timeline.duration, iterations: Infinity }
    );
  }
  // The dummy just stands still: it never walks in place while the scene plays. The enemy faces the caster (standing to its east); an ally faces south.
  if (dummy) holdCyclopediaSceneStill(dummy.tile, scene.allyTarget ? 'south' : 'east');
  if (dummy && scene.dummyHidden) {
    // `dummyHidden` { from, until } ms: the dummy is replaced by something else for a while (Snake's statue), then comes back.
    const D = timeline.duration;
    dummy.tile.animate(
      [{ offset: 0, opacity: 1, ...CYCLOPEDIA_SCENE_HOLD }, { offset: cyclopediaFrac(scene.dummyHidden.from, D, 0.99), opacity: 0, ...CYCLOPEDIA_SCENE_HOLD },
        { offset: cyclopediaFrac(scene.dummyHidden.until, D, 0.995), opacity: 1 }, { offset: 1, opacity: 1 }],
      { duration: D, iterations: Infinity }
    );
  }
  // `dummyForm` { outfit, at, until }: the target turns into another outfit for a while (the Witch's frog; times in ms, or 'land' / 'land+N').
  let dummyForm = null;
  if (dummy && scene.dummyForm) {
    const when = (t) => resolveCyclopediaSceneTime(t, timeline.flightMs);
    dummyForm = buildCyclopediaSceneForm(geo.midCol, geo.midRow, timeline.duration, { outfit: scene.dummyForm.outfit, at: when(scene.dummyForm.at), until: when(scene.dummyForm.until) }, dummy.tile, createCaster, scene.allyTarget ? 'south' : 'east');
    grid.appendChild(dummyForm.tile);
  }
  if (dummy && scene.flinch) animateCyclopediaFlinch(dummy.tile, timeline.duration, scene.flinch.at); // `flinch` in the scene data: the target shakes when hit
  if (scene.ground && !geo.selfAnchored) grid.appendChild(buildCyclopediaSceneGroundItem(geo, timeline, scene.ground));
  if (scene.overlays) buildCyclopediaSceneOverlays(geo, timeline, scene.overlays).forEach((el) => grid.appendChild(el));
  const mates = scene.mates ? buildCyclopediaSceneMates(geo, timeline, scene.mates, createCaster) : [];
  mates.forEach((m) => { if (m.corpseTile) grid.appendChild(m.corpseTile); grid.appendChild(m.tile); m.extraTiles.forEach((tile) => grid.appendChild(tile)); });
  (scene.flights || []).forEach((flight) => grid.appendChild(buildCyclopediaSceneFlight(geo, timeline, flight)));
  // Whatever sits on a creature that walks follows it: the caster (`casterFlee`), or a walking mate when `on` is the tile that mate STARTS on (an `on` that is already the tile it ends on stays put).
  const fleePlan = planCyclopediaSceneFlee(scene, geo);
  const casterPath = fleePlan ? cyclopediaCasterPathKeys(fleePlan, timeline.duration) : null;
  const follow = (tile, on) => {
    const mate = Array.isArray(on) ? (scene.mates || []).find((m) => m.walk && !m.anchor && m.dx === on[0] && m.dy === on[1])
      : on?.target ? (scene.mates || []).find((m) => m.walk && m.anchor === 'target' && m.dx === on.target[0] && m.dy === on.target[1]) : null;
    const keys = on === 'self' ? casterPath : mate ? cyclopediaMateWalkKeys(mate, timeline.duration) : null;
    if (keys) tile.animate(keys, { duration: timeline.duration, iterations: Infinity, easing: 'linear' });
    return tile;
  };
  // Floating damage / heal numbers (`numbers`): `at` is a time in ms or 'land' (+ 'land+375'), `on` is 'target', 'self' or [dCol, dRow] from the caster.
  (scene.numbers || []).forEach((n) => {
    const [col, row] = n.on === 'target' || n.on == null ? [geo.midCol, geo.midRow] : n.on === 'self' ? [geo.casterCol, geo.casterRow]
      : n.on.target ? [geo.midCol + n.on.target[0], geo.midRow + n.on.target[1]] : [geo.casterCol + n.on[0], geo.casterRow + n.on[1]]; // `{ target: [dCol, dRow] }`: from the target tile
    grid.appendChild(follow(createCyclopediaNumber(col, row, timeline.duration, { ...n, at: resolveCyclopediaSceneTime(n.at, timeline.flightMs) }), n.on));
  });
  // Blood on the ground, the way the game's `hp.bleed` does it: every hit on a creature that bleeds leaves a splash on its tile (the `SPLASH` item 2889, a LARGE one) and a hit that crits or kills
  // leaves a pool instead (the `POOL` item 2886, which stays a pool); both are the creature's blood colour (red for Ti: the sheet's cropX 2 / cropY 0), drawn at 40% opacity on the floor layer and lasting
  // longer than the loop (LARGE 7s, then smaller). The colour is the blood colour of the creature on that tile (a mate's own, else the red of the Ti dummy; `none` leaves
  // nothing). `noBlood` only stops the automatic blood EFFECT (a scene that places its own): the creatures on its tiles still bleed on the ground.
  {
    const colorOf = (mate) => (mate?.id != null ? globalThis.creatureDatabase?.getMonsterById?.(mate.id)?.metadata?.bloodColor : null) || 'red';
    const mateAt = (col, row) => (scene.mates || []).find((m) => (m.anchor === 'target' ? geo.midCol : geo.casterCol) + (m.dx || 0) === col && (m.anchor === 'target' ? geo.midRow : geo.casterRow) + (m.dy || 0) === row);
    const tiles = new Map();
    const bleedOn = (col, row, at, pool, color) => {
      const t = tiles.get(`${col},${row}`) || { col, row, first: Infinity, pool: Infinity, color };
      t.first = Math.min(t.first, at);
      if (pool) t.pool = Math.min(t.pool, at);
      tiles.set(`${col},${row}`, t);
    };
    (scene.numbers || []).forEach((n) => {
      if (n.kind !== 'damage') return;
      if (n.on === 'self') { // the creature itself is hit (a villain's arrow, its own HP cost): it bleeds in its own colour, where it stands (not while it walks away)
        if (!scene.casterFlee && scene.bloodColor && scene.bloodColor !== 'none') bleedOn(geo.casterCol, geo.casterRow, resolveCyclopediaSceneTime(n.at, timeline.flightMs), !!n.crit, scene.bloodColor);
        return;
      }
      const bare = n.on === 'target' || n.on == null; // the dummy on the target tile
      const [col, row] = bare ? [geo.midCol, geo.midRow] : n.on.target ? [geo.midCol + n.on.target[0], geo.midRow + n.on.target[1]] : [geo.casterCol + n.on[0], geo.casterRow + n.on[1]];
      const mate = mateAt(col, row);
      if (!mate && (bare ? scene.allyTarget || scene.noDummy || geo.selfAnchored : geo.selfAnchored)) return; // nothing known stands there
      bleedOn(col, row, resolveCyclopediaSceneTime(n.at, timeline.flightMs), !!n.crit, colorOf(mate));
    });
    // `bleeds` [{ at, on, crit }]: a hit with no damage number (an IGNORED hit: 0 damage) still runs the game's `hp.bleed`; `on` is 'self', 'target' or [dCol, dRow] from the caster, as for `numbers`.
    (scene.bleeds || []).forEach((b) => {
      const self = b.on === 'self';
      if (self && (scene.casterFlee || !scene.bloodColor || scene.bloodColor === 'none')) return;
      const [col, row] = self ? [geo.casterCol, geo.casterRow] : b.on === 'target' ? [geo.midCol, geo.midRow] : [geo.casterCol + b.on[0], geo.casterRow + b.on[1]];
      bleedOn(col, row, resolveCyclopediaSceneTime(b.at, timeline.flightMs), !!b.crit, self ? scene.bloodColor : colorOf(mateAt(col, row)));
    });
    (scene.mates || []).forEach((m) => { // a kill leaves a pool where it fell (the mates that were hit)
      if (!m.dies) return;
      const [col, row] = m.anchor === 'target' ? [geo.midCol + (m.dx || 0), geo.midRow + (m.dy || 0)] : [geo.casterCol + (m.dx || 0), geo.casterRow + (m.dy || 0)];
      if (tiles.has(`${col},${row}`)) bleedOn(col, row, m.dies.at, true, colorOf(m));
    });
    tiles.forEach(({ col, row, first, pool, color }) => {
      addCyclopediaBloodDecal(grid, timeline.duration, 2889, col, row, first, pool < Infinity ? pool : undefined, color);
      if (pool < Infinity) addCyclopediaBloodDecal(grid, timeline.duration, 2886, col, row, pool, undefined, color);
    });
  }
  // Area flashes (`flashes`: `at` ms, `tiles` [dCol, dRow] from the TARGET tile): the hit area lit when an AoE lands, for a scene whose casts
  // are spelled out in effect `tiles` (so its mask gives no flash of its own). Lit for 1.1s, the length of the fire explosion.
  (scene.flashes || []).forEach((flash) => {
    const layer = buildCyclopediaSceneHitLayer(flash.tiles.map(([dx, dy]) => [geo.midCol + dx, geo.midRow + dy]), flash.color || CYCLOPEDIA_SCENE_AREA_COLORS[flash.kind] || CYCLOPEDIA_SCENE_AREA_COLORS.damage);
    layer.style.opacity = '0';
    showCyclopediaBetween(layer, timeline.duration, flash.at, flash.at + (flash.ms ?? 1100)); // `ms`: how long it stays lit (a buff area stays on)
    grid.appendChild(layer);
  });
  // Stuns (`stuns` [{ at ms, ms, on, shake }]): the game's yellow stun bar above the stunned creature's head while the stun lasts (`on`: 'target' (default), 'self' or
  // [dCol, dRow] from the caster), and the target shaking (`shaking`, 100ms) when the stun lands, unless `shake: false` (a stun the game does not shake for).
  // A bar over the caster follows it when it walks (`casterFlee`): the same translate keyframes as its walking copies.
  const stuns = scene.stuns || [];
  stuns.forEach((st) => {
    const [col, row] = st.on === 'target' || st.on == null ? [geo.midCol, geo.midRow] : st.on === 'self' ? [geo.casterCol, geo.casterRow] : [geo.casterCol + st.on[0], geo.casterRow + st.on[1]];
    grid.appendChild(follow(createCyclopediaStunBar(col, row, timeline.duration, st), st.on));
  });
  const shakes = stuns.filter((st) => st.shake !== false && (st.on === 'target' || st.on == null)).map((st) => st.at);
  if (dummy && shakes.length) animateCyclopediaShake(dummy.tile, timeline.duration, shakes);
  // The creature's own cooldown bar (`cooldownBar` { color, hideWhenReady }, from the game's class): ready (full) until its cast, empty at the cast and then filling over the ability's cooldown
  // (`cooldownMs`), as far as the loop runs. The cast is the scene's `cooldownCastAt`, else its first projectile / effect / `lead`.
  if (scene.cooldownBar && scene.cooldownMs > 0) {
    const castAt = cyclopediaSceneCastAt(scene);
    const D = timeline.duration;
    const color = gameColor(scene.cooldownBar.color) || '#6699ff';
    // it starts with the cooldown left until the first cast (1s at least: the whole scene is moved later by `warpCyclopediaSceneStart`) and fills to ready at the cast
    const startFill = Math.max(0, 1 - (castAt + cyclopediaSceneStartShift(scene)) / scene.cooldownMs);
    // `cooldownCasts` [ms, ...]: a scene with several casts (the awakened Fire Devil's three fireballs): the bar empties at each, fills over the cooldown and is ready exactly when the next cast comes if the casts are one cooldown apart.
    // The bar always follows the cooldown the scene shows: when the scene spaces its casts differently from the real cooldown it says so with `cooldownScale` (the part's `cooldownMs` is scaled).
    const casts = scene.cooldownCasts?.length ? scene.cooldownCasts : [castAt];
    const raw = [[0, startFill, color]];
    casts.forEach((c, i) => {
      raw.push([c, 1, color], [c + 1, 0, color]);
      const next = casts[i + 1];
      const ready = c + scene.cooldownMs;
      if (next === undefined) raw.push([D, Math.min(1, (D - c) / scene.cooldownMs), color]);
      else if (ready < next) raw.push([ready, 1, color]); // ready before the next cast
    });
    const levels = raw.filter((k, i, all) => i === 0 || k[0] >= all[i - 1][0]);
    grid.appendChild(follow(createCyclopediaStunBar(geo.casterCol, geo.casterRow, D, scene.cooldownBar.hideWhenReady
      ? { at: castAt, until: Math.min(D, castAt + scene.cooldownMs), levels: levels.slice(1), smooth: true, y: -2 } : { at: 0, until: D, levels, smooth: true, y: -2 }), 'self'));
  }
  // Charge bars (`bars` [{ at, ms, on, color }]): the game's HUD bar of a charging ability (Polar Bear), filling up over `ms`.
  (scene.bars || []).forEach((bar) => {
    const [col, row] = bar.on === 'target' || bar.on == null ? [geo.midCol, geo.midRow] : bar.on === 'self' ? [geo.casterCol, geo.casterRow] : [geo.casterCol + bar.on[0], geo.casterRow + bar.on[1]];
    grid.appendChild(follow(createCyclopediaStunBar(col, row, timeline.duration, { ...bar, fill: true }), bar.on));
  });
  // Status icons (`statusIcons`): the game's small icon that pops up over a creature when it is poisoned or debuffed.
  (scene.statusIcons || []).forEach((icon) => {
    const [col, row] = icon.on === 'target' || icon.on == null ? [geo.midCol, geo.midRow] : icon.on === 'self' ? [geo.casterCol, geo.casterRow]
      : [geo.casterCol + icon.on[0], geo.casterRow + icon.on[1]];
    grid.appendChild(follow(createCyclopediaStatusIcon(col, row, timeline.duration, icon), icon.on));
  });
  // Timed target boxes (`targetBorders` in the scene data: `tile` [dCol, dRow] from the scene centre, `from` / `until` ms, `color`
  // default red): e.g. a shooter re-targeting another creature after its first kill.
  (scene.targetBorders || []).forEach((tb) => {
    const border = createCyclopediaTargetBorder(geo.midCol + tb.tile[0], geo.midRow + tb.tile[1], tb.color || '#ff0000');
    const D = timeline.duration;
    showCyclopediaBetween(border, D, tb.from || 0, tb.until, 0.6);
    grid.appendChild(border);
  });
  const shooter = scene.attacker ? buildCyclopediaSceneShooter(geo, timeline, scene.attacker, createCaster) : null;
  if (shooter) { shooter.extra.forEach((el) => grid.appendChild(el)); grid.appendChild(shooter.aimBorder); if (shooter.corpseTile) grid.appendChild(shooter.corpseTile); grid.appendChild(shooter.tile); grid.appendChild(shooter.shot); }
  const caster = buildCyclopediaSceneCaster(geo, createCaster);
  grid.appendChild(caster.tile);
  // `casterGrow` { at, scale }: the caster grows (Bug at 3 vermin); `casterFilter` [[ms, css filter], ...]: its filter over time
  // (the Bug's brightness stages), interpolated between the points.
  const casterFit = scene.casterGrow ? growCyclopediaSceneTile(caster, timeline.duration, scene.casterGrow) : caster.fit;
  if (scene.casterFilter?.length) {
    const D = timeline.duration;
    const pts = scene.casterFilter;
    caster.tile.animate(
      [...(pts[0][0] > 0 ? [{ offset: 0, filter: pts[0][1] }] : []), ...pts.map(([ms, filter]) => ({ offset: cyclopediaFrac(ms, D, 0.999), filter })), { offset: 1, filter: pts[pts.length - 1][1] }],
      { duration: D, iterations: Infinity }
    );
  }
  // `meditate` { from, until }: the game's `monkMeditating` animation on the creature (1500ms ease-in-out, repeated): it floats 6px up and
  // down, shifted 9px up and left, and glows (brightness 2 to 3).
  if (scene.meditate) {
    const D = timeline.duration;
    const k = CYCLOPEDIA_SCENE_LAYOUT.cell / 32;
    const f = (ms) => Math.min(0.998, Math.max(0, ms / D));
    const { from, until } = scene.meditate;
    const rest = { translate: '0 0', filter: 'none' };
    const pose = (y, brightness) => ({ translate: `${-9 * k}px ${y * k}px`, filter: `brightness(${brightness})`, easing: 'ease-in-out' });
    const keys = [{ offset: 0, ...rest, ...CYCLOPEDIA_SCENE_HOLD }];
    for (let t = from; t < until; t += 1500) keys.push({ offset: f(t), ...pose(-9, 2) }, { offset: f(t + 750), ...pose(-15, 3) });
    keys.push({ offset: f(until), ...pose(-9, 2), ...CYCLOPEDIA_SCENE_HOLD }, { offset: Math.min(0.999, f(until) + 0.001), ...rest }, { offset: 1, ...rest });
    caster.tile.animate(keys, { duration: D, iterations: Infinity });
  }
  const transformed = scene.transform ? buildCyclopediaSceneTransform(geo, timeline, scene.transform, createCaster, caster.tile) : null;
  if (transformed) grid.appendChild(transformed.tile);
  // A caster with a target faces it (west for a melee caster standing to its right), like the game turns an attacker.
  if (!geo.selfAnchored) {
    const dx = geo.midCol - geo.casterCol;
    const dy = geo.midRow - geo.casterRow;
    const facing = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north');
    [caster.tile, transformed?.tile].forEach((el) => el && setCyclopediaSceneFacing(el, facing));
  }
  // `casterFacing`: a creature that turns to something else than its target (Ghost looks at the ally it channels a revive for).
  if (scene.casterFacing) [caster.tile, transformed?.tile].forEach((el) => el && setCyclopediaSceneFacing(el, scene.casterFacing));
  // `casterFlee` (Wasp, with no target left): the creature flees the way the game's flee routine does (see planCyclopediaSceneFlee).
  let fleeing = null;
  const flee = planCyclopediaSceneFlee(scene, geo);
  if (flee) {
    const D = timeline.duration;
    const keys = cyclopediaCasterPathKeys(flee, D);
    const phases = [...flee.steps.flatMap((st, i) => { const before = flee.steps[i - 1]; const walk = { pose: 'walk', facing: st.facing, from: st.from, until: st.from + st.walkMs }; const gapFrom = before ? before.from + before.walkMs : flee.at; return st.from > gapFrom + 1 ? [{ pose: 'stand', facing: before?.facing ?? st.facing, from: gapFrom, until: st.from }, walk] : [walk]; }), { pose: 'stand', facing: flee.restFacing, from: flee.endMs, until: null }];
    fleeing = buildCyclopediaSceneWalker(geo, createCaster, D, { phases, keys, glideMs: flee.glideMs });
    fleeing.tiles.forEach((tile) => { grid.appendChild(tile); if (scene.casterJump) animateCyclopediaJump(tile, timeline.duration, scene.casterJump.at, scene.casterJump.kind); }); // `casterJump` { at, kind }: the Drone's jump (or the Nightstalker's blink) to the new tile
    showCyclopediaBetween(caster.tile, D, 0, flee.at);
    // `casterInvisible` { at, until }: the walking caster vanishes over 200ms from `at` and is back at `until` (the Werefox's invisibility: it moves on while unseen and stays where it stopped). A `filter` fade, because each walking copy already fades with `opacity`.
    const inv = scene.casterInvisible;
    if (inv) {
      const q = (ms) => Math.min(0.998, Math.max(0, ms / D));
      // the standing copy too: it is shown until the walk starts, which can be a moment after the invisibility does
      [caster.tile, ...fleeing.tiles].forEach((tile) => tile.animate([{ offset: 0, filter: 'opacity(1)', ...CYCLOPEDIA_SCENE_HOLD }, { offset: q(inv.at), filter: 'opacity(1)' }, { offset: q(inv.at + 200), filter: 'opacity(0)' }, { offset: q(inv.until), filter: 'opacity(0)' }, { offset: q(inv.until + 200), filter: 'opacity(1)' }, { offset: 1, filter: 'opacity(1)' }], { duration: D, iterations: Infinity }));
    }
  }
  // The caster stands in its idle pose (it does not move here); only the push scenes, where it really walks, play the walk cycle.
  [caster.tile, transformed?.tile].forEach((el) => el && idleCyclopediaSceneCreature(el));
  buildCyclopediaSceneMissiles(geo, timeline).forEach((el) => grid.appendChild(el));
  buildCyclopediaSceneEffects(geo, timeline, stageTiles).forEach((el) => grid.appendChild(el));

  return { grid, fit: () => { floor.fit(); casterFit(); fleeing?.fit(); dummy?.fit(); dummyForm?.fit(); shooter?.fit(); mates.forEach((m) => m.fit()); transformed?.fit(); }, preview: [], duration: timeline.duration, startShift: cyclopediaSceneStartShift(scene) };
}

/** Turns the creature sprite(s) inside `el` to face `direction` ('north' | 'south' | 'east' | 'west'). */
function setCyclopediaSceneFacing(el, direction) {
  el.querySelectorAll('.outfit').forEach((outfit) => {
    const before = outfit.className;
    outfit.classList.remove('north', 'south', 'east', 'west');
    outfit.classList.add(direction);
    const img = outfit.querySelector('img.spritesheet');
    if (img) img.alt = direction;
    cyclopediaSceneLog('facing', () => ({ direction, classBefore: before, classAfter: outfit.className, img: !!img }));
  });
}

/**
 * Barrel scene (Dwarf): the dwarf drops a barrel of beer on a free tile next to its target, runs away from it, and
 * when the barrel's charge (BARREL_CHARGE_MS, the game's 3s) ends the BARREL explodes (a blue `splash` on it, `soup` on
 * its 3x3 area) and hits the target. `part.push = { mode: 'barrel', dummyId, chargeMs, barrelSpriteId? }`;
 * `part.effects`: `splash` (on the barrel) and `soup` (on each area tile). The game tints them with hue-rotate filters.
 */
function createCyclopediaBarrelGrid(part, createCaster) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const chargeMs = Math.min(3000, part.push.chargeMs || 3000);
  const PLACE = 400; // barrel lands
  const FLEE = 700; // dwarf starts running
  const [dwarfCol, barrelCol, dummyCol, row] = [2, 3, 4, 2];
  // The dwarf runs west one tile per step at its real speed plus FLEE_SPEED_BOOST (the speed it gets while fleeing).
  const run = cyclopediaSceneStepTimes(part.baseSpeed != null ? part.baseSpeed + (part.push.fleeSpeedBoost || 0) : null, 280);
  const BOOM = PLACE + chargeMs;
  const D = Math.max(BOOM + 1100, FLEE + dwarfCol * run.stepMs + 1000); // the loop waits a second once the dwarf has stopped
  const geo = { cols: 6, rowsN: 5, midCol: 3, midRow: 2 };
  const splash = (part.effects || []).find((e) => e.n === 'splash');
  const soup = (part.effects || []).find((e) => e.n === 'soup');
  cyclopediaSceneLog('barrel grid', () => ({ chargeMs, durationMs: D, spriteId: part.push.barrelSpriteId ?? null }));

  const grid = document.createElement('div');
  grid.style.cssText = `position:relative;width:${geo.cols * L.cell}px;height:${geo.rowsN * L.cell}px;overflow:visible;`;
  const floor = buildCyclopediaSceneFloor(geo);
  grid.appendChild(floor.layer);

  const dummy = buildCyclopediaSceneCaster({ casterCol: dummyCol, casterRow: row }, () => createCaster(part.push.dummyId));
  grid.appendChild(dummy.tile);
  setCyclopediaSceneFacing(dummy.tile, 'west');
  idleCyclopediaSceneCreature(dummy.tile); // a stunned / rooted / pushed creature stands: it does not walk in place

  // The barrel: drops in, waits, vanishes when it explodes.
  const barrel = placeCyclopediaSceneEl(document.createElement('div'), barrelCol, row);
  barrel.style.opacity = '0';
  barrel.style.zIndex = String(CYCLOPEDIA_SCENE_Z.creature);
  let barrelSprite = null;
  if (part.push.barrelSpriteId) {
    barrelSprite = document.createElement('div');
    barrelSprite.className = `sprite item relative id-${part.push.barrelSpriteId}`;
    barrelSprite.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none;transform:scale(var(--scene-tile-scale,1));';
    const viewport = document.createElement('div');
    viewport.className = 'viewport';
    viewport.style.overflow = 'hidden';
    const img = document.createElement('img');
    img.alt = String(part.push.barrelSpriteId);
    img.className = 'spritesheet';
    viewport.appendChild(img);
    barrelSprite.appendChild(viewport);
    barrel.appendChild(barrelSprite);
  } else {
    barrel.style.background = 'rgba(150,90,30,0.9)';
  }
  const f = (ms) => ms / D;
  barrel.animate(
    [{ offset: 0, opacity: 0, transform: 'translateY(0)' },
      { offset: f(PLACE), opacity: 0, transform: `translateY(${-L.cell * 0.5}px)` },
      { offset: f(PLACE + 200), opacity: 1, transform: 'translateY(0)' },
      { offset: f(BOOM), opacity: 1, transform: 'translateY(0)' },
      { offset: f(BOOM) + 0.001, opacity: 0, transform: 'translateY(0)' },
      { offset: 1, opacity: 0, transform: 'translateY(0)' }],
    { duration: D, iterations: Infinity }
  );
  grid.appendChild(barrel);

  // The dwarf: stands facing the target while it drops the barrel, then runs west a tile per step and stands at the left edge.
  const stepAt = (ms) => cyclopediaFrac(ms, D, 0.998);
  const keys = [{ offset: 0, transform: 'translate(0,0)', ...CYCLOPEDIA_SCENE_HOLD }, { offset: stepAt(FLEE), transform: 'translate(0,0)' }];
  const phases = [{ pose: 'stand', facing: 'east', from: 0, until: FLEE }];
  for (let i = 0; i < dwarfCol; i++) {
    const from = FLEE + i * run.stepMs;
    keys.push({ offset: stepAt(from + run.glideMs), transform: `translate(${-(i + 1) * L.cell}px,0)` });
    if (run.stepMs > run.glideMs) keys.push({ offset: stepAt(from + run.stepMs), transform: `translate(${-(i + 1) * L.cell}px,0)` });
    phases.push({ pose: 'walk', facing: 'west', from, until: from + run.stepMs });
  }
  keys.push({ offset: 1, transform: `translate(${-dwarfCol * L.cell}px,0)` });
  phases.push({ pose: 'stand', facing: 'west', from: FLEE + dwarfCol * run.stepMs, until: null });
  const dwarf = buildCyclopediaSceneWalker({ casterCol: dwarfCol, casterRow: row }, () => createCaster(), D, { phases, keys, glideMs: run.glideMs });
  dwarf.tiles.forEach((tile) => grid.appendChild(tile));

  // The explosion: blue splash on the barrel, soup on the 3x3 around it (the game's hue-rotate tints).
  const burst = (eff, col, r, hue) => {
    const plan = cyclopediaSceneEffectPlan(eff.id, L.cell, eff.f || 1);
    const url = `${CYCLOPEDIA_SCENE_ASSET_BASE}/EFFECT/${eff.id}.webp`;
    probeCyclopediaSceneAsset(`effect ${eff.n}`, url, plan.meta ? { w: Math.round(plan.sw / (L.cell / 32)) } : { ratio: eff.f || 1 });
    const el = document.createElement('div');
    el.style.cssText = cyclopediaSceneEffectCss(plan, url, col, r, L.cell, `z-index:${CYCLOPEDIA_SCENE_Z.effect};filter:hue-rotate(${hue}deg);`);
    el.animate(cyclopediaSceneEffectKeyframes(plan, BOOM, D), { duration: D, iterations: Infinity });
    grid.appendChild(el);
  };
  if (soup) for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) burst(soup, barrelCol + dc, row + dr, 325);
  if (splash) burst(splash, barrelCol, row, 170);

  // The target flinches when hit.
  dummy.tile.animate(
    [{ offset: 0, transform: 'translateX(0)' }, { offset: f(BOOM), transform: 'translateX(0)' },
      { offset: f(BOOM + 80), transform: `translateX(${L.cell * 0.12}px)` }, { offset: f(BOOM + 250), transform: 'translateX(0)' }, { offset: 1, transform: 'translateX(0)' }],
    { duration: D, iterations: Infinity }
  );

  let fitted = false;
  const fitBarrel = () => {
    if (fitted || !barrelSprite) return;
    const w = barrelSprite.offsetWidth;
    if (!w) return;
    fitted = true;
    barrelSprite.style.setProperty('--scene-tile-scale', String(L.cell / w));
    cyclopediaSceneLog('barrel sprite', () => ({ id: part.push.barrelSpriteId, nativePx: w }));
  };
  return { grid, fit: () => { floor.fit(); fitBarrel(); dwarf.fit(); dummy.fit(); }, preview: [], duration: D };
}

/** One of the game's item sprites, scaled to a scene tile by the `--scene-tile-scale` of an element around it. */
function createCyclopediaSceneItemSprite(spriteId) {
  const sprite = document.createElement('div');
  sprite.className = `sprite item relative id-${spriteId}`;
  sprite.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none;transform:scale(var(--scene-tile-scale,1));';
  const viewport = document.createElement('div');
  viewport.className = 'viewport';
  viewport.style.overflow = 'hidden';
  const img = document.createElement('img');
  img.alt = String(spriteId);
  img.className = 'spritesheet';
  viewport.appendChild(img);
  sprite.appendChild(viewport);
  return sprite;
}

/**
 * Walls scene (Elf's Wild Growth): the creature stands at its real range from a dummy, plays its taunt effect, and
 * runes (the game's `wildGrowth` item sprite) drop one by one onto the free tiles around the dummy, rooting it for
 * `wallMs` (the game's WALL_DURATION_MS); the runes fade out at the end. `part.push = { mode: 'walls', dummyId, wallMs,
 * wallSpriteId?, range }`; `part.effects`: `tauntYellow` (on the creature, w: 'self') and `poof` (on each rune tile).
 * Without a sprite id the runes are green tiles.
 */
function createCyclopediaWallsGrid(part, createCaster) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const TM = CYCLOPEDIA_SCENE_TIMING;
  // The game roots for WALL_DURATION_MS (6s); a preview only needs to show the hold, so cap it.
  const wallMs = Math.min(2500, part.push.wallMs || 2500);
  const range = Math.max(1, part.push.range || 3);
  const RUNE_AT = 600; // first rune
  const RUNE_EVERY = 80; // one per rune (the game staggers them by one tick each)
  const FADE_IN = 300;
  const FADE_OUT = 700;
  const D = RUNE_AT + wallMs + 600;
  const dummyCol = 1 + range;
  const geo = { cols: dummyCol + 3, rowsN: 5, midCol: Math.floor((dummyCol + 3) / 2), midRow: 2 };
  const taunt = (part.effects || []).find((e) => e.w === 'self');
  const poof = (part.effects || []).find((e) => e.w !== 'self');
  cyclopediaSceneLog('walls grid', () => ({ wallMs, range, durationMs: D, cols: geo.cols, spriteId: part.push.wallSpriteId ?? null }));

  const grid = document.createElement('div');
  grid.style.cssText = `position:relative;width:${geo.cols * L.cell}px;height:${geo.rowsN * L.cell}px;overflow:visible;`;
  const floor = buildCyclopediaSceneFloor(geo);
  grid.appendChild(floor.layer);

  // The free tiles around the dummy, in the order the game visits its neighbours.
  const runes = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (dr || dc) runes.push([dummyCol + dc, 2 + dr]);

  const sprites = [];
  runes.forEach(([col, row], i) => {
    const at = RUNE_AT + i * RUNE_EVERY;
    const startF = at / D;
    const holdUntil = (RUNE_AT + wallMs - 50 - FADE_OUT) / D;
    const endF = (RUNE_AT + wallMs - 50) / D;
    const tile = placeCyclopediaSceneEl(document.createElement('div'), col, row);
    tile.style.opacity = '0';
    tile.style.zIndex = String(CYCLOPEDIA_SCENE_Z.creature);
    if (part.push.wallSpriteId) {
      const sprite = createCyclopediaSceneItemSprite(part.push.wallSpriteId);
      tile.appendChild(sprite);
      sprites.push(sprite);
    } else {
      tile.style.background = 'rgba(60,170,70,0.55)';
    }
    // Fades in while dropping from above, stays, fades out (the game's fadeIn / translateFromTopElastic / fadeOut).
    tile.animate(
      [{ offset: 0, opacity: 0, transform: 'translateY(0)' },
        { offset: startF, opacity: 0, transform: `translateY(${-L.cell * 0.6}px)` },
        { offset: startF + FADE_IN / D, opacity: 0.8, transform: 'translateY(0)' },
        { offset: holdUntil, opacity: 0.8, transform: 'translateY(0)' },
        { offset: endF, opacity: 0, transform: 'translateY(0)' },
        { offset: 1, opacity: 0, transform: 'translateY(0)' }],
      { duration: D, iterations: Infinity }
    );
    grid.appendChild(tile);
    // The poof as each rune lands.
    if (poof) {
      const frames = poof.f || 1;
      const E = L.cell;
      const url = `${CYCLOPEDIA_SCENE_ASSET_BASE}/EFFECT/${poof.id}.webp`;
      probeCyclopediaSceneAsset(`effect ${poof.n}`, url, { ratio: frames });
      const pEnd = Math.min(0.999, startF + (frames * TM.msPerFrame) / D);
      const fx = document.createElement('div');
      fx.style.cssText = `position:absolute;width:${E}px;height:${E}px;left:${col * L.cell}px;top:${row * L.cell}px;`
        + `background:url(${url}) 0 0 / ${E}px ${E * frames}px no-repeat;image-rendering:pixelated;opacity:0;pointer-events:none;z-index:${CYCLOPEDIA_SCENE_Z.effect};`;
      fx.animate(
        [{ offset: 0, opacity: 0, backgroundPositionY: '0px' },
          { offset: startF, opacity: 0.5, backgroundPositionY: '0px', easing: `steps(${frames},end)` },
          { offset: pEnd - 0.001, opacity: 0.5, backgroundPositionY: `${-E * frames}px` },
          { offset: pEnd, opacity: 0, backgroundPositionY: `${-E * frames}px` },
          { offset: 1, opacity: 0, backgroundPositionY: '0px' }],
        { duration: D, iterations: Infinity }
      );
      grid.appendChild(fx);
    }
  });
  let spritesFitted = false;
  const fitRunes = () => {
    if (spritesFitted || !sprites.length) return;
    const w = sprites[0].offsetWidth;
    if (!w) return;
    spritesFitted = true;
    sprites.forEach((s) => s.style.setProperty('--scene-tile-scale', String(L.cell / w)));
    cyclopediaSceneLog('walls rune sprite', () => ({ id: part.push.wallSpriteId, nativePx: w }));
  };

  const caster = buildCyclopediaSceneCaster({ casterCol: 1, casterRow: 2 }, () => createCaster());
  const dummy = buildCyclopediaSceneCaster({ casterCol: dummyCol, casterRow: 2 }, () => createCaster(part.push.dummyId));
  grid.appendChild(dummy.tile);
  grid.appendChild(caster.tile);
  setCyclopediaSceneFacing(caster.tile, 'east');
  setCyclopediaSceneFacing(dummy.tile, 'west');
  idleCyclopediaSceneCreature(dummy.tile); // a stunned / rooted / pushed creature stands: it does not walk in place
  idleCyclopediaSceneCreature(caster.tile); // the creature stands while it taunts

  // The taunt burst on the creature as it casts.
  if (taunt) {
    const frames = taunt.f || 1;
    const E = L.cell * 2;
    const url = `${CYCLOPEDIA_SCENE_ASSET_BASE}/EFFECT/${taunt.id}.webp`;
    probeCyclopediaSceneAsset(`effect ${taunt.n}`, url, { ratio: frames });
    const startF = 300 / D;
    const tEnd = Math.min(0.999, startF + 600 / D);
    const fx = document.createElement('div');
    fx.style.cssText = cyclopediaCentredBoxCss(1, 2, E, L.cell)
      + `background:url(${url}) 0 0 / ${E}px ${E * frames}px no-repeat;image-rendering:pixelated;opacity:0;pointer-events:none;z-index:${CYCLOPEDIA_SCENE_Z.effect};`;
    fx.animate(
      [{ offset: 0, opacity: 0, backgroundPositionY: '0px' },
        { offset: startF, opacity: 1, backgroundPositionY: '0px', easing: `steps(${frames},end)` },
        { offset: tEnd - 0.001, opacity: 1, backgroundPositionY: `${-E * frames}px` },
        { offset: tEnd, opacity: 0, backgroundPositionY: `${-E * frames}px` },
        { offset: 1, opacity: 0, backgroundPositionY: '0px' }],
      { duration: D, iterations: Infinity }
    );
    grid.appendChild(fx);
  }

  return { grid, fit: () => { floor.fit(); fitRunes(); caster.fit(); dummy.fit(); }, preview: [], duration: D };
}

/**
 * Arena scene (Behemoth): for `part.push.arenaMs` the creature raises a wall of spikes (the game's `spikesA` item sprite,
 * with smoke) on the ring of tiles two away and floor spikes (the `floorSpike` effect sheet, resting on its first frame)
 * on the 3x3 around it; an enemy stepping onto the floor spikes takes damage and the spikes there play once. Drawn
 * against a dummy that steps across the inner floor and flinches on each step; the wall and floor fade out at the end.
 * `part.push = { mode: 'arena', dummyId, arenaMs, wallSpriteId }`; `part.effects`: `smoke` (the wall) and `floorSpike`.
 */
function createCyclopediaArenaGrid(part, createCaster) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const FADE_MS = 300; // the game's ARENA_FADE_OUT_MS
  const arenaMs = Math.min(8000, Math.max(3000, part.push.arenaMs || 5000));
  // Like every ability the loop starts with 1s of cooldown left: the arena rises at `START` (nothing of it is on screen before), the cooldown bar fills to ready then.
  const START = CYCLOPEDIA_SCENE_FIRST_CAST_MS;
  const D = START + arenaMs + 600;
  const geo = { cols: 7, rowsN: 7, midCol: 3, midRow: 3 };
  const smoke = (part.effects || []).find((e) => e.n === 'smoke');
  const spikes = (part.effects || []).find((e) => e.n === 'floorSpike');
  cyclopediaSceneLog('arena grid', () => ({ arenaMs, durationMs: D, dummyId: part.push.dummyId, wallSpriteId: part.push.wallSpriteId, floorSpikeSheet: spikes?.id, floorSpikeFrames: spikes?.f }));

  const ring = [];
  const inner = [];
  for (let r = 1; r <= 5; r++) {
    for (let c = 1; c <= 5; c++) {
      if (c === 1 || c === 5 || r === 1 || r === 5) ring.push([c, r]);
      else inner.push([c, r]);
    }
  }
  const grid = document.createElement('div');
  grid.style.cssText = `position:relative;width:${geo.cols * L.cell}px;height:${geo.rowsN * L.cell}px;overflow:visible;`;
  const floor = buildCyclopediaSceneFloor(geo);
  grid.appendChild(floor.layer);

  // The arena exists from the start to `arenaMs`, fading in and out.
  const fade = (el) => el.animate(
    [{ offset: 0, opacity: 0 }, { offset: START / D, opacity: 0 }, { offset: (START + FADE_MS) / D, opacity: 1 }, { offset: (START + arenaMs - FADE_MS) / D, opacity: 1 },
      { offset: (START + arenaMs) / D, opacity: 0 }, { offset: 1, opacity: 0 }],
    { duration: D, iterations: Infinity }
  );

  // Wall: the game's spike item sprite on every ring tile (same markup as the floor tiles, scaled to the tile by `fitWall`).
  const wall = document.createElement('div');
  wall.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;';
  let wallSprite = null;
  if (part.push.wallSpriteId) {
    ring.forEach(([col, row]) => {
      const tile = placeCyclopediaSceneEl(document.createElement('div'), col, row);
      tile.style.overflow = 'hidden';
      const sprite = createCyclopediaSceneItemSprite(part.push.wallSpriteId);
      tile.appendChild(sprite);
      wall.appendChild(tile);
      if (!wallSprite) wallSprite = sprite;
    });
  }
  fade(wall);
  grid.appendChild(wall);
  let wallFitted = false;
  const fitWall = () => {
    if (wallFitted || !wallSprite) return;
    const w = wallSprite.offsetWidth;
    if (!w) return;
    wallFitted = true;
    wall.style.setProperty('--scene-tile-scale', String(L.cell / w));
    cyclopediaSceneLog('arena wall sprite', () => ({ id: part.push.wallSpriteId, nativePx: w }));
  };

  // Smoke on the wall, once per ring tile as the arena rises (the game publishes it at opacity .7); frame size, frames and
  // timing come from the game's stylesheet (cyclopediaSceneEffectPlan).
  if (smoke) {
    const plan = cyclopediaSceneEffectPlan(smoke.id, L.cell, smoke.f || 1);
    const url = `${CYCLOPEDIA_SCENE_ASSET_BASE}/EFFECT/${smoke.id}.webp`;
    probeCyclopediaSceneAsset(`effect ${smoke.n}`, url, plan.meta ? { w: Math.round(plan.sw / (L.cell / 32)) } : { ratio: smoke.f || 1 });
    ring.forEach(([col, row]) => {
      const fx = document.createElement('div');
      fx.style.cssText = cyclopediaSceneEffectCss(plan, url, col, row, L.cell, `z-index:${CYCLOPEDIA_SCENE_Z.effect};`);
      fx.animate(cyclopediaSceneEffectKeyframes(plan, START, D, 0.7), { duration: D, iterations: Infinity });
      grid.appendChild(fx);
    });
  }

  // The dummy steps (4,2) -> (4,3) -> (4,4) across the floor spikes and flinches after each step.
  const STEP_MS = 300;
  const steps = [[START + 1200, 1], [START + 2400, 2]]; // [when it starts the step, row offset it ends on]
  const stepped = new Map(); // "col,row" -> ms the dummy arrives there (the spikes there play)
  steps.forEach(([t, dy]) => stepped.set(`4,${2 + dy}`, t + STEP_MS));

  // Floor spikes, the way the game builds them (class tB): every inner tile has a resting layer (the sheet's LAST frame, fading in
  // with the arena) and, each time something steps on it, one more copy of the sheet that plays once over it. Frame size, frame
  // order and timing come from the game's stylesheet (cyclopediaSceneEffectPlan); the sprite sits bottom-right on the tile.
  if (spikes) {
    const plan = cyclopediaSceneEffectPlan(spikes.id, L.cell, spikes.f || 1);
    const url = `${CYCLOPEDIA_SCENE_ASSET_BASE}/EFFECT/${spikes.id}.webp`;
    probeCyclopediaSceneAsset(`effect ${spikes.n}`, url, plan.meta ? { w: Math.round(plan.sw / (L.cell / 32)) } : { ratio: spikes.f || 1 });
    const lastFrame = plan.schedule[plan.schedule.length - 1].frame;
    inner.forEach(([col, row]) => {
      const rest = document.createElement('div');
      rest.style.cssText = cyclopediaSceneEffectCss(plan, url, col, row, L.cell, `z-index:${CYCLOPEDIA_SCENE_Z.creature};`);
      rest.style.backgroundPositionY = `${-lastFrame * plan.h}px`;
      fade(rest);
      grid.appendChild(rest);
      const at = stepped.get(`${col},${row}`);
      if (at != null) {
        const over = document.createElement('div');
        over.style.cssText = cyclopediaSceneEffectCss(plan, url, col, row, L.cell, `z-index:${CYCLOPEDIA_SCENE_Z.creature};`);
        over.animate(cyclopediaSceneEffectKeyframes(plan, at, D), { duration: D, iterations: Infinity });
        grid.appendChild(over);
      }
    });
  }

  const caster = buildCyclopediaSceneCaster({ casterCol: 3, casterRow: 3 }, () => createCaster());
  idleCyclopediaSceneCreature(caster.tile); // the creature stands while it casts
  // The dummy walks only while it moves from one tile to the next (a step) and stands in between and while it flinches: separate walking and standing copies take turns.
  const frames = [{ offset: 0, transform: 'translate(0px,0px)' }];
  steps.forEach(([t, dy]) => {
    const y = dy * L.cell;
    const at = (ms, jx = 0) => ({ offset: ms / D, transform: `translate(${jx}px,${y}px)` });
    frames.push({ offset: t / D, transform: `translate(0px,${(dy - 1) * L.cell}px)` }, at(t + STEP_MS), at(t + STEP_MS + 60, 3), at(t + STEP_MS + 140, -2), at(t + STEP_MS + 220));
  });
  frames.push({ offset: 1, transform: frames[frames.length - 1].transform });
  const dummyPhases = [];
  let dummyFrom = 0;
  let dummyFacing = 'west'; // it faces the attacker until it starts walking, then the way it walks
  steps.forEach(([t]) => { dummyPhases.push({ pose: 'stand', facing: dummyFacing, from: dummyFrom, until: t }, { pose: 'walk', facing: 'south', from: t, until: t + STEP_MS }); dummyFrom = t + STEP_MS; dummyFacing = 'south'; });
  dummyPhases.push({ pose: 'stand', facing: dummyFacing, from: dummyFrom, until: null });
  const dummyWalker = buildCyclopediaSceneWalker({ casterCol: 4, casterRow: 2 }, () => createCaster(part.push.dummyId), D, { phases: dummyPhases, keys: frames, glideMs: STEP_MS });
  dummyWalker.tiles.forEach((tile) => grid.appendChild(tile));
  // An enemy that steps onto an inner spike takes the spike's damage 5 ticks (312.5ms) after it enters (a crit of physical damage, 10 + 0.5 AD): the number, and the blood pool a crit leaves under it.
  steps.forEach(([t, dy]) => {
    const hit = t + STEP_MS + 312.5;
    grid.appendChild(createCyclopediaNumber(4, 2 + dy, D, { at: hit, kind: 'damage', type: 'physical', dtype: 'physical', crit: true }));
    addCyclopediaBloodDecal(grid, D, 2886, 4, 2 + dy, hit, undefined, 'red');
  });
  grid.appendChild(caster.tile);
  // The creature's cooldown bar (the class's own): 1s left at the start, ready as the arena rises, empty then and filling again.
  if (part.cooldownBar && part.cooldownMs > 0) {
    const color = gameColor(part.cooldownBar.color) || '#6699ff';
    grid.appendChild(createCyclopediaStunBar(3, 3, D, { at: 0, until: D, smooth: true, y: -2,
      levels: [[0, Math.max(0, 1 - START / part.cooldownMs), color], [START, 1, color], [START + 1, 0, color], [D, Math.min(1, (D - START) / part.cooldownMs), color]] }));
  }

  return { grid, fit: () => { floor.fit(); fitWall(); caster.fit(); dummyWalker.fit(); }, preview: [], duration: D };
}

/**
 * Push scene, for a creature whose attacks push the target one tile away (Ancient Scarab): the creature hits a dummy
 * beside it, the game's slash and poof effects play on the dummy, which slides one tile along; the creature steps after
 * it and hits again. One row of tiles. `part.push = { dummyId: game id of the dummy's sprite, pushes?: 2 }`;
 * `part.effects` are the effects played on the dummy at each hit.
 * @param {(monsterId?: number) => HTMLElement} createCaster sprite factory (no argument: the creature itself)
 */
function createCyclopediaPushGrid(part, createCaster) {
  const L = CYCLOPEDIA_SCENE_LAYOUT;
  const charge = part.push.mode === 'charge';
  const pushes = Math.max(1, part.push.pushes || 2);
  const SLIDE_MS = 300; // dummy's slide (the game's slash lasts 300ms)
  const walk = cyclopediaSceneStepTimes(part.baseSpeed ?? null, 280); // the creature's own step (its real speed): glide + walk cycle, and time to the next step
  const startCol = 1;
  const cols = charge ? 7 : pushes + 5;
  const geo = { cols, rowsN: 3, midCol: Math.floor(cols / 2), midRow: 1 };

  // Timeline: `dummyPath` / `casterPath` are [ms, x offset in tiles] points; `hits` are effects on a tile at a time.
  const dummyCol = startCol + (charge ? 4 : 1);
  const dummyPath = [[0, 0]];
  const casterPath = [[0, 0]];
  const casterWalks = []; // [from, until] ms: when the creature walks (push scenes: it stands between its steps)
  const hits = []; // { onSelf, col, at }
  let D;
  let dummyFlinch = null; // the dummy's shake when hit (charge)
  let hitAtMs = 0; // when the charge reaches the dummy (the 'hit' time of the scene's `numbers`)
  let costume = null; // the sleeping costume's times and tiles (charge)
  if (charge) {
    // Charge (Bear): hibernating in its sleeping costume it heals every 1250ms (`haste` plays on a healed creature); it wakes, runs at
    // the dummy, and hits it (`poof`, blood, a 100ms `flinch` shake; physical damage), then hibernates again: the costume is back
    // 5 ticks (312ms) after the hit. The hibernation is the real one (`push.wakeMs`, the cooldown: 7500ms; the bar is full when it wakes), or, awakened (`push.activate.at`), it is cut short when a stun
    // is ignored: the Bear wakes at once (its remaining heal ticks come as one crit heal).
    const WAKE = part.push.activate?.at ?? part.push.wakeMs ?? 3200;
    const WALK_PER_TILE = walk.stepMs; // the game's step time at the creature's speed (Bear: 5 ticks = 312.5ms)
    const SLEEP_COSTUME_MS = 312;
    const tiles = dummyCol - 1 - startCol;
    const arrive = WAKE + tiles * WALK_PER_TILE;
    casterPath.push([WAKE, 0], [arrive, tiles]);
    (part.push.healAt ?? Array.from({ length: Math.floor(WAKE / 1250) }, (_, i) => (i + 1) * 1250)).forEach((at) => hits.push({ onSelf: true, col: startCol, at })); // a heal (and `haste`) every 1250ms of the hibernation
    hits.push({ onSelf: false, col: dummyCol, at: arrive });
    dummyFlinch = { at: arrive }; // the dummy shakes (the game's `flinch`) when hit
    hitAtMs = arrive;
    costume = { until: WAKE, backAt: arrive + SLEEP_COSTUME_MS, backCol: startCol + tiles };
    D = arrive + SLEEP_COSTUME_MS + 1700;
  } else {
    const HIT_AT = 400; // first hit
    const HIT_EVERY = 1000; // one push per second
    const STEP_AFTER = 500; // creature starts walking after the hit
    const stepMs = walk.glideMs; // one step: the glide to the next tile and one walk cycle
    D = HIT_AT + pushes * HIT_EVERY + 400;
    for (let i = 0; i < pushes; i++) {
      const hit = HIT_AT + i * HIT_EVERY;
      dummyPath.push([hit, i], [hit + SLIDE_MS, i + 1]);
      casterPath.push([hit + STEP_AFTER, i], [hit + STEP_AFTER + stepMs, i + 1]);
      casterWalks.push([hit + STEP_AFTER, hit + STEP_AFTER + stepMs]);
      hits.push({ onSelf: false, col: dummyCol + i, at: hit });
    }
  }
  cyclopediaSceneLog('push grid', () => ({ mode: charge ? 'charge' : 'push', cols, rows: geo.rowsN, durationMs: D, dummyId: part.push.dummyId }));

  const grid = document.createElement('div');
  grid.style.cssText = `position:relative;width:${geo.cols * L.cell}px;height:${geo.rowsN * L.cell}px;overflow:visible;`;
  const floor = buildCyclopediaSceneFloor(geo);
  grid.appendChild(floor.layer);

  const caster = buildCyclopediaSceneCaster({ casterCol: startCol, casterRow: 1 }, () => createCaster());
  const dummy = buildCyclopediaSceneCaster({ casterCol: dummyCol, casterRow: 1 }, () => createCaster(part.push.dummyId));
  grid.appendChild(dummy.tile);
  // The creature walks only while it moves between tiles and stands the rest of the time: the walking and standing copies take turns along one path.
  const walkKeys = casterPath.map(([t, x]) => ({ offset: cyclopediaFrac(t, D, 0.998), transform: `translate(${x * L.cell}px,0)` }))
    .concat([{ offset: 1, transform: `translate(${casterPath[casterPath.length - 1][1] * L.cell}px,0)` }]);
  const walkPhases = [];
  if (charge) {
    // asleep in its costume until it wakes (no creature then), it runs to the dummy, stands there until the costume is back
    walkPhases.push({ pose: 'walk', facing: 'east', from: costume.until, until: casterPath[casterPath.length - 1][0] }, { pose: 'stand', facing: 'east', from: casterPath[casterPath.length - 1][0], until: costume.backAt });
  } else {
    // a pushing creature walks only while it steps after a hit and stands in between
    let from = 0;
    casterWalks.forEach(([a, b]) => { walkPhases.push({ pose: 'stand', facing: 'east', from, until: a }, { pose: 'walk', facing: 'east', from: a, until: b }); from = b; });
    walkPhases.push({ pose: 'stand', facing: 'east', from, until: null });
  }
  const walker = buildCyclopediaSceneWalker({ casterCol: startCol, casterRow: 1 }, () => createCaster(), D, { phases: walkPhases, keys: walkKeys, glideMs: walk.glideMs });
  walker.tiles.forEach((tile) => grid.appendChild(tile));
  // The game's outfit sprite takes its facing from a class (north / south / east / west) and the sheet's alt text:
  // the creature faces the way it walks (east), the dummy faces the attacker.
  setCyclopediaSceneFacing(caster.tile, 'east');
  setCyclopediaSceneFacing(dummy.tile, 'west');
  idleCyclopediaSceneCreature(dummy.tile); // a stunned / rooted / pushed creature stands: it does not walk in place
  setCyclopediaSceneWalkCycle(caster.tile, walk.glideMs);

  // x (in tiles) over time -> a translate animation looping with the scene.
  const track = (el, points) => el.animate(
    points.map(([t, x]) => ({ offset: t / D, transform: `translate(${x * L.cell}px,0)` }))
      .concat([{ offset: 1, transform: `translate(${points[points.length - 1][1] * L.cell}px,0)` }]),
    { duration: D, iterations: Infinity }
  );
  track(dummy.tile, dummyPath);
  if (dummyFlinch) animateCyclopediaFlinch(dummy.tile, D, dummyFlinch.at);
  // The stun (`stuns`, `at: 'hit'` = when the charge reaches the dummy): the game's stun bar above the dummy while it lasts (Bear's STUN_MS).
  (part.stuns || []).forEach((st) => grid.appendChild(createCyclopediaStunBar(st.on === 'self' ? startCol : dummyCol, 1, D, { ...st, at: resolveCyclopediaSceneTime(st.at, 0, hitAtMs) }))); // `on: 'self'`: over the creature itself (the Bear's ignored stun)
  // The sleeping costume (an animated item, 2 tiles wide) replaces the creature while it hibernates: at the start tile until it
  // wakes, and again where it fell asleep after the hit. The creature itself is hidden meanwhile.
  if (costume && part.push.costume) {
    const c = part.push.costume;
    const costumeAt = (col, from, to) => {
      const tile = placeCyclopediaSceneEl(document.createElement('div'), col, 1);
      tile.style.zIndex = String(CYCLOPEDIA_SCENE_Z.creature);
      tile.style.pointerEvents = 'none';
      tile.appendChild(createCyclopediaItemSheet(c.id, c.f, c.loopMs, c.w));
      showCyclopediaBetween(tile, D, from, to);
      grid.appendChild(tile);
    };
    costumeAt(startCol, 0, costume.until);
    costumeAt(costume.backCol, costume.backAt, D);
    const awake = costume.until / D;
    const asleepAgain = costume.backAt / D;
    caster.tile.animate(
      [{ offset: 0, opacity: 0, ...CYCLOPEDIA_SCENE_HOLD }, { offset: awake, opacity: 1, ...CYCLOPEDIA_SCENE_HOLD }, { offset: asleepAgain, opacity: 0 }, { offset: 1, opacity: 0 }],
      { duration: D, iterations: Infinity }
    );
  }

  // Effects: `w: 'self'` ones play on the creature, the others on the tile the dummy is hit on.
  (part.effects || []).forEach((effect) => {
    const plan = cyclopediaSceneEffectPlan(effect.id, L.cell, effect.f || 1);
    const url = `${CYCLOPEDIA_SCENE_ASSET_BASE}/EFFECT/${effect.id}.webp`;
    probeCyclopediaSceneAsset(`effect ${effect.n}`, url, plan.meta ? { w: Math.round(plan.sw / (L.cell / 32)) } : { ratio: effect.f || 1 });
    hits.filter((h) => h.onSelf === (effect.w === 'self') && (charge || !h.onSelf)).forEach((hit) => {
      const fx = document.createElement('div');
      fx.style.cssText = cyclopediaSceneEffectCss(plan, url, hit.col, 1, L.cell, `z-index:${CYCLOPEDIA_SCENE_Z.effect};`);
      fx.animate(cyclopediaSceneEffectKeyframes(plan, hit.at, D), { duration: D, iterations: Infinity });
      grid.appendChild(fx);
    });
  });
  // Blood on the floor where the dummy is hit: the Bear's charge and the Scarab's push are crits, which leave a blood POOL (item 2886) under the target (the game's `hp.bleed`: a pool on a crit or a kill, a splash otherwise).
  hits.filter((h) => !h.onSelf).forEach((h) => addCyclopediaBloodDecal(grid, D, 2886, h.col, 1, h.at, undefined, 'red'));
  // The scene's floating numbers: 'target' = the dummy, 'self' = where the creature starts (it sleeps there and heals).
  (part.numbers || []).forEach((n) => grid.appendChild(createCyclopediaNumber(n.on === 'self' ? startCol : dummyCol, 1, D, { ...n, at: resolveCyclopediaSceneTime(n.at, 0, hitAtMs) })));
  // The creature's own cooldown bar (`cooldownBar`, from the game's class) over it, following it as it moves. The Bear's only shows while its hibernation runs (`hideWhenReady`): it fills from
  // the moment it falls asleep until it wakes, and again after the hit; the others are full until the first hit and fill from it.
  if (part.cooldownBar && part.cooldownMs > 0) {
    const color = gameColor(part.cooldownBar.color) || '#6699ff';
    const fillOver = (a, b) => Math.min(1, (b - a) / part.cooldownMs);
    const segments = part.cooldownBar.hideWhenReady
      ? (costume ? [[0, costume.until, part.push?.sleepStartFill ?? 0, Math.min(1, (part.push?.sleepStartFill ?? 0) + fillOver(0, costume.until))], [costume.backAt, D, 0, fillOver(costume.backAt, D)]] : [[0, D, 0, fillOver(0, D)]]) // the first hibernation starts with `sleepStartFill` (1s of cooldown left)
      : [[0, D, 1, 1, hits.find((h) => !h.onSelf)?.at ?? 0]];
    segments.forEach(([from, until, startFill, endFill, castAt]) => {
      const levels = castAt === undefined ? [[from, startFill, color], [until, endFill, color]]
        : [[0, 1, color], [castAt, 1, color], [castAt + 1, 0, color], [D, fillOver(castAt, D), color]];
      const bar = createCyclopediaStunBar(startCol, 1, D, { at: from, until, levels, smooth: true, y: -2 });
      if (charge) track(bar, casterPath);
      else bar.animate(casterPath.map(([t, x]) => ({ offset: cyclopediaFrac(t, D, 0.998), transform: `translate(${x * L.cell}px,0)` })).concat([{ offset: 1, transform: `translate(${casterPath[casterPath.length - 1][1] * L.cell}px,0)` }]), { duration: D, iterations: Infinity });
      grid.appendChild(bar);
    });
  }
  return { grid, fit: () => { floor.fit(); (walker || caster).fit(); dummy.fit(); }, preview: [], duration: D, windows: costume ? { asleep: [[0, costume.until], [costume.backAt, null]] } : {} };
}

/**
 * Looping ability scene. The data comes from `creatureDatabase.getAbilityScene(gameId)` (database/creature-database.js:
 * extracted from the game's creature classes by tools/check-ability-scenes.mjs, plus hand-written overrides): one
 * part per ability, each with area masks, projectiles, effect sheets and the ability's real cooldown.
 *
 * Per grid (one per anchor of a part; its area masks are successive stages): tiles with small index numbers (like Custom_Display's overlay), the
 * creature's own sprite as caster, the projectile, the hit area flashing, then the game's effect sheets. Parts sit
 * side by side, a part with several abilities gets a caption each.
 *
 * Pure Web Animations, created running; the caller uses `reset()` (rewound, paused at the first frame with a dim hit
 * area preview, the creature idle) and `play()` (running, the creature walking in place) so nothing runs while the
 * scene is hidden. `fitSprites()` measures the sprites once the scene is displayed (idempotent). Removing the element
 * ends everything.
 * @param {{parts: Array<{label: ?string, masks: Array<{a: string, rows: string[]}>, missiles: Array, effects: Array, cooldownMs: ?number}>}|null} scene
 * @param {() => HTMLElement} createCaster builds a fresh caster sprite per grid
 * @returns {(HTMLElement & {fitSprites: () => void, reset: () => number, play: () => number})|null} null when there is no area to draw.
 */
function createCyclopediaAbilityScene(scene, createCaster) {
  const parts = (scene?.parts || [])
    .map((part) => ({ ...part, masks: (part.masks || []).filter((m) => Array.isArray(m?.rows) && m.rows.length) }))
    .filter((part) => part.masks.length || part.push);
  cyclopediaSceneLog('build', () => (parts.map((part) => ({
    label: part.label, masks: part.masks.length, missiles: (part.missiles || []).map((m) => m.n),
    effects: (part.effects || []).map((e) => e.n), cooldownMs: part.cooldownMs
  }))));
  if (!parts.length) return null;

  const wrap = document.createElement('div');
  wrap.setAttribute('data-ability-scene', 'true');
  wrap.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;align-items:flex-start;gap:14px;';
  const fits = [];
  const previews = [];
  const shifts = [];
  parts.forEach((part) => {
    const group = document.createElement('div');
    group.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:4px;';
    if (parts.length > 1 && part.label) {
      const caption = document.createElement('div');
      caption.textContent = part.label;
      caption.style.cssText = 'color:#fff;font-size:11px;text-shadow:0 0 2px #000;';
      group.appendChild(caption);
    }
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;align-items:flex-start;gap:10px;';
    // Masks of the same anchor are stages of one ability and share a grid; a different anchor (or a line mask) is its own.
    let loop = null; // the first grid built for this part: its loop length (and named windows) time the passive chips
    const groups = new Map();
    part.masks.forEach((mask) => {
      const key = `${mask.a}|${mask.line ? 'line' : 'area'}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(mask);
    });
    if (part.push) {
      const makeGrid = { arena: createCyclopediaArenaGrid, walls: createCyclopediaWallsGrid, barrel: createCyclopediaBarrelGrid }[part.push.mode] || createCyclopediaPushGrid;
      const built = makeGrid(part, createCaster);
      row.appendChild(built.grid);
      fits.push(built.fit);
      loop = built;
    }
    if (!part.push) groups.forEach((masks) => {
      const built = createCyclopediaAbilityGrid(masks, part, createCaster);
      row.appendChild(built.grid);
      fits.push(built.fit);
      previews.push(...built.preview);
      loop = loop || built;
    });
    group.appendChild(row);
    if (loop?.startShift > 0) shifts.push({ group, D: loop.duration, S: loop.startShift }); // the loop starts with 1s of cooldown left: see `warpCyclopediaSceneStart`, done at the first show
    // The passives (the game's chips with their counters) go under the part's grid, in the layout, timed to its loop.
    if (part.apSlider && loop?.duration) group.appendChild(buildCyclopediaSceneApSlider(part.apSlider, loop.duration));
    if (part.passives && loop?.duration) group.appendChild(buildCyclopediaScenePassives(part.passives, loop.duration, loop.windows));
    // A thin green bar at the bottom shows how far the scene's loop has got (it runs and pauses with the scene).
    if (loop?.duration) group.appendChild(buildCyclopediaSceneProgressBar(loop.duration));
    wrap.appendChild(group);
  });

  wrap.fitSprites = () => fits.forEach((fit) => fit());
  // Rewinds every animation to the start and pauses it (play: runs it). Returns how many animations it drove.
  const restart = (play) => {
    // While paused at the first frame the hit area would be invisible: a static dim preview stands in for it.
    previews.forEach((el) => { el.style.display = play ? 'none' : 'block'; });
    // A creature that really moves (the push scenes) walks while playing and stands idle while paused; the others always stand: the game's own `.outfit.moving` /
    // `.idle` classes pick the sheet and walk cycle (the CSS animation runs on the sprite's <img>).
    wrap.querySelectorAll('[data-ability-scene-caster] .outfit').forEach((outfit) => {
      if (outfit.hasAttribute('data-scene-still')) return;
      outfit.classList.toggle('moving', play);
      outfit.classList.toggle('idle', !play);
      const img = outfit.querySelector('img.spritesheet');
      if (img) img.style.animationPlayState = play ? 'running' : 'paused';
    });
    // the animations only exist for the page once the panel is in it: the late start (1s of cooldown left) is applied once, here
    while (shifts.length) { const { group, D, S } = shifts.pop(); warpCyclopediaSceneStart(group, D, S); }
    const anims = wrap.getAnimations({ subtree: true });
    anims.forEach((a) => { a.pause(); a.currentTime = 0; if (play) a.play(); });
    return anims.length;
  };
  wrap.reset = () => restart(false);
  wrap.play = () => restart(true);
  return wrap;
}

/**
 * Hover / focus / tap preview of an ability scene on the ability icon: a small play badge on the icon, and a fixed
 * panel (appended to <body> so no parent clips it, ignoring the mouse so the hover stays stable) just right of the
 * icon, the same place for every creature. The scene is built lazily on the first show (most creature views never
 * show it) and reused. On show it appears at once, frozen at its first frame, then plays after `playDelayMs` from the
 * beginning, every time. The panel is dropped with the icon when the creature view is replaced, and tracked in
 * `cyclopediaScenePanels` so cleanup removes one left open.
 * @param {HTMLElement} iconFrame the ability icon the preview belongs to
 * @param {object} sceneData result of `creatureDatabase.getAbilityScene`
 * @param {number} monsterId game id of the creature (its sprite is the caster)
 */
function attachCyclopediaAbilityScenePreview(iconFrame, getSceneData, monsterId, getStateKey = () => '', { decorate = true, hint: showHint = decorate } = {}) {
  // `decorate: false` (an icon the game owns, e.g. the Bestiary's native ability icon): listeners only, no cursor or tab stop.
  // `hint` (default: with `decorate`) adds the info icon; on an icon the game owns it is the only change, undone by the returned function.
  let hint = null;
  let previousPosition = null;
  if (decorate) iconFrame.style.cursor = 'help';
  if (showHint) {
    previousPosition = iconFrame.style.position;
    iconFrame.style.position = 'relative';
    // The game's own info icon at its native 11 x 11 px: just the icon, no badge, border or background.
    hint = document.createElement('img');
    hint.src = 'https://bestiaryarena.com/assets/icons/info.png';
    hint.alt = '';
    hint.setAttribute('data-ability-scene-hint', 'true');
    hint.title = ui('scenePreview');
    hint.style.cssText = 'position:absolute;right:2px;top:2px;width:11px;height:11px;image-rendering:pixelated;pointer-events:none;';
    iconFrame.appendChild(hint);
  }

  const createSceneCaster = (spriteId = monsterId) => {
    if (spriteId === CYCLOPEDIA_SCENE_TREE_ID) {
      // The Dead Tree is an item-style sprite (no outfit sheet). The game's item CSS needs its own `--zoomFactor`, which the
      // scene panel does not have, so draw the 64px art as a plain centred image (64px = 2 tiles, like the other item sprites).
      const itemId = globalThis.BestiaryCombatOverrides?.findSpriteId?.('deadTree') ?? CYCLOPEDIA_SCENE_DUMMY_ITEM_ID;
      const cell = CYCLOPEDIA_SCENE_LAYOUT.cell;
      const box = cell * CYCLOPEDIA_SCENE_LAYOUT.casterFill; // the size the caster fit scales every sprite box to: stays 1:1
      const tree = document.createElement('div');
      tree.style.cssText = `position:relative;width:${box}px;height:${box}px;`;
      const img = document.createElement('img');
      img.alt = '';
      img.src = `${CYCLOPEDIA_SCENE_ASSET_BASE}/ITEM/${itemId}.webp`;
      // Native placement: a 64px item sits with its BOTTOM-RIGHT on the tile (`absolute bottom-0 right-0`), so its art is
      // centred half a tile up-left of the tile centre (the box is centred on the tile).
      // Drawn smaller than native (64px art = 2 tiles) so it covers fewer neighbouring tiles; still bottom-right anchored.
      const size = cell * 2 * CYCLOPEDIA_SCENE_DUMMY_SCALE;
      const shift = cyclopediaNativeCenterOffset(size); // keeps the bottom-right on the tile
      img.style.cssText = `position:absolute;left:calc(50% + ${shift}px);top:calc(50% + ${shift}px);width:${size}px;height:${size}px;transform:translate(-50%,-50%);image-rendering:pixelated;max-width:none;`;
      tree.appendChild(img);
      return tree;
    }
    // A creature that is an ITEM in the game (the crystals, the Lavahole, the Clot): it has no outfit sheet, so it is drawn with the game's own item markup (`sprite item id-N` > `viewport` > `spritesheet`),
    // whose stylesheet rules crop the frame and play its idle animation (the Clot's wobble), bottom-right on its tile like the game does (a 32px item sits on the tile, a 64px one reaches one tile up and left).
    const lookMeta = spriteId?.item ? { lookType: 'item', spriteId: spriteId.item } : globalThis.creatureDatabase?.getMonsterById?.(spriteId)?.metadata; // `{ item: id }`: a creature that is only an item sprite (the Bride's Heart)
    if (lookMeta?.lookType === 'item' && Number.isFinite(lookMeta.spriteId)) {
      const cell = CYCLOPEDIA_SCENE_LAYOUT.cell;
      const box = cell * CYCLOPEDIA_SCENE_LAYOUT.casterFill;
      const holder = document.createElement('div');
      holder.style.cssText = `position:relative;width:${box}px;height:${box}px;`;
      const art = document.createElement('div');
      art.className = `sprite item id-${lookMeta.spriteId}`;
      const viewport = document.createElement('div');
      viewport.className = 'viewport';
      const img = document.createElement('img');
      img.alt = '';
      img.className = 'spritesheet';
      img.setAttribute('data-cropped', 'false');
      img.style.cssText = '--cropX: 0; --cropY: 0;';
      viewport.appendChild(img);
      art.appendChild(viewport);
      art.setAttribute('data-ba-sprite', 'current');
      holder.appendChild(art);
      // One frame is the game's `--width` x `--height` (its item stylesheet; the sheet can hold its frames in a grid): measured once the element is in the page, then scaled to the tile and centred.
      const place = () => {
        const css = getComputedStyle(art);
        const frameW = parseFloat(css.getPropertyValue('--width')) || 32;
        const frameH = parseFloat(css.getPropertyValue('--height')) || frameW;
        const k = cell / 32;
        const shift = cyclopediaNativeCenterOffset(Math.max(frameW, frameH) * k);
        art.style.cssText = `position:absolute;left:calc(50% + ${shift}px);top:calc(50% + ${shift}px);transform:translate(-50%,-50%) scale(${k});image-rendering:pixelated;`;
      };
      requestAnimationFrame(() => (art.isConnected ? place() : requestAnimationFrame(place)));
      return holder;
    }
    const sprite = api.ui.components.createFullMonster({
      monsterId: spriteId, tier: 1, starTier: 1, level: 1, size: 'small'
    });
    sprite.querySelector('span.pixel-font-16')?.remove();
    sprite.querySelector('img[alt="star tier"]')?.remove();
    // The scene panel sits on <body>, outside the Cyclopedia dialog that Mod Settings' "Old Sprites" skips:
    // tag the outfit nodes as forced-current art so that setting leaves the caster alone.
    sprite.querySelectorAll('.outfit').forEach((el) => el.setAttribute('data-ba-sprite', 'current'));
    return sprite;
  };

  let scene = null;
  let panel = null;
  let builtKey = null; // the awakened / normal state the panel was built for
  const ensurePanel = () => {
    // The awakened toggle changes the scene (e.g. Druid: single heal vs area heal): rebuild when the state changed.
    const key = getStateKey();
    if (panel && builtKey !== key) {
      panel.style.display = 'none';
      panel.remove();
      cyclopediaScenePanels.delete(panel);
      panel = null;
      scene = null;
    }
    if (panel) return panel;
    builtKey = key;
    scene = createCyclopediaAbilityScene(getSceneData(), createSceneCaster);
    if (!scene) return null;
    panel = document.createElement('div');
    panel.setAttribute('data-ability-scene-panel', 'true');
    panel.style.cssText = 'position:fixed;z-index:2147483000;pointer-events:none;display:none;padding:10px;'
      + 'background:rgba(20,20,20,0.97);outline:1px solid rgba(255,255,255,0.25);box-shadow:0 4px 18px rgba(0,0,0,0.6);'
      + 'width:max-content;transform-origin:0 0;'; // max-content: the true size is measured, so placePanel can scale a scene wider than the screen
    cyclopediaScenePanels.add(panel);
    panel.appendChild(scene);
    return panel;
  };

  // Right of the icon, top-aligned with it, kept inside the window. A scene bigger than the window is scaled down to
  // fit (not clipped).
  const placePanel = () => {
    // Measure at the origin: a fixed box shrink-wraps to the room left of its `left`.
    panel.style.transform = 'none';
    panel.style.left = '0px';
    panel.style.top = '0px';
    const icon = iconFrame.getBoundingClientRect();
    const natural = panel.getBoundingClientRect();
    const scale = Math.min(1, (window.innerWidth - 16) / natural.width, (window.innerHeight - 16) / natural.height);
    panel.style.transform = scale < 1 ? `scale(${scale})` : 'none';
    const w = natural.width * scale;
    const h = natural.height * scale;
    panel.style.left = `${Math.max(8, Math.min(icon.right + 10, window.innerWidth - w - 8))}px`;
    panel.style.top = `${Math.max(8, Math.min(icon.top, window.innerHeight - h - 8))}px`;
  };

  let openTimer = null;
  let playTimer = null;
  let guardTimer = null;
  let tapListener = null;
  let ignoreMouseUntil = 0;
  const hide = () => {
    if (openTimer) { TimerManager.remove(openTimer); openTimer = null; }
    if (playTimer) { TimerManager.remove(playTimer); playTimer = null; }
    if (guardTimer) { TimerManager.remove(guardTimer); guardTimer = null; }
    if (tapListener) { document.removeEventListener('touchstart', tapListener, true); tapListener = null; }
    if (panel) { panel.style.display = 'none'; panel.remove(); }
  };
  // Like the game's own tooltips: nothing until the pointer has rested for `openDelayMs`, then a short fade-in that slides up a little.
  const show = () => {
    if (openTimer || panel?.isConnected) return;
    openTimer = setTimeout(() => {
      TimerManager.remove(openTimer);
      openTimer = null;
      reveal();
    }, CYCLOPEDIA_SCENE_LAYOUT.openDelayMs);
    TimerManager.add(openTimer);
  };
  const reveal = () => {
    const shown = ensurePanel();
    if (!shown) return;
    if (playTimer) TimerManager.remove(playTimer);
    if (!shown.isConnected) document.body.appendChild(shown);
    shown.style.display = 'block';
    scene.fitSprites();
    placePanel();
    shown.animate([{ opacity: 0, translate: '0 8px' }, { opacity: 1, translate: '0 0' }], { duration: CYCLOPEDIA_SCENE_LAYOUT.fadeMs, easing: 'ease-out' });
    const count = scene.reset();
    cyclopediaSceneLog('hover start: shown paused', () => ({ animations: count, playInMs: CYCLOPEDIA_SCENE_LAYOUT.playDelayMs }));
    playTimer = setTimeout(() => {
      TimerManager.remove(playTimer);
      playTimer = null;
      const playing = scene.play(); // never inside the log builder: it only runs at verbose/info level
      cyclopediaSceneLog('playing', () => ({ animations: playing }));
    }, CYCLOPEDIA_SCENE_LAYOUT.playDelayMs);
    TimerManager.add(playTimer);
    // The creature view can be replaced while hovering (mouseleave then never fires): drop the panel with it.
    if (!guardTimer) {
      guardTimer = setInterval(() => { if (!iconFrame.isConnected) hide(); }, 300);
      TimerManager.add(guardTimer);
    }
  };
  const end = (via) => {
    const pending = !!playTimer;
    hide();
    cyclopediaSceneLog('hover end', () => ({ via, leftBeforePlay: pending }));
  };

  const listeners = [];
  const listen = (type, fn, options) => {
    iconFrame.addEventListener(type, fn, options);
    listeners.push([type, fn, options]);
  };
  listen('mouseenter', () => {
    if (Date.now() < ignoreMouseUntil) return; // compatibility mouse events right after a tap
    show();
  });
  listen('mouseleave', () => {
    if (Date.now() < ignoreMouseUntil) return;
    end('mouse');
  });
  // Keyboard: the icon takes focus, focus shows the scene, blur hides it.
  if (decorate) iconFrame.tabIndex = 0;
  // A tap also moves focus (and the game's dialog may move it away again): that must not open or close the scene, touchstart owns taps.
  listen('focus', () => { if (Date.now() >= ignoreMouseUntil) show(); });
  listen('blur', () => { if (Date.now() >= ignoreMouseUntil) end('blur'); });
  // Touch: a tap on the icon toggles the scene, a tap anywhere else closes it. The browser then fires emulated mouse
  // events for the same tap, which would flip it straight back, so those are ignored briefly.
  listen('touchstart', () => {
    ignoreMouseUntil = Date.now() + 700;
    if (panel?.isConnected) {
      end('tap');
      return;
    }
    show();
    tapListener = (e) => {
      if (iconFrame.contains(e.target)) return;
      end('tap-outside');
    };
    document.addEventListener('touchstart', tapListener, true);
  }, { passive: true });

  // Undoes everything above (idempotent): listeners, the hint, the panel and its timers.
  return () => {
    listeners.splice(0).forEach(([type, fn, options]) => iconFrame.removeEventListener(type, fn, options));
    hint?.remove();
    if (previousPosition != null) iconFrame.style.position = previousPosition;
    hide();
    if (panel) cyclopediaScenePanels.delete(panel);
    panel = null;
    scene = null;
  };
}

/** [roomKey, room] pairs for actor scans — prefers mapsDatabase.getAllMaps(). */
function getCyclopediaAllRoomEntries() {
  const fromDb = mapsDbRef.getAllMaps?.();
  const rooms = (Array.isArray(fromDb) && fromDb.length > 0)
    ? fromDb
    : globalThis.state?.utils?.ROOMS;
  if (!rooms) return [];
  if (Array.isArray(rooms)) {
    return rooms.map((room, index) => [String(index), room]).filter(([, room]) => room);
  }
  return Object.entries(rooms);
}

const GAME_DATA = {
  MONSTER_STATS_CONFIG,
  // Live getters: creatureDatabase hydrates after load and reassigns these arrays.
  get UNOBTAINABLE_CREATURES() {
    return getCyclopediaUnobtainableCreatures();
  },
  get ALL_CREATURES() {
    return getCyclopediaObtainableCreatures();
  },
  get ALL_EQUIPMENT() {
    return getCyclopediaAllEquipmentNames();
  },
  HARDCODED_BOOSTED_MAP,
};

// =======================
// 2. Formatting & Small UI Helpers
// =======================

function renderCyclopediaProfileLoadingHtml() {
  return `
      <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; flex: 1 1 0; width: 100%; min-width: 0; min-height: 0; color: ${COLOR_CONSTANTS.TEXT}; text-align: center; padding: 20px; box-sizing: border-box;">
        <div style="font-size: 24px; margin-bottom: 16px;">${window.BANativeIcon.html('codex', 24)}</div>
        <div class="${FONT_CONSTANTS.SIZES.TITLE}" style="margin-bottom: 8px;">${ui('loadingTitle')}</div>
        <div class="${FONT_CONSTANTS.SIZES.SMALL}" style="color: ${COLOR_CONSTANTS.WARNING};">${ui('loadingSubtitle')}</div>
      </div>`;
}

function renderCyclopediaProfileErrorHtml(message, options = {}) {
  const { showRetry = false } = options;
  const retryBtn = showRetry
    ? `<button id="retry-profile-load" type="button" class="focus-style-visible flex items-center justify-center tracking-wide text-whiteRegular frame-1 active:frame-pressed-1 surface-regular gap-1 px-2 py-0.5 pb-[3px] ${FONT_CONSTANTS.SIZES.SMALL}" style="cursor: pointer;">${ui('retry')}</button>`
    : '';
  return `
      <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; color: ${COLOR_CONSTANTS.ERROR}; text-align: center; padding: 20px;">
        <div style="font-size: 48px; margin-bottom: 16px;">${window.BANativeIcon.html('exclamationmark', 48)}</div>
        <div class="${FONT_CONSTANTS.SIZES.TITLE}" style="margin-bottom: 8px;">${ui('errorTitle')}</div>
        <div class="${FONT_CONSTANTS.SIZES.SMALL}" style="margin-bottom: 16px; color: ${COLOR_CONSTANTS.WARNING};">${message}</div>
        ${retryBtn}
      </div>`;
}

/** Trailing-edge debounce. Each returned function owns its timer, so separate debounced handlers never cancel each other. */
function debounce(func, wait) {
  let timer = null;
  return function executedFunction(...args) {
    TimerManager.remove(timer);
    timer = setTimeout(() => {
      TimerManager.remove(timer);
      timer = null;
      func(...args);
    }, wait);
    TimerManager.add(timer);
  };
}

/** Flat buttons in the search field's sort and filter panel. */
const CYCLOPEDIA_SEARCH_CONTROL_STYLE = 'background: rgba(255, 255, 255, 0.1); color: #fff; border: 1px solid rgba(255, 255, 255, 0.2); padding: 3px 8px; border-radius: 2px; font-size: 12px; cursor: pointer; font-family: inherit; outline: none; white-space: nowrap; min-width: 56px; flex-shrink: 0;';

/**
 * The one Cyclopedia search row (creature / equipment lists, start-page search, player compare): the shared
 * game-look field, with room for controls beside it (append them to `row`; hidden ones take no space). The row has no
 * outer spacing: its host sets the padding. Clearing (button or Escape) dispatches a normal `input` event, so every consumer's own input
 * handler reacts the same way as to typing; `onClear` is for extra work only (e.g. resetting a result state).
 *
 * @param {object} [opts]
 * @param {string} [opts.placeholder] defaults to the shared "Search..."
 * @param {string} [opts.value]
 * @param {object} [opts.attrs] extra input properties (id, title, autocomplete, spellcheck, ...)
 * @param {() => void} [opts.onClear]
 * @returns {{ row: HTMLDivElement, input: HTMLInputElement }}
 */
function createCyclopediaSearchRow({ placeholder = '', value = '', attrs = null, onClear = null } = {}) {
  const { bar, input } = window.BAPanelStyle.searchInput({ placeholder, value, clearTitle: api.i18n.t('common.clearSearch') });
  if (attrs) Object.assign(input, attrs);
  if (onClear) {
    // Only the clear button and Escape send a scripted event; typing is trusted
    input.addEventListener('input', (event) => {
      if (!event.isTrusted && !input.value) onClear();
    });
  }
  const row = document.createElement('div');
  row.className = 'ba-form-row';
  row.style.cssText = 'grid-template-columns: minmax(0, 1fr); grid-auto-flow: column; grid-auto-columns: auto; width: 100%; flex-shrink: 0;';
  row.appendChild(bar);
  return { row, input };
}

/**
 * Collection filter chips for the list searches. Adapted, with thanks, from "Cyclopedia Filters" by Orw
 * (https://bestiaryarena.com/profile/orw). Each chip writes `word` / `not:word` into the search field.
 */
// `icons` (names under /assets/icons) replace the label on the chip; the tooltip still names it.
// 'T5' is drawn as text in the tier 5 rarity colour: the star-tier-5 gem reads as "sealed".
const getCyclopediaCreatureChips = () => [
  { flag: 'owned', label: ui('chips.owned'), hint: ui('chips.ownedHint') },
  { flag: 'normal', label: ui('chips.normal') },
  { flag: 'shiny', label: api.i18n.t('common.shiny'), icons: ['shiny-star'] },
  { flag: 'perfect-normal', label: ui('chips.perfectNormal'), icons: ['star-tier-hundo'], hint: ui('chips.perfectHint') },
  { flag: 'perfect-shiny', label: ui('chips.perfectShiny'), icons: ['star-tier-hundo', 'shiny-star'], hint: ui('chips.perfectHint') },
  { flag: 'awakened', label: api.i18n.t('common.awakened'), icons: ['star-tier-awaken'] },
  { flag: 'event', label: ui('tags.event'), icons: ['event-mini-icon'] }
];

const getCyclopediaEquipmentChips = () => [
  { flag: 'owned', label: ui('chips.ownedEquipment') },
  { flag: 'complete', label: ui('chips.completeT5'), icons: ['T5', 'heal', 'attackdamage', 'abilitypower'], hint: ui('chips.completeT5Hint') },
  { flag: 't5hp', label: 'T5 HP', icons: ['T5', 'heal'] },
  { flag: 't5ad', label: 'T5 AD', icons: ['T5', 'attackdamage'] },
  { flag: 't5ap', label: 'T5 AP', icons: ['T5', 'abilitypower'] },
  { flag: 'event', label: ui('tags.event'), icons: ['event-mini-icon'] }
];

/** First lines of every search tooltip, with examples that fit what is searched. */
function getCyclopediaSearchHelp(words, either, wholeName) {
  return ui('searchHelp.syntax', { words, either, wholeName });
}

/** Hover help of the Home search; the search words themselves are English. */
function getCyclopediaHomeSearchTooltip() {
  return [
    ui('searchTooltip'),
    getCyclopediaSearchHelp('mage minotaur', 'orc OR troll', 'Goblin'),
    ui('searchHelp.flags', { filters: 'role:mage, tag:poison, is:event, has:summon, not:shiny' }),
    api.i18n.t('common.statsList', { stats: 'hp>500, speed:100-200 (hp, ad, ap, armor, mr, speed, range)' })
  ].join('\n');
}

/** Plain words an equipment search reads as filters. */
const CYCLOPEDIA_EQUIPMENT_FLAGS = {
  event: 'event', events: 'event', owned: 'owned', complete: 'complete', t5: 't5', t5hp: 't5hp', t5ad: 't5ad', t5ap: 't5ap',
  unowned: 'not:owned'
};

/** Flags read from the player's collection: rows compute them fresh on every search. */
const CYCLOPEDIA_COLLECTION_FLAGS = new Set([
  'owned', 'normal', 'shiny', 'perfect-normal', 'perfect-shiny', 'awakened', 'complete', 't5', 't5hp', 't5ad', 't5ap'
]);

/** Flag a single search word asks for (`event`, `is:event`, `not:event`), or null. */
function readCyclopediaFlagToken(token, words) {
  const match = /^(?:(is|not):)?(.+)$/.exec(token.toLowerCase());
  if (!match) return null;
  const flag = words[match[2]] ?? (match[1] ? match[2] : null);
  if (!flag) return null;
  const negated = match[1] === 'not';
  return flag.startsWith('not:') ? { flag: flag.slice(4), negated: !negated } : { flag, negated };
}

/** Closes the open sort and filter panel and drops its document listeners; null while none is open. */
let closeCyclopediaViewMenu = null;

/**
 * The list's one view button and its panel: sort mode on top, filter chips below. The search field's
 * text stays the only filter state; a new sort mode is announced as an `input` event on that field.
 */
function createCyclopediaViewMenu(searchInput, chips, words, sortModes) {
  let sortMode = sortModes[0].mode;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = window.BAPanelStyle.classes.button;
  toggle.title = ui('sortAndFilter');
  toggle.setAttribute('aria-expanded', 'false');

  const panel = document.createElement('div');
  // Floats under the search row so opening it does not push the list down.
  panel.style.cssText = `display: none; position: absolute; top: 100%; left: 0; right: 0; z-index: 10; flex-wrap: wrap; gap: 3px; padding: 3px; max-height: 140px; overflow-y: auto; background: url("${window.BAAssets.url('background-dark')}") repeat; border: 1px solid rgba(255, 255, 255, 0.2); box-shadow: 0 4px 8px rgba(0, 0, 0, 0.6); box-sizing: border-box;`;

  // Filters get the game's textures in `sync`; the sort row above them stays flat grey, so the two read apart.
  const chipStyle = `${CYCLOPEDIA_SEARCH_CONTROL_STYLE} flex: 1 0 auto; padding: 2px 5px; min-width: 0; text-align: left; overflow: hidden; text-overflow: ellipsis;`;
  const tokens = () => searchInput.value.match(/(?:[^\s"]|"[^"]*"?)+/g) || [];
  const readState = (flag) => {
    const found = tokens().map((token) => readCyclopediaFlagToken(token, words)).find((t) => t?.flag === flag);
    if (!found) return 'any';
    return found.negated ? 'without' : 'with';
  };
  /** Drops the flags and adds `added` to every OR group, so a chip filters the whole list. */
  const write = (flags, added = null) => {
    const groups = [[]];
    tokens().forEach((token, index) => {
      if (index > 0 && /^or$/i.test(token)) groups.push([]);
      else if (index > 0 && /^and$/i.test(token)) return; // a space means the same
      else if (!flags.includes(readCyclopediaFlagToken(token, words)?.flag)) groups[groups.length - 1].push(token);
    });
    const kept = groups.filter((group) => group.length);
    if (added) {
      if (!kept.length) kept.push([]);
      kept.forEach((group) => group.push(added));
    }
    searchInput.value = kept.map((group) => group.join(' ')).join(' OR ');
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
  };

  const sortRow = document.createElement('div');
  sortRow.style.cssText = 'flex: 1 0 100%; display: flex; gap: 3px; padding-bottom: 3px; border-bottom: 1px solid rgba(255, 255, 255, 0.2);';
  const sortButtons = sortModes.map(({ mode, label }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.title = ui('sortBy', { label: label.toLowerCase() });
    button.style.cssText = `${CYCLOPEDIA_SEARCH_CONTROL_STYLE} flex: 1 1 0; min-width: 0;`;
    button.addEventListener('click', () => {
      sortMode = mode;
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    sortRow.appendChild(button);
    return { button, mode };
  });
  panel.appendChild(sortRow);

  const buttons = chips.map(({ flag, label, hint, icons }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.style.cssText = `${chipStyle} display: flex; align-items: center; justify-content: center; gap: 2px; min-width: 32px; min-height: 20px;`;
    button.title = [label, hint, ui('filterCycle')].filter(Boolean).join('. ');
    button.addEventListener('click', () => {
      const state = readState(flag);
      write([flag], state === 'any' ? flag : state === 'with' ? `not:${flag}` : null);
    });
    panel.appendChild(button);
    return { button, flag, label, icons };
  });

  const reset = document.createElement('button');
  reset.type = 'button';
  reset.textContent = api.i18n.t('common.reset');
  reset.style.cssText = `${chipStyle} background: rgba(200, 50, 50, 0.6); border-color: #ff6666; text-align: center;`;
  reset.addEventListener('click', () => write(chips.map((chip) => chip.flag)));
  panel.appendChild(reset);

  const sync = () => {
    let active = 0;
    buttons.forEach(({ button, flag, label, icons }) => {
      const state = readState(flag);
      if (state !== 'any') active++;
      const content = icons
        ? icons.map((name) => {
          if (name === 'T5') {
            const tag = document.createElement('span');
            tag.textContent = name;
            tag.style.color = '#ffa733';
            return tag;
          }
          const img = document.createElement('img');
          img.src = `/assets/icons/${name}.png`;
          img.alt = '';
          img.className = 'pixelated';
          img.style.cssText = 'max-width: 14px; max-height: 14px;';
          return img;
        })
        : [label];
      button.replaceChildren(...content);
      const texture = state === 'with' ? 'background-green' : state === 'without' ? 'background-red' : 'background-regular';
      button.style.background = `${window.BAAssets.css(texture)} repeat`;
      button.setAttribute('aria-label', state === 'any' ? label : `${label}, ${ui(`filterStates.${state}`)}`);
    });
    const sortLabel = sortModes.find((entry) => entry.mode === sortMode).label;
    toggle.textContent = `${sortLabel}${active ? ` (${active})` : ''} ▾`;
    sortButtons.forEach(({ button, mode }) => {
      button.setAttribute('aria-pressed', String(mode === sortMode));
      button.style.background = mode === sortMode ? '#8a8a8a' : '#575757';
    });
    toggle.style.color = active ? 'rgb(248, 200, 16)' : '';
    reset.style.visibility = active ? 'visible' : 'hidden';
  };
  searchInput.addEventListener('input', sync);
  const onOutsidePress = (e) => {
    if (!panel.contains(e.target) && !toggle.contains(e.target)) close();
  };
  // On window in the capture phase: Esc must close only this panel, before the dialog sees it.
  const onEscape = (e) => {
    if (e.key !== 'Escape') return;
    const visible = panel.isConnected && panel.offsetParent !== null;
    close();
    if (!visible) return;
    e.preventDefault();
    e.stopPropagation();
  };
  const close = () => {
    panel.style.display = 'none';
    toggle.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onOutsidePress, true);
    window.removeEventListener('keydown', onEscape, true);
    if (closeCyclopediaViewMenu === close) closeCyclopediaViewMenu = null;
  };
  toggle.addEventListener('click', () => {
    if (panel.style.display !== 'none') {
      close();
      return;
    }
    closeCyclopediaViewMenu?.();
    panel.style.display = 'flex';
    toggle.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', onOutsidePress, true);
    window.addEventListener('keydown', onEscape, true);
    closeCyclopediaViewMenu = close;
  });
  sync();
  return { toggle, panel, getSortMode: () => sortMode };
}

const CYCLOPEDIA_LIST_SEARCH_DEBOUNCE_MS = 150;

/** List search row: shared search field plus the sort and filter button. */
function createCyclopediaSearchBar(chips, words, sortModes) {
  const searchContainer = document.createElement('div');
  searchContainer.className = 'cyclopedia-list-search';
  searchContainer.style.cssText = 'position: relative; display: flex; flex-direction: column; width: 100%; min-width: 0; flex-shrink: 0; padding: 4px; box-sizing: border-box;';
  const { row, input: searchInput } = createCyclopediaSearchRow();
  const { toggle, panel, getSortMode } = createCyclopediaViewMenu(searchInput, chips, words, sortModes);

  row.appendChild(toggle);
  searchContainer.append(row, panel);
  return { searchContainer, searchInput, getSortMode };
}

/**
 * Row metadata for a Cyclopedia list box: the row, its label span, a normalised label, and
 * whatever `extra(label)` adds (usage counts, sort keys). Remembers the original order so
 * "Name" mode can restore it, and strips a leading "NN% " left behind by a previous sort mode.
 */
function buildCyclopediaListRowMeta(box, extra) {
  const rows = Array.from(box.querySelectorAll('.cyclopedia-list-item'))
    .filter((el) => !!el.querySelector('span'));
  return rows.map((row, idx) => {
    if (!row.dataset.originalOrder) row.dataset.originalOrder = String(idx);
    const span = row.querySelector('span');
    if (span && !span.dataset.baseLabel) {
      span.dataset.baseLabel = stripCyclopediaPercentPrefix(span.textContent);
    }
    const label = stripCyclopediaPercentPrefix(span?.dataset.baseLabel || span?.textContent || row.textContent);
    const meta = { row, idx, span, label, labelNorm: label.toLowerCase(), searchName: cyclopediaSearchText(label) };
    // Copy property descriptors, not values, so `extra` can return lazy getters (see memoizeLazy)
    // that only run when a sort mode or filter actually reads them.
    return Object.defineProperties(meta, Object.getOwnPropertyDescriptors(extra(label)));
  });
}

/** Runs `compute` on first call and returns that result afterwards. */
function memoizeLazy(compute) {
  let done = false;
  let value;
  return () => {
    if (!done) {
      value = compute();
      done = true;
    }
    return value;
  };
}

/** Plain words a creature search reads as `is:` / `has:` filters. */
const CYCLOPEDIA_BARE_FLAGS = {
  event: 'event', events: 'event', unobtainable: 'unobtainable', ranged: 'ranged', melee: 'melee',
  summon: 'has:summon', summons: 'has:summon', summoner: 'has:summon',
  owned: 'owned', normal: 'normal', shiny: 'shiny', 'perfect-normal': 'perfect-normal',
  'perfect-shiny': 'perfect-shiny', awakened: 'awakened', unowned: 'not:owned'
};

/** Words the Home search also reads as flags, besides looking for them in the text. `normal` would match nearly everything. */
const CYCLOPEDIA_HOME_BARE_FLAGS = { ...CYCLOPEDIA_BARE_FLAGS, ...CYCLOPEDIA_EQUIPMENT_FLAGS };
delete CYCLOPEDIA_HOME_BARE_FLAGS.normal;

/** Base-stat search keys -> the metadata / snapshot field they read (`hp:>500`, `mr:30-60`, `range:>=4`). */
const CYCLOPEDIA_STAT_FILTERS = {
  hp: 'hp', ad: 'ad', ap: 'ap', armor: 'armor', mr: 'magicResist', speed: 'speed', range: 'range'
};

/** Text as searches compare it: normalized, and without apostrophes, so `kings` finds "King's". */
function cyclopediaSearchText(value) {
  return window.BASearch.normalize(value).replace(/['’`´]/g, '');
}

/**
 * The search syntax of every Cyclopedia search field, on top of window.BASearch (AND / OR groups):
 *   minotaur mage      every word must match, in any order (a space means AND)
 *   orc OR troll       AND binds tighter than OR
 *   "orc"              the whole name
 *   role:mage  tag:poison  is:event  has:summon  not:shiny   (value may be quoted: role:"two words")
 *   hp:500  hp>500  hp:<=300  hp:200-400   for hp / ad / ap / armor / mr / speed / range
 * A filter that is still being typed (`role:`, `hp>`) is ignored.
 *
 * `bareFlags` maps plain words to flags, so `event` works like `is:event`; a value that starts with `not:` negates.
 *
 * Returns { terms, phrases, hasFilters, test(matchTerm) }. A term is
 *   { type: 'text', value, exact, flag?, negated? } | { type: 'role' | 'tag', value }
 *   | { type: 'flag', flag, negated } | { type: 'stat', stat, op, a, b }
 * `phrases` holds the plain words of each AND / OR part joined together, for ranking.
 */
function parseCyclopediaSearchQuery(searchTerm, bareFlags = {}) {
  const statKeys = Object.keys(CYCLOPEDIA_STAT_FILTERS).join('|');
  const num = String.raw`(\d+(?:\.\d+)?)`;
  const statRe = new RegExp(`^(${statKeys})(?::(>=|<=|>|<|=)?|(>=|<=|>|<|=))${num}(?:-${num})?$`, 'i');
  const unfinishedRe = new RegExp(`^(?:(?:role|tag|is|has|not):|(?:${statKeys})(?::[<>=]*|[<>=]+))$`, 'i');
  const statSpacingRe = new RegExp(String.raw`(^|\s)(${statKeys})\s*(:?)\s*(>=|<=|>|<|=)\s*(?=\d|$)`, 'gi');
  const readFlag = (word, negated) => {
    const flag = bareFlags[word] ?? word;
    return flag.startsWith('not:') ? { flag: flag.slice(4), negated: !negated } : { flag, negated };
  };

  const readTerm = (token) => {
    const quoted = /^"([^"]*)("?)$/.exec(token);
    if (quoted) {
      const value = cyclopediaSearchText(quoted[1]);
      return value ? { type: 'text', value, exact: quoted[2] === '"' } : null;
    }
    if (unfinishedRe.test(token)) return null;
    const stat = statRe.exec(token);
    if (stat) {
      const [, key, colonOp, op, a, b] = stat;
      return { type: 'stat', stat: CYCLOPEDIA_STAT_FILTERS[key.toLowerCase()], op: b != null ? '-' : (colonOp || op || '='), a: Number(a), b: Number(b) };
    }
    const filter = /^(role|tag|is|has|not):"?([^"]*)"?$/i.exec(token);
    if (filter) {
      const key = filter[1].toLowerCase();
      const value = window.BASearch.normalize(filter[2]);
      if (!value) return null;
      if (key === 'role' || key === 'tag') return { type: key, value };
      if (key === 'has') return { type: 'flag', flag: `has:${value}`, negated: false };
      return { type: 'flag', ...readFlag(value, key === 'not') };
    }
    const value = cyclopediaSearchText(token);
    if (!value) return null;
    return Object.hasOwn(bareFlags, value)
      ? { type: 'text', value, exact: false, ...readFlag(value, false) }
      : { type: 'text', value, exact: false };
  };

  const parts = new Map(); // AND / OR part -> its terms
  const terms = [];
  const phrases = [];
  window.BASearch.terms(searchTerm).forEach((part) => {
    if (parts.has(part)) return;
    const tokens = part.replace(statSpacingRe, '$1$2$3$4').match(/(?:role|tag|is|has|not):"[^"]*"?|"[^"]*"?|[^\s"]+/gi) || [];
    const partTerms = tokens.map(readTerm).filter(Boolean);
    parts.set(part, partTerms);
    terms.push(...partTerms);
    const phrase = partTerms.filter((term) => term.type === 'text').map((term) => term.value).join(' ');
    if (phrase) phrases.push(phrase);
  });
  return {
    terms,
    phrases,
    hasFilters: terms.some((term) => term.type !== 'text'),
    test: (matchTerm) => window.BASearch.test(searchTerm, (part) => parts.get(part).every(matchTerm))
  };
}

/**
 * Judges the filter terms of one row. `source` may carry `roles`, `tags`, `flags`, `collection` and `stats`;
 * a filter whose data is missing matches neither way.
 */
function createCyclopediaFilterMatcher(source) {
  // Read once per row and search, and only when a collection flag is asked for
  const getCollection = memoizeLazy(() => source.collection ?? null);
  return (term) => {
    switch (term.type) {
      case 'role': return !!source.roles?.includes(term.value);
      case 'tag': return !!source.tags?.includes(term.value);
      case 'stat': return matchesCyclopediaStatFilter(source.stats?.[term.stat], term);
      default: {
        const flags = CYCLOPEDIA_COLLECTION_FLAGS.has(term.flag) ? getCollection() : source.flags;
        return !!flags && flags.has(term.flag) !== term.negated;
      }
    }
  };
}

/** Lazy search data of one creature, for createCyclopediaFilterMatcher. */
function createCreatureSearchSource(creatureName) {
  const getRoles = memoizeLazy(() => (getCreatureRoles(creatureName) || []).map((role) => String(role).toLowerCase()));
  const getFacts = memoizeLazy(() => getCreatureSearchFacts(creatureName));
  return {
    get roles() { return getRoles(); },
    get tags() { return getFacts().tags; },
    get flags() { return getFacts().flags; },
    get stats() { return getFacts().stats; },
    get collection() { return getCreatureCollectionFlags(creatureName); }
  };
}

/** Lazy search data of one equipment, for createCyclopediaFilterMatcher. */
function createEquipmentSearchSource(equipmentName) {
  const getFlags = memoizeLazy(() => getEquipmentSearchFlags(equipmentName));
  return {
    get flags() { return getFlags(); },
    get collection() { return getEquipmentCollectionFlags(equipmentName); }
  };
}

/** Whether `value` satisfies one parsed stat filter (`=` also accepts the exact number only). */
function matchesCyclopediaStatFilter(value, { op, a, b }) {
  if (!Number.isFinite(value)) return false;
  if (op === '-') return value >= Math.min(a, b) && value <= Math.max(a, b);
  return window.BASearch.compare(value, op, a);
}

/** Search string that filters a creature list to one role, e.g. `role:Mage` or `role:"Foo Bar"`. */
function buildRoleSearchQuery(role) {
  return /\s/.test(role) ? `role:"${role}"` : `role:${role}`;
}

/**
 * Sorts (`comparator`, or original order when null), relabels (`formatLabel`) and
 * search-filters the rows built by buildCyclopediaListRowMeta. Returns the visible count.
 *
 * `orderKey` names the current sort mode: the sort/relabel pass (which re-appends every row) only
 * runs when it differs from the box's last applied key, so typing only toggles row visibility.
 * Omit it to force the pass on every call.
 */
function filterCyclopediaListRows(box, rowMeta, searchTerm, { comparator = null, formatLabel = null, orderKey = null, bareFlags = {} } = {}) {
  const query = parseCyclopediaSearchQuery(searchTerm, bareFlags);
  if (orderKey == null || box._cyclopediaOrderKey !== orderKey) {
    const listGrid = box.querySelector('div[data-nopadding="true"]');
    if (listGrid) {
      const order = comparator || ((a, b) => Number(a.row.dataset.originalOrder) - Number(b.row.dataset.originalOrder));
      rowMeta.slice().sort(order).forEach((m) => listGrid.appendChild(m.row));
    }
    if (formatLabel) {
      rowMeta.forEach((meta) => {
        if (meta.span) meta.span.textContent = formatLabel(meta);
      });
    }
    box._cyclopediaOrderKey = orderKey;
  }
  let visibleCount = 0;
  rowMeta.forEach((meta) => {
    const matchFilter = createCyclopediaFilterMatcher(meta);
    // A plain word that names a flag (`event`) is only a filter here
    const isVisible = query.test((term) => {
      if (term.type !== 'text' || term.flag) return matchFilter(term);
      return term.exact ? meta.searchName === term.value : meta.searchName.includes(term.value);
    });
    const display = isVisible ? '' : 'none';
    if (meta.row.style.display !== display) meta.row.style.display = display;
    if (isVisible) visibleCount++;
  });
  return visibleCount;
}

/**
 * Usage in the player's saved boards, without dynamic event maps. `readGameId(piece)` names what a piece uses, or null.
 * `mapsByGameId` is gameId -> Map(mapId -> { floors, counts }): the floors with a saved board (null when
 * an older save does not say), and how many copies each board has. Its size is the number of maps, however many floors or copies there are.
 */
function collectCyclopediaUsage(context, readGameId) {
  const mapsByGameId = new Map();
  const mapIds = new Set();
  globalThis.mapsDatabase.getSavedBoards(context?.boardConfigs).forEach(({ mapId, floor, pieces }) => {
    mapIds.add(mapId);
    const copies = new Map();
    pieces.forEach((piece) => {
      const gameId = readGameId(piece);
      if (gameId != null) copies.set(gameId, (copies.get(gameId) || 0) + 1);
    });
    copies.forEach((count, gameId) => {
      if (!mapsByGameId.has(gameId)) mapsByGameId.set(gameId, new Map());
      const maps = mapsByGameId.get(gameId);
      if (!maps.has(mapId)) maps.set(mapId, { floors: new Set(), counts: [] });
      const usage = maps.get(mapId);
      // An older save has no floor (null), so the map's floors are not fully known: show none.
      if (floor == null) usage.floors = null;
      else usage.floors?.add(floor);
      usage.counts.push(count);
    });
  });
  return { mapsByGameId, totalMaps: mapIds.size };
}

/** Usage share as "12%", or "<1%" for something used on so few maps that it would round down to 0%. */
function formatCyclopediaUsagePercent(mapCount, totalMaps) {
  if (!mapCount || !totalMaps) return '0%';
  return `${Math.floor((mapCount / totalMaps) * 100) || '<1'}%`;
}

/** "Used on 12 maps (15%)", the Player usage line of a creature or item. */
function formatCyclopediaUsageLine(mapCount, totalMaps) {
  if (!totalMaps) return ui('usageNone');
  return ui(mapCount === 1 ? 'usedOnMap' : 'usedOnMaps', { count: mapCount, percent: formatCyclopediaUsagePercent(mapCount, totalMaps) });
}

/** Creature usage in the player's saved boards (see collectCyclopediaUsage). */
function getCyclopediaCreatureUsage() {
  try {
    const context = globalThis.state?.player?.getSnapshot?.()?.context;
    const gameIdById = new Map((context?.monsters ?? []).map((m) => [m.id, m.gameId]));
    return collectCyclopediaUsage(context, (piece) => gameIdById.get(piece?.monsterId));
  } catch (error) {
    console.warn('[Cyclopedia] Error reading creature usage:', error);
    return { mapsByGameId: new Map(), totalMaps: 0 };
  }
}

/** "×3", or "×2-3" when the boards or floors differ. */
function formatCyclopediaCountRange(counts) {
  const min = Math.min(...counts);
  const max = Math.max(...counts);
  return min === max ? `×${max}` : `×${min}-${max}`;
}

/** The maps of a Player usage panel in game order: map name, floors with a saved board, and copies when more than one. */
function createCyclopediaUsageMapRows(maps) {
  const order = globalThis.mapsDatabase.buildMapOrderIndex();
  return [...(maps ?? [])]
    .sort(([a], [b]) => (order.get(a) ?? Infinity) - (order.get(b) ?? Infinity))
    .map(([mapId, { floors, counts }]) => {
      let right = null;
      if (Math.max(...counts) > 1) {
        right = document.createElement('span');
        right.textContent = formatCyclopediaCountRange(counts);
        right.style.cssText = `margin-left: 8px; white-space: nowrap; color: ${COLOR_CONSTANTS.PRIMARY};`;
      }
      return createCyclopediaMapRow({
        mapName: getCyclopediaRoomDisplayName(mapId), floors, right, roomId: mapId, padding: '3px 0'
      });
    });
}

function createNoResultsMessage(text) {
  const msg = document.createElement('div');
  msg.className = FONT_CONSTANTS.SIZES.SMALL;
  msg.textContent = text;
  msg.style.cssText = 'display:none; text-align:center; color:#aaa; font-style:italic; padding:6px 4px;';
  return msg;
}

function mountNoResultsInsideList(box, noResultsEl) {
  const listGrid = box.querySelector('div[data-nopadding="true"]');
  if (listGrid) {
    listGrid.appendChild(noResultsEl);
    return;
  }
  box.appendChild(noResultsEl);
}


const FormatUtils = {
  time: function(ms) {
    if (!ms || isNaN(ms) || ms < 0) return '--:--:--';
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60) % 60;
    const seconds = totalSeconds % 60;
    return `${hours.toString().padStart(2,'0')}:${minutes.toString().padStart(2,'0')}:${seconds.toString().padStart(2,'0')}`;
  },

  ticks: function(ticks) {
    if (!ticks || isNaN(ticks)) return api.i18n.t('common.notAvailable');
    return `${ticks.toString()} ticks`;
  },

  currency: function(n) {
    const [divisor, suffix] = n >= 1_000_000_000 ? [1_000_000_000, 'KKK'] : n >= 1_000_000 ? [1_000_000, 'KK'] : n >= 1_000 ? [1_000, 'K'] : [1, ''];
    return window.BestiaryModAPI.i18n.formatNumber(n / divisor, { maximumFractionDigits: 2 }) + suffix;
  },

  number: function(n) { return n !== undefined ? window.BestiaryModAPI.i18n.formatNumber(n) : '-'; },

  /** 7825 -> "7.8k" ("7,8k" in Portuguese), 1250000 -> "1.3kk"; smaller numbers stay as they are. */
  compact: function(n) {
    n = Number(n) || 0;
    if (n >= 1_000_000) return window.BestiaryModAPI.i18n.formatNumber(n / 1_000_000, 1) + 'kk';
    if (n >= 1_000) return window.BestiaryModAPI.i18n.formatNumber(n / 1_000, 1) + 'k';
    return String(n);
  },

  date: function(ts) {
    if (!ts) return '-';
    try {
      return new Date(Number(ts)).toLocaleDateString(api.i18n.pick('en-GB', 'pt-BR'), { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
    } catch (e) { return '-'; }
  },

  direction: function(direction) {
    if (!direction) return '';
    
    const directionMap = {
      'north': '↑', 'south': '↓', 'east': '→', 'west': '←',
      'northeast': '↗', 'northwest': '↖', 'southeast': '↘', 'southwest': '↙'
    };
    
    return directionMap[direction.toLowerCase()] || direction;
  }
};



// =======================
// 3. Global State & Configuration
// =======================
/** Game's current season (api.util.getCurrentSeason); 2 until state is ready. */
function getCurrentGameSeason() {
  return window.BestiaryModAPI?.util?.getCurrentSeason?.() ?? 2;
}

/** Map of at most `maxSize` entries that forgets each one `ttl` ms after it was stored. */
function createTtlCache(maxSize, ttl) {
  const entries = new Map();
  return {
    get(key, maxAge = ttl) {
      const entry = entries.get(key);
      if (!entry) return null;
      if (Date.now() - entry.timestamp < maxAge) return entry.data;
      entries.delete(key);
      return null;
    },
    set(key, data) {
      entries.delete(key);
      entries.set(key, { data, timestamp: Date.now() });
      if (entries.size > maxSize) entries.delete(entries.keys().next().value);
    },
    clear: () => entries.clear()
  };
}

const cyclopediaState = {
  /** Season number (1..current) — filters profilePageData season stats and season-scoped rooms/highscores in Cyclopedia. */
  profileSeason: getCurrentGameSeason(),
  /** Latest raw JSON from serverSide.profilePageData (start page) for season-scoped leaderboard rows. */
  lastStartupProfileData: null,
  /** Last selected map/region in Maps tab; prevents empty first render. */
  mapsLastSelectedMapId: null, mapsLastSelectedRegionId: null,
  monsterNameMap: null, monsterLocationCache: new Map(),
  /** When true, creature detail shows awakened ability text until toggled off. */
  creatureDetailShowAwakenedAbility: false,
  /** The awakened view was switched on by a marked awakened copy, so it ends with that creature's page. */
  awakenedSetByMark: false,
  combatTimeUnit: 'seconds', // 'seconds' | 'ticks'
  searchedUsername: null,
  /** Set by the Bestiary and Maps tabs while the window is open. */
  setBestiarySearchQuery: null, refreshLocalRunTables: null,
  cache: { profiles: createTtlCache(50, 900000), rankings: createTtlCache(20, 600000), mapRecordLeaders: new Map() },
  lastModalOpenAt: 0,
  rateLimitedUntil: 0,

  clearCache() {
    this.cache.profiles.clear();
    this.cache.rankings.clear();
    this.cache.mapRecordLeaders.clear();
    resetMapRecordSyncCheck();
    clearCyclopediaApiPendingRequests();
  }
};

function getCyclopediaProfileSeasons() {
  return Array.from({ length: getCurrentGameSeason() }, (_, i) => i + 1);
}

const CYCLOPEDIA_ASSETS = {
  shinyStar: 'https://bestiaryarena.com/assets/icons/shiny-star.png',
  starTierShiny: 'https://bestiaryarena.com/assets/icons/star-tier-shiny.png',
  starTierHundo: 'https://bestiaryarena.com/assets/icons/star-tier-hundo.png',
  starTierAwaken: 'https://bestiaryarena.com/assets/icons/star-tier-awaken.png',
  starTier: 'https://bestiaryarena.com/assets/icons/star-tier.png',
  speed: 'https://bestiaryarena.com/assets/icons/speed.png',
  floors: 'https://bestiaryarena.com/assets/icons/floors.png',
  raid: 'https://bestiaryarena.com/assets/icons/raid.png',
  eventMini: 'https://bestiaryarena.com/assets/icons/event-mini-icon.png',
  enemy: 'https://bestiaryarena.com/assets/icons/enemy.png',
  stamina: 'https://bestiaryarena.com/assets/icons/stamina.png'
};

function getSeason2RankBracketFromPosition(positionRaw, totalRaw) {
  const rankPos = Number(positionRaw);
  if (!Number.isFinite(rankPos) || rankPos <= 0) return null;
  if (rankPos <= 20) return 'CHALLENGER';

  const totalPlayers = Number(totalRaw);
  if (!Number.isFinite(totalPlayers) || totalPlayers <= 0) return null;

  const percentile = (rankPos / totalPlayers) * 100;
  if (percentile <= 5) return 'DIAMOND';
  if (percentile <= 15) return 'PLATINUM';
  if (percentile <= 30) return 'GOLD';
  if (percentile <= 60) return 'SILVER';
  return null;
}

function getSeason2MetricBracket(profileData, seasonEntry, seasonNum, metricKey) {
  if (Number(seasonNum) !== 2) return null;
  const metric = String(metricKey || '').trim().toLowerCase();
  if (!metric) return null;

  const explicitBracket = seasonEntry?.[`${metric}Bracket`];
  if (explicitBracket !== undefined && explicitBracket !== null && String(explicitBracket).trim() !== '') {
    return String(explicitBracket).trim().toUpperCase();
  }

  const positionCandidate = seasonEntry?.[`${metric}Position`]
    ?? seasonEntry?.[`${metric}Pos`]
    ?? (metric === 'rank'
      ? (seasonEntry?.rankPosition ?? seasonEntry?.position)
      : undefined)
    ?? (metric === 'rank'
      ? (profileData?.rankPointsPosition ?? profileData?.rankPosition ?? profileData?.position)
      : (profileData?.[`${metric}Position`] ?? profileData?.[`${metric}Pos`]));

  const totalPlayersCandidate = seasonEntry?.totalPlayers
    ?? seasonEntry?.playersCount
    ?? seasonEntry?.playerCount
    ?? profileData?.totalPlayers
    ?? profileData?.playersCount
    ?? profileData?.playerCount;

  return getSeason2RankBracketFromPosition(positionCandidate, totalPlayersCandidate);
}

function unwrapProfilePageJson(profileData) {
  if (!profileData) return null;
  return profileData.json !== undefined ? profileData.json : profileData;
}

function getLatestProfileSeason(profileData, fallbackSeason = getCurrentGameSeason()) {
  const pd = unwrapProfilePageJson(profileData);
  const list = Array.isArray(pd?.seasons) ? pd.seasons : [];
  let latest = Number(fallbackSeason) || getCurrentGameSeason();
  list.forEach((entry) => {
    const sn = Number(entry?.season);
    if (Number.isFinite(sn) && sn > latest) latest = sn;
  });
  return latest;
}

function cyclopediaSeasonNA() {
  return api.i18n.t('common.notAvailable');
}

function getActiveProfileSeasonNumber() {
  return cyclopediaState.profileSeason || 1;
}

function filterProfileArrayBySeason(arr, seasonNum) {
  if (!Array.isArray(arr)) return [];
  const hasSeasonTaggedEntries = arr.some(
    (item) => item && item.season !== undefined && item.season !== null
  );
  return arr.filter((item) => {
    // Some payloads omit `season` on all rows (current-season-only snapshots).
    // In that case, allow untagged rows for the selected season instead of hiding them.
    if (!item || item.season === undefined || item.season === null) return !hasSeasonTaggedEntries || Number(seasonNum) === 1;
    return Number(item.season) === Number(seasonNum);
  });
}

function findProfileSeasonEntry(profileData, seasonNum) {
  const pd = unwrapProfilePageJson(profileData);
  const list = pd?.seasons;
  if (!Array.isArray(list)) return null;
  return list.find((s) => Number(s?.season) === Number(seasonNum)) || null;
}

/** Apply selected season aggregates to profile copy for Player stats table (rankings rows). */
function patchProfileDataForActiveSeason(profileData, seasonNum) {
  const pd = unwrapProfilePageJson(profileData);
  if (!pd) return profileData;
  const next = { ...pd };
  const s = findProfileSeasonEntry(pd, seasonNum);
  if (s) {
    next.rankPoints = s.rank;
    next.ticks = s.ticks;
    next.floors = s.floors;
    const season2RankBracket = getSeason2MetricBracket(pd, s, seasonNum, 'rank');
    const season2TicksBracket = getSeason2MetricBracket(pd, s, seasonNum, 'ticks');
    const season2FloorsBracket = getSeason2MetricBracket(pd, s, seasonNum, 'floors');
    if (season2RankBracket) {
      next.rankPointsPosition = season2RankBracket;
    } else if (s.rankBracket !== undefined && s.rankBracket !== null && s.rankBracket !== '') {
      next.rankPointsPosition = String(s.rankBracket);
    }
    if (season2TicksBracket) {
      next.ticksPosition = season2TicksBracket;
    } else if (s.ticksBracket !== undefined && s.ticksBracket !== null && s.ticksBracket !== '') {
      next.ticksPosition = String(s.ticksBracket);
    }
    if (season2FloorsBracket) {
      next.floorsPosition = season2FloorsBracket;
    } else if (s.floorsBracket !== undefined && s.floorsBracket !== null && s.floorsBracket !== '') {
      next.floorsPosition = String(s.floorsBracket);
    }
  }
  return next;
}

/**
 * Build per-room stats from profilePageData for a season (speedrun/rank/floor rows in leaderboards).
 * Merges `rooms`, `highscores`, and `floorHighscores` when entries carry `season`.
 */
function filterRoomsMapBySeason(rooms, seasonNum) {
  if (!rooms || typeof rooms !== 'object') return {};
  const hasSeasonTaggedRooms = Object.values(rooms).some(
    (roomData) => roomData && typeof roomData === 'object' && roomData.season !== undefined && roomData.season !== null
  );
  const out = {};
  for (const [roomId, roomData] of Object.entries(rooms)) {
    if (!roomData || typeof roomData !== 'object') continue;
    if (roomData.season !== undefined && roomData.season !== null) {
      if (Number(roomData.season) === Number(seasonNum)) out[roomId] = roomData;
    } else if (!hasSeasonTaggedRooms || Number(seasonNum) === 1) {
      out[roomId] = roomData;
    }
  }
  return out;
}

function mergeProfileRoomsForSeason(profileData, seasonNum) {
  const pd = unwrapProfilePageJson(profileData);
  if (!pd) return {};
  const merged = { ...filterRoomsMapBySeason(pd.rooms || {}, seasonNum) };

  const highscores = filterProfileArrayBySeason(pd.highscores || [], seasonNum);
  highscores.forEach((score) => {
    if (!score?.roomId) return;
    const rid = score.roomId;
    if (!merged[rid]) merged[rid] = {};
    const m = merged[rid];
    if (score.rank === -1) {
      if (score.ticks != null && (m.ticks === undefined || score.ticks < m.ticks)) {
        m.ticks = score.ticks;
      }
    } else if (score.rank != null && score.rank > 0) {
      if (m.rank === undefined || score.rank < m.rank) {
        m.rank = score.rank;
        if (score.rankTicks !== undefined) m.rankTicks = score.rankTicks;
      }
    }
  });

  filterProfileArrayBySeason(pd.floorHighscores || [], seasonNum).forEach((fh) => {
    if (!fh || fh.softDeleted || !fh.roomId) return;
    const rid = fh.roomId;
    if (!merged[rid]) merged[rid] = {};
    const m = merged[rid];
    if (fh.floor !== undefined && fh.floor !== null) m.floor = fh.floor;
    if (fh.ticks !== undefined && fh.ticks !== null) {
      m.floorTicks = fh.ticks;
      if (m.ticks === undefined) m.ticks = fh.ticks;
    }
  });

  return merged;
}

/** Shallow copy of profile JSON with season-filtered rooms / highscores / floorHighscores for search UI. */
function narrowProfilePageDataForSeason(profileData, seasonNum) {
  const pd = unwrapProfilePageJson(profileData);
  if (!pd) return profileData;
  return {
    ...pd,
    rooms: mergeProfileRoomsForSeason(pd, seasonNum),
    highscores: filterProfileArrayBySeason(pd.highscores || [], seasonNum),
    floorHighscores: filterProfileArrayBySeason(pd.floorHighscores || [], seasonNum)
  };
}

function getYourRoomsForCyclopediaSeason(liveRooms) {
  const season = cyclopediaState.profileSeason || 1;
  const cached = cyclopediaState.lastStartupProfileData;
  if (!cached) {
    // Bootstrap fallback: first render can happen before profilePageData is cached.
    // Show live room stats immediately, then refresh to season-scoped data once cache arrives.
    return liveRooms || {};
  }
  const fromProfile = mergeProfileRoomsForSeason(cached, season);
  if (Object.keys(fromProfile).length > 0) return fromProfile;
  if (Number(season) === 1) return liveRooms || {};
  return {};
}

function refreshLeaderboardCacheYourRoomsForSeason() {
  const w = typeof window !== 'undefined' ? window.currentSpeedrunRankData : null;
  if (!w || typeof w !== 'object') return;
  const live = globalThis.state?.player?.getSnapshot?.()?.context?.rooms;
  w.yourRooms = getYourRoomsForCyclopediaSeason(live);
}

// =======================
// 4. Lifecycle Managers
// =======================

/** Every timeout and interval that must not outlive the window (`cleanup` runs when it closes and when the mod is disabled). */
const TimerManager = {
  timers: new Set(),
  add(timer) { this.timers.add(timer); },
  /** Stops a timeout or interval; ids of ones that already ran are fine. */
  remove(timer) {
    clearTimeout(timer);
    this.timers.delete(timer);
  },
  cleanup() {
    removeCyclopediaScenePanels();
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers.clear();
  }
};

/** Aborted when the open window closes: the lifetime of its fetches, page-wide listeners and observers. Null while closed. */
let activeModalLifetime = null;

/** Runs `fn` once when the open Cyclopedia window closes. */
function onCyclopediaClose(fn) {
  activeModalLifetime?.signal.addEventListener('abort', fn, { once: true });
}

function registerModalObserver(observer) {
  onCyclopediaClose(() => observer.disconnect());
}

/** `addEventListener` on something that outlives the window (document, window); closing the window removes it. */
function registerModalHandler(target, eventType, handler, options = {}) {
  if (activeModalLifetime) target.addEventListener(eventType, handler, { ...options, signal: activeModalLifetime.signal });
}

// =======================
// 5. Creature & Equipment Resolution
// =======================

/** Resolve display query + gameId for a creature name (Albino Gazer → Mystic Gazer / 97). */
function resolveCreatureGameId(creatureName) {
  const displayQuery = cyclopediaResolveCreatureQuery(creatureName);
  let gameId = displayQuery.gameId ?? null;
  const lookupName = (displayQuery.baseSpecies || creatureName).trim().toLowerCase();

  if (gameId == null) {
    const db = window.creatureDatabase;
    if (typeof buildCyclopediaMonsterNameMap === 'function') {
      buildCyclopediaMonsterNameMap();
    }
    const nameMap = typeof db?.getMonsterNameMap === 'function' ? db.getMonsterNameMap() : cyclopediaState.monsterNameMap;
    const entry = nameMap?.get?.(lookupName);
    if (entry) gameId = entry.index ?? entry.gameId;
  }

  if (gameId == null && window.BestiaryModAPI?.utility?.maps) {
    gameId = window.BestiaryModAPI.utility.maps.monsterNamesToGameIds?.get(lookupName);
  }

  return { gameId, displayQuery, lookupName };
}

// Unified function to get all creature status information
function getCreatureStatus(creatureName) {
  try {
    const snap = globalThis.state?.player?.getSnapshot?.();
    const playerContext = snap?.context;
    if (!playerContext?.monsters) {
      return { owned: false, shiny: false, perfect: false, awakened: false, shinyTier: false, hundoTier: false };
    }

    const ownedMonsters = playerContext.monsters || [];
    const db = window.creatureDatabase;
    let matchingMonsters = typeof db?.filterMonstersForCreatureDisplay === 'function'
      ? db.filterMonstersForCreatureDisplay(creatureName, ownedMonsters)
      : [];

    if (matchingMonsters.length === 0) {
      const { gameId: creatureGameId, displayQuery } = resolveCreatureGameId(creatureName);

      matchingMonsters = ownedMonsters.filter((monster) => monster.gameId === creatureGameId);
      if (displayQuery.shinyOnly) {
        matchingMonsters = matchingMonsters.filter((monster) => monster.shiny === true);
      } else if (displayQuery.nonShinyOnly) {
        matchingMonsters = matchingMonsters.filter((monster) => monster.shiny !== true);
      }
    }
    
    if (matchingMonsters.length === 0) {
      return { owned: false, shiny: false, perfect: false, awakened: false, shinyTier: false, hundoTier: false };
    }

    const getMonsterLevel = (monster) => {
      if (globalThis.state?.utils?.expToCurrentLevel && monster.exp) {
        return globalThis.state.utils.expToCurrentLevel(monster.exp);
      }
      return Number(monster.level) || 1;
    };
    const canAwaken = isCyclopediaCreatureAwakenable(creatureName);
    const status = { owned: true, shiny: false, perfect: false, awakened: false, shinyTier: false, hundoTier: false };
    for (const monster of matchingMonsters) {
      const isShiny = monster.shiny === true;
      if (isShiny) status.shiny = true;
      if (canAwaken && (monster.awaken === true || monster.awakened === true || monster.isAwakened === true
        || Number(monster.starTier) >= 6 || Number(monster.tier) >= 6)) status.awakened = true;
      const totalGenes = AWAKEN_TRACKER_SORT_STATS.reduce((sum, key) => sum + (Number(monster[key]) || 0), 0);
      if (totalGenes < CYCLOPEDIA_CAPS.maxGenes) continue;
      const level = getMonsterLevel(monster);
      if (level >= CYCLOPEDIA_CAPS.perfectLevel) status.perfect = true;
      if (level >= CYCLOPEDIA_CAPS.maxLevel) status[isShiny ? 'shinyTier' : 'hundoTier'] = true;
    }
    return status;
  } catch (error) {
    console.warn('[Cyclopedia] Error checking creature status:', error);
    return { owned: false, shiny: false, perfect: false, awakened: false, shinyTier: false, hundoTier: false };
  }
}

/** Same ordering signals as Awaken Tracker overview (`renderOverview` groups.sort + per-monster rank). */
const AWAKEN_TRACKER_SORT_TIER = 6;
const AWAKEN_TRACKER_SORT_CAP = 20;
const AWAKEN_TRACKER_SORT_STATS = ['hp', 'ad', 'ap', 'armor', 'magicResist'];
/** Larger than max sum*100 (10_000): shiny awakened always ranks above non-shiny awakened (matches Awaken Tracker). */
const AWAKEN_TRACKER_SHINY_AWAKENED_RANK_BOOST = 50_000;

function getAwakenTrackerBestiarySortKey(creatureName) {
  const empty = {
    categoryRank: 3,
    anyAwakened: false,
    anyAwakenedShiny: false,
    bestSum: 0,
    bestRank: 0,
    topTierGenePct: 0,
    topTierLevel: 0
  };
  try {
    const snap = globalThis.state?.player?.getSnapshot?.();
    const playerContext = snap?.context;
    if (!playerContext?.monsters) return empty;
    const ownedMonsters = playerContext.monsters || [];
    const norm = String(creatureName || '').trim().toLowerCase();
    if (!norm) return empty;

    const { gameId: creatureGameId, displayQuery } = resolveCreatureGameId(creatureName);
    if (creatureGameId == null) return empty;

    let matching = ownedMonsters.filter((m) => m && m.gameId === creatureGameId);
    if (displayQuery.shinyOnly) {
      matching = matching.filter((m) => m.shiny === true);
    } else if (displayQuery.nonShinyOnly) {
      matching = matching.filter((m) => m.shiny !== true);
    }
    if (matching.length === 0) return empty;

    const expToLevel = globalThis.state?.utils?.expToCurrentLevel;
    const monsterLevel = (m) => {
      if (typeof expToLevel === 'function' && m.exp) {
        const lv = Number(expToLevel(m.exp));
        return Number.isFinite(lv) ? lv : 0;
      }
      return Number(m.level) || 0;
    };

    const rankMon = (i) =>
      (i.awakened && i.capped && i.level >= CYCLOPEDIA_CAPS.maxLevel ? 10_000_000 : 0)
      + (i.awakened && i.capped ? 1_000_000 : 0)
      + (i.awakened ? 100_000 : 0)
      + (i.awakened && i.shiny ? AWAKEN_TRACKER_SHINY_AWAKENED_RANK_BOOST : 0)
      + i.sum * 100
      + (i.shiny ? 10 : 0)
      + i.tier;

    let anyAwakened = false;
    let anyAwakenedShiny = false;
    let anyCapped = false;
    let anyPerfect = false;
    let best = null;

    for (const m of matching) {
      let sum = 0;
      let allCapped = true;
      for (const s of AWAKEN_TRACKER_SORT_STATS) {
        const v = Number(m[s] ?? 0);
        sum += v;
        if (v !== AWAKEN_TRACKER_SORT_CAP) allCapped = false;
      }
      const tier = Number(m.tier ?? 0);
      const level = monsterLevel(m);
      const awakened = tier === AWAKEN_TRACKER_SORT_TIER;
      const mon = { tier, level, sum, awakened, capped: allCapped, shiny: m.shiny === true };

      if (mon.awakened) anyAwakened = true;
      if (mon.awakened && mon.shiny) anyAwakenedShiny = true;
      if (mon.awakened && mon.capped) anyCapped = true;
      if (mon.awakened && mon.capped && mon.level >= CYCLOPEDIA_CAPS.maxLevel) anyPerfect = true;

      if (!best || rankMon(mon) > rankMon(best)) best = mon;
    }

    let categoryRank = 3;
    if (anyPerfect) categoryRank = 0;
    else if (anyCapped) categoryRank = 1;
    else if (anyAwakened) categoryRank = 2;

    return {
      categoryRank,
      anyAwakened,
      anyAwakenedShiny,
      bestSum: best ? best.sum : 0,
      bestRank: best ? rankMon(best) : 0,
      topTierGenePct: best ? Math.min(100, Math.max(0, Math.floor(best.sum))) : 0,
      topTierLevel: best ? best.level : 0
    };
  } catch (e) {
    console.warn('[Cyclopedia] getAwakenTrackerBestiarySortKey:', e);
    return empty;
  }
}

function resolveCanonicalCreatureName(creatureNameRaw) {
  const creatureName = String(creatureNameRaw || '').trim();
  if (!creatureName) return '';
  const normalizedCreatureName = creatureName.toLowerCase();
  return getCyclopediaAllCreatures().find((c) => c.toLowerCase() === normalizedCreatureName)
    || getCyclopediaGazerNames().find((c) => c.toLowerCase() === normalizedCreatureName)
    || GAME_DATA.UNOBTAINABLE_CREATURES.find((c) => c.toLowerCase() === normalizedCreatureName)
    || creatureName;
}

function getCreatureDisplayStatus(creatureName) {
  const db = window.creatureDatabase;
  if (typeof db?.creatureHasShinyVariant === 'function' && !db.creatureHasShinyVariant(creatureName)) {
    return { ...getCreatureStatus(creatureName), shiny: false };
  }
  return getCreatureStatus(creatureName);
}

/** Text colour and dimming of a list row; a row without a status (unobtainable creatures, views) is plain. */
function resolveCyclopediaListItemColors(status) {
  let color = COLOR_CONSTANTS.TEXT;
  if (status?.shinyTier) color = COLOR_CONSTANTS.MAX_AWAKENED;
  else if (status?.hundoTier) color = COLOR_CONSTANTS.HUNDO;
  else if (status?.awakened) color = COLOR_CONSTANTS.AWAKENED;
  else if (status?.perfect) color = COLOR_CONSTANTS.PERFECT;
  else if (status && !status.owned) return { color: COLOR_CONSTANTS.UNOWNED, filter: 'grayscale(0.7)' };
  return { color, filter: 'none' };
}

// Monster metadata (roles, queryTags, baseStats) for a creature name, or null.
function getCreatureMetadata(creatureName) {
  try {
    if (typeof creatureName !== 'string') {
      return null;
    }

    const { gameId, lookupName } = resolveCreatureGameId(creatureName);

    if (typeof buildCyclopediaMonsterNameMap === 'function') {
      buildCyclopediaMonsterNameMap();
    }

    const nameMap = window.creatureDatabase?.getMonsterNameMap?.() || cyclopediaState.monsterNameMap;
    const entry = nameMap?.get?.(lookupName);
    if (entry?.monster?.metadata) {
      return entry.monster.metadata;
    }

    if (gameId != null) {
      const fromDbById = window.creatureDatabase?.findMonsterByGameId?.(gameId);
      if (fromDbById?.metadata) {
        return fromDbById.metadata;
      }
    }

    return window.creatureDatabase?.findMonsterByName?.(creatureName)?.metadata ?? null;
  } catch (error) {
    console.warn('[Cyclopedia] Error getting creature metadata:', error);
    return null;
  }
}

// Function to get creature roles from monster data
function getCreatureRoles(creatureName) {
  return getCreatureMetadata(creatureName)?.roles ?? null;
}

/**
 * Search facts for one creature, read only when a `tag:` / `is:` / `has:` / stat filter needs them:
 * `tags` (lowercase queryTags), `flags` (Set: event, unobtainable, ranged, melee, has:summon) and `stats`
 * (base hp / ad / ap / armor / magicResist / speed, plus snapshot `range`).
 */
function getCreatureSearchFacts(creatureName) {
  const metadata = getCreatureMetadata(creatureName);
  const tags = (metadata?.queryTags || []).map((tag) => String(tag).toLowerCase());
  const gameId = resolveCreatureGameId(creatureName).gameId;
  const combat = gameId != null ? window.creatureDatabase?.getCreatureCombatData?.(gameId) : null;
  const flags = new Set();
  if (tags.includes('event')) flags.add('event');
  if (tags.includes('ranged')) flags.add('ranged');
  else if (metadata) flags.add('melee');
  if (combat?.summons?.length) flags.add('has:summon');
  if (isCyclopediaCreatureUnobtainable(creatureName)) flags.add('unobtainable');
  const base = metadata?.baseStats || {};
  const stats = {
    hp: base.hp, ad: base.ad, ap: base.ap, armor: base.armor, magicResist: base.magicResist, speed: base.speed,
    range: combat?.range ?? undefined
  };
  return { tags, flags, stats };
}

/** Collection flags of one creature row, or null while the player data is not available. */
function getCreatureCollectionFlags(creatureName) {
  const monsters = globalThis.state?.player?.getSnapshot?.()?.context?.monsters;
  const db = window.creatureDatabase;
  if (!Array.isArray(monsters) || typeof db?.filterMonstersForCreatureDisplay !== 'function') return null;
  // Sealed copies (tier 5) do not count.
  const copies = db.filterMonstersForCreatureDisplay(creatureName, monsters).filter((m) => Number(m.tier) !== 5);
  const isPerfect = (m) => Number(m.tier) === 6
    && OWNED_STAT_KEYS.every((key) => Number(m[key]) === OWNED_GENE_MAX)
    && getLevelFromExp(m.exp) >= CYCLOPEDIA_CAPS.maxLevel;
  const flags = new Set();
  copies.forEach((m) => {
    const kind = m.shiny === true ? 'shiny' : 'normal';
    flags.add('owned').add(kind);
    if (Number(m.tier) === 6) flags.add('awakened');
    if (isPerfect(m)) flags.add(`perfect-${kind}`);
  });
  return flags;
}

/** Search flags of one equipment row that do not depend on the collection. */
function getEquipmentSearchFlags(equipmentName) {
  const flags = new Set();
  if (window.equipmentDatabase?.isEventEquipmentName?.(equipmentName)) flags.add('event');
  return flags;
}

/** Collection flags of one equipment row, or null while the player data is not available. */
function getEquipmentCollectionFlags(equipmentName) {
  const equips = globalThis.state?.player?.getSnapshot?.()?.context?.equips;
  const key = equipmentName.trim().toLowerCase();
  const gameId = window.BestiaryModAPI?.utility?.maps?.equipmentNamesToGameIds?.get(key)
    ?? window.equipmentDatabase?.getEquipmentNameMap?.()?.get(key)?.gameId;
  if (!Array.isArray(equips) || gameId == null) return null;
  const copies = equips.filter((e) => e.gameId === gameId);
  const flags = new Set();
  if (copies.length) flags.add('owned');
  const maxed = ['hp', 'ad', 'ap'].filter((stat) => copies.some((e) => e.stat === stat && e.tier >= 5));
  maxed.forEach((stat) => flags.add(`t5${stat}`));
  if (maxed.length) flags.add('t5');
  if (maxed.length === 3) flags.add('complete');
  return flags;
}

// =======================
const CYCLOPEDIA_REFRESH_ON_OPEN_MS = 60000;

function isCyclopediaRateLimited() {
  return Date.now() < (cyclopediaState.rateLimitedUntil || 0);
}

function applyCyclopediaRateLimitFromResponse(response) {
  if (!response || response.status !== 429) return;
  const retryAfter = Number(response.headers?.get?.('retry-after')) || 30;
  cyclopediaState.rateLimitedUntil = Date.now() + retryAfter * 1000;
}

// Where each balance sits in the player state; name, icon and tier come from inventory-database.js.
const CURRENCY_SOURCES = {
  gold: 'gold',
  beastCoins: 'coin',
  dust: 'dust',
  shards: 'shards',
  huntingMarks: 'questLog.task.points'
};
for (const [key, gameStatePath] of Object.entries(CURRENCY_SOURCES)) {
  const tip = inventoryTooltips[key] || {};
  CURRENCY_CONFIG[key] = { gameStatePath, name: tip.displayName || key, icon: tip.icon, rarity: tip.rarity };
}

/** Raw game monster for an id via creatureDatabase (the single id accessor), or null. */
function getGameMonster(monsterId) {
  return window.creatureDatabase?.getMonsterById?.(monsterId) ?? null;
}

// =======================
// 5b. Cyclopedia API
// =======================

const cyclopediaApiPendingRequests = new Map();

function clearCyclopediaApiPendingRequests() {
  cyclopediaApiPendingRequests.clear();
}

const MAP_RECORD_TTL_MS = 60 * 60 * 1000; // fallback when the API's last-sync time is unavailable
const MAP_RECORD_FAIL_TTL_MS = 30 * 1000;
const MAP_RECORD_SYNC_CHECK_MS = 5 * 60 * 1000;
const MAP_RECORD_CACHE_MAX = 200;
const mapRecordSync = { at: 0, value: null, promise: null };

// Records survive a browser refresh via localStorage; each entry still validates against the API's lastSyncAt.
const MAP_RECORD_STORAGE_KEY = 'ba-cyclopedia-map-records';
let mapRecordsHydrated = false;

function hydrateMapRecords() {
  if (mapRecordsHydrated) return;
  mapRecordsHydrated = true;
  try {
    const raw = localStorage.getItem(MAP_RECORD_STORAGE_KEY);
    const rows = JSON.parse(raw || '[]');
    if (!Array.isArray(rows)) return;
    const cache = cyclopediaState.cache.mapRecordLeaders;
    for (const [roomId, entry] of rows.slice(-MAP_RECORD_CACHE_MAX)) {
      if (typeof roomId === 'string' && entry && typeof entry.timestamp === 'number' && entry.syncAt) {
        cache.set(roomId, { data: entry.data ?? null, timestamp: entry.timestamp, failed: false, syncAt: entry.syncAt });
      }
    }
  } catch (error) {
    console.warn('[Cyclopedia] Map records hydrate failed (starting empty):', error);
  }
}

function persistMapRecords() {
  try {
    // Merge into what is already stored (newest entry per room wins) instead of overwriting it: another
    // script instance (e.g. a mod soft-reload leaving an older copy alive) may have saved rooms this one lacks.
    const merged = new Map();
    try {
      for (const [roomId, entry] of JSON.parse(localStorage.getItem(MAP_RECORD_STORAGE_KEY) || '[]')) {
        if (entry && entry.syncAt) merged.set(roomId, entry);
      }
    } catch (_) { /* corrupt: rebuilt from memory below */ }
    let skippedNoSync = 0;
    for (const [roomId, entry] of cyclopediaState.cache.mapRecordLeaders) {
      if (entry.failed) continue;
      if (!entry.syncAt) { skippedNoSync++; continue; }
      const stored = merged.get(roomId);
      if (!stored || entry.timestamp >= stored.timestamp) {
        merged.set(roomId, { data: entry.data, timestamp: entry.timestamp, syncAt: entry.syncAt });
      }
    }
    const rows = [...merged].slice(-MAP_RECORD_CACHE_MAX);
    localStorage.setItem(MAP_RECORD_STORAGE_KEY, JSON.stringify(rows));
    if (skippedNoSync) console.debug(`[Cyclopedia] Map records persisted: ${rows.length}; ${skippedNoSync} not saved (no lastSyncAt when fetched)`);
  } catch (error) {
    console.warn('[Cyclopedia] Map records persist failed (memory cache still works):', error);
  }
}

function resetMapRecordSyncCheck() {
  mapRecordSync.at = 0;
  mapRecordSync.value = null;
  mapRecordSync.promise = null;
}

/**
 * The API's lastSyncAt (/health). Record data only changes when that moves, so cached records stay valid
 * until then. Checked at most every 5 min, deduped; resolves null when unavailable (callers fall back to the TTL).
 */
function fetchRecordsSyncAt() {
  if (mapRecordSync.at && Date.now() - mapRecordSync.at < MAP_RECORD_SYNC_CHECK_MS) return Promise.resolve(mapRecordSync.value);
  if (mapRecordSync.promise) return mapRecordSync.promise;
  if (isCyclopediaRateLimited()) return Promise.resolve(null);
  const promise = (async () => {
    let value = null;
    try {
      const res = await fetch(`${getRankingsApiBase()}/health`, { headers: { Accept: 'application/json' } });
      if (res.ok) value = (await res.json())?.lastSyncAt ?? null;
    } catch (_) { /* fall back to TTL */ }
    if (mapRecordSync.promise === promise) {
      mapRecordSync.value = value;
      mapRecordSync.at = Date.now();
      mapRecordSync.promise = null;
    }
    return value;
  })();
  mapRecordSync.promise = promise;
  return promise;
}

/** True when `name` is the current player (case-insensitive). */
function isOwnRecordHolder(name) {
  const me = getCyclopediaCurrentPlayerName().toLowerCase();
  return !!me && String(name || '').toLowerCase() === me;
}

/** Rankings API root without the trailing /rankings (siblings: /maps, /maps/rankings, /health). */
function getRankingsApiBase() {
  return START_PAGE_CONFIG.RANKINGS_API_URL.replace(/\/rankings\/?$/, '');
}

/** One rule for "is this cached record still good": same lastSyncAt, else a TTL (short for failures). */
function isMapRecordValid(entry, syncAt) {
  const age = Date.now() - entry.timestamp;
  if (entry.failed) return age < MAP_RECORD_FAIL_TTL_MS;
  return syncAt && entry.syncAt ? syncAt === entry.syncAt : age < MAP_RECORD_TTL_MS;
}

/** Synchronous cache peek (no network, last known sync time). Returns the leader/null if cached and valid, else undefined. */
function peekMapRecordLeader(roomId) {
  hydrateMapRecords();
  const cached = cyclopediaState.cache.mapRecordLeaders.get(roomId);
  if (!cached || cached.failed || !isMapRecordValid(cached, mapRecordSync.value)) return undefined;
  return cached.data;
}

const mapRecordPending = new Map();
/**
 * Most-victories leader for a room via /maps/rankings?room=<id>&limit=1 (sibling of RANKINGS_API_URL).
 * Resolves { name, count, players } or null when the API has no rows for the room (or on any failure).
 * Cached per room in cyclopediaState.cache.mapRecordLeaders (own LRU-ish map, so browsing maps never
 * evicts the shared 20-slot leaderboardData entries). An entry stays valid until the API's lastSyncAt changes
 * (TTL fallback if unknown); failures are cached briefly to avoid request storms. Concurrent calls share one lookup.
 */
function fetchMapRecordLeader(roomId, signal = null) {
  if (!roomId) return Promise.resolve(null);
  if (mapRecordPending.has(roomId)) return mapRecordPending.get(roomId);
  const promise = loadMapRecordLeader(roomId, signal).finally(() => mapRecordPending.delete(roomId));
  mapRecordPending.set(roomId, promise);
  return promise;
}

/** { rankings:[{name,count}], total } for one room -> { name, count, players } or null. */
function parseMapRecordLeader(room) {
  const top = Array.isArray(room?.rankings) ? room.rankings[0] : null;
  const count = Number(top?.count);
  return top?.name && count > 0 ? { name: String(top.name), count, players: Number(room.total) || 0 } : null;
}

let mapRecordBulkPending = null;
/**
 * GET /maps/rankings (no room) = every room's #1 in one request. Stores each room in the record cache and
 * resolves Map(roomId -> leader|null), or null when the API doesn't answer with a rooms list (callers fall
 * back to the per-room request). Shared by concurrent callers, so it takes no per-caller abort signal.
 */
function fetchAllMapRecordLeaders(syncAt) {
  if (mapRecordBulkPending) return mapRecordBulkPending;
  const promise = (async () => {
    try {
      const data = await fetchWithDeduplication(`${getRankingsApiBase()}/maps/rankings`, 'map-record-leaders-all');
      if (!Array.isArray(data?.rooms) || !data.rooms.length) return null;
      const recordCache = cyclopediaState.cache.mapRecordLeaders;
      const leaders = new Map();
      const now = Date.now();
      for (const room of data.rooms) {
        if (!room?.roomId) continue;
        const leader = parseMapRecordLeader(room);
        leaders.set(room.roomId, leader);
        recordCache.delete(room.roomId);
        recordCache.set(room.roomId, { data: leader, timestamp: now, failed: false, syncAt });
      }
      while (recordCache.size > MAP_RECORD_CACHE_MAX) recordCache.delete(recordCache.keys().next().value);
      persistMapRecords();
      return leaders;
    } catch (error) {
      console.warn('[Cyclopedia] Bulk map records fetch failed, falling back to per-room:', error);
      return null;
    }
  })().finally(() => { mapRecordBulkPending = null; });
  mapRecordBulkPending = promise;
  return promise;
}

async function loadMapRecordLeader(roomId, signal) {
  const cacheKey = `map-record-leader-${roomId}`;
  hydrateMapRecords();
  const recordCache = cyclopediaState.cache.mapRecordLeaders;
  const syncAt = await fetchRecordsSyncAt();
  const cached = recordCache.get(roomId);
  if (cached) {
    if (isMapRecordValid(cached, syncAt)) return cached.data;
    console.debug(`[Cyclopedia] Map record ${roomId}: cache STALE, refetching`, { syncAt, cachedSyncAt: cached.syncAt, ageSec: Math.round((Date.now() - cached.timestamp) / 1000) });
    recordCache.delete(roomId);
  }
  const store = (data, failed = false) => {
    recordCache.delete(roomId);
    recordCache.set(roomId, { data, timestamp: Date.now(), failed, syncAt });
    if (recordCache.size > MAP_RECORD_CACHE_MAX) recordCache.delete(recordCache.keys().next().value);
    persistMapRecords();
  };
  try {
    // One call with no ?room returns every room's #1; fill the cache for all rooms from it.
    const bulk = await fetchAllMapRecordLeaders(syncAt);
    if (bulk) return bulk.has(roomId) ? bulk.get(roomId) : (store(null), null);
    const url = `${getRankingsApiBase()}/maps/rankings?room=${encodeURIComponent(roomId)}&limit=1`;
    const data = await fetchWithDeduplication(url, cacheKey, { signal });
    const leader = parseMapRecordLeader(data);
    store(leader);
    return leader;
  } catch (error) {
    if (!isFetchAborted(error)) {
      console.warn(`[Cyclopedia] Map record fetch failed for ${roomId}:`, error);
      store(null, true);
    }
    return null;
  }
}

function isFetchAborted(error) {
  return error?.name === 'AbortError';
}

/** True for our own cooldown error and for a 429 answer (`HTTP 429: ...`, or `... → 429` from the shared trophy-room request). */
function isRateLimitError(error) {
  return /^Rate limited|(^HTTP|→) 429\b/.test(error?.message ?? '');
}

/** Logs a failed load of `what`. A rate limit is expected, so it is a warning and stays out of the Error Log; a cancelled load is not logged. */
function logCyclopediaLoadError(what, error) {
  if (isFetchAborted(error)) return;
  console[isRateLimitError(error) ? 'warn' : 'error'](`[Cyclopedia] Error loading ${what}:`, error);
}

/** GET as JSON; calls with the same `key` share one request. Failures are not logged here: the caller knows what they mean. */
async function fetchWithDeduplication(url, key, { signal = null, headers = null } = {}) {
  if (isCyclopediaRateLimited()) {
    throw new Error('Rate limited. Please wait before trying again.');
  }

  if (cyclopediaApiPendingRequests.has(key)) return await cyclopediaApiPendingRequests.get(key);

  const fetchOptions = {
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', ...headers }
  };
  if (signal) fetchOptions.signal = signal;

  const requestPromise = fetch(url, fetchOptions).then(async (res) => {
    if (res.status === 429) {
      applyCyclopediaRateLimitFromResponse(res);
    }
    if (!res.ok) {
      const errorText = await res.text().catch(() => 'Unknown error');
      throw new Error(`HTTP ${res.status}: ${errorText}`);
    }
    return await res.json();
  }).catch(error => {
    if (error.name === 'AbortError') throw error;
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      throw new Error('Network error: Unable to connect to server');
    }
    throw error;
  }).finally(() => cyclopediaApiPendingRequests.delete(key));

  cyclopediaApiPendingRequests.set(key, requestPromise);
  return await requestPromise;
}

const CyclopediaApi = {
  buildProfileUrl(playerName) {
    return `${START_PAGE_CONFIG.API_BASE_URL}?batch=1&input=%7B%220%22%3A%7B%22json%22%3A%22${encodeURIComponent(playerName)}%22%7D%7D`;
  },

  parseProfileResponse(data) {
    if (Array.isArray(data) && data[0]?.result?.data?.json) {
      return data[0].result.data.json;
    }
    return unwrapProfilePageJson(data);
  },

  async fetchProfile(playerName, { signal = null } = {}) {
    if (!playerName || typeof playerName !== 'string') {
      throw new Error('Invalid player name provided');
    }

    const cached = cyclopediaState.cache.profiles.get(playerName);
    if (cached) return this.parseProfileResponse(cached);

    const effectiveSignal = signal || (activeModalLifetime?.signal ?? null);
    // profilePageData only matches a name in its exact case. The profile page route matches any case and also
    // carries another player's Codex, which profilePageData lacks. Your own is read from the live state, so it is
    // not fetched. A failed page request only hides the Codex block.
    const ownName = globalThis.state?.player?.getSnapshot?.()?.context?.name;
    const isOwn = !!ownName && playerName.toLowerCase() === ownName.toLowerCase();
    const pagePromise = isOwn
      ? Promise.resolve(null)
      : this.fetchProfilePage(playerName, effectiveSignal).catch((error) => {
        // A 404 is an unknown player name, a normal search result
        if (!isFetchAborted(error) && !String(error?.message).startsWith('HTTP 404')) console.warn('[Cyclopedia] Profile page unavailable, no Codex data:', error);
        return null;
      });
    const fetchByName = async (name) => this.parseProfileResponse(await fetchWithDeduplication(
      this.buildProfileUrl(name),
      `profile-${name}`,
      { signal: effectiveSignal }
    ));

    const queryName = isOwn ? ownName : playerName;
    let profile = await fetchByName(queryName);
    if (!profile?.name) {
      const exactName = (await pagePromise)?.name;
      if (exactName && exactName !== queryName) profile = await fetchByName(exactName);
    }
    if (profile?.name) {
      const codexData = (await pagePromise)?.codexData;
      if (codexData) profile.codexData = codexData;
      cyclopediaState.cache.profiles.set(playerName, profile);
    }
    return profile;
  },

  /**
   * A player's profile page data: `name` and `codexData` = `{ codex, rooms, completedRegionIds, highscoreRoomIds,
   * raidsUnlocked }` (docs/game_state.md, "Codex"). The `x-nextjs-data` header makes the page route answer with its JSON
   * instead of the full HTML page.
   */
  async fetchProfilePage(playerName, signal = null) {
    const data = await fetchWithDeduplication(
      `${START_PAGE_CONFIG.PROFILE_PAGE_URL}${encodeURIComponent(playerName)}`,
      `codex-${playerName}`,
      { signal, headers: { 'x-nextjs-data': '1' } }
    );
    return data?.pageProps?.pageData ?? null;
  },

  /** One page of the rankings: `{ rankings, total, limit, offset, timestamp, season, sort, order }`. */
  async fetchRankings(options = {}) {
    const query = normalizeRankingsQuery(options);
    const { season, qualified, limit, offset, sort, order } = query;
    const withQuery = (page) => ({ ...page, season, sort, order });
    const { rankings: cache } = cyclopediaState.cache;
    const pageKey = `page-${JSON.stringify(query)}`;
    const listKey = `list-${season}-${qualified}`; // every row, in any order: sorted and cut here

    const cachedPage = cache.get(pageKey, 300000);
    if (cachedPage) return withQuery(cachedPage);
    const finish = (page) => {
      cache.set(pageKey, page);
      return withQuery(page);
    };
    const fromList = (list) => finish(applyClientRankingsQuery(list.rankings, { sort, order, limit, offset, timestamp: list.timestamp }));
    const cachedList = cache.get(listKey);
    if (cachedList) return fromList(cachedList);

    const request = async (pageLimit, pageOffset) => {
      const params = new URLSearchParams({ season, qualified, limit: pageLimit, offset: pageOffset, sort, order });
      const data = await fetchWithDeduplication(`${START_PAGE_CONFIG.RANKINGS_API_URL}?${params}`, `rankings-${params}`, { signal: options.signal ?? null });
      if (!Array.isArray(data?.rankings)) throw new Error('Invalid response format from rankings API');
      return data;
    };
    const keepList = (data) => {
      const list = { rankings: data.rankings, timestamp: data.timestamp || null };
      cache.set(listKey, list);
      return fromList(list);
    };

    if (qualified) {
      const data = await request(Math.max(limit, START_PAGE_CONFIG.RANKINGS_PREFETCH_LIMIT), 0);
      const total = Number(data.total);
      if (total > 0 && data.rankings.length >= total) return keepList(data);
    }
    const data = await request(limit, offset);
    if (typeof data.total !== 'number') return keepList(data); // an API without paging sends every row
    return finish({
      rankings: data.rankings,
      total: data.total,
      limit: data.limit ?? limit,
      offset: typeof data.offset === 'number' ? data.offset : offset,
      timestamp: data.timestamp || null
    });
  }
};

// Not memoized: the database returns an uncached empty map until the registry is ready, so
// only a populated map is kept here and an early call can still be redone.
function buildCyclopediaMonsterNameMap() {
  const nameMap = window.creatureDatabase?.getMonsterNameMap?.();
  if (nameMap?.size) {
    cyclopediaState.monsterNameMap = nameMap;
    return nameMap;
  }
  return cyclopediaState.monsterNameMap || new Map();
}

// Regex patterns for item detection
const ITEM_PATTERNS = {
  MONSTER: /^(.*?)\s*\(\d+%\)/,
  EQUIPMENT: /^(.*?)\s*\(Tier: \d+\)/
};

function getItemNameFromMenu(menuElem) {
  const firstItem = menuElem.querySelector('div[role="group"]')?.querySelector('.dropdown-menu-item');
  if (!firstItem) return null;
  
  const text = firstItem.textContent;
  
  // Check for monster pattern first (X%)
  const monsterMatch = text.match(ITEM_PATTERNS.MONSTER);
  if (monsterMatch) {
    return { type: 'monster', name: monsterMatch[1] };
  }
  
  // Check for equipment pattern (Tier: X)
  const equipmentMatch = text.match(ITEM_PATTERNS.EQUIPMENT);
  if (equipmentMatch) {
    return { type: 'equipment', name: equipmentMatch[1] };
  }
  
  return null;
}

function getCyclopediaMonsterGameId(monsterName) {
  const key = monsterName.toLowerCase();
  return cyclopediaState.monsterNameMap?.get(key)?.index ?? window.BestiaryModAPI?.utility?.maps?.monsterNamesToGameIds?.get(key);
}

// Multi-floor rooms (type: 'multi', e.g. The Annihilator Quest, The Behemoth Quest) scale
// monster stats +20% per floor starting at 100% on floor 0 — floor 15 is 100 + 15*20 =
// 400%. The floor index IS the displayed floor number (game UI shows "Floor 0"-"Floor 15",
// see Stamina_Optimizer.js's floor dropdown and en-US.json's "Select the difficulty floor
// (0-15)") — no +1 offset. Top-level (not nested) so both the creature-location scan below
// and the equipment-location scan further down the file can share it.
const FLOOR_BASE_PERCENT = 100;
const FLOOR_STEP_PERCENT = 20;

function floorPercent(floorIndex) {
  return FLOOR_BASE_PERCENT + floorIndex * FLOOR_STEP_PERCENT;
}

/** Green 100-200%, yellow 220-300%, red 320-400% — mirrors the in-game difficulty bar. */
function floorPercentColor(percent) {
  if (percent <= 200) return '#60c060';
  if (percent <= 300) return '#ffe066';
  return '#ff4444';
}

/**
 * Appends the "(400%)" / "(220-400%)" / "(180%, 340%)" suffix to `span` as colored child nodes
 * instead of baking it into plain text, so the base room name stays the default text color.
 * Consecutive floors form one range, and a gap starts a new part. A range colors its min and max
 * independently (e.g. "220" yellow, "400" red) so each number reflects its own difficulty tier.
 * No-op when `floors` is null/empty or covers all `floorCount` floors: no badge means every floor,
 * the same as on single-floor maps.
 */
function appendFloorPercentBadge(span, floors, floorCount = null) {
  if (!floors || floors.size === 0 || floors.size === floorCount) return;
  const ranges = [];
  for (const floor of [...floors].sort((a, b) => a - b)) {
    const last = ranges[ranges.length - 1];
    if (last && floor === last.max + 1) last.max = floor;
    else ranges.push({ min: floor, max: floor });
  }

  ranges.forEach((range, index) => {
    // Each range is one unit: a long list wraps between ranges, never at the dash.
    const unit = document.createElement('span');
    unit.style.whiteSpace = 'nowrap';
    const addPart = (text, color) => {
      const part = document.createElement('span');
      part.textContent = text;
      if (color) part.style.color = color;
      unit.appendChild(part);
    };
    const min = floorPercent(range.min);
    const max = floorPercent(range.max);
    if (index === 0) addPart('(', null);
    if (min !== max) {
      addPart(`${min}`, floorPercentColor(min));
      addPart('-', null);
    }
    addPart(`${max}%`, floorPercentColor(max));
    addPart(index === ranges.length - 1 ? ')' : ',', null);
    span.append(' ', unit);
  });
}

/**
 * Clickable map row of the Bestiary "Location" and "Player usage" columns.
 * Two grid tracks: the name (which wraps, with its floor-percent badge) and an auto-sized `right`
 * node at the row's right edge (e.g. the stamina cost), so `right` is always visible however long the name is.
 */
function createCyclopediaMapRow({ mapName, roomId, floors = null, right = null, padding }) {
  const row = document.createElement('button');
  row.type = 'button';
  row.className = `cyclopedia-map-row focus-style-visible ${FONT_CONSTANTS.SIZES.SMALL}`;
  row.title = ui('goToMap');
  Object.assign(row.style, {
    ...CYCLOPEDIA_ROW_TEXT_STYLE,
    gridTemplateColumns: right ? 'minmax(0, 1fr) auto' : 'minmax(0, 1fr)',
    padding
  });
  const nameSpan = document.createElement('span');
  nameSpan.style.minWidth = '0';
  nameSpan.style.overflowWrap = 'anywhere';
  nameSpan.appendChild(document.createTextNode(mapName));
  appendFloorPercentBadge(nameSpan, floors, getCyclopediaRoomByMapId(roomId)?.floorFiles?.length);
  row.appendChild(nameSpan);
  if (right) row.appendChild(right);
  row.addEventListener('click', () => NavigationHandler.navigateToMapByRoomId(roomId));
  return row;
}

/** Right-edge "cost + stamina icon" of a map row. Empty (but still a node, so spacing stays) when the room has no stamina cost. */
function createCyclopediaStaminaCostSpan(roomId, floors = null) {
  const right = document.createElement('span');
  right.style.display = 'flex';
  right.style.alignItems = 'center';
  right.style.gap = '2px';
  right.style.marginLeft = '8px';
  right.style.whiteSpace = 'nowrap';
  const staminaCost = roomId ? getCyclopediaRoomStaminaLabel(roomId, floors) : null;
  if (staminaCost != null) {
    const icon = document.createElement('img');
    icon.src = CYCLOPEDIA_ASSETS.stamina;
    icon.alt = 'Stamina';
    icon.style.marginLeft = '2px';
    icon.style.display = 'inline-block';
    const costSpan = document.createElement('span');
    costSpan.textContent = staminaCost;
    costSpan.style.color = COLOR_CONSTANTS.PRIMARY;
    costSpan.style.marginLeft = '2px';
    right.appendChild(costSpan);
    right.appendChild(icon);
  }
  return right;
}

/** Room id for a map's display name (the wiki boosted-map lists only carry names). */
function resolveCyclopediaRoomIdByName(mapName) {
  const roomNames = globalThis.state?.utils?.ROOM_NAME;
  if (!roomNames) return null;
  for (const [roomId, displayName] of Object.entries(roomNames)) {
    if (displayName === mapName) return roomId;
  }
  return null;
}

function findMonsterLocations(monsterName) {
  const cacheKey = monsterName.toLowerCase();
  if (cyclopediaState.monsterLocationCache.has(cacheKey)) return cyclopediaState.monsterLocationCache.get(cacheKey);

  const locations = [];
  try {
    // A boss alias (e.g. Hemorrhage) is a nicknamed actor of its base species, so match on both.
    const bossDisplay = cyclopediaResolveCreatureQuery(monsterName);
    // A transformed form (Tentugly) is the same un-nicknamed actor as its base species (Monster
    // Cauldron), so it matches that species' actors by id alone.
    const bossNickname = bossDisplay?.bossOnly && !bossDisplay.transformedForm ? bossDisplay.displayName : null;
    const monsterGameId = bossDisplay?.bossOnly ? bossDisplay.gameId : getCyclopediaMonsterGameId(monsterName);
    if (!monsterGameId) {
      cyclopediaState.monsterLocationCache.set(cacheKey, locations);
      return locations;
    }
    const isTargetActor = (actor) => actor?.id === monsterGameId && (!bossNickname || actor.nickname === bossNickname);

    getCyclopediaAllRoomEntries().forEach(([roomKey, room]) => {
      try {
        // Multi-floor quest rooms keep board data per-floor in floorFiles instead of a
        // top-level file.data.actors — scan each floor separately so a creature that only
        // appears on e.g. floor 15 is still found, and fold the floors it appears on into
        // one row (floors exposed separately for the caller to render as a colored
        // floor-percent badge) instead of one row per floor.
        if (room?.type === 'multi' && Array.isArray(room.floorFiles)) {
          const floors = new Set();
          const roomLocations = [];
          room.floorFiles.forEach((floorFile, floorIndex) => {
            const actors = floorFile?.data?.actors;
            if (!Array.isArray(actors)) return;
            const monsterInFloor = actors.filter(isTargetActor);
            if (monsterInFloor.length === 0) return;
            floors.add(floorIndex);
            roomLocations.push(...monsterInFloor.map((actor) => ({ level: actor.level || 1, floor: floorIndex })));
          });
          // Drop-only creatures (floorRules[].extraMonsterDrops) are not on the board, so they
          // add the floor but no position rows.
          if (Array.isArray(room.floorRules)) {
            room.floorRules.forEach((rule, floorIndex) => {
              if (globalThis.mapsDatabase?.getExtraMonsterDropGameIds?.(room, floorIndex)?.includes(monsterGameId)) floors.add(floorIndex);
            });
          }
          if (floors.size > 0) {
            const roomName = getCyclopediaRoomDisplayName(room?.id ?? roomKey);
            locations.push({ roomId: roomKey, roomName, positions: roomLocations, floors });
          }
          return;
        }

        // Drop-only creatures (room.extraMonsterDrops) are not placed on the board, so they
        // still get a room row but with no position details.
        const monsterInRoom = (room.file?.data?.actors ?? []).filter(isTargetActor);
        const isExtraDrop = !!globalThis.mapsDatabase?.getExtraMonsterDropGameIds?.(room)?.includes(monsterGameId);
        if (monsterInRoom.length > 0 || isExtraDrop) {
          const roomName = getCyclopediaRoomDisplayName(room?.id ?? roomKey);
          const roomLocations = monsterInRoom.map((actor) => ({ level: actor.level || 1, floor: null }));
          locations.push({ roomId: roomKey, roomName, positions: roomLocations });
        }
      } catch (error) {
        console.warn(`[Cyclopedia] Error reading the creatures of map ${roomKey}:`, error);
      }
    });
  } catch (error) {
    console.warn('[Cyclopedia] Error reading creature locations:', error);
  }

  cyclopediaState.monsterLocationCache.set(cacheKey, locations);
  return locations;
}

function getLevelFromExp(exp) {
  const expValue = Number(exp);
  if (!Number.isFinite(expValue) || expValue <= 0) return 1;

  // Use live game conversion so newer level caps (e.g. 99) stay accurate.
  const expToCurrentLevel = globalThis.state?.utils?.expToCurrentLevel;
  if (typeof expToCurrentLevel === 'function') {
    const liveLevel = Number(expToCurrentLevel(expValue));
    if (Number.isFinite(liveLevel) && liveLevel > 0) return Math.floor(liveLevel);
  }
  return 1;
}

// =======================
// 5c. Characters Tab Caching Utilities
// =======================
function normalizeRankingsQuery(options) {
  const season = Number(options.season);
  return {
    season: Number.isFinite(season) && season >= 0 ? season : 2,
    qualified: options.qualified !== false,
    limit: Number(options.limit) || START_PAGE_CONFIG.RANKINGS_PAGE_SIZE,
    offset: Number(options.offset) || 0,
    sort: options.sort || 'level',
    order: options.order === 'asc' ? 'asc' : 'desc'
  };
}
function compareRankingsRows(a, b, sortKey, order) {
  let aVal = a[sortKey];
  let bVal = b[sortKey];
  if (typeof aVal === 'string') {
    aVal = aVal.toLowerCase();
    bVal = bVal.toLowerCase();
  }
  let primarySort = 0;
  if (sortKey === 'timeSum') {
    primarySort = order === 'desc' ? aVal - bVal : bVal - aVal;
  } else if (typeof aVal === 'string') {
    primarySort = order === 'desc' ? bVal.localeCompare(aVal) : aVal.localeCompare(bVal);
  } else {
    primarySort = order === 'desc' ? bVal - aVal : aVal - bVal;
  }
  if (primarySort === 0) return b.level - a.level;
  return primarySort;
}
/** One sorted page of a full rankings list. */
function applyClientRankingsQuery(rankings, { sort, order, limit, offset, timestamp }) {
  const list = [...rankings].sort((a, b) => compareRankingsRows(a, b, sort, order));
  return {
    rankings: list.slice(offset, offset + limit).map((row, index) => ({ ...row, rank: offset + index + 1 })),
    total: list.length,
    limit,
    offset,
    timestamp
  };
}

function refreshCyclopediaRecordsOnOpen() {
  const now = Date.now();
  if (cyclopediaState.lastModalOpenAt && now - cyclopediaState.lastModalOpenAt < CYCLOPEDIA_REFRESH_ON_OPEN_MS) {
    return;
  }
  cyclopediaState.lastModalOpenAt = now;
  // Only the profiles: rankings expire on their own, and map records validate against the API's lastSyncAt.
  cyclopediaState.cache.profiles.clear();
  cyclopediaState.lastStartupProfileData = null;
}

function getCyclopediaCurrentPlayerName() {
  try {
    let name = globalThis.state?.player?.getSnapshot()?.context?.player?.name;
    if (!name) name = globalThis.state?.player?.getSnapshot()?.context?.name;
    return typeof name === 'string' ? name.trim() : '';
  } catch (_) {
    return '';
  }
}

// RunTracker integration functions
function toRunTrackerMapKey(nameOrId) {
  if (nameOrId === undefined || nameOrId === null || nameOrId === '') return null;
  return `map_${String(nameOrId).toLowerCase().replace(/\s+/g, '_')}`;
}

function resolveMapNameFromEventMapping(mapId) {
  const eventMap = globalThis.mapsDatabase?.EVENT_TO_ROOM_MAPPING;
  if (!eventMap || typeof eventMap !== 'object' || !mapId) return null;
  for (const [name, id] of Object.entries(eventMap)) {
    if (id === mapId) return name;
  }
  return null;
}

/** All RunTracker storage keys that may hold runs for a map id or display name. */
function getRunTrackerMapKeysForMap(mapIdOrName) {
  const keys = new Set();
  if (!mapIdOrName) return [];
  const raw = String(mapIdOrName);
  const eventMap = globalThis.mapsDatabase?.EVENT_TO_ROOM_MAPPING;

  const addNameOrId = (value) => {
    if (!value) return;
    keys.add(toRunTrackerMapKey(value));
    if (eventMap && typeof eventMap === 'object') {
      if (eventMap[value]) keys.add(toRunTrackerMapKey(eventMap[value]));
      const eventName = resolveMapNameFromEventMapping(value);
      if (eventName) keys.add(toRunTrackerMapKey(eventName));
    }
  };

  if (raw.startsWith('map_')) {
    keys.add(raw);
    const stripped = raw.slice(4).replace(/_/g, ' ');
    addNameOrId(stripped);
    addNameOrId(resolveMapName(stripped));
  } else {
    addNameOrId(raw);
    addNameOrId(resolveMapName(raw));
  }

  return [...keys].filter(Boolean);
}

function mergeLocalRunLists(...lists) {
  const merged = [];
  const seen = new Set();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const run of list) {
      if (!run) continue;
      const key = [
        run.seed ?? '',
        run.timestamp ?? '',
        run.time ?? '',
        run.points ?? '',
        run.floor ?? '',
        run.date ?? ''
      ].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(run);
    }
  }
  return merged;
}

function readLocalRunsFromRunTracker(mapKeys, category) {
  if (!window.RunTrackerAPI) return category ? [] : { speedrun: [], rank: [], floor: [] };
  if (category) {
    return mergeLocalRunLists(
      ...mapKeys.map((key) => {
        const data = window.RunTrackerAPI.getRuns(key, category);
        return Array.isArray(data) ? data : [];
      })
    );
  }
  return {
    speedrun: mergeLocalRunLists(
      ...mapKeys.map((key) => window.RunTrackerAPI.getRuns(key, 'speedrun') || [])
    ),
    rank: mergeLocalRunLists(
      ...mapKeys.map((key) => window.RunTrackerAPI.getRuns(key, 'rank') || [])
    ),
    floor: mergeLocalRunLists(
      ...mapKeys.map((key) => window.RunTrackerAPI.getRuns(key, 'floor') || [])
    )
  };
}

// Helper function to resolve map ID to map name (same as RunTracker, plus raid/event fallbacks)
function resolveMapName(mapId) {
  try {
    if (!mapId) return null;
    
    // Try to get the name from the API utility maps
    if (window.mapIdsToNames && window.mapIdsToNames.has(mapId)) {
      return window.mapIdsToNames.get(mapId);
    }
    
    // Fallback to the game state utils
    if (globalThis.state?.utils?.ROOM_NAME && globalThis.state.utils.ROOM_NAME[mapId]) {
      return globalThis.state.utils.ROOM_NAME[mapId];
    }

    const eventName = resolveMapNameFromEventMapping(mapId);
    if (eventName) return eventName;

    const fromDb = globalThis.mapsDatabase?.getMapById?.(mapId);
    if (fromDb?.name) return fromDb.name;
    
    // If all else fails, return the ID
    return mapId;
  } catch (error) {
    console.warn('[Cyclopedia] Error resolving map name:', error);
    return mapId;
  }
}

function getLocalRunData() {
  try {
    
    if (window.RunTrackerAPI) {
      
      const data = window.RunTrackerAPI.getAllRuns();
      
      return Promise.resolve(data);
    }
    // Fallback to direct storage access
    if (window.browserAPI && window.browserAPI.storage && window.browserAPI.storage.local) {
      
      return new Promise(resolve => {
        window.browserAPI.storage.local.get('ba_local_runs', result => {
          
          resolve(result.ba_local_runs || null);
        });
      });
    }
    
    return Promise.resolve(null);
  } catch (error) {
    console.warn('[Cyclopedia] Error getting local run data:', error);
    return Promise.resolve(null);
  }
}

function filterLocalRunsByActiveSeason(runs) {
  const activeSeason = Number(cyclopediaState.profileSeason || 1);
  if (!Array.isArray(runs)) return [];
  return runs.filter((run) => {
    if (!run || run.season === undefined || run.season === null) return activeSeason === 1;
    return Number(run.season) === activeSeason;
  });
}

// RunTracker prunes empty setup.pieces on load; Cyclopedia only warns on remaining data issues.
function shouldShowCyclopediaRunWarnings() {
  return Number(cyclopediaState.profileSeason || 1) >= 2;
}

function runSetupHasLevel1Creature(run) {
  return Boolean(run?.setup?.pieces?.some((piece) => piece?.level === 1));
}

/** Ticks used for floor highscore comparison (floorTicks preferred, else total gameTicks). */
function getCyclopediaRunFloorCompareTicks(run) {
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

function shouldCompareCyclopediaFloorRunTicks(run, benchmarkFloor) {
  const runFloor = Number(run?.floor);
  const bench = Number(benchmarkFloor);
  if (!Number.isFinite(bench) || bench <= 0) return false;
  if (!Number.isFinite(runFloor) || runFloor <= 0) return false;
  return runFloor >= bench;
}

function getCyclopediaRunWarningReasons(run, options = {}) {
  const reasons = [];
  if (options.isTimeInvalid) reasons.push(ui('runWarnings.time'));
  if (options.isWorldRecordInvalid) reasons.push(ui('runWarnings.worldRecord'));
  if (options.isRankInvalid) reasons.push(ui('runWarnings.rank'));
  if (options.isFloorTimeInvalid) reasons.push(ui('runWarnings.floorTime'));
  if (options.isFloorWorldRecordInvalid) reasons.push(ui('runWarnings.floorWorldRecord'));
  if (runSetupHasLevel1Creature(run)) reasons.push(ui('runWarnings.levelOne'));
  return reasons;
}

function getCyclopediaRunWarningState(run, options = {}) {
  if (!shouldShowCyclopediaRunWarnings()) {
    return { shouldWarn: false, reasons: [] };
  }
  const reasons = getCyclopediaRunWarningReasons(run, options);
  return { shouldWarn: reasons.length > 0, reasons };
}

function getLocalRunsForMap(mapKey, category = null) {
  try {
    const mapKeys = getRunTrackerMapKeysForMap(mapKey);
    if (mapKey && !mapKeys.includes(mapKey)) mapKeys.unshift(mapKey);

    if (window.RunTrackerAPI) {
      const data = readLocalRunsFromRunTracker(mapKeys, category);
      if (category) {
        return Promise.resolve(filterLocalRunsByActiveSeason(Array.isArray(data) ? data : []));
      }
      return Promise.resolve({
        speedrun: filterLocalRunsByActiveSeason(data?.speedrun || []),
        rank: filterLocalRunsByActiveSeason(data?.rank || []),
        floor: filterLocalRunsByActiveSeason(data?.floor || [])
      });
    }
    // Fallback to direct storage access
    
    return getLocalRunData().then(runData => {
      
      if (!runData || !runData.runs) {
        
        return category ? [] : { speedrun: [], rank: [] };
      }

      if (category) {
        const categoryData = mergeLocalRunLists(
          ...mapKeys.map((key) => runData.runs[key]?.[category] || [])
        );
        return filterLocalRunsByActiveSeason(categoryData);
      }
      
      return {
        speedrun: filterLocalRunsByActiveSeason(mergeLocalRunLists(
          ...mapKeys.map((key) => runData.runs[key]?.speedrun || [])
        )),
        rank: filterLocalRunsByActiveSeason(mergeLocalRunLists(
          ...mapKeys.map((key) => runData.runs[key]?.rank || [])
        )),
        floor: filterLocalRunsByActiveSeason(mergeLocalRunLists(
          ...mapKeys.map((key) => runData.runs[key]?.floor || [])
        ))
      };
    });
  } catch (error) {
    console.warn('[Cyclopedia] Error getting local runs for map:', error);
    return Promise.resolve(category ? [] : { speedrun: [], rank: [] });
  }
}

function normalizeUserFloorData(room) {
  if (!room) {
    return { floor: null, floorTicks: null };
  }

  let floor = room?.floor;
  let floorTicks = room?.floorTicks;
  
  if ((floor === undefined || floor === null) && (floorTicks === undefined || floorTicks === null)) {
    floor = 0;
    floorTicks = room?.ticks || 0;
  }
  
  return { floor, floorTicks };
}

// Helper function to normalize best/highscore floor data with fallback
// If both floor and floorTicks are missing, defaults to floor 0 and uses speedrun ticks
function normalizeBestFloorData(roomCode, roomsHighscores, best) {
  const bestFloorData = roomsHighscores?.floor?.[roomCode];
  let floor = bestFloorData?.floor;
  let floorTicks = bestFloorData?.floorTicks || bestFloorData?.ticks;
  let playerName = bestFloorData?.userName || 'Unknown';
  
  if ((floor === undefined || floor === null) && (floorTicks === undefined || floorTicks === null)) {
    floor = 0;
    floorTicks = best?.[roomCode]?.ticks || 0;
    playerName = best?.[roomCode]?.userName || 'Unknown';
  }
  
  return { floor, floorTicks, playerName };
}

/** World records of every map, or null when no player is loaded. Rejects when the request fails. The shared API helper joins calls that come close together. */
async function fetchMapsLeaderboardData() {
  if (!globalThis.state?.player?.getSnapshot?.()?.context?.name) return null;
  const { tick: best = {}, rank = {}, floor = {} } = (await window.BestiaryModAPI.util.fetchTrophyRoomData())?.highscores || {};
  return { best, roomsHighscores: { ticks: best, rank, floor } };
}

// =======================
// 6. Home Search
// =======================

function cyclopediaNormalizeSearchText(value) {
  return window.BASearch.normalize(value);
}
function cyclopediaGetInventoryDisplayName(itemKey) {
  return localizeCyclopediaItemText(inventoryTooltips?.[itemKey]?.displayName) || ui('unknownItem');
}
// =======================

const CyclopediaHomeSearch = (() => {
  const MAX_RESULTS = 200;
  const SCORE = {
    exactName: 100, nameStart: 80, namePhrase: 70, nameWords: 60, details: 40, description: 20, related: 10
  };
  const KIND_ORDER = { creature: 0, equipment: 1, map: 2, inventoryCategory: 3, inventoryItem: 3, ability: 4 };

  let baseEntries = null;
  let roomCreatureIndex = null; // Map<roomId, Set<creatureName>> (board index built flag)
  let creatureToRoomIds = null; // Map<normalizedCreatureName, Set<roomId>>
  let equipmentToRoomIds = null; // Map<normalizedEquipmentName, Set<roomId>>
  let creatureToEquipmentNames = null; // Map<normalizedCreatureName, Set<equipmentDisplayName>>

  function getRegionDisplayName(regionId) {
    return cyclopediaGetRegionDisplayName(regionId);
  }

  function safeGetRegions() {
    return getCyclopediaRegionsList();
  }

  function buildRoomIdToRegionId() {
    return getCyclopediaRoomIdToRegionIdMap();
  }

  /** Playable map codes only (ROOM_NAME keys). Excludes numeric ROOMS object keys. */
  function isPlayableRoomId(roomId, roomNameMap) {
    if (!roomId || typeof roomId !== 'string') return false;
    if (/^\d+$/.test(roomId)) return false;
    return !!roomNameMap?.[roomId];
  }

  function addCreatureToRoomIndex(roomId, creatureName, roomNameMap) {
    if (!roomId || !creatureName) return;
    if (!isPlayableRoomId(roomId, roomNameMap)) return;

    let roomSet = roomCreatureIndex.get(roomId);
    if (!roomSet) {
      roomSet = new Set();
      roomCreatureIndex.set(roomId, roomSet);
    }
    roomSet.add(creatureName);

    const key = cyclopediaNormalizeSearchText(creatureName);
    if (!key) return;
    let roomsForCreature = creatureToRoomIds.get(key);
    if (!roomsForCreature) {
      roomsForCreature = new Set();
      creatureToRoomIds.set(key, roomsForCreature);
    }
    roomsForCreature.add(roomId);
  }

  function addEquipmentToRoomIndex(roomId, equipmentName, roomNameMap) {
    if (!roomId || !equipmentName) return;
    if (!isPlayableRoomId(roomId, roomNameMap)) return;

    const key = cyclopediaNormalizeSearchText(equipmentName);
    if (!key) return;
    let roomsForEquipment = equipmentToRoomIds.get(key);
    if (!roomsForEquipment) {
      roomsForEquipment = new Set();
      equipmentToRoomIds.set(key, roomsForEquipment);
    }
    roomsForEquipment.add(roomId);
  }

  function addCreatureEquipmentLink(creatureName, equipmentName) {
    if (!creatureName || !equipmentName) return;
    const creatureKey = cyclopediaNormalizeSearchText(creatureName);
    if (!creatureKey) return;
    let equipSet = creatureToEquipmentNames.get(creatureKey);
    if (!equipSet) {
      equipSet = new Set();
      creatureToEquipmentNames.set(creatureKey, equipSet);
    }
    equipSet.add(equipmentName);
  }

  function ensureRoomCreatureIndex() {
    if (roomCreatureIndex) return roomCreatureIndex;

    const utils = globalThis.state?.utils;
    // Not ready: return an uncached empty index so the next search can build the real one.
    if (!utils || !getGameMonster(1)) return new Map();

    roomCreatureIndex = new Map();
    creatureToRoomIds = new Map();
    equipmentToRoomIds = new Map();
    creatureToEquipmentNames = new Map();

    const getMonster = getGameMonster;
    const getEquipment = utils.getEquipment;
    const getBoard = utils.getBoardMonstersFromRoomId;
    const regions = safeGetRegions();
    const roomNameMap = utils.ROOM_NAME || {};

    try {
      // Board villains on playable maps only (same source as Room Hopper; no ROOMS numeric keys)
      if (typeof getBoard === 'function') {
        const roomIds = regions.length > 0
          ? regions.flatMap((region) =>
              (Array.isArray(region.rooms) ? region.rooms : [])
                .map((room) => room?.id)
                .filter(Boolean)
            )
          : Object.keys(roomNameMap);

        for (const roomId of roomIds) {
          if (!isPlayableRoomId(roomId, roomNameMap)) continue;
          try {
            const board = getBoard(roomId);
            if (!Array.isArray(board)) continue;
            board.filter((p) => p?.villain === true).forEach((v) => {
              let creatureName = null;
              const monsterId = v?.gameId;
              if (monsterId) {
                try {
                  const monster = getMonster(monsterId);
                  creatureName = monster?.metadata?.name || null;
                  if (creatureName) addCreatureToRoomIndex(roomId, creatureName, roomNameMap);
                } catch {
                  // ignore
                }
              }

              const equipId = Number(v?.equip?.gameId);
              if (Number.isFinite(equipId) && typeof getEquipment === 'function') {
                try {
                  const eq = getEquipment(equipId);
                  const equipName = eq?.metadata?.name;
                  if (equipName) {
                    addEquipmentToRoomIndex(roomId, equipName, roomNameMap);
                    if (creatureName) addCreatureEquipmentLink(creatureName, equipName);
                  }
                } catch {
                  // ignore
                }
              }
            });
          } catch {
            // ignore
          }
        }
      }
    } catch (error) {
      console.warn('[Cyclopedia] HomeSearch: error building room creature index:', error);
    }

    return roomCreatureIndex;
  }

  function stripHtmlToPlainText(html) {
    // An inert document: nothing in the text loads or runs
    return new DOMParser().parseFromString(String(html ?? ''), 'text/html').body.textContent || '';
  }

  function collectStringLeaves(value, out, depth = 0) {
    if (!value || depth > 3) return;
    if (typeof value === 'string') {
      // Skip obvious URLs/paths that don't help search
      if (value.startsWith('http://') || value.startsWith('https://')) return;
      out.push(value);
      return;
    }
    if (Array.isArray(value)) {
      value.slice(0, 20).forEach((v) => collectStringLeaves(v, out, depth + 1));
      return;
    }
    if (typeof value === 'object') {
      Object.values(value).slice(0, 30).forEach((v) => collectStringLeaves(v, out, depth + 1));
    }
  }

  function stripLoreLines(text) {
    return String(text ?? '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      // Lore in BA tooltips is usually standalone quote lines and optional attribution lines.
      .filter((line) => !/^["'"`“”].*["'"`“”]$/.test(line) && !/^[—-]\s*\w+/.test(line) && !/tibia library/i.test(line))
      .join('\n');
  }

  /** Text of a game tooltip component, rendered off-screen. `mount(root)` returns the component; '' when it fails. */
  async function readTooltipText(mount) {
    const host = document.createElement('div');
    // Off-screen but with real size so components that depend on layout still render.
    host.style.cssText = 'position:fixed;left:-99999px;top:0;width:520px;opacity:0;pointer-events:none;z-index:-1;';
    const root = document.createElement('div');
    root.className = 'tooltip-prose';
    host.appendChild(root);
    document.body.appendChild(host);
    let component = null;
    try {
      component = mount(root);
      // Tooltips often paint after the first frame.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const copy = root.cloneNode(true);
      copy.querySelectorAll('blockquote').forEach((lore) => lore.remove());
      return copy.textContent || '';
    } catch {
      return '';
    } finally {
      try { component?.unmount?.(); } catch { /* ignore */ }
      host.remove();
    }
  }

  function mountTooltip(root, Component, props) {
    const createUIComponent = globalThis.state.utils.createUIComponent;
    const component = createUIComponent(root, window.BAGameText.localize(Component), props || undefined);
    component?.mount?.();
    return component;
  }

  /** Ability description of a creature, normal and awakened. */
  async function readAbilityText(creatureName) {
    const skill = getCreatureMetadata(creatureName)?.skill;
    if (!skill) return '';
    const texts = [];
    collectStringLeaves(skill, texts);
    if (skill.TooltipContent) {
      texts.push(...await Promise.all([null, { awaken: true }].map((props) => (
        readTooltipText((root) => mountTooltip(root, skill.TooltipContent, props))
      ))));
    }
    return stripLoreLines(texts.join('\n'));
  }

  /** Effect and skill description of an equipment. */
  async function readEquipmentEffectText(equipmentName) {
    const gameId = resolveCyclopediaEquipmentGameId(equipmentName);
    const meta = gameId == null ? null : globalThis.state?.utils?.getEquipment?.(gameId)?.metadata;
    if (!meta) return '';
    const texts = meta.description ? [stripHtmlToPlainText(meta.description)] : [];
    collectStringLeaves(meta, texts);
    const db = window.equipmentDatabase;
    const mounts = [];
    if (meta.EffectComponent && db?.mountEquipmentEffectComponent) {
      mounts.push((root) => db.mountEquipmentEffectComponent(root, meta.EffectComponent, db.DEFAULT_EQUIPMENT_EFFECT_TIER ?? 5));
    }
    if (meta.skill?.TooltipContent) mounts.push((root) => mountTooltip(root, meta.skill.TooltipContent));
    texts.push(...await Promise.all(mounts.map(readTooltipText)));
    return texts.join('\n');
  }

  /**
   * Description texts of one kind of entry, read one by one in the background because the game has to render them.
   * `ensureReady()` resolves true once every text is read, false when reading was stopped or is not possible yet.
   */
  function createTextIndex(kind, readText) {
    const texts = new Map();
    let run = null; // { promise, stop }
    const missingNames = () => getBaseEntries()
      .filter((entry) => entry.kind === kind && !texts.has(entry.label))
      .map((entry) => entry.label);

    function start() {
      let stopped = false;
      let stop;
      const stopSignal = new Promise((resolve) => {
        stop = () => { stopped = true; resolve(false); };
      });
      const read = async () => {
        const retried = new Set();
        const queue = missingNames();
        while (queue.length) {
          const name = queue.shift();
          let text = '';
          try { text = cyclopediaSearchText(await readText(name)); } catch { /* counts as no text */ }
          if (stopped) return false;
          if (!text && !retried.has(name)) {
            retried.add(name);
            queue.push(name);
          } else {
            texts.set(name, text);
          }
          await new Promise((resolve) => setTimeout(resolve, 5));
          if (stopped) return false;
        }
        return true;
      };
      const current = { stop };
      current.promise = Promise.race([read(), stopSignal]).finally(() => {
        if (run === current) run = null;
      });
      run = current;
    }

    return {
      get: (name) => texts.get(name) || '',
      isReady: () => missingNames().length === 0,
      ensureReady() {
        if (!missingNames().length) return Promise.resolve(true);
        if (typeof globalThis.state?.utils?.createUIComponent !== 'function') return Promise.resolve(false);
        if (!run) start();
        return run.promise;
      },
      abort() {
        run?.stop();
        run = null;
      },
      clear() { texts.clear(); }
    };
  }

  const abilityTexts = createTextIndex('creature', readAbilityText);
  const equipmentTexts = createTextIndex('equipment', readEquipmentEffectText);
  const textIndexes = [abilityTexts, equipmentTexts];

  function snippetAroundMatch(text, query) {
    const hit = query.terms.find((term) => term.type === 'text' && text.includes(term.value));
    if (!hit) return '';
    const at = text.indexOf(hit.value);
    const start = Math.max(0, at - 40);
    const end = Math.min(text.length, at + hit.value.length + 60);
    return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
  }

  /** Equipment name -> the playable maps it is boosted on. */
  function getBoostedRooms(equipmentName) {
    const wiki = GAME_DATA.HARDCODED_BOOSTED_MAP?.[equipmentName];
    if (typeof wiki !== 'string') return [];
    const roomNameMap = globalThis.state?.utils?.ROOM_NAME || {};
    const wanted = new Set(wiki.split(',').map((name) => name.trim()).filter(Boolean));
    return Object.keys(roomNameMap).filter((roomId) => wanted.has(roomNameMap[roomId]) && isPlayableRoomId(roomId, roomNameMap));
  }

  /**
   * One searchable entry. `meta` lists what it can be found by besides its name, as { text, why }: `why` is what
   * the Details column then shows (default: `subtitle`). `source` answers role / tag / flag / stat filters.
   */
  function makeEntry({ kind, label, target, itemKey, subtitle = '', meta = [], source = null }) {
    return {
      kind,
      label,
      target,
      itemKey,
      subtitle,
      name: cyclopediaSearchText(label),
      meta: meta.filter(({ text }) => text).map(({ text, why }) => ({ text: cyclopediaSearchText(text), why })),
      source: source || {}
    };
  }

  function makeMapEntry(roomId, mapName, regionId, regionName) {
    const isEvent = isDynamicEventMap(roomId);
    const isRaid = isMapRaid(roomId);
    const difficulty = getCyclopediaRoomByMapId(roomId)?.difficulty;
    return makeEntry({
      kind: 'map',
      label: mapName,
      subtitle: regionName,
      meta: [
        { text: regionName },
        { text: isRaid && `raid ${api.i18n.t('common.raid')}`, why: `${regionName} · ${api.i18n.t('common.raid')}` },
        { text: isEvent && `event ${ui('tags.event')}`, why: `${regionName} · ${ui('tags.event')}` },
        { text: difficulty && `difficulty ${difficulty}`, why: `${regionName} · ${ui('difficulty', { n: difficulty })}` },
        { text: difficulty && ui('difficulty', { n: difficulty }), why: `${regionName} · ${ui('difficulty', { n: difficulty })}` }
      ],
      source: { flags: new Set([isEvent && 'event', isRaid && 'raid'].filter(Boolean)) },
      target: { type: 'map', regionId: regionId || null, regionName, mapId: roomId, mapName }
    });
  }

  function buildBaseEntries() {
    const entries = [];

    // Creatures — gazers live under Inventory → Gazers
    new Set([...getCyclopediaBestiaryCreatures(), ...(GAME_DATA.UNOBTAINABLE_CREATURES || [])]).forEach((name) => {
      const roles = getCreatureRoles(name) || [];
      const shownRoles = roles.map((role) => creatureDbRef.localizeRole(role)).join(', ');
      entries.push(makeEntry({
        kind: 'creature',
        label: name,
        subtitle: shownRoles,
        meta: [{ text: roles.join(', '), why: shownRoles }, { text: shownRoles }],
        source: createCreatureSearchSource(name),
        target: { type: 'creature', name }
      }));
    });

    (GAME_DATA.ALL_EQUIPMENT || []).forEach((name) => {
      const wiki = GAME_DATA.HARDCODED_BOOSTED_MAP?.[name];
      const boosted = typeof wiki === 'string' && wiki.trim() ? wiki.trim() : '';
      const why = boosted && ui('boostedOn', { name: boosted });
      entries.push(makeEntry({
        kind: 'equipment',
        label: name,
        subtitle: why,
        meta: [{ text: boosted, why }],
        source: createEquipmentSearchSource(name),
        target: { type: 'equipment', name }
      }));
    });

    // Inventory categories + items
    Object.entries(getCyclopediaInventoryCategories()).forEach(([categoryName, itemKeys]) => {
      entries.push(makeEntry({
        kind: 'inventoryCategory',
        label: getCyclopediaListText(categoryName),
        subtitle: ui('category'),
        meta: [{ text: `inventory ${categoryName} ${ui('tabs.inventory')}` }],
        target: { type: 'inventoryCategory', categoryName }
      }));
      if (!Array.isArray(itemKeys)) return;

      if (categoryName === CYCLOPEDIA_GAZERS_CATEGORY) {
        itemKeys.forEach((name) => entries.push(makeEntry({
          kind: 'inventoryItem',
          label: name,
          subtitle: getCyclopediaListText(categoryName),
          meta: [{ text: `${(getCreatureRoles(name) || []).join(' ')} ${categoryName} creature` }],
          source: createCreatureSearchSource(name),
          target: { type: 'inventoryItem', categoryName, catalogLabel: name, itemDisplayName: name, itemKey: name }
        })));
        return;
      }

      itemKeys.forEach((catalogLabel) => {
        cyclopediaGetInventoryKeysForCatalogLabel(catalogLabel, categoryName).forEach((itemKey) => {
          if (categoryName === CYCLOPEDIA_STORE_CATEGORY && !isCyclopediaStoreOnlyItem(itemKey)) return;
          const displayName = cyclopediaGetInventoryDisplayName(itemKey);
          const tip = inventoryTooltips?.[itemKey];
          const obtain = tip?.obtain || '';
          const shownObtain = inventoryDatabase.localizeSources(obtain);
          entries.push(makeEntry({
            kind: 'inventoryItem',
            label: displayName,
            itemKey,
            subtitle: getCyclopediaListText(categoryName),
            // Both languages find it
            meta: [
              { text: `${tip?.displayName} ${catalogLabel} ${categoryName} ${getCyclopediaListText(catalogLabel)} ${getCyclopediaListText(categoryName)}` },
              { text: obtain, why: shownObtain },
              { text: shownObtain, why: shownObtain }
            ],
            target: { type: 'inventoryItem', categoryName, catalogLabel, itemDisplayName: displayName, itemKey }
          }));
        });
      });
    });

    // Regions + maps
    const roomNameMap = globalThis.state?.utils?.ROOM_NAME || {};
    const roomIdToRegionId = buildRoomIdToRegionId();
    const addedRooms = new Set();
    safeGetRegions().forEach((region) => {
      const regionId = region?.id;
      if (!regionId) return;
      const regionName = getRegionDisplayName(regionId);
      entries.push(makeEntry({
        kind: 'map',
        label: regionName,
        subtitle: ui('region'),
        meta: [{ text: `${regionId} region ${ui('region')}` }],
        target: { type: 'region', regionId, regionName }
      }));
      (Array.isArray(region.rooms) ? region.rooms : []).forEach((room) => {
        if (!room?.id || addedRooms.has(room.id)) return;
        addedRooms.add(room.id);
        entries.push(makeMapEntry(room.id, roomNameMap[room.id] || room.id, roomIdToRegionId.get(room.id) || regionId, regionName));
      });
    });

    // Maps that are not present in REGIONS
    Object.entries(roomNameMap).forEach(([roomId, mapName]) => {
      if (addedRooms.has(roomId)) return;
      const regionId = roomIdToRegionId.get(roomId);
      entries.push(makeMapEntry(roomId, mapName || roomId, regionId, regionId ? getRegionDisplayName(regionId) : ui('otherMaps')));
    });

    return entries;
  }

  function getBaseEntries() {
    if (!baseEntries) baseEntries = buildBaseEntries();
    return baseEntries;
  }

  function getDescription(entry) {
    if (entry.kind === 'creature') return abilityTexts.get(entry.label);
    return entry.kind === 'equipment' ? equipmentTexts.get(entry.label) : '';
  }

  function toResult({ kind, label, target, itemKey, subtitle }, score) {
    return { kind, kindLabel: ui(`kinds.${kind}`), label, target, itemKey, subtitle, score };
  }

  function scoreName(name, phrases) {
    return phrases.reduce((best, phrase) => Math.max(
      best,
      name === phrase ? SCORE.exactName : name.startsWith(phrase) ? SCORE.nameStart : name.includes(phrase) ? SCORE.namePhrase : 0
    ), SCORE.nameWords);
  }

  /**
   * Result for an entry that matches by itself, or null. Widens step by step: name, then what else describes it
   * (role, region, boosted map, flag words like `event`), then its ability or effect text.
   */
  function matchEntry(entry, query) {
    const matchFilter = createCyclopediaFilterMatcher(entry.source);
    const inName = (term) => (term.exact ? entry.name === term.value : entry.name.includes(term.value));
    // Quotes ask for a whole name, so they never match here
    const metaFor = (term) => (term.exact || term.value.length < 2 ? undefined : entry.meta.find(({ text }) => text.includes(term.value)));
    const inMeta = (term) => inName(term)
      || !!metaFor(term)
      || (!!term.flag && matchFilter(term));
    const test = (matchText) => query.test((term) => (term.type === 'text' ? matchText(term) : matchFilter(term)));

    if (test(inName)) return toResult(entry, scoreName(entry.name, query.phrases));
    if (test(inMeta)) {
      const hit = query.terms.find((term) => term.type === 'text' && !inName(term) && metaFor(term));
      return toResult({ ...entry, subtitle: (hit && metaFor(hit).why) || entry.subtitle }, SCORE.details);
    }
    const description = getDescription(entry);
    if (!description || !test((term) => inMeta(term) || inDescription(description, term))) return null;
    return toResult({
      ...entry,
      kind: entry.kind === 'creature' ? 'ability' : entry.kind,
      subtitle: snippetAroundMatch(description, query)
    }, SCORE.description);
  }

  // Short words are in almost every description
  function inDescription(description, term) {
    return !term.exact && term.value.length >= 3 && description.includes(term.value);
  }

  /** The "Abilities" type: every creature whose ability text matches, also when its name does. */
  function matchAbility(entry, query) {
    if (entry.kind !== 'creature') return null;
    const description = abilityTexts.get(entry.label);
    const matchFilter = createCyclopediaFilterMatcher(entry.source);
    if (!query.terms.some((term) => term.type === 'text' && inDescription(description, term))) return null;
    const matches = query.test((term) => (term.type === 'text'
      ? inDescription(description, term) || entry.name.includes(term.value)
      : matchFilter(term)));
    return matches
      ? toResult({ ...entry, kind: 'ability', subtitle: snippetAroundMatch(description, query) }, SCORE.description)
      : null;
  }

  /** What belongs to the matches: creatures of a map, maps and gear of a creature, maps of an item. */
  function collectRelated(results) {
    const related = [];
    const add = (kind, label, target, subtitle) => related.push(toResult({ kind, label, target, subtitle }, SCORE.related));
    const roomNameMap = globalThis.state?.utils?.ROOM_NAME || {};
    const roomIdToRegionId = buildRoomIdToRegionId();
    const addMap = (roomId, reason) => {
      const regionId = roomIdToRegionId.get(roomId);
      const regionName = regionId ? getRegionDisplayName(regionId) : ui('otherMaps');
      const mapName = roomNameMap[roomId] || roomId;
      add('map', mapName, { type: 'map', regionId: regionId || null, regionName, mapId: roomId, mapName }, `${regionName} · ${reason}`);
    };
    const addCreaturesOfRoom = (roomId) => roomCreatureIndex?.get(roomId)?.forEach((name) => {
      add('creature', name, { type: 'creature', name }, ui('related.spawnsIn', { name: roomNameMap[roomId] || roomId }));
    });

    ensureRoomCreatureIndex();
    // Descriptions only count when no name matched, so `dragon` does not list the maps of every ability that says it.
    const byName = results.filter((r) => r.score >= SCORE.nameWords);
    const strong = byName.length ? byName : results.filter((r) => r.score === SCORE.description);

    // A broad word matches many places; the best few are enough
    strong.filter((r) => r.target.type === 'map').slice(0, 3).forEach((r) => addCreaturesOfRoom(r.target.mapId));
    strong.filter((r) => r.target.type === 'region').slice(0, 2).forEach((r) => {
      safeGetRegions().find((region) => region.id === r.target.regionId)?.rooms?.forEach((room) => addCreaturesOfRoom(room?.id));
    });
    strong.filter((r) => r.target.type === 'creature').forEach((r) => {
      const key = cyclopediaNormalizeSearchText(r.label);
      creatureToRoomIds?.get(key)?.forEach((roomId) => addMap(roomId, ui('related.contains', { name: r.label })));
      creatureToEquipmentNames?.get(key)?.forEach((name) => add('equipment', name, { type: 'equipment', name }, ui('related.usedBy', { name: r.label })));
    });
    strong.filter((r) => r.kind === 'equipment').forEach((r) => {
      equipmentToRoomIds?.get(cyclopediaNormalizeSearchText(r.label))?.forEach((roomId) => addMap(roomId, ui('related.has', { name: r.label })));
      getBoostedRooms(r.label).forEach((roomId) => addMap(roomId, ui('boostedOn', { name: r.label })));
    });
    // e.g. the Knight's ability mentions "Cranial Basher"
    const equipment = getBaseEntries().filter((entry) => entry.kind === 'equipment');
    results.filter((r) => r.kind === 'ability').forEach((r) => {
      const description = abilityTexts.get(r.label);
      equipment.filter((entry) => description.includes(entry.name)).forEach((entry) => {
        add('equipment', entry.label, entry.target, ui('related.mentionedBy', { name: r.label }));
      });
    });
    return related;
  }

  const compareResults = (a, b) => (b.score - a.score)
    || (KIND_ORDER[a.kind] - KIND_ORDER[b.kind])
    || a.label.localeCompare(b.label);

  /** Best results first. `type` is a value of getCyclopediaSearchTypeOptions ('' for all). */
  function search(rawQuery, type = '') {
    const query = parseCyclopediaSearchQuery(rawQuery, CYCLOPEDIA_HOME_BARE_FLAGS);
    if (!query.terms.some((term) => term.type !== 'text' || term.value.length >= 2)) return [];

    if (type === 'ability') {
      return getBaseEntries().map((entry) => matchAbility(entry, query)).filter(Boolean).sort(compareResults).slice(0, MAX_RESULTS);
    }
    let results = getBaseEntries().map((entry) => matchEntry(entry, query)).filter(Boolean).sort(compareResults);
    // Related entries were not tested against the filters, so a filtered search leaves them out
    if (!query.hasFilters) {
      const keyOf = ({ target }) => `${target.type}:${target.mapId || target.itemKey || target.name || target.regionId || target.categoryName}`;
      const seen = new Set(results.map(keyOf));
      results = results.concat(collectRelated(results).filter((r) => {
        const key = keyOf(r);
        return !seen.has(key) && seen.add(key);
      }).sort(compareResults));
    }
    return results
      .filter((r) => !type || (r.kind.startsWith('inventory') ? 'inventory' : r.kind) === type)
      .slice(0, MAX_RESULTS);
  }

  function abortIndexing() {
    textIndexes.forEach((index) => index.abort());
  }

  return {
    search,
    abortIndexing,
    isIndexReady: () => textIndexes.every((index) => index.isReady()),
    /** Resolves true once ability and equipment texts are searchable. */
    ensureIndexReady: () => Promise.all(textIndexes.map((index) => index.ensureReady())).then((ready) => ready.every(Boolean)),
    startEquipmentIndexing: () => { equipmentTexts.ensureReady(); },
    reset() {
      abortIndexing();
      textIndexes.forEach((index) => index.clear());
      baseEntries = null;
      roomCreatureIndex = null;
      creatureToRoomIds = null;
      equipmentToRoomIds = null;
      creatureToEquipmentNames = null;
    }
  };
})();

// 7. DOM/CSS Injection & Entry Points
// =======================
const CYCLOPEDIA_NATIVE_CSS = `
  .cyclopedia-modal-root { --cyclopedia-line: rgba(255, 255, 255, 0.14); }
  .cyclopedia-col:has(.cyclopedia-col) { border: 0; background: none; }
  /* A title is divided from what is around it by a strip of the dialog surface between two frame lines. */
  .cyclopedia-title, .cyclopedia-title-row {
    --cyclopedia-band: linear-gradient(#767676 0 1px, #47494d 1px 3px, #171717 3px 4px);
    box-sizing: border-box; flex: 0 0 auto; width: 100%; margin: 0; padding: 3px 6px 7px;
    background: var(--cyclopedia-band) bottom / 100% 4px no-repeat;
  }
  .cyclopedia-title { min-width: 0; text-align: left; overflow-wrap: anywhere; }
  .cyclopedia-title-row { display: flex; align-items: stretch; gap: 2px; padding: 2px 2px 6px 0; }
  .cyclopedia-title-row > .cyclopedia-title { flex: 1 1 0; width: auto; padding: 1px 6px; background: none; }
  .cyclopedia-title-row > .cyclopedia-title-toggle { flex: 0 0 28px; padding: 0; }
  /* Titles further down a column get the strip above them too. */
  .cyclopedia-col > * + :not(.cyclopedia-col) > .cyclopedia-title:first-child {
    padding-top: 7px;
    background: var(--cyclopedia-band) top / 100% 4px no-repeat, var(--cyclopedia-band) bottom / 100% 4px no-repeat;
  }
  .cyclopedia-profile { display: flex; flex-direction: column; gap: 2px; width: 100%; min-width: 0; }
  .cyclopedia-profile-head { flex: 0 0 auto; }
  .cyclopedia-profile-facts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2px; padding: 0 6px 6px; text-align: center; }
  .cyclopedia-profile-facts > div { padding: 3px 2px; }
  .cyclopedia-stats { display: flex; flex-direction: column; gap: 4px; padding: 4px; }
  .cyclopedia-stats > * { flex: 0 0 auto; }
  .cyclopedia-stat { display: flex; align-items: center; gap: 5px; padding: 1px 2px; }
  .cyclopedia-stats .cyclopedia-panel-body { padding: 1px 4px; }
  .cyclopedia-stat-icon { display: flex; flex: 0 0 16px; justify-content: center; }
  .cyclopedia-stat-label { flex: 1 1 auto; min-width: 0; }
  .cyclopedia-stat-value { flex: 0 0 auto; white-space: nowrap; }
  /* Mini icons: true size, so no pixel is stretched. The few 32px ones are halved, the king's banner (22x46) too. */
  .cyclopedia-stat-icon img, .cyclopedia-item-status img, .cyclopedia-coin, .cyclopedia-leaderboard-values > img, .cyclopedia-ranking-head img,
  .cyclopedia-panel-title img, .cyclopedia-map-card-values img, .cyclopedia-map-stamina img, .cyclopedia-map-bars img, .cyclopedia-enemy-stats img,
  .cyclopedia-farm-row > span > img, .cyclopedia-farm-name > img, .cyclopedia-title-toggle img { width: auto; height: auto; max-width: none; max-height: 16px; }
  .cyclopedia-panel-title img[src*="king-banner"] { max-height: 23px; margin: -3px 0; }
  .cyclopedia-muted { color: #A9B0BC; }
  .cyclopedia-map-row { display: grid; align-items: center; width: 100%; box-sizing: border-box; color: #fff; text-align: left; cursor: pointer; }
  .cyclopedia-map-row:hover > :first-child { text-decoration: underline; }
  .cyclopedia-list-item { display: block; width: 100%; box-sizing: border-box; padding: 3px 5px; text-align: left; cursor: pointer; }
  .cyclopedia-list-item > div { display: flex; align-items: center; gap: 4px; }
  .cyclopedia-list-item img { flex-shrink: 0; }
  .cyclopedia-list-item:hover { background: rgba(255, 255, 255, 0.08); }
  .cyclopedia-list-item[data-unowned]:not(.cyclopedia-selected):hover { color: ${COLOR_CONSTANTS.HOVER} !important; }
  .cyclopedia-list-item:active, .cyclopedia-list-item.cyclopedia-selected { background: rgba(255, 255, 255, 0.18); }
  .cyclopedia-list-item.cyclopedia-selected { color: inherit !important; }
  .cyclopedia-gold { color: rgb(248, 200, 16); }
  .cyclopedia-results { display: flex; flex-direction: column; gap: 2px; flex: 1 1 0; min-height: 0; padding: 4px 6px; container-type: inline-size; }
  .cyclopedia-results-list { display: flex; flex-direction: column; gap: 2px; flex: 1 1 0; min-height: 0; overflow-y: auto; }
  .cyclopedia-result {
    display: grid; grid-template-columns: minmax(0, 5fr) 84px minmax(0, 4fr); gap: 6px; align-items: center;
    flex: 0 0 auto; width: 100%; box-sizing: border-box; padding: 3px 6px; text-align: left;
  }
  button.cyclopedia-result { cursor: pointer; }
  button.cyclopedia-result:hover { filter: brightness(1.2); }
  .cyclopedia-result-entry { display: flex; align-items: center; gap: 6px; min-width: 0; overflow-wrap: anywhere; }
  .cyclopedia-result-icon { display: flex; flex: 0 0 auto; width: 34px; height: 34px; box-sizing: border-box; overflow: hidden; }
  .cyclopedia-result > * + * { padding: 4px 0 4px 6px; border-left: 1px solid var(--cyclopedia-line); }
  .cyclopedia-result-details { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  @container (max-width: 420px) { .cyclopedia-result { grid-template-columns: minmax(0, 5fr) 74px minmax(0, 3fr); padding: 3px 4px; } }
  /* Pages that nearly always scroll keep room for the bar, so every page is equally wide. */
  .cyclopedia-items, .cyclopedia-ranking-table, .cyclopedia-compare, .cyclopedia-results-list, .cyclopedia-map-column:last-child > .cyclopedia-map-body, .cyclopedia-arsenal > .cyclopedia-map-column > .cyclopedia-map-body, .cyclopedia-creature > .cyclopedia-map-column > .cyclopedia-map-body { scrollbar-gutter: stable; }
  .cyclopedia-results > .cyclopedia-result { width: calc(100% - 12px); }
  /* Phones: the results are part of the page's own scroll. */
  .cyclopedia-search-stacked > div { height: auto !important; }
  .cyclopedia-search-stacked .cyclopedia-results { flex: 0 0 auto; min-height: 200px; }
  .cyclopedia-search-stacked .cyclopedia-results-list { flex: 0 0 auto; overflow: visible; }
  .cyclopedia-search-stacked .cyclopedia-results > .cyclopedia-result { width: 100%; }
  .cyclopedia-title-note { float: right; }
  .cyclopedia-items { display: flex; flex-direction: column; gap: 3px; flex: 1 1 0; min-height: 0; overflow-y: auto; padding: 4px; container-type: inline-size; }
  .cyclopedia-item { display: flex; align-items: flex-start; gap: 8px; flex: 0 0 auto; padding: 5px 7px; text-align: left; line-height: 1.3; }
  .cyclopedia-item-body { flex: 1 1 0; min-width: 0; overflow-wrap: anywhere; }
  .cyclopedia-item-heading { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 0 10px; margin-bottom: 3px; padding-bottom: 2px; border-bottom: 1px solid var(--cyclopedia-line); }
  .cyclopedia-item-source { margin-top: 3px; padding-top: 2px; border-top: 1px solid var(--cyclopedia-line); }
  .cyclopedia-item-heading + .cyclopedia-item-source { margin-top: 0; padding-top: 0; border-top: 0; }
  .cyclopedia-item-source ~ * { margin-top: 3px; padding-top: 3px; border-top: 1px solid var(--cyclopedia-line); }
  .cyclopedia-coin { display: inline-block; margin-left: 3px; vertical-align: -2px; }
  .cyclopedia-item-status { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; }
  .cyclopedia-item-status img { margin-right: 4px; display: inline-block; }
  .cyclopedia-item-status > span:has(> :empty:last-child) { display: none; }
  .cyclopedia-item-row { display: flex; align-items: center; gap: 8px; width: 100%; box-sizing: border-box; padding: 2px 4px; text-align: left; }
  button.cyclopedia-item-row { cursor: pointer; }
  button.cyclopedia-item-row:hover { filter: brightness(1.3); }
  .cyclopedia-item-row > .cyclopedia-item-row-text { flex: 1 1 0; min-width: 0; overflow-wrap: anywhere; }
  .cyclopedia-item-row > .cyclopedia-item-row-side { flex: 0 0 auto; text-align: right; }
  .cyclopedia-item-status > :empty, .cyclopedia-item-row-side:empty { display: none; }
  .cyclopedia-item-rows-wide { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 0 6px; }
  .cyclopedia-item-rows-wide > :first-child { grid-column: 1 / -1; }
  .cyclopedia-item-marked { filter: brightness(1.3); }
  @container (max-width: 420px) { .cyclopedia-item { gap: 6px; padding: 4px 5px; } .cyclopedia-item-rows-wide { grid-template-columns: 1fr 1fr; } .cyclopedia-item-rows-wide .cyclopedia-item-row { gap: 4px; padding: 2px 0; } }
  /* Phones: the two lists of the Inventory tab share one row. */
  .cyclopedia-col.cyclopedia-lists-side { flex-direction: row !important; }
  .cyclopedia-col.cyclopedia-lists-side > * { flex: 1 1 0 !important; min-width: 0; max-height: none !important; }
  .cyclopedia-col.cyclopedia-lists-side > * + * > .cyclopedia-title:first-child {
    padding-top: 3px; background: var(--cyclopedia-band) bottom / 100% 4px no-repeat;
  }
  .cyclopedia-col.cyclopedia-lists-side:has(> :only-child) { flex: 0 0 178px !important; min-height: 0 !important; }
  .cyclopedia-summary-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(44px, 1fr)); gap: 3px 2px; }
  .cyclopedia-summary-tile { display: flex; flex-direction: column; align-items: center; min-width: 0; cursor: pointer; }
  .cyclopedia-summary-tile:hover { filter: brightness(1.3); }
  .cyclopedia-summary-none > * { opacity: 0.4; }
  .cyclopedia-compare { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2px; flex: 1 1 0; min-height: 0; overflow: hidden auto; }
  .cyclopedia-compare-narrow > .cyclopedia-compare { grid-template-columns: minmax(0, 1fr); align-content: start; }
  .cyclopedia-compare .cyclopedia-stats { flex: 1 0 auto; }
  .cyclopedia-compare .cyclopedia-title-row { min-height: 33px; }
  .cyclopedia-character-panel { display: flex; flex-direction: column; flex: 1 1 0; min-width: 0; min-height: 0; }
  .cyclopedia-compare > .cyclopedia-character-panel { min-height: auto; }
  .cyclopedia-character-message { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 24px 10px; text-align: center; overflow-wrap: anywhere; }
  .cyclopedia-character-search { grid-template-columns: minmax(0, 1fr) auto; gap: 2px; padding: 4px 6px; }
  .cyclopedia-col.cyclopedia-character-lists { flex: 0 0 112px !important; height: 112px !important; min-height: 0 !important; }
  .cyclopedia-character-lists .cyclopedia-character-search { grid-template-columns: minmax(0, 1fr) !important; grid-auto-flow: row !important; }
  /* Leaderboards: labels and maps share these tracks, so the columns line up. */
  .cyclopedia-leaderboard { --cyclopedia-values: 16px repeat(2, 64px); }
  .cyclopedia-leaderboard-title { position: sticky; top: 0; z-index: 3; flex: 0 0 auto; }
  .cyclopedia-col > .cyclopedia-leaderboard-title > .cyclopedia-title:first-child { padding-top: 3px; background: var(--cyclopedia-band) bottom / 100% 4px no-repeat; }
  .cyclopedia-leaderboard-3 { --cyclopedia-values: 16px repeat(3, 64px); }
  .cyclopedia-leaderboard > .cyclopedia-grid { padding: 4px; }
  .cyclopedia-leaderboard-head { position: sticky; top: 26px; z-index: 2; border-bottom: 1px solid var(--cyclopedia-line); }
  .cyclopedia-leaderboard .cyclopedia-panel-body { padding: 0; }
  .cyclopedia-leaderboard-row { display: grid; grid-template-columns: 42px minmax(0, 1fr) auto; gap: 0 6px; align-items: center; width: 100%; box-sizing: border-box; padding: 0 5px; text-align: left; font-size: inherit; }
  .cyclopedia-leaderboard-card { flex: 0 0 auto; padding: 3px 5px; cursor: pointer; }
  .cyclopedia-leaderboard-card:hover { filter: brightness(1.2); }
  .cyclopedia-leaderboard-name { display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere; }
  .cyclopedia-leaderboard-values { display: grid; grid-template-columns: var(--cyclopedia-values); gap: 0 4px; align-items: center; line-height: 16px; }
  .cyclopedia-leaderboard-values > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cyclopedia-leaderboard-values > :not(img, :first-child) { padding-left: 4px; border-left: 1px solid var(--cyclopedia-line); }
  .cyclopedia-leaderboard-values > img { justify-self: center; overflow: visible; }
  .cyclopedia-compare-narrow .cyclopedia-leaderboard-3 .cyclopedia-leaderboard-card { grid-template-areas: "map name" "map values"; grid-template-columns: 42px minmax(0, 1fr); }
  .cyclopedia-compare-narrow .cyclopedia-leaderboard-3 .cyclopedia-leaderboard-card > img { grid-area: map; }
  .cyclopedia-compare-narrow .cyclopedia-leaderboard-3 .cyclopedia-leaderboard-card > .cyclopedia-leaderboard-name { grid-area: name; flex-direction: row; justify-content: space-between; gap: 6px; }
  .cyclopedia-compare-narrow .cyclopedia-leaderboard-3 .cyclopedia-leaderboard-values { justify-content: end; }
  .cyclopedia-ranking-table { display: flex; flex-direction: column; gap: 2px; flex: 1 1 0; min-height: 0; overflow: auto; padding: 4px 4px 0; }
  .cyclopedia-ranking-row { display: grid; grid-template-columns: 34px minmax(110px, 1fr) 44px repeat(2, 44px) 54px repeat(7, 44px); gap: 0 3px; align-items: center; flex: 0 0 auto; width: 100%; min-width: 698px; box-sizing: border-box; padding: 2px 5px; text-align: right; }
  .cyclopedia-ranking-row > :nth-child(-n+2) { text-align: left; }
  .cyclopedia-ranking-row > * + * { align-self: stretch; border-left: 1px solid var(--cyclopedia-line); }
  .cyclopedia-ranking-row > :nth-child(2) { padding-left: 5px; }
  .cyclopedia-ranking-head { --cyclopedia-row: rgba(0, 0, 0, 0.25); position: sticky; top: 0; z-index: 2; padding: 4px 6px; }
  .cyclopedia-ranking-head > button { display: flex; align-items: center; justify-content: flex-end; gap: 3px; min-width: 0; cursor: pointer; }
  .cyclopedia-ranking-head > button:nth-child(2) { justify-content: flex-start; }
  .cyclopedia-ranking-head > button:hover { filter: brightness(1.4); }
  .cyclopedia-ranking-row:not(.cyclopedia-ranking-head) { --cyclopedia-row: rgba(255, 255, 255, 0.045); border: 1px solid rgba(255, 255, 255, 0.06); background: var(--cyclopedia-row); }
  .cyclopedia-ranking-row:not(.cyclopedia-ranking-head):nth-child(even) { --cyclopedia-row: rgba(255, 255, 255, 0.09); }
  .cyclopedia-ranking-table > .cyclopedia-ranking-row.cyclopedia-ranking-own { --cyclopedia-row: rgba(67, 160, 71, 0.35); border-color: rgba(255, 224, 102, 0.45); }
  .cyclopedia-ranking-table > .cyclopedia-ranking-row.cyclopedia-ranking-searched { --cyclopedia-row: rgba(66, 165, 245, 0.35); border-color: rgba(255, 224, 102, 0.45); }
  .cyclopedia-character-panel:has(> .cyclopedia-ranking-table) { container-type: inline-size; }
  @container (max-width: 716px) {
    .cyclopedia-ranking-row { grid-template-columns: 34px minmax(110px, 1fr) 60px repeat(2, 44px) 54px repeat(7, 44px); min-width: 714px; }
    /* -4px: also covers the table's padding, where scrolled numbers would show */
    .cyclopedia-ranking-row > :nth-child(-n+2) { position: sticky; left: -4px; z-index: 1; display: flex; align-items: center; align-self: stretch; background: linear-gradient(var(--cyclopedia-row), var(--cyclopedia-row)), #333; }
    .cyclopedia-ranking-row > :nth-child(2) { left: 30px; }
    .cyclopedia-ranking-row > .cyclopedia-ranking-name { display: block; }
  }
  .cyclopedia-ranking-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cyclopedia-ranking-footer { display: flex; flex-wrap: wrap; flex: 0 0 auto; align-items: center; justify-content: center; gap: 2px 8px; margin: 4px; padding: 3px 6px; }
  .cyclopedia-ranking-footer button:disabled { opacity: 0.45; cursor: default; }
  .cyclopedia-ranking-note { flex: 1 0 100%; text-align: center; }
  .cyclopedia-link { min-width: 0; max-width: 100%; overflow-wrap: anywhere; text-align: left; cursor: pointer; }
  .cyclopedia-link:hover { text-decoration: underline; }
  /* Framed panels on a 6-column grid: one gap, one line colour. */
  .cyclopedia-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 4px; }
  .cyclopedia-grid > * { grid-column: 1 / -1; min-width: 0; }
  .cyclopedia-grid > .cyclopedia-panel-2 { grid-column: span 2; }
  .cyclopedia-grid > .cyclopedia-panel-3 { grid-column: span 3; }
  .cyclopedia-panel { display: flex; flex-direction: column; min-width: 0; }
  .cyclopedia-panel-title { display: flex; align-items: center; justify-content: center; gap: 5px; min-height: 22px; padding: 2px 4px; background: rgba(0, 0, 0, 0.25); border-bottom: 1px solid var(--cyclopedia-line); }
  .cyclopedia-panel-title:has(> .cyclopedia-panel-note) { justify-content: space-between; padding: 2px 7px; }
  .cyclopedia-panel-body { flex: 1 1 auto; min-width: 0; padding: 5px; line-height: 1.3; }
  .cyclopedia-panel-center { text-align: center; overflow-wrap: anywhere; }
  .cyclopedia-panel-center .cyclopedia-link { text-align: center; }
  .cyclopedia-lined > * + * { border-top: 1px solid var(--cyclopedia-line); }
  .cyclopedia-divider { height: 0; margin: 4px 0; border-top: 1px solid var(--cyclopedia-line); }
  /* Maps, Arsenal and Bestiary: columns that scroll on their own; on a narrow page they are stacked and the page scrolls. */
  .cyclopedia-map-page { container-type: inline-size; flex: 1 1 0; min-height: 0; overflow: hidden auto; }
  .cyclopedia-map-columns { display: grid; grid-template-columns: 232px minmax(0, 1fr); gap: 2px; height: 100%; }
  .cyclopedia-map-columns.cyclopedia-arsenal { grid-template-columns: minmax(0, 1fr) 236px; }
  .cyclopedia-map-columns.cyclopedia-creature { grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr) 200px; }
  .cyclopedia-creature .cyclopedia-map-body > .cyclopedia-grid:empty { display: none; }
  .cyclopedia-map-columns.cyclopedia-map-single { grid-template-columns: minmax(0, 1fr); }
  .cyclopedia-map-column { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
  .cyclopedia-map-body { display: flex; flex-direction: column; gap: 4px; flex: 1 1 0; min-height: 0; overflow: hidden auto; padding: 4px; }
  .cyclopedia-map-body > * { flex: 0 0 auto; }
  .cyclopedia-map-rows { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .cyclopedia-map-heading { margin: 4px 0; text-align: center; }
  .cyclopedia-map-card { display: flex; align-items: center; gap: 8px; padding: 6px; text-align: left; cursor: pointer; }
  .cyclopedia-map-card:hover { filter: brightness(1.15); }
  .cyclopedia-map-card-name { flex: 1 1 0; min-width: 0; overflow-wrap: break-word; }
  .cyclopedia-map-card-values { display: grid; grid-template-columns: 28px 44px 60px 68px 44px; flex: 0 0 auto; align-items: center; text-align: center; line-height: 18px; }
  .cyclopedia-map-card-values > :nth-child(5n+1) { text-align: left; }
  .cyclopedia-map-card-values > span:not(:nth-child(5n+1)) { border-left: 1px solid var(--cyclopedia-line); }
  .cyclopedia-map-card-values > :nth-child(n+6) { border-top: 1px solid var(--cyclopedia-line); }
  .cyclopedia-map-card-values img { justify-self: center; margin-bottom: 3px; }
  .cyclopedia-map-info { display: flex; flex-direction: column; align-items: center; gap: 4px; margin: 4px; padding: 5px; }
  .cyclopedia-map-info > .cyclopedia-divider { align-self: stretch; }
  .cyclopedia-map-picture { position: relative; width: 194px; height: 194px; box-sizing: border-box; overflow: hidden; }
  /* 4 items per row, then the row breaks */
  .cyclopedia-boosted-items { position: absolute; top: 6px; right: 6px; z-index: 2; display: flex; flex-flow: row-reverse wrap; gap: 2px; max-width: 134px; pointer-events: none; }
  .cyclopedia-boosted-items > button { display: flex; flex: 0 0 32px; align-items: center; justify-content: center; height: 32px; color: rgb(248, 200, 16); cursor: pointer; pointer-events: auto; }
  .cyclopedia-boosted-items > button:hover { filter: brightness(1.2); }
  .cyclopedia-map-stamina { position: absolute; top: 6px; left: 6px; display: flex; align-items: center; gap: 3px; padding: 1px 4px; }
  .cyclopedia-map-stamina[hidden] { display: none; }
  .cyclopedia-map-bars { position: absolute; right: 6px; bottom: 6px; left: 6px; display: flex; flex-direction: column; gap: 3px; }
  .cyclopedia-map-bars > div { display: flex; align-items: center; justify-content: center; gap: 4px; min-width: 0; padding: 1px 4px; }
  .cyclopedia-map-bars .cyclopedia-link { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cyclopedia-map-name { text-align: center; }
  .cyclopedia-run-rows { height: 120px; box-sizing: border-box; overflow: hidden auto; }
  .cyclopedia-run-rows > .cyclopedia-run:last-child { min-height: 23px; border-bottom: 1px solid var(--cyclopedia-line); }
  .cyclopedia-run-more { display: none; }
  .cyclopedia-run { --cyclopedia-run-button: 18px; display: grid; grid-template-columns: 12px minmax(0, 1fr) repeat(2, var(--cyclopedia-run-button)); align-items: center; gap: 2px; min-height: 22px; }
  .cyclopedia-run-rank .cyclopedia-run { grid-template-columns: 12px minmax(0, 1fr) minmax(0, 1fr) repeat(2, var(--cyclopedia-run-button)); }
  .cyclopedia-run-floor .cyclopedia-run { grid-template-columns: 12px minmax(0, 1.8fr) minmax(0, 1fr) repeat(2, var(--cyclopedia-run-button)); }
  .cyclopedia-run-value { text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cyclopedia-run-button { font-size: 12px; line-height: 1; cursor: pointer; }
  .cyclopedia-run-button:hover { filter: brightness(1.3); }
  .cyclopedia-map-icon { display: flex; flex: 0 0 22px; align-items: center; justify-content: center; }
  .cyclopedia-map-floor { display: flex; align-items: center; justify-content: center; gap: 4px; margin: 4px 4px 0; padding: 3px; }
  .cyclopedia-panel-note > button { padding-top: 0; padding-bottom: 0; }
  .cyclopedia-map-floor button:disabled { opacity: 0.45; cursor: default; }
  .cyclopedia-map-floor-value { min-width: 30px; padding: 2px 4px; text-align: center; }
  .cyclopedia-map-note { padding: 2px; line-height: 1.3; overflow-wrap: anywhere; }
  .cyclopedia-map-note:empty { display: none; }
  .cyclopedia-map-rule-off { opacity: 0.45; }
  .cyclopedia-map-unexplored { opacity: 0.6; }
  .cyclopedia-enemy { display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; gap: 3px 6px; align-items: center; padding: 4px; }
  .cyclopedia-enemy-icon { position: relative; display: flex; width: 34px; height: 34px; box-sizing: border-box; overflow: hidden; }
  .cyclopedia-enemy-icon img { width: 32px; height: 32px; }
  .cyclopedia-enemy-icon .cyclopedia-enemy-star { width: 9px; height: 10px; filter: drop-shadow(0 0 1px black); }
  .cyclopedia-enemy-name { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; }
  .cyclopedia-enemy-equip { cursor: pointer; }
  .cyclopedia-enemy-stats { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 1px 4px; grid-column: 1 / -1; }
  .cyclopedia-enemy-stats > span { display: flex; align-items: center; gap: 2px; }
  .cyclopedia-effect { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 8px; align-items: start; }
  .cyclopedia-effect-text { min-width: 0; min-height: 34px; overflow-wrap: anywhere; }
  .cyclopedia-farm-row { display: grid; grid-template-columns: 32px minmax(0, 1fr) 48px 50px 50px; gap: 0 5px; align-items: center; padding: 3px 0; }
  .cyclopedia-farm-row > * + :not(.cyclopedia-farm-name) { text-align: right; }
  .cyclopedia-farm-row > span { white-space: nowrap; }
  .cyclopedia-farm-row > span > img { display: inline-block; margin-left: 3px; vertical-align: -1px; }
  .cyclopedia-farm-name { min-width: 0; overflow-wrap: anywhere; }
  .cyclopedia-farm-name > img { display: inline-block; margin-left: 5px; vertical-align: -2px; }
  .cyclopedia-panel-body.cyclopedia-item-rows-wide > :first-child { grid-column: auto; }
  .cyclopedia-boosted-note img { display: inline-block; margin-left: 3px; vertical-align: -1px; }
  .cyclopedia-panel-body.cyclopedia-owned { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); padding: 0; }
  .cyclopedia-owned > span { display: flex; align-items: center; justify-content: center; gap: 6px; padding: 3px 0; }
  .cyclopedia-owned > :not(:nth-child(3n+1)) { border-left: 1px solid var(--cyclopedia-line); }
  .cyclopedia-owned > :nth-child(n+4) { border-top: 1px solid var(--cyclopedia-line); }
  .cyclopedia-owned > .cyclopedia-owned-none > * { opacity: 0.4; }
  .cyclopedia-owned > .cyclopedia-owned-none { color: #A9B0BC; }
  .cyclopedia-tags { display: flex; flex-wrap: wrap; gap: 3px; }
  .cyclopedia-tag { padding: 0 5px; }
  .cyclopedia-creature-top { display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: 8px; align-items: center; }
  .cyclopedia-creature-art { display: flex; align-items: center; justify-content: center; min-height: 72px; }
  .cyclopedia-creature-ability-icon { display: flex; align-items: center; justify-content: center; width: 52px; height: 52px; box-sizing: border-box; }
  .cyclopedia-creature-ability-icon > img[alt="Ability Icon"] { width: 48px; height: 48px; }
  .cyclopedia-creature-stats { display: flex; flex-direction: column; gap: 5px; }
  .cyclopedia-creature-stat { display: grid; grid-template-columns: 14px minmax(0, 1fr) auto; gap: 0 4px; align-items: center; line-height: 16px; }
  .cyclopedia-creature-stat > img { width: auto; height: auto; max-height: 16px; justify-self: center; }
  .cyclopedia-creature-stat > span { white-space: nowrap; }
  .cyclopedia-creature-stat > :last-child { text-align: right; }
  .cyclopedia-creature-bar { height: 5px; box-sizing: border-box; overflow: hidden; background: #000; }
  .cyclopedia-creature-bar > div { height: 100%; }
  .cyclopedia-creature-ability { line-height: 1.3; overflow-wrap: anywhere; }
  .cyclopedia-creature-levels { padding: 0 2px 2px; }
  .cyclopedia-panel-note > .cyclopedia-title-toggle { min-width: 28px; }
  .cyclopedia-slider { display: grid; grid-template-columns: 40px minmax(0, 1fr) 34px; gap: 6px; align-items: center; min-height: 20px; }
  .cyclopedia-slider > :last-child { text-align: right; }
  .cyclopedia-slider > input { width: 100%; height: 18px; margin: 0; background: none; cursor: pointer; appearance: none; -webkit-appearance: none; }
  .cyclopedia-slider > input::-webkit-slider-runnable-track { height: 7px; background: #000; border: 1px solid; border-color: #171717 #767676 #767676 #171717; }
  .cyclopedia-slider > input::-moz-range-track { height: 5px; background: #000; border: 1px solid; border-color: #171717 #767676 #767676 #171717; }
  .cyclopedia-slider > input::-webkit-slider-thumb { -webkit-appearance: none; width: 10px; height: 17px; margin-top: -6px; background: #47494d; border: 1px solid; border-color: #767676 #171717 #171717 #767676; border-radius: 0; }
  .cyclopedia-slider > input::-moz-range-thumb { width: 8px; height: 15px; background: #47494d; border: 1px solid; border-color: #767676 #171717 #171717 #767676; border-radius: 0; }
  .cyclopedia-slider > input:hover::-webkit-slider-thumb { background: #5b5e62; }
  /* Fingers need more room than a mouse */
  @media (pointer: coarse) {
    .cyclopedia-slider, .cyclopedia-tag, .cyclopedia-title-toggle, .cyclopedia-link, .cyclopedia-map-row, .cyclopedia-panel-note > button, .cyclopedia-run-button { min-height: 28px; }
    .cyclopedia-run { --cyclopedia-run-button: 28px; }
  }
  .cyclopedia-king-outfit { position: relative; width: 32px; height: 32px; margin: 0 auto 4px; }
  .cyclopedia-king-outfit:empty { display: none; }
  @container (max-width: 600px) {
    .cyclopedia-map-page > .cyclopedia-map-columns { grid-template-columns: minmax(0, 1fr); height: auto; }
    .cyclopedia-map-body { flex: 0 0 auto; overflow: visible; }
    .cyclopedia-run-rows { height: auto; overflow: visible; }
    .cyclopedia-run-rows:not(.cyclopedia-run-all) > .cyclopedia-run:nth-child(n+6) { display: none; }
    .cyclopedia-run-rows:not(.cyclopedia-run-all) > .cyclopedia-run:nth-child(5) { border-bottom: 1px solid var(--cyclopedia-line); }
    .cyclopedia-run-more:not([hidden]) { display: block; width: 100%; margin-top: 4px; }
  }
  @container (max-width: 440px) {
    .cyclopedia-grid > .cyclopedia-panel-2, .cyclopedia-grid > .cyclopedia-panel-3 { grid-column: 1 / -1; }
    .cyclopedia-map-card { flex-wrap: wrap; }
    .cyclopedia-map-card-values { flex: 1 0 100%; grid-template-columns: 28px repeat(4, minmax(0, 1fr)); }
  }
  .cyclopedia-title-row > .ba-panel-tabs { flex: 0 0 auto; }
  .cyclopedia-tabs { container-type: inline-size; margin: 0 0 2px; }
  .cyclopedia-tabs .ba-panel-tab[data-tab="home"], .cyclopedia-tabs .ba-panel-tab[data-tab="wiki"] { flex: 0 0 30px; min-width: 0; padding: 0; }
  @container (max-width: 460px) {
    .cyclopedia-tabs .ba-panel-tab { padding-left: 2px; padding-right: 2px; letter-spacing: 0; }
    .cyclopedia-tabs .ba-panel-tab[data-tab="home"], .cyclopedia-tabs .ba-panel-tab[data-tab="wiki"] { flex-basis: 24px; }
  }
  /* The pixel font has no smaller size, so the narrowest phones get a plain one. */
  @container (max-width: 304px) {
    .cyclopedia-tabs .ba-panel-tab { font: 10px Tahoma, Arial, sans-serif; padding-left: 0; padding-right: 0; }
  }`;
function injectCyclopediaNativeStyles() { injectCyclopediaStyle('cyclopedia-native-css', CYCLOPEDIA_NATIVE_CSS); }

/**
 * Gives every scroller in the Cyclopedia the game's scrollbar (dark framed track, pixel handle, no arrows), so a list only
 * needs `overflow: auto`. Never set `scrollbar-width` / `scrollbar-color` on one: that turns this styling off.
 * Skipped: scrollers that hide their own bar and draw one (createScrollContainer, BAPanelStyle.scrollArea).
 * Firefox cannot style scrollbars with images and gets a thin dark one.
 */
function injectCyclopediaScrollbarStyles() {
  const scroller = '.cyclopedia-modal-root :not([data-bestiary-scroll-root], [data-radix-scroll-area-viewport], .ba-scroll-viewport, .hide-scrollbar)';
  const url = (name) => `url("${window.BAAssets.url(name)}")`;
  injectCyclopediaStyle('cyclopedia-scrollbar-css', `
    @supports selector(::-webkit-scrollbar) {
      ${scroller} { scrollbar-width: auto; scrollbar-color: auto; }
      ${scroller}::-webkit-scrollbar { width: 12px; height: 12px; background: transparent; }
      ${scroller}::-webkit-scrollbar-button { display: none; }
      ${scroller}::-webkit-scrollbar-corner { background: transparent; }
      ${scroller}::-webkit-scrollbar-track {
        background: ${url('background-dark')}; border: 1px solid transparent; border-image: ${url('1-frame')} 1 / 1px / 0 repeat;
        image-rendering: pixelated;
      }
      ${scroller}::-webkit-scrollbar-thumb { border: 0 solid transparent; image-rendering: pixelated; }
      ${scroller}::-webkit-scrollbar-thumb:vertical {
        min-height: 30px; border-image: ${url('scrollbar-handle-vertical')} 5 6 6 6 / 5px 6px 6px 6px / 0;
      }
      ${scroller}::-webkit-scrollbar-thumb:horizontal {
        min-width: 30px; border-image: ${url('scrollbar-handle-horizontal')} 6 5 6 6 / 6px 5px 6px 6px / 0;
      }
    }
    @supports not selector(::-webkit-scrollbar) {
      ${scroller} { scrollbar-width: thin; scrollbar-color: #585858 #1a1a1a; }
    }`);
}

// =======================
// --- UI Creation Functions ---
// =======================

// Helper function to check if a map is a raid (uses maps-database comprehensive check)
function isMapRaid(mapId) {
  const classify = globalThis.mapsDatabase?.isMapRaidComprehensive;
  if (typeof classify === 'function') return classify(mapId);
  return false;
}

// Helper function to check if a map is a dynamic event.
// Uses mapsDatabase as the single source of truth for event classification.
function isDynamicEventMap(mapId) {
  try {
    const classify = globalThis.mapsDatabase?.isDynamicEventMap;
    if (typeof classify === 'function') {
      return classify(mapId);
    }
  } catch (error) {
    console.warn('[Cyclopedia] Error checking dynamic event map:', error);
  }
  return false;
}

/** Status (colour) and icons in front of the label of one list row. */
function getCyclopediaListItemLook(type, name, id, ownedRooms) {
  const icon = (src, title) => ({ src, title });
  if (type === 'creature') {
    if (isCyclopediaCreatureUnobtainable(name)) return { status: null, icons: [] };
    const status = getCreatureDisplayStatus(name);
    const tierIcon = status.shinyTier ? icon(CYCLOPEDIA_ASSETS.starTierShiny, ui('listIcons.perfectShiny'))
      : status.hundoTier ? icon(CYCLOPEDIA_ASSETS.starTierHundo, ui('listIcons.perfect'))
      : status.awakened ? icon(CYCLOPEDIA_ASSETS.starTierAwaken, ui('listIcons.awakened')) : null;
    return { status, icons: [status.shiny && icon(CYCLOPEDIA_ASSETS.shinyStar, ui('listIcons.shiny')), tierIcon].filter(Boolean) };
  }
  if (type === 'equipment') {
    const flags = getEquipmentCollectionFlags(name);
    return { status: { owned: !!flags?.has('owned'), perfect: !!flags?.has('complete') }, icons: [] };
  }
  if (type === 'map') {
    const mapIcon = isDynamicEventMap(id) ? icon(CYCLOPEDIA_ASSETS.eventMini, ui('listIcons.eventMap'))
      : isMapRaid(id) ? icon(CYCLOPEDIA_ASSETS.raid, api.i18n.t('common.raidMap')) : null;
    return { status: { owned: ownedRooms[id] !== undefined }, icons: mapIcon ? [mapIcon] : [] };
  }
  if (type === 'region') {
    return { status: { owned: !!findCyclopediaRegionById(id)?.rooms?.some((room) => ownedRooms[room.id] !== undefined) }, icons: [] };
  }
  return { status: null, icons: [] };
}

/**
 * Titled, scrolling list. A click marks the row and calls `onSelect(name)`; `selected` is the row marked at first.
 * `title` and the names of a 'plain' list are internal English names: they show as getCyclopediaListText gives them.
 * @param {'creature'|'equipment'|'map'|'region'|'plain'} [options.type] - what the row colours and icons are about
 * @param {string[]} [options.ids] - the map or region id of each item
 * @param {HTMLElement} [options.selectionRoot] - element whose lists share one mark (default: this box)
 */
function createBox({ title, items, type = 'plain', ids = [], selected = null, selectionRoot = null, onSelect }) {
  const box = document.createElement('div');
  box.style.cssText = 'display: flex; flex-direction: column; margin: 0; padding: 0; min-height: 0; height: 100%;';
  const titleEl = createCyclopediaWidgetTitle(getCyclopediaListText(title), { width: '100%' });
  box.dataset.cyclopediaBox = title; // cyclopediaFindBoxByTitle
  box.appendChild(titleEl);

  const list = api.ui.components.createScrollContainer({ height: '100%', padding: false, content: null });
  Object.assign(list.element.style, { flex: '1 1 0', minHeight: '0', overflowY: 'scroll' });
  const ownedRooms = globalThis.state?.player?.getSnapshot()?.context?.rooms ?? {};

  items.forEach((name, index) => {
    const { status, icons } = getCyclopediaListItemLook(type, name, ids[index], ownedRooms);
    const item = document.createElement('button');
    item.type = 'button';
    item.className = `cyclopedia-list-item focus-style-visible ${FONT_CONSTANTS.SIZES.SMALL}`;
    Object.assign(item.style, resolveCyclopediaListItemColors(status));
    if (status && !status.owned) item.dataset.unowned = '';
    item.dataset.cyclopediaItem = name; // VIP List and Guilds open the leaderboards by this
    const label = createCyclopediaText(type === 'plain' ? getCyclopediaListText(name) : name);
    label.dataset.baseLabel = name; // what searches, sorting and navigation compare
    const row = document.createElement('div');
    row.append(...icons.map(({ src, title: hint }) => {
      const img = document.createElement('img');
      img.src = src;
      img.alt = img.title = hint;
      return img;
    }), label);
    item.appendChild(row);
    item.classList.toggle('cyclopedia-selected', name === selected);
    item.addEventListener('click', () => {
      (selectionRoot ?? box).querySelectorAll('.cyclopedia-selected').forEach((el) => el.classList.remove('cyclopedia-selected'));
      item.classList.add('cyclopedia-selected');
      onSelect(name);
    });
    list.contentContainer.appendChild(item);
  });

  box.appendChild(list.element);
  return box;
}

/** Adds the button to the game's top navigation, or shows it again after the mod was disabled. Waits up to 10 s for the bar. */
function addCyclopediaHeaderButton(retriesLeft = 20) {
  const headerUl = document.querySelector('header ul.pixel-font-16.flex.items-center');
  if (!headerUl) {
    if (retriesLeft > 0) TimerManager.add(setTimeout(() => addCyclopediaHeaderButton(retriesLeft - 1), 500));
    return;
  }
  let li = headerUl.querySelector('li[data-cyclopedia-nav]');
  if (!li) {
    li = document.createElement('li');
    li.className = 'hover:text-whiteExp';
    li.dataset.cyclopediaNav = '';
    const button = document.createElement('button');
    button.textContent = 'Cyclopedia';
    li.appendChild(button);
    // Always append at the end of the nav <ul>. Never splice between the
    // game's own <li>s: the header is React-rendered, and a foreign node
    // mid-list can desync React's insert anchors on its next commit ->
    // "Node.insertBefore" client-side crash. See .claude/CLAUDE.md.
    headerUl.appendChild(li);
  }
  li.style.display = '';
  li.firstElementChild.className = 'cyclopedia-header-btn'; // other mods read this class as "Cyclopedia is on"
  li.firstElementChild.onclick = () => openCyclopediaModal();
}

/** Never removes the item from the React-rendered nav <ul> (see .claude/CLAUDE.md): it is hidden. */
function hideCyclopediaHeaderButton() {
  const li = document.querySelector('header li[data-cyclopedia-nav]');
  if (!li) return;
  li.style.display = 'none';
  li.firstElementChild.className = '';
}

function findOpenBetterBestiaryModal() {
  return document.querySelector('[role="dialog"][data-state="open"][data-better-bestiary-enhanced]');
}

const CYCLOPEDIA_MENU_CSS = `.cyclopedia-menu-item:hover { background-color: rgb(88 88 88); color: rgb(244 244 244); }`;

/** Adds "Cyclopedia" to a creature's or an equipment's context menu. Returns whether the menu has the item. */
function injectCyclopediaButton(menuElem) {
  if (menuElem.querySelector('.cyclopedia-menu-item')) return true;
  const target = getItemNameFromMenu(menuElem);
  if (!target) return false;
  // Over another window the item is left out, except for a creature in Better Bestiary, which closes for it.
  if (isBodyScrollLocked() && !(target.type === 'monster' && findOpenBetterBestiaryModal())) return false;

  const item = document.createElement('div');
  item.className = 'cyclopedia-menu-item dropdown-menu-item relative flex cursor-default select-none items-center gap-2 outline-none text-whiteHighlight';
  item.setAttribute('role', 'menuitem');
  item.setAttribute('tabindex', '-1');
  item.setAttribute('data-orientation', 'vertical');
  item.setAttribute('data-radix-collection-item', '');
  item.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-book-open"><path d="M2 19V6a2 2 0 0 1 2-2h7"></path><path d="M22 19V6a2 2 0 0 0-2-2h-7"></path><path d="M2 19a2 2 0 0 0 2 2h7"></path><path d="M22 19a2 2 0 0 1-2 2h-7"></path></svg>Cyclopedia`;
  item.addEventListener('click', (e) => {
    e.stopPropagation();
    TimerManager.add(setTimeout(() => {
      dispatchEscapePress();
      TimerManager.add(setTimeout(() => {
        openCyclopediaModal(target.type === 'monster' ? { creature: target.name } : { equipment: target.name });
      }, 10));
    }, 10));
  });
  const separator = menuElem.querySelector('.separator');
  if (separator) separator.before(item);
  else menuElem.appendChild(item);
  return true;
}

// =======================
// --- Context Menu & Modal Entry ---
// =======================
let contextMenuObserver = null;

function startContextMenuObserver() {
  if (contextMenuObserver) return;
  injectCyclopediaStyle('cyclopedia-menu-css', CYCLOPEDIA_MENU_CSS);
  const wrapperSelector = 'div[data-radix-popper-content-wrapper]';
  contextMenuObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node.nodeType !== 1) continue;
        const menu = (node.matches(wrapperSelector) ? node : node.querySelector(wrapperSelector))?.querySelector('[role="menu"]');
        if (!menu) continue;
        // The game may fill the menu a moment after adding it
        TimerManager.add(setTimeout(() => {
          if (!injectCyclopediaButton(menu)) TimerManager.add(setTimeout(() => injectCyclopediaButton(menu), 75));
        }, 10));
      }
    }
  });
  contextMenuObserver.observe(document.body, { childList: true, subtree: true, ignoreBoardChurn: true });
}

function stopContextMenuObserver() {
  contextMenuObserver?.disconnect();
  contextMenuObserver = null;
}

// =======================
// 8. Layout Utilities & Modal Shell
// =======================

let activeCyclopediaModal = null;
let lastModalCall = 0;

function getCyclopediaModalDimensions() {
  // Phones: tighter margin so the modal gets the width (320-400px screens).
  const pad = (window.innerWidth < 600 ? 8 : LAYOUT_CONSTANTS.MODAL_VIEWPORT_PADDING) * 2;
  return {
    width: Math.max(
      LAYOUT_CONSTANTS.MODAL_MIN_WIDTH,
      Math.min(LAYOUT_CONSTANTS.MODAL_WIDTH, window.innerWidth - pad)
    ),
    height: Math.max(
      LAYOUT_CONSTANTS.MODAL_MIN_HEIGHT,
      Math.min(LAYOUT_CONSTANTS.MODAL_HEIGHT, window.innerHeight - pad)
    )
  };
}

const CYCLOPEDIA_STACKABLE_COL_PROPS = [
  'display', 'flex', 'flexDirection', 'flexGrow', 'flexShrink', 'flexBasis',
  'width', 'minWidth', 'maxWidth', 'height', 'minHeight', 'maxHeight',
  'overflow', 'overflowX', 'overflowY'
];

const CYCLOPEDIA_RELAX_SCROLL_PROPS = ['overflowY', 'overflowX', 'flex', 'height', 'maxHeight', 'minHeight'];

function snapshotElementLayoutStyles(el) {
  const snapshot = {};
  CYCLOPEDIA_STACKABLE_COL_PROPS.forEach((prop) => {
    snapshot[prop] = el.style[prop] || '';
  });
  return snapshot;
}

function applyElementLayoutStyles(el, snapshot) {
  Object.assign(el.style, snapshot);
}

function setCyclopediaInnerScrollRelaxed(els, relaxed) {
  const elements = (typeof els === 'function' ? els() : els).filter(Boolean);
  elements.forEach((el) => {
    if (relaxed) {
      if (el.dataset.cyclopediaRelaxed !== '1') {
        CYCLOPEDIA_RELAX_SCROLL_PROPS.forEach((prop) => {
          el.dataset[`cyclopediaRow${prop}`] = el.style[prop] || '';
        });
        el.dataset.cyclopediaRelaxed = '1';
      }
      el.style.overflowY = 'visible';
      el.style.overflowX = 'auto';
      el.style.flex = '0 0 auto';
      el.style.height = 'auto';
      el.style.maxHeight = 'none';
      el.style.minHeight = el.dataset.cyclopediaRelaxedMinHeight || '0';
    } else if (el.dataset.cyclopediaRelaxed === '1') {
      CYCLOPEDIA_RELAX_SCROLL_PROPS.forEach((prop) => {
        const saved = el.dataset[`cyclopediaRow${prop}`];
        if (saved != null) el.style[prop] = saved;
        delete el.dataset[`cyclopediaRow${prop}`];
      });
      delete el.dataset.cyclopediaRelaxed;
    }
  });
}

function shouldRelaxStackedFlexChild(el) {
  const flex = el.style.flex || '';
  if (!flex) return false;
  if (flex.includes('%')) return true;
  return /(^|\s)1\s+1\s+/.test(flex) || flex === '1' || flex.startsWith('1 ');
}

function relaxStackedColumnChildren(parent, relaxed) {
  if (!parent) return;
  Array.from(parent.children).forEach((child) => {
    if (shouldRelaxStackedFlexChild(child)) {
      setCyclopediaInnerScrollRelaxed([child], relaxed);
    }
  });
}

function setupCyclopediaStackableColumnsLayout({ container, columns, stackThreshold, relaxScroll = [], afterApply }) {
  if (!container || !columns?.length) return;

  const rowSnapshots = columns.map((col) => snapshotElementLayoutStyles(col.el));
  let stacked = null;

  const apply = () => {
    const width = container.clientWidth;
    if (!width) return;

    const shouldStack = width < stackThreshold;
    const modeChanged = shouldStack !== stacked;

    if (shouldStack) {
      if (modeChanged) {
        container.style.flexDirection = 'column';
        container.style.alignItems = 'stretch';
        container.style.overflowY = 'auto';
        container.style.overflowX = 'hidden';
      }

      const stackedColStyle = {
        flex: '0 0 auto',
        width: '100%',
        minWidth: '0',
        maxWidth: '100%',
        height: 'auto',
        minHeight: '0',
        maxHeight: 'none',
        overflowY: 'visible',
        overflowX: 'hidden'
      };

      columns.forEach((col) => Object.assign(col.el.style, stackedColStyle));

      columns.forEach((col) => { if (!col.keepChildren) relaxStackedColumnChildren(col.el, true); });
      setCyclopediaInnerScrollRelaxed(relaxScroll, true);
      stacked = true;
    } else if (modeChanged) {
      container.style.flexDirection = 'row';
      container.style.overflowY = 'hidden';
      container.style.overflowX = 'hidden';
      columns.forEach((col, index) => {
        applyElementLayoutStyles(col.el, rowSnapshots[index]);
      });
      columns.forEach((col) => { if (!col.keepChildren) relaxStackedColumnChildren(col.el, false); });
      setCyclopediaInnerScrollRelaxed(relaxScroll, false);
      stacked = false;
    }

    afterApply?.();
  };

  apply();

  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => apply());
    observer.observe(container);
    registerModalObserver(observer);
    // Lets a caller that rebuilds `columns` (Home tab re-render) drop this layout first.
    apply.disconnect = () => observer.disconnect();
  } else {
    registerModalHandler(window, 'resize', apply);
  }

  return apply;
}

/**
 * Phone layout for the tab shell: below PHONE_SHELL_MAX_WIDTH the fixed 200px list column would leave
 * the detail column unusably narrow, so the list stacks on top (capped height) and the detail fills the rest.
 */
const PHONE_SHELL_MAX_WIDTH = 560;
const PHONE_SHELL_LIST_HEIGHT = '40%';
// Floor for the stacked list column so Creatures/Equipment/Maps/Regions lists stay browsable on short phones.
const PHONE_SHELL_LIST_MIN_HEIGHT = '260px';

function setupCyclopediaPhoneShellLayout(root, leftCol, rightCol, { onPhoneChange } = {}) {
  if (typeof ResizeObserver === 'undefined') return;
  // Taken on the way into the phone layout, not here: tabs still style the columns after this call.
  let leftSnapshot = null;
  let rightSnapshot = null;
  let phone = null;

  const apply = () => {
    const width = root.clientWidth;
    if (!width) return;
    const isPhone = width < PHONE_SHELL_MAX_WIDTH;
    // Short (landscape) phones: a 260px list floor would leave no room for the detail pane.
    if (isPhone && phone) leftCol.style.minHeight = root.clientHeight < 420 ? '120px' : PHONE_SHELL_LIST_MIN_HEIGHT;
    if (isPhone === phone) return;
    phone = isPhone;

    if (isPhone) {
      leftSnapshot = snapshotElementLayoutStyles(leftCol);
      rightSnapshot = snapshotElementLayoutStyles(rightCol);
      root.style.flexDirection = 'column';
      Object.assign(leftCol.style, {
        // Fixed share, not auto: the list boxes size by flex share of the column height and collapse otherwise.
        flex: `0 0 ${PHONE_SHELL_LIST_HEIGHT}`,
        width: '100%',
        minWidth: '0',
        maxWidth: '100%',
        height: PHONE_SHELL_LIST_HEIGHT,
        minHeight: root.clientHeight < 420 ? '120px' : PHONE_SHELL_LIST_MIN_HEIGHT
      });
      Object.assign(rightCol.style, {
        flex: '1 1 0',
        width: '100%',
        minWidth: '0',
        maxWidth: '100%',
        height: 'auto',
        minHeight: '0'
      });
    } else {
      root.style.flexDirection = 'row';
      if (leftSnapshot) {
        applyElementLayoutStyles(leftCol, leftSnapshot);
        applyElementLayoutStyles(rightCol, rightSnapshot);
      }
    }
    onPhoneChange?.(isPhone);
  };

  const observer = new ResizeObserver(apply);
  observer.observe(root);
  registerModalObserver(observer);
}

/**
 * Standard Cyclopedia tab layout: left list column + right detail column(s).
 * @param {object} options
 * @param {(isPhone: boolean) => void} [options.onPhoneChange] - the layout switched to or from the stacked phone one
 */
function createCyclopediaTabShell({ onPhoneChange } = {}) {
  const root = document.createElement('div');
  Object.assign(root.style, CYCLOPEDIA_TAB_LAYOUT.container);

  const leftCol = document.createElement('div');
  leftCol.className = CYCLOPEDIA_COL_CLASS;
  Object.assign(leftCol.style, CYCLOPEDIA_TAB_LAYOUT.leftCol);

  const rightCol = document.createElement('div');
  rightCol.className = CYCLOPEDIA_COL_CLASS;
  Object.assign(rightCol.style, CYCLOPEDIA_TAB_LAYOUT.rightCol);

  root.appendChild(leftCol);
  root.appendChild(rightCol);

  setupCyclopediaPhoneShellLayout(root, leftCol, rightCol, { onPhoneChange });

  return { root, leftCol, rightCol };
}

function applyCyclopediaModalLayout(dialog, contentRoot) {
  const { width, height } = getCyclopediaModalDimensions();
  dialog.style.width = `${width}px`;
  dialog.style.minWidth = '0';
  dialog.style.maxWidth = `${width}px`;
  dialog.style.height = `${height}px`;
  dialog.style.minHeight = '0';
  dialog.style.maxHeight = `${height}px`;
  dialog.style.boxSizing = 'border-box';
  dialog.classList.remove('max-w-[300px]', 'w-full');
  dialog.setAttribute('data-cyclopedia-dialog', '1');

  const innerWrapper = dialog.querySelector(':scope > div') || dialog.firstElementChild;
  if (innerWrapper) {
    Object.assign(innerWrapper.style, {
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      minHeight: '0',
      flex: '1 1 0'
    });
  }

  const contentElem = dialog.querySelector('.widget-bottom');
  if (contentElem) {
    Object.assign(contentElem.style, {
      flex: '1 1 auto',
      minHeight: '0',
      height: '100%',
      overflowY: 'hidden',
      overflowX: 'hidden',
      display: 'flex',
      flexDirection: 'column'
    });
  }

  if (contentRoot) {
    Object.assign(contentRoot.style, {
      flex: '1 1 auto',
      minHeight: '0',
      height: '100%',
      maxHeight: 'none',
      width: '100%',
      boxSizing: 'border-box',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column'
    });
  }

  const mainPanel = dialog.querySelector('.cyclopedia-main-panel');
  if (mainPanel) {
    Object.assign(mainPanel.style, {
      flex: '1 1 0',
      minHeight: '0',
      height: 'auto',
      maxHeight: 'none',
      overflow: 'hidden'
    });
  }
}

/** Set when opening on Home tab; cleared after start-page search input is focused or modal closes. */
let cyclopediaPendingHomeSearchFocus = false;

function isBodyScrollLocked() {
  const raw = document.body.getAttribute('data-scroll-locked');
  return raw != null && raw !== '' && raw >= '2';
}

function isBetterBestiaryOpen() {
  return typeof window.BetterBestiary?.isOpen === 'function' ? window.BetterBestiary.isOpen() : !!findOpenBetterBestiaryModal();
}

function dispatchEscapePress() {
  const init = { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true };
  document.dispatchEvent(new KeyboardEvent('keydown', init));
  document.dispatchEvent(new KeyboardEvent('keyup', init));
}

function waitForDialogsCleared(maxMs = 2500) {
  return new Promise((resolve) => {
    const start = Date.now();
    const check = () => {
      const bestiaryGone = !findOpenBetterBestiaryModal() && !isBetterBestiaryOpen();
      if ((bestiaryGone && !isBodyScrollLocked()) || Date.now() - start > maxMs) {
        resolve();
        return;
      }
      requestAnimationFrame(check);
    };
    check();
  });
}

function simulateEscapePresses(count = 3, intervalMs = 100) {
  return new Promise((resolve) => {
    let presses = 0;
    const press = () => {
      dispatchEscapePress();
      presses += 1;
      if (presses >= count) {
        waitForDialogsCleared().then(resolve);
        return;
      }
      setTimeout(press, intervalMs);
    };
    press();
  });
}

function closeDialogsForCyclopedia() {
  window.BetterBestiary?.prepareClose?.();
  return simulateEscapePresses(3, 100);
}

function cyclopediaFindBoxByTitle(tabRoot, titleText) {
  if (!tabRoot) return null;
  return tabRoot.querySelector(`[data-cyclopedia-box="${CSS.escape(titleText)}"]`);
}

/** Scrolls the list of `item` (only that list, not the page) so the row is in view. */
function cyclopediaScrollListTo(item) {
  const view = item.closest('[data-radix-scroll-area-viewport]');
  if (!view?.clientHeight) return;
  const row = item.getBoundingClientRect();
  const { top, bottom } = view.getBoundingClientRect();
  if (row.top < top || row.bottom > bottom) view.scrollTop += (row.top + row.bottom - top - bottom) / 2;
}

/** Clicks the list row named `desiredText`, else the first one containing it, and brings it into view. */
function cyclopediaClickListItem(root, desiredText) {
  const want = cyclopediaNormalizeSearchText(desiredText);
  if (!want || !root) return false;
  const rows = [...root.querySelectorAll('.cyclopedia-list-item')].map((item) => {
    const label = item.querySelector('span');
    // baseLabel: the internal name, without the "80% " that a sort mode puts in front
    return { item, text: cyclopediaNormalizeSearchText(label.dataset.baseLabel || label.textContent) };
  });
  const item = (rows.find(({ text }) => text === want) ?? rows.find(({ text }) => text.includes(want)))?.item;
  if (!item) return false;
  item.click();
  const searchInput = item.style.display === 'none' ? root.querySelector('.cyclopedia-list-search input') : null;
  if (searchInput) {
    // The list's own search hides the row: clear it, and scroll once the debounced filter has run
    searchInput.value = '';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    TimerManager.add(setTimeout(() => cyclopediaScrollListTo(item), CYCLOPEDIA_LIST_SEARCH_DEBOUNCE_MS + 50));
  } else {
    cyclopediaScrollListTo(item);
  }
  return true;
}

function cyclopediaNavigateFromHome(target, { setActiveTab, tabPages }) {
  if (!target || typeof target !== 'object') return false;

  try {
    if (target.type === 'creature') {
      const name = resolveCanonicalCreatureName(target.name);
      if (!isCyclopediaGazerCreatureName(name)) {
        setActiveTab(1);
        return cyclopediaClickListItem(tabPages[1], name);
      }
      setActiveTab(3);
      const ok = cyclopediaClickListItem(cyclopediaFindBoxByTitle(tabPages[3], 'Categories') || tabPages[3], CYCLOPEDIA_GAZERS_CATEGORY);
      window.cyclopediaSelectVariant?.(name);
      return ok;
    }

    if (target.type === 'equipment') {
      setActiveTab(2);
      return cyclopediaClickListItem(tabPages[2], target.name);
    }

    if (target.type === 'inventoryCategory') {
      setActiveTab(3);
      const inventoryTab = tabPages[3];
      const topBox = cyclopediaFindBoxByTitle(inventoryTab, 'Categories');
      return cyclopediaClickListItem(topBox || inventoryTab, target.categoryName);
    }

    if (target.type === 'inventoryItem') {
      setActiveTab(3);
      const inventoryTab = tabPages[3];
      const topBox = cyclopediaFindBoxByTitle(inventoryTab, 'Categories');
      const catalogLabel =
        target.catalogLabel ||
        cyclopediaGetInventoryCatalogLabelForItemKey(target.itemKey) ||
        target.itemDisplayName;

      const ok = cyclopediaClickListItem(topBox || inventoryTab, target.categoryName);
      const clickItemTimeout = setTimeout(() => {
        const bottomBox = cyclopediaFindBoxByTitle(inventoryTab, target.categoryName) || inventoryTab;
        cyclopediaClickListItem(bottomBox, catalogLabel);
        if (target.itemKey) {
          const selectVariantTimeout = setTimeout(() => {
            if (typeof window.cyclopediaSelectVariant === 'function') {
              window.cyclopediaSelectVariant(target.itemKey);
            }
          }, 100);
          TimerManager.add(selectVariantTimeout);
        }
      }, 0);
      TimerManager.add(clickItemTimeout);
      return ok;
    }

    if (target.type === 'region') {
      setActiveTab(4);
      const mapsTab = tabPages[4];
      const regionsBox = cyclopediaFindBoxByTitle(mapsTab, 'Regions');
      return cyclopediaClickListItem(regionsBox || mapsTab, target.regionName);
    }

    if (target.type === 'map') {
      setActiveTab(4);
      const mapsTab = tabPages[4];
      const regionsBox = cyclopediaFindBoxByTitle(mapsTab, 'Regions');
      const ok = cyclopediaClickListItem(regionsBox || mapsTab, target.regionName);
      const clickMapTimeout = setTimeout(() => {
        const mapsBox = cyclopediaFindBoxByTitle(mapsTab, 'Maps') || mapsTab;
        cyclopediaClickListItem(mapsBox, target.mapName);
      }, 50);
      TimerManager.add(clickMapTimeout);
      return ok;
    }
  } catch (error) {
    console.warn('[Cyclopedia] HomeSearch: navigation failed:', error);
  }

  return false;
}


// =======================

function createStartPageManager() {
  const HTML_TEMPLATES = {
    loading: () => renderCyclopediaProfileLoadingHtml(),
    error: (message) => renderCyclopediaProfileErrorHtml(message, { showRetry: true })
  };

  const ERROR_MESSAGES = {
    'AbortError': () => ui('errorAbort'),
    'Request timed out': () => ui('errorAbort'),
    'Player name not available': () => ui('errorPlayerName'),
    'HTTP': () => ui('errorHttp')
  };

  class StartPageManager {
    constructor() {
      this.container = this.createContainer();
      this.timerElements = {};
    }

    createContainer() {
      const container = document.createElement('div');
      Object.assign(container.style, CYCLOPEDIA_TAB_LAYOUT.container);
      return container;
    }

    applyContainerLayout(extraStyles = {}) {
      const preservedDisplay = this.container.style.display;
      Object.assign(this.container.style, CYCLOPEDIA_TAB_LAYOUT.container, extraStyles);
      if (preservedDisplay === 'none') {
        this.container.style.display = 'none';
      }
    }

    showLoading() {
      this.applyContainerLayout({
        alignItems: 'stretch',
        justifyContent: 'center'
      });
      this.container.innerHTML = HTML_TEMPLATES.loading();
    }

    async fetchProfileData(playerName) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), START_PAGE_CONFIG.API_TIMEOUT);
        TimerManager.add(timeoutId);
        onCyclopediaClose(() => controller.abort());

        try {
          return await CyclopediaApi.fetchProfile(playerName, { signal: controller.signal });
        } catch (fetchError) {
          if (fetchError.name === 'AbortError') {
            throw new Error('Request timed out. Please check your internet connection and try again.');
          }
          throw fetchError;
        } finally {
          TimerManager.remove(timeoutId);
        }
    }

    getErrorMessage(error) {
      if (isRateLimitError(error)) return ui('tooManyRequests');
      for (const [key, getMessage] of Object.entries(ERROR_MESSAGES)) {
        if (error.name === key || error.message.includes(key)) return getMessage();
      }
      return ui('errorUnexpected');
    }

    showError(message, retryFunction) {
      cyclopediaPendingHomeSearchFocus = false;
      this.container.innerHTML = HTML_TEMPLATES.error(message);
      const retryButton = this.container.querySelector('#retry-profile-load');
      if (retryButton && retryFunction) retryButton.addEventListener('click', retryFunction);
    }

    async initialize() {
      try {
        this.container.classList.add(...CYCLOPEDIA_COL_CLASS.split(' '));
        this.showLoading();
        
        const playerState = globalThis.state?.player?.getSnapshot?.()?.context;
        if (!playerState?.name) throw new Error('Player name not available. Please ensure you are logged into the game.');
        
        const data = await this.fetchProfileData(playerState.name);
        const profileData = CyclopediaApi.parseProfileResponse(data);
        cyclopediaState.profileSeason = getLatestProfileSeason(profileData);
        
        this.renderLayout(profileData);
        this.setupTimers();
      } catch (error) {
        // Closing the window cancels the request; that is not a failure
        if (this.container.isConnected) logCyclopediaLoadError('your profile', error);
        this.showError(this.getErrorMessage(error), () => this.initialize());
      }
    }

    renderLayout(profileData) {
        cyclopediaState.lastStartupProfileData = unwrapProfilePageJson(profileData);
        refreshLeaderboardCacheYourRoomsForSeason();

        this.applyContainerLayout();
        this.container.innerHTML = '';

        const leftCol = document.createElement('div');
        leftCol.className = CYCLOPEDIA_COL_CLASS;
        Object.assign(leftCol.style, CYCLOPEDIA_TAB_LAYOUT.startPageLeftCol);
        leftCol.appendChild(renderCyclopediaProfileColumn(profileData));

        const rightCol = document.createElement('div');
        rightCol.className = CYCLOPEDIA_COL_CLASS;
        Object.assign(rightCol.style, CYCLOPEDIA_TAB_LAYOUT.startPageRightCol);
        rightCol.appendChild(renderCyclopediaSearchColumn());

        this.container.appendChild(leftCol);
        this.container.appendChild(rightCol);

        // Profile above search once the two columns no longer fit side by side (phone).
        this._stackLayout?.disconnect?.();
        this._stackLayout = setupCyclopediaStackableColumnsLayout({
          container: this.container,
          stackThreshold: parseInt(START_PAGE_CONFIG.PROFILE_COLUMN_MIN_WIDTH, 10) + parseInt(START_PAGE_CONFIG.SEARCH_COLUMN_MIN_WIDTH, 10),
          columns: [{ el: leftCol }, { el: rightCol, keepChildren: true }],
          // Profile: let wrapper + scroll area take their natural height (they are flex/percent sized and
          // would collapse to the footer link). The page container scrolls instead.
          relaxScroll: () => {
            const wrapper = leftCol.firstElementChild;
            return [wrapper, wrapper?.firstElementChild, wrapper?.querySelector('.cyclopedia-stats')];
          },
          // Search: its panel and results size by percentage, which collapses to 0 under an auto-height parent;
          // the class gives them their natural height.
          afterApply: () => {
            rightCol.classList.toggle('cyclopedia-search-stacked', this.container.style.flexDirection === 'column');
          }
        });

        if (cyclopediaPendingHomeSearchFocus) {
          cyclopediaPendingHomeSearchFocus = false;
          focusCyclopediaHomeSearchInput();
        }
    }

    setupTimers() {
        this.timerElements.yasir = this.container.querySelector('.yasir-timer');
        this.timerElements.boosted = this.container.querySelector('.boosted-timer');
        
        if (this.timerElements.yasir || this.timerElements.boosted) this.startTimer();
    }

    startTimer() {
        const endsAt = Date.now() + (globalThis.state?.daily?.getSnapshot?.()?.context?.msUntilNextEpochDay || 0);
        TimerManager.add(setInterval(() => {
          const timeString = FormatUtils.time(endsAt - Date.now()) + 'h';
          if (this.timerElements.yasir) this.timerElements.yasir.textContent = timeString;
          if (this.timerElements.boosted) this.timerElements.boosted.textContent = timeString;
        }, 1000));
    }
  }

  return StartPageManager;
}

function createStartPage() {
  const StartPageManager = createStartPageManager();
  const startPage = new StartPageManager();
  startPage.initialize();
  return startPage.container;
}


// 9. Shared Render Components
// =======================

// Combat formulas read from the game's engine (docs/game_internals.md, "Combat engine rules").
// Combat times are shown in seconds by default, or in game ticks (1 tick = 62.5 ms, the unit the engine runs on).
const COMBAT_DEFAULT_ATTACK_DELAY_TICKS = 32;
const COMBAT_MS_PER_TICK = 62.5;

function formatCombatNumber(value, maxDecimals = 2) {
  return window.BestiaryModAPI.i18n.formatNumber(value, { maximumFractionDigits: maxDecimals, useGrouping: false });
}

/** A duration given in ticks, shown in seconds (default) or ticks per `cyclopediaState.combatTimeUnit`. */
function formatCombatTicks(ticks) {
  if (cyclopediaState.combatTimeUnit === 'ticks') {
    return `${formatCombatNumber(ticks)} ${ticks === 1 ? 'tick' : 'ticks'}`;
  }
  return `${formatCombatNumber(ticks * COMBAT_MS_PER_TICK / 1000, 3)}s`;
}

/** Base auto-attack delay in ticks: the live metadata value when present, else the engine default. */
function getBaseAttackDelayTicks(baseStats) {
  const ticks = baseStats?.attackDelayTicks;
  return Number.isFinite(ticks) && ticks > 0 ? ticks : COMBAT_DEFAULT_ATTACK_DELAY_TICKS;
}

/** Auto-attack damage per second before armor: attack damage over the attack delay. */
function getBaseDps(attackDamage, baseStats) {
  return attackDamage / (getBaseAttackDelayTicks(baseStats) * COMBAT_MS_PER_TICK / 1000);
}

/** Hover text with the effect of a displayed stat value, or '' when there is nothing to add. */
function getDerivedStatTitle(statKey, value, baseStats) {
  if (!Number.isFinite(value)) return '';
  if (statKey === 'armor' || statKey === 'magicResist') {
    const taken = 100 / (100 + Math.max(value, 0));
    return ui('statHints.taken', {
      taken: formatCombatNumber(taken * 100, 1),
      less: formatCombatNumber((1 - taken) * 100, 1),
      kind: ui(statKey === 'armor' ? 'statHints.physical' : 'statHints.magic')
    });
  }
  if (statKey === 'speed') {
    const stepTicks = creatureDbRef.walkStepTicks(value);
    return ui('statHints.step', { step: formatCombatTicks(stepTicks), diagonal: formatCombatTicks(stepTicks * 2) });
  }
  if (statKey === 'ad') {
    const delayTicks = getBaseAttackDelayTicks(baseStats);
    return ui('statHints.attack', { delay: formatCombatTicks(delayTicks), dps: formatCombatNumber(getBaseDps(value, baseStats), 1) });
  }
  return '';
}

/** Whether the creature-database snapshot has combat numbers for this creature. */
function hasCreatureCombatData(gameId) {
  return !!creatureDbRef.getCreatureCombatData?.(gameId);
}

/** Shows `mods.cyclopedia.toasts.<key>` in the shared toast stack; returns its handle. */
function showCyclopediaToast(key, type) {
  return window.BAToast?.show({ mod: api.i18n.t('mods.cyclopedia.modName'), message: api.i18n.t(`mods.cyclopedia.toasts.${key}`), type });
}

const CYCLOPEDIA_UNLIMITED_RANGE = 99; // the game's own number for "reaches everything"
/** Titles of the combat sections. */
const COMBAT_SECTION_TEXTS = {
  Basics: () => ui('combat.basics'),
  Ability: () => ui('kinds.ability'),
  Timing: () => ui('combat.timing'),
  Awakened: () => ui('combat.awakened')
};
const combatSectionTitle = (title) => COMBAT_SECTION_TEXTS[title]?.() ?? title;
const combatRangeText = (range, ranged) => (ranged == null ? String(range) : `${range} (${ranged ? ui('combat.ranged') : ui('combat.reach')})`);

/** Rows of one summon's block in the combat panel: base stats, then range and first cast when the game defines them. */
function getSummonCombatRows(summon, formatTicks) {
  const st = summon.st || {};
  const stat = (label, key) => (Number.isFinite(st[key]) ? [{ label, value: formatCombatNumber(st[key]) }] : []);
  return [
    ...stat('HP', 'hp'), ...stat('Attack damage', 'ad'), ...stat('Ability power', 'ap'),
    ...stat('Armor', 'armor'), ...stat('Magic resist', 'magicResist'), ...stat('Speed', 'speed'),
    ...(Number.isFinite(summon.r) ? [{ label: 'Range', value: combatRangeText(summon.r, summon.rc) }] : []),
    ...(Number.isFinite(summon.ic) ? [{ label: ui('combat.firstCast'), value: formatTicks(Math.round(0.016 * summon.ic)) }] : [])
  ];
}

/**
 * Combat numbers of one creature at `stats` (its stats at some level and genes) as [[title, [{ label, value, formula? }]], ...],
 * "Basics" first and empty groups dropped. Times follow `cyclopediaState.combatTimeUnit`. Null when the snapshot has none for this id.
 */
function getCreatureCombatRows(gameId, stats) {
  const abilitySections = creatureDbRef.describeCreatureCombatSections?.(gameId, formatCombatTicks, true, { ap: stats?.ap, ad: stats?.ad });
  if (!abilitySections) return null;
  const { range, ranged, initialCooldownMs, summons = [] } = creatureDbRef.getCreatureCombatData?.(gameId) ?? {};
  const effectiveHp = (resist) => formatCombatNumber(stats.hp * (100 + Math.max(stats[resist] || 0, 0)) / 100, 0);
  const summonSections = summons.map((summon) => ({
    summon,
    ownerRows: creatureDbRef.describeSummonOwnerRows?.(gameId, summon, formatCombatTicks) || []
  }));
  // What an owner gives its summon is listed with the summon, not twice
  const ownerKeys = new Set(summonSections.flatMap(({ ownerRows }) => ownerRows.map(({ key }) => key)));
  return [
    ['Basics', [
      { label: 'Attack delay', value: formatCombatTicks(getBaseAttackDelayTicks(stats)) },
      ...(stats?.ad > 0 ? [{ label: 'Damage per second', value: formatCombatNumber(getBaseDps(stats.ad, stats), 1) }] : []),
      ...(Number.isFinite(range)
        ? [{ label: 'Range', value: range >= CYCLOPEDIA_UNLIMITED_RANGE ? ui('combat.unlimited') : combatRangeText(range, ranged) }]
        : []),
      ...(Number.isFinite(initialCooldownMs) ? [{ label: ui('combat.firstCast'), value: formatCombatTicks(Math.round(0.016 * initialCooldownMs)) }] : []),
      ...(Number.isFinite(stats?.hp) ? [
        { label: 'Effective HP, physical', value: effectiveHp('armor') },
        { label: 'Effective HP, magic', value: effectiveHp('magicResist') }
      ] : [])
    ]],
    ...abilitySections.map(([title, rows]) => [title, rows.filter(({ key }) => !ownerKeys.has(key))]),
    ...summonSections.flatMap(({ summon, ownerRows }) => [
      [`${ui('tags.summon')}: ${summon.n}`, getSummonCombatRows(summon, formatCombatTicks)],
      [ui('combat.fromOwner', { name: summon.n }), ownerRows]
    ])
  ].filter(([, rows]) => rows.length).map(([title, rows]) => [title, rows.map(({ label, value, formula }) => ({
    label: creatureDbRef.localizeCombatLabel(label),
    value: creatureDbRef.localizeCombatValue(value),
    formula: creatureDbRef.localizeCombatValue(formula)
  }))]);
}

/** Seconds / ticks switch of the combat numbers; `onToggle` redraws them. */
function createCombatUnitButton(onToggle) {
  const inTicks = cyclopediaState.combatTimeUnit === 'ticks';
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = inTicks ? api.i18n.t('common.ticks') : ui('combat.seconds');
  button.title = inTicks ? ui('combat.showingTicks') : ui('combat.showingSeconds');
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    cyclopediaState.combatTimeUnit = inTicks ? 'seconds' : 'ticks';
    onToggle?.();
  });
  return button;
}

/**
 * The combat numbers as one framed 160px box that scrolls, for Better Bestiary (the Bestiary tab shows them as panels).
 * Returns null when the snapshot has none for this id.
 */
function renderCreatureCombatDetails(gameId, baseStats, onToggleUnit) {
  const sections = getCreatureCombatRows(gameId, baseStats);
  if (!sections) return null;

  const panel = document.createElement('div');
  panel.className = 'frame-pressed-1 surface-dark revert-pixel-font-spacing ' + FONT_CONSTANTS.SIZES.SMALL;
  panel.setAttribute('data-combat-details', 'true');
  panel.style.cssText = 'margin: 2px; width: auto; height: 160px; padding: 4px; box-sizing: border-box; '
    + 'overflow-y: auto; overflow-x: hidden; text-align: left; align-self: center; flex: 1 1 0; '
    + `color: ${COLOR_CONSTANTS.TEXT};`;

  sections.forEach(([title, rows]) => {
    // One block per category (heading + its rows): a consumer can lay the categories out in columns without splitting one.
    const isFirst = panel.children.length === 0;
    const group = document.createElement('div');
    group.setAttribute('data-combat-section', 'true');
    panel.appendChild(group);
    const heading = document.createElement('div');
    heading.textContent = combatSectionTitle(title);
    heading.style.cssText = 'color: rgb(248, 200, 16); '
      + 'margin: 4px 0 2px; padding-bottom: 1px; border-bottom: 1px solid rgba(255, 224, 102, 0.4);';
    if (isFirst) {
      heading.style.marginTop = '0';
      heading.style.display = 'flex';
      heading.style.justifyContent = 'space-between';
      heading.style.alignItems = 'center';
      const unitButton = createCombatUnitButton(onToggleUnit);
      unitButton.style.cssText = 'font: inherit; cursor: pointer; '
        + 'color: #c0c0c0; background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 224, 102, 0.4); '
        + 'padding: 0 4px; line-height: 1.2;';
      heading.appendChild(unitButton);
    }
    group.appendChild(heading);
    rows.forEach(({ label, value, formula }, i) => {
      const row = document.createElement('div');
      row.style.cssText = 'display: flex; justify-content: space-between; align-items: baseline; gap: 6px; '
        + `padding: 1px 2px; ${i % 2 ? 'background: rgba(255, 255, 255, 0.05);' : ''}`;
      const labelEl = document.createElement('span');
      labelEl.textContent = formula ? `${label} (${formula})` : label;
      labelEl.style.cssText = 'min-width: 0;';
      const valueEl = document.createElement('span');
      valueEl.textContent = value;
      valueEl.className = 'text-whiteExp';
      valueEl.style.cssText = 'white-space: nowrap; text-align: right; flex: 0 0 auto;';
      row.append(labelEl, valueEl);
      group.appendChild(row);
    });
  });

  return panel;
}

// Owned creatures: a tile grid (like the Daycare / Depot pickers) with a detail card for the selected copy.
const OWNED_GENE_MAX = 20;
const OWNED_STAT_KEYS = ['hp', 'ad', 'ap', 'armor', 'magicResist'];
const OWNED_STAR_TIER_CAP = 5; // star-tier-N icons exist for N = 1..5; awakened has its own icon

/** Level, gene total and rarity flags of one owned creature copy. */
function getOwnedMonsterStatus(monster, creatureCanAwaken) {
  const level = getLevelFromExp(monster.exp);
  const totalGenes = OWNED_STAT_KEYS.reduce((sum, key) => sum + (Number(monster[key]) || 0), 0);
  const isAwakened = creatureCanAwaken && (
    monster.awaken === true || monster.awakened === true || monster.isAwakened === true
    || Number(monster.tier) >= 6 || Number(monster.starTier) >= 6 || level > CYCLOPEDIA_CAPS.perfectLevel
  );
  const isMaxAwakened = creatureCanAwaken && level >= CYCLOPEDIA_CAPS.maxLevel && totalGenes >= CYCLOPEDIA_CAPS.maxGenes;
  let rarity = 1;
  if (totalGenes >= 80) rarity = 5;
  else if (totalGenes >= 70) rarity = 4;
  else if (totalGenes >= 60) rarity = 3;
  else if (totalGenes >= 50) rarity = 2;
  return { level, totalGenes, isAwakened, isMaxAwakened, rarity, tier: Number(monster.tier) || 0 };
}

/** Sets the game's rarity border `rarityClass` on `el`; `rarity` (1-5) is the number `has-rarity` reads. */
function setCyclopediaRarityBorder(el, rarityClass, rarity = null, layer = 'z-2') {
  el.className = `${rarityClass} absolute inset-0 ${layer} opacity-80`;
  if (rarity == null) el.removeAttribute('data-rarity');
  else el.setAttribute('data-rarity', String(rarity));
}

/** The border of an owned copy: its awakened state, else its gene tier. */
function setOwnedRarityBorder(el, { monster, status }, layer) {
  if (status.isMaxAwakened) setCyclopediaRarityBorder(el, monster.shiny === true ? 'rarity-shiny' : 'rarity-hundo', null, layer);
  else if (status.isAwakened) setCyclopediaRarityBorder(el, 'rarity-awaken', null, layer);
  else setCyclopediaRarityBorder(el, 'has-rarity', status.rarity, layer);
}

function createOwnedCreatureTile(copy, selected, onClick) {
  const { monster, status } = copy;
  const { level, isAwakened, isMaxAwakened, tier } = status;
  const isShiny = monster.shiny === true;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'focus-style-visible relative';
  button.setAttribute('aria-label', [`${api.i18n.t('common.level')} ${level}`, isShiny && 'shiny', isAwakened ? api.i18n.t('common.awakened').toLowerCase() : tier > 0 && `tier ${tier}`].filter(Boolean).join(', '));
  button.setAttribute('aria-pressed', String(selected));
  button.style.cssText = 'width: 34px; height: 34px; padding: 0; border: none; background: none; cursor: pointer;';

  const slot = document.createElement('div');
  slot.className = 'container-slot surface-darker relative flex items-center justify-center overflow-hidden pointer-events-none'
    + (selected ? " data-[highlighted='true']:unset-border-image data-[multiselected='true']:border-villain" : ' dithered');
  // The game's own selected-slot look (its inventory grid).
  slot.dataset.highlighted = slot.dataset.multiselected = String(selected);
  button.appendChild(slot);

  const rarityBg = document.createElement('div');
  rarityBg.setAttribute('role', 'none');
  setOwnedRarityBorder(rarityBg, copy, 'z-1');
  slot.appendChild(rarityBg);

  const starSrc = isMaxAwakened ? (isShiny ? CYCLOPEDIA_ASSETS.starTierShiny : CYCLOPEDIA_ASSETS.starTierHundo)
    : isAwakened ? CYCLOPEDIA_ASSETS.starTierAwaken
    : tier > 0 ? `/assets/icons/star-tier-${Math.min(OWNED_STAR_TIER_CAP, tier)}.png` : null;
  if (starSrc) {
    const star = document.createElement('img');
    star.alt = 'star tier';
    star.src = starSrc;
    star.className = 'tier-stars pixelated absolute right-0 top-0 z-2 opacity-75';
    star.style.cssText = 'filter: drop-shadow(black 0px 0px 1px);';
    slot.appendChild(star);
  }

  const portrait = document.createElement('img');
  portrait.className = 'pixelated ml-auto';
  portrait.alt = 'creature';
  portrait.width = 32;
  portrait.height = 32;
  portrait.src = `/assets/portraits/${monster.gameId}${isShiny ? '-shiny' : ''}.png`;
  portrait.onerror = () => { portrait.style.visibility = 'hidden'; };
  slot.appendChild(portrait);

  const levelEl = document.createElement('span');
  levelEl.textContent = String(level);
  levelEl.className = 'pixel-font-16 absolute bottom-0 left-0 z-3 text-whiteExp';
  levelEl.style.cssText = 'line-height: 0.9; padding-left: 2px; text-shadow: 1px 1px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000;';
  slot.appendChild(levelEl);

  if (isShiny) {
    const shiny = document.createElement('img');
    shiny.src = CYCLOPEDIA_ASSETS.shinyStar;
    shiny.alt = 'shiny';
    shiny.style.cssText = 'position: absolute; bottom: 1px; right: 0; z-index: 3; image-rendering: pixelated;';
    slot.appendChild(shiny);
  }

  button.addEventListener('click', onClick);
  button.addEventListener('mouseenter', () => showOwnedGenesTooltip(button, monster));
  button.addEventListener('mouseleave', hideOwnedGenesTooltip);
  button.addEventListener('focus', () => showOwnedGenesTooltip(button, monster));
  button.addEventListener('blur', hideOwnedGenesTooltip);
  // Touch has no hover: show the genes while pressed and for a moment after the tap (the tap draws the tiles again and focuses the new one).
  button.addEventListener('touchstart', () => {
    showOwnedGenesTooltip(button, monster);
    clearTimeout(ownedGenesTouchTimer);
    ownedGenesTouchTimer = setTimeout(hideOwnedGenesTooltip, 2500);
  }, { passive: true });
  return button;
}

// Hover tooltip with just the genes (same look as the Mod Settings hover tooltip): one bar per gene, out of 20.
let ownedGenesTooltip = null;
let ownedGenesTouchTimer = null; // one for all tiles: a new tap restarts it

function hideOwnedGenesTooltip() {
  ownedGenesTooltip?.remove();
  ownedGenesTooltip = null;
}

function createOwnedGeneRow(label, value) {
  const row = document.createElement('div');
  row.className = 'pixel-font-16 whitespace-nowrap text-whiteRegular';
  const top = document.createElement('div');
  top.className = 'flex justify-between';
  const labelEl = document.createElement('span');
  labelEl.textContent = label;
  const valueEl = document.createElement('span');
  valueEl.className = 'text-right text-whiteExp';
  valueEl.style.width = '3ch';
  valueEl.textContent = String(value);
  top.append(labelEl, valueEl);
  const bar = document.createElement('div');
  bar.className = 'frame-pressed-1 relative h-1 w-full overflow-hidden border border-solid border-black bg-black';
  const fill = document.createElement('div');
  fill.className = 'h-full shrink-0';
  fill.style.cssText = `width: ${Math.min(100, Math.max(0, value / OWNED_GENE_MAX * 100))}%; background: rgb(96, 192, 96);`;
  bar.appendChild(fill);
  row.append(top, bar);
  return row;
}

function showOwnedGenesTooltip(tile, monster) {
  hideOwnedGenesTooltip();
  const tooltip = document.createElement('div');
  tooltip.style.cssText = 'position: fixed; z-index: 10000; pointer-events: none;';
  const content = document.createElement('div');
  content.className = 'frame-pressed-1 surface-dark flex shrink-0 flex-col gap-1.5 px-2 py-1 pb-2';
  GAME_DATA.MONSTER_STATS_CONFIG.filter(({ key }) => OWNED_STAT_KEYS.includes(key))
    .forEach(({ key, label }) => content.appendChild(createOwnedGeneRow(label, Number(monster[key]) || 0)));
  tooltip.appendChild(content);
  document.body.appendChild(tooltip);
  ownedGenesTooltip = tooltip;

  const rect = tile.getBoundingClientRect();
  const size = tooltip.getBoundingClientRect();
  let left = rect.right + 8;
  if (left + size.width > window.innerWidth - 8) left = rect.left - size.width - 8;
  const top = Math.max(8, Math.min(rect.top, window.innerHeight - size.height - 8));
  tooltip.style.left = `${Math.max(8, left)}px`;
  tooltip.style.top = `${top}px`;
}

/**
 * Owned-creature view for the creature detail's right column: a tile grid of `ownedCopies` in the given order, `marked` being marked at first.
 * Clicking a tile marks it and calls `onSelect(copy)` so the first column can show its stats; clicking the marked tile again unmarks it (`onSelect(null)`).
 */
function renderOwnedCreatureList(ownedCopies, marked, onSelect) {
  const root = document.createElement('div');
  let selectedId = marked?.monster.id ?? null;

  const render = () => {
    hideOwnedGenesTooltip();
    root.textContent = '';
    const grid = document.createElement('div');
    grid.style.cssText = 'display: grid; grid-template-columns: repeat(auto-fill, 34px); gap: 4px; justify-content: center;';
    ownedCopies.forEach((entry, index) => {
      grid.appendChild(createOwnedCreatureTile(entry, entry.monster.id === selectedId, () => {
        selectedId = selectedId === entry.monster.id ? null : entry.monster.id;
        render();
        onSelect?.(selectedId == null ? null : entry);
        root.firstChild.children[index].focus({ preventScroll: true }); // drawn again: keep the keyboard's place and the genes box
      }));
    });
    root.appendChild(grid);
  };
  render();
  return root;
}

const STAT_SCALE_PERCENTILE = 0.95;
const STAT_SCALE_HEADROOM = 0.5; // +50% on top of the percentile, so even top creatures leave the bar room

const STAT_SCALE_ROUNDING = 10; // scale is rounded to the nearest 10 (1296 -> 1300); fine enough for small stats like AP

// Per-stat bar scale: the 95th-percentile value (+50% headroom, rounded to the nearest 10) among obtainable species at level 99 / gene 20
// (scaleStat; the awakened preview and the ceiling of any owned copy). Every stat bar uses this one
// scale. Built lazily, so a not-yet-ready creatureDatabase / state.utils yields null (config
// fallback) and is retried on the next render.
let statScaleMaxCache = null;

function getStatScaleMaxes() {
  if (statScaleMaxCache) return statScaleMaxCache;
  const db = window.creatureDatabase;
  const names = db?.ALL_CREATURES;
  if (!Array.isArray(names) || !names.length || typeof db.findMonsterByName !== 'function') return null;
  const scaleStat = globalThis.state?.utils?.scaleStat;
  if (typeof scaleStat !== 'function') return null;

  const valuesByKey = {};
  let seen = 0;
  names.forEach((name) => {
    const stats = db.findMonsterByName(name)?.metadata?.baseStats;
    if (!stats) return;
    seen += 1;
    GAME_DATA.MONSTER_STATS_CONFIG.forEach(({ key }) => {
      let v = stats[key];
      if (typeof v !== 'number' || !Number.isFinite(v)) return;
      if (OWNED_STAT_KEYS.includes(key)) {
        v = scaleStat({ stat: v, level: 99, geneValue: 20 });
      }
      (valuesByKey[key] ||= []).push(v);
    });
  });
  if (!seen) return null;

  // 95th percentile, not the true maximum: object-like entries in the species list (e.g. a
  // 999-armor snowman) would otherwise squash the bar of every ordinary creature. Values above
  // the scale still clamp to a full bar and say so in the bar's hover text.
  const maxes = {};
  Object.entries(valuesByKey).forEach(([key, values]) => {
    values.sort((a, b) => a - b);
    const percentileValue = values[Math.max(0, Math.ceil(values.length * STAT_SCALE_PERCENTILE) - 1)];
    maxes[key] = Math.round(percentileValue * (1 + STAT_SCALE_HEADROOM) / STAT_SCALE_ROUNDING) * STAT_SCALE_ROUNDING;
  });
  statScaleMaxCache = maxes;
  return maxes;
}

/** Positive finite max for a stat: derived from live species data, else the config's `max`, else null. */
function resolveStatBarMax(stat) {
  const derived = Number(getStatScaleMaxes()?.[stat.key]);
  if (derived > 0) return derived;
  const configured = Number(stat.max);
  return configured > 0 ? configured : null;
}

/** Stat rows of one creature: icon, name, what the value does, the value, and a bar on the shared scale. */
function renderMonsterStats(baseStats) {
  const root = document.createElement('div');
  root.className = 'cyclopedia-creature-stats';
  GAME_DATA.MONSTER_STATS_CONFIG.forEach((stat) => {
    const value = Number(baseStats[stat.key]) || 0;
    const maxValue = resolveStatBarMax(stat);
    const row = document.createElement('div');
    row.title = [
      getDerivedStatTitle(stat.key, value, baseStats),
      maxValue && ui('statHints.bar', { value: formatCombatNumber(value, 0), max: formatCombatNumber(maxValue, 0) })
    ].filter(Boolean).join('\n');

    const line = document.createElement('div');
    line.className = 'cyclopedia-creature-stat';
    const icon = document.createElement('img');
    icon.src = stat.icon;
    icon.alt = '';
    icon.className = 'pixelated';
    line.append(
      icon,
      createCyclopediaText(stat.label),
      createCyclopediaText(String(value), 'text-whiteExp')
    );

    const bar = document.createElement('div');
    bar.className = 'cyclopedia-creature-bar frame-pressed-1';
    const fill = document.createElement('div');
    fill.style.cssText = `width: ${maxValue ? Math.min(100, Math.max(0, value / maxValue * 100)) : 0}%; background: ${stat.barColor || '#808080'};`;
    bar.appendChild(fill);
    row.append(line, bar);
    root.appendChild(row);
  });
  return root;
}

/** One slider row; `onInput(number)` runs while dragging. Returns { row, set(value, text) }. */
function createCyclopediaSlider(label, { min, max, onInput }) {
  const row = document.createElement('label');
  row.className = 'cyclopedia-slider';
  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  const valueEl = createCyclopediaText('', 'text-whiteExp');
  input.addEventListener('input', () => onInput(Number(input.value)));
  row.append(createCyclopediaText(label), input, valueEl);
  return {
    row,
    set(value, text = String(value)) {
      input.value = String(value);
      valueEl.textContent = text;
    }
  };
}

// The game's search tags worth showing, one label per meaning. Left out: translations, typos and tags that repeat a role.
/** Search keys of each tag button; the first one also names its text (`tags.<key>`). */
const CYCLOPEDIA_CREATURE_TAGS = [
  ['ranged'], ['aoe'], ['truedamage'], ['hppercent'],
  ['heal', 'healer'], ['lifesteal'], ['healreduction'], ['summon'], ['revive'],
  ['cc', 'crowd control'], ['stun'], ['slow'], ['immobile'], ['silence'], ['taunt'],
  ['debuff'], ['poison', 'poisonous'], ['flee'], ['invisible'], ['speed'],
  ['attackspeed', 'atkspeed'], ['cooldown'], ['friendlyfire'],
  ['vermin'], ['elf', 'elven'], ['goblin'], ['skeleton'], ['lupine'], ['event']
];

/** Row of the creature's roles and tags; a click searches the list for it. Null when it has none. */
function createCreatureTagRow(name) {
  const tags = getCreatureSearchFacts(name).tags;
  const entries = [
    ...(getCreatureRoles(name) || []).map((role) => ({ label: creatureDbRef.localizeRole(role), query: buildRoleSearchQuery(role), isRole: true })),
    ...CYCLOPEDIA_CREATURE_TAGS
      .filter((keys) => keys.some((key) => tags.includes(key)))
      .map((keys) => ({ label: ui(`tags.${keys[0]}`), query: keys.map((key) => (/\s/.test(key) ? `tag:"${key}"` : `tag:${key}`)).join(' OR ') }))
  ];
  if (!entries.length) return null;
  const row = document.createElement('div');
  row.className = 'cyclopedia-tags';
  entries.forEach(({ label, query, isRole }) => {
    const tag = createCyclopediaButton(label, () => cyclopediaState.setBestiarySearchQuery?.(query));
    tag.classList.add('cyclopedia-tag');
    if (isRole) tag.classList.add('cyclopedia-gold');
    tag.title = ui(isRole ? 'showRole' : 'showTag', { label });
    row.appendChild(tag);
  });
  return row;
}


// Sprite shift per creature look (see cyclopediaCenterOutfitSprite)
const cyclopediaSpriteCenterDeltas = new Map();

function cyclopediaSpriteCenterKey(sprite, variant) {
  const id = /\bid-(\d+)\b/.exec(sprite.className)?.[1];
  const shiny = sprite.querySelector('img.actor.spritesheet')?.hasAttribute('data-shiny') ? 's' : 'n';
  const kind = sprite.classList.contains('item') ? 'i' : 'o'; // item and outfit sprite ids overlap
  return id ? `${kind}${id}|${shiny}|${variant}` : null;
}

function cyclopediaApplySpriteShift(sprite, dx, dy) {
  const [tx, ty] = (sprite.style.translate || '0px 0px').split(' ').map(parseFloat);
  // Whole pixels only: a half-pixel shift puts the clip box between pixels and a sliver of the next sheet frame shows beside the sprite.
  sprite.style.translate = `${Math.round((tx || 0) + dx)}px ${Math.round((ty || 0) + dy)}px`;
}

/**
 * The game's per-creature `translate` is tuned for its own layouts, so art sits off-centre in the big
 * Cyclopedia slot. Measure the visible pixels of the shown frame and shift the sprite so they land on
 * the slot centre. The shift is cached per creature look and applied at once on later renders; the
 * first render hides the sprite until measured so it never visibly jumps. Keeps native on failure.
 */
function cyclopediaCenterOutfitSprite(slot, variant = '', tries = 0) {
  const MAX_TRIES = 30;
  const sprite = slot.querySelector('.sprite.outfit, .sprite.item');
  const reveal = () => { if (sprite) sprite.style.visibility = ''; };
  const retry = (why) => {
    // Not checking isConnected: on the first call the slot is built but not attached yet.
    if (tries < MAX_TRIES) {
      requestAnimationFrame(() => cyclopediaCenterOutfitSprite(slot, variant, tries + 1));
    } else {
      reveal();
      console.debug('[Cyclopedia] sprite centering skipped:', why);
    }
  };
  const viewport = sprite?.querySelector('.viewport');
  const img = viewport?.querySelector('img.spritesheet'); // outfits add .actor, items do not
  if (!sprite || !viewport || !img) return retry('no sprite nodes');
  const key = cyclopediaSpriteCenterKey(sprite, variant);
  if (tries === 0) {
    const cached = key && cyclopediaSpriteCenterDeltas.get(key);
    if (cached) { cyclopediaApplySpriteShift(sprite, cached.dx, cached.dy); return; }
    sprite.style.visibility = 'hidden';
  }
  if (!viewport.getBoundingClientRect().width || !img.getBoundingClientRect().width) return retry('not laid out');
  const cs = getComputedStyle(img);
  const m = /url\((["']?)(.*?)\1\)/.exec(cs.content + ' ' + cs.backgroundImage + ' ' + getComputedStyle(viewport).backgroundImage);
  const src = img.currentSrc || img.getAttribute('src') || m?.[2];
  if (!src) return retry('no sheet url');
  const sheet = new Image();
  sheet.onerror = () => { reveal(); console.debug('[Cyclopedia] sprite centering skipped: sheet load failed'); };
  sheet.onload = () => {
    try {
      // Read every rect in this one synchronous block: a layout shift between reads skews the shift.
      const vp = viewport.getBoundingClientRect();
      const ir = img.getBoundingClientRect();
      const sr = slot.getBoundingClientRect();
      if (!vp.width || !ir.width || !sr.width) return retry('not laid out');
      const s = ir.width / sheet.naturalWidth; // screen px per sheet px
      if (!s) return reveal();
      const sw = Math.round(vp.width / s), sh = Math.round(vp.height / s);
      const sx = (vp.left - ir.left) / s, sy = (vp.top - ir.top) / s;
      const c = document.createElement('canvas');
      c.width = sw; c.height = sh;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(sheet, sx, sy, sw, sh, 0, 0, sw, sh);
      const d = ctx.getImageData(0, 0, sw, sh).data;
      let x0 = sw, y0 = sh, x1 = -1, y1 = -1;
      for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
        if (d[(y * sw + x) * 4 + 3] > 16) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      if (x1 < 0 || !slot.isConnected) return reveal();
      const dx = sr.left + sr.width / 2 - (vp.left + ((x0 + x1 + 1) / 2) * s);
      const dy = sr.top + sr.height / 2 - (vp.top + ((y0 + y1 + 1) / 2) * s);
      cyclopediaApplySpriteShift(sprite, dx, dy);
      if (key) cyclopediaSpriteCenterDeltas.set(key, { dx, dy });
      reveal();
    } catch (e) {
      reveal();
      console.debug('[Cyclopedia] sprite centering skipped:', e?.message || e);
    }
  };
  sheet.src = src;
}

// The game's rarity-N colours, from inventory-database.js (1-5).
const CYCLOPEDIA_CODEX_RARITY_COLORS = inventoryDatabase.rarityColors || {};

/**
 * The Codex's fixed data for a creature: `rarity` (1-5, NaN when the game gives none: ordinary obtainable creatures) and `foil` (a creature can be foil by
 * itself, owned shiny or not). Read from the game's creature metadata, else its Codex rows.
 */
function cyclopediaGetCodexInfo(monsterId, metadata) {
  const valid = (v) => (CYCLOPEDIA_CODEX_RARITY_COLORS[Number(v)] ? Number(v) : NaN);
  let rarity = valid(metadata?.rarity);
  let foil = metadata?.foil === true;
  if (!rarity) {
    const rows = getCyclopediaCodexCatalog()?.rows?.monster;
    const matches = Array.isArray(rows) ? rows.filter((r) => Number(r?.card?.gameId ?? r?.card?.id) === Number(monsterId)) : [];
    for (const r of matches) {
      const v = valid(r.card?.rarity ?? r.card?.metadata?.rarity ?? r.rarity);
      if (v) { rarity = v; foil = foil || r.card?.foil === true || r.card?.metadata?.foil === true; break; }
    }
  }
  return { rarity, foil };
}

/** Sets the Codex glow of a slot already styled by cyclopediaApplyCodexPortrait: tier colour (shiny: the foil yellow), soft white with no tier, plus the foil sheen when shiny. */
function cyclopediaSetCodexGlow(slot, rarity, shiny = false) {
  const glowEl = slot?.querySelector('[data-cyclopedia-codex="glow"]');
  if (!glowEl) return;
  const color = CYCLOPEDIA_CODEX_RARITY_COLORS[shiny ? 5 : rarity];
  glowEl.style.background = `radial-gradient(circle at 50% 60%, ${color ? `${color}50` : 'rgba(255, 255, 255, 0.14)'}, transparent 70%)`;
  const foil = slot.querySelector('[data-cyclopedia-codex="foil"]');
  if (!shiny) {
    foil?.remove();
    slot.querySelectorAll('[data-cyclopedia-codex="spark"]').forEach((el) => el.remove());
    return;
  }
  if (foil) return;
  // The three magic sparkles the Codex card plays over a foil creature.
  [['left: 16px; top: 26px;', 250], ['left: 34px; top: 40px;', 500], ['left: 28px; top: 18px;', 750]].forEach(([pos, delay]) => {
    const spark = document.createElement('div');
    spark.setAttribute('data-cyclopedia-codex', 'spark');
    spark.className = 'sprite effect id-32 pointer-events-none absolute animate-in fade-in';
    spark.style.cssText = `${pos} --zoomFactor: 1; z-index: 5; translate: 0 calc(-16px * var(--zoomFactor)); animation-delay: ${delay}ms; animation-fill-mode: backwards;`;
    spark.innerHTML = `<div class="viewport"><img alt="32" data-cropped="false" class="spritesheet" style="--cropX: 0; --cropY: 0; --finalOpacity: 0; animation-iteration-count: 1; animation-delay: ${delay}ms;"></div>`;
    slot.appendChild(spark);
  });
  const el = document.createElement('div');
  el.setAttribute('role', 'none');
  el.setAttribute('data-cyclopedia-codex', 'foil');
  el.className = 'pointer-events-none absolute inset-0';
  el.style.cssText = 'z-index: 4; opacity: .25; mix-blend-mode: color-dodge; background-size: 250% 250%; background-position: 50% 50%;'
    + 'background-image: linear-gradient(115deg, transparent 40%, rgb(198,161,255) 45%, rgb(127,216,255) 47.5%, rgb(168,255,176) 50%, rgb(255,245,154) 52.5%, rgb(255,158,216) 55%, transparent 60%);';
  slot.appendChild(el);
}

/** Codex-card art area for the big portrait slot: tier glow, inset vignette, foil sheen when shiny. */
function cyclopediaApplyCodexPortrait(slot, isShiny, rarity) {
  if (!slot || slot.querySelector('[data-cyclopedia-codex]')) return;
  const layer = (kind, css) => {
    const el = document.createElement('div');
    el.setAttribute('role', 'none');
    el.setAttribute('data-cyclopedia-codex', kind);
    el.className = 'pointer-events-none absolute inset-0';
    el.style.cssText = css;
    return el;
  };
  slot.style.position = 'relative';
  const sprite = slot.querySelector('.sprite.outfit, .sprite.item');
  if (sprite) sprite.style.position = 'relative';
  const glow = layer('glow', '');
  const vignette = layer('vignette', 'box-shadow: inset 0 0 12px 4px rgba(0,0,0,0.7);');
  slot.insertBefore(vignette, slot.firstChild);
  slot.insertBefore(glow, vignette);
  cyclopediaSetCodexGlow(slot, rarity, isShiny);
}

let cyclopediaAbilityTooltip = null; // the mounted game component of the open creature page

/** Undoes what the open creature page keeps outside its own elements. */
function cleanupCreatureDetail() {
  hideOwnedGenesTooltip(); // on document.body: no mouseleave comes when its tile is removed
  try {
    cyclopediaAbilityTooltip?.unmount?.();
  } catch (error) {
    console.error('[Cyclopedia] Error unmounting tooltip component:', error);
  }
  cyclopediaAbilityTooltip = null;
}

/**
 * The large portrait of a creature page. `show(copy, shiny)` gives it an owned copy's look ({ monster, status }, null = the
 * species itself) in the shiny or normal sprite. Current sprites get the Codex look (tier glow and border, foil when shiny);
 * old sprites keep the game's own border and a shiny star.
 */
function createCreaturePortrait({ monster, monsterId, codexInfo, oldSprites, shinyTitle }) {
  const element = document.createElement('div');
  element.className = 'cyclopedia-creature-art';
  if (!monster) {
    element.textContent = ui('noPicture');
    return { element, show() {} };
  }
  if (oldSprites) {
    ensureCyclopediaOldSpritesStyle();
    element.classList.add(CYCLOPEDIA_OLD_SPRITES_CLASS);
  }
  const isItemLook = monster.metadata?.lookType === 'item';
  let sprite;
  if (isItemLook) {
    sprite = api.ui.components.createItemPortrait({ itemId: monster.metadata.spriteId, size: 'large' });
    if (sprite.tagName === 'BUTTON' && sprite.firstChild) sprite = sprite.firstChild;
    [sprite, sprite.querySelector('.equipment-portrait')].forEach((el) => {
      if (el) ['width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight'].forEach((prop) => { el.style[prop] = '70px'; });
    });
  } else {
    // Keeps the native slot size: the game's per-creature sprite offsets are tuned for it.
    sprite = api.ui.components.createFullMonster({ monsterId, tier: 1, starTier: 1, level: 1, size: 'small' });
  }
  sprite.querySelector('span.pixel-font-16')?.remove(); // level
  sprite.querySelector('img[alt="star tier"]')?.remove();
  element.appendChild(sprite);

  const slotSelector = isItemLook ? '.equipment-portrait' : '.container-slot';
  const slot = sprite.matches(slotSelector) ? sprite : sprite.querySelector(slotSelector);
  const img = sprite.querySelector(isItemLook ? 'img.spritesheet' : 'img.actor.spritesheet');
  const border = sprite.querySelector('.has-rarity, .rarity-awaken, .rarity-shiny, .rarity-hundo');
  const nativeBorder = { className: border?.className, rarity: border?.getAttribute('data-rarity') };
  if (slot && !isItemLook) {
    // The slot is a fixed 72x72 block here, so its 48px sprite box hugs the top. Centre it.
    Object.assign(slot.style, { display: 'flex', alignItems: 'center', justifyContent: 'center' });
  }
  if (slot && !oldSprites) cyclopediaApplyCodexPortrait(slot, codexInfo.foil, codexInfo.rarity);

  let isCentred = false;
  const show = (copy, shiny) => {
    if (shiny) img?.setAttribute('data-shiny', 'true');
    else img?.removeAttribute('data-shiny');
    if (!isCentred && slot) {
      isCentred = true; // once: the shift is measured for the sprite shown first
      cyclopediaCenterOutfitSprite(slot, isItemLook ? 'item' : oldSprites ? 'old' : 'new');
    }
    if (oldSprites) {
      sprite.querySelector('img[alt="shiny"]')?.remove();
      if (shiny) {
        const star = document.createElement('img');
        star.src = CYCLOPEDIA_ASSETS.shinyStar;
        star.alt = 'shiny';
        star.title = copy ? 'Shiny' : shinyTitle;
        star.style.cssText = 'position: absolute; top: 4px; left: 4px; z-index: 10;';
        sprite.appendChild(star);
      }
      if (!border) return;
      if (copy) setOwnedRarityBorder(border, copy);
      else {
        border.className = nativeBorder.className;
        if (nativeBorder.rarity != null) border.setAttribute('data-rarity', nativeBorder.rarity);
        else border.removeAttribute('data-rarity');
      }
      return;
    }
    const foil = codexInfo.foil || shiny;
    const tier = codexInfo.rarity || copy?.status.rarity; // the Codex shows the creature's fixed tier
    cyclopediaSetCodexGlow(slot, tier, foil);
    if (!border) return;
    const hasFrame = foil || !!CYCLOPEDIA_CODEX_RARITY_COLORS[tier];
    border.style.display = hasFrame ? '' : 'none';
    if (hasFrame) setCyclopediaRarityBorder(border, foil ? 'rarity-foil' : 'has-rarity', foil ? null : tier);
  };
  return { element, show };
}

/**
 * The creature page. `hooks.shinyCopies` limits which owned copy is marked at first (true: shiny ones, false: normal ones, null: any).
 * `hooks.onShinyChange(on)` runs when an owned copy is marked or unmarked, so the Bestiary tab can
 * switch its shiny button to the marked copy's shiny state (off when nothing is marked).
 */
function renderCreatureTemplate(name, showShinyPortraits = false, showOldSprites = false, hooks = {}) {
  cleanupCreatureDetail();
  const creatureCanAwaken = isCyclopediaCreatureAwakenable(name);
  if (!creatureCanAwaken) cyclopediaState.creatureDetailShowAwakenedAbility = false;
  const isUnobtainable = isCyclopediaCreatureUnobtainable(name);
  const displayQuery = cyclopediaResolveCreatureQuery(name);
  const entry = buildCyclopediaMonsterNameMap().get((displayQuery.baseSpecies || name).toLowerCase());
  const monster = entry?.monster ?? null;
  const monsterId = entry ? displayQuery.gameId ?? monster.gameId ?? entry.index : null;

  const playerMonsters = globalThis.state?.player?.getSnapshot?.()?.context?.monsters;
  const ownedCopies = monsterId != null && Array.isArray(playerMonsters)
    ? creatureDbRef.filterMonstersForCreatureDisplay(name, playerMonsters)
      .map((owned) => ({ monster: owned, status: getOwnedMonsterStatus(owned, creatureCanAwaken) }))
      // Best first: level, star tier, genes, then shiny
      .sort((a, b) => (b.status.level - a.status.level)
        || (b.status.tier - a.status.tier)
        || (b.status.totalGenes - a.status.totalGenes)
        || ((b.monster.shiny === true) - (a.monster.shiny === true)))
    : [];
  // With no copy marked the portrait still shows the best one owned
  const bestCopy = showOldSprites || isUnobtainable ? null : ownedCopies[0] ?? null;
  // The marked copy gives the stats. The best one is marked at first; without one the page shows the standard stats.
  const { shinyCopies = null } = hooks;
  let markedCopy = isUnobtainable ? null
    : ownedCopies.find(({ monster: owned }) => shinyCopies == null || (owned.shiny === true) === shinyCopies) ?? null;
  if (cyclopediaState.awakenedSetByMark) cyclopediaState.creatureDetailShowAwakenedAbility = false;
  cyclopediaState.awakenedSetByMark = false;
  if (markedCopy?.status.isAwakened && !cyclopediaState.creatureDetailShowAwakenedAbility) {
    cyclopediaState.creatureDetailShowAwakenedAbility = cyclopediaState.awakenedSetByMark = true;
  }

  const isForcedShiny = !isUnobtainable && displayQuery.forceShiny === true;
  let shinyMode = isForcedShiny
    || (!isUnobtainable && showShinyPortraits && creatureDbRef.creatureHasShinyVariant(name) !== false);
  const portrait = createCreaturePortrait({
    monster,
    monsterId,
    codexInfo: monster ? cyclopediaGetCodexInfo(monsterId, monster.metadata) : null,
    oldSprites: showOldSprites,
    shinyTitle: isForcedShiny ? ui('albinoTitle') : 'Shiny'
  });
  const showPortrait = (marked) => (marked
    ? portrait.show(marked, marked.monster.shiny === true)
    : portrait.show(bestCopy, shinyMode || bestCopy?.monster.shiny === true));
  showPortrait(markedCopy);
  if (markedCopy && (markedCopy.monster.shiny === true) !== showShinyPortraits) hooks.onShinyChange?.(!showShinyPortraits);

  const gameMetadata = monsterId ? getGameMonster(monsterId)?.metadata : null;
  if (monsterId && !gameMetadata) console.warn(`[Cyclopedia] No monster data for ID ${monsterId}`);
  const skill = gameMetadata?.skill;
  const abilityIconFrame = document.createElement('div');
  abilityIconFrame.className = 'cyclopedia-creature-ability-icon frame-1 surface-dark';
  const abilityIconSrc = skill?.icon || (skill?.src ? `https://bestiaryarena.com/assets/spells/${skill.src}.png` : null);
  if (abilityIconSrc) {
    const abilityImg = document.createElement('img');
    abilityImg.src = abilityIconSrc;
    abilityImg.alt = ui('abilityIcon');
    abilityImg.className = 'pixelated';
    abilityIconFrame.appendChild(abilityImg);
  }

  // --- Stats: the species' base stats at the level and genes of the sliders (level 50 with genes 20 is the base itself).
  const statsHost = document.createElement('div');
  const speciesStats = monster?.metadata?.baseStats ?? null;
  // Creatures only met on maps have one fixed level there, so there is nothing to slide.
  const mapStats = speciesStats ? creatureDbRef.getMapMonsterBaseStats?.(name.toLowerCase(), speciesStats) : null;
  const canScale = !!speciesStats && !mapStats && typeof globalThis.state?.utils?.scaleStat === 'function';
  const maxLevel = creatureCanAwaken || isUnobtainable ? CYCLOPEDIA_CAPS.maxLevel : CYCLOPEDIA_CAPS.perfectLevel;
  let level = CYCLOPEDIA_CAPS.perfectLevel;
  let genes = OWNED_GENE_MAX; // one number for all five, or the marked copy (it holds one per stat)
  let levelSlider = null;
  let geneSlider = null;

  const renderStats = () => {
    if (!speciesStats) {
      statsHost.replaceChildren(createCyclopediaText(ui('statsUnavailable'), 'cyclopedia-muted'));
      return;
    }
    const stats = { ...speciesStats, ...mapStats };
    if (canScale) {
      OWNED_STAT_KEYS.forEach((key) => {
        if (typeof speciesStats[key] !== 'number') return;
        const geneValue = typeof genes === 'number' ? genes : Number(genes[key]) || 0;
        stats[key] = globalThis.state.utils.scaleStat({ stat: speciesStats[key], level, geneValue });
      });
      levelSlider.set(level);
      if (typeof genes === 'number') geneSlider.set(genes);
      else {
        const total = OWNED_STAT_KEYS.reduce((sum, key) => sum + (Number(genes[key]) || 0), 0);
        geneSlider.set(Math.round(total / OWNED_STAT_KEYS.length), `${total}%`);
      }
    }
    statsHost.replaceChildren(renderMonsterStats(stats));
    renderCombat(stats);
  };
  // Where the sliders start: the marked copy, else the base stats, else (awakened mode) the highest level.
  const resetStats = () => {
    level = markedCopy ? markedCopy.status.level
      : creatureCanAwaken && cyclopediaState.creatureDetailShowAwakenedAbility ? CYCLOPEDIA_CAPS.maxLevel : CYCLOPEDIA_CAPS.perfectLevel;
    genes = markedCopy ? markedCopy.monster : OWNED_GENE_MAX;
    renderStats();
  };

  const resetLink = createCyclopediaLink(api.i18n.t('common.reset'), ui('resetStatsTitle'), resetStats, 'cyclopedia-muted');
  const { panel: statsPanel, body: statsBody } = createCyclopediaPanel(api.i18n.t('common.stats'), { note: canScale ? resetLink : null });
  const statsTop = document.createElement('div');
  statsTop.className = 'cyclopedia-creature-top';
  statsTop.append(portrait.element, statsHost);
  statsBody.appendChild(statsTop);
  if (canScale) {
    levelSlider = createCyclopediaSlider(api.i18n.t('common.level'), { min: 1, max: maxLevel, onInput: (value) => { level = value; renderStats(); } });
    geneSlider = createCyclopediaSlider(api.i18n.t('common.genes'), { min: 1, max: OWNED_GENE_MAX, onInput: (value) => { genes = value; renderStats(); } });
    geneSlider.row.title = ui('genesTitle');
    statsBody.append(createCyclopediaDivider(), levelSlider.row, geneSlider.row);
  }

  // --- Combat numbers at the shown stats: "Basics" under the stats, the ability's own beside its text
  const hasCombat = monsterId != null && hasCreatureCombatData(monsterId);
  const basicsHost = createCyclopediaGrid();
  const combatHost = createCyclopediaGrid();
  function renderCombat(stats) {
    if (!hasCombat) return;
    const unitButton = createCombatUnitButton(renderStats); // the stats' hover texts hold times too
    unitButton.className = window.BAPanelStyle.classes.button;
    const unitNote = document.createElement('span');
    unitNote.appendChild(unitButton);
    const panels = (getCreatureCombatRows(monsterId, stats) || []).map(([title, rows], i) => {
      const { panel, body } = createCyclopediaPanel(title === 'Ability' ? ui('combat.numbers') : combatSectionTitle(title), { className: 'cyclopedia-lined', note: i ? null : unitNote });
      body.append(...rows.map(({ label, value, formula }) => {
        const row = createCyclopediaFactRow(label, value);
        if (formula) row.insertBefore(createCyclopediaText(formula, 'cyclopedia-muted'), row.lastChild);
        return row;
      }));
      return panel;
    });
    basicsHost.replaceChildren(...panels.slice(0, 1));
    combatHost.replaceChildren(...panels.slice(1));
  }

  // --- Ability
  const awakenButton = creatureCanAwaken ? createCyclopediaTitleToggle(CYCLOPEDIA_ASSETS.starTierAwaken, ui('showAwakenedAbility')) : null;
  const awakenNote = awakenButton ? document.createElement('span') : null;
  awakenNote?.appendChild(awakenButton);
  const { panel: abilityPanel, body: abilityBody } = createCyclopediaPanel(ui('effect'), { note: awakenNote });
  abilityBody.classList.add('cyclopedia-effect');
  const isAwakenedShown = () => creatureCanAwaken && !!cyclopediaState.creatureDetailShowAwakenedAbility;
  const renderAbility = () => {
    const awakened = isAwakenedShown();
    if (awakenButton) setCyclopediaToggleActive(awakenButton, awakened);
    cleanupCreatureDetail();
    const text = document.createElement('div');
    text.className = 'tooltip-prose pixel-font-14 cyclopedia-creature-ability';
    abilityBody.replaceChildren(...(abilityIconSrc ? [abilityIconFrame] : []), text);
    const createComponent = globalThis.state?.utils?.createUIComponent;
    if (!skill?.TooltipContent || typeof createComponent !== 'function') {
      text.textContent = ui('abilityUnavailable');
      return;
    }
    try {
      // The game's component belongs to its root element, so every switch mounts a new one.
      cyclopediaAbilityTooltip = createComponent(
        text,
        window.BAGameText.localize(skill.TooltipContent),
        awakened ? { awaken: true } : undefined
      );
      cyclopediaAbilityTooltip?.mount?.();
      // Some tooltip content renders asynchronously; run cleanup more than once.
      const removeLoreBlocks = () => removeLoreBlocksKeepingOnlyContent(text);
      removeLoreBlocks();
      requestAnimationFrame(removeLoreBlocks);
      setTimeout(removeLoreBlocks, 40);
    } catch (error) {
      console.error('[Cyclopedia] Error rendering ability tooltip:', error);
      text.textContent = ui('abilityError');
    }
  };
  const setAwakened = (awakened, byMark = false) => {
    cyclopediaState.creatureDetailShowAwakenedAbility = awakened;
    cyclopediaState.awakenedSetByMark = byMark;
    renderAbility();
    resetStats();
  };
  awakenButton?.addEventListener('click', () => setAwakened(!isAwakenedShown()));

  try {
    // The awakened toggle picks the awakened scene; it is read at every hover, so toggling later still updates it.
    const sceneFor = (awakened) => (monsterId != null ? window.creatureDatabase?.getAbilityScene?.(monsterId, awakened) : null);
    const drawable = (data) => !!data?.parts?.some((part) => part.push || part.masks?.some((mask) => mask?.rows?.length));
    const hasScene = drawable(sceneFor(false)) || (creatureCanAwaken && drawable(sceneFor(true)));
    cyclopediaSceneLog('detail', () => ({ monsterId, hasArea: hasScene, awakened: isAwakenedShown() }));
    if (hasScene) {
      attachCyclopediaAbilityScenePreview(abilityIconFrame, () => sceneFor(isAwakenedShown()), monsterId, () => String(isAwakenedShown()));
    }
  } catch (sceneError) {
    console.error('[Cyclopedia] Error rendering ability scene:', sceneError);
  }

  // --- Locations: one panel per region
  const monsterLocations = findMonsterLocations(name) || [];
  const regionPanels = new Map();
  monsterLocations.forEach(({ roomId, roomName, positions, floors }) => {
    const region = resolveCyclopediaRoomRegionName(roomId);
    // Some event maps are in no region
    const regionName = region === cyclopediaGetRegionDisplayName('Unknown Region') ? ui('otherMaps') : region;
    if (!regionPanels.has(regionName)) regionPanels.set(regionName, createCyclopediaPanel(regionName, { className: 'cyclopedia-lined' }));
    // "×N" is how many appear together on one board. Multi-floor rooms list the creature once
    // per floor, so count within each floor, not across floors: "×2-3" when the floors it is on differ.
    const perLevel = new Map(); // level -> Map(floor -> count)
    positions.forEach((pos) => {
      const posLevel = pos?.level ?? 1;
      const floor = pos?.floor ?? 0;
      if (!perLevel.has(posLevel)) perLevel.set(posLevel, new Map());
      perLevel.get(posLevel).set(floor, (perLevel.get(posLevel).get(floor) || 0) + 1);
    });
    const levels = [...perLevel]
      .sort(([a], [b]) => a - b)
      .map(([posLevel, floorCounts]) => {
        const counts = [...floorCounts.values()];
        return `Lv ${posLevel}${Math.max(...counts) > 1 ? ` ${formatCyclopediaCountRange(counts)}` : ''}`;
      });
    const row = document.createElement('div');
    row.append(
      createCyclopediaMapRow({
        mapName: roomName || getCyclopediaRoomDisplayName(roomId), floors, right: createCyclopediaStaminaCostSpan(roomId, floors), roomId, padding: '2px'
      }),
      createCyclopediaText(levels.join(', '), 'cyclopedia-creature-levels cyclopedia-muted', 'div')
    );
    regionPanels.get(regionName).body.appendChild(row);
  });
  const createNotePanel = (title, ...lines) => {
    const { panel, body } = createCyclopediaPanel(title, { className: 'cyclopedia-lined' });
    body.append(...lines.map((line) => createCyclopediaText(line, 'cyclopedia-map-note', 'div')));
    return panel;
  };
  const locationPanels = regionPanels.size
    ? [...regionPanels.values()].map(({ panel }) => panel)
    : [createNotePanel(ui('location'), ui('locationsNone'))];

  // --- Owned copies and player usage
  const lastPanels = [];
  if (isUnobtainable) {
    // Boss aliases (e.g. Hemorrhage) describe their special ability here
    const abilityNote = displayQuery.abilityNote;
    lastPanels.push(abilityNote
      ? createNotePanel(ui('specialAbility'), ...abilityNote.split('\n'))
      : createNotePanel(ui('unobtainableOne'), ui('creatureUnobtainable')));
  } else {
    const { panel: ownedPanel, body: ownedBody } = createCyclopediaPanel(ui('copies'));
    if (ownedCopies.length) {
      ownedBody.appendChild(renderOwnedCreatureList(ownedCopies, markedCopy, (selected) => {
        markedCopy = selected;
        shinyMode = isForcedShiny; // marking takes over the shiny button, and unmarking turns it off
        showPortrait(selected);
        hooks.onShinyChange?.(selected?.monster.shiny === true);
        setAwakened(selected?.status.isAwakened === true, true);
      }));
    } else {
      ownedBody.appendChild(createCyclopediaText(ui('creatureNotOwned'), 'cyclopedia-map-note', 'div'));
    }
    const { mapsByGameId, totalMaps } = getCyclopediaCreatureUsage();
    const usedOnMaps = mapsByGameId.get(monsterId);
    const { panel: usagePanel, body: usageBody } = createCyclopediaPanel(ui('playerUsage'), { className: 'cyclopedia-lined' });
    usageBody.append(
      createCyclopediaText(formatCyclopediaUsageLine(usedOnMaps?.size ?? 0, totalMaps), 'cyclopedia-map-note', 'div'),
      ...createCyclopediaUsageMapRows(usedOnMaps)
    );
    lastPanels.push(ownedPanel, usagePanel);
  }

  resetStats();
  renderAbility();

  const title = createCyclopediaWidgetTitle(name || ui('creatureInformation'));
  const tagRow = createCreatureTagRow(name);
  const container = document.createElement('div');
  container.style.cssText = 'display: flex; flex-direction: column; flex: 1 1 0; min-width: 0; min-height: 0;';
  showCyclopediaColumns(
    container,
    'cyclopedia-creature',
    createCyclopediaColumn(
      title,
      ...(tagRow ? [tagRow] : []),
      createCyclopediaGrid(statsPanel),
      basicsHost
    ),
    createCyclopediaColumn(
      createCyclopediaColumnTitle(ui('kinds.ability')),
      createCyclopediaGrid(abilityPanel),
      combatHost
    ),
    createCyclopediaColumn(
      createCyclopediaColumnTitle(isUnobtainable ? ui('info') : ui('chips.owned'), isUnobtainable ? null : FormatUtils.number(ownedCopies.length)),
      createCyclopediaGrid(...lastPanels.slice(0, 1), ...locationPanels, ...lastPanels.slice(1))
    )
  );
  return container;
}

const CYCLOPEDIA_RANKING_ROW_KEYS = ['rankPoints', 'timeSum', 'floorsSum'];
const CYCLOPEDIA_RANKING_POSITION_KEYS = {
  rankPoints: 'rankPointsPosition',
  timeSum: 'ticksPosition',
  floorsSum: 'floorsPosition'
};

function createCyclopediaSeasonsLeaderboardLink() {
  const seasonLink = document.createElement('a');
  seasonLink.href = 'https://bestiaryarena.com/seasons';
  seasonLink.target = '_blank';
  seasonLink.rel = 'noopener noreferrer';
  seasonLink.textContent = ui('viewFullSeasonsLeaderboard');
  seasonLink.className = window.BAPanelStyle.classes.button;
  seasonLink.style.cssText = 'flex: 0 0 25px; box-sizing: border-box;';
  return seasonLink;
}

function getCyclopediaRankingRowDisplay(profileData, rankingKey) {
  const entry = CYCLOPEDIA_PROFILE_VALUE[rankingKey];
  const raw = entry && typeof entry.value === 'function' ? entry.value(profileData) : profileData[rankingKey];
  const positionKey = CYCLOPEDIA_RANKING_POSITION_KEYS[rankingKey];
  const position = positionKey ? profileData[positionKey] : undefined;
  return {
    value: raw !== undefined && raw !== null ? FormatUtils.number(raw) : cyclopediaSeasonNA(),
    title: position !== undefined && position !== null ? String(position) : undefined
  };
}

function updateCyclopediaStartpageRankings(root, profileData) {
  if (!root || !profileData) return;
  const patched = patchProfileDataForActiveSeason(profileData, cyclopediaState.profileSeason || 1);
  CYCLOPEDIA_RANKING_ROW_KEYS.forEach((rankingKey) => {
    const valueEl = root.querySelector(`[data-cyclopedia-ranking-row="${rankingKey}"] .cyclopedia-stat-value`);
    if (!valueEl) return;
    const { value, title } = getCyclopediaRankingRowDisplay(patched, rankingKey);
    valueEl.textContent = value;
    valueEl.title = title || '';
  });
}

function createCyclopediaSeasonTabs(onSeasonChange) {
  const currentSeason = getLatestProfileSeason(cyclopediaState.lastStartupProfileData);
  const { bar, setActive } = window.BAPanelStyle.tabBar(
    getCyclopediaProfileSeasons().map((season) => ({
      id: String(season),
      label: ui('seasonNumber', { n: season }),
      title: season === Number(currentSeason) ? ui('currentSeason') : ''
    })),
    {
      active: String(cyclopediaState.profileSeason || 1),
      onSelect: (id) => {
        const season = Number(id);
        if (Number(cyclopediaState.profileSeason) === season) return;
        cyclopediaState.profileSeason = season;
        document.dispatchEvent(new CustomEvent('cyclopedia-season-changed', { detail: { season } }));
      }
    }
  );
  // Home and Characters both show these tabs, so a change in one reaches the other
  registerModalHandler(document, 'cyclopedia-season-changed', () => {
    setActive(String(cyclopediaState.profileSeason));
    onSeasonChange?.();
  });
  bar.style.margin = '0';
  return bar;
}

function renderCyclopediaProfileColumn(profileData) {
  const wrapper = document.createElement('div');
  Object.assign(wrapper.style, {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    minHeight: '0',
    width: '100%',
    boxSizing: 'border-box',
    gap: '2px'
  });

  const seasonTabs = createCyclopediaSeasonTabs(() => {
    updateCyclopediaStartpageRankings(wrapper, profileData);
    refreshLeaderboardCacheYourRoomsForSeason();
  });
  const playerInfo = renderCyclopediaPlayerInfo(
    patchProfileDataForActiveSeason(profileData, cyclopediaState.profileSeason || 1),
    { seasonTabs }
  );
  // The player stays in view; only the stats scroll.
  Object.assign(playerInfo.style, { flex: '1 1 0', minHeight: '0' });
  const stats = playerInfo.querySelector('.cyclopedia-stats');
  if (stats) Object.assign(stats.style, { flex: '1 1 0', minHeight: '0', overflowY: 'auto', overflowX: 'hidden' });
  wrapper.append(playerInfo, createCyclopediaSeasonsLeaderboardLink());
  return wrapper;
}

const CYCLOPEDIA_HOME_SEARCH_INPUT_ID = 'cyclopedia-home-search-input';

function focusCyclopediaHomeSearchInput() {
  const attemptFocus = (triesLeft) => {
    const input = document.getElementById(CYCLOPEDIA_HOME_SEARCH_INPUT_ID);
    if (input && input.isConnected && !input.disabled) {
      try {
        input.focus({ preventScroll: true });
      } catch (_) {}
      return;
    }
    if (triesLeft > 0) {
      setTimeout(() => attemptFocus(triesLeft - 1), 50);
    }
  };
  requestAnimationFrame(() => requestAnimationFrame(() => attemptFocus(24)));
}

/** Type filter options: "All types" first, then alphabetical by label. */
const getCyclopediaSearchTypeOptions = () => [
  ['', ui('types.all')],
  ['ability', ui('types.abilities')],
  ['creature', api.i18n.t('common.creatures')],
  ['equipment', api.i18n.t('common.equipment')],
  ['inventory', ui('tabs.inventory')],
  ['map', ui('tabs.maps')]
];

/** Catalog group label for an item key (e.g. summonScroll6 → "Summon Scrolls"). */
function cyclopediaGetInventoryCatalogLabelForItemKey(itemKey) {
  if (!itemKey) return null;
  const variants = INVENTORY_CONFIG?.variants || {};
  for (const [catalogLabel, keys] of Object.entries(variants)) {
    if (Array.isArray(keys) && keys.includes(itemKey)) return catalogLabel;
  }
  return Object.entries(INVENTORY_CONFIG?.storeTabs || {}).find(([, keys]) => keys.includes(itemKey))?.[0] || null;
}

/** True for items that only the Store category lists: its other items are also under Consumables. */
function isCyclopediaStoreOnlyItem(itemKey) {
  return GAME_KEYS.UPGRADE.includes(itemKey) || GAME_KEYS.COIN_PACK.includes(itemKey);
}

/** All item keys for a category catalog label (e.g. "Summon Scrolls" → summonScroll1…6, or a tab of the Store category). */
function cyclopediaGetInventoryKeysForCatalogLabel(catalogLabel, categoryName = '') {
  if (!catalogLabel) return [];
  const label = String(catalogLabel).trim();
  if (categoryName === CYCLOPEDIA_STORE_CATEGORY) return INVENTORY_CONFIG?.storeTabs?.[label] || [];
  const variants = INVENTORY_CONFIG?.variants || {};
  if (Array.isArray(variants[label]) && variants[label].length) {
    return variants[label].filter(Boolean);
  }
  return label ? [label] : [];
}

function resolveCyclopediaEquipmentSpriteId(equipmentName) {
  if (!equipmentName) return null;
  const gameId = resolveCyclopediaEquipmentGameId(equipmentName);
  if (gameId == null) return null;
  try {
    const eqData = globalThis.state?.utils?.getEquipment?.(gameId);
    const spriteId = Number(eqData?.metadata?.spriteId ?? gameId);
    return Number.isFinite(spriteId) ? spriteId : gameId;
  } catch {
    return gameId;
  }
}

const CYCLOPEDIA_HOME_SEARCH_ICON_PX = 32;

/** Unwrap portrait button wrappers (Equipment / Inventory tabs). */
function cyclopediaUnwrapPortrait(el) {
  if (!el?.nodeType) return null;
  if (el.tagName === 'BUTTON' && el.firstChild?.nodeType) return el.firstChild;
  return el;
}

const cyclopediaItemSheetSizes = new Map();

/** Frame width and sheet size (px) of an item sprite, from the game's own `.sprite.item.id-N` rule: some items are 64px. */
function getCyclopediaItemSheetSize(id) {
  let size = cyclopediaItemSheetSizes.get(id);
  if (!size) {
    const probe = document.createElement('div');
    probe.className = `sprite item id-${id}`;
    probe.style.cssText = 'position: absolute; visibility: hidden;';
    document.body.appendChild(probe);
    const style = getComputedStyle(probe);
    const read = (name) => parseFloat(style.getPropertyValue(name)) || 32;
    size = { frame: read('--width'), width: read('--sWidth'), height: read('--sHeight') };
    probe.remove();
    cyclopediaItemSheetSizes.set(id, size);
  }
  return size;
}

/** Spritesheets in modals need explicit ITEM background (Equipment tab / Room Hopper). */
function cyclopediaApplyItemSpriteBackground(root, spriteId, sizePx = CYCLOPEDIA_HOME_SEARCH_ICON_PX) {
  const id = Number(spriteId);
  if (!root || !Number.isFinite(id)) return;
  const spriteImg = root.querySelector?.('img.spritesheet');
  const viewport = spriteImg?.parentElement;
  const px = `${sizePx}px`;
  if (viewport) {
    viewport.style.backgroundImage = `url(/assets/ITEM/${id}.webp)`;
    const sheet = getCyclopediaItemSheetSize(id);
    const scale = sizePx / sheet.frame;
    viewport.style.backgroundSize = `${sheet.width * scale}px ${sheet.height * scale}px`;
    viewport.style.backgroundPosition = '0 0';
    viewport.style.backgroundRepeat = 'no-repeat';
    viewport.style.width = px;
    viewport.style.height = px;
    viewport.style.imageRendering = 'pixelated';
    viewport.style.flexShrink = '0';
    // The game sizes this box to the frame, which would push a 64px item out of the slot
    const box = viewport.closest('.sprite.item');
    if (box) Object.assign(box.style, { width: px, height: px });
  }
  if (spriteImg) spriteImg.style.display = 'none';
}

function cyclopediaFitPortraitBox(el, sizePx = CYCLOPEDIA_HOME_SEARCH_ICON_PX) {
  if (!el) return;
  const px = `${sizePx}px`;
  Object.assign(el.style, {
    width: px,
    height: px,
    minWidth: px,
    minHeight: px,
    maxWidth: px,
    maxHeight: px,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: '0',
    margin: '0'
  });
  const portrait = el.querySelector?.('.equipment-portrait');
  if (portrait) {
    ['width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight'].forEach((prop) => {
      portrait.style[prop] = px;
    });
  }
}

/** Remove stat icon only (keeps frame and rarity border). */
function cyclopediaStripEquipmentPortraitStat(root) {
  if (!root) return;
  const portrait = root.classList?.contains('equipment-portrait')
    ? root
    : root.querySelector?.('.equipment-portrait');
  if (!portrait) return;
  portrait.querySelector?.('img[alt="stat type"]')?.parentElement?.remove();
}

/** Remove rarity overlay and stat icon (keeps equipment frame). */
function cyclopediaStripEquipmentPortraitRarityAndStat(root) {
  if (!root) return;
  cyclopediaStripEquipmentPortraitStat(root);
  root.querySelectorAll?.('.has-rarity, [data-rarity]').forEach((el) => el.remove());
  const portrait = root.classList?.contains('equipment-portrait')
    ? root
    : root.querySelector?.('.equipment-portrait');
  if (!portrait) return;
  portrait.querySelector?.('.has-rarity')?.remove();
  portrait.querySelector?.('[data-rarity]')?.remove();
}

/** Remove stat, rarity bg, frame/slot chrome from createItemPortrait (home search). */
function cyclopediaStripEquipmentPortraitChrome(root) {
  if (!root) return;
  root.querySelectorAll?.('.container-slot').forEach((el) => {
    el.classList.remove('surface-darker', 'frame-pressed-1');
    el.style.background = 'none';
    el.style.border = 'none';
    el.style.borderImage = 'none';
  });
  cyclopediaStripEquipmentPortraitRarityAndStat(root);
  const portrait = root.classList?.contains('equipment-portrait')
    ? root
    : root.querySelector?.('.equipment-portrait');
  if (!portrait) return;
  portrait.classList.remove('frame-pressed-1', 'surface-darker');
  portrait.style.background = 'none';
  portrait.style.border = 'none';
  portrait.style.borderImage = 'none';
  portrait.setAttribute('data-noframes', 'true');
}

function cyclopediaResolveMonsterByName(creatureName) {
  if (!creatureName || typeof buildCyclopediaMonsterNameMap !== 'function') return null;
  const displayQuery = cyclopediaResolveCreatureQuery(creatureName);
  buildCyclopediaMonsterNameMap();
  const lookupName = (displayQuery.baseSpecies || creatureName).toLowerCase();
  const entry = cyclopediaState.monsterNameMap?.get?.(lookupName);
  if (!entry?.monster) {
    const fromDb = window.creatureDatabase?.findMonsterByName?.(lookupName);
    if (!fromDb) return null;
    const monsterId = displayQuery.gameId ?? fromDb.gameId;
    if (monsterId == null) return null;
    return { monster: fromDb, monsterId, forceShiny: displayQuery.forceShiny === true };
  }
  const monster = entry.monster;
  const monsterId = displayQuery.gameId ?? (monster.gameId !== undefined ? monster.gameId : entry.index);
  if (monsterId === undefined) return null;
  return { monster, monsterId, forceShiny: displayQuery.forceShiny === true };
}

/** gameId for /assets/portraits/{gameId}.png (all creatures, incl. bosses & unobtainables). */
function cyclopediaResolveMonsterGameId(creatureName) {
  const displayQuery = cyclopediaResolveCreatureQuery(creatureName);
  if (displayQuery.gameId != null) return displayQuery.gameId;
  const resolved = cyclopediaResolveMonsterByName(creatureName);
  if (resolved?.monsterId != null) return resolved.monsterId;
  const fromDb = window.creatureDatabase?.findMonsterByName?.(creatureName);
  return fromDb?.gameId ?? null;
}

/** Item sprite via createItemPortrait + metadata.spriteId (Equipment tab, item-type creatures). */
function cyclopediaCreateItemPortrait(spriteId, options = {}) {
  const { stat = 'ad', tier = 1, sizePx = CYCLOPEDIA_HOME_SEARCH_ICON_PX } = options;
  const id = Number(spriteId);
  if (!Number.isFinite(id) || !api?.ui?.components?.createItemPortrait) return null;
  try {
    let portrait = api.ui.components.createItemPortrait({ itemId: id, stat, tier });
    portrait = cyclopediaUnwrapPortrait(portrait);
    if (!portrait) return null;
    cyclopediaApplyItemSpriteBackground(portrait, id, sizePx);
    cyclopediaFitPortraitBox(portrait, sizePx);
    return portrait;
  } catch {
    return null;
  }
}

/** Creature portrait: always /assets/portraits/{gameId}.png (game dialog / Room Hopper). */
function cyclopediaCreateCreaturePortrait(creatureName, sizePx = CYCLOPEDIA_HOME_SEARCH_ICON_PX) {
  const gameId = cyclopediaResolveMonsterGameId(creatureName);
  if (gameId == null) return null;
  const displayQuery = cyclopediaResolveCreatureQuery(creatureName);
  const useShinyPortrait = displayQuery.forceShiny === true;
  try {
    const wrap = document.createElement('div');
    const px = `${sizePx}px`;
    wrap.style.cssText = `position: relative; width: ${px}; height: ${px}; flex: none; display: inline-block; overflow: hidden;`;
    const img = document.createElement('img');
    img.src = cyclopediaGetMonsterPortraitUrl(gameId, useShinyPortrait);
    img.alt = creatureName || 'creature';
    img.title = creatureName || '';
    img.className = 'pixelated';
    img.width = sizePx;
    img.height = sizePx;
    img.style.cssText = 'width: 100%; height: 100%; display: block; object-fit: contain; image-rendering: pixelated;';
    img.onerror = () => { img.style.visibility = 'hidden'; };
    wrap.appendChild(img);
    return wrap;
  } catch {
    return null;
  }
}

/** Equipment in home search — same as Equipment tab (createItemPortrait), minus stat/frame/rarity. */
function cyclopediaCreateEquipmentPortrait(equipmentName, sizePx = CYCLOPEDIA_HOME_SEARCH_ICON_PX) {
  const spriteId = resolveCyclopediaEquipmentSpriteId(equipmentName);
  if (spriteId == null) return null;
  let stat = 'ad';
  try {
    const gameId = window.BestiaryModAPI?.utility?.maps?.equipmentNamesToGameIds?.get?.(
      String(equipmentName).toLowerCase()
    );
    const eqData = gameId != null ? globalThis.state?.utils?.getEquipment?.(gameId) : null;
    if (eqData?.metadata?.stat) stat = eqData.metadata.stat;
  } catch {
    // ignore
  }
  const portrait = cyclopediaCreateItemPortrait(spriteId, { stat, tier: 1, sizePx });
  if (!portrait) return null;
  cyclopediaStripEquipmentPortraitChrome(portrait);
  return portrait;
}

/** Equipment-portrait for boosted-map overlays (32×32, tier-5 rarity border, no stat). */
function cyclopediaCreateBoostedMapEquipmentPortrait(
  equipmentName,
  sizePx = CYCLOPEDIA_HOME_SEARCH_ICON_PX
) {
  const spriteId = resolveCyclopediaEquipmentSpriteId(equipmentName);
  if (spriteId == null) return null;

  const portrait = cyclopediaCreateItemPortrait(spriteId, { stat: 'ad', tier: 5, sizePx });
  if (!portrait) return null;

  cyclopediaStripEquipmentPortraitStat(portrait);

  const equipmentPortrait = portrait.classList?.contains('equipment-portrait')
    ? portrait
    : portrait.querySelector?.('.equipment-portrait');

  if (equipmentPortrait) {
    equipmentPortrait.setAttribute('data-highlighted', 'true');
    equipmentPortrait.setAttribute('data-alive', 'false');
    equipmentPortrait.setAttribute('data-noframes', 'false');
    const px = `${sizePx}px`;
    Object.assign(equipmentPortrait.style, {
      width: px,
      height: px,
      maxWidth: px,
      maxHeight: px,
      display: 'block',
      margin: '0'
    });

    let rarityEl = equipmentPortrait.querySelector('.has-rarity, [data-rarity]');
    if (!rarityEl) {
      rarityEl = document.createElement('div');
      rarityEl.className = 'has-rarity absolute inset-0 z-1 opacity-80';
      equipmentPortrait.insertBefore(rarityEl, equipmentPortrait.firstChild);
    }
    rarityEl.setAttribute('data-rarity', '5');
  }

  return portrait;
}

/** Inventory in home search — createItemPortrait (Inventory tab), minus stat/frame/rarity/slot. */
/** Draws a small picture at a whole multiple of its true size, centred in a fixed `sizePx` box (so loading moves nothing). */
function cyclopediaFitPixelImage(img, sizePx) {
  img.style.cssText = `box-sizing: border-box; width: ${sizePx}px; height: ${sizePx}px; object-fit: contain; image-rendering: pixelated; flex-shrink: 0;`;
  img.addEventListener('load', () => {
    const { naturalWidth: width, naturalHeight: height } = img;
    const largest = Math.max(width, height);
    if (!largest) return;
    if (largest > sizePx) {
      // A few pixels too large: true size, cut at the edge. Much larger ones are scaled down to fit.
      if (largest <= sizePx + 4) img.style.objectFit = 'none';
      return;
    }
    const scale = Math.floor(sizePx / largest);
    const [x, y] = [sizePx - width * scale, sizePx - height * scale];
    img.style.padding = `${Math.floor(y / 2)}px ${Math.ceil(x / 2)}px ${Math.ceil(y / 2)}px ${Math.floor(x / 2)}px`;
  }, { once: true });
}

function cyclopediaCreateInventoryPortrait(itemKey, sizePx = CYCLOPEDIA_HOME_SEARCH_ICON_PX) {
  const icon = inventoryTooltips?.[itemKey]?.icon;
  if (!icon) return null;
  if (icon.startsWith('sprite://')) {
    const spriteId = icon.replace('sprite://', '');
    if (spriteId === '23488') {
      const px = `${sizePx}px`;
      const wrap = document.createElement('div');
      wrap.style.cssText = `width: ${px}; height: ${px}; flex: none; display: inline-flex; align-items: center; justify-content: center;`;
      const img = document.createElement('img');
      img.src = '/assets/ITEM/23488.webp';
      img.alt = localizeCyclopediaItemText('Surprise Cube');
      img.className = 'pixelated';
      img.width = sizePx;
      img.height = sizePx;
      img.style.cssText = `width: ${px}; height: ${px}; image-rendering: pixelated;`;
      wrap.appendChild(img);
      return wrap;
    }
    const portrait = cyclopediaCreateItemPortrait(spriteId, { tier: 1, sizePx });
    if (!portrait) return null;
    cyclopediaStripEquipmentPortraitChrome(portrait);
    return portrait;
  }
  const img = document.createElement('img');
  cyclopediaFitPixelImage(img, sizePx);
  img.src = icon;
  img.alt = '';
  img.className = 'pixelated';
  img.onerror = () => { img.style.visibility = 'hidden'; };
  return img;
}

/** Map list thumbnails (Maps tab). */
function cyclopediaCreateMapThumbnail(mapId, alt = '', sizePx = CYCLOPEDIA_HOME_SEARCH_ICON_PX) {
  if (!mapId) return null;
  const img = document.createElement('img');
  img.src = `/assets/room-thumbnails/${mapId}.png`;
  img.alt = alt;
  img.className = 'pixelated';
  const px = `${sizePx}px`;
  img.style.cssText = `width: ${px}; height: ${px}; object-fit: cover; flex-shrink: 0;`;
  img.onerror = () => { img.style.visibility = 'hidden'; };
  return img;
}

let _cyclopediaBoostedMapToEquipment = null;

function getCyclopediaBoostedMapToEquipmentIndex() {
  if (_cyclopediaBoostedMapToEquipment) return _cyclopediaBoostedMapToEquipment;

  const byRoomId = new Map();
  const byMapName = new Map();
  const roomNameMap = globalThis.state?.utils?.ROOM_NAME || {};
  const nameToRoomId = new Map();
  Object.entries(roomNameMap).forEach(([roomId, mapName]) => {
    if (!nameToRoomId.has(mapName)) nameToRoomId.set(mapName, roomId);
  });

  for (const [equipmentName, wiki] of Object.entries(HARDCODED_BOOSTED_MAP)) {
    if (wiki === false || typeof wiki !== 'string' || !wiki.trim()) continue;
    wiki
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((mapName) => {
        if (!byMapName.has(mapName)) byMapName.set(mapName, []);
        const byNameList = byMapName.get(mapName);
        if (!byNameList.includes(equipmentName)) byNameList.push(equipmentName);

        const roomId = nameToRoomId.get(mapName);
        if (roomId) {
          if (!byRoomId.has(roomId)) byRoomId.set(roomId, []);
          const byRoomList = byRoomId.get(roomId);
          if (!byRoomList.includes(equipmentName)) byRoomList.push(equipmentName);
        }
      });
  }

  for (const list of byMapName.values()) list.sort((a, b) => a.localeCompare(b));
  for (const list of byRoomId.values()) list.sort((a, b) => a.localeCompare(b));

  _cyclopediaBoostedMapToEquipment = { byRoomId, byMapName };
  return _cyclopediaBoostedMapToEquipment;
}

function getBoostedEquipmentForRoom(roomId, roomName) {
  const idx = getCyclopediaBoostedMapToEquipmentIndex();
  if (roomId && idx.byRoomId.has(roomId)) return idx.byRoomId.get(roomId);
  if (roomName && idx.byMapName.has(roomName)) return idx.byMapName.get(roomName);
  return [];
}

/** Opens the page of a creature or an item in the open window. */
function cyclopediaOpenPage(type, name) {
  window.cyclopediaHomeSearchNavigate?.({ type, name });
}

/** Today's possible boosted items of a map as small buttons in the corner of its picture. */
function appendCyclopediaBoostedEquipmentOverlay(picture, roomId, roomName) {
  const equipmentNames = getBoostedEquipmentForRoom(roomId, roomName);
  if (!equipmentNames.length) return;
  const overlay = document.createElement('div');
  overlay.className = 'cyclopedia-boosted-items';
  equipmentNames.forEach((equipmentName) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'focus-style-visible';
    button.title = ui('boostedMapItem', { name: equipmentName });
    button.append(cyclopediaCreateBoostedMapEquipmentPortrait(equipmentName, CYCLOPEDIA_HOME_SEARCH_ICON_PX) || '?');
    button.addEventListener('click', () => cyclopediaOpenPage('equipment', equipmentName));
    overlay.appendChild(button);
  });
  picture.appendChild(overlay);
}

/** The game's coloured rarity border (1-5) on an item slot. */
function appendCyclopediaRarityFrame(slot, rarity) {
  const frame = document.createElement('span');
  frame.className = 'has-rarity absolute inset-0 z-1 opacity-80';
  frame.dataset.rarity = rarity;
  slot.style.position = 'relative';
  slot.appendChild(frame);
}

function cyclopediaMountSearchEntryPortrait(iconSlot, result) {
  const sizePx = CYCLOPEDIA_HOME_SEARCH_ICON_PX;
  let portrait = null;
  switch (result.kind) {
    case 'map':
      if (result.target.type === 'region') {
        // A region has no picture of its own
        portrait = document.createElement('img');
        portrait.src = '/assets/icons/map.png';
        portrait.alt = '';
        portrait.className = 'pixelated';
        portrait.style.cssText = 'margin: auto; width: 22px; height: 22px; object-fit: contain;';
      } else {
        portrait = cyclopediaCreateMapThumbnail(result.target.mapId, result.label, sizePx);
      }
      break;
    case 'ability':
    case 'creature':
      portrait = cyclopediaCreateCreaturePortrait(result.label, sizePx);
      break;
    case 'equipment':
      portrait = cyclopediaCreateEquipmentPortrait(result.label, sizePx);
      break;
    case 'inventoryItem': {
      // Gazers are creatures that are listed in the inventory
      if (result.target.categoryName === CYCLOPEDIA_GAZERS_CATEGORY) {
        portrait = cyclopediaCreateCreaturePortrait(result.label, sizePx);
        break;
      }
      const { itemKey } = result.target;
      portrait = cyclopediaCreateInventoryPortrait(itemKey, sizePx);
      // Tiers of one item (diceManipulator1-5) can share a picture: the game tells them apart by the rarity frame
      const rarity = /\d$/.test(itemKey) && inventoryTooltips?.[itemKey]?.rarity;
      if (rarity) appendCyclopediaRarityFrame(iconSlot, rarity);
      break;
    }
    case 'inventoryCategory': {
      // A category has no picture of its own: show its first item
      const { categoryName } = result.target;
      const firstLabel = getCyclopediaInventoryCategories()[categoryName]?.[0];
      portrait = categoryName === CYCLOPEDIA_GAZERS_CATEGORY
        ? cyclopediaCreateCreaturePortrait(firstLabel, sizePx)
        : cyclopediaCreateInventoryPortrait(cyclopediaGetInventoryKeysForCatalogLabel(firstLabel, categoryName)[0], sizePx);
      break;
    }
    default:
      break;
  }
  if (portrait) iconSlot.appendChild(portrait);
  return !!portrait;
}

function createCyclopediaHomeSearchRow(result, onOpen) {
  const row = document.createElement('button');
  row.type = 'button';
  row.dataset.homeSearchResult = 'true';
  row.className = 'cyclopedia-result focus-style-visible frame-1 active:frame-pressed-1 surface-regular pixel-font-14 text-whiteRegular';
  row.addEventListener('click', () => onOpen(result));

  const entry = document.createElement('span');
  entry.className = 'cyclopedia-result-entry text-whiteExp';
  const icon = document.createElement('span');
  icon.className = 'cyclopedia-result-icon frame-pressed-1 surface-darker';
  cyclopediaMountSearchEntryPortrait(icon, result);
  const name = document.createElement('span');
  name.textContent = result.label;
  entry.append(icon, name);

  const type = document.createElement('span');
  type.textContent = result.kindLabel;
  const details = document.createElement('span');
  details.className = 'cyclopedia-result-details cyclopedia-muted';
  details.textContent = result.subtitle || '-';
  addCyclopediaCutOffTitle(details);
  row.append(entry, type, details);
  return row;
}

function renderCyclopediaSearchColumn() {
  const container = document.createElement('div');
  Object.assign(container.style, {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    width: '100%',
    minHeight: '0',
    height: '100%'
  });

  const searchBox = document.createElement('div');
  searchBox.className = CYCLOPEDIA_COL_CLASS;
  searchBox.style.flex = '0 0 auto';

  const { row: searchRow, input: searchInput } = createCyclopediaSearchRow({
    attrs: {
      id: CYCLOPEDIA_HOME_SEARCH_INPUT_ID,
      title: getCyclopediaHomeSearchTooltip(),
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: false,
      name: `cyclopedia-home-search-${Date.now()}`
    }
  });
  searchRow.style.padding = '4px 6px';

  let kindFilter = '';
  const kindDropdown = window.BAPanelStyle.dropdown({
    tooltip: api.i18n.t('common.type'),
    getOptions: () => getCyclopediaSearchTypeOptions().map(([value, label]) => ({ value, label })),
    getSelected: () => kindFilter,
    getLabel: (value) => getCyclopediaSearchTypeOptions().find(([option]) => option === value)?.[1] ?? '',
    onSelect: (value) => {
      kindFilter = value;
      kindDropdown.syncLabel();
      recompute();
    }
  });
  kindDropdown.element.style.width = '104px';
  registerModalHandler(document, 'click', () => kindDropdown.close());
  searchRow.appendChild(kindDropdown.element);
  searchBox.append(createCyclopediaWidgetTitle(ui('search'), { width: '100%' }), searchRow);

  const resultsBox = document.createElement('div');
  resultsBox.className = `cyclopedia-results ${CYCLOPEDIA_COL_CLASS}`;
  const header = document.createElement('div');
  header.className = 'cyclopedia-result cyclopedia-muted pixel-font-14';
  header.append(...[ui('entry'), api.i18n.t('common.type'), api.i18n.t('common.details')].map((label) => {
    const cell = document.createElement('span');
    cell.textContent = label;
    return cell;
  }));
  const list = document.createElement('div');
  list.className = 'cyclopedia-results-list';
  resultsBox.append(header, list);
  container.append(searchBox, resultsBox);

  let indexRefreshToken = 0;
  let pendingNavigateTarget = null;
  let pendingNavigatePollId = null;
  // Tracked in TimerManager so closing/unloading the modal cancels a pending search.
  let searchDebounceTimer = null;
  function cancelPendingSearch() {
    TimerManager.remove(searchDebounceTimer);
    searchDebounceTimer = null;
  }

  function abortBackgroundWorkForPriorityNavigation() {
    indexRefreshToken++;
    cancelPendingSearch();
    CyclopediaHomeSearch.abortIndexing();
  }

  function requestPriorityNavigate(target) {
    abortBackgroundWorkForPriorityNavigation();
    pendingNavigateTarget = target;
    try {
      const navNow = typeof window !== 'undefined' ? window.cyclopediaHomeSearchNavigate : null;
      if (typeof navNow === 'function') {
        pendingNavigateTarget = null;
        navNow(target);
        return;
      }
    } catch { /* ignore */ }
    try { openCyclopediaModal({ fromHomeSearch: true, force: true }); } catch { /* ignore */ }
    if (pendingNavigatePollId) return;
    const startedAt = Date.now();
    const poll = () => {
      pendingNavigatePollId = null;
      if (!pendingNavigateTarget) return;
      let nav = null;
      try { nav = typeof window !== 'undefined' ? window.cyclopediaHomeSearchNavigate : null; } catch { nav = null; }
      if (typeof nav === 'function') {
        const t = pendingNavigateTarget;
        pendingNavigateTarget = null;
        nav(t); // logs its own failures
        return;
      }
      if (Date.now() - startedAt > 5000) {
        pendingNavigateTarget = null;
        return;
      }
      pendingNavigatePollId = setTimeout(poll, 50);
    };
    pendingNavigatePollId = setTimeout(poll, 50);
  }

  function openResult(result) {
    requestPriorityNavigate(result.target);
  }

  function setTableMessage(text) {
    const message = document.createElement('div');
    message.className = 'pixel-font-14 text-whiteRegular';
    message.style.cssText = 'padding: 16px 8px; text-align: center;';
    message.textContent = text;
    header.style.display = 'none';
    list.replaceChildren(message);
  }

  function renderTableRows(results) {
    header.style.display = '';
    list.replaceChildren(...results.map((result) => createCyclopediaHomeSearchRow(result, openResult)));
  }

  function renderResults(query) {
    const qTrim = query.trim();
    if (qTrim.length < 2) {
      setTableMessage(ui('emptyStateMinChars'));
      return;
    }

    // Ability and equipment texts are read in the background; show what is known now and refresh once they are in.
    const isIndexing = qTrim.length >= 3 && !CyclopediaHomeSearch.isIndexReady();
    if (isIndexing) {
      const token = ++indexRefreshToken;
      CyclopediaHomeSearch.ensureIndexReady().then((ready) => {
        if (ready && token === indexRefreshToken && searchInput.value === query) renderResults(query);
      });
    }

    const results = CyclopediaHomeSearch.search(query, kindFilter);
    if (results.length) renderTableRows(results);
    else setTableMessage(isIndexing ? ui('indexingAbility') : ui('noResults'));
  }

  const recompute = () => renderResults(searchInput.value || '');

  searchInput.addEventListener('input', () => {
    cancelPendingSearch();
    searchDebounceTimer = setTimeout(() => {
      cancelPendingSearch();
      recompute();
    }, 150);
    TimerManager.add(searchDebounceTimer);
  });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      list.querySelector('[data-home-search-result="true"]')?.click();
    }
  });
  setTableMessage(ui('emptyStateMinChars'));

  CyclopediaHomeSearch.startEquipmentIndexing();

  return container;
}

/** BIS equipment max: one tier-5 roll per stat (hp, ad, ap) for each non-event equipment in the catalog. */
function getBisEquipmentMaxFromDatabase() {
  const db = window.equipmentDatabase;
  const progressNames = typeof db?.getBisProgressEquipmentNames === 'function'
    ? db.getBisProgressEquipmentNames(getCyclopediaAllEquipmentNames())
    : getCyclopediaAllEquipmentNames().filter((name) => !db?.isEventEquipmentName?.(name));
  if (progressNames.length > 0) {
    return progressNames.length * 3;
  }
  return null; // equipment database not ready yet: shown as '?'
}

/** Obtainable species names for Perfect/Shiny progress (excludes event/gazer species; see creature-database getShinyProgressCreatureNames). */
function getObtainableCreatureNames() {
  const db = window.creatureDatabase;
  if (typeof db?.getShinyProgressCreatureNames === 'function') {
    return db.getShinyProgressCreatureNames();
  }
  return (db?.ALL_CREATURES || []).filter((name) => {
    if (!name || HIDE_FROM_CYCLOPEDIA.includes(name)) return false;
    if (typeof db?.isEventCreatureName === 'function' && db.isEventCreatureName(name)) return false;
    if (typeof db?.isGazerCreatureName === 'function' && db.isGazerCreatureName(name)) return false;
    if (typeof db?.creatureHasShinyVariant === 'function' && !db.creatureHasShinyVariant(name)) return false;
    return true;
  });
}

function getObtainableCreatureCountFromDatabase() {
  return getObtainableCreatureNames().length;
}

function getCreatureNameByGameId(gameId) {
  const db = window.creatureDatabase;
  const monster = db?.findMonsterByGameId ? db.findMonsterByGameId(gameId) : getGameMonster(gameId);
  return monster?.metadata?.name;
}

/** The signed-in player's live monsters when `profile` is theirs, else null (other players' monsters aren't known). */
function getOwnProfileMonsters(profile) {
  const ctx = globalThis.state?.player?.getSnapshot?.()?.context;
  if (profile?.name && ctx?.name && profile.name === ctx.name && Array.isArray(ctx.monsters)) {
    return ctx.monsters;
  }
  return null;
}

/** Unique obtainable species (gameId) with at least one shiny owned; event/gazer shinies excluded. */
function countUniqueObtainableShinyCreatureGameIds(monsters) {
  if (!Array.isArray(monsters)) return 0;
  const obtainableLower = new Set(getObtainableCreatureNames().map((n) => n.toLowerCase()));
  const ids = new Set();
  for (const m of monsters) {
    if (!m || m.shiny !== true || m.gameId == null) continue;
    const name = getCreatureNameByGameId(m.gameId);
    if (name && obtainableLower.has(name.toLowerCase())) {
      ids.add(m.gameId);
    }
  }
  return ids.size;
}

/** Unique event species names with at least one shiny owned; excluded from shiny progress total. */
function getUniqueOwnedEventShinyCreatureNames(monsters) {
  if (!Array.isArray(monsters)) return [];
  const db = window.creatureDatabase;
  const namesByGameId = new Map();
  for (const m of monsters) {
    if (!m || m.shiny !== true || m.gameId == null) continue;
    const name = (typeof db?.getDisplayNameForOwnedMonster === 'function' && db.getDisplayNameForOwnedMonster(m))
      || getCreatureNameByGameId(m.gameId);
    if (name && typeof db?.isEventCreatureName === 'function' && db.isEventCreatureName(name)) {
      namesByGameId.set(m.gameId, name);
    }
  }
  return [...namesByGameId.values()].sort((a, b) => a.localeCompare(b));
}

/** Unique event species (gameId) with at least one shiny owned; excluded from shiny progress total. */
function countUniqueEventShinyCreatureGameIds(monsters) {
  return getUniqueOwnedEventShinyCreatureNames(monsters).length;
}


/**
 * The game's Codex card catalog (docs/game_state.md, "Codex"). Read from the game's webpack module found by
 * its source ("Unknown codex availability"); exports are matched by shape, not by minified name, so a rename
 * does not break it. Holds the Codex view rows per category (`{ group, card, codexAvailability }`), the game's
 * own progress resolver (`wM`) and its region-completion check (`Up` / `xY`). Only a hit is cached; null when the
 * game's modules cannot be read. `resolver` / `regions` may be null on their own: totals still work without them.
 */
const CYCLOPEDIA_CODEX_VIEW = ['outfit', 'mount', 'monster', 'equip', 'room', 'backpack'];
const CYCLOPEDIA_CODEX_STORED = { outfit: 'outfitId', mount: 'mountId', monster: 'gameId', backpack: 'spriteId' };
const CYCLOPEDIA_CODEX_MAX_TRIES = 3;
let cyclopediaCodexCatalog = null;
let cyclopediaCodexTries = 0;

function getCyclopediaCodexCatalog() {
  if (cyclopediaCodexCatalog) return cyclopediaCodexCatalog;
  if (cyclopediaCodexTries >= CYCLOPEDIA_CODEX_MAX_TRIES) return null;
  cyclopediaCodexTries++;
  try {
    const registry = window.webpackChunk_N_E;
    if (!Array.isArray(registry) || typeof registry.push !== 'function') return null;
    let webpackRequire = null;
    registry.push([['cyclopedia-codex-probe-' + Date.now()], {}, (req) => { webpackRequire = req; }]);
    if (typeof webpackRequire !== 'function') return null;
    const factories = webpackRequire.m || {};
    const sourceHas = (id, text) => typeof factories[id] === 'function' && String(factories[id]).includes(text);
    const moduleId = Object.keys(factories).find((id) => sourceHas(id, 'Unknown codex availability'));
    if (moduleId === undefined) return null;
    const exp = webpackRequire(moduleId);
    const rows = Object.values(exp || {}).find((value) => value && typeof value === 'object'
      && CYCLOPEDIA_CODEX_VIEW.every((key) => Array.isArray(value[key])));
    if (!rows) return null;
    const resolver = Object.values(exp).find((value) => typeof value === 'function' && String(value).includes('Unknown codex card source')) ?? null;
    // The game's own "owned creatures grouped per creature" builder (found by shape: it names rarityLevel and hundo).
    const ownedMonsters = Object.values(exp).find((value) => typeof value === 'function' && value !== resolver
      && String(value).includes('rarityLevel') && String(value).includes('hundo')) ?? null;
    let regions = null;
    for (const id of Object.keys(factories)) {
      if (!sourceHas(id, 'Up:function') || !sourceHas(id, 'xY:function')) continue;
      try {
        const regionExports = webpackRequire(id);
        if (Array.isArray(regionExports?.Up) && typeof regionExports.xY === 'function' && Array.isArray(regionExports.Up[0]?.rooms)) {
          regions = regionExports;
          break;
        }
      } catch (_) { /* try the next candidate */ }
    }
    const catalog = { rows, resolver, ownedMonsters, regions, ids: {}, packIds: {} };
    for (const [category, idKey] of Object.entries(CYCLOPEDIA_CODEX_STORED)) {
      // Rows with source "codex" are the cards stored in player.codex; the others (owned creatures, regions) are derived.
      const cards = rows[category].filter((row) => row?.card?.source === 'codex' && Number.isFinite(Number(row.card[idKey])));
      catalog.ids[category] = cards.map((row) => Number(row.card[idKey]));
      catalog.packIds[category] = new Set(cards.filter((row) => row.codexAvailability === 'pack').map((row) => Number(row.card[idKey])));
    }
    if (!Object.values(catalog.ids).some((ids) => ids.length > 0)) return null;
    cyclopediaCodexCatalog = catalog;
    return catalog;
  } catch (error) {
    console.warn('[Cyclopedia] Codex catalog unavailable:', error);
    return null;
  }
}

// The owned-creature grouping for the Codex resolver lives in content/client.js (window.BACodexOwned).

const CYCLOPEDIA_CODEX_ROWS = [
  { key: 'codexOutfits', category: 'outfit', icon: '/assets/icons/outfits.png' },
  { key: 'codexMounts', category: 'mount', icon: '/assets/icons/mount.png' },
  { key: 'codexCreatures', category: 'monster', icon: '/assets/icons/creature.png' },
  { key: 'codexEquipment', category: 'equip', icon: '/assets/icons/equips.png' },
  { key: 'codexMaps', category: 'room', icon: '/assets/icons/map.png' },
  { key: 'codexBackpacks', category: 'backpack', icon: '/assets/icons/bag.png' }
];

/**
 * Codex progress for the Home profile column, counted like the game's own Codex dialog: per category, `total`
 * leaves out exclusive cards while `owned` includes the exclusives you hold (so it can exceed `total`), and the
 * headline `all` counts non-exclusive cards only. Every category goes through the game's resolver. Your own
 * profile reads the live state (minus what Outfiter unlocked locally); another player's comes from `profileData.codexData` (their profile page data, see
 * CyclopediaApi.fetchProfilePage) plus their profile monsters and equips. Without the resolver or that data it falls
 * back to your own outfit and mount cards, or null for other players. Returns null when the catalog is unreadable.
 */
function getCyclopediaCodexProgress(profileData) {
  const catalog = getCyclopediaCodexCatalog();
  if (!catalog) return null;
  const ctx = globalThis.state?.player?.getSnapshot?.()?.context;
  const own = !!(ctx?.codex && profileData?.name && ctx.name === profileData.name);
  const total = (category) => catalog.rows[category].filter((row) => row.codexAvailability !== 'exclusive').length;
  // Outfiter's "unlock all" writes outfits and mounts you lack into your live Codex: leave those out.
  const ownCodex = own ? { ...ctx.codex } : null;
  for (const category of own ? ['outfit', 'mount'] : []) {
    ownCodex[category] = Object.fromEntries(Object.entries(ctx.codex[category] ?? {})
      .filter(([id]) => !window.Outfiter?.isAdded?.(category, id)));
  }

  let resolve = null;
  try {
    if (catalog.resolver && own && catalog.regions) {
      const completedRegions = new Set(catalog.regions.Up.map((region) => region.id).filter((id) => catalog.regions.xY(id, ctx)));
      resolve = catalog.resolver({ codex: ownCodex, monsters: ctx.monsters, ownedMonsters: window.BACodexOwned.owned(catalog, ctx.monsters), equips: ctx.equips, rooms: ctx.rooms, completedRegions, highscoreRoomIds: new Set() });
    } else if (catalog.resolver && !own && profileData?.codexData?.codex) {
      const data = profileData.codexData;
      const visibleMonsters = (profileData.monsters ?? []).filter((monster) => !monster.hidden);
      resolve = catalog.resolver({
        codex: data.codex,
        monsters: visibleMonsters,
        ownedMonsters: window.BACodexOwned.owned(catalog, visibleMonsters),
        equips: profileData.equips ?? [],
        rooms: data.rooms ?? {},
        completedRegions: new Set(data.completedRegionIds ?? []),
        highscoreRoomIds: new Set(data.highscoreRoomIds ?? [])
      });
    }
  } catch (error) {
    console.warn('[Cyclopedia] Codex progress resolver failed:', error);
  }
  if (!resolve && !own) return null;

  let allOwned = 0;
  let allTotal = 0;
  let allExclusive = 0;
  const rows = [];
  for (const { key, category, icon } of CYCLOPEDIA_CODEX_ROWS) {
    let owned = null;
    let exclusive = 0;
    if (resolve) {
      owned = 0;
      for (const row of catalog.rows[category]) {
        if (resolve(row.card).count > 0) {
          if (row.codexAvailability === 'exclusive') exclusive++;
          else { owned++; allOwned++; }
        }
      }
    } else if (category === 'outfit' || category === 'mount') {
      const have = new Set(Object.keys(ownCodex[category] ?? {}).map(Number));
      owned = 0;
      for (const row of catalog.rows[category]) {
        const id = Number(row.card?.[CYCLOPEDIA_CODEX_STORED[category]]);
        if (!have.has(id)) continue;
        if (row.codexAvailability === 'exclusive') exclusive++;
        else owned++;
      }
    }
    if (owned === null) continue;
    allExclusive += exclusive;
    allTotal += total(category);
    rows.push({ key, icon, owned, total: total(category), exclusive });
  }
  if (rows.length === 0) return null;
  const all = resolve ? { key: 'codexAll', icon: '/assets/icons/codex.png', owned: allOwned, total: allTotal, exclusive: allExclusive } : null;
  // Spares: copies above the first of each pack card (what can be sharded or traded), from the same codex counts.
  const heldCodex = own ? ownCodex : profileData?.codexData?.codex;
  let spares = null;
  if (heldCodex) {
    spares = 0;
    for (const category of Object.keys(CYCLOPEDIA_CODEX_STORED)) {
      for (const id of catalog.packIds[category]) spares += Math.max(0, (heldCodex[category]?.[id] ?? 0) - 1);
    }
  }
  return { all, rows, spares };
}

/** Completed-raids max, same formula as the native /profile page: raid rooms with the ladder enabled. */
function getStaticRaidsMaxFromDatabase() {
  const count = (globalThis.state?.utils?.ROOMS ?? []).filter((r) => r.raid && !r.ladderDisabled).length;
  return count > 0 ? count : null;
}

/** Explored-maps max, same formula as the native /profile page: ladder-enabled rooms that are not raids. */
function getExploredMapsMaxFromDatabase() {
  const rooms = globalThis.state?.utils?.ROOMS ?? [];
  const count = rooms.filter((r) => !r.ladderDisabled && !r.raid).length;
  return count > 0 ? count : null;
}

const CYCLOPEDIA_PROGRESS_STATS = [
  { key: 'perfectCreatures', icon: '/assets/icons/enemy.png', max: getObtainableCreatureCountFromDatabase },
  { key: 'shinyCreatures', icon: CYCLOPEDIA_ASSETS.shinyStar, max: getObtainableCreatureCountFromDatabase },
  { key: 'bisEquipments', icon: '/assets/icons/equips.png', max: getBisEquipmentMaxFromDatabase },
  { key: 'raids', icon: '/assets/icons/raid.png', max: getStaticRaidsMaxFromDatabase },
  { key: 'exploredMaps', icon: '/assets/icons/map.png', max: getExploredMapsMaxFromDatabase }
];

const CYCLOPEDIA_PROFILE_VALUE = {
  shell: { value: d => d.shell },
  tasks: { value: d => d.tasks },
  playCount: { value: d => d.playCount },
  perfectCreatures: { value: d => d.perfectMonsters },
  shinyCreatures: {
    value: (d) => {
      const own = getOwnProfileMonsters(d);
      if (own) return countUniqueObtainableShinyCreatureGameIds(own);
      if (typeof d.uniqueShinyCreatures === 'number') return d.uniqueShinyCreatures;
      return null;
    }
  },
  shinyEventCreatures: {
    value: (d) => {
      const own = getOwnProfileMonsters(d);
      return own ? countUniqueEventShinyCreatureGameIds(own) : null;
    }
  },
  shinyEventCreatureNames: {
    value: (d) => {
      const own = getOwnProfileMonsters(d);
      return own ? getUniqueOwnedEventShinyCreatureNames(own) : null;
    }
  },
  bisEquipments: { value: d => d.bisEquips },
  raids: { value: d => d.raids },
  exploredMaps: { value: d => d.maps },
  rankPoints: { value: d => d.rankPoints },
  timeSum: { value: d => d.ticks },
  floorsSum: { value: d => d.floors },
  createdAt: { value: d => FormatUtils.date(d.createdAt) },
  level: { value: d => (typeof d.exp === 'number' ? Math.floor(d.exp / 400) + 1 : '?') },
  xp: { value: d => d.exp },
  name: { value: d => d.name },
  premium: { value: d => (d.premium ? ui('statusPremium') : ui('statusFree')) },
  loyaltyPoints: { value: d => d.loyaltyPoints }
};

function renderCyclopediaPlayerInfo(profileData, options = {}) {
  try {
    const { showShinyCreatures = true, seasonTabs = null, titleEl = createCyclopediaWidgetTitle(ui('playerInformation')) } = options;
    if (profileData && profileData.json) profileData = profileData.json;
    if (!profileData) {
      const div = document.createElement('div');
      div.innerHTML = `<span style="color: #ff6666;">${ui('noProfileData')}</span>`;
      return div;
    }

  function getProfileValue(key) {
    if (CYCLOPEDIA_PROFILE_VALUE[key] && typeof CYCLOPEDIA_PROFILE_VALUE[key].value === 'function') {
      return CYCLOPEDIA_PROFILE_VALUE[key].value(profileData);
    }
    return profileData[key] !== undefined ? profileData[key] : '-';
  }

  const stats = document.createElement('div');
  stats.className = `cyclopedia-stats ${CYCLOPEDIA_COL_CLASS}`;
  const statsGrid = createCyclopediaGrid();
  stats.appendChild(statsGrid);
  let section = null;

  /** Starts a panel; the rows added next go into it. */
  function addSection(label) {
    const { panel, body } = createCyclopediaPanel(label, { className: 'cyclopedia-lined' });
    statsGrid.appendChild(panel);
    section = body;
  }

  function addRow({ label, icon, value, title, maxed = false, rankingKey, valueSuffix }) {
    const row = document.createElement('div');
    row.className = 'cyclopedia-stat';
    if (rankingKey) row.dataset.cyclopediaRankingRow = rankingKey;
    const iconEl = document.createElement('span');
    iconEl.className = 'cyclopedia-stat-icon';
    const img = document.createElement('img');
    img.alt = '';
    img.src = icon;
    img.className = 'pixelated';
    iconEl.appendChild(img);
    const labelEl = document.createElement('span');
    labelEl.className = 'cyclopedia-stat-label';
    labelEl.textContent = label;
    const valueEl = document.createElement('span');
    valueEl.className = `cyclopedia-stat-value ${maxed ? 'cyclopedia-gold' : 'text-whiteExp'}`;
    valueEl.textContent = value;
    if (title) valueEl.title = title;
    if (valueSuffix) {
      const suffixEl = document.createElement('span');
      suffixEl.textContent = valueSuffix.text;
      if (valueSuffix.title) suffixEl.title = valueSuffix.title;
      valueEl.appendChild(suffixEl);
    }
    row.append(iconEl, labelEl, valueEl);
    section.appendChild(row);
  }

  const container = document.createElement('div');
  container.className = 'cyclopedia-profile';

  const infoContent = document.createElement('div');
  infoContent.className = `cyclopedia-profile-head ${CYCLOPEDIA_COL_CLASS}`;
  infoContent.appendChild(titleEl);
  const topGrid = document.createElement('div');
  topGrid.className = 'pixel-font-16 grid grid-cols-[min-content_1fr] items-center gap-2';
  topGrid.style.padding = '6px';
  const avatarSlot = document.createElement('div');
  avatarSlot.className = 'container-slot surface-darker relative p-0.5';
  const avatarWrap = document.createElement('div');
  avatarWrap.className = 'relative z-1 h-sprite w-sprite';
  const avatarImg = document.createElement('img');
  avatarImg.src = 'https://bestiaryarena.com/assets/logo.png';
  avatarImg.alt = ui('playerIconAlt');
  const avatarSize = 32;
  avatarImg.width = avatarSize;
  avatarImg.height = avatarSize;
  avatarImg.style.width = avatarSize + 'px';
  avatarImg.style.height = avatarSize + 'px';
  avatarImg.style.display = 'block';
  avatarImg.style.margin = 'auto';
  avatarImg.className = 'pixelated';
  avatarWrap.appendChild(avatarImg);
  avatarSlot.appendChild(avatarWrap);
  topGrid.appendChild(avatarSlot);
  // The player's real outfit (and mount) replaces the logo once drawn. Your own profile reads the live player
  // state, so a local-only Outfiter outfit shows; anyone else's comes from the profile data. No Outfiter: logo stays.
  if (typeof window.Outfiter?.renderOutfit === 'function') {
    const own = globalThis.state?.player?.getSnapshot?.().context;
    const src = own?.name && own.name === profileData.name ? own : profileData;
    if (src.outfitId != null) {
      const canvas = document.createElement('canvas');
      window.Outfiter.renderOutfit(
        canvas,
        src.outfitId,
        { head: src.head, body: src.body, legs: src.legs, feet: src.feet },
        src.mountId ?? null
      ).then((drawn) => {
        if (!drawn || !avatarWrap.isConnected) return;
        // Native size, like the game's own outfit canvas: the 64px sprite sits bottom-right and overflows the 32px slot.
        canvas.className = 'pixelated absolute bottom-0 right-0';
        canvas.setAttribute('aria-label', ui('playerIconAlt'));
        avatarImg.replaceWith(canvas);
      });
    }
  }
  const nameCol = document.createElement('div');
  nameCol.className = 'truncate pb-px pr-0.5';
  const nameP = document.createElement('p');
  nameP.className = 'line-clamp-1 text-whiteExp animate-in fade-in';
  nameP.textContent = getProfileValue('name') || ui('stats.name');
  nameCol.appendChild(nameP);
  const levelRow = document.createElement('div');
  levelRow.className = 'flex justify-between gap-2';
      levelRow.title = FormatUtils.number(getProfileValue('xp')) + ' exp';
  const levelLabel = document.createElement('span');
  levelLabel.className = 'pixel-font-14 text-whiteRegular';
  levelLabel.textContent = api.i18n.t('common.level');
  const levelValue = document.createElement('span');
  levelValue.className = 'text-whiteExp animate-in fade-in';
      levelValue.textContent = FormatUtils.number(getProfileValue('level'));
  levelRow.appendChild(levelLabel);
  levelRow.appendChild(levelValue);
  nameCol.appendChild(levelRow);
  const expBarWrap = document.createElement('div');
  expBarWrap.className = 'frame-pressed-1';
  const expBarOuter = document.createElement('div');
  expBarOuter.className = 'relative h-1 w-full bg-black';
  const expBarInnerWrap = document.createElement('div');
  expBarInnerWrap.className = 'absolute left-0 top-0 flex h-full w-full';
  const expBarFill = document.createElement('div');
  expBarFill.className = 'h-full shrink-0 bg-expBar';
  let exp = getProfileValue('xp');
  let expBarWidth = 0;
  if (typeof exp === 'number' && exp > 0) {
    expBarWidth = Math.min(100, Math.round((exp % 400) / 400 * 100));
  }
  expBarFill.style.width = expBarWidth + '%';
  expBarInnerWrap.appendChild(expBarFill);
  expBarOuter.appendChild(expBarInnerWrap);
  expBarWrap.appendChild(expBarOuter);
  nameCol.appendChild(expBarWrap);
  topGrid.appendChild(nameCol);
  infoContent.appendChild(topGrid);
  let loyaltyPoints = getProfileValue('loyaltyPoints');
  // Only fallback to current user's game state if we're displaying the current user's own profile
  // For searched players, we should only show what's available from the API
  if ((loyaltyPoints === '-' || loyaltyPoints === undefined) && profileData.name === globalThis.state?.player?.getSnapshot?.()?.context?.name) {
    loyaltyPoints = globalThis.state?.player?.getSnapshot?.()?.context?.loyaltyPoints ?? '-';
  }
  const facts = document.createElement('div');
  facts.className = 'cyclopedia-profile-facts pixel-font-14';
  facts.append(...[
    [ui('stats.createdAt'), getProfileValue('createdAt'), 'text-whiteExp'],
    [api.i18n.t('common.status'), getProfileValue('premium'), profileData.premium ? 'text-ally' : 'text-villain'],
    [ui('loyaltyPoints'), FormatUtils.number(loyaltyPoints), 'text-whiteExp']
  ].map(([label, value, valueClass]) => {
    const fact = document.createElement('div');
    fact.className = 'frame-pressed-1 surface-darker';
    const labelEl = document.createElement('div');
    labelEl.className = 'cyclopedia-muted';
    labelEl.textContent = label;
    const valueEl = document.createElement('div');
    valueEl.className = valueClass;
    valueEl.textContent = value;
    fact.append(labelEl, valueEl);
    return fact;
  }));
  infoContent.appendChild(facts);
  container.append(infoContent, stats);

  addSection(ui('currentTotal'));
  addRow({ label: ui('stats.shell'), icon: '/assets/icons/shell-count.png', value: (getProfileValue('shell') !== undefined ? FormatUtils.number(getProfileValue('shell')) + 'x' : '-') });
  addRow({ label: ui('stats.tasks'), icon: '/assets/icons/task-count.png', value: (getProfileValue('tasks') !== undefined ? FormatUtils.number(getProfileValue('tasks')) + 'x' : '-') });
  addRow({ label: ui('stats.playCount'), icon: '/assets/icons/match-count.png', value: (getProfileValue('playCount') !== undefined ? FormatUtils.number(getProfileValue('playCount')) + 'x' : '-') });

  addSection(ui('progress'));
  const progressStats = showShinyCreatures
    ? CYCLOPEDIA_PROGRESS_STATS
    : CYCLOPEDIA_PROGRESS_STATS.filter((stat) => stat.key !== 'shinyCreatures');

  progressStats.forEach(stat => {
    const val = getProfileValue(stat.key);
    const maxVal = (typeof stat.max === 'function' ? stat.max() : stat.max) ?? '?';
    const isMax = typeof val === 'number' && val === maxVal;
    let valueStr = (val === null || val === undefined || val === '-')
      ? `-/${maxVal}`
      : `${FormatUtils.number(val)}/${maxVal}`;
    let valueSuffix;
    if (stat.key === 'shinyCreatures' && typeof val === 'number') {
      const eventShinyNames = getProfileValue('shinyEventCreatureNames');
      const eventShinyCount = Array.isArray(eventShinyNames)
        ? eventShinyNames.length
        : getProfileValue('shinyEventCreatures');
      if (typeof eventShinyCount === 'number' && eventShinyCount > 0) {
        valueSuffix = {
          text: ` (+${FormatUtils.number(eventShinyCount)})`,
          title: Array.isArray(eventShinyNames) && eventShinyNames.length
            ? eventShinyNames.join('\n')
            : undefined
        };
      }
    }
    addRow({
      label: ui(`stats.${stat.key}`),
      icon: stat.icon,
      value: valueStr,
      valueSuffix,
      maxed: isMax
    });
  });

  const codexProgress = getCyclopediaCodexProgress(profileData);
  if (codexProgress) {
    addSection(api.i18n.t('common.codex'));
    [codexProgress.all, ...codexProgress.rows].filter(Boolean).forEach((row) => {
      addRow({
        label: ui(`stats.${row.key}`),
        icon: row.icon,
        value: `${FormatUtils.number(row.owned)}/${FormatUtils.number(row.total)}`,
        valueSuffix: row.exclusive > 0 ? { text: ` (+${FormatUtils.number(row.exclusive)})`, title: ui('codexExclusiveTitle') } : undefined,
        title: row.key === 'codexAll' ? ui('codexAllTitle') : undefined,
        maxed: row.owned >= row.total
      });
    });
    if (codexProgress.spares !== null) {
      addRow({
        label: ui('stats.codexSpares'),
        icon: '/assets/icons/codex.png',
        value: FormatUtils.number(codexProgress.spares),
        title: ui('codexSparesTitle')
      });
    }
  }

  addSection(ui('rankings'));
  if (seasonTabs) section.appendChild(seasonTabs);
  for (const [rankingKey, icon] of [
    ['rankPoints', '/assets/icons/star-tier.png'],
    ['timeSum', '/assets/icons/speed.png'],
    ['floorsSum', '/assets/icons/floors.png']
  ]) {
    addRow({ label: ui(`stats.${rankingKey}`), icon, rankingKey, ...getCyclopediaRankingRowDisplay(profileData, rankingKey) });
  }
  return container;
  } catch (error) {
    console.error('[Cyclopedia] Error rendering player info:', error);
    const fallbackDiv = document.createElement('div');
    fallbackDiv.style.padding = '24px';
    fallbackDiv.style.color = '#ff6666';
    fallbackDiv.textContent = ui('noProfileData');
    return fallbackDiv;
  }
}

// =======================
// 10. Tab Implementations
// =======================

// --- 10b. Maps Tab ---

/**
 * Room-script rules for a room, read from its live floor files (mapsDatabase.getRoomScriptNotes),
 * as `{ label, rows }` groups, e.g. `{ label: 'Floors 6-10', rows: [...] }` (`label` and the floors are
 * null for single-board rooms). A note separates distinct abilities with a newline, one row each.
 */
function getMapMechanicGroups(roomId) {
  const notes = mapsDbRef.getRoomScriptNotes?.(roomId) ?? [];
  return notes.map(({ text, firstFloor, lastFloor }) => ({
    label: firstFloor == null ? null
      : (firstFloor === lastFloor ? `${api.i18n.t('common.floor')} ${firstFloor}` : ui('floorRange', { from: firstFloor, to: lastFloor })),
    firstFloor,
    lastFloor,
    rows: text.split('\n')
  }));
}

/** King of the Hill rooms have no highscores: the game stores placeholder bests (9600 ticks, rank 0) for them. */
function isKingOfTheHillRoom(room) {
  return room?.type === 'king';
}

const CYCLOPEDIA_MAX_FLOOR = 15;
/** Enemies have this value in all five genes on floor 0; each floor adds FLOOR_STEP_PERCENT of it (the step is checked by tools/check-database-names.mjs). */
const ENEMY_BASE_GENE = 20;
/** Enemies are awakened from this floor on. Checked by tools/check-database-names.mjs. */
const ENEMY_AWAKEN_FLOOR = 11;

const getCyclopediaRunKinds = () => [
  { id: 'speedrun', title: ui('runTables.speedrun'), columns: [api.i18n.t('common.time')] },
  { id: 'rank', title: ui('runTables.rank'), columns: [ui('rank'), api.i18n.t('common.time')] },
  { id: 'floor', title: ui('runTables.floor'), columns: [api.i18n.t('common.floor'), api.i18n.t('common.time')] }
];
/** Record columns of the Maps tab. `title` says what the numbers from formatCyclopediaRoomBests() are. */
const getMapRecordBlocks = () => [
  { key: 'time', label: ui('speedrun'), icon: '/assets/icons/speed.png', title: ui('recordTitles.time') },
  { key: 'rank', label: ui('stats.rankPoints'), icon: '/assets/icons/grade.png', title: ui('recordTitles.rank') },
  { key: 'floor', label: api.i18n.t('common.floors'), icon: '/assets/icons/floors.png', title: ui('recordTitles.floor') }
];
const CYCLOPEDIA_RUNS_SHOWN = 5;

function createCyclopediaText(text, className = '', tag = 'span') {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

/** A game icon. `title` is its tooltip: pass '' where the row or the text beside it already says it. */
function createCyclopediaIcon(src, alt = '', title = alt) {
  const img = document.createElement('img');
  img.src = src;
  img.alt = alt;
  if (title) img.title = title;
  img.className = 'pixelated';
  return img;
}

/** Shows the whole text as a tooltip, but only while the column cuts it off. */
function addCyclopediaCutOffTitle(el) {
  el.addEventListener('mouseenter', () => { el.title = el.scrollWidth > el.clientWidth ? el.textContent : ''; });
  return el;
}

/** Text that is a link: a plain button that is underlined on hover. */
function createCyclopediaLink(text, title, onClick, className = '') {
  const link = createCyclopediaText(text, `cyclopedia-link focus-style-visible ${className}`, 'button');
  link.type = 'button';
  link.title = title;
  link.addEventListener('click', onClick);
  return link;
}

function createCyclopediaButton(text, onClick) {
  const button = createCyclopediaText(text, window.BAPanelStyle.classes.button, 'button');
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

/**
 * Grid of framed panels: 6 columns with one gap everywhere. A panel takes `span` columns (2 = a third, 3 = half, 6 = full width).
 */
function createCyclopediaGrid(...panels) {
  const grid = document.createElement('div');
  grid.className = 'cyclopedia-grid pixel-font-14 text-whiteRegular';
  grid.append(...panels);
  return grid;
}

/** Framed panel with a header strip, for createCyclopediaGrid(). `note`: element at the right of the header. Returns `{ panel, body }`. */
function createCyclopediaPanel(title, { icon = null, note = null, span = 6, className = '' } = {}) {
  const panel = document.createElement('section');
  panel.className = `cyclopedia-panel cyclopedia-panel-${span} frame-1 surface-regular`;
  const header = document.createElement('h3');
  header.className = 'cyclopedia-panel-title text-whiteExp';
  if (icon) header.appendChild(createCyclopediaIcon(icon));
  header.append(title);
  if (note) {
    note.classList.add('cyclopedia-panel-note');
    header.appendChild(note);
  }
  const body = document.createElement('div');
  body.className = `cyclopedia-panel-body ${className}`;
  panel.append(header, body);
  return { panel, body };
}

/** Title of a page column, with an optional muted note at its right. */
function createCyclopediaColumnTitle(text, note) {
  const title = createCyclopediaWidgetTitle(text);
  if (note) title.appendChild(createCyclopediaText(note, 'cyclopedia-title-note pixel-font-14 cyclopedia-muted'));
  return title;
}

/** Page column (Maps, Arsenal) with a fixed title above a part that scrolls. */
function createCyclopediaColumn(title, ...children) {
  const column = document.createElement('div');
  column.className = `cyclopedia-map-column ${CYCLOPEDIA_COL_CLASS}`;
  const body = document.createElement('div');
  body.className = 'cyclopedia-map-body pixel-font-14 text-whiteRegular';
  body.append(...children);
  column.append(title, body);
  return column;
}

/** Replaces what `host` shows with these columns; on a narrow page they are stacked. `className` sets their widths. */
function showCyclopediaColumns(host, className, ...columns) {
  const page = document.createElement('div');
  page.className = 'cyclopedia-map-page';
  const grid = document.createElement('div');
  grid.className = `cyclopedia-map-columns ${className}`;
  grid.append(...columns);
  page.appendChild(grid);
  host.replaceChildren(page);
}

/** Thin line between parts of a panel. */
function createCyclopediaDivider() {
  const line = document.createElement('div');
  line.className = 'cyclopedia-divider';
  return line;
}

/** One "label ... value" line. `label` and `value` are texts or elements. */
function createCyclopediaFactRow(label, value, { icon = null, valueClass = 'text-whiteExp' } = {}) {
  const row = document.createElement('div');
  row.className = 'cyclopedia-stat';
  if (icon) {
    const slot = document.createElement('span');
    slot.className = 'cyclopedia-map-icon';
    slot.appendChild(icon);
    row.appendChild(slot);
  }
  const labelEl = document.createElement('span');
  labelEl.className = 'cyclopedia-stat-label';
  labelEl.append(label);
  const valueEl = document.createElement('span');
  valueEl.className = `cyclopedia-stat-value ${valueClass}`;
  valueEl.append(value);
  row.append(labelEl, valueEl);
  return row;
}

/** The world's bests on one map, in the shape formatCyclopediaRoomBests() takes. `records`: the leaderboard bundle. */
function getCyclopediaWorldBests(mapId, records) {
  const { floor, floorTicks } = normalizeBestFloorData(mapId, records?.roomsHighscores, records?.best);
  const rank = records?.roomsHighscores?.rank?.[mapId];
  return { ticks: records?.best?.[mapId]?.ticks, rank: rank?.rank, rankTicks: rank?.ticks, floor, floorTicks };
}

/** Names of the world record holders on one map, by getMapRecordBlocks key. */
function getCyclopediaRecordHolders(mapId, records) {
  return {
    time: records?.best?.[mapId]?.userName,
    rank: records?.roomsHighscores?.rank?.[mapId]?.userName,
    floor: records ? normalizeBestFloorData(mapId, records.roomsHighscores, records.best).playerName : null
  };
}

/** A player's bests on one map as texts. */
function formatCyclopediaPlayerBests(room) {
  return formatCyclopediaRoomBests({ ...room, ...normalizeUserFloorData(room) });
}

/**
 * Card of a map: picture, name and a note, then one line per record with a value for each player and the world.
 * @param {{ id: string, name: string }} map
 * @param {{ note: string, bests: object[], top: object, onOpen: () => void }} options - `bests` / `top` from formatCyclopediaRoomBests
 */
function createCyclopediaRecordCard(map, { note, bests, top, onOpen }) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'cyclopedia-leaderboard-row cyclopedia-leaderboard-card focus-style-visible';
  card.title = ui('openPage', { name: map.name });
  card.addEventListener('click', onOpen);
  const name = document.createElement('span');
  name.className = 'cyclopedia-leaderboard-name';
  name.append(createCyclopediaText(map.name), createCyclopediaText(note, 'cyclopedia-muted'));
  const values = document.createElement('span');
  values.className = 'cyclopedia-leaderboard-values';
  getCyclopediaLeaderboardStats().forEach(({ key, label, icon }) => {
    values.append(
      createCyclopediaIcon(icon, label),
      ...bests.map((best) => createCyclopediaText(best[key], best[key] !== '-' && best[key] === top[key] ? 'text-ally' : 'text-whiteExp')),
      createCyclopediaText(top[key], 'cyclopedia-muted')
    );
  });
  card.append(cyclopediaCreateMapThumbnail(map.id, '', 42), name, values);
  return card;
}

/** Column labels above record cards. */
function createCyclopediaRecordLabels(labels) {
  const row = document.createElement('div');
  row.className = 'cyclopedia-leaderboard-row cyclopedia-muted';
  const values = document.createElement('span');
  values.className = 'cyclopedia-leaderboard-values';
  values.append(createCyclopediaText(''), ...labels.map((label) => addCyclopediaCutOffTitle(createCyclopediaText(label))));
  row.append(createCyclopediaText(ui('kinds.map')), createCyclopediaText(''), values);
  return row;
}

/** Enemies on a room's board on one floor, straight from the room data. Rooms of type 'multi' have a board per floor. */
function getCyclopediaRoomActors(room, floor) {
  const file = room?.type === 'multi' ? room.floorFiles?.[floor] : (room?.file ?? room?.defaultFile);
  return file?.data?.actors || [];
}

/** Stats of an enemy on a floor, without its equipment, or null while the game's data is not ready. */
function getCyclopediaEnemyStats(actor, floor) {
  const scaleStat = globalThis.state?.utils?.scaleStat;
  const baseStats = getGameMonster(actor.id)?.metadata?.baseStats;
  if (typeof scaleStat !== 'function' || !baseStats) return null;
  const geneValue = (ENEMY_BASE_GENE * floorPercent(floor)) / 100;
  return Object.fromEntries(OWNED_STAT_KEYS
    .filter((key) => Number.isFinite(baseStats[key]))
    .map((key) => [key, scaleStat({ stat: baseStats[key], level: actor.level || 1, geneValue })]));
}

/** Highest level first, then by name; enemies that look the same are one entry with a count. */
function groupCyclopediaEnemies(actors) {
  const groups = new Map();
  actors.forEach((actor) => {
    if (!actor?.id) return;
    const { gameId, tier, stat } = actor.equip || {};
    const key = [actor.id, actor.nickname, actor.level, actor.shiny === true, gameId, tier, stat].join('|');
    const group = groups.get(key);
    if (group) group.count += 1;
    else groups.set(key, { actor, count: 1, name: getGameMonster(actor.id)?.metadata?.name || 'Unknown' });
  });
  return [...groups.values()].sort((a, b) => (b.actor.level || 1) - (a.actor.level || 1) || a.name.localeCompare(b.name));
}

function createCyclopediaEnemyCard({ actor, count, name }, floor) {
  const card = document.createElement('div');
  card.className = 'cyclopedia-enemy frame-1 surface-regular';

  const portrait = document.createElement('span');
  portrait.className = 'cyclopedia-enemy-icon frame-pressed-1 surface-dark';
  const img = document.createElement('img');
  img.src = cyclopediaGetMonsterPortraitUrl(actor.id, actor.shiny === true);
  img.alt = '';
  img.className = 'pixelated';
  portrait.appendChild(img);
  if (floor >= ENEMY_AWAKEN_FLOOR) {
    // Same frame and corner star as the game's portrait of an awakened creature
    const frame = document.createElement('span');
    frame.className = 'rarity-awaken absolute inset-0 z-1 opacity-80';
    const star = document.createElement('img');
    star.src = '/assets/icons/star-tier-awaken.png';
    star.alt = api.i18n.t('common.awakened');
    star.className = 'cyclopedia-enemy-star pixelated absolute right-0 top-0 z-2';
    portrait.append(frame, star);
    portrait.title = api.i18n.t('common.awakened');
  }

  // A room can nickname its enemy (Hemorrhage is a Clot); the link goes to the species.
  const shownName = name === 'Unknown' ? api.i18n.t('common.unknown') : name;
  const label = actor.nickname ? `${actor.nickname} (${shownName})` : shownName;
  const text = count > 1 ? `${label} x${count}` : label;
  const info = document.createElement('span');
  info.className = 'cyclopedia-enemy-name';
  info.append(
    name === 'Unknown' ? createCyclopediaText(text) : createCyclopediaLink(text, ui('openInBestiary', { name }), () => cyclopediaOpenPage('creature', name)),
    createCyclopediaText(`Lv ${actor.level || 1}`, 'cyclopedia-muted')
  );
  card.append(portrait, info);

  const equipment = actor.equip?.gameId ? getCyclopediaEquipmentById(actor.equip.gameId) : null;
  if (equipment) {
    const { tier = 1, stat = equipment.stat } = actor.equip;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cyclopedia-enemy-equip focus-style-visible';
    button.title = ui('openWithTier', { name: equipment.name, tier });
    button.append(cyclopediaCreateItemPortrait(equipment.spriteId, { stat, tier, sizePx: 32 }) || `T${tier}`);
    button.addEventListener('click', () => cyclopediaOpenPage('equipment', equipment.name));
    card.appendChild(button);
  }

  const stats = getCyclopediaEnemyStats(actor, floor);
  if (stats) {
    const row = document.createElement('div');
    row.className = 'cyclopedia-enemy-stats text-whiteExp';
    GAME_DATA.MONSTER_STATS_CONFIG.filter(({ key }) => key in stats).forEach(({ key, label: statLabel, icon }) => {
      const cell = document.createElement('span');
      cell.title = statLabel;
      cell.append(createCyclopediaIcon(icon, statLabel, ''), String(stats[key]));
      row.appendChild(cell);
    });
    card.appendChild(row);
  }
  return card;
}

/** { name, spriteId, stat } of an equipment game id, or null. */
function getCyclopediaEquipmentById(gameId) {
  try {
    const metadata = globalThis.state?.utils?.getEquipment?.(gameId)?.metadata;
    return metadata?.name ? { name: metadata.name, spriteId: metadata.spriteId, stat: metadata.stat } : null;
  } catch {
    return null;
  }
}

/** Rows of the drop panel on a floor. */
function createCyclopediaDropRows(room, floor, isBoosted) {
  const drops = mapsDbRef.getMapDropChances?.(room.id, floor, isBoosted, mapsDbRef.getKingDropPool?.(room.id, floor) ?? null);
  if (!drops) return [createCyclopediaText(ui('dropsUnreadable'), 'cyclopedia-map-note cyclopedia-muted', 'div')];
  const rows = [];
  const add = (icon, label, chance) => {
    if (chance > 0) rows.push(createCyclopediaFactRow(label, formatCyclopediaChance(chance, 3), { icon }));
  };
  drops.runes.forEach(({ rune, chance }) => {
    add(cyclopediaCreateInventoryPortrait(rune, 16), cyclopediaGetInventoryDisplayName(rune), chance);
  });
  drops.equipmentItems.forEach(({ id, chance }) => {
    const equipment = id == null ? null : getCyclopediaEquipmentById(id);
    add(
      equipment ? cyclopediaCreateEquipmentPortrait(equipment.name, 20) : createCyclopediaIcon('/assets/icons/equips.png'),
      equipment
        ? createCyclopediaLink(equipment.name, ui('openPage', { name: equipment.name }), () => cyclopediaOpenPage('equipment', equipment.name))
        : (isBoosted ? ui('boostedItem') : api.i18n.t('common.equipment')),
      chance
    );
  });
  add(createCyclopediaIcon('/assets/icons/enemy.png'), ui('sealedCreature'), drops.sealed);
  add(createCyclopediaIcon('/assets/icons/shiny-star.png'), ui('shinyCreature'), drops.shiny);
  drops.cards.forEach(({ category, chance }) => {
    add(createCyclopediaIcon('/assets/icons/codex.png'), category === 'mount' ? ui('mountCard') : ui('backpackCard'), chance);
  });
  if (isKingOfTheHillRoom(room) && drops.sealed === null) {
    rows.push(createCyclopediaText(ui('kingDropsUnknown'), 'cyclopedia-map-note cyclopedia-muted', 'div'));
  }
  if (drops.tokens > 0) rows.push(createCyclopediaFactRow(ui('eventTokens'), api.i18n.formatNumber(drops.tokens, 1)));
  return rows;
}

/** This player's saved runs of a map, best first. Ascension runs only count as floor runs. */
async function getCyclopediaSortedRuns(mapId, kind) {
  const runs = (await getLocalRunsForMap(mapId, kind)) || [];
  const byTime = (a, b) => (a.time || Infinity) - (b.time || Infinity);
  const byDate = (a, b) => (b.date || b.timestamp || 0) - (a.date || a.timestamp || 0);
  if (kind === 'speedrun') {
    return runs.filter((run) => !run.points || run.points > 0).sort((a, b) => byTime(a, b) || byDate(a, b)).slice(0, CYCLOPEDIA_RUNS_SHOWN);
  }
  if (kind === 'rank') {
    return runs.filter((run) => run.points > 0 && Number(run.floor ?? 0) <= 0)
      .sort((a, b) => b.points - a.points || byTime(a, b) || byDate(a, b)).slice(0, CYCLOPEDIA_RUNS_SHOWN);
  }
  const ticksOf = (run) => getCyclopediaRunFloorCompareTicks(run) ?? Number.MAX_SAFE_INTEGER;
  return runs.sort((a, b) => (Number(b.floor) || 0) - (Number(a.floor) || 0) || ticksOf(a) - ticksOf(b) || byDate(a, b));
}

/** Floors a run's setup has cleared, e.g. "3-5,9". */
function formatCyclopediaRunFloors(run) {
  const floors = [...new Set([...(Array.isArray(run.floorHistory) ? run.floorHistory : []), run.floor].map(Number).filter((floor) => floor > 0))]
    .sort((a, b) => a - b);
  const ranges = [];
  floors.forEach((floor) => {
    const last = ranges[ranges.length - 1];
    if (last && floor === last[1] + 1) last[1] = floor;
    else ranges.push([floor, floor]);
  });
  return ranges.map(([from, to]) => (from === to ? `${from}` : `${from}-${to}`)).join(',') || api.i18n.t('common.notAvailable');
}

/** Why a saved run cannot be right, compared with the player's own and the world's bests. */
function getCyclopediaSavedRunWarning(run, kind, own, world) {
  const isBelow = (ticks, best) => best > 0 && ticks > 0 && ticks < best;
  if (kind === 'speedrun') {
    return getCyclopediaRunWarningState(run, { isTimeInvalid: isBelow(run.time, own?.ticks), isWorldRecordInvalid: isBelow(run.time, world?.ticks) });
  }
  if (kind === 'rank') return getCyclopediaRunWarningState(run, { isRankInvalid: own?.rank > 0 && run.points > own.rank });
  const { floor, floorTicks } = normalizeUserFloorData(own);
  const ticks = getCyclopediaRunFloorCompareTicks(run);
  return getCyclopediaRunWarningState(run, {
    isFloorTimeInvalid: shouldCompareCyclopediaFloorRunTicks(run, floor) && isBelow(ticks, floorTicks),
    isFloorWorldRecordInvalid: shouldCompareCyclopediaFloorRunTicks(run, world?.floor) && isBelow(ticks, world?.floorTicks)
  });
}

function createMapsTabPage() {
  const regions = getCyclopediaRegionIds();
  const startRegion = regions.find((id) => ['rook', 'rookgaard'].includes(String(id).toLowerCase())
    || cyclopediaGetRegionDisplayName(id).toLowerCase() === 'rookgaard');
  let selectedRegion = startRegion
    || (regions.includes(cyclopediaState.mapsLastSelectedRegionId) ? cyclopediaState.mapsLastSelectedRegionId : regions[0]);
  let selectedMap = null;
  /** Kept while browsing, so maps can be compared on the same floor. */
  let selectedFloor = 0;
  /** Raised by every render, so an answer that arrives after the page changed is dropped. */
  let renderId = 0;
  let mapsBox = null;
  /** The delete button waiting for its second click. */
  let resetConfirm = null;
  /** World records of the last answer, shown at once on the next page while it asks again. */
  let lastRecords = null;

  const { root: d, leftCol, rightCol } = createCyclopediaTabShell({
    onPhoneChange: (isPhone) => leftCol.classList.toggle('cyclopedia-lists-side', isPhone)
  });
  Object.assign(rightCol.style, { display: 'flex', flexDirection: 'column' });

  const getYourRooms = () => getYourRoomsForCyclopediaSeason(globalThis.state?.player?.getSnapshot?.()?.context?.rooms || {});
  /** World records are live data: they only belong to the game's current season. */
  const hasWorldRecords = () => Number(cyclopediaState.profileSeason || 1) === getCurrentGameSeason();
  const createNote = (text, className = 'cyclopedia-muted') => createCyclopediaText(text, `cyclopedia-map-note ${className}`, 'div');

  const getSeasonNote = () => ui('seasonNumber', { n: getActiveProfileSeasonNumber() });
  const createHeading = (text) => createCyclopediaText(text, 'cyclopedia-map-heading pixel-font-16 text-whiteExp', 'h3');

  /** What to draw before loadRecords() answers: the last records, or `{ loading }` so the page keeps room for them. */
  const peekRecords = () => (hasWorldRecords() ? lastRecords || { loading: true } : null);

  /** The leaderboard bundle; `{ error }` when there is none to show, null in a past season. */
  async function loadRecords() {
    if (!hasWorldRecords()) return null;
    let error = 'unavailable';
    try {
      const records = await fetchMapsLeaderboardData();
      if (records) lastRecords = records;
    } catch (cause) {
      logCyclopediaLoadError('world records', cause);
      if (isRateLimitError(cause)) error = 'rate_limited';
    }
    return lastRecords || { error };
  }

  const createRecordsError = ({ error }) => createNote(
    error === 'rate_limited' ? ui('tooManyRequests') : ui('recordsUnavailable'),
    'text-villain'
  );

  // ---- Region

  function createRegionSummary(maps, yourRooms, records) {
    const sum = (list, valueOf) => list.reduce((total, map) => total + (Number(valueOf(map)) || 0), 0);
    const raids = maps.filter(({ id }) => isMapRaid(id));
    const normal = maps.filter(({ id }) => !isMapRaid(id));
    const createTotals = (label, icon, unit, getTotals, isDone) => {
      const { panel, body } = createCyclopediaPanel(label, { icon, className: 'cyclopedia-panel-center' });
      [[normal, ''], [raids, `${ui('raids')}: `]].filter(([list]) => list.length).forEach(([list, prefix]) => {
        const [value, max] = getTotals(list);
        body.appendChild(createCyclopediaText(
          `${prefix}${FormatUtils.number(value)} / ${max > 0 ? FormatUtils.number(max) : '-'} ${unit}`,
          max > 0 && isDone(value, max) ? 'text-ally' : 'cyclopedia-gold',
          'div'
        ));
      });
      return panel;
    };
    const isReached = (value, max) => value >= max;
    return [
      createTotals(ui('stats.exploredMaps'), '/assets/icons/match-count.png', api.i18n.t('common.mapsUnit'), (list) => [list.filter(({ id }) => yourRooms[id] !== undefined).length, list.length], isReached),
      createTotals(ui('speedrun'), '/assets/icons/speed.png', api.i18n.t('common.ticksUnit'), (list) => [
        sum(list, ({ id }) => yourRooms[id]?.ticks),
        sum(list, ({ id }) => records?.best?.[id]?.ticks)
      ], (value, max) => value > 0 && value <= max),
      createTotals(ui('stats.rankPoints'), '/assets/icons/grade.png', ui('units.points'), (list) => [
        sum(list, ({ id }) => yourRooms[id]?.rank),
        sum(list, ({ id }) => mapsDbRef.getMaxRankPoints?.(id) ?? 1)
      ], isReached),
      createTotals(api.i18n.t('common.floors'), '/assets/icons/floors.png', ui('units.floors'), (list) => [sum(list, ({ id }) => yourRooms[id]?.floor), list.length * CYCLOPEDIA_MAX_FLOOR], isReached)
    ];
  }

  /** Card of a map in the region list: picture, name and a column per record with the world's value above yours. */
  function createRegionMapCard(map, own, records, isLoadingLeaders) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'cyclopedia-map-card focus-style-visible frame-1 surface-regular';
    card.classList.toggle('cyclopedia-map-unexplored', own === undefined);
    card.title = ui('openPage', { name: map.name });
    card.addEventListener('click', () => {
      selectMap(map.id);
      renderMapsBox();
    });
    const yours = formatCyclopediaPlayerBests(own);
    const top = formatCyclopediaRoomBests(records ? getCyclopediaWorldBests(map.id, records) : {});
    const holders = getCyclopediaRecordHolders(map.id, records);
    const leader = peekMapRecordLeader(map.id);
    const columns = [
      ...getMapRecordBlocks().map(({ key, label, icon }) => ({
        label, icon, world: records?.loading ? '...' : top[key], holder: holders[key], yourBest: yours[key]
      })),
      {
        label: ui('victories'),
        icon: '/assets/icons/match-count.png',
        world: leader ? FormatUtils.compact(leader.count) : (isLoadingLeaders && leader === undefined ? '...' : '-'),
        holder: leader?.name,
        yourBest: FormatUtils.compact(own?.count || 0)
      }
    ];
    const values = document.createElement('span');
    values.className = 'cyclopedia-map-card-values';
    values.append(
      createCyclopediaText(''),
      ...columns.map(({ label, icon }) => createCyclopediaIcon(icon, label)),
      createCyclopediaText('WR', 'cyclopedia-gold'),
      ...columns.map(({ world, holder }) => {
        const cell = createCyclopediaText(world, 'text-whiteExp');
        if (holder && holder !== 'Unknown') cell.title = ui('heldBy', { name: holder });
        return cell;
      }),
      createCyclopediaText(api.i18n.t('common.youLabel'), 'cyclopedia-muted'),
      // Green only when the record is the player's own: the same time as the record is not holding it
      ...columns.map(({ yourBest, holder }) => createCyclopediaText(yourBest, isOwnRecordHolder(holder) ? 'text-ally' : 'text-whiteExp'))
    );
    card.append(
      cyclopediaCreateMapThumbnail(map.id, '', 64),
      createCyclopediaText(map.name, 'cyclopedia-map-card-name text-whiteExp'),
      values
    );
    return card;
  }

  async function renderRegion(id) {
    const regionName = cyclopediaGetRegionDisplayName(selectedRegion);
    const maps = getCyclopediaMapsInRegion(selectedRegion).filter((map) => !isDynamicEventMap(map.id));
    if (!maps.length) {
      showCyclopediaColumns(rightCol, 'cyclopedia-map-single', createCyclopediaColumn(createCyclopediaColumnTitle(regionName), createNote(ui('pickMap'))));
      return;
    }
    const show = (records, isLoadingLeaders) => {
      const yourRooms = getYourRooms();
      showCyclopediaColumns(
        rightCol,
        '',
        createCyclopediaColumn(createCyclopediaColumnTitle(api.i18n.t('common.statistics'), getSeasonNote()), createCyclopediaGrid(...createRegionSummary(maps, yourRooms, records))),
        createCyclopediaColumn(
          createCyclopediaColumnTitle(ui('mapInformation'), getSeasonNote()),
          createHeading(regionName),
          ...(records?.error ? [createRecordsError(records)] : []),
          ...maps.map((map) => createRegionMapCard(map, yourRooms[map.id], records, isLoadingLeaders))
        )
      );
    };
    const describe = (records, isLoadingLeaders) => JSON.stringify([
      records?.loading,
      records?.error,
      maps.map(({ id: mapId }) => {
        const leader = peekMapRecordLeader(mapId);
        return [
          getCyclopediaWorldBests(mapId, records),
          getCyclopediaRecordHolders(mapId, records),
          leader === undefined ? isLoadingLeaders : leader
        ];
      })
    ]);
    // One lookup brings the most-victories holder of every map
    const unknownMap = maps.find((map) => peekMapRecordLeader(map.id) === undefined);
    const shownRecords = peekRecords();
    const shown = describe(shownRecords, !!unknownMap);
    show(shownRecords, !!unknownMap);
    const [records] = await Promise.all([loadRecords(), fetchMapRecordLeader((unknownMap || maps[0]).id)]);
    if (id !== renderId || describe(records, false) === shown) return;
    // Drawn again in place: keep what the player scrolled to
    const getScrollers = () => [...rightCol.querySelectorAll('.cyclopedia-map-page, .cyclopedia-map-body')];
    const positions = getScrollers().map(({ scrollTop }) => scrollTop);
    show(records, false);
    getScrollers().forEach((scroller, i) => { scroller.scrollTop = positions[i]; });
  }

  // ---- Map

  /** The map's picture with stamina, today's boosted item and victories on it, and the map's name below. */
  function createMapPicture(room, roomName) {
    const picture = document.createElement('div');
    picture.className = 'cyclopedia-map-picture frame-pressed-1';
    picture.appendChild(cyclopediaCreateMapThumbnail(room.id, roomName, 192));
    appendCyclopediaBoostedEquipmentOverlay(picture, room.id, roomName);
    const createIcon = (name, alt) => createCyclopediaIcon(`/assets/icons/${name}.png`, alt, '');

    const stamina = document.createElement('span');
    stamina.className = 'cyclopedia-map-stamina frame-1 surface-regular';
    const setFloor = () => {
      const cost = mapsDbRef.getMapStaminaCost?.(room.id, selectedFloor) ?? getCyclopediaRoomStaminaLabel(room.id);
      stamina.hidden = cost == null;
      stamina.title = ui('staminaPerFight', { floor: selectedFloor });
      stamina.replaceChildren(createCyclopediaText(String(cost), 'cyclopedia-gold'), createIcon('stamina', 'Stamina'));
    };

    const bars = document.createElement('div');
    bars.className = 'cyclopedia-map-bars';
    const count = Number(globalThis.state?.player?.getSnapshot?.()?.context?.rooms?.[room.id]?.count) || 0;
    const showBars = (leader) => {
      const isOwn = !!leader && isOwnRecordHolder(leader.name);
      const rows = [];
      if (leader && !(isOwn && count)) {
        const row = document.createElement('div');
        row.title = ui('mostVictoriesBy', { name: leader.name, count: FormatUtils.number(leader.count) });
        row.append(
          createIcon('highscore', ui('mostVictories')),
          createCyclopediaLink(leader.name, ui('viewProfileOf', { name: leader.name }), () => NavigationHandler.navigateToProfile(leader.name), isOwn ? 'text-ally' : ''),
          createIcon('match-count', ui('victories')),
          FormatUtils.compact(leader.count)
        );
        rows.push(row);
      }
      if (count) {
        const row = document.createElement('div');
        row.title = isOwn ? ui('ownMostVictories') : ui('yourVictories');
        row.classList.toggle('text-ally', isOwn);
        row.append(...(isOwn ? [createIcon('highscore', ui('record'))] : []), ui('victoryCount', { count: FormatUtils.compact(count) }));
        rows.push(row);
      }
      rows.forEach((row) => row.classList.add('frame-1', 'surface-regular'));
      bars.replaceChildren(...rows);
    };
    const id = renderId;
    showBars(peekMapRecordLeader(room.id));
    fetchMapRecordLeader(room.id).then((leader) => { if (id === renderId) showBars(leader); });
    picture.append(stamina, bars);

    const root = document.createElement('div');
    root.className = 'cyclopedia-map-info frame-1 surface-regular pixel-font-14 text-whiteRegular';
    root.append(picture, createCyclopediaDivider(), createCyclopediaLink(roomName, ui('goToMap'), () => NavigationHandler.navigateToMapByRoomId(room.id), 'cyclopedia-map-name pixel-font-16 text-whiteExp'));
    return { root, setFloor };
  }

  /** Left column: map picture above its creatures. */
  function createMapColumn(room, roomName) {
    const isKing = isKingOfTheHillRoom(room);
    const picture = createMapPicture(room, roomName);
    const list = document.createElement('div');
    list.className = 'cyclopedia-map-rows';
    const creaturesTitle = createCyclopediaColumnTitle(isKing ? ui('king.team') : ui('creaturesInformation'));
    const column = createCyclopediaColumn(creaturesTitle, list);
    column.prepend(createCyclopediaColumnTitle(ui('mapInformation'), isKing ? '' : getSeasonNote()), picture.root);
    /** @param {Array} actors - enemies on the chosen floor */
    const update = (actors) => {
      picture.setFloor();
      const groups = groupCyclopediaEnemies(actors);
      list.replaceChildren(...(groups.length
        ? [...groups.map((group) => createCyclopediaEnemyCard(group, selectedFloor)), createNote(ui('statsWithoutEquipment'))]
        : [createNote(ui('mapCreaturesNone'))]));
    };
    return { column, update, addPicker: (picker) => creaturesTitle.after(picker) };
  }

  /** Panel with an icon, a label and centred lines. `show(...lines)` takes `[text or element, class]`, or null for a divider. */
  function createStatBlock(icon, label) {
    const { panel, body } = createCyclopediaPanel(label, { icon, span: 2, className: 'cyclopedia-panel-center' });
    return {
      panel,
      show: (...rows) => body.replaceChildren(...rows.map((row) => {
        if (!row) return createCyclopediaDivider();
        const [content, className = 'text-whiteExp'] = row;
        const line = document.createElement('div');
        line.className = className;
        line.append(content);
        return line;
      }))
    };
  }

  /** Floor picker, and panels with what a win drops and the map's rules on the chosen floor. `onFloorChange` runs on every change and at the start. */
  function createFloorSection(room, onFloorChange) {
    const lastFloor = room.type === 'multi' && room.floorFiles?.length ? room.floorFiles.length - 1 : CYCLOPEDIA_MAX_FLOOR;
    // A raid is never the daily boosted map
    const canBoost = !isKingOfTheHillRoom(room) && room.raid !== true;
    let isBoosted = canBoost && globalThis.state?.daily?.getSnapshot?.()?.context?.boostedMap?.roomId === room.id;

    const floorValue = createCyclopediaText('', 'cyclopedia-map-floor-value frame-pressed-1 surface-dark text-whiteExp');
    floorValue.setAttribute('role', 'status');
    const createFloorButton = (text, label, step) => {
      const button = createCyclopediaButton(text, () => {
        selectedFloor = Math.max(0, Math.min(lastFloor, selectedFloor + step));
        update();
      });
      button.setAttribute('aria-label', label);
      return button;
    };
    const lower = createFloorButton('-', ui('lowerFloor'), -1);
    const higher = createFloorButton('+', ui('higherFloor'), 1);
    const controls = document.createElement('div');
    controls.className = 'cyclopedia-map-floor frame-1 surface-regular pixel-font-14';
    controls.title = ui('floorTitle');
    controls.append(createCyclopediaText(api.i18n.t('common.floor'), 'text-whiteExp'), lower, floorValue, higher);
    const boost = canBoost ? createCyclopediaButton(ui('dailyBoosted'), () => {
      isBoosted = !isBoosted;
      update();
    }) : null;
    if (boost) {
      boost.title = ui('boostPreviewTitle');
    }
    const dropsTitle = createCyclopediaText('');
    let boostSlot = null;
    if (boost) {
      boostSlot = document.createElement('span');
      boostSlot.appendChild(boost);
    }
    const drops = createCyclopediaPanel(dropsTitle, { note: boostSlot, span: 3, className: 'cyclopedia-lined' });
    const rules = createCyclopediaPanel(api.i18n.t('common.rules'), { span: 3, className: 'cyclopedia-lined' });
    const ruleGroups = getMapMechanicGroups(room.id);

    /** Team size, then every rule; rules of other floors are dimmed. */
    const createRuleRows = () => {
      const rows = [];
      const teamSize = room.floorRules?.[selectedFloor]?.maxTeamSize ?? room.maxTeamSize;
      // King of the Hill has its own panel for this
      if (teamSize > 0 && !isKingOfTheHillRoom(room)) rows.push(createCyclopediaFactRow(ui('teamSize'), ui('upTo', { n: teamSize })));
      ruleGroups.forEach(({ label, rows: texts, firstFloor, lastFloor: groupLastFloor }) => {
        const isActive = firstFloor == null || (selectedFloor >= firstFloor && selectedFloor <= groupLastFloor);
        const group = [...(label ? [createNote(label, 'cyclopedia-gold')] : []), ...texts.map((text) => createNote(text, 'text-whiteRegular'))];
        group.forEach((row) => row.classList.toggle('cyclopedia-map-rule-off', !isActive));
        rows.push(...group);
      });
      if (!ruleGroups.length) rows.push(createNote(ui('rulesNone')));
      return rows;
    };

    const update = () => {
      selectedFloor = Math.min(selectedFloor, lastFloor);
      floorValue.textContent = String(selectedFloor);
      lower.disabled = selectedFloor === 0;
      higher.disabled = selectedFloor === lastFloor;
      if (boost) {
        const { button, buttonPrimary } = window.BAPanelStyle.classes;
        boost.className = isBoosted ? buttonPrimary : button;
        boost.setAttribute('aria-pressed', String(isBoosted));
      }
      dropsTitle.textContent = ui('dropsOnFloor', { floor: selectedFloor });
      dropsTitle.title = ui('chancePerWin');
      drops.body.replaceChildren(...createCyclopediaDropRows(room, selectedFloor, isBoosted));
      rules.body.replaceChildren(...createRuleRows());
      onFloorChange();
    };
    return { picker: controls, panels: [drops.panel, rules.panel], update };
  }

  /** Three tables with the player's saved runs: best times, best ranks and floors. */
  function createRunTables(room, getBests) {
    const mapKey = toRunTrackerMapKey(resolveMapName(room.id)) || toRunTrackerMapKey(room.id);
    let loadId = 0;

    const copyRun = async (run) => {
      const replay = {
        region: resolveRunRegionName(run, room.id),
        map: resolveMapName(room.id),
        ...buildLocalRunReplayFields(run),
        seed: run.seed
      };
      try {
        await navigator.clipboard.writeText(`$replay(${JSON.stringify(replay)})`);
        showCyclopediaToast('replayCopied', 'success');
      } catch (error) {
        console.error('[Cyclopedia] Failed to copy replay command:', error);
        showCyclopediaToast('replayCopyFailed', 'error');
      }
    };
    const deleteRun = async (run, kind, index) => {
      const tracker = window.RunTrackerAPI;
      try {
        const { seed, timestamp, season, time, setup } = run;
        const deleted = tracker?.deleteRunByIdentity
          ? await tracker.deleteRunByIdentity(mapKey, kind, { seed, timestamp, season, time, setup })
          : await tracker?.deleteRun?.(mapKey, kind, index);
        if (deleted) showCyclopediaToast('runDeleted', 'success');
        else showCyclopediaToast('runDeleteFailed', 'error');
        if (deleted) await update();
      } catch (error) {
        console.error('[Cyclopedia] Failed to delete run:', error);
        showCyclopediaToast('runDeleteFailed', 'error');
      }
    };

    const createIconButton = (icon, label, onClick) => {
      const button = createCyclopediaText(icon, 'cyclopedia-run-button focus-style-visible', 'button');
      button.type = 'button';
      button.title = label;
      button.setAttribute('aria-label', label);
      button.addEventListener('click', onClick);
      return button;
    };
    const createDeleteButton = (run, kind, index) => {
      const button = createIconButton('🗑️', ui('deleteRun'), (event) => {
        if (button.dataset.confirming) {
          deleteRun(run, kind, index);
          return;
        }
        event.stopPropagation();
        resetConfirm?.();
        button.dataset.confirming = 'true';
        button.innerHTML = window.BANativeIcon.html('no', 14);
        button.title = ui('deleteRunConfirm');
        const toast = showCyclopediaToast('runDeleteConfirm', 'warning');
        resetConfirm = () => {
          delete button.dataset.confirming;
          button.textContent = '🗑️';
          button.title = ui('deleteRun');
          toast?.remove();
          resetConfirm = null;
        };
      });
      return button;
    };

    const createRunRow = (run, kind, index, { own, world }) => {
      const row = document.createElement('div');
      row.className = 'cyclopedia-run text-whiteExp';
      const mark = document.createElement('span');
      const warning = getCyclopediaSavedRunWarning(run, kind, own, world);
      if (warning.shouldWarn) {
        row.classList.replace('text-whiteExp', 'text-villain');
        mark.innerHTML = window.BANativeIcon.html('exclamationmark', 14);
        mark.title = ui('runInvalid', { reasons: warning.reasons.join(', ') });
      }
      const time = String((kind === 'floor' ? getCyclopediaRunFloorCompareTicks(run) : run.time) || '-');
      const first = { rank: () => String(run.points), floor: () => formatCyclopediaRunFloors(run) }[kind]?.();
      const firstCell = first === undefined ? [] : [createCyclopediaText(first, 'cyclopedia-run-value')];
      if (kind === 'floor') firstCell[0].title = ui('runFloors', { floors: first });
      row.append(
        mark,
        ...firstCell,
        createCyclopediaText(time, 'cyclopedia-run-value'),
        run.seed ? createIconButton('🔗', ui('copyReplay'), () => copyRun(run)) : createCyclopediaText(''),
        createDeleteButton(run, kind, index)
      );
      return row;
    };

    const tables = getCyclopediaRunKinds().map(({ id: kind, title, columns }) => {
      const { panel, body } = createCyclopediaPanel(title, { span: 2, className: `cyclopedia-run-${kind}` });
      const header = document.createElement('div');
      header.className = 'cyclopedia-run cyclopedia-muted';
      header.append(createCyclopediaText(''), ...columns.map((label) => createCyclopediaText(label, 'cyclopedia-run-value')), createCyclopediaText(''), createCyclopediaText(''));
      const rows = document.createElement('div');
      rows.className = 'cyclopedia-run-rows cyclopedia-lined frame-pressed-1 surface-dark';
      // Only on phones, where the list does not scroll on its own
      const more = createCyclopediaButton(ui('showAll'), () => {
        const isOpen = rows.classList.toggle('cyclopedia-run-all');
        more.textContent = isOpen ? api.i18n.t('common.showLess') : ui('showAll');
      });
      more.classList.add('cyclopedia-run-more');
      more.hidden = true;
      body.append(header, rows, more);
      return { kind, panel, rows, more };
    });

    const update = async () => {
      const id = ++loadId;
      const results = await Promise.all(tables.map(async ({ kind }) => {
        try {
          const runs = await getCyclopediaSortedRuns(room.id, kind);
          const bests = getBests();
          return runs.length ? runs.map((run, index) => createRunRow(run, kind, index, bests)) : [createNote(ui('runsNone'))];
        } catch (error) {
          console.error('[Cyclopedia] Error loading saved runs:', error);
          return [createNote(ui('runsFailed'), 'text-villain')];
        }
      }));
      if (id !== loadId) return;
      results.forEach((rows, i) => {
        tables[i].rows.replaceChildren(...rows);
        tables[i].more.hidden = rows.length <= CYCLOPEDIA_RUNS_SHOWN;
      });
    };
    return { panels: tables.map(({ panel }) => panel), update };
  }

  /** Right column of a normal map: world records and your bests, saved runs, then drops by floor. */
  function createStatisticsColumn(room, id, floorSection) {
    const blocks = getMapRecordBlocks().map(({ key, label, icon, title }) => {
      const block = createStatBlock(icon, label);
      block.panel.firstElementChild.title = title;
      return { key, ...block };
    });
    let records = peekRecords();
    const getOwn = () => getYourRooms()[room.id];
    const getWorld = () => (records && !records.error && !records.loading ? getCyclopediaWorldBests(room.id, records) : null);
    const runs = createRunTables(room, () => ({ own: getOwn(), world: getWorld() }));
    const errorSlot = document.createElement('div');

    const getRecordHolders = () => getCyclopediaRecordHolders(room.id, records);

    const showRecords = () => {
      const yours = formatCyclopediaPlayerBests(getOwn());
      const top = formatCyclopediaRoomBests(getWorld() || {});
      const holders = getRecordHolders();
      errorSlot.replaceChildren(...(records?.error ? [createRecordsError(records)] : []));
      blocks.forEach(({ key, show }) => {
        const holder = holders[key];
        const world = records?.loading ? [[ui('worldRecord'), 'cyclopedia-gold'], ['...', 'cyclopedia-muted'], ['...', 'cyclopedia-muted']] : top[key] === '-' ? [] : [
          [ui('worldRecord'), 'cyclopedia-gold'],
          [top[key]],
          ...(holder && holder !== 'Unknown' ? [[createCyclopediaLink(
            holder,
            ui('viewProfileOf', { name: holder }),
            () => NavigationHandler.navigateToProfile(holder),
            isOwnRecordHolder(holder) ? 'text-ally' : 'cyclopedia-muted'
          )]] : [])
        ];
        show(...world, ...(world.length ? [null] : []), [ui('yourBest'), 'text-ally'], [yours[key]]);
      });
    };
    showRecords();
    runs.update();
    cyclopediaState.refreshLocalRunTables = async () => {
      if (id === renderId) await runs.update();
    };
    loadRecords().then((loaded) => {
      if (id !== renderId || !loaded) return;
      const describe = () => JSON.stringify([records?.loading, records?.error, getWorld(), getRecordHolders()]);
      const before = describe();
      records = loaded;
      if (describe() === before) return;
      showRecords();
      runs.update();
    });
    return createCyclopediaColumn(
      createCyclopediaColumnTitle(api.i18n.t('common.statistics'), getSeasonNote()),
      errorSlot,
      createCyclopediaGrid(...blocks.map(({ panel }) => panel), ...runs.panels, ...floorSection.panels)
    );
  }

  /**
   * Right column of a King of the Hill room, read live from `state.raids` (`kingOfTheHill`: { roomId, reignId, endsAt, holder }).
   * Returns `getActors()`, the reigning king's team; `onReign` runs when the reign changes.
   */
  function createKingColumn(room, floorSection, onReign) {
    const king = createStatBlock('/assets/icons/king-banner-mini.png', ui('king.current'));
    const next = createStatBlock('/assets/icons/hourglass.png', ui('king.next'));
    const beaten = createStatBlock('/assets/icons/match-count.png', ui('king.reignsBeaten'));
    const stamina = createStatBlock('/assets/icons/stamina.png', 'Stamina');
    const teamSize = createStatBlock('/assets/icons/creature.png', ui('teamSize'));
    const scores = createStatBlock('/assets/icons/highscore.png', api.i18n.t('common.highscores'));
    stamina.show([room.staminaCost > 0 ? FormatUtils.number(room.staminaCost) : '-'], [ui('king.perFight'), 'cyclopedia-muted']);
    teamSize.show([room.maxTeamSize > 0 ? ui('upTo', { n: room.maxTeamSize }) : '-'], [ui('king.fullTeam'), 'cyclopedia-muted']);
    scores.show([api.i18n.t('common.none')], [ui('king.reignsInstead'), 'cyclopedia-muted']);

    const outfit = document.createElement('div');
    outfit.className = 'cyclopedia-king-outfit';
    const getReign = () => globalThis.state?.raids?.getSnapshot?.()?.context?.kingOfTheHill?.find((reign) => reign.roomId === room.id);
    let shownReignId;
    let shownKing = null;

    // Drawn by the Outfiter mod; without it there is only the name
    const showOutfit = async (holder) => {
      outfit.replaceChildren();
      const look = holder?.king;
      if (look?.outfitId == null || typeof window.Outfiter?.renderOutfit !== 'function') return;
      const canvas = document.createElement('canvas');
      canvas.className = 'pixelated absolute bottom-0 right-0';
      const { head, body, legs, feet } = look;
      const drawn = await window.Outfiter.renderOutfit(canvas, look.outfitId, { head, body, legs, feet }, look.mountId ?? null).catch(() => false);
      if (drawn && getReign()?.holder?.king === look) outfit.replaceChildren(canvas);
    };

    const update = () => {
      const reign = getReign();
      const reignId = reign?.reignId ?? null;
      // The quest-log key is the event flag the room unlocks on
      const defeated = globalThis.state?.player?.getSnapshot?.()?.context?.questLog?.[mapsDbRef.getEventFlag?.(room.id)]?.defeatedReigns;
      if (reignId !== shownReignId) {
        shownReignId = reignId;
        showOutfit(reign?.holder);
        onReign();
      }
      const name = reign?.holder?.king?.name;
      const isBeaten = !!reign && defeated?.lastReignId === reignId;
      const state = `${name}|${reignId}|${isBeaten}`;
      if (shownKing !== state) {
        shownKing = state;
        king.show(
          [outfit],
          [name
            ? createCyclopediaLink(name, ui('viewProfileOf', { name }), () => NavigationHandler.navigateToProfile(name))
            : (reign ? 'Gamemaster' : ui('king.closed'))],
          ...(reign ? [[isBeaten ? ui('king.beaten') : ui('king.notBeaten'), isBeaten ? 'text-ally' : 'text-villain']] : [])
        );
      }
      const msLeft = reign ? +new Date(reign.endsAt) - Date.now() : NaN;
      let timeText = '-';
      if (Number.isFinite(msLeft)) timeText = msLeft > 0 ? FormatUtils.time(msLeft) : ui('king.crowning');
      next.show([timeText]);
      beaten.show([FormatUtils.number(Number(defeated?.count) || 0)]);
    };

    // One page at a time; stops when another map is shown
    const id = renderId;
    const timerId = setInterval(() => {
      if (id === renderId) update();
      else TimerManager.remove(timerId);
    }, 1000);
    TimerManager.add(timerId);

    const column = createCyclopediaColumn(
      createCyclopediaColumnTitle(ui('king.title')),
      createCyclopediaGrid(...[king, next, beaten, stamina, teamSize, scores].map(({ panel }) => panel), ...floorSection.panels)
    );
    return { column, update, getActors: () => getReign()?.holder?.actors || getCyclopediaRoomActors(room, 0) };
  }

  function renderMap(id) {
    const room = getCyclopediaRoomByMapId(selectedMap);
    const roomName = globalThis.state?.utils?.ROOM_NAME?.[selectedMap] || selectedMap;
    cyclopediaState.refreshLocalRunTables = null;
    if (!room) {
      showCyclopediaColumns(rightCol, 'cyclopedia-map-single', createCyclopediaColumn(createCyclopediaColumnTitle(roomName), createNote(ui('mapFailed'), 'text-villain')));
      return;
    }
    const map = createMapColumn(room, roomName);
    if (isKingOfTheHillRoom(room)) {
      const floorSection = createFloorSection(room, () => map.update(king.getActors()));
      map.addPicker(floorSection.picker);
      const king = createKingColumn(room, floorSection, () => floorSection.update());
      king.update();
      showCyclopediaColumns(rightCol, '', map.column, king.column);
      return;
    }
    const floorSection = createFloorSection(room, () => map.update(getCyclopediaRoomActors(room, selectedFloor)));
    map.addPicker(floorSection.picker);
    floorSection.update();
    showCyclopediaColumns(rightCol, '', map.column, createStatisticsColumn(room, id, floorSection));
  }

  // ---- Lists

  function render() {
    renderId += 1;
    resetConfirm?.();
    try {
      if (selectedMap) renderMap(renderId);
      else renderRegion(renderId);
    } catch (error) {
      console.error('[Cyclopedia] Error showing the map page:', error);
      showCyclopediaColumns(rightCol, 'cyclopedia-map-single', createCyclopediaColumn(createCyclopediaColumnTitle(ui('tabs.maps')), createNote(ui('pageFailed'), 'text-villain')));
    }
  }

  function selectMap(mapId) {
    selectedMap = mapId;
    cyclopediaState.mapsLastSelectedMapId = mapId;
    cyclopediaState.mapsLastSelectedRegionId = selectedRegion;
    render();
  }

  function renderMapsBox() {
    const maps = getCyclopediaMapsInRegion(selectedRegion);
    const box = createBox({
      title: 'Maps',
      type: 'map',
      items: maps.map(({ name }) => name),
      ids: maps.map(({ id }) => id),
      selected: maps.find(({ id }) => id === selectedMap)?.name,
      onSelect: (name) => selectMap(maps.find((map) => map.name === name)?.id ?? null)
    });
    Object.assign(box.style, { flex: '1 1 0', minHeight: '0' });
    mapsBox?.remove();
    mapsBox = box;
    leftCol.appendChild(box);
  }

  const regionNames = regions.map((id) => cyclopediaGetRegionDisplayName(id));
  const regionsBox = createBox({
    title: 'Regions',
    type: 'region',
    items: regionNames,
    ids: regions,
    selected: selectedRegion ? cyclopediaGetRegionDisplayName(selectedRegion) : null,
    onSelect: (name) => {
      selectedRegion = regions[regionNames.indexOf(name)] ?? selectedRegion;
      selectedMap = null;
      cyclopediaState.mapsLastSelectedRegionId = selectedRegion;
      renderMapsBox();
      render();
    }
  });
  Object.assign(regionsBox.style, { flex: '0 0 45%', maxHeight: '45%', minHeight: '0' });
  leftCol.appendChild(regionsBox);
  renderMapsBox();
  render();

  // Through registerModalHandler, so closing the Cyclopedia removes them
  registerModalHandler(document, 'cyclopedia-season-changed', render);
  registerModalHandler(document, 'click', () => resetConfirm?.(), { passive: true });
  return d;
}

// --- 10c. Bestiary Tab ---

function createBestiaryTabPage(selectedCreature) {
  // Shiny portrait toggle state
  let showShinyPortraits = false;
  let showOldSprites = false;
  let shinyToggleButton = null;
  let oldSpritesButton = null;
  let shinySetByMark = false;

  const setShinyMode = (on) => {
    showShinyPortraits = on;
    if (shinyToggleButton) setCyclopediaToggleActive(shinyToggleButton, on);
  };
  const setOldSpritesMode = (on) => {
    showOldSprites = on;
    setCyclopediaToggleActive(oldSpritesButton, on);
  };
  // A marked owned copy drives the shiny button without rebuilding the view (that would drop the mark).
  // Old sprites have no shiny art, so that mode is left alone.
  const onMarkedShinyChange = (on) => {
    if (showOldSprites) return;
    shinySetByMark = on;
    setShinyMode(on);
  };

  const { root: d, leftCol, rightCol } = createCyclopediaTabShell();
  Object.assign(rightCol.style, { display: 'flex', flexDirection: 'column' });
  
  /** `shinyCopies`: after a click on the shiny button, mark only a copy that fits it (true: shiny, false: normal). */
  function updateRightColInternal(shinyCopies = showShinyPortraits || null) {
    rightCol.innerHTML = '';
    if (selectedCreature) {
      rightCol.appendChild(renderCreatureTemplate(selectedCreature, showShinyPortraits, showOldSprites, { onShinyChange: onMarkedShinyChange, shinyCopies }));
    } else {
      showCyclopediaColumns(rightCol, 'cyclopedia-map-single', createCyclopediaColumn(
        createCyclopediaColumnTitle(ui('creatureDetails')),
        createCyclopediaText(ui('pickCreature'), 'cyclopedia-map-note', 'div')
      ));
    }
  }
  
  const createCreatureBox = (title, items) => {
    const box = createBox({
      title,
      items,
      type: 'creature',
      selected: selectedCreature,
      selectionRoot: leftCol,
      onSelect: (name) => {
        selectedCreature = name;
        if (shinySetByMark) { shinySetByMark = false; setShinyMode(false); } // the mark does not outlive its creature
        updateRightColInternal();
      }
    });
    Object.assign(box.style, CYCLOPEDIA_TAB_LAYOUT.box);
    
    // Add shiny toggle button to the "Creatures" box title
    if (title === 'Creatures') {
      const titleEl = box.querySelector('h2.cyclopedia-title');
      if (titleEl) {
        const titleContainer = createCyclopediaTitleRow(createCyclopediaWidgetTitle(api.i18n.t('common.creatures')));

        shinyToggleButton = createCyclopediaTitleToggle(CYCLOPEDIA_ASSETS.shinyStar, ui('showShiny'));
        oldSpritesButton = createCyclopediaTitleToggle(CYCLOPEDIA_ASSETS.enemy, ui('showOldSprites'), ' filter: grayscale(1);');
        setShinyMode(showShinyPortraits);
        setOldSpritesMode(showOldSprites);

        // Shiny and Old Sprites are mutually exclusive (no shiny version of the old art).
        shinyToggleButton.addEventListener('click', () => {
          shinySetByMark = false;
          setShinyMode(!showShinyPortraits);
          if (showShinyPortraits) setOldSpritesMode(false);
          updateRightColInternal(showShinyPortraits);
        });
        oldSpritesButton.addEventListener('click', () => {
          setOldSpritesMode(!showOldSprites);
          if (showOldSprites) setShinyMode(false);
          updateRightColInternal();
        });
        titleContainer.append(shinyToggleButton, oldSpritesButton);

        // Replace the original title with our new structure
        titleEl.parentNode.replaceChild(titleContainer, titleEl);
      }
    }
    
    return box;
  };

  const { searchContainer: bestiarySearchContainer, searchInput: bestiarySearchInput, getSortMode: getBestiarySortMode } = createCyclopediaSearchBar(getCyclopediaCreatureChips(), CYCLOPEDIA_BARE_FLAGS, [
    { mode: 'name', label: api.i18n.t('common.name') }, { mode: 'tier', label: api.i18n.t('common.tier') }, { mode: 'usage', label: ui('usage') }
  ]);
  bestiarySearchInput.title = [
    getCyclopediaSearchHelp('mage minotaur', 'orc OR troll', 'Orc'),
    ui('searchHelp.filters'),
    'event  unobtainable  ranged  melee  summon',
    'owned  normal  shiny  perfect-normal  perfect-shiny  awakened',
    `not:shiny  (${ui('filterStates.without')})`,
    'role:mage  tag:poison  is:event  is:unobtainable',
    'is:ranged  is:melee  has:summon',
    'hp:>500  ad:30-60  mr:<=20  range:>=4',
    ui('searchHelp.moreStats')
  ].join(String.fromCharCode(10));
  const creaturesBox = createCreatureBox('Creatures', getCyclopediaBestiaryCreatures());
  const unobtainableBox = createCreatureBox('Unobtainable', GAME_DATA.UNOBTAINABLE_CREATURES);

  // Read again each time Usage sorting is selected (see filterBoxItems), so it matches the detail panel.
  let creatureUsage = { mapsByGameId: new Map(), totalMaps: 0 };

  const getCreatureGameIdByName = (creatureName) => {
    const normalized = String(creatureName || '').trim().toLowerCase();
    if (!normalized) return null;
    const maps = window.BestiaryModAPI?.utility?.maps;
    let gameId = maps?.monsterNamesToGameIds?.get(normalized);
    if (gameId == null) {
      const entry = cyclopediaState.monsterNameMap?.get?.(normalized);
      gameId = entry?.monster?.gameId ?? entry?.index;
    }
    return gameId ?? null;
  };

  // Set custom flex values for height proportions: Creatures 60%, Unobtainable 40%
  creaturesBox.style.flex = '3 1 0';      // 3/5 = 60%
  unobtainableBox.style.flex = '2 1 0';   // 2/5 = 40%

  function buildBestiaryRowMeta(box) {
    // Lazy getters: only Tier / Usage sorting and `role:` filtering read these, so plain name search never pays for them.
    return buildCyclopediaListRowMeta(box, (labelClean) => {
      const getGameId = memoizeLazy(() => getCreatureGameIdByName(labelClean));
      const getAwakenKey = memoizeLazy(() => getAwakenTrackerBestiarySortKey(labelClean));
      return Object.defineProperties(createCreatureSearchSource(labelClean), Object.getOwnPropertyDescriptors({
        get usageCount() { return creatureUsage.mapsByGameId.get(getGameId())?.size ?? 0; },
        get awakenKey() { return getAwakenKey(); },
        get genePct() { return getAwakenKey().topTierGenePct; }
      }));
    });
  }

  let creaturesRowMetaCache = null;
  let unobtainableRowMetaCache = null;

  // Shared leading tiebreak: awaken category, then awakened-shiny first among awakened pairs.
  const compareAwakenCategory = (ka, kb) => {
    if (ka.categoryRank !== kb.categoryRank) return ka.categoryRank - kb.categoryRank;
    if (ka.anyAwakened && kb.anyAwakened) {
      const pa = ka.anyAwakenedShiny ? 0 : 1;
      const pb = kb.anyAwakenedShiny ? 0 : 1;
      if (pa !== pb) return pa - pb;
    }
    return 0;
  };

  const compareBestiaryUsage = (a, b) => {
    if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
    const ka = a.awakenKey;
    const kb = b.awakenKey;
    const byCategory = compareAwakenCategory(ka, kb);
    if (byCategory) return byCategory;
    if (kb.bestSum !== ka.bestSum) return kb.bestSum - ka.bestSum;
    if (kb.bestRank !== ka.bestRank) return kb.bestRank - ka.bestRank;
    return a.labelNorm.localeCompare(b.labelNorm);
  };

  const compareBestiaryTier = (a, b) => {
    const ka = a.awakenKey;
    const kb = b.awakenKey;
    const byCategory = compareAwakenCategory(ka, kb);
    if (byCategory) return byCategory;
    if (b.genePct !== a.genePct) return b.genePct - a.genePct;
    if (a.genePct === 100) {
      if (kb.bestRank !== ka.bestRank) return kb.bestRank - ka.bestRank;
      if (kb.topTierLevel !== ka.topTierLevel) return kb.topTierLevel - ka.topTierLevel;
    } else if (kb.bestRank !== ka.bestRank) {
      return kb.bestRank - ka.bestRank;
    }
    return a.labelNorm.localeCompare(b.labelNorm);
  };

  function filterBoxItems(box, searchTerm, mode = 'name', cachedRowMeta = null) {
    if (mode === 'usage' && box._cyclopediaOrderKey !== 'usage') creatureUsage = getCyclopediaCreatureUsage();
    return filterCyclopediaListRows(box, cachedRowMeta || buildBestiaryRowMeta(box), searchTerm, {
      orderKey: mode,
      bareFlags: CYCLOPEDIA_BARE_FLAGS,
      comparator: mode === 'usage' ? compareBestiaryUsage : mode === 'tier' ? compareBestiaryTier : null,
      formatLabel: (meta) => {
        if (mode === 'usage') return `${formatCyclopediaUsagePercent(meta.usageCount, creatureUsage.totalMaps)} ${meta.label}`;
        return mode === 'tier' ? `${meta.genePct}% ${meta.label}` : meta.label;
      }
    });
  }

  const noResultsCreatures = createNoResultsMessage(ui('resultsNoneCreatures'));
  const noResultsUnobtainable = createNoResultsMessage(ui('resultsNoneUnobtainable'));
  mountNoResultsInsideList(creaturesBox, noResultsCreatures);
  mountNoResultsInsideList(unobtainableBox, noResultsUnobtainable);

  const applyBestiarySearch = debounce(() => {
    const searchTerm = (bestiarySearchInput.value || '').trim();
    if (!creaturesRowMetaCache) creaturesRowMetaCache = buildBestiaryRowMeta(creaturesBox);
    if (!unobtainableRowMetaCache) unobtainableRowMetaCache = buildBestiaryRowMeta(unobtainableBox);
    const creaturesVisible = filterBoxItems(creaturesBox, searchTerm, getBestiarySortMode(), creaturesRowMetaCache);
    const unobtainableVisible = filterBoxItems(unobtainableBox, searchTerm, 'name', unobtainableRowMetaCache);
    const showNoResults = !!searchTerm;
    noResultsCreatures.style.display = showNoResults && creaturesVisible === 0 ? 'block' : 'none';
    noResultsUnobtainable.style.display = showNoResults && unobtainableVisible === 0 ? 'block' : 'none';
  }, CYCLOPEDIA_LIST_SEARCH_DEBOUNCE_MS);
  bestiarySearchInput.addEventListener('input', applyBestiarySearch);
  // Lets a creature's role or tag (detail column) fill this search with `role:<name>`.
  cyclopediaState.setBestiarySearchQuery = (query) => {
    if (!bestiarySearchInput.isConnected) return false;
    bestiarySearchInput.value = query;
    bestiarySearchInput.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  };

  const creaturesTitle = creaturesBox.querySelector('h2.cyclopedia-title');
  if (creaturesTitle && creaturesTitle.parentNode) {
    const titleHost = creaturesTitle.parentElement;
    if (titleHost && titleHost !== creaturesBox) {
      titleHost.insertAdjacentElement('afterend', bestiarySearchContainer);
    } else {
      creaturesTitle.insertAdjacentElement('afterend', bestiarySearchContainer);
    }
  } else {
    creaturesBox.prepend(bestiarySearchContainer);
  }

  leftCol.appendChild(creaturesBox);
  leftCol.appendChild(unobtainableBox);
  updateRightColInternal();
  return d;
}



// --- 10d. Arsenal (Equipment) Tab ---

function createEquipmentTabPage(selectedEquipment) {
  let equipmentPreviewTier = window.equipmentDatabase?.DEFAULT_EQUIPMENT_EFFECT_TIER ?? 5;
  const EQUIPMENT_PREVIEW_TIER_MAX = 6;
  const EQUIPMENT_PREVIEW_CYCLOPS_RARITY = 'AWAKEN-CYCLOPS-TIER';

  const clampEquipmentPreviewTier = (value) => {
    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed)) return 5;
    return Math.min(EQUIPMENT_PREVIEW_TIER_MAX, Math.max(1, parsed));
  };

  const applyEquipmentPreviewPortraitTier = (portraitRoot, tier) => {
    if (!portraitRoot) return;
    const portrait = portraitRoot.classList?.contains('equipment-portrait')
      ? portraitRoot
      : portraitRoot.querySelector?.('.equipment-portrait');
    if (!portrait) return;
    const rarityEl = portrait.querySelector('.has-rarity, [data-rarity]');
    if (!rarityEl) return;
    if (tier >= EQUIPMENT_PREVIEW_TIER_MAX) {
      rarityEl.setAttribute('data-rarity', EQUIPMENT_PREVIEW_CYCLOPS_RARITY);
    } else {
      rarityEl.setAttribute('data-rarity', String(tier));
    }
  };

  const getEquipmentPreviewEffectProps = (previewTier) => {
    if (previewTier < EQUIPMENT_PREVIEW_TIER_MAX) {
      return { tier: previewTier };
    }
    // In-battle Cyclops awaken upgrade — not numeric tier 6 (player equips stay T1–T5).
    return { tier: EQUIPMENT_PREVIEW_CYCLOPS_RARITY };
  };

  const resolveEquipmentPreviewSpriteId = (metadata, previewTier) => {
    if (!metadata) return null;
    if (previewTier < EQUIPMENT_PREVIEW_TIER_MAX) return metadata.spriteId ?? null;
    for (const key of ['awakenCyclopsSpriteId', 'cyclopsSpriteId', 'upgradedSpriteId', 'spriteId']) {
      const id = Number(metadata[key]);
      if (Number.isFinite(id)) return id;
    }
    return metadata.spriteId ?? null;
  };

  const mountEquipmentPreviewEffect = (root, effectComponent, tier, effectHost) => {
    const createUIComponent = globalThis.state?.utils?.createUIComponent;
    if (!root || !effectComponent || typeof createUIComponent !== 'function') return null;
    const previewTier = clampEquipmentPreviewTier(tier);

    const cyclopsFallbackProps = [
      { tier: EQUIPMENT_PREVIEW_CYCLOPS_RARITY },
      { tier: 5, awakenCyclops: true },
      { tier: 5, cyclopsUpgrade: true },
      { tier: 5 }
    ];

    const mountWithProps = (props) => {
      try {
        const component = createUIComponent(root, window.BAGameText.localize(effectComponent), props);
        if (component && typeof component.mount === 'function') component.mount();
        return component || null;
      } catch {
        return null;
      }
    };

    const initialProps = getEquipmentPreviewEffectProps(previewTier);
    let component = mountWithProps(initialProps);
    if (!component) return null;

    if (previewTier >= EQUIPMENT_PREVIEW_TIER_MAX) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const text = root.textContent || '';
          if (!/\bNaN\b/.test(text)) return;

          try {
            if (component && typeof component.unmount === 'function') component.unmount();
          } catch {
            // ignore
          }
          root.replaceChildren();

          for (let i = 1; i < cyclopsFallbackProps.length; i++) {
            const alt = mountWithProps(cyclopsFallbackProps[i]);
            if (!alt) continue;
            const altText = root.textContent || '';
            if (!/\bNaN\b/.test(altText)) {
              if (effectHost) effectHost._effectTooltipComponent = alt;
              return;
            }
            try {
              if (typeof alt.unmount === 'function') alt.unmount();
            } catch {
              // ignore
            }
            root.replaceChildren();
          }
        });
      });
    }

    return component;
  };

  const { root: d, leftCol, rightCol } = createCyclopediaTabShell();
  Object.assign(rightCol.style, { display: 'flex', flexDirection: 'column' });

  const createNote = (text) => createCyclopediaText(text, 'cyclopedia-map-note cyclopedia-muted', 'div');
  const createIcon = (name, alt, title = '') => createCyclopediaIcon(`/assets/icons/${name}.png`, alt, title);

  // ---- Where an item drops

  let equipmentSources = null;

  /**
   * Every item's maps: gameId -> Map(roomId -> { roomId, isRaid, floors, creatures, offer }). `floors`: the floors it is on
   * in a room of type 'multi' (a board per floor), else null. `creatures`: names of the enemies that wear it.
   * `offer`: { floor, chance, stamina, perDrop } on the floor with the lowest average stamina per drop, null when unknown.
   */
  function getEquipmentSources() {
    if (equipmentSources) return equipmentSources;
    const sources = new Map();
    let hasDropChances = true;
    getCyclopediaAllRoomEntries().forEach(([, room]) => {
      const roomId = room?.id;
      if (!roomId) return;
      const isMulti = room.type === 'multi' && Array.isArray(room.floorFiles);
      const getSource = (gameId, floor) => {
        if (!sources.has(gameId)) sources.set(gameId, new Map());
        const rooms = sources.get(gameId);
        if (!rooms.has(roomId)) {
          rooms.set(roomId, { roomId, isRaid: room.raid === true, floors: isMulti ? new Set() : null, creatures: new Set(), offer: null });
        }
        const source = rooms.get(roomId);
        source.floors?.add(floor);
        return source;
      };
      try {
        // The chance only grows with the floor, so a room with one board is best on its last floor
        const floors = isMulti ? room.floorFiles.map((_, floor) => floor) : [CYCLOPEDIA_MAX_FLOOR];
        floors.forEach((floor) => {
          const actors = isMulti ? room.floorFiles[floor]?.data?.actors : room.file?.data?.actors;
          (Array.isArray(actors) ? actors : []).forEach((actor) => {
            const name = actor?.equip?.gameId ? getGameMonster(actor.id)?.metadata?.name : null;
            if (name) getSource(actor.equip.gameId, floor).creatures.add(name);
          });
          const stamina = mapsDbRef.getMapStaminaCost?.(roomId, floor);
          const drops = mapsDbRef.getMapDropChances?.(roomId, floor, false);
          if (!drops) hasDropChances = false;
          drops?.equipmentItems.forEach(({ id, chance }) => {
            if (id == null || !(chance > 0) || !stamina) return;
            const source = getSource(id, floor);
            const perDrop = stamina / chance;
            if (!source.offer || perDrop < source.offer.perDrop) source.offer = { floor, chance, stamina, perDrop };
          });
        });
      } catch (error) {
        console.warn('[Cyclopedia] Error reading the equipment of a room:', roomId, error);
      }
    });
    // The game's drop tables can load late: look again next time
    if (hasDropChances && sources.size) equipmentSources = sources;
    return sources;
  }

  // ---- Usage in the player's saved boards

  // Board configs name their equipment under several keys (top level or nested in `piece`), in priority order.
  const getConfigEquipIdCandidates = (cfg) => [
    cfg?.equipId,
    cfg?.equipmentId,
    cfg?.itemId,
    cfg?.piece?.equipId,
    cfg?.piece?.equipmentId,
    cfg?.piece?.itemId
  ].filter((v) => v != null);

  function resolveConfigEquipmentGameId(cfg, equipLookup, equipGameIdSet) {
    if (!cfg || typeof cfg !== 'object') return null;

    for (const raw of getConfigEquipIdCandidates(cfg)) {
      if (equipLookup.has(raw)) return equipLookup.get(raw);
      const rawStr = String(raw);
      for (const [equipKey, gameId] of equipLookup.entries()) {
        if (String(equipKey) === rawStr) return gameId;
      }
      // Some payloads may already carry gameId directly
      if (equipGameIdSet.has(raw)) return raw;
      if (equipGameIdSet.has(rawStr)) {
        for (const gid of equipGameIdSet) {
          if (String(gid) === rawStr) return gid;
        }
      }
    }
    return null;
  }

  /**
   * Item usage in the player's saved boards (see collectCyclopediaUsage), plus `statCounts`:
   * gameId -> { ad, ap, hp }, counting every equipped copy.
   */
  function getEquipmentUsage() {
    const statCounts = new Map();
    try {
      const context = globalThis.state?.player?.getSnapshot?.()?.context;
      const equips = context?.equips ?? [];
      const equipLookup = new Map(equips.map((e) => [e.id, e.gameId]));
      const equipByIdStr = new Map(equips.map((e) => [String(e.id), e]));
      const equipGameIdSet = new Set(equips.map((e) => e.gameId));
      const usage = collectCyclopediaUsage(context, (cfg) => {
        const gameId = resolveConfigEquipmentGameId(cfg, equipLookup, equipGameIdSet);
        if (gameId == null) return null;
        if (!statCounts.has(gameId)) statCounts.set(gameId, { ad: 0, ap: 0, hp: 0 });
        const stat = equipByIdStr.get(String(getConfigEquipIdCandidates(cfg)[0]))?.stat;
        if (stat === 'ad' || stat === 'ap' || stat === 'hp') statCounts.get(gameId)[stat]++;
        return gameId;
      });
      return { ...usage, statCounts };
    } catch (error) {
      console.warn('[Cyclopedia] Error reading equipment usage:', error);
      return { mapsByGameId: new Map(), totalMaps: 0, statCounts };
    }
  }

  // ---- Details

  const formatPerDrop = (perDrop) => FormatUtils.number(Math.round(perDrop));

  const createMapLink = (roomId, floors = null) => {
    const link = createCyclopediaLink(getCyclopediaRoomDisplayName(roomId), ui('goToMap'), () => NavigationHandler.navigateToMapByRoomId(roomId), 'text-whiteExp');
    appendFloorPercentBadge(link, floors, getCyclopediaRoomByMapId(roomId)?.floorFiles?.length);
    return link;
  };

  /** Effect text of the last drawn item, to unmount before the next one. */
  let effectHost = {};

  function unmountEffect() {
    try {
      effectHost._effectTooltipComponent?.unmount?.();
    } catch {
      // ignore
    }
    effectHost = {};
  }

  /** The item's picture and effect text on the chosen tier. */
  function createEffectRow({ metadata } = {}) {
    unmountEffect();
    const tier = clampEquipmentPreviewTier(equipmentPreviewTier);
    const frameTier = Math.min(tier, 5);
    let portrait = api.ui.components.createItemPortrait({
      itemId: resolveEquipmentPreviewSpriteId(metadata, tier) ?? metadata?.spriteId,
      tier: frameTier
    });
    if (portrait.tagName === 'BUTTON' && portrait.firstChild) portrait = portrait.firstChild;
    applyEquipmentPreviewPortraitTier(portrait, tier);
    cyclopediaApplyCodexPortrait(portrait, false, frameTier);

    const text = document.createElement('div');
    text.className = 'cyclopedia-effect-text';
    if (metadata?.description) {
      text.innerHTML = metadata.description;
    } else {
      const component = metadata?.EffectComponent
        ? mountEquipmentPreviewEffect(text, metadata.EffectComponent, tier, effectHost)
        : null;
      if (component) effectHost._effectTooltipComponent = component;
      else text.textContent = api.i18n.t('common.noDescriptionAvailable');
    }
    const row = document.createElement('div');
    row.className = 'cyclopedia-effect';
    row.append(portrait, text);
    return row;
  }

  function createEffectPanel(equipment) {
    const { panel, body } = createCyclopediaPanel(ui('effect'));
    const { bar, setActive } = window.BAPanelStyle.tabBar(
      Array.from({ length: EQUIPMENT_PREVIEW_TIER_MAX }, (_, i) => ({
        id: String(i + 1),
        label: `T${i + 1}`,
        title: i + 1 === EQUIPMENT_PREVIEW_TIER_MAX ? ui('awakenCyclopsTier') : api.i18n.t('common.tierNumber', { n: i + 1 })
      })),
      {
        active: String(equipmentPreviewTier),
        onSelect: (id) => {
          equipmentPreviewTier = clampEquipmentPreviewTier(id);
          setActive(String(equipmentPreviewTier));
          body.lastChild.replaceWith(createEffectRow(equipment));
        }
      }
    );
    bar.style.margin = '0 0 6px';
    body.append(bar, createEffectRow(equipment));
    return panel;
  }

  /** One map of the farm list. */
  function createFarmRow({ roomId, isRaid, floors, creatures, offer }) {
    const row = document.createElement('div');
    row.className = 'cyclopedia-farm-row';
    const name = document.createElement('div');
    name.className = 'cyclopedia-farm-name';
    name.appendChild(createMapLink(roomId, floors));
    if (isRaid) name.appendChild(createIcon('raid', api.i18n.t('common.raid'), ui('raidOnly')));
    const details = document.createElement('div');
    details.className = 'cyclopedia-muted';
    // Some event maps are in no region
    const regionName = resolveCyclopediaRoomRegionName(roomId);
    const region = regionName === cyclopediaGetRegionDisplayName('Unknown Region') ? '' : regionName;
    details.append(region);
    [...creatures].sort().forEach((creature, i) => {
      if (i || region) details.append(i ? ', ' : ': ');
      details.append(createCyclopediaLink(creature, ui('openInBestiary', { name: creature }), () => cyclopediaOpenPage('creature', creature)));
    });
    name.appendChild(details);
    const chance = createCyclopediaText(offer ? formatCyclopediaChance(offer.chance, 2) : '-');
    if (offer) chance.title = ui('perWinOnFloor', { floor: offer.floor });
    row.append(
      cyclopediaCreateMapThumbnail(roomId, '', 32),
      name,
      chance,
      createCyclopediaText(offer ? String(offer.stamina) : getCyclopediaRoomStaminaLabel(roomId, floors) ?? '-'),
      createCyclopediaText(offer ? formatPerDrop(offer.perDrop) : '-', offer ? 'text-whiteExp' : '')
    );
    return row;
  }

  /** Maps that drop the item, the least stamina per drop first. */
  function createFarmPanel(equipId) {
    const { panel, body } = createCyclopediaPanel(ui('whereToFarm'), {
      note: createCyclopediaText(ui('atBestFloor'), 'cyclopedia-muted'), className: 'cyclopedia-lined cyclopedia-farm'
    });
    const order = globalThis.mapsDatabase.buildMapOrderIndex();
    const place = ({ roomId }) => order.get(roomId) ?? Number.MAX_SAFE_INTEGER;
    const cost = ({ offer }) => offer?.perDrop ?? Number.MAX_VALUE;
    // To whole stamina, so that maps shown as equal stay in game order
    const sources = [...(getEquipmentSources().get(equipId)?.values() ?? [])]
      .sort((a, b) => Math.round(cost(a)) - Math.round(cost(b)) || place(a) - place(b));
    if (!sources.length) {
      body.appendChild(createNote(ui('farmNone')));
      return panel;
    }
    const header = document.createElement('div');
    header.className = 'cyclopedia-farm-row cyclopedia-muted';
    header.append(createCyclopediaText(ui('kinds.map')), createCyclopediaText(''), ...[
      [ui('chance'), ui('chanceTitle')],
      [api.i18n.t('common.fight'), ui('fightTitle')],
      [ui('drop'), ui('dropTitle')]
    ].map(([label, title], i) => {
      const cell = createCyclopediaText(label);
      cell.title = title;
      if (i) cell.appendChild(createIcon('stamina', 'Stamina'));
      return cell;
    }));
    body.append(header, ...sources.map(createFarmRow));
    return panel;
  }

  /** Maps where the item can be the daily boosted item. The chance is the same on all of them. */
  function createBoostedPanel(equipName) {
    const wiki = GAME_DATA.HARDCODED_BOOSTED_MAP[equipName];
    const order = globalThis.mapsDatabase.buildMapOrderIndex();
    const maps = (typeof wiki === 'string' ? wiki.split(',') : [])
      .map((name) => name.trim())
      .filter(Boolean)
      .map((name) => ({ name, roomId: resolveCyclopediaRoomIdByName(name) }))
      .sort((a, b) => (order.get(a.roomId) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.roomId) ?? Number.MAX_SAFE_INTEGER));
    const getPerDrop = ({ roomId }) => {
      const stamina = roomId && mapsDbRef.getMapStaminaCost?.(roomId);
      const chance = stamina && mapsDbRef.getMapDropChances?.(roomId, 0, true)?.equipment;
      return chance > 0 ? stamina / chance : null;
    };
    let note = null;
    const perDrop = maps.map(getPerDrop).find(Boolean);
    if (perDrop) {
      note = createCyclopediaText(`${ui('drop')} `, 'cyclopedia-muted cyclopedia-boosted-note');
      note.title = ui('boostedDropTitle');
      note.append(createCyclopediaText(formatPerDrop(perDrop), 'text-whiteExp'), createIcon('stamina', 'Stamina'));
    }
    const { panel, body } = createCyclopediaPanel(ui('whenBoosted'), { note, className: maps.length ? 'cyclopedia-item-rows-wide' : '' });
    if (!maps.length) {
      body.appendChild(createNote(wiki === false ? ui('boostedNever') : ui('boostedUnknown')));
      return panel;
    }
    body.append(...maps.map(({ name, roomId }) => {
      const row = document.createElement('div');
      row.className = 'cyclopedia-item-row';
      const label = document.createElement('div');
      label.className = 'cyclopedia-item-row-text';
      label.append(roomId ? createMapLink(roomId) : name);
      if (roomId) row.appendChild(cyclopediaCreateMapThumbnail(roomId, '', 28));
      row.appendChild(label);
      return row;
    }));
    return panel;
  }

  // ---- Owned copies

  const EQUIPMENT_STATS = [
    { stat: 'hp', label: 'Hitpoints', icon: 'heal' },
    { stat: 'ad', label: 'Attack Damage', icon: 'attackdamage' },
    { stat: 'ap', label: 'Ability Power', icon: 'abilitypower' }
  ];

  /** Copies per stat (columns) and tier (rows). */
  function createOwnedPanel(owned, equipment) {
    const { panel, body } = createCyclopediaPanel(ui('copies'), { className: owned.length ? 'cyclopedia-owned' : '' });
    if (!owned.length) {
      body.appendChild(createNote(ui('itemNotOwned')));
      return panel;
    }
    const createCell = (count, title, picture) => {
      const cell = document.createElement('span');
      cell.title = title;
      cell.classList.toggle('cyclopedia-owned-none', !count);
      cell.append(picture, `x${count}`);
      return cell;
    };
    const countOf = (stat, tier) => owned.filter((equip) => equip.stat === stat && (tier === undefined || (equip.tier || 1) === tier)).length;
    body.append(...EQUIPMENT_STATS.map(({ stat, label, icon }) => createCell(countOf(stat), label, createIcon(icon, label))));
    for (let tier = 5; tier >= 1; tier--) {
      body.append(...EQUIPMENT_STATS.map(({ stat, label }) => {
        let portrait = api.ui.components.createItemPortrait({ itemId: equipment?.metadata?.spriteId, stat, tier });
        if (portrait.tagName === 'BUTTON' && portrait.firstChild) portrait = portrait.firstChild;
        return createCell(countOf(stat, tier), `${api.i18n.t('common.tierNumber', { n: tier })}, ${label}`, portrait);
      }));
    }
    return panel;
  }

  function createUsagePanel(equipId) {
    const { mapsByGameId, statCounts, totalMaps } = getEquipmentUsage();
    const usedOnMaps = mapsByGameId.get(equipId);
    const { panel, body } = createCyclopediaPanel(ui('playerUsage'), { className: 'cyclopedia-lined' });
    body.appendChild(createNote(formatCyclopediaUsageLine(usedOnMaps?.size ?? 0, totalMaps)));
    if (!usedOnMaps?.size) return panel;
    const order = globalThis.mapsDatabase.buildMapOrderIndex();
    body.append(
      ...EQUIPMENT_STATS.map(({ stat, label, icon }) => (
        createCyclopediaFactRow(label, `x${statCounts.get(equipId)?.[stat] ?? 0}`, { icon: createIcon(icon, label) }))),
      ...[...usedOnMaps]
        .sort(([a], [b]) => (order.get(a) ?? Number.MAX_SAFE_INTEGER) - (order.get(b) ?? Number.MAX_SAFE_INTEGER))
        .map(([roomId, { floors, counts }]) => (
          createCyclopediaFactRow(createMapLink(roomId, floors), Math.max(...counts) > 1 ? formatCyclopediaCountRange(counts) : '')))
    );
    return panel;
  }

  function updateRightCol() {
    unmountEffect();
    const equipName = selectedEquipment;
    const equipId = equipName ? resolveCyclopediaEquipmentGameId(equipName) : null;
    if (equipId == null) {
      showCyclopediaColumns(rightCol, 'cyclopedia-map-single', createCyclopediaColumn(
        createCyclopediaColumnTitle(equipName || ui('equipmentDetails')),
        createNote(equipName ? ui('itemNotFound') : ui('pickItem'))
      ));
      return;
    }
    const equipment = globalThis.state.utils.getEquipment(equipId);
    const owned = (globalThis.state?.player?.getSnapshot?.()?.context?.equips || []).filter((equip) => equip.gameId === equipId);
    showCyclopediaColumns(
      rightCol,
      'cyclopedia-arsenal',
      createCyclopediaColumn(
        createCyclopediaColumnTitle(equipName),
        createCyclopediaGrid(createEffectPanel(equipment), createFarmPanel(equipId), createBoostedPanel(equipName))
      ),
      createCyclopediaColumn(
        createCyclopediaColumnTitle(ui('chips.ownedEquipment'), FormatUtils.number(owned.length)),
        createCyclopediaGrid(createOwnedPanel(owned, equipment), createUsagePanel(equipId))
      )
    );
  }

  const { searchContainer: equipmentSearchContainer, searchInput: equipmentSearchInput, getSortMode: getEquipmentSortMode } = createCyclopediaSearchBar(getCyclopediaEquipmentChips(), CYCLOPEDIA_EQUIPMENT_FLAGS, [
    { mode: 'name', label: api.i18n.t('common.name') }, { mode: 'usage', label: ui('usage') }
  ]);
  equipmentSearchInput.title = [
    getCyclopediaSearchHelp('haste boots', 'sword OR axe', 'Epee'),
    ui('searchHelp.filters'),
    'event  owned  unowned  complete  t5  t5hp  t5ad  t5ap',
    `not:owned  (${ui('filterStates.without')})`
  ].join('\n');

  const equipmentBox = createBox({
    title: 'Equipment',
    items: GAME_DATA.ALL_EQUIPMENT,
    type: 'equipment',
    selected: selectedEquipment,
    onSelect: (name) => {
      selectedEquipment = name;
      updateRightCol();
    }
  });
  Object.assign(equipmentBox.style, { flex: '1 1 0', minHeight: '0' });
  const equipmentTitle = equipmentBox.querySelector('h2.cyclopedia-title');
  if (equipmentTitle && equipmentTitle.parentNode) {
    equipmentTitle.insertAdjacentElement('afterend', equipmentSearchContainer);
  } else {
    equipmentBox.prepend(equipmentSearchContainer);
  }

  // Read again each time Usage sorting is selected (see filterEquipmentBoxItems), so it matches the detail panel.
  let equipmentUsage = { mapsByGameId: new Map(), totalMaps: 0 };

  function buildEquipmentRowMeta(box) {
    return buildCyclopediaListRowMeta(box, (label) => {
      const getGameId = memoizeLazy(() => resolveCyclopediaEquipmentGameId(label));
      return Object.defineProperties(createEquipmentSearchSource(label), Object.getOwnPropertyDescriptors({
        get usageCount() { return equipmentUsage.mapsByGameId.get(getGameId())?.size ?? 0; }
      }));
    });
  }

  let equipmentRowMetaCache = null;

  function filterEquipmentBoxItems(searchTerm, mode = 'name') {
    if (mode === 'usage' && equipmentBox._cyclopediaOrderKey !== 'usage') equipmentUsage = getEquipmentUsage();
    if (!equipmentRowMetaCache) {
      equipmentRowMetaCache = buildEquipmentRowMeta(equipmentBox);
    }
    return filterCyclopediaListRows(equipmentBox, equipmentRowMetaCache, searchTerm, {
      orderKey: mode,
      bareFlags: CYCLOPEDIA_EQUIPMENT_FLAGS,
      comparator: mode === 'usage'
        ? (a, b) => (b.usageCount - a.usageCount) || a.labelNorm.localeCompare(b.labelNorm)
        : null,
      formatLabel: (meta) => {
        if (mode !== 'usage') return meta.label;
        return `${formatCyclopediaUsagePercent(meta.usageCount, equipmentUsage.totalMaps)} ${meta.label}`;
      }
    });
  }

  const noResultsEquipment = createNoResultsMessage(ui('resultsNoneEquipment'));
  mountNoResultsInsideList(equipmentBox, noResultsEquipment);

  const applyEquipmentSearch = debounce(() => {
    const searchTerm = (equipmentSearchInput.value || '').trim();
    const visibleCount = filterEquipmentBoxItems(searchTerm, getEquipmentSortMode());
    noResultsEquipment.style.display = searchTerm && visibleCount === 0 ? 'block' : 'none';
  }, CYCLOPEDIA_LIST_SEARCH_DEBOUNCE_MS);
  equipmentSearchInput.addEventListener('input', applyEquipmentSearch);

  leftCol.appendChild(equipmentBox);

  updateRightCol();
  return d;
}

// --- 10e. Inventory Tab ---

const CYCLOPEDIA_INVENTORY_SUMMARY = 'Summary';

/** Where the game records a bought upgrade: `[player field, bit]`. */
const CYCLOPEDIA_UPGRADE_FLAGS = {
  premium: ['flags', 1],
  mountainFortress: ['flags', 4],
  rookgaardDlc: ['flags', 7],
  sandbox: ['flags', 8],
  carlinDlc: ['flags', 9],
  dailyBoostedMap: ['flags', 10],
  yasirTradingContract: ['flags', 11],
  monsterSqueezer: ['flags', 13],
  forge: ['flags', 14],
  autosetup: ['flags', 15],
  autoplay: ['flags', 16],
  hygenie: ['flags', 17],
  kazDlc: ['flags', 23],
  monsterCauldron: ['flags', 24],
  ofDlc: ['flags', 29],
  villainDlc: ['flags', 30],
  monsterRaids: ['flagsB', 1],
  dungeonAscension: ['flagsB', 5],
  starterBundle: ['flagsB', 10],
  drMephistopheles: ['flagsB', 11],
  creatureAwakening: ['flagsB', 12],
  gazerBundle: ['flagsB', 13],
  ankDlc: ['flagsB', 14],
  goto: ['flagsB', 15],
  staminaRefiller: ['flagsB', 16]
};

/** Upgrades the game records in fields of their own instead of in a flag. */
const CYCLOPEDIA_UPGRADE_CHECKS = {
  extraStaminaPoints: (context) => context?.extraStaminaPoints > 0,
  bestiaryContainer: (context) => getCyclopediaBestiaryContainerSteps(context) > 0,
  npcTask: (context) => !!context?.questLog?.task,
  halloweenPass: (context) => !!context?.questLog?.halloween,
  halloweenPassVip: (context) => !!context?.questLog?.halloween?.pass,
  christmasPass: (context) => !!context?.questLog?.xmas,
  christmasPassVip: (context) => !!context?.questLog?.xmas?.pass,
  // Each id with the one of its golden/alternate look, where it has one
  goldenOutfit: (context) => ownsCyclopediaCodexEntry('outfit', [1210, 1211], context),
  scorpionKing: (context) => ownsCyclopediaCodexEntry('mount', [406], context)
};

/** Outfits and mounts the Outfiter mod adds to the player's codex do not count. */
function ownsCyclopediaCodexEntry(category, ids, context) {
  return ids.some((id) => context?.codex?.[category]?.[id] > 0 && !window.Outfiter?.isAdded?.(category, id));
}

/** Upgrades with too many steps for a card each show how far the player is instead of "Owned". */
const CYCLOPEDIA_UPGRADE_PROGRESS = {
  extraStaminaPoints: (context) => `${context?.extraStaminaPoints || 0}/120`,
  bestiaryContainer: (context) => ui('slotCount', { n: FormatUtils.number(40 + getCyclopediaBestiaryContainerSteps(context) * 10) })
};

function getCyclopediaBestiaryContainerSteps(context) {
  return (context?.monsterContainerTierGold || 0) + (context?.monsterContainerTierCoin || 0);
}

/** Main raid of each event. The game sells the event's pass only while that event's raids run. */
const CYCLOPEDIA_EVENT_RAID_ROOMS = { halloween: 'crhw', christmas: 'kxmas' };
/** Player exp at level 100 (400 exp per level), where the store starts to show the Gazer Bundle. */
const CYCLOPEDIA_GAZER_BUNDLE_MIN_EXP = 39600;

/** Same rule as the game: S+ is a rank of team size + 1 (1 for solo maps) or higher. */
function hasCyclopediaSPlusRank(roomId, context) {
  const maxTeamSize = getCyclopediaRoomByMapId(roomId)?.maxTeamSize;
  const rank = context?.rooms?.[roomId]?.rank || 0;
  return maxTeamSize > 0 && rank >= (maxTeamSize <= 1 ? 1 : maxTeamSize + 1);
}

/** Why the store does not offer an upgrade right now, or '' if it does, as the key of its text (`upgrade.<key>`, `upgradeShort.<key>`). The price is not considered. */
function getCyclopediaUpgradeBlocker(itemKey, context) {
  const owns = (key) => isCyclopediaUpgradeOwned(key, context);
  const [, event, vip] = itemKey.match(/^(halloween|christmas)Pass(Vip)?$/) || [];
  if (event) {
    const raids = globalThis.state?.raids?.getSnapshot?.()?.context?.list || [];
    if (!raids.some((raid) => raid.roomId === CYCLOPEDIA_EVENT_RAID_ROOMS[event])) return 'eventNotLive';
    return vip && !owns(`${event}Pass`) ? 'needsFreePass' : '';
  }
  switch (itemKey) {
    case 'autoplay': return 'needsPremium';
    case 'staminaRefiller': return owns('autoplay') ? '' : 'needsAutoplay';
    case 'creatureAwakening': return owns('mountainFortress') ? '' : 'needsMountainFortress';
    case 'gazerBundle': {
      const unlocked = ['creatureAwakening', 'starterBundle', 'drMephistopheles'].some(owns);
      return unlocked || context?.exp >= CYCLOPEDIA_GAZER_BUNDLE_MIN_EXP ? '' : 'needsLevel';
    }
    case 'ofDlc': return ['ofbed', 'offire'].every((id) => hasCyclopediaSPlusRank(id, context)) ? '' : 'needsSPlus';
    case 'kazDlc': return hasCyclopediaSPlusRank('klab', context) ? '' : 'needsSPlus';
  }
  // The daycare slots and plant levels are bought in order
  const steps = Object.values(INVENTORY_CONFIG?.storeTabs || {}).flat();
  const previous = /^(dragonPlant|daycareSlot)/.test(itemKey) && steps[steps.indexOf(itemKey) - 1];
  return previous && !owns(previous) ? 'needsPreviousStep' : '';
}

/** Second line of an upgrade's status, as the key of its text: '' once there is nothing left to buy. */
function getCyclopediaUpgradeAvailability(itemKey, context) {
  const canBuyMore = itemKey === 'bestiaryContainer' || (itemKey === 'extraStaminaPoints' && !(context?.extraStaminaPoints >= 120));
  if (isCyclopediaUpgradeOwned(itemKey, context) && !canBuyMore) return '';
  return getCyclopediaUpgradeBlocker(itemKey, context) || 'available';
}

function getCyclopediaUpgradeStatus(itemKey, context) {
  const progress = CYCLOPEDIA_UPGRADE_PROGRESS[itemKey];
  if (progress) return progress(context);
  return isCyclopediaUpgradeOwned(itemKey, context) ? ui('upgrade.owned') : ui('upgrade.notOwned');
}

function isCyclopediaUpgradeOwned(itemKey, context) {
  // Baby plant = tier 1, Dragon Plant Lv. 1-5 = tiers 2-6
  if (itemKey === 'babyDragonPlant') return (context?.questLog?.plant?.tier || 0) >= 1;
  const [, group, step] = itemKey.match(/^(dragonPlant|daycare)(?:Slot)?(\d*)$/) || [];
  if (group === 'dragonPlant') return (context?.questLog?.plant?.tier || 0) >= Number(step || 1) + 1;
  if (group === 'daycare') return (context?.daycareSlots?.length || 0) >= Number(step || 1);
  if (CYCLOPEDIA_UPGRADE_CHECKS[itemKey]) return CYCLOPEDIA_UPGRADE_CHECKS[itemKey](context);
  const [field, bit] = CYCLOPEDIA_UPGRADE_FLAGS[itemKey] || [];
  return !!field && (Number(context?.[field]) & (1 << bit)) !== 0;
}

function createInventoryTabPage(pendingGazerSelection = null) {
  const inventoryCategories = getCyclopediaInventoryCategories();
  let selectedCategory = pendingGazerSelection ? CYCLOPEDIA_GAZERS_CATEGORY : CYCLOPEDIA_INVENTORY_SUMMARY;
  // An item group such as 'Stamina Potions'; null on the summary
  let selectedItem = pendingGazerSelection ? CYCLOPEDIA_GAZERS_CATEGORY : null;
  let itemsBox = null;
  /** Functions that bring the owned counts on screen up to date with the given player context. */
  let countUpdaters = [];

  const { root: d, leftCol, rightCol } = createCyclopediaTabShell({
    onPhoneChange: (isPhone) => leftCol.classList.toggle('cyclopedia-lists-side', isPhone)
  });

  const getPlayerContext = () => globalThis.state?.player?.getSnapshot()?.context;

  const createListBox = (title, items, selected, onSelect) => createBox({ title, items, selected, onSelect });

  const getOwnedCount = (itemKey, context) => {
    const currency = CURRENCY_CONFIG[itemKey];
    if (currency) {
      const value = currency.gameStatePath.split('.').reduce((node, part) => node?.[part], context);
      return Number(value) || 0;
    }
    return inventoryDatabase.getInventoryItemCount(context?.inventory, itemKey);
  };

  const formatOwnedCount = (itemKey, count) => (
    CURRENCY_CONFIG[itemKey] ? FormatUtils.currency(count) : FormatUtils.number(count)
  );

  const refreshOwnedCounts = () => {
    const context = getPlayerContext();
    countUpdaters.forEach((update) => update(context));
  };

  /** One line under an item: picture, text, and a note on the right. With `onOpen` a click opens what it shows. */
  const createItemRow = ({ portrait, text, side = '', onOpen }) => {
    const row = document.createElement(onOpen ? 'button' : 'div');
    if (onOpen) {
      row.type = 'button';
      row.addEventListener('click', onOpen);
    }
    row.className = 'cyclopedia-item-row focus-style-visible pixel-font-14';
    const label = document.createElement('div');
    label.className = 'cyclopedia-item-row-text';
    label.textContent = text;
    const sideText = document.createElement('div');
    sideText.className = 'cyclopedia-item-row-side cyclopedia-muted';
    sideText.textContent = side;
    if (portrait) row.appendChild(portrait);
    row.append(label, sideText);
    return row;
  };

  /** Rows under a heading. `wide` puts them side by side, as many as fit. */
  const createItemRowList = (heading, rows, wide = false) => {
    const list = document.createElement('div');
    if (wide) list.className = 'cyclopedia-item-rows-wide';
    const title = document.createElement('div');
    title.className = 'text-whiteHighlight';
    title.textContent = heading;
    list.append(title, ...rows);
    return list;
  };

  /** The maps an expansion unlocks; a click opens the map on the Maps tab. */
  const createExpansionMapList = (maps) => createItemRowList(ui('mapsYouGet'), Object.entries(maps).map(([roomId, level]) => {
    const mapName = globalThis.state?.utils?.ROOM_NAME?.[roomId] || roomId;
    return createItemRow({
      portrait: cyclopediaCreateMapThumbnail(roomId, '', 32),
      text: mapName,
      side: `Lv. ${level}`,
      onOpen: () => {
        const region = findCyclopediaRegionByMapId(roomId);
        const regionName = region ? cyclopediaGetRegionDisplayName(region.id) : resolveCyclopediaRoomRegionName(roomId);
        window.cyclopediaHomeSearchNavigate?.({ type: 'map', regionName, mapName });
      }
    });
  }));

  /** What a bundle holds; a click on an item or gazer opens its page. */
  const createBundleRewardList = (rewards) => createItemRowList(ui('includes'), rewards.map(({ itemKey, creature, name, icon, amount }) => {
    let portrait;
    if (itemKey) portrait = cyclopediaCreateInventoryPortrait(itemKey, 32);
    else if (icon) portrait = createIconImage(icon, 32);
    else portrait = cyclopediaCreateCreaturePortrait(creature, 28);
    let onOpen = null;
    if (itemKey) onOpen = () => openItem(itemKey);
    else if (creature) onOpen = () => openFromSummary(CYCLOPEDIA_GAZERS_CATEGORY, CYCLOPEDIA_GAZERS_CATEGORY, icon ? null : creature);
    return createItemRow({ portrait, text: `${amount}x ${localizeCyclopediaItemText(name || creature) || cyclopediaGetInventoryDisplayName(itemKey)}`, onOpen });
  }), true);

  const createIconImage = (src, sizePx) => {
    const img = document.createElement('img');
    cyclopediaFitPixelImage(img, sizePx);
    img.src = src;
    img.alt = '';
    img.className = 'pixelated';
    return img;
  };

  /**
   * Card with a picture, the name on the left and the status on the right; on a narrow card the status wraps under the name.
   * `key` is what cyclopediaSelectVariant finds the card by.
   */
  const createCard = ({ key, name, portrait, rarity }) => {
    const card = document.createElement('div');
    card.className = 'cyclopedia-item frame-1 surface-regular pixel-font-14 text-whiteRegular';
    card.dataset.itemKey = key;
    const slot = document.createElement('div');
    slot.className = 'cyclopedia-result-icon container-slot surface-darker';
    if (rarity) appendCyclopediaRarityFrame(slot, rarity);
    if (portrait) slot.appendChild(portrait);

    const heading = document.createElement('div');
    heading.className = 'cyclopedia-item-heading';
    const title = document.createElement('div');
    const nameText = document.createElement('span');
    nameText.className = 'pixel-font-16 text-whiteHighlight';
    nameText.textContent = name;
    title.appendChild(nameText);
    if (rarity) {
      nameText.style.color = INVENTORY_CONFIG.rarityColors[rarity] || '';
    }
    const status = document.createElement('div');
    status.className = 'cyclopedia-item-status cyclopedia-muted';
    heading.append(title, status);

    const body = document.createElement('div');
    body.className = 'cyclopedia-item-body';
    body.appendChild(heading);
    card.append(slot, body);
    return { card, body, status };
  };

  const createSourceLine = (source) => {
    const line = document.createElement('div');
    line.className = 'cyclopedia-item-source cyclopedia-muted';
    // Prices: the coin's picture instead of its name
    const parts = ui('from', { source: inventoryDatabase.localizeSources(source) || api.i18n.t('common.unknown') }).split(/(?<=\d) (gold|Beast Coins)\b/);
    line.append(...parts.map((part, i) => {
      if (i % 2 === 0) return part;
      const coin = document.createElement('img');
      coin.src = part === 'gold' ? '/assets/icons/goldpile.png' : '/assets/icons/beastcoin.png';
      coin.alt = ` ${part}`;
      coin.title = part === 'gold' ? localizeCyclopediaItemText('Gold') : part;
      coin.className = 'cyclopedia-coin pixelated';
      return coin;
    }));
    return line;
  };

  /** "Owned N" in a card's status, kept up to date. */
  const addOwnedCount = (status, countOwned, format = FormatUtils.number) => {
    const count = document.createElement('span');
    status.append(ui('chips.ownedEquipment'), count);
    countUpdaters.push((context) => {
      const owned = countOwned(context);
      count.textContent = format(owned);
      const full = FormatUtils.number(owned);
      count.title = count.textContent === full ? '' : full;
      count.classList.toggle('text-whiteExp', owned > 0);
    });
  };

  const createItemCard = (itemKey) => {
    const { text = '', note = '', rarity, obtain, maps, rewards } = inventoryTooltips[itemKey] || {};
    const { card, body, status } = createCard({
      key: itemKey,
      name: cyclopediaGetInventoryDisplayName(itemKey),
      portrait: cyclopediaCreateInventoryPortrait(itemKey),
      rarity
    });
    // The game's flavour quotes are paragraphs of their own
    for (const paragraph of [...text.split('\n\n'), note].filter(Boolean)) {
      const line = document.createElement('div');
      if (paragraph.startsWith('"')) line.className = 'cyclopedia-muted';
      line.innerHTML = localizeCyclopediaItemText(paragraph); // fixed text from inventory-database.js, may hold an icon
      body.appendChild(line);
    }
    body.appendChild(createSourceLine(obtain));
    if (maps) body.appendChild(createExpansionMapList(maps));
    if (rewards) body.appendChild(createBundleRewardList(rewards));

    if (GAME_KEYS.UPGRADE.includes(itemKey)) {
      const check = document.createElement('img');
      check.src = '/assets/icons/checked.png';
      check.alt = '';
      check.className = 'pixelated';
      const ownedText = document.createElement('span');
      const availability = document.createElement('span');
      const availabilityIcon = document.createElement('img');
      availabilityIcon.alt = '';
      availabilityIcon.className = 'pixelated';
      const availabilityText = document.createElement('span');
      availability.append(availabilityIcon, availabilityText);
      const owned = document.createElement('span');
      owned.append(check, ownedText);
      status.append(owned, availability);
      countUpdaters.push((context) => {
        const isOwned = isCyclopediaUpgradeOwned(itemKey, context);
        check.style.display = isOwned ? '' : 'none';
        const ownedStatus = getCyclopediaUpgradeStatus(itemKey, context);
        const offer = getCyclopediaUpgradeAvailability(itemKey, context);
        const isAvailable = offer === 'available';
        // The second part says enough when nothing is owned
        ownedText.textContent = !isOwned && offer && !CYCLOPEDIA_UPGRADE_PROGRESS[itemKey] ? '' : ownedStatus;
        ownedText.classList.toggle('text-whiteExp', isOwned);
        availabilityIcon.src = isAvailable ? '/assets/icons/store.png' : '/assets/icons/lock-red.png';
        availabilityText.textContent = offer ? ui(`upgradeShort.${offer}`) : '';
        availability.title = offer ? ui(`upgrade.${offer}`) : '';
        availability.classList.toggle('text-expBar', isAvailable);
      });
    } else if (!GAME_KEYS.COIN_PACK.includes(itemKey)) {
      addOwnedCount(status, (context) => getOwnedCount(itemKey, context), (owned) => formatOwnedCount(itemKey, owned));
    }
    return card;
  };

  /** One picture on the summary; `countOwned(context)` gives its number. Upgrades only show if they are owned. */
  const createSummaryTile = ({ name, portrait, rarity, itemKey, countOwned, onOpen }) => {
    const isUpgrade = GAME_KEYS.UPGRADE.includes(itemKey);
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'cyclopedia-summary-tile focus-style-visible pixel-font-14';
    const slot = document.createElement('span');
    slot.className = 'cyclopedia-result-icon container-slot surface-darker';
    if (rarity) appendCyclopediaRarityFrame(slot, rarity);
    if (portrait) slot.appendChild(portrait);
    tile.appendChild(slot);
    const count = document.createElement('span');
    if (!isUpgrade) tile.appendChild(count);
    tile.addEventListener('click', onOpen);
    const update = (context) => {
      const owned = countOwned(context);
      const offer = isUpgrade ? getCyclopediaUpgradeAvailability(itemKey, context) : '';
      if (!isUpgrade) count.textContent = formatOwnedCount(itemKey, owned);
      const status = isUpgrade
        ? [getCyclopediaUpgradeStatus(itemKey, context), offer && ui(`upgrade.${offer}`)].filter(Boolean).join(', ')
        : FormatUtils.number(owned);
      tile.title = `${name}: ${status}`;
      tile.setAttribute('aria-label', tile.title);
      tile.classList.toggle('cyclopedia-summary-none', !owned);
      return owned > 0;
    };
    return { tile, update };
  };

  const openFromSummary = (category, item, itemKey) => {
    cyclopediaClickListItem(categoriesBox, category);
    if (itemsBox) cyclopediaClickListItem(itemsBox, item);
    if (itemKey) window.cyclopediaSelectVariant(itemKey);
  };

  const openItem = (itemKey) => {
    const item = cyclopediaGetInventoryCatalogLabelForItemKey(itemKey);
    const category = isCyclopediaStoreOnlyItem(itemKey)
      ? CYCLOPEDIA_STORE_CATEGORY
      : Object.keys(inventoryCategories).find((name) => name !== CYCLOPEDIA_STORE_CATEGORY && inventoryCategories[name].includes(item));
    if (category) openFromSummary(category, item, itemKey);
  };

  // Going through every creature is the slow part of a refresh, so a count is kept until the creatures change
  let countedMonsters = null;
  const gazerCounts = new Map();
  const countOwnedGazers = (name, context) => {
    const monsters = context?.monsters;
    if (monsters !== countedMonsters) {
      countedMonsters = monsters;
      gazerCounts.clear();
    }
    if (!gazerCounts.has(name)) {
      gazerCounts.set(name, window.creatureDatabase?.filterMonstersForCreatureDisplay?.(name, monsters || [])?.length || 0);
    }
    return gazerCounts.get(name);
  };

  // The store's upgrades only: its other items are counted under Consumables, and coins under Currency
  const summaryKeys = (category, item) => {
    const keys = cyclopediaGetInventoryKeysForCatalogLabel(item, category);
    return category === CYCLOPEDIA_STORE_CATEGORY ? keys.filter((key) => GAME_KEYS.UPGRADE.includes(key)) : keys;
  };

  const createSummarySection = (category, items) => {
    const tiles = category === CYCLOPEDIA_GAZERS_CATEGORY
      ? items.map((name) => createSummaryTile({
        name,
        portrait: cyclopediaCreateCreaturePortrait(name, CYCLOPEDIA_HOME_SEARCH_ICON_PX),
        countOwned: (context) => countOwnedGazers(name, context),
        onOpen: () => openFromSummary(category, category, name)
      }))
      : items.flatMap((item) => summaryKeys(category, item).map((itemKey) => createSummaryTile({
        name: cyclopediaGetInventoryDisplayName(itemKey),
        portrait: cyclopediaCreateInventoryPortrait(itemKey),
        rarity: inventoryTooltips[itemKey]?.rarity,
        itemKey,
        countOwned: (context) => (
          GAME_KEYS.UPGRADE.includes(itemKey) ? Number(isCyclopediaUpgradeOwned(itemKey, context)) : getOwnedCount(itemKey, context)
        ),
        onOpen: () => openFromSummary(category, item, itemKey)
      })));

    const note = createCyclopediaText('', 'cyclopedia-muted');
    const { panel, body } = createCyclopediaPanel(getCyclopediaListText(category), { note, className: 'cyclopedia-summary-grid' });
    body.append(...tiles.map(({ tile }) => tile));
    countUpdaters.push((context) => {
      const owned = tiles.filter(({ update }) => update(context)).length;
      note.textContent = ui('ownedOf', { owned, total: tiles.length });
    });
    return panel;
  };

  const createGazerCard = (name) => {
    const { card, body, status } = createCard({
      key: name,
      name,
      portrait: cyclopediaCreateCreaturePortrait(name, CYCLOPEDIA_HOME_SEARCH_ICON_PX)
    });
    body.appendChild(createSourceLine(window.creatureDatabase?.getGazerSources?.(name)));
    addOwnedCount(status, (context) => countOwnedGazers(name, context));
    return card;
  };

  const renderSummary = () => {
    const list = document.createElement('div');
    list.className = 'cyclopedia-items';
    list.appendChild(createCyclopediaGrid(...Object.entries(inventoryCategories).map(([category, items]) => createSummarySection(category, items))));
    rightCol.append(createCyclopediaWidgetTitle(getCyclopediaListText(CYCLOPEDIA_INVENTORY_SUMMARY)), list);
    refreshOwnedCounts();
  };

  const renderDetails = () => {
    countUpdaters = [];
    rightCol.replaceChildren();
    // The page scrolls under its title
    Object.assign(rightCol.style, { display: 'flex', flexDirection: 'column', overflowY: 'hidden' });
    if (selectedCategory === CYCLOPEDIA_INVENTORY_SUMMARY) {
      renderSummary();
      return;
    }
    if (!selectedItem) return;
    const isGazers = selectedCategory === CYCLOPEDIA_GAZERS_CATEGORY;
    const itemKeys = isGazers ? inventoryCategories[selectedCategory] : cyclopediaGetInventoryKeysForCatalogLabel(selectedItem, selectedCategory);
    const title = createCyclopediaWidgetTitle(getCyclopediaListText(selectedItem));
    if (itemKeys.length > 1) {
      const variants = document.createElement('span');
      variants.className = 'cyclopedia-title-note pixel-font-14 cyclopedia-muted';
      variants.textContent = ui('itemCount', { n: itemKeys.length });
      title.appendChild(variants);
    }
    const list = document.createElement('div');
    list.className = 'cyclopedia-items';
    list.append(...itemKeys.map(isGazers ? createGazerCard : createItemCard));
    refreshOwnedCounts();
    rightCol.append(title, list);
  };

  // All gazers share one page
  const getListItems = (category) => (
    category === CYCLOPEDIA_GAZERS_CATEGORY ? [category] : inventoryCategories[category] || []
  );

  const renderItemsBox = () => {
    itemsBox?.remove();
    itemsBox = null;
    // A category with a single group needs no second list
    if (getListItems(selectedCategory).length < 2) return;
    itemsBox = createListBox(
      selectedCategory,
      getListItems(selectedCategory),
      selectedItem,
      (name) => {
        selectedItem = name;
        renderDetails();
      }
    );
    Object.assign(itemsBox.style, { flex: '1 1 0', minHeight: '0' });
    leftCol.appendChild(itemsBox);
  };

  const categoriesBox = createListBox('Categories', [CYCLOPEDIA_INVENTORY_SUMMARY, ...Object.keys(inventoryCategories)], selectedCategory, (category) => {
    selectedCategory = category;
    selectedItem = getListItems(category)[0] || null;
    renderItemsBox();
    renderDetails();
  });
  // Tall enough for the summary and five categories: a list box has no content height of its own
  Object.assign(categoriesBox.style, { flex: '0 0 174px', minHeight: '0' });
  leftCol.appendChild(categoriesBox);
  renderItemsBox();
  renderDetails();

  /** Shows one item of the open group: used when a search result or link points at a single variant. */
  window.cyclopediaSelectVariant = (itemKey) => {
    const card = rightCol.querySelector(`[data-item-key="${CSS.escape(itemKey)}"]`);
    if (!card) return;
    rightCol.querySelectorAll('.cyclopedia-item-marked').forEach((el) => el.classList.remove('cyclopedia-item-marked'));
    card.classList.add('cyclopedia-item-marked');
    card.scrollIntoView({ block: 'nearest' });
  };

  if (pendingGazerSelection) window.cyclopediaSelectVariant(pendingGazerSelection);

  // Behind another tab nothing is refreshed; setActiveTab does it when this tab is shown again
  d._refreshOwnedCounts = refreshOwnedCounts;
  const refreshIfShown = () => { if (d.style.display !== 'none') refreshOwnedCounts(); };
  const playerSubscription = globalThis.state?.player?.subscribe?.(refreshIfShown);
  // Event passes come and go with the event's raids
  const raidsSubscription = globalThis.state?.raids?.subscribe?.(refreshIfShown);
  onCyclopediaClose(() => {
    api.util.unsubscribe(playerSubscription);
    api.util.unsubscribe(raidsSubscription);
  });

  return d;
}

// --- 10f. Characters Tab ---

const CYCLOPEDIA_CHARACTER_VIEWS = ['Player Information', 'Leaderboards', 'Rankings'];
/** Below this width the two compared players no longer fit side by side. */
const CYCLOPEDIA_COMPARE_MIN_WIDTH = 560;

/** Columns of the Rankings table; `key` is the API field and what a click on the header sorts by. */
const getCyclopediaRankingColumns = () => [
  { key: 'rank', label: ui('rank'), sortable: false },
  { key: 'name', label: ui('stats.name') },
  { key: 'level', label: api.i18n.t('common.level') },
  { key: 'successfulRuns', label: ui('stats.playCount'), icon: '/assets/icons/match-count.png', compact: true },
  { key: 'rankPoints', label: ui('stats.rankPoints'), icon: '/assets/icons/star-tier.png' },
  { key: 'timeSum', label: ui('stats.timeSum'), icon: '/assets/icons/speed.png' },
  { key: 'floors', label: ui('stats.floorsSum'), icon: '/assets/icons/floors.png' },
  { key: 'dailySeashell', label: ui('stats.shell'), icon: '/assets/icons/shell-count.png' },
  { key: 'huntingTasks', label: ui('stats.tasks'), icon: '/assets/icons/task-count.png' },
  { key: 'raids', label: ui('stats.raids'), icon: CYCLOPEDIA_ASSETS.raid },
  { key: 'perfectCreatures', label: ui('stats.perfectCreatures'), icon: '/assets/icons/enemy.png' },
  { key: 'bisEquipment', label: ui('stats.bisEquipments'), icon: '/assets/icons/equips.png' },
  { key: 'allCards', label: ui('stats.codexAll'), icon: '/assets/icons/codex.png' }
];

const getCyclopediaLeaderboardStats = () => [
  { key: 'time', label: ui('speedrun'), icon: '/assets/icons/speed.png' },
  { key: 'rank', label: ui('stats.rankPoints'), icon: '/assets/icons/star-tier.png' },
  { key: 'floor', label: api.i18n.t('common.floors'), icon: '/assets/icons/floors.png' }
];

/** A player's or the world's bests on one map as `{ time, rank, floor }` texts; '-' where there is none. */
function formatCyclopediaRoomBests({ ticks, rank, rankTicks, floor, floorTicks }) {
  const withTicks = (value, valueTicks) => (valueTicks != null ? `${value} (${valueTicks})` : String(value));
  return {
    time: ticks > 0 ? String(ticks) : '-',
    rank: rank > 0 ? withTicks(rank, rankTicks) : '-',
    floor: floor > 0 || (floor === 0 && floorTicks > 0) ? withTicks(floor, floorTicks) : '-'
  };
}

/** Maps with records grouped by region: `[{ name, maps: [{ id, name }] }]`; maps outside every region come last. */
function getCyclopediaLeaderboardRegions() {
  const roomNames = globalThis.state?.utils?.ROOM_NAME || {};
  const listed = new Set();
  const groups = getCyclopediaRegionsList().map((region) => ({
    name: cyclopediaGetRegionDisplayName(region.id),
    maps: (Array.isArray(region.rooms) ? region.rooms : [])
      .filter((room) => {
        listed.add(room.id);
        return roomNames[room.id] && !isKingOfTheHillRoom(room);
      })
      .map((room) => ({ id: room.id, name: roomNames[room.id] }))
  }));
  const others = Object.keys(roomNames).filter((id) => !listed.has(id)).sort().map((id) => ({ id, name: roomNames[id] }));
  return [...groups, { name: ui('otherMaps'), maps: others }].filter((group) => group.maps.length > 0);
}

function createCharactersTabPage() {
  let selectedView = 'Player Information';
  /** Raised by every render, so an answer that arrives after the page changed is dropped. */
  let renderId = 0;
  let isNarrow = false;
  /** { name, profile: Promise } of the player last searched for. */
  let searched = null;
  /** Last good world records, used when a refresh fails. */
  let worldRecords = null;
  /** True until Rankings has shown the page the searched player is on. */
  let findSearchedPlayer = true;
  let seasonTabs = null;

  const { root: d, leftCol, rightCol } = createCyclopediaTabShell({
    onPhoneChange: (isPhone) => {
      leftCol.classList.toggle('cyclopedia-lists-side', isPhone);
      leftCol.classList.toggle('cyclopedia-character-lists', isPhone);
    }
  });

  Object.assign(rightCol.style, { display: 'flex', flexDirection: 'column' });

  const getPlayer = () => globalThis.state?.player?.getSnapshot?.()?.context;
  const getSeason = () => cyclopediaState.profileSeason || 1;
  const isSameName = (a, b) => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();

  // ---- Shared pieces

  const createMessage = (text, { error = false, onRetry } = {}) => {
    const message = document.createElement('div');
    message.className = `cyclopedia-character-message pixel-font-14 ${error ? 'text-villain' : 'cyclopedia-muted'}`;
    message.setAttribute('role', 'status');
    const label = document.createElement('div');
    label.textContent = text;
    message.appendChild(label);
    if (onRetry) {
      message.appendChild(createCyclopediaButton(ui('retry'), onRetry));
    }
    return message;
  };

  /** `key` names the text under `loadFailed`. */
  const createErrorMessage = (key, error) => {
    const text = isRateLimitError(error) ? ui('tooManyRequests') : ui(`loadFailed.${key}`);
    return createMessage(text, { error: true, onRetry: () => render() });
  };

  const createSeasonNote = () => {
    const note = document.createElement('span');
    note.className = 'cyclopedia-title-note pixel-font-14 cyclopedia-muted';
    note.textContent = ui('seasonNumber', { n: getSeason() });
    return note;
  };

  const createProfileButton = (playerName) => createCyclopediaButton(ui('viewProfile'), () => NavigationHandler.navigateToProfile(playerName));

  const createPanel = (...children) => {
    const panel = document.createElement('div');
    panel.className = `cyclopedia-character-panel ${CYCLOPEDIA_COL_CLASS}`;
    panel.append(...children);
    return panel;
  };

  // ---- Data

  async function loadOwnProfile() {
    const name = getPlayer()?.name;
    if (!name) throw new Error('Player name not available');
    const profile = await CyclopediaApi.fetchProfile(name);
    if (!profile?.name) throw new Error('No profile data');
    cyclopediaState.lastStartupProfileData = unwrapProfilePageJson(profile);
    refreshLeaderboardCacheYourRoomsForSeason();
    return profile;
  }

  /** The searched player's profile, or null when there is no such player. */
  function loadSearchedProfile() {
    const name = cyclopediaState.searchedUsername;
    if (searched?.name !== name) {
      const entry = { name };
      entry.profile = CyclopediaApi.fetchProfile(name).then(
        (profile) => (isSameName(profile?.name, name) ? profile : null),
        (error) => {
          if (searched === entry) searched = null;
          throw error;
        }
      );
      searched = entry;
    }
    return searched.profile;
  }

  async function loadWorldRecords() {
    try {
      worldRecords = await fetchMapsLeaderboardData() || worldRecords;
    } catch (error) {
      if (!worldRecords) throw error; // the page logs it
    }
    if (!worldRecords) throw new Error('No world records');
    return worldRecords;
  }

  // ---- Player Information

  function createProfileCard(profile, titleEl) {
    return renderCyclopediaPlayerInfo(
      patchProfileDataForActiveSeason(profile, getSeason()),
      { showShinyCreatures: false, titleEl }
    );
  }

  function renderPlayerInformation(id) {
    const page = document.createElement('div');
    page.className = 'cyclopedia-compare';

    const addColumn = (title, what, errorKey, load, createContent) => {
      const showPanel = (message) => createPanel(createCyclopediaTitleRow(createCyclopediaWidgetTitle(title)), message);
      let current = showPanel(createMessage(load ? api.i18n.t('common.loading') : ui('searchToCompare')));
      page.appendChild(current);
      if (!load) return;
      const show = (next) => {
        if (id !== renderId) return;
        current.replaceWith(next);
        current = next;
      };
      load().then((profile) => show(profile
        ? createContent(profile)
        : showPanel(createMessage(ui('playerNotFound', { name: cyclopediaState.searchedUsername }), { error: true }))
      )).catch((error) => {
        if (isFetchAborted(error) && !d.isConnected) return;
        logCyclopediaLoadError(what, error);
        show(showPanel(createErrorMessage(errorKey, error)));
      });
    };

    addColumn(api.i18n.t('common.youLabel'), 'your profile', 'ownProfile', loadOwnProfile, (profile) => createProfileCard(
      profile,
      createCyclopediaTitleRow(createCyclopediaWidgetTitle(api.i18n.t('common.youLabel')))
    ));
    addColumn(
      ui('searchedPlayer'),
      'this player',
      'searchedProfile',
      cyclopediaState.searchedUsername ? loadSearchedProfile : null,
      (profile) => createProfileCard(profile, createCyclopediaTitleRow(
        createCyclopediaWidgetTitle(ui('searchedPlayer')),
        createProfileButton(profile.name)
      ))
    );
    rightCol.replaceChildren(page);
  }

  // ---- Leaderboards

  function openMap(map) {
    const region = findCyclopediaRegionByMapId(map.id);
    const regionName = region ? cyclopediaGetRegionDisplayName(region.id) : resolveCyclopediaRoomRegionName(map.id);
    window.cyclopediaHomeSearchNavigate?.({ type: 'map', regionName, mapName: map.name });
  }

  /** The maps of every region with the bests of `players` (`[{ label, rooms }]`) next to the world records. */
  function createLeaderboardList(titleEl, players, records) {
    const titleHead = document.createElement('div');
    titleHead.className = 'cyclopedia-leaderboard-title surface-dark';
    titleHead.appendChild(titleEl);
    const panel = createPanel(titleHead);
    panel.classList.add('cyclopedia-leaderboard', `cyclopedia-leaderboard-${players.length + 1}`);
    const grid = createCyclopediaGrid();
    panel.appendChild(grid);
    getCyclopediaLeaderboardRegions().forEach((region) => {
      const { panel: regionPanel, body } = createCyclopediaPanel(region.name, {
        note: createCyclopediaText(ui(region.maps.length === 1 ? 'mapCountOne' : 'mapCount', { n: region.maps.length }), 'cyclopedia-muted'),
        className: 'cyclopedia-lined'
      });
      // Name and column labels stay in view while the region scrolls
      const head = document.createElement('div');
      head.className = 'cyclopedia-leaderboard-head surface-dark';
      head.append(regionPanel.firstElementChild, createCyclopediaRecordLabels([...players.map(({ label }) => label), ui('top')]));
      regionPanel.prepend(head);
      grid.appendChild(regionPanel);

      region.maps.forEach((map) => {
        body.appendChild(createCyclopediaRecordCard(map, {
          note: ui('winCount', { counts: players.map(({ rooms }) => FormatUtils.compact(rooms[map.id]?.count)).join(' / ') }),
          bests: players.map(({ rooms }) => formatCyclopediaPlayerBests(rooms[map.id])),
          top: formatCyclopediaRoomBests(getCyclopediaWorldBests(map.id, records)),
          onOpen: () => openMap(map)
        }));
      });
    });
    return panel;
  }

  async function renderLeaderboards(id) {
    rightCol.replaceChildren(createPanel(createMessage(ui('loadingLeaderboards'))));
    const searchedName = cyclopediaState.searchedUsername;
    let other = null;
    let otherMessage = createMessage(ui('searchToCompare'));
    try {
      const [records] = await Promise.all([
        loadWorldRecords(),
        // Your own rooms fall back to the live player state, so a failed profile does not stop the page
        cyclopediaState.lastStartupProfileData ? null : loadOwnProfile().catch((error) => logCyclopediaLoadError('your profile', error)),
        searchedName ? loadSearchedProfile().then((profile) => {
          if (profile) other = profile;
          else otherMessage = createMessage(ui('playerNotFound', { name: searchedName }), { error: true });
        }, (error) => {
          logCyclopediaLoadError('this player', error);
          otherMessage = createErrorMessage('searchedProfile', error);
        }) : null
      ]);
      if (id !== renderId) return;

      const yourRooms = getYourRoomsForCyclopediaSeason(getPlayer()?.rooms || {});
      // Read by Mod Settings when it checks runs before an upload
      window.currentSpeedrunRankData = { yourRooms };

      const you = { name: api.i18n.t('common.youLabel'), label: api.i18n.t('common.youLabel'), rooms: yourRooms };
      const them = other && { name: other.name, label: ui('stats.name'), rooms: narrowProfilePageDataForSeason(other, getSeason()).rooms || {} };
      const createTitle = (text, ...notes) => {
        const title = createCyclopediaWidgetTitle(text);
        title.append(...notes);
        return title;
      };

      const page = document.createElement('div');
      const showLists = () => {
        page.className = 'cyclopedia-compare';
        if (isNarrow) {
          // One list with a column per player, instead of two long lists below each other
          const list = createLeaderboardList(createTitle(them ? ui('youAnd', { name: them.name }) : api.i18n.t('common.youLabel'), createSeasonNote()), them ? [you, them] : [you], records);
          page.replaceChildren(...(searchedName && !them ? [createPanel(otherMessage), list] : [list]));
          return;
        }
        page.replaceChildren(
          createLeaderboardList(createTitle(api.i18n.t('common.youLabel'), createSeasonNote()), [you], records),
          them
            ? createLeaderboardList(createTitle(them.name, createSeasonNote()), [them], records)
            : createPanel(createTitle(ui('searchedPlayer')), otherMessage)
        );
      };
      showLists();
      onNarrowChange = showLists;
      rightCol.replaceChildren(page);
    } catch (error) {
      if (id !== renderId || (isFetchAborted(error) && !d.isConnected)) return;
      logCyclopediaLoadError('the leaderboards', error);
      rightCol.replaceChildren(createPanel(createErrorMessage('leaderboards', error)));
    }
  }

  // ---- Rankings

  function getRankingsState() {
    const season = getSeason();
    if (cyclopediaState.rankingsState?.season !== season) {
      cyclopediaState.rankingsState = {
        season,
        sort: 'level',
        order: 'desc',
        offset: 0,
        limit: START_PAGE_CONFIG.RANKINGS_PAGE_SIZE,
        qualified: true
      };
    }
    return cyclopediaState.rankingsState;
  }

  const rankingColumns = getCyclopediaRankingColumns();

  function createRankingsRow(ranking, rank, sort) {
    const isOwn = isSameName(ranking.name, getPlayer()?.name);
    const isSearched = !!cyclopediaState.searchedUsername && isSameName(ranking.name, cyclopediaState.searchedUsername);
    const row = document.createElement('div');
    row.className = 'cyclopedia-ranking-row';
    if (isSearched) row.classList.add('cyclopedia-ranking-searched');
    else if (isOwn) row.classList.add('cyclopedia-ranking-own');
    row.append(...rankingColumns.map(({ key, compact }) => {
      if (key === 'name') {
        return createCyclopediaLink(
          ranking.name,
          ui('viewProfileOf', { name: ranking.name }),
          () => NavigationHandler.navigateToProfile(ranking.name),
          'cyclopedia-ranking-name'
        );
      }
      const value = key === 'rank' ? rank : ranking[key] ?? 0;
      const cell = createCyclopediaText(compact ? FormatUtils.compact(value) : FormatUtils.number(value), key === sort ? 'text-whiteExp' : '');
      if (compact && cell.textContent !== FormatUtils.number(value)) cell.title = FormatUtils.number(value);
      return cell;
    }));
    return row;
  }

  function createRankingsHeader(state, onSort) {
    const header = document.createElement('div');
    header.className = 'cyclopedia-ranking-row cyclopedia-ranking-head frame-1 surface-dark cyclopedia-muted';
    header.append(...rankingColumns.map(({ key, label, icon, sortable = true }) => {
      const cell = document.createElement(sortable ? 'button' : 'span');
      if (icon) {
        cell.title = label;
        cell.appendChild(createCyclopediaIcon(icon, label, ''));
      } else {
        cell.textContent = label;
      }
      if (!sortable) return cell;
      cell.type = 'button';
      cell.className = 'focus-style-visible';
      if (key === state.sort) {
        cell.setAttribute('aria-label', ui(state.order === 'desc' ? 'sortedDescending' : 'sortedAscending', { label }));
        cell.appendChild(createCyclopediaText(state.order === 'desc' ? '▼' : '▲', 'cyclopedia-gold'));
      }
      cell.addEventListener('click', () => onSort(key));
      return cell;
    }));
    return header;
  }

  async function renderRankings(id) {
    const state = getRankingsState();
    seasonTabs ??= createCyclopediaSeasonTabs();
    const table = document.createElement('div');
    table.className = 'cyclopedia-ranking-table pixel-font-14 text-whiteRegular';
    const footer = document.createElement('div');
    footer.className = 'cyclopedia-ranking-footer frame-1 surface-regular pixel-font-14';
    rightCol.replaceChildren(createPanel(
      createCyclopediaTitleRow(createCyclopediaWidgetTitle(ui('rankings')), seasonTabs),
      table,
      footer
    ));
    table.appendChild(createMessage(ui('loadingRankings')));

    const query = { ...state };
    const show = (change) => {
      Object.assign(state, change);
      render();
    };
    try {
      let note = '';
      let searchedRank = 0;
      const searchedName = cyclopediaState.searchedUsername;
      if (searchedName && findSearchedPlayer) {
        const { rankings } = await CyclopediaApi.fetchRankings({ ...query, offset: 0, limit: START_PAGE_CONFIG.RANKINGS_PREFETCH_LIMIT || 500 });
        const index = rankings.findIndex(({ name }) => isSameName(name, searchedName));
        if (id !== renderId) return;
        findSearchedPlayer = false;
        searchedRank = index + 1;
        if (index >= 0) query.offset = state.offset = Math.floor(index / state.limit) * state.limit;
        else note = ui('notInRankings', { name: searchedName });
      }
      const { rankings = [], total = rankings.length, timestamp } = await CyclopediaApi.fetchRankings(query);
      if (id !== renderId) return;

      const rows = rankings.map((ranking, index) => createRankingsRow(ranking, ranking.rank ?? query.offset + index + 1, query.sort));
      table.replaceChildren(
        createRankingsHeader(query, (key) => show({
          sort: key,
          order: key === query.sort && query.order === 'desc' ? 'asc' : 'desc',
          offset: 0
        })),
        ...(rows.length ? rows : [createMessage(ui('rankingsNone'))])
      );
      const markedRow = searchedRank ? rows[searchedRank - 1 - query.offset] : null;

      const createPageButton = (text, offset, enabled) => {
        const button = createCyclopediaButton(text, () => show({ offset }));
        button.disabled = !enabled;
        return button;
      };
      const end = query.offset + rankings.length;
      const source = document.createElement('a');
      source.href = 'https://bestiary-arena-ranking.vercel.app/api/v1/rankings';
      source.target = '_blank';
      source.rel = 'noopener noreferrer';
      source.className = 'cyclopedia-muted underline focus-style-visible';
      source.textContent = ui('source');
      source.title = [
        'Bestiary Arena Rankings API',
        ui('rankingsQualified', { n: getExploredMapsMaxFromDatabase() }),
        timestamp ? ui('updatedAt', { date: new Date(timestamp).toLocaleString(api.i18n.pick(undefined, 'pt-BR'), { dateStyle: 'medium', timeStyle: 'short' }) }) : ''
      ].filter(Boolean).join('\n');
      footer.replaceChildren(
        createPageButton(ui('previous'), Math.max(0, query.offset - query.limit), query.offset > 0),
        createCyclopediaText(rows.length ? ui('rowRange', { from: FormatUtils.number(query.offset + 1), to: FormatUtils.number(end), total: FormatUtils.number(total) }) : '0', 'cyclopedia-muted'),
        createPageButton(ui('next'), query.offset + query.limit, rows.length > 0 && end < total),
        source
      );
      if (note) footer.prepend(createCyclopediaText(note, 'cyclopedia-ranking-note text-villain'));
      if (markedRow) table.scrollTop = markedRow.offsetTop - table.offsetTop - table.clientHeight / 2;
    } catch (error) {
      if (id !== renderId || (isFetchAborted(error) && !d.isConnected)) return;
      logCyclopediaLoadError('the rankings', error);
      table.replaceChildren(createErrorMessage('rankings', error));
    }
  }

  // ---- Page

  let onNarrowChange = null;

  function render() {
    const id = ++renderId;
    onNarrowChange = null;
    if (selectedView === 'Leaderboards') renderLeaderboards(id);
    else if (selectedView === 'Rankings') renderRankings(id);
    else renderPlayerInformation(id);
  }

  function search() {
    cyclopediaState.searchedUsername = searchInput.value.trim() || null;
    findSearchedPlayer = true;
    render();
  }

  // VIP List and Guilds open a comparison from outside: they click the "Leaderboards" item ([data-cyclopedia-item]),
  // fill in this field ([data-cyclopedia-player-search]) and press Enter.
  const searchBox = document.createElement('div');
  searchBox.className = CYCLOPEDIA_COL_CLASS;
  searchBox.style.cssText = 'display: flex; flex-direction: column; flex: 0 0 auto;';
  const { row: searchRow, input: searchInput } = createCyclopediaSearchRow({
    placeholder: ui('compareWith'),
    value: cyclopediaState.searchedUsername || '',
    onClear: search
  });
  searchInput.dataset.cyclopediaPlayerSearch = '';
  searchInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    search();
  });
  searchRow.classList.add('cyclopedia-character-search');
  searchRow.appendChild(createCyclopediaButton(ui('search'), search));
  searchBox.append(createCyclopediaWidgetTitle(ui('playerSearch')), searchRow);

  const viewsBox = createBox({
    title: 'Characters',
    items: CYCLOPEDIA_CHARACTER_VIEWS,
    selected: selectedView,
    onSelect: (view) => {
      selectedView = view;
      findSearchedPlayer = true;
      render();
    }
  });
  Object.assign(viewsBox.style, { flex: '1 1 0', minHeight: '0' });
  leftCol.append(searchBox, viewsBox);

  registerModalHandler(document, 'cyclopedia-season-changed', render);

  const widthObserver = new ResizeObserver(() => {
    const width = rightCol.clientWidth;
    if (!width || isNarrow === (width < CYCLOPEDIA_COMPARE_MIN_WIDTH)) return;
    isNarrow = !isNarrow;
    rightCol.classList.toggle('cyclopedia-compare-narrow', isNarrow);
    onNarrowChange?.();
  });
  widthObserver.observe(rightCol);
  registerModalObserver(widthObserver);

  render();
  return d;
}

// =======================
// 11. Modal Orchestration & Teardown
// =======================

/** Opens the window. `options`: `creature`, `equipment` or `map` + `region` (names) to open at; `force` skips the double-open guard. */
function openCyclopediaModal(options) {
  options = options || {};
  if ((isBetterBestiaryOpen() || isBodyScrollLocked()) && !options._closedDialogs) {
    closeDialogsForCyclopedia().then(() => openCyclopediaModal({ ...options, _closedDialogs: true }));
    return;
  }
  const now = Date.now();
  if (activeCyclopediaModal && !options.force && !options.priority && !options.fromHomeSearch && now - lastModalCall < 1000) return;
  lastModalCall = now;
  // First, so that its cleanup cannot touch what the new window sets up
  closeCyclopediaModal();
  refreshCyclopediaRecordsOnOpen();

  try {
    activeModalLifetime = new AbortController();
    injectCyclopediaNativeStyles();
    injectCyclopediaScrollbarStyles();
    buildCyclopediaMonsterNameMap();

    const findName = (names, wanted) => {
      const key = typeof wanted === 'string' ? wanted.trim().toLowerCase() : '';
      return key ? names.find((name) => name.toLowerCase() === key) ?? null : null;
    };
    const creature = findName([...getCyclopediaAllCreatures(), ...GAME_DATA.UNOBTAINABLE_CREATURES], options.creature);
    const isGazer = !!creature && isCyclopediaGazerCreatureName(creature);
    const equipment = findName(GAME_DATA.ALL_EQUIPMENT, options.equipment);
    const regionName = options.region || options.regionName;

    const tabIds = ['home', 'bestiary', 'arsenal', 'inventory', 'maps', 'characters'];
    let firstTab = 0;
    if (creature) firstTab = isGazer ? 3 : 1;
    if (equipment) firstTab = 2;
    if (options.map && regionName) firstTab = 4;

    // Pages are built when their tab is first shown
    const tabPages = new Array(tabIds.length).fill(null);
    const tabFactories = [
      () => createStartPage(),
      () => createBestiaryTabPage(isGazer ? null : creature),
      () => createEquipmentTabPage(equipment),
      () => createInventoryTabPage(isGazer ? creature : null),
      () => createMapsTabPage(),
      () => createCharactersTabPage()
    ];

    const { bar: tabNav, buttons: tabButtons, setActive: setActiveTabButton } = window.BAPanelStyle.tabBar(
      [...tabIds.map((id) => ({ id, label: ui(`tabs.${id}`) })), { id: 'wiki', label: 'Wiki', title: ui('openWiki') }],
      {
        className: 'cyclopedia-tabs',
        active: 'home',
        onSelect: (id) => {
          if (id === 'wiki') window.open('https://bestiaryarena.wiki.gg/', '_blank');
          else setActiveTab(tabIds.indexOf(id));
        }
      }
    );
    const setTabIcon = (id, label, paths) => {
      tabButtons[id].setAttribute('aria-label', label);
      tabButtons[id].innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
    };
    setTabIcon('home', ui('tabs.home'), '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9,22 9,12 15,12 15,22"/>');
    setTabIcon('wiki', 'Wiki', '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>');

    const content = document.createElement('div');
    content.className = 'cyclopedia-modal-root';
    content.style.cssText = 'display: flex; flex-direction: column; box-sizing: border-box;';
    const mainPanel = document.createElement('div');
    mainPanel.className = 'cyclopedia-main-panel';
    mainPanel.style.cssText = 'display: flex; flex-direction: column; flex: 1 1 0; width: 100%; min-width: 0; min-height: 0; box-sizing: border-box; overflow: hidden;';
    content.append(tabNav, mainPanel);

    function setActiveTab(index) {
      setActiveTabButton(tabIds[index]);
      if (!tabPages[index]) {
        const page = tabPages[index] = tabFactories[index]();
        Object.assign(page.style, { width: '100%', height: '100%', minWidth: '0', minHeight: '0', flex: '1 1 auto', boxSizing: 'border-box' });
        mainPanel.appendChild(page);
      }
      tabPages[index]._refreshOwnedCounts?.();
      tabPages.forEach((page, i) => { if (page) page.style.display = i === index ? 'flex' : 'none'; });
    }

    // Used by the Home search and by other mods to go to a page of the open window
    window.cyclopediaHomeSearchNavigate = (target) => cyclopediaNavigateFromHome(target, { setActiveTab, tabPages });
    cyclopediaPendingHomeSearchFocus = firstTab === 0;
    setActiveTab(firstTab);

    const { width, height } = getCyclopediaModalDimensions();
    activeCyclopediaModal = api.ui.components.createModal({ title: 'Cyclopedia', width, height, content, buttons: [], onClose: cleanupCyclopediaModal });
    const { element: dialog } = activeCyclopediaModal;
    applyCyclopediaModalLayout(dialog, content);
    registerModalHandler(window, 'resize', () => applyCyclopediaModalLayout(dialog, content));
    tabPages[firstTab].querySelectorAll('.cyclopedia-list-item.cyclopedia-selected').forEach(cyclopediaScrollListTo);

    if (firstTab === 4) window.cyclopediaHomeSearchNavigate({ type: 'map', mapName: options.map, regionName });
  } catch (error) {
    console.error('[Cyclopedia] Error opening the window:', error);
    closeCyclopediaModal();
    cleanupCyclopediaModal();
  }
}

// --- Modal teardown ---

/** Closes the window; its `onClose` runs `cleanupCyclopediaModal`. */
function closeCyclopediaModal() {
  activeCyclopediaModal?.close();
  return true;
}

function cleanupCyclopediaModal() {
  activeCyclopediaModal = null;
  cyclopediaPendingHomeSearchFocus = false;
  closeCyclopediaViewMenu?.();
  activeModalLifetime?.abort();
  activeModalLifetime = null;
  cleanupCreatureDetail();
  TimerManager.cleanup();
  clearCyclopediaApiPendingRequests(); // the ones just aborted
  cyclopediaState.searchedUsername = null;
  cyclopediaState.setBestiarySearchQuery = null;
  cyclopediaState.refreshLocalRunTables = null;
  window.cyclopediaHomeSearchNavigate = null;
  CyclopediaHomeSearch.reset();
}

// --- Init & global event handlers ---

function onRunTrackerUpdate(e) {
  if (!cyclopediaState.refreshLocalRunTables) return;
  const { mapKey, mapId, mapName } = e.detail || {};
  const activeMapId = cyclopediaState.mapsLastSelectedMapId;
  if ((mapKey || mapId || mapName) && activeMapId) {
    const activeKeys = getRunTrackerMapKeysForMap(activeMapId);
    const changedKeys = [mapKey, ...getRunTrackerMapKeysForMap(mapId), ...getRunTrackerMapKeysForMap(mapName)];
    if (!changedKeys.some((key) => activeKeys.includes(key))) return;
  }
  cyclopediaState.refreshLocalRunTables();
}

function initCyclopedia() {
  addCyclopediaHeaderButton();
  startContextMenuObserver();
  window.addEventListener('runtracker:runsUpdated', onRunTrackerUpdate);
}

function cleanupCyclopedia() {
  closeCyclopediaModal();
  TimerManager.cleanup();
  window.removeEventListener('runtracker:runsUpdated', onRunTrackerUpdate);
  stopContextMenuObserver();
  cleanupCreatureDetail();
  hideCyclopediaHeaderButton();
  window.BAToast?.clearMod(api.i18n.t('mods.cyclopedia.modName'));
  cyclopediaStyleIds.forEach((id) => document.getElementById(id)?.remove());
  document.getElementById(CYCLOPEDIA_OLD_SPRITES_STYLE_ID)?.remove();
  cyclopediaState.clearCache();
}

// =======================
// 12. Exports & Lifecycle Management
// =======================

exports = {
  init: function() {
    try {
      initCyclopedia();
      return true;
    } catch (error) {
      console.error('[Cyclopedia] Initialization error:', error);
      return false;
    }
  },

  cleanup: function() {
    try {
      cleanupCyclopedia();
      delete window.__cyclopediaOpen;
      delete window.cyclopediaHomeSearchNavigate;
      if (window.CyclopediaCombatUI === cyclopediaCombatUi) delete window.CyclopediaCombatUI;
      if (window.Cyclopedia?.show === exports.show) delete window.Cyclopedia; // other mods read it as "Cyclopedia is on"
      return true;
    } catch (error) {
      console.error('[Cyclopedia] Cleanup error:', error);
      return false;
    }
  },

  show: (options) => openCyclopediaModal(options),
  close: () => closeCyclopediaModal()
};

// Combat UI for other mods (Better Bestiary's creature details). It exists only while this mod runs: `cleanup()` deletes it, so a
// consumer that finds it missing leaves the feature off instead of enabling Cyclopedia for it.
const cyclopediaCombatUi = {
  /** Whether the snapshot has combat numbers for this game id. */
  hasCombatData: (gameId) => hasCreatureCombatData(gameId),
  /** Whether the creature has an ability scene to draw (normal, or awakened when `awakened` is set). */
  hasAbilityScene: (gameId, awakened = false) => {
    const drawable = (data) => !!data?.parts?.some((part) => part.push || part.masks?.some((mask) => mask?.rows?.length));
    return drawable(window.creatureDatabase?.getAbilityScene?.(gameId, !!awakened));
  },
  /** The "Combat details" panel element (160px frame, scrolls) or null; `onToggleUnit` runs after the seconds/ticks switch is clicked. */
  renderCombatDetails: (gameId, baseStats, onToggleUnit) => renderCreatureCombatDetails(gameId, baseStats, onToggleUnit),
  /**
   * Hover / focus / tap ability scene on `iconFrame` (the preview panel lives on <body> and goes away with `cleanup()`).
   * `decorate: false` for an icon another owner renders (listeners only). Returns a function that undoes it.
   */
  attachAbilityScene: (iconFrame, gameId, getAwakened = () => false, options = {}) => attachCyclopediaAbilityScenePreview(
    iconFrame,
    () => window.creatureDatabase?.getAbilityScene?.(gameId, !!getAwakened()),
    gameId,
    () => String(!!getAwakened()),
    options
  )
};

// Entry points for other mods
window.CyclopediaCombatUI = cyclopediaCombatUi;
window.__cyclopediaOpen = (options) => openCyclopediaModal(options);
window.Cyclopedia = { ...exports };

// Auto-initialize if running in mod context
if (typeof context !== 'undefined' && context.api) {
  exports.init();
}