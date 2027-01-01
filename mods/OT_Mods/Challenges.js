// =======================
// Challenges Mod for Bestiary Arena
// =======================
console.log('[Challenges Mod] Initializing...');

// =======================
// 1. Constants
// =======================

// Same size as Cyclopedia modal (from Super Mods/Cyclopedia.js LAYOUT_CONSTANTS)
const CHALLENGES_MODAL_CONFIG = {
  width: 950,
  height: 700,
  viewportPadding: 16,
  minWidth: 280,
  minHeight: 360
};
const CHALLENGE_GOLD = 'rgb(248, 200, 16)';
const CHALLENGE_GREEN = '#98c379';
const CHALLENGE_RED = '#ff6b6b';

/** Layout of the Challenges window. Frames, buttons, tabs and scrollbars come from window.BAPanelStyle. */
const CHALLENGES_CSS = `
  .challenges-head { display: flex; justify-content: space-between; align-items: center; margin: 2px; padding: 3px 4px 3px 8px; flex: 0 0 auto; }
  .challenges-head p { font-weight: 400; }
  .challenges-dialog-body { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; }
  .challenges-foot { display: flex; justify-content: flex-end; align-items: center; gap: 4px; margin: 2px; padding: 4px; flex: 0 0 auto; }
  .challenges-foot button { min-width: 90px; height: 25px; }
  .challenges-modal-content { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; line-height: 17px; container-type: inline-size; }
  .challenges-modal-content p { margin: 0; }
  .challenges-modal-content .ba-panel-tab[data-tab="2"] { flex: 0 0 34px; min-width: 34px; }
  .challenges-content { flex: 1 1 0; min-height: 0; margin: 2px; display: flex; flex-direction: column; }
  .challenges-view { flex: 1 1 0; min-height: 0; gap: 2px; }
  .challenges-col { display: flex; flex-direction: column; gap: 2px; flex: 1 1 0; min-width: 0; min-height: 0; }
  .challenges-col-left { flex: 0 0 236px; }
  .challenges-col-right { flex: 0 0 338px; }
  .challenges-box { display: flex; flex-direction: column; gap: 2px; flex: 1 1 0; min-width: 0; min-height: 0; }
  .challenges-box-fit { flex: 0 0 auto; }
  .challenges-box-title { margin: 0; padding: 3px 8px 4px; text-align: center; font-weight: 400; flex: 0 0 auto; }
  .challenges-box-body { padding: 6px; display: flex; flex-direction: column; gap: 5px; }
  .challenges-muted { color: #a9b0bc; }
  .challenges-gold { color: ${CHALLENGE_GOLD}; }
  .challenges-good { color: ${CHALLENGE_GREEN}; }
  .challenges-bad { color: ${CHALLENGE_RED}; }
  .challenges-empty { padding: 24px 12px; text-align: center; }
  .challenges-switch { display: flex; justify-content: space-between; }
  .challenges-switch button { color: #a9b0bc; margin-left: 8px; }
  .challenges-switch button[aria-pressed="true"] { color: ${CHALLENGE_GOLD}; }
  .challenges-summary { display: flex; align-items: center; gap: 8px; }
  .challenges-summary > img { width: 68px; height: 68px; flex: 0 0 auto; object-fit: cover; }
  .challenges-summary > div { flex: 1 1 0; min-width: 0; }
  .challenges-facts { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 6px; margin: 0; }
  .challenges-facts dt { color: #a9b0bc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .challenges-facts dd { margin: 0; text-align: right; }
  .challenges-slot { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; width: 34px; height: 34px; overflow: hidden; }
  /* Only a picture of its own: inside an item portrait the image is a strip with all animation frames */
  .challenges-slot > img { max-width: 32px; max-height: 32px; object-fit: contain; }
  .challenges-slot-big, .challenges-slot-big > img { width: 42px; height: 42px; max-width: none; max-height: none; }
  .challenges-slots { display: flex; flex-wrap: wrap; gap: 2px; }
  .challenges-list { display: flex; flex-direction: column; gap: 3px; }
  .challenges-card { display: flex; align-items: center; gap: 5px; padding: 3px 6px 3px 3px; min-height: 50px; }
  .challenges-card-who { flex: 0 0 104px; min-width: 0; }
  .challenges-card-who img { display: inline; width: 10px; height: 10px; }
  .challenges-clip { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .challenges-stats { flex: 1 1 0; min-width: 0; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 3px; }
  .challenges-stat { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; row-gap: 3px; }
  .challenges-stat img { width: 9px; height: 9px; }
  .challenges-bar { flex: none; width: 100%; height: 3px; background: #000; }
  .challenges-bar > span { display: block; height: 100%; }
  .challenges-table { width: 100%; border-collapse: collapse; }
  .challenges-table th { text-align: left; font-weight: 400; color: #a9b0bc; }
  .challenges-table th, .challenges-table td { padding: 4px; max-width: 102px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .challenges-table .challenges-number { text-align: right; }
  .challenges-table tr.challenges-me td { color: ${CHALLENGE_GOLD}; background: rgba(255, 255, 255, 0.07); }
  .challenges-table .ba-panel-button { height: 19px; padding: 0 6px; margin-left: auto; }
  .challenges-switch + * :is(th, td) { max-width: 78px; padding: 4px 3px; }
  .challenges-route td { max-width: 150px; }
  .challenges-route tr:nth-child(even) td { background: rgba(255, 255, 255, 0.03); }
  .challenges-route img { width: 24px; height: 24px; max-width: none; }
  .challenges-category { display: flex; align-items: center; gap: 6px; padding: 3px; text-align: left; }
  .challenges-category img { width: 24px; height: 24px; flex: none; }
  .challenges-category .challenges-clip { flex: 1 1 0; min-width: 0; }
  .challenges-category[aria-pressed="true"] { background: rgba(255, 255, 255, 0.07); color: ${CHALLENGE_GOLD}; }
  .challenges-steps { margin: 0; padding-left: 18px; list-style: decimal; display: flex; flex-direction: column; gap: 5px; }
  .challenges-clock { font-size: 32px; line-height: 36px; text-align: center; }
  @container (max-width: 760px) {
    .challenges-view { flex-direction: column; overflow-y: auto; }
    .challenges-col, .challenges-box { flex: 0 0 auto !important; }
    .challenges-box > *, .challenges-box > * > .relative { flex: 0 0 auto !important; }
  }
`;

/** One game button in its current state: `look` is a button class of BAPanelStyle ('button', 'buttonPrimary', ...). */
function setChallengesButton(button, look, { label, disabled = false, hidden = false } = {}) {
  button.className = window.BAPanelStyle.classes[look];
  button.disabled = disabled;
  button.style.display = hidden ? 'none' : '';
  if (label != null) button.textContent = label;
}

function createChallengesElement(tag, className, text) {
  var el = document.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = text;
  return el;
}

/**
 * Leaderboard table. headers: [text | { text, number: true }]; number columns are right-aligned.
 * rows: [{ cells: [text | Node | { text, title }], own, onContextMenu }]; `own` marks the player's row.
 */
function createChallengesTable(headers, rows) {
  var table = createChallengesElement('table', 'challenges-table');
  var columnClass = function(index) { return headers[index].number ? 'challenges-number' : ''; };
  var head = createChallengesElement('tr');
  headers.forEach(function(header, index) {
    head.appendChild(createChallengesElement('th', columnClass(index), header.text != null ? header.text : header));
  });
  table.appendChild(head);
  rows.forEach(function(row) {
    var tr = createChallengesElement('tr', row.own ? 'challenges-me' : '');
    row.cells.forEach(function(cell, index) {
      var td = createChallengesElement('td', columnClass(index));
      if (isChallengeDomNode(cell)) {
        td.appendChild(cell);
      } else if (cell && typeof cell === 'object') {
        td.textContent = cell.text;
        td.title = cell.title || '';
        if (cell.title) td.style.cursor = 'help';
      } else {
        td.textContent = cell;
      }
      tr.appendChild(td);
    });
    if (row.onContextMenu) tr.addEventListener('contextmenu', row.onContextMenu);
    table.appendChild(tr);
  });
  return table;
}

const HEADER_BUTTON_CHECK_INTERVAL = 1000;

// Challenge start logic (random map + creatures + CustomBattle)
const CHALLENGE_TILE_INDEX_MAX = 99;
const CHALLENGE_CREATURE_GAMEID_MAX = 400;
const CHALLENGE_CUSTOMBATTLES_WAIT_MS = 50;
const CHALLENGE_CUSTOMBATTLES_MAX_RETRIES = 40;
const CHALLENGE_SANDBOX_DELAY_MS = 800;
const CHALLENGE_LEVEL_MIN = 10;
const CHALLENGE_LEVEL_MAX = 200;
const CHALLENGE_GENE_MIN = 0;
const CHALLENGE_GENE_MAX = 50;
const CHALLENGE_EQUIP_STATS = ['ad', 'ap', 'hp'];
const CHALLENGE_EQUIP_TIER_MIN = 1;
const CHALLENGE_EQUIP_TIER_MAX = 5;
const CHALLENGE_EQUIP_GAMEID_MAX = 300;
const CHALLENGE_LEADERBOARD_TOP = 10;
const CHALLENGE_LEADERBOARD_SAVE_ATTEMPTS = 5;
const CHALLENGE_LEADERBOARD_RETRY_MS = 500;
const CHALLENGE_FIREBASE_TIMEOUT_MS = 15 * 1000;
/** Max villain creatures per challenge roll (1 to this value, inclusive). */
const CHALLENGE_MAX_VILLAINS = 10;
/** Player arsenal for solo/PvPvE challenges: count, level, and gene value per stat. */
/** Player arsenal size = factor × rolled enemy count (e.g. 4 enemies → 8 creatures + 8 equips). */
const CHALLENGE_PLAYER_ARSENAL_ENEMY_COUNT_FACTOR = 2;
const CHALLENGE_PLAYER_LEVEL = 99;
const CHALLENGE_PLAYER_GENE_VALUE = 20;
/** Time the room gets to load before the player arsenal is applied. */
const CHALLENGE_PLAYER_ARSENAL_APPLY_DELAY_MS = 200;
/** Base bonus points per rolled arsenal creature/equipment before strength reduction (÷ creature/equip mult). */
const CHALLENGE_PLAYER_ARSENAL_ITEM_BASE_POINTS = 500;
/** Creatures excluded from random challenge rolls (display names, case-insensitive). */
const CHALLENGE_BLOCKED_SPAWN_CREATURE_NAMES = ['Rahemos'];
/** Per-creature chance to roll awakened (non-awakenable creatures never awaken). */
const CHALLENGE_AWAKEN_ROLL_CHANCE = 0.5;
/** Difficulty contribution multiplier for an awakened villain creature. */
const CHALLENGE_AWAKEN_DIFFICULTY_MULT = 1.5;
const CHALLENGE_AWAKEN_STAR_TIER = 6;
const CHALLENGE_AWAKEN_ICON_URL = 'https://bestiaryarena.com/assets/icons/star-tier-awaken.png';
/** localStorage key for personal (non-global) challenge runs, keyed by player name. */
const CHALLENGE_PERSONAL_RECORDS_KEY = 'bestiary_challenges_personal';
/** Max personal records kept per player in localStorage. */
const CHALLENGE_PERSONAL_RECORDS_MAX = 10;
/** Delay in ms between each slot reveal (map → creature → equipment → … → summary). */
const ROLL_SLOT_DELAY_MS = 200;
const ARSENAL_ROLL_SLOT_DELAY_MS = 150;
/** Interval in ms between reel "ticks" (one-armed bandit spin). */
const ROLL_REEL_TICK_MS = 70;

/** Grade bonus points added to challenge score (by grade string, case-insensitive). S+ = 1500, each rank below −250. F = 0. */
var CHALLENGE_GRADE_POINTS = {
  's+': 1500,
  's': 1250,
  'a': 1000,
  'b': 750,
  'c': 500,
  'd': 250,
  'f': 0
};

// Firebase (same base URL as Quests/Guilds)
const CHALLENGE_FIREBASE_CONFIG = {
  firebaseUrl: 'https://vip-list-messages-default-rtdb.europe-west1.firebasedatabase.app'
};

// =======================
// 2. Challenge Leaderboard (Firebase)
// =======================

function getChallengeLeaderboardPath() {
  return CHALLENGE_FIREBASE_CONFIG.firebaseUrl + '/challenges/leaderboard';
}

function getCurrentPlayerName() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.state && globalThis.state.player) {
      var ctx = globalThis.state.player.getSnapshot && globalThis.state.player.getSnapshot();
      if (ctx && ctx.context && ctx.context.name) return ctx.context.name;
    }
    if (typeof window !== 'undefined' && window.gameState && window.gameState.player && window.gameState.player.name) {
      return window.gameState.player.name;
    }
  } catch (e) {}
  return 'Unknown';
}

function challengesText(key, params) {
  return context.api.i18n.t(key, params);
}

var CHALLENGE_PROFILE_URL_BASE = 'https://bestiaryarena.com/profile/';

function getChallengePlayerProfileUrl(playerName) {
  return CHALLENGE_PROFILE_URL_BASE + encodeURIComponent(String(playerName || '').trim());
}

function isChallengeLinkablePlayerName(playerName) {
  var name = (playerName != null && String(playerName).trim()) ? String(playerName).trim() : '';
  if (!name || name === '—' || name === 'Unknown') return false;
  var fallback = challengesText('mods.challenges.opponentFallback');
  if (fallback && name === fallback) return false;
  return true;
}

/** Profile <a> for a player name, or a plain <span> when the name is not linkable. */
function createChallengePlayerProfileLink(playerName, options) {
  options = options || {};
  var name = (playerName != null && String(playerName).trim()) ? String(playerName).trim() : '';
  var el;
  if (isChallengeLinkablePlayerName(name)) {
    el = document.createElement('a');
    el.href = getChallengePlayerProfileUrl(name);
    el.target = '_blank';
    el.rel = 'noopener noreferrer';
    el.textContent = name;
    el.title = challengesText('mods.challenges.openProfileTitle', { name });
  } else {
    el = document.createElement('span');
    el.textContent = name || (options.emptyText != null ? options.emptyText : '—');
  }
  el.style.cssText = options.style || ('color:' + CHALLENGE_GOLD + '; text-decoration:none; cursor:pointer;');
  if (!isChallengeLinkablePlayerName(name)) el.style.cursor = 'default';
  if (options.className) el.className = options.className;
  return el;
}

/** Build a node from a template with `{name}` replaced by a profile link. Extra `{key}` replacements via `replacements`. */
function buildChallengeTemplateWithProfileName(template, playerName, replacements) {
  var wrap = document.createElement('span');
  wrap.style.whiteSpace = 'pre-line';
  var text = String(template || '');
  if (replacements && typeof replacements === 'object') {
    Object.keys(replacements).forEach(function(k) {
      text = text.split('{' + k + '}').join(String(replacements[k]));
    });
  }
  var parts = text.split('{name}');
  if (parts.length === 1) {
    wrap.textContent = text;
    return wrap;
  }
  for (var i = 0; i < parts.length; i++) {
    if (parts[i]) wrap.appendChild(document.createTextNode(parts[i]));
    if (i < parts.length - 1) wrap.appendChild(createChallengePlayerProfileLink(playerName));
  }
  return wrap;
}

function isChallengeDomNode(value) {
  return !!(value && typeof value === 'object' && value.nodeType);
}

/** Every call rejects when Firebase does not answer with success: a failed read must never look like an empty database. */
var ChallengeFirebaseService = {
  request: async function(path, method, data) {
    var options = { method: method, signal: AbortSignal.timeout(CHALLENGE_FIREBASE_TIMEOUT_MS) };
    if (data !== undefined) {
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify(data);
    }
    var response = await fetch(path + '.json', options);
    if (!response.ok) throw new Error(method + ' ' + response.status);
    return response.json();
  },
  /** defaultReturn is for a path that holds nothing. */
  get: async function(path, defaultReturn) {
    var value = await this.request(path, 'GET');
    return value != null ? value : (defaultReturn !== undefined ? defaultReturn : null);
  },
  put: function(path, data) { return this.request(path, 'PUT', data); },
  patch: function(path, data) { return this.request(path, 'PATCH', data); },
  delete: function(path) { return this.request(path, 'DELETE'); }
};

