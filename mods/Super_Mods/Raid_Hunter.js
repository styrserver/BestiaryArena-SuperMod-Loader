// Raid Hunter Mod for Bestiary Arena
// Shared with the other automation mods (content/ba-shared.js)
const {
  getStaminaFromGameState,
  attachSettingsListRowHover,
  shouldPreferGameStateStamina,
  createStyledInput,
  createStyledButton,
  hasSavedSetup,
  readAutomatorConfig,
  isDocumentHidden,
  isElementVisible
} = window.BAAutomation;


// ============================================================================
// 1. CONSTANTS
// ============================================================================

const MOD_ID = 'raid-hunter';
const RAID_CLOCK_ID = `${MOD_ID}-raid-clock`;

// Key event constants and helper (align with Manual Runner)
const ESC_KEY_EVENT_INIT = {
    key: 'Escape',
    code: 'Escape',
    keyCode: 27,
    which: 27,
    bubbles: true,
    cancelable: true
};
function dispatchEsc() {
    try { document.dispatchEvent(new KeyboardEvent('keydown', ESC_KEY_EVENT_INIT)); } catch (_) {}
}

// Default settings
// Fixed start delay — same contract as BBM / Better Tasker / Awaken Farmer / Stamina Optimizer
const DEFAULT_START_DELAY = 3; // seconds

// Automation state
const AUTOMATION_ENABLED = true;
const AUTOMATION_DISABLED = false;

// Timing constants - Standardized across all mods
const NAVIGATION_DELAY = 500;           // Reduced from 1000ms for faster response
const AUTO_SETUP_DELAY = 800;          // New standardized delay
const AUTOPLAY_SETUP_DELAY = 500;      // New standardized delay
const AUTOMATION_CHECK_DELAY = 300;    // Reduced from 1000ms for faster response
const BESTIARY_INTEGRATION_DELAY = 300; // Reduced from 500ms for faster response
const BESTIARY_RETRY_DELAY = 1500;     // Reduced from 2000ms for faster response
const BESTIARY_INIT_WAIT = 2000;       // New standardized delay (was missing)

// Raid Hunter specific constants (not standardized)
const RAID_CLOCK_UPDATE_INTERVAL = 1000;
const RAID_FAILURE_RETRY_DELAY = 5000;
const NEXT_RAID_DELAY = 2000;
const QUEST_BUTTON_VALIDATION_INTERVAL = 30000;
const MODAL_OPEN_DELAY = 1000;

// User-configurable delays (start delay constants declared above)
const DEFAULT_STAMINA_COST = 30;
const STAMINA_REGEN_MS = 60000;
const STAMINA_TOOLTIP_SELECTOR =
    '[role="tooltip"] img[alt="stamina"], [data-state="instant-open"] img[alt="stamina"]';
const STAMINA_READY_TIMER_MAX_MS = 5 * 60 * 1000;
const STAMINA_SAFETY_POLL_MS = STAMINA_REGEN_MS;
const ROOM_NAV_POLL_MS = 100;
const ROOM_NAV_TIMEOUT_MS = 8000;
const ROOM_NAV_TIMEOUT_HIDDEN_MS = 20000;
const DOM_ACTION_RETRY_DELAY_MS = 500;
const DOM_ACTION_RETRY_DELAY_HIDDEN_MS = 1000;
const DOM_ACTION_MAX_ATTEMPTS = 5;
const DOM_ACTION_MAX_ATTEMPTS_HIDDEN = 40;
const RAID_END_CHECK_INTERVAL = 30000;

// Count
const MAX_RETRY_ATTEMPTS = 3;

// Priority levels for raid processing (matches user-facing tooltip: High/Medium/Low)
const RAID_PRIORITY = {
    HIGH: 1,    // High Priority - Highest priority, never yields
    MEDIUM: 2,  // Medium Priority - Yields to High Priority, never yields to Better Tasker
    LOW: 3       // Low Priority - Yields to Medium/High Priority and Better Tasker when active
};

// Colors
const COLOR_ACCENT = '#ffe066';
const COLOR_WHITE = '#fff';
const COLOR_GRAY = '#888';
const COLOR_RED = '#ff6b6b';
const COLOR_YELLOW = '#ffd93d';
const COLOR_GREEN = '#22c55e';
const COLOR_DARK_GREEN = '#16a34a';
const COLOR_DARK_GRAY = '#333';
const COLOR_BORDER = '#444';
const COLOR_BORDER_DARK = '#555';
const COLOR_SUCCESS = '#4ade80';

/** Vanilla quest nav icon (fallback when originalState was never captured). */
const DEFAULT_QUEST_ICON_SRC = 'https://bestiaryarena.com/assets/icons/quest.png';

// Helper function for automation state checks
function isAutomationActive() {
    return isAutomationEnabled === AUTOMATION_ENABLED;
}

// Priority conversion helpers (maps user-facing strings to internal constants)
function priorityStringToNumber(priorityString) {
    const p = (priorityString || 'low').toLowerCase();
    if (p === 'high') return RAID_PRIORITY.HIGH;
    if (p === 'medium') return RAID_PRIORITY.MEDIUM;
    if (p === 'low') return RAID_PRIORITY.LOW;
    return RAID_PRIORITY.LOW; // Default to low
}

function getPriorityLabel(priorityNumber, detailed = false) {
    if (priorityNumber === RAID_PRIORITY.HIGH) return 'HIGH';
    if (priorityNumber === RAID_PRIORITY.MEDIUM) return detailed ? 'MEDIUM (Medium Priority)' : 'MEDIUM';
    if (priorityNumber === RAID_PRIORITY.LOW) return 'LOW';
    return 'UNKNOWN';
}

// Helper function to get raid priority
function getRaidPriority(raidName) {
    try {
        const settings = loadSettings();
        const raidPriorities = settings.raidPriorities || {};
        const defaultPriorityString = isStaticRaidEventName(raidName) ? 'medium' : 'high';
        const priorityString = raidPriorities[raidName] || defaultPriorityString;
        return priorityStringToNumber(priorityString);
    } catch (_) {
        // Default: static raids = MEDIUM, dynamic events = LOW
        return isStaticRaidEventName(raidName) ? RAID_PRIORITY.MEDIUM : RAID_PRIORITY.HIGH;
    }
}

/**
 * Get the setup method for a specific raid
 * If per-raid setting is "default", uses global setupMethod
 * @param {string} raidName - Name of the raid
 * @returns {string} The setup method to use
 */
function getRaidSetupMethod(raidName) {
    try {
        const settings = loadSettings();
        const raidSettings = settings.raidSettings || {};
        const own = raidSettings[raidName]?.setupMethod;
        // "default" (or a per-raid setup that was deleted since) uses the global setting; a deleted global
        // setup uses Auto-setup.
        return resolveSetupOption(own !== 'default' ? own : null, settings.setupMethod);
    } catch (error) {
        console.error('[Raid Hunter] Error getting raid setup method:', error);
        return 'Auto-setup';
    }
}

/**
 * Get the autoRefillStamina setting for a specific raid (per-raid boolean)
 * @param {string} raidName - Name of the raid
 * @returns {boolean} True if autoRefillStamina is enabled for this raid
 */
function getRaidAutoRefillStamina(raidName) {
    try {
        const settings = loadSettings();
        const raidSettings = settings.raidSettings || {};
        const raidSetting = raidSettings[raidName];
        if (raidSetting && raidSetting.hasOwnProperty('autoRefillStamina')) {
            return raidSetting.autoRefillStamina === true;
        }
        // No per-raid override: inherit the global default
        return settings.autoRefillStamina === true;
    } catch (error) {
        console.error('[Raid Hunter] Error getting raid autoRefillStamina:', error);
        return false;
    }
}

/**
 * Check if a raid has custom per-raid settings
 * @param {string} raidName - Name of the raid
 * @returns {boolean} True if the raid has custom settings
 */
function hasRaidCustomSettings(raidName) {
    try {
        const settings = loadSettings();
        const raidSettings = settings.raidSettings || {};
        const raidSetting = raidSettings[raidName];
        if (!raidSetting) {
            return false;
        }
        // Check if autoRefillStamina is explicitly set (not default)
        // or if setupMethod is set and not 'default'
        return raidSetting.hasOwnProperty('autoRefillStamina') || 
               (raidSetting.setupMethod && raidSetting.setupMethod !== 'default');
    } catch (error) {
        console.error('[Raid Hunter] Error checking raid custom settings:', error);
        return false;
    }
}

// Track if all mods have finished loading
let allModsLoaded = false;

// Helper function to check if raid processing can proceed based on priority
function canProcessRaidWithPriority(raidPriority, context = 'raid processing') {
    // Use coordination system if available
    if (window.ModCoordination) {
        const canRun = window.ModCoordination.canModRun('Raid Hunter', [
            'Board Analyzer',
            'Manual Runner',
            'Battle Helper'
            // Note: Stamina Optimizer check removed - it only blocks when enabling autoplay, not during navigation
        ]);
        if (!canRun) {
            console.log(`[Raid Hunter] Cannot run during ${context} - blocked by higher priority mod`);
            return false;
        }
    } else {
        // Manual Runner coordination: pause while Manual Runner runs
        if (window.ModCoordination?.isModActive('Manual Runner')) {
            console.log(`[Raid Hunter] Manual Runner running during ${context} - skipping`);
            return false;
        }
        // Board Analyzer always blocks (highest priority system task)
        if (isBoardAnalyzerRunning) {
            console.log(`[Raid Hunter] Board Analyzer running during ${context} - skipping`);
            return false;
        }
    }
    
    // Automation must be enabled
    if (!isAutomationActive()) {
        console.log(`[Raid Hunter] Automation disabled during ${context} - skipping`);
        return false;
    }
    
    // High and Medium priority raids always proceed (do not yield to Better Tasker)
    if (raidPriority === RAID_PRIORITY.HIGH || raidPriority === RAID_PRIORITY.MEDIUM) {
        return true;
    }
    
    // Low priority raids yield to Better Tasker
    if (raidPriority === RAID_PRIORITY.LOW) {
        const betterTaskerState = window.betterTaskerState;
        
        // Check if Better Tasker is in "New Task+" mode - if so, allow low priority raids to proceed
        if (betterTaskerState && betterTaskerState.taskerState === 'new_task_only') {
            console.log(`[Raid Hunter] Better Tasker is in "New Task+" mode - low priority raid can proceed`);
            return true;
        }
        
        // Otherwise, check if Better Tasker is actively doing full automation (excluding "New Task+" mode)
        if (betterTaskerState && betterTaskerState.taskerState === 'enabled') {
            // Check for active task operations only in full automation mode
            if (betterTaskerState.hasActiveTask === true || 
                betterTaskerState.taskHuntingOngoing === true ||
                betterTaskerState.taskOperationInProgress === true ||
                betterTaskerState.pendingTaskCompletion === true) {
                console.log(`[Raid Hunter] Better Tasker is active (full automation) - low priority raid waiting`);
                return false;
            }
        }
        
        // Also check AutoplayManager owner for full automation mode only
        if (betterTaskerState && betterTaskerState.taskerState === 'enabled') {
            if (window.AutoplayManager?.getCurrentOwner && 
                window.AutoplayManager.getCurrentOwner() === 'Better Tasker') {
                console.log(`[Raid Hunter] Better Tasker has autoplay control (full automation) - low priority raid waiting`);
                return false;
            }
        }
        
        // Better Tasker not blocking - low priority raid can proceed
        console.log(`[Raid Hunter] Better Tasker not blocking - low priority raid can proceed`);
        return true;
    }
    
    return true;
}

// Helper function to check if raid processing can proceed
function canProcessRaid(context = 'raid processing') {
    if (window.ModCoordination?.isModActive('Manual Runner')) {
        console.log(`[Raid Hunter] Manual Runner running during ${context} - skipping`);
        return false;
    }
    if (isBoardAnalyzerRunning) {
        console.log(`[Raid Hunter] Board Analyzer running during ${context} - skipping`);
        return false;
    }
    if (!isAutomationActive()) {
        console.log(`[Raid Hunter] Automation disabled during ${context} - skipping`);
        return false;
    }
    return true;
}

// Get current floor (0-15)
function getCurrentFloor() {
    try {
        const currentFloor = globalThis.state.board.get().context.floor;
        if (typeof currentFloor === 'number' && currentFloor >= 0 && currentFloor <= 15) {
            return currentFloor;
        }
        console.warn('[Raid Hunter] Invalid floor value:', currentFloor);
        return 0;
    } catch (error) {
        console.error('[Raid Hunter] Error getting current floor:', error);
        return 0;
    }
}

// Detect victory/defeat from serverResults (similar to Hunt Analyzer)
async function detectVictoryDefeat() {
    try {
        // Wait for serverResults to be available (retry with increasing delays)
        let serverResults = null;
        const maxRetries = 10;
        const initialDelay = 200;
        
        for (let attempt = 0; attempt < maxRetries; attempt++) {
            const delay = initialDelay + (attempt * 200); // 200ms, 400ms, 600ms, etc.
            await new Promise(resolve => setTimeout(resolve, delay));
            
            // Check board context for serverResults (like Hunt Analyzer)
            const boardContext = globalThis.state?.board?.getSnapshot?.()?.context;
            serverResults = boardContext?.serverResults;
            
            // Check if we have valid serverResults with rewardScreen
            if (serverResults?.rewardScreen && typeof serverResults.seed !== 'undefined') {
                console.log(`[Raid Hunter] Found serverResults on attempt ${attempt + 1}`);
                break;
            }
            
            if (attempt < maxRetries - 1) {
                console.log(`[Raid Hunter] Waiting for serverResults... (attempt ${attempt + 1}/${maxRetries})`);
            }
        }
        
        // Use serverResults.rewardScreen.victory as authoritative (like Hunt Analyzer)
        if (serverResults?.rewardScreen) {
            const isVictory = serverResults.rewardScreen.victory === true;
            console.log(`[Raid Hunter] Victory detection from serverResults.rewardScreen.victory: ${isVictory}`);
            return isVictory;
        }
        
        // Fallback: check gameTimer context
        const gameTimerContext = globalThis.state?.gameTimer?.getSnapshot?.()?.context;
        const gameState = gameTimerContext?.state;
        const isVictory = gameState === 'victory';
        console.log(`[Raid Hunter] No serverResults available, using gameState fallback: ${gameState} (victory: ${isVictory})`);
        return isVictory;
    } catch (error) {
        console.error('[Raid Hunter] Error detecting victory/defeat:', error);
        // Default to defeat on error to be safe
        return false;
    }
}

// Yield LOW priority raid when Better Tasker is actively tasking (full automation mode)
function tryYieldLowPriorityRaidToBetterTasker(reason = 'Better Tasker active') {
    if (!isCurrentlyRaiding || !currentRaidInfo || currentRaidInfo.priority !== RAID_PRIORITY.LOW) {
        return false;
    }

    const betterTaskerState = window.betterTaskerState;
    if (!betterTaskerState || betterTaskerState.taskerState !== 'enabled') {
        return false;
    }

    const taskerActive = betterTaskerState.hasActiveTask === true ||
        betterTaskerState.taskHuntingOngoing === true ||
        betterTaskerState.taskOperationInProgress === true ||
        betterTaskerState.pendingTaskCompletion === true ||
        window.AutoplayManager?.getCurrentOwner?.() === 'Better Tasker';

    if (!taskerActive) {
        return false;
    }

    console.log(`[Raid Hunter] ${reason} - LOW priority raid yielding to Better Tasker`);
    const currentOwner = window.AutoplayManager?.getCurrentOwner?.();
    if (currentOwner === 'Raid Hunter') {
        try {
            const boardContext = globalThis.state.board.getSnapshot().context;
            if (boardContext.mode === 'autoplay') {
                globalThis.state.board.send({ type: 'setPlayMode', mode: 'manual' });
                console.log('[Raid Hunter] Switched to manual mode (yielding to Better Tasker)');
            }
        } catch (error) {
            console.error('[Raid Hunter] Error switching to manual mode while yielding:', error);
        }
        window.AutoplayManager.releaseControl('Raid Hunter');
    }
    if (window.QuestButtonManager?.getCurrentOwner?.() === 'Raid Hunter') {
        window.QuestButtonManager.releaseControl('Raid Hunter');
    }
    cancelCurrentRaid(`Better Tasker active - LOW priority raid yields (${reason})`);
    return true;
}

// Helper function to cancel current raid and cleanup
function cancelCurrentRaid(reason = 'unknown') {
    console.log(`[Raid Hunter] Cancelling raid: ${reason}`);
    isCurrentlyRaiding = false;
    currentRaidInfo = null;
    
    // Update coordination system state
    if (window.ModCoordination) {
        window.ModCoordination.updateModState('Raid Hunter', { active: false });
    }
    
    performRaidCleanup();
}

// Helper function to perform standard raid cleanup (quest button, monitoring stops)
function performRaidCleanup() {
    releaseRaidResources();
    
    // Hand autoplay + quest button back, or Better Tasker / Automator / Awaken Farmer stay locked
    // out until a page reload (which is skipped when auto-reload is off or a game is running).
    try {
        if (window.AutoplayManager?.getCurrentOwner?.() === 'Raid Hunter') {
            if (globalThis.state?.board?.getSnapshot?.()?.context?.mode === 'autoplay') {
                globalThis.state.board.send({ type: 'setPlayMode', mode: 'manual' });
            }
            window.AutoplayManager.releaseControl('Raid Hunter');
        }
        window.QuestButtonManager?.releaseControl?.('Raid Hunter');
    } catch (error) {
        console.error('[Raid Hunter] Error releasing control after raid:', error);
    }
    restoreQuestButtonAppearance();
    stopAutoplayStateMonitoring();
    stopQuestButtonValidation();
    stopStaminaTooltipMonitoring();
    
    // Don't stop auto floor monitoring if we're still on the raid map and in auto floor mode
    // This allows floor switching to continue even if raid state is reset
    const boardContext = globalThis.state?.board?.getSnapshot?.()?.context;
    const currentRoomId = boardContext?.selectedMap?.selectedRoom?.id || boardContext?.selectedMap?.roomId;
    const raidState = globalThis.state?.raids?.getSnapshot?.();
    const currentRaidList = raidState?.context?.list || [];
    const stillOnRaidMap = currentRaidList.some(raid => raid.roomId === currentRoomId);
    
    if (stillOnRaidMap && currentRoomId) {
        const raidName = getEventNameForRoomId(currentRoomId);
        if (raidName) {
            const settings = loadSettings();
            const raidFloors = settings.raidFloors || {};
            if (isAutoFloorMode(raidFloors[raidName])) {
                console.log('[Raid Hunter] Keeping auto floor monitoring active - still on raid map with auto floor mode');
                return; // Don't stop auto floor monitoring
            }
        }
    }
    
    // Stop auto floor monitoring if we're not on a raid map or not in auto floor mode
    stopAutoFloorGameEndMonitoring();
}

// Helper function to sort raid queue by priority and expiration time
function sortRaidQueue() {
    raidQueue.sort((a, b) => {
        if (a.priority !== b.priority) {
            return a.priority - b.priority;
        }
        // If priorities are equal, sort by time remaining (earliest expiring first)
        return a.expiresAt - b.expiresAt;
    });
}

// Helper function to validate raid exists in game state
function validateRaidExists(raid) {
    try {
        const raidState = globalThis.state?.raids?.getSnapshot?.();
        const currentRaidList = raidState?.context?.list || [];
        return currentRaidList.some(r => r.roomId === raid.roomId);
    } catch (error) {
        console.error('[Raid Hunter] Error validating raid existence:', error);
        return false; // Fail-safe: return false on error
    }
}

// Helper function to skip invalid raid and retry next one
function skipInvalidRaidAndRetry(reason, allowInterrupt = false) {
    raidQueue.shift();
    if (raidQueue.length > 0) {
        console.log(`[Raid Hunter] ${reason} - trying next raid in queue`);
        setTimeout(() => processNextRaid(allowInterrupt), 500);
    }
}

// Event raids are only shown in the Raid map list while one is running. The game itself says which raid
// rooms are events: an event unlocks on a seasonal quest-log flag (halloween, xmas, wc, ...), a permanent
// raid on progress only (mapsDatabase.isDynamicEventMap / getEventRaidSetIds read that live). Events are
// released as a set: while any map of a set is running, all of its maps are listed, so they can be set up
// in advance.
let roomIdByNameSource = null;
let roomIdByName = null;
function getRoomIdForRaidName(raidName) {
    const names = globalThis.state?.utils?.ROOM_NAME;
    if (!names) return null;
    if (roomIdByNameSource !== names) { // built once per game-data object
        roomIdByNameSource = names;
        roomIdByName = new Map(Object.entries(names).map(([id, name]) => [name, id]));
    }
    return roomIdByName.get(raidName) || null;
}

function getRaidEventSetNames(raidName) {
    const names = globalThis.state?.utils?.ROOM_NAME || {};
    const roomId = getRoomIdForRaidName(raidName);
    const ids = roomId ? globalThis.mapsDatabase?.getEventRaidSetIds?.(roomId) : null;
    const setNames = (ids || []).map((id) => names[id]).filter(Boolean);
    return setNames.length ? setNames : [raidName];
}

// Live accessors — always read from maps-database (do not snapshot at load time).
function getEventToRoomMapping() {
    return globalThis.mapsDatabase?.EVENT_TO_ROOM_MAPPING || {};
}

function getStaticRaidEventNames() {
    return Object.keys(getEventToRoomMapping());
}

// Permanent raid = not an event. Live from the game's room data; the static list is only the fallback
// for a name the game does not know (or before its data is ready).
function isStaticRaidEventName(raidName) {
    if (!raidName) return false;
    const roomId = getRoomIdForRaidName(raidName);
    const db = globalThis.mapsDatabase;
    if (roomId && db?.isRaid?.(roomId) && db.getEventFlag?.(roomId) !== undefined && typeof db.isDynamicEventMap === 'function') {
        return !db.isDynamicEventMap(roomId);
    }
    return Object.prototype.hasOwnProperty.call(getEventToRoomMapping(), raidName);
}

// ============================================================================
// 1.1. STAMINA MONITORING FUNCTIONS
// ============================================================================

// Stamina tooltip monitoring state
let staminaTooltipObserver = null;
let staminaRecoveryCallback = null;
let staminaRecoveryReadyTimer = null;
let staminaRecoverySafetyTimer = null;
let staminaRecoveryPlayerUnsub = null;
let staminaRecoveryVisibilityHandler = null;
let staminaDepletionObserver = null;
let staminaDepletionPlayerUnsub = null;
let staminaDepletionSafetyTimer = null;
let staminaDepletionWatchGen = 0;

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Estimate ms until natural regen reaches `needed` using staminaWillBeFullAt.
 * Potions are detected via player.subscribe (not this timer).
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
    if (String(getCurrentRoomId()) === String(roomId)) {
        return true;
    }

    const timeoutMs = isDocumentHidden() ? ROOM_NAV_TIMEOUT_HIDDEN_MS : ROOM_NAV_TIMEOUT_MS;
    const pollMs = isDocumentHidden() ? Math.max(ROOM_NAV_POLL_MS, 250) : ROOM_NAV_POLL_MS;
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
        await sleep(pollMs);
        if (String(getCurrentRoomId()) === String(roomId)) {
            return true;
        }
    }

    const matched = String(getCurrentRoomId()) === String(roomId);
    if (!matched) {
        console.log(
            `[Raid Hunter] Room selection timeout (hidden=${isDocumentHidden()}): wanted ${roomId}, got ${getCurrentRoomId()}`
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
                console.log(`[Raid Hunter] Found ${label} on attempt ${attempt}/${maxAttempts}`);
            }
            return button;
        }
        if (attempt < maxAttempts) {
            await sleep(delayMs);
        }
    }

    console.log(`[Raid Hunter] ${label} not found after ${maxAttempts} attempts (hidden=${hidden})`);
    return null;
}

/**
 * Calculate current stamina using game state API when possible
 * @returns {number} Current stamina amount
 */
function getCurrentStamina() {
    try {
        const fromApi = getStaminaFromGameState();
        if (fromApi !== null) {
            return fromApi;
        }

        const elStamina = document.querySelector('[title="Stamina"]');
        if (!elStamina) {
            console.log('[Raid Hunter] Stamina element not found');
            return 0;
        }
        
        const staminaElement = elStamina.querySelector('span span');
        if (!staminaElement) {
            console.log('[Raid Hunter] Stamina text element not found');
            return 0;
        }
        
        const stamina = Number(staminaElement.textContent);
        return Number.isFinite(stamina) ? stamina : 0;
    } catch (error) {
        console.error('[Raid Hunter] Error reading stamina:', error);
        return 0;
    }
}

/**
 * Get stamina cost for current map from game API
 * @returns {number} Stamina cost (defaults to DEFAULT_STAMINA_COST if unknown)
 */
function getCurrentMapStaminaCost() {
    try {
        const boardContext = globalThis.state?.board?.getSnapshot()?.context;
        const selectedRoom = boardContext?.selectedMap?.selectedRoom;
        
        if (selectedRoom && selectedRoom.staminaCost) {
            return selectedRoom.staminaCost;
        }
        
        return DEFAULT_STAMINA_COST;
    } catch (error) {
        console.error('[Raid Hunter] Error getting stamina cost:', error);
        return DEFAULT_STAMINA_COST;
    }
}

/**
 * Check if stamina tooltip is visible (insufficient stamina indicator)
 * @returns {Object} { insufficient: boolean, cost: number }
 */
function hasInsufficientStamina() {
    const cost = getCurrentMapStaminaCost();

    if (isDocumentHidden() || shouldPreferGameStateStamina()) {
        const current = getCurrentStamina();
        const insufficient = current < cost;
        if (insufficient) {
            console.log(
                `[Raid Hunter] ${isDocumentHidden() ? 'Background' : 'Game State'} stamina check: Insufficient (${current}/${cost})`
            );
        }
        return { insufficient, cost };
    }

    // Look for stamina tooltip (icon-based, language-independent)
    const staminaTooltip = document.querySelector(STAMINA_TOOLTIP_SELECTOR);
    
    if (staminaTooltip) {
        // Found stamina icon in tooltip = insufficient stamina
        console.log(`[Raid Hunter] Tooltip check: Insufficient (needs ${cost})`);
        return { insufficient: true, cost };
    }
    
    // No tooltip = sufficient stamina (trust the game)
    return { insufficient: false, cost };
}

function clearStaminaDepletionWatchers() {
    staminaDepletionWatchGen += 1;
    if (staminaDepletionObserver) {
        staminaDepletionObserver.disconnect();
        staminaDepletionObserver = null;
    }
    if (staminaDepletionPlayerUnsub) {
        try {
            if (typeof staminaDepletionPlayerUnsub === 'function') staminaDepletionPlayerUnsub();
            else if (typeof staminaDepletionPlayerUnsub.unsubscribe === 'function') staminaDepletionPlayerUnsub.unsubscribe();
        } catch (_) { /* ignore */ }
        staminaDepletionPlayerUnsub = null;
    }
    if (staminaDepletionSafetyTimer) {
        clearInterval(staminaDepletionSafetyTimer);
        staminaDepletionSafetyTimer = null;
    }
    if (window.raidHunterDepletionInterval) {
        clearInterval(window.raidHunterDepletionInterval);
        window.raidHunterDepletionInterval = null;
    }
}

/**
 * Schedule/subscribe stamina recovery monitoring.
 * @param {Function} onRecovered - Callback when stamina recovers
 * @param {number} requiredStamina - Stamina cost for this map (optional for continuous monitoring)
 */
function startStaminaTooltipMonitoring(onRecovered, requiredStamina = null) {
    stopStaminaTooltipMonitoring();

    console.log('[Raid Hunter] Starting stamina recovery monitoring...');
    staminaRecoveryCallback = onRecovered;
    let hasStaminaIssue = true;
    const needed = requiredStamina != null ? requiredStamina : null;
    let lastLoggedStamina = null;

    const invokeCallback = (callback) => {
        if (typeof callback !== 'function') return;
        if (isPageVisibilityTransitioning) {
            console.log('[Raid Hunter] Skipping stamina recovery callback - page visibility transition in progress');
            startStaminaTooltipMonitoring(callback, requiredStamina);
            return;
        }
        callback();
    };

    const finishRecovered = (reason) => {
        if (!hasStaminaIssue) return;
        if (isPageVisibilityTransitioning) return;
        hasStaminaIssue = false;
        const currentStamina = getCurrentStamina();
        console.log(`[Raid Hunter] ✅ STAMINA RECOVERED (${reason}) - current: ${currentStamina}`);
        const callback = staminaRecoveryCallback;
        stopStaminaTooltipMonitoring();
        invokeCallback(callback);
    };

    const isRecovered = () => {
        if (isPageVisibilityTransitioning) return false;
        const currentStamina = getCurrentStamina();
        const preferApi = isDocumentHidden() || shouldPreferGameStateStamina();
        const apiRecovered = needed != null && currentStamina >= needed;
        if (preferApi) {
            if (!apiRecovered) {
                hasStaminaIssue = true;
                return false;
            }
            return hasStaminaIssue;
        }
        const tooltipStillExists = document.querySelector(STAMINA_TOOLTIP_SELECTOR);
        return !tooltipStillExists && hasStaminaIssue;
    };

    const logProgress = (force = false) => {
        if (needed == null) return;
        const currentStamina = getCurrentStamina();
        if (!force && currentStamina === lastLoggedStamina) return;
        lastLoggedStamina = currentStamina;
        const timeRemaining = Math.max(0, needed - currentStamina);
        console.log(
            `[Raid Hunter] Waiting for stamina (${currentStamina}/${needed}) - ~${timeRemaining} min remaining`
        );
    };

    const scheduleReadyTimeout = () => {
        if (needed == null) return;
        if (staminaRecoveryReadyTimer) {
            clearTimeout(staminaRecoveryReadyTimer);
            staminaRecoveryReadyTimer = null;
        }
        const msUntilReady = estimateMsUntilStamina(needed);
        const delay = Math.min(Math.max(msUntilReady + 500, 250), STAMINA_READY_TIMER_MAX_MS);
        staminaRecoveryReadyTimer = setTimeout(() => {
            staminaRecoveryReadyTimer = null;
            if (isRecovered()) {
                finishRecovered(
                    isDocumentHidden() || shouldPreferGameStateStamina() ? 'schedule, game state' : 'schedule'
                );
                return;
            }
            logProgress(true);
            scheduleReadyTimeout();
        }, delay);
    };

    const onPlayerOrSafety = (reason) => {
        if (isPageVisibilityTransitioning) return;
        if (isRecovered()) {
            finishRecovered(reason);
            return;
        }
        logProgress(false);
        scheduleReadyTimeout();
    };

    logProgress(true);
    scheduleReadyTimeout();

    try {
        const player = globalThis.state?.player;
        if (player && typeof player.subscribe === 'function') {
            staminaRecoveryPlayerUnsub = player.subscribe(() => onPlayerOrSafety('player state / potion'));
        }
    } catch (_) { /* ignore */ }

    staminaRecoverySafetyTimer = setInterval(() => onPlayerOrSafety('safety'), STAMINA_SAFETY_POLL_MS);

    staminaRecoveryVisibilityHandler = () => {
        if (!document.hidden) onPlayerOrSafety('visibility');
    };
    document.addEventListener('visibilitychange', staminaRecoveryVisibilityHandler);

    staminaTooltipObserver = new MutationObserver((mutations) => {
        if (isPageVisibilityTransitioning) return;
        for (const mutation of mutations) {
            mutation.removedNodes.forEach((node) => {
                if (node.nodeType !== Node.ELEMENT_NODE) return;
                const wasStaminaTooltip =
                    (node.matches?.('[role="tooltip"]') || node.matches?.('[data-state="instant-open"]')) &&
                    node.querySelector?.('img[alt="stamina"]');
                if (wasStaminaTooltip && hasStaminaIssue) {
                    finishRecovered('tooltip removed');
                }
            });
        }
    });
    staminaTooltipObserver.observe(document.body, { childList: true, subtree: true });

    console.log('[Raid Hunter] Stamina monitoring active (schedule + player subscribe + tooltip)');
}

/**
 * Stop stamina recovery / depletion monitoring
 */
function stopStaminaTooltipMonitoring() {
    if (staminaRecoveryReadyTimer) {
        clearTimeout(staminaRecoveryReadyTimer);
        staminaRecoveryReadyTimer = null;
    }
    if (staminaRecoverySafetyTimer) {
        clearInterval(staminaRecoverySafetyTimer);
        staminaRecoverySafetyTimer = null;
    }
    if (staminaRecoveryPlayerUnsub) {
        try {
            if (typeof staminaRecoveryPlayerUnsub === 'function') staminaRecoveryPlayerUnsub();
            else if (typeof staminaRecoveryPlayerUnsub.unsubscribe === 'function') staminaRecoveryPlayerUnsub.unsubscribe();
        } catch (_) { /* ignore */ }
        staminaRecoveryPlayerUnsub = null;
    }
    if (staminaRecoveryVisibilityHandler) {
        document.removeEventListener('visibilitychange', staminaRecoveryVisibilityHandler);
        staminaRecoveryVisibilityHandler = null;
    }
    if (window.raidHunterStaminaInterval) {
        clearInterval(window.raidHunterStaminaInterval);
        window.raidHunterStaminaInterval = null;
    }

    clearStaminaDepletionWatchers();

    if (staminaTooltipObserver) {
        staminaTooltipObserver.disconnect();
        staminaTooltipObserver = null;
    }
    staminaRecoveryCallback = null;

    console.log('[Raid Hunter] Stamina monitoring stopped');
}

function watchStaminaDepletion(onDepleted) {
    clearStaminaDepletionWatchers();
    const watchGen = staminaDepletionWatchGen;

    const staminaCheck = hasInsufficientStamina();
    if (staminaCheck.insufficient) {
        console.log('[Raid Hunter] Stamina already depleted - starting recovery monitoring');
        onDepleted();
        return;
    }

    let depleted = false;
    const cost = staminaCheck.cost || DEFAULT_STAMINA_COST;
    const isCurrentWatch = () => watchGen === staminaDepletionWatchGen;

    const triggerDepleted = () => {
        if (!isCurrentWatch() || depleted) return;
        if (!isAutomationActive() || !isCurrentlyRaiding) {
            clearStaminaDepletionWatchers();
            return;
        }
        depleted = true;
        clearStaminaDepletionWatchers();
        console.log('[Raid Hunter] Stamina depleted during autoplay - starting recovery monitoring');
        onDepleted();
    };

    const checkDepleted = () => {
        if (!isCurrentWatch()) return;
        if (!isAutomationActive() || !isCurrentlyRaiding) {
            clearStaminaDepletionWatchers();
            return;
        }
        if (hasInsufficientStamina().insufficient) {
            triggerDepleted();
            return;
        }
        if (isDocumentHidden() && getCurrentStamina() < cost) {
            triggerDepleted();
        }
    };

    staminaDepletionObserver = new MutationObserver((mutations) => {
        if (!isCurrentWatch()) return;
        for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
                if (node.nodeType !== Node.ELEMENT_NODE) continue;
                if (node.matches?.(STAMINA_TOOLTIP_SELECTOR) || node.querySelector?.(STAMINA_TOOLTIP_SELECTOR)) {
                    triggerDepleted();
                    return;
                }
            }
        }
    });
    staminaDepletionObserver.observe(document.body, { childList: true, subtree: true });

    try {
        const player = globalThis.state?.player;
        if (player && typeof player.subscribe === 'function') {
            staminaDepletionPlayerUnsub = player.subscribe(() => checkDepleted());
        }
    } catch (_) { /* ignore */ }

    staminaDepletionSafetyTimer = setInterval(checkDepleted, STAMINA_SAFETY_POLL_MS);
    window.raidHunterDepletionInterval = staminaDepletionSafetyTimer;
}

