#!/usr/bin/env node
/**
 * Cyclopedia asks the game's own Codex resolver for the profile's Codex progress. The resolver takes one object, and a
 * renamed or added key breaks it with no visible error (the King of the Hill update renamed "monsters" to
 * "ownedMonsters" and grouped it per creature: the mod's call threw "Cannot read properties of undefined (reading 'map')"
 * and fell back to a rougher count). Two parts:
 *
 *   TEST   offline: aggregateCyclopediaOwnedMonsters / getCyclopediaCodexOwnedMonsters (content/client.js) group and rank the
 *          owned creatures as the game does, and fall back safely when the game's own builder is missing or fails
 *   WANTS  live: the resolver reads a key that no catalog.resolver({...}) call in Cyclopedia.js passes
 *   RULE   live: the game's "best copy of a creature" comparator is no longer the one the local fallback copies
 *
 * Presence and shape only: it cannot tell that a key still means the same. Open a profile's Codex row after drift.
 *
 * Usage:
 *   node tools/check-codex-resolver.mjs
 *
 * Exit code: 0 OK, 1 a test failed or the game drifted, 2 network or parse failure.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { ROOT, loadChunks } from './lib.mjs';

const read = (file) => readFileSync(join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
const client = read('content/client.js');
const block = /\/\/ BEGIN CODEX_OWNED_MONSTERS\n([\s\S]*?)\/\/ END CODEX_OWNED_MONSTERS/.exec(client)?.[1];
if (!block) { console.error('FAILED: the BEGIN/END CODEX_OWNED_MONSTERS block was not found in content/client.js'); process.exit(2); }
// Every mod that calls the game's resolver
const callers = { 'Cyclopedia.js': [read('mods/Super_Mods/Cyclopedia.js'), /catalog\.resolver\(\{/g], 'Better_Codex.js': [read('mods/Super_Mods/Better_Codex.js'), /build\(\{/g] };
const { aggregate, owned } = runInNewContext(`${block}\n({ aggregate: aggregateCyclopediaOwnedMonsters, owned: getCyclopediaCodexOwnedMonsters })`, {});

let problems = 0;
const check = (name, ok, extra = '') => { if (!ok) problems++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? `  (${extra})` : ''}`); };
const mon = (gameId, o = {}) => ({ gameId, tier: 1, totalGenes: 100, shiny: false, exp: 0, level: 10, hundo: false, ...o });
const best = (list, id) => aggregate(list).find((g) => g.gameId === id)?.best;

// ---- TEST: grouping and ranking
{
  const out = aggregate([mon(5), mon(7), mon(5), mon(5)]);
  check('groups copies per creature id and counts them', out.length === 2 && out.find((g) => g.gameId === 5)?.count === 3 && out.find((g) => g.gameId === 7)?.count === 1);
  check('an entry is { gameId, count, best } with best holding exactly the rarity fields',
    JSON.stringify(Object.keys(out[0]).sort()) === '["best","count","gameId"]'
    && JSON.stringify(Object.keys(out[0].best).sort()) === '["hundo","level","rarityLevel","shiny","tier"]');
}
check('a higher tier is the best copy', best([mon(1, { tier: 1, level: 1 }), mon(1, { tier: 3, level: 2 }), mon(1, { tier: 2, level: 3 })], 1).level === 2);
check('a sealed copy (tier 5) ranks after any other tier', best([mon(1, { tier: 5, level: 5 }), mon(1, { tier: 2, level: 2 })], 1).level === 2);
check('among tiers below sealed, the higher one wins even over awakened/other', best([mon(1, { tier: 6, level: 6 }), mon(1, { tier: 4, level: 4 })], 1).level === 6);
check('same tier: more total genes wins', best([mon(1, { totalGenes: 90, level: 1 }), mon(1, { totalGenes: 300, level: 2 })], 1).level === 2);
check('same tier and genes: shiny wins', best([mon(1, { level: 1 }), mon(1, { shiny: true, level: 2 })], 1).level === 2);
check('same everything else: more exp wins', best([mon(1, { exp: 5, level: 1 }), mon(1, { exp: 50, level: 2 })], 1).level === 2);
check('rarityLevel defaults to 1 and a given one is kept', best([mon(1)], 1).rarityLevel === 1 && best([mon(2, { rarityLevel: 4 })], 2).rarityLevel === 4);
check('missing genes (the player context has none) does not break the ranking', best([{ gameId: 1, tier: 1, shiny: false, exp: 1, level: 1 }, { gameId: 1, tier: 2, shiny: false, exp: 0, level: 2 }], 1).level === 2);
check('the input list is not reordered', (() => { const list = [mon(1, { tier: 1 }), mon(1, { tier: 4 })]; aggregate(list); return list[0].tier === 1; })());
check('nothing / not a list gives an empty list', aggregate([]).length === 0 && aggregate(undefined).length === 0 && aggregate(null).length === 0 && aggregate('x').length === 0);

// ---- TEST: the game's own builder is used when it works, the local rule otherwise
{
  const own = [mon(9)];
  const gameBuilt = [{ gameId: 3, count: 2, best: { rarityLevel: 2, tier: 1, shiny: false, hundo: false, level: 1 } }];
  check('the game\'s builder is used when it returns valid entries', owned({ ownedMonsters: () => gameBuilt }, own) === gameBuilt);
  check('a throwing builder falls back to the local rule', owned({ ownedMonsters: () => { throw new Error('boom'); } }, own)[0]?.gameId === 9);
  check('a builder that returns the wrong shape falls back', owned({ ownedMonsters: () => [{ id: 1 }] }, own)[0]?.gameId === 9 && owned({ ownedMonsters: () => 'x' }, own)[0]?.gameId === 9);
  check('no builder (older or changed game) uses the local rule', owned({}, own)[0]?.gameId === 9 && owned(null, own)[0]?.gameId === 9);
}

// ---- WANTS / RULE: the live game
function splitTopLevel(text) {
  const parts = [];
  let depth = 0, current = '';
  for (const ch of text) {
    if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) depth--;
    if (ch === ',' && depth === 0) { parts.push(current); current = ''; } else current += ch;
  }
  if (current.trim()) parts.push(current);
  return parts;
}

/** The key names of the object literal that opens at `open` (a "{"), shorthand keys included. */
function objectKeys(text, open) {
  let depth = 0, i = open;
  for (; i < text.length; i++) {
    if ('([{'.includes(text[i])) depth++;
    else if (')]}'.includes(text[i]) && --depth === 0) break;
  }
  return splitTopLevel(text.slice(open + 1, i)).map((part) => /^\s*(\w+)/.exec(part)?.[1]).filter(Boolean);
}

