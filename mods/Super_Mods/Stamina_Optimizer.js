// Stamina Optimizer Mod for Bestiary Arena

// Prevent multiple executions of the entire mod
// Shared with the other automation mods (content/ba-shared.js)
const {
  getStaminaFromGameState,
  getRegionsWithRoomsInOrder,
  getRealRegionName,
  createStyledInput,
  isDocumentHidden
} = window.BAAutomation;

if (window.__staminaOptimizerLoaded) {
    console.log('[Stamina Optimizer] Mod already loaded, skipping execution');
    if (typeof exports !== 'undefined') {
        exports = {
            name: 'Stamina Optimizer',
            description: 'Automatically manages stamina levels by starting/stopping gameplay',
            version: '1.0',
            enabled: true
        };
    }
    (function() { return; })();
}

window.__staminaOptimizerLoaded = true;

// ============================================================================
// 1. CONSTANTS
// ============================================================================

const MOD_ID = 'stamina-optimizer';
const BUTTON_ID = `${MOD_ID}-button`;
const CONFIG_PANEL_ID = `${MOD_ID}-config-panel`;

const DEFAULT_MAX_STAMINA = 350;
const DEFAULT_MIN_STAMINA = 100;
const DEFAULT_ACTION = 'boosted-maps';
const DEFAULT_MAP_ID = '';
const DEFAULT_SETUP_LABEL = '';
const DEFAULT_FLOOR = 0;

const AUTOMATION_ENABLED = true;
const AUTOMATION_DISABLED = false;

// Translation helper using shared API
const t = (key) => {
    if (typeof api !== 'undefined' && api.i18n && api.i18n.t) {
        return api.i18n.t(key);
    }
    return key;
};

const STAMINA_REGEN_MS = 60000;
const STAMINA_READY_TIMER_MAX_MS = 5 * 60 * 1000;
const STAMINA_SAFETY_POLL_MS = STAMINA_REGEN_MS;
const BESTIARY_REFILL_COOLDOWN = 10000;
const STATE_FLAG_CLEAR_DELAY = 500;
const AUTOPLAY_STOP_CHECK_DELAY = 3000;
const BOOSTED_MAPS_TRIGGER_WINDOW = 5000;
const NAVIGATION_DELAY = 500;
const AUTO_SETUP_DELAY = 800;
const PAUSE_BUTTON_CLICK_DELAY = 100;
const PAUSE_BUTTON_UPDATE_DELAY = 300;
// Fixed start delay — same contract as other farming mods (3s, not user-configurable)
const DEFAULT_START_DELAY = 3;
const ACTION_START_DELAY = DEFAULT_START_DELAY * 1000;
const ROOM_NAV_POLL_MS = 100;
const ROOM_NAV_TIMEOUT_MS = 8000;
const ROOM_NAV_TIMEOUT_HIDDEN_MS = 20000;
const DOM_ACTION_RETRY_DELAY_MS = 500;
const DOM_ACTION_RETRY_DELAY_HIDDEN_MS = 1000;
const DOM_ACTION_MAX_ATTEMPTS = 5;
const DOM_ACTION_MAX_ATTEMPTS_HIDDEN = 40;


// ============================================================================
// 2. STATE MANAGEMENT
// ============================================================================

// window.AutoplayManager is created by content/mod-coordination.mjs, which is injected
// as a core page script before any Local Mod (including this one) runs — see
// docs/mod_development_guide.md "Loader Internals → Loading Order". This used to have its own fallback
// `new ControlManager(...)` here (a second, duplicate definition of the same class in
// content/mod-coordination.mjs) in case that hadn't happened yet; that fallback was never
// actually exercised, since the load order guarantees window.AutoplayManager already
// exists by this point. Fail loudly instead if that invariant is ever violated, rather
// than silently constructing a second implementation of the same manager.
if (!window.AutoplayManager) {
    console.error('[Stamina Optimizer] window.AutoplayManager is missing - content/mod-coordination.mjs should have created it before any mod runs. Autoplay coordination will not work.');
}

let isAutomationEnabled = AUTOMATION_DISABLED;
let isCurrentlyActive = false;
let wasInitiatedByMod = false;
let isStartingAutoplay = false;
let isStoppingAutoplay = false;
let lastBestiaryRefillTime = 0;
let staminaCheckInterval = null;
let staminaReadyTimer = null;
let staminaPlayerUnsub = null;
let lastMonitoredStamina = null;
let boardStateUnsubscribe = null;
let autoplayStopCheckTimeout = null;
let stateFlagTimeouts = [];
let otherTimeouts = [];
let isBootReady = false; // Set once via the shared ModCoordination.onReady() boot-grace signal
let staminaModsLoadedUnsubscribe = null;
let staminaBootReadyUnsubscribe = null;
let hasLoggedAutoplayDetection = false;
let lastMissingBoostedStateLog = 0;
let lastMissingFunctionLog = 0;
let functionRetryAttempts = 0;
const MAX_FUNCTION_RETRY_ATTEMPTS = 3;
const FUNCTION_RETRY_DELAY = 2000; // 2 seconds
let isActionPending = false;
let isLifecycleActive = true;

// Schedule a timeout tracked for cleanup; no-op after cleanupStaminaOptimizer()
function scheduleTrackedTimeout(callback, ms) {
    const timeout = setTimeout(() => {
        const index = otherTimeouts.indexOf(timeout);
        if (index > -1) otherTimeouts.splice(index, 1);
        if (!isLifecycleActive) return;
        callback();
    }, ms);
    otherTimeouts.push(timeout);
    return timeout;
}

// ============================================================================
// 3. STAMINA MONITORING FUNCTIONS
// ============================================================================

// Calculate current stamina using game state API when possible - Returns: Current stamina amount (number)
function getCurrentStamina() {
    try {
        const fromApi = getStaminaFromGameState();
        if (fromApi !== null) {
            return fromApi;
        }

        const elStamina = document.querySelector('[title="Stamina"]');
        if (!elStamina) {
            return 0;
        }
        
        const staminaElement = elStamina.querySelector('span span');
        if (!staminaElement) {
            return 0;
        }
        
        const stamina = Number(staminaElement.textContent);
        return Number.isFinite(stamina) ? stamina : 0;
    } catch (error) {
        console.error('[Stamina Optimizer] Error reading stamina:', error);
        return 0;
    }
}

/**
 * Estimate ms until natural regen reaches `needed` using staminaWillBeFullAt.
 */
function estimateMsUntilStamina(needed) {
    const target = Number(needed);
    if (!Number.isFinite(target) || target <= 0) return 0;

    const current = getCurrentStamina();
    if (current >= target) return 0;

    try {
        const playerContext = globalThis.state?.player?.getSnapshot?.()?.context;
        const willBeFullAt = playerContext?.staminaWillBeFullAt;
        const regenMax = Number(playerContext?.maxStamina ?? playerContext?.staminaMax);
        if (willBeFullAt != null && Number.isFinite(regenMax) && regenMax > 0) {
            if (target > regenMax) {
                const timeUntilFull = willBeFullAt - Date.now();
                const missing = Math.ceil(timeUntilFull / STAMINA_REGEN_MS);
                if (missing <= 0) return STAMINA_REGEN_MS;
                return Math.max(250, timeUntilFull - (missing - 1) * STAMINA_REGEN_MS);
            }
            const readyAt = willBeFullAt - (regenMax - target) * STAMINA_REGEN_MS;
            return Math.max(0, readyAt - Date.now());
        }
    } catch (_) {
        // fall through
    }

    return Math.max(0, target - current) * STAMINA_REGEN_MS;
}

async function waitForRoomSelection(roomId) {
    if (roomId == null || roomId === '') {
        return false;
    }
    if (String(getCurrentMapId()) === String(roomId)) {
        return true;
    }

    const timeoutMs = isDocumentHidden() ? ROOM_NAV_TIMEOUT_HIDDEN_MS : ROOM_NAV_TIMEOUT_MS;
    const pollMs = isDocumentHidden() ? Math.max(ROOM_NAV_POLL_MS, 250) : ROOM_NAV_POLL_MS;
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
        await sleep(pollMs);
        if (String(getCurrentMapId()) === String(roomId)) {
            return true;
        }
    }

    const matched = String(getCurrentMapId()) === String(roomId);
    if (!matched) {
        console.log(
            `[Stamina Optimizer] Room selection timeout (hidden=${isDocumentHidden()}): wanted ${roomId}, got ${getCurrentMapId()}`
        );
    }
    return matched;
}

async function findButtonWithRetries(findFn, label = 'button') {
    const hidden = isDocumentHidden();
    const maxAttempts = hidden ? DOM_ACTION_MAX_ATTEMPTS_HIDDEN : DOM_ACTION_MAX_ATTEMPTS;
    const delayMs = hidden ? DOM_ACTION_RETRY_DELAY_HIDDEN_MS : DOM_ACTION_RETRY_DELAY_MS;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const button = typeof findFn === 'function' ? findFn() : null;
        if (button) {
            if (attempt > 1) {
                console.log(`[Stamina Optimizer] Found ${label} on attempt ${attempt}/${maxAttempts}`);
            }
            return button;
        }
        if (attempt < maxAttempts) {
            await sleep(delayMs);
        }
    }

    console.log(`[Stamina Optimizer] ${label} not found after ${maxAttempts} attempts (hidden=${hidden})`);
    return null;
}

// Check if Bestiary Automator recently refilled stamina - Returns: True if refilled recently (boolean)
function wasBestiaryRefillRecent() {
    const now = Date.now();
    const timeSinceRefill = now - lastBestiaryRefillTime;
    return timeSinceRefill < BESTIARY_REFILL_COOLDOWN;
}

// Monitor Bestiary Automator for stamina refills via player state (jump > 1 = potion, not natural regen)
function setupBestiaryRefillMonitoring() {
    // Folded into startStaminaMonitoring player.subscribe — kept as no-op for call-site compatibility.
}

function notePossibleBestiaryRefill(previousStamina, currentStamina) {
    try {
        const automator = findBestiaryAutomator();
        if (!automator?.config?.autoRefillStamina) return;
        const staminaIncrease = currentStamina - previousStamina;
        if (staminaIncrease > 1) {
            console.log('[Stamina Optimizer] Detected Bestiary Automator stamina refill');
            lastBestiaryRefillTime = Date.now();
        }
    } catch (error) {
        console.error('[Stamina Optimizer] Error monitoring Bestiary refill:', error);
    }
}

// Find Bestiary Automator instance - Returns: Instance or null (Object|null)
function findBestiaryAutomator() {
    try {
        if (window.bestiaryAutomator?.updateConfig) {
            return window.bestiaryAutomator;
        }
        if (typeof context !== 'undefined' && context.exports?.updateConfig) {
            return context.exports;
        }
        if (window.modLoader?.getModContext) {
            const automatorContext = window.modLoader.getModContext('bestiary-automator');
            if (automatorContext?.exports?.updateConfig) {
                return automatorContext.exports;
            }
        }
        return null;
    } catch (error) {
        console.error('[Stamina Optimizer] Error finding Bestiary Automator:', error);
        return null;
    }
}

// ============================================================================
// 4. MAP, SETUP AND FLOOR MANAGEMENT
// ============================================================================