// Create continuous stamina monitoring callback
function createStaminaMonitoringCallback(logPrefix, successMessage) {
    return () => {
        console.log(`[Raid Hunter] ${logPrefix}`);

        // Check if still valid to continue
        if (!isAutomationActive() || !isCurrentlyRaiding) {
            console.log('[Raid Hunter] Raid cancelled during stamina wait');
            stopStaminaTooltipMonitoring();
            return;
        }

        // Check if user is still on correct raid map
        if (!isOnCorrectRaidMap()) {
            console.log('[Raid Hunter] User changed map - stopping stamina monitoring');
            stopStaminaTooltipMonitoring();
            handleRaidFailure('User changed map during stamina wait');
            return;
        }

        // Check if autoplay session is actually running (not just mode enabled)
        const boardContext = globalThis.state.board.getSnapshot().context;
        const isAutoplayMode = boardContext.mode === 'autoplay';
        const isAutoplaySessionRunning = boardContext.isRunning || boardContext.autoplayRunning;

        if (isAutoplayMode && isAutoplaySessionRunning) {
            // Autoplay session is actually running - just continue monitoring
            console.log('[Raid Hunter] Autoplay session running - continuing stamina monitoring');
            const requiredStamina = getCurrentMapStaminaCost();
            const callback = createStaminaMonitoringCallback(logPrefix, successMessage);
            startStaminaTooltipMonitoring(callback, requiredStamina);
        } else {
            // Autoplay session is not running - need to click Start button
            console.log('[Raid Hunter] Autoplay session not running - clicking Start button');

            // Wait if page is transitioning (visibility change in progress)
            if (isPageVisibilityTransitioning) {
                console.log('[Raid Hunter] Page visibility transition in progress - waiting before clicking Start');
                setTimeout(() => {
                    // Retry the callback after transition completes
                    const callback = createStaminaMonitoringCallback(logPrefix, successMessage);
                    callback();
                }, 2500); // Wait slightly longer than transition flag
                return;
            }

            // Find and click Start button with retry logic
            const tryClickStart = (retries = 3, delay = 500) => {
                const startButton = findButtonByText('Start');
                if (!startButton) {
                    if (retries > 0) {
                        console.log(`[Raid Hunter] Start button not found - retrying in ${delay}ms (${retries} retries left)`);
                        setTimeout(() => tryClickStart(retries - 1, delay), delay);
                    } else {
                        console.log('[Raid Hunter] Start button not found after stamina recovery (all retries exhausted)');
                        // Don't cancel raid - just restart monitoring in case button appears later
                        const callback = createStaminaMonitoringCallback(logPrefix, successMessage);
                        startStaminaTooltipMonitoring(callback);
                        return;
                    }
                    return;
                }

                console.log('[Raid Hunter] Clicking Start button after stamina recovery...');
                startButton.click();

                // Show success toast if message provided
                if (successMessage) {
                    showToast(successMessage);
                }
            };

            tryClickStart();

            // Set up stamina depletion monitoring for the new autoplay session
            const handleStaminaDepletion = () => {
                const continuousStaminaMonitoring = createStaminaMonitoringCallback(
                    'Stamina depleted during raid - restarting',
                    'Raid restarted after stamina recovery'
                );

                const requiredStamina = getCurrentMapStaminaCost();
                startStaminaTooltipMonitoring(continuousStaminaMonitoring, requiredStamina);
            };

            watchStaminaDepletion(handleStaminaDepletion);

            console.log('[Raid Hunter] Autoplay started after stamina recovery');
        }
    };
}

// ============================================================================
// 1.1. BETTER SETUPS INTEGRATION FUNCTIONS
// ============================================================================

/**
 * Check if Better Setups mod is available and enabled
 * @returns {boolean} True if Better Setups is available
 */
function isBetterSetupsAvailable() {
    try {
        const storedSetupsEnabled = window.localStorage.getItem('stored-setups');
        const storedLabels = window.localStorage.getItem('stored-setup-labels');
        return storedSetupsEnabled === 'true' && storedLabels !== null;
    } catch (error) {
        console.error('[Raid Hunter] Error checking Better Setups availability:', error);
        return false;
    }
}

/**
 * Get available setup options from Better Setups
 * @returns {Array} Array of available setup options
 */
function getAvailableSetupOptions(quiet = false) {
    const options = [t('mods.raidHunter.autoSetup')]; // Always include default with translation
    
    if (isBetterSetupsAvailable()) {
        try {
            const labels = JSON.parse(window.localStorage.getItem('stored-setup-labels') || '[]');
            if (Array.isArray(labels) && labels.length > 0) {
                options.push(...labels);
                if (!quiet) console.log('[Raid Hunter] Better Setups labels found:', labels);
            }
        } catch (error) {
            console.error('[Raid Hunter] Error parsing Better Setups labels:', error);
        }
    }
    
    return options;
}

/**
 * A saved setup label can be deleted in Better Setups afterwards. Returns the first candidate that still
 * exists, else Auto-setup: a dropdown never shows a blank choice and a run never looks for a missing button.
 */
function resolveSetupOption(...candidates) {
    const options = getAvailableSetupOptions();
    return candidates.find((c) => c && options.includes(c)) || options[0];
}

/**
 * Find setup button by option name with fallback to Auto-setup if no saved setup
 * @param {string} option - The setup option to find
 * @returns {HTMLElement|null} The button element or null if not found
 */
function findSetupButton(option) {
    // Check if option matches Auto-setup (either translated or literal)
    const autoSetupTranslated = t('mods.raidHunter.autoSetup');
    if (option === autoSetupTranslated || option === 'Auto-setup') {
        return findButtonByText('Auto-setup');
    }
    
    // Better Setups is still preparing this map's private setup (it starts on navigation): report "not
    // there yet" so the retry loop waits, instead of finding a grey button and using Auto-setup.
    if (window.BetterSetupsAPI?.isPrivateRunsPending?.(option)) return null;

    // Look for Better Setups buttons with patterns "Setup (LabelName)" or "Save (LabelName)"
    const buttons = Array.from(document.querySelectorAll('button'));
    const setupButton = buttons.find(button => {
        const text = button.textContent.trim();
        return text === `Setup (${option})` || text === `Save (${option})`;
    });
    
    if (setupButton) {
        console.log(`[Raid Hunter] Found Better Setups button: ${setupButton.textContent.trim()}`);
        
        // Check if this button has a saved setup
        if (hasSavedSetup(setupButton)) {
            console.log(`[Raid Hunter] Button has saved setup (green) - using it`);
            return setupButton;
        } else {
            console.log(`[Raid Hunter] Button has no saved setup (grey) - falling back to Auto-setup`);
            // Fallback to Auto-setup if the selected button has no saved setup
            const autoSetupButton = findButtonByText('Auto-setup');
            if (autoSetupButton) {
                console.log(`[Raid Hunter] Using Auto-setup as fallback`);
                return autoSetupButton;
            }
        }
    } else {
        console.log(`[Raid Hunter] Better Setups button not found for: ${option}`);
    }
    
    return null;
}

// ============================================================================
// 2. STATE MANAGEMENT
// ============================================================================

// ============================================================================
// 2.1. CONTROL MANAGER ACCESS
// ============================================================================
// Control managers are provided by mod-coordination.mjs
// Access them via window.QuestButtonManager, window.AutoplayManager, etc.
// These are initialized by ModCoordination.initializeDefaultManagers()

// ============================================================================
// 2.3. CENTRALIZED STATE RESET FUNCTION
// ============================================================================

// Utility function to handle control request/release with proper error handling
function withControl(manager, modName, callback, errorContext = 'operation') {
    // Request control
    if (!manager.requestControl(modName)) {
        console.log(`[Raid Hunter] Cannot ${errorContext} - controlled by another mod`);
        return false;
    }
    
    try {
        const result = callback();
        return result;
    } catch (error) {
        console.error(`[Raid Hunter] Error during ${errorContext}:`, error);
        return false;
    } finally {
        // Always release control
        manager.releaseControl(modName);
    }
}

// Utility function to handle control check/release with proper error handling
function withControlCheck(manager, modName, callback, errorContext = 'operation') {
    // Check if we have control
    if (!manager.hasControl(modName)) {
        console.log(`[Raid Hunter] Cannot ${errorContext} - not controlled by Raid Hunter`);
        return false;
    }
    
    try {
        const result = callback();
        return result;
    } catch (error) {
        console.error(`[Raid Hunter] Error during ${errorContext}:`, error);
        return false;
    } finally {
        // Always release control
        manager.releaseControl(modName);
    }
}

// Create a reusable checkbox setting with label and description
function createCheckboxSetting(id, labelText, description, checked = false) {
    const settingDiv = document.createElement('div');
    settingDiv.style.cssText = `
        margin-bottom: 8px;
        display: flex;
        flex-direction: column;
        gap: 6px;
    `;
    
    // Container for checkbox and label on same line
    const checkboxLabelContainer = document.createElement('div');
    checkboxLabelContainer.style.cssText = `
        display: flex;
        align-items: center;
        gap: 6px;
        margin-bottom: 4px;
    `;
    
    const checkbox = createStyledInput('checkbox', id, undefined, `
        width: 16px;
        height: 16px;
        accent-color: ${COLOR_ACCENT};
    `, { checked });
    // Add auto-save listener immediately
    checkbox.addEventListener('change', autoSaveSettings);
    checkboxLabelContainer.appendChild(checkbox);
    
    const label = document.createElement('label');
    label.textContent = labelText;
    label.className = 'pixel-font-16';
    label.style.cssText = `
        font-weight: bold;
        color: ${COLOR_WHITE};
        cursor: pointer;
    `;
    label.setAttribute('for', id);
    checkboxLabelContainer.appendChild(label);
    
    settingDiv.appendChild(checkboxLabelContainer);
    
    const desc = document.createElement('div');
    desc.textContent = description;
    desc.className = 'pixel-font-16';
    desc.style.cssText = `
        font-size: 11px;
        color: ${COLOR_GRAY};
        font-style: italic;
        margin-top: 2px;
    `;
    settingDiv.appendChild(desc);
    
    return settingDiv;
}

function createDropdownSetting(id, label, description, value = 'Auto-setup', options = ['Auto-setup']) {
    const settingDiv = document.createElement('div');
    settingDiv.style.cssText = `
        margin-bottom: 8px;
        display: flex;
        flex-direction: column;
        gap: 6px;
    `;
    
    const labelElement = document.createElement('label');
    labelElement.textContent = label;
    labelElement.className = 'pixel-font-16';
    labelElement.setAttribute('for', id);
    labelElement.style.cssText = `
        font-weight: bold;
        color: ${COLOR_WHITE};
        margin-bottom: 4px;
    `;
    settingDiv.appendChild(labelElement);
    
    const selectElement = document.createElement('select');
    selectElement.id = id;
    selectElement.className = 'pixel-font-16';
    selectElement.style.cssText = `
        width: 100%;
        padding: 6px;
        background: ${COLOR_DARK_GRAY};
        border: 1px solid ${COLOR_ACCENT};
        color: ${COLOR_WHITE};
        border-radius: 3px;
        box-sizing: border-box;
        font-size: 14px;
        cursor: pointer;
    `;
    
    // Add options to dropdown
    options.forEach(option => {
        const optionElement = document.createElement('option');
        optionElement.value = option;
        optionElement.textContent = option;
        optionElement.style.cssText = `
            background: ${COLOR_DARK_GRAY};
            color: ${COLOR_WHITE};
        `;
        selectElement.appendChild(optionElement);
    });
    
    // Set initial value
    selectElement.value = value;
    selectElement.addEventListener('change', autoSaveSettings);
    settingDiv.appendChild(selectElement);
    
    const descElement = document.createElement('div');
    descElement.textContent = description;
    descElement.className = 'pixel-font-16';
    descElement.style.cssText = `
        font-size: 11px;
        color: ${COLOR_GRAY};
        font-style: italic;
        margin-top: 2px;
    `;
    settingDiv.appendChild(descElement);
    
    return settingDiv;
}

// Show toast notification
function showToast(message, duration = 5000) {
    window.BAToast?.show({ mod: t('mods.raidHunter.modName'), message, duration });
}

function showRaidStartToast() {
    window.BAToast?.show({ mod: t('mods.raidHunter.modName'), message: t('mods.raidHunter.startingToast'), key: 'start', cooldown: 10000 });
}

// ============================================================================
// 3. UTILITY FUNCTIONS
// ============================================================================

// Centralized state reset function
function resetState(resetType = 'full') {
    try {
        // Common reset groups to eliminate duplication
        const resetAutomationFlags = () => {
            isAutomationEnabled = AUTOMATION_DISABLED;
            isCurrentlyRaiding = false;
            currentRaidInfo = null;
            raidRetryCount = 0;
            lastRaidTime = 0;
            
            // Update coordination system state
            if (window.ModCoordination) {
                window.ModCoordination.updateModState('Raid Hunter', { active: false, enabled: false });
            }
            
            // Stop quest button validation and restore appearance
            stopAutoplayStateMonitoring();
            stopQuestButtonValidation();
            restoreQuestButtonAppearance();
        };
        
        const resetRaidState = () => {
            isRaidActive = false;
            raidQueue = [];
            lastRaidList = [];
            raidCountdownEndTime = null;
        };
        
        const resetMonitoringState = () => {
            // Clear all intervals
            if (raidClockInterval) {
                clearInterval(raidClockInterval);
                raidClockInterval = null;
            }
            if (questLogMonitorInterval) {
                clearInterval(questLogMonitorInterval);
                questLogMonitorInterval = null;
            }
            if (raidEndCheckInterval) {
                clearInterval(raidEndCheckInterval);
                raidEndCheckInterval = null;
            }
            if (questButtonValidationInterval) {
                clearInterval(questButtonValidationInterval);
                questButtonValidationInterval = null;
            }
            if (window.staminaMonitorInterval) {
                clearInterval(window.staminaMonitorInterval);
                window.staminaMonitorInterval = null;
            }
            
            // Clear board state subscription
            if (boardStateUnsubscribe) {
                globalThis.BestiaryModAPI.util.unsubscribe(boardStateUnsubscribe);
                boardStateUnsubscribe = null;
            }
            
            // Unsubscribe from raid state subscriptions
            if (raidUnsubscribe) {
                globalThis.BestiaryModAPI.util.unsubscribe(raidUnsubscribe);
                raidUnsubscribe = null;
            }
            
            // Disconnect all observers
            if (questLogObserver) {
                questLogObserver.disconnect();
                questLogObserver = null;
            }
            if (staminaTooltipObserver) {
                staminaTooltipObserver.disconnect();
                staminaTooltipObserver = null;
            }
            // bodyObserver is no longer used - fight toast monitoring is consolidated
            if (raidListMonitor) {
                raidListMonitor.unsubscribe();
                raidListMonitor = null;
            }
            if (modalCleanupObserver) {
                modalCleanupObserver.disconnect();
                modalCleanupObserver = null;
            }
            
            // Clear all timeouts
            if (questLogObserverTimeout) {
                clearTimeout(questLogObserverTimeout);
                questLogObserverTimeout = null;
            }
            if (retryTimeout) {
                clearTimeout(retryTimeout);
                retryTimeout = null;
            }
            if (autoplayStoppedTimeout) {
                clearTimeout(autoplayStoppedTimeout);
                autoplayStoppedTimeout = null;
            }
            if (raidProcessingTimeout) {
                clearTimeout(raidProcessingTimeout);
                raidProcessingTimeout = null;
            }
            
            // Reset state tracking
            lastAutoplayState = null;
            isCheckingExistingRaids = false;
            isProcessingRaid = false;
        };
        
        const resetModalState = () => {
            activeRaidHunterModal = null;
            raidHunterModalInProgress = false;
            lastModalCall = 0;
        };
        
        const resetBoardAnalyzerState = () => {
            isBoardAnalyzerRunning = false;
        };
        
        const resetQuestButtonState = () => {
            originalQuestButtonState = null;
        };
        
        const resetStateManager = () => {
            stateManager.isInitializing = false;
            stateManager.isProcessing = false;
        };
        
        // Apply resets based on type
        switch (resetType) {
            case 'automation':
                resetAutomationFlags();
                resetRaidState();
                resetQuestButtonState();
                console.log('[Raid Hunter] State reset: automation');
                break;
                
            case 'raid':
                resetRaidState();
                resetQuestButtonState();
                console.log('[Raid Hunter] State reset: raid');
                break;
                
            case 'monitoring':
                resetMonitoringState();
                console.log('[Raid Hunter] State reset: monitoring');
                break;
                
            case 'modal':
                resetModalState();
                console.log('[Raid Hunter] State reset: modal');
                break;
                
            case 'boardAnalyzer':
                resetBoardAnalyzerState();
                console.log('[Raid Hunter] State reset: board analyzer');
                break;
                
            case 'full':
            default:
                resetAutomationFlags();
                resetRaidState();
                resetMonitoringState();
                resetModalState();
                resetBoardAnalyzerState();
                resetQuestButtonState();
                resetStateManager();
                console.log('[Raid Hunter] State reset: full');
                break;
        }
    } catch (error) {
        console.error('[Raid Hunter] Error during state reset:', error);
    }
}

let raidUnsubscribe = null;
let raidListMonitor = null;
let lastRaidTime = 0;
let raidClockInterval = null;
let questLogMonitorInterval = null;
let raidCountdownEndTime = null;
// bodyObserver removed - fight toast monitoring is now consolidated
let questLogObserver = null;
let questLogObserverTimeout = null;
let lastRaidList = [];
let isRaidActive = false;
let raidEndCheckInterval = null;
let isAutomationEnabled = AUTOMATION_DISABLED; // Default to disabled

// Raid queue system for handling multiple raids
let raidQueue = [];
let isCurrentlyRaiding = false;
let currentRaidInfo = null;

// Auto floor state management (per-raid)
// Stores current auto floor (1-10 or 1-15) and consecutive defeat count for each raid when in "auto-10" or "auto-15" mode
let autoFloorState = {}; // { raidName: { currentFloor: number, consecutiveDefeats: number } }

// Helper function to check if a floor setting is an auto mode
function isAutoFloorMode(floorSetting) {
    return floorSetting === 'auto-10' || floorSetting === 'auto-15';
}

// Helper function to get the max floor for an auto mode
function getAutoMaxFloor(floorSetting) {
    if (floorSetting === 'auto-10') return 10;
    if (floorSetting === 'auto-15') return 15;
    return null; // Not an auto mode
}

// Raid retry system
let raidRetryCount = 0;
let maxRetryAttempts = MAX_RETRY_ATTEMPTS;
let retryTimeout = null;

// Modal state management (like Cyclopedia)
let activeRaidHunterModal = null;
let raidHunterModalInProgress = false;
let lastModalCall = 0;
let modalCleanupObserver = null;
let raidHunterModalLayoutCleanup = null;

// State manager to prevent race conditions
let stateManager = {
    isInitializing: false,
    isProcessing: false
};


// Board Analyzer coordination
let isBoardAnalyzerRunning = false;

// Auto floor game end monitoring
let autoFloorGameEndHandler = null;
let autoFloorGameEndSubscription = null;
let autoFloorBoardSubscription = null;
let autoFloorLastProcessedSeed = null;

// Track currently open context menu { overlay, menu, closeMenu }
let openContextMenu = null;

// Page visibility handling for foreground/background transitions
let pageVisibilityHandler = null;
let lastPageVisibilityChange = 0;
let isPageVisibilityTransitioning = false; // Flag to prevent stamina callbacks during visibility transitions

// Autoplay state tracking for debouncing
let lastAutoplayState = null;
let autoplayStoppedTimeout = null;

// Processing guards to prevent duplicate operations
let isCheckingExistingRaids = false;
let isProcessingRaid = false;
let raidProcessingTimeout = null;

// Toast detection for fight icon (now consolidated with quest log observer)

// Handle page visibility changes (foreground/background transitions)
function handlePageVisibilityChange() {
    try {
        const now = Date.now();
        
        // Debounce rapid visibility changes
        if (now - lastPageVisibilityChange < 1000) {
            return;
        }
        lastPageVisibilityChange = now;
        
        if (document.visibilityState === 'visible') {
            // Board Analyzer / Manual Runner use sandbox (no serverResults). Reclaiming autoplay here crashes the client.
            if (window.ModCoordination?.isModActive('Board Analyzer') ||
                window.ModCoordination?.isModActive('Manual Runner') ||
                isBoardAnalyzerRunning) {
                console.log('[Raid Hunter] Page visible but Board Analyzer or Manual Runner is active - skipping reclaim');
                return;
            }

            const boardContextEarly = globalThis.state?.board?.getSnapshot?.()?.context;
            if (boardContextEarly?.mode === 'sandbox') {
                console.log('[Raid Hunter] Page visible but game is in sandbox mode - skipping reclaim');
                return;
            }

            if (!canProcessRaid('page visibility')) {
                return;
            }

            console.log('[Raid Hunter] Page became visible - checking for active raids and reclaiming control if needed');
            
            // Set flag to prevent stamina callbacks from interfering during visibility transition
            isPageVisibilityTransitioning = true;
            
            // Clear flag after a short delay to allow DOM to stabilize
            setTimeout(() => {
                isPageVisibilityTransitioning = false;
            }, 2000); // 2 second delay for DOM to stabilize
            
            // CRITICAL: Check game state FIRST (works even if mod was reloaded and variables were reset)
            const boardContext = globalThis.state?.board?.getSnapshot?.()?.context;
            const inAutoplay = boardContext?.mode === 'autoplay';
            const currentRoomId = getCurrentRoomId();
            
            // Check if we're in autoplay mode on a raid map
            if (inAutoplay && currentRoomId) {
                // Check if current room is a raid from the active raid list
                const raidState = globalThis.state?.raids?.getSnapshot?.();
                const activeRaids = raidState?.context?.list || [];
                const onRaidMap = activeRaids.some(raid => raid.roomId === currentRoomId);
                
                if (onRaidMap) {
                    // We're already autoplaying on an active raid map - just reclaim control
                    console.log('[Raid Hunter] Already autoplaying on active raid map - just reclaiming quest button control');
                    
                    // Restore internal state if lost (e.g., after mod reload)
                    if (!isCurrentlyRaiding) {
                        const raid = activeRaids.find(r => r.roomId === currentRoomId);
                        const raidName = getEventNameForRoomId(currentRoomId);
                        console.log(`[Raid Hunter] Restoring internal state for ongoing raid: ${raidName}`);
                        isCurrentlyRaiding = true;
                        currentRaidInfo = {
                            name: raidName,
                            roomId: currentRoomId,
                            priority: getRaidPriority(raidName),
                            expiresAt: raid?.expiresAt || Infinity
                        };
                        applyRaidAutomatorSettings(currentRaidInfo.name);
                    }
                    
                    // Reclaim quest button control if needed
                    const questButtonOwner = window.QuestButtonManager?.getCurrentOwner();
                    if (questButtonOwner !== 'Raid Hunter') {
                        modifyQuestButtonForRaiding();
                    }
                    
                    return; // Don't process new raids
                }
            }
            
            // Check if we have active raids but lost control
            const raidState = globalThis.state?.raids?.getSnapshot?.();
            const hasActiveRaids = raidState?.context?.list?.length > 0;
            const questButtonOwner = window.QuestButtonManager?.getCurrentOwner();
            
            // Check if we're already raiding and on the correct map (internal state check as backup)
            if (isCurrentlyRaiding && currentRaidInfo) {
                const onCorrectMap = currentRoomId === currentRaidInfo.roomId;
                
                if (onCorrectMap && inAutoplay) {
                    // We're already raiding correctly, just reclaim quest button control if needed
                    console.log('[Raid Hunter] Already raiding on correct map (internal state) - just reclaiming quest button control');
                    if (questButtonOwner !== 'Raid Hunter') {
                        modifyQuestButtonForRaiding();
                    }
                    return; // Don't process new raids
                } else {
                    console.log('[Raid Hunter] Was raiding but state changed - resetting raid state');
                    releaseRaidResources();
                    isCurrentlyRaiding = false;
                    currentRaidInfo = null;
                }
            }
            
            if (hasActiveRaids && questButtonOwner !== 'Raid Hunter') {
                console.log('[Raid Hunter] Active raids detected but quest button not controlled by Raid Hunter - checking for new raids');
                
                // CRITICAL: Check if we're already on a raid map (even if not in autoplay mode)
                // This handles the case where navigation completed but autoplay was blocked (e.g., by Stamina Optimizer)
                if (currentRoomId) {
                    const raidState = globalThis.state?.raids?.getSnapshot?.();
                    const activeRaids = raidState?.context?.list || [];
                    const onRaidMap = activeRaids.some(raid => raid.roomId === currentRoomId);
                    
                    if (onRaidMap) {
                        // We're on a raid map but not in autoplay - restore state and enable autoplay
                        const raid = activeRaids.find(r => r.roomId === currentRoomId);
                        const raidName = getEventNameForRoomId(currentRoomId);
                        console.log(`[Raid Hunter] Already on raid map ${raidName} (${currentRoomId}) - restoring state and enabling autoplay`);
                        
                        // Restore internal state
                        isCurrentlyRaiding = true;
                        currentRaidInfo = {
                            name: raidName,
                            roomId: currentRoomId,
                            priority: getRaidPriority(raidName),
                            expiresAt: raid?.expiresAt || Infinity
                        };
                        applyRaidAutomatorSettings(currentRaidInfo.name);
                        
                        // Reclaim quest button control
                        modifyQuestButtonForRaiding();
                        
                        // Enable autoplay if not already enabled
                        if (!inAutoplay) {
                            console.log('[Raid Hunter] Enabling autoplay mode for existing raid...');
                            const autoplayEnabled = ensureAutoplayMode();
                            if (!autoplayEnabled) {
                                console.log('[Raid Hunter] Could not enable autoplay - will retry later');
                                // Don't cancel the raid - just wait for next check
                            }
                        }

                        // Click Start if session is idle (common after background navigation)
                        const boardNow = globalThis.state?.board?.getSnapshot?.()?.context;
                        const sessionRunning = !!(boardNow?.isRunning || boardNow?.autoplayRunning || boardNow?.gameStarted);
                        if (!sessionRunning && !hasInsufficientStamina().insufficient) {
                            const startButton = findButtonByText('Start');
                            if (startButton) {
                                console.log('[Raid Hunter] Foreground reclaim - clicking Start');
                                startButton.click();
                            }
                        }
                        
                        return; // Don't process new raids
                    }
                }
                
                // Update raid state first
                updateRaidState();
                
                // If we have raids in queue but aren't currently raiding, start processing
                if (raidQueue.length > 0 && !isCurrentlyRaiding) {
                    console.log('[Raid Hunter] Found queued raids after foreground transition - processing next raid');
                    processNextRaid();
                } else if (isCurrentlyRaiding) {
                    // We were raiding but lost quest button control - reclaim it
                    console.log('[Raid Hunter] Reclaiming quest button control for ongoing raid');
                    modifyQuestButtonForRaiding();
                }
            }
        } else {
            console.log('[Raid Hunter] Page became hidden - maintaining raid state');
        }
    } catch (error) {
        console.error('[Raid Hunter] Error handling page visibility change:', error);
    }
}

// Set up page visibility monitoring for foreground/background transitions
function setupPageVisibilityMonitoring() {
    // Remove existing listener if any
    if (pageVisibilityHandler) {
        document.removeEventListener('visibilitychange', pageVisibilityHandler);
        pageVisibilityHandler = null;
    }
    
    // Add new listener
    pageVisibilityHandler = handlePageVisibilityChange;
    document.addEventListener('visibilitychange', pageVisibilityHandler);
    
}

// Safe execution wrapper to prevent race conditions
function safeExecute(fn) {
    if (stateManager.isProcessing) {
        return;
    }
    stateManager.isProcessing = true;
    try {
        fn();
    } catch (error) {
        console.error('[Raid Hunter] safeExecute() - error during execution:', error);
    } finally {
        stateManager.isProcessing = false;
    }
}

// Alternative execution method that doesn't use the state manager
function executeImmediately(fn) {
    try {
        fn();
    } catch (error) {
        console.error('[Raid Hunter] executeImmediately() error:', error);
    }
}

/**
 * Check if an element is a raid toast (looks for fight icon like Bestiary Automator's defeat toast detection)
 * @param {Element} element - The DOM element to check
 * @returns {boolean} True if the element is a raid toast
 */
function isRaidToast(element) {
    try {
        // Check if the element is a toast (either root toast element or child widget-bottom)
        const isToastElement = element.classList && (
            element.classList.contains('non-dismissable-dialogs') || 
            element.classList.contains('widget-bottom')
        );
        
        if (!isToastElement) {
            return false;
        }
        
        // Find the widget-bottom element (either the element itself or a child)
        const widgetBottom = element.classList.contains('widget-bottom') 
            ? element 
            : element.querySelector('.widget-bottom');
        
        if (!widgetBottom) {
            return false;
        }
        
        // Look specifically for the fight icon that indicates a raid toast
        const fightIcon = widgetBottom.querySelector('img[src*="fight.png"]') || 
                         widgetBottom.querySelector('img[alt*="fight"]') ||
                         widgetBottom.querySelector('img[src*="assets/icons/fight.png"]');
        
        // Additional check: make sure this is not a quest log (which also has widget-bottom)
        const isQuestLog = widgetBottom.textContent && widgetBottom.textContent.includes('Quest Log');
        
        if (fightIcon && !isQuestLog) {
            console.log('[Raid Hunter] Fight icon detected in toast - this is a raid toast');
            return true;
        }
        
        return false;
    } catch (error) {
        console.error('[Raid Hunter] Error checking if element is raid toast:', error);
        return false;
    }
}


/**
 * Handle fight toast detection and process raids
 */
function handleFightToast() {
    // Check if Board Analyzer is running - if so, skip processing
    if (isBoardAnalyzerRunning) {
        console.log('[Raid Hunter] Fight toast detected but Board Analyzer is running - skipping');
        return;
    }
    
    if (!isAutomationActive()) {
        console.log('[Raid Hunter] Fight toast detected but automation is disabled');
        return;
    }
    
    // Check for existing raids and process them (use immediate execution to avoid state manager conflicts)
    executeImmediately(() => {
        updateRaidState();
        
        if (raidQueue.length > 0) {
            console.log('[Raid Hunter] Processing raid');
            // Start delay is applied once before navigation inside the raid start path
            processNextRaid();
        } else if (isCurrentlyRaiding) {
            console.log('[Raid Hunter] Already raiding');
        }
    });
}

// Board Analyzer coordination - pause Raid Hunter monitoring during Board Analyzer runs
function handleBoardAnalyzerCoordination() {
    try {
        // Use coordination system if available
        if (window.ModCoordination) {
            const boardAnalyzerActive = window.ModCoordination.isModActive('Board Analyzer') || window.ModCoordination?.isModActive('Battle Helper');
            const manualRunnerActive = window.ModCoordination.isModActive('Manual Runner');
            
            if ((boardAnalyzerActive || manualRunnerActive) && !isBoardAnalyzerRunning) {
                // Board Analyzer or Manual Runner started - pause Raid Hunter monitoring
                console.log('[Raid Hunter] Coordination active (Board Analyzer or Manual Runner) - pausing monitoring');
                isBoardAnalyzerRunning = true;
                pauseRaidHunterMonitoring();
            } else if (!boardAnalyzerActive && !manualRunnerActive && isBoardAnalyzerRunning) {
                // Board Analyzer finished - resume Raid Hunter monitoring
                console.log('[Raid Hunter] Coordination cleared - resuming monitoring');
                isBoardAnalyzerRunning = false;
                resumeRaidHunterMonitoring();
            }
            return;
        }
        
        if (!window.ModCoordination) return;
        
        const boardAnalyzerRunning = window.ModCoordination.isModActive('Board Analyzer');
        const manualRunnerRunning = window.ModCoordination.isModActive('Manual Runner');
        
        if ((boardAnalyzerRunning || manualRunnerRunning) && !isBoardAnalyzerRunning) {
            // Board Analyzer started - pause Raid Hunter monitoring
            console.log('[Raid Hunter] Coordination active (Board Analyzer or Manual Runner) - pausing monitoring');
            isBoardAnalyzerRunning = true;
            pauseRaidHunterMonitoring();
        } else if (!boardAnalyzerRunning && !manualRunnerRunning && isBoardAnalyzerRunning) {
            // Board Analyzer finished - resume Raid Hunter monitoring
            console.log('[Raid Hunter] Coordination cleared - resuming monitoring');
            isBoardAnalyzerRunning = false;
            resumeRaidHunterMonitoring();
        }
    } catch (error) {
        console.error('[Raid Hunter] Error in Board Analyzer coordination:', error);
    }
}

// Pause Raid Hunter monitoring to prevent interference
function pauseRaidHunterMonitoring() {
    try {
        // Only pause the monitoring that could interfere with Board Analyzer
        // Keep the UI widget visible - no need to remove it
        
        // Pause quest log monitoring interval (but keep observer for UI)
        if (questLogMonitorInterval) {
            clearInterval(questLogMonitorInterval);
            questLogMonitorInterval = null;
        }
        
        // Fight toast monitoring is now handled by consolidated observer
        // No need to pause separate bodyObserver
        
        // Don't disconnect the quest log observer - keep it for UI detection
        // The observer won't interfere with Board Analyzer
        
        // Keep the Raid Monitor widget visible - don't remove it
        // Board Analyzer only hides the game board, not the Quest Log
        console.log('[Raid Hunter] Monitoring paused for Board Analyzer (widget remains visible)');
    } catch (error) {
        console.error('[Raid Hunter] Error pausing monitoring:', error);
    }
}

// Resume Raid Hunter monitoring after Board Analyzer finishes
function resumeRaidHunterMonitoring() {
    try {
        // Only resume if automation is enabled
        if (isAutomationActive()) {
            // Resume ALL monitoring
            setupRaidMonitoring(); // This restores raid monitoring
            
            // Restore fight toast monitoring
            setupFightToastMonitoring();
            
            // Restore quest log monitoring interval (observer was never disconnected)
            if (!questLogMonitorInterval) {
                questLogMonitorInterval = setInterval(() => {
                    safeExecute(() => {
                        // Try immediate detection (like Better Yasir)
                        if (tryImmediateRaidClockCreation()) {
                            console.log('[Raid Hunter] Quest log monitoring: Raid clock created, continuing monitoring for future reopenings');
                            // Don't stop monitoring - keep it running for future quest log reopenings
                        }
                    });
                }, 10000); // Reduced frequency since we have MutationObserver
            }
            
            console.log('[Raid Hunter] All monitoring resumed after Board Analyzer');
        } else {
            console.log('[Raid Hunter] Automation disabled');
        }
    } catch (error) {
        console.error('[Raid Hunter] Error resuming monitoring:', error);
    }
}

// Unified cleanup function to fix memory leaks
function cleanupAll() {
    try {
        // Clear all intervals
        if (raidClockInterval) {
            clearInterval(raidClockInterval);
            raidClockInterval = null;
        }
        if (questLogMonitorInterval) {
            clearInterval(questLogMonitorInterval);
            questLogMonitorInterval = null;
        }
        if (raidEndCheckInterval) {
            clearInterval(raidEndCheckInterval);
            raidEndCheckInterval = null;
        }

        // Disconnect all observers
        if (questLogObserver) {
            questLogObserver.disconnect();
            questLogObserver = null;
        }
        if (staminaTooltipObserver) {
            staminaTooltipObserver.disconnect();
            staminaTooltipObserver = null;
        }
        // bodyObserver is no longer used - fight toast monitoring is consolidated
        if (raidListMonitor) {
            raidListMonitor.unsubscribe();
            raidListMonitor = null;
        }
        
        // Unsubscribe from state subscriptions
        if (raidUnsubscribe) {
            globalThis.BestiaryModAPI.util.unsubscribe(raidUnsubscribe);
            raidUnsubscribe = null;
        }
        
        // Clear all timeouts
        if (questLogObserverTimeout) {
            clearTimeout(questLogObserverTimeout);
            questLogObserverTimeout = null;
        }
        if (retryTimeout) {
            clearTimeout(retryTimeout);
            retryTimeout = null;
        }
        
        console.log('[Raid Hunter] cleanupAll() completed successfully');
    } catch (error) {
        console.error('[Raid Hunter] Error in cleanupAll():', error);
    }
}