/** Firebase keys cannot contain . $ # [ ] / — sanitize for queue paths */
function sanitizeFirebaseKeyForChallenges(name) {
  if (name == null || typeof name !== 'string') return 'unknown';
  return name
    .replace(/\./g, '_')
    .replace(/\$/g, '_')
    .replace(/#/g, '_')
    .replace(/\[/g, '_')
    .replace(/\]/g, '_')
    .replace(/\//g, '_')
    .trim() || 'unknown';
}

// Multiplayer queue Firebase paths (same DB as leaderboard)
var CHALLENGE_MULTIPLAYER_BASE = CHALLENGE_FIREBASE_CONFIG.firebaseUrl + '/challenges-multiplayer';
function getMultiplayerQueuePath() { return CHALLENGE_MULTIPLAYER_BASE + '/queue'; }
function getMultiplayerMatchesPath() { return CHALLENGE_MULTIPLAYER_BASE + '/matches'; }
function getMultiplayerPlayerMatchesPath() { return CHALLENGE_MULTIPLAYER_BASE + '/playerMatches'; }
function getMultiplayerRatingsPath() { return CHALLENGE_MULTIPLAYER_BASE + '/ratings'; }
function getMultiplayerMatchPath(matchId) { return getMultiplayerMatchesPath() + '/' + matchId; }

/** Deletes without waiting for the answer; a failure is only logged. */
function removeMultiplayerPath(path) {
  return ChallengeFirebaseService.delete(path).catch(function(err) {
    console.warn('[Challenges MP] delete failed', path, err);
  });
}

/** Deletes a match and both playerMatches entries that point to it. */
function deleteMatchRecords(matchId) {
  removeMultiplayerPath(getMultiplayerMatchPath(matchId));
  getMatchPlayerKeys(matchId).forEach(function(key) {
    removeMultiplayerPath(getMultiplayerPlayerMatchesPath() + '/' + key);
  });
}

/**
 * After a finished match: this player's own pointer goes at once, so joining the queue again cannot find the old match.
 * The match itself stays a while for the other player's last poll. A rematch has the same id, so it is only deleted
 * when it is still the same match.
 */
function deleteCompletedMatchFromFirebase(matchId, myKey, createdAt) {
  removeMultiplayerPath(getMultiplayerPlayerMatchesPath() + '/' + myKey);
  setTimeout(function() {
    ChallengeFirebaseService.get(getMultiplayerMatchPath(matchId)).then(function(match) {
      if (match && match.createdAt === createdAt) deleteMatchRecords(matchId);
    }).catch(function(err) {
      console.warn('[Challenges MP] could not delete the finished match', err);
    });
  }, CHALLENGE_MP_MATCH_DELETE_DELAY_MS);
}

/** Build result payload from cached match scores (both players must have numeric scores). */
function buildMultiplayerResultDataFromContext(ctx) {
  if (!ctx || !ctx.matchId) return null;
  var keys = getMatchPlayerKeys(ctx.matchId);
  if (keys.length < 2 || !ctx.cachedMatch || !ctx.cachedMatch.scores) return null;
  var scores = ctx.cachedMatch.scores;
  if (typeof scores[keys[0]] !== 'number' || typeof scores[keys[1]] !== 'number') return null;
  var name1 = getMatchPlayerNameForKey(ctx.cachedMatch, keys[0]);
  var name2 = getMatchPlayerNameForKey(ctx.cachedMatch, keys[1]);
  return { score1: scores[keys[0]], score2: scores[keys[1]], key1: keys[0], key2: keys[1], name1: name1, name2: name2 };
}

/** Show match result once and clear multiplayer battle context. ratingsUpdate: call updateMultiplayerRatingsAfterMatch when true. */
function finishMultiplayerMatch(ctx, resultData, ratingsUpdate) {
  if (!ctx || ctx.resultShown) return;
  ctx.resultShown = true;
  stopMultiplayerChallengeToast();
  if (resultData) {
    if (ratingsUpdate) {
      updateMultiplayerRatingsAfterMatch(resultData.key1, resultData.key2, resultData.name1, resultData.name2, resultData.score1, resultData.score2).then(function() {
        showMultiplayerResult(ctx, resultData);
      }).catch(function() {
        showMultiplayerResult(ctx, resultData);
      });
    } else {
      showMultiplayerResult(ctx, resultData);
    }
  } else {
    showMultiplayerResult(ctx, null);
  }
  challengeMultiplayerContext = null;
}

var CHALLENGE_MP_DEFAULT_RATING = 1000;
var CHALLENGE_MP_ELO_K = 32;

/** Get current ratings for two players (default 1000 if missing). Returns { r1, r2, name1, name2, matches1, matches2 }. */
function getMultiplayerRatingsForMatch(key1, key2, name1, name2) {
  var path = getMultiplayerRatingsPath();
  return ChallengeFirebaseService.get(path, null).then(function(ratings) {
    var data = (ratings && typeof ratings === 'object') ? ratings : {};
    var r1 = (data[key1] && typeof data[key1].rating === 'number') ? data[key1].rating : CHALLENGE_MP_DEFAULT_RATING;
    var r2 = (data[key2] && typeof data[key2].rating === 'number') ? data[key2].rating : CHALLENGE_MP_DEFAULT_RATING;
    var matches1 = (data[key1] && typeof data[key1].matches === 'number') ? data[key1].matches : 0;
    var matches2 = (data[key2] && typeof data[key2].matches === 'number') ? data[key2].matches : 0;
    return { r1: r1, r2: r2, name1: name1 || key1, name2: name2 || key2, matches1: matches1, matches2: matches2 };
  });
}

/** Elo: expected score E = 1 / (1 + 10^((oppRating - myRating)/400)); newRating = oldRating + K * (actual - E). actual: 1 win, 0.5 draw, 0 loss.
 * Only counts as a match (increments matches) when both scores are submitted — i.e. completed match (win/draw/loss).
 * @param {boolean} [isForfeit] - If true, rating change is scaled to 10% (forfeit wins/losses count less). */
function updateMultiplayerRatingsAfterMatch(key1, key2, name1, name2, score1, score2, isForfeit) {
  var completed = typeof score1 === 'number' && typeof score2 === 'number';
  if (!completed) return Promise.resolve();
  var actual1 = score1 > score2 ? 1 : score1 < score2 ? 0 : 0.5;
  var actual2 = score2 > score1 ? 1 : score2 < score1 ? 0 : 0.5;
  var k = (isForfeit === true) ? (CHALLENGE_MP_ELO_K * 0.1) : CHALLENGE_MP_ELO_K;
  return getMultiplayerRatingsForMatch(key1, key2, name1, name2).then(function(data) {
    var r1 = data.r1;
    var r2 = data.r2;
    var e1 = 1 / (1 + Math.pow(10, (r2 - r1) / 400));
    var e2 = 1 - e1;
    var newR1 = Math.round(r1 + k * (actual1 - e1));
    var newR2 = Math.round(r2 + k * (actual2 - e2));
    newR1 = Math.max(0, newR1);
    newR2 = Math.max(0, newR2);
    var path = getMultiplayerRatingsPath();
    var patch = {};
    patch[key1] = { rating: newR1, name: (name1 && String(name1).trim()) || key1, matches: (data.matches1 || 0) + 1 };
    patch[key2] = { rating: newR2, name: (name2 && String(name2).trim()) || key2, matches: (data.matches2 || 0) + 1 };
    return ChallengeFirebaseService.patch(path, patch);
  }).catch(function(err) {
    console.warn('[Challenges MP] update ratings error', err);
  });
}

/** Ensure a player has a rating entry (1000 if new). Call when they join queue so they appear on leaderboard. */
function ensureMultiplayerRating(playerKey, playerName) {
  if (!playerKey) return Promise.resolve();
  var path = getMultiplayerRatingsPath();
  return ChallengeFirebaseService.get(path, null).then(function(ratings) {
    var data = (ratings && typeof ratings === 'object') ? ratings : {};
    if (data[playerKey] && typeof data[playerKey].rating === 'number') return;
    var patch = {};
    patch[playerKey] = { rating: CHALLENGE_MP_DEFAULT_RATING, name: (playerName && String(playerName).trim()) || playerKey, matches: 0 };
    return ChallengeFirebaseService.patch(path, patch);
  }).catch(function(err) {
    console.warn('[Challenges MP] ensure rating error', err);
  });
}

/** Load all ratings, return array sorted by rating desc, then matches desc, then name asc. */
function loadMultiplayerRatingLeaderboard() {
  var path = getMultiplayerRatingsPath();
  return ChallengeFirebaseService.get(path, null).then(function(ratings) {
    if (!ratings || typeof ratings !== 'object') return [];
    var entries = [];
    Object.keys(ratings).forEach(function(key) {
      var v = ratings[key];
      if (v && typeof v.rating === 'number') {
        entries.push({ key: key, name: (v.name && String(v.name).trim()) || key, rating: v.rating, matches: (typeof v.matches === 'number' ? v.matches : 0) });
      }
    });
    entries.sort(function(a, b) {
      if (a.rating !== b.rating) return b.rating - a.rating;
      if ((a.matches || 0) !== (b.matches || 0)) return (b.matches || 0) - (a.matches || 0);
      return (a.name || a.key).localeCompare(b.name || b.key, undefined, { sensitivity: 'base' });
    });
    return entries;
  });
}

/**
 * This player's queue and match state. It lives outside the window, so the queue goes on when the window is closed.
 * clientToken identifies this tab. Change it, then call onMultiplayerStateChanged().
 */
var multiplayerState = {};
clearMultiplayerStateFields(multiplayerState);
/** Locale key: why the player is not in the queue (error, expired match). */
var multiplayerNotice = null;
var multiplayerJoining = false;
/** The queue or match toast of this state; another challenge toast may have replaced it. */
var multiplayerStateToast = null;
/** The one poll that runs while in the queue or while a match waits to be accepted. */
var multiplayerPollIntervalId = null;
var multiplayerPollPending = false;
/** Map, enemies and arsenal of the accepted match until its battle starts; shown when the window is opened in between. */
var multiplayerRoll = null;
var multiplayerResultModal = null;

function generateMultiplayerClientToken() {
  return 'ct_' + Date.now() + '_' + Math.random().toString(36).slice(2, 12);
}

/** Clear all queue/match fields (does not stop timers or touch Firebase). */
function clearMultiplayerStateFields(state) {
  Object.assign(state, {
    myKey: null, inQueue: false, matchedOpponent: null, joinedAt: null, queueCount: 0, clientToken: null,
    matchId: null, myAccepted: false, bothAccepted: false, matchCreatedAt: null
  });
}

/** Shows the current state in the top nav, the toast and the open window. */
function onMultiplayerStateChanged() {
  updateChallengesNavHeaderMatchAlert();
  updateMultiplayerStateToast();
  if (challengesWindow) challengesWindow.refresh();
}

/** Back to "not in the queue". noticeKey: why, shown in the window. */
function resetMultiplayerState(noticeKey) {
  stopMultiplayerPoll();
  clearMultiplayerStateFields(multiplayerState);
  multiplayerJoining = false;
  multiplayerNotice = noticeKey || null;
  onMultiplayerStateChanged();
}

function stopMultiplayerPoll() {
  clearInterval(multiplayerPollIntervalId);
  multiplayerPollIntervalId = null;
}

/** Runs poll() now and every second. A slow answer delays the next request instead of piling up. */
function startMultiplayerPoll(poll) {
  stopMultiplayerPoll();
  function tick() {
    onMultiplayerStateChanged();
    if (multiplayerPollPending) return;
    multiplayerPollPending = true;
    poll().catch(function(err) {
      console.warn('[Challenges MP] poll failed, trying again', err);
    }).finally(function() {
      multiplayerPollPending = false;
    });
  }
  multiplayerPollIntervalId = setInterval(tick, CHALLENGE_MP_QUEUE_POLL_MS);
  tick();
}

function getMultiplayerAcceptSecondsLeft() {
  var elapsed = Date.now() - (multiplayerState.matchCreatedAt || Date.now());
  return Math.max(0, Math.ceil((CHALLENGE_MP_ACCEPT_DEADLINE_MS - elapsed) / 1000));
}

function getMultiplayerWaitTime() {
  return formatTimeRemainingMs(Date.now() - (multiplayerState.joinedAt || Date.now()));
}

/** Keeps the queue or match toast in step with the state. */
function updateMultiplayerStateToast() {
  var state = multiplayerState;
  var message = null;
  var needsAccept = false;
  if (state.matchId && state.bothAccepted) {
    message = challengesText('mods.challenges.multiplayer.matchAccepted');
  } else if (state.matchId) {
    needsAccept = !state.myAccepted;
    message = buildChallengeTemplateWithProfileName(
      challengesText(needsAccept ? 'mods.challenges.multiplayer.acceptMatchPromptWithin' : 'mods.challenges.multiplayer.waitingForAcceptWithin'),
      state.matchedOpponent,
      { n: getMultiplayerAcceptSecondsLeft() }
    );
  } else if (state.inQueue) {
    message = challengesText('mods.challenges.multiplayer.queueStatus', { count: state.queueCount, time: getMultiplayerWaitTime() });
  }
  var shown = multiplayerStateToast && multiplayerStateToast === challengesPersistentToastHandle;
  if (!message) {
    if (shown) removeChallengesPersistentToast();
    multiplayerStateToast = null;
  } else if (shown) {
    multiplayerStateToast.updateMessage(message);
    multiplayerStateToast.setAcceptVisible(needsAccept);
  } else if (!challengesPersistentToastHandle || state.matchId) {
    // While only waiting, the toast of a running solo challenge keeps its place
    multiplayerStateToast = showChallengesToast(message, {
      showAccept: needsAccept,
      acceptLabel: challengesText('mods.challenges.multiplayer.acceptMatch'),
      onClose: leaveMultiplayerQueue
    });
  }
}

/** Return [key1, key2] from matchId (e.g. "key1_key2"). Keys are sorted alphabetically in matchId. */
function getMatchPlayerKeys(matchId) {
  if (!matchId || typeof matchId !== 'string') return [];
  return matchId.split('_');
}

/** Display name for a player Firebase key on a match or cached match snapshot. */
function getMatchPlayerNameForKey(match, playerKey) {
  if (!playerKey) return '';
  var k = String(playerKey);
  if (!match || typeof match !== 'object') return k;
  if (match.player1Key != null && String(match.player1Key) === k) {
    return (match.player1 != null && String(match.player1).trim()) ? String(match.player1).trim() : k;
  }
  if (match.player2Key != null && String(match.player2Key) === k) {
    return (match.player2 != null && String(match.player2).trim()) ? String(match.player2).trim() : k;
  }
  return k;
}

/** Keep cachedMatch player names aligned to matchId key order (keys[0], keys[1]). */
function syncCachedMatchPlayersFromMatch(cachedMatch, match, matchId) {
  var keys = getMatchPlayerKeys(matchId);
  if (keys.length < 2) return cachedMatch;
  var cm = cachedMatch || {};
  cm.player1Key = keys[0];
  cm.player2Key = keys[1];
  cm.player1 = getMatchPlayerNameForKey(match, keys[0]);
  cm.player2 = getMatchPlayerNameForKey(match, keys[1]);
  return cm;
}

/** A match was found or created: poll it until both players accept or the time is up. */
function startMultiplayerMatch(opponent, matchId, createdAt) {
  console.log('[Challenges MP] matched with', opponent, matchId);
  challengeMpRollStartedForMatchId = null;
  challengeMpRollWriteStartedForMatchId = null;
  Object.assign(multiplayerState, {
    inQueue: false, matchedOpponent: opponent, matchId: matchId, myAccepted: false, bothAccepted: false,
    matchCreatedAt: typeof createdAt === 'number' ? createdAt : Date.now()
  });
  startMultiplayerPoll(pollMultiplayerAcceptance);
}

var CHALLENGE_MP_ROLL_DELAY_MS = 5000;
/** Both clients start the reel at chosenAt + this delay so opponent has time to poll Firebase. */
var CHALLENGE_MP_ROLL_SYNC_DELAY_MS = 2500;
var CHALLENGE_MP_ROLL_POLL_MS = 400;
var challengeMpRollStartedForMatchId = null;
var challengeMpRollWriteStartedForMatchId = null;
var CHALLENGE_MP_TIME_LIMIT_MS = 3 * 60 * 1000; // 3 minutes
var CHALLENGE_MP_ACCEPT_DEADLINE_MS = 30 * 1000; // time to accept match; after that remove from queue / re-queue if one accepted
var CHALLENGE_MP_QUEUE_POLL_MS = 1000; // poll while in the queue or while a match waits to be accepted
/** How often the PvPvE tab counts the waiting players while this player is not in the queue. */
var CHALLENGE_MP_WAITING_COUNT_MS = 5000;
var CHALLENGE_MP_SCORE_POLL_MS = 2000;
var CHALLENGE_MP_TOAST_UPDATE_MS = 1000; // live toast (vs opponent · countdown) refresh every 1s
/** Delay before deleting completed match so the other client can poll final scores. */
var CHALLENGE_MP_MATCH_DELETE_DELAY_MS = 15000;

/** Set when a multiplayer challenge starts; cleared after scores are submitted and result shown. */
var challengeMultiplayerContext = null;
var challengeMultiplayerTimerId = null;
var challengeMultiplayerToastIntervalId = null;
var challengeMultiplayerScorePollIntervalId = null;
var CHALLENGE_MP_QUEUE_WATCH_MS = 60 * 1000;
var CHALLENGE_MP_QUEUE_WATCH_FIRST_MS = 1500;
/** Queue-watch invite toast visibility (ms). Must match setTimeout in showChallengesToast for transient toasts. */
var CHALLENGE_QUEUE_WATCH_TOAST_MS = 10 * 1000;
var lastMultiplayerQueueToastFingerprint = null;
var challengeMultiplayerQueueWatchIntervalId = null;
var challengeMultiplayerQueueWatchFirstTimeoutId = null;
/** True when Firebase queue has other player(s) waiting (updated by queue watch poll). */
var challengesNavOthersInQueue = false;

/** Waiting players, longest wait first: [{ key, playerName, joinedAt, clientToken }]. */
function collectMultiplayerQueueEntries(queueData) {
  return Object.entries(queueData || {})
    .filter(function([, entry]) { return entry && entry.playerName != null && entry.joinedAt != null; })
    .map(function([key, entry]) {
      return { key: key, playerName: String(entry.playerName), joinedAt: entry.joinedAt, clientToken: entry.clientToken };
    })
    .sort(function(a, b) { return a.joinedAt - b.joinedAt; });
}

function collectOtherPlayersInQueue(queueData) {
  var myKey = sanitizeFirebaseKeyForChallenges((getCurrentPlayerName() || '').trim());
  return collectMultiplayerQueueEntries(queueData).filter(function(entry) { return entry.key !== myKey; });
}

/** Background check: toast when other players wait in the queue, once per set of waiting players. Paused in a hidden tab. */
function pollMultiplayerQueueForToast() {
  if (document.hidden || multiplayerState.inQueue || multiplayerState.matchId) return;
  ChallengeFirebaseService.get(getMultiplayerQueuePath(), {}).then(function(queueData) {
    var entries = collectOtherPlayersInQueue(queueData);
    challengesNavOthersInQueue = entries.length > 0;
    updateChallengesNavHeaderMatchAlert();
    var fingerprint = entries.map(function(e) { return e.key + ':' + e.joinedAt + ':' + e.clientToken; }).join('|');
    if (fingerprint && fingerprint !== lastMultiplayerQueueToastFingerprint) {
      showChallengesToast('', { duration: CHALLENGE_QUEUE_WATCH_TOAST_MS, withJoinLink: true });
    }
    lastMultiplayerQueueToastFingerprint = fingerprint;
  }).catch(function(err) {
    console.warn('[Challenges MP] queue watch failed', err);
  });
}

function startMultiplayerQueueWatchInterval() {
  stopMultiplayerQueueWatch();
  challengeMultiplayerQueueWatchIntervalId = setInterval(pollMultiplayerQueueForToast, CHALLENGE_MP_QUEUE_WATCH_MS);
  challengeMultiplayerQueueWatchFirstTimeoutId = setTimeout(pollMultiplayerQueueForToast, CHALLENGE_MP_QUEUE_WATCH_FIRST_MS);
}

function stopMultiplayerQueueWatch() {
  clearInterval(challengeMultiplayerQueueWatchIntervalId);
  clearTimeout(challengeMultiplayerQueueWatchFirstTimeoutId);
}

/** Placed creatures of the player in the running challenge. */
function countPlacedChallengeAllies() {
  try {
    if (challengeBattle && typeof challengeBattle.countPlayerAllyCreatures === 'function') {
      return challengeBattle.countPlayerAllyCreatures();
    }
    return getCreaturesAliveFromBoardState() || 0;
  } catch (e) {
    return 0;
  }
}

function formatTimeRemainingMs(ms) {
  var sec = Math.max(0, Math.floor(ms / 1000));
  var m = Math.floor(sec / 60);
  var s = sec % 60;
  return m + ':' + (s < 10 ? '0' : '') + s;
}

function buildMultiplayerLiveToastMessage(ctx) {
  if (!ctx || !ctx.startTime) return null;
  var elapsed = Date.now() - ctx.startTime;
  var timeStr = elapsed >= CHALLENGE_MP_TIME_LIMIT_MS ? '0:00' : formatTimeRemainingMs(CHALLENGE_MP_TIME_LIMIT_MS - elapsed);
  var keys = getMatchPlayerKeys(ctx.matchId);
  var name1 = getMatchPlayerNameForKey(ctx.cachedMatch, keys[0]);
  var name2 = getMatchPlayerNameForKey(ctx.cachedMatch, keys[1]);
  var s1 = (ctx.cachedMatch && ctx.cachedMatch.scores && typeof ctx.cachedMatch.scores[keys[0]] === 'number') ? ctx.cachedMatch.scores[keys[0]] : '—';
  var s2 = (ctx.cachedMatch && ctx.cachedMatch.scores && typeof ctx.cachedMatch.scores[keys[1]] === 'number') ? ctx.cachedMatch.scores[keys[1]] : '—';
  var alliesAllowedText = (ctx && typeof ctx.alliesAllowed === 'number')
    ? countPlacedChallengeAllies() + '/' + ctx.alliesAllowed
    : '—';
  var wrap = document.createElement('div');
  wrap.style.whiteSpace = 'pre-line';
  wrap.appendChild(document.createTextNode(
    challengesText('mods.challenges.multiplayer.liveToastTime', { time: timeStr }) + '\n' +
    challengesText('mods.challenges.creaturesAllowed', { n: alliesAllowedText }) + '\n'
  ));
  wrap.appendChild(createChallengePlayerProfileLink(name1));
  wrap.appendChild(document.createTextNode(': ' + s1 + '\n'));
  wrap.appendChild(createChallengePlayerProfileLink(name2));
  wrap.appendChild(document.createTextNode(': ' + s2));
  return wrap;
}

function buildSoloCreaturesAllowedToastMessage(alliesAllowed) {
  return challengesText('mods.challenges.creaturesAllowed', { n: countPlacedChallengeAllies() + '/' + (alliesAllowed || 0) });
}

var soloChallengeAlliesAllowed = null;
var soloChallengeToastBoardUnsub = null;
var soloChallengeOriginalRoomId = null;

function cancelSoloChallenge() {
  var origRoomId = soloChallengeOriginalRoomId;
  soloChallengeOriginalRoomId = null;
  cleanupChallengeBattle();
  restoreChallengePlayerArsenal();
  showChallengesOverlaysAndButtons();
  setTimeout(function() {
    triggerChallengeStopButton();
    if (origRoomId) {
      try {
        var state = getState();
        if (state && state.board && typeof state.board.send === 'function') {
          state.board.send({ type: 'selectRoomById', roomId: origRoomId });
        }
      } catch (e) {
        console.warn('[Challenges Mod] cancelSoloChallenge room restore:', e);
      }
    }
  }, 150);
}

function startSoloChallengeLiveToast(alliesAllowed) {
  if (challengeMultiplayerContext) return;
  stopSoloChallengeToast();
  soloChallengeAlliesAllowed = alliesAllowed;
  showChallengesToast(buildSoloCreaturesAllowedToastMessage(alliesAllowed), {
    showCancel: true,
    cancelLabel: challengesText('common.cancel'),
    onCancel: function() {
      cancelSoloChallenge();
    }
  });
  var state = getState();
  if (state && state.board && typeof state.board.subscribe === 'function') {
    soloChallengeToastBoardUnsub = state.board.subscribe(function() {
      if (challengeMultiplayerContext || !challengesPersistentToastHandle) return;
      if (typeof challengesPersistentToastHandle.updateMessage !== 'function') return;
      challengesPersistentToastHandle.updateMessage(
        buildSoloCreaturesAllowedToastMessage(soloChallengeAlliesAllowed)
      );
    });
  }
}

function stopSoloChallengeToast() {
  context.api.util.unsubscribe(soloChallengeToastBoardUnsub);
  soloChallengeToastBoardUnsub = null;
  soloChallengeAlliesAllowed = null;
  removeChallengesPersistentToast();
}

function updateMultiplayerChallengeToast() {
  var ctx = challengeMultiplayerContext;
  if (!ctx || !ctx.startTime) return;
  var elapsed = Date.now() - ctx.startTime;
  if (elapsed >= CHALLENGE_MP_TIME_LIMIT_MS) return;
  var msg = buildMultiplayerLiveToastMessage(ctx);
  if (msg && challengesPersistentToastHandle && challengesPersistentToastHandle.updateMessage) {
    challengesPersistentToastHandle.updateMessage(msg);
  }
}

function pollMultiplayerMatchScores() {
  var ctx = challengeMultiplayerContext;
  if (!ctx || !ctx.matchId || !ctx.myKey) return;
  var matchPath = CHALLENGE_MULTIPLAYER_BASE + '/matches/' + ctx.matchId;
  ChallengeFirebaseService.get(matchPath, null).then(function(match) {
    if (!challengeMultiplayerContext || challengeMultiplayerContext.matchId !== ctx.matchId) return;
    var keys = getMatchPlayerKeys(ctx.matchId);
    if (!match) {
      var resultFromCache = buildMultiplayerResultDataFromContext(ctx);
      if (resultFromCache) {
        finishMultiplayerMatch(ctx, resultFromCache, false);
        reloadShownScores();
        return;
      }
      stopMultiplayerChallengeToast();
      challengeMultiplayerContext = null;
      reloadShownScores();
      // We finished and the match was removed after its normal end: not a forfeit
      if (ctx.submittedAt) return;
      var oppKey = (keys.length >= 2 && ctx.myKey) ? (keys[0] === ctx.myKey ? keys[1] : keys[0]) : null;
      var oppName = oppKey ? (getMatchPlayerNameForKey(ctx.cachedMatch, oppKey) || (ctx.opponentName && String(ctx.opponentName).trim()) || oppKey) : challengesText('mods.challenges.opponentFallback');
      var winByForfeitTemplate = challengesText('mods.challenges.multiplayer.winByForfeitWithOpponent');
      var winByForfeitMsg = buildChallengeTemplateWithProfileName(
        winByForfeitTemplate,
        String(oppName).trim() || challengesText('mods.challenges.opponentFallback')
      );
      showChallengesToast(winByForfeitMsg, { duration: 10000 });
      return;
    }
    var scores = (match && match.scores && typeof match.scores === 'object') ? match.scores : {};
    if (keys.length < 2) return;
    ctx.cachedMatch = syncCachedMatchPlayersFromMatch(ctx.cachedMatch, match, ctx.matchId);
    ctx.cachedMatch.scores = { [keys[0]]: scores[keys[0]], [keys[1]]: scores[keys[1]] };
    var has1 = typeof scores[keys[0]] === 'number';
    var has2 = typeof scores[keys[1]] === 'number';
    if (has1 && has2) {
      var name1 = getMatchPlayerNameForKey(match, keys[0]);
      var name2 = getMatchPlayerNameForKey(match, keys[1]);
      if (!name1) name1 = keys[0];
      if (!name2) name2 = keys[1];
      var resultData = { score1: scores[keys[0]], score2: scores[keys[1]], key1: keys[0], key2: keys[1], name1: name1, name2: name2 };
      var ratingsAlreadyApplied = !!(match && match.ratingsApplied);
      if (!ratingsAlreadyApplied) {
        ChallengeFirebaseService.patch(matchPath, { ratingsApplied: true }).catch(function() {});
      }
      finishMultiplayerMatch(ctx, resultData, !ratingsAlreadyApplied);
      deleteCompletedMatchFromFirebase(ctx.matchId, ctx.myKey, match.createdAt);
      return;
    }
    if (ctx.startTime && (Date.now() - ctx.startTime) >= CHALLENGE_MP_TIME_LIMIT_MS) {
      finishMultiplayerMatch(ctx, null, false);
      deleteCompletedMatchFromFirebase(ctx.matchId, ctx.myKey, match.createdAt);
      return;
    }
    updateMultiplayerChallengeToast();
  }).catch(function(err) {
    // No answer is not a forfeit: the next poll tries again
    console.warn('[Challenges MP] could not read the match', err);
  });
}

/** Shows new highscores and ratings in the open window. */
function reloadShownScores() {
  if (challengesWindow) challengesWindow.reloadScores();
}

/** Ends the live part of a match: score poll, countdown and toast. */
function stopMultiplayerChallengeToast() {
  challengeMpRollStartedForMatchId = null;
  clearInterval(challengeMultiplayerToastIntervalId);
  clearInterval(challengeMultiplayerScorePollIntervalId);
  clearTimeout(challengeMultiplayerTimerId);
  challengeMultiplayerToastIntervalId = null;
  challengeMultiplayerScorePollIntervalId = null;
  challengeMultiplayerTimerId = null;
  removeChallengesPersistentToast();
}

function normalizeVillainSpecsArray(specs) {
  if (Array.isArray(specs)) return specs;
  if (specs && typeof specs === 'object') {
    return Object.keys(specs).sort(function(a, b) { return Number(a) - Number(b); }).map(function(k) { return specs[k]; }).filter(Boolean);
  }
  return [];
}

function runMultiplayerRollThenStart(roomId, roomName, villainSpecs, matchId, myKey, opponentName, allyGameIds, allyEquips) {
  multiplayerRoll = { roomId: roomId, roomName: roomName, villains: villainSpecs, allyGameIds: allyGameIds, allyEquips: allyEquips };

  function doAfterRoll() {
    var diff = computeChallengeDifficulty(villainSpecs);
    setTimeout(function() {
      if (!multiplayerRoll) return; // the mod was turned off meanwhile
      multiplayerRoll = null;
      resetMultiplayerState();
      if (matchId && myKey) {
        clearTimeout(challengeMultiplayerTimerId);
        var startTime = Date.now();
        challengeMultiplayerContext = {
          matchId: matchId,
          myKey: myKey,
          difficulty: diff.difficulty,
          alliesAllowed: diff.alliesAllowed,
          startTime: startTime,
          opponentName: opponentName || '',
          cachedMatch: null
        };
        var keys = getMatchPlayerKeys(matchId);
        challengeMultiplayerContext.cachedMatch = syncCachedMatchPlayersFromMatch({ scores: {} }, {
          player1Key: keys[0],
          player2Key: keys[1],
          player1: (myKey === keys[0] ? (getCurrentPlayerName() || keys[0]) : (opponentName || keys[0])),
          player2: (myKey === keys[1] ? (getCurrentPlayerName() || keys[1]) : (opponentName || keys[1]))
        }, matchId);
        var initialMsg = buildMultiplayerLiveToastMessage(challengeMultiplayerContext);
        removeChallengesPersistentToast();
        showChallengesToast(initialMsg);
        updateMultiplayerChallengeToast();
        challengeMultiplayerToastIntervalId = setInterval(updateMultiplayerChallengeToast, CHALLENGE_MP_TOAST_UPDATE_MS);
        pollMultiplayerMatchScores();
        challengeMultiplayerScorePollIntervalId = setInterval(pollMultiplayerMatchScores, CHALLENGE_MP_SCORE_POLL_MS);
      } else {
        removeChallengesPersistentToast();
      }
      console.log('[Challenges MP] navigating to challenge map', roomId);
      startChallengeWithVillainConfig({
        roomId: roomId,
        roomName: roomName || roomId,
        villains: villainSpecs,
        allyGameIds: allyGameIds,
        allyEquips: allyEquips
      });
      if (challengeMultiplayerContext) {
        challengeMultiplayerTimerId = setTimeout(function() {
          challengeMultiplayerTimerId = null;
          onMultiplayerTimeLimitReached();
        }, CHALLENGE_MP_TIME_LIMIT_MS);
      }
    }, CHALLENGE_MP_ROLL_DELAY_MS);
  }

  showMultiplayerTab();
  challengesWindow.playMultiplayerRoll(multiplayerRoll).then(doAfterRoll);
}

/** Submit multiplayer score. Live toast stays visible; pollMultiplayerMatchScores will detect both scores and show result. scoreOverride: if a number (including 0), use it; otherwise compute from current board (for time-up). */
function onMultiplayerTimeLimitReached(scoreOverride) {
  var ctx = challengeMultiplayerContext;
  if (!ctx || !ctx.matchId || !ctx.myKey) return;
  var difficulty = ctx.difficulty;
  var alliesAllowed = ctx.alliesAllowed;
  var score;
  if (typeof scoreOverride === 'number') {
    score = scoreOverride; // Defeat: 0; Victory: use score from onVictory
  } else {
    score = computeMultiplayerScoreFromBoardState(alliesAllowed, difficulty);
  }
  var matchPath = CHALLENGE_MULTIPLAYER_BASE + '/matches/' + ctx.matchId;
  const t = (key, params) => context.api.i18n.t(key, params);
  ChallengeFirebaseService.get(matchPath).catch(function() {
    return null; // only the names are missing then; the score can still be sent
  }).then(function(match) {
    ctx.cachedMatch = syncCachedMatchPlayersFromMatch(ctx.cachedMatch, match, ctx.matchId);
    ctx.cachedMatch.scores = ctx.cachedMatch.scores || {};
    console.log('[Challenges MP] submit score', { matchId: ctx.matchId, myKey: ctx.myKey, score: score });
    return ChallengeFirebaseService.patch(matchPath + '/scores', { [ctx.myKey]: score });
  }).then(function() {
    ctx.submittedAt = ctx.submittedAt || Date.now();
    ctx.cachedMatch = ctx.cachedMatch || {};
    ctx.cachedMatch.scores = ctx.cachedMatch.scores || {};
    ctx.cachedMatch.scores[ctx.myKey] = score;
    pollMultiplayerMatchScores();
  }).catch(function(err) {
    console.warn('[Challenges MP] submit score error', err);
    stopMultiplayerChallengeToast();
    showChallengeToastNotification(t('mods.challenges.multiplayer.submitError'), undefined, 'error');
    challengeMultiplayerContext = null;
  });
}

function showMultiplayerResult(ctx, data) {
  if (!data) {
    showChallengeToastNotification(challengesText('mods.challenges.multiplayer.timeUp'), undefined, 'warning');
    return;
  }
  var myKey = ctx && ctx.myKey;
  var myScore = data.key1 === myKey ? data.score1 : data.score2;
  var otherScore = data.key1 === myKey ? data.score2 : data.score1;
  var name1 = (data.name1 != null && data.name1 !== '') ? String(data.name1) : data.key1;
  var name2 = (data.name2 != null && data.name2 !== '') ? String(data.name2) : data.key2;
  var resultTitle = myScore > otherScore ? challengesText('mods.challenges.multiplayer.youWin')
    : myScore < otherScore ? challengesText('mods.challenges.multiplayer.youLose')
    : challengesText('mods.challenges.multiplayer.draw');
  var resultColor = myScore > otherScore ? CHALLENGE_GREEN : myScore < otherScore ? CHALLENGE_RED : CHALLENGE_GOLD;

  var wrap = document.createElement('div');
  wrap.className = window.BAPanelStyle.classes.inset;
  wrap.style.cssText = 'padding: 10px 14px; text-align: center;';
  var headline = document.createElement('p');
  headline.textContent = resultTitle;
  headline.className = 'pixel-font-16';
  headline.style.cssText = 'margin: 0 0 12px 0; color: ' + resultColor + ';';
  wrap.appendChild(headline);

  function scoreRow(name, score) {
    var p = document.createElement('p');
    p.className = 'pixel-font-14';
    p.style.margin = '6px 0';
    p.appendChild(createChallengePlayerProfileLink(name));
    p.appendChild(document.createTextNode(': ' + score));
    return p;
  }
  wrap.appendChild(scoreRow(name1, data.score1));
  wrap.appendChild(scoreRow(name2, data.score2));

  var api = (typeof context !== 'undefined' && context && context.api) ? context.api : (typeof window !== 'undefined' && window.BestiaryModAPI) ? window.BestiaryModAPI : null;
  multiplayerResultModal = openModal(api, {
    title: challengesText('mods.challenges.modName'),
    content: wrap,
    buttons: [{
      text: challengesText('common.close'),
      primary: true,
      onClick: function() {
        // After this dialog has closed: opening the window would close it a second time
        setTimeout(showMultiplayerTab, 0);
      }
    }]
  });

  if (!multiplayerResultModal) {
    var scoresAndResult = document.createElement('div');
    scoresAndResult.style.whiteSpace = 'pre-line';
    scoresAndResult.appendChild(createChallengePlayerProfileLink(name1));
    scoresAndResult.appendChild(document.createTextNode(': ' + data.score1 + '\n'));
    scoresAndResult.appendChild(createChallengePlayerProfileLink(name2));
    scoresAndResult.appendChild(document.createTextNode(': ' + data.score2 + '\n' + resultTitle));
    showChallengesToast(scoresAndResult, { duration: 6000, messageColor: resultColor });
    setTimeout(showMultiplayerTab, 5000);
  }

  reloadShownScores();
}

/** When both players accepted: chooser writes roll to Firebase; both poll until complete then run the same synced reel animation. */
function handleMultiplayerMatchReady(matchId, myKey) {
  if (!matchId || !myKey) return;
  if (challengeMultiplayerContext && challengeMultiplayerContext.matchId === matchId) {
    console.log('[Challenges MP] handleMultiplayerMatchReady: match already in progress', matchId);
    return;
  }
  if (challengeMpRollStartedForMatchId === matchId) {
    console.log('[Challenges MP] handleMultiplayerMatchReady: roll already started for', matchId);
    return;
  }
  var keysPreview = getMatchPlayerKeys(matchId);
  console.log('[Challenges MP] handleMultiplayerMatchReady', matchId, myKey, 'chooser=', myKey === keysPreview[0]);
  showMultiplayerTab();
  startMultiplayerMatchRollSync(matchId, myKey);
}

function startMultiplayerMatchRollSync(matchId, myKey) {
  var matchPath = CHALLENGE_MULTIPLAYER_BASE + '/matches/' + matchId;
  var keys = getMatchPlayerKeys(matchId);
  if (keys.length < 2) return;
  var isChooser = (myKey === keys[0]);
  var pollTimer = null;
  var pollCount = 0;
  var maxPolls = 60;

  function stopPoll() {
    if (pollTimer != null) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  /** The roll cannot happen: say why and end the match, so the player can join the queue again. */
  function abortRoll(message) {
    stopPoll();
    resetMultiplayerState();
    deleteMatchRecords(matchId);
    showChallengeToastNotification(message, undefined, 'error');
  }

  function opponentFromMatch(match) {
    var opponentKey = (myKey === keys[0]) ? keys[1] : keys[0];
    return getMatchPlayerNameForKey(match, opponentKey) || challengesText('mods.challenges.opponentFallback');
  }

  function startRollFromSync(match, sync) {
    if (challengeMpRollStartedForMatchId === matchId) {
      stopPoll();
      return;
    }
    challengeMpRollStartedForMatchId = matchId;
    stopPoll();
    var chosenAt = sync.chosenAt || (match && match.chosenAt) || Date.now();
    console.log('[Challenges MP] roll payload ready', sync.roomId, sync.specs.length, 'villains',
      sync.rawIdCount + '/' + sync.arsenalCount, 'allies',
      sync.rawEquipCount + '/' + sync.arsenalCount, 'equips');
    scheduleSyncedMultiplayerRoll(chosenAt, function() {
      runMultiplayerRollThenStart(
        sync.roomId,
        sync.roomName || sync.roomId,
        sync.specs,
        matchId,
        myKey,
        opponentFromMatch(match),
        sync.allyIds,
        sync.allyEquips
      );
    });
  }

  function chooserWriteFullRoll(match) {
    if (challengeMpRollWriteStartedForMatchId === matchId) return;
    challengeMpRollWriteStartedForMatchId = matchId;
    var roll;
    try {
      var rooms = getAllRoomsForReel();
      if (!rooms.length) throw new Error(challengesText('mods.challenges.toast.noMaps'));
      roll = rollChallengeForRoom(pickRandomFromArray(rooms, 1)[0].roomId);
    } catch (error) {
      console.error('[Challenges MP] chooser roll failed', error);
      abortRoll(error.message);
      return;
    }
    var chosenAt = Date.now();
    console.log('[Challenges MP] chooser writing full roll', roll.roomId, roll.villains.length, 'villains', roll.allyGameIds.length, 'arsenal slots');
    ChallengeFirebaseService.patch(matchPath, {
      chosenRoomId: roll.roomId,
      chosenRoomName: roll.roomName,
      chosenVillainSpecs: roll.villains,
      chosenAllyGameIds: roll.allyGameIds,
      chosenAllyEquips: roll.allyEquips,
      chosenAt: chosenAt
    }).then(function() {
      startRollFromSync(match, {
        specs: roll.villains,
        arsenalCount: roll.allyGameIds.length,
        rawIdCount: roll.allyGameIds.length,
        rawEquipCount: roll.allyEquips.length,
        allyIds: roll.allyGameIds,
        allyEquips: roll.allyEquips,
        complete: true,
        stale: false,
        roomId: roll.roomId,
        roomName: roll.roomName,
        chosenAt: chosenAt
      });
    }).catch(function(err) {
      console.warn('[Challenges MP] chooser PATCH full roll failed', err);
      abortRoll(challengesText('mods.challenges.toast.syncRollFailed'));
    });
  }

  function chooserCompletePartialRoll(match, sync) {
    if (challengeMpRollWriteStartedForMatchId === matchId) return;
    challengeMpRollWriteStartedForMatchId = matchId;
    var allyIds = sync.allyIds.slice();
    var allyEquips = sync.allyEquips.slice();
    if (allyIds.length < sync.arsenalCount) {
      allyIds = pickRandomUniqueChallengePlayerGameIds(sync.arsenalCount);
    }
    if (allyEquips.length < sync.arsenalCount) {
      allyEquips = pickRandomChallengePlayerEquips(sync.arsenalCount);
    }
    if (!allyIds.length || !allyEquips.length) {
      challengeMpRollWriteStartedForMatchId = null;
      chooserWriteFullRoll(match);
      return;
    }
    var chosenAt = Date.now();
    console.log('[Challenges MP] chooser completing partial roll (allies)', sync.roomId, sync.arsenalCount, 'slots');
    ChallengeFirebaseService.patch(matchPath, {
      chosenAllyGameIds: allyIds,
      chosenAllyEquips: allyEquips,
      chosenAt: chosenAt
    }).finally(function() {
      startRollFromSync(match, {
        specs: sync.specs,
        arsenalCount: sync.arsenalCount,
        rawIdCount: allyIds.length,
        rawEquipCount: allyEquips.length,
        allyIds: allyIds,
        allyEquips: allyEquips,
        complete: true,
        stale: false,
        roomId: sync.roomId,
        roomName: sync.roomName,
        chosenAt: chosenAt
      });
    });
  }

  function onMatchPoll(match) {
    pollCount++;
    var sync = getMatchRollSyncState(match);
    if (sync.complete && !sync.stale) {
      startRollFromSync(match, sync);
      return;
    }
    if (isChooser) {
      if (sync.stale || !sync.roomId || !sync.specs.length) {
        chooserWriteFullRoll(match);
      } else if (!sync.complete) {
        chooserCompletePartialRoll(match, sync);
      }
      return;
    }
    if (pollCount === 1 || pollCount % 5 === 0) {
      console.log('[Challenges MP] waiting for chooser roll', pollCount,
        sync.roomId || '(no map)',
        sync.specs.length, 'villains',
        sync.rawIdCount + '/' + sync.arsenalCount, 'allies',
        sync.rawEquipCount + '/' + sync.arsenalCount, 'equips',
        sync.stale ? '(stale — chooser will re-roll)' : '');
    }
    if (pollCount >= maxPolls) {
      console.warn('[Challenges MP] timed out waiting for chooser roll from Firebase');
      abortRoll(challengesText('mods.challenges.toast.opponentRollTimeout'));
    }
  }

  var pollPending = false;
  function poll() {
    if (challengeMpRollStartedForMatchId === matchId) {
      stopPoll();
      return;
    }
    if (pollPending) return;
    pollPending = true;
    ChallengeFirebaseService.get(matchPath, {}).then(onMatchPoll).catch(function(err) {
      console.warn('[Challenges MP] could not read the roll', err);
    }).finally(function() {
      pollPending = false;
    });
  }
  pollTimer = setInterval(poll, CHALLENGE_MP_ROLL_POLL_MS);
  poll();
}

// =======================
// 2b. Multiplayer queue: join, leave, find a match, accept it
// =======================

function joinMultiplayerQueue() {
  if (multiplayerJoining || multiplayerState.inQueue || multiplayerState.matchId) return;
  var name = (getCurrentPlayerName() || '').trim();
  if (!name || name === 'Unknown') {
    resetMultiplayerState('mods.challenges.multiplayer.needPlayerName');
    return;
  }
  var key = sanitizeFirebaseKeyForChallenges(name);
  var joinedAt = Date.now();
  var clientToken = generateMultiplayerClientToken();
  resetMultiplayerState();
  multiplayerJoining = true;
  onMultiplayerStateChanged();
  // A pointer left from an earlier match would be taken for a new one
  ChallengeFirebaseService.delete(getMultiplayerPlayerMatchesPath() + '/' + key).then(function() {
    return ChallengeFirebaseService.put(getMultiplayerQueuePath() + '/' + key, { playerName: name, joinedAt: joinedAt, clientToken: clientToken });
  }).then(function() {
    console.log('[Challenges MP] joined the queue as', name);
    multiplayerJoining = false;
    Object.assign(multiplayerState, { myKey: key, inQueue: true, joinedAt: joinedAt, clientToken: clientToken, queueCount: 1 });
    ensureMultiplayerRating(key, name);
    startMultiplayerPoll(pollMultiplayerQueue);
  }).catch(function(err) {
    console.warn('[Challenges MP] could not join the queue', err);
    resetMultiplayerState('mods.challenges.multiplayer.queueError');
  });
}

/** Leaves the queue, or declines a match that is not accepted by both yet. */
function leaveMultiplayerQueue() {
  var key = multiplayerState.myKey;
  var matchId = multiplayerState.bothAccepted ? null : multiplayerState.matchId;
  console.log('[Challenges MP] leaving the queue', key, matchId);
  resetMultiplayerState();
  if (key) removeMultiplayerPath(getMultiplayerQueuePath() + '/' + key);
  if (matchId) deleteMatchRecords(matchId);
}

function pollMultiplayerQueue() {
  var token = multiplayerState.clientToken;
  var myKey = multiplayerState.myKey;
  return Promise.all([
    ChallengeFirebaseService.get(getMultiplayerQueuePath(), {}),
    ChallengeFirebaseService.get(getMultiplayerPlayerMatchesPath() + '/' + myKey)
  ]).then(function([queue, myMatch]) {
    if (!multiplayerState.inQueue || multiplayerState.clientToken !== token) return;
    if (myMatch && myMatch.matchId && myMatch.opponent) {
      startMultiplayerMatch(myMatch.opponent, myMatch.matchId, myMatch.createdAt);
      return;
    }
    if (queue[myKey] && queue[myKey].clientToken && queue[myKey].clientToken !== token) {
      console.log('[Challenges MP] another tab took over the place in the queue');
      resetMultiplayerState('mods.challenges.multiplayer.alreadyInQueueElsewhere');
      return;
    }
    var entries = collectMultiplayerQueueEntries(queue);
    multiplayerState.queueCount = entries.length;
    if (entries.length >= 2) return createMultiplayerMatch(entries[0], entries[1]);
  });
}

/** Any waiting player pairs the two who wait longest. */
function createMultiplayerMatch(a, b) {
  var players = [a, b].sort(function(x, y) { return x.key < y.key ? -1 : 1; });
  var matchId = players[0].key + '_' + players[1].key;
  var now = Date.now();
  var playerMatchesPath = getMultiplayerPlayerMatchesPath();
  console.log('[Challenges MP] creating match', matchId);
  return ChallengeFirebaseService.put(getMultiplayerMatchPath(matchId), {
    player1: players[0].playerName,
    player2: players[1].playerName,
    player1Key: players[0].key,
    player2Key: players[1].key,
    createdAt: now
  }).then(function() {
    return Promise.all([
      ChallengeFirebaseService.put(playerMatchesPath + '/' + a.key, { matchId: matchId, opponent: b.playerName, createdAt: now }),
      ChallengeFirebaseService.put(playerMatchesPath + '/' + b.key, { matchId: matchId, opponent: a.playerName, createdAt: now })
    ]);
  }).then(function() {
    removeMultiplayerPath(getMultiplayerQueuePath() + '/' + a.key);
    removeMultiplayerPath(getMultiplayerQueuePath() + '/' + b.key);
    var opponent = multiplayerState.myKey === a.key ? b : multiplayerState.myKey === b.key ? a : null;
    if (opponent && multiplayerState.inQueue) startMultiplayerMatch(opponent.playerName, matchId, now);
  });
}

function acceptMultiplayerMatch() {
  var matchId = multiplayerState.matchId;
  var myKey = multiplayerState.myKey;
  if (!matchId || multiplayerState.myAccepted) return;
  ChallengeFirebaseService.get(getMultiplayerMatchPath(matchId)).then(function(match) {
    // Gone: the other player declined. The poll sees it too and ends this match.
    if (!match) return;
    return ChallengeFirebaseService.patch(getMultiplayerMatchPath(matchId) + '/acceptances', { [myKey]: true }).then(function() {
      if (multiplayerState.matchId !== matchId) return;
      console.log('[Challenges MP] accepted match', matchId);
      multiplayerState.myAccepted = true;
      onMultiplayerStateChanged();
    });
  }).catch(function(err) {
    console.warn('[Challenges MP] could not accept the match', err);
    showChallengeToastNotification(challengesText('mods.challenges.multiplayer.acceptError'), undefined, 'error');
  });
}

function pollMultiplayerAcceptance() {
  var matchId = multiplayerState.matchId;
  var myKey = multiplayerState.myKey;
  return ChallengeFirebaseService.get(getMultiplayerMatchPath(matchId)).then(function(match) {
    if (multiplayerState.matchId !== matchId || multiplayerState.bothAccepted) return;
    var acceptances = (match && match.acceptances) || {};
    if (getMatchPlayerKeys(matchId).every(function(key) { return acceptances[key]; })) {
      console.log('[Challenges MP] both players accepted', matchId);
      stopMultiplayerPoll();
      multiplayerState.bothAccepted = true;
      onMultiplayerStateChanged();
      handleMultiplayerMatchReady(matchId, myKey);
    } else if (!match || getMultiplayerAcceptSecondsLeft() === 0) {
      endUnacceptedMultiplayerMatch(matchId);
    }
  });
}

/** The time is up or the match is gone. A player who accepted goes back to the queue. */
function endUnacceptedMultiplayerMatch(matchId) {
  var requeue = multiplayerState.myAccepted;
  console.log('[Challenges MP] match was not accepted by both', matchId, 'requeue:', requeue);
  resetMultiplayerState('mods.challenges.multiplayer.matchExpired');
  deleteMatchRecords(matchId);
  if (requeue) {
    joinMultiplayerQueue();
    showChallengeToastNotification(challengesText('mods.challenges.multiplayer.matchExpiredRequeued'));
  }
}

/**
 * Clears what an earlier page load of this player left in Firebase: the queue entry and a match that never ended.
 * A match that was already rolled counts as lost. Retried because the player name may not be known at once.
 */
var multiplayerSlateClearedForCurrentPlayer = false;
function clearMultiplayerSlateForCurrentPlayer() {
  if (multiplayerSlateClearedForCurrentPlayer) return;
  var name = (getCurrentPlayerName() || '').trim();
  if (!name || name === 'Unknown') return;
  multiplayerSlateClearedForCurrentPlayer = true;
  var key = sanitizeFirebaseKeyForChallenges(name);
  removeMultiplayerPath(getMultiplayerQueuePath() + '/' + key);
  ChallengeFirebaseService.get(getMultiplayerPlayerMatchesPath() + '/' + key).then(function(myMatch) {
    if (!myMatch || !myMatch.matchId) return;
    return ChallengeFirebaseService.get(getMultiplayerMatchPath(myMatch.matchId)).then(function(match) {
      return match ? forfeitUnfinishedMatch(myMatch.matchId, match, key, name) : null;
    }).catch(function(err) {
      console.warn('[Challenges MP] could not forfeit the unfinished match', err);
    }).then(function() {
      // Joined the queue meanwhile and got a new match: that one stays
      if (multiplayerState.matchId !== myMatch.matchId) deleteMatchRecords(myMatch.matchId);
    });
  }).catch(function(err) {
    console.warn('[Challenges MP] could not look for an unfinished match', err);
  });
}

function forfeitUnfinishedMatch(matchId, match, myKey, myName) {
  var scores = match.scores || {};
  var keys = getMatchPlayerKeys(matchId);
  var finished = match.ratingsApplied || keys.every(function(key) { return typeof scores[key] === 'number'; });
  if (finished || !(match.chosenRoomId || match.scores)) return null;
  var opponentKey = keys[0] === myKey ? keys[1] : keys[0];
  console.log('[Challenges MP] forfeiting the unfinished match', matchId);
  return ChallengeFirebaseService.patch(getMultiplayerMatchPath(matchId), { ['scores/' + myKey]: 0, ratingsApplied: true }).then(function() {
    return updateMultiplayerRatingsAfterMatch(opponentKey, myKey, getMatchPlayerNameForKey(match, opponentKey), myName, 1, 0);
  });
}

clearMultiplayerSlateForCurrentPlayer();
setTimeout(clearMultiplayerSlateForCurrentPlayer, 500);
setTimeout(clearMultiplayerSlateForCurrentPlayer, 2000);
startMultiplayerQueueWatchInterval();

/**
 * Saves a finished run as a personal record and, when it is good enough, in the global top 10.
 * @param {{ name: string, mapName: string, difficulty: number, score: number, replay: string, ticks?: number, grade?: string }} run
 */
function saveChallengeRunToLeaderboard(run) {
  var runEntry = {
    name: run.name || 'Unknown',
    map: run.mapName || '',
    difficulty: run.difficulty,
    score: run.score,
    replay: run.replay || '',
    ticks: run.ticks,
    grade: run.grade,
    playerArsenalBonus: run.playerArsenalBonus != null ? run.playerArsenalBonus : 0,
    playerArsenalAverage: run.playerArsenalAverage,
    playerArsenalMapMax: run.playerArsenalMapMax,
    playerArsenalItems: Array.isArray(run.playerArsenalItems) ? run.playerArsenalItems : []
  };
  savePersonalRecordToStorage(runEntry);
  return saveToGlobalTop10(runEntry).then(function(saved) {
    if (saved) console.log('[Challenges Mod] Global leaderboard updated with run:', runEntry.name, runEntry.score);
  }).catch(function(err) {
    console.warn('[Challenges Mod] Failed to save to leaderboard:', err);
  }).then(reloadShownScores);
}

/**
 * The top 10 is one list, so it is only written when nobody changed it since it was read (ETag); otherwise read again.
 * Nothing is written when the read fails. Resolves to false when the run is not in the top 10.
 */
async function saveToGlobalTop10(runEntry) {
  var url = getChallengeLeaderboardPath() + '.json';
  var lastError;
  for (var attempt = 0; attempt < CHALLENGE_LEADERBOARD_SAVE_ATTEMPTS; attempt++) {
    if (attempt) await new Promise(function(resolve) { setTimeout(resolve, CHALLENGE_LEADERBOARD_RETRY_MS * attempt); });
    try {
      var read = await fetch(url, { headers: { 'X-Firebase-ETag': 'true' }, signal: AbortSignal.timeout(CHALLENGE_FIREBASE_TIMEOUT_MS) });
      if (!read.ok) throw new Error('GET ' + read.status);
      var etag = read.headers.get('ETag');
      if (!etag) throw new Error('No ETag');
      var entries = toLeaderboardEntries(await read.json());
      // An earlier attempt was saved, but its answer got lost
      var alreadySaved = entries.some(function(entry) {
        return entry.name === runEntry.name && entry.score === runEntry.score && entry.replay === runEntry.replay;
      });
      if (attempt && alreadySaved) return true;
      var top10 = entries
        .concat([runEntry])
        .sort(function(a, b) { return b.score - a.score; })
        .slice(0, CHALLENGE_LEADERBOARD_TOP);
      if (top10.indexOf(runEntry) < 0) return false;
      var write = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'if-match': etag },
        body: JSON.stringify(top10),
        signal: AbortSignal.timeout(CHALLENGE_FIREBASE_TIMEOUT_MS)
      });
      if (write.ok) return true;
      throw new Error('PUT ' + write.status);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

/** Firebase returns a list with gaps as an object. */
function toLeaderboardEntries(value) {
  return Object.values(value || {}).filter(Boolean);
}

/**
 * Load leaderboard entries from Firebase, best first. Rejects when it cannot be read.
 * @returns {Promise<Array<{ name: string, map: string, difficulty: number, score: number, replay: string }>>}
 */
function loadChallengeLeaderboard() {
  return ChallengeFirebaseService.get(getChallengeLeaderboardPath()).then(toLeaderboardEntries);
}

/**
 * Load personal (non-global) records from localStorage for the current player.
 * @returns {Array<{ name: string, map: string, difficulty: number, score: number, replay: string, ticks?: number, grade?: string }>}
 */
function getPersonalRecordsFromStorage() {
  try {
    var raw = typeof localStorage !== 'undefined' && localStorage.getItem(CHALLENGE_PERSONAL_RECORDS_KEY);
    if (!raw) return [];
    var data = JSON.parse(raw);
    var name = (getCurrentPlayerName() || '').trim();
    var list = (data && data[name]) ? data[name] : [];
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

/**
 * Append a run to personal records in localStorage (only if not a global record).
 * Keeps top CHALLENGE_PERSONAL_RECORDS_MAX per player.
 * @param {{ name: string, map: string, difficulty: number, score: number, replay: string, ticks?: number, grade?: string }} runEntry
 */
function savePersonalRecordToStorage(runEntry) {
  try {
    var raw = typeof localStorage !== 'undefined' && localStorage.getItem(CHALLENGE_PERSONAL_RECORDS_KEY);
    var data = raw ? JSON.parse(raw) : {};
    var name = (runEntry.name || getCurrentPlayerName() || 'Unknown').trim();
    var list = Array.isArray(data[name]) ? data[name].slice() : [];
    list.push({
      name: name,
      map: runEntry.map || runEntry.mapName || '',
      difficulty: runEntry.difficulty,
      score: runEntry.score,
      replay: runEntry.replay || '',
      ticks: runEntry.ticks,
      grade: runEntry.grade
    });
    list.sort(function(a, b) { return (b.score || 0) - (a.score || 0); });
    list = list.slice(0, CHALLENGE_PERSONAL_RECORDS_MAX);
    data[name] = list;
    if (typeof localStorage !== 'undefined') localStorage.setItem(CHALLENGE_PERSONAL_RECORDS_KEY, JSON.stringify(data));
    console.log('[Challenges Mod] Personal record saved locally:', name, runEntry.score);
  } catch (e) {
    console.warn('[Challenges Mod] Failed to save personal record to localStorage:', e);
  }
}

/**
 * Remove one personal run from localStorage (match by map, score, difficulty, replay).
 * @param {{ map: string, difficulty: number, score: number, replay: string }} entry - Entry to remove (as in leaderboard row)
 * @returns {boolean} True if an entry was removed
 */
function deletePersonalRecordFromStorage(entry) {
  try {
    var raw = typeof localStorage !== 'undefined' && localStorage.getItem(CHALLENGE_PERSONAL_RECORDS_KEY);
    if (!raw) return false;
    var data = JSON.parse(raw);
    var name = (getCurrentPlayerName() || 'Unknown').trim();
    var list = Array.isArray(data[name]) ? data[name].slice() : [];
    var match = function(r) {
      return (r.map || '') === (entry.map || '') && r.difficulty === entry.difficulty && r.score === entry.score && (r.replay || '') === (entry.replay || '');
    };
    var idx = list.findIndex(match);
    if (idx < 0) return false;
    list.splice(idx, 1);
    data[name] = list;
    if (typeof localStorage !== 'undefined') localStorage.setItem(CHALLENGE_PERSONAL_RECORDS_KEY, JSON.stringify(data));
    console.log('[Challenges Mod] Personal run deleted from storage:', entry.map, entry.score);
    return true;
  } catch (e) {
    console.warn('[Challenges Mod] Failed to delete personal record:', e);
    return false;
  }
}

/** Reference to open context menu for Challenges (overlay, menu, closeMenu) - only one at a time. */
var challengesOpenContextMenu = null;

/** Right-click menu with "Delete run" for a personal run. */
function createDeleteRunContextMenu(x, y, onDelete) {
  if (challengesOpenContextMenu) challengesOpenContextMenu.closeMenu();
  var menu = window.BAPanelStyle.contextMenu({
    x: x,
    y: y,
    onClose: function() {
      challengesOpenContextMenu = null;
    }
  });
  menu.button(challengesText('mods.challenges.deleteRun'), function() {
    onDelete();
    menu.closeMenu();
  }, { tone: 'danger' });
  menu.place();
  challengesOpenContextMenu = menu;
}

// =======================
// 3. Window
// =======================

let activeChallengesModal = null;
/** The open window, or null: { setTab(index), refresh(), playMultiplayerRoll(roll), reloadScores() } */
var challengesWindow = null;

const SOLO_TAB_INDEX = 0;
const MULTIPLAYER_TAB_INDEX = 1;
const HELP_TAB_INDEX = 2;
const SPEEDRUN_TAB_INDEX = 3;

const CHALLENGE_PLACEHOLDER_MAP_URL = 'https://bestiaryarena.com/assets/icons/minotaurstatue.png';
const CHALLENGE_EMPTY_EQUIP_URL = 'https://bestiaryarena.com/assets/icons/empty-equip.png';
const CHALLENGE_STAT_MAX = 50;
const CHALLENGE_STATS = [
  { key: 'hp', label: 'Hitpoints', icon: '/assets/icons/heal.png', color: 'rgb(96, 192, 96)' },
  { key: 'ad', label: 'Attack Damage', icon: '/assets/icons/attackdamage.png', color: 'rgb(255, 128, 96)' },
  { key: 'ap', label: 'Ability Power', icon: '/assets/icons/abilitypower.png', color: 'rgb(128, 128, 255)' },
  { key: 'armor', label: 'Armor', icon: '/assets/icons/armor.png', color: 'rgb(224, 224, 128)' },
  { key: 'magicResist', label: 'Magic Resist', icon: '/assets/icons/magicresist.png', color: 'rgb(192, 128, 255)' }
];

function getChallengesModalDimensions() {
  const pad = CHALLENGES_MODAL_CONFIG.viewportPadding * 2;
  return {
    width: Math.max(CHALLENGES_MODAL_CONFIG.minWidth, Math.min(CHALLENGES_MODAL_CONFIG.width, window.innerWidth - pad)),
    height: Math.max(CHALLENGES_MODAL_CONFIG.minHeight, Math.min(CHALLENGES_MODAL_CONFIG.height, window.innerHeight - pad))
  };
}

function applyChallengesModalLayout() {
  if (!activeChallengesModal) return;
  const { width, height } = getChallengesModalDimensions();
  Object.assign(activeChallengesModal.element.style, {
    width: `${width}px`, minWidth: '0', maxWidth: `${width}px`,
    height: `${height}px`, minHeight: '0', maxHeight: `${height}px`,
    boxSizing: 'border-box'
  });
}

/** Turns the loader's plain dialog into the game's panel look. Returns the two footer buttons that each tab fills. */
function applyChallengesPanelLook(dialog) {
  const PS = window.BAPanelStyle;
  PS.ensureStyles();
  const panel = dialog.firstElementChild;
  const header = panel.querySelector(':scope > h2');
  const body = header.nextElementSibling;
  const footer = body.querySelector(':scope > .flex.justify-end');
  dialog.setAttribute('data-challenges-dialog', '1');
  dialog.classList.add(PS.classes.shell);
  panel.className = PS.classes.frame;
  header.className = `challenges-head ${PS.classes.inset} pixel-font-16 text-whiteBrightest`;
  body.className = 'challenges-dialog-body';
  body.style.marginTop = '0';
  footer.previousElementSibling.remove();
  footer.className = `challenges-foot ${PS.classes.inset}`;
  const [secondary, primary, close] = footer.querySelectorAll('button');
  secondary.setAttribute('data-challenges-btn', 'secondary');
  primary.setAttribute('data-challenges-btn', 'primary');
  close.setAttribute('data-challenges-btn', 'close');
  setChallengesButton(close, 'button');
  header.appendChild(PS.closeButton({ title: close.textContent, onClick: () => close.click() }));
  return { secondary, primary };
}

function openModal(challengesApi, options) {
  return challengesApi.ui.components.createModal({ buttons: [], ...options });
}

/** Opens the window on the PvPvE tab, or switches the open window to it. */
function showMultiplayerTab() {
  if (challengesWindow) challengesWindow.setTab(MULTIPLAYER_TAB_INDEX);
  else openChallengesModal(MULTIPLAYER_TAB_INDEX);
}

function openChallengesModalMultiplayerAndJoinQueue() {
  showMultiplayerTab();
  joinMultiplayerQueue();
}

/**
 * Each tab is built when it is first shown. Its fill function returns
 * { buttons() -> { secondary, primary }, onShow(), onHide(), refresh(), onClose() }; all but buttons are optional.
 * A button is { label, onClick, disabled, look }.
 */
function openChallengesModal(initialTabIndex) {
  const PS = window.BAPanelStyle;
  const t = challengesText;
  if (!document.getElementById('challenges-css')) {
    const styleEl = createChallengesElement('style', '', CHALLENGES_CSS);
    styleEl.id = 'challenges-css';
    document.head.appendChild(styleEl);
  }

  const fillTab = {
    [SOLO_TAB_INDEX]: fillSoloTab,
    [MULTIPLAYER_TAB_INDEX]: fillMultiplayerTab,
    [HELP_TAB_INDEX]: fillHelpTab,
    [SPEEDRUN_TAB_INDEX]: fillSpeedrunTab
  };
  const tabs = {};
  let activeTab = null;
  let footerButtons = null;

  const wrapper = createChallengesElement('div', 'challenges-modal-content');
  // Clicks must not reach the game's React handlers (removeChild crash)
  wrapper.addEventListener('click', (event) => event.stopPropagation());
  const tabBar = PS.tabBar([
    { id: SPEEDRUN_TAB_INDEX, label: t('mods.challenges.speedrun.title') },
    { id: SOLO_TAB_INDEX, label: t('mods.challenges.helpPanel.soloTitle') },
    { id: MULTIPLAYER_TAB_INDEX, label: t('mods.challenges.helpPanel.mpTitle') },
    { id: HELP_TAB_INDEX, label: '?', title: t('mods.challenges.help') }
  ], { onSelect: (id) => setTab(id) });
  const content = createChallengesElement('div', 'challenges-content');
  wrapper.append(tabBar.bar, content);

  function refreshFooter() {
    const wanted = activeTab.buttons();
    for (const id of ['secondary', 'primary']) {
      const spec = wanted[id];
      setChallengesButton(footerButtons[id], spec?.look || (id === 'primary' ? 'buttonPrimary' : 'button'), {
        label: spec?.label, disabled: !!spec?.disabled, hidden: !spec
      });
    }
  }

  function refresh() {
    activeTab.refresh?.();
    refreshFooter();
  }

  function setTab(index) {
    if (!tabs[index]) {
      const view = createChallengesElement('div', 'challenges-view ba-scroll-native');
      content.appendChild(view);
      tabs[index] = { ...fillTab[index](view, refreshFooter), view };
    }
    if (activeTab !== tabs[index]) activeTab?.onHide?.();
    activeTab = tabs[index];
    for (const tab of Object.values(tabs)) tab.view.style.display = tab === activeTab ? 'flex' : 'none';
    tabBar.setActive(String(index));
    activeTab.onShow?.();
    refresh();
  }

  function multiplayerTab() {
    setTab(MULTIPLAYER_TAB_INDEX);
    return tabs[MULTIPLAYER_TAB_INDEX];
  }

  const thisWindow = {
    setTab,
    refresh,
    playMultiplayerRoll: (roll) => multiplayerTab().playRoll(roll),
    reloadScores: () => activeTab.onShow?.()
  };

  function onClose() {
    window.removeEventListener('resize', applyChallengesModalLayout);
    window.removeEventListener('focus', reloadShownScores);
    for (const tab of Object.values(tabs)) tab.onClose?.();
    if (challengesWindow === thisWindow) {
      challengesWindow = null;
      activeChallengesModal = null;
    }
  }

  const clickFooter = (id) => () => activeTab.buttons()[id]?.onClick();
  const modal = openModal(context.api, {
    title: t('mods.challenges.modName'),
    ...getChallengesModalDimensions(),
    content: wrapper,
    onClose,
    buttons: [
      { text: ' ', onClick: clickFooter('secondary'), closeOnClick: false },
      { text: ' ', onClick: clickFooter('primary'), closeOnClick: false },
      { text: t('common.close') }
    ]
  });
  activeChallengesModal = modal;
  challengesWindow = thisWindow;
  footerButtons = applyChallengesPanelLook(modal.element);
  applyChallengesModalLayout();
  window.addEventListener('resize', applyChallengesModalLayout);
  // Back from the private window: a finished speedrun is in the list now
  window.addEventListener('focus', reloadShownScores);
  setTab(initialTabIndex || SOLO_TAB_INDEX);
}

// =======================
// 3a. Window parts
// =======================

/** Titled box. fit: as high as its content; otherwise it fills the column and scrolls. `body` takes the content. */
function createChallengesFramedBox(titleText, { fit = false } = {}) {
  const PS = window.BAPanelStyle;
  const box = createChallengesElement('section', 'challenges-box' + (fit ? ' challenges-box-fit' : ''));
  const title = createChallengesElement('h3', `challenges-box-title ${PS.classes.inset} pixel-font-14 text-whiteBrightest`, titleText);
  const body = createChallengesElement('div', 'challenges-box-body');
  box.appendChild(title);
  if (fit) {
    const frame = createChallengesElement('div', PS.classes.inset);
    frame.appendChild(body);
    box.appendChild(frame);
  } else {
    box.appendChild(PS.insetList(body));
  }
  return { box, title, body };
}

function createChallengesColumn(side, boxes) {
  const column = createChallengesElement('div', 'challenges-col' + (side ? ' challenges-col-' + side : ''));
  column.append(...boxes);
  return column;
}

function showBoxMessage(body, message) {
  body.replaceChildren(createChallengesElement('p', 'challenges-muted challenges-empty', message));
}

/** Two columns of label and value. rows: [[label, title]]. Returns { list, values }, values being the value elements. */
function createChallengesFacts(rows) {
  const list = createChallengesElement('dl', 'challenges-facts');
  const values = rows.map(([label, title]) => {
    const name = createChallengesElement('dt', '', label.replace(/:\s*$/, ''));
    name.title = title || '';
    const value = createChallengesElement('dd', '', '—');
    list.append(name, value);
    return value;
  });
  return { list, values };
}

function createPixelImage(src, alt) {
  const img = createChallengesElement('img', 'pixelated');
  img.src = src;
  img.alt = alt || '';
  return img;
}

function createSlot(content, big) {
  const slot = createChallengesElement('span', 'challenges-slot surface-darker frame-pressed-1' + (big ? ' challenges-slot-big' : ''));
  slot.append(content);
  return slot;
}

function getCreaturePortraitUrl(gameId) {
  return '/assets/portraits/' + gameId + '.png';
}

function getRoomThumbnailUrl(roomId) {
  return '/assets/room-thumbnails/' + roomId + '.png';
}

/** Name link in a table: same colour as the row. */
function createTablePlayerLink(name) {
  return createChallengePlayerProfileLink(name, { style: 'color: inherit; text-decoration: none;' });
}

/** Equipment icon with its tier frame, or the empty icon when the game has no data for it. */
function createEquipSlot(equip) {
  let icon;
  try {
    const data = getState().utils.getEquipment(equip.gameId);
    const portrait = context.api.ui.components.createItemPortrait({
      itemId: data?.metadata?.spriteId || equip.gameId, tier: equip.tier || 1, stat: equip.stat || 'ad'
    });
    // The portrait itself, without the button around it
    icon = portrait.tagName === 'BUTTON' && portrait.firstChild ? portrait.firstChild : portrait;
  } catch (e) {
    console.warn('[Challenges Mod] createItemPortrait failed:', e);
    icon = createPixelImage(CHALLENGE_EMPTY_EQUIP_URL);
  }
  const slot = createSlot(icon);
  slot.title = getEquipmentName(equip.gameId) + ' T' + (equip.tier || 1);
  return slot;
}

function withArsenalPoints(slot, name, points) {
  slot.title = name + '\n' + challengesText('mods.challenges.arsenalItemScoreLabel') + ': ' + formatChallengePlayerArsenalItemScore(points);
  return slot;
}

function createArsenalCreatureSlot(gameId) {
  const name = getCreatureName(gameId);
  return withArsenalPoints(createSlot(createPixelImage(getCreaturePortraitUrl(gameId), name)), name, getPlayerArsenalCreatureScorePoints(gameId));
}

function createArsenalEquipSlot(equip) {
  const slot = createEquipSlot(equip);
  return withArsenalPoints(slot, slot.title, getPlayerArsenalEquipmentScorePoints(equip));
}

function getCreatureDifficultyTooltip(spec) {
  const creatureMult = getCreatureDifficultyMultiplier(getCreatureName(spec.gameId));
  const equipMult = spec.equip?.gameId != null ? getEquipmentDifficultyMultiplier(getEquipmentName(spec.equip.gameId)) : 1;
  let text = challengesText('mods.challenges.difficultyTooltip', { value: getCreatureDifficultyContribution(spec) });
  if (creatureMult !== 1) text += challengesText('mods.challenges.difficultyCreatureMult', { n: creatureMult });
  if (equipMult !== 1) text += challengesText('mods.challenges.difficultyEquipMult', { n: equipMult });
  if (spec.awakened) text += challengesText('mods.challenges.difficultyAwakenMult', { n: CHALLENGE_AWAKEN_DIFFICULTY_MULT });
  return text;
}

function createCreatureStats(genes) {
  const stats = createChallengesElement('div', 'challenges-stats');
  for (const stat of CHALLENGE_STATS) {
    const value = genes?.[stat.key] || 0;
    const cell = createChallengesElement('div', 'challenges-stat');
    cell.title = stat.label;
    const bar = createChallengesElement('div', 'challenges-bar');
    const fill = createChallengesElement('span');
    fill.style.width = Math.max(0, Math.min(100, Math.round(value / CHALLENGE_STAT_MAX * 100))) + '%';
    fill.style.background = stat.color;
    bar.appendChild(fill);
    cell.append(createPixelImage(stat.icon, stat.label), createChallengesElement('span', 'text-whiteExp', value), bar);
    stats.appendChild(cell);
  }
  return stats;
}

/** One enemy. While rolling, `rolling` is 'creature' (only a portrait and a name) or the text in the equipment slot. */
function createCreatureRow(spec, rolling) {
  const name = getCreatureName(spec.gameId);
  const row = createChallengesElement('div', 'challenges-card frame-1 surface-regular');
  const who = createChallengesElement('div', 'challenges-card-who');
  const nameEl = createChallengesElement('p', 'challenges-clip text-whiteBrightest', name);
  nameEl.title = name;
  const level = createChallengesElement('p', 'challenges-muted', 'Lv ' + (rolling === 'creature' || spec.level == null ? '?' : spec.level) + ' ');
  who.append(nameEl, level);
  row.append(createSlot(createPixelImage(getCreaturePortraitUrl(spec.gameId), name), true), who);
  if (rolling === 'creature') return row;
  row.title = getCreatureDifficultyTooltip(spec);
  if (spec.awakened) {
    const awakened = createPixelImage(CHALLENGE_AWAKEN_ICON_URL, 'Awakened');
    awakened.title = challengesText('mods.challenges.awakenedAbility');
    level.appendChild(awakened);
  }
  if (rolling) row.appendChild(createSlot(rolling));
  else row.appendChild(spec.equip ? createEquipSlot(spec.equip) : createSlot(''));
  row.appendChild(createCreatureStats(spec.genes));
  return row;
}

/**
 * Map, enemies and arsenal of a roll, the same for Solo and PvPvE. The caller places the boxes `summary`, `arsenal` and
 * `creatures`. A roll is { roomId, roomName, villains, allyGameIds, allyEquips }.
 */
function createChallengeView() {
  const t = challengesText;
  const summary = createChallengesFramedBox(t('common.summary'), { fit: true });
  const arsenal = createChallengesFramedBox(t('mods.challenges.helpPanel.playerArsenalTitle'));
  const creatures = createChallengesFramedBox(t('common.creatures'));
  const thumb = createPixelImage(CHALLENGE_PLACEHOLDER_MAP_URL);
  const mapName = createChallengesElement('p', 'challenges-clip text-whiteBrightest');
  const facts = createChallengesFacts([
    [t('common.creatures')],
    [t('mods.challenges.teamLabel')],
    [t('mods.challenges.difficultyLabel')],
    [t('mods.challenges.expectedLabel'), t('mods.challenges.expectedScoreTitle')]
  ]);
  const [creatureCount, teamSize, difficulty, expected] = facts.values;
  const info = createChallengesElement('div');
  info.append(mapName, facts.list);
  const summaryRow = createChallengesElement('div', 'challenges-summary');
  summaryRow.append(thumb, info);
  summary.body.appendChild(summaryRow);
  /** The running animation: { skipped, finishReel } */
  let animation = null;

  function setMap(room) {
    thumb.src = getRoomThumbnailUrl(room.roomId);
    mapName.textContent = mapName.title = room.roomName || room.roomId;
  }

  function resetFacts() {
    facts.values.forEach((value) => { value.textContent = '—'; });
    difficulty.style.color = '';
  }

  function setDifficulty(villains) {
    const result = computeChallengeDifficulty(villains);
    const multiplier = getDifficultyMultiplier(result.difficulty);
    creatureCount.textContent = villains.length;
    teamSize.textContent = result.alliesAllowed;
    difficulty.textContent = context.api.i18n.formatNumber(multiplier, 2) + '×';
    difficulty.style.color = getDifficultyColor(multiplier) || '';
    return result.difficulty;
  }

  function addArsenalSlots(label, count) {
    const title = createChallengesElement('p', 'challenges-muted', label + ' (' + count + ')');
    const slots = createChallengesElement('div', 'challenges-slots');
    arsenal.body.append(title, slots);
    return slots;
  }

  function showMessage(message, arsenalMessage) {
    summary.box.style.display = 'none';
    showBoxMessage(creatures.body, message);
    showBoxMessage(arsenal.body, arsenalMessage);
  }

  function show(roll) {
    const gameIds = roll.allyGameIds || [];
    const equips = roll.allyEquips || [];
    summary.box.style.display = '';
    setMap(roll);
    const rawDifficulty = setDifficulty(roll.villains);
    expected.textContent = '~' + computeChallengeExpectedScore(rawDifficulty, 'A', 500, gameIds, equips, roll.villains);
    const list = createChallengesElement('div', 'challenges-list');
    list.append(...roll.villains.map((spec) => createCreatureRow(spec)));
    creatures.body.replaceChildren(list);
    arsenal.body.replaceChildren();
    addArsenalSlots(t('common.creatures'), gameIds.length).append(...gameIds.map(createArsenalCreatureSlot));
    addArsenalSlots(t('common.equipmentItem'), equips.length).append(...equips.map(createArsenalEquipSlot));
  }

  /** Calls onTick like a slot machine until the time is over or the animation is skipped. */
  function spinReel(durationMs, onTick) {
    if (animation.skipped) return Promise.resolve();
    return new Promise((resolve) => {
      const interval = setInterval(onTick, ROLL_REEL_TICK_MS);
      const timeout = setTimeout(finish, durationMs);
      function finish() {
        clearInterval(interval);
        clearTimeout(timeout);
        resolve();
      }
      animation.finishReel = finish;
    });
  }

  /** Places a slot in `parent` that changes until it lands on the final one. */
  async function spinSlot(parent, durationMs, createRandom, createFinal) {
    let slot = createRandom();
    parent.appendChild(slot);
    const replace = (next) => {
      slot.replaceWith(next);
      slot = next;
    };
    await spinReel(durationMs, () => replace(createRandom()));
    replace(createFinal());
    return slot;
  }

  async function animate(roll) {
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    const creatureIds = getAllCreatureGameIds();
    const rooms = getAllRoomsForReel();
    let blink = false;
    const nextMark = () => ((blink = !blink) ? '?' : '…');
    summary.box.style.display = '';
    resetFacts();
    showBoxMessage(arsenal.body, t('mods.challenges.rolling'));
    const list = createChallengesElement('div', 'challenges-list');
    creatures.body.replaceChildren(list);

    await spinReel(ROLL_SLOT_DELAY_MS, () => setMap(pick(rooms)));
    setMap(roll);
    for (const spec of roll.villains) {
      let row = await spinSlot(list, ROLL_SLOT_DELAY_MS,
        () => createCreatureRow({ gameId: pick(creatureIds) }, 'creature'), () => createCreatureRow(spec, '?'));
      await spinReel(ROLL_SLOT_DELAY_MS, () => {
        const next = createCreatureRow(spec, nextMark());
        row.replaceWith(next);
        row = next;
      });
      row.replaceWith(createCreatureRow(spec));
    }
    await spinReel(ROLL_SLOT_DELAY_MS, () => {});
    setDifficulty(roll.villains);
    arsenal.body.replaceChildren();
    const creatureSlots = addArsenalSlots(t('common.creatures'), roll.allyGameIds.length);
    for (const gameId of roll.allyGameIds) {
      await spinSlot(creatureSlots, ARSENAL_ROLL_SLOT_DELAY_MS,
        () => createArsenalCreatureSlot(pick(creatureIds)), () => createArsenalCreatureSlot(gameId));
    }
    const equipSlots = addArsenalSlots(t('common.equipmentItem'), roll.allyEquips.length);
    for (const equip of roll.allyEquips) {
      await spinSlot(equipSlots, ARSENAL_ROLL_SLOT_DELAY_MS, () => createSlot(nextMark()), () => createArsenalEquipSlot(equip));
    }
  }

  /** Shows the roll like a slot machine. Resolves when it is complete, also after skip(). */
  async function play(roll) {
    animation = { skipped: false, finishReel: null };
    try {
      await animate(roll);
    } catch (error) {
      console.warn('[Challenges Mod] Roll animation failed:', error);
    }
    animation = null;
    show(roll);
  }

  function skip() {
    if (!animation) return;
    animation.skipped = true;
    animation.finishReel?.();
  }

  return { summary: summary.box, arsenal: arsenal.box, creatures: creatures.box, showMessage, show, play, skip, isPlaying: () => !!animation };
}

// =======================
// 3b. Solo tab
// =======================

/** The last Solo roll: { roomId, roomName, villains, allyGameIds, allyEquips } */
let rolledChallenge = null;

/** Throws an Error with a message for the player when the game data is not there. */
function rollSoloChallenge() {
  const regions = getRegions().filter((region) => getRoomsInRegion(region).length);
  if (!regions.length) throw new Error(challengesText('mods.challenges.toast.noMaps'));
  const room = pickRandomFromArray(getRoomsInRegion(pickRandomFromArray(regions, 1)[0]), 1)[0];
  return rollChallengeForRoom(room.id);
}

/** Enemies and arsenal for a map. Throws like rollSoloChallenge(). */
function rollChallengeForRoom(roomId) {
  const villains = pickRandomCreatureSpecsForRoom(roomId);
  if (!villains.length) throw new Error(challengesText('mods.challenges.toast.rollCreaturesFailed'));
  const slots = getChallengePlayerArsenalCount(villains);
  const allyGameIds = pickRandomUniqueChallengePlayerGameIds(slots);
  if (!allyGameIds.length) throw new Error(challengesText('mods.challenges.toast.rollPlayerCreaturesFailed'));
  const allyEquips = pickRandomChallengePlayerEquips(slots);
  if (!allyEquips.length) throw new Error(challengesText('mods.challenges.toast.rollPlayerEquipmentFailed'));
  return { roomId, roomName: getRoomName(roomId) || roomId, villains, allyGameIds, allyEquips };
}

function fillSoloTab(panel, refreshFooter) {
  const t = challengesText;
  const view = createChallengeView();
  const topTen = createSoloTopTen();
  panel.append(
    createChallengesColumn('left', [view.summary, view.arsenal]),
    createChallengesColumn('', [view.creatures]),
    createChallengesColumn('right', [topTen.box])
  );
  if (rolledChallenge) view.show(rolledChallenge);
  else view.showMessage(t('mods.challenges.rollHint'), t('mods.challenges.playerArsenalEmpty'));

  async function roll() {
    try {
      rolledChallenge = rollSoloChallenge();
    } catch (error) {
      console.error('[Challenges Mod] Roll failed:', error);
      rolledChallenge = null;
      view.showMessage(t('common.errorDetail', { error: error.message }), t('mods.challenges.playerArsenalEmpty'));
      refreshFooter();
      return;
    }
    const done = view.play(rolledChallenge);
    refreshFooter();
    await done;
    refreshFooter();
  }

  return {
    buttons: () => ({
      secondary: view.isPlaying()
        ? { label: t('mods.challenges.skip'), onClick: view.skip }
        : { label: t('mods.challenges.randomize'), onClick: roll },
      primary: {
        label: t('common.start'),
        disabled: !rolledChallenge || view.isPlaying(),
        onClick: () => startChallengeWithVillainConfig(rolledChallenge)
      }
    }),
    onShow: topTen.load,
    onClose: view.skip
  };
}

function createLoadSetupButton(replay) {
  const button = createChallengesElement('button', window.BAPanelStyle.classes.button);
  button.type = 'button';
  button.title = challengesText('mods.challenges.loadSetupTitle');
  button.setAttribute('aria-label', button.title);
  button.innerHTML = '<svg width="9" height="10" viewBox="0 0 9 10" aria-hidden="true"><path d="M0 0l9 5-9 5z" fill="currentColor"/></svg>';
  button.addEventListener('click', () => {
    let config = null;
    try { config = JSON.parse(replay); } catch (e) { /* not a setup: copied below */ }
    if (config?.roomId && Array.isArray(config.villains) && config.villains.length) startChallengeWithVillainConfig(config);
    else copyReplayToClipboard(replay);
  });
  return button;
}

/** Top 10 box with a switch between the global list and the runs saved in this browser. */
function createSoloTopTen() {
  const t = challengesText;
  const { box, title, body } = createChallengesFramedBox(null);
  let personal = false;

  function createTable(entries) {
    const ownName = (getCurrentPlayerName() || '').trim();
    const headers = [
      '#',
      ...(personal ? [] : [t('common.name')]),
      t('common.map'),
      { text: t('mods.challenges.labels.diff'), number: true },
      { text: t('mods.challenges.arsenalItemScoreLabel'), number: true },
      ''
    ];
    return createChallengesTable(headers, entries.slice(0, CHALLENGE_LEADERBOARD_TOP).map((run, index) => ({
      own: !personal && (run.name || '').trim() === ownName,
      cells: [
        index + 1,
        ...(personal ? [] : [createTablePlayerLink(run.name)]),
        { text: run.map || '—', title: run.map },
        run.difficulty != null ? context.api.i18n.formatNumber(getDifficultyMultiplier(run.difficulty), 2) + '×' : '—',
        { text: run.score != null ? run.score : '—', title: getScoreBreakdownText(run) },
        run.replay ? createLoadSetupButton(run.replay) : ''
      ],
      onContextMenu: personal && ((event) => {
        event.preventDefault();
        createDeleteRunContextMenu(event.clientX, event.clientY, () => {
          if (deletePersonalRecordFromStorage(run)) load();
        });
      })
    })));
  }

  async function load() {
    const forPersonal = personal;
    let entries;
    try {
      if (!forPersonal && !body.firstChild) showBoxMessage(body, t('common.loading'));
      entries = forPersonal ? getPersonalRecordsFromStorage() : await loadChallengeLeaderboard();
    } catch (error) {
      console.warn('[Challenges Mod] Could not load the leaderboard:', error);
      if (personal === forPersonal) showBoxMessage(body, t('mods.challenges.loadingError'));
      return;
    }
    if (personal !== forPersonal) return;
    if (entries.length) body.replaceChildren(createTable(entries));
    else showBoxMessage(body, t(forPersonal ? 'mods.challenges.noPersonalRunsYet' : 'mods.challenges.noRunsYet'));
  }

  const choices = [[false, t('mods.challenges.globalLabel')], [true, t('mods.challenges.personalLabel')]].map(([value, label]) => {
    const button = createChallengesElement('button', '', label);
    button.type = 'button';
    button.addEventListener('click', () => {
      personal = value;
      body.replaceChildren();
      updateSwitch();
      load();
    });
    return { value, button };
  });
  function updateSwitch() {
    choices.forEach(({ value, button }) => button.setAttribute('aria-pressed', String(value === personal)));
  }
  updateSwitch();
  const switcher = createChallengesElement('span');
  switcher.append(...choices.map((choice) => choice.button));
  title.classList.add('challenges-switch');
  title.append(createChallengesElement('span', '', t('mods.challenges.topTen')), switcher);
  return { box, load };
}

// =======================
// 3c. PvPvE tab
// =======================

/** What the Matchmaking box says now: { title, tone, detail, secondsLeft } */
function getMultiplayerStatus(waitingCount) {
  const t = challengesText;
  const state = multiplayerState;
  if (state.bothAccepted) return { title: t('mods.challenges.multiplayer.matchAccepted'), tone: 'good' };
  if (state.matchId) {
    const secondsLeft = getMultiplayerAcceptSecondsLeft();
    return {
      title: t('mods.challenges.multiplayer.matchedWith', { name: state.matchedOpponent }),
      tone: 'good',
      detail: state.myAccepted
        ? t('mods.challenges.multiplayer.waitingForAcceptWithin', { name: state.matchedOpponent, n: secondsLeft })
        : t('mods.challenges.multiplayer.acceptWithin', { n: secondsLeft }),
      secondsLeft
    };
  }
  if (multiplayerJoining) return { title: t('mods.challenges.multiplayer.joining'), tone: 'gold' };
  if (state.inQueue) {
    return { title: t('mods.challenges.multiplayer.searching', { time: getMultiplayerWaitTime() }), tone: 'gold', detail: t('mods.challenges.multiplayer.searchingHint', { n: state.queueCount }) };
  }
  const waiting = waitingCount == null ? '' : t('mods.challenges.multiplayer.footerQueueCount', { n: waitingCount }) + '. ';
  if (multiplayerNotice) {
    return { title: t(multiplayerNotice), tone: multiplayerNotice === 'mods.challenges.multiplayer.matchExpired' ? 'gold' : 'bad', detail: waiting };
  }
  return { title: t('mods.challenges.multiplayer.notInQueue'), tone: '', detail: waiting + t('mods.challenges.multiplayer.queueHint') };
}

function fillMultiplayerTab(panel) {
  const t = challengesText;
  const view = createChallengeView();
  const status = createChallengesFramedBox(t('mods.challenges.multiplayer.matchmaking'), { fit: true });
  const statusTitle = createChallengesElement('p');
  const statusDetail = createChallengesElement('p', 'challenges-muted');
  const timeBar = createChallengesElement('div', 'challenges-bar');
  const timeLeft = createChallengesElement('span');
  timeLeft.style.background = CHALLENGE_GREEN;
  timeBar.appendChild(timeLeft);
  status.body.append(statusTitle, statusDetail, timeBar);
  status.body.style.minHeight = '92px';

  const own = createChallengesFramedBox(t('common.youLabel'), { fit: true });
  const facts = createChallengesFacts([
    [t('mods.challenges.multiplayer.rating')], [t('mods.challenges.rankLabel')], [t('mods.challenges.multiplayer.matches')]
  ]);
  own.body.appendChild(facts.list);
  const rating = createChallengesFramedBox(t('mods.challenges.multiplayer.rating'));
  panel.append(
    createChallengesColumn('left', [status.box, own.box, view.summary, view.arsenal]),
    createChallengesColumn('', [view.creatures]),
    createChallengesColumn('right', [rating.box])
  );
  /** Other players in the queue, null while unknown */
  let waitingCount = null;
  let waitingIntervalId = null;

  function showRoll(show) {
    own.box.style.display = show ? 'none' : '';
    if (!show) view.showMessage(t('mods.challenges.multiplayer.emptyHint'), t('mods.challenges.multiplayer.sharedArsenalHint'));
  }

  function refresh() {
    const { title, tone, detail, secondsLeft } = getMultiplayerStatus(waitingCount);
    statusTitle.textContent = title;
    statusTitle.className = 'pixel-font-16 ' + (tone ? 'challenges-' + tone : 'text-whiteBrightest');
    statusDetail.textContent = detail || '';
    timeBar.style.display = secondsLeft != null ? '' : 'none';
    timeLeft.style.width = (secondsLeft || 0) * 1000 / CHALLENGE_MP_ACCEPT_DEADLINE_MS * 100 + '%';
  }

  /** In the queue the queue poll already counts; otherwise only while this tab is looked at. */
  async function countWaitingPlayers() {
    if (document.hidden || multiplayerState.inQueue || multiplayerState.matchId) return;
    try {
      waitingCount = collectOtherPlayersInQueue(await ChallengeFirebaseService.get(getMultiplayerQueuePath(), {})).length;
    } catch (error) {
      waitingCount = null;
    }
    refresh();
  }

  function stopCounting() {
    clearInterval(waitingIntervalId);
    waitingIntervalId = null;
  }

  async function reloadRating() {
    try {
      if (!rating.body.firstChild) showBoxMessage(rating.body, t('common.loading'));
      const entries = await loadMultiplayerRatingLeaderboard();
      const ownKey = sanitizeFirebaseKeyForChallenges((getCurrentPlayerName() || '').trim());
      const ownIndex = entries.findIndex((entry) => entry.key === ownKey);
      const ownEntry = entries[ownIndex] || { rating: CHALLENGE_MP_DEFAULT_RATING, matches: 0 };
      facts.values[0].textContent = ownEntry.rating;
      facts.values[1].textContent = ownIndex < 0 ? '—' : '#' + (ownIndex + 1);
      facts.values[2].textContent = ownEntry.matches;
      if (!entries.length) {
        showBoxMessage(rating.body, t('mods.challenges.multiplayer.noPlayersYet'));
        return;
      }
      rating.body.replaceChildren(createChallengesTable(
        ['#', t('common.name'), { text: t('mods.challenges.multiplayer.matches'), number: true }, { text: t('mods.challenges.multiplayer.rating'), number: true }],
        entries.map((entry, index) => ({
          own: index === ownIndex,
          cells: [index + 1, createTablePlayerLink(entry.name), entry.matches, entry.rating]
        }))
      ));
    } catch (error) {
      console.warn('[Challenges MP] Could not load the ratings:', error);
      showBoxMessage(rating.body, t('mods.challenges.loadingError'));
    }
  }

  function getButtons() {
    const leave = { onClick: leaveMultiplayerQueue };
    if (multiplayerState.bothAccepted) return {};
    if (multiplayerState.matchId) {
      return {
        secondary: { ...leave, label: t('common.decline') },
        primary: multiplayerState.myAccepted ? null : { label: t('mods.challenges.multiplayer.acceptMatch'), onClick: acceptMultiplayerMatch }
      };
    }
    if (multiplayerState.inQueue) return { secondary: { ...leave, label: t('mods.challenges.multiplayer.leaveQueue'), look: 'buttonDanger' } };
    return { primary: { label: t(multiplayerJoining ? 'mods.challenges.multiplayer.joining' : 'mods.challenges.multiplayer.joinQueue'), disabled: multiplayerJoining, onClick: joinMultiplayerQueue } };
  }

  showRoll(!!multiplayerRoll);
  if (multiplayerRoll) view.show(multiplayerRoll);

  return {
    buttons: getButtons,
    refresh,
    playRoll(roll) {
      showRoll(true);
      return view.play(roll);
    },
    onShow() {
      reloadRating();
      countWaitingPlayers();
      stopCounting();
      waitingIntervalId = setInterval(countWaitingPlayers, CHALLENGE_MP_WAITING_COUNT_MS);
    },
    onHide: stopCounting,
    onClose: stopCounting
  };
}

// =======================
// 3d. Help tab
// =======================

function fillHelpTab(panel) {
  const t = challengesText;
  function addColumn(title, parts) {
    const { box, body } = createChallengesFramedBox(title);
    for (const [heading, text] of parts) {
      body.append(createChallengesElement('p', 'challenges-gold', heading), createChallengesElement('p', '', text));
    }
    panel.appendChild(box);
    return body;
  }
  addColumn(t('mods.challenges.speedrun.title'), [
    [t('mods.challenges.helpPanel.howToPlayTitle'), t('mods.challenges.helpPanel.speedrunHowToPlayText')],
    [t('mods.challenges.helpPanel.speedrunTimerTitle'), t('mods.challenges.helpPanel.speedrunTimerText')],
    [t('mods.challenges.helpPanel.speedrunHighscoresTitle'), t('mods.challenges.helpPanel.speedrunHighscoresText')]
  ]);
  addColumn(t('mods.challenges.helpPanel.soloTitle'), [
    [t('mods.challenges.helpPanel.howToPlayTitle'), t('mods.challenges.helpPanel.howToPlayText')],
    [t('mods.challenges.helpPanel.playerArsenalTitle'), t('mods.challenges.helpPanel.playerArsenalText')],
    [t('mods.challenges.helpPanel.scoreTitle'), t('mods.challenges.helpPanel.scoreText')],
    [t('mods.challenges.helpPanel.gradeBonus'), t('mods.challenges.helpPanel.gradeDescription')]
  ]).appendChild(createChallengesTable(
    [t('mods.challenges.labels.grade'), { text: t('mods.challenges.helpPanel.gradeBonus'), number: true }],
    Object.entries(CHALLENGE_GRADE_POINTS).map(([grade, points]) => ({ cells: [grade.toUpperCase(), '+' + points] }))
  ));
  addColumn(t('mods.challenges.helpPanel.mpTitle'), [[t('mods.challenges.helpPanel.howToPlayTitle'), t('mods.challenges.helpPanel.mpHowToPlayText')], [t('mods.challenges.helpPanel.mpRatingTitle'), t('mods.challenges.helpPanel.mpRatingText')]]);
  return { buttons: () => ({}) };
}

// =======================
// 3e. Starting a challenge (CustomBattle)
// =======================

let challengeBattle = null;
let challengeRoomId = null;
let challengeSetupDone = false;
let challengeBoardUnsubscribe = null;

function getState() {
  return (typeof globalThis !== 'undefined' && globalThis.state) || (typeof window !== 'undefined' && window.state) || null;
}

// Regions/maps per mod_development_guide, database/maps-database.js, Cyclopedia.js safeGetRegions / REGIONS
function getRegions() {
  try {
    var state = getState();
    var utils = state && state.utils;
    if (utils && utils.REGIONS && Array.isArray(utils.REGIONS)) {
      return utils.REGIONS;
    }
    console.log('[Challenges Mod] getRegions: no REGIONS in state');
  } catch (e) {
    console.warn('[Challenges Mod] getRegions error:', e);
  }
  var mapsDb = (typeof window !== 'undefined' && window.mapsDatabase) ? window.mapsDatabase : null;
  if (mapsDb && typeof mapsDb.getAllMaps === 'function') {
    var maps = mapsDb.getAllMaps();
    if (Array.isArray(maps) && maps.length) {
      console.log('[Challenges Mod] getRegions: fallback mapsDatabase.getAllMaps, count =', maps.length);
      return [{ id: 'fallback', name: 'Maps', rooms: maps }];
    }
  }
  return [];
}

function getRoomsInRegion(region) {
  if (!region || !region.rooms || !Array.isArray(region.rooms)) return [];
  return region.rooms;
}

function getRoomName(roomId) {
  try {
    var state = getState();
    if (state && state.utils && state.utils.ROOM_NAME && state.utils.ROOM_NAME[roomId])
      return state.utils.ROOM_NAME[roomId];
  } catch (e) {}
  return roomId || '';
}

/** All rooms for reel spin (flat list of { roomId, roomName }). */
function getAllRoomsForReel() {
  var regions = getRegions();
  var out = [];
  for (var i = 0; i < regions.length; i++) {
    var rooms = getRoomsInRegion(regions[i]);
    for (var j = 0; j < rooms.length; j++) {
      var r = rooms[j];
      if (r && r.id) out.push({ roomId: r.id, roomName: getRoomName(r.id) || r.id });
    }
  }
  return out;
}

// Walkable tile indices for a room (Custom_Display.js: hitboxes[i] === false = walkable, hitboxes[i] === true = hitbox/invalid).
function getWalkableTileIndicesForRoom(roomId) {
  try {
    var state = getState();
    var utils = state && state.utils;
    if (!utils || !utils.ROOMS) return null;
    var rooms = utils.ROOMS;
    var room = Array.isArray(rooms) ? rooms.find(function(r) { return r && r.id === roomId; }) : (rooms[roomId] || null);
    if (!room || !room.file || !room.file.data || !room.file.data.hitboxes) return null;
    var hitboxes = room.file.data.hitboxes;
    var walkable = [];
    for (var i = 0; i < hitboxes.length; i++) {
      if (hitboxes[i] === false) walkable.push(i);
    }
    return walkable;
  } catch (e) {
    console.warn('[Challenges Mod] getWalkableTileIndicesForRoom:', e);
    return null;
  }
}

// Creature gameIds per mod_development_guide + database/creature-database.js (state.utils.getMonster, fallback creatureDatabase)
function isChallengeSpawnCreatureName(creatureName) {
  if (!creatureName || typeof creatureName !== 'string') return true;
  var lname = creatureName.toLowerCase().trim();
  for (var i = 0; i < CHALLENGE_BLOCKED_SPAWN_CREATURE_NAMES.length; i++) {
    if (CHALLENGE_BLOCKED_SPAWN_CREATURE_NAMES[i].toLowerCase() === lname) return false;
  }
  return true;
}

function filterChallengeSpawnCreatureIds(ids) {
  if (!ids || !ids.length) return [];
  return ids.filter(function(gameId) {
    return isChallengeSpawnCreatureName(getCreatureName(gameId));
  });
}

function getAllCreatureGameIds() {
  var ids = [];
  try {
    var state = getState();
    var getMonster = state?.utils?.getMonster;
    if (getMonster) {
      for (var i = 1; i <= CHALLENGE_CREATURE_GAMEID_MAX; i++) {
        try {
          var monster = getMonster(i);
          if (monster && monster.metadata && monster.metadata.name && isChallengeSpawnCreatureName(monster.metadata.name)) {
            ids.push(i);
          }
        } catch (_) {
          break;
        }
      }
    }
    if (ids.length) return ids;
    var creatureDb = (typeof window !== 'undefined' && window.creatureDatabase) ? window.creatureDatabase : null;
    if (creatureDb && typeof creatureDb.getAllMonstersWithPortraits === 'function') {
      var list = creatureDb.getAllMonstersWithPortraits();
      if (Array.isArray(list) && list.length) {
        var fallbackIds = list
          .filter(function(m) {
            return m && typeof m.gameId === 'number' && isChallengeSpawnCreatureName(m.name || m.metadata && m.metadata.name);
          })
          .map(function(m) { return m.gameId; });
        console.log('[Challenges Mod] getAllCreatureGameIds: fallback creatureDatabase, count =', fallbackIds.length);
        return fallbackIds;
      }
    }
  } catch (e) {
    console.warn('[Challenges Mod] getAllCreatureGameIds error:', e);
  }
  return filterChallengeSpawnCreatureIds(ids);
}

function pickRandomTiles(count, maxTile) {
  const pool = [];
  for (let i = 0; i <= maxTile; i++) pool.push(i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = pool[i];
    pool[i] = pool[j];
    pool[j] = t;
  }
  return pool.slice(0, count);
}

function pickRandomFromArray(arr, count) {
  if (arr.length <= count) return arr.slice();
  const shuffled = arr.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = t;
  }
  return shuffled.slice(0, count);
}

var challengePlayerArsenalBackup = null;
var challengePendingPlayerArsenal = null;
var challengeActivePlayerArsenal = null;
var challengeActiveVillainSpecs = null;
var challengePlayerArsenalApplyTimeoutId = null;

function generateChallengePlayerMonsterId(index) {
  var rand = Math.random().toString(36).slice(2, 10);
  return 'ch-' + Date.now().toString(36) + '-' + index + '-' + rand;
}

function generateChallengePlayerEquipId(index) {
  var rand = Math.random().toString(36).slice(2, 10);
  return 'che-' + Date.now().toString(36) + '-' + index + '-' + rand;
}

function getAllEquipmentGameIds() {
  var ids = [];
  try {
    var state = getState();
    var getEquipment = state && state.utils && state.utils.getEquipment;
    if (getEquipment) {
      for (var i = 1; i <= CHALLENGE_EQUIP_GAMEID_MAX; i++) {
        try {
          var eq = getEquipment(i);
          if (eq && eq.metadata && eq.metadata.name) ids.push(i);
        } catch (_) {
          break;
        }
      }
    }
  } catch (e) {
    console.warn('[Challenges Mod] getAllEquipmentGameIds error:', e);
  }
  return ids;
}

function getChallengeRandomEquipTier() {
  return getRandomInt(CHALLENGE_EQUIP_TIER_MIN, CHALLENGE_EQUIP_TIER_MAX);
}

function getChallengeRandomEquipStat() {
  return CHALLENGE_EQUIP_STATS[Math.floor(Math.random() * CHALLENGE_EQUIP_STATS.length)];
}

function getChallengePlayerLevelExp() {
  try {
    var state = getState();
    if (state && state.utils && typeof state.utils.expAtLevel === 'function') {
      return state.utils.expAtLevel(CHALLENGE_PLAYER_LEVEL);
    }
  } catch (e) {}
  return 0;
}

function pickRandomUniqueChallengePlayerGameIds(count) {
  var pool = getChallengePlayerArsenalCreatureGameIds();
  if (!pool || !pool.length) return [];
  if (pool.length >= count) {
    return pickRandomFromArray(pool, count);
  }
  var out = pickRandomFromArray(pool, pool.length);
  while (out.length < count) {
    out.push(pool[Math.floor(Math.random() * pool.length)]);
  }
  return out;
}

function getChallengePlayerArsenalCreatureGameIds() {
  return getAllCreatureGameIds().filter(function(gameId) {
    var name = getCreatureName(gameId);
    if (!name) return false;
    if (name.toLowerCase().indexOf('gazer') !== -1) return false;
    return isCreatureAwakenable(gameId);
  });
}

function normalizeChallengeAllyGameIds(raw, maxCount) {
  if (raw == null) return [];
  var ids = Array.isArray(raw)
    ? raw.slice()
    : (typeof raw === 'object'
      ? Object.keys(raw).sort(function(a, b) { return Number(a) - Number(b); }).map(function(k) { return raw[k]; })
      : []);
  var out = [];
  for (var i = 0; i < ids.length; i++) {
    var n = Number(ids[i]);
    if (!Number.isFinite(n)) continue;
    var name = getCreatureName(n);
    if (!name || name.toLowerCase().indexOf('gazer') !== -1 || !isCreatureAwakenable(n)) continue;
    out.push(n);
  }
  var limit = maxCount != null ? maxCount : getChallengePlayerArsenalCount();
  return out.slice(0, limit);
}

function pickRandomChallengePlayerEquips(count) {
  var pool = getAllEquipmentGameIds();
  if (!pool.length) return [];
  var out = [];
  for (var i = 0; i < count; i++) {
    out.push({
      gameId: pool[Math.floor(Math.random() * pool.length)],
      stat: getChallengeRandomEquipStat(),
      tier: getChallengeRandomEquipTier()
    });
  }
  return out;
}

function normalizeChallengeAllyEquips(raw, maxCount) {
  if (raw == null) return [];
  var list = Array.isArray(raw)
    ? raw.slice()
    : (typeof raw === 'object'
      ? Object.keys(raw).sort(function(a, b) { return Number(a) - Number(b); }).map(function(k) { return raw[k]; })
      : []);
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var spec = list[i];
    if (!spec || spec.gameId == null) continue;
    var gameId = Number(spec.gameId);
    if (!Number.isFinite(gameId)) continue;
    var stat = CHALLENGE_EQUIP_STATS.indexOf(spec.stat) >= 0 ? spec.stat : CHALLENGE_EQUIP_STATS[0];
    var tier = CHALLENGE_EQUIP_TIER_MIN;
    if (spec.tier != null) {
      tier = Math.min(CHALLENGE_EQUIP_TIER_MAX, Math.max(CHALLENGE_EQUIP_TIER_MIN, Number(spec.tier) || CHALLENGE_EQUIP_TIER_MIN));
    }
    out.push({ gameId: gameId, stat: stat, tier: tier });
  }
  var limit = maxCount != null ? maxCount : getChallengePlayerArsenalCount();
  return out.slice(0, limit);
}

function buildChallengePlayerEquips(equipSpecs) {
  return equipSpecs.map(function(spec, index) {
    return {
      id: generateChallengePlayerEquipId(index),
      gameId: spec.gameId,
      stat: spec.stat,
      tier: spec.tier
    };
  });
}

function countRawFirebaseArray(raw) {
  if (raw == null) return 0;
  if (Array.isArray(raw)) return raw.length;
  if (typeof raw === 'object') return Object.keys(raw).length;
  return 0;
}

function getMatchRollSyncState(match) {
  var specs = normalizeVillainSpecsArray(match && match.chosenVillainSpecs);
  var arsenalCount = specs.length ? getChallengePlayerArsenalCount(specs) : 0;
  var rawIdCount = countRawFirebaseArray(match && match.chosenAllyGameIds);
  var rawEquipCount = countRawFirebaseArray(match && match.chosenAllyEquips);
  var allyIds = normalizeChallengeAllyGameIds(match && match.chosenAllyGameIds, arsenalCount);
  var allyEquips = normalizeChallengeAllyEquips(match && match.chosenAllyEquips, arsenalCount);
  var complete = !!(match && match.chosenRoomId && specs.length > 0
    && rawIdCount >= arsenalCount && rawEquipCount >= arsenalCount);
  var stale = !!(match && match.chosenRoomId && specs.length > 0 && match.createdAt
    && (!match.chosenAt || match.chosenAt < match.createdAt));
  return {
    specs: specs,
    arsenalCount: arsenalCount,
    rawIdCount: rawIdCount,
    rawEquipCount: rawEquipCount,
    allyIds: allyIds,
    allyEquips: allyEquips,
    complete: complete,
    stale: stale,
    roomId: match && match.chosenRoomId,
    roomName: match && match.chosenRoomName,
    chosenAt: match && match.chosenAt
  };
}

function scheduleSyncedMultiplayerRoll(chosenAt, fn) {
  var base = (typeof chosenAt === 'number' && chosenAt > 0) ? chosenAt : Date.now();
  var syncAt = base + CHALLENGE_MP_ROLL_SYNC_DELAY_MS;
  var delay = Math.max(0, syncAt - Date.now());
  console.log('[Challenges MP] synced roll starts in', delay, 'ms');
  setTimeout(fn, delay);
}

function buildChallengePlayerMonsters(gameIds) {
  var exp = getChallengePlayerLevelExp();
  var now = Date.now();
  return gameIds.map(function(gameId, index) {
    return {
      id: generateChallengePlayerMonsterId(index),
      gameId: gameId,
      hp: CHALLENGE_PLAYER_GENE_VALUE,
      ad: CHALLENGE_PLAYER_GENE_VALUE,
      ap: CHALLENGE_PLAYER_GENE_VALUE,
      armor: CHALLENGE_PLAYER_GENE_VALUE,
      magicResist: CHALLENGE_PLAYER_GENE_VALUE,
      exp: exp,
      tier: 6,
      shiny: true,
      awaken: true,
      awakened: true,
      isAwakened: true,
      locked: false,
      createdAt: now + index
    };
  });
}

function backupChallengePlayerArsenalIfNeeded() {
  if (challengePlayerArsenalBackup) return;
  try {
    var state = getState();
    var player = state && state.player;
    if (!player || typeof player.getSnapshot !== 'function') return;
    var ctx = player.getSnapshot().context;
    if (!ctx) return;
    challengePlayerArsenalBackup = {
      monsters: JSON.parse(JSON.stringify(Array.isArray(ctx.monsters) ? ctx.monsters : [])),
      equips: JSON.parse(JSON.stringify(Array.isArray(ctx.equips) ? ctx.equips : []))
    };
  } catch (e) {
    console.warn('[Challenges Mod] backupChallengePlayerArsenalIfNeeded:', e);
  }
}

function applyChallengePlayerArsenal(gameIds, equipSpecs, skipBackup, villainSpecs) {
  var payloadCount = Math.max(countRawFirebaseArray(gameIds), countRawFirebaseArray(equipSpecs));
  var arsenalCount = payloadCount > 0
    ? payloadCount
    : getChallengePlayerArsenalCount(villainSpecs);
  var ids = normalizeChallengeAllyGameIds(gameIds, arsenalCount);
  if (ids.length < arsenalCount) {
    ids = pickRandomUniqueChallengePlayerGameIds(arsenalCount);
  }
  var equips = normalizeChallengeAllyEquips(equipSpecs, arsenalCount);
  if (equips.length < arsenalCount) {
    equips = pickRandomChallengePlayerEquips(arsenalCount);
  }
  if (!ids.length) {
    console.warn('[Challenges Mod] applyChallengePlayerArsenal: no creature ids available');
    return false;
  }
  if (!equips.length) {
    console.warn('[Challenges Mod] applyChallengePlayerArsenal: no equipment available');
    return false;
  }
  if (!skipBackup) backupChallengePlayerArsenalIfNeeded();
  var monsters = buildChallengePlayerMonsters(ids);
  var playerEquips = buildChallengePlayerEquips(equips);
  try {
    var state = getState();
    if (!state || !state.player || typeof state.player.send !== 'function') return false;
    state.player.send({
      type: 'setState',
      fn: function(prev) {
        return Object.assign({}, prev, { monsters: monsters, equips: playerEquips });
      }
    });
    console.log('[Challenges Mod] applyChallengePlayerArsenal:', ids.length, 'creatures,', playerEquips.length, 'equips');
    challengeActivePlayerArsenal = { gameIds: ids.slice(), equipSpecs: equips.map(function(e) { return { gameId: e.gameId, stat: e.stat, tier: e.tier }; }) };
    return true;
  } catch (e) {
    console.warn('[Challenges Mod] applyChallengePlayerArsenal:', e);
    return false;
  }
}

function setChallengePendingPlayerArsenal(gameIds, equipSpecs, villainSpecs) {
  backupChallengePlayerArsenalIfNeeded();
  challengePendingPlayerArsenal = {
    gameIds: gameIds,
    equipSpecs: equipSpecs,
    villainSpecs: villainSpecs && villainSpecs.length ? villainSpecs.slice() : null
  };
}

function applyPendingChallengePlayerArsenalAfterNavigation() {
  if (!challengePendingPlayerArsenal) return true;
  var pending = challengePendingPlayerArsenal;
  challengePendingPlayerArsenal = null;
  return applyChallengePlayerArsenal(pending.gameIds, pending.equipSpecs, true, pending.villainSpecs);
}

function clearChallengePlayerArsenalNavigationHook() {
  if (challengePlayerArsenalApplyTimeoutId != null) {
    clearTimeout(challengePlayerArsenalApplyTimeoutId);
    challengePlayerArsenalApplyTimeoutId = null;
  }
}

/** Apply pending player arsenal after room load. */
function scheduleChallengePlayerArsenalAfterNavigation() {
  clearChallengePlayerArsenalNavigationHook();
  if (!challengePendingPlayerArsenal) return;
  function isOnChallengeRoom() {
    if (!challengeRoomId) return true;
    try {
      var state = getState();
      return getBoardRoomId(state.board.getSnapshot()) === challengeRoomId;
    } catch (e) {
      return false;
    }
  }
  challengePlayerArsenalApplyTimeoutId = setTimeout(function() {
    challengePlayerArsenalApplyTimeoutId = null;
    if (!challengePendingPlayerArsenal || !isOnChallengeRoom()) return;
    if (!applyPendingChallengePlayerArsenalAfterNavigation()) {
      console.warn('[Challenges Mod] player arsenal apply failed');
    }
  }, CHALLENGE_PLAYER_ARSENAL_APPLY_DELAY_MS);
}

function restoreChallengePlayerArsenal() {
  clearChallengePlayerArsenalNavigationHook();
  challengePendingPlayerArsenal = null;
  challengeActivePlayerArsenal = null;
  challengeActiveVillainSpecs = null;
  if (!challengePlayerArsenalBackup) return;
  try {
    var backup = challengePlayerArsenalBackup;
    challengePlayerArsenalBackup = null;
    var state = getState();
    if (!state || !state.player || typeof state.player.send !== 'function') return;
    state.player.send({
      type: 'setState',
      fn: function(prev) {
        return Object.assign({}, prev, {
          monsters: backup.monsters,
          equips: backup.equips
        });
      }
    });
    console.log('[Challenges Mod] restoreChallengePlayerArsenal');
  } catch (e) {
    console.warn('[Challenges Mod] restoreChallengePlayerArsenal:', e);
  }
}

function getCreatureName(gameId) {
  try {
    const state = getState();
    const monster = state?.utils?.getMonster?.(gameId);
    if (monster?.metadata?.name) return monster.metadata.name;
  } catch (_) {}
  return 'Challenge ' + gameId;
}

function getEquipmentName(gameId) {
  try {
    var state = getState();
    var item = state?.utils?.getEquipment?.(gameId);
    if (item?.metadata?.name) return item.metadata.name;
  } catch (_) {}
  return 'Equipment ' + gameId;
}

function isCreatureAwakenable(gameId) {
  var name = getCreatureName(gameId);
  if (!name) return false;
  var lname = name.toLowerCase();
  if (lname.indexOf('gazer') !== -1) return false;
  var blocked = window.creatureDatabase?.NON_AWAKENABLE_CREATURES || [];
  for (var i = 0; i < blocked.length; i++) {
    if (blocked[i].toLowerCase() === lname) return false;
  }
  return true;
}

function rollCreatureAwakened(gameId) {
  if (!isCreatureAwakenable(gameId)) return false;
  return Math.random() < CHALLENGE_AWAKEN_ROLL_CHANCE;
}

/** One rolled villain creature spec (level, genes, equip, optional awakened). */
function rollRandomCreatureSpec(gameId) {
  return {
    gameId: gameId,
    level: getRandomInt(CHALLENGE_LEVEL_MIN, CHALLENGE_LEVEL_MAX),
    genes: rollRandomGenes(),
    equip: rollRandomEquip(),
    awakened: rollCreatureAwakened(gameId)
  };
}

function getCreatureAwakenDifficultyMultiplier(spec) {
  return (spec && spec.awakened === true) ? CHALLENGE_AWAKEN_DIFFICULTY_MULT : 1;
}

// Per-creature difficulty multipliers (by name, case-insensitive). Default 1 if not listed.
var CREATURE_DIFFICULTY_MULTIPLIERS = {
  'sheep': 0.5,
  'black knight': 3,
  'lavahole': 4,
  'the percht queen': 2,
  'regeneration tank': 3,
  'sweaty cyclops': 1.3,
  'dharalion': 0.1,
  'albino gazer': 0.1,
  'chubby gazer': 0.1,
  'mystic gazer': 0.1,
  'psychic gazer': 0.1,
  'spiky gazer': 0.1,
  'sturdy gazer': 0.1,
  'old giant spider': 2,
  'dead tree': 1.5,
  'monster cauldron': 2,
  'earth crystal': 2,
  'magma crystal': 2,
  'energy crystal': 2
};

// Per-equipment difficulty multipliers (by name, case-insensitive). Default 1 if not listed.
var EQUIPMENT_DIFFICULTY_MULTIPLIERS = {
  'skull helmet': 0.2,
  'amulet of loss': 1.5,
  'amazon armor': 0.8,
  'amazon shield': 0.8,
  'amazon helmet': 0.8,
  'orclops santa': 0.8,
  'with hat': 0.8
};

function getCreatureDifficultyMultiplier(creatureName) {
  if (!creatureName || typeof creatureName !== 'string') return 1;
  var key = creatureName.toLowerCase().trim();
  return CREATURE_DIFFICULTY_MULTIPLIERS[key] !== undefined ? CREATURE_DIFFICULTY_MULTIPLIERS[key] : 1;
}

function getEquipmentDifficultyMultiplier(equipmentName) {
  if (!equipmentName || typeof equipmentName !== 'string') return 1;
  var key = equipmentName.toLowerCase().trim();
  return EQUIPMENT_DIFFICULTY_MULTIPLIERS[key] !== undefined ? EQUIPMENT_DIFFICULTY_MULTIPLIERS[key] : 1;
}

/** Bonus points for a player arsenal creature: base ÷ creature difficulty mult (e.g. Black Knight 500÷3 ≈ 167). */
function getPlayerArsenalCreatureScorePoints(gameId) {
  var mult = getCreatureDifficultyMultiplier(getCreatureName(gameId));
  if (!(mult > 0)) mult = 1;
  return Math.round(CHALLENGE_PLAYER_ARSENAL_ITEM_BASE_POINTS / mult);
}

/** Bonus points for player equipment: base ÷ (name mult × tier). */
function getPlayerArsenalEquipmentScorePoints(equipSpec) {
  if (!equipSpec || equipSpec.gameId == null) return 0;
  var nameMult = getEquipmentDifficultyMultiplier(getEquipmentName(equipSpec.gameId));
  if (!(nameMult > 0)) nameMult = 1;
  var tier = equipSpec.tier != null ? Number(equipSpec.tier) : CHALLENGE_EQUIP_TIER_MIN;
  tier = Math.min(CHALLENGE_EQUIP_TIER_MAX, Math.max(CHALLENGE_EQUIP_TIER_MIN, tier));
  return Math.round(CHALLENGE_PLAYER_ARSENAL_ITEM_BASE_POINTS / (nameMult * tier));
}

function getChallengeAllyBoardPieces() {
  var pieces = [];
  try {
    var state = getState();
    if (!state || !state.board || typeof state.board.getSnapshot !== 'function') return pieces;
    var boardCtx = state.board.getSnapshot().context;
    var boardConfig = boardCtx && boardCtx.boardConfig;
    if (!Array.isArray(boardConfig)) return pieces;
    var playerCtx = state.player && state.player.getSnapshot && state.player.getSnapshot().context;
    var monsters = (playerCtx && Array.isArray(playerCtx.monsters)) ? playerCtx.monsters : [];
    var equips = (playerCtx && Array.isArray(playerCtx.equips)) ? playerCtx.equips : [];
    function isAlly(piece) {
      return piece && (piece.type === 'player' || (piece.type === 'custom' && piece.villain === false));
    }
    for (var i = 0; i < boardConfig.length; i++) {
      var piece = boardConfig[i];
      if (!isAlly(piece)) continue;
      var gameId = null;
      var equipSpec = null;
      if (piece.type === 'custom' && piece.gameId != null) {
        gameId = piece.gameId;
        if (piece.equip && piece.equip.gameId != null) {
          equipSpec = { gameId: piece.equip.gameId, tier: piece.equip.tier, stat: piece.equip.stat };
        }
      } else {
        var monsterId = piece.monsterId != null ? piece.monsterId : piece.databaseId;
        if (monsterId != null) {
          for (var m = 0; m < monsters.length; m++) {
            if (monsters[m].id === monsterId) {
              gameId = monsters[m].gameId;
              break;
            }
          }
        }
        if (piece.equipId != null) {
          for (var e = 0; e < equips.length; e++) {
            if (equips[e].id === piece.equipId) {
              equipSpec = { gameId: equips[e].gameId, tier: equips[e].tier, stat: equips[e].stat };
              break;
            }
          }
        }
      }
      if (gameId != null) pieces.push({ gameId: gameId, equip: equipSpec });
    }
  } catch (err) {
    console.warn('[Challenges Mod] getChallengeAllyBoardPieces:', err);
  }
  return pieces;
}

function getMapMaxCreatureDifficultyMultiplier(villainSpecs) {
  if (!villainSpecs || !villainSpecs.length) return 1;
  var max = 1;
  for (var i = 0; i < villainSpecs.length; i++) {
    var spec = villainSpecs[i];
    if (!spec || spec.gameId == null) continue;
    var mult = getCreatureDifficultyMultiplier(getCreatureName(spec.gameId));
    if (mult > max) max = mult;
  }
  return max;
}

function getChallengeVillainSpecsForScoring(villainSpecs) {
  if (villainSpecs && villainSpecs.length) return villainSpecs;
  if (challengeActiveVillainSpecs && challengeActiveVillainSpecs.length) return challengeActiveVillainSpecs;
  if (rolledChallenge) return rolledChallenge.villains;
  return [];
}

function getChallengePlayerArsenalCount(villainSpecs) {
  var specs = villainSpecs;
  if (!specs || !specs.length) {
    if (challengeActiveVillainSpecs && challengeActiveVillainSpecs.length) specs = challengeActiveVillainSpecs;
    else if (rolledChallenge) specs = rolledChallenge.villains;
  }
  var enemyCount = specs && specs.length ? specs.length : 1;
  return Math.max(1, Math.round(CHALLENGE_PLAYER_ARSENAL_ENEMY_COUNT_FACTOR * enemyCount));
}

function collectPlayerArsenalScorePointsFromSpecs(gameIds, equipSpecs) {
  var points = [];
  var ids = normalizeChallengeAllyGameIds(gameIds);
  var equips = normalizeChallengeAllyEquips(equipSpecs);
  for (var i = 0; i < ids.length; i++) {
    points.push(getPlayerArsenalCreatureScorePoints(ids[i]));
  }
  for (var j = 0; j < equips.length; j++) {
    points.push(getPlayerArsenalEquipmentScorePoints(equips[j]));
  }
  return points;
}

function computeChallengePlayerArsenalBonusFromPoints(points, mapMaxCreatureMult) {
  if (!points || !points.length) return { bonus: 0, average: 0, mapMax: mapMaxCreatureMult || 1 };
  var sum = 0;
  for (var i = 0; i < points.length; i++) sum += points[i];
  var average = sum / points.length;
  var mapMax = mapMaxCreatureMult != null && mapMaxCreatureMult > 0 ? mapMaxCreatureMult : 1;
  return {
    bonus: Math.round(average * mapMax),
    average: average,
    mapMax: mapMax
  };
}

function computeChallengePlayerArsenalBonusFromSpecs(gameIds, equipSpecs, villainSpecs) {
  var points = collectPlayerArsenalScorePointsFromSpecs(gameIds, equipSpecs);
  var mapMax = getMapMaxCreatureDifficultyMultiplier(getChallengeVillainSpecsForScoring(villainSpecs));
  return computeChallengePlayerArsenalBonusFromPoints(points, mapMax);
}

function computeChallengePlayerArsenalBonusFromBoard(villainSpecs) {
  var arsenal = challengeActivePlayerArsenal || challengePendingPlayerArsenal;
  if (arsenal) {
    return computeChallengePlayerArsenalBonusFromSpecs(arsenal.gameIds, arsenal.equipSpecs, villainSpecs);
  }
  var pieces = getChallengeAllyBoardPieces();
  if (!pieces.length) {
    return computeChallengePlayerArsenalBonusFromPoints([], getMapMaxCreatureDifficultyMultiplier(getChallengeVillainSpecsForScoring(villainSpecs)));
  }
  var points = [];
  for (var i = 0; i < pieces.length; i++) {
    points.push(getPlayerArsenalCreatureScorePoints(pieces[i].gameId));
    if (pieces[i].equip) {
      points.push(getPlayerArsenalEquipmentScorePoints(pieces[i].equip));
    }
  }
  var mapMax = getMapMaxCreatureDifficultyMultiplier(getChallengeVillainSpecsForScoring(villainSpecs));
  return computeChallengePlayerArsenalBonusFromPoints(points, mapMax);
}

function getChallengePlayerArsenalScoreItemsFromSpecs(gameIds, equipSpecs) {
  var items = [];
  var ids = normalizeChallengeAllyGameIds(gameIds);
  var equips = normalizeChallengeAllyEquips(equipSpecs);
  for (var i = 0; i < ids.length; i++) {
    items.push({
      type: 'creature',
      name: getCreatureName(ids[i]),
      points: getPlayerArsenalCreatureScorePoints(ids[i])
    });
  }
  for (var j = 0; j < equips.length; j++) {
    items.push({
      type: 'equipment',
      name: getEquipmentName(equips[j].gameId),
      points: getPlayerArsenalEquipmentScorePoints(equips[j]),
      tier: equips[j].tier
    });
  }
  return items;
}

function getChallengePlayerArsenalScoreItemsFromBoard() {
  var pieces = getChallengeAllyBoardPieces();
  var items = [];
  for (var i = 0; i < pieces.length; i++) {
    items.push({
      type: 'creature',
      name: getCreatureName(pieces[i].gameId),
      points: getPlayerArsenalCreatureScorePoints(pieces[i].gameId)
    });
    if (pieces[i].equip) {
      items.push({
        type: 'equipment',
        name: getEquipmentName(pieces[i].equip.gameId),
        points: getPlayerArsenalEquipmentScorePoints(pieces[i].equip),
        tier: pieces[i].equip.tier
      });
    }
  }
  return items;
}

function getChallengePlayerArsenalBonusPoints(villainSpecs) {
  return computeChallengePlayerArsenalBonusFromBoard(villainSpecs).bonus;
}

function formatChallengePlayerArsenalItemScore(points) {
  if (points == null || !Number.isFinite(points)) return '+0';
  return '+' + Math.round(points);
}

function computeChallengeExpectedScore(rawDifficulty, grade, ticks, gameIds, equipSpecs, villainSpecs) {
  ticks = ticks != null ? ticks : 500;
  grade = grade || 'A';
  var bonusResult;
  if (gameIds || equipSpecs) {
    bonusResult = computeChallengePlayerArsenalBonusFromSpecs(gameIds || [], equipSpecs || [], villainSpecs);
  } else {
    bonusResult = computeChallengePlayerArsenalBonusFromBoard(villainSpecs);
  }
  return Math.round(computeChallengeScore(ticks, rawDifficulty, grade, bonusResult.bonus) / 100) * 100;
}

/** Difficulty contribution from a single creature (level + 10*equipTier) * creatureMult * equipmentMult. */
function getCreatureDifficultyContribution(spec) {
  if (!spec) return 0;
  var level = spec.level != null ? spec.level : 0;
  var equipPoints = (spec.equip && spec.equip.tier != null) ? 10 * spec.equip.tier : 0;
  var creatureMult = getCreatureDifficultyMultiplier(getCreatureName(spec.gameId));
  var equipMult = 1;
  if (spec.equip && spec.equip.gameId != null) {
    equipMult = getEquipmentDifficultyMultiplier(getEquipmentName(spec.equip.gameId));
  }
  var awakenMult = getCreatureAwakenDifficultyMultiplier(spec);
  return Math.round((level + equipPoints) * creatureMult * equipMult * awakenMult);
}

// Difficulty = sum over creatures of (level + 10*equipTier) * creatureMult * equipmentMult, rounded.
// Display/score multiplier = getDifficultyMultiplier(difficulty), power curve (see below).
// Allies = round(2.5 * (difficulty/150)^p), min 1, with p = log(5)/log(10) so 150→3, 375→5, 600→6, 1500→13, 2000→15.
var CHALLENGE_ALLIES_BASE_DIFFICULTY = 150;
var CHALLENGE_ALLIES_EXPONENT = Math.log(5) / Math.log(10); // ~0.699
function computeChallengeDifficulty(creatureSpecs) {
  if (!creatureSpecs || !creatureSpecs.length) return { difficulty: 0, alliesAllowed: 0 };
  var difficulty = 0;
  var hasDharalion = false;
  for (var i = 0; i < creatureSpecs.length; i++) {
    var spec = creatureSpecs[i];
    var name = getCreatureName(spec.gameId);
    if (name && (name.toLowerCase().trim() === 'dharalion')) hasDharalion = true;
    var level = spec.level != null ? spec.level : 0;
    var equipPoints = (spec.equip && spec.equip.tier != null) ? 10 * spec.equip.tier : 0;
    var creatureMult = getCreatureDifficultyMultiplier(name);
    var equipMult = 1;
    if (spec.equip && spec.equip.gameId != null) {
      equipMult = getEquipmentDifficultyMultiplier(getEquipmentName(spec.equip.gameId));
    }
    var awakenMult = getCreatureAwakenDifficultyMultiplier(spec);
    difficulty += (level + equipPoints) * creatureMult * equipMult * awakenMult;
  }
  difficulty = Math.round(difficulty);
  if (hasDharalion) difficulty = Math.round(difficulty * 0.5);
  var alliesAllowed = Math.max(1, Math.round(2.5 * Math.pow(difficulty / CHALLENGE_ALLIES_BASE_DIFFICULTY, CHALLENGE_ALLIES_EXPONENT)));
  return { difficulty: difficulty, alliesAllowed: alliesAllowed };
}

/** Power-curve exponent for score: lower difficulties grant more score (steep at low end). Smaller = more boost (0.5 = strong, 0.65 = moderate). */
var CHALLENGE_DIFFICULTY_POWER = 0.5;

/** Difficulty multiplier for display and score: 10 × (raw/1000)^power so lower difficulties are boosted (steeper curve at low end). */
function getDifficultyMultiplier(rawDifficulty) {
  var linear = (rawDifficulty || 0) / 100;
  if (linear <= 0) return 0;
  return 10 * Math.pow(linear / 10, CHALLENGE_DIFFICULTY_POWER);
}

/** Color for difficulty multiplier (0–15×+): green (low) → gold → orange → red. */
function getDifficultyColor(mult) {
  if (mult <= 0) return undefined;
  if (mult >= 9) return CHALLENGE_RED;
  if (mult >= 6) return '#ff9f43';
  if (mult >= 3) return CHALLENGE_GOLD;
  return CHALLENGE_GREEN;
}

/** Max grade index (0-based) from max team size: 0 if maxTeamSize <= 1, else maxTeamSize + 1. */
function maxGrade(maxTeamSize) {
  return maxTeamSize <= 1 ? 0 : maxTeamSize + 1;
}

/**
 * Count ally creatures currently on the board from game state (same logic as Custom Battles countAllyCreatures).
 * Used when gameData does not provide creaturesAlive. Returns null if state is unavailable.
 * @returns {number|null} Number of allies on board, or null.
 */
function getCreaturesAliveFromBoardState() {
  try {
    var state = getState();
    if (!state || !state.board || typeof state.board.getSnapshot !== 'function') return null;
    var ctx = state.board.getSnapshot();
    if (!ctx || !ctx.context) return null;
    var boardConfig = ctx.context.boardConfig;
    if (!boardConfig || !Array.isArray(boardConfig)) return null;
    function isAlly(piece) {
      return piece && (piece.type === 'player' || (piece.type === 'custom' && piece.villain === false));
    }
    return boardConfig.filter(isAlly).length;
  } catch (e) {
    console.warn('[Challenges Mod] getCreaturesAliveFromBoardState error:', e);
    return null;
  }
}

/** Grade letters by index (0 = F, 1 = D … 6 = S+). Time is not used; grade is from max team size, current team size, and creatures alive. */
var CHALLENGE_GRADE_LETTERS = ['F', 'D', 'C', 'B', 'A', 'S', 'S+'];

/**
 * Compute challenge grade from max team size, current team size, and creatures alive (no ticks).
 * On defeat (creaturesAlive <= 0) returns 'F'. Otherwise uses survival ratio and maxGrade(maxTeamSize).
 * @param {number} maxTeamSize - Allies allowed (max team size).
 * @param {number} currentTeamSize - Your team size at battle start / max.
 * @param {number} creaturesAlive - Number of your creatures alive after battle.
 * @returns {string} Letter grade F, D, C, B, A, S, or S+.
 */
function computeChallengeGrade(maxTeamSize, currentTeamSize, creaturesAlive) {
  if (creaturesAlive <= 0) {
    console.log('[Challenges Mod] computeChallengeGrade: defeat (creaturesAlive <= 0) -> F');
    return 'F';
  }
  var maxVal = maxGrade(maxTeamSize);
  if (maxVal <= 0) return 'D';
  var denominator = currentTeamSize > 0 ? currentTeamSize : 1;
  var ratio = Math.max(0, Math.min(1, creaturesAlive / denominator));
  var gradeIndex = Math.min(maxVal, Math.floor(ratio * (maxVal + 1)));
  var grade = CHALLENGE_GRADE_LETTERS[Math.min(gradeIndex, CHALLENGE_GRADE_LETTERS.length - 1)];
  console.log('[Challenges Mod] computeChallengeGrade:', { maxTeamSize, currentTeamSize, creaturesAlive, maxVal, ratio, gradeIndex, grade });
  return grade;
}

/** Grade bonus points (S+ = 1500, S = 1250, A = 1000, etc., −250 per rank). Returns 0 for unknown grade. */
function getGradePoints(grade) {
  if (grade == null || typeof grade !== 'string') return 0;
  var key = grade.trim().toLowerCase();
  return CHALLENGE_GRADE_POINTS[key] !== undefined ? CHALLENGE_GRADE_POINTS[key] : 0;
}

/** Score = round((1000 − ticks + gradePoints) × mapMultiplier) + arsenal bonus points. */
function computeChallengeScore(ticks, rawDifficulty, grade, playerArsenalBonus) {
  var mult = getDifficultyMultiplier(rawDifficulty);
  var base = (1000 - (ticks || 0)) + getGradePoints(grade);
  var bonus = playerArsenalBonus != null ? playerArsenalBonus : getChallengePlayerArsenalBonusPoints();
  return Math.round(base * mult) + bonus;
}

/** Compute challenge score from gameData (victory). Used by onVictory and victoryContent. */
function computeVictoryScoreFromGameData(gameData, allyLimit, difficulty) {
  var ticks = (gameData && typeof gameData.ticks === 'number') ? gameData.ticks : 0;
  var currentTeamSize = (gameData && typeof gameData.currentTeamSize === 'number') ? gameData.currentTeamSize : allyLimit;
  var creaturesAlive = (gameData && typeof gameData.creaturesAlive === 'number') ? gameData.creaturesAlive : getCreaturesAliveFromBoardState();
  if (typeof creaturesAlive !== 'number' || creaturesAlive < 0) creaturesAlive = currentTeamSize;
  var grade = computeChallengeGrade(allyLimit, currentTeamSize, creaturesAlive);
  var playerArsenalItems = getChallengePlayerArsenalScoreItemsFromBoard();
  if (!playerArsenalItems.length) {
    var arsenal = challengeActivePlayerArsenal || challengePendingPlayerArsenal;
    if (arsenal) {
      playerArsenalItems = getChallengePlayerArsenalScoreItemsFromSpecs(arsenal.gameIds, arsenal.equipSpecs);
    }
  }
  var bonusDetails = computeChallengePlayerArsenalBonusFromBoard();
  return {
    score: computeChallengeScore(ticks, difficulty, grade, bonusDetails.bonus),
    grade: grade,
    ticks: ticks,
    playerArsenalBonus: bonusDetails.bonus,
    playerArsenalAverage: bonusDetails.average,
    playerArsenalMapMax: bonusDetails.mapMax,
    playerArsenalItems: playerArsenalItems
  };
}

/** Compute multiplayer score from current board state (time-up path). Returns 0 if defeat, else computed score. */
function computeMultiplayerScoreFromBoardState(alliesAllowed, difficulty) {
  var creaturesAlive = getCreaturesAliveFromBoardState();
  if (typeof creaturesAlive !== 'number' || creaturesAlive < 0) creaturesAlive = 0;
  if (creaturesAlive <= 0) return 0;
  var grade = computeChallengeGrade(alliesAllowed, alliesAllowed, creaturesAlive);
  var bonusDetails = computeChallengePlayerArsenalBonusFromBoard();
  return computeChallengeScore(180, difficulty, grade, bonusDetails.bonus); // 3 min = 180 ticks
}

/** Build score breakdown tooltip for a leaderboard row (with newlines for title attribute). Always shows actual numbers. */
function getScoreBreakdownText(row) {
  var mult = row.difficulty != null ? getDifficultyMultiplier(row.difficulty) : 0;
  var multStr = mult > 0 ? window.BestiaryModAPI.i18n.formatNumber(mult, 2) + '×' : '—';
  var arsenalBonus = row.playerArsenalBonus != null ? row.playerArsenalBonus : 0;
  var score = row.score != null ? row.score : 0;
  if (row.ticks != null && row.difficulty != null) {
    var gradePoints = getGradePoints(row.grade);
    var base = (1000 - row.ticks) + gradePoints;
    var mapScore = Math.round(base * mult);
    var lines = [
      challengesText('mods.challenges.breakdown.base', { ticks: row.ticks, grade: gradePoints, base }),
      challengesText('mods.challenges.breakdown.mapScore', { base, mult: multStr.replace('×', ''), score: mapScore })
    ];
    if (row.playerArsenalItems && row.playerArsenalItems.length) {
      for (var i = 0; i < row.playerArsenalItems.length; i++) {
        var item = row.playerArsenalItems[i];
        var itemLabel = item.name || (item.type === 'equipment' ? challengesText('common.equipmentItem') : challengesText('mods.challenges.breakdown.creature'));
        if (item.type === 'equipment' && item.tier != null) itemLabel += ' T' + item.tier;
        var itemPoints = item.points != null ? item.points : 0;
        lines.push(itemLabel + ': ' + formatChallengePlayerArsenalItemScore(itemPoints));
      }
    }
    if (row.playerArsenalAverage != null && row.playerArsenalMapMax != null) {
      lines.push(challengesText('mods.challenges.breakdown.arsenalAverage', { avg: Math.round(row.playerArsenalAverage), max: row.playerArsenalMapMax }));
    }
    if (arsenalBonus > 0) {
      lines.push(challengesText('mods.challenges.breakdown.arsenalBonus', { bonus: arsenalBonus }));
    }
    lines.push(challengesText('mods.challenges.breakdown.score', { map: mapScore, bonus: arsenalBonus, score }));
    if (row.grade) lines.push(challengesText('mods.challenges.breakdown.grade', { grade: row.grade, points: gradePoints }));
    return lines.join('\n');
  }
  if (row.difficulty != null && score > 0 && mult > 0) {
    var baseApprox = Math.round(score / mult);
    return challengesText('mods.challenges.breakdown.approx', { base: baseApprox, mult: multStr, multNum: multStr.replace('×', ''), score });
  }
  return challengesText('mods.challenges.breakdown.scoreOnly', { score });
}

function getRandomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function getRandomEquipmentGameId() {
  var ids = getAllEquipmentGameIds();
  if (!ids.length) return null;
  return ids[Math.floor(Math.random() * ids.length)];
}

function rollRandomGenes() {
  return {
    hp: getRandomInt(CHALLENGE_GENE_MIN, CHALLENGE_GENE_MAX),
    ad: getRandomInt(CHALLENGE_GENE_MIN, CHALLENGE_GENE_MAX),
    ap: getRandomInt(CHALLENGE_GENE_MIN, CHALLENGE_GENE_MAX),
    armor: getRandomInt(CHALLENGE_GENE_MIN, CHALLENGE_GENE_MAX),
    magicResist: getRandomInt(CHALLENGE_GENE_MIN, CHALLENGE_GENE_MAX)
  };
}

function rollRandomEquip() {
  var gameId = getRandomEquipmentGameId();
  if (gameId == null) return null;
  return { gameId: gameId, stat: getChallengeRandomEquipStat(), tier: getChallengeRandomEquipTier() };
}

/** Pick random creature specs for a room (for multiplayer sync: chooser calls this and writes to Firebase). Returns array of { gameId, tileIndex, level, genes, equip }. */
function pickRandomCreatureSpecsForRoom(roomId) {
  var creatureIds = getAllCreatureGameIds();
  if (!creatureIds || !creatureIds.length) return [];
  var walkable = getWalkableTileIndicesForRoom(roomId);
  var walkableCount = (walkable && walkable.length) ? walkable.length : 0;
  var maxAttempts = 50;
  var attempt = 0;
  var specs;
  do {
    attempt++;
    var count = Math.min(CHALLENGE_MAX_VILLAINS, Math.max(1, Math.floor(Math.random() * CHALLENGE_MAX_VILLAINS) + 1));
    var gameIds = [];
    for (var g = 0; g < count; g++) {
      gameIds.push(creatureIds[Math.floor(Math.random() * creatureIds.length)]);
    }
    specs = gameIds.map(function(gameId) {
      return rollRandomCreatureSpec(gameId);
    });
    var diff = computeChallengeDifficulty(specs);
    if (walkableCount <= 0) break;
    var villainsToPlace = Math.min(specs.length, walkableCount);
    if (villainsToPlace + diff.alliesAllowed <= walkableCount) break;
  } while (attempt < maxAttempts);
  if (!specs || !specs.length) return [];
  var tiles;
  if (walkable && walkable.length > 0) {
    var n = Math.min(specs.length, walkable.length);
    tiles = pickRandomFromArray(walkable, n);
    specs = specs.slice(0, n);
  } else {
    tiles = pickRandomTiles(specs.length, CHALLENGE_TILE_INDEX_MAX);
  }
  for (var i = 0; i < specs.length; i++) {
    specs[i].tileIndex = tiles[i];
  }
  return specs;
}

/**
 * @param {string} roomId
 * @param {Array} villainSpecs
 * @param {number|null} allyLimit
 * @param {{ mapName?: string, difficulty?: number }} opts - optional; if provided, onVictory will save run to Firebase leaderboard
 */
function buildChallengeConfig(roomId, villainSpecs, allyLimit, opts) {
  var mapName = (opts && opts.mapName) ? opts.mapName : '';
  var difficulty = (opts && typeof opts.difficulty === 'number') ? opts.difficulty : 0;
  challengeActiveVillainSpecs = villainSpecs && villainSpecs.length ? villainSpecs.slice() : null;

  const villains = villainSpecs.map(function(spec) {
    const nickname = getCreatureName(spec.gameId);
    const level = spec.level != null ? spec.level : 50;
    const genes = spec.genes && typeof spec.genes === 'object' ? spec.genes : { hp: 1, ad: 1, ap: 1, armor: 1, magicResist: 1 };
    const tier = (spec.equip && spec.equip.tier != null) ? spec.equip.tier : 4;
    const villain = {
      nickname: nickname,
      keyPrefix: 'challenge-tile-' + spec.tileIndex + '-',
      tileIndex: spec.tileIndex,
      gameId: spec.gameId,
      level: level,
      tier: tier,
      direction: 'south',
      genes: genes
    };
    if (spec.equip && spec.equip.gameId != null) {
      villain.equip = { gameId: spec.equip.gameId, tier: spec.equip.tier, stat: spec.equip.stat };
    }
    if (spec.awakened === true) {
      villain.awaken = true;
      villain.awakened = true;
      villain.isAwakened = true;
      villain.starTier = CHALLENGE_AWAKEN_STAR_TIER;
    }
    return villain;
  });
  var config = {
    name: challengesText('mods.challenges.modName'),
    roomId: roomId,
    villains: villains,
    floor: 0,
    preventVillainMovement: true,
    victoryDefeat: {
      onVictory: function(gameData) {
        console.log('[Challenges Mod] onVictory gameData:', gameData);
        var result = computeVictoryScoreFromGameData(gameData, allyLimit, difficulty);
        var score = result.score;
        var ticks = result.ticks;
        var grade = result.grade;
        console.log('[Challenges Mod] grade (onVictory):', { maxTeamSize: allyLimit, grade });
        // Multiplayer: submit victory score; live toast stays until match over (poll handles result)
        if (challengeMultiplayerContext && challengeMultiplayerContext.matchId && challengeMultiplayerContext.myKey) {
          if (challengeMultiplayerTimerId != null) {
            clearTimeout(challengeMultiplayerTimerId);
            challengeMultiplayerTimerId = null;
          }
          onMultiplayerTimeLimitReached(score);
        }
        var name = getCurrentPlayerName();
        var villainConfig = {
          roomId: roomId,
          roomName: mapName,
          villains: villainSpecs.map(function(s) {
            return {
              tileIndex: s.tileIndex,
              gameId: s.gameId,
              level: s.level,
              genes: s.genes,
              equip: s.equip || null,
              awakened: s.awakened === true
            };
          })
        };
        if (!challengeMultiplayerContext || !challengeMultiplayerContext.matchId) {
          var configString = JSON.stringify(villainConfig);
          saveChallengeRunToLeaderboard({
            name: name,
            mapName: mapName,
            difficulty: difficulty,
            score: score,
            replay: configString,
            ticks: ticks,
            grade: grade,
            playerArsenalBonus: result.playerArsenalBonus,
            playerArsenalAverage: result.playerArsenalAverage,
            playerArsenalMapMax: result.playerArsenalMapMax,
            playerArsenalItems: result.playerArsenalItems
          });
        }
      },
      victoryContent: function(gameData) {
        console.log('[Challenges Mod] victoryContent gameData:', gameData);
        var result = computeVictoryScoreFromGameData(gameData, allyLimit, difficulty);
        var score = result.score;
        var ticks = result.ticks;
        var grade = result.grade;
        var wrap = document.createElement('div');
        wrap.className = window.BAPanelStyle.classes.inset + ' pixel-font-14';
        wrap.style.cssText = 'padding: 10px 14px; text-align: left;';
        var victoryT = challengesText;
        var titleEl = document.createElement('h2');
        titleEl.textContent = victoryT('mods.challenges.victory');
        titleEl.className = 'pixel-font-16';
        titleEl.style.cssText = 'color: ' + CHALLENGE_GREEN + '; margin: 0 0 8px 0; font-weight: 400; text-align: center;';
        wrap.appendChild(titleEl);
        function row(label, value) {
          var p = document.createElement('p');
          p.style.margin = '4px 0';
          p.textContent = label + ': ' + value;
          return p;
        }
        wrap.appendChild(row(challengesText('common.map'), mapName || '—'));
        wrap.appendChild(row(challengesText('mods.challenges.difficultyLabel').replace(/:\s*$/, ''), window.BestiaryModAPI.i18n.formatNumber(getDifficultyMultiplier(difficulty), 2) + '×'));
        if (result.playerArsenalItems && result.playerArsenalItems.length) {
          result.playerArsenalItems.forEach(function(item) {
            var itemLabel = item.name || (item.type === 'equipment' ? challengesText('common.equipmentItem') : challengesText('mods.challenges.breakdown.creature'));
            if (item.type === 'equipment' && item.tier != null) itemLabel += ' T' + item.tier;
            wrap.appendChild(row(itemLabel, formatChallengePlayerArsenalItemScore(item.points)));
          });
        }
        if (result.playerArsenalBonus > 0) {
          var bonusDetail = '+' + result.playerArsenalBonus;
          if (result.playerArsenalAverage != null && result.playerArsenalMapMax != null) {
            bonusDetail += ' (avg ' + Math.round(result.playerArsenalAverage) + ' × ' + result.playerArsenalMapMax + '×)';
          }
          wrap.appendChild(row(challengesText('mods.challenges.helpPanel.arsenalBonusTitle'), bonusDetail));
        }
        wrap.appendChild(row(challengesText('mods.challenges.arsenalItemScoreLabel'), String(score)));
        wrap.appendChild(row(challengesText('common.ticks'), String(ticks)));
        wrap.appendChild(row(challengesText('mods.challenges.labels.grade'), (grade && String(grade).trim()) ? String(grade) + ' (+' + getGradePoints(grade) + ')' : '—'));
        var mpCtx = challengeMultiplayerContext;
        if (mpCtx && mpCtx.matchId && mpCtx.myKey) {
          var oppName = (mpCtx.opponentName && String(mpCtx.opponentName).trim())
            || challengesText('mods.challenges.opponentFallback');
          var oppP = document.createElement('p');
          oppP.style.margin = '4px 0';
          oppP.appendChild(buildChallengeTemplateWithProfileName(challengesText('mods.challenges.multiplayer.victoryOpponent'), oppName));
          wrap.appendChild(oppP);
          var waitP = document.createElement('p');
          waitP.style.cssText = 'margin: 10px 0 0 0; color: #a9b0bc; text-align: center;';
          waitP.appendChild(buildChallengeTemplateWithProfileName(challengesText('mods.challenges.multiplayer.victoryWaitingForOpponent'), oppName));
          wrap.appendChild(waitP);
          return wrap;
        }
        var rankP = document.createElement('p');
        rankP.style.margin = '4px 0';
        rankP.textContent = victoryT('mods.challenges.rankLabel') + ' …';
        wrap.appendChild(rankP);
        loadChallengeLeaderboard().then(function(entries) {
          var better = entries.filter(function(e) { return e.score > score; }).length;
          var rank = better + 1;
          rankP.textContent = victoryT('mods.challenges.rankLabel') + ' ' + rank;
        }).catch(function() {
          rankP.textContent = victoryT('mods.challenges.rankLabel') + ' —';
        });
        return wrap;
      },
      onDefeat: function() {
        // Defeat: grade F, 0 rank points — do not save to leaderboard (score 0 does not count to personal/global).
        // In multiplayer, submit score 0 now (loser always gets 0); live toast stays until match over.
        if (challengeMultiplayerContext && challengeMultiplayerContext.matchId && challengeMultiplayerContext.myKey) {
          if (challengeMultiplayerTimerId != null) {
            clearTimeout(challengeMultiplayerTimerId);
            challengeMultiplayerTimerId = null;
          }
          onMultiplayerTimeLimitReached(0);
        }
      },
      onClose: function() {
        resetChallengeBoardAfterBattleClose();
      }
    }
  };
  if (allyLimit != null && typeof allyLimit === 'number' && allyLimit >= 0) {
    config.allyLimit = allyLimit;
  }
  return config;
}

function showChallengeToast(message) {
  var text = message ? String(message).replace(/</g, '&lt;') : '';
  try {
    var api = (typeof context !== 'undefined' && context && context.api) ? context.api : (typeof window !== 'undefined' && window.BestiaryModAPI) ? window.BestiaryModAPI : null;
    if (openModal(api, {
      title: challengesText('mods.challenges.modName'),
      content: '<p>' + text + '</p>',
      buttons: [{ text: 'OK', primary: true }]
    })) {
      return;
    }
  } catch (e) {
    console.warn('[Challenges Mod] showChallengeToast:', e);
  }
  if (typeof alert === 'function') {
    alert(challengesText('mods.challenges.modName') + ': ' + (message || 'Unknown'));
  }
}

// Unified toast: one container, transient (duration) or persistent (message + optional Accept/Close).
var CHALLENGE_TOAST_DURATION = 5000;
var challengesPersistentToastHandle = null;

/**
 * Show a toast. Options: duration (transient, ms — e.g. CHALLENGE_QUEUE_WATCH_TOAST_MS = 10s); or persistent with showAccept?, acceptLabel?, onClose?.
 * Transient toasts auto-remove after `duration` milliseconds via setTimeout.
 * Returns a handle for persistent toasts: { updateMessage, setAcceptVisible?, remove }.
 */
function showChallengesToast(message, options) {
  options = options || {};
  try {
    var isTransient = typeof options.duration === 'number' && options.duration > 0;
    var useJoinLink = options.withJoinLink === true;
    if (!isTransient) removeChallengesPersistentToast();

    // Rich content (message + optional Join link / Accept / Cancel / Leave buttons) rendered inside the shared toast
    var content = document.createElement('div');
    content.style.cssText = 'display: flex; align-items: center; gap: 8px;';
    var messageDiv = document.createElement('div');
    messageDiv.className = 'text-left';
    messageDiv.style.flex = '1 1 auto';
    function applyToastMessageContent(next) {
      messageDiv.textContent = '';
      if (options.messageColor && typeof options.messageColor === 'string') messageDiv.style.color = options.messageColor;
      if (isChallengeDomNode(next)) {
        messageDiv.appendChild(next);
        return;
      }
      var text = (next != null && next !== '') ? String(next) : '';
      messageDiv.style.whiteSpace = text.indexOf('\n') !== -1 ? 'pre-line' : '';
      messageDiv.textContent = text;
    }
    if (useJoinLink) {
      messageDiv.style.display = 'inline-flex';
      messageDiv.style.flexWrap = 'wrap';
      messageDiv.style.alignItems = 'baseline';
      messageDiv.style.gap = '0.35em';
      messageDiv.style.rowGap = '0.25em';
      var lead = document.createElement('span');
      lead.textContent = challengesText('mods.challenges.multiplayer.queueWatchInviteLead');
      var joinLinkBtn = document.createElement('button');
      joinLinkBtn.type = 'button';
      joinLinkBtn.setAttribute('data-challenges-queue-watch-join', '1');
      joinLinkBtn.setAttribute('aria-label', challengesText('mods.challenges.aria.joinQueue'));
      joinLinkBtn.textContent = challengesText('common.join');
      joinLinkBtn.style.cssText = 'flex-shrink: 0; padding: 0 0.2em; margin: 0; font-size: inherit; line-height: inherit; color: ' + CHALLENGE_GOLD + '; text-decoration: underline; background: transparent; border: none; cursor: pointer; pointer-events: auto; font-family: inherit; letter-spacing: 0.06em;';
      joinLinkBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        openChallengesModalMultiplayerAndJoinQueue();
      });
      var tail = document.createElement('span');
      tail.textContent = challengesText('mods.challenges.multiplayer.queueWatchInviteTail');
      messageDiv.appendChild(lead);
      messageDiv.appendChild(joinLinkBtn);
      messageDiv.appendChild(tail);
    } else {
      applyToastMessageContent(message);
    }
    content.appendChild(messageDiv);

    var acceptToastBtn = null;
    if (options.showAccept === true || options.acceptLabel !== undefined) {
      acceptToastBtn = document.createElement('button');
      acceptToastBtn.type = 'button';
      acceptToastBtn.setAttribute('aria-label', challengesText('mods.challenges.multiplayer.acceptMatch'));
      acceptToastBtn.className = window.BAPanelStyle.classes.buttonPrimary;
      acceptToastBtn.style.flexShrink = '0';
      acceptToastBtn.textContent = typeof options.acceptLabel === 'string' ? options.acceptLabel : 'Accept match';
      acceptToastBtn.style.display = options.showAccept === true ? '' : 'none';
      acceptToastBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        acceptMultiplayerMatch();
      });
      content.appendChild(acceptToastBtn);
    }
    if (options.showCancel === true || typeof options.onCancel === 'function') {
      var cancelToastBtn = document.createElement('button');
      cancelToastBtn.type = 'button';
      cancelToastBtn.setAttribute('aria-label', challengesText('mods.challenges.aria.cancelChallenge'));
      cancelToastBtn.className = window.BAPanelStyle.classes.buttonDanger;
      cancelToastBtn.style.flexShrink = '0';
      cancelToastBtn.textContent = typeof options.cancelLabel === 'string' ? options.cancelLabel : challengesText('common.cancel');
      cancelToastBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        if (typeof options.onCancel === 'function') options.onCancel();
      });
      content.appendChild(cancelToastBtn);
    }
    if (typeof options.onClose === 'function') {
      var closeBtn = window.BAPanelStyle.closeButton({
        title: challengesText('mods.challenges.multiplayer.leaveQueue'),
        onClick: function(e) {
          e.stopPropagation();
          options.onClose();
        }
      });
      closeBtn.style.cssText = 'height: 19px; padding: 0 6px; flex-shrink: 0;';
      content.appendChild(closeBtn);
    }

    var shown = window.BAToast && window.BAToast.show({
      mod: challengesText('mods.challenges.modName'),
      message: content,
      type: options.type,
      duration: isTransient ? options.duration : 0,
      dismissOnClick: isTransient,
      interactive: true
    });
    if (isTransient) return null;

    var handle = {
      updateMessage: function(text) {
        applyToastMessageContent(text);
        if (shown) shown.relayout();
      },
      setAcceptVisible: acceptToastBtn ? function(visible) {
        acceptToastBtn.style.display = visible ? '' : 'none';
        if (shown) shown.relayout();
      } : function() {},
      remove: function() {
        if (shown) shown.remove();
        if (challengesPersistentToastHandle === handle) challengesPersistentToastHandle = null;
      }
    };
    challengesPersistentToastHandle = handle;
    return handle;
  } catch (e) {
    console.warn('[Challenges Mod] showChallengesToast:', e);
    return null;
  }
}

