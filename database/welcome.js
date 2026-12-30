// =======================
// Welcome Mod for Bestiary Arena
// Shows a welcome page on initialization and a loading toast while mods load.
// =======================
/* global context, api, exports */

// Translation lookup with an English fallback: the loading toast is shown in the first
// (database) batch, which can run before the locale has finished loading, when
// api.i18n.t() still returns the raw key.
function wt(key, fallback, vars) {
  let text = fallback;
  try {
    const translated = api?.i18n?.t?.(key);
    if (typeof translated === 'string' && translated !== key) text = translated;
  } catch (_) {
    // Locale helper unavailable this early; keep the English fallback.
  }
  if (vars) {
    for (const [name, value] of Object.entries(vars)) text = text.split(`{${name}}`).join(String(value));
  }
  return text;
}

function isWelcomeLocaleReady() {
  try {
    return api?.i18n?.t?.('mods.welcome.loadingMods') !== 'mods.welcome.loadingMods';
  } catch (_) {
    return false;
  }
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

// =======================
// 1. Configuration
// =======================

const config = Object.assign({ showWelcome: true }, context.config);

// Game icons as [path, width, height]: whole multiples of the native size, so the pixels stay crisp.
const WELCOME_ICONS = {
  logo: ['logo.png', 66, 66],
  choose: ['icons/upgrades.png', 39, 39],
  adjust: ['icons/spellbook.png', 32, 32],
  again: ['icons/quest.png', 33, 33],
  approved: ['icons/star-tier.png', 9, 10],
  fallback: ['icons/grade.png', 27, 30]
};

// Mods shown as tiles, by popup name. The registry decides which row a mod is in (on by default or not).
const WELCOME_MOD_ICONS = {
  'Bestiary Automator': ['ITEM/23488.webp', 32, 32],
  'Board Analyzer': ['icons/match-count.png', 33, 33],
  'Highscore Improvements': ['icons/highscore.png', 33, 33],
  'Setup Manager': ['icons/equips.png', 27, 27],
  'Usage List': ['icons/creature.png', 30, 30],
  'Autoseller': ['icons/goldpile.png', 36, 36],
  'Cyclopedia': ['icons/codex.png', 32, 32],
  'Hunt Analyzer': ['icons/bag.png', 33, 33],
  'Autoscroller': ['icons/summonscroll5.png', 32, 32],
  'Raid Hunter': ['icons/raid-store.png', 36, 30],
  'Better Tasker': ['icons/taskrank.png', 30, 30],
  'Better Forge': ['misc/forge-mini.png', 33, 33],
  'Better Exaltation Chest': ['icons/exaltation-chest.png', 32, 32],
  'Better Boosted Maps': ['icons/map.png', 30, 30],
  'Better Highscores': ['icons/speed.png', 33, 33],
  'Stamina Optimizer': ['icons/stamina.png', 24, 36]
};

const WELCOME_ENABLED_KEY = 'welcome-enabled';
const LAST_SEEN_VERSION_KEY = 'ba-last-seen-version';
const MOD_LOAD_FALLBACK_DELAY = 15000;

// =======================
// 2. Global State
// =======================

let loadingToast = null;
let loadingCompleted = false;
let modsLoaded = false;
let modLoadingObserver = null;
let modLoadingFallbackTimer = null;
let currentModal = null;
const activeTimeouts = new Set();
const activeEventListeners = [];

// =======================
// 3. Lifecycle Tracking Helpers
// =======================

function trackTimeout(timeoutId) {
  activeTimeouts.add(timeoutId);
  return timeoutId;
}

function clearTrackedTimeout(timeoutId) {
  clearTimeout(timeoutId);
  activeTimeouts.delete(timeoutId);
}

function trackEventListener(element, event, handler) {
  activeEventListeners.push({ element, event, handler });
  element.addEventListener(event, handler);
}

function removeTrackedEventListener(element, event, handler) {
  const index = activeEventListeners.findIndex((l) => l.element === element && l.event === event && l.handler === handler);
  if (index === -1) return;
  activeEventListeners.splice(index, 1);
  element.removeEventListener(event, handler);
}

// =======================
// 4. Extension Messaging & Storage
// =======================

// One request/response round trip to the content script. Always resolves; on
// timeout the response is { success: false, error: 'Timeout' }.
function requestExtension(action, params = {}, timeoutMs = 5000) {
  return new Promise((resolve) => {
    const id = `welcome_${action}_${Date.now()}_${Math.random()}`;
    let timer = null;
    const finish = (response) => {
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      resolve(response);
    };
    const onMessage = (event) => {
      const data = event.data;
      if (data?.from === 'BESTIARY_EXTENSION' && data.id === id) finish(data.response);
    };
    window.addEventListener('message', onMessage);
    timer = setTimeout(() => finish({ success: false, error: 'Timeout' }), timeoutMs);
    window.postMessage({ from: 'BESTIARY_CLIENT', id, message: { ...params, action } }, '*');
  });
}

async function getExtensionVersion() {
  try {
    const response = await requestExtension('getVersion');
    return response?.success && response.version ? response.version : 'unknown';
  } catch (error) {
    console.warn('[Welcome] Could not get extension version:', error);
    return 'unknown';
  }
}

// Popup names of the mods a new user has switched on (hidden and database mods are not listed in the popup).
function getDefaultModNames() {
  const { DEFAULT_ENABLED_MODS, HIDDEN_MODS } = window.BestiaryModRegistry;
  return DEFAULT_ENABLED_MODS
    .map((path) => path.split('/').pop())
    .filter((file) => !HIDDEN_MODS.includes(file))
    .map((file) => file.replace('.js', '').replace(/_/g, ' '));
}

async function getStoredValue(key) {
  if (window.browserAPI?.storage?.local) {
    try {
      const data = await new Promise((resolve) => window.browserAPI.storage.local.get([key], resolve));
      return data[key];
    } catch (error) {
      console.warn(`[Welcome] Extension storage read failed for ${key}, falling back to localStorage:`, error);
    }
  }
  try {
    return localStorage.getItem(key) ?? undefined;
  } catch (error) {
    console.warn(`[Welcome] localStorage read failed for ${key}:`, error);
    return undefined;
  }
}

async function setStoredValue(key, value) {
  if (window.browserAPI?.storage?.local) {
    try {
      await new Promise((resolve) => window.browserAPI.storage.local.set({ [key]: value }, resolve));
      return;
    } catch (error) {
      console.warn(`[Welcome] Extension storage write failed for ${key}, falling back to localStorage:`, error);
    }
  }
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    console.warn(`[Welcome] localStorage write failed for ${key}:`, error);
  }
}

