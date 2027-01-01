
/**
 * Maps Database
 * 
 * Usage Examples:
 * 
 * // Get all maps
 * const allMaps = mapsDatabase.getAllMaps();
 * 
 * // Get only raid maps
 * const raids = mapsDatabase.getRaidMaps();
 * 
 * // Get non-raid maps
 * const normalMaps = mapsDatabase.getNonRaidMaps();
 * 
 * // Find a specific map by ID
 * const centipede = mapsDatabase.getMapById('rkcent');
 * 
 * // Get maps by difficulty
 * const difficulty3Maps = mapsDatabase.getMapsByDifficulty(3);
 * 
 * // Get maps by team size
 * const soloMaps = mapsDatabase.getMapsByMaxTeamSize(1);
 */

// Function to dynamically fetch all maps
function getAllMaps() {
  try {
    const state = globalThis.state || window.state;
    if (!state?.utils?.ROOMS) {
      console.warn('[maps-database] state.utils.ROOMS not available yet');
      return [];
    }
    return state.utils.ROOMS;
  } catch (e) {
    console.error('[maps-database] Error fetching maps:', e);
    return [];
  }
}

// Function to build maps database
function buildMapsDatabase() {
  const allMaps = getAllMaps();
  
  if (allMaps.length === 0) {
    console.warn('[maps-database] No maps loaded, returning empty database');
    return {
      ALL_MAPS: [],
      RAID_MAPS: [],
      NON_RAID_MAPS: [],
      MAPS_BY_DIFFICULTY: { 1: [], 2: [], 3: [] }
    };
  }
  
  // Separate raid and non-raid maps
  const raidMaps = allMaps.filter(map => map.raid === true);
  const nonRaidMaps = allMaps.filter(map => !map.raid);
  
  // Group maps by difficulty
  const mapsByDifficulty = {
    1: allMaps.filter(map => map.difficulty === 1),
    2: allMaps.filter(map => map.difficulty === 2),
    3: allMaps.filter(map => map.difficulty === 3)
  };
  
  return {
    ALL_MAPS: allMaps,
    RAID_MAPS: raidMaps,
    NON_RAID_MAPS: nonRaidMaps,
    MAPS_BY_DIFFICULTY: mapsByDifficulty
  };
}

/**
 * Get a map by its ID
 * @param {string} mapId - The map ID to search for
 * @returns {Object|null} The map object or null if not found
 */
function getMapById(mapId) {
  const allMaps = getAllMaps();
  return allMaps.find(map => map.id === mapId) || null;
}

/**
 * gameIds of drop-only creatures (`extraMonsterDrops`): not placed on the board, but they
 * drop from the room (e.g. the Demon on Orshabaal Raid). Entries are `{ gameId, ... }`
 * objects (older shape: bare gameId numbers).
 * @param {Object|string} roomOrId - Room object, or room ID
 * @param {number} [floorIndex] - Drops that apply on that floor: the room's own drops plus
 *   `floorRules[floorIndex]`'s; when omitted, the room's own drops plus every floor's.
 * @returns {number[]} gameIds (may contain duplicates across floors)
 */
function getExtraMonsterDropGameIds(roomOrId, floorIndex) {
  const room = typeof roomOrId === 'string' ? getMapById(roomOrId) : roomOrId;
  const ids = [];
  if (!room) return ids;
  const add = (drops) => {
    if (!Array.isArray(drops)) return;
    for (const drop of drops) {
      const gameId = Number(drop?.gameId ?? drop);
      if (Number.isFinite(gameId)) ids.push(gameId);
    }
  };
  add(room.extraMonsterDrops);
  if (floorIndex !== undefined) {
    add(room.floorRules?.[floorIndex]?.extraMonsterDrops);
    return ids;
  }
  if (Array.isArray(room.floorRules)) {
    for (const rule of room.floorRules) add(rule?.extraMonsterDrops);
  }
  return ids;
}

/**
 * Which floors a drop-only creature can drop on.
 * @param {Object|string} roomOrId - Room object, or room ID
 * @param {number} gameId
 * @returns {null|number[]} `null` when the room itself lists it (every floor); otherwise the
 *   0-based `floorRules` indices that list it (empty array = does not drop here).
 */
function getExtraMonsterDropFloors(roomOrId, gameId) {
  const room = typeof roomOrId === 'string' ? getMapById(roomOrId) : roomOrId;
  const id = Number(gameId);
  const floors = [];
  if (!room || !Number.isFinite(id)) return floors;
  if (Array.isArray(room.extraMonsterDrops)
      && room.extraMonsterDrops.some((d) => Number(d?.gameId ?? d) === id)) {
    return null;
  }
  if (Array.isArray(room.floorRules)) {
    room.floorRules.forEach((_, floorIndex) => {
      if (getExtraMonsterDropGameIds(room, floorIndex).includes(id)) floors.push(floorIndex);
    });
  }
  return floors;
}

/**
 * Player-facing text for the native game's room scripts (`setupGameMap` runs `scripts[file.name]`
 * for each room/floor file; see docs/game_internals.md, "Villain / room-script creature
 * mechanics"). Keyed by the script (= room file) name, never by room id or floor number, so
 * floors that move or share a script stay correct without editing anything here. To document a
 * new script, add one entry. Separate distinct abilities within a note with a newline (`\n`);
 * the UI shows each on its own row.
 */
const ROOM_SCRIPT_NOTES = {
  crhw2: 'Hemorrhage (a Clot) is awakened from the start and can have up to 12 clones at once instead of 2.\nEach clone gets a random T5 HP equipment piece.',
  crhw3: "The Pale Count's bat ability lasts the whole fight.",
  vcage1: 'Villain Witches cast their frog spell on a fixed set of tiles in the middle of the board instead of around their target, and recast it in half the cooldown.\nThey have 50% less AP.',
  vcage2: 'Villain Witches cast their frog spell on a fixed set of tiles in the middle of the board instead of around their target, and recast it in half the cooldown.\nThey have 50% less AP.',
  vcage3: 'Villain Witches cast their frog spell on a fixed set of tiles in the middle of the board instead of around their target, and recast it in half the cooldown.\nThey have 80% less AP.\nEvery other villain has 40% less AD.',
  edanni1: "Villain spiders' ability cooldowns are staggered evenly across them.",
  edanni7: 'Villain Minotaur Mages also target the closest enemy at any range.',
  edanni12: 'Villains have 30 less magic resist, 50 less armor and 10 less AD.',
  edanni13: 'Villains have 50 less magic resist, 50 less armor and 55 less AP.',
  edanni14: 'Villains have 25 less magic resist, 25 less armor and 40 less AP.',
  edvamp2: 'Villain Vampire Brides from the bloody crypt spawn their heart at the pool when a pool tile is free.',
  vmama1: 'Villain spiders are awakened and raised to at least 1002 max HP.',
  vmama2: 'Villain spiders are awakened and raised to at least 1002 max HP.',
  kxmas3: 'Villains have 35 more AD and 50 more AP.\nVillain Dwarf Merrymancers have another 40 more AD.',
  vxmas2: 'Villain Goblin Gumslingers have 20 more AD.'
};

// ROOM_SCRIPT_NOTES in Portuguese: change both together (tools/check-mod-lists.mjs compares the keys, numbers and line counts).
const VILLAIN_WITCH_NOTE_PT = 'Villain Witches lançam o feitiço de sapo em um conjunto fixo de espaços no meio do tabuleiro em vez de ao redor do alvo, e o relançam na metade do cooldown.';
const ROOM_SCRIPT_NOTES_PT = {
  crhw2: 'Hemorrhage (um Clot) está despertado desde o início e pode ter até 12 clones ao mesmo tempo em vez de 2.\nCada clone recebe um equipamento de HP T5 aleatório.',
  crhw3: 'A habilidade de Bats do The Pale Count dura a luta inteira.',
  vcage1: `${VILLAIN_WITCH_NOTE_PT}\nElas têm 50% menos AP.`,
  vcage2: `${VILLAIN_WITCH_NOTE_PT}\nElas têm 50% menos AP.`,
  vcage3: `${VILLAIN_WITCH_NOTE_PT}\nElas têm 80% menos AP.\nTodos os outros vilões têm 40% menos AD.`,
  edanni1: 'Os cooldowns das habilidades das aranhas vilãs são escalonados igualmente entre elas.',
  edanni7: 'Os Minotaur Mages vilões também miram no inimigo mais próximo a qualquer distância.',
  edanni12: 'Os vilões têm 30 a menos de magic resist, 50 a menos de armor e 10 a menos de AD.',
  edanni13: 'Os vilões têm 50 a menos de magic resist, 50 a menos de armor e 55 a menos de AP.',
  edanni14: 'Os vilões têm 25 a menos de magic resist, 25 a menos de armor e 40 a menos de AP.',
  edvamp2: 'As Vampire Brides vilãs da cripta sangrenta invocam o coração na poça quando há um espaço livre nela.',
  vmama1: 'As aranhas vilãs estão despertadas e têm pelo menos 1002 de HP máximo.',
  vmama2: 'As aranhas vilãs estão despertadas e têm pelo menos 1002 de HP máximo.',
  kxmas3: 'Os vilões têm 35 a mais de AD e 50 a mais de AP.\nOs Dwarf Merrymancers vilões têm mais 40 de AD.',
  vxmas2: 'Os Goblin Gumslingers vilões têm 20 a mais de AD.'
};

