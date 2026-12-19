#!/usr/bin/env node
/**
 * Offline test of the SuperMod Remote engine (window.SuperModRemote in content/client.js, admin-only phone remote).
 * Runs the real engine block against an in-memory Firebase mock (auth, REST, ETag, server-sent events, Web Locks):
 *
 *   T1  connect, presence, state publish; a command runs once, a replayed nonce does not, the command is removed
 *   T2  stop + start back to back (Take over / new device name) leaves exactly one open stream
 *   T3  a command the phone writes between the PC's read and delete survives (412) and runs too
 *   T4  device names starting with "__" are refused (the page writes remote/__clock)
 *   T5  a 401 clears the token, reconnects with one stream and lands in the Error Log
 *   T6  a stream connect that never answers is aborted by the idle timer and retried
 *   T7  Disconnect keeps the sign-in and stays off after a reload; Connect resumes; Sign out forgets it
 *   T8  sign-in errors in plain words; empty email/password refused before anything is sent
 *   T9  getIdToken (used by chat moderation): null when signed out, a token while connected and while disconnected
 *
 * Usage:
 *   node tools/check-remote.mjs [path/to/client.js]
 *
 * Exit code: 0 all pass, 1 a case failed, 2 the engine could not be loaded.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.mjs';

const FILE = process.argv[2] || join(ROOT, 'content', 'client.js');
const HEAD = 'window.SuperModRemote = window.SuperModRemote || (() => {';
let engineSrc;
try {
  const src = readFileSync(FILE, 'utf8');
  const start = src.indexOf(HEAD);
  if (start === -1) throw new Error('engine block not found (' + HEAD + ')');
  engineSrc = src.slice(start, src.indexOf('})();', start) + 5);
  // Short idle timeout so T6 runs in a second instead of 90.
  if (!/const RC_STREAM_IDLE_MS = [^;]+;/.test(engineSrc)) throw new Error('RC_STREAM_IDLE_MS not found');
  engineSrc = engineSrc.replace(/const RC_STREAM_IDLE_MS = [^;]+;/, 'const RC_STREAM_IDLE_MS = 600;');
  new Function(engineSrc); // syntax check
} catch (error) {
  console.error('Could not load the remote engine: ' + error.message);
  process.exit(2);
}

const DB = 'https://vip-list-messages-default-rtdb.europe-west1.firebasedatabase.app';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let failures = 0;
const check = (name, ok, extra = '') => { if (!ok) failures++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra && !ok ? ' :: ' + extra : '')); };
const waitFor = async (cond, ms = 3000) => { const t = Date.now(); while (Date.now() - t < ms) { if (cond()) return true; await sleep(20); } return !!cond(); };

function makeEnv() {
  const store = new Map();
  const tree = {};
  const streams = new Set();
  const log = { del412: 0, opened: 0 };
  let hooks = {};
  const get = (parts) => parts.reduce((n, k) => (n && typeof n === 'object' ? n[k] : undefined), tree);
  const resolveSv = (v) => (v && typeof v === 'object'
    ? (v['.sv'] === 'timestamp' ? Date.now() : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolveSv(x)])))
    : v);
  const set = (parts, value) => {
    let n = tree;
    parts.slice(0, -1).forEach(k => { if (!n[k] || typeof n[k] !== 'object') n[k] = {}; n = n[k]; });
    const last = parts[parts.length - 1];
    if (value === null || value === undefined) delete n[last]; else n[last] = value;
  };
  const etagOf = (v) => { const s = JSON.stringify(v ?? null); return 'E' + s.length + ':' + Buffer.from(s).toString('base64').slice(-16); };
  const notify = (parts) => {
    const p = '/' + parts.join('/');
    streams.forEach(s => {
      if (s.closed || !(p.startsWith(s.path) || s.path.startsWith(p))) return;
      const rel = p.startsWith(s.path) ? (p.slice(s.path.length) || '/') : '/';
      const data = rel === '/' ? (get(s.path.split('/').filter(Boolean)) ?? null) : (get(parts) ?? null);
      try { s.c.enqueue(s.enc.encode('event: put\ndata: ' + JSON.stringify({ path: rel, data }) + '\n\n')); } catch (_) { /* closed */ }
    });
  };
  const fetchMock = async (url, opts = {}) => {
    const method = opts.method || 'GET';
    const headers = Object.fromEntries(Object.entries(opts.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    const parts = new URL(url).pathname.replace(/\.json$/, '').split('/').filter(Boolean);
    if (hooks.before) { const r = await hooks.before(method, parts, headers, opts, url); if (r) return r; }
    if (url.includes('securetoken') || url.includes('identitytoolkit')) {
      return new Response(JSON.stringify({ id_token: 'tok', idToken: 'tok', expires_in: '3600', expiresIn: '3600', refreshToken: 'r' }), { status: 200 });
    }
    if (headers.accept === 'text/event-stream') {
      log.opened++;
      const enc = new TextEncoder();
      let rec;
      const body = new ReadableStream({ start(c) {
        rec = { path: '/' + parts.join('/'), c, enc, closed: false };
        streams.add(rec);
        c.enqueue(enc.encode('event: put\ndata: ' + JSON.stringify({ path: '/', data: get(parts) ?? null }) + '\n\n'));
      } });
      // Firebase sends keep-alive events on an idle stream; without them the short test idle timeout would fire.
      const keepAlive = setInterval(() => { try { rec.c.enqueue(enc.encode('event: keep-alive\ndata: null\n\n')); } catch (_) { clearInterval(keepAlive); } }, 200);
      opts.signal?.addEventListener('abort', () => {
        clearInterval(keepAlive);
        rec.closed = true;
        try { rec.c.error(new DOMException('aborted', 'AbortError')); } catch (_) { /* closed */ }
      });
      return new Response(body, { status: 200 });
    }
    if (method === 'GET') {
      const v = get(parts) ?? null;
      return new Response(JSON.stringify(v), { status: 200, headers: headers['x-firebase-etag'] ? { ETag: etagOf(v) } : {} });
    }
    if (method === 'DELETE') {
      if (headers['if-match'] && headers['if-match'] !== etagOf(get(parts) ?? null)) { log.del412++; return new Response('{}', { status: 412 }); }
      set(parts, null); notify(parts);
      return new Response('null', { status: 200 });
    }
    if (method === 'PUT') {
      const v = resolveSv(JSON.parse(opts.body));
      set(parts, v); notify(parts);
      return new Response(JSON.stringify(v), { status: 200 });
    }
    return new Response('{}', { status: 400 });
  };
  const locks = new Map();
  const navigatorMock = { locks: { request(name, opts, cb) {
    return new Promise((resolve, reject) => {
      if (locks.get(name)) { opts.signal?.addEventListener('abort', () => reject(new DOMException('busy', 'AbortError'))); return; }
      locks.set(name, true);
      Promise.resolve(cb()).then(() => { locks.delete(name); resolve(); });
    });
  } } };
  const win = { addEventListener() {}, removeEventListener() {}, BestiaryLoaderErrorLog: { reports: [], report(s, m) { this.reports.push(m); } } };
  const ls = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  const quiet = { log() {}, warn() {}, error() {} };
  return {
    tree, log, win, store,
    openStreams: () => [...streams].filter(s => !s.closed).length,
    make: () => new Function('window', 'localStorage', 'navigator', 'fetch', 'console', 'sessionStorage', engineSrc + '\nreturn window.SuperModRemote;')(win, ls, navigatorMock, fetchMock, quiet, ls),
    sendCmd: (nonce) => fetchMock(DB + '/remote/main/command.json?auth=x', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cmd: 'setConfig', nonce, ts: Date.now(), args: JSON.stringify({ mod: 'demo', config: {} }) }) }),
    setHooks: h => { hooks = h; }
  };
}

