#!/usr/bin/env node
/**
 * Offline test of window.SuperModRemote in content/client.js: the commands a paired phone may run and the admin
 * sign-in used by chat moderation. The connection (window.SuperModLink) is tested end to end by relay/e2e.mjs in
 * the phone page repo (styrserver/rc-page).
 *
 * Usage: node tools/check-remote.mjs [path/to/client.js]
 * Exit code: 0 all pass, 1 a case failed, 2 the block could not be loaded.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.mjs';

const HEAD = 'window.SuperModRemote = window.SuperModRemote || (() => {';
let source;
try {
  const src = readFileSync(process.argv[2] || join(ROOT, 'content', 'client.js'), 'utf8').replace(/\r\n/g, '\n');
  const start = src.indexOf(HEAD);
  if (start === -1) throw new Error('block not found (' + HEAD + ')');
  source = src.slice(start, src.indexOf('\n})();', start) + 6);
  new Function(source); // syntax check
} catch (error) {
  console.error('Could not load SuperModRemote: ' + error.message);
  process.exit(2);
}

let failures = 0;
const check = (name, ok, extra = '') => { if (!ok) failures++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' :: ' + extra)); };
const store = new Map();
const ls = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const win = {};
let answer = null; // (url, form) -> [status, body]
let requests = 0;
const fetchMock = async (url, opts) => { requests++; const [status, body] = answer(url, typeof opts.body === 'string' ? JSON.parse(opts.body) : Object.fromEntries(opts.body)); return new Response(JSON.stringify(body), { status }); };
const quiet = { log() {}, warn() {}, error() {} };
store.set('raidHunterRemoteDeviceId', 'main');
const api = new Function('window', 'localStorage', 'fetch', 'console', source + '\nreturn window.SuperModRemote;')(win, ls, fetchMock, quiet);

// ---- Commands ----
let applied = 0;
let nonce = 0;
api.registerMod('demo', { title: 'Demo', signature: () => String(applied), getConfig: () => ({ n: applied }), getSchema: () => [], apply: () => { applied++; return { ok: true, msg: 'applied' }; } });
const run = (cmd, args, extra = {}) => {
  api.link.run({ cmd, nonce: 'n' + (++nonce), ts: Date.now(), args: args === undefined ? undefined : JSON.stringify(args), ...extra });
  return api.link.state().result;
};
const before = api.link.signature();
check('setConfig runs once', run('setConfig', { mod: 'demo', config: {} }).ok && applied === 1);
check('signature changes with the state', api.link.signature() !== before);
run('setConfig', { mod: 'demo', config: {} }, { nonce: 'n1' });
check('replayed command ignored', applied === 1);
check('old command refused', !run('setConfig', { mod: 'demo', config: {} }, { ts: Date.now() - 6 * 60 * 1000 }).ok && applied === 1);
check('unknown command refused', !run('eval', {}).ok);
check('inherited names are not commands', (api.setCore({ commands: {} }), !run('constructor', {}).ok && !run('toString', {}).ok));
check('unknown mod refused', !run('setConfig', { mod: '__proto__', config: {} }).ok);
check('arguments that are not an object refused', !run('setConfig', [1]).ok && !run('getState', undefined, { args: '{' }).ok);
api.setCore({ signature: () => 'c', getState: () => ({ automation: true }), commands: { go: (args) => ({ ok: args.x === 1, msg: 'went' }), boom: () => { throw new Error('broken'); } } });
check('main mod command and state', run('go', { x: 1 }).ok && api.link.state().automation === true && api.link.state().coreActive === true);
check('a throwing command is reported, not fatal', /broken/.test(run('boom', {}).msg));
check('malformed command survives', (api.link.run(null), api.link.state().result.ok === false));
api.registerMod('bad', { title: 'Bad', signature: () => { throw new Error('x'); }, getConfig: () => { throw new Error('x'); }, apply: () => ({ ok: true }) });
check('a broken mod does not hide the others', /demo:/.test(api.link.signature()) && !!JSON.parse(api.link.state().configsJson).demo);
const renamed = api.renameSetup({ setupMethod: 'Auto', maps: { a: { setupMethod: 'Auto', rules: [{ setupMethod: 'Mine' }, { setupMethod: 'Auto' }] } }, name: 'Auto', n: null }, 'Auto', 'X');
check('setup names are renamed at every depth, nothing else', JSON.stringify(renamed) === '{"setupMethod":"X","maps":{"a":{"setupMethod":"X","rules":[{"setupMethod":"Mine"},{"setupMethod":"X"}]}},"name":"Auto","n":null}');
api.unregisterMod('bad');
api.unregisterMod('demo');
check('unregistered mod is gone', !win.BARemoteMods && !api.link.state().configsJson);

// ---- Running now ----
const active = new Set();
const enabled = new Set();
win.ModCoordination = { isModActive: (name) => active.has(name), isModEnabled: (name) => enabled.has(name) };
win.state = { board: { getSnapshot: () => ({ context: { selectedMap: { selectedRoom: { id: 'r1' } } } }) }, utils: { ROOM_NAME: { r1: 'Room One' } } };
check('nothing running', api.link.state().running === null);
const idleSignature = api.link.signature();
active.add('Better Boosted Maps');
check('running mod and its map', JSON.stringify(api.link.state().running) === '{"mod":"Boosted Maps","map":"Room One"}');
check('signature changes when a mod starts', api.link.signature() !== idleSignature);
active.add('Better Tasker');
win.betterTaskerState = { taskHuntingOngoing: false };
enabled.add('Better Tasker');
check('Tasker with a task but not hunting is not running', api.link.state().running.mod === 'Boosted Maps');
win.betterTaskerState.taskHuntingOngoing = true;
check('Tasker hunting is running', api.link.state().running.mod === 'Tasker');
enabled.delete('Better Tasker');
check('Tasker switched off is not running', api.link.state().running.mod === 'Boosted Maps');

// ---- Admin sign-in ----
const fails = async (promise) => promise.then(() => '', error => error.message);
check('leftovers of the old remote removed', !store.has('raidHunterRemoteDeviceId'));
check('no token and no request when signed out', await api.getIdToken() === null && requests === 0);
check('empty fields refused before sending', /enter the email/.test(await fails(api.signIn('', ''))) && requests === 0);
answer = () => [400, { error: { message: 'INVALID_LOGIN_CREDENTIALS' } }];
check('wrong password in plain words', /wrong email or password/.test(await fails(api.signIn('a@b', 'x'))) && !api.isSignedIn());
answer = (url, form) => (form.password === 'pw' && form.returnSecureToken === true ? [200, { idToken: 't1', expiresIn: '3600', refreshToken: 'r1' }] : [400, {}]);
await api.signIn('a@b', 'pw');
check('signed in, token without another request', await api.getIdToken() === 't1' && api.isSignedIn());
check('password not stored', ![...store.values()].includes('pw'));
answer = () => [200, { idToken: 't2', expiresIn: '1', refreshToken: 'r2' }];
await api.signIn('a@b', 'pw');
answer = () => [503, {}];
check('temporary failure keeps the sign-in', /503/.test(await fails(api.getIdToken())) && api.isSignedIn());
answer = (url, form) => (form.refresh_token === 'r2' ? [200, { id_token: 't3', expires_in: '1', refresh_token: 'r3' }] : [400, {}]);
check('expired token is refreshed', await api.getIdToken() === 't3' && store.get('raidHunterRemoteRefreshToken') === 'r3');
answer = () => [400, { error: { message: 'TOKEN_EXPIRED' } }];
check('dead sign-in is forgotten', !!await fails(api.getIdToken()) && !api.isSignedIn());
store.set('raidHunterRemoteRefreshToken', 'r');
api.signOut();
check('Sign out forgets the sign-in', !api.isSignedIn() && await api.getIdToken() === null);

// ---- Balances on the phone's Home tab ----
const wallet = (player) => { globalThis.state = { player: { getSnapshot: () => ({ context: player }) } }; return api.link.wallet(); };
const player = { gold: 5, coin: 4, dust: 3, shards: 2, flags: 2, extraStaminaPoints: 30, staminaWillBeFullAt: Date.now() + 10.5 * 60000, staminaExcessMs: 0, monsterContainerTierGold: 3,
  monsterContainerTierCoin: 2, monsters: [{}, {}], equips: [{}], inventory: { stamina1: 1, stamina5: 2, equipChest: 7 }, questLog: { task: { points: 9 } } };
const full = wallet(player);
check('balances', JSON.stringify(full) === JSON.stringify({ gold: 5, coin: 4, dust: 3, shards: 2, marks: 9, stamina: [259, 270], potions: 3, chests: 7, creatures: [2, 90], equips: [1, 90] }), JSON.stringify(full));
check('stamina above the cap, no premium', String(wallet({ ...player, flags: 0, extraStaminaPoints: 0, staminaWillBeFullAt: 0, staminaExcessMs: 5 * 60000 }).stamina) === '125,120');
check('player not loaded: no balances', wallet(undefined) === null && wallet({ ...player, loaded: false }) === null);
win.battleHelper = { isViewingForeignProfile: () => true };
check("someone else's profile: no balances", wallet(player) === null);

console.log(failures ? failures + ' case(s) FAILED' : 'All remote cases pass');
process.exit(failures ? 1 : 0);