/** The note of a room script in the game language, or undefined when it has none. */
function getRoomScriptNote(scriptName) {
  return globalThis.BestiaryModAPI.i18n.pick(ROOM_SCRIPT_NOTES[scriptName], ROOM_SCRIPT_NOTES_PT[scriptName]);
}

/**
 * Fingerprint (hash of the numeric/string literals) of each game room script at the time its
 * ROOM_SCRIPT_NOTES entry was reviewed. Compared against the live game by `diffRoomScripts` to
 * flag new or changed scripts. Generated: `node tools/check-room-scripts.mjs --update` rewrites
 * the block between the markers; do not edit by hand.
 */
// BEGIN ROOM_SCRIPT_FINGERPRINTS
const ROOM_SCRIPT_FINGERPRINTS = {
  edanni1: '929d87088d1f',
  edanni7: '1ede5a25354b',
  edanni12: '8e27fbfe0e91',
  edanni13: 'fa6371f6c0af',
  edanni14: '65b28d3cda0c',
  edvamp2: 'aa93b93cb2d3',
  vmama1: 'cf9bbabaca3d',
  vmama2: 'cf9bbabaca3d',
  vcage1: '135c53aa19d7',
  vcage2: '135c53aa19d7',
  vcage3: '8ed65220ba40',
  crhw2: 'a0b818492577',
  crhw3: 'b6589fc6ab0d',
  kxmas3: '131ca5ed01ad',
  vxmas2: '0323738aa2a6'
};
// END ROOM_SCRIPT_FINGERPRINTS