// Default to showing the welcome page when the preference is unset or unreadable.
async function shouldShowWelcome() {
  try {
    return (await getStoredValue(WELCOME_ENABLED_KEY)) !== 'false';
  } catch (error) {
    console.warn('Could not check welcome preference:', error);
    return true;
  }
}

// Mod Settings > Interface > Extras reads and writes the same key to show the page again.
function markWelcomeSeen() {
  return setStoredValue(WELCOME_ENABLED_KEY, 'false');
}

// Unlike the update toast, a refused popup must not send a new user to the store page.
async function openPopupToChooseMods() {
  const response = await requestExtension('openExtensionPopup', { storeFallback: false });
  if (response?.success && response.opened === 'popup') return;
  console.warn('[Welcome] Could not open the extension popup:', response?.error || response?.opened);
  createToast({
    message: escapeHtml(wt('mods.welcome.openPopupHint', 'Click the extension icon in your browser to choose mods.')),
    type: 'info',
    duration: 8000
  });
}

// Shows an "Updated to vX.Y.Z" toast when the running version differs from the last
// recorded one, then records it. A fresh install has none recorded: no toast.
async function checkForVersionUpdate(currentVersion) {
  if (!currentVersion || currentVersion === 'unknown') return;
  try {
    const lastSeenVersion = await getStoredValue(LAST_SEEN_VERSION_KEY);
    if (lastSeenVersion === currentVersion) return;

    if (lastSeenVersion) {
      createToast({
        message: `<span style="color:#ffd166;">${wt('mods.welcome.updatedWord', 'Updated')}</span> ${escapeHtml(wt('mods.welcome.updatedToVersion', 'to v{version}!', { version: currentVersion }))}`,
        type: 'success',
        duration: 6000
      });
    }
    await setStoredValue(LAST_SEEN_VERSION_KEY, currentVersion);
  } catch (error) {
    console.warn('[Welcome] Could not check for version update:', error);
  }
}

