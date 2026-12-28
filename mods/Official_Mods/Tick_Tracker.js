// Tick Tracker Mod for Bestiary Arena

// Configuration with defaults
const defaultConfig = {
  enabled: false,
  maxEntries: 20,
  showMilliseconds: true
};

// Storage key for localStorage
const STORAGE_KEY = 'tick-tracker-config';

// Load config with single source of truth: localStorage > context > defaults
const loadConfig = () => {
  try {
    // Try localStorage first
    const savedData = localStorage.getItem(STORAGE_KEY);
    if (savedData) {
      const savedConfig = JSON.parse(savedData);
      const loadedConfig = Object.assign({}, defaultConfig, savedConfig);
      return loadedConfig;
    }
  } catch (error) {
    console.error('[Tick Tracker] Error loading config from localStorage:', error);
  }
  
  // Fallback to context or defaults
  const fallbackConfig = Object.assign({}, defaultConfig, context.config || {});
  return fallbackConfig;
};

// Save config to localStorage (consolidated helper)
const saveConfigToStorage = (configToSave) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(configToSave));
    console.log('[Tick Tracker] Config saved to localStorage successfully');
    return true;
  } catch (error) {
    console.error('[Tick Tracker] Error saving config to localStorage:', error);
    return false;
  }
};

// Initialize config
const config = loadConfig();

// Constants
const MOD_ID = 'tick-tracker';
const BUTTON_ID = `${MOD_ID}-button`;
const CONFIG_BUTTON_ID = `${MOD_ID}-config-button`;
const CONFIG_PANEL_ID = `${MOD_ID}-config-panel`;
const WIDGET_ID = `${MOD_ID}-widget`;
const TICK_MS = 62.5; // One tick = 62.5ms

// Global variables
let isTracking = config.enabled;
let tickHistory = [];
let onGameEndUnsubscribe = null;
let activeWidget = null;
let widgetObserver = null;
let newGameListenerRegistered = false;

// Translations
// Use shared translation system via API
const t = (key) => api.i18n.t(key);
const LOG_PREFIX = '[Tick Tracker]';

// Function to copy text to clipboard
function copyToClipboard(text) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  
  let success = false;
  try {
    success = document.execCommand('copy');
  } catch (err) {
    console.error(LOG_PREFIX, 'Failed to copy text:', err);
  }
  
  if (textarea.parentNode) {
    textarea.parentNode.removeChild(textarea);
  }
  return success;
}

// Create the tick tracker widget
function createTickWidget() {
  // Check for existing widget first
  const existingWidget = document.getElementById(WIDGET_ID);
  if (existingWidget) {
    return existingWidget;
  }
  
  // Look for the autoplay widget container
  const autoplayContainer = document.querySelector(".widget-bottom[data-minimized='false']");
  if (!autoplayContainer) {
    console.log(LOG_PREFIX, 'No autoplay widget container found');
    return null;
  }
  
  // Create the widget container
  const tickSection = document.createElement("div");
  tickSection.className = "mt-1.5";
  tickSection.id = WIDGET_ID;
  
  // Create the widget header
  const header = document.createElement("div");
  header.className = "widget-top widget-top-text flex items-center gap-1.5";
  
  // Add an icon to the header
  const iconImg = document.createElement("img");
  iconImg.src = "https://bestiaryarena.com/assets/icons/nickname-change.png";
  iconImg.style.width = "16px";
  iconImg.style.height = "16px";
  header.appendChild(iconImg);
  
  // Add the title text
  const titleText = document.createTextNode(t('mods.tickTracker.widgetTitle'));
  header.appendChild(titleText);
  
  // Add a clear button
  const clearButton = document.createElement("button");
  clearButton.className = "ml-auto flex h-5 w-5 items-center justify-center rounded-md hover:bg-black/40";
  clearButton.title = t('mods.tickTracker.clearButtonTooltip');
  clearButton.innerHTML = "×";
  clearButton.onclick = () => {
    tickHistory = [];
    updateTickWidget();
    saveTickHistory();
  };
  header.appendChild(clearButton);
  
  tickSection.appendChild(header);
  
  // Create the widget body
  const body = document.createElement("div");
  body.className = "widget-bottom p-0";
  
  // Create the scroll container
  const scrollContainer = document.createElement("div");
  scrollContainer.setAttribute("dir", "ltr");
  scrollContainer.className = "relative overflow-hidden pl-1";
  scrollContainer.style.position = "relative";
  scrollContainer.style.height = "140px";
  
  const viewport = document.createElement("div");
  viewport.className = "h-full w-[calc(100%-12px)]";
  viewport.style.overflow = "hidden scroll";
  
  const tableDiv = document.createElement("div");
  tableDiv.style.minWidth = "100%";
  tableDiv.style.display = "table";
  
  const inventoryContainer = document.createElement("div");
  inventoryContainer.className = "container-inventory-[auto-fit] pb-0 pl-0";
  inventoryContainer.id = "tick-inventory-container";
  
  // Add tick items to the inventory container
  if (tickHistory.length > 0) {
    tickHistory.slice(0, config.maxEntries).forEach(tickData => {
      const tickItem = createTickItem(tickData);
      inventoryContainer.appendChild(tickItem);
    });
  } else {
    // Show a message if no tick data is available
    const noDataMsg = document.createElement("div");
    noDataMsg.className = "text-center p-2 text-whiteDark/60";
    noDataMsg.textContent = t('mods.tickTracker.noDataMessage');
    inventoryContainer.appendChild(noDataMsg);
  }
  
  tableDiv.appendChild(inventoryContainer);
  viewport.appendChild(tableDiv);
  scrollContainer.appendChild(viewport);
  body.appendChild(scrollContainer);
  tickSection.appendChild(body);
  
  // Append the widget to the target container
  autoplayContainer.appendChild(tickSection);
  
  return tickSection;
}

