#!/usr/bin/env node
/**
 * Checks content/mod-registry.js (the only copy of the bundled mod lists): every listed mod has a file on disk
 * (logical `Official Mods/Board Analyzer.js` -> `mods/Official_Mods/Board_Analyzer.js`; database mods live in
 * `database/`), defaults and hidden entries are known mods, and every visible mod has a popup description in
 * both locales. Also guards toasts: every mod uses the shared stack in content/ba-shared.js
 * (window.BAToast.show), with a translated mod name. And guards translations: both locales have the same keys
 * and placeholders, every key the code names exists, and no key is unused. Texts kept in Portuguese
 * beside the English in database/*.js (items, combat labels, map rules) must be complete. Local only, no network.
 *
 * Usage:
 *   node tools/check-mod-lists.mjs
 *
 * Exit code: 0 ok, 1 problems.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { ROOT, listScripts } from './lib.mjs';

await import('../content/mod-registry.js');
const registry = globalThis.BestiaryModRegistry;
const lists = {
  database: registry.DATABASE_MODS,
  official: registry.OFFICIAL_MODS,
  super: registry.SUPER_MODS,
  ot: registry.OT_MODS
};
const problems = [];
// api.service methods kept for old community scripts; the injector answers them with an error
const API_ONLY_ACTIONS = new Set(['registerScript', 'toggleScript', 'removeScript']);

// the popup shows a description for every visible bundled mod; it comes only from the locale files
{
  const hidden = new Set(registry.HIDDEN_MODS);
  for (const loc of ['en-US', 'pt-BR']) {
    const descriptions = JSON.parse(readFileSync(join(ROOT, `assets/locales/${loc}.json`), 'utf8')).popup?.modDescriptions || {};
    for (const key of ['official', 'super', 'ot']) {
      for (const name of lists[key]) {
        if (hidden.has(name)) continue;
        const displayName = name.replace(/\.js$/, '').replaceAll('_', ' ');
        if (!descriptions[displayName]) problems.push(`assets/locales/${loc}.json popup.modDescriptions has no "${displayName}" (mod ${name})`);
      }
    }
  }
}

// every action the loader or a bundled mod sends from the page must be in injector.js PAGE_ACTIONS
{
  const read = (file) => readFileSync(join(ROOT, file), 'utf8');
  const allowed = new Set([...read('content/injector.js').match(/const PAGE_ACTIONS = new Set\(\[([\s\S]*?)\]\)/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]));
  const senders = ['content/client.js', 'content/local-mods.js', 'database', 'mods'].flatMap((p) => (p.endsWith('.js') ? [p] : listScripts(p)));
  for (const file of senders) {
    const code = read(file);
    const sent = [
      ...code.matchAll(/from:\s*'BESTIARY_CLIENT',[\s\S]{0,120}?message:\s*\{\s*action:\s*'(\w+)'/g),
      ...code.matchAll(/sendMessageToExtension\(\{\s*action:\s*'(\w+)'/g),
      ...code.matchAll(/requestExtension\('(\w+)'/g)
    ].map((m) => m[1]);
    for (const action of sent) {
      if (action !== 'gameLocalStorageResponse' && !allowed.has(action) && !API_ONLY_ACTIONS.has(action)) {
        problems.push(`${file} sends "${action}", which content/injector.js PAGE_ACTIONS refuses`);
      }
    }
  }
}

// every bundled mod that shows BAToast toasts must be in Mod Settings > Toasts (TOAST_SOURCES), or it can never be muted
{
  const settings = readFileSync(join(ROOT, 'mods/Super_Mods/Mod_Settings.js'), 'utf8');
  const block = settings.match(/const TOAST_SOURCES = \[([\s\S]*?)\n\];/)?.[1] || '';
  const listed = new Set([...block.matchAll(/'([^']+\.js)'\]/g)].map((m) => m[1]));
  const logical = (file) => file.replace(/^mods\//, '').replace(/_Mods\//, ' Mods/').replaceAll('_', ' ');
  const users = new Set();
  for (const file of listScripts('mods')) {
    if (file.endsWith('Mod_Settings.js') || !/BAToast/.test(readFileSync(join(ROOT, file), 'utf8'))) continue;
    users.add(logical(file));
    if (!listed.has(logical(file))) problems.push(`${file} shows BAToast toasts but "${logical(file)}" is missing from TOAST_SOURCES in Mod_Settings.js`);
  }
  for (const name of listed) {
    if (!users.has(name)) problems.push(`TOAST_SOURCES lists "${name}", which no longer uses BAToast`);
  }
}

// every key in the Mod Settings search index (SETTINGS_SEARCH_INDEX) must exist in both locales, or its result shows blank
{
  const settings = readFileSync(join(ROOT, 'mods/Super_Mods/Mod_Settings.js'), 'utf8');
  const block = settings.match(/const SETTINGS_SEARCH_INDEX = \{([\s\S]*?)\n\};/)?.[1] || '';
  const keys = [...block.matchAll(/(?:SB \+ '(\w+)'|'(mods\.[\w.]+)')/g)].map((m) => (m[1] ? `mods.betterUI.${m[1]}` : m[2]));
  if (!keys.length) problems.push('Mod_Settings.js SETTINGS_SEARCH_INDEX not found or empty');
  for (const loc of ['en-US', 'pt-BR']) {
    const data = JSON.parse(readFileSync(join(ROOT, `assets/locales/${loc}.json`), 'utf8'));
    for (const key of keys) {
      if (typeof key.split('.').reduce((o, p) => o?.[p], data) !== 'string') problems.push(`SETTINGS_SEARCH_INDEX key "${key}" is missing from assets/locales/${loc}.json`);
    }
  }
}

// Mod Settings must clip text through window.BAClip (content/ba-shared.js): a hand-written ellipsis clip cuts off the first letter
{
  const settings = readFileSync(join(ROOT, 'mods/Super_Mods/Mod_Settings.js'), 'utf8').split('\n');
  settings.forEach((line, i) => {
    if (/text-overflow\s*:|\btruncate\b/.test(line) && !/^\s*\/\//.test(line)) {
      problems.push(`mods/Super_Mods/Mod_Settings.js:${i + 1} clips text by hand; use window.BAClip.css or the ba-clip class instead`);
    }
  });
}

// toasts go through the shared stack (content/ba-shared.js): no own container, no literal mod name,
// every mods.<ns>.modName key a file references exists in both locales, and both manifests ship ba-shared.js
{
  const locales = ['en-US', 'pt-BR'].map((loc) => [loc, JSON.parse(readFileSync(join(ROOT, `assets/locales/${loc}.json`), 'utf8'))]);
  for (const file of ['content', 'database', 'mods'].flatMap((d) => listScripts(d))) {
    if (file === 'content/ba-shared.js') continue;
    const src = readFileSync(join(ROOT, file), 'utf8');
    if (/toast-container['"`]/.test(src)) problems.push(`${file}: defines its own toast container - use window.BAToast.show({ mod, message })`);
    for (let i = src.indexOf('BAToast'); i !== -1; i = src.indexOf('BAToast', i + 7)) {
      if (/^BAToast\??\.show\(\{[^}]{0,200}?\bmod:\s*['"`]/.test(src.slice(i, i + 260))) {
        problems.push(`${file}: BAToast.show with a literal mod name - use t('mods.<ns>.modName')`);
        break;
      }
    }
    for (const [, ns] of src.matchAll(/mods\.(\w+)\.modName/g)) {
      for (const [loc, data] of locales) {
        if (typeof data.mods?.[ns]?.modName !== 'string') problems.push(`${file}: mods.${ns}.modName missing in ${loc}`);
      }
    }
  }
  for (const manifest of ['manifest.json', 'manifest_firefox.json']) {
    if (!readFileSync(join(ROOT, manifest), 'utf8').includes('"content/ba-shared.js"')) {
      problems.push(`${manifest}: content/ba-shared.js missing from web_accessible_resources`);
    }
  }
}

// translations: same keys and {placeholders} in both locales, no key used by the code but missing, no unused key
{
  const flat = (o, p = '', r = {}) => {
    for (const [k, v] of Object.entries(o)) {
      if (v && typeof v === 'object') flat(v, `${p}${k}.`, r);
      else r[p + k] = v;
    }
    return r;
  };
  const [en, pt] = ['en-US', 'pt-BR'].map((loc) => flat(JSON.parse(readFileSync(join(ROOT, `assets/locales/${loc}.json`), 'utf8'))));
  // Portuguese needs a second plural ending here ("será" / "serão"); Autoseller.js fills it in
  const EXTRA_PLACEHOLDERS = { 'mods.autoseller.summaryCreatures': ['{plural2}'] };
  const placeholders = (s) => [...new Set(String(s).match(/\{\w+\}/g))].sort();
  for (const key of Object.keys(en)) {
    if (!(key in pt)) {
      problems.push(`assets/locales/pt-BR.json has no "${key}"`);
      continue;
    }
    const want = [...placeholders(en[key]), ...(EXTRA_PLACEHOLDERS[key] || [])].sort().join(' ');
    const have = placeholders(pt[key]).join(' ');
    if (want !== have) problems.push(`"${key}" placeholders differ: en-US [${placeholders(en[key]).join(' ')}], pt-BR [${have}]`);
  }
  for (const key of Object.keys(pt)) if (!(key in en)) problems.push(`assets/locales/en-US.json has no "${key}"`);

  const files = ['background.js', 'popup/popup.html', ...['content', 'database', 'mods', 'popup'].flatMap((d) => listScripts(d))];
  const sources = files.map((file) => [file, readFileSync(join(ROOT, file), 'utf8')]);
  const code = sources.map(([, src]) => src).join('\n');
  const keys = Object.keys(en);
  const named = new Set();
  // Keys built at run time: `mods.x.${key}`, 'mods.x.' + key, or a prefix kept in a variable (hp + 'title', i18nPrefix).
  const prefixes = new Set();
  const NS = '(?:mods|common|controls|popup|messages|form)';
  for (const [file, src] of sources) {
    for (const m of src.matchAll(new RegExp(`(['"\`])(${NS}\\.[\\w.-]*)(\\1|\\$\\{)`, 'g'))) {
      const [, quote, key, end] = m;
      if (key in en) named.add(key);
      if (key in en && end === quote) continue;
      if (/^popup\.(css|js|html)$/.test(key)) continue;
      if (keys.some((k) => k.startsWith(key))) prefixes.add(key);
      else if (quote !== '`') problems.push(`${file}:${src.slice(0, m.index).split('\n').length} uses "${key}", which is not in the locale files`);
    }
  }
  // The Cyclopedia reads its texts with ui('key') and ui(`prefix.${...}`): mods.cyclopedia.<key>
  const cyclopedia = sources.find(([file]) => file.endsWith('/Cyclopedia.js'))[1];
  for (const m of cyclopedia.matchAll(/\bui\(([^()]*?\? )?'([\w.]+)'(?: : '([\w.]+)')?/g)) {
    for (const key of [m[2], m[3]].filter(Boolean).map((k) => `mods.cyclopedia.${k}`)) {
      if (key in en) named.add(key);
      else problems.push(`Cyclopedia.js uses "${key}", which is not in the locale files`);
    }
  }
  for (const [, prefix] of cyclopedia.matchAll(/\bui\(`([\w.]+)\$\{/g)) {
    if (!keys.some((k) => k.startsWith(`mods.cyclopedia.${prefix}`))) problems.push(`Cyclopedia.js builds a key from "mods.cyclopedia.${prefix}", which is not in the locale files`);
  }
  // checked above (popup.modDescriptions); kept for the next event competition (tblLeague)
  const UNUSED_OK = ['popup.modDescriptions.', 'mods.betterUI.tblLeague'];
  // A built key counts as used when the part after the prefix is a word in the code, whole or after a `head_${...}` piece.
  const words = new Set(code.match(/[\w$-]+/g));
  const lower = new Set([...words].map((w) => w.toLowerCase()));
  const heads = [...new Set([...code.matchAll(/['"`](\w{3,})\$\{/g)].map((m) => m[1]))];
  const isWord = (part, anyCase) => words.has(part) || (anyCase && lower.has(part.toLowerCase()))
    || heads.some((h) => part.startsWith(h) && part.length > h.length && lower.has(part.slice(h.length).toLowerCase()));
  for (const key of keys) {
    if (named.has(key) || UNUSED_OK.some((p) => key.startsWith(p))) continue;
    const built = [...prefixes].some((p) => key.startsWith(p) && key.slice(p.length).split('.').every((part) => isWord(part, !p.endsWith('.'))));
    if (!built) problems.push(`"${key}" is in the locale files but no code uses it: remove it from both`);
  }
}

// data files with Portuguese beside the English (items, combat labels, map rules): every English text has its Portuguese
{
  // The databases are browser scripts: run them with only the globals they need
  const load = (file) => {
    const sandbox = { console: { log() {}, warn() {}, error() {}, info() {}, debug() {} }, setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {}, addEventListener() {}, document: { addEventListener() {}, querySelectorAll: () => [] }, BAWait: { gameState() {} } };
    sandbox.window = sandbox.self = sandbox.globalThis = sandbox;
    vm.runInNewContext(`${readFileSync(join(ROOT, 'database', file), 'utf8')}
;globalThis.__tables = {
      combat: typeof CREATURE_COMBAT_DATA === 'undefined' ? null : CREATURE_COMBAT_DATA,
      getGazerSources: typeof getGazerSources === 'undefined' ? null : getGazerSources,
      describe: typeof describeCreatureCombatSections === 'undefined' ? null : describeCreatureCombatSections,
      describeSummon: typeof describeSummonOwnerRows === 'undefined' ? null : describeSummonOwnerRows,
      labelsPt: typeof COMBAT_LABELS_PT === 'undefined' ? null : COMBAT_LABELS_PT,
      notes: typeof ROOM_SCRIPT_NOTES === 'undefined' ? null : ROOM_SCRIPT_NOTES,
      notesPt: typeof ROOM_SCRIPT_NOTES_PT === 'undefined' ? null : ROOM_SCRIPT_NOTES_PT,
      king: typeof KING_ROOM_NOTE === 'undefined' ? null : [KING_ROOM_NOTE, KING_ROOM_NOTE_PT],
      abilityNotes: typeof CREATURE_ABILITY_NOTES === 'undefined' ? null : CREATURE_ABILITY_NOTES,
      abilityNotesPt: typeof CREATURE_ABILITY_NOTES_PT === 'undefined' ? null : CREATURE_ABILITY_NOTES_PT
    };`, sandbox);
    return sandbox;
  };
  const sameShape = (where, english, portuguese) => {
    if (!portuguese) return problems.push(`${where}: no Portuguese text`);
    const shape = (text) => [text.split('\n').length, ...(text.match(/\d+/g) || [])].join(' ');
    if (shape(english) !== shape(portuguese)) problems.push(`${where}: line count or numbers differ between English and Portuguese`);
  };
  const compareNotes = (name, english, portuguese) => {
    for (const [key, text] of Object.entries(english)) sameShape(`${name}.${key}`, text, portuguese[key]);
    for (const key of Object.keys(portuguese)) if (!(key in english)) problems.push(`${name}_PT.${key} has no English text`);
  };

  const inventory = load('inventory-database.js').inventoryDatabase;
  const toKey = (text) => text.replace(inventory.textSlot, '#');
  const creatures = load('creature-database.js');
  const itemTexts = [
    ...Object.keys(inventory.categories), ...Object.keys(inventory.storeTabs), ...Object.keys(inventory.variants),
    ...['', 'albino gazer'].flatMap((name) => inventory.splitSources(creatures.__tables.getGazerSources(name))),
    ...Object.values(inventory.tooltips).flatMap((tip) => [
      tip.displayName, tip.note, ...(tip.text || '').split('\n\n'), ...inventory.splitSources(tip.obtain),
      ...(tip.rewards || []).map((reward) => reward.name || reward.creature)
    ])
  ].filter(Boolean);
  const itemKeys = new Set(itemTexts.map(toKey));
  for (const key of Object.keys(inventory.textPt)) if (!itemKeys.has(key)) problems.push(`inventory-database.js: no English text uses the Portuguese of ${JSON.stringify(key)}`);
  const slots = (text) => (text.match(/#/g) || []).length;
  for (const key of itemKeys) {
    const portuguese = inventory.textPt[key];
    if (!portuguese) problems.push(`inventory-database.js: no Portuguese for ${JSON.stringify(key)}`);
    else if (slots(key) !== slots(portuguese)) problems.push(`inventory-database.js: "#" count differs for ${JSON.stringify(key)}`);
  }

  const { combat, describe, describeSummon, labelsPt } = creatures.__tables;
  const labels = new Set();
  const addLabels = (rows) => rows?.forEach(({ label }) => labels.add(label.replace(/ scaling$/, '')));
  for (const [id, data] of Object.entries(combat)) {
    for (const [, rows] of describe(id, String, true, { ap: 50, ad: 50 }) || []) addLabels(rows);
    (data.s || []).forEach((summon) => addLabels(describeSummon(id, summon, String)));
  }
  for (const label of labels) if (!(label in labelsPt)) problems.push(`creature-database.js: COMBAT_LABELS_PT has no "${label}"`);

  const { notes, notesPt, king } = load('maps-database.js').__tables;
  compareNotes('ROOM_SCRIPT_NOTES', notes, notesPt);
  sameShape('KING_ROOM_NOTE', ...king);
  compareNotes('CREATURE_ABILITY_NOTES', creatures.__tables.abilityNotes, creatures.__tables.abilityNotesPt);
}

// every listed mod needs a file
const FOLDERS = { official: 'Official_Mods', super: 'Super_Mods', ot: 'OT_Mods' };
const onDisk = (name) => name.replaceAll(' ', '_');
for (const name of lists.database) {
  if (!existsSync(join(ROOT, 'database', name))) problems.push(`database/${name} is listed in mod-registry.js but missing on disk`);
}
for (const [key, folder] of Object.entries(FOLDERS)) {
  for (const name of lists[key]) {
    if (!existsSync(join(ROOT, 'mods', folder, onDisk(name)))) {
      problems.push(`mods/${folder}/${onDisk(name)} (${name}) is listed in mod-registry.js but missing on disk`);
    }
  }
}
// defaults and hidden entries must be known mods
const known = new Set(registry.getAllMods());
for (const entry of registry.DEFAULT_ENABLED_MODS) {
  if (!known.has(entry)) problems.push(`DEFAULT_ENABLED_MODS has "${entry}", which is not in any mod list`);
}
const fileNames = new Set(registry.getAllMods().map((path) => path.split('/').pop()));
for (const entry of registry.HIDDEN_MODS) {
  if (!fileNames.has(entry)) problems.push(`HIDDEN_MODS has "${entry}", which is not in any mod list`);
}

if (problems.length) {
  console.log(problems.join('\n'));
  console.log(`FAIL: ${problems.length} mod list, toast or translation problem(s). Fix the file named above.`);
  process.exit(1);
}
console.log(`OK: ${registry.getAllMods().length} listed mods have files, known defaults and popup descriptions; toasts use content/ba-shared.js; translations match.`);
