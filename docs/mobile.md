# Mobile: Installation and Orion iOS WebExtension Compatibility

Install steps for mobile browsers, followed by a technical reference for AI agents, maintainers, and automated auditing of mobile WebExtension behavior on Orion for iOS.

Related docs:

- [Mod Development Guide — Loader Internals](mod_development_guide.md#loader-internals) — loader architecture, relaxed mobile path, Error Log
- [Mod Development Guide](mod_development_guide.md) — mod author notes for mobile WebExtensions

---

## Installation (Android Firefox and Orion iOS)

This guide explains how to install BestiaryArena SuperMod Loader on mobile browsers:

- Android with Firefox
- iPhone/iPad with Orion Browser

### Android (Firefox)

1. Install Firefox for Android from Google Play.
2. Open Firefox and sign in with a Mozilla account (recommended so addon settings sync).
3. Open this addon page:
   - https://addons.mozilla.org/en-US/firefox/addon/bestiaryarena-supermod-loader/
4. Tap **Add to Firefox** and confirm permissions.
5. Open https://bestiaryarena.com/ and allow the page to fully reload.
6. Open Firefox's menu, then open the extension entry for BestiaryArena SuperMod Loader to verify it is enabled.

Notes:

- If mods do not appear right away, refresh Bestiary Arena once.
- If you use strict tracking protection, keep `bestiaryarena.com` allowed for normal extension behavior.

### iOS (Orion Browser)

1. Install Orion Browser from the App Store.
2. In Orion, open **Settings -> Extensions** and enable support for Firefox extensions.
3. Open this addon page in Orion:
   - https://addons.mozilla.org/en-US/firefox/addon/bestiaryarena-supermod-loader/
4. Tap **Add to Firefox** (Orion uses Firefox extension compatibility mode) and approve installation.
5. Confirm the extension is enabled in **Settings -> Extensions**.
6. Open https://bestiaryarena.com/ and refresh once after enabling the extension.

Important Orion notes:

- Orion runs extensions through WebKit compatibility layers, so behavior can differ from desktop Firefox.
- If a mod fails to load, open the extension popup and use **Debug -> Error Log**.

### Troubleshooting (Mobile)

- **No mod effects in game:** Refresh the game tab and make sure the extension is enabled.
- **Popup opens but mod scripts fail:** Open **Debug -> Error Log**, copy the errors, then share them for diagnosis.
- **After update, still broken:** Disable and re-enable the extension, then reload Bestiary Arena.

### Floating panels on phones

Floating panels (Hunt Analyzer, Awaken Tracker, Better Analytics, Map Editor, VIP List, Mod Settings) share
`BAPanel.attach` (`content/ba-shared.js`): drag and resize use pointer events, so touch works. On a screen narrower
than the panel's minimum, `clamp()` shrinks the panel and its minimum width/height to the viewport (the saved desktop
size is kept). Grips grow to 16px bars and 26px corners on coarse pointers, and the shared close/tab buttons grow to
30-34px (`content/client.js`). Panel content that must stack on narrow widths uses container queries on the panel body,
not window media queries. To test without a phone, use DevTools device mode, open each panel, rotate, and check the
close button, tabs, drag and a resize grip.

### Cyclopedia on narrow screens

The Cyclopedia modal shrinks to the screen, so on a phone each tab stacks its columns vertically (list on top, detail below) and scrolls, instead of squeezing them side by side. Layout is keyed to the width of the element being laid out, not the browser window, so a small modal in a wide window behaves the same.

For mod authors editing [`mods/Super_Mods/Cyclopedia.js`](../mods/Super_Mods/Cyclopedia.js):

