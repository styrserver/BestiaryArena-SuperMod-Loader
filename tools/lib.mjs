/**
 * Helpers shared by the tools/*.mjs scripts. Not a tool itself.
 *
 * fetchText / loadChunks: every drift check downloads the same game page and chunks. Each tool is its own
 * process (check-all.mjs spawns them), so the downloads are cached on disk for CACHE_TTL_MS: one
 * `check-all` run fetches each URL once. A stale copy would hide a game update, so the TTL is short;
 * set BA_TOOLS_NO_CACHE=1 to always fetch fresh.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ORIGIN = 'https://bestiaryarena.com';

const CACHE_TTL_MS = 2 * 60 * 1000;
const CACHE_DIR = join(tmpdir(), 'ba-tools-cache');

export async function fetchText(url) {
  const noCache = process.env.BA_TOOLS_NO_CACHE === '1';
  const file = join(CACHE_DIR, createHash('sha1').update(url).digest('hex'));
  if (!noCache) {
    try {
      if (Date.now() - statSync(file).mtimeMs < CACHE_TTL_MS) return readFileSync(file, 'utf8');
    } catch { /* not cached */ }
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  const text = await res.text();
  try {
    if (!existsSync(CACHE_DIR)) mkdirSync(CACHE_DIR, { recursive: true });
    writeFileSync(file, text);
  } catch { /* the cache is an optimisation only */ }
  return text;
}

/** Runs `fn` on every item, at most `limit` at a time. Results keep the order of `items`. */
export async function mapLimit(items, limit, fn) {
  const list = [...items];
  const results = new Array(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, async () => {
    while (next < list.length) {
      const i = next++;
      results[i] = await fn(list[i]);
    }
  }));
  return results;
}

const assets = new Map();
/**
 * A game image (`/assets/...`) as a Buffer, or null when the game does not have it. Only a 404 means that: any other error
 * throws, or an --update would delete good data. Each image is downloaded once per run.
 */
export function fetchAsset(path) {
  if (!assets.has(path)) {
    assets.set(path, fetch(ORIGIN + path).then(async (res) => {
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`${path} -> HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    }));
  }
  return assets.get(path);
}

/**
 * Source of the game's JS chunks. By default the chunks the home page references plus the ones in the
 * build manifest (lazily loaded ones included); `{ manifest: false }` keeps only the home page's.
 */
export async function loadChunks({ manifest = true } = {}) {
  const html = await fetchText(`${ORIGIN}/`);
  const paths = new Set(html.match(/\/_next\/static\/chunks\/[^"'\\\s]+?\.js/g) || []);
  if (manifest) {
    const buildId = /\/_next\/static\/([^/"]+)\/_buildManifest\.js/.exec(html)?.[1];
    if (!buildId) throw new Error('build id not found on the home page');
    const text = await fetchText(`${ORIGIN}/_next/static/${buildId}/_buildManifest.js`);
    for (const p of text.match(/static\/chunks\/[^"'\\\s]+?\.js/g) || []) paths.add('/_next/' + p);
  }
  if (paths.size === 0) throw new Error('no chunk URLs found');
  return Promise.all([...paths].map((p) => fetchText(ORIGIN + p)));
}

/**
 * Every creature of the game, read module by module: `{ entries, unlinkedSummons, moduleOf }` (see `analyzeChunks` in
 * content/ba-combat.js). Since the King of the Hill update each creature is its own webpack module, and minified variable
 * names repeat between modules, so the combat and scene parsers never read the chunks as one text. Throws when the
 * game's creature registry or name table cannot be found, so a layout change exits 2 instead of reporting invented drift.
 */
export function analyzeCreatures(chunks) {
  return createRequire(import.meta.url)('../content/ba-combat.js').analyzeChunks(chunks);
}

/** Creature names only: every chunk with a creature marker joined. Safe for name lists, never for constants. */
export function findCreatureNameSource(chunks) {
  const { isCreatureBundle } = createRequire(import.meta.url)('../content/ba-combat.js');
  const whole = chunks.find(isCreatureBundle);
  if (whole) return whole;
  const joined = chunks.filter((src) => src.includes('queryTags:') || src.includes('Rat:1,Minotaur:2')).join('\n');
  if (!isCreatureBundle(joined)) throw new Error('creature names not found in the downloaded chunks');
  return joined;
}

/** Repo-relative paths of every .js/.mjs file under `dir` (recursive). */
export function listScripts(dir, out = []) {
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(join(ROOT, rel)).isDirectory()) listScripts(rel, out);
    else if (/\.m?js$/.test(name)) out.push(rel);
  }
  return out;
}

/** The game's stylesheet text (every CSS file the home page links). */
export async function loadCss() {
  const html = await fetchText(`${ORIGIN}/`);
  const sheets = [...new Set(html.match(/\/_next\/static\/css\/[^"'\\\s]+?\.css/g) || [])];
  if (!sheets.length) throw new Error('no stylesheet found on the home page');
  return (await Promise.all(sheets.map((s) => fetchText(ORIGIN + s)))).join('\n');
}

/** Index just past the `}` closing the object literal that opens at `start`. */
export function objectEnd(src, start) {
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (c === '{' || c === '(' || c === '[') depth++;
    else if (c === '}' || c === ')' || c === ']') {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  throw new Error('unterminated object literal');
}

/** database/creature-database.js is a browser script: run it with stubs and return window.creatureDatabase. */
export function loadCreatureDatabase() {
  const g = { console: { log() {}, warn() {}, error() {} } };
  g.window = g; g.globalThis = g;
  g.document = { createElement() { return { style: {}, appendChild() {} }; }, head: { appendChild() {} }, body: null, styleSheets: [] };
  g.state = { utils: {} }; g.navigator = {}; g.setTimeout = () => 0; g.setInterval = () => 0; g.BestiaryLogger = { getLevel: () => 'silent' };
  const source = readFileSync(join(ROOT, 'database', 'creature-database.js'), 'utf8');
  new Function('window', 'globalThis', 'document', 'state', 'navigator', 'setTimeout', 'setInterval', 'console', source)(g, g, g.document, g.state, g.navigator, g.setTimeout, g.setInterval, g.console);
  return g.creatureDatabase;
}

/** database/maps-database.js is a browser script: give it the globals it reads and mute its logging. */
export function loadMapsDatabase() {
  globalThis.window = globalThis;
  globalThis.state = { utils: { ROOMS: [] } };
  const { log, warn } = console;
  console.log = console.warn = () => {};
  try {
    return createRequire(import.meta.url)(join(ROOT, 'database', 'maps-database.js'));
  } finally {
    Object.assign(console, { log, warn });
  }
}