function removeChallengesPersistentToast() {
  if (challengesPersistentToastHandle && challengesPersistentToastHandle.remove) challengesPersistentToastHandle.remove();
  challengesPersistentToastHandle = null;
}

function showChallengeToastNotification(message, duration, type) {
  showChallengesToast(message, { duration: duration || CHALLENGE_TOAST_DURATION, type: type });
}

function copyReplayToClipboard(text, copiedMessage = challengesText('mods.challenges.toast.setupCopied')) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function() {
        showChallengesToast(copiedMessage, { duration: CHALLENGE_TOAST_DURATION });
      }).catch(function() { showChallengesToast(challengesText('mods.challenges.toast.copyFailed'), { duration: CHALLENGE_TOAST_DURATION }); });
    } else {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      if (ta.parentNode) {
        ta.parentNode.removeChild(ta);
      }
      showChallengesToast(copiedMessage, { duration: CHALLENGE_TOAST_DURATION });
    }
  } catch (e) {
    showChallengesToast(challengesText('mods.challenges.toast.copyFailed'), { duration: CHALLENGE_TOAST_DURATION });
  }
}

function cleanupChallengeBattle() {
  clearChallengePlayerArsenalNavigationHook();
  if (challengeBoardUnsubscribe) {
    try { globalThis.BestiaryModAPI.util.unsubscribe(challengeBoardUnsubscribe); } catch (e) {}
    challengeBoardUnsubscribe = null;
  }
  if (challengeBattle) {
    try {
      challengeBattle.cleanup(undefined, showChallengesOverlaysAndButtons);
    } catch (e) {
      console.warn('[Challenges Mod] cleanupChallengeBattle cleanup:', e);
    }
    challengeBattle = null;
  }
  challengeRoomId = null;
  challengeSetupDone = false;
  challengeActiveVillainSpecs = null;
  // In multiplayer, keep context/timer/toast until match result; still restore board UI on modal close.
  if (!challengeMultiplayerContext) {
    stopSoloChallengeToast();
    stopMultiplayerChallengeToast();
    challengeMultiplayerContext = null;
  }
}