- **Tab bar:** a `ResizeObserver` adds `cyclopedia-subnav-phone` to the nav when it is under `PHONE_SHELL_MAX_WIDTH` (560px); the CSS wraps the buttons onto two rows. Do not use a `@media` query: it follows the window, not the modal.
- **List/detail tabs (Bestiary, Arsenal, Inventory, Maps, Characters):** `createCyclopediaTabShell()` stacks the left list above the detail under 560px via `setupCyclopediaPhoneShellLayout()`. The list gets a fixed share of the height (`phoneListHeight`, default 40%); a tab can also pass `onPhoneChange(isPhone)` to adjust its own boxes (Characters rebalances its search/list split).
- **Fixed height, not `auto`:** list boxes and many detail panels size by flex share or `height: 100%`. Under an auto-height parent they collapse to 0 and look empty (Home search results did exactly this). Give a stacked column an explicit height, or relax it with `relaxScroll` in `setupCyclopediaStackableColumnsLayout()`.
- **`keepChildren`:** the stacking helper also "relaxes" flex children of each column. Set `keepChildren: true` on a column whose inner box must keep its height (the Home search column).
- **Inner column groups** stack on their own thresholds: Home under 400px, Maps under 400px (`MAPS_STAT_COL_MIN`), the Maps Statistics block under 420px (`MAPS_STATS_STACK_WIDTH`, three stat columns and three Top 5 tables become one column), Arsenal under 560px (`PHONE_SHELL_MAX_WIDTH`, so it never sits side by side under a stacked list), and the Characters leaderboards under 400px. Arsenal and Bestiary details also stack when the pane is shorter than `SHORT_DETAIL_PANE_HEIGHT` (320px, landscape phones), via `stackMinHeight`. Wide layouts are restored from a style snapshot, so a resize back up is exact.
- **Testing without a phone:** open Cyclopedia and force the dialog narrow in DevTools (`width`/`max-width` of `[data-cyclopedia-dialog]` to about 358px), then check every tab, with and without a selection, and scroll to the bottom of each. Also check the wide layout restores.

---

## 1. Executive summary and core platform constraints

Orion for iOS executes extensions inside Apple's native WebKit engine via specialized instances of `WKWebView`. Instead of interpreting extension source packages directly through standard V8 or SpiderMonkey pipelines, Orion abstracts the WebExtensions runtime layer and maps it onto native WebKit equivalents.

Because of this translation layer and the restrictions imposed by the iOS application sandbox, extensions behave differently than they do on desktop Chrome or Firefox runtimes.

**Core architecture rules for AI auditing:**

- **Engine foundations** — All extensions run inside a WebKit execution environment. Chromium/Blink-specific or Gecko-specific V8 optimization tricks, non-standard JavaScript features, or experimental Chromium APIs will cause execution faults.
- **Manifest versioning parity** — Orion supports both Manifest V2 (MV2) and Manifest V3 (MV3). Google's MV2 sunset timeline does not apply to Orion; MV2 extensions continue to run when they adhere to the boundaries in this document.
- **Aggressive thread lifecycle** — Unlike desktop browsers where a background page can remain resident indefinitely, iOS aggressively manages memory and thermal states. Persistent background scripts or pages are highly susceptible to suspension.

---

## 2. `manifest.json` root key support matrix

When evaluating a `manifest.json` file, cross-examine root keys against the rules below. Flag unexpected behaviors, unsupported states, or critical warnings.

| Key | Status | Notes |
|-----|--------|-------|
| `manifest_version` (MV2 / MV3) | Full support | Accepts integer values 2 or 3. The browser routes API calls dynamically depending on the version specified. |
| `background` (MV2 / MV3) | Partial support | Supports scripts, persistent pages (MV2), or service workers (MV3). **AI audit:** If an extension relies on long-running timers or active WebSocket connections in the background, flag as a risk. The background thread can be terminated within 10–30 seconds of browser inactivity or app minimization. |
| `content_scripts` (MV2 / MV3) | Full support | Injected through WebKit User Scripts (`WKUserScript`). Injection points (`document_start`, `document_end`, `document_idle`) are maintained. Isolated execution contexts operate like desktop. |
| `browser_action` / `action` (MV2 / MV3) | Partial support | Does not render as a desktop toolbar icon. Maps to the native omnibar overflow extension menu. `default_popup` opens a native iOS sliding modal sheet. |
| `permissions` (MV2 / MV3) | Partial support | Internal capabilities (`storage`, `cookies`, `alarms`) pass natively. Host permissions (e.g. `https://*.example.com/*`) require user-granted site-access via interactive runtime sheets (Apple Privacy framework). |
| `declarative_net_request` (MV3) | Full support | JSON rules compile into a native WebKit Content Blocker list (`WKContentRuleList`), not frame-by-frame JavaScript evaluation. |
| `native_messaging` (MV2 / MV3) | **Unsupported** | **Critical failure.** iOS sandboxing prohibits launching external binaries or loopback socket communication with local applications. |
| `options_page` / `options_ui` (MV2 / MV3) | Partial support | Renders in an application preference subframe. Flag fixed desktop layout elements — they break responsive mobile views. |

---

## 3. WebExtensions API namespace reference

If your agent encounters APIs listed as Partial or Unsupported, flag or refactor those execution paths.

