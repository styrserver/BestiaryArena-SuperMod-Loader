// Polyfill for Chrome and Firefox WebExtensions
if (typeof window.browser === 'undefined') {
  window.browser = window.chrome;
}

// Firefox WebExtensions API
if (typeof browserAPI === 'undefined') {
  var browserAPI = (typeof browser !== 'undefined') ? browser : (typeof chrome !== 'undefined' ? chrome : null);
}

(function installLoaderErrorReporting() {
  if (window.__BA_LOADER_ERROR_HOOKS__) return;
  window.__BA_LOADER_ERROR_HOOKS__ = true;

  // Console proxying, uncaught-error capture and log-level handling all live in
  // content/ba-logger.js, which is injected into this MAIN world before this
  // file. Here we only expose the mod-facing reporting API on top of the same
  // window postMessage channel that ba-logger.js and injector.js already use.
  function reportLoaderError(entry) {
    try {
      if (globalThis.BestiaryLogger?.record) {
        globalThis.BestiaryLogger.record(entry);
        return;
      }
      window.postMessage({
        from: 'BA_LOADER_ERROR',
        entry: {
          ts: Date.now(),
          level: entry.level || 'error',
          source: entry.source || 'page',
          message: entry.message || '',
          detail: entry.detail
        }
      }, '*');
    } catch {
      // ignore
    }
  }

  window.BestiaryLoaderErrorLog = {
    report(source, message, detail, level = 'error') {
      reportLoaderError({
        level,
        source,
        message: String(message),
        detail: detail != null ? String(detail) : undefined
      });
    }
  };
})();

// Game-shipped icons (https://bestiaryarena.com/assets/icons/<name>.png) used instead of OS emoji.
window.BANativeIcon = window.BANativeIcon || {
  // Native pixel sizes [w, h]; icons are not square, so never force width = height.
  sizes: { exclamationmark: [4, 9], yes: [12, 9], no: [10, 8], goldpile: [12, 12], beastcoin: [12, 12], stamina5: [32, 32], "rune-recycle": [32, 32], "star-tier": [9, 10], speed: [11, 11], fight: [18, 16], autoplay: [9, 10], stamina: [8, 12], highscore: [11, 11], creature: [10, 10], "nickname-change": [32, 32], "star-tier-awaken": [9, 10], info: [11, 11], "shell-count": [11, 11], "match-count": [11, 11], "mini-stamina": [10, 12], codex: [32, 32], taskrank: [10, 10], map: [10, 10] },
  url(name) { return "https://bestiaryarena.com/assets/icons/" + name + ".png"; },
  // size = target height-ish in px: small icons scale by a whole number, large ones shrink to fit.
  dims(name, size = 16) {
    const [w, h] = this.sizes[name] || [size, size];
    const m = Math.max(w, h);
    const k = m >= size ? size / m : Math.max(1, Math.round(size / m));
    return [Math.round(w * k), Math.round(h * k)];
  },
  html(name, size = 16, gap = 0) {
    const [w, h] = this.dims(name, size);
    return '<img src="' + this.url(name) + '" width="' + w + '" height="' + h + '" alt="" style="width:' + w + 'px;height:' + h + 'px;image-rendering:pixelated;vertical-align:middle;display:inline-block;flex-shrink:0;' + (gap ? 'margin-right:' + gap + 'px;' : '') + '">';
  },
  el(name, size = 16, gap = 0) {
    const [w, h] = this.dims(name, size);
    const img = document.createElement("img");
    img.src = this.url(name);
    img.width = w;
    img.height = h;
    img.alt = "";
    img.style.cssText = "width:" + w + "px;height:" + h + "px;image-rendering:pixelated;vertical-align:middle;display:inline-block;flex-shrink:0;" + (gap ? "margin-right:" + gap + "px;" : "");
    return img;
  },
  // Text with a warning sign (U+26A0) as DOM nodes: each sign becomes the game's exclamation icon.
  textNodes(text, size = 14, gap = 4) {
    const parts = String(text ?? '').split(/\s*\u26A0\uFE0F?\s*/);
    const nodes = [];
    parts.forEach((part, i) => {
      if (i > 0) nodes.push(this.el('exclamationmark', size, gap));
      if (part) nodes.push(document.createTextNode(part));
    });
    return nodes;
  },
  setText(element, text, size = 14, gap = 4) {
    element.replaceChildren(...this.textNodes(text, size, gap));
  },
  // Plain text with the warning sign removed (tooltips, modal bodies that cannot hold an icon)
  stripWarning(text) {
    return String(text ?? '').replace(/\s*\u26A0\uFE0F?\s*/g, ' ').trim();
  }
};

// The game's serverSide.profilePageData API only matches a player name in its exact case, while the profile
// page route matches any case. Run every name a user typed through BAPlayerName.resolve() before looking it
// up. An unknown name or a failed request returns the typed name, so the caller's "not found" still applies.
// Gene panel shown when hovering a creature: used by Mod Settings (inventory) and Autoscroller (shinies found).
window.BAGeneHover = window.BAGeneHover || (() => {
  function statRow(label, value, maxValue, barColor = 'rgb(96, 192, 96)') {
    const statRow = document.createElement('div');
    statRow.setAttribute('data-transparent', 'false');
    statRow.className = 'pixel-font-16 whitespace-nowrap text-whiteRegular';

    const topRow = document.createElement('div');
    topRow.className = 'flex justify-between';

    const labelSpan = document.createElement('span');
    labelSpan.textContent = label;
    topRow.appendChild(labelSpan);

    const valueSpan = document.createElement('span');
    valueSpan.className = 'text-right text-whiteExp';
    valueSpan.style.width = '3ch';
    valueSpan.textContent = value.toString();
    topRow.appendChild(valueSpan);

    statRow.appendChild(topRow);

    const barRow = document.createElement('div');
    barRow.className = 'relative';

    const barOuter = document.createElement('div');
    barOuter.className = 'frame-pressed-1 relative h-1 w-full overflow-hidden border border-solid border-black bg-black gene-stats-bar-filled';
    barOuter.style.animationDelay = '700ms';

    const barFillWrap = document.createElement('div');
    barFillWrap.className = 'absolute left-0 top-0 flex h-full w-full';

    const barFill = document.createElement('div');
    barFill.className = 'h-full shrink-0';
    const percentage = Math.min(100, Math.max(0, (value / maxValue) * 100));
    barFill.style.width = `${percentage}%`;
    barFill.style.background = barColor;

    barFillWrap.appendChild(barFill);
    barOuter.appendChild(barFillWrap);

    const barRight = document.createElement('div');
    barRight.className = 'absolute left-full top-1/2 z-[201] -translate-y-1/2';
    barRight.style.display = 'block';

    const skillBar = document.createElement('div');
    skillBar.className = 'relative text-skillBar';

    const spill1 = document.createElement('div');
    spill1.className = 'spill-particles absolute left-full h-px w-0.5 bg-current';
    const spill2 = document.createElement('div');
    spill2.className = 'spill-particles-2 absolute left-full h-px w-0.5 bg-current';

    skillBar.appendChild(spill1);
    skillBar.appendChild(spill2);
    barRight.appendChild(skillBar);

    barRow.appendChild(barOuter);
    barRow.appendChild(barRight);
    statRow.appendChild(barRow);

    return statRow;
  }

  // The game's own genes tooltip hard-codes these labels in English on every locale, so they stay English.
  function rows(monster) {
    return [
      ['Hitpoints', 'hp'],
      ['Attack', 'ad'],
      ['Ability Power', 'ap'],
      ['Armor', 'armor'],
      ['Magic Resist', 'magicResist']
    ].map(([label, key]) => statRow(label, monster[key] || 0, 20));
  }

  function position(tooltip, anchor) {
    const rect = anchor.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();

    let left = rect.right + 8;
    let top = rect.top;

    if (left + tooltipRect.width > window.innerWidth - 8) {
      left = rect.left - tooltipRect.width - 8;
    }
    if (top + tooltipRect.height > window.innerHeight - 8) {
      top = window.innerHeight - tooltipRect.height - 8;
    }
    if (top < 8) top = 8;

    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  }

  let active = null; // { anchor, box, showTimer, watchTimer }

  function hide() {
    if (!active) return;
    clearTimeout(active.showTimer);
    clearInterval(active.watchTimer);
    active.box?.remove();
    active = null;
  }

  function show(anchor, monster, header) {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483000;pointer-events:none;';
    const content = document.createElement('div');
    content.className = 'frame-pressed-1 surface-dark flex shrink-0 flex-col gap-1.5 px-2 py-1 pb-2';
    if (header) content.appendChild(header());
    content.append(...rows(monster));
    box.appendChild(content);
    document.body.appendChild(box);
    position(box, anchor);
    active.box = box;
    // No mouseleave arrives when the anchor is removed or moves away under a still pointer.
    active.watchTimer = setInterval(() => {
      if (!anchor.isConnected || !anchor.matches(':hover')) hide();
    }, 250);
  }

  /** Show the genes of `monster` (flat hp/ad/ap/armor/magicResist) while hovering `anchor`. header() returns an optional top node. */
  function attach(anchor, monster, header) {
    anchor.addEventListener('mouseenter', () => {
      hide();
      active = { anchor, showTimer: setTimeout(() => show(anchor, monster, header), 150) };
    });
    anchor.addEventListener('mouseleave', () => {
      if (active?.anchor === anchor) hide();
    });
  }

  return { rows, position, attach };
})();

window.BAPlayerName = window.BAPlayerName || {
  async resolve(typed) {
    const name = String(typed || '').trim();
    if (!name) return name;
    try {
      // The x-nextjs-data header makes the page route answer with its JSON instead of HTML.
      const response = await fetch('https://bestiaryarena.com/profile/' + encodeURIComponent(name), {
        headers: { 'x-nextjs-data': '1' }
      });
      if (!response.ok) return name;
      const data = await response.json();
      return data?.pageProps?.pageData?.name || name;
    } catch (error) {
      console.warn('[BAPlayerName] Could not resolve player name:', error);
      return name;
    }
  }
};