/** After victory/defeat modal OK: tear down custom battle, exit sandbox, reload room villains. */
function resetChallengeBoardAfterBattleClose() {
  var roomId = challengeRoomId;
  cleanupChallengeBattle();
  restoreChallengePlayerArsenal();
  setTimeout(function() {
    triggerChallengeStopButton();
    if (!roomId) return;
    try {
      var state = getState();
      if (state && state.board && typeof state.board.send === 'function') {
        state.board.send({ type: 'selectRoomById', roomId: roomId });
      }
    } catch (e) {
      console.warn('[Challenges Mod] resetChallengeBoardAfterBattleClose:', e);
    }
  }, 150);
}

/** Find and click the game Stop button to end the sandbox run (e.g. after closing victory/defeat modal). */
function triggerChallengeStopButton() {
  try {
    var selectors = [
      'button.frame-1-red.surface-red[data-state="closed"]',
      'button.frame-1-red[data-state="closed"]',
      'button.surface-red[data-state="closed"]',
      'button[aria-label="Stop"]'
    ];
    var stopButton = null;
    for (var i = 0; i < selectors.length; i++) {
      stopButton = document.querySelector(selectors[i]);
      if (stopButton && ['Stop', 'Parar'].indexOf(stopButton.textContent.trim()) !== -1) break;
    }
    if (!stopButton) {
      var redBtns = document.querySelectorAll('button.frame-1-red, button.surface-red');
      for (var j = 0; j < redBtns.length; j++) {
        if (['Stop', 'Parar'].indexOf(redBtns[j].textContent.trim()) !== -1 && redBtns[j].getAttribute('data-state') === 'closed') {
          stopButton = redBtns[j];
          break;
        }
      }
    }
    if (stopButton && !stopButton.disabled) {
      stopButton.click();
    }
  } catch (e) {
    console.warn('[Challenges Mod] triggerChallengeStopButton:', e);
  }
}