// Exclude raid and dynamic event maps from stamina farming options (maps-database)
function isExcludedMap(roomId) {
    if (!roomId) return true;
    try {
        const mapsDb = globalThis.mapsDatabase;
        if (!mapsDb) {
            const room = (globalThis.state?.utils?.ROOMS || []).find((r) => r?.id === roomId);
            return room?.raid === true;
        }
        if (typeof mapsDb.isMapRaidComprehensive === 'function') {
            return mapsDb.isMapRaidComprehensive(roomId);
        }
        if (typeof mapsDb.isRaid === 'function' && mapsDb.isRaid(roomId)) {
            return true;
        }
        if (typeof mapsDb.isDynamicEventMap === 'function' && mapsDb.isDynamicEventMap(roomId)) {
            return true;
        }
        const room = typeof mapsDb.getMapById === 'function'
            ? mapsDb.getMapById(roomId)
            : (globalThis.state?.utils?.ROOMS || []).find((r) => r?.id === roomId);
        return room?.raid === true;
    } catch (_) {
        return false;
    }
}

// Build room-id → index map from maps-database / state.utils.ROOMS order
function getMapsRoomOrderIndex() {
    const mapsDb = globalThis.mapsDatabase;
    if (typeof mapsDb?.buildMapOrderIndex === 'function') {
        try {
            return mapsDb.buildMapOrderIndex();
        } catch (_) { /* fall through */ }
    }
    const rooms = mapsDb?.getAllMaps?.()
        || globalThis.state?.utils?.ROOMS
        || [];
    const orderMap = new Map();
    if (!Array.isArray(rooms)) return orderMap;
    rooms.forEach((room, index) => {
        if (room?.id) orderMap.set(room.id, index);
    });
    return orderMap;
}

// Sort maps by maps-database order (fallback to name for unknown ids)
function sortMapsByDatabaseOrder(maps) {
    const mapsDb = globalThis.mapsDatabase;
    if (typeof mapsDb?.compareMapsByGameOrder === 'function') {
        return [...maps].sort((a, b) => {
            const cmp = mapsDb.compareMapsByGameOrder(a.id, b.id);
            return cmp !== 0 ? cmp : a.name.localeCompare(b.name);
        });
    }
    const orderMap = getMapsRoomOrderIndex();
    return [...maps].sort((a, b) => {
        const orderA = orderMap.has(a.id) ? orderMap.get(a.id) : Number.MAX_SAFE_INTEGER;
        const orderB = orderMap.has(b.id) ? orderMap.get(b.id) : Number.MAX_SAFE_INTEGER;
        if (orderA !== orderB) return orderA - orderB;
        return a.name.localeCompare(b.name);
    });
}

// All maps in maps-database order (used when region data is unavailable)
function getAllMapsInDatabaseOrder(roomNames) {
    const mapsDb = globalThis.mapsDatabase;
    const rooms = (typeof mapsDb?.getNonRaidMaps === 'function' ? mapsDb.getNonRaidMaps() : null)
        || mapsDb?.getAllMaps?.()
        || globalThis.state?.utils?.ROOMS
        || [];
    if (Array.isArray(rooms) && rooms.length > 0) {
        return rooms
            .filter(room => room?.id && roomNames[room.id] && !isExcludedMap(room.id))
            .map(room => ({ id: room.id, name: roomNames[room.id] }));
    }
    return sortMapsByDatabaseOrder(
        Object.entries(roomNames)
            .filter(([id]) => !isExcludedMap(id))
            .map(([id, name]) => ({ id, name }))
    );
}

// Organize maps by region for better UI (region + room order from game data)
function organizeMapsByRegion() {
    try {
        const roomNames = globalThis.state?.utils?.ROOM_NAME || {};
        const mapsDb = globalThis.mapsDatabase;
        const regions = getRegionsWithRoomsInOrder();
        
        if (!regions || regions.length === 0) {
            return { 'All Maps': getAllMapsInDatabaseOrder(roomNames) };
        }
        
        const organizedMaps = {};
        
        // Organize maps by region (preserve region.rooms order)
        regions.forEach(region => {
            if (!region.rooms || !Array.isArray(region.rooms)) return;
            
            const regionMaps = [];
            
            region.rooms.forEach(room => {
                const roomCode = room.id;
                if (roomNames[roomCode] && !isExcludedMap(roomCode)) {
                    regionMaps.push({
                        id: roomCode,
                        name: roomNames[roomCode]
                    });
                }
            });
            
            if (regionMaps.length > 0) {
                const regionName = getRealRegionName(region);
                organizedMaps[regionName] = regionMaps;
            }
        });
        
        // Add any remaining maps not in a region (maps-database order)
        const processedRoomCodes = new Set();
        Object.values(organizedMaps).forEach(regionMaps => {
            regionMaps.forEach(map => processedRoomCodes.add(map.id));
        });
        
        const remainingMaps = sortMapsByDatabaseOrder(
            Object.entries(roomNames)
                .filter(([id]) => !processedRoomCodes.has(id) && !isExcludedMap(id))
                .map(([id, name]) => ({ id, name }))
        );
        
        if (remainingMaps.length > 0) {
            organizedMaps['Other Maps'] = remainingMaps;
        }
        
        return organizedMaps;
    } catch (error) {
        console.error('[Stamina Optimizer] Error organizing maps by region:', error);
        return { 'All Maps': getAllMapsInDatabaseOrder(globalThis.state?.utils?.ROOM_NAME || {}) };
    }
}

// Get available setup labels from Better Setups
function getAvailableSetupLabels() {
    try {
        const labelsStr = localStorage.getItem('stored-setup-labels');
        if (labelsStr) {
            const labels = JSON.parse(labelsStr);
            return Array.isArray(labels) ? labels : [];
        }
        return ['Farm', 'Speedrun', 'Rank Points', 'Boosted Map', 'Other'];
    } catch (error) {
        console.error('[Stamina Optimizer] Error getting setup labels:', error);
        return ['Farm', 'Speedrun', 'Rank Points', 'Boosted Map', 'Other'];
    }
}

// Check if a setup exists for a specific map and label
function hasSetupForMap(setupLabel, mapId) {
    try {
        const setupKey = `${setupLabel}-${mapId}`;
        const setupData = localStorage.getItem(setupKey);
        return setupData !== null;
    } catch (error) {
        console.error('[Stamina Optimizer] Error checking setup:', error);
        return false;
    }
}

// Parse label from Better Setups "Setup (Label)" / "Save (Label)" button text
function parseBetterSetupsButtonLabel(buttonText) {
    const match = buttonText.trim().match(/^(?:Setup|Save)\s*\((.+)\)$/i);
    return match ? match[1].trim() : null;
}

// Green Better Setups buttons have saved data (same heuristic as Raid Hunter)
function hasBetterSetupsSavedData(button) {
    return button.classList.contains('frame-1-green')
        || button.classList.contains('surface-green')
        || button.style.backgroundImage?.includes('background-green');
}

// Stored-setups feature (game UI) — enabled via localStorage; Better Setups mod only manages labels
function isStoredSetupsFeatureEnabled() {
    try {
        return window.localStorage.getItem('stored-setups') === 'true'
            && window.localStorage.getItem('stored-setup-labels') != null;
    } catch (error) {
        console.error('[Stamina Optimizer] Error checking stored-setups feature:', error);
        return false;
    }
}

function isBetterSetupsMainActionButton(button) {
    const label = button.textContent.trim();
    if (button.classList.contains('edit-label-btn')) return false;
    return label.startsWith('Setup (') || label.startsWith('Save (');
}

// Main action buttons from the stored-setups bar (game UI; same with Better Setups mod on or off)
function getBetterSetupsMainActionButtons() {
    const setupContainer = document.querySelector('.mb-2.flex.items-center.gap-2');
    if (setupContainer) {
        const fromBar = Array.from(setupContainer.querySelectorAll('button')).filter(isBetterSetupsMainActionButton);
        if (fromBar.length > 0) return fromBar;
    }
    // Fallback: scan document (bar layout can differ when Better Setups mod is disabled)
    return Array.from(document.querySelectorAll('button')).filter(isBetterSetupsMainActionButton);
}

/**
 * Resolve how to apply a Better Setups label for the current map.
 * - setup: green "Setup (label)" — click to load
 * - already-applied: disabled "Save (label)" — board already matches saved setup
 * - null: not available
 */
function resolveBetterSetupsAction(setupLabel) {
    const wanted = String(setupLabel || '').trim();
    if (!wanted) return null;
    if (!isStoredSetupsFeatureEnabled()) {
        return null;
    }

    const buttons = getBetterSetupsMainActionButtons();
    let setupButton = null;
    let saveButton = null;

    for (const button of buttons) {
        const parsed = parseBetterSetupsButtonLabel(button.textContent);
        if (!parsed || parsed.toLowerCase() !== wanted.toLowerCase()) continue;
        const text = button.textContent.trim();
        if (text.startsWith('Setup (')) setupButton = button;
        else if (text.startsWith('Save (')) saveButton = button;
    }

    if (setupButton && hasBetterSetupsSavedData(setupButton)) {
        return { type: 'setup', button: setupButton };
    }
    if (saveButton && saveButton.disabled) {
        return { type: 'already-applied', button: saveButton };
    }
    if (setupButton) {
        return { type: 'setup', button: setupButton };
    }
    return null;
}

// Find setup button with retry logic
async function findSetupButton(setupLabel, maxAttempts = 5) {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const action = resolveBetterSetupsAction(setupLabel);
        if (action?.type === 'setup') {
            console.log(`[Stamina Optimizer] ✅ Found setup button: "${action.button.textContent.trim()}"`);
            return action.button;
        }
        if (action?.type === 'already-applied') {
            console.log(`[Stamina Optimizer] Setup "${setupLabel}" already on board (Save button disabled) — skip load`);
            return 'already-applied';
        }

        const buttonCount = document.querySelectorAll('button').length;
        console.log(`[Stamina Optimizer] Attempt ${attempt}/${maxAttempts} - Found ${buttonCount} buttons`);
        if (attempt < maxAttempts) {
            console.log('[Stamina Optimizer] Setup button not found yet, waiting...');
            await sleep(200);
        }
    }

    console.log(`[Stamina Optimizer] ❌ Setup button not found after ${maxAttempts} attempts`);
    return null;
}

// Find auto-setup button with retry logic
async function findAutoSetupButton(maxAttempts = 5) {
    const autoSetupTexts = [
        t('common.autoSetup'),
        t('common.autoSetup'),
        t('common.autoSetup'),
        'Auto-setup',
        'Auto setup',
        'Autosetup',
        'Autoconfigurar'
    ]
        .filter(text => typeof text === 'string' && text.trim() && !text.includes('.'))
        .map(text => text.trim().toLowerCase());

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const setupButtons = document.querySelectorAll('button');
        console.log(`[Stamina Optimizer] Attempt ${attempt}/${maxAttempts} - Searching for Auto-setup in ${setupButtons.length} buttons`);

        for (const button of setupButtons) {
            const buttonText = button.textContent.trim();
            const normalizedText = buttonText.toLowerCase();
            const hasAutoSetupText = autoSetupTexts.some(candidate => normalizedText.includes(candidate));
            const hasWandIcon = !!button.querySelector('svg.lucide-wand-sparkles');

            if (hasAutoSetupText || (hasWandIcon && normalizedText.includes('auto'))) {
                console.log(`[Stamina Optimizer] ✅ Found auto-setup button: "${buttonText}"`);
                return button;
            }
        }

        if (attempt < maxAttempts) {
            await sleep(200);
        }
    }

    console.log(`[Stamina Optimizer] ❌ Auto-setup button not found after ${maxAttempts} attempts`);
    return null;
}