// Create an item to display tick information
function createTickItem(tickData) {
  const button = document.createElement("button");
  button.className = "focus-style-visible animate-in fade-in active:opacity-70";
  
  // Calculate milliseconds from ticks
  const milliseconds = tickData.ticks * TICK_MS;
  
  // Format tooltip based on grade, completion and seed
  let tooltipText = `${tickData.ticks} ticks`;
  if (config.showMilliseconds) {
    tooltipText += ` = ${window.BestiaryModAPI.i18n.formatNumber(Math.floor(milliseconds))} ${t('mods.tickTracker.millisecondsSuffix')}`;
  }
  if (tickData.grade) {
    tooltipText += `\nGrade: ${tickData.grade}`;
  }
  tooltipText += `\n${tickData.completed ? t('mods.tickTracker.completed') : t('mods.tickTracker.failed')}`;
  
  // Add seed information if available
  if (tickData.seed !== undefined) {
    tooltipText += `\nSeed: ${tickData.seed}`;
  }
  
  button.setAttribute("title", tooltipText);
  
  // Add click handler to copy seed value instead of tick value
  button.addEventListener('click', () => {
    // Determine what to copy - seed if available, otherwise ticks
    const valueToCopy = tickData.seed !== undefined ? tickData.seed.toString() : tickData.ticks.toString();
    const labelText = tickData.seed !== undefined ? 'seed' : 'ticks';
    
    const success = copyToClipboard(valueToCopy);
    if (success) {
      api.ui.components.createModal({
        title: t('common.copied'),
        content: t('mods.tickTracker.copiedContent').replace('{label}', labelText).replace('{value}', valueToCopy),
        buttons: [{ text: 'OK', primary: true }]
      });
    }
  });
  
  // Create the slot container
  const slotDiv = document.createElement("div");
  slotDiv.setAttribute("data-hoverable", "false");
  slotDiv.setAttribute("data-highlighted", "false");
  slotDiv.setAttribute("data-disabled", "false");
  slotDiv.className = "container-slot surface-darker";
  
  // Inner container for icon and text
  const innerDiv = document.createElement("div");
  innerDiv.className = "has-rarity relative grid h-full place-items-center";
  
  // Add icon based on completion status
  const iconImg = document.createElement("img");
  iconImg.src = tickData.completed ? 
    "https://bestiaryarena.com/assets/icons/attackdamage.png" : 
    "https://bestiaryarena.com/assets/icons/abilitypower.png";
  iconImg.className = "pixelated";
  iconImg.style.width = "32px";
  iconImg.style.height = "32px";
  innerDiv.appendChild(iconImg);
  
  // Add colorful border based on grade
  let borderColor = "#999"; // Default gray
  if (tickData.grade) {
    if (tickData.grade === 'S+') borderColor = "#FFD700"; // Gold
    else if (tickData.grade === 'S') borderColor = "#C0C0C0"; // Silver
    else if (tickData.grade === 'A') borderColor = "#2ecc71"; // Green
    else if (tickData.grade === 'B') borderColor = "#3498db"; // Blue
    else if (tickData.grade === 'C') borderColor = "#9b59b6"; // Purple
    else if (tickData.grade === 'D') borderColor = "#f39c12"; // Orange
    else if (tickData.grade === 'F') borderColor = "#e74c3c"; // Red
  } else {
    // If no grade, use color based on completion
    borderColor = tickData.completed ? "#2ecc71" : "#e74c3c";
  }
  
  slotDiv.style.boxShadow = `inset 0 0 0 1px ${borderColor}`;
  
  // Add tick text
  const tickTextContainer = document.createElement("div");
  tickTextContainer.className = "revert-pixel-font-spacing pointer-events-none absolute bottom-[3px] right-px flex h-2.5";
  
  const tickText = document.createElement("span");
  tickText.className = "relative";
  tickText.setAttribute("translate", "no");
  tickText.style.lineHeight = "1";
  tickText.style.fontSize = "10px";
  tickText.style.fontWeight = "bold";
  tickText.style.color = "white";
  tickText.style.textShadow = "0px 0px 1px #000, -1px 0 black, 0 1px black, 1px 0 black, 0 -1px black";
  tickText.textContent = tickData.ticks;
  
  tickTextContainer.appendChild(tickText);
  innerDiv.appendChild(tickTextContainer);
  slotDiv.appendChild(innerDiv);
  button.appendChild(slotDiv);
  
  return button;
}