// UI hiding for challenge (same pattern as Quests.js Spider Lair / Old Widow: hideQuestOverlays, hideHeroEditorButton, set sandbox)
function setSandboxAndHideChallengeUI() {
  try {
    var state = getState();
    if (state && state.board && typeof state.board.send === 'function') {
      state.board.send({ type: 'setPlayMode', mode: 'sandbox' });
    }
    var modeButtons = document.querySelectorAll('button img[alt="Sandbox"], button img[alt="Manual"], button img[alt="Autoplay"]');
    modeButtons.forEach(function(btnImg) {
      var btn = btnImg.closest('button');
      if (btn) btn.style.display = 'none';
    });
  } catch (e) {
    console.warn('[Challenges Mod] setSandboxAndHideChallengeUI:', e);
  }
}

function hideChallengesOverlaysAndButtons() {
  try {
    // Room info overlay (Monsters / map name) is owned by custom-battles.js during CustomBattles.
    var floorContainers = document.querySelectorAll('.absolute.right-0.z-3');
    floorContainers.forEach(function(container) {
      var hasFloor = container.querySelector('img[alt="Floor"]') || container.querySelector('input[type="range"]') || container.querySelector('[data-floor]');
      if (hasFloor) container.style.display = 'none';
    });
    if (typeof window.heroEditor !== 'undefined' && typeof window.heroEditor.hideButton === 'function') {
      window.heroEditor.hideButton();
    } else {
      var heroBtn = document.getElementById('hero-editor-button');
      if (heroBtn) heroBtn.style.display = 'none';
    }
    if (typeof window.teamCopier !== 'undefined' && typeof window.teamCopier.hideButton === 'function') {
      window.teamCopier.hideButton();
    } else {
      var teamBtn = document.getElementById('team-copier-button');
      if (teamBtn) teamBtn.style.display = 'none';
    }
  } catch (e) {
    console.warn('[Challenges Mod] hideChallengesOverlaysAndButtons:', e);
  }
}