// Load a setup from Better Setups
async function loadSetup(setupLabel, mapId) {
    try {
        console.log(`[Stamina Optimizer] Loading setup: ${setupLabel} for map: ${mapId}`);
        
        const setupKey = `${setupLabel}-${mapId}`;
        const setupData = localStorage.getItem(setupKey);
        
        if (!setupData) {
            console.log(`[Stamina Optimizer] ❌ No setup data found in localStorage for key: ${setupKey}`);
            return false;
        }

        if (!isStoredSetupsFeatureEnabled()) {
            console.log('[Stamina Optimizer] Stored-setups feature is off — enable Better Setups (or stored-setups in game) for labeled setups');
            return false;
        }
        
        console.log('[Stamina Optimizer] ✅ Setup data exists in localStorage');
        
        const setupButton = await findSetupButton(setupLabel);

        if (setupButton === 'already-applied') {
            return true;
        }

        if (setupButton) {
            console.log(`[Stamina Optimizer] Clicking setup button for: ${setupLabel}`);
            setupButton.click();
            console.log('[Stamina Optimizer] Setup button clicked, waiting for load...');
            await sleep(500);
            return true;
        } else {
            console.log(`[Stamina Optimizer] ❌ Setup button not found in UI for: ${setupLabel}`);
            // List all setup buttons for debugging
            const allButtons = document.querySelectorAll('button');
            const setupButtonTexts = [];
            for (const btn of allButtons) {
                const text = btn.textContent.trim();
                if (text.includes('Setup (') || text.includes('Save (')) {
                    setupButtonTexts.push(text);
                }
            }
            if (setupButtonTexts.length > 0) {
                console.log(`[Stamina Optimizer] Available setup buttons:`, setupButtonTexts);
            } else {
                console.log(`[Stamina Optimizer] No setup buttons found in UI`);
            }
            return false;
        }
    } catch (error) {
        console.error('[Stamina Optimizer] Error loading setup:', error);
        return false;
    }
}

// Load map auto-setup
async function loadAutoSetup() {
    try {
        console.log('[Stamina Optimizer] Loading map auto-setup');
        const autoSetupButton = await findAutoSetupButton();

        if (!autoSetupButton) {
            return false;
        }

        autoSetupButton.click();
        console.log('[Stamina Optimizer] Auto-setup button clicked, waiting for load...');
        await sleep(AUTO_SETUP_DELAY);
        return true;
    } catch (error) {
        console.error('[Stamina Optimizer] Error loading auto-setup:', error);
        return false;
    }
}

// Navigate to a specific map (no-op when already on that map)
async function navigateToSpecificMap(mapId) {
    try {
        if (!mapId) {
            console.log('[Stamina Optimizer] No map ID provided');
            return false;
        }

        const currentMapId = getCurrentMapId();
        if (currentMapId === mapId) {
            console.log(`[Stamina Optimizer] Already on map: ${mapId} - skipping navigation`);
            return true;
        }
        
        console.log(`[Stamina Optimizer] Navigating to map: ${mapId} (from ${currentMapId || 'unknown'})`);
        
        window.ModCoordination?.markProgrammaticNavigation('stamina-optimizer');
        globalThis.state.board.send({
            type: 'selectRoomById',
            roomId: mapId
        });
        
        const roomReady = await waitForRoomSelection(mapId);
        if (!roomReady) {
            await sleep(NAVIGATION_DELAY);
            if (String(getCurrentMapId()) !== String(mapId)) {
                console.error(`[Stamina Optimizer] Navigation did not reach map ${mapId}`);
                return false;
            }
        }
        return true;
    } catch (error) {
        console.error('[Stamina Optimizer] Error navigating to map:', error);
        return false;
    }
}

// Set floor/difficulty level
async function setFloor(floor) {
    try {
        console.log(`[Stamina Optimizer] Setting floor to: ${floor}`);
        
        globalThis.state.board.send({ type: 'setFloor', floor }); // native: also rebuilds the floor's enemy layout
        
        await sleep(100);
        return true;
    } catch (error) {
        console.error('[Stamina Optimizer] Error setting floor:', error);
        return false;
    }
}

// Get current map ID
function getCurrentMapId() {
    try {
        const boardContext = globalThis.state?.board?.getSnapshot()?.context;
        if (boardContext?.selectedMap?.selectedRoom?.id) {
            return boardContext.selectedMap.selectedRoom.id;
        }
        return null;
    } catch (error) {
        console.error('[Stamina Optimizer] Error getting current map:', error);
        return null;
    }
}

// Sleep helper function
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Close open modals before navigation (same pattern as Better Boosted Maps)
function clearModalsWithEsc(count = 1) {
    for (let i = 0; i < count; i++) {
        document.dispatchEvent(createEscKeyEvent());
    }
}

function showToast(message, duration = 5000) {
    window.BAToast?.show({ mod: t('mods.staminaOptimizer.modName'), message, duration });
}

function showStaminaOptimizerStartToast() {
    window.BAToast?.show({ mod: t('mods.staminaOptimizer.modName'), message: t('mods.staminaOptimizer.startingToast'), key: 'start', cooldown: 10000 });
}

// ============================================================================
// 5. COORDINATION FUNCTIONS
// ============================================================================

// Check if a mod is active via AutoplayManager - modName: Name of mod (string) - Returns: True if mod has control (boolean)
function hasAutoplayControl(modName) {
    try {
        return window.AutoplayManager?.getCurrentOwner?.() === modName;
    } catch (error) {
        return false;
    }
}

// Check if Raid Hunter is currently active - Returns: True if active (boolean)
function isRaidHunterActive() {
    try {
        if (window.raidHunterIsCurrentlyRaiding?.()) {
            return true;
        }
        return hasAutoplayControl('Raid Hunter');
    } catch (error) {
        console.error('[Stamina Optimizer] Error checking Raid Hunter status:', error);
        return false;
    }
}

// Awaken Farmer outranks SO (priority 6 > 5). Yield while its loop is armed / holding the board.
function isAwakenFarmerHoldingBoard() {
    try {
        if (window.ModCoordination?.isModActive?.('Awaken Farmer')) return true;
        if (hasAutoplayControl('Awaken Farmer')) return true;
        if (typeof window.awakenFarmerShouldHoldBoard === 'function' && window.awakenFarmerShouldHoldBoard()) {
            return true;
        }
        return false;
    } catch (error) {
        console.error('[Stamina Optimizer] Error checking Awaken Farmer status:', error);
        return false;
    }
}

// Check if Better Boosted Maps is currently active - Returns: True if active (boolean)
function isBoostedMapsActive() {
    try {
        if (window.ModCoordination?.isModActive('Better Boosted Maps')) {
            return true;
        }
        const boostedState = getBetterBoostedMapsState();
        // Check the exposed state (Better Boosted Maps uses betterBoostedMapsState, not boostedMapsState)
        if (boostedState) {
            // Check if enabled and actively farming (Better Boosted Maps exposes 'enabled' and 'isFarming')
            if (boostedState.enabled && boostedState.isFarming === true) {
                return true;
            }
        }
        // Fallback: check autoplay control
        return hasAutoplayControl('Better Boosted Maps');
    } catch (error) {
        console.error('[Stamina Optimizer] Error checking Better Boosted Maps status:', error);
        return false;
    }
}

// Safely obtain Better Boosted Maps state from multiple sources
function getBetterBoostedMapsState() {
    try {
        if (window.betterBoostedMapsState) {
            return window.betterBoostedMapsState;
        }
        const modContext = window.modLoader?.getModContext?.('better-boosted-maps');
        if (modContext?.exports?.betterBoostedMapsState) {
            return modContext.exports.betterBoostedMapsState;
        }
        if (modContext?.exports?.state) {
            return modContext.exports.state;
        }
    } catch (error) {
        console.error('[Stamina Optimizer] Error fetching Better Boosted Maps state:', error);
    }
    return null;
}

// Determine if Better Boosted Maps is enabled (fallbacks to stored value)
function isBetterBoostedMapsEnabled() {
    const boostedState = getBetterBoostedMapsState();
    if (boostedState && typeof boostedState.enabled === 'boolean') {
        return boostedState.enabled;
    }
    try {
        const saved = localStorage.getItem('betterBoostedMapsEnabled');
        if (saved !== null) {
            return JSON.parse(saved) === true;
        }
    } catch (error) {
        console.error('[Stamina Optimizer] Error reading Better Boosted Maps enabled state:', error);
    }
    return false;
}

// Check if Better Tasker is currently active - Returns: True if active (boolean)
function isBetterTaskerActive() {
    try {
        const state = window.betterTaskerState;
        if (!state || state.taskerState === 'disabled' || !state.taskerState) {
            return false;
        }
        if (state.hasActiveTask === true ||
            state.taskHuntingOngoing === true ||
            state.taskOperationInProgress === true ||
            state.pendingTaskCompletion === true) {
            return true;
        }
        return hasAutoplayControl('Better Tasker');
    } catch (error) {
        console.error('[Stamina Optimizer] Error checking Better Tasker state:', error);
        return false;
    }
}

// Check if another mod is controlling autoplay - Returns: True if another mod has control (boolean)
function isAutoplayControlledByOther() {
    const currentOwner = window.AutoplayManager?.getCurrentOwner();
    if (!currentOwner) {
        return false;
    }
    if (currentOwner === 'Stamina Optimizer') {
        return false;
    }
    return true;
}

function isBoostedMapsAction() {
    const settings = loadSettings();
    return (settings.action || DEFAULT_ACTION) === 'boosted-maps';
}

// True when Better Boosted Maps is running an autoplay session we should manage (not player autoplay)
function isBetterBoostedMapsAutoplaySession() {
    if (!isBoostedMapsAction()) {
        return false;
    }
    try {
        const boardContext = globalThis.state?.board?.getSnapshot()?.context;
        if (boardContext?.mode !== 'autoplay' || !isAutoplaySessionActive()) {
            return false;
        }
    } catch (error) {
        return false;
    }
    return isBoostedMapsActive();
}

function recognizeBoostedMapsAutoplaySession() {
    if (isCurrentlyActive && wasInitiatedByMod) {
        return;
    }
    isCurrentlyActive = true;
    wasInitiatedByMod = true;
    syncModCoordinationState();
    updateButton();
}