// Update the tick widget with current data
function updateTickWidget() {
  const container = document.getElementById('tick-inventory-container');
  if (!container) return;
  
  // Clear existing items
  container.innerHTML = '';
  
  // Add tick items
  if (tickHistory.length > 0) {
    tickHistory.slice(0, config.maxEntries).forEach(tickData => {
      const tickItem = createTickItem(tickData);
      container.appendChild(tickItem);
    });
  } else {
    // Show a message if no tick data is available
    const noDataMsg = document.createElement("div");
    noDataMsg.className = "text-center p-2 text-whiteDark/60";
    noDataMsg.textContent = t('mods.tickTracker.noDataMessage');
    container.appendChild(noDataMsg);
  }
}

// Start tracking game ticks
function startTracking() {
  if (!isTracking) {
    console.log(LOG_PREFIX, 'Starting tick tracking...');
    isTracking = true;
  } else {
    console.log(LOG_PREFIX, 'Tracking already active, ensuring observer is set up...');
  }
  
  try {
    // Always ensure we have the newGame listener after reloads
    if (!newGameListenerRegistered) {
      // Listen for new game events to subscribe to onGameEnd
      globalThis.state.board.on('newGame', (event) => {
        // Skip if tracking is disabled at the moment
        if (!isTracking) return;

        console.log(LOG_PREFIX, 'New game event detected');
      
      const world = event.world;
      if (world && world.onGameEnd && typeof world.onGameEnd.subscribe === 'function') {
        // Clean up any existing subscription (may be a bare fn or an { unsubscribe } object)
        if (onGameEndUnsubscribe) {
          try {
            if (typeof onGameEndUnsubscribe === 'function') onGameEndUnsubscribe();
            else if (typeof onGameEndUnsubscribe.unsubscribe === 'function') onGameEndUnsubscribe.unsubscribe();
          } catch (e) {
            console.error('Error unsubscribing from previous game:', e);
          }
          onGameEndUnsubscribe = null;
        }
        
        // Subscribe to game end event
          onGameEndUnsubscribe = world.onGameEnd.subscribe((winner) => {
            console.log(LOG_PREFIX, `Game ended with winner: ${winner}`);
          
          try {
            // Get current tick count from tick engine
            const currentTick = world.tickEngine.getCurrentTick();
              console.log(LOG_PREFIX, `Game ended with ${currentTick} ticks`);
            
            // Get seed from RNG
            const seed = world.RNG.seed;
              console.log(LOG_PREFIX, `Game seed: ${seed}`);
            
            // Get grade if available (may not be in all game modes)
            let grade = null;
            let rankPoints = null;
            
            try {
              const timerContext = globalThis.state.gameTimer.getSnapshot().context;
              grade = timerContext.readableGrade;
              rankPoints = timerContext.rankPoints;
            } catch (e) {
                console.log(LOG_PREFIX, 'Could not get grade from gameTimer:', e);
            }
            
            // Record the tick data
            const tickData = {
              timestamp: Date.now(),
              ticks: currentTick,
              grade: grade,
              rankPoints: rankPoints,
              completed: winner === 'nonVillains', // 'nonVillains' means player won
              seed: seed // Store the seed
            };
            
            // Add to history (at the beginning)
            tickHistory.unshift(tickData);
            
            // Trim history if it exceeds max entries
            if (tickHistory.length > config.maxEntries * 2) {
              tickHistory = tickHistory.slice(0, config.maxEntries * 2);
            }
            
            // Save tick history to config
            saveTickHistory();
            
            // Update widget if it exists
            updateTickWidget();
            
            // Clean up subscription
            onGameEndUnsubscribe();
            onGameEndUnsubscribe = null;
          } catch (error) {
            console.error(LOG_PREFIX, 'Error processing game end:', error);
          }
        });
      }
      });
      newGameListenerRegistered = true;
    }
    
    // Always set up the widget observer (needed on reload even if already tracking)
    setupWidgetObserver();
  } catch (error) {
    console.error(LOG_PREFIX, 'Error setting up tick tracking:', error);
    isTracking = false;
  }
}