// =======================
// 5. Modal Conflict Helpers
// =======================

// The game marks open modals with a scroll lock and/or pointer-events:none on <body>.
function bodyHasModals(body) {
  return body.getAttribute('data-scroll-locked') === '1' || body.style.pointerEvents === 'none';
}

// Returns true when another modal is still open after one ESC press.
async function tryCloseModalsAndCheck() {
  try {
    const body = document.body;
    if (!body || !bodyHasModals(body)) return false;

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, which: 27, bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 100));
    return bodyHasModals(body);
  } catch (error) {
    console.warn('[Welcome] Error trying to close modals:', error);
    return false; // Allow the welcome modal if we cannot tell
  }
}

// =======================
// 6. Mod Loading Lifecycle
// =======================

function isGameStateReadyForMods() {
  try {
    const state = globalThis.state;
    if (!state?.player?.getSnapshot || !state?.board?.getSnapshot) return false;
    return !!(state.board.getSnapshot()?.context && state.player.getSnapshot()?.context);
  } catch {
    return false;
  }
}

function hasReactHydrationErrorForWelcome() {
  return !!(window.__BA_REACT_HYDRATION_ERROR__ || window.localModsAPI?.hasReactHydrationError?.());
}

function clearModLoadingFallbackTimer() {
  if (modLoadingFallbackTimer) {
    clearTrackedTimeout(modLoadingFallbackTimer);
    modLoadingFallbackTimer = null;
  }
}

function scheduleModLoadingFallbackTimer() {
  clearModLoadingFallbackTimer();
  modLoadingFallbackTimer = trackTimeout(setTimeout(() => {
    modLoadingFallbackTimer = null;
    if (loadingCompleted) return;

    if (window.localModsAPI?.isBatchExecuting?.()) {
      scheduleModLoadingFallbackTimer();
      return;
    }

    if (window.localModsAPI?.wasCompletionSignalSent?.()) {
      console.log('[Welcome] Completion signal sent but message missed — recovering');
      handleModLoadingFinished(window.localModsAPI.getLastLoadErrors?.() || []);
      return;
    }

    console.log('[Welcome] Mod loading completion timeout — treating as load failure');
    handleModLoadingFinished([{ mod: 'loader', error: 'Loading timed out' }]);
  }, MOD_LOAD_FALLBACK_DELAY));
}

// Extra failures the loader's own error list cannot know about. In relaxed-loader
// mode they are only warnings.
function collectCompletionErrors(errors, strictCompletion) {
  const resolved = Array.isArray(errors) ? [...errors] : [];
  if (resolved.length > 0) return resolved;

  const problems = [];
  if (!isGameStateReadyForMods()) {
    const hasGameMods = window.localMods?.some((mod) => mod.enabled && !mod.name.startsWith('database/'));
    if (hasGameMods) problems.push({ mod: 'loader', error: 'Game state not ready (board/player unavailable)' });
  }
  if (hasReactHydrationErrorForWelcome()) {
    problems.push({ mod: 'loader', error: 'React hydration error detected (#418/#423)' });
  }

  if (!strictCompletion && problems.length) {
    console.warn('[Welcome] Relaxed loader: non-fatal completion issues:', problems.map((p) => p.error).join('; '));
    return [];
  }
  return problems;
}

async function handleModLoadingFinished(errors = []) {
  if (loadingCompleted) return; // Duplicate signal (message + fallback timer)

  loadingCompleted = true;
  clearModLoadingFallbackTimer();
  modLoadingObserver?.disconnect();
  modLoadingObserver = null;

  const strictCompletion = window.BestiaryPlatform?.useStrictLoaderCompletion?.() ?? true;
  const resolvedErrors = collectCompletionErrors(errors, strictCompletion);

  loadingToast?.remove?.();
  loadingToast = null;

  if (resolvedErrors.length > 0) {
    modsLoaded = false;
    console.log('[Welcome] Mod loading had errors:', resolvedErrors.map((e) => e.mod || 'unknown').join(', '));
    // Errors the loader reported itself were already handled by the loader.
    if (!(Array.isArray(errors) && errors.length > 0)) {
      window.BestiaryLoaderFailure?.handle(resolvedErrors);
    }
    return;
  }

  modsLoaded = true;
  window.BestiaryLoaderFailure?.resetRetryCount();
  window.__BA_RESET_CRASH_RECOVERY_RETRY__?.();

  try {
    createToast({
      message: `<span class="text-monster">${wt('mods.welcome.modsWord', 'Mods')}</span> ${wt('mods.welcome.loadedSuccessfully', 'loaded successfully!')}`,
      type: 'success',
      duration: 5000
    });
    getExtensionVersion().then(checkForVersionUpdate);
  } catch (error) {
    console.error('[Welcome] Error creating completion toast:', error);
  }
  handleCompletionModalClose();
}

