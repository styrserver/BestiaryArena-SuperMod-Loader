
/**
 * Wiki / infobox: comma-separated boosted map names per equipment (string).
 * Omitted items are not boosted-map equipment. Empty string = listed, boosted maps TBD.
 * Read by Cyclopedia and Better Boosted Maps.
 */
const HARDCODED_BOOSTED_MAP = {
  'Amulet of Loss':
    'Carlin Sewers, Labyrinth Depths, Hidden City of Demona',
  'Ancient Amulet': 'Mother of Scarabs Lair',
  'Bear Skin': 'Honeyflower Tower, Bear Room',
  'Bloody Edge':
    'Evergreen Fields, City Boardgames, Carlin Sewers, Ghostlands Surface, Demon Skeleton Hell, Demonrage Seal, Elvenbane, The Orc King Hall',
  'Blue Robe':
    "Ghostlands Library, Zathroth's Throne, Cave Entrance, Vega Mountain, Ab'Dendriel Hive, Femor Hills, Elvenbane",
  'Bonelord Helmet':
    "Swampy Path, Carlin Sewers, Hidden City of Demona, Cave Entrance, Dwarven Brewery",
  'Boots of Haste':
    "Honeyflower Tower, City Boardgames, Vega Mountain, Hedge Maze, Ab'Dendriel Hive, Orc Fortress Outskirts, Dwarven Brewery",
  'Chain Bolter': 'Goblin Bridge, Labyrinth Depths, Vega Stronghold, Hedge Maze',
  'Cranial Basher': 'Isle of Kings, The Farms',
  'Dwarven Helmet': 'Goblin Temple, City Boardgames, Isle of Kings',
  'Dwarven Legs': 'Minotaur Mage Room, Minotaur Hell, Orc Fortress Outskirts',
  'Djinn Blade': 'Lonesome Dragon',
  'Ectoplasmic Shield': 'Hidden City of Demona',
  'Epee':
    "Evergreen Fields, Wolf's Den, Spider Lair, Minotaur Hell, Ghostlands Library, The Orc King Hall, Robson's Isle Ruins, Mother of Scarabs Lair",
  'Fire Axe':
    "Spider Lair, Amber's Raft, Ghostlands Library, Santa Claus Home, Femor Hills, Orcish Barracks, The Orc King Hall",
  'Giant Sword': 'Honeyflower Tower, Swampy Path, Carlin Sewers',
  'Glacial Rod':
    "Ghostlands Ritual Site, Banshee's Last Room, Teleporter Trap, Wyda's House",
  'Glass of Goo': "Amber's Raft, Awash Steamship",
  'Haunted Blade': 'Awash Steamship, Cave Entrance, Minotaur Hell',
  'Ice Rapier': 'Minotaur Hell, Carlin Sewers',
  'Medusa Shield':
    "Rotten Graveyard, Zathroth's Throne, Teleporter Trap, Frozen Aquifer",
  'Ratana':
    'Evergreen Fields, Ghostlands Surface, Orcish Barracks, Underground Lake',
  'Royal Scale Robe': 'Rotten Graveyard, Katana Quest, Isle of Kings, Shadowthorn',
  'Skull Helmet': 'Rotten Graveyard, Katana Quest',
  'Skullcracker Armor':
    "Demonrage Seal, Alawar's Vault, Elvenbane, A Shamanic Ritual",
  'Soft Boots': 'Darama Oasis',
  'Spellbook of Ancient Arcana':
    "Putrid Chamber, Pierre's Kitchen, Serpentine Tower Basement",
  'Springsprout Rod': 'Teleporter Trap, Folda Boat, Frozen Aquifer',
  'Stealth Ring': "Banshee's Last Room, Hedge Maze, Ab'Dendriel Hive",
  'Twin Axe': 'A Secluded Herb, Shore Camp',
  'Vampire Shield':
    "Spider Lair, Ghostlands Library, Maze Gates, Ab'Dendriel Hive",
  'Vile Axe': 'Cave Entrance, Dwarven Bridge, Minotaur Hell',
  'Wand of Decay':
    "Minotaur Hell, Ghostlands Ritual Site, Banshee's Last Room, Teleporter Trap, Folda Boat, Vega Mountain, Dwarven Brewery, Robson's Isle Ruins",
  'White Skull': 'Rotten Graveyard, Katana Quest'
};

