// Custom Display Mod for Bestiary Arena

// Configuration with defaults
const defaultConfig = {
  // Performance/Lite Mode settings
  performance: {
    enabled: false,
    showNames: true,
    showHP: true,
    showHitboxes: true,
    showWalkablePaths: true,
    tileColor: '#333333',
    hitboxColor: 'rgba(255, 0, 0, 0.3)',
    walkableColor: 'rgba(0, 255, 0, 0.3)'
  },
  // Map Grid settings
  mapGrid: {
    enabled: false,
    color: 'rgba(0, 255, 170, 0.7)',
    labelColor: '#00ff99',
    borderThickness: 1,
    fontSize: 12
  }
};

// Initialize with saved config or defaults
const config = Object.assign({}, defaultConfig, context.config);

// Constants
const MOD_ID = 'custom-display';
const PERF_TOGGLE_ID = `${MOD_ID}-perf-toggle`;
const GRID_TOGGLE_ID = `${MOD_ID}-grid-toggle`;
const CONFIG_BUTTON_ID = `${MOD_ID}-config-button`;
const CONFIG_PANEL_ID = `${MOD_ID}-config-panel`;
const PERF_STYLE_ID = `${MOD_ID}-perf-styles`;
const HITBOX_OVERLAY_ID = `${MOD_ID}-hitbox-overlay`;
const GRID_OVERLAY_ID = `${MOD_ID}-grid-overlay`;

// State tracking variables
let gameStateSubscription = null;
let boardStateSubscription = null;
let lastGameStarted = false;
let gridOverlay = null;
let powerSavingSuppressed = false;
let performanceModeTilesRetryObserver = null;
let performanceModeTilesRetryTimer = null;

function isPowerSavingBoardActive() {
  return !!document.getElementById('autoplay-goblin');
}

function cancelPerformanceModeTilesRetry() {
  if (performanceModeTilesRetryObserver) {
    try {
      performanceModeTilesRetryObserver.disconnect();
    } catch (_) {}
    performanceModeTilesRetryObserver = null;
  }
  if (performanceModeTilesRetryTimer) {
    clearTimeout(performanceModeTilesRetryTimer);
    performanceModeTilesRetryTimer = null;
  }
}

function schedulePerformanceModeWhenTilesReady() {
  if (powerSavingSuppressed || !config.performance.enabled) return;
  if (document.getElementById('tiles') && !isPowerSavingBoardActive()) {
    applyPerformanceMode(true);
    return;
  }

  cancelPerformanceModeTilesRetry();
  const watchRoot = document.getElementById('viewport') || document.body;
  performanceModeTilesRetryObserver = new MutationObserver(() => {
    if (powerSavingSuppressed || !config.performance.enabled) {
      cancelPerformanceModeTilesRetry();
      return;
    }
    if (isPowerSavingBoardActive() || !document.getElementById('tiles')) {
      return;
    }
    cancelPerformanceModeTilesRetry();
    performanceModeTilesRetryTimer = setTimeout(() => {
      performanceModeTilesRetryTimer = null;
      if (powerSavingSuppressed || !config.performance.enabled) return;
      if (isPowerSavingBoardActive() || !document.getElementById('tiles')) {
        schedulePerformanceModeWhenTilesReady();
        return;
      }
      applyPerformanceMode(true);
    }, 100);
  });
  performanceModeTilesRetryObserver.observe(watchRoot, { childList: true, subtree: true });
}

// Translations
// Use shared translation system via API
const t = (key, params) => api.i18n.t(key, params);

// PERFORMANCE MODE FUNCTIONALITY (FORMER LITE MODE)

