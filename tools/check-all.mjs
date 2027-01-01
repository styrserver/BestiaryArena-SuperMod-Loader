#!/usr/bin/env node
/**
 * Runs every tools/check-*.mjs drift check against the live game, one after another, and prints one
 * summary. Read-only: it never passes --update. The tools with a row in database/tool-runs.js stamp it themselves.
 *
 * Usage:
 *   node tools/check-all.mjs
 *   node tools/check-all.mjs --skip check-a.mjs,check-b.mjs   leave these out (release.mjs already ran them)
 *
 * Exit code: 0 all OK, 1 at least one tool reported drift, 2 at least one tool failed to run
 * (network or parsing; 2 wins over 1). Each tool's own output is printed in full above the summary.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = dirname(fileURLToPath(import.meta.url));
// Every tools/check-*.mjs runs automatically (a new check needs no edit here). FIXES only supplies
// a hint; a check without an entry falls back to its own --update / output.
const FIXES = {
  'check-creature-combat.mjs': 'follow /check-game-update step "creature combat" (--update rewrites the snapshot)',
  'check-ability-scenes.mjs': 'node tools/check-ability-scenes.mjs --update (ABILITY_SCENE_DATA in creature-database.js)',
  'check-scene-data.mjs': 'fix the scene rows named in the output (database/creature-database.js); offline, no game needed',
  'check-inventory-items.mjs': 'edit database/inventory-database.js by hand (see /check-game-update)',
  'check-syntax.mjs': 'fix the file and line named in the output',
  'check-mod-lists.mjs': 'fix the file named in the output',
  'check-better-codex.mjs': 'find the new name in the game chunk, update Better_Codex.js and this tool, test in game',
  'check-database-names.mjs': 'fix the STALE/RENAMED list entries in database/',
  'check-room-scripts.mjs': 'review ROOM_SCRIPT_NOTES, then node tools/check-room-scripts.mjs --update',
  'check-outfits-mounts.mjs': 'node tools/check-outfits-mounts.mjs --update (Outfiter.js snapshot)',
  'check-game-pt.mjs': 'copy the game text into pt-BR.json (or INVENTORY_TEXT_PT), or add the key to DELIBERATE in the tool',
  'check-patch-notes.mjs': 'add/fix the top entry in docs/patch-notes.json so it matches the manifest version',
  'check-media-hashes.mjs': 'update FALLBACK in content/ba-shared.js; replace each HARDCODED url with window.BAAssets.url(name); add new names to FALLBACK; for PAGE put the new file name in rc-page/index.html, raise PAGE_VERSION and push that repo',
  'check-fast-simulation.mjs': 'update getNativeCombat()/createFastRunner() in Board_Analyzer.js, bump FAST_ENGINE_REVISION, re-run',
  'check-remote.mjs': 'fix window.SuperModRemote in content/client.js (offline test; the case name says what broke)',
  'check-sprite-src.mjs':'fix window.BASpriteSrc in content/client.js (offline test; the game still gives sprites a src, see docs/game_updates.md)',
  'check-codex-resolver.mjs': 'make the two catalog.resolver({...}) calls in Cyclopedia.js pass every key the game\'s resolver reads; keep rank() in step with the game (docs/game_updates.md)',
  'check-reward-screen.mjs': 'add the new field to KNOWN_REWARD_KEYS (Hunt_Analyzer.js), or the new card category to REWARD_CARD_TABLES / REWARD_CARD_ICONS, then re-run'
};
const skipAt = process.argv.indexOf('--skip');
const SKIP = new Set(skipAt > 0 ? (process.argv[skipAt + 1] ?? '').split(',') : []);
const TOOLS = readdirSync(DIR)
  .filter((f) => /^check-.+\.mjs$/.test(f) && f !== 'check-all.mjs' && !SKIP.has(f))
  .sort()
  .map((file) => ({ file, fix: FIXES[file] ?? 'read the tool output and the header of the tool' }));
const VERDICT = { 0: 'OK', 1: 'DRIFT', 2: 'FAILED' };

const results = TOOLS.map((tool) => {
  console.log(`\n=== ${tool.file}`);
  const run = spawnSync(process.execPath, [join(DIR, tool.file)], { stdio: 'inherit' });
  return { ...tool, code: run.status ?? 2 };
});

console.log('\n=== Summary');
for (const r of results) {
  console.log(`${(VERDICT[r.code] ?? 'FAILED').padEnd(7)} ${r.file}${r.code === 0 ? '' : `  -> ${r.fix}`}`);
}
process.exitCode = results.some((r) => r.code !== 0 && r.code !== 1) ? 2 : results.some((r) => r.code === 1) ? 1 : 0;