// The scripts table in the game bundle: keys look like `edanni1:t=>{t.` (each takes the world as `t`).
const ROOM_SCRIPT_KEY = /([a-z][a-z0-9]*):t=>\{t\./g;
// Keys of one table sit close together; a bigger gap means a different object.
const ROOM_SCRIPT_MAX_GAP = 6000;
const ROOM_SCRIPT_LITERALS = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b|\.\d+/g;

async function fingerprintLiterals(literals) {
  const bytes = new TextEncoder().encode(literals.join('|'));
  const digest = await globalThis.crypto.subtle.digest('SHA-1', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 12);
}

/**
 * Source text of each of the game's room scripts, read from its (minified) bundle.
 * @param {string[]} chunkTexts - source of the game's JS chunks
 * @returns {Object<string, string>} script name -> source of that script
 * @throws when no chunk defines `setupGameMap` (the bundle layout changed)
 */
function readRoomScriptSources(chunkTexts) {
  for (const text of chunkTexts) {
    const setupAt = text.indexOf('setupGameMap');
    if (setupAt < 0) continue;
    const matches = [...text.slice(0, setupAt).matchAll(ROOM_SCRIPT_KEY)];
    if (matches.length === 0) continue;
    // The table is the cluster of consecutive keys that ends closest before `setupGameMap`.
    let first = matches.length - 1;
    while (first > 0 && matches[first].index - matches[first - 1].index < ROOM_SCRIPT_MAX_GAP) first--;
    const cluster = matches.slice(first);
    const tableEnd = text.indexOf('};', cluster[cluster.length - 1].index + 1);
    const sources = {};
    for (let i = 0; i < cluster.length; i++) {
      const end = i + 1 < cluster.length ? cluster[i + 1].index : tableEnd;
      if (end < 0) throw new Error(`could not find the end of room script ${cluster[i][1]}`);
      sources[cluster[i][1]] = text.slice(cluster[i].index, end);
    }
    return sources;
  }
  throw new Error('no chunk defines setupGameMap; the game bundle layout changed');
}

/**
 * Fingerprints of the game's room scripts. Only the numbers and strings are hashed, so the
 * bundler renaming variables does not change a fingerprint.
 * @param {string[]|Object<string, string>} chunkTextsOrSources - game JS chunks, or the result of
 *   `readRoomScriptSources` (avoids reading the bundle twice)
 * @returns {Promise<Object<string, string>>} script name -> fingerprint
 */
async function extractRoomScripts(chunkTextsOrSources) {
  const sources = Array.isArray(chunkTextsOrSources)
    ? readRoomScriptSources(chunkTextsOrSources)
    : chunkTextsOrSources;
  const scripts = {};
  for (const [name, source] of Object.entries(sources)) {
    scripts[name] = await fingerprintLiterals(source.match(ROOM_SCRIPT_LITERALS) || []);
  }
  return scripts;
}

/** "crhw floors 6-10, vmama floors 0-5" for the rooms whose floor files use this script. */
function describeRoomScriptUsage(scriptName) {
  const usage = [];
  for (const room of getAllMaps()) {
    const files = Array.isArray(room?.floorFiles) ? room.floorFiles : [room?.file];
    const floors = files.flatMap((file, i) => (file?.name === scriptName ? [i] : []));
    if (floors.length === 0) continue;
    const label = Array.isArray(room.floorFiles) ? ` floors ${floors[0]}-${floors[floors.length - 1]}` : '';
    usage.push(`${room.id}${label}`);
  }
  return usage.join(', ') || 'no room in the current game data';
}

/**
 * Plain-text report of room-script drift, written as a self-contained task for whoever fixes the
 * notes (it is pasted to Claude): what to do, in which files, the style to follow, and per script
 * the action, usage, current note, live constants and live source.
 * @param {{ kind: string, name: string, message: string }[]} problems - from `diffRoomScripts`
 * @param {Object<string, string>} sources - from `readRoomScriptSources`
 * @param {Object<string, string>} gameScripts - fingerprints from `extractRoomScripts`
 * @returns {string}
 */
function buildRoomScriptReport(problems, sources, gameScripts) {
  const actions = {
    NEW: 'ADD an entry: the game has this script and ROOM_SCRIPT_NOTES has no note for it.',
    CHANGED: "REWRITE the entry: the script's numbers/strings differ from when its note was reviewed.",
    REMOVED: 'DELETE the entry: the game no longer has this script.'
  };
  const fence = '```';
  const lines = [
    'ROOM SCRIPT DRIFT REPORT',
    `Generated: ${new Date().toISOString()}`,
    '',
    '## TASK',
    "The game's room scripts no longer match ROOM_SCRIPT_NOTES in this repo. Fix every script listed under",
    'PROBLEMS, then verify. Nothing outside the files below needs to change.',
    '',
    '## STEPS',
    '1. database/maps-database.js: edit ROOM_SCRIPT_NOTES. One `scriptName: \'text\',` line per script.',
    '   Do the same in ROOM_SCRIPT_NOTES_PT (Portuguese).',
    '   ADD / REWRITE / DELETE as given per script below. Never edit ROOM_SCRIPT_FINGERPRINTS by hand.',
    '2. docs/game_internals.md: update the matching rows of the room-script table',
    '   (section "Villain / room-script creature mechanics").',
    '3. Run `node tools/check-room-scripts.mjs`: it should flag exactly the scripts listed here.',
    '   Then run `node tools/check-room-scripts.mjs --update` (rewrites ROOM_SCRIPT_FINGERPRINTS) and run the',
    '   check once more: it must print OK.',
    '4. If players should hear about it, add a line to the newest entry of docs/patch-notes.json',
    '   (no room names, NPCs, rewards or other quest spoilers).',
    '',
    '## NOTE STYLE',
    '- Player-facing plain English, one short sentence per ability. Put "\\n" between abilities inside the string:',
    '  the UI shows each on its own row.',
    '- Do not write floor numbers: floor ranges are generated from the live floor data.',
    '- State only what the source does, using its numbers (percentages, counts, tiers). Match the tone of the',
    '  existing notes at the bottom of this report.',
    '- The source is minified: `t` is the world, `.villain` marks the enemy side, `addPercentageModifier(-.5)` is -50%,',
    '  `addFlatModifier(-30)` is -30 flat, `.tags.add(...)` / `.miscTags.add(...)` mark creatures for other code.',
    '  If a script only sets a tag or variable, search the game chunks for that tag/variable to see what reads it.',
    '',
    `## PROBLEMS (${problems.length})`,
    ...problems.map((p) => `- ${p.kind} ${p.name}: ${actions[p.kind] ?? ''}`),
    ''
  ];
  for (const { kind, name } of problems) {
    const note = ROOM_SCRIPT_NOTES[name];
    const constants = sources[name] ? (sources[name].match(ROOM_SCRIPT_LITERALS) || []).join(', ') : '';
    lines.push(
      `## SCRIPT ${name} [${kind}]`,
      `Action: ${actions[kind] ?? ''}`,
      `Used by: ${describeRoomScriptUsage(name)}`,
      `Reviewed fingerprint: ${ROOM_SCRIPT_FINGERPRINTS[name] ?? '(none)'} | Live fingerprint: ${gameScripts[name] ?? '(script gone)'}`,
      `Current note: ${note ? JSON.stringify(note) : '(none)'}`
    );
    if (sources[name]) {
      lines.push(
        `Numbers and strings in the live source: ${constants || '(none)'}`,
        'Live source (minified):',
        fence,
        sources[name],
        fence
      );
    }
    lines.push('');
  }
  lines.push(
    '## EXISTING NOTES (style reference; current contents of ROOM_SCRIPT_NOTES)',
    fence,
    ...Object.entries(ROOM_SCRIPT_NOTES).map(([name, text]) => `${name}: ${JSON.stringify(text)}`),
    fence,
    ''
  );
  return lines.join('\n');
}

/** Summary of the problems; same list means the same report, so it needs no second alert. */
function roomScriptProblemsSignature(problems) {
  return problems.map((p) => `${p.kind}:${p.name}:${p.message}`).join('|');
}

/**
 * Compares the live game's room scripts with ROOM_SCRIPT_NOTES / ROOM_SCRIPT_FINGERPRINTS.
 * @param {Object<string, string>} gameScripts - result of `extractRoomScripts`
 * @returns {{ kind: 'NEW'|'CHANGED'|'REMOVED', name: string, message: string }[]}
 */
function diffRoomScripts(gameScripts) {
  const problems = [];
  for (const [name, fingerprint] of Object.entries(gameScripts)) {
    if (!(name in ROOM_SCRIPT_NOTES)) {
      problems.push({ kind: 'NEW', name, message: `${name}: no ROOM_SCRIPT_NOTES entry` });
    } else if (ROOM_SCRIPT_FINGERPRINTS[name] !== fingerprint) {
      problems.push({
        kind: 'CHANGED',
        name,
        message: `${name}: constants differ from the reviewed fingerprint (${ROOM_SCRIPT_FINGERPRINTS[name] ?? 'none'} -> ${fingerprint})`
      });
    }
  }
  for (const name of Object.keys(ROOM_SCRIPT_NOTES)) {
    if (!(name in gameScripts)) {
      problems.push({ kind: 'REMOVED', name, message: `${name}: note exists but the game has no such script` });
    }
  }
  return problems;
}

/** Rules of the rooms with `type: 'king'`: built into the game client, not a room script. */
const KING_ROOM_NOTE = "Christmas event map: only open during the event.\nThe enemies are the reigning king's own team, with their levels and equipment. They change with every new king.\nWithout a king, the Gamemaster's team holds the hill.\nWhile a player is king, drops come from their team: creatures that also drop on normal maps and equipment that is normally obtainable.\nA new king is crowned about every hour, from the players who beat the hill with a full team. The board rebuilds when that happens.\nThis map has no highscores.";
const KING_ROOM_NOTE_PT = 'Mapa do evento de Natal: aberto apenas durante o evento.\nOs inimigos são o time do próprio rei atual, com seus levels e equipamentos. Eles mudam a cada novo rei.\nSem um rei, o time do Gamemaster defende a colina.\nEnquanto um jogador é rei, os drops vêm do time dele: criaturas que também dropam em mapas normais e equipamentos que podem ser obtidos normalmente.\nUm novo rei é coroado mais ou menos a cada hora, entre os jogadores que venceram a colina com um time completo. O tabuleiro é refeito quando isso acontece.\nEste mapa não tem recordes.';

/**
 * Room-script notes that apply to a room (plus the fixed King of the Hill note), read from its live floor files.
 * @param {Object|string} roomOrId - Room object, or room ID
 * @returns {{ text: string, firstFloor: number|null, lastFloor: number|null }[]} One entry per run
 *   of consecutive floors sharing the same note (floors are 0-based, as in the game UI);
 *   `firstFloor`/`lastFloor` are `null` for single-board rooms.
 */
function getRoomScriptNotes(roomOrId) {
  const room = typeof roomOrId === 'string' ? getMapById(roomOrId) : roomOrId;
  if (!room) return [];
  if (room.type === 'king') return [{ text: globalThis.BestiaryModAPI.i18n.pick(KING_ROOM_NOTE, KING_ROOM_NOTE_PT), firstFloor: null, lastFloor: null }];
  if (!Array.isArray(room.floorFiles)) {
    const text = getRoomScriptNote(room.file?.name);
    return text ? [{ text, firstFloor: null, lastFloor: null }] : [];
  }
  const runs = [];
  room.floorFiles.forEach((floorFile, floorIndex) => {
    const text = getRoomScriptNote(floorFile?.name);
    if (!text) return;
    const last = runs[runs.length - 1];
    if (last && last.text === text && last.lastFloor === floorIndex - 1) {
      last.lastFloor = floorIndex;
    } else {
      runs.push({ text, firstFloor: floorIndex, lastFloor: floorIndex });
    }
  });
  return runs;
}

/**
 * Get maps by difficulty level
 * @param {number} difficulty - The difficulty level (1, 2, or 3)
 * @returns {Array} Array of maps with the specified difficulty
 */
function getMapsByDifficulty(difficulty) {
  const allMaps = getAllMaps();
  return allMaps.filter(map => map.difficulty === difficulty);
}

/**
 * Get maps by maximum team size.
 * NOTE: multi-floor quest rooms (type: 'multi', e.g. The Annihilator Quest) have no
 * top-level maxTeamSize — it varies per floor in room.floorRules[floorIndex] instead —
 * so they never match here and are silently excluded, not misreported.
 * @param {number} teamSize - The maximum team size
 * @returns {Array} Array of maps with the specified max team size
 */
function getMapsByMaxTeamSize(teamSize) {
  const allMaps = getAllMaps();
  return allMaps.filter(map => map.maxTeamSize === teamSize);
}

/**
 * Room ids for multi-floor quest rooms (type: 'multi', e.g. The Annihilator Quest, The
 * Behemoth Quest) — rooms whose data lives per-floor in floorFiles/floorRules instead of
 * a flat file/maxTeamSize/staminaCost. Authoritative live scan of state.utils.ROOMS,
 * not a hardcoded list, since new ones could ship later.
 * @returns {string[]} room ids
 */
function getMultiFloorRoomIds() {
  try {
    const rooms = globalThis.state?.utils?.ROOMS;
    if (!Array.isArray(rooms)) return [];
    return rooms.filter(r => r?.type === 'multi').map(r => r.id);
  } catch (_) {
    return [];
  }
}

/**
 * Board monsters for one floor. state.utils.getBoardMonstersFromRoomId(roomId) is floor-blind
 * (always floor 0), so multi-floor rooms (type: 'multi') are built from that floor's raw
 * floorFiles actors instead. See docs/game_state.md.
 * @param {string} roomId
 * @param {number} [floorIndex=0]
 * @returns {Array} board pieces (`villain: true`, `gameId`, `level`, ...)
 */
function getBoardMonstersForFloor(roomId, floorIndex = 0) {
  const room = getMapById(roomId);
  if (room?.type === 'multi') {
    const rawActors = room.floorFiles?.[floorIndex]?.data?.actors;
    if (!Array.isArray(rawActors)) return [];
    const pieces = [];
    rawActors.forEach((actor, tileIndex) => {
      if (!actor) return; // dense-with-null array — skip empty tiles
      pieces.push({
        type: 'file',
        key: `multi-floor-enemy-${tileIndex}`,
        tileIndex,
        villain: true,
        gameId: actor.id,
        direction: actor.direction,
        level: actor.level,
        equip: actor.equip ?? null,
        shiny: actor.shiny ?? false,
      });
    });
    return pieces;
  }
  return globalThis.state?.utils?.getBoardMonstersFromRoomId?.(roomId) || [];
}

const BEER_BARREL_GAME_ID = 92;

/**
 * Max rank points of a room, or null when its team size is unknown: 2 * maxTeamSize - 1, plus 1 for each Beer Barrel
 * on the board (the game's `calculateExtraRankPoints` pays every barrel that did not explode). Rank is scored on
 * floor 0, so multi-floor rooms use that floor's rules and board.
 * @param {string} roomId
 * @returns {number|null}
 */
function getMaxRankPoints(roomId) {
  const room = getMapById(roomId);
  const maxTeamSize = Number(room?.type === 'multi' ? room.floorRules?.[0]?.maxTeamSize : room?.maxTeamSize);
  if (!(maxTeamSize > 0)) return null;
  const actors = (room.type === 'multi' ? room.floorFiles?.[0] : room.file)?.data?.actors;
  const barrels = Array.isArray(actors) ? actors.filter((actor) => Number(actor?.id) === BEER_BARREL_GAME_ID).length : 0;
  return (2 * maxTeamSize) - 1 + barrels;
}

/**
 * Unique gameIds of every creature that can appear on one floor of a room: board villains
 * first, then drop-only creatures (`extraMonsterDrops` of the room plus that floor's
 * `floorRules`). Floor-aware, so use it instead of state.utils.getBoardMonstersFromRoomId
 * when the current floor matters.
 * @param {string} roomId
 * @param {number} [floorIndex=0]
 * @returns {Set<number>}
 */
function getFloorCreatureGameIds(roomId, floorIndex = 0) {
  const ids = new Set();
  for (const piece of getBoardMonstersForFloor(roomId, floorIndex)) {
    if (piece?.villain !== true) continue;
    const gameId = Number(piece.gameId);
    if (Number.isFinite(gameId)) ids.add(gameId);
  }
  for (const gameId of getExtraMonsterDropGameIds(roomId, floorIndex)) ids.add(gameId);
  return ids;
}

/** Adds the gameIds of every actor placed on a room's board, all floors, to `ids`. */
function addRoomActorGameIds(room, ids) {
  const addActors = (actors) => {
    if (!Array.isArray(actors)) return;
    for (const actor of actors) {
      if (actor && actor.id != null && Number.isFinite(Number(actor.id))) ids.add(Number(actor.id));
    }
  };
  addActors(room?.file?.data?.actors);
  if (Array.isArray(room?.floorFiles)) {
    for (const floorFile of room.floorFiles) addActors(floorFile?.data?.actors);
  }
  return ids;
}

const boardMonsterGameIdCache = new Map();

/**
 * gameIds of every creature placed on a room's board, across all floors (a normal room's
 * `file.data.actors` plus each multi-floor room's `floorFiles[].data.actors`). Floor-aware,
 * unlike state.utils.getBoardMonstersFromRoomId. Cached per option set once non-empty.
 * @param {Object} [options]
 * @param {boolean} [options.includeRaids=false] - Also scan raid / event rooms.
 * @param {boolean} [options.includeDrops=false] - Also add `extraMonsterDrops` (drop-only
 *   creatures that are never placed, e.g. the Demon on Orshabaal Raid).
 * @returns {Set<number>} gameIds (empty while room data isn't loaded yet)
 */
function getBoardMonsterGameIds({ includeRaids = false, includeDrops = false } = {}) {
  const cacheKey = `${includeRaids}|${includeDrops}`;
  const cached = boardMonsterGameIdCache.get(cacheKey);
  if (cached) return cached;
  const ids = new Set();
  for (const room of getAllMaps()) {
    if (!room?.id) continue;
    if (!includeRaids && (room.raid === true || isMapRaidComprehensive(room.id))) continue;
    addRoomActorGameIds(room, ids);
    if (includeDrops) {
      for (const gameId of getExtraMonsterDropGameIds(room)) ids.add(gameId);
    }
  }
  if (ids.size > 0) boardMonsterGameIdCache.set(cacheKey, ids);
  return ids;
}

/**
 * Get maps by stamina cost
 * @param {number} staminaCost - The stamina cost
 * @returns {Array} Array of maps with the specified stamina cost
 */
function getMapsByStaminaCost(staminaCost) {
  const allMaps = getAllMaps();
  return allMaps.filter(map => map.staminaCost === staminaCost);
}

/**
 * Get only raid maps
 * @returns {Array} Array of raid maps
 */
function getRaidMaps() {
  const allMaps = getAllMaps();
  return allMaps.filter(map => map.raid === true);
}

/**
 * Get only non-raid maps
 * @returns {Array} Array of non-raid maps
 */
function getNonRaidMaps() {
  const allMaps = getAllMaps();
  return allMaps.filter(map => !map.raid);
}

/**
 * Check if a map is a raid
 * @param {string} mapId - The map ID to check
 * @returns {boolean} True if the map is a raid, false otherwise
 */
function isRaid(mapId) {
  const map = getMapById(mapId);
  return map ? map.raid === true : false;
}

function titleCaseRegionId(regionId) {
  const raw = String(regionId ?? '').trim();
  if (!raw) return 'Unknown Region';
  return raw.replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase());
}

