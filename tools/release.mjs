#!/usr/bin/env node
/**
 * One command from "changes are ready" to "submitted to GitHub, Chrome Web Store and Firefox AMO".
 * Full procedure and the reasons behind each step: docs/release.md.
 *
 *   node tools/release.mjs 5.2.12            bump both manifests, check, commit, push, watch the run
 *   node tools/release.mjs                    same, for a version you already bumped by hand
 *   node tools/release.mjs --dry-run          run every check, change and push nothing
 *   node tools/release.mjs --start-next       only open the next version locally (after a release)
 *
 *   node tools/release.mjs --link-tested      confirms relay/e2e.mjs passed, needed when the phone link changed
 *
 * Flags: --yes (no confirmation prompt), --full (also run tools/check-all.mjs: live-game drift checks,
 *        needs network), --no-watch (push and stop; do not wait for the workflow).
 *
 * What it does, in order (any failure stops it before anything is pushed):
 *   1. on main, not behind origin/main
 *   2. optional version bump in manifest.json + manifest_firefox.json
 *   3. checks: tools/check-syntax.mjs (every shipped script), check-mod-lists, check-scene-data,
 *      check-patch-notes, (--full: check-all), store zips build (tools/package.mjs)
 *   4. the version must differ from origin/main's, because a version change is what triggers the release
 *   5. `git gc` (local folder size only), then commit everything pending as "Release X.Y.Z", push to main
 *   6. watch the GitHub Actions run (needs `gh`, logged in) and print the result per store
 *   7. open the next patch version locally (manifests + an empty top patch-notes entry), not pushed:
 *      that is the in-progress version until the next release. Skipped when the run failed.
 *
 * The patch-notes entry is written by hand first (docs/patch-notes.json): it is player-facing copy.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { ROOT } from './lib.mjs';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const wanted = args.find((a) => /^\d+\.\d+\.\d+$/.test(a));
const DRY = flag('--dry-run');

const fail = (msg) => { console.error(`\nSTOP: ${msg}`); process.exit(1); };
const step = (msg) => console.log(`\n== ${msg}`);

function run(cmd, cmdArgs, { allowFail = false, inherit = false } = {}) {
  const r = spawnSync(cmd, cmdArgs, { cwd: ROOT, encoding: 'utf8', stdio: inherit ? 'inherit' : 'pipe' });
  if (r.status !== 0 && !allowFail) fail(`${cmd} ${cmdArgs.join(' ')} failed\n${r.stderr ?? ''}${r.stdout ?? ''}`);
  return { ok: r.status === 0, out: (r.stdout ?? '').trim() };
}
const git = (...a) => run('git', a, { allowFail: false }).out;
// A file as it is on origin/main. client.js is larger than spawnSync's default output limit may allow.
const gitFile = (file) => {
  const r = spawnSync('git', ['show', `origin/main:${file}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) fail(`could not read ${file} from origin/main`);
  return r.stdout;
};
const node = (script, ...a) => run(process.execPath, [join('tools', script), ...a], { allowFail: true, inherit: true }).ok;

const readManifest = (file) => JSON.parse(readFileSync(join(ROOT, file), 'utf8'));
const compare = (a, b) => {
  const x = a.split('.').map(Number); const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
};

/** Writes `version` into both manifests, keeping the rest of each file as it is. */
function setVersion(version) {
  for (const file of ['manifest.json', 'manifest_firefox.json']) {
    const p = join(ROOT, file);
    const text = readFileSync(p, 'utf8');
    if (!/"version": "\d+\.\d+\.\d+"/.test(text)) fail(`no "version" line found in ${file}`);
    writeFileSync(p, text.replace(/"version": "\d+\.\d+\.\d+"/, `"version": "${version}"`));
  }
}

