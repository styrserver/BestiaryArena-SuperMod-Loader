# Bestiary Arena Mod Development Guide

This guide provides comprehensive documentation on creating mods for Bestiary Arena using the Mod Loader. It covers the API available to mods, how to create UIs that match the game's style, and best practices for mod development.

## Table of Contents

- [Bestiary Arena Mod Development Guide](#bestiary-arena-mod-development-guide)
  - [Table of Contents](#table-of-contents)
  - [Introduction](#introduction)
  - [Getting Started](#getting-started)
    - [Sharing a Mod as a Community Mod](#sharing-a-mod-as-a-community-mod)
    - [Adding a New Built-in Mod to the Extension](#adding-a-new-built-in-mod-to-the-extension)
    - [Logging & Error Log](#logging--error-log-popup-debug)
    - [Basic Mod Template](#basic-mod-template)
  - [Mod Structure](#mod-structure)
    - [Context](#context)
    - [Lifecycle](#lifecycle)
  - [The API](#the-api)
    - [Error Handling](#error-handling)
  - [UI Components](#ui-components)
    - [Responsive modals](#responsive-modals)
    - [Floating panel look](#floating-panel-look-windowbapanelstyle)
      - [Panel skeleton](#panel-skeleton)
      - [Standard for new and converted panels](#standard-for-new-and-converted-panels)
  - [Game State](#game-state)
  - [Best Practices](#best-practices)
    - [Compatibility](#compatibility)
    - [Game integration gotchas](#game-integration-gotchas)
  - [Mod Coordination System](#mod-coordination-system)
    - [Overview](#overview)
    - [Registering Your Mod](#registering-your-mod)
    - [Updating Mod State](#updating-mod-state)
    - [Checking Other Mods](#checking-other-mods)
    - [Resource Control](#resource-control)
    - [Event Subscriptions](#event-subscriptions)
    - [Cleanup](#cleanup)
    - [Priority System](#priority-system)
  - [SuperMods Remote (phone page)](#supermods-remote-phone-page)
  - [Loader Internals](#loader-internals)
  - [Examples](#examples)
    - [Simple Mod: Show Current Monster Count](#simple-mod-show-current-monster-count)
    - [Advanced Mod: Map Analysis Tool](#advanced-mod-map-analysis-tool)
    - [Advanced Mod: Custom Room Creator](#advanced-mod-custom-room-creator)
  - [Further Resources](#further-resources)

## Introduction

The Bestiary Arena Mod Loader allows you to create custom modifications for the game that can extend its functionality, add new features, or change the user experience. Mods are JavaScript files that run in the context of the game and have access to a powerful API that lets them interact with game state and UI.

**Note**: The Mod Loader routes all console output through one controller. Just use `console.log()` / `console.warn()` / `console.error()` directly — verbosity is the popup's **Debug → Log Level** control, no manual debug wrappers needed.

## Getting Started

To create a mod, you need to:

1. Create a JavaScript file
2. Add it to the extension through the popup interface, either as a local mod or via a Gist URL
3. Enable the mod in the Mod Loader settings

### Sharing a Mod as a Community Mod

Community mods are public GitHub Gists listed on the wiki [Scripts page](https://bestiaryarena.wiki.gg/wiki/Scripts). The popup's **Community** tab reads that page and installs a mod from its Gist in one click (installed disabled, so players switch it on themselves).

**Description.** The text shown under your mod's name comes from the **Gist description** field, the single line above the file editor when you create a Gist (or via **Edit** on an existing one). Keep it to one short sentence about what the mod does. If the Gist has no description, the popup uses the description from the wiki table, and if that is empty too it shows *"The author has not provided a description."* The description is saved with the mod when a player installs it, and refreshed when they update it.

**Updates.** Each edit to your Gist is a new revision. The popup compares the latest revision with the one a player installed and shows an **Update** button. Once a Gist has been revised, the list also shows an **Updated** date and revision number (`rev N`, the count of revisions, so several edits on one day can be told apart). Revisions have no name or message, so put a version in your script header if you want one visible. Players can also enable **Auto-update** per mod (off by default); it checks every 6 hours and when they press **Refresh**, and the new script is used on the next game page load. Only edit the Gist with changes you want everyone on Auto-update to receive.

**Checklist.**

1. Create a public Gist containing a single script file (the same format as the template below).
2. Fill in the Gist description.
3. Add a row to the wiki Scripts table with your Gist link, a description, the date and your profile link.

Community mods are not reviewed by the extension team, and players are warned in the popup that installing them is at their own risk.

### Adding a New Built-in Mod to the Extension

If you're developing a mod to be included with the extension (not a user-generated mod):

**1. `content/mod-registry.js`**: add the filename to `DATABASE_MODS`, `OFFICIAL_MODS`, `SUPER_MODS`, or `OT_MODS`. This is the only copy of the lists; the background worker, popup and game page all load it.

```javascript
const SUPER_MODS = [
  'Autoseller.js',
  'Mod Settings.js',
  'Your New Mod.js',  // ← Add here
  // ...
];
```

**2. Locales**: unless the mod is in `HIDDEN_MODS`, add its one-line description to **both** `assets/locales/en-US.json` and `assets/locales/pt-BR.json` under `popup.modDescriptions`, keyed by the mod's display name.

**Then run** `node tools/check-mod-lists.mjs` (also part of `node tools/check-all.mjs`). It fails when a listed mod has no file or no description, and when a translation key is missing, unused, or differs between the two locale files (keys or `{placeholders}`). It understands keys built from a prefix (`` `mods.x.${key}` ``, `hp + 'title'`); spell the prefix out as a string that starts with `mods.`.

**After updating:** reload the extension in your browser (`chrome://extensions` → Reload). The popup reads bundled mods from extension storage; `background.js` merges any new registry entries into storage when you open the popup. If a mod still does not appear, refresh a Bestiary Arena tab once so the content script re-registers mods, or use the popup’s **Reset local mods** button and refresh the game tab.

### Logging & Error Log (popup Debug)

Every `console.*` call in every context (page, content script, background) goes through
one controller, `content/ba-logger.js`. Just call `console.log()` / `console.warn()` /
`console.error()` directly — **do not** wrap them in `if (window.BESTIARY_DEBUG)` checks
or reassign `console.*` yourself.

Verbosity is the popup **Debug → Log Level** control (`silent` / `errors` / `warnings` /
`info` / `verbose`, default `errors`), applied live to open game tabs — no refresh:

- `console.log` / `console.info` print at `info` and above
- `console.warn` prints at `warnings` and above
- `console.error` **always** prints, at every level

Mods run with a `//# sourceURL` trailer, so DevTools shows `Mod_Name.js:123` for their
log lines (not `VM123:456`). `window.BESTIARY_DEBUG` still exists as a read-only
back-compat alias (`true` only when the level is `verbose`).

The popup **Error Log** works without DevTools (useful on mobile WebExtensions):

| Always recorded (any log level) | Not recorded |
|---------------------------------|--------------|
| `console.error` (with stack/detail) | `console.warn` / `console.log` / `console.info` |
| `console.assert` failures | |
| Uncaught errors + unhandled rejections | |
| Mod/loader load failures, background fetch failures | |

- Persists in extension storage (last 300 entries) until **Clear**
- Prepends a sticky Device / Browser header (survives **Clear**; included when copying)
- Expand **Debug** to auto-refresh; use **Copy** to share logs (e.g. from iOS)
- Report from mods: `window.BestiaryLoaderErrorLog?.report(source, message, detail)`
- Inspect the level at runtime: `globalThis.BestiaryLogger.getLevel()`

See [Loader Internals — Error Log](#error-log-popup-debug) for architecture details.

### Basic Mod Template

Here's a basic template to get started:

```javascript
// My Awesome Mod for Bestiary Arena
console.log('My Awesome Mod initializing...');

// Configuration
const defaultConfig = {
  enabled: false,
  someValue: 5
};

// Initialize with saved config or defaults
const config = Object.assign({}, defaultConfig, context.config);

// Create a button
if (api) {
  api.ui.addButton({
    id: 'my-awesome-mod-button',
    text: 'My Mod',
    icon: '🎯',
    tooltip: 'Click to activate my awesome mod',
    primary: false,
    onClick: activateMod
  });
} else {
  console.error('BestiaryModAPI not available');
}

// Mod bar buttons need both text and icon — see docs/mod_api.md#ui-management

// Main mod functionality
function activateMod() {
  api.ui.components.createModal({
    title: 'My Awesome Mod',
    content: '<p>This mod is now active!</p>',
    buttons: [
      {
        text: 'OK',
        primary: true
      }
    ]
  });
}

// Export functionality (optional)
exports = {
  activate: activateMod,
  updateConfig: (newConfig) => {
    Object.assign(config, newConfig);
  }
};
```

## Mod Structure

### Context

Each mod runs in a sandboxed context with the following objects available:

- `context` - Information about the mod itself
  - `hash` - The unique hash ID of the mod
  - `config` - The mod's saved configuration
  - `api` - The BestiaryModAPI object
- `exports` - An object that can expose functions to be called from outside the mod

### Lifecycle

A mod's body runs when the game page loads. The loader also calls `exports.cleanup()`:

- **on disable** — when the user toggles the mod off in the popup (the mod's record is
  then dropped, so re-enabling re-runs the body), and
- **before a soft reload** — the popup's "Reload" button tears every mod down and re-runs
  them without a page refresh.

So **every mod must export a `cleanup` function** (either `context.exports = { cleanup }` or a
bare `exports = { cleanup }` — both reach the loader) that undoes *everything* its body did:
every `addEventListener`, `setInterval`/`setTimeout`, `MutationObserver`, store
`.subscribe()`, injected DOM node, monkey-patch, and `window.*` global. `cleanup()` **must be
idempotent** (guard with `if (x) { … x = null }`) — a mod that also listens for its own
`updateLocalModState` message will get `cleanup()` called twice.

If your mod uses a module-load guard (`if (window.__myModLoaded) return`), **reset it in
`cleanup()`** (`delete window.__myModLoaded`) or a re-enable / soft reload silently no-ops.

See [Best Practices → Cleanup & memory leaks](#cleanup--memory-leaks) for the full checklist.

## The API

`context.api` provides modals, buttons, config panels, game-styled components, utilities, hooks and script
configuration. Reference: [Client API](mod_api.md#client-api); UI details: [UI Components](mod_api.md#ui-components-and-management);
board and name utilities: [Utility Functions](game_state.md#utility-functions).

### Error Handling

It's important to implement proper error handling in your mods. Here's the recommended pattern:

```javascript
try {
  // Your code that might fail
  const result = api.someMethod();
  
  // Process the result
} catch (error) {
  // Log the error (also appears in popup Debug → Error Log)
  console.error('Error in my mod:', error);
  
  // Show user-friendly error message
  api.ui.components.createModal({
    title: 'Error',
    content: '<p>Something went wrong. Please try again later.</p>',
    buttons: [{ text: 'OK', primary: true }]
  });
}
```

For asynchronous code, use try/catch with async/await:

```javascript
async function myAsyncFunction() {
  try {
    const data = await api.someAsyncMethod();
    return processData(data);
  } catch (error) {
    console.error('Async error:', error);
    
    // Show error to user
    api.ui.components.createModal({
      title: 'Error',
      content: '<p>Failed to load data. Please try again.</p>',
      buttons: [{ text: 'OK', primary: true }]
    });
    
    return null;
  }
}
```

## UI Components

Component reference: [UI Components](mod_api.md#ui-components-and-management). This section covers only sizing modals for small screens.

### Responsive modals

Since **4.3.2**, most bundled mods clamp modal size to the viewport on phones while keeping the desktop maximum unchanged. Use this pattern for custom `createModal` dialogs:

```javascript
const MODAL_CONFIG = {
  width: 600,
  height: 400,
  viewportPadding: 16,
  minWidth: 280,
  minHeight: 280
};

function getModalDimensions() {
  const pad = MODAL_CONFIG.viewportPadding * 2;
  return {
    width: Math.max(
      MODAL_CONFIG.minWidth,
      Math.min(MODAL_CONFIG.width, window.innerWidth - pad)
    ),
    height: Math.max(
      MODAL_CONFIG.minHeight,
      Math.min(MODAL_CONFIG.height, window.innerHeight - pad)
    )
  };
}
```

Open with clamped `width` / `height`, give the main content `flex: 1 1 auto; min-height: 0; overflow-y: auto`, and re-apply dimensions on `window` `resize` (remove the listener when the modal closes).

`createModal` with a numeric `height` flex-fills the inner wrapper and `.widget-bottom` automatically. For multi-column or tabbed layouts, use the **standard responsive helper** (same pattern as Challenges):

```javascript
function openModal(api, { title, width, height, content, buttons }) {
  const options = { title, content, buttons: buttons || [] };
  if (width != null) options.width = width;
  if (height != null) options.height = height;
  if (api?.ui?.components?.createModal) return api.ui.components.createModal(options);
  if (typeof api?.showModal === 'function') return api.showModal(options);
  return null;
}

function setupModalResponsiveLayout(contentRoot) {
  const apply = () => applyModalLayout(contentRoot.closest('div[role="dialog"]'), contentRoot, getModalDimensions());
  requestAnimationFrame(() => apply());
  const onResize = () => apply();
  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
}

// After building content:
const closeModal = openModal(api, {
  title: 'My Mod',
  width: dims.width,
  height: dims.height,
  content: wrapper,
  buttons: [{ text: 'Close', primary: true }]
});
const stopLayout = setupModalResponsiveLayout(wrapper);
// Call stopLayout when the modal closes.
```

Call `setupModalResponsiveLayout` **immediately** after `createModal` — do not wrap it in `setTimeout`. Use `requestAnimationFrame` only inside the helper for the first paint. Reserve `setTimeout` for non-layout work (footer injection, observers).

For **settings panels**, prefer `api.ui.createConfigPanel()` — defaults to **350×800** max, viewport clamping, scroll, and resize cleanup are built in (see [UI Management](mod_api.md#configuration-panel-management)).

### Custom Modal Size Example

Pass explicit clamped `width` / `height`; the component applies them as is and flex-fills the body when `height` is numeric:

```javascript
const { width, height } = getModalDimensions();
const closeModal = api.ui.components.createModal({
  title: 'Custom Modal',
  width,
  height,
  content: contentDiv,
  buttons: [{ text: 'Close', primary: true }]
});
const stopLayout = setupModalResponsiveLayout(contentDiv);
```

**Deprecated** — do not use post-open `setTimeout` to force dialog size (causes a visible “opens small then expands” flash):

```javascript
// Legacy — not recommended
setTimeout(() => {
  const dialog = document.querySelector('div[role="dialog"][data-state="open"]')
  if (dialog) { /* manual width/height overrides */ }
}, 100)
```

### Floating panel look (`window.BAPanelStyle`)

Every floating panel (Hunt Analyzer, Awaken Tracker, Better Analytics, Map Editor, VIP List, Mod Settings) gets the game's own look from `window.BAPanelStyle` in
`content/client.js`. It holds class strings and the shell/frame layout CSS only; do not copy frame images or colours.

```javascript
window.BAPanelStyle.ensureStyles();                 // once, idempotent
const PS = window.BAPanelStyle.classes;
panel.className = PS.shell;                         // fixed, z-index 150
frame.className = PS.frame;                         // game frame, flex column; child of panel
header.className = PS.inset;                        // inset section (header, body, footer)
button.className = PS.button;                       // native game button (frame-1, active:frame-pressed-1)
```

Also shared there: `separator()` and `titledSeparator()` (Codex-style divider / titled divider), `setIcon(el, 'x')`
(the game's 11px line icons), `scrollArea(content)` (game scrollbar; give the root `flex:1; min-height:0`), `insetList(content)` (pressed dark list box around a `scrollArea`, fills a flex column),
`searchInput({...})` and `dropdown({...})` (game search field and dropdown).

More shared pieces, so no mod has to restyle these:

| Need | Use |
| --- | --- |
| Green start/confirm button, red stop/delete button | `PS.buttonPrimary`, `PS.buttonDanger` |
| Checkbox, number input | class `ba-check`, class `ba-num` on the `<input>` (red text: out of range, or `aria-invalid="true"`) |
| Native `<select>` | class `ba-select pixel-font-14`; set only its width (value color: `--ba-select-color`). Use it over `dropdown()` inside scrolling lists and menus, where a custom list would be cut off |
| Search field, alone or with a button or select beside it | `searchInput()`, see [Search fields](#search-fields-use-searchinput-and-windowbasearch) |
| Right-click menu | `contextMenu({ x, y, title, onClose })` returns `{ body, footer, button, check, field, place, closeMenu }`. It closes on Escape and outside clicks; give a picker that lives outside the menu `data-ba-menu-part` |
| Grid of 34px item/creature slots | `slotGrid({ rowGap, autoRows, columns })`; `columns: 0` (default) fits as many as possible, `autoRows: false` lets cells size their own rows |
| Width of a column that holds `n` slots | `slotGridWidth(n)` |
| Game PNG icon | `BANativeIcon.el(name, size)` (element) or `BANativeIcon.html(name, size)` (string) |
| Text that contains a warning sign | `BANativeIcon.setText(el, text)` (swaps the sign for the game's icon) |
| One-line text with ellipsis | class `ba-clip`, or `BAClip.css` in an inline-style string |
| Drag, resize, keep in viewport | `BAPanel.attach(panel, options)`, see the skeleton below |

`BANativeIcon` keeps each icon's proportions and enlarges small ones by whole numbers only. Never force an icon square.
`BAClip` and `BAPanel` live in `content/ba-shared.js`, the rest in `content/client.js`.

Line up controls with the grid class `ba-form-row`: set `grid-template-columns` inline (e.g.
`minmax(0,1fr) minmax(100px,150px)`), put search fields, dropdowns and buttons in it as direct children, and add
`ba-span-all` to a child that should fill the row. Every control gets the same 25px height. Do not use
`flex-wrap`/`flex-basis` rows for form controls, and keep the game's pixel font (no font or `zoom` override).

Never use `font-weight: bold` on pixel-font text: the pixel font has no bold, the faked bold widens glyphs past
`overflow:hidden` boxes and clips the first letter (`ba-clip` adds the left padding that ellipsis boxes need). Lay out footer button
rows with a `display:grid` (`minmax(0,1fr) auto`) instead of wrapping flex.

Keep floating panels light: add `content-visibility:auto; contain-intrinsic-size:auto <row height>` to rows of lists with
100+ entries, and build a tab's list on the next animation frame after switching tabs so the tab swap paints first.
Shadows and filters during a resize are handled by the shared CSS (see the standard below).

Add your own layout classes next to these (`` `my-panel ${PS.shell}` ``). Text colours come from game classes
(`text-whiteRegular`, `text-whiteBrightest`, `pixel-font-14/16`).

Settings windows opened from a mod button use `api.ui.createConfigPanel` with `createConfigSection` and `createConfigRow`
(`docs/mod_api.md`), not a floating panel.

#### Panel skeleton

Copy this for a new panel. Replace the `my-panel` names and take visible text from `t()`.

```javascript
const PANEL_ID = 'my-panel';
const STORAGE_KEY = 'my-panel-layout';
const LIMITS = { minWidth: 260, maxWidth: 600, minHeight: 200, maxHeight: 900 };
let panel = null;
let panelControls = null;

function loadLayout() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch (error) {
    return {};
  }
}

// A drag saves only left/top, a resize also width/height: merge, or a drag would forget the size.
function saveLayout(change) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...loadLayout(), ...change }));
}

function openPanel() {
  if (panel) return;
  const Style = window.BAPanelStyle;
  const PS = Style.classes;
  Style.ensureStyles();

  const layout = { left: 10, top: 50, width: 320, height: 400, ...loadLayout() };
  panel = document.createElement('div');
  panel.id = PANEL_ID;
  panel.className = PS.shell;
  panel.style.minWidth = `${LIMITS.minWidth}px`;
  panel.style.minHeight = `${LIMITS.minHeight}px`;
  for (const side of ['left', 'top', 'width', 'height']) panel.style[side] = `${layout[side]}px`;

  const frame = document.createElement('div');
  frame.className = PS.frame;

  const header = document.createElement('div');
  header.className = PS.inset;
  header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:4px;margin:2px;padding:2px 4px;cursor:move;';
  const title = document.createElement('span');
  title.className = 'ba-clip pixel-font-16 text-whiteBrightest';
  title.textContent = 'My panel';
  header.append(title, Style.closeButton({ title: 'Close', onClick: closePanel }));

  const rows = document.createElement('div'); // list rows go here
  const body = Style.scrollArea(rows);
  body.classList.add(...PS.inset.split(' '));
  body.style.flex = '1 1 auto';
  body.style.minHeight = '0';
  body.style.margin = '0 2px 2px';

  frame.append(header, body);
  panel.appendChild(frame);
  document.body.appendChild(panel);

  panelControls = window.BAPanel.attach(panel, {
    dragHandle: header,       // presses on buttons and form fields inside it never drag
    limits: () => LIMITS,     // read on each resize; omit for a panel that cannot be resized
    resizeLabel: 'Resize',    // accessible name of the grips
    onSave: saveLayout        // after a drag, a resize or a viewport correction
  });
  panelControls.clamp();      // the saved position can be outside a smaller window
}

function closePanel() {
  panelControls?.destroy();   // removes the grips and the window resize listener
  panelControls = null;
  panel?.remove();
  panel = null;
}

exports = { cleanup: closePanel };
```

`dragIgnore` (optional) is a selector for other parts of the drag handle that must not move the panel.

#### Standard for new and converted panels

- **Structure.** `shell` > `frame` > header (`inset`) + optional tab bar + bodies. Margins between sections are 2px, not
  custom gaps. Title: `pixel-font-16 text-whiteBrightest`. Build the tab bar with
  `BAPanelStyle.tabBar(tabs, { className, onSelect })` and flip tabs with `setActive(id)` or `setTabActive(btn, on)`
  (active tab = `frame-pressed-1` and gold text). Build the close button with
  `BAPanelStyle.closeButton({ title, onClick })`. Never copy frame images (`BAAssets` `1-frame`, `3-frame`, `4-frame`)
  into a panel; use the classes.
- **Surfaces.** Sections and bodies: `frame-pressed-1 surface-dark` (`PS.inset`). Clickable cards inside a body:
  `frame-1 surface-regular` (lighter, raised). A sticky or fixed strip inside an inset needs `surface-dark` too, so it
  stays opaque. Do not use `surface-darker` for cards (near black); it is for item slots.
- **Inputs.** Text inputs: `searchInput()` (see [Search fields](#search-fields-use-searchinput-and-windowbasearch)), or on an existing element
  `focus-style-visible bg-grayRegular text-whiteRegular rounded-none` with `border:0`. Native selects: `ba-select`.
  Dropdown menus: `frame-pressed-1 surface-dark`. Right-click menus: `contextMenu()`, never a hand-built one.
- **Font sizes.** The pixel font is only crisp at its native sizes: 14px for body text, 16px for titles. Never set
  8-12px on pixel text (blurry, barely readable). Dense monospace output (battle log lines) may use 10-12px, but keep
  one size per block: let child spans `inherit` instead of setting their own. No `letter-spacing` on pixel text.
- **Colours.** Use one muted grey for secondary text (Better Analytics `--bs-muted: #A9B0BC`). `#555`-`#999` text on the
  dark surface is unreadable. Keep ally green, enemy red and gold as shared CSS variables.
- **Scrolling.** Use `scrollArea(content)` (game scrollbar; `{ horizontal: true }` scrolls sideways). The scroller is the inner viewport, so write
  `viewport.scrollTop` and put `display:none/flex` on the outer root. Fixed toolbars, filters and search go in a flex
  column *above* the scroll root so the scrollbar sits only beside the list (see Better Analytics' Battle Log tab).
  Lists that use `IntersectionObserver` or restore `scrollTop` on their own scroller keep a native scrollbar; style it
  with `scrollbar-width: thin; scrollbar-color`.
- **Shared CSS (`client.js`).** While a grip is dragged, `BAPanel` sets `.resizing` on the panel and the shared CSS drops
  the frame's shadow plus text shadows and filters inside `scrollArea` lists: do not repeat that per mod. Only a list
  with its own native scroller needs its own `.resizing` rule, and only if its rows use those effects. For a list that needs its own native scroller add `ba-scroll-native` (thin neutral scrollbar).
- **Battle runs.** Use `BARunsChart.create({ runs, t, onBarClick, byFloor })` (`client.js`; Board Analyzer and Manual Runner
  results) for a sortable chart of runs, and `BARunsChart.sPlusColor()` / `.colors` for matching S+ and result colours.
- **Sizing.** Minimum width = what the widest row needs at 14px; let columns shrink with `min-width:0;
  overflow:hidden; text-overflow:ellipsis` rather than widening the panel. Keep cards compact: 4-5px card padding,
  `line-height` about 1.2, stats in a wrapping flex row.
- **Phones.** `BAPanel.attach` already shrinks a panel (and its minimum size) to the viewport on every `clamp()`, uses
  wider resize grips on `(pointer: coarse)` screens, and moves with touch (pointer events, `touch-action:none`). Call
  `panelControls.clamp()` when opening. The shared close button and tabs grow to 30-34px on touch. Do not use `@media`
  width queries for panel content (the window is not the panel): use `container-type: inline-size` on the body and
  `@container (max-width: ...)` to stack columns (Better Analytics' ally/enemy columns).
- **Gotcha: panel not in the document yet.** `createPanel()` usually returns before `document.body.appendChild`, so
  `getElementById` finds nothing. Apply stored button/filter state (e.g. an active "Advanced" toggle) in the open
  function after the panel is attached, not inside `createPanel()`.
- **Gotcha: DOM-string cards.** Classes for cards built as HTML strings go into the template (`class="bs-card
  frame-1 surface-regular"`); update code that matches on `className` exactly.

## Game State

The game exposes its state through `globalThis.state`, which provides access to various aspects of the game:

```javascript
// Get the current board state
const boardState = globalThis.state.board.getSnapshot().context;

// Get the player's data
const playerData = globalThis.state.player.getSnapshot().context;

// Get monster information
const rat = globalThis.state.utils.getMonster(1);

// Get equipment information
const boots = globalThis.state.utils.getEquipment(1);

// Access all rooms data
const rooms = globalThis.state.utils.ROOMS;

// Access all regions data
const regions = globalThis.state.utils.REGIONS;

// Region display names — do not hardcode region lists in mods
// Prefer maps-database (loaded before mods):
const regionLabel = globalThis.mapsDatabase.getRegionDisplayName(regionId);
const regionLabelFromObject = globalThis.mapsDatabase.getRegionDisplayNameFromRegion(region);
// Order follows the game client:
const regionsInOrder = globalThis.mapsDatabase.getRegionsInOrder();
// All database globals: see game_internals.md

// Get board configuration for a specific room
const roomSetup = globalThis.state.utils.getBoardMonstersFromRoomId('abbane');

// Listen for new game events
globalThis.state.board.on('newGame', (event) => {
  console.log('New game started with seed:', event.world.RNG.seed);
  // Access the world object
  console.log('World object:', event.world);
});

// Place custom entities on the board
globalThis.state.board.send({
  type: "setState",
  fn: (prev) => ({
    ...prev,
    boardConfig: [
      {
        type: "custom", // Use "custom" type for full control
        nickname: "My Monster",
        equip: { stat: "ap", tier: 2, gameId: 8 },
        gameId: 9, // Monster type
        tier: 3,
        genes: {
          hp: 1,
          magicResist: 1,
          ad: 1,
          ap: 1,
          armor: 1,
        },
        villain: true,
        key: "unique-key-1", // Unique identifier
        level: 15,
        direction: "west",
        tileIndex: 40, // Board position
      }
    ],
  }),
});

// Interacting with Ascension floors
// Getting current selected floor (ranges from 0-15)
const currentFloor = globalThis.state.board.get().context.floor;

// Setting current floor: use setFloor (the game's own action, it also rebuilds that floor's enemy layout).
// setState({ floor }) only changes the number and leaves the previous floor's enemies on the board.
globalThis.state.board.send({ type: 'setFloor', floor: 10 });

// Subscribe to game state changes
const sub = globalThis.state.board.subscribe((state) => {
  console.log('Board state changed:', state);
});

// Unsubscribe when no longer needed
api.util.unsubscribe(sub);
```

### Reading allies (creatures alive) at battle end

When a battle ends, the game may not pass `creaturesAlive` or `currentTeamSize` in the victory callback payload. To get the number of ally creatures still on the board at that moment, read the board state and count ally pieces (same logic as the Custom Battles system):

```javascript
function getCreaturesAliveFromBoardState() {
  try {
    const state = globalThis.state;
    if (!state?.board?.getSnapshot) return null;
    const ctx = state.board.getSnapshot().context;
    const boardConfig = ctx?.boardConfig;
    if (!Array.isArray(boardConfig)) return null;
    const isAlly = (piece) =>
      piece?.type === 'player' || (piece?.type === 'custom' && piece?.villain === false);
    return boardConfig.filter(isAlly).length;
  } catch (e) {
    return null;
  }
}
```

Use this when your victory/defeat handler needs to compute grade or score from how many allies survived. If the result is `null` or unavailable, fall back to assuming full survival (e.g. `creaturesAlive = currentTeamSize`). See the Challenges mod and `content/custom-battles.js` (`countPlayerAllyCreatures`) for reference.

For more details on the game state API, see the [Game State API Documentation](game_state.md#state-api).

### Community event competitions

`content/event-competition.js` exposes `window.EventCompetition`, a config-driven framework for Firebase-backed floor/rank leaderboards (join flow, modal UI, auto-submit on victory, raid timer). Better Highscores registers Tibia Ball League via a thin adapter; future timed events can call `EventCompetition.register(config, deps)` with their own `roomId`, Firebase paths, floor ranges, and `i18nPrefix`. The script is injected on demand (see **On-demand scripts** above), only when a mod that depends on it runs, so a mod that needs it must be listed in `MOD_SCRIPT_DEPENDENCIES` in `local-mods.js`. The framework also contains a one-shot nudge toast for a known live event when no adapter is registered (e.g. Better Highscores disabled). Because the script is no longer loaded for players who do not use Better Highscores, that nudge only runs for the next event if the loader is changed to inject `event-competition.js` while such an event is live.

### Game images: use `window.BAAssets`

The game's frames and backgrounds live at `/_next/static/media/<name>.<hash>.png`, and the hash changes when the game
rebuilds the image, so a hardcoded URL silently 404s after an update. `content/ba-shared.js` exposes
`window.BAAssets.url('1-frame')` (and `.css('1-frame')` for a `url("…")` value). It reads the live URL from the game's
stylesheets and falls back to the last known hash. Do not paste `_next/static/media/...` URLs into a mod; if the image
is missing from `FALLBACK` in `ba-shared.js`, add it. `node tools/check-media-hashes.mjs` fails on any stale hash.
The phone page (`rc-page/index.html`) has no `BAAssets` and hardcodes these URLs. The tool checks them
too (`PAGE` lines) when the `rc-page` repository sits next to the extension folder.

### Where images come from

Use an original sprite from the game or the extension before drawing a new one.

**Game images** (`https://bestiaryarena.com/assets/...`, no hash, so a plain URL is fine):

| Folder | File name | Contents |
| --- | --- | --- |
| `portraits/` | `{gameId}.png`, `{gameId}-shiny.png` | Creatures, 32x32. Many are cut off at the right or bottom edge, so place them flush with the frame. |
| `icons/` | `{name}.png` | Interface icons. Most are about 11x11 (`raid`, `goldpile`, `equips`); items are 32x32 (`codex`, `spellbook`, `exaltation-chest`, `summonscroll7`). |
| `ITEM/`, `EFFECT/`, `MISSILE/` | `{id}.webp` | Sprite sheets. For markup, `src` and frame sizes see [game_updates.md](game_updates.md). |
| `spells/` | `{skill.src}.png` | Creature abilities |
| `room-thumbnails/` | `{roomId}.png` | Maps |
| `OUTFIT/` | `{id}-idle.webp`, `{id}-moving.webp` | Creature sprite sheets |
| `playerOutfit/`, `playerOutfitMounted/`, `playerMount/` | `{id}.webp` | Player looks; `playerOutfitOverride/` is `{id}.png` |
| `UI/`, `misc/` | `{name}.png` | Single images, e.g. `UI/floor-15.png`, `misc/forge-mini.png` |

**Extension images** (`assets/` in this repository):

| Folder | Contents |
| --- | --- |
| `assets/icons/` | The SuperMods hat (`icon-16`, `-32`, `-48`, `-128`) and the popup's language flags. `icon-32.png` is the sharp original; `icon-128.png` is a blurred enlargement, so scale up from the 32px file. |
| `assets/ot/` | Images of the OT mods: `equipment/` (empty slots), `skills/`, the Depot chest and the Guild Coin |
| `assets/quests/` | Quest items, NPCs and effects, listed in [its README](../assets/quests/README.md). They can spoil quests: do not use them in other places players see. |

Show pixel art at a whole multiple of its size with `image-rendering: pixelated`. The icons of the phone page have
[their own section](#phone-page-icons).

### Search fields: use `searchInput()` and `window.BASearch`

**The field.** Every search field comes from `window.BAPanelStyle.searchInput()` (`content/client.js`). Do not build one
by hand or restyle it; to change the look, change it there so every mod follows.

```js
const PS = window.BAPanelStyle;
const { bar, input, clearButton, setQuery } = PS.searchInput({
  id: 'my-mod-search',                    // optional
  title: t('common.searchHelpName'),      // tooltip: what can be searched
  clearTitle: t('common.clear'),
  onInput: (query) => applyFilter(query)  // typing, the clear button and Escape
});

// Alone: append `bar` as it is (21px high)
panel.appendChild(bar);

// With a dropdown or button beside it: a ba-form-row makes every control 25px high (32px on touch layouts)
const row = document.createElement('div');
row.className = 'ba-form-row';
row.style.cssText = 'grid-template-columns: minmax(0, 1fr) auto; flex-shrink: 0;';
row.append(bar, filterButton);            // class PS.classes.button, a PS.dropdown().element or a ba-select
```

- **Look:** the game's pressed frame (`frame-pressed-1`) around a gray input and a small clear button. The frame is
  required: the gray fill alone is almost invisible on `surface-dark`. The focus ring is on the bar, not the input.
- **Placeholder:** leave it out to get the shared "Search...", which fits narrow columns. Put the details in `title`.
- **Spacing:** the bar has no margin. Set it on the row or host, equal on both sides, and add `flex-shrink: 0` in a
  flex column. Do not set a height on the bar or the clear button.
- **Built in:** typing never triggers the game's hotkeys, Escape clears, and the clear button is disabled while empty.
  Clearing fires a normal `input` event, so a listener on `input` works as well as `onInput` (use one, not both).
- **Text field without a clear button:** copy the classes of `textBar` in `Better_Codex.js` (same frame and height).
- Cyclopedia wraps this in `createCyclopediaSearchRow()`; use that inside `Cyclopedia.js`.

**The search syntax.**

`content/ba-shared.js` exposes `window.BASearch`, the one parser for `AND` / `OR` / `"exact"` searches, gene tests
(`/HP >15`, `/3x20`) and `shiny` / `sealed` / `awakened`. Do not write another one.

```js
rows.filter((row) => BASearch.test(query, (term) => BASearch.matchesText(row.name, term)));      // names
rows.filter((row) => BASearch.test(query, (term) => BASearch.matchesCreature(row, term)));       // { name, genes, shiny, sealed, awakened }
```

Cyclopedia adds words in any order and `role:` / `tag:` / `is:` / `has:` / `not:` / stat filters on top of it in
`parseCyclopediaSearchQuery()`. All its search fields use that one function.

- Pass your own term matcher for anything else (Better Cauldron's equipment stats, Better Analytics' whole words).
- Help text for the field's `title`: `common.searchHelpName` or `common.searchHelpCreature`. Dice Roller has its
  own (`mods.diceRoller.searchTooltip`) and no `shiny` / `sealed` / `awakened`: dice cannot be used on those.
- Used by Autoscroller, Better Analytics, Better Cauldron, Cyclopedia (home search), Depot Manager, Dice Roller and
  Highscore Improvements. Hunt Analyzer's search and Cyclopedia's list searches use a different language (`key:value`
  words that all have to match, `-word`), so they keep their own parser and only share `compare`.

### Toasts: use `window.BAToast`

`content/ba-shared.js` exposes `window.BAToast`, the one shared toast stack (game-native `widget-top`/`widget-bottom` markup, so every mod looks the same and toasts from different mods stack instead of overlapping). It is injected before `local-mods.js`. Do not build your own `*-toast-container`.

```js
window.BAToast?.show({ mod: 'Raid Hunter', message: 'Starting raid', type: 'info', icon: 'https://bestiaryarena.com/assets/icons/raid.png' });
```

- `mod` is required and is shown first (coloured by `type` with the game's own `text-cooldown` / `text-valid` / `text-boosted` / `text-invalid` classes; no bold, the pixel font has no bold face and fakes it blurry), so the player knows which mod spoke. Do not repeat the mod name in `message`.
- `type`: `info` | `success` | `warning` | `error` (default durations 4s / 4s / 6s / 7s; `duration: 0` stays until the returned handle's `remove()`). `update(message)` edits it in place.
- For coloured words inside a message use the game's palette classes (`text-valid` green, `text-invalid` red, `text-boosted` gold, `text-cooldown` blue, `text-dust`, `text-shiny`, `text-stamina` ...). `text-success` / `text-error` do not exist in the game CSS and render uncoloured.
- Messages are one whole translatable string with `{placeholders}`, sentence case, no trailing punctuation, about 60 characters or fewer. Never build one from concatenated fragments.
- Call `window.BAToast?.clearMod('<Mod Name>')` from `exports.cleanup()` to drop that mod's toasts and timers.
- Players can switch a mod's toasts off in Mod Settings → Toasts. `BAToast.show()` drops non-error toasts whose `mod` is in the muted list (localStorage `ba-toast-muted`) and returns an inert handle, so keep using the returned handle without a null check. Errors always show. A new mod with toasts needs its entry in `TOAST_SOURCES` in `Mod_Settings.js` (locale namespace + name key, the same string you pass as `mod`).
- `tools/check-mod-lists.mjs` (part of `check-all.mjs`) fails if a file defines its own toast container or passes a literal mod name to `BAToast.show`.
- For a reward or a finished quest pass `heading` to get the game's bigger card toast: `heading` in the bar, `message` as line 1, optional `detail` as line 2, `icon` an image URL or your own 34px `container-slot` node. Keep status, warning and error toasts on the normal style.
- The stack follows the game's: bottom right from 1024px wide, top right below, newest at the edge, timers paused on hover, and it starts beyond any native toast. How the native ones work: [game_internals.md](game_internals.md#native-toasts-and-the-big-card-toast-chunk-review-2026-12-30).

### Board decorations that look like the game's own actors

Worked example: the Easter egg in `Mod_Settings.js` (`applyAllyEasterEgg`, search `ALLY_EGG`) that walks the
player's own character between two tiles of the King of the Hill board. Reference for the game side:
`docs/game_internals.md` -> "King of the Hill" -> "Placing the king on the board". Copy the game, do not invent: every
piece below was read from the game chunks first (download the chunk, read the component), and each earlier
guess (static canvas, mirrored frame, canvas name label) looked wrong next to the real thing.

- **It is a DOM decoration, not an actor.** One absolutely positioned wrapper appended to the **parent of the tile
  elements** (`#tile-index-<n>`), so it shares their coordinate frame. Copy `style.right` / `style.bottom` from the
  tile (fall back to the computed style): they are `calc(px * var(--zoomFactor))`, so zoom is free. Moving = copy the
  other tile's values with `transition: right 600ms linear, bottom 600ms linear` (the game's step transition).
  Size `calc(64px * var(--zoomFactor))`, sprite anchored bottom-right (a 64px sprite on a 32px tile overflows up/left).
- **Use `window.BAPlayerSprite` (`client.js`: `loadLook`, `sheets`, `create`, `setPose`)** for the outfit, sheet and
  animation described below; the welcome page uses it too.
- **Use the server's animated sprite, not the static outfit image.** `/assets/playerOutfit/<id>.webp` is a single pose
  (sprite + colour mask) and cannot face a direction. The server renders any look as a sheet:
  `https://api.bestiaryarena.com/sprites/<version>/playerLook/<outfit>-<head>-<body>-<legs>-<feet>-<mount>/{idle,moving}.png`
  (mount `0` = none). Columns north, east, south, west; rows = frames (idle 1, moving 8 x 300 ms). Read `<version>`
  and the frame timings from the live king (`state.raids.getSnapshot().context.kingOfTheHill[].holder.king.sprite`),
  with a hard-coded fallback. Custom Outfiter outfits/mounts are not on the server (404): they cannot use this path.
- **Reuse the game's sprite markup so its CSS does the work.** `<div class="sprite outfit pointer-events-none
  {idle|moving} {north|east|south|west}" style="--size:64px;--sWidth:256px;--sHeight:<frames*64>px"><div
  class="viewport"><img class="actor spritesheet" src=...></div></div>`. The game's `.outfit.<dir> .actor` rules
  shift the sheet to the direction column. Frames: `img.animate()` with `translateY(-100*i/rows %)` keyframes,
  `easing: step-end`, `iterations: Infinity`; the moving frames are squeezed into one 600 ms step. Swap
  class + `src` + animation between idle and moving; set the rest direction after each step.
- **Whose outfit.** Take it from `serverSide.profilePageData` (`outfitId, head, body, legs, feet, mountId`), not the
  live `state.player` context: Outfiter writes local-only outfits into the latter. Fetch once, cache, retry at most
  every 60 s after a failure, drop the cache on cleanup.
- **HUD (name + HP bar).** Separate element, its own layer (`z-index: 20000`, the game's `ACTOR_HUD_ALIVE`), same
  `right`/`bottom` as the wrapper and the same transition, 32px x 32px tile box. Inside it a 192px column,
  `left:50%; bottom:100%; translateX(-50%)`, flex column centred: name (`pixel-font-16`, ally colour `#60c060`,
  1px black outline via text-shadow) over a 27px x 4px bar (1px black border, black background, fill = hp%). Villains
  use `#ff6666`. The HUD sits above the tile, not above the 64px sprite box (an earlier version put it on the sprite
  box and floated too high).
- **HP bar in battle.** The king's bar is `sum(hp.currentHP) / sum(hp.max)` over `world.grid.actors.filter(a => a.villain)`,
  a list frozen at battle start (summons do not count), re-read on every `actor.subscribe` and clamped to at least
  `1/25`. The ally does the same with `!a.villain` (`followAllyEggTeam`), from the `newGame` world. The setup board
  (`context.gameStarted` false) shows a full bar.
- **Death.** `world.onGameEnd` with winner `"villains"` (your team lost) runs `killAllyEgg`: effect 264 (grim reaper, z 10000)
  on his tile, 500 ms later the sprite and HUD are hidden and effect 1 (bleed, opacity 0.8), item 2886 (blood pool, crop x 2)
  and the human corpse (111, or 4247 when the player flag `alt` is set; both opacity 0.4) appear. Pool and corpse are
  appended to the tile element like the game's portal. All of it is undone once `gameStarted` is false.
- **Speech bubbles** copy the game's world message entity (the one behind a creature's "Ti says: ss?"; chunk class
  with `content: [{ text, color: "message" }]`): a 32px x 32px tile box (the tile's `right`/`bottom`, `z-index: 40000`
  = `MONSTER_SOUND`) holding a centred column (`revert-pixel-font-spacing-tight`) with one nowrap 16px outlined line
  per entry, colour `message` = `#f0f000`. First line `<name> says:`, second line the sentence. The game removes it
  after 3000 ms with `scheduleAction` and fades it out (`animation: fadeOut 200ms 2750ms forwards`); a mod uses a DOM
  node plus a `setTimeout`, and the Easter egg skips the fade and removes it at once.
  - *Placement.* Like the game's entity it stays on the tile where it was said (own tile box, not inside the HUD
    layer, so it does not follow a walking actor). The game centres it on the creature's tile; for the 64px ally the
    text sits on the HUD's centre line with its bottom edge 8px above the tile top, overlapping the name and bar on
    the character's head. The 64px box's top edge is too high: outfit art fills only its lower part.
  - *When.* 30% chance per rest (`ALLY_EGG_SAY_CHANCE`), 0.3-1.5 s into the rest, one bubble at a time, never while
    paused after a battle result. Timers are cleared on cleanup.
  - *Which sentence.* Shuffle bag over `ALLY_EGG_SAYINGS`: every sentence once per round in random order, and the
    first sentence of a new round is never the one just said.
- **Behaviour like the king.** Walks 2-5 s rest / 600 ms step; stays still once the battle has a **result** (the king
  keeps walking during the fight: `isPaused: battleWinner !== null`); the mod pauses on `endGame` and resumes on the setup board. The blood pool
  under him is drawn **only after he died**, so a living ally has none.
- **Scope and cleanup.** Gate on `selectedMap.selectedRoom.type === 'king'`, remove everything otherwise. Also remove it while the player is the
  reigning king (`getAllyEggKingName`): the game already draws them on the board. Cleanup
  clears the step and speech timers, removes the sprite, HUD and bubble nodes, resets the pause/broken flags and
  the cached profile. If the sprite image
  errors, give up for the session instead of retrying.
- **Do not**: use `size-scaled-sprite` for the 64px box (it is the 32px tile size), mirror the static frame to fake a
  direction, copy Outfiter's palette/offset tables (not needed with the server sprite), or mention Easter eggs in any
  player-facing text.

## Best Practices

### Creature lookups

Look creatures up through `window.creatureDatabase`, never by scanning `state.utils.getMonster(i)`
yourself: `getMonsterById(id)` (raw game monster), `findMonsterByGameId(id)`, `findMonsterByName(name)`
and `getMonsterNameMap()`. The database does the one cached scan, tolerates id gaps, and returns
uncached empty results until the game's monster registry is ready, so a call made too early is
retried later instead of caching nothing. Never read `ALL_CREATURES` / `UNOBTAINABLE_CREATURES` into
a module-level constant at load: the database reassigns them when it hydrates, so read them at use time.

### Cleanup & memory leaks

`exports.cleanup()` runs on disable and before every soft reload (see [Lifecycle](#lifecycle)).
A 2026 audit found ~70 leak sites across the loader and mods; these are the rules that came
out of it:

- **`.subscribe()` return shape.** `globalThis.state.X.subscribe()` → `{ unsubscribe }`
  object; `X.select(fn).subscribe()` and world emitters → bare function. Use
  [`api.util.unsubscribe(sub)`](mod_api.md#apiutilunsubscribesub) — it handles both. A one-shape check
  silently leaks the other (this was ~⅓ of the audit's findings).
- **No inline-arrow `document`/`window` listeners** that outlive one interaction — you can't
  `removeEventListener` an anonymous function. Store a named handler in a module var and
  remove it in `cleanup()`.
- **Every `setInterval` handle** lives in a module var, cleared in `cleanup()`; guard each
  `setInterval` call site with `if (!handle)` so it can't double-set.
- **Body-wide `MutationObserver`s that only look for menus, dialogs, buttons or toasts**: pass
  `ignoreBoardChurn: true` to `observe()`. The loader then drops child changes inside battle sprites, missiles,
  effects and tiles (`BOARD_CHURN_SELECTOR` in `content/local-mods.js`), about 2,600 batches a minute in a fight.
  Leave it out if the callback needs the board or relies on being called often to re-check game state.
- **Debug-only** body-wide `MutationObserver`s / polls: gate behind
  `globalThis.BestiaryLogger?.getLevel?.() === 'verbose'` — don't arm them for every user.
- **Modal `cleanup()` must actually `.close()` the modal** (or call its layout-cleanup
  helper) — nulling the reference alone leaves the modal DOM, its `resize` listener, and any
  open sub-panel's document listeners in the page.
- **Open context menus / confirm-armed buttons**: close them in `cleanup()`
  (`openContextMenu?.closeMenu?.()`) — their ESC/click-capture document listeners are
  otherwise only removed by a click that may never come.
- **`window.fetch` patches**: name your wrapper and guard the restore with
  `if (window.fetch === myWrapper)` so disabling your mod doesn't clobber a mod that patched
  on top of you.
- **`cleanup()` must be idempotent** and must reset any `window.__myModLoaded` guard.

### Compatibility

- Test your mod with different game versions
- Use the Mod Coordination System to prevent conflicts with other mods (see [Mod Coordination System](#mod-coordination-system))
- **Mobile WebExtensions (Orion iOS, etc.):** The loader injects [`content/platform.js`](../content/platform.js) before other page scripts. It exposes `window.BestiaryPlatform` (`prefersRelaxedLoader()`, `useStrictLoaderCompletion()`). Mod authors normally need no changes; bundled mods still run in the same order. To test the relaxed path on desktop: `sessionStorage.setItem('ba-relaxed-loader', '1')` and reload the game tab. See [Loader Internals](#desktop-vs-mobile-relaxed-loader) and [Orion iOS Compatibility](mobile.md).

### Game integration gotchas

Crash and data-loss traps found when a mod touches the game's React DOM, room data or `state.utils`.

#### Never remove or reorder native DOM nodes inside a React-managed container

The game is Next.js/React. Containers like the top nav (`header ul.pixel-font-16.flex.items-center`)
are React-rendered. If a mod **deletes** or **moves** a native child of such a container, React's
next commit calls `parent.insertBefore(newNode, anchor)` with an `anchor` that is no longer a child
→ `NotFoundError: Node.insertBefore: Child to insert before is not a child of this node` → the whole
app crashes to the Next.js "client-side exception" screen (confirmed against
`framework-*.js` `insertOrAppendPlacementNode`).

- To visually drop a native element, set `style.display = 'none'` — never `removeChild` / `.remove()`.
  Hiding keeps the child-node list React tracks intact. `removeHeaderLinks()` in `Mod_Settings.js`
  does this; do not "optimise" it back to removal.
- Mod-added nodes in a React container should go in **one wrapper node appended at the end**, not
  spliced between React's own children, so React only ever sees a single trailing foreign node.
- This crash is only *reported* since 4.9.4 (ba-logger's uncaught/`componentDidCatch` capture); the
  underlying rule is old.

#### Tile-indexed room layers must be sparse, never dense-with-null

The game's room data (`room.file.data`) has several parallel arrays keyed by tile index: `tiles`, `actors`, `hitboxes`, `floorBelowTiles`, `blocked`. Some of these — `actors` and `floorBelowTiles` in particular — are arrays of *objects* (`{ tileIndex, ... }`), and the native game's own React rendering code iterates them like:

```text
someLayer.map(entry => { ... entry.tileIndex ... })
```

**with no null guard.** If `someLayer` is a dense array padded with literal `null` for "no entry at this tile" (e.g. `new Array(tileCount).fill(null)`), that `.map()` crashes with `TypeError: Cannot read properties of null (reading 'tileIndex')` — a hard client-side crash, not a caught error.

The fix is to always convert these layers to genuinely **sparse** arrays (holes, not `null`) before they reach `room.file.data` or `globalThis.state.board`. `Array.prototype.map`/`forEach` skip holes; they do not skip `null`.

- `serializeIndexedLayerForGameRuntime()` in `Map_Editor.js` does this conversion — reuse it (or its `actors`-named alias `serializeActorsForGameRuntime`) for any indexed layer before writing to a live room ref or game state.
- `sanitizeRoomFileDataForRuntime()` is the central gate that applies this to `actors`, `floorBelowTiles`, and `blocked`. If you add a new tile-indexed layer (object-shaped, not boolean-shaped like `hitboxes`), add the same treatment there.
- Don't assume "it worked when I tested it once" is enough — this bug only manifested on a specific restore path (leaving a loaded workshop map), not on initial load, because that path was the one still building a dense-null array and handing it straight to the live room ref without going through the sanitizer.

#### ...and those same layers must never be fully deleted, either

The flip side of the above: some native code reads these same layers with a bare `for (const e of room.file.data.actors)` — a `for...of`, which needs the property to merely *exist* as an iterable, empty or not. If a room has zero actors and something responds by doing `delete data.actors` (a pattern used throughout this file — `grep -n "delete.*\.actors\b\|delete.*floorBelowTiles\|delete.*\.blocked\b" mods/OT_Mods/Map_Editor.js` finds every instance), any native component that unconditionally iterates `.actors` throws `TypeError: ... is not iterable` the instant it renders for that room — e.g. the loot-drop-rate tooltip.

**This has no single gate function — audit all of them.** The first fix only touched `sanitizeRoomFileDataForRuntime()` and the crash kept happening, because the actual path exercised (starting an edit session / toggling the allow-spawn overlay for a room with zero native actors) goes through `applySparseActorsToRoomData()` instead — a *more* central function, called on every board sync, that early-returned and did nothing whenever `data.actors` was already `null`/missing. Fixed functions so far: `sanitizeRoomFileDataForRuntime()`, `applySparseActorsToRoomData()`, `clearAllActorsFromMap()` — all now always assign `[]` instead of deleting or no-op'ing. Only the export/compact helpers (building portable JSON, not live state — e.g. `compactRoomFileDataForExport`, `buildNativeRoomExport`'s own patch step) are allowed to drop empty layers; anything that writes to a live room ref or game state must keep the property present.

If a similar crash resurfaces: don't assume the first function you find with the bad pattern is the one actually running on that code path — re-trace the exact call chain from the logged action (e.g. `togglePlacementTile` → `syncMapEditorPlacementAllowSpawnMask` → Custom Battles' `applyPlacementHitboxMask`/`bumpSelectedRoomFileIdentity`, which just spreads whatever `room.file.data` currently has and doesn't fix missing keys) back to whichever normalization function last touched that room's live data, and check *that specific one*.

#### Debugging native-code crashes from this extension

When a crash's stack trace points into a minified `_next/static/chunks/*.js` file (native game code, not our mods), don't guess at what state it's reading — download the chunk directly (it's a public static asset, e.g. `curl https://bestiaryarena.com/_next/static/chunks/<name>.js`) and read the exact source around the crash's line:column offset. This is far more reliable than instrumenting our own write/read paths, especially since native React components can hold stable closures over store methods (`send`, `getSnapshot`) captured before any content script loads, making late monkey-patches invisible to what React actually reads.

#### Modules that read `state.utils.*` at load time must retry, not build once

`database/*.js` and a few `content/*.js` files (e.g. `ba-sandbox-utils.mjs`) build a cache —
maps/monsters/equipment name↔ID tables, region/room lookups — by reading `globalThis.state.utils`
the moment the script executes. That state isn't guaranteed ready yet: on a slow or cold page
load, `state.utils.getEquipment`/`getMonster`/`ROOM_NAME` etc. can still be `undefined` when the
script runs.

- **Correct pattern**: call `window.BAWait.gameState(callback, { label, ready })` (`content/ba-shared.js`: 250ms interval, ~20 retries,
  optional slow phase) with `ready` gated on the specific `state.utils.*` accessor the module needs,
  assign a placeholder object to `window.*` immediately, then **mutate that same object** (e.g.
  `Object.assign(window.foo, builtData)`) once the real data is ready — never reassign
  `window.foo = builtData` to a new object. `database/equipment-database.js` and
  `database/creature-database.js` are the reference implementations.
- **Two real bugs shipped from skipping this**, both fixed in 5.0.4:
  - `content/ba-sandbox-utils.mjs`'s `initializeMaps()` did `mapNamesToIds = new Map()` (reassigning
    the module-level `let`) on every successful init, but `window.mapNamesToIds` (and 5 sibling
    globals) had already captured a reference to the *original* empty `Map` before init ever ran.
    Every retry repopulated the internal variable; `window.mapNamesToIds` stayed permanently empty
    forever, and 7 files (`Setup_Manager.js`, `Hero_Editor.js`, `Better_Setups.js`, `Cyclopedia.js`,
    `RunTracker.js`, `Mod_Settings.js`, `client.js`) read that stale reference directly. Fix: mutate
    in place (`.clear()` + repopulate) instead of reassigning.
  - `database/player-equipment-database.js` (since merged into `equipment-database.js`) built its whole database **synchronously at module load**, with
    no retry at all (unlike its sibling `equipment-database.js`). On a slow load this silently
    produced a permanently empty `window.playerEquipmentDatabase.EQUIPMENT_BY_SLOT`, which
    `Guilds.js` reads directly for equip-slot filtering — no error, just empty results.
- If you add a new module-level cache derived from `state.utils`, match the retry + mutate-in-place
  pattern from the start. `database/maps-database.js` builds synchronously too, but is lower-risk
  only because every consumer calls its live getter functions (`getAllMaps()`, `getRaidMaps()`,
  …) instead of reading its static snapshot properties — don't rely on that as an excuse; prefer
  the full pattern for any new module.

## Mod Coordination System

The Mod Coordination System provides a centralized way for mods to communicate their active states, manage shared resources, and prevent conflicts. This system replaces the old `window.__modCoordination` approach with a more robust, event-driven architecture.

### Overview

The coordination system is available globally as `window.ModCoordination` and is loaded automatically before mods via `content/mod-coordination.mjs`. It provides:
- **Mod State Management**: Register mods and track their active/enabled states
- **Priority System**: Automatically handle conflicts based on mod priorities (0-255 range)
- **Resource Control**: Manage exclusive access to shared resources through ControlManager instances
- **Event System**: Subscribe to state changes instead of polling
- **Control Managers**: Pre-configured managers for common resources (questButton, autoplay, bestiaryAutomatorSettings)

### Registering Your Mod

Register your mod when it initializes:

```javascript
function initMyMod() {
    // Register with the coordination system
    if (window.ModCoordination) {
        window.ModCoordination.registerMod('My Mod Name', {
            priority: 50,  // Higher priority = runs first (0-255 range)
            metadata: {
                description: 'Description of what your mod does'
            }
        });
    }
    
    // ... rest of initialization
}
```

**Priority Guidelines:**
- **200**: System-level analysis tools (Board Analyzer)
- **150**: Manual automation (Manual Runner)
- **120**: Background automation (Autoscroller)
- **100**: Event-driven automation (Raid Hunter)
- **90**: Task automation (Better Tasker)
- **50**: General automation (Bestiary Automator)
- **10**: Farming automation (Better Boosted Maps)
- **5**: Optimization tools (Stamina Optimizer)
- **1**: Passive utilities (Autoseller)

### Updating Mod State

Update your mod's state when it becomes active or inactive:

```javascript
// When your mod starts an operation
if (window.ModCoordination) {
    window.ModCoordination.updateModState('My Mod Name', { active: true });
}

// When your mod finishes an operation
if (window.ModCoordination) {
    window.ModCoordination.updateModState('My Mod Name', { active: false });
}

// Update enabled state when user toggles the mod
if (window.ModCoordination) {
    window.ModCoordination.updateModState('My Mod Name', { enabled: true });
}
```

### Checking Other Mods

Check if other mods are active before performing operations:

```javascript
// Check if a specific mod is active
if (window.ModCoordination?.isModActive('Board Analyzer')) {
    console.log('Board Analyzer is running, skipping operation');
    return;
}

// Check if mod can run based on blocking mods
if (window.ModCoordination) {
    const canRun = window.ModCoordination.canModRun('My Mod Name', [
        'Board Analyzer',
        'Manual Runner'
    ]);
    if (!canRun) {
        console.log('Cannot run - blocked by higher priority mod');
        return;
    }
}
```

### Resource Control

Request and release control of shared resources. Resources are managed through ControlManager instances:

```javascript
// Get or create a control manager for a resource
if (window.ModCoordination) {
    const manager = window.ModCoordination.getControlManager('autoplay', {
        // Optional: custom properties for this manager
    });
}

// Request control before using the resource
if (window.ModCoordination) {
    // Request control (returns true if successful)
    if (!window.ModCoordination.requestControl('autoplay', 'My Mod Name')) {
        console.log('Failed to get autoplay control, another mod has it');
        return;
    }
    
    // Optional: Force takeover (use with caution)
    // window.ModCoordination.requestControl('autoplay', 'My Mod Name', { force: true });
    
    // Use the resource...
    startAutoplay();
}

// Release control when done
if (window.ModCoordination) {
    window.ModCoordination.releaseControl('autoplay', 'My Mod Name');
}

// Check if you have control
if (window.ModCoordination?.hasControl('autoplay', 'My Mod Name')) {
    console.log('I have control of autoplay');
}
```

**Default Control Managers:**
- `'questButton'` - Quest button control (QuestButtonManager)
- `'autoplay'` - Autoplay control (AutoplayManager)
- `'bestiaryAutomatorSettings'` - Bestiary Automator settings control

You can also create custom control managers for other resources.

### Event Subscriptions

Subscribe to state changes instead of polling:

```javascript
// Subscribe to mod registration events
if (window.ModCoordination) {
    const unsubscribeRegistered = window.ModCoordination.on('modRegistered', (data) => {
        console.log('Mod registered:', data.modName);
    });
    
    // Subscribe to mod enabled/disabled changes
    window.ModCoordination.on('modEnabledChanged', (data) => {
        if (data.modName === 'Manual Runner') {
            console.log('Manual Runner enabled:', data.enabled);
        }
    });
    
    // Subscribe to mod active/inactive changes
    window.ModCoordination.on('modActiveChanged', (data) => {
        if (data.modName === 'Manual Runner') {
            console.log('Manual Runner active:', data.active);
            if (data.active) {
                pauseMyMod();
            } else {
                checkAndResumeMyMod();
            }
        }
    });
    
    // Subscribe to priority changes
    window.ModCoordination.on('modPriorityChanged', (data) => {
        console.log(`Priority changed for ${data.modName}: ${data.oldPriority} → ${data.priority}`);
    });
    
    // Subscribe to control events
    window.ModCoordination.on('controlGranted', (data) => {
        console.log(`${data.modName} gained control of ${data.resourceName}`);
    });
    
    window.ModCoordination.on('controlReleased', (data) => {
        console.log(`${data.modName} released control of ${data.resourceName}`);
    });
    
    window.ModCoordination.on('controlTaken', (data) => {
        console.log(`${data.to} took control from ${data.from} for ${data.resourceName}`);
    });
    
    // Unsubscribe when done (optional)
    // unsubscribeRegistered();
}
```

### Additional Methods

The coordination system provides several utility methods:

```javascript
// Get mod state
const modState = window.ModCoordination?.getModState('My Mod Name');
if (modState) {
    console.log('Mod enabled:', modState.enabled);
    console.log('Mod active:', modState.active);
    console.log('Mod priority:', modState.priority);
}

// Check if mod is enabled
if (window.ModCoordination?.isModEnabled('My Mod Name')) {
    console.log('Mod is enabled');
}

// Check if mod is active
if (window.ModCoordination?.isModActive('My Mod Name')) {
    console.log('Mod is active');
}

// Get all registered mods (sorted by priority)
const allMods = window.ModCoordination?.getAllMods();
allMods.forEach(mod => {
    console.log(`${mod.name}: priority ${mod.priority}, enabled: ${mod.enabled}, active: ${mod.active}`);
});

// Get active mods sorted by priority
const activeMods = window.ModCoordination?.getActiveModsByPriority();
console.log('Active mods:', activeMods.map(m => m.name));

// Update mod priority
window.ModCoordination?.updateModPriority('My Mod Name', 100);

// Get coordination summary
const summary = window.ModCoordination?.getSummary();
console.log('Registered mods:', summary.registeredMods);
console.log('Active mods:', summary.activeMods);
console.log('Resources:', summary.resources);
```

### Cleanup

Properly unregister when your mod is disabled:

```javascript
function cleanup() {
    // ... other cleanup code ...
    
    // Release all resources first
    if (window.ModCoordination) {
        const modState = window.ModCoordination.getModState('My Mod Name');
        if (modState) {
            modState.resources.forEach(resource => {
                window.ModCoordination.releaseControl(resource, 'My Mod Name');
            });
        }
    }
    
    // Unregister from coordination system
    if (window.ModCoordination) {
        try {
            window.ModCoordination.unregisterMod('My Mod Name');
        } catch (error) {
            console.warn('Error unregistering from ModCoordination:', error);
        }
    }
}
```

### Priority System

The coordination system uses priorities to automatically resolve conflicts:
- Higher priority mods can block lower priority mods
- When checking `canModRun()`, mods with higher or equal priority will block execution
- Resource control requests respect priorities - higher priority mods can take control

**Best Practices:**
- Use event subscriptions instead of polling for better performance
- Always check if `window.ModCoordination` exists before using it
- Provide fallback behavior for backward compatibility with older mods
- Update your mod's state accurately to help other mods coordinate properly
- Release resource control promptly when done to avoid blocking other mods
- Ensure your mod works well with other mods
- Use feature detection instead of assuming availability
- Handle API changes gracefully by checking for the existence of methods before using them

### Logging Best Practices

- **Use `console.log()` directly** for all debug output — no `if (DEBUG)` wrappers, and never reassign `console.*` (the popup **Log Level** controls verbosity globally; a wrapper also breaks DevTools line attribution)
- **Keep logs informative**: Include context like mod name, function name, or relevant data
- **Use appropriate log levels**: `console.log()` for info, `console.warn()` for warnings, `console.error()` for errors — `console.error()` always prints and is always saved to the popup Error Log
- **Clean up sensitive data**: Don't log user credentials or sensitive game state information

## SuperMods Remote (phone page)

Lets a player change mod settings from their phone. The phone connects straight to the game tab over WebRTC.

| Part | Where |
| --- | --- |
| PC side: pairing, connection, 2-step check | `window.SuperModLink` in `content/client.js` |
| PC side: state and commands | `window.SuperModRemote` in `content/client.js` |
| Settings tab | `mods/Super_Mods/Mod_Settings.js` (Remote) |
| Phone page, relay and end-to-end test | repository `styrserver/rc-page` |

### Adding a mod to the remote

Built-in mods register themselves; see `Better_Boosted_Maps.js` for a full example.

```javascript
window.SuperModRemote?.registerMod('myMod', {
  title: 'My Mod',
  signature: () => localStorage.getItem('myModSettings') || '', // cheap; a change sends the settings again
  getConfig: () => ({ enabled: true }),
  getSchema: () => [{ key: 'enabled', type: 'bool', as: 'switch', label: 'My Mod' }],
  apply: (config) => ({ ok: true, msg: 'My Mod settings applied' })
});
// in cleanup()
window.SuperModRemote?.unregisterMod('myMod');
```

Field types: `bool`, `select`, `number`, `text`, `boolmap`, `split` (Keep / Sell columns), `queue` (portraits in
order), `stat`, `gauge` (0-100 bar with a needle), `slots`, `heading`, `note`. Layout: `tab` (tab inside the mod), `row` (several numbers on one
line), `beside: '<bool key>'` (a number on that checkbox's line), `as: 'switch' | 'buttons'`. `confirm: { text }` asks before a change that cannot be undone (`number`: only when it is raised).

New labels and messages need a Brazilian Portuguese entry in `PT` / `PT_RULES` on the phone page.

### Balances on the Home tab

`rcWallet()` in `SuperModRemote` reads the player state; `publishWallet()` in `SuperModLink` sends it as its own message
(`{ t: 'wallet', wallet }`) when it changed, looked at every `LK_STATE_MS`. It stays out of the large state, so a battle does not resend every mod's settings.
It is `null`, and nothing is sent, while the player is not loaded or another player's profile is open.

To add a balance: a key in `rcWallet()` (a number, or `[used, cap]`), a row in `WALLET` on the phone page (key, label, icon file) with
its Portuguese label, and the case in `tools/check-remote.mjs`. The page shows only keys the PC sends and hides the box for an older extension.

### Phone notifications

Every notification is titled "SuperMods Remote". The body comes from `TEXTS` in `sw.js`, `[news, detail or '']`: the news is a few words
that say it all on a watch (a shiny's name, "Stamina full"); the detail line is only for a fact that is missing from it (when a raid ends, a price).
One notification per group (`GROUPS`): a newer one replaces it and keeps the shiny names and live raids it held.

`SuperModLink` detects the events and sends Web Push messages: `onBoard()` for drops and full bags (every game tab),
`checkAlerts()` for raids, stamina and running out of stamina potions (only the tab that holds the link), `reportPurchase()` for potions bought with Beast Coins (the tab that bought). Raids need Raid Hunter, whose core supplies `raids()`.
The PC encrypts each message (RFC 8291); the relay's `POST /v1/push` only forwards it to Google, Apple or Mozilla.
A send that fails for now (no answer, 429, 5xx) is tried once more after `LK_RETRY_MS`. An event's `x` is when the news is over: it caps how long the push service keeps it.
"Out of potions" means no potion of any tier, none about to be bought by the Automator, and too little stamina for one battle on the selected map.
A new event needs: a key in `cleanAlerts()`, an `alertPhones()` call, a checkbox on the phone page and its texts in `sw.js`.
The page is live before the extension update is: hide the checkbox while the PC's `alerts` lack the key (see `alertPotionsRow`).

### Phone page icons

The player picks the icon in the page's settings; `APP_ICONS` in `index.html` lists them. Files in `rc-page/icons/`:

| File | Use |
| --- | --- |
| `{id}-32.png` | The untouched sprite: header, Home tab, browser tab |
| `{id}-192.png`, `{id}-512.png` | On a background tile: picker, notifications, home screen |
| `{id}-maskable.png` | Same with more background, because Android crops it to a circle |
| `{id}.webmanifest` | Web manifest with these icons (`hat`, the default, uses `manifest.webmanifest`) |

| id | Sprite |
| --- | --- |
| `hat` | `assets/icons/icon-32.png` (extension) |
| `codex` | `icons/codex.png` |
| `spellbook` | `icons/spellbook.png` |
| `chest` | `icons/exaltation-chest.png` |
| `scroll` | `icons/summonscroll7.png` |
| `gazer` | `portraits/95.png` |
| `dragonlord` | `portraits/26.png` |
| `warlock` | `portraits/51.png` |
| `tome` | `icons/pack-premium.png` |
| `skeleton` | `portraits/7.png` |
| `ghost` | `portraits/22.png` |
| `spider` | `portraits/11.png` |
| `fire` | `portraits/30.png` |
| `orc` | `portraits/4.png` |
| `greendragon` | `portraits/65.png` |
| `crystal` | `portraits/57.png` |

A tile is 32x32 pixels of the game's `background-regular` texture (the same for every icon) with the sprite centred on it, enlarged 6 and 16 times without
smoothing. Maskable tiles are 40x40, enlarged 13 times; portraits that are cut off (all but `gazer`) fill their
32x32 tile and use it for maskable as well.

To add one: make the four images and the manifest, add the id and name to `APP_ICONS` and the name to `PT`. The service
worker reads the chosen id from IndexedDB (`keys` store, key `icon`), because it cannot read `localStorage`.
A page already on a home screen can keep its old icon until it is removed and added again.

### Rules for `apply()`

- Treat `config` as untrusted: check every type, range, length and id against what the PC knows, before saving anything.
- Refuse the whole change on the first bad value. Ignore missing keys, so older pages keep working.
- Offer only settings that exist in the mod's own window. Never add a command that runs code, opens a URL, or returns
  tokens or account data.
- Never log codes, rooms, keys, or connection offers and answers.
- After a change to the connection code, run `node tools/check-remote.mjs` and `relay/e2e.mjs` in `rc-page`. `tools/release.mjs` stops until you confirm it with `--link-tested`.
- A paired phone and the admin sign-in never go into a settings backup: add new secret keys to `BACKUP_SKIP_KEYS` in `Mod_Settings.js`.

Report a security problem privately to the maintainer, not in a public issue.

## Loader Internals

How the extension loads and runs mods (for loader maintainers; mod authors can skip).

### Loader Overview

The content script runs every mod through `executeLocalMod()` / `executeModsInOrder()`, so nothing executes twice. The background only registers mods and can ask for execution. Order is under Loading Order.

### Loading Order

#### Page injection (content script → page context)

`injector.js` loads page scripts in this order:

0. **`content/ba-logger.js`** — first script in the page (MAIN) world; installs the `console` proxy (see [Logging & Error Log](#logging--error-log-popup-debug))
1. **`content/extension-url.js`** — encodes extension URLs and maps logical mod paths (e.g. `Official Mods/`) to on-disk paths
2. **`content/ba-shared.js`** — shared helpers: `window.BAAssets.url('1-frame')` (the game's hashed media URLs), `window.BASearch` (search syntax), `window.BAWait.gameState(cb, options)` (the retry wait the databases build their caches from), `window.BAToast` (the shared toast stack) and `window.BAQuantityInput`; `window.BAAutomation` holds the helpers the stamina and automation mods share, such as `isAutoplaySessionRunning()` (true between two autoplay battles too); `window.BAStore` buys stamina potions with Beast Coins (real money: read `docs/game_internals.md` -> "Buying stamina potions" first)
3. **`content/platform.js`** — sets `window.BestiaryPlatform` (desktop strict vs mobile relaxed loader)
4. **`content/client.js`** — `BestiaryModAPI`, UI components
5. **`content/mod-coordination.mjs`** — loaded as `text/javascript` (IIFE, not `type="module"`)
6. **`content/local-mods.js`** — mod discovery, batch execution, completion signal

`injector.js` also loads `ba-sandbox-utils.mjs` once the DOM is ready (same IIFE / non-module rule), and `mod-registry.js` right before `local-mods.js`.

**Speedrun window.** (A used guest is logged out with the game's own `/logout`, only in a private tab. The top 10 checks every run against the guest's `serverSide.profilePageData`.) The Speedrun tab of Challenges opens a private window at `/game#speedrun=<category>`. The player name goes through extension storage (`speedrun-player-name`, written by `openPrivateGame` in `background.js`, read by `injector.js`), never through the link, where it could be edited. This is not authentication: the page and Firebase still accept any name. The categories are in `window.BASpeedrun` (`ba-shared.js`); a new one also needs a Firebase rule for `challenges/speedrun/<id>`. The timer script can run before the page has a `<body>`. There `injector.js` (`SPEEDRUN_ONLY`) loads only `ba-shared.js` and `content/speedrun.js` (the timer, which also saves the finished run to Firebase) and refuses every request that could start a mod. The flag is in the private session's own `localStorage`, so it covers every game tab of that session and is gone when its windows close. It is never set in a normal window. Where the browser cannot open a private window (phones), the tab offers the link to paste in a private tab. Orion on iOS reports `inIncognitoContext === false` in private tabs, so there the link is trusted and the flag goes in `sessionStorage`: it covers that one tab only, and a used guest is not replaced automatically.

**On-demand scripts.** `custom-battles.js` (327 KB, `window.CustomBattles`) and `event-competition.js` (213 KB, `window.EventCompetition`) are not part of the startup chain. `local-mods.js` injects one right before it runs a mod that needs it (`MOD_SCRIPT_DEPENDENCIES`: Quests, Challenges and Map Editor need `custom-battles.js`; Better Highscores needs `event-competition.js`). It asks `injector.js` with the `injectContentScript` message, waits for the global, then runs the mod, also when the mod is enabled later from the popup. `injector.js` only accepts the files in `ON_DEMAND_CONTENT_SCRIPTS`. To make a new mod depend on one of them, add it to `MOD_SCRIPT_DEPENDENCIES`; to add a new on-demand script, add it to both lists (and to `web_accessible_resources` in both manifests).

#### Mod execution

The system follows this exact order:

1. **Core page scripts** (above) before bundled mods run
2. **Active Scripts** (remote/URL-based mods)
3. **Local Mods** (in order):
   - **Database scripts** (`database/*`)
   - **Official Mods**
   - **Super Mods**
   - **OT Mods**
   - **User-Generated Scripts** (from localStorage)

#### Desktop vs mobile (relaxed loader)

On **desktop**, the loader uses the strict path: direct page fetch of extension URLs when possible, hydration/game-state checks, and auto-refresh on hard load failures (up to 3 times).

On **mobile WebExtensions** (e.g. Orion iOS), `content/platform.js` enables a **relaxed** path automatically (or when page extension fetch fails):

- Content-script fetch via injector bridge first, then page fetch, then background `getModContent`
- Skip bulk HEAD probes; trust bundled registry lists
- Shorter page-ready waits; hydration/game-state issues are logged but not fatal
- No auto-refresh loop on loader warnings

**Override (testing):** in the game tab console, `sessionStorage.setItem('ba-relaxed-loader', '1')` then reload (use `'0'` or remove the key to restore strict behavior).

Background delivery uses a once-per-page-load guard (`registeredTabs`). That guard must reset on same-tab reload / `contentScriptReady` (see [Orion iOS Compatibility — Page refresh / re-delivery](mobile.md#page-refresh--re-delivery-critical)); otherwise a failed load can stick until the browser process restarts.

See also [`content/platform.js`](../content/platform.js) and [`content/local-mods.js`](../content/local-mods.js). For Orion/WebKit platform constraints and extension URL encoding, see [Orion iOS Compatibility](mobile.md).

### Debugger overlay (Mod Settings → Advanced → Debug)

The game's API allows **30 requests per 10 s**, shared by the game and every mod, and a slow script freezes the whole page. To see who spends the budget and who costs frame time, turn on **Show Debugger** (`showPerfOverlay`). It draws a draggable overlay (default top-left; position in `perfOverlayPos`, size in `perfOverlaySize`).

- **Two views.** The title bar's `–` minimizes (`perfOverlayMinimized`, remembered); a small `+` shown on hover maximizes again, and `×` turns the debugger off. Both views show the same two-column grid: FPS, p95, max, jank (frames over 50 ms), req (sliding 10 s window against the 30 limit), peak (highest request count since the debugger started), heap and nodes (DOM). Below it is a fixed-height alert slot that shows at most one alert (limit hit in the last minute, a likely culprit, lag, fast memory growth) or `✓ No issues`. The minimized view is fixed-size and only names other mods as culprits; the maximized view also names the game, shows a request-budget bar and the heap change per minute, and adds the Details list and the **Clear All** / **Copy report** footer.
- **Counting.** `window.fetch` is wrapped and every same-origin `/api/*` call is recorded (tRPC batches count once, as the server sees them). Other origins such as Firebase are not counted. Disabling the option restores `fetch` only if nothing wrapped it afterwards.
- **Details** (always open when maximized) has one row per mod or script: its script time in slow frames, its API requests (last 10 s) and its name, biggest script time first; hover a row for triggers, endpoints and the script URL. Script time comes from the browser's Long Animation Frames API (Chromium only): the last 15 minutes, up to 100 frames, saved across page refreshes in `localStorage` (`mod-settings-perf-captures`).
- **Classification** reads the stack above the wrapper (requests) or the script URL (slow frames): the nearest frame in `/bestiary-mod/<Mod>.js` is **MOD** (named after the file), one in `/_next/static/…` is **NATIVE** (shown as `game`, or `game worker`), anything else is **OTHER**. Other mods' `fetch` patches with `wrapper`/`hook`/`patch`/`intercept` in their function name are skipped. Firefox/Orion stack formats parse the file and line, but not that skip rule.
- **Copy report.** One English text report for pasting to maintainers: page, browser, log level and enabled mods; frames; memory (min/max, DOM growth); script time by source with the window it covers, blocking time and the slowest frames; API requests with peak and the last limit hit; and, when the limit was reached (or a 429 arrived), frozen snapshots (last 5 kept) with totals by mod and endpoint and a timeline with method, path, status, duration and caller. **Clear All** wipes everything, including what is saved for after a refresh.
- **Freezes.** The report lists the worst main-thread stalls with the battle changes and inputs (clicks, key presses; never text typed in a field), window focus/blur and tab shown/hidden changes from 2 s before each one, plus the mod callbacks that ran. Time while the tab is hidden never counts, neither as a stall nor as a slow frame; any other frame gap does, however long. The loader times mod timers, observers, store subscribers and `addEventListener` listeners (`window.BestiaryModTimings`). Not timed: code after an `await`, explicit `window.setTimeout`, `on*` properties, `handleEvent` objects and the game's own code.
- **Staying under the shared budget.** A mod that sends many requests should watch the total, not only its own count. Guilds' profile queue caps itself at 25 per 10 s *and* waits while all `/api/` calls from everyone in the window are at 25, so at least 5 of 30 stay free for the game's own calls.

### Error Log (popup Debug)

Since **4.2.10**, the extension popup includes an **Error Log** under the **Debug** collapsible section for debugging without DevTools (especially on mobile WebExtensions such as Orion iOS).

#### Debug section order

**Log Level** → **Error Log**

#### Log Level (global console controller)

`content/ba-logger.js` is loaded first in every context (background worker, isolated
content-script world, page/MAIN world) and installs one `console` proxy per context. Its
verbosity is a single setting (`storage.local` key `ba-log-level`) chosen in the popup:

| level      | console shows                                   |
|------------|-------------------------------------------------|
| `silent`   | nothing (`console.error` still prints)          |
| `errors`   | `error` only — **default**                      |
| `warnings` | `error`, `warn`                                 |
| `info`     | `error`, `warn`, `log`, `info`                  |
| `verbose`  | everything (`debug`, `trace`, `group*`, `table`, …) |

Changing the level applies live to open game tabs (via `storage.onChanged` in the isolated
world plus a `BESTIARY_EXTENSION`/`updateLogLevel` `postMessage` bridge to the MAIN world) —
no page refresh. The old on/off **Debug Mode** toggle is gone; an existing
`bestiary-debug === true` migrates to `verbose` on first popup open, and `bestiary-debug`
is still written (`true` iff `verbose`) as a read-only back-compat alias.

**Call-site attribution.** The gated methods are installed as accessor properties whose
getter returns the *native* function, so DevTools still shows the real `file:line`. Mods
run via `new Function` with a `//# sourceURL=<page-origin>/bestiary-mod/<Mod_Name>.js` trailer,
so their lines show as `<Mod_Name>.js:123` instead of `VM123:456`. The trailer **must** be an
absolute same-origin `https://` URL — WebKit (Orion/iOS) uses `sourceURL` as the script's real
resource URL and derives its fetch origin from it, so a scheme-less value put every mod in an
opaque origin and broke all cross-origin `fetch()` (Firebase sync) with `TypeError: Load failed`. Only `console.error` is a wrapper
(for the Error Log side effect) — its DevTools line points at `ba-logger.js`, but the stored
entry's `source` is recovered from the captured stack. Mods and loader files must **not**
wrap `console` themselves — any wrapper becomes the attributed frame for every later log.

#### What is captured

- **`console.error`** — always, regardless of level, with a formatted stack / object dump in `detail`
- `console.assert` failures (treated as errors)
- Uncaught errors and unhandled promise rejections (page, isolated world, background) — with stack
- Mod batch load failures and loader-level completion errors
- Background `getModContent` fetch failures (includes failed resource URL in detail)

#### What is not captured

- `console.warn` / `console.log` / `console.info` — printed per the **Log Level**, never stored

#### Persistence and UI

- Stored in `chrome.storage.local` under key `ba-loader-errors` (ring buffer, last **300** entries)
- Each entry keeps the extension version that recorded it, shown as `[v5.9.3]` (`[v?]` = saved before 5.9.3), so errors already fixed in a newer version are easy to spot. Page scripts read the running version from `window.BESTIARY_EXTENSION_VERSION`
- Survives page reloads until you tap **Clear**
- Prepends a sticky **Device / Browser** header (extension version, browser, platform, device type, language, URL, user-agent, timestamp) that survives **Clear** and is included when copying; uses live page context when a bestiaryarena.com tab is active
- Expanding the **Debug** section auto-refreshes the panel (no separate Refresh button since **4.3.1**)
- **Copy** copies the visible log text to the clipboard

#### Reporting from page-context code

Mods and loader scripts can emit structured entries:

```javascript
window.BestiaryLoaderErrorLog?.report('My Mod', 'Short message', 'Optional detail');
```

Entries are sent to the content script via `postMessage` and merged into the same storage.

### Browser Compatibility & Limitations

#### Chrome Service Worker Restrictions

**Important**: Chrome service workers have strict limitations that affect the mod loading system:

- **Dynamic Imports**: Chrome service workers cannot use `import()` or `new Function()` (HTML spec restriction)
- **Firefox Support**: Firefox background scripts can use dynamic imports normally

`mod-registry.js` is therefore a classic script that sets `globalThis.BestiaryModRegistry`: Chrome loads it with `importScripts`, Firefox through `background.scripts` in `manifest_firefox.json`.

### User-Generated Scripts Support

The system automatically loads user-generated scripts stored in localStorage:

- **Storage**: Scripts are stored under the `manualMods` key in localStorage
- **Auto-loading**: User scripts are automatically loaded after Official and Super mods
- **Execution**: Scripts are executed in the order they were created
- **State Management**: Enabled/disabled state is preserved across sessions
- **Fallback**: Works with both browserAPI.storage and direct localStorage access

#### User Script Format
```javascript
{
  name: "My Custom Script",
  content: "// Your JavaScript code here",
  enabled: true
}
```

## Examples

### Simple Mod: Show Current Monster Count

```javascript
// Monster Counter Mod
console.log('Monster Counter Mod initializing...');

// Create UI button
api.ui.addButton({
  id: 'monster-counter-button',
  text: 'Count',
  icon: '👾',
  tooltip: 'Show monster count',
  primary: false,
  onClick: showMonsterCount
});

function showMonsterCount() {
  const { monsters } = globalThis.state.player.getSnapshot().context;
  
  api.ui.components.createModal({
    title: 'Monster Count',
    content: `<p>You have ${monsters.length} monsters in your collection.</p>`,
    buttons: [
      {
        text: 'OK',
        primary: true
      }
    ]
  });
}

exports = {
  showCount: showMonsterCount
};
```

### Advanced Mod: Map Analysis Tool

```javascript
// Map Analysis Tool
console.log('Map Analysis Tool initializing...');

// Configuration
const config = Object.assign({}, {
  showOnLoad: false,
  colorTheme: 'dark'
}, context.config);

// Create UI button
api.ui.addButton({
  id: 'map-analysis-button',
  text: 'Maps',
  tooltip: 'Analyze map completion',
  primary: false,
  onClick: showMapAnalysis
});

function showMapAnalysis() {
  try {
    const { rooms } = globalThis.state.player.getSnapshot().context;
    const content = document.createElement('div');
    
    // Create a scrollable container for the maps
    const mapScroll = api.ui.components.createScrollContainer({
      height: 400,
      padding: true,
      content: ''
    });
    
    // Add map items to the scroll container
    Object.entries(rooms).forEach(([roomId, data]) => {
      try {
        // Get room name from utils if available
        let roomName = globalThis.state.utils.ROOM_NAME[roomId] || 'Unknown Room';
        
        // Create a room list item
        const roomItem = api.ui.components.createRoomListItem({
          roomId: roomId,
          name: roomName,
          onClick: () => showRoomDetails(roomId, roomName, data)
        });
        
        mapScroll.addContent(roomItem);
      } catch (e) {
        console.error(`Error processing room ${roomId}:`, e);
      }
    });
    
    content.appendChild(mapScroll.element);
    
    // Show the modal with map analysis
    api.ui.components.createModal({
      title: 'Map Analysis',
      width: 450,
      content: content,
      buttons: [
        {
          text: 'Close',
          primary: true
        }
      ]
    });
  } catch (error) {
    console.error('Error showing map analysis:', error);
    
    api.ui.components.createModal({
      title: 'Error',
      content: '<p>Failed to analyze maps. Make sure you are in the game.</p>',
      buttons: [
        {
          text: 'OK',
          primary: true
        }
      ]
    });
  }
}

function showRoomDetails(roomId, roomName, data) {
  // Create content for room details
  const content = document.createElement('div');
  
  const stats = document.createElement('div');
  stats.innerHTML = `
    <p>Completion count: ${data.count}</p>
    <p>Best time: ${formatTicks(data.ticks)}</p>
    <p>Rank: ${getRankGrade(data.rank)} (${data.rank} points)</p>
  `;
  
  content.appendChild(stats);
  
  // Show the modal with room details
  api.ui.components.createModal({
    title: roomName,
    width: 350,
    content: content,
    buttons: [
      {
        text: 'Back',
        primary: false,
        onClick: () => showMapAnalysis(),
        closeOnClick: true
      },
      {
        text: 'Close',
        primary: true
      }
    ]
  });
}

// Helper function to format ticks as time
function formatTicks(ticks) {
  if (!ticks) return '0:00';
  
  const seconds = Math.floor(ticks / 60);
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
}

// Helper function to get rank grade from points
function getRankGrade(points) {
  if (points >= 10) return 'S+';
  if (points >= 8) return 'S';
  if (points >= 6) return 'A';
  if (points >= 4) return 'B';
  if (points >= 2) return 'C';
  return 'D';
}

exports = {
  showAnalysis: showMapAnalysis,
  updateConfig: (newConfig) => {
    Object.assign(config, newConfig);
  }
};
```

For more examples, check out the existing mods in the `mods` directory.

### Advanced Mod: Custom Room Creator

Here's a complete example of a mod that creates custom room setups:

```javascript
// Custom Room Creator Mod
console.log('Custom Room Creator initializing...');

// Configuration
const defaultConfig = {
  customRooms: {
    myRoom1: {
      name: "Boss Rush",
      entities: [
        {
          type: "custom",
          nickname: "Boss 1",
          equip: { stat: "ap", tier: 4, gameId: 8 },
          gameId: 9,
          tier: 5,
          genes: { hp: 2, magicResist: 2, ad: 2, ap: 2, armor: 2 },
          villain: true,
          key: "boss-1",
          level: 50,
          direction: "south",
          tileIndex: 10,
        },
        {
          type: "custom",
          nickname: "Boss 2",
          equip: { stat: "ad", tier: 4, gameId: 3 },
          gameId: 12,
          tier: 5,
          genes: { hp: 2, magicResist: 2, ad: 2, ap: 2, armor: 2 },
          villain: true,
          key: "boss-2",
          level: 50,
          direction: "south",
          tileIndex: 13,
        }
      ]
    }
  }
};

// Initialize with saved config or defaults
const config = Object.assign({}, defaultConfig, context.config);

// Create UI button
api.ui.addButton({
  id: 'custom-room-creator-button',
  text: 'Custom Rooms',
  tooltip: 'Load custom room setups',
  onClick: showCustomRoomList
});

function showCustomRoomList() {
  const content = document.createElement('div');
  
  // Create a scrollable container
  const scrollContainer = api.ui.components.createScrollContainer({
    height: 300,
    padding: true
  });
  
  // Add custom rooms to the container
  Object.entries(config.customRooms).forEach(([roomId, room]) => {
    const roomItem = document.createElement('div');
    roomItem.className = 'custom-room-item';
    roomItem.style.cssText = 'padding: 10px; margin-bottom: 8px; border: 1px solid rgba(255,255,255,0.2); cursor: pointer;';
    roomItem.innerHTML = `<h3>${room.name}</h3><p>Entities: ${room.entities.length}</p>`;
    
    roomItem.addEventListener('click', () => {
      loadCustomRoom(roomId);
      api.ui.hideAllConfigPanels();
    });
    
    scrollContainer.addContent(roomItem);
  });
  
  content.appendChild(scrollContainer.element);
  
  // Create the modal
  api.ui.components.createModal({
    title: 'Custom Rooms',
    content: content,
    buttons: [
      {
        text: 'Close',
        primary: true
      }
    ]
  });
}

function loadCustomRoom(roomId) {
  const room = config.customRooms[roomId];
  
  if (!room) {
    console.error(`Room ${roomId} not found`);
    return;
  }
  
  // Set sandbox mode
  globalThis.state.board.send({ type: "setPlayMode", mode: "sandbox" });
  
  // Set custom board configuration
  globalThis.state.board.send({
    type: "setState",
    fn: (prev) => ({
      ...prev,
      boardConfig: room.entities
    }),
  });
  
  // Show a confirmation
  api.showModal({
    title: 'Room Loaded',
    content: `${room.name} has been loaded!`,
    buttons: [{ text: 'OK', primary: true }]
  });
}

// Subscribe to new game events for analytics
globalThis.state.board.on('newGame', (event) => {
  console.log(`Custom room started with seed: ${event.world.RNG.seed}`);
});

// Export functionality
context.exports = {
  loadRoom: loadCustomRoom,
  addCustomRoom: (roomId, name, entities) => {
    config.customRooms[roomId] = {
      name: name,
      entities: entities
    };
    
    // Save to configuration
    api.service.updateScriptConfig(context.hash, config);
    
    return config.customRooms[roomId];
  }
};
```

## Further Resources

- [Mod API](mod_api.md), [Game State](game_state.md), [Game Internals](game_internals.md)
- [Quest mod data](../assets/quests/README.md): the source of truth for the Quests mod's JSON
- [Mobile](mobile.md): WebKit/Orion constraints and extension resource loading
- [Bestiary Arena Wiki](https://bestiaryarena.wiki.gg/): game mechanics