// Single source of truth for raid state consistency
function updateRaidState() {
    try {
        const raidState = globalThis.state.raids.getSnapshot();
        const currentList = raidState.context.list || [];
        
        // Update raid availability (any raids in the list)
        isRaidActive = currentList.length > 0;
        lastRaidList = [...currentList];
        
        // Log active raid details (only when list changes)
        if (currentList.length > 0) {
            const listChanged = JSON.stringify(currentList) !== JSON.stringify(lastRaidList);
            if (listChanged) {
                console.log('[Raid Hunter] Active raids detected:', currentList.length);
            }
        }
        
        // Update raid queue with available raids
        updateRaidQueue();
        
        // Update UI to match state
        const settings = loadSettings();
        const enabledMaps = settings.enabledRaidMaps || [];
        
        let statusText;
        if (isCurrentlyRaiding) {
            // Only show priority label for LOW priority (HIGH and MEDIUM are default/normal)
            const priorityLabel = currentRaidInfo?.priority === RAID_PRIORITY.LOW ? t('mods.raidHunter.lowPrioritySuffix') : '';
            statusText = tReplace('mods.raidHunter.statusRaiding', { name: currentRaidInfo?.name || 'Unknown' }) + priorityLabel;
        } else if (enabledMaps.length === 0) {
            statusText = t('mods.raidHunter.statusNoMapsEnabled');
        } else if (isRaidActive) {
            // Check if we have low priority raid waiting for Better Tasker
            const lowPriorityRaid = raidQueue.find(r => r.priority === RAID_PRIORITY.LOW);
            if (lowPriorityRaid && !canProcessRaidWithPriority(RAID_PRIORITY.LOW, 'status check')) {
                statusText = tReplace('mods.raidHunter.statusAvailableWaiting', { count: currentList.length });
            } else {
            statusText = tReplace('mods.raidHunter.statusAvailable', { count: currentList.length });
            }
        } else {
            statusText = t('mods.raidHunter.statusNone');
        }
    } catch (error) {
        console.error('[Raid Hunter] Error updating raid state:', error);
    }
}

// Update raid queue with available raids (robust implementation with better state tracking)
function updateRaidQueue() {
    let previousQueue = null; // declared here so the catch block can restore it
    try {
        const settings = loadSettings();
        const enabledMaps = settings.enabledRaidMaps || [];
        
        // If no maps are enabled, show a helpful message and clear queue
        if (enabledMaps.length === 0) {
            if (raidQueue.length > 0) {
                console.log('[Raid Hunter] No raid maps enabled - clearing queue');
            }
            raidQueue = [];
            return;
        }
        
        // Get current raid state to check for available raids via API
        const raidState = globalThis.state?.raids?.getSnapshot?.();
        if (!raidState) {
            return;
        }
        
        const currentRaidList = raidState.context.list || [];
        
        // Store current queue state for comparison (preserve raids that are being processed)
        previousQueue = [...raidQueue];
        const previousQueueRoomIds = new Set(previousQueue.map(r => r.roomId));
        
        // Clear existing queue (will rebuild)
        raidQueue = [];
        const newlyAddedRaids = [];
        
        if (currentRaidList.length > 0) {
            // Add available raids to queue using API data with priority
            currentRaidList.forEach(raid => {
                const raidName = getEventNameForRoomId(raid.roomId);
                
                // Skip if raid name is invalid
                if (!raidName || raidName.startsWith('Unknown')) {
                    console.log(`[Raid Hunter] Skipped invalid raid: ${raid.roomId}`);
                    return;
                }
                
                // Only add if enabled in settings
                if (!enabledMaps.includes(raidName)) {
                    console.log(`[Raid Hunter] Skipped ${raidName} - not in enabled maps`);
                    return;
                }
                
                // CRITICAL: Exclude current raid from queue if we're actively raiding it
                // This prevents the same raid from being processed twice
                if (isCurrentlyRaiding && currentRaidInfo && currentRaidInfo.roomId === raid.roomId) {
                    console.log(`[Raid Hunter] Excluding current raid ${raidName} from queue (already processing)`);
                    return; // Don't add current raid to queue
                }
                
                // Check if raid has expired (additional safety check)
                if (raid.expiresAt && raid.expiresAt < Date.now()) {
                    console.log(`[Raid Hunter] Skipped expired raid: ${raidName}`);
                    return;
                }
                
                const priority = getRaidPriority(raidName);
                const raidEntry = {
                    name: raidName,
                    roomId: raid.roomId,
                    button: null, // No UI button needed for API access
                    priority: priority,
                    isCurrentRaid: false, // Never true since we exclude current raid above
                    expiresAt: raid.expiresAt || Infinity // Add expiration time for tie-breaking
                };
                raidQueue.push(raidEntry);
                
                // Track newly added raids (not in previous queue)
                if (!previousQueueRoomIds.has(raid.roomId)) {
                    newlyAddedRaids.push({ name: raidName, priority });
                }
            });
            
            // Sort queue by priority (lower number = higher priority), then by expiration time (least time left first)
            sortRaidQueue();
            
            // Only log newly added raids (not duplicates)
            if (newlyAddedRaids.length > 0) {
                newlyAddedRaids.forEach(({ name, priority }) => {
                    const priorityLabel = getPriorityLabel(priority);
                    console.log(`[Raid Hunter] Added ${name} to queue via API (Priority: ${priorityLabel})`);
                });
            }
            
            // Log queue changes for debugging (only when size changes)
            if (previousQueue.length !== raidQueue.length) {
                console.log(`[Raid Hunter] Queue size changed: ${previousQueue.length} -> ${raidQueue.length}`);
            }
        }
        
        // Only log queue updates when queue size changes or when queue is not empty
        const previousQueueSize = window.__raidHunterLastQueueSize || 0;
        if (raidQueue.length !== previousQueueSize || raidQueue.length > 0) {
            window.__raidHunterLastQueueSize = raidQueue.length;
            if (raidQueue.length > 0) {
                console.log(`[Raid Hunter] Queue: ${raidQueue.length} raid(s) - ${raidQueue.map(r => `${r.name} (${getPriorityLabel(r.priority)})`).join(', ')}`);
            } else if (previousQueueSize > 0) {
                console.log('[Raid Hunter] Queue cleared - no raids available');
            }
        }
    } catch (error) {
        console.error('[Raid Hunter] Error updating raid queue:', error);
        // On error, restore previous queue if we're currently raiding to prevent losing queue state
        if (isCurrentlyRaiding && currentRaidInfo && previousQueue && previousQueue.length > 0) {
            console.log('[Raid Hunter] Error during queue update - restoring previous queue');
            raidQueue = [...previousQueue]; // Restore previous queue state
        } else if (raidQueue.length === 0) {
            // If queue is empty after error and we're not raiding, that's fine - queue will be rebuilt next time
            console.log('[Raid Hunter] Queue empty after error - will be rebuilt on next update');
        }
    }
}

// Close any open modals before starting raids
function closeOpenModals() {
    try {
        // Send ESC key to close any open modals (like other scripts)
        dispatchEsc();
        console.log('[Raid Hunter] Sent ESC key to close modals');
        
        // Small delay to let modals close
        return new Promise(resolve => setTimeout(resolve, AUTOMATION_CHECK_DELAY));
    } catch (error) {
        console.error('[Raid Hunter] Error closing modals:', error);
        return Promise.resolve();
    }
}

// Process next raid in queue (robust implementation inspired by Bestiary Automator)
function processNextRaid(allowInterrupt = false) {
    // Prevent duplicate processing
    if (isProcessingRaid && !allowInterrupt) {
        return;
    }
    
    // CRITICAL: Refresh queue state before processing (like Bestiary Automator does)
    updateRaidState();
    
    if (raidQueue.length === 0) {
        console.log('[Raid Hunter] Queue is empty - nothing to process');
        isProcessingRaid = false;
        return;
    }
    
    // If currently raiding and not allowing interrupt, don't process
    if (isCurrentlyRaiding && !allowInterrupt) {
        console.log('[Raid Hunter] Already raiding and interrupt not allowed');
        isProcessingRaid = false;
        return;
    }
    
    // Set processing flag
    isProcessingRaid = true;
    
    // Check if Board Analyzer is running - if so, skip processing
    if (isBoardAnalyzerRunning) {
        console.log('[Raid Hunter] Board Analyzer is running - skipping raid processing');
        isProcessingRaid = false;
        return;
    }
    
    // Check if automation is still enabled before starting
    if (!isAutomationActive()) {
        console.log('[Raid Hunter] Automation disabled');
        isProcessingRaid = false;
        return;
    }
    
    // Sort queue by priority before processing (ensure correct order), then by expiration time
    sortRaidQueue();
    
    // Peek at next raid (don't remove yet)
    const nextRaid = raidQueue[0];
    if (!nextRaid) {
        console.log('[Raid Hunter] No valid raid found in queue after sorting');
        isProcessingRaid = false;
        return;
    }
    
    // CRITICAL: Verify raid still exists in game state before processing (like Bestiary Automator)
    if (!validateRaidExists(nextRaid)) {
        console.log(`[Raid Hunter] Raid ${nextRaid.name} no longer exists in game state - removing from queue and trying next`);
        isProcessingRaid = false;
        skipInvalidRaidAndRetry('Raid no longer exists', allowInterrupt);
        return;
    }
    
    // Check if we can proceed based on raid priority
    if (!canProcessRaidWithPriority(nextRaid.priority, 'processNextRaid')) {
        const priorityLabel = getPriorityLabel(nextRaid.priority);
        console.log(`[Raid Hunter] ${nextRaid.name} (Priority: ${priorityLabel}) waiting for higher priority activities...`);
        
        // Schedule retry check after 10 seconds
        setTimeout(() => {
            if (!isCurrentlyRaiding && raidQueue.length > 0) {
                console.log(`[Raid Hunter] Retrying raid processing after priority wait...`);
                processNextRaid();
            }
        }, 10000);
        isProcessingRaid = false;
        return;
    }
    
    // Double-check that this raid is still enabled (safety check before removing from queue)
    const settings = loadSettings();
    const enabledMaps = settings.enabledRaidMaps || [];
    if (!enabledMaps.includes(nextRaid.name)) {
        console.log(`[Raid Hunter] Safety check failed - ${nextRaid.name} is no longer enabled, removing from queue`);
        isProcessingRaid = false;
        skipInvalidRaidAndRetry('Raid no longer enabled', allowInterrupt);
        return;
    }
    
    // Now remove from queue since we're processing it (only after all validation passes)
    raidQueue.shift();
    
    const priorityLabel = getPriorityLabel(nextRaid.priority);
    console.log(`[Raid Hunter] ═══════════════════════════════════════════════════════════`);
    console.log(`[Raid Hunter] Starting next raid from queue`);
    console.log(`[Raid Hunter]   - Raid Name: ${nextRaid.name}`);
    console.log(`[Raid Hunter]   - Room ID: ${nextRaid.roomId}`);
    console.log(`[Raid Hunter]   - Priority: ${priorityLabel}`);
    console.log(`[Raid Hunter]   - Remaining in queue: ${raidQueue.length}`);
    console.log(`[Raid Hunter] ═══════════════════════════════════════════════════════════`);
    
    // Set state BEFORE starting raid processing (important for queue management)
    currentRaidInfo = nextRaid;
    isCurrentlyRaiding = true;
    raidRetryCount = 0; // Reset retry count for new raid
    
    // Update coordination system state
    if (window.ModCoordination) {
        window.ModCoordination.updateModState('Raid Hunter', { active: true });
    }
    
    // Don't modify quest button yet - wait until Start button is clicked
    // Quest button will be modified in handleEventOrRaid() after Start button click
    
    // Close any open modals first, then start the raid
    closeOpenModals().then(() => {
        // Triple-check automation is still enabled before proceeding (robust validation)
        if (!isAutomationActive()) {
            console.log('[Raid Hunter] Automation disabled during modal close');
            isCurrentlyRaiding = false;
            currentRaidInfo = null;
            isProcessingRaid = false;
            performRaidCleanup();
            
            // If automation was disabled, try to process remaining queue if automation is re-enabled
            // This allows queue to be preserved if user quickly re-enables
            setTimeout(() => {
                if (isAutomationActive() && raidQueue.length > 0) {
                    console.log('[Raid Hunter] Automation re-enabled - retrying queue processing');
                    processNextRaid();
                }
            }, 1000);
            return;
        }
        
        // Final validation: ensure raid still exists before starting
        if (!validateRaidExists(nextRaid)) {
            console.log(`[Raid Hunter] Raid ${nextRaid.name} expired during processing - checking for next raid`);
            isCurrentlyRaiding = false;
            currentRaidInfo = null;
            isProcessingRaid = false;
            
            // Try next raid in queue if available
            if (raidQueue.length > 0) {
                setTimeout(() => processNextRaid(allowInterrupt), 500);
            } else {
                // No more raids - check for new ones
                updateRaidState();
                if (raidQueue.length > 0) {
                    setTimeout(() => processNextRaid(allowInterrupt), 500);
                }
            }
            return;
        }
        
        // Reset processing flag when actually starting the raid
        isProcessingRaid = false;
        handleEventOrRaid(nextRaid.roomId);
    }).catch(error => {
        console.error('[Raid Hunter] Error in processNextRaid modal handling:', error);
        // Reset state on error
        isProcessingRaid = false;
        isCurrentlyRaiding = false;
        currentRaidInfo = null;
        
        // Retry processing next raid if available
        if (raidQueue.length > 0) {
            setTimeout(() => processNextRaid(allowInterrupt), 2000);
        }
    });
}

// ============================================================================
// 4. UI FUNCTIONS
// ============================================================================

// Helper function to find quest log container with optimized selectors
function isNativeQuestLogDialog(dialog) {
    if (!dialog || dialog.getAttribute('data-ba-mod-dialog') === '1') return false;
    if (dialog.querySelector('.quests-modal-content')) return false;
    const titleEl = dialog.querySelector('h2.widget-top p, .widget-top-text p, .widget-top p');
    return !!(titleEl && titleEl.textContent?.trim() === 'Quest Log');
}

function findQuestLogContainer() {
    const selectors = [
        '.widget-bottom .grid.h-\\[260px\\].items-start.gap-1', // Most specific
        '[data-radix-scroll-area-viewport] .grid.h-\\[260px\\].items-start.gap-1',
        '.grid.h-\\[260px\\].items-start.gap-1',
        '.widget-bottom .grid.items-start.gap-1',
        '[data-radix-scroll-area-viewport] .grid.items-start.gap-1',
        '.grid.items-start.gap-1'
    ];
    
    for (let i = 0; i < selectors.length; i++) {
        const selector = selectors[i];
        const candidates = document.querySelectorAll(selector);

        for (const container of candidates) {
            const dialog = container.closest('div[role="dialog"]');
            if (!isNativeQuestLogDialog(dialog)) continue;

            if (!window.raidHunterLoggedQuestLogContainer) {
                console.log(`[Raid Hunter] Found potential quest log container with selector ${i + 1}: ${selector}`);
                window.raidHunterLoggedQuestLogContainer = true;
            }
            return container;
        }
    }
    
    return null;
}

// Main Quest Log overview (raids / Yasir / boosted), not World Cup or other nested quest pages.
function isMainQuestLogPanel(questLogContainer = null) {
    const container = questLogContainer || findQuestLogContainer();
    if (!container) return false;

    // Main overview always includes Yasir (still present if another mod only hides it)
    if (container.querySelector('img[alt="Yasir"]')) return true;

    const highlightTitles = Array.from(container.querySelectorAll('p.text-whiteHighlight'))
        .map((el) => (el.textContent || '').trim());
    if (highlightTitles.some((title) => title === 'Current raid' || title === 'Invasão atual' || title === 'Raid atual')) return true;
    if (highlightTitles.some((title) => title === 'Daily boosted map' || title === 'Mapa boostado diário')) return true;

    const dialog = container.closest('div[role="dialog"]');
    const footer = dialog?.querySelector('.widget-bottom .flex.justify-end.gap-2')
        || dialog?.querySelector('.flex.justify-end.gap-2');
    if (footer) {
        const hasBack = Array.from(footer.querySelectorAll('button')).some((btn) => {
            const text = (btn.textContent || '').replace(/\s+/g, ' ').trim();
            return text === 'Back' || text === 'Voltar' || !!btn.querySelector('svg.lucide-arrow-left');
        });
        if (hasBack) return false;

        const hasWorldCupEntry = Array.from(footer.querySelectorAll('button')).some((btn) => {
            const text = (btn.textContent || '').replace(/\s+/g, ' ').trim();
            return /World Cup/i.test(text) || /Copa do Mundo/i.test(text);
        });
        if (hasWorldCupEntry) return true;
    }

    return false;
}

function removeRaidClockElement() {
    const raidClockElement = document.getElementById(RAID_CLOCK_ID);
    if (raidClockElement) {
        raidClockElement.remove();
    }
}

function ensureRaidClockAboveYasir(questLogContainer, raidClockElement) {
    if (!questLogContainer || !raidClockElement) return;
    const yasirElement = questLogContainer.querySelector('img[alt="Yasir"]')?.closest('.frame-1');
    if (!yasirElement) return;
    if (raidClockElement.nextElementSibling !== yasirElement) {
        questLogContainer.insertBefore(raidClockElement, yasirElement);
    }
}

// Keep Raid Monitor only on the main Quest Log overview panel.
function syncRaidClockForQuestLogPanel() {
    const questLogContainer = findQuestLogContainer();
    const questLogHeader = document.querySelector('h2[id*="radix-"][class*="widget-top"] p[id*="radix-"]');
    const isQuestLogOpen = !!(questLogHeader && questLogHeader.textContent === 'Quest Log' && questLogContainer);
    const raidClockElement = document.getElementById(RAID_CLOCK_ID);

    if (!isQuestLogOpen || !isMainQuestLogPanel(questLogContainer)) {
        if (raidClockElement) {
            removeRaidClockElement();
        }
        return false;
    }

    if (!raidClockElement) {
        createRaidClock();
        return !!document.getElementById(RAID_CLOCK_ID);
    }

    ensureRaidClockAboveYasir(questLogContainer, raidClockElement);
    return false;
}

// Aggressive immediate detection function (inspired by Better Yasir)
function tryImmediateRaidClockCreation() {
    return syncRaidClockForQuestLogPanel();
}

// Creates the raid clock widget.
function createRaidClock() {
    console.log('[Raid Hunter] Creating raid clock');
    
    const existingClock = document.getElementById(RAID_CLOCK_ID);
    if (existingClock) {
        console.log('[Raid Hunter] createRaidClock: Raid clock already exists, skipping');
        return;
    }

    // Find quest log container using optimized helper
    console.log('[Raid Hunter] createRaidClock: Finding quest log container...');
    const questLogContainer = findQuestLogContainer();
    
    if (!questLogContainer) {
        console.log('[Raid Hunter] createRaidClock: Quest log container not found, aborting');
        return;
    }

    if (!isMainQuestLogPanel(questLogContainer)) {
        console.log('[Raid Hunter] createRaidClock: Not on main Quest Log panel, skipping');
        return;
    }
    
    console.log('[Raid Hunter] createRaidClock: Quest log container found, proceeding with creation...');

    const raidClockElement = document.createElement('div');
    raidClockElement.id = RAID_CLOCK_ID;
    raidClockElement.className = 'frame-1 surface-regular relative grid gap-2 p-1.5 text-left data-[disabled=\'true\']:order-last md:data-[highlighted=\'true\']:brightness-[1.2]';
    raidClockElement.setAttribute('data-highlighted', 'false');
    raidClockElement.setAttribute('data-disabled', 'false');
    raidClockElement.style.order = '-1';

    raidClockElement.innerHTML = `
        <div class="flex justify-between gap-2">
            <div class="container-slot surface-darker grid place-items-center px-3.5 py-0.5">
                <div class="relative size-sprite flex items-center justify-center">
                    <img alt="Raid Clock" class="pixelated" width="34" height="37" src="https://bestiaryarena.com/assets/icons/raid-store.png">
                </div>
            </div>
            <div class="flex w-full flex-col">
                <p class="text-whiteHighlight">${t('mods.raidHunter.monitorTitle')}</p>
                <div class="flex justify-between items-center pixel-font-14">
                    <span>${t('mods.raidHunter.nextCheckIn')}</span>
                    <div class="flex items-center">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-clock mr-1 inline-block size-2 -translate-y-px">
                        <circle cx="12" cy="12" r="10"></circle>
                        <polyline points="12 6 12 12 16 14"></polyline>
                    </svg>
                    <span class="raid-timer">--:--:--</span>
                    </div>
                </div>
                <div class="flex gap-1 mt-1">
                    <button class="focus-style-visible flex items-center justify-center tracking-wide disabled:cursor-not-allowed disabled:text-whiteDark/60 disabled:grayscale-50 frame-1-red active:frame-pressed-1-red surface-red gap-1 px-2 py-0.5 pb-[3px] pixel-font-16 flex-1 text-whiteHighlight" id="raid-hunter-toggle-btn">
                        ${t('mods.raidHunter.disabled')}
                    </button>
                    <button class="focus-style-visible flex items-center justify-center tracking-wide disabled:cursor-not-allowed disabled:text-whiteDark/60 disabled:grayscale-50 frame-1-blue active:frame-pressed-1-blue surface-blue gap-1 px-2 py-0.5 pb-[3px] pixel-font-16 flex-1 text-whiteHighlight" id="raid-hunter-settings-btn">
                        ${t('mods.raidHunter.settingsButton')}
                    </button>
                </div>
            </div>
        </div>
    `;

    // Insert above Yasir if found
    const yasirElement = questLogContainer.querySelector('img[alt="Yasir"]')?.closest('.frame-1');
    if (yasirElement) {
        questLogContainer.insertBefore(raidClockElement, yasirElement);
        console.log('[Raid Hunter] Raid clock placed above Yasir');
    } else {
        questLogContainer.insertBefore(raidClockElement, questLogContainer.firstChild);
        console.log('[Raid Hunter] Raid clock placed at top (Yasir not found)');
    }

    updateRaidClock();
    startRaidClockUpdates();
    monitorQuestLogVisibility();
    startQuestLogMonitoring();
    
    // Initialize toggle button state
    updateToggleButton();
    
    // Add event listener for Settings button
    const settingsButton = raidClockElement.querySelector('#raid-hunter-settings-btn');
    if (settingsButton) {
        settingsButton.addEventListener('click', () => {
            console.log('[Raid Hunter] Settings button clicked');
            openRaidHunterSettingsModal();
        });
    }
    
    // Add event listener for Toggle button
    const toggleButton = raidClockElement.querySelector('#raid-hunter-toggle-btn');
    if (toggleButton) {
        toggleButton.addEventListener('click', () => {
            console.log('[Raid Hunter] Toggle button clicked');
            toggleAutomation();
        });
    }
    
    console.log('[Raid Hunter] createRaidClock: Raid clock created successfully!');
}

// Quest log detection handler
function handleQuestLogDetection(mutations) {
    safeExecute(() => {
        let shouldSyncRaidClock = false;
        
        // Process mutations for quest log content / panel switches
        for (const mutation of mutations) {
            if (mutation.type === 'childList' && (mutation.addedNodes.length > 0 || mutation.removedNodes.length > 0)) {
                for (const node of [...mutation.addedNodes, ...mutation.removedNodes]) {
                    if (node.nodeType !== Node.ELEMENT_NODE) continue;
                    if (node.id === RAID_CLOCK_ID) continue;
                    if (checkForQuestLogContent(node) || node.querySelector?.(`#${RAID_CLOCK_ID}`) || node.id === 'quests-mod-missions-btn') {
                        shouldSyncRaidClock = true;
                        break;
                    }
                    // Footer Back / World Cup button swaps when entering nested quest pages
                    if (node.matches?.('button') || node.querySelector?.('button')) {
                        const text = (node.textContent || '').replace(/\s+/g, ' ');
                        if (/World Cup|Copa do Mundo|Back|Voltar/i.test(text) || node.querySelector?.('svg.lucide-arrow-left')) {
                            shouldSyncRaidClock = true;
                            break;
                        }
                    }
                    // Main markers disappearing (Yasir) means we left the overview
                    if (node.querySelector?.('img[alt="Yasir"]') || (node.matches?.('img[alt="Yasir"]'))) {
                        shouldSyncRaidClock = true;
                        break;
                    }
                }
            }
            if (shouldSyncRaidClock) break;
        }
        
        // Handle quest log detection / panel sync
        if (shouldSyncRaidClock) {
            
            // Clear any existing timeout
            if (questLogObserverTimeout) {
                clearTimeout(questLogObserverTimeout);
            }
            
            // Try immediate sync first
            if (tryImmediateRaidClockCreation()) {
                console.log('[Raid Hunter] Raid clock created successfully!');
                return;
            }

            // Also sync removals immediately (e.g. World Cup subpanel)
            syncRaidClockForQuestLogPanel();
            
            // Fallback with minimal delay for React panel swaps
            questLogObserverTimeout = setTimeout(() => {
                syncRaidClockForQuestLogPanel();
            }, 50);
        }
    });
}

// Fight toast detection handler
function handleFightToastDetection(mutations) {
    safeExecute(() => {
        let hasFightToast = false;
        
        // Process mutations for fight toast
        for (const mutation of mutations) {
            if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
                for (const node of mutation.addedNodes) {
                    if (node.nodeType === Node.ELEMENT_NODE) {
                        hasFightToast = isRaidToast(node);
                        if (hasFightToast) {
                            console.log('[Raid Hunter] Fight toast element detected in DOM');
                            break;
                        }
                    }
                }
            }
            if (hasFightToast) break;
        }
        
        // Handle fight toast detection
        if (hasFightToast) {
            console.log('[Raid Hunter] Raid toast detected in handler!');
            handleFightToast();
        }
    });
}

// Consolidated mutation processing for both quest log and fight toast detection
// NOTE: Processed immediately (no debounce) - both raid clock and fight toast need instant detection
function processAllMutations(mutations) {
    // Handle quest log detection
    handleQuestLogDetection(mutations);
    
    // Handle fight toast detection
    handleFightToastDetection(mutations);
}

// Helper function to check for quest log content
function checkForQuestLogContent(node) {
    return node.textContent?.includes('Quest Log') || 
           (node.querySelector?.('*') && 
            Array.from(node.querySelectorAll('*')).some(el => 
              el.textContent?.includes('Quest Log')
            )) ||
           // Check for quest log container structure
           (node.classList?.contains('grid') && 
            node.classList?.contains('items-start') && 
            node.classList?.contains('gap-1')) ||
           // Check for widget-bottom that might contain quest log
           node.classList?.contains('widget-bottom') ||
           // Check for any element with quest log related classes
           (node.querySelector && node.querySelector('.grid.h-\\[260px\\].items-start.gap-1'));
}

// Monitors quest log visibility (simplified like Better Yasir)
function monitorQuestLogVisibility() {
    // Skip if observer already exists
    if (questLogObserver) {
        console.log('[Raid Hunter] monitorQuestLogVisibility: Observer already exists, skipping');
        return;
    }
    
    // Consolidated MutationObserver for quest log and fight toast detection
    questLogObserver = new MutationObserver(processAllMutations);
    
    questLogObserver.observe(document.body, {
        childList: true,
        subtree: true
    });
    
}

// Starts quest log monitoring (simplified like Better Yasir)
function startQuestLogMonitoring() {
    
    // Clear any existing monitoring first
    if (questLogMonitorInterval) {
        console.log('[Raid Hunter] startQuestLogMonitoring: Clearing existing interval');
        clearInterval(questLogMonitorInterval);
        questLogMonitorInterval = null;
    }
    
    if (questLogObserver) {
        console.log('[Raid Hunter] startQuestLogMonitoring: Disconnecting existing observer');
        questLogObserver.disconnect();
        questLogObserver = null;
    }
    
    // Set up MutationObserver for quest log detection (like Better Yasir)
    monitorQuestLogVisibility();
    
    // Simple interval monitoring as backup (like Better Yasir)
    questLogMonitorInterval = setInterval(() => {
        safeExecute(() => {
            // Keep Raid Monitor aligned with main vs nested Quest Log panels
            syncRaidClockForQuestLogPanel();
        });
    }, 10000); // Reduced frequency - MutationObserver handles real-time detection
}