// Stop tracking game ticks
function stopTracking() {
  if (!isTracking) {
    return;
  }
  
  isTracking = false;
  
  // Clean up game end subscription if exists
  if (onGameEndUnsubscribe) {
    try {
      onGameEndUnsubscribe();
    } catch (e) {
      console.error(LOG_PREFIX, 'Error unsubscribing from game end:', e);
    }
    onGameEndUnsubscribe = null;
  }
  
  // Stop widget observer
  if (widgetObserver) {
    widgetObserver.disconnect();
    widgetObserver = null;
  }
  
  // Remove widget if exists
  removeWidget();
  
  console.log(LOG_PREFIX, 'Tick tracking stopped');
}

// Toggle tick tracking
function toggleTracking() {
  config.enabled = !config.enabled;
  
  // Update the button appearance
  api.ui.updateButton(BUTTON_ID, {
    primary: config.enabled,
    text: t('mods.tickTracker.buttonText')
  });
  
  // Start or stop tracking
  if (config.enabled) {
    startTracking();
  } else {
    stopTracking();
  }
  
  // Save configuration to localStorage and mod loader
  saveConfigToStorage(config);
  api.service.updateScriptConfig(context.hash, config);
}

// Save tick history to config
function saveTickHistory() {
  // Only save the last config.maxEntries entries
  const historyToSave = tickHistory.slice(0, config.maxEntries);
  
  // Update config
  config.tickHistory = historyToSave;
  
  // Save configuration
  api.service.updateScriptConfig(context.hash, config);
}

// Load tick history from config
function loadTickHistory() {
  if (config.tickHistory && Array.isArray(config.tickHistory)) {
    tickHistory = config.tickHistory;
    console.log(LOG_PREFIX, `Loaded ${tickHistory.length} tick history entries`);
  }
}

// Create or update the widget
function createOrUpdateWidget() {
  if (!config.enabled) return;
  
  // Only create if autoplay widget is visible
  activeWidget = createTickWidget();
  
  if (activeWidget) {
    updateTickWidget();
  }
}

// Remove the widget
function removeWidget() {
  const widget = document.getElementById(WIDGET_ID);
  if (widget) {
    widget.remove();
    activeWidget = null;
  }
}

// Create the configuration panel
function createConfigPanel() {
  const field = (tag, props) => Object.assign(document.createElement(tag), props);
  const checkbox = (id, checked) => field('input', { type: 'checkbox', id, checked: !!checked });
  const content = document.createElement('div');
  const section = (titleKey, sectionId) => api.ui.createConfigSection({ title: t(titleKey), sectionId, parent: content }).body;
  const row = (parent, labelKey, control) => api.ui.createConfigRow({ label: t(labelKey), controls: [control], parent });

  const generalBody = section('mods.tickTracker.sectionGeneral', 'general');
  row(generalBody, 'mods.tickTracker.enabledLabel', checkbox('enabled-input', config.enabled));
  row(generalBody, 'mods.tickTracker.showMillisecondsLabel', checkbox('ms-input', config.showMilliseconds));

  const historyBody = section('mods.tickTracker.sectionHistory', 'history');
  row(historyBody, 'mods.tickTracker.maxEntriesLabel',
    field('input', { type: 'number', id: 'max-entries-input', min: 1, max: 100, value: config.maxEntries }));

  // Create the config panel
  return api.ui.createConfigPanel({
    id: CONFIG_PANEL_ID,
    title: t('mods.tickTracker.configTitle'),
    modId: MOD_ID,
    content: content,
    buttons: [{ text: t('common.close') }],
    footerNote: t('common.settingsAutoSave'),
    onOpen: () => {
      // The mod bar button also switches tracking on and off
      document.getElementById('enabled-input').checked = config.enabled;
      document.getElementById('max-entries-input').value = config.maxEntries;
      document.getElementById('ms-input').checked = config.showMilliseconds;
    },
    onChange: (field) => {
      if (field.id === 'enabled-input') {
        toggleTracking(); // also saves
        return;
      }
      config.maxEntries = parseInt(document.getElementById('max-entries-input').value, 10);
      config.showMilliseconds = document.getElementById('ms-input').checked;
      saveConfigToStorage(config);
      api.service.updateScriptConfig(context.hash, config);
      if (activeWidget) updateTickWidget();
    }
  });
}