/**
 * Seasonal / event equipment — excluded from Cyclopedia BIS progress max. Read from the game: every item whose
 * metadata `codexAvailability` is "exclusive" (the Codex's own "limited" flag; no non-event equipment has it).
 * Empty until the registry is read (buildEquipmentDatabase fills it in place, so exported references stay valid).
 */
const EVENT_EQUIPMENT = [];

const EQUIPMENT_TIER_COLOR_BY_NUMBER = ['Grey', 'Green', 'Blue', 'Purple', 'Yellow'];

/** Default tier for catalog/browse tooltips (max effect values). */
const DEFAULT_EQUIPMENT_EFFECT_TIER = 5;

function clampEquipmentTier(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return null;
  return Math.min(5, Math.max(1, parsed));
}

function getEquipmentTierColorLabel(tier) {
  const clamped = clampEquipmentTier(tier);
  if (clamped == null) return null;
  return EQUIPMENT_TIER_COLOR_BY_NUMBER[clamped - 1] || null;
}

function parseCooldownPercentFromText(text) {
  const raw = String(text || '');
  if (!raw) return null;

  const matches = [...raw.matchAll(/([+-]?\d+(?:\.\d+)?)\s*%/g)];
  if (!matches.length) return null;

  // Prefer the strongest percentage mention in the tooltip line/component.
  let best = null;
  for (const match of matches) {
    const value = Number(match[1]);
    if (!Number.isFinite(value)) continue;
    const normalized = Math.abs(value) / 100;
    if (best == null || normalized > best) best = normalized;
  }
  return best;
}

function readEquipmentCooldownReductionPercentFromItem(item, tier = DEFAULT_EQUIPMENT_EFFECT_TIER) {
  const effectComponent = item?.metadata?.EffectComponent;
  const createUIComponent = globalThis.state?.utils?.createUIComponent;
  if (!effectComponent || typeof createUIComponent !== 'function' || !document?.createElement) return null;

  const host = document.createElement('div');
  host.style.display = 'none';
  try {
    document.body?.appendChild(host);
    const clampedTier = clampEquipmentTier(tier) ?? DEFAULT_EQUIPMENT_EFFECT_TIER;
    const component = createUIComponent(host, effectComponent, { tier: clampedTier });
    if (component && typeof component.mount === 'function') component.mount();

    // Prefer explicit cooldown spans from game tooltips.
    for (const node of host.querySelectorAll('.text-cooldown')) {
      const parsed = parseCooldownPercentFromText(node.textContent);
      if (parsed != null) return parsed;
    }
    return parseCooldownPercentFromText(host.textContent);
  } catch {
    return null;
  } finally {
    try {
      host._reactRootContainer?.unmount?.();
    } catch { /* ignore */ }
    host.remove();
  }
}

function resolveEquipmentCatalogEntry(equipment) {
  if (!equipment || typeof equipment !== 'object') return null;
  const state = globalThis.state || window.state;
  const gameId = Number(equipment.gameId);
  if (Number.isFinite(gameId) && typeof state?.utils?.getEquipment === 'function') {
    try {
      const item = state.utils.getEquipment(gameId);
      if (item?.metadata) return { gameId, item };
    } catch { /* ignore */ }
  }

  const name = equipment.name ? String(equipment.name).toLowerCase() : '';
  if (!name) return null;
  return getEquipmentNameMap().get(name) || null;
}

function getEquipmentCdrPercentByGameIdMap() {
  const out = {};
  const allEquipment = getAllEquipment();
  for (const entry of allEquipment) {
    const gameId = Number(entry?.gameId);
    if (!Number.isFinite(gameId)) continue;
    const percent = readEquipmentCooldownReductionPercentFromItem(entry, DEFAULT_EQUIPMENT_EFFECT_TIER);
    if (percent == null || !Number.isFinite(percent) || percent <= 0) continue;
    out[gameId] = percent;
  }
  return out;
}

function getEquipmentCooldownReductionPercent(equipment) {
  if (!equipment || typeof equipment !== 'object') return 0;
  const resolved = resolveEquipmentCatalogEntry(equipment);
  if (!resolved?.item) return 0;
  const tier = clampEquipmentTier(equipment.tier ?? equipment.metadata?.tier) ?? DEFAULT_EQUIPMENT_EFFECT_TIER;
  const percent = readEquipmentCooldownReductionPercentFromItem(resolved.item, tier);
  if (percent == null || !Number.isFinite(percent) || percent <= 0) return 0;
  return percent;
}