function showChallengesOverlaysAndButtons() {
  try {
    // Room info overlay restore is owned by custom-battles.js.
    var modeButtons = document.querySelectorAll('button img[alt="Sandbox"], button img[alt="Manual"], button img[alt="Autoplay"]');
    modeButtons.forEach(function(btnImg) {
      var btn = btnImg.closest('button');
      if (btn) btn.style.display = '';
    });
    var floorContainers = document.querySelectorAll('.absolute.right-0.z-3');
    floorContainers.forEach(function(container) {
      container.style.display = '';
    });
    if (typeof window.heroEditor !== 'undefined' && typeof window.heroEditor.showButton === 'function') {
      window.heroEditor.showButton();
    } else {
      var heroBtn = document.getElementById('hero-editor-button');
      if (heroBtn) heroBtn.style.display = '';
    }
    if (typeof window.teamCopier !== 'undefined' && typeof window.teamCopier.showButton === 'function') {
      window.teamCopier.showButton();
    } else {
      var teamBtn = document.getElementById('team-copier-button');
      if (teamBtn) teamBtn.style.display = '';
    }
  } catch (e) {
    console.warn('[Challenges Mod] showChallengesOverlaysAndButtons:', e);
  }
}

function waitForCustomBattles() {
  if (window.CustomBattles) return Promise.resolve(window.CustomBattles);
  return new Promise(function(resolve) {
    let retries = 0;
    const interval = setInterval(function() {
      retries++;
      if (window.CustomBattles) {
        clearInterval(interval);
        resolve(window.CustomBattles);
      } else if (retries >= CHALLENGE_CUSTOMBATTLES_MAX_RETRIES) {
        clearInterval(interval);
        resolve(null);
      }
    }, CHALLENGE_CUSTOMBATTLES_WAIT_MS);
  });
}