// Set up a MutationObserver to detect when we can add our widget
function setupWidgetObserver() {
  // Skip if already tracking or disabled
  if (!config.enabled || widgetObserver) return;
  
  // Check immediately first
  const autoplayContainer = document.querySelector(".widget-bottom[data-minimized='false']");
  if (autoplayContainer && !document.getElementById(WIDGET_ID)) {
    createOrUpdateWidget();
  }
  
  // Set up observer to add widget when autoplay UI appears
  widgetObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === 'childList' || mutation.type === 'attributes') {
        const autoplayContainer = document.querySelector(".widget-bottom[data-minimized='false']");
        
        if (autoplayContainer && !document.getElementById(WIDGET_ID)) {
          console.log(LOG_PREFIX, 'Autoplay container detected, adding widget');
          createOrUpdateWidget();
        } else if (!autoplayContainer && document.getElementById(WIDGET_ID)) {
          console.log(LOG_PREFIX, 'Autoplay container removed, removing widget');
          removeWidget();
        }
      }
    }
  });
  
  // Observe the document for changes to track when autoplay UI appears/disappears
  widgetObserver.observe(document.body, { 
    childList: true, 
    subtree: true, 
    attributes: true,
    attributeFilter: ['data-minimized'] 
  });
  
  console.log(LOG_PREFIX, 'Widget observer set up');
}

// Initialize the mod
function init() {
  
  // Load saved tick history
  loadTickHistory();
  
  // Add the main button
  api.ui.addButton({
    id: BUTTON_ID,
    text: t('mods.tickTracker.buttonText'),
    modId: MOD_ID,
    tooltip: t('mods.tickTracker.buttonTooltip'),
    primary: config.enabled,
    onClick: toggleTracking
  });
  
  // Add the configuration button
  api.ui.addButton({
    id: CONFIG_BUTTON_ID,
    text: t('mods.tickTracker.configButtonText'),
    icon: '⚙️',
    modId: MOD_ID,
    tooltip: t('mods.tickTracker.configButtonTooltip'),
    onClick: () => api.ui.toggleConfigPanel(CONFIG_PANEL_ID)
  });
  
  // Create the configuration panel
  createConfigPanel();
  
  // Start tracking if enabled
  if (config.enabled) {
    startTracking();
    // Also try to create widget immediately if autoplay container is already visible
    setTimeout(() => {
      if (config.enabled && !document.getElementById(WIDGET_ID)) {
        createOrUpdateWidget();
      }
    }, 2000); // Wait 2 seconds for page to fully load
  }
  
  console.log(LOG_PREFIX, 'Initialized');
}

// Initialize the mod
init();

// Export functionality
context.exports = {
  toggleTracking: toggleTracking,
  resetHistory: () => {
    tickHistory = [];
    updateTickWidget();
    saveTickHistory();
  },
  updateConfig: (newConfig) => {
    Object.assign(config, newConfig);
    api.service.updateScriptConfig(context.hash, config);
  }
};

// Cleanup function for Tick Tracker mod (exposed for mod system)
context.exports.cleanup = function() {
  console.log('[Tick Tracker] Running cleanup...');
  
  // Stop tracking
  isTracking = false;
  
  // Clear tick history
  tickHistory = [];
  
  // Unsubscribe from game end events (world.onGameEnd.subscribe() may return a bare
  // function or an { unsubscribe } object).
  if (onGameEndUnsubscribe) {
    try {
      if (typeof onGameEndUnsubscribe === 'function') onGameEndUnsubscribe();
      else if (typeof onGameEndUnsubscribe.unsubscribe === 'function') onGameEndUnsubscribe.unsubscribe();
    } catch (_) { /* ignore */ }
    onGameEndUnsubscribe = null;
  }
  
  // Remove widget observer
  if (widgetObserver) {
    widgetObserver.disconnect();
    widgetObserver = null;
  }
  
  // Remove active widget
  if (activeWidget) {
    activeWidget.remove();
    activeWidget = null;
  }

  api.ui.removeConfigPanel(CONFIG_PANEL_ID);
  
  // Clear any cached data
  if (typeof window.tickTrackerState !== 'undefined') {
    delete window.tickTrackerState;
  }
  
  console.log('[Tick Tracker] Cleanup completed');
}; 