// Check if Better Boosted Maps is farming a valid boosted map - Returns: True if farming valid map (boolean)
function isBoostedMapFarmingValid() {
    try {
        const boostedState = getBetterBoostedMapsState() || window.betterBoostedMapsState;
        const modCoordActive = window.ModCoordination?.isModActive('Better Boosted Maps') === true;
        if (!boostedState?.enabled && !modCoordActive) {
            return false;
        }
        if (!boostedState?.isFarming && !modCoordActive) {
            return false;
        }
        
        // Check if there's current map info
        if (!boostedState?.currentMap) {
            return modCoordActive;
        }

        // Fallback-tab map: chosen explicitly by the user, so the boosted-map Maps/Equipment
        // ticks below don't apply to it.
        if (boostedState.currentMap.isFallback) {
            console.log('[Stamina Optimizer] Better Boosted Maps is farming its fallback map - will not stop');
            return true;
        }

        // Load Better Boosted Maps settings
        const settingsStr = localStorage.getItem('betterBoostedMapsSettings');
        if (!settingsStr) {
            return false;
        }
        
        const settings = JSON.parse(settingsStr);
        
        // Check if the current map is enabled
        const mapEnabled = settings.maps?.[boostedState.currentMap.roomId] !== false;
        if (!mapEnabled) {
            console.log('[Stamina Optimizer] Current boosted map is not enabled in Better Boosted Maps settings');
            return false;
        }
        
        // Check if the equipment is enabled
        const equipmentName = boostedState.currentMap.equipmentName;
        if (equipmentName) {
            const equipId = equipmentName.toLowerCase().replace(/[^a-z0-9]/g, '-');
            const equipEnabled = settings.equipment?.[equipId] !== false;
            if (!equipEnabled) {
                console.log('[Stamina Optimizer] Current boosted equipment is not enabled in Better Boosted Maps settings');
                return false;
            }
        }
        
        console.log('[Stamina Optimizer] Valid boosted map farming detected - will not stop');
        return true;
    } catch (error) {
        console.error('[Stamina Optimizer] Error checking boosted map validity:', error);
        return false;
    }
}

// Get reason why we cannot proceed (for logging) - Returns: Reason string or null (string|null)
function getCannotProceedReason() {
    if (window.ModCoordination?.isModActive('Battle Helper')) return 'Battle Helper has another profile loaded';
    const currentOwner = window.AutoplayManager?.getCurrentOwner?.();
    if (currentOwner && currentOwner !== 'Stamina Optimizer' && !isCurrentlyActive) {
        return `autoplay controlled by ${currentOwner}`;
    }
    if (isAutoplayControlledByOther() && !isCurrentlyActive) {
        return 'autoplay controlled by another mod';
    }
    if (isRaidHunterActive()) return 'Raid Hunter is active';
    if (isBetterTaskerActive()) return 'Better Tasker is active';
    if (isBoostedMapsActive()) return 'Better Boosted Maps is active';
    if (isAwakenFarmerHoldingBoard()) return 'Awaken Farmer is holding the board';
    return null;
}

// Check if it's safe to start/stop autoplay - Returns: True if safe to proceed (boolean)
function canProceed() {
    const reason = getCannotProceedReason();
    if (reason) {
        console.log(`[Stamina Optimizer] Cannot proceed - ${reason}`);
        return false;
    }
    return true;
}

// ============================================================================
// 6. AUTOPLAY CONTROL FUNCTIONS
// ============================================================================

// Set state flags and clear them after delay - flagName: 'isStartingAutoplay' or 'isStoppingAutoplay' (string)
function setStateFlag(flagName) {
    if (flagName === 'isStartingAutoplay') {
        isStartingAutoplay = true;
        const timeout = setTimeout(() => { 
            isStartingAutoplay = false;
            const index = stateFlagTimeouts.indexOf(timeout);
            if (index > -1) stateFlagTimeouts.splice(index, 1);
        }, STATE_FLAG_CLEAR_DELAY);
        stateFlagTimeouts.push(timeout);
    } else if (flagName === 'isStoppingAutoplay') {
        isStoppingAutoplay = true;
        const timeout = setTimeout(() => { 
            isStoppingAutoplay = false;
            const index = stateFlagTimeouts.indexOf(timeout);
            if (index > -1) stateFlagTimeouts.splice(index, 1);
        }, STATE_FLAG_CLEAR_DELAY);
        stateFlagTimeouts.push(timeout);
    }
}

// Sync enabled/active flags with Mod Coordination
function syncModCoordinationState() {
    if (!window.ModCoordination) return;
    window.ModCoordination.updateModState('Stamina Optimizer', {
        enabled: isAutomationEnabled === AUTOMATION_ENABLED,
        active: isCurrentlyActive && wasInitiatedByMod
    });
}

// Helper to release control and reset state
function releaseControlAndResetState() {
    isCurrentlyActive = false;
    wasInitiatedByMod = false;
    window.AutoplayManager?.releaseControl('Stamina Optimizer');
    syncModCoordinationState();
    updateButton();
}

// Request control and set active state - Returns: True if control was granted (boolean)
function requestControlAndSetActive() {
    if (!window.AutoplayManager?.requestControl('Stamina Optimizer')) {
        return false;
    }
    isCurrentlyActive = true;
    wasInitiatedByMod = true;
    syncModCoordinationState();
    updateButton();
    return true;
}

// True when an autoplay session is actively running (not paused/idle in autoplay mode)
function isAutoplaySessionActive() {
    try {
        const pauseSelectors = [
            'button:has(svg.lucide-pause)',
            'button.frame-1-red:has(svg.lucide-pause)',
            'button[class*="surface-red"]:has(svg.lucide-pause)'
        ];
        if (pauseSelectors.some(selector => document.querySelector(selector))) {
            return true;
        }
        const resumeTexts = getBothLanguages('Resume');
        for (const text of resumeTexts) {
            if (findButtonByText(text)) return false;
        }
        const startTexts = getBothLanguages('Start');
        for (const text of startTexts) {
            if (findButtonByText(text)) return false;
        }
        return false;
    } catch (error) {
        console.error('[Stamina Optimizer] Error checking autoplay session state:', error);
        return false;
    }
}

// Check if autoplay was initiated by the player (not by this mod) - Returns: True if player-initiated (boolean)
function isPlayerInitiatedAutoplay() {
    try {
        const boardContext = globalThis.state?.board?.getSnapshot()?.context;
        if (!boardContext) {
            return false;
        }
        const isAutoplayMode = boardContext.mode === 'autoplay';
        if (!isAutoplayMode) {
            return false;
        }
        // Paused/idle in autoplay mode (e.g. after mod clicked Pause) is not player-initiated blocking
        if (!isAutoplaySessionActive()) {
            return false;
        }
        if (isBetterBoostedMapsAutoplaySession()) {
            return false;
        }
        const hasControl = window.AutoplayManager?.hasControl('Stamina Optimizer');
        if (hasControl) {
            return false;
        }
        if (isCurrentlyActive && wasInitiatedByMod) {
            return false;
        }
        return true;
    } catch (error) {
        console.error('[Stamina Optimizer] Error checking player-initiated autoplay:', error);
        return false;
    }
}

// Find button by text (supports multiple languages)
function findButtonByText(text) {
    const buttons = document.querySelectorAll('button');
    for (const button of buttons) {
        if (button.textContent.trim() === text) {
            return button;
        }
    }
    return null;
}

// Get both English and Portuguese text for a key
function getBothLanguages(key) {
    const translations = {
        'Start': ['Start', 'Iniciar'],
        'Pause': ['Pause', 'Pausar'],
        'Resume': ['Resume', 'Retomar']
    };
    return translations[key] || [key];
}

// Find Start button in multiple languages
function findStartButton() {
    const startTexts = getBothLanguages('Start');
    for (const text of startTexts) {
        const button = findButtonByText(text);
        if (button) {
            console.log(`[Stamina Optimizer] Found Start button with text: "${text}"`);
            return button;
        }
    }
    console.log('[Stamina Optimizer] Start button not found');
    return null;
}

// Ensure autoplay mode is active
async function ensureAutoplayMode() {
    try {
        const boardContext = globalThis.state?.board?.getSnapshot?.()?.context;
        if (!boardContext) {
            console.warn('[Stamina Optimizer] Board context not available');
            return false;
        }
        
        const currentMode = boardContext.mode;
        console.log(`[Stamina Optimizer] Current mode: ${currentMode}`);
        
        if (currentMode !== 'autoplay') {
            console.log('[Stamina Optimizer] Setting mode to autoplay...');
            globalThis.state.board.send({ type: "setPlayMode", mode: "autoplay" });
            
            // Wait for mode to change
            await sleep(300);
            
            // Verify mode changed
            const newContext = globalThis.state.board.getSnapshot().context;
            if (newContext.mode !== 'autoplay') {
                console.error('[Stamina Optimizer] Failed to change mode to autoplay!');
                return false;
            }
            console.log('[Stamina Optimizer] ✅ Mode changed to autoplay');
        } else {
            console.log('[Stamina Optimizer] Already in autoplay mode');
        }
        
        return true;
    } catch (error) {
        console.error('[Stamina Optimizer] Error ensuring autoplay mode:', error);
        return false;
    }
}

// Start autoplay (only if we can proceed and it wasn't player-initiated)
async function startAutoplay() {
    console.log('[Stamina Optimizer] startAutoplay() called');
    
    if (!canProceed()) {
        console.log('[Stamina Optimizer] Cannot proceed with autoplay');
        return false;
    }
    if (isPlayerInitiatedAutoplay()) {
        console.log('[Stamina Optimizer] Autoplay was player-initiated - not starting');
        return false;
    }
    if (wasBestiaryRefillRecent()) {
        console.log('[Stamina Optimizer] Bestiary Automator recently refilled - not starting');
        return false;
    }
    
    // Check if we already have control (might have been requested earlier)
    const hasControl = window.AutoplayManager?.hasControl('Stamina Optimizer');
    if (!hasControl) {
        if (!window.AutoplayManager?.requestControl('Stamina Optimizer')) {
            console.log('[Stamina Optimizer] Cannot start autoplay - control denied');
            return false;
        }
        console.log('[Stamina Optimizer] Control acquired');
    } else {
        console.log('[Stamina Optimizer] Already have control');
    }
    
    try {
        setStateFlag('isStartingAutoplay');
        
        // Step 1: Ensure autoplay mode is active
        const modeSet = await ensureAutoplayMode();
        if (!modeSet) {
            console.error('[Stamina Optimizer] Failed to set autoplay mode');
            window.AutoplayManager?.releaseControl('Stamina Optimizer');
            isStartingAutoplay = false;
            return false;
        }
        
        // Step 2: Find and click the Start button
        await sleep(200);
        const startButton = await findButtonWithRetries(
            () => findStartButton(),
            'Start button'
        );
        
        if (!startButton) {
            console.error('[Stamina Optimizer] ❌ Start button not found!');
            window.AutoplayManager?.releaseControl('Stamina Optimizer');
            isCurrentlyActive = false;
            wasInitiatedByMod = false;
            isStartingAutoplay = false;
            return false;
        }
        
        console.log('[Stamina Optimizer] Clicking Start button...');
        startButton.click();
        
        // Wait for autoplay to actually start
        await sleep(300);
        
        isCurrentlyActive = true;
        wasInitiatedByMod = true;
        updateButton();
        
        console.log('[Stamina Optimizer] ✅ Autoplay started successfully (button clicked)');
        return true;
        
    } catch (error) {
        console.error('[Stamina Optimizer] Error starting autoplay:', error);
        window.AutoplayManager?.releaseControl('Stamina Optimizer');
        isCurrentlyActive = false;
        wasInitiatedByMod = false;
        isStartingAutoplay = false;
        updateButton();
        return false;
    }
}