async function scenario(body) {
  const env = makeEnv();
  const c = { applied: 0 };
  env.win.BARemoteMods = { demo: { title: 'Demo', signature: () => String(c.applied), getConfig: () => ({ n: c.applied }), getSchema: () => [],
    apply: () => { c.applied++; return { ok: true, msg: 'applied ' + c.applied }; } } };
  const api = env.make();
  try { await body(env, api, c); } catch (e) { check('scenario threw', false, e.stack); }
  await api.disconnect();
  await sleep(50);
}
const connect = async (api) => { await api.connect('main', 'a@b', 'pw', false); return waitFor(() => api.getStatus() === 'Connected'); };
const state = (env) => env.tree.remote?.main?.state;

await scenario(async (env, api, c) => {
  check('T1 connects', await connect(api), api.getStatus());
  check('T1 presence claimed', !!env.tree.remote?.main?.presence?.id);
  check('T1 state published', await waitFor(() => !!state(env)));
  await env.sendCmd('n1');
  check('T1 command applied once', await waitFor(() => c.applied === 1) && c.applied === 1, 'applied=' + c.applied);
  check('T1 command removed', await waitFor(() => !env.tree.remote.main.command));
  check('T1 result in state', await waitFor(() => state(env)?.result?.nonce === 'n1' && state(env).result.ok));
  await env.sendCmd('n1');
  await sleep(200);
  check('T1 replayed nonce ignored', c.applied === 1, 'applied=' + c.applied);
  check('T1 replayed command removed', await waitFor(() => !env.tree.remote.main.command));
});

await scenario(async (env, api) => {
  await connect(api);
  for (let i = 0; i < 4; i++) await api.connect('main', '', '', false);
  await waitFor(() => api.getStatus() === 'Connected');
  await sleep(1500); // let a stale loop come back from its backoff
  check('T2 one open stream after 4 quick reconnects', env.openStreams() === 1, 'open=' + env.openStreams());
});