// Updates raid clock display (synced with quest log timer format).
function updateRaidClock() {
    const timerElement = document.querySelector(`#${RAID_CLOCK_ID} .raid-timer`);
    if (!timerElement) return;

    try {
        if (!raidCountdownEndTime) {
            const raidState = globalThis.state.raids.getSnapshot();
            const msUntilUpdate = raidState.context.msUntilNextUpdate;
            
            if (msUntilUpdate && msUntilUpdate > 0) {
                raidCountdownEndTime = Date.now() + msUntilUpdate;
            } else {
                timerElement.textContent = t('common.checking');
                timerElement.style.color = COLOR_WHITE;
                return;
            }
        }
        const now = Date.now();
        const msRemaining = raidCountdownEndTime - now;
        
        if (msRemaining > 0) {
            const hours = Math.floor(msRemaining / (1000 * 60 * 60));
            const minutes = Math.floor((msRemaining % (1000 * 60 * 60)) / (1000 * 60));
            const seconds = Math.floor((msRemaining % (1000 * 60)) / 1000);
            
            // Format as MM:SSm since raids typically update every 5-15 minutes
            const timeString = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}m`;
            timerElement.textContent = timeString;
            
            // Color coding to match quest log timer behavior
            if (msRemaining < 60000) {
                timerElement.style.color = COLOR_RED; // Red for < 1 minute
            } else if (msRemaining < 300000) {
                timerElement.style.color = COLOR_YELLOW; // Yellow for < 5 minutes
            } else {
                timerElement.style.color = COLOR_WHITE; // White for normal
            }
        } else {
            timerElement.textContent = t('common.checking');
            timerElement.style.color = '#ffffff';
            raidCountdownEndTime = null;
            
            setTimeout(() => {
                const raidState = globalThis.state.raids.getSnapshot();
                const msUntilUpdate = raidState.context.msUntilNextUpdate;
                if (msUntilUpdate && msUntilUpdate > 0) {
                    raidCountdownEndTime = Date.now() + msUntilUpdate;
                }
            }, 1000);
        }
    } catch (error) {
        timerElement.textContent = t('common.error');
        timerElement.style.color = COLOR_RED;
        console.error('[Raid Hunter] Error updating raid clock:', error);
    }
}

// Resets raid countdown.
function resetRaidCountdown() {
    raidCountdownEndTime = null;
}

// Starts raid clock updates.
function startRaidClockUpdates() {
    if (raidClockInterval) {
        clearInterval(raidClockInterval);
    }
    raidClockInterval = setInterval(updateRaidClock, RAID_CLOCK_UPDATE_INTERVAL);
}

// Stops raid clock and cleanup.
function stopRaidClock() {
    cleanupAll();
    
    const raidClockElement = document.getElementById(RAID_CLOCK_ID);
    if (raidClockElement) {
        raidClockElement.remove();
    }
}

// ============================================================================
// 5. AUTOMATION CONTROL FUNCTIONS
// ============================================================================

// Helper function to find Bestiary Automator
function findBestiaryAutomator() {
    // Method 1: Check if Bestiary Automator is available in global scope
    if (window.bestiaryAutomator?.updateConfig) {
        return window.bestiaryAutomator;
    }
    // Method 2: Check if it's available in context exports
    if (typeof context !== 'undefined' && context.exports?.updateConfig) {
        return context.exports;
    }
    // Method 3: Try to find it in the mod loader's context
    if (window.modLoader?.getModContext) {
        const automatorContext = window.modLoader.getModContext('bestiary-automator');
        if (automatorContext?.exports?.updateConfig) {
            return automatorContext.exports;
        }
    }
    return null;
}

// Lightweight health check for Bestiary Automator integration
function checkBestiaryAutomatorHealth() {
    try {
        const automator = findBestiaryAutomator();
        if (!automator) {
            return { healthy: false, reason: 'Bestiary Automator not available' };
        }
        
        // Check if automator is responsive
        if (typeof automator.updateConfig !== 'function') {
            return { healthy: false, reason: 'Bestiary Automator not responsive' };
        }
        
        return { healthy: true, reason: 'Bestiary Automator is healthy' };
    } catch (error) {
        return { healthy: false, reason: `Health check failed: ${error.message}` };
    }
}

// Values the player had in Bestiary Automator before Raid Hunter changed them, so ending a raid puts the
// player's own choice back instead of forcing the setting off.
const automatorBaseline = {};

function rememberAutomatorBaseline(configUpdate) {
    const current = readAutomatorConfig();
    if (!current) return;
    Object.keys(configUpdate).forEach((key) => {
        if (!(key in automatorBaseline)) automatorBaseline[key] = current[key] === true;
    });
}

// Put one setting back to what the player had. Leaves it alone when the player changed it during the raid.
function restoreAutomatorSetting(automator, key) {
    const wasEnabled = automatorBaseline[key] === true;
    delete automatorBaseline[key];
    const current = readAutomatorConfig()?.[key];
    if (current === false) return; // player already switched it off
    automator.updateConfig({ [key]: wasEnabled });
}

// Helper function to update Bestiary Automator config with retry
function updateBestiaryAutomatorConfig(configUpdate, settingName, verifyProperty) {
    const automator = findBestiaryAutomator();
    rememberAutomatorBaseline(configUpdate);
    
    if (automator) {
        console.log(`[Raid Hunter] Enabling Bestiary Automator ${settingName}...`);
        automator.updateConfig(configUpdate);
        console.log(`[Raid Hunter] Bestiary Automator ${settingName} enabled`);
        
        // Additional verification for Chrome
        setTimeout(() => {
            if (window.bestiaryAutomator?.config) {
                console.log(`[Raid Hunter] Verifying ${settingName}:`, window.bestiaryAutomator.config[verifyProperty]);
            }
        }, AUTOMATION_CHECK_DELAY);
        
        return true;
    } else {
        console.log(`[Raid Hunter] Bestiary Automator not available for ${settingName}`);
        // Retry in 2 seconds
        setTimeout(() => {
            if (!isCurrentlyRaiding) return;
            const retryAutomator = findBestiaryAutomator();
            if (retryAutomator) {
                console.log(`[Raid Hunter] Retrying Bestiary Automator ${settingName}...`);
                retryAutomator.updateConfig(configUpdate);
                console.log(`[Raid Hunter] Bestiary Automator ${settingName} enabled (retry)`);
                
                setTimeout(() => {
                    if (window.bestiaryAutomator?.config) {
                        console.log(`[Raid Hunter] Verifying ${settingName} (retry):`, window.bestiaryAutomator.config[verifyProperty]);
                    }
                }, AUTOMATION_CHECK_DELAY);
            } else {
                console.log(`[Raid Hunter] Bestiary Automator still not available - you may need to enable ${settingName} manually`);
            }
        }, BESTIARY_RETRY_DELAY);
        return false;
    }
}

// A raid outranks Better Tasker, which keeps the settings control for as long as its own settings are on
function withRaidAutomatorControl(callback, errorContext) {
    const manager = window.BestiaryAutomatorSettingsManager;
    manager.releaseControl('Better Tasker');
    return withControl(manager, 'Raid Hunter', callback, errorContext);
}

// Enable Bestiary Automator's autorefill stamina setting
function enableBestiaryAutomatorStaminaRefill() {
    if (!isCurrentlyRaiding) return false; // delayed call after the raid ended
    return withRaidAutomatorControl(() => {
        return updateBestiaryAutomatorConfig(
            { autoRefillStamina: true },
            'autorefill stamina',
            'autoRefillStamina'
        );
    }, 'enable Bestiary Automator autorefill stamina');
}

// Enable Bestiary Automator's faster autoplay setting
function enableBestiaryAutomatorFasterAutoplay() {
    if (!isCurrentlyRaiding) return false; // delayed call after the raid ended
    return withRaidAutomatorControl(() => {
        return updateBestiaryAutomatorConfig(
            { fasterAutoplay: true },
            'faster autoplay',
            'fasterAutoplay'
        );
    }, 'enable Bestiary Automator faster autoplay');
}

// Put back whatever Raid Hunter changed. Does nothing without a baseline, and waits while another mod holds
// the settings control. Safe to call from any raid exit.
function restoreBestiaryAutomatorSettings() {
    const keys = Object.keys(automatorBaseline);
    if (keys.length === 0) return;
    const automator = findBestiaryAutomator();
    if (!automator) {
        console.log('[Raid Hunter] Bestiary Automator not available - cannot restore settings');
        return;
    }
    withControl(window.BestiaryAutomatorSettingsManager, 'Raid Hunter', () => {
        keys.forEach((key) => restoreAutomatorSetting(automator, key));
        console.log(`[Raid Hunter] Restored Bestiary Automator settings: ${keys.join(', ')}`);
    }, 'restore Bestiary Automator settings');
}

// Turn on the Bestiary Automator settings an enabled raid wants, for new and resumed raids alike.
// restoreBestiaryAutomatorSettings() undoes it.
function applyRaidAutomatorSettings(raidName) {
    const settings = loadSettings();
    if (!(settings.enabledRaidMaps || []).includes(raidName)) return;

    const wanted = [];
    if (getRaidAutoRefillStamina(raidName)) wanted.push(['autorefill stamina', enableBestiaryAutomatorStaminaRefill]);
    if (settings.fasterAutoplay) wanted.push(['faster autoplay', enableBestiaryAutomatorFasterAutoplay]);

    wanted.forEach(([label, enable]) => {
        console.log(`[Raid Hunter] Enabling Bestiary Automator ${label} for ${raidName}...`);
        // Delay so Bestiary Automator is initialized (Chrome), then retry once
        setTimeout(() => {
            if (!enable()) setTimeout(enable, 2000);
        }, 500);
    });
}

// Post-navigation settings validation
function validateSettingsAfterNavigation() {
    try {
        const settings = loadSettings();
        let validationIssues = [];
        
        // Validate Bestiary Automator settings if enabled
        if (settings.autoRefillStamina) {
            const automator = findBestiaryAutomator();
            if (!automator) {
                validationIssues.push('Bestiary Automator not available for stamina refill');
            }
        }
        
        if (settings.fasterAutoplay) {
            const automator = findBestiaryAutomator();
            if (!automator) {
                validationIssues.push('Bestiary Automator not available for faster autoplay');
            }
        }
        
        // Log validation results and attempt recovery
        if (validationIssues.length > 0) {
            console.warn('[Raid Hunter] Settings validation issues:', validationIssues);
            
            // Attempt automatic recovery for Bestiary Automator issues
            if (validationIssues.some(issue => issue.includes('Bestiary Automator'))) {
                console.log('[Raid Hunter] Attempting automatic recovery for Bestiary Automator...');
                const healthCheck = checkBestiaryAutomatorHealth();
                if (!healthCheck.healthy) {
                    console.warn('[Raid Hunter] Bestiary Automator health check failed:', healthCheck.reason);
                } else {
                    console.log('[Raid Hunter] Bestiary Automator health check passed, attempting to re-enable settings...');
                    // Re-enable settings if health check passes
                    if (settings.autoRefillStamina) {
                        enableBestiaryAutomatorStaminaRefill();
                    }
                    if (settings.fasterAutoplay) {
                        enableBestiaryAutomatorFasterAutoplay();
                    }
                }
            }
        } else {
            console.log('[Raid Hunter] Settings validation passed');
        }
        
        return validationIssues.length === 0;
    } catch (error) {
        console.error('[Raid Hunter] Error during settings validation:', error);
        return false;
    }
}

// Enable Autoseller's Dragon Plant setting
function enableAutosellerDragonPlant() {
    try {
        // Try to find Autoseller's exported function
        let autoseller = null;
        
        // Method 1: Check window scope
        if (window.autoseller && window.autoseller.enableDragonPlant) {
            autoseller = window.autoseller;
            console.log('[Raid Hunter] Found Autoseller via window object');
        }
        // Method 2: Check context exports
        else if (typeof context !== 'undefined' && context.exports && context.exports.enableDragonPlant) {
            autoseller = context.exports;
            console.log('[Raid Hunter] Found Autoseller via context exports');
        }
        // Method 3: Try mod loader
        else if (window.modLoader && window.modLoader.getModContext) {
            const autosellerContext = window.modLoader.getModContext('autoseller');
            if (autosellerContext && autosellerContext.exports && autosellerContext.exports.enableDragonPlant) {
                autoseller = autosellerContext.exports;
                console.log('[Raid Hunter] Found Autoseller via mod loader');
            }
        }
        
        if (autoseller) {
            console.log('[Raid Hunter] Enabling Dragon Plant via Autoseller...');
            autoseller.enableDragonPlant();
            console.log('[Raid Hunter] Dragon Plant enabled');
            return true;
        } else {
            console.log('[Raid Hunter] Autoseller not available - trying direct approach');
            // Fallback: try to access via global exports
            if (typeof exports !== 'undefined' && exports.enableDragonPlant) {
                exports.enableDragonPlant();
                console.log('[Raid Hunter] Dragon Plant enabled via exports');
                return true;
            }
            return false;
        }
    } catch (error) {
        console.error('[Raid Hunter] Error enabling Dragon Plant:', error);
        return false;
    }
}

/**
 * Gets event name for room ID using game state API (fully dynamic)
 * @param {string} roomId - The room ID
 * @returns {string} The event name or fallback name
 */
function getEventNameForRoomId(roomId) {
    try {
        // Try game state API first (fully dynamic - no hardcoding needed)
        if (globalThis.state?.utils?.ROOM_NAME?.[roomId]) {
            return globalThis.state.utils.ROOM_NAME[roomId];
        }
    } catch (error) {
        console.warn('[Raid Hunter] Error accessing game state API for room name:', error);
    }
    
    // Fallback to hardcoded mapping (only needed for backward compatibility)
    for (const [eventName, mappedRoomId] of Object.entries(getEventToRoomMapping())) {
        if (mappedRoomId === roomId) {
            return eventName;
        }
    }
    
    return `Unknown (${roomId})`;
}

// Language detection function
// Only checks game language, not browser language
// Translation helper
const t = (key) => {
    if (typeof context !== 'undefined' && context.api && context.api.i18n && context.api.i18n.t) {
        return context.api.i18n.t(key);
    }
    // Fallback to key if translation API is not available
    return key;
};

// Helper for dynamic translation with placeholders
const tReplace = (key, replacements) => {
    let text = t(key);
    Object.entries(replacements).forEach(([placeholder, value]) => {
        text = text.replace(`{${placeholder}}`, value);
    });
    return text;
};

// Finds button by text content - supports both English and Portuguese
function findButtonByText(text) {
    const buttons = Array.from(document.querySelectorAll('button'));
    
    // Define text mappings for different languages using translation system
    const textMappings = {
        'Auto-setup': [t('mods.raidHunter.autoSetup'), 'Auto-setup'],
        'Start': [t('mods.raidHunter.start'), 'Start'],
        'Close': [t('mods.raidHunter.closeButton'), 'Close']
    };
    
    // Get the list of possible texts for the given text key
    const possibleTexts = textMappings[text] || [text];
    
    return buttons.find(button => {
        const buttonText = button.textContent.trim();
        return possibleTexts.includes(buttonText) && isElementVisible(button);
    }) || null;
}

// ============================================================================
// 6. RAID END DETECTION FUNCTIONS
// ============================================================================

// Loads automation state from localStorage
function loadAutomationState() {
    const saved = localStorage.getItem('raidHunterAutomationEnabled');
    if (saved !== null) {
        try {
            isAutomationEnabled = JSON.parse(saved);
        } catch (error) {
            console.error('[Raid Hunter] Error parsing automation state:', error);
            isAutomationEnabled = AUTOMATION_DISABLED;
        }
    } else {
        console.log('[Raid Hunter] Using default automation state');
    }
}

// Saves automation state to localStorage
function saveAutomationState() {
    localStorage.setItem('raidHunterAutomationEnabled', JSON.stringify(isAutomationEnabled));
    console.log('[Raid Hunter] Automation state saved');
}

// Toggles automation on/off
function toggleAutomation() {
    isAutomationEnabled = isAutomationEnabled === AUTOMATION_DISABLED ? AUTOMATION_ENABLED : AUTOMATION_DISABLED;
    saveAutomationState(); // Save to localStorage
    updateToggleButton();
    
    // Update coordination system state
    if (window.ModCoordination) {
        window.ModCoordination.updateModState('Raid Hunter', { enabled: isAutomationActive() });
    }
    
    if (isAutomationActive()) {
        console.log('[Raid Hunter] Automation enabled');
        
        // Re-enable monitoring
        setupRaidMonitoring();
        
        // Start delay is applied once before navigation when a raid starts
        console.log('[Raid Hunter] Checking for raids (start delay applies before navigate)');
        checkForExistingRaids();
    } else {
        console.log('[Raid Hunter] Automation disabled');
        
        // Stop stamina tooltip monitoring
        stopStaminaTooltipMonitoring();
        
        releaseRaidResources();
        
        // Stop any ongoing raid monitoring
        if (raidEndCheckInterval) {
            stopRaidEndChecking();
        }
        
        // If we're in autoplay mode, stop it (only if we have control)
        // Switch to manual mode if we have autoplay control
        withControlCheck(window.AutoplayManager, 'Raid Hunter', () => {
                const boardContext = globalThis.state.board.getSnapshot().context;
                if (boardContext.mode === 'autoplay') {
                    globalThis.state.board.send({ type: "setPlayMode", mode: "manual" });
                    console.log('[Raid Hunter] Switched to manual mode (automation disabled)');
                }
        }, 'switch to manual mode');
        
        // Reset automation state
        resetState('automation');
        raidRetryCount = 0;
        if (retryTimeout) {
            clearTimeout(retryTimeout);
            retryTimeout = null;
        }
        
        // Restore quest button appearance when automation is disabled
        restoreQuestButtonAppearance();
        
        // Stop quest button validation monitoring
        stopAutoplayStateMonitoring();
        stopQuestButtonValidation();
    }
}

// Updates the toggle button appearance
function updateToggleButton() {
    const toggleButton = document.querySelector('#raid-hunter-toggle-btn');
    if (!toggleButton) return;
    
    if (isAutomationActive()) {
        toggleButton.textContent = t('mods.raidHunter.enabled');
        toggleButton.className = 'focus-style-visible flex items-center justify-center tracking-wide disabled:cursor-not-allowed disabled:text-whiteDark/60 disabled:grayscale-50 frame-1-green active:frame-pressed-1-green surface-green gap-1 px-2 py-0.5 pb-[3px] pixel-font-16 flex-1 text-whiteHighlight';
    } else {
        toggleButton.textContent = t('mods.raidHunter.disabled');
        toggleButton.className = 'focus-style-visible flex items-center justify-center tracking-wide disabled:cursor-not-allowed disabled:text-whiteDark/60 disabled:grayscale-50 frame-1-red active:frame-pressed-1-red surface-red gap-1 px-2 py-0.5 pb-[3px] pixel-font-16 flex-1 text-whiteHighlight';
    }
}

// ============================================================================
// 7. CORE LOGIC FUNCTIONS
// ============================================================================

// Check if it's safe to reload the page (won't interrupt user's active game)
function isSafeToReload() {
    try {
        const boardContext = globalThis.state?.board?.getSnapshot()?.context;
        
        // Don't reload if game state is unavailable
        if (!boardContext) {
            console.log('[Raid Hunter] Cannot verify game state - skipping reload for safety');
            return false;
        }
        
        // CRITICAL: Check if user is actively playing a game
        if (boardContext.gameStarted) {
            console.log('[Raid Hunter] User is in an active game - skipping reload to avoid interruption');
            return false;
        }
        
        // Check if user is in autoplay mode but this mod doesn't have control
        // This means user manually enabled autoplay or another mod is controlling it
        const currentOwner = window.AutoplayManager?.getCurrentOwner();
        
        if (boardContext.mode === 'autoplay' && currentOwner && currentOwner !== 'Raid Hunter') {
            console.log(`[Raid Hunter] Another mod (${currentOwner}) is autoplaying - skipping reload`);
            return false;
        }
        
        // Safe to reload
        return true;
        
    } catch (error) {
        console.error('[Raid Hunter] Error checking if safe to reload:', error);
        return false; // Fail safe - don't reload on error
    }
}

// Interrupts current raid for higher priority raid
function interruptCurrentRaid(callback) {
    console.log(`[Raid Hunter] Interrupting current raid: ${currentRaidInfo?.name} for higher priority raid`);
    releaseRaidResources();
    
    // Manually reset raid state WITHOUT clearing the queue (we need it for the next raid)
    isCurrentlyRaiding = false;
    const interruptedRaidName = currentRaidInfo?.name;
    currentRaidInfo = null;
    isRaidActive = false;
    raidCountdownEndTime = null;
    
    // Update coordination system state
    if (window.ModCoordination) {
        window.ModCoordination.updateModState('Raid Hunter', { active: false });
    }
    
    // Reset quest button state
    stopAutoplayStateMonitoring();
    stopQuestButtonValidation();
    restoreQuestButtonAppearance();
    
    // Stop stamina tooltip monitoring
    stopStaminaTooltipMonitoring();
    
    // Release autoplay control without reloading
    if (window.AutoplayManager.getCurrentOwner() === 'Raid Hunter') {
        withControlCheck(window.AutoplayManager, 'Raid Hunter', () => {
            const boardContext = globalThis.state.board.getSnapshot().context;
            if (boardContext.mode === 'autoplay') {
                globalThis.state.board.send({ type: "setPlayMode", mode: "manual" });
                console.log('[Raid Hunter] Switched to manual mode (interrupted)');
            }
        }, 'interrupt raid');
    }
    
    console.log(`[Raid Hunter] Successfully interrupted ${interruptedRaidName}`);
    
    // Execute callback after cleanup
    if (typeof callback === 'function') {
        setTimeout(() => callback(), 500);
    }
}

// Stops autoplay when raid ends
async function stopAutoplayOnRaidEnd() {
    try {
        console.log('[Raid Hunter] Raid ended - checking for more raids in queue');
        
        // Handle auto floor progression if applicable
        if (currentRaidInfo) {
            const raidName = currentRaidInfo.name;
            const settings = loadSettings();
            const raidFloors = settings.raidFloors || {};
            const floorSetting = raidFloors[raidName];
            
            if (isAutoFloorMode(floorSetting)) {
                console.log('[Raid Hunter] Auto floor mode active - detecting victory/defeat');
                
                const maxFloor = getAutoMaxFloor(floorSetting);
                
                // Detect victory/defeat
                const isVictory = await detectVictoryDefeat();
                const currentFloor = getCurrentFloor();
                
                // Initialize auto floor state if not exists
                if (!autoFloorState[raidName]) {
                    autoFloorState[raidName] = { currentFloor: 1, consecutiveDefeats: 0 };
                }
                
                const autoState = autoFloorState[raidName];
                
                console.log(`[Raid Hunter] Floor ${currentFloor}: ${isVictory ? 'Victory' : 'Defeat'}`);
                
                if (isVictory) {
                    // Victory: reset defeat counter
                    autoState.consecutiveDefeats = 0;
                    
                    if (currentFloor < maxFloor) {
                        // Advance to next floor
                        const nextFloor = currentFloor + 1;
                        autoState.currentFloor = nextFloor;
                        // Set the floor in game state for next attempt
                        globalThis.state.board.trigger.setState({ 
                            fn: (prev) => ({ ...prev, floor: nextFloor }) 
                        });
                        console.log(`[Raid Hunter] → Floor ${nextFloor}`);
                    } else if (currentFloor === maxFloor) {
                        // Victory on max floor: lock to numeric max floor and exit auto mode
                        autoState.currentFloor = maxFloor;
                        globalThis.state.board.trigger.setState({
                            fn: (prev) => ({ ...prev, floor: maxFloor })
                        });
                        // Update settings to numeric max floor (10/15) so this raid no longer uses auto mode
                        const updatedSettings = loadSettings();
                        if (!updatedSettings.raidFloors) {
                            updatedSettings.raidFloors = {};
                        }
                        updatedSettings.raidFloors[raidName] = maxFloor;
                        localStorage.setItem('raidHunterSettings', JSON.stringify(updatedSettings));
                        console.log(`[Raid Hunter] → Floor ${maxFloor} (victory on max floor, auto mode completed)`);
                    }
                } else {
                    // Defeat: increment consecutive defeat counter
                    autoState.consecutiveDefeats++;
                    
                    if (autoState.consecutiveDefeats >= 10) {
                        // 10 consecutive defeats: set floor to 0 and continue farming
                        autoState.currentFloor = 0;
                        autoState.consecutiveDefeats = 0;
                        // Update settings to floor 0 (exit auto mode)
                        const updatedSettings = loadSettings();
                        if (!updatedSettings.raidFloors) {
                            updatedSettings.raidFloors = {};
                        }
                        updatedSettings.raidFloors[raidName] = 0;
                        localStorage.setItem('raidHunterSettings', JSON.stringify(updatedSettings));
                        console.log(`[Raid Hunter] → Floor 0 (10 consecutive defeats)`);
                    } else {
                        // Continue on current floor (defeat counter persists)
                        console.log(`[Raid Hunter] → Staying on floor ${currentFloor} (${autoState.consecutiveDefeats}/10 defeats)`);
                    }
                }
            }
        }
        
        // CRITICAL: Reset state FIRST to ensure queue rebuild excludes current raid
        isCurrentlyRaiding = false;
        currentRaidInfo = null;
        
        // Update raid state to refresh queue after state reset (queue will be rebuilt without current raid)
        updateRaidState();
        
        // CRITICAL: Double-check queue after a brief delay to ensure state is stable (like Bestiary Automator)
        setTimeout(() => {
            // Refresh queue one more time to ensure it's up-to-date
            updateRaidState();
            
            // Check if there are more raids in the queue
            if (raidQueue.length > 0) {
                console.log(`[Raid Hunter] Found ${raidQueue.length} raid(s) in queue after state refresh - navigating to next raid instead of reloading`);
                
                // Reset remaining state
                raidRetryCount = 0;
                lastRaidTime = 0;
                
                // Restore quest button appearance
                restoreQuestButtonAppearance();
                
                // Stop quest button validation monitoring
                stopAutoplayStateMonitoring();
                stopQuestButtonValidation();
                
                // Stop stamina tooltip monitoring
                stopStaminaTooltipMonitoring();
                
                // Stop raid end checking
                stopRaidEndChecking();
                
                releaseRaidResources();
                
                // Navigate to next raid after cleanup delay (reduced from 2000ms for faster processing)
                setTimeout(() => {
                    // Triple-check automation and queue before processing (robust validation like Bestiary Automator)
                    if (!isAutomationActive()) {
                        console.log('[Raid Hunter] Automation disabled during queue processing');
                        return;
                    }
                    
                    // Refresh queue one final time before processing
                    updateRaidState();
                    
                    if (raidQueue.length > 0) {
                        console.log(`[Raid Hunter] Processing next raid from queue (${raidQueue.length} available)`);
                        processNextRaid();
                    } else {
                        console.log('[Raid Hunter] Queue became empty during processing - no more raids to process');
                        // Fall through to reload logic below
                        handleNoMoreRaids();
                    }
                }, 1000); // Reduced delay for faster queue processing
                
                return; // Exit early - don't reload
            } else {
                // Queue is empty - proceed with normal cleanup
                console.log('[Raid Hunter] No raids in queue after state refresh - proceeding with cleanup');
                handleNoMoreRaids();
            }
        }, 300); // Brief delay to ensure game state is stable
        
        // Early return to prevent immediate reload - actual handling happens in setTimeout above
        return;
        
    } catch (error) {
        console.error('[Raid Hunter] Error stopping autoplay on raid end:', error);
        // Fallback: try to continue with next raid on error
        setTimeout(() => {
            updateRaidState();
            if (raidQueue.length > 0 && isAutomationActive()) {
                console.log('[Raid Hunter] Error recovery: Attempting to process next raid');
                processNextRaid();
            }
        }, 1000);
    }
}

// Helper function to handle cleanup when no more raids are available
function handleNoMoreRaids() {
    try {
        console.log('[Raid Hunter] No more raids in queue - reloading page');
        
        // Reset raid state
        resetState('raid');
        
        // Perform standard raid cleanup
        performRaidCleanup();
        
        // Reload page after cleanup to reset cache, DOM, and check for more raids
        setTimeout(() => {
            if (!isSafeToReload()) return;
            // Check if Mod Settings has disabled auto-reload
            if (window.betterUIConfig?.disableAutoReload) {
                console.log('[Raid Hunter] Auto-reload disabled by Mod Settings - skipping page refresh');
                return;
            }
            location.reload();
        }, 2000); // 2 second delay to allow cleanup
    } catch (error) {
        console.error('[Raid Hunter] Error handling no more raids:', error);
    }
}
        


// Monitors raid list changes to detect when raids end
function setupRaidListMonitoring() {
    if (raidListMonitor) {
        raidListMonitor.unsubscribe();
        raidListMonitor = null;
    }

    if (globalThis.state && globalThis.state.raids) {
        raidListMonitor = globalThis.state.raids.subscribe((state) => {
            safeExecute(() => {
                const currentList = state.context.list || [];
                
                // Check if raid list changed
                if (JSON.stringify(currentList) !== JSON.stringify(lastRaidList)) {
                    console.log('[Raid Hunter] Raid list changed:', {
                        previous: lastRaidList,
                        current: currentList,
                        changeType: currentList.length > lastRaidList.length ? "ADDED" : "REMOVED"
                    });
                    
                    // IMPORTANT: Check conditions BEFORE updating state
                    const raidsAdded = currentList.length > lastRaidList.length;
                    const raidsRemoved = currentList.length < lastRaidList.length;
                    
                    // Check if current raid we're playing is still in the list
                    const currentRaidStillExists = isCurrentlyRaiding && currentRaidInfo && 
                        currentList.some(raid => raid.roomId === currentRaidInfo.roomId);
                    
                    // Update state consistently (this updates lastRaidList)
                    updateRaidState();
                    
                    // If raids were removed and we were currently raiding, stop autoplay
                    // OR if our specific raid is no longer in the list (even if new raids appeared)
                    if ((raidsRemoved && isCurrentlyRaiding) || (isCurrentlyRaiding && !currentRaidStillExists)) {
                        console.log('[Raid Hunter] Raid ended (current raid no longer in list)');
                        stopAutoplayOnRaidEnd();
                    }
                    
                    // If new raids were added, process next raid (raids have priority over current autoplay)
                    if (raidsAdded) {
                        console.log(`[Raid Hunter] New raid detected`);
                        if (isAutomationEnabled === AUTOMATION_ENABLED) {
                            // Check if we should interrupt current raid for higher priority raid
                            if (isCurrentlyRaiding && currentRaidInfo) {
                                // Get highest priority from updated queue
                                if (raidQueue.length > 0) {
                                    sortRaidQueue();
                                    const nextRaid = raidQueue[0];
                                    
                                    // Only interrupt if new raid has HIGHER priority than current raid, or same priority but expires sooner
                                    const shouldInterrupt = (nextRaid.priority < currentRaidInfo.priority) || 
                                                          (nextRaid.priority === currentRaidInfo.priority && nextRaid.expiresAt < (currentRaidInfo.expiresAt || Infinity));
                                    
                                    if (shouldInterrupt) {
                                        const reason = nextRaid.priority < currentRaidInfo.priority ? 
                                            'higher priority' : 'same priority but expires sooner';
                                        console.log(`[Raid Hunter] ${reason} raid detected: ${nextRaid.name} (Priority: ${nextRaid.priority}) vs current: ${currentRaidInfo.name} (Priority: ${currentRaidInfo.priority}) - switching`);
                                        
                                        // Check if Better Tasker should block low priority raids
                                        // HIGH and MEDIUM priority raids always proceed
                                        if (nextRaid.priority === RAID_PRIORITY.LOW) {
                                            const betterTaskerState = window.betterTaskerState;
                                            
                                            // Allow low priority raids if Better Tasker is in "New Task+" mode
                                            if (betterTaskerState && betterTaskerState.taskerState === 'new_task_only') {
                                                console.log('[Raid Hunter] Better Tasker is in "New Task+" mode - low priority raid can proceed');
                                                // Continue to interrupt logic below
                                            } 
                                            // Only block if Better Tasker is in full automation mode with active operations
                                            else if (betterTaskerState && betterTaskerState.taskerState === 'enabled') {
                                                if (betterTaskerState.hasActiveTask === true || 
                                                    betterTaskerState.taskHuntingOngoing === true ||
                                                    betterTaskerState.taskOperationInProgress === true ||
                                                    betterTaskerState.pendingTaskCompletion === true ||
                                                    (window.AutoplayManager?.getCurrentOwner && 
                                                     window.AutoplayManager.getCurrentOwner() === 'Better Tasker')) {
                                                    console.log('[Raid Hunter] Better Tasker is active (full automation) - low priority raid should wait');
                                                    return; // Don't interrupt
                                                }
                                            }
                                        }
                                        
                                        // Interrupt current raid and switch to higher priority or sooner expiring raid
                                        interruptCurrentRaid(() => {
                                            processNextRaid(true); // Allow interrupt
                                        });
                                        return;
                                    } else {
                                        console.log(`[Raid Hunter] New raid ${nextRaid.name} has same or lower priority than current raid ${currentRaidInfo.name} - continuing current raid`);
                                        return; // Don't switch
                                    }
                                }
                            }
                            
                            // Normal processing when not currently raiding
                            console.log('[Raid Hunter] Processing next raid');
                            processNextRaid();
                        } else {
                            console.log('[Raid Hunter] New raids detected but automation is disabled - not processing');
                        }
                    }

                    // Update UI availability for event raids in settings modal, if open
                    try { applyEventRaidAvailabilityUI(); } catch (_) {}
                }
            });
        });
    }
}

// Periodic check for raid end (backup method) - only runs when needed
function startRaidEndChecking() {
    if (raidEndCheckInterval) {
        clearInterval(raidEndCheckInterval);
    }
    
    raidEndCheckInterval = setInterval(() => {
        safeExecute(() => {
            try {
                // Only check if we're actually in a raid and autoplay mode
                const boardContext = globalThis.state.board.getSnapshot().context;
                
                // If not in autoplay mode or not currently raiding, stop checking
                if (boardContext.mode !== 'autoplay' || !isCurrentlyRaiding) {
                    stopRaidEndChecking();
                    return;
                }
                
                // Update raid state first
                updateRaidState();
                
                const raidState = globalThis.state.raids.getSnapshot();
                const currentRaidList = raidState.context.list || [];
                
                // Check if no raids are available but we're still in autoplay
                if (currentRaidList.length === 0) {
                    console.log('[Raid Hunter] No raids available');
                    stopAutoplayOnRaidEnd();
                    return;
                }
                
                // Check if there's a better raid in the queue than the current one
                if (currentRaidInfo && raidQueue.length > 0) {
                    // Sort queue and check if there's a better raid
                    sortRaidQueue();
                    const bestRaid = raidQueue[0];
                    
                    const shouldSwitch = (bestRaid.priority < currentRaidInfo.priority) || 
                                       (bestRaid.priority === currentRaidInfo.priority && bestRaid.expiresAt < (currentRaidInfo.expiresAt || Infinity));
                    
                    if (shouldSwitch && bestRaid.roomId !== currentRaidInfo.roomId) {
                        const reason = bestRaid.priority < currentRaidInfo.priority ? 
                            'higher priority' : 'same priority but expires sooner';
                        console.log(`[Raid Hunter] Periodic check: ${reason} raid detected: ${bestRaid.name} vs current: ${currentRaidInfo.name} - switching`);
                        
                        // Check Better Tasker blocking for low priority raids
                        if (bestRaid.priority === RAID_PRIORITY.LOW) {
                            const betterTaskerState = window.betterTaskerState;
                            if (betterTaskerState && betterTaskerState.taskerState === 'enabled') {
                                if (betterTaskerState.hasActiveTask === true || 
                                    betterTaskerState.taskHuntingOngoing === true ||
                                    betterTaskerState.taskOperationInProgress === true ||
                                    betterTaskerState.pendingTaskCompletion === true) {
                                    console.log('[Raid Hunter] Better Tasker is active - low priority raid should wait');
                                    return;
                                }
                            }
                        }
                        
                        interruptCurrentRaid(() => {
                            processNextRaid(true);
                        });
                        return;
                    }
                }
                
                // For LOW priority raids: Monitor Better Tasker and yield if it becomes active
                if (tryYieldLowPriorityRaidToBetterTasker('periodic check')) {
                    return;
                }
                
                // Look for raid-specific UI elements that might indicate raid ended
                const raidEndIndicators = [
                    'Raid completed',
                    'Raid finished',
                    'Raid ended',
                    'No more raids available',
                    'All raids completed'
                ];
                
                const hasRaidEndIndicator = raidEndIndicators.some(text => 
                    document.body.textContent.includes(text)
                );
                
                if (hasRaidEndIndicator) {
                    console.log('[Raid Hunter] Raid ended');
                    stopAutoplayOnRaidEnd();
                    return;
                }
                
        } catch (error) {
            console.error('[Raid Hunter] Error in raid end checking:', error);
        }
    });
}, RAID_END_CHECK_INTERVAL);
}

// Stops the periodic raid end checking
function stopRaidEndChecking() {
    if (raidEndCheckInterval) {
        clearInterval(raidEndCheckInterval);
        raidEndCheckInterval = null;
    }
}

// ============================================================================
// 8. SETTINGS MODAL
// ============================================================================

/**
 * Handles events and raids via API
 * @param {string} roomId - The room ID for the raid/event
 */
async function handleEventOrRaid(roomId) {
    if (!roomId) {
        console.log('[Raid Hunter] No room ID provided for raid');
        return;
    }

    // Check if automation is still enabled before starting
    if (!isAutomationActive()) {
        cancelCurrentRaid('automation disabled before starting');
        return;
    }

    console.log(`[Raid Hunter] Starting raid automation for room ID: ${roomId}`);
    
    // Show toast notification
    showRaidStartToast();

    // Load settings once at the beginning (used throughout the function)
    const settings = loadSettings();

    // Get raid name at function scope so it's accessible throughout the function
    const raidName = getEventNameForRoomId(roomId);

    // Warm the private setups of the raid map during the start delay (admin feature; no-op otherwise).
    try {
        const floorSetting = (settings.raidFloors || {})[raidName];
        const prefetchFloor = isAutoFloorMode(floorSetting)
            ? (autoFloorState[raidName]?.currentFloor ?? 1)
            : (Number(floorSetting) || 0);
        window.BestiaryRunsSite?.prefetch?.(roomId, prefetchFloor);
    } catch (error) { /* optional */ }

    try {
        // Fixed initial delay before navigation
        const startDelay = DEFAULT_START_DELAY * 1000;
        console.log(`[Raid Hunter] Waiting ${DEFAULT_START_DELAY}s before navigation...`);
        await new Promise(resolve => setTimeout(resolve, startDelay));
        
        // Check automation status after initial delay
        if (!isAutomationActive()) {
            cancelCurrentRaid('automation disabled during navigation delay');
            return;
        }
        
        // Navigate to the raid map
        console.log('[Raid Hunter] Navigating to raid map...');
        window.ModCoordination?.markProgrammaticNavigation('raid-hunter');
        globalThis.state.board.send({
            type: 'selectRoomById',
            roomId: roomId
        });
        const roomReady = await waitForRoomSelection(roomId);
        if (!roomReady) {
            await sleep(NAVIGATION_DELAY);
            if (String(getCurrentRoomId()) !== String(roomId)) {
                throw new Error(`Failed to navigate to room ${roomId}`);
            }
        }
        
        // Set floor for this raid (default to 0 if not configured)
        const raidFloors = settings.raidFloors || {};
        if (raidName) {
            const floorSetting = raidFloors[raidName] !== undefined ? raidFloors[raidName] : 0;
            let floor;
            
            if (isAutoFloorMode(floorSetting)) {
                // Auto mode: use tracked auto floor state, defaulting to 1
                if (!autoFloorState[raidName]) {
                    autoFloorState[raidName] = { currentFloor: 1, consecutiveDefeats: 0 };
                }
                floor = autoFloorState[raidName].currentFloor;
                console.log(`[Raid Hunter] Auto floor mode for ${raidName} - setting floor to ${floor} (consecutive defeats: ${autoFloorState[raidName].consecutiveDefeats})`);
            } else {
                // Numeric floor setting
                floor = floorSetting;
                console.log(`[Raid Hunter] Setting floor to ${floor} for ${raidName}`);
            }
            
            globalThis.state.board.send({ type: 'setFloor', floor }); // native: also rebuilds the floor's enemy layout
            await sleep(100);
        }
        
        console.log('[Raid Hunter] Navigation completed');
        
        // Set up auto floor game end monitoring BEFORE starting autoplay (so we catch the first game's results)
        if (raidName && settings.raidFloors && isAutoFloorMode(settings.raidFloors[raidName])) {
            console.log('[Raid Hunter] Setting up auto floor monitoring early (before autoplay starts)');
            setupAutoFloorGameEndMonitoring();
        }
        
        // Check automation status after navigation
        if (!isAutomationActive()) {
            cancelCurrentRaid('automation disabled after navigation');
            return;
        }
        
        // Post-navigation settings validation
        console.log('[Raid Hunter] Validating settings after navigation...');
        validateSettingsAfterNavigation();
    } catch (error) {
        console.error('[Raid Hunter] Error navigating to map via API:', error);
        handleRaidFailure('Failed to navigate to map');
        return;
    }
    
    // Get user's selected setup method (per-raid or global)
    const setupMethod = getRaidSetupMethod(raidName);
    
    // Find and click the appropriate setup button
    console.log(`[Raid Hunter] Looking for ${setupMethod} button...`);
    const setupButton = await findButtonWithRetries(
        () => findSetupButton(setupMethod),
        `${setupMethod} button`
    );
    if (!setupButton) {
        console.log(`[Raid Hunter] ${setupMethod} button not found`);
        handleRaidFailure(`${setupMethod} button not found`);
        return;
    }
    
    console.log(`[Raid Hunter] Clicking ${setupMethod} button...`);
    setupButton.click();
    await sleep(AUTO_SETUP_DELAY);
    
    // Check automation status after auto-setup
    if (!isAutomationActive()) {
        cancelCurrentRaid('automation disabled after auto-setup');
        return;
    }

    // Enable autoplay mode
    console.log('[Raid Hunter] Enabling autoplay mode...');
    const autoplayEnabled = ensureAutoplayMode();
    if (!autoplayEnabled) {
        cancelCurrentRaid('autoplay mode could not be enabled (blocked by Stamina Optimizer or other mod)');
        return;
    }
    await new Promise(resolve => setTimeout(resolve, AUTOPLAY_SETUP_DELAY));
    
    // Check automation status after enabling autoplay
    if (!isAutomationActive()) {
        cancelCurrentRaid('automation disabled after enabling autoplay');
        return;
    }
    
    // Calculate and display sleep duration based on raid expiration
    try {
        const raidState = globalThis.state.raids.getSnapshot();
        const currentRaidList = raidState.context.list || [];
        const currentRaid = currentRaidList.find(raid => raid.roomId === roomId);
        
        if (currentRaid && currentRaid.expiresAt) {
            const now = Date.now();
            const sleepDuration = currentRaid.expiresAt - now;
            const sleepMinutes = Math.round(sleepDuration / 1000 / 60);
            const sleepHours = Math.floor(sleepMinutes / 60);
            const remainingMinutes = sleepMinutes % 60;
            
            if (sleepDuration > 0) {
                const timeString = sleepHours > 0 ? 
                    `${sleepHours}h ${remainingMinutes}m` : 
                    `${remainingMinutes}m`;
                console.log(`[Raid Hunter] Autoplay enabled! Script will sleep for ${timeString} until raid expires`);
                console.log(`[Raid Hunter] Raid expires at: ${new Date(currentRaid.expiresAt).toLocaleString()}`);
            } else {
                console.log('[Raid Hunter] Warning: Raid has already expired!');
            }
        }
    } catch (error) {
        console.error('[Raid Hunter] Error calculating sleep duration:', error);
    }

    applyRaidAutomatorSettings(raidName);
    if (settings.enableDragonPlant) {
        console.log('[Raid Hunter] Dragon Plant enabled - enabling via Autoseller...');
        enableAutosellerDragonPlant();
    }
    
    // CRITICAL FIX: Wait for Bestiary Automator to initialize (standardized timing)
    console.log('[Raid Hunter] Waiting for Bestiary Automator to initialize...');
    await new Promise(resolve => setTimeout(resolve, BESTIARY_INIT_WAIT));
    
    // Check stamina before attempting to start raid
    console.log('[Raid Hunter] Checking stamina status...');
    const staminaCheck = hasInsufficientStamina();
    
    if (staminaCheck.insufficient) {
        console.log(`[Raid Hunter] Insufficient stamina (needs ${staminaCheck.cost}) - starting monitoring`);
        
        // Start stamina recovery monitoring (tooltip + API for progress) with continuous monitoring
        const continuousStaminaMonitoring = createStaminaMonitoringCallback(
            'Stamina recovered - clicking Start button',
            'Raid started successfully after stamina recovery'
        );
        
        startStaminaTooltipMonitoring(continuousStaminaMonitoring, staminaCheck.cost); // Pass required stamina
        
        return; // Exit - monitoring will handle the rest
    }
    
    console.log('[Raid Hunter] Stamina sufficient - checking automation status...');
    
    // Check automation status before clicking Start button
    if (!isAutomationActive()) {
        cancelCurrentRaid('automation disabled before starting raid');
        return;
    }

    // Find and click Start button with retry logic (especially needed after interrupts / background tabs)
    console.log('[Raid Hunter] Looking for Start button...');
    const startButton = await findButtonWithRetries(
        () => findButtonByText('Start'),
        'Start button'
    );
    if (!startButton) {
        console.log('[Raid Hunter] Start button not found after all retries');
        handleRaidFailure('Start button not found');
        return;
    }

    console.log('[Raid Hunter] Clicking Start button...');
    startButton.click();
    await sleep(AUTOMATION_CHECK_DELAY);
    
    // Final check after clicking Start button
    if (!isAutomationActive()) {
        cancelCurrentRaid('automation disabled after clicking Start');
        return;
    }
    
    // Now that Start button is clicked, modify quest button to show raiding state
    modifyQuestButtonForRaiding();
    
    // Start monitoring autoplay state changes
    startAutoplayStateMonitoring();
    
    // Auto floor game end monitoring should already be set up (done earlier after navigation)
    // But set it up again here if it wasn't set up earlier (fallback)
    if (raidName && settings.raidFloors && isAutoFloorMode(settings.raidFloors[raidName])) {
        if (!autoFloorBoardSubscription) {
            console.log('[Raid Hunter] Auto floor monitoring not set up earlier - setting up now');
            setupAutoFloorGameEndMonitoring();
        }
    }
    
    // Start continuous stamina monitoring for depletion during autoplay (recursive)
    const continuousStaminaMonitoring = () => {
        console.log('[Raid Hunter] Stamina recovered - checking autoplay state');
        
        // Check if still valid to continue
        if (!isAutomationActive() || !isCurrentlyRaiding) {
            console.log('[Raid Hunter] Raid no longer active during stamina recovery');
            stopStaminaTooltipMonitoring();
            return;
        }
        
        // Check if user is still on correct raid map
        if (!isOnCorrectRaidMap()) {
            console.log('[Raid Hunter] User changed map - stopping stamina monitoring');
            stopStaminaTooltipMonitoring();
            return;
        }
        
        // Check if autoplay session is actually running (not just mode enabled)
        const boardContext = globalThis.state.board.getSnapshot().context;
        const isAutoplayMode = boardContext.mode === 'autoplay';
        const isAutoplaySessionRunning = boardContext.isRunning || boardContext.autoplayRunning;
        const isGameInProgress = boardContext.gameStarted; // Check if battle is ongoing
        
        if ((isAutoplayMode && isAutoplaySessionRunning) || isGameInProgress) {
            // Autoplay session is running OR battle is in progress - check if we need to monitor stamina
            const staminaCheck = hasInsufficientStamina();
            if (staminaCheck.insufficient) {
                // Stamina is actually depleted - restart recovery monitoring
                console.log('[Raid Hunter] Autoplay running but stamina depleted - restarting stamina recovery monitoring');
                startStaminaTooltipMonitoring(continuousStaminaMonitoring);
            } else {
                // Stamina is sufficient and autoplay is running - monitor for depletion instead
                console.log('[Raid Hunter] Autoplay running with sufficient stamina - monitoring for depletion');
                watchStaminaDepletion(() => {
                    startStaminaTooltipMonitoring(continuousStaminaMonitoring);
                });
            }
        } else {
            // Autoplay session is not running and no battle in progress - need to click Start button
            console.log('[Raid Hunter] Autoplay session not running - clicking Start button');
            
            // Wait if page is transitioning (visibility change in progress)
            if (isPageVisibilityTransitioning) {
                console.log('[Raid Hunter] Page visibility transition in progress - waiting before clicking Start');
                setTimeout(() => {
                    // Retry the callback after transition completes
                    continuousStaminaMonitoring();
                }, 2500); // Wait slightly longer than transition flag
                return;
            }
            
            // Find and click Start button with retry logic
            const tryClickStart = (retries = 3, delay = 500) => {
                const startButton = findButtonByText('Start');
                if (!startButton) {
                    if (retries > 0) {
                        console.log(`[Raid Hunter] Start button not found - retrying in ${delay}ms (${retries} retries left)`);
                        setTimeout(() => tryClickStart(retries - 1, delay), delay);
                    } else {
                        console.log('[Raid Hunter] Start button not found after stamina recovery (all retries exhausted)');
                        // Don't cancel raid - just restart monitoring in case button appears later
                        startStaminaTooltipMonitoring(continuousStaminaMonitoring);
                        return;
                    }
                    return;
                }
                
                console.log('[Raid Hunter] Clicking Start button after stamina recovery...');
                startButton.click();
                
                // Continue monitoring for stamina depletion
                startStaminaTooltipMonitoring(continuousStaminaMonitoring);
            };
            
            tryClickStart();
        }
    };
    
    startStaminaTooltipMonitoring(continuousStaminaMonitoring);
    
    console.log('[Raid Hunter] Raid automation sequence completed');
    
    // Verify raid actually started by checking if we're in autoplay mode
    setTimeout(() => {
        verifyRaidStarted();
    }, 1000);
    
    // Start the actual sleep timer for the raid duration
    startRaidSleepTimer(roomId);
}

// Verify that the raid actually started
function verifyRaidStarted() {
    try {
        const boardContext = globalThis.state.board.getSnapshot().context;
        if (boardContext.mode === 'autoplay') {
            console.log('[Raid Hunter] Raid verification successful - in autoplay mode');
            raidRetryCount = 0; // Reset retry count on success
        } else {
            console.log('[Raid Hunter] Raid verification failed - not in autoplay mode');
            handleRaidFailure('Raid failed to start - not in autoplay mode');
        }
    } catch (error) {
        console.error('[Raid Hunter] Error verifying raid start:', error);
        handleRaidFailure('Error verifying raid start');
    }
}

// Only the running raid has a sleep timer
let raidSleepTimeout = null;
let raidSleepStatusInterval = null;

function clearRaidSleepTimer() {
    clearTimeout(raidSleepTimeout);
    clearInterval(raidSleepStatusInterval);
    raidSleepTimeout = null;
    raidSleepStatusInterval = null;
}

// Every raid exit goes through here
function releaseRaidResources() {
    clearRaidSleepTimer();
    restoreBestiaryAutomatorSettings();
}

// Start the actual sleep timer for raid duration
function startRaidSleepTimer(roomId) {
    try {
        const raidState = globalThis.state.raids.getSnapshot();
        const currentRaidList = raidState.context.list || [];
        const currentRaid = currentRaidList.find(raid => raid.roomId === roomId);
        
        if (currentRaid && currentRaid.expiresAt) {
            const now = Date.now();
            const sleepDuration = currentRaid.expiresAt - now;
            
            if (sleepDuration > 0) {
                const sleepMinutes = Math.round(sleepDuration / 1000 / 60);
                const sleepHours = Math.floor(sleepMinutes / 60);
                const remainingMinutes = sleepMinutes % 60;
                const timeString = sleepHours > 0 ? 
                    `${sleepHours}h ${remainingMinutes}m` : 
                    `${remainingMinutes}m`;
                
                const raidName = getEventNameForRoomId(roomId) || 'Unknown Raid';
                console.log(`[Raid Hunter] Starting sleep timer for ${timeString} until raid expires (${raidName})`);
                console.log(`[Raid Hunter] Stopping interfering monitoring (keeping autoplay monitoring for map switch detection)`);
                
                // Stop interfering monitoring (but keep autoplay state monitoring for map switch detection)
                if (raidEndCheckInterval) {
                    clearInterval(raidEndCheckInterval);
                    raidEndCheckInterval = null;
                }
                if (questLogMonitorInterval) {
                    clearInterval(questLogMonitorInterval);
                    questLogMonitorInterval = null;
                }
                if (raidListMonitor) {
                    raidListMonitor.unsubscribe();
                    raidListMonitor = null;
                }
                setupRaidListMonitoring();
                
                // NOTE: We intentionally keep autoplay state monitoring AND stamina tooltip monitoring running
                
                // Set up the sleep timer
                clearRaidSleepTimer();
                raidSleepTimeout = setTimeout(() => {
                    console.log(`[Raid Hunter] Raid sleep timer expired - checking for new raids`);
                    releaseRaidResources();
                    isCurrentlyRaiding = false;
                    currentRaidInfo = null;
                    
                    // Update coordination system state
                    if (window.ModCoordination) {
                        window.ModCoordination.updateModState('Raid Hunter', { active: false });
                    }
                    
                    updateRaidState();
                    checkForExistingRaids();
                }, sleepDuration);
                
                // Optional: Status updates every 10 minutes (less frequent)
                raidSleepStatusInterval = setInterval(() => {
                    const remaining = Math.round((currentRaid.expiresAt - Date.now()) / 1000 / 60);
                    if (remaining > 0) {
                        console.log(`[Raid Hunter] Raid in progress - ${remaining} minutes remaining`);
                    } else {
                        clearInterval(raidSleepStatusInterval);
                    }
                }, 10 * 60 * 1000); // Every 10 minutes
                
            } else {
                console.log('[Raid Hunter] Raid has already expired!');
            }
        }
    } catch (error) {
        console.error('[Raid Hunter] Error starting raid sleep timer:', error);
    }
}




// Handle raid failure with retry logic
function handleRaidFailure(reason) {
    console.log(`[Raid Hunter] Raid failed: ${reason}`);
    releaseRaidResources();
    
    raidRetryCount++;
    
    if (raidRetryCount < maxRetryAttempts) {
        console.log(`[Raid Hunter] Retrying raid (attempt ${raidRetryCount}/${maxRetryAttempts}) in 5 seconds...`);
        
        // Put the raid back in the queue for retry (only if still enabled)
        if (currentRaidInfo) {
            const settings = loadSettings();
            const enabledMaps = settings.enabledRaidMaps || [];
            if (enabledMaps.includes(currentRaidInfo.name)) {
                // Preserve priority when re-queueing
                const priority = currentRaidInfo.priority || getRaidPriority(currentRaidInfo.name);
                raidQueue.unshift({
                    ...currentRaidInfo,
                    priority: priority
                }); // Put back at front of queue
                const priorityLabel = getPriorityLabel(priority);
                console.log(`[Raid Hunter] Retry: ${currentRaidInfo.name} (Priority: ${priorityLabel}) is still enabled, adding back to queue`);
            } else {
                console.log(`[Raid Hunter] Retry: ${currentRaidInfo.name} is no longer enabled, not retrying`);
            }
        }
        
        // Reset state and retry after delay
        isCurrentlyRaiding = false;
        currentRaidInfo = null;
        
        // Restore quest button appearance when raid fails
        restoreQuestButtonAppearance();
        
        // Stop quest button validation monitoring
        stopAutoplayStateMonitoring();
        stopQuestButtonValidation();
        
        // Stop stamina tooltip monitoring
        stopStaminaTooltipMonitoring();
        
        retryTimeout = setTimeout(() => {
            // Check if raid processing can proceed
            if (canProcessRaid('retry') && raidQueue.length > 0) {
                console.log('[Raid Hunter] Retrying raid after failure...');
                processNextRaid();
            }
        }, RAID_FAILURE_RETRY_DELAY);
    } else {
        console.log('[Raid Hunter] Max retry attempts reached - giving up on this raid');
        
        // Reset state and move to next raid
        isCurrentlyRaiding = false;
        currentRaidInfo = null;
        raidRetryCount = 0;
        
        // Restore quest button appearance when max retries reached
        restoreQuestButtonAppearance();
        
        // Stop quest button validation monitoring
        stopAutoplayStateMonitoring();
        stopQuestButtonValidation();
        
        // Stop stamina tooltip monitoring
        stopStaminaTooltipMonitoring();
        
        // Process next raid if available
        if (raidQueue.length > 0) {
            setTimeout(() => {
                // Check if raid processing can proceed
                if (canProcessRaid('next raid processing')) {
                    processNextRaid();
                }
            }, NEXT_RAID_DELAY);
        }
    }
}

function ensureAutoplayMode() {
    // HIGH and MEDIUM priority raids take control from anyone (including Better Tasker)
    // LOW priority raids MUST yield to Better Tasker when it becomes active
    const currentOwner = window.AutoplayManager.getCurrentOwner();
    const isHighPriorityRaid = currentRaidInfo && currentRaidInfo.priority === RAID_PRIORITY.HIGH;
    const isMediumPriorityRaid = currentRaidInfo && currentRaidInfo.priority === RAID_PRIORITY.MEDIUM;
    const isLowPriorityRaid = currentRaidInfo && currentRaidInfo.priority === RAID_PRIORITY.LOW;
    
    // For LOW priority raids: Check Better Tasker BEFORE taking control
    if (isLowPriorityRaid) {
        const betterTaskerState = window.betterTaskerState;
        // Check if Better Tasker is active and should take priority
        if (betterTaskerState && betterTaskerState.taskerState === 'enabled') {
            if (betterTaskerState.hasActiveTask === true || 
                betterTaskerState.taskHuntingOngoing === true ||
                betterTaskerState.taskOperationInProgress === true ||
                betterTaskerState.pendingTaskCompletion === true ||
                currentOwner === 'Better Tasker') {
                console.log(`[Raid Hunter] Better Tasker is active - LOW priority raid yields control`);
                // Release control to allow Better Tasker to take over
                if (currentOwner === 'Raid Hunter') {
                    window.AutoplayManager.releaseControl('Raid Hunter');
                }
                return false;
            }
        }
    }
    
    if (currentOwner && currentOwner !== 'Raid Hunter') {
        // HIGH and MEDIUM priority raids take control from anyone
        if (isHighPriorityRaid || isMediumPriorityRaid) {
            const priorityLabel = isHighPriorityRaid ? 'HIGH' : 'MEDIUM';
            console.log(`[Raid Hunter] Taking autoplay control from ${currentOwner} for ${priorityLabel} priority raid`);
            window.AutoplayManager.currentOwner = 'Raid Hunter';
        } 
        // Low priority raids take control from Stamina Optimizer, Better Boosted Maps, and others (but not Better Tasker)
        else if (isLowPriorityRaid && currentOwner !== 'Better Tasker') {
            console.log(`[Raid Hunter] Taking autoplay control from ${currentOwner} for low priority raid`);
            window.AutoplayManager.currentOwner = 'Raid Hunter';
        }
        // Better Tasker has control - LOW priority raid yields
        else if (isLowPriorityRaid && currentOwner === 'Better Tasker') {
            console.log(`[Raid Hunter] Better Tasker has control - LOW priority raid yields`);
            return false;
        }
    }
    
    
    // Special handling for LOW priority raids taking control from Stamina Optimizer
    if (isLowPriorityRaid && currentOwner === 'Stamina Optimizer') {
        // Use ModCoordination to force take control from Stamina Optimizer for raid processing
        if (window.ModCoordination) {
            const controlGranted = window.ModCoordination.requestControl('autoplay', 'Raid Hunter', { force: true });
            if (controlGranted) {
                console.log('[Raid Hunter] Force took autoplay control from Stamina Optimizer for LOW priority raid');
            } else {
                console.log('[Raid Hunter] Failed to take autoplay control from Stamina Optimizer');
                return false;
            }
        }
    }

    // Request control and keep it (don't use withControl which releases immediately)
    // If we already set currentOwner above, requestControl should succeed or already be ours
    if (!window.AutoplayManager.requestControl('Raid Hunter')) {
        console.log('[Raid Hunter] Cannot enable autoplay mode - controlled by another mod');
        return false;
    }
    
    const boardContext = globalThis.state.board.getSnapshot().context;
    const currentMode = boardContext.mode;

    if (currentMode !== 'autoplay') {
        const priorityLabel = getPriorityLabel(isHighPriorityRaid ? RAID_PRIORITY.HIGH : isMediumPriorityRaid ? RAID_PRIORITY.MEDIUM : RAID_PRIORITY.LOW);
        globalThis.state.board.send({ type: "setPlayMode", mode: "autoplay" });
        console.log(`[Raid Hunter] Switched to autoplay mode (${priorityLabel} priority raid)`);
        return true;
    }
    
    // Already in autoplay mode, but we still have control now
    return true;
}

// Checks for existing raids.
async function checkForExistingRaids() {
    // Prevent duplicate calls
    if (isCheckingExistingRaids) {
        return;
    }
    
    // Boot callback can fire after a crash-reload before game state exists; next trigger retries.
    if (!globalThis.state?.raids) {
        console.warn('[Raid Hunter] Game state not ready - skipping existing raid check');
        return;
    }

    try {
        isCheckingExistingRaids = true;

        // Check if automation is enabled
        if (!isAutomationActive()) {
            console.log('[Raid Hunter] Automation is disabled - skipping existing raid check');
            return;
        }
        
        // First check if there are any raids available in the raid state
        const raidState = globalThis.state.raids.getSnapshot();
        const currentRaidList = raidState.context.list || [];
        
        if (currentRaidList.length === 0) {
            console.log('[Raid Hunter] No raids currently available');
            return;
        }
        
        console.log('[Raid Hunter] Found existing raids:', currentRaidList.length);
        
        // Check if we're already in autoplay mode and on a raid map
        const boardContext = globalThis.state.board.getSnapshot().context;
        if (boardContext.mode === 'autoplay') {
            // Check if we're on a raid map to determine if we're actually raiding
            const currentRoomId = getCurrentRoomId();
            const settings = loadSettings();
            const enabledMaps = settings.enabledRaidMaps || [];
            
            // Find if current room matches any enabled raid
            let matchingRaid = null;
            for (const raid of currentRaidList) {
                const raidName = getEventNameForRoomId(raid.roomId);
                if (raid.roomId === currentRoomId && enabledMaps.includes(raidName)) {
                    matchingRaid = raid;
                    break;
                }
            }
            
            if (matchingRaid) {
                const raidName = getEventNameForRoomId(matchingRaid.roomId);
                const priority = getRaidPriority(raidName);
                const priorityLabel = getPriorityLabel(priority, true);
                
                console.log('[Raid Hunter] ═══════════════════════════════════════════════════════════');
                console.log('[Raid Hunter] RESUMING EXISTING RAID');
                console.log('[Raid Hunter]   - Raid Name:', raidName);
                console.log('[Raid Hunter]   - Room ID:', matchingRaid.roomId);
                console.log('[Raid Hunter]   - Priority:', priorityLabel);
                console.log('[Raid Hunter] ═══════════════════════════════════════════════════════════');
                
                // Log priority information for medium priority raids
                if (priority === RAID_PRIORITY.MEDIUM) {
                    console.log('[Raid Hunter] This is a MEDIUM PRIORITY raid - does not yield to Better Tasker');
                }
                
                isCurrentlyRaiding = true;
                currentRaidInfo = {
                    name: raidName,
                    roomId: matchingRaid.roomId,
                    priority: priority,
                    expiresAt: matchingRaid.expiresAt || Infinity
                };
                applyRaidAutomatorSettings(currentRaidInfo.name);
                
                // Modify quest button to show raiding state
                modifyQuestButtonForRaiding();
                
                // Start monitoring autoplay state changes
                startAutoplayStateMonitoring();
                
                startRaidEndChecking(); // Start monitoring for raid end
                return;
            } else {
                console.log('[Raid Hunter] In autoplay mode but not on a raid map - proceeding with normal raid processing');
                // Continue with normal raid processing below
            }
        }
        
        // Update raid queue and process next raid
        updateRaidState();
        if (raidQueue.length > 0) {
            console.log(`[Raid Hunter] Found ${raidQueue.length} raids available - processing next raid`);
            
            // If we're currently in autoplay mode but not on a raid map, raids have priority
            // We should stop current autoplay and switch to the raid
            if (boardContext.mode === 'autoplay' && !isCurrentlyRaiding) {
                console.log('[Raid Hunter] Currently autoplaying on non-raid map - raids have priority, switching to raid');
            }
            
            // Start delay is applied once before navigation inside the raid start path
            processNextRaid();
        } else {
            const settings = loadSettings();
            const enabledMaps = settings.enabledRaidMaps || [];
            if (enabledMaps.length === 0) {
                console.log('[Raid Hunter] No raid maps enabled in settings - please configure which raids to auto-raid');
                console.log('[Raid Hunter] Click the Settings button in the Raid Monitor to enable raid maps');
            } else {
                console.log('[Raid Hunter] No enabled raids found in UI, but raids are available');
            }
        }
    } catch (error) {
        console.error("[Raid Hunter] Error checking for existing raids:", error);
    } finally {
        isCheckingExistingRaids = false;
    }
}

// Sets up Board Analyzer coordination — the 'modActiveChanged' subscription in init() (see
// "Subscribe to mod state changes instead of polling") already reacts to every future state
// change; this just does one immediate sync in case Board Analyzer/Manual Runner is already
// active at load time. Used to be a 2s setInterval poll doing the same job redundantly (the
// event listener already had it covered, per the old "legacy polling - will be replaced by
// events" comment at its call site) — removed.
function setupBoardAnalyzerCoordination() {
    handleBoardAnalyzerCoordination();
}

// Sets up raid monitoring.
function setupRaidMonitoring() {
    if (raidUnsubscribe) {
        globalThis.BestiaryModAPI.util.unsubscribe(raidUnsubscribe);
        raidUnsubscribe = null;
    }

    if (globalThis.state && globalThis.state.raids) {
        raidUnsubscribe = globalThis.state.raids.on("newRaid", (e) => {
            resetRaidCountdown();
            handleNewRaid(e.raid);
        });
        
        // Set up raid list monitoring for end detection
        setupRaidListMonitoring();
        
        // Start periodic raid end checking
        startRaidEndChecking();
    }
    
    // Fight toast monitoring is set up in init() and runs independently
}

// Set up fight toast monitoring (now consolidated with quest log monitoring)
function setupFightToastMonitoring() {
    // Fight toast monitoring is now handled by the consolidated questLogObserver
    // No need for a separate bodyObserver
}

// Handles new raid detection.
async function handleNewRaid(raid) {
    // Check if automation is enabled
    if (!isAutomationActive()) {
        console.log('[Raid Hunter] New raid detected but automation is disabled');
        return;
    }
    
    const currentTime = Date.now();
    if (currentTime - lastRaidTime < 30000) {
        return;
    }
    
    lastRaidTime = currentTime;
    
    try {
        const settings = loadSettings();
        const enabledMaps = settings.enabledRaidMaps || []; // Default to none if not set
        
        while (true) {
            const closeButton = findButtonByText('Close');
            if (closeButton) {
                closeButton.click();
                await new Promise(resolve => setTimeout(resolve, BESTIARY_RETRY_DELAY));
            } else {
                break;
            }
        }
        
        // Update raid queue and process next raid
        updateRaidState();
        if (raidQueue.length > 0) {
            console.log(`[Raid Hunter] New raids detected - processing next raid (raid priority)`);
            // Start delay is applied once before navigation inside the raid start path
            processNextRaid();
        }
    } catch (error) {
        console.error("[Raid Hunter] Error handling raid:", error);
    }
}

// ============================================================================
// 9. QUEST BUTTON MODIFICATION FUNCTIONS
// ============================================================================

// Cleanup function for modal state (like Cyclopedia)
function cleanupRaidHunterModal() {
    try {
        clearRaidHunterModalLayoutCleanup();
        // Clear modal reference
        if (activeRaidHunterModal) {
            activeRaidHunterModal = null;
        }
        
        // Clean up modal cleanup observer
        if (modalCleanupObserver) {
            modalCleanupObserver.disconnect();
            modalCleanupObserver = null;
        }
        
        // Reset modal state
        raidHunterModalInProgress = false;
        lastModalCall = 0;
        
        // Additional defensive cleanup - check if modal is still in DOM
        const existingModal = document.querySelector('div[role="dialog"][data-state="open"]');
        if (existingModal && existingModal.querySelector('#raid-hunter-settings-btn')) {
            console.log('[Raid Hunter] Found lingering modal in DOM, attempting cleanup');
            try {
                existingModal.remove();
            } catch (removeError) {
                console.error('[Raid Hunter] Error removing lingering modal:', removeError);
            }
        }
        
        console.log('[Raid Hunter] Modal cleanup completed');
    } catch (error) {
        console.error('[Raid Hunter] Error during modal cleanup:', error);
    }
}

const RAID_HUNTER_MODAL_CONFIG = {
    width: 700,
    height: 500,
    leftColumnWidth: 200,
    contentInset: 35,
    viewportPadding: 16,
    minWidth: 280,
    minHeight: 280
};

function getRaidHunterModalDimensions() {
    const pad = RAID_HUNTER_MODAL_CONFIG.viewportPadding * 2;
    return {
        width: Math.max(
            RAID_HUNTER_MODAL_CONFIG.minWidth,
            Math.min(RAID_HUNTER_MODAL_CONFIG.width, window.innerWidth - pad)
        ),
        height: Math.max(
            RAID_HUNTER_MODAL_CONFIG.minHeight,
            Math.min(RAID_HUNTER_MODAL_CONFIG.height, window.innerHeight - pad)
        )
    };
}

function getRaidHunterColumnWidths(modalWidth) {
    const contentWidth = modalWidth - RAID_HUNTER_MODAL_CONFIG.contentInset;
    if (modalWidth >= RAID_HUNTER_MODAL_CONFIG.width) {
        return {
            contentWidth: RAID_HUNTER_MODAL_CONFIG.width - RAID_HUNTER_MODAL_CONFIG.contentInset,
            leftWidth: RAID_HUNTER_MODAL_CONFIG.leftColumnWidth
        };
    }
    const leftWidth = Math.min(
        RAID_HUNTER_MODAL_CONFIG.leftColumnWidth,
        Math.max(90, Math.floor(contentWidth * 0.28))
    );
    return { contentWidth, leftWidth };
}

function getRaidHunterDialog(modalRef) {
    if (modalRef?.element) return modalRef.element;
    if (modalRef instanceof HTMLElement) return modalRef;
    return document.querySelector('div[role="dialog"][data-state="open"]');
}

function clearRaidHunterModalLayoutCleanup() {
    if (raidHunterModalLayoutCleanup) {
        raidHunterModalLayoutCleanup();
        raidHunterModalLayoutCleanup = null;
    }
}

function applyRaidHunterModalLayout(modalRef, contentRoot, dimensions) {
    const dialog = getRaidHunterDialog(modalRef);
    if (!dialog) return;

    const { width, height } = dimensions;
    const { contentWidth, leftWidth } = getRaidHunterColumnWidths(width);

    dialog.style.width = `${width}px`;
    dialog.style.minWidth = '0';
    dialog.style.maxWidth = `${width}px`;
    dialog.style.height = `${height}px`;
    dialog.style.minHeight = '0';
    dialog.style.maxHeight = `${height}px`;
    dialog.style.boxSizing = 'border-box';
    dialog.classList.remove('max-w-[300px]');

    const rootWrapper = dialog.querySelector(':scope > div');
    if (rootWrapper) {
        rootWrapper.style.height = '100%';
        rootWrapper.style.display = 'flex';
        rootWrapper.style.flexDirection = 'column';
        rootWrapper.style.flex = '1 1 0';
        rootWrapper.style.minHeight = '0';
    }

    const contentContainer = dialog.querySelector('.widget-bottom');
    if (contentContainer) {
        Object.assign(contentContainer.style, {
            flex: '1 1 auto',
            minHeight: '0',
            overflowY: 'hidden',
            overflowX: 'hidden',
            display: 'flex',
            flexDirection: 'column'
        });
    }

    if (contentRoot) {
        Object.assign(contentRoot.style, {
            flex: '1 1 auto',
            minHeight: '0',
            height: '100%',
            maxHeight: 'none',
            minWidth: `${contentWidth}px`,
            maxWidth: `${contentWidth}px`
        });

        const leftColumn = contentRoot.querySelector('.raid-hunter-modal-left');
        const rightColumn = contentRoot.querySelector('.raid-hunter-modal-right');
        if (leftColumn) {
            Object.assign(leftColumn.style, {
                width: `${leftWidth}px`,
                minWidth: `${leftWidth}px`,
                maxWidth: `${leftWidth}px`,
                flex: `0 0 ${leftWidth}px`,
                minHeight: '0'
            });
        }
        if (rightColumn) {
            Object.assign(rightColumn.style, {
                flex: '1 1 0',
                minWidth: '0',
                minHeight: '0',
                height: 'auto',
                maxHeight: 'none'
            });
        }
    }
}

function setupRaidHunterModalResponsiveLayout(modalRef, contentRoot) {
    clearRaidHunterModalLayoutCleanup();
    const apply = () => applyRaidHunterModalLayout(modalRef, contentRoot, getRaidHunterModalDimensions());
    requestAnimationFrame(() => apply());
    const onResize = () => apply();
    window.addEventListener('resize', onResize);
    raidHunterModalLayoutCleanup = () => {
        window.removeEventListener('resize', onResize);
    };
}

// Open Raid Hunter Settings Modal (Cyclopedia-style robust implementation)
function openRaidHunterSettingsModal() {
    try {
        if (activeRaidHunterModal) {
            if (typeof activeRaidHunterModal.close === 'function') {
                activeRaidHunterModal.close();
            } else {
                cleanupRaidHunterModal();
            }
            return;
        }

        const now = Date.now();
        if (raidHunterModalInProgress) return;
        if (now - lastModalCall < 1000) return;
        
        lastModalCall = now;
        raidHunterModalInProgress = true;
        clearRaidHunterModalLayoutCleanup();
        
        (() => {
            try {
                if (!raidHunterModalInProgress) return;
                
                // Simulate ESC key to remove scroll lock
                dispatchEsc();
                
                // Small delay to ensure scroll lock is removed
                setTimeout(() => {
                    if (typeof context !== 'undefined' && context.api && context.api.ui) {
                        try {
                            // Create settings content
                            const settingsContent = createSettingsContent();
                            const modalDimensions = getRaidHunterModalDimensions();

                            activeRaidHunterModal = context.api.ui.components.createModal({
                                title: t('mods.raidHunter.modalTitle'),
                                width: modalDimensions.width,
                                height: modalDimensions.height,
                                content: settingsContent,
                                buttons: [{ text: t('mods.raidHunter.closeButton'), primary: true }],
                                onClose: () => {
                                    console.log('[Raid Hunter] Settings modal closed');
                                    cleanupRaidHunterModal();
                                }
                            });

                            const originalClose = activeRaidHunterModal?.close?.bind(activeRaidHunterModal);
                            if (originalClose) {
                                activeRaidHunterModal.close = () => {
                                    clearRaidHunterModalLayoutCleanup();
                                    originalClose();
                                };
                            }
                            
                            // Inject auto-save indicator into the existing modal footer
                            setTimeout(() => {
                                const modalElement = document.querySelector('div[role="dialog"][data-state="open"]');
                                if (modalElement) {
                                    const footer = modalElement.querySelector('.flex.justify-end.gap-2');
                                    if (footer) {
                                        // Create auto-save indicator
                                        const autoSaveIndicator = document.createElement('div');
                                        autoSaveIndicator.textContent = t('mods.raidHunter.settingsAutoSave');
                                        autoSaveIndicator.className = 'pixel-font-16';
                                        autoSaveIndicator.style.cssText = `
                                            font-size: 11px;
                                            color: ${COLOR_SUCCESS};
                                            font-style: italic;
                                            margin-right: auto;
                                        `;
                                        
                                        // Modify footer to use space-between layout
                                        footer.style.cssText = `
                                            display: flex;
                                            justify-content: space-between;
                                            align-items: center;
                                            gap: 2px;
                                        `;
                                        
                                        // Insert auto-save indicator at the beginning
                                        footer.insertBefore(autoSaveIndicator, footer.firstChild);
                                    }
                                }
                            }, 100);
                            
                            // Fallback cleanup for when onClose doesn't work
                            setTimeout(() => {
                                const modalElement = document.querySelector('div[role="dialog"][data-state="open"]');
                                if (modalElement) {
                                    // Watch for modal removal
                                    modalCleanupObserver = new MutationObserver((mutations) => {
                                        mutations.forEach((mutation) => {
                                            mutation.removedNodes.forEach((node) => {
                                                if (node === modalElement || node.contains?.(modalElement)) {
                                                    modalCleanupObserver.disconnect();
                                                    modalCleanupObserver = null;
                                                    cleanupRaidHunterModal();
                                                }
                                            });
                                        });
                                    });
                                    modalCleanupObserver.observe(document.body, { childList: true, subtree: true });
                                }
                            }, 100);
                            
                            setupRaidHunterModalResponsiveLayout(activeRaidHunterModal, settingsContent);
                            requestAnimationFrame(() => loadAndApplySettings());
                        } catch (error) {
                            console.error('[Raid Hunter] Error creating modal:', error);
                            try {
                                alert(t('common.settingsOpenFailed'));
                            } catch (alertError) {
                                console.error('[Raid Hunter] Even fallback alert failed:', alertError);
                            }
                        } finally {
                            raidHunterModalInProgress = false;
                        }
                    } else {
                        console.warn('[Raid Hunter] API not available for modal creation');
                        alert(t('mods.raidHunter.settingsApiUnavailable'));
                        raidHunterModalInProgress = false;
                    }
                }, 100);
            } catch (error) {
                console.error('[Raid Hunter] Error in modal creation wrapper:', error);
                raidHunterModalInProgress = false;
            }
        })();
        
    } catch (error) {
        console.error('[Raid Hunter] Error in openRaidHunterSettingsModal:', error);
        
        if (typeof context !== 'undefined' && context.api && context.api.ui) {
            try {
                context.api.ui.components.createModal({
                    title: t('common.error'),
                    content: `<p>${t('mods.raidHunter.settingsOpenFailedModal')}</p>`,
                    buttons: [{ text: 'OK', primary: true }]
                });
            } catch (modalError) {
                console.error('[Raid Hunter] Error showing error modal:', modalError);
                alert(t('common.settingsOpenFailed'));
            }
        }
        
        raidHunterModalInProgress = false;
    }
}

// Create settings content with 2-column layout (matching Super Mods styling)
function createSettingsContent() {
    // Main container with 2-column layout
    const mainContainer = document.createElement('div');
    mainContainer.className = 'raid-hunter-modal-root';
    mainContainer.style.cssText = `
        display: flex;
        flex-direction: row;
        width: 100%;
        height: 100%;
        min-width: 0;
        max-width: 100%;
        min-height: 0;
        max-height: none;
        flex: 1 1 auto;
        box-sizing: border-box;
        overflow: hidden;
        background: url('${window.BAAssets.url('background-dark')}') repeat;
        color: ${COLOR_WHITE};
        font-family: 'Trebuchet MS', 'Arial Black', Arial, sans-serif;
        border: 4px solid transparent;
        border-image: url('${window.BAAssets.url('3-frame')}') 6 fill stretch;
        border-radius: 6px;
    `;
    
    // Left column - Auto-Raid Settings
    const leftColumn = document.createElement('div');
    leftColumn.className = 'raid-hunter-modal-left';
    leftColumn.style.cssText = `
        width: 200px;
        min-width: 200px;
        max-width: 200px;
        display: flex;
        flex-direction: column;
        border-right: 1px solid ${COLOR_BORDER};
        overflow-y: auto;
        min-height: 0;
        padding: 0;
        margin: 0;
        background: rgba(0, 0, 0, 0.2);
    `;
    
    // Right column - Other Settings
    const rightColumn = document.createElement('div');
    rightColumn.className = 'raid-hunter-modal-right';
    rightColumn.style.cssText = `
        flex: 1 1 0%;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        min-height: 0;
        overflow-y: auto;
        background: rgba(0, 0, 0, 0.1);
        width: auto;
        height: 100%;
    `;
    
    // Left column content - Auto-Raid Settings
    const leftContent = createAutoRaidSettings();
    leftColumn.appendChild(leftContent);
    
    // Right column content - Other Settings
    const rightContent = createOtherSettings();
    rightColumn.appendChild(rightContent);
    
    mainContainer.appendChild(leftColumn);
    mainContainer.appendChild(rightColumn);
    
    return mainContainer;
}

// Create Auto-Raid Settings section
function createAutoRaidSettings() {
    const container = document.createElement('div');
    container.style.cssText = `
        display: flex;
        flex-direction: column;
        width: 100%;
        height: 100%;
        padding: 10px;
        box-sizing: border-box;
        justify-content: space-between;
    `;
    
    const title = document.createElement('h3');
    title.textContent = t('mods.raidHunter.autoRaidSettings');
    title.className = 'pixel-font-16';
    title.style.cssText = `
        margin: 0 0 10px 0;
        color: ${COLOR_ACCENT};
        font-size: 16px;
        font-weight: bold;
        text-align: center;
        text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.5);
    `;
    container.appendChild(title);
    
    // Create wrapper for main settings content
    const settingsWrapper = document.createElement('div');
    settingsWrapper.style.cssText = `
        display: flex;
        flex-direction: column;
        gap: 12px;
    `;
    
    // Setup method selection
    const setupMethodDiv = createDropdownSetting(
        'setupMethod',
        t('common.setupMethod'),
        '',
        resolveSetupOption(loadSettings().setupMethod),
        getAvailableSetupOptions()
    );
    settingsWrapper.appendChild(setupMethodDiv);
    
    // Auto-refill Stamina setting
    const staminaRefillDiv = document.createElement('div');
    staminaRefillDiv.style.cssText = `
        margin-bottom: 8px;
        display: flex;
        flex-direction: column;
        gap: 6px;
    `;
    
    // Container for checkbox and label on same line
    const checkboxLabelContainer = document.createElement('div');
    checkboxLabelContainer.style.cssText = `
        display: flex;
        align-items: center;
        gap: 6px;
        margin-bottom: 4px;
    `;
    
    const staminaRefillSetting = createCheckboxSetting('autoRefillStamina', 
        t('mods.raidHunter.autoRefillStamina'), 
        '', 
        false);
    staminaRefillDiv.appendChild(staminaRefillSetting);
    settingsWrapper.appendChild(staminaRefillDiv);
    
    // Faster Autoplay setting
    const fasterAutoplayDiv = document.createElement('div');
    fasterAutoplayDiv.style.cssText = `
        margin-bottom: 8px;
        display: flex;
        flex-direction: column;
        gap: 6px;
    `;
    
    const fasterAutoplaySetting = createCheckboxSetting('fasterAutoplay', 
        t('mods.raidHunter.fasterAutoplay'), 
        '', 
        false);
    fasterAutoplayDiv.appendChild(fasterAutoplaySetting);
    settingsWrapper.appendChild(fasterAutoplayDiv);
    
    // Dragon Plant setting
    const dragonPlantDiv = document.createElement('div');
    dragonPlantDiv.style.cssText = `
        margin-bottom: 8px;
        display: flex;
        flex-direction: column;
        gap: 6px;
    `;
    
    const dragonPlantSetting = createCheckboxSetting('enableDragonPlant', 
        t('mods.raidHunter.enableAutoplant'), 
        '', 
        false);
    dragonPlantDiv.appendChild(dragonPlantSetting);
    settingsWrapper.appendChild(dragonPlantDiv);
    
    // Add settings wrapper to container
    container.appendChild(settingsWrapper);
    
    // Credit section - subtle at bottom
    const creditDiv = document.createElement('div');
    creditDiv.style.cssText = `
        padding: 8px 0 0 0;
        text-align: center;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
    `;
    
    const creditText = document.createElement('div');
    creditText.innerHTML = t('mods.raidHunter.creditText');
    creditText.className = 'pixel-font-16';
    creditText.style.cssText = `
        font-size: 10px;
        color: #666;
        font-style: italic;
    `;
    creditDiv.appendChild(creditText);
    container.appendChild(creditDiv);

    return container;
}

// Create Other Settings section (Raid Map Selection & Other Settings)
function createOtherSettings() {
    const container = document.createElement('div');
    container.style.cssText = `
        display: flex;
        flex-direction: column;
        width: 100%;
        height: 100%;
        padding: 10px;
        box-sizing: border-box;
        gap: 20px;
        min-height: 0;
        flex: 1 1 0;
    `;
    
    // Raid Map Selection
    const mapSelectionSection = createRaidMapSelection();
    container.appendChild(mapSelectionSection);
    
    return container;
}

// Raid list shown in the settings modal (and mirrored to the remote page): every permanent raid plus the
// event raids running now, grouped by region.
function buildRaidListGroups() {
    // Build static raid groups from maps-database EVENT_TO_ROOM_MAPPING + live REGIONS.
    // Do not hardcode region→raid lists here; mapping is the single source of truth.
    function getRegionNameForRoomId(roomId) {
        try {
            const regions = globalThis.state?.utils?.REGIONS;
            if (!regions || !Array.isArray(regions)) return null;
            
            for (const region of regions) {
                if (region.rooms && Array.isArray(region.rooms)) {
                    const hasRoom = region.rooms.some(room => room.id === roomId);
                    if (hasRoom) {
                        if (typeof globalThis.mapsDatabase?.getRegionDisplayNameFromRegion === 'function') {
                            return globalThis.mapsDatabase.getRegionDisplayNameFromRegion(region);
                        }
                        if (typeof globalThis.mapsDatabase?.getRegionDisplayName === 'function' && region.id) {
                            return globalThis.mapsDatabase.getRegionDisplayName(region.id);
                        }
                        return region.name || region.id || null;
                    }
                }
            }
        } catch (error) {
            console.error('[Raid Hunter] Error getting region for room:', error);
        }
        return null;
    }

    function buildStaticRaidGroupsFromMapping() {
        const groups = {};
        const mapping = getEventToRoomMapping();

        for (const [eventName, roomId] of Object.entries(mapping)) {
            if (!eventName || !roomId) continue;
            const regionName = getRegionNameForRoomId(roomId) || 'Other';
            if (!groups[regionName]) {
                groups[regionName] = [];
            }
            if (!groups[regionName].includes(eventName)) {
                groups[regionName].push(eventName);
            }
        }
        return groups;
    }

    const raidGroups = buildStaticRaidGroupsFromMapping();
    
    // Enhanced: Add ALL raid maps from game state that aren't already in the static mapping
    // This ensures all raid maps are visible, with Event badges for non-core raids
    try {
        const knownStatic = new Set(Object.values(raidGroups).flat());
        const regions = globalThis.state?.utils?.REGIONS;

        if (regions && Array.isArray(regions)) {
            for (const region of regions) {
                if (region.rooms && Array.isArray(region.rooms)) {
                    const regionName = (typeof globalThis.mapsDatabase?.getRegionDisplayNameFromRegion === 'function'
                        ? globalThis.mapsDatabase.getRegionDisplayNameFromRegion(region)
                        : null) || region.name || region.id;

                    // Initialize region if it doesn't exist
                    if (!raidGroups[regionName]) {
                        raidGroups[regionName] = [];
                    }

                    // Add all raid maps from this region that aren't already listed
                    for (const room of region.rooms) {
                        if (room.raid === true) {
                            const raidName = getEventNameForRoomId(room.id);
                            if (raidName && !raidName.startsWith('Unknown') && !raidGroups[regionName].includes(raidName)) {
                                raidGroups[regionName].push(raidName);
                            }
                        }
                    }
                }
            }
        }

        // Also add any currently active raids (fallback for edge cases)
        const raidState = globalThis.state?.raids?.getSnapshot?.();
        const list = raidState?.context?.list || [];

        for (const raid of list) {
            const raidName = getEventNameForRoomId(raid.roomId);
            if (!raidName || raidName.startsWith('Unknown') || knownStatic.has(raidName)) {
                continue; // Skip already added or invalid raids
            }

            // Get the region for this raid
            const regionName = getRegionNameForRoomId(raid.roomId);

            if (regionName && raidGroups[regionName]) {
                // Add to the correct region
                if (!raidGroups[regionName].includes(raidName)) {
                    raidGroups[regionName].push(raidName);
                }
            } else if (regionName) {
                if (!raidGroups[regionName]) {
                    raidGroups[regionName] = [];
                }
                if (!raidGroups[regionName].includes(raidName)) {
                    raidGroups[regionName].push(raidName);
                }
            } else {
                // Fallback: Unknown region
                if (!raidGroups['Other']) {
                    raidGroups['Other'] = [];
                }
                if (!raidGroups['Other'].includes(raidName)) {
                    raidGroups['Other'].push(raidName);
                }
            }
        }
    } catch (error) {
        console.error('[Raid Hunter] Error populating all raid maps:', error);
    }

    // Hide every event raid that is not running now (the list above adds every raid room of the game,
    // so finished events stayed listed forever). Running = in the game's raid list and not expired.
    // Hiding only affects this list: autoSaveSettings keeps the saved state of hidden event raids.
    const raidStateForFilter = globalThis.state?.raids?.getSnapshot?.();
    const activeRaidList = raidStateForFilter?.context?.list || [];
    const now = Date.now();
    const activeRaidNames = new Set(
        activeRaidList
            .filter(r => !(r?.expiresAt && r.expiresAt < now))
            .map(r => getEventNameForRoomId(r.roomId))
            .filter(Boolean)
    );
    const isRaidListed = (raidName) => {
        if (isStaticRaidEventName(raidName)) return true; // permanent raids are always listed
        return getRaidEventSetNames(raidName).some(name => activeRaidNames.has(name));
    };

    Object.keys(raidGroups).forEach(region => {
        raidGroups[region] = raidGroups[region].filter(isRaidListed);
    });

    return raidGroups;
}

// Create Raid Map Selection section
function createRaidMapSelection() {
    const section = document.createElement('div');
    section.style.cssText = `
        padding: 15px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid ${COLOR_BORDER};
        border-radius: 5px;
        margin: 0;
        flex: 1 1 0;
        min-height: 0;
        display: flex;
        flex-direction: column;
    `;
    
    // Title container with question mark tooltip
    const titleContainer = document.createElement('div');
    titleContainer.style.cssText = `
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin: 0 0 15px 0;
        flex-shrink: 0;
    `;
    
    const title = document.createElement('h3');
    title.textContent = t('mods.raidHunter.raidMapSelection');
    title.className = 'pixel-font-16';
    title.style.cssText = `
        margin: 0;
        color: ${COLOR_ACCENT};
        font-size: 16px;
        font-weight: bold;
        text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.5);
    `;
    titleContainer.appendChild(title);
    
    // Question mark icon with tooltip
    const helpIcon = document.createElement('div');
    helpIcon.textContent = '?';
    helpIcon.className = 'pixel-font-16';
    helpIcon.style.cssText = `
        width: 22px;
        height: 22px;
        border-radius: 50%;
        background: radial-gradient(circle at 30% 30%, rgba(255, 224, 102, 0.35), rgba(255, 224, 102, 0.12));
        color: ${COLOR_ACCENT};
        border: 1px solid rgba(255, 224, 102, 0.8);
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: help;
        font-size: 15px;
        font-weight: 900;
        font-family: "Segoe UI", Arial, sans-serif;
        line-height: 1;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 1px 3px rgba(0, 0, 0, 0.35);
        position: relative;
        flex-shrink: 0;
    `;
    
    // Tooltip content
    const tooltip = document.createElement('div');
    tooltip.className = 'pixel-font-16';
    tooltip.style.cssText = `
        position: absolute;
        top: 100%;
        right: 0;
        margin-top: 8px;
        padding: 10px;
        background: ${COLOR_DARK_GRAY};
        border: 1px solid ${COLOR_ACCENT};
        border-radius: 5px;
        color: ${COLOR_WHITE};
        font-size: 12px;
        min-width: 250px;
        max-width: 300px;
        box-shadow: 0 4px 8px rgba(0, 0, 0, 0.5);
        z-index: 99999;
        display: none;
        pointer-events: none;
        line-height: 1.6;
    `;
    tooltip.innerHTML = `${t('mods.raidHunter.priorityLevelsTitle')}<br><br>` +
        `<strong style="color: ${COLOR_RED}">${t('mods.raidHunter.priorityHighLabel')}</strong> ${t('mods.raidHunter.priorityHighDesc')}<br>` +
        `<strong style="color: ${COLOR_GREEN}">${t('mods.raidHunter.priorityMediumLabel')}</strong> ${t('mods.raidHunter.priorityMediumDesc')}<br>` +
        `<strong style="color: ${COLOR_YELLOW}">${t('mods.raidHunter.priorityLowLabel')}</strong> ${t('mods.raidHunter.priorityLowDesc')}`;
    helpIcon.appendChild(tooltip);
    
    // Show/hide tooltip on hover
    helpIcon.addEventListener('mouseenter', () => {
        tooltip.style.display = 'block';
    });
    helpIcon.addEventListener('mouseleave', () => {
        tooltip.style.display = 'none';
    });
    
    titleContainer.appendChild(helpIcon);
    section.appendChild(titleContainer);
    
    // Create map selection container
    const mapContainer = document.createElement('div');
    mapContainer.style.cssText = `
        display: flex;
        flex-direction: column;
        gap: 8px;
        flex: 1 1 0;
        min-height: 0;
        max-height: none;
        overflow-y: auto;
        border: 1px solid ${COLOR_BORDER_DARK};
        border-radius: 3px;
        padding: 10px;
        background: rgba(0, 0, 0, 0.3);
    `;
    
    const raidGroups = buildRaidListGroups();

    // Create checkboxes for each raid group
    Object.entries(raidGroups).forEach(([region, raids]) => {
        // Skip empty regions
        if (raids.length === 0) {
            return;
        }
        
        // Region header
        const regionHeader = document.createElement('div');
        regionHeader.textContent = region;
        regionHeader.className = 'pixel-font-16';
        regionHeader.style.cssText = `
            font-weight: bold;
            color: ${COLOR_ACCENT};
            margin: 10px 0 5px 0;
            font-size: 14px;
            border-bottom: 1px solid #555;
            padding-bottom: 3px;
            text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.5);
        `;
        mapContainer.appendChild(regionHeader);
        
        // Individual raid checkboxes
        raids.forEach(raidName => {
            const raidDiv = document.createElement('div');
            raidDiv.style.cssText = `
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 2px 0;
            `;
            
            // Load saved checkbox state from settings (works for both static and event raids)
            const settings = loadSettings();
            const enabledMaps = settings.enabledRaidMaps || [];
            const isChecked = enabledMaps.includes(raidName);
            
            const checkbox = createStyledInput('checkbox', `raid-${raidName.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}`, undefined, `
                width: 16px;
                height: 16px;
                accent-color: ${COLOR_ACCENT};
            `, { checked: isChecked });
            // Add auto-save listener for both static and event raids
            checkbox.addEventListener('change', autoSaveSettings);
            
            const label = document.createElement('label');
            label.textContent = raidName;
            label.className = 'pixel-font-16';
            label.style.cssText = `
                color: ${COLOR_WHITE};
                font-size: 13px;
                cursor: pointer;
                flex: 1;
            `;
            label.setAttribute('for', checkbox.id);

            raidDiv.appendChild(checkbox);
            raidDiv.appendChild(label);
            
            // Add right-click context menu for per-raid settings
            raidDiv.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                e.stopPropagation();
                createRaidContextMenu(raidName, e.clientX, e.clientY, () => {
                    // Refresh custom settings indicator after menu closes
                    updateRaidCustomSettingsIndicator(raidDiv, raidName);
                });
            });
            
            // Add custom settings indicator if raid has custom settings
            updateRaidCustomSettingsIndicator(raidDiv, raidName);
            
            // Add "Event" badge only for raids NOT in maps-database EVENT_TO_ROOM_MAPPING
            if (!isStaticRaidEventName(raidName)) {
                const eventBadge = document.createElement('span');
                eventBadge.textContent = t('mods.raidHunter.event');
                eventBadge.className = 'pixel-font-16';
                eventBadge.style.cssText = `
                    font-size: 10px;
                    padding: 2px 6px;
                    background: rgba(255, 107, 107, 0.2);
                    color: ${COLOR_RED};
                    border: 1px solid ${COLOR_RED};
                    border-radius: 3px;
                    font-weight: bold;
                    margin-right: 6px;
                `;
                raidDiv.appendChild(eventBadge);
            }

            // Priority dropdown for all raids
            const prioritySelect = document.createElement('select');
            prioritySelect.id = `priority-${raidName.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}`;
            prioritySelect.className = 'pixel-font-16';
            prioritySelect.setAttribute('data-raid-name', raidName);
            prioritySelect.style.cssText = `
                font-size: 10px;
                padding: 2px 18px 2px 6px;
                border-radius: 3px;
                font-weight: bold;
                cursor: pointer;
                outline: none;
                appearance: none;
                -webkit-appearance: none;
                -moz-appearance: none;
                min-width: 90px;
                background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath fill='%23ffffff' d='M1 0l4 4 4-4 1 1-5 5-5-5z'/%3E%3C/svg%3E");
                background-repeat: no-repeat;
                background-position: right 6px center;
            `;
            const opts = [
                {v:'low', t:t('mods.raidHunter.lowPriority')},
                {v:'medium', t:t('mods.raidHunter.mediumPriority')},
                {v:'high', t:t('mods.raidHunter.highPriority')}
            ];
            opts.forEach(o => {
                const opt = document.createElement('option');
                opt.value = o.v;
                opt.textContent = o.t;
                prioritySelect.appendChild(opt);
            });
            // Set initial value from settings (default: medium for static raids, low for events)
            const raidPriorities = settings.raidPriorities || {};
            const defaultPriority = isStaticRaidEventName(raidName) ? 'medium' : 'high';
            prioritySelect.value = raidPriorities[raidName] || defaultPriority;
            try { stylePrioritySelect(prioritySelect); } catch (_) {}
            prioritySelect.addEventListener('change', (e) => {
                stylePrioritySelect(prioritySelect);
                autoSaveSettings();
            });
            raidDiv.appendChild(prioritySelect);
            
            // Floor dropdown for all raids
            const floorSelect = document.createElement('select');
            floorSelect.id = `floor-${raidName.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}`;
            floorSelect.className = 'pixel-font-16';
            floorSelect.setAttribute('data-raid-name', raidName);
            floorSelect.style.cssText = `
                font-size: 10px;
                padding: 2px 18px 2px 6px;
                border-radius: 3px;
                font-weight: bold;
                cursor: pointer;
                outline: none;
                appearance: none;
                -webkit-appearance: none;
                -moz-appearance: none;
                min-width: 60px;
                background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath fill='%23ffffff' d='M1 0l4 4 4-4 1 1-5 5-5-5z'/%3E%3C/svg%3E");
                background-repeat: no-repeat;
                background-position: right 6px center;
                background-color: rgba(255, 211, 61, 0.2);
                color: rgb(255, 217, 61);
                border: 1px solid rgb(255, 217, 61);
            `;
            // Create options for floors 0-15 and auto modes
            for (let i = 0; i <= 15; i++) {
                const opt = document.createElement('option');
                opt.value = i.toString();
                opt.textContent = `${t('mods.raidHunter.floor')} ${i}`;
                floorSelect.appendChild(opt);
            }
            // Add "Auto-10" option
            const auto10Opt = document.createElement('option');
            auto10Opt.value = 'auto-10';
            auto10Opt.textContent = 'Auto-10';
            auto10Opt.title = t('mods.raidHunter.autoFloorTooltip');
            floorSelect.appendChild(auto10Opt);
            // Add "Auto-15" option
            const auto15Opt = document.createElement('option');
            auto15Opt.value = 'auto-15';
            auto15Opt.textContent = 'Auto-15';
            auto15Opt.title = t('mods.raidHunter.autoFloorTooltip');
            floorSelect.appendChild(auto15Opt);
            
            // Set initial value from settings (default: 0)
            const raidFloors = settings.raidFloors || {};
            const floorValue = raidFloors[raidName] !== undefined ? raidFloors[raidName] : 0;
            floorSelect.value = floorValue.toString();
            
            // Update tooltip based on selected value
            const updateTooltip = () => {
                if (isAutoFloorMode(floorSelect.value)) {
                    floorSelect.title = t('mods.raidHunter.autoFloorTooltip');
                } else {
                    floorSelect.title = '';
                }
            };
            updateTooltip(); // Set initial tooltip
            
            floorSelect.addEventListener('change', () => {
                const raidName = floorSelect.getAttribute('data-raid-name');
                // Update tooltip
                updateTooltip();
                // If switching away from auto mode, clear the auto floor state
                if (raidName && !isAutoFloorMode(floorSelect.value) && autoFloorState[raidName]) {
                    delete autoFloorState[raidName];
                    console.log(`[Raid Hunter] Cleared auto floor state for ${raidName} (switched to floor ${floorSelect.value})`);
                }
                // If switching to auto mode, initialize the state
                if (raidName && isAutoFloorMode(floorSelect.value) && !autoFloorState[raidName]) {
                    autoFloorState[raidName] = { currentFloor: 1, consecutiveDefeats: 0 };
                    console.log(`[Raid Hunter] Initialized auto floor state for ${raidName} (starting at floor 1)`);
                }
                autoSaveSettings();
            });
            raidDiv.appendChild(floorSelect);
            
            attachSettingsListRowHover(raidDiv, false);
            mapContainer.appendChild(raidDiv);
        });
    });
    
    section.appendChild(mapContainer);
    
    // Add select all/none buttons
    const buttonContainer = document.createElement('div');
    buttonContainer.style.cssText = `
        display: flex;
        gap: 10px;
        margin-top: 10px;
    `;
    
    const selectAllBtn = createStyledButton('select-all-maps', t('common.selectAll'), 'green', () => {
        const checkboxes = mapContainer.querySelectorAll('input[type="checkbox"]');
        checkboxes.forEach(cb => cb.checked = true);
        autoSaveSettings(); // Auto-save after selecting all
    });
    
    const selectNoneBtn = createStyledButton('select-none-maps', t('common.selectNone'), 'red', () => {
        const checkboxes = mapContainer.querySelectorAll('input[type="checkbox"]');
        checkboxes.forEach(cb => cb.checked = false);
        autoSaveSettings(); // Auto-save after selecting none
    });
    
    buttonContainer.appendChild(selectAllBtn);
    buttonContainer.appendChild(selectNoneBtn);
    section.appendChild(buttonContainer);
    
    return section;
}

// Refresh availability UI for event raids in the settings modal (refresh priority badge styling)
function applyEventRaidAvailabilityUI() {
    try {
        // Refresh priority badge styling for all priority selects
        document.querySelectorAll('select[id^="priority-"]').forEach(select => {
            try { stylePrioritySelect(select); } catch (_) {}
        });
    } catch (_) {}
}

// Style the priority dropdown to look like a colored badge
function stylePrioritySelect(selectEl) {
    const v = (selectEl.value || 'low').toLowerCase();
    if (v === 'low') {
        selectEl.style.backgroundColor = 'rgba(255, 211, 61, 0.2)';
        selectEl.style.color = `${COLOR_YELLOW}`;
        selectEl.style.border = `1px solid ${COLOR_YELLOW}`;
    } else if (v === 'high') {
        selectEl.style.backgroundColor = 'rgba(255, 107, 107, 0.2)';
        selectEl.style.color = `${COLOR_RED}`;
        selectEl.style.border = `1px solid ${COLOR_RED}`;
    } else { // medium (green)
        selectEl.style.backgroundColor = 'rgba(34, 197, 94, 0.2)';
        selectEl.style.color = `${COLOR_GREEN}`;
        selectEl.style.border = `1px solid ${COLOR_GREEN}`;
    }
}

/**
 * Update or create the custom settings indicator for a raid
 * @param {HTMLElement} raidDiv - The raid div element
 * @param {string} raidName - Name of the raid
 */
function updateRaidCustomSettingsIndicator(raidDiv, raidName) {
    // Remove existing indicator if present
    const existingIndicator = raidDiv.querySelector('.raid-custom-settings-indicator');
    if (existingIndicator) {
        existingIndicator.remove();
    }
    
    // Add indicator if raid has custom settings
    if (hasRaidCustomSettings(raidName)) {
        const indicator = document.createElement('span');
        indicator.className = 'raid-custom-settings-indicator pixel-font-16';
        indicator.textContent = '⚙';
        indicator.title = t('common.customSettingsTooltip');
        indicator.style.cssText = `
            font-size: 14px;
            color: #ff4444;
            margin-right: 6px;
            cursor: help;
            display: inline-flex;
            align-items: center;
            justify-content: center;
        `;
        
        // Insert after the label, before Event badge or priority dropdown
        const label = raidDiv.querySelector('label');
        if (label) {
            // Find the next element after label (could be Event badge, priority select, or floor select)
            let insertBefore = null;
            let current = label.nextSibling;
            while (current) {
                // Insert before first select element or Event badge
                if (current.tagName === 'SELECT' || 
                    (current.classList && current.classList.contains('pixel-font-16') && current.textContent === t('mods.raidHunter.event'))) {
                    insertBefore = current;
                    break;
                }
                current = current.nextSibling;
            }
            
            if (insertBefore) {
                raidDiv.insertBefore(indicator, insertBefore);
            } else {
                // If no suitable position found, append after label
                label.parentNode.insertBefore(indicator, label.nextSibling);
            }
        } else {
            // Fallback: append to raidDiv
            raidDiv.appendChild(indicator);
        }
    }
}

/**
 * Creates a context menu for setting per-raid options (Autorefill Stamina and Setup Method)
 * @param {string} raidName - Name of the raid
 * @param {number} x - X position for the menu
 * @param {number} y - Y position for the menu
 * @param {Function} onClose - Callback when menu is closed
 * @returns {HTMLElement} The context menu element
 */
function createRaidContextMenu(raidName, x, y, onClose) {
    // Close any existing context menu before opening a new one
    if (openContextMenu && openContextMenu.closeMenu) {
        openContextMenu.closeMenu();
    }
    
    const settings = loadSettings();
    const raidSettings = settings.raidSettings || {};
    const raidSetting = raidSettings[raidName] || {};
    
    // Get current values
    const currentAutoRefillStamina = raidSetting.hasOwnProperty('autoRefillStamina') 
        ? raidSetting.autoRefillStamina 
        : settings.autoRefillStamina === true; // Inherit global default
    const currentSetupMethod = raidSetting.setupMethod || 'default';
    
    // Create overlay to close menu on outside click
    const overlay = document.createElement('div');
    overlay.style.position = 'fixed';
    overlay.style.top = '0';
    overlay.style.left = '0';
    overlay.style.width = '100%';
    overlay.style.height = '100%';
    overlay.style.zIndex = '9998';
    overlay.style.backgroundColor = 'transparent';
    overlay.style.pointerEvents = 'auto';
    overlay.style.cursor = 'default';
    
    // Create menu container
    const menu = document.createElement('div');
    menu.style.position = 'fixed';
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;
    menu.style.zIndex = '9999';
    menu.style.minWidth = '250px';
    menu.style.background = "url('" + window.BAAssets.url('background-dark') + "') repeat";
    menu.style.border = '4px solid transparent';
    menu.style.borderImage = `url("${window.BAAssets.url('4-frame')}") 6 fill stretch`;
    menu.style.borderRadius = '6px';
    menu.style.padding = '12px';
    menu.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.5)';
    
    // Title
    const title = document.createElement('div');
    title.className = 'pixel-font-16';
    title.textContent = raidName;
    title.style.color = COLOR_ACCENT;
    title.style.fontWeight = 'bold';
    title.style.marginBottom = '12px';
    title.style.textAlign = 'center';
    menu.appendChild(title);
    
    // Autorefill Stamina checkbox container
    const staminaContainer = document.createElement('div');
    staminaContainer.style.cssText = `
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 12px;
    `;
    
    const staminaCheckbox = document.createElement('input');
    staminaCheckbox.type = 'checkbox';
    staminaCheckbox.checked = currentAutoRefillStamina;
    staminaCheckbox.style.cssText = `
        width: 18px;
        height: 18px;
        accent-color: ${COLOR_ACCENT};
        cursor: pointer;
    `;
    
    const staminaLabel = document.createElement('label');
    staminaLabel.textContent = t('mods.raidHunter.autoRefillStamina') || 'Autorefill Stamina';
    staminaLabel.className = 'pixel-font-14';
    staminaLabel.style.cssText = `
        color: ${COLOR_WHITE};
        font-size: 13px;
        cursor: pointer;
        flex: 1;
    `;
    staminaLabel.setAttribute('for', `raid-stamina-${raidName.replace(/[^a-zA-Z0-9]/g, '-')}`);
    staminaCheckbox.id = `raid-stamina-${raidName.replace(/[^a-zA-Z0-9]/g, '-')}`;
    
    staminaContainer.appendChild(staminaCheckbox);
    staminaContainer.appendChild(staminaLabel);
    menu.appendChild(staminaContainer);
    
    // Setup Method dropdown container
    const setupContainer = document.createElement('div');
    setupContainer.style.cssText = `
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-bottom: 12px;
    `;
    
    const setupLabel = document.createElement('label');
    setupLabel.textContent = t('common.setupMethod');
    setupLabel.className = 'pixel-font-14';
    setupLabel.style.cssText = `
        color: ${COLOR_WHITE};
        font-size: 13px;
        font-weight: bold;
    `;
    setupContainer.appendChild(setupLabel);
    
    const setupSelect = document.createElement('select');
    setupSelect.className = 'pixel-font-14';
    setupSelect.style.cssText = `
        width: 100%;
        padding: 6px;
        background: ${COLOR_DARK_GRAY};
        border: 1px solid ${COLOR_ACCENT};
        color: ${COLOR_WHITE};
        border-radius: 3px;
        font-size: 13px;
        cursor: pointer;
        box-sizing: border-box;
    `;
    
    // Add "default" as first option
    const defaultOption = document.createElement('option');
    defaultOption.value = 'default';
    defaultOption.textContent = 'default';
    setupSelect.appendChild(defaultOption);
    
    // Add all available setup options
    const availableOptions = getAvailableSetupOptions();
    availableOptions.forEach(option => {
        const optionElement = document.createElement('option');
        optionElement.value = option;
        optionElement.textContent = option;
        setupSelect.appendChild(optionElement);
    });
    
    // A per-raid setup that was deleted in Better Setups falls back to "default".
    setupSelect.value = currentSetupMethod === 'default' || availableOptions.includes(currentSetupMethod) ? currentSetupMethod : 'default';
    setupContainer.appendChild(setupSelect);
    menu.appendChild(setupContainer);
    
    // Button container
    const buttonContainer = document.createElement('div');
    buttonContainer.style.display = 'flex';
    buttonContainer.style.gap = '6px';
    buttonContainer.style.justifyContent = 'center';
    
    // Save button
    const saveButton = document.createElement('button');
    saveButton.className = 'pixel-font-14';
    saveButton.textContent = t('common.save');
    saveButton.style.cssText = `
        width: 70px;
        height: 28px;
        background: #1a3a1a;
        color: #4CAF50;
        border: 1px solid #555;
        border-radius: 3px;
        cursor: pointer;
        font-size: 12px;
        font-weight: bold;
    `;
    
    saveButton.addEventListener('mouseenter', () => {
        saveButton.style.backgroundColor = '#2a4a2a';
        saveButton.style.borderColor = '#4CAF50';
    });
    saveButton.addEventListener('mouseleave', () => {
        saveButton.style.backgroundColor = '#1a3a1a';
        saveButton.style.borderColor = '#555';
    });
    
    saveButton.addEventListener('click', () => {
        // Save per-raid settings
        const settings = loadSettings();
        if (!settings.raidSettings) {
            settings.raidSettings = {};
        }
        if (!settings.raidSettings[raidName]) {
            settings.raidSettings[raidName] = {};
        }
        
        settings.raidSettings[raidName].autoRefillStamina = staminaCheckbox.checked;
        settings.raidSettings[raidName].setupMethod = setupSelect.value;
        
        // Save to localStorage
        localStorage.setItem('raidHunterSettings', JSON.stringify(settings));
        console.log(`[Raid Hunter] Saved per-raid settings for ${raidName}:`, settings.raidSettings[raidName]);
        
        closeMenu();
    });
    
    // Clear button (only show if custom settings exist)
    let clearButton = null;
    if (hasRaidCustomSettings(raidName)) {
        clearButton = document.createElement('button');
        clearButton.className = 'pixel-font-14';
        clearButton.textContent = t('common.clear');
        clearButton.style.cssText = `
            width: 70px;
            height: 28px;
            background: #1a1a1a;
            color: #888888;
            border: 1px solid #555;
            border-radius: 3px;
            cursor: pointer;
            font-size: 12px;
            font-weight: bold;
        `;
        
        clearButton.addEventListener('mouseenter', () => {
            clearButton.style.backgroundColor = '#2a2a2a';
            clearButton.style.color = '#ff6b6b';
        });
        clearButton.addEventListener('mouseleave', () => {
            clearButton.style.backgroundColor = '#1a1a1a';
            clearButton.style.color = '#888888';
        });
        
        clearButton.addEventListener('click', () => {
            // Clear per-raid settings
            const settings = loadSettings();
            if (settings.raidSettings && settings.raidSettings[raidName]) {
                delete settings.raidSettings[raidName];
                // Clean up empty raidSettings object
                if (Object.keys(settings.raidSettings).length === 0) {
                    delete settings.raidSettings;
                }
                // Save to localStorage
                localStorage.setItem('raidHunterSettings', JSON.stringify(settings));
                console.log(`[Raid Hunter] Cleared per-raid settings for ${raidName}`);
            }
            // Refresh the indicator after clearing
            if (onClose) {
                onClose();
            }
            closeMenu();
        });
    }
    
    // Cancel button
    const cancelButton = document.createElement('button');
    cancelButton.className = 'pixel-font-14';
    cancelButton.textContent = t('common.cancel');
    cancelButton.style.cssText = `
        width: 70px;
        height: 28px;
        background: #1a1a1a;
        color: #888888;
        border: 1px solid #555;
        border-radius: 3px;
        cursor: pointer;
        font-size: 12px;
        font-weight: bold;
    `;
    
    cancelButton.addEventListener('mouseenter', () => {
        cancelButton.style.backgroundColor = '#2a2a2a';
        cancelButton.style.color = '#4CAF50';
    });
    cancelButton.addEventListener('mouseleave', () => {
        cancelButton.style.backgroundColor = '#1a1a1a';
        cancelButton.style.color = '#888888';
    });
    
    cancelButton.addEventListener('click', closeMenu);
    
    buttonContainer.appendChild(saveButton);
    if (clearButton) {
        buttonContainer.appendChild(clearButton);
    }
    buttonContainer.appendChild(cancelButton);
    menu.appendChild(buttonContainer);
    
    // Close menu function
    function closeMenu() {
        // Remove event listeners before removing from DOM
        overlay.removeEventListener('mousedown', overlayClickHandler);
        overlay.removeEventListener('click', overlayClickHandler);
        document.removeEventListener('keydown', escHandler);
        
        // Remove modal click handlers if they exist
        if (openContextMenu && openContextMenu.modalClickHandler && openContextMenu.modalContent) {
            openContextMenu.modalContent.removeEventListener('mousedown', openContextMenu.modalClickHandler);
            openContextMenu.modalContent.removeEventListener('click', openContextMenu.modalClickHandler);
        }
        
        if (overlay.parentNode) {
            overlay.parentNode.removeChild(overlay);
        }
        if (menu.parentNode) {
            menu.parentNode.removeChild(menu);
        }
        // Clear the global reference
        if (openContextMenu && (openContextMenu.overlay === overlay || openContextMenu.menu === menu)) {
            openContextMenu = null;
        }
        if (onClose) {
            onClose();
        }
    }
    
    // Store reference to this menu
    openContextMenu = {
        overlay: overlay,
        menu: menu,
        closeMenu: closeMenu
    };
    
    // Close on overlay click/mousedown (use mousedown for better reliability)
    const overlayClickHandler = (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeMenu();
    };
    
    // Close on ESC key
    const escHandler = (e) => {
        if (e.key === 'Escape') {
            closeMenu();
        }
    };
    
    // Append to document first (overlay first, then menu on top)
    document.body.appendChild(overlay);
    document.body.appendChild(menu);
    
    // Attach event listeners after elements are in DOM
    overlay.addEventListener('mousedown', overlayClickHandler);
    overlay.addEventListener('click', overlayClickHandler);
    document.addEventListener('keydown', escHandler);
    
    // Also close menu when clicking inside the settings modal (but outside the menu)
    const modalContent = document.querySelector('[role="dialog"][data-state="open"]');
    if (modalContent) {
        const modalClickHandler = (e) => {
            // Only close if click is not on the menu itself
            if (!menu.contains(e.target)) {
                closeMenu();
                modalContent.removeEventListener('mousedown', modalClickHandler);
                modalContent.removeEventListener('click', modalClickHandler);
            }
        };
        modalContent.addEventListener('mousedown', modalClickHandler);
        modalContent.addEventListener('click', modalClickHandler);
        
        // Store handler for cleanup
        openContextMenu.modalClickHandler = modalClickHandler;
        openContextMenu.modalContent = modalContent;
    }
    
    // Prevent clicks on menu from closing it (stop propagation to overlay)
    menu.addEventListener('mousedown', (e) => {
        e.stopPropagation();
    });
    menu.addEventListener('click', (e) => {
        e.stopPropagation();
    });
    
    return menu;
}

// Default settings with validation
const DEFAULT_SETTINGS = {
    autoRefillStamina: false,
    fasterAutoplay: false,
    enableDragonPlant: false,
    setupMethod: 'Auto-setup',  // Default to Auto-setup (translation applied at display time)
    enabledRaidMaps: [],
    raidPriorities: {}, // raidName -> 'low' | 'medium' | 'high'
    raidFloors: {}, // raidName -> 0-15
    raidSettings: {} // raidName -> { autoRefillStamina: boolean, setupMethod: string }
};

// Settings validation functions
function validateRaidMaps(maps) {
    if (!Array.isArray(maps)) return false;
    // Allow static raids (maps-database mapping) OR events that exist in game state API
    return maps.every(map => {
        if (isStaticRaidEventName(map)) return true;
        
        try {
            if (globalThis.state?.utils?.ROOM_NAME) {
                const roomNames = globalThis.state.utils.ROOM_NAME;
                if (Object.values(roomNames).includes(map)) return true;
            }
        } catch (_) {}
        
        return false;
    });
}

function validateBoolean(value) {
    return typeof value === 'boolean';
}

function sanitizeSettings(settings) {
    const sanitized = {};
    
    // Validate and sanitize boolean settings
    sanitized.autoRefillStamina = validateBoolean(settings.autoRefillStamina) ? settings.autoRefillStamina : false;
    sanitized.fasterAutoplay = validateBoolean(settings.fasterAutoplay) ? settings.fasterAutoplay : false;
    sanitized.enableDragonPlant = validateBoolean(settings.enableDragonPlant) ? settings.enableDragonPlant : false;
    
    // Validate and sanitize raid maps
    if (validateRaidMaps(settings.enabledRaidMaps)) {
        sanitized.enabledRaidMaps = settings.enabledRaidMaps;
    } else {
        sanitized.enabledRaidMaps = [];
        console.warn('[Raid Hunter] Invalid raid maps, using default: []');
    }
    
    // Preserve setup method setting
    if (settings.setupMethod) {
        sanitized.setupMethod = settings.setupMethod;
    }
    
    // Validate raid priorities
    if (settings.raidPriorities && typeof settings.raidPriorities === 'object') {
        const allowed = ['low','medium','high'];
        sanitized.raidPriorities = {};
        Object.entries(settings.raidPriorities).forEach(([raidName, priority]) => {
            const p = (priority || 'low').toLowerCase();
            sanitized.raidPriorities[raidName] = allowed.includes(p) ? p : 'low';
        });
    } else {
        sanitized.raidPriorities = {};
    }
    
    // Validate raid floors
    if (settings.raidFloors && typeof settings.raidFloors === 'object') {
        sanitized.raidFloors = {};
        let needsSave = false;
        Object.entries(settings.raidFloors).forEach(([raidName, floor]) => {
            // Migrate old 'auto' to 'auto-10' for backward compatibility
            if (floor === 'auto') {
                sanitized.raidFloors[raidName] = 'auto-10';
                needsSave = true;
            } else if (isAutoFloorMode(floor)) {
                // Accept auto modes as valid values
                sanitized.raidFloors[raidName] = floor;
            } else {
                const floorValue = parseInt(floor);
                if (!isNaN(floorValue) && floorValue >= 0 && floorValue <= 15) {
                    sanitized.raidFloors[raidName] = floorValue;
                }
            }
        });
        // Save migrated settings if needed
        if (needsSave) {
            const updatedSettings = { ...settings, raidFloors: sanitized.raidFloors };
            localStorage.setItem('raidHunterSettings', JSON.stringify(updatedSettings));
            console.log('[Raid Hunter] Migrated old "auto" settings to "auto-10"');
        }
    } else {
        sanitized.raidFloors = {};
    }
    
    // Validate raid settings (per-raid autoRefillStamina and setupMethod)
    if (settings.raidSettings && typeof settings.raidSettings === 'object') {
        sanitized.raidSettings = {};
        Object.entries(settings.raidSettings).forEach(([raidName, raidSetting]) => {
            if (raidSetting && typeof raidSetting === 'object') {
                sanitized.raidSettings[raidName] = {};
                // Validate autoRefillStamina
                if (raidSetting.hasOwnProperty('autoRefillStamina')) {
                    sanitized.raidSettings[raidName].autoRefillStamina = validateBoolean(raidSetting.autoRefillStamina) 
                        ? raidSetting.autoRefillStamina 
                        : false;
                }
                // Validate setupMethod (must be string, can be "default" or any setup option)
                if (raidSetting.setupMethod && typeof raidSetting.setupMethod === 'string') {
                    sanitized.raidSettings[raidName].setupMethod = raidSetting.setupMethod;
                }
            }
        });
    } else {
        sanitized.raidSettings = {};
    }
    
    return sanitized;
}

// Load settings function with validation
function loadSettings() {
    const saved = localStorage.getItem('raidHunterSettings');
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            const sanitized = sanitizeSettings(parsed);
            return { ...DEFAULT_SETTINGS, ...sanitized };
        } catch (error) {
            console.error('[Raid Hunter] Error parsing settings:', error);
            console.log('[Raid Hunter] Using default settings due to parse error');
            return DEFAULT_SETTINGS;
        }
    }
    return DEFAULT_SETTINGS;
}

// Auto-save settings when changed with validation
function autoSaveSettings() {
    try {
        const settings = {};
        const currentSettings = loadSettings();
        const inputs = document.querySelectorAll('input, select');
        
        inputs.forEach(input => {
            // Only process inputs that belong to Raid Hunter settings
            if (input.id === 'autoRefillStamina' || input.id === 'fasterAutoplay' || input.id === 'enableDragonPlant' || input.id === 'setupMethod' || input.id.startsWith('raid-') || input.id.startsWith('priority-') || input.id.startsWith('floor-')) {
                if (input.type === 'checkbox') {
                    // Skip individual raid checkboxes since we process them separately
                    if (!input.id.startsWith('raid-')) {
                        settings[input.id] = input.checked;
                    }
                } else if (input.type === 'number') {
                    const value = parseInt(input.value);
                    settings[input.id] = value || 0;
                } else {
                    settings[input.id] = input.value;
                }
            }
        });
        
        // Process raid map selections (static raids + event raids)
        // Load current settings first to preserve event raid states that aren't currently visible
        const previouslySavedMaps = currentSettings.enabledRaidMaps || [];
        const enabledRaidMaps = [];
        
        // Collect all currently visible raid checkboxes (checked and unchecked)
        const checkedRaids = new Set();
        const visibleEventRaids = new Set(); // Track which event raids are currently visible
        const visibleStaticRaids = new Set(); // Track which static raids are currently visible
        
        document.querySelectorAll('input[type="checkbox"][id^="raid-"]').forEach(checkbox => {
            // Get the actual raid name from the label text (more reliable than parsing ID)
            const label = checkbox.nextElementSibling;
            const raidName = label?.textContent?.trim();
            if (!raidName) return;
            
            // Track all visible event raids (checked or unchecked)
            if (!isStaticRaidEventName(raidName)) {
                visibleEventRaids.add(raidName);
            } else {
                visibleStaticRaids.add(raidName);
            }
            
            // Track checked raids
            if (checkbox.checked) {
                checkedRaids.add(raidName);
            }
        });
        
        // Save static raids based on current checkbox state
        getStaticRaidEventNames().forEach(eventText => {
            if (checkedRaids.has(eventText)) {
                enabledRaidMaps.push(eventText);
            }
        });
        
        // Save currently visible event raids based on their checkbox state
        checkedRaids.forEach(raidName => {
            if (!isStaticRaidEventName(raidName) && !enabledRaidMaps.includes(raidName)) {
                enabledRaidMaps.push(raidName);
            }
        });
        
        // Preserve previously enabled raids that aren't currently visible in the UI
        previouslySavedMaps.forEach(savedRaidName => {
            const isStatic = isStaticRaidEventName(savedRaidName);
            const isVisible = isStatic
                ? visibleStaticRaids.has(savedRaidName)
                : visibleEventRaids.has(savedRaidName);
            if (!isVisible && !enabledRaidMaps.includes(savedRaidName)) {
                enabledRaidMaps.push(savedRaidName);
            }
        });
        
        settings.enabledRaidMaps = enabledRaidMaps;
        
        // Collect all priority dropdown values
        const raidPriorities = {};
        document.querySelectorAll('select[id^="priority-"]').forEach(select => {
            const raidName = select.getAttribute('data-raid-name');
            if (raidName && select.value) {
                raidPriorities[raidName] = select.value;
            }
        });
        
        // Preserve priorities for raids that aren't currently visible
        const currentPriorities = (currentSettings.raidPriorities || {});
        Object.keys(currentPriorities).forEach(raidName => {
            if (!raidPriorities[raidName]) {
                // Check if this raid still exists in enabled maps (may be event raid that's not visible)
                if (enabledRaidMaps.includes(raidName)) {
                    raidPriorities[raidName] = currentPriorities[raidName];
                }
            }
        });
        
        settings.raidPriorities = raidPriorities;
        
        // Collect all floor dropdown values
        const raidFloors = {};
        document.querySelectorAll('select[id^="floor-"]').forEach(select => {
            const raidName = select.getAttribute('data-raid-name');
            if (raidName && select.value !== undefined) {
                // Accept auto modes as valid values
                if (isAutoFloorMode(select.value)) {
                    raidFloors[raidName] = select.value;
                } else {
                    const floorValue = parseInt(select.value);
                    if (!isNaN(floorValue) && floorValue >= 0 && floorValue <= 15) {
                        raidFloors[raidName] = floorValue;
                    }
                }
            }
        });
        
        // Preserve floors for raids that aren't currently visible
        const currentFloors = (currentSettings.raidFloors || {});
        Object.keys(currentFloors).forEach(raidName => {
            if (raidFloors[raidName] === undefined && enabledRaidMaps.includes(raidName)) {
                raidFloors[raidName] = currentFloors[raidName];
            }
        });
        
        settings.raidFloors = raidFloors;
        
        // Preserve per-raid context menu settings (autoRefillStamina/setupMethod).
        // autoSaveSettings() does not edit these values directly, so keep the latest saved copy.
        settings.raidSettings = currentSettings.raidSettings || {};
        
        // Validate and sanitize settings before saving
        const sanitizedSettings = sanitizeSettings(settings);
        
        // Save to localStorage
        localStorage.setItem('raidHunterSettings', JSON.stringify(sanitizedSettings));
        console.log('[Raid Hunter] Settings saved');
        
    } catch (error) {
        console.error('[Raid Hunter] Error auto-saving settings:', error);
        showValidationMessage(t('common.settingsSaveFailed'), 'error');
    }
}

// Load and apply settings to the modal
function loadAndApplySettings() {
    try {
        const settings = loadSettings();
        
        
        if (settings.autoRefillStamina !== undefined) {
            const checkbox = document.getElementById('autoRefillStamina');
            if (checkbox) {
                checkbox.checked = settings.autoRefillStamina;
                // Add auto-save listener
                checkbox.addEventListener('change', autoSaveSettings);
            }
        }
        
        if (settings.fasterAutoplay !== undefined) {
            const checkbox = document.getElementById('fasterAutoplay');
            if (checkbox) {
                checkbox.checked = settings.fasterAutoplay;
                // Add auto-save listener
                checkbox.addEventListener('change', autoSaveSettings);
            }
        }
        
        // Load Dragon Plant setting from Raid Hunter settings
        if (settings.enableDragonPlant !== undefined) {
            const checkbox = document.getElementById('enableDragonPlant');
            if (checkbox) {
                checkbox.checked = settings.enableDragonPlant;
                // Add auto-save listener
                checkbox.addEventListener('change', autoSaveSettings);
            }
        }
        
        // Apply setup method setting
        if (settings.setupMethod !== undefined) {
            const setupMethodSelect = document.getElementById('setupMethod');
            if (setupMethodSelect) {
                setupMethodSelect.value = resolveSetupOption(settings.setupMethod);
                // Note: auto-save listener is already added in createDropdownSetting function
            }
        }
        
        // Apply raid map selections with validation (static raids + event raids)
        if (settings.enabledRaidMaps && Array.isArray(settings.enabledRaidMaps)) {
            settings.enabledRaidMaps.forEach(raidName => {
                // Restore both static raids and event raids
                const checkboxId = `raid-${raidName.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}`;
                const checkbox = document.getElementById(checkboxId);
                if (checkbox) {
                    checkbox.checked = true;
                }
            });
        }
        
        // Apply priority dropdown values for all raids
        if (settings.raidPriorities && typeof settings.raidPriorities === 'object') {
            document.querySelectorAll('select[id^="priority-"]').forEach(select => {
                const raidName = select.getAttribute('data-raid-name');
                if (raidName && settings.raidPriorities[raidName]) {
                    select.value = settings.raidPriorities[raidName];
                    try { stylePrioritySelect(select); } catch (_) {}
                }
            });
        }

        // Apply floor dropdown values for all raids
        if (settings.raidFloors && typeof settings.raidFloors === 'object') {
            document.querySelectorAll('select[id^="floor-"]').forEach(select => {
                const raidName = select.getAttribute('data-raid-name');
                if (raidName && settings.raidFloors[raidName] !== undefined) {
                    const floorValue = settings.raidFloors[raidName];
                    if (floorValue >= 0 && floorValue <= 15) {
                        select.value = floorValue.toString();
                    }
                } else if (raidName) {
                    select.value = '0';
                }
            });
        }

        // Add auto-save listeners to all raid map checkboxes
        getStaticRaidEventNames().forEach(eventText => {
            const checkboxId = `raid-${eventText.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}`;
            const checkbox = document.getElementById(checkboxId);
            if (checkbox) {
                checkbox.addEventListener('change', autoSaveSettings);
            }
        });
        
        console.log('[Raid Hunter] Settings loaded');
        // After loading settings, refresh event raid availability UI if modal is open
        try { applyEventRaidAvailabilityUI(); } catch (_) {}
    } catch (error) {
        console.error('[Raid Hunter] Error loading and applying settings:', error);
        showValidationMessage(t('common.settingsLoadFailed'), 'error');
    }
}

// Show validation message to user
function showValidationMessage(message, type = 'info') {
    try {
        // Create a temporary notification
        const notification = document.createElement('div');
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 12px 16px;
            border-radius: 4px;
            color: white;
            font-family: 'Courier New', monospace;
            font-size: 14px;
            z-index: 10000;
            max-width: 300px;
            word-wrap: break-word;
            box-shadow: 0 2px 8px rgba(0,0,0,0.3);
        `;
        
        // Set color based on type
        switch (type) {
            case 'error':
                notification.style.backgroundColor = COLOR_RED;
                break;
            case 'warning':
                notification.style.backgroundColor = COLOR_YELLOW;
                notification.style.color = COLOR_DARK_GRAY;
                break;
            case 'success':
                notification.style.backgroundColor = COLOR_GREEN;
                break;
            default:
                notification.style.backgroundColor = COLOR_ACCENT;
                notification.style.color = COLOR_DARK_GRAY;
        }
        
        notification.textContent = message;
        document.body.appendChild(notification);
        
        // Auto-remove after 3 seconds
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 3000);
        
    } catch (error) {
        console.error('[Raid Hunter] Error showing validation message:', error);
        // Fallback to console
        console.log(`[Raid Hunter] ${type.toUpperCase()}: ${message}`);
    }
}