// Create ESC key event for clearing modals - Returns: ESC key event (KeyboardEvent)
function createEscKeyEvent() {
    return new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        keyCode: 27,
        which: 27,
        bubbles: true,
        cancelable: true
    });
}

// Find and click the pause button to pause autoplay session
async function pauseAutoplayWithButton(maxRetries = 3, retryDelay = 500) {
    try {
        console.log('[Stamina Optimizer] Looking for pause button...');

        const selectors = [
            'button:has(svg.lucide-pause)',
            'button.frame-1-red[class*="pause"]',
            'button.frame-1-red:has(svg.lucide-pause)',
            'button[class*="surface-red"]:has(svg.lucide-pause)'
        ];

        let button = null;

        for (let attempt = 0; attempt < maxRetries; attempt++) {
            button = selectors.reduce((found, selector) =>
                found || document.querySelector(selector), null);

            if (!button) {
                const flexContainers = document.querySelectorAll('div.flex');
                for (const flexContainer of flexContainers) {
                    const buttons = flexContainer.querySelectorAll('button');
                    if (buttons.length >= 2) {
                        const secondButton = buttons[1];
                        if (secondButton.querySelector('svg.lucide-pause')) {
                            button = secondButton;
                            console.log('[Stamina Optimizer] Found pause button using structure fallback');
                            break;
                        }
                    }
                }
            }

            if (button) break;

            if (attempt < maxRetries - 1) {
                console.log(`[Stamina Optimizer] Pause button not found, retrying in ${retryDelay}ms... (attempt ${attempt + 1}/${maxRetries})`);
                await sleep(retryDelay);
            }
        }

        if (button) {
            console.log('[Stamina Optimizer] Found pause button, clicking to pause autoplay session...');
            document.dispatchEvent(createEscKeyEvent());
            await sleep(PAUSE_BUTTON_CLICK_DELAY);
            button.click();
            await sleep(PAUSE_BUTTON_UPDATE_DELAY);
            console.log('[Stamina Optimizer] Pause button clicked successfully');
            return true;
        }

        console.log('[Stamina Optimizer] Pause button not found after retries');
        return false;
    } catch (error) {
        console.error('[Stamina Optimizer] Error clicking pause button:', error);
        return false;
    }
}

// Stop autoplay (only if we initiated it) - Uses pause button to stop session without changing mode
async function stopAutoplay(options = {}) {
    const { toastMessage = null } = options;
    if (!wasInitiatedByMod || !isCurrentlyActive) {
        console.log('[Stamina Optimizer] Not stopping - autoplay was not initiated by mod');
        return false;
    }
    if (!window.AutoplayManager?.hasControl('Stamina Optimizer')) {
        console.log('[Stamina Optimizer] Not stopping - control lost');
        releaseControlAndResetState();
        return false;
    }
    try {
        if (toastMessage) {
            showToast(toastMessage);
        }
        setStateFlag('isStoppingAutoplay');
        const boardContext = globalThis.state.board.getSnapshot().context;
        if (boardContext.mode === 'autoplay') {
            const needsPause = boardContext.gameStarted || isAutoplaySessionActive();
            if (needsPause) {
                const paused = await pauseAutoplayWithButton();
                if (paused) {
                    console.log('[Stamina Optimizer] Autoplay session paused using pause button');
                } else {
                    console.warn('[Stamina Optimizer] Pause button not found after retries - releasing control without mode change');
                }
            } else {
                console.log('[Stamina Optimizer] Autoplay idle - releasing control without pause');
            }
        }

        releaseControlAndResetState();
        return true;
    } catch (error) {
        console.error('[Stamina Optimizer] Error stopping autoplay:', error);
        isStoppingAutoplay = false;
        return false;
    }
}

// Check if there are creatures on the board
function hasCreaturesOnBoard() {
    try {
        const boardContext = globalThis.state?.board?.getSnapshot()?.context;
        if (!boardContext || !boardContext.boardConfig) {
            return false;
        }
        
        // Check if there are any player creatures
        const hasPlayerCreatures = boardContext.boardConfig.some(piece => 
            piece.type === 'player' || (piece.type === 'custom' && piece.villain === false)
        );
        
        console.log(`[Stamina Optimizer] Has creatures on board: ${hasPlayerCreatures}`);
        return hasPlayerCreatures;
    } catch (error) {
        console.error('[Stamina Optimizer] Error checking board creatures:', error);
        return false;
    }
}

// Start playing on specific map with setup and floor
async function startSpecificMapPlay() {
    try {
        if (isPlayerInitiatedAutoplay()) {
            console.log('[Stamina Optimizer] Autoplay is player-initiated - not starting specific map play');
            return false;
        }
        
        const settings = loadSettings();
        const mapId = settings.mapId || DEFAULT_MAP_ID;
        const setupLabel = settings.setupLabel || DEFAULT_SETUP_LABEL;
        const floor = settings.floor !== undefined ? settings.floor : DEFAULT_FLOOR;
        
        if (!mapId) {
            console.error('[Stamina Optimizer] No map ID specified for specific map play');
            return false;
        }
        
        // Check if already playing
        if (isAutoplayControlledByOther()) {
            console.log('[Stamina Optimizer] Autoplay controlled by another mod - not starting');
            return false;
        }
        
        // Request control
        if (!requestControlAndSetActive()) {
            console.log('[Stamina Optimizer] Cannot start specific map play - autoplay control denied');
            return false;
        }
        
        console.log(`[Stamina Optimizer] Starting specific map play: ${mapId}, setup: ${setupLabel}, floor: ${floor}`);

        const alreadyOnMap = getCurrentMapId() === mapId;

        const navigated = await navigateToSpecificMap(mapId);
        if (!navigated) {
            console.error('[Stamina Optimizer] Failed to navigate to map');
            releaseControlAndResetState();
            return false;
        }
        
        // Shorter wait when already on the correct map
        await sleep(alreadyOnMap ? 150 : 800);
        
        // Set floor
        await setFloor(floor);
        await sleep(200);
        
        // Load setup if specified
        if (setupLabel && hasSetupForMap(setupLabel, mapId)) {
            console.log(`[Stamina Optimizer] Loading setup: ${setupLabel} for map: ${mapId}`);
            const setupLoaded = await loadSetup(setupLabel, mapId);

            if (!setupLoaded) {
                console.error(`[Stamina Optimizer] Failed to load setup "${setupLabel}" for map ${mapId}`);
                releaseControlAndResetState();
                return false;
            }

            console.log('[Stamina Optimizer] Waiting for setup to load...');
            await sleep(1200);

            if (!hasCreaturesOnBoard()) {
                console.error('[Stamina Optimizer] No creatures on board after loading setup!');
                releaseControlAndResetState();
                return false;
            }
            console.log('[Stamina Optimizer] Setup ready, creatures on board');
        } else if (setupLabel) {
            console.log(`[Stamina Optimizer] No setup found for ${setupLabel}-${mapId}, continuing without setup`);
        } else {
            // No custom setup selected - use map auto-setup
            const autoSetupLoaded = await loadAutoSetup();
            if (autoSetupLoaded) {
                console.log('[Stamina Optimizer] Waiting for auto-setup to load...');
                await sleep(1200);
            } else {
                // Fallback behavior if auto-setup button is unavailable
                await sleep(500);
            }

            if (!hasCreaturesOnBoard()) {
                console.warn('[Stamina Optimizer] No creatures on board after auto-setup fallback flow!');
            }
        }
        
        // Final wait before starting autoplay
        await sleep(300);
        
        // Ensure we're in manual mode before starting
        try {
            const boardContext = globalThis.state.board.getSnapshot().context;
            if (boardContext.mode === 'autoplay') {
                console.log('[Stamina Optimizer] Already in autoplay mode, checking if running...');
                // If already in autoplay but not started, we still need to click Start
                const startButton = await findButtonWithRetries(
                    () => findStartButton(),
                    'Start button'
                );
                if (startButton) {
                    console.log('[Stamina Optimizer] Clicking Start button...');
                    startButton.click();
                    await sleep(300);
                }
                return true;
            }
            console.log(`[Stamina Optimizer] Current mode: ${boardContext.mode}, starting autoplay...`);
        } catch (error) {
            console.error('[Stamina Optimizer] Error checking board mode:', error);
        }
        
        // Start autoplay (now async)
        const started = await startAutoplay();
        
        if (started) {
            console.log('[Stamina Optimizer] ✅ Autoplay started successfully');
        } else {
            console.error('[Stamina Optimizer] ❌ Failed to start autoplay');
            releaseControlAndResetState();
        }
        
        return started;
        
    } catch (error) {
        console.error('[Stamina Optimizer] Error starting specific map play:', error);
        releaseControlAndResetState();
        return false;
    }
}

// ============================================================================
// 8. STAMINA MONITORING AND ACTION EXECUTION
// ============================================================================

// Find mod function using multiple methods - functionName: Name of function (string), modContextKey: Context key (string), windowKey: Window key (optional string) - Returns: Found function or null (Function|null)
function findModFunction(functionName, modContextKey, windowKey = null) {
    // First, try direct window access (Better Boosted Maps exposes checkAndStartBoostedMapFarming directly on window)
    if (window[functionName] && typeof window[functionName] === 'function') {
        return window[functionName];
    }
    
    // Try modLoader context
    if (window.modLoader?.getModContext) {
        try {
            const modContext = window.modLoader.getModContext(modContextKey);
            if (modContext?.exports?.[functionName] && typeof modContext.exports[functionName] === 'function') {
                return modContext.exports[functionName];
            }
            if (modContext?.[functionName] && typeof modContext[functionName] === 'function') {
                return modContext[functionName];
            }
        } catch (e) {
            console.error(`[Stamina Optimizer] Error accessing modContext for ${modContextKey}:`, e);
        }
    }
    
    // Try windowKey object (only if different from direct window check)
    if (windowKey && windowKey !== functionName && window[windowKey]?.[functionName] && typeof window[windowKey][functionName] === 'function') {
        return window[windowKey][functionName];
    }
    
    // Try state key (hyphenated to camelCase) - only if different from windowKey
    const stateKey = modContextKey.replace(/-/g, '');
    if (stateKey !== windowKey && window[stateKey]?.[functionName] && typeof window[stateKey][functionName] === 'function') {
        return window[stateKey][functionName];
    }
    
    // Only log detailed debug info on first failure (not on retries)
    if (functionRetryAttempts === 0) {
        console.log(`[Stamina Optimizer] ⚠️ Could not find ${functionName}`);
        console.log(`[Stamina Optimizer]   Checked: window.${functionName}, modContext, window.${windowKey || stateKey}`);
    }
    
    return null;
}

