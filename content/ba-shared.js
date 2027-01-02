/**
 * ba-shared.js — Bestiary Arena SuperMod Loader
 *
 * Small page (MAIN) world helpers shared by databases and mods: window.BAAssets, window.BAWait, window.BASearch,
 * window.BAToast, window.BAQuantityInput, window.BAAutomation, window.BAStore, window.BASetupBar, window.BAPanel and
 * window.BASpeedrun, in that order (some of the later
 * ones use BAAssets at load).
 * Injected first by injector.js.
 */

/**
 * `window.BAAssets.url('1-frame')` returns the game's own URL for one of its hashed media images
 * (`/_next/static/media/<name>.<hash>.png`). The hash changes whenever the game rebuilds that image, so a
 * hardcoded URL silently 404s after an update. The live URL is read from the game's stylesheets (the frames and
 * backgrounds are all `url(...)` values there); FALLBACK is only the last known hash, used when the stylesheet
 * has no rule for the image. tools/check-media-hashes.mjs keeps FALLBACK in step with the live game.
 *
 *   BAAssets.url('background-dark')   -> 'https://bestiaryarena.com/_next/static/media/background-dark.<hash>.png'
 *   BAAssets.css('1-frame')           -> 'url("https://…/1-frame.<hash>.png")'
 */
(function () {
  if (window.BAAssets) return;

  // name -> `<name>.<hash>.<ext>`. Keep in step with the game: `node tools/check-media-hashes.mjs`.
  var FALLBACK = {
    '1-frame': '1-frame.f1ab7b00.png',
    '1-frame-pressed': '1-frame-pressed.e3fabbc5.png',
    '1-frame-blue': '1-frame-blue.cf300a6a.png',
    '1-frame-green': '1-frame-green.fe32d59c.png',
    '1-frame-red': '1-frame-red.946aade9.png',
    '3-frame': '3-frame.87c349c1.png',
    '4-frame': '4-frame.a58d0c39.png',
    '4-frame-top': '4-frame-top.b7a55115.png',
    'background-blue': 'background-blue.7259c4ed.png',
    'background-dark': 'background-dark.95edca67.png',
    'background-darker': 'background-darker.2679c837.png',
    'background-green': 'background-green.be515334.png',
    'background-red': 'background-red.21d3f4bd.png',
    'background-regular': 'background-regular.b0337118.png',
    'scrollbar-handle-horizontal': 'scrollbar-handle-horizontal.32a67957.png',
    'scrollbar-handle-vertical': 'scrollbar-handle-vertical.962972d4.png'
  };

  var BASE = 'https://bestiaryarena.com/_next/static/media/';
  var MEDIA_RE = /\/_next\/static\/media\/([a-z0-9-]+)\.[0-9a-f]{8}\.(png|webp)/g;
  var live = {};
  var scannedSheets = 0;

  /** Reads every `/_next/static/media/<name>.<hash>.<ext>` url the game's stylesheets mention. */
  function scan() {
    var sheets;
    try { sheets = document.styleSheets; } catch (e) { return; }
    if (!sheets || sheets.length === scannedSheets) return;
    scannedSheets = sheets.length;
    for (var i = 0; i < sheets.length; i++) {
      var rules;
      try { rules = sheets[i].cssRules; } catch (e) { continue; } // cross-origin sheet
      if (!rules) continue;
      for (var j = 0; j < rules.length; j++) {
        var text = rules[j].cssText;
        if (!text || text.indexOf('/_next/static/media/') < 0) continue;
        MEDIA_RE.lastIndex = 0;
        var m;
        while ((m = MEDIA_RE.exec(text))) live[m[1]] = m[0].slice('/_next/static/media/'.length);
      }
    }
  }

  function file(name) {
    if (!live[name]) scan();
    return live[name] || FALLBACK[name] || null;
  }

  window.BAAssets = {
    /** Absolute URL of a game media image, or '' when the name is unknown. */
    url: function (name) {
      var f = file(name);
      return f ? BASE + f : '';
    },
    /** `url("…")` ready for a CSS value. */
    css: function (name) {
      return 'url("' + window.BAAssets.url(name) + '")';
    },
    FALLBACK: FALLBACK
  };
})();

/**
 * `window.BAWait.gameState(callback, options)` runs `callback` once the game's state is ready. database/*.js read
 * `globalThis.state.utils.*` at load time, and on a slow or cold page load those accessors can still be undefined;
 * they build their cache from this callback (see the "Modules that read state.utils.* at load time must retry"
 * note in .claude/CLAUDE.md for what to do with the result).
 *
 *   BAWait.gameState(build, { label: 'x-database.js', ready: (state) => !!state?.utils?.getEquipment })
 *
 * Options:
 *   label        prefix of the console warnings
 *   ready        (state) => boolean; default: player, board and utils.getEquipment exist
 *   retries      fast checks, `interval` ms apart (default 20 x 250ms)
 *   slowRetries  extra checks `slowInterval` ms apart after the fast ones (default 0; 60 x 2000ms for a cold load)
 *   buildAnyway  true (default): after the last check run `callback` anyway; false: give up and leave the cache empty
 *
 */
(function () {
  if (window.BAWait) return;

  function defaultReady(state) {
    return !!(state && state.player && state.player.getSnapshot && state.board && state.board.getSnapshot &&
      state.utils && state.utils.getEquipment);
  }

  function gameState(callback, options) {
    var o = options || {};
    var label = o.label ? '[' + o.label + '] ' : '[BAWait] ';
    var ready = o.ready || defaultReady;
    var fast = o.retries == null ? 20 : o.retries;
    var slow = o.slowRetries || 0;
    var interval = o.interval || 250;
    var slowInterval = o.slowInterval || 2000;
    var buildAnyway = o.buildAnyway !== false;
    var attempt = 0;

    function check() {
      var ok = false;
      try {
        ok = !!ready(globalThis.state || window.state);
      } catch (error) {
        console.error(label + 'Error checking game state:', error);
      }
      if (ok) { callback(); return; }
      if (attempt < fast + slow) {
        var delay = attempt < fast ? interval : slowInterval;
        attempt++;
        setTimeout(check, delay);
      } else if (buildAnyway) {
        console.warn(label + 'Game state not ready after max retries, building anyway');
        callback();
      } else {
        console.warn(label + 'Game state never became ready; left empty');
      }
    }
    check();
  }

  window.BAWait = { gameState: gameState };
})();

/**
 * `window.BASearch`: the one search syntax for the mods' AND / OR search fields. Do not write another parser.
 *
 *   BASearch.test('orc AND shaman, ...', (term) => BASearch.matchesText(name, term))
 *
 * Syntax: `a AND b`, `a OR b` (any case; AND binds tighter), `"text"` for an exact match. AND / OR inside double
 * quotes are plain text, and an operator with nothing after it yet is ignored, so half-typed searches keep working.
 *
 *   test(query, matchTerm)      whether the query holds; matchTerm(term) judges one term. An empty query matches.
 *   terms(query)                all terms as a flat list
 *   normalize(text)             lowercased, trimmed, single spaces
 *   unquote(term)               { isExact, value }, normalized
 *   matchesText(text, term)     contains the term, or equals it when quoted
 *   compare(a, op, b)           op is > < >= <= or =
 *   matchesGenes(genes, term)   /HP 20  /AD >15  /20 (any gene)  />15  /3x20 (exactly 3)  />3x20  /<2x>15
 *   matchesCreature(c, term)    gene test, shiny / sealed / awakened, or name. c: { name, genes, shiny, sealed, awakened }
 */