await scenario(async (env, api, c) => {
  await connect(api);
  let injected = false;
  env.setHooks({ before: async (method, parts) => {
    if (method === 'DELETE' && parts.at(-1) === 'command' && !injected) { injected = true; await env.sendCmd('n-second'); }
  } });
  await env.sendCmd('n-first');
  check('T3 both commands applied', await waitFor(() => c.applied === 2), 'applied=' + c.applied);
  check('T3 stale DELETE refused (412)', env.log.del412 >= 1);
  check('T3 last result is the second command', await waitFor(() => state(env)?.result?.nonce === 'n-second'), state(env)?.result?.nonce);
  check('T3 command node empty at the end', await waitFor(() => !env.tree.remote.main.command));
});

await scenario(async (env, api) => {
  await api.connect('__clock', 'a@b', 'pw', false);
  check('T4 "__clock" refused', /letters, digits/.test(api.getStatus()) && !api.isRunning(), api.getStatus());
  await api.connect('ok_name-1', 'a@b', 'pw', false);
  check('T4 normal name accepted', api.isRunning());
});

await scenario(async (env, api) => {
  await connect(api);
  let denied = false;
  const openedBefore = env.log.opened;
  env.setHooks({ before: async (method, parts, headers) => {
    if (method === 'GET' && parts.at(-1) === 'command' && headers['x-firebase-etag'] && !denied) { denied = true; return new Response('{}', { status: 401 }); }
  } });
  await env.sendCmd('n-401');
  check('T5 reconnects after a 401', await waitFor(() => env.log.opened > openedBefore && api.getStatus() === 'Connected', 5000));
  check('T5 failure in the Error Log', env.win.BestiaryLoaderErrorLog.reports.some(m => /401/.test(m)), JSON.stringify(env.win.BestiaryLoaderErrorLog.reports));
  check('T5 one open stream', await waitFor(() => env.openStreams() === 1), 'open=' + env.openStreams());
});

await scenario(async (env, api) => {
  // The first stream connect hangs until aborted; the second answers normally.
  let hung = 0;
  env.setHooks({ before: (method, parts, headers, opts) => {
    if (headers.accept !== 'text/event-stream' || hung) return null;
    hung++;
    return new Promise((_, reject) => opts.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
  } });
  check('T6 hung connect is retried and connects', await connect(api) || await waitFor(() => api.getStatus() === 'Connected', 5000), api.getStatus());
  check('T6 one open stream', env.openStreams() === 1, 'open=' + env.openStreams());
});

await scenario(async (env, api) => {
  await connect(api);
  await api.disconnect();
  check('T7 Disconnect stops the remote', !api.isRunning() && api.getStatus() === 'Disconnected (still signed in)', api.getStatus());
  check('T7 Disconnect keeps the sign-in', api.isSignedIn());
  check('T7 Disconnect frees the device name', !env.tree.remote?.main);
  // A page reload: a fresh engine on the same storage must stay off.
  delete env.win.SuperModRemote; // the engine is a once-per-page singleton
  const reloaded = env.make();
  await sleep(300);
  check('T7 reload builds a fresh engine', reloaded !== api);
  check('T7 stays off after a reload', !reloaded.isRunning() && reloaded.isPaused() && reloaded.getStatus() === 'Disconnected (still signed in)', reloaded.getStatus());
  await reloaded.connect('main', '', '', false);
  check('T7 Connect without password resumes', await waitFor(() => reloaded.getStatus() === 'Connected') && !reloaded.isPaused(), reloaded.getStatus());
  const info = reloaded.getInfo();
  check('T7 getInfo lists the registered mods', info.connected && info.mods.includes('Demo'), JSON.stringify(info));
  await reloaded.signOut();
  check('T7 Sign out forgets the sign-in', !reloaded.isSignedIn() && !reloaded.isPaused());
});

await scenario(async (env, api) => {
  env.setHooks({ before: (method, parts, headers, opts, url) => (url.includes('identitytoolkit')
    ? new Response(JSON.stringify({ error: { message: 'INVALID_LOGIN_CREDENTIALS' } }), { status: 400 }) : null) });
  await api.connect('main', 'a@b', 'bad', false);
  check('T8 wrong password in plain words', /wrong email or password/.test(api.getStatus()) && !api.isRunning(), api.getStatus());
  await api.connect('main', '', '', false);
  check('T8 empty fields refused before sending', /enter the email and the password/.test(api.getStatus()), api.getStatus());
});

await scenario(async (env, api) => {
  check('T9 no token when signed out', await api.getIdToken() === null);
  await connect(api);
  check('T9 token while connected', await api.getIdToken() === 'tok');
  await api.disconnect();
  check('T9 token while disconnected', await api.getIdToken() === 'tok' && !api.isRunning());
  await api.signOut();
  check('T9 no token after Sign out', await api.getIdToken() === null);
});

console.log(failures ? failures + ' case(s) FAILED' : 'All remote engine cases pass');
process.exit(failures ? 1 : 0);