/**
 * Mount equipment EffectComponent in a tooltip host with tier-scaled effect values.
 * Game API: createUIComponent(root, EffectComponent, { tier }).
 * @returns {object|null} mounted component, or null on failure
 */
function mountEquipmentEffectComponent(root, effectComponent, tier = DEFAULT_EQUIPMENT_EFFECT_TIER) {
  const createUIComponent = globalThis.state?.utils?.createUIComponent;
  if (!root || !effectComponent || typeof createUIComponent !== 'function') return null;

  const clamped = clampEquipmentTier(tier) ?? DEFAULT_EQUIPMENT_EFFECT_TIER;
  try {
    const component = createUIComponent(root, window.BAGameText.localize(effectComponent), { tier: clamped });
    if (component && typeof component.mount === 'function') component.mount();
    return component || null;
  } catch {
    return null;
  }
}

function isEventEquipmentName(equipmentName) {
  const norm = String(equipmentName ?? '').trim().toLowerCase();
  if (!norm) return false;
  return EVENT_EQUIPMENT.some((name) => name.toLowerCase() === norm);
}

/**
 * Equipment names to show in a list: everything except event items that are out of season and not owned.
 * For display only (saved lists keep every name). Hides nothing while the event or player data is unreadable.
 */
function getListedEquipmentNames(equipmentNames = equipmentDatabase?.ALL_EQUIPMENT || []) {
  const inSeason = globalThis.mapsDatabase?.getRunningEventEquipmentNames?.();
  const equips = globalThis.state?.player?.getSnapshot?.()?.context?.equips;
  if (!inSeason || !Array.isArray(equips)) return [...equipmentNames];
  const ownedIds = new Set(equips.map((equip) => Number(equip?.gameId)));
  return equipmentNames.filter((name) => !isEventEquipmentName(name) || inSeason.has(name)
    || ownedIds.has(getEquipmentNameMap().get(name.toLowerCase())?.gameId));
}

/** Equipment that counts toward BIS collection progress (catalog minus event items). */
function getBisProgressEquipmentNames(allEquipmentNames) {
  const base = Array.isArray(allEquipmentNames)
    ? allEquipmentNames
    : (equipmentDatabase?.ALL_EQUIPMENT || []);
  return base.filter((name) => !isEventEquipmentName(name));
}

// Function to dynamically fetch all equipment
function getAllEquipment() {
  const equipment = [];
  for (let i = 1; i < 1000; i++) {
    try {
      // Use multiple fallbacks to access the game state
      const state = globalThis.state || window.state || (typeof state !== 'undefined' ? state : null);
      if (!state?.utils?.getEquipment) {
        console.warn('[equipment-database] state.utils.getEquipment not available yet');
        break;
      }
      const item = state.utils.getEquipment(i);
      if (item?.metadata?.name) {
        equipment.push({ gameId: i, ...item });
      }
    } catch (e) { break; }
  }
  return equipment;
}

/** Catalog getEquipment() entries have no fixed stat — owned equips carry .stat. */
function resolveEquipmentStatKey(item) {
  const raw = item?.metadata?.stat ?? item?.stat;
  if (raw == null || raw === '') return null;
  const s = String(raw).toLowerCase().replace(/[_\s-]/g, '');
  if (s === 'ad' || s === 'attackdamage') return 'ad';
  if (s === 'ap' || s === 'abilitypower') return 'ap';
  if (s === 'hp' || s === 'health') return 'hp';
  if (s === 'armor') return 'armor';
  if (s === 'mr' || s === 'magicresist') return 'magicResist';
  return null;
}

// The game sorts every equipment piece into a Codex section through its metadata `group`; the slot follows from it.
// Weapons are split into several groups (melee kinds, distance, magic) and "other" is the Codex's Trinket section.
const EQUIPMENT_GROUP_TO_SLOT = {
  armor: 'armor',
  helmet: 'helmet',
  legs: 'legs',
  boots: 'boots',
  amulet: 'amulet',
  ring: 'ring',
  shield: 'shield',
  bag: 'bag',
  sword: 'weapon',
  axe: 'weapon',
  club: 'weapon',
  melee: 'weapon',
  distance: 'weapon',
  magic: 'weapon',
  other: 'ammo'
};
const unmappedEquipmentGroups = new Set();