/**
 * Resolve a region id to its display name.
 * Priority: state.utils.REGIONS[].name → title case.
 * Note: state.utils has no REGION_NAME map (verified against a live dump) —
 * REGIONS is the only source for region display names.
 * @param {string} regionId
 * @returns {string}
 */
function getRegionDisplayName(regionId) {
  if (regionId == null || regionId === '') return 'Unknown Region';
  const key = String(regionId).toLowerCase();

  try {
    const regions = globalThis.state?.utils?.REGIONS;
    if (Array.isArray(regions)) {
      const region = regions.find(
        (r) => r?.id === regionId || String(r?.id ?? '').toLowerCase() === key
      );
      if (region?.name) return region.name;
    }
  } catch (_) { /* ignore */ }

  return titleCaseRegionId(regionId);
}

/**
 * Resolve display name from a region object (state.utils.REGIONS entry).
 * @param {{ id?: string, name?: string }|null|undefined} region
 * @returns {string}
 */
function getRegionDisplayNameFromRegion(region) {
  if (!region) return 'Unknown Region';
  if (region.id) return getRegionDisplayName(region.id);
  if (region.name) return region.name;
  return 'Unknown Region';
}

/**
 * Comprehensive raid check (ROOMS, REGIONS scan, active raids list).
 * @param {string} mapId
 * @returns {boolean}
 */
function isMapRaidComprehensive(mapId) {
  if (!mapId) return false;

  try {
    // ROOMS is a plain array, not keyed by id — ROOMS?.[mapId] never resolves for a
    // string id (getMapById below is the correct, already-array-aware lookup).
    const roomData = getMapById(mapId);
    if (roomData?.raid === true) return true;

    const regions = globalThis.state?.utils?.REGIONS;
    if (regions && Array.isArray(regions)) {
      for (const region of regions) {
        if (region.rooms && Array.isArray(region.rooms)) {
          const room = region.rooms.find((r) => r.id === mapId);
          if (room && room.raid === true) return true;
        }
      }
    }

    const raidState = globalThis.state?.raids?.getSnapshot?.();
    const activeRaids = raidState?.context?.list || [];
    if (activeRaids.some((raid) => raid.roomId === mapId)) return true;
  } catch (error) {
    console.warn('[maps-database] Error checking if map is raid:', error);
  }

  return false;
}

// Static event-name to room-id mapping of the PERMANENT raids. Classifying a raid as event or permanent no
// longer depends on it (isDynamicEventMap reads the game's own unlock rule); it remains the fallback when a
// room's rule cannot be read, and the source of Raid Hunter's permanent raid names.
const EVENT_TO_ROOM_MAPPING = {
  'Rat Plague': 'rkcent',
  'Buzzing Madness': 'crwasp',
  'Monastery Catacombs': 'crcat',
  'Ghostlands Boneyard': 'crghst4',
  'Permafrosted Hole': 'fhole',
  'Jammed Mailbox': 'fbox',
  'Frosted Bunker': 'fscave',
  'Hedge Maze Trap': 'abmazet',
  'Tower of Whitewatch (Shield)': 'aborca',
  'Tower of Whitewatch (Helmet)': 'aborcb',
  'Tower of Whitewatch (Armor)': 'aborcc',
  'Orcish Barricade': 'ofbar',
  'Poacher Cave (Bear)': 'kpob',
  'Poacher Cave (Wolf)': 'kpow',
  'Dwarven Bank Heist': 'vbank',
  'An Arcanist Ritual': 'vdhar',
  'Botham II': 'ankuh',
  'Esuph IV': 'anksqr',
  'Orshabaal Raid': 'edorsha'
};

