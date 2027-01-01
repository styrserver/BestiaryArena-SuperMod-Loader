#!/usr/bin/env node
/**
 * Compare our pt-BR strings with the game's own Portuguese.
 *
 * The game ships its translations inline as `t("English", "Português")` calls and `{ en: "…", pt: "…" }` objects in
 * its JS chunks (no message catalogue). This downloads every chunk (lazily loaded ones included), collects the en/pt
 * pairs, and reports:
 *   1. each of OUR en-US values that the game also has when our pt-BR text differs;
 *   2. words the game always leaves in English inside its Portuguese ("stat", "range") that our pt-BR translates.
 * The item texts in database/inventory-database.js (INVENTORY_TEXT_PT) are compared the same way.
 *
 * Part of check-all. A difference fails the check (exit 1) unless DELIBERATE lists it with the game text it was
 * reviewed against, so a reworded game text shows up again. The word list (2) is information only.
 * Exit codes: 0 in sync, 1 new or outdated difference, 2 the check itself failed.
 *
 * Usage:
 *   node tools/check-game-pt.mjs            # list new differences
 *   node tools/check-game-pt.mjs --all      # also list matches and deliberate differences
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ORIGIN, ROOT, fetchText, loadChunks, objectEnd } from './lib.mjs';

const showAll = process.argv.includes('--all');

// Differences kept on purpose: our key -> the game's Portuguese when it was reviewed. Same English, other grammar
// (gender, number, noun instead of verb) or another meaning in our context.
const DELIBERATE = {
  'common.all': 'Todas',
  'common.creatureFallback': 'monstro',
  'common.collapse': 'Esconder',
  'popup.categoryAll': 'Todas',
  'mods.cyclopedia.chips.ownedEquipment': 'Obtidas',
  'mods.cyclopedia.creaturesInformation': 'Informações da criatura',
  'common.fight': 'Lutar',
  'mods.cyclopedia.next': 'Avançar',
  'mods.cyclopedia.upgrade.owned': 'Obtidas',
  'mods.cyclopedia.tags.summon': 'Invocar',
  'mods.betterUI.toastsShowAll': 'Mostrar todos',
  'mods.betterUI.sectionBattle': 'Batalhar',
  'mods.awakenTracker.viewAll': 'Todas',
  'mods.setupManager.statArmor': 'Armadura',
  'mods.huntAnalyzer.battleTime': 'Batalhar',
  'mods.autoseller.tooltipEquipDustLabel': 'poeira',
  'mods.betterBoostedMaps.ruleEquipmentStatAll': 'Todas',
  'mods.diceRoller.locked': 'Trancado | Trancar',
  'mods.diceRoller.unlocked': 'Liberada | Liberado'
};

const unescapeJs = (s) => s
  .replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/\\n/g, '\n')
  .replace(/\\(.)/g, '$1');

process.on('uncaughtException', (error) => {
  console.error(`FAILED: ${error.message}`);
  process.exit(2);
});

const html = await fetchText(`${ORIGIN}/pt/game`);
const ptUrls = [...new Set([...html.matchAll(/\/_next\/static\/chunks\/[^"'\\\s]+?\.js/g)].map((m) => m[0]))];
if (!ptUrls.length) {
  console.error('FAILED: no chunks found on /pt/game');
  process.exit(2);
}
const chunks = new Set([...await loadChunks(), ...await Promise.all(ptUrls.map((u) => fetchText(ORIGIN + u)))]);

const STR = '("(?:[^"\\\\]|\\\\.)*"|\'(?:[^\'\\\\]|\\\\.)*\'|`(?:[^`\\\\]|\\\\.)*`)';
const pairRes = [
  new RegExp(`[\\w$)]\\(${STR},${STR}[,)]`, 'g'),
  new RegExp(`\\ben:\\s*${STR},\\s*pt:\\s*${STR}`, 'g')
];
const pairs = new Map(); // English -> Portuguese texts that differ from it
const allPairs = []; // the same plus texts the game shows in English in both languages
for (const src of chunks) {
  for (const re of pairRes) {
    for (const m of src.matchAll(re)) {
      const en = unescapeJs(m[1].slice(1, -1));
      const pt = unescapeJs(m[2].slice(1, -1));
      // f("a", "b") calls that are not translations: identifiers, class lists, urls
      if (en.length < 3 || pt.length < 2 || !/^[\s(+"']*[A-Za-zÀ-ÿ]/.test(en)) continue;
      allPairs.push([en, pt]);
      if (en === pt) continue;
      if (!pairs.has(en)) pairs.set(en, new Set());
      pairs.get(en).add(pt);
    }
  }
  // menu entries: name: () => "Quests" ignores the language, name: (en) => en ? "Store" : "Loja" does not
  for (const m of src.matchAll(/\bname:\(\)=>"([^"\\]+)"/g)) allPairs.push([m[1], m[1]]);
}

const flat = (o, p = '', r = {}) => {
  for (const [k, v] of Object.entries(o)) {
    const q = p ? `${p}.${k}` : k;
    if (v && typeof v === 'object') flat(v, q, r);
    else r[q] = v;
  }
  return r;
};
const load = (l) => flat(JSON.parse(readFileSync(join(ROOT, `assets/locales/${l}.json`), 'utf8')));
const en = load('en-US');
const pt = load('pt-BR');

// item texts: the table key is the English text
const inventory = readFileSync(join(ROOT, 'database/inventory-database.js'), 'utf8');
const tableStart = inventory.indexOf('{', inventory.indexOf('const INVENTORY_TEXT_PT = '));
const itemTexts = new Function(`return ${inventory.slice(tableStart, objectEnd(inventory, tableStart))}`)();
if (!Object.keys(itemTexts).length) throw new Error('INVENTORY_TEXT_PT is empty or was renamed');

let found = 0;
const diffs = [];
const texts = [
  ...Object.entries(en).map(([key, value]) => [key, value, pt[key]]),
  ...Object.entries(itemTexts).map(([value, ours]) => [`INVENTORY_TEXT_PT: ${value}`, value, ours])
];
const unused = new Set(Object.keys(DELIBERATE));
let kept = 0;
for (const [key, value, ours] of texts) {
  const game = pairs.get(value);
  if (!game) continue;
  found++;
  if (game.has(ours)) {
    if (showAll) console.log(`OK    ${key}: ${ours}`);
    continue;
  }
  const gameText = [...game].sort().join(' | ');
  if (DELIBERATE[key] === gameText) {
    unused.delete(key);
    kept++;
    if (showAll) console.log(`KEPT  ${key}: ${ours} (game: ${gameText})`);
    continue;
  }
  diffs.push({ key, en: value, ours, game: gameText });
}

console.log(`Game pairs: ${pairs.size}. Our texts the game also has: ${found}. Deliberate differences: ${kept}. New differences: ${diffs.length}.`);
for (const d of diffs) console.log(`\n${d.key}\n  en:   ${d.en}\n  ours: ${d.ours}\n  game: ${d.game}`);

// 2. words the game keeps in English in Portuguese text and never translates
const wordsOf = (s) => new Set(String(s).toLowerCase().replace(/\{\w+\}|<[^>]*>/g, ' ').match(/[a-zà-ÿ]{4,}/g));
// a plural counts as its singular ("slots" / "slot")
const hasWord = (set, w) => set.has(w) || set.has(`${w}s`) || (w.endsWith('s') && set.has(w.slice(0, -1)));
const keptWords = new Map();
const translated = new Set();
for (const [gameEn, gamePt] of allPairs) {
  const ptWords = wordsOf(gamePt);
  for (const w of wordsOf(gameEn)) {
    if (!hasWord(ptWords, w)) translated.add(w);
    else if (!keptWords.has(w)) keptWords.set(w, gamePt);
  }
}
const ptWordsByKey = new Map(Object.entries(pt).map(([key, value]) => [key, wordsOf(value)]));
const english = [...keptWords].filter(([w]) => !translated.has(w)).sort();
const hits = english.map(([w, example]) => ({
  w,
  example,
  keys: Object.keys(en).filter((key) => wordsOf(en[key]).has(w) && !hasWord(ptWordsByKey.get(key), w))
})).filter((h) => h.keys.length);
console.log(`\nWords the game keeps in English that some of our texts translate: ${hits.length}.`);
for (const h of hits) {
  console.log(`\n"${h.w}" (game: ${h.example.replace(/\s+/g, ' ').slice(0, 90)}): ${h.keys.length} text(s)`);
  for (const key of h.keys.slice(0, showAll ? Infinity : 3)) console.log(`  ${key}: ${String(pt[key]).replace(/\s+/g, ' ').slice(0, 110)}`);
}

// An entry of a changed text is already listed as a difference above; the rest no longer differ at all.
for (const d of diffs) unused.delete(d.key);
for (const key of unused) console.log(`\nDELIBERATE lists "${key}", which no longer differs from the game: remove it.`);
const problems = diffs.length + unused.size;
console.log(problems
  ? '\nDRIFT: use the game\'s text, or add the key to DELIBERATE when grammar or context needs ours.'
  : '\nOK: our Portuguese matches the game wherever both have the same English text.');
process.exitCode = problems ? 1 : 0;