// Helper function to actually trigger Better Boosted Maps (can be retried)
function triggerBetterBoostedMapsFunction() {
    const checkAndStartFunction = findModFunction(
        'checkAndStartBoostedMapFarming',
        'better-boosted-maps',
        'betterBoostedMapsState'
    );
    
    if (checkAndStartFunction && typeof checkAndStartFunction === 'function') {
        // Reset retry counter on success
        const wasRetrying = functionRetryAttempts > 0;
        functionRetryAttempts = 0;
        if (wasRetrying) {
            console.log('[Stamina Optimizer] ✅ Successfully triggered Better Boosted Maps farming');
        } else {
            console.log('[Stamina Optimizer] Triggering Better Boosted Maps farming');
        }
        window.staminaOptimizerLastBoostedMapsTrigger = Date.now();
        checkAndStartFunction(true);
        const timeout = setTimeout(() => {
            isStartingAutoplay = false;
            const index = otherTimeouts.indexOf(timeout);
            if (index > -1) otherTimeouts.splice(index, 1);
        }, BOOSTED_MAPS_TRIGGER_WINDOW);
        otherTimeouts.push(timeout);
        return true;
    }
    return false;
}

// Start boosted map farming via Better Boosted Maps
function startBoostedMapFarming() {
    try {
        if (isBetterBoostedMapsAutoplaySession()) {
            recognizeBoostedMapsAutoplaySession();
            console.log('[Stamina Optimizer] Better Boosted Maps autoplay already running - not starting');
            return;
        }
        if (isPlayerInitiatedAutoplay()) {
            console.log('[Stamina Optimizer] Autoplay is player-initiated - not starting boosted map farming');
            return;
        }
        if (window.ModCoordination?.isModActive('Better Boosted Maps')) {
            console.log('[Stamina Optimizer] Better Boosted Maps is active (Mod Coordination) - not interfering');
            return;
        }
        const boostedState = getBetterBoostedMapsState();
        const boostedEnabled = isBetterBoostedMapsEnabled();
        // Check if Better Boosted Maps is already active first (this handles timing issues better)
        if (isBoostedMapsActive()) {
            console.log('[Stamina Optimizer] Better Boosted Maps is already active - not interfering');
            return;
        }
        // Check if Better Boosted Maps state is available and enabled
        if (!boostedState && !boostedEnabled) {
            const now = Date.now();
            if (now - lastMissingBoostedStateLog > 5000) {
                console.log('[Stamina Optimizer] Better Boosted Maps state not available yet - will retry (using fallback checks)');
                lastMissingBoostedStateLog = now;
            }
        }
        if (!boostedEnabled) {
            console.log('[Stamina Optimizer] Better Boosted Maps is not enabled - cannot start boosted map farming');
            return;
        }
        const currentOwner = window.AutoplayManager?.getCurrentOwner?.();
        if (currentOwner === 'Better Boosted Maps') {
            console.log('[Stamina Optimizer] Better Boosted Maps already has autoplay control - not stealing control');
            return;
        }
        if (currentOwner === 'Raid Hunter') {
            console.log('[Stamina Optimizer] Raid Hunter has autoplay control - not stealing control');
            return;
        }
        try {
            const boardContext = globalThis.state?.board?.getSnapshot()?.context;
            if (boardContext?.mode === 'autoplay' && isAutoplaySessionActive() && !isCurrentlyActive) {
                console.log('[Stamina Optimizer] Autoplay is already running (likely player-initiated) - not starting boosted map farming');
                return;
            }
        } catch (error) {
        }
        if (boostedState?.isFarming) {
            console.log('[Stamina Optimizer] Better Boosted Maps is already farming');
            return;
        }
        if (!requestControlAndSetActive()) {
            console.log('[Stamina Optimizer] Cannot start boosted map farming - autoplay control denied');
            return;
        }
        isStartingAutoplay = true;
        console.log('[Stamina Optimizer] Requested autoplay control before triggering Better Boosted Maps');
        
        // Try to trigger the function
        if (triggerBetterBoostedMapsFunction()) {
            // Success - function was found and called
            return;
        }
        
        // Function not found - try retrying if we haven't exceeded max attempts
        const now = Date.now();
        if (functionRetryAttempts < MAX_FUNCTION_RETRY_ATTEMPTS) {
            functionRetryAttempts++;
            if (functionRetryAttempts === 1) {
                console.log(`[Stamina Optimizer] ⏳ Better Boosted Maps function not found, retrying (${MAX_FUNCTION_RETRY_ATTEMPTS} attempts)...`);
            }
            const retryTimeout = setTimeout(() => {
                const index = otherTimeouts.indexOf(retryTimeout);
                if (index > -1) otherTimeouts.splice(index, 1);
                // Retry just the function lookup and call (we already have control)
                if (triggerBetterBoostedMapsFunction()) {
                    // Success on retry
                    console.log(`[Stamina Optimizer] ✅ Better Boosted Maps function found on retry ${functionRetryAttempts}`);
                    return;
                }
                // Still failed after retry - release control
                if (functionRetryAttempts >= MAX_FUNCTION_RETRY_ATTEMPTS) {
                    releaseControlAndResetState();
                    isStartingAutoplay = false;
                    functionRetryAttempts = 0;
                }
            }, FUNCTION_RETRY_DELAY);
            otherTimeouts.push(retryTimeout);
            // Don't release control yet - wait for retry
            return;
        } else {
            // Max retries exceeded - give up
            releaseControlAndResetState();
            isStartingAutoplay = false;
            functionRetryAttempts = 0; // Reset for next time
            const timeSinceLastLog = now - lastMissingFunctionLog;
            if (timeSinceLastLog > 30000) { // Log at most once every 30 seconds
                console.error('[Stamina Optimizer] ❌ Better Boosted Maps function not found after all retries');
                console.log('[Stamina Optimizer] This usually means Better Boosted Maps failed to load or crashed during initialization');
                lastMissingFunctionLog = now;
            }
        }
    } catch (error) {
        console.error('[Stamina Optimizer] Error starting boosted map farming:', error);
        releaseControlAndResetState();
        isStartingAutoplay = false;
    }
}

// Execute the configured action
async function executeAction() {
    if (isActionPending) {
        return;
    }
    isActionPending = true;
    try {
        const settings = loadSettings();
        const action = settings.action || DEFAULT_ACTION;
        
        console.log(`[Stamina Optimizer] Executing action: ${action}`);

        showStaminaOptimizerStartToast();
        clearModalsWithEsc(3);
        await sleep(100);

        console.log(`[Stamina Optimizer] Waiting ${ACTION_START_DELAY}ms before starting action...`);
        await sleep(ACTION_START_DELAY);

        if (!isLifecycleActive || !isAutomationEnabled) {
            return;
        }
        if (!canProceed()) {
            return;
        }

        switch (action) {
            case 'boosted-maps':
                startBoostedMapFarming();
                break;
            case 'specific-map':
                await startSpecificMapPlay();
                break;
            default:
                console.log(`[Stamina Optimizer] Unknown action: ${action}`);
        }
    } finally {
        isActionPending = false;
    }
}

// Monitor stamina and execute actions based on thresholds
async function monitorStamina() {
    if (!isLifecycleActive || !isAutomationEnabled) {
        return;
    }
    
    // Still waiting for the shared allModsLoaded signal + boot-grace period — don't execute actions yet
    if (!isBootReady) {
        return;
    }

    const settings = loadSettings();
    const maxStamina = settings.maxStamina || DEFAULT_MAX_STAMINA;
    const minStamina = settings.minStamina || DEFAULT_MIN_STAMINA;
    
    const currentStamina = getCurrentStamina();
    if (lastMonitoredStamina != null) {
        notePossibleBestiaryRefill(lastMonitoredStamina, currentStamina);
    }
    const staminaChanged = lastMonitoredStamina !== currentStamina;
    lastMonitoredStamina = currentStamina;
    const runningTag = isCurrentlyActive
        ? (wasInitiatedByMod ? ', running (mod)' : ', running')
        : '';
    if (staminaChanged) {
        console.log(
            `[Stamina Optimizer] Checking stamina: ${currentStamina} (min: ${minStamina}, max: ${maxStamina}${runningTag})`
        );
    }
    updateButton();
    if (currentStamina >= maxStamina) {
        if (!isCurrentlyActive && !isActionPending) {
            if (isBetterBoostedMapsAutoplaySession()) {
                recognizeBoostedMapsAutoplaySession();
                return;
            }
            if (isPlayerInitiatedAutoplay()) {
                console.log('[Stamina Optimizer] Stamina high but player autoplay active — not starting');
                return;
            }
            if (!wasBestiaryRefillRecent()) {
                if (canProceed()) {
                    console.log(`[Stamina Optimizer] Stamina (${currentStamina}) >= max (${maxStamina}) - executing action`);
                    try {
                        await executeAction();
                        updateButton();
                    } catch (error) {
                        console.error('[Stamina Optimizer] Error executing action:', error);
                    }
                } else {
                    const reason = getCannotProceedReason();
                    if (reason) {
                        console.log(`[Stamina Optimizer] ⏸️ Stamina high but ${reason} - waiting`);
                    }
                }
            }
        }
    }
    if (currentStamina < minStamina) {
        if (isCurrentlyActive && wasInitiatedByMod) {
            // Check if we're farming a valid boosted map - if so, don't stop
            if (isBoostedMapFarmingValid()) {
                console.log(`[Stamina Optimizer] ⏸️ Stamina (${currentStamina}) < min (${minStamina}) but farming valid boosted map - continuing`);
                return;
            }
            
            console.log(`[Stamina Optimizer] ⏹️ Stamina (${currentStamina}) < min (${minStamina}) - stopping`);
            try {
                await stopAutoplay({ toastMessage: t('mods.staminaOptimizer.stoppingLowStamina') });
                updateButton();
            } catch (error) {
                console.error('[Stamina Optimizer] Error stopping autoplay:', error);
            }
        }
    }
}

// Start stamina monitoring (player.subscribe + scheduled ready timeout; 1/min safety)
function startStaminaMonitoring() {
    stopStaminaMonitoring();

    const runCheck = () => {
        if (!isLifecycleActive) return;
        void monitorStamina();
        scheduleStaminaReadyTimeout();
    };

    const scheduleStaminaReadyTimeout = () => {
        if (staminaReadyTimer) {
            clearTimeout(staminaReadyTimer);
            staminaReadyTimer = null;
        }
        if (!isLifecycleActive || !isAutomationEnabled) return;

        const settings = loadSettings();
        const maxStamina = settings.maxStamina || DEFAULT_MAX_STAMINA;
        const currentStamina = getCurrentStamina();

        // While idle below max, wake near the expected regen tick; while running, rely on subscribe + safety.
        if (!isCurrentlyActive && currentStamina < maxStamina) {
            const msUntilReady = estimateMsUntilStamina(maxStamina);
            const delay = Math.min(Math.max(msUntilReady + 500, 250), STAMINA_READY_TIMER_MAX_MS);
            staminaReadyTimer = setTimeout(runCheck, delay);
        }
    };

    runCheck();

    try {
        const player = globalThis.state?.player;
        if (player && typeof player.subscribe === 'function') {
            staminaPlayerUnsub = window.BAAutomation.onStaminaChange(runCheck);
        }
    } catch (_) { /* ignore */ }

    staminaCheckInterval = setInterval(runCheck, STAMINA_SAFETY_POLL_MS);

    console.log('[Stamina Optimizer] Stamina monitoring started (schedule + player subscribe)');
}

