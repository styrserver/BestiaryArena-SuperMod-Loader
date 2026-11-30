#!/usr/bin/env node
/**
 * Checks content/mod-registry.js (the only copy of the bundled mod lists): every listed mod has a file on disk
 * (logical `Official Mods/Board Analyzer.js` -> `mods/Official_Mods/Board_Analyzer.js`; database mods live in
 * `database/`), defaults and hidden entries are known mods, and every visible mod has a popup description in
 * both locales. Local only, no network.
 *
 * Usage:
 *   node tools/check-mod-lists.mjs
 *
 * Exit code: 0 ok, 1 problems.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listScripts } from './lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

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
  console.log(`FAIL: ${problems.length} mod list problem(s). Fix the file named above.`);
  process.exit(1);
}
console.log(`OK: ${registry.getAllMods().length} listed mods have files, known defaults and popup descriptions.`);
