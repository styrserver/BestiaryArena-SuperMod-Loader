#!/usr/bin/env node
/**
 * Checks the hand-written name lists in database/ against the live game chunks.
 *
 * The database files get their data from the live game wherever they can (state.utils), but some
 * lists are still hand-maintained: which creatures are event-only or unobtainable, which equipment is
 * tied to a boosted map. A creature, item or map
 * the game renamed or removed stays in those lists with no error. This tool reads the lists out of
 * the database files themselves (nothing is duplicated here) and flags names the game no longer has:
 *
 *   STALE    list entry whose name is not in the game
 *   EVENT    (never fails) each seasonal event in the game's settings and when its main raid ends
 *            also: the game's drop tables or chance formulas changed shape (mapsDatabase.getDropChanceSource)
 *   RENAMED  EVENT_TO_ROOM_MAPPING entry whose room id exists but now has a different name
 *   LOOSE    (--verbose only, never fails) creature not in the creature table but still named in the
 *            game's text: room-script spawns (Orc Warrior, Squidgy Slime) and boss nicknames (Tentugly)
 *
 * The comparison itself is mapsDatabase.diffHardcodedNames, shared with the in-game admin check in
 * Mod_Settings.js (runAdminNameListCheck). That one reads the live registries (state.utils) and is the
 * stricter of the two; this tool exists for the terminal.
 *
 * What counts as "in the game":
 *   creatures   the game's creature table (playable names plus every metadata entry)
 *   maps        the game's ROOM_NAME table in the chunks
 *   equipment   the name appears as a quoted string anywhere in the chunks (weak: item names are
 *               spread over many components, so a rename is caught but a name reused elsewhere is not)
 *
 * Usage:
 *   node tools/check-database-names.mjs             exit 1 on any STALE / RENAMED, 0 on OK
 *   node tools/check-database-names.mjs --verbose   also list LOOSE
 *
 * Network and parsing failures exit 2, never "OK". A list that cannot be found or is empty also exits 2.
 * Fix the lists by hand from the report.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractCreatureNames } from './check-creature-combat.mjs';
import { recordRun } from './tool-runs.mjs';
import { ROOT, loadChunks, loadMapsDatabase, objectEnd } from './lib.mjs';

const DB_DIR = join(ROOT, 'database');
const readDb = (file) => readFileSync(join(DB_DIR, file), 'utf8');

const STRING = String.raw`'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"`;
const unquote = (s) => s.slice(1, -1).replace(/\\(.)/g, '$1');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/[^\n]*/g, '$1');

/** The `[...]` / `{...}` literal after `declaration` (quote- and comment-aware bracket matching). */
function literalAfter(text, declaration) {
  const at = text.indexOf(declaration);
  if (at < 0) throw new Error(`"${declaration}" not found`);
  let i = at + declaration.length;
  while (i < text.length && text[i] !== '[' && text[i] !== '{') i++;
  const open = i;
  let depth = 0;
  let quote = null;
  for (; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; continue; }
    if (c === "'" || c === '"' || c === '`') quote = c;
    else if (c === '/' && text[i + 1] === '/') { i = text.indexOf('\n', i); if (i < 0) break; }
    else if (c === '/' && text[i + 1] === '*') i = text.indexOf('*/', i) + 1;
    else if ('[{('.includes(c)) depth++;
    else if (']})'.includes(c) && --depth === 0) return text.slice(open, i + 1);
  }
  throw new Error(`"${declaration}" is not closed`);
}

const stringsIn = (literal) => [...stripComments(literal).matchAll(new RegExp(STRING, 'g'))].map((m) => unquote(m[0]));

function pairsIn(literal) {
  const re = new RegExp(`(${STRING})\\s*:\\s*(${STRING})`, 'g');
  return [...stripComments(literal).matchAll(re)].map((m) => [unquote(m[1]), unquote(m[2])]);
}

function nonEmpty(what, list) {
  if (!list.length) throw new Error(`${what} is empty: the list shape changed, update this tool`);
  return list;
}

/** ROOM_NAME: room id -> map name, from the `{rkswrs:"Sewers",...}` table in the chunks. */
export function extractRoomNames(chunks) {
  const src = chunks.find((c) => c.includes('{rkswrs:"Sewers"'));
  if (!src) throw new Error('room name table not found in the downloaded chunks');
  const start = src.indexOf('{rkswrs:"Sewers"');
  const names = {};
  for (const m of src.slice(start, objectEnd(src, start)).matchAll(/([A-Za-z0-9_$]+):"((?:[^"\\]|\\.)*)"/g)) {
    names[m[1]] = JSON.parse(`"${m[2]}"`);
  }
  if (Object.keys(names).length < 50) throw new Error(`only ${Object.keys(names).length} rooms found`);
  return names;
}