// =======================
// 7. Modal Content
// =======================

function welcomeIcon([path, width, height]) {
  return `<img src="https://bestiaryarena.com/assets/${path}" alt="" class="pixelated" style="width:${width}px;height:${height}px;flex-shrink:0;">`;
}

function welcomeModRow(title, names) {
  const tiles = names.map((name) => `
      <button type="button" class="focus-style-visible frame-1 surface-regular" data-welcome-mod="${escapeHtml(name)}" aria-label="${escapeHtml(name)}"
        style="display:flex;align-items:center;justify-content:center;height:48px;padding:0;cursor:pointer;">
        ${welcomeIcon(WELCOME_MOD_ICONS[name] || WELCOME_ICONS.fallback)}
      </button>`).join('');
  return `
    <p class="text-whiteBrightest" style="margin:0;">${escapeHtml(title)}</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(44px,1fr));gap:6px;">${tiles}</div>`;
}

// Hover, keyboard focus or a tap on a tile shows what the mod does, in a fixed spot so it also works on phones.
function bindWelcomeModTiles(content) {
  const detail = content.querySelector('[data-welcome-detail]');
  let active = null;
  const showDetail = (event) => {
    const tile = event.target.closest('[data-welcome-mod]');
    if (!tile || tile === active) return;
    active?.classList.replace('frame-pressed-1', 'frame-1');
    tile.classList.replace('frame-1', 'frame-pressed-1');
    active = tile;
    const name = tile.dataset.welcomeMod;
    const label = document.createElement('span');
    label.className = 'text-whiteBrightest';
    label.textContent = name;
    detail.replaceChildren(label, document.createElement('br'), wt(`popup.modDescriptions.${name}`, ''));
  };
  ['mouseover', 'focusin', 'click'].forEach((type) => content.addEventListener(type, showDetail));
}

function getWelcomeGreeting() {
  const name = globalThis.state?.player?.getSnapshot?.()?.context?.name;
  return name
    ? wt('mods.welcome.greetingName', 'Welcome, {name}!', { name })
    : wt('mods.welcome.greeting', 'Welcome!');
}

// Shows the player's own character. The slot stays empty while it loads, so nothing is swapped in view; the logo
// is only for when it cannot be shown.
async function showWelcomeCharacter(slot) {
  const name = globalThis.state?.player?.getSnapshot?.()?.context?.name;
  const look = name ? await window.BAPlayerSprite.loadLook(name) : null;
  const showLogo = () => { slot.innerHTML = welcomeIcon(WELCOME_ICONS.logo); };
  if (!look) return showLogo();
  const { sprite, img } = window.BAPlayerSprite.create();
  // Characters stand in the lower right of their 64px frame; a mount moves them a little to the left.
  const centerX = look.mountId ? 40 : 47;
  sprite.style.cssText = `--zoomFactor:2;position:absolute;bottom:0;left:calc(50% - ${centerX * 2}px);`;
  img.addEventListener('load', () => slot.replaceChildren(sprite), { once: true });
  img.addEventListener('error', () => {
    console.warn('[Welcome] Could not load the character sprite:', img.src);
    showLogo();
  }, { once: true });
  const state = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'idle' : 'moving';
  window.BAPlayerSprite.setPose(sprite, window.BAPlayerSprite.sheets(look)[state], state, 'south', 600);
}