// The player's character as the game's own animated `sprite` component. The server renders any look as a sheet at
//   https://api.bestiaryarena.com/sprites/<version>/playerLook/<outfit>-<head>-<body>-<legs>-<feet>-<mount>/{idle,moving}.png
// (mount 0 = none). Columns are the directions north, east, south, west; rows are the animation frames
// (idle 1 row, moving 8 rows of 300 ms). The game's `.sprite.outfit` CSS picks the column from the direction class
// and scales by --zoomFactor.
window.BAPlayerSprite = window.BAPlayerSprite || (() => {
  const SIZE = 64;
  const VERSION_FALLBACK = '1.815cd7ca5119';
  const MOVING_FRAMES_MS = [300, 300, 300, 300, 300, 300, 300, 300];
  const RELOAD_MS = 60000;
  const animations = new WeakMap(); // img -> running frame animation
  let lastLoad = null; // { name, at, promise }

  async function fetchLook(name) {
    try {
      const url = `https://bestiaryarena.com/api/trpc/serverSide.profilePageData?batch=1&input=${encodeURIComponent(JSON.stringify({ 0: { json: name } }))}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json())?.[0]?.result?.data?.json;
      if (json?.outfitId == null) return null;
      return {
        name,
        outfitId: json.outfitId,
        head: json.head, body: json.body, legs: json.legs, feet: json.feet,
        mountId: json.mountId ?? null
      };
    } catch (error) {
      console.warn('[BAPlayerSprite] Could not load the outfit:', error);
      return null;
    }
  }

  // The outfit the server has for `name` (exact case), not the live player state, so local-only Outfiter outfits,
  // which the server cannot draw, never show up. Resolves null on failure; asks at most once a minute per name.
  function loadLook(name) {
    if (lastLoad?.name !== name || Date.now() - lastLoad.at >= RELOAD_MS) {
      lastLoad = { name, at: Date.now(), promise: fetchLook(name) };
    }
    return lastLoad.promise;
  }

  // The sprite version and the moving frame timings are the server's: read them from the live king's sprite.
  function readKingSprite() {
    try {
      const reigns = globalThis.state?.raids?.getSnapshot?.()?.context?.kingOfTheHill;
      for (const reign of reigns || []) {
        const sprite = (reign.holder?.king ?? reign.holder?.defaultKing)?.sprite;
        const version = sprite?.idle?.src?.match(/\/sprites\/([^/]+)\/playerLook\//)?.[1];
        if (version) return { version, movingFramesMs: sprite.moving?.frameDurationsMs };
      }
    } catch (_) { /* fall through to the defaults */ }
    return null;
  }

  function sheets(p) {
    const live = readKingSprite();
    const version = live?.version || VERSION_FALLBACK;
    const movingFrames = Array.isArray(live?.movingFramesMs) && live.movingFramesMs.length > 1
      ? live.movingFramesMs : MOVING_FRAMES_MS;
    const look = [p.outfitId, p.head, p.body, p.legs, p.feet, p.mountId ?? 0].join('-');
    const base = `https://api.bestiaryarena.com/sprites/${version}/playerLook/${look}`;
    return {
      key: `${version}/${look}/${movingFrames.join(',')}`,
      idle: { src: `${base}/idle.png`, frames: [0] },
      moving: { src: `${base}/moving.png`, frames: movingFrames }
    };
  }

  // Same markup as the game's sprite component; setPose() fills it in.
  function create() {
    const sprite = document.createElement('div');
    sprite.className = 'sprite outfit pointer-events-none';
    const viewport = document.createElement('div');
    viewport.className = 'viewport';
    const img = document.createElement('img');
    img.className = 'actor spritesheet';
    img.alt = '';
    viewport.appendChild(img);
    sprite.appendChild(viewport);
    return { sprite, img };
  }

  // state: 'idle' | 'moving'. All moving frames are squeezed into one step of stepMs.
  function setPose(sprite, sheet, state, direction, stepMs) {
    const img = sprite.querySelector('img');
    sprite.className = `sprite outfit pointer-events-none ${state} ${direction}`;
    sprite.style.setProperty('--size', `${SIZE}px`);
    sprite.style.setProperty('--sWidth', `${4 * SIZE}px`);
    sprite.style.setProperty('--sHeight', `${sheet.frames.length * SIZE}px`);
    if (img.getAttribute('src') !== sheet.src) img.src = sheet.src;
    animations.get(img)?.cancel();
    animations.delete(img);
    if (sheet.frames.length < 2) return;
    const total = sheet.frames.reduce((sum, ms) => sum + ms, 0);
    const step = (i) => `translateY(${-100 * i / sheet.frames.length}%)`;
    let at = 0;
    const keyframes = sheet.frames.map((ms, i) => {
      const frame = { offset: at / total, transform: step(i), easing: 'step-end' };
      at += ms;
      return frame;
    });
    keyframes.push({ offset: 1, transform: step(sheet.frames.length - 1) });
    animations.set(img, img.animate(keyframes, { duration: stepMs, iterations: Infinity }));
  }

  return { loadLook, sheets, create, setPose };
})();

// BEGIN BASpriteSrc
// Since the King of the Hill update the game gives every item / effect / missile sprite image its own src
// (/assets/ITEM/{id}.webp) and its stylesheet no longer maps those ids to files. Mods copy the game's markup
// (<div class="sprite item id-N"><div class="viewport"><img class="spritesheet">) without a src, so those images
// draw as broken icons. BASpriteSrc fills the src in from the id-N class, exactly as the game does. Outfit images
// (class "actor") still draw through the game's CSS and are never touched; an image that already has a src (the
// game's own, or one a mod set) is left alone. Mods need no change: the observer covers every site.
window.BASpriteSrc = window.BASpriteSrc || (() => {
  const FOLDERS = { item: 'ITEM', effect: 'EFFECT', missile: 'MISSILE' };
  // The game's own limits: a higher id is a custom sprite that its CSS draws, with no file here (a src would be a 404).
  const MAX_ID = { item: 999969, effect: 999, missile: 999 };
  const MARK = 'data-ba-src'; // set on the images this helper filled in, so a re-scan may update them
  let observer = null;

  function urlFor(img) {
    const sprite = img && img.closest ? img.closest('.sprite') : null;
    if (!sprite) return null;
    const kind = Object.keys(FOLDERS).find((name) => sprite.classList.contains(name));
    let id = null;
    for (const name of sprite.classList) {
      const match = /^id-(\d+)$/.exec(name);
      if (match) { id = match[1]; break; }
    }
    return kind && id && Number(id) <= MAX_ID[kind] ? `/assets/${FOLDERS[kind]}/${id}.webp` : null;
  }

  // True when the image got a new src.
  function fix(img) {
    if (!img || img.tagName !== 'IMG' || !img.classList.contains('spritesheet') || img.classList.contains('actor')) return false;
    const current = img.getAttribute('src');
    if (current && !img.hasAttribute(MARK)) return false;
    const url = urlFor(img);
    if (!url && current) { // filled in here earlier, now a custom sprite
      img.removeAttribute('src');
      img.removeAttribute(MARK);
      return true;
    }
    if (!url || current === url) return false;
    img.setAttribute('src', url);
    img.setAttribute(MARK, '1');
    return true;
  }

  // Fixes `root` (an image) or every image below it; returns how many changed.
  function scan(root) {
    if (!root || root.nodeType !== 1) return 0;
    if (root.tagName === 'IMG') return fix(root) ? 1 : 0;
    let changed = 0;
    root.querySelectorAll('img.spritesheet').forEach((img) => { if (fix(img)) changed++; });
    return changed;
  }

  function start() {
    if (observer || typeof MutationObserver !== 'function' || !document.documentElement) return;
    observer = new MutationObserver((records) => {
      for (const record of records) record.addedNodes.forEach(scan);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    scan(document.documentElement);
  }

  function stop() {
    if (observer) observer.disconnect();
    observer = null;
  }

  start();
  return { urlFor, fix, scan, start, stop };
})();
// END BASpriteSrc

// Shared look for floating mod panels (Hunt Analyzer, Awaken Tracker, ...). The look comes from the game's own
// classes (frame-1, frame-pressed-1, surface-*, pixel-font-14, text-*); BAPanelStyle only holds the class strings
// and the layout CSS. Usage: BAPanelStyle.ensureStyles(); shell.className = 'ba-panel-shell';
// frame.className = BAPanelStyle.classes.frame; section.className = BAPanelStyle.classes.inset;
// button.className = BAPanelStyle.classes.button.
window.BAPanelStyle = window.BAPanelStyle || (() => {
  const STYLE_ID = 'ba-panel-style';
  const BUTTON = 'focus-style-visible flex items-center justify-center tracking-wide text-whiteRegular ' +
    'disabled:cursor-not-allowed disabled:text-whiteDark/60 disabled:grayscale-50 frame-1 active:frame-pressed-1 ' +
    'surface-regular gap-1 px-2 py-0.5 pb-[3px] pixel-font-14';
  const ICON_PATHS = {
    x: ['M18 6 6 18', 'm6 6 12 12'],
    minus: ['M5 12h14'],
    plus: ['M5 12h14', 'M12 5v14'],
    'arrow-right': ['M5 12h14', 'm12 5 7 7-7 7'],
    'arrow-left': ['m12 19-7-7 7-7', 'M19 12H5'],
    'arrow-down': ['M12 5v14', 'm19 12-7 7-7-7'],
    'chevron-down': ['m6 9 6 6 6-6'],
    'chevron-up': ['m18 15-6-6-6 6'],
    columns: ['M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'M12 3v18'],
    rows: ['M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'M3 12h18'],
    clock: ['M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z', 'M12 6v6l4 2']
  };
  const CSS = `
    .ba-panel-shell {
      position: fixed;
      /* Above Autoseller auto badges (100) and board UI (z-1..z-10), below native game context menus (z-modals = 200). */
      z-index: 150;
      overflow: visible;
      box-sizing: border-box;
      padding: 0;
      margin: 0;
    }
    .ba-panel-shell > .ba-panel-container {
      position: relative;
      width: 100%;
      height: 100%;
      box-sizing: border-box;
      padding: 0;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.6);
    }
    /* Separators between panel sections must keep their height when the column is squeezed (tab switches) */
    .ba-panel-container .separator:not(.flex-1) {
      flex: 0 0 auto;
    }
    .ba-scroll-viewport {
      scrollbar-width: none;
      -ms-overflow-style: none;
    }
    .ba-scroll-viewport::-webkit-scrollbar {
      display: none;
    }
    .ba-search-bar {
      margin: 0;
    }
    /* Grid row for search fields, dropdowns and buttons: every control gets the same 25px height and a column.
       Set grid-template-columns inline; add .ba-span-all to a control that should fill the whole row. */
    .ba-form-row {
      display: grid;
      gap: 6px;
      align-items: center;
    }
    .ba-form-row > * {
      min-width: 0;
      box-sizing: border-box;
    }
    .ba-form-row > .ba-span-all {
      grid-column: 1 / -1;
    }
    .ba-form-row > .ba-dd {
      display: block;
      width: 100%;
    }
    .ba-form-row > .ba-search-bar {
      height: 25px;
    }
    .ba-form-row > .ba-search-bar > * {
      height: 100%;
      margin-bottom: 0;
    }
    .ba-form-row > .ba-panel-button {
      height: 25px;
    }
    .ba-dd {
      position: relative;
      display: inline-block;
    }
    .ba-dd-button {
      height: 25px; /* same as the Go to map button */
      cursor: pointer;
      width: 100%;
      min-width: 0;
      box-sizing: border-box;
      text-align: left;
      display: flex;
      justify-content: space-between;
      align-items: center;
      overflow: hidden;
    }
    .ba-dd-label {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .ba-dd-arrow {
      flex: 0 0 auto;
      font-size: 10px;
    }
    .ba-dd-menu {
      position: absolute;
      top: 100%;
      left: 0;
      right: 0;
      z-index: 100;
      display: none;
      overflow: hidden;
    }
    .ba-dd-menu[data-open="true"] {
      display: block;
    }
    .ba-dd-option {
      padding: 4px 8px;
      cursor: pointer;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .ba-dd-option[data-selected="true"] {
      color: rgb(248, 200, 16);
    }
    .ba-dd-option[data-selected="false"]:hover,
    .ba-dd-option:focus-visible {
      background-color: rgba(255, 255, 255, 0.1);
      outline: none;
    }
    /* While a resize grip is dragged (class set by ba-shared.js): drop the costly paint effects. */
    .ba-panel-shell.resizing {
      user-select: none;
    }
    .ba-panel-shell.resizing .ba-scroll-viewport * {
      text-shadow: none !important;
      filter: none !important;
    }
    .ba-panel-shell.resizing > .ba-panel-container {
      box-shadow: none;
      pointer-events: none;
    }
    /* Native scrollbar kept for lists that need their own scroller: thin and neutral. */
    .ba-scroll-native,
    .ba-scroll-native *:not(.ba-scroll-viewport) {
      scrollbar-width: thin;
      scrollbar-color: rgba(255, 255, 255, 0.3) rgba(0, 0, 0, 0.35);
    }
    /* Shared form controls (add the class to a checkbox or number input): square inset checkbox and number
       field in the game's look. !important so they win over a mod's older inline border/background/font styles. */
    .ba-check {
      -webkit-appearance: none !important;
      appearance: none !important;
      flex-shrink: 0;
      width: 16px !important;
      height: 16px !important;
      margin: 0;
      cursor: pointer;
      background-color: #1e2023 !important;
      border: 1px solid !important;
      border-color: #171717 #767676 #767676 #171717 !important;
      border-radius: 0 !important;
    }
    .ba-check:focus-visible {
      outline: none;
      box-shadow: 0 0 0 2px rgb(160, 160, 255);
    }
    .ba-check:checked {
      background-image: linear-gradient(#98c379, #98c379);
      background-size: 8px 8px;
      background-position: center;
      background-repeat: no-repeat;
    }
    .ba-check:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    /* Dark so it stands out on dark rows; frame, text, focus, invalid and disabled looks are the game's own. */
    .ba-num,
    .ba-select,
    .ba-cfg-row > select,
    .ba-cfg-row > input[type="color"] {
      box-sizing: border-box;
      background: #1e2023 !important;
      border: 1px solid !important;
      border-color: #171717 #767676 #767676 #171717 !important;
      border-radius: 0 !important;
      color: rgb(192, 192, 192) !important;
    }
    .ba-num:focus,
    .ba-select:focus,
    .ba-cfg-row > select:focus,
    .ba-cfg-row > input[type="color"]:focus {
      outline: none;
      box-shadow: 0 0 0 2px rgb(160, 160, 255);
    }
    .ba-num {
      -moz-appearance: textfield;
      appearance: textfield;
      text-align: center;
      font-weight: normal !important;
      font-size: 14px !important;
      padding: 0 4px;
    }
    .ba-num:out-of-range,
    .ba-num[aria-invalid="true"] {
      color: rgb(255, 102, 102) !important;
    }
    .ba-num:disabled {
      background: repeating-conic-gradient(#363636 0 25%, #44444477 0 50%) 0 0 / 2px 2px !important;
      color: rgba(192, 192, 192, 0.5) !important;
      cursor: not-allowed;
    }
    /* Native <select> in the game's look. Set --ba-select-color inline for a colored value. */
    .ba-select {
      height: 25px;
      min-width: 0;
      padding: 0 4px !important;
      color: var(--ba-select-color, rgb(192, 192, 192)) !important;
      font-size: 14px !important;
      font-weight: normal !important;
      cursor: pointer;
    }
    .ba-select > option {
      background: #1e2023;
      color: rgb(192, 192, 192);
    }
    .ba-select:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    /* Right-click menu (BAPanelStyle.contextMenu) */
    .ba-menu-overlay {
      position: fixed;
      inset: 0;
      pointer-events: auto;
    }
    .ba-menu {
      position: fixed;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 2px;
      width: max-content;
      max-width: calc(100vw - 16px);
      max-height: calc(100vh - 16px);
      padding: 2px;
      line-height: 17px;
      pointer-events: auto;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.6);
    }
    .ba-menu-title {
      flex: 0 0 auto;
      padding: 3px 8px;
      text-align: center;
      overflow-wrap: anywhere;
    }
    .ba-menu-body {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 6px;
      overflow: auto;
    }
    .ba-menu-body > .ba-panel-button,
    .ba-menu-footer > .ba-panel-button {
      min-height: 25px;
    }
    .ba-menu-footer {
      flex: 0 0 auto;
      display: flex;
      justify-content: center;
      gap: 4px;
      padding: 2px;
    }
    .ba-menu-footer > .ba-panel-button {
      min-width: 58px;
    }
    .ba-menu-check {
      display: flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
    }
    .ba-menu-field {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .ba-num::-webkit-inner-spin-button,
    .ba-num::-webkit-outer-spin-button {
      -webkit-appearance: none;
      margin: 0;
    }
    /* Tab bar and close button helpers (BAPanelStyle.tabBar / closeButton) */
    .ba-panel-tabs {
      display: flex;
      gap: 2px;
      margin: 0 2px;
      flex: 0 0 auto;
      min-width: 0;
    }
    .ba-panel-tabs .ba-panel-tab {
      flex: 1 1 auto;
      min-width: max-content;
      height: 25px;
    }
    .ba-panel-tabs .ba-panel-tab.active {
      color: rgb(248, 200, 16);
    }
    /* Runs chart (BARunsChart): fixed-size bars; one column per floor, or one for all runs */
    .ba-runs-chart-title {
      padding: 2px 6px;
      text-align: center;
      white-space: nowrap;
    }
    .ba-runs-chart {
      display: flex;
      gap: 4px;
      width: max-content;
      padding: 4px 6px;
    }
    .ba-runs-chart-column {
      min-width: 14px;
      text-align: center;
    }
    .ba-runs-chart-bars {
      display: flex;
      align-items: flex-end;
      justify-content: center;
      gap: 4px;
      height: 120px;
    }
    .ba-runs-chart-bar {
      flex: 0 0 8px;
      min-height: 20px;
      cursor: pointer;
    }
    .ba-runs-chart-bar:hover { filter: brightness(1.35); }
    .ba-panel-shell .ba-panel-close {
      height: 19px;
      margin: 0;
      padding: 0 6px;
      flex-shrink: 0;
    }
    /* Touch screens: larger tap targets for the shared controls. */
    @media (pointer: coarse) {
      .ba-panel-shell .ba-panel-close {
        height: 30px;
        min-width: 34px;
      }
      .ba-panel-tabs .ba-panel-tab {
        height: 34px;
      }
      .ba-panel-shell .ba-panel-button {
        min-height: 30px;
      }
      .ba-form-row > .ba-panel-button,
      .ba-form-row > .ba-search-bar,
      .ba-dd-button {
        height: 32px;
      }
    }
    .ba-panel-shell .ba-panel-button {
      display: flex;
      align-items: center;
      justify-content: center;
      white-space: nowrap;
      box-sizing: border-box;
      cursor: pointer;
    }
    /* Mod settings windows (api.ui.createConfigPanel / createConfigSection / createConfigRow) */
    .ba-cfg-content {
      line-height: 17px; /* whole pixels: a fractional window height blurs the frame of a bottom-anchored window */
    }
    .ba-cfg-section + .ba-cfg-section {
      margin-top: 4px;
    }
    .ba-cfg-title {
      padding: 1px 6px 2px;
    }
    .ba-cfg-row {
      display: flex;
      align-items: center;
      gap: 6px;
      min-height: 25px;
      padding: 1px 6px;
      box-sizing: border-box;
    }
    .ba-cfg-row[hidden] {
      display: none;
    }
    .ba-cfg-row > label,
    .ba-cfg-row > .ba-cfg-text {
      flex: 1 1 0;
      min-width: 0;
      overflow-wrap: anywhere;
      padding: 3px 0;
    }
    .ba-cfg-row > label {
      cursor: pointer;
    }
    .ba-cfg-row.ba-cfg-indent {
      padding-left: 16px;
    }
    .ba-cfg-icon {
      display: inline-flex;
      flex: 0 0 auto;
      margin-left: 6px;
      cursor: help;
    }
    .ba-cfg-icon[hidden] {
      display: none;
    }
    .ba-cfg-muted {
      color: #a9b0bc;
    }
    .ba-cfg-content a,
    .ba-cfg-footer a {
      color: #61afef;
      text-decoration: underline;
    }
    .ba-cfg-warning {
      margin-top: 6px;
      color: #ff7b6b;
    }
    .ba-cfg-row > .ba-num {
      width: 64px;
      height: 21px;
      flex: 0 0 auto;
    }
    .ba-cfg-row > select {
      height: 21px;
      min-width: 0;
      max-width: 60%;
      padding: 0 4px;
      font: inherit;
      cursor: pointer;
    }
    .ba-cfg-row > input[type="color"] {
      width: 40px;
      height: 21px;
      flex: 0 0 auto;
      padding: 1px;
      cursor: pointer;
    }
    .ba-cfg-row > input[type="range"] {
      flex: 1 1 0;
      min-width: 60px;
      accent-color: #98c379;
    }
    .ba-cfg-footer {
      display: flex;
      line-height: 17px;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 6px;
    }
    .ba-cfg-footer-note {
      flex: 1 1 0;
      min-width: 120px;
    }
    @media (pointer: coarse) {
      .ba-cfg-row {
        min-height: 34px;
      }
      .ba-cfg-footer .ba-panel-button {
        min-height: 30px;
      }
    }
  `;
  return {
    classes: {
      shell: 'ba-panel-shell',
      frame: 'ba-panel-container frame-1 surface-regular pixel-font-14 text-whiteRegular',
      inset: 'frame-pressed-1 surface-dark',
      button: 'ba-panel-button ' + BUTTON,
      // The game's green (start / confirm), red (stop / delete) and blue button variants
      buttonPrimary: 'ba-panel-button ' + BUTTON.replace('frame-1 active:frame-pressed-1 surface-regular', 'frame-1-green active:frame-pressed-1-green surface-green'),
      buttonDanger: 'ba-panel-button ' + BUTTON.replace('frame-1 active:frame-pressed-1 surface-regular', 'frame-1-red active:frame-pressed-1-red surface-red'),
      buttonInfo: 'ba-panel-button ' + BUTTON.replace('frame-1 active:frame-pressed-1 surface-regular', 'frame-1-blue active:frame-pressed-1-blue surface-blue')
    },
    // Close (X) button in the game's button look. onClick receives the click event.
    closeButton({ title = '', onClick, className = '' } = {}) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `ba-panel-close ${className} ${this.classes.button}`.replace(/\s+/g, ' ').trim();
      this.setIcon(button, 'x');
      if (title) {
        button.title = title;
        button.setAttribute('aria-label', title);
      }
      if (onClick) button.addEventListener('click', onClick);
      return button;
    },
    // Active tab = pressed frame (frame-pressed-1) and gold text; others raised (frame-1).
    setTabActive(button, active) {
      button.classList.toggle('active', active);
      button.classList.toggle('frame-1', !active);
      button.classList.toggle('frame-pressed-1', active);
    },
    // Tab bar of game buttons. tabs: [{ id, label, buttonId?, className?, title? }]. onSelect(id) fires on click;
    // the caller owns the state and calls setActive(id) (or setTabActive per button). Returns { bar, buttons, setActive }.
    tabBar(tabs, { className = '', onSelect, active = null } = {}) {
      const bar = document.createElement('div');
      bar.className = `ba-panel-tabs ${className}`.trim();
      const buttons = {};
      for (const tab of tabs) {
        const button = document.createElement('button');
        button.type = 'button';
        if (tab.buttonId) button.id = tab.buttonId;
        button.className = `ba-panel-tab ${tab.className || ''} ${this.classes.button}`.replace(/\s+/g, ' ').trim();
        button.dataset.tab = tab.id;
        button.textContent = tab.label;
        if (tab.title) button.title = tab.title;
        if (onSelect) {
          button.addEventListener('click', (event) => {
            event.stopPropagation();
            onSelect(tab.id);
          });
        }
        buttons[tab.id] = button;
        bar.appendChild(button);
      }
      const setActive = (id) => {
        for (const [tabId, button] of Object.entries(buttons)) this.setTabActive(button, tabId === id);
      };
      if (active) setActive(active);
      return { bar, buttons, setActive };
    },
    // The game's own divider line (as in the Codex section headers)
    separator(extraClass = '') {
      const sep = document.createElement('div');
      sep.setAttribute('role', 'none');
      sep.className = ('separator ' + extraClass).trim();
      return sep;
    },
    // Codex-style header: separator, title element, separator. Returns { header, title }; fill in title.
    titledSeparator(titleClass = 'shrink-0 text-whiteRegular') {
      const header = document.createElement('div');
      header.className = 'pixel-font-14 flex items-center gap-2 pt-1';
      const title = document.createElement('h3');
      title.className = titleClass;
      title.style.margin = '0';
      title.style.fontWeight = 'normal';
      header.append(this.separator('my-0 min-w-0 flex-1'), title, this.separator('my-0 min-w-0 flex-1'));
      return { header, title };
    },
    // The game's own small line icons (lucide paths), 11px like its buttons
    setIcon(element, name, size = 11) {
      const NS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('width', String(size));
      svg.setAttribute('height', String(size));
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '2');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
      svg.setAttribute('aria-hidden', 'true');
      for (const d of ICON_PATHS[name]) {
        const path = document.createElementNS(NS, 'path');
        path.setAttribute('d', d);
        svg.appendChild(path);
      }
      element.replaceChildren(svg);
    },
    // List box: pressed dark frame around a scrollArea that fills the free height of a flex column
    insetList(content) {
      const scroll = this.scrollArea(content);
      scroll.style.flex = '1 1 0%';
      scroll.style.minHeight = '0';
      const frame = document.createElement('div');
      frame.className = this.classes.inset;
      frame.style.cssText = 'flex: 1 1 0%; min-width: 0; min-height: 0; display: flex; flex-direction: column;';
      frame.appendChild(scroll);
      return frame;
    },
    // Scroll area with the game's own scrollbar (same markup as the Codex lists): frame-1 track,
    // pixel handle, 12px gutter. The browser scrollbar is hidden by .ba-scroll-viewport.
    // Give the returned root flex:1 / min-height:0 (or a max-height) so the viewport can scroll.
    scrollArea(content, { maxHeight, horizontal = false } = {}) {
        // The same scroller works on either axis
        const axis = horizontal
            ? { client: 'clientWidth', scroll: 'scrollWidth', offset: 'scrollLeft', pointer: 'clientX', start: 'left', size: 'width', gutter: 'paddingBottom', move: px => `translate3d(${px}px, 0px, 0px)` }
            : { client: 'clientHeight', scroll: 'scrollHeight', offset: 'scrollTop', pointer: 'clientY', start: 'top', size: 'height', gutter: 'paddingRight', move: px => `translate3d(0px, ${px}px, 0px)` };
        const orientation = horizontal ? 'horizontal' : 'vertical';
        const root = document.createElement('div');
        root.className = 'relative overflow-hidden';
        root.style.display = 'flex';
        root.style.flexDirection = 'column';
        if (maxHeight) root.style.maxHeight = maxHeight;
    
        const viewport = document.createElement('div');
        viewport.className = 'ba-scroll-viewport';
        viewport.style.flex = '1 1 auto';
        viewport.style.minHeight = '0';
        viewport.style.overflowX = horizontal ? 'scroll' : 'hidden';
        viewport.style.overflowY = horizontal ? 'hidden' : 'scroll';
        viewport.appendChild(content);
    
        const bar = document.createElement('div');
        bar.setAttribute('data-orientation', orientation);
        bar.className = `scrollbar-element frame-1 surface-dark flex touch-none select-none border-0 ${horizontal ? 'flex-col' : 'w-3'}`;
        bar.style.cssText = horizontal
            ? 'position: absolute; left: 0; right: 0; bottom: 0; height: 12px; display: none;'
            : 'position: absolute; top: 0; right: 0; bottom: 0; display: none;';
        const thumb = document.createElement('div');
        thumb.setAttribute('data-orientation', orientation);
        thumb.className = `relative flex-1 scrollbar-${orientation}`;
        thumb.style.cursor = 'pointer';
        bar.appendChild(thumb);
    
        const metrics = () => {
            const view = viewport[axis.client];
            const total = viewport[axis.scroll];
            const thumbH = total > view ? Math.max(30, (view * view) / total) : view;
            return { view, total, thumbH, travel: Math.max(0, view - thumbH) };
        };
        let shown = null;
        let gutter = null;
        let thumbHeight = null;
        let thumbTop = null;
        const apply = () => {
            frame = 0;
            // Track and gutter only while there is something to scroll
            const { view, total, thumbH, travel } = metrics();
            const scrollable = total > view + 1;
            const range = total - view;
            const top = range > 0 ? Math.round((viewport[axis.offset] / range) * travel) : 0;
            // Only touch the DOM when a value changed: every write can re-flow the whole list
            if (scrollable !== shown) {
                shown = scrollable;
                bar.style.display = scrollable ? 'flex' : 'none';
            }
            const nextGutter = scrollable ? '12px' : '0px';
            if (nextGutter !== gutter) {
                gutter = nextGutter;
                root.style[axis.gutter] = nextGutter;
            }
            if (thumbH !== thumbHeight) {
                thumbHeight = thumbH;
                thumb.style[axis.size] = `${thumbH}px`;
            }
            if (top !== thumbTop) {
                thumbTop = top;
                thumb.style.transform = axis.move(top);
            }
        };
        // At most one measure per frame, so resizing the panel does not force a layout per event
        let frame = 0;
        const update = () => {
            if (!frame) frame = requestAnimationFrame(apply);
        };
        viewport.addEventListener('scroll', update);
        // Content and viewport size both move the handle
        // The first measure runs before the paint, so the bar and its gutter never appear a frame late
        const observer = new ResizeObserver(() => (shown === null ? apply() : update()));
        observer.observe(viewport);
        observer.observe(content);
    
        bar.addEventListener('mousedown', (e) => {
            if (e.target === thumb) return;
            const { view, total, thumbH, travel } = metrics();
            if (total <= view || travel <= 0) return;
            const y = e[axis.pointer] - bar.getBoundingClientRect()[axis.start] - thumbH / 2;
            viewport[axis.offset] = (Math.min(Math.max(y, 0), travel) / travel) * (total - view);
        });
        thumb.addEventListener('mousedown', (e) => {
            e.preventDefault();
            const startPos = e[axis.pointer];
            const startTop = viewport[axis.offset];
            const { view, total, travel } = metrics();
            // Document listeners live only for the length of one drag
            const onMove = (ev) => {
                if (travel > 0) viewport[axis.offset] = startTop + ((ev[axis.pointer] - startPos) / travel) * (total - view);
            };
            const onUp = () => {
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
            };
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        });
    
        root.append(viewport, bar);
        return root;
    },
    // Game-style search field: 21px bar in a pressed frame (the gray input alone vanishes on dark panels), small
    // clear button. Typing never reaches the game's
    // hotkeys. onInput(value) fires on every change. Returns { bar, input, clearButton, setQuery }.
    // The placeholder is the short shared "Search..." so it fits narrow columns; what can be searched goes in `title`.
    searchInput({ placeholder = '', title = '', clearTitle = '', value = '', id = '', onInput } = {}) {
      const bar = document.createElement('div');
      bar.className = 'ba-search-bar frame-pressed-1 flex h-[21px] focus-within:ring-2 focus-within:ring-messageOut';

      const input = document.createElement('input');
      input.type = 'text';
      if (id) input.id = id;
      input.className = 'focus-style-visible pixel-font-16 bg-grayRegular p-1 py-0.5 text-whiteRegular placeholder:text-whiteDark/60 w-full rounded-none !ring-transparent';
      const searchText = window.BestiaryModAPI?.i18n?.t('common.search');
      // t() returns the key itself until the translations are loaded
      input.placeholder = placeholder || (searchText && searchText !== 'common.search' ? searchText : 'Search...');
      if (title) input.title = title;
      input.spellcheck = false;
      input.autocomplete = 'off';
      input.value = value;

      const clearButton = document.createElement('button');
      clearButton.type = 'button';
      clearButton.className = 'focus-style-visible flex items-center justify-center tracking-wide text-whiteRegular disabled:cursor-not-allowed disabled:text-whiteDark/60 disabled:grayscale-50 frame-1 active:frame-pressed-1 surface-regular gap-1 px-2 py-0.5 pb-[3px] pixel-font-14';
      this.setIcon(clearButton, 'x');
      clearButton.title = clearTitle;
      clearButton.setAttribute('aria-label', clearTitle);
      clearButton.disabled = !input.value;

      const setQuery = (next) => {
        input.value = next;
        clearButton.disabled = !next;
        if (onInput) onInput(next);
      };
      input.addEventListener('input', () => setQuery(input.value));
      // Clearing fires a real input event, so mods that listen on the input (not onInput) reset their filter too
      const clearQuery = () => {
        if (input.disabled) return;
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      };
      clearButton.addEventListener('click', () => {
        clearQuery();
        input.focus();
      });
      ['keydown', 'keyup', 'keypress'].forEach((type) => {
        input.addEventListener(type, (event) => {
          event.stopPropagation();
          if (type === 'keydown' && event.key === 'Escape' && input.value) clearQuery();
        });
      });

      bar.append(input, clearButton);
      return { bar, input, clearButton, setQuery };
    },
    // Game-style dropdown (button + frame-pressed menu with the game scrollbar). Options come from
    // getOptions() -> [{ value, label }] on every open. onOpen() runs before opening (close sibling
    // dropdowns there); the caller closes all of them on a document click. optionData(value) may return
    // extra dataset entries. Returns { element, close, populate, syncLabel }.
    dropdown({ idPrefix, tooltip, getOptions, getSelected, getLabel, onSelect, onOpen, flex, maxWidth, optionData }) {
      const container = document.createElement('div');
      container.className = 'ba-dd';
      if (flex) container.style.flex = flex;
      if (maxWidth) container.style.minWidth = '100px';

      const button = document.createElement('button');
      if (idPrefix) button.id = `${idPrefix}-button`;
      button.className = 'ba-dd-button focus-style-visible tracking-wide text-whiteRegular frame-1 active:frame-pressed-1 surface-regular gap-1 px-2 py-0.5 pb-[3px] pixel-font-14';
      button.title = tooltip;
      button.setAttribute('aria-haspopup', 'listbox');
      button.setAttribute('aria-expanded', 'false');
      if (maxWidth) button.style.maxWidth = maxWidth;

      const labelSpan = document.createElement('span');
      if (idPrefix) labelSpan.id = `${idPrefix}-label`;
      labelSpan.className = 'ba-dd-label';

      const arrow = document.createElement('span');
      if (idPrefix) arrow.id = `${idPrefix}-arrow`;
      arrow.className = 'ba-dd-arrow';
      this.setIcon(arrow, 'chevron-down');

      const menu = document.createElement('div');
      if (idPrefix) menu.id = `${idPrefix}-menu`;
      menu.className = 'ba-dd-menu frame-pressed-1 surface-dark';
      menu.setAttribute('role', 'listbox');

      const menuList = document.createElement('div');
      menu.appendChild(this.scrollArea(menuList, { maxHeight: '200px' }));

      button.append(labelSpan, arrow);
      container.append(button, menu);

      const syncLabel = () => {
        const label = getLabel(getSelected());
        labelSpan.textContent = label;
        button.title = `${tooltip}: ${label}`;
      };
      const setOpen = (open) => {
        menu.dataset.open = open ? 'true' : 'false';
        this.setIcon(arrow, open ? 'chevron-up' : 'chevron-down');
        button.setAttribute('aria-expanded', open ? 'true' : 'false');
      };
      const close = () => setOpen(false);
      const populate = () => {
        const selected = getSelected();
        menuList.replaceChildren(...getOptions().map(({ value, label }) => {
          const option = document.createElement('div');
          option.className = 'ba-dd-option pixel-font-14 text-whiteRegular';
          option.setAttribute('role', 'option');
          option.textContent = label;
          option.title = label;
          if (optionData) Object.assign(option.dataset, optionData(value));
          option.dataset.selected = value === selected ? 'true' : 'false';
          option.setAttribute('aria-selected', option.dataset.selected);
          option.addEventListener('click', (e) => {
            e.stopPropagation();
            close();
            onSelect(value);
          });
          return option;
        }));
      };

      // The button goes away with its panel, so element-scoped listeners cannot leak
      button.addEventListener('click', (e) => {
        e.stopPropagation();
        if (onOpen) onOpen();
        if (menu.dataset.open === 'true') {
          close();
        } else {
          populate();
          setOpen(true);
        }
      });
      button.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') close();
      });

      syncLabel();
      populate();
      return { element: container, close, populate, syncLabel };
    },
    // Right-click menu in the game's look: titled frame, body, footer. Closes on Escape, a press outside, or
    // close(); onClose runs once. Only the menu gets the Escape / press, never the window behind it.
    // `anchor` keeps the menu beside an element when the browser is resized. Parts a mod adds to <body>
    // (its own drop-down lists) need data-ba-menu-part so that using them does not close the menu.
    // Fill `body`, then call place(). Returns { overlay, menu, body, footer, button, check, field, place, closeMenu }.
    contextMenu({ x, y, title = '', zIndex = 9998, minWidth = 0, width = '', anchor = null, onClose } = {}) {
      this.ensureStyles();
      const overlay = document.createElement('div');
      overlay.className = 'ba-menu-overlay';
      overlay.style.zIndex = String(zIndex);

      const menu = document.createElement('div');
      menu.className = 'ba-menu frame-1 surface-regular pixel-font-14 text-whiteRegular';
      menu.style.zIndex = String(zIndex + 1);
      if (minWidth) menu.style.minWidth = `${minWidth}px`;
      if (width) menu.style.width = width;
      if (title) {
        const heading = document.createElement('div');
        heading.className = `ba-menu-title ${this.classes.inset} pixel-font-16 text-whiteBrightest`;
        heading.textContent = title;
        menu.appendChild(heading);
      }
      const body = document.createElement('div');
      body.className = `ba-menu-body ${this.classes.inset}`;
      const footer = document.createElement('div');
      footer.className = 'ba-menu-footer';
      menu.append(body, footer);

      const anchorRect = anchor?.getBoundingClientRect?.();
      const offset = anchorRect && (anchorRect.width || anchorRect.height)
        ? { x: x - anchorRect.left, y: y - anchorRect.top }
        : null;
      const place = () => {
        footer.style.display = footer.childElementCount ? '' : 'none';
        let left = x;
        let top = y;
        if (offset && anchor.isConnected) {
          const rect = anchor.getBoundingClientRect();
          left = rect.left + offset.x;
          top = rect.top + offset.y;
        }
        const pad = 8;
        menu.style.left = `${Math.round(Math.max(pad, Math.min(left, window.innerWidth - menu.offsetWidth - pad)))}px`;
        menu.style.top = `${Math.round(Math.max(pad, Math.min(top, window.innerHeight - menu.offsetHeight - pad)))}px`;
      };

      let closed = false;
      const closeMenu = () => {
        if (closed) return;
        closed = true;
        window.removeEventListener('keydown', onKey, true);
        document.removeEventListener('pointerdown', onOutside, true);
        window.removeEventListener('resize', place);
        window.visualViewport?.removeEventListener('resize', place);
        overlay.remove();
        menu.remove();
        if (onClose) onClose();
      };
      const onKey = (event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        closeMenu();
      };
      // Windows that sit above the overlay
      const onOutside = (event) => {
        const target = event.target;
        if (target === overlay || menu.contains(target) || target.closest?.('[data-ba-menu-part]')) return;
        closeMenu();
      };
      // The overlay goes away on click, not on press, so the press cannot reach what is under it
      for (const type of ['click', 'contextmenu']) {
        overlay.addEventListener(type, (event) => {
          event.preventDefault();
          closeMenu();
        });
      }
      for (const element of [overlay, menu]) {
        for (const type of ['pointerdown', 'mousedown', 'click', 'contextmenu', 'focusin']) {
          element.addEventListener(type, (event) => event.stopPropagation());
        }
      }
      window.addEventListener('keydown', onKey, true);
      document.addEventListener('pointerdown', onOutside, true);
      window.addEventListener('resize', place);
      window.visualViewport?.addEventListener('resize', place);
      document.body.append(overlay, menu);

      // tone: '' | 'primary' (green) | 'danger' (red) | 'info' (blue). Goes to the body; pass { parent: footer } for the bottom row.
      const button = (label, onClick, { tone = '', parent = body } = {}) => {
        const element = document.createElement('button');
        element.type = 'button';
        element.className = this.classes[{ primary: 'buttonPrimary', danger: 'buttonDanger', info: 'buttonInfo' }[tone] || 'button'];
        element.textContent = label;
        element.addEventListener('click', onClick);
        parent.appendChild(element);
        return element;
      };
      // Checkbox row; returns the <input>. The text may be a string or a node.
      const check = (label, checked, onChange) => {
        const row = document.createElement('label');
        row.className = 'ba-menu-check';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.className = 'ba-check';
        input.checked = !!checked;
        if (onChange) input.addEventListener('change', () => onChange(input.checked));
        row.append(input, label);
        body.appendChild(row);
        return input;
      };
      // Label above a control
      const field = (label, control) => {
        const row = document.createElement('label');
        row.className = 'ba-menu-field';
        row.append(label, control);
        body.appendChild(row);
        return control;
      };
      place();
      return { overlay, menu, body, footer, button, check, field, place, closeMenu };
    },
    // The one spacing for grids of 34px item/creature slots (inventory, Hunt Analyzer, pickers): 34px cells,
    // 4px gaps, left aligned, as many columns as fit. autoRows:false lets cells size their own rows.
    slotGrid({ rowGap = '4px', autoRows = true, columns = 0 } = {}) {
      const grid = document.createElement('div');
      grid.style.display = 'grid';
      grid.style.gridTemplateColumns = `repeat(${columns || 'auto-fill'}, 34px)`;
      grid.style.justifyContent = 'start';
      grid.style.columnGap = '4px';
      grid.style.rowGap = rowGap;
      if (autoRows) grid.style.gridAutoRows = '34px';
      return grid;
    },
    // Inner width of n slot columns (for sizing a column that holds a slotGrid)
    slotGridWidth(n) {
      return n * 34 + (n - 1) * 4;
    },
    ensureStyles() {
      let el = document.getElementById(STYLE_ID);
      if (!el) {
        el = document.createElement('style');
        el.id = STYLE_ID;
        el.textContent = CSS;
        document.head.appendChild(el);
      }
      return el;
    }
  };
})();
// Mods also use the shared classes (ba-select, ba-num, ba-check, ba-form-row) without calling a helper first
// Chart of battle runs, shared by Board Analyzer and Manual Runner: one bar per run, as tall as its ticks, with
// buttons to sort by run order, time or rank. Text is in common.runsChart.
// create({ runs, t, onBarClick, byFloor }) returns the chart's element. runs: [{ number, ticks, grade, rankPoints,
// completed, skipped?, seed?, floor? }]; onBarClick(run) gets the clicked run; byFloor groups the run order by floor.
window.BARunsChart = window.BARunsChart || (() => {
  const MAX_BARS = 1000;
  // S+ goes from gold to dark red, one step per rank point below the best
  const S_PLUS_COLORS = ['#FFD700', '#FFA500', '#FF8C00', '#FF6347', '#FF4500', '#FF0000', '#DC143C', '#8B0000'];
  const COLORS = { win: '#4CAF50', loss: '#e74c3c', skipped: '#9b59b6' };
  const GRADES = ['S+', 'S', 'A', 'B', 'C', 'D', 'E', 'F'];

  const sPlusColor = (rankPoints, best) =>
    S_PLUS_COLORS[Math.min(Math.max(best - (rankPoints || 0), 0), S_PLUS_COLORS.length - 1)];
  const bestSPlus = (runs) =>
    runs.reduce((best, run) => (run.completed && run.grade === 'S+' ? Math.max(best, run.rankPoints || 0) : best), 0);

  // Wins first, then skipped runs, then losses
  const outcome = (run) => (run.completed ? 0 : run.skipped ? 1 : 2);
  const gradeOrder = (run) => (GRADES.indexOf(run.grade) + GRADES.length + 1) % (GRADES.length + 1);
  const byTime = (a, b) => outcome(a) - outcome(b) || a.ticks - b.ticks;
  const byRank = (a, b) => {
    const outcomeDiff = outcome(a) - outcome(b);
    if (outcomeDiff || !a.completed) return outcomeDiff || a.ticks - b.ticks;
    return gradeOrder(a) - gradeOrder(b)
      || (a.grade === 'S+' ? (b.rankPoints || 0) - (a.rankPoints || 0) : 0)
      || a.ticks - b.ticks;
  };

  const element = (className, text) => {
    const el = document.createElement('div');
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };

  function create({ runs, t, onBarClick, byFloor = false }) {
    const PS = window.BAPanelStyle;
    PS.ensureStyles();
    const text = (key, values = {}) => Object.entries(values)
      .reduce((result, [name, value]) => result.replace(`{${name}}`, value), t(`common.runsChart.${key}`));
    const best = bestSPlus(runs);
    const root = element(`${PS.classes.inset} pixel-font-14 text-whiteRegular`);
    const title = element('ba-runs-chart-title text-whiteHighlight');
    const chart = element('ba-runs-chart');

    const createBar = (run, maxTicks) => {
      const bar = element('ba-runs-chart-bar');
      bar.style.height = `${((run.ticks || 0) / maxTicks) * 100}%`;
      bar.style.backgroundColor = !run.completed
        ? (run.skipped ? COLORS.skipped : COLORS.loss)
        : run.grade === 'S+' ? sPlusColor(run.rankPoints, best) : COLORS.win;
      const details = [
        text('run', { n: run.number, ticks: run.ticks }),
        run.grade === 'S+' && run.rankPoints ? `S+${run.rankPoints}` : run.grade || 'N/A',
        text(['win', 'skipped', 'loss'][outcome(run)])
      ];
      if (run.floor !== null && run.floor !== undefined) details.push(text('floor', { floor: run.floor }));
      if (run.seed) details.push(text('seed', { seed: run.seed }));
      bar.title = `${details.join(', ')}\n${text('copyReplay')}`;
      bar.addEventListener('click', () => onBarClick(run));
      return bar;
    };

    const render = (sort) => {
      tabs.setActive(sort);
      const inOrder = sort === 'order';
      const groupFloors = inOrder && byFloor;
      const shown = inOrder
        ? runs.slice(-MAX_BARS)
        : [...runs].sort(sort === 'time' ? byTime : byRank).slice(0, MAX_BARS);
      if (groupFloors) shown.sort((a, b) => a.floor - b.floor);

      let titleKey = groupFloors ? 'titleByFloor' : 'title';
      if (runs.length > shown.length) titleKey = inOrder ? 'titleLatest' : 'titleBest';
      title.textContent = text(titleKey, { n: shown.length });

      const columns = new Map();
      for (const run of shown) {
        const key = groupFloors ? run.floor : 'all';
        if (!columns.has(key)) columns.set(key, []);
        columns.get(key).push(run);
      }
      const maxTicks = Math.max(...shown.map(run => run.ticks || 0), 1);
      chart.replaceChildren(...[...columns].map(([floor, columnRuns]) => {
        const column = element('ba-runs-chart-column');
        const bars = element('ba-runs-chart-bars');
        bars.append(...columnRuns.map(run => createBar(run, maxTicks)));
        column.appendChild(bars);
        if (groupFloors) column.appendChild(element('', String(floor)));
        return column;
      }));
      chart.parentElement.scrollLeft = 0;
    };

    const tabs = PS.tabBar(
      ['order', 'time', 'rank'].map(id => ({ id, label: text(`sort_${id}`) })),
      { onSelect: render }
    );
    root.append(tabs.bar, title, PS.scrollArea(chart, { horizontal: true }));
    render('order');
    return root;
  }

  return { create, sPlusColor, bestSPlus, colors: COLORS };
})();

if (document.readyState === 'complete') window.BAPanelStyle.ensureStyles();
else window.addEventListener('load', () => window.BAPanelStyle.ensureStyles(), { once: true });

// Owned creatures grouped per creature for the game's Codex resolver (Cyclopedia and Better Codex both pass them).
window.BACodexOwned = window.BACodexOwned || (() => {
// BEGIN CODEX_OWNED_MONSTERS
/**
 * Owned creatures grouped per creature id, the way the game's Codex resolver now wants them ("ownedMonsters"; before the
 * King of the Hill update it took the raw list as "monsters" and grouped it itself): { gameId, count, best: { rarityLevel,
 * tier, shiny, hundo, level } }, in first-seen order of the sorted list. The best copy is the highest tier (sealed last),
 * then total genes, shiny, exp: the game's own rule, used when its builder cannot be found.
 */
function aggregateCyclopediaOwnedMonsters(monsters) {
  const SEALED_TIER = 5;
  const rank = (a, b) => (+(b.tier !== SEALED_TIER) - +(a.tier !== SEALED_TIER)) || (b.tier - a.tier)
    || (b.totalGenes - a.totalGenes) || (+b.shiny - +a.shiny) || (b.exp - a.exp);
  const groups = new Map();
  for (const monster of [...(Array.isArray(monsters) ? monsters : [])].sort(rank)) {
    const group = groups.get(monster.gameId);
    if (group) group.count += 1;
    else groups.set(monster.gameId, { count: 1, best: monster });
  }
  return [...groups].map(([gameId, { count, best }]) => ({
    gameId,
    count,
    best: { rarityLevel: best.rarityLevel ?? 1, tier: best.tier, shiny: best.shiny, hundo: best.hundo, level: best.level }
  }));
}

/** The game's builder when it works, else the local rule above. */
function getCyclopediaCodexOwnedMonsters(catalog, monsters) {
  if (typeof catalog?.ownedMonsters === 'function') {
    try {
      const built = catalog.ownedMonsters(monsters);
      if (Array.isArray(built) && built.every((entry) => entry && 'gameId' in entry && 'count' in entry && entry.best)) return built;
    } catch (_) { /* fall back to the local rule */ }
  }
  return aggregateCyclopediaOwnedMonsters(monsters);
}
// END CODEX_OWNED_MONSTERS
  return { aggregate: aggregateCyclopediaOwnedMonsters, owned: getCyclopediaCodexOwnedMonsters };
})();

// One shared pacer for bulk profile lookups. The server allows about 30 /api/ calls per 10 s across the game
// and every mod, so mods must not keep separate budgets. Every same-origin /api/ fetch is counted; queued
// work only starts while that total is under LIMIT, with a gap between starts instead of one burst.
window.BAProfileApi = window.BAProfileApi || (() => {
  const WINDOW_MS = 10000;
  const LIMIT = 20;
  const MIN_GAP_MS = 200;
  const RETRY_AFTER_MS = 10500;
  const MAX_RETRIES = 2;
  const sent = [];
  const queue = [];
  const slowGaps = [];
  let timer = null;
  let lastStartAt = 0;
  let pausedUntil = 0;

  const originalFetch = window.fetch;
  window.fetch = function baApiCountingFetch(input) {
    try {
      const raw = typeof input === 'string' ? input : (input && input.url) || String(input);
      const url = new URL(raw, window.location.href);
      if (url.origin === window.location.origin && url.pathname.startsWith('/api/')) sent.push(Date.now());
    } catch (_) { /* unparsable URL: not counted */ }
    return originalFetch.apply(this, arguments);
  };

  function wake(delayMs) {
    if (!timer) timer = setTimeout(() => { timer = null; pump(); }, delayMs);
  }

  function pump() {
    if (timer || !queue.length) return;
    const now = Date.now();
    while (sent.length && sent[0] <= now - WINDOW_MS) sent.shift();
    let wait = pausedUntil - now;
    if (wait <= 0 && sent.length >= LIMIT) wait = sent[sent.length - LIMIT] + WINDOW_MS - now;
    if (wait > 0) {
      queue.forEach((job) => job.onWait?.(true));
      wake(wait);
      return;
    }
    const gapLeft = lastStartAt + Math.max(MIN_GAP_MS, ...slowGaps) - now;
    if (gapLeft > 0) {
      wake(gapLeft);
      return;
    }
    const job = queue.shift();
    lastStartAt = now;
    job.onWait?.(false);
    job.run();
    pump();
  }

  /** Run `task` (one API request) when the shared budget allows. `priority` puts it first (retries). */
  function schedule(task, { priority = false, onWait } = {}) {
    return new Promise((resolve, reject) => {
      const job = {
        onWait,
        run: () => {
          try {
            Promise.resolve(task()).then(resolve, reject);
          } catch (error) {
            reject(error);
          }
        }
      };
      if (priority) queue.unshift(job);
      else queue.push(job);
      pump();
    });
  }

  function notePaused(response) {
    const retryAfter = parseInt(response.headers.get('Retry-After'), 10);
    const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : RETRY_AFTER_MS;
    const now = Date.now();
    if (pausedUntil <= now) {
      console.warn(`[BAProfileApi] Rate limited (429), pausing for ${Math.round(waitMs / 1000)} s (${queue.length} queued)`);
    }
    pausedUntil = Math.max(pausedUntil, now + waitMs);
  }

  /** GET through the queue. A 429 pauses the queue and retries; the last Response may still be a 429. */
  async function fetchPaced(url, { onWait } = {}) {
    for (let attempt = 0; ; attempt++) {
      const response = await schedule(
        () => window.fetch(url, { headers: { Accept: 'application/json' } }),
        { priority: attempt > 0, onWait }
      );
      if (response.status !== 429) return response;
      notePaused(response);
      if (attempt >= MAX_RETRIES) return response;
    }
  }

  /** Space starts further apart (e.g. during page boot). Returns the function that ends it. */
  function slowDown(gapMs) {
    slowGaps.push(gapMs);
    return () => {
      const index = slowGaps.indexOf(gapMs);
      if (index < 0) return;
      slowGaps.splice(index, 1);
      clearTimeout(timer);
      timer = null;
      pump();
    };
  }

  return { fetch: fetchPaced, schedule, slowDown };
})();

// ============================================================================
// SuperMods Remote core: what a paired phone may read and run, and the admin sign-in for chat moderation
// ============================================================================
// The connection itself is SuperModLink below. Only whitelisted commands run (getState, setConfig, plus the ones the
// main mod registers with setCore), re-validated here.
window.SuperModRemote = window.SuperModRemote || (() => {
  const RC_NAME_RE = /^(?!__)[A-Za-z0-9_-]{1,40}$/; // mod ids
  const RC_API_KEY = 'AIzaSyCZCStP_M-QBWeKfRNOVg1R5JyTtMjLAPQ';
  const RC_REFRESH_KEY = 'raidHunterRemoteRefreshToken';
  const RC_NONCE_KEY = 'raidHunterRemoteLastNonce';
  const RC_MAX_CMD_AGE_MS = 5 * 60 * 1000;
  const RC_MAX_ARGS_CHARS = 60000;
  const RC_TOKEN_MARGIN_MS = 5 * 60 * 1000;
  const RC_REQUEST_TIMEOUT_MS = 15 * 1000;

  let rcCore = null;
  let rcLastResult = null;

  // ---- State ----
  // Mods that play the board, in the order that wins when two are flagged at once: [ModCoordination name, name on the phone].
  // Raid Hunter is not here: it reports its raid through its own state.
  const RC_RUNNERS = [
      ['Board Analyzer', 'Board Analyzer'],
      ['Manual Runner', 'Manual Runner'],
      ['Better Tasker', 'Tasker'],
      ['Better Boosted Maps', 'Boosted Maps'],
      ['Awaken Farmer', 'Awaken Farmer'],
      ['Stamina Optimizer', 'Stamina Optimizer']
  ];
  // { mod, map } of the mod playing the board right now, or null.
  function rcRunning() {
      try {
          const mods = window.ModCoordination;
          const found = mods && RC_RUNNERS.find(([name]) => mods.isModActive(name) &&
              // Tasker counts as active whenever the player has a task, even when it is off: ask if it is hunting.
              (name !== 'Better Tasker' || (mods.isModEnabled(name) && !!window.betterTaskerState?.taskHuntingOngoing)));
          if (!found) return null;
          const roomId = window.state?.board?.getSnapshot?.()?.context?.selectedMap?.selectedRoom?.id;
          return { mod: found[1], map: (roomId && window.state.utils?.ROOM_NAME?.[roomId]) || null };
      } catch (_) {
          return null;
      }
  }

  function rcBuildState() {
      const configs = rcBuildConfigs();
      let core = {};
    try { core = rcCore && rcCore.getState ? rcCore.getState() : {}; } catch (error) { console.warn('[SuperMods Remote] main mod state failed:', error.message); }
      return {
          // Only present when another mod registered; an older page simply ignores it.
          ...(Object.keys(configs).length ? { configsJson: JSON.stringify(configs) } : {}),
          ...core,
          coreActive: !!rcCore,
          running: rcRunning(),
          result: rcLastResult
      };
  }

  // Cheap fingerprint of everything the published state is built from. The 5s check compares this first, so
  // the raid list and settings are only rebuilt when something actually changed.
  // Other mods register a remote config interface in window.BARemoteMods (see Better_Boosted_Maps.js):
  // { title, signature(), getConfig(), getSchema(), apply(config) -> { ok, msg } }.
  function rcRegisteredMods() {
      const registry = window.BARemoteMods;
      if (!registry || typeof registry !== 'object') return [];
      return Object.entries(registry).filter(([id, mod]) =>
          RC_NAME_RE.test(id) && mod && typeof mod.apply === 'function' && typeof mod.getConfig === 'function');
  }

  function rcBuildConfigs() {
      const out = {};
      rcRegisteredMods().forEach(([id, mod]) => {
          try {
              out[id] = { title: String(mod.title || id), schema: mod.getSchema ? mod.getSchema() : [], config: mod.getConfig() };
          } catch (error) {
              console.warn('[SuperMods Remote] could not read ' + id + ':', error.message);
          }
      });
      return out;
  }

  function rcQuickSignature() {
      const modsSignature = rcRegisteredMods().map(([id, mod]) => {
          try { return id + ':' + (mod.signature ? mod.signature() : ''); } catch (_) { return id + ':?'; } // one broken mod must not stop the rest
      }).join(';');
      let coreSignature = '';
    try { coreSignature = rcCore && rcCore.signature ? rcCore.signature() : ''; } catch (_) { /* getState reports it */ }
    return [coreSignature, modsSignature, JSON.stringify(rcRunning()), rcLastResult?.nonce || ''].join('|');
  }

  // ---- Commands ----
  function rcResult(nonce, ok, msg) {
      return { nonce: nonce || null, ok, msg, at: Date.now() };
  }
  const rcFail = (nonce, msg) => rcResult(nonce, false, msg);
  const rcOk = (nonce, msg) => rcResult(nonce, true, msg);

  // Runs one validated command. Returns the result record, or null when the nonce was already handled.
  function rcExecute(command) {
      if (!command || typeof command !== 'object') return rcFail(null, 'bad command');
      const { cmd, nonce, ts, args } = command;
      if (typeof cmd !== 'string' || typeof nonce !== 'string' || typeof ts !== 'number') {
          return rcFail(typeof nonce === 'string' ? nonce : null, 'bad command shape');
      }
      if (nonce === localStorage.getItem(RC_NONCE_KEY)) return null;
      // At-most-once: remember the nonce before running anything.
      localStorage.setItem(RC_NONCE_KEY, nonce);
      if (Math.abs(Date.now() - ts) > RC_MAX_CMD_AGE_MS) return rcFail(nonce, 'stale command (check clocks)');

      let parsedArgs = {};
      if (args !== undefined && args !== null) {
          if (typeof args !== 'string' || args.length > RC_MAX_ARGS_CHARS) return rcFail(nonce, 'bad args');
          try { parsedArgs = JSON.parse(args); } catch (_) { return rcFail(nonce, 'args not JSON'); }
          if (!parsedArgs || typeof parsedArgs !== 'object' || Array.isArray(parsedArgs)) return rcFail(nonce, 'bad args');
      }

      if (cmd === 'getState') {
          return rcOk(nonce, 'state refreshed');
      }

      if (cmd === 'setConfig') {
          const found = typeof parsedArgs.mod === 'string' ? rcRegisteredMods().find(([id]) => id === parsedArgs.mod) : null;
          if (!found) return rcFail(nonce, 'unknown mod');
          let outcome;
          try {
              outcome = found[1].apply(parsedArgs.config);
          } catch (error) {
              return rcFail(nonce, 'error: ' + error.message);
          }
          return outcome && outcome.ok ? rcOk(nonce, outcome.msg || 'config applied') : rcFail(nonce, (outcome && outcome.msg) || 'refused');
      }

      const handler = rcCore && rcCore.commands && Object.prototype.hasOwnProperty.call(rcCore.commands, cmd) ? rcCore.commands[cmd] : null;
      if (handler) {
          const outcome = handler(parsedArgs);
          return outcome && outcome.ok ? rcOk(nonce, outcome.msg || 'done') : rcFail(nonce, (outcome && outcome.msg) || 'refused');
      }
      return rcFail(nonce, 'unknown command');
  }

  // ---- Admin sign-in (Firebase Auth): chat moderation in Quests and VIP List writes with this token ----
  // The database rules decide who is an admin. Only a refresh token is kept, never the password.
  const RC_PERMANENT_AUTH = new Set(['INVALID_REFRESH_TOKEN', 'TOKEN_EXPIRED', 'USER_DISABLED', 'USER_NOT_FOUND']);
  let rcIdToken = null;
  let rcIdTokenExpiresAt = 0;

  // Firebase Auth error codes in plain words (the code is kept in brackets for support).
  const RC_AUTH_MESSAGES = {
      INVALID_LOGIN_CREDENTIALS: 'wrong email or password',
      INVALID_PASSWORD: 'wrong email or password',
      EMAIL_NOT_FOUND: 'wrong email or password',
      INVALID_EMAIL: 'that is not a valid email address',
      MISSING_EMAIL: 'enter the email',
      MISSING_PASSWORD: 'enter the password',
      USER_DISABLED: 'this account is disabled',
      TOKEN_EXPIRED: 'the sign-in expired, sign in again',
      USER_NOT_FOUND: 'the account no longer exists',
      INVALID_REFRESH_TOKEN: 'the sign-in expired, sign in again'
  };
  function rcAuthMessage(code) {
      const key = String(code || '').split(' ')[0].split(':')[0];
      if (key.startsWith('TOO_MANY_ATTEMPTS')) return 'too many attempts, wait a few minutes and try again';
      return RC_AUTH_MESSAGES[key] ? RC_AUTH_MESSAGES[key] + ' (' + key + ')' : String(code || 'unknown error');
  }

  async function rcAuthPost(url, body, headers) {
      let res;
      try {
          res = await fetch(url + '?key=' + RC_API_KEY, { method: 'POST', headers, body, signal: AbortSignal.timeout(RC_REQUEST_TIMEOUT_MS) });
      } catch (_) {
          throw new Error('no connection to Google sign-in, check the network');
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) return data;
      const code = data?.error?.message || ('HTTP ' + res.status);
      const err = new Error(rcAuthMessage(code));
      // Only codes that say the credential itself is dead forget the sign-in; any other failure may be transient.
      err.permanent = RC_PERMANENT_AUTH.has(String(code).split(' ')[0].split(':')[0]);
      throw err;
  }

  function rcStoreToken(idToken, expiresInSeconds, refreshToken) {
      rcIdToken = idToken;
      rcIdTokenExpiresAt = Date.now() + Number(expiresInSeconds) * 1000;
      if (refreshToken) localStorage.setItem(RC_REFRESH_KEY, refreshToken);
  }

  function rcSignOut() {
      localStorage.removeItem(RC_REFRESH_KEY);
      rcIdToken = null;
      rcIdTokenExpiresAt = 0;
  }

  async function rcSignIn(email, password) {
      if (!email || !password) throw new Error('enter the email and the password');
      const data = await rcAuthPost('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword',
          JSON.stringify({ email, password, returnSecureToken: true }), { 'Content-Type': 'application/json' });
      rcStoreToken(data.idToken, data.expiresIn, data.refreshToken);
  }

  // Null when not signed in; throws when the stored sign-in can not be refreshed.
  async function rcGetIdToken() {
      const refresh = localStorage.getItem(RC_REFRESH_KEY);
      if (!refresh) return null;
      if (rcIdToken && Date.now() < rcIdTokenExpiresAt - RC_TOKEN_MARGIN_MS) return rcIdToken;
      try {
          const data = await rcAuthPost('https://securetoken.googleapis.com/v1/token', new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh }));
          if (localStorage.getItem(RC_REFRESH_KEY) !== refresh) return null; // signed out meanwhile
          rcStoreToken(data.id_token, data.expires_in, data.refresh_token);
      } catch (error) {
          if (error.permanent) rcSignOut();
          throw error;
      }
      return rcIdToken;
  }

  // Left by the database remote that SuperModLink replaced.
  ['raidHunterRemoteDeviceId', 'raidHunterRemotePaused', 'raidHunterRemoteInstanceId', 'superModRemotePlainCommands'].forEach(key => localStorage.removeItem(key));

  return {
      isSignedIn: () => !!localStorage.getItem(RC_REFRESH_KEY),
      signIn: rcSignIn,
      signOut: rcSignOut,
      getIdToken: rcGetIdToken,
      // For SuperModLink: the state to send, a cheap signature that changes with it, and the command runner.
      link: {
          state: rcBuildState,
          signature: rcQuickSignature,
          // { live: [{ n: name, x: expiresAt }], selected: [name] }, or null while the main mod is off
          raids: () => (rcCore && rcCore.raids ? rcCore.raids() : null),
          run(command) {
              let result;
              try {
                  result = rcExecute(command);
              } catch (error) {
                  result = rcFail(typeof command?.nonce === 'string' ? command.nonce : null, 'error: ' + error.message);
              }
              if (!result) return;
              rcLastResult = result;
              console.log('[SuperMods Remote] Command ' + (result.ok ? 'ok' : 'rejected') + ': ' + result.msg);
          }
      },
      // The main mod (Raid Hunter) plugs in its own state and commands: { signature(), getState(), commands: { name(args) -> {ok,msg} } }.
      setCore(core) {
          rcCore = core || null;
          console.log('[SuperMods Remote] main mod ' + (rcCore ? 'plugged in' : 'unplugged'));
      },
      // Other mods: registerMod(id, { title, signature, getConfig, getSchema, apply }); unregisterMod(id) on cleanup.
      registerMod(id, definition) {
          (window.BARemoteMods = window.BARemoteMods || {})[id] = definition;
      },
      // The page and the stored defaults say 'Auto-setup'; the mods' own lists use the game language's name for it.
      // Copies `value` with every setup method called `from` renamed to `to`.
      renameSetup: function renameSetup(value, from, to) {
          if (Array.isArray(value)) return value.map(item => renameSetup(item, from, to));
          if (!value || typeof value !== 'object') return value;
          return Object.fromEntries(Object.entries(value).map(([key, item]) =>
              [key, /setupMethod$/i.test(key) && item === from ? to : renameSetup(item, from, to)]));
      },
      unregisterMod(id) {
          if (!window.BARemoteMods) return;
          delete window.BARemoteMods[id];
          if (!Object.keys(window.BARemoteMods).length) delete window.BARemoteMods;
      }
  };
})();