/**
 * Seasonal quest-log flag an event raid unlocks on ('halloween', 'xmas', 'wc', ...), read from the
 * game's own room data (its minified `isUnlocked` source). Permanent raids unlock on progress only.
 * @param {string} mapId
 * @returns {string|null|undefined} flag name; null = no seasonal flag (permanent); undefined = unreadable
 */
const eventFlagCache = new Map(); // mapId -> flag | null; room rules do not change during a session

function getEventFlag(mapId) {
  if (eventFlagCache.has(mapId)) return eventFlagCache.get(mapId);
  try {
    const room = getMapById(mapId);
    if (!room || typeof room.isUnlocked !== 'function') return undefined; // game data not ready: do not cache
    const source = String(room.isUnlocked);
    const log = source.match(/questLog:(\w+)/)?.[1];
    const flag = log ? source.match(new RegExp('\\b' + log + '\\.(\\w+)'))?.[1] || null : null;
    eventFlagCache.set(mapId, flag);
    return flag;
  } catch (error) {
    return undefined;
  }
}

/**
 * Room ids released together with an event raid (same seasonal flag), including itself.
 * @param {string} mapId
 * @returns {string[]} [mapId] alone when it has no seasonal flag
 */
function getEventRaidSetIds(mapId) {
  const flag = getEventFlag(mapId);
  if (!flag) return [mapId];
  const rooms = globalThis.state?.utils?.ROOMS;
  if (!Array.isArray(rooms)) return [mapId];
  return rooms.filter((room) => room.raid === true && getEventFlag(room.id) === flag).map((room) => room.id);
}

const EVENT_CONFIG_MAX_TRIES = 3;
let eventConfig = null; // { events: [{ flag, endsAt, equipNames }], phases: [() => flags] } once found
let eventConfigTries = 0;

/**
 * The game's seasonal event settings, from the webpack module that exports HW_EVENT / XMAS_EVENT. Each event has
 * `passPurchaseKey` ("XMAS_PASS_2026", whose prefix is the rooms' quest-log flag) and `mainRaidEndsAt`; each event
 * also has a phase getter (live / wind-down / closed) that returns switches such as `raidPool`.
 * Only a hit is cached; null when the module cannot be read.
 */
function getEventConfig() {
  if (eventConfig) return eventConfig;
  if (eventConfigTries >= EVENT_CONFIG_MAX_TRIES || !Array.isArray(globalThis.state?.utils?.ROOMS)) return null;
  eventConfigTries++;
  try {
    const registry = globalThis.webpackChunk_N_E;
    if (!Array.isArray(registry) || typeof registry.push !== 'function') return null;
    let webpackRequire = null;
    registry.push([['maps-event-probe-' + Date.now()], {}, (req) => { webpackRequire = req; }]);
    const factories = webpackRequire?.m || {};
    const moduleId = Object.keys(factories).find((id) => {
      const source = String(factories[id]);
      return source.includes('mainRaidEndsAt:') && source.includes('passPurchaseKey:');
    });
    if (moduleId === undefined) return null;
    const values = Object.values(webpackRequire(moduleId) || {});
    const events = values
      .filter((value) => typeof value?.passPurchaseKey === 'string' && Number.isFinite(value.mainRaidEndsAt))
      .map((value) => ({ flag: value.passPurchaseKey.split('_')[0].toLowerCase(), endsAt: value.mainRaidEndsAt,
        equipNames: Array.isArray(value.edition?.equipNames) ? value.edition.equipNames : [] }));
    if (events.length === 0) return null;
    // Phase getters look like `()=>table[phase()]`; nothing else is called.
    const phases = values.filter((value) => typeof value === 'function'
      && /^\(\)=>[\w$]+\[[\w$]+\(\)\]$/.test(String(value)) && typeof value()?.raidPool === 'boolean');
    eventConfig = { events, phases };
    return eventConfig;
  } catch (error) {
    console.warn('[maps-database] Event settings unavailable:', error);
    return null;
  }
}

const DROP_CHANCE_MAX_TRIES = 5;
const DROP_CHANCE_RETRY_MS = 10000;
let dropChanceSource = null; // see getDropChanceSource, once found
let dropChanceTries = 0;
let dropChanceLastTry = 0;

/**
 * The game's own drop tables and formulas (the ones behind its "Drop chance" panel), read live so they follow game
 * updates: { runesByRoom: Map<roomId, [{ rune, staminaPerJackpot }]>, rune, equipment, sealed, shiny: formulas,
 * equipmentPool, creaturePool: ({ roomId, floor }) => list, mountCards, backpackCard: event card getters by room id,
 * kingPools: King of the Hill pools; these three are undefined when the game has none. tokenEvents: [{ flag, tokenDrop }]
 * and tokenRooms: [{ mainRoom, set }] of the seasonal events, empty when the game has none }. The modules can load late, so a miss is retried a few
 * times; only a hit is cached. Formulas and caveats: docs/game_internals.md.
 */