// Game classes only: the modal shell sizes itself to this content.
function buildWelcomeModalContent(version) {
  const steps = [
    [WELCOME_ICONS.choose, wt('mods.welcome.stepChooseLabel', 'Choose your mods'), wt('mods.welcome.stepChooseText', 'Click the extension icon in your browser and switch on what you like.')],
    [WELCOME_ICONS.adjust, wt('mods.welcome.stepAdjustLabel', 'Make them yours'), wt('mods.welcome.stepAdjustText', 'Open Mod Settings in the game to change how things look and work.')],
    [WELCOME_ICONS.again, wt('mods.welcome.stepAgainLabel', 'Come back anytime'), wt('mods.welcome.stepAgainText', 'Find this page again in Mod Settings > Interface > Extras.')]
  ]
    .map(([icon, label, text]) => `
      <li class="frame-pressed-1 surface-dark" style="flex:1 1 120px;min-width:0;display:flex;flex-direction:column;align-items:center;gap:8px;padding:12px 10px;text-align:center;">
        <div style="display:flex;align-items:center;height:40px;">${welcomeIcon(icon)}</div>
        <p class="pixel-font-16 text-whiteBrightest" style="margin:0;">${escapeHtml(label)}</p>
        <p style="margin:0;">${escapeHtml(text)}</p>
      </li>`)
    .join('');

  const tagline = wt('mods.welcome.tagline', 'Thanks for installing SuperMod Loader. Less clicking, more hunting!');
  const defaultMods = getDefaultModNames();
  const moreMods = Object.keys(WELCOME_MOD_ICONS).filter((name) => !defaultMods.includes(name));
  const approved = wt('mods.welcome.approved', 'Approved by Xandjiji, the developer of Bestiary Arena');
  const versionText = version !== 'unknown' ? `<span>v${escapeHtml(version)}</span>` : '';

  const content = document.createElement('div');
  content.className = 'pixel-font-14 text-whiteRegular ba-scroll-native';
  // The max-height leaves room for the modal's title and buttons on short screens. The bottom padding holds the
  // pixel font's descent, which would otherwise cause a scrollbar.
  content.style.cssText = 'display:flex;flex-direction:column;gap:12px;padding-bottom:4px;max-height:calc(100vh - 140px);overflow-y:auto;';
  content.innerHTML = `
    <div style="display:flex;flex-direction:column;align-items:center;gap:8px;padding:6px 0;text-align:center;flex-shrink:0;">
      <div data-welcome-character style="position:relative;width:128px;height:104px;display:flex;align-items:center;justify-content:center;"></div>
      <p class="pixel-font-16 text-whiteBrightest" style="margin:0;">${escapeHtml(getWelcomeGreeting())}</p>
      <p style="margin:0;">${escapeHtml(tagline)}</p>
    </div>
    <div class="frame-pressed-1 surface-dark" style="display:flex;flex-direction:column;gap:8px;padding:10px 12px;flex-shrink:0;">
      ${welcomeModRow(wt('mods.welcome.modsOn', 'On by default'), defaultMods)}
      ${welcomeModRow(wt('mods.welcome.modsMore', 'More to try'), moreMods)}
      <p data-welcome-detail aria-live="polite" style="margin:0;min-height:44px;">${escapeHtml(wt('mods.welcome.modsHint', 'Hover or tap a mod to see what it does.'))}</p>
    </div>
    <ol style="list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:6px;flex-shrink:0;">${steps}</ol>
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 12px;flex-shrink:0;">
      <span style="display:flex;align-items:center;gap:6px;">${welcomeIcon(WELCOME_ICONS.approved)}${escapeHtml(approved)}</span>
      ${versionText}
    </div>`;
  bindWelcomeModTiles(content);
  showWelcomeCharacter(content.querySelector('[data-welcome-character]'))
    .catch((error) => console.warn('[Welcome] Could not show the character:', error));
  return content;
}

// =======================
// 8. Toasts
// =======================

// Toasts go through the shared stack (content/ba-shared.js). `message` is trusted HTML built here;
// duration 0 = keep until removed. Returns { remove, setMessage(html) }.
const getWelcomeToastMod = () => wt('mods.welcome.modName', 'SuperMod Loader');

function htmlToNode(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
}

function createToast({ message, type = 'info', duration = 3000 }) {
  const handle = window.BAToast?.show({ mod: getWelcomeToastMod(), message: htmlToNode(message), type, duration });
  return {
    remove: () => handle?.remove(),
    setMessage: (html) => handle?.update(htmlToNode(html))
  };
}

