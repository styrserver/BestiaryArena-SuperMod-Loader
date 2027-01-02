/**
 * Speedrun timer: the only page script in the private window that the Speedrun tab of Challenges opens. content/injector.js
 * loads this file (after ba-shared.js) instead of the loader, so no mod can run there.
 *
 * The time runs from the click on Start of the first battle until the last map of the category (window.BASpeedrun) is won
 * or, in a category with a limit, until that time is up (the clock counts down there), or until the player ends it with the
 * exit button of a category that has one. Then the run is saved to Firebase under `challenges/speedrun/<category>`. The first battle also creates the guest
 * account, so every run needs a new one: an older guest is logged out first. The run is kept in localStorage: it survives
 * a reload and is gone when the private window closes.
 */
(function () {
  'use strict';
  if (window.__baSpeedrunLoaded) return;
  window.__baSpeedrunLoaded = true;

  const RUN_KEY = 'ba-speedrun-run';
  const PROFILE_KEY = 'ba-speedrun';
  const LOGOUT_KEY = 'ba-speedrun-logout';
  /** The game's own logout. It only ends the session of the browser profile that calls it, here the private one. */
  const LOGOUT_URL = 'https://api.bestiaryarena.com/logout';
  const { categories: CATEGORIES, score, compare, query } = window.BASpeedrun;
  const CATEGORY = (() => {
    // A finished run that is not saved yet comes first, whatever category was opened after it
    const stored = readJson(RUN_KEY);
    const id = (stored?.time != null && !stored.saved ? stored : readJson(PROFILE_KEY))?.category;
    return CATEGORIES.find((category) => category.id === id) || CATEGORIES[0];
  })();
  const LIMIT_MS = CATEGORY.limitMs || 0;
  /** Whether the most maps win, not the shortest time */
  const BY_MAPS = CATEGORY.mapScore > 0;
  const ROUTE = Object.keys(CATEGORY.maps);
  const LAST_MAP = ROUTE[ROUTE.length - 1];
  const RUNS_URL = 'https://vip-list-messages-default-rtdb.europe-west1.firebasedatabase.app/challenges/speedrun/';
  const TICK_MS = 200;
  /** The rules refuse a time more than 120 s longer than the age of the account: the longest wait for the account that counts. */
  const MAX_START_WAIT_MS = 110 * 1000;
  /** The rules refuse a time more than 30 s shorter than the age of the account, so a late save gets a longer time. */
  const SAVE_SLACK_MS = 25 * 1000;
  /** With a limit the rules refuse a run that arrives later than 30 s after its end: after this long it is lost. */
  const LIMIT_SAVE_MS = 2 * 60 * 1000;
  const MAX_RETRY_MS = 5 * 60 * 1000;
  /** How long the exit button waits for its second click */
  const EXIT_CONFIRM_MS = 4000;
  const PANEL_WIDTH = 268;
  const CSS = `
    #ba-speedrun { position: fixed; top: 8px; left: 8px; z-index: 150; pointer-events: none; width: ${PANEL_WIDTH}px; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.6); }
    #ba-speedrun .ba-sr-title { padding: 3px 6px 4px; text-align: center; }
    /* 12 rows; the current one is scrolled into view */
    #ba-speedrun .ba-sr-rows { position: relative; margin: 3px; max-height: 296px; overflow-y: auto; scrollbar-width: none; }
    #ba-speedrun .ba-sr-row { display: flex; align-items: center; gap: 5px; height: 24px; padding: 0 5px 0 2px; }
    #ba-speedrun .ba-sr-row:nth-child(even) { background: rgba(255, 255, 255, 0.04); }
    #ba-speedrun .ba-sr-row.ba-sr-current { background: rgba(70, 110, 190, 0.45); }
    #ba-speedrun .ba-sr-row img { width: 20px; height: 20px; flex: none; }
    #ba-speedrun .ba-sr-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #ba-speedrun .ba-sr-time { min-width: 58px; text-align: right; }
    #ba-speedrun .ba-sr-gold { color: rgb(248, 200, 16); }
    #ba-speedrun .ba-sr-clock { display: flex; justify-content: flex-end; padding: 5px 8px 3px; font-size: 32px; line-height: 1; letter-spacing: 0; }
    #ba-speedrun .ba-sr-clock span { width: 18px; text-align: center; }
    #ba-speedrun .ba-sr-clock span.ba-sr-colon { width: 10px; }
    #ba-speedrun .ba-sr-info { display: flex; justify-content: space-between; padding: 1px 8px 2px; }
    #ba-speedrun .ba-sr-status { white-space: pre-line; padding: 1px 8px 5px; text-align: center; }
    #ba-speedrun .ba-sr-status:empty, #ba-speedrun .ba-sr-exit[hidden] { display: none; }
    /* The panel lets clicks through to the game, the button does not */
    #ba-speedrun .ba-sr-exit { display: block; width: calc(100% - 12px); margin: 3px 6px 6px; padding: 4px 6px; pointer-events: auto; cursor: pointer; }
    /* Compact: no room beside the board, so only the clock and the current map stay */
    #ba-speedrun.ba-sr-compact .ba-sr-row:not(.ba-sr-current), #ba-speedrun.ba-sr-compact:not(.ba-sr-over) .ba-sr-title,
    #ba-speedrun.ba-sr-compact .ba-sr-info { display: none; }
    /* Compact result: no current map, so no map list; with a limit the clock is only zeros and the status has the time */
    #ba-speedrun.ba-sr-compact.ba-sr-over .ba-sr-rows, #ba-speedrun.ba-sr-compact.ba-sr-over.ba-sr-limit .ba-sr-clock { display: none; }
    #ba-speedrun.ba-sr-compact.ba-sr-over .ba-sr-clock { justify-content: center; }`;

  /** { category, createdAt, startedAt, guest, splits: { roomId: ms }, time, maps, score, saved, lost }; time is the split of the last map or the moment of the exit, null until the run is over */
  let run = null;
  /** When Start of the first battle was clicked, 0 before; the run itself begins once the game has created the guest. */
  let clickedAt = 0;
  let startButton = null;
  /** Whether the account this page started with was looked at */
  let firstSeen = false;
  let replacing = false;
  let needsNewGuest = false;
  let saving = false;
  let retryMs = 3000;
  let nextSaveAt = 0;
  let translations = null;
  let shownRow = -1;
  /** When the exit button was clicked once, 0 when it was not or too long ago */
  let exitAskedAt = 0;

  /** The player's best saved run: { time, splits }, and the fastest time ever for each map (segment), from the highscores. */
  let best = null;
  let bestSegments = {};

  function readJson(key) {
    try { return JSON.parse(localStorage.getItem(key) ?? sessionStorage.getItem(key)); } catch { return null; }
  }

  function storeRun() {
    try { localStorage.setItem(RUN_KEY, JSON.stringify(run)); } catch (error) { console.warn('[Speedrun] Could not store the run:', error); }
  }

  function text(key) {
    return key.split('.').reduce((value, part) => value?.[part], translations) || '';
  }

  /** "12 maps" */
  function mapCount(n) {
    return text('mods.challenges.speedrun.mapCount').replace('{n}', n);
  }

  function requestTranslations() {
    const id = 'speedrun-locale';
    const onMessage = (event) => {
      if (event.source !== window || event.data?.from !== 'BESTIARY_EXTENSION' || event.data.id !== id) return;
      window.removeEventListener('message', onMessage);
      translations = event.data.response?.translations || null;
    };
    window.addEventListener('message', onMessage);
    const locale = location.pathname.startsWith('/pt/') ? 'pt-BR' : 'en-US';
    window.postMessage({ from: 'BESTIARY_CLIENT', id, message: { action: 'getLocale', locale } }, '*');
  }

  /** mm:ss:cc (minutes, seconds, hundredths); the minutes go on past 59. */
  function formatTime(ms) {
    const total = Math.max(0, Math.floor(ms / 10));
    const pad = (n) => String(n).padStart(2, '0');
    return pad(Math.floor(total / 6000)) + ':' + pad(Math.floor(total / 100) % 60) + ':' + pad(total % 100);
  }

  /** +3.2 or -1:04.5 against the best run */
  function formatDelta(ms) {
    const tenths = Math.floor(Math.abs(ms) / 100);
    const minutes = Math.floor(tenths / 600);
    const seconds = (tenths % 600 / 10).toFixed(1);
    return (ms < 0 ? '-' : '+') + (minutes ? minutes + ':' + seconds.padStart(4, '0') : seconds);
  }

  /** Time of one map alone: its split minus the one before. */
  function segmentTime(splits, index) {
    const end = splits?.[ROUTE[index]];
    const begin = index ? splits?.[ROUTE[index - 1]] : 0;
    return end >= 0 && begin >= 0 && end >= begin ? end - begin : null;
  }

  async function loadBest() {
    const name = readJson(PROFILE_KEY)?.name;
    if (!name) return;
    try {
      const response = await fetch(RUNS_URL + CATEGORY.id + '.json' + query(CATEGORY));
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const runs = Object.values(await response.json() || {})
        .filter((entry) => entry?.name === name && entry.time > 0 && entry.splits)
        .sort(compare(CATEGORY));
      best = runs[0] || null;
      ROUTE.forEach((id, index) => {
        const times = runs.map((entry) => segmentTime(entry.splits, index)).filter((time) => time != null);
        if (times.length) bestSegments[id] = Math.min(...times);
      });
    } catch (error) {
      console.warn('[Speedrun] Could not load your best run:', error);
    }
  }

  /** An unregistered guest without purchases. Any other account is never logged out and never counts. */
  function isPlainGuest(player) {
    return player.discordId == null && !(player.loyaltyPoints > 0);
  }

  /** What the account holds: saved with the run as proof that it began with nothing. */
  function accountState(player) {
    return {
      exp: player.exp || 0,
      monsters: player.monsters?.length || 0,
      maps: Object.values(player.rooms || {}).filter((room) => room?.count > 0).length
    };
  }

  /**
   * Leaves a used guest with the game's own logout and reloads, so that the game offers a new guest. Only in a tab that
   * injector.js knows to be private (the profile is then in localStorage), and once per account: no reload loop.
   */
  async function replaceGuest(player) {
    const id = String(player.createdAt);
    // Only while the page loads: after the first click the player is playing, and nothing may interrupt that
    if (!isPlainGuest(player) || navigator.userActivation?.hasBeenActive || localStorage.getItem(PROFILE_KEY) === null || sessionStorage.getItem(LOGOUT_KEY) === id) {
      needsNewGuest = true;
      return;
    }
    replacing = true;
    sessionStorage.setItem(LOGOUT_KEY, id);
    console.log('[Speedrun] Replacing the used guest account');
    try {
      await fetch(LOGOUT_URL, { method: 'POST', mode: 'no-cors', credentials: 'include' });
      // The game's stored board and hints belong to the old guest
      for (const key of Object.keys(localStorage)) {
        if (key !== PROFILE_KEY && key !== 'ba-log-level') localStorage.removeItem(key);
      }
      window.location.reload();
    } catch (error) {
      console.warn('[Speedrun] Could not log the old guest out:', error);
      replacing = false;
      needsNewGuest = true;
    }
  }

  /** Opening the window from the Speedrun tab starts over, unless a finished run still has to be saved. */
  function readRequest() {
    const profile = readJson(PROFILE_KEY);
    if (!profile?.fresh) return;
    const store = localStorage.getItem(PROFILE_KEY) !== null ? localStorage : sessionStorage;
    store.setItem(PROFILE_KEY, JSON.stringify({ name: profile.name, category: profile.category }));
    const stored = readJson(RUN_KEY);
    if (stored && (stored.time == null || stored.saved)) localStorage.removeItem(RUN_KEY);
  }

  /** A new visitor clicks Start: the clock runs from here, not from the moment the game has created the guest. */
  function onClick(event) {
    const button = event.target.closest?.('button');
    if (firstSeen || replacing || !button || !/^(Start|Iniciar)$/.test(button.textContent.trim())) return;
    clickedAt = Date.now();
    startButton = button;
  }

  /** The game disables Start while it creates the guest. Enabled again without a guest: that failed, so back to zero. */
  function checkFailedStart() {
    if (clickedAt && !firstSeen && !startButton.disabled && Date.now() - clickedAt > 1000) clickedAt = 0;
  }

  /** Time on the clock now. */
  function elapsed() {
    if (run) return run.time != null ? run.time : Date.now() - run.startedAt;
    return clickedAt ? Date.now() - clickedAt : 0;
  }

  function isTimeUp() {
    return LIMIT_MS > 0 && Date.now() - run.startedAt >= LIMIT_MS;
  }

  /** Ends the run with the maps won so far. `time`: of a run that the player ended. */
  function finish(time) {
    const won = ROUTE.filter((id) => run.splits[id] != null);
    run.time = time ?? (won.length ? run.splits[won[won.length - 1]] : 0);
    run.maps = won.length;
    if (BY_MAPS) run.score = score(CATEGORY, run.maps, run.time);
    // Nothing to save
    if (!won.length) run.saved = true;
    storeRun();
  }

  function canExit() {
    return run != null && run.time == null && run.splits[CATEGORY.exitAfter] != null;
  }

  /** The exit cannot be undone and a run can take hours, so it needs a second click. */
  function onExitClick() {
    if (!canExit()) return;
    if (Date.now() - exitAskedAt > EXIT_CONFIRM_MS) {
      exitAskedAt = Date.now();
    } else {
      console.log('[Speedrun] Run ended by the player');
      finish(Date.now() - run.startedAt);
    }
    render();
  }

  function onPlayer(snapshot) {
    const player = snapshot?.context;
    if (!player?.loaded || replacing || !(player.createdAt > 0)) return;
    const isFirst = !firstSeen;
    if (isFirst && player.battleWillBeReadyAt > Date.now()) {
      // Reloaded during a battle: the server already counts it as won, but here it ends when it would have ended
      setTimeout(() => onPlayer(globalThis.state.player.getSnapshot()), Math.min(player.battleWillBeReadyAt - Date.now(), 60000));
      const stored = readJson(RUN_KEY);
      if (stored?.createdAt === player.createdAt && stored.splits) run = stored;
      if (run) return;
    }
    firstSeen = true;
    if (run?.createdAt !== player.createdAt) {
      const stored = readJson(RUN_KEY);
      const start = accountState(player);
      if (stored?.createdAt === player.createdAt && stored.splits) {
        run = stored;
      } else if (!isFirst) {
        // The game copies the player between its open tabs: another tab's guest is not this page's business
        return;
      } else if (player.guestMode === 'firstBattle') {
        // The first battle just created this account. This computer's own clock: the server's clock can differ
        const startedAt = Math.max(clickedAt || Date.now(), Date.now() - MAX_START_WAIT_MS);
        run = { category: CATEGORY.id, createdAt: player.createdAt, startedAt, guest: player.name || '', start, splits: {}, time: null, saved: false };
        storeRun();
        console.log('[Speedrun] Run started');
      } else {
        replaceGuest(player);
        return;
      }
    }
    if (run.time != null) return;
    if (isTimeUp()) {
      finish();
      return;
    }
    let changed = false;
    if (!run.guest && player.name) {
      run.guest = player.name;
      changed = true;
    }
    for (const id of ROUTE) {
      if (run.splits[id] != null || !(player.rooms?.[id]?.count > 0)) continue;
      run.splits[id] = Date.now() - run.startedAt;
      changed = true;
      console.log('[Speedrun] Map won:', id, formatTime(run.splits[id]));
    }
    if (run.splits[LAST_MAP] != null) finish();
    else if (changed) storeRun();
  }

  async function saveRun() {
    saving = true;
    const url = RUNS_URL + CATEGORY.id + '/' + run.createdAt + '-' + run.guest.replace(/[^A-Za-z0-9]/g, '_').slice(0, 40) + '.json';
    const time = LIMIT_MS ? run.time : Math.max(run.time, Date.now() - run.startedAt - SAVE_SLACK_MS);
    try {
      const response = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: readJson(PROFILE_KEY)?.name || run.guest || 'Guest',
          guest: run.guest || 'Guest',
          time,
          ...(BY_MAPS ? { maps: run.maps, score: score(CATEGORY, run.maps, time) } : {}),
          createdAt: run.createdAt,
          savedAt: { '.sv': 'timestamp' },
          start: run.start,
          splits: run.splits
        })
      });
      if (!response.ok) {
        // A saved run cannot be written twice: the first try may have arrived although its answer got lost
        const stored = await fetch(url).then((r) => (r.ok ? r.json() : null));
        if (!stored?.time) throw new Error('HTTP ' + response.status);
        run.time = stored.time;
      } else {
        run.time = time;
      }
      if (BY_MAPS) run.score = score(CATEGORY, run.maps, run.time);
      run.saved = true;
      storeRun();
      console.log('[Speedrun] Run saved');
    } catch (error) {
      console.warn(`[Speedrun] Could not save the run, next try in ${retryMs / 1000}s:`, error);
      if (LIMIT_MS && Date.now() - run.startedAt > LIMIT_MS + LIMIT_SAVE_MS) {
        run.saved = true;
        run.lost = true;
        storeRun();
        return;
      }
      nextSaveAt = Date.now() + retryMs;
      retryMs = Math.min(retryMs * 2, MAX_RETRY_MS);
    } finally {
      saving = false;
    }
  }

  function element(tag, className, content) {
    const node = document.createElement(tag);
    node.className = className;
    if (content != null) node.textContent = content;
    return node;
  }

  function setText(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  /** Split list and clock in the usual speedrun layout, drawn with the game's own frames, surfaces and font. */
  const ui = (() => {
    const style = element('style', '', CSS);
    const panel = element('div', 'frame-1 surface-regular pixel-font-14 text-whiteRegular');
    panel.id = 'ba-speedrun';
    panel.classList.toggle('ba-sr-limit', LIMIT_MS > 0);
    const title = element('div', 'ba-sr-title text-whiteHighlight');
    const list = element('div', 'ba-sr-rows frame-pressed-1 surface-dark');
    const rows = ROUTE.map((id) => {
      const row = element('div', 'ba-sr-row');
      const image = element('img', 'pixelated');
      image.src = '/assets/room-thumbnails/' + id + '.png';
      image.alt = '';
      const delta = element('span', '');
      const time = element('span', 'ba-sr-time', '-');
      row.append(image, element('span', 'ba-sr-name', CATEGORY.maps[id]), delta, time);
      list.append(row);
      return { row, delta, time };
    });
    const clock = element('div', 'ba-sr-clock');
    clock.id = 'ba-speedrun-timer';
    const info = (label) => {
      const line = element('div', 'ba-sr-info');
      const name = element('span', '', label);
      const value = element('span', '', '-');
      line.append(name, value);
      return { line, name, value };
    };
    const previous = info('');
    const personal = info('');
    const status = element('div', 'ba-sr-status ba-sr-gold');
    const exit = element('button', 'ba-sr-exit frame-1-green active:frame-pressed-1-green surface-green pixel-font-14 text-whiteHighlight');
    exit.type = 'button';
    exit.hidden = true;
    exit.addEventListener('click', onExitClick);
    panel.append(title, list, clock, previous.line, personal.line, status, exit);
    return { style, panel, title, list, rows, clock, previous, personal, status, exit };
  })();

  /** Every character has its own fixed cell, so the clock does not shake while it runs. */
  function renderClock() {
    const value = formatTime(!LIMIT_MS ? elapsed() : run?.time != null ? 0 : LIMIT_MS - elapsed());
    while (ui.clock.childElementCount < value.length) ui.clock.append(element('span', ''));
    while (ui.clock.childElementCount > value.length) ui.clock.lastChild.remove();
    [...value].forEach((char, index) => {
      const cell = ui.clock.children[index];
      if (cell.textContent === char) return;
      cell.textContent = char;
      cell.className = char === ':' ? 'ba-sr-colon' : '';
    });
  }

  function deltaColor(delta, isBestSegment) {
    return isBestSegment ? 'ba-sr-gold' : delta < 0 ? 'text-ally' : 'text-villain';
  }

  function render() {
    const now = elapsed();
    setText(ui.title, 'Speedrun: ' + ((CATEGORY.nameKey && text(CATEGORY.nameKey)) || CATEGORY.name));
    ui.panel.classList.toggle('ba-sr-over', run?.time != null);
    const current = run?.time != null ? -1 : ROUTE.findIndex((id) => run?.splits[id] == null);
    if (current >= 0 && current !== shownRow) {
      shownRow = current;
      const { row } = ui.rows[current];
      ui.list.scrollTop = row.offsetTop - (ui.list.clientHeight - row.offsetHeight) / 2;
    }
    let previous = null;
    let lastSegment = null;
    let clockColor = !run ? (clickedAt ? 'text-ally' : '') : run.time != null ? 'ba-sr-gold' : 'text-ally';
    ui.rows.forEach(({ row, delta, time }, index) => {
      const id = ROUTE[index];
      const split = run?.splits[id];
      const bestSplit = best?.splits[id];
      row.classList.toggle('ba-sr-current', index === current);
      setText(time, split != null ? formatTime(split) : bestSplit != null ? formatTime(bestSplit) : '-');
      time.classList.toggle('text-whiteExp', split != null);
      let difference = null;
      if (bestSplit != null && split != null) difference = split - bestSplit;
      // Like other split timers: the running map shows its loss as soon as it is behind
      else if (bestSplit != null && index === current && run && now > bestSplit) difference = now - bestSplit;
      const segment = split != null ? segmentTime(run.splits, index) : null;
      const isBestSegment = segment != null && bestSegments[id] != null && segment < bestSegments[id];
      setText(delta, difference == null ? '' : formatDelta(difference));
      delta.className = difference == null ? '' : deltaColor(difference, isBestSegment);
      if (difference != null && index === current) clockColor = 'text-villain';
      const bestSegment = segmentTime(best?.splits, index);
      if (segment != null) lastSegment = segment;
      if (segment != null && bestSegment != null) previous = { difference: segment - bestSegment, isBestSegment };
    });
    ui.clock.className = 'ba-sr-clock ' + clockColor;
    setText(ui.previous.name, text('mods.challenges.speedrun.previousMap'));
    setText(ui.previous.value, previous ? formatDelta(previous.difference) : lastSegment != null ? formatTime(lastSegment) : '-');
    ui.previous.value.className = previous ? deltaColor(previous.difference, previous.isBestSegment) : '';
    setText(ui.personal.name, text('mods.challenges.speedrun.personalBest'));
    // A finished run that beats the saved one is the new personal best
    const isRecord = run?.time != null && run.maps !== 0 && !run.lost && (!best || compare(CATEGORY)(run, best) < 0);
    const personalBest = isRecord ? run : best;
    setText(ui.personal.value, !personalBest ? '-' : (BY_MAPS ? mapCount(personalBest.maps) + ' - ' : '') + formatTime(personalBest.time));
    ui.personal.value.className = isRecord ? 'ba-sr-gold' : '';
    setText(ui.status, statusText());
    ui.exit.hidden = !canExit();
    setText(ui.exit, text('mods.challenges.speedrun.' + (Date.now() - exitAskedAt > EXIT_CONFIRM_MS ? 'exit' : 'exitConfirm')));
    renderClock();
  }

  function statusText() {
    if (!run) {
      if (needsNewGuest) return text('mods.challenges.speedrun.needNewGuest');
      return readJson(PROFILE_KEY)?.name ? '' : text('mods.challenges.speedrun.noName');
    }
    if (run.time == null) return '';
    if (run.maps === 0) return text('mods.challenges.speedrun.noMapWon');
    if (run.lost) return text('mods.challenges.speedrun.saveFailed');
    const result = BY_MAPS ? mapCount(run.maps) + ' - ' + formatTime(run.time) + '\n' : '';
    return result + text(run.saved ? 'mods.challenges.speedrun.saved' : 'mods.challenges.speedrun.saving');
  }

  /** Left of the board; compact while the window is too narrow for that. */
  function place() {
    // This file can run before the page has its body: the next tick tries again
    if (!document.body) return;
    if (!ui.panel.isConnected) document.body.append(ui.style, ui.panel);
    const board = document.getElementById('game-layout')?.getBoundingClientRect();
    const room = board?.width ? board.left : window.innerWidth;
    ui.panel.classList.toggle('ba-sr-compact', room < PANEL_WIDTH + 16);
    ui.panel.style.left = Math.max(8, Math.round(room - PANEL_WIDTH - 12)) + 'px';
  }

  /**
   * The game sets `window.state` only once an account is loaded: for a visitor that is the moment the first battle has
   * created the guest. Waits for that assignment instead of polling, so the run starts on time and from the untouched guest.
   */
  function onGameState(callback) {
    if (window.state) {
      callback(window.state);
      return;
    }
    Object.defineProperty(window, 'state', {
      configurable: true,
      enumerable: true,
      get: () => undefined,
      set(value) {
        Object.defineProperty(window, 'state', { configurable: true, enumerable: true, writable: true, value });
        // The game is in the middle of its own code here: an error must not reach it
        try { callback(value); } catch (error) { console.error('[Speedrun] Could not read the player:', error); }
      }
    });
  }

  function tick() {
    checkFailedStart();
    if (run && run.time == null && isTimeUp()) finish();
    place();
    render();
    if (run && run.time != null && !run.saved && !saving && Date.now() >= nextSaveAt) saveRun();
  }

  requestTranslations();
  readRequest();
  onGameState((state) => {
    state.player.subscribe(onPlayer);
    onPlayer(state.player.getSnapshot());
  });
  document.addEventListener('click', onClick, true);
  loadBest();
  setInterval(tick, TICK_MS);
  tick();
  requestAnimationFrame(function draw() {
    if (run ? run.time == null : clickedAt) renderClock();
    requestAnimationFrame(draw);
  });
})();