// Slot type of an equipment entry, read from the game's own `group`; 'unknown' when the game gives none we know.
function getEquipmentSlotType(equipment) {
  const group = String(equipment?.metadata?.group ?? '').toLowerCase();
  const slot = EQUIPMENT_GROUP_TO_SLOT[group];
  if (!slot && !unmappedEquipmentGroups.has(group)) {
    unmappedEquipmentGroups.add(group);
    console.warn(`[equipment-database] No slot for equipment group "${group}" (${equipment?.metadata?.name})`);
  }
  return slot || 'unknown';
}

/** Slot → sorted equipment names. Every slot key exists, also with no equipment. */
function buildEquipmentBySlot(allEquipment) {
  const bySlot = {
    helmet: [], amulet: [], armor: [], weapon: [], shield: [], ring: [],
    boots: [], bag: [], legs: [], ammo: [], unknown: []
  };
  for (const item of allEquipment) {
    bySlot[getEquipmentSlotType(item)].push(item.metadata.name);
  }
  Object.values(bySlot).forEach((names) => names.sort((a, b) => a.localeCompare(b)));
  return bySlot;
}

let equipmentNameMapCache = null;

/** Cached lowercase name → { gameId, item } for O(1) equipment lookups. */
function getEquipmentNameMap() {
  if (equipmentNameMapCache) return equipmentNameMapCache;

  equipmentNameMapCache = new Map();
  const allEquipment = getAllEquipment();
  for (const item of allEquipment) {
    const name = item?.metadata?.name;
    if (name) {
      equipmentNameMapCache.set(name.toLowerCase(), { gameId: item.gameId, item });
    }
  }
  return equipmentNameMapCache;
}

// Function to build equipment lists from dynamic data
function buildEquipmentDatabase() {
  const allEquipment = getAllEquipment();
  
  EVENT_EQUIPMENT.length = 0;
  for (const item of allEquipment) {
    if (item.metadata.codexAvailability === 'exclusive') EVENT_EQUIPMENT.push(item.metadata.name);
  }
  if (allEquipment.length > 0 && EVENT_EQUIPMENT.length === 0) {
    console.warn('[equipment-database] No equipment has codexAvailability "exclusive": event equipment will count toward BIS progress');
  }

  // If no equipment was loaded, return empty database
  if (allEquipment.length === 0) {
    console.warn('[equipment-database] No equipment loaded, returning empty database');
    return {
      ALL_EQUIPMENT: [],
      EQUIPMENT_BY_STAT: {
        ad: [],
        ap: [],
        hp: [],
        armor: [],
        magicResist: []
      },
      EQUIPMENT_BY_SLOT: buildEquipmentBySlot([]),
      HARDCODED_BOOSTED_MAP,
      EVENT_EQUIPMENT,
      EQUIPMENT_TIER_COLOR_BY_NUMBER,
      DEFAULT_EQUIPMENT_EFFECT_TIER,
      getEquipmentCdrPercentByGameIdMap,
      getEquipmentCooldownReductionPercent,
      isEventEquipmentName,
      getBisProgressEquipmentNames,
      getListedEquipmentNames,
      getEquipmentNameMap,
      getAllEquipment,
      clampEquipmentTier,
      getEquipmentTierColorLabel,
      mountEquipmentEffectComponent
    };
  }

  // Extract just the names and sort alphabetically
  const allEquipmentNames = allEquipment
    .map(e => e.metadata.name)
    .sort((a, b) => a.localeCompare(b));
  
  // Group equipment by stat type for easier filtering
  const equipmentByStat = {
    ad: [],
    ap: [],
    hp: [],
    armor: [],
    magicResist: []
  };
  for (const item of allEquipment) {
    const key = resolveEquipmentStatKey(item);
    if (key && equipmentByStat[key]) {
      equipmentByStat[key].push(item.metadata.name);
    }
  }
  
  return {
    ALL_EQUIPMENT: allEquipmentNames,
    EQUIPMENT_BY_STAT: equipmentByStat,
    EQUIPMENT_BY_SLOT: buildEquipmentBySlot(allEquipment),
    HARDCODED_BOOSTED_MAP,
    EVENT_EQUIPMENT,
    EQUIPMENT_TIER_COLOR_BY_NUMBER,
    DEFAULT_EQUIPMENT_EFFECT_TIER,
    getEquipmentCdrPercentByGameIdMap,
    getEquipmentCooldownReductionPercent,
    isEventEquipmentName,
    getBisProgressEquipmentNames,
    getListedEquipmentNames,
    getEquipmentNameMap,
    getAllEquipment,
    clampEquipmentTier,
    getEquipmentTierColorLabel,
    mountEquipmentEffectComponent
  };
}