// ============================================================================
// SuperMods Remote link (all players): phone <-> this PC directly over WebRTC, no account and no database
// ============================================================================
// Pairing: a one-time 16-character code (80 random bits) gives both sides the same relay room and AES key. The phone
// sends its public key, the player clicks Allow here, and the PC answers with its own key and its permanent room.
// Connecting: offer and answer are signed with those keys. They carry the DTLS fingerprints, so the relay can drop
// messages but can not read or impersonate either side. 2-step: a passkey assertion, verified here.
// Relay and phone page: repo styrserver/rc-page. Commands run through SuperModRemote.link (same whitelist).
// Phone notifications: Web Push, encrypted here for the phone's browser (RFC 8291). The relay only passes them on to
// the browser's push service, which accepts no cross-origin sends from this page.
window.SuperModLink = window.SuperModLink || (() => {
  const LK_RELAY_URL = 'wss://supermod-remote-relay.supermodsremote.workers.dev'; // wss:// address of the relay; empty = feature off and hidden
  const LK_PAGE_ORIGIN = 'https://styrserver.github.io';
  const LK_PAGE_URL = LK_PAGE_ORIGIN + '/rc-page/';
  const LK_STORE_KEY = 'superModLink';
  const LK_LOCK_NAME = 'ba-supermod-link';
  const LK_ICE = [{ urls: 'stun:stun.cloudflare.com:3478' }];
  const LK_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const LK_PAIR_MS = 5 * 60 * 1000; // code lifetime, and how long a new phone may set up its passkey
  const LK_GRACE_MS = 15 * 60 * 1000; // a phone that was verified and active this recently is not asked again
  const LK_CONNECT_MS = 30 * 1000;
  const LK_AUTH_MS = 2 * 60 * 1000;
  const LK_PING_MS = 45 * 1000;
  const LK_BEAT_MS = 20 * 1000;
  const LK_STATE_MS = 5 * 1000;
  const LK_MAX_PHONES = 1;
  const LK_MAX_PEERS = 8;
  const LK_CHUNK = 16000;
  const LK_MAX_IN = 100000;
  const LK_ALERT_MS = 20 * 1000; // how often raids, stamina and potions are looked at
  const LK_ALERT_SETTLE_MS = 60 * 1000; // the game loads its raid list in this time: those raids are not news
  const LK_BAG_MS = 30 * 60 * 1000; // a bag that keeps filling up is reported this often at most
  const LK_POTIONS_MS = 30 * 60 * 1000; // the same for potions that are found and used up again
  const LK_TEST_MS = 5 * 1000;
  const LK_RETRY_MS = 30 * 1000; // a notification that could not be sent is tried once more after this
  const LK_MAX_ALERT_RAIDS = 500;
  const EC = { name: 'ECDSA', namedCurve: 'P-256' };
  const EC_SIGN = { name: 'ECDSA', hash: 'SHA-256' };

  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const random = (n) => crypto.getRandomValues(new Uint8Array(n));
  const toHex = (bytes) => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
  const toB64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
  const fromB64 = (text) => Uint8Array.from(atob(text), c => c.charCodeAt(0));
  const b64url = (bytes) => toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  const listeners = new Set();
  const peers = new Set(); // { pc, ch, phoneId, stage: 'connecting' | 'enroll' | 'passkey' | 'ready', challenge, timer, inbox, lastSig }
  const verifiedAt = new Map(); // phone id -> last time a verified session was alive (memory only)
  let relay = null;
  let relayRoom = '';
  let relayStatus = 'off'; // off | waiting (another tab has it) | connecting | online
  let releaseLock = null;
  let lockAbort = null;
  let beatTimer = null;
  let stateTimer = null;
  let pairing = null; // { code, expiresAt, room, key, socket, timer, request }

  function notify() {
    listeners.forEach(listener => { try { listener(); } catch (_) { /* the listener's UI is gone */ } });
  }
  // Logs name a phone by the start of its id. Never log codes, rooms, keys, or offers and answers (they hold IP addresses).
  const LOG = '[SuperMods Remote] ';
  const tag = (peer) => 'phone ' + peer.phoneId.slice(0, 4);
  function log(text) { console.log(LOG + text); }
  function warn(where, error) { console.warn(LOG + where + ':', error && error.message || error); }

  // ---- Stored: { on, twoStep, room, phones: [{ id, name, pub, addedAt, lastUsed, passkey, enrollUntil, push, alerts }] } ----
  // Read fresh every time: another tab may have removed a phone.
  function load() {
    let stored = null;
    try { stored = JSON.parse(localStorage.getItem(LK_STORE_KEY)); } catch (_) { /* damaged: start over */ }
    const base = stored && typeof stored === 'object' ? stored : {};
    return {
      on: base.on === true,
      twoStep: base.twoStep !== false,
      room: /^[0-9a-f]{32}$/.test(base.room) ? base.room : '',
      phones: Array.isArray(base.phones) ? base.phones.filter(p => p && typeof p.id === 'string' && typeof p.pub === 'string').slice(-LK_MAX_PHONES) : []
    };
  }
  function update(change) {
    const data = load();
    change(data);
    localStorage.setItem(LK_STORE_KEY, JSON.stringify(data));
    return data;
  }
  // Has no passkey and may no longer set one up: with 2-step on it can only be paired again.
  const mustPairAgain = (phone) => !phone.passkey && Date.now() > (phone.enrollUntil || 0);
  const findPhone = (id) => load().phones.find(p => p.id === id) || null;
  function updatePhone(id, change) {
    update(data => { const phone = data.phones.find(p => p.id === id); if (phone) change(phone); });
  }

  // ---- This PC's key: created once, private half not exportable ----
  function idb(mode, run) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open('ba-supermod-link', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('keys');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('keys', mode);
        const request = run(tx.objectStore('keys'));
        tx.oncomplete = () => { db.close(); resolve(request.result); };
        tx.onabort = tx.onerror = () => { db.close(); reject(tx.error); };
      };
    });
  }
  // 'pc' signs for the paired phone, 'push' identifies this PC to the push services.
  const keyPromises = {};
  function ownKeys(name = 'pc') {
    if (!keyPromises[name]) {
      keyPromises[name] = (async () => {
        const stored = await idb('readonly', store => store.get(name));
        if (stored) return stored;
        const created = await crypto.subtle.generateKey(EC, false, ['sign', 'verify']);
        // Two tabs may get here together: add() keeps the first one, then both read it back.
        try { await idb('readwrite', store => store.add(created, name)); } catch (_) { /* the other tab won */ }
        return idb('readonly', store => store.get(name));
      })();
      keyPromises[name].catch(() => { delete keyPromises[name]; });
    }
    return keyPromises[name];
  }
  const importPub = (b64) => crypto.subtle.importKey('spki', fromB64(b64), EC, false, ['verify']);
  async function sign(kind, room, body) {
    return toB64(await crypto.subtle.sign(EC_SIGN, (await ownKeys()).privateKey, enc.encode(kind + '|' + room + '|' + body)));
  }

  // ---- Relay socket: reconnects by itself until closed ----
  function openRelay(room, onMessage, onStatus) {
    let socket = null;
    let timer = null;
    let ping = null;
    let backoff = 1000;
    let closed = false;
    const connect = () => {
      onStatus('connecting');
      let ponged = true;
      const ws = socket = new WebSocket(LK_RELAY_URL + '/v1/' + room);
      ws.onopen = () => {
        backoff = 1000;
        onStatus('online');
        ping = setInterval(() => {
          if (!ponged) { ws.close(); return; }
          ponged = false;
          ws.send('ping');
        }, LK_PING_MS);
      };
      ws.onmessage = (event) => {
        if (event.data === 'pong') { ponged = true; return; }
        let message = null;
        try { message = JSON.parse(event.data); } catch (_) { return; }
        if (message && typeof message === 'object') Promise.resolve(onMessage(message)).catch(error => warn('message ignored', error));
      };
      ws.onclose = () => {
        clearInterval(ping);
        if (closed) return;
        onStatus('connecting');
        timer = setTimeout(connect, backoff + Math.random() * 1000);
        backoff = Math.min(backoff * 2, 5 * 60000); // every try counts against the relay's daily limit, also while it is down
      };
    };
    connect();
    return {
      send(message) { if (socket.readyState === 1) socket.send(JSON.stringify(message)); },
      close() { closed = true; clearTimeout(timer); clearInterval(ping); socket.close(); }
    };
  }

  // ---- Pairing ----
  async function derivePairing(code) {
    const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('ba-remote-pair-v1'), iterations: 200000 }, base, 384));
    return { room: toHex(bits.slice(0, 16)), key: await crypto.subtle.importKey('raw', bits.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']) };
  }
  async function seal(key, side, data) {
    const iv = random(12);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(side) }, key, enc.encode(JSON.stringify(data)));
    return { k: side, iv: toB64(iv), ct: toB64(ct) };
  }
  async function unseal(key, side, message) {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(message.iv), additionalData: enc.encode(side) }, key, fromB64(message.ct));
    return JSON.parse(dec.decode(plain));
  }

  function cancelPairing(reason) {
    if (!pairing) return;
    log('pairing closed: ' + (reason || 'cancelled'));
    const old = pairing;
    pairing = null;
    clearTimeout(old.timer);
    old.socket?.close();
    notify();
  }

  async function startPairing() {
    cancelPairing('new code');
    if (load().phones.length >= LK_MAX_PHONES) throw new Error('max-phones');
    const code = [...random(16)].map(b => LK_ALPHABET[b & 31]).join('');
    const mine = pairing = { code, expiresAt: Date.now() + LK_PAIR_MS, request: null, socket: null, timer: null };
    mine.timer = setTimeout(() => { if (pairing === mine) cancelPairing('code expired'); }, LK_PAIR_MS);
    log('pairing started');
    const derived = await derivePairing(code);
    if (pairing !== mine) return;
    Object.assign(mine, derived);
    mine.socket = openRelay(derived.room, async (message) => {
      if (message.k !== 'phone' || pairing !== mine || mine.request) return;
      const request = await unseal(mine.key, 'phone', message); // throws for anyone without the code
      if (pairing !== mine || mine.request) return;
      if (typeof request.pub !== 'string' || typeof request.nonce !== 'string') return;
      await importPub(request.pub);
      if (pairing !== mine || mine.request) return;
      log('pairing request received, waiting for Allow');
      mine.code = ''; // used: a second phone can not answer with it
      mine.request = { pub: request.pub, nonce: request.nonce, name: String(request.name || 'Phone').replace(/[^\p{L}\p{N} ._'()-]/gu, '').trim().slice(0, 30) || 'Phone' };
      notify();
      // Tells the phone its code was right. Not called `nonce`: older pages take any reply with that for the final answer.
      mine.socket.send(await seal(mine.key, 'pc', { seen: request.nonce }));
    }, notify);
    notify();
  }

  async function answerPairing(allow) {
    const mine = pairing;
    if (!mine?.request || mine.answering) return;
    mine.answering = true;
    clearTimeout(mine.timer);
    const { pub, nonce, name } = mine.request;
    try {
      let reply = { ok: false, nonce };
      if (allow) {
        const keys = await ownKeys();
        const pcPub = toB64(await crypto.subtle.exportKey('spki', keys.publicKey));
        const id = toHex(random(8));
        const data = update(d => {
          d.on = true;
          if (!d.room) d.room = toHex(random(16));
          d.phones = d.phones.filter(p => p.pub !== pub);
          d.phones.push({ id, name, pub, addedAt: Date.now(), lastUsed: 0, passkey: null, enrollUntil: Date.now() + LK_PAIR_MS });
        });
        reply = { ok: true, nonce, id, room: data.room, pub: pcPub };
        sync(); // starts the link, and drops a phone this one replaced
      }
      mine.socket.send(await seal(mine.key, 'pc', reply));
    } finally {
      // Closing sends what is queued first; the code and its room are gone after this.
      if (pairing === mine) cancelPairing(allow ? 'allowed' : 'denied');
    }
  }

  // ---- Connections ----
  function waitForCandidates(pc) {
    return new Promise(resolve => {
      const timer = setTimeout(resolve, 3000);
      const check = () => { if (pc.iceGatheringState === 'complete') { clearTimeout(timer); resolve(); } };
      pc.addEventListener('icegatheringstatechange', check);
      check();
    });
  }

  function dropPeer(peer, reason) {
    if (!peers.delete(peer)) return;
    log(tag(peer) + ' closed (' + peer.stage + ', ' + Math.round((Date.now() - peer.since) / 1000) + ' s, '
      + peer.states + ' states, ' + Math.round(peer.sentChars / 1000) + 'k characters sent): ' + reason);
    clearTimeout(peer.timer);
    if (peer.stage === 'ready') verifiedAt.set(peer.phoneId, Date.now());
    try { peer.pc.close(); } catch (_) { /* already closed */ }
    notify();
  }
  function dropPhone(id) {
    [...peers].filter(p => p.phoneId === id).forEach(peer => dropPeer(peer, 'removed'));
    verifiedAt.delete(id); // after the drop, which stamps it
  }

  async function onRelayMessage(message) {
    const { room } = load();
    if (message.k !== 'offer' || typeof message.body !== 'string' || typeof message.sig !== 'string') return;
    const offer = JSON.parse(message.body);
    if (typeof offer.sid !== 'string' || typeof offer.sdp !== 'string') return;
    const reply = async (kind, extra) => {
      const body = JSON.stringify({ sid: offer.sid, ...extra });
      relay?.send({ k: kind, body, sig: await sign(kind, room, body) });
    };
    const phone = findPhone(message.from);
    if (!phone) { log('refused a phone that is not paired'); await reply('unknown', {}); return; }
    const valid = await crypto.subtle.verify(EC_SIGN, await importPub(phone.pub), fromB64(message.sig), enc.encode('offer|' + room + '|' + message.body));
    if (!valid || !relay || peers.size >= LK_MAX_PEERS) {
      warn('offer ignored', !valid ? 'wrong signature' : !relay ? 'remote is off' : 'too many connections');
      return;
    }

    const pc = new RTCPeerConnection({ iceServers: LK_ICE });
    const peer = { pc, ch: null, phoneId: phone.id, stage: 'connecting', challenge: '', timer: null, inbox: '', lastSig: '', since: Date.now(), states: 0, sentChars: 0 };
    peers.add(peer);
    log(tag(peer) + ' connecting');
    peer.timer = setTimeout(() => dropPeer(peer, 'no direct connection within 30 s'), LK_CONNECT_MS);
    pc.onconnectionstatechange = () => { if (/failed|closed/.test(pc.connectionState)) dropPeer(peer, 'connection ' + pc.connectionState); };
    pc.ondatachannel = ({ channel }) => {
      if (peer.ch) { channel.close(); return; }
      peer.ch = channel;
      channel.onmessage = ({ data }) => onChannelData(peer, data);
      channel.onclose = () => dropPeer(peer, 'phone left');
      if (channel.readyState === 'open') greet(peer); else channel.onopen = () => greet(peer);
    };
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      await waitForCandidates(pc);
      await reply('answer', { sdp: pc.localDescription.sdp });
    } catch (error) {
      dropPeer(peer, 'could not answer');
      throw error;
    }
  }

  function send(peer, data) {
    if (peer.ch?.readyState !== 'open') return;
    const text = JSON.stringify(data);
    peer.sentChars += text.length;
    try {
      for (let i = 0; i < text.length; i += LK_CHUNK) {
        peer.ch.send((i + LK_CHUNK < text.length ? '+' : '.') + text.slice(i, i + LK_CHUNK)); // '+' = more follows
      }
    } catch (error) { warn('send failed', error); dropPeer(peer, 'send failed'); }
  }

  // An open channel proves the phone holds its key: the DTLS certificate matches the signed offer.
  function greet(peer) {
    const { twoStep } = load();
    const phone = findPhone(peer.phoneId);
    if (!phone) { dropPeer(peer, 'not paired any more'); return; }
    [...peers].filter(p => p !== peer && p.phoneId === peer.phoneId && p.ch).forEach(old => dropPeer(old, 'replaced by a new connection')); // stamps verifiedAt
    clearTimeout(peer.timer);
    if (!twoStep || (phone.passkey && Date.now() - (verifiedAt.get(phone.id) || 0) < LK_GRACE_MS)) { ready(peer); return; }
    if (mustPairAgain(phone)) {
      log(tag(peer) + ' removed: 2-step was not set up in time');
      send(peer, { t: 'auth', need: 'pair' }); // the phone forgets this PC and shows why
      removePhone(phone.id); // or its place would stay taken and no phone could be paired
      return;
    }
    peer.stage = phone.passkey ? 'passkey' : 'enroll';
    peer.challenge = b64url(random(32));
    log(tag(peer) + ' waiting for 2-step ' + (phone.passkey ? 'check' : 'setup'));
    peer.timer = setTimeout(() => dropPeer(peer, '2-step not answered'), LK_AUTH_MS);
    send(peer, { t: 'auth', need: peer.stage, challenge: peer.challenge, id: phone.passkey?.id });
  }

  function ready(peer) {
    clearTimeout(peer.timer);
    log(tag(peer) + ' ready, 2-step ' + (peer.challenge ? 'passed' : load().twoStep ? 'passed recently' : 'off'));
    peer.stage = 'ready';
    peer.challenge = '';
    verifiedAt.set(peer.phoneId, Date.now());
    updatePhone(peer.phoneId, phone => { phone.lastUsed = Date.now(); });
    send(peer, { t: 'ready', now: Date.now() });
    publish(peer, true);
    sendAlerts(peer).catch(error => warn('notification settings not sent', error));
    notify();
  }

  function publish(peer, force) {
    const link = window.SuperModRemote?.link;
    if (!link || peer.stage !== 'ready') return;
    const signature = link.signature();
    if (!force && signature === peer.lastSig) return;
    peer.lastSig = signature;
    const startedAt = Date.now();
    const state = { ...link.state(), updatedAt: startedAt };
    const buildMs = Date.now() - startedAt;
    if (buildMs > 1000) warn('building the state is slow', buildMs + ' ms');
    peer.states++;
    send(peer, { t: 'state', state });
  }

  function onChannelData(peer, data) {
    if (typeof data !== 'string' || peer.inbox.length + data.length > LK_MAX_IN) { dropPeer(peer, 'message too large or not text'); return; }
    peer.inbox += data.slice(1);
    if (data[0] === '+') return;
    let message = null;
    try { message = JSON.parse(peer.inbox); } catch (_) { /* ignored below */ }
    peer.inbox = '';
    if (!message || typeof message !== 'object') return;
    onChannelMessage(peer, message).catch(error => { warn(tag(peer) + ' refused', error); dropPeer(peer, 'refused'); });
  }

  async function onChannelMessage(peer, message) {
    if (!findPhone(peer.phoneId)) { dropPeer(peer, 'not paired any more'); return; }
    if (message.t === 'enroll' && peer.stage === 'enroll') {
      if (typeof message.id !== 'string' || message.id.length > 1400 || typeof message.pub !== 'string') throw new Error('bad passkey');
      peer.stage = 'checking';
      await importPub(message.pub);
      updatePhone(peer.phoneId, phone => { phone.passkey = { id: message.id, pub: message.pub }; phone.enrollUntil = 0; });
      if (peers.has(peer) && findPhone(peer.phoneId)) ready(peer);
    } else if (message.t === 'passkey' && peer.stage === 'passkey') {
      peer.stage = 'checking'; // one try per challenge
      await verifyPasskey(findPhone(peer.phoneId).passkey, peer.challenge, message);
      if (peers.has(peer) && findPhone(peer.phoneId)) ready(peer);
    } else if (message.t === 'cmd' && peer.stage === 'ready') {
      window.SuperModRemote.link.run(message.command);
      publish(peer, true);
    } else if (message.t === 'alerts' && peer.stage === 'ready') {
      await onAlertsMessage(peer, message);
    } else if (message.t === 'forget' && peer.stage === 'ready') {
      removePhone(peer.phoneId);
    }
  }

  // WebAuthn assertion check: challenge, origin, relying party, user present + verified, signature.
  async function verifyPasskey(passkey, challenge, message) {
    const clientData = fromB64(message.clientData);
    const authData = fromB64(message.authData);
    const client = JSON.parse(dec.decode(clientData));
    if (client.type !== 'webauthn.get' || client.challenge !== challenge || client.origin !== LK_PAGE_ORIGIN || client.crossOrigin === true) throw new Error('passkey: wrong request');
    const rpHash = toHex(await crypto.subtle.digest('SHA-256', enc.encode(new URL(LK_PAGE_ORIGIN).hostname)));
    if (authData.length < 37 || toHex(authData.slice(0, 32)) !== rpHash || (authData[32] & 5) !== 5) throw new Error('passkey: not verified');
    const signed = new Uint8Array(authData.length + 32);
    signed.set(authData);
    signed.set(new Uint8Array(await crypto.subtle.digest('SHA-256', clientData)), authData.length);
    if (!await crypto.subtle.verify(EC_SIGN, await importPub(passkey.pub), derToRaw(fromB64(message.sig)), signed)) throw new Error('passkey: bad signature');
  }
  // Passkeys sign in DER, Web Crypto wants r and s as 32 bytes each.
  function derToRaw(der) {
    const raw = new Uint8Array(64);
    let at = 2;
    for (const end of [32, 64]) {
      if (der[0] !== 0x30 || der[at] !== 2) throw new Error('passkey: bad signature format');
      const length = der[at + 1];
      let part = der.slice(at + 2, at + 2 + length);
      while (part.length > 32 && part[0] === 0) part = part.slice(1);
      if (!part.length || part.length > 32) throw new Error('passkey: bad signature format');
      raw.set(part, end - part.length);
      at += 2 + length;
    }
    return raw;
  }

  // ---- Phone notifications ----
  // Stored per phone: push = { endpoint, p256dh, auth } from its browser (null: off), alerts = what it wants to hear about.
  const RAID_MODES = ['off', 'selected', 'list'];
  function cleanAlerts(raw) {
    const from = raw && typeof raw === 'object' ? raw : {};
    return {
      shiny: from.shiny === true,
      raid: RAID_MODES.includes(from.raid) ? from.raid : 'off',
      raids: Array.isArray(from.raids) ? from.raids.filter(n => typeof n === 'string' && n.length <= 100).slice(0, LK_MAX_ALERT_RAIDS) : [],
      stamina: from.stamina === true,
      potions: from.potions === true,
      bought: from.bought === true,
      bag: from.bag === true,
      lang: from.lang === 'pt' ? 'pt' : 'en'
    };
  }
  const fromB64url = (text) => fromB64(text.replace(/-/g, '+').replace(/_/g, '/'));
  function cleanPush(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const { endpoint, p256dh, auth } = raw;
    if (![endpoint, p256dh, auth].every(v => typeof v === 'string' && v.length <= 1000)) throw new Error('bad push address');
    if (new URL(endpoint).protocol !== 'https:' || fromB64url(p256dh).length !== 65 || fromB64url(auth).length !== 16) throw new Error('bad push address');
    return { endpoint, p256dh, auth };
  }

  async function sendAlerts(peer, extra) {
    const key = b64url(await crypto.subtle.exportKey('raw', (await ownKeys('push')).publicKey));
    const phone = findPhone(peer.phoneId);
    if (phone && peer.stage === 'ready') send(peer, { t: 'alerts', key, on: !!phone.push, alerts: cleanAlerts(phone.alerts), ...extra });
  }

  let lastTestAt = 0;
  async function onAlertsMessage(peer, message) {
    if (message.test === true) {
      let test = 'wait';
      if (Date.now() - lastTestAt > LK_TEST_MS) {
        lastTestAt = Date.now();
        test = await pushTo(findPhone(peer.phoneId), { e: 'test' });
      }
      await sendAlerts(peer, { test });
      return;
    }
    const push = message.push === undefined ? undefined : cleanPush(message.push);
    updatePhone(peer.phoneId, phone => {
      if (push !== undefined) phone.push = push;
      if (message.alerts) phone.alerts = cleanAlerts(message.alerts);
    });
    if (push !== undefined) log(tag(peer) + ' notifications ' + (push ? 'on' : 'off'));
    await sendAlerts(peer);
  }

  function join(...parts) {
    const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    parts.forEach(part => { out.set(part, at); at += part.length; });
    return out;
  }
  async function hkdf(salt, secret, info, length) {
    const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
  }
  // RFC 8291 (aes128gcm, one record): only the phone's browser can open the result.
  async function encryptPush(push, text) {
    const ecdh = { name: 'ECDH', namedCurve: 'P-256' };
    const phoneRaw = fromB64url(push.p256dh);
    const phoneKey = await crypto.subtle.importKey('raw', phoneRaw, ecdh, false, []);
    const once = await crypto.subtle.generateKey(ecdh, false, ['deriveBits']);
    const onceRaw = new Uint8Array(await crypto.subtle.exportKey('raw', once.publicKey));
    const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: phoneKey }, once.privateKey, 256));
    const secret = await hkdf(fromB64url(push.auth), shared, join(enc.encode('WebPush: info\0'), phoneRaw, onceRaw), 32);
    const salt = random(16);
    const key = await crypto.subtle.importKey('raw', await hkdf(salt, secret, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
    const iv = await hkdf(salt, secret, enc.encode('Content-Encoding: nonce\0'), 12);
    const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(enc.encode(text), new Uint8Array([2]))));
    return join(salt, new Uint8Array([0, 0, 16, 0, 65]), onceRaw, sealed); // record size 4096, key length 65
  }
  // Signed proof of the sender (VAPID): the phone's subscription accepts this PC's key only.
  async function pushAuth(endpoint) {
    const keys = await ownKeys('push');
    const part = (data) => b64url(enc.encode(JSON.stringify(data)));
    const head = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://styrserver.github.io/rc-page/' });
    const signature = await crypto.subtle.sign(EC_SIGN, keys.privateKey, enc.encode(head));
    return 'vapid t=' + head + '.' + b64url(signature) + ', k=' + b64url(await crypto.subtle.exportKey('raw', keys.publicKey));
  }
  // Returns 'ok', 'off' (no address, or the phone's browser gave it up), 'later' (worth another try) or 'failed'.
  // event.x, if set, is when the news is over: the push service then drops it for a phone that is still offline.
  async function pushTo(phone, event) {
    if (!phone?.push) return 'off';
    const { push } = phone;
    let later = false;
    try {
      const text = JSON.stringify({ ...event, lang: cleanAlerts(phone.alerts).lang });
      const ttl = event.x ? Math.max(1, Math.ceil((event.x - Date.now()) / 1000)) : undefined;
      const body = JSON.stringify({ endpoint: push.endpoint, auth: await pushAuth(push.endpoint), body: toB64(await encryptPush(push, text)), ttl });
      later = true; // no answer at all
      const response = await fetch(LK_RELAY_URL.replace(/^ws/, 'http') + '/v1/push', {
        method: 'POST', // text/plain: no preflight request
        body,
        signal: AbortSignal.timeout(20000)
      });
      const status = response.ok ? (await response.json()).status : response.status;
      later = status === 429 || status >= 500;
      if (response.ok && (status === 404 || status === 410)) {
        updatePhone(phone.id, p => { if (p.push?.endpoint === push.endpoint) p.push = null; });
        log('notifications off: the phone no longer accepts them');
        return 'off';
      }
      if (!(status >= 200 && status < 300)) throw new Error((response.ok ? 'push service' : 'relay') + ' answered ' + status);
      log('notification sent: ' + event.e);
      return 'ok';
    } catch (error) {
      warn('notification not sent', error);
      return later ? 'later' : 'failed';
    }
  }
  // pick(alerts) returns the event for that phone, or null.
  function alertPhones(pick) {
    const tell = async (id, retry) => {
      const phone = load().on ? findPhone(id) : null;
      const event = phone?.push ? pick(cleanAlerts(phone.alerts)) : null;
      if (!event || event.x <= Date.now()) return;
      if (await pushTo(phone, event) === 'later' && retry) setTimeout(() => tell(id, false), LK_RETRY_MS);
    };
    load().phones.forEach(phone => tell(phone.id, true));
  }

  // Raids, stamina and potions: looked at by the one tab that holds the link.
  let alertTimer = null;
  let raidEnds = new Map(); // live raid name -> when it ends
  let raidsSince = 0;
  let staminaFullAt = 0;
  let lastPotions = null; // { owned, usable, buying } at the last look
  let potionsToldAt = 0;
  // Told once when the last usable potion is spent and the Automator will not buy a new one, or when it can no longer buy.
  // Usable: what the Automator's potion settings allow, or all without it.
  function checkPotions(now) {
    const inventory = globalThis.state?.player?.getSnapshot?.()?.context?.inventory;
    if (!inventory || window.battleHelper?.isViewingForeignProfile?.()) { lastPotions = null; return; }
    const count = (potions) => [1, 2, 3, 4, 5].reduce((sum, tier) => sum + (Number(potions['stamina' + tier]) || 0), 0);
    const before = lastPotions;
    const supply = window.bestiaryAutomator?.getPotionSupply?.();
    lastPotions = { owned: count(inventory), usable: count(window.bestiaryAutomator?.getAllowedPotions?.(inventory) || inventory), buying: supply === 'buying' };
    if (!before || lastPotions.usable || lastPotions.buying) return;
    // Fewer owned: changed potion settings alone are not news. A bought potion can be used up between two looks.
    const usedUp = before.usable && lastPotions.owned < before.owned;
    if (!usedUp && !(before.buying && supply === 'ended')) return;
    if (now - potionsToldAt < LK_POTIONS_MS) return;
    potionsToldAt = now;
    alertPhones(alerts => (alerts.potions ? { e: 'potions' } : null));
  }
  // The result of BAStore.buyStaminaPotion(), from the tab that bought. Anything but a purchase or a failed one is no news.
  function reportPurchase(result, count, limit) {
    const event = result?.reason === 'failed' ? { e: 'buy-failed' }
      : !result?.ok ? null
        : result.priceChanged ? { e: 'buy-price', c: result.spent } : { e: 'bought', c: result.spent, n: count + '/' + limit };
    if (event) alertPhones(alerts => (alerts.bought ? event : null));
  }
  function checkAlerts() {
    const now = Date.now();
    let raids = null;
    try { raids = window.SuperModRemote.link.raids(); } catch (error) { warn('raids unavailable', error); }
    if (raids) {
      if (!raidsSince) raidsSince = now;
      const started = raids.live.filter(({ n }) => !raidEnds.has(n) || raidEnds.get(n) < now).map(({ n }) => n);
      raidEnds = new Map(raids.live.map(({ n, x }) => [n, x || Infinity]));
      if (started.length && now - raidsSince >= LK_ALERT_SETTLE_MS) {
        alertPhones(alerts => {
          const wanted = alerts.raid === 'selected' ? raids.selected : alerts.raid === 'list' ? alerts.raids : [];
          const names = started.filter(n => wanted.includes(n));
          if (!names.length) return null;
          const ends = new Set(raids.live.filter(({ n }) => names.includes(n)).map(({ x }) => x));
          const [x] = ends;
          return { e: 'raid', n: names.slice(0, 10).join(', '), ...(ends.size === 1 && Number.isFinite(x) && { x }) };
        });
      }
    }
    // Only stamina that filled up by waiting: a battle or a potion moves the time, which starts the wait anew.
    const fullAt = Number(globalThis.state?.player?.getSnapshot?.()?.context?.staminaWillBeFullAt) || 0;
    if (staminaFullAt && fullAt === staminaFullAt && fullAt <= now) alertPhones(alerts => (alerts.stamina ? { e: 'stamina' } : null));
    staminaFullAt = fullAt > now ? fullAt : 0;
    checkPotions(now);
  }

  // Drops: every tab reports its own battles, whether or not it holds the link.
  let lastSeed;
  const bagWasFull = { creature: false, equipment: false };
  const bagToldAt = { creature: 0, equipment: 0 };
  function onBoard({ context }) {
    const results = context?.serverResults;
    const reward = results?.rewardScreen;
    if (!reward || results.seed === undefined || results.seed === lastSeed) return;
    lastSeed = results.seed;
    const shinies = [reward.monsterDrop, ...[].concat(reward.monsters || [])].filter(drop => drop && drop.shiny === true);
    if (shinies.length) {
      const names = shinies.map(drop => {
        try { return window.creatureDatabase?.getDisplayNameForOwnedMonster?.(drop) || globalThis.state.utils.getMonster(drop.gameId).metadata.name; } catch (_) { return ''; }
      }).filter(Boolean);
      alertPhones(alerts => (alerts.shiny ? { e: 'shiny', n: names.join(', ') } : null));
    }
    Object.entries({ creature: reward.monsterContainerIsFull === true, equipment: reward.equipContainerIsFull === true }).forEach(([bag, full]) => {
      if (full && !bagWasFull[bag] && Date.now() - bagToldAt[bag] > LK_BAG_MS) {
        bagToldAt[bag] = Date.now();
        alertPhones(alerts => (alerts.bag ? { e: 'bag-' + bag } : null));
      }
      bagWasFull[bag] = full;
    });
  }

  // ---- On / off ----
  function setRelayStatus(status) {
    if (status !== relayStatus) log('relay: ' + (status === 'waiting' ? 'waiting for its turn (one game tab at a time)' : status));
    relayStatus = status;
    notify();
  }

  function start() {
    if (lockAbort || releaseLock || !load().on || !load().phones.length) return;
    const go = () => {
      relayRoom = load().room;
      relay = openRelay(relayRoom, onRelayMessage, setRelayStatus);
      beatTimer = setInterval(() => peers.forEach(peer => {
        if (peer.stage !== 'ready') return;
        verifiedAt.set(peer.phoneId, Date.now());
        send(peer, { t: 'beat', now: Date.now() });
      }), LK_BEAT_MS);
      stateTimer = setInterval(() => peers.forEach(peer => publish(peer, false)), LK_STATE_MS);
      raidEnds = new Map();
      raidsSince = 0;
      staminaFullAt = 0;
      lastPotions = null;
      alertTimer = setInterval(checkAlerts, LK_ALERT_MS);
    };
    if (!navigator.locks) { releaseLock = () => {}; go(); return; }
    // One tab answers the phone; the others wait and take over when it closes.
    const abort = lockAbort = new AbortController();
    setRelayStatus('waiting');
    navigator.locks.request(LK_LOCK_NAME, { signal: abort.signal }, () => new Promise(resolve => {
      lockAbort = null;
      releaseLock = resolve;
      go();
    })).catch(error => { if (error.name !== 'AbortError') console.error(LOG + 'could not start:', error); });
  }

  function stop() {
    lockAbort?.abort();
    lockAbort = null;
    [...peers].forEach(peer => dropPeer(peer, 'remote switched off'));
    relay?.close();
    relay = null;
    clearInterval(beatTimer);
    clearInterval(stateTimer);
    clearInterval(alertTimer);
    releaseLock?.();
    releaseLock = null;
    setRelayStatus('off');
  }

  function removePhone(id) {
    update(d => {
      d.phones = d.phones.filter(p => p.id !== id);
      if (!d.phones.length) d.room = ''; // the next phone gets a new room: the removed one still knows this one
    });
    // Powerless from here on (every message checks the list); the short wait only lets the goodbye arrive.
    peers.forEach(peer => {
      if (peer.phoneId !== id) return;
      send(peer, { t: 'removed' });
      peer.stage = 'closing';
    });
    verifiedAt.delete(id);
    setTimeout(sync, 300);
    notify();
  }

  // Another tab changed the settings: apply them to the connections held here.
  let seenTwoStep = load().twoStep;
  function sync() {
    const data = load();
    const ids = new Set(data.phones.map(p => p.id));
    [...peers].forEach(peer => { if (!ids.has(peer.phoneId)) dropPhone(peer.phoneId); });
    if (data.twoStep && !seenTwoStep) { [...peers].forEach(peer => dropPeer(peer, '2-step switched on')); verifiedAt.clear(); }
    seenTwoStep = data.twoStep;
    if (relay && data.room !== relayRoom) stop(); // paired again: start() below joins the new room
    if (data.on && data.phones.length) start(); else stop();
    notify();
  }
  function onStorage(event) { if (event.key === LK_STORE_KEY) sync(); }

  const available = !!(LK_RELAY_URL && window.RTCPeerConnection && window.indexedDB && window.crypto?.subtle);
  if (available) {
    window.addEventListener('storage', onStorage);
    window.BAWait?.gameState(() => globalThis.state.board.subscribe(onBoard), { label: 'SuperMods Remote', ready: state => !!state?.board?.subscribe, slowRetries: 60, buildAnyway: false });
    start();
  }

  return {
    isAvailable: () => available,
    reportPurchase,
    getInfo() {
      const data = load();
      const live = new Set([...peers].filter(p => p.stage === 'ready').map(p => p.phoneId));
      return {
        on: data.on,
        twoStep: data.twoStep,
        status: relayStatus,
        phones: data.phones.map(p => ({ id: p.id, name: p.name, lastUsed: p.lastUsed, passkey: !!p.passkey, mustPairAgain: mustPairAgain(p), connected: live.has(p.id) })),
        pairing: pairing && { code: pairing.code.replace(/(.{4})(?=.)/g, '$1-'), link: pairing.code ? LK_PAGE_URL + '#pair=' + pairing.code : '', expiresAt: pairing.expiresAt, request: pairing.request?.name || '' }
      };
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setOn(on) { update(d => { d.on = !!on; }); sync(); },
    setTwoStep(on) {
      const lost = on ? load().phones.filter(mustPairAgain) : [];
      update(d => { d.twoStep = !!on; });
      lost.forEach(phone => removePhone(phone.id));
      if (!lost.length) sync(); // removePhone() syncs itself, once its goodbye had time to arrive
    },
    startPairing,
    cancelPairing,
    answerPairing,
    removePhone
  };
})();

