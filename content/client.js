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
  sizes: { exclamationmark: [4, 9], yes: [12, 9], no: [10, 8], goldpile: [12, 12], "rune-recycle": [32, 32], "star-tier": [9, 10], speed: [11, 11], fight: [18, 16], autoplay: [9, 10], stamina: [8, 12], highscore: [11, 11], creature: [10, 10], "nickname-change": [32, 32], "star-tier-awaken": [9, 10], info: [11, 11], "shell-count": [11, 11], "match-count": [11, 11], "mini-stamina": [10, 12], codex: [32, 32], taskrank: [10, 10], map: [10, 10] },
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
    .ba-scroll-native * {
      scrollbar-width: thin;
      scrollbar-color: rgba(255, 255, 255, 0.3) rgba(0, 0, 0, 0.35);
    }
    /* Shared form controls (add the class to a checkbox or number input): square inset checkbox and inset number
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
      border: 2px solid #5a5f67 !important;
      border-radius: 0 !important;
      box-shadow: inset 1px 1px 0 rgba(0, 0, 0, 0.6);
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
    .ba-num {
      -moz-appearance: textfield;
      appearance: textfield;
      box-sizing: border-box;
      text-align: center;
      background: #1e2023 !important;
      border: 2px solid #1a1c1f !important;
      border-radius: 0 !important;
      box-shadow: inset 2px 2px 0 rgba(0, 0, 0, 0.45), inset -2px -2px 0 rgba(255, 255, 255, 0.12);
      color: #e6d7b0;
      font-weight: normal !important;
      font-size: 14px !important;
      padding: 0 4px;
    }
    .ba-num:disabled {
      opacity: 0.5;
      cursor: not-allowed;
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
  `;
  return {
    classes: {
      shell: 'ba-panel-shell',
      frame: 'ba-panel-container frame-1 surface-regular pixel-font-14 text-whiteRegular',
      inset: 'frame-pressed-1 surface-dark',
      button: 'ba-panel-button ' + BUTTON,
      // The game's green (start / confirm) and red (stop / delete) button variants
      buttonPrimary: 'ba-panel-button ' + BUTTON.replace('frame-1 active:frame-pressed-1 surface-regular', 'frame-1-green active:frame-pressed-1-green surface-green'),
      buttonDanger: 'ba-panel-button ' + BUTTON.replace('frame-1 active:frame-pressed-1 surface-regular', 'frame-1-red active:frame-pressed-1-red surface-red')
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
    // Scroll area with the game's own scrollbar (same markup as the Codex lists): frame-1 track,
    // pixel handle, 12px gutter. The browser scrollbar is hidden by .ba-scroll-viewport.
    // Give the returned root flex:1 / min-height:0 (or a max-height) so the viewport can scroll.
    scrollArea(content, { maxHeight } = {}) {
        const root = document.createElement('div');
        root.className = 'relative overflow-hidden';
        root.style.display = 'flex';
        root.style.flexDirection = 'column';
        if (maxHeight) root.style.maxHeight = maxHeight;
    
        const viewport = document.createElement('div');
        viewport.className = 'ba-scroll-viewport';
        viewport.style.flex = '1 1 auto';
        viewport.style.minHeight = '0';
        viewport.style.overflowX = 'hidden';
        viewport.style.overflowY = 'scroll';
        viewport.appendChild(content);
    
        const bar = document.createElement('div');
        bar.setAttribute('data-orientation', 'vertical');
        bar.className = 'scrollbar-element frame-1 surface-dark flex touch-none select-none border-0 w-3';
        bar.style.cssText = 'position: absolute; top: 0; right: 0; bottom: 0;';
        const thumb = document.createElement('div');
        thumb.setAttribute('data-orientation', 'vertical');
        thumb.className = 'relative flex-1 scrollbar-vertical';
        thumb.style.cursor = 'pointer';
        bar.appendChild(thumb);
    
        const metrics = () => {
            const view = viewport.clientHeight;
            const total = viewport.scrollHeight;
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
            const top = range > 0 ? Math.round((viewport.scrollTop / range) * travel) : 0;
            // Only touch the DOM when a value changed: every write can re-flow the whole list
            if (scrollable !== shown) {
                shown = scrollable;
                bar.style.display = scrollable ? 'flex' : 'none';
            }
            const nextGutter = scrollable ? '12px' : '0px';
            if (nextGutter !== gutter) {
                gutter = nextGutter;
                root.style.paddingRight = nextGutter;
            }
            if (thumbH !== thumbHeight) {
                thumbHeight = thumbH;
                thumb.style.height = `${thumbH}px`;
            }
            if (top !== thumbTop) {
                thumbTop = top;
                thumb.style.transform = `translate3d(0px, ${top}px, 0px)`;
            }
        };
        // At most one measure per frame, so resizing the panel does not force a layout per event
        let frame = 0;
        const update = () => {
            if (!frame) frame = requestAnimationFrame(apply);
        };
        viewport.addEventListener('scroll', update);
        // Content and viewport size both move the handle
        const observer = new ResizeObserver(update);
        observer.observe(viewport);
        observer.observe(content);
    
        bar.addEventListener('mousedown', (e) => {
            if (e.target === thumb) return;
            const { view, total, thumbH, travel } = metrics();
            if (total <= view || travel <= 0) return;
            const y = e.clientY - bar.getBoundingClientRect().top - thumbH / 2;
            viewport.scrollTop = (Math.min(Math.max(y, 0), travel) / travel) * (total - view);
        });
        thumb.addEventListener('mousedown', (e) => {
            e.preventDefault();
            const startY = e.clientY;
            const startTop = viewport.scrollTop;
            const { view, total, travel } = metrics();
            // Document listeners live only for the length of one drag
            const onMove = (ev) => {
                if (travel > 0) viewport.scrollTop = startTop + ((ev.clientY - startY) / travel) * (total - view);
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
    // Game-style search field: 18px bar, gray input, small clear button. Typing never reaches the game's
    // hotkeys. onInput(value) fires on every change. Returns { bar, input, clearButton, setQuery }.
    searchInput({ placeholder = '', title = '', clearTitle = '', value = '', id = '', onInput } = {}) {
      const bar = document.createElement('div');
      bar.className = 'ba-search-bar flex h-[18px] focus-within:ring-2 focus-within:ring-messageOut';

      const input = document.createElement('input');
      input.type = 'text';
      if (id) input.id = id;
      input.className = 'focus-style-visible pixel-font-16 bg-grayRegular p-1 py-0.5 text-whiteRegular placeholder:text-whiteDark/60 w-full rounded-none';
      input.placeholder = placeholder;
      if (title) input.title = title;
      input.spellcheck = false;
      input.autocomplete = 'off';
      input.value = value;

      const clearButton = document.createElement('button');
      clearButton.type = 'button';
      clearButton.className = 'focus-style-visible flex items-center justify-center tracking-wide text-whiteRegular disabled:cursor-not-allowed disabled:text-whiteDark/60 disabled:grayscale-50 frame-1 active:frame-pressed-1 surface-regular gap-1 px-2 py-0.5 pb-[3px] pixel-font-14 -mb-px h-[19px]';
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
// SuperMod Remote (admin only): phone page <-> this PC through Firebase Auth + RTDB
// ============================================================================
// Security lives in the database rules (auth.uid must be in admin-uids). The engine only runs whitelisted
// commands (getState, setConfig, plus the ones the main mod registers with setCore), re-validated here, and
// keeps just a refresh token. Page: https://styrserver.github.io/rc-page/ (repo styrserver/rc-page).
window.SuperModRemote = window.SuperModRemote || (() => {
  const RC_DB_URL = 'https://vip-list-messages-default-rtdb.europe-west1.firebasedatabase.app';
  // Device names and mod ids. A leading "__" is reserved: the phone page writes remote/__clock to read server time.
  const RC_NAME_RE = /^(?!__)[A-Za-z0-9_-]{1,40}$/;
  const RC_API_KEY = 'AIzaSyCZCStP_M-QBWeKfRNOVg1R5JyTtMjLAPQ';
  const RC_REFRESH_KEY = 'raidHunterRemoteRefreshToken';
  const RC_DEVICE_KEY = 'raidHunterRemoteDeviceId';
  const RC_NONCE_KEY = 'raidHunterRemoteLastNonce';
  const RC_PAUSED_KEY = 'raidHunterRemotePaused'; // set by Disconnect: stay off across reloads, keep the sign-in
  const RC_MAX_CMD_AGE_MS = 5 * 60 * 1000;
  const RC_MAX_ARGS_CHARS = 60000;
  const RC_STREAM_IDLE_MS = 90 * 1000;
  const RC_STATE_CHECK_MS = 5 * 1000;
  const RC_TOKEN_MARGIN_MS = 5 * 60 * 1000;
  const RC_MAX_AUTH_FAILURES = 3;
  const RC_PERMANENT_AUTH = new Set(['INVALID_REFRESH_TOKEN', 'TOKEN_EXPIRED', 'USER_DISABLED', 'USER_NOT_FOUND', 'INVALID_LOGIN_CREDENTIALS', 'INVALID_PASSWORD', 'EMAIL_NOT_FOUND', 'INVALID_EMAIL']);
  const RC_STABLE_CONNECTION_MS = 30 * 1000;
  const RC_INSTANCE_KEY = 'raidHunterRemoteInstanceId'; // localStorage: one id per browser profile (PC)
  const RC_LOCK_NAME = 'ba-supermod-remote'; // Web Lock: only one tab per profile may hold the device name
  const RC_HEARTBEAT_MS = 20 * 1000;
  const RC_PRESENCE_STALE_MS = 60 * 1000;
  const RC_STREAM_QUIET_MS = 45 * 1000; // the database sends a keep-alive about every 30 s; silence longer than this means a dead stream
  const RC_REQUEST_TIMEOUT_MS = 15 * 1000; // one database call; a hung request must not block command handling

  let rcIdToken = null;
  let rcIdTokenExpiresAt = 0;
  let rcRunning = false;
  let rcStreamAbort = null;
  let rcIdleTimer = null;
  let rcReconnectTimer = null;
  let rcSleepResolve = null;
  let rcBackoffMs = 1000;
  let rcAuthFailures = 0;
  let rcStateTimer = null;
  let rcLastStateJson = '';
  let rcLastQuickSig = '';
  let rcLastResult = null;
  let rcProcessing = false;
  let rcRecheck = false;
  let rcConnected = false;
  let rcClaimed = false;
  let rcHeartbeatTimer = null;
  let rcHeartbeatCount = 0;
  let rcHeartbeatBusy = false; // a slow network must not stack heartbeats
  let rcStreamAliveAt = 0; // last time the command stream delivered any bytes
  // Engine health for the heartbeat's remote/{device}/diag record: what the command path is doing, readable without the PC.
  const rcDiag = { build: 'hb-poll-6', step: '', lastCheckMs: 0, lastCheckStatus: 0, checkStartedAt: 0, lastCheckAt: 0, lastCheckError: '', lastCommandAt: 0, lastCommandVia: '', lastCommandWaitMs: 0, streamOpens: 0, streamErrors: 0, lastStreamError: '', buildMs: 0, stateKb: 0 };
  let rcStatusText = 'Not connected';
  let rcCore = null;
  // Bumped by every start and stop: a loop from an earlier start sees a different number and ends, so a
  // stop followed at once by a start (Take over, a new device name) never leaves two loops running.
  let rcLoopGen = 0;
  let rcLastReported = '';

  // Real failures go to the popup Error Log, once per distinct message (a dead network repeats every few seconds).
  function rcReport(where, error) {
      const message = where + ': ' + (error && error.message || error);
      console.warn('[SuperMod Remote] ' + message);
      if (message === rcLastReported) return;
      rcLastReported = message;
      try { window.BestiaryLoaderErrorLog?.report('SuperMod Remote', message); } catch (_) { /* logger not loaded */ }
  }

  function rcSetStatus(text) {
      if (text !== rcStatusText && text !== 'Not connected') { // rcStop() sets that one before every real reason
          const bad = /fail|denied|taken|signed out|reconnect|letters, digits/i.test(text);
          (bad ? console.warn : console.log)('[SuperMod Remote] ' + text);
      }
      rcStatusText = text;
      rcNotify();
  }

  // Tells the Mod Settings UI to redraw (status text, or getInfo() such as the last command result).
  function rcNotify() {
      rcStatusListeners.forEach(listener => {
          try { listener(rcStatusText); } catch (_) { /* the listener's UI is gone */ }
      });
  }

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

  function rcDeviceId() {
      const stored = localStorage.getItem(RC_DEVICE_KEY);
      return stored && RC_NAME_RE.test(stored) ? stored : 'main';
  }

  async function rcAuthPost(url, body, asForm) {
      let res;
      try {
          res = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': asForm ? 'application/x-www-form-urlencoded' : 'application/json' },
              body: asForm ? new URLSearchParams(body).toString() : JSON.stringify(body),
              signal: AbortSignal.timeout(RC_REQUEST_TIMEOUT_MS)
          });
      } catch (_) {
          throw new Error('no connection to Google sign-in, check the network'); // not permanent: the loop retries
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
          const err = new Error(rcAuthMessage(data?.error?.message || ('HTTP ' + res.status)));
          // Only codes that say the credential itself is dead sign the PC out; any other 4xx may be transient, so the loop retries.
          err.permanent = RC_PERMANENT_AUTH.has(String(data?.error?.message || '').split(' ')[0].split(':')[0]);
          throw err;
      }
      return data;
  }

  function rcStoreToken(idToken, expiresInSeconds) {
      rcIdToken = idToken;
      rcIdTokenExpiresAt = Date.now() + Number(expiresInSeconds) * 1000;
  }

  async function rcSignIn(email, password) {
      const data = await rcAuthPost(
          'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + RC_API_KEY,
          { email, password, returnSecureToken: true }
      );
      localStorage.setItem(RC_REFRESH_KEY, data.refreshToken);
      rcStoreToken(data.idToken, data.expiresIn);
  }

  async function rcRefreshIdToken() {
      const refresh = localStorage.getItem(RC_REFRESH_KEY);
      if (!refresh) {
          const err = new Error('No stored sign-in');
          err.permanent = true;
          throw err;
      }
      const data = await rcAuthPost(
          'https://securetoken.googleapis.com/v1/token?key=' + RC_API_KEY,
          { grant_type: 'refresh_token', refresh_token: refresh },
          true
      );
      rcStoreToken(data.id_token, data.expires_in);
      if (data.refresh_token && data.refresh_token !== refresh) {
          localStorage.setItem(RC_REFRESH_KEY, data.refresh_token);
      }
  }

  async function rcGetIdToken() {
      if (!rcIdToken || Date.now() > rcIdTokenExpiresAt - RC_TOKEN_MARGIN_MS) {
          await rcRefreshIdToken();
      }
      return rcIdToken;
  }

  async function rcRequest(method, path, body, extraHeaders) {
      const token = await rcGetIdToken();
      const hasBody = body !== undefined;
      return fetch(
          RC_DB_URL + '/remote/' + rcDeviceId() + (path ? '/' + path : '') + '.json?auth=' + encodeURIComponent(token),
          {
              method,
              headers: { ...(hasBody ? { 'Content-Type': 'application/json' } : {}), ...(extraHeaders || {}) },
              body: hasBody ? JSON.stringify(body) : undefined,
              // The open command stream is a GET of the same URL as the command read. Chrome's HTTP cache lets only one
              // request per URL in flight, so the read queued behind the endless stream and timed out (PUT/DELETE and
              // other URLs were fine). no-store skips the cache and its lock.
              cache: 'no-store',
              signal: AbortSignal.timeout(RC_REQUEST_TIMEOUT_MS)
          }
      );
  }

  function rcHttpError(method, path, res) {
      const error = new Error('Database ' + method + ' ' + (path || 'node') + ' failed: ' + res.status);
      if (res.status === 401 || res.status === 403) {
          error.accessDenied = true;
          rcIdToken = null; // a revoked or expired token: the next call refreshes it
          if (rcStreamAbort) rcStreamAbort.abort(); // the run loop reconnects and counts the denial
      }
      return error;
  }

  async function rcDb(method, path, body) {
      const res = await rcRequest(method, path, body);
      if (!res.ok) throw rcHttpError(method, path, res);
      return res.json().catch(() => null);
  }

  // ---- Presence: one PC per device name ---------------------------------------------------------------
  // remote/{device}/presence = { id: this tab's id, at: server time }. The remote page reads it to know a PC
  // is connected; a second PC asking for a name that is held (fresh heartbeat) is refused.
  function rcInstanceId() {
      let id = localStorage.getItem(RC_INSTANCE_KEY);
      if (!id) {
          id = crypto.randomUUID();
          localStorage.setItem(RC_INSTANCE_KEY, id);
      }
      return id;
  }

  // The browser frees the lock when the tab closes or crashes, so a dead tab never blocks its own PC.
  let rcLockRelease = null;
  async function rcAcquireTabLock() {
      if (rcLockRelease || !navigator.locks) return;
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), 1500); // covers a lock released a moment ago by rcStop()
      try {
          await new Promise((resolve, reject) => {
              navigator.locks.request(RC_LOCK_NAME, { signal: abort.signal }, () => {
                  resolve();
                  return new Promise(release => { rcLockRelease = release; });
              }).catch(reject);
          });
      } catch (error) {
          if (error.name !== 'AbortError') throw error;
          const busy = new Error('Already connected in another tab of this browser');
          busy.tabBusy = true;
          throw busy;
      } finally {
          clearTimeout(timer);
      }
  }

  function rcInUseError() {
      const err = new Error("Device name '" + rcDeviceId() + "' is already in use by another PC");
      err.inUse = true;
      return err;
  }

  // Set after a refusal so the UI can offer "Take over"; the old holder's heartbeat then stops itself.
  let rcNameInUse = false;
  let rcForceClaim = false;

  async function rcClaimPresence() {
      const force = rcForceClaim;
      rcForceClaim = false;
      await rcAcquireTabLock();
      const current = await rcDb('GET', 'presence');
      const fresh = current && Date.now() - Number(current.at || 0) < RC_PRESENCE_STALE_MS;
      if (!force && fresh && current.id !== rcInstanceId()) throw rcInUseError();
      rcNameInUse = false;
      await rcDb('PUT', 'presence', { id: rcInstanceId(), at: { '.sv': 'timestamp' } });
      // Read back: if two PCs claimed in the same instant, the one that was overwritten backs off.
      const check = await rcDb('GET', 'presence');
      if (!check || check.id !== rcInstanceId()) throw rcInUseError();
      rcClaimed = true;
      if (!rcHeartbeatTimer) rcHeartbeatTimer = setInterval(rcHeartbeat, RC_HEARTBEAT_MS);
      window.addEventListener('pagehide', rcOnPageHide);
  }

  async function rcHeartbeat() {
      if (!rcRunning || !rcClaimed || rcHeartbeatBusy) return;
      rcHeartbeatBusy = true;
      try {
          const owner = await rcDb('GET', 'presence/id');
          if (owner && owner !== rcInstanceId()) {
              rcStop();
              rcSetStatus("Device name '" + rcDeviceId() + "' was taken by another PC");
              return;
          }
          if (owner) await rcDb('PUT', 'presence/at', { '.sv': 'timestamp' });
          else {
              // The node was wiped (an old PC closing after a take-over): publish state and presence again.
              await rcDb('PUT', 'presence', { id: rcInstanceId(), at: { '.sv': 'timestamp' } });
              rcLastStateJson = '';
              rcLastQuickSig = '';
              rcPublishState(true);
          }
          // A half-open stream (network change, sleep, a throttled background tab) looks connected but delivers
          // nothing while the heartbeat still works. Drop it so the loop reconnects, and read the command
          // directly now: a command the stream missed must not wait for the 90 s idle timer.
          if (rcConnected && rcStreamAbort && Date.now() - rcStreamAliveAt > RC_STREAM_QUIET_MS) {
              console.warn('[SuperMod Remote] command stream silent for ' + Math.round((Date.now() - rcStreamAliveAt) / 1000) + ' s: reconnecting');
              rcStreamAbort.abort();
          }
          // The stream delivers commands; the poll is only the safety net for a stream that has gone quiet.
          if (!rcConnected || Date.now() - rcStreamAliveAt > RC_HEARTBEAT_MS * 1.5) rcCheckCommand('poll');
          // diag is for reading from outside, so a write every third beat (one minute) is enough.
          rcHeartbeatCount += 1;
          if (rcHeartbeatCount % 3 !== 1) return;
          const now = Date.now();
          rcDb('PUT', 'diag', {
              ...rcDiag,
              connected: rcConnected,
              processing: rcProcessing,
              recheck: rcRecheck,
              streamQuietS: rcStreamAliveAt ? Math.round((now - rcStreamAliveAt) / 1000) : null,
              hidden: document.hidden,
              at: { '.sv': 'timestamp' }
          }).catch(error => console.warn('[SuperMod Remote] diag write failed:', error.message));
      } catch (error) {
          console.warn('[SuperMod Remote] heartbeat failed:', error.message);
      } finally {
          rcHeartbeatBusy = false;
      }
  }

  // Deletes this device's whole node (presence, state, command) so the page sees the PC as gone.
  async function rcReleasePresence() {
      if (!rcClaimed) return;
      rcClaimed = false;
      try {
          if ((await rcDb('GET', 'presence/id')) === rcInstanceId()) await rcDb('DELETE', '');
      } catch (error) {
          rcReport('could not release the device name', error);
      }
  }

  // Closing the tab cannot await anything: a keepalive request still gets out.
  function rcOnPageHide() {
      if (!rcClaimed || !rcIdToken) return;
      try {
          fetch(RC_DB_URL + '/remote/' + rcDeviceId() + '.json?auth=' + encodeURIComponent(rcIdToken), { method: 'DELETE', keepalive: true });
      } catch (_) { /* nothing more to do while unloading */ }
  }

  function rcBuildState() {
      const configs = rcBuildConfigs();
      let core = {};
    try { core = rcCore && rcCore.getState ? rcCore.getState() : {}; } catch (error) { console.warn('[SuperMod Remote] main mod state failed:', error.message); }
      return {
          // Only present when another mod registered; an older page simply ignores it.
          ...(Object.keys(configs).length ? { configsJson: JSON.stringify(configs) } : {}),
          ...core,
          coreActive: !!rcCore,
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
              console.warn('[SuperMod Remote] could not read ' + id + ':', error.message);
          }
      });
      return out;
  }

  function rcQuickSignature() {
      const modsSignature = rcRegisteredMods().map(([id, mod]) => id + ':' + (mod.signature ? mod.signature() : '')).join(';');
      let coreSignature = '';
    try { coreSignature = rcCore && rcCore.signature ? rcCore.signature() : ''; } catch (_) { /* getState reports it */ }
    return [coreSignature, modsSignature, rcLastResult?.nonce || ''].join('|');
  }

  // Writes only when something changed since the last write (no timer-driven traffic).
  async function rcPublishState(force) {
      if (!rcRunning || !rcConnected) return;
      const quick = rcQuickSignature();
      if (!force && quick === rcLastQuickSig) return;
      const buildStartedAt = Date.now();
      const state = rcBuildState();
      const signature = JSON.stringify(state);
      // Read from remote/{device}/diag when a Refresh gets no answer: a slow or huge state is the usual cause.
      rcDiag.buildMs = Date.now() - buildStartedAt;
      rcDiag.stateKb = Math.round(signature.length / 1024);
      if (rcDiag.buildMs > 1000 || rcDiag.stateKb > 500) rcReport('state is heavy', rcDiag.buildMs + ' ms, ' + rcDiag.stateKb + ' KB');
      if (!force && signature === rcLastStateJson) {
          rcLastQuickSig = quick;
          return;
      }
      try {
          await rcDb('PUT', 'state', { ...state, updatedAt: { '.sv': 'timestamp' } });
          rcLastStateJson = signature;
          rcLastQuickSig = quick;
      } catch (error) {
          rcReport('state publish failed', error);
      }
  }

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

  async function rcCheckCommand(via) {
      if (rcProcessing) {
          rcRecheck = true;
          return;
      }
      rcProcessing = true;
      rcDiag.checkStartedAt = Date.now();
      rcDiag.step = 'GET command';
      try {
          // The ETag lets the DELETE below remove only this command: one the phone wrote meanwhile stays (412) and is read next.
          const res = await rcRequest('GET', 'command', undefined, { 'X-Firebase-ETag': 'true' });
          rcDiag.lastCheckStatus = res.status;
          if (!res.ok) throw rcHttpError('GET', 'command', res);
          const etag = res.headers.get('ETag');
          rcDiag.step = 'read body';
          const command = await res.json().catch(() => null);
          rcDiag.lastCheckAt = Date.now();
          rcDiag.lastCheckMs = rcDiag.lastCheckAt - rcDiag.checkStartedAt;
          rcDiag.lastCheckError = '';
          if (!command) return;
          rcDiag.lastCommandAt = Date.now();
          // How long the command waited and what found it: a stream push is about 1 s, a heartbeat poll up to 20 s.
          rcDiag.lastCommandVia = via || 'recheck';
          rcDiag.lastCommandWaitMs = typeof command.ts === 'number' ? Math.max(0, rcDiag.lastCommandAt - command.ts) : -1;
          console.log('[SuperMod Remote] Command ' + String(command.cmd).slice(0, 30) + ' read via ' + rcDiag.lastCommandVia + ' after ' + rcDiag.lastCommandWaitMs + ' ms');
          let result;
          try {
              result = rcExecute(command);
          } catch (error) {
              result = rcFail(typeof command?.nonce === 'string' ? command.nonce : null, 'error: ' + error.message);
          }
          if (result) {
              rcLastResult = result;
              rcNotify();
              console.log('[SuperMod Remote] Command ' + (result.ok ? 'ok' : 'rejected') + ': ' + result.msg);
          }
          rcDiag.step = 'DELETE command';
          let removed;
          if (etag) removed = await rcRequest('DELETE', 'command', undefined, { 'if-match': etag });
          else if ((await rcDb('GET', 'command/nonce')) === command.nonce) removed = await rcRequest('DELETE', 'command');
          else removed = { status: 412 }; // a newer command arrived meanwhile: keep it and read it next
          if (removed.status === 412) rcRecheck = true;
          else if (!removed.ok) throw rcHttpError('DELETE', 'command', removed);
          rcDiag.step = 'publish state';
          await rcPublishState(true);
      } catch (error) {
          rcDiag.lastCheckError = rcDiag.step + ': ' + String(error && error.message || error).slice(0, 100);
          rcReport('command check failed', error);
      } finally {
          rcProcessing = false;
          rcDiag.checkStartedAt = 0;
          rcDiag.step = '';
          if (rcRecheck) {
              rcRecheck = false;
              rcCheckCommand();
          }
      }
  }

  function rcArmIdleTimer(controller) {
      if (rcIdleTimer) clearTimeout(rcIdleTimer);
      rcIdleTimer = setTimeout(() => {
          rcIdleTimer = null;
          controller.abort();
      }, RC_STREAM_IDLE_MS);
  }

  // Server-sent events from the database: one open connection, no polling.
  async function rcOpenStream(gen) {
      const token = await rcGetIdToken();
      if (gen !== rcLoopGen) return;
      const controller = new AbortController();
      rcStreamAbort = controller;
      rcArmIdleTimer(controller); // also covers a connect that never gets an answer
      const res = await fetch(
          RC_DB_URL + '/remote/' + rcDeviceId() + '/command.json?auth=' + encodeURIComponent(token),
          { headers: { Accept: 'text/event-stream' }, signal: controller.signal }
      );
      if (gen !== rcLoopGen) {
          controller.abort();
          return;
      }
      if (res.status === 401 || res.status === 403) {
          rcIdToken = null;
          const err = new Error('access denied');
          err.accessDenied = true;
          throw err;
      }
      if (!res.ok || !res.body) throw new Error('stream failed: ' + res.status);

      const connectedAt = Date.now();
      rcStreamAliveAt = connectedAt;
      rcDiag.streamOpens += 1;
      rcAuthFailures = 0;
      rcConnected = true;
      rcSetStatus('Connected');
      rcArmIdleTimer(controller);
      rcCheckCommand('open'); // pick up a command that arrived while the PC was offline
      rcPublishState(true);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      try {
          while (rcRunning && gen === rcLoopGen) {
              const { value, done } = await reader.read();
              if (done) break;
              rcStreamAliveAt = Date.now();
              rcArmIdleTimer(controller);
              buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
              let end;
              while ((end = buffer.indexOf('\n\n')) !== -1) {
                  const block = buffer.slice(0, end);
                  buffer = buffer.slice(end + 2);
                  const match = /^event: (.+)$/m.exec(block);
                  const eventName = match ? match[1].trim() : '';
                  if (eventName === 'put' || eventName === 'patch') {
                      // A deleted command arrives as data null: nothing to read.
                      const dataLine = /^data: (.*)$/m.exec(block);
                      let payload = null;
                      try { payload = dataLine ? JSON.parse(dataLine[1]) : null; } catch (_) { /* unreadable: read it */ payload = {}; }
                      if (!payload || payload.data !== null) rcCheckCommand('stream');
                  } else if (eventName === 'cancel' || eventName === 'auth_revoked') {
                      rcIdToken = null; // token expired: reconnect with a fresh one
                      controller.abort();
                  }
              }
          }
      } finally {
          controller.abort(); // an old loop leaving must also close its own connection
          if (gen === rcLoopGen) { // otherwise a newer loop owns the connection state and timers now
              rcConnected = false;
              if (Date.now() - connectedAt > RC_STABLE_CONNECTION_MS) rcBackoffMs = 1000;
              if (rcIdleTimer) {
                  clearTimeout(rcIdleTimer);
                  rcIdleTimer = null;
              }
          }
      }
  }

  function rcSleep(ms) {
      return new Promise(resolve => {
          rcSleepResolve = resolve;
          rcReconnectTimer = setTimeout(() => {
              rcReconnectTimer = null;
              rcSleepResolve = null;
              resolve();
          }, ms);
      });
  }

  async function rcRunLoop(gen) {
      const alive = () => rcRunning && gen === rcLoopGen;
      while (alive()) {
          try {
              if (!rcClaimed) await rcClaimPresence();
              if (!alive()) return;
              await rcOpenStream(gen);
          } catch (error) {
              if (!alive()) return;
              if (error.tabBusy) {
                  rcStop();
                  rcSetStatus(error.message);
                  return;
              }
              if (error.inUse) {
                  rcStop();
                  rcNameInUse = true;
                  rcSetStatus(error.message);
                  return;
              }
              if (error.permanent) {
                  await rcSignOut();
                  rcSetStatus('Signed out: ' + error.message);
                  return;
              }
              if (error.accessDenied) {
                  rcAuthFailures += 1;
                  if (rcAuthFailures >= RC_MAX_AUTH_FAILURES) {
                      rcStop();
                      rcSetStatus('Access denied: check the rules and admin-uids');
                      return;
                  }
              } else if (error.name !== 'AbortError') {
                  console.warn('[SuperMod Remote] connection lost:', error.message);
              }
              rcDiag.streamErrors += 1;
              rcDiag.lastStreamError = String(error && error.message || error).slice(0, 120);
          }
          if (!alive()) return;
          rcSetStatus('Reconnecting...');
          await rcSleep(rcBackoffMs);
          if (!alive()) return;
          rcBackoffMs = Math.min(rcBackoffMs * 2, 60000);
      }
  }

  function rcStart() {
      if (rcRunning || !localStorage.getItem(RC_REFRESH_KEY)) return;
      rcRunning = true;
      rcAuthFailures = 0;
      rcSetStatus('Connecting...');
      if (!rcStateTimer) {
          rcStateTimer = setInterval(() => rcPublishState(false), RC_STATE_CHECK_MS);
      }
      rcRunLoop(++rcLoopGen);
  }

  function rcStop() {
      rcLoopGen += 1;
      rcRunning = false;
      rcConnected = false;
      if (rcStreamAbort) {
          try { rcStreamAbort.abort(); } catch (_) { /* already closed */ }
          rcStreamAbort = null;
      }
      if (rcIdleTimer) {
          clearTimeout(rcIdleTimer);
          rcIdleTimer = null;
      }
      if (rcReconnectTimer) {
          clearTimeout(rcReconnectTimer);
          rcReconnectTimer = null;
      }
      if (rcSleepResolve) {
          rcSleepResolve();
          rcSleepResolve = null;
      }
      if (rcStateTimer) {
          clearInterval(rcStateTimer);
          rcStateTimer = null;
      }
      if (rcHeartbeatTimer) {
          clearInterval(rcHeartbeatTimer);
          rcHeartbeatTimer = null;
      }
      window.removeEventListener('pagehide', rcOnPageHide);
      if (rcLockRelease) {
          rcLockRelease();
          rcLockRelease = null;
      }
      rcClaimed = false;
      rcIdToken = null;
      rcIdTokenExpiresAt = 0;
      rcLastStateJson = '';
      rcLastQuickSig = '';
      rcSetStatus('Not connected');
  }

  async function rcSignOut() {
      await rcReleasePresence(); // needs the stored sign-in, so it runs before the token is removed
      rcStop();
      localStorage.removeItem(RC_REFRESH_KEY);
      localStorage.removeItem(RC_PAUSED_KEY);
      rcNotify(); // signed-in state changed even when the status text did not
  }

  // Disconnect without signing out: the name is freed and the remote stays off (also after a reload) until Connect.
  async function rcPause() {
      await rcReleasePresence();
      rcStop();
      localStorage.setItem(RC_PAUSED_KEY, '1');
      rcSetStatus('Disconnected (still signed in)');
  }

  // Used by the Mod Settings admin section (the UI lives there, the engine stays here).
  const rcStatusListeners = new Set();
  const rcApi = {
      getStatus: () => rcStatusText,
      getDevice: rcDeviceId,
      isSignedIn: () => !!localStorage.getItem(RC_REFRESH_KEY),
      onStatus(listener) {
          rcStatusListeners.add(listener);
          return () => rcStatusListeners.delete(listener);
      },
      canTakeOver: () => rcNameInUse && !rcRunning,
      async connect(device, email, password, takeOver) {
          if (!RC_NAME_RE.test(device)) {
              rcSetStatus('Device name: letters, digits, - and _ only (not starting with __)');
              return;
          }
          const needsSignIn = !!email || !localStorage.getItem(RC_REFRESH_KEY);
          if (needsSignIn && (!email || !password)) {
              rcSetStatus('Sign-in failed: enter the email and the password');
              return;
          }
          await rcReleasePresence();
          rcStop();
          rcNameInUse = false;
          rcForceClaim = !!takeOver;
          localStorage.setItem(RC_DEVICE_KEY, device);
          localStorage.removeItem(RC_PAUSED_KEY);
          try {
              // Already signed in (e.g. the name was taken and you pick another): no password needed.
              if (needsSignIn) {
                  rcSetStatus('Signing in...');
                  await rcSignIn(email, password);
              }
              rcStart();
          } catch (error) {
              rcSetStatus('Sign-in failed: ' + error.message);
          }
      },
      isRunning: () => rcRunning,
      isConnected: () => rcConnected,
      isPaused: () => !!localStorage.getItem(RC_PAUSED_KEY),
      // Admin sign-in for other admin-only database writes (chat moderation). Null when not signed in;
      // works while disconnected, throws when the stored sign-in can not be refreshed.
      getIdToken: async () => (localStorage.getItem(RC_REFRESH_KEY) ? rcGetIdToken() : null),
      disconnect: () => rcPause(),
      signOut: () => rcSignOut(),
      // What the Mod Settings UI shows while connected.
      getInfo() {
          const mods = [];
          if (rcCore) mods.push('Raid Hunter');
          rcRegisteredMods().forEach(([id, mod]) => mods.push(String(mod.title || id)));
          return { device: rcDeviceId(), connected: rcConnected, mods, lastResult: rcLastResult ? { ...rcLastResult } : null };
      },
      // The main mod (Raid Hunter) plugs in its own state and commands: { signature(), getState(), commands: { name(args) -> {ok,msg} } }.
      setCore(core) {
          rcCore = core || null;
          console.log('[SuperMod Remote] main mod ' + (rcCore ? 'plugged in' : 'unplugged'));
          // Next tick: a mod registering while its file is still loading has not set up its state yet.
          if (rcRunning) setTimeout(() => rcPublishState(true), 0);
      },
      // Other mods: registerMod(id, { title, signature, getConfig, getSchema, apply }); unregisterMod(id) on cleanup.
      registerMod(id, definition) {
          (window.BARemoteMods = window.BARemoteMods || {})[id] = definition;
          if (rcRunning) setTimeout(() => rcPublishState(false), 0);
      },
      unregisterMod(id) {
          if (!window.BARemoteMods) return;
          delete window.BARemoteMods[id];
          if (!Object.keys(window.BARemoteMods).length) delete window.BARemoteMods;
      }
  };

  localStorage.removeItem('superModRemotePlainCommands'); // left by the old timeout workaround

  // A no-op unless an admin signed in before (stored refresh token) and did not press Disconnect.
  if (!localStorage.getItem(RC_PAUSED_KEY)) rcStart();
  else rcStatusText = 'Disconnected (still signed in)';
  return rcApi;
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
  
  const MOD_TOGGLE_SIZE = 35;
  const MOD_TOGGLE_MARGIN = 10;
  const MOD_TOGGLE_GAP = 10;
  // Keep below game dropdowns/menus (z-modals = 200) but above normal board UI (z-1..z-10).
  const MOD_BAR_Z_INDEX = 101;
  // Mod-button settings panels — above mod UI panels (Awaken Tracker 150, etc.) and mod overlays (~10003).
  const MOD_CONFIG_PANEL_Z_INDEX = 100005;
  const MOD_CONFIG_PANEL_OVERLAY_Z_INDEX = MOD_CONFIG_PANEL_Z_INDEX - 1;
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
    container.style.cssText = `
      position: fixed;
      bottom: 60px; /* Posicionado acima do wrapper de botões */
      right: 10px;
      z-index: ${MOD_CONFIG_PANEL_Z_INDEX};
    `;
    
    document.body.appendChild(container);
    return container;
  }

  const CONFIG_PANEL_MODAL_CONFIG = {
    maxWidth: 350,
    maxHeight: 800,
    viewportPadding: 16,
    minWidth: 280,
    minHeight: 200
  };

  function getConfigPanelModalDimensions(options = {}) {
    const pad = CONFIG_PANEL_MODAL_CONFIG.viewportPadding * 2;
    const maxWidth = options.width ?? CONFIG_PANEL_MODAL_CONFIG.maxWidth;
    const maxHeight = options.height ?? CONFIG_PANEL_MODAL_CONFIG.maxHeight;
    return {
      width: Math.max(
        CONFIG_PANEL_MODAL_CONFIG.minWidth,
        Math.min(maxWidth, window.innerWidth - pad)
      ),
      height: Math.max(
        CONFIG_PANEL_MODAL_CONFIG.minHeight,
        Math.min(maxHeight, window.innerHeight - pad)
      )
    };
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
      
      // Base centering; add explicit dimensions when mod provides width/height so no resize-after-paint
      let modalStyle = 'pointer-events: auto; position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); z-index: 9999;';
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
        defaultBtn.textContent = 'Close';
        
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
      getSupportedLocales: () => ['en-US', 'pt-BR']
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
      createConfigSection: function(options = {}) {
        const {
          title = '',
          modId = 'mod',
          sectionId = 'section',
          defaultExpanded = false,
          parent = null
        } = options;

        const STORAGE_KEY = 'bestiary-config-section-state';
        const stateKey = `${modId}:${sectionId}`;

        const readStates = () => {
          try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return {};
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? parsed : {};
          } catch (_) {
            return {};
          }
        };

        const writeExpanded = (expanded) => {
          try {
            const states = readStates();
            states[stateKey] = !!expanded;
            localStorage.setItem(STORAGE_KEY, JSON.stringify(states));
          } catch (_) { /* ignore */ }
        };

        const states = readStates();
        const hasStored = Object.prototype.hasOwnProperty.call(states, stateKey);
        let expanded = hasStored ? !!states[stateKey] : !!defaultExpanded;

        const section = document.createElement('fieldset');
        section.className = 'bestiary-config-section';
        section.setAttribute('data-section-id', sectionId);
        section.style.cssText = 'border: 1px solid #666; border-radius: 4px; padding: 4px 8px 6px; margin: 0;';

        const legend = document.createElement('legend');
        legend.style.cssText = 'font-weight: bold; color: #0c6; cursor: pointer; user-select: none; display: inline-flex; align-items: center; gap: 4px; padding: 0 2px; font-size: 13px; line-height: 1.2;';
        legend.title = modUiText('common.clickToExpandCollapse', 'Click to expand/collapse');

        const chevron = document.createElement('span');
        chevron.className = 'bestiary-config-section-chevron';
        chevron.style.cssText = 'font-size: 9px; line-height: 1; display: inline-block; width: 9px;';

        const titleSpan = document.createElement('span');
        titleSpan.textContent = title;

        legend.appendChild(chevron);
        legend.appendChild(titleSpan);
        section.appendChild(legend);

        const body = document.createElement('div');
        body.className = 'bestiary-config-section-body';
        body.style.cssText = 'display: flex; flex-direction: column; gap: 6px;';
        section.appendChild(body);

        const applyExpanded = (next) => {
          expanded = !!next;
          body.style.display = expanded ? 'flex' : 'none';
          chevron.textContent = expanded ? '▼' : '▶';
          section.setAttribute('data-expanded', expanded ? 'true' : 'false');
        };

        applyExpanded(expanded);

        legend.addEventListener('click', (e) => {
          e.preventDefault();
          applyExpanded(!expanded);
          writeExpanded(expanded);
        });

        if (parent instanceof HTMLElement) {
          parent.appendChild(section);
        }

        return {
          section,
          body,
          setExpanded: (value) => {
            applyExpanded(value);
            writeExpanded(expanded);
          },
          isExpanded: () => expanded
        };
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
        
        if (options.text !== undefined) {
          storeModButtonMetadata(
            button,
            options.text,
            options.icon ?? button._buttonIcon,
            options.tooltip ?? button.title
          );
          applyModButtonLabel(button);
        } else if (options.icon !== undefined) {
          storeModButtonMetadata(button, button._buttonText, options.icon, options.tooltip ?? button.title);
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
      
      createConfigPanel: function(options) {
        // Build the panel
        const { id, title, modId, content, buttons = [] } = options;
        
        const container = createModConfigContainer();
        
        const existingPanel = document.getElementById(id);
        if (existingPanel) {
          existingPanel.parentNode.removeChild(existingPanel);
        }
        
        // Create overlay to capture clicks outside the panel
        const overlay = document.createElement('div');
        overlay.style.cssText = `position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0, 0, 0, 0.5); z-index: ${MOD_CONFIG_PANEL_OVERLAY_Z_INDEX};`;
        overlay.style.display = 'none';
        document.body.appendChild(overlay);
        
        const panel = document.createElement('div');
        panel.id = id;
        panel.className = 'bestiary-mod-config-panel';
        panel.setAttribute('data-mod-id', modId || '');
        panel.style.cssText = `
          background: rgba(0, 0, 0, 0.95);
          border: 1px solid #444;
          border-radius: 8px;
          padding: 10px;
          box-shadow: 0 0 10px rgba(0, 0, 0, 0.5);
          display: none;
          z-index: ${MOD_CONFIG_PANEL_Z_INDEX};
          position: relative;
          box-sizing: border-box;
          flex-direction: column;
          overflow: hidden;
        `;
        
        if (title) {
          const titleEl = document.createElement('h3');
          titleEl.textContent = title;
          titleEl.style.cssText = 'margin-top: 0; padding-bottom: 10px; border-bottom: 1px solid #333; color: white; flex-shrink: 0;';
          panel.appendChild(titleEl);
        }
        
        const contentEl = document.createElement('div');
        contentEl.className = 'bestiary-config-panel-scroll';
        contentEl.style.cssText = 'margin: 8px 0; color: white; flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch;';
        populateConfigPanelScrollContent(contentEl, content);
        
        panel.appendChild(contentEl);
        
        if (buttons.length) {
          const btnContainer = document.createElement('div');
          btnContainer.style.cssText = 'display: flex; justify-content: flex-end; gap: 10px;';
          
          buttons.forEach(btn => {
            const btnEl = document.createElement('button');
            btnEl.textContent = btn.text || 'OK';
            btnEl.style.cssText = `
              padding: 8px 16px;
              border: none;
              border-radius: 4px;
              cursor: pointer;
              background: ${btn.primary ? '#4CAF50' : '#555'};
              color: white;
            `;
            
            btnEl.addEventListener('click', () => {
              if (btn.onClick) btn.onClick(btnEl, panel);
              if (btn.closeOnClick !== false) {
                panel.style.display = 'none';
              }
            });
            
            btnContainer.appendChild(btnEl);
          });
          
          panel.appendChild(btnContainer);
        }
        
        container.appendChild(panel);

        const applyFallbackLayout = () => {
          const dimensions = getConfigPanelModalDimensions(options);
          panel.style.width = `${dimensions.width}px`;
          panel.style.maxWidth = `${dimensions.width}px`;
          panel.style.maxHeight = `${dimensions.height}px`;
          panel.style.display = panel.style.display === 'none' ? 'none' : 'flex';
        };

        let fallbackResizeListener = null;

        const startFallbackLayout = () => {
          applyFallbackLayout();
          if (!fallbackResizeListener) {
            fallbackResizeListener = () => applyFallbackLayout();
            window.addEventListener('resize', fallbackResizeListener);
          }
        };

        const stopFallbackLayout = () => {
          if (fallbackResizeListener) {
            window.removeEventListener('resize', fallbackResizeListener);
            fallbackResizeListener = null;
          }
        };
        
        // Add click event to overlay to close the panel
        overlay.addEventListener('click', () => {
          panel.style.display = 'none';
          overlay.style.display = 'none';
          stopFallbackLayout();
        });
        
        return {
          element: panel,
          show: () => { 
            panel.style.display = 'flex';
            overlay.style.display = 'block';
            startFallbackLayout();
            if (typeof options.onOpen === 'function') {
              try {
                options.onOpen();
              } catch (error) {
                console.error('[Mod Loader] Config panel onOpen failed:', error);
              }
            }
          },
          hide: () => { 
            panel.style.display = 'none'; 
            overlay.style.display = 'none';
            stopFallbackLayout();
          },
          toggle: () => { 
            const willShow = panel.style.display === 'none';
            panel.style.display = willShow ? 'flex' : 'none';
            overlay.style.display = willShow ? 'block' : 'none';
            if (willShow) {
              startFallbackLayout();
              if (typeof options.onOpen === 'function') {
                try {
                  options.onOpen();
                } catch (error) {
                  console.error('[Mod Loader] Config panel onOpen failed:', error);
                }
              }
            } else {
              stopFallbackLayout();
            }
          },
          remove: () => {
            stopFallbackLayout();
            if (panel.parentNode) {
              panel.parentNode.removeChild(panel);
            }
            if (overlay.parentNode) {
              overlay.parentNode.removeChild(overlay);
            }
          }
        };
      },
      
      toggleConfigPanel: function(id) {
        const panel = document.getElementById(id);
        if (!panel) {
          console.warn(`Config panel with id ${id} not found`);
          return;
        }
        
        const isVisible = panel.style.display === 'none' || !panel.style.display;
        panel.style.display = isVisible ? 'flex' : 'none';
        if (isVisible) {
          const dimensions = getConfigPanelModalDimensions({});
          panel.style.width = `${dimensions.width}px`;
          panel.style.maxWidth = `${dimensions.width}px`;
          panel.style.maxHeight = `${dimensions.height}px`;
        }
        
        // Find and toggle the overlay
        const overlays = document.querySelectorAll('div[style*="position: fixed"][style*="top: 0"][style*="left: 0"][style*="right: 0"][style*="bottom: 0"][style*="background: rgba(0, 0, 0, 0.5)"]');
        if (overlays.length > 0) {
          // Find the matching overlay (the one without a visible modal)
          const overlay = Array.from(overlays).find(o => !o.nextElementSibling || o.nextElementSibling.style.display === 'none');
          if (overlay) {
            overlay.style.display = isVisible ? 'block' : 'none';
          }
        }
      },
      
      hideAllConfigPanels: function() {
        const panels = document.querySelectorAll('.bestiary-mod-config-panel');
        panels.forEach(panel => {
          panel.style.display = 'none';
        });
        
        // Hide all overlays
        const overlays = document.querySelectorAll('div[style*="position: fixed"][style*="top: 0"][style*="left: 0"][style*="right: 0"][style*="bottom: 0"][style*="background: rgba(0, 0, 0, 0.5)"]');
        overlays.forEach(overlay => {
          overlay.style.display = 'none';
        });
      },
      
      removeConfigPanel: function(id) {
        const panel = document.getElementById(id);
        if (panel && panel.parentNode) {
          panel.parentNode.removeChild(panel);
          
          // Remove associated overlay if exists
          const overlays = document.querySelectorAll('div[style*="position: fixed"][style*="top: 0"][style*="left: 0"][style*="right: 0"][style*="bottom: 0"][style*="background: rgba(0, 0, 0, 0.5)"]');
          overlays.forEach(overlay => {
            if (!overlay.nextElementSibling || overlay.nextElementSibling.style.display === 'none') {
              if (overlay.parentNode) {
                overlay.parentNode.removeChild(overlay);
              }
            }
          });
          
          return true;
        }
        return false;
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
          scrollbar.style.cssText = 'position: absolute; top: 0px; right: 0px; bottom: var(--radix-scroll-area-corner-height); --radix-scroll-area-thumb-height: 93.58887171561051px;';
          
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
          
          // Initial calculation
          setTimeout(() => {
            updateScrollThumb();
          }, 100);
          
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
              
              // Recalculate scrollbar
              setTimeout(() => {
                updateScrollThumb();
              }, 50);
            },
            clear: () => { 
              paddingContainer.innerHTML = '';
              
              // Recalculate scrollbar
              setTimeout(() => {
                updateScrollThumb();
              }, 50);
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