const waitForGameState = (callback) => globalThis.BAWait ? globalThis.BAWait.gameState(callback, {
  label: 'equipment-database.js',
  ready: (state) => !!(state?.player?.getSnapshot && state?.board?.getSnapshot && state?.utils?.getEquipment)
}) : setTimeout(callback, 0); // no loader (offline tools): build with whatever exists

let equipmentDatabase = null;
let databaseInitialized = false;

function initializeDatabase() {
  if (databaseInitialized) return equipmentDatabase;

  equipmentNameMapCache = null;
  equipmentDatabase = buildEquipmentDatabase();
  equipmentDatabase.getEquipmentNameMap = getEquipmentNameMap;
  databaseInitialized = true;
  return equipmentDatabase;
}

const emptyEquipmentByStat = {
  ad: [],
  ap: [],
  hp: [],
  armor: [],
  magicResist: []
};

const placeholderDatabase = {
  ALL_EQUIPMENT: [],
  EQUIPMENT_BY_STAT: emptyEquipmentByStat,
  EQUIPMENT_BY_SLOT: buildEquipmentBySlot([]),
  HARDCODED_BOOSTED_MAP,
  EVENT_EQUIPMENT,
  EQUIPMENT_TIER_COLOR_BY_NUMBER,
  DEFAULT_EQUIPMENT_EFFECT_TIER,
  getEquipmentCdrPercentByGameIdMap,
  getEquipmentCooldownReductionPercent,
  isEventEquipmentName,
  getBisProgressEquipmentNames,
  getListedEquipmentNames,
  getEquipmentNameMap,
  getAllEquipment,
  clampEquipmentTier,
  getEquipmentTierColorLabel,
  mountEquipmentEffectComponent
};

const globalWindow = globalThis.window || window || (typeof window !== 'undefined' ? window : null);
if (globalWindow && !globalWindow.equipmentDatabase) {
  globalWindow.equipmentDatabase = placeholderDatabase;
}

waitForGameState(() => {
  initializeDatabase();

  if (globalWindow) {
    Object.assign(globalWindow.equipmentDatabase, equipmentDatabase);
    globalWindow.equipmentDatabase.ALL_EQUIPMENT = equipmentDatabase.ALL_EQUIPMENT;
    globalWindow.equipmentDatabase.EQUIPMENT_BY_STAT = equipmentDatabase.EQUIPMENT_BY_STAT;
    globalWindow.equipmentDatabase.HARDCODED_BOOSTED_MAP = equipmentDatabase.HARDCODED_BOOSTED_MAP;
    globalWindow.equipmentDatabase.EVENT_EQUIPMENT = EVENT_EQUIPMENT;
    globalWindow.equipmentDatabase.EQUIPMENT_TIER_COLOR_BY_NUMBER = EQUIPMENT_TIER_COLOR_BY_NUMBER;
    globalWindow.equipmentDatabase.DEFAULT_EQUIPMENT_EFFECT_TIER = DEFAULT_EQUIPMENT_EFFECT_TIER;
    globalWindow.equipmentDatabase.getEquipmentCdrPercentByGameIdMap = getEquipmentCdrPercentByGameIdMap;
    globalWindow.equipmentDatabase.getEquipmentCooldownReductionPercent = getEquipmentCooldownReductionPercent;
    globalWindow.equipmentDatabase.isEventEquipmentName = isEventEquipmentName;
    globalWindow.equipmentDatabase.getBisProgressEquipmentNames = getBisProgressEquipmentNames;
    globalWindow.equipmentDatabase.getListedEquipmentNames = getListedEquipmentNames;
    globalWindow.equipmentDatabase.getEquipmentNameMap = getEquipmentNameMap;
    globalWindow.equipmentDatabase.getAllEquipment = getAllEquipment;
    globalWindow.equipmentDatabase.clampEquipmentTier = clampEquipmentTier;
    globalWindow.equipmentDatabase.getEquipmentTierColorLabel = getEquipmentTierColorLabel;
    globalWindow.equipmentDatabase.mountEquipmentEffectComponent = mountEquipmentEffectComponent;

    console.log(`[equipment-database] ${equipmentDatabase.ALL_EQUIPMENT.length} items`);
  }
  if (typeof module !== 'undefined') {
    module.exports = equipmentDatabase;
  }
});