function getDropChanceSource() {
  if (dropChanceSource) return dropChanceSource;
  const rooms = globalThis.state?.utils?.ROOMS;
  if (dropChanceTries >= DROP_CHANCE_MAX_TRIES || Date.now() - dropChanceLastTry < DROP_CHANCE_RETRY_MS
    || !Array.isArray(rooms)) return null;
  dropChanceTries++;
  dropChanceLastTry = Date.now();
  try {
    const registry = globalThis.webpackChunk_N_E;
    if (!Array.isArray(registry) || typeof registry.push !== 'function') return null;
    let webpackRequire = null;
    registry.push([['maps-drop-probe-' + Date.now()], {}, (req) => { webpackRequire = req; }]);
    const factories = webpackRequire?.m || {};
    const exportsOf = (pattern) => {
      const id = Object.keys(factories).find((key) => pattern.test(String(factories[key])));
      return id === undefined ? [] : Object.values(webpackRequire(id) || {});
    };
    const formulas = exportsOf(/staminaPerJackpot:\d/); // the table's module, not the panel that only reads it
    const byShape = (pattern) => formulas.find((value) => typeof value === 'function' && pattern.test(String(value)));
    // The two pool getters look alike: the equipment one lists ids, the creature one { id, level }
    const pools = exportsOf(/Repeated ROOM id/).filter((value) => typeof value === 'function'
      && /roomId:[\w$]+,floor:[\w$]+\}=[\w$]+;return null!==\([\w$]+=[\w$]+\.get\("/.test(String(value)));
    const poolOf = (type) => pools.find((pool) => {
      const sample = rooms.map((room) => pool({ roomId: room.id, floor: 0 })).find((list) => list?.length);
      return typeof sample?.[0] === type;
    });
    const source = {
      runesByRoom: formulas.find((value) => value instanceof Map
        && [...value.values()].some((list) => Array.isArray(list) && list[0]?.rune && list[0].staminaPerJackpot > 0)),
      rune: byShape(/staminaSpent:[\w$]+,staminaPerJackpot:[\w$]+,floor:/),
      equipment: byShape(/staminaSpent:[\w$]+,floor:[\w$]+,boosted:/),
      sealed: byShape(/floor:[\w$]+,boostedOrRaid:/),
      shiny: byShape(/"raidDrop"===/),
      equipmentPool: poolOf('number'),
      creaturePool: poolOf('object')
    };
    const missing = Object.keys(source).filter((key) => !source[key]);
    if (missing.length) {
      console.warn('[maps-database] Drop chances unavailable, not found: ' + missing.join(', '));
      return null;
    }
    // Event content: the game may drop it, so a miss must not take the other chances down
    source.mountCards = byShape(/^function [\w$]+\((\w)\)\{let (\w)=[\w$]+\.get\(\1\);return \2\?[\w$]+\[\2\]:[\w$]+\}$/);
    source.backpackCard = byShape(/^function [\w$]+\((\w)\)\{return [\w$]+\(\1\)\?[\w$]+:null\}$/);
    if (!source.mountCards || !source.backpackCard) console.warn('[maps-database] Card drop chances not found');
    source.kingPools = exportsOf(/"KING_OF_THE_HILL_REIGN_CHANGED"/).find((value) => typeof value === 'function'
      && /return\{monsterDropPool:[\w$]+,equipIdPool:[\w$]+\}/.test(String(value)));
    if (!source.kingPools) console.warn('[maps-database] King of the Hill drop pools not found');
    source.tokenEvents = exportsOf(/tokenDrop:\{averagePerStamina:/)
      .filter((value) => value?.tokenDrop && typeof value.passPurchaseKey === 'string')
      .map((value) => ({ flag: value.passPurchaseKey.split('_')[0].toLowerCase(), tokenDrop: value.tokenDrop }));
    source.tokenRooms = exportsOf(/Repeated ROOM id/).filter((value) => value?.mainRoom && value.set instanceof Set);
    if (!source.tokenEvents.length || !source.tokenRooms.length) console.warn('[maps-database] Event token settings not found');
    dropChanceSource = source;
    return dropChanceSource;
  } catch (error) {
    console.warn('[maps-database] Drop chances unavailable:', error);
    return null;
  }
}

/** Stamina cost of one battle on a floor, or null. Multi-floor rooms keep it per floor in `floorRules`. */
function getMapStaminaCost(mapId, floor = 0) {
  const room = getMapById(mapId);
  const cost = room?.floorRules?.[floor]?.staminaCost ?? room?.staminaCost;
  return cost > 0 ? cost : null;
}

// Gene total of a normal drop: five d20 rolls, each taken twice keeping the lower until the creature's level reaches
// that roll's threshold. A boosted map always rolls plain d20s. Source: rollForMonsterDrop in docs/game_state.md.
const GENE_ROLL_LEVELS = [30, 35, 40, 45, 50];
const PLAIN_ROLL = { mean: 10.5, variance: 33.25 };
const LOWER_OF_TWO_ROLLS = { mean: 7.175, variance: 22.194375 };

/** { mean, variance } of a drop's gene total, for a creature that is in the pool at each of `levels`. */
function getGeneTotalOdds(levels, isBoosted) {
  const perLevel = levels.map((level) => {
    const rolls = GENE_ROLL_LEVELS.map((min) => (isBoosted || level >= min ? PLAIN_ROLL : LOWER_OF_TWO_ROLLS));
    const mean = rolls.reduce((sum, roll) => sum + roll.mean, 0);
    return { mean, square: rolls.reduce((sum, roll) => sum + roll.variance, 0) + mean * mean };
  });
  const average = (key) => perLevel.reduce((sum, odds) => sum + odds[key], 0) / perLevel.length;
  const mean = average('mean');
  return { mean, variance: average('square') - mean * mean };
}

/** Codex cards that drop on a map (Christmas side raids): [{ category, id, chance }], id as in the reward screen. */
function getCardDropChances(source, mapId) {
  const mounts = source.mountCards?.(mapId) || [];
  const backpack = source.backpackCard?.(mapId);
  return [
    ...mounts.map(({ mount, percent }) => ({ category: 'mount', id: mount?.id, chance: percent })),
    ...(backpack ? [{ category: 'backpack', id: backpack.backpack?.spriteId, chance: backpack.percent }] : [])
  ].filter(({ id, chance }) => id !== undefined && chance > 0);
}

/** Splits a map's equipment chance evenly over its pool; an item listed twice gets two shares. */
function getEquipmentItemChances(total, ids) {
  if (!(total > 0)) return [];
  if (!ids.length) return [{ id: null, chance: total }];
  const chances = new Map();
  for (const id of ids) chances.set(id, (chances.get(id) || 0) + total / ids.length);
  return [...chances].map(([id, chance]) => ({ id, chance }));
}

/**
 * Average event tokens (Christmas, Halloween) of one battle: 0 on a map without tokens, null when it cannot be told.
 * The client only shows the floor bonus; the rest follows the names in its settings. The roll is a whole number from 0
 * up to, but not including, twice the setting's average, so real drops average half a token less. See docs/game_internals.md.
 */
function getExpectedEventTokens(source, mapId, floor, staminaSpent) {
  const rooms = source.tokenRooms.find(({ set }) => set.has(mapId));
  if (!rooms) return source.tokenRooms.length ? 0 : null;
  const drop = source.tokenEvents.find(({ flag }) => flag === getEventFlag(rooms.mainRoom))?.tokenDrop;
  if (!drop) return null;
  const isMain = mapId === rooms.mainRoom;
  const bonus = floor * (isMain ? drop.mainRoomBonusPerFloor : drop.bonusPerFloor);
  const average = staminaSpent * drop.averagePerStamina * (isMain ? drop.mainRoomRatio : 1) * (1 + bonus);
  return Number.isFinite(average) ? Math.max(0, average - 0.5) : null;
}

/**
 * What the reigning king's team on the board can drop, for getMapDropChances. It changes with every reign, so save it
 * with the battle. Null on every other map, or when it cannot be read.
 * @returns {{ creatures: { id: number, level: number }[], hasEquipment: boolean }|null}
 */
function getKingDropPool(mapId, floor) {
  const room = getMapById(mapId);
  if (room?.type !== 'king') return null;
  // The board keeps the reign it was built from, so this is the team that was fought
  const board = globalThis.state?.board?.getSnapshot?.()?.context;
  const holder = board?.selectedMap?.selectedRoom?.id === mapId ? board.kingOfTheHillReign?.holder : null;
  const kingPools = getDropChanceSource()?.kingPools;
  if (!holder || !kingPools) return null;
  try {
    const { monsterDropPool, equipIdPool } = kingPools({ room, floor, holder });
    return { creatures: monsterDropPool.map(({ id, level }) => ({ id, level })), hasEquipment: equipIdPool.length > 0 };
  } catch (error) {
    console.warn('[maps-database] King of the Hill drop pool unavailable:', error);
    return null;
  }
}

/**
 * Chances per win, as the game's "Drop chance" panel shows them.
 * @param {string} mapId
 * @param {number} floor 0-15
 * @param {boolean|null} isBoosted daily boosted map; null = unknown
 * @param {object|null} kingPool King of the Hill only: getKingDropPool() of that battle; null = unknown
 * @returns {{ runes: { rune: string, chance: number }[], equipment: number|null,
 *   equipmentItems: { id: number|null, chance: number }[], sealed: number|null,
 *   shiny: number|null, cards: { category: string, id: number, chance: number }[], tokens: number|null,
 *   genes: Map<number, { mean: number, variance: number }> }|null} genes = gene total of a normal
 *   (not sealed or shiny) drop per gameId, without the creatures whose odds cannot be told. rune = inventory key ('runeAr'). A field is null when its chance cannot be told (it
 *   depends on an unknown boost, or on the reigning king's team). The whole result is null while the game's tables
 *   cannot be read (yet). tokens = average number of event tokens per battle, not a chance. equipmentItems splits
 *   `equipment` per item; id null = one item or pool that is not known here (the boosted item, the king's team).
 */
function getMapDropChances(mapId, floor, isBoosted = false, kingPool = null) {
  const source = getDropChanceSource();
  if (!source) return null;
  const room = getMapById(mapId);
  const staminaSpent = getMapStaminaCost(mapId, floor);
  if (!room || staminaSpent === null) return { runes: [], equipment: null, equipmentItems: [], sealed: null, shiny: null, cards: [], tokens: null, genes: new Map() };
  const runes = (source.runesByRoom.get(mapId) || []).map(({ rune, staminaPerJackpot }) => (
    { rune, chance: source.rune({ staminaSpent, staminaPerJackpot, floor }) }));
  const isKing = room.type === 'king';
  if (isKing && !kingPool) return { runes, equipment: null, equipmentItems: [], sealed: null, shiny: null, cards: [], tokens: 0, genes: new Map() };

  const raid = room.raid === true;
  const equipmentIds = isKing ? [] : source.equipmentPool({ roomId: mapId, floor });
  const hasEquipment = isKing ? kingPool.hasEquipment : equipmentIds.length > 0;
  const creatures = isKing ? kingPool.creatures : source.creaturePool({ roomId: mapId, floor });
  const hasCreatures = creatures.length > 0;
  const genes = new Map();
  for (const gameId of new Set(creatures.map(({ id }) => id))) {
    const levels = creatures.filter(({ id }) => id === gameId).map(({ level }) => level);
    // Raids roll by creature level like a normal map; from level 50 on a boost makes no difference
    const isKnown = raid || typeof isBoosted === 'boolean' || levels.every((level) => level >= 50);
    if (isKnown) genes.set(gameId, getGeneTotalOdds(levels, isBoosted === true));
  }
  // The boosted map always drops its boosted item, whatever the enemies wear
  const equipment = (boosted) => (boosted || hasEquipment
    ? source.equipment(boosted || raid ? { boosted: true, staminaSpent } : { staminaSpent, floor }) : 0);
  const sealed = (boosted) => (hasCreatures ? source.sealed({ floor, boostedOrRaid: boosted || raid }) : 0);
  const resolve = (chance) => {
    if (typeof isBoosted === 'boolean') return chance(isBoosted);
    return chance(true) === chance(false) ? chance(false) : null;
  };
  const equipmentChance = resolve(equipment);
  return {
    runes,
    equipment: equipmentChance,
    equipmentItems: getEquipmentItemChances(equipmentChance, isBoosted === true ? [] : equipmentIds),
    sealed: resolve(sealed),
    shiny: hasCreatures ? source.shiny(raid ? 'raidDrop' : 'normalDrop', floor, mapId) : 0,
    cards: getCardDropChances(source, mapId),
    tokens: getExpectedEventTokens(source, mapId, floor, staminaSpent),
    genes
  };
}

/**
 * Quest-log flags ('xmas', 'halloween', ...) of the seasonal events running now. An event runs when one of its raids
 * is open, or when the game's settings say so: its main raid has not ended and an event phase has raids switched on.
 * (The phase getters are minified, so they cannot be matched to one event; the end date tells the events apart.)
 * @returns {Set<string>}
 */
function getRunningEventFlags() {
  const flags = new Set();
  const config = getEventConfig();
  if (config && (config.phases.length === 0 || config.phases.some((phase) => phase().raidPool))) {
    for (const event of config.events) if (event.endsAt > Date.now()) flags.add(event.flag);
  }
  for (const raid of globalThis.state?.raids?.getSnapshot?.()?.context?.list || []) {
    const flag = raid?.roomId ? getEventFlag(raid.roomId) : null;
    if (flag) flags.add(flag);
  }
  return flags;
}

/**
 * Equipment of the seasonal events running now (`edition.equipNames` in the game's event settings).
 * @returns {Set<string>|null} null when it cannot be told: settings unreadable, or a running event has none
 */
function getRunningEventEquipmentNames() {
  const config = getEventConfig();
  if (!config) return null;
  const names = new Set();
  for (const flag of getRunningEventFlags()) {
    const event = config.events.find((entry) => entry.flag === flag);
    if (!event) return null;
    for (const name of event.equipNames) names.add(name);
  }
  return names;
}

/**
 * gameIds of every creature on the boards, or in the extra drops, of the running events' raids (all floors).
 * @returns {Set<number>}
 */
function getRunningEventGameIds() {
  const ids = new Set();
  const flags = getRunningEventFlags();
  const rooms = globalThis.state?.utils?.ROOMS;
  if (flags.size === 0 || !Array.isArray(rooms)) return ids;
  for (const room of rooms) {
    if (room?.raid !== true || !flags.has(getEventFlag(room.id))) continue;
    addRoomActorGameIds(room, ids);
    for (const gameId of getExtraMonsterDropGameIds(room)) ids.add(gameId);
  }
  return ids;
}

/**
 * Check if a map is a dynamic event map.
 * Dynamic event maps are raids not present in the static raid list, plus King of the Hill (type 'king', not a raid).
 * @param {string} mapId - The map ID to check
 * @returns {boolean} True if the map is a dynamic event map
 */
function isDynamicEventMap(mapId) {
  if (!mapId) return false;
  if (getMapById(mapId)?.type === 'king') return true;
  if (!isRaid(mapId)) return false;

  // Live: the game unlocks event raids on a seasonal quest-log flag, permanent ones on progress only.
  const flag = getEventFlag(mapId);
  if (flag !== undefined) return flag !== null;

  // Unlock rule unreadable: fall back to the static permanent list.
  const state = globalThis.state || window.state;
  const mapName = state?.utils?.ROOM_NAME?.[mapId];
  if (!mapName) return false;

  return !Object.prototype.hasOwnProperty.call(EVENT_TO_ROOM_MAPPING, mapName);
}

/**
 * The player's saved Auto-setup boards, without dynamic event maps. The game stores one board per map and floor
 * (`abmaze-15`); a board under the plain map id is older and only a fallback, so it is skipped once floor 0 has its own.
 * @param {Object} boardConfigs - `boardConfigs` from the player context
 * @returns {{ mapId: string, floor: number|null, pieces: Object[] }[]} floor is null for a plain map id
 */
function getSavedBoards(boardConfigs) {
  const roomNames = globalThis.state?.utils?.ROOM_NAME || {};
  const boards = [];
  for (const [key, pieces] of Object.entries(boardConfigs || {})) {
    if (!Array.isArray(pieces)) continue;
    const perFloor = key in roomNames ? null : /^(.+)-(\d+)$/.exec(key);
    if (!perFloor && Array.isArray(boardConfigs[`${key}-0`])) continue;
    const mapId = perFloor ? perFloor[1] : key;
    if (isDynamicEventMap(mapId)) continue;
    boards.push({ mapId, floor: perFloor ? Number(perFloor[2]) : null, pieces });
  }
  return boards;
}

/**
 * The board the game's own Auto-setup loads on a floor: that floor's board, else the nearest lower floor's with the
 * same `setupKey` (some maps change layout between floors), else the older board under the plain map id.
 * @returns {Object[]|null} saved pieces, or null when nothing is saved
 */
function getSavedBoardForFloor(boardConfigs, mapId, floor) {
  const floorRules = getMapById(mapId)?.floorRules;
  const setupKey = (index) => floorRules?.[index]?.setupKey;
  for (let index = floor; index >= 0; index--) {
    const pieces = setupKey(index) === setupKey(floor) ? boardConfigs?.[`${mapId}-${index}`] : null;
    if (pieces) return pieces;
  }
  return boardConfigs?.[mapId] ?? null;
}

const MAP_ORDER_UNKNOWN = Number.MAX_SAFE_INTEGER;

/**
 * Canonical in-game map order: regions via getRegionsInOrder(), then each region's rooms array.
 * Maps missing from REGIONS are appended in getAllMaps() order.
 * @returns {Map<string, number>} mapId → ascending sort index
 */
function buildMapOrderIndex() {
  const index = new Map();
  const state = globalThis.state || window.state;
  const regions = state?.utils?.REGIONS;

  if (Array.isArray(regions)) {
    const regionById = new Map();
    for (const region of regions) {
      if (region?.id) regionById.set(region.id, region);
    }

    const orderedRegionIds = [];
    const seenRegionIds = new Set();
    for (const region of getRegionsInOrder()) {
      const id = region?.id;
      if (!id || seenRegionIds.has(id)) continue;
      seenRegionIds.add(id);
      orderedRegionIds.push(id);
    }
    for (const region of regions) {
      const id = region?.id;
      if (!id || seenRegionIds.has(id)) continue;
      seenRegionIds.add(id);
      orderedRegionIds.push(id);
    }

    let order = 0;
    for (const regionId of orderedRegionIds) {
      const rooms = regionById.get(regionId)?.rooms;
      if (!Array.isArray(rooms)) continue;
      for (const room of rooms) {
        const mapId = room?.id;
        if (!mapId || index.has(mapId)) continue;
        index.set(mapId, order++);
      }
    }
  }

  const allMaps = getAllMaps();
  const roomList = Array.isArray(allMaps) ? allMaps : Object.values(allMaps || {});
  let order = index.size;
  for (const room of roomList) {
    const mapId = room?.id;
    if (!mapId || index.has(mapId)) continue;
    index.set(mapId, order++);
  }

  return index;
}

/**
 * Sort index for a map in canonical game order (lower = earlier).
 * @param {string} mapId
 * @returns {number}
 */
function getMapOrderIndex(mapId) {
  if (mapId == null || mapId === '') return MAP_ORDER_UNKNOWN;
  const index = buildMapOrderIndex();
  return index.has(mapId) ? index.get(mapId) : MAP_ORDER_UNKNOWN;
}

/**
 * Comparator helper for sorting map ids by canonical game order.
 * @param {string} mapIdA
 * @param {string} mapIdB
 * @returns {number}
 */
function compareMapsByGameOrder(mapIdA, mapIdB) {
  const orderA = getMapOrderIndex(mapIdA);
  const orderB = getMapOrderIndex(mapIdB);
  if (orderA !== orderB) return orderA - orderB;
  return String(mapIdA).localeCompare(String(mapIdB));
}

/**
 * Regions in game display order (state.utils.REGIONS iteration order).
 * @returns {Array<{ id: string, name?: string }>}
 */
function getRegionsInOrder() {
  const state = globalThis.state || window.state;
  const regions = state?.utils?.REGIONS;
  if (!Array.isArray(regions)) return [];
  const seen = new Set();
  const out = [];
  for (const region of regions) {
    const id = region?.id;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name: region?.name });
  }
  return out;
}

/**
 * Canonical teleporter table row keys: region headers then rooms per buildMapOrderIndex().
 * Keys match Better Teleporter snapshot format: `region:<id>` and `room:<mapId>`.
 * @returns {string[]}
 */
function getCanonicalTableRowOrder() {
  const state = globalThis.state || window.state;
  const regions = state?.utils?.REGIONS;
  if (!Array.isArray(regions) || !regions.length) return [];

  const regionById = new Map();
  for (const region of regions) {
    if (region?.id) regionById.set(region.id, region);
  }

  const orderedRegionIds = [];
  const seenRegionIds = new Set();
  for (const region of getRegionsInOrder()) {
    const id = region?.id;
    if (!id || seenRegionIds.has(id)) continue;
    seenRegionIds.add(id);
    orderedRegionIds.push(id);
  }
  for (const region of regions) {
    const id = region?.id;
    if (!id || seenRegionIds.has(id)) continue;
    seenRegionIds.add(id);
    orderedRegionIds.push(id);
  }

  const keys = [];
  const placedRooms = new Set();

  for (const regionId of orderedRegionIds) {
    keys.push(`region:${regionId}`);
    const rooms = regionById.get(regionId)?.rooms;
    if (!Array.isArray(rooms)) continue;
    for (const room of rooms) {
      const mapId = room?.id;
      if (!mapId || placedRooms.has(mapId)) continue;
      keys.push(`room:${mapId}`);
      placedRooms.add(mapId);
    }
  }

  const allMaps = getAllMaps();
  const roomList = Array.isArray(allMaps) ? allMaps : Object.values(allMaps || {});
  for (const room of roomList) {
    const mapId = room?.id;
    if (!mapId || placedRooms.has(mapId)) continue;
    keys.push(`room:${mapId}`);
    placedRooms.add(mapId);
  }

  return keys;
}

// Build the database dynamically
const mapsDatabase = buildMapsDatabase();

// Add utility functions to the database
mapsDatabase.getAllMaps = getAllMaps;
mapsDatabase.getMapById = getMapById;
mapsDatabase.getExtraMonsterDropGameIds = getExtraMonsterDropGameIds;
mapsDatabase.getExtraMonsterDropFloors = getExtraMonsterDropFloors;
mapsDatabase.ROOM_SCRIPT_NOTES = ROOM_SCRIPT_NOTES;
mapsDatabase.getRoomScriptNotes = getRoomScriptNotes;
mapsDatabase.getRoomScriptNote = getRoomScriptNote;
mapsDatabase.ROOM_SCRIPT_FINGERPRINTS = ROOM_SCRIPT_FINGERPRINTS;
mapsDatabase.readRoomScriptSources = readRoomScriptSources;
mapsDatabase.extractRoomScripts = extractRoomScripts;
mapsDatabase.buildRoomScriptReport = buildRoomScriptReport;
mapsDatabase.roomScriptProblemsSignature = roomScriptProblemsSignature;
mapsDatabase.diffRoomScripts = diffRoomScripts;
mapsDatabase.diffHardcodedNames = diffHardcodedNames;
mapsDatabase.getMapsByDifficulty = getMapsByDifficulty;
mapsDatabase.getMapsByMaxTeamSize = getMapsByMaxTeamSize;
mapsDatabase.getMultiFloorRoomIds = getMultiFloorRoomIds;
mapsDatabase.getBoardMonstersForFloor = getBoardMonstersForFloor;
mapsDatabase.getFloorCreatureGameIds = getFloorCreatureGameIds;
mapsDatabase.getMaxRankPoints = getMaxRankPoints;
mapsDatabase.getBoardMonsterGameIds = getBoardMonsterGameIds;
mapsDatabase.getMapsByStaminaCost = getMapsByStaminaCost;
mapsDatabase.getRaidMaps = getRaidMaps;
mapsDatabase.getNonRaidMaps = getNonRaidMaps;
mapsDatabase.isRaid = isRaid;
mapsDatabase.isMapRaidComprehensive = isMapRaidComprehensive;
mapsDatabase.isDynamicEventMap = isDynamicEventMap;
mapsDatabase.getSavedBoards = getSavedBoards;
mapsDatabase.getSavedBoardForFloor = getSavedBoardForFloor;
mapsDatabase.getEventFlag = getEventFlag;
mapsDatabase.getEventRaidSetIds = getEventRaidSetIds;
mapsDatabase.getMapStaminaCost = getMapStaminaCost;
mapsDatabase.getMapDropChances = getMapDropChances;
mapsDatabase.getKingDropPool = getKingDropPool;
mapsDatabase.getRunningEventFlags = getRunningEventFlags;
mapsDatabase.getRunningEventGameIds = getRunningEventGameIds;
mapsDatabase.getRunningEventEquipmentNames = getRunningEventEquipmentNames;
mapsDatabase.getRegionsInOrder = getRegionsInOrder;
mapsDatabase.getCanonicalTableRowOrder = getCanonicalTableRowOrder;
mapsDatabase.buildMapOrderIndex = buildMapOrderIndex;
mapsDatabase.getMapOrderIndex = getMapOrderIndex;
mapsDatabase.compareMapsByGameOrder = compareMapsByGameOrder;
mapsDatabase.MAP_ORDER_UNKNOWN = MAP_ORDER_UNKNOWN;
mapsDatabase.getRegionDisplayName = getRegionDisplayName;
mapsDatabase.getRegionDisplayNameFromRegion = getRegionDisplayNameFromRegion;
mapsDatabase.EVENT_TO_ROOM_MAPPING = { ...EVENT_TO_ROOM_MAPPING };

/**
 * Flags hand-written name lists (event creatures, boosted-map equipment, ...) that
 * name something the game no longer has. Shared by the in-game admin check in Mod_Settings.js, which
 * reads `lists` from the databases and `live` from state.utils, and tools/check-database-names.mjs,
 * which parses `lists` from the source files and builds `live` from the game chunks.
 *
 * @param {{ source: string, list: string, kind: 'creature'|'equipment'|'map', names: string[] }[]} lists
 * @param {{ hasCreature: (n: string) => boolean, hasEquipment: (n: string) => boolean,
 *           hasMap: (n: string) => boolean, rooms: Object<string, string>,
 *           eventRooms: [string, string][],
 *           mentionsCreature?: (n: string) => boolean }} live  rooms is room id -> map name;
 *           eventRooms are EVENT_TO_ROOM_MAPPING pairs [event name, room id]; mentionsCreature is an
 *           optional weaker fallback (reported as LOOSE, not STALE)
 * @returns {{ kind: 'STALE'|'RENAMED'|'LOOSE', message: string }[]}
 */
function diffHardcodedNames(lists, live) {
  const problems = [];
  const present = { creature: live.hasCreature, equipment: live.hasEquipment, map: live.hasMap };
  const label = { creature: 'a creature in the game', equipment: 'an equipment name in the game', map: 'a map in the game' };
  for (const { source, list, kind, names } of lists) {
    for (const name of names) {
      if (present[kind](name)) continue;
      if (kind === 'creature' && live.mentionsCreature?.(name)) {
        problems.push({ kind: 'LOOSE', message: `${source} ${list}: "${name}" is not in the creature table, only named in game text` });
      } else {
        problems.push({ kind: 'STALE', message: `${source} ${list}: "${name}" is not ${label[kind]}` });
      }
    }
  }
  for (const [event, id] of live.eventRooms) {
    if (!(id in live.rooms)) problems.push({ kind: 'STALE', message: `maps-database.js EVENT_TO_ROOM_MAPPING: "${id}" is not a room id in the game` });
    else if (live.rooms[id] !== event) {
      problems.push({ kind: 'RENAMED', message: `maps-database.js EVENT_TO_ROOM_MAPPING: ${id} is "${event}" here, "${live.rooms[id]}" in the game` });
    }
  }
  return problems;
}

// Export for use in other mods
const globalWindow =globalThis.window || window || (typeof window !== 'undefined' ? window : null);
if (globalWindow) {
  globalWindow.mapsDatabase = mapsDatabase;
  console.log(`[maps-database] ${mapsDatabase.ALL_MAPS.length} maps (${mapsDatabase.RAID_MAPS.length} raid)`);
}
if (typeof module !== 'undefined') {
  module.exports = mapsDatabase;
}

