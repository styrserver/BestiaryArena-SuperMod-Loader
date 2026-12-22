#!/usr/bin/env node
/**
 * Compare our pt-BR strings with the game's own Portuguese.
 *
 * The game ships its translations inline as `t("English", "Português")` calls and `{ en: "…", pt: "…" }` objects in
 * its JS chunks (no message catalogue). This downloads every chunk (lazily loaded ones included), collects the en/pt
 * pairs, and reports:
 *   1. each of OUR en-US values that the game also has when our pt-BR text differs;
 *   2. words the game always leaves in English inside its Portuguese ("stat", "range") that our pt-BR translates.
 * Report only: it never
 * edits a locale and always exits 0 (a difference can be a deliberate choice, e.g. grammar or context), so
 * it is not part of check-all.
 *
 * Usage:
 *   node tools/compare-game-pt.mjs            # list differences
 *   node tools/compare-game-pt.mjs --all      # also list matches
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ORIGIN, ROOT, fetchText, loadChunks } from './lib.mjs';

const showAll = process.argv.includes('--all');

const unescapeJs = (s) => s
  .replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/\\n/g, '\n')
  .replace(/\\(.)/g, '$1');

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

let found = 0;
const diffs = [];
for (const [key, value] of Object.entries(en)) {
  if (typeof value !== 'string') continue;
  const game = pairs.get(value);
  if (!game) continue;
  found++;
  if (game.has(pt[key])) {
    if (showAll) console.log(`OK    ${key}: ${pt[key]}`);
    continue;
  }
  diffs.push({ key, en: value, ours: pt[key], game: [...game].join(' | ') });
}

console.log(`Game pairs: ${pairs.size}. Our en-US strings the game also has: ${found}. Differences: ${diffs.length}.`);
for (const d of diffs) console.log(`\n${d.key}\n  en:   ${d.en}\n  ours: ${d.ours}\n  game: ${d.game}`);

// 2. words the game keeps in English in Portuguese text and never translates
const wordsOf = (s) => new Set(String(s).toLowerCase().replace(/\{\w+\}|<[^>]*>/g, ' ').match(/[a-zà-ÿ]{4,}/g));
// a plural counts as its singular ("slots" / "slot")
const hasWord = (set, w) => set.has(w) || set.has(`${w}s`) || (w.endsWith('s') && set.has(w.slice(0, -1)));
const kept = new Map();
const translated = new Set();
for (const [gameEn, gamePt] of allPairs) {
  const ptWords = wordsOf(gamePt);
  for (const w of wordsOf(gameEn)) {
    if (!hasWord(ptWords, w)) translated.add(w);
    else if (!kept.has(w)) kept.set(w, gamePt);
  }
}
const ptWordsByKey = new Map(Object.entries(pt).map(([key, value]) => [key, wordsOf(value)]));
const english = [...kept].filter(([w]) => !translated.has(w)).sort();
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