(function () {
  if (window.BASearch) return;

  var GENES = ['hp', 'ad', 'ap', 'armor', 'magicResist'];
  var GENE_KEYS = { hp: 'hp', ad: 'ad', ap: 'ap', arm: 'armor', mr: 'magicResist' };
  var FLAGS = ['shiny', 'sealed', 'awakened'];
  // The operator as a whole word after a space, with an even number of double quotes after it (= not inside quotes)
  var OR = /\s+or(?=\s|$)(?=(?:[^"]*"[^"]*")*[^"]*$)/i;
  var AND = /\s+and(?=\s|$)(?=(?:[^"]*"[^"]*")*[^"]*$)/i;
  var lastQuery = null;
  var lastGroups = [];

  function split(text, operator) {
    return text.split(operator).map(function (part) { return part.trim(); }).filter(Boolean);
  }

  // OR groups of AND terms. The last query is kept, because a list tests every row against the same one.
  function parse(query) {
    var text = String(query == null ? '' : query).trim();
    if (text !== lastQuery) {
      lastGroups = split(text, OR).map(function (group) { return split(group, AND); });
      lastQuery = text;
    }
    return lastGroups;
  }

  function test(query, matchTerm) {
    var groups = parse(query);
    return !groups.length || groups.some(function (group) {
      return group.every(function (term) { return matchTerm(term); });
    });
  }

  function terms(query) {
    return [].concat.apply([], parse(query));
  }

  function normalize(value) {
    return String(value == null ? '' : value).toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function unquote(term) {
    var text = normalize(term);
    var quoted = /^(["'])(.*)\1$/.exec(text);
    if (quoted) return { isExact: true, value: quoted[2].trim() };
    // Still typing the closing quote: search for what is there
    return { isExact: false, value: text.replace(/^"/, '') };
  }

  function matchesText(text, term) {
    var wanted = unquote(term);
    var value = normalize(text);
    return wanted.isExact ? value === wanted.value : value.indexOf(wanted.value) !== -1;
  }

  function compare(a, op, b) {
    switch (op) {
      case '>': return a > b;
      case '<': return a < b;
      case '>=': return a >= b;
      case '<=': return a <= b;
      default: return a === b;
    }
  }

  function matchesGenes(genes, term) {
    if (!genes) return false;
    var pattern = String(term).trim().replace(/^\//, '').trim();
    var value = function (key) { return Number(genes[key]) || 0; };
    var one = /^(hp|ad|ap|arm|mr)\s*(>=|<=|>|<|=)?\s*(\d+)$/i.exec(pattern);
    if (one) return compare(value(GENE_KEYS[one[1].toLowerCase()]), one[2], Number(one[3]));
    var any = /^(>=|<=|>|<|=)?\s*(\d+)$/.exec(pattern);
    if (any) return GENES.some(function (key) { return compare(value(key), any[1], Number(any[2])); });
    var count = /^(>=|<=|>|<|=)?\s*(\d+)x(>=|<=|>|<|=)?\s*(\d+)$/i.exec(pattern);
    if (!count) return false;
    var matching = GENES.filter(function (key) { return compare(value(key), count[3], Number(count[4])); }).length;
    return compare(matching, count[1], Number(count[2]));
  }

  function matchesCreature(creature, term) {
    if (term.charAt(0) === '/') return matchesGenes(creature.genes, term);
    var flag = term.toLowerCase();
    if (FLAGS.indexOf(flag) !== -1) return !!creature[flag];
    return matchesText(creature.name, term);
  }

  window.BASearch = {
    test: test,
    terms: terms,
    normalize: normalize,
    unquote: unquote,
    matchesText: matchesText,
    compare: compare,
    matchesGenes: matchesGenes,
    matchesCreature: matchesCreature
  };
})();

/**
 * `window.BAClip`: one-line text that ends in an ellipsis without cutting off its first letter.
 *
 * `overflow: hidden` clips at the element's own edge, and the pixel font's first glyph overhangs to the left of
 * where the text starts, so that letter loses its left side. The fix is a little padding inside the clipped
 * element. Padding on a parent button does not help: the clip is on the inner span.
 *
 *   el.className = 'ba-clip';                      // DOM elements
 *   `<span style="${BAClip.css}">…</span>`          // inline-style strings
 *   `<span style="flex:1;${BAClip.css}">…</span>`  // add your own rules before or after
 *
 * Mods should use this instead of writing `overflow:hidden;text-overflow:ellipsis;white-space:nowrap` by hand.
 * Centered or right-aligned labels shift by the padding, so override `padding-left` there if it shows.
 */
(function () {
  if (window.BAClip) return;
  var PAD = '3px';
  var CSS = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding-left:' + PAD + ';';
  window.BAClip = { css: CSS, className: 'ba-clip', padding: PAD };

  function inject() {
    if (document.getElementById('ba-clip-style')) return;
    var style = document.createElement('style');
    style.id = 'ba-clip-style';
    style.textContent = '.ba-clip{' + CSS + 'min-width:0;}';
    (document.head || document.documentElement).appendChild(style);
  }
  inject();
})();

/**
 * One shared toast stack for every mod, in the game's own toast markup
 * (widget-top / widget-bottom, pixel-font-16, same enter animation). Mods can call it directly:
 *
 *   window.BAToast.show({ mod: 'Raid Hunter', message: 'Starting raid', type: 'info', icon: '…/raid.png' });
 *
 * - `mod`      (required) name shown first, so the player knows which mod spoke.
 * - `hideName` true shows the message without the name (text spoken in-world). `mod` still drives muting.
 * - `message`  sentence-case fragment, ideally <= 60 chars, one whole translatable string.
 *               May also be a DOM Node for rich content (icons, coloured words); it is used as-is.
 * - `type`     'info' | 'success' | 'warning' | 'error' (colours the mod name with the game's own
 *               text-cooldown / text-valid / text-boosted / text-invalid classes, sets default duration).
 *               For coloured words inside a message use those same game classes (never text-success/text-error:
 *               they do not exist in the game CSS).
 * - `icon`     optional image URL shown before the name.
 * - `heading`  optional: shows the game's bigger card toast ("Item obtained" / "Quest completed") for rewards.
 *               The heading bar holds the mod name + heading, `message` is line 1, `detail` an optional line 2, and
 *               `icon` may also be a DOM Node (a 34px `container-slot`; an image URL gets that slot by itself).
 * - `key`, `cooldown`  optional: the same mod+key shows at most once per `cooldown` ms (returns null when skipped).
 * - `action`   optional { label, onClick }: a red button inside the toast (clicking it does not dismiss).
 * - `onClick`  optional callback run when the toast is clicked (the toast is dismissed first).
 * - `interactive` true when the message node holds its own buttons/links (renders as a <div>).
 * - `dismissOnClick` default true; false makes a click-through status toast (use duration: 0 + update()).
 * - `duration` ms; 0 keeps the toast until dismissed through the returned handle.
 *   Hovering a toast pauses the timers of all of them, as in the game. Clicking a toast dismisses it. Trailing '.' / '!' are stripped; a newline in the message starts a new line.
 *
 * Muting: the player can switch a mod's toasts off in Mod Settings > Toasts. That list lives in
 * localStorage 'ba-toast-muted' ({ ids, names }); show() drops non-error toasts whose `mod` is in `names` and
 * returns an inert handle, so callers never need a null check. Errors always show.
 *
 * Returns { remove(), update(message), relayout(), isOpen() }. Toasts from all mods share one stack, so they never
 * overlap, and it starts beyond the game's own toasts. Call BAToast.clearMod(name) from a mod's cleanup() to drop its toasts and timers.
 */
(function () {
  'use strict';

  if (window.BAToast && window.BAToast.__version) return;

  var CONTAINER_ID = 'ba-toast-container';
  var GAP_PX = 8;
  var EXIT_MS = 150; // the game's animate-out length
  // The game's Toaster: bottom right from this width, top right below it
  var WIDE_SCREEN = window.matchMedia('(min-width: 1024px)');
  var ACTION_BG = window.BAAssets.url('background-red');
  var ACTION_FRAME = window.BAAssets.url('4-frame');
  var MAX_VISIBLE = 6;
  // Game palette classes (not custom hex), so toasts match the native UI: blue / green / gold / red
  var NAME_CLASSES = { info: 'text-cooldown', success: 'text-valid', warning: 'text-boosted', error: 'text-invalid' };
  var DEFAULT_DURATION_MS = { info: 4000, success: 4000, warning: 6000, error: 7000 };

  var MUTE_KEY = 'ba-toast-muted';
  var MUTED_HANDLE = { remove: function () {}, relayout: function () {}, isOpen: function () { return false; }, update: function () {} };

  var entries = [];
  var lastShownAt = {};
  var paused = false;
  var nativeObserver = null;
  var nativeToaster = null;

  // Mod Settings > Toasts keeps the displayed mod names of the switched-off mods here
  function isMuted(mod, type) {
    if (!mod || type === 'error') return false;
    try {
      var raw = localStorage.getItem(MUTE_KEY);
      var parsed = raw ? JSON.parse(raw) : null;
      return !!(parsed && Array.isArray(parsed.names) && parsed.names.indexOf(mod) !== -1);
    } catch (error) {
      return false;
    }
  }

  // One style for everyone: no trailing '.' or '!' (a '?' or '…' stays)
  function normalizeMessage(value) {
    return value == null ? '' : String(value).trim().replace(/[.!]+$/, '');
  }

  function safely(callback, label) {
    try {
      callback();
    } catch (error) {
      console.error('[BAToast] ' + label + ' failed:', error);
    }
  }

  function getContainer() {
    var container = document.getElementById(CONTAINER_ID);
    if (!container) {
      container = document.createElement('div');
      container.id = CONTAINER_ID;
      container.style.cssText = 'position: fixed; z-index: 9999; pointer-events: none;';
      container.addEventListener('mouseenter', pauseTimers);
      container.addEventListener('mouseleave', resumeTimers);
      document.body.appendChild(container);
    }
    return container;
  }

  // The game's own Toaster (react-hot-toast): it is always mounted and has no id or class, only these inline styles
  function watchNativeToaster() {
    if (nativeToaster && nativeToaster.isConnected && nativeObserver) return;
    unwatchNativeToaster();
    nativeToaster = Array.from(document.querySelectorAll('div[style*="9999"]')).filter(function (el) {
      var style = el.style; // parsed values: server-rendered style text has no spaces, client-rendered has
      return el.id !== CONTAINER_ID && style.zIndex === '9999' && style.position === 'fixed' && style.pointerEvents === 'none';
    })[0] || null;
    if (!nativeToaster) return;
    nativeObserver = new MutationObserver(layout);
    nativeObserver.observe(nativeToaster, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  function unwatchNativeToaster() {
    if (nativeObserver) nativeObserver.disconnect();
    nativeObserver = null;
    nativeToaster = null;
  }

  function nativeToastsHeight() {
    if (!nativeToaster) return 0;
    return Array.from(nativeToaster.children).reduce(function (sum, item) {
      var leaving = item.firstElementChild && item.firstElementChild.classList.contains('animate-out');
      return leaving || !item.offsetHeight ? sum : sum + item.offsetHeight + GAP_PX;
    }, 0);
  }

  // As in the game: the newest toast sits at the screen edge, older ones move away from it.
  function layout() {
    var container = document.getElementById(CONTAINER_ID);
    if (!container || !entries.length) return;
    var wide = WIDE_SCREEN.matches;
    container.style.inset = wide ? '16px 16px 64px' : '32px 16px 16px';
    var offset = nativeToastsHeight();
    entries.slice().reverse().forEach(function (entry) {
      entry.item.style.top = wide ? '' : '0';
      entry.item.style.bottom = wide ? '0' : '';
      entry.item.style.transform = 'translateY(' + (wide ? -offset : offset) + 'px)';
      offset += entry.item.offsetHeight + GAP_PX;
    });
  }

  WIDE_SCREEN.addEventListener('change', layout);

  function startTimer(entry) {
    if (entry.persistent || paused) return;
    entry.startedAt = Date.now();
    entry.timer = setTimeout(function () { removeEntry(entry); }, entry.remaining);
  }

  function pauseTimers() {
    if (paused) return;
    paused = true;
    entries.forEach(function (entry) {
      if (!entry.timer) return;
      clearTimeout(entry.timer);
      entry.timer = null;
      entry.remaining = Math.max(0, entry.remaining - (Date.now() - entry.startedAt));
    });
  }

  function resumeTimers() {
    if (!paused) return;
    paused = false;
    entries.forEach(startTimer);
  }

  function removeEntry(entry) {
    var index = entries.indexOf(entry);
    if (index === -1) return;
    // No mouseleave is guaranteed once the hovered toast is gone
    var hovered = entry.item.matches(':hover');
    entries.splice(index, 1);
    if (entry.timer) clearTimeout(entry.timer);
    if (entry.observer) entry.observer.disconnect();
    entry.closed = true;
    if (hovered || !entries.length) resumeTimers();
    entry.toast.classList.remove('animate-in', 'fade-in', 'zoom-in-95', 'slide-in-from-top', 'lg:slide-in-from-bottom');
    entry.toast.classList.add('animate-out', 'fade-out', 'zoom-out-95', 'fill-mode-forwards');
    entry.toast.style.pointerEvents = 'none';
    if (!entries.length) unwatchNativeToaster();
    layout();
    setTimeout(function () {
      var container = entry.item.parentNode;
      entry.item.remove();
      if (container && !container.childElementCount) container.remove();
    }, EXIT_MS);
  }

  function buildModName(opts, type) {
    var name = document.createElement('span');
    name.textContent = opts.mod + ':';
    name.className = NAME_CLASSES[type];
    name.style.marginRight = '6px';
    return name;
  }

  function buildCardIcon(icon) {
    if (icon instanceof Node) return icon;
    var slot = document.createElement('div');
    slot.className = 'container-slot surface-darker';
    slot.style.cssText = 'display: grid; place-items: center; flex: 0 0 auto; width: 34px; height: 34px; overflow: hidden;';
    var img = document.createElement('img');
    img.alt = '';
    img.src = icon;
    img.className = 'pixelated';
    img.style.cssText = 'max-width: 32px; max-height: 32px;';
    slot.appendChild(img);
    return slot;
  }

  // The game's card toast (docs/game_internals.md -> "Native toasts and the big card toast"). Its one-off Tailwind
  // classes are inline styles here, because they leave the game's stylesheet as soon as the game stops using them.
  function buildCard(opts, type, body, action) {
    var card = document.createElement('div');
    card.className = 'text-left drop-shadow-lg';
    card.style.maxWidth = 'calc(100vw - 32px)';
    var frame = document.createElement('div');
    frame.style.cssText = 'position: relative; min-width: 50px; overflow: hidden;' +
      ' animation: fill-width 500ms cubic-bezier(0.16, 1, 0.3, 1) 300ms backwards;';

    var top = document.createElement('div');
    top.className = 'widget-top widget-top-text';
    top.style.cssText = 'overflow: hidden; white-space: nowrap;';
    if (opts.mod && !opts.hideName) top.appendChild(buildModName(opts, type));
    top.appendChild(document.createTextNode(normalizeMessage(opts.heading)));

    var bottom = document.createElement('div');
    bottom.className = 'widget-bottom pixel-font-16 text-whiteExp';
    bottom.style.cssText = 'overflow: hidden; padding-right: 8px;';
    var row = document.createElement('div');
    row.style.cssText = 'display: flex; align-items: center; gap: 8px; width: max-content; max-width: min(420px, calc(100vw - 52px));';
    if (opts.icon) row.appendChild(buildCardIcon(opts.icon));
    var lines = document.createElement('div');
    lines.style.cssText = 'display: grid; min-width: 0;';
    lines.appendChild(body);
    if (opts.detail) {
      var detail = document.createElement('div');
      detail.className = 'pixel-font-14 text-whiteRegular';
      detail.textContent = normalizeMessage(opts.detail);
      lines.appendChild(detail);
    }
    row.appendChild(lines);
    if (action) row.appendChild(action);
    bottom.appendChild(row);

    var shine = document.createElement('div');
    shine.setAttribute('role', 'none');
    shine.style.cssText = 'position: absolute; inset: 0; overflow: hidden; pointer-events: none;';
    var streak = document.createElement('div');
    streak.style.cssText = 'position: absolute; top: 50%; width: 40px; height: 300%; opacity: 0;' +
      ' background: linear-gradient(to right, transparent, rgba(255, 255, 255, 0.2), transparent);' +
      ' animation: shine 8s 600ms 1 forwards;';
    shine.appendChild(streak);

    frame.append(top, bottom, shine);
    card.appendChild(frame);
    return card;
  }

  function show(options) {
    var opts = options || {};
    var isNode = typeof Node !== 'undefined' && opts.message instanceof Node;
    var message = isNode ? opts.message : normalizeMessage(opts.message);
    if (!isNode && !message) return null;
    if (!opts.mod) console.warn('[BAToast] toast shown without a mod name:', message);
    var type = NAME_CLASSES[opts.type] ? opts.type : 'info';
    if (!document.body) return null;
    if (isMuted(opts.mod, type)) return MUTED_HANDLE;

    // Optional de-duplication: the same mod+key is shown at most once per `cooldown` ms
    if (opts.key && opts.cooldown > 0) {
      var dedupeKey = (opts.mod || '') + '|' + opts.key;
      var now = Date.now();
      if (lastShownAt[dedupeKey] && now - lastShownAt[dedupeKey] < opts.cooldown) return null;
      lastShownAt[dedupeKey] = now;
    }

    var container = getContainer();
    while (entries.length >= MAX_VISIBLE) {
      var evictable = entries.filter(function (entry) { return !entry.persistent; })[0] || entries[0];
      removeEntry(evictable);
    }

    var item = document.createElement('div');
    item.className = 'ba-toast-item';
    item.style.cssText = 'left: 0; right: 0; display: flex; position: absolute; justify-content: flex-end; transition: 230ms cubic-bezier(0.21, 1.02, 0.73, 1);';

    var dismissOnClick = opts.dismissOnClick !== false;
    var action = opts.action && typeof opts.action.onClick === 'function' ? opts.action : null;
    var interactive = !!(opts.interactive || action);
    // A <button> parent swallows clicks on its children in some browsers: interactive toasts use a <div>
    var toast = document.createElement(interactive ? 'div' : 'button');
    toast.className = 'non-dismissable-dialogs animate-in fade-in zoom-in-95 slide-in-from-top lg:slide-in-from-bottom';
    // Click-through when it can neither be dismissed nor acted on (e.g. a persistent status line)
    toast.style.pointerEvents = dismissOnClick || interactive ? 'auto' : 'none';
    if (interactive) toast.style.cursor = 'default';
    else {
      toast.type = 'button';
      if (typeof opts.onClick === 'function') toast.style.cursor = 'pointer';
    }
    toast.setAttribute('role', type === 'error' || type === 'warning' ? 'alert' : 'status');

    var body = document.createElement('span');
    if (isNode) body.appendChild(message);
    else body.textContent = message;

    var actionBtn = null;
    if (action) {
      actionBtn = document.createElement('span');
      actionBtn.setAttribute('role', 'button');
      actionBtn.tabIndex = 0;
      actionBtn.textContent = action.label || 'OK';
      actionBtn.style.cssText = 'flex: 0 0 auto; padding: 2px 10px; cursor: pointer; color: #fff;' +
        ' background: url("' + ACTION_BG + '") repeat #8a2d2d; border: 3px solid transparent;' +
        ' border-image: url("' + ACTION_FRAME + '") 4 fill stretch;';
      actionBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        safely(action.onClick, 'action');
      });
      actionBtn.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        e.stopPropagation();
        safely(action.onClick, 'action');
      });
    }

    if (opts.heading) {
      toast.appendChild(buildCard(opts, type, body, actionBtn));
      if (!interactive) toast.setAttribute('data-cuelume-press', 'true'); // the game's own press sound
    } else {
      toast.classList.add('shadow-lg');
      var top = document.createElement('div');
      top.className = 'widget-top h-2.5';

      var bottom = document.createElement('div');
      bottom.className = 'widget-bottom pixel-font-16 flex items-center gap-2 px-2 py-1 text-whiteHighlight';

      if (opts.icon) {
        var icon = document.createElement('img');
        icon.alt = '';
        icon.src = opts.icon;
        icon.className = 'pixelated';
        icon.style.cssText = 'width: 16px; height: 16px; flex: 0 0 auto;';
        bottom.appendChild(icon);
      }

      var text = document.createElement('div');
      text.className = 'text-left';
      text.style.maxWidth = '380px';
      text.style.whiteSpace = 'pre-line';
      if (opts.mod && !opts.hideName) text.appendChild(buildModName(opts, type));
      text.appendChild(body);
      bottom.appendChild(text);
      if (actionBtn) bottom.appendChild(actionBtn);
      toast.append(top, bottom);
    }
    item.appendChild(toast);
    container.appendChild(item);

    var duration = opts.duration == null ? DEFAULT_DURATION_MS[type] : opts.duration;
    var entry = {
      item: item, toast: toast, mod: opts.mod || '', body: body, observer: null, closed: false,
      persistent: !(duration > 0), remaining: duration, startedAt: 0, timer: null
    };
    if (dismissOnClick) {
      toast.addEventListener('click', function (e) {
        // links inside a rich message keep their own click
        if (e.target && e.target.closest && e.target.closest('a[href]')) return;
        removeEntry(entry);
        if (typeof opts.onClick === 'function') safely(opts.onClick, 'onClick');
      });
    }
    entries.push(entry);
    watchNativeToaster();
    layout();
    startTimer(entry);

    // Content changes (updates, wrapping, late fonts) re-stack the toasts on their own
    if (typeof ResizeObserver !== 'undefined') {
      entry.observer = new ResizeObserver(layout);
      entry.observer.observe(item);
    }

    return {
      remove: function () { removeEntry(entry); },
      relayout: layout,
      isOpen: function () { return !entry.closed; },
      update: function (next) {
        if (entry.closed) return;
        if (typeof Node !== 'undefined' && next instanceof Node) entry.body.replaceChildren(next);
        else entry.body.textContent = normalizeMessage(next);
        layout();
      }
    };
  }

  function clearMod(mod) {
    entries.slice().forEach(function (entry) {
      if (entry.mod === mod) removeEntry(entry);
    });
  }

  function removeAll() {
    entries.slice().forEach(removeEntry);
  }

  window.BAToast = { __version: 4, show: show, clearMod: clearMod, removeAll: removeAll, isMuted: isMuted };
})();

/**
 * Shared quantity box for shop-style mods (Better Yasir, Better Hy'genie, Better Tasker hunting-mark shop).
 *
 *   const input = window.BAQuantityInput.create({ max: 12, min: 1, value: 1, className: 'my-mod-qty' });
 *
 * - Text box with the shared number field look (.ba-num); `className` is only an extra hook for the mod's own selectors.
 * - Only digits can be typed or pasted (`digitsOnly(input)` adds that to any text box). Typing is clamped to
 *   [min, max]; leaving it empty resets to min on blur.
 *   The live limit is the input's `max` attribute, so a mod can raise/lower it later (`input.max = n`).
 * - `value: ''` starts empty (placeholder shows `min`).
 * Mods should not restyle the box from scratch; set layout (width, margin) from their own class.
 */
(function () {
  'use strict';
  if (window.BAQuantityInput) return;

  var STYLE_ID = 'ba-quantity-input-styles';
  var BASE_CLASS = 'ba-quantity-input';

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    // Layout only: the look is the shared game-style number field (.ba-num, BAPanelStyle in client.js)
    style.textContent = '.' + BASE_CLASS + ' { display: block; width: 100%; max-width: 50px; height: 22px; }';
    (document.head || document.documentElement).appendChild(style);
  }

  // Drop everything but digits as it is typed or pasted, keeping the caret in place.
  // Call it before adding other input listeners, so they only ever see digits.
  function digitsOnly(input) {
    input.inputMode = 'numeric';
    input.addEventListener('input', function () {
      var clean = this.value.replace(/\D/g, '');
      if (clean === this.value) return;
      var caret = this.value.slice(0, this.selectionStart).replace(/\D/g, '').length;
      this.value = clean;
      this.setSelectionRange(caret, caret);
    });
    return input;
  }

  function create(options) {
    var opts = options || {};
    var min = Number.isFinite(opts.min) ? opts.min : 1;
    var max = Number.isFinite(opts.max) ? opts.max : min;
    var value = opts.value === undefined ? min : opts.value;

    ensureStyles();
    var input = document.createElement('input');
    input.type = 'text';
    input.className = 'ba-num pixel-font-14 ' + BASE_CLASS + (opts.className ? ' ' + opts.className : '');
    input.placeholder = String(min);
    input.value = String(value);
    input.max = String(max);
    digitsOnly(input);

    input.addEventListener('input', function () {
      var text = this.value.trim();
      if (text === '') return; // allow clearing while typing
      var limit = parseInt(this.max, 10);
      if (!Number.isFinite(limit)) limit = max;
      var n = parseInt(text, 10);
      if (isNaN(n) || n < min) {
        this.value = String(min);
      } else if (n > limit) {
        this.value = String(limit);
      }
    });
    input.addEventListener('blur', function () {
      if (this.value.trim() === '') this.value = String(min);
    });
    return input;
  }

  window.BAQuantityInput = { create: create, digitsOnly: digitsOnly };
})();

/**
 * `window.BAAutomation`: helpers that Better Boosted Maps, Raid Hunter, Better Tasker and Stamina Optimizer share.
 * Each one depends only on its arguments, the page and the game state.
 */
(function () {
  'use strict';

  const STAMINA_REGEN_MS = 60000;
  const STAMINA_HEADER_REDRAW_MS = 250;

  function getStaminaFromGameState() {
      try {
          const playerContext = globalThis.state?.player?.getSnapshot?.()?.context;
          if (playerContext) {
              for (const key of ['stamina', 'currentStamina']) {
                  const value = Number(playerContext[key]);
                  if (Number.isFinite(value)) {
                      return value;
                  }
              }

              // Timestamp supports overflow above regen cap; prefer over utils.getCurrentStamina
              const willBeFullAt = playerContext.staminaWillBeFullAt;
              const regenMax = Number(playerContext.maxStamina ?? playerContext.staminaMax);
              if (willBeFullAt != null && Number.isFinite(regenMax) && regenMax > 0) {
                  const missing = Math.ceil((willBeFullAt - Date.now()) / STAMINA_REGEN_MS);
                  const regenStamina = Math.max(0, regenMax - missing);
                  const excessMs = Math.max(0, Number(playerContext.staminaExcessMs) || 0);
                  return Math.floor(regenStamina + excessMs / STAMINA_REGEN_MS);
              }
          }

          if (typeof globalThis.state?.utils?.getCurrentStamina === 'function') {
              const fromUtils = Number(globalThis.state.utils.getCurrentStamina());
              if (Number.isFinite(fromUtils)) {
                  return fromUtils;
              }
          }
      } catch (_) {
          // fall through
      }
      return null;
  }

  /**
   * Calls `callback` shortly after the player state changed (potion, battle cost). The mods read stamina from the
   * header, which the game redraws after the state update: read inside player.subscribe, it is still the old number.
   * The header is also the value that enables the Start button, so do not replace it with an exact calculation.
   * @returns {Function} unsubscribe
   */
  function onStaminaChange(callback) {
      let timer = null;
      const sub = globalThis.state.player.subscribe(() => {
          if (timer !== null) return;
          timer = setTimeout(() => {
              timer = null;
              callback();
          }, STAMINA_HEADER_REDRAW_MS);
      });
      return () => {
          clearTimeout(timer);
          timer = null;
          if (typeof sub === 'function') sub();
          else sub?.unsubscribe?.();
      };
  }

  // Regions in game order with full room lists (getRegionsInOrder only returns id/name)
  function getRegionsWithRoomsInOrder() {
      const fullRegions = globalThis.state?.utils?.REGIONS || [];
      if (!Array.isArray(fullRegions) || fullRegions.length === 0) {
          return [];
      }
      const byId = new Map(fullRegions.map((region) => [region?.id, region]));
      const mapsDb = globalThis.mapsDatabase;
      const orderedIds = typeof mapsDb?.getRegionsInOrder === 'function'
          ? mapsDb.getRegionsInOrder().map((region) => region?.id).filter(Boolean)
          : [];

      const out = [];
      const seen = new Set();
      for (const id of orderedIds) {
          const region = byId.get(id);
          if (!region || seen.has(id)) continue;
          seen.add(id);
          out.push(region);
      }
      for (const region of fullRegions) {
          const id = region?.id;
          if (!id || seen.has(id)) continue;
          seen.add(id);
          out.push(region);
      }
      return out;
  }

  function getRealRegionName(region) {
      if (!region) return 'Unknown Region';
      if (typeof globalThis.mapsDatabase?.getRegionDisplayNameFromRegion === 'function') {
          return globalThis.mapsDatabase.getRegionDisplayNameFromRegion(region);
      }
      if (typeof globalThis.mapsDatabase?.getRegionDisplayName === 'function' && region.id) {
          return globalThis.mapsDatabase.getRegionDisplayName(region.id);
      }
      return region.name || region.id || 'Unknown Region';
  }

  function attachSettingsListRowHover(rowEl, isDimmed) {
      if (!rowEl || isDimmed) return;
      rowEl.addEventListener('mouseenter', () => { rowEl.style.backgroundColor = 'rgba(255, 255, 255, 0.07)'; });
      rowEl.addEventListener('mouseleave', () => { rowEl.style.backgroundColor = ''; });
  }

  /**
   * Prefer Game State when Mod Settings "Use Game State for Stamina Refill" is effectively on
   * (checked, or locked on because potion thresholds are enabled).
   */
  function shouldPreferGameStateStamina() {
      try {
          let cfg = window.bestiaryAutomator?.config || null;
          if (!cfg) {
              const raw = localStorage.getItem('bestiary-automator-config');
              cfg = raw ? JSON.parse(raw) : null;
          }
          if (!cfg) return false;
          // Thresholds force the Mod Settings checkbox on (locked checked).
          if (cfg.thresholdsEnabled !== false) return true;
          return !!cfg.useApiForStaminaRefill;
      } catch (_) {
          return false;
      }
  }

  // Create a styled input element
  function createStyledInput(type, id, value, style, attributes = {}) {
      const input = document.createElement('input');
      input.type = type;
      input.id = id;
      if (value !== undefined) input.value = value;
      if (style) input.style.cssText = style;
      
      // Apply additional attributes
      Object.entries(attributes).forEach(([key, val]) => {
          input[key] = val;
      });
      
      return input;
  }

  // Create a styled button with consistent styling
  function createStyledButton(id, text, color, onClick) {
      const button = document.createElement('button');
      button.id = id;
      button.textContent = text;
      button.className = `focus-style-visible flex items-center justify-center tracking-wide disabled:cursor-not-allowed disabled:text-whiteDark/60 disabled:grayscale-50 frame-1-${color} active:frame-pressed-1-${color} surface-${color} gap-1 px-1 py-0.5 pixel-font-16 flex-1 text-whiteHighlight`;
      button.style.cssText = `
          padding: 2px 6px;
          height: 20px;
      `;
      button.addEventListener('click', onClick);
      return button;
  }

  function createCustomStyledButton(id, text, className, style, onClick) {
      const button = document.createElement('button');
      button.id = id;
      button.textContent = text;
      button.className = className;
      button.style.cssText = style;
      button.addEventListener('click', onClick);
      return button;
  }

  /**
   * Check if a Better Setups button has a saved setup (green button = has setup, grey = no setup)
   * @param {HTMLElement} button - The button element to check
   * @returns {boolean} True if button has a saved setup
   */
  function hasSavedSetup(button) {
      // Green buttons have saved setups, grey buttons don't
      // Check for green styling classes
      const hasGreenStyling = button.classList.contains('frame-1-green') || 
                             button.classList.contains('surface-green') ||
                             button.style.backgroundImage?.includes('background-green');
      
      return hasGreenStyling;
  }

  // Setup choices of the automation mods: Auto-setup, the Better Setups labels (the same on every map) and the
  // Setup Manager teams. Teams belong to one map, so they are only offered where the map is known. A team is stored as "Setup Manager: <name>", so it never clashes with a label.
  const SETUP_MANAGER_PREFIX = 'Setup Manager: ';
  const translate = (key) => window.BestiaryModAPI.i18n.t(key);

  function getBetterSetupsLabels() {
      try {
          if (localStorage.getItem('stored-setups') !== 'true') return [];
          const labels = JSON.parse(localStorage.getItem('stored-setup-labels') || '[]');
          return Array.isArray(labels) ? labels : [];
      } catch (error) {
          console.error('[BA Automation] Error reading Better Setups labels:', error);
          return [];
      }
  }

  // window.SetupManagerAPI exists only while Setup Manager is enabled.
  function getSetupManagerTeams(mapId) {
      return (mapId && window.SetupManagerAPI?.getTeamNames(mapId)) || [];
  }

  /** { <map id>: [team names] } for the phone remote */
  function getSetupTeamsByMap() {
      return window.SetupManagerAPI?.getTeamsByMap() || {};
  }

  /**
   * Every setup value that can be chosen now; the first one is always (translated) Auto-setup.
   * @param {string} [mapId] - Adds the Setup Manager teams of this map. Leave out for a setting of all maps.
   */
  function getAvailableSetupOptions(mapId) {
      return [
          translate('common.autoSetup'),
          ...getBetterSetupsLabels(),
          ...getSetupManagerTeams(mapId).map((name) => SETUP_MANAGER_PREFIX + name)
      ];
  }

  /**
   * A saved label or team can be deleted afterwards. Returns the first candidate that still exists, else Auto-setup:
   * a dropdown never shows a blank choice and a run never looks for a missing button.
   * @param {string|null} mapId - The map it is for; null for a setting of all maps
   */
  function resolveSetupOption(mapId, ...candidates) {
      const options = getAvailableSetupOptions(mapId);
      return candidates.find((c) => c && options.includes(c)) || options[0];
  }

  /**
   * Fills a setup dropdown. Better Setups and Setup Manager get a header each when both have something to choose.
   * @param {HTMLSelectElement} select
   * @param {string} value - The stored choice
   * @param {Object} [options]
   * @param {string} [options.mapId] - Also list the Setup Manager teams of this map
   * @param {{value: string, label: string}} [options.inherit] - Extra first choice, used when `value` no longer exists
   */
  function fillSetupSelect(select, value, { mapId, inherit } = {}) {
      const addOption = (parent, optionValue, label) => {
          const option = document.createElement('option');
          option.value = optionValue;
          option.textContent = label;
          parent.appendChild(option);
      };
      const autoSetup = translate('common.autoSetup');
      const labels = getBetterSetupsLabels();
      const teams = getSetupManagerTeams(mapId);

      select.replaceChildren();
      if (inherit) addOption(select, inherit.value, inherit.label);
      addOption(select, autoSetup, autoSetup);
      const withHeaders = labels.length > 0 && teams.length > 0;
      const addGroup = (header, names, prefix) => {
          let parent = select;
          if (withHeaders) {
              parent = document.createElement('optgroup');
              parent.label = header;
              select.appendChild(parent);
          }
          names.forEach((name) => addOption(parent, prefix + name, name));
      };
      addGroup(translate('mods.betterSetups.modName'), labels, '');
      addGroup(translate('mods.setupManager.modName'), teams, SETUP_MANAGER_PREFIX);
      const exists = getAvailableSetupOptions(mapId).includes(value);
      select.value = exists ? value : (inherit ? inherit.value : autoSetup);
  }

  /**
   * What to click to put the chosen setup on the current map. Auto-setup's button when this map has nothing saved
   * under that choice; null when nothing is there yet, so the caller's retry loop waits.
   * @param {string} option - A value of getAvailableSetupOptions(), or the English 'Auto-setup' (stored default)
   * @param {(text: string) => HTMLElement|null} findButtonByText - The calling mod's own button lookup
   * @returns {{click: Function}|null} A button, or for a Setup Manager team an object that loads it
   */
  function findSetupButton(option, findButtonByText) {
      const autoSetupButton = () => findButtonByText('Auto-setup') || null;
      if (option === 'Auto-setup' || option === translate('common.autoSetup')) return autoSetupButton();

      const labels = getBetterSetupsLabels();
      if (!labels.includes(option) && option.startsWith(SETUP_MANAGER_PREFIX)) {
          const name = option.slice(SETUP_MANAGER_PREFIX.length);
          if (!window.SetupManagerAPI?.canLoadTeam(name)) {
              console.log(`[BA Automation] Setup Manager has no usable team "${name}" on this map - using Auto-setup`);
              return autoSetupButton();
          }
          return {
              click() {
                  if (window.SetupManagerAPI?.loadTeam(name)) {
                      console.log(`[BA Automation] Loaded Setup Manager team "${name}"`);
                      return;
                  }
                  console.warn(`[BA Automation] Setup Manager team "${name}" failed to load - using Auto-setup`);
                  autoSetupButton()?.click();
              }
          };
      }

      // Better Setups is still preparing this map's private setup (it starts on navigation): report "not
      // there yet" so the retry loop waits, instead of finding a grey button and using Auto-setup.
      if (window.BetterSetupsAPI?.isPrivateRunsPending?.(option)) return null;

      const setupButton = Array.from(document.querySelectorAll('button')).find((button) => {
          const text = button.textContent.trim();
          return text === `Setup (${option})` || text === `Save (${option})`;
      });
      if (!setupButton) {
          console.log(`[BA Automation] Better Setups button not found for: ${option}`);
          return null;
      }
      if (hasSavedSetup(setupButton)) return setupButton;
      console.log(`[BA Automation] "${option}" has no saved setup on this map - using Auto-setup`);
      return autoSetupButton();
  }

  function readAutomatorConfig() {
      const automator = window.bestiaryAutomator;
      if (typeof automator?.getConfig === 'function') return automator.getConfig();
      try {
          return JSON.parse(localStorage.getItem('bestiary-automator-config') || 'null');
      } catch (_) {
          return null;
      }
  }

  function isDocumentHidden() {
      return typeof document !== 'undefined' &&
          (document.hidden === true || document.visibilityState === 'hidden');
  }

  /**
   * Checks element visibility
   * @param {Element} el - The element to check
   * @returns {boolean} True if the element is visible
   */
  function isElementVisible(el) {
      if (!el || el.disabled) return false;
      return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  }

  /**
   * Whether an autoplay session is going on, the pauses between two battles included ("refilling" = the game's own
   * Stamina Refill is using a potion). The board has no isRunning / autoplayRunning field.
   * @param {Object} [context] - Board context; read from the game when omitted
   * @returns {boolean}
   */
  function isAutoplaySessionRunning(context) {
      const board = context || globalThis.state?.board?.getSnapshot?.()?.context;
      return board?.mode === 'autoplay' && ['running', 'refilling'].includes(board.autoplay?.state);
  }

  /**
   * Stamina cost of one battle on the selected floor. Multi-floor maps (e.g. most raids) have no room.staminaCost, only
   * one per floor. Every mod that waits for or refills stamina must use this number, or they wait for each other.
   * @returns {number} 0 when unknown
   */
  function getSelectedFloorStaminaCost() {
      const board = globalThis.state?.board?.getSnapshot?.()?.context;
      const room = board?.selectedMap?.selectedRoom;
      return Number(room?.floorRules?.[board?.floor ?? 0]?.staminaCost ?? room?.staminaCost) || 0;
  }

  window.BAAutomation = {
    getStaminaFromGameState,
    onStaminaChange,
    getRegionsWithRoomsInOrder,
    getRealRegionName,
    attachSettingsListRowHover,
    shouldPreferGameStateStamina,
    createStyledInput,
    createStyledButton,
    createCustomStyledButton,
    getAvailableSetupOptions,
    getSetupTeamsByMap,
    resolveSetupOption,
    fillSetupSelect,
    findSetupButton,
    readAutomatorConfig,
    isDocumentHidden,
    isElementVisible,
    isAutoplaySessionRunning,
    getSelectedFloorStaminaCost
  };
})();

/**
 * `window.BAStore`: buys one Stamina Potion (Supreme) from the game's store. This spends Beast Coins, a real-money
 * currency, so every path to a request goes through buyStaminaPotion() and its checks. It buys only while the player has
 * automatic buying on, which Mod Settings > Store switches on after a confirmation.
 * No request is ever repeated. Details: docs/game_internals.md, "Buying stamina potions".
 */
(function () {
  'use strict';
  if (window.BAStore) return; // a second copy would forget mustReload

  const STORAGE_KEY = 'ba-store'; // { autoBuy, limit, autoBuys: [time, ...], price }; in BACKUP_SKIP_KEYS: a backup must not carry the consent
  const PRICE = 15; // Beast Coins; tools/check-inventory-items.mjs compares it with the game. `price` in storage: what was paid instead
  const DEFAULT_LIMIT = 5; // automatic purchases in any 24 hours; the player can change it
  const MAX_LIMIT = 50; // a typing mistake must not allow hundreds
  const POTION_KEYS = ['stamina1', 'stamina2', 'stamina3', 'stamina4', 'stamina5'];
  const DAY_MS = 24 * 60 * 60 * 1000;
  const AUTO_GAP_MS = 5 * 60 * 1000; // a full refill lasts longer: needing another one sooner means something is wrong
  const REQUEST_TIMEOUT_MS = 20000;
  let busy = false;
  // The local potion count may be wrong (purchase with unknown outcome, failed potion use). Only a reload gets the
  // server's count, so nothing is bought until then.
  let mustReload = false;

  const playerContext = () => globalThis.state?.player?.getSnapshot?.()?.context;

  // Always read from storage: another tab may have bought. Unreadable storage counts as "off", an unreadable list of
  // purchases as "limit reached". A time in the future (clock set back) still counts.
  function readState() {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch (_) { /* off */ }
    const list = saved?.autoBuys ?? [];
    const valid = Array.isArray(list) && list.every(Number.isFinite);
    const autoBuys = valid ? list.filter((time) => Date.now() - time < DAY_MS) : Array(MAX_LIMIT).fill(Date.now());
    const limit = Number.isInteger(saved?.limit) && saved.limit >= 1 && saved.limit <= MAX_LIMIT ? saved.limit : DEFAULT_LIMIT;
    const price = Number.isInteger(saved?.price) && saved.price > 0 ? saved.price : PRICE;
    return { autoBuy: saved?.autoBuy === true, limit, autoBuys, price };
  }

  const listeners = new Set();
  function notify() {
    listeners.forEach((callback) => {
      try { callback(); } catch (error) { console.error('[BA Store] Change listener failed:', error); }
    });
  }
  // Another tab changed it (key null: storage was cleared). BAStore lives as long as the page, so this is never removed.
  window.addEventListener('storage', (event) => { if (event.key === STORAGE_KEY || event.key === null) notify(); });

  /** Calls back when anything getInfo() reports, except the player's own coins and potions, changed. Returns the unsubscribe function. */
  function onChange(callback) {
    listeners.add(callback);
    return () => listeners.delete(callback);
  }

  function writeState(changes) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readState(), ...changes }));
    notify();
  }

  /** `potions` and `coins` are null while the player state is not loaded. */
  function getInfo() {
    const player = playerContext();
    const { autoBuy, limit, autoBuys, price } = readState();
    return {
      price,
      dailyLimit: limit,
      maxLimit: MAX_LIMIT,
      autoBuy,
      autoBought: autoBuys.length,
      lastAutoBuy: Math.max(0, ...autoBuys),
      coins: Number.isFinite(player?.coin) ? player.coin : null,
      potions: player?.inventory ? POTION_KEYS.reduce((sum, key) => sum + (Number(player.inventory[key]) || 0), 0) : null
    };
  }

  function setAutoBuy(on) {
    writeState({ autoBuy: on === true });
    console.log(`[BA Store] Automatic stamina potion purchase ${on === true ? 'on' : 'off'}`);
  }

  /** Raising it while automatic buying is on needs the player's confirmation first. */
  function setDailyLimit(value) {
    const limit = Math.max(1, Math.min(MAX_LIMIT, Math.floor(Number(value)) || 1));
    writeState({ limit });
    console.log(`[BA Store] At most ${limit} automatic purchases in 24 hours`);
  }

  /** The local potion count can no longer be trusted: buy nothing until the page is reloaded. */
  function requireReload(reason) {
    if (!mustReload) console.warn(`[BA Store] No purchases until the page is reloaded: ${reason}`);
    mustReload = true;
    notify();
  }

  /** Why a purchase is not possible now, or null. */
  function getBlocker() {
    if (mustReload) return 'reload';
    if (!navigator.locks) return 'not-ready';
    const info = getInfo();
    if (info.potions === null || info.coins === null) return 'not-ready';
    if (info.potions > 0) return 'has-potions';
    if (info.coins < info.price) return 'no-coins';
    if (!info.autoBuy) return 'auto-off';
    if (info.autoBought >= info.dailyLimit) return 'limit';
    if (Date.now() - info.lastAutoBuy < AUTO_GAP_MS) return 'too-soon';
    return null;
  }

  async function requestPurchase() {
    const blocker = getBlocker();
    if (blocker) return { ok: false, reason: blocker };
    const { autoBuys, price } = readState();
    try {
      // Counted before the request: a reload or lost answer can then never lead to more than the limit.
      // Storage that cannot be written throws here, before anything is spent.
      writeState({ autoBuys: [...autoBuys, Date.now()] });
      if (readState().autoBuys.length !== autoBuys.length + 1) throw new Error('the purchase count could not be saved');
      const response = await fetch('/api/trpc/store.buyStamina5?batch=1', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'X-Game-Version': String(globalThis.state?.GAME_VERSION ?? '1')
        },
        credentials: 'include',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        body: JSON.stringify({ '0': { json: 1 } })
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json())?.[0]?.result?.data?.json;
      if (!(data?.inventoryDiff?.stamina5 > 0) || !Number.isFinite(data.coinDiff)) throw new Error('unexpected answer');

      globalThis.state.player.trigger.setState({
        fn: (prev) => {
          const inventory = { ...prev.inventory };
          for (const [key, change] of Object.entries(data.inventoryDiff)) {
            inventory[key] = Math.max(0, (Number(inventory[key]) || 0) + Number(change));
          }
          return { ...prev, inventory, coin: prev.coin + data.coinDiff };
        }
      });
      const spent = -data.coinDiff;
      console.log(`[BA Store] Bought 1 stamina potion for ${spent} Beast Coins`);
      // The player agreed to another price: they have to be asked again, now with the real one
      const priceChanged = spent !== price;
      if (priceChanged) {
        console.error(`[BA Store] The stamina potion cost ${spent} Beast Coins instead of ${price}`);
        writeState({ autoBuy: false, price: spent });
      }
      return { ok: true, spent, priceChanged };
    } catch (error) {
      console.error('[BA Store] Stamina potion purchase failed:', error);
      requireReload('a purchase failed, its outcome is unknown');
      setAutoBuy(false);
      return { ok: false, reason: 'failed' };
    }
  }

  /**
   * @returns {Promise<{ok: boolean, spent?: number, priceChanged?: boolean, reason?: string}>} reason: 'busy',
   *   'reload', 'not-ready', 'has-potions', 'no-coins', 'auto-off', 'limit', 'too-soon' or 'failed' (outcome unknown:
   *   automatic buying is off, and nothing can be bought until a reload)
   */
  async function buyStaminaPotion() {
    const blocker = busy ? 'busy' : getBlocker();
    if (blocker) return { ok: false, reason: blocker };
    busy = true;
    try {
      // One purchase at a time over all tabs, so the daily count cannot be passed
      return await navigator.locks.request('ba-store-buy', { ifAvailable: true },
        (lock) => (lock ? requestPurchase() : { ok: false, reason: 'busy' }));
    } finally {
      busy = false;
    }
  }

  window.BAStore = { getInfo, setAutoBuy, setDailyLimit, getBlocker, requireReload, onChange, buyStaminaPotion };
})();

/**
 * `window.BASetupBar.setVisible(show)`: shows or hides the game's stored-setups bar (Mod Settings, "show setup labels").
 * Applied here at load from the saved setting, so the bar does not flash before the mods have run. A stylesheet rule
 * also covers bars React renders later.
 */
(function () {
  if (window.BASetupBar) return;

  var STYLE_ID = 'ba-hide-setup-bar';

  function setVisible(show) {
    var style = document.getElementById(STYLE_ID);
    if (show) {
      if (style) style.remove();
      return;
    }
    if (style) return;
    style = document.createElement('style');
    style.id = STYLE_ID;
    // Exact class attribute: other game rows carry these four classes plus more.
    style.textContent = 'div[class="mb-2 flex items-center gap-2"] { display: none !important; }';
    (document.head || document.documentElement).appendChild(style);
  }

  window.BASetupBar = { setVisible: setVisible };

  var saved = null;
  try {
    saved = JSON.parse(localStorage.getItem('better-ui-config'));
  } catch (error) {
    console.warn('[BASetupBar] Could not read the saved setting:', error);
  }
  setVisible(!!(saved && saved.showSetupLabels)); // Mod Settings hides the bar by default
})();

/**
 * `window.BAPanel.attach(panel, options)`: drag, edge/corner resize and keep-in-viewport for a fixed-position mod
 * panel. Pointer capture keeps move/up events on the pressed element, so mouse and touch work and there are no
 * document listeners to leak.
 *
 *   dragHandle   element that moves the panel (presses on its buttons and form fields are ignored)
 *   dragIgnore   selector for other parts of the drag handle that must not move the panel
 *   limits       () => ({ minWidth, maxWidth, minHeight, maxHeight }), read on each resize; omit for no resizing
 *   resizeLabel  accessible name of the resize grips
 *   onSave       ({ left, top, width?, height? }) after a drag, a resize or a viewport correction
 *
 * Returns { clamp, destroy }: clamp() pulls a visible panel back into the viewport (also runs on window resize);
 * destroy() removes the grips and the window listener.
 */
(function () {
  if (window.BAPanel) return;

  var DIRECTIONS = ['n', 'e', 's', 'w', 'ne', 'se', 'sw', 'nw'];
  var NOT_DRAGGABLE = 'button, input, select, textarea, a, label, [data-dir]';

  function between(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  // `edge` pulls the grips out over the panel's own border, where players grab.
  function gripCss(dir, edge) {
    // Fingers need wider grips than a mouse pointer.
    var touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    var bar = touch ? 16 : 8;
    var corner = touch ? 26 : 12;
    var css = 'position:absolute;z-index:10001;background:transparent;user-select:none;touch-action:none;cursor:' + dir + '-resize;';
    var out = -edge + 'px;';
    var vertical = (dir.indexOf('n') >= 0 ? 'top:' : 'bottom:') + out;
    var horizontal = (dir.indexOf('w') >= 0 ? 'left:' : 'right:') + out;
    if (dir === 'n' || dir === 's') return css + 'height:' + bar + 'px;width:100%;left:0;' + vertical;
    if (dir === 'e' || dir === 'w') return css + 'width:' + bar + 'px;height:100%;top:0;' + horizontal;
    return css + 'width:' + corner + 'px;height:' + corner + 'px;' + vertical + horizontal;
  }

  /** Calls onMove(dx, dy) while the primary pointer is held on `el`, then onEnd() if it moved. */
  function trackPointer(el, accepts, onStart, onMove, onEnd) {
    var origin = null;
    var moved = false;
    function down(e) {
      if (e.button !== 0 || !accepts(e)) return;
      origin = { x: e.clientX, y: e.clientY };
      moved = false;
      el.setPointerCapture(e.pointerId);
      // Not preventDefault: that would also swallow the mousedown that closes open menus and confirm buttons.
      document.body.style.userSelect = 'none';
      onStart();
    }
    function move(e) {
      if (!origin) return;
      moved = true;
      onMove(e.clientX - origin.x, e.clientY - origin.y);
    }
    function end() {
      if (!origin) return;
      origin = null;
      document.body.style.userSelect = '';
      onEnd(moved);
    }
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
    return function () {
      end();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      el.removeEventListener('lostpointercapture', end);
    };
  }

  function attach(panel, options) {
    var onSave = options.onSave;
    var start = null;
    var detach = [];
    var grips = [];

    function position() {
      return { left: Math.round(parseFloat(panel.style.left) || 0), top: Math.round(parseFloat(panel.style.top) || 0) };
    }

    // A panel anchored by `right` would stretch once `left` is set, so release it.
    function place(left, top) {
      panel.style.left = left + 'px';
      panel.style.top = top + 'px';
      panel.style.right = 'auto';
    }

    function moveTo(left, top) {
      place(between(left, 0, window.innerWidth - panel.offsetWidth), between(top, 0, window.innerHeight - panel.offsetHeight));
    }

    function remember() {
      start = panel.getBoundingClientRect();
    }

    // On a phone the viewport can be narrower than the panel's minimum: limits and size follow the viewport.
    var minWidthCss = panel.style.minWidth;
    var minHeightCss = panel.style.minHeight;

    var dragHandle = options.dragHandle;
    var ignored = options.dragIgnore ? NOT_DRAGGABLE + ', ' + options.dragIgnore : NOT_DRAGGABLE;
    var previousTouchAction = dragHandle.style.touchAction;
    dragHandle.style.touchAction = 'none';
    detach.push(trackPointer(
      dragHandle,
      function (e) { return !e.target.closest(ignored); },
      remember,
      function (dx, dy) { moveTo(start.left + dx, start.top + dy); },
      function (moved) { if (moved && panel.isConnected) onSave(position()); }
    ));

    if (options.limits) {
      DIRECTIONS.forEach(function (dir) {
        var grip = document.createElement('div');
        grip.className = 'resize-handle resize-handle-' + dir;
        grip.setAttribute('data-dir', dir);
        grip.setAttribute('aria-label', (options.resizeLabel || 'Resize') + ' ' + dir);
        grip.style.cssText = gripCss(dir, parseFloat(panel.style.borderTopWidth) || 0);
        panel.appendChild(grip);
        grips.push(grip);
        detach.push(trackPointer(
          grip,
          function () { return true; },
          function () {
            remember();
            panel.classList.add('resizing');
          },
          function (dx, dy) {
            var limit = options.limits();
            limit = {
              minWidth: Math.min(limit.minWidth, window.innerWidth),
              maxWidth: limit.maxWidth,
              minHeight: Math.min(limit.minHeight, window.innerHeight),
              maxHeight: limit.maxHeight
            };
            var width = start.width;
            var height = start.height;
            var left = start.left;
            var top = start.top;
            if (dir.indexOf('e') >= 0) width = between(start.width + dx, limit.minWidth, limit.maxWidth);
            if (dir.indexOf('s') >= 0) height = between(start.height + dy, limit.minHeight, limit.maxHeight);
            // Left and top edges keep the opposite edge fixed, also once the size hits a limit.
            if (dir.indexOf('w') >= 0) {
              width = between(start.width - dx, limit.minWidth, limit.maxWidth);
              left = start.left + start.width - width;
            }
            if (dir.indexOf('n') >= 0) {
              height = between(start.height - dy, limit.minHeight, limit.maxHeight);
              top = start.top + start.height - height;
            }
            panel.style.width = width + 'px';
            panel.style.height = height + 'px';
            place(left, top);
          },
          function (moved) {
            panel.classList.remove('resizing');
            if (!moved || !panel.isConnected) return;
            var saved = position();
            saved.width = Math.round(parseFloat(panel.style.width) || panel.offsetWidth);
            saved.height = Math.round(parseFloat(panel.style.height) || panel.offsetHeight);
            onSave(saved);
          }
        ));
      });
    }

    // Shrinks a panel that is larger than the viewport (phone, rotated screen) and restores its own minimum later.
    function fitToViewport() {
      var vw = window.innerWidth;
      var vh = window.innerHeight;
      if (minWidthCss) panel.style.minWidth = Math.min(parseFloat(minWidthCss), vw) + 'px';
      if (minHeightCss) panel.style.minHeight = Math.min(parseFloat(minHeightCss), vh) + 'px';
      if (panel.offsetWidth > vw) panel.style.width = vw + 'px';
      if (panel.offsetHeight > vh) panel.style.height = vh + 'px';
    }

    function clamp() {
      if (!panel.isConnected || panel.style.display === 'none') return;
      fitToViewport();
      var rect = panel.getBoundingClientRect();
      var left = between(rect.left, 0, Math.max(0, window.innerWidth - panel.offsetWidth));
      var top = between(rect.top, 0, Math.max(0, window.innerHeight - panel.offsetHeight));
      if (left === rect.left && top === rect.top) return;
      place(left, top);
      onSave(position());
    }
    window.addEventListener('resize', clamp);

    return {
      clamp: clamp,
      destroy: function () {
        window.removeEventListener('resize', clamp);
        detach.forEach(function (remove) { remove(); });
        detach = [];
        grips.forEach(function (grip) { grip.remove(); });
        grips = [];
        dragHandle.style.touchAction = previousTouchAction;
      }
    };
  }

  window.BAPanel = { attach: attach };
})();

/**
 * `window.BASpeedrun`: what can be raced in the Speedrun tab of Challenges, for that tab and for the timer
 * (content/speedrun.js). `maps` are in playing order.
 * A run ends with the last map, and the shortest time wins. With `limitMs` it ends at the latest when that time is up.
 * With `exitAfter` the player can end it with a button once that map is won; its time then runs until that click.
 * With `mapScore` the most maps win, and between equals the shortest time: it is the score of one map, and has to be at
 * least as much as the longest time that a run can take.
 * The runs are saved under `challenges/speedrun/<id>`, which needs its own Firebase rule first. An id has only a-z, 0-9
 * and "-".
 * `name` is shown as it is; `nameKey` is the locale key of a name that is translated.
 */
(function () {
  if (window.BASpeedrun) return;

  // The maps that every account can play, in unlock order: each one unlocks the next. No raids, events or expansions.
  const ROOKGAARD = {
    rkswrs: 'Sewers', rkwht: 'Wheat Field', rkevgr: 'Evergreen Fields', rkwlf: "Wolf's Den", rkhny: 'Honeyflower Tower',
    rkspdr: 'Spider Lair', rkgblnb: 'Goblin Bridge', rkgblnt: 'Goblin Temple', rkminom: 'Minotaur Mage Room',
    rksklt: 'Rotten Graveyard', rkktn: 'Katana Quest'
  };
  const CARLIN = {
    crbrd: 'City Boardgames', crswrs: 'Carlin Sewers', crmnks: 'Isle of Kings', crghst1: 'Ghostlands Surface',
    crghst2: 'Ghostlands Library', crghst3: 'Ghostlands Ritual Site', crdhll: 'Demon Skeleton Hell',
    crzth: "Zathroth's Throne", crdmn: 'Demonrage Seal', crbnsh: "Banshee's Last Room"
  };
  const FOLDA = {
    fboat: 'Folda Boat', fentr: 'Cave Entrance', fwater: 'Frozen Aquifer', fawar: "Alawar's Vault", fvega: 'Vega Mountain',
    fsant: 'Santa Claus Home'
  };
  const AB_DENDRIEL = {
    abmaze: 'Hedge Maze', abwasp: "Ab'Dendriel Hive", abbane: 'Elvenbane', abgobl: 'Femor Hills', ofbed: 'Orcish Barracks',
    offire: 'The Orc King Hall'
  };
  const KAZORDOON = {
    kof: 'Orc Fortress Outskirts', kfarm: 'The Farms', kpub: 'Dwarven Brewery', khub: 'Mine Hub',
    kking: "Emperor Kruzak's Treasure Room", klab: "Mad Technomancer's Lab"
  };
  const VENORE = {
    vbridge: 'Dwarven Bridge', vwyda: "Wyda's House", vblood: 'A Secluded Herb', vamaz: 'Amazon Camp', vhole: 'Dragon Lair',
    vcor1: 'Corym Base Lounge', vtorn: 'Shadowthorn'
  };
  const ANKRAHMUN = {
    ankoas: 'Darama Oasis', ankkit: "Pierre's Kitchen", anksca: 'Mother of Scarabs Lair', anktom: 'Tomb Raver',
    ankser: 'Serpentine Tower Basement'
  };
  const EDRON = {
    edwood: 'Edron Wilderness', edcow: 'Stonehome Cave', edvamp: 'Bloody Crypt', edcyc: 'Cyclopolis Lodging',
    edbpit: "Titan's Pit", edbehe: 'The Behemoth Quest', edpike: 'Cake Drake Party', edinq: 'Inquisition Entrance',
    edanni: 'The Annihilator Quest'
  };

  const ALL = { ...ROOKGAARD, ...CARLIN, ...FOLDA, ...AB_DENDRIEL, ...KAZORDOON, ...VENORE, ...ANKRAHMUN, ...EDRON };

  window.BASpeedrun = {
    categories: [
      { id: 'rookgaard', name: 'Rookgaard', maps: ROOKGAARD },
      {
        id: 'minutes10', name: 'Time Limit', nameKey: 'mods.challenges.speedrun.timeLimit', limitMs: 10 * 60 * 1000,
        mapScore: 10 * 60 * 1000, maps: ALL
      },
      {
        id: 'maphunter', name: 'Map Hunter', nameKey: 'mods.challenges.speedrun.mapHunter', exitAfter: 'crbrd',
        mapScore: 1e9, maps: ALL
      }
    ],
    /** One number that ranks the runs of a category with `mapScore`, higher is better. The Firebase rule checks it. */
    score: (category, maps, time) => maps * category.mapScore - time,
    /** For sort(): the better run first. */
    compare: (category) => (category.mapScore ? (a, b) => b.score - a.score : (a, b) => a.time - b.time),
    /** The best 100 runs. One player can hold several of them, so more are read than shown. */
    query: (category) => (category.mapScore ? '?orderBy=%22score%22&limitToLast=100' : '?orderBy=%22time%22&limitToFirst=100')
  };
})();