// ============================================================================
// 10. INITIALIZATION
// ============================================================================

// ============================================================================
// 9b. REMOTE CONTROL (Firebase Auth, admin only)
// ============================================================================
// Declared above init() on purpose: init() calls rcStart() before later code runs.
// Security lives in the database rules (auth.uid must be in admin-uids). The mod only
// runs whitelisted commands, re-validated here, and keeps just a refresh token.
const RC_DB_URL = 'https://vip-list-messages-default-rtdb.europe-west1.firebasedatabase.app';
const RC_API_KEY = 'AIzaSyCZCStP_M-QBWeKfRNOVg1R5JyTtMjLAPQ';
const RC_REFRESH_KEY = 'raidHunterRemoteRefreshToken';
const RC_DEVICE_KEY = 'raidHunterRemoteDeviceId';
const RC_NONCE_KEY = 'raidHunterRemoteLastNonce';
const RC_MAX_CMD_AGE_MS = 5 * 60 * 1000;
const RC_MAX_ARGS_CHARS = 60000;
const RC_STREAM_IDLE_MS = 90 * 1000;
const RC_STATE_CHECK_MS = 5 * 1000;
const RC_TOKEN_MARGIN_MS = 5 * 60 * 1000;
const RC_MAX_AUTH_FAILURES = 3;
const RC_STABLE_CONNECTION_MS = 30 * 1000;
const RC_INSTANCE_KEY = 'raidHunterRemoteInstanceId'; // sessionStorage: one id per game tab
const RC_HEARTBEAT_MS = 60 * 1000;
const RC_PRESENCE_STALE_MS = 3 * 60 * 1000;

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
let rcStatusText = 'Not connected';