| API | Status | Behavior / limitations |
|-----|--------|------------------------|
| `chrome.alarms` / `browser.alarms` | Full support | Fires reliably while Orion is the active foreground app. **Warning:** Alarms batch or defer when the device sleeps or Orion is backgrounded. Do not use for microsecond-precision timing. |
| `chrome.bookmarks` | Full support | Links into Orion's local SQLite bookmark store. Changes reflect in the native UI and can sync via iCloud when enabled. |
| `chrome.contextMenus` | Partial support | Maps to native long-press action sheets. Deeply nested sub-menus are flattened into a single list. |
| `chrome.cookies` | Full support | Hooks into `WKHTTPCookieStore` for the active profile. |
| `chrome.extension` | Full support | Standard utilities work. `getURL()` generates secure local URLs (`orion-extension://…`, `safari-web-extension://…`, etc.). `inIncognitoContext` evaluates privacy state correctly. |
| `chrome.identity` | **Unsupported** | OAuth redirects and frame-interception auth fail. Fall back to manual API token entry in the UI. |
| `chrome.idle` | Partial support | Tied to device state, not mouse/keyboard. Switches to idle when the screen turns off, the phone locks, or the app is minimized. |
| `chrome.notifications` | Partial support | Does not use APNS. Drawn as in-browser toasts or custom layout layers. |
| `chrome.runtime` | Full support | `sendMessage`, `onMessage`, `connect`, `onConnect` between content scripts, popups, and service workers are robust. Preferred internal data pipeline. |
| `chrome.storage` | Full support | `storage.local` and `storage.sync` implemented. `storage.sync` uses `NSUbiquitousKeyValueStore` for cross-device sync via Apple ID. |
| `chrome.tabs` | Partial support | `query()`, `create()`, `update()`, `remove()` work. Desktop-only window params (`width`, `height`, `left`, `top`, `focused`, `pinned`) are dropped safely. |
| `chrome.webNavigation` | Full support | Hooks (`onBeforeNavigate`, `onCommitted`, `onCompleted`) fire with WebKit main-frame transitions. |
| `chrome.webRequest` | Partial / **critical** | Observational hooks work. **Do not use blocking hooks.** `webRequestBlocking` causes bottlenecks or failures because WebKit processes requests via `NSURLSession`. Prefer `declarativeNetRequest`. |

---

## 4. Engineering guardrails and optimization patterns

When producing or correcting code for Orion iOS, apply these baselines.

### Stateless background architecture

Background contexts can be killed within 10–30 seconds after focus shifts. Use a stateless pattern:

**Bad practice — in-memory cache lost on suspension:**

```javascript
let cachedUserData = null;

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'GET_DATA') {
    sendResponse(cachedUserData);
  }
});
```

**Good practice — recover from storage:**

```javascript
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'GET_DATA') {
    chrome.storage.local.get(['cachedUserData'], (result) => {
      sendResponse(result.cachedUserData || null);
    });
    return true; // keep the message channel open for async response
  }
});
```

### Platform detection

Branch between desktop and Orion when needed (this extension also uses broader mobile detection in `content/platform.js`):

```javascript
const isOrionPlatform =
  typeof Orion !== 'undefined' || navigator.userAgent.includes('Orion');

if (isOrionPlatform) {
  // mobile-safe, non-blocking async strategies
}
```

### Responsive CSS and safe-area insets

Mobile popups must respect hardware insets (Dynamic Island, home indicator):

```css
body {
  width: 100%;
  max-width: 480px;
  min-width: 320px;
  box-sizing: border-box;
  margin: 0;
  padding-top: env(safe-area-inset-top, 10px);
  padding-bottom: env(safe-area-inset-bottom, 10px);
  padding-left: env(safe-area-inset-left, 10px);
  padding-right: env(safe-area-inset-right, 10px);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}
```

---

## 5. Extension resource loading (Bestiary Arena Mod Loader)

These rules apply to this extension and other WebKit-based mobile WebExtensions. Implementation lives in [`content/extension-url.js`](../content/extension-url.js).

### URL encoding (critical)

- Bundled mod paths contain spaces in **logical IDs** (e.g. `Official Mods/Turbo Mode.js`).
- On disk, folders use underscores (`Official_Mods/`) and **filenames with spaces use underscores** (`Turbo_Mode.js`). Loaders map logical → filesystem before `runtime.getURL()`.
- Pass **unencoded** logical paths **to** `runtime.getURL()` only after mapping to the filesystem path (no spaces in the path passed to `getURL` on iOS).
- **Encode each path segment** in the resulting URL **before** `fetch()` or `script.src` when the URL still contains special characters (WebKit rejects unencoded spaces with `Load failed`).
- Use the URL API for normalization; do not hardcode `orion-extension://` or `safari-web-extension://` prefixes.