function closeChallengesModalIfOpen() {
  if (activeChallengesModal) activeChallengesModal();
}

function getBoardRoomId(snapshot) {
  var map = snapshot.context.selectedMap;
  return map && ((map.selectedRoom && map.selectedRoom.id) || map.roomId);
}

/** The player went to another map: give the board and the arsenal back. */
function onChallengeRoomLeft() {
  var battle = challengeBattle;
  challengeBattle = null;
  challengeRoomId = null;
  challengeSetupDone = false;
  if (challengeMultiplayerContext) {
    stopMultiplayerChallengeToast();
    challengeMultiplayerContext = null;
  } else {
    stopSoloChallengeToast();
  }
  restoreChallengePlayerArsenal();
  try {
    battle.cleanup(undefined, showChallengesOverlaysAndButtons);
  } catch (e) {
    console.warn('[Challenges Mod] cleanup on map change:', e);
  }
}

function onChallengeBoardChanged(snapshot) {
  if (!challengeBattle || !challengeRoomId) return;
  if (getBoardRoomId(snapshot) !== challengeRoomId) {
    onChallengeRoomLeft();
    return;
  }
  if (challengeSetupDone) return;
  challengeSetupDone = true;
  setTimeout(function() {
    if (!challengeBattle || !challengeRoomId) return;
    try {
      challengeBattle.removeOriginalVillains();
      // Lets CustomBattles put the villains back when Auto-setup rebuilds the board from the room file
      challengeBattle.markCustomVillainPlacementReady(true);
    } catch (e) {
      console.warn('[Challenges Mod] removeOriginalVillains:', e);
    }
  }, 350);
}

/**
 * Closes the window, goes to the map and starts the battle. Used for a Solo roll, a PvPvE roll and a saved setup.
 * @param {{ roomId: string, roomName: string, villains: Array, allyGameIds?: Array<number>, allyEquips?: Array<{gameId:number, stat:string, tier:number}> }} config
 */