// Set up game state monitoring
function monitorGameState() {
  // Clean up existing subscriptions
  if (gameStateSubscription) {
    gameStateSubscription.unsubscribe();
    gameStateSubscription = null;
  }

  if (boardStateSubscription) {
    boardStateSubscription.unsubscribe();
    boardStateSubscription = null;
  }

  // Disconnect the previous viewport observer too — this function can run more than
  // once, and without this each call orphaned a live #viewport-subtree MutationObserver.
  if (window._performanceModeDomObserver) {
    try { window._performanceModeDomObserver.disconnect(); } catch (_) { /* ignore */ }
    window._performanceModeDomObserver = null;
  }

  try {
    // Monitor board state changes
    if (globalThis.state && globalThis.state.board) {
      boardStateSubscription = globalThis.state.board.subscribe((state) => {
        if (!config.performance.enabled) return;
        
        const currentGameStarted = state.context.gameStarted;
        
        // If game state changed, reapply performance mode
        if (currentGameStarted !== lastGameStarted) {
          console.log(`Game state changed: ${lastGameStarted} -> ${currentGameStarted}`);
          lastGameStarted = currentGameStarted;
          
          // Small delay to let the game update the DOM
          setTimeout(() => {
            reapplyPerformanceMode();
          }, 100);
        }
      });
      
      // Also listen for new game events
      globalThis.state.board.on('newGame', (event) => {
        if (!config.performance.enabled) return;
        console.log('New game detected, reapplying performance mode');
        
        // Small delay to let the game update the DOM
        setTimeout(() => {
          reapplyPerformanceMode();
        }, 100);
      });
    }
    
    // Set up a MutationObserver to watch for DOM changes
    const viewportObserver = new MutationObserver((mutations) => {
      if (!config.performance.enabled) return;
      
      let needsReapply = false;
      
      // Check if any tile-index or sprite elements were added
      for (const mutation of mutations) {
        if (mutation.type === 'childList' && mutation.addedNodes.length) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === 1) { // Element node
              // Check if it's a tile-index or contains sprite elements
              if (node.id && node.id.startsWith('tile-index-')) {
                needsReapply = true;
                break;
              }
              
              // Check for added sprites
              if (node.querySelector && node.querySelector('.sprite')) {
                needsReapply = true;
                break;
              }
            }
          }
        }
        
        if (needsReapply) break;
      }
      
      if (needsReapply) {
        console.log('DOM changes detected, reapplying performance mode');
        reapplyPerformanceMode();
      }
    });
    
    // Start observing the viewport
    const viewport = document.getElementById('viewport');
    if (viewport) {
      viewportObserver.observe(viewport, {
        childList: true,
        subtree: true
      });
      
      // Store the observer for cleanup
      window._performanceModeDomObserver = viewportObserver;
    }
    
  } catch (error) {
    console.error('Error setting up game state monitoring:', error);
  }
}

// Function to reapply performance mode
function reapplyPerformanceMode() {
  if (powerSavingSuppressed || !config.performance.enabled) return;
  // No board tiles during power-saving Autoplaying screen — retry when battlefield returns
  if (isPowerSavingBoardActive() || !document.getElementById('tiles')) {
    schedulePerformanceModeWhenTilesReady();
    return;
  }
  
  // Cleanup first to avoid duplicate elements
  cleanupOverlayElements();
  
  // Apply base styles
  applyBaseStyles();
  
  // Apply hitbox and walkable path overlays
  if (config.performance.showHitboxes || config.performance.showWalkablePaths) {
    createHitboxOverlay();
  }
}

// Function to apply the base style changes
function applyBaseStyles() {
  // Remove any existing style element
  const existingStyle = document.getElementById(PERF_STYLE_ID);
  if (existingStyle) {
    existingStyle.remove();
  }
  
  // Create the style element
  const styleElement = document.createElement('style');
  styleElement.id = PERF_STYLE_ID;
  
  // Base styles to hide images and set background colors
  let css = `
    /* Hide all sprite images while keeping the elements */
    #viewport .sprite img.spritesheet {
      opacity: 0 !important;
    }
    
    /* Set background color for tiles */
    #viewport #tiles .sprite.item {
      background-color: ${config.performance.tileColor} !important;
      border: 1px solid rgba(255, 255, 255, 0.2) !important;
    }
    
    /* Hide character sprites but keep button functionality */
    #viewport button .sprite.item {
      background-color: transparent !important;
      border: 1px solid rgba(255, 255, 255, 0.2) !important;
    }
    
    /* Hitbox overlay styling */
    .custom-display-tile-overlay {
      position: absolute;
      width: calc(32px * var(--zoomFactor));
      height: calc(32px * var(--zoomFactor));
      pointer-events: none;
    }
    
    .custom-display-hitbox {
      background-color: ${config.performance.hitboxColor};
    }
    
    .custom-display-walkable {
      background-color: ${config.performance.walkableColor};
    }
  `;
  
  // Hide names if configured
  if (!config.performance.showNames) {
    css += `
      #viewport .pointer-events-none.absolute.flex.w-\\[192px\\].flex-col.items-center span {
        display: none !important;
      }
    `;
  }
  
  // Hide HP bars if configured
  if (!config.performance.showHP) {
    css += `
      #viewport .pointer-events-none.absolute.flex.w-\\[192px\\].flex-col.items-center .h-1.w-full {
        display: none !important;
      }
    `;
  }
  
  styleElement.textContent = css;
  document.head.appendChild(styleElement);
}

