#!/usr/bin/env node
/**
 * Read-only drift check of database/inventory-database.js against the live game chunks.
 *
 * The tooltip text, display names and `obtain` sources are JSX inside the game's minified bundle (no
 * data table to read), so inventory-database.js stays hand-written. Two things ARE plain data in the
 * chunks, and this tool compares them:
 *
 *   NEW      item key in the game's item icon map with no entry in inventoryTooltips
 *   ICON     the entry's `icon` differs from the sprite id / image path the game draws for that key
 *   PRICE    gold price in the game's store price table differs from the `Store (N gold)` in `obtain`
 *   NOPRICE  priced in the game, but the entry's `obtain` has no `Store (N gold)`
 *   COINS    Beast Coin price of the stamina potion differs from `PRICE` in window.BAStore (content/ba-shared.js), the
 *            price players confirm in Mod Settings > Store
 *   UNMATCHED (--verbose only, never fails) store price key with no same-named inventoryTooltips entry;
 *             the database names several store items differently (dragonPlant, hygenie, ...)
 *
 * Usage:
 *   node tools/check-inventory-items.mjs             exit 1 on NEW / PRICE / NOPRICE / COINS, 0 on OK
 *   node tools/check-inventory-items.mjs --verbose   also list UNMATCHED
 *
 * Network and parsing failures exit 2, never "OK". Edit inventory-database.js by hand from the report.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, loadChunks, objectEnd } from './lib.mjs';
import { recordRun } from './tool-runs.mjs';

const DB_PATH = join(ROOT, 'database', 'inventory-database.js');

/** Item keys of the `{diceManipulator1:()=>jsx,...}` icon map. */
export function extractItemKeys(chunks) {
  const src = chunks.find((c) => c.includes('{diceManipulator1:()=>'));
  if (!src) throw new Error('item icon map not found in the downloaded chunks');
  const start = src.indexOf('{diceManipulator1:()=>');
  const body = src.slice(start, objectEnd(src, start));
  // top-level `key:()=>` only; nested jsx objects never contain `:()=>`
  const keys = [...body.matchAll(/[{,]([A-Za-z0-9_]+):\(\)=>/g)].map((m) => m[1]);
  if (keys.length < 30) throw new Error(`only ${keys.length} item keys found`);
  return keys;
}

/**
 * Icon the game draws per item key: `sprite://<id>` for sprite items (`spriteId:x.y.name`, resolved through
 * the game's `{...,d20:35909,surpriseCube:23488,...}` sprite table) or the literal `<img src>` path.
 * Entries in any other shape (dynamic or custom components) are skipped, not reported.
 */
export function extractIcons(chunks) {
  const src = chunks.find((c) => c.includes('{diceManipulator1:()=>'));
  if (!src) throw new Error('item icon map not found in the downloaded chunks');
  const start = src.indexOf('{diceManipulator1:()=>');
  const body = src.slice(start, objectEnd(src, start));
  const table = chunks.find((c) => /[,{]surpriseCube:\d+/.test(c) && /[,{]d20:\d+/.test(c));
  if (!table) throw new Error('sprite id table not found in the downloaded chunks');
  const icons = {};
  const entries = body.split(/(?<=\)),(?=[A-Za-z0-9_]+:\(\)=>)/);
  for (const entry of entries) {
    const key = /^[{]?([A-Za-z0-9_]+):\(\)=>/.exec(entry)?.[1];
    if (!key) continue;
    const sprite = /spriteId:\w+\.\w+\.(\w+)/.exec(entry)?.[1];
    if (sprite) {
      const id = new RegExp(`[,{]${sprite}:(\\d+)`).exec(table)?.[1];
      if (id) icons[key] = `sprite://${id}`;
      continue;
    }
    const path = /"img",\{src:"([^"]+)"/.exec(entry)?.[1];
    if (path) icons[key] = path;
  }
  if (Object.keys(icons).length < 20) throw new Error(`only ${Object.keys(icons).length} item icons found`);
  return icons;
}

/** ICON  database icon differs from the one the game draws for that item key. */
export function diffIcons(gameIcons, db) {
  const { tooltips, itemKeyAliases = {} } = db;
  const lines = [];
  for (const [k, icon] of Object.entries(gameIcons)) {
    const entry = tooltips[k] || tooltips[itemKeyAliases[k]];
    if (entry && entry.icon !== icon) lines.push(`ICON     ${k}: ${entry.icon} -> ${icon}`);
  }
  return lines;
}

/** Gold prices of the `{monsterNickname:4e3,...}` store price table. */
export function extractPrices(chunks) {
  const src = chunks.find((c) => c.includes('{monsterNickname:'));
  if (!src) throw new Error('store price table not found in the downloaded chunks');
  const start = src.indexOf('{monsterNickname:');
  const body = src.slice(start, objectEnd(src, start));
  const prices = {};
  for (const m of body.matchAll(/([A-Za-z0-9_]+):([\d.]+(?:e\d+)?)(?=[,}])/g)) prices[m[1]] = Number(m[2]);
  if (Object.keys(prices).length < 10) throw new Error(`only ${Object.keys(prices).length} prices found`);
  return prices;
}

/** Compares the Beast Coin price of `{premium:300,...,stamina5:15,...}` with the one BAStore shows and pays. */
function checkStaminaCoinPrice(chunks) {
  let game = null;
  for (const c of chunks) game ??= /\{premium:[\d.e]+,[^{}]*?\bstamina5:([\d.e]+)/.exec(c)?.[1] ?? null;
  const ours = /window\.BAStore`[\s\S]*?const PRICE = (\d+);/.exec(readFileSync(join(ROOT, 'content/ba-shared.js'), 'utf8'))?.[1];
  if (game === null || !ours) throw new Error('stamina potion Beast Coin price not found (game chunks or BAStore)');
  return Number(game) === Number(ours) ? [] : [`COINS    stamina5: ${ours} -> ${Number(game)} Beast Coins (PRICE in content/ba-shared.js)`];
}

function loadDatabase() {
  globalThis.window = globalThis.window || {};
  const origLog = console.log;
  console.log = () => {}; // the database logs on load
  try {
    return createRequire(import.meta.url)(DB_PATH);
  } finally {
    console.log = origLog;
  }
}

function goldPrice(obtain) {
  const m = /Store \(([\d,]+) gold/.exec(obtain || '');
  return m ? Number(m[1].replace(/,/g, '')) : null;
}

export function diff(gameKeys, prices, db) {
  const { tooltips, itemKeyAliases = {} } = db;
  const lines = [];
  // the game's API key can differ from the database key (itemKeyAliases: game key -> database key)
  for (const k of gameKeys) if (!tooltips[k] && !tooltips[itemKeyAliases[k]]) lines.push(`NEW      ${k}`);
  for (const [k, price] of Object.entries(prices)) {
    if (!tooltips[k]) { lines.push(`UNMATCHED ${k} (${price} gold)`); continue; }
    const ours = goldPrice(tooltips[k].obtain);
    if (ours === null) lines.push(`NOPRICE  ${k}: game ${price} gold, obtain "${tooltips[k].obtain}"`);
    else if (ours !== price) lines.push(`PRICE    ${k}: ${ours} -> ${price} gold`);
  }
  return lines;
}

/** Lowercase letters and digits only, so quotes, dashes, whitespace and JSX string splits don't matter. */
const squash = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Every chunk squashed into one searchable string (JS escapes like \xf3 / ’ dropped first). */
export function buildGameText(chunks) {
  return squash(chunks.join('\n').replace(/\\(?:u[0-9a-f]{4}|x[0-9a-f]{2})/gi, ''));
}

/**
 * Text lines of an entry to look for. The display name is not searched: a name like "Rune" or "Gold"
 * appears all over the game, so finding it would make an entry look partly matched.
 */
function textSegments(entry) {
  return String(entry.text || '').split(/\n+/).filter((line) => squash(line).length >= 12);
}

const MAX_PIECES = 5; // JSX splits one sentence around inline spans and values; more pieces than this is a mismatch
const MIN_ANCHOR = 10; // at least one piece this long (squashed); short words alone match anywhere and prove nothing

/**
 * A line is present when it appears whole, or when it can be covered by a few consecutive runs of
 * words that each appear in the game text (`t("Restores")`, `n`, `"."`). Words without letters
 * (numbers, "%") are values the game fills in at runtime and end a run.
 */
function segmentPresent(gameText, seg) {
  if (gameText.includes(squash(seg))) return true;
  const words = seg.split(/\s+/).map((w) => (/[a-z]/i.test(w) ? squash(w) : '')).filter((w, i, a) => w || a[i - 1]);
  let pieces = 0;
  let anchored = false;
  for (let i = 0; i < words.length; ) {
    if (!words[i]) { i++; continue; }
    let j = i;
    let run = words[i];
    while (j + 1 < words.length && words[j + 1] && gameText.includes(run + words[j + 1])) run += words[++j];
    if (!gameText.includes(run) || ++pieces > MAX_PIECES) return false;
    anchored ||= run.length >= MIN_ANCHOR;
    i = j + 1;
  }
  return anchored;
}

/**
 * TEXT   entry whose name/text is only partly in the game: some lines still match, others no longer do
 * Entries with no segment found are counted as unverified (the game builds that tooltip from pieces
 * this check can't see), not reported as drift.
 */
export function checkText(gameText, tooltips) {
  const lines = [];
  const unverified = [];
  let verified = 0;
  for (const [k, entry] of Object.entries(tooltips)) {
    const segs = textSegments(entry);
    const missing = segs.filter((s) => !segmentPresent(gameText, s));
    if (missing.length === segs.length) unverified.push(k);
    else if (missing.length) lines.push(`TEXT     ${k}: not in game: ${missing.map((s) => JSON.stringify(s.slice(0, 60))).join(', ')}`);
    else verified++;
  }
  return { lines, unverified, verified };
}

async function main() {
  const verbose = process.argv.includes('--verbose');
  const chunks = await loadChunks();
  const gameKeys = extractItemKeys(chunks);
  const prices = extractPrices(chunks);
  const db = loadDatabase();
  const gameIcons = extractIcons(chunks);
  const lines = [...diff(gameKeys, prices, db), ...diffIcons(gameIcons, db), ...checkStaminaCoinPrice(chunks)];
  const text = checkText(buildGameText(chunks), db.tooltips);
  const failing = [...lines.filter((l) => !l.startsWith('UNMATCHED')), ...text.lines];
  const shown = verbose ? [...lines, ...text.lines] : failing;
  if (shown.length) console.log(shown.join('\n'));
  if (verbose) console.log(`unverified text (${text.unverified.length}): ${text.unverified.join(' ')}`);
  await recordRun('inventoryItems', failing.length ? 'drift' : 'ok');
  if (failing.length) { process.exitCode = 1; return; }
  console.log(`OK: ${gameKeys.length} item keys, ${Object.keys(gameIcons).length} icons and ${Object.keys(prices).length} prices checked; `
    + `text matches the game for ${text.verified} entries, ${text.unverified.length} unverified (--verbose lists them).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => { console.error(String(err?.message || err)); process.exit(2); });
}
