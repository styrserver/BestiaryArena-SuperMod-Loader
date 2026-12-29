// Better Codex Mod for Bestiary Arena
(function () {
  if (window.__betterCodexLoaded) return;
  window.__betterCodexLoaded = true;

  const MOD_NAME = 'Better Codex';
  const TITLE = 'Better Codex';
  const TITLE_COLOR = '#32cd32';
  const SEARCH_ID = 'codex-search';
  const LOOKUP_RETRIES = 3;
  const LOOKUP_DELAY = 1000;
  // Card key -> { card, name, seen: holder ids already announced }.
  const TRACKED_KEY = 'better-codex-tracked';
  const TRACK_INTERVAL = 5 * 60 * 1000;
  // After an auto-accept, the next offer check comes this soon, to work through waiting offers.
  const FOLLOW_UP_MS = 15 * 1000;
  // Opening the Codex or the Trades window checks offers at once, at most this often.
  const OPEN_CHECK_GAP = 10 * 1000;
  // Least time between two tracked-card requests, to leave room in the request limit all mods share.
  const TRACK_GAP = 1000;
  const RATE_LIMIT_RETRY = 60 * 1000;
  // The first check runs as soon as the game has loaded your data, waiting at most this many seconds.
  const LOAD_WAIT_SECONDS = 60;
  // The only verdicts that may decline an offer: a rule it definitely breaks. Any other offer with a
  // foil on either side is left for you to decide, and so is anything that could not be read.
  const DECLINE_REASONS = new Set(['foilForPlain', 'uneven', 'notOwned', 'lastCopy', 'alreadyOwned', 'lowerRarity']);
  // Ids of the trades auto-accept made, for the "Auto" tag in History. Only the newest are kept.
  const AUTO_TRADES_KEY = 'better-codex-auto-trades';
  const AUTO_TRADES_KEPT = 200;
  // Trade id -> time. The game dates only the newest 20 trades, so their dates are saved while it still does.
  const TRADE_DATES_KEY = 'better-codex-trade-dates';
  const TRADE_DATES_KEPT = 2000;
  // '1' or '0': how "Only missing cards" was last left in the game's trade window.
  const ONLY_MISSING_KEY = 'better-codex-only-missing';
  // How long a trade toast stays on screen.
  const TOAST_MS = 10000;
  const AUTO_KEY = 'better-codex-auto-accept';
  // Off until the player says otherwise and confirms it.
  const AUTO_DEFAULTS = {
    accept: false, decline: false, missingOnly: true, sameRarity: true,
    // Per-player rule, { name, mode }: 'ignore' (left to you), 'decline' or 'accept' (anything without a foil).
    players: [],
    // What players not on the list get: 'rules' (the rules above), 'ignore' or 'decline'.
    others: 'rules'
  };
  // These outfits' sheets live in the game's override folder.
  const OVERRIDE_OUTFITS = new Set([145, 149, 1210, 1211]);
  // The footer button that opens the game's own Trades window (only on your own Codex).
  const TRADES_BUTTON = '.justify-end button[aria-haspopup="dialog"]:has(svg.lucide-handshake)';

  const t = (key) => api?.i18n?.t(`mods.betterCodex.${key}`) || key;

  let titleNode = null;
  let originalTitle = '';
  let opening = false;
  let disposed = false;
  // Lower-cased search text -> { player (null when there is none), at }.
  const players = new Map();
  // How long a looked-up player is kept. Checked when a search is shown anew, never under your eyes.
  const PLAYER_TTL = 5 * 60 * 1000;
  // The search text whose player is on screen.
  let shownKey = '';
  // Offer id:revision the game refused to accept: skipped, so it cannot hold back the ones after it.
  const failedAccepts = new Set();
  // The tracked cards as stored, until this or another tab writes them.
  let trackedCache = null;
  // Held while offers are handled, so two game tabs never accept at the same time.
  const OFFERS_LOCK = 'better-codex-offers';
  let lookupQuery = '';
  // The name whose lookup has not answered yet.
  let pendingLookup = '';
  let lookupTimer = null;
  let resultNodes = [];
  let hiddenNodes = [];
  // The Extras under the game's cards: { view, viewport, observer, key }, or null while they are not shown.
  let extrasTail = null;
  // Whether the list is scrolled down to the Extras, and to which of their categories.
  let extrasOpen = false;
  let extrasCategory = '';
  // Where a click on Extras or one of its categories scrolled to: { top, category }. The last ones cannot
  // reach the top of the list, so the position alone would name another category.
  let extrasJump = null;
  // The Extras card whose preview is shown: { button, column, holder, nativeKey }.
  let extraPick = null;
  // The hidden cards, read once per opened Codex, as the sidebar counter needs them on every change.
  let hiddenCache = null;
  // { totals, normal, groups, exclusive } of the catalog.
  let totalsCache = null;
  // { context, resolve }: the game's progress resolver for that player state.
  let progressCache = null;
  // { context, flags }: which hidden cards that player state owns.
  let ownedCache = null;
  // The game's records card under an Extras map preview, unmounted when it goes.
  let recordsView = null;
  // The game dialog showing an Extras card where there is no preview column.
  let previewDialog = null;
  let drawObserver = null;
  let catalogRows = null;
  // 'category:id' of every card the game allows in a trade.
  let tradableCards = null;
  let gameLookups = null;
  // When an incomplete set of lookups is read again; 0 once it is complete.
  let lookupsRetryAt = 0;
  const LOOKUPS_RETRY = 60 * 1000;
  let webpackRequire = null;
  // Marker -> the game module holding it.
  const gameModules = new Map();
  // Category -> the words of the game's card preview, read from its code.
  const wordCache = new Map();
  // Last selected card, kept for when the virtual list scrolls it out of the DOM.
  let selected = null;
  // Card key -> { at, request } for the players holding spares of it.
  const spares = new Map();
  let sparesNode = null;
  let sparesTimer = null;
  let trackTimer = null;
  let followTimer = null;
  let codexWasOpen = false;
  let tradesWasOpen = false;
  let lastOpenCheck = 0;
  // Newest finished trade a blocked auto-accept has already asked the game to apply.
  let blockedByTrade = null;
  let checkingTracked = false;
  let lastTrackedRequest = 0;
  let rateLimitedDelay = 0;
  let checkingOffers = false;
  let autoNodes = [];
  // Disconnects the player list's scrollbar observer.
  let stopScroll = null;
  // Offer id:revision already announced.
  const announced = new Set();
  let offerToast = null;
  // Finished trades, newest first, and whose they are. The game's History tab only gets the newest 20.
  let historyTrades = [];
  let historyOwner = '';
  let historyLoading = false;
  // False while historyTrades only has the newest 20 of the game's own answer.
  let historyComplete = false;
  // The lastTradeId the trades were last asked for, so a failed load is not repeated on every DOM change.
  let historyAskedFor = null;
  // The lastTradeId the trade dates were last fetched for.
  let datesAskedFor = null;
  let historyView = null;
  // The last partner search: { running, failed, checked, version, entries: [{ player }], at, owner } and what
  // it still has to go through: { queue, candidates, tried }. `all` when every missing card is looked up first.
  let partners = null;
  // What it shows in place of the game's cards: null, 'list', or the player whose cards are viewed.
  let partnersView = null;
  // The game's three-column grid while the partner list has narrowed its preview column.
  let partnersGrid = null;

  // Matched by the search box id, not the title text, so it works in every game language.
  function applyTitle(dialog) {
    const heading = dialog.querySelector('h2.widget-top-text p');
    if (!heading) return;
    // Only the leading text node changes: the heading also holds React's own counter <span>.
    const node = heading.firstChild;
    if (node?.nodeType === Node.TEXT_NODE && node.nodeValue !== TITLE) {
      titleNode = node;
      originalTitle = node.nodeValue;
      node.nodeValue = TITLE;
    }
    const counter = heading.querySelector(':scope > span:not([data-better-codex-progress])');
    heading.style.color = TITLE_COLOR;
    if (!counter) return;
    // The counter keeps its own grey class.
    counter.style.fontStyle = 'italic';
    addProgress(heading, counter);
  }

  // "98%, 11 to go" after the game's counter, worked out from its "(owned/total)".
  function addProgress(heading, counter) {
    const [, owned, total] = counter.textContent.match(/(\d+)\/(\d+)/)?.map(Number) || [];
    if (!total) return;
    const left = Math.max(0, total - owned);
    const text = left
      ? ` · ${t('progress').replace('{percent}', Math.floor((owned / total) * 100)).replace('{count}', left)}`
      : ` · ${t('complete')}`;
    let progress = heading.querySelector(':scope > [data-better-codex-progress]');
    if (!progress) {
      progress = document.createElement('span');
      progress.setAttribute('data-better-codex-progress', '');
      progress.className = 'text-whiteDark';
      progress.style.fontStyle = 'italic';
      heading.appendChild(progress);
    }
    // Written only on change, as writing it is itself a DOM mutation.
    if (progress.textContent !== text) progress.textContent = text;
  }

  function restoreTitle() {
    if (!titleNode?.isConnected) return;
    const heading = titleNode.parentElement;
    titleNode.nodeValue = originalTitle;
    heading.querySelector(':scope > [data-better-codex-progress]')?.remove();
    heading.style.removeProperty('color');
    [...heading.children].forEach((element) => element.style.removeProperty('font-style'));
  }

  // =======================
  // Trade with a player by name
  // =======================

  function toast(key, name) {
    window.BAToast?.show({ mod: MOD_NAME, type: 'warning', message: t(key).replace('{name}', name) });
  }

  // Resolves with the first truthy find() result, or null after 10s / on cleanup.
  function waitFor(find) {
    return new Promise((resolve) => {
      let tries = 100;
      const poll = () => {
        if (disposed) return resolve(null);
        const found = find();
        if (found || --tries <= 0) return resolve(found || null);
        setTimeout(poll, 100);
      };
      setTimeout(poll, 100);
    });
  }

  // Returns the player's profile page data, or null if there is no such player. The page data
  // request is used because the profilePageData API carries no codexData (their cards).
  // Names the server said do not exist, so typing them again does not send another request. The
  // browser prints every 404 itself, and no script can hide that line.
  const unknownNames = new Map();
  const UNKNOWN_NAME_MS = 5 * 60 * 1000;

  function httpError(what, response) {
    const error = new Error(`${what} HTTP ${response.status}`);
    error.status = response.status;
    error.retryAfterMs = (Number(response.headers.get('retry-after')) || 0) * 1000;
    return error;
  }

  // One call to the game's API, a read unless `write`. Resolves with the response, or throws an httpError.
  async function trpc(procedure, input, write = false) {
    const body = JSON.stringify({ 0: { json: input } });
    const headers = { 'content-type': 'application/json', 'x-game-version': String(globalThis.state?.GAME_VERSION ?? '1') };
    const url = `/api/trpc/${procedure}?batch=1`;
    const response = await (write ? fetch(url, { method: 'POST', headers, body }) : fetch(`${url}&input=${encodeURIComponent(body)}`, { headers }));
    if (!response.ok) throw httpError(procedure, response);
    return response;
  }

  async function trpcData(response) {
    return (await response.json())?.[0]?.result?.data?.json;
  }

  async function fetchPlayer(query) {
    const key = query.toLowerCase();
    if (Date.now() - (unknownNames.get(key) || 0) < UNKNOWN_NAME_MS) return null;
    const response = await fetch(`/profile/${encodeURIComponent(query)}`, { headers: { 'x-nextjs-data': '1' } });
    if (response.status === 404) {
      console.log('[Better Codex] No player named', query);
      unknownNames.set(key, Date.now());
      return null;
    }
    if (!response.ok) throw httpError('profile data', response);
    const player = (await response.json())?.pageProps?.pageData;
    if (!player?.id || !player.name) {
      console.warn('[Better Codex] Profile data for', query, 'has no player');
      return null;
    }
    const codex = player.codexData?.codex;
    console.log('[Better Codex] Found player', player.name, 'id', player.id, 'cards:',
      codex ? Object.entries(codex).map(([category, cards]) => `${category} ${Object.keys(cards).length}`).join(', ') : 'no codexData');
    if (!codex) console.warn('[Better Codex] No codexData for', player.name, '- profile fields:', Object.keys(player).join(', '));
    return player;
  }

  // The game's open-trade function is private to its Trades window, which passes it to the open tab
  // as onOpen / onTrade (next to loadingPartnerId). Read it from React's props.
  function findOpenTrade(tradesDialog) {
    for (const element of tradesDialog.querySelectorAll('[role="tabpanel"][data-state="active"] *')) {
      let fiber = element[Object.keys(element).find((key) => key.startsWith('__reactFiber$'))];
      for (; fiber; fiber = fiber.return) {
        const props = fiber.memoizedProps;
        const openTrade = props && 'loadingPartnerId' in props && (props.onOpen || props.onTrade);
        if (typeof openTrade === 'function') return openTrade;
      }
    }
    return null;
  }

  // The game's trade window takes at most this many cards a side.
  const TRADE_SIDE_MAX = 20;

  // The open trade window with this player: its props, and the React state hook that holds both sides.
  function findTradeDraft(playerName) {
    const tab = document.querySelector('[role="dialog"] [id$="-trigger-give"]');
    let fiber = tab?.[Object.keys(tab).find((key) => key.startsWith('__reactFiber$'))];
    while (fiber && typeof fiber.memoizedProps?.getInitialDraft !== 'function') fiber = fiber.return;
    if (!fiber || fiber.memoizedProps.partnerName !== playerName) return null;
    let hook = fiber.memoizedState;
    while (hook && !(Array.isArray(hook.memoizedState?.give) && Array.isArray(hook.memoizedState?.get))) hook = hook.next;
    return { props: fiber.memoizedProps, setDraft: hook?.queue?.dispatch };
  }

  // Fills both sides of the trade window that is opening. The game's opener takes only one card, so the rest is put
  // in the window's own draft. An offer already going on with them, or a side already changed, is left alone.
  async function fillTrade(player, wanted, offered) {
    const draft = await waitFor(() => findTradeDraft(player.name));
    if (disposed) return;
    if (typeof draft?.setDraft !== 'function') {
      console.warn('[Better Codex] Trade not filled: draft of the trade window not found', { window: !!draft });
      return;
    }
    const { data } = draft.props;
    if (data?.offer) {
      console.log('[Better Codex] Trade not filled: an offer with', player.name, 'is open');
      return;
    }
    // The window has both Codexes as they are now, the ones compared before can be minutes old.
    const copies = (codex, card) => codex?.[card.category]?.[card[CARD_ID_FIELDS[card.category]]] || 0;
    const side = (cards) => cards.slice(0, TRADE_SIDE_MAX).map((card) => ({ type: 'card', card, amount: 1 }));
    const get = side(wanted.filter((card) => copies(data?.partnerCodex, card) > 1));
    const give = side(offered.filter((card) => copies(data?.codex, card) > 1 && !copies(data?.partnerCodex, card)));
    console.log('[Better Codex] Filling trade with', player.name, '- get', get.length, 'of', wanted.length, '- give', give.length, 'of', offered.length);
    draft.setDraft((prev) => (prev.give.length || prev.get.length > 1 ? prev : { give, get }));
  }

  // Opens a trade with every card you need that they have a spare of, rarest first, and every card they lack that
  // you have a spare of, foils last and else most common first, so the side limit keeps your best spares.
  function openFullTrade(player) {
    const { gettable = [], missing = [] } = tradeCards(player) || {};
    const bare = ({ category, id }) => ({ category, [CARD_ID_FIELDS[category]]: Number(id) });
    const worth = ({ data }) => cardRarity(data) + (data.foil || data.metadata?.foil ? 10 : 0);
    return openTradeWith(player, [...gettable].sort((a, b) => cardRarity(b.data) - cardRarity(a.data)).map(bare),
      missing.filter((card) => card.canGive).sort((a, b) => worth(a) - worth(b)).map(bare));
  }

  // Opens the game's Trades window over the Codex and asks it for a trade with this player, so the
  // trade window and every rule about who may trade stay the game's. The cards pre-fill it.
  async function openTradeWith(player, wanted = [], offered = []) {
    if (opening) return;
    opening = true;
    try {
      const tradesButton = document.getElementById(SEARCH_ID)?.closest('[role="dialog"]')?.querySelector(TRADES_BUTTON);
      if (!tradesButton) return toast('failed', player.name);
      tradesButton.click();
      const openTrade = await waitFor(() => {
        const trades = document.getElementById(tradesButton.getAttribute('aria-controls'));
        if (!trades) return null;
        const found = findOpenTrade(trades);
        // The History tab has no trade handler: focusing the first tab switches to Offers.
        if (!found) trades.querySelector('[role="tab"]')?.focus();
        return found;
      });
      if (disposed) return;
      if (!openTrade) {
        console.warn('[Better Codex] No open-trade handler in the Trades window');
        return toast('failed', player.name);
      }
      console.log('[Better Codex] Opening trade with', player.name, { wanted, offered });
      openTrade({ id: player.id, name: player.name }, wanted[0] || null);
      // Not awaited: no window comes when they can't trade, and another trade must open meanwhile.
      if (wanted.length > 1 || offered.length) fillTrade(player, wanted, offered).catch((error) => console.warn('[Better Codex] Trade not filled:', error));
    } catch (error) {
      console.error('[Better Codex] Could not open trade:', error);
      toast('failed', player.name);
    } finally {
      opening = false;
    }
  }

  function isOwnName(name) {
    const ownName = globalThis.state?.player?.getSnapshot?.()?.context?.name;
    return !!ownName && ownName.toLowerCase() === name.toLowerCase();
  }

  // =======================
  // Player card
  // =======================

  // The game's outfit colour index (19 hues x 7 shades), as RGB multipliers.
  function outfitColor(index) {
    const hue = index % 19;
    const shade = Math.floor(index / 19);
    if (!hue) return Array(3).fill((7 - shade) / 7);
    const [saturation, value] = [[0.25, 1], [0.25, 0.75], [0.5, 0.75], [0.667, 0.75], [1, 1], [1, 0.75], [1, 0.5]][shade] || [0, 1];
    const sector = (hue / 18) * 6;
    const rest = sector - Math.floor(sector);
    const p = value * (1 - saturation);
    const q = value * (1 - saturation * rest);
    const u = value * (1 - saturation * (1 - rest));
    return [[value, u, p], [q, value, p], [p, value, u], [p, q, value], [u, p, value], [value, p, q]][Math.floor(sector) % 6];
  }

  // [left, top, right, bottom] of the opaque pixels, or null for an empty frame.
  function opaqueBounds(frame) {
    const { width, height } = frame;
    const data = frame.getContext('2d').getImageData(0, 0, width, height).data;
    let [left, top, right, bottom] = [width, height, -1, -1];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!data[4 * (y * width + x) + 3]) continue;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
      }
    }
    return right < 0 ? null : [left, top, right, bottom];
  }

  // Draws the art of a frame, centred, on a square canvas at least one tile (32px) wide.
  function drawCropped(canvas, frame) {
    const bounds = opaqueBounds(frame);
    if (!bounds) return;
    const [left, top, right, bottom] = bounds;
    const w = right - left + 1;
    const h = bottom - top + 1;
    const size = Math.max(32, w, h);
    canvas.width = canvas.height = size;
    canvas.getContext('2d').drawImage(frame, left, top, w, h, Math.floor((size - w) / 2), Math.floor((size - h) / 2), w, h);
  }

  // As the game fills a Codex slot: unscaled, the art centred in its frame, then moved by the
  // card's own nudge from the game's table.
  function drawSlot(canvas, frame, category, id, offset) {
    const bounds = opaqueBounds(frame);
    if (!bounds) return;
    const [left, top, right, bottom] = bounds;
    // Outfiter's cards bring their own offset; the game has one per id for the rest.
    let nudge = offset;
    try {
      nudge ||= getGameLookups().slotOffset[category]?.(id);
    } catch (error) {
      console.warn('[Better Codex] Offset failed for', category, id, error);
    }
    canvas.width = frame.width;
    canvas.height = frame.height;
    canvas.style.cssText = '';
    canvas.getContext('2d').drawImage(frame, 0, 0);
    const x = Math.round((frame.width - left - right - 1) / 2) + (nudge?.x || 0);
    const y = Math.round((frame.height - top - bottom - 1) / 2) + (nudge?.y || 0);
    canvas.parentElement.style.translate = `${x}px ${y}px`;
  }

  function loadFrame(url, onFrame, onError) {
    const image = new Image();
    image.onload = () => {
      const frame = document.createElement('canvas');
      frame.width = image.width;
      frame.height = image.height;
      frame.getContext('2d', { willReadFrequently: true }).drawImage(image, 0, 0);
      onFrame(frame);
    };
    image.onerror = () => {
      console.warn('[Better Codex] Sprite failed to load:', url);
      onError?.();
    };
    image.src = url;
  }

  // The sheet's left half is the outfit; the right half marks what each colour paints
  // (yellow head, red body, green legs, blue feet). The result keeps only the coloured left half.
  function loadOutfitFrame(url, look, onFrame, onError) {
    loadFrame(url, (frame) => {
      const context = frame.getContext('2d');
      const pixels = context.getImageData(0, 0, frame.width, frame.height);
      const data = pixels.data;
      const half = frame.width / 2;
      const [head, body, legs, feet] = [look.head, look.body, look.legs, look.feet].map(outfitColor);
      for (let y = 0; y < frame.height; y++) {
        for (let x = 0; x < half; x++) {
          const at = 4 * (y * frame.width + x);
          const mask = at + 4 * half;
          const [r, g, b] = [data[mask], data[mask + 1], data[mask + 2]];
          const color = r && g ? head : r ? body : g ? legs : b ? feet : null;
          if (color) for (let c = 0; c < 3; c++) data[at + c] *= color[c];
        }
      }
      frame.width = half;
      frame.getContext('2d').putImageData(pixels, 0, 0, 0, 0, half, frame.height);
      onFrame(frame);
    }, onError);
  }

  // Where the rider sits on this mount, or null when the game would show the outfit on foot.
  function riderOffset({ outfitId, mountId }) {
    if (!mountId) return null;
    const { mounts, mountable } = getGameLookups();
    const mount = mounts?.get(mountId);
    if (!mount || !mountable.has(outfitId)) return null;
    return mount.riderOffset || { x: 0, y: 0 };
  }

  // Drawn as the game does: the mount, then the rider against its bottom-right corner plus the offset.
  function drawOutfit(canvas, look, paint = drawCropped) {
    const onFoot = () => {
      // The override folder is still PNG; the regular outfit folder is WebP.
      const url = OVERRIDE_OUTFITS.has(look.outfitId) ? `/assets/playerOutfitOverride/${look.outfitId}.png` : `/assets/playerOutfit/${look.outfitId}.webp`;
      loadOutfitFrame(url, look, (frame) => paint(canvas, frame));
    };
    let offset = null;
    try {
      offset = riderOffset(look);
    } catch (error) {
      console.warn('[Better Codex] Mount data unavailable:', error);
    }
    if (!offset) return onFoot();
    loadFrame(`/assets/playerMount/${look.mountId}.webp`, (mount) => {
      loadOutfitFrame(`/assets/playerOutfitMounted/${look.outfitId}.webp`, look, (rider) => {
        mount.getContext('2d').drawImage(rider, mount.width - rider.width + offset.x, mount.height - rider.height + offset.y);
        paint(canvas, mount);
      }, onFoot);
    }, onFoot);
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // The classes of the game's own profile table, as Cyclopedia's home page uses them.
  const ROW_CLASS = 'group/row odd:bg-grayBrightest even:bg-grayHighlight hover:bg-whiteDarkest hover:text-whiteBrightest';
  const LABEL_CLASS = 'bg-grayRegular px-1 text-whiteRegular group-hover/row:bg-grayHighlight';
  const VALUE_CLASS = 'px-1 align-middle [&:not(:first-child)]:table-frame-left text-center';
  const MAXED_COLOR = '#3ecf4a';

  function icon(src, alt) {
    const image = element('img', 'pixelated mr-1 inline-block -translate-y-0.5');
    image.src = src;
    image.alt = alt;
    image.width = image.height = 11;
    return image;
  }

  // sections: [headingKey, [[labelKey, iconSrc, value, { maxed }]]]
  function buildTable(sections) {
    const table = element('table', 'pixel-font-14 frame-pressed-1 w-full caption-bottom border-separate border-spacing-0 text-whiteRegular');
    const body = element('tbody', '');
    sections.forEach(([headingKey, rows]) => {
      const heading = element('tr', ROW_CLASS);
      const cell = element('td', 'bg-grayDark px-1 text-whiteHighlight table-frame-bottom', t(headingKey));
      cell.colSpan = 2;
      heading.appendChild(cell);
      body.appendChild(heading);
      rows.forEach(([labelKey, iconSrc, value, { maxed } = {}]) => {
        const row = element('tr', ROW_CLASS);
        const label = element('td', LABEL_CLASS);
        label.append(icon(iconSrc, t(labelKey)), t(labelKey));
        const data = element('td', VALUE_CLASS, String(value));
        if (maxed) data.style.color = MAXED_COLOR;
        row.append(label, data);
        body.appendChild(row);
      });
    });
    table.appendChild(body);
    return table;
  }

  function profileSections(player, counts) {
    const number = (value) => window.BestiaryModAPI.i18n.formatNumber(value);
    const sections = [
      ['account', [
        ['level', '/assets/icons/achievement.png', typeof player.exp === 'number' ? Math.floor(player.exp / 400) + 1 : '-'],
        ['createdAt', '/assets/icons/migrate.png', player.createdAt ? new Date(player.createdAt).toLocaleDateString(api?.i18n?.getLocale?.()) : '-']
      ]]
    ];
    if (counts) {
      sections.push(['codexAll', [
        ['allCards', '/assets/icons/codex.png', `${counts.owned}/${counts.total}`, { maxed: counts.owned >= counts.total }],
        ...Object.entries(counts.categories).map(([category, text]) => {
          const [owned, max] = text.split('/').map(Number);
          return [category, `/assets/icons/${CATEGORY_ICONS[category]}.png`, text, { maxed: owned >= max }];
        }),
        ['exclusives', '/assets/icons/codex.png', number(counts.exclusives)],
        ['spares', '/assets/icons/codex.png', number(counts.spares)]
      ]]);
    }
    return sections;
  }

  // Opens their profile in a new tab, as the game's own player links do.
  function profileLink(name) {
    const link = element('a', 'action-link', name);
    link.href = `/profile/${encodeURIComponent(name)}`;
    link.target = '_blank';
    link.rel = 'noreferrer';
    return link;
  }

  function buildPlayerCard(player, counts) {
    const card = element('div', 'flex flex-col');
    // A height limit, so the table scrolls and the trade button below stays on screen.
    card.style.cssText = 'width:232px;max-height:min(500px, calc(100dvh - 220px));';
    const body = element('div', 'widget-bottom flex flex-col p-0');
    body.style.cssText = 'flex:1;min-height:0;';
    const portrait = element('div', 'container-slot surface-darker grid shrink-0 place-items-center overflow-hidden');
    portrait.style.height = '80px';
    const canvas = element('canvas', 'pixelated');
    canvas.width = canvas.height = 64;
    canvas.style.cssText = 'width:72px;height:72px;';
    drawOutfit(canvas, player);
    portrait.appendChild(canvas);
    const scroller = element('div', '');
    scroller.style.cssText = 'flex:1;min-height:0;overflow-y:auto;';
    scroller.appendChild(buildTable(profileSections(player, counts)));
    body.append(portrait, scroller);

    const title = element('div', 'widget-top widget-top-text py-[3px] text-center');
    title.appendChild(profileLink(player.name));
    card.append(title, body);
    return card;
  }

  // =======================
  // Cards that matter for a trade
  // =======================

  const CATEGORY_ICONS = { outfit: 'outfits', mount: 'mount', monster: 'creature', equip: 'equips', room: 'map', backpack: 'bag' };
  const CATEGORIES = ['outfit', 'mount', 'monster', 'backpack'];
  // The game's name for each category's id field.
  const CARD_ID_FIELDS = { outfit: 'outfitId', mount: 'mountId', monster: 'gameId', backpack: 'spriteId' };
  const RARITY_COLORS = { 1: '192, 192, 192', 2: '0, 240, 0', 3: '32, 160, 255', 4: '255, 104, 255', 5: '240, 240, 0' };
  const CAN_GIVE = '#32cd32';
  const CAN_GET = '#f8c810';

  // The game's own module whose source holds the marker, through webpack's require (read the same
  // way by Cyclopedia, docs/game_state.md "Codex").
  function getWebpackRequire() {
    if (!webpackRequire) {
      window.webpackChunk_N_E.push([[`better-codex-${Date.now()}`], {}, (req) => { webpackRequire = req; }]);
    }
    return webpackRequire;
  }

  function gameModule(marker) {
    const cached = gameModules.get(marker);
    if (cached) return cached;
    getWebpackRequire();
    const id = Object.keys(webpackRequire.m).find((key) => String(webpackRequire.m[key]).includes(marker));
    // A miss is not remembered: the chunk holding it may load later.
    if (id === undefined) return {};
    const found = webpackRequire(id);
    gameModules.set(marker, found);
    return found;
  }

  // The Codex catalog rows per category ({ card, codexAvailability }).
  function getCatalogRows() {
    if (catalogRows) return catalogRows;
    try {
      catalogRows = Object.values(gameModule('Unknown codex availability')).find((value) => value &&
        typeof value === 'object' && CATEGORIES.every((category) => Array.isArray(value[category]))) || null;
    } catch (error) {
      console.warn('[Better Codex] Card catalog unavailable:', error);
    }
    return catalogRows;
  }

  // The game's own list of cards that can be traded, as 'category:id'. It is not the same as any codexAvailability:
  // besides pack cards it holds some obtainable ones and the exclusive snowman mounts. Cards the game has banned from trades are left out. Null when it cannot be read.
  function getTradableCards() {
    if (tradableCards) return tradableCards;
    try {
      // The only exported array of bare cards ({ category, <id field> }).
      const list = Object.values(gameModule('Unknown codex availability')).find((value) => Array.isArray(value) && value.length &&
        value.every((card) => Number.isInteger(card?.[CARD_ID_FIELDS[card?.category]])));
      if (list) {
        // The game keeps its banned cards in a private list, so its own check of an offer's two sides is asked.
        const checkSides = Object.values(gameModule('return"BANNED_CARD"')).find((value) => typeof value === 'function' && String(value).includes('UNEVEN_SIDES'));
        if (!checkSides) console.warn('[Better Codex] The game\'s trade check was not found, so banned cards are not left out');
        const banned = (card) => {
          const side = [{ type: 'card', card, amount: 1 }];
          return checkSides?.(side, side) === 'BANNED_CARD';
        };
        tradableCards = new Set(list.filter((card) => !banned(card)).map((card) => `${card.category}:${card[CARD_ID_FIELDS[card.category]]}`));
      } else console.warn('[Better Codex] The game\'s list of tradable cards was not found');
    } catch (error) {
      console.warn('[Better Codex] Tradable cards unavailable:', error);
    }
    return tradableCards;
  }

  // Card names (outfit, mount and backpack rows carry none) and the game's per-creature sprite
  // offset, which its Codex applies around the creature sprite.
  function getGameLookups() {
    // This runs once per card drawn, so an incomplete result is read again only after a pause.
    if (gameLookups && (!lookupsRetryAt || Date.now() < lookupsRetryAt)) return gameLookups;
    gameLookups = { names: {}, creatureOffset: null, slotOffset: {}, groups: {}, foils: {}, mounts: null, mountable: new Set() };
    // A name table is an export whose values have a name and the card's id.
    const tables = { outfit: ['Rift Warrior":{id:', 'id'], mount: ['Widow Queen":{id:', 'id'], backpack: ['Raccoon Backpack":{spriteId:', 'spriteId'] };
    Object.entries(tables).forEach(([category, [marker, idField]]) => {
      const names = new Map();
      try {
        Object.values(gameModule(marker)).forEach((table) => {
          if (!table || typeof table !== 'object') return;
          // The mount map by id carries each rider offset.
          if (category === 'mount' && typeof table.get === 'function') gameLookups.mounts = table;
          (table instanceof Map ? Array.from(table.values()) : Object.values(table)).forEach((entry) => {
            if (entry?.name && entry[idField] !== undefined) names.set(Number(entry[idField]), entry.name);
            if (entry?.foil && entry[idField] !== undefined) {
              (gameLookups.foils[category] ||= new Set()).add(Number(entry[idField]));
            }
            if (category === 'outfit' && entry?.mountable) {
              gameLookups.mountable.add(entry.id);
              if (entry.alt) gameLookups.mountable.add(entry.alt);
            }
          });
        });
      } catch (error) {
        console.warn('[Better Codex] Names unavailable for', category, error);
      }
      console.log('[Better Codex] Names for', category, ':', names.size);
      gameLookups.names[category] = names;
    });
    try {
      // Picked by what it returns, as export names are minified.
      gameLookups.creatureOffset = Object.values(gameModule('Astronis:{x:')).find((value) => {
        if (typeof value !== 'function') return false;
        try {
          return Number.isFinite(value({ name: 'Astronis', lookType: 'outfit' })?.x);
        } catch (_) {
          return false;
        }
      }) || null;
    } catch (error) {
      console.warn('[Better Codex] Creature offsets unavailable:', error);
    }
    if (!gameLookups.creatureOffset) console.warn('[Better Codex] No creature offset function found');
    const groupMarkers = { outfit: 'warrior', mount: 'arachnid', monster: 'minotaur', backpack: 'classic' };
    Object.entries(groupMarkers).forEach(([category, first]) => {
      try {
        // The export holding { name: { en, pt } } per subgroup, in the order the Codex lists them.
        gameLookups.groups[category] = Object.values(gameModule(`${first}:{name:{en:`))
          .find((value) => value?.[first]?.name?.en);
      } catch (error) {
        console.warn('[Better Codex] Subgroup names unavailable for', category, error);
      }
      if (!gameLookups.groups[category]) console.warn('[Better Codex] No subgroup names for', category);
    });
    const offsetMarkers = { outfit: 'Hand of the Inquisition":{x:', mount: 'Festive Snowman":{x:' };
    Object.entries(offsetMarkers).forEach(([category, marker]) => {
      const ids = Array.from(gameLookups.names[category].keys());
      try {
        // The export that answers a card id with an { x, y }.
        gameLookups.slotOffset[category] = Object.values(gameModule(marker)).find((value) => {
          if (typeof value !== 'function') return false;
          try {
            return ids.some((id) => Number.isFinite(value(id)?.x));
          } catch (_) {
            return false;
          }
        });
      } catch (error) {
        console.warn('[Better Codex] Slot offsets unavailable for', category, error);
      }
      if (!gameLookups.slotOffset[category]) console.warn('[Better Codex] No slot offset function for', category);
    });
    console.log('[Better Codex] Mounts:', gameLookups.mounts?.size ?? 'none', '- mountable outfits:', gameLookups.mountable.size);
    const complete = gameLookups.creatureOffset && Object.values(gameLookups.names).every((names) => names.size);
    lookupsRetryAt = complete ? 0 : Date.now() + LOOKUPS_RETRY;
    return gameLookups;
  }

  // The game's own progress resolver for one player's data: card => { count, rarity, foil }. Null when it is not found.
  function buildResolver({ codex, monsters, equips, rooms, completedRegions = [], highscoreRoomIds = [] }) {
    const exports = Object.values(gameModule('Unknown codex availability'));
    const build = exports.find((value) => typeof value === 'function' && String(value).includes('Unknown codex card source'));
    if (!build) return null;
    // The game's own grouping of owned creatures, found by shape; the shared helper falls back to its local rule.
    const groupOwned = exports.find((value) => typeof value === 'function' && value !== build &&
      String(value).includes('rarityLevel') && String(value).includes('hundo'));
    return build({
      codex,
      // Older games read raw monsters; newer ones read ownedMonsters, one { gameId, count, best } per creature.
      monsters: monsters || [],
      ownedMonsters: window.BACodexOwned.owned({ ownedMonsters: groupOwned }, monsters || []),
      equips: equips || [],
      rooms: rooms || {},
      completedRegions: new Set(completedRegions),
      highscoreRoomIds: new Set(highscoreRoomIds)
    });
  }

  // Their Codex numbers, counted by the game's own resolver. Per category both counts include the
  // exclusive cards they hold; the overall figure leaves exclusives out of both and counts them apart. Empty when they cannot be counted.
  function codexCounts(player) {
    try {
      const rows = getCatalogRows();
      const tradable = getTradableCards();
      const data = player.codexData;
      const resolve = data && buildResolver({
        codex: data.codex,
        monsters: (player.monsters || []).filter((monster) => !monster.hidden),
        equips: player.equips,
        rooms: data.rooms,
        completedRegions: data.completedRegionIds || [],
        highscoreRoomIds: data.highscoreRoomIds || []
      });
      if (!rows || !tradable || !resolve) {
        console.warn('[Better Codex] Cannot count their Codex:', { rows: !!rows, tradable: !!tradable, data: !!data, resolver: !!resolve });
        return null;
      }
      const counts = { categories: {}, owned: 0, total: 0, exclusives: 0, spares: 0 };
      ['outfit', 'mount', 'monster', 'equip', 'room', 'backpack'].forEach((category) => {
        if (!rows[category]) return;
        let owned = 0;
        let total = 0;
        let heldExclusives = 0;
        rows[category].forEach((row) => {
          const exclusive = row.codexAvailability === 'exclusive';
          const has = resolve(row.card).count > 0;
          // Duplicate cards that can be traded.
          const id = row.card[CARD_ID_FIELDS[category]];
          if (tradable.has(`${category}:${id}`)) {
            counts.spares += Math.max(0, (data.codex?.[category]?.[id] || 0) - 1);
          }
          if (!exclusive) total++;
          if (!has) return;
          owned++;
          if (exclusive) {
            counts.exclusives++;
            heldExclusives++;
          } else counts.owned++;
        });
        counts.total += total;
        counts.categories[category] = `${owned}/${total + heldExclusives}`;
      });
      return counts;
    } catch (error) {
      console.warn('[Better Codex] Could not count their Codex:', error);
      return null;
    }
  }

  // Only cards the game allows in a trade. A spare is any copy above the first.
  function tradeCards(player) {
    const rows = getCatalogRows();
    const tradable = getTradableCards();
    const mine = globalThis.state?.player?.getSnapshot?.()?.context?.codex;
    const theirs = player.codexData?.codex;
    if (!rows || !tradable || !mine || !theirs) {
      console.warn('[Better Codex] Cannot compare cards:', { catalog: !!rows, tradable: !!tradable, mine: !!mine, theirs: !!theirs });
      return null;
    }
    const missing = [];
    const gettable = [];
    CATEGORIES.forEach((category) => {
      rows[category].forEach((row) => {
        const id = row.card?.[CARD_ID_FIELDS[category]];
        if (!tradable.has(`${category}:${id}`)) return;
        const own = myCopies(category, id);
        const their = theirs[category]?.[id] || 0;
        const card = { category, id, group: row.group, data: row.card };
        if (!their) missing.push({ ...card, copies: own, canGive: own > 1 });
        if (!own && their > 1) gettable.push({ ...card, copies: their });
      });
    });
    console.log('[Better Codex]', player.name, 'is missing', missing.length, '- you can give',
      missing.filter((card) => card.canGive).length, '- you can get', gettable.length);
    return { missing, gettable };
  }

  function sizedCanvas() {
    const canvas = element('canvas', 'pixelated');
    canvas.width = canvas.height = 32;
    canvas.style.cssText = 'width:32px;height:32px;';
    return canvas;
  }

  function itemSprite(id) {
    const box = element('div', `sprite item relative id-${id}`);
    const viewport = element('div', 'viewport');
    const sheet = element('img', 'spritesheet');
    sheet.alt = '';
    viewport.appendChild(sheet);
    box.appendChild(viewport);
    return box;
  }

  // As the game draws a creature: by its lookType, an animated outfit sheet or an item sprite.
  function creatureSprite(metadata, id) {
    const spriteId = metadata?.spriteId ?? id;
    if (metadata?.lookType !== 'outfit') return itemSprite(spriteId);
    const sprite = element('div', `sprite outfit pointer-events-none id-${spriteId} idle south`);
    sprite.style.translate = metadata.portraitTranslate || '';
    // Keeps the current art while Mod Settings' old outfits are on, also outside the Codex window.
    sprite.dataset.baSprite = 'current';
    const viewport = element('div', 'viewport');
    const sheet = element('img', 'actor spritesheet');
    sheet.alt = '';
    viewport.appendChild(sheet);
    sprite.appendChild(viewport);
    const wrapper = element('div', 'pointer-events-none relative grid');
    try {
      const offset = getGameLookups().creatureOffset?.(metadata);
      if (offset) wrapper.style.translate = `${offset.x}px ${offset.y}px`;
    } catch (error) {
      console.warn('[Better Codex] Offset failed for', metadata.name, error);
    }
    wrapper.appendChild(sprite);
    return wrapper;
  }

  // Draws a card's canvas once it is scrolled into view.
  function createDrawObserver() {
    return new IntersectionObserver((entries, observer) => {
      entries.filter((entry) => entry.isIntersecting).forEach(({ target }) => {
        observer.unobserve(target);
        target.betterCodexDraw();
      });
    });
  }

  function cardImage({ category, id, data }, player, watcher = drawObserver) {
    if (category === 'backpack') return itemSprite(id);
    if (category === 'equip') return itemSprite(data.metadata.spriteId);
    if (category === 'room') {
      const image = element('img', 'pixelated relative max-w-none size-8');
      image.loading = 'lazy';
      image.src = `/assets/room-thumbnails/${id}.png`;
      image.alt = '';
      return image;
    }
    if (category === 'monster') return creatureSprite(data.metadata, id);
    // Drawn only once scrolled into view, inside the wrapper drawSlot moves.
    const canvas = sizedCanvas();
    const paint = (target, frame) => drawSlot(target, frame, category, Number(id), data.offset);
    canvas.betterCodexDraw = category === 'outfit'
      ? () => drawOutfit(canvas, { ...player, outfitId: Number(id), mountId: null }, paint)
      : () => loadFrame(`/assets/playerMount/${id}.webp`, (frame) => paint(canvas, frame));
    watcher.observe(canvas);
    const wrapper = element('div', 'pointer-events-none relative grid');
    wrapper.appendChild(canvas);
    return wrapper;
  }

  function cardName({ category, id, data }) {
    return data.name ?? data.metadata?.name ??
      getGameLookups().names[category]?.get(Number(id)) ?? `#${id}`;
  }

  // Looks like a slot of the game's own Codex.
  const cardRarity = (data) => data.rarity ?? data.metadata?.rarity ?? 1;

  function buildSlot(card, player, watcher) {
    const rarity = cardRarity(card.data);
    const slot = element('div', 'container-slot surface-darker relative size-[34px]');
    slot.title = cardName(card);
    const glow = element('div', 'absolute inset-0');
    glow.style.background = `radial-gradient(closest-side, rgba(${RARITY_COLORS[rarity] || RARITY_COLORS[1]}, 0.25), transparent)`;
    const art = element('div', 'absolute inset-0 grid grid-cols-[32px] grid-rows-[32px] place-content-center place-items-center overflow-hidden');
    art.appendChild(cardImage(card, player, watcher));
    const foil = card.data.foil || card.data.metadata?.foil;
    const border = element('div', `absolute inset-0 opacity-60 ${foil ? 'rarity-foil' : 'has-rarity'}`);
    if (!foil) border.dataset.rarity = rarity;
    slot.append(glow, art, border);
    if (card.copies > 1) {
      const count = element('span', 'pixel-font-14 absolute bottom-0 right-px z-2 text-whiteExp', `x${card.copies}`);
      slot.appendChild(count);
    }
    return slot;
  }

  // The two titles of the game's own Codex list: a category, then a separator per subgroup.
  function buildCategoryTitle(category, count) {
    const row = element('div', 'flex items-center gap-1.5 pt-1');
    row.append(icon(`/assets/icons/${CATEGORY_ICONS[category]}.png`, ''), element('span', 'truncate text-whiteBrightest', t(category)),
      element('span', 'pixel-font-14 ml-auto shrink-0 text-whiteDark', String(count)));
    return row;
  }

  function buildGroupTitle(name, count) {
    const row = element('div', 'pixel-font-14 flex items-center gap-2 pt-1');
    const line = element('div', 'separator my-0 min-w-0 flex-1');
    line.setAttribute('role', 'none');
    row.append(element('span', 'shrink-0 text-whiteRegular', name), line, element('span', 'shrink-0 text-whiteDark', String(count)));
    return row;
  }

  // Cards per category and subgroup; each card's name is its tooltip. wrap turns a slot into what is shown.
  function buildGrid(cards, player, wrap = (slot) => slot) {
    const list = element('div', 'grid content-start gap-1.5');
    const language = api?.i18n?.getLocale?.()?.startsWith('pt') ? 'pt' : 'en';
    CATEGORIES.forEach((category) => {
      const own = cards.filter((card) => card.category === category);
      if (!own.length) return;
      list.appendChild(buildCategoryTitle(category, own.length));
      const names = getGameLookups().groups[category] || {};
      const order = Object.keys(names);
      const groups = [...new Set(own.map((card) => card.group))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
      groups.forEach((group) => {
        const members = own.filter((card) => card.group === group);
        const grid = element('div', 'flex flex-wrap');
        grid.style.cssText = 'gap:6px;padding:2px;';
        grid.append(...members.map((card) => wrap(buildSlot(card, player), card)));
        if (group !== undefined) list.appendChild(buildGroupTitle(names[group]?.name?.[language] || group, members.length));
        list.appendChild(grid);
      });
    });
    return list;
  }

  function buildSection(title, color, cards) {
    const section = element('div', 'grid content-start gap-1.5');
    const heading = element('div', '', title);
    heading.style.color = color;
    section.append(heading, cards);
    return section;
  }

  // Cards you can get open the trade with that card already asked for.
  function buildWantedSlot(slot, { category, id }, player) {
    slot.title = `${slot.title} - ${t('clickToTrade')}`;
    const button = element('button', 'focus-style-visible');
    button.type = 'button';
    button.addEventListener('click', () => openTradeWith(player, [{ category, [CARD_ID_FIELDS[category]]: Number(id) }]));
    button.appendChild(slot);
    return button;
  }

  const buildWantedGrid = (cards, player) => buildGrid(cards, player, (slot, card) => buildWantedSlot(slot, card, player));

  // The cards they lack that you cannot give: only for reference, so folded away.
  function buildFolded(title, cards, player) {
    const section = element('div', 'grid content-start gap-1.5');
    const toggle = element('button', 'focus-style-visible pixel-font-14 text-left text-whiteDark');
    toggle.type = 'button';
    let grid = null;
    const label = () => { toggle.textContent = `${grid && grid.style.display !== 'none' ? '▾' : '▸'} ${title}`; };
    toggle.addEventListener('click', () => {
      if (!grid) {
        grid = buildGrid(cards, player);
        section.appendChild(grid);
      } else {
        grid.style.display = grid.style.display === 'none' ? '' : 'none';
      }
      label();
    });
    label();
    section.appendChild(toggle);
    return section;
  }

  function buildCards(player) {
    drawObserver = createDrawObserver();
    const list = element('div', 'grid content-start gap-3 p-2');
    const cards = tradeCards(player);
    if (!cards) {
      list.appendChild(element('div', 'pixel-font-14 text-whiteDark', t('cardsFailed')));
      return list;
    }
    const heading = (key, count) => t(key).replace('{name}', player.name).replace('{count}', count);
    const give = cards.missing.filter((card) => card.canGive);
    const others = cards.missing.filter((card) => !card.canGive);
    if (cards.gettable.length) {
      list.appendChild(buildSection(heading('canGet', cards.gettable.length), CAN_GET, buildWantedGrid(cards.gettable, player)));
    }
    if (give.length) list.appendChild(buildSection(heading('canGive', give.length), CAN_GIVE, buildGrid(give, player)));
    const matched = cards.gettable.length || give.length;
    if (!matched) list.appendChild(element('div', 'text-whiteRegular', heading('noTrades', 0)));
    if (others.length) {
      list.appendChild(buildFolded(heading(give.length ? 'theyAlsoMiss' : 'theyMiss', others.length), others, player));
    }
    return list;
  }

  // =======================
  // Player match in an empty card list
  // =======================

  function removeResult() {
    drawObserver?.disconnect();
    drawObserver = null;
    resultNodes.forEach((node) => node.remove());
    hiddenNodes.forEach((node) => node.style.removeProperty('display'));
    partnersGrid?.style.removeProperty('grid-template-columns');
    partnersGrid = null;
    resultNodes = [];
    hiddenNodes = [];
    shownKey = '';
  }

  // The content box of the game's scroll area, which its scrollbar measures.
  const listContent = (panel) => panel.querySelector('[data-radix-scroll-area-viewport] > div');

  // Puts a view of ours in the card list, scrolled to its top, so the game's own scrollbar moves it.
  function openView(content, view) {
    // The content box sizes itself to its children; without this the rows would never wrap.
    view.style.contain = 'inline-size';
    content.appendChild(view);
    content.parentElement.scrollTop = 0;
    resultNodes.push(view);
  }

  const hideOthers = (nodes) => nodes.filter((node) => !resultNodes.includes(node)).forEach(hide);

  // A player's name as a link that is cut off, and only clickable, where the name is.
  function shortProfileLink(name) {
    const link = profileLink(name);
    link.classList.add('truncate');
    link.style.justifySelf = 'start';
    link.style.maxWidth = '100%';
    return link;
  }

  // A blue button shaped like the game's Trades button.
  function blueButton(dialog, text, onClick) {
    const button = element('button', dialog.querySelector(TRADES_BUTTON).className, text);
    button.classList.remove('relative');
    paintButton(button, 'blue');
    button.type = 'button';
    button.addEventListener('click', onClick);
    return button;
  }

  // The game's own nodes are only hidden, never moved or removed, as React owns them.
  function hide(node) {
    if (node.style.display === 'none') return;
    node.style.display = 'none';
    hiddenNodes.push(node);
  }

  // Their cards go inside the list's scroll area, so the game's own scrollbar moves them; their
  // profile card and the trade button replace the preview.
  // Narrow layouts have no preview column, so there the button and profile card sit above the cards.
  function showResult(dialog, panel, player) {
    const preview = panel.nextElementSibling?.firstElementChild;
    const content = listContent(panel);
    const current = resultNodes[0];
    if (current?.parentElement !== content || current.dataset.player !== player.name ||
        (preview && resultNodes[1]?.parentElement !== preview)) {
      removeResult();
      const counts = codexCounts(player);
      const cards = element('div', '');
      cards.dataset.player = player.name;
      cards.appendChild(buildCards(player));
      const button = blueButton(dialog, t('tradeButton'), () => openFullTrade(player));
      openView(content, cards);
      const profile = element('div', 'grid justify-items-center gap-2');
      const playerCard = buildPlayerCard(player, counts);
      if (preview) {
        profile.append(playerCard, button);
        preview.appendChild(profile);
        resultNodes.push(profile);
      } else {
        // Full height, as the list around it already scrolls.
        playerCard.style.maxHeight = 'none';
        profile.classList.add('pt-2');
        profile.append(button, playerCard);
        cards.prepend(profile);
      }
      Object.entries(counts?.categories || {}).forEach(([category, text]) => {
        const row = dialog.querySelector(`nav button[data-category="${category}"]`);
        const count = row?.querySelector(':scope > span.ml-auto');
        if (!count) return;
        const theirs = element('span', count.className, text);
        hide(count);
        row.appendChild(theirs);
        resultNodes.push(theirs);
      });
    }
    // The panel's first child is the card list; what follows is the "No cards found" message.
    hideOthers([...Array.from(panel.children).slice(1), ...(preview?.children || [])]);
  }

  // Waits for typing to pause: the game answers every unfinished name with a 404, which the browser
  // always logs. Only a failed request is retried, while that name is still in the search box.
  function scheduleLookup(query) {
    if (query === lookupQuery) return;
    lookupQuery = query;
    pendingLookup = query;
    clearTimeout(lookupTimer);
    lookupTimer = setTimeout(() => lookupPlayer(query, LOOKUP_RETRIES), LOOKUP_DELAY);
  }

  async function lookupPlayer(query, retries) {
    let player = null;
    try {
      player = await fetchPlayer(query);
    } catch (error) {
      console.warn('[Better Codex] Player lookup failed:', error);
      if (disposed) return;
      const stillWanted = query === lookupQuery && document.getElementById(SEARCH_ID)?.value.trim() === query;
      if (retries > 0 && stillWanted) {
        console.log('[Better Codex] Retrying lookup of', query, '-', retries, 'left');
        lookupTimer = setTimeout(() => lookupPlayer(query, retries - 1), 1000);
      } else if (query === lookupQuery) {
        // Not remembered: it is looked up again once the search text changes. lookupQuery stays, or
        // taking the placeholder down would start the same lookup over.
        pendingLookup = '';
        sync();
      }
      return;
    }
    if (disposed) return;
    if (pendingLookup === query) pendingLookup = '';
    players.set(query.toLowerCase(), { player, at: Date.now() });
    sync();
  }

  // In place of the game's "No cards found" until the name is answered.
  function showSearching(panel, query) {
    if (resultNodes[0]?.parentElement !== panel || resultNodes[0].dataset.searching !== query) {
      removeResult();
      const node = element('div', 'auto-centered pointer-events-none absolute w-full px-4 text-center text-whiteRegular',
        t('searchingPlayer'));
      node.dataset.searching = query;
      panel.appendChild(node);
      resultNodes.push(node);
    }
    Array.from(panel.children).slice(1).filter((child) => !resultNodes.includes(child)).forEach(hide);
  }

  // =======================
  // Extras: what the game hides from its Codex, plus Outfiter's own outfits and mounts
  // =======================

  const EXTRA_CATEGORIES = [...CATEGORIES, 'equip', 'room'];

  // Read from the game's own tables, as the Codex view drops everything marked hidden.
  function hiddenCards() {
    const isHidden = (entry) => entry?.codexAvailability === 'hidden';
    const found = Object.fromEntries(EXTRA_CATEGORIES.map((category) => [category, []]));
    const add = (category, read) => {
      try {
        found[category] = read();
      } catch (error) {
        console.warn('[Better Codex] Hidden cards unavailable for', category, error);
      }
    };
    // Pack-card sources: shaped like the view's rows, without its room and equipment lists.
    const sources = () => Object.values(gameModule('Unknown codex availability')).find((value) =>
      value && CATEGORIES.every((category) => Array.isArray(value[category])) && !value.room);
    ['outfit', 'mount', 'backpack'].forEach((category) => add(category, () => sources()[category]
      .filter(isHidden)
      .map((row) => ({ category, id: row.card[CARD_ID_FIELDS[category]], data: { ...row.card, group: row.group } }))));
    (window.Outfiter?.getExtraCards?.() || []).forEach((card) => found[card.category].push(card));
    // Creatures come from two tables keyed by id: the monster dictionary, whose entries hold their
    // metadata, and a smaller one holding the metadata itself.
    add('monster', () => {
      const tables = Object.values(gameModule('Monster [".concat(')).filter((value) => value &&
        typeof value === 'object' && Object.keys(value).length && Object.keys(value).every((id) => Number(id)));
      const dictionary = tables.find((table) => Object.values(table).every((entry) => entry?.metadata?.name));
      const extra = tables.find((table) => Object.values(table).every((entry) => entry?.name && entry.lookType));
      if (!dictionary) throw new Error('monster dictionary not found');
      return [...Object.entries(dictionary).map(([id, entry]) => [id, entry.metadata]), ...Object.entries(extra || {})]
        .filter(([, metadata]) => isHidden(metadata))
        .map(([id, metadata]) => ({ category: 'monster', id: Number(id), data: { metadata } }));
    });
    add('equip', () => {
      const list = [];
      for (let id = 1; ; id++) {
        let metadata;
        try {
          metadata = globalThis.state.utils.getEquipment(id)?.metadata;
        } catch (_) {
          // The game throws past the last id.
        }
        if (!metadata) return list;
        if (isHidden(metadata)) list.push({ category: 'equip', id, data: { metadata } });
      }
    });
    add('room', () => globalThis.state.utils.REGIONS.flatMap((region) => region.rooms).filter(isHidden)
      .map((room) => ({ category: 'room', id: room.id, data: { ...room, name: globalThis.state.utils.ROOM_NAME[room.id] } })));
    return found;
  }

  function getHiddenCards() {
    return (hiddenCache ||= hiddenCards());
  }

  // Every hidden card in order, '1' when owned and '0' when not. Read on every DOM change, so counted again
  // only when your data changed.
  function ownedFlags() {
    const context = globalThis.state?.player?.getSnapshot?.()?.context;
    if (!ownedCache || ownedCache.context !== context) {
      const flags = Object.values(getHiddenCards()).flat().map((card) => (ownsExtra(card) ? '1' : '0')).join('');
      ownedCache = { context, flags };
    }
    return ownedCache.flags;
  }

  // The cards the game derives from what you have, as its own Codex names them.
  const DERIVED_CARDS = {
    monster: (id) => ({ source: 'monsters', category: 'monster', gameId: id }),
    equip: (id) => ({ source: 'equips', category: 'equip', gameId: id }),
    room: (id) => ({ source: 'rooms', category: 'room', roomId: id })
  };

  // The game's resolver indexes everything you have, so it is built once per player state: the sidebar
  // counter asks on every DOM change.
  function progressResolver() {
    const context = globalThis.state?.player?.getSnapshot?.()?.context;
    if (!context) return null;
    if (progressCache?.context !== context) {
      const resolve = buildResolver(context);
      if (!resolve) return null;
      progressCache = { context, resolve };
    }
    return progressCache.resolve;
  }

  // { count, rarity, foil } of a derived card from the game's progress resolver, or null.
  function ownProgress({ category, id }) {
    try {
      return progressResolver()?.(DERIVED_CARDS[category](id)) || null;
    } catch (error) {
      console.warn('[Better Codex] No progress for', category, id, error);
      return null;
    }
  }

  // What Extras counts as held, the outfits and mounts Outfiter unlocked included; trades and tracking
  // use ownsCard instead.
  function codexHolds({ category, id }) {
    return !!window.Outfiter?.isAdded?.(category, id) || (globalThis.state?.player?.getSnapshot?.()?.context?.codex?.[category]?.[id] || 0) > 0;
  }

  // Outfits, mounts and backpacks are Codex cards; the others count once you have them in the game.
  function ownsExtra(card) {
    return DERIVED_CARDS[card.category] ? ownProgress(card)?.count > 0 : codexHolds(card);
  }

  // A derived card you have takes its rarity and foil from your progress, as in the game.
  function withProgress(card) {
    const progress = DERIVED_CARDS[card.category] && ownProgress(card);
    return progress?.count > 0 ? { ...card, data: { ...card.data, rarity: progress.rarity, foil: progress.foil } } : card;
  }

  // The classes of the game's own slots: hover and selection frame, and the dimming of a missing card.
  const SLOT_STATES = ['border-whiteDark', 'group-hover:unset-border-image', "group-data-[highlighted='true']:unset-border-image",
    'group-active:opacity-70', "group-data-[highlighted='true']:border-whiteBrightest"];

  function extraSlot(card, look, watcher) {
    // Creatures, maps and equipment are not Codex cards, so they have no copy count.
    const copies = CARD_ID_FIELDS[card.category] && card.category !== 'monster' ? myCopies(card.category, card.id) : 0;
    const slot = buildSlot({ ...card, copies }, look, watcher);
    slot.classList.add(...SLOT_STATES);
    if (card.category === 'room') {
      slot.insertBefore(element('div', 'absolute inset-0 shadow-[inset_0_0_4px_2px_rgba(0,0,0,0.8)]'), slot.children[2]);
    }
    const owned = ownsExtra(card);
    // The game marks the rarity of an owned creature, equipment or map in the corner.
    if (owned && DERIVED_CARDS[card.category]) {
      const { rarity, foil } = card.data;
      const star = foil ? 'shiny-star' : rarity > 1 && `star-tier-${rarity - 1}`;
      if (star) {
        const image = element('img', 'pixelated pointer-events-none absolute right-0 top-0 z-2 opacity-75');
        image.src = `/assets/icons/${star}.png`;
        image.alt = '';
        slot.appendChild(image);
      }
    }
    if (!owned) {
      const [glow, art] = slot.children;
      const border = slot.querySelector('.opacity-60');
      glow.remove();
      art.classList.add('data-[dimmed=true]:opacity-60', 'data-[dimmed=true]:grayscale');
      border.classList.add('data-[dimmed=true]:opacity-40');
      art.dataset.dimmed = border.dataset.dimmed = 'true';
    }
    return slot;
  }

  // How the game's card preview components name each category.
  const CARD_TYPES = { outfit: 'Outfit', mount: 'Mount', monster: 'Creature', equip: 'Equipment', room: 'Map', backpack: 'Backpack' };

  // The card type and rarity names of the game's own preview, as { type: { en, pt }, rarities: { en, pt } }.
  // The game keeps them private, so they are read from its code: the preview component names its
  // category and calls a rarity function, which picks from two tables { 1: ..., 5: ... }.
  // sources is webpack's module id -> factory.
  function parseCardWords(sources, type) {
    const preview = new RegExp(`flavor:\\(0,(\\w+)\\.(\\w+)\\)\\(\\w+\\),group:[^,]+,category:\\{en:"${type}",pt:"([^"]+)"\\}`);
    let found;
    let component;
    for (const factory of Object.values(sources)) {
      component = String(factory);
      found = component.match(preview);
      if (found) break;
    }
    if (!found) return null;
    const [, alias, exported, pt] = found;
    const moduleId = component.match(new RegExp(`[ ,]${alias}=\\w+\\((\\d+)\\)`))?.[1];
    const words = String(sources[moduleId] || '');
    const local = words.match(new RegExp(`[{,]${exported}:function\\(\\)\\{return (\\w+)\\}`))?.[1];
    const tables = words.match(new RegExp(`[ ,]${local}=\\w+=>\\(0,\\w+\\.\\w+\\)\\(\\)\\.translate\\((\\w+)\\[\\w+\\],(\\w+)\\[\\w+\\]\\)`));
    // A table's values in order of rarity, with the minifier's \xHH and \uHHHH escapes decoded.
    const values = (name) => {
      const body = words.match(new RegExp(`[ ,]${name}=\\{(1:"[^}]*)\\}`))?.[1] || '';
      return [...body.matchAll(/\d:"([^"]*)"/g)].map(([, value]) => value
        .replace(/\\(?:x([0-9a-fA-F]{2})|u([0-9a-fA-F]{4}))/g, (_, x, u) => String.fromCharCode(parseInt(x || u, 16))));
    };
    return {
      type: { en: type, pt },
      rarities: tables ? { en: values(tables[1]), pt: values(tables[2]) } : { en: [], pt: [] }
    };
  }

  function cardWords(category) {
    if (!wordCache.has(category)) {
      let words = null;
      try {
        words = parseCardWords(getWebpackRequire().m, CARD_TYPES[category]);
      } catch (error) {
        console.warn('[Better Codex] Card words unreadable for', category, error);
      }
      if (!words?.rarities.en.length) console.warn('[Better Codex] No card words for', category);
      wordCache.set(category, words);
    }
    return wordCache.get(category);
  }

  // { name, quote } of a card's group; a map's group is its region.
  function cardGroup({ category, id, data }) {
    try {
      if (category !== 'room') return getGameLookups().groups[category]?.[(data.metadata || data).group];
      const region = globalThis.state.utils.REGIONS.find((entry) => entry.rooms.some((room) => room.id === id));
      return Object.values(gameModule('ankrahmun:{name:{en:')).find((value) => value?.ankrahmun?.quote)?.[region?.id];
    } catch (error) {
      console.warn('[Better Codex] No group for', category, id, error);
      return undefined;
    }
  }

  // The picture of the game's card preview, at its zoom.
  function previewArt(card, look, name) {
    if (card.category === 'room') {
      const image = element('img', 'pixelated max-w-none absolute inset-0 size-full object-cover');
      image.src = `/assets/room-thumbnails/${card.id}.png`;
      image.alt = name;
      return image;
    }
    const zoom = element('div', 'pointer-events-none relative grid');
    zoom.style.scale = ['outfit', 'mount', 'monster'].includes(card.category) ? '3' : '4';
    if (card.category === 'outfit' || card.category === 'mount') {
      const canvas = element('canvas', 'pixelated');
      // Cropped and centred, then shown at its own size so the zoom stays whole pixels.
      const paint = (target, frame) => {
        drawCropped(target, frame);
        target.style.width = `${target.width}px`;
        target.style.height = `${target.height}px`;
      };
      if (card.category === 'outfit') drawOutfit(canvas, { ...look, outfitId: Number(card.id), mountId: null }, paint);
      else loadFrame(`/assets/playerMount/${card.id}.webp`, (frame) => paint(canvas, frame));
      zoom.appendChild(canvas);
    } else {
      zoom.appendChild(cardImage(card, look));
    }
    return zoom;
  }

  // The game's Change outfit window lists the outfits and mounts its Codex holds.
  function opensOutfitter(card) {
    return (card.category === 'outfit' || card.category === 'mount') && codexHolds(card);
  }

  function openOutfitter({ category, id }) {
    globalThis.state.menu.trigger.setState({
      fn: (menu) => ({
        ...menu,
        mode: 'outfitter',
        outfitter: { selectedId: id, selected: category },
        inventory: { selectedItem: false }
      })
    });
  }

  // The game's own "go to this map": its map picker for the room, unless the game holds you back.
  function openMapPicker({ id }) {
    try {
      const goToRoom = Object.values(gameModule('openGotoRoom:!1,mapPickerForm:'))
        .find((value) => typeof value === 'function' && String(value).includes('mapPickerForm'));
      globalThis.state.menu.trigger.setState({ fn: (menu) => ({ ...menu, inventory: { selectedItem: false } }) });
      goToRoom({ roomId: id, suggestedFloor: globalThis.state.player.getSnapshot().context.rooms?.[id]?.floor });
    } catch (error) {
      console.warn('[Better Codex] Could not open the map picker for', id, error);
    }
  }

  // What an Extras card opens, as its game counterpart does, or null: owned maps their map picker,
  // outfits and mounts your Codex holds the Change outfit window.
  function cardAction(card) {
    if (card.category === 'room') return ownsExtra(card) ? () => openMapPicker(card) : null;
    return opensOutfitter(card) ? () => openOutfitter(card) : null;
  }

  // As in the game, such a preview card is a button.
  function actionButton(action, frame) {
    const button = element('button', 'focus-style-visible shrink-0');
    button.type = 'button';
    button.appendChild(frame);
    button.addEventListener('click', action);
    return button;
  }

  // Layouts without a preview column: the preview opens in the game's own dialog, as its cards do. The
  // dialog is the game's component, so it stacks over the Codex window like the native one.
  function openPreviewDialog(preview, name) {
    closePreviewDialog();
    try {
      const webpack = getWebpackRequire();
      const Dialog = Object.values(gameModule('"DialogFooter"')).find((value) => value?.HeadlessContent);
      const parts = parseRecordCard(webpack.m);
      if (!Dialog || !parts) throw new Error('game dialog not found');
      const { jsx } = webpack(parts.jsx);
      const content = jsx(Dialog.HeadlessContent, {
        accessibleTitle: name,
        className: 'w-auto max-w-none',
        children: jsx('div', {
          className: 'grid justify-items-center gap-2',
          ref: (node) => node?.replaceChildren(preview)
        })
      });
      const onOpenChange = (open) => { if (!open) closePreviewDialog(); };
      previewDialog = globalThis.state.utils.createUIComponent(
        document.createElement('div'), Dialog.Root, { open: true, onOpenChange }, content);
      previewDialog.mount();
    } catch (error) {
      console.warn('[Better Codex] Could not open the card preview:', error);
    }
  }

  function closePreviewDialog() {
    try {
      previewDialog?.unmount();
    } catch (error) {
      console.warn('[Better Codex] Card preview not closed:', error);
    }
    previewDialog = null;
  }

  // The game's own card preview. Its dialog shows the card alone, so records only come with the column.
  function buildExtraPreview(card, look, name, position, withRecords) {
    unmountRecords();
    const metadata = card.data.metadata || card.data;
    const language = api?.i18n?.getLocale?.()?.startsWith('pt') ? 'pt' : 'en';
    const words = cardWords(card.category);
    const cardRarity = card.data.rarity ?? metadata.rarity;
    const rarity = cardRarity || 1;
    const foil = !!(card.data.foil ?? metadata.foil);
    const group = cardGroup(card);

    const preview = element('div', 'grid content-start justify-items-center');
    preview.style.cssText = 'min-height:0;overflow-y:auto;';
    const frame = element('div', 'relative flex shrink-0 flex-col');
    frame.style.cssText = 'width:232px;height:320px;';
    const title = element('div', 'widget-top widget-top-text flex items-center gap-1 py-[3px]');
    title.appendChild(element('span', 'truncate text-whiteBrightest', name));
    const star = foil ? '/assets/icons/shiny-star.png' : rarity > 1 && `/assets/icons/star-tier-lax-${rarity - 1}.png`;
    if (star) {
      const image = element('img', 'pixelated ml-auto shrink-0');
      image.src = star;
      image.alt = '';
      title.appendChild(image);
    }
    const body = element('div', 'widget-bottom grid flex-1 grid-rows-[auto_auto_1fr_auto] gap-1.5 p-1.5');
    const art = element('div', 'container-slot surface-darker relative grid h-[194px] place-items-center overflow-hidden');
    const glow = element('div', 'absolute inset-0');
    glow.style.background = `radial-gradient(circle at 50% 60%, rgba(${RARITY_COLORS[rarity] || RARITY_COLORS[1]}, 0.31), transparent 70%)`;
    const border = element('div', `pointer-events-none absolute inset-0 opacity-80 ${foil ? 'rarity-foil' : 'has-rarity'}`);
    border.style.borderImageWidth = '12px';
    if (!foil) border.dataset.rarity = rarity;
    const shadow = element('div', 'absolute inset-0 shadow-[inset_0_0_12px_4px_rgba(0,0,0,0.7)]');
    const picture = previewArt(card, look, name);
    // A map's picture is the backdrop; everything else sits on top of the frame.
    art.append(...(card.category === 'room' ? [glow, picture, shadow, border] : [glow, shadow, border, picture]));

    const line = element('div', 'pixel-font-14 flex items-center justify-between gap-2');
    const flavor = element('span', `shrink-0 ${foil ? 'text-foil' : 'has-rarity-text'}`,
      cardRarity ? words?.rarities[language][rarity - 1] || '' : '');
    if (!foil) flavor.dataset.rarity = rarity;
    line.append(element('span', 'truncate text-whiteDark', group?.name?.[language] || metadata.group || ''), flavor);
    const quote = element('div', 'tooltip-prose pixel-font-14 frame-pressed-1 surface-dark px-1.5 py-1 text-left');
    // The game quotes a card's group; Outfiter's cards bring their own text.
    const text = (card.data.quote || group?.quote)?.[language];
    if (text) quote.appendChild(element('blockquote', '', `"${text}"`));
    const footer = element('div', 'pixel-font-14 flex items-center justify-between text-whiteDarker');
    footer.append(element('span', '', words?.type[language] || t(card.category)),
      element('span', '', `#${String(position.number).padStart(2, '0')}/${position.total}`));
    body.append(art, line, quote, footer);
    frame.append(title, body);

    // As in the game, a card you are missing is greyed out.
    const shade = element('div', "data-[owned='false']:grayscale lg:data-[owned='false']:opacity-60");
    shade.dataset.owned = String(ownsExtra(card));
    shade.appendChild(frame);
    const action = cardAction(card);
    preview.appendChild(action ? actionButton(() => { closePreviewDialog(); action(); }, shade) : shade);
    if (withRecords && card.category === 'room') {
      preview.classList.add('gap-2');
      mountRecords(preview, card);
    }
    return preview;
  }

  // =======================
  // Map records
  // =======================

  // Where the game's records card gets its parts, read from the code of the module that holds it: the
  // names are minified. sources is webpack's module id -> factory.
  function parseRecordCard(sources) {
    const source = Object.values(sources).map(String).find((factory) => factory.includes('["Runs: ",'));
    if (!source) return null;
    const moduleOf = (alias) => source.match(new RegExp(`[ ,]${alias}=\\w+\\((\\d+)\\)`))?.[1];
    const call = (pattern) => {
      const [, alias, name] = source.match(pattern) || [];
      return alias ? { id: moduleOf(alias), name } : null;
    };
    const jsx = source.match(/\(0,(\w+)\.jsx\)\("div"/)?.[1];
    const found = {
      jsx: jsx && moduleOf(jsx),
      best: call(/pb:\(0,(\w+)\.(\w+)\)\(/),
      grade: call(/grade:\(0,(\w+)\.(\w+)\)\(\{rank/)
    };
    return found.jsx && found.best?.id && found.grade?.id ? found : null;
  }

  // The game's own records card for a map, mounted into node. world is the public Trophy Room data.
  function renderRecords(node, room, world) {
    const webpack = getWebpackRequire();
    const parts = parseRecordCard(webpack.m);
    const card = Object.values(gameModule('["Runs: ",'))
      .find((value) => String(value?.type || value).includes('["Runs: ",'));
    if (!parts || !card) throw new Error('records card not found');
    const { jsx } = webpack(parts.jsx);
    // The providers the game's app puts around it: tooltips, the outlined font and the language.
    const tooltips = Object.values(gameModule('"tooltip.open"')).find((value) => value?.displayName === 'TooltipProvider');
    const font = Object.values(gameModule('source:"outlined_text"'))
      .find((value) => typeof value === 'function' && String(value).includes('.Provider'));
    const language = Object.values(gameModule('locale:"en",isEn:!0,translate:'))
      .find((value) => typeof value === 'function' && String(value).includes('locale:'));
    if (!tooltips || !font || !language) throw new Error('records providers not found');

    const context = globalThis.state.player.getSnapshot().context;
    const { highscores } = world;
    const entry = {
      roomId: room.id,
      roomName: globalThis.state.utils.ROOM_NAME[room.id],
      pb: webpack(parts.best.id)[parts.best.name](room.id, context.rooms?.[room.id]),
      wrTicks: highscores.tick?.[room.id],
      wrFloor: highscores.floor?.[room.id]
    };
    const rank = highscores.rank?.[room.id];
    if (rank) {
      entry.wrRank = {
        ...rank,
        grade: webpack(parts.grade.id)[parts.grade.name]({ rank: rank.rank, maxTeamSize: room.maxTeamSize })
      };
    }
    // As on a profile, so the title is not a button that would open a hidden map.
    let tree = jsx(card, { entry, player: { type: 'profile', name: context.name } });
    tree = jsx(language, { locale: api?.i18n?.getLocale?.()?.startsWith('pt') ? 'pt' : 'en', children: tree });
    tree = jsx(font, { children: tree });
    const view = globalThis.state.utils.createUIComponent(node, tooltips, {}, tree);
    view.mount();
    return view;
  }

  async function mountRecords(preview, card) {
    const node = element('div', 'shrink-0');
    node.style.width = '232px';
    preview.appendChild(node);
    try {
      const world = await window.BestiaryModAPI.util.fetchTrophyRoomData();
      // Another card was picked, or the view closed, while waiting.
      if (disposed || !node.isConnected) return;
      unmountRecords();
      recordsView = renderRecords(node, card.data, world);
    } catch (error) {
      console.warn('[Better Codex] Map records unavailable for', card.id, error);
      node.remove();
    }
  }

  function unmountRecords() {
    try {
      recordsView?.unmount();
    } catch (error) {
      console.warn('[Better Codex] Map records not unmounted:', error);
    }
    recordsView = null;
  }

  // The category title of the game's Codex list: icon, name, owned/total and a progress bar.
  function buildExtraHeader(category, cards) {
    const owned = cards.filter(ownsExtra).length;
    const header = element('div', 'grid gap-1.5 pt-1');
    header.style.paddingInline = '8px';
    header.dataset.betterCodexHeader = category;
    const row = element('div', 'flex items-center gap-1.5');
    const image = icon(`/assets/icons/${CATEGORY_ICONS[category]}.png`, '');
    image.className = 'pixelated shrink-0';
    row.append(image, element('span', 'truncate text-whiteBrightest', t(category)),
      element('span', 'pixel-font-14 ml-auto shrink-0 text-whiteDark', `${owned}/${cards.length}`));
    const bar = element('div', 'relative w-full border border-solid border-black bg-black frame-pressed-1 h-1.5');
    const track = element('div', 'absolute left-0 top-0 flex h-full w-full');
    const fill = element('div', 'h-full shrink-0');
    fill.style.width = `${(owned / cards.length) * 100}%`;
    fill.style.background = owned >= cards.length ? 'rgb(248, 200, 16)' : 'rgb(96, 192, 96)';
    track.appendChild(fill);
    bar.appendChild(track);
    header.append(row, bar);
    return header;
  }

  // The subgroup line of the game's Codex list, its count gold when complete.
  function buildExtraSeparator(name, cards) {
    const owned = cards.filter(ownsExtra).length;
    const row = element('div', 'pixel-font-14 flex items-center gap-2 pt-2');
    row.style.paddingInline = '8px';
    const line = element('div', 'separator my-0 min-w-0 flex-1');
    line.setAttribute('role', 'none');
    const count = element('span', "shrink-0 text-whiteDark data-[complete='true']:text-gold", `${owned}/${cards.length}`);
    count.dataset.complete = String(owned >= cards.length);
    row.append(element('span', 'shrink-0 text-whiteRegular', name), line, count);
    return row;
  }

  // The game's status filter, by the label on its button. Extras have no duplicates or exclusives.
  const STATUS_LABELS = {
    All: 'all', Todas: 'all', Owned: 'owned', Obtidas: 'owned', Missing: 'missing', Faltando: 'missing',
    Duplicates: 'none', Repetidas: 'none', Exclusives: 'none', Exclusivas: 'none'
  };

  function shownStatus(dialog) {
    const label = [...dialog.querySelectorAll('button[aria-haspopup="menu"]')]
      .map((button) => button.textContent.trim()).find((text) => STATUS_LABELS[text]);
    return STATUS_LABELS[label] || 'all';
  }

  // As in the game, a filter hides cards while the counts stay those of the whole category or group.
  function buildExtras(status, watcher, onPick) {
    const list = element('div', 'grid content-start pb-2');
    const title = element('div', 'flex items-center gap-2 pt-3');
    title.style.paddingInline = '8px';
    const line = element('div', 'separator my-0 min-w-0 flex-1');
    line.setAttribute('role', 'none');
    title.append(line, element('span', 'shrink-0 text-whiteBrightest', t('extras')), line.cloneNode());
    list.appendChild(title);
    // Outfits are drawn in your own colours.
    const look = globalThis.state?.player?.getSnapshot?.()?.context || {};
    const language = api?.i18n?.getLocale?.()?.startsWith('pt') ? 'pt' : 'en';
    const found = getHiddenCards();
    const isShown = (card) => status === 'all' || ownsExtra(card) === (status === 'owned');
    EXTRA_CATEGORIES.filter((category) => found[category].some(isShown)).forEach((category) => {
      list.appendChild(buildExtraHeader(category, found[category]));
      // Subgroup name -> its cards, in the order found.
      const groups = new Map();
      found[category].forEach((card) => {
        const name = cardGroup(card)?.name?.[language] || (card.data.metadata || card.data).group || '';
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(card);
      });
      groups.forEach((members, name) => {
        const visible = members.filter(isShown);
        if (!visible.length) return;
        if (name) list.appendChild(buildExtraSeparator(name, members));
        const grid = element('div', 'flex flex-wrap gap-1 py-0.5');
        grid.style.paddingInline = '8px';
        grid.append(...visible.map((card) => {
          const shown = withProgress(card);
          const button = element('button', 'group focus-style-visible size-fit');
          button.type = 'button';
          button.dataset.highlighted = 'false';
          button.appendChild(extraSlot(shown, look, watcher));
          button.addEventListener('dblclick', () => cardAction(card)?.());
          button.addEventListener('click', () =>
            onPick(button, shown, look, { number: members.indexOf(card) + 1, total: members.length }));
          return button;
        }));
        list.appendChild(grid);
      });
    });
    return list;
  }

  // The preview takes the place of the game's in its column; narrow layouts have none and open a dialog.
  function pickExtra(button, card, look, position) {
    const column = button.closest('.frame-pressed-1.surface-dark.relative.min-h-0')?.nextElementSibling || null;
    if (extraPick) extraPick.button.dataset.highlighted = 'false';
    else extraPick = { nativeKey: selected?.key, column };
    extraPick.button = button;
    button.dataset.highlighted = 'true';
    const name = cardName(card);
    const preview = buildExtraPreview(card, look, name, position, !!column);
    if (!column) {
      openPreviewDialog(preview, name);
    } else {
      if (!extraPick.holder) {
        extraPick.holder = element('div', 'grid min-h-0 content-start');
        extraPick.holder.setAttribute('data-better-codex-extra-preview', '');
        // Takes both rows of the game's column, so a long ability text scrolls inside the card.
        extraPick.holder.style.cssText = 'grid-row:1 / -1;grid-template-rows:minmax(0,1fr);';
        column.appendChild(extraPick.holder);
        column.setAttribute('data-better-codex-picked', '');
      }
      extraPick.holder.replaceChildren(preview);
    }
    sync();
  }

  // Back to the game's own selected card.
  function unpickExtra() {
    if (!extraPick) return;
    const { button, column, holder } = extraPick;
    extraPick = null;
    closePreviewDialog();
    unmountRecords();
    holder?.remove();
    column?.removeAttribute('data-better-codex-picked');
    button.dataset.highlighted = 'false';
    // React only writes what changed, so the frame taken off its selected card is put back from its props.
    document.querySelectorAll('[data-entry-key^="codex:"]').forEach((entry) => {
      const props = entry[Object.keys(entry).find((key) => key.startsWith('__reactProps$'))];
      if (props) entry.dataset.highlighted = String(!!props['data-highlighted']);
    });
  }

  // While an Extras card is picked the game's selected card loses its frame, also when it is scrolled back
  // into the list. Another selected card means the arrow keys moved the game's selection.
  function keepExtraPick(dialog, column) {
    if (!extraPick) return;
    if (extraPick.column !== column) return unpickExtra();
    const entry = dialog.querySelector('[data-entry-key^="codex:"][data-highlighted="true"]');
    if (!entry) return;
    const key = entry.dataset.entryKey;
    if (extraPick.nativeKey && extraPick.nativeKey !== key) return unpickExtra();
    extraPick.nativeKey = key;
    entry.dataset.highlighted = 'false';
  }

  function removeExtras() {
    unpickExtra();
    extrasOpen = false;
    extrasCategory = '';
    extrasJump = null;
    if (!extrasTail) return;
    const { view, viewport, observer: watcher } = extrasTail;
    extrasTail = null;
    viewport.removeEventListener('scroll', trackExtras);
    viewport.closest('[data-better-codex-tail]')?.removeAttribute('data-better-codex-tail');
    watcher.disconnect();
    view.remove();
  }

  // The Extras follow the game's cards in its own scroll area. Its virtual list only sizes its own box, so
  // what comes after that box scrolls along. Not shown for a search, as hidden cards are not searched.
  function syncExtras(dialog, query) {
    const panel = dialog.querySelector('.frame-pressed-1.surface-dark.relative.min-h-0');
    const content = panel && listContent(panel);
    if (!content || query || partnersView) return removeExtras();
    const status = shownStatus(dialog);
    const flags = ownedFlags();
    const hasCards = { all: !!flags, owned: flags.includes('1'), missing: flags.includes('0') }[status];
    if (!hasCards) return removeExtras();
    const key = `${status}:${flags}`;
    if (extrasTail?.view.parentElement !== content || extrasTail.key !== key) {
      removeExtras();
      ensureStyle();
      const watcher = createDrawObserver();
      const view = element('div', '');
      // The content box sizes itself to its children; without this the rows would never wrap.
      view.style.contain = 'inline-size';
      view.appendChild(buildExtras(status, watcher, pickExtra));
      content.appendChild(view);
      panel.setAttribute('data-better-codex-tail', '');
      extrasTail = { view, viewport: content.parentElement, observer: watcher, key };
      extrasTail.viewport.addEventListener('scroll', trackExtras, { passive: true });
      trackExtras();
    }
    keepExtraPick(dialog, panel.nextElementSibling);
  }

  const extrasHeaders = () => [...extrasTail.view.querySelectorAll('[data-better-codex-header]')];

  // Marks the Extras button and its category while the list is scrolled to them, as the game's own do.
  function trackExtras() {
    if (!extrasTail) return;
    const { view, viewport } = extrasTail;
    const { scrollTop, clientHeight, scrollHeight } = viewport;
    const line = viewport.getBoundingClientRect().top + 8;
    const isPast = (node) => node.getBoundingClientRect().top <= line;
    if (extrasJump && Math.abs(scrollTop - extrasJump.top) > 1) extrasJump = null;
    const atEnd = scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 1;
    const open = !!extrasJump || atEnd || isPast(view);
    let category = '';
    if (open) {
      const headers = extrasHeaders();
      const header = atEnd ? headers.at(-1) : headers.findLast(isPast) || headers[0];
      category = extrasJump?.category || header.dataset.betterCodexHeader;
    }
    if (open === extrasOpen && category === extrasCategory) return;
    const opened = open && !extrasOpen;
    extrasOpen = open;
    extrasCategory = category;
    const dialog = view.closest('[role="dialog"]');
    if (!dialog) return;
    syncExtrasButton(dialog, '');
    if (opened) dialog.querySelector('[data-better-codex-extras-row]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // To the top of the Extras, or to one of their categories.
  function scrollToExtras(category) {
    if (!extrasTail) return;
    const { view, viewport } = extrasTail;
    const headers = extrasHeaders();
    const header = headers.find((node) => node.dataset.betterCodexHeader === category);
    viewport.scrollTop += (header || view).getBoundingClientRect().top - viewport.getBoundingClientRect().top;
    extrasJump = { top: viewport.scrollTop, category: (header || headers[0]).dataset.betterCodexHeader };
    trackExtras();
  }

  // While the list is at the Extras their categories are listed as the game lists its groups: below the
  // button in the sidebar, or in a row of their own on narrow layouts. The buttons carry no data-section,
  // which handleClick reads.
  function syncExtrasMenu(parent, sidebar) {
    let menu = parent.querySelector('[data-better-codex-extras-menu]');
    if (!extrasOpen) return menu?.remove();
    if (menu?.dataset.key !== extrasTail.key) {
      menu?.remove();
      menu = element('div', sidebar ? 'grid gap-px p-1.5 pb-[3px] pt-0.5 animate-in fade-in slide-in-from-top-1'
        : 'hide-scrollbar frame-pressed-1 surface-dark flex h-[22px] items-center gap-0.5 overflow-x-auto px-0.5');
      menu.setAttribute('data-better-codex-extras-menu', '');
      menu.dataset.key = extrasTail.key;
      const found = getHiddenCards();
      menu.append(...extrasHeaders().map(({ dataset: { betterCodexHeader: category } }) => {
        const button = element('button', sidebar
          ? "focus-style-visible pixel-font-14 flex items-center gap-1 text-left text-whiteDark hover:text-whiteRegular data-[active='true']:text-whiteBrightest lg:py-px"
          : "focus-style-visible pixel-font-14 shrink-0 whitespace-nowrap px-1.5 py-px text-whiteDark data-[active='true']:bg-whiteDarkest data-[active='true']:text-whiteBrightest");
        button.type = 'button';
        button.dataset.extra = category;
        button.append(element('span', 'truncate', t(category)));
        if (sidebar) {
          const owned = found[category].filter(ownsExtra).length;
          const count = element('span', 'ml-auto shrink-0', `${owned}/${found[category].length}`);
          if (owned >= found[category].length) count.style.color = MAXED_COLOR;
          button.append(count);
        }
        button.addEventListener('click', () => scrollToExtras(category));
        return button;
      }));
      parent.appendChild(menu);
    }
    [...menu.children].forEach((button) => {
      const active = String(button.dataset.extra === extrasCategory);
      if (button.dataset.active === active) return;
      button.dataset.active = active;
      if (!sidebar && active === 'true') button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }

  // Narrow layouts name the shown category beside the icons.
  function syncExtrasTitle(row, text) {
    let title = row.querySelector('[data-better-codex-extras-title]');
    if (!extrasOpen) return title?.remove();
    if (!title) {
      title = element('div', 'pixel-font-14 flex min-w-0 flex-1 items-baseline gap-1');
      title.setAttribute('data-better-codex-extras-title', '');
      title.append(element('span', 'ml-auto truncate pl-0.5 text-whiteBrightest', t('extras')), element('span', 'shrink-0 text-whiteDark'));
      row.appendChild(title);
    }
    if (title.lastChild.textContent !== text) title.lastChild.textContent = text;
  }

  // The game keeps its last category selected at the Extras, as it does not know them. Its data-active only
  // styles, and aria-current keeps the game's own value to restore. Its groups and title are hidden by the
  // style, through the mark on the window.
  function syncGameSelection(dialog, inExtras) {
    dialog.toggleAttribute('data-better-codex-in-extras', inExtras);
    dialog.querySelectorAll('button[data-category]').forEach((button) => {
      const active = String(!inExtras && button.getAttribute('aria-current') === 'true');
      if (button.dataset.active !== active) button.dataset.active = active;
    });
  }

  // One wrapper at the end of the sidebar, shaped like the ones around the game's category buttons.
  // Narrow layouts have no sidebar, only a row of category icons, so there it is one more icon.
  // Offered only with an empty search box: hidden cards are not searched.
  function syncExtrasButton(dialog, query) {
    const sibling = dialog.querySelector('button[data-category="backpack"]');
    if (!sibling) return;
    const sidebar = sibling.closest('nav');
    let button = dialog.querySelector('[data-better-codex-extras]');
    if (!button) {
      button = element('button', sibling.className);
      button.type = 'button';
      button.setAttribute('data-better-codex-extras', '');
      const base = window.BESTIARY_EXTENSION_BASE_URL;
      const image = icon(base ? `${base}assets/icons/icon-32.png` : '/assets/icons/codex.png', '');
      image.className = 'pixelated shrink-0';
      image.width = image.height = 16;
      // The file is padded (art 22x21 of 32x32): pull the padding in, so it takes 11x11 like the others.
      image.style.margin = '-2px -2.5px -3px';
      button.appendChild(image);
      if (sidebar) {
        button.append(element('span', 'truncate', t('extras')), element('span', 'pixel-font-14 ml-auto shrink-0 text-whiteDark'));
      } else {
        button.setAttribute('aria-label', t('extras'));
      }
      button.addEventListener('click', () => {
        closePartners();
        sync();
        scrollToExtras();
      });
      const wrapper = element('div', sidebar ? 'grid gap-px' : 'flex shrink-0');
      wrapper.setAttribute('data-better-codex-extras-row', '');
      wrapper.appendChild(button);
      (sidebar || sibling.parentElement).appendChild(wrapper);
    }
    const display = query ? 'none' : '';
    if (button.parentElement.style.display !== display) button.parentElement.style.display = display;
    // As the game's own, off when the status filter leaves it no cards.
    const disabled = !extrasTail && !partnersView;
    if (button.disabled !== disabled) button.disabled = disabled;
    const active = String(extrasOpen);
    if (button.dataset.active !== active) button.dataset.active = active;
    syncGameSelection(dialog, extrasOpen);

    const flags = ownedFlags();
    const text = `${flags.replaceAll('0', '').length}/${flags.length}`;
    if (!sidebar) {
      // Icons, inside the row they share with the title, inside the box that also holds the group row.
      const row = sibling.parentElement.parentElement;
      syncExtrasTitle(row, `(${text})`);
      syncExtrasMenu(row.parentElement, false);
      return;
    }
    syncExtrasMenu(button.parentElement, true);
    const count = button.lastElementChild;
    // Written only on change, as writing it is itself a DOM mutation.
    if (count.textContent === text) return;
    count.textContent = text;
    count.style.color = flags && !flags.includes('0') ? MAXED_COLOR : '';
  }

  // Clicks on the game's own controls, seen before the game handles them.
  function handleClick(event) {
    const button = event.target.closest?.('button[data-category], button[data-section]');
    const inCodex = button?.closest('[role="dialog"]')?.querySelector(`#${SEARCH_ID}`);
    // Its category and group buttons, and its status filter, whose menu is outside the window, close the partners.
    if (partnersView && (inCodex || event.target.closest?.('[role="menuitemcheckbox"]'))) {
      closePartners();
      return sync();
    }
    if (inCodex) {
      extrasJump = null;
      trackExtras();
    }
    if (event.target.closest?.('[data-entry-key^="codex:"]')) unpickExtra();
  }

  function syncResult(dialog, query) {
    const panel = dialog.querySelector('.frame-pressed-1.surface-dark.relative.min-h-0');
    if (partnersView && panel) return partnersView === 'list' ? showPartners(dialog, panel) : showPartner(dialog, panel, partnersView);
    const list = panel?.querySelector('[data-radix-scroll-area-viewport] > div > div');
    // Only when the game has no cards to show, and only where trading is offered.
    if (!query || !list || list.childElementCount || !dialog.querySelector(TRADES_BUTTON)) return removeResult();
    const key = query.toLowerCase();
    const known = players.get(key);
    if (known && key !== shownKey && Date.now() - known.at > PLAYER_TTL) {
      players.delete(key);
      // Or scheduleLookup would take it for the lookup already made.
      lookupQuery = '';
    }
    if (!players.has(key)) {
      scheduleLookup(query);
      if (pendingLookup !== query) return removeResult();
      return showSearching(panel, query);
    }
    const { player } = players.get(key);
    if (!player || isOwnName(player.name)) return removeResult();
    showResult(dialog, panel, player);
    shownKey = key;
  }

  // =======================
  // Auto-find cards: the players with most of your missing cards
  // =======================

  // Players loaded and card lookups sent per press of the button, at most.
  const PARTNERS_MAX = 15;
  const PARTNER_LOOKUPS_MAX = 30;
  const PARTNER_FAILURES_MAX = 3;
  const PARTNER_PREVIEWS = 5;
  const PARTNERS_RATE_WAIT = 10500;
  // The game's own columns with the last one, 232px there, just wide enough for four cards and a scrollbar.
  const PARTNERS_COLUMNS = '176px minmax(0, 1fr) 172px';

  function ownCodex() {
    return globalThis.state?.player?.getSnapshot?.()?.context?.codex;
  }

  // 'category:id' of the tradable cards you have no copy of.
  function missingTradable() {
    return [...(getTradableCards() || [])].filter((key) => !ownsCard(...key.split(':')));
  }

  // A partner's trade comparison, made again only once your own Codex changed.
  function partnerCards(entry) {
    const codex = ownCodex();
    if (entry.codex !== codex) {
      entry.codex = codex;
      entry.cards = tradeCards(entry.player) || { missing: [], gettable: [] };
      entry.wants = entry.cards.missing.filter((card) => card.canGive).length;
      entry.node = null;
    }
    return entry.cards;
  }

  // The missing cards at least one found partner has a spare of.
  // Kept until a player is added or your Codex changes, as the gold marks ask on every DOM change.
  function coveredCards() {
    if (!partners) return new Set();
    const codex = ownCodex();
    if (partners.covered?.count !== partners.entries.length || partners.covered.codex !== codex) {
      partners.covered = {
        count: partners.entries.length,
        codex,
        keys: new Set(partners.entries.flatMap((entry) => partnerCards(entry).gettable.map((card) => `${card.category}:${card.id}`)))
      };
    }
    return partners.covered.keys;
  }

  // Whether the last search left missing cards nobody was looked up for, so pressing again goes on with those.
  function partnersLeft() {
    if (!partners || !partnersFresh()) return false;
    const covered = coveredCards();
    return !!nextLookup(partners, covered) || !!nextPartner(partners, covered);
  }

  // The next card to look up. With few cards missing also those a found partner has, so every holder is known.
  function nextLookup(run, covered) {
    return run.queue.find((key) => (run.all || !covered.has(key)) && !ownsCard(...key.split(':')));
  }

  // The next holder to load. With every card looked up: whoever has most cards nobody found so far has, then most
  // of your cards. Otherwise the one with most cards you need, among those with a card nobody found so far has.
  function nextPartner(run, covered) {
    const holders = [...run.candidates.values()].filter((holder) => !run.tried.has(holder.id)).map((holder) => {
      const keys = holder.keys.filter((key) => !ownsCard(...key.split(':')));
      return { ...holder, total: keys.length, fresh: keys.filter((key) => !covered.has(key)).length };
    });
    if (run.all) return holders.filter((holder) => holder.total).sort((a, b) => b.fresh - a.fresh || b.total - a.total || b.need - a.need)[0];
    return holders.filter((holder) => holder.fresh).sort((a, b) => b.need - a.need)[0];
  }

  // Whether the last search is this account's and recent enough to show again.
  function partnersFresh() {
    return !!partners && partners.owner === globalThis.state?.player?.getSnapshot?.()?.context?.name &&
      (partners.running || Date.now() - partners.at < PLAYER_TTL);
  }

  function stopPartners() {
    if (!partners?.running) return;
    partners.running = false;
    partners.at = Date.now();
    partners.version++;
  }

  // One request through the budget all mods share, waiting out a rate limit twice. Null once the search was stopped.
  async function partnerRequest(run, request) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await window.BAProfileApi.schedule(() => (run.running ? request() : null));
      } catch (error) {
        if (error.status !== 429 || attempt >= 2) throw error;
        const wait = Math.max(PARTNERS_RATE_WAIT, error.retryAfterMs || 0);
        console.warn('[Better Codex] Partner search rate limited, waiting', wait / 1000, 's');
        await new Promise((resolve) => setTimeout(resolve, wait));
        if (!run.running) return null;
      }
    }
  }

  // With few cards missing, looks up the holders of all of them and then loads the best ones.
  // With many that would be too many requests, so it takes turns: the holders of one card, then the one of them who
  // has most cards you need. That profile shows everything else they can give, so the next lookup is for a card
  // nobody found so far has.
  async function searchPartners(run) {
    const { queue, candidates, tried } = run;
    const settings = readAuto();
    let lookups = 0;
    let failures = 0;
    const failed = (what, error) => {
      console.warn('[Better Codex] Partner search:', what, 'failed:', error);
      if (error.status === 429 || ++failures >= PARTNER_FAILURES_MAX) throw error;
    };
    while (run.running && run.checked < PARTNERS_MAX) {
      const covered = coveredCards();
      const key = lookups < PARTNER_LOOKUPS_MAX ? nextLookup(run, covered) : undefined;
      if (key) {
        lookups++;
        const [category, id] = key.split(':');
        try {
          const holders = await partnerRequest(run, () => getSpares(`codex:${key}`, { category, [CARD_ID_FIELDS[category]]: Number(id) }));
          if (!run.running) return;
          queue.splice(queue.indexOf(key), 1);
          console.log('[Better Codex] Partner search:', holders.length, 'players have a spare of', key);
          // Players whose offers you always decline are no partners.
          holders.filter((holder) => !isOwnName(holder.name) && playerMode(settings, holder.name, holder.id) !== 'decline').forEach((holder) => {
            const known = candidates.get(holder.id) || { id: holder.id, name: holder.name, need: Number(holder.sparesPlayerMisses) || 0, keys: [] };
            known.keys.push(key);
            candidates.set(holder.id, known);
          });
        } catch (error) {
          if (!run.running) return;
          failed(key, error);
        }
        if (run.all) {
          sync();
          continue;
        }
      }
      const best = nextPartner(run, covered);
      if (!best) {
        if (!key) break;
        continue;
      }
      tried.add(best.id);
      try {
        const known = players.get(best.name.toLowerCase());
        const fresh = known?.player && Date.now() - known.at < PLAYER_TTL;
        const player = fresh ? known.player : await partnerRequest(run, () => fetchPlayer(best.name));
        if (!run.running) {
          tried.delete(best.id);
          return;
        }
        // So searching their name does not load them again.
        if (player && !fresh) players.set(best.name.toLowerCase(), { player, at: Date.now() });
        // Another id means the name changed hands since the lookup.
        if (player?.codexData?.codex && String(player.id) === String(best.id)) run.entries.push({ player });
      } catch (error) {
        if (!run.running || error.status === 429) tried.delete(best.id);
        if (!run.running) return;
        failed(best.name, error);
      }
      run.checked++;
      run.version++;
      sync();
    }
    console.log('[Better Codex] Partner search done:', run.entries.length, 'players,', lookups, 'card lookups,', failures, 'failures');
  }

  // Your missing cards, rarest first, as common ones are often covered along the way. Cards of the same rarity are in
  // random order, so a new search does not ask the same players again.
  function shuffledMissing() {
    const keys = missingTradable();
    for (let i = keys.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [keys[i], keys[j]] = [keys[j], keys[i]];
    }
    const rarities = new Map(Object.entries(getCatalogRows() || {}).filter(([category]) => CATEGORIES.includes(category)).flatMap(([category, rows]) =>
      rows.map((row) => [`${category}:${row.card?.[CARD_ID_FIELDS[category]]}`, cardRarity(row.card || {})])));
    return keys.sort((a, b) => (rarities.get(b) || 0) - (rarities.get(a) || 0));
  }

  // Goes on with the last search while it has cards left, else starts over.
  async function startPartners() {
    const last = partnersLeft() ? partners : null;
    stopPartners();
    // A new object, so what is left of a stopped search cannot go on in it.
    // candidates: holder id -> { id, name, need, keys: the looked-up cards they have }.
    const queue = last ? last.queue : shuffledMissing();
    const run = {
      entries: [], queue, all: queue.length <= PARTNER_LOOKUPS_MAX, cards: queue.length, candidates: new Map(), tried: new Set(), version: 0, ...last,
      running: true, failed: false, checked: 0, at: 0, owner: globalThis.state?.player?.getSnapshot?.()?.context?.name
    };
    partners = run;
    try {
      if (!ownCodex() || !getTradableCards() || !getCatalogRows()) throw new Error('no card data');
      await searchPartners(run);
    } catch (error) {
      console.warn('[Better Codex] Partner search stopped:', error);
      run.failed = true;
    }
    if (disposed || partners !== run) return;
    stopPartners();
    sync();
  }

  function closePartners() {
    if (!partnersView) return;
    partnersView = null;
    removeResult();
  }

  // Empties the game's search box and sets its status filter to All, so going back shows every card.
  function resetFilters() {
    const search = document.getElementById(SEARCH_ID);
    if (search?.value) {
      // React only notices a value set past its own setter.
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(search, '');
      search.dispatchEvent(new Event('input', { bubbles: true }));
    }
    for (const button of search?.closest('[role="dialog"]')?.querySelectorAll('button[aria-haspopup="menu"]') || []) {
      let fiber = button[Object.keys(button).find((key) => key.startsWith('__reactFiber$'))];
      for (; fiber; fiber = fiber.return) {
        const { status, onStatusChange } = fiber.memoizedProps || {};
        if (typeof onStatusChange !== 'function') continue;
        if (status !== 'all') onStatusChange('all');
        return;
      }
    }
    console.warn('[Better Codex] Status filter not reset: not found in the Codex dialog');
  }

  // From a partner's cards back to the list, and from the list to the game's cards. A running search goes on.
  function leavePartners() {
    if (partnersView === 'list') closePartners();
    else partnersView = 'list';
    sync();
  }

  // The footer button: opens the list.
  function openPartners() {
    // Before the list opens, as typing in the search box closes it.
    resetFilters();
    partnersView = 'list';
    if (!partnersFresh()) startPartners();
    sync();
  }

  // The button in the list: stops the running search, or goes on with it.
  function pressSearch() {
    if (partners?.running) stopPartners();
    else startPartners();
    sync();
  }

  // Back takes the place of the footer's own buttons while partners are shown.
  function paintPartnersFooter(dialog) {
    const [group, button] = packNodes;
    const [packsButton, backButton] = group.children;
    // Only your own Codex offers trades.
    const canTrade = !!dialog.querySelector(TRADES_BUTTON);
    [[packsButton, !partnersView], [backButton, !!partnersView], [button, !partnersView && canTrade]].forEach(([node, shown]) => {
      if (node.style.display !== (shown ? '' : 'none')) node.style.display = shown ? '' : 'none';
    });
    if (!partnersView) paintSearchButton(button, 'blue');
  }

  // The footer button and the one in the list both show the progress of a running search.
  function paintSearchButton(button, idleColor = null) {
    const looking = partners?.all && nextLookup(partners);
    const text = partners?.running ? looking
      ? t('partnersLooking').replace('{count}', partners.cards - partners.queue.length).replace('{total}', partners.cards)
      : t('partnersChecking').replace('{count}', partners.checked).replace('{total}', partners.all
        ? Math.min(PARTNERS_MAX, partners.checked + [...partners.candidates.keys()].filter((id) => !partners.tried.has(id)).length) : PARTNERS_MAX)
      : t(partnersView !== 'list' ? 'findPartners' : partnersLeft() ? 'partnersMore' : 'partnersAgain');
    // Written only on change, as writing it is itself a DOM mutation.
    if (button.textContent === text) return;
    button.textContent = text;
    paintButton(button, partners?.running ? 'green' : idleColor);
  }

  function buildPartnerRow(entry, dialog) {
    const { player, wants } = entry;
    const { gettable } = entry.cards;
    const row = element('div', 'frame-1 surface-regular flex flex-wrap items-center gap-2 p-1');
    const portrait = element('div', 'container-slot surface-darker grid size-[34px] shrink-0 place-items-center overflow-hidden');
    const canvas = sizedCanvas();
    drawOutfit(canvas, player);
    portrait.appendChild(canvas);
    const text = element('div', 'grid min-w-0');
    text.style.width = '130px';
    const need = element('span', 'pixel-font-14', t('youNeed').replace('{count}', gettable.length));
    need.style.color = CAN_GET;
    const want = element('span', 'pixel-font-14 text-whiteDark', wants ? t('partnersWant').replace('{count}', wants) : t('partnersWantNone'));
    if (wants) want.style.color = CAN_GIVE;
    // Their cards, not their profile: that is linked from the page with their cards.
    const name = element('button', 'action-link truncate text-left', player.name);
    name.type = 'button';
    name.title = t('partnersView');
    name.style.cssText = 'justify-self:start;max-width:100%;';
    name.addEventListener('click', () => {
      partnersView = player;
      sync();
    });
    text.append(name, need, want);
    const cards = element('div', 'flex items-center gap-1');
    // The best cards, without a copy count, as that is on the next page.
    const best = [...gettable].sort((a, b) => cardRarity(b.data) - cardRarity(a.data)).slice(0, PARTNER_PREVIEWS);
    cards.append(...best.map((card) => buildWantedSlot(buildSlot({ ...card, copies: 0 }, player), card, player)));
    if (gettable.length > best.length) cards.appendChild(element('span', 'pixel-font-14 text-whiteDark', `+${gettable.length - best.length}`));
    const button = blueButton(dialog, t('trade'), () => openFullTrade(player));
    button.classList.add('ml-auto');
    row.append(portrait, text, cards, button);
    return row;
  }

  // The missing cards as a grid. In a column of its own it scrolls, else it is as high as its cards.
  function buildMissingBox(dialog, column) {
    const grid = element('div', 'flex flex-wrap gap-1 p-1');
    const trackAll = buildTrackAll(dialog, grid);
    if (!column) {
      const box = element('div', 'grid gap-1 pt-1');
      const heading = element('div', 'flex items-center justify-between gap-2 px-1');
      heading.append(element('span', 'text-whiteBrightest', t('partnersMissing')), trackAll);
      box.append(heading, grid);
      return { box, grid, trackAll };
    }
    const box = element('div', 'frame-pressed-1 surface-dark');
    box.style.cssText = 'grid-row:1/-1;display:flex;flex-direction:column;min-height:0;';
    const title = element('span', 'truncate p-1.5 text-whiteBrightest', t('partnersMissing'));
    title.style.flexShrink = '0';
    const scroll = window.BAPanelStyle.scrollArea(grid);
    scroll.style.flex = '1';
    scroll.style.minHeight = '0';
    trackAll.style.cssText += 'flex-shrink:0;margin:0 4px 4px;';
    box.append(title, trackAll, scroll);
    return { box, grid, trackAll };
  }

  // Cards nobody found so far has are dimmed. The slots are made again only when you miss other cards.
  function fillMissing(missingBox) {
    const { grid, trackAll } = missingBox;
    const missing = new Set(missingTradable());
    const keys = [...missing].join();
    if (grid.betterCodexKeys !== keys) {
      grid.betterCodexKeys = keys;
      const rows = getCatalogRows() || {};
      const look = globalThis.state?.player?.getSnapshot?.()?.context || {};
      grid.replaceChildren(...CATEGORIES.flatMap((category) => (rows[category] || []).flatMap((row) => {
        const id = row.card?.[CARD_ID_FIELDS[category]];
        if (!missing.has(`${category}:${id}`)) return [];
        const slot = buildSlot({ category, id, group: row.group, data: row.card, copies: 0 }, look);
        return [buildMissingSlot(slot, { category, id, data: row.card }, missingBox)];
      })));
    }
    const covered = coveredCards();
    // Only the card, so the exclamation mark on its button stays bright.
    [...grid.children].forEach((button) => { button.firstElementChild.style.opacity = covered.has(button.dataset.missing) ? '' : '0.35'; });
    // Each card is asked for every five minutes, so not with a long list. Switching off always works.
    trackAll.betterCodexPaint();
    const tooMany = missing.size > PARTNER_LOOKUPS_MAX && trackAll.getAttribute('aria-pressed') !== 'true';
    trackAll.disabled = !missing.size || tooMany;
    trackAll.style.opacity = trackAll.disabled ? '0.5' : '';
    trackAll.title = tooMany ? t('trackAllLimit').replace('{count}', PARTNER_LOOKUPS_MAX) : t('trackHint');
  }

  // Takes the place of the game's list, with the missing cards in its preview column, or below the list where the
  // window has no such column. The game's nodes are only hidden.
  function showPartners(dialog, panel) {
    const content = listContent(panel);
    if (!content || !partners) return;
    const column = panel.nextElementSibling;
    let view = resultNodes[0];
    if (view?.parentElement !== content || !view.dataset.partners || view.betterCodexMissing.box.parentElement !== (column || view)) {
      removeResult();
      drawObserver = createDrawObserver();
      partners.entries.forEach((entry) => { entry.node = null; });
      view = element('div', 'flex flex-col gap-1 p-1.5');
      view.dataset.partners = 'true';
      view.betterCodexMissing = buildMissingBox(dialog, column);
      view.betterCodexSearch = blueButton(dialog, '', pressSearch);
      view.betterCodexSearch.classList.add('ml-auto');
      openView(content, view);
      const { box } = view.betterCodexMissing;
      (column || view).appendChild(box);
      if (column) {
        resultNodes.push(box);
        partnersGrid = panel.parentElement;
        partnersGrid.style.gridTemplateColumns = PARTNERS_COLUMNS;
      }
    }
    hideOthers([...content.children, ...Array.from(panel.children).slice(1), ...(column?.children || [])]);

    paintSearchButton(view.betterCodexSearch);
    const codex = ownCodex();
    if (view.betterCodexRun === partners && view.betterCodexVersion === partners.version && view.betterCodexOwn === codex) return;
    Object.assign(view, { betterCodexRun: partners, betterCodexVersion: partners.version, betterCodexOwn: codex });
    // Most cards you need first, but players who want none of your spares last.
    const rows = partners.entries.filter((entry) => partnerCards(entry).gettable.length)
      .sort((a, b) => !!b.wants - !!a.wants || b.cards.gettable.length - a.cards.gettable.length || b.wants - a.wants);
    const heading = element('div', 'flex flex-wrap items-center gap-x-2 gap-y-1 px-1');
    heading.append(
      element('span', 'text-whiteBrightest', t('partnersTitle')),
      element('span', 'pixel-font-14 text-whiteDark', t('partnersCover')
        .replace('{count}', coveredCards().size).replace('{total}', missingTradable().length)),
      view.betterCodexSearch
    );
    const nodes = [heading, ...rows.map((entry) => (entry.node ||= buildPartnerRow(entry, dialog)))];
    const status = partners.failed ? 'searchFailed' : rows.length ? '' : partners.running ? 'searching' : 'noPlayers';
    if (status) nodes.push(element('div', 'pixel-font-14 text-center text-whiteDark', t(status)));
    if (!column) nodes.push(view.betterCodexMissing.box);
    // Stays at the bottom of the panel, under a short list and over a long one.
    const credit = element('div', 'surface-dark pixel-font-14 text-right text-whiteDark');
    credit.style.cssText = 'position:sticky;bottom:0;z-index:1;margin:auto -6px -6px;padding:2px 10px 4px;';
    const [before, after] = t('partnersCredit').split('{name}');
    credit.append(before, profileLink('Orw'), after);
    nodes.push(credit);
    view.style.minHeight = `${content.closest('[data-radix-scroll-area-viewport]')?.clientHeight || 0}px`;
    view.replaceChildren(...nodes);
    fillMissing(view.betterCodexMissing);
  }

  // The view of a searched player, but over a game list that has cards in it.
  function showPartner(dialog, panel, player) {
    showResult(dialog, panel, player);
    hideOthers([...listContent(panel).children, ...Array.from(panel.nextElementSibling?.children || []).slice(1)]);
  }

  // =======================
  // Who has the selected card
  // =======================

  function removeSpares() {
    clearTimeout(sparesTimer);
    ['position', 'max-height', 'overflow-y'].forEach((name) => sparesNode?.parentElement?.style.removeProperty(name));
    sparesNode?.remove();
    sparesNode = null;
  }

  async function fetchSpares(card) {
    return (await trpcData(await trpc('trade.findSpares', { card }))) || [];
  }

  // Cached for 30s, like the game's own search.
  function getSpares(key, card) {
    const cached = spares.get(key);
    if (cached && Date.now() - cached.at < 30000) return cached.request;
    const request = fetchSpares(card);
    spares.set(key, { at: Date.now(), request });
    request.catch(() => spares.delete(key));
    return request;
  }

  function buildSpareRow(dialog, holder, card) {
    const row = element('div', 'frame-1 surface-regular flex items-center gap-1.5 p-1');
    const canvas = sizedCanvas();
    canvas.classList.add('shrink-0');
    drawOutfit(canvas, holder.look);
    const text = element('div', 'grid min-w-0');
    text.append(
      shortProfileLink(holder.name),
      element('span', 'pixel-font-14 text-whiteDark', t('youNeed').replace('{count}', holder.sparesPlayerMisses))
    );
    const button = blueButton(dialog, t('trade'), () => openTradeWith(holder, [card]));
    button.classList.add('ml-auto');
    row.append(canvas, text, button);
    return row;
  }

  // =======================
  // Tracked cards: a toast when someone has a spare
  // =======================

  // Cards you now own are dropped on every read, as they no longer have a toggle to untick.
  function readTracked() {
    if (!trackedCache) {
      try {
        trackedCache = JSON.parse(localStorage.getItem(TRACKED_KEY)) || {};
      } catch (error) {
        console.warn('[Better Codex] Tracked cards unreadable:', error);
        return {};
      }
    }
    const tracked = trackedCache;
    const owned = Object.keys(tracked).filter((key) => ownsCard(...key.split(':').slice(1)));
    if (owned.length) {
      owned.forEach((key) => {
        console.log('[Better Codex] You now own', tracked[key].name, '- no longer tracked');
        delete tracked[key];
      });
      writeTracked(tracked);
    }
    return tracked;
  }

  function writeTracked(tracked) {
    trackedCache = tracked;
    localStorage.setItem(TRACKED_KEY, JSON.stringify(tracked));
  }

  // Another tab changed storage (a null key means it was cleared).
  function handleStorage(event) {
    if (event.key === TRACKED_KEY || event.key === null) trackedCache = null;
  }

  // Copies you really have: Outfiter's "unlock all" writes outfits and mounts you lack into the Codex.
  function myCopies(category, id) {
    if (window.Outfiter?.isAdded?.(category, id)) return 0;
    return globalThis.state?.player?.getSnapshot?.()?.context?.codex?.[category]?.[id] || 0;
  }

  function ownsCard(category, id) {
    return myCopies(category, id) > 0;
  }

  // The tracked-card toast, with the card name in its rarity color (plain text when the rarity is unknown).
  function availableMessage(name, rarity, players) {
    const text = t('available').replace('{players}', players);
    if (!RARITY_COLORS[rarity]) return text.replace('{card}', name);
    const root = element('span', '');
    text.split('{card}').forEach((part, index) => {
      if (index) {
        const card = element('span', '', name);
        card.style.color = `rgb(${RARITY_COLORS[rarity]})`;
        root.appendChild(card);
      }
      root.append(part);
    });
    return root;
  }

  // One request per tracked card, spaced out. A holder is announced once, and again only if their
  // spare was gone in between.
  async function checkTracked() {
    if (checkingTracked) return;
    checkingTracked = true;
    try {
      const done = new Set();
      for (;;) {
        // Read each round, so a card ticked during a long run is checked in it.
        const next = Object.entries(readTracked()).find(([key]) => !done.has(key));
        if (!next) break;
        const [key, { card, name }] = next;
        done.add(key);
        const pause = lastTrackedRequest + TRACK_GAP - Date.now();
        if (pause > 0) await new Promise((resolve) => setTimeout(resolve, pause));
        if (disposed) return;
        lastTrackedRequest = Date.now();
        let holders;
        try {
          holders = await window.BAProfileApi.schedule(() => fetchSpares(card));
        } catch (error) {
          if (error.status === 429) {
            // Rate limited: the other cards would be refused too. Stop and retry the whole round later.
            rateLimitedDelay = Math.max(RATE_LIMIT_RETRY, error.retryAfterMs || 0);
            console.warn('[Better Codex] Tracked card check rate limited, retrying in', rateLimitedDelay / 1000, 's');
            return;
          }
          console.warn('[Better Codex] Tracked card check failed:', key, error);
          continue;
        }
        if (disposed) return;
        // Read again, as the card may have been unticked or received while waiting.
        const tracked = readTracked();
        const entry = tracked[key];
        if (!entry) continue;
        const fresh = entry.quiet ? [] : holders.filter((holder) => !entry.seen.includes(holder.id));
        delete entry.quiet;
        entry.seen = holders.map((holder) => holder.id);
        if (fresh.length) {
          window.BAToast?.show({
            mod: MOD_NAME,
            type: 'success',
            duration: TOAST_MS,
            message: availableMessage(name, entry.rarity, fresh.slice(0, 3).map((holder) => holder.name).join(', '))
          });
        }
        writeTracked(tracked);
      }
    } finally {
      checkingTracked = false;
      const dialog = document.getElementById(SEARCH_ID)?.closest('[role="dialog"]');
      if (dialog && !disposed) markTracked(dialog);
    }
  }

  function scheduleTracked(delay) {
    clearTimeout(trackTimer);
    trackTimer = setTimeout(async () => {
      // One failing check must not end the loop for the rest of the session.
      try {
        await checkOffers();
        await saveNewTradeDates();
        await checkTracked();
      } catch (error) {
        console.warn('[Better Codex] Scheduled check failed:', error);
      }
      const delay = rateLimitedDelay || TRACK_INTERVAL;
      rateLimitedDelay = 0;
      if (!disposed) scheduleTracked(delay);
    }, delay);
  }

  function checkWhenLoaded(secondsLeft) {
    if (globalThis.state?.player?.getSnapshot?.()?.context?.loaded || secondsLeft <= 0) {
      return scheduleTracked(0);
    }
    trackTimer = setTimeout(() => checkWhenLoaded(secondsLeft - 1), 1000);
  }

  const STYLE_ID = 'better-codex-style';

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = element('style', '');
    style.id = STYLE_ID;
    const colors = ['#ff5555', '#ff9f43', '#ffe066', '#55e06a', '#55b8ff', '#c07bff', '#ff5555'];
    style.textContent = `@keyframes better-codex-rainbow { ${colors.map((color, index) =>
      `${Math.round((index / (colors.length - 1)) * 100)}% { color: ${color}; }`).join(' ')} }
      button[data-better-codex-on] { animation: better-codex-rainbow 3s linear infinite; }
      /* The game's "No cards found" lies over the list, which still holds the Extras. */
      [data-better-codex-tail] > :nth-child(n + 2),
      [data-better-codex-picked] > :not([data-better-codex-extra-preview]) { display: none !important; }
      /* At the Extras: the game's groups in the sidebar, and its title and group row on narrow layouts. */
      [data-better-codex-in-extras] nav button[data-category] + div,
      [data-better-codex-in-extras] :has(> [data-better-codex-extras-title]) > .pixel-font-14:not([data-better-codex-extras-title]),
      [data-better-codex-in-extras] :has(> [data-better-codex-extras-menu]) > .frame-pressed-1:not([data-better-codex-extras-menu]):not(button) { display: none !important; }
      .better-codex-scroll { scrollbar-width: none; }
      .better-codex-scroll::-webkit-scrollbar { display: none; }
      @keyframes better-codex-found {
        0%, 50%, 100% { transform: none; filter: drop-shadow(0 0 1px #ffe066); }
        15% { transform: translateY(-2px) scale(1.5); filter: drop-shadow(0 0 4px #ffe066); }
        30% { transform: none; }
        40% { transform: translateY(-1px) scale(1.2); }
      }
      [data-better-codex-found] { animation: better-codex-found 1.4s ease-in-out infinite; }
      @media (prefers-reduced-motion: reduce) {
        button[data-better-codex-on] { animation: none; color: #ffe066; }
        [data-better-codex-found] { animation: none; filter: drop-shadow(0 0 3px #ffe066); }
      }`;
    document.head.appendChild(style);
  }

  // The game's exclamation mark (4x9) on the tracked cards of its grid: grey while
  // watching, gold and bouncing once the last check found a spare. Cards a found partner can give are gold too.
  // The missing cards of Auto-find get it only while tracked, as a click switches that.
  function removeMark(mark) {
    mark.parentElement.style.removeProperty('position');
    mark.remove();
  }

  // Appended after the game's own children, and only changed when it differs, as this runs on every
  // DOM change.
  function markTracked(dialog) {
    const tracked = readTracked();
    const covered = partnersFresh() ? coveredCards() : new Set();
    dialog.querySelectorAll('[data-entry-key^="codex:"], [data-missing]').forEach((entry) => {
      const mark = entry.querySelector(':scope > [data-better-codex-mark]');
      const { missing } = entry.dataset;
      const card = missing || entry.dataset.entryKey.slice('codex:'.length);
      const watched = tracked[`codex:${card}`];
      const available = covered.has(card);
      if (missing) entry.setAttribute('aria-pressed', String(!!watched));
      if (!watched && (missing || !available)) {
        if (mark) removeMark(mark);
        return;
      }
      // Only a card you asked to be told about bounces.
      const found = watched?.seen.length > 0;
      const filter = found || available ? '' : 'grayscale(1) brightness(1.1)';
      if (found) ensureStyle();
      if (mark) {
        if (mark.style.filter !== filter) mark.style.filter = filter;
        if (mark.hasAttribute('data-better-codex-found') !== found) mark.toggleAttribute('data-better-codex-found', found);
        return;
      }
      const badge = element('img', 'pixelated pointer-events-none absolute');
      badge.src = '/assets/icons/exclamationmark.png';
      badge.alt = '';
      badge.width = 4;
      badge.height = 9;
      badge.setAttribute('data-better-codex-mark', '');
      badge.style.cssText = 'top:2px;left:3px;z-index:3;';
      badge.style.filter = filter;
      badge.toggleAttribute('data-better-codex-found', found);
      entry.style.position = 'relative';
      entry.appendChild(badge);
    });
  }

  // Switches cards between tracked and not. toggle(tracked, on) changes them.
  function switchTracked(dialog, isOn, toggle) {
    const tracked = readTracked();
    const on = !isOn(tracked);
    toggle(tracked, on);
    writeTracked(tracked);
    markTracked(dialog);
    // Looked up at once, so the mark turns gold without waiting for the next round.
    if (on) checkTracked();
  }

  // A button with the exclamation mark, green while isOn(). toggle(tracked, on) changes the tracked cards.
  function buildTrackButton(dialog, label, isOn, toggle) {
    const button = element('button', dialog.querySelector(TRADES_BUTTON).className);
    button.classList.remove('relative');
    button.type = 'button';
    button.title = t('trackHint');
    const mark = icon('/assets/icons/exclamationmark.png', '');
    mark.width = 4;
    mark.height = 9;
    // The shared icon class lifts it 2px, which leaves this tall, thin mark above the button's centre.
    mark.classList.remove('-translate-y-0.5');
    button.append(mark, label);
    const paint = () => {
      const on = isOn(readTracked());
      paintButton(button, on ? 'green' : null);
      button.setAttribute('aria-pressed', String(on));
      mark.style.filter = on ? '' : 'grayscale(1)';
    };
    button.addEventListener('click', () => {
      switchTracked(dialog, isOn, toggle);
      paint();
    });
    button.betterCodexPaint = paint;
    paint();
    return button;
  }

  function buildTrackToggle(key, card, name, rarity) {
    const dialog = document.getElementById(SEARCH_ID).closest('[role="dialog"]');
    return buildTrackButton(dialog, t('track'), (tracked) => !!tracked[key], (tracked, on) => {
      if (on) tracked[key] = { card, name, rarity, seen: [] };
      else delete tracked[key];
    });
  }

  // Notify me for a card of the missing grid.
  function trackMissing(tracked, on, { category, id, data }) {
    const key = `codex:${category}:${id}`;
    if (!on) delete tracked[key];
    else if (!tracked[key]) {
      tracked[key] = { card: { category, [CARD_ID_FIELDS[category]]: Number(id) }, name: cardName({ category, id, data }), rarity: cardRarity(data), seen: [] };
      // The list already shows who has it, so the first check gives no toast.
      if (coveredCards().has(`${category}:${id}`)) tracked[key].quiet = true;
    }
  }

  // A card of the missing grid: a click switches Notify me for it.
  function buildMissingSlot(slot, card, missingBox) {
    const key = `${card.category}:${card.id}`;
    slot.title = `${slot.title} - ${t('track')}`;
    const button = actionButton(() => {
      switchTracked(button.closest('[role="dialog"]'), (tracked) => !!tracked[`codex:${key}`], (tracked, on) => trackMissing(tracked, on, card));
      // Notify all depends on every card.
      fillMissing(missingBox);
    }, slot);
    button.dataset.missing = key;
    button.betterCodexCard = card;
    return button;
  }

  // Notify me for every card of the missing grid at once.
  function buildTrackAll(dialog, grid) {
    return buildTrackButton(dialog, t('trackAll'),
      (tracked) => !!grid.children.length && [...grid.children].every((button) => tracked[`codex:${button.dataset.missing}`]),
      (tracked, on) => [...grid.children].forEach((button) => trackMissing(tracked, on, button.betterCodexCard)));
  }

  // Where the selected card's holders go: the preview column, or on narrow layouts, which have none,
  // the popup a tapped card opens. null unless the game offers its own card search there, which it
  // only does for cards you can trade for.
  function spareSpot(dialog) {
    const column = dialog.querySelector('.frame-pressed-1.surface-dark.relative.min-h-0')?.nextElementSibling;
    if (column) {
      const box = column.children[1];
      const link = box?.querySelector(':scope > .action-link');
      return link ? { preview: column.firstElementChild, box, link } : null;
    }
    // The popup holds the card and then, as its search, a button.
    for (const popup of document.querySelectorAll('[role="dialog"]')) {
      const box = popup.querySelector(':scope > div > div.justify-items-center');
      if (box?.children[1]?.tagName === 'BUTTON') return { preview: box.firstElementChild, box, link: null };
    }
    return null;
  }

  // Below the game's own search for the card.
  function syncSpares(dialog) {
    const spot = spareSpot(dialog);
    const entry = dialog.querySelector('[data-entry-key^="codex:"][data-highlighted="true"]');
    if (entry) selected = { key: entry.dataset.entryKey, name: entry.firstElementChild?.title };
    const [, category, id] = selected?.key.split(':') || [];
    const field = CARD_ID_FIELDS[category];
    const previewName = spot?.preview?.querySelector('.widget-top span')?.textContent;
    if (!spot || !field || !dialog.querySelector(TRADES_BUTTON) ||
        (selected.name && previewName !== selected.name)) {
      return removeSpares();
    }
    const { box, link } = spot;
    const key = selected.key;
    if (sparesNode?.parentElement === box && sparesNode.dataset.card === key) return;

    removeSpares();
    const wrapper = element('div', 'grid content-start gap-1');
    wrapper.dataset.card = key;
    const node = element('div', 'grid content-start gap-1');
    node.style.overflowY = 'auto';
    node.style.maxHeight = '170px';
    node.appendChild(element('span', 'pixel-font-14 text-right text-whiteDark', t('searching')));
    const card = { category, [field]: Number(id) };
    // Only a card you are missing can be tracked.
    // The game marks the rarity of the preview's name and of the grid entry's border.
    const rarity = Number((spot.preview?.querySelector('[data-rarity]') || entry?.querySelector('[data-rarity]'))?.dataset.rarity) || 0;
    if (!ownsCard(category, id)) wrapper.appendChild(buildTrackToggle(key, card, previewName || selected.name || key, rarity));
    wrapper.appendChild(node);
    sparesNode = wrapper;
    box.appendChild(wrapper);
    if (!link) {
      console.log('[Better Codex] Card search added to the card popup:', key);
      wrapper.style.width = '232px';
      // So the popup scrolls on a short screen instead of running off it.
      box.style.maxHeight = 'calc(100dvh - 16px)';
      box.style.overflowY = 'auto';
    }
    // Laid on the left of the game's "Search for this card" row. It cannot be put inside that row, as
    // the row is React's.
    const toggle = wrapper.querySelector(':scope > button');
    if (toggle && link) {
      box.style.position = 'relative';
      toggle.style.cssText = 'position:absolute;left:0;';
      toggle.style.top = `${link.offsetTop + (link.offsetHeight - toggle.offsetHeight) / 2}px`;
    }
    // A short pause, so stepping through cards doesn't send a request for each.
    sparesTimer = setTimeout(async () => {
      try {
        const holders = await getSpares(key, card);
        if (sparesNode !== wrapper) return;
        console.log('[Better Codex] Players with', key, ':', holders.length);
        node.replaceChildren(...(holders.length
          ? holders.map((holder) => buildSpareRow(dialog, holder, card))
          : [element('span', 'pixel-font-14 text-right text-whiteDark', t('noPlayers'))]));
      } catch (error) {
        console.warn('[Better Codex] Card search failed:', error);
        if (sparesNode === wrapper) node.replaceChildren(element('span', 'pixel-font-14 text-right text-whiteDark', t('searchFailed')));
      }
    }, 400);
  }

  // =======================
  // Auto-accept incoming trade offers
  // =======================

  function readAuto() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(AUTO_KEY)) || {};
    } catch (error) {
      console.warn('[Better Codex] Auto-accept settings unreadable:', error);
    }
    const settings = { ...AUTO_DEFAULTS, ...saved };
    if (!OTHERS_MODES.includes(settings.others)) settings.others = 'rules';
    return settings;
  }

  function writeAuto(changes) {
    localStorage.setItem(AUTO_KEY, JSON.stringify({ ...readAuto(), ...changes }));
  }

  const PLAYER_MODES = ['ignore', 'decline', 'accept'];
  const OTHERS_MODES = ['rules', 'ignore', 'decline'];
  // The most players kept.
  const PLAYERS_KEPT = 200;

  // How long a listed name counts as checked, and the least time between two checks.
  const NAME_CHECK_MS = 24 * 60 * 60 * 1000;
  const NAME_CHECK_GAP = 1000;
  let checkingNames = false;

  // Whether a list entry's name is gone: no such player, or it now belongs to another player (other id).
  // Null when the answer cannot be trusted. Network and server errors throw.
  async function isNameGone(entry) {
    const player = await fetchPlayer(entry.name);
    if (player) return entry.id !== undefined && entry.id !== null && String(player.id) !== String(entry.id);
    // Only a 404 counts, and only while your own profile still loads: a broken profile page must not empty the list.
    if (!unknownNames.has(entry.name.toLowerCase())) return null;
    const own = globalThis.state?.player?.getSnapshot?.()?.context?.name;
    return own && await fetchPlayer(own) ? true : null;
  }

  // Ignore and Decline entries with an id stay after a rename: they still match that player's offers, and
  // dropping them would let auto-accept trade with someone you blocked. Without an id the rule is dead.
  const removableWhenGone = (entry) => entry.mode === 'accept' || entry.id === undefined || entry.id === null;

  // Checks the removable listed names not checked in the last day, one at a time, while keepGoing() holds.
  // onGone(entry) removes one; onChecked(entry) records the time. Stops at the first error.
  async function checkListedNames(keepGoing, onGone, onChecked) {
    if (checkingNames) return;
    checkingNames = true;
    try {
      const due = readAuto().players.filter((entry) => entry?.name && removableWhenGone(entry) && !(Date.now() - entry.checkedAt < NAME_CHECK_MS));
      for (const entry of due) {
        if (!keepGoing()) return;
        const gone = await isNameGone(entry);
        if (disposed) return;
        if (gone !== null) (gone ? onGone : onChecked)(entry);
        await new Promise((resolve) => setTimeout(resolve, NAME_CHECK_GAP));
      }
    } catch (error) {
      console.warn('[Better Codex] Listed name check stopped:', error);
    } finally {
      checkingNames = false;
    }
  }

  // A player is matched by id when both the list entry and the offer carry one, so a renamed player keeps
  // their rule and a new owner of an old name does not inherit it. Otherwise by name, case-insensitive and
  // whole, so "Ann" never matches "Anna". Null: no rule.
  function playerMode(settings, name, id) {
    const wanted = String(name || '').trim().toLowerCase();
    const entry = Array.isArray(settings.players) ? settings.players.find((player) => (
      player?.id !== undefined && id !== undefined && id !== null
        ? String(player.id) === String(id)
        : !!wanted && String(player?.name).trim().toLowerCase() === wanted)) : null;
    return PLAYER_MODES.includes(entry?.mode) ? entry.mode : null;
  }

  // The player's own rule, else what everyone else gets. Null: judged by the rules.
  function offerMode(settings, partner) {
    return playerMode(settings, partner?.name, partner?.id) || (settings.others === 'ignore' || settings.others === 'decline' ? settings.others : null);
  }

  // 'foil', 'plain' or 'unknown'. Two sources are read, the card catalog and the game's own card
  // tables, and a foil in either one counts. Anything that cannot be confirmed is 'unknown'.
  function foilState(category, id, matches, rows) {
    if (!matches.length || matches.some((entry) => typeof entry.card.foil !== 'boolean')) return 'unknown';
    if (matches.some((entry) => entry.card.foil || entry.card.metadata?.foil)) return 'foil';
    if (category === 'monster') {
      try {
        if (globalThis.state?.utils?.getMonster?.(id)?.metadata?.foil) return 'foil';
      } catch (_) {
        // Not every creature card is in this table; the catalog answered above.
      }
    } else {
      const table = getGameLookups().foils?.[category];
      if (!table?.size) return 'unknown';
      if (table.has(id)) return 'foil';
    }
    // Every category has foil cards, so one without any means its flags are no longer being read.
    return rows[category].some((entry) => entry.card?.foil === true) ? 'plain' : 'unknown';
  }

  // The offer's cards on one side with their catalog entries, or the reason they cannot be trusted.
  // Anything not recognised is refused, so a change in the game's data never lets a foil through.
  function resolveSide(items, rows, mayHoldFoil) {
    if (!Array.isArray(items) || !items.length) return { reason: 'unknownCard', detail: `no items (${typeof items})` };
    const cards = new Map();
    let holdsFoil = false;
    for (const item of items) {
      const card = item?.card;
      const field = CARD_ID_FIELDS[card?.category];
      if (item?.type !== 'card' || !field || !Number.isInteger(card[field]) || !Number.isInteger(item.amount) || item.amount < 1 ||
          Object.keys(card).some((key) => key !== 'category' && key !== field)) {
        return { reason: 'unknownCard', detail: `unrecognised item ${JSON.stringify(item)}` };
      }
      // Every entry of the card is looked at, as an id can be listed more than once.
      const matches = rows[card.category]?.filter((entry) => entry.card?.[field] === card[field]) || [];
      const foil = foilState(card.category, card[field], matches, rows);
      if (foil === 'foil' && !mayHoldFoil) return { reason: 'foil' };
      const row = matches[0];
      if (foil === 'unknown' || !Number.isFinite(row.card.rarity)) {
        return { reason: 'unknownCard', detail: `${card.category}:${card[field]} not in catalog (${matches.length} rows, foil ${foil})` };
      }
      if (foil === 'foil') holdsFoil = true;
      const key = `${card.category}:${card[field]}`;
      if (!getTradableCards()?.has(key)) {
        return { reason: 'unknownCard', detail: `${key} (${row.codexAvailability}) is not in the game's list of tradable cards` };
      }
      const known = cards.get(key);
      if (known) known.amount += item.amount;
      else {
        const name = row.card.metadata?.name || getGameLookups().names[card.category]?.get(card[field]) || key;
        cards.set(key, { category: card.category, id: card[field], amount: item.amount, rarity: row.card.rarity, name });
      }
    }
    return { cards: [...cards.values()], holdsFoil };
  }

  // Why an offer is not accepted (a string key), or null when it passes every rule. "give" is your side.
  function judgeOffer(offer, settings, rows, trusted = false) {
    // Without a single foil in the catalog, its foil flags cannot be relied on.
    const catalogHasFoils = rows && Object.values(rows).some((list) => list.some((row) => row.card?.foil === true));
    if (!catalogHasFoils || !globalThis.state?.player?.getSnapshot?.()?.context?.codex) return { reason: 'noData' };
    if (offer?.id === undefined || offer.revision === undefined || !offer.partner?.name || offer.proposedByPlayer) {
      return { reason: 'unknownCard', detail: `offer fields: id ${offer?.id}, revision ${offer?.revision}, partner ${offer?.partner?.name}, proposedByPlayer ${offer?.proposedByPlayer}` };
    }
    // You never give a foil; receiving one is allowed. No setting changes this.
    const give = resolveSide(offer.give, rows, false);
    const get = resolveSide(offer.get, rows, true);
    // Asking for your foil with no foil in return, once their whole side has been read. Not for a
    // trusted player, whose offers are never declined by the rules.
    if (!trusted && give.reason === 'foil' && !get.reason && !get.holdsFoil) return { reason: 'foilForPlain' };
    const reason = give.reason || get.reason;
    if (reason) return { reason, detail: give.detail || get.detail };
    const sides = { give: give.cards, get: get.cards, holdsFoil: get.holdsFoil };
    const total = (cards) => cards.reduce((sum, card) => sum + card.amount, 0);
    const owned = (card) => myCopies(card.category, card.id);
    if (total(give.cards) !== total(get.cards)) return { reason: 'uneven', ...sides };
    if (give.cards.some((card) => owned(card) < card.amount)) return { reason: 'notOwned', ...sides };
    // The game only offers spares in a trade; checked again as a mistake cannot be undone.
    if (give.cards.some((card) => owned(card) - card.amount < 1)) return { reason: 'lastCopy', ...sides };
    // A trusted player skips the preferences below, but never the three safety checks above.
    if (trusted) return { reason: null, ...sides };
    if (settings.missingOnly && get.cards.some((card) => owned(card) > 0 || card.amount > 1)) return { reason: 'alreadyOwned', ...sides };
    // Pair by pair, lowest with lowest; the sides have the same number of cards here.
    const rarities = (cards) => cards.flatMap((card) => Array(card.amount).fill(card.rarity)).sort((a, b) => a - b);
    const received = rarities(get.cards);
    if (settings.sameRarity && rarities(give.cards).some((rarity, index) => received[index] < rarity)) {
      return { reason: 'lowerRarity', ...sides };
    }
    return { reason: null, ...sides };
  }

  async function fetchOffers(afterTradeId) {
    const data = await trpcData(await trpc('trade.sync', { afterTradeId }));
    if (!Array.isArray(data?.received) || !Array.isArray(data.trades)) throw new Error('trade.sync answered in an unknown shape');
    return data;
  }

  // The server refuses an offer that changed since, as it is accepted by revision.
  async function acceptOffer(offer) {
    await trpc('trade.acceptOffer', { offerId: offer.id, revision: offer.revision }, true);
  }

  async function declineOffer(offer) {
    await trpc('trade.removeOffer', { offerId: offer.id }, true);
  }

  // The game's query cache, held by a provider above every element it renders.
  function findQueryClient() {
    for (const element of document.querySelectorAll('header, main, button')) {
      let fiber = element[Object.keys(element).find((key) => key.startsWith('__reactFiber$'))];
      for (; fiber; fiber = fiber.return) {
        const client = fiber.memoizedProps?.client;
        if (typeof client?.invalidateQueries === 'function') return client;
      }
    }
    return null;
  }

  // Makes the game fetch its trades again: its offer list updates, and a finished trade reaches your
  // Codex at once instead of at the game's next five-minute sync.
  function refreshGameTrades() {
    try {
      const client = findQueryClient();
      if (!client) return console.warn('[Better Codex] Could not refresh the game\'s trades: no query client');
      client.invalidateQueries({ queryKey: [['trade', 'sync']] });
      console.log('[Better Codex] Asked the game to refresh its trades');
    } catch (error) {
      console.warn('[Better Codex] Could not refresh the game\'s trades:', error);
    }
  }

  function readAutoTrades() {
    try {
      const ids = JSON.parse(localStorage.getItem(AUTO_TRADES_KEY));
      return Array.isArray(ids) ? ids : [];
    } catch (error) {
      console.warn('[Better Codex] Auto-trade list unreadable:', error);
      return [];
    }
  }

  const sideSignature = (items) => (items || []).map((item) =>
    `${item.card?.category}:${item.card?.[CARD_ID_FIELDS[item.card?.category]]}x${item.amount}`).sort().join(',');

  // The accepted offer comes back from the sync as a finished trade; its id is what History is keyed
  // by. Run before the game applies it, while it is still newer than lastTradeId.
  async function recordAutoTrade(offer, afterTradeId) {
    try {
      const { trades } = await fetchOffers(afterTradeId);
      const made = trades.filter((trade) => sideSignature(trade.give) === sideSignature(offer.give) &&
        sideSignature(trade.get) === sideSignature(offer.get));
      if (!made.length) return console.warn('[Better Codex] Accepted trade not found in the sync, so not tagged');
      const ids = [...new Set([...readAutoTrades(), ...made.map((trade) => String(trade.id))])];
      localStorage.setItem(AUTO_TRADES_KEY, JSON.stringify(ids.slice(-AUTO_TRADES_KEPT)));
      console.log('[Better Codex] Auto trade recorded:', made.map((trade) => trade.id).join(', '));
    } catch (error) {
      console.warn('[Better Codex] Could not record the auto trade:', error);
    }
  }

  // A History entry's trade id is the React key of the component that draws it.
  function historyTradeId(group) {
    let fiber = group[Object.keys(group).find((key) => key.startsWith('__reactFiber$'))];
    for (; fiber; fiber = fiber.return) {
      if (fiber.memoizedProps?.partnerName) return fiber.key;
    }
    return null;
  }

  // An "Auto" tag appended to the header of the History entries auto-accept made.
  function markAutoTrades() {
    const groups = document.querySelectorAll('[role="dialog"] [role="tabpanel"][id$="-content-history"] [role="group"][aria-label]');
    if (!groups.length) return;
    const ids = new Set(readAutoTrades());
    groups.forEach((group) => {
      const header = group.querySelector(':scope > .widget-top');
      if (!header) return;
      const tag = header.querySelector(':scope > [data-better-codex-auto-tag]');
      const auto = ids.has(historyTradeId(group));
      if (!auto) return tag?.remove();
      if (tag) return;
      header.appendChild(buildAutoTag());
    });
  }

  function buildAutoTag() {
    const node = element('span', 'ml-1', t('autoTag'));
    node.setAttribute('data-better-codex-auto-tag', '');
    node.style.color = '#ffd24a';
    return node;
  }

  // =======================
  // Trade history: more trades and a search
  // =======================

  // Trades shown at first, and how many "Show more" adds.
  const HISTORY_STEP = 50;

  function readTradeDates() {
    try {
      return JSON.parse(localStorage.getItem(TRADE_DATES_KEY)) || {};
    } catch (error) {
      console.warn('[Better Codex] Saved trade dates unreadable:', error);
      return {};
    }
  }

  // The game's own History answer: the only place a finished trade has a date, for the newest 20. Returns those trades.
  async function saveTradeDates() {
    const list = await trpcData(await window.BAProfileApi.schedule(() => trpc('trade.getTradeHistory', null)));
    if (!Array.isArray(list)) throw new Error('trade.getTradeHistory answered in an unknown shape');
    const dates = readTradeDates();
    list.forEach((trade) => {
      const time = new Date(trade.createdAt).getTime();
      if (time) dates[trade.id] = time;
    });
    const kept = Object.entries(dates).sort(([a], [b]) => b - a).slice(0, TRADE_DATES_KEPT);
    localStorage.setItem(TRADE_DATES_KEY, JSON.stringify(Object.fromEntries(kept)));
    return list;
  }

  // Runs with the regular offer check, so trades get their date saved even if History is never opened.
  async function saveNewTradeDates() {
    const { loaded, lastTradeId } = globalThis.state?.player?.getSnapshot?.()?.context || {};
    if (!loaded || !lastTradeId || datesAskedFor === lastTradeId) return;
    datesAskedFor = lastTradeId;
    if (readTradeDates()[lastTradeId]) return;
    try {
      await saveTradeDates();
    } catch (error) {
      datesAskedFor = null;
      console.warn('[Better Codex] Trade dates not saved:', error);
    }
  }

  // trade.sync pages oldest first, so the first load reads every page and later ones only what is new.
  // The requests go through the shared queue: in one burst they would use up the game's request limit.
  // That takes seconds, so the newest 20 are shown as soon as they are here.
  async function loadHistory(owner, lastTradeId) {
    historyLoading = true;
    historyAskedFor = lastTradeId;
    try {
      const recent = await saveTradeDates().catch((error) => console.warn('[Better Codex] Trade dates unavailable:', error));
      if (disposed || owner !== historyOwner) return;
      if (!historyComplete && recent) {
        historyTrades = recent.map((trade) => ({ ...trade, partnerName: trade.partner?.name ?? '' })).sort((a, b) => b.id - a.id);
        historyView?.render();
      }
      const found = [];
      let after = historyComplete ? historyTrades[0]?.id ?? 0 : 0;
      while (!disposed) {
        const { trades } = await window.BAProfileApi.schedule(() => fetchOffers(after));
        const newest = Math.max(after, ...trades.map((trade) => trade.id));
        if (newest === after) break;
        found.push(...trades);
        after = newest;
      }
      if (disposed || owner !== historyOwner) return;
      const dates = readTradeDates();
      historyTrades = [...found, ...(historyComplete ? historyTrades : [])].sort((a, b) => b.id - a.id)
        .map((trade) => ({ ...trade, createdAt: dates[trade.id] ?? trade.createdAt }));
      console.log('[Better Codex] Trade history:', historyTrades.length, 'trades,', found.length, 'new');
      historyComplete = true;
    } catch (error) {
      console.warn('[Better Codex] Trade history not loaded:', error);
    } finally {
      historyLoading = false;
      if (!disposed) {
        historyView?.render();
        syncHistory();
      }
    }
  }

  // One entry per copy, as the game lists them.
  function historyCards(items) {
    const rows = getCatalogRows();
    return (items || []).flatMap(({ amount, card }) => {
      const field = CARD_ID_FIELDS[card?.category];
      if (!field) return [];
      const id = card[field];
      const data = rows?.[card.category].find((row) => row.card?.[field] === id)?.card || {};
      return Array(amount).fill({ category: card.category, id, data });
    });
  }

  function historyDate(createdAt) {
    const date = new Date(createdAt);
    return api?.i18n?.getLocale?.()?.startsWith('pt') ? date.toLocaleString('pt-BR')
      : `${date.toLocaleDateString('sv-SE')}, ${date.toLocaleTimeString('sv-SE')}`;
  }

  // Same markup as the game's own History entry.
  function buildHistoryEntry(trade, sides, look, watcher) {
    const entry = element('div', '');
    const header = element('div', 'widget-top widget-top-text truncate');
    const image = element('img', 'pixelated mr-1 inline-block -translate-y-0.5');
    image.src = '/assets/icons/trade.png';
    image.alt = '';
    image.width = image.height = 10;
    header.append(image, t('historyTrade'));
    if (readAutoTrades().includes(String(trade.id))) header.appendChild(buildAutoTag());
    const body = element('div', 'widget-bottom grid gap-1');
    const columns = element('div', '-mx-1 -mt-1 grid grid-cols-2');
    const partner = element('p', 'table-frame-bottom min-w-0 truncate px-1.5');
    partner.appendChild(profileLink(trade.partnerName));
    columns.append(element('p', 'table-frame-bottom min-w-0 truncate px-1.5', historyOwner), partner);
    [['table-frame-bottom', sides.give], ['table-frame-bottom-left', sides.get]].forEach(([frame, cards]) => {
      const side = element('div', `relative flex min-w-0 flex-wrap content-start gap-1 p-1 ${frame}`);
      side.append(...cards.map((card) => buildSlot(card, look, watcher)));
      columns.appendChild(side);
    });
    body.appendChild(columns);
    body.appendChild(element('span', 'text-whiteDark', trade.createdAt ? historyDate(trade.createdAt) : t('historyNoDate')));
    entry.append(header, body);
    return entry;
  }

  // One search term against a card: its name, "foil", a category (mount), a tier number (t5, t3+, t2-4, tier:4)
  // or the game's own tier name for that kind of card (Fabled, Magnificent), in English or Portuguese.
  function matchesHistoryCard(card, term) {
    if (window.BASearch.matchesText(cardName(card), term)) return true;
    const { isExact, value } = window.BASearch.unquote(term);
    if (isExact) return false;
    if (value === 'foil') return !!(card.data.foil || card.data.metadata?.foil);
    const type = CARD_TYPES[card.category].toLowerCase();
    if (value === type || value === `${type}s` || value === t(card.category).toLowerCase()) return true;
    const rarity = card.data.rarity ?? card.data.metadata?.rarity;
    if (!rarity) return false;
    const tier = value.match(/^(?:t|tier:|rarity:)([1-5])(?:(\+)|-([1-5]))?$/);
    if (tier) return rarity >= Number(tier[1]) && rarity <= (tier[2] ? 5 : Number(tier[3] || tier[1]));
    const names = cardWords(card.category)?.rarities;
    return !!names && [names.en, names.pt].some((list) => list[rarity - 1]?.toLowerCase() === value);
  }

  function buildHistoryView() {
    const style = window.BAPanelStyle;
    const look = globalThis.state?.player?.getSnapshot?.()?.context || {};
    const watcher = createDrawObserver();
    // Trade id -> its cards and, once shown, its node: kept so typing does not draw the cards again.
    const entries = new Map();
    const root = element('div', 'pixel-font-16 text-whiteRegular');
    root.style.cssText = 'display:flex;flex-direction:column;gap:8px;height:100%;';
    const count = element('span', 'pixel-font-14 shrink-0 text-whiteDark');
    const list = element('div', 'grid gap-3 p-1');
    let query = '';
    let limit = HISTORY_STEP;
    const more = element('button', style.classes.button, t('historyMore'));
    more.type = 'button';
    more.addEventListener('click', () => {
      limit += HISTORY_STEP;
      render();
    });
    const render = () => {
      const matches = historyTrades.filter((trade) => {
        if (!entries.has(trade.id)) entries.set(trade.id, { give: historyCards(trade.give), get: historyCards(trade.get), node: null });
        const { give, get } = entries.get(trade.id);
        return window.BASearch.test(query, (term) => window.BASearch.matchesText(trade.partnerName, term) ||
          [...give, ...get].some((card) => matchesHistoryCard(card, term)));
      });
      const shown = matches.slice(0, limit);
      const loading = historyLoading && !historyComplete;
      count.textContent = loading ? t('historyLoading') : t('historyCount').replace('{shown}', shown.length).replace('{total}', matches.length);
      // Emptying the list resets its scroll position.
      const viewport = scroll.firstElementChild;
      const { scrollTop } = viewport;
      list.replaceChildren(...shown.map((trade) => {
        const entry = entries.get(trade.id);
        return (entry.node ||= buildHistoryEntry(trade, entry, look, watcher));
      }));
      if (shown.length < matches.length) list.appendChild(more);
      if (!shown.length) list.appendChild(element('div', 'py-6 text-center text-whiteDark', t(loading ? 'historyLoading' : 'historyNone')));
      viewport.scrollTop = scrollTop;
    };
    const { bar } = style.searchInput({
      title: t('historySearchHelp'),
      clearTitle: t('historyClear'),
      onInput: (value) => {
        query = value;
        limit = HISTORY_STEP;
        render();
        scroll.firstElementChild.scrollTop = 0;
      }
    });
    bar.style.flex = '1';
    const top = element('div', 'flex items-center gap-2');
    top.append(bar, count);
    const scroll = style.scrollArea(list);
    scroll.style.height = '100%';
    const frame = element('div', 'frame-pressed-1');
    frame.style.cssText = 'flex:1;min-height:0;';
    frame.appendChild(scroll);
    root.append(top, frame);
    render();
    return { root, render, stop: () => watcher.disconnect() };
  }

  function removeHistory() {
    if (!historyView) return;
    historyView.stop();
    [...(historyView.root.parentElement?.children || [])].forEach((node) => node.style.removeProperty('display'));
    historyView.root.remove();
    historyView = null;
  }

  // Takes the place of the game's list, which is only hidden and comes back if no trades could be loaded.
  function syncHistory() {
    const panel = document.querySelector('[role="dialog"] [role="tabpanel"][data-state="active"][id$="-content-history"]');
    if (historyView && historyView.root.parentElement !== panel) removeHistory();
    const context = globalThis.state?.player?.getSnapshot?.()?.context;
    if (!panel || !context?.loaded) return;
    if (historyOwner !== context.name) {
      removeHistory();
      historyOwner = context.name;
      historyTrades = [];
      historyComplete = false;
      historyAskedFor = null;
    }
    if (!historyLoading && historyAskedFor !== context.lastTradeId) loadHistory(context.name, context.lastTradeId);
    if (!historyTrades.length && !historyLoading) return removeHistory();
    if (!historyView) {
      historyView = buildHistoryView();
      panel.appendChild(historyView.root);
    }
    [...panel.children].forEach((node) => {
      if (node !== historyView.root && node.style.display !== 'none') node.style.display = 'none';
    });
  }

  function describe(offer, verdict) {
    const names = (cards) => (cards || []).map((card) => (card.amount > 1 ? `${card.amount}x ${card.name}` : card.name)).join(', ');
    return t('offerText').replace('{name}', offer.partner?.name || '?')
      .replace('{give}', names(verdict.give) || '?').replace('{get}', names(verdict.get) || '?');
  }

  // The toast of one offer: a title, then your side and theirs in two columns, cards in rarity colors.
  function offerSummary(key, offer, verdict) {
    const root = element('div', 'grid gap-1');
    root.appendChild(element('div', '', t(key).replace('{name}', offer.partner?.name || '?')));
    const columns = element('div', 'grid grid-cols-2 gap-3');
    [['giveHeader', 'text-invalid', verdict.give], ['getHeader', 'text-valid', verdict.get]].forEach(([header, color, cards]) => {
      const column = element('div', '');
      column.appendChild(element('div', color, t(header)));
      (cards || []).forEach((card) => {
        const line = element('div', '', card.amount > 1 ? `${card.amount}x ${card.name}` : card.name);
        line.style.color = `rgb(${RARITY_COLORS[card.rarity] || RARITY_COLORS[1]})`;
        column.appendChild(line);
      });
      columns.appendChild(column);
    });
    root.appendChild(columns);
    return root;
  }

  // Only one offer toast is ever on screen: a new one replaces the last.
  function tradeToast(type, message) {
    offerToast?.remove();
    offerToast = window.BAToast?.show({ mod: MOD_NAME, type, duration: TOAST_MS, message });
  }

  const offerKey = (offer) => `${offer.id}:${offer.revision}`;

  // One toast per check, the most important: an accepted trade, else declined offers, else offers
  // waiting for you. An offer is announced once.
  function announceOffers(received, done) {
    if (done) return tradeToast(done.type, done.message);
    const fresh = received.filter((offer) => !offer.proposedByPlayer && !announced.has(offerKey(offer)));
    if (!fresh.length) return;
    fresh.forEach((offer) => announced.add(offerKey(offer)));
    const names = [...new Set(fresh.map((offer) => offer.partner?.name || '?'))].slice(0, 3).join(', ');
    tradeToast('info', t('pendingToast').replace('{count}', fresh.length).replace('{players}', names));
  }

  // Tells you of waiting offers, and auto-accepts when switched on: at most one per check, and none
  // while a finished trade has not reached your Codex yet, so the last-copy check never counts a card
  // you no longer have.
  async function checkOffers() {
    if (checkingOffers) return;
    checkingOffers = true;
    try {
      // Skipped when another tab holds the lock, as that tab is handling the offers.
      if (!navigator.locks) await handleOffers();
      else await navigator.locks.request(OFFERS_LOCK, { ifAvailable: true }, (lock) => lock && handleOffers());
    } finally {
      checkingOffers = false;
    }
  }

  // Looks at the offers again soon, not at the next five-minute check.
  function followUp() {
    if (!followTimer) followTimer = setTimeout(() => {
      followTimer = null;
      if (!disposed) checkOffers();
    }, FOLLOW_UP_MS);
  }

  // Runs on every DOM change: acts only when the Codex or the Trades window has just opened.
  function checkOffersOnOpen() {
    const codexOpen = !!document.getElementById(SEARCH_ID)?.closest('[role="dialog"]');
    const tradesOpen = !!document.querySelector('[role="dialog"] [id$="-trigger-offers"]');
    const opened = (codexOpen && !codexWasOpen) || (tradesOpen && !tradesWasOpen);
    codexWasOpen = codexOpen;
    tradesWasOpen = tradesOpen;
    if (!opened || Date.now() - lastOpenCheck < OPEN_CHECK_GAP || !globalThis.state?.player?.getSnapshot?.()?.context?.loaded) return;
    lastOpenCheck = Date.now();
    // An accept that failed once (a server hiccup) is tried again.
    failedAccepts.clear();
    checkOffers();
  }

  async function handleOffers() {
    try {
      const context = globalThis.state?.player?.getSnapshot?.()?.context;
      if (!Number.isInteger(context?.lastTradeId)) {
        console.warn('[Better Codex] Offer check skipped: no player data');
        return;
      }
      const { received, trades } = await fetchOffers(context.lastTradeId);
      if (disposed) return;
      let done = null;
      const declined = [];
      const judged = readAuto().accept && !trades.length ? received : [];
      if (readAuto().accept && trades.length && received.length) {
        console.log('[Better Codex] Offers not judged yet: a finished trade has not reached your Codex');
        // Once per finished trade, so a trade the game never applies does not repeat this forever.
        const newest = String(trades.map((trade) => trade.id).sort((a, b) => b - a)[0]);
        if (blockedByTrade !== newest) {
          blockedByTrade = newest;
          refreshGameTrades();
          followUp();
        }
      }
      for (const offer of judged) {
        // Read each time: it may have been switched off while waiting.
        const settings = readAuto();
        if (!settings.accept) break;
        const mode = offerMode(settings, offer.partner);
        if (mode === 'ignore') continue;
        // 'decline' is declined whatever the offer holds, even when "Decline" is off.
        const declineAlways = mode === 'decline';
        const verdict = declineAlways ? { reason: 'listed' } : judgeOffer(offer, settings, getCatalogRows(), mode === 'accept');
        console.log('[Better Codex] Offer', offer.id, 'from', offer.partner?.name, `(id ${offer.partner?.id ?? 'not sent'}, rule ${mode || 'rules'})`, verdict.reason || 'passes', '-', declineAlways ? offer.partner.name : describe(offer, verdict), verdict.detail || '');
        if (verdict.reason) {
          if (declineAlways || (mode !== 'accept' && settings.decline && DECLINE_REASONS.has(verdict.reason) && !verdict.holdsFoil)) {
            try {
              await declineOffer(offer);
              declined.push(offer);
            } catch (error) {
              console.warn('[Better Codex] Declining offer', offer.id, 'failed:', error);
            }
          }
          continue;
        }
        if (failedAccepts.has(offerKey(offer))) continue;
        try {
          await acceptOffer(offer);
          await recordAutoTrade(offer, context.lastTradeId);
          done = { type: 'success', message: offerSummary('acceptedToast', offer, verdict) };
          // More offers may be waiting.
          followUp();
        } catch (error) {
          console.warn('[Better Codex] Accepting offer', offer.id, 'failed:', error);
          failedAccepts.add(offerKey(offer));
          done = { type: 'error', message: offerSummary('failedToast', offer, verdict) };
        }
        break;
      }
      if (disposed) return;
      // done is set by an accept, tried or successful.
      if (done || declined.length) refreshGameTrades();
      if (!done && declined.length) {
        const names = [...new Set(declined.map((offer) => offer.partner.name))].slice(0, 3).join(', ');
        done = { type: 'warning', message: t('declinedToast').replace('{count}', declined.length).replace('{players}', names) };
      }
      announceOffers(received.filter((offer) => !declined.includes(offer)), done);
    } catch (error) {
      console.warn('[Better Codex] Offer check failed:', error);
    }
  }

  function buildAutoPanel(buttonClass) {
    const panel = element('div', 'pixel-font-14 frame-pressed-1 surface-dark mt-2 grid gap-1 p-2 text-whiteRegular');
    panel.style.cssText = 'display:none;';
    const settings = readAuto();
    const changed = (changes) => {
      writeAuto(changes);
      announced.clear();
      // Changing a setting also tries refused offers again.
      failedAccepts.clear();
    };
    const checkbox = (key) => {
      const label = element('label', 'flex items-center gap-1');
      const box = element('input', 'focus-style-visible');
      box.type = 'checkbox';
      box.checked = !!settings[key];
      box.addEventListener('change', () => {
        changed({ [key]: box.checked });
      });
      label.append(box, t(key));
      return label;
    };
    // Turning it on takes a second, separate click, asked for in place of the button.
    const toggle = element('div', 'grid gap-1');
    const action = (key, color, onClick) => {
      const button = paintButton(element('button', buttonClass, t(key)), color);
      button.type = 'button';
      button.addEventListener('click', onClick);
      return button;
    };
    const set = (accept) => {
      changed({ accept });
      paintAutoButton(autoNodes[0]);
      showToggle();
      syncGrey();
      const codex = document.getElementById(SEARCH_ID)?.closest('[role="dialog"]');
      if (codex) markTradesButton(codex);
      // Offers already waiting are judged at once, not at the next scheduled check.
      if (accept) checkOffers();
    };
    const showToggle = () => {
      if (readAuto().accept) return toggle.replaceChildren(action('stopAccept', 'red', () => set(false)));
      toggle.replaceChildren(action('accept', 'blue', () => {
        const buttons = element('div', 'flex justify-center gap-2');
        buttons.append(action('confirmYes', 'green', () => set(true)), action('confirmNo', 'red', showToggle));
        toggle.replaceChildren(buildConfirmText(), buttons);
      }));
    };
    showToggle();
    // Styled as Mod Settings styles its warnings, and first so it is seen before anything is switched on.
    const warning = element('div', '', '');
    warning.replaceChildren(window.BANativeIcon.el('exclamationmark', 16, 4), document.createTextNode(t('foilRule')), window.BANativeIcon.el('exclamationmark', 16));
    warning.firstChild.style.marginRight = '4px'; warning.lastChild.style.marginLeft = '4px';
    warning.style.cssText = 'color:#ffc107;background:rgba(255,193,7,0.1);border:1px solid rgba(255,193,7,0.3);padding:6px;font-weight:bold;text-align:center;';
    // Two columns: the name, and a button cycling Ignore -> Decline -> Accept.
    const columns = 'display:grid;gap:4px;grid-template-columns:minmax(0,1fr) 84px;align-items:center;';
    // Headers and players scroll on their own; the add row above stays in view. The rows above reserve
    // the scrollbar's width, so their columns line up.
    const playerList = element('div', '');
    playerList.style.cssText = `${columns}align-content:start;`;
    const listScroll = buildGameScroll(playerList, '88px', (px) => {
      othersRow.style.paddingRight = `${px}px`;
      addRow.style.paddingRight = `${px + 2}px`;
    });
    stopScroll = listScroll.stop;
    // The default for players not on the list sits above the list, in the same columns.
    const othersRow = element('div', '');
    othersRow.style.cssText = `${columns}`;
    const addRow = element('div', '');
    // The padding gives the box's 2px focus ring room inside the clipping; the margin cancels it.
    addRow.style.cssText = `${columns}overflow:hidden;padding:2px;margin:-2px;`;
    const MODE_COLORS = { rules: 'blue', ignore: null, decline: 'red', accept: 'green' };
    const modeButton = (mode, tip, onClick) => {
      const button = paintButton(element('button', buttonClass, t(`mode_${mode}`)), MODE_COLORS[mode]);
      button.type = 'button';
      button.style.width = '100%';
      button.title = tip;
      button.addEventListener('click', onClick);
      return button;
    };
    // The list index waiting for its Accept to be confirmed in place of the row's mode button.
    let pendingAccept = null;
    const next = (modes, mode) => modes[(modes.indexOf(mode) + 1) % modes.length];
    // Search-box styled fields, as the Hunt Analyzer's.
    const textBar = (placeholder) => {
      const bar = element('div', 'frame-pressed-1 flex h-[21px] focus-within:ring-2 focus-within:ring-messageOut');
      const field = element('input', 'focus-style-visible pixel-font-16 bg-grayRegular p-1 py-0.5 text-whiteRegular placeholder:text-whiteDark/60 w-full rounded-none !ring-transparent');
      field.type = 'text';
      field.placeholder = placeholder;
      field.spellcheck = false;
      field.autocomplete = 'off';
      // Typing must not trigger the game's hotkeys.
      ['keydown', 'keyup', 'keypress'].forEach((type) => field.addEventListener(type, (event) => event.stopPropagation()));
      bar.appendChild(field);
      return { bar, field };
    };
    const addEntries = (entries) => {
      const list = readAuto().players.slice();
      for (const entry of entries) {
        if (entry.name && list.length < PLAYERS_KEPT && !playerMode({ players: list }, entry.name, entry.id)) list.push(entry);
      }
      changed({ players: list });
      renderPlayers();
    };
    const renderPlayers = () => {
      const settings = readAuto();
      // By name, so a row stays put when its mode changes. Handlers work on the stored index.
      const shown = settings.players.map((player, index) => ({ player, index }))
        .sort((a, b) => a.player.name.localeCompare(b.player.name, undefined, { sensitivity: 'base', numeric: true }));
      const rows = shown.flatMap(({ player, index }) => {
        const name = element('span', 'flex items-center gap-1');
        // A small game-style icon button, as the Hunt Analyzer's search clear.
        const remove = element('button', 'focus-style-visible flex shrink-0 items-center justify-center text-whiteRegular frame-1 active:frame-pressed-1 surface-regular h-[16px] px-1');
        remove.type = 'button';
        remove.title = t('removePlayer');
        remove.setAttribute('aria-label', t('removePlayer'));
        remove.appendChild(iconSvg('x'));
        remove.addEventListener('click', () => {
          pendingAccept = null;
          changed({ players: readAuto().players.filter((_, i) => i !== index) });
          renderPlayers();
        });
        name.style.cssText = 'min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;';
        // Accept trades without asking and a trade cannot be undone, so it is confirmed first, in the row.
        if (pendingAccept === index) {
          name.append(remove, element('span', '', t('confirmPlayerAccept').replace('{name}', player.name)));
          const choice = (label, color, tip, onClick) => {
            const button = paintButton(element('button', buttonClass), color);
            button.appendChild(iconSvg(label));
            button.type = 'button';
            button.title = tip;
            button.setAttribute('aria-label', tip);
            button.style.flex = '1';
            button.addEventListener('click', onClick);
            return button;
          };
          const pair = element('div', 'flex gap-1');
          pair.append(
            choice('check', 'green', t('confirmYes'), () => {
              pendingAccept = null;
              changed({ players: readAuto().players.map((entry, i) => (i === index ? { ...entry, mode: 'accept' } : entry)) });
              renderPlayers();
            }),
            choice('x', 'red', t('confirmNo'), () => {
              pendingAccept = null;
              renderPlayers();
            }));
          return [name, pair];
        }
        name.append(remove, profileLink(player.name));
        const mode = modeButton(player.mode, t(`tip_${player.mode}`), () => {
          const chosen = next(PLAYER_MODES, player.mode);
          if (chosen === 'accept') pendingAccept = index;
          else changed({ players: readAuto().players.map((entry, i) => (i === index ? { ...entry, mode: chosen } : entry)) });
          renderPlayers();
        });
        return [name, mode];
      });
      othersRow.replaceChildren(element('span', 'text-whiteDark', t('others')),
        modeButton(settings.others, t(`othersTip_${settings.others}`), () => {
          changed({ others: next(OTHERS_MODES, readAuto().others) });
          syncGrey();
          renderPlayers();
        }));
      // The two columns are always there: headers, then the players.
      // The headers stay at the top of the list while it scrolls.
      const header = (key) => {
        const cell = element('span', 'text-whiteDark surface-dark', t(key));
        cell.style.cssText = 'position:sticky;top:0;z-index:1;';
        return cell;
      };
      const empty = element('span', 'text-whiteDark', t('emptyPlayers'));
      empty.style.cssText = 'grid-column:1/-1;opacity:0.6;text-align:center;height:62px;display:flex;align-items:center;justify-content:center;';
      playerList.replaceChildren(header('playerCol'), header('modeCol'), ...(rows.length ? rows : [empty]));
    };
    const name = textBar(t('playerName'));
    const add = element('button', 'focus-style-visible flex items-center justify-center tracking-wide text-whiteRegular frame-1 active:frame-pressed-1 surface-regular gap-1 px-2 py-0.5 pb-[3px] pixel-font-14 -mb-px h-[19px]', t('addPlayer'));
    add.type = 'button';
    add.style.width = '100%';
    const notice = element('div', '');
    // With nothing to report the line shows a dim hint, so the row never looks broken.
    const showNotice = (text, color = '#ff6b6b') => {
      notice.textContent = text || t('statusHint');
      notice.style.color = text ? color : '';
      notice.classList.toggle('text-whiteDark', !text);
    };
    showNotice('');
    name.field.addEventListener('input', () => showNotice(''));
    let checking = false;
    // The name must belong to a real player; the list keeps the name as the game spells it.
    const addPlayer = async () => {
      const typed = name.field.value.trim();
      if (!typed || checking) return;
      checking = true;
      add.disabled = true;
      showNotice(t('checking'), '');
      try {
        const player = await fetchPlayer(typed);
        if (disposed) return;
        if (!player) return showNotice(t('noSuchPlayer').replace('{name}', typed));
        showNotice('');
        addEntries([{ name: player.name, id: player.id, mode: 'ignore', checkedAt: Date.now() }]);
        name.field.value = '';
      } catch (error) {
        console.warn('[Better Codex] Player check failed:', error);
        if (!disposed) showNotice(t('checkFailed'));
      } finally {
        checking = false;
        add.disabled = false;
      }
    };
    const sameEntry = (a, b) => a.name === b.name && String(a.id) === String(b.id);
    const removed = [];
    panel.checkNames = () => checkListedNames(
      () => panel.isConnected && panel.style.display !== 'none',
      (gone) => {
        // Row handlers hold list indexes, so the list is drawn again at once.
        pendingAccept = null;
        // The stored mode decides: it may have been changed to Ignore or Decline while the name was checked.
        const kept = readAuto().players.filter((entry) => !(sameEntry(entry, gone) && removableWhenGone(entry)));
        if (kept.length === readAuto().players.length) return;
        changed({ players: kept });
        renderPlayers();
        removed.push(gone.name);
        console.log('[Better Codex] Removed from the player list, name no longer exists:', gone.name);
        showNotice(t('namesRemoved').replace('{names}', removed.join(', ')), '#ffc107');
        notice.title = notice.textContent;
      },
      (checked) => writeAuto({
        players: readAuto().players.map((entry) => (sameEntry(entry, checked) ? { ...entry, checkedAt: Date.now() } : entry))
      })
    );
    add.addEventListener('click', addPlayer);
    name.field.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') addPlayer();
    });
    addRow.append(name.bar, add);
    renderPlayers();
    // The players are their own section below the separator.
    const playerSection = element('div', 'grid gap-1');
    // One line of fixed height for the check/error text, so showing it never moves the rest.
    const statusRow = element('div', '');
    statusRow.style.cssText = 'height:16px;overflow:hidden;white-space:nowrap;';
    statusRow.appendChild(notice);
    playerSection.append(addRow, statusRow, othersRow, listScroll.root);
    // The three rules only judge players the list does not name, and only when "Everyone else" is Rules;
    // listed players are accepted, declined or left alone without them. Nothing is judged while auto-accept
    // is off. Dimmed, not disabled, so they can still be set up first.
    const rulesGroup = element('div', 'grid gap-1');
    rulesGroup.append(checkbox('missingOnly'), checkbox('sameRarity'), checkbox('decline'));
    const syncGrey = () => {
      const { accept, others } = readAuto();
      const dim = (node, off) => {
        node.style.opacity = off ? '0.5' : '';
        node.style.transition = 'opacity 0.15s';
      };
      dim(rulesGroup, !accept || others !== 'rules');
      dim(playerSection, !accept);
    };
    syncGrey();
    panel.append(warning, toggle, element('div', 'separator my-0'), rulesGroup, element('div', 'separator my-0'),
      playerSection);
    return panel;
  }

  // Scroll area with the game's own scrollbar (frame-1 track, pixel handle), as the Hunt Analyzer's lists.
  // The 12px track plus a 2px gap to the buttons shows, and is reserved, only while the list scrolls; onGutter(px) lets the rows above
  // keep their columns lined up with it.
  function buildGameScroll(content, height, onGutter) {
    ensureStyle();
    const GUTTER = 14;
    const root = element('div', 'relative overflow-hidden');
    root.style.cssText = `height:${height};`;
    const viewport = element('div', 'better-codex-scroll');
    viewport.style.cssText = 'height:100%;overflow-x:hidden;overflow-y:scroll;';
    viewport.appendChild(content);
    const bar = element('div', 'scrollbar-element frame-1 surface-dark flex touch-none select-none border-0 w-3');
    bar.dataset.orientation = 'vertical';
    bar.style.cssText = 'position:absolute;top:0;right:0;bottom:0;';
    const thumb = element('div', 'relative flex-1 scrollbar-vertical');
    thumb.dataset.orientation = 'vertical';
    thumb.style.cursor = 'pointer';
    bar.appendChild(thumb);
    // Sizes are measured only when the box or its content resizes. A scroll then just moves the handle
    // (one transform), so dragging a long list never forces a layout per frame.
    let shown = null;
    let m = { view: 0, total: 0, size: 0, travel: 0 };
    const measure = () => {
      const view = viewport.clientHeight;
      const total = viewport.scrollHeight;
      const size = total > view ? Math.max(30, (view * view) / total) : view;
      m = { view, total, size, travel: Math.max(0, view - size) };
      thumb.style.height = `${size}px`;
      const scrollable = total > view + 1;
      if (scrollable !== shown) {
        shown = scrollable;
        bar.style.display = scrollable ? 'flex' : 'none';
        root.style.paddingRight = scrollable ? `${GUTTER}px` : '0';
        onGutter(scrollable ? GUTTER : 0);
      }
    };
    const place = () => {
      const range = m.total - m.view;
      thumb.style.transform = `translate3d(0,${range > 0 ? Math.round((viewport.scrollTop / range) * m.travel) : 0}px,0)`;
    };
    let frame = 0;
    const queue = (remeasure) => {
      if (remeasure) measure();
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; place(); });
    };
    viewport.addEventListener('scroll', () => queue(false), { passive: true });
    const observer = new ResizeObserver(() => queue(true));
    observer.observe(viewport);
    observer.observe(content);
    bar.addEventListener('mousedown', (event) => {
      if (event.target === thumb) return;
      const { view, total, size, travel } = m;
      if (total <= view || travel <= 0) return;
      const y = event.clientY - bar.getBoundingClientRect().top - size / 2;
      viewport.scrollTop = (Math.min(Math.max(y, 0), travel) / travel) * (total - view);
    });
    thumb.addEventListener('mousedown', (event) => {
      event.preventDefault();
      const startY = event.clientY;
      const startTop = viewport.scrollTop;
      const { view, total, travel } = m;
      const onMove = (move) => {
        if (travel > 0) viewport.scrollTop = startTop + ((move.clientY - startY) / travel) * (total - view);
      };
      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
    root.append(viewport, bar);
    return { root, stop: () => { observer.disconnect(); cancelAnimationFrame(frame); } };
  }

  // The game's own 11px line icons (lucide paths), as its buttons carry them.
  const ICON_PATHS = { x: ['M18 6 6 18', 'm6 6 12 12'], check: ['M20 6 9 17l-5-5'] };
  function iconSvg(name) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    for (const [key, value] of Object.entries({ width: '11', height: '11', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
      'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(key, value);
    for (const d of ICON_PATHS[name]) {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    }
    return svg;
  }

  function removeAutoUi() {
    stopScroll?.();
    stopScroll = null;
    autoNodes.forEach((node) => node.remove());
    autoNodes = [];
  }

  // Gives a copied game button one of the game's own colours, or its plain look without one.
  function paintButton(button, color) {
    const classes = (name) => [`frame-1-${name}`, `active:frame-pressed-1-${name}`, `surface-${name}`];
    button.classList.remove('frame-1', 'active:frame-pressed-1', 'surface-regular', ...['red', 'green', 'blue'].flatMap(classes));
    button.classList.add(...(color ? classes(color) : ['frame-1', 'active:frame-pressed-1', 'surface-regular']));
    return button;
  }

  // The confirmation text, with its *marked* words underlined: gold, and red for the last one, which
  // is the warning that there is no way back. The marks are in the translations.
  function buildConfirmText() {
    const parts = t('confirmAccept').split('*');
    const text = element('div', 'text-center text-whiteBrightest');
    parts.forEach((part, index) => {
      if (index % 2 === 0) return text.append(part);
      const word = element('span', '', part);
      word.style.cssText = `text-decoration:underline;color:${index === parts.length - 2 ? '#ff6b6b' : '#ffc107'};`;
      text.appendChild(word);
    });
    return text;
  }

  // Green while auto-accept is on, red while off.
  function paintAutoButton(button) {
    if (button) paintButton(button, readAuto().accept ? 'green' : 'red');
  }

  // While auto-accept is on, the Codex's Trades button cycles through rainbow colours, as Autoseller
  // marks itself active. Only an attribute is set, as the button and its text are React's.
  function markTradesButton(dialog) {
    const button = dialog.querySelector(TRADES_BUTTON);
    if (!button) return;
    const on = readAuto().accept;
    if (button.hasAttribute('data-better-codex-on') === on) return;
    if (on) ensureStyle();
    button.toggleAttribute('data-better-codex-on', on);
  }

  // A button in the footer of the game's Trades window, and its panel below. Both are appended after
  // the game's own children.
  function syncAutoAccept() {
    const body = document.querySelector('[role="dialog"] [id$="-trigger-offers"]')?.closest('.widget-bottom');
    const footer = body?.querySelector(':scope > .flex.justify-end');
    const close = footer?.querySelector(':scope > button:not([data-better-codex-auto])');
    if (!close) return;
    if (autoNodes[0]?.parentElement === footer) return;
    removeAutoUi();
    const button = element('button', close.className, t('autoAccept'));
    button.type = 'button';
    button.setAttribute('data-better-codex-auto', '');
    button.style.cssText = 'order:-1;margin-right:auto;';
    const panel = buildAutoPanel(close.className);
    button.addEventListener('click', () => {
      panel.style.display = panel.style.display === 'none' ? '' : 'none';
      if (panel.style.display !== 'none') panel.checkNames();
    });
    autoNodes = [button, panel];
    paintAutoButton(button);
    footer.appendChild(button);
    body.appendChild(panel);
  }

  // =======================
  // Auto-open packs
  // =======================

  // '1' or '0'. Off until the player turns it on with the footer button.
  const PACKS_KEY = 'better-codex-auto-packs';
  // `variant` is what openPacks takes (verified live), `inventoryKey` the stack it uses up.
  const PACK_VARIANTS = [
    { variant: 'default', inventoryKey: 'pack', nameKey: 'packNameDefault', icon: '/assets/icons/pack.png' },
    { variant: 'premium', inventoryKey: 'premiumPack', nameKey: 'packNamePremium', icon: '/assets/icons/pack-premium.png' }
  ];
  const PACKS_MAX_PER_RUN = 2000;
  // One pack at a time, a second apart, like the Automator's cubes.
  const PACK_GAP_MS = 1000;
  const PACK_CHECK_MS = 5000;
  const PACK_TOAST_MS = 4000;
  const PACK_TOAST_NAMES = 3;
  let packTimer = null;
  let packsRunning = false;
  // The pack total after a failed run: not retried every check until the total changes.
  let packsFailedAt = -1;
  let packNodes = [];
  let closeButton = null;
  // 'found' or 'missing': whether the footer was last found, so the log says it once per change.
  let lastPackFooter = '';

  const packsOn = () => localStorage.getItem(PACKS_KEY) === '1';

  function packInventory() {
    return globalThis.state?.player?.getSnapshot?.()?.context?.inventory || {};
  }

  function packTotal() {
    const inventory = packInventory();
    return PACK_VARIANTS.reduce((sum, pack) => sum + (Number(inventory[pack.inventoryKey]) || 0), 0);
  }

  // The name, rarity (0 when unknown) and foil flag of a pulled card, from the game's own catalog. A
  // foil is read the way foilState does: the catalog row, then the game's card tables.
  function packCardInfo(card) {
    const field = CARD_ID_FIELDS[card.category];
    const id = card[field];
    let row = null;
    let name = null;
    let foil = false;
    try {
      const rows = getCatalogRows();
      row = rows?.[card.category]?.find((entry) => entry.card?.[field] === id) || null;
      const lookups = getGameLookups();
      name = row?.card.metadata?.name || lookups.names[card.category]?.get(Number(id)) || null;
      if (!name && card.category === 'monster') name = globalThis.state?.utils?.getMonster?.(id)?.metadata?.name || null;
      foil = !!(row?.card.foil || row?.card.metadata?.foil || lookups.foils?.[card.category]?.has(Number(id)) ||
        (card.category === 'monster' && globalThis.state?.utils?.getMonster?.(id)?.metadata?.foil));
      if (!rows || !row || !name) {
        console.warn('[Better Codex] Pack card only partly resolved', {
          card, catalog: !!rows, row: !!row, name, nameTable: lookups.names[card.category]?.size ?? 0
        });
      }
    } catch (error) {
      console.warn('[Better Codex] Card info unavailable:', card, error);
    }
    return { name: name || `#${id}`, rarity: Number(row?.card.rarity) || 0, foil };
  }

  // Counts the pulled cards in `codex` and takes the pack out of the inventory in one update, with new
  // objects since the game's selectors compare by reference. Returns the distinct cards not owned before.
  function applyPackResult(packs, inventoryDiff) {
    const cards = (Array.isArray(packs) ? packs : []).flat().filter((card) => CARD_ID_FIELDS[card?.category] && card[CARD_ID_FIELDS[card.category]] != null);
    const owned = globalThis.state.player.getSnapshot().context.codex || {};
    const fresh = new Map();
    cards.forEach((card) => {
      const key = `${card.category}:${card[CARD_ID_FIELDS[card.category]]}`;
      if (!(owned[card.category]?.[card[CARD_ID_FIELDS[card.category]]] > 0)) fresh.set(key, card);
    });
    globalThis.state.player.send({
      type: 'setState',
      fn: (prev) => {
        const inventory = { ...prev.inventory };
        Object.entries(inventoryDiff || {}).forEach(([key, value]) => {
          const change = Number(value);
          if (Number.isFinite(change)) inventory[key] = Math.max(0, (Number(inventory[key]) || 0) + change);
        });
        const codex = { ...prev.codex };
        cards.forEach((card) => {
          const id = String(card[CARD_ID_FIELDS[card.category]]);
          codex[card.category] = { ...codex[card.category], [id]: (codex[card.category]?.[id] || 0) + 1 };
        });
        return { ...prev, inventory, codex };
      }
    });
    return { cards, fresh: [...fresh.values()] };
  }

  // One request for one pack. Resolves with { cards, fresh }, or null when the server did not accept it.
  async function openOnePack(pack) {
    try {
      console.log('[Better Codex] Opening pack', { variant: pack.variant, stock: packInventory()[pack.inventoryKey] });
      const response = await trpc('inventory.openPacks', { amount: 1, variant: pack.variant }, true);
      const body = await response.json();
      const data = body?.[0]?.result?.data?.json;
      if (!Array.isArray(data?.packs) || !data.inventoryDiff) {
        console.warn('[Better Codex] inventory.openPacks reply', body);
        throw new Error('inventory.openPacks answered in an unknown shape');
      }
      const result = applyPackResult(data.packs, data.inventoryDiff);
      console.log('[Better Codex] Pack opened', {
        variant: pack.variant,
        cards: result.cards.map((card) => {
          const info = packCardInfo(card);
          return `${card.category}:${card[CARD_ID_FIELDS[card.category]]} ${info.name}${info.foil ? ' (foil)' : ''}`;
        }),
        new: result.fresh.map((card) => {
          const info = packCardInfo(card);
          return `${card.category}:${card[CARD_ID_FIELDS[card.category]]} ${info.name} (rarity ${info.rarity}${info.foil ? ', foil' : ''})`;
        }),
        foils: result.cards.filter((card) => packCardInfo(card).foil).length,
        inventoryDiff: data.inventoryDiff
      });
      return result;
    } catch (error) {
      console.warn('[Better Codex] Pack not opened:', error);
      return null;
    }
  }

  // "<Pack> opened, new: <names in their rarity colour>", or the no-new-cards line.
  function packToastMessage(pack, fresh) {
    const packName = t(pack.nameKey);
    if (!fresh.length) return t('packsNoNew').replace('{pack}', packName);
    const [before, after] = t('packsDone').replace('{pack}', packName).split('{cards}');
    const message = document.createElement('span');
    message.append(before);
    fresh.slice(0, PACK_TOAST_NAMES).forEach((card, index) => {
      const { name, rarity, foil } = packCardInfo(card);
      if (index) message.append(', ');
      // A foil takes the game's own foil text (as in its card preview), whatever its rarity.
      const span = element('span', foil ? 'text-foil' : '', name);
      if (!foil && RARITY_COLORS[rarity]) span.style.color = `rgb(${RARITY_COLORS[rarity]})`;
      message.appendChild(span);
    });
    const more = fresh.length - PACK_TOAST_NAMES;
    message.append(`${more > 0 ? ` +${more}` : ''}${after || ''}`);
    return message;
  }

  // Opens every pack in the inventory, a standard pack first, while the option stays on.
  async function openAllPacks() {
    if (packsRunning || disposed || !globalThis.state?.player) return;
    packsRunning = true;
    let opened = 0;
    console.log('[Better Codex] Pack run start', { inventory: Object.fromEntries(PACK_VARIANTS.map((pack) => [pack.inventoryKey, packInventory()[pack.inventoryKey] || 0])) });
    try {
      for (const pack of PACK_VARIANTS) {
        for (;;) {
          if (disposed || !packsOn()) {
            console.log('[Better Codex] Pack run stopped: option off or mod disabled', { opened });
            return;
          }
          if (!(Number(packInventory()[pack.inventoryKey]) > 0)) break;
          if (opened >= PACKS_MAX_PER_RUN) {
            console.warn('[Better Codex] Pack run stopped: limit reached', { opened, limit: PACKS_MAX_PER_RUN });
            packsFailedAt = packTotal();
            return;
          }
          const result = await openOnePack(pack);
          if (!result) {
            console.warn('[Better Codex] Pack run stopped: open failed', { opened, packsLeft: packTotal() });
            packsFailedAt = packTotal();
            window.BAToast?.show({ mod: MOD_NAME, type: 'error', duration: PACK_TOAST_MS, message: t('packsError') });
            return;
          }
          opened++;
          window.BAToast?.show({ mod: MOD_NAME, duration: PACK_TOAST_MS, icon: pack.icon, message: packToastMessage(pack, result.fresh) });
          await new Promise((resolve) => setTimeout(resolve, PACK_GAP_MS));
        }
      }
      packsFailedAt = -1;
      console.log('[Better Codex] Pack run done', { opened });
    } finally {
      packsRunning = false;
    }
  }

  // What the last check decided, so the 5-second check logs only when that changes.
  let lastPackCheck = '';

  function checkPacks() {
    const total = packTotal();
    const decision = disposed ? 'disposed' : packsRunning ? 'running' : !packsOn() ? 'off'
      : !globalThis.state?.player ? 'no player state' : total === 0 ? 'no packs'
        : total === packsFailedAt ? `skipped after a failure at ${total}` : `opening ${total}`;
    if (decision !== lastPackCheck) {
      lastPackCheck = decision;
      console.log('[Better Codex] Pack check:', decision);
    }
    if (decision.startsWith('opening')) openAllPacks();
  }

  function removePacksUi() {
    packNodes.forEach((node) => node.remove());
    packNodes = [];
    closeButton?.style.removeProperty('order');
    closeButton = null;
  }

  // In the Codex footer: auto-open packs at the left, green while on and red while off, and Auto-find cards at
  // the right, after Close.
  function syncPacksButton(dialog) {
    const footer = [...dialog.querySelectorAll('.flex.justify-end')].filter((node) => node.querySelector(':scope > button')).pop();
    const close = footer?.querySelector(':scope > button:not([data-better-codex-packs])');
    if (!close) {
      if (lastPackFooter !== 'missing') console.warn('[Better Codex] Packs button not added: no footer found in the Codex dialog');
      lastPackFooter = 'missing';
      return;
    }
    if (packNodes[0]?.parentElement === footer) return paintPartnersFooter(dialog);
    lastPackFooter = 'found';
    console.log('[Better Codex] Packs button added to the Codex footer', { on: packsOn(), footerButtons: footer.querySelectorAll(':scope > button').length });
    removePacksUi();
    const button = element('button', close.className, t('autoOpenPacks'));
    button.type = 'button';
    button.title = t('autoOpenPacksTip');
    button.setAttribute('data-better-codex-packs', '');
    paintButton(button, packsOn() ? 'green' : 'red');
    button.addEventListener('click', () => {
      const on = !packsOn();
      localStorage.setItem(PACKS_KEY, on ? '1' : '0');
      console.log('[Better Codex] Auto-open packs', on ? 'on' : 'off', { packs: packTotal() });
      paintButton(button, on ? 'green' : 'red');
      packsFailedAt = -1;
      if (on) checkPacks();
    });
    const partnersButton = element('button', close.className);
    partnersButton.type = 'button';
    partnersButton.title = t('findPartnersTip');
    partnersButton.setAttribute('data-better-codex-packs', '');
    // Right after Close, the game's first button. Only the order is styled, as the game's nodes must not move.
    closeButton = close;
    closeButton.style.order = '-2';
    partnersButton.style.order = '-1';
    partnersButton.addEventListener('click', openPartners);
    const backButton = element('button', close.className, api?.i18n?.t('common.back') || 'Back');
    backButton.type = 'button';
    backButton.addEventListener('click', leavePartners);
    const group = element('div', 'flex flex-wrap');
    group.style.cssText = 'order:-3;margin-right:auto;gap:inherit;';
    group.append(button, backButton);
    packNodes = [group, partnersButton];
    paintPartnersFooter(dialog);
    footer.append(...packNodes);
  }

  // The one checkbox of the game's "Trade with" window, which has "You" and partner tabs.
  function onlyMissingBox() {
    return document.querySelector('[role="dialog"] [id$="-trigger-give"]')
      ?.closest('[role="dialog"]')?.querySelector('label > button[role="checkbox"]') || null;
  }

  // Sets each newly shown checkbox as it was left, by clicking it so the game applies its own filter.
  function restoreOnlyMissing() {
    const box = onlyMissingBox();
    if (!box || box.hasAttribute('data-better-codex-restored')) return;
    box.setAttribute('data-better-codex-restored', '');
    const saved = localStorage.getItem(ONLY_MISSING_KEY);
    if (saved !== null && (saved === '1') !== (box.getAttribute('aria-checked') === 'true')) box.click();
  }

  // Read after the click, once the game has updated the box. Clicking its text clicks it too.
  function saveOnlyMissing(event) {
    const box = onlyMissingBox();
    if (!box || !box.parentElement.contains(event.target)) return;
    setTimeout(() => {
      if (!disposed && box.isConnected) localStorage.setItem(ONLY_MISSING_KEY, box.getAttribute('aria-checked') === 'true' ? '1' : '0');
    }, 0);
  }

  // The game's totals leave exclusive cards out while its owned counts include them, so a count can
  // read 16/13. Per category, group ('outfit:mage') and card ('outfit:145'): every card in the catalog
  // (totals), the ones that are not exclusive (normal), and the exclusive cards by key.
  function catalogTotals() {
    if (totalsCache) return totalsCache;
    const rows = getCatalogRows();
    if (!rows) return null;
    const totals = new Map();
    const normal = new Map();
    const groups = new Map();
    const exclusive = new Map();
    const idFields = { ...CARD_ID_FIELDS, equip: 'gameId', room: 'roomId' };
    Object.entries(idFields).forEach(([category, idField]) => {
      rows[category]?.forEach((row) => {
        const key = `${category}:${row.card?.[idField]}`;
        const group = `${category}:${row.group}`;
        groups.set(key, group);
        if (row.codexAvailability === 'exclusive') exclusive.set(key, row.card);
        [category, group].forEach((scope) => {
          totals.set(scope, (totals.get(scope) || 0) + 1);
          if (row.codexAvailability !== 'exclusive') normal.set(scope, (normal.get(scope) || 0) + 1);
        });
      });
    });
    totalsCache = { totals, normal, groups, exclusive };
    return totalsCache;
  }

  // What your Codex lists per category and group: every card that is not exclusive plus the exclusives
  // you own, as the game hides the others. Null on another player's Codex, whose cards are not read here.
  function listedTotals(dialog) {
    const catalog = catalogTotals();
    if (!catalog || !dialog.querySelector(TRADES_BUTTON)) return null;
    try {
      const resolve = progressResolver();
      if (!resolve) return null;
      const listed = new Map(catalog.normal);
      catalog.exclusive.forEach((card, key) => {
        const [category] = key.split(':');
        if (!(resolve(card)?.count > 0)) return;
        [category, catalog.groups.get(key)].forEach((scope) => listed.set(scope, (listed.get(scope) || 0) + 1));
      });
      return listed;
    } catch (error) {
      console.warn('[Better Codex] Cannot count your exclusive cards:', error);
      return null;
    }
  }

  // Changes the number in one of React's text nodes. The game's text is kept on the node, as this runs
  // again on its own result.
  function rewriteCount(node, change) {
    const saved = node.betterCodexCount;
    const raw = saved?.written === node.nodeValue ? saved.raw : node.nodeValue;
    const written = raw.replace(/\d+/, change);
    node.betterCodexCount = { raw, written };
    if (node.nodeValue !== written) node.nodeValue = written;
  }

  // Only the digits of React's own text node change. The listed total stands in for the game's total of
  // cards that are not exclusive; any other total is a status filter's and stays. Without a listed total
  // the whole catalog is counted. Returns the count and whether it is complete.
  function setTotal(count, scope, listed) {
    const node = count?.lastChild;
    const catalog = catalogTotals();
    if (!catalog.totals.get(scope) || node?.nodeType !== Node.TEXT_NODE || !/^\d+\/\d+$/.test(count.textContent)) return null;
    rewriteCount(node, (shown) => {
      if (!listed) return catalog.totals.get(scope);
      return Number(shown) === (catalog.normal.get(scope) || 0) ? listed.get(scope) || 0 : shown;
    });
    const [owned, total] = count.textContent.split('/').map(Number);
    return { owned, total, complete: owned >= total };
  }

  function showFullTotals(dialog) {
    const catalog = catalogTotals();
    if (!catalog) return;
    const { groups } = catalog;
    const listed = listedTotals(dialog);
    dialog.querySelectorAll('nav button[data-category], nav button[data-section]').forEach((button) => {
      const scope = button.dataset.section || button.dataset.category;
      const count = button.querySelector(':scope > span.ml-auto');
      setTotal(count, scope, listed);
    });
    // The rows of the game's virtual list: category titles and group lines.
    dialog.querySelectorAll('[data-radix-scroll-area-viewport] div.absolute.left-0.top-0.w-full').forEach((row) => {
      const line = row.querySelector(':scope > div > span[data-complete]');
      if (line) {
        // A group line carries no key: the first card of the row below names the group.
        const key = row.nextElementSibling?.querySelector('[data-entry-key^="codex:"]')?.dataset.entryKey;
        const group = key && groups.get(key.slice('codex:'.length));
        const result = group && setTotal(line, group, listed);
        if (result && line.dataset.complete !== String(result.complete)) line.dataset.complete = String(result.complete);
        return;
      }
      const title = row.querySelector(':scope > div > div.flex');
      const source = title?.querySelector(':scope > img')?.getAttribute('src');
      const category = Object.keys(CATEGORY_ICONS).find((key) => source === `/assets/icons/${CATEGORY_ICONS[key]}.png`);
      const count = title?.querySelector(':scope > span.ml-auto');
      const result = category && setTotal(count, category, listed);
      const fill = result && title.nextElementSibling?.firstElementChild?.firstElementChild;
      if (!fill) return;
      fill.style.width = `${Math.min(100, (result.owned / result.total) * 100)}%`;
      fill.style.background = result.complete ? 'rgb(248, 200, 16)' : 'rgb(96, 192, 96)';
    });
  }

  // Sidebar counts of categories and groups, yours or a searched player's.
  const SIDEBAR_COUNTS = 'nav button[data-category] > span.ml-auto, nav button[data-section] > span.ml-auto';

  function colorComplete(dialog) {
    dialog.querySelectorAll(SIDEBAR_COUNTS).forEach((count) => {
      const [owned, total] = count.textContent.split('/').map(Number);
      const color = total > 0 && owned >= total ? MAXED_COLOR : '';
      count.style.color = color;
    });
  }

  function handleInput(event) {
    if (event.target.id !== SEARCH_ID) return;
    closePartners();
    sync();
  }

  // Lets go of what was added to a window that is gone.
  function releaseCodex() {
    window.Outfiter?.setCodexHidden?.(false);
    partnersView = null;
    stopPartners();
    removeResult();
    removeSpares();
    removeExtras();
    titleNode = null;
    selected = null;
    hiddenCache = null;
    ownedCache = null;
  }

  function sync() {
    checkOffersOnOpen();
    // This runs on every DOM change, and everything below lives in a window.
    if (!document.querySelector('[role="dialog"]')) {
      releaseCodex();
      removeAutoUi();
      removeHistory();
      historyAskedFor = null;
      removePacksUi();
      return;
    }
    syncAutoAccept();
    markAutoTrades();
    syncHistory();
    restoreOnlyMissing();
    const search = document.getElementById(SEARCH_ID);
    const dialog = search?.closest('[role="dialog"]');
    if (!dialog) {
      removePacksUi();
      return releaseCodex();
    }
    syncPacksButton(dialog);
    window.Outfiter?.setCodexHidden?.(true);
    applyTitle(dialog);
    syncExtras(dialog, search.value.trim());
    syncExtrasButton(dialog, search.value.trim());
    syncResult(dialog, search.value.trim());
    if (extraPick) removeSpares();
    else if (!partnersView) syncSpares(dialog);
    showFullTotals(dialog);
    colorComplete(dialog);
    markTracked(dialog);
    markTradesButton(dialog);
  }

  let observer = new MutationObserver(sync);
  observer.observe(document.body, { childList: true, subtree: true, ignoreBoardChurn: true, attributeFilter: ['data-highlighted', 'data-entry-key'] });
  document.addEventListener('input', handleInput);
  document.addEventListener('click', saveOnlyMissing, true);
  document.addEventListener('click', handleClick, true);
  window.addEventListener('storage', handleStorage);
  sync();
  checkWhenLoaded(LOAD_WAIT_SECONDS);
  if (!packTimer) packTimer = setInterval(checkPacks, PACK_CHECK_MS);

  exports = {
    cleanup: () => {
      disposed = true;
      stopPartners();
      partners = null;
      partnersView = null;
      window.Outfiter?.setCodexHidden?.(false);
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      document.removeEventListener('input', handleInput);
      document.removeEventListener('click', saveOnlyMissing, true);
      document.removeEventListener('click', handleClick, true);
      document.querySelectorAll('[data-better-codex-extras-row], [data-better-codex-extras-menu], [data-better-codex-extras-title]').forEach((node) => node.remove());
      document.querySelectorAll('[data-better-codex-in-extras]').forEach((dialog) => syncGameSelection(dialog, false));
      removeExtras();
      hiddenCache = null;
      progressCache = null;
      totalsCache = null;
      ownedCache = null;
      window.removeEventListener('storage', handleStorage);
      trackedCache = null;
      failedAccepts.clear();
      gameModules.clear();
      wordCache.clear();
      webpackRequire = null;
      onlyMissingBox()?.removeAttribute('data-better-codex-restored');
      clearTimeout(lookupTimer);
      clearTimeout(trackTimer);
      clearTimeout(followTimer);
      followTimer = null;
      pendingLookup = '';
      players.clear();
      unknownNames.clear();
      removeResult();
      removeSpares();
      removeAutoUi();
      removeHistory();
      historyTrades = [];
      clearInterval(packTimer);
      packTimer = null;
      removePacksUi();
      announced.clear();
      offerToast = null;
      spares.clear();
      document.getElementById(SEARCH_ID)?.closest('[role="dialog"]')
        ?.querySelectorAll(SIDEBAR_COUNTS).forEach((count) => count.style.removeProperty('color'));
      document.querySelectorAll('[data-better-codex-mark]').forEach(removeMark);
      document.querySelectorAll('[data-better-codex-auto-tag]').forEach((tag) => tag.remove());
      document.querySelectorAll('[data-better-codex-on]').forEach((button) => button.removeAttribute('data-better-codex-on'));
      document.getElementById(STYLE_ID)?.remove();
      restoreTitle();
      titleNode = null;
      window.BAToast?.clearMod(MOD_NAME);
      window.__betterCodexLoaded = false;
    }
  };
})();