// Create overlay to show hitboxes and walkable paths
function createHitboxOverlay() {
  try {
    if (isPowerSavingBoardActive() || !document.getElementById('tiles')) {
      return false;
    }

    // Get the room data from the game state
    const boardContext = globalThis.state?.board?.getSnapshot?.()?.context;
    if (!boardContext || !boardContext.selectedMap || !boardContext.selectedMap.selectedRoom) {
      return false;
    }
    
    const roomData = boardContext.selectedMap.selectedRoom;
    
    // Check if we have hitboxes data
    if (!roomData.file || !roomData.file.data || !roomData.file.data.hitboxes) {
      return false;
    }
    
    const hitboxes = roomData.file.data.hitboxes;
    
    // Find the tiles container - this is where we'll add our overlay elements
    const tilesContainer = document.getElementById('tiles');
    if (!tilesContainer) {
      return false;
    }
    
    // Create a wrapper container for our overlays
    const overlayContainer = document.createElement('div');
    overlayContainer.id = HITBOX_OVERLAY_ID;
    overlayContainer.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 100;
    `;
    
    // Process each tile element
    const tileElements = document.querySelectorAll('[id^="tile-index-"]');
    tileElements.forEach(tileElement => {
      // Get the tile index from the ID
      const tileId = parseInt(tileElement.id.replace('tile-index-', ''), 10);
      
      // Skip if tileId is out of range
      if (tileId >= hitboxes.length) return;
      
      // Skip if we already processed this tile
      if (document.querySelector(`.custom-display-tile-overlay[data-tile-index="${tileId}"]`)) {
        return;
      }
      
      // Get the raw right and bottom values from the style attribute
      const style = tileElement.getAttribute('style');
      let rightValue = '';
      let bottomValue = '';
      
      // Extract the right, bottom values using regex
      const rightMatch = /right:\s*calc\(([^)]+)\)/.exec(style);
      if (rightMatch) rightValue = rightMatch[1];
      
      const bottomMatch = /bottom:\s*calc\(([^)]+)\)/.exec(style);
      if (bottomMatch) bottomValue = bottomMatch[1];
      
      // Skip if we couldn't extract the positioning
      if (!rightValue || !bottomValue) return;
      
      // Process walkable paths first (lower z-index)
      if (hitboxes[tileId] === false && config.performance.showWalkablePaths) {
        // Create overlay for walkable path
        const walkableOverlay = document.createElement('div');
        walkableOverlay.classList.add('custom-display-tile-overlay', 'custom-display-walkable');
        walkableOverlay.setAttribute('data-tile-index', tileId);
        
        // Position the walkable overlay
        walkableOverlay.style.position = 'absolute';
        walkableOverlay.style.right = `calc(${rightValue})`;
        walkableOverlay.style.bottom = `calc(${bottomValue})`;
        walkableOverlay.style.width = `calc(32px * var(--zoomFactor))`;
        walkableOverlay.style.height = `calc(32px * var(--zoomFactor))`;
        walkableOverlay.style.zIndex = '110'; // Lower than hitboxes
        
        // Add to the overlay container
        overlayContainer.appendChild(walkableOverlay);
      }
      
      // Then process hitboxes (higher z-index)
      if (hitboxes[tileId] === true && config.performance.showHitboxes) {
        // Create overlay for hitbox
        const hitboxOverlay = document.createElement('div');
        hitboxOverlay.classList.add('custom-display-tile-overlay', 'custom-display-hitbox');
        hitboxOverlay.setAttribute('data-tile-index', tileId);
        
        // Position the hitbox overlay
        hitboxOverlay.style.position = 'absolute';
        hitboxOverlay.style.right = `calc(${rightValue})`;
        hitboxOverlay.style.bottom = `calc(${bottomValue})`;
        hitboxOverlay.style.width = `calc(32px * var(--zoomFactor))`;
        hitboxOverlay.style.height = `calc(32px * var(--zoomFactor))`;
        hitboxOverlay.style.zIndex = '120'; // Higher than walkable paths
        
        // Add to the overlay container
        overlayContainer.appendChild(hitboxOverlay);
      }
    });
    
    // Add the overlay container to the document
    tilesContainer.appendChild(overlayContainer);
    return true;
    
  } catch (error) {
    console.error('Error creating hitbox overlay:', error);
    return false;
  }
}

// Function to clean up overlay elements
function cleanupOverlayElements() {
  // Remove the overlay container
  const overlayContainer = document.getElementById(HITBOX_OVERLAY_ID);
  if (overlayContainer) {
    overlayContainer.remove();
  }
  
  // Remove any stray overlay elements 
  const overlayElements = document.querySelectorAll('.custom-display-tile-overlay');
  overlayElements.forEach(el => el.remove());
}

// Function to clean up when disabling performance mode
function cleanupPerformanceMode() {
  // Remove the style element
  const styleElement = document.getElementById(PERF_STYLE_ID);
  if (styleElement) {
    styleElement.remove();
  }
  
  // Clean up overlay elements
  cleanupOverlayElements();
  
  // Disconnect the observer if it exists
  if (window._performanceModeDomObserver) {
    window._performanceModeDomObserver.disconnect();
    window._performanceModeDomObserver = null;
  }
  
  // Unsubscribe from state monitoring
  if (gameStateSubscription) {
    gameStateSubscription.unsubscribe();
    gameStateSubscription = null;
  }
  
  if (boardStateSubscription) {
    boardStateSubscription.unsubscribe();
    boardStateSubscription = null;
  }
}

// Toggle performance mode on/off
function togglePerformanceMode() {
  config.performance.enabled = !config.performance.enabled;
  
  // Save the configuration
  api.service.updateScriptConfig(context.hash, config);
  
  // Apply or remove performance mode
  if (config.performance.enabled && !powerSavingSuppressed) {
    applyPerformanceMode(true);
  } else {
    cleanupPerformanceMode();
  }
  
  // Update the button
  updatePerformanceButton();
}

// Update the toggle button text and style
function updatePerformanceButton() {
  const visuallyActive = config.performance.enabled && !powerSavingSuppressed;
  api.ui.updateButton(PERF_TOGGLE_ID, {
    text: t('mods.customDisplay.perfSectionTitle'),
    primary: visuallyActive,
    tooltip: visuallyActive ? t('mods.customDisplay.perfButtonTooltipEnabled') : t('mods.customDisplay.perfButtonTooltipDisabled')
  });
}

function updateGridButton() {
  const visuallyActive = config.mapGrid.enabled && !powerSavingSuppressed;
  api.ui.updateButton(GRID_TOGGLE_ID, {
    text: t('mods.customDisplay.gridButtonText'),
    primary: visuallyActive,
    tooltip: visuallyActive ? t('mods.customDisplay.gridButtonTooltipEnabled') : t('mods.customDisplay.gridButtonTooltipDisabled')
  });
}

// Apply the performance mode
function applyPerformanceMode(enabled) {
  if (!enabled || powerSavingSuppressed) {
    // If disabled, clean up and return
    cleanupPerformanceMode();
    return;
  }
  
  // Apply performance mode
  reapplyPerformanceMode();
  
  // Set up state monitoring
  monitorGameState();
}

function setPowerSavingSuppressed(suppressed) {
  const next = suppressed === true;
  if (powerSavingSuppressed === next) {
    return;
  }
  powerSavingSuppressed = next;

  if (powerSavingSuppressed) {
    console.log('[Custom Display] Suppressed for power saving mode');
    cancelPerformanceModeTilesRetry();
    cleanupPerformanceMode();
    cleanupGrid();
    updatePerformanceButton();
    updateGridButton();
    return;
  }

  console.log('[Custom Display] Restored after power saving mode');
  if (config.performance.enabled) {
    if (isPowerSavingBoardActive() || !document.getElementById('tiles')) {
      schedulePerformanceModeWhenTilesReady();
    } else {
      applyPerformanceMode(true);
    }
  }
  if (config.mapGrid.enabled) {
    if (!isPowerSavingBoardActive()) {
      gridOverlay = createGridOverlay();
    }
  }
  updatePerformanceButton();
  updateGridButton();
}

function onPowerSavingModeChanged(event) {
  setPowerSavingSuppressed(!!event?.detail?.enabled);
}

// GRID MODE FUNCTIONALITY (FORMER TOGGLE MAP GRID)

// Create and display grid overlay
function createGridOverlay() {
    // Remove existing overlay if present
    const existingOverlay = document.getElementById(GRID_OVERLAY_ID);
    if (existingOverlay) existingOverlay.remove();

    // Create overlay container
    const overlay = document.createElement('div');
    overlay.id = GRID_OVERLAY_ID;
    overlay.style.cssText = `
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 9999;
    `;

    // Create styles for tile labels
    const style = document.createElement('style');
    style.id = `${GRID_OVERLAY_ID}-style`;
    style.textContent = `
        .tile-label {
            position: absolute;
            display: flex;
            align-items: center;
            justify-content: center;
            width: calc(32px * var(--zoomFactor));
            height: calc(32px * var(--zoomFactor));
            border: ${config.mapGrid.borderThickness}px solid rgba(255, 255, 255, 0.5);
            background-color: rgba(0, 0, 0, 0.5);
            color: ${config.mapGrid.labelColor};
            text-shadow: 0 0 5px ${config.mapGrid.labelColor}, 0 0 10px ${config.mapGrid.labelColor}99;
            font-family: "Press Start 2P", "VT323", monospace;
            font-size: calc(${config.mapGrid.fontSize}px * var(--zoomFactor));
            z-index: 10000;
            pointer-events: none;
            text-align: center;
            transform: translate(-50%, -50%);
            box-shadow: 0 0 10px ${config.mapGrid.color};
            border-radius: 3px;
            overflow: hidden;
        }
    `;
    document.head.appendChild(style);

    // Find all tiles
    const tiles = document.querySelectorAll('[id^="tile-index-"]');

    // For each tile, create a label
    tiles.forEach(tile => {
        const tileId = tile.id.replace('tile-index-', '');

        // Create label
        const label = document.createElement('div');
        label.className = 'tile-label';
        label.textContent = tileId;

        // Position at center of tile using computed position
        const computedStyle = window.getComputedStyle(tile);
        const right = computedStyle.right;
        const bottom = computedStyle.bottom;

        // Extract values and convert to center position
        const rightValue = parseFloat(right);
        const bottomValue = parseFloat(bottom);

        // Set position based on the right/bottom values
        label.style.right = `calc(${rightValue}px - (16px * var(--zoomFactor)))`;
        label.style.bottom = `calc(${bottomValue}px - (16px * var(--zoomFactor)))`;

        overlay.appendChild(label);
    });

    // Add overlay to the game container
    const container = document.getElementById('background-scene') || document.getElementById('game-container') || document.body;
    container.appendChild(overlay);

    return overlay;
}

// Toggle grid visibility
function toggleGrid() {
    config.mapGrid.enabled = !config.mapGrid.enabled;

    if (config.mapGrid.enabled && !powerSavingSuppressed) {
        gridOverlay = createGridOverlay();
    } else {
        cleanupGrid();
    }

    // Save config
    api.service.updateScriptConfig(context.hash, config);
    updateGridButton();
}

// Clean up grid overlay
function cleanupGrid() {
    if (gridOverlay) {
        gridOverlay.remove();
        gridOverlay = null;
    }
    
    const gridStyle = document.getElementById(`${GRID_OVERLAY_ID}-style`);
    if (gridStyle) {
        gridStyle.remove();
    }
}

// UI COMPONENTS AND INITIALIZATION

// Create the configuration panel UI
function createConfigPanel() {
  const field = (tag, props) => Object.assign(document.createElement(tag), props);
  const checkbox = (id, checked) => field('input', { type: 'checkbox', id, checked: !!checked });
  const color = (id, value) => field('input', { type: 'color', id, value });
  const content = document.createElement('div');
  const section = (titleKey, sectionId) => api.ui.createConfigSection({ title: t(titleKey), sectionId, parent: content }).body;
  const row = (parent, labelKey, ...controls) => api.ui.createConfigRow({ label: t(labelKey), controls, parent });

  const perfBody = section('mods.customDisplay.perfSectionTitle', 'performance');
  row(perfBody, 'mods.customDisplay.showNamesLabel', checkbox('names-input', config.performance.showNames));
  row(perfBody, 'mods.customDisplay.showHPLabel', checkbox('hp-input', config.performance.showHP));
  row(perfBody, 'mods.customDisplay.showHitboxesLabel', checkbox('hitbox-input', config.performance.showHitboxes));
  row(perfBody, 'mods.customDisplay.showWalkablePathsLabel', checkbox('walkable-input', config.performance.showWalkablePaths));
  row(perfBody, 'mods.customDisplay.tileColorLabel', color('color-input', config.performance.tileColor));
  // Color inputs hold no transparency: saved values are #rrggbbaa, the defaults rgba().
  const baseColor = (value, fallback) => /^#[0-9a-f]{6}/i.exec(value)?.[0] ?? fallback;
  row(perfBody, 'mods.customDisplay.hitboxColorLabel', color('hitbox-color-input', baseColor(config.performance.hitboxColor, '#ff0000')));
  row(perfBody, 'mods.customDisplay.walkableColorLabel', color('walkable-color-input', baseColor(config.performance.walkableColor, '#00ff00')));

  const gridBody = section('mods.customDisplay.gridSectionTitle', 'map-grid');
  row(gridBody, 'mods.customDisplay.labelColorLabel', color('grid-label-color', config.mapGrid.labelColor));
  row(gridBody, 'mods.customDisplay.gridColorLabel', color('grid-color', baseColor(config.mapGrid.color, '#00ffaa')));
  const fontSizeInput = field('input', { type: 'range', id: 'grid-font-size', min: '8', max: '16', value: config.mapGrid.fontSize });
  const fontSizeValue = field('span', { id: 'font-size-value', textContent: config.mapGrid.fontSize });
  fontSizeInput.addEventListener('input', () => {
    fontSizeValue.textContent = fontSizeInput.value;
  });
  row(gridBody, 'mods.customDisplay.fontSizeLabel', fontSizeInput, fontSizeValue);

  // A color keeps its saved value, transparency included, until the player picks another one
  const pickedColor = (id, saved, fallback, alpha = '') => {
    const { value } = document.getElementById(id);
    return value === baseColor(saved, fallback) ? saved : `${value}${alpha}`;
  };

  const saveSettings = () => {
    const { performance, mapGrid } = config;
    performance.showNames = document.getElementById('names-input').checked;
    performance.showHP = document.getElementById('hp-input').checked;
    performance.showHitboxes = document.getElementById('hitbox-input').checked;
    performance.showWalkablePaths = document.getElementById('walkable-input').checked;
    performance.tileColor = document.getElementById('color-input').value;
    // 4D = 30% opacity
    performance.hitboxColor = pickedColor('hitbox-color-input', performance.hitboxColor, '#ff0000', '4D');
    performance.walkableColor = pickedColor('walkable-color-input', performance.walkableColor, '#00ff00', '4D');
    mapGrid.labelColor = document.getElementById('grid-label-color').value;
    mapGrid.color = pickedColor('grid-color', mapGrid.color, '#00ffaa');
    mapGrid.fontSize = parseInt(fontSizeInput.value, 10);
    api.service.updateScriptConfig(context.hash, config);

    // Show the change at once
    reapplyPerformanceMode();
    if (mapGrid.enabled && gridOverlay) {
      gridOverlay.remove();
      gridOverlay = createGridOverlay();
    }
  };

  // Create and return the config panel
  return api.ui.createConfigPanel({
    id: CONFIG_PANEL_ID,
    title: t('mods.customDisplay.configButtonTooltip'),
    modId: MOD_ID,
    content: content,
    buttons: [{ text: t('common.close') }],
    footerNote: t('common.settingsAutoSave'),
    onChange: saveSettings
  });
}

// Initialize UI
function init() {

  // Add the performance mode toggle button
  api.ui.addButton({
    id: PERF_TOGGLE_ID,
    text: t('mods.customDisplay.perfSectionTitle'),
    modId: MOD_ID,
    tooltip: config.performance.enabled ? t('mods.customDisplay.perfButtonTooltipEnabled') : t('mods.customDisplay.perfButtonTooltipDisabled'),
    primary: config.performance.enabled,
    onClick: togglePerformanceMode
  });
  
  // Add the grid toggle button
  api.ui.addButton({
    id: GRID_TOGGLE_ID,
    text: t('mods.customDisplay.gridButtonText'),
    modId: MOD_ID,
    tooltip: config.mapGrid.enabled ? t('mods.customDisplay.gridButtonTooltipEnabled') : t('mods.customDisplay.gridButtonTooltipDisabled'),
    primary: config.mapGrid.enabled,
    onClick: toggleGrid
  });
  
  // Sync button visuals (respects power-saving suppression)
  setTimeout(() => {
    updatePerformanceButton();
    updateGridButton();
  }, 100);
  
  // Add the configuration button
  api.ui.addButton({
    id: CONFIG_BUTTON_ID,
    icon: '⚙️',
    modId: MOD_ID,
    tooltip: t('mods.customDisplay.configButtonTooltip'),
    onClick: () => api.ui.toggleConfigPanel(CONFIG_PANEL_ID)
  });
  
  // Create the configuration panel
  createConfigPanel();
  
  // Apply features if enabled
  if (config.performance.enabled && !powerSavingSuppressed) {
    applyPerformanceMode(true);
  }
  
  if (config.mapGrid.enabled && !powerSavingSuppressed) {
    gridOverlay = createGridOverlay();
  }

  window.addEventListener('ba-power-saving-mode-changed', onPowerSavingModeChanged);
  if (window.baPowerSavingMode?.areOverlaysSuppressed?.() ?? window.baPowerSavingMode?.isEnabled?.()) {
    setPowerSavingSuppressed(true);
  }
  
}

// Initialize the mod
init();

// Export functionality
context.exports = {
  togglePerformanceMode: togglePerformanceMode,
  toggleGrid: toggleGrid,
  reapplyPerformanceMode: reapplyPerformanceMode,
  setPowerSavingSuppressed: setPowerSavingSuppressed,
  updateConfig: (newConfig) => {
    Object.assign(config, newConfig);
    api.service.updateScriptConfig(context.hash, config);
    
    // If features are enabled, reapply with new settings
    if (config.performance.enabled && !powerSavingSuppressed) {
      reapplyPerformanceMode();
    }
    
    if (config.mapGrid.enabled && !powerSavingSuppressed) {
      if (gridOverlay) {
        gridOverlay.remove();
      }
      gridOverlay = createGridOverlay();
    }
  }
};

// Cleanup function for Custom Display mod (exposed for mod system)
context.exports.cleanup = function() {
  console.log('[Custom Display] Running cleanup...');

  window.removeEventListener('ba-power-saving-mode-changed', onPowerSavingModeChanged);
  cancelPerformanceModeTilesRetry();
  cleanupPerformanceMode();
  cleanupGrid();
  api.ui.removeConfigPanel(CONFIG_PANEL_ID);
  
  // Remove any existing overlays
  if (typeof gridOverlay !== 'undefined' && gridOverlay) {
    gridOverlay.remove();
  }
  
  // Clear any cached elements
  if (typeof performanceOverlay !== 'undefined' && performanceOverlay) {
    performanceOverlay.remove();
  }
  
  // Reset any global state
  if (typeof window.customDisplayState !== 'undefined') {
    delete window.customDisplayState;
  }
  
  console.log('[Custom Display] Cleanup completed');
}; 