// Stop stamina monitoring
function stopStaminaMonitoring() {
    if (staminaCheckInterval) {
        clearInterval(staminaCheckInterval);
        staminaCheckInterval = null;
    }
    if (staminaReadyTimer) {
        clearTimeout(staminaReadyTimer);
        staminaReadyTimer = null;
    }
    if (staminaPlayerUnsub) {
        // player.subscribe() may return a bare function OR an { unsubscribe } object.
        try {
            if (typeof staminaPlayerUnsub === 'function') staminaPlayerUnsub();
            else if (typeof staminaPlayerUnsub.unsubscribe === 'function') staminaPlayerUnsub.unsubscribe();
        } catch (_) { /* ignore */ }
        staminaPlayerUnsub = null;
    }
    if (window.staminaOptimizerRefillInterval) {
        clearInterval(window.staminaOptimizerRefillInterval);
        window.staminaOptimizerRefillInterval = null;
    }

    console.log('[Stamina Optimizer] Stamina monitoring stopped');
}

// ============================================================================
// 9. AUTOPLAY STATE MONITORING
// ============================================================================

// Monitor autoplay state changes to detect when player manually stops/starts
function startAutoplayStateMonitoring() {
    if (!isLifecycleActive) return;
    if (boardStateUnsubscribe) {
        globalThis.BestiaryModAPI.util.unsubscribe(boardStateUnsubscribe);
        boardStateUnsubscribe = null;
    }
    try {
        // Check if game state is available before subscribing
        if (!globalThis.state || !globalThis.state.board) {
            console.log('[Stamina Optimizer] ⏳ Game state not ready, retrying autoplay monitoring...');
            scheduleTrackedTimeout(() => startAutoplayStateMonitoring(), 2000);
            return;
        }
        boardStateUnsubscribe = globalThis.state.board.subscribe((state) => {
            if (!isLifecycleActive) return;
            try {
                const isAutoplay = state.context.mode === 'autoplay';
                if (!isAutoplay && isCurrentlyActive && wasInitiatedByMod && !isStoppingAutoplay && !isStartingAutoplay) {
                    if (window.AutoplayManager?.hasControl('Stamina Optimizer')) {
                        if (autoplayStopCheckTimeout) {
                            clearTimeout(autoplayStopCheckTimeout);
                            autoplayStopCheckTimeout = null;
                        }
                        autoplayStopCheckTimeout = setTimeout(() => {
                            const boardContext = globalThis.state?.board?.getSnapshot()?.context;
                            const stillStopped = boardContext?.mode !== 'autoplay';
                            if (stillStopped && window.AutoplayManager?.hasControl('Stamina Optimizer') && 
                                isCurrentlyActive && wasInitiatedByMod && !isStoppingAutoplay && !isStartingAutoplay) {
                                console.log('[Stamina Optimizer] Autoplay stopped by player - releasing control');
                                releaseControlAndResetState();
                                if (isAutomationEnabled) {
                                    scheduleTrackedTimeout(() => monitorStamina(), 500);
                                }
                            }
                            autoplayStopCheckTimeout = null;
                        }, AUTOPLAY_STOP_CHECK_DELAY);
                    }
                } else if (isAutoplay && autoplayStopCheckTimeout) {
                    clearTimeout(autoplayStopCheckTimeout);
                    autoplayStopCheckTimeout = null;
                }
                if (!isAutoplay && !isCurrentlyActive && !wasInitiatedByMod && !isStoppingAutoplay && !isStartingAutoplay) {
                    // Reset detection flag when autoplay stops
                    hasLoggedAutoplayDetection = false;
                    if (isAutomationEnabled) {
                        scheduleTrackedTimeout(() => monitorStamina(), 500);
                    }
                }
                if (hasAutoplayControl('Raid Hunter') && isCurrentlyActive && wasInitiatedByMod) {
                    console.log('[Stamina Optimizer] Raid Hunter took control - releasing our control');
                    releaseControlAndResetState();
                }
                if (isAutoplay && isBetterBoostedMapsAutoplaySession()) {
                    recognizeBoostedMapsAutoplaySession();
                } else if (isAutoplay && window.AutoplayManager?.hasControl('Stamina Optimizer')) {
                    if (!isCurrentlyActive || !wasInitiatedByMod) {
                        console.log('[Stamina Optimizer] Autoplay started (via Better Boosted Maps) - recognizing as our own');
                        isCurrentlyActive = true;
                        wasInitiatedByMod = true;
                        syncModCoordinationState();
                        updateButton();
                    }
                } else if (isAutoplay && isAutoplaySessionActive() && !isCurrentlyActive && !wasInitiatedByMod && !isStartingAutoplay) {
                    const timeSinceTrigger = Date.now() - (window.staminaOptimizerLastBoostedMapsTrigger || 0);
                    if (timeSinceTrigger < BOOSTED_MAPS_TRIGGER_WINDOW) {
                        if (!hasAutoplayControl('Raid Hunter') && requestControlAndSetActive()) {
                            console.log('[Stamina Optimizer] Autoplay started after triggering Better Boosted Maps - claiming control');
                        }
                    } else {
                        // Only log once on initialization to avoid spam, and only if it's unexpected
                        if (!hasLoggedAutoplayDetection) {
                            const settings = loadSettings();
                            const action = settings.action || DEFAULT_ACTION;
                            
                            // Identify which mod (if any) is controlling autoplay
                            const currentOwner = window.AutoplayManager?.getCurrentOwner?.();
                            let ownerInfo = 'player';
                            let isExpected = false;
                            
                            // Check if Better Boosted Maps is enabled (even if not actively farming yet)
                            const boostedMapsEnabled = window.betterBoostedMapsState?.enabled === true;
                            
                            if (currentOwner) {
                                ownerInfo = currentOwner;
                                // If action is 'boosted-maps' and Better Boosted Maps has control, that's expected
                                if (action === 'boosted-maps' && currentOwner === 'Better Boosted Maps') {
                                    isExpected = true;
                                }
                            } else if (isBoostedMapsActive()) {
                                ownerInfo = 'Better Boosted Maps (likely)';
                                // If action is 'boosted-maps' and Better Boosted Maps is active, that's expected
                                if (action === 'boosted-maps') {
                                    isExpected = true;
                                }
                            } else if (action === 'boosted-maps' && boostedMapsEnabled) {
                                // If action is 'boosted-maps' and Better Boosted Maps is enabled, 
                                // and autoplay is running, it's likely Better Boosted Maps started it
                                ownerInfo = 'Better Boosted Maps (likely)';
                                isExpected = true;
                            } else if (isRaidHunterActive()) {
                                ownerInfo = 'Raid Hunter (likely)';
                            } else if (isBetterTaskerActive()) {
                                ownerInfo = 'Better Tasker (likely)';
                            }
                            
                            // Only log if it's unexpected (not the intended behavior)
                            if (!isExpected) {
                                console.log(`[Stamina Optimizer] Autoplay is running (started by ${ownerInfo}) - will not interfere`);
                            }
                            hasLoggedAutoplayDetection = true;
                        }
                    }
                }
            } catch (error) {
                console.error('[Stamina Optimizer] Error in autoplay state monitoring:', error);
            }
        });
    } catch (error) {
        console.error('[Stamina Optimizer] Error setting up autoplay state monitoring:', error);
    }
}

// Stop autoplay state monitoring
function stopAutoplayStateMonitoring() {
    if (autoplayStopCheckTimeout) {
        clearTimeout(autoplayStopCheckTimeout);
        autoplayStopCheckTimeout = null;
    }
    if (boardStateUnsubscribe) {
        globalThis.BestiaryModAPI.util.unsubscribe(boardStateUnsubscribe);
        boardStateUnsubscribe = null;
    }
}

// ============================================================================
// 10. UI FUNCTIONS
// ============================================================================


// Create button (like Bestiary Automator)
function createButton() {
    if (!api || !api.ui || !api.ui.addButton) {
        console.error('[Stamina Optimizer] API not available for button creation');
        return;
    }
    api.ui.addButton({
        id: BUTTON_ID,
        text: t('mods.staminaOptimizer.buttonText'),
        modId: MOD_ID,
        tooltip: t('mods.staminaOptimizer.buttonTooltip'),
        primary: isAutomationEnabled,
        onClick: () => {
            toggleSettingsPanel();
        }
    });
}

// Update button styling
function updateButton() {
    if (document.getElementById(BUTTON_ID)) {
        api.ui.updateButton(BUTTON_ID, { primary: isAutomationEnabled });
    }
}

// ============================================================================
// 11. SETTINGS WINDOW
// ============================================================================

function setAutomationEnabled(enabled) {
    isAutomationEnabled = enabled ? AUTOMATION_ENABLED : AUTOMATION_DISABLED;
    saveAutomationState();
    syncModCoordinationState();
    updateButton();

    if (isAutomationEnabled) {
        startStaminaMonitoring();
        startAutoplayStateMonitoring();
        setupBestiaryRefillMonitoring();
        return;
    }
    stopStaminaMonitoring();
    stopAutoplayStateMonitoring();
    if (isCurrentlyActive && wasInitiatedByMod) {
        stopAutoplay();
    }
}