### web_accessible_resources (critical)

- The manifest wildcard `mods/*` matches **only files directly in `mods/`**, not nested folders (same as upstream’s flat `mods/Bestiary_Automator.js` layout).
- On disk, bundled mods live in `Official_Mods/`, `Super_Mods/`, and `OT_Mods/` (underscores). The popup/registry use logical names with spaces (`Official Mods/`). Manifest entries must use the **filesystem** folder names, e.g. `mods/Official_Mods/*`.
- Loaders must map logical mod IDs to filesystem paths before `runtime.getURL()` / fetch; do not rename logical IDs in storage.

### Page context vs content script

- Scripts injected via `<script src>` run in **page context** and do not have `chrome.*` API access.
- Use content-script bridges (`runtime.sendMessage`, `postMessage`) or `postMessage` `modBaseUrl` with encoded path joining for page-side fetches.

### Script injection

- Do not use `type="module"` for bundled `.mjs` files unless they use `import`/`export`.
- `ba-sandbox-utils.mjs` and `mod-coordination.mjs` are IIFEs; load as `text/javascript` on all platforms.

### `//# sourceURL` on eval'd code must be an absolute same-origin URL (critical)

- Mods run through `new Function(...)` in [`content/local-mods.js`](../content/local-mods.js) with a `//# sourceURL=` trailer so DevTools and the Error Log show `<Mod_Name>.js:123` instead of `VM123:456`.
- **WebKit uses `sourceURL` as the script's real resource URL** and derives that script's origin (and the base for its `fetch()` calls) from it. V8 (Chrome) and SpiderMonkey (Firefox) treat it as a DevTools label only.
- A scheme-less value (`bestiary-mod/<Mod_Name>.js`) put every mod in an **opaque origin** on Orion. Result: every cross-origin `fetch()` from mod code — all the Firebase sync calls (Guilds, Quests, Equipment, Mod Settings highscore, VIP List, …) — failed with `TypeError: Load failed`, while same-origin game/tRPC traffic kept working. Regression introduced with the `VM123` → `Mod_Name.js` change; fixed by anchoring the trailer to `window.location.origin` (`https://bestiaryarena.com/bestiary-mod/<Mod_Name>.js`).
- **AI audit:** flag any `//# sourceURL=`, `//@ sourceURL=`, or `eval`/`new Function` label that is not an absolute `http(s)://` URL on the page origin. Also flag whitespace in the label (the directive silently stops at the first space).

### Loader fallbacks

- On mobile, the **content script** fetches bundled mod text first (via the injector bridge), then page fetch, then background `getModContent`. See [Orion iOS Compatibility](mobile.md#loader-fallbacks).
- Both page and background fetch require encoded extension URLs on WebKit; failures in one often indicate the same encoding issue in the other.

### Page refresh / re-delivery (critical)

Symptom: mods fail once; a normal tab refresh does nothing useful; only force-quitting Orion restores loading.

Two separate behaviors interact:

1. **Relaxed loader skips auto-refresh** — On mobile, `handleModLoadFailure` shows the error toast but does **not** call `location.reload()` (avoids refresh loops when hydration/game-state warnings are non-fatal). Desktop still retries up to 3 times. See [`content/local-mods.js`](../content/local-mods.js) and [Loader Internals](mod_development_guide.md#loader-internals).

2. **Same-tab reload must clear background delivery state** — Background keeps an in-memory `registeredTabs` Set so `loadScripts` / `registerLocalMods` run once per page load. Tab IDs survive reload. If the Set is not cleared on navigation / `contentScriptReady`, delivery is skipped until the extension process restarts (matches “only a full browser restart works”). Implementation: `clearTabModDelivery()` in [`background.js`](../background.js) on `contentScriptReady`, `tabs.onUpdated` `loading`, and `tabs.onRemoved`.

**AI audit:** Flag any “deliver once per tab” guard that is not reset on same-URL reload. Prefer clearing on content-script ready rather than relying on browser process death.

### Diagnostics

- Script `onerror` `Event` objects serialize as `{"isTrusted":true}`; log the script URL instead.
- Extension URL prefixes vary by browser; use `new URL(url)` rather than string prefix checks.
- Use the popup **Debug → Error Log** when DevTools is unavailable on device.
- If refresh still fails after a load error, check Error Log for bridge/`getModContent` failures and confirm the extension was updated so `registeredTabs` clears on reload.