(function() {
  if (window.BestiaryModAPI) return;
  
  const loadedScripts = {};
  
  let messageIdCounter = 0;
  function generateMessageId() {
    return `msg_${Date.now()}_${messageIdCounter++}`;
  }
  
  const pendingCallbacks = {};
  
  function sendMessageToExtension(message) {
    return new Promise((resolve, reject) => {
      const messageId = generateMessageId();
      
      pendingCallbacks[messageId] = { resolve, reject };
      
      window.postMessage({
        from: 'BESTIARY_CLIENT',
        id: messageId,
        message
      }, '*');
      
      setTimeout(() => {
        if (pendingCallbacks[messageId]) {
          pendingCallbacks[messageId].reject(new Error('Timeout waiting for response'));
          delete pendingCallbacks[messageId];
        }
      }, 10000);
    });
  }
  
  window.addEventListener('message', function(event) {
    if (event.source !== window) return;
    
    // API check handler to work around CSP restrictions
    if (event.data && event.data.from === 'BESTIARY_EXTENSION_API_CHECK' && event.data.action === 'checkAPI') {
      const result = {
        success: false,
        methods: []
      };
      
      if (window.BestiaryModAPI) {
        result.success = true;
        result.methods = Object.keys(window.BestiaryModAPI);
      } else {
        console.log('BestiaryModAPI NOT found in window object');
      }
      
      window.postMessage({
        from: 'BESTIARY_API_CHECK',
        result: result
      }, '*');
    }
    
    if (!event.data || event.data.from !== 'BESTIARY_EXTENSION') return;
    
    if (event.data.id && pendingCallbacks[event.data.id]) {
      const { resolve, reject } = pendingCallbacks[event.data.id];
      
      if (event.data.response && event.data.response.success) {
        resolve(event.data.response);
      } else {
        reject(new Error(event.data.response?.error || 'Unknown error'));
      }
      
      delete pendingCallbacks[event.data.id];
    }
    
    if (event.data.message && event.data.message.action) {
      const message = event.data.message;
      
      if (message.action === 'executeScript' && message.hash && message.scriptContent) {
        try {
          console.log(`Preparing to execute script: ${message.hash}`);
          
          if (!window.BestiaryModAPI) {
            console.error('BestiaryModAPI not available, cannot execute script');
            throw new Error('BestiaryModAPI not available');
          }
          
          const scriptContext = {
            hash: message.hash,
            config: message.config || {},
            api: window.BestiaryModAPI
          };
          
          console.log(`Executing script with hash: ${message.hash}`);
          console.log(`Script config:`, scriptContext.config);
          
          const scriptFunction = new Function('context', `
            with (context) {
              ${message.scriptContent}
            }
            return context.exports;
          `);
          
          const scriptResult = scriptFunction(scriptContext);
          console.log(`Script executed successfully: ${message.hash}`, scriptResult);
          
          loadedScripts[message.hash] = {
            hash: message.hash,
            exports: scriptResult,
            context: scriptContext
          };
        } catch (error) {
          console.error(`Error executing script ${message.hash}:`, error);
        }
      }
      
      // Handle localStorage export/import for game data
      if (message.action === 'getGameLocalStorage') {
        try {
          if (message.key) {
            // Get specific key
            const value = localStorage.getItem(message.key);
            // Send response back to extension
            window.postMessage({
              from: 'BESTIARY_CLIENT',
              message: {
                action: 'gameLocalStorageResponse',
                success: true,
                value: value
              }
            }, '*');
          } else {
            // Get all localStorage items
            const gameData = {};
            for (let i = 0; i < localStorage.length; i++) {
              const key = localStorage.key(i);
              if (key) {
                try {
                  const value = localStorage.getItem(key);
                  gameData[key] = value;
                } catch (e) {
                  console.warn(`Could not read localStorage key: ${key}`, e);
                }
              }
            }
            
            // Send response back to extension
            window.postMessage({
              from: 'BESTIARY_CLIENT',
              message: {
                action: 'gameLocalStorageResponse',
                success: true,
                data: gameData
              }
            }, '*');
          }
        } catch (error) {
          console.error('Error getting game localStorage:', error);
          window.postMessage({
            from: 'BESTIARY_CLIENT',
            message: {
              action: 'gameLocalStorageResponse',
              success: false,
              error: error.message
            }
          }, '*');
        }
      }
      
      if (message.action === 'setGameLocalStorage' && message.data) {
        try {
          // Clear existing localStorage first
          localStorage.clear();
          
          // Set all imported data
          Object.keys(message.data).forEach(key => {
            try {
              localStorage.setItem(key, message.data[key]);
            } catch (e) {
              console.warn(`Could not set localStorage key: ${key}`, e);
            }
          });
          
          console.log(`Restored ${Object.keys(message.data).length} localStorage items`);
          
          // Send response back to extension
          window.postMessage({
            from: 'BESTIARY_CLIENT',
            message: {
              action: 'gameLocalStorageResponse',
              success: true,
              data: { restored: Object.keys(message.data).length }
            }
          }, '*');
        } catch (error) {
          console.error('Error setting game localStorage:', error);
          window.postMessage({
            from: 'BESTIARY_CLIENT',
            message: {
              action: 'gameLocalStorageResponse',
              success: false,
              error: error.message
            }
          }, '*');
        }
      }
    }
    
    // Listen for extension base URL from injector.js
    if (event.data && event.data.from === 'BESTIARY_EXTENSION' && event.data.extensionBaseUrl) {
      window.BESTIARY_EXTENSION_BASE_URL = event.data.extensionBaseUrl;
      window.BESTIARY_EXTENSION_VERSION = event.data.extensionVersion;
    }
  });
  
  let currentLocale = 'en-US';
  let translations = {};
  let translationsLoaded = false;
  let languageDetectionAttempts = 0;
  const MAX_DETECTION_ATTEMPTS = 5;
  const DETECTION_DELAY = 500; // ms between retries
  
  function detectLanguage() {
    // Primary detection methods (available immediately, most reliable)
    const htmlLang = document.documentElement.lang;
    const htmlLangQuery = document.querySelector('html[lang="pt"]');
    const urlCheck = window.location.href.includes('/pt/');
    
    // If primary methods detect Portuguese, return immediately
    if (htmlLang === 'pt' || htmlLangQuery || urlCheck) {
      return { isPortuguese: true, method: 'primary' };
    }
    
    // If URL clearly indicates English (no /pt/ and URL structure suggests English), no retry needed
    const isClearlyEnglish = !urlCheck && (htmlLang === 'en' || htmlLang === '' || !htmlLang);
    
    // Secondary detection: Check for Portuguese text content (may not be available immediately)
    // Only check text if we're uncertain about the language
    if (document.body && !isClearlyEnglish) {
      const bodyText = document.body.textContent || document.body.innerText || '';
      const portugueseIndicators = ['Monstros', 'Iniciar', 'Bestiário', 'Selecionar mapa', 'Sala de Troféus'];
      const hasPortugueseText = portugueseIndicators.some(text => bodyText.includes(text));
      
      if (hasPortugueseText) {
        return { isPortuguese: true, method: 'text' };
      }
    }
    
    return { isPortuguese: false, method: isClearlyEnglish ? 'primary' : 'none', isCertain: isClearlyEnglish };
  }
  
  async function loadTranslations() {
    try {
      const response = await sendMessageToExtension({
        action: 'getLocale'
      });
      
      if (response.success) {
        const detection = detectLanguage();
        const urlCheck = window.location.href.includes('/pt/');
        const htmlLang = document.documentElement.lang;
        const htmlLangQuery = !!document.querySelector('html[lang="pt"]');
        
        // If Portuguese detected (by any method), use it immediately
        if (detection.isPortuguese) {
          const previousLocale = currentLocale;
          currentLocale = 'pt-BR';
          translations = response.translations || {};
          translationsLoaded = true;
          
          console.log('[BestiaryModAPI] Language detected:', {
            htmlLang,
            hasPortugueseAttr: htmlLangQuery,
            urlHasPt: urlCheck,
            method: detection.method,
            locale: currentLocale,
            attempts: languageDetectionAttempts,
            previousLocale
          });
          
          // Dispatch event (mods can handle locale changes)
          document.dispatchEvent(new CustomEvent('bestiary-translations-loaded', { 
            detail: { locale: currentLocale, translations } 
          }));
          return;
        }
        
        // Portuguese not detected - determine if we need to retry
        // If we're certain it's not Portuguese (clearly English from URL/lang), set locale immediately
        const isCertainEnglish = detection.isCertain === true || detection.method === 'primary';
        
        if (isCertainEnglish) {
          // Always use 'en-US' when English is detected from the page, ignore stored preference
          // This prevents mixing languages when user switches between English and Portuguese pages
          currentLocale = 'en-US';
          translations = response.translations || {};
          translationsLoaded = true;
          
          console.log('[BestiaryModAPI] Language detected (English/certain):', {
            htmlLang,
            urlHasPt: urlCheck,
            hasPortugueseText: false,
            method: detection.method,
            locale: currentLocale,
            isCertainEnglish,
            storedLocale: response.locale
          });
          
          document.dispatchEvent(new CustomEvent('bestiary-translations-loaded', { 
            detail: { locale: currentLocale, translations } 
          }));
          return;
        }
        
        // Uncertain - check if we should retry text detection
        if (languageDetectionAttempts < MAX_DETECTION_ATTEMPTS) {
          languageDetectionAttempts++;
          
          // Use 'en-US' as safe default when uncertain (Portuguese wasn't detected, so assume English)
          // Don't use stored locale to avoid mixing languages
          const fallbackLocale = 'en-US';
          
          // Only update and dispatch if this is the first attempt (to avoid multiple dispatches)
          if (languageDetectionAttempts === 1) {
            currentLocale = fallbackLocale;
            translations = response.translations || {};
            translationsLoaded = true;
            
            console.log('[BestiaryModAPI] Language detection attempt', languageDetectionAttempts, '(retrying):', {
              htmlLang,
              urlHasPt: urlCheck,
              hasPortugueseText: false,
              method: 'retrying',
              locale: currentLocale,
              storedLocale: response.locale
            });
            
            // Dispatch event so mods can start with fallback locale
            document.dispatchEvent(new CustomEvent('bestiary-translations-loaded', { 
              detail: { locale: currentLocale, translations } 
            }));
          }
          
          // Schedule retry if we haven't exceeded max attempts
          if (languageDetectionAttempts < MAX_DETECTION_ATTEMPTS) {
            setTimeout(() => {
              loadTranslations();
            }, DETECTION_DELAY);
          }
          return;
        }
        
        // Final: No Portuguese detected after all attempts (shouldn't reach here if certain)
        // Always use 'en-US' since Portuguese wasn't detected, ignore stored preference
        currentLocale = 'en-US';
        translations = response.translations || {};
        translationsLoaded = true;
        
        console.log('[BestiaryModAPI] Language detection final:', {
          htmlLang,
          urlHasPt: urlCheck,
          hasPortugueseText: false,
          method: 'fallback',
          locale: currentLocale,
          attempts: languageDetectionAttempts,
          storedLocale: response.locale
        });
        
        document.dispatchEvent(new CustomEvent('bestiary-translations-loaded', { 
          detail: { locale: currentLocale, translations } 
        }));
      }
    } catch (error) {
      // Silent error handling
      console.error('[BestiaryModAPI] Error loading translations:', error);
    }
  }
  
  // Load translations immediately when client.js loads (before mods initialize)
  loadTranslations();
  
  function translateKey(key, locale = null) {
    // If translations aren't loaded yet, wait a bit and retry
    if (!translationsLoaded) {
      console.log('[BestiaryModAPI] Translations not loaded yet, returning key:', key);
      return key; // Return key temporarily, will update when translations load
    }
    
    const useLocale = locale || currentLocale;
    
    if (!translations[useLocale]) {
      console.warn('[BestiaryModAPI] No translations for locale:', useLocale, 'Available:', Object.keys(translations));
      return key;
    }
    
    const keys = key.split('.');
    let translation = translations[useLocale];
    
    for (const k of keys) {
      if (translation == null || translation[k] === undefined) {
        console.warn('[BestiaryModAPI] Translation key not found:', key, 'at segment:', k, 'locale:', useLocale);
        return key;
      }
      translation = translation[k];
    }
    
    return translation;
  }
  
  // Intl formatters are slow to build and some panels format on every tick, so each locale + options pair is kept.
  const numberFormatters = new Map();
  function formatNumber(value, options, locale = currentLocale) {
    const intlOptions = typeof options === 'number' ? { minimumFractionDigits: options, maximumFractionDigits: options } : options;
    const key = locale + JSON.stringify(intlOptions || null);
    if (!numberFormatters.has(key)) numberFormatters.set(key, new Intl.NumberFormat(locale, intlOptions));
    return numberFormatters.get(key).format(value);
  }

  const MOD_TOGGLE_SIZE = 35;
  const MOD_TOGGLE_MARGIN = 10;
  const MOD_TOGGLE_GAP = 10;
  // Keep below game dropdowns/menus (z-modals = 200) but above normal board UI (z-1..z-10).
  const MOD_BAR_Z_INDEX = 101;
  // Mod-button settings panels — above mod UI panels (Awaken Tracker 150, etc.) and mod overlays (~10003).
  const MOD_CONFIG_PANEL_Z_INDEX = 100005;
  window.BESTIARY_MOD_CONFIG_PANEL_Z_INDEX = MOD_CONFIG_PANEL_Z_INDEX;

  // The look (frame, surface, pixel font, text colour) comes from the game's own button classes, the same
  // ones the floating mod panels use (BAPanelStyle.classes.button); only layout is set inline.
  const MOD_BUTTON_GAME_STYLE = 'cursor: pointer; outline: none; box-sizing: border-box;';
  const modButtonClass = () => window.BAPanelStyle.classes.button.replace('pixel-font-14', 'pixel-font-16');

  const MOD_BUTTON_ICON_REGISTRY = {
    'hero-editor-button': 'native:nickname-change',
    'board-analyzer-button': '📊',
    'tick-tracker-button': 'native:speed',
    'tick-tracker-config-button': '⚙️',
    'turbo-mod-button': '⚡',
    'mod-awaken-tracker-button': 'native:star-tier-awaken',
    'setup-manager-button': '📁',
    'highscore-button': 'native:highscore',
    'bestiary-automator-config-button': '🤖',
    'team-copier-button': '📋',
    'manual-runner-button': 'native:fight',
    'manual-runner': 'native:fight',
    'mod-autoplay-button': 'native:autoplay',
    'stamina-optimizer-button': 'native:stamina',
    'custom-display-perf-toggle': '🚀',
    'custom-display-grid-toggle': '▦',
    'custom-display-config-button': '⚙️',
    'item-tier-list-button': '📦',
    'tier-list-button': 'native:creature'
  };

  // Bar settings live in Mod Settings' config; before that mod has loaded they are read straight from storage.
  const MOD_BAR_CONFIG_STORAGE_KEY = 'better-ui-config';

  function readStoredModBarConfig() {
    try {
      return JSON.parse(localStorage.getItem(MOD_BAR_CONFIG_STORAGE_KEY)) || {};
    } catch (error) {
      return {}; // Ignore malformed config
    }
  }

  function getModBarSetting(key) {
    return window.betterUIConfig?.[key] ?? readStoredModBarConfig()[key];
  }

  function saveModBarSetting(key, value) {
    try {
      localStorage.setItem(MOD_BAR_CONFIG_STORAGE_KEY, JSON.stringify({ ...readStoredModBarConfig(), [key]: value }));
    } catch (error) {
      // Ignore save errors
    }
    if (window.betterUIConfig) window.betterUIConfig[key] = value;
  }

  function getModButtonDisplayMode() {
    return getModBarSetting('modButtonDisplay') === 'icon' ? 'icon' : 'text';
  }

  function resolveModButtonIcon(buttonId, explicitIcon, modId) {
    if (explicitIcon) {
      return explicitIcon;
    }

    if (MOD_BUTTON_ICON_REGISTRY[buttonId]) {
      return MOD_BUTTON_ICON_REGISTRY[buttonId];
    }

    if (modId && MOD_BUTTON_ICON_REGISTRY[modId]) {
      return MOD_BUTTON_ICON_REGISTRY[modId];
    }

    return '🔧';
  }

  function applyModButtonLabel(button) {
    if (!button || !button.id || button.id === 'bestiary-mod-buttons-toggle') {
      return;
    }

    const displayMode = getModButtonDisplayMode();
    const text = button._buttonText
      ?? button.getAttribute('data-button-text')
      ?? button.title
      ?? '';
    const modId = button.getAttribute('data-mod-id');
    const icon = resolveModButtonIcon(button.id, button._buttonIcon, modId);

    if (displayMode === 'icon' && typeof icon === 'string' && icon.startsWith('native:')) {
      button.replaceChildren(window.BANativeIcon.el(icon.slice(7), 20));
    } else if (displayMode !== 'icon' && /\u26A0\uFE0F?/.test(text)) {
      // A warning sign in a label becomes the game's own icon.
      window.BANativeIcon.setText(button, text, 16, 4);
    } else {
      button.textContent = displayMode === 'icon' ? icon : text;
    }
    // A state the player must see in both display modes
    if (button._buttonBadge) button.prepend(window.BANativeIcon.el(button._buttonBadge, 12, 3));

    // Icon glyphs differ in width; without side padding they all fit the same square as the show/hide button.
    button.style.minWidth = button.style.minHeight = displayMode === 'icon' ? `${MOD_TOGGLE_SIZE}px` : '';
    button.style.paddingInline = displayMode === 'icon' ? '0' : '';
    scheduleModButtonSync();
  }

  // Text-sized buttons get fractional widths, and the game's border-image frame then leaves a thin seam on the
  // right edge. Returns the width rounded up to a whole screen pixel. Computed sizes are read because, unlike
  // getBoundingClientRect(), they are in the button's own CSS pixels whatever the bar's zoom is.
  function getSnappedModButtonWidth(button, scale) {
    const w = parseFloat(getComputedStyle(button).width);
    return w ? Math.ceil(w * scale - 0.01) / scale + 'px' : '';
  }

  // One sizing pass before the next paint, however many buttons changed.
  let modButtonSyncFrame = 0;
  function scheduleModButtonSync() {
    if (modButtonSyncFrame) return;
    modButtonSyncFrame = requestAnimationFrame(() => {
      modButtonSyncFrame = 0;
      syncModButtonSizes();
    });
  }

  // Fits the bar to the window, then gives the show/hide button the same height as the bar buttons.
  function syncModButtonSizes() {
    const bar = document.getElementById('bestiary-mod-buttons');
    if (!bar) return;
    const toggle = document.getElementById('bestiary-mod-buttons-toggle');
    if (toggle?._layout) {
      applyModToggleCorner(toggle, toggle._corner);
      if (toggle._layout !== 'hidden') applyModButtonsContainerPosition(bar, toggle._layout, toggle._corner);
    }
    const buttons = [...bar.querySelectorAll('button[id]')];
    const scale = getSavedModButtonsScale();
    buttons.forEach((button) => { button.style.width = ''; });
    bar.style.flexWrap = 'nowrap';
    bar.style.maxWidth = '';
    bar.style.justifyContent = ''; // flex-end would hide the overflow from scrollWidth below

    if (bar.style.flexDirection === 'row') {
      // Labels wrap to two lines first. If the bar is still too wide it uses several rows, the first beside the toggle.
      const reserved = MOD_TOGGLE_MARGIN * 3 + (MOD_TOGGLE_SIZE + MOD_TOGGLE_GAP) * scale;
      bar.style.maxWidth = Math.max(0, (window.innerWidth - reserved) / scale) + 'px';
      if (bar.scrollWidth > bar.clientWidth + 1) {
        const corner = getSavedModButtonsCorner();
        bar.style.flexWrap = corner.startsWith('bottom') ? 'wrap-reverse' : 'wrap';
        bar.style.justifyContent = corner.endsWith('right') ? 'flex-end' : 'flex-start';
      }
    }

    const widths = buttons.map((button) => getSnappedModButtonWidth(button, scale));
    buttons.forEach((button, i) => { button.style.width = widths[i]; });
    // The rounded widths may add a few pixels in a single row; the margin reserved above has room for them.
    if (bar.style.flexWrap === 'nowrap') bar.style.maxWidth = '';

    const height = buttons.length ? parseFloat(getComputedStyle(buttons[0]).height) : 0;
    if (!toggle || !height) return;
    toggle.style.height = toggle.style.minHeight = height + 'px';
  }

  function storeModButtonMetadata(button, text, icon, tooltip) {
    const labelText = text || tooltip || '';
    button._buttonText = labelText;
    button._buttonIcon = icon || null;
    button.setAttribute('data-button-text', labelText);

    if (icon) {
      button.setAttribute('data-button-icon', icon);
    } else {
      button.removeAttribute('data-button-icon');
    }
  }

  // Background of a bar button through the game's own surface classes. primary: true = green (on),
  // 'blue' = blue (partly on), false = the normal button.
  function setModButtonPrimary(button, primary) {
    const surface = primary === 'blue' ? 'surface-blue' : primary ? 'surface-green' : 'surface-regular';
    button.classList.remove('surface-regular', 'surface-green', 'surface-blue');
    button.classList.add(surface);
  }

  function bindModButtonClick(button, onClick) {
    if (button._clickHandler) button.removeEventListener('click', button._clickHandler);
    button._clickHandler = (e) => {
      e.preventDefault();
      onClick(e);
    };
    button.addEventListener('click', button._clickHandler);
  }

  function refreshModButtonLabels() {
    const container = document.getElementById('bestiary-mod-buttons');
    if (!container) {
      return 0;
    }

    const buttons = container.querySelectorAll('button[id]');
    buttons.forEach(applyModButtonLabel);
    return buttons.length;
  }

  const MOD_TOGGLE_BUTTON_STYLE = MOD_BUTTON_GAME_STYLE + `
    position: fixed;
    min-width: ${MOD_TOGGLE_SIZE}px;
    min-height: ${MOD_TOGGLE_SIZE}px;
    width: ${MOD_TOGGLE_SIZE}px;
    height: ${MOD_TOGGLE_SIZE}px;
    padding: 0;
    z-index: ${MOD_BAR_Z_INDEX};
  `;

  const MOD_BAR_CORNERS = ['bottom-right', 'bottom-left', 'top-right', 'top-left'];
  const MOD_BUTTONS_CORNER_CONFIG_KEY = 'modButtonBarCorner';

  // Below 1024px the game pins its stamina/gold bar to the bottom of the screen, above the mod bar's z-index.
  // On wider screens the same element is part of the page header and takes no room here.
  const GAME_BOTTOM_BAR_SELECTOR = '.z-floatingHud.bottom-0';
  function getGameBottomBarHeight() {
    const hud = document.querySelector(GAME_BOTTOM_BAR_SELECTOR);
    return hud && getComputedStyle(hud).position === 'fixed' ? hud.offsetHeight : 0;
  }

  // px = distance from the screen edge (or the game's bottom bar) in real pixels; divided by the zoom, which
  // also scales the insets.
  function modBarInset(side, px) {
    const reserved = side === 'bottom' ? getGameBottomBarHeight() : 0;
    return `calc((${px}px + max(${reserved}px, env(safe-area-inset-${side}, 0px))) / ${getSavedModButtonsScale()})`;
  }

  // The game's bottom bar fades in when it mounts, which can be after the mod bar.
  function onGameBottomBarShown(e) {
    if (e.target.matches?.(GAME_BOTTOM_BAR_SELECTOR)) scheduleModButtonSync();
  }

  // Pins the toggle to one screen corner; the button bar then sits next to it.
  function applyModToggleCorner(toggleButton, corner) {
    const [v, h] = corner.split('-');
    toggleButton.style.top = toggleButton.style.bottom = toggleButton.style.left = toggleButton.style.right = 'auto';
    toggleButton.style[v] = modBarInset(v, MOD_TOGGLE_MARGIN);
    toggleButton.style[h] = modBarInset(h, MOD_TOGGLE_MARGIN);
  }

  function applyModButtonsContainerPosition(buttonsContainer, layout, corner) {
    const toggleOffset = MOD_TOGGLE_MARGIN + (MOD_TOGGLE_SIZE + MOD_TOGGLE_GAP) * getSavedModButtonsScale();
    const [v, h] = corner.split('-');

    buttonsContainer.style.position = 'fixed';
    buttonsContainer.style.zIndex = String(MOD_BAR_Z_INDEX - 1);
    buttonsContainer.style.top = buttonsContainer.style.bottom = buttonsContainer.style.left = buttonsContainer.style.right = 'auto';
    buttonsContainer.style.transformOrigin = `${h} center`;

    if (layout === 'vertical') {
      buttonsContainer.style[v] = modBarInset(v, toggleOffset);
      buttonsContainer.style[h] = modBarInset(h, MOD_TOGGLE_MARGIN);
    } else {
      buttonsContainer.style[v] = modBarInset(v, MOD_TOGGLE_MARGIN);
      buttonsContainer.style[h] = modBarInset(h, toggleOffset);
    }
  }

  const MOD_BUTTON_LAYOUT_STATES = ['horizontal', 'vertical', 'hidden'];
  const MOD_BUTTONS_LAYOUT_CONFIG_KEY = 'modButtonBarLayout';

  function getSavedModButtonsLayout() {
    const layout = getModBarSetting(MOD_BUTTONS_LAYOUT_CONFIG_KEY);
    return MOD_BUTTON_LAYOUT_STATES.includes(layout) ? layout : 'horizontal';
  }

  function getSavedModButtonsCorner() {
    const corner = getModBarSetting(MOD_BUTTONS_CORNER_CONFIG_KEY);
    return MOD_BAR_CORNERS.includes(corner) ? corner : 'bottom-right';
  }

  const MOD_BUTTONS_SCALE_CONFIG_KEY = 'modButtonBarScale';
  const MOD_BUTTONS_SCALE_MIN = 0.5;
  const MOD_BUTTONS_SCALE_MAX = 1.5;

  function getSavedModButtonsScale() {
    const scale = getModBarSetting(MOD_BUTTONS_SCALE_CONFIG_KEY);
    return Number.isFinite(scale) ? Math.min(MOD_BUTTONS_SCALE_MAX, Math.max(MOD_BUTTONS_SCALE_MIN, scale)) : 1;
  }

  // translateKey returns the raw key until translations load; fall back to English then.
  function modUiText(key, fallback) {
    const value = translateKey(key);
    return value && value !== key ? value : fallback;
  }

  const MOD_TOGGLE_APPEARANCE = {
    horizontal: ['arrow-down', 'common.modButtonsSwitchVertical', 'Switch to vertical layout'],
    vertical: ['arrow-left', 'common.modButtonsHide', 'Hide mod buttons'],
    hidden: ['arrow-right', 'common.modButtonsShow', 'Show mod buttons']
  };

  function updateModButtonsToggleAppearance(toggleButton, layout) {
    const [icon, key, fallback] = MOD_TOGGLE_APPEARANCE[layout];
    window.BAPanelStyle.setIcon(toggleButton, icon, 14);
    toggleButton.title = modUiText(key, fallback);
  }

  function applyModButtonsLayout(toggleButton, buttonsContainer, layout) {
    if (toggleButton._hideTimeout) {
      clearTimeout(toggleButton._hideTimeout);
      toggleButton._hideTimeout = null;
    }

    toggleButton._layout = layout;
    const corner = toggleButton._corner || (toggleButton._corner = getSavedModButtonsCorner());
    toggleButton.style.zoom = buttonsContainer.style.zoom = String(getSavedModButtonsScale());
    applyModToggleCorner(toggleButton, corner);

    if (layout === 'hidden') {
      buttonsContainer.style.opacity = '0';
      buttonsContainer.style.transform = corner.endsWith('left') ? 'translateX(-100%)' : 'translateX(100%)';
      updateModButtonsToggleAppearance(toggleButton, layout);

      toggleButton._hideTimeout = setTimeout(() => {
        if (toggleButton._layout === 'hidden') {
          buttonsContainer.style.display = 'none';
        }
        toggleButton._hideTimeout = null;
      }, 300);
      return;
    }

    buttonsContainer.style.display = 'flex';
    buttonsContainer.style.opacity = '1';
    buttonsContainer.style.transform = 'translateX(0)';
    buttonsContainer.style.flexDirection = layout === 'vertical' ? 'column' : 'row';
    buttonsContainer.style.alignItems = layout === 'vertical' ? (corner.endsWith('left') ? 'flex-start' : 'flex-end') : 'stretch';
    updateModButtonsToggleAppearance(toggleButton, layout);
    syncModButtonSizes(); // also positions the bar
  }

  function cycleModButtonsLayout(toggleButton, buttonsContainer) {
    const currentLayout = toggleButton._layout || 'horizontal';
    const currentIndex = MOD_BUTTON_LAYOUT_STATES.indexOf(currentLayout);
    const nextLayout = MOD_BUTTON_LAYOUT_STATES[(currentIndex + 1) % MOD_BUTTON_LAYOUT_STATES.length];
    applyModButtonsLayout(toggleButton, buttonsContainer, nextLayout);
    saveModBarSetting(MOD_BUTTONS_LAYOUT_CONFIG_KEY, nextLayout);
  }

  const MOD_CORNER_MENU_ID = 'bestiary-mod-buttons-corner-menu';
  const MOD_CORNER_LABELS = {
    'bottom-right': ['common.modButtonsCornerBottomRight', 'Bottom right'],
    'bottom-left': ['common.modButtonsCornerBottomLeft', 'Bottom left'],
    'top-right': ['common.modButtonsCornerTopRight', 'Top right'],
    'top-left': ['common.modButtonsCornerTopLeft', 'Top left']
  };

  function closeModCornerMenu() {
    document.getElementById(MOD_CORNER_MENU_ID)?.remove();
    document.removeEventListener('pointerdown', onModCornerMenuOutside, true);
    document.removeEventListener('keydown', onModCornerMenuKey, true);
    window.removeEventListener('blur', closeModCornerMenu);
  }

  function onModCornerMenuOutside(e) {
    if (!e.target.closest?.('#' + MOD_CORNER_MENU_ID)) closeModCornerMenu();
  }

  function onModCornerMenuKey(e) {
    if (e.key === 'Escape') closeModCornerMenu();
  }

  function openModCornerMenu(toggleButton, buttonsContainer, x, y) {
    closeModCornerMenu();
    const PS = window.BAPanelStyle;
    PS.ensureStyles();
    const menu = document.createElement('div');
    menu.id = MOD_CORNER_MENU_ID;
    menu.className = PS.classes.shell;
    menu.style.cssText = 'z-index: 2147483647; min-width: 180px;';
    const frame = document.createElement('div');
    frame.className = PS.classes.frame;
    frame.style.cssText = 'padding: 2px; gap: 2px;';
    menu.appendChild(frame);
    const cornerList = document.createElement('div');
    cornerList.className = PS.classes.inset;
    cornerList.style.cssText = 'display: flex; flex-direction: column;';
    frame.appendChild(cornerList);

    MOD_BAR_CORNERS.forEach((corner) => {
      const [key, fallback] = MOD_CORNER_LABELS[corner];
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'ba-dd-option pixel-font-14';
      item.dataset.selected = String(toggleButton._corner === corner);
      item.textContent = modUiText(key, fallback);
      item.style.textAlign = 'left';
      item.addEventListener('click', () => {
        toggleButton._corner = corner;
        saveModBarSetting(MOD_BUTTONS_CORNER_CONFIG_KEY, corner);
        applyModButtonsLayout(toggleButton, buttonsContainer, toggleButton._layout || 'horizontal');
        closeModCornerMenu();
      });
      cornerList.appendChild(item);
    });

    const sizeRow = document.createElement('label');
    sizeRow.className = PS.classes.inset + ' pixel-font-14 text-whiteRegular';
    sizeRow.style.cssText = 'display: flex; align-items: center; gap: 8px; padding: 4px 8px;';
    const sizeText = document.createElement('span');
    sizeText.textContent = modUiText('common.modButtonsSize', 'Size');
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = String(MOD_BUTTONS_SCALE_MIN * 100);
    slider.max = String(MOD_BUTTONS_SCALE_MAX * 100);
    slider.step = '1';
    slider.value = String(Math.round(getSavedModButtonsScale() * 100));
    slider.style.cssText = 'flex: 1; width: 110px; min-width: 0; cursor: pointer; accent-color: #e5c07b;';
    const sizeValue = document.createElement('span');
    sizeValue.style.cssText = 'min-width: 40px; text-align: right;';
    sizeValue.textContent = `${slider.value}%`;
    slider.addEventListener('input', () => {
      sizeValue.textContent = `${slider.value}%`;
      saveModBarSetting(MOD_BUTTONS_SCALE_CONFIG_KEY, Number(slider.value) / 100);
      applyModButtonsLayout(toggleButton, buttonsContainer, toggleButton._layout || 'horizontal');
    });
    sizeRow.append(sizeText, slider, sizeValue);
    frame.appendChild(sizeRow);

    document.body.appendChild(menu);
    const rect = menu.getBoundingClientRect();
    menu.style.left = Math.max(0, Math.min(x, window.innerWidth - rect.width)) + 'px';
    menu.style.top = Math.max(0, Math.min(y, window.innerHeight - rect.height)) + 'px';
    document.addEventListener('pointerdown', onModCornerMenuOutside, true);
    document.addEventListener('keydown', onModCornerMenuKey, true);
    window.addEventListener('blur', closeModCornerMenu);
  }

  // Managed mod buttons container
  function createModButtonContainer() {
    const existingContainer = document.getElementById('bestiary-mod-buttons');
    if (existingContainer) return existingContainer;
    
    // Create the mod buttons container
    const container = document.createElement('div');
    container.id = 'bestiary-mod-buttons';
    container.style.cssText = `
      display: flex;
      flex-direction: row;
      gap: 10px;
      transition: opacity 0.3s ease, transform 0.3s ease;
      transform-origin: right center;
    `;
    
    // Create toggle button — pinned to the bottom-right corner
    const toggleButton = document.createElement('button');
    toggleButton.id = 'bestiary-mod-buttons-toggle';
    toggleButton.className = modButtonClass();
    toggleButton.style.cssText = MOD_TOGGLE_BUTTON_STYLE;
    
    // Cycle layout: horizontal -> vertical -> hidden -> horizontal
    toggleButton.addEventListener('click', (e) => {
      e.preventDefault();
      cycleModButtonsLayout(toggleButton, container);
    });
    
    // Right-click: choose which screen corner the toggle and bar sit in, and their size
    toggleButton.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      openModCornerMenu(toggleButton, container, e.clientX, e.clientY);
    });

    // Add elements to the DOM separately so the toggle stays fixed in the corner
    document.body.appendChild(container);
    document.body.appendChild(toggleButton);

    applyModButtonsLayout(toggleButton, container, getSavedModButtonsLayout());
    // Button heights settle once the game's font and classes have applied
    window.addEventListener('load', scheduleModButtonSync, { once: true });
    document.fonts?.ready?.then(scheduleModButtonSync);
    // Labels wrap to a second line when the bar runs out of room (more buttons, longer text, larger size,
    // narrower window), so the toggle follows the bar's height.
    new ResizeObserver(scheduleModButtonSync).observe(container);
    window.addEventListener('resize', scheduleModButtonSync);
    document.addEventListener('animationstart', onGameBottomBarShown);
    document.addEventListener('bestiary-translations-loaded', () => {
      updateModButtonsToggleAppearance(toggleButton, toggleButton._layout || 'horizontal');
    });
    
    return container;
  }
  
  // Managed config panel container
  function createModConfigContainer() {
    const existingContainer = document.getElementById('bestiary-mod-configs');
    if (existingContainer) return existingContainer;
    
    const container = document.createElement('div');
    container.id = 'bestiary-mod-configs';
    document.body.appendChild(container);
    return container;
  }

  // Settings windows open beside the mod bar, in the bar's own screen corner: above or below a horizontal bar,
  // next to a vertical one (over it when there is no room).
  function placeConfigPanel(panel) {
    const toggle = document.getElementById('bestiary-mod-buttons-toggle');
    const bar = document.getElementById('bestiary-mod-buttons');
    const [vertical, horizontal] = (toggle?._corner || getSavedModButtonsCorner()).split('-');
    const rects = [toggle, bar].filter(Boolean).map(el => el.getBoundingClientRect()).filter(rect => rect.width && rect.height);
    // Space the bar takes from its corner in each direction
    const barHeight = Math.max(0, ...rects.map(rect => vertical === 'top' ? rect.bottom : window.innerHeight - rect.top));
    const barWidth = Math.max(0, ...rects.map(rect => horizontal === 'left' ? rect.right : window.innerWidth - rect.left));
    const margin = MOD_TOGGLE_MARGIN;
    const isVertical = toggle?._layout === 'vertical';
    const beside = isVertical && window.innerWidth - barWidth - margin * 2 >= panel.offsetWidth;
    const offsetX = Math.ceil(beside ? barWidth + margin : margin);
    const offsetY = Math.ceil(isVertical ? margin : barHeight + margin);

    for (const side of ['top', 'bottom', 'left', 'right']) panel.style[side] = 'auto';
    panel.style[vertical] = `${offsetY}px`;
    panel.style[horizontal] = `${offsetX}px`;
    panel.style.maxHeight = `min(${panel.dataset.maxHeight}px, calc(100vh - ${offsetY + margin}px))`;
  }

  function populateConfigPanelScrollContent(scrollArea, content) {
    if (typeof content === 'string') {
      scrollArea.innerHTML = content;
    } else if (content instanceof HTMLElement) {
      scrollArea.appendChild(content);
    } else if (typeof content === 'function') {
      content(scrollArea);
    }
  }

  // Shared request for util.fetchTrophyRoomData (one per cooldown window, across all mods)
  const TROPHY_ROOM_COOLDOWN_MS = 2000;
  const TROPHY_ROOM_429_RETRY_DEFAULT_MS = 1000;
  const TROPHY_ROOM_429_RETRY_MAX_MS = 5000;
  let trophyRoomRequest = null;
  let trophyRoomRequestAt = 0; // set on start and again on settle (cooldown runs from the later)
  let trophyRoomLastGood = null; // last successful payload, served if a fresh fetch fails

  // One GET; on 429 waits Retry-After (default 1s, capped 5s) and retries once.
  // The game's rate limit is shared across its API (e.g. Guilds' profile bursts), so a
  // single 429 on this endpoint is common and usually clears within a second.
  async function requestTrophyRoomData(allowRetry) {
    const res = await fetch('/api/trpc/game.getFullTrophyRoomData', {
      headers: { 'Accept': '*/*', 'Content-Type': 'application/json', 'X-Game-Version': String(globalThis.state?.GAME_VERSION ?? '1') }
    });
    if (res.status === 429 && allowRetry) {
      const retryAfterSec = Number(res.headers?.get?.('Retry-After'));
      const waitMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0
        ? Math.min(retryAfterSec * 1000, TROPHY_ROOM_429_RETRY_MAX_MS)
        : TROPHY_ROOM_429_RETRY_DEFAULT_MS;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      return requestTrophyRoomData(false);
    }
    if (!res.ok) throw new Error(`game.getFullTrophyRoomData → ${res.status}`);
    const json = await res.json();
    const data = json?.result?.data?.json;
    if (!data?.highscores) throw new Error('game.getFullTrophyRoomData → unexpected payload');
    return data;
  }

  // Open fallback modals (showModal below), oldest first; the capture-phase Escape handler closes the top-most one.
  const modSimpleModals = [];
  function onSimpleModalEscape(e) {
    if (e.key !== 'Escape') return;
    while (modSimpleModals.length && !modSimpleModals[modSimpleModals.length - 1].element.isConnected) modSimpleModals.pop();
    const top = modSimpleModals[modSimpleModals.length - 1];
    if (!top) return;
    modSimpleModals.pop();
    top.close();
  }

  window.BestiaryModAPI = {
    showModal: function(options) {
      for (const open of modSimpleModals.splice(0).reverse()) {
        if (!open.element.isConnected) continue;
        try {
          open.close();
        } catch (error) {
          console.error('[BestiaryModAPI] Closing the previous modal failed:', error);
        }
      }
      // Only remove prior *mod* overlays/dialogs. Never detach game React/Radix dialogs
      // (e.g. Quest Log) — that causes Node.removeChild client-side crashes.
      document.querySelectorAll('[data-ba-mod-overlay="1"]').forEach(overlay => {
        try {
          if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        } catch (e) { /* Ignore removal errors */ }
      });
      document.querySelectorAll('[data-ba-mod-dialog="1"]').forEach(dialog => {
        try {
          if (dialog.parentNode) dialog.parentNode.removeChild(dialog);
        } catch (e) { /* Ignore removal errors */ }
      });

      // Game-styled modal
      const { title, content, buttons, width, height, onClose } = options || {};
      const hasCustomSize = (typeof width === 'number' && width > 0) || (typeof height === 'number' && height > 0) ||
        (typeof width === 'string' && width.length > 0) || (typeof height === 'string' && height.length > 0);
      const widthCss = typeof width === 'number' ? width + 'px' : (width || '');
      const heightCss = typeof height === 'number' ? height + 'px' : (height || '');
      // Create overlay to capture clicks outside the modal
      const overlay = document.createElement('div');
      overlay.setAttribute('data-ba-mod-overlay', '1');
      overlay.style.cssText = 'position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: transparent; z-index: 9998;';
      document.body.appendChild(overlay);
      
      const modalEl = document.createElement('div');
      modalEl.setAttribute('role', 'dialog');
      modalEl.setAttribute('data-state', 'open');
      modalEl.setAttribute('data-ba-mod-dialog', '1');
      // Use default small modal + zoom animation only when no custom size (avoids blur from resize-after-paint)
      const baseClass = 'auto-centered fixed z-modals w-full shadow-lg outline-none';
      const animationClass = hasCustomSize
        ? 'duration-0'
        : 'duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%]';
      const maxWidthClass = hasCustomSize ? '' : ' max-w-[300px]';
      modalEl.className = baseClass + ' ' + animationClass + maxWidthClass;
      
      // Centering comes from the game's auto-centered class, which rounds to whole pixels. Never set top/left/transform
      // here: a plain translate(-50%, -50%) can land between two pixels and blur the frame images.
      // Add explicit dimensions when mod provides width/height so no resize-after-paint
      let modalStyle = 'pointer-events: auto; position: fixed; z-index: 9999;';
      if (hasCustomSize) {
        if (widthCss) {
          modalStyle += ' width: ' + widthCss + '; min-width: ' + widthCss + '; max-width: ' + widthCss + ';';
        }
        if (heightCss) {
          modalStyle += ' height: ' + heightCss + '; min-height: ' + heightCss + '; max-height: ' + heightCss + ';';
        }
        modalStyle += ' box-sizing: border-box;';
      }
      modalEl.style.cssText = modalStyle;
      
      const innerContent = document.createElement('div');
      innerContent.style.cssText = 'display: flex; flex-direction: column; gap: 0;';
      const hasFixedHeight = typeof height === 'number' && height > 0;
      if (hasFixedHeight) {
        innerContent.style.height = '100%';
        innerContent.style.minHeight = '0';
        innerContent.style.flex = '1 1 0';
      }
      
      // Create header with proper widget-top class
      const header = document.createElement('h2');
      header.className = 'widget-top widget-top-text';
      header.style.margin = '0';
      
      const headerText = document.createElement('p');
      headerText.textContent = title || 'Information';
      headerText.style.margin = '0';
      header.appendChild(headerText);
      
      // Create content area with widget-bottom class
      const contentContainer = document.createElement('div');
      contentContainer.className = 'widget-bottom pixel-font-16 p-3 text-whiteRegular';
      contentContainer.style.marginTop = '-1px';
      if (hasFixedHeight) {
        Object.assign(contentContainer.style, {
          flex: '1 1 auto',
          minHeight: '0',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        });
      }
      
      // Add content
      if (typeof content === 'string') {
        contentContainer.innerHTML = content;
      } else if (content instanceof HTMLElement) {
        contentContainer.appendChild(content);
      }
      
      // Add buttons if provided
      if (buttons && buttons.length > 0) {
        const separator = document.createElement('div');
        separator.className = 'separator my-2.5';
        separator.setAttribute('role', 'none');
        contentContainer.appendChild(separator);
        
        const buttonContainer = document.createElement('div');
        buttonContainer.className = 'flex justify-end gap-2';
        
        buttons.forEach(button => {
          const btnEl = document.createElement('button');
          btnEl.className = 'focus-style-visible flex items-center justify-center tracking-wide text-whiteRegular disabled:cursor-not-allowed disabled:text-whiteDark/60 disabled:grayscale-50 frame-1 active:frame-pressed-1 surface-regular gap-1 px-2 py-0.5 pb-[3px] pixel-font-14 [&_svg]:size-[11px] [&_svg]:mb-[1px] [&_svg]:mt-[2px]';
          // Optional game colour: surface: 'green' | 'blue'
          if (button.surface) btnEl.classList.replace('surface-regular', 'surface-' + button.surface);
          btnEl.textContent = button.text || 'OK';
          
          btnEl.addEventListener('click', (e) => {
            if (button.onClick) {
              button.onClick(e);
            }
            if (button.closeOnClick !== false) {
              handle();
            }
          });
          
          buttonContainer.appendChild(btnEl);
        });
        
        contentContainer.appendChild(buttonContainer);
      } else {
        const separator = document.createElement('div');
        separator.className = 'separator my-2.5';
        separator.setAttribute('role', 'none');
        contentContainer.appendChild(separator);
        
        const buttonContainer = document.createElement('div');
        buttonContainer.className = 'flex justify-end gap-2';
        
        const defaultBtn = document.createElement('button');
        defaultBtn.className = 'focus-style-visible flex items-center justify-center tracking-wide text-whiteRegular disabled:cursor-not-allowed disabled:text-whiteDark/60 disabled:grayscale-50 frame-1 active:frame-pressed-1 surface-regular gap-1 px-2 py-0.5 pb-[3px] pixel-font-14 [&_svg]:size-[11px] [&_svg]:mb-[1px] [&_svg]:mt-[2px]';
        defaultBtn.textContent = modUiText('common.close', 'Close');
        
        defaultBtn.addEventListener('click', () => {
          handle();
        });
        
        buttonContainer.appendChild(defaultBtn);
        contentContainer.appendChild(buttonContainer);
      }
      
      // Assemble modal
      innerContent.appendChild(header);
      innerContent.appendChild(contentContainer);
      modalEl.appendChild(innerContent);
      
      // Add to document
      document.body.appendChild(modalEl);
      
      // Function to close the modal
      let isClosing = false;
      function closeModal() {
        if (isClosing) return; // Prevent multiple calls
        isClosing = true;
        
        if (modalEl.parentNode) {
          modalEl.parentNode.removeChild(modalEl);
        }
        if (overlay.parentNode) {
          overlay.parentNode.removeChild(overlay);
        }
        if (typeof onClose === 'function') {
          try {
            onClose();
          } catch (error) {
            console.error('[BestiaryModAPI] Modal onClose failed:', error);
          }
        }
      }

      // The result is callable (closes the modal) and has close() and element. Mods replace handle.close to add
      // their own cleanup, so every way of closing goes through it, and only once: onClick may already have
      // closed or replaced this modal, and running a mod's cleanup again would hit its newer modal.
      const handle = () => {
        if (!isClosing) handle.close();
      };
      handle.close = closeModal;
      handle.element = modalEl;
      
      // Add click event to overlay to close the modal
      overlay.addEventListener('click', () => handle());

      // Escape closes the top-most mod modal, like the game's own dialogs
      modSimpleModals.push({ element: modalEl, close: handle });
      document.addEventListener('keydown', onSimpleModalEscape, true);

      return handle;
    },
    
    renderEntity: function(type, params) {
      if (window.Game && window.Game.render) {
        try {
          return window.Game.render(type, params);
        } catch (e) {
          return null;
        }
      }
      return null;
    },
    
    queryGame: function(selector) {
      return document.querySelector(selector);
    },
    
    clickGame: function(selector) {
      const element = document.querySelector(selector);
      if (element) {
        element.click();
        return true;
      }
      return false;
    },
    
    showGrid: function(options = {}) {
      const {
        rows = 10,
        cols = 10,
        color = 'rgba(255, 0, 0, 0.3)',
        thickness = 1
      } = options;
      
      this.hideGrid();
      
      const gridContainer = document.createElement('div');
      gridContainer.id = 'bestiary-mod-grid';
      gridContainer.style.cssText = `
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        pointer-events: none;
        z-index: 9998;
      `;
      
      document.body.appendChild(gridContainer);
      
      const gameContainer = document.querySelector('#game-container, .game-container, .game-viewport');
      const rect = gameContainer ? gameContainer.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight, top: 0, left: 0 };
      
      const width = rect.width;
      const height = rect.height;
      
      const rowHeight = height / rows;
      const colWidth = width / cols;
      
      for (let i = 1; i < rows; i++) {
        const rowLine = document.createElement('div');
        rowLine.style.cssText = `
          position: absolute;
          left: ${rect.left}px;
          top: ${rect.top + rowHeight * i}px;
          width: ${width}px;
          height: ${thickness}px;
          background-color: ${color};
        `;
        gridContainer.appendChild(rowLine);
      }
      
      for (let i = 1; i < cols; i++) {
        const colLine = document.createElement('div');
        colLine.style.cssText = `
          position: absolute;
          top: ${rect.top}px;
          left: ${rect.left + colWidth * i}px;
          height: ${height}px;
          width: ${thickness}px;
          background-color: ${color};
        `;
        gridContainer.appendChild(colLine);
      }
    },
    
    hideGrid: function() {
      const gridContainer = document.getElementById('bestiary-mod-grid');
      if (gridContainer) {
        gridContainer.remove();
      }
    },
    
    skipAnimations: function(enabled) {
      document.documentElement.style.setProperty('--animation-duration', enabled ? '0s' : null);
      document.documentElement.style.setProperty('--animation-delay', enabled ? '0s' : null);
      document.documentElement.style.setProperty('--transition-duration', enabled ? '0s' : null);
      
      const styleElement = document.getElementById('bestiary-animation-skipper');
      
      if (enabled) {
        if (!styleElement) {
          const style = document.createElement('style');
          style.id = 'bestiary-animation-skipper';
          style.textContent = `
            * {
              animation-duration: 0s !important;
              animation-delay: 0s !important;
              transition-duration: 0s !important;
              transition-delay: 0s !important;
            }
          `;
          document.head.appendChild(style);
        }
      } else if (styleElement) {
        styleElement.remove();
      }
    },
    
    i18n: {
      t: translateKey,
      getLocale: () => currentLocale,
      getSupportedLocales: () => ['en-US', 'pt-BR'],
      /**
       * Format a number for display in the game language: "29,677" / "1.7" in English, "29.677" / "1,7" in Portuguese.
       * Never parse the result back or store it.
       * @param {number} value
       * @param {number|Intl.NumberFormatOptions} [options] a number means exactly that many decimals
       * @param {string} [locale] only for text that is not in the game language
       * @returns {string}
       */
      formatNumber
    },

    util: {
      /**
       * Tear down whatever `store.subscribe(...)` / `emitter.subscribe(...)` returned.
       * The game's stores are inconsistent: `globalThis.state.X.subscribe()` returns
       * an `{ unsubscribe }` object, while `X.select(fn).subscribe()` and the world
       * event emitters return a bare unsubscribe function. Pass the return value here
       * (in your cleanup) and both shapes are handled. Safe to call with null.
       * @param {Function|{unsubscribe:Function}|null|undefined} sub
       * @returns {boolean} true if something was torn down
       */
      unsubscribe: function(sub) {
        try {
          if (typeof sub === 'function') { sub(); return true; }
          if (sub && typeof sub.unsubscribe === 'function') { sub.unsubscribe(); return true; }
        } catch (error) {
          console.warn('[BestiaryModAPI] util.unsubscribe failed:', error);
        }
        return false;
      },

      /** Resolves after `ms` milliseconds (default 0). */
      sleep: function(ms) {
        return new Promise(function(resolve) { setTimeout(resolve, ms || 0); });
      },

      /** Escapes `& < > "` for HTML text and double-quoted attribute values. */
      escapeHtml: function(text) {
        return String(text).replace(/[&<>"]/g, function(c) {
          return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
      },

      /** Returns `fn` delayed until `ms` ms (default 250) passed since its last call; `.cancel()` drops a pending call. */
      debounce: function(fn, ms) {
        var timer = null;
        function debounced() {
          var self = this, args = arguments;
          clearTimeout(timer);
          timer = setTimeout(function() { timer = null; fn.apply(self, args); }, ms == null ? 250 : ms);
        }
        debounced.cancel = function() { clearTimeout(timer); timer = null; };
        return debounced;
      },

      /**
       * Format an item count the way the game's inventory badges do:
       * below 1000 as-is; 1000-9999 rounded to one decimal with a comma ("4,6K");
       * 10000+ floored to whole thousands ("11K" for 11972).
       * @param {number} count
       * @returns {string}
       */
      formatItemCount: function(count) {
        const n = Math.max(0, Math.floor(Number(count) || 0));
        if (n >= 10000) return `${Math.floor(n / 1000)}K`;
        if (n >= 1000) return `${(Math.round(n / 100) / 10).toFixed(1).replace('.', ',')}K`;
        return String(n);
      },

      /**
       * Game-reported season (`globalThis.state.CURRENT_SEASON`).
       * @returns {number|null} null until game state is ready
       */
      getCurrentSeason: function() {
        const n = Number(globalThis.state?.CURRENT_SEASON);
        return Number.isFinite(n) && n > 0 ? n : null;
      },

      /**
       * Game-reported version (`globalThis.state.GAME_VERSION`, a string like '3').
       * @returns {string|null} null until game state is ready
       */
      getGameVersion: function() {
        const v = globalThis.state?.GAME_VERSION;
        return v == null ? null : String(v);
      },

      /**
       * Public trophy-room highscores (`game.getFullTrophyRoomData`, no login needed):
       * `{ highscores: { tick, rank, floor }, leaderboards: { tick, rank, floor } }`.
       * Always fetches fresh, but calls within TROPHY_ROOM_COOLDOWN_MS of the last
       * request (or while one is in flight) share that request's result, so several
       * mods reacting to the same map change / battle end cost one request.
       * A 429 is retried once; if the fetch still fails, the last successful payload
       * is returned instead (rejects only when nothing has ever loaded).
       * @returns {Promise<object>} the payload (`result.data.json`)
       */
      // Newer extension version on GitHub main? Resolves { current, latest, newer }.
      checkExtensionUpdate: async function() {
        const response = await sendMessageToExtension({ action: 'checkExtensionUpdate' });
        if (!response?.success) throw new Error(response?.error || 'Update check failed');
        return response;
      },

      // Opens the extension popup, or the store page when the browser refuses. Resolves 'popup' | 'store'.
      openExtensionPopup: async function() {
        const response = await sendMessageToExtension({ action: 'openExtensionPopup' });
        if (!response?.success) throw new Error(response?.error || 'Could not open the extension');
        return response.opened;
      },

      // Private runs repository (Firebase admins only): one file from a GitHub repo, read with the
      // admin's own token through the background worker. Returns the file text.
      fetchRunsRepoFile: async function(repo, path, token) {
        const response = await sendMessageToExtension({ action: 'fetchRunsRepoFile', repo, path, token });
        if (!response?.success) throw new Error(response?.error || 'Runs repository request failed');
        return response.text;
      },

      // opts.force: skip the cooldown (still joins an in-flight request) and reject on failure
      // instead of serving last-good data, so callers waiting for a new record never mistake
      // stale data for fresh.
      fetchTrophyRoomData: function(opts) {
        const force = opts?.force === true;
        const now = Date.now();
        if (trophyRoomRequest && (trophyRoomRequestAt === 0 || (!force && now - trophyRoomRequestAt < TROPHY_ROOM_COOLDOWN_MS))) {
          return trophyRoomRequest; // in flight (At === 0) or settled within the cooldown
        }
        trophyRoomRequestAt = 0;
        trophyRoomRequest = requestTrophyRoomData(true).then((data) => {
          trophyRoomRequestAt = Date.now();
          trophyRoomLastGood = data;
          return data;
        }, (error) => {
          trophyRoomRequestAt = Date.now();
          if (force || !trophyRoomLastGood) throw error;
          console.warn('[BestiaryModAPI] fetchTrophyRoomData failed, serving last good data:', error.message);
          return trophyRoomLastGood;
        });
        return trophyRoomRequest;
      }
    },

    hook: {
      method: function(object, methodName, callback) {
        if (!object || typeof object[methodName] !== 'function') {
          return false;
        }
        
        const originalMethod = object[methodName];
        
        object[methodName] = function() {
          const args = Array.from(arguments);
          
          return callback({
            args,
            callOriginal: () => originalMethod.apply(this, args),
            originalMethod,
            thisValue: this
          });
        };
        
        object[methodName]._hooked = true;
        object[methodName]._originalMethod = originalMethod;
        
        return true;
      },
      
      unhook: function(object, methodName) {
        if (!object || !object[methodName] || !object[methodName]._hooked) {
          return false;
        }
        
        object[methodName] = object[methodName]._originalMethod;
        return true;
      }
    },
    
    service: {
      registerScript: function(hash, name, config) {
        return sendMessageToExtension({
          action: 'registerScript',
          hash,
          name,
          config
        });
      },
      
      getActiveScripts: function() {
        return sendMessageToExtension({
          action: 'getActiveScripts'
        }).then(response => response.scripts || []);
      },
      
      toggleScript: function(hash, enabled) {
        return sendMessageToExtension({
          action: 'toggleScript',
          hash,
          enabled
        });
      },
      
      updateScriptConfig: function(hash, config) {
        return sendMessageToExtension({
          action: 'updateScriptConfig',
          hash,
          config
        });
      },
      
      removeScript: function(hash) {
        return sendMessageToExtension({
          action: 'removeScript',
          hash
        });
      }
    },
    
    ui: {
      /**
       * Collapsible fieldset section for mod config panels (Custom Display style).
       * Remembers expand/collapse per modId+sectionId. Default: only the first section open.
       * @returns {{ section: HTMLElement, body: HTMLElement, setExpanded: Function, isExpanded: Function }}
       */
      // Titled box in a settings window (createConfigPanel).
      createConfigSection: function(options = {}) {
        const { title = '', sectionId = 'section', parent = null } = options;

        const section = document.createElement('section');
        section.className = 'ba-cfg-section frame-pressed-1 surface-dark';
        section.setAttribute('data-section-id', sectionId);

        const heading = document.createElement('div');
        heading.className = 'ba-cfg-title surface-regular pixel-font-16 text-whiteBrightest';
        heading.textContent = title;

        const body = document.createElement('div');
        body.className = 'ba-cfg-body';
        section.append(heading, body);

        if (parent instanceof HTMLElement) {
          parent.appendChild(section);
        }

        return {
          section,
          body,
          setExpanded: (value) => { body.style.display = value ? '' : 'none'; },
          isExpanded: () => body.style.display !== 'none'
        };
      },

      // One setting: label on the left, controls on the right. `controls` holds elements or short texts (e.g. 'ms');
      // the label belongs to the last checkbox, or else to the first field. Inputs and buttons get the game look here.
      // info / warning: tooltip text of an icon after the label. Returns { row, warningIcon }.
      createConfigRow: function({ label = '', controls = [], info = '', warning = '', indent = false, parent = null } = {}) {
        const row = document.createElement('div');
        row.className = `ba-cfg-row${indent ? ' ba-cfg-indent' : ''}`;

        const fields = controls.filter(control => control instanceof HTMLElement && control.matches('input, select'));
        const labelled = fields.filter(field => field.type === 'checkbox').pop() || fields[0];
        const labelEl = document.createElement(labelled?.id ? 'label' : 'span');
        if (labelled?.id) labelEl.htmlFor = labelled.id;
        else labelEl.className = 'ba-cfg-text';
        labelEl.textContent = label.replace(/\s*:\s*$/, '');

        const addIcon = (name, size, tooltip) => {
          const icon = document.createElement('span');
          icon.className = 'ba-cfg-icon';
          icon.title = tooltip;
          const image = window.BANativeIcon.el(name, size);
          // Centred on the 9px capitals of the label: `middle` puts the short exclamation mark too low.
          icon.style.verticalAlign = `${(9 - image.height) / 2}px`;
          icon.appendChild(image);
          labelEl.appendChild(icon);
          return icon;
        };
        if (info) addIcon('info', 11, info);
        const warningIcon = warning ? addIcon('exclamationmark', 11, window.BANativeIcon.stripWarning(warning)) : null;
        row.appendChild(labelEl);

        for (const control of controls) {
          if (typeof control === 'string') {
            const text = document.createElement('span');
            text.className = 'ba-cfg-muted';
            text.textContent = control;
            row.appendChild(text);
            continue;
          }
          if (control.type === 'checkbox') control.classList.add('ba-check');
          else if (control.type === 'number') control.classList.add('ba-num');
          else if (control.tagName === 'BUTTON') control.className = `${control.className} ${window.BAPanelStyle.classes.button}`.trim();
          row.appendChild(control);
        }

        if (parent instanceof HTMLElement) parent.appendChild(row);
        return { row, warningIcon };
      },

      addButton: function(options) {
        const {
          id,
          text,
          onClick,
          modId,
          primary = false,
          icon = null,
          tooltip = null
        } = options;
        
        const container = createModButtonContainer();
        
        // Check if button already exists
        const existingButton = document.getElementById(id);
        if (existingButton) {
          // If the button exists and has the same modId, just update it
          if (existingButton.getAttribute('data-mod-id') === (modId || '')) {
            console.log(`Button with id ${id} already exists, updating it`);
            storeModButtonMetadata(existingButton, text, icon, tooltip);
            existingButton.title = tooltip || text;
            applyModButtonLabel(existingButton);
            setModButtonPrimary(existingButton, primary);
            
            bindModButtonClick(existingButton, onClick);
            
            return existingButton;
          } else {
            // If button exists but with different modId, remove the old one
            console.warn(`Button with id ${id} exists but with different modId, removing old button`);
            existingButton.remove();
          }
        }
        
        const button = document.createElement('button');
        button.id = id;
        storeModButtonMetadata(button, text, icon, tooltip);
        button.title = tooltip || text;
        button.setAttribute('data-mod-id', modId || '');

        button.className = modButtonClass();
        setModButtonPrimary(button, primary);
        button.style.cssText = MOD_BUTTON_GAME_STYLE;
        applyModButtonLabel(button);
        
        bindModButtonClick(button, onClick);
        
        container.appendChild(button);
        
        return button;
      },
      
      updateButton: function(id, options) {
        const button = document.getElementById(id);
        if (!button) {
          console.warn(`Button with id ${id} not found`);
          return null;
        }
        
        if (options.badge !== undefined) button._buttonBadge = options.badge;
        if (options.text !== undefined) {
          storeModButtonMetadata(
            button,
            options.text,
            options.icon ?? button._buttonIcon,
            options.tooltip ?? button.title
          );
          applyModButtonLabel(button);
        } else if (options.icon !== undefined || options.badge !== undefined) {
          storeModButtonMetadata(button, button._buttonText, options.icon ?? button._buttonIcon, options.tooltip ?? button.title);
          applyModButtonLabel(button);
        }
        
        if (options.tooltip) {
          button.title = options.tooltip;
        }
        
        if (options.primary !== undefined) {
          setModButtonPrimary(button, options.primary);
        }
        
        return button;
      },
      
      removeButton: function(id) {
        const button = document.getElementById(id);
        if (button && button.parentNode) {
          button.parentNode.removeChild(button);
          return true;
        }
        return false;
      },
      
      removeButtonsByModId: function(modId) {
        const buttons = document.querySelectorAll(`button[data-mod-id="${modId}"]`);
        buttons.forEach(button => button.remove());
        const removedCount = buttons.length;
        
        if (removedCount > 0) {
          console.log(`Removed ${removedCount} buttons for modId: ${modId}`);
        }
        
        return removedCount;
      },
      
      cleanupAllModButtons: function() {
        const buttons = document.querySelectorAll('button[data-mod-id]');
        buttons.forEach(button => button.remove());
        const removedCount = buttons.length;
        
        if (removedCount > 0) {
          console.log(`Cleaned up ${removedCount} mod buttons`);
        }
        
        return removedCount;
      },
      
      toggleModButtons: function(layout) {
        const toggleButton = document.getElementById('bestiary-mod-buttons-toggle');
        const buttonsContainer = document.getElementById('bestiary-mod-buttons');
        
        if (toggleButton && buttonsContainer) {
          if (layout === undefined) {
            cycleModButtonsLayout(toggleButton, buttonsContainer);
          } else if (layout === true) {
            applyModButtonsLayout(toggleButton, buttonsContainer, 'horizontal');
          } else if (layout === false) {
            applyModButtonsLayout(toggleButton, buttonsContainer, 'hidden');
          } else if (MOD_BUTTON_LAYOUT_STATES.includes(layout)) {
            applyModButtonsLayout(toggleButton, buttonsContainer, layout);
          } else {
            console.warn(`Invalid mod button layout: ${layout}`);
            return false;
          }

          saveModBarSetting(MOD_BUTTONS_LAYOUT_CONFIG_KEY, toggleButton._layout);
          
          return true;
        }
        
        return false;
      },

      refreshModButtonLabels: function() {
        return refreshModButtonLabels();
      },
      
      // Settings window in the game's look. It stays in the document while hidden, so mods can find their fields by id.
      createConfigPanel: function(options) {
        const { id, title, modId, content, buttons = [], footerNote = '' } = options;
        const Style = window.BAPanelStyle;
        Style.ensureStyles();

        const container = createModConfigContainer();
        const existing = document.getElementById(id);
        if (existing?.baConfigPanel) existing.baConfigPanel.remove();
        else existing?.remove();

        const panel = document.createElement('div');
        panel.id = id;
        // No role="dialog": mods and automations treat an open dialog as a game window.
        panel.className = 'bestiary-mod-config-panel fixed shadow-lg pixel-font-14 text-whiteRegular';
        panel.setAttribute('data-mod-id', modId || '');

        if (title) {
          const heading = document.createElement('h2');
          heading.className = 'widget-top widget-top-text pixel-font-16';
          heading.style.cssText = 'margin:0;flex-shrink:0;';
          const headingText = document.createElement('p');
          headingText.style.margin = '0';
          headingText.textContent = title;
          heading.appendChild(headingText);
          panel.appendChild(heading);
        }

        const frame = document.createElement('div');
        frame.className = 'widget-bottom p-3';
        frame.style.cssText = 'display:flex;flex-direction:column;flex:1 1 auto;min-height:0;';
        panel.appendChild(frame);

        const contentEl = document.createElement('div');
        contentEl.className = 'ba-cfg-content';
        populateConfigPanelScrollContent(contentEl, content);

        // Auto-save: `onChange` runs after every changed field. Number fields first get a whole number within their limits.
        if (typeof options.onChange === 'function') {
          let valueBefore = '';
          contentEl.addEventListener('focusin', (event) => { valueBefore = event.target.value; });
          contentEl.addEventListener('change', (event) => {
            const field = event.target;
            if (field.type === 'number') {
              const min = field.min === '' ? -Infinity : Number(field.min);
              const max = field.max === '' ? Infinity : Number(field.max);
              const typed = field.value === '' ? parseInt(valueBefore, 10) || 0 : Math.trunc(Number(field.value));
              field.value = valueBefore = String(Math.min(max, Math.max(min, typed)));
            }
            options.onChange(field);
          });
        }

        const scroller = Style.scrollArea(contentEl);
        scroller.style.flex = '1 1 auto';
        scroller.style.minHeight = '0';
        frame.appendChild(scroller);

        const width = options.width ?? 350;
        panel.dataset.maxHeight = String(options.height ?? 800);
        panel.style.cssText = `display:none;flex-direction:column;box-sizing:border-box;z-index:${MOD_CONFIG_PANEL_Z_INDEX};` +
          `width:min(${width}px, calc(100vw - ${MOD_TOGGLE_MARGIN * 2}px));`;

        const onKeyDown = (event) => {
          // Automations send their own Escape presses; only the player's key closes the window.
          if (event.key !== 'Escape' || !event.isTrusted) return;
          event.stopPropagation();
          controller.hide();
        };
        // The press also reaches the game. Mod buttons are left out: they toggle the window themselves.
        const onPressOutside = (event) => {
          if (!event.isTrusted || panel.contains(event.target) || event.target.closest?.('button[data-mod-id]')) return;
          controller.hide();
        };
        const onResize = () => placeConfigPanel(panel);
        const controller = {
          element: panel,
          show: () => {
            window.BestiaryModAPI.ui.hideAllConfigPanels();
            panel.style.display = 'flex';
            placeConfigPanel(panel);
            document.addEventListener('keydown', onKeyDown, true);
            document.addEventListener('pointerdown', onPressOutside, true);
            window.addEventListener('resize', onResize);
            if (typeof options.onOpen === 'function') {
              try {
                options.onOpen();
              } catch (error) {
                console.error('[Mod Loader] Config panel onOpen failed:', error);
              }
            }
          },
          hide: () => {
            // A field that is still being edited fires `change` now, so its value is saved
            if (panel.contains(document.activeElement)) document.activeElement.blur();
            panel.style.display = 'none';
            document.removeEventListener('keydown', onKeyDown, true);
            document.removeEventListener('pointerdown', onPressOutside, true);
            window.removeEventListener('resize', onResize);
          },
          toggle: () => (panel.style.display === 'none' ? controller.show() : controller.hide()),
          remove: () => {
            controller.hide();
            panel.remove();
          }
        };
        controller.close = controller.hide;
        panel.baConfigPanel = controller;

        if (buttons.length || footerNote) {
          const footer = document.createElement('div');
          footer.className = 'ba-cfg-footer';
          if (footerNote) {
            const note = document.createElement('span');
            note.className = 'ba-cfg-footer-note text-valid'; // the game's green
            note.textContent = footerNote;
            footer.appendChild(note);
          }
          for (const btn of buttons) {
            const btnEl = document.createElement('button');
            btnEl.type = 'button';
            btnEl.className = btn.primary ? Style.classes.buttonPrimary : Style.classes.button;
            btnEl.textContent = btn.text || 'OK';
            btnEl.disabled = !!btn.disabled;
            btnEl.addEventListener('click', () => {
              if (btn.onClick) btn.onClick(btnEl, panel);
              if (btn.closeOnClick !== false) controller.hide();
            });
            footer.appendChild(btnEl);
          }
          const separator = Style.separator('my-2.5');
          separator.style.flexShrink = '0';
          frame.append(separator, footer);
        }

        container.appendChild(panel);
        return controller;
      },

      toggleConfigPanel: function(id) {
        const controller = document.getElementById(id)?.baConfigPanel;
        if (!controller) {
          console.warn(`Config panel with id ${id} not found`);
          return;
        }
        controller.toggle();
      },

      hideAllConfigPanels: function() {
        document.querySelectorAll('.bestiary-mod-config-panel').forEach(panel => panel.baConfigPanel?.hide());
      },

      removeConfigPanel: function(id) {
        const controller = document.getElementById(id)?.baConfigPanel;
        if (!controller) return false;
        controller.remove();
        return true;
      },

      // New UI components
      components: {
        createModal: function(options) {
          return window.BestiaryModAPI.showModal(options);
        },
        
        createScrollContainer: function(options) {
          // Create container
          const container = document.createElement('div');
          container.className = 'relative overflow-hidden frame-pressed-1 surface-dark';
          container.setAttribute('data-bestiary-scroll-root', '');
          const heightValue = options.height ? (typeof options.height === 'number' ? `${options.height}px` : options.height) : '300px';
          container.style.cssText = `position: relative; height: ${heightValue}; --radix-scroll-area-corner-width: 0px; --radix-scroll-area-corner-height: 0px; overflow: hidden;`;
          
          // Create scroll view with game-styled scrollbar
          const scrollView = document.createElement('div');
          scrollView.setAttribute('data-radix-scroll-area-viewport', '');
          scrollView.setAttribute('data-type', 'always');
          scrollView.className = 'h-full w-[calc(100%-12px)] data-[type=\'auto\']:w-full';
          scrollView.style.cssText = 'overflow: hidden scroll;';
          
          // Create content container
          const contentContainer = document.createElement('div');
          contentContainer.style.cssText = 'min-width: 100%; display: table;';
          
          // Add padding container if needed
          const paddingContainer = document.createElement('div');
          paddingContainer.setAttribute('data-nopadding', options.padding === false ? 'true' : 'false');
          paddingContainer.className = 'my-1 grid items-start gap-1 data-[nopadding=\'true\']:my-0';
          paddingContainer.style.cssText = 'grid-template-rows: max-content;';
          
          if (typeof options.content === 'string') {
            paddingContainer.innerHTML = options.content;
          } else if (options.content instanceof HTMLElement) {
            paddingContainer.appendChild(options.content);
          } else if (Array.isArray(options.content)) {
            options.content.forEach(item => {
              if (typeof item === 'string') {
                const itemDiv = document.createElement('div');
                itemDiv.innerHTML = item;
                paddingContainer.appendChild(itemDiv);
              } else if (item instanceof HTMLElement) {
                paddingContainer.appendChild(item);
              }
            });
          }
          
          // Create scrollbar
          const scrollbar = document.createElement('div');
          scrollbar.setAttribute('data-orientation', 'vertical');
          scrollbar.className = 'scrollbar-element frame-1 surface-dark flex touch-none select-none border-0 data-[orientation=\'horizontal\']:h-3 data-[orientation=\'vertical\']:h-full data-[orientation=\'vertical\']:w-3 data-[orientation=\'horizontal\']:flex-col';
          scrollbar.style.cssText = 'position: absolute; top: 0px; right: 0px; bottom: var(--radix-scroll-area-corner-height); display: none;';
          
          // Create scrollbar thumb
          const scrollThumb = document.createElement('div');
          scrollThumb.setAttribute('data-state', 'visible');
          scrollThumb.setAttribute('data-orientation', 'vertical');
          scrollThumb.className = 'relative flex-1 data-[orientation=\'vertical\']:scrollbar-vertical data-[orientation=\'horizontal\']:scrollbar-horizontal';
          scrollThumb.style.cssText = 'width: var(--radix-scroll-area-thumb-width); height: var(--radix-scroll-area-thumb-height); transform: translate3d(0px, 0px, 0px); cursor: pointer;';
          
          // Add scrollbar style
          const style = document.createElement('style');
          style.textContent = `
            [data-bestiary-scroll-root] {
              overflow: hidden !important;
              scrollbar-width: none;
              -ms-overflow-style: none;
            }
            [data-bestiary-scroll-root]::-webkit-scrollbar {
              width: 0;
              height: 0;
              display: none;
            }
            [data-radix-scroll-area-viewport] {
              scrollbar-width: none;
              -ms-overflow-style: none;
              -webkit-overflow-scrolling: touch;
            }
            [data-radix-scroll-area-viewport]::-webkit-scrollbar {
              display: none;
            }
            .scrollbar-vertical {
              background-color: #444;
              border-radius: 3px;
            }
          `;
          
          // Assemble all components
          scrollbar.appendChild(scrollThumb);
          contentContainer.appendChild(paddingContainer);
          scrollView.appendChild(contentContainer);
          container.appendChild(style);
          container.appendChild(scrollView);
          container.appendChild(scrollbar);
          
          // Function to update the scrollbar position based on scroll
          function updateScrollThumb() {
            const containerHeight = scrollView.clientHeight;
            const scrollHeight = scrollView.scrollHeight;
            const scrollTop = scrollView.scrollTop;
            
            if (scrollHeight <= containerHeight) {
              scrollbar.style.display = 'none';
              return;
            }
            
            scrollbar.style.display = 'flex';
            const thumbHeight = Math.max(30, (containerHeight / scrollHeight) * containerHeight);
            const thumbPosition = (scrollTop / (scrollHeight - containerHeight)) * (containerHeight - thumbHeight);
            
            scrollThumb.style.height = `${thumbHeight}px`;
            scrollThumb.style.transform = `translate3d(0px, ${thumbPosition}px, 0px)`;
            scrollbar.style.setProperty('--radix-scroll-area-thumb-height', `${thumbHeight}px`);
          }
          
          // Update on scroll event
          scrollView.addEventListener('scroll', () => {
            updateScrollThumb();
          });
          
          // Handle click and drag on scrollbar
          let isDragging = false;
          let startY = 0;
          let startScrollTop = 0;
          
          // Click on scrollbar (not on thumb)
          scrollbar.addEventListener('click', (e) => {
            // Only handle clicks directly on the scrollbar, not the thumb
            if (e.target === scrollbar) {
              const rect = scrollbar.getBoundingClientRect();
              const clickPositionY = e.clientY - rect.top;
              const containerHeight = scrollView.clientHeight;
              const scrollHeight = scrollView.scrollHeight;
              const thumbHeight = Math.max(30, (containerHeight / scrollHeight) * containerHeight);
              
              // Calculate new scroll position
              let scrollRatio = clickPositionY / containerHeight;
              // Adjust for thumb height
              scrollRatio = Math.min(1, Math.max(0, scrollRatio));
              
              // Apply scroll
              scrollView.scrollTop = scrollRatio * (scrollHeight - containerHeight);
              updateScrollThumb();
            }
          });
          
          // Document-level drag listeners are attached only while a drag is in
          // progress and removed on mouseup, so a scroll container that is created
          // and discarded leaves no permanent listeners (and no detached-DOM leak).
          const onDragMove = (e) => {
            if (!isDragging) return;

            const deltaY = e.clientY - startY;
            const containerHeight = scrollView.clientHeight;
            const scrollHeight = scrollView.scrollHeight;
            const thumbHeight = Math.max(30, (containerHeight / scrollHeight) * containerHeight);

            // Calculate movement ratio based on scrollbar height and content height
            const moveRatio = deltaY / (containerHeight - thumbHeight);
            const scrollDelta = moveRatio * (scrollHeight - containerHeight);

            // Apply scroll
            scrollView.scrollTop = Math.max(0, Math.min(scrollHeight - containerHeight, startScrollTop + scrollDelta));
            updateScrollThumb();
          };

          const onDragEnd = () => {
            if (!isDragging) return;
            isDragging = false;
            document.body.style.userSelect = '';
            document.removeEventListener('mousemove', onDragMove);
            document.removeEventListener('mouseup', onDragEnd);
          };

          // Mouse down on thumb
          scrollThumb.addEventListener('mousedown', (e) => {
            isDragging = true;
            startY = e.clientY;
            startScrollTop = scrollView.scrollTop;
            document.body.style.userSelect = 'none'; // Prevent text selection while dragging
            e.preventDefault(); // Prevent text selection
            document.addEventListener('mousemove', onDragMove);
            document.addEventListener('mouseup', onDragEnd);
          });
          
          // Runs after layout but before the paint, so the bar never shows in a wrong state; also covers rows that are
          // added, removed or hidden by a search later. The observer goes away with the elements.
          const scrollObserver = new ResizeObserver(updateScrollThumb);
          scrollObserver.observe(scrollView);
          scrollObserver.observe(contentContainer);
          
          return {
            element: container,
            scrollView: scrollView,
            contentContainer: paddingContainer,
            addContent: (content) => {
              if (typeof content === 'string') {
                const contentDiv = document.createElement('div');
                contentDiv.innerHTML = content;
                paddingContainer.appendChild(contentDiv);
              } else if (content instanceof HTMLElement) {
                paddingContainer.appendChild(content);
              }
            },
            clear: () => { 
              paddingContainer.innerHTML = '';
            }
          };
        },
        
        createMonsterPortrait: function(options) {
          const tier = Math.min(5, Math.max(1, options.tier || 1));

          const div = document.createElement('div');
          div.style.cssText = 'width: 34px; height: 34px; max-width: 34px; max-height: 34px; background: #333; position: relative; border: 2px solid #555; overflow: hidden;';

          // Add rarity background based on tier (same classes the real component uses)
          const rarityBg = document.createElement('div');
          rarityBg.className = 'has-rarity absolute inset-0 z-1 opacity-80';
          rarityBg.setAttribute('data-rarity', tier);
          div.appendChild(rarityBg);

          // Add tier stars for tier > 1
          if (tier > 1) {
            const tierStars = document.createElement('img');
            tierStars.className = 'tier-stars pixelated absolute right-0 top-0 z-2 opacity-75';
            tierStars.alt = 'star tier';
            tierStars.src = `/assets/icons/star-tier-${Math.min(4, tier)}.png`;
            div.appendChild(tierStars);
          }

          // Left unpositioned (no z-index) so the rarity tint/star badge above always paint
          // on top of it, same as the real component — a positioned img with an equal/higher
          // z-index would otherwise cover the star icon depending on DOM order.
          const img = document.createElement('img');
          img.src = `/assets/portraits/${options.monsterId}.png`;
          img.alt = 'Monster';
          img.style.cssText = 'width: 100%; height: 100%; max-width: 34px; max-height: 34px; object-fit: contain;';

          div.appendChild(img);

          const level = document.createElement('span');
          level.textContent = options.level || 1;
          level.style.cssText = 'position: absolute; z-index: 3; bottom: 0; left: 2px; color: white; font-size: 12px; background: rgba(0,0,0,0.7); padding: 0 2px;';

          div.appendChild(level);

          if (options.onClick) {
            div.style.cursor = 'pointer';
            div.addEventListener('click', options.onClick);
          }

          return div;
        },
        
        createItemPortrait: function(options) {
          const button = document.createElement('button');
          button.className = 'focus-style-visible active:opacity-70';
          button.setAttribute('data-state', 'closed');
          
          const portrait = document.createElement('div');
          portrait.className = 'equipment-portrait surface-darker relative data-[alive=false]:dithered data-[noframes=false]:frame-pressed-1 hover:unset-border-image';
          portrait.setAttribute('data-noframes', 'false');
          portrait.setAttribute('data-alive', options.animated ? 'true' : 'false');
          portrait.setAttribute('data-highlighted', 'true');
          portrait.style.cssText = 'width: 32px; height: 32px; max-width: 32px; max-height: 32px;';
          
          // Add rarity background based on tier
          const rarityBg = document.createElement('div');
          rarityBg.className = 'has-rarity absolute inset-0 z-1 opacity-80';
          rarityBg.setAttribute('data-rarity', Math.min(5, options.tier || 1));
          
          // Create the sprite with proper structure
          const spriteContainer = document.createElement('div');
          spriteContainer.className = `sprite item relative id-${options.itemId}`;
          
          const viewport = document.createElement('div');
          viewport.className = 'viewport';
          
          const img = document.createElement('img');
          img.alt = options.itemId;
          img.setAttribute('data-cropped', 'false');
          img.className = 'spritesheet';
          
          // Handle animated items
          if (options.animated) {
            img.style.cssText = '--cropX: 0; --cropY: 0;';
            
            // If animation frames are specified, set height accordingly
            if (options.frames) {
              const frameHeight = 32 * options.frames;
              img.style.height = frameHeight + 'px';
            }
          } else {
            img.style.cssText = '--cropX: 0; --cropY: 0;';
          }
          
          viewport.appendChild(img);
          spriteContainer.appendChild(viewport);
          
          // Add stat icon if provided
          if (options.stat) {
            const statIconContainer = document.createElement('div');
            statIconContainer.className = 'absolute bottom-0 left-0 z-2 flex size-full items-end pb-1 pl-0.5';
            statIconContainer.style.cssText = 'background: radial-gradient(circle at left bottom, rgba(0, 0, 0, 0.5) 6px, transparent 24px)';
            
            const statIcon = document.createElement('img');
            statIcon.className = 'pixelated size-[calc(11px*var(--zoomFactor))]';
            statIcon.alt = 'stat type';
            
            // Set icon based on stat type
            const statType = options.stat.toLowerCase();
            if (statType === 'ad' || statType === 'attackdamage') {
              statIcon.src = '/assets/icons/attackdamage.png';
            } else if (statType === 'ap' || statType === 'abilitypower') {
              statIcon.src = '/assets/icons/abilitypower.png';
            } else if (statType === 'hp' || statType === 'health') {
              statIcon.src = '/assets/icons/heal.png';
            } else if (statType === 'armor') {
              statIcon.src = '/assets/icons/armor.png';
            } else if (statType === 'mr' || statType === 'magicresist') {
              statIcon.src = '/assets/icons/magicresist.png';
            } else {
              statIcon.src = '/assets/icons/attackdamage.png';
            }
            
            statIconContainer.appendChild(statIcon);
            portrait.appendChild(statIconContainer);
          }
          
          // Assemble the portrait
          portrait.appendChild(rarityBg);
          portrait.appendChild(spriteContainer);
          button.appendChild(portrait);
          
          if (options.onClick) {
            button.addEventListener('click', options.onClick);
          }
          
          return button;
        },
        
        createRoomListItem: function(options) {
          const div = document.createElement('div');
          div.style.cssText = 'display: flex; gap: 10px; padding: 5px; background: #333; margin: 5px 0; border: 1px solid #555;';
          
          const img = document.createElement('img');
          img.src = `/assets/room-thumbnails/${options.roomId}.png`;
          img.alt = options.name || 'Room';
          img.style.cssText = 'width: 80px; height: 60px; object-fit: cover;';
          
          const info = document.createElement('div');
          const title = document.createElement('h4');
          title.textContent = options.name || 'Room';
          title.style.cssText = 'margin: 0 0 5px 0; color: white;';
          
          info.appendChild(title);
          
          div.appendChild(img);
          div.appendChild(info);
          
          if (options.onClick) {
            div.style.cursor = 'pointer';
            div.addEventListener('click', options.onClick);
          }
          
          return div;
        },
        
        createNavBreadcrumb: function(options) {
          const div = document.createElement('div');
          div.style.cssText = 'display: flex; gap: 10px; align-items: center; margin-bottom: 10px;';
          
          if (options.onBack) {
            const backBtn = document.createElement('button');
            backBtn.className = 'focus-style-visible flex items-center justify-center tracking-wide text-whiteRegular disabled:cursor-not-allowed disabled:text-whiteDark/60 disabled:grayscale-50 frame-1 active:frame-pressed-1 surface-regular gap-1 px-2 py-0.5 pb-[3px] pixel-font-14';
            backBtn.style.cssText = 'display: flex; align-items: center; justify-content: center;';
            
            // Create SVG arrow icon
            const svgNS = 'http://www.w3.org/2000/svg';
            const backIcon = document.createElementNS(svgNS, 'svg');
            backIcon.setAttribute('xmlns', svgNS);
            backIcon.setAttribute('width', '24');
            backIcon.setAttribute('height', '24');
            backIcon.setAttribute('viewBox', '0 0 24 24');
            backIcon.setAttribute('fill', 'none');
            backIcon.setAttribute('stroke', 'currentColor');
            backIcon.setAttribute('stroke-width', '2');
            backIcon.setAttribute('stroke-linecap', 'round');
            backIcon.setAttribute('stroke-linejoin', 'round');
            backIcon.setAttribute('class', 'lucide lucide-arrow-left');
            backIcon.style.cssText = 'width: 11px; height: 11px; margin-bottom: 1px; margin-top: 2px;';
            
            const path1 = document.createElementNS(svgNS, 'path');
            path1.setAttribute('d', 'm12 19-7-7 7-7');
            
            const path2 = document.createElementNS(svgNS, 'path');
            path2.setAttribute('d', 'M19 12H5');
            
            backIcon.appendChild(path1);
            backIcon.appendChild(path2);
            
            backBtn.appendChild(backIcon);
            backBtn.addEventListener('click', options.onBack);
            div.appendChild(backBtn);
          }
          
          if (options.paths && options.paths.length) {
            const paths = document.createElement('span');
            paths.style.color = 'white';
            paths.textContent = options.paths.join(' > ');
            div.appendChild(paths);
          }
          
          return div;
        },
        
        createFullItem: function(options) {
          const container = document.createElement('div');
          container.setAttribute('data-noframes', 'false');
          container.setAttribute('data-alive', options.animated ? 'true' : 'false');
          container.className = 'equipment-portrait surface-darker relative data-[alive=\'false\']:dithered data-[noframes=\'false\']:frame-pressed-1';
          
          // Set appropriate size for the container
          const size = options.size || 'medium';
          let cssSize = 'width: 64px; height: 64px;';
          
          if (size === 'small') {
            cssSize = 'width: 48px; height: 48px;';
          } else if (size === 'large') {
            cssSize = 'width: 96px; height: 96px;';
          }
          
          container.style.cssText = cssSize + 'margin: 0 auto;';
          
          // Add rarity background based on tier
          const rarityBg = document.createElement('div');
          rarityBg.className = 'has-rarity absolute inset-0 z-1 opacity-80';
          rarityBg.setAttribute('data-rarity', Math.min(5, options.tier || 1));
          rarityBg.setAttribute('role', 'none');
          container.appendChild(rarityBg);
          
          // Create the sprite with proper structure
          const spriteContainer = document.createElement('div');
          spriteContainer.className = `sprite item relative id-${options.itemId}`;
          spriteContainer.style.cssText = 'position: absolute; top: 0; left: 0; width: 100%; height: 100%; display: flex; justify-content: center; align-items: center;';
          
          const viewport = document.createElement('div');
          viewport.className = 'viewport';
          viewport.style.cssText = 'display: flex; justify-content: center; align-items: center;';
          
          const img = document.createElement('img');
          img.alt = options.itemId;
          img.setAttribute('data-cropped', 'false');
          img.className = 'spritesheet';
          
          // Handle animated items
          if (options.animated) {
            img.style.cssText = '--cropX: 0; --cropY: 0';
            
            // If animation frames are specified, set height accordingly
            if (options.frames) {
              const frameHeight = 32 * options.frames;
              img.style.height = frameHeight + 'px';
            }
          } else {
            img.style.cssText = '--cropX: 0; --cropY: 0';
          }
          
          viewport.appendChild(img);
          spriteContainer.appendChild(viewport);
          container.appendChild(spriteContainer);
          
          // Add stat icon if provided
          if (options.stat) {
            const statIconContainer = document.createElement('div');
            statIconContainer.className = 'absolute bottom-0 left-0 z-2 flex size-full items-end pb-1 pl-0.5';
            statIconContainer.style.cssText = 'background: radial-gradient(circle at left bottom, rgba(0, 0, 0, 0.5) 6px, transparent 24px)';
            
            const statIcon = document.createElement('img');
            statIcon.className = 'pixelated size-[calc(11px*var(--zoomFactor))]';
            statIcon.alt = 'stat type';
            
            // Set icon based on stat type
            const statType = options.stat.toLowerCase();
            if (statType === 'ad' || statType === 'attackdamage') {
              statIcon.src = '/assets/icons/attackdamage.png';
            } else if (statType === 'ap' || statType === 'abilitypower') {
              statIcon.src = '/assets/icons/abilitypower.png';
            } else if (statType === 'hp' || statType === 'health') {
              statIcon.src = '/assets/icons/heal.png';
            } else if (statType === 'armor') {
              statIcon.src = '/assets/icons/armor.png';
            } else if (statType === 'mr' || statType === 'magicresist') {
              statIcon.src = '/assets/icons/magicresist.png';
            } else {
              statIcon.src = '/assets/icons/attackdamage.png';
            }
            
            statIconContainer.appendChild(statIcon);
            container.appendChild(statIconContainer);
          }
          
          if (options.onClick) {
            container.style.cursor = 'pointer';
            container.addEventListener('click', options.onClick);
          }
          
          return container;
        },
        
        createFullMonster: function(options) {
          // Try to get monster metadata to access the correct spriteId and portrait translation
          let spriteId = options.spriteId || options.monsterId;
          let portraitTranslate = '-3px -8px'; // Default translation
          
          try {
            if (globalThis.state && globalThis.state.utils && globalThis.state.utils.getMonster) {
              const monsterData = globalThis.state.utils.getMonster(options.monsterId);
              if (monsterData && monsterData.metadata) {
                if (monsterData.metadata.spriteId) {
                  spriteId = monsterData.metadata.spriteId;
                }
                if (monsterData.metadata.portraitTranslate) {
                  portraitTranslate = monsterData.metadata.portraitTranslate;
                }
              }
            }
          } catch (e) {
            console.warn('Failed to get monster metadata', e);
          }
          
          const container = document.createElement('div');
          container.className = 'container-slot surface-darker relative h-fit p-1';
          
          // Set appropriate size for the container
          const size = options.size || 'medium';
          let cssSize = '';
          
          if (size === 'small') {
            cssSize = 'width: 72px; height: 72px;';
          } else if (size === 'medium') {
            cssSize = 'width: 96px; height: 96px;';
          } else if (size === 'large') {
            cssSize = 'width: 128px; height: 128px;';
          }
          
          if (cssSize) {
            container.style.cssText = cssSize + 'margin: 0 auto;';
          } else {
            container.style.cssText = 'margin: 0 auto;';
          }
          
          // Add rarity background based on tier
          const rarityBg = document.createElement('div');
          rarityBg.className = 'has-rarity absolute inset-0 z-2';
          rarityBg.setAttribute('data-rarity', Math.min(5, options.tier || 1));
          rarityBg.setAttribute('role', 'none');
          container.appendChild(rarityBg);
          
          // Add star tier if provided
          if (options.starTier) {
            const starTierImg = document.createElement('img');
            starTierImg.className = 'pixelated absolute right-0.5 top-0.5 z-4 opacity-75';
            starTierImg.alt = 'star tier';
            starTierImg.src = `/assets/icons/star-tier-lax-${options.starTier}.png`;
            container.appendChild(starTierImg);
          }
          
          // Create monster sprite container
          const spriteContainer = document.createElement('div');
          spriteContainer.className = 'relative z-3 mx-auto flex h-12 w-sprite-2x items-center justify-center';
          
          const spriteOutfit = document.createElement('div');
          spriteOutfit.className = `sprite outfit pointer-events-none id-${spriteId} idle south`;
          spriteOutfit.style.cssText = `translate: ${portraitTranslate}`;
          
          const viewport = document.createElement('div');
          viewport.className = 'viewport';
          
          const img = document.createElement('img');
          img.alt = 'south';
          img.className = 'actor spritesheet';
          img.style.cssText = 'animation-play-state: running';
          
          viewport.appendChild(img);
          spriteOutfit.appendChild(viewport);
          spriteContainer.appendChild(spriteOutfit);
          container.appendChild(spriteContainer);
          
          if (options.level) {
            const level = document.createElement('span');
            level.textContent = options.level;
            level.className = 'pixel-font-16 absolute bottom-0.5 left-1 z-3 text-whiteExp';
            container.appendChild(level);
          }
          
          if (options.onClick) {
            container.style.cursor = 'pointer';
            container.addEventListener('click', options.onClick);
          }
          
          return container;
        }
      }
    }
  };
  
  // Initialize the API and load components
  async function initializeAPI() {
    try {
      // Wait for translations to load (already started earlier)
      while (!translationsLoaded) {
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      
      // Setup a function to expose the utility functions to mods
      const exposeUtilityFunctions = () => {
        // First try to get the utility functions directly from the window object
        const hasSerializeBoard = typeof window.$serializeBoard === 'function';
        const hasReplay = typeof window.$replay === 'function';
        const hasForceSeed = typeof window.$forceSeed === 'function';
        const hasRemoveSeed = typeof window.$removeSeed === 'function';
        const hasConfigureBoard = typeof window.$configureBoard === 'function';
        
        // If we have the utility functions directly, use them
        if (hasSerializeBoard && hasReplay && hasForceSeed && hasRemoveSeed && hasConfigureBoard) {
          
          // Get the maps from window
          const maps = {
            regionNamesToIds: window.regionNamesToIds,
            regionIdsToNames: window.regionIdsToNames,
            mapNamesToIds: window.mapNamesToIds,
            mapIdsToNames: window.mapIdsToNames,
            monsterNamesToGameIds: window.monsterNamesToGameIds,
            monsterGameIdsToNames: window.monsterGameIdsToNames,
            equipmentNamesToGameIds: window.equipmentNamesToGameIds,
            equipmentGameIdsToNames: window.equipmentGameIdsToNames
          };
          
          // Add utility functions to the API
          window.BestiaryModAPI.utility = {
            serializeBoard: window.$serializeBoard,
            replay: window.$replay,
            forceSeed: window.$forceSeed, 
            removeSeed: window.$removeSeed,
            configureBoard: window.$configureBoard,
            maps: maps
          };
          
          
          // Dispatch an event to notify mods that utility functions are ready
          document.dispatchEvent(new CustomEvent('utility-api-ready'));
          return true;
        }
        
        return false;
      };
      
      // Try to expose utility functions immediately if they're already loaded
      if (!exposeUtilityFunctions()) {
        // If not loaded yet, wait for either signal. Both listeners remove
        // themselves (and each other) as soon as the functions are exposed, so
        // they don't linger firing exposeUtilityFunctions() on every page message.

        const onUtilityFunctionsLoaded = () => {
          setTimeout(tryExposeAndCleanup, 100);
        };
        const onUtilityMessage = (event) => {
          if (event.data && event.data.type === 'UTILITY_FUNCTIONS_READY') {
            setTimeout(tryExposeAndCleanup, 100);
          }
        };
        const tryExposeAndCleanup = () => {
          if (exposeUtilityFunctions()) {
            document.removeEventListener('utility-functions-loaded', onUtilityFunctionsLoaded);
            window.removeEventListener('message', onUtilityMessage);
          }
        };

        document.addEventListener('utility-functions-loaded', onUtilityFunctionsLoaded);
        window.addEventListener('message', onUtilityMessage);
      }
      
      // Signal that the API is ready
      document.dispatchEvent(new CustomEvent('bestiary-mod-api-ready'));
    } catch (error) {
      console.error('Error initializing API:', error);
    }
  }
  
  initializeAPI();
})();