// Built on every opening: the setup labels and maps can change in between
function createSettingsPanel() {
    const settings = loadSettings();
    const text = (key) => t(`mods.staminaOptimizer.${key}`);
    const field = (tag, name, props = {}) => Object.assign(document.createElement(tag), { id: `${MOD_ID}-${name}`, ...props });
    const content = document.createElement('div');
    const section = (titleKey, sectionId) => api.ui.createConfigSection({ title: text(titleKey), sectionId, parent: content }).body;
    const row = (parent, labelKey, control, infoKey = '') => api.ui.createConfigRow({
        label: text(labelKey), controls: [control], info: infoKey && text(infoKey), parent
    }).row;

    const staminaBody = section('sectionStamina', 'stamina');
    const automationInput = field('input', 'automation', { type: 'checkbox', checked: isAutomationEnabled });
    row(staminaBody, 'enableAutomation', automationInput, 'enableAutomationDescription');
    const maxInput = field('input', 'max', { type: 'number', min: 1, max: 1000, value: settings.maxStamina || DEFAULT_MAX_STAMINA });
    row(staminaBody, 'maxStaminaLabel', maxInput, 'maxStaminaDescription');
    const minInput = field('input', 'min', { type: 'number', min: 1, max: 1000, value: settings.minStamina || DEFAULT_MIN_STAMINA });
    row(staminaBody, 'minStaminaLabel', minInput, 'minStaminaDescription');
    const orderWarning = document.createElement('div');
    orderWarning.className = 'ba-cfg-warning';
    orderWarning.style.cssText = 'margin: 0; padding: 3px 6px;';
    orderWarning.textContent = text('thresholdOrderWarning');
    staminaBody.appendChild(orderWarning);
    const updateOrderWarning = () => {
        orderWarning.hidden = Number(maxInput.value) > Number(minInput.value);
    };
    updateOrderWarning();

    const autoplayBody = section('sectionAutoplay', 'autoplay');
    const actionSelect = field('select', 'action');
    actionSelect.append(
        new Option('Better Boosted Maps', 'boosted-maps'),
        new Option(text('actionSpecificMap'), 'specific-map')
    );
    actionSelect.value = settings.action || DEFAULT_ACTION;
    row(autoplayBody, 'actionLabel', actionSelect, 'actionDescription');

    const mapSelect = field('select', 'map');
    mapSelect.append(new Option(text('selectMapPlaceholder'), ''));
    for (const [regionName, maps] of Object.entries(organizeMapsByRegion())) {
        const group = document.createElement('optgroup');
        group.label = regionName;
        group.append(...maps.map(map => new Option(map.name, map.id)));
        mapSelect.append(group);
    }
    mapSelect.value = settings.mapId;

    const setupSelect = field('select', 'setup');
    const setupLabels = getAvailableSetupLabels();
    // A saved label that Better Setups no longer has stays visible instead of a blank field
    if (settings.setupLabel && !setupLabels.includes(settings.setupLabel)) setupLabels.push(settings.setupLabel);
    setupSelect.append(new Option(t('common.autoSetup'), ''), ...setupLabels.map(label => new Option(label, label)));
    setupSelect.value = settings.setupLabel;

    const floorSelect = field('select', 'floor');
    for (let floor = 0; floor <= 15; floor++) {
        floorSelect.append(new Option(t('common.floorN').replace('{n}', floor), floor));
    }
    floorSelect.value = settings.floor;

    const specificMapRows = [
        row(autoplayBody, 'mapLabel', mapSelect),
        row(autoplayBody, 'floorLabel', floorSelect),
        row(autoplayBody, 'setupLabelField', setupSelect, 'setupDescription')
    ];
    const updateSpecificMapRows = () => {
        for (const mapRow of specificMapRows) mapRow.hidden = actionSelect.value !== 'specific-map';
    };
    updateSpecificMapRows();

    const credit = document.createElement('div');
    credit.className = 'ba-cfg-muted';
    credit.style.cssText = 'margin-top: 6px; text-align: right;';
    const creditLink = Object.assign(document.createElement('a'), {
        href: 'https://bestiaryarena.com/profile/btlucas', target: '_blank', rel: 'noopener noreferrer', textContent: 'btlucas'
    });
    credit.append(`${text('creditBy')} `, creditLink);
    content.appendChild(credit);

    return api.ui.createConfigPanel({
        id: CONFIG_PANEL_ID,
        title: text('settingsTitle'),
        modId: MOD_ID,
        content,
        buttons: [{ text: t('common.close') }],
        footerNote: t('common.settingsAutoSave'),
        onChange: (changed) => {
            switch (changed) {
                case automationInput:
                    setAutomationEnabled(automationInput.checked);
                    break;
                case maxInput:
                case minInput:
                    updateOrderWarning();
                    if (orderWarning.hidden) {
                        saveSettings({ maxStamina: Number(maxInput.value), minStamina: Number(minInput.value) });
                    }
                    break;
                case actionSelect:
                    updateSpecificMapRows();
                    saveSettings({ action: actionSelect.value });
                    break;
                case mapSelect:
                    saveSettings({ mapId: mapSelect.value });
                    break;
                case setupSelect:
                    saveSettings({ setupLabel: setupSelect.value });
                    break;
                case floorSelect:
                    saveSettings({ floor: Number(floorSelect.value) });
                    break;
            }
        }
    });
}

function toggleSettingsPanel() {
    const panel = document.getElementById(CONFIG_PANEL_ID);
    if (panel && panel.style.display !== 'none') {
        api.ui.toggleConfigPanel(CONFIG_PANEL_ID);
        return;
    }
    createSettingsPanel().show();
}

// ============================================================================
// 12. SETTINGS MANAGEMENT
// ============================================================================

const DEFAULT_SETTINGS = {
    maxStamina: DEFAULT_MAX_STAMINA,
    minStamina: DEFAULT_MIN_STAMINA,
    action: DEFAULT_ACTION,
    mapId: DEFAULT_MAP_ID,
    setupLabel: DEFAULT_SETUP_LABEL,
    floor: DEFAULT_FLOOR
};

// Load settings
function loadSettings() {
    const saved = localStorage.getItem(`${MOD_ID}Settings`);
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            return { ...DEFAULT_SETTINGS, ...parsed };
        } catch (error) {
            console.error('[Stamina Optimizer] Error parsing settings:', error);
            return DEFAULT_SETTINGS;
        }
    }
    return DEFAULT_SETTINGS;
}

// Save changed settings, keeping the others
function saveSettings(changes) {
    try {
        localStorage.setItem(`${MOD_ID}Settings`, JSON.stringify({ ...loadSettings(), ...changes }));
        console.log('[Stamina Optimizer] Settings saved');
        logCurrentSettings('settings saved');
    } catch (error) {
        console.error('[Stamina Optimizer] Error saving settings:', error);
    }
}

// Log the effective settings (defaults merged with anything saved) plus automation state,
// so it's obvious from the console what threshold/action monitorStamina() is using.
function logCurrentSettings(context) {
    try {
        const settings = loadSettings();
        console.log(`[Stamina Optimizer] Settings (${context}):`, {
            automationEnabled: isAutomationEnabled === AUTOMATION_ENABLED,
            maxStamina: settings.maxStamina,
            minStamina: settings.minStamina,
            action: settings.action,
            mapId: settings.mapId,
            setupLabel: settings.setupLabel,
            floor: settings.floor,
            currentStamina: getCurrentStamina()
        });
    } catch (error) {
        console.error('[Stamina Optimizer] Error logging current settings:', error);
    }
}

// ============================================================================
// 13. AUTOMATION CONTROL
// ============================================================================

// Load automation state
function loadAutomationState() {
    const saved = localStorage.getItem(`${MOD_ID}AutomationEnabled`);
    if (saved !== null) {
        try {
            isAutomationEnabled = JSON.parse(saved);
            console.log('[Stamina Optimizer] Loaded automation state:', isAutomationEnabled);
        } catch (error) {
            console.error('[Stamina Optimizer] Error parsing automation state:', error);
            isAutomationEnabled = AUTOMATION_DISABLED;
        }
    }
}

// Save automation state
function saveAutomationState() {
    localStorage.setItem(`${MOD_ID}AutomationEnabled`, JSON.stringify(isAutomationEnabled));
    console.log('[Stamina Optimizer] Automation state saved');
}

// ============================================================================
// 14. INITIALIZATION
// ============================================================================

function init() {
    if (!api || !api.ui) {
        console.error('[Stamina Optimizer] API not available, cannot initialize');
        return;
    }
    if (window.ModCoordination) {
        window.ModCoordination.registerMod('Stamina Optimizer', {
            priority: 20,
            metadata: { description: 'Automatically manages stamina by starting/stopping gameplay' }
        });
    }
    loadAutomationState();
    logCurrentSettings('init');
    syncModCoordinationState();
    createButton();
    if (isAutomationEnabled) {
        startStaminaMonitoring();
        startAutoplayStateMonitoring();
        setupBestiaryRefillMonitoring();
    }
    
    console.log('[Stamina Optimizer] Initialized - waiting for shared boot-ready signal');

    // mod-coordination.mjs owns the single allModsLoaded listener + grace timer (and its
    // own 15s no-signal fallback) that used to be duplicated across five automation mods.
    if (window.ModCoordination) {
        staminaModsLoadedUnsubscribe = window.ModCoordination.onModsLoaded(() => {
            staminaModsLoadedUnsubscribe = null;
            console.log('[Stamina Optimizer] Received allModsLoaded signal');
            const timeout = setTimeout(() => {
                startAutomation();
                const index = otherTimeouts.indexOf(timeout);
                if (index > -1) otherTimeouts.splice(index, 1);
            }, 1500);
            otherTimeouts.push(timeout);
        });

        // When boot grace ends, force an immediate check instead of waiting for the next
        // player.subscribe event or the 60s safety poll — otherwise a room that's already
        // above maxStamina at boot (whose ready-timer never got armed, see
        // scheduleStaminaReadyTimeout) can sit idle for up to a minute before anything acts.
        staminaBootReadyUnsubscribe = window.ModCoordination.onReady(() => {
            staminaBootReadyUnsubscribe = null;
            isBootReady = true;
            console.log('[Stamina Optimizer] ✅ Boot ready - now allowing actions');
            logCurrentSettings('boot ready');
            void monitorStamina();
        });
    } else {
        isBootReady = true;
    }
}

// Start automation after all mods are loaded
function startAutomation() {
    console.log('[Stamina Optimizer] Starting automation after allModsLoaded signal');
    if (isAutomationEnabled) {
        updateButton();
    }
}

// Run initialization
init();

// ============================================================================
// 15. CLEANUP & EXPORTS
// ============================================================================

// Cleanup function — clears intervals, subscriptions, timers, and listeners
function cleanupStaminaOptimizer() {
    try {
        window.BAToast?.clearMod(t('mods.staminaOptimizer.modName'));
        isLifecycleActive = false;

        stopStaminaMonitoring();
        stopAutoplayStateMonitoring();

        stateFlagTimeouts.forEach(timeout => clearTimeout(timeout));
        stateFlagTimeouts = [];
        otherTimeouts.forEach(timeout => clearTimeout(timeout));
        otherTimeouts = [];

        if (autoplayStopCheckTimeout) {
            clearTimeout(autoplayStopCheckTimeout);
            autoplayStopCheckTimeout = null;
        }

        if (window.staminaOptimizerRefillInterval) {
            clearInterval(window.staminaOptimizerRefillInterval);
            window.staminaOptimizerRefillInterval = null;
        }

        if (isCurrentlyActive && wasInitiatedByMod) {
            stopAutoplay();
        } else if (window.AutoplayManager?.hasControl('Stamina Optimizer')) {
            releaseControlAndResetState();
        }

        api?.ui?.removeConfigPanel?.(CONFIG_PANEL_ID);

        if (staminaModsLoadedUnsubscribe) {
            staminaModsLoadedUnsubscribe();
            staminaModsLoadedUnsubscribe = null;
        }
        if (staminaBootReadyUnsubscribe) {
            staminaBootReadyUnsubscribe();
            staminaBootReadyUnsubscribe = null;
        }

        isStartingAutoplay = false;
        isStoppingAutoplay = false;
        isActionPending = false;
        functionRetryAttempts = 0;

        delete window.__staminaOptimizerLoaded;
        delete window.staminaOptimizerLastBoostedMapsTrigger;
        delete window.staminaOptimizerIsActive;

        if (api && api.ui && api.ui.removeButton) {
            api.ui.removeButton(BUTTON_ID);
        }

        if (window.ModCoordination) {
            window.ModCoordination.unregisterMod('Stamina Optimizer');
        }

        console.log('[Stamina Optimizer] Cleanup completed');
    } catch (error) {
        console.error('[Stamina Optimizer] Error during cleanup:', error);
    }
}

// Export functionality
if (typeof context !== 'undefined') {
    context.exports = {
        cleanup: cleanupStaminaOptimizer,
        isCurrentlyActive: () => isCurrentlyActive,
        updateConfig: (newConfig) => {
            console.log('[Stamina Optimizer] Config update received:', newConfig);
        }
    };
}

window.staminaOptimizerIsActive = () => isLifecycleActive && isCurrentlyActive;