function rcSetStatus(text) {
    rcStatusText = text;
    rcStatusListeners.forEach(listener => {
        try { listener(text); } catch (_) { /* the listener's UI is gone */ }
    });
}

function rcDeviceId() {
    const stored = localStorage.getItem(RC_DEVICE_KEY);
    return stored && /^[A-Za-z0-9_-]{1,40}$/.test(stored) ? stored : 'main';
}

async function rcAuthPost(url, body, asForm) {
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': asForm ? 'application/x-www-form-urlencoded' : 'application/json' },
        body: asForm ? new URLSearchParams(body).toString() : JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const err = new Error(data?.error?.message || ('HTTP ' + res.status));
        // 4xx (except rate limiting) means the credential is no good: stop, do not retry.
        err.permanent = res.status >= 400 && res.status < 500 && res.status !== 429;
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

async function rcDb(method, path, body) {
    const token = await rcGetIdToken();
    const hasBody = body !== undefined;
    const res = await fetch(
        RC_DB_URL + '/remote/' + rcDeviceId() + (path ? '/' + path : '') + '.json?auth=' + encodeURIComponent(token),
        {
            method,
            headers: hasBody ? { 'Content-Type': 'application/json' } : undefined,
            body: hasBody ? JSON.stringify(body) : undefined
        }
    );
    if (!res.ok) {
        const error = new Error('Database ' + method + ' ' + (path || 'node') + ' failed: ' + res.status);
        if (res.status === 401 || res.status === 403) error.accessDenied = true;
        throw error;
    }
    return res.json().catch(() => null);
}

// ---- Presence: one PC per device name ---------------------------------------------------------------
// remote/{device}/presence = { id: this tab's id, at: server time }. The remote page reads it to know a PC
// is connected; a second PC asking for a name that is held (fresh heartbeat) is refused.
function rcInstanceId() {
    let id = sessionStorage.getItem(RC_INSTANCE_KEY);
    if (!id) {
        id = crypto.randomUUID();
        sessionStorage.setItem(RC_INSTANCE_KEY, id);
    }
    return id;
}

function rcInUseError() {
    const err = new Error("Device name '" + rcDeviceId() + "' is already in use by another PC");
    err.inUse = true;
    return err;
}

async function rcClaimPresence() {
    const current = await rcDb('GET', 'presence');
    const fresh = current && Date.now() - Number(current.at || 0) < RC_PRESENCE_STALE_MS;
    if (fresh && current.id !== rcInstanceId()) throw rcInUseError();
    await rcDb('PUT', 'presence', { id: rcInstanceId(), at: { '.sv': 'timestamp' } });
    // Read back: if two PCs claimed in the same instant, the one that was overwritten backs off.
    const check = await rcDb('GET', 'presence');
    if (!check || check.id !== rcInstanceId()) throw rcInUseError();
    rcClaimed = true;
    if (!rcHeartbeatTimer) rcHeartbeatTimer = setInterval(rcHeartbeat, RC_HEARTBEAT_MS);
    window.addEventListener('pagehide', rcOnPageHide);
}

async function rcHeartbeat() {
    if (!rcRunning || !rcClaimed) return;
    try {
        const owner = await rcDb('GET', 'presence/id');
        if (owner && owner !== rcInstanceId()) {
            rcStop();
            rcSetStatus("Device name '" + rcDeviceId() + "' was taken by another PC");
            return;
        }
        if (owner) await rcDb('PUT', 'presence/at', { '.sv': 'timestamp' });
        else await rcDb('PUT', 'presence', { id: rcInstanceId(), at: { '.sv': 'timestamp' } });
    } catch (error) {
        console.warn('[Raid Hunter] Remote control: heartbeat failed:', error.message);
    }
}

// Deletes this device's whole node (presence, state, command) so the page sees the PC as gone.
async function rcReleasePresence() {
    if (!rcClaimed) return;
    rcClaimed = false;
    try {
        if ((await rcDb('GET', 'presence/id')) === rcInstanceId()) await rcDb('DELETE', '');
    } catch (error) {
        console.warn('[Raid Hunter] Remote control: could not release the device name:', error.message);
    }
}

// Closing the tab cannot await anything: a keepalive request still gets out.
function rcOnPageHide() {
    if (!rcClaimed || !rcIdToken) return;
    try {
        fetch(RC_DB_URL + '/remote/' + rcDeviceId() + '.json?auth=' + encodeURIComponent(rcIdToken), { method: 'DELETE', keepalive: true });
    } catch (_) { /* nothing more to do while unloading */ }
}

// Raids the PC's settings window lists (permanent raids + events running now), for the remote page.
function rcBuildCatalog() {
    const catalog = [];
    try {
        Object.entries(buildRaidListGroups()).forEach(([region, raids]) => {
            raids.forEach(name => catalog.push({ n: name, r: region, e: !isStaticRaidEventName(name) }));
        });
    } catch (error) {
        console.warn('[Raid Hunter] Remote control: raid list unavailable:', error.message);
    }
    return catalog;
}

// Raids running now (same filter the settings window uses): name + when each one ends.
function rcBuildLiveRaids() {
    const live = [];
    try {
        const list = globalThis.state?.raids?.getSnapshot?.()?.context?.list || [];
        const now = Date.now();
        list.forEach(raid => {
            if (raid?.expiresAt && raid.expiresAt < now) return;
            const name = getEventNameForRoomId(raid.roomId);
            if (!name || name.startsWith('Unknown')) return;
            live.push({ n: name, x: raid?.expiresAt || null });
        });
    } catch (error) {
        console.warn('[Raid Hunter] Remote control: live raids unavailable:', error.message);
    }
    return live;
}

function rcBuildState() {
    const configs = rcBuildConfigs();
    return {
        // Only present when another mod registered; an older page simply ignores it.
        ...(Object.keys(configs).length ? { configsJson: JSON.stringify(configs) } : {}),
        automation: isAutomationActive(),
        raiding: !!isCurrentlyRaiding,
        raid: currentRaidInfo?.name || null,
        // JSON strings: raid names used as keys can contain characters Firebase rejects in keys.
        settingsJson: JSON.stringify(loadSettings()),
        catalogJson: JSON.stringify(rcBuildCatalog()),
        liveJson: JSON.stringify(rcBuildLiveRaids()),
        setupOptionsJson: JSON.stringify(['Auto-setup', ...getAvailableSetupOptions(true).slice(1)]),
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
        /^[A-Za-z0-9_-]{1,40}$/.test(id) && mod && typeof mod.apply === 'function' && typeof mod.getConfig === 'function');
}

function rcBuildConfigs() {
    const out = {};
    rcRegisteredMods().forEach(([id, mod]) => {
        try {
            out[id] = { title: String(mod.title || id), schema: mod.getSchema ? mod.getSchema() : [], config: mod.getConfig() };
        } catch (error) {
            console.warn('[Raid Hunter] Remote control: could not read ' + id + ':', error.message);
        }
    });
    return out;
}

function rcQuickSignature() {
    const now = Date.now();
    const modsSignature = rcRegisteredMods().map(([id, mod]) => id + ':' + (mod.signature ? mod.signature() : '')).join(';');
    const raids = globalThis.state?.raids?.getSnapshot?.()?.context?.list || [];
    const liveCount = raids.filter(raid => !(raid?.expiresAt && raid.expiresAt < now)).length;
    return [
        isAutomationActive(),
        isCurrentlyRaiding,
        currentRaidInfo?.name || '',
        localStorage.getItem('raidHunterSettings') || '',
        localStorage.getItem('stored-setups') || '',
        localStorage.getItem('stored-setup-labels') || '',
        raids.map(raid => raid.roomId + ':' + (raid.expiresAt || '')).join(','),
        liveCount,
        modsSignature,
        rcLastResult?.nonce || ''
    ].join('|');
}

// Writes only when something changed since the last write (no timer-driven traffic).
async function rcPublishState(force) {
    if (!rcRunning || !rcConnected) return;
    const quick = rcQuickSignature();
    if (!force && quick === rcLastQuickSig) return;
    const state = rcBuildState();
    const signature = JSON.stringify(state);
    if (!force && signature === rcLastStateJson) {
        rcLastQuickSig = quick;
        return;
    }
    try {
        await rcDb('PUT', 'state', { ...state, updatedAt: { '.sv': 'timestamp' } });
        rcLastStateJson = signature;
        rcLastQuickSig = quick;
    } catch (error) {
        console.warn('[Raid Hunter] Remote control: state publish failed:', error.message);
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

    if (cmd === 'setAutomation') {
        if (typeof parsedArgs.enabled !== 'boolean') return rcFail(nonce, 'enabled must be true/false');
        if (isAutomationActive() !== parsedArgs.enabled) toggleAutomation();
        return rcOk(nonce, parsedArgs.enabled ? 'automation on' : 'automation off');
    }

    if (cmd === 'setSettings') {
        const incoming = parsedArgs.settings;
        if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return rcFail(nonce, 'settings missing');
        // The modal's autosave rebuilds settings from its inputs, so it would undo a remote change.
        if (activeRaidHunterModal) return rcFail(nonce, 'settings window is open on the PC');
        const picked = {};
        Object.keys(DEFAULT_SETTINGS).forEach(key => {
            if (Object.prototype.hasOwnProperty.call(incoming, key)) picked[key] = incoming[key];
        });
        if (!Object.keys(picked).length) return rcFail(nonce, 'no known settings');
        if (picked.enabledRaidMaps !== undefined && !validateRaidMaps(picked.enabledRaidMaps)) {
            return rcFail(nonce, 'unknown raid in enabledRaidMaps');
        }
        const sanitized = sanitizeSettings({ ...loadSettings(), ...picked });
        localStorage.setItem('raidHunterSettings', JSON.stringify(sanitized));
        return rcOk(nonce, 'settings applied');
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

    return rcFail(nonce, 'unknown command');
}

async function rcCheckCommand() {
    if (rcProcessing) {
        rcRecheck = true;
        return;
    }
    rcProcessing = true;
    try {
        const command = await rcDb('GET', 'command');
        if (!command) return;
        let result;
        try {
            result = rcExecute(command);
        } catch (error) {
            result = rcFail(typeof command?.nonce === 'string' ? command.nonce : null, 'error: ' + error.message);
        }
        if (result) {
            rcLastResult = result;
            console.log('[Raid Hunter] Remote command ' + (result.ok ? 'ok' : 'rejected') + ': ' + result.msg);
        }
        await rcDb('DELETE', 'command');
        await rcPublishState(true);
    } catch (error) {
        console.warn('[Raid Hunter] Remote control: command check failed:', error.message);
    } finally {
        rcProcessing = false;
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
async function rcOpenStream() {
    const token = await rcGetIdToken();
    const controller = new AbortController();
    rcStreamAbort = controller;
    const res = await fetch(
        RC_DB_URL + '/remote/' + rcDeviceId() + '/command.json?auth=' + encodeURIComponent(token),
        { headers: { Accept: 'text/event-stream' }, signal: controller.signal }
    );
    if (res.status === 401 || res.status === 403) {
        rcIdToken = null;
        const err = new Error('access denied');
        err.accessDenied = true;
        throw err;
    }
    if (!res.ok || !res.body) throw new Error('stream failed: ' + res.status);

    const connectedAt = Date.now();
    rcAuthFailures = 0;
    rcConnected = true;
    rcSetStatus('Connected');
    rcArmIdleTimer(controller);
    rcCheckCommand(); // pick up a command that arrived while the PC was offline
    rcPublishState(true);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
        while (rcRunning) {
            const { value, done } = await reader.read();
            if (done) break;
            rcArmIdleTimer(controller);
            buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
            let end;
            while ((end = buffer.indexOf('\n\n')) !== -1) {
                const block = buffer.slice(0, end);
                buffer = buffer.slice(end + 2);
                const match = /^event: (.+)$/m.exec(block);
                const eventName = match ? match[1].trim() : '';
                if (eventName === 'put' || eventName === 'patch') {
                    rcCheckCommand();
                } else if (eventName === 'cancel' || eventName === 'auth_revoked') {
                    rcIdToken = null; // token expired: reconnect with a fresh one
                    controller.abort();
                }
            }
        }
    } finally {
        rcConnected = false;
        if (Date.now() - connectedAt > RC_STABLE_CONNECTION_MS) rcBackoffMs = 1000;
        if (rcIdleTimer) {
            clearTimeout(rcIdleTimer);
            rcIdleTimer = null;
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

async function rcRunLoop() {
    while (rcRunning) {
        try {
            if (!rcClaimed) await rcClaimPresence();
            await rcOpenStream();
        } catch (error) {
            if (!rcRunning) return;
            if (error.inUse) {
                rcStop();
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
                console.warn('[Raid Hunter] Remote control: connection lost:', error.message);
            }
        }
        if (!rcRunning) return;
        rcSetStatus('Reconnecting...');
        await rcSleep(rcBackoffMs);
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
    rcRunLoop();
}

function rcStop() {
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
}

function rcGetPlayerName() {
    try {
        return globalThis.state?.player?.getSnapshot?.()?.context?.name || '';
    } catch (_) {
        return '';
    }
}

// Used by the Mod Settings admin section (the UI lives there, the engine stays here).
const rcStatusListeners = new Set();
window.RaidHunterRemote = {
    getStatus: () => rcStatusText,
    getDevice: rcDeviceId,
    isSignedIn: () => !!localStorage.getItem(RC_REFRESH_KEY),
    onStatus(listener) {
        rcStatusListeners.add(listener);
        return () => rcStatusListeners.delete(listener);
    },
    async connect(device, email, password) {
        if (!/^[A-Za-z0-9_-]{1,40}$/.test(device)) {
            rcSetStatus('Device name: letters, digits, - and _ only');
            return;
        }
        await rcReleasePresence();
        rcStop();
        localStorage.setItem(RC_DEVICE_KEY, device);
        try {
            // Already signed in (e.g. the name was taken and you pick another): no password needed.
            if (email || !localStorage.getItem(RC_REFRESH_KEY)) {
                rcSetStatus('Signing in...');
                await rcSignIn(email, password);
            }
            rcStart();
        } catch (error) {
            rcSetStatus('Sign-in failed: ' + error.message);
        }
    },
    isRunning: () => rcRunning,
    disconnect: () => rcSignOut()
};

function init() {

    // Register with mod coordination system
    if (window.ModCoordination) {
        window.ModCoordination.registerMod('Raid Hunter', {
            priority: 100,
            metadata: { description: 'Automated raid hunting system' }
        });
        
        // Subscribe to mod state changes instead of polling
        window.ModCoordination.on('modActiveChanged', (data) => {
            if (data.modName === 'Board Analyzer' || data.modName === 'Manual Runner' || data.modName === 'Battle Helper') {
                handleBoardAnalyzerCoordination();
            } else if (data.modName === 'Better Tasker' && data.active) {
                tryYieldLowPriorityRaidToBetterTasker('Better Tasker became active');
            }
        });
    }
    
    // Load automation state from localStorage first
    loadAutomationState();

    // Sync coordination enabled to the real automation flag (register above defaults enabled:false;
    // do not leave a stale enabled:true that blocks lower-priority farmers while RH is off).
    if (window.ModCoordination) {
        window.ModCoordination.updateModState('Raid Hunter', { enabled: isAutomationActive() });
    }
    
    // Set up fight toast monitoring immediately (independent of automation state)
    setupFightToastMonitoring();
    
    setupRaidMonitoring();
    
    // Set up Board Analyzer coordination (immediate sync; ongoing updates come via modActiveChanged)
    setupBoardAnalyzerCoordination();
    
    // Start monitoring for quest log (like Better Yasir)
    // Don't try to create immediately - wait for quest log to appear
    startQuestLogMonitoring();
    
    // Set up page visibility monitoring for foreground/background transitions
    setupPageVisibilityMonitoring();

    // Starts only when an admin has signed in before (stored refresh token); otherwise a no-op.
    rcStart();

    console.log('[Raid Hunter] Raid Hunter Mod initialized - waiting for shared boot-ready signal before checking raids');
}

// Start raid automation only after all mods are loaded
function startRaidAutomation() {
    console.log('[Raid Hunter] Starting raid automation after allModsLoaded signal');
    
    // Check for existing raids (only if automation is enabled)
    if (isAutomationActive()) {
        checkForExistingRaids();
        // Only check again after delay if first check didn't find anything (avoid duplicate processing)
        setTimeout(() => {
            if (!isCurrentlyRaiding && !isProcessingRaid) {
                checkForExistingRaids();
            }
        }, MODAL_OPEN_DELAY);
    }
}

// Defer automation until the shared boot-ready signal (mod-coordination.mjs owns the
// single allModsLoaded listener + grace timer now; unsubscribed in cleanup below).
let raidHunterBootReadyUnsubscribe = null;
if (window.ModCoordination) {
    raidHunterBootReadyUnsubscribe = window.ModCoordination.onReady(() => {
        raidHunterBootReadyUnsubscribe = null;
        allModsLoaded = true;
        startRaidAutomation();
    });
} else {
    allModsLoaded = true;
    startRaidAutomation();
}

// Run initialization immediately when file loads
init();

// ============================================================================
// 11. QUEST BUTTON MODIFICATION FUNCTIONS
// ============================================================================

// Store original quest button state
let originalQuestButtonState = null;
let questButtonValidationInterval = null;
let boardStateUnsubscribe = null;

// Function to get current room ID
function getCurrentRoomId() {
    try {
        const boardContext = globalThis.state.board.getSnapshot().context;
        if (boardContext && boardContext.selectedMap && boardContext.selectedMap.selectedRoom) {
            return boardContext.selectedMap.selectedRoom.id;
        }
        return null;
    } catch (error) {
        console.error('[Raid Hunter] Error getting current room ID:', error);
        return null;
    }
}

// Function to find quest button with multiple fallback selectors
function findQuestButton() {
    // Try image-based selectors first. Includes taskrank.png/alt="Tasking" because Better Tasker
    // relabels this same nav button while a task is active - without it, Raid Hunter can't find/take
    // control of the button (e.g. to show "Raiding") whenever Better Tasker modified it first.
    const imageSelectors = [
        'button img[src*="quest.png"]',
        'button img[src*="enemy.png"]', // For raiding state
        'button img[src*="taskrank.png"]', // Better Tasker's "Tasking" state
        'button img[alt="Quests"]',
        'button img[alt="Tasking"]'
    ];

    for (const selector of imageSelectors) {
        const button = document.querySelector(selector)?.closest('button');
        if (button) return button;
    }

    // Try text-based selectors
    const textMatches = ['Raiding', 'Quest Log', 'Quests', 'Tasking', t('mods.raidHunter.raiding'), t('mods.betterTasker.tasking')];
    const buttons = document.querySelectorAll('button');
    
    for (const button of buttons) {
        const span = button.querySelector('span');
        if (span && textMatches.includes(span.textContent)) {
            return button;
        }
    }
    
    return null;
}

// Function to check if user is on the correct raid map
function isOnCorrectRaidMap() {
    if (!isCurrentlyRaiding || !currentRaidInfo) {
        return false;
    }
    
    const currentRoomId = getCurrentRoomId();
    if (!currentRoomId) {
        console.log('[Raid Hunter] Could not determine current room ID');
        return false;
    }
    
    const isCorrectMap = currentRoomId === currentRaidInfo.roomId;
    // Only log map validation on errors or state changes (not every call)
    if (!isCorrectMap && currentRoomId) {
        console.log(`[Raid Hunter] Map validation failed: current=${currentRoomId}, expected=${currentRaidInfo.roomId}`);
    }
    return isCorrectMap;
}

// Function to modify quest button appearance when raiding is active
function modifyQuestButtonForRaiding() {
        // Check if we're currently raiding - if so, modify quest button regardless of map
        // The user might be navigating to the raid map, so we should show "Raiding" status
        if (!isCurrentlyRaiding) {
            console.log('[Raid Hunter] Quest button unchanged');
            return false;
        }
        
    // Check if we already have control - if so, verify button is already modified
    if (window.QuestButtonManager.hasControl('Raid Hunter')) {
        const questButton = findQuestButton();
        if (questButton) {
            const img = questButton.querySelector('img');
            const span = questButton.querySelector('span');
            const isInRaidingState = img && img.src.includes('enemy.png') && span && (span.textContent === 'Raiding' || span.textContent === t('mods.raidHunter.raiding'));
            if (isInRaidingState) {
                // Already have control and button is already modified - no need to do anything
                return true;
            }
        }
        // Have control but button not modified - continue to modify it
    } else {
        // Request control (don't use withControl - we need to keep control during the raid)
        if (!window.QuestButtonManager.requestControl('Raid Hunter')) {
            console.log('[Raid Hunter] Cannot modify quest button - controlled by another mod');
            return false;
        }
    }
    
    try {
        // Find the quest button in the header navigation
        const questButton = findQuestButton();
        
        if (!questButton) {
            console.log('[Raid Hunter] Quest button not found for modification');
            return false;
        }
        
        // Store original state if not already stored AND quest button is in original state
        if (!window.QuestButtonManager.originalState) {
            const img = questButton.querySelector('img');
            const span = questButton.querySelector('span');
            
            // Only store original state if quest button appears to be in original state
            // Check if it's not already modified by another mod
            const isInOriginalState = img && img.src.includes('quest.png') && span && span.textContent === 'Quests';
            
            if (isInOriginalState) {
                window.QuestButtonManager.originalState = {
                    imgSrc: img ? img.src : null,
                    imgAlt: img ? img.alt : null,
                    imgWidth: img ? img.width : null,
                    imgHeight: img ? img.height : null,
                    imgStyle: img ? img.style.cssText : null,
                    imgClassList: img ? img.className : null,
                    spanText: span ? span.textContent : null,
                    buttonColor: questButton.style.color || ''
                };
                console.log('[Raid Hunter] Quest button state stored');
            } else {
                console.log('[Raid Hunter] Quest button not in original state - not storing originalState');
            }
        }
        
        // Modify the button appearance - replace icon and change text
        const img = questButton.querySelector('img');
        const span = questButton.querySelector('span');
        
        // Replace the icon with enemy icon
        if (img) {
            img.src = 'https://bestiaryarena.com/assets/icons/enemy.png';
            img.alt = 'Enemy';
            img.style.display = ''; // Make sure it's visible
        }
        
        // Change text to "Raiding"
        if (span) {
            span.textContent = t('mods.raidHunter.raiding');
            // Add shimmer effect to the text
            span.style.background = `linear-gradient(45deg, ${COLOR_GREEN}, ${COLOR_DARK_GREEN}, ${COLOR_GREEN}, ${COLOR_DARK_GREEN})`;
            span.style.backgroundSize = '400% 400%';
            span.style.backgroundClip = 'text';
            span.style.webkitBackgroundClip = 'text';
            span.style.webkitTextFillColor = 'transparent';
            span.style.animation = 'raidShimmer 2s ease-in-out infinite';
        }
        
        // Add CSS keyframes for shimmer animation if not already added
        if (!document.getElementById('raidShimmerCSS')) {
            const style = document.createElement('style');
            style.id = 'raidShimmerCSS';
            style.textContent = `
                @keyframes raidShimmer {
                    0% { background-position: 0% 50%; }
                    50% { background-position: 100% 50%; }
                    100% { background-position: 0% 50%; }
                }
            `;
            document.head.appendChild(style);
        }
        
        // Set green color for the button
        questButton.style.color = COLOR_GREEN; // Green color
        
        // Only log quest button modification on first change (not every call)
        if (!window.QuestButtonManager._raidingStateLogged) {
            console.log('[Raid Hunter] Quest button modified for raiding state');
            window.QuestButtonManager._raidingStateLogged = true;
        }
        return true;
    } catch (error) {
        console.error('[Raid Hunter] Error modifying quest button:', error);
        // Release control on error
        window.QuestButtonManager.releaseControl('Raid Hunter');
        return false;
    }
    // NOTE: Do NOT release control here - we keep it during the raid
}

// DOM-only restore (caller must hold Quest Button control via QuestButtonManager).
function applyQuestButtonRestoreDom() {
    const questButton = findQuestButton();
    
    if (!questButton) {
        console.log('[Raid Hunter] Quest button not found for restoration');
        return false;
    }
    
    const img = questButton.querySelector('img');
    const span = questButton.querySelector('span');
    const state = window.QuestButtonManager.originalState;
    
    if (state) {
        if (img) {
            img.style.display = '';
            if (state.imgSrc) {
                img.src = state.imgSrc;
                img.alt = state.imgAlt;
            }
            if (state.imgWidth) {
                img.width = state.imgWidth;
            }
            if (state.imgHeight) {
                img.height = state.imgHeight;
            }
            if (state.imgStyle) {
                img.style.cssText = state.imgStyle;
            }
            if (state.imgClassList) {
                img.className = state.imgClassList;
            }
        }
        
        if (span) {
            if (state.spanText) {
                span.textContent = state.spanText;
            }
            span.style.background = '';
            span.style.backgroundSize = '';
            span.style.backgroundClip = '';
            span.style.webkitBackgroundClip = '';
            span.style.webkitTextFillColor = '';
            span.style.animation = '';
        }
        
        questButton.style.color = state.buttonColor || '';
    } else {
        console.log('[Raid Hunter] No stored original state — resetting quest button to default Quests appearance');
        if (img) {
            img.style.display = '';
            img.src = DEFAULT_QUEST_ICON_SRC;
            img.alt = 'Quests';
        }
        if (span) {
            span.textContent = 'Quests';
            span.style.background = '';
            span.style.backgroundSize = '';
            span.style.backgroundClip = '';
            span.style.webkitBackgroundClip = '';
            span.style.webkitTextFillColor = '';
            span.style.animation = '';
        }
        questButton.style.color = '';
    }
    
    window.QuestButtonManager._raidingStateLogged = false;
    
    if (!window.QuestButtonManager._restoreLogged) {
        console.log('[Raid Hunter] Quest button appearance restored');
        window.QuestButtonManager._restoreLogged = true;
    }
    return true;
}

// Restores quest button; acquires Quest Button control so cleanup runs after Raid Hunter / other mods released it.
function restoreQuestButtonAppearance() {
    if (!window.QuestButtonManager?.requestControl?.('Raid Hunter')) {
        console.log('[Raid Hunter] Cannot restore quest button — could not acquire quest button control');
        return false;
    }
    try {
        return applyQuestButtonRestoreDom();
    } catch (error) {
        console.error('[Raid Hunter] Error restoring quest button:', error);
        return false;
    } finally {
        window.QuestButtonManager.releaseControl('Raid Hunter');
    }
}

// Function to start monitoring autoplay state changes
function startAutoplayStateMonitoring() {
    // Clear any existing subscription
    if (boardStateUnsubscribe) {
        globalThis.BestiaryModAPI.util.unsubscribe(boardStateUnsubscribe);
        boardStateUnsubscribe = null;
    }
    
    // Clear any pending autoplay stopped timeout
    if (autoplayStoppedTimeout) {
        clearTimeout(autoplayStoppedTimeout);
        autoplayStoppedTimeout = null;
    }
    
    // Reset state tracking
    lastAutoplayState = null;
    
    // Only start monitoring if we're currently raiding
    if (!isCurrentlyRaiding) {
        return;
    }
    
    console.log('[Raid Hunter] Autoplay state monitoring started');
    
    try {
        boardStateUnsubscribe = globalThis.state.board.subscribe((state) => {
            try {
                const isAutoplay = state.context.mode === 'autoplay';
                
                // Only act if we're currently raiding
                if (!isCurrentlyRaiding) {
                    return;
                }
                
                // Debounce: Only act on state changes, not every update
                if (lastAutoplayState === isAutoplay) {
                    return; // State hasn't changed, skip
                }
                lastAutoplayState = isAutoplay;
                
                if (isAutoplay && isOnCorrectRaidMap()) {
                    // Autoplay resumed on correct map - ensure quest button shows raiding
                    if (window.QuestButtonManager.hasControl('Raid Hunter')) {
                        modifyQuestButtonForRaiding();
                    }
                } else if (!isAutoplay) {
                    // Autoplay paused - debounce check to avoid false positives during navigation
                    // Clear any existing timeout
                    if (autoplayStoppedTimeout) {
                        clearTimeout(autoplayStoppedTimeout);
                    }
                    
                    // Wait a bit before checking (navigation causes temporary pauses)
                    autoplayStoppedTimeout = setTimeout(() => {
                        // Re-check if we're still raiding (might have changed during delay)
                        if (!isCurrentlyRaiding) {
                            return;
                        }
                        
                        // Re-check autoplay state (might have resumed during delay)
                        const currentBoardContext = globalThis.state?.board?.getSnapshot?.()?.context;
                        if (currentBoardContext?.mode === 'autoplay') {
                            // Autoplay resumed, update tracking
                            lastAutoplayState = true;
                            return;
                        }
                        
                        console.log('[Raid Hunter] Autoplay stopped - checking if raid ended');
                        
                        // Update raid state to check if current raid still exists
                        updateRaidState();
                        
                        // Check if current raid still exists in the list
                        const raidState = globalThis.state?.raids?.getSnapshot?.();
                        const currentRaidList = raidState?.context?.list || [];
                        const currentRaidStillExists = currentRaidInfo && 
                            currentRaidList.some(raid => raid.roomId === currentRaidInfo.roomId);
                        
                        if (!currentRaidStillExists && isCurrentlyRaiding) {
                            // Raid ended - check for more raids in queue
                            console.log('[Raid Hunter] Raid ended (no longer in list) - checking queue for next raid');
                            stopAutoplayOnRaidEnd(); // This now checks queue and navigates if available
                            return;
                        }
                        
                        // Autoplay paused but raid still active - restore quest button
                        console.log('[Raid Hunter] Autoplay paused - restoring quest button');
                        
                        restoreQuestButtonAppearance();
                    }, 2000); // 2 second delay to avoid false positives during navigation
                } else if (isAutoplay && !isOnCorrectRaidMap()) {
                    // Autoplay on wrong map - restore quest button
                    console.log('[Raid Hunter] Autoplay on wrong map - restoring quest button');
                    releaseRaidResources();
                    isCurrentlyRaiding = false;
                    currentRaidInfo = null;
                    
                    restoreQuestButtonAppearance();
                    
                    stopAutoplayStateMonitoring();
                }
            } catch (error) {
                console.error('[Raid Hunter] Error in autoplay state monitoring:', error);
            }
        });
    } catch (error) {
        console.error('[Raid Hunter] Error setting up autoplay state monitoring:', error);
        // Fallback to old polling method if subscription fails
        startQuestButtonValidation();
    }
}

// Function to start monitoring quest button validation (fallback method)
function startQuestButtonValidation() {
    // Clear any existing interval
    if (questButtonValidationInterval) {
        clearInterval(questButtonValidationInterval);
        questButtonValidationInterval = null;
    }
    
    // Only start monitoring if we're currently raiding
    if (!isCurrentlyRaiding) {
        return;
    }
    
    console.log('[Raid Hunter] Quest button monitoring started (fallback method)');
    
    questButtonValidationInterval = setInterval(() => {
        try {
            // Check if we're still raiding
            if (!isCurrentlyRaiding) {
                console.log('[Raid Hunter] No longer raiding - stopping quest button validation');
                stopQuestButtonValidation();
                return;
            }
            
            // Check if we're on the correct raid map first
            if (!isOnCorrectRaidMap()) {
                console.log('[Raid Hunter] User switched to different map - quest button restored');
                releaseRaidResources();
                isCurrentlyRaiding = false;
                currentRaidInfo = null;
                restoreQuestButtonAppearance();
                stopQuestButtonValidation();
                return;
            }
            
            // Check if we're still in autoplay mode (indicates raid is still active)
            const boardContext = globalThis.state.board.getSnapshot().context;
            if (boardContext.mode !== 'autoplay') {
                console.log('[Raid Hunter] No longer in autoplay mode - checking if raid ended');
                
                // Update raid state to check if current raid still exists
                updateRaidState();
                
                // Check if current raid still exists in the list
                const raidState = globalThis.state?.raids?.getSnapshot?.();
                const currentRaidList = raidState?.context?.list || [];
                const currentRaidStillExists = currentRaidInfo && 
                    currentRaidList.some(raid => raid.roomId === currentRaidInfo.roomId);
                
                if (!currentRaidStillExists && isCurrentlyRaiding) {
                    // Raid ended - check for more raids in queue
                    console.log('[Raid Hunter] Raid ended (no longer in list) - checking queue for next raid');
                    isCurrentlyRaiding = false;
                    stopQuestButtonValidation();
                    stopAutoplayOnRaidEnd(); // This now checks queue and navigates if available
                    return;
                }
                
                // Autoplay paused but raid still active - restore quest button
                console.log('[Raid Hunter] Autoplay paused - quest button restored');
                releaseRaidResources();
                isCurrentlyRaiding = false;
                currentRaidInfo = null;
                restoreQuestButtonAppearance();
                stopQuestButtonValidation();
                return;
            }
            
            // Check if the raid is still in the raid list
            const raidState = globalThis.state?.raids?.getSnapshot?.();
            const hasActiveRaids = raidState?.context?.list?.length > 0;
            if (!hasActiveRaids) {
                console.log('[Raid Hunter] Quest button restored');
                isCurrentlyRaiding = false;
                releaseRaidResources();
                currentRaidInfo = null;
                restoreQuestButtonAppearance();
                stopQuestButtonValidation();
                return;
            }
            
            // If we get here, we're still raiding - ensure quest button shows raiding state
            if (window.QuestButtonManager.hasControl('Raid Hunter')) {
                    const questButton = findQuestButton();
                    
                    if (questButton) {
                        // Check if quest button is already in raiding state
                        const img = questButton.querySelector('img');
                        const span = questButton.querySelector('span');
                        const isInRaidingState = img && img.src.includes('enemy.png') && span && (span.textContent === 'Raiding' || span.textContent === t('mods.raidHunter.raiding'));
                        
                        if (!isInRaidingState) {
                            // Quest button is not in raiding state, try to modify it
                            modifyQuestButtonForRaiding();
                        }
                        // If already in raiding state, do nothing (avoid redundant calls)
                    } else {
                        // Quest button not found, try to modify it (only if not already modified recently)
                        modifyQuestButtonForRaiding();
                    }
                } else {
                    // We don't have control - check if we have active raids
                    const raidState = globalThis.state?.raids?.getSnapshot?.();
                    const hasActiveRaids = raidState?.context?.list?.length > 0;
                    
                    if (hasActiveRaids) {
                        // We have active raids - take control regardless of current owner
                        // Only log if we're actually taking control (not if we already tried recently)
                        const currentOwner = window.QuestButtonManager.getCurrentOwner();
                        if (currentOwner !== 'Raid Hunter') {
                            console.log('[Raid Hunter] Active raids detected - taking quest button control from', currentOwner || 'unknown');
                        }
                        modifyQuestButtonForRaiding();
                    } else {
                        // No active raids - release control and restore quest button if we still have it
                        const currentOwner = window.QuestButtonManager.getCurrentOwner();
                        if (currentOwner === 'Raid Hunter') {
                            console.log('[Raid Hunter] No active raids - releasing quest button control');
                            restoreQuestButtonAppearance();
                        } else if (currentOwner === 'Better Tasker') {
                            // Better Tasker has control, don't interfere
                            // Only log once to avoid spam
                            if (!window.QuestButtonManager._betterTaskerControlLogged) {
                                console.log('[Raid Hunter] Better Tasker has quest button control - not interfering');
                                window.QuestButtonManager._betterTaskerControlLogged = true;
                            }
                        }
                    }
                }
        } catch (error) {
            console.error('[Raid Hunter] Error in quest button validation:', error);
        }
    }, QUEST_BUTTON_VALIDATION_INTERVAL);
}

// Function to stop monitoring autoplay state changes
function stopAutoplayStateMonitoring() {
    if (boardStateUnsubscribe) {
        globalThis.BestiaryModAPI.util.unsubscribe(boardStateUnsubscribe);
        boardStateUnsubscribe = null;
        console.log('[Raid Hunter] Autoplay state monitoring stopped');
    }
    
    // Clear any pending autoplay stopped timeout
    if (autoplayStoppedTimeout) {
        clearTimeout(autoplayStoppedTimeout);
        autoplayStoppedTimeout = null;
    }
    
    // Reset state tracking
    lastAutoplayState = null;
}

// Function to stop monitoring quest button validation
function stopQuestButtonValidation() {
    if (questButtonValidationInterval) {
        clearInterval(questButtonValidationInterval);
        questButtonValidationInterval = null;
        console.log('[Raid Hunter] Quest button validation monitoring stopped');
    }
}

// Set up game end monitoring for auto floor mode
// This pauses autoplay on game end, switches floors, then resumes autoplay
function setupAutoFloorGameEndMonitoring() {
    try {
        // Check if auto floor mode is active for current raid
        if (!currentRaidInfo) {
            return;
        }
        
        const raidName = currentRaidInfo.name;
        const settings = loadSettings();
        const raidFloors = settings.raidFloors || {};
        const floorSetting = raidFloors[raidName];
        
        if (!isAutoFloorMode(floorSetting)) {
            // Not in auto floor mode, no need to monitor
            return;
        }
        
        // Clean up any existing handler
        stopAutoFloorGameEndMonitoring();
        
        console.log('[Raid Hunter] Setting up auto floor game end monitoring for', raidName);
        
        // Reset last processed seed
        autoFloorLastProcessedSeed = null;
        
        // Use board subscription to watch for serverResults (like Hunt Analyzer)
        if (globalThis.state?.board?.subscribe) {
            autoFloorBoardSubscription = globalThis.state.board.subscribe(({ context }) => {
                // Check if still in auto floor mode
                const currentSettings = loadSettings();
                const currentRaidFloors = currentSettings.raidFloors || {};
                if (!isAutoFloorMode(currentRaidFloors[raidName])) {
                    // No longer in auto floor mode, stop monitoring (only log once)
                    if (autoFloorBoardSubscription) {
                        stopAutoFloorGameEndMonitoring();
                    }
                    return;
                }
                
                // Check for serverResults (like Hunt Analyzer)
                const serverResults = context.serverResults;
                if (!serverResults || !serverResults.rewardScreen || typeof serverResults.seed === 'undefined') {
                    return; // No valid serverResults yet
                }
                
                // Skip if we've already processed this seed
                const seed = serverResults.seed;
                if (seed === autoFloorLastProcessedSeed) {
                    return; // Already processed
                }
                
                // Skip during Board Analyzer runs
                if (window.ModCoordination?.isModActive('Board Analyzer')) {
                    return;
                }
                
                // Restore raid state if needed (check if we're on the raid map)
                if (!isCurrentlyRaiding || !currentRaidInfo) {
                    const boardContextCheck = globalThis.state?.board?.getSnapshot?.()?.context;
                    const currentRoomIdCheck = boardContextCheck?.selectedMap?.selectedRoom?.id || boardContextCheck?.selectedMap?.roomId;
                    const raidState = globalThis.state?.raids?.getSnapshot?.();
                    const currentRaidList = raidState?.context?.list || [];
                    const matchingRaid = currentRaidList.find(raid => raid.roomId === currentRoomIdCheck);
                    
                    if (matchingRaid && currentRoomIdCheck) {
                        // Restore raid state
                        const restoredRaidName = getEventNameForRoomId(currentRoomIdCheck);
                        if (restoredRaidName && restoredRaidName === raidName) {
                            currentRaidInfo = { name: restoredRaidName, roomId: currentRoomIdCheck };
                            isCurrentlyRaiding = true;
                            applyRaidAutomatorSettings(currentRaidInfo.name);
                            // Only log restoration once per session
                            if (!window.__raidHunterStateRestored) {
                                console.log('[Raid Hunter] Restored raid state for auto floor monitoring');
                                window.__raidHunterStateRestored = true;
                            }
                        } else {
                            // Not on the correct raid map, skip
                            return;
                        }
                    } else {
                        // Not on a raid map, skip
                        return;
                    }
                }
                
                console.log('[Raid Hunter] New serverResults detected at game start (seed:', seed, ') - reading previous game result');
                
                // Mark this seed as processed
                autoFloorLastProcessedSeed = seed;
                
                // Read victory/defeat from serverResults (these are from the PREVIOUS game)
                const isVictory = serverResults.rewardScreen.victory === true;
                
                // Use setTimeout to defer processing (like Hunt Analyzer)
                setTimeout(async () => {
                    // Double-check we're still on the raid map
                    const boardContextCheck = globalThis.state?.board?.getSnapshot?.()?.context;
                    const currentRoomIdCheck = boardContextCheck?.selectedMap?.selectedRoom?.id || boardContextCheck?.selectedMap?.roomId;
                    if (currentRoomIdCheck !== currentRaidInfo?.roomId) {
                        console.log('[Raid Hunter] No longer on raid map - skipping floor switch');
                        return;
                    }
                    
                    // Check if we're still in autoplay mode
                    const boardContext = globalThis.state?.board?.getSnapshot?.()?.context;
                    const isAutoplayMode = boardContext?.mode === 'autoplay';
                    
                    if (!isAutoplayMode) {
                        // Not in autoplay mode, skip
                        console.log('[Raid Hunter] Skipping floor switch - not in autoplay mode');
                        return;
                    }
                    
                    // Get current floor and process floor switch
                    const currentFloor = getCurrentFloor();
                    console.log(`[Raid Hunter] Floor ${currentFloor}: ${isVictory ? 'Victory' : 'Defeat'}`);
                    
                    // Get the current floor setting to determine max floor
                    const currentSettings = loadSettings();
                    const currentRaidFloors = currentSettings.raidFloors || {};
                    const currentFloorSetting = currentRaidFloors[raidName];
                    const maxFloor = getAutoMaxFloor(currentFloorSetting);
                    
                    // Initialize auto floor state if not exists
                    if (!autoFloorState[raidName]) {
                        autoFloorState[raidName] = { currentFloor: 1, consecutiveDefeats: 0 };
                    }
                    
                    const autoState = autoFloorState[raidName];
                    
                    if (isVictory) {
                                    // Victory: reset defeat counter
                                    autoState.consecutiveDefeats = 0;
                                    
                                    if (currentFloor < maxFloor) {
                                        // Advance to next floor
                                        const nextFloor = currentFloor + 1;
                                        autoState.currentFloor = nextFloor;
                                        // Set the floor in game state (this will be used for the next game)
                                        globalThis.state.board.trigger.setState({ 
                                            fn: (prev) => ({ ...prev, floor: nextFloor }) 
                                        });
                                        console.log(`[Raid Hunter] → Floor ${nextFloor}`);
                                    } else if (currentFloor === maxFloor) {
                                        // Victory on max floor: lock to numeric max floor and exit auto mode
                                        autoState.currentFloor = maxFloor;
                                        globalThis.state.board.trigger.setState({ 
                                            fn: (prev) => ({ ...prev, floor: maxFloor }) 
                                        });
                                        // Update settings to numeric max floor (10/15) so this raid no longer uses auto mode
                                        const updatedSettings = loadSettings();
                                        if (!updatedSettings.raidFloors) {
                                            updatedSettings.raidFloors = {};
                                        }
                                        updatedSettings.raidFloors[raidName] = maxFloor;
                                        localStorage.setItem('raidHunterSettings', JSON.stringify(updatedSettings));
                                        console.log(`[Raid Hunter] → Floor ${maxFloor} (victory on max floor, auto mode completed)`);
                                    }
                                } else {
                                    // Defeat: increment consecutive defeat counter
                                    autoState.consecutiveDefeats++;
                                    
                                    if (autoState.consecutiveDefeats >= 10) {
                                        // 10 consecutive defeats: set floor to 0 and continue farming
                                        autoState.currentFloor = 0;
                                        autoState.consecutiveDefeats = 0;
                                        globalThis.state.board.trigger.setState({ 
                                            fn: (prev) => ({ ...prev, floor: 0 }) 
                                        });
                                        // Update settings to floor 0 (exit auto mode)
                                        const updatedSettings = loadSettings();
                                        if (!updatedSettings.raidFloors) {
                                            updatedSettings.raidFloors = {};
                                        }
                                        updatedSettings.raidFloors[raidName] = 0;
                                        localStorage.setItem('raidHunterSettings', JSON.stringify(updatedSettings));
                                        console.log(`[Raid Hunter] → Floor 0 (10 consecutive defeats)`);
                                    } else {
                                        // Continue on current floor (defeat counter persists)
                                        console.log(`[Raid Hunter] → Staying on floor ${currentFloor} (${autoState.consecutiveDefeats}/10 defeats)`);
                                    }
                                }
                }, 100); // Small delay like Hunt Analyzer
                });
            
            console.log('[Raid Hunter] Auto floor game end monitoring set up successfully (using board subscription)');
        } else {
            console.warn('[Raid Hunter] Board state not available for auto floor game end monitoring');
        }
    } catch (error) {
        console.error('[Raid Hunter] Error setting up auto floor game end monitoring:', error);
    }
}

// Stop auto floor game end monitoring
function stopAutoFloorGameEndMonitoring() {
    try {
        // Check if monitoring was active before stopping
        const wasActive = autoFloorBoardSubscription !== null || autoFloorGameEndHandler !== null;
        
        // Stop board subscription
        if (autoFloorBoardSubscription) {
            globalThis.BestiaryModAPI.util.unsubscribe(autoFloorBoardSubscription);
            autoFloorBoardSubscription = null;
        }
        
        // Stop newGame event handler (if still using it)
        if (autoFloorGameEndHandler && globalThis.state?.board?.off) {
            globalThis.state.board.off('newGame', autoFloorGameEndHandler);
            autoFloorGameEndHandler = null;
        }
        
        // Reset last processed seed
        autoFloorLastProcessedSeed = null;
        
        // Only log if monitoring was actually active
        if (wasActive) {
            console.log('[Raid Hunter] Auto floor monitoring stopped');
        }
    } catch (error) {
        console.error('[Raid Hunter] Error stopping auto floor game end monitoring:', error);
    }
}

// ============================================================================
// 12. CLEANUP & EXPORTS
// ============================================================================

// Cleanup function for when mod is disabled
// Follows mod development guide best practices: "Clean up event listeners and intervals when they're no longer needed"
function cleanupRaidHunter() {
    try {
        window.BAToast?.clearMod(t('mods.raidHunter.modName'));
        // 1. Clean up all intervals, observers, and timeouts (centralized cleanup)
        cleanupAll();
        
        // 2. Stop quest button validation monitoring
        stopQuestButtonValidation();
        
        // 3. Stop autoplay state monitoring
        stopAutoplayStateMonitoring();
        
        // 3.5. Stop auto floor game end monitoring
        stopAutoFloorGameEndMonitoring();
        
        // 4. Clean up modal if open
        if (activeRaidHunterModal) {
            cleanupRaidHunterModal();
        }

        // 4.1. Close any open context menu (its ESC keydown + overlay listeners are
        // removed only by closeMenu(); nothing else did this on mod teardown).
        if (openContextMenu && typeof openContextMenu.closeMenu === 'function') {
            try { openContextMenu.closeMenu(); } catch (_) { /* ignore */ }
            openContextMenu = null;
        }
        
        // 5. Clean up modal cleanup observer (defensive check - in case modal was already closed)
        if (modalCleanupObserver) {
            modalCleanupObserver.disconnect();
            modalCleanupObserver = null;
        }
        
        // 6. Clean up raid clock (calls cleanupAll internally, but we already did it above)
        stopRaidClock();
        
        // 7. Clean up stamina tooltip monitoring
        stopStaminaTooltipMonitoring();
        
        // 8. Clean up CSS styles
        const raidShimmerCSS = document.getElementById('raidShimmerCSS');
        if (raidShimmerCSS) {
            raidShimmerCSS.remove();
        }
        
        // 9. Clean up event listeners from raid clock buttons
        const settingsButton = document.querySelector('#raid-hunter-settings-btn');
        const toggleButton = document.querySelector('#raid-hunter-toggle-btn');
        if (settingsButton) {
            settingsButton.replaceWith(settingsButton.cloneNode(true)); // Remove all event listeners
        }
        if (toggleButton) {
            toggleButton.replaceWith(toggleButton.cloneNode(true)); // Remove all event listeners
        }
        
        // 10. Clean up page visibility monitoring
        if (pageVisibilityHandler) {
            document.removeEventListener('visibilitychange', pageVisibilityHandler);
            pageVisibilityHandler = null;
        }
        
        // 11. Clean up shared boot-ready subscription (prevent memory leaks)
        if (raidHunterBootReadyUnsubscribe) {
            raidHunterBootReadyUnsubscribe();
            raidHunterBootReadyUnsubscribe = null;
        }
        
        // Note: Control release is handled automatically by withControl functions
        
        // 12. Unregister from coordination system
        if (window.ModCoordination) {
            window.ModCoordination.unregisterMod('Raid Hunter');
        }
        
        releaseRaidResources();
        
        // 13. Reset all state using centralized function
        resetState('full');
        
        // 14. Close the remote-control stream and timers (keeps the stored sign-in)
        rcReleasePresence(); // best effort, fire and forget
        rcStop();
        rcStatusListeners.clear();
        delete window.RaidHunterRemote;

        console.log('[Raid Hunter] Mod cleanup completed');
    } catch (error) {
        console.error('[Raid Hunter] Error during mod cleanup:', error);
    }
}

// Export functionality for mod loader (following mod development guide)
context.exports = {
    cleanup: cleanupRaidHunter,
    isCurrentlyRaiding: () => isCurrentlyRaiding,
    updateConfig: (newConfig) => {
        // Handle config updates if needed
        console.log('[Raid Hunter] Config update received:', newConfig);
    }
};

// Shared coordination API for Better Tasker and Better Boosted Maps (prefer these over duplicating checks)
window.raidHunterIsCurrentlyRaiding = () => isCurrentlyRaiding;
window.raidHunterTryYieldToBetterTasker = (reason) => tryYieldLowPriorityRaidToBetterTasker(reason);

// True when automation is on and at least one live raid is in enabledRaidMaps (same filter as the raid queue).
// Lower-priority farmers should wait for these; ignore disabled raids that RH will never claim.
window.raidHunterHasClaimableRaids = () => {
    try {
        if (!isAutomationActive()) return false;
        const settings = loadSettings();
        const enabledMaps = settings.enabledRaidMaps || [];
        if (!enabledMaps.length) return false;
        const list = globalThis.state?.raids?.getSnapshot?.()?.context?.list || [];
        if (!Array.isArray(list) || !list.length) return false;
        const now = Date.now();
        for (const raid of list) {
            if (raid?.expiresAt && raid.expiresAt < now) continue;
            const raidName = getEventNameForRoomId(raid.roomId);
            if (!raidName || raidName.startsWith('Unknown')) continue;
            if (enabledMaps.includes(raidName)) return true;
        }
        return false;
    } catch (error) {
        console.error('[Raid Hunter] Error checking claimable raids:', error);
        return false;
    }
};

// Expose function to check if Raid Hunter is raiding a HIGH priority raid
// Better Tasker should yield ONLY for HIGH priority raids
// MEDIUM priority raids do NOT cause Better Tasker to yield, but also don't yield to Better Tasker
// LOW priority raids yield to Better Tasker when it's active
window.raidHunterIsRaidingHighPriority = () => {
    if (!isCurrentlyRaiding || !currentRaidInfo) {
        return false;
    }
    // Only HIGH priority raids cause Better Tasker to yield
    // MEDIUM and LOW priority raids do not trigger Better Tasker to yield
    return currentRaidInfo.priority === RAID_PRIORITY.HIGH;
};

// Expose function to check if Raid Hunter is raiding a MEDIUM priority raid
// Better Tasker should NOT overtake MEDIUM priority raids - they coexist (neither yields)
window.raidHunterIsRaidingMediumPriority = () => {
    if (!isCurrentlyRaiding || !currentRaidInfo) {
        return false;
    }
    // MEDIUM priority raids should coexist with Better Tasker - neither yields to the other per tooltip
    return currentRaidInfo.priority === RAID_PRIORITY.MEDIUM;
};

// Expose function to check if Raid Hunter has any enabled HIGH priority raids available
// This helps Better Tasker avoid waiting unnecessarily for disabled raids
window.raidHunterHasEnabledHighPriorityRaid = () => {
    try {
        const settings = loadSettings();
        const enabledMaps = settings.enabledRaidMaps || [];
        
        if (enabledMaps.length === 0) {
            return false; // No raids enabled at all
        }
        
        const raidState = globalThis.state?.raids?.getSnapshot?.();
        if (!raidState) {
            return false;
        }
        
        const currentRaidList = raidState.context?.list || [];
        
        // Check if any of the available raids are enabled HIGH priority raids
        for (const raid of currentRaidList) {
            const raidName = getEventNameForRoomId(raid.roomId);
            if (enabledMaps.includes(raidName)) {
                const priority = getRaidPriority(raidName);
                if (priority === RAID_PRIORITY.HIGH) {
                    return true; // Found an enabled HIGH priority raid
                }
            }
        }
        
        return false; // No enabled HIGH priority raids found
    } catch (error) {
        console.error('[Raid Hunter] Error checking enabled HIGH priority raids:', error);
        return false;
    }
};