/** Bumps both manifests to the next patch and opens an empty top patch-notes entry. Local only. */
function startNextVersion() {
  const current = readManifest('manifest.json').version;
  const [a, b, c] = current.split('.').map(Number);
  const next = `${a}.${b}.${c + 1}`;
  const notesPath = join(ROOT, 'docs', 'patch-notes.json');
  const notes = readFileSync(notesPath, 'utf8');
  if (notes.includes(`"version": "${next}"`)) fail(`patch-notes.json already has ${next}`);
  const top = JSON.parse(notes).notes[0];
  if (!top.changes.length) fail(`${top.version} is already open with no changes yet: add to it instead of opening another version`);
  setVersion(next);
  const open = /"notes": \[(\r?\n)/.exec(notes);
  if (!open) fail('could not find the "notes" array in patch-notes.json');
  const nl = open[1];
  const entry = ['    {', `      "version": "${next}",`, '      "changes": []', '    },', ''].join(nl);
  const at = open.index + open[0].length;
  writeFileSync(notesPath, notes.slice(0, at) + entry + notes.slice(at));
  console.log(`\nNext version ${next} opened locally (not pushed). Add each player-visible change to its patch-notes entry.`);
}
if (flag('--start-next')) { startNextVersion(); process.exit(0); }

// 1. git state
step('Git state');
if (git('rev-parse', '--abbrev-ref', 'HEAD') !== 'main') fail('not on branch main');
git('fetch', '--quiet', 'origin', 'main');
if (Number(git('rev-list', '--count', 'HEAD..origin/main')) > 0) fail('origin/main has commits you do not have: run git pull first');
const remoteVersion = JSON.parse(git('show', 'origin/main:manifest.json')).version;
console.log(`origin/main is at ${remoteVersion}`);

// 2. version bump
let version = readManifest('manifest.json').version;
if (wanted) {
  if (compare(wanted, remoteVersion) <= 0) fail(`${wanted} is not newer than ${remoteVersion} on origin/main`);
  if (DRY) console.log(`(dry run) would bump ${version} -> ${wanted}`);
  else {
    setVersion(wanted);
    console.log(`bumped ${version} -> ${wanted}`);
  }
  version = wanted;
}

// 3. checks
step('Checks');
if (!node('check-syntax.mjs', '--require-lint')) fail('fix the problem above: a broken shipped file breaks the extension for everyone (if ESLint is missing, install it with the command shown)');
for (const check of ['check-mod-lists.mjs', 'check-scene-data.mjs']) {
  if (!node(check)) fail(`fix the ${check} problems above`);
}
if (!DRY && wanted === undefined && compare(version, remoteVersion) === 0) fail(`version is still ${version} (same as origin/main): bump it, or run: node tools/release.mjs <new version>`);
if (!node('check-patch-notes.mjs', '--release')) fail(`add the ${version} entry to docs/patch-notes.json first (it is player-facing copy, write it by hand)`);
if (!node('check-remote.mjs')) fail('fix window.SuperModRemote in content/client.js');
// The end-to-end test needs wrangler and Chrome, so it is run by hand (docs/release.md).
const linkCode = (source) => {
  const text = source.replace(/\r\n/g, '\n');
  const from = text.indexOf('window.SuperModRemote = ');
  const to = text.indexOf('\n})();', text.indexOf('window.SuperModLink = '));
  if (from === -1 || to < from) fail('SuperModRemote / SuperModLink not found in content/client.js');
  return text.slice(from, to).trim();
};
if (!flag('--link-tested') && linkCode(readFileSync(join(ROOT, 'content', 'client.js'), 'utf8')) !== linkCode(gitFile('content/client.js'))) {
  fail('the phone link in content/client.js changed: run relay/e2e.mjs in rc-page (docs/release.md), then add --link-tested');
}
const DONE = ['check-syntax.mjs', 'check-mod-lists.mjs', 'check-scene-data.mjs', 'check-patch-notes.mjs', 'check-remote.mjs']; // run above
if (flag('--full') && !node('check-all.mjs', '--skip', DONE.join(','))) fail('check-all found drift or a failure: fix it (see /check-game-update), then re-run');
if (!node('package.mjs')) fail('store zips did not build');
rmSync(join(ROOT, 'dist'), { recursive: true, force: true }); // build check only: CI rebuilds the zips from the pushed commit

// 4. summary + confirmation
step('Ready');
const changed = git('status', '--porcelain');
console.log(`version ${version} (origin/main: ${remoteVersion})\n${changed || '(no uncommitted changes)'}`);
if (DRY) { console.log('\nDry run: nothing committed or pushed.'); process.exit(0); }
if (!flag('--yes')) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question(`\nCommit all of the above and push ${version} to main (publishes to both stores)? [y/N] `)).trim().toLowerCase();
  rl.close();
  if (answer !== 'y') fail('cancelled, nothing pushed');
}