try {
  const code = (await loadChunks()).join('\n');
  const at = code.indexOf('Unknown codex card source');
  if (at < 0) throw new Error('"Unknown codex card source" not found in the game chunks');

  // function eM(e){let{codex:t,ownedMonsters:r,...}=e, ... switch(e.source) ... "Unknown codex card source"
  const head = [...code.slice(Math.max(0, at - 6000), at).matchAll(/let\{((?:[\w$]+:[\w$]+,?)+)\}=[\w$]+/g)].pop();
  if (!head) throw new Error('the resolver\'s parameter list was not found before "Unknown codex card source"');
  const wanted = head[1].split(',').map((pair) => pair.split(':')[0]);

  const calls = Object.entries(callers).flatMap(([file, [source, pattern]]) => {
    const found = [...source.matchAll(pattern)].map((m) => ({
      file,
      line: source.slice(0, m.index).split('\n').length,
      keys: objectKeys(source, m.index + m[0].length - 1)
    }));
    if (!found.length) throw new Error(`no resolver call found in ${file}`);
    return found;
  });

  const drift = [];
  for (const call of calls) {
    for (const key of wanted) if (!call.keys.includes(key)) drift.push(`WANTS    the game's resolver reads "${key}"; ${call.file} line ${call.line} does not pass it (passes: ${call.keys.join(', ')})`);
  }

  // The minifier renames parameters from build to build, so match them by position.
  // The game's comparator for "best copy of a creature" vs the local fallback
  const game = /[\w$]+=\(([\w$]+),([\w$]+)\)=>(\+\(\2\.tier!==[\w$.]+\)-\+\(\1\.tier!==[\w$.]+\)\|\|\2\.tier-\1\.tier\|\|\2\.totalGenes-\1\.totalGenes\|\|\+\2\.shiny-\+\1\.shiny\|\|\2\.exp-\1\.exp)/.exec(code);
  const local = /const rank = \(a, b\) => \(([^;]+?)\);\n/.exec(block)?.[1].replace(/\s+/g, ' ');
  if (!game) drift.push('RULE     the game\'s "best copy" comparator was not found in its usual shape; compare it with rank() in aggregateCyclopediaOwnedMonsters (content/client.js)');
  else {
    const normGame = game[3].replace(/[\w$.]+?SEALED_5/g, 'S').replace(/([\w$]+)\./g, (_, name) => (name === game[2] ? 'b.' : 'a.'));
    const normLocal = (local ?? '').replace(/SEALED_TIER/g, 'S').replace(/ /g, '').replace(/\(\+/g, '+').replace(/\)\|\|/g, '||');
    const strip = (v) => v.replace(/[() ]/g, '');
    if (strip(normGame) !== strip(normLocal)) drift.push(`RULE     the game ranks copies as ${game[3]}; the local rank() is ${local}`);
  }

  console.log(`live: the game's resolver reads ${wanted.join(', ')}; ${calls.length} call(s) pass ${calls.map((c) => c.keys.length).join('/')} keys`);
  for (const d of drift) { console.log(d); problems++; }
} catch (error) {
  console.error(`FAILED: ${error.message}`);
  process.exit(2);
}

console.log(problems ? `\nDRIFT/FAIL: ${problems} problem(s).` : '\nOK: Codex owned-creature grouping works, and Cyclopedia passes everything the game\'s resolver reads.');
process.exit(problems ? 1 : 0);