function startChallengeWithVillainConfig(config) {
  if (!config || !config.roomId || !Array.isArray(config.villains) || !config.villains.length) {
    showChallengeToastNotification(challengesText('mods.challenges.toast.invalidSetupConfig'), undefined, 'error');
    return;
  }
  if (window.location.pathname.indexOf('inventory') !== -1) {
    // Continues after the page has loaded, see the end of this file
    sessionStorage.setItem('challengesLoadConfig', JSON.stringify(config));
    window.location.href = '/game';
    return;
  }
  var state = getState();
  if (!state || !state.board) {
    showChallengeToast(challengesText('mods.challenges.toast.gameStateUnavailable'));
    return;
  }
  var roomId = config.roomId;
  var villainSpecs = config.villains;
  console.log('[Challenges Mod] starting challenge', roomId, villainSpecs.length, 'villains');
  if (!challengeBattle) {
    var currentRoomId = getBoardRoomId(state.board.getSnapshot());
    if (currentRoomId && currentRoomId !== roomId) soloChallengeOriginalRoomId = currentRoomId;
  }
  closeChallengesModalIfOpen();
  setSandboxAndHideChallengeUI();
  hideChallengesOverlaysAndButtons();
  setChallengePendingPlayerArsenal(config.allyGameIds, config.allyEquips, villainSpecs);

  var diff = computeChallengeDifficulty(villainSpecs);
  var alliesAllowed = diff.alliesAllowed;
  var walkable = getWalkableTileIndicesForRoom(roomId);
  if (walkable && walkable.length) {
    alliesAllowed = Math.min(alliesAllowed, Math.max(0, walkable.length - villainSpecs.length));
  }
  var battleConfig = buildChallengeConfig(roomId, villainSpecs, alliesAllowed, {
    mapName: config.roomName || roomId,
    difficulty: diff.difficulty
  });

  function fail(messageKey, params) {
    restoreChallengePlayerArsenal();
    showChallengesOverlaysAndButtons();
    showChallengeToast(challengesText(messageKey, params));
  }

  setTimeout(function() {
    waitForCustomBattles().then(function(CustomBattles) {
      if (!CustomBattles) {
        fail('mods.challenges.toast.customBattlesUnavailable');
        return;
      }
      cleanupChallengeBattle();
      challengeActiveVillainSpecs = villainSpecs.slice();
      var battle = CustomBattles.create(battleConfig);
      battle.setup(
        function() { return true; },
        function(toastData) {
          if (toastData && toastData.message) {
            showChallengeToastNotification(toastData.message, toastData.duration || CHALLENGE_TOAST_DURATION);
          }
        }
      );
      challengeBattle = battle;
      challengeRoomId = roomId;
      challengeSetupDone = false;
      challengeBoardUnsubscribe = state.board.subscribe(onChallengeBoardChanged);
      if (!challengeMultiplayerContext) {
        showChallengeToastNotification(challengesText('mods.challenges.toast.loadingSetup'));
        startSoloChallengeLiveToast(alliesAllowed);
      }
      scheduleChallengePlayerArsenalAfterNavigation();
      state.board.send({ type: 'selectRoomById', roomId: roomId });
    }).catch(function(err) {
      console.error('[Challenges Mod] could not start the challenge:', err);
      fail('mods.challenges.toast.errorLoadingSetup', { error: err && err.message ? err.message : challengesText('common.unknownError') });
    });
  }, CHALLENGE_SANDBOX_DELAY_MS);
}

// =======================
// 4. Header Integration
// =======================

let headerObserver = null;
let headerButtonCheckInterval = null;

const CHALLENGES_HEADER_MATCH_CSS = '@keyframes challenges-header-match-colors{0%,100%{color:#ffe066;text-shadow:0 0 10px rgba(255,224,102,.85)}25%{color:#4ade80;text-shadow:0 0 10px rgba(74,222,128,.85)}50%{color:#38bdf8;text-shadow:0 0 10px rgba(56,189,248,.85)}75%{color:#f472b6;text-shadow:0 0 10px rgba(244,114,182,.85)}}header .challenges-header-btn.challenges-header-match-found{animation:challenges-header-match-colors 1.4s ease-in-out infinite;font-weight:700}@keyframes challenges-header-queue-pulse{0%,100%{color:#d4c4a0;text-shadow:none}33%{color:#ffe066;text-shadow:0 0 6px rgba(255,224,102,.5)}66%{color:#c9e4a8;text-shadow:0 0 5px rgba(168,212,120,.4)}}header .challenges-header-btn.challenges-header-queue-waiting{animation:challenges-header-queue-pulse 2.8s ease-in-out infinite}';

function injectChallengesHeaderStyles() {
  if (typeof document === 'undefined') return;
  var styleEl = document.getElementById('challenges-header-css');
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'challenges-header-css';
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = CHALLENGES_HEADER_MATCH_CSS;
}

/** Pulse the top-nav Challenges button when a multiplayer match awaits acceptance or others are in queue. */
function updateChallengesNavHeaderMatchAlert() {
  var btn = document.querySelector('.challenges-header-btn');
  if (!btn) return;
  var p = multiplayerState;
  var matchPending = !!(p.matchedOpponent && p.matchId && !p.bothAccepted);
  if (matchPending) {
    btn.classList.add('challenges-header-match-found');
    btn.classList.remove('challenges-header-queue-waiting');
    var opponent = String(p.matchedOpponent || '').trim() || challengesText('mods.challenges.opponentFallback');
    btn.title = challengesText('mods.challenges.multiplayer.matchedWith', { name: opponent });
  } else if (challengesNavOthersInQueue && !p.inQueue) {
    btn.classList.remove('challenges-header-match-found');
    btn.classList.add('challenges-header-queue-waiting');
    btn.title = challengesText('mods.challenges.multiplayer.queueWatchInviteLead');
  } else {
    btn.classList.remove('challenges-header-match-found');
    btn.classList.remove('challenges-header-queue-waiting');
    btn.title = '';
  }
}

/** True when nav pulse indicates multiplayer queue activity (others waiting or match pending). */
function shouldOpenChallengesOnMultiplayerTab() {
  var p = multiplayerState;
  var matchPending = !!(p.matchedOpponent && p.matchId && !p.bothAccepted);
  return matchPending || (challengesNavOthersInQueue && !p.inQueue);
}

function openChallengesModalFromHeader() {
  var openMultiplayer = shouldOpenChallengesOnMultiplayerTab();
  if (challengesWindow) {
    if (openMultiplayer) challengesWindow.setTab(MULTIPLAYER_TAB_INDEX);
    return;
  }
  openChallengesModal(openMultiplayer ? MULTIPLAYER_TAB_INDEX : SOLO_TAB_INDEX);
}

function addChallengesHeaderButton() {
  var existingBtn = document.querySelector('.challenges-header-btn');
  if (existingBtn) {
    var existingLi = existingBtn.closest('li');
    if (existingLi) existingLi.style.display = '';
    // Write only on change: rewriting textContent is a childList mutation that
    // re-triggers headerObserver (and every other body observer) in a loop.
    var title = challengesText('mods.challenges.modName');
    if (existingBtn.textContent !== title) existingBtn.textContent = title;
    updateChallengesNavHeaderMatchAlert();
    existingBtn.onclick = function(e) {
      e.preventDefault();
      e.stopPropagation();
      try {
        openChallengesModalFromHeader();
      } catch (err) {
        console.error('[Challenges Mod] Error opening modal from header:', err);
      }
    };
    return true;
  }

  var headerUl = document.querySelector('header ul.pixel-font-16.flex.items-center');
  if (!headerUl) return false;

  var li = document.createElement('li');
  li.className = 'hover:text-whiteExp';
  var btn = document.createElement('button');
  btn.textContent = challengesText('mods.challenges.modName');
  btn.className = 'challenges-header-btn';
  btn.addEventListener('click', function(e) {
    e.preventDefault();
    e.stopPropagation();
    try {
      openChallengesModalFromHeader();
    } catch (err) {
      console.error('[Challenges Mod] Error opening modal from header:', err);
    }
  });
  li.appendChild(btn);

  // Always append at the end of the nav <ul>. Never splice between the game's
  // own <li>s: the header is React-rendered, and a foreign node mid-list can
  // desync React's insert anchors on its next commit -> "Node.insertBefore"
  // client-side crash. See .claude/CLAUDE.md.
  headerUl.appendChild(li);

  updateChallengesNavHeaderMatchAlert();
  return true;
}

function observeHeader() {
  if (headerObserver) {
    try { headerObserver.disconnect(); } catch (e) {}
    headerObserver = null;
  }
  if (headerButtonCheckInterval) {
    clearInterval(headerButtonCheckInterval);
    headerButtonCheckInterval = null;
  }

  headerButtonCheckInterval = setInterval(function() {
    addChallengesHeaderButton();
  }, HEADER_BUTTON_CHECK_INTERVAL);

  // No throttle: addChallengesHeaderButton() returns early once the button exists, and a
  // throttled/debounced add made the header button appear late after a header re-render.
  headerObserver = new MutationObserver(function() {
    addChallengesHeaderButton();
  });

  headerObserver.observe(document.body, {
    childList: true,
    subtree: true, ignoreBoardChurn: true,
    attributes: false,
    characterData: false
  });

  injectChallengesHeaderStyles();
  addChallengesHeaderButton();
}

// =======================
// 4b. Guest speedrun: played on a new guest account in a private window, where only content/speedrun.js runs
// =======================

const SPEEDRUN_TOP = 10;
/** Same as in the Firebase rule for `challenges/speedrun`. */
const SPEEDRUN_SAVE_SLACK_MS = 30 * 1000;
/** The category chosen in the Speedrun tab, from window.BASpeedrun (content/ba-shared.js). */
let speedrunCategory = window.BASpeedrun.categories[0];

/**
 * { runs, ownBest } of a category: the best run of each player, best first, and the best run of `ownName` (null when there is none).
 * Rejects when Firebase cannot be read.
 */
async function loadSpeedrunLeaderboard(category, ownName) {
  const url = CHALLENGE_FIREBASE_CONFIG.firebaseUrl + '/challenges/speedrun/' + category.id + '.json' + window.BASpeedrun.query(category);
  const response = await fetch(url);
  if (!response.ok) throw new Error('GET ' + response.status);
  const runs = Object.values(await response.json() || {})
    .filter((run) => run && run.name && run.time > 0)
    .sort(window.BASpeedrun.compare(category));
  const names = new Set();
  const verified = [];
  const unknown = [];
  for (let i = 0; i < runs.length && verified.length < SPEEDRUN_TOP; i += SPEEDRUN_TOP) {
    const group = runs.slice(i, i + SPEEDRUN_TOP);
    const checks = await Promise.all(group.map((run) => checkSpeedrun(run, category)));
    group.forEach((run, index) => {
      if (checks[index] === 'verified' && !names.has(run.name)) {
        names.add(run.name);
        verified.push(run);
      } else if (checks[index] === 'unknown') {
        unknown.push({ ...run, unverified: true });
      }
    });
  }
  const top = verified
    .concat(unknown.filter((run) => !names.has(run.name) && names.add(run.name)))
    .slice(0, SPEEDRUN_TOP);
  let ownBest = top.find((run) => run.name === ownName) || null;
  for (const run of ownBest ? [] : runs.filter((run) => run.name === ownName)) {
    if (await checkSpeedrun(run, category) === 'fake') continue;
    ownBest = run;
    break;
  }
  return { runs: top, ownBest };
}

/**
 * Compares a saved run with the guest's public profile, which comes from the game's server and not from the player:
 * 'verified', 'fake' (not shown) or 'unknown' when the game no longer has the guest or does not answer.
 */
async function checkSpeedrun(run, category) {
  // savedAt is Firebase's clock, createdAt the game's: a shortened time does not fit between them
  const age = run.savedAt - run.createdAt;
  if (!((category.limitMs || run.time) >= age - SPEEDRUN_SAVE_SLACK_MS)) return 'fake';
  try {
    const input = encodeURIComponent(JSON.stringify({ 0: { json: run.guest } }));
    const response = await fetch('/api/trpc/serverSide.profilePageData?batch=1&input=' + input);
    if (!response.ok) return 'unknown';
    const profile = (await response.json())[0]?.result?.data?.json;
    if (!profile) return 'unknown';
    const maps = Object.keys(category.maps);
    const wonAll = (category.limitMs ? maps.slice(0, run.maps) : maps).every((id) => profile.rooms?.[id]?.count > 0);
    return +new Date(profile.createdAt) === run.createdAt && wonAll ? 'verified' : 'fake';
  } catch (error) {
    console.warn('[Challenges Mod][Speedrun] Could not check a run:', error);
    return 'unknown';
  }
}

/** mm:ss:cc, as on the speedrun timer. */
function formatSpeedrunTime(ms) {
  const total = Math.floor(ms / 10);
  const pad = (n) => String(n).padStart(2, '0');
  return pad(Math.floor(total / 6000)) + ':' + pad(Math.floor(total / 100) % 60) + ':' + pad(total % 100);
}

/** Speedrun tab: the categories, how it works, the player's best run with its splits, and the top 10. The footer button opens the private window, or copies its link where the browser cannot open one (phones). */
function fillSpeedrunTab(panel, refreshFooter) {
  const t = challengesText;
  const categories = createChallengesFramedBox(t('mods.challenges.speedrun.category'), { fit: true });
  const info = createChallengesFramedBox(t('mods.challenges.speedrun.howItWorks'));
  const best = createChallengesFramedBox(t('mods.challenges.speedrun.personalBest'), { fit: true });
  const route = createChallengesFramedBox(t('mods.challenges.speedrun.bestRun'));
  const top = createChallengesFramedBox(t('mods.challenges.globalTop10'));
  panel.append(
    createChallengesColumn('left', [categories.box, info.box, best.box]),
    createChallengesColumn('', [route.box]),
    createChallengesColumn('right', [top.box])
  );

  const message = createChallengesElement('p', 'challenges-gold');
  message.style.whiteSpace = 'pre-line';
  const steps = createChallengesElement('ol', 'challenges-steps');
  info.body.append(
    message, steps,
    createChallengesElement('p', 'challenges-muted', t('mods.challenges.speedrun.noMods')),
    createChallengesElement('p', 'challenges-muted', t('mods.challenges.speedrun.again')),
    createChallengesElement('p', 'challenges-good', t('mods.challenges.speedrun.safe'))
  );
  const bestTime = createChallengesElement('p', 'challenges-clock challenges-gold');
  const bestRank = createChallengesElement('p', 'challenges-muted text-center');
  best.body.append(bestTime, bestRank);
  let opening = false;
  /** Set once the browser turned out not to open private windows; belongs to the chosen category. */
  let manualUrl = '';

  const categoryButtons = window.BASpeedrun.categories.map((category) => {
    const maps = Object.keys(category.maps);
    const button = createChallengesElement('button', 'challenges-category');
    button.type = 'button';
    button.append(
      createPixelImage(getRoomThumbnailUrl(maps[maps.length - 1])),
      createChallengesElement('span', 'challenges-clip', category.name),
      createChallengesElement('span', 'challenges-muted', category.limitMs ? t('mods.challenges.speedrun.mostMaps') : t('mods.challenges.speedrun.mapCount', { n: maps.length }))
    );
    button.addEventListener('click', () => selectCategory(category));
    return { category, button };
  });
  categories.body.append(...categoryButtons.map(({ button }) => button));
  showCategory();

  function showCategory() {
    const maps = Object.keys(speedrunCategory.maps);
    categoryButtons.forEach(({ category, button }) => button.setAttribute('aria-pressed', String(category === speedrunCategory)));
    steps.replaceChildren(...[
      t('mods.challenges.speedrun.step1'),
      ...(speedrunCategory.limitMs
        ? [t('mods.challenges.speedrun.limitStep2', { n: speedrunCategory.limitMs / 60000 }), t('mods.challenges.speedrun.limitStep3')]
        : [t('mods.challenges.speedrun.step2', { n: maps.length }), t('mods.challenges.speedrun.step3', { map: getRoomName(maps[maps.length - 1]) })])
    ].map((text) => createChallengesElement('li', '', text)));
    top.body.replaceChildren();
    showBest(null, 0);
  }

  function selectCategory(category) {
    if (category === speedrunCategory) return;
    speedrunCategory = category;
    if (manualUrl) {
      manualUrl = '';
      message.textContent = '';
      refreshFooter();
    }
    showCategory();
    load();
  }

  function showBest(run, rank) {
    bestTime.textContent = run ? formatSpeedrunTime(run.time) : '--:--:--';
    bestRank.textContent = run
      ? [rank && '#' + rank, speedrunCategory.limitMs && t('mods.challenges.speedrun.mapCount', { n: run.maps })].filter(Boolean).join(' - ')
      : t('mods.challenges.speedrun.noRunYet');
    let previous = 0;
    const table = createChallengesTable(
      ['', t('common.map'), { text: t('mods.challenges.speedrun.mapTime'), number: true }, { text: t('mods.challenges.speedrun.split'), number: true }],
      Object.keys(speedrunCategory.maps).map((roomId) => {
        const split = run?.splits?.[roomId];
        const cells = [
          createPixelImage(getRoomThumbnailUrl(roomId)),
          getRoomName(roomId) || roomId,
          split ? formatSpeedrunTime(split - previous) : '—',
          split ? formatSpeedrunTime(split) : '—'
        ];
        if (split) previous = split;
        return { cells };
      })
    );
    table.classList.add('challenges-route');
    route.body.replaceChildren(table);
  }

  async function openPrivateWindow() {
    opening = true;
    message.textContent = '';
    refreshFooter();
    try {
      const name = getCurrentPlayerName();
      const { result, url } = await context.api.util.openPrivateGame(name === 'Unknown' ? '' : name, speedrunCategory.id);
      message.textContent = { opened: t('mods.challenges.speedrun.opened'), notAllowed: t('mods.challenges.speedrun.notAllowed'), unsupported: t('mods.challenges.speedrun.unsupported') }[result];
      if (result === 'unsupported') manualUrl = url;
    } catch (error) {
      console.warn('[Challenges Mod][Speedrun] Could not open the private window:', error);
      message.textContent = t('mods.challenges.speedrun.openFailed');
    }
    opening = false;
    refreshFooter();
  }

  async function load() {
    const category = speedrunCategory;
    try {
      if (!top.body.firstChild) showBoxMessage(top.body, t('common.loading'));
      const own = getCurrentPlayerName();
      const { runs, ownBest } = await loadSpeedrunLeaderboard(category, own);
      if (category !== speedrunCategory) return;
      showBest(ownBest, runs.findIndex((run) => run.name === own) + 1);
      if (!runs.length) {
        showBoxMessage(top.body, t('mods.challenges.speedrun.noRunsYet'));
        return;
      }
      top.body.replaceChildren(createChallengesTable(
        ['#', t('common.name'), ...(category.limitMs ? [{ text: t('mods.challenges.speedrun.maps'), number: true }] : []), { text: t('mods.challenges.speedrun.time'), number: true }],
        runs.map((run, index) => ({
          own: run.name === own,
          cells: [index + 1, createTablePlayerLink(run.name), ...(category.limitMs ? [run.maps] : []), formatSpeedrunTime(run.time) + (run.unverified ? ' ' + t('mods.challenges.speedrun.unverified') : '')]
        }))
      ));
    } catch (error) {
      console.warn('[Challenges Mod][Speedrun] Could not load the leaderboard:', error);
      if (category === speedrunCategory) showBoxMessage(top.body, t('mods.challenges.loadingError'));
    }
  }

  return {
    buttons: () => ({
      primary: manualUrl
        ? { label: t('mods.challenges.speedrun.copyLink'), onClick: () => copyReplayToClipboard(manualUrl, t('common.copied')) }
        : { label: t('mods.challenges.speedrun.open'), disabled: opening, onClick: openPrivateWindow }
    }),
    onShow: load
  };
}

// =======================
// 5. Cleanup & Exports
// =======================

function cleanupChallenges() {
  closeChallengesModalIfOpen();
  if (multiplayerResultModal) multiplayerResultModal.close();
  if (challengesOpenContextMenu) challengesOpenContextMenu.closeMenu();
  // Leave the queue, or other players would be matched with someone who cannot answer
  if (multiplayerState.inQueue || multiplayerState.matchId) leaveMultiplayerQueue();
  else resetMultiplayerState();
  multiplayerRoll = null;
  document.getElementById('challenges-css')?.remove();
  if (headerButtonCheckInterval) {
    clearInterval(headerButtonCheckInterval);
    headerButtonCheckInterval = null;
  }
  if (headerObserver) {
    try { headerObserver.disconnect(); } catch (e) {}
    headerObserver = null;
  }

  // Module-level timers/subscriptions that otherwise survive a mod teardown mid-queue
  // or mid-battle (each has a dedicated stop helper that flow logic calls contextually,
  // but nothing calls them on unload).
  try { stopSoloChallengeToast(); } catch (e) {}
  try { stopMultiplayerChallengeToast(); } catch (e) {}
  var activeChallengeRoomId = challengeRoomId;
  try { cleanupChallengeBattle(); } catch (e) {}
  // Reload the room before the player's own creatures return: the board may still hold arsenal creatures.
  try {
    if (activeChallengeRoomId) getState().board.send({ type: 'selectRoomById', roomId: activeChallengeRoomId });
  } catch (e) {}
  restoreChallengePlayerArsenal();
  stopMultiplayerQueueWatch();

  // Hide the nav <li> in place — never removeChild from the React-rendered nav
  // <ul> (see .claude/CLAUDE.md). addChallengesHeaderButton() re-shows it.
  document.querySelectorAll('.challenges-header-btn').forEach(function(btn) {
    var li = btn.closest('li');
    if (li) li.style.display = 'none';
  });
}

function canRunChallengesAdminTools() {
  var player = getCurrentPlayerName();
  if (!player || typeof window.FirebaseAdminsAPI?.isPlayerAdmin !== 'function') {
    return false;
  }
  return window.FirebaseAdminsAPI.isPlayerAdmin(player);
}

async function canRunChallengesAdminToolsAsync() {
  var player = getCurrentPlayerName();
  if (!player || typeof window.FirebaseAdminsAPI?.isPlayerAdminAsync !== 'function') {
    return false;
  }
  return window.FirebaseAdminsAPI.isPlayerAdminAsync(player);
}

async function deleteChallengeFirebaseJsonPath(url) {
  try {
    var response = await fetch(url, { method: 'DELETE' });
    return response.ok || response.status === 404;
  } catch (error) {
    console.error('[Challenges Mod] DELETE failed:', url, error);
    return false;
  }
}

/** Wipe solo global leaderboard on Firebase. Personal localStorage records are per-browser and not affected. */
async function clearAllSoloChallengeRecords() {
  var paths = [getChallengeLeaderboardPath() + '.json'];
  var failures = [];
  var deleted = 0;
  for (var i = 0; i < paths.length; i++) {
    if (await deleteChallengeFirebaseJsonPath(paths[i])) {
      deleted += 1;
    } else {
      failures.push(paths[i]);
    }
  }
  return { deleted: deleted, failures: failures, success: failures.length === 0 };
}

/**
 * Wipe multiplayer queue, matches, player-match links, and ELO ratings on Firebase. Deletes one entry
 * at a time: the database rules refuse a delete of a whole collection.
 */
async function clearAllMultiplayerChallengeRecords() {
  var collections = [
    getMultiplayerQueuePath(),
    getMultiplayerMatchesPath(),
    getMultiplayerPlayerMatchesPath(),
    getMultiplayerRatingsPath()
  ];
  var failures = [];
  var deleted = 0;
  for (var j = 0; j < collections.length; j++) {
    var keys;
    try {
      var response = await fetch(collections[j] + '.json?shallow=true');
      if (!response.ok) throw new Error('HTTP ' + response.status);
      keys = Object.keys((await response.json()) || {});
    } catch (error) {
      console.error('[Challenges Mod] Could not list', collections[j], error);
      failures.push(collections[j] + '.json');
      continue;
    }
    for (var k = 0; k < keys.length; k++) {
      var path = collections[j] + '/' + encodeURIComponent(keys[k]) + '.json';
      if (await deleteChallengeFirebaseJsonPath(path)) {
        deleted += 1;
      } else {
        failures.push(path);
      }
    }
  }
  return { deleted: deleted, failures: failures, success: failures.length === 0 };
}

async function runClearSoloRecordsIfAllowed() {
  if (!(await canRunChallengesAdminToolsAsync())) {
    return { success: false, error: 'Not authorized', deleted: 0 };
  }
  var result = await clearAllSoloChallengeRecords();
  if (result.success) {
    console.log('[Challenges Mod] Solo leaderboard cleared:', result);
  } else {
    console.error('[Challenges Mod] Solo leaderboard clear failed:', result.failures);
  }
  return {
    success: result.success,
    deleted: result.deleted,
    error: result.success ? null : 'Failed to delete one or more paths (' + result.failures.length + ')'
  };
}

async function runClearMultiplayerRecordsIfAllowed() {
  if (!(await canRunChallengesAdminToolsAsync())) {
    return { success: false, error: 'Not authorized', deleted: 0 };
  }
  var result = await clearAllMultiplayerChallengeRecords();
  if (result.success) {
    console.log('[Challenges Mod] Multiplayer records cleared:', result);
  } else {
    console.error('[Challenges Mod] Multiplayer records clear failed:', result.failures);
  }
  return {
    success: result.success,
    deleted: result.deleted,
    error: result.success ? null : 'Failed to delete one or more paths (' + result.failures.length + ')'
  };
}

function refreshChallengesPublicApi() {
  if (typeof window === 'undefined') return;
  window.Challenges = {
    canRunChallengesAdminTools: canRunChallengesAdminTools,
    canRunChallengesAdminToolsAsync: canRunChallengesAdminToolsAsync,
    runClearSoloRecordsIfAllowed: runClearSoloRecordsIfAllowed,
    runClearMultiplayerRecordsIfAllowed: runClearMultiplayerRecordsIfAllowed
  };
}

refreshChallengesPublicApi();

if (typeof context !== 'undefined' && context.api) {
  observeHeader();
} else {
  console.error('[Challenges Mod] context.api not available');
}

try {
  var pendingConfig = typeof sessionStorage !== 'undefined' && sessionStorage.getItem('challengesLoadConfig');
  if (pendingConfig) {
    sessionStorage.removeItem('challengesLoadConfig');
    var parsedConfig = JSON.parse(pendingConfig);
    if (parsedConfig && parsedConfig.roomId && parsedConfig.villains && parsedConfig.villains.length) {
      setTimeout(function() {
        startChallengeWithVillainConfig(parsedConfig);
      }, 1200);
    }
  }
} catch (e) {}

exports = {
  openChallengesModal,
  openChallengesModalMultiplayerAndJoinQueue: openChallengesModalMultiplayerAndJoinQueue,
  cleanup: function() { window.BAToast?.clearMod(challengesText('mods.challenges.modName')); cleanupChallenges(); }
};