function showLoadingToast() {
  try {
    const buildLoadingMessage = () => `<span class="text-monster">${wt('mods.welcome.loadingMods', 'Loading mods')}</span>...`;
    loadingToast = createToast({
      message: buildLoadingMessage(),
      type: 'loading',
      duration: 0
    });

    // Shown before the locale is guaranteed to be loaded: relabel once it arrives.
    if (!isWelcomeLocaleReady()) {
      const relabelLoadingToast = () => {
        removeTrackedEventListener(document, 'bestiary-translations-loaded', relabelLoadingToast);
        loadingToast?.setMessage?.(buildLoadingMessage());
      };
      trackEventListener(document, 'bestiary-translations-loaded', relabelLoadingToast);
    }
  } catch (error) {
    console.error('[Welcome] Error creating loading toast:', error);
  }
}

function hideLoadingToast() {
  loadingToast?.remove?.();
  loadingToast = null;

  // Loading finished but the toast was closed: show the welcome modal as fallback.
  if (loadingCompleted) trackTimeout(setTimeout(handleCompletionModalClose, 100));
}

// =======================
// 9. Welcome Modal
// =======================

async function handleCompletionModalClose() {
  if (config.showWelcome && await shouldShowWelcome()) showWelcomeModal();
}

async function showWelcomeModal() {
  if (await tryCloseModalsAndCheck()) {
    console.log('[Welcome] Not showing welcome modal - another modal is still open after ESC');
    return;
  }

  if (!api?.ui?.components) {
    console.error('[Welcome] API not available');
    return;
  }

  try {
    const content = buildWelcomeModalContent(await getExtensionVersion());

    const modal = api.ui.components.createModal({
      title: wt('mods.welcome.modalTitle', 'SuperMod Loader'),
      // Eight 48px mod tiles per row; with a scrollbar they shrink a little instead of wrapping.
      width: 'min(484px, calc(100vw - 32px))',
      content,
      onClose: () => { currentModal = null; },
      buttons: [
        {
          text: wt('mods.welcome.chooseMods', 'Choose mods'),
          surface: 'blue',
          onClick: () => {
            markWelcomeSeen();
            openPopupToChooseMods();
          }
        },
        { text: wt('mods.welcome.gotIt', 'Got It!'), surface: 'green', onClick: () => markWelcomeSeen() }
      ]
    });

    currentModal = modal;
  } catch (error) {
    console.error('[Welcome] Error creating welcome modal:', error);
  }
}

// =======================
// 10. Initialization
// =======================

function setupModLoadingObserver() {
  const messageHandler = (event) => {
    if (event.source !== window || event.data?.from !== 'LOCAL_MODS_LOADER') return;

    if (event.data.action === 'modBatchExecutionStarted') {
      scheduleModLoadingFallbackTimer();
    } else if (event.data.action === 'allModsLoaded') {
      handleModLoadingFinished(event.data.errors || []);
    }
  };

  trackEventListener(window, 'message', messageHandler);
  modLoadingObserver = {
    disconnect: () => removeTrackedEventListener(window, 'message', messageHandler)
  };

  if (window.localModsAPI?.isBatchExecuting?.()) scheduleModLoadingFallbackTimer();
}

// The mod loading listener and loading toast need no game API, so start immediately.
setupModLoadingObserver();
showLoadingToast();

// =======================
// 11. Cleanup & Exports
// =======================

function cleanup() {
  activeTimeouts.forEach((timeoutId) => clearTimeout(timeoutId));
  activeTimeouts.clear();
  modLoadingFallbackTimer = null;

  activeEventListeners.splice(0).forEach(({ element, event, handler }) => element.removeEventListener(event, handler));
  modLoadingObserver = null;

  if (currentModal && typeof currentModal.close === 'function') currentModal.close();
  currentModal = null;

  loadingToast?.remove?.();
  loadingToast = null;

  window.BAToast?.clearMod(getWelcomeToastMod());

  loadingCompleted = false;
  modsLoaded = false;
}

exports = {
  showWelcome: showWelcomeModal,
  markWelcomeSeen,
  shouldShowWelcome,
  showLoading: showLoadingToast,
  hideLoading: hideLoadingToast,
  updateLoadingToComplete: handleModLoadingFinished,
  isModsLoaded: () => modsLoaded,
  updateConfig: (newConfig) => {
    Object.assign(config, newConfig);
  },
  cleanup
};
