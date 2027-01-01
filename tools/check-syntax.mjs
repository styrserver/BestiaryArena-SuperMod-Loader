#!/usr/bin/env node
/**
 * Syntax check (`node --check`) of every script the extension ships plus the tools, then an undefined-name
 * check (ESLint `no-undef`). A syntax error breaks the extension for everyone; a call to a function that was
 * removed or renamed parses fine and only fails when it runs. release.mjs and the PR workflow both run this.
 * Local only, no network.
 *
 * The undefined-name check needs ESLint and the `globals` package. The repo has no package.json, so without
 * them it is skipped with a notice. To enable it:  npm install --no-save --no-package-lock eslint@10 globals
 *
 * Usage:
 *   node tools/check-syntax.mjs                 syntax, plus undefined names when ESLint is installed
 *   node tools/check-syntax.mjs --require-lint  fail when ESLint is not installed (used by the PR workflow and release.mjs)
 *
 * Exit code: 0 OK, 1 a syntax error or a new undefined name, 2 --require-lint without ESLint.
 */
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { basename, join } from 'node:path';
import { ROOT, listScripts, mapLimit } from './lib.mjs';

/** Names the loader or another script defines at run time, so any file may use them. */
const LOADER_GLOBALS = [
  'context', 'api', 'BestiaryModAPI', 'browserAPI', 'BestiaryExtensionUrl', 'BestiaryModRegistry',
  'addGuildCoins', 'getGuildCoins', 'deductGuildCoins', 'getTranslation', 'CSSAnimation'
];

/**
 * Undefined names that were already there when this check was added, all behind a `typeof` test or harmless at
 * run time. Remove an entry when you fix it; do not add one for new code.
 */
const KNOWN = {
  'mods/Official_Mods/Custom_Display.js': ['performanceOverlay'],
  'mods/Official_Mods/Turbo_Mode.js': ['state'],
  'mods/OT_Mods/Guilds.js': ['cyclopediaState', 'openCyclopediaModal'],
  'mods/OT_Mods/Quests.js': ['getCurrentPlayerName', 'getSealCompleted', 'modalRef', 'removeDefaultModalFooter'],
  'mods/OT_Mods/VIP_List.js': ['cyclopediaState', 'openCyclopediaModal'],
  'mods/Super_Mods/Autoseller.js': ['updateSegments'],
  'mods/Super_Mods/Dice_Roller.js': ['autorollCancel'],
  'mods/Super_Mods/Mod_Settings.js': ['BESTIARY_DEBUG']
};

const files = ['background.js', ...['assets', 'content', 'database', 'mods', 'popup', 'tools'].flatMap((d) => listScripts(d))];

/** `{ file, line, name }` for every new undefined name, or null when ESLint is not installed. */
function findUndefinedNames() {
  const require = createRequire(join(ROOT, 'tools', 'check-syntax.mjs'));
  let Linter;
  let globals;
  try {
    ({ Linter } = require('eslint'));
    globals = require('globals');
  } catch {
    return null;
  }
  const linter = new Linter();
  const env = {
    ...globals.browser, ...globals.node, ...globals.webextensions, ...globals.serviceworker,
    ...Object.fromEntries(LOADER_GLOBALS.map((name) => [name, 'readonly']))
  };
  const found = [];
  for (const file of files) {
    const code = readFileSync(join(ROOT, file), 'utf8');
    const isModule = /^(import|export) /m.test(code) || file === 'popup/popup.js';
    const messages = linter.verify(code, [{
      files: ['**/*.js', '**/*.mjs'],
      languageOptions: { ecmaVersion: 'latest', sourceType: isModule ? 'module' : 'script', globals: env },
      linterOptions: { reportUnusedDisableDirectives: 'off' },
      rules: { 'no-undef': 'error' }
    }], { filename: basename(file) });
    for (const message of messages) {
      const name = message.ruleId === 'no-undef' ? message.message.split("'")[1] : null;
      if (name && KNOWN[file]?.includes(name)) continue;
      found.push({ file, line: message.line, name: name ?? message.message });
    }
  }
  return found;
}


/**
 * Console hygiene (see .claude/CLAUDE.md "Logging goes through content/ba-logger.js"): no console re-wrapping,
 * no bespoke `...args` debug wrappers around console.*, no empty BESTIARY_DEBUG blocks. Pick a log level instead.
 */
function findLogHygieneIssues() {
  const rules = [
    [/console\.(log|warn|info|debug|error)\s*=[^=]/, 're-assigns a console method'],
    [/function\s+\w*[Dd]ebug\w*\s*\(\s*\.\.\.args\s*\)\s*\{[^}]*?if \(\s*!?\s*(?:window\.|globalThis\.)?(?:BESTIARY_DEBUG|[A-Z_]*DEBUG)\b[^}]*console\./, 'bespoke DEBUG-flag wrapper around console (pick a log level)'],
    [/if \([^)\r\n]*BESTIARY_DEBUG[^)\r\n]*\) \{\s*\}/, 'empty BESTIARY_DEBUG block']
  ];
  const found = [];
  for (const file of files) {
    if (!/^(content|mods|database)\//.test(file) || file === 'content/ba-logger.js') continue;
    const code = readFileSync(join(ROOT, file), 'utf8');
    for (const [re, what] of rules) {
      const m = re.exec(code);
      if (m) found.push({ file, line: code.slice(0, m.index).split('\n').length, what });
    }
  }
  return found;
}

// One process per file, a few at a time; half the cores keeps the computer usable
const parses = (f) => new Promise((resolve) => execFile(process.execPath, ['--check', f], { cwd: ROOT }, (error) => resolve(!error)));
const parsed = await mapLimit(files, Math.max(2, Math.min(8, availableParallelism() >> 1)), parses);
const broken = files.filter((_, i) => !parsed[i]);

if (broken.length) {
  console.log(`DRIFT: syntax errors in ${broken.length} file(s):`);
  broken.forEach((f) => console.log(`  - ${f}  (node --check ${f})`));
  process.exitCode = 1;
} else {
  console.log(`OK: ${files.length} scripts parse.`);
  const undefinedNames = findUndefinedNames();
  if (undefinedNames === null) {
    console.log('SKIPPED: undefined-name check (npm install --no-save --no-package-lock eslint@10 globals)');
    if (process.argv.includes('--require-lint')) process.exitCode = 2;
  } else if (undefinedNames.length) {
    console.log(`DRIFT: ${undefinedNames.length} use(s) of a name nothing defines:`);
    undefinedNames.forEach((u) => console.log(`  - ${u.file}:${u.line}  ${u.name}`));
    process.exitCode = 1;
  } else {
    console.log('OK: no new undefined names.');
  }
  const hygiene = findLogHygieneIssues();
  if (hygiene.length) {
    console.log(`DRIFT: ${hygiene.length} console hygiene issue(s):`);
    hygiene.forEach((h) => console.log(`  - ${h.file}:${h.line}  ${h.what}`));
    process.exitCode = 1;
  } else {
    console.log('OK: no console re-wrapping or bespoke debug wrappers.');
  }
}