/** Equipment names from the chunks: each item is `{spriteId:..,name:"..",[type/compareName,]EffectComponent`. */
export function extractEquipmentNames(chunks) {
  const re = /spriteId:[^,{}]+,name:"([^"]+)",(?:[A-Za-z]+:"[^"]*",)*EffectComponent/g;
  const names = [...new Set([...chunks.join('\n').matchAll(re)].map((m) => m[1]))];
  if (names.length < 40) throw new Error(`only ${names.length} equipment names found`);
  return names;
}

/**
 * Reads the hand-written lists out of the database source files and hands them, with the game's
 * names, to mapsDatabase.diffHardcodedNames (the same comparison the in-game admin check runs).
 */
export function checkNames(game, files = { creature: readDb('creature-database.js'),
  equipment: readDb('equipment-database.js'), maps: readDb('maps-database.js') }) {
  const lists = [];
  const add = (source, list, kind, names) => lists.push({ source, list, kind, names: nonEmpty(list, names) });
  const listed = (source, text, declaration, list, kind) => add(source, list, kind, stringsIn(literalAfter(text, declaration)));

  listed('creature-database.js', files.creature, 'const NON_SCROLL_CREATURES =', 'NON_SCROLL_CREATURES', 'creature');
  listed('creature-database.js', files.creature, 'const CYCLOPEDIA_HIDDEN_CREATURES =', 'CYCLOPEDIA_HIDDEN_CREATURES', 'creature');
  listed('creature-database.js', files.creature, 'const hardcodedUnobtainable =', 'hardcodedUnobtainable', 'creature');
  for (const alias of ['SHINY_ALIAS_CREATURES', 'BOSS_ALIAS_CREATURES']) {
    const species = [...literalAfter(files.creature, `const ${alias} =`).matchAll(/baseSpecies:\s*(['"])(.*?)\1/g)].map((m) => m[2]);
    add('creature-database.js', `${alias}.baseSpecies`, 'creature', species);
  }

  const boosted = nonEmpty('HARDCODED_BOOSTED_MAP', pairsIn(literalAfter(files.equipment, 'const HARDCODED_BOOSTED_MAP =')));
  add('equipment-database.js', 'HARDCODED_BOOSTED_MAP', 'equipment', boosted.map(([item]) => item));
  add('equipment-database.js', 'HARDCODED_BOOSTED_MAP maps', 'map', boosted.flatMap(([, maps]) => maps.split(/,\s*/).filter(Boolean)));

  const eventRooms = nonEmpty('EVENT_TO_ROOM_MAPPING', pairsIn(literalAfter(files.maps, 'const EVENT_TO_ROOM_MAPPING =')));

  const roomNames = new Set(Object.values(game.rooms));
  return loadMapsDatabase().diffHardcodedNames(lists, {
    hasCreature: (n) => game.creatures.has(n),
    mentionsCreature: game.mentioned,
    hasEquipment: game.hasString,
    hasMap: (n) => roomNames.has(n),
    rooms: game.rooms,
    eventRooms
  }).map((p) => `${p.kind.padEnd(8)} ${p.message}`);
}

/**
 * The event settings mapsDatabase.getRunningEventFlags reads. Returns one line per event, or a STALE line when the
 * shape changed (the mods then only see an event while one of its raids is open).
 */
export function checkEventSettings(chunks, now = Date.now()) {
  const src = chunks.find((c) => c.includes('mainRaidEndsAt:') && c.includes('passPurchaseKey:'));
  const events = [...(src || '').matchAll(/passPurchaseKey:"([A-Z]+)_PASS_[^,]*,mainRaidEndsAt:Date\.parse\("([^"]+)"\)/g)]
    .map((m) => ({ flag: m[1].toLowerCase(), endsAt: Date.parse(m[2]) }));
  const stale = (what) => `STALE    event settings: ${what} (mapsDatabase.getEventConfig)`;
  if (!events.length) return [stale('no event with passPurchaseKey and mainRaidEndsAt')];
  const problems = [];
  if (!/=\(\)=>[\w$]+\[[\w$]+\(\)\]/.test(src) || !src.includes('raidPool:')) problems.push(stale('phase getters with raidPool not found'));
  if (!/edition:[\w$]+/.test(src) || !src.includes('equipNames:[')) problems.push(stale('edition.equipNames not found'));
  const all = chunks.join('\n');
  for (const { flag, endsAt } of events) {
    if (!new RegExp(`return!!\\w+\\.${flag}\\}`).test(all)) problems.push(stale(`no room unlocks on "${flag}"`));
    console.log(`EVENT    ${flag}: main raid ${endsAt > now ? 'ends' : 'ended'} ${new Date(endsAt).toISOString()}`);
  }
  return problems;
}

/** The drop tables and formulas mapsDatabase.getDropChanceSource looks for (same patterns). */
export function checkDropChanceSource(chunks) {
  const stale = (what) => `STALE    drop chances: ${what} not found (mapsDatabase.getDropChanceSource)`;
  const src = chunks.find((c) => /staminaPerJackpot:\d/.test(c)) || '';
  const rooms = chunks.find((c) => c.includes('Repeated ROOM id')) || '';
  const king = chunks.find((c) => c.includes('"KING_OF_THE_HILL_REIGN_CHANGED"')) || '';
  const pool = /roomId:[\w$]+,floor:[\w$]+\}=[\w$]+;return null!==\([\w$]+=[\w$]+\.get\("/g;
  const found = {
    'rune table': /\{rune:"rune\w+",staminaPerJackpot:\d+\}/.test(src),
    'rune formula': /staminaSpent:[\w$]+,staminaPerJackpot:[\w$]+,floor:/.test(src),
    'equipment formula': /staminaSpent:[\w$]+,floor:[\w$]+,boosted:/.test(src),
    'sealed formula': /floor:[\w$]+,boostedOrRaid:/.test(src),
    'shiny formula': /"raidDrop"===/.test(src),
    'mount card getter': /function [\w$]+\((\w)\)\{let (\w)=[\w$]+\.get\(\1\);return \2\?[\w$]+\[\2\]:[\w$]+\}/.test(src),
    'backpack card getter': /function [\w$]+\((\w)\)\{return [\w$]+\(\1\)\?[\w$]+:null\}/.test(src),
    'King of the Hill pools': /return\{monsterDropPool:[\w$]+,equipIdPool:[\w$]+\}/.test(king),
    'event token settings': /tokenDrop:\{averagePerStamina:[\d.]+,mainRoomRatio:[\d.]+,bonusPerFloor:[\d.]+,mainRoomBonusPerFloor:[\d.]+\}/.test(chunks.join('\n')),
    'event token rooms': /\{mainRoom:[\w$.]+,list:[\w$]+,set:new Set\(/.test(rooms),
    'equipment and creature pools': (rooms.match(pool) || []).length === 2
  };
  return Object.keys(found).filter((what) => !found[what]).map(stale);
}

/** Enemy rules Cyclopedia.js keeps as constants: +4 genes per floor, awakened from floor 11. Its base gene (20) is not checked. */
export function checkEnemyFloorRules(chunks) {
  const src = chunks.find((c) => /\bFc:function\(\)\{return/.test(c) && c.includes('maxByTier')) || '';
  const numberOf = (...names) => {
    for (const name of names) {
      const variable = src.match(new RegExp(`[{,]${name.replace('$', '\\$')}:function\\(\\)\\{return ([\\w$]+)`))?.[1];
      const value = variable && src.match(new RegExp(`[ ,;]${variable.replace(/\$/g, '\\$')}=(\\d+)[,;]`))?.[1];
      if (value) return Number(value);
    }
    return null;
  };
  const found = { 'genes per floor (4)': numberOf('B$5', 'B$') === 4, 'awaken floor (11)': numberOf('ttA', 'tt') === 11 };
  return Object.keys(found).filter((what) => !found[what])
    .map((what) => `STALE    enemy stats: ${what} changed or not found (ENEMY_BASE_GENE, FLOOR_STEP_PERCENT, ENEMY_AWAKEN_FLOOR in Cyclopedia.js)`);
}

async function main() {
  const chunks = await loadChunks();
  const allText = chunks.join('\n');
  const game = {
    creatures: extractCreatureNames(chunks),
    rooms: extractRoomNames(chunks),
    mentioned: (name) => allText.includes(name),
    hasString: (name) => allText.includes(JSON.stringify(name)) || allText.includes(`'${name}'`)
  };
  if (game.creatures.size < 100) throw new Error(`only ${game.creatures.size} creature names found`);
  const lines = [...checkNames(game), ...checkEventSettings(chunks), ...checkDropChanceSource(chunks), ...checkEnemyFloorRules(chunks)];
  const failing = lines.filter((l) => !l.startsWith('LOOSE'));
  const shown = process.argv.includes('--verbose') ? lines : failing;
  await recordRun('databaseNames', failing.length ? 'drift' : 'ok');
  if (shown.length) console.log(shown.join('\n'));
  if (failing.length) {
    process.exitCode = 1;
    return;
  }
  console.log(`OK: hardcoded name lists match the game (${game.creatures.size} creatures, ${Object.keys(game.rooms).length} maps).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => { console.error(String(err?.message || err)); process.exit(2); });
}
