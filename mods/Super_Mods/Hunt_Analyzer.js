// Hunt Analyzer Mod for Bestiary Arena

// =======================
// 1. Initialization & Setup
// =======================

// Use shared translation system via API
const t = (key) => api.i18n.t(key);

// =======================
// 1.0. Text colours
// =======================
// Backgrounds and frames come from the game's own classes; these are the game's own text colours.
const HUNT_ANALYZER_COLORS = {
  textStats: '#98C379',
  textInfo: '#61AFEF',
  textGold: '#E5C07B',
  textDust: '#61AFEF',
  textShiny: '#C678DD',
  textSealed: '#666666',
  textRunes: '#98C379',
};

function getHuntColor(colorKey) {
  return HUNT_ANALYZER_COLORS[colorKey];
}

// =======================
// 1.1. CSS Styles
// =======================
// Inject CSS styles for common UI patterns
function injectHuntAnalyzerStyles() {
    window.BAPanelStyle.ensureStyles();
    const styleId = 'hunt-analyzer-styles';
    let style = document.getElementById(styleId);
    
    // Remove existing style if it exists
    if (style) {
        style.remove();
    }
    
    style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
        /* Hunt Analyzer Common Styles */
        /* Outer shell owns size/position/resize handles; inner frame is the visual panel. */
        /* Minimized: height follows the content instead of a fixed box */
        .ha-panel-shell[data-layout-mode="minimized"] {
            height: auto !important;
            min-height: 0 !important;
            max-height: none !important;
        }
        /* While dragging a resize grip, skip the costly paint effects (each slot has several outlined
           texts and drop shadows) and keep layout changes inside each list. */
        .loot-container,
        .creature-drop-container {
            contain: layout paint style;
        }
        .ha-breakdown {
            width: 100%;
            border-collapse: collapse;
        }
        .ha-breakdown th,
        .ha-breakdown td {
            padding: 3px 4px;
            text-align: right;
            white-space: nowrap;
            font-weight: normal;
        }
        .ha-breakdown th {
            position: sticky;
            top: 0;
        }
        .ha-breakdown td {
            border-top: 1px solid rgba(0, 0, 0, 0.35);
        }
        .ha-breakdown th[data-sort] {
            cursor: pointer;
        }
        .ha-breakdown th[data-sort]:hover,
        .ha-breakdown th[data-sort]:focus-visible {
            text-decoration: underline;
            outline: none;
        }
        .ha-breakdown th[aria-sort] {
            color: rgb(248, 200, 16);
        }
        .ha-breakdown th[aria-sort]::after {
            content: ' \\25B2';
            font-size: 10px;
        }
        .ha-breakdown th[aria-sort="descending"]::after {
            content: ' \\25BC';
        }
        .ha-breakdown tr[data-map] {
            cursor: pointer;
        }
        .ha-breakdown tr[data-map]:hover,
        .ha-breakdown tr[data-map]:focus-visible {
            background-color: rgba(255, 255, 255, 0.1);
            outline: none;
        }
        /* The name column takes the spare width and shortens long map names */
        .ha-breakdown th:first-child,
        .ha-breakdown td:first-child {
            width: 100%;
            max-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            text-align: left;
        }
        /* Shell/frame layout and look classes are shared: window.BAPanelStyle (content/client.js). */

        .ha-header-container {
            display: flex;
            flex-direction: column;
            width: auto;
            margin: 2px;
            padding: ${UI_LAYOUT.SECTION_PADDING};
            box-sizing: border-box;
            flex: 0 0 auto;
        }

        .ha-title-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            width: 100%;
            cursor: move;
            min-width: 0;
            gap: 4px;
        }

        .ha-room-title {
            margin: 0;
            font-weight: normal;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            flex: 1;
            min-width: 0;
        }

        .ha-header-controls {
            display: flex;
            gap: 4px;
        }

        /* Small native buttons: 19px high like the game's search clear button */
        .ha-header-controls .ha-icon-button {
            height: 19px;
            padding: 0 6px;
        }

        .ha-styled-button {
            display: flex;
            align-items: center;
            justify-content: center;
            text-align: center;
            white-space: nowrap;
            box-sizing: border-box;
            cursor: pointer;
            /* Equal shares of the row, whatever the label length */
            flex: 1 1 0;
            min-width: 0;
        }

        .ha-nav-button {
            width: 25px;
            height: 25px;
            padding: 0;
            flex: 0 0 auto;
        }

        .ha-icon-button {
            margin: 0;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
        }

        .button-container,
        .live-display-section,
        .map-filter-container,
        .search-container,
        .loot-container,
        .creature-drop-container,
        .ha-advanced-container {
            margin: ${UI_LAYOUT.SECTION_MARGIN_NO_TOP};
            padding: ${UI_LAYOUT.SECTION_PADDING};
            box-sizing: border-box;
        }

        .button-container {
            justify-content: center;
            align-items: center;
            flex-wrap: wrap;
            gap: 8px;
        }

        /* Three labels do not fit in equal shares: each button follows its label */
        .button-container .ha-styled-button {
            flex: 1 1 auto;
        }

        .map-filter-container {
            display: flex;
            align-items: center;
            justify-content: center;
        }

        .map-filter-container #mod-map-filter-row {
            width: 100%;
            /* Fits the Go to map button (25px) so showing it does not grow the section */
            min-height: 25px;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
        }

        .ha-grid-empty {
            grid-column: 1 / -1;
            padding: 8px;
            text-align: center;
            opacity: 0.6;
        }

        .ha-stats-text {
            color: ${HUNT_ANALYZER_COLORS.textStats};
            height: 14px;
            line-height: 14px;
        }

        .ha-stats-wide {
            display: block;
            max-width: 100%;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        /* One grid: left column = rates (icon + per hour, then Exp), right column = totals (amount, icon).
           Every row is 14px. Cells auto-place per column in DOM order and "dense" packs them, so a hidden
           cell lets the ones below move up (no gap). Full-width cells must come last in the DOM. */
        .ha-rates-grid {
            display: grid;
            grid-template-columns: minmax(0, 1fr) auto;
            grid-auto-rows: 14px;
            grid-auto-flow: row dense;
            column-gap: 8px;
            row-gap: 2px;
            align-items: center;
            padding: 1px 0;
        }

        .ha-rates-grid > .ha-total-cell {
            grid-column: 2;
            justify-self: end;
        }

        /* Fixed icon box: icons of different sizes share one centre line, so amounts and icons form columns */
        .ha-rates-grid > .ha-total-cell > img {
            flex: 0 0 auto;
            width: 16px;
            height: 14px;
            object-fit: none;
            object-position: center;
        }

        .ha-rates-grid > .ha-rate-row,
        .ha-rates-grid > .ha-info-cell,
        .ha-rates-grid > .ha-exp-cell {
            grid-column: 1;
        }

        .ha-rates-grid > .ha-stats-full {
            grid-column: 1 / -1;
        }

        .ha-rate-row {
            display: flex;
            align-items: center;
            gap: 4px;
            height: 14px;
        }

        .ha-rate-row > .ha-stats-text {
            flex: 1 1 auto;
            min-width: 0;
        }

        .ha-rate-row > img {
            flex: 0 0 auto;
        }

        .ha-stats-full {
            padding: 0 1px 1px;
        }

        .ha-luck-meter {
            grid-column: 1 / -1;
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 0 1px 1px;
            cursor: pointer;
        }

        .ha-luck-meter > span {
            flex: 0 0 auto;
        }

        .ha-luck-bar {
            position: relative;
            flex: 1 1 auto;
            height: 8px;
            border: 1px solid #000;
            background: linear-gradient(to right, #e03c3c, #f0c830, #3cc850);
        }

        .ha-luck-needle {
            position: absolute;
            top: -4px;
            bottom: -4px;
            width: 4px;
            margin-left: -2px;
            background: #fff;
            border: 1px solid #000;
            transition: left 0.4s ease-out;
        }
    `;
    document.head.appendChild(style);
}

// =======================
// 2.1. Utility Functions
// =======================
function normalizeName(name) {
    return name?.toLowerCase().replace(/\s+/g, '').replace(/[^a-z0-9]/g, '');
}

/**
 * Determines the category of an item for sorting purposes
 * @param {Object} item - The item object
 * @returns {number} Category priority: 1=Runes, 2=Equipment, 3=Everything else, 4=Codex cards
 *   (4 so the numbers saved in search facts and group labels stay as they were)
 */
const itemCategoryCache = new WeakMap();
const RUNE_NAME_RE = /\brune/i;
const NAME_COLLATOR = new Intl.Collator();
// Equal-looking equipment (same name, rarity, sprite) differs only by its stat
const EQUIPMENT_STAT_ORDER = { ad: 1, ap: 2, hp: 3 };

function getItemCategory(item) {
    let category = itemCategoryCache.get(item);
    if (category === undefined) {
        // 1 = Runes, 2 = Equipment, 3 = Everything else, 4 = Codex cards
        category = item.isCard ? 4 : (RUNE_NAME_RE.test(item.originalName || '') ? 1 : (item.isEquipment ? 2 : 3));
        itemCategoryCache.set(item, category);
    }
    return category;
}

// Codex cards: foil first, then the best rarity. 0 for anything else.
function compareCardValue(a, b) {
    if (!a.isCard || !b.isCard) return 0;
    return isFoilCard(b) - isFoilCard(a) || (b.rarity || 0) - (a.rarity || 0);
}

function compareLootEntries(a, b) {
    const categoryA = getItemCategory(a);
    const categoryB = getItemCategory(b);
    if (categoryA !== categoryB) return categoryA - categoryB;

    const nameCompare = NAME_COLLATOR.compare(a.originalName || '', b.originalName || '');
    if (nameCompare !== 0) return nameCompare;

    if ((a.rarity || 0) !== (b.rarity || 0)) return (b.rarity || 0) - (a.rarity || 0);

    if ((a.gameId || 0) !== (b.gameId || 0)) return (a.gameId || 0) - (b.gameId || 0);

    const statA = String(a.stat || '').toLowerCase();
    const statB = String(b.stat || '').toLowerCase();
    return (EQUIPMENT_STAT_ORDER[statA] || 9) - (EQUIPMENT_STAT_ORDER[statB] || 9) || NAME_COLLATOR.compare(statA, statB);
}

// Shiny, then sealed, then the rest (the order of the section headers)
function compareCreatureGroups(a, b) {
    if (a.isShiny !== b.isShiny) return a.isShiny ? -1 : 1;
    if (!!a.isSealed !== !!b.isSealed) return a.isSealed ? -1 : 1;
    return 0;
}

function compareCreatureEntries(a, b) {
    const groupCompare = compareCreatureGroups(a, b);
    if (groupCompare !== 0) return groupCompare;

    const nameCompare = NAME_COLLATOR.compare(a.originalName || '', b.originalName || '');
    if (nameCompare !== 0) return nameCompare;

    if ((a.tierLevel || 0) !== (b.tierLevel || 0)) return (b.tierLevel || 0) - (a.tierLevel || 0);

    if ((a.gameId || 0) !== (b.gameId || 0)) return (a.gameId || 0) - (b.gameId || 0);
    return 0;
}

// Panel and phone tile order, chosen in Mod Settings ("Sort loot & creatures by"). Entries always stay in their
// section (shiny / sealed / normal, equipment / items / runes); the mode orders each section:
// 'quantity' (default) and 'rarity' put cards in compareCardValue order first; rarity ties go by
// quantity, then both use the name order above. 'default' is that name order, as in the copied summary.
const HUNT_ANALYZER_GRID_SORT_MODES = ['default', 'quantity', 'rarity'];

function getGridSortMode() {
    const mode = HuntAnalyzerState.settings.gridSortBy;
    return HUNT_ANALYZER_GRID_SORT_MODES.includes(mode) ? mode : 'quantity';
}

// Sorts the panel's loot or creature grid entries in place; getRarity reads the per-kind rarity.
function sortGridEntries(entries, fallbackCompare, { getRarity, compareGroup }) {
    const primary = {
        quantity: (a, b) => (b.count || 0) - (a.count || 0),
        rarity: (a, b) => getRarity(b) - getRarity(a) || (b.count || 0) - (a.count || 0)
    }[getGridSortMode()];
    return entries.sort(primary ? (a, b) => compareGroup(a, b) || compareCardValue(a, b) || primary(a, b) || fallbackCompare(a, b) : fallbackCompare);
}

// Reset functions of confirm buttons currently armed, so closing the panel can disarm them
// (an armed button holds a document mousedown listener and a timeout).
const armedInlineConfirmResets = new Set();

function attachInlineConfirm(button, { baseText, confirmText, onConfirm, timeoutMs = 4000 }) {
    if (!button || typeof onConfirm !== 'function') return;
    let confirmTimeoutId = null;
    let outsideClickHandler = null;
    const resolveBaseText = typeof baseText === 'function' ? baseText : () => baseText;
    const originalBackgroundImage = button.style.backgroundImage || '';
    const originalBackgroundRepeat = button.style.backgroundRepeat || '';
    const originalBackgroundColor = button.style.backgroundColor || '';
    const originalColor = button.style.color || '';
    const originalFilter = button.style.filter || '';

    const resetState = () => {
        armedInlineConfirmResets.delete(resetState);
        button.dataset.confirmArmed = 'false';
        button.textContent = resolveBaseText();
        button.style.backgroundImage = originalBackgroundImage;
        button.style.backgroundRepeat = originalBackgroundRepeat;
        button.style.backgroundColor = originalBackgroundColor;
        button.style.color = originalColor;
        button.style.filter = originalFilter;
        if (confirmTimeoutId) {
            clearTimeout(confirmTimeoutId);
            confirmTimeoutId = null;
        }
        if (outsideClickHandler) {
            document.removeEventListener('mousedown', outsideClickHandler, true);
            outsideClickHandler = null;
        }
    };

    button.addEventListener('click', () => {
        if (button.dataset.confirmArmed !== 'true') {
            button.dataset.confirmArmed = 'true';
            button.textContent = confirmText;
            button.style.backgroundImage = DEMONIC_CONFIRM_BG;
            button.style.backgroundRepeat = 'repeat';
            button.style.backgroundColor = '#8b0000';
            button.style.color = '#ffffff';
            button.style.filter = 'none';
            if (confirmTimeoutId) clearTimeout(confirmTimeoutId);
            confirmTimeoutId = setTimeout(resetState, timeoutMs);

            outsideClickHandler = (event) => {
                if (event.target !== button) {
                    resetState();
                }
            };
            document.addEventListener('mousedown', outsideClickHandler, true);
            armedInlineConfirmResets.add(resetState);
            return;
        }

        resetState();
        onConfirm();
    });
}

function getClearButtonLabel() {
    if (HuntAnalyzerState.ui.selectedFloorFilter !== 'ALL') {
        return t('mods.huntAnalyzer.clearFloor');
    }
    if (HuntAnalyzerState.ui.selectedMapFilter === 'ALL') {
        return t('common.clearAll');
    }
    const localizedClearMap = t('mods.huntAnalyzer.clearMap');
    return localizedClearMap === 'mods.huntAnalyzer.clearMap' ? 'Clear Map' : localizedClearMap;
}

function getGoToMapLabel() {
    const localizedGoToMap = t('mods.huntAnalyzer.goToMap');
    return localizedGoToMap === 'mods.huntAnalyzer.goToMap' ? 'Go to map' : localizedGoToMap;
}

function getFailedToNavigateMapLabel() {
    const localizedFailed = t('mods.huntAnalyzer.failedToNavigateMap');
    return localizedFailed === 'mods.huntAnalyzer.failedToNavigateMap' ? 'Failed to navigate to map' : localizedFailed;
}

function getMapResetLabel() {
    const localizedMapReset = t('mods.huntAnalyzer.mapReset');
    return localizedMapReset === 'mods.huntAnalyzer.mapReset' ? 'Map reset' : localizedMapReset;
}

function getClearButtonTooltip() {
    if (HuntAnalyzerState.ui.selectedFloorFilter !== 'ALL') return t('mods.huntAnalyzer.clearFloorTooltip');
    if (HuntAnalyzerState.ui.selectedMapFilter === 'ALL') return t('mods.huntAnalyzer.clearAllTooltip');
    return t('mods.huntAnalyzer.clearMapTooltip');
}

function refreshClearButtonLabel() {
    const panel = document.getElementById(PANEL_ID);
    if (!panel) return;

    const clearButton = panel.querySelector('.button-container button:first-child');
    if (!clearButton || clearButton.dataset.confirmArmed === 'true') return;
    clearButton.textContent = getClearButtonLabel();
    clearButton.title = getClearButtonTooltip();
}

function getRoomIdByMapName(mapName) {
    const roomNames = globalThis.state?.utils?.ROOM_NAME;
    if (!roomNames || !mapName || mapName === 'ALL') return null;

    for (const [roomId, displayName] of Object.entries(roomNames)) {
        if (displayName === mapName) {
            return roomId;
        }
    }
    return null;
}

function navigateToMap(mapName) {
    const roomId = getRoomIdByMapName(mapName);
    if (!roomId || !globalThis.state?.board?.send) return false;

    globalThis.state.board.send({
        type: 'selectRoomById',
        roomId
    });
    return true;
}

// Removes the battles on the selected floor (within the selected map, or on every map when the
// map filter is ALL), along with that floor's play time, so remaining totals and rates stay right.
function clearSelectedFloorData() {
    const tt = HuntAnalyzerState.timeTracking;
    const mapFilter = HuntAnalyzerState.ui.selectedMapFilter;
    const floorFilter = HuntAnalyzerState.ui.selectedFloorFilter;

    // Bank the running segment into the clocks first so the removed time is complete
    snapshotIntoTotals();

    const affectedMaps = new Set();
    HuntAnalyzerState.data.sessions.forEach((session) => {
        if (sessionMatchesFilters(session) && session.roomName) affectedMaps.add(session.roomName);
    });
    for (const key of tt.floorTimeMs.keys()) {
        const parsed = parseFloorTimeKey(key);
        if (parsed && parsed.floor === floorFilter && (mapFilter === 'ALL' || parsed.roomName === mapFilter)) {
            affectedMaps.add(parsed.roomName);
        }
    }

    // Measure every map before deleting anything: the estimate for older battles depends on
    // the sessions and clocks that are still present.
    const removedMsByMap = new Map();
    affectedMaps.forEach((mapName) => {
        removedMsByMap.set(mapName, getFloorFilteredTimeMs(mapName, floorFilter));
    });
    removedMsByMap.forEach((removedMs, mapName) => {
        const remainingMapMs = (tt.mapTimeMs.get(mapName) || 0) - removedMs;
        if (remainingMapMs > 0) tt.mapTimeMs.set(mapName, remainingMapMs);
        else tt.mapTimeMs.delete(mapName);
        tt.accumulatedTimeMs = Math.max(0, tt.accumulatedTimeMs - removedMs);
        const floorKey = getFloorTimeKey(mapName, floorFilter);
        if (floorKey) tt.floorTimeMs.delete(floorKey);
    });

    const before = HuntAnalyzerState.data.sessions.length;
    HuntAnalyzerState.data.sessions = HuntAnalyzerState.data.sessions.filter((session) => !sessionMatchesFilters(session));
    const removedCount = before - HuntAnalyzerState.data.sessions.length;
    HuntAnalyzerState.session.count = Math.max(0, (HuntAnalyzerState.session.count || 0) - removedCount);

    // Stay on the map if it still has battles; the floor filter always returns to ALL
    HuntAnalyzerState.ui.selectedFloorFilter = "ALL";
    if (mapFilter !== 'ALL' && !HuntAnalyzerState.data.sessions.some((s) => s.roomName === mapFilter)) {
        HuntAnalyzerState.ui.selectedMapFilter = "ALL";
    }
    dataProcessor.aggregateData();
    flushPersistenceIfEnabled();
}

function clearAnalyzerDataAndRefresh() {
    const selectedMapFilter = HuntAnalyzerState.ui.selectedMapFilter;
    let resetFeedbackText = t('mods.huntAnalyzer.dataReset');
    if (HuntAnalyzerState.ui.selectedFloorFilter !== 'ALL') {
        clearSelectedFloorData();
        resetFeedbackText = t('mods.huntAnalyzer.floorReset');
    } else if (selectedMapFilter === 'ALL') {
        resetHuntAnalyzerState();
    } else {
        const selectedMapRoomId = getRoomIdByMapName(selectedMapFilter);
        // Bank the running segment, then take this map's time and battles out of the overall totals
        snapshotIntoTotals();
        const removedMapMs = HuntAnalyzerState.timeTracking.mapTimeMs.get(selectedMapFilter) || 0;
        HuntAnalyzerState.timeTracking.accumulatedTimeMs = Math.max(0, HuntAnalyzerState.timeTracking.accumulatedTimeMs - removedMapMs);
        const sessionsBefore = HuntAnalyzerState.data.sessions.length;
        HuntAnalyzerState.data.sessions = HuntAnalyzerState.data.sessions.filter(
            session => (
                session.roomName !== selectedMapFilter &&
                (selectedMapRoomId === null || String(session.roomId) !== String(selectedMapRoomId))
            )
        );
        const removedSessionCount = sessionsBefore - HuntAnalyzerState.data.sessions.length;
        HuntAnalyzerState.session.count = Math.max(0, (HuntAnalyzerState.session.count || 0) - removedSessionCount);
        HuntAnalyzerState.timeTracking.mapTimeMs.delete(selectedMapFilter);
        for (const key of Array.from(HuntAnalyzerState.timeTracking.floorTimeMs.keys())) {
            if (parseFloorTimeKey(key)?.roomName === selectedMapFilter) {
                HuntAnalyzerState.timeTracking.floorTimeMs.delete(key);
            }
        }
        if (HuntAnalyzerState.timeTracking.currentMap === selectedMapFilter) {
            HuntAnalyzerState.timeTracking.currentMap = null;
        }

        // Always return the filters to ALL after a scoped clear.
        HuntAnalyzerState.ui.selectedMapFilter = "ALL";
        HuntAnalyzerState.ui.selectedFloorFilter = "ALL";
        dataProcessor.aggregateData();
        flushPersistenceIfEnabled();
        resetFeedbackText = getMapResetLabel();
    }

    const cachedLootDiv = domCache.get("mod-loot-display");
    const cachedCreatureDropDiv = domCache.get("mod-creature-drop-display");
    if (cachedLootDiv) cachedLootDiv.innerHTML = "";
    if (cachedCreatureDropDiv) cachedCreatureDropDiv.innerHTML = "";

    renderAllSessions();
    updateMapFilterDropdown();
    updatePanelDisplay();
    updateCurrentRoomDisplay();
    updatePanelPosition();

    const panel = document.getElementById(PANEL_ID);
    showPanelFeedback(panel, resetFeedbackText, true);
}

// Native tooltips restart whenever `title` changes, so live rows (rewritten every second) must
// not touch it while the pointer is over them or when the text is unchanged.
function setTitleIfIdle(element, text) {
    if (!element || element.title === text) return;
    if (element.matches(':hover')) return;
    element.title = text;
}

// Writing the same text again still counts as a DOM change, which wakes every mod that watches the page.
function setTextIfChanged(element, text) {
    if (element.textContent !== text) element.textContent = text;
}

function getPanelFrame(panel) {
    if (!panel) return null;
    return panel._frame || panel.querySelector(':scope > .ha-panel-container') || panel;
}

// Shared game-styled toast (content/ba-shared.js). The panel argument is unused; kept so
// existing call sites stay unchanged.
function showPanelFeedback(_panel, text, isSuccess = true) {
    window.BAToast?.show({
        mod: t('mods.huntAnalyzer.buttonText'),
        message: text,
        type: isSuccess ? 'success' : 'error'
    });
}

// =======================
// 2.2. Constants & Globals
// =======================
const PANEL_ID = "mod-autoplay-analyzer-panel";
const BUTTON_ID = "mod-autoplay-button";
const DUST_ICON_SRC = '/assets/icons/dust.png';
const SEALED_ICON_SRC = 'https://bestiaryarena.com/assets/icons/star-tier-5.png';
const HUNT_ANALYZER_PANEL_RESOURCE_TOTALS = [
    { amountId: 'mod-total-gold-display', totalKey: 'gold', labelKey: 'mods.huntAnalyzer.gold', iconSrc: '/assets/icons/goldpile.png', colorKey: 'textGold' },
    { amountId: 'mod-total-dust-display', totalKey: 'dust', labelKey: 'mods.huntAnalyzer.dust', iconSrc: DUST_ICON_SRC, colorKey: 'textDust' },
    { amountId: 'mod-total-shiny-display', totalKey: 'shiny', labelKey: 'mods.huntAnalyzer.shiny', iconSrc: '/assets/icons/shiny-star.png', colorKey: 'textShiny' },
    { amountId: 'mod-total-sealed-display', totalKey: 'sealed', labelKey: 'mods.huntAnalyzer.sealed', iconSrc: SEALED_ICON_SRC, colorKey: 'textSealed' },
    { amountId: 'mod-total-runes-display', totalKey: 'runes', labelKey: 'mods.huntAnalyzer.runes', iconSrc: '/assets/icons/rune-blank-mini.png', colorKey: 'textRunes' }
];
const LAYOUT_MODES = {
    VERTICAL: 'vertical',
    HORIZONTAL: 'horizontal',
    MINIMIZED: 'minimized'
};
const LAYOUT_DIMENSIONS = {
    [LAYOUT_MODES.VERTICAL]: { width: 350, height: 620, minWidth: 260, maxWidth: 500, minHeight: 440, maxHeight: 850 },
    [LAYOUT_MODES.HORIZONTAL]: { width: 800, height: 310, minWidth: 720, maxWidth: 1100, minHeight: 310, maxHeight: 400 },
    [LAYOUT_MODES.MINIMIZED]: { width: 300, height: 240, minWidth: 300, maxWidth: 300, minHeight: 240, maxHeight: 240 }
};

// =======================
// 2.3. Configuration Constants
// =======================
const CONFIG = {
    // Item processing
    GOLD_SPRITE_ID: 3031,
    HEAL_POTION_SPRITE_ID: 10327,

    // Stamina recovery per potion tier; Supreme (5) refills to max stamina, see getPlayerMaxStamina()
    STAMINA_RECOVERY: {
        1: 12,  // Mini
        2: 24,  // Strong
        3: 48,  // Great
        4: 96   // Ultimate
    },
    
    // Auto-save interval (30 seconds)
    AUTO_SAVE_INTERVAL: 30000
};

const UI_LAYOUT = {
    SECTION_MARGIN_NO_TOP: '0 2px 2px 2px',
    SECTION_PADDING: '3px'
};
const DEMONIC_CONFIRM_BG = 'url(' + window.BAAssets.url('background-red') + ')';

// =======================
// 2.4. Centralized State Management
// =======================
const HuntAnalyzerState = {
  session: {
    count: 0,
    startTime: 0
  },
  totals: {
    gold: 0,
    creatures: 0,
    equipment: 0,
    runes: 0,
    dust: 0,
    shiny: 0,
    sealed: 0,
    staminaSpent: 0,
    staminaRecovered: 0,
    experience: 0,
    wins: 0,
    losses: 0,
    dragonPlantCollects: 0,
    dragonPlantBonusGold: 0
  },
  data: {
    sessions: [],
    aggregatedLoot: new Map(),
    aggregatedCreatures: new Map()
  },
  ui: {
    lastSeed: null,
    selectedMapFilter: "ALL",
    // "ALL", a floor number, or "UNKNOWN" (legacy sessions recorded before floor capture)
    selectedFloorFilter: "ALL",
    // Text of the loot/creature search box (not saved)
    searchQuery: "",
    // Map whose details the Advanced view shows, or null for its tables (not saved)
    advancedMap: null
  },
  settings: (() => {
    const settings = {
      persistData: false,
      includeCreatureSellValue: true,
      includeDragonPlantCollect: true,
      includeDisenchantedEquipments: true,
      // Creatures and items with several tiers fold into one tile (search-bar button); tiers show separately by default
      collapseTiers: false,
      // Advanced view: tables by map/floor instead of the loot and creature lists, its tab and the column sorting
      advancedOpen: false,
      advancedTab: "map",
      advancedSort: { map: { key: "battles", desc: true }, floor: { key: "name", desc: false } },
      visibility: {
        sessions: true,
        winLoss: true,
        playtime: true,
        goldRate: true,
        runeRate: true,
        equipmentRate: true,
        creatureRate: true,
        staminaRate: true,
        expRate: true,
        lootLuck: true,
        goldTotal: true,
        runesTotal: true,
        dustTotal: true,
        shinyTotal: true,
        sealedTotal: true
      }
    };
    return settings;
  })(),
  // Internal clock system — wall-clock ms via Date.now(), paused/resumed by game events
  timeTracking: {
    currentMap: null,
    accumulatedTimeMs: 0, // Total time accumulated across all maps
    mapTimeMs: new Map(), // Time per map: Map<roomName, timeMs>
    currentFloor: null,
    floorTimeMs: new Map(), // Time per map+floor: Map<"roomName|floor", timeMs>
    // Battles before this had no per-floor clock (see getFloorFilteredTimeMs)
    floorClockStartedAt: Date.now(),
    clockIntervalId: null,
    liveSegmentStartMs: 0, // Date.now() when the current live segment started; 0 = paused
    currentBattle: null, // { startMs, endMs, session } for the battle being timed (not persisted)
    // When true, wait for the next newGame before resuming manual timing (set on map change)
    waitingForManualStart: false,
    // When true, playtime clock stays idle until the first newGame (battle start)
    awaitingFirstBattle: true
  }
};

// =======================
// 2.4.a Unified Time Helpers
// =======================
function getCurrentMode() {
  try {
    const mode = globalThis.state?.board?.getSnapshot?.()?.context?.mode;
    if (mode === 'autoplay') return 'autoplay';
    if (mode === 'manual') return 'manual';
    return 'none';
  } catch (_e) {
    return 'none';
  }
}

function huntAnalyzerTimerArmed() {
  return !HuntAnalyzerState.timeTracking.awaitingFirstBattle;
}

function isAutoplayPauseButtonVisible() {
  for (const flexContainer of document.querySelectorAll('div.flex')) {
    const buttons = flexContainer.querySelectorAll('button');
    if (buttons.length >= 2 && buttons[1].querySelector('svg.lucide-pause')) {
      return true;
    }
  }
  return false;
}

function isAutoplayResumeButtonVisible() {
  for (const button of document.querySelectorAll('button')) {
    const text = button.textContent.trim();
    if (text === 'Resume' || text === 'Retomar') {
      return true;
    }
  }
  return false;
}

function isAutoplayIdleStartVisible() {
  if (isAutoplayPauseButtonVisible()) {
    return false;
  }
  for (const button of document.querySelectorAll('button')) {
    const text = button.textContent.trim();
    if (text === 'Start' || text === 'Iniciar') {
      return true;
    }
  }
  return false;
}

function isAutoplayHuntSessionStopped() {
  if (getCurrentMode() !== 'autoplay') {
    return true;
  }
  return isAutoplayIdleStartVisible() && !isAutoplayResumeButtonVisible();
}

function isAutoplayHuntSessionPaused() {
  if (getCurrentMode() !== 'autoplay') {
    return false;
  }
  return !isAutoplayPauseButtonVisible() && isAutoplayResumeButtonVisible();
}

function isAutoplayHuntSessionActive() {
  if (getCurrentMode() !== 'autoplay') {
    return false;
  }
  if (isAutoplayPauseButtonVisible()) {
    return true;
  }
  try {
    const ctx = globalThis.state?.board?.getSnapshot?.()?.context;
    if (ctx) {
      return !!(ctx.isRunning || ctx.autoplayRunning || ctx.gameStarted);
    }
  } catch (_e) { /* ignore */ }
  return false;
}

function shouldLiveTimerRun() {
  if (!huntAnalyzerTimerArmed()) {
    return false;
  }
  const mode = getCurrentMode();
  if (mode === 'manual') {
    return !HuntAnalyzerState.timeTracking.waitingForManualStart;
  }
  if (mode === 'autoplay') {
    if (isAutoplayHuntSessionStopped() || isAutoplayHuntSessionPaused()) {
      return false;
    }
    return isAutoplayHuntSessionActive();
  }
  return false;
}

function getLiveSessionMs() {
  if (!huntAnalyzerTimerArmed()) {
    return 0;
  }
  const startMs = HuntAnalyzerState.timeTracking.liveSegmentStartMs;
  if (startMs <= 0) {
    return 0;
  }
  return Math.max(0, Date.now() - startMs);
}

function pauseLiveSegment() {
  const liveMs = getLiveSessionMs();
  if (liveMs > 0) {
    HuntAnalyzerState.timeTracking.accumulatedTimeMs += liveMs;
    if (HuntAnalyzerState.timeTracking.currentMap) {
      const prevMapTime = HuntAnalyzerState.timeTracking.mapTimeMs.get(HuntAnalyzerState.timeTracking.currentMap) || 0;
      HuntAnalyzerState.timeTracking.mapTimeMs.set(HuntAnalyzerState.timeTracking.currentMap, prevMapTime + liveMs);
      const floorKey = getFloorTimeKey(HuntAnalyzerState.timeTracking.currentMap, HuntAnalyzerState.timeTracking.currentFloor);
      if (floorKey) {
        const prevFloorTime = HuntAnalyzerState.timeTracking.floorTimeMs.get(floorKey) || 0;
        HuntAnalyzerState.timeTracking.floorTimeMs.set(floorKey, prevFloorTime + liveMs);
      }
    }
  }
  HuntAnalyzerState.timeTracking.liveSegmentStartMs = 0;
  return liveMs;
}

function resumeLiveSegment() {
  if (!shouldLiveTimerRun()) {
    return;
  }
  if (HuntAnalyzerState.timeTracking.liveSegmentStartMs === 0) {
    HuntAnalyzerState.timeTracking.liveSegmentStartMs = Date.now();
  }
}

// On first battle start, begin counting from now so pre-battle idle time is excluded.
function armTimeTrackingAtBattleStart() {
  HuntAnalyzerState.timeTracking.waitingForManualStart = false;
  resumeLiveSegment();
}

function snapshotIntoTotals() {
  if (!huntAnalyzerTimerArmed()) {
    return 0;
  }
  const liveMs = pauseLiveSegment();
  resumeLiveSegment();
  return liveMs;
}

// Storage keys for persistence
const HUNT_ANALYZER_STORAGE_KEY = 'huntAnalyzerData';
const HUNT_ANALYZER_PANEL_SETTINGS_KEY = 'hunt-analyzer-panel-settings';
const HUNT_ANALYZER_STATE_KEY = 'huntAnalyzerState';
const HUNT_ANALYZER_SETTINGS_KEY = 'huntAnalyzerSettings';

// Maximum number of sessions to keep (memory + IndexedDB)
const MAX_SESSIONS_TO_KEEP = 100000;

const HUNT_ANALYZER_IDB_NAME = 'bestiary-hunt-analyzer';
const HUNT_ANALYZER_IDB_VERSION = 1;
const HUNT_ANALYZER_IDB_STORE = 'sessions';

let _needsAggregateFromSessions = false;
let _persistenceLoadComplete = false;
let _idbAvailable = true;
let _saveInFlight = null;
let _saveScheduleTimeoutId = null;
let _saveQueued = false; // a save was requested while another one was running

function getEmbeddedSessionsFromManifest(parsedData) {
    if (!parsedData || !Array.isArray(parsedData.sessions) || parsedData.sessions.length === 0) {
        return [];
    }
    return parsedData.sessions;
}

function isNumericHuntSpriteId(spriteId) {
    return spriteId != null && (typeof spriteId === 'number' || /^\d+$/.test(String(spriteId)));
}

// Strip UI-only / recomputable fields so JSON stays small (runtime state unchanged).
function slimLootItemForPersistence(item) {
    if (!item || typeof item !== 'object') return item;
    const out = {
        count: item.count,
        originalName: item.originalName,
        rarity: item.rarity,
        spriteId: item.spriteId,
        isEquipment: !!item.isEquipment,
        gameId: item.gameId != null ? item.gameId : null,
        stat: item.stat != null ? item.stat : null
    };
    if (item._descriptiveRarity) out._descriptiveRarity = item._descriptiveRarity;
    if (item.isCard) out.isCard = true;
    if (!isNumericHuntSpriteId(item.spriteId)) {
        const src = item.src || item.spriteSrc;
        if (src) out.src = src;
    }
    return out;
}

function slimCreatureForPersistence(creature) {
    if (!creature || typeof creature !== 'object') return creature;
    return {
        count: creature.count,
        originalName: creature.originalName,
        tierLevel: creature.tierLevel,
        tierName: creature.tierName,
        totalStats: creature.totalStats,
        gameId: creature.gameId,
        creatureId: creature.creatureId ?? null,
        isShiny: !!creature.isShiny,
        isSealed: !!creature.isSealed
    };
}

// Guard flag: if a load fails (corrupt JSON, etc.), block auto-save from overwriting
let _persistenceLoadFailed = false;

// Track consecutive save failures so we can warn the user
let _consecutiveSaveFailures = 0;

/** Numeric total fields persisted and merged on load (max of stored vs session-derived). */
const HUNT_ANALYZER_TOTAL_COUNTER_KEYS = [
    'gold', 'creatures', 'equipment', 'runes', 'dust', 'shiny', 'sealed',
    'staminaSpent', 'staminaRecovered', 'experience', 'wins', 'losses',
    'dragonPlantCollects', 'dragonPlantBonusGold'
];

function normalizeTotalsCounter(value) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
}

function getTotalsSnapshot(source = HuntAnalyzerState.totals) {
    const snap = {};
    for (const key of HUNT_ANALYZER_TOTAL_COUNTER_KEYS) {
        snap[key] = normalizeTotalsCounter(source[key]);
    }
    return snap;
}

function applyTotalsSnapshot(snapshot, target = HuntAnalyzerState.totals) {
    for (const key of HUNT_ANALYZER_TOTAL_COUNTER_KEYS) {
        target[key] = normalizeTotalsCounter(snapshot[key]);
    }
}

function resetTotalsCounters() {
    applyTotalsSnapshot({}, HuntAnalyzerState.totals);
}

// Totals that aggregateData() recomputes from battle records (Dragon Plant totals are event-based).
const HUNT_ANALYZER_AGGREGATED_TOTAL_KEYS = HUNT_ANALYZER_TOTAL_COUNTER_KEYS.filter((key) => !key.startsWith('dragonPlant'));

function resetAggregatedTotals() {
    for (const key of HUNT_ANALYZER_AGGREGATED_TOTAL_KEYS) {
        HuntAnalyzerState.totals[key] = 0;
    }
}

function mergeTotalsPreferHigher(persisted, derived) {
    const merged = {};
    for (const key of HUNT_ANALYZER_TOTAL_COUNTER_KEYS) {
        merged[key] = Math.max(
            normalizeTotalsCounter(persisted?.[key]),
            normalizeTotalsCounter(derived?.[key])
        );
    }
    return merged;
}

function syncSessionCountFromPersistence() {
    const fromSessions = HuntAnalyzerState.data.sessions.length;
    const fromWinsLosses = (HuntAnalyzerState.totals.wins || 0) + (HuntAnalyzerState.totals.losses || 0);
    HuntAnalyzerState.session.count = Math.max(
        HuntAnalyzerState.session.count || 0,
        fromSessions,
        fromWinsLosses
    );
}

function hasPersistedAnalyzerStats() {
    const totals = HuntAnalyzerState.totals;
    return HuntAnalyzerState.timeTracking.accumulatedTimeMs > 0
        || HuntAnalyzerState.session.count > 0
        || totals.gold > 0
        || totals.wins > 0
        || totals.losses > 0
        || totals.experience > 0
        || totals.staminaSpent > 0;
}

function rebuildAggregatesFromSessionsWithMerge() {
    const persistedTotals = getTotalsSnapshot();
    dataProcessor.aggregateData();
    applyTotalsSnapshot(mergeTotalsPreferHigher(persistedTotals, getTotalsSnapshot()));
    syncSessionCountFromPersistence();
}

/** Localized via mods.huntAnalyzer.storagePrunedWarning ({kept}, {total}) and storageResetDismissHint. */
function getStoragePrunedWarning(kept, total) {
    try {
        if (typeof api !== 'undefined' && api?.i18n?.t) {
            const msg = api.i18n.t('mods.huntAnalyzer.storagePrunedWarning');
            if (msg && msg !== 'mods.huntAnalyzer.storagePrunedWarning') {
                return msg.replace(/\{kept\}/g, String(kept)).replace(/\{total\}/g, String(total))
                    + getHuntAnalyzerStorageResetDismissHint();
            }
        }
    } catch (_e) { /* fall through */ }
    return `Battle history capped at ${formatLocaleNumber(MAX_SESSIONS_TO_KEEP)}: kept ${kept} of ${total} battles. Totals and playtime are unchanged.${getHuntAnalyzerStorageResetDismissHint()}`;
}

/** Localized via mods.huntAnalyzer.storageQuotaWarning and storageResetDismissHint. */
function getStorageQuotaWarning() {
    try {
        if (typeof api !== 'undefined' && api?.i18n?.t) {
            const msg = api.i18n.t('mods.huntAnalyzer.storageQuotaWarning');
            if (msg && msg !== 'mods.huntAnalyzer.storageQuotaWarning') {
                return msg + getHuntAnalyzerStorageResetDismissHint();
            }
        }
    } catch (_e) { /* fall through */ }
    return `Could not save analyzer data (storage quota). Totals and playtime may be saved; use Export to back up.${getHuntAnalyzerStorageResetDismissHint()}`;
}

/** Localized via mods.huntAnalyzer.storageResetDismissHint ({clearAll}) and clearAll. */
function getHuntAnalyzerStorageResetDismissHint() {
    let clearLabel = 'Clear All';
    try {
        if (typeof api !== 'undefined' && api?.i18n?.t) {
            const lbl = api.i18n.t('common.clearAll');
            if (lbl && typeof lbl === 'string' && lbl !== 'common.clearAll') {
                clearLabel = lbl;
            }
        }
    } catch (_e) { /* keep default */ }

    try {
        if (typeof api !== 'undefined' && api?.i18n?.t) {
            const hintT = api.i18n.t('mods.huntAnalyzer.storageResetDismissHint');
            if (hintT && hintT !== 'mods.huntAnalyzer.storageResetDismissHint') {
                return ' ' + hintT.replace(/\{clearAll\}/g, clearLabel);
            }
        }
    } catch (_e) { /* fall through */ }

    return ` Use ${clearLabel} to reset the analyzer—the warning stops once storage has room.`;
}

// =======================
// 2.6. DOM Cache Manager
// =======================
class DOMCache {
  constructor() {
    this.elements = new Map();
  }

  get(id) {
    if (!this.elements.has(id)) {
      const element = document.getElementById(id);
      if (element) {
        this.elements.set(id, element);
      }
    }
    return this.elements.get(id);
  }

  set(id, element) {
    this.elements.set(id, element);
  }

  clear() {
    this.elements.clear();
  }
}

// Initialize DOM cache
const domCache = new DOMCache();

// =======================
// 2.7. Internal Clock System
// =======================
// Start the internal clock system
function startInternalClock(reason) {
  if (HuntAnalyzerState.timeTracking.clockIntervalId) {
    clearInterval(HuntAnalyzerState.timeTracking.clockIntervalId);
  }
  
  HuntAnalyzerState.timeTracking.clockIntervalId = setInterval(() => {
    updateInternalClock();
  }, 1000); // Update every second
}

// Stop the internal clock system
function stopInternalClock() {
  if (HuntAnalyzerState.timeTracking.clockIntervalId) {
    clearInterval(HuntAnalyzerState.timeTracking.clockIntervalId);
    HuntAnalyzerState.timeTracking.clockIntervalId = null;
  }
}

// =======================
// 2.7.a Manual Runner Coordination
// =======================
// Manual Runner coordination is now handled event-driven in updateInternalClock()
// No polling needed - manual timing is already started on newGame events and mode changes

// Update the internal clock — pause/resume the live Date.now() segment from game state
function updateInternalClock() {
  if (!huntAnalyzerTimerArmed()) {
    return;
  }

  // Manual Runner coordination (event-driven, no polling)
  if (getCurrentMode() === 'manual' && !HuntAnalyzerState.timeTracking.waitingForManualStart) {
    try {
      if (window.ModCoordination?.isModActive('Manual Runner')) {
        resumeLiveSegment();
      }
    } catch (_e) { /* ignore */ }
  }

  const shouldRun = shouldLiveTimerRun();
  const isRunning = HuntAnalyzerState.timeTracking.liveSegmentStartMs > 0;

  if (shouldRun && !isRunning) {
    resumeLiveSegment();
  } else if (!shouldRun && isRunning) {
    pauseLiveSegment();
  }
}

// Track map change and start timing for new map
function trackMapChange(roomName) {
  HuntAnalyzerState.timeTracking.currentMap = roomName;
}

// Track floor change: bank live time against the previous floor before switching.
// With no floor known yet (fresh reset), the running segment belongs to the floor we just
// learned — banking it first would file it under no floor and drop it from every floor line.
function trackFloorChange(floor) {
  if (!Number.isInteger(floor) || HuntAnalyzerState.timeTracking.currentFloor === floor) return;
  if (Number.isInteger(HuntAnalyzerState.timeTracking.currentFloor)) snapshotIntoTotals();
  HuntAnalyzerState.timeTracking.currentFloor = floor;
}

function getBoardFloor() {
  const floor = globalThis.state?.board?.getSnapshot?.()?.context?.floor;
  return Number.isInteger(floor) ? floor : null;
}

function getBoardRoomName() {
  const roomId = getCurrentRoomIdForDisplay();
  return roomId ? getRoomDisplayName(roomId) : null;
}

// Point the map clock at the board's map. Time already running belongs to the previous map, so
// it is banked first — unless no map was known yet, in which case it belongs to this one.
function syncMapClockToRoom(roomName) {
  const tt = HuntAnalyzerState.timeTracking;
  if (!roomName || tt.currentMap === roomName) return;
  if (tt.currentMap) snapshotIntoTotals();
  trackMapChange(roomName);
}

// The board is the source of truth for where the next battle is fought.
function syncClockToBoard() {
  syncMapClockToRoom(getBoardRoomName());
  trackFloorChange(getBoardFloor());
}

function getFloorTimeKey(roomName, floor) {
  return roomName && Number.isInteger(floor) ? `${roomName}|${floor}` : null;
}

function parseFloorTimeKey(key) {
  const sep = typeof key === 'string' ? key.lastIndexOf('|') : -1;
  if (sep <= 0) return null;
  const floor = Number(key.slice(sep + 1));
  return Number.isInteger(floor) ? { roomName: key.slice(0, sep), floor } : null;
}

function sessionMatchesMapFilter(session, mapFilter = HuntAnalyzerState.ui.selectedMapFilter) {
  return mapFilter === 'ALL' || session?.roomName === mapFilter;
}

function sessionMatchesFloorFilter(session, floorFilter = HuntAnalyzerState.ui.selectedFloorFilter) {
  if (floorFilter === 'ALL') return true;
  if (floorFilter === 'UNKNOWN') return !Number.isInteger(session?.floor);
  return session?.floor === floorFilter;
}

function sessionMatchesFilters(session) {
  return sessionMatchesMapFilter(session) && sessionMatchesFloorFilter(session);
}

// Session-derived values are memoised because the panel re-reads them every second, while they
// only change when a battle is added, the list is replaced/cleared, or a battle is edited in place.
// The first two are detected from the array's identity and length; in-place edits (captured
// sell/disenchant values, duration) must call markSessionDataChanged(battle).
let huntAnalyzerSessionDataRevision = 0;
let sessionMemoKey = null;
const sessionMemo = new Map();

function markSessionDataChanged(session) {
  huntAnalyzerSessionDataRevision++;
  const index = HuntAnalyzerState.data.sessions.lastIndexOf(session);
  for (const [key, scan] of settledScans) {
    if (index < scan.count) settledScans.delete(key);
  }
}

// Sums over every battle whose fields can still change after it is stored (captured values, duration). Those
// edits nearly always hit the newest battles, so everything older is summed once and kept; only the newest
// OPEN_SESSION_COUNT are added again on each call. Editing an older battle drops the kept sums.
const OPEN_SESSION_COUNT = 200;
const settledScans = new Map(); // key -> { count, tally }; tallies are flat objects of numbers unless copyTally is given
let settledScanSessions = null;

function tallySessions(key, sessions, createTally, addSession, copyTally = (tally) => ({ ...tally })) {
  if (settledScanSessions !== sessions) {
    settledScans.clear();
    settledScanSessions = sessions;
  }
  const settledCount = Math.max(0, sessions.length - OPEN_SESSION_COUNT);
  let scan = settledScans.get(key);
  if (!scan || scan.count > settledCount) {
    scan = { count: 0, tally: createTally() };
    settledScans.set(key, scan);
  }
  for (; scan.count < settledCount; scan.count++) addSession(scan.tally, sessions[scan.count]);
  const tally = copyTally(scan.tally);
  for (let i = settledCount; i < sessions.length; i++) addSession(tally, sessions[i]);
  return tally;
}

// The grid totals and drop rates scan every drop of every battle, too slow to redo after each fight on a
// long history. They depend only on fields that never change once a battle is stored (loot, creatures,
// result, stamina, experience), so they keep a stamp of what they covered and add only newer battles.
// Any other change to the list assigns a new array, which (like a filter change) forces a full scan.
function createSessionScanStamp() {
  const { sessions } = HuntAnalyzerState.data;
  const { selectedMapFilter, selectedFloorFilter } = HuntAnalyzerState.ui;
  return { sessions, count: sessions.length, map: selectedMapFilter, floor: selectedFloorFilter };
}

function canContinueSessionScan(stamp) {
  const { sessions } = HuntAnalyzerState.data;
  const { selectedMapFilter, selectedFloorFilter } = HuntAnalyzerState.ui;
  return !!stamp && stamp.sessions === sessions && stamp.count <= sessions.length
    && stamp.map === selectedMapFilter && stamp.floor === selectedFloorFilter;
}

// Keeps the last result of compute(sessions, matches, previous, from) for one map/floor filter and passes it on, so only
// battles from index `from` are added. For per-drop tallies: like the stamp above, they use fields that never change.
// A null result (drop chances not readable yet) is not kept. One scan per view, as each has its own filter.
const filterScans = [];

function createFilterScan(compute) {
  const scan = {
    last: null, // { sessions, count, map, floor, result }
    read(map, floor) {
      const { sessions } = HuntAnalyzerState.data;
      const { last } = scan;
      const previous = last && last.sessions === sessions && last.count <= sessions.length
        && last.map === map && last.floor === floor ? last : null;
      if (previous?.count === sessions.length) return previous.result;
      const matches = (session) => sessionMatchesMapFilter(session, map) && sessionMatchesFloorFilter(session, floor);
      const result = compute(sessions, matches, previous?.result, previous?.count);
      if (result) scan.last = { sessions, count: sessions.length, map, floor, result };
      return result;
    }
  };
  filterScans.push(scan);
  return scan;
}

function memoizeForSessions(key, compute) {
  const sessions = HuntAnalyzerState.data.sessions;
  if (!sessionMemoKey
    || sessionMemoKey.sessions !== sessions
    || sessionMemoKey.length !== sessions.length
    || sessionMemoKey.revision !== huntAnalyzerSessionDataRevision) {
    sessionMemo.clear();
    sessionMemoKey = { sessions, length: sessions.length, revision: huntAnalyzerSessionDataRevision };
  }
  if (!sessionMemo.has(key)) sessionMemo.set(key, compute(sessions));
  return sessionMemo.get(key);
}

// Sums of the battles matching the current map/floor filters.
function getFilteredSessionStats() {
  const { selectedMapFilter, selectedFloorFilter } = HuntAnalyzerState.ui;
  const key = `stats\u0000${selectedMapFilter}\u0000${selectedFloorFilter}`;
  return memoizeForSessions(key, (sessions) => tallySessions(
    key,
    sessions,
    () => ({ count: 0, lootGold: 0, creatureSellGold: 0, lootDust: 0, disenchantDust: 0, creatureSqueezeDust: 0 }),
    (stats, session) => {
      if (!sessionMatchesFilters(session)) return;
      const { gold, dust } = getSessionGoldAndDust(session);
      stats.count++;
      stats.lootGold += gold;
      stats.creatureSellGold += getSessionCreatureSellValue(session);
      stats.lootDust += Math.max(0, dust);
      stats.disenchantDust += Math.max(0, getSessionDisenchantDustValue(session));
      stats.creatureSqueezeDust += Math.max(0, getSessionCreatureSqueezeDustValue(session));
    }
  ));
}

function getMapSessionCount(roomName) {
  return memoizeForSessions(`mapCount\u0000${roomName}`,
    (sessions) => sessions.reduce((n, s) => n + (s.roomName === roomName ? 1 : 0), 0));
}

// Wall-clock span from session timestamps for one map (used when per-map clock ms is missing).
function getMapSessionWallClockSpanMs(roomName) {
  return memoizeForSessions(`mapSpan\u0000${roomName}`, (sessions) => {
    let min = Infinity;
    let max = -Infinity;
    let n = 0;
    for (const s of sessions) {
      if (s.roomName !== roomName || !(typeof s.timestamp === 'number' && s.timestamp > 0)) continue;
      n++;
      if (s.timestamp < min) min = s.timestamp;
      if (s.timestamp > max) max = s.timestamp;
    }
    return n < 2 ? 0 : Math.max(0, max - min);
  });
}

// Battle time: newGame -> world.onGameEnd, stored per battle, so it always lands on the right map
// and floor. The server result (serverResults) arrives right after newGame — before the fight has
// played out — so the battle record exists first and its duration is filled in when the game ends.
// Battles without a duration (missed events, recorded before this existed) count as the average
// known battle; with no known battle at all the caller falls back to the playtime clock.
const MS_PER_HOUR = 60 * 60 * 1000;
const MAX_BATTLE_DURATION_MS = 30 * 60 * 1000;

let lastBattleEndMs = 0; // when the previous timed battle ended; starts the idle timer

function formatSecondsForLog(ms) {
  return `${(ms / 1000).toFixed(1)}s`;
}

// One prefix for all battle-timing lines. Problems (skipped or unfinished battle, bad duration) warn; the normal
// one-line-per-battle summary (in applyBattleDuration) is verbose-only.
function logBattleTiming(message, ...details) {
  console.warn(`[Hunt Analyzer] Battle timing: ${message}`, ...details);
}

// newGame: start timing this battle and stop it when its world reports the end.
function beginBattleTiming(world) {
  const now = Date.now();
  const previous = HuntAnalyzerState.timeTracking.currentBattle;
  if (previous && !previous.endMs) {
    if (previous.session) {
      // Skipped battle (Manual Runner): the world never fires onGameEnd. Close it at the skip click,
      // else when its result arrived, so the cycle's loot/restart waits count as idle, not battle.
      const skipAt = window.__baManualRunnerSkipAt;
      const closeMs = typeof skipAt === 'number' && skipAt > previous.startMs && skipAt <= now
        ? skipAt
        : previous.startMs + (previous.resultAfterMs || 0);
      previous.endMs = Math.min(now, closeMs);
      lastBattleEndMs = previous.endMs;
      logBattleTiming(`previous battle was skipped (no onGameEnd); closed at ${formatSecondsForLog(previous.endMs - previous.startMs)}`);
      applyBattleDuration(previous);
    } else {
      logBattleTiming(`previous battle never reported its end after ${formatSecondsForLog(now - previous.startMs)}; it keeps no duration`);
    }
  }

  // Idle timer: gap since the previous battle ended (reward screen, restart, time away). Measured
  // directly — the playtime clock is paused between battles in some modes, so it can't give idle.
  const idleBeforeMs = lastBattleEndMs > 0 ? Math.max(0, now - lastBattleEndMs) : null;
  const battle = { startMs: now, endMs: 0, resultAfterMs: null, session: null, idleBeforeMs };
  HuntAnalyzerState.timeTracking.currentBattle = battle;
  if (typeof world?.onGameEnd?.once !== 'function') {
    logBattleTiming('no end signal (world.onGameEnd) for this battle; it keeps no duration');
    return;
  }
  try {
    world.onGameEnd.once(() => {
      if (battle.endMs) return; // already closed as a skipped battle
      battle.endMs = Date.now();
      lastBattleEndMs = battle.endMs;
      applyBattleDuration(battle);
    });
  } catch (e) {
    logBattleTiming('could not subscribe to onGameEnd', e);
  }
}

// Result processed: link the new battle record to the battle being timed.
function attachSessionToCurrentBattle(sessionData) {
  const battle = HuntAnalyzerState.timeTracking.currentBattle;
  if (!battle || battle.session) {
    logBattleTiming(`result arrived with no battle being timed (${battle ? 'already linked' : 'no newGame seen'}); it keeps no duration`);
    return;
  }
  battle.session = sessionData;
  battle.resultAfterMs = Date.now() - battle.startMs;
  sessionData.idleBeforeMs = battle.idleBeforeMs;
  applyBattleDuration(battle);
}

// Writes the duration once both the end time and the battle record are known (either order),
// then logs the battle in one line with the running totals for the current filters.
function applyBattleDuration(battle) {
  if (!battle.session || !battle.endMs) return;
  if (HuntAnalyzerState.timeTracking.currentBattle === battle) {
    HuntAnalyzerState.timeTracking.currentBattle = null;
  }
  const ms = battle.endMs - battle.startMs;
  if (!(ms > 0 && ms <= MAX_BATTLE_DURATION_MS)) {
    logBattleTiming(`ignored implausible duration ${formatSecondsForLog(ms)}`);
    return;
  }
  battle.session.battleMs = ms;
  markSessionDataChanged(battle.session);
  if (HuntAnalyzerState.settings.persistData) saveHuntAnalyzerData();

  // Map/floor are on the "Session processed" line logged for this battle just before
  const battleTotalMs = getFilteredBattleTimeMs();
  const idleTotalMs = getFilteredIdleMs();
  const formatOptional = (value) => (value == null ? 'n/a' : formatSecondsForLog(value));
  // Manual Runner skip click time (if one happened during this battle), to see where battle time goes
  const skipAt = window.__baManualRunnerSkipAt;
  const skipAfterMs = typeof skipAt === 'number' && skipAt >= battle.startMs && skipAt <= battle.endMs
    ? skipAt - battle.startMs
    : null;
  console.debug(
    `[Hunt Analyzer] Battle timing: battle=${formatSecondsForLog(ms)} idleBefore=${formatOptional(battle.idleBeforeMs)} ` +
    `resultAfter=${formatOptional(battle.resultAfterMs)} skipClickAfter=${formatOptional(skipAfterMs)} ` +
    `endAfterSkip=${formatOptional(skipAfterMs == null ? null : battle.endMs - skipAt)} | totals: battle=${formatOptional(battleTotalMs)} idle=${formatOptional(idleTotalMs)}`
  );
}

function createBattleTimeTally() {
  return { knownMs: 0, known: 0, missing: 0, idleMs: 0 };
}

function addSessionToBattleTimeTally(tally, session) {
  if (typeof session?.battleMs === 'number') {
    tally.knownMs += session.battleMs;
    tally.known += 1;
  } else {
    tally.missing += 1;
  }
  if (typeof session?.idleBeforeMs === 'number') tally.idleMs += session.idleBeforeMs;
}

// Estimated battle ms for a tally, or null when no battle in it has a duration.
function getBattleTimeTallyMs(tally) {
  if (!tally || tally.known === 0) return null;
  return tally.knownMs + tally.missing * (tally.knownMs / tally.known);
}

// { battleMs (estimated, or null when no battle has a duration), idleMs } for the filters.
function getFilteredBattleTimeTally(mapFilter, floorFilter) {
  const key = `battleMs\u0000${mapFilter}\u0000${floorFilter}`;
  return memoizeForSessions(key, (sessions) => {
    const tally = tallySessions(key, sessions, createBattleTimeTally, (sums, session) => {
      if (sessionMatchesMapFilter(session, mapFilter) && sessionMatchesFloorFilter(session, floorFilter)) {
        addSessionToBattleTimeTally(sums, session);
      }
    });
    // estimateMs: what a battle without a duration is counted as (the average of the known ones)
    return { battleMs: getBattleTimeTallyMs(tally), idleMs: tally.idleMs, estimateMs: tally.known > 0 ? tally.knownMs / tally.known : 0 };
  });
}

// The battle being timed (running, or ended and not recorded yet) lies inside the map/floor filters
function isCurrentBattleInFilter(mapFilter, floorFilter) {
  const tt = HuntAnalyzerState.timeTracking;
  return !!tt.currentBattle
    && (mapFilter === 'ALL' || tt.currentMap === mapFilter)
    && (floorFilter === 'ALL' || tt.currentFloor === floorFilter);
}

function getFilteredBattleTimeMs(
  mapFilter = HuntAnalyzerState.ui.selectedMapFilter,
  floorFilter = HuntAnalyzerState.ui.selectedFloorFilter
) {
  const { battleMs, estimateMs } = getFilteredBattleTimeTally(mapFilter, floorFilter);
  const battle = HuntAnalyzerState.timeTracking.currentBattle;
  const inFilter = isCurrentBattleInFilter(mapFilter, floorFilter);
  if (battleMs == null && !inFilter) return null;
  const storedMs = battleMs ?? 0;
  if (!inFilter) return storedMs;
  // One continuous clock for the battle being timed: its own elapsed time, replacing the estimate the
  // stored total holds for it once its result is recorded (so the total never drops or jumps).
  const elapsedMs = Math.min(MAX_BATTLE_DURATION_MS, Math.max(0, (battle.endMs || Date.now()) - battle.startMs));
  return storedMs + elapsedMs - (battle.session ? estimateMs : 0);
}

// Time used for all rates: battle time when known, otherwise the playtime clock.
function getFilteredTimeHours() {
  const battleMs = getFilteredBattleTimeMs();
  if (battleMs != null) return battleMs / MS_PER_HOUR;
  return getFilteredPlaytimeHours();
}

// Idle timer: runs from each battle's end until the next battle starts, and is stored on that next
// battle. Adds the idle running right now (no battle in progress) to the unfiltered total only,
// since it isn't known yet which map/floor the next battle will be on. Null if unknown.
function getFilteredIdleMs() {
  const { selectedMapFilter, selectedFloorFilter } = HuntAnalyzerState.ui;
  const { battleMs, idleMs } = getFilteredBattleTimeTally(selectedMapFilter, selectedFloorFilter);
  if (battleMs == null) return null;
  const battle = HuntAnalyzerState.timeTracking.currentBattle;
  const idleRunning = lastBattleEndMs > 0 && !(battle && !battle.endMs);
  // Idle runs whenever no battle does; the next battle's map is unknown, so it counts for the last battle's map/floor
  const tt = HuntAnalyzerState.timeTracking;
  const idleInFilter = (selectedMapFilter === 'ALL' || tt.currentMap === selectedMapFilter)
    && (selectedFloorFilter === 'ALL' || tt.currentFloor === selectedFloorFilter);
  const liveIdleMs = idleRunning && idleInFilter
    ? Math.max(0, Date.now() - lastBattleEndMs)
    : 0;
  // The idle before the battle being timed is stored on it only once its result is recorded; until then
  // keep it here, or the idle total would drop for the whole battle and jump back afterwards.
  const pendingIdleMs = isCurrentBattleInFilter(selectedMapFilter, selectedFloorFilter)
    && !battle.session && typeof battle.idleBeforeMs === 'number'
    ? battle.idleBeforeMs
    : 0;
  return idleMs + pendingIdleMs + liveIdleMs;
}

// Playtime clock for the current filters (battles and idle time together)
function getFilteredPlaytimeHours() {
  if (HuntAnalyzerState.ui.selectedFloorFilter !== "ALL") {
    return getFloorFilteredTimeMs() / MS_PER_HOUR;
  }
  const liveMs = getLiveSessionMs();
  const allTrackedMs = HuntAnalyzerState.timeTracking.accumulatedTimeMs + liveMs;
  if (HuntAnalyzerState.ui.selectedMapFilter === "ALL") {
    return allTrackedMs / MS_PER_HOUR;
  }
  const filter = HuntAnalyzerState.ui.selectedMapFilter;
  // Primary: per-map clock + live segment when currently on that map
  let totalTimeMs = HuntAnalyzerState.timeTracking.mapTimeMs.get(filter) || 0;
  if (HuntAnalyzerState.timeTracking.currentMap === filter) {
    totalTimeMs += liveMs;
  }
  if (totalTimeMs <= 0) {
    // Reload / key mismatch / clock never split by map: estimate from session timestamps on this map
    totalTimeMs = getMapSessionWallClockSpanMs(filter);
  }
  if (totalTimeMs <= 0) {
    // Last resort: assume this map’s sessions used a fair share of total tracked playtime
    const mapSessions = getMapSessionCount(filter);
    const totalSessions = HuntAnalyzerState.data.sessions.length;
    if (mapSessions > 0 && totalSessions > 0 && allTrackedMs > 0) {
      totalTimeMs = allTrackedMs * (mapSessions / totalSessions);
    }
  }
  return totalTimeMs / MS_PER_HOUR;
}

// Playtime for the active floor filter (plus map filter, if any).
// Battles since floorClockStartedAt are covered by the per-floor clock. Older battles (and
// floor-unknown ones) have no floor clock, so each map's un-attributed time (map clock minus
// its floor clocks) is shared out by the fraction of that map's older battles that match.
function getFloorFilteredTimeMs(
  mapFilter = HuntAnalyzerState.ui.selectedMapFilter,
  floorFilter = HuntAnalyzerState.ui.selectedFloorFilter
) {
  const tt = HuntAnalyzerState.timeTracking;
  const liveMs = getLiveSessionMs();

  let totalMs = 0;
  const floorClockMsByRoom = new Map();
  for (const [key, ms] of tt.floorTimeMs) {
    const parsed = parseFloorTimeKey(key);
    if (!parsed) continue;
    floorClockMsByRoom.set(parsed.roomName, (floorClockMsByRoom.get(parsed.roomName) || 0) + ms);
    if (parsed.floor === floorFilter && (mapFilter === 'ALL' || parsed.roomName === mapFilter)) {
      totalMs += ms;
    }
  }
  if (liveMs > 0 && tt.currentFloor === floorFilter && (mapFilter === 'ALL' || tt.currentMap === mapFilter)) {
    totalMs += liveMs;
  }

  const since = tt.floorClockStartedAt || 0;
  const { legacyByRoom, matchingSessions } = memoizeForSessions(
    `floorLegacy\u0000${mapFilter}\u0000${floorFilter}\u0000${since}`,
    (sessions) => {
      const byRoom = new Map();
      let matching = 0;
      for (const session of sessions) {
        if (!sessionMatchesMapFilter(session, mapFilter)) continue;
        const matches = sessionMatchesFloorFilter(session, floorFilter);
        if (matches) matching++;
        const isLegacy = !(typeof session.timestamp === 'number' && session.timestamp >= since) || !Number.isInteger(session.floor);
        if (!isLegacy) continue;
        const entry = byRoom.get(session.roomName) || { total: 0, matching: 0 };
        entry.total++;
        if (matches) entry.matching++;
        byRoom.set(session.roomName, entry);
      }
      return { legacyByRoom: byRoom, matchingSessions: matching };
    }
  );
  for (const [roomName, { total, matching }] of legacyByRoom) {
    if (matching === 0) continue;
    const untrackedMs = Math.max(0, (tt.mapTimeMs.get(roomName) || 0) - (floorClockMsByRoom.get(roomName) || 0));
    totalMs += untrackedMs * (matching / total);
  }

  if (totalMs <= 0 && matchingSessions > 0) {
    // Last resort: fair share of total tracked playtime by battle count
    const allTrackedMs = tt.accumulatedTimeMs + liveMs;
    const totalSessions = HuntAnalyzerState.data.sessions.length;
    if (totalSessions > 0) totalMs = allTrackedMs * (matchingSessions / totalSessions);
  }
  return totalMs;
}

function getFilteredSessionCount() {
  if (HuntAnalyzerState.ui.selectedMapFilter === "ALL" && HuntAnalyzerState.ui.selectedFloorFilter === "ALL") {
    // session.count is incremented on the 'newGame' event, which can be missed/coalesced
    // when battles clear back-to-back very fast. totals.wins/losses are incremented once
    // per processed serverResults (processSession), so they never lag behind — use whichever
    // is higher so the displayed count can't fall behind the actual processed battle total.
    const fromWinsLosses = (HuntAnalyzerState.totals.wins || 0) + (HuntAnalyzerState.totals.losses || 0);
    return Math.max(HuntAnalyzerState.session.count || 0, fromWinsLosses);
  }
  return getFilteredSessionStats().count;
}

function getFilteredDurationMs(filteredTimeHours = getFilteredTimeHours()) {
  return filteredTimeHours * 60 * 60 * 1000;
}

function smoothHourlyRate(numerator, filteredTimeHours, roundFn = Math.floor) {
  if (filteredTimeHours <= 0) return 0;
  const actualRate = roundFn(numerator / filteredTimeHours);
  return getSmoothedRate(actualRate, getFilteredDurationMs(filteredTimeHours));
}

function calculateSmoothedPanelRates(filteredTimeHours = getFilteredTimeHours()) {
  const goldBreakdown = getFilteredGoldBreakdown();
  return {
    gold: smoothHourlyRate(goldBreakdown.total, filteredTimeHours),
    creature: smoothHourlyRate(HuntAnalyzerState.totals.creatures, filteredTimeHours),
    equipment: smoothHourlyRate(HuntAnalyzerState.totals.equipment, filteredTimeHours, Math.round),
    rune: smoothHourlyRate(HuntAnalyzerState.totals.runes, filteredTimeHours, Math.round),
    staminaSpent: smoothHourlyRate(HuntAnalyzerState.totals.staminaSpent, filteredTimeHours)
  };
}

// The playtime is shown split: battle time and idle time (the total is in their tooltips)
function formatPlaytimeLabel(playtimeText) {
  return `${t('mods.huntAnalyzer.battleTime')}: ${playtimeText}`;
}

function formatIdleLabel(idleText) {
  return `${t('mods.huntAnalyzer.idle')}: ${idleText}`;
}

// Number in the game language, or in `locale` for text in another one (the phone page gets English)
function formatLocaleNumber(value, options, locale) {
  return window.BestiaryModAPI.i18n.formatNumber(value, options, locale);
}

// Rounds to an integer; from 1000 up renders as k (and from 1,000,000 as kk when allowKK) with up to
// one locale-aware fraction digit (only below 10) and no trailing zeros, e.g. 1k, 1,8k, 127k.
function formatScaledInt(value, allowKK, locale) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return String(value);
  const abs = Math.abs(n);
  if (abs < 1000) return String(n);
  const sign = n < 0 ? '-' : '';
  // Compare the k value after rounding, so 999,999 becomes 1kk rather than 1 000k.
  const [divisor, suffix] = allowKK && Math.round(abs / 1000) >= 1000 ? [1000000, 'kk'] : [1000, 'k'];
  const raw = abs / divisor;
  // One decimal only below 10 (1,8k); from 10 up none (127k), so wide numbers stay short.
  const digits = Math.round(raw * 10) / 10 < 10 ? 1 : 0;
  const scaled = formatLocaleNumber(raw, { maximumFractionDigits: digits }, locale);
  return `${sign}${scaled}${suffix}`;
}

function formatCompactInt(value) {
  return formatScaledInt(value, true);
}

/** Format experience values: <1k raw, >=1k as k, >=1,000,000 as kk. */
function formatExpValue(value) {
  return formatScaledInt(value, true);
}

/**
 * Battle EXP from serverResults (number or numeric string). Some builds only set rewardScreen;
 * others may mirror under next. Invalid values return 0.
 */
function parseBattleExpReward(rewardScreen, serverResults) {
  const raw = rewardScreen?.expReward ?? serverResults?.next?.expReward;
  if (raw === undefined || raw === null || raw === '') return 0;
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

/** Sum a session's stored experience without string-concat bugs from legacy saves. */
function sessionStoredExperience(session) {
  const n = Number(session?.experience);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

/** Full integer for tooltips (locale-formatted, no K suffix). */
function formatExactInt(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return String(value);
  return formatLocaleNumber(n);
}

// Whole percent, but never a rounded-up 100% while there are losses (or 0% with wins)
function getWinRatePercent(wins, losses) {
  const total = wins + losses;
  if (total <= 0) return 0;
  const percent = (wins / total) * 100;
  const rounded = Math.round(percent);
  return (rounded === 100 && losses > 0) || (rounded === 0 && wins > 0)
    ? Math.floor(percent * 10) / 10
    : rounded;
}

function formatWinLossLabel(wins, losses, winRate) {
  return `${t('mods.huntAnalyzer.winLoss')}: ${wins}/${losses} (${winRate}%)`;
}

// Stamina line: total spent | spent per hour (net per hour). Recovery is in the tooltip so the line fits
// the panel width. The row's mini icon replaces the label.
function formatStaminaRateLabel(staminaPerHour, netStaminaPerHour) {
  return `${formatCompactInt(HuntAnalyzerState.totals.staminaSpent)} | ${formatCompactInt(staminaPerHour)}/h (${t('mods.huntAnalyzer.net')}: ${netStaminaPerHour > 0 ? '+' : ''}${formatCompactInt(netStaminaPerHour)}/h)`;
}

function formatStaminaRateTooltip(staminaPerHour, netStaminaPerHour, recoveryEfficiency) {
  return `${t('mods.huntAnalyzer.totalStamina')}: ${formatExactInt(HuntAnalyzerState.totals.staminaSpent)}\n${t('mods.huntAnalyzer.staminaPerHour')}: ${formatExactInt(staminaPerHour)} (${t('mods.huntAnalyzer.net')}: ${netStaminaPerHour > 0 ? '+' : ''}${formatExactInt(netStaminaPerHour)}/h) [${recoveryEfficiency}% ${t('mods.huntAnalyzer.recovery')}]\n${t('mods.huntAnalyzer.staminaRateHelp')}`;
}

function setStaminaRateLineElement(element, staminaPerHour, netStaminaPerHour, recoveryEfficiency) {
  if (!element) return;
  setTextIfChanged(element, formatStaminaRateLabel(staminaPerHour, netStaminaPerHour));
  setTitleIfIdle(element, formatStaminaRateTooltip(staminaPerHour, netStaminaPerHour, recoveryEfficiency));
}

// =======================
// 2.8. Performance Caching & Event Handlers
// =======================
const equipmentCache = new Map();
const monsterCache = new Map();
const itemInfoCache = new Map();

// Cleanup references
let boardSubscription = null;
let modeMapSubscription = null;
let updateIntervalId = null;
let autoSaveIntervalId = null;
let mapDebugLastLogTime = 0;
let mapDebugLogCount = 0;
// Pending one-shot timers; each id removes itself when it fires, cleanup() clears the rest.
const pendingTimeoutIds = new Set();

function scheduleTrackedTimeout(callback, delayMs = 0) {
  const id = setTimeout(() => {
    pendingTimeoutIds.delete(id);
    callback();
  }, delayMs);
  pendingTimeoutIds.add(id);
  return id;
}

function clearTrackedTimeouts() {
  pendingTimeoutIds.forEach((id) => clearTimeout(id));
  pendingTimeoutIds.clear();
}

const HUNT_ANALYZER_ANALYSIS_BLOCKING_MODS = ['Board Analyzer'];
const HUNT_ANALYZER_ANALYSIS_HIDDEN_ATTR = 'data-ba-analysis-panel-hidden';
let huntAnalyzerPausedForAnalysis = false;
let huntAnalyzerAnalysisCoordinationUnsubscribe = null;
let huntAnalyzerAnalysisCoordinationSetupTimer = null;
let huntAnalyzerPausedUpdateInterval = false;
let huntAnalyzerPausedAutoSaveInterval = false;

// (Re)starts the 30s auto-save while persistence is on; returns whether it is running.
function startAutoSaveInterval() {
  if (autoSaveIntervalId) {
    clearInterval(autoSaveIntervalId);
    autoSaveIntervalId = null;
  }
  if (!HuntAnalyzerState.settings.persistData) return false;
  autoSaveIntervalId = setInterval(() => {
    if (HuntAnalyzerState.data.sessions.length > 0) {
      saveHuntAnalyzerData();
    }
  }, CONFIG.AUTO_SAVE_INTERVAL);
  return true;
}

function isHuntAnalyzerAnalysisBlockingActive() {
  if (!window.ModCoordination) return false;
  return HUNT_ANALYZER_ANALYSIS_BLOCKING_MODS.some((name) => window.ModCoordination.isModActive(name));
}

function pauseHuntAnalyzerForAnalysis() {
  if (huntAnalyzerPausedForAnalysis) return;
  huntAnalyzerPausedForAnalysis = true;
  console.debug('[Hunt Analyzer] Board Analyzer active - pausing panel updates and tracking');

  huntAnalyzerPausedUpdateInterval = !!updateIntervalId;
  if (updateIntervalId) {
    clearInterval(updateIntervalId);
    updateIntervalId = null;
  }
  huntAnalyzerPausedAutoSaveInterval = !!autoSaveIntervalId;
  if (autoSaveIntervalId) {
    clearInterval(autoSaveIntervalId);
    autoSaveIntervalId = null;
  }
  try {
    if (typeof stopInternalClock === 'function') {
      stopInternalClock();
    }
  } catch (_) { /* ignore */ }

  const panel = document.getElementById(PANEL_ID);
  if (panel && panel.getAttribute(HUNT_ANALYZER_ANALYSIS_HIDDEN_ATTR) !== '1') {
    panel.setAttribute(HUNT_ANALYZER_ANALYSIS_HIDDEN_ATTR, '1');
    panel.style.setProperty('display', 'none', 'important');
  }
}

function resumeHuntAnalyzerAfterAnalysis() {
  if (!huntAnalyzerPausedForAnalysis) return;
  huntAnalyzerPausedForAnalysis = false;
  console.debug('[Hunt Analyzer] Analysis finished - resuming Hunt Analyzer');

  const panel = document.getElementById(PANEL_ID);
  if (panel?.getAttribute(HUNT_ANALYZER_ANALYSIS_HIDDEN_ATTR) === '1') {
    panel.style.removeProperty('display');
    panel.removeAttribute(HUNT_ANALYZER_ANALYSIS_HIDDEN_ATTR);
  }

  if (panel && huntAnalyzerPausedUpdateInterval && !updateIntervalId) {
    updateIntervalId = setInterval(updatePanelDisplay, 1000);
  }
  if (panel && huntAnalyzerPausedAutoSaveInterval && !autoSaveIntervalId) {
    startAutoSaveInterval();
  }
  huntAnalyzerPausedUpdateInterval = false;
  huntAnalyzerPausedAutoSaveInterval = false;
  if (panel) {
    try {
      updatePanelDisplay();
    } catch (_) { /* ignore */ }
  }
}

function handleHuntAnalyzerAnalysisCoordination() {
  try {
    const blocking = isHuntAnalyzerAnalysisBlockingActive();
    if (blocking && !huntAnalyzerPausedForAnalysis) {
      pauseHuntAnalyzerForAnalysis();
    } else if (!blocking && huntAnalyzerPausedForAnalysis) {
      resumeHuntAnalyzerAfterAnalysis();
    }
  } catch (error) {
    console.error('[Hunt Analyzer] Error in Board Analyzer coordination:', error);
  }
}

function setupHuntAnalyzerAnalysisCoordination() {
  if (huntAnalyzerAnalysisCoordinationUnsubscribe) return;
  if (!window.ModCoordination) {
    if (huntAnalyzerAnalysisCoordinationSetupTimer) clearTimeout(huntAnalyzerAnalysisCoordinationSetupTimer);
    huntAnalyzerAnalysisCoordinationSetupTimer = setTimeout(setupHuntAnalyzerAnalysisCoordination, 500);
    return;
  }
  huntAnalyzerAnalysisCoordinationSetupTimer = null;
  try {
    huntAnalyzerAnalysisCoordinationUnsubscribe = window.ModCoordination.on('modActiveChanged', (data) => {
      if (HUNT_ANALYZER_ANALYSIS_BLOCKING_MODS.includes(data.modName)) {
        handleHuntAnalyzerAnalysisCoordination();
      }
    });
    handleHuntAnalyzerAnalysisCoordination();
  } catch (error) {
    console.error('[Hunt Analyzer] Analysis coordination setup failed:', error);
  }
}

function teardownHuntAnalyzerAnalysisCoordination(options = {}) {
  if (huntAnalyzerAnalysisCoordinationSetupTimer) {
    clearTimeout(huntAnalyzerAnalysisCoordinationSetupTimer);
    huntAnalyzerAnalysisCoordinationSetupTimer = null;
  }
  if (huntAnalyzerAnalysisCoordinationUnsubscribe) {
    try {
      huntAnalyzerAnalysisCoordinationUnsubscribe();
    } catch (_) { /* ignore */ }
    huntAnalyzerAnalysisCoordinationUnsubscribe = null;
  }
  if (options.restore !== false && huntAnalyzerPausedForAnalysis) {
    resumeHuntAnalyzerAfterAnalysis();
  } else {
    huntAnalyzerPausedForAnalysis = false;
  }
}

let panelControls = null; // window.BAPanel handle: drag, resize, keep-in-viewport
let documentClickHandler = null;
let beforeUnloadHandler = null;
let visibilityChangeHandler = null;
let pageHideHandler = null;
let translationEventHandler = null;
let persistenceSaveDebounceTimeoutId = null;
let huntAnalyzerOriginalFetch = null;
let huntAnalyzerFetchWrapper = null;
let huntAnalyzerNewGameUnsubscribe = null;
const huntAnalyzerPendingCreatureSellEvents = [];
const huntAnalyzerPendingDisenchantDustEvents = [];
// Unmatched sell/disenchant events are kept for a later battle, but only the newest few.
const HUNT_ANALYZER_MAX_PENDING_EVENTS = 50;
let huntAnalyzerLastObservedPlantGold = null;
let huntAnalyzerPlantCollectBurstTimeoutId = null;
const HUNT_ANALYZER_PLANT_COLLECT_BURST_MS = 12000;
const DRAGON_PLANT_COLLECT_BONUS_RATE = 0.05;

// Player's max stamina read from the header (Supreme potions refill to it), capped at 360.
// Read when a Supreme potion drops rather than once at load, when the header may not exist yet.
function getPlayerMaxStamina() {
    try {
        const staminaSpans = document.querySelector('[title="Stamina"]')?.querySelectorAll('span span');
        const maxStamina = staminaSpans?.length >= 2
            ? parseInt(staminaSpans[1].textContent.trim().replace('/', ''), 10)
            : NaN;
        return Number.isNaN(maxStamina) ? 360 : Math.min(maxStamina, 360);
    } catch (error) {
        console.error('[Hunt Analyzer] Error getting max stamina:', error);
        return 360;
    }
}

// Initialize persistence system
// Inject styles after state is defined 
injectHuntAnalyzerStyles();
loadHuntAnalyzerSettings();
loadHuntAnalyzerState();

// Ensure map/floor filters are set to "ALL" on initialization
HuntAnalyzerState.ui.selectedMapFilter = "ALL";
HuntAnalyzerState.ui.selectedFloorFilter = "ALL";

// Do not resume live timing after reload; require a fresh newGame or autoplay session
HuntAnalyzerState.timeTracking.liveSegmentStartMs = 0;
HuntAnalyzerState.timeTracking.awaitingFirstBattle = true;

// Clock stays idle until the first newGame; panel display still updates every second


// =======================
// 2.10. Data Persistence System
// =======================

// Loot tile with several rarities: item name, then one rarity-coloured line per rarity
function setLootTierTooltip(visual, data) {
    visual.removeAttribute('title');
    visual.dataset.haTipLines = '1';
    visual._haTipLines = [
        { text: getLootTileName(data) },
        ...data.parts.map((part) => ({
            text: `${getLootRarityText(part) || `Rarity ${part.rarity}`}${part.isEquipment && part.stat ? ` (${String(part.stat).toUpperCase()})` : ''}: ${formatExactInt(part.count || 1)}`,
            rarity: part.rarity || 0
        }))
    ];
}

// One tooltip look for the whole panel. Elements keep setting plain `title`s (or `_haTipLines` for
// rarity-coloured lines); the panel's delegated mouseover swaps the native tooltip for ours.
const HUNT_TOOLTIP_ID = 'ha-tooltip';
const HUNT_TOOLTIP_SELECTOR = '[title], [data-ha-tip], [data-ha-tip-lines]';
let huntTooltipAnchor = null;
let huntTooltipPointer = null;
let huntTooltipShown = ''; // the lines on screen, to skip a redraw when they are the same

function hideHuntTooltip() {
    huntTooltipAnchor = null;
    document.getElementById(HUNT_TOOLTIP_ID)?.remove();
}

// lines: [{ text, rarity?, color? }] where rarity colours the line with the game's text-rarity class, color with any CSS colour
function showHuntTooltip(anchor, lines) {
    document.getElementById(HUNT_TOOLTIP_ID)?.remove();
    huntTooltipShown = JSON.stringify(lines);
    const tooltip = document.createElement('div');
    tooltip.id = HUNT_TOOLTIP_ID;
    tooltip.className = `${window.BAPanelStyle.classes.inset} pixel-font-14 text-whiteRegular`;
    tooltip.style.cssText = 'position: fixed; z-index: 10000; pointer-events: none; padding: 4px 6px; max-width: 280px; white-space: pre-wrap;';
    for (const { text, rarity, color } of lines) {
        const line = document.createElement('div');
        if (rarity) line.className = `text-rarity-${rarity}`;
        if (color) line.style.color = color;
        line.textContent = text;
        tooltip.appendChild(line);
    }
    document.body.appendChild(tooltip);
    const rect = anchor.getBoundingClientRect();
    const width = tooltip.offsetWidth;
    const height = tooltip.offsetHeight;
    const left = Math.max(4, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 4));
    const top = rect.bottom + 4 + height > window.innerHeight ? Math.max(4, rect.top - height - 4) : rect.bottom + 4;
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
}

// A tile rebuilt under a resting pointer gets no mouseover, so its native `title` would show: move every
// title in the new cell over to our tooltip text straight away.
function moveNativeTitlesToHuntTooltip(root) {
    for (const element of [root, ...root.querySelectorAll('[title]')]) {
        if (!element.hasAttribute('title')) continue;
        element.dataset.haTip = element.getAttribute('title');
        element.removeAttribute('title');
    }
}

function getHuntTooltipLines(anchor) {
    if (anchor._haTipLines) return anchor._haTipLines;
    if (anchor._haRate) return [{ text: getDropRateTooltip(anchor._haRate.dropBattles, anchor._haRate.battles) }];
    if (anchor.hasAttribute('title')) {
        anchor.dataset.haTip = anchor.getAttribute('title');
        anchor.removeAttribute('title');
    }
    const text = anchor.dataset.haTip;
    return text ? text.split('\n').map((line) => ({ text: line })) : null;
}

// After a re-render: measuring the tooltip forces a page layout, so an unmoved anchor keeps its tooltip unless
// the text changed. Otherwise show it again for whatever is under the pointer now.
function refreshHuntTooltip(tilesMoved) {
    const anchor = huntTooltipAnchor;
    if (!anchor) return;
    if (anchor.isConnected && !(tilesMoved && anchor.closest('#mod-loot-display, #mod-creature-drop-display, .ha-map-drops'))) {
        const lines = getHuntTooltipLines(anchor);
        if (lines && JSON.stringify(lines) !== huntTooltipShown) showHuntTooltip(anchor, lines);
        return;
    }
    hideHuntTooltip();
    restoreHuntTooltip();
}

function restoreHuntTooltip() {
    if (!huntTooltipPointer) return;
    const panel = document.getElementById(PANEL_ID);
    const anchor = document.elementFromPoint(huntTooltipPointer.x, huntTooltipPointer.y)?.closest?.(HUNT_TOOLTIP_SELECTOR);
    if (!panel || !anchor || !panel.contains(anchor)) return;
    const lines = getHuntTooltipLines(anchor);
    if (!lines) return;
    huntTooltipAnchor = anchor;
    showHuntTooltip(anchor, lines);
}

function onHuntPanelMouseOver(event) {
    const panel = event.currentTarget;
    huntTooltipPointer = { x: event.clientX, y: event.clientY };
    const anchor = event.target.closest?.(HUNT_TOOLTIP_SELECTOR);
    if (anchor === huntTooltipAnchor) {
        if (anchor && anchor.hasAttribute('title')) getHuntTooltipLines(anchor);
        return;
    }
    if (!anchor || !panel.contains(anchor)) {
        hideHuntTooltip();
        return;
    }
    const lines = getHuntTooltipLines(anchor);
    if (!lines) {
        hideHuntTooltip();
        return;
    }
    huntTooltipAnchor = anchor;
    showHuntTooltip(anchor, lines);
}

function getCreaturePortraitSrc({ gameId, isShiny }) {
    return window.creatureDatabase?.getMonsterPortraitUrl(gameId, isShiny) || `/assets/portraits/${gameId}${isShiny ? '-shiny' : ''}.png`;
}

// Function to create inventory-style creature portrait like the game does
function createInventoryStyleCreaturePortrait(creatureData) {
    const containerSlot = createContainerSlot('34px', 'container-slot surface-darker relative flex items-center justify-center overflow-hidden');
    // Same as the Cyclopedia owned-creature tiles: frame colour from the gene total
    containerSlot.appendChild(createRarityBorder(creatureData.tierLevel || 1));

    const img = document.createElement('img');
    img.src = getCreaturePortraitSrc(creatureData);
    img.alt = creatureData.originalName;
    img.className = 'pixelated ml-auto';
    img.style.cssText = 'width:32px;height:32px;object-fit:contain;';
    containerSlot.appendChild(img);
    // Same count badge as the item slots
    containerSlot.appendChild(createCountOverlay(creatureData.count || 1));

    // Tier lines in rarity colours (the section header already says sealed/shiny, the tile the count);
    // a tile with several tiers lists each one.
    containerSlot.dataset.haTipLines = '1';
    containerSlot._haTipLines = (creatureData.parts || [creatureData]).map((part) => ({
        text: `${part.tierName}: ${formatExactInt(part.count || 1)}`,
        rarity: part.tierLevel || 1
    }));
    
    if (creatureData.isShiny) {
        const shinyIcon = document.createElement('img');
        shinyIcon.src = '/assets/icons/shiny-star.png';
        shinyIcon.alt = t('mods.huntAnalyzer.shiny');
        shinyIcon.style.cssText = 'position: absolute; bottom: 1px; right: 0; z-index: 3; image-rendering: pixelated;';
        containerSlot.appendChild(shinyIcon);
    }

    if (creatureData.isSealed) {
        const sealedIcon = document.createElement('img');
        sealedIcon.src = SEALED_ICON_SRC;
        sealedIcon.className = 'tier-stars pixelated absolute right-0 top-0 z-2 opacity-75';
        sealedIcon.alt = t('mods.huntAnalyzer.sealed');
        sealedIcon.style.filter = 'drop-shadow(black 0px 0px 1px)';
        containerSlot.appendChild(sealedIcon);
    }
    
    return containerSlot;
}

const EXPAND_ALL_ID = 'mod-expand-all';

function getConsolidatedLootAndCreatures() {
    return [
        consolidateLootEntries(Array.from(HuntAnalyzerState.data.aggregatedLoot.values())),
        consolidateCreatureEntries(Array.from(HuntAnalyzerState.data.aggregatedCreatures.values()))
    ];
}

function savePanelSetting(key, value) {
    HuntAnalyzerState.settings[key] = value;
    try {
        const saved = JSON.parse(localStorage.getItem(HUNT_ANALYZER_SETTINGS_KEY) || '{}');
        saved[key] = value;
        localStorage.setItem(HUNT_ANALYZER_SETTINGS_KEY, JSON.stringify(saved));
    } catch (error) {
        console.warn(`[Hunt Analyzer] Could not save ${key}:`, error);
    }
}

// Search-bar button: shows every tier of every item and creature as its own tile, or folds each into one
// tile. Hidden while nothing has more than one tier.
function refreshExpandAllButton(consolidatedLoot, consolidatedCreatures) {
    const button = document.getElementById(EXPAND_ALL_ID);
    if (!button) return;
    const hasTiers = [...consolidatedLoot, ...consolidatedCreatures].some((entry) => entry.parts);
    const allOpen = !HuntAnalyzerState.settings.collapseTiers;
    button.style.display = hasTiers ? '' : 'none';
    button.textContent = t(allOpen ? 'common.collapse' : 'common.expand');
    button.dataset.haTip = t(allOpen ? 'mods.huntAnalyzer.collapseAllCreatures' : 'mods.huntAnalyzer.expandAllCreatures');
}

function createExpandAllButton() {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = EXPAND_ALL_ID;
    button.className = `${window.BAPanelStyle.classes.button} shrink-0`;
    button.style.display = 'none';
    button.style.marginLeft = '4px';
    button.addEventListener('click', () => {
        savePanelSetting('collapseTiers', !HuntAnalyzerState.settings.collapseTiers);
        renderAllSessions();
    });
    return button;
}

// Outfit and mount sheets for a card id; null for other categories. Same sources Better Codex draws from
// (these four outfit sheets live in the game's PNG override folder).
const CARD_ART_OVERRIDE_OUTFITS = new Set([145, 149, 1210, 1211]);
function getCardArtUrl(category, id) {
    if (category === 'mount') return `/assets/playerMount/${id}.webp`;
    if (category === 'outfit') {
        return CARD_ART_OVERRIDE_OUTFITS.has(id) ? `/assets/playerOutfitOverride/${id}.png` : `/assets/playerOutfit/${id}.webp`;
    }
    return null;
}

// Codex card art: the sheet unscaled in a clipped 32px window, moved so the visible art is centred, as the Codex slot
// draws it. An outfit sheet's left half is the outfit (the right half is the colour mask).
function drawCardArt(canvas, url, isOutfit) {
    const art = new Image();
    art.onload = () => {
        try {
            const width = isOutfit ? Math.floor(art.width / 2) : art.width;
            canvas.width = width;
            canvas.height = art.height;
            const context = canvas.getContext('2d', { willReadFrequently: true });
            context.drawImage(art, 0, 0, width, art.height, 0, 0, width, art.height);
            const data = context.getImageData(0, 0, width, art.height).data;
            let left = width, top = art.height, right = -1, bottom = -1;
            for (let y = 0; y < art.height; y++) {
                for (let x = 0; x < width; x++) {
                    if (!data[4 * (y * width + x) + 3]) continue;
                    left = Math.min(left, x); right = Math.max(right, x);
                    top = Math.min(top, y); bottom = Math.max(bottom, y);
                }
            }
            if (right < 0) {
                console.warn('[Hunt Analyzer] Card art is fully transparent:', url);
                return;
            }
            canvas.style.translate = `${Math.round((width - left - right - 1) / 2)}px ${Math.round((art.height - top - bottom - 1) / 2)}px`;
        } catch (error) {
            console.warn('[Hunt Analyzer] Card art failed:', url, error);
        }
    };
    art.onerror = () => console.warn('[Hunt Analyzer] Card art did not load:', url);
    art.src = url;
}

// Foil frame, hover text, count badge and drop-rate badge shared by every loot tile.
function finishLootSlot(slot, itemData) {
    if (isFoilCard(itemData)) {
        const border = slot.querySelector('.has-rarity');
        border?.classList.replace('has-rarity', 'rarity-foil');
        border?.removeAttribute('data-rarity');
    }
    slot.title = `${getLootTileName(itemData)}: ${formatExactInt(itemData.count || 1)}`;
    slot.appendChild(createCountOverlay(itemData.count));
    return slot;
}

// Outfit and mount card tile, built like the Codex slot: a 34px slot with a clipped 32px art window under the frame (z-1).
function createCardPortrait(itemData) {
    const [, category, id] = /^(\w+)-card-(\d+)$/.exec(String(itemData.spriteId)) || [];
    const containerSlot = createContainerSlot('34px');
    containerSlot.appendChild(createRarityBorder(itemData.rarity || 4));
    const artUrl = getCardArtUrl(category, Number(id));
    if (artUrl) {
        const canvas = document.createElement('canvas');
        canvas.className = 'pixelated';
        canvas.style.cssText = 'position:relative;image-rendering:pixelated;';
        const artWindow = document.createElement('div');
        artWindow.style.cssText = 'position:absolute;inset:0;display:grid;grid-template-columns:32px;grid-template-rows:32px;place-content:center;place-items:center;overflow:hidden;pointer-events:none;';
        artWindow.appendChild(canvas);
        containerSlot.appendChild(artWindow);
        drawCardArt(canvas, artUrl, category === 'outfit');
    } else {
        console.warn('[Hunt Analyzer] Card has no art source:', itemData.spriteId);
    }
    return finishLootSlot(containerSlot, itemData);
}

// Loot tile: game item sprite for numeric sprite ids, Codex art for outfit/mount cards, else a plain icon image.
function createInventoryStyleItemPortrait(itemData) {
    const numericSprite = isNumericHuntSpriteId(itemData.spriteId);
    // Backpack cards are the backpack's own item sprite; outfit and mount cards draw their Codex art
    if (itemData.isCard && !numericSprite) return createCardPortrait(itemData);
    if (numericSprite) {
        const slot = createItemSprite(itemData.spriteId, itemData.originalName, itemData.rarity || 1, itemData.stat);
        if (itemData.isCard) {
            // The game draws a card's frame over its art, unlike an item's
            slot.querySelector('.has-rarity').classList.remove('has-rarity');
            slot.appendChild(createRarityBorder(itemData.rarity || 1));
        }
        return finishLootSlot(slot, itemData);
    }
    const containerSlot = createContainerSlot('34px');
    containerSlot.appendChild(createRarityBorder(itemData.rarity || 1));
    const img = document.createElement('img');
    img.src = itemData.src || itemData.spriteSrc || '/assets/icons/quest-blip.png';
    img.alt = itemData.originalName;
    img.style.cssText = 'width:100%;height:100%;max-width:34px;max-height:34px;object-fit:contain;image-rendering:pixelated;border-radius:3px;';
    containerSlot.appendChild(img);
    return finishLootSlot(containerSlot, itemData);
}

// Primary stat of an equipment definition from state.utils.getEquipment().
function getEquipmentStatFromData(equipData) {
    if (equipData?.metadata?.stat) return equipData.metadata.stat;
    if (equipData?.stats?.length > 0) return equipData.stats[0].type;
    return null;
}

function logPersistenceOperation(operation, success = true) {
    if (!success) {
        console.error(`[Hunt Analyzer] Persistence: ${operation} failed`);
    }
}

// Clean session data for persistence: drop DOM visuals and nonessential fields (see slim* helpers).
function cleanSessionData(sessions) {
    return sessions.map(session => {
        const capturedCreatureSellValues = Array.isArray(session.capturedCreatureSellValues)
            ? session.capturedCreatureSellValues
                .map((entry) => ({
                    monsterId: typeof entry?.monsterId === 'string' ? entry.monsterId : null,
                    goldValue: Math.max(0, Math.floor(Number(entry?.goldValue) || 0)),
                    dustValue: Math.max(0, Math.floor(Number(entry?.dustValue) || 0))
                }))
                .filter((entry) => entry.goldValue > 0 || entry.dustValue > 0)
            : [];
        const capturedDisenchantDustValues = Array.isArray(session.capturedDisenchantDustValues)
            ? session.capturedDisenchantDustValues
                .map((entry) => ({
                    equipmentId: typeof entry?.equipmentId === 'string' ? entry.equipmentId : null,
                    dustValue: Math.max(0, Math.floor(Number(entry?.dustValue) || 0))
                }))
                .filter((entry) => entry.dustValue > 0)
            : [];
        return {
            message: session.message,
            roomId: session.roomId,
            roomName: session.roomName,
            floor: typeof session.floor === 'number' ? session.floor : null,
            isBoosted: typeof session.isBoosted === 'boolean' ? session.isBoosted : null,
            ...(session.kingPool ? { kingPool: session.kingPool } : {}),
            ...(typeof session.gameTicks === 'number' ? { gameTicks: session.gameTicks } : {}),
            timestamp: session.timestamp,
            battleMs: typeof session.battleMs === 'number' ? session.battleMs : null,
            idleBeforeMs: typeof session.idleBeforeMs === 'number' ? session.idleBeforeMs : null,
            staminaSpent: session.staminaSpent,
            staminaRecovered: session.staminaRecovered,
            experience: sessionStoredExperience(session),
            victory: session.victory,
            gold: Math.max(0, Math.floor(Number(session.gold) || 0)),
            dust: Math.max(0, Math.floor(Number(session.dust) || 0)),
            capturedCreatureSellValues,
            capturedDisenchantDustValues,
            loot: (session.loot || []).map(slimLootItemForPersistence),
            creatures: (session.creatures || []).map(slimCreatureForPersistence)
        };
    });
}

/** Only known counter fields — avoids persisting stray props (e.g. legacy render-only `loot`). */
function buildHuntAnalyzerManifestPayload() {
    const mapTimeMsArray = Array.from(HuntAnalyzerState.timeTracking.mapTimeMs.entries());
    return {
        totals: getTotalsSnapshot(),
        session: HuntAnalyzerState.session,
        timeTracking: {
            currentMap: HuntAnalyzerState.timeTracking.currentMap,
            accumulatedTimeMs: HuntAnalyzerState.timeTracking.accumulatedTimeMs,
            mapTimeMs: mapTimeMsArray,
            currentFloor: HuntAnalyzerState.timeTracking.currentFloor,
            floorTimeMs: Array.from(HuntAnalyzerState.timeTracking.floorTimeMs.entries()),
            floorClockStartedAt: HuntAnalyzerState.timeTracking.floorClockStartedAt,
            liveSegmentStartMs: 0
        }
    };
}

function openHuntAnalyzerIndexedDb() {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
            reject(new Error('IndexedDB unavailable'));
            return;
        }
        const request = indexedDB.open(HUNT_ANALYZER_IDB_NAME, HUNT_ANALYZER_IDB_VERSION);
        request.onerror = () => reject(request.error || new Error('IndexedDB open failed'));
        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(HUNT_ANALYZER_IDB_STORE)) {
                const store = db.createObjectStore(HUNT_ANALYZER_IDB_STORE, { keyPath: 'id', autoIncrement: true });
                store.createIndex('timestamp', 'timestamp', { unique: false });
                store.createIndex('roomName', 'roomName', { unique: false });
            }
        };
        request.onsuccess = () => resolve(request.result);
    });
}

function sortSessionsByTimestampAsc(sessions) {
    return [...sessions].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
}

function limitSessionsNewestFirst(sessions, maxCount = MAX_SESSIONS_TO_KEEP) {
    if (sessions.length <= maxCount) return sessions;
    return [...sessions]
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
        .slice(0, maxCount);
}

/** Trim in-memory sessions to MAX_SESSIONS_TO_KEEP (newest first). Returns number removed. */
function applySessionCapToState() {
    const before = HuntAnalyzerState.data.sessions.length;
    if (before <= MAX_SESSIONS_TO_KEEP) {
        return 0;
    }
    HuntAnalyzerState.data.sessions = limitSessionsNewestFirst(HuntAnalyzerState.data.sessions);
    const prunedCount = before - HuntAnalyzerState.data.sessions.length;
    console.log(`[Hunt Analyzer] Pruned ${prunedCount} old sessions (kept ${HuntAnalyzerState.data.sessions.length} most recent)`);
    return prunedCount;
}

// Routine saves rewrite only the newest rows. Row ids ascend in array order after a full replace, so
// the last N rows are the last N sessions. Anything that breaks that assumption (other array, prune,
// load, import) drops `ref` and the next save is a full replace.
const IDB_TAIL_REWRITE = 25;
const IDB_FULL_REWRITE_EVERY = 40;
let _idbSync = { ref: null, count: 0, tailSaves: 0 };

async function idbRewriteSessionTail(sessions, syncedCount, endIndex) {
    const from = Math.max(0, syncedCount - IDB_TAIL_REWRITE);
    const toDelete = syncedCount - from;
    const rows = cleanSessionData(sessions.slice(from, endIndex));
    const db = await openHuntAnalyzerIndexedDb();
    await new Promise((resolve, reject) => {
        const tx = db.transaction(HUNT_ANALYZER_IDB_STORE, 'readwrite');
        const store = tx.objectStore(HUNT_ANALYZER_IDB_STORE);
        const addRows = () => {
            for (const session of rows) {
                const row = { ...session };
                delete row.id;
                store.add(row);
            }
        };
        let remaining = toDelete;
        const req = store.openCursor(null, 'prev');
        req.onsuccess = (event) => {
            const cursor = event.target.result;
            if (cursor && remaining > 0) {
                remaining--;
                cursor.delete();
                cursor.continue();
            } else {
                addRows(); // after the deletes, so the cursor never sees the new rows
            }
        };
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error || new Error('IndexedDB write failed')); };
        tx.onabort = () => { db.close(); reject(tx.error || new Error('IndexedDB transaction aborted')); };
    });
}

// Rows cleaned and queued per task during a full replace, so a long history never blocks the page.
const IDB_REPLACE_BATCH = 250;

// Takes raw sessions. Every batch belongs to one transaction: a failed or interrupted write keeps the old rows.
async function idbReplaceAllSessions(sessions) {
    if (!_idbAvailable) return;
    _idbSync = { ref: null, count: 0, tailSaves: 0 };
    const limited = limitSessionsNewestFirst(sessions).slice(); // battles pushed mid-write wait for the next save
    const db = await openHuntAnalyzerIndexedDb();
    let longestBatchMs = 0;
    await new Promise((resolve, reject) => {
        const tx = db.transaction(HUNT_ANALYZER_IDB_STORE, 'readwrite');
        const store = tx.objectStore(HUNT_ANALYZER_IDB_STORE);
        let next = 0;
        // Runs only from request callbacks: an exception there aborts the transaction, clear included.
        const addBatch = () => {
            const batchStart = performance.now();
            const rows = cleanSessionData(limited.slice(next, next + IDB_REPLACE_BATCH));
            next += rows.length;
            let lastAdd = null;
            for (const row of rows) lastAdd = store.add(row);
            if (lastAdd && next < limited.length) lastAdd.onsuccess = addBatch;
            longestBatchMs = Math.max(longestBatchMs, performance.now() - batchStart);
        };
        store.clear().onsuccess = addBatch;
        tx.oncomplete = () => {
            db.close();
            resolve();
        };
        tx.onerror = () => {
            db.close();
            reject(tx.error || new Error('IndexedDB write failed'));
        };
        tx.onabort = () => {
            db.close();
            reject(tx.error || new Error('IndexedDB transaction aborted'));
        };
    });
    return longestBatchMs; // longest single main-thread block while queuing rows
}

async function idbLoadAllSessions() {
    if (!_idbAvailable) return [];
    const db = await openHuntAnalyzerIndexedDb();
    try {
        const rows = await new Promise((resolve, reject) => {
            const tx = db.transaction(HUNT_ANALYZER_IDB_STORE, 'readonly');
            const req = tx.objectStore(HUNT_ANALYZER_IDB_STORE).getAll();
            req.onsuccess = () => resolve(req.result || []);
            req.onerror = () => reject(req.error || new Error('IndexedDB read failed'));
            tx.onerror = () => reject(tx.error);
        });
        return sortSessionsByTimestampAsc(rows.map((row) => {
            const { id, ...session } = row;
            // Battles saved before 5.9.5 hold the token's key as its name
            for (const item of session.loot || []) item.originalName = EVENT_TOKEN_NAMES[item.originalName] || item.originalName;
            return session;
        }));
    } finally {
        db.close();
    }
}

async function idbClearAllSessions() {
    if (!_idbAvailable) return;
    const db = await openHuntAnalyzerIndexedDb();
    await new Promise((resolve, reject) => {
        const tx = db.transaction(HUNT_ANALYZER_IDB_STORE, 'readwrite');
        tx.objectStore(HUNT_ANALYZER_IDB_STORE).clear();
        tx.oncomplete = () => {
            db.close();
            resolve();
        };
        tx.onerror = () => {
            db.close();
            reject(tx.error);
        };
    });
}

// Save and grid redraw timings for the Mod Settings debugger report: the newest, and the slowest since load so
// an old stall can still be matched by time.
const TIMING_KEEP = 8;
const _saveTimings = { recent: [], slowest: [] };
const _gridTimings = { recent: [], slowest: [] };

function recordTiming(timings, label, cost, text) {
    console.debug(`[Hunt Analyzer] ${label}: ${text}`);
    const sample = { ts: Date.now(), cost, text };
    timings.recent = [...timings.recent, sample].slice(-TIMING_KEEP);
    timings.slowest = [...timings.slowest, sample].sort((a, b) => b.cost - a.cost).slice(0, TIMING_KEEP);
}

function recordSaveTiming(kind, battles, manifestMs, blockedMs, longestBatchMs = 0) {
    const text = `${kind} rewrite, ${battles} battles, manifest ${manifestMs.toFixed(1)}ms, ` +
        `blocked ${blockedMs.toFixed(1)}ms` + (kind === 'full' ? `, longest batch ${longestBatchMs.toFixed(1)}ms` : '');
    recordTiming(_saveTimings, 'Save timing', Math.max(blockedMs, longestBatchMs), text);
}

function huntAnalyzerPerfReport() {
    const rows = (samples) => samples.map((s) => `  ${new Date(s.ts).toISOString()} ${s.text}`).join('\n');
    return [['saves', _saveTimings], ['grid redraws', _gridTimings]]
        .filter(([, timings]) => timings.recent.length)
        .map(([name, timings]) => `[Hunt Analyzer] newest ${name}\n${rows(timings.recent)}\n` +
            `[Hunt Analyzer] slowest ${name} since load\n${rows(timings.slowest)}`)
        .join('\n');
}

async function saveHuntAnalyzerDataAsync() {
    if (_persistenceLoadFailed) {
        console.warn('[Hunt Analyzer] Skipping save — previous load failed. This prevents overwriting recoverable data.');
        return;
    }
    if (!_persistenceLoadComplete) {
        return;
    }

    try {
        // Timings for the save that can land in a battle-end stall: everything up to the first await
        // runs in one task.
        const saveStart = performance.now();
        snapshotIntoTotals();
        const beforePrune = HuntAnalyzerState.data.sessions.length;
        const prunedInMemory = applySessionCapToState();

        const sessionsRef = HuntAnalyzerState.data.sessions;
        const manifest = buildHuntAnalyzerManifestPayload();

        localStorage.setItem(HUNT_ANALYZER_STORAGE_KEY, JSON.stringify(manifest));
        const manifestMs = performance.now() - saveStart;

        if (_idbAvailable) {
            try {
                const sync = _idbSync;
                const savedLength = sessionsRef.length; // sessions pushed mid-write are not saved yet
                const canTail = prunedInMemory === 0
                    && sync.ref === sessionsRef
                    && sync.count > 0
                    && sessionsRef.length >= sync.count
                    && sync.tailSaves < IDB_FULL_REWRITE_EVERY;
                if (canTail) {
                    const syncedCount = sync.count;
                    _idbSync = { ref: null, count: 0, tailSaves: 0 }; // stays invalid if the write fails
                    const write = idbRewriteSessionTail(sessionsRef, syncedCount, savedLength);
                    const blockedMs = performance.now() - saveStart;
                    await write;
                    recordSaveTiming('tail', savedLength, manifestMs, blockedMs);
                    _idbSync = { ref: sessionsRef, count: savedLength, tailSaves: sync.tailSaves + 1 };
                } else {
                    const write = idbReplaceAllSessions(sessionsRef);
                    const blockedMs = performance.now() - saveStart;
                    const longestBatchMs = await write;
                    recordSaveTiming('full', savedLength, manifestMs, blockedMs, longestBatchMs);
                    _idbSync = { ref: sessionsRef, count: savedLength, tailSaves: 0 };
                }
                if (prunedInMemory > 0) {
                    showSaveWarning(getStoragePrunedWarning(
                        HuntAnalyzerState.data.sessions.length,
                        beforePrune
                    ));
                }
            } catch (idbError) {
                console.error('[Hunt Analyzer] IndexedDB save failed:', idbError);
                _consecutiveSaveFailures++;
                showSaveWarning(`${t('mods.huntAnalyzer.saveFailedIndexedDb')}${getHuntAnalyzerStorageResetDismissHint()}`);
                return; // keep the failure count; only a fully successful save resets it
            }
        }

        _consecutiveSaveFailures = 0;
        logPersistenceOperation('Data save');
    } catch (error) {
        _consecutiveSaveFailures++;
        console.error('[Hunt Analyzer] Error saving data:', error);
        logPersistenceOperation('Data save', false);
        if (error.name === 'QuotaExceededError' || error.message?.includes('quota')) {
            showSaveWarning(getStorageQuotaWarning());
        } else if (_consecutiveSaveFailures >= 3) {
            showSaveWarning(`${t('mods.huntAnalyzer.saveFailedMultiple')}${getHuntAnalyzerStorageResetDismissHint()}`);
        }
    }
}

function saveHuntAnalyzerData() {
    if (_saveScheduleTimeoutId) {
        clearTimeout(_saveScheduleTimeoutId);
    }
    _saveScheduleTimeoutId = setTimeout(() => {
        _saveScheduleTimeoutId = null;
        if (_saveInFlight) {
            _saveQueued = true;
            return;
        }
        startHuntAnalyzerSave();
    }, 50);
}

// Only one save runs at a time: overlapping saves invalidate each other's tail sync and all turn into
// full rewrites. Requests made meanwhile share one follow-up save, which reads the newest data.
function startHuntAnalyzerSave() {
    _saveQueued = false;
    _saveInFlight = saveHuntAnalyzerDataAsync().finally(() => {
        _saveInFlight = null;
        if (_saveQueued) saveHuntAnalyzerData();
    });
    return _saveInFlight;
}

async function flushHuntAnalyzerDataAsync() {
    if (_saveScheduleTimeoutId) {
        clearTimeout(_saveScheduleTimeoutId);
        _saveScheduleTimeoutId = null;
    }
    while (_saveInFlight) {
        await _saveInFlight.catch(() => {});
    }
    await startHuntAnalyzerSave();
}

function showSaveWarning(message) {
    const panel = document.getElementById(PANEL_ID);
    if (panel) {
        showPanelFeedback(panel, message, false);
    }
    console.warn(`[Hunt Analyzer] ⚠ ${message}`);
}

function applyHuntAnalyzerManifest(parsedData) {
    if (parsedData.totals) {
        Object.assign(HuntAnalyzerState.totals, parsedData.totals);
        delete HuntAnalyzerState.totals.loot;
    }

    HuntAnalyzerState.data.aggregatedLoot = new Map();
    HuntAnalyzerState.data.aggregatedCreatures = new Map();

    if (parsedData.session) {
        Object.assign(HuntAnalyzerState.session, parsedData.session);
    }

    if (parsedData.timeTracking) {
        HuntAnalyzerState.timeTracking.currentMap = parsedData.timeTracking.currentMap || null;
        HuntAnalyzerState.timeTracking.accumulatedTimeMs = parsedData.timeTracking.accumulatedTimeMs || 0;
        HuntAnalyzerState.timeTracking.liveSegmentStartMs = 0;
        HuntAnalyzerState.timeTracking.awaitingFirstBattle = true;

        if (parsedData.timeTracking.mapTimeMs && Array.isArray(parsedData.timeTracking.mapTimeMs)) {
            HuntAnalyzerState.timeTracking.mapTimeMs = new Map(parsedData.timeTracking.mapTimeMs);
        }
        if (Array.isArray(parsedData.timeTracking.floorTimeMs)) {
            HuntAnalyzerState.timeTracking.floorTimeMs = new Map(parsedData.timeTracking.floorTimeMs);
        }
        // The board's floor wins over the saved one: after a reload the player may be on a
        // different floor than the last battle, and the next battle's time must land there.
        const boardFloor = getBoardFloor();
        HuntAnalyzerState.timeTracking.currentFloor = boardFloor != null
            ? boardFloor
            : (Number.isInteger(parsedData.timeTracking.currentFloor) ? parsedData.timeTracking.currentFloor : null);
        // Absent in data saved before floor tracking existed: keep the load-time default so
        // every earlier battle counts as having no floor clock.
        if (typeof parsedData.timeTracking.floorClockStartedAt === 'number') {
            HuntAnalyzerState.timeTracking.floorClockStartedAt = parsedData.timeTracking.floorClockStartedAt;
        }
    }
}

function loadHuntAnalyzerManifestFromLocalStorage() {
    const savedData = localStorage.getItem(HUNT_ANALYZER_STORAGE_KEY);
    if (!savedData) return null;
    return JSON.parse(savedData);
}

async function migrateEmbeddedSessionsToIndexedDb(embeddedSessions) {
    if (!embeddedSessions || embeddedSessions.length === 0) return;
    await idbReplaceAllSessions(embeddedSessions);
    console.log(`[Hunt Analyzer] Migrated ${embeddedSessions.length} battles from localStorage manifest to IndexedDB`);
}

async function loadSessionsIntoMemoryFromIndexedDb() {
    if (!_idbAvailable) return;
    HuntAnalyzerState.data.sessions = await idbLoadAllSessions();
    if (applySessionCapToState() > 0) {
        await idbReplaceAllSessions(HuntAnalyzerState.data.sessions);
    }
    if (HuntAnalyzerState.data.sessions.length > 0) {
        _needsAggregateFromSessions = true;
    }
}

async function completeHuntAnalyzerPersistenceLoad() {
    if (!HuntAnalyzerState.settings.persistData) {
        _persistenceLoadComplete = true;
        return false;
    }

    try {
        if (typeof indexedDB === 'undefined') {
            _idbAvailable = false;
            console.warn('[Hunt Analyzer] IndexedDB unavailable — battle history will not persist across refresh');
        }

        const parsedData = loadHuntAnalyzerManifestFromLocalStorage();
        if (!parsedData) {
            _persistenceLoadComplete = true;
            return false;
        }

        applyHuntAnalyzerManifest(parsedData);

        const embeddedSessions = getEmbeddedSessionsFromManifest(parsedData);

        if (embeddedSessions.length > 0 && _idbAvailable) {
            await migrateEmbeddedSessionsToIndexedDb(embeddedSessions);
            localStorage.setItem(HUNT_ANALYZER_STORAGE_KEY, JSON.stringify(buildHuntAnalyzerManifestPayload()));
            await loadSessionsIntoMemoryFromIndexedDb();
        } else if (_idbAvailable) {
            await loadSessionsIntoMemoryFromIndexedDb();
        } else if (embeddedSessions.length > 0) {
            HuntAnalyzerState.data.sessions = limitSessionsNewestFirst(embeddedSessions);
            _needsAggregateFromSessions = true;
        }

        syncSessionCountFromPersistence();
        finalizeAggregatesAfterLoadIfNeeded();
        _persistenceLoadComplete = true;
        logPersistenceOperation('Data load');
        return true;
    } catch (error) {
        console.error('[Hunt Analyzer] Error loading persisted data:', error);
        logPersistenceOperation('Data load', false);
        _persistenceLoadFailed = true;
        _persistenceLoadComplete = true;
        console.warn('[Hunt Analyzer] Load failed — auto-save is BLOCKED to protect existing data.');
        return false;
    }
}

async function loadAllPersistedSessions(manifest = loadHuntAnalyzerManifestFromLocalStorage()) {
    if (_idbAvailable) {
        try {
            const fromIdb = await idbLoadAllSessions();
            if (fromIdb.length) return fromIdb;
        } catch (e) {
            console.warn('[Hunt Analyzer] Could not read IndexedDB sessions:', e);
        }
    }
    return getEmbeddedSessionsFromManifest(manifest);
}

async function exportHuntAnalyzerDataForBackup() {
    await flushHuntAnalyzerDataAsync();
    const manifest = loadHuntAnalyzerManifestFromLocalStorage() || buildHuntAnalyzerManifestPayload();
    const sessions = await loadAllPersistedSessions(manifest);
    const current = buildHuntAnalyzerManifestPayload();
    const data = {
        ...current,
        totals: manifest.totals || current.totals,
        session: manifest.session || current.session,
        timeTracking: manifest.timeTracking || current.timeTracking,
        sessions: cleanSessionData(sessions)
    };
    const stateRaw = localStorage.getItem(HUNT_ANALYZER_STATE_KEY);
    const settingsRaw = localStorage.getItem(HUNT_ANALYZER_SETTINGS_KEY);
    return {
        data,
        state: stateRaw ? JSON.parse(stateRaw) : null,
        settings: settingsRaw ? JSON.parse(settingsRaw) : null
    };
}

async function importHuntAnalyzerDataFromBackup(huntAnalyzerData) {
    if (!huntAnalyzerData || typeof huntAnalyzerData !== 'object') return;

    if (huntAnalyzerData.settings) {
        localStorage.setItem(HUNT_ANALYZER_SETTINGS_KEY, JSON.stringify(huntAnalyzerData.settings));
        loadHuntAnalyzerSettings();
    }
    if (huntAnalyzerData.state) {
        localStorage.setItem(HUNT_ANALYZER_STATE_KEY, JSON.stringify(huntAnalyzerData.state));
        loadHuntAnalyzerState();
    }

    if (huntAnalyzerData.data) {
        const incoming = huntAnalyzerData.data;
        const sessions = Array.isArray(incoming.sessions) ? incoming.sessions : [];
        const manifest = buildHuntAnalyzerManifestPayload();
        if (incoming.totals) manifest.totals = incoming.totals;
        if (incoming.session) manifest.session = incoming.session;
        if (incoming.timeTracking) manifest.timeTracking = incoming.timeTracking;
        localStorage.setItem(HUNT_ANALYZER_STORAGE_KEY, JSON.stringify(manifest));

        if (_idbAvailable) {
            if (sessions.length > 0) {
                await idbReplaceAllSessions(sessions);
            } else {
                await idbClearAllSessions();
            }
        }

        _persistenceLoadFailed = false;
        _needsAggregateFromSessions = true;
        HuntAnalyzerState.data.sessions = [];
        applyHuntAnalyzerManifest(manifest);
        if (_idbAvailable) {
            await loadSessionsIntoMemoryFromIndexedDb();
        } else {
            HuntAnalyzerState.data.sessions = sessions;
        }
        syncSessionCountFromPersistence();
        finalizeAggregatesAfterLoadIfNeeded();
        _persistenceLoadComplete = true;
    }
}

function flushPersistenceIfEnabled() {
    if (!HuntAnalyzerState.settings.persistData) return;
    flushHuntAnalyzerDataAsync().then(() => saveHuntAnalyzerState()).catch((e) => {
        console.warn('[Hunt Analyzer] flushPersistenceIfEnabled failed:', e);
    });
}

function debouncedPersistenceFlush(delayMs = 150) {
    if (persistenceSaveDebounceTimeoutId) {
        clearTimeout(persistenceSaveDebounceTimeoutId);
    }
    persistenceSaveDebounceTimeoutId = setTimeout(() => {
        persistenceSaveDebounceTimeoutId = null;
        flushPersistenceIfEnabled();
    }, delayMs);
}

// Save Hunt Analyzer UI state
function saveHuntAnalyzerState() {
    const stateToSave = {
        isOpen: HuntAnalyzerState.ui.isOpen,
        isMinimized: HuntAnalyzerState.ui.isMinimized,
        displayMode: HuntAnalyzerState.ui.displayMode,
        selectedMapFilter: HuntAnalyzerState.ui.selectedMapFilter,
        closedManually: HuntAnalyzerState.ui.closedManually === true
    };
    
    return saveToStorage(HUNT_ANALYZER_STATE_KEY, stateToSave);
}

// Load Hunt Analyzer UI state
function loadHuntAnalyzerState() {
    const parsedState = loadFromStorage(HUNT_ANALYZER_STATE_KEY);
    if (parsedState) {
        HuntAnalyzerState.ui.isOpen = parsedState.isOpen || false;
        HuntAnalyzerState.ui.isMinimized = parsedState.isMinimized || false;
        HuntAnalyzerState.ui.displayMode = parsedState.displayMode || 'vertical';
        HuntAnalyzerState.ui.selectedMapFilter = parsedState.selectedMapFilter || "ALL";
        HuntAnalyzerState.ui.closedManually = parsedState.closedManually === true;
        return parsedState;
    }
    return null;
}

// Load Hunt Analyzer settings
function loadHuntAnalyzerSettings() {
    const parsedSettings = loadFromStorage(HUNT_ANALYZER_SETTINGS_KEY);
    if (parsedSettings) {
        // Deep-merge visibility so new keys added later keep their defaults
        if (parsedSettings.visibility) {
            Object.assign(HuntAnalyzerState.settings.visibility, parsedSettings.visibility);
            delete parsedSettings.visibility;
        }
        delete parsedSettings.theme; // themes were removed
        Object.assign(HuntAnalyzerState.settings, parsedSettings);
        return true;
    }
    return false;
}

// Check if panel should be reopened after page refresh
function shouldReopenHuntAnalyzer() {
    if (!HuntAnalyzerState.settings.persistData) {
        return false;
    }
    
    const savedState = loadHuntAnalyzerState();
    
    // Auto-reopen if:
    // 1. Persistence is enabled AND
    // 2. We have saved data AND
    // 3. Panel wasn't manually closed (or no saved state exists)
    if (savedState) {
        return savedState.isOpen && !savedState.closedManually;
    } else {
        // If no saved state but we have data and persistence is enabled, reopen
        return HuntAnalyzerState.data.sessions.length > 0;
    }
}

// Auto-reopen Hunt Analyzer after page refresh
function autoReopenHuntAnalyzer() {
    if (shouldReopenHuntAnalyzer()) {
        scheduleTrackedTimeout(createAutoplayAnalyzerPanel, 2000); // Wait 2 seconds for page to fully load
    }
}

// =======================
// 3.0. Game integration helpers
// =======================

// Event tokens are not in the inventory database; names as in the game's own tooltips
const EVENT_TOKEN_NAMES = {
    xmasTokens: 'Christmas Tokens',
    halloweenTokens: 'Vampire Lord Tokens'
};

const HUNT_ANALYZER_TIERED_CONSUMABLE_RULES = [
    { hints: ['dicemanipulator', 'dice'], keyPrefix: 'diceManipulator' },
    { hints: ['stamina'], keyPrefix: 'stamina' },
    { hints: ['summonscroll', 'summon'], keyPrefix: 'summonScroll' },
    { hints: ['insightstone', 'insight'], keyPrefix: 'insightStone' }
];

function matchesAnyNameHint(value, hints) {
    if (!value) return false;
    return hints.some((hint) => value.includes(hint));
}

function matchesConsumableRule(normalizedItemName, normalizedTooltip, hints) {
    return matchesAnyNameHint(normalizedItemName, hints)
        || matchesAnyNameHint(normalizedTooltip, hints);
}

function lookupTieredConsumableTooltip(inventoryDB, keyPrefix, item) {
    const existingRarity = item?.rarityLevel || item?.tier || 0;
    const tierKey = existingRarity >= 1 && existingRarity <= 5
        ? `${keyPrefix}${existingRarity}`
        : `${keyPrefix}1`;
    const entry = inventoryDB.tooltips[tierKey];
    return {
        rarity: entry?.rarity || '1',
        displayName: entry?.displayName || null
    };
}

// Rune identity comes from database/inventory-database.js (icon file name, then name/key), so a rune
// added there is recognised here with no change. Unknown runes return null (never guessed as another rune).
function resolveRuneItemInfoFromDatabase(inventoryDB, itemName, tooltipKey, item) {
    const runeKeys = inventoryDB.runeKeysOrder || [];
    const asRune = (key) => (key && runeKeys.includes(key) ? key : null);
    const findByName = (label, partial) => asRune(inventoryDB.findItemKey?.(label, { partial }));

    const key =
        asRune(inventoryDB.findItemKeyByIcon?.(item?.spriteSrc)) ||
        findByName(tooltipKey, false) ||
        findByName(itemName, false) ||
        findByName(tooltipKey, true) ||
        findByName(itemName, true);

    const entry = key ? inventoryDB.tooltips[key] : null;
    if (!entry) return null;
    return {
        rarity: entry.rarity || '1',
        displayName: entry.displayName || null
    };
}

// Checks if the current game mode is sandbox mode.
// Returns true if in sandbox mode, false otherwise.
function isSandboxMode() {
    try {
        const boardContext = globalThis.state.board.getSnapshot().context;
        return boardContext.mode === 'sandbox';
    } catch (error) {
        console.error("[Hunt Analyzer] Error checking sandbox mode:", error);
        return false;
    }
}

function formatNameToTitleCase(name) {
    if (!name || typeof name !== 'string') return 'Unknown Item';
    let formatted = name.replace(/-/g, ' ');
    formatted = formatted.replace(/([a-z])([A-Z])/g, '$1 $2').trim();
    return formatted.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}
function formatTime(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return [hours, minutes, seconds].map(num => num.toString().padStart(2, '0')).join(':');
}
// Combined function to get both rarity and display name in one lookup
function getItemInfoFromDatabase(itemName, tooltipKey, item) {
    if (EVENT_TOKEN_NAMES[tooltipKey]) return { rarity: null, displayName: EVENT_TOKEN_NAMES[tooltipKey] };
    const cacheKey = `${itemName}_${tooltipKey}_${item?.rarityLevel || 0}_${item?.tier || 0}`;
    if (itemInfoCache.has(cacheKey)) {
        return itemInfoCache.get(cacheKey);
    }
    
    // Try to find the item in the inventory database by name or tooltip key
    // Not cached: the database may still be loading, and a cached miss would stick until reload
    const inventoryDB = window.inventoryDatabase;
    if (!inventoryDB?.tooltips) {
        return { rarity: null, displayName: null };
    }
    
    // Normalize names for matching
    const normalizedItemName = normalizeName(itemName);
    const normalizedTooltip = normalizeName(tooltipKey);
    
    // Try different variations of the item name
    const searchTerms = [
        normalizedItemName,
        normalizedTooltip,
        itemName?.toLowerCase(),
        tooltipKey?.toLowerCase()
    ].filter(Boolean);
    
    for (const term of searchTerms) {
        // Direct match
        if (inventoryDB.tooltips[term]) {
            const result = {
                rarity: inventoryDB.tooltips[term].rarity,
                displayName: inventoryDB.tooltips[term].displayName
            };
            itemInfoCache.set(cacheKey, result);
            return result;
        }
    }
    
    for (const rule of HUNT_ANALYZER_TIERED_CONSUMABLE_RULES) {
        if (matchesConsumableRule(normalizedItemName, normalizedTooltip, rule.hints)) {
            const result = lookupTieredConsumableTooltip(inventoryDB, rule.keyPrefix, item);
            itemInfoCache.set(cacheKey, result);
            return result;
        }
    }

    if (normalizedItemName?.includes('rune') || normalizedTooltip?.includes('rune')) {
        const result = resolveRuneItemInfoFromDatabase(inventoryDB, itemName, tooltipKey, item);
        if (result) {
            itemInfoCache.set(cacheKey, result);
            return result;
        }
    }
    
    const result = { rarity: null, displayName: null };
    itemInfoCache.set(cacheKey, result);
    return result;
}

function isRuneItem(itemName, item) {
    // Check if the item is a rune based on name patterns
    const normalizedName = itemName?.toLowerCase().replace(/\s+/g, '');
    
    // Check for rune patterns - more comprehensive matching
    const runePatterns = [
        'rune', 'blankrune', 'avaricerune', 'recyclerune',
        'hitpointsrune', 'abilitypowerrune', 'attackdamagerune',
        'armorrune', 'magicresistrune',
        // Additional patterns for better detection
        'blank', 'avarice', 'recycle', 'hitpoints', 'abilitypower', 
        'attackdamage', 'armor', 'magicresist'
    ];
    
    for (const pattern of runePatterns) {
        if (normalizedName?.includes(pattern)) {
            return true;
        }
    }
    
    // Check tooltip key for rune patterns
    const tooltipKey = item?.tooltipKey?.toLowerCase();
    if (tooltipKey) {
        for (const pattern of runePatterns) {
            if (tooltipKey.includes(pattern)) {
                return true;
            }
        }
    }
    
    // Check sprite source for rune icons
    const spriteSrc = item?.spriteSrc;
    if (spriteSrc && spriteSrc.includes('rune-')) {
        return true;
    }
    
    return false;
}

function getStaminaRecoveryAmount(itemName, item) {
    // Calculate stamina recovery based on item type and count
    const inventoryDB = window.inventoryDatabase;
    if (!inventoryDB?.tooltips) return 0;
    
    // Normalize names for matching
    const normalizedItemName = normalizeName(itemName);
    
    // Check if it's a stamina potion
    if (normalizedItemName?.includes('stamina') || normalizedItemName?.includes('potion')) {
        const existingRarity = item?.rarityLevel || item?.tier || 0;
        const count = item?.amount || 1;
        
        const recoveryPerItem = existingRarity === 5
            ? getPlayerMaxStamina()
            : (CONFIG.STAMINA_RECOVERY[existingRarity] || 12);
        return recoveryPerItem * count;
    }
    
    return 0;
}

const STAT_ICON_SRC_BY_TYPE = {
    ad: '/assets/icons/attackdamage.png',
    attackdamage: '/assets/icons/attackdamage.png',
    ap: '/assets/icons/abilitypower.png',
    abilitypower: '/assets/icons/abilitypower.png',
    hp: '/assets/icons/heal.png',
    health: '/assets/icons/heal.png',
    armor: '/assets/icons/armor.png',
    mr: '/assets/icons/magicresist.png',
    magicresist: '/assets/icons/magicresist.png'
};

// Small stat badge in the bottom-right corner of an equipment portrait (unknown stats show AD).
function createStatIcon(stat) {
    const statIcon = document.createElement('img');
    statIcon.className = 'stat-icon';
    statIcon.style.cssText = `
        position: absolute;
        bottom: 1px;
        right: 1px;
        image-rendering: pixelated;
        z-index: 10;
    `;
    statIcon.src = STAT_ICON_SRC_BY_TYPE[String(stat).toLowerCase()] || STAT_ICON_SRC_BY_TYPE.ad;
    return statIcon;
}

// Function to add stat icon to existing equipment portrait
function addStatIconToPortrait(portrait, stat) {
    if (!stat || !portrait) return;
    if (portrait.querySelector('.stat-icon')) return;
    portrait.appendChild(createStatIcon(stat));
}

function createItemSprite(itemId, tooltipKey = '', rarity = 1, stat = null) {
    // Create the main container following Cyclopedia pattern
    // Positioned, so the count and rate badges sit on the tile
    const containerSlot = createContainerSlot('34px');

    // Create rarity container
    const rarityContainer = createRarityBorder(rarity, 'has-rarity relative grid h-full place-items-center');

    // Create sprite container
    const spriteContainer = document.createElement('div');
    spriteContainer.className = 'relative size-sprite';
    spriteContainer.style.overflow = 'visible';

    // Create sprite element
    const spriteElement = document.createElement('div');
    spriteElement.className = `sprite item id-${itemId} absolute bottom-0 right-0`;

    // Create viewport
    const viewport = document.createElement('div');
    viewport.className = 'viewport';

    // Create image
    const img = document.createElement('img');
    img.alt = tooltipKey || String(itemId);
    img.setAttribute('data-cropped', 'false');
    img.className = 'spritesheet';
    img.style.setProperty('--cropX', '0');
    img.style.setProperty('--cropY', '0');

    // Assemble the structure
    viewport.appendChild(img);
    spriteElement.appendChild(viewport);
    spriteContainer.appendChild(spriteElement);
    rarityContainer.appendChild(spriteContainer);
    containerSlot.appendChild(rarityContainer);

    // Add stat icon if stat is provided
    if (stat) {
        containerSlot.appendChild(createStatIcon(stat));
    }

    return containerSlot;
}
function getEquipmentNameFromId(gameId) {
    if (equipmentCache.has(gameId)) {
        return equipmentCache.get(gameId);
    }
    
    try {
        // Equipment database doesn't have findEquipmentByGameId function yet
        // Fallback to direct API call (original implementation)
        const equipData = globalThis.state.utils.getEquipment(gameId);
        const result = equipData && equipData.metadata ? equipData.metadata.name : null;
        equipmentCache.set(gameId, result);
        return result;
    } catch (e) {
        // Not cached: the game API may not be ready yet
        return null;
    }
}
function getMonsterNameFromId(gameId) {
    if (monsterCache.has(gameId)) {
        return monsterCache.get(gameId);
    }
    
    try {
        // Try database first for better performance and richer data
        const creatureData = window.creatureDatabase?.findMonsterByGameId(gameId);
        if (creatureData?.metadata?.name) {
            monsterCache.set(gameId, creatureData.metadata.name);
            return creatureData.metadata.name;
        }
        
        // Fallback to direct API call
        const monsterData = globalThis.state.utils.getMonster(gameId);
        const result = monsterData && monsterData.metadata ? monsterData.metadata.name : null;
        monsterCache.set(gameId, result);
        return result;
    } catch (e) {
        // Not cached: the game API may not be ready yet
        return null;
    }
}
function getCreatureTierDetails(genes) {
    const totalStats = genes.hp + genes.ad + genes.ap + genes.armor + genes.magicResist;
    let tierName = "Unknown Tier", tierLevel = 0;
    if (totalStats >= 80) { tierName = "Legendary"; tierLevel = 5; }
    else if (totalStats >= 70) { tierName = "Epic"; tierLevel = 4; }
    else if (totalStats >= 60) { tierName = "Rare"; tierLevel = 3; }
    else if (totalStats >= 50) { tierName = "Uncommon"; tierLevel = 2; }
    else if (totalStats >= 5) { tierName = "Common"; tierLevel = 1; }
    return { totalStats, tierName, tierLevel };
}
// Creature drop as stored in a battle record (the grid portrait is built at render time).
function getCreatureDetails(monsterDrop) {
    const friendlyName = window.creatureDatabase?.getDisplayNameForOwnedMonster?.(monsterDrop)
        || getMonsterNameFromId(monsterDrop.gameId);
    const { totalStats, tierName, tierLevel } = getCreatureTierDetails(monsterDrop.genes);
    return {
        originalName: formatNameToTitleCase(friendlyName || `GameID: ${monsterDrop.gameId}`),
        totalStats,
        tierName,
        tierLevel,
        creatureId: monsterDrop.id ?? monsterDrop.monsterId ?? monsterDrop.metadata?.id ?? null,
        gameId: monsterDrop.gameId,
        isShiny: monsterDrop.shiny === true,
        // Only the drop's own tier: tierLevel is the gene rarity, where 5 means 80+ genes
        isSealed: Number(monsterDrop.tier ?? monsterDrop.metadata?.tier) === 5
    };
}

// Reward-screen fields the analyzer reads or deliberately ignores (the game's reward dialog destructures the same
// list). Every other field is a drop type added after this was written: see collectExtraRewardDrops().
// tools/check-reward-screen.mjs compares this list with the live game after each update.
const KNOWN_REWARD_KEYS = new Set([
    'victory', 'roomId', 'isBoosted', 'isTickHighscore', 'isRankHighscore', 'isFloorHighscore', 'rank', 'bestTick',
    'bestRank', 'floor', 'bestFloor', 'gameTicks', 'monsterDrop', 'monsterContainerIsFull', 'equipDrop',
    'equipContainerIsFull', 'loot', 'party', 'expReward', 'defeatedEnemies', 'nextSuggestedRoomId', 'monsters',
    'bestFloorTicks' // boolean "new best floor time" flag
]);
// <category>CardDrop -> { category, id }. The game keeps the same open-ended registry, so a new card type needs no code here.
const REWARD_CARD_KEY = /^(\w+?)CardDrop$/;
const REWARD_CARD_ICONS = { mount: '/assets/icons/mount.png', outfit: '/assets/icons/outfits.png', backpack: '/assets/icons/bag.png' };
const REWARD_DROP_KEY = /(Drops?|Rewards?)$/;
const reportedRewardKeys = new Set();

// Card names (mount, outfit and backpack cards carry none) come from the game's own name tables, found by a known
// entry like Better Codex does. A miss falls back to "<category> card #<id>" and is read again after a pause.
const REWARD_CARD_TABLES = {
    outfit: ['Rift Warrior":{id:', 'id'],
    mount: ['Widow Queen":{id:', 'id'],
    backpack: ['Raccoon Backpack":{spriteId:', 'spriteId']
};
const REWARD_CARD_RETRY_MS = 10000;
let rewardCardNames = null;
let rewardCardRetryAt = 0; // 0 once every table was read

function getRewardCardNames() {
    // Also runs once per card tile drawn, so an incomplete result is only read again after a pause.
    if (rewardCardNames && !rewardCardRetryAt) return rewardCardNames;
    if (Date.now() < rewardCardRetryAt) return rewardCardNames;
    rewardCardRetryAt = Date.now() + REWARD_CARD_RETRY_MS;
    try {
        const registry = window.webpackChunk_N_E;
        let webpackRequire = null;
        registry.push([['hunt-analyzer-cards-' + Date.now()], {}, (req) => { webpackRequire = req; }]);
        const names = {};
        for (const [category, [marker, idField]] of Object.entries(REWARD_CARD_TABLES)) {
            const id = Object.keys(webpackRequire.m).find((key) => String(webpackRequire.m[key]).includes(marker));
            const table = new Map();
            if (id !== undefined) {
                Object.values(webpackRequire(id)).forEach((value) => {
                    if (!value || typeof value !== 'object') return;
                    (value instanceof Map ? Array.from(value.values()) : Object.values(value)).forEach((entry) => {
                        if (entry?.name && entry[idField] !== undefined) {
                            table.set(Number(entry[idField]), { name: entry.name, rarity: Number(entry.rarity) || null, foil: !!entry.foil });
                        }
                    });
                });
            }
            names[category] = table;
        }
        rewardCardNames = names;
        if (Object.values(names).every((table) => table.size > 0)) rewardCardRetryAt = 0;
        return names;
    } catch (error) {
        console.warn('[Hunt Analyzer] Card names unavailable:', error);
        return null;
    }
}

// Backpack cards are item sprites; others get their category icon, which needs a non-numeric id.
function getCardSpriteId(category, id) {
    return category === 'backpack' && Number.isFinite(Number(id)) ? Number(id) : `${category}-card-${id}`;
}

// Read from the game's tables instead of the saved entry, so cards from older sessions count too.
function isFoilCard(item) {
    if (!item?.isCard) return false;
    const [, category, id] = /^(\w+)-card-(\d+)$/.exec(String(item.spriteId)) || [null, 'backpack', item.spriteId];
    return !!getRewardCardNames()?.[category]?.get(Number(id))?.foil;
}

function cardLootEntry(category, id) {
    const info = getRewardCardNames()?.[category]?.get(Number(id));
    const spriteId = getCardSpriteId(category, id);
    return {
        count: 1,
        originalName: info?.name || `${category} card #${id}`,
        rarity: info?.rarity || 4,
        spriteId,
        src: typeof spriteId === 'number' ? undefined : (REWARD_CARD_ICONS[category] || '/assets/icons/quest-blip.png'),
        isEquipment: false,
        isCard: true,
        stat: null
    };
}

// Drops on the reward screen that no other code here reads: codex cards and any field the game adds later.
// Returns loot-shaped entries so counting, rates, persistence and display work unchanged.
function collectExtraRewardDrops(rewardScreen) {
    const entries = [];
    for (const [key, value] of Object.entries(rewardScreen || {})) {
        if (value == null || KNOWN_REWARD_KEYS.has(key)) continue;
        const card = REWARD_CARD_KEY.exec(key);
        if (card) {
            entries.push(cardLootEntry(card[1], value));
            continue;
        }
        if (!reportedRewardKeys.has(key)) {
            reportedRewardKeys.add(key);
            let sample = '';
            try { sample = JSON.stringify(value).slice(0, 200); } catch { /* not serialisable */ }
            window.BestiaryLoaderErrorLog?.report?.('Hunt_Analyzer', `Unknown rewardScreen field "${key}"`, sample);
        }
        if (!REWARD_DROP_KEY.test(key)) continue;
        const count = typeof value === 'number' ? value : (Array.isArray(value) ? value.length : 1);
        if (!(count > 0)) continue;
        entries.push({
            count,
            originalName: key,
            rarity: 1,
            spriteId: `reward-${key}`,
            src: '/assets/icons/quest-blip.png',
            isEquipment: false,
            stat: null
        });
    }
    return entries;
}

function getRewardMonsterDrops(serverResults) {
    if (!serverResults || typeof serverResults !== 'object') return [];
    const rewardScreen = serverResults.rewardScreen || {};
    const drops = [];

    if (rewardScreen.monsterDrop && typeof rewardScreen.monsterDrop === 'object') {
        drops.push(rewardScreen.monsterDrop);
    }

    if (rewardScreen.monsters) {
        const monsterList = Array.isArray(rewardScreen.monsters)
            ? rewardScreen.monsters
            : [rewardScreen.monsters];
        monsterList.forEach((monster) => {
            if (monster && typeof monster === 'object') {
                drops.push(monster);
            }
        });
    }

    if (drops.length === 0 && serverResults.next?.monsterDrop && typeof serverResults.next.monsterDrop === 'object') {
        drops.push(serverResults.next.monsterDrop);
    }

    return drops;
}

/**
 * Stable merge key for loot across sessions and persist/load (null vs missing src/stat, src vs spriteSrc).
 */
function buildLootAggregateKey(item) {
    if (!item || typeof item !== 'object') return '';
    const name = item.originalName ?? '';
    const rarity = item.rarity ?? '';
    const spriteId = item.spriteId != null && item.spriteId !== '' ? item.spriteId : '';
    // Saved sessions drop src when the spriteId is numeric (slimLootItemForPersistence), so
    // ignore it here too — otherwise the same item splits into two lines after a page reload.
    const srcRaw = isNumericHuntSpriteId(spriteId) ? ''
        : (item.src != null && item.src !== '')
        ? item.src
        : (item.spriteSrc != null && item.spriteSrc !== '' ? item.spriteSrc : '');
    const src = srcRaw === '' || srcRaw == null ? '' : String(srcRaw);
    const statRaw = item.stat != null && item.stat !== '' ? item.stat : '';
    const stat = statRaw === '' || statRaw == null ? '' : String(statRaw);
    const eq = item.isEquipment ? 1 : 0;
    return `${name}_${rarity}_${spriteId}_${src}_${eq}_${stat}`;
}

function buildCreatureAggregateKey(creature) {
    const shinyPart = creature.isShiny ? 'shiny' : 'normal';
    return `${creature.gameId}_${creature.tierLevel}_${shinyPart}_${creature.isSealed ? 'sealed' : 'unsealed'}`;
}

// One tile per creature, kept apart by shiny/normal and sealed/unsealed, whatever its tier.
function buildCreatureGroupKey(creature) {
    return `${creature.gameId}_${creature.isShiny ? 'shiny' : 'normal'}_${creature.isSealed ? 'sealed' : 'unsealed'}_group`;
}

function mergeCreatureAggregateEntry(aggregateMap, creature, base = creature) {
    return mergeAggregateEntry(aggregateMap, buildCreatureAggregateKey(creature), base);
}

// Folds the per-tier creature entries into one entry per creature for the panel grid. The tile shows the
// best tier and the total; parts holds the per-tier entries (best first) for the + breakdown. A creature
// with one entry stays as it is.
function consolidateCreatureEntries(entries) {
    const groups = new Map();
    for (const entry of entries) {
        const key = buildCreatureGroupKey(entry);
        const group = groups.get(key);
        if (group) group.push(entry); else groups.set(key, [entry]);
    }
    const result = [];
    for (const [groupKey, parts] of groups) {
        if (parts.length === 1) {
            result.push({ ...parts[0], groupKey });
            continue;
        }
        parts.sort((a, b) => (b.tierLevel || 0) - (a.tierLevel || 0));
        const best = parts[0];
        result.push({
            ...best,
            groupKey,
            count: parts.reduce((sum, part) => sum + (part.count || 0), 0),
            parts
        });
    }
    return result;
}

// Loot tile name. Runes carry their stat ("Augment Rune (MR)"), as each stat has its own tile.
function getLootTileName(item) {
    const runeKey = getLootRuneKey(item);
    if (runeKey) return window.inventoryDatabase.tooltips[runeKey]?.displayName || item.originalName;
    return getItemCategory(item) === 1 && item._descriptiveRarity
        ? `${item.originalName} (${item._descriptiveRarity})`
        : item.originalName;
}

// One tile per item name (equipment kept apart from same-named items), whatever its rarity or stat.
// Runes are different items per stat, so each gets its own tile.
function buildLootGroupKey(item) {
    if (getItemCategory(item) === 1) return `${getLootTileName(item)}_rune_loot_group`;
    return `${item.originalName}_${item.isEquipment ? 'equipment' : 'item'}_loot_group`;
}

// Same idea as consolidateCreatureEntries for loot: best rarity frame, total count, parts best first.
function consolidateLootEntries(entries) {
    const groups = new Map();
    for (const entry of entries) {
        const key = buildLootGroupKey(entry);
        const group = groups.get(key);
        if (group) group.push(entry); else groups.set(key, [entry]);
    }
    const result = [];
    for (const [groupKey, parts] of groups) {
        if (parts.length === 1) {
            result.push({ ...parts[0], groupKey });
            continue;
        }
        // The tile takes the best rarity; among equals the most-dropped variant (its stat icon)
        parts.sort(compareLootEntries);
        parts.sort((a, b) => (b.rarity || 0) - (a.rarity || 0) || (b.count || 0) - (a.count || 0));
        result.push({
            ...parts[0],
            groupKey,
            count: parts.reduce((sum, part) => sum + (part.count || 0), 0),
            parts
        });
    }
    return result;
}

// Tiles in order; a tile that is not collapsed is replaced by its per-tier tiles
function expandGroupedEntries(consolidated, kind, searching = isSearchActive()) {
    const collapsed = HuntAnalyzerState.settings.collapseTiers;
    const result = [];
    for (const entry of consolidated) {
        if (entry.parts && !collapsed) {
            const parts = entry.parts.map((part) => ({ ...part, isPart: true, parentEntry: entry }));
            // While searching, show only the tiers that match (all of them if none does, e.g. a rate test)
            const matching = searching ? filterGridEntriesBySearch(parts, kind) : parts;
            result.push(...(matching.length ? matching : parts));
        } else {
            result.push(entry);
        }
    }
    return result;
}

function mergeAggregateEntry(aggregateMap, key, entry, { onMerged } = {}) {
    if (aggregateMap.has(key)) {
        const existing = aggregateMap.get(key);
        existing.count += entry.count;
        if (onMerged) onMerged(existing, entry);
        return existing;
    }
    const copy = { ...entry };
    aggregateMap.set(key, copy);
    return copy;
}

function isGoldOrDustLootItem(item) {
    return item.originalName === 'Gold' || item.originalName === 'Dust';
}

function accumulateLootCategoryTotals(item) {
    if (item.isEquipment) {
        HuntAnalyzerState.totals.equipment += item.count;
    } else if (RUNE_NAME_RE.test(item.originalName)) {
        HuntAnalyzerState.totals.runes += item.count;
    }
}

function copyToClipboard(text) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    let success = false;
    try { success = document.execCommand('copy'); } catch (err) { console.error("[Hunt Analyzer] Failed to copy to clipboard:", err); } // Added prefix
    if (textarea.parentNode) {
        textarea.parentNode.removeChild(textarea);
    }
    return success;
}

function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}

// =======================
// 2.11. Helper Functions for UI Elements
// =======================

const NATIVE_BADGE_TEXT_SHADOW = '1px 0 0 #000, -1px 0 0 #000, 0 1px 0 #000, 0 -1px 0 #000';

// Helper function to create count overlay spans
function createCountOverlay(count) {
    const countSpan = document.createElement('span');
    countSpan.className = 'pixel-font-16 absolute bottom-0 left-2px z-3 text-whiteExp';
    countSpan.style.position = 'absolute';
    countSpan.style.bottom = '0px';
    countSpan.style.left = '2px';
    // Native look: game pixel font and colour (classes above), no backing box; outline keeps it readable
    countSpan.style.textShadow = NATIVE_BADGE_TEXT_SHADOW;
    countSpan.style.zIndex = '10';
    countSpan.textContent = formatCompactInt(count || 1);
    return countSpan;
}

// Per loot item and per creature: in how many battles (of those in the current map/floor filter) it
// dropped. Keyed like aggregatedLoot / aggregatedCreatures, so a grid entry can look up its own rate.
const panelDropRates = createFilterScan(tallyDropBattles);

function getFilteredDropRates() {
    const { selectedMapFilter, selectedFloorFilter } = HuntAnalyzerState.ui;
    return panelDropRates.read(selectedMapFilter, selectedFloorFilter);
}

function createDropBattleTally() {
    return {
        battles: 0,
        lootBattlesByKey: new Map(),
        lootGroupBattlesByKey: new Map(),
        creatureBattlesByKey: new Map(),
        // Battles in which the creature dropped at all, whatever its tier (the consolidated tile's rate)
        creatureGroupBattlesByKey: new Map()
    };
}

// Adds the battles from index `from` on to the tally and returns it.
function tallyDropBattles(sessions, matches, tally = createDropBattleTally(), from = 0) {
    const { lootBattlesByKey, lootGroupBattlesByKey, creatureBattlesByKey, creatureGroupBattlesByKey } = tally;
    const countBattle = (entries, buildKey, battlesByKey) => {
        const seen = new Set();
        for (const entry of entries || []) {
            const key = buildKey(entry);
            if (seen.has(key)) continue;
            seen.add(key);
            battlesByKey.set(key, (battlesByKey.get(key) || 0) + 1);
        }
    };
    for (let i = from; i < sessions.length; i++) {
        const session = sessions[i];
        if (!matches(session)) continue;
        tally.battles += 1;
        countBattle(session.loot, buildLootAggregateKey, lootBattlesByKey);
        countBattle(session.loot, buildLootGroupKey, lootGroupBattlesByKey);
        countBattle(session.creatures, buildCreatureAggregateKey, creatureBattlesByKey);
        countBattle(session.creatures, buildCreatureGroupKey, creatureGroupBattlesByKey);
    }
    return tally;
}

// =======================
// Loot luck: drops against the chances the game shows, for each battle, won or lost. Covers every drop type with a shown
// chance (runes, equipment, sealed, shiny, event cards) plus the genes of normal creatures; gold, dust and potions have none.
// Event tokens count from won battles only: what a lost battle gives is not confirmed by real drops
// (docs/game_internals.md). `tokens` in the tally covers lost ones too, for the debug log.
// =======================
const LOOT_LUCK_MIN_BATTLES = 20; // battles before the meter gives a verdict
// The verdict is pulled toward average below this many battles, so a short hunt does not swing between the outer levels
const LOOT_LUCK_FULL_BATTLES = 100;
// Genes and event tokens count fully from this many creatures / battles, and less below it
const LOOT_LUCK_MIN_SAMPLES = 10;
const LOOT_LUCK_MIN_EXPECTED = 1; // expected drops that are enough for a verdict without those samples
const LOOT_LUCK_TYPES = [
    ['runes', 'mods.huntAnalyzer.runes'],
    ['equipment', 'mods.huntAnalyzer.equipment'],
    ['sealed', 'mods.huntAnalyzer.sealed'],
    ['shiny', 'mods.huntAnalyzer.shiny'],
    ['cards', 'mods.huntAnalyzer.cards']
];
const LOOT_LUCK_TOKEN_NAMES = new Set(Object.values(EVENT_TOKEN_NAMES));

// Inventory key ('runeAr') of a stored loot entry, or null. The icon comes first: it stays right for old
// battles whose rune was saved under another rune's name.
function getLootRuneKey(item) {
    if (item.isEquipment || !RUNE_NAME_RE.test(item.originalName || '')) return null;
    const db = window.inventoryDatabase;
    const label = item._descriptiveRarity ? `${item.originalName} (${item._descriptiveRarity})` : item.originalName;
    return db?.findItemKeyByIcon?.(item.src) || db?.findItemKey?.(label, { partial: false }) || null;
}

// `items`: { actual, expected, battles } per rune, equipment item or card; empty for sealed and shiny creatures
const createLootLuckTypes = () => Object.fromEntries(LOOT_LUCK_TYPES.map(([type]) => [type, { actual: 0, expected: 0, battles: 0, items: {} }]));
const LOOT_LUCK_ANY_ITEM = 'any'; // equipment whose pool is not known (boosted item, king's team)

function createLootLuckTally() {
    return { battles: 0, tokens: { battles: 0, hits: 0, actual: 0, expected: 0, dispersion: 0 },
        lost: { battles: 0, actual: 0, expected: 0 },
        ratedTokens: { count: 0, total: 0, expected: 0, variance: 0 },
        genes: { count: 0, total: 0, expected: 0, variance: 0 }, types: createLootLuckTypes(), live: createLootLuckTypes() };
}

// getMapDropChances() of one floor, ready to compare battles with: the total chance per drop type, and the chance of
// each rune, equipment item and card there (item key -> chance). Null when the game's chances cannot be read (yet).
function createLootLuckOdds(chances) {
    if (!chances) return null;
    const sumChances = (list) => list.reduce((sum, { chance }) => sum + chance, 0);
    const toItems = (list, keyOf) => new Map(list.map((entry) => [String(keyOf(entry)), entry.chance]));
    return {
        perType: { runes: sumChances(chances.runes), equipment: chances.equipment, sealed: chances.sealed,
            shiny: chances.shiny, cards: sumChances(chances.cards) },
        items: {
            runes: toItems(chances.runes, ({ rune }) => rune),
            equipment: toItems(chances.equipmentItems, ({ id }) => id ?? LOOT_LUCK_ANY_ITEM),
            cards: toItems(chances.cards, ({ category, id }) => getCardSpriteId(category, id))
        },
        tokens: chances.tokens,
        genes: chances.genes
    };
}

// Adds the battles from index `from` on. A drop type counts only in battles whose chance is known, on both
// sides. Returns null when the game's chances cannot be read (yet).
// `live` counts every battle and is copied to `types`, the rated numbers, each time another whole drop is expected. Drops
// and expected number stop at the same battle, so waiting favours neither good nor bad luck. Below one expected drop
// every battle is copied: a shiny would otherwise not count for its first 100,000 battles or so.
function tallyLootLuck(sessions, matches, chancesFor, previous = createLootLuckTally(), from = 0) {
    const tally = structuredClone(previous);
    const oddsByFloor = new Map();
    for (let i = from; i < sessions.length; i++) {
        const session = sessions[i];
        if (!Number.isInteger(session.floor) || !matches(session)) continue;
        const isBoosted = typeof session.isBoosted === 'boolean' ? session.isBoosted : null;
        const kingPool = session.kingPool || null;
        const key = `${session.roomId}|${session.floor}|${isBoosted}|${kingPool ? JSON.stringify(kingPool) : ''}`;
        if (!oddsByFloor.has(key)) oddsByFloor.set(key, createLootLuckOdds(chancesFor(session.roomId, session.floor, isBoosted, kingPool)));
        const odds = oddsByFloor.get(key);
        if (!odds) return null;
        tally.battles += 1;
        const isLost = session.victory === false;
        if (isLost) tally.lost.battles += 1;

        const dropped = { runes: 0, equipment: 0, sealed: 0, shiny: 0, cards: 0 };
        const droppedItems = { runes: {}, equipment: {}, cards: {} };
        const addItem = (type, key, count) => {
            dropped[type] += count;
            droppedItems[type][key] = (droppedItems[type][key] || 0) + count;
        };
        let tokenCount = 0;
        for (const item of session.loot || []) {
            const count = item.count || 1;
            if (LOOT_LUCK_TOKEN_NAMES.has(item.originalName)) tokenCount += count;
            else if (item.isEquipment) {
                // An item outside the pool (changed by a game update) still counts, as an average one
                const key = String(item.gameId);
                addItem('equipment', odds.items.equipment.has(key) ? key : LOOT_LUCK_ANY_ITEM, count);
            } else if (item.isCard) {
                const key = String(item.spriteId);
                if (odds.items.cards.has(key)) addItem('cards', key, count);
            } else if (odds.items.runes.size) {
                const key = getLootRuneKey(item);
                if (odds.items.runes.has(key)) addItem('runes', key, count);
            }
        }
        for (const creature of session.creatures || []) {
            if (creature.isSealed) dropped.sealed += creature.count || 1;
            if (creature.isShiny) dropped.shiny += creature.count || 1;
            // Sealed and shiny creatures roll their genes in another way
            const geneOdds = creature.isSealed || creature.isShiny || creature.count !== 1 ? null : odds.genes.get(creature.gameId);
            if (geneOdds && creature.totalStats >= 5) {
                tally.genes.count += 1;
                tally.genes.total += creature.totalStats;
                tally.genes.expected += geneOdds.mean;
                tally.genes.variance += geneOdds.variance;
            }
        }

        for (const [type] of LOOT_LUCK_TYPES) {
            const chance = odds.perType[type];
            if (!(chance > 0)) continue;
            const live = tally.live[type];
            const rated = tally.types[type];
            live.actual += dropped[type];
            live.expected += chance;
            live.battles += 1; // only battles that can drop it, so expected / battles is its real rarity
            for (const [key, itemChance] of odds.items[type] || []) {
                const entry = (live.items[key] ||= { actual: 0, expected: 0, battles: 0 });
                entry.expected += itemChance;
                entry.battles += 1;
            }
            for (const [key, count] of Object.entries(droppedItems[type] || {})) {
                (live.items[key] ||= { actual: 0, expected: 0, battles: 0 }).actual += count;
            }
            if (live.expected < 1 || Math.floor(live.expected) > Math.floor(rated.expected)) {
                Object.assign(rated, live, { items: structuredClone(live.items) });
            }
            if (isLost) {
                tally.lost.actual += dropped[type];
                tally.lost.expected += chance;
            }
        }
        if (odds.tokens > 0) {
            tally.tokens.battles += 1;
            if (tokenCount) tally.tokens.hits += 1;
            tally.tokens.actual += tokenCount;
            tally.tokens.expected += odds.tokens;
            tally.tokens.dispersion += (tokenCount - odds.tokens) ** 2 / odds.tokens;
            if (!isLost) {
                tally.ratedTokens.count += 1;
                tally.ratedTokens.total += tokenCount;
                tally.ratedTokens.expected += odds.tokens;
                // Every number from 0 to twice the average is equally likely
                tally.ratedTokens.variance += odds.tokens * (odds.tokens + 1) / 3;
            }
        }
    }
    return tally;
}

// Freeman-Tukey deviate: close to a standard normal score for a Poisson count
function getDropLuckScore(actual, expected) {
    return Math.sqrt(actual) + Math.sqrt(actual + 1) - Math.sqrt(4 * expected + 1);
}

// Chance of 0, 1, 2, ... drops in that many battles (binomial); the far tail is cut off
function getDropCountChances({ expected, battles }) {
    const p = Math.min(0.999, expected / battles);
    const last = Math.min(battles, Math.ceil(expected + 8 * Math.sqrt(expected) + 12));
    const chances = [];
    let chance = Math.exp(battles * Math.log1p(-p));
    for (let k = 0; k <= last; k++) {
        chances.push(chance);
        chance *= (battles - k) / (k + 1) * p / (1 - p);
    }
    return chances;
}

// Standard normal distribution (Zelen & Severo approximation, error below 1e-5)
function normalCdf(z) {
    const k = 1 / (1 + 0.33267 * Math.abs(z));
    const tail = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * k * (0.4361836 + k * (-0.1201676 + k * 0.937298));
    return z >= 0 ? 1 - tail : tail;
}

// Weight of a drop type by its average chance per battle: 1 in 10 = 1, 1 in 100 = 1.4, 1 in 100,000 = 2.2. A steeper
// curve lets one shiny hide thousands of battles of bad luck.
function getDropRarityWeight({ expected, battles }) {
    return Math.sqrt(Math.max(1, -Math.log10(expected / battles)));
}

const LOOT_LUCK_VALUE_STEPS = 10; // an average drop of its type is worth this many steps

// What the drops of one type are worth. Each item counts by its own rarity (-log10 of its chance per battle) against
// the average drop of that type, so a 1 in 10,000 card is worth a third more than a 1 in 1,000 one. This only shifts
// weight inside the type: getDropRarityWeight still sets how much the type counts. All values are in average drops.
// groups: value in steps -> expected drops worth that; actual, mean: value dropped and expected; spread: its variance.
function getDropValues({ actual, expected, items }) {
    const known = Object.values(items).filter((item) => item.expected > 0);
    const rarityOf = (item) => Math.max(1, -Math.log10(item.expected / item.battles));
    const total = known.reduce((sum, item) => sum + item.expected, 0);
    const average = known.reduce((sum, item) => sum + rarityOf(item) * item.expected, 0) / total;
    const groups = new Map();
    let steps = actual * LOOT_LUCK_VALUE_STEPS; // drops without a known chance stay worth an average drop
    for (const item of known) {
        const value = Math.max(1, Math.round(rarityOf(item) / average * LOOT_LUCK_VALUE_STEPS));
        groups.set(value, (groups.get(value) || 0) + item.expected);
        steps += item.actual * (value - LOOT_LUCK_VALUE_STEPS);
    }
    if (!known.length) groups.set(LOOT_LUCK_VALUE_STEPS, expected);
    let mean = 0;
    let spread = 0;
    for (const [value, count] of groups) {
        mean += count * value / LOOT_LUCK_VALUE_STEPS;
        spread += count * (value / LOOT_LUCK_VALUE_STEPS) ** 2;
    }
    return { groups, actual: steps / LOOT_LUCK_VALUE_STEPS, mean, spread };
}

// Chance of each total value, indexed in steps
function getDropValueChances(groups, battles) {
    let results = new Float64Array([1]);
    for (const [value, expected] of groups) {
        const counts = getDropCountChances({ expected, battles });
        const next = new Float64Array(results.length + (counts.length - 1) * value);
        results.forEach((chance, index) => {
            if (chance < 1e-12) return;
            counts.forEach((countChance, count) => { next[index + count * value] += chance * countChance; });
        });
        results = next;
    }
    return results;
}

const LOOT_LUCK_EXACT_MAX = 50; // expected drops above which a normal distribution is close enough
const LOOT_LUCK_SCORE_STEP = 0.05;

// Genes and event tokens are averages, so over many battles a tiny gap would already be rare. It counts only from one
// whole gene per creature / one whole token per battle.
function isWholeUnitOff({ count, total, expected }) {
    return count > 0 && Math.abs(total - expected) >= count;
}

// Every score (in steps) such an average can get -> its chance; all gaps that do not count share score 0
function getAverageScoreChances(weight, { count, variance }) {
    const deviation = Math.sqrt(weight);
    const ignoredBelow = deviation * count / Math.sqrt(variance);
    const last = Math.ceil(6 * deviation / LOOT_LUCK_SCORE_STEP);
    const chances = [];
    let ignored = 1;
    for (let steps = -last; steps <= last; steps++) {
        const from = (steps - 0.5) * LOOT_LUCK_SCORE_STEP;
        const to = (steps + 0.5) * LOOT_LUCK_SCORE_STEP;
        const between = (low, high) => (high > low ? normalCdf(high / deviation) - normalCdf(low / deviation) : 0);
        const chance = between(from, Math.min(to, -ignoredBelow)) + between(Math.max(from, ignoredBelow), to);
        if (chance > 0) chances.push([steps, chance]);
        ignored -= chance;
    }
    chances.push([0, Math.max(0, ignored)]);
    return chances;
}

// Share of players (0-1) with worse luck in the same battles, every drop type, genes and event tokens combined; half of the equally
// lucky ones count as worse. Rare drop types weigh more, and so do rare items within their type. The score is compared with every result the odds allow, so each level
// holds the share of players it states, whatever the weights and the maps. computeLootLuck softens it for short hunts.
function getLootLuckPercentile({ types, genes, ratedTokens }) {
    let score = 0;
    let variance = 0; // of the parts that follow a normal distribution
    let results = new Float64Array([1]); // chance of each score of the other parts, in steps from `lowest` up
    let lowest = 0;
    const addPart = (steps, possible) => {
        score += steps * LOOT_LUCK_SCORE_STEP;
        const added = possible.map(([step]) => step);
        const lowestAdded = Math.min(...added);
        const next = new Float64Array(results.length + Math.max(...added) - lowestAdded);
        results.forEach((chance, index) => {
            if (chance < 1e-12) return;
            for (const [step, stepChance] of possible) next[index + step - lowestAdded] += chance * stepChance;
        });
        results = next;
        lowest += lowestAdded;
    };
    for (const type of Object.values(types)) {
        const { expected, battles } = type;
        if (!(expected > 0)) continue;
        const weight = getDropRarityWeight(type);
        const { groups, actual, mean, spread } = getDropValues(type);
        if (expected > LOOT_LUCK_EXACT_MAX) {
            score += weight * getDropLuckScore(actual, mean);
            variance += weight * weight * spread / mean * Math.max(0.001, 1 - expected / battles);
            continue;
        }
        const toSteps = (value) => Math.round(weight * getDropLuckScore(value, mean) / LOOT_LUCK_SCORE_STEP);
        const possible = new Map();
        getDropValueChances(groups, battles).forEach((chance, index) => {
            if (chance < 1e-12) return;
            const steps = toSteps(index / LOOT_LUCK_VALUE_STEPS);
            possible.set(steps, (possible.get(steps) || 0) + chance);
        });
        addPart(toSteps(actual), [...possible]);
    }
    for (const part of [genes, ratedTokens]) {
        if (!part.count) continue;
        const weight = Math.min(1, part.count / LOOT_LUCK_MIN_SAMPLES);
        const partScore = isWholeUnitOff(part) ? Math.sqrt(weight) * (part.total - part.expected) / Math.sqrt(part.variance) : 0;
        addPart(Math.round(partScore / LOOT_LUCK_SCORE_STEP), getAverageScoreChances(weight, part));
    }
    const deviation = Math.max(LOOT_LUCK_SCORE_STEP / 10, Math.sqrt(variance));
    let percentile = 0;
    results.forEach((chance, index) => {
        percentile += chance * normalCdf((score - (lowest + index) * LOOT_LUCK_SCORE_STEP) / deviation);
    });
    return Math.min(1, percentile);
}

// Tally plus its sums and, with enough data, the percentile. Null while the game's drop chances are not readable.
function computeLootLuck(sessions, matches = () => true, previous = undefined, from = 0) {
    const chancesFor = window.mapsDatabase?.getMapDropChances;
    const tally = chancesFor ? tallyLootLuck(sessions, matches, chancesFor, previous, from) : null;
    if (!tally) return null;
    const drops = Object.values(tally.types);
    tally.expected = drops.reduce((sum, { expected }) => sum + expected, 0);
    // Without this, 0 of 0.3 expected runes would already read as bad luck
    const hasEvidence = tally.expected >= LOOT_LUCK_MIN_EXPECTED
        || Math.max(tally.genes.count, tally.ratedTokens.count) >= LOOT_LUCK_MIN_SAMPLES;
    if (tally.battles >= LOOT_LUCK_MIN_BATTLES && hasEvidence) {
        const confidence = Math.min(1, tally.battles / LOOT_LUCK_FULL_BATTLES);
        tally.percentile = 0.5 + (getLootLuckPercentile(tally) - 0.5) * confidence;
    }
    return tally;
}

const panelLootLuck = createFilterScan((...scanArgs) => {
    const tally = computeLootLuck(...scanArgs);
    if (tally?.lost.battles) {
        // The meter assumes that lost battles drop like won ones: far below the expected number here means they do not
        const { battles, actual, expected } = tally.lost;
        const tokens = tally.tokens.actual - tally.ratedTokens.total;
        const tokensExpected = tally.tokens.expected - tally.ratedTokens.expected;
        console.debug(`[Hunt Analyzer] Lost battles: ${battles}, drops ${actual} / ${expected.toFixed(1)} expected, tokens ${tokens} / ${tokensExpected.toFixed(1)} expected`);
    }
    if (tally?.tokens.battles) {
        // To confirm the average and the even spread (variance / average is then about a third of the average)
        const { battles, hits, actual, expected, dispersion } = tally.tokens;
        console.debug(`[Hunt Analyzer] Event tokens: ${actual} / ${expected.toFixed(1)} expected, dropped in ${hits} of ${battles} battles, spread ${(dispersion / battles).toFixed(2)}`);
    }
    return tally;
});

function getFilteredLootLuck() {
    const { selectedMapFilter, selectedFloorFilter } = HuntAnalyzerState.ui;
    return panelLootLuck.read(selectedMapFilter, selectedFloorFilter);
}

function formatExpectedDrops(expected, formatCount, locale) {
    if (expected > 0 && expected < 0.1) return `<${formatLocaleNumber(0.1, 1, locale)}`;
    return expected < 10 ? formatLocaleNumber(expected, 1, locale) : formatCount(Math.round(expected));
}

// Drops { loot, creatures, rates } of the matching battles as tile entries. Gold and dust are totals, not drops: no tiles.
function tallyDrops(sessions, matches, drops = { loot: new Map(), creatures: new Map(), rates: createDropBattleTally() }, from = 0) {
    for (let i = from; i < sessions.length; i++) {
        const session = sessions[i];
        if (!matches(session)) continue;
        (session.loot || []).forEach((item) => {
            if (!isGoldOrDustLootItem(item)) mergeAggregateEntry(drops.loot, buildLootAggregateKey(item), item);
        });
        (session.creatures || []).forEach((creature) => mergeCreatureAggregateEntry(drops.creatures, creature));
    }
    tallyDropBattles(sessions, matches, drops.rates, from);
    return drops;
}

// The open map in the Advanced view, and the phone page's own filter
const advancedDrops = createFilterScan(tallyDrops);
const advancedLootLuck = createFilterScan(computeLootLuck);
const remoteDrops = createFilterScan(tallyDrops);
const remoteLootLuck = createFilterScan(computeLootLuck);

// Word, description and colour for a luck percentile below `below`. An empty colour is the normal text colour. The limits mirror
// around 0.5 and the outer descriptions state them (1 in 50, 1 in 10, 1 in 4): change both together. The middle levels have none.
const LOOT_LUCK_LEVELS = [
    { below: 0.02, labelKey: 'mods.huntAnalyzer.lootLuckCursed', infoKey: 'mods.huntAnalyzer.lootLuckCursedInfo', color: '#e03c3c' },
    { below: 0.1, labelKey: 'mods.huntAnalyzer.lootLuckVeryUnlucky', infoKey: 'mods.huntAnalyzer.lootLuckVeryUnluckyInfo', color: '#ff6b6b' },
    { below: 0.25, labelKey: 'mods.huntAnalyzer.lootLuckUnlucky', infoKey: 'mods.huntAnalyzer.lootLuckUnluckyInfo', color: '#f0a050' },
    { below: 0.4, labelKey: 'mods.huntAnalyzer.lootLuckBitUnlucky', color: '#f0b440' },
    { below: 0.6, labelKey: 'mods.huntAnalyzer.lootLuckAverage', color: '' },
    { below: 0.75, labelKey: 'mods.huntAnalyzer.lootLuckBitLucky', color: '#cbd03e' },
    { below: 0.9, labelKey: 'mods.huntAnalyzer.lootLuckLucky', infoKey: 'mods.huntAnalyzer.lootLuckLuckyInfo', color: '#a5d64c' },
    { below: 0.98, labelKey: 'mods.huntAnalyzer.lootLuckVeryLucky', infoKey: 'mods.huntAnalyzer.lootLuckVeryLuckyInfo', color: '#5fdc70' },
    { below: Infinity, labelKey: 'mods.huntAnalyzer.lootLuckBlessed', infoKey: 'mods.huntAnalyzer.lootLuckBlessedInfo', color: '#3cc850' }
];

// Texts of a tally for the meter, the copied log and the phone page. `parts`: { text: "Runes: 45 / 50 (90%)", color } per
// drop type, then genes and event tokens. Drops: red below 95%, green above 105%, normal text colour ('') between. Genes
// and tokens: coloured only when the gap counts (isWholeUnitOff). Only types that dropped are
// listed (every type with a whole expected drop when nothing dropped); the others still count in the needle. `formatCount` writes the drop
// counts (the copied log passes an exact one).
function describeLootLuck(luck, formatCount = formatCompactInt, translate = t, locale = undefined) {
    const hasData = luck?.expected > 0 || luck?.genes.count > 0;
    const level = luck?.percentile === undefined ? null : LOOT_LUCK_LEVELS.find(({ below }) => luck.percentile < below);
    const levelText = hasData && luck.battles < LOOT_LUCK_MIN_BATTLES
        ? translate('mods.huntAnalyzer.lootLuckNeedMore').replace('{battles}', formatLocaleNumber(LOOT_LUCK_MIN_BATTLES - luck.battles, 0, locale))
        : translate(level?.labelKey || 'mods.huntAnalyzer.lootLuckNoData');
    const levelInfo = hasData && level?.infoKey ? translate(level.infoKey) : '';
    const createPart = (text, actual, expected, digits = 0, average = null) => {
        const percent = Number((actual / expected * 100).toFixed(digits));
        const isBelow = average ? isWholeUnitOff(average) && average.total < average.expected : percent < 95;
        const isAbove = average ? isWholeUnitOff(average) && average.total > average.expected : percent > 105;
        const color = isBelow ? '#ff6b6b' : isAbove ? '#5fdc70' : '';
        // Below one expected drop the percentage says nothing (one shiny would be 1,000,000%)
        return { text: expected < 1 ? text : `${text} (${formatLocaleNumber(percent, digits, locale)}%)`, color };
    };
    const createTypeParts = (key) => LOOT_LUCK_TYPES.filter(([type]) => luck.types[type][key] >= 1).map(([type, labelKey]) => {
        const { actual, expected } = luck.types[type];
        // From one on, rated at a whole expected number (tallyLootLuck), a fraction of a battle's chance above it
        const expectedText = expected < 1 ? formatExpectedDrops(expected, formatCount, locale) : formatCount(Math.floor(expected));
        return createPart(`${translate(labelKey)}: ${formatCount(actual)} / ${expectedText}`, actual, expected);
    });
    const parts = hasData ? createTypeParts('actual') : [];
    if (hasData && luck.genes.count) {
        const genes = translate('mods.huntAnalyzer.lootLuckGenes')
            .replace('{actual}', formatLocaleNumber(luck.genes.total / luck.genes.count, 0, locale))
            .replace('{expected}', formatLocaleNumber(luck.genes.expected / luck.genes.count, 0, locale));
        // Averages over many creatures: small differences count, so the percentage keeps a decimal
        parts.push(createPart(genes, luck.genes.total, luck.genes.expected, 1, luck.genes));
    }
    if (hasData && luck.ratedTokens.total > 0) {
        const { total: actual, expected } = luck.ratedTokens;
        parts.push(createPart(`${translate('mods.huntAnalyzer.lootLuckTokens')}: ${formatCount(actual)} / ${formatExpectedDrops(expected, formatCount, locale)}`, actual, expected, 0, luck.ratedTokens));
    }
    // Nothing dropped and no genes to rate (boost unknown in battles saved before 5.9.5): show what could have dropped
    if (hasData && !parts.length) parts.push(...createTypeParts('expected'));
    return { hasData, level, levelText, levelInfo, parts };
}

// "Loot luck: Average | Runes: 45 / 50 (90%) | ..."; empty without drop data
function formatLootLuckLogLine(luck, indent = '') {
    const { hasData, levelText, parts } = describeLootLuck(luck, formatExactInt);
    if (!hasData) return '';
    return `${indent}${t('mods.huntAnalyzer.lootLuck')}: ${[levelText, ...parts.map(({ text }) => text)].join(' | ')}\n`;
}

// One row: label, bar from red (unlucky) to green (lucky) with a needle, and the luck in a word. Numbers in the tooltip,
// which a click opens too (a phone has no hover).
function createLootLuckMeter() {
    const meter = document.createElement('div');
    meter.className = 'ha-luck-meter';
    meter.dataset.haTipLines = '1';
    meter.innerHTML = `
        <span class="ha-stats-text" data-luck="label"></span>
        <div class="ha-luck-bar"><div class="ha-luck-needle"></div></div>
        <span class="ha-stats-text" data-luck="level"></span>`;
    meter.addEventListener('click', () => {
        const lines = getHuntTooltipLines(meter);
        if (!lines) return;
        huntTooltipAnchor = meter;
        showHuntTooltip(meter, lines);
    });
    return meter;
}

function updateLootLuckMeter(meter, luck = getFilteredLootLuck()) {
    if (!meter) return;
    const { hasData, level, levelText, levelInfo, parts } = describeLootLuck(luck);
    const setText = (part, text, color = '') => {
        const el = meter.querySelector(`[data-luck="${part}"]`);
        if (el.textContent !== text) el.textContent = text;
        el.style.color = color;
    };
    setText('label', t('mods.huntAnalyzer.lootLuck'));
    setText('level', levelText, level?.color);
    const needle = meter.querySelector('.ha-luck-needle');
    needle.style.left = `${Math.round((luck?.percentile ?? 0.5) * 100)}%`;
    needle.style.display = level ? '' : 'none';
    meter.querySelector('.ha-luck-bar').style.opacity = level ? '1' : '0.35';
    meter._haTipLines = !hasData ? [{ text: levelText }] : [
        ...(levelInfo ? [{ text: levelInfo, color: level.color }] : []),
        ...(parts.length ? [{ text: t('mods.huntAnalyzer.lootLuckTooltip').replace('{battles}', formatExactInt(luck.battles)) }] : []),
        ...parts
    ].flatMap(({ text, color }) => text.split('\n').map((line) => ({ text: line, color })));
}

function formatDropRatePercent(rate, locale) {
    const percent = rate * 100;
    if (percent >= 10) return `${Math.round(percent)}%`;
    if (percent >= 0.1) return `${formatLocaleNumber(percent, 1, locale)}%`;
    // "<0.1%" is wider than a 34px tile and spills onto its neighbours; "<.1%" fits.
    return `<${formatLocaleNumber(0.1, 1, locale).slice(1)}%`;
}

// Red (rare) -> yellow -> green (common). Square-root scale so the many low rates still spread
// out: 100% green, 25% yellow, ~5% orange, ~1% red. Light enough to read on the black badge.
function getDropRateColor(rate) {
    const clamped = Math.max(0, Math.min(1, rate));
    const hue = Math.round(120 * Math.sqrt(clamped));
    return `hsl(${hue}, 85%, 62%)`;
}

// Rate badge: same look as the quantity badge, in the top right corner (top left when that corner
// already holds a sealed icon), coloured by rate. Null when "Show rates" is unticked in Mod Settings
// (on by default).
function createRateBadge(rate, tooltip, { corner = 'right' } = {}) {
    if (HuntAnalyzerState.settings.showDropRates === false) return null;
    const rateSpan = createCountOverlay(formatDropRatePercent(rate));
    // No text-whiteExp here: the badge colour comes from getDropRateColor
    rateSpan.className = 'pixel-font-14 absolute z-3';
    rateSpan.style.color = getDropRateColor(rate);
    rateSpan.style.bottom = '';
    // Straddles the slot's top edge: half above, half inside (cells get extra top padding for it)
    rateSpan.style.top = '0px';
    rateSpan.style.transform = 'translateY(-50%)';
    rateSpan.style.left = corner === 'left' ? '2px' : '';
    rateSpan.style.right = corner === 'left' ? '' : '2px';
    rateSpan.title = tooltip;
    rateSpan.dataset.haRate = '1';
    return rateSpan;
}

// Badge for one grid entry: share of the filtered battles it dropped in.
function getDropRateTooltip(dropBattles, battles) {
    return t('mods.huntAnalyzer.dropRateTooltip')
        .replace('{drops}', String(dropBattles))
        .replace('{battles}', String(battles));
}

// What a rate badge shows (text + colour). Grid cells are only rebuilt when this changes.
function getDropRateSignature(dropBattles, battles) {
    if (!battles || !dropBattles) return '';
    const rate = dropBattles / battles;
    return `${formatDropRatePercent(rate)}${getDropRateColor(rate)}`;
}

// Cell kept across a battle: only its badge tooltip (drops/battles) moves on. The text is built on hover
// (getHuntTooltipLines), so a battle does not touch the DOM of every tile.
function refreshCellRateTooltip(cell, dropBattles, battles) {
    if (cell._haRateBadge === undefined) cell._haRateBadge = cell.querySelector('[data-ha-rate]');
    if (cell._haRateBadge && battles && dropBattles) cell._haRateBadge._haRate = { dropBattles, battles };
}

function createBattleShareBadge(dropBattles, battles, options) {
    if (!battles || !dropBattles) return null;
    return createRateBadge(dropBattles / battles, getDropRateTooltip(dropBattles, battles), options);
}

// Battles a loot grid entry dropped in: a part counts its own tier, an item tile any of its tiers
function getLootEntryDropBattles(lootEntry, { lootBattlesByKey, lootGroupBattlesByKey }) {
    return (lootEntry.isPart
        ? lootBattlesByKey.get(buildLootAggregateKey(lootEntry))
        : lootGroupBattlesByKey.get(buildLootGroupKey(lootEntry))) || 0;
}

function createDropRateOverlay(lootEntry, rates) {
    return createBattleShareBadge(getLootEntryDropBattles(lootEntry, rates), rates.battles);
}

// Battles a grid entry dropped in: a part counts its own tier, a creature tile any of its tiers
function getCreatureEntryDropBattles(creatureEntry, { creatureBattlesByKey, creatureGroupBattlesByKey }) {
    return (creatureEntry.isPart
        ? creatureBattlesByKey.get(buildCreatureAggregateKey(creatureEntry))
        : creatureGroupBattlesByKey.get(buildCreatureGroupKey(creatureEntry))) || 0;
}

function createCreatureDropRateOverlay(creatureEntry, rates) {
    const { battles } = rates;
    return createBattleShareBadge(
        getCreatureEntryDropBattles(creatureEntry, rates),
        battles,
        { corner: creatureEntry.isSealed ? 'left' : 'right' }
    );
}

// Helper function to create container slots
function createContainerSlot(size = '34px', className = 'container-slot surface-darker relative') {
    const containerSlot = document.createElement('div');
    containerSlot.className = className;
    containerSlot.style.width = size;
    containerSlot.style.height = size;
    containerSlot.style.overflow = 'visible';
    return containerSlot;
}

// Helper function to create rarity borders
function createRarityBorder(rarity, className = 'has-rarity absolute inset-0 z-1 opacity-80') {
    const rarityDiv = document.createElement('div');
    rarityDiv.className = className;
    rarityDiv.setAttribute('data-rarity', String(rarity));
    rarityDiv.setAttribute('role', 'none');
    return rarityDiv;
}

// Scroll area with the game's own scrollbar: shared in window.BAPanelStyle (content/client.js)
function createNativeScrollArea(content, options) {
    return window.BAPanelStyle.scrollArea(content, options);
}

// =======================
// 2.12. Storage Utility Functions
// =======================

// Generic function to save data to localStorage
function saveToStorage(key, data) {
    try {
        localStorage.setItem(key, JSON.stringify(data));
        logPersistenceOperation(`${key} save`);
        return true;
    } catch (error) {
        console.error(`[Hunt Analyzer] Error saving ${key}:`, error);
        logPersistenceOperation(`${key} save`, false);
        return false;
    }
}

// Generic function to load data from localStorage
function loadFromStorage(key) {
    try {
        const savedData = localStorage.getItem(key);
        if (savedData) {
            return JSON.parse(savedData);
        }
    } catch (error) {
        console.error(`[Hunt Analyzer] Error loading ${key}:`, error);
        logPersistenceOperation(`${key} load`, false);
    }
    return null;
}

// =======================
// 3.1. Data Processing Class
// =======================
class DataProcessor {
  constructor() {
    this.state = HuntAnalyzerState;
    this.aggregateScan = null; // { stamp, totals, loot, creatures } of the last aggregateData()
  }

  // Records one battle. Battle records hold data only; grid portraits are built when the panel
  // renders (resolveLootGridVisual / resolveCreatureGridVisual), so no DOM is kept per battle.
  processSession(serverResults) {
    if (!serverResults?.rewardScreen) return;

    const { rewardScreen } = serverResults;
    const autoplayMessage = rewardScreen.victory ? "Victory!" : "Defeat!";
    const aggregatedLootForSession = new Map();
    const aggregatedCreaturesForSession = new Map();

    // Get room name for display and session data
    const readableRoomName = getRoomDisplayName(rewardScreen.roomId);

    // Track map change for internal clock system
    trackMapChange(readableRoomName);

    // Update Room ID display in header
    if (domCache.get("mod-room-id-display") && rewardScreen.roomId) {
      updateRoomTitleDisplay(rewardScreen.roomId, readableRoomName);
    }

    // Process Gold - add to session loot but will be filtered out in aggregation
    if (rewardScreen.loot?.goldAmount > 0) {
      aggregatedLootForSession.set('Gold', {
        count: rewardScreen.loot.goldAmount,
        originalName: 'Gold',
        rarity: 0,
        spriteId: CONFIG.GOLD_SPRITE_ID,
        src: '/assets/icons/goldpile.png',
        isEquipment: false,
        stat: null
      });
    }

    const allLootItems = [
      ...(rewardScreen.loot?.droppedItems || []),
      ...(rewardScreen.equipDrop ? [rewardScreen.equipDrop] : [])
    ];

    let sessionStaminaRecovered = 0;
    for (const item of allLootItems) {
      if (item.spriteId === CONFIG.GOLD_SPRITE_ID ||
          (item.tooltipKey && item.tooltipKey.toLowerCase() === 'gold') ||
          item.spriteId === CONFIG.HEAL_POTION_SPRITE_ID) { // Skip gold and heal potion
        continue;
      }

      const isDustItem = item.tooltipKey?.toLowerCase().includes('dust') ||
        (item.spriteSrc && item.spriteSrc.includes('dust'));
      sessionStaminaRecovered += getStaminaRecoveryAmount(
        isDustItem ? 'Dust' : (item.tooltipKey || item.name || 'Unknown Item'),
        item
      );

      const isEquipment = rewardScreen.equipDrop === item || (item.stat && item.gameId && item.tier);
      let rarity = item.rarityLevel || item.tier || 0;

      let itemName = 'Unknown Item';
      if (isDustItem) {
        itemName = 'Dust';
      } else if (isEquipment) {
        itemName = getEquipmentNameFromId(item.gameId) ||
                  `${item.stat.toUpperCase()} Equipment Tier ${item.tier}`;
      } else if (item.tooltipKey) {
        itemName = item.tooltipKey;
      } else if (item.spriteId) {
        itemName = `ID-${item.spriteId}`;
      }

      // For equipment items, ensure they have gameId
      if (isEquipment && !item.gameId) {
        item.gameId = item.spriteId;
      }

      // Get both rarity and display name in one optimized lookup
      const { rarity: databaseRarity, displayName: databaseDisplayName } = getItemInfoFromDatabase(itemName, item.tooltipKey, item);
      if (databaseRarity) {
        rarity = parseInt(databaseRarity);
      }
      if (databaseDisplayName) {
        // "Summon Scroll (Crude)" -> name "Summon Scroll", descriptive rarity "Crude"
        const match = databaseDisplayName.match(/\(([^)]+)\)$/);
        if (match) {
          item._descriptiveRarity = match[1];
          itemName = databaseDisplayName.replace(/\s*\([^)]+\)$/, '');
        } else {
          itemName = databaseDisplayName;
        }
      }

      let resolvedItemName = itemName;
      let equipmentStat = null;
      if (isEquipment && typeof globalThis.state?.utils?.getEquipment === 'function' && item.gameId) {
        try {
          const equipData = globalThis.state.utils.getEquipment(item.gameId);
          if (equipData?.metadata && typeof equipData.metadata.spriteId === 'number') {
            resolvedItemName = equipData.metadata.name || itemName;
            equipmentStat = getEquipmentStatFromData(equipData);
          }
        } catch (e) {
          console.error("[Hunt Analyzer] Error getting equipment data:", e);
        }
      }

      const currentQuantity = item.amount || 1;

      // Dust stays in session loot (filtered out in aggregation)
      if (resolvedItemName === 'Dust') {
        HuntAnalyzerState.totals.dust += currentQuantity;
      }

      // Track rune drops - check both original and resolved names
      const originalItemName = item.tooltipKey || `ID-${item.spriteId}`;
      if (isRuneItem(originalItemName, item) || isRuneItem(resolvedItemName, item)) {
        HuntAnalyzerState.totals.runes += currentQuantity;
      }

      const lootEntry = {
        count: currentQuantity,
        originalName: resolvedItemName,
        rarity,
        spriteId: item.spriteId || item.gameId,
        src: item.spriteSrc,
        isEquipment,
        gameId: item.gameId,
        stat: item.stat || equipmentStat || null,
        _descriptiveRarity: item._descriptiveRarity || null
      };
      mergeAggregateEntry(aggregatedLootForSession, buildLootAggregateKey(lootEntry), lootEntry, {
        onMerged: (existing) => {
          if (item._descriptiveRarity) existing._descriptiveRarity = item._descriptiveRarity;
          if (item.gameId) existing.gameId = item.gameId;
          if (equipmentStat && !existing.stat) existing.stat = equipmentStat;
        }
      });
    }
    HuntAnalyzerState.totals.staminaRecovered += sessionStaminaRecovered;

    // Codex cards and drop fields added by game updates
    for (const entry of collectExtraRewardDrops(rewardScreen)) {
      mergeAggregateEntry(aggregatedLootForSession, buildLootAggregateKey(entry), entry);
    }

    // Process Creature Drop(s) - manual mode can provide rewardScreen.monsters/next.monsterDrop.
    getRewardMonsterDrops(serverResults).forEach((monsterDrop) => {
      const creature = getCreatureDetails(monsterDrop);
      if (creature.originalName.toLowerCase().includes('monster squeezer')) return;

      if (creature.isShiny) {
        HuntAnalyzerState.totals.shiny += 1;
      }
      if (creature.isSealed) {
        HuntAnalyzerState.totals.sealed += 1;
      }
      mergeCreatureAggregateEntry(aggregatedCreaturesForSession, creature, { count: 1, ...creature });
    });

    // Update stamina spent
    if (typeof serverResults.next?.playerExpDiff === 'number') {
      HuntAnalyzerState.totals.staminaSpent += serverResults.next.playerExpDiff;
    }

    // Track experience gained from the battle
    const battleExp = parseBattleExpReward(rewardScreen, serverResults);
    if (battleExp > 0) {
      HuntAnalyzerState.totals.experience += battleExp;
    }

    // Track win/loss
    if (rewardScreen.victory) {
      HuntAnalyzerState.totals.wins++;
    } else {
      HuntAnalyzerState.totals.losses++;
    }

    // Extract gold and dust from loot array for session tracking
    let sessionGold = 0;
    let sessionDust = 0;
    for (const item of aggregatedLootForSession.values()) {
      if (item.originalName === 'Gold') {
        sessionGold += item.count;
      } else if (item.originalName === 'Dust') {
        sessionDust += item.count;
      }
    }

    // Floor is included in rewardScreen in current game payloads.
    // Keep null for unknown/legacy sessions so grouping stays stable.
    const battleFloor = typeof rewardScreen.floor === 'number'
      ? rewardScreen.floor
      : (typeof serverResults?.floor === 'number' ? serverResults.floor : null);
    trackFloorChange(battleFloor);

    // King of the Hill: the drops follow the king's team, which is gone after his reign
    const kingPool = window.mapsDatabase?.getKingDropPool?.(rewardScreen.roomId, battleFloor) || null;

    // Store session data
    const sessionData = {
      message: autoplayMessage,
      roomId: rewardScreen.roomId,
      roomName: readableRoomName,
      floor: battleFloor,
      isBoosted: !!rewardScreen.isBoosted, // changes the drop chances; null in battles saved before 5.9.5
      ...(kingPool ? { kingPool } : {}),
      // Length of the battle in game ticks, also when it was skipped. Not shown yet; missing in battles saved before 6.0.12
      ...(typeof rewardScreen.gameTicks === 'number' ? { gameTicks: rewardScreen.gameTicks } : {}),
      loot: Array.from(aggregatedLootForSession.values()),
      creatures: Array.from(aggregatedCreaturesForSession.values()),
      timestamp: Date.now(),
      staminaSpent: serverResults.next?.playerExpDiff || 0,
      staminaRecovered: sessionStaminaRecovered,
      experience: battleExp,
      victory: rewardScreen.victory,
      gold: sessionGold,
      dust: sessionDust,
      capturedDisenchantDustValues: [],
      battleMs: null // filled in by applyBattleDuration when the battle ends on screen
    };

    this.state.data.sessions.push(sessionData);
    attachSessionToCurrentBattle(sessionData);
    reconcilePendingCreatureSellEventsIntoSessions();
    reconcilePendingDisenchantDustEventsIntoSessions();
    if (this.state.data.sessions.length === 1 && HuntAnalyzerState.timeTracking.awaitingFirstBattle) {
      HuntAnalyzerState.timeTracking.awaitingFirstBattle = false;
      armTimeTrackingAtBattleStart();
    }

    // Consolidated session processing summary (single-line to avoid collapsed "Object" logs)
    console.log(
      `[Hunt Analyzer] Session processed: result=${autoplayMessage} room=${readableRoomName} floor=${battleFloor} ` +
      `gold=${rewardScreen.loot?.goldAmount || 0} exp=${sessionData.experience} ` +
      `lootItems=${aggregatedLootForSession.size} equipmentDrops=${getSessionEquipmentDropCount(sessionData)} ` +
      `creatures=${aggregatedCreaturesForSession.size} staminaSpent=${sessionData.staminaSpent} ` +
      `staminaRecovered=${sessionData.staminaRecovered}`
    );

    // Auto-save data if persistence is enabled
    if (HuntAnalyzerState.settings.persistData) {
      saveHuntAnalyzerData();
    }
  }

  // Rebuilds the totals and grid data for the current filters; after a new battle only that battle is added.
  aggregateData() {
    const { data, totals } = this.state;
    const scan = this.aggregateScan;
    const canContinue = canContinueSessionScan(scan?.stamp)
      && scan.loot === data.aggregatedLoot && scan.creatures === data.aggregatedCreatures;
    const from = canContinue ? scan.stamp.count : 0;
    if (canContinue) {
      // processSession() already counted the new battle in the live totals; go back to the scanned ones
      Object.assign(totals, scan.totals);
    } else {
      data.aggregatedLoot.clear();
      data.aggregatedCreatures.clear();
      resetAggregatedTotals();
    }

    // Filter sessions by selected map and floor
    const stamp = createSessionScanStamp();
    const filteredSessions = data.sessions.slice(from).filter(sessionMatchesFilters);

    // Aggregate data from filtered sessions into the global maps
    filteredSessions.forEach(sessionData => {
        // Track wins/losses
        if (sessionData.victory === true) {
          HuntAnalyzerState.totals.wins++;
        } else if (sessionData.victory === false) {
          HuntAnalyzerState.totals.losses++;
        }
        
        // Aggregate stamina data
        HuntAnalyzerState.totals.staminaSpent += sessionData.staminaSpent || 0;
        HuntAnalyzerState.totals.staminaRecovered += sessionData.staminaRecovered || 0;
        
        // Aggregate experience (Number() avoids string-concat bugs from legacy persisted data)
        HuntAnalyzerState.totals.experience += sessionStoredExperience(sessionData);
        
        sessionData.loot.forEach((item) => {
            if (isGoldOrDustLootItem(item)) {
                if (item.originalName === 'Gold') HuntAnalyzerState.totals.gold += item.count;
                else HuntAnalyzerState.totals.dust += item.count;
                return;
            }
            mergeAggregateEntry(
                this.state.data.aggregatedLoot,
                buildLootAggregateKey(item),
                item
            );
            accumulateLootCategoryTotals(item);
        });

        sessionData.creatures.forEach((creature) => {
            mergeCreatureAggregateEntry(this.state.data.aggregatedCreatures, creature);
            if (creature.isShiny) HuntAnalyzerState.totals.shiny += creature.count;
            if (creature.isSealed) HuntAnalyzerState.totals.sealed += creature.count;
            HuntAnalyzerState.totals.creatures += creature.count || 0;
        });
    });

    this.aggregateScan = {
      stamp,
      totals: Object.fromEntries(HUNT_ANALYZER_AGGREGATED_TOTAL_KEYS.map((key) => [key, totals[key]])),
      loot: data.aggregatedLoot,
      creatures: data.aggregatedCreatures
    };
  }
}

// Initialize data processor
const dataProcessor = new DataProcessor();

function finalizeAggregatesAfterLoadIfNeeded() {
    if (!_needsAggregateFromSessions || !HuntAnalyzerState.data.sessions.length) {
        syncSessionCountFromPersistence();
        return;
    }
    _needsAggregateFromSessions = false;
    try {
        rebuildAggregatesFromSessionsWithMerge();
    } catch (e) {
        console.error('[Hunt Analyzer] Failed to rebuild aggregates from persisted sessions:', e);
    }
}

// =======================
// 3.2. Room Display Enhancement Functions
// =======================

// Enhanced room title display with boosted and raid status
function updateRoomTitleDisplay(roomId, roomName) {
    const cachedRoomIdDisplayElement = domCache.get("mod-room-id-display");
    if (!cachedRoomIdDisplayElement) return;

    let displayText = roomName || `Room ID: ${roomId}`;
    let statusIndicators = [];

    // Check if map is boosted
    const boostedRoomId = globalThis.state?.daily?.getSnapshot?.()?.context?.boostedMap?.roomId;
    if (boostedRoomId === roomId) {
        statusIndicators.push(t('mods.huntAnalyzer.boostedIndicator'));
    }

    // Check if map is a raid using maps database
    if (typeof window !== 'undefined' && window.mapsDatabase) {
        const mapData = window.mapsDatabase.getMapById(roomId);
        if (mapData && mapData.raid === true) {
            statusIndicators.push('Raid');
        }
    }

    // Add status indicators to display text
    if (statusIndicators.length > 0) {
        displayText += ` (${statusIndicators.join(', ')})`;
    }

    cachedRoomIdDisplayElement.textContent = displayText;
}

// =======================
// 3.3. Map Filter Functions
// =======================

// Update map filter dropdown based on available maps
// Map dropdown options: farmed maps in Cyclopedia region order. With a floor selected, only maps
// that have battles on that floor are offered (the floor menu is narrowed by map the same way).
// Map and floor filters share one dropdown implementation. Each registers itself by id so
// opening one closes the others and a single document click closes them all.
const filterDropdowns = new Map();

function closeFilterDropdowns(exceptId) {
    for (const [id, dropdown] of filterDropdowns) {
        if (id !== exceptId) dropdown.close();
    }
}

function createFilterDropdown({ id, tooltip, getOptions, getSelected, getLabel, onSelect, flex, maxWidth }) {
    const dropdown = window.BAPanelStyle.dropdown({
        idPrefix: `mod-${id}-filter-dropdown`,
        tooltip,
        getOptions,
        getSelected,
        getLabel,
        onSelect,
        flex,
        maxWidth,
        onOpen: () => closeFilterDropdowns(id),
        // Read by isMapListedInFilterDropdown
        optionData: (value) => ({ mapFilterOption: String(value) })
    });
    filterDropdowns.set(id, dropdown);
    return dropdown.element;
}

function populateMapFilterMenu() {
    filterDropdowns.get('map')?.populate();
}

function getMapFilterLabel(value) {
    return value === 'ALL' ? t('mods.huntAnalyzer.allMaps') : value;
}

function getMapFilterOptions() {
    const farmedMapNames = new Set(
        HuntAnalyzerState.data.sessions
            .filter((session) => sessionMatchesFloorFilter(session))
            .map((session) => session.roomName)
    );

    // Build ordered list using region room order (same as Cyclopedia does)
    const roomNamesMap = globalThis.state?.utils?.ROOM_NAME || {};
    const regions = globalThis.state?.utils?.REGIONS || [];
    const orderedMaps = [];
    regions.forEach((region) => {
        (region.rooms || []).forEach((room) => {
            const mapName = roomNamesMap[room.id];
            if (mapName && farmedMapNames.has(mapName)) {
                orderedMaps.push(mapName);
                farmedMapNames.delete(mapName);
            }
        });
    });
    // Maps not found in regions (fallback - should be rare)
    orderedMaps.push(...Array.from(farmedMapNames).sort());

    return ['ALL', ...orderedMaps].map((value) => ({ value, label: getMapFilterLabel(value) }));
}

function selectMapFilter(mapName) {
    HuntAnalyzerState.ui.selectedMapFilter = mapName;
    // Floors differ per map: drop a floor selection the new map never recorded
    if (!getAvailableFloorFilterValues().includes(HuntAnalyzerState.ui.selectedFloorFilter)) {
        HuntAnalyzerState.ui.selectedFloorFilter = 'ALL';
    }
    filterDropdowns.get('map')?.syncLabel();
    filterDropdowns.get('floor')?.syncLabel();
    dataProcessor.aggregateData();
    renderAllSessions();
    refreshClearButtonLabel();
    const navigateButton = document.getElementById('mod-map-filter-navigate-button');
    if (navigateButton) {
        navigateButton.style.display = mapName === 'ALL' ? 'none' : 'inline-flex';
    }
}

function selectFloorFilter(value) {
    HuntAnalyzerState.ui.selectedFloorFilter = value;
    filterDropdowns.get('floor')?.syncLabel();
    populateMapFilterMenu();
    dataProcessor.aggregateData();
    renderAllSessions();
    refreshClearButtonLabel();
}

// "Go to map" button for the map that getMapName() returns when it is clicked
function createNavigateButton(getMapName) {
    const button = createStyledButton('');
    setHuntIcon(button, 'arrow-right');
    button.classList.add('ha-nav-button');
    button.title = getGoToMapLabel();
    button.setAttribute('aria-label', getGoToMapLabel());
    button.addEventListener('click', () => {
        if (!navigateToMap(getMapName())) {
            showPanelFeedback(document.getElementById(PANEL_ID), getFailedToNavigateMapLabel(), false);
        }
    });
    return button;
}

function updateMapFilterDropdown() {
    const mapFilterRow = domCache.get("mod-map-filter-row");
    if (!mapFilterRow) return;

    const mapFilterContainer = mapFilterRow.parentElement;
    if (mapFilterContainer) {
        mapFilterContainer.querySelectorAll(':scope > h3').forEach((el) => el.remove());
    }

    // Prevent listener leaks across dropdown rebuilds.
    if (documentClickHandler) {
        document.removeEventListener("click", documentClickHandler);
    }
    filterDropdowns.clear();

    const mapDropdown = createFilterDropdown({
        id: 'map',
        tooltip: t('mods.huntAnalyzer.mapFilterTooltip'),
        // Both dropdowns share the row equally, lining up with Clear All / Copy Log above
        flex: '1 1 0',
        maxWidth: '100%',
        getOptions: getMapFilterOptions,
        getSelected: () => HuntAnalyzerState.ui.selectedMapFilter,
        getLabel: getMapFilterLabel,
        onSelect: selectMapFilter
    });
    const floorDropdown = createFilterDropdown({
        id: 'floor',
        tooltip: t('mods.huntAnalyzer.floorFilterTooltip'),
        flex: '1 1 0',
        maxWidth: '100%',
        getOptions: () => getAvailableFloorFilterValues().map((value) => ({ value, label: getFloorFilterLabel(value) })),
        getSelected: () => HuntAnalyzerState.ui.selectedFloorFilter,
        getLabel: getFloorFilterLabel,
        onSelect: selectFloorFilter
    });

    documentClickHandler = () => closeFilterDropdowns();
    document.addEventListener("click", documentClickHandler);

    const navigateButton = createNavigateButton(() => HuntAnalyzerState.ui.selectedMapFilter);
    navigateButton.id = 'mod-map-filter-navigate-button';
    navigateButton.style.display = HuntAnalyzerState.ui.selectedMapFilter === 'ALL' ? 'none' : 'inline-flex';

    mapFilterRow.replaceChildren(mapDropdown, floorDropdown, navigateButton);
}

function getFloorFilterLabel(value) {
    if (value === "ALL") return t('mods.huntAnalyzer.allFloors');
    if (value === "UNKNOWN") return t('mods.huntAnalyzer.floorUnknown');
    return formatFloorPercent(value);
}

// Floors are shown as the game's difficulty percentage: floor 0 = 100%, +20% per floor (15 = 400%).
function formatFloorPercent(floor) {
    return `${100 + floor * 20}%`;
}

// Floor values recorded for the current map filter: "ALL", ascending floors, then "UNKNOWN".
function getAvailableFloorFilterValues() {
    const floors = new Set();
    let hasUnknown = false;
    for (const session of HuntAnalyzerState.data.sessions) {
        if (!sessionMatchesMapFilter(session)) continue;
        if (Number.isInteger(session.floor)) floors.add(session.floor);
        else hasUnknown = true;
    }
    const values = ["ALL", ...Array.from(floors).sort((a, b) => a - b)];
    if (hasUnknown) values.push("UNKNOWN");
    return values;
}

// =======================
// 4. Data Processing Functions
// =======================
// Draws loot and creature tiles into their containers; `rates` (tallyDropBattles) covers the same battles
function syncDropGrids(lootDiv, creatureDiv, lootEntries, creatureEntries, rates, emptyText = null) {
    const { battles } = rates;
    const prefix = getGridSignaturePrefix();
    const lootSync = syncGrid(
        lootDiv,
        lootEntries,
        {
            emptyText,
            groupOf: getLootGroup,
            collapseKind: 'loot',
            keyOf: (data) => (data.isPart || !data.parts ? buildLootAggregateKey(data) : data.groupKey),
            signatureOf: (data) => `${prefix}|${data.count}|${data.rarity}|${isFoilCard(data) ? 'foil' : ''}|${data.isPart ? 'part' : ''}|${data.parts ? data.parts.length : ''}|${getDropRateSignature(getLootEntryDropBattles(data, rates), battles)}`,
            refreshCell: (cell, data) => refreshCellRateTooltip(cell, getLootEntryDropBattles(data, rates), battles),
            buildCell: (data) => {
                const cell = createGridEntryCell();
                const iconWrapper = createGridIconWrapper();
                const lootVisual = resolveLootGridVisual(data);
                const lootRate = createDropRateOverlay(data, rates);
                if (lootRate) lootVisual.appendChild(lootRate);
                // Every loot tile carries "<name>: <count>"; a tile folding several tiers lists them instead
                if (data.parts) setLootTierTooltip(lootVisual, data);
                iconWrapper.appendChild(lootVisual);
                cell.appendChild(iconWrapper);
                return cell;
            }
        }
    );

    const creatureSync = syncGrid(
        creatureDiv,
        creatureEntries,
        {
            emptyText,
            groupOf: getCreatureGroup,
            collapseKind: 'creature',
            keyOf: (data) => (data.isPart || !data.parts ? buildCreatureAggregateKey(data) : data.groupKey),
            signatureOf: (data) => `${prefix}|${data.count}|${data.tierLevel}|${data.isPart ? 'part' : ''}|${data.parts ? data.parts.length : ''}|${getDropRateSignature(getCreatureEntryDropBattles(data, rates), battles)}`,
            refreshCell: (cell, data) => refreshCellRateTooltip(cell, getCreatureEntryDropBattles(data, rates), battles),
            buildCell: (data) => {
                const cell = createGridEntryCell();
                const iconWrapper = createGridIconWrapper();
                const creatureVisual = resolveCreatureGridVisual(data);
                if (creatureVisual instanceof HTMLElement) {
                    const creatureRate = createCreatureDropRateOverlay(data, rates);
                    if (creatureRate) creatureVisual.appendChild(creatureRate);
                }
                mountGridVisual(iconWrapper, creatureVisual, '👾');
                cell.appendChild(iconWrapper);
                return cell;
            }
        }
    );

    return { built: lootSync.built + creatureSync.built, moved: lootSync.moved + creatureSync.moved };
}

// Loot and creature lists of the panel's filters and search
function drawDropLists(lootDiv, creatureDiv) {
    refreshPanelSectionTitles();
    const [consolidatedLoot, consolidatedCreatures] = getConsolidatedLootAndCreatures();
    refreshExpandAllButton(consolidatedLoot, consolidatedCreatures);
    const synced = syncDropGrids(
        lootDiv,
        creatureDiv,
        expandGroupedEntries(sortLootTiles(filterGridEntriesBySearch(consolidatedLoot, 'loot')), 'loot'),
        expandGroupedEntries(sortCreatureTiles(filterGridEntriesBySearch(consolidatedCreatures, 'creature')), 'creature'),
        getFilteredDropRates(),
        isSearchActive() ? t('mods.huntAnalyzer.searchNoMatches') : null
    );
    return { entries: consolidatedLoot.length + consolidatedCreatures.length, ...synced };
}

// Renders all stored game sessions to the analyzer panel.
// Keeps one persistent grid per container and only rebuilds cells whose data changed (a battle
// touches a few drops, but every rate badge shares the battle count, so those cells are re-signed).
// Existing cells are reused and re-ordered instead of recreating every portrait on each battle.
// groupOf(data) -> { id, label } puts a Codex-style header (title between separator lines) in front of each
// run of entries from the same group; no headers when everything is in one group.
// Returns how many tiles were built and how many nodes were moved, added or removed.
function syncGrid(container, entries, { keyOf, signatureOf, buildCell, refreshCell, groupOf, emptyText, collapseKind }) {
    if (!container._haGrid || container._haGrid.parentNode !== container) {
        container.innerHTML = '';
        container._haGrid = createUnifiedGridContainer();
        container._haCells = new Map();
        container._haHeaders = new Map();
        container.appendChild(container._haGrid);
    }
    const grid = container._haGrid;
    const cells = container._haCells;
    container._haEmpty?.remove();
    const seen = new Set();
    const seenHeaders = new Set();
    const showHeaders = !!groupOf && entries.length > 0;
    // Total quantity per group, shown after the header title
    const groupTotals = new Map();
    const groups = showHeaders ? entries.map(groupOf) : null;
    if (showHeaders) {
        entries.forEach((data, index) => {
            const id = groups[index].id;
            groupTotals.set(id, (groupTotals.get(id) || 0) + (data.count || 0));
        });
    }
    let built = 0;
    let moved = 0;
    let lastGroupId = null;
    let anchor = grid.firstChild;
    const place = (node) => {
        if (node === anchor) {
            anchor = anchor.nextSibling;
        } else {
            grid.insertBefore(node, anchor);
            moved++;
        }
    };
    for (const [index, data] of entries.entries()) {
        if (showHeaders) {
            const group = groups[index];
            if (group.id !== lastGroupId) {
                let header = container._haHeaders.get(group.id);
                if (!header) {
                    header = createGridGroupHeader(container, collapseKind, group.id);
                    container._haHeaders.set(group.id, header);
                }
                updateGroupToggle(header, isGroupCollapsed(collapseKind, group.id));
                setTextIfChanged(header._haTitle, `${group.label} (${formatExactInt(groupTotals.get(group.id) || 0)})`);
                header.style.paddingTop = lastGroupId === null ? '0' : '';
                seenHeaders.add(group.id);
                place(header);
                lastGroupId = group.id;
            }
        }
        const key = keyOf(data);
        const signature = signatureOf(data, key);
        seen.add(key);
        let record = cells.get(key);
        if (!record || record.signature !== signature) {
            const cell = buildCell(data);
            built++;
            moveNativeTitlesToHuntTooltip(cell);
            if (record?.cell.parentNode === grid) {
                if (record.cell === anchor) anchor = cell;
                grid.replaceChild(cell, record.cell);
            }
            record = { cell, signature };
            cells.set(key, record);
        } else if (refreshCell) {
            refreshCell(record.cell, data, key);
        }
        record.cell._haGroup = showHeaders ? groups[index].id : null;
        const display = showHeaders && isGroupCollapsed(collapseKind, groups[index].id) ? 'none' : '';
        if (record.cell.style.display !== display) record.cell.style.display = display;
        place(record.cell);
    }
    for (const [id, header] of container._haHeaders) {
        if (seenHeaders.has(id)) continue;
        header.remove();
        moved++;
        container._haHeaders.delete(id);
    }
    for (const [key, record] of cells) {
        if (seen.has(key)) continue;
        record.cell.remove();
        moved++;
        cells.delete(key);
    }
    if (!entries.length) {
        if (!container._haEmpty) {
            container._haEmpty = document.createElement('div');
            container._haEmpty.className = 'ha-grid-empty';
        }
        container._haEmpty.textContent = emptyText || t('mods.huntAnalyzer.noDrops');
        grid.appendChild(container._haEmpty);
    }
    return { built, moved };
}

// Groups (Equipment, Sealed, ...) the user folded away, saved as "<loot|creature>:<group id>"
const COLLAPSED_GROUPS_KEY = 'huntAnalyzerCollapsedGroups';
const collapsedGroups = (() => {
    try { return new Set(JSON.parse(localStorage.getItem(COLLAPSED_GROUPS_KEY) || '[]')); } catch (_) { return new Set(); }
})();
function isGroupCollapsed(kind, groupId) {
    return collapsedGroups.has(`${kind}:${groupId}`);
}
function updateGroupToggle(header, collapsed) {
    const label = collapsed ? t('mods.huntAnalyzer.expandGroup') : t('mods.huntAnalyzer.collapseGroup');
    if (header._haToggleLabel === label) return;
    header._haToggleLabel = label;
    window.BAPanelStyle.setIcon(header._haToggle, collapsed ? 'plus' : 'minus');
    header._haToggle.title = label;
}
function createGridGroupHeader(container, kind, groupId) {
    // Same as the Loot / Creatures section title: separator, title, separator, with a fold button after the last separator
    const { header, title } = window.BAPanelStyle.titledSeparator();
    header.style.gridColumn = '1 / -1';
    header._haTitle = title;
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.style.cssText = 'flex:none;padding:0;border:0;background:none;color:inherit;cursor:pointer;display:inline-flex;';
    toggle.addEventListener('click', () => {
        const key = `${kind}:${groupId}`;
        const collapsed = !collapsedGroups.delete(key);
        if (collapsed) collapsedGroups.add(key);
        try { localStorage.setItem(COLLAPSED_GROUPS_KEY, JSON.stringify([...collapsedGroups])); } catch (_) { /* ignore */ }
        for (const record of container._haCells.values()) {
            if (record.cell._haGroup === groupId) record.cell.style.display = collapsed ? 'none' : '';
        }
        updateGroupToggle(header, collapsed);
    });
    header._haToggle = toggle;
    header.appendChild(toggle);
    return header;
}

// Loot groups, split by getItemCategory.
const LOOT_GROUP_LABEL_KEYS = { 1: 'lootGroupRunes', 2: 'lootGroupEquipment', 3: 'lootGroupItems', 4: 'lootGroupCards' };
// Panel order of the loot sections: Equipment, Cards, Items, Runes (equipment and cards first as on the
// game's own reward screen, fixed so it does not change with the language), then the usual item order
const LOOT_GROUP_PANEL_RANK = { 2: 1, 4: 2, 3: 3, 1: 4 };
function compareLootGroups(a, b) {
    return LOOT_GROUP_PANEL_RANK[getItemCategory(a)] - LOOT_GROUP_PANEL_RANK[getItemCategory(b)];
}
function compareLootEntriesByGroupName(a, b) {
    return compareLootGroups(a, b) || compareLootEntries(a, b);
}

function sortLootTiles(entries) {
    return sortGridEntries(entries, compareLootEntriesByGroupName, {
        getRarity: (entry) => entry.rarity || 0,
        compareGroup: compareLootGroups
    });
}
function sortCreatureTiles(entries) {
    return sortGridEntries(entries, compareCreatureEntries, {
        getRarity: (entry) => entry.tierLevel || 0,
        compareGroup: compareCreatureGroups
    });
}

// Group objects are shared per language, so sorting and rendering never call t() per entry
let groupLabelCacheLocale = null;
const groupLabelCache = new Map();
function getCachedGroup(id, labelKey) {
    const locale = api.i18n.getLocale?.() || '';
    if (locale !== groupLabelCacheLocale) {
        groupLabelCache.clear();
        groupLabelCacheLocale = locale;
    }
    const cacheKey = `${id}|${labelKey}`;
    let group = groupLabelCache.get(cacheKey);
    if (!group) {
        group = { id, label: t('mods.huntAnalyzer.' + labelKey) };
        groupLabelCache.set(cacheKey, group);
    }
    return group;
}

function getLootGroup(item) {
    const category = getItemCategory(item);
    return getCachedGroup(category, LOOT_GROUP_LABEL_KEYS[category]);
}

// Creature groups, same order as compareCreatureEntries: shiny, then sealed, then the rest.
function getCreatureGroup(creature) {
    // An expanded part stays under its tile's header
    if (creature.parentEntry) creature = creature.parentEntry;
    if (creature.isShiny) return getCachedGroup(1, 'shiny');
    if (creature.isSealed) return getCachedGroup(2, 'sealed');
    return getCachedGroup(3, 'creatureGroupNormal');
}

// Search box. Words match the name; key:value terms narrow further, all terms must match, -term excludes.
//   type:rune|equipment|item  type:shiny|sealed|normal   rarity:4  tier:3+  t5  t3+  t2-4   rate:<5   count:>10
//   Plain words also match a rarity name (legendary, epic, rare, uncommon, common, ...) of any tier the
//   entry dropped in, and shiny / sealed / normal; tier:epic+ and tier:rare-legendary take names too.
// An unknown key, or a number test that is still being typed, never empties the lists: unknown keys are
// matched as plain text and unfinished tests are ignored.
const SEARCH_KEYS = { type: 'type', rarity: 'rarity', tier: 'rarity', rate: 'rate', count: 'count' };

const RARITY_WORD_NUMBERS = { common: 1, uncommon: 2, rare: 3, epic: 4, mythic: 4, legendary: 5 };

function normalizeRarityWords(value) {
    return value.replace(/[a-z]+/g, (word) => RARITY_WORD_NUMBERS[word] ?? word);
}

function parseSearchQuery(text) {
    const terms = [];
    const re = /(-?)(?:([a-z]+):)?(?:"([^"]*)"|(\S+))/gi;
    let match;
    while ((match = re.exec(text || '')) !== null) {
        const negate = match[1] === '-';
        const rawKey = (match[2] || '').toLowerCase();
        let value = (match[3] ?? match[4] ?? '').toLowerCase();
        // "rate:" with nothing after it yet: the key alone, judged later as unfinished
        const bare = /^([a-z]+):$/.exec(value);
        if (!rawKey && bare && SEARCH_KEYS[bare[1]]) {
            terms.push({ negate, key: SEARCH_KEYS[bare[1]], value: '' });
            continue;
        }
        // Tier shorthand as in the game's tier filters: t5, t3+, t2-4, t>=3 (same as tier:...)
        const shorthand = !rawKey && /^t(.+)$/.exec(value);
        if (rawKey && SEARCH_KEYS[rawKey]) {
            terms.push({ negate, key: SEARCH_KEYS[rawKey], value });
        } else if (shorthand && parseNumberTest(shorthand[1])) {
            terms.push({ negate, key: 'rarity', value: shorthand[1] });
        } else {
            terms.push({ negate, key: null, value: rawKey ? `${rawKey}:${value}` : value });
        }
    }
    return terms;
}

// ">=5", "<5", "5", "3+", "2-4" -> test function, or null while the text is not a valid test
function parseNumberTest(value) {
    let m = /^(>=|<=|>|<|=)?(\d+(?:\.\d+)?)(\+)?$/.exec(value);
    if (m) {
        const n = parseFloat(m[2]);
        const op = m[3] ? '>=' : (m[1] || '=');
        return (x) => window.BASearch.compare(x, op, n);
    }
    m = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(value);
    if (m) {
        const lo = parseFloat(m[1]);
        const hi = parseFloat(m[2]);
        return (x) => x >= Math.min(lo, hi) && x <= Math.max(lo, hi);
    }
    return null;
}

// true/false, or null when the term cannot be judged yet (ignored)
function matchSearchTerm(term, facts) {
    let ok;
    if (term.key === null) {
        if (!term.value || term.value === '-') return null;
        ok = facts.name.includes(term.value) || facts.words.includes(term.value);
    } else if (term.key === 'type') {
        if (!term.value) return null;
        ok = facts.types.some((type) => type.startsWith(term.value));
    } else {
        const test = parseNumberTest(term.key === 'rarity' ? normalizeRarityWords(term.value) : term.value);
        if (!test) return null;
        ok = test(facts[term.key]);
    }
    return term.negate ? !ok : ok;
}

function getLootRarityText(item) {
    return item._descriptiveRarity || window.inventoryDatabase?.rarityText?.[item.rarity] || '';
}

function getLootSearchFacts(item, dropBattles, battles) {
    const category = getItemCategory(item);
    const types = [['rune'], ['equipment', 'equip'], ['item', 'other'], ['card', 'codex']][category - 1].slice();
    types.push(t('mods.huntAnalyzer.' + LOOT_GROUP_LABEL_KEYS[category]).toLowerCase());
    // Every rarity the item dropped in, not just its best one
    const words = (item.parts || [item]).map((part) => String(getLootRarityText(part)).toLowerCase()).filter(Boolean);
    if (isFoilCard(item)) words.push('foil');
    return {
        name: (item.originalName || '').toLowerCase(),
        words,
        types,
        rarity: item.rarity || 0,
        count: item.count || 0,
        rate: battles ? (dropBattles / battles) * 100 : 0
    };
}

function getCreatureSearchFacts(creature, dropBattles, battles) {
    const types = ['creature'];
    if (creature.isShiny) types.push('shiny');
    if (creature.isSealed) types.push('sealed');
    if (!creature.isShiny && !creature.isSealed) types.push('normal', t('mods.huntAnalyzer.creatureGroupNormal').toLowerCase());
    // Every tier the creature dropped in, not just its best one
    const words = (creature.parts || [creature]).map((part) => String(part.tierName || '').toLowerCase());
    words.push(...types.filter((type) => type === 'shiny' || type === 'sealed' || type === 'normal'));
    return {
        name: (creature.originalName || '').toLowerCase(),
        words,
        types,
        rarity: creature.tierLevel || 0,
        count: creature.count || 0,
        rate: battles ? (dropBattles / battles) * 100 : 0
    };
}

function isSearchActive() {
    return !!HuntAnalyzerState.ui.searchQuery;
}

// Entries of the loot or creature list that match the search box (all of them while it is empty)
function filterGridEntriesBySearch(entries, kind) {
    const terms = parseSearchQuery(HuntAnalyzerState.ui.searchQuery);
    if (!terms.length) return entries;
    const rates = getFilteredDropRates();
    const { battles } = rates;
    const isLoot = kind === 'loot';
    const getFacts = isLoot ? getLootSearchFacts : getCreatureSearchFacts;
    return entries.filter((entry) => {
        const dropBattles = isLoot
            ? getLootEntryDropBattles(entry, rates)
            : getCreatureEntryDropBattles(entry, rates);
        const facts = getFacts(entry, dropBattles, battles);
        return terms.every((term) => matchSearchTerm(term, facts) !== false);
    });
}

function getGridSignaturePrefix() {
    const { settings } = HuntAnalyzerState;
    return `${api.i18n.getLocale?.() || ''}|${settings.showDropRates !== false ? 1 : 0}`;
}

function renderAllSessions() {
    if (!document.getElementById(PANEL_ID)) {
        return; // Panel is not open
    }

    const lootDiv = domCache.get("mod-loot-display");
    const creatureDiv = domCache.get("mod-creature-drop-display");
    if (!lootDiv || !creatureDiv) {
        console.warn("[Hunt Analyzer] Render target divs not available. Panel might not be open.");
        return;
    }

    const startedAt = performance.now();
    dataProcessor.aggregateData();
    const gridsAt = performance.now();
    // The Advanced view covers the lists; they are drawn again when it closes
    const { entries, built, moved } = HuntAnalyzerState.settings.advancedOpen
        ? { entries: 0, built: 0, moved: 0 }
        : drawDropLists(lootDiv, creatureDiv);

    const tooltipAt = performance.now();
    refreshHuntTooltip(moved > 0);
    const statsAt = performance.now();
    // Settings that change the tiles (drop rates) also apply to the open map details
    const advancedView = domCache.get('ha-advanced');
    if (advancedView) advancedView.drawn = null;
    updatePanelDisplay(); // Update overall rates after rendering all sessions
    const endedAt = performance.now();
    recordTiming(
        _gridTimings,
        'Grid redraw',
        endedAt - startedAt,
        `${(endedAt - startedAt).toFixed(1)}ms: totals ${(gridsAt - startedAt).toFixed(1)}, tiles ${(tooltipAt - gridsAt).toFixed(1)}, ` +
        `tooltip ${(statsAt - tooltipAt).toFixed(1)}, stats ${(endedAt - statsAt).toFixed(1)} | ` +
        `${entries} entries, ${built} built, ${moved} moved`
    );
}


// PROCESSES THE CONTENT OF AN AUTOPLAY SUMMARY USING A 'serverResults' OBJECT.
// This function now extracts data from the serverResults and adds it to the
// `allGameSessionsData` array. It does NOT render directly.
// serverResults - The structured data containing game outcome, loot, and creature drops.
function processAutoplaySummary(serverResults) {
    dataProcessor.processSession(serverResults);

    // Trigger re-render - use requestAnimationFrame to batch DOM updates. The filter dropdown is
    // only rebuilt when this battle was on a map it doesn't list yet.
    const roomName = HuntAnalyzerState.data.sessions[HuntAnalyzerState.data.sessions.length - 1]?.roomName;
    requestAnimationFrame(() => {
        renderAllSessions();
        if (!isMapListedInFilterDropdown(roomName)) {
            populateMapFilterMenu();
        }
    });
}

function isMapListedInFilterDropdown(roomName) {
    const menu = document.getElementById('mod-map-filter-dropdown-menu');
    return !!menu && Array.from(menu.querySelectorAll('[data-map-filter-option]')).some((option) => option.dataset.mapFilterOption === roomName);
}


function calculateRawHourlyRates(timeHours, stats) {
    if (timeHours <= 0) {
        return { sessions: 0, gold: 0, creatures: 0, equipment: 0, experience: 0, staminaSpent: 0 };
    }
    return {
        sessions: Math.floor(stats.sessions / timeHours),
        gold: Math.floor(stats.gold / timeHours),
        creatures: Math.floor(stats.creatures / timeHours),
        equipment: Math.round(stats.equipment / timeHours),
        experience: Math.floor(stats.experience / timeHours),
        staminaSpent: Math.floor(stats.staminaSpent / timeHours)
    };
}

function calculateEfficiencyMetrics(stats) {
    const notAvailable = t('mods.huntAnalyzer.notAvailable');
    return {
        goldPerStamina: stats.staminaSpent > 0 ? formatLocaleNumber(stats.gold / stats.staminaSpent, 2) : notAvailable,
        sessionsPerStamina: stats.staminaSpent > 0 ? formatLocaleNumber(stats.sessions / stats.staminaSpent, 3) : notAvailable
    };
}

function getSummaryRoomDisplayName(sessions) {
    const uniqueMaps = new Set(sessions.map((s) => s.roomName));
    if (uniqueMaps.size === 0) return t('mods.huntAnalyzer.notAvailable');
    if (uniqueMaps.size === 1) return Array.from(uniqueMaps)[0];
    return `${t('mods.huntAnalyzer.allMaps')} (${uniqueMaps.size} ${t('mods.huntAnalyzer.maps')})`;
}

function formatFloorSessionBreakdown(sessions) {
    // Keyed by floor number, or "UNKNOWN" for sessions recorded before floor capture
    const floorSessions = new Map();
    sessions.forEach((session) => {
        const floorKey = Number.isInteger(session.floor) ? session.floor : 'UNKNOWN';
        if (!floorSessions.has(floorKey)) {
            floorSessions.set(floorKey, { sessions: 0, wins: 0, losses: 0 });
        }
        const floorStats = floorSessions.get(floorKey);
        floorStats.sessions += 1;
        if (session.victory === true) floorStats.wins += 1;
        else if (session.victory === false) floorStats.losses += 1;
    });
    // One floor: the Battles line already says it
    if (floorSessions.size <= 1) return '';
    return Array.from(floorSessions.entries())
        .sort((a, b) => {
            if (a[0] === 'UNKNOWN') return 1;
            if (b[0] === 'UNKNOWN') return -1;
            return a[0] - b[0];
        })
        .map(([floorKey, stats]) => `${getFloorFilterLabel(floorKey)}: ${stats.sessions}`)
        .join(' | ');
}

function getSessionGoldAndDust(session) {
    let gold = typeof session.gold === 'number' ? session.gold : 0;
    let dust = typeof session.dust === 'number' ? session.dust : 0;
    if ((typeof session.gold !== 'number' || typeof session.dust !== 'number') && Array.isArray(session.loot)) {
        session.loot.forEach((item) => {
            if (!item || typeof item.count !== 'number') return;
            if (typeof session.gold !== 'number' && item.originalName === 'Gold') gold += item.count;
            else if (typeof session.dust !== 'number' && item.originalName === 'Dust') dust += item.count;
        });
    }
    return { gold, dust };
}

function parsePossibleGoldValue(value) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function registerCreatureSellValueByMonsterId(monsterId, goldValue, dustValue = 0) {
    const normalizedId = typeof monsterId === 'string' ? monsterId : String(monsterId ?? '');
    const parsedGold = parsePossibleGoldValue(goldValue);
    const parsedDust = parsePossibleGoldValue(dustValue);
    if (parsedGold <= 0 && parsedDust <= 0) return;
    huntAnalyzerPendingCreatureSellEvents.push({ monsterId: normalizedId || null, goldValue: parsedGold, dustValue: parsedDust });
    reconcilePendingCreatureSellEventsIntoSessions();
}

function getSessionCreatureDropCount(session) {
    if (!session || !Array.isArray(session.creatures)) return 0;
    return session.creatures.reduce((acc, creature) => acc + Math.max(0, Number(creature?.count) || 0), 0);
}

function getSessionCapturedCreatureSellValues(session) {
    if (!session || !Array.isArray(session.capturedCreatureSellValues)) return [];
    return session.capturedCreatureSellValues;
}

function getSessionEquipmentDropCount(session) {
    if (!session || !Array.isArray(session.loot)) return 0;
    return session.loot.reduce((acc, item) => {
        if (!item?.isEquipment) return acc;
        return acc + Math.max(0, Number(item?.count) || 0);
    }, 0);
}

function getSessionCapturedDisenchantDustValues(session) {
    if (!session || !Array.isArray(session.capturedDisenchantDustValues)) return [];
    return session.capturedDisenchantDustValues;
}

function registerDisenchantDustValueByEquipmentId(equipmentId, dustValue) {
    const normalizedId = typeof equipmentId === 'string' ? equipmentId : String(equipmentId ?? '');
    const parsedDust = parsePossibleGoldValue(dustValue);
    if (parsedDust <= 0) return;
    huntAnalyzerPendingDisenchantDustEvents.push({ equipmentId: normalizedId || null, dustValue: parsedDust });
    reconcilePendingDisenchantDustEventsIntoSessions();
}

// Attaches each pending event to the newest battle that still has room for it (a battle holds at
// most one captured value per drop; an id already captured is a duplicate and is dropped).
// Matched events are removed; unmatched ones wait for a later battle, newest MAX kept.
function reconcilePendingEventsIntoSessions(events, { idKey, capturedKey, getCapacity, toEntry, describe }) {
    const sessions = HuntAnalyzerState?.data?.sessions;
    if (!Array.isArray(sessions) || sessions.length === 0 || events.length === 0) return;

    const unmatched = events.filter((event) => {
        for (let i = sessions.length - 1; i >= 0; i--) {
            const session = sessions[i];
            const capacity = getCapacity(session);
            if (capacity <= 0) continue;
            if (!Array.isArray(session[capturedKey])) {
                session[capturedKey] = [];
            }
            const captured = session[capturedKey];
            if (event[idKey] && captured.some((entry) => entry && entry[idKey] === event[idKey])) {
                return false;
            }
            if (captured.length >= capacity) continue;
            captured.push(toEntry(event));
            markSessionDataChanged(session);
            console.debug(`[Hunt Analyzer] Reconciled ${describe(event)} into session: room=${session.roomName || 'Unknown'} (id=${event[idKey] || 'n/a'})`);
            return false;
        }
        return true;
    });
    events.splice(0, events.length, ...unmatched.slice(-HUNT_ANALYZER_MAX_PENDING_EVENTS));
}

function reconcilePendingDisenchantDustEventsIntoSessions() {
    reconcilePendingEventsIntoSessions(huntAnalyzerPendingDisenchantDustEvents, {
        idKey: 'equipmentId',
        capturedKey: 'capturedDisenchantDustValues',
        getCapacity: getSessionEquipmentDropCount,
        toEntry: (event) => ({ equipmentId: event.equipmentId, dustValue: event.dustValue }),
        describe: (event) => `disenchant +${event.dustValue} dust`
    });
}

function reconcilePendingCreatureSellEventsIntoSessions() {
    reconcilePendingEventsIntoSessions(huntAnalyzerPendingCreatureSellEvents, {
        idKey: 'monsterId',
        capturedKey: 'capturedCreatureSellValues',
        getCapacity: getSessionCreatureDropCount,
        toEntry: (event) => ({ monsterId: event.monsterId, goldValue: event.goldValue, dustValue: event.dustValue || 0 }),
        describe: (event) => `creature value +${event.goldValue}g${event.dustValue > 0 ? ` +${event.dustValue} dust` : ''}`
    });
}

// tRPC request input for procedure 0 (body `{"0":{"json":...}}`), or null when unreadable.
function readTrpcRequestJson(fetchArgs) {
    try {
        const bodyRaw = fetchArgs?.[1]?.body;
        const bodyObj = typeof bodyRaw === 'string' ? JSON.parse(bodyRaw) : bodyRaw;
        return bodyObj?.[0]?.json ?? null;
    } catch (_e) {
        return null;
    }
}

// Splits an integer total over `count` shares; the remainder goes to the first share.
function splitEvenly(total, count) {
    const share = Math.floor(total / count);
    return Array.from({ length: count }, (_, index) => share + (index === 0 ? total - share * count : 0));
}

// Game API responses that carry value for items/creatures dropped while hunting.
// Each handler gets the response payload and the parsed request input.
const HUNT_ANALYZER_TRACKED_TRPC_ROUTES = [
    {
        path: '/api/trpc/game.sellMonster',
        handle(payload) {
            registerCreatureSellValueByMonsterId(payload.soldMonsterId, payload.goldValue, payload.dustDiff ?? payload.dustValue);
        }
    },
    {
        path: '/api/trpc/inventory.monsterSqueezer',
        handle(payload, requestJson) {
            const dustDiff = parsePossibleGoldValue(payload.dustDiff ?? payload.dustValue);
            if (dustDiff <= 0) return;
            const monsterIds = Array.isArray(requestJson) ? requestJson : [];
            if (monsterIds.length === 0) {
                registerCreatureSellValueByMonsterId(null, 0, dustDiff);
                return;
            }
            splitEvenly(dustDiff, monsterIds.length).forEach((shareDust, index) => {
                registerCreatureSellValueByMonsterId(monsterIds[index], 0, shareDust);
            });
        }
    },
    {
        path: '/api/trpc/quest.plantEat',
        handle(payload, requestJson) {
            const goldValue = parsePossibleGoldValue(payload.goldValue);
            if (goldValue <= 0) return;
            // Spread the value over the eaten monsters when the request names them
            const monsterIds = Array.isArray(requestJson?.monsterIds) ? requestJson.monsterIds : [];
            if (monsterIds.length === 0) {
                registerCreatureSellValueByMonsterId(null, goldValue);
                return;
            }
            splitEvenly(goldValue, monsterIds.length).forEach((share, index) => {
                registerCreatureSellValueByMonsterId(monsterIds[index], share);
            });
        }
    },
    {
        path: '/api/trpc/game.equipToDust',
        handle(payload, requestJson) {
            const dustDiff = parsePossibleGoldValue(payload.dustDiff);
            if (dustDiff <= 0) {
                console.warn(`[Hunt Analyzer] equipToDust dustDiff invalid (${payload.dustDiff}); skipping`);
                return;
            }
            const equipmentId = typeof requestJson === 'string'
                ? requestJson
                : (requestJson && typeof requestJson === 'object' ? requestJson.equipmentId || null : null);
            registerDisenchantDustValueByEquipmentId(equipmentId, dustDiff);
        }
    }
];

function installCreatureSellTrackingFetchHook() {
    if (typeof window === 'undefined' || typeof window.fetch !== 'function' || huntAnalyzerOriginalFetch) {
        return;
    }

    huntAnalyzerOriginalFetch = window.fetch;
    huntAnalyzerFetchWrapper = async function(...args) {
        const response = await huntAnalyzerOriginalFetch.apply(this, args);
        try {
            const url = typeof args[0] === 'string' ? args[0] : (args[0]?.url || '');
            const route = typeof url === 'string'
                ? HUNT_ANALYZER_TRACKED_TRPC_ROUTES.find(({ path }) => url.includes(path))
                : null;
            if (route) {
                response.clone().json().then((data) => {
                    const payload = Array.isArray(data) ? data[0]?.result?.data?.json : null;
                    if (!payload) {
                        console.warn(`[Hunt Analyzer] ${route.path} payload missing; skipping`);
                        return;
                    }
                    route.handle(payload, readTrpcRequestJson(args));
                }).catch(() => {});
            }
        } catch (_e) {
            // Non-fatal: tracking should never block requests.
        }
        return response;
    };
    window.fetch = huntAnalyzerFetchWrapper;
}

function getSessionCreatureSellValue(session) {
    if (!session || !Array.isArray(session.creatures) || session.creatures.length === 0) return 0;
    const capturedValues = getSessionCapturedCreatureSellValues(session);
    const capturedTotal = capturedValues.reduce((acc, entry) => acc + parsePossibleGoldValue(entry?.goldValue), 0);
    return capturedTotal > 0 ? capturedTotal : 0;
}

function getSessionCreatureSqueezeDustValue(session) {
    if (!session || !Array.isArray(session.creatures) || session.creatures.length === 0) return 0;
    const capturedValues = getSessionCapturedCreatureSellValues(session);
    return capturedValues.reduce((acc, entry) => acc + parsePossibleGoldValue(entry?.dustValue), 0);
}

function getSessionDisenchantDustValue(session) {
    const capturedValues = getSessionCapturedDisenchantDustValues(session);
    return capturedValues.reduce((acc, entry) => acc + parsePossibleGoldValue(entry?.dustValue), 0);
}

function getFilteredGoldBreakdown() {
    const includeCreatureSellValue = HuntAnalyzerState.settings.includeCreatureSellValue !== false;
    // The Dragon Plant belongs to no map, so it counts only without a filter
    const includeDragonPlantCollect = HuntAnalyzerState.settings.includeDragonPlantCollect !== false
        && HuntAnalyzerState.ui.selectedMapFilter === 'ALL' && HuntAnalyzerState.ui.selectedFloorFilter === 'ALL';
    const { lootGold: baseGold, creatureSellGold } = getFilteredSessionStats();

    const dragonPlantBonusGold = includeDragonPlantCollect
        ? Math.max(0, Math.floor(Number(HuntAnalyzerState.totals.dragonPlantBonusGold) || 0))
        : 0;

    let total = baseGold;
    if (includeCreatureSellValue) {
        total += creatureSellGold;
    }
    if (includeDragonPlantCollect) {
        total += dragonPlantBonusGold;
    }

    return {
        baseGold: Math.max(0, Math.floor(baseGold)),
        creatureSellGold: Math.max(0, Math.floor(creatureSellGold)),
        dragonPlantBonusGold,
        includeCreatureSellValue,
        includeDragonPlantCollect,
        total: Math.max(0, Math.floor(total))
    };
}

function getSessionDustBreakdown(session) {
    const lootDust = Math.max(0, getSessionGoldAndDust(session).dust);
    const equipmentDisenchantDust = Math.max(0, getSessionDisenchantDustValue(session));
    const creatureSqueezeDust = Math.max(0, getSessionCreatureSqueezeDustValue(session));
    return {
        lootDust,
        equipmentDisenchantDust,
        creatureSqueezeDust,
        total: lootDust + equipmentDisenchantDust + creatureSqueezeDust
    };
}

function getFilteredDustBreakdown() {
    const includeDisenchantedEquipments = HuntAnalyzerState.settings.includeDisenchantedEquipments !== false;
    const stats = getFilteredSessionStats();
    const lootDust = stats.lootDust;
    const equipmentDisenchantDust = includeDisenchantedEquipments ? stats.disenchantDust : 0;
    const creatureSqueezeDust = includeDisenchantedEquipments ? stats.creatureSqueezeDust : 0;
    return {
        lootDust: Math.max(0, Math.floor(lootDust)),
        equipmentDisenchantDust: Math.max(0, Math.floor(equipmentDisenchantDust)),
        creatureSqueezeDust: Math.max(0, Math.floor(creatureSqueezeDust)),
        includeDisenchantedEquipments,
        total: Math.max(0, Math.floor(lootDust + equipmentDisenchantDust + creatureSqueezeDust))
    };
}

function getEffectiveSessionGold(session, includeCreatureSellValue = HuntAnalyzerState.settings.includeCreatureSellValue !== false) {
    const baseGold = getSessionGoldAndDust(session).gold;
    if (!includeCreatureSellValue) {
        return baseGold;
    }
    return baseGold + getSessionCreatureSellValue(session);
}

function getDragonPlantAutocollectSummaryStatus() {
    if (HuntAnalyzerState.settings.includeDragonPlantCollect === false) {
        return null;
    }

    const plantDetails = getDragonPlantTooltipDetails();
    if (!plantDetails || plantDetails.collectCount <= 0) {
        return null;
    }
    return `${formatExpValue(plantDetails.totalBonusGold)} (${plantDetails.collectCount}x)`;
}

function registerDragonPlantCollectEvent(withdrawnFromPlant) {
    const withdrawn = Math.max(0, Math.floor(Number(withdrawnFromPlant) || 0));
    if (withdrawn <= 0) return;

    const bonusGold = Math.floor(withdrawn * DRAGON_PLANT_COLLECT_BONUS_RATE);
    if (bonusGold <= 0) return;

    HuntAnalyzerState.totals.dragonPlantBonusGold += bonusGold;

    if (huntAnalyzerPlantCollectBurstTimeoutId == null) {
        HuntAnalyzerState.totals.dragonPlantCollects += 1;
    }
    clearTimeout(huntAnalyzerPlantCollectBurstTimeoutId);
    huntAnalyzerPlantCollectBurstTimeoutId = setTimeout(() => {
        huntAnalyzerPlantCollectBurstTimeoutId = null;
    }, HUNT_ANALYZER_PLANT_COLLECT_BURST_MS);
}

function trackDragonPlantCollectionValue() {
    if (HuntAnalyzerState.settings.includeDragonPlantCollect === false) {
        huntAnalyzerLastObservedPlantGold = null;
        return;
    }

    const plantGoldRaw = globalThis.state?.player?.getSnapshot?.()?.context?.questLog?.plant?.gold;
    const plantGold = Number(plantGoldRaw);
    if (!Number.isFinite(plantGold) || plantGold < 0) return;

    if (Number.isFinite(huntAnalyzerLastObservedPlantGold) && plantGold < huntAnalyzerLastObservedPlantGold) {
        const collected = Math.floor(huntAnalyzerLastObservedPlantGold - plantGold);
        registerDragonPlantCollectEvent(collected);
    }
    huntAnalyzerLastObservedPlantGold = plantGold;
}

function getDragonPlantTooltipDetails() {
    if (HuntAnalyzerState.settings.includeDragonPlantCollect === false) {
        return null;
    }
    const collectCount = Math.max(0, Math.floor(Number(HuntAnalyzerState.totals.dragonPlantCollects) || 0));
    const totalBonusGold = Math.max(0, Math.floor(Number(HuntAnalyzerState.totals.dragonPlantBonusGold) || 0));
    return {
        collectCount,
        totalBonusGold
    };
}

function createEmptyMapGroupStats(fallbackStartTime) {
    return {
        sessions: 0,
        wins: 0,
        losses: 0,
        loot: new Map(),
        creatures: new Map(),
        totalGold: 0,
        totalLootGold: 0,
        totalCreatureSellGold: 0,
        totalDust: 0,
        totalLootDust: 0,
        totalDisenchantDust: 0,
        totalCreatureSqueezeDust: 0,
        totalStamina: 0,
        totalExperience: 0,
        totalEquipment: 0,
        totalCreatures: 0,
        totalShiny: 0,
        totalSealed: 0,
        startTime: fallbackStartTime,
        endTime: fallbackStartTime,
        hasTimestamps: false,
        battleTime: createBattleTimeTally(),
        // key -> battles it dropped in (a stack or duplicate in one battle counts once), for drop rates
        lootBattlesByKey: new Map(),
        creatureBattlesByKey: new Map()
    };
}

function ingestSessionIntoMapGroup(group, session, overallStartTime) {
    group.sessions += 1;
    if (session.victory === true) group.wins += 1;
    else if (session.victory === false) group.losses += 1;

    const { gold: sessionLootGold } = getSessionGoldAndDust(session);
    const sessionDust = getSessionDustBreakdown(session);
    const sessionCreatureSellGold = getSessionCreatureSellValue(session);
    group.totalLootGold += sessionLootGold;
    group.totalCreatureSellGold += sessionCreatureSellGold;
    group.totalGold += getEffectiveSessionGold(session);
    group.totalLootDust += sessionDust.lootDust;
    group.totalDisenchantDust += sessionDust.equipmentDisenchantDust;
    group.totalCreatureSqueezeDust += sessionDust.creatureSqueezeDust || 0;
    group.totalDust += sessionDust.total;
    group.totalStamina += session.staminaSpent || 0;
    group.totalExperience += sessionStoredExperience(session);
    addSessionToBattleTimeTally(group.battleTime, session);

    if (session.timestamp) {
        group.hasTimestamps = true;
        group.startTime = Math.min(group.startTime, session.timestamp);
        group.endTime = Math.max(group.endTime, session.timestamp);
    } else {
        group.startTime = Math.min(group.startTime, overallStartTime);
        group.endTime = Math.max(group.endTime, Date.now());
    }

    const countDropBattle = (battlesByKey, key, seen) => {
        if (seen.has(key)) return;
        seen.add(key);
        battlesByKey.set(key, (battlesByKey.get(key) || 0) + 1);
    };

    const lootSeen = new Set();
    (session.loot || []).forEach((item) => {
        const key = buildLootAggregateKey(item);
        mergeAggregateEntry(group.loot, key, item);
        countDropBattle(group.lootBattlesByKey, key, lootSeen);
        if (item.isEquipment) group.totalEquipment += item.count;
    });

    const creatureSeen = new Set();
    (session.creatures || []).forEach((creature) => {
        const key = buildCreatureAggregateKey(creature);
        mergeCreatureAggregateEntry(group.creatures, creature);
        countDropBattle(group.creatureBattlesByKey, key, creatureSeen);
        group.totalCreatures += creature.count;
        if (creature.isShiny) group.totalShiny += creature.count;
        if (creature.isSealed) group.totalSealed += creature.count;
    });
}

// Hourly rates of a map or floor need this much battle time: a few skipped battles would show millions per hour.
const MIN_BREAKDOWN_RATE_MS = 10 * 60 * 1000;

// Battles, gold, experience, dust and battle time per map and per floor, for the Advanced view and the phone page.
// Returns { map, floor }: lists of [name or floor, part], maps by most battles and floors ascending ('UNKNOWN' last).
// The result stays the same object until the data changes.
function getHuntBreakdown(mapFilter, floorFilter) {
    const { includeCreatureSellValue, includeDisenchantedEquipments } = HuntAnalyzerState.settings;
    const dustKey = includeDisenchantedEquipments !== false ? 'total' : 'lootDust';
    const key = `breakdown\u0000${mapFilter}\u0000${floorFilter}\u0000${includeCreatureSellValue}\u0000${includeDisenchantedEquipments}`;
    return memoizeForSessions(key, (sessions) => {
        const addToPart = (parts, name, session, gold, dust) => {
            if (!parts.has(name)) parts.set(name, { battles: 0, gold: 0, experience: 0, dust: 0, ...createBattleTimeTally() });
            const part = parts.get(name);
            part.battles += 1;
            part.gold += gold;
            part.experience += sessionStoredExperience(session);
            part.dust += dust;
            addSessionToBattleTimeTally(part, session);
        };
        const copyParts = (parts) => new Map(Array.from(parts, ([name, part]) => [name, { ...part }]));
        const { map, floor } = tallySessions(key, sessions, () => ({ map: new Map(), floor: new Map() }), (tally, session) => {
            if (!sessionMatchesMapFilter(session, mapFilter) || !sessionMatchesFloorFilter(session, floorFilter)) return;
            const gold = getEffectiveSessionGold(session);
            const dust = getSessionDustBreakdown(session)[dustKey];
            addToPart(tally.map, session.roomName || 'UNKNOWN', session, gold, dust);
            addToPart(tally.floor, Number.isInteger(session.floor) ? session.floor : 'UNKNOWN', session, gold, dust);
        }, (tally) => ({ map: copyParts(tally.map), floor: copyParts(tally.floor) }));
        const floorOrder = (value) => (value === 'UNKNOWN' ? Number.MAX_SAFE_INTEGER : value);
        return {
            map: Array.from(map).sort((x, y) => y[1].battles - x[1].battles),
            floor: Array.from(floor).sort((x, y) => floorOrder(x[0]) - floorOrder(y[0]))
        };
    });
}

// Sums of the battles in a map/floor filter, for the map details in the Advanced view and the phone page's totals.
// The result stays the same object until the data changes.
function getHuntDetails(mapFilter, floorFilter) {
    const { includeCreatureSellValue, includeDisenchantedEquipments } = HuntAnalyzerState.settings;
    const countsDisenchants = includeDisenchantedEquipments !== false;
    const key = `details\u0000${mapFilter}\u0000${floorFilter}\u0000${includeCreatureSellValue}\u0000${includeDisenchantedEquipments}`;
    return memoizeForSessions(key, (sessions) => tallySessions(key, sessions, () => ({
        battles: 0, wins: 0, losses: 0, gold: 0, lootGold: 0, creatureGold: 0, experience: 0,
        dust: 0, lootDust: 0, disenchantDust: 0, squeezeDust: 0, creatures: 0, equipment: 0,
        runes: 0, shiny: 0, sealed: 0, stamina: 0, staminaRecovered: 0, ...createBattleTimeTally()
    }), (sums, session) => {
        if (!sessionMatchesMapFilter(session, mapFilter) || !sessionMatchesFloorFilter(session, floorFilter)) return;
        sums.battles += 1;
        if (session.victory === true) sums.wins += 1;
        else if (session.victory === false) sums.losses += 1;
        const gold = getEffectiveSessionGold(session);
        const { gold: lootGold } = getSessionGoldAndDust(session);
        sums.gold += gold;
        sums.lootGold += lootGold;
        sums.creatureGold += gold - lootGold;
        sums.experience += sessionStoredExperience(session);
        const dust = getSessionDustBreakdown(session);
        sums.lootDust += dust.lootDust;
        // Dust and gold sources that are switched off in the settings stay 0
        if (countsDisenchants) {
            sums.disenchantDust += dust.equipmentDisenchantDust;
            sums.squeezeDust += dust.creatureSqueezeDust;
        }
        sums.dust += countsDisenchants ? dust.total : dust.lootDust;
        sums.creatures += getSessionCreatureDropCount(session);
        sums.equipment += getSessionEquipmentDropCount(session);
        (session.loot || []).forEach((item) => {
            if (!item.isEquipment && RUNE_NAME_RE.test(item.originalName)) sums.runes += item.count || 0;
        });
        (session.creatures || []).forEach((creature) => {
            if (creature.isShiny) sums.shiny += creature.count || 0;
            if (creature.isSealed) sums.sealed += creature.count || 0;
        });
        sums.stamina += session.staminaSpent || 0;
        sums.staminaRecovered += session.staminaRecovered || 0;
        addSessionToBattleTimeTally(sums, session);
    }));
}

// Value per hour of battle time, or null below MIN_BREAKDOWN_RATE_MS
function getBreakdownRate(part, value) {
    const ms = getBattleTimeTallyMs(part) || 0;
    return ms >= MIN_BREAKDOWN_RATE_MS ? value / (ms / MS_PER_HOUR) : null;
}

// The same rate spread over battle and idle time
function getBreakdownRateWithIdle(part, value) {
    const ms = getBattleTimeTallyMs(part) || 0;
    return ms >= MIN_BREAKDOWN_RATE_MS ? value / ((ms + part.idleMs) / MS_PER_HOUR) : null;
}

// " — 65% of battles" for a Map Analysis loot/creature line: share of the map's battles (within the
// current filters) it dropped in.
function formatDropRateSuffix(dropBattles, battles) {
    if (!battles || !dropBattles) return '';
    return ` — ${formatDropRatePercent(dropBattles / battles)} ${t('mods.huntAnalyzer.ofBattles')}`;
}

function buildMapGroupsFromSessions(sessions) {
    const mapGroups = {};
    const overallStartTime = HuntAnalyzerState.session.startTime;
    sessions.forEach((session) => {
        const mapName = session.roomName || t('common.unknownMap');
        if (!mapGroups[mapName]) {
            mapGroups[mapName] = createEmptyMapGroupStats(session.timestamp || overallStartTime);
            mapGroups[mapName].floors = new Map(); // floor number or "UNKNOWN" -> group stats
        }
        ingestSessionIntoMapGroup(mapGroups[mapName], session, overallStartTime);

        const floorKey = Number.isInteger(session.floor) ? session.floor : 'UNKNOWN';
        const floors = mapGroups[mapName].floors;
        if (!floors.has(floorKey)) {
            floors.set(floorKey, createEmptyMapGroupStats(session.timestamp || overallStartTime));
        }
        ingestSessionIntoMapGroup(floors.get(floorKey), session, overallStartTime);
    });
    return mapGroups;
}

// "Loot 5 | Disenchants 2" — zero sources are left out; all-zero shows the loot source alone.
// " (Shiny: 2 | Sealed: 5)" — empty when neither dropped.
function formatShinySealedSuffix(shiny, sealed, shinyKey, sealedKey) {
    const parts = [];
    if (shiny > 0) parts.push(`${t('mods.huntAnalyzer.' + shinyKey)}: ${shiny}`);
    if (sealed > 0) parts.push(`${t('mods.huntAnalyzer.' + sealedKey)}: ${sealed}`);
    return parts.length > 0 ? ` (${parts.join(' | ')})` : '';
}

function formatDustSourcesText(lootDust, disenchantDust, squeezeDust, includeDisenchants) {
    const parts = [[t('mods.huntAnalyzer.loot'), lootDust]];
    if (includeDisenchants) {
        parts.push([t('mods.huntAnalyzer.disenchants'), disenchantDust], [t('mods.huntAnalyzer.creatureSqueezes'), squeezeDust || 0]);
    }
    const shown = parts.filter(([, value]) => value > 0);
    return shown.map(([label, value]) => `${label} ${value}`).join(' | ');
}

// "<indent>Dust sources: ..." line, or nothing when no dust came from anywhere
function formatDustSourcesLine(indent, ...args) {
    const text = formatDustSourcesText(...args);
    return text ? `${indent}${t('mods.huntAnalyzer.dustSources')}: ${text}\n` : '';
}

// " — 83% of battles" -> "83%" for the inline detail of a grouped line.
function formatInlineDropRate(dropBattles, battles) {
    return formatDropRateSuffix(dropBattles, battles)
        .replace(' — ', ' ').replace(` ${t('mods.huntAnalyzer.ofBattles')}`, '');
}

// Entries sharing a group key collapse into one line:
//   "Dice Manipulator: x804 (Common x670 83% | Uncommon x56 7.0% | ...)". Single entries use `singleLine`.
function formatGroupedSummaryLines(entries, groupKeyOf, singleLine, headOf, detailOf) {
    const groups = new Map();
    entries.forEach((entry) => {
        const key = groupKeyOf(entry) ?? Symbol('single');
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(entry);
    });
    const lines = [];
    groups.forEach((items) => {
        if (items.length === 1) {
            lines.push(singleLine(items[0]));
            return;
        }
        const total = items.reduce((sum, item) => sum + item.count, 0);
        lines.push(`    ${headOf(items[0])}: x${total} (${items.map(detailOf).join(' | ')})`);
    });
    return lines;
}

function formatLootSummaryLines(sortedLoot, mapData) {
    const rateOf = (item) => mapData.lootBattlesByKey.get(buildLootAggregateKey(item));
    const rarityOf = (item) => item._descriptiveRarity || window.inventoryDatabase?.rarityText?.[item.rarity] || `Rarity ${item.rarity}`;
    return formatGroupedSummaryLines(
        sortedLoot,
        (item) => {
            if (item.originalName === 'Gold' || item.rarity <= 0) return null;
            // Equipment groups per rarity (its stats become the detail); other items group per name
            return item.isEquipment ? `${item.originalName}|${item.rarity}` : item.originalName;
        },
        (item) => {
            // Gold is a running total, not an item that may or may not drop
            const rate = item.originalName === 'Gold' ? '' : formatDropRateSuffix(rateOf(item), mapData.sessions);
            return `${formatLootSummaryLine(item)}${rate}`;
        },
        (item) => (item.isEquipment ? `${item.originalName} (${rarityOf(item)})` : item.originalName),
        (item) => {
            const label = item.isEquipment ? (item.stat ? item.stat.toUpperCase() : '?') : rarityOf(item);
            return `${label} x${item.count}${formatInlineDropRate(rateOf(item), mapData.sessions)}`;
        }
    );
}

// "Shiny Sealed " before the creature name in the copied summary (words, no icons)
function getCreatureSummaryPrefix(creature) {
    return `${creature.isShiny ? `${t('mods.huntAnalyzer.shiny')} ` : ''}${creature.isSealed ? `${t('mods.huntAnalyzer.sealed')} ` : ''}`;
}

function formatCreatureSummaryLines(sortedCreatures, mapData) {
    const rateOf = (creature) => mapData.creatureBattlesByKey.get(buildCreatureAggregateKey(creature));
    const markersOf = getCreatureSummaryPrefix;
    return formatGroupedSummaryLines(
        sortedCreatures,
        (creature) => `${markersOf(creature)}${creature.originalName}`,
        (creature) => `${formatCreatureSummaryLine(creature)}${formatDropRateSuffix(rateOf(creature), mapData.sessions)}`,
        (creature) => `${markersOf(creature)}${creature.originalName}`,
        (creature) => `${creature.tierName} x${creature.count}${formatInlineDropRate(rateOf(creature), mapData.sessions)}`
    );
}

function formatLootSummaryLine(item) {
    let itemLine = `    ${item.originalName}: x${item.count}`;
    if (item.rarity > 0) {
        const rarityText = item._descriptiveRarity
            || window.inventoryDatabase?.rarityText?.[item.rarity]
            || `Rarity ${item.rarity}`;
        itemLine += ` (${rarityText})`;
    }
    if (item.isEquipment && item.stat) {
        itemLine += ` (Stat: ${item.stat.toUpperCase()})`;
    }
    return itemLine;
}

function formatCreatureSummaryLine(creature) {
    const markers = getCreatureSummaryPrefix(creature);
    return `    ${markers}${creature.originalName} (${creature.tierName}): x${creature.count}`;
}

// Playtime for one map's Map Analysis block. Uses the map play clock (the same one the panel's
// map filter uses); the first-to-last battle timestamp span is only a fallback, because it
// ignores the time spent in the first battle and collapses to seconds for short hunts.
// With a floor filter active, only that floor's time on the map counts.
function getMapAnalysisTimeMs(mapName, mapData) {
    if (HuntAnalyzerState.ui.selectedFloorFilter !== 'ALL') {
        return getFloorFilteredTimeMs(mapName, HuntAnalyzerState.ui.selectedFloorFilter);
    }
    const tt = HuntAnalyzerState.timeTracking;
    let clockMs = tt.mapTimeMs.get(mapName) || 0;
    if (tt.currentMap === mapName) clockMs += getLiveSessionMs();
    return clockMs > 0 ? clockMs : Math.max(0, mapData.endTime - mapData.startTime);
}

// "<total> (Battle <battle timer> | Idle <idle timer>)" — separator is ':' in the summary's
// "Label: value" lines and '' in the compact floor lines.
function formatTotalWithBattleAndIdle(battleMs, idleMs, separator = '') {
    return `${formatTime(battleMs + idleMs)} (`
        + `${t('mods.huntAnalyzer.battleTime')}${separator} ${formatTime(battleMs)} | `
        + `${t('mods.huntAnalyzer.idle')}${separator} ${formatTime(idleMs)})`;
}

// Time text for a map/floor group, both timers summed from its battles. Rates use the battle time;
// without any recorded battle durations it falls back to the playtime clock with no breakdown.
function formatBattleAndIdleTime(playtimeMs, battleTimeTally, separator = '') {
    const battleMs = getBattleTimeTallyMs(battleTimeTally);
    if (battleMs == null) {
        return { text: formatTime(playtimeMs), ratesMs: playtimeMs };
    }
    return {
        text: formatTotalWithBattleAndIdle(battleMs, battleTimeTally.idleMs || 0, separator),
        ratesMs: battleMs
    };
}

// One line per floor inside a map's Map Analysis block (ascending, unknown floor last).
// Time is the floor's battle time; Idle is the rest of its per-floor clock (estimated for battles
// recorded before the floor clock existed).
function formatMapFloorBreakdownLines(mapName, floors) {
    if (!floors || floors.size <= 1) return '';
    const floorKeys = Array.from(floors.keys()).sort((a, b) => {
        if (a === 'UNKNOWN') return 1;
        if (b === 'UNKNOWN') return -1;
        return a - b;
    });

    let lines = `  ${t('mods.huntAnalyzer.byFloor')}:\n`;
    floorKeys.forEach((floorKey) => {
        const floorData = floors.get(floorKey);
        const floorTime = formatBattleAndIdleTime(getFloorFilteredTimeMs(mapName, floorKey), floorData.battleTime);
        const floorHours = floorTime.ratesMs / MS_PER_HOUR;
        const floorWinRate = getWinRatePercent(floorData.wins, floorData.losses);
        const goldRate = floorHours > 0 ? ` (${Math.floor(floorData.totalGold / floorHours)} ${t('mods.huntAnalyzer.goldPerHour')})` : '';
        const expRate = floorHours > 0 ? ` (${formatExpValue(Math.floor(floorData.totalExperience / floorHours))} ${t('mods.huntAnalyzer.expPerHour')})` : '';

        lines += `    ${getFloorFilterLabel(floorKey)}: `
            + `${t('mods.huntAnalyzer.sessions')} ${floorData.sessions}`
            + ` | ${t('mods.huntAnalyzer.winLoss')} ${floorData.wins}/${floorData.losses} (${floorWinRate}%)`
            + ` | ${t('mods.huntAnalyzer.time')} ${floorTime.text}`
            + ` | ${t('mods.huntAnalyzer.gold')} ${floorData.totalGold}${goldRate}`
            + ` | ${t('mods.huntAnalyzer.experience')} ${formatExpValue(floorData.totalExperience)}${expRate}`
            + ` | ${t('mods.huntAnalyzer.stamina')} ${floorData.totalStamina}`
            + ` | ${t('mods.huntAnalyzer.creatures')} ${floorData.totalCreatures}`
            + ` | ${t('mods.huntAnalyzer.equipment')} ${floorData.totalEquipment}\n`;
    });
    return lines;
}

// Loot and creature lists of one map's Map Analysis block.
function formatMapDropLines(mapData) {
    let text = '';
    const sortedLoot = Array.from(mapData.loot.values()).sort(compareLootEntriesByGroupName);
    if (sortedLoot.length > 0) {
        text += `  ${t('mods.huntAnalyzer.loot')}:\n`;
        formatLootSummaryLines(sortedLoot, mapData).forEach((line) => {
            text += `${line}\n`;
        });
    }
    const sortedCreatures = Array.from(mapData.creatures.values()).sort(compareCreatureEntries);
    if (sortedCreatures.length > 0) {
        text += `  ${t('mods.huntAnalyzer.creatures')}:\n`;
        formatCreatureSummaryLines(sortedCreatures, mapData).forEach((line) => {
            text += `${line}\n`;
        });
    }
    return text;
}

function appendMapAnalysisSection(summary, mapGroups, sessions) {
    summary += `--- ${t('mods.huntAnalyzer.mapAnalysis')} ---\n`;
    const mapNames = Object.keys(mapGroups);
    if (mapNames.length === 0) {
        summary += `${t('mods.huntAnalyzer.noSessionsRecorded')}\n`;
        return summary;
    }

    const sessionsByMap = new Map(mapNames.map((mapName) => [mapName, []]));
    sessions.forEach((session) => sessionsByMap.get(session.roomName || t('common.unknownMap'))?.push(session));

    mapNames
        .sort((a, b) => mapGroups[b].sessions - mapGroups[a].sessions)
        .forEach((mapName) => {
            const mapData = mapGroups[mapName];
            const mapTime = formatBattleAndIdleTime(getMapAnalysisTimeMs(mapName, mapData), mapData.battleTime, ':');
            const mapTimeHours = mapTime.ratesMs / MS_PER_HOUR;
            const mapStats = {
                sessions: mapData.sessions,
                gold: mapData.totalGold,
                creatures: mapData.totalCreatures,
                equipment: mapData.totalEquipment,
                experience: mapData.totalExperience,
                staminaSpent: mapData.totalStamina
            };
            const rates = calculateRawHourlyRates(mapTimeHours, mapStats);
            const efficiency = calculateEfficiencyMetrics(mapStats);
            const mapWinRate = getWinRatePercent(mapData.wins, mapData.losses);

            summary += `\n${mapName}:\n`;
            // One map: the summary block above already carries every total and rate
            if (mapNames.length === 1) {
                summary += formatMapFloorBreakdownLines(mapName, mapData.floors);
                summary += formatMapDropLines(mapData);
                return;
            }
            summary += `  ${t('mods.huntAnalyzer.sessions')}: ${mapData.sessions} | ${t('mods.huntAnalyzer.winLoss')}: ${mapData.wins}/${mapData.losses} (${mapWinRate}%) | ${t('mods.huntAnalyzer.time')}: ${mapTime.text}${mapData.hasTimestamps ? '' : ` (${t('mods.huntAnalyzer.estimated')})`}\n`;
            summary += `  ${t('mods.huntAnalyzer.gold')}: ${mapData.totalGold} | ${t('mods.huntAnalyzer.dust')}: ${mapData.totalDust} | ${t('mods.huntAnalyzer.stamina')}: ${mapData.totalStamina} | ${t('mods.huntAnalyzer.experience')}: ${formatExpValue(mapData.totalExperience)}\n`;
            summary += `  ${t('mods.huntAnalyzer.goldSources')}: ${t('mods.huntAnalyzer.loot')} ${mapData.totalLootGold} | ${t('mods.huntAnalyzer.creatures')} ${mapData.totalCreatureSellGold}\n`;
            summary += formatDustSourcesLine('  ', mapData.totalLootDust, mapData.totalDisenchantDust, mapData.totalCreatureSqueezeDust, HuntAnalyzerState.settings.includeDisenchantedEquipments !== false);
            summary += `  ${t('mods.huntAnalyzer.equipment')}: ${mapData.totalEquipment} | ${t('mods.huntAnalyzer.creatures')}: ${mapData.totalCreatures}${formatShinySealedSuffix(mapData.totalShiny, mapData.totalSealed, 'shiny', 'sealed')}\n`;
            summary += `  ${t('mods.huntAnalyzer.rates')}: ${rates.sessions} ${t('mods.huntAnalyzer.sessionsPerHour')} | ${rates.gold} ${t('mods.huntAnalyzer.goldPerHour')} | ${rates.creatures} ${t('mods.huntAnalyzer.creaturesPerHour')} | ${rates.equipment} ${t('mods.huntAnalyzer.equipmentPerHour')} | ${formatExpValue(rates.experience)} ${t('mods.huntAnalyzer.expPerHour')}\n`;
            summary += `  ${t('mods.huntAnalyzer.efficiency')}: ${efficiency.goldPerStamina} ${t('mods.huntAnalyzer.goldPerStamina')} | ${efficiency.sessionsPerStamina} ${t('mods.huntAnalyzer.sessionsPerStamina')} | ${rates.staminaSpent} ${t('mods.huntAnalyzer.staminaPerHour')}\n`;
            summary += formatLootLuckLogLine(computeLootLuck(sessionsByMap.get(mapName)), '  ');
            summary += formatMapFloorBreakdownLines(mapName, mapData.floors);

            summary += formatMapDropLines(mapData);
        });

    return summary;
}

// Generates a summarized log text of all aggregated loot and creature drops.
// This is the text that will be copied to the user's clipboard.
function generateSummaryLogText() {
    // Every section follows the active map/floor filters (totals below already do via aggregateData)
    const sessions = HuntAnalyzerState.data.sessions.filter(sessionMatchesFilters);
    // The live counter also includes a battle still running; the totals only count finished ones
    const finishedBattles = HuntAnalyzerState.totals.wins + HuntAnalyzerState.totals.losses;
    const filteredSessionCount = finishedBattles > 0
        ? Math.min(getFilteredSessionCount(), finishedBattles)
        : getFilteredSessionCount();
    const filteredTimeHours = getFilteredTimeHours();
    const goldBreakdown = getFilteredGoldBreakdown();
    const overallStats = {
        sessions: filteredSessionCount,
        gold: goldBreakdown.total,
        creatures: HuntAnalyzerState.totals.creatures,
        equipment: HuntAnalyzerState.totals.equipment,
        experience: HuntAnalyzerState.totals.experience,
        staminaSpent: HuntAnalyzerState.totals.staminaSpent
    };
    const overallRates = calculateRawHourlyRates(filteredTimeHours, overallStats);
    const overallEfficiency = calculateEfficiencyMetrics(overallStats);
    const dustBreakdown = getFilteredDustBreakdown();
    const dragonPlantStatus = goldBreakdown.includeDragonPlantCollect ? getDragonPlantAutocollectSummaryStatus() : null;
    const winRate = getWinRatePercent(HuntAnalyzerState.totals.wins, HuntAnalyzerState.totals.losses);

    let summary = `--- ${t('mods.huntAnalyzer.logSummaryTitle')} ---\n`;
    summary += `${t('mods.huntAnalyzer.room')}: ${getSummaryRoomDisplayName(sessions)}\n`;
    if (HuntAnalyzerState.ui.selectedFloorFilter !== 'ALL') {
        summary += `${t('mods.huntAnalyzer.floor')}: ${getFloorFilterLabel(HuntAnalyzerState.ui.selectedFloorFilter)}\n`;
    }
    summary += `${t('mods.huntAnalyzer.sessions')}: ${filteredSessionCount}\n`;

    const floorBreakdown = formatFloorSessionBreakdown(sessions);
    if (floorBreakdown) {
        summary += `${t('mods.huntAnalyzer.sessionsByFloor')}: ${floorBreakdown}\n`;
    }

    summary += `${t('mods.huntAnalyzer.winLoss')}: ${HuntAnalyzerState.totals.wins}/${HuntAnalyzerState.totals.losses} (${winRate}%)\n`;
    const overallIdleMs = getFilteredIdleMs();
    summary += overallIdleMs == null
        ? `${t('mods.huntAnalyzer.timeElapsed')}: ${formatTime(filteredTimeHours * 60 * 60 * 1000)}\n`
        : `${t('mods.huntAnalyzer.time')}: ${formatTotalWithBattleAndIdle(filteredTimeHours * 60 * 60 * 1000, overallIdleMs, ':')}\n`;
    summary += `${t('mods.huntAnalyzer.gold')}: ${goldBreakdown.total} | ${t('mods.huntAnalyzer.dust')}: ${dustBreakdown.total}\n`;
    let goldSourcesLine = `${t('mods.huntAnalyzer.loot')} ${goldBreakdown.baseGold} | ${t('mods.huntAnalyzer.creatures')} ${goldBreakdown.creatureSellGold}`;
    if (goldBreakdown.includeDragonPlantCollect && goldBreakdown.dragonPlantBonusGold > 0) {
        goldSourcesLine += ` | ${t('mods.huntAnalyzer.dragonPlant')} ${goldBreakdown.dragonPlantBonusGold}`;
    }
    summary += `${t('mods.huntAnalyzer.goldSources')}: ${goldSourcesLine}\n`;
    summary += formatDustSourcesLine('', dustBreakdown.lootDust, dustBreakdown.equipmentDisenchantDust, dustBreakdown.creatureSqueezeDust, dustBreakdown.includeDisenchantedEquipments);
    if (dragonPlantStatus) {
        summary += `${t('mods.huntAnalyzer.dragonPlant')}: ${dragonPlantStatus}\n`;
    }
    summary += `${t('mods.huntAnalyzer.equipmentDrops')}: ${HuntAnalyzerState.totals.equipment} | ${t('mods.huntAnalyzer.creatureDrops')}: ${HuntAnalyzerState.totals.creatures}${formatShinySealedSuffix(HuntAnalyzerState.totals.shiny, HuntAnalyzerState.totals.sealed, 'shinyDrops', 'sealedDrops')}\n`;
    const staminaMetrics = calculateStaminaRateMetrics(filteredTimeHours);
    const staminaNet = HuntAnalyzerState.totals.staminaRecovered
        + (sessions.length > 0 ? Math.floor(filteredTimeHours * 60) : 0)
        - HuntAnalyzerState.totals.staminaSpent;
    summary += `${t('mods.huntAnalyzer.totalStaminaSpent')}: ${HuntAnalyzerState.totals.staminaSpent} | ${t('mods.huntAnalyzer.net')} ${staminaNet > 0 ? '+' : ''}${staminaNet} | ${staminaMetrics.recoveryEfficiency}% ${t('mods.huntAnalyzer.recovery')}\n`;
    summary += `${t('mods.huntAnalyzer.experience')}: ${formatExpValue(HuntAnalyzerState.totals.experience)}\n`;
    summary += `---------------------------\n`;
    summary += `${t('mods.huntAnalyzer.overallRates')}: ${overallRates.sessions} ${t('mods.huntAnalyzer.sessionsPerHour')} | ${overallRates.gold} ${t('mods.huntAnalyzer.goldPerHour')} | ${overallRates.creatures} ${t('mods.huntAnalyzer.creaturesPerHour')} | ${overallRates.equipment} ${t('mods.huntAnalyzer.equipmentPerHour')} | ${formatExpValue(overallRates.experience)} ${t('mods.huntAnalyzer.expPerHour')}\n`;
    // Rates above divide by battle time; idle time lowers what the player really earns per hour
    if (overallIdleMs > 0) {
        const wallHours = filteredTimeHours + overallIdleMs / MS_PER_HOUR;
        summary += `${t('mods.huntAnalyzer.overallRatesTotalTime')}: ${Math.floor(goldBreakdown.total / wallHours)} ${t('mods.huntAnalyzer.goldPerHour')} | ${formatExpValue(Math.floor(HuntAnalyzerState.totals.experience / wallHours))} ${t('mods.huntAnalyzer.expPerHour')}\n`;
    }
    summary += `${t('mods.huntAnalyzer.overallEfficiency')}: ${overallEfficiency.goldPerStamina} ${t('mods.huntAnalyzer.goldPerStamina')} | ${overallEfficiency.sessionsPerStamina} ${t('mods.huntAnalyzer.sessionsPerStamina')} | ${overallRates.staminaSpent} ${t('mods.huntAnalyzer.staminaPerHour')}\n`;
    summary += formatLootLuckLogLine(getFilteredLootLuck());
    summary += `${t('mods.huntAnalyzer.generated')}: ${new Date().toLocaleString('sv-SE')}\n`;
    summary += `---------------------------\n\n`;

    summary = appendMapAnalysisSection(
        summary,
        sessions.length > 0 ? buildMapGroupsFromSessions(sessions) : {},
        sessions
    );
    summary += `---------------------------\n`;
    return summary;
}

// =======================
// 4.1. Unified Grid Functions
// =======================
// Helper function to create a unified grid container for both loot and creature displays
// Returns a styled grid container element
function createUnifiedGridContainer() {
    // Shared slot spacing (BAPanelStyle.slotGrid). Rows only need the cell's top padding (room for the rate
    // badge) between them.
    return window.BAPanelStyle.slotGrid({ rowGap: '0', autoRows: false });
}

function createGridEntryCell() {
    const cell = document.createElement('div');
    cell.style.display = 'flex';
    cell.style.flexDirection = 'column';
    cell.style.alignItems = 'center';
    cell.style.justifyContent = 'center';
    cell.style.padding = '0';
    // Room for the rate badge that sticks out above the icon
    if (HuntAnalyzerState.settings.showDropRates !== false) cell.style.paddingTop = '6px';
    return cell;
}

function createGridIconWrapper() {
    const wrapper = document.createElement('div');
    wrapper.style.display = 'flex';
    wrapper.style.justifyContent = 'center';
    wrapper.style.alignItems = 'center';
    return wrapper;
}

function mountGridVisual(iconWrapper, visualElement, fallbackEmoji) {
    if (visualElement instanceof HTMLElement) {
        iconWrapper.appendChild(visualElement);
        return;
    }
    iconWrapper.textContent = visualElement || fallbackEmoji;
    iconWrapper.style.fontSize = '24px';
}

function updateFilteredSectionTitle(titleId, labelKey, totalCount, shownCount = totalCount) {
    const title = document.getElementById(titleId);
    if (!title) return;
    setTextIfChanged(title, t(labelKey));
    const count = document.getElementById(titleId + '-count');
    if (count) {
        const searching = isSearchActive() && shownCount !== totalCount;
        setTextIfChanged(count, searching ? `${formatCompactInt(shownCount)}/${formatCompactInt(totalCount)}` : formatCompactInt(totalCount));
        count.dataset.haTip = searching ? `${formatExactInt(shownCount)}/${formatExactInt(totalCount)}` : formatExactInt(totalCount);
    }
}

function setCompactTotalDisplay(element, value, label) {
    if (!element) return;
    setTextIfChanged(element, formatCompactInt(value));
    setTitleIfIdle(element, label ? `${label}: ${formatExactInt(value)}` : formatExactInt(value));
}

// A total followed by the parts it is the sum of: "Gold: 9", "= Loot: 5", "+ Creatures: 4".
function formatSplitTooltip(label, total, parts) {
    const partLines = parts.map(([partLabel, value], index) => `${index === 0 ? '=' : '+'} ${partLabel}: ${formatExactInt(value)}`);
    return [`${label}: ${formatExactInt(total)}`, ...partLines].join('\n');
}

function updatePanelResourceTotalDisplays(elementById) {
    HUNT_ANALYZER_PANEL_RESOURCE_TOTALS.forEach(({ amountId, totalKey, labelKey }) => {
        const label = t(labelKey);
        const element = elementById?.[amountId]
            ?? domCache.get(amountId)
            ?? document.getElementById(amountId);
        if (!element) return;
        if (totalKey === 'gold') {
            const breakdown = getFilteredGoldBreakdown();
            setTextIfChanged(element, formatCompactInt(breakdown.total));
            setTitleIfIdle(element, formatSplitTooltip(label, breakdown.total, [
                [t('mods.huntAnalyzer.lootGold'), breakdown.baseGold],
                ...(breakdown.includeCreatureSellValue ? [[t('mods.huntAnalyzer.creatures'), breakdown.creatureSellGold]] : []),
                ...(breakdown.includeDragonPlantCollect ? [[t('mods.huntAnalyzer.dragonPlant'), breakdown.dragonPlantBonusGold]] : [])
            ]));
            return;
        }
        if (totalKey === 'dust') {
            const dustBreakdown = getFilteredDustBreakdown();
            setTextIfChanged(element, formatCompactInt(dustBreakdown.total));
            setTitleIfIdle(element, formatSplitTooltip(label, dustBreakdown.total, [
                [t('mods.huntAnalyzer.loot'), dustBreakdown.lootDust],
                ...(dustBreakdown.includeDisenchantedEquipments ? [
                    [t('mods.huntAnalyzer.disenchants'), dustBreakdown.equipmentDisenchantDust],
                    [t('mods.huntAnalyzer.creatureSqueezes'), dustBreakdown.creatureSqueezeDust || 0]
                ] : [])
            ]));
            return;
        }
        setCompactTotalDisplay(element, HuntAnalyzerState.totals[totalKey], label);
    });
}

function resolveLootGridVisual(data) {
    let equipmentGameId = data.gameId;
    if (data.isEquipment && !equipmentGameId && data.spriteId) {
        equipmentGameId = data.spriteId;
    }

    if (data.isEquipment && equipmentGameId && typeof globalThis.state?.utils?.getEquipment === 'function') {
        try {
            const equipData = globalThis.state.utils.getEquipment(equipmentGameId);
            if (equipData?.metadata && typeof equipData.metadata.spriteId === 'number') {
                const equipmentSpriteId = equipData.metadata.spriteId;

                if (api?.ui?.components?.createItemPortrait) {
                    const equipmentPortrait = api.ui.components.createItemPortrait({
                        itemId: equipmentSpriteId,
                        tier: data.rarity || 1
                    });

                    if (equipmentPortrait?.nodeType) {
                        // The game wraps the portrait in a button; the tile is the portrait inside it
                        const portrait = equipmentPortrait.tagName === 'BUTTON' && equipmentPortrait.firstChild?.nodeType
                            ? equipmentPortrait.firstChild
                            : equipmentPortrait;
                        addStatIconToPortrait(portrait, data.stat || getEquipmentStatFromData(equipData));
                        return finishLootSlot(portrait, data);
                    }
                }
            }
        } catch (e) {
            console.warn('[Hunt Analyzer] Error creating equipment API component:', e);
        }
    }

    return createInventoryStyleItemPortrait(data);
}

function resolveCreatureGridVisual(data) {
    return data.gameId ? createInventoryStyleCreaturePortrait(data) : '👾';
}

// Creates a framed drop section (used by loot and creature containers)
const DROP_SECTION_MIN_HEIGHT = 110;

function createDropSection({ containerClassName, titleId, displayId, icon }) {
    const container = document.createElement("div");
    // Native look (same classes as the Codex lists): inset frame + dark surface
    container.className = `${containerClassName} frame-pressed-1 surface-dark`;
    container.style.display = "flex";
    container.style.flexDirection = "column";
    container.style.flex = "1 1 0";
    container.style.minHeight = DROP_SECTION_MIN_HEIGHT + "px";
    container.style.overflow = "hidden";

    // Codex category header: icon, name, count on the right
    const titleContainer = document.createElement("div");
    titleContainer.className = "pixel-font-16 grid gap-1.5 pt-1";
    titleContainer.style.paddingInline = "8px";
    titleContainer.style.marginBottom = "1px";

    const titleRow = document.createElement("div");
    titleRow.className = "flex items-center gap-1.5";
    const iconImg = document.createElement("img");
    iconImg.alt = "";
    iconImg.src = icon.src;
    iconImg.draggable = false;
    iconImg.className = "pixelated shrink-0";
    const title = document.createElement("span");
    title.id = titleId;
    title.className = "truncate text-whiteBrightest";
    const count = document.createElement("span");
    count.id = titleId + "-count";
    count.className = "pixel-font-16 ml-auto shrink-0 text-whiteDark";
    titleRow.append(iconImg, title, count);

    titleContainer.append(titleRow);

    const displayDiv = document.createElement("div");
    displayDiv.id = displayId;
    displayDiv.style.width = "100%";
    displayDiv.style.padding = "2px 4px 4px";
    displayDiv.style.boxSizing = "border-box";
    displayDiv.style.display = "flex";
    displayDiv.style.flexDirection = "column";
    displayDiv.style.gap = "2px";

    const scrollArea = createNativeScrollArea(displayDiv);
    scrollArea.style.flex = "1 1 auto";
    scrollArea.style.minHeight = "0";

    container.appendChild(titleContainer);
    container.appendChild(scrollArea);

    return { container, titleContainer, title, displayDiv };
}

// Advanced view: battles, gold/h, exp/h and dust of the filtered battles, by map or by floor.
// Clicking a map shows its details, with a back and a go-to-map button in place of the tabs.
function createAdvancedSection() {
    const container = document.createElement('div');
    container.className = 'ha-advanced-container frame-pressed-1 surface-dark';
    container.style.cssText = 'display:none;flex-direction:column;flex:1 1 0;min-width:0;min-height:0;overflow:hidden;gap:2px;';
    const tabs = window.BAPanelStyle.tabBar([
        { id: 'map', label: t('mods.huntAnalyzer.byMap') },
        { id: 'floor', label: t('mods.huntAnalyzer.byFloor') }
    ], {
        active: HuntAnalyzerState.settings.advancedTab,
        onSelect: (id) => {
            savePanelSetting('advancedTab', id);
            tabs.setActive(id);
            refreshAdvancedSection();
        }
    });

    const detailsHeader = document.createElement('div');
    detailsHeader.style.cssText = 'display:none;align-items:center;gap:6px;flex:0 0 auto;margin:0 2px;';
    const backButton = createStyledButton('');
    setHuntIcon(backButton, 'arrow-left');
    backButton.classList.add('ha-nav-button');
    backButton.title = t('common.back');
    backButton.setAttribute('aria-label', t('common.back'));
    const detailsTitle = document.createElement('span');
    detailsTitle.className = 'pixel-font-16 truncate text-whiteBrightest';
    detailsTitle.style.cssText = 'flex:1 1 auto;min-width:0;';
    detailsHeader.append(backButton, detailsTitle, createNavigateButton(() => HuntAnalyzerState.ui.advancedMap));
    const luckMeter = createLootLuckMeter();
    luckMeter.style.cssText = 'display:none;flex:0 0 auto;margin:2px 4px;';

    const content = document.createElement('div');
    const tables = document.createElement('div');
    // Loot and creature tiles of the open map; kept between redraws, so unchanged tiles stay
    const drops = document.createElement('div');
    drops.className = 'ha-map-drops';
    const [lootDiv, creatureDiv] = [0, 1].map(() => {
        const list = document.createElement('div');
        list.style.padding = '4px 4px 0';
        drops.appendChild(list);
        return list;
    });
    content.append(tables, drops);
    const scrollArea = createNativeScrollArea(content);
    scrollArea.style.flex = '1 1 auto';
    scrollArea.style.minHeight = '0';
    const viewport = content.parentElement;

    let listScrollTop = 0;
    const openMap = (event) => {
        const mapName = event.target.closest('tr[data-map]')?.dataset.map;
        if (!mapName) return;
        listScrollTop = viewport.scrollTop;
        HuntAnalyzerState.ui.advancedMap = mapName;
        refreshAdvancedSection();
        viewport.scrollTop = 0;
        backButton.focus({ preventScroll: true });
    };
    // A new column starts with its highest value first (names: lowest first); clicking it again turns the order around
    const sortBy = (header) => {
        const { sort: key, kind } = header.dataset;
        const { advancedSort } = HuntAnalyzerState.settings;
        const desc = advancedSort[kind].key === key ? !advancedSort[kind].desc : key !== 'name';
        savePanelSetting('advancedSort', { ...advancedSort, [kind]: { key, desc } });
        domCache.get('ha-advanced').drawn = null;
        refreshAdvancedSection();
    };
    const activate = (event) => {
        const header = event.target.closest('th[data-sort]');
        if (header) sortBy(header);
        else openMap(event);
        return header;
    };
    content.addEventListener('click', activate);
    content.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter') return;
        const header = activate(event);
        // The table was redrawn: keep the keyboard focus on the same column
        if (header) content.querySelector(`th[data-sort="${header.dataset.sort}"]`)?.focus();
    });
    backButton.addEventListener('click', () => {
        HuntAnalyzerState.ui.advancedMap = null;
        refreshAdvancedSection();
        viewport.scrollTop = listScrollTop;
    });

    container.append(tabs.bar, detailsHeader, luckMeter, scrollArea);
    domCache.set('ha-advanced', { tabBar: tabs.bar, detailsHeader, detailsTitle, luckMeter, tables, drops, lootDiv, creatureDiv, drawn: null, dropsMap: null });
    return container;
}

function createBreakdownTable(headers, rows) {
    const table = document.createElement('table');
    table.className = 'ha-breakdown pixel-font-14 text-whiteRegular';
    table.append(createBreakdownRow('th', headers, 'surface-dark text-whiteBrightest'), ...rows);
    return table;
}

// A null value is a rate without enough battle time yet
function createBreakdownRow(tag, values, className = '') {
    const tr = document.createElement('tr');
    values.forEach((value, index) => {
        const cell = document.createElement(tag);
        cell.className = className;
        cell.textContent = value ?? '-';
        if (value === null) cell.title = t('mods.huntAnalyzer.rateNeedsTime');
        else if (index === 0) cell.title = value;
        tr.appendChild(cell);
    });
    return tr;
}

// `parts` in the order chosen by clicking a column. Unknown names and rates without enough battle time stay last.
function sortBreakdownParts(kind, parts) {
    const { key, desc } = HuntAnalyzerState.settings.advancedSort[kind];
    const valueOf = ([name, part]) => {
        if (key === 'name') return name === 'UNKNOWN' ? null : name;
        return key === 'gold' || key === 'experience' ? getBreakdownRate(part, part[key]) : part[key];
    };
    return parts.map((entry) => ({ entry, value: valueOf(entry) })).sort((x, y) => {
        if (x.value === null || y.value === null) return (x.value === null) - (y.value === null);
        const order = typeof x.value === 'string' ? NAME_COLLATOR.compare(x.value, y.value) : x.value - y.value;
        return desc ? -order : order;
    }).map(({ entry }) => entry);
}

// One row per map or floor (`parts` from getHuntBreakdown)
function createPartsTable(kind, parts) {
    const isMap = kind === 'map';
    const formatRate = (rate) => (rate == null ? null : formatCompactInt(rate));
    const rows = sortBreakdownParts(kind, parts).map(([name, part]) => {
        const isUnknownMap = isMap && name === 'UNKNOWN';
        const label = isUnknownMap ? t('mods.huntAnalyzer.notAvailable') : isMap ? name : getFloorFilterLabel(name);
        const tr = createBreakdownRow('td', [
            label,
            formatCompactInt(part.battles),
            formatRate(getBreakdownRate(part, part.gold)),
            formatRate(getBreakdownRate(part, part.experience)),
            formatCompactInt(part.dust)
        ]);
        if (isMap && !isUnknownMap) {
            tr.dataset.map = name;
            tr.tabIndex = 0;
        }
        return tr;
    });
    if (rows.length === 0) {
        const empty = createBreakdownRow('td', [t('mods.huntAnalyzer.noSessionsRecorded')], 'ha-grid-empty');
        empty.cells[0].colSpan = 5;
        rows.push(empty);
    }
    const table = createBreakdownTable([
        t(isMap ? 'mods.huntAnalyzer.room' : 'mods.huntAnalyzer.floor'),
        t('mods.huntAnalyzer.sessions'),
        t('mods.huntAnalyzer.goldPerHour'),
        t('mods.huntAnalyzer.expPerHour'),
        t('mods.huntAnalyzer.dust')
    ], rows);
    const { key: sortKey, desc } = HuntAnalyzerState.settings.advancedSort[kind];
    ['name', 'battles', 'gold', 'experience', 'dust'].forEach((key, index) => {
        const header = table.rows[0].cells[index];
        header.dataset.sort = key;
        header.dataset.kind = kind;
        header.tabIndex = 0;
        if (key === sortKey) header.setAttribute('aria-sort', desc ? 'descending' : 'ascending');
    });
    return table;
}

// Details of one map: result and time, then each resource in total, per hour and per battle
function createMapDetailsTables(details) {
    const label = (key) => t(`mods.huntAnalyzer.${key}`);
    // Averages below 10 keep two decimals (0.03 shiny per battle)
    const formatAverage = (value) => (Math.abs(value) < 10
        ? formatLocaleNumber(value, { maximumFractionDigits: 2 })
        : formatCompactInt(value));
    const battleMs = getBattleTimeTallyMs(details);
    const formatRate = (rate) => (rate == null ? null : formatAverage(rate));
    const perStamina = (value) => (details.stamina > 0 ? formatAverage(value / details.stamina) : '-');
    const summary = document.createElement('table');
    summary.className = 'ha-breakdown pixel-font-14 text-whiteRegular';
    [
        [label('winLoss'), `${details.wins}/${details.losses} (${getWinRatePercent(details.wins, details.losses)}%)`],
        [label('battleTime'), battleMs == null ? '-' : formatTime(battleMs)],
        [label('averageBattle'), battleMs == null ? '-' : formatTime(battleMs / details.battles)],
        [label('idle'), battleMs == null ? '-' : formatTime(details.idleMs)],
        [label('goldPerHourIdle'), formatRate(getBreakdownRateWithIdle(details, details.gold))],
        [label('expPerHourIdle'), formatRate(getBreakdownRateWithIdle(details, details.experience))],
        [label('goldPerStamina'), perStamina(details.gold)],
        [label('expPerStamina'), perStamina(details.experience)]
    ].forEach((values) => summary.appendChild(createBreakdownRow('td', values)));

    const rows = [
        ['sessions', 'battles'], ['gold', 'gold'],
        // Where the gold came from; pointless while all of it is loot
        ...(details.creatureGold > 0 ? [['goldFromLoot', 'lootGold'], ['goldFromCreatures', 'creatureGold']] : []),
        ['experience', 'experience'], ['dust', 'dust'], ['runes', 'runes'],
        ['equipment', 'equipment'], ['creatures', 'creatures'], ['shiny', 'shiny'], ['sealed', 'sealed'], ['stamina', 'stamina']
    ].map(([labelKey, key]) => createBreakdownRow('td', [
        label(labelKey),
        formatCompactInt(details[key]),
        formatRate(getBreakdownRate(details, details[key])),
        key === 'battles' ? '' : formatAverage(details[key] / details.battles)
    ]));
    return [summary, createBreakdownTable(['', label('total'), '/h', `/${label('expSessionAbbr')}`], rows)];
}

// Runs with every panel update; the tables are only redrawn when their numbers or the view changed.
function refreshAdvancedSection() {
    const view = domCache.get('ha-advanced');
    const { ui, settings } = HuntAnalyzerState;
    if (!view || !settings.advancedOpen || panelState.mode === LAYOUT_MODES.MINIMIZED) return;
    const breakdown = getHuntBreakdown(ui.selectedMapFilter, ui.selectedFloorFilter);
    // Back to the tables when the open map was cleared or filtered out
    if (ui.advancedMap !== null && !breakdown.map.some(([name]) => name === ui.advancedMap)) ui.advancedMap = null;
    const mapName = ui.advancedMap;
    const data = mapName === null ? breakdown[settings.advancedTab] : getHuntDetails(mapName, ui.selectedFloorFilter);
    // Outside the redrawn part: the game's drop chances can become readable later than the numbers
    if (mapName !== null) updateLootLuckMeter(view.luckMeter, advancedLootLuck.read(mapName, ui.selectedFloorFilter));
    if (view.drawn === data) return;
    view.drawn = data;

    view.tabBar.style.display = mapName === null ? '' : 'none';
    view.detailsHeader.style.display = mapName === null ? 'none' : 'flex';
    view.luckMeter.style.display = mapName === null ? 'none' : 'flex';
    view.detailsTitle.textContent = mapName ?? '';
    view.detailsTitle.title = mapName ?? '';
    view.drops.style.display = mapName === null ? 'none' : '';
    if (mapName === null) {
        view.tables.replaceChildren(createPartsTable(settings.advancedTab, data));
        return;
    }
    const { floor: floors } = getHuntBreakdown(mapName, ui.selectedFloorFilter);
    view.tables.replaceChildren(...createMapDetailsTables(data), createPartsTable('floor', floors));
    drawMapDrops(view, mapName);
}

function drawMapDrops(view, mapName) {
    const { lootDiv, creatureDiv } = view;
    if (view.dropsMap !== mapName) {
        // Tiles of another map can look the same but list other tiers in their tooltip: start over
        lootDiv._haGrid = null;
        creatureDiv._haGrid = null;
        view.dropsMap = mapName;
    }
    const { loot, creatures, rates } = advancedDrops.read(mapName, HuntAnalyzerState.ui.selectedFloorFilter);
    const lootEntries = expandGroupedEntries(sortLootTiles(consolidateLootEntries(Array.from(loot.values()))), 'loot', false);
    const creatureEntries = expandGroupedEntries(sortCreatureTiles(consolidateCreatureEntries(Array.from(creatures.values()))), 'creature', false);
    const { moved } = syncDropGrids(lootDiv, creatureDiv, lootEntries, creatureEntries, rates);
    lootDiv.style.display = lootEntries.length ? '' : 'none';
    creatureDiv.style.display = creatureEntries.length ? '' : 'none';
    refreshHuntTooltip(moved > 0);
}

// =======================
// 5.0. Event Handler Functions
// =======================

// Helper function to update minimize button state
function updateMinimizeButtonState(minimizeBtn, isMinimized) {
    if (!minimizeBtn) return;
    if (isMinimized) {
        setHuntIcon(minimizeBtn, 'plus');
        minimizeBtn.title = t('mods.huntAnalyzer.restoreAnalyzer');
    } else {
        setHuntIcon(minimizeBtn, 'minus');
        minimizeBtn.title = t('mods.huntAnalyzer.minimizeAnalyzer');
    }
}

// Helper function to update style button state
function updateStyleButtonState(styleButton, mode) {
    if (!styleButton) return;
    if (mode === LAYOUT_MODES.MINIMIZED) {
        styleButton.style.display = 'none';
        return;
    }

    styleButton.style.display = 'flex';
    if (mode === LAYOUT_MODES.VERTICAL) {
        setHuntIcon(styleButton, 'columns');
        styleButton.title = t('mods.huntAnalyzer.switchToHorizontalLayout');
    } else if (mode === LAYOUT_MODES.HORIZONTAL) {
        setHuntIcon(styleButton, 'rows');
        styleButton.title = t('mods.huntAnalyzer.switchToVerticalLayout');
    }
}

// Helper function to apply layout dimensions to panel
// Min/max size limits of a layout mode (the current width/height are left alone).
function applyLayoutConstraints(panel, mode) {
    const layout = LAYOUT_DIMENSIONS[mode];
    if (!layout) return;
    panel.style.minWidth = layout.minWidth + 'px';
    panel.style.maxWidth = layout.maxWidth + 'px';
    panel.style.minHeight = layout.minHeight + 'px';
    panel.style.maxHeight = layout.maxHeight + 'px';
}

// Default size plus limits of a layout mode.
function applyLayoutDimensions(panel, mode) {
    const layout = LAYOUT_DIMENSIONS[mode];
    if (!layout) return;
    panel.style.width = layout.width + 'px';
    panel.style.height = layout.height + 'px';
    applyLayoutConstraints(panel, mode);
}

// Keeps the current size of a non-minimized mode.
function rememberPanelSize(panel, mode) {
    if (!panel || !mode || mode === LAYOUT_MODES.MINIMIZED) return;
    const width = parseInt(panel.style.width, 10);
    const height = parseInt(panel.style.height, 10);
    if (Number.isFinite(width) && Number.isFinite(height)) {
        panelState._sizes[mode] = { width, height };
    }
}

// Default size of a mode, or the size it had when it was left.
function applyModeSize(panel, mode) {
    applyLayoutDimensions(panel, mode);
    const layout = LAYOUT_DIMENSIONS[mode];
    const size = mode !== LAYOUT_MODES.MINIMIZED && panelState._sizes[mode];
    if (!size) return;
    panel.style.width = clamp(size.width, layout.minWidth, layout.maxWidth) + 'px';
    panel.style.height = clamp(size.height, layout.minHeight, layout.maxHeight) + 'px';
}

// Handles the style button click for layout switching
function handleStyleButtonClick(panel, styleButton, minimizeBtn) {
    rememberPanelSize(panel, panelState.mode);
    // Only toggle between vertical and horizontal
    if (panelState.mode === LAYOUT_MODES.MINIMIZED) {
        // If minimized, restore to last non-minimized mode, then toggle
        panelState.mode = panelState._lastMode || LAYOUT_MODES.VERTICAL;
    }
    // Toggle between vertical and horizontal
    if (panelState.mode === LAYOUT_MODES.VERTICAL) {
        panelState.mode = LAYOUT_MODES.HORIZONTAL;
    } else {
        panelState.mode = LAYOUT_MODES.VERTICAL;
    }
    // Always update _lastMode for minimize restore
    panelState._lastMode = panelState.mode;
    // Apply layout dimensions for the new mode
    applyModeSize(panel, panelState.mode);
    updatePanelLayout(panel);
    updatePanelPosition();
    // Update button states
    updateMinimizeButtonState(minimizeBtn, false);
    updateStyleButtonState(styleButton, panelState.mode);
    // Save panel settings after layout change
    savePanelSettings(panel);
}

// Handles the minimize button click
function handleMinimizeButtonClick(panel, styleButton, minimizeBtn) {
    const wasMinimized = panelState.mode === LAYOUT_MODES.MINIMIZED;
    rememberPanelSize(panel, panelState.mode);
    
    if (!wasMinimized) {
        // Minimize: store current mode and switch to minimized
        panelState._lastMode = panelState.mode;
        panelState.mode = LAYOUT_MODES.MINIMIZED;
    } else {
        // Restore: switch back to last mode
        panelState.mode = panelState._lastMode || LAYOUT_MODES.VERTICAL;
    }
    
    // Apply layout dimensions for the new mode
    applyModeSize(panel, panelState.mode);
    updatePanelLayout(panel);
    updatePanelPosition();
    
    // Update button states
    updateMinimizeButtonState(minimizeBtn, !wasMinimized);
    // Always sync style button visibility with current mode:
    // minimized => hidden, otherwise => shown with correct label.
    updateStyleButtonState(styleButton, panelState.mode);
    
    // Re-render loot and creature drops when restoring from minimized
    if (wasMinimized) {
        renderAllSessions();
    }
    
    // Save panel settings after minimize/restore
    savePanelSettings(panel);
}

// Releases what the open panel holds on document/window: drag/resize/viewport handling, dropdown listeners,
// a half-confirmed Clear button, the live/auto-save intervals and cached element references.
function teardownOpenPanelResources() {
    panelControls?.destroy();
    panelControls = null;
    if (documentClickHandler) {
        document.removeEventListener('click', documentClickHandler);
        documentClickHandler = null;
    }
    armedInlineConfirmResets.forEach((reset) => reset());
    domCache.clear();
    if (updateIntervalId) {
        clearInterval(updateIntervalId);
        updateIntervalId = null;
    }
    if (autoSaveIntervalId) {
        clearInterval(autoSaveIntervalId);
        autoSaveIntervalId = null;
    }
}

function closeHuntAnalyzerPanel() {
    const panel = document.getElementById(PANEL_ID);
    if (!panel) return;

    // Save panel settings before closing
    savePanelSettings(panel);
    teardownOpenPanelResources();

    HuntAnalyzerState.ui.isOpen = false;
    HuntAnalyzerState.ui.closedManually = true;
    if (HuntAnalyzerState.settings.persistData) {
        saveHuntAnalyzerState();
    }

    panel.remove();
}

function toggleHuntAnalyzerPanel() {
    if (document.getElementById(PANEL_ID)) {
        closeHuntAnalyzerPanel();
    } else {
        createAutoplayAnalyzerPanel();
    }
}

// =======================
// 5.1. Utility Functions for Repeated Patterns
// =======================

// Creates a display element with icon and amount
function createLiveIcon(src, label) {
    const icon = document.createElement('img');
    // Natural image size, like the game's own icons
    icon.className = 'pixelated shrink-0';
    icon.src = src;
    icon.alt = label;
    icon.title = label;
    return icon;
}

function createResourceDisplay(iconSrc, label, amountId, colorKey = 'text', rowHeight) {
    const displayDiv = document.createElement('div');
    displayDiv.style.display = 'flex';
    displayDiv.style.alignItems = 'center';
    displayDiv.style.gap = '4px';
    if (rowHeight) displayDiv.style.height = rowHeight;

    const amountSpan = document.createElement('span');
    amountSpan.id = amountId;
    amountSpan.style.color = getHuntColor(colorKey);
    amountSpan.textContent = '0';

    displayDiv.appendChild(amountSpan);
    if (iconSrc) displayDiv.appendChild(createLiveIcon(iconSrc, label));

    return { displayDiv, amountSpan };
}

// Builds the total displays. Specs listed in rowIconIds get no icon of their own; their placement is
// left to the caller through the returned wrappers.
function createPanelResourceTotals(rowHeight, rowIconIds) {
    const spansById = {};
    const wrappersById = {};
    HUNT_ANALYZER_PANEL_RESOURCE_TOTALS.forEach((spec) => {
        const { displayDiv, amountSpan } = createResourceDisplay(
            rowIconIds.has(spec.amountId) ? null : spec.iconSrc,
            t(spec.labelKey), spec.amountId, spec.colorKey, rowHeight
        );
        spansById[spec.amountId] = amountSpan;
        wrappersById[spec.amountId] = displayDiv;
    });
    return { spansById, wrappersById };
}


// Creates a rate display element
function createRateDisplay(rateId, labelKey, options = {}) {
    const { initialValue = 0, initialText, ellipsis } = options;
    const rateElement = document.createElement("span");
    rateElement.id = rateId;
    rateElement.textContent = initialText ?? `${initialValue}/h`;
    rateElement.className = ellipsis ? "ha-stats-text ha-stats-wide" : "ha-stats-text";
    return rateElement;
}

function createInfoSpan(id, textContent, options = {}) {
    const span = document.createElement('span');
    span.id = id;
    if (textContent != null) span.textContent = textContent;
    if (options.fontSize) span.style.fontSize = options.fontSize;
    span.style.color = getHuntColor('textInfo');
    if (options.display) span.style.display = options.display;
    if (options.whiteSpace) span.style.whiteSpace = options.whiteSpace;
    return span;
}

// The game's own divider line (as in the Codex section headers)
// Search box under the map filters; the lists refilter a moment after typing stops.
let searchDebounceId = null;
function applySearchQuery(value) {
    HuntAnalyzerState.ui.searchQuery = value.trim();
    if (searchDebounceId) {
        clearTimeout(searchDebounceId);
        pendingTimeoutIds.delete(searchDebounceId);
    }
    searchDebounceId = scheduleTrackedTimeout(() => {
        searchDebounceId = null;
        renderAllSessions();
    }, 120);
}

// Same markup as the game's own search fields: 18px bar, gray input, small clear button
function createSearchInput() {
    const { bar } = window.BAPanelStyle.searchInput({
        id: 'mod-search-input',
        title: t('mods.huntAnalyzer.searchHelp'),
        clearTitle: t('mods.huntAnalyzer.searchClear'),
        value: HuntAnalyzerState.ui.searchQuery,
        onInput: applySearchQuery
    });
    bar.appendChild(createExpandAllButton());
    return bar;
}

function createNativeSeparator() {
    const sep = window.BAPanelStyle.separator();
    sep.style.margin = '2px 0';
    return sep;
}

// Resets all Hunt Analyzer state data
function resetHuntAnalyzerState() {
    HuntAnalyzerState.ui.lastSeed = null;
    HuntAnalyzerState.ui.selectedMapFilter = "ALL";
    HuntAnalyzerState.ui.selectedFloorFilter = "ALL";
    HuntAnalyzerState.session.count = 0;
    resetTotalsCounters();
    HuntAnalyzerState.session.startTime = Date.now();
    HuntAnalyzerState.data.sessions = [];
    HuntAnalyzerState.data.aggregatedLoot.clear();
    HuntAnalyzerState.data.aggregatedCreatures.clear();
    
    // Reset time tracking data
    if (HuntAnalyzerState.timeTracking.clockIntervalId) {
        clearInterval(HuntAnalyzerState.timeTracking.clockIntervalId);
    }
    HuntAnalyzerState.timeTracking.currentMap = null;
    HuntAnalyzerState.timeTracking.accumulatedTimeMs = 0;
    HuntAnalyzerState.timeTracking.mapTimeMs.clear();
    lastBattleEndMs = 0; // idle timer restarts with the next battle
    HuntAnalyzerState.timeTracking.currentBattle = null; // drop the battle timer too
    // Seed from the board so time is filed under a floor from the first battle on
    HuntAnalyzerState.timeTracking.currentFloor = getBoardFloor();
    HuntAnalyzerState.timeTracking.floorTimeMs.clear();
    HuntAnalyzerState.timeTracking.floorClockStartedAt = Date.now();
    HuntAnalyzerState.timeTracking.clockIntervalId = null;
    HuntAnalyzerState.timeTracking.liveSegmentStartMs = 0;
    HuntAnalyzerState.timeTracking.waitingForManualStart = false;
    HuntAnalyzerState.timeTracking.awaitingFirstBattle = true;
    
    // Clear localStorage so "Clear All" permanently removes data
    // This ensures data doesn't reappear after refresh, regardless of persistence setting
    try {
        localStorage.removeItem(HUNT_ANALYZER_STORAGE_KEY);
    } catch (error) {
        console.error('[Hunt Analyzer] Error clearing localStorage:', error);
    }

    idbClearAllSessions().catch((error) => {
        console.error('[Hunt Analyzer] Error clearing IndexedDB:', error);
    });
    
    // User explicitly cleared data, so re-enable saving
    _persistenceLoadFailed = false;
    _consecutiveSaveFailures = 0;
    
    // Immediately update playtime display to show 0
    const playtimeElement = document.getElementById('mod-playtime-display');
    if (playtimeElement) {
        playtimeElement.textContent = formatPlaytimeLabel("00:00:00");
    }
    const idleElement = document.getElementById('mod-idle-display');
    if (idleElement) {
        idleElement.textContent = formatIdleLabel("00:00:00");
    }
}

// Selected room id from board/player contexts (board context first).
function resolveRoomIdFromContexts(boardCtx = {}, playerCtx = {}) {
    return boardCtx.selectedMap?.selectedRoom?.id
        || boardCtx.selectedMap?.id
        || boardCtx.area?.id
        || playerCtx.currentRoomId
        || null;
}

function getRoomDisplayName(roomId) {
    return globalThis.state?.utils?.ROOM_NAME?.[roomId] || `Room ID: ${roomId}`;
}

// Updates room display with current room information
function getCurrentRoomIdForDisplay() {
    const boardCtx = globalThis.state?.board?.getSnapshot?.()?.context || {};
    const playerCtx = globalThis.state?.player?.getSnapshot?.()?.context || {};

    return resolveRoomIdFromContexts(boardCtx)
        || globalThis.state?.board?.area?.id
        || playerCtx.currentRoomId
        || globalThis.state?.player?.currentRoomId
        || null;
}

function updateCurrentRoomDisplay() {
    const currentRoomId = getCurrentRoomIdForDisplay();
    const roomDisplayName = currentRoomId ? getRoomDisplayName(currentRoomId) : t('mods.huntAnalyzer.currentRoom');

    // If map actually changed, record accumulated time for previous map and start new
    if (HuntAnalyzerState.timeTracking.currentMap && HuntAnalyzerState.timeTracking.currentMap !== roomDisplayName) {
        trackMapChange(roomDisplayName);
    }

    if (currentRoomId) {
        updateRoomTitleDisplay(currentRoomId, roomDisplayName);
    }
}

function scheduleInitialRoomDisplaySync(maxAttempts = 12, intervalMs = 250) {
    let attempt = 0;
    const sync = () => {
        updateCurrentRoomDisplay();
        const roomIdDisplay = domCache.get("mod-room-id-display");
        const currentText = roomIdDisplay?.textContent || "";
        const stillFallback = currentText === t('mods.huntAnalyzer.currentRoom');
        const hasRoomId = !!getCurrentRoomIdForDisplay();

        attempt += 1;
        if (stillFallback && !hasRoomId && attempt < maxAttempts) {
            scheduleTrackedTimeout(sync, intervalMs);
        }
    };

    sync();
}

// Helper function to create a consistently styled button.
// text - The text content of the button.
// Returns the styled button element.
function createStyledButton(text) {
    const button = document.createElement("button");
    button.textContent = text;
    button.className = `ha-styled-button ${window.BAPanelStyle.classes.button}`;

    return button;
}

// The game's own small line icons: shared in window.BAPanelStyle (content/client.js)
function setHuntIcon(element, name) {
    window.BAPanelStyle.setIcon(element, name);
}

// Helper function to create a consistently styled icon button for header.
// iconText - The text/emoji for the icon (e.g., '—', '✕').
// Returns the styled button element.
function createStyledIconButton(iconText) {
    const button = document.createElement("button");
    button.textContent = iconText;
    button.className = `ha-icon-button ${window.BAPanelStyle.classes.button}`;

    return button;
}

// Creates the main panel shell (size/position/handles) with an inner visual frame.
function createPanelContainer() {
    const panel = document.createElement("div");
    panel.id = PANEL_ID;
    panel.className = `ha-panel-shell ${window.BAPanelStyle.classes.shell}`;

    const frame = document.createElement("div");
    frame.className = `ha-panel-container ${window.BAPanelStyle.classes.frame}`;
    panel.appendChild(frame);
    panel._frame = frame;
    panel.dataset.baOwnTooltips = '1'; // Mod Settings' title tooltip leaves this panel to ours
    panel.addEventListener('mouseover', onHuntPanelMouseOver);
    panel.addEventListener('mouseleave', hideHuntTooltip);
    
    // Load saved panel settings
    const savedSettings = loadPanelSettings();
    
    // Apply initial layout constraints
    const initialLayout = LAYOUT_DIMENSIONS[LAYOUT_MODES.VERTICAL];
    
    // Apply saved settings or defaults (size/position on outer shell)
    if (savedSettings) {
        applyPanelSettings(panel, savedSettings);
    } else {
        // Apply default positioning and sizing if no saved settings
        panel.style.top = "50px";
        panel.style.left = "10px";
        panel.style.width = initialLayout.width + 'px';
        panel.style.height = initialLayout.height + 'px';
    }
    
    // Always apply layout constraints
    applyLayoutConstraints(panel, LAYOUT_MODES.VERTICAL);

    // Render the initial display with any persisted data once the panel is in the DOM, then once
    // more after a second: equipment portraits need the game API, which may not be ready yet.
    scheduleTrackedTimeout(renderAllSessions, 100);
    scheduleTrackedTimeout(() => {
        if (globalThis.state?.utils) {
            renderAllSessions();
        }
        fitVerticalMinHeight(panel);
    }, 1000);

    return panel;
}

// Creates the top header section with title and controls.
function createHeaderSection() {
    const topHeaderContainer = document.createElement("div");
    topHeaderContainer.className = "ha-header-container frame-pressed-1 surface-dark";

    // Title and Controls Row
    const titleAndControlsRow = document.createElement("div");
    titleAndControlsRow.className = "ha-title-row";

    // Room ID Display
    const roomIdDisplay = document.createElement("h3");
    roomIdDisplay.id = "mod-room-id-display";
    roomIdDisplay.className = "ha-room-title pixel-font-16 text-whiteBrightest";
    roomIdDisplay.textContent = t('mods.huntAnalyzer.currentRoom');

    // Header Controls
    const headerControls = document.createElement("div");
    headerControls.className = "ha-header-controls";

    // Style Button (Vertical/Horizontal)
    const styleButton = createStyledIconButton(''); // Icon set by updateStyleButtonState
    setHuntIcon(styleButton, 'columns');
    styleButton.id = "mod-style-button";
    styleButton.title = t('mods.huntAnalyzer.switchToHorizontalLayout');
    styleButton.setAttribute('aria-label', t('mods.huntAnalyzer.switchLayoutStyle'));
    styleButton.tabIndex = 0;

    // Minimize Button
    const minimizeBtn = createStyledIconButton('');
    setHuntIcon(minimizeBtn, 'minus');
    minimizeBtn.id = "mod-minimize-button";
    minimizeBtn.title = t('mods.huntAnalyzer.minimizeAnalyzer');
    minimizeBtn.setAttribute('aria-label', t('mods.huntAnalyzer.minimizeAnalyzer'));
    minimizeBtn.tabIndex = 0;

    // Close Button
    const closeBtn = createStyledIconButton('');
    setHuntIcon(closeBtn, 'x');
    closeBtn.title = t('mods.huntAnalyzer.closeAnalyzer');
    closeBtn.setAttribute('aria-label', t('mods.huntAnalyzer.closeAnalyzer'));

    // Add buttons in order: style, minimize, close
    headerControls.appendChild(styleButton);
    headerControls.appendChild(minimizeBtn);
    headerControls.appendChild(closeBtn);
    titleAndControlsRow.appendChild(roomIdDisplay);
    titleAndControlsRow.appendChild(headerControls);
    topHeaderContainer.appendChild(titleAndControlsRow);

    return { topHeaderContainer, titleAndControlsRow, headerControls, roomIdDisplay, styleButton, minimizeBtn, closeBtn };
}

// Creates and appends the Hunt Analyzer Mod panel to the document body.
// Prevents creation of duplicate panels.
// Styles are applied inline to match a professional game theme.
function createAutoplayAnalyzerPanel() {
    // Check if the panel already exists to prevent duplicates.
    if (document.getElementById(PANEL_ID)) {
        return;
    }
    

    // Only reset when there is no persisted hunt data (sessions, totals, time, or battle count)
    if (HuntAnalyzerState.data.sessions.length === 0 && !hasPersistedAnalyzerStats()) {
        // Reset tracking variables for a fresh panel session
        HuntAnalyzerState.session.count = 0;
        resetAggregatedTotals();
        HuntAnalyzerState.session.startTime = Date.now();
        HuntAnalyzerState.data.sessions = [];
        HuntAnalyzerState.data.aggregatedLoot.clear();
        HuntAnalyzerState.data.aggregatedCreatures.clear();
        HuntAnalyzerState.timeTracking.awaitingFirstBattle = true;
    } else if (HuntAnalyzerState.data.sessions.length > 0) {
        rebuildAggregatesFromSessionsWithMerge();
    }

    // Single line (an object argument shows up collapsed as "Object" in the console)
    const hasPersistedData = HuntAnalyzerState.data.sessions.length > 0 || hasPersistedAnalyzerStats();
    console.log(
        `[Hunt Analyzer] Panel initialized: battles=${HuntAnalyzerState.data.sessions.length} ` +
        `restoredData=${hasPersistedData ? 'yes' : 'no'} autoSave=${HuntAnalyzerState.settings.persistData ? 'on' : 'off'}`
    );

    // Set UI state to open
    HuntAnalyzerState.ui.isOpen = true;
    HuntAnalyzerState.ui.closedManually = false;

    // Save UI state
    if (HuntAnalyzerState.settings.persistData) {
        saveHuntAnalyzerState();
    }
    // Create main panel container (this loads and applies saved settings)
    const panel = createPanelContainer();

    // Create header section (buttons are already assembled into the title row)
    const { topHeaderContainer, titleAndControlsRow, roomIdDisplay, styleButton, minimizeBtn, closeBtn } = createHeaderSection();
    styleButton.addEventListener("click", () => handleStyleButtonClick(panel, styleButton, minimizeBtn));
    minimizeBtn.addEventListener("click", () => handleMinimizeButtonClick(panel, styleButton, minimizeBtn));
    closeBtn.addEventListener("click", closeHuntAnalyzerPanel);

    panelControls?.destroy();
    panelControls = window.BAPanel.attach(panel, {
        dragHandle: titleAndControlsRow,
        // The minimized mode has equal min and max sizes, so its grips do nothing.
        limits: () => LAYOUT_DIMENSIONS[panelState.mode],
        resizeLabel: t('common.resize'),
        onSave: () => savePanelSettings(panel)
    });

    // 2. Live Display Section
    const liveDisplaySection = document.createElement("div");
    liveDisplaySection.className = "live-display-section frame-pressed-1 surface-dark";
    liveDisplaySection.style.display = "flex";
    liveDisplaySection.style.flexDirection = "column";
    liveDisplaySection.style.flex = "0 0 auto"; // FIXED SIZE
    liveDisplaySection.style.width = "auto";

    // Session stats: same 14px grid as the rates below. Battles | Playtime, Total Stamina | W/L
    const sessionStatsGrid = document.createElement('div');
    sessionStatsGrid.className = 'ha-rates-grid';

    const sessionCountSpan = createInfoSpan('mod-session-count', `${t('mods.huntAnalyzer.sessions')}: 0 (0/h)`);
    const playtimeElement = createInfoSpan('mod-playtime-display', formatPlaytimeLabel("00:00:00"));
    const idleElement = createInfoSpan('mod-idle-display', formatIdleLabel("00:00:00"));
    const winLossElement = createInfoSpan('mod-win-loss-display', formatWinLossLabel(0, 0, 0));

    [[sessionCountSpan, false], [winLossElement, true], [playtimeElement, false], [idleElement, true]].forEach(([el, atEnd]) => {
        el.classList.add(atEnd ? 'ha-total-cell' : 'ha-info-cell');
        sessionStatsGrid.appendChild(el);
    });

    // Drop rate rows
    const dropRateRowHeight = '14px';
    const ratesGrid = document.createElement('div');
    ratesGrid.className = 'ha-rates-grid';

    const goldRateElement = createRateDisplay('mod-gold-rate', 'mods.huntAnalyzer.goldPerHour', {});
    const creatureRateElement = createRateDisplay('mod-creature-rate', 'mods.huntAnalyzer.creaturesPerHour', {});
    const equipmentRateElement = createRateDisplay('mod-equipment-rate', 'mods.huntAnalyzer.equipmentPerHour', {});
    const runeRateElement = createRateDisplay('mod-rune-rate', 'mods.huntAnalyzer.runesPerHour', {});

    const { spansById: resourceTotalSpans, wrappersById: resourceTotalWrappers } = createPanelResourceTotals(
        dropRateRowHeight,
        new Set()
    );
    const goldAmountSpan = resourceTotalSpans['mod-total-gold-display'];
    const dustAmountSpan = resourceTotalSpans['mod-total-dust-display'];
    const shinyAmountSpan = resourceTotalSpans['mod-total-shiny-display'];
    const sealedAmountSpan = resourceTotalSpans['mod-total-sealed-display'];
    const runesAmountSpan = resourceTotalSpans['mod-total-runes-display'];

    // Left: icon + rate per hour
    const runesSpec = HUNT_ANALYZER_PANEL_RESOURCE_TOTALS.find((spec) => spec.totalKey === 'runes');
    const rateRows = [
        { icon: '/assets/icons/goldpile.png', labelKey: 'mods.huntAnalyzer.goldPerHour', rate: goldRateElement, rateId: 'mod-gold-rate' },
        { icon: runesSpec.iconSrc, labelKey: 'mods.huntAnalyzer.runesPerHour', rate: runeRateElement, rateId: 'mod-rune-rate' },
        { icon: '/assets/icons/equips.png', labelKey: 'mods.huntAnalyzer.equipmentPerHour', rate: equipmentRateElement, rateId: 'mod-equipment-rate' },
        { icon: '/assets/icons/creature.png', labelKey: 'mods.huntAnalyzer.creaturesPerHour', rate: creatureRateElement, rateId: 'mod-creature-rate' }
    ];
    const rowIcons = [];
    rateRows.forEach(({ icon, labelKey, rate, rateId }) => {
        const rowEl = document.createElement('div');
        rowEl.className = 'ha-rate-row';
        rowEl.appendChild(createLiveIcon(icon, t(labelKey)));
        rowEl.appendChild(rate);
        ratesGrid.appendChild(rowEl);
        rowIcons.push({ icon: rowEl, rateId, totalId: null });
    });
    domCache.set('ha-row-icons', rowIcons);

    const expRateElement = createRateDisplay('mod-exp-rate', null, {
        ellipsis: true,
        initialText: `${t('mods.huntAnalyzer.exp')}: ${formatExpValue(0)} | ${formatExpValue(0)}/h | ${formatExpValue(0)}/${t('mods.huntAnalyzer.expSessionAbbr')}`
    });
    expRateElement.classList.add('ha-stats-full');

    // Right: totals, amount then icon. They pair row by row with the rates (Gold and Runes with their rate,
    // Dust beside Equipment, Shiny beside Creatures, Sealed beside Stamina) while nothing is hidden.
    ['mod-total-gold-display', 'mod-total-runes-display', 'mod-total-dust-display', 'mod-total-shiny-display', 'mod-total-sealed-display'].forEach((id) => {
        const cell = resourceTotalWrappers[id];
        cell.classList.add('ha-total-cell');
        ratesGrid.appendChild(cell);
    });

    const totalStaminaSpentElement = createRateDisplay('mod-total-stamina-spent', null, {
        ellipsis: true,
        initialText: ''
    });
    setStaminaRateLineElement(totalStaminaSpentElement, 0, 0, 0);

    const staminaRow = document.createElement('div');
    staminaRow.className = 'ha-rate-row';
    staminaRow.appendChild(createLiveIcon('/assets/icons/mini-stamina.png', t('mods.huntAnalyzer.totalStamina')));
    staminaRow.appendChild(totalStaminaSpentElement);
    ratesGrid.appendChild(staminaRow);
    rowIcons.push({ icon: staminaRow, rateId: 'mod-total-stamina-spent', totalId: null });

    const summaryGrid = document.createElement('div');
    summaryGrid.className = 'ha-rates-grid';
    const lootLuckMeter = createLootLuckMeter();
    lootLuckMeter.id = 'mod-loot-luck';
    summaryGrid.append(expRateElement, lootLuckMeter);

    // Groups of rows with a separator in front of all but the first; updateLiveGroupSeparators() hides the unneeded ones
    const liveGroups = [sessionStatsGrid, ratesGrid, summaryGrid].map((group, index) => ({
        group, separator: index > 0 ? createNativeSeparator() : null }));
    liveGroups.forEach(({ group, separator }) => {
        if (separator) liveDisplaySection.appendChild(separator);
        liveDisplaySection.appendChild(group);
    });
    domCache.set('ha-live-groups', liveGroups);

    // 3. Map Filter Section
    const mapFilterContainer = document.createElement("div");
    mapFilterContainer.className = "map-filter-container frame-pressed-1 surface-dark";
    mapFilterContainer.style.display = "flex";
    mapFilterContainer.style.flex = "0 0 auto";
    mapFilterContainer.style.alignItems = "center";
    mapFilterContainer.style.justifyContent = "center";

    const mapFilterRow = document.createElement("div");
    mapFilterRow.id = "mod-map-filter-row";
    mapFilterRow.style.width = "100%";

    mapFilterContainer.appendChild(mapFilterRow);

    // Search section: its own frame under the map filters
    const searchContainer = document.createElement("div");
    searchContainer.className = "search-container frame-pressed-1 surface-dark";
    searchContainer.style.flex = "0 0 auto";
    searchContainer.appendChild(createSearchInput());

    // 4. Loot + Creature Drops Sections (shared layout/styling)
    const {
        container: lootContainer,
        displayDiv: lootDisplayDiv
    } = createDropSection({
        containerClassName: "loot-container",
        titleId: "mod-loot-title",
        icon: { src: '/assets/icons/bag.png' },
        displayId: "mod-loot-display"
    });

    const {
        container: creatureDropContainer,
        displayDiv: creatureDropDisplayDiv
    } = createDropSection({
        containerClassName: "creature-drop-container",
        titleId: "mod-creature-drops-title",
        icon: { src: '/assets/icons/creature.png' },
        displayId: "mod-creature-drop-display"
    });

    const advancedContainer = createAdvancedSection();

    // 5. Bottom Controls
    const buttonContainer = document.createElement("div");
    buttonContainer.className = "button-container frame-pressed-1 surface-dark";
    buttonContainer.style.display = "flex";
    buttonContainer.style.justifyContent = "center";
    buttonContainer.style.gap = "8px";
    buttonContainer.style.flex = "0 0 auto"; // FIXED SIZE
    buttonContainer.style.flexDirection = 'row';


    const clearButton = createStyledButton(getClearButtonLabel());
    clearButton.title = getClearButtonTooltip();
    attachInlineConfirm(clearButton, {
        baseText: getClearButtonLabel,
        confirmText: t('mods.huntAnalyzer.confirmReset'),
        onConfirm: clearAnalyzerDataAndRefresh
    });

    const copyLogButton = createStyledButton(t('common.copyLog'));
    copyLogButton.title = t('mods.huntAnalyzer.copyLogTooltip');
    copyLogButton.addEventListener("click", () => {
        const summaryText = generateSummaryLogText();
        const success = copyToClipboard(summaryText);
        showPanelFeedback(panel, success ? t('mods.huntAnalyzer.logCopied') : t('mods.huntAnalyzer.logCopyFailed'), success);
    });

    buttonContainer.appendChild(clearButton);
    buttonContainer.appendChild(copyLogButton);

    const advancedButton = createStyledButton(t('common.advanced'));
    advancedButton.title = t('mods.huntAnalyzer.advancedTooltip');
    const syncAdvancedButton = () => {
        const { advancedOpen } = HuntAnalyzerState.settings;
        window.BAPanelStyle.setTabActive(advancedButton, advancedOpen);
        advancedButton.style.color = advancedOpen ? 'rgb(248, 200, 16)' : '';
        advancedButton.setAttribute('aria-pressed', String(advancedOpen));
    };
    syncAdvancedButton();
    advancedButton.addEventListener('click', () => {
        savePanelSetting('advancedOpen', !HuntAnalyzerState.settings.advancedOpen);
        syncAdvancedButton();
        updatePanelLayout(panel);
        renderAllSessions();
    });
    buttonContainer.appendChild(advancedButton);

    // --- COLUMN WRAPPER for left column in horizontal mode ---
    const leftColumn = document.createElement("div");
    leftColumn.className = "analyzer-left-column";
    leftColumn.style.display = "flex";
    leftColumn.style.flexDirection = "column";
    leftColumn.style.width = "300px";
    leftColumn.style.minWidth = "260px";
    leftColumn.style.maxWidth = "340px";
    leftColumn.style.flex = "0 0 auto";
    leftColumn.appendChild(topHeaderContainer);
    leftColumn.appendChild(liveDisplaySection);
    leftColumn.appendChild(buttonContainer);


    // Assemble the panel (default to vertical, updatePanelLayout will fix for horizontal)
    const frame = getPanelFrame(panel);
    frame.appendChild(leftColumn);
    frame.appendChild(mapFilterContainer);
    frame.appendChild(searchContainer);
    frame.appendChild(lootContainer);
    frame.appendChild(creatureDropContainer);
    frame.appendChild(advancedContainer);

    // Cache DOM elements
    domCache.set("mod-loot-display", lootDisplayDiv);
    domCache.set("mod-creature-drop-display", creatureDropDisplayDiv);
    domCache.set("mod-session-count", sessionCountSpan);
    domCache.set("mod-win-loss-display", winLossElement);
    domCache.set("mod-playtime-display", playtimeElement);
    domCache.set("mod-idle-display", idleElement);
    domCache.set("mod-gold-rate", goldRateElement);
    domCache.set("mod-creature-rate", creatureRateElement);
    domCache.set("mod-equipment-rate", equipmentRateElement);
    domCache.set("mod-rune-rate", runeRateElement);
    domCache.set("mod-exp-rate", expRateElement);
    domCache.set("mod-loot-luck", lootLuckMeter);
    domCache.set("mod-room-id-display", roomIdDisplay);
    domCache.set("mod-total-gold-display", goldAmountSpan);
    domCache.set("mod-total-dust-display", dustAmountSpan);
    domCache.set("mod-total-shiny-display", shinyAmountSpan);
    domCache.set("mod-total-sealed-display", sealedAmountSpan);
    domCache.set("mod-total-runes-display", runesAmountSpan);
    domCache.set("mod-total-stamina-spent", totalStaminaSpentElement);

    // Set custom properties for layout management
    panel._leftColumn = leftColumn;
    panel._topHeaderContainer = topHeaderContainer;
    panel._liveDisplaySection = liveDisplaySection;
    panel._buttonContainer = buttonContainer;
    panel._mapFilterContainer = mapFilterContainer;
    panel._searchContainer = searchContainer;
    panel._lootContainer = lootContainer;
    panel._creatureDropContainer = creatureDropContainer;
    panel._advancedContainer = advancedContainer;

    document.body.appendChild(panel);

    // Apply saved layout mode if available
    if (panelState && panelState.mode) {
        // Size limits for the saved mode (saved width/height are kept); section visibility and
        // order come from updatePanelLayout
        applyLayoutConstraints(panel, panelState.mode);
        updatePanelLayout(panel);
        
        // If restoring from minimized, render the sessions
        if (panelState.mode !== LAYOUT_MODES.MINIMIZED) {
            renderAllSessions();
        }
        
        // Re-apply saved size after layout mode to ensure it takes precedence
        const savedSettings = loadPanelSettings();
        if (savedSettings) {
            if (savedSettings.width) {
                const width = parseInt(savedSettings.width);
                if (!isNaN(width)) {
                    const layout = LAYOUT_DIMENSIONS[panelState.mode];
                    const clampedWidth = clamp(width, layout.minWidth, layout.maxWidth);
                    panel.style.width = clampedWidth + 'px';
                }
            }
            if (savedSettings.height) {
                const height = parseInt(savedSettings.height);
                if (!isNaN(height)) {
                    const layout = LAYOUT_DIMENSIONS[panelState.mode];
                    const clampedHeight = clamp(height, layout.minHeight, layout.maxHeight);
                    panel.style.height = clampedHeight + 'px';
                }
            }
        }
        
        // Update button states based on saved layout mode
        updateMinimizeButtonState(minimizeBtn, panelState.mode === LAYOUT_MODES.MINIMIZED);
        updateStyleButtonState(styleButton, panelState.mode);
    }

    // Set up timer for per-hour metrics calculation (needs to update every second)
    if (updateIntervalId) {
        clearInterval(updateIntervalId);
    }
    updateIntervalId = setInterval(updatePanelDisplay, 1000);
    
    // Set up periodic auto-save if persistence is enabled (reported in the "Panel initialized" line)
    startAutoSaveInterval();

    // Force layout update to fit header and live sections on first open
    updatePanelLayout(panel);

    // Initialize panel
    updatePanelPosition();

    updatePanelDisplay();
    applyVisibilitySettings();
    scheduleInitialRoomDisplaySync();
    updateMapFilterDropdown(); // Initialize map filter dropdown

    // Set initial layout
    updatePanelLayout(panel);
}


// Smooths initial rate values to prevent inflated numbers at startup
// Uses a longer period with more gradual easing for ultra-smooth progression
function getSmoothedRate(actualRate, elapsedTimeMs) {
    const SMOOTHING_TIME_MS = 10 * 60 * 1000; // 10 minutes for ultra-smooth progression
    const SMOOTHING_FACTOR = 0.1; // Start with only 10% of actual rate for very conservative start
    
    // Handle edge case where elapsedTimeMs is 0 or negative
    if (elapsedTimeMs <= 0) {
        return Math.max(1, Math.floor(actualRate * SMOOTHING_FACTOR));
    }
    
    if (elapsedTimeMs < SMOOTHING_TIME_MS) {
        const timeProgress = elapsedTimeMs / SMOOTHING_TIME_MS;
        
        // Use ease-out cubic function for smoother, more natural progression
        // This creates a curve that starts slow and accelerates toward the end
        const easedProgress = 1 - Math.pow(1 - timeProgress, 3);
        
        // Apply the eased progression to the smoothing factor
        const smoothingFactor = SMOOTHING_FACTOR + (1 - SMOOTHING_FACTOR) * easedProgress;
        
        // Use Math.round instead of Math.floor to prevent zero values for small rates
        const smoothedRate = Math.round(actualRate * smoothingFactor);
        
        // Ensure minimum value of 1 for rates > 0 to avoid showing 0 when there's actual progress
        return actualRate > 0 ? Math.max(1, smoothedRate) : smoothedRate;
    }
    
    return actualRate;
}

// Same order as the panel and the Mod Settings toggles
const VISIBILITY_ELEMENT_MAP = {
    sessions:      'mod-session-count',
    winLoss:       'mod-win-loss-display',
    playtime:      'mod-playtime-display',
    goldRate:      'mod-gold-rate',
    runeRate:      'mod-rune-rate',
    equipmentRate: 'mod-equipment-rate',
    creatureRate:  'mod-creature-rate',
    staminaRate:   'mod-total-stamina-spent',
    expRate:       'mod-exp-rate',
    lootLuck:      'mod-loot-luck',
    goldTotal:     'mod-total-gold-display',
    runesTotal:    'mod-total-runes-display',
    dustTotal:     'mod-total-dust-display',
    shinyTotal:    'mod-total-shiny-display',
    sealedTotal:   'mod-total-sealed-display'
};

const TOTAL_DISPLAY_IDS = new Set([
    'mod-total-gold-display', 'mod-total-dust-display',
    'mod-total-shiny-display', 'mod-total-sealed-display',
    'mod-total-runes-display'
]);

function applyVisibilitySettings() {
    const vis = HuntAnalyzerState.settings.visibility;
    if (!vis) return;

    for (const [key, elementId] of Object.entries(VISIBILITY_ELEMENT_MAP)) {
        const show = vis[key] !== false;
        const el = domCache.get(elementId) || document.getElementById(elementId);
        if (!el) continue;

        if (TOTAL_DISPLAY_IDS.has(elementId)) {
            const wrapper = el.parentElement;
            if (wrapper) wrapper.style.display = show ? 'flex' : 'none';
        } else {
            el.style.display = show ? '' : 'none';
        }
    }
    // The Idle line follows Playtime and is shown or hidden by updatePlaytimeDisplay (it also knows if idle time exists)
    updatePlaytimeDisplay(domCache.get('mod-playtime-display'));
    // A row icon shows while the rate or the total of its row does
    const shown = (id) => !!id && vis[Object.keys(VISIBILITY_ELEMENT_MAP).find((key) => VISIBILITY_ELEMENT_MAP[key] === id)] !== false;
    (domCache.get('ha-row-icons') || []).forEach(({ icon, rateId, totalId }) => {
        icon.style.display = shown(rateId) || shown(totalId) ? '' : 'none';
    });
    updateLiveGroupSeparators();
}

// Hides a group of the stats box when all its rows are hidden, keeps separators only between visible groups, and
// hides the whole box when nothing is left in it.
function updateLiveGroupSeparators() {
    let anyAbove = false;
    (domCache.get('ha-live-groups') || []).forEach(({ group, separator }) => {
        const isVisible = [...group.children].some((row) => row.style.display !== 'none');
        group.style.display = isVisible ? '' : 'none';
        if (separator) separator.style.display = isVisible && anyAbove ? '' : 'none';
        anyAbove = anyAbove || isVisible;
    });
    const panel = document.getElementById(PANEL_ID);
    if (!panel?._liveDisplaySection) return;
    panel._liveDisplaySection.style.display = anyAbove ? 'flex' : 'none';
    fitVerticalMinHeight(panel);
}

const HUNT_ANALYZER_RATE_DISPLAY_SPECS = [
    { id: 'mod-gold-rate', labelKey: 'mods.huntAnalyzer.goldPerHour', rateKey: 'gold' },
    { id: 'mod-creature-rate', labelKey: 'mods.huntAnalyzer.creaturesPerHour', rateKey: 'creature' },
    { id: 'mod-equipment-rate', labelKey: 'mods.huntAnalyzer.equipmentPerHour', rateKey: 'equipment' },
    { id: 'mod-rune-rate', labelKey: 'mods.huntAnalyzer.runesPerHour', rateKey: 'rune' }
];

function resolvePanelElement(id, elementById) {
    return elementById?.[id] ?? domCache.get(id) ?? document.getElementById(id);
}

function setCompactRateDisplay(element, labelKey, ratePerHour, tooltipOverride = null) {
    if (!element) return;
    setTextIfChanged(element, `${formatCompactInt(ratePerHour)}/h`);
    setTitleIfIdle(element, tooltipOverride || `${t(labelKey)}: ${formatExactInt(ratePerHour)}`);
}

function updateSessionCountDisplay(element, filteredTimeHours = getFilteredTimeHours()) {
    if (!element) return;
    const filteredSessionCount = getFilteredSessionCount();
    const sessionRate = filteredTimeHours > 0 ? Math.floor(filteredSessionCount / filteredTimeHours) : 0;
    setTextIfChanged(element, `${t('mods.huntAnalyzer.sessions')}: ${filteredSessionCount} (${formatCompactInt(sessionRate)}/h)`);
    setTitleIfIdle(element, `${t('mods.huntAnalyzer.sessions')}: ${formatExactInt(filteredSessionCount)} (${formatExactInt(sessionRate)}/h)`);
}

function updateWinLossDisplay(element) {
    if (!element) return;
    const winRate = getWinRatePercent(HuntAnalyzerState.totals.wins, HuntAnalyzerState.totals.losses);
    setTextIfChanged(element, formatWinLossLabel(HuntAnalyzerState.totals.wins, HuntAnalyzerState.totals.losses, winRate));
}

// Playtime = battle time + idle time; the tooltip splits it. filteredTimeHours is the rates time
// (battle time), or the playtime clock when no battle has a duration yet (then no split is shown).
function updatePlaytimeDisplay(element, filteredTimeHours = getFilteredTimeHours(), idleElement = domCache.get('mod-idle-display')) {
    if (!element) return;
    const idleMs = getFilteredIdleMs();
    const battleMs = filteredTimeHours * 60 * 60 * 1000;
    setTextIfChanged(element, formatPlaytimeLabel(formatTime(battleMs)));
    // Idle line is always shown (00:00:00 until the first battle ends)
    if (idleElement) {
        idleElement.style.display = HuntAnalyzerState.settings.visibility?.playtime !== false ? '' : 'none';
        setTextIfChanged(idleElement, formatIdleLabel(formatTime(idleMs ?? 0)));
    }
    const tooltip = idleMs == null ? '' : `${t('mods.huntAnalyzer.playtime')}: ${formatTime(battleMs + idleMs)}`;
    setTitleIfIdle(element, tooltip);
    if (idleElement) setTitleIfIdle(idleElement, tooltip);
}

function calculateStaminaRateMetrics(filteredTimeHours = getFilteredTimeHours()) {
    const hasCompletedSessions = HuntAnalyzerState.data.sessions.length > 0;
    const naturalStaminaRegen = hasCompletedSessions ? Math.floor(filteredTimeHours * 60) : 0;
    const totalStaminaRecovered = HuntAnalyzerState.totals.staminaRecovered + naturalStaminaRegen;
    const netStaminaChange = totalStaminaRecovered - HuntAnalyzerState.totals.staminaSpent;
    const actualNetStaminaRate = filteredTimeHours > 0 ? Math.floor(netStaminaChange / filteredTimeHours) : 0;
    const durationMs = getFilteredDurationMs(filteredTimeHours);
    return {
        staminaSpentRatePerHour: smoothHourlyRate(HuntAnalyzerState.totals.staminaSpent, filteredTimeHours),
        netStaminaPerHour: hasCompletedSessions
            ? getSmoothedRate(actualNetStaminaRate, durationMs)
            : actualNetStaminaRate,
        recoveryEfficiency: HuntAnalyzerState.totals.staminaSpent > 0
            ? Math.round((totalStaminaRecovered / HuntAnalyzerState.totals.staminaSpent) * 100)
            : 0
    };
}

function updateStaminaRateDisplay(element, filteredTimeHours = getFilteredTimeHours()) {
    if (!element) return;
    const metrics = calculateStaminaRateMetrics(filteredTimeHours);
    setStaminaRateLineElement(
        element,
        metrics.staminaSpentRatePerHour,
        metrics.netStaminaPerHour,
        metrics.recoveryEfficiency
    );
}

function updatePanelRateDisplays(elementById, filteredTimeHours = getFilteredTimeHours()) {
    const rates = calculateSmoothedPanelRates(filteredTimeHours);
    const goldBreakdown = getFilteredGoldBreakdown();
    const goldRateElement = resolvePanelElement('mod-gold-rate', elementById);
    const rawGoldRate = filteredTimeHours > 0 ? Math.floor(goldBreakdown.baseGold / filteredTimeHours) : 0;
    const creatureGoldRate = filteredTimeHours > 0 ? Math.floor(goldBreakdown.creatureSellGold / filteredTimeHours) : 0;
    const creatureRateLine = goldBreakdown.includeCreatureSellValue
        ? `\n${t('mods.huntAnalyzer.creatures')}/h: ${formatExactInt(creatureGoldRate)}`
        : '';
    const dragonPlantGoldRate = filteredTimeHours > 0 ? Math.floor(goldBreakdown.dragonPlantBonusGold / filteredTimeHours) : 0;
    const dragonPlantRateLine = goldBreakdown.includeDragonPlantCollect
        ? `\n${t('mods.huntAnalyzer.dragonPlant')}/h: ${formatExactInt(dragonPlantGoldRate)}`
        : '';
    setCompactRateDisplay(
        goldRateElement,
        'mods.huntAnalyzer.goldPerHour',
        rates.gold,
        `${t('mods.huntAnalyzer.lootGoldPerHour')}: ${formatExactInt(rawGoldRate)}${creatureRateLine}${dragonPlantRateLine}`
    );
    HUNT_ANALYZER_RATE_DISPLAY_SPECS.forEach(({ id, labelKey, rateKey }) => {
        if (id === 'mod-gold-rate') return;
        setCompactRateDisplay(resolvePanelElement(id, elementById), labelKey, rates[rateKey]);
    });
    updateModExpRateDisplay(resolvePanelElement('mod-exp-rate', elementById), filteredTimeHours);
    updateStaminaRateDisplay(resolvePanelElement('mod-total-stamina-spent', elementById), filteredTimeHours);
}

function refreshPanelSectionTitles() {
    let totalLootItems = 0;
    HuntAnalyzerState.data.aggregatedLoot.forEach((data) => {
        totalLootItems += data.count;
    });
    let shownLootItems = totalLootItems;
    if (isSearchActive()) {
        shownLootItems = 0;
        filterGridEntriesBySearch(consolidateLootEntries(Array.from(HuntAnalyzerState.data.aggregatedLoot.values())), 'loot').forEach((data) => {
            shownLootItems += data.count;
        });
    }
    updateFilteredSectionTitle('mod-loot-title', 'mods.huntAnalyzer.loot', totalLootItems, shownLootItems);

    let totalCreatureDrops = 0;
    HuntAnalyzerState.data.aggregatedCreatures.forEach((data) => {
        totalCreatureDrops += data.count;
    });
    let shownCreatureDrops = totalCreatureDrops;
    if (isSearchActive()) {
        shownCreatureDrops = 0;
        filterGridEntriesBySearch(consolidateCreatureEntries(Array.from(HuntAnalyzerState.data.aggregatedCreatures.values())), 'creature').forEach((data) => {
            shownCreatureDrops += data.count;
        });
    }
    updateFilteredSectionTitle('mod-creature-drops-title', 'mods.huntAnalyzer.creatures', totalCreatureDrops, shownCreatureDrops);
}

function refreshPanelLiveStats(elementById) {
    const filteredTimeHours = getFilteredTimeHours();
    updateSessionCountDisplay(resolvePanelElement('mod-session-count', elementById), filteredTimeHours);
    updateWinLossDisplay(resolvePanelElement('mod-win-loss-display', elementById));
    updatePlaytimeDisplay(resolvePanelElement('mod-playtime-display', elementById), filteredTimeHours);
    updatePanelResourceTotalDisplays(elementById);
    updatePanelRateDisplays(elementById, filteredTimeHours);
    updateLootLuckMeter(resolvePanelElement('mod-loot-luck', elementById));
}

/** Live exp row: total (filtered) | smoothed exp/h | avg exp per session. */
function updateModExpRateDisplay(targetEl, filteredTimeHours = getFilteredTimeHours()) {
    if (!targetEl) return;
    const totalExp = Math.max(0, Math.floor(Number(HuntAnalyzerState.totals.experience) || 0));
    const expRatePerHour = filteredTimeHours > 0
        ? smoothHourlyRate(totalExp, filteredTimeHours)
        : 0;
    const sessionCountForExp = getFilteredSessionCount();
    const expPerSession = sessionCountForExp > 0 ? Math.floor(totalExp / sessionCountForExp) : 0;
    const expLabel = t('mods.huntAnalyzer.exp');
    const sessAbbr = t('mods.huntAnalyzer.expSessionAbbr');
    const nextText = `${expLabel}: ${formatExpValue(totalExp)} | ${formatExpValue(expRatePerHour)}/h | ${formatExpValue(expPerSession)}/${sessAbbr}`;
    const nextTitle = `${expLabel}: ${formatExactInt(totalExp)} | ${t('mods.huntAnalyzer.expPerHour')}: ${formatExactInt(expRatePerHour)} | ${t('mods.huntAnalyzer.expPerSession')}: ${formatExactInt(expPerSession)}`;
    if (targetEl.textContent !== nextText) {
        targetEl.textContent = nextText;
    }
    setTitleIfIdle(targetEl, nextTitle);
}

// Updates the display in the Hunt Analyzer Mod panel with the current loot, creature drops,
// autoplay session count, and live drop rates.
function updatePanelDisplay() {
    // Keep latest collected Dragon Plant value for tooltip details.
    trackDragonPlantCollectionValue();
    
    // Get cached DOM elements
    refreshPanelLiveStats();
    refreshAdvancedSection();

    // Update room ID display
    if (domCache.get("mod-room-id-display")) {
        const currentRoomId = getCurrentRoomIdForDisplay();
        if (currentRoomId) {
            updateRoomTitleDisplay(currentRoomId, getRoomDisplayName(currentRoomId));
        }
    }
}

// Calculates and applies the correct position for the analyzer panel.
// It will now attempt to position the panel to the left of the main game content, with a small gap.
function updatePanelPosition() {
    const panel = document.getElementById(PANEL_ID);
    if (!panel) return;

    // Check if panel has a saved position (has explicit top/left styles set)
    // If it does, preserve it instead of auto-positioning
    const hasSavedPosition = panel.style.top && panel.style.left && 
                             panel.style.top !== 'auto' && panel.style.left !== 'auto' &&
                             panel.style.top.trim() !== '' && panel.style.left.trim() !== '';
    
    if (hasSavedPosition) {
        // Panel has a saved position, don't override it, only keep it in the viewport
        panelControls?.clamp();
        return;
    }

    // No saved position, use auto-positioning relative to main element
    const mainElement = document.querySelector('main');
    const panelWidth = panel.offsetWidth; // Get the actual rendered width of the panel
    const gap = 10; // Small gap in pixels between the panel and the main content

    if (mainElement) {
        const mainRect = mainElement.getBoundingClientRect();
        // Calculate the left position so that the panel's right edge
        // is 'gap' pixels to the left of the main content's left edge.
        const newLeft = mainRect.left - panelWidth - gap;

        // Ensure the panel doesn't go off the screen to the left (clamp at 0).
        panel.style.left = Math.max(0, newLeft) + 'px';
    } else {
        // Fallback if <main> element is not found, place it fixed on the far left with a small margin.
        panel.style.left = '10px';
        panel.style.top = '50px'; // Set top position as well for consistency
    }
}

// Vertical mode: the panel may not be smaller than its fixed rows plus both lists at their minimum
// height, otherwise the bottom border is cut off. Measured, since the rows vary with language and filters.
function fitVerticalMinHeight(panel) {
    if (panelState.mode !== LAYOUT_MODES.VERTICAL || !panel.isConnected) return;
    const frame = getPanelFrame(panel);
    const sections = HuntAnalyzerState.settings.advancedOpen
        ? [panel._advancedContainer]
        : [panel._lootContainer, panel._creatureDropContainer];
    const fixed = [...frame.children].filter((el) => !sections.includes(el) && el.offsetParent);
    if (fixed.length === 0) return;
    const cs = getComputedStyle(frame);
    const gap = parseFloat(cs.rowGap) || 0;
    const chrome = ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth']
        .reduce((sum, key) => sum + (parseFloat(cs[key]) || 0), 0);
    const outerHeight = (el) => {
        const style = getComputedStyle(el);
        return el.offsetHeight + (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0);
    };
    const sectionMargins = sections.reduce((sum, el) => sum + (el ? outerHeight(el) - el.offsetHeight : 0), 0);
    const needed = Math.ceil(fixed.reduce((sum, el) => sum + outerHeight(el), 0) + sectionMargins
        + gap * (fixed.length + sections.length - 1) + chrome + 2 * DROP_SECTION_MIN_HEIGHT);
    const layout = LAYOUT_DIMENSIONS[LAYOUT_MODES.VERTICAL];
    const minHeight = Math.min(layout.maxHeight, Math.max(layout.minHeight, needed));
    panel.style.minHeight = minHeight + 'px';
    if (parseInt(panel.style.height, 10) < minHeight) panel.style.height = minHeight + 'px';
}

function updatePanelLayout(panel) {
    panel.dataset.layoutMode = panelState.mode;
    const frame = getPanelFrame(panel);
    const leftColumn = panel._leftColumn;
    const topHeaderContainer = panel._topHeaderContainer;
    const liveDisplaySection = panel._liveDisplaySection;
    const buttonContainer = panel._buttonContainer;
    const mapFilterContainer = panel._mapFilterContainer;
    const searchContainer = panel._searchContainer;
    const lootContainer = panel._lootContainer;
    const creatureDropContainer = panel._creatureDropContainer;
    // Takes the place of the search box and both lists while the Advanced view is on
    const advancedContainer = panel._advancedContainer;
    const { advancedOpen } = HuntAnalyzerState.settings;

    // Always set fixed/flexible sizing regardless of layout
    if (leftColumn) {
        leftColumn.style.display = "flex";
        leftColumn.style.flexDirection = "column";
        leftColumn.style.width = "300px";
        leftColumn.style.minWidth = "260px";
        leftColumn.style.maxWidth = "340px";
        leftColumn.style.flex = "0 0 auto";
        leftColumn.style.height = panelState.mode === LAYOUT_MODES.HORIZONTAL ? "auto" : "";
    }
    if (topHeaderContainer) topHeaderContainer.style.flex = "0 0 auto";
    if (liveDisplaySection) {
        if (panelState.mode === LAYOUT_MODES.HORIZONTAL) {
            liveDisplaySection.style.flex = "1 1 auto";
            liveDisplaySection.style.height = "auto";
            liveDisplaySection.style.maxHeight = "none";
        } else {
            liveDisplaySection.style.flex = "0 0 auto";
            liveDisplaySection.style.height = "";
            liveDisplaySection.style.maxHeight = "";
        }
    }
    if (buttonContainer) {
        buttonContainer.style.flex = "0 0 auto";
        buttonContainer.style.flexDirection = 'row';
        // Reset minimized sizing overrides so width can follow parent layout.
        buttonContainer.style.width = '';
        buttonContainer.style.height = '';
        buttonContainer.style.flexShrink = '';
        buttonContainer.style.alignSelf = 'stretch';
    }
    // Set display and flex based on layout mode
    if (panelState.mode === LAYOUT_MODES.MINIMIZED) {
        // Hide containers when minimized
        if (mapFilterContainer) mapFilterContainer.style.display = 'none';
        if (searchContainer) searchContainer.style.display = 'none';
        if (lootContainer) lootContainer.style.display = 'none';
        if (creatureDropContainer) creatureDropContainer.style.display = 'none';
        if (advancedContainer) advancedContainer.style.display = 'none';
        if (buttonContainer) buttonContainer.style.display = 'none';
    } else {
        // Show containers when not minimized
        if (mapFilterContainer) {
            mapFilterContainer.style.display = 'flex';
        }
        if (searchContainer) searchContainer.style.display = advancedOpen ? 'none' : 'block';
        if (advancedContainer) advancedContainer.style.display = advancedOpen ? 'flex' : 'none';
        if (lootContainer) {
            lootContainer.style.display = advancedOpen ? 'none' : 'flex';
            lootContainer.style.flexDirection = 'column';
        }
        if (creatureDropContainer) {
            creatureDropContainer.style.display = advancedOpen ? 'none' : 'flex';
            creatureDropContainer.style.flexDirection = 'column';
        }
        if (buttonContainer) buttonContainer.style.display = 'flex';
        
        // Map filter takes minimal space; loot/creatures share the rest
        if (mapFilterContainer) mapFilterContainer.style.flex = "0 0 auto";
        if (searchContainer) searchContainer.style.flex = "0 0 auto";
        // Vertical: each section starts at its content height and the spare height is split equally, so
        // the panel has no empty strip at the bottom. Horizontal: side by side, equal widths.
        const flex = panelState.mode === LAYOUT_MODES.VERTICAL ? "1 1 auto" : "1 1 0";
        [lootContainer, creatureDropContainer].forEach((el) => {
            if (!el) return;
            el.style.flex = flex;
            el.style.maxHeight = "";
        });
        if (buttonContainer) {
            buttonContainer.style.width = panelState.mode === LAYOUT_MODES.VERTICAL ? 'auto' : '100%';
        }
    }

    // Use currentLayoutMode for layout (content lives in the inner frame)
    if (panelState.mode === LAYOUT_MODES.HORIZONTAL) {
        frame.style.flexDirection = 'row';
        if (leftColumn) leftColumn.style.order = '0';
        if (mapFilterContainer) mapFilterContainer.style.order = '';
        if (lootContainer) lootContainer.style.order = '1';
        if (creatureDropContainer) creatureDropContainer.style.order = '2';
        if (advancedContainer) advancedContainer.style.order = '3';
        // leftColumn (always created with the panel) holds header, live stats, buttons, map filter
        if (leftColumn) {
            if (leftColumn.children[0] !== topHeaderContainer) leftColumn.insertBefore(topHeaderContainer, leftColumn.firstChild);
            if (leftColumn.children[1] !== liveDisplaySection) leftColumn.insertBefore(liveDisplaySection, leftColumn.children[1] || null);
            if (leftColumn.children[2] !== buttonContainer) leftColumn.appendChild(buttonContainer);
            if (leftColumn.children[3] !== mapFilterContainer) leftColumn.appendChild(mapFilterContainer);
            if (searchContainer && leftColumn.children[4] !== searchContainer) leftColumn.appendChild(searchContainer);
        }
        // Ensure panel order: leftColumn, loot, creatures, advanced
        [leftColumn, lootContainer, creatureDropContainer, advancedContainer].forEach((el, idx) => {
            if (el && !frame.contains(el)) {
                frame.appendChild(el);
            } else if (el && frame.children[idx] !== el) {
                frame.insertBefore(el, frame.children[idx] || null);
            }
        });
    } else if (panelState.mode === LAYOUT_MODES.VERTICAL) {
        frame.style.flexDirection = 'column';
        if (leftColumn) leftColumn.style.order = '';
        if (mapFilterContainer) mapFilterContainer.style.order = '';
        if (lootContainer) lootContainer.style.order = '';
        if (creatureDropContainer) creatureDropContainer.style.order = '';
        if (advancedContainer) advancedContainer.style.order = '';
        // Remove leftColumn if present (vertical mode doesn't use it)
        if (leftColumn && frame.contains(leftColumn)) {
            while (leftColumn.firstChild) {
                frame.insertBefore(leftColumn.firstChild, leftColumn);
            }
            frame.removeChild(leftColumn);
        }
        // Ensure all containers are in the panel and in correct order
        const elements = [topHeaderContainer, liveDisplaySection, buttonContainer, mapFilterContainer, searchContainer, lootContainer, creatureDropContainer, advancedContainer];
        elements.forEach((el, idx) => {
            if (el && !frame.contains(el)) {
                frame.appendChild(el);
            } else if (el && frame.children[idx] !== el) {
                frame.insertBefore(el, frame.children[idx] || null);
            }
        });
    } else if (panelState.mode === LAYOUT_MODES.MINIMIZED) {
        frame.style.flexDirection = 'column';
        if (leftColumn) leftColumn.style.order = '';
        if (mapFilterContainer) mapFilterContainer.style.order = '';
        if (lootContainer) lootContainer.style.order = '';
        if (creatureDropContainer) creatureDropContainer.style.order = '';
        if (advancedContainer) advancedContainer.style.order = '';
        // Remove leftColumn if present
        if (leftColumn && frame.contains(leftColumn)) frame.removeChild(leftColumn);
        // Always remove all these elements from the frame, then append in correct order
        [topHeaderContainer, liveDisplaySection, buttonContainer, mapFilterContainer, searchContainer, lootContainer, creatureDropContainer, advancedContainer].forEach(el => {
            if (el && el.parentNode === frame) frame.removeChild(el);
        });
        [topHeaderContainer, liveDisplaySection].forEach(el => {
            if (el) frame.appendChild(el);
        });
        // Fit all to width/height auto
        if (topHeaderContainer) {
            topHeaderContainer.style.width = 'auto';
            topHeaderContainer.style.height = 'auto';
        }
        if (liveDisplaySection) {
            liveDisplaySection.style.width = 'auto';
            liveDisplaySection.style.flex = '1 1 auto';
            liveDisplaySection.style.height = 'auto';
            liveDisplaySection.style.maxHeight = 'none';
            liveDisplaySection.style.minHeight = '0';
            liveDisplaySection.style.overflow = 'hidden';
        }
        if (buttonContainer) {
            buttonContainer.style.width = '100%';
            buttonContainer.style.height = 'auto';
            buttonContainer.style.flex = '0 0 auto';
            buttonContainer.style.flexShrink = '0';
        }
    }
    fitVerticalMinHeight(panel);
}

// =======================
// 6. Event Handlers and Initialization
// =======================

function isHuntAnalyzerTrackingBlocked() {
    return huntAnalyzerPausedForAnalysis || isHuntAnalyzerAnalysisBlockingActive();
}

// Battle start: count it and start timing. Rewards are processed when serverResults arrive.
function handleNewGameEvent(event) {
    if (isHuntAnalyzerTrackingBlocked() || !document.getElementById(PANEL_ID) || isSandboxMode()) {
        return;
    }
    HuntAnalyzerState.session.count++;
    beginBattleTiming(event?.world);
    // The battle is fought on the board's current map and floor; switch the clocks now, not when
    // the result arrives, so this battle's time isn't filed under the previous map or floor.
    syncClockToBoard();

    if (HuntAnalyzerState.timeTracking.awaitingFirstBattle) {
        HuntAnalyzerState.timeTracking.awaitingFirstBattle = false;
        armTimeTrackingAtBattleStart();
    }

    // Defer display update to avoid interfering with animations
    scheduleTrackedTimeout(updatePanelDisplay, 0);

    // Start the internal clock on first battle; keep it running for subsequent battles
    try {
        if (!HuntAnalyzerState.timeTracking.clockIntervalId) {
            startInternalClock('newGame');
        }
        const mode = getCurrentMode();
        if (mode === 'manual') {
            HuntAnalyzerState.timeTracking.waitingForManualStart = false;
            resumeLiveSegment();
        } else if (mode === 'autoplay') {
            HuntAnalyzerState.timeTracking.waitingForManualStart = false;
        }
    } catch (_e) { /* ignore */ }
}

// Battle result: process each new seed once, deferred so it doesn't block the reward animation.
function handleBoardServerResults({ context }) {
    if (isHuntAnalyzerTrackingBlocked() || !document.getElementById(PANEL_ID)) {
        return;
    }
    const serverResults = context.serverResults;
    if (!serverResults || !serverResults.rewardScreen || typeof serverResults.seed === 'undefined') {
        return;
    }
    if (isSandboxMode() || serverResults.seed === HuntAnalyzerState.ui.lastSeed) {
        return;
    }
    HuntAnalyzerState.ui.lastSeed = serverResults.seed;

    scheduleTrackedTimeout(() => {
        processAutoplaySummary(serverResults);

        // Ensure clock keeps running after results
        try {
            if (huntAnalyzerTimerArmed()) {
                if (!HuntAnalyzerState.timeTracking.clockIntervalId) {
                    startInternalClock('serverResults');
                }
                if (getCurrentMode() === 'manual') {
                    HuntAnalyzerState.timeTracking.waitingForManualStart = false;
                    resumeLiveSegment();
                }
            }
        } catch (_e) { /* ignore */ }

        updatePanelDisplay();
    }, 0);
}

// Detects mode, floor and map switches to pause/bank the playtime clock.
function createModeMapTracker() {
    let lastSelectedRoomId = null;
    let lastKnownMode = null;
    return (state) => {
        if (isHuntAnalyzerTrackingBlocked()) {
            return;
        }
        const ctx = state?.context || {};
        const playerCtx = globalThis.state?.player?.getSnapshot?.()?.context || {};
        const roomId = resolveRoomIdFromContexts(ctx, playerCtx);
        const mode = ctx.mode || null;

        // Mode transition handling: snapshot current live time, then resume if the new mode should run
        if (mode !== lastKnownMode) {
            snapshotIntoTotals();

            if (huntAnalyzerTimerArmed()) {
                if (!HuntAnalyzerState.timeTracking.clockIntervalId) {
                    startInternalClock('modeChange');
                }
                if (mode === 'manual') {
                    HuntAnalyzerState.timeTracking.waitingForManualStart = false;
                    resumeLiveSegment();
                }
            }
            lastKnownMode = mode;
        }
        trackFloorChange(ctx.floor);
        if (!roomId) {
            const now = Date.now();
            if (now - mapDebugLastLogTime > 5000 && mapDebugLogCount < 10) {
                mapDebugLastLogTime = now;
                mapDebugLogCount++;
                console.debug('[Hunt Analyzer] Map debug: no roomId in context', {
                    keys: Object.keys(ctx || {}),
                    selectedMap: ctx.selectedMap,
                    area: ctx.area,
                    selectedRoom: ctx.selectedRoom,
                    mode
                });
            }
            return;
        }
        if (lastSelectedRoomId === null) {
            // First room seen since load. After a reload the clock may still hold the saved map;
            // if this is a different one, treat it as a map change.
            lastSelectedRoomId = roomId;
            const roomName = getRoomDisplayName(roomId);
            if (HuntAnalyzerState.timeTracking.currentMap && HuntAnalyzerState.timeTracking.currentMap !== roomName) {
                syncMapClockToRoom(roomName);
                HuntAnalyzerState.timeTracking.waitingForManualStart = true;
            }
            updateRoomTitleDisplay(roomId, roomName);
            return;
        }
        if (roomId !== lastSelectedRoomId) {
            // On map change: snapshot live time, update map context, wait for next newGame
            snapshotIntoTotals();
            lastSelectedRoomId = roomId;
            const roomName = getRoomDisplayName(roomId);
            trackMapChange(roomName);
            HuntAnalyzerState.timeTracking.waitingForManualStart = true;
            updateRoomTitleDisplay(roomId, roomName);
        }
    };
}

// Listen for game start and end events using the game's global API. All three are torn down in
// cleanupHuntAnalyzer(); board.on() returns an unsubscribe function, board.subscribe() an object.
function installGameEventListeners() {
    const board = globalThis.state?.board;
    if (!board || typeof board.on !== 'function') return;

    huntAnalyzerNewGameUnsubscribe = board.on('newGame', handleNewGameEvent);
    if (typeof board.subscribe === 'function') {
        boardSubscription = board.subscribe(handleBoardServerResults);
        try {
            modeMapSubscription = board.subscribe(createModeMapTracker());
        } catch (_e) { /* ignore */ }
    }
}

installGameEventListeners();

// Create button to open the sidebar panel.
function createHuntAnalyzerButton() {
    if (typeof api !== 'undefined' && api && api.ui && api.ui.addButton) {
        api.ui.addButton({
            id: BUTTON_ID,
            text: t('mods.huntAnalyzer.buttonText'),
            tooltip: t('mods.huntAnalyzer.buttonTooltip'),
            primary: false,
            onClick: toggleHuntAnalyzerPanel
        });
    }
}

// Create button immediately if API is ready
createHuntAnalyzerButton();

// Track real creature sell values from game.sellMonster responses.
installCreatureSellTrackingFetchHook();

// Initialize persistence - load settings and data when mod loads
async function initializeHuntAnalyzerPersistence() {
    if (typeof api !== 'undefined' && api) {
        loadHuntAnalyzerSettings();
        await completeHuntAnalyzerPersistenceLoad();
        autoReopenHuntAnalyzer();
    } else {
        console.debug('[Hunt Analyzer] API not ready, retrying persistence initialization...');
        scheduleTrackedTimeout(initializeHuntAnalyzerPersistence, 100);
    }
}

// Initialize persistence immediately
initializeHuntAnalyzerPersistence();

// Translation event handler
translationEventHandler = () => {
    // addButton gives the button this element id (data-mod-id holds the mod's id, not ours)
    const button = document.getElementById(BUTTON_ID);
    if (button) {
        button.textContent = t('mods.huntAnalyzer.buttonText');
        button.title = t('mods.huntAnalyzer.buttonTooltip');
    }
    
    // Update panel content if it exists
    const panel = document.getElementById(PANEL_ID);
    if (panel) {
        // Update room display
        const roomDisplay = document.getElementById('mod-room-id-display');
        if (roomDisplay) {
            updateCurrentRoomDisplay();
        }
        
        refreshPanelLiveStats();
        refreshPanelSectionTitles();
        
        // Update button text
        const clearButton = panel.querySelector('.button-container button:first-child');
        if (clearButton) {
            clearButton.textContent = getClearButtonLabel();
        }
        
        const copyLogButton = panel.querySelector('.button-container button:last-child');
        if (copyLogButton) {
            copyLogButton.textContent = t('common.copyLog');
        }

        const styleButton = panel.querySelector('#mod-style-button');
        if (styleButton) {
            updateStyleButtonState(styleButton, panelState.mode);
            styleButton.setAttribute('aria-label', t('mods.huntAnalyzer.switchLayoutStyle'));
        }

        const minimizeButton = panel.querySelector('#mod-minimize-button');
        if (minimizeButton) {
            updateMinimizeButtonState(minimizeButton, panelState.mode === LAYOUT_MODES.MINIMIZED);
            minimizeButton.setAttribute('aria-label', t('mods.huntAnalyzer.minimizeAnalyzer'));
        }

        const closeButton = panel.querySelector('.ha-header-controls button:last-child');
        if (closeButton) {
            closeButton.title = t('mods.huntAnalyzer.closeAnalyzer');
            closeButton.setAttribute('aria-label', t('mods.huntAnalyzer.closeAnalyzer'));
        }

        updateMapFilterDropdown();
    }
};

// Also listen for translation loading event to update button text and panel content
document.addEventListener('bestiary-translations-loaded', translationEventHandler);


function savePanelSettings(panel) {
    if (!panel) return;
    
    try {
        // Get current panel settings
        const rect = panel.getBoundingClientRect();
        rememberPanelSize(panel, panelState.mode);
        const settings = {
            width: panel.style.width || `${LAYOUT_DIMENSIONS[LAYOUT_MODES.VERTICAL].width}px`,
            height: panel.style.height || `${LAYOUT_DIMENSIONS[LAYOUT_MODES.VERTICAL].height}px`,
            top: rect.top + 'px',
            left: rect.left + 'px',
            layoutMode: (panelState && panelState.mode) || LAYOUT_MODES.VERTICAL,
            lastMode: panelState._lastMode,
            sizes: panelState._sizes
        };
        
        // Update config (for mod loader's config system)
        config.panelSettings = settings;
        
        // Save configuration using the mod loader's system
        api.service.updateScriptConfig(context.hash, config);
        
        // Also save to localStorage (like VIP List.js) so it persists across config exports/imports
        localStorage.setItem(HUNT_ANALYZER_PANEL_SETTINGS_KEY, JSON.stringify(settings));
    } catch (error) {
        console.error('[Hunt Analyzer] Error saving panel settings:', error);
    }
}

function loadPanelSettings() {
    try {
        // Try to load from localStorage first (like VIP List.js)
        const saved = localStorage.getItem(HUNT_ANALYZER_PANEL_SETTINGS_KEY);
        if (saved) {
            const settings = JSON.parse(saved);
            // Validate that settings have required properties
            if (settings && (settings.top || settings.left || settings.width || settings.height)) {
                // Also update config object for consistency
                config.panelSettings = settings;
                return settings;
            }
        }
    } catch (error) {
        console.error('[Hunt Analyzer] Error loading panel settings:', error);
    }
    
    // Fallback to config object (for backward compatibility)
    if (config.panelSettings && (config.panelSettings.top || config.panelSettings.left || config.panelSettings.width || config.panelSettings.height)) {
        return config.panelSettings;
    }
    
    // Return null if no valid settings found (will use defaults)
    return null;
}

function applyPanelSettings(panel, settings) {
    if (!panel || !settings) return;
    
    try {
        // Apply layout mode first if saved
        if (settings.layoutMode && panelState) {
            const savedMode = settings.layoutMode;
            // Validate mode is one of the valid options
            if (savedMode === LAYOUT_MODES.VERTICAL || 
                savedMode === LAYOUT_MODES.HORIZONTAL || 
                savedMode === LAYOUT_MODES.MINIMIZED) {
                panelState.mode = savedMode;
            }
        }
        // What minimize restores to after a reload
        if (panelState) {
            if (settings.lastMode === LAYOUT_MODES.VERTICAL || settings.lastMode === LAYOUT_MODES.HORIZONTAL) {
                panelState._lastMode = settings.lastMode;
            }
            for (const mode of [LAYOUT_MODES.VERTICAL, LAYOUT_MODES.HORIZONTAL]) {
                const size = settings.sizes && settings.sizes[mode];
                if (size && Number.isFinite(size.width) && Number.isFinite(size.height)) {
                    panelState._sizes[mode] = { width: size.width, height: size.height };
                }
            }
        }
        
        // Get current layout constraints based on mode
        const currentMode = (panelState && panelState.mode) || LAYOUT_MODES.VERTICAL;
        const layout = LAYOUT_DIMENSIONS[currentMode];
        
        // Apply width (clamp to valid range)
        if (settings.width) {
            const width = parseInt(settings.width);
            if (!isNaN(width)) {
                const clampedWidth = clamp(width, layout.minWidth, layout.maxWidth);
                panel.style.width = clampedWidth + 'px';
            } else {
                panel.style.width = settings.width; // Fallback to string value
            }
        }
        
        // Apply height (clamp to valid range)
        if (settings.height) {
            const height = parseInt(settings.height);
            if (!isNaN(height)) {
                const clampedHeight = clamp(height, layout.minHeight, layout.maxHeight);
                panel.style.height = clampedHeight + 'px';
            } else {
                panel.style.height = settings.height; // Fallback to string value
            }
        }
        
        // Always enforce constraints from current mode (never from persisted style values).
        applyLayoutConstraints(panel, currentMode);
        
        // Apply top position (ensure panel stays within viewport)
        if (settings.top) {
            const top = parseInt(settings.top);
            if (!isNaN(top)) {
                const maxTop = window.innerHeight - layout.minHeight;
                const clampedTop = clamp(top, 0, Math.max(0, maxTop));
                panel.style.top = clampedTop + 'px';
            } else {
                panel.style.top = settings.top; // Fallback to string value
            }
        }
        
        // Apply left position (ensure panel stays within viewport)
        if (settings.left) {
            const left = parseInt(settings.left);
            if (!isNaN(left)) {
                const maxLeft = window.innerWidth - layout.minWidth;
                const clampedLeft = clamp(left, 0, Math.max(0, maxLeft));
                panel.style.left = clampedLeft + 'px';
            } else {
                panel.style.left = settings.left; // Fallback to string value
            }
        }
        
        
        // Note: updatePanelLayout will be called after panel structure is built
        // This ensures all elements exist before layout is applied
        
    } catch (error) {
        console.error('[Hunt Analyzer] Error applying panel settings:', error);
    }
}

// Default config for first-time users: vertical mode, 300x700px. Otherwise, last saved config is used.
const defaultConfig = {
  panelSettings: {
    width: "300px",
    maxWidth: "500px",
    minWidth: "300px",
    height: "700px",
    maxHeight: "850px",
    minHeight: "500px",
    top: "50px",
    left: "10px",
    layoutMode: LAYOUT_MODES.VERTICAL
  }
};

// Initialize with saved config or defaults
const config = Object.assign({}, defaultConfig, context.config);

// Layout mode of the open panel; _lastMode is restored when leaving minimized.
const panelState = {
    mode: LAYOUT_MODES.VERTICAL,
    _lastMode: null,
    // Last size of each non-minimized mode, so switching modes or minimizing brings the size back
    _sizes: {}
};

// =======================
// 7. Cleanup System
// =======================

// Undoes everything the mod set up; the loader calls it on disable and before a reload.
// Idempotent, and each step is isolated so one failure can't skip the rest.
let huntAnalyzerCleanedUp = false;

async function cleanupHuntAnalyzer() {
    if (huntAnalyzerCleanedUp) return;
    huntAnalyzerCleanedUp = true;

    const step = (label, fn) => {
        try {
            fn();
        } catch (error) {
            console.warn(`[Hunt Analyzer] Cleanup step "${label}" failed:`, error);
        }
    };
    const unsubscribe = (sub) => {
        if (typeof api !== 'undefined' && typeof api?.util?.unsubscribe === 'function') {
            api.util.unsubscribe(sub);
        } else if (typeof sub === 'function') {
            sub();
        } else {
            sub?.unsubscribe?.();
        }
    };

    step('analysis coordination', () => teardownHuntAnalyzerAnalysisCoordination({ restore: false }));
    step('timers', () => {
        stopInternalClock();
        clearTrackedTimeouts();
        window.BAToast?.clearMod(t('mods.huntAnalyzer.buttonText'));
        clearTimeout(persistenceSaveDebounceTimeoutId);
        persistenceSaveDebounceTimeoutId = null;
        clearTimeout(huntAnalyzerPlantCollectBurstTimeoutId);
        huntAnalyzerPlantCollectBurstTimeoutId = null;
    });
    step('panel resources', teardownOpenPanelResources);
    step('game subscriptions', () => {
        unsubscribe(huntAnalyzerNewGameUnsubscribe);
        huntAnalyzerNewGameUnsubscribe = null;
        unsubscribe(boardSubscription);
        boardSubscription = null;
        unsubscribe(modeMapSubscription);
        modeMapSubscription = null;
    });
    step('page listeners', () => {
        document.removeEventListener('bestiary-translations-loaded', translationEventHandler);
        document.removeEventListener('visibilitychange', visibilityChangeHandler);
        window.removeEventListener('beforeunload', beforeUnloadHandler);
        window.removeEventListener('pagehide', pageHideHandler);
        translationEventHandler = visibilityChangeHandler = beforeUnloadHandler = pageHideHandler = null;
    });
    step('fetch hook', () => {
        // Only restore if nobody wrapped fetch after us; otherwise leave their wrapper in place
        if (huntAnalyzerFetchWrapper && window.fetch === huntAnalyzerFetchWrapper) {
            window.fetch = huntAnalyzerOriginalFetch;
        }
        huntAnalyzerFetchWrapper = null;
        huntAnalyzerOriginalFetch = null;
    });

    // Save before the in-memory data is dropped below
    HuntAnalyzerState.ui.isOpen = false;
    HuntAnalyzerState.ui.closedManually = true;
    if (HuntAnalyzerState.settings.persistData) {
        try {
            await flushHuntAnalyzerDataAsync();
            saveHuntAnalyzerState();
        } catch (flushErr) {
            console.warn('[Hunt Analyzer] cleanup save failed:', flushErr);
        }
    }
    clearTimeout(_saveScheduleTimeoutId);
    _saveScheduleTimeoutId = null;
    _saveQueued = false;

    step('DOM', () => {
        document.getElementById(PANEL_ID)?.remove();
        hideHuntTooltip();
        document.getElementById('hunt-analyzer-styles')?.remove();
        api?.ui?.removeButton?.(BUTTON_ID);
    });
    step('remote tab', () => {
        if (window.SuperModRemote) window.SuperModRemote.unregisterMod('huntAnalyzer');
    });
    step('window globals', () => {
        const providerAt = window.BestiaryPerfReportProviders?.indexOf(huntAnalyzerPerfReport) ?? -1;
        if (providerAt >= 0) window.BestiaryPerfReportProviders.splice(providerAt, 1);
        // Only delete what is still ours, so a newer instance's exports survive
        Object.entries(HUNT_ANALYZER_WINDOW_EXPORTS).forEach(([name, value]) => {
            if (window[name] === value) delete window[name];
        });
    });
    step('caches and state', () => {
        equipmentCache.clear();
        monsterCache.clear();
        itemInfoCache.clear();
        sessionMemo.clear();
        sessionMemoKey = null;
        settledScans.clear();
        settledScanSessions = null;
        filterScans.forEach((scan) => { scan.last = null; });
        huntAnalyzerPendingCreatureSellEvents.length = 0;
        huntAnalyzerPendingDisenchantDustEvents.length = 0;
        huntAnalyzerLastObservedPlantGold = null;
        HuntAnalyzerState.session.count = 0;
        HuntAnalyzerState.data.sessions = [];
        HuntAnalyzerState.data.aggregatedLoot.clear();
        HuntAnalyzerState.data.aggregatedCreatures.clear();
    });
}

// Save data before page unload
beforeUnloadHandler = () => {
    if (HuntAnalyzerState.settings.persistData) {
        flushHuntAnalyzerDataAsync().catch(() => {});
        saveHuntAnalyzerState();
    }
};
window.addEventListener('beforeunload', beforeUnloadHandler);

// Save when page is being hidden/unloaded, debounced to avoid duplicate writes
visibilityChangeHandler = () => {
    if (document.visibilityState === 'hidden') {
        debouncedPersistenceFlush();
    }
};
document.addEventListener('visibilitychange', visibilityChangeHandler);

pageHideHandler = () => {
    if (HuntAnalyzerState.settings.persistData) {
        flushHuntAnalyzerDataAsync().catch(() => {});
        saveHuntAnalyzerState();
    }
};
window.addEventListener('pagehide', pageHideHandler);

function getHuntAnalyzerPublicStats() {
    return {
        autoplayCount: HuntAnalyzerState.session.count,
        totalGoldQuantity: HuntAnalyzerState.totals.gold,
        totalCreatureDrops: HuntAnalyzerState.totals.creatures,
        totalEquipmentDrops: HuntAnalyzerState.totals.equipment,
        totalDustQuantity: HuntAnalyzerState.totals.dust,
        totalStaminaSpent: HuntAnalyzerState.totals.staminaSpent
    };
}

// Globals read by Mod Settings (state, backup/restore, visibility controls).
// cleanupHuntAnalyzer() deletes them again.
const HUNT_ANALYZER_WINDOW_EXPORTS = {
    HuntAnalyzerState,
    saveHuntAnalyzerData,
    HuntAnalyzerAPI: {
        saveData: flushHuntAnalyzerDataAsync,
        loadData: completeHuntAnalyzerPersistenceLoad,
        exportAll: exportHuntAnalyzerDataForBackup,
        importAll: importHuntAnalyzerDataFromBackup,
        clearPersistedStorage: async () => {
            try {
                localStorage.removeItem(HUNT_ANALYZER_STORAGE_KEY);
            } catch (_e) { /* ignore */ }
            await idbClearAllSessions();
        },
        getStats: getHuntAnalyzerPublicStats
    },
    applyHuntAnalyzerVisibility: applyVisibilitySettings,
    refreshHuntAnalyzerGrids: renderAllSessions
};
Object.assign(window, HUNT_ANALYZER_WINDOW_EXPORTS);
// Removed again in cleanupHuntAnalyzer()
(window.BestiaryPerfReportProviders = window.BestiaryPerfReportProviders || []).push(huntAnalyzerPerfReport);

// Short counts (1.2k, 505k, 1.3kk) in the same style as shortNum() on the phone page
const huntRemoteCount = (value) => formatScaledInt(Number(value) || 0, true, 'en-US');

// The page gets English and translates it to the phone's own language, whatever language the game is in here.
const REMOTE_LOOT_GROUPS = { 1: 'Runes', 2: 'Equipment', 3: 'Items', 4: 'Cards' };
const REMOTE_CREATURE_GROUPS = { 1: 'Shiny', 2: 'Sealed', 3: 'Normal' };
const REMOTE_LUCK_TEXTS = {
    runes: 'Runes', equipment: 'Equipment', sealed: 'Sealed', shiny: 'Shiny', cards: 'Cards',
    lootLuckNeedMore: 'Battles left: {battles}', lootLuckNoData: 'No data yet',
    lootLuckCursed: 'Cursed', lootLuckCursedInfo: 'Unluckiest 1 in 50',
    lootLuckVeryUnlucky: 'Very unlucky', lootLuckVeryUnluckyInfo: 'Unluckiest 1 in 10',
    lootLuckUnlucky: 'Unlucky', lootLuckUnluckyInfo: 'Unluckiest 1 in 4',
    lootLuckBitUnlucky: 'A bit unlucky', lootLuckAverage: 'Average', lootLuckBitLucky: 'A bit lucky',
    lootLuckLucky: 'Lucky', lootLuckLuckyInfo: 'Luckiest 1 in 4',
    lootLuckVeryLucky: 'Very lucky', lootLuckVeryLuckyInfo: 'Luckiest 1 in 10',
    lootLuckBlessed: 'Blessed', lootLuckBlessedInfo: 'Luckiest 1 in 50',
    lootLuckGenes: 'Genes: {actual} / {expected}', lootLuckTokens: 'Event tokens'
};
const huntRemoteLuckText = (key) => REMOTE_LUCK_TEXTS[key.split('.').pop()] || t(key);

// Tab for the phone page (window.SuperModRemote in client.js): the map/floor filter, then the totals, loot luck
// and loot tiles of the battles it matches, on one page. Only the filter can be edited.
function huntRemoteSchema() {
    const { map, floor } = huntRemoteGetScope();
    const details = getHuntDetails(map, floor);
    const breakdown = getHuntBreakdown(map, floor);
    const isUnfiltered = map === 'ALL' && floor === 'ALL';
    const battleMs = getBattleTimeTallyMs(details) || 0;
    // The Dragon Plant belongs to no map, so it counts only without a filter
    const dragonPlant = isUnfiltered ? getDragonPlantTooltipDetails() : null; // null too when its setting is off
    const dragonPlantGold = dragonPlant ? dragonPlant.totalBonusGold : 0;
    const gold = details.gold + dragonPlantGold;
    // Same sums as the panel and the copied summary: 1 stamina regenerates per minute of battle time
    const staminaBack = details.staminaRecovered + Math.floor(battleMs / 60000);
    const n = huntRemoteCount;
    // Same minimum battle time as the tables and the Advanced view
    const formatRate = (rate) => (rate == null ? '-' : n(rate) + '/h');
    const perHour = (value) => formatRate(getBreakdownRate(details, value));
    const hasRates = battleMs >= MIN_BREAKDOWN_RATE_MS;
    const { wins, losses } = details;
    const winRate = wins + losses > 0 ? getWinRatePercent(wins, losses) + '%' : '-';
    const line = (label, value) => ({ type: 'stat', label: label + ': ' + value });
    const totalLine = (label, value) => line(label, n(value) + ' (' + perHour(value) + ')');
    const sourceLine = (label, value) => (value > 0 ? [line(label, n(value))] : []);
    const idleLine = (label, value) => (hasRates && details.idleMs > 0
        ? [line(label, formatRate(getBreakdownRateWithIdle(details, value)))]
        : []);
    return [
        ...huntRemoteFilterFields(),
        { type: 'heading', label: 'Totals' },
        // The first stat row (battles) is the Home tab's summary.
        totalLine('Battles', details.battles),
        line('Wins / losses', n(wins) + ' / ' + n(losses) + ' (' + winRate + ')'),
        line('Battle time', battleMs > 0 ? formatTime(battleMs) : '-'),
        line('Idle time', battleMs > 0 ? formatTime(details.idleMs) : '-'),
        totalLine('Gold', gold),
        ...sourceLine('Gold from loot', details.lootGold),
        ...sourceLine('Gold from creatures', details.creatureGold),
        ...sourceLine('Gold from Dragon Plant', dragonPlantGold),
        ...idleLine('Gold with idle time', gold),
        totalLine('Experience', details.experience),
        ...idleLine('Experience with idle time', details.experience),
        totalLine('Creatures', details.creatures),
        totalLine('Equipment', details.equipment),
        totalLine('Runes', details.runes),
        totalLine('Dust', details.dust),
        ...sourceLine('Dust from loot', details.lootDust),
        ...sourceLine('Dust from disenchants', details.disenchantDust),
        ...sourceLine('Dust from squeezes', details.squeezeDust),
        line('Shiny / sealed', n(details.shiny) + ' / ' + n(details.sealed)),
        line('Stamina spent / recovered', n(details.stamina) + ' / ' + n(details.staminaRecovered)),
        ...(hasRates ? [line('Stamina per hour', perHour(details.stamina) + ' (net ' + perHour(staminaBack - details.stamina) + ')')] : []),
        ...(details.stamina > 0 ? [
            line('Stamina recovery', Math.round(staminaBack / details.stamina * 100) + '%'),
            line('Gold per stamina', (gold / details.stamina).toFixed(2)),
            line('Battles per stamina', (details.battles / details.stamina).toFixed(3))
        ] : []),
        ...(dragonPlant ? [line('Dragon Plant collects', n(dragonPlant.collectCount))] : []),
        ...huntRemoteBreakdown('By map', 'Map', breakdown.map, (name) => (name === 'UNKNOWN' ? 'Unknown map' : name)),
        ...huntRemoteBreakdown('By floor', 'Floor', breakdown.floor, (floor) => (floor === 'UNKNOWN' ? 'Unknown' : formatFloorPercent(floor))),
        ...huntRemoteLootSchema(map, floor)
    ];
}

// Side-by-side numbers of the maps or floors in the report; nothing when there is only one.
function huntRemoteBreakdown(label, nameTitle, parts, nameOf) {
    if (parts.length < 2) return [];
    const rows = parts.map(([key, part]) => {
        const perHour = (value) => {
            const rate = getBreakdownRate(part, value);
            return rate == null ? '-' : huntRemoteCount(rate);
        };
        return [nameOf(key), huntRemoteCount(part.battles), perHour(part.gold), perHour(part.experience), huntRemoteCount(part.dust)];
    });
    return [{ type: 'table', label, columns: [nameTitle, 'Battles', 'Gold/h', 'Exp/h', 'Dust'], rows }];
}

// One consolidated loot report over every battle that matches the phone's own map/floor filter (it does not move
// the PC panel's filters). Loot and creatures travel as 'slots' fields: the panel's tiles (one per item or creature,
// parts = its tiers) as data, drawn by the page. Capped so the state the PC publishes stays small.
// The phone page splits a stat row at its first ": " into a left label and a right value.
const REMOTE_FILTER_KEY = 'huntAnalyzerRemoteFilter';
const REMOTE_MAX_LOOT_SLOTS = 100;
const REMOTE_MAX_CREATURE_SLOTS = 150;

function huntRemoteGetFilter() {
    try {
        const saved = JSON.parse(localStorage.getItem(REMOTE_FILTER_KEY) || '{}');
        return { map: typeof saved.map === 'string' ? saved.map : 'ALL', floor: typeof saved.floor === 'string' ? saved.floor : 'ALL' };
    } catch (_) {
        return { map: 'ALL', floor: 'ALL' };
    }
}

// The phone's filter with the floor as the battles store it (its select sends text)
function huntRemoteGetScope() {
    const { map, floor } = huntRemoteGetFilter();
    return { map, floor: floor === 'ALL' || floor === 'UNKNOWN' ? floor : Number(floor) };
}

// Maps (most battles first) and floors the stored battles cover, for the phone's two selects
function huntRemoteFilterChoices() {
    return memoizeForSessions('remoteChoices', (sessions) => {
        const maps = new Map();
        const floors = new Set();
        let unknownFloor = false;
        for (const session of sessions) {
            if (session.roomName) maps.set(session.roomName, (maps.get(session.roomName) || 0) + 1);
            if (Number.isInteger(session.floor)) floors.add(session.floor); else unknownFloor = true;
        }
        return {
            maps: Array.from(maps.keys()).sort((x, y) => maps.get(y) - maps.get(x)),
            floors: [...Array.from(floors).sort((x, y) => x - y).map(String), ...(unknownFloor ? ['UNKNOWN'] : [])]
        };
    });
}

// Pixel size of one frame of an item sprite, from the game's own CSS (most are 32x32, some 64); null = 32x32.
const remoteSpriteSizes = new Map();
function huntRemoteSpriteSize(spriteId) {
    if (!remoteSpriteSizes.has(spriteId)) {
        const probe = document.createElement('div');
        probe.className = `sprite item id-${spriteId}`;
        probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;';
        document.body.appendChild(probe);
        const css = getComputedStyle(probe);
        const size = ['--width', '--height'].map((name) => parseInt(css.getPropertyValue(name), 10) || 32);
        probe.remove();
        remoteSpriteSizes.set(spriteId, size.some((px) => px !== 32) ? size : null);
    }
    return remoteSpriteSizes.get(spriteId);
}

// The page only loads paths on the game's own site; '' shows its placeholder.
const huntRemoteImagePath = (src) => String(src || '').replace(/^https:\/\/bestiaryarena\.com/, '');

// Where the page gets a loot tile's picture: { id, size? } item sprite, { card, id } Codex art, or { src } game path.
function huntRemoteLootArt(item) {
    let spriteId = item.spriteId;
    if (item.isEquipment) {
        try {
            const sprite = globalThis.state?.utils?.getEquipment?.(item.gameId || item.spriteId)?.metadata?.spriteId;
            if (typeof sprite === 'number') spriteId = sprite;
        } catch (_) { /* unknown equipment: keep the stored sprite */ }
    }
    if (isNumericHuntSpriteId(spriteId)) {
        const size = huntRemoteSpriteSize(Number(spriteId));
        return { id: Number(spriteId), ...(size ? { size } : {}) };
    }
    const card = item.isCard && /^(mount|outfit)-card-(\d+)$/.exec(String(spriteId));
    if (card) return { card: card[1], id: Number(card[2]) };
    return { src: huntRemoteImagePath(item.src || item.spriteSrc) };
}

// Tiles -> 'slots' fields, one per group (Equipment, Cards, ... / Shiny, Sealed, Normal), in the given order.
function huntRemoteSlotFields(entries, max, groupOf, labels, toSlot) {
    const fields = new Map();
    entries.slice(0, max).forEach((entry) => {
        const { id } = groupOf(entry);
        if (!fields.has(id)) fields.set(id, { type: 'slots', label: labels[id], items: [] });
        fields.get(id).items.push(toSlot(entry));
    });
    const out = Array.from(fields.values());
    if (entries.length > max) out.push({ type: 'stat', label: `Not shown: ${entries.length - max} more` });
    return out;
}

function huntRemoteLootSlots({ loot: lootByKey, creatures: creaturesByKey, rates }) {
    const showRates = HuntAnalyzerState.settings.showDropRates !== false;
    const rateOf = (battles) => (showRates && battles && rates.battles ? formatDropRatePercent(battles / rates.battles, 'en-US') : '');
    // A tile's rate in the panel's colours, red (rare) to green
    const tileRate = (battles) => (rateOf(battles) ? { rate: rateOf(battles), rateColor: getDropRateColor(battles / rates.battles) } : {});
    // A tile with one tier only names it: its count and rate are the tile's own.
    const tiersOf = (entry, nameOf, rarityOf, battlesOf) => (entry.parts
        ? { parts: entry.parts.map((part) => ({ name: nameOf(part), count: part.count || 1, rarity: rarityOf(part), rate: rateOf(battlesOf(part)) })) }
        : { tier: nameOf(entry) });
    const lootTierName = (item) => (item.rarity > 0
        ? `${getLootRarityText(item) || `Rarity ${item.rarity}`}${item.isEquipment && item.stat ? ` (${String(item.stat).toUpperCase()})` : ''}`
        : '');
    const loot = sortLootTiles(consolidateLootEntries(Array.from(lootByKey.values())));
    const creatures = sortCreatureTiles(consolidateCreatureEntries(Array.from(creaturesByKey.values())));
    const lootFields = huntRemoteSlotFields(loot, REMOTE_MAX_LOOT_SLOTS, getLootGroup, REMOTE_LOOT_GROUPS, (item) => ({
        name: item.originalName,
        count: item.count || 1,
        rarity: item.rarity || 0,
        ...tileRate(rates.lootGroupBattlesByKey.get(buildLootGroupKey(item))),
        art: huntRemoteLootArt(item),
        ...(isFoilCard(item) ? { foil: true } : {}),
        ...(item.isEquipment && item.stat ? { stat: STAT_ICON_SRC_BY_TYPE[String(item.stat).toLowerCase()] || STAT_ICON_SRC_BY_TYPE.ad } : {}),
        ...tiersOf(item, lootTierName, (part) => part.rarity || 0, (part) => rates.lootBattlesByKey.get(buildLootAggregateKey(part)))
    }));
    const creatureFields = huntRemoteSlotFields(creatures, REMOTE_MAX_CREATURE_SLOTS, getCreatureGroup, REMOTE_CREATURE_GROUPS, (creature) => ({
        name: creature.originalName,
        count: creature.count || 1,
        rarity: creature.tierLevel || 1,
        ...tileRate(rates.creatureGroupBattlesByKey.get(buildCreatureGroupKey(creature))),
        art: { src: huntRemoteImagePath(getCreaturePortraitSrc(creature)) },
        ...(creature.isShiny ? { shiny: true } : {}),
        ...(creature.isSealed ? { sealed: true } : {}),
        ...tiersOf(creature, (part) => part.tierName, (part) => part.tierLevel || 1, (part) => rates.creatureBattlesByKey.get(buildCreatureAggregateKey(part)))
    }));
    return { lootFields, creatureFields };
}

function huntRemoteFilterFields() {
    const choices = huntRemoteFilterChoices();
    return [
        { key: 'map', type: 'select', label: 'Map', options: ['ALL', ...choices.maps], optionLabels: ['All maps', ...choices.maps] },
        { key: 'floor', type: 'select', label: 'Floor', options: ['ALL', ...choices.floors],
            optionLabels: ['All floors', ...choices.floors.map((f) => (f === 'UNKNOWN' ? 'Unknown' : formatFloorPercent(Number(f))))] }
    ];
}

function huntRemoteLootSchema(map, floor) {
    const { lootFields, creatureFields } = memoizeForSessions(
        `remoteSlots\u0000${map}\u0000${floor}\u0000${getGridSortMode()}\u0000${HuntAnalyzerState.settings.showDropRates}`,
        () => huntRemoteLootSlots(remoteDrops.read(map, floor))
    );
    const luck = remoteLootLuck.read(map, floor);
    const luckTexts = describeLootLuck(luck, huntRemoteCount, huntRemoteLuckText, 'en-US');
    const heading = (label) => ({ type: 'heading', label });
    const out = [];
    if (luckTexts.hasData) {
        const { level, levelText, levelInfo } = luckTexts;
        // Without a level (too few battles) the page dims the bar and hides the needle
        out.push(heading('Loot luck'), { type: 'gauge', label: 'Luck', text: levelText,
            ...(level ? { value: Math.round(luck.percentile * 100), color: level.color } : {}) },
            ...(levelInfo ? [{ type: 'note', label: levelInfo }] : []),
            ...(luckTexts.parts.length ? [{ type: 'note', label: 'dropped / expected' }] : []),
            ...luckTexts.parts.map(({ text, color }) => ({ type: 'stat', label: text, color })));
    }
    if (lootFields.length) out.push(heading('Loot'), ...lootFields);
    if (creatureFields.length) out.push(heading('Creatures'), ...creatureFields);
    return out;
}

function huntRemoteApply(config) {
    const choices = huntRemoteFilterChoices();
    const current = huntRemoteGetFilter();
    const next = { map: config?.map ?? current.map, floor: config?.floor ?? current.floor };
    if (next.map !== 'ALL' && !choices.maps.includes(next.map)) return { ok: false, msg: 'Unknown map' };
    if (next.floor !== 'ALL' && !choices.floors.includes(next.floor)) return { ok: false, msg: 'Unknown floor' };
    localStorage.setItem(REMOTE_FILTER_KEY, JSON.stringify(next));
    return { ok: true, msg: 'Loot report filter applied' };
}

window.SuperModRemote?.registerMod('huntAnalyzer', {
    title: 'Hunt Analyzer',
    // The revision covers gold and dust that sells, squeezes and disenchants add to a battle after its result
    signature: () => JSON.stringify([HuntAnalyzerState.totals, HuntAnalyzerState.session.count, huntAnalyzerSessionDataRevision,
        HuntAnalyzerState.settings.includeCreatureSellValue, HuntAnalyzerState.settings.includeDisenchantedEquipments,
        HuntAnalyzerState.settings.includeDragonPlantCollect, HuntAnalyzerState.settings.showDropRates, localStorage.getItem(REMOTE_FILTER_KEY), getGridSortMode()]),
    getConfig: huntRemoteGetFilter,
    getSchema: huntRemoteSchema,
    apply: huntRemoteApply
});

exports = {
    cleanup: cleanupHuntAnalyzer,
    getStats: getHuntAnalyzerPublicStats
};

setupHuntAnalyzerAnalysisCoordination();
console.log('[Hunt Analyzer] Mod initialization complete');