// 5. commit + push
step('Cleanup');
// Packs the local repo so the project folder stays small. Never blocks a release.
if (!run('git', ['gc', '--quiet'], { allowFail: true }).ok) console.log('git gc failed: continuing');

step('Commit and push');
git('add', '-A');
if (git('status', '--porcelain')) git('commit', '-q', '-m', `Release ${version}`);
git('push', 'origin', 'main');
const sha = git('rev-parse', 'HEAD');
console.log(`pushed ${sha.slice(0, 7)}`);

// 6. watch the workflow
if (flag('--no-watch')) { startNextVersion(); process.exit(0); }
const GH_PATHS = ['gh', 'C:\\Program Files\\GitHub CLI\\gh.exe'];
const gh = GH_PATHS.find((p) => spawnSync(p, ['--version'], { stdio: 'ignore' }).status === 0);
if (!gh) { console.log('\n`gh` not found: follow the run at https://github.com/styrserver/BestiaryArena-SuperMod-Loader/actions'); startNextVersion(); process.exit(0); }

step('GitHub Actions (Chrome + Firefox)');
let runId = '';
for (let i = 0; i < 12 && !runId; i++) {
  runId = run(gh, ['run', 'list', '--workflow', 'release.yml', '--commit', sha, '--json', 'databaseId', '-q', '.[0].databaseId'], { allowFail: true }).out;
  if (!runId) await sleep(5000);
}
if (!runId) fail('the workflow did not start: check the Actions tab (a version change in manifest.json is what starts it)');
// `gh run watch` also exits non-zero when the connection drops, so only the run's own conclusion decides.
let result = null;
for (let unreachable = 0; result?.status !== 'completed';) {
  run(gh, ['run', 'watch', runId], { allowFail: true, inherit: true });
  const view = run(gh, ['run', 'view', runId, '--json', 'status,conclusion,jobs'], { allowFail: true });
  result = view.ok ? JSON.parse(view.out) : null;
  unreachable = view.ok ? 0 : unreachable + 1;
  if (unreachable === 10) fail(`pushed, but GitHub cannot be reached, so the result is unknown. Check: gh run view ${runId}   (if it succeeded: node tools/release.mjs --start-next)`);
  if (result?.status !== 'completed') {
    console.log('Lost the connection to the run, retrying...');
    await sleep(10000);
  }
}
for (const job of result.jobs) console.log(`${job.name}: ${job.conclusion}`);
if (result.conclusion !== 'success') fail(`the release run failed: gh run view ${runId} --log-failed   (one store can succeed while the other fails)`);
// A green run can still have uploaded nothing: the Firefox job is skipped when the workflow saw no release.
const firefox = result.jobs.find((job) => job.name === 'firefox')?.conclusion;
if (firefox !== 'success') fail(`the run uploaded nothing (firefox job: ${firefox || 'missing'}). To publish ${version}: gh workflow run release.yml -f publish=true`);
console.log(`\nSubmitted ${version}. Chrome now reviews it (pending until Google approves); AMO lists it as soon as it is approved.`);
startNextVersion();
