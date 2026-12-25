// =======================
// Better Forge - Super Mod
// =======================

(function() {
  // ============================================================================
  // 1. CONFIGURATION AND CONSTANTS
  // ============================================================================
  
  const defaultConfig = { enabled: true };
  const config = { ...defaultConfig, ...context?.config };

  const t = (key) => {
    const modApi = (typeof api !== 'undefined' && api) ? api : (typeof context !== 'undefined' && context && context.api) ? context.api : window.BestiaryModAPI;
    return (modApi && modApi.i18n && typeof modApi.i18n.t === 'function') ? modApi.i18n.t(key) : key;
  };
  
  const FORGE_CONFIG = {
    BUTTON_CHECK_INTERVAL: 1000,
    BUTTON_CHECK_TIMEOUT: 10000,
    LOG_AFTER_ATTEMPTS: 3,
    DISENCHANT_INTERVAL: 1000,
    FORGE_DELAY_MS: 500,
    MAX_RETRIES: 3,
    RETRY_DELAY_MS: 500
  };

  // Equipment buttons per render batch (declared up top: never in its temporal dead zone).
  const EQUIPMENT_RENDER_CHUNK_SIZE = 150;

  // getUserOwnedEquipment() cache. Same pattern as Mod_Settings' runsSiteRosterCounts and
  // Better_Setups' roster signature: the game replaces context.equips on every inventory change,
  // so reference + length equality means "unchanged". Declared up top (never in its TDZ).
  let ownedEquipmentCache = { equips: null, length: -1, list: [] };

  // Arsenal buttons by item id. Selecting/deselecting equipment re-renders the arsenal; reusing the
  // already-built button (and its portrait) makes that re-render a cheap re-append instead of ~1000
  // portrait constructions. Entries are pruned when the inventory changes and cleared on modal close.
  const equipmentButtonCache = new Map();

  // T1 equivalents of one item of the given tier (T1=1, T2=2, T3=4, ...).
  const t1ValueOf = (tier) => Math.pow(2, tier - 1);

  // Hardcoded disenchant values based on equipment tier
  const DISENCHANT_VALUES = {
    1: 25,  // Tier 1 (grey): 25 dust
    2: 40,  // Tier 2 (green): 40 dust
    3: 120, // Tier 3 (blue): 120 dust
    4: 240, // Tier 4 (purple): 240 dust
    5: 400  // Tier 5 (yellow): 400 dust
  };

  // Calculate disenchant dust based on equipment tier
  function getDisenchantDust(equipment) {
    const tier = equipment.tier || 1;
    return DISENCHANT_VALUES[tier] || DISENCHANT_VALUES[1];
  }
  
  const forgeState = {
    isDisenchanting: false,
    isDisenchantingInProgress: false,
    isConfirmationMode: false,
    escKeyHandler: null,
    disenchantInterval: null,
    progressInterval: null,
    rateLimitedEquipment: new Set(),
    rateLimitedEquipmentRetryCount: new Map(),
    // Forge state management
    isForging: false,
    isForgingInProgress: false,
    isForgeConfirmationMode: false,
    isRefreshingInventory: false, // New state for inventory refresh
    forgeInterval: null,
    forgeQueue: [],
    currentForgeStep: null,
    forgeRateLimit: {
      lastRequest: 0,
      requestCount: 0,
      maxRequests: 30,
      timeWindow: 10000 // 10 seconds
    },
    // Track highlighted equipment for forging
    highlightedEquipment: new Set(),
    // Track intermediate results during forging
    intermediateResults: new Map(),
    // Track total steps for progress bar
    totalSteps: 0,
    completedSteps: 0,
    // Track if we're on the final step
    isFinalStep: false,
    // Track cumulative dust change during forging to prevent race conditions
    cumulativeDustChange: 0,
    // Track selected equipment filter for col1
    selectedEquipmentFilter: null,
    // Track global search term across tabs
    globalSearchTerm: '',
    // Track global type filter across tabs (All, Type, T1–T5)
    globalTypeFilter: 'all'
  };

  // ============================================================================
  // 1.1. CENTRALIZED EVENT LISTENER MANAGEMENT
  // ============================================================================
  
  const eventManager = {
    listeners: new Map(),
    
    add(element, event, handler, options = {}) {
      const key = `${element.uid || Math.random()}-${event}`;
      this.listeners.set(key, { element, event, handler, options });
      element.addEventListener(event, handler, options);
      return key;
    },
    
    remove(key) {
      const listener = this.listeners.get(key);
      if (listener) {
        try {
          listener.element.removeEventListener(listener.event, listener.handler, listener.options);
        } catch (error) {
          console.warn('[Better Forge] Error removing event listener:', error);
        }
        this.listeners.delete(key);
      }
    },
    
    cleanup() {
      this.listeners.forEach((listener, key) => {
        try {
          listener.element.removeEventListener(listener.event, listener.handler, listener.options);
        } catch (error) {
          console.warn('[Better Forge] Error cleaning event listener:', error);
        }
      });
      this.listeners.clear();
    }
  };
  
  // Auto-upgrade tab state management
  const autoUpgradeState = {
    selectedEquipment: null,
    selectedTier: null,
    selectedStat: null,
    equipmentMap: null,
    lastEquipmentMapUpdate: 0
  };
  
  const SMITH_ICON_URL = 'https://bestiaryarena.com/assets/spells/smith.png';
  
  // ============================================================================
  // 2. UTILITY FUNCTIONS
  // ============================================================================
  
  // Fallback Strategy:
  // 1. Equipment List: Hardcoded list if game API unavailable
  // 2. Equipment Icons: Text fallback if sprite creation fails
  // 3. Error Modals: Alert fallback if modal creation fails
  // 4. Network Errors: Retry logic with exponential backoff
  // 5. State Recovery: Reset state when errors occur
  
  // Clear inventory cache to force fresh data fetch
  const clearInventoryCache = () => {
    try {
      // Clear any cached inventory data
      if (globalThis.state?.inventory?.equipment) {
        delete globalThis.state.inventory.equipment;
      }
      if (globalThis.state?.inventory?.equipmentMap) {
        delete globalThis.state.inventory.equipmentMap;
      }
    } catch (error) {
      console.error(`[Better Forge] 💥 Error clearing inventory cache:`, error);
    }
  };

  // Build equipment name to game ID mapping with caching
  const buildEquipmentMap = () => {
    const now = Date.now();
    const cacheTimeout = 30000; // 30 seconds
    
    // Return cached map if still valid
    if (autoUpgradeState.equipmentMap && 
        (now - autoUpgradeState.lastEquipmentMapUpdate) < cacheTimeout) {
      return autoUpgradeState.equipmentMap;
    }
    
    const map = new Map();
    const utils = globalThis.state?.utils;
    
    if (utils) {
      for (let i = 1; ; i++) {
        try { 
          const equipData = utils.getEquipment(i);
          if (equipData && equipData.metadata && equipData.metadata.name) {
            map.set(equipData.metadata.name.toLowerCase(), i);
          } else {
            break;
          }
        } catch {
          break;
        }
      }
    }
    
    // Cache the result
    autoUpgradeState.equipmentMap = map;
    autoUpgradeState.lastEquipmentMapUpdate = now;
    
    return map;
  };

  const handleError = (error, context, showUserMessage = false) => {
    console.error(`[Better Forge] Error in ${context}:`, error);
    
    if (context.includes('disenchant')) {
      forgeState.isDisenchanting = false;
      forgeState.isDisenchantingInProgress = false;
      clearAllIntervals();
    }
     
    if (context.includes('modal') || context.includes('UI')) {
      clearDomCache();
    }
    
    if (showUserMessage && api?.ui?.components?.createModal) {
      try {
        api.ui.components.createModal({
          title: t('mods.betterForge.errorTitle'),
          content: `<p>${t('mods.betterForge.errorReset').replace('{context}', context)}</p>`,
          buttons: [{ text: 'OK', primary: true }]
        });
      } catch (modalError) {
        console.error('[Better Forge] Failed to show error modal:', modalError);
        // Fallback: show alert if modal fails
        alert(`${t('mods.betterForge.errorTitle')}: ${t('mods.betterForge.errorReset').replace('{context}', context)}`);
      }
    }
  };

  // Simple function to update local equipment inventory state
  const updateLocalEquipmentInventory = (consumedIds, newEquipment) => {
    try {
      if (!globalThis.state?.player) return;
      
      const player = globalThis.state.player;
      
      // Remove consumed equipment
      if (consumedIds && consumedIds.length > 0) {
        player.send({
          type: "setState",
          fn: (prev) => ({
            ...prev,
            equips: prev.equips.filter(e => !consumedIds.includes(e.id))
          }),
        });
      }
      
      // Add new equipment
      if (newEquipment) {
        player.send({
          type: "setState",
          fn: (prev) => ({
            ...prev,
            equips: [...prev.equips, newEquipment]
          }),
        });
      }
    } catch (error) {
      console.error('[Better Forge] Error updating local equipment inventory:', error);
    }
  };

  // ============================================================================
  // 3. DISENCHANTING CORE FUNCTIONS
  // ============================================================================
  
  function updateDisenchantButtonState(button, state) {
    const classes = window.BAPanelStyle.classes;
    const states = {
      normal: { text: t('mods.betterForge.disenchant'), className: classes.button },
      confirmation: { text: t('mods.betterForge.confirmDisenchant'), className: classes.buttonDanger },
      disenchanting: { text: t('common.stop'), className: classes.buttonDanger }
    };
    
    const buttonState = states[state];
    if (button && buttonState) {
      button.textContent = buttonState.text;
      button.className = buttonState.className;
    }
  }
  
     const domCache = {
    disenchantButton: null,
    disenchantCol2: null,
    progressFill: null,
    progressText: null,
    statusText: null,
    lastUpdate: 0
  };

  function getDisenchantButton() {
    const now = Date.now();
    if (domCache.disenchantButton && domCache.disenchantButton.isConnected && now - domCache.lastUpdate < 1000) {
      return domCache.disenchantButton;
    }
    
    domCache.disenchantButton = document.getElementById('better-forge-disenchant-action-btn');
    domCache.lastUpdate = now;
    return domCache.disenchantButton;
  }

  function clearDomCache() {
    domCache.disenchantButton = null;
    domCache.disenchantCol2 = null;
    domCache.progressFill = null;
    domCache.progressText = null;
    domCache.statusText = null;
    domCache.lastUpdate = 0;
  }
  
  function resetConfirmationMode() {
    forgeState.isConfirmationMode = false;
    
    const button = getDisenchantButton();
    if (button) updateDisenchantButtonState(button, 'normal');
    
    removeEscKeyHandler();
    updateDisenchantStatus();
  }

  function resetForgeConfirmationMode() {
    forgeState.isForgeConfirmationMode = false;
    
    const forgeBtn = document.getElementById('auto-upgrade-forge-btn');
    if (forgeBtn) {
      updateForgeButtonState('normal');
    }
    
    removeEscKeyHandler();
    updateAutoUpgradeStatus();
  }

  function resetForgeConfirmationModeIfActive() {
    // Only reset if confirmation mode is active
    if (forgeState.isForgeConfirmationMode) {
      resetForgeConfirmationMode();
    }
  }
  
  // Check if any selected items are T3, T4, or T5
  function hasHighTierItems() {
    try {
      const col2 = document.getElementById('disenchant-col2');
      if (!col2) return false;
      
      const equipmentItems = col2.querySelectorAll('button[data-equipment-id]');
      for (const btn of equipmentItems) {
        const tier = parseInt(btn.getAttribute('data-tier')) || 1;
        if (tier >= 3) {
          return true;
        }
      }
      return false;
    } catch (error) {
      console.error('[Better Forge] Error checking for high tier items:', error);
      return false;
    }
  }

  function getConfirmationDisenchantTargetLabel(equipmentButtons) {
    const count = equipmentButtons.length;
    if (count === 1) {
      const equipmentName = equipmentButtons[0].getAttribute('data-equipment') || 'equipment';
      return `1 <span style="color:#ff4444">${equipmentName}</span>`;
    }
    
    const groupedNames = new Map();
    equipmentButtons.forEach(btn => {
      const equipmentName = btn.getAttribute('data-equipment') || 'equipment';
      groupedNames.set(equipmentName, (groupedNames.get(equipmentName) || 0) + 1);
    });
    
    const nameParts = [];
    groupedNames.forEach((qty, name) => {
      if (qty > 1) {
        nameParts.push(`${qty}x ${name}`);
      } else {
        nameParts.push(name);
      }
    });
    
    return `<span style="color:#ff4444">${nameParts.join(', ')}</span>`;
  }
  
  // Add warning symbol to equipment button for high-tier items
  function addWarningSymbolToButton(button) {
    try {
      // Check if warning symbol already exists
      if (button.querySelector('.warning-symbol')) {
        return;
      }
      
      // Create warning symbol element
      const warningSymbol = document.createElement('div');
      warningSymbol.className = 'warning-symbol';
      warningSymbol.replaceChildren(window.BANativeIcon.el('exclamationmark', 16));
      warningSymbol.style.cssText = `
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        font-size: 12px;
        color: #ff4444;
        text-shadow: -1px -1px 0 #ff0000, 1px -1px 0 #ff0000, -1px 1px 0 #ff0000, 1px 1px 0 #ff0000;
        z-index: 10;
        pointer-events: none;
        line-height: 1;
      `;
      
      // Ensure button has relative positioning for absolute positioning of warning
      button.style.position = 'relative';
      
      // Add warning symbol to button
      button.appendChild(warningSymbol);
    } catch (error) {
      console.error('[Better Forge] Error adding warning symbol:', error);
    }
  }
  
  // Refresh warning symbols on all equipment in disenchant box
  function refreshWarningSymbols() {
    try {
      const col2 = document.getElementById('disenchant-col2');
      if (!col2) return;
      
      const equipmentItems = col2.querySelectorAll('button[data-equipment-id]');
      for (const btn of equipmentItems) {
        const tier = parseInt(btn.getAttribute('data-tier')) || 1;
        
        // Remove existing warning symbol
        const existingWarning = btn.querySelector('.warning-symbol');
        if (existingWarning) {
          existingWarning.remove();
        }
        
        // Add warning symbol for T3, T4, T5 equipment
        if (tier >= 3) {
          addWarningSymbolToButton(btn);
        }
      }
    } catch (error) {
      console.error('[Better Forge] Error refreshing warning symbols:', error);
    }
  }

  function startDisenchanting(button) {
    try {
      if (!forgeState.isConfirmationMode) {
        forgeState.isConfirmationMode = true;
        
        // Check for high-tier items and show appropriate message
        const hasHighTier = hasHighTierItems();
        updateDisenchantButtonState(button, 'confirmation');
        
        if (hasHighTier) {
          updateDisenchantStatus(t('mods.betterForge.highTierWarning'), true);
        } else {
          updateDisenchantStatus();
        }
        
        addEscKeyHandler(button);
        return;
      }
      
      forgeState.isConfirmationMode = false;
      forgeState.isDisenchanting = true;
      updateDisenchantButtonState(button, 'disenchanting');
      updateDisenchantStatus(t('mods.betterForge.startingDisenchant'));
      

      
      forgeState.disenchantInterval = setInterval(() => {
        performDisenchantStep();
      }, FORGE_CONFIG.DISENCHANT_INTERVAL);
      
    } catch (error) {
      handleError(error, 'startDisenchanting', false);
    }
  }
  
  function stopDisenchanting(button) {
    try {
      if (forgeState.isConfirmationMode) {
        resetConfirmationMode();
        return;
      }
      
      forgeState.isDisenchanting = false;
      forgeState.isDisenchantingInProgress = false;
      updateDisenchantButtonState(button, 'normal');
      

      
      if (forgeState.disenchantInterval) {
        clearInterval(forgeState.disenchantInterval);
        forgeState.disenchantInterval = null;
      }
      
      if (forgeState.progressInterval) {
        clearInterval(forgeState.progressInterval);
        forgeState.progressInterval = null;
      }
      
             forgeState.rateLimitedEquipment.clear();
       forgeState.rateLimitedEquipmentRetryCount.clear();
       
      updateDisenchantStatus(t('mods.betterForge.disenchantStopped'));
      
    } catch (error) {
      handleError(error, 'stopDisenchanting', false);
    }
  }
  
  function addEscKeyHandler(button) {
    try {
      removeEscKeyHandler();
      
      forgeState.escKeyHandler = (event) => {
        if (event.key === 'Escape' && forgeState.isConfirmationMode) {
          resetConfirmationMode();
        }
        if (event.key === 'Escape' && forgeState.isForgeConfirmationMode) {
          resetForgeConfirmationMode();
        }
      };
      
      eventManager.add(document, 'keydown', forgeState.escKeyHandler);
      
    } catch (error) {
      handleError(error, 'addEscKeyHandler', false);
    }
  }
  
  function removeEscKeyHandler() {
    try {
      if (forgeState.escKeyHandler) {
        // The event manager will handle the removal during cleanup
        forgeState.escKeyHandler = null;
      }
    } catch (error) {
      handleError(error, 'removeEscKeyHandler', false);
    }
  }

  function clearAllIntervals() {
    try {
      if (forgeState.disenchantInterval) {
        clearInterval(forgeState.disenchantInterval);
        forgeState.disenchantInterval = null;
      }
      
      if (forgeState.progressInterval) {
        clearInterval(forgeState.progressInterval);
        forgeState.progressInterval = null;
      }
      
      if (forgeState.forgeInterval) {
        clearInterval(forgeState.forgeInterval);
        forgeState.forgeInterval = null;
      }
    } catch (error) {
      handleError(error, 'clearAllIntervals', false);
    }
  }

  // ============================================================================
  // FORGING PROCESS FUNCTIONS
  // ============================================================================

  // Lock (or unlock) the parts of the UI that must stay put while a forge runs:
  // the Disenchant/Auto-upgrade tab buttons and the equipment/tier/stat pickers.
  function setForgeUiLocked(locked) {
    try {
      ['better-forge-tab-disenchant', 'better-forge-tab-upgrade'].forEach(id => {
        const btn = document.getElementById(id);
        if (!btn) return;
        btn.disabled = locked;
        btn.style.opacity = locked ? '0.4' : '';
        btn.style.cursor = locked ? 'not-allowed' : 'pointer';
        btn.style.pointerEvents = locked ? 'none' : '';
      });

      const autoUpgradeRoot = document.getElementById('auto-upgrade-content');
      if (autoUpgradeRoot) {
        autoUpgradeRoot.classList.toggle('forge-locked', !!locked);
      }
    } catch (error) {
      console.warn('[Better Forge] Error toggling forge UI lock:', error);
    }
  }

  function startForging(equipment, stat, targetTier) {
    try {
      if (forgeState.isForging || forgeState.isForgingInProgress) {
        console.warn('[Better Forge] ⚠️ Forging already in progress');
        return;
      }

      // Skip pre-validation - let the forge plan creation handle it

      if (!forgeState.isForgeConfirmationMode) {
        forgeState.isForgeConfirmationMode = true;
        updateForgeButtonState('confirmation');
        updateAutoUpgradeStatus(t('mods.betterForge.clickConfirmForge').replace('{button}', t('mods.betterForge.confirmForge')));
        addEscKeyHandler();
        return;
      }

      forgeState.isForgeConfirmationMode = false;

      const { canForge, steps, error } = calculateForgeSteps(equipment, stat, targetTier);
      
      if (!canForge || steps.length === 0) {
        console.error(`[Better Forge] ❌ Cannot forge: ${error || 'Insufficient materials'}`);
        updateAutoUpgradeStatus(error || t('mods.betterForge.cannotForgeInsufficient'));
        return;
      }


      // Check dust cost
      const dustCost = calculateDustCost(equipment, stat, targetTier);
      const userDust = getUserCurrentDust();

      if (userDust < dustCost) {
        console.error(`[Better Forge] ❌ Insufficient dust: Need ${dustCost}, Have ${userDust}`);
        updateAutoUpgradeStatus(t('mods.betterForge.notEnoughDustForging'));
        return;
      }

      const planCounts = {};
      for (const { fromTier, toTier } of steps) {
        const key = `T${fromTier}→T${toTier}`;
        planCounts[key] = (planCounts[key] || 0) + 1;
      }
      const planText = Object.entries(planCounts).map(([key, count]) => `${count}x ${key}`).join(', ');
      console.log(`[Better Forge] Forge start: ${equipment} ${stat} T${targetTier} | ${planText} | dust ${dustCost} of ${userDust}`);
      
      forgeState.isForging = true;
      forgeState.isForgingInProgress = false; // Start as false, will be set to true when executing a step
      setForgeUiLocked(true);
      forgeState.forgeQueue = [...steps];
      forgeState.currentForgeStep = null;
      
      // Track intermediate results as they're created
      forgeState.intermediateResults = new Map(); // tier -> array of equipment IDs

      // Initialize progress tracking
      forgeState.totalSteps = steps.length;
      forgeState.completedSteps = 0;
      forgeState.isFinalStep = false;
      forgeState.startedAt = performance.now();
      
      // Initialize progress bar to 0% for first step
      resetForgeProgressBar();


      updateForgeButtonState('forging');
      updateAutoUpgradeStatus(t('mods.betterForge.startingForge'));

      // Start forging process with faster interval
              forgeState.forgeInterval = setInterval(() => {
          performForgeStep();
        }, 500); // 500ms between steps for faster operation


    } catch (error) {
      console.error('[Better Forge] 💥 Error in startForging:', error);
      handleError(error, 'startForging', false);
      stopForging();
    }
  }

  function stopForging() {
    try {
      if (forgeState.isForging) {
        console.log(`[Better Forge] Forge stopped: ${forgeState.completedSteps} steps done, ${forgeState.forgeQueue.length} left in queue`);
      }
      
      forgeState.isForging = false;
      forgeState.isForgingInProgress = false;
      forgeState.isForgeConfirmationMode = false;
      forgeState.isRefreshingInventory = false; // Reset refreshing state
      forgeState.forgeQueue = [];
      forgeState.currentForgeStep = null;
      forgeState.intermediateResults.clear();
      forgeState.totalSteps = 0;
      forgeState.completedSteps = 0;
      forgeState.isFinalStep = false;

      if (forgeState.forgeInterval) {
        clearInterval(forgeState.forgeInterval);
        forgeState.forgeInterval = null;
      }

      updateForgeButtonState('normal');
      setForgeUiLocked(false);
      updateAutoUpgradeStatus(t('mods.betterForge.forgeStopped'));

      // Reset progress bar to 0%
      resetForgeProgressBar();
      

    } catch (error) {
      console.error('[Better Forge] 💥 Error in stopForging:', error);
      handleError(error, 'stopForging', false);
    }
  }

  function performForgeStep() {
    try {
      // Check if we're refreshing inventory - if so, wait
      if (forgeState.isRefreshingInventory) {
        return;
      }
      
      if (forgeState.isForgingInProgress || forgeState.forgeQueue.length === 0) {
        
        if (forgeState.forgeQueue.length === 0 && forgeState.isForging) {
          // Check if we have enough items to create more steps
          const canCreateMoreSteps = checkIfCanCreateMoreSteps();
          
          if (canCreateMoreSteps) {
            
            // Find which tier we can create steps for and create them
            const { selectedEquipment, selectedTier, selectedStat } = getCurrentSelection();
            if (selectedEquipment && selectedTier && selectedStat) {
              // Check if we've already reached the target tier
              const currentMaxTier = Math.max(...Array.from(forgeState.intermediateResults.keys()), 1);
              if (currentMaxTier >= selectedTier) {
                completeForging();
                return;
              }
              
              // Additional safety check: if we have a T5 item, we're definitely done
              if (forgeState.intermediateResults.has(5)) {
                completeForging();
                return;
              }
              
              for (let tier = 1; tier < selectedTier; tier++) {
                const availableItems = forgeState.intermediateResults.get(tier) || [];
                const itemsNeeded = Math.pow(2, selectedTier - tier - 1);
                const itemsRequired = itemsNeeded * 2;
                
                if (availableItems.length >= itemsRequired) {
                  createNextTierSteps(tier, selectedEquipment, selectedStat, selectedTier);
                  break; // Only create steps for one tier at a time
                }
              }
            }
            
            // Continue with the next interval
            forgeState.isForgingInProgress = false;
            return;
          } else {
            // Clear the interval immediately to stop spam
            if (forgeState.forgeInterval) {
              clearInterval(forgeState.forgeInterval);
              forgeState.forgeInterval = null;
            }
            // Mark as final step - completion will be handled after API call
            forgeState.isFinalStep = true;
          }
        }
        return;
      }

      forgeState.isForgingInProgress = true;
      const step = forgeState.forgeQueue.shift();
      forgeState.currentForgeStep = step;

      // If this step needs dynamic items, find available items now
      if (step.needsDynamicItems) {
        const [equipA, equipB] = getForgeableItemIds(step.fromTier, step.equipment, step.stat);
        if (!equipB) {
          // Usually an earlier step failed, leaving fewer than two items of this tier. Dropping
          // just this step left the rest of the plan running on missing inputs, so stop and say why.
          console.warn(`[Better Forge] No available items found for T${step.fromTier}→T${step.toTier} — stopping`);
          stopForging();
          updateAutoUpgradeStatus(t('mods.betterForge.stepMissingItems').replace('{tier}', step.fromTier));
          return;
        }
        step.equipA = equipA;
        step.equipB = equipB;
      }
      

      // Immediately reset progress bar to 0% (no transition) before starting animation
      const progressFill = document.getElementById('auto-upgrade-progress-fill');
      const progressText = document.getElementById('auto-upgrade-progress-text');
      if (progressFill && progressText) {
        progressFill.style.transition = 'none'; // Disable transition for instant reset
        progressFill.style.width = '0%';
        progressText.textContent = '0%';
        // Force reflow to ensure instant update
        progressFill.offsetHeight;
        progressFill.style.transition = ''; // Re-enable transition
      }
      
      // Start progress bar animation from 0-100 for this step
      animateProgressBar(0, 100, 500); // 500ms animation

      // Execute the forge step after animation completes
      setTimeout(() => {
        forgeEquipment(step.equipA, step.equipB)
        .then(result => {
          if (!forgeState.isForging) {
            return;
          }

          if (result.success) {
            // Update local inventory
            removeEquipmentFromLocalInventory(step.equipA);
            removeEquipmentFromLocalInventory(step.equipB);
            
            // Update visual Arsenal display
            removeEquipmentFromArsenal(step.equipA);
            removeEquipmentFromArsenal(step.equipB);
            
            // Store the forged equipment ID for use in subsequent steps
            if (result.nextEquip) {
              const newTier = result.nextEquip.tier;
              console.log(`[Better Forge] Forge step ${forgeState.completedSteps + 1}: T${step.fromTier}→T${newTier} | ${step.equipA} + ${step.equipB} = ${result.nextEquip.id} | dust ${result.dustDiff} | queue ${forgeState.forgeQueue.length}`);
              
              if (!forgeState.intermediateResults.has(newTier)) {
                forgeState.intermediateResults.set(newTier, []);
              }
              forgeState.intermediateResults.get(newTier).push(result.nextEquip.id);
              
              // Create proper equipment object with all required properties
              const newEquipment = {
                id: result.nextEquip.id,
                gameId: result.nextEquip.gameId || 29, // Default to 29 if not provided
                name: step.equipment, // Use the step equipment name
                tier: result.nextEquip.tier,
                stat: result.nextEquip.stat,
                count: 1
              };
              
              // Add to local inventory
              addEquipmentToLocalInventory(newEquipment);
              
              // Now safely remove consumed items from intermediate results
              const fromTier = step.fromTier;
              if (forgeState.intermediateResults.has(fromTier)) {
                const currentIntermediate = forgeState.intermediateResults.get(fromTier);
                const updatedIntermediate = currentIntermediate.filter(id => id !== step.equipA && id !== step.equipB);
                forgeState.intermediateResults.set(fromTier, updatedIntermediate);
              }
              
              // Update local equipment inventory state
              updateLocalEquipmentInventory([step.equipA, step.equipB], newEquipment);
              
              // Add to visual Arsenal display
              addEquipmentToArsenal(newEquipment);
              
              // Update progress tracking
              forgeState.completedSteps++;
              
              // Check if we've reached the target tier and clear queue if needed
              if (result.nextEquip && result.nextEquip.tier >= step.targetTier) {
                forgeState.forgeQueue = [];
                forgeState.isFinalStep = true;
              }
              
              // Update highlighting to reflect new state and remaining forge queue
              setTimeout(() => {
                const { selectedEquipment, selectedTier, selectedStat } = getCurrentSelection();
                if (selectedEquipment && selectedTier && selectedStat) {
                  highlightEquipmentForForging(selectedEquipment, selectedStat, selectedTier);
                }
              }, 100);
              
              // Small delay to allow intermediate results to be processed
              setTimeout(() => {
                // Set refreshing state to prevent premature step creation
                forgeState.isRefreshingInventory = true;
                
                try {
                  // No need to wait for server state - we track everything locally via intermediateResults
                  
                  // Check if we need to create additional forging steps for the next tier
                  const nextTier = step.toTier;
                  if (nextTier < step.targetTier && nextTier < 5) {
                    
                    // Check if we have enough items at the current tier (including newly forged ones)
                    const totalAvailable = getForgeableItemIds(nextTier, step.equipment, step.stat).length;
                    const itemsNeeded = Math.pow(2, step.targetTier - nextTier - 1);
                    const itemsRequired = itemsNeeded * 2; // Need 2 items per pair

                    if (totalAvailable >= itemsRequired) {
                      createNextTierSteps(nextTier, step.equipment, step.stat, step.targetTier);
                      
                      // If new steps were added, let the interval handle the next step
                      if (forgeState.forgeQueue.length > 0) {
                        
                        // Reset the flag so the next interval can handle the next step
                        forgeState.isForgingInProgress = false;
                      }
                    }
                  } else {
                    
                    // Clear the queue since we've reached the target tier
                    if (forgeState.forgeQueue.length > 0) {
                      forgeState.forgeQueue = [];
                      forgeState.isFinalStep = true;
                    }
                  }
                } catch (error) {
                  console.error(`[Better Forge] 💥 Error processing next tier steps:`, error);
                } finally {
                  // Clear refreshing state
                  forgeState.isRefreshingInventory = false;
                }
              }, 50); // Minimal delay to allow intermediate results to be recorded
            }
            
            // Next tier step creation is now handled in the setTimeout above to ensure inventory is properly updated
            // Also schedule a periodic check to see if we can create more steps
            if (step.toTier < step.targetTier && step.toTier < 5) {
              setTimeout(() => {
                const canCreateMoreSteps = checkIfCanCreateMoreSteps();
                if (canCreateMoreSteps) {
                  const { selectedEquipment, selectedTier, selectedStat } = getCurrentSelection();
                  if (selectedEquipment && selectedTier && selectedStat) {
                          for (let tier = 1; tier < selectedTier; tier++) {
        const totalAvailable = getForgeableItemIds(tier, selectedEquipment, selectedStat).length;
        const itemsNeeded = Math.pow(2, selectedTier - tier - 1);
        const itemsRequired = itemsNeeded * 2;
        
        if (totalAvailable >= itemsRequired) {
          createNextTierSteps(tier, selectedEquipment, selectedStat, selectedTier);
          break;
        }
      }
                  }
                }
              }, 200); // Check again after 200ms
            }

            // Update dust - accumulate changes to prevent race conditions
            if (result.dustDiff) {
              const dustChange = Number(result.dustDiff) || 0;
              // Accumulate dust change instead of updating immediately
              forgeState.cumulativeDustChange += dustChange;
              // Update display with cumulative delta so UI shows progressive decrease (state not updated until completion)
              updateDustDisplayWithAnimation(dustChange, { cumulativeDisplay: forgeState.cumulativeDustChange });
            }

            updateAutoUpgradeStatus(t('mods.betterForge.forgedStep').replace('{equipment}', step.equipment).replace('{from}', step.fromTier).replace('{to}', step.toTier));
            
            // Don't reset progress bar here - let next step's animation overwrite it
            // This prevents flickering and ensures smooth transitions between steps
            
                  // Check if this was the final step and complete forging
      if (forgeState.isFinalStep) {
        completeForging();
        return; // Exit early to prevent further processing
      }
      
      // Additional safety check: if queue is empty and we're not forging, stop
      if (forgeState.forgeQueue.length === 0 && !forgeState.isForgingInProgress) {
        completeForging();
        return;
      }
          } else if (result.status === 429) {
            console.warn(`[Better Forge] ⏰ Rate limited (${result.status}): ${result.message}`);
            // Rate limited - put step back in queue
            forgeState.forgeQueue.unshift(step);
            updateAutoUpgradeStatus(t('mods.betterForge.rateLimitedWaiting'));
            // Reset progress bar to 0% for rate limited operations
            resetForgeProgressBar();
          } else if (result.status === 404) {
            // Handle 404 errors with retry logic and inventory refresh
            if (!step.retryCount) {
              step.retryCount = 0;
            }
            
            // Clear inventory cache and wait longer for 404 errors
            if (typeof clearInventoryCache === 'function') {
              clearInventoryCache();
            }
            
            if (step.retryCount < FORGE_CONFIG.MAX_RETRIES) {
              step.retryCount++;
              console.warn(`[Better Forge] 🔄 404 error, retry ${step.retryCount}/${FORGE_CONFIG.MAX_RETRIES}: ${result.message}`);
              updateAutoUpgradeStatus(`404 error - retrying ${step.retryCount}/${FORGE_CONFIG.MAX_RETRIES}...`);
              
              // Put step back in queue with delay
              setTimeout(() => {
                forgeState.forgeQueue.unshift(step);
                forgeState.isForgingInProgress = false;
              }, FORGE_CONFIG.RETRY_DELAY_MS);
              return;
            } else {
              console.error(`[Better Forge] ❌ 404 error after ${FORGE_CONFIG.MAX_RETRIES} retries: ${result.message}`);
              updateAutoUpgradeStatus(t('mods.betterForge.forgeFailedRetries').replace('{retries}', FORGE_CONFIG.MAX_RETRIES).replace('{error}', result.message));
            }
                      } else {
              console.error(`[Better Forge] ❌ Forge failed: ${result.message || 'Unknown error'}`);
              updateAutoUpgradeStatus(t('mods.betterForge.forgeFailed').replace('{error}', result.message || t('common.unknownError')));
              // Reset progress bar to 0% for failed operations
              resetForgeProgressBar();
            }

          forgeState.isForgingInProgress = false;

        })
        .catch(error => {
          console.error('[Better Forge] 💥 Forge step error:', error);
          forgeState.isForgingInProgress = false;
          
          // Reset cumulative dust change on error to prevent incorrect state
          if (forgeState.cumulativeDustChange !== 0) {
            console.warn(`[Better Forge] ⚠️ Resetting cumulative dust change (${forgeState.cumulativeDustChange}) due to error`);
            forgeState.cumulativeDustChange = 0;
          }
          
          if (forgeState.isForging) {
            updateAutoUpgradeStatus(t('mods.betterForge.forgeErrorRetrying'));
          }
          
          // Reset progress bar to 0% on errors
          resetForgeProgressBar();
        });
      }, 500); // Wait for animation to complete before making API call

    } catch (error) {
      console.error('[Better Forge] 💥 Error in performForgeStep:', error);
      handleError(error, 'performForgeStep', false);
      forgeState.isForgingInProgress = false;
    }
  }

  function completeForging() {
    try {
      console.log(`[Better Forge] Forge done: ${forgeState.completedSteps} steps, dust ${forgeState.cumulativeDustChange}, ${((performance.now() - forgeState.startedAt) / 1000).toFixed(1)}s`);
      
      // Apply accumulated dust change before cleanup
      if (forgeState.cumulativeDustChange !== 0) {
        updateLocalInventoryGoldDust(0, forgeState.cumulativeDustChange);
        forgeState.cumulativeDustChange = 0; // Reset after applying
        updateDustDisplay();
      }
      
      forgeState.isForging = false;
      forgeState.isForgingInProgress = false;
      forgeState.isForgeConfirmationMode = false;
      forgeState.isRefreshingInventory = false; // Reset refreshing state
      forgeState.forgeQueue = [];
      forgeState.currentForgeStep = null;
      forgeState.intermediateResults.clear();
      forgeState.totalSteps = 0;
      forgeState.completedSteps = 0;
      forgeState.isFinalStep = false;
      forgeState.cumulativeDustChange = 0; // Ensure reset on cleanup

      if (forgeState.forgeInterval) {
        clearInterval(forgeState.forgeInterval);
        forgeState.forgeInterval = null;
      }

      updateForgeButtonState('normal');
      setForgeUiLocked(false);
      updateAutoUpgradeStatus(t('mods.betterForge.forgeCompleted'));

      // Reset progress bar to 0% completion
      resetForgeProgressBar();

      refreshModalArsenalGrid();
      highlightEquipmentForForging(null, null, null);

              // Set completion status - UI will be refreshed after final API call completes
        setTimeout(() => {
          updateAutoUpgradeStatus(t('mods.betterForge.forgeCompletedSelectNew'));
        }, 1000);

    } catch (error) {
      console.error('[Better Forge] 💥 Error in completeForging:', error);
      handleError(error, 'completeForging', false);
    }
  }

  function updateForgeButtonState(state) {
    try {
      const forgeBtn = document.getElementById('auto-upgrade-forge-btn');
      if (!forgeBtn) return;

      const classes = window.BAPanelStyle.classes;
      const states = {
        normal: { text: t('mods.betterForge.forge'), className: classes.button },
        confirmation: { text: t('mods.betterForge.confirmForge'), className: classes.buttonPrimary },
        forging: { text: t('common.stop'), className: classes.buttonDanger }
      };

      const buttonState = states[state];
      if (buttonState) {
        forgeBtn.textContent = buttonState.text;
        forgeBtn.className = buttonState.className;
      }
    } catch (error) {
      handleError(error, 'updateForgeButtonState', false);
    }
  }



  // Track the current animation frame ID to stop animations
  let currentAnimationFrame = null;

  function animateProgressBar(fromProgress, toProgress, duration) {
    try {
      const progressFill = document.getElementById('auto-upgrade-progress-fill');
      const progressText = document.getElementById('auto-upgrade-progress-text');
      
      if (!progressFill || !progressText) return;
      
      // Cancel any existing animation
      if (currentAnimationFrame) {
        cancelAnimationFrame(currentAnimationFrame);
        currentAnimationFrame = null;
      }
      
      const startTime = Date.now();
      const progressDiff = toProgress - fromProgress;
      
      const animate = () => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);
        
        const currentProgress = fromProgress + (progressDiff * progress);
        progressFill.style.width = `${currentProgress}%`;
        progressText.textContent = `${Math.round(currentProgress)}%`;
        
        if (progress < 1) {
          currentAnimationFrame = requestAnimationFrame(animate);
        } else {
          currentAnimationFrame = null;
        }
      };
      
      animate();
      
    } catch (error) {
      handleError(error, 'animateProgressBar', false);
    }
  }

  function resetForgeProgressBar() {
    try {
      // Cancel any ongoing animation
      if (currentAnimationFrame) {
        cancelAnimationFrame(currentAnimationFrame);
        currentAnimationFrame = null;
      }
      
      const progressFill = document.getElementById('auto-upgrade-progress-fill');
      const progressText = document.getElementById('auto-upgrade-progress-text');
      
      if (progressFill && progressText) {
        // Immediately reset to 0%
        progressFill.style.width = '0%';
        progressText.textContent = '0%';
      }
    } catch (error) {
      handleError(error, 'resetForgeProgressBar', false);
    }
  }

  function addEquipmentToLocalInventory(equipment) {
    try {
      if (!globalThis.state?.player) return;

      globalThis.state.player.send({
        type: "setState",
        fn: (prev) => {
          if (prev?.context?.equips) {
            return {
              ...prev,
              context: {
                ...prev.context,
                equips: [...prev.context.equips, equipment]
              }
            };
          }
          return prev;
        },
      });
    } catch (e) {
      console.warn('[Better Forge] Failed to add equipment to local inventory:', e);
    }
  }

  /** Grid inside the Better Forge modal (left Arsenal column). */
  function getBetterForgeModalArsenalGrid() {
    return document.getElementById('better-forge-modal-arsenal-grid');
  }

  /** Vanilla game Arsenal grid — any 6×34px equipment grid that is not the modal copy. */
  function getNativeArsenalEquipmentGrid() {
    const modalGrid = getBetterForgeModalArsenalGrid();
    const candidates = document.querySelectorAll('motion.div[style*="grid-template-columns: repeat(6, 34px)"], div[style*="grid-template-columns: repeat(6, 34px)"]');
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (el === modalGrid) continue;
      return el;
    }
    return null;
  }

  /** Prefer the modal Arsenal grid when Better Forge is open. */
  function getActiveArsenalEquipmentGrid() {
    return getBetterForgeModalArsenalGrid() || getNativeArsenalEquipmentGrid();
  }

  function refreshModalArsenalGrid() {
    try {
      const modalGrid = getBetterForgeModalArsenalGrid();
      if (!modalGrid) return;

      const searchInput = document.getElementById('better-forge-search');
      const filterBtn = document.getElementById('better-forge-type');
      const allEquipment = getUserOwnedEquipment();
      const selectedEquipment = forgeState.selectedEquipmentFilter || getCurrentSelection().selectedEquipment;
      const searchTerm = searchInput?.value?.trim() || selectedEquipment || forgeState.globalSearchTerm || '';
      const typeFilter = forgeState.globalTypeFilter || 'all';
      const equipmentToShow = applyFilters(allEquipment, searchTerm, typeFilter);

      if (searchTerm) {
        applyEquipmentSearch(modalGrid, searchTerm, equipmentToShow, transferToDisenchant);
      } else {
        renderEquipmentList(modalGrid, equipmentToShow, transferToDisenchant);
      }

      if (filterBtn) {
        updateFilterButtonText(filterBtn, typeFilter);
      }

      setTimeout(() => {
        hideSelectedEquipmentFromArsenal();
      }, 50);
    } catch (error) {
      console.warn('[Better Forge] Error refreshing modal arsenal grid:', error);
    }
  }

  function addEquipmentToArsenal(equipment) {
    try {
      
      // Find the Arsenal scroll area (modal grid when Better Forge is open)
      const arsenalScrollArea = getActiveArsenalEquipmentGrid();
      if (!arsenalScrollArea) {
        console.warn('[Better Forge] Arsenal scroll area not found');
        return;
      }
      
      // Create a new equipment button
      const newButton = createEquipmentButton({
        id: equipment.id,
        gameId: equipment.gameId || 29, // Default to 29 if not provided
        name: equipment.name || 'White Skull', // Default name if not provided
        tier: equipment.tier,
        stat: equipment.stat,
        count: 1
      }, transferToDisenchant);
      
      // Find the correct position to insert the new equipment based on sorting
      const existingButtons = Array.from(arsenalScrollArea.querySelectorAll('button[data-equipment-id]'));
      let insertIndex = 0;
      
      const typeFilter = forgeState.globalTypeFilter || 'all';
      const compare = getEquipmentSortComparator(typeFilter);
      for (let i = 0; i < existingButtons.length; i++) {
        const existingBtn = existingButtons[i];
        
        // Try to get tier from data attribute, fallback to parsing from button content
        let existingTier = parseInt(existingBtn.getAttribute('data-tier') || '1');
        if (isNaN(existingTier)) {
          // Fallback: try to parse tier from button content or classes
          const tierMatch = existingBtn.innerHTML.match(/T(\d+)/);
          existingTier = tierMatch ? parseInt(tierMatch[1]) : 1;
        }
        
        const existingEquipment = {
          tier: existingTier,
          name: existingBtn.getAttribute('data-equipment') || '',
          stat: existingBtn.getAttribute('data-stat') || ''
        };
        
        if (compare(equipment, existingEquipment) < 0) {
          insertIndex = i;
          break;
        }
        insertIndex = i + 1;
      }
      
      // Insert the new button at the correct position
      if (insertIndex === 0) {
        arsenalScrollArea.insertBefore(newButton, arsenalScrollArea.firstChild);
      } else if (insertIndex >= existingButtons.length) {
        arsenalScrollArea.appendChild(newButton);
      } else {
        arsenalScrollArea.insertBefore(newButton, existingButtons[insertIndex]);
      }

    } catch (error) {
      console.error('[Better Forge] Error adding equipment to Arsenal:', error);
    }
  }

  function checkIfCanCreateMoreSteps() {
    try {
      // Don't create steps if we're refreshing inventory
      if (forgeState.isRefreshingInventory) {
        return false;
      }
      
      // Get the current selection to know what we're forging
      const { selectedEquipment, selectedTier, selectedStat } = getCurrentSelection();
      if (!selectedEquipment || !selectedTier || !selectedStat) {
        return false;
      }
      
      // Check if we've already reached the target tier
      const currentMaxTier = Math.max(...Array.from(forgeState.intermediateResults.keys()), 1);
      if (currentMaxTier >= selectedTier) {
        return false;
      }
      
      // Check each tier to see if we can create more steps
      for (let tier = 1; tier < selectedTier; tier++) {
        const availableItems = forgeState.intermediateResults.get(tier) || [];
        const itemsNeeded = Math.pow(2, selectedTier - tier - 1);
        const itemsRequired = itemsNeeded * 2; // Need 2 items per pair
        
        if (availableItems.length >= itemsRequired) {
          return true;
        }
      }
      
      return false;
      
    } catch (error) {
      console.error('[Better Forge] 💥 Error checking if can create more steps:', error);
      return false;
    }
  }

  // Ids of every item of this tier that can be forged: new ones first, then the rest of the inventory.
  // New items are in the local inventory too, so the Set keeps each item from counting twice.
  function getForgeableItemIds(tier, equipment, stat) {
    const newIds = forgeState.intermediateResults.get(tier) || [];
    const ownedIds = getUserOwnedEquipment()
      .filter(item => item.name === equipment && item.stat.toLowerCase() === stat.toLowerCase() && item.tier === tier)
      .map(item => item.id);
    return [...new Set([...newIds, ...ownedIds])];
  }

  function createNextTierSteps(currentTier, equipment, stat, targetTier) {
    try {
      
      // Get available items at the current tier (including newly forged ones)
      const availableItems = forgeState.intermediateResults.get(currentTier) || [];
      
      if (availableItems.length >= 2) {
        const pairsToForge = Math.floor(availableItems.length / 2);
        const itemsNeeded = Math.pow(2, targetTier - currentTier - 1);
        const actualPairs = Math.min(pairsToForge, itemsNeeded);

        if (actualPairs > 0) {
          // Validate that items actually exist before creating steps
          const userInventory = getUserOwnedEquipment();
          const validItems = availableItems.filter(id => 
            userInventory.some(item => item.id === id) || 
            forgeState.intermediateResults.get(currentTier)?.includes(id)
          );
          
          if (validItems.length < 2) {
            return;
          }
          
          // Create new forging steps for this tier
          for (let i = 0; i < actualPairs; i++) {
            const item1Id = validItems[i * 2];
            const item2Id = validItems[i * 2 + 1];
            
            const newStep = {
              type: 'forge',
              equipA: item1Id,
              equipB: item2Id,
              fromTier: currentTier,
              toTier: currentTier + 1,
              equipment: equipment,
              stat: stat,
              targetTier: targetTier,
              stepOrder: currentTier
            };
            
            // Add to the front of the queue (higher priority)
            forgeState.forgeQueue.unshift(newStep);
          }
          
          // Remove the consumed items from intermediate results
          const remainingItems = availableItems.slice(actualPairs * 2);
          forgeState.intermediateResults.set(currentTier, remainingItems);
          
          // Update progress tracking for new steps
          forgeState.totalSteps = forgeState.forgeQueue.length;
          
          updateAutoUpgradeStatus(t('mods.betterForge.createdSteps').replace('{count}', actualPairs).replace('{from}', currentTier).replace('{to}', currentTier + 1));
        }
      }
    } catch (error) {
      console.error('[Better Forge] 💥 Error creating next tier steps:', error);
    }
  }
  
  // ============================================================================
  // 4. DISENCHANTING PROCESS FUNCTIONS
  // ============================================================================
  
  function performDisenchantStep() {
    try {
      if (forgeState.isDisenchantingInProgress) {
        return;
      }
      
      const col2 = document.getElementById('disenchant-col2');
      if (!col2) return;
      
      const selectedEquipment = col2.querySelectorAll('button[data-equipment-id]');
      if (selectedEquipment.length === 0) {
        const disenchantBtn = getDisenchantButton();
        if (disenchantBtn) {
          stopDisenchanting(disenchantBtn);
        }
        return;
      }
      
      forgeState.isDisenchantingInProgress = true;
      
      const equipmentToProcess = Array.from(selectedEquipment).map(btn => ({
        element: btn,
        id: btn.getAttribute('data-equipment-id')
      }));
      const allIds = equipmentToProcess.map(eq => eq.id);
      
      const statusText = document.getElementById('disenchant-status');
      if (statusText) statusText.textContent = t('mods.betterForge.disenchantingItems').replace('{count}', equipmentToProcess.length);
      
      disenchantEquipments(allIds)
        .then(result => {
          if (!forgeState.isDisenchanting) {
            forgeState.isDisenchantingInProgress = false;
            return;
          }
          if (result.success) {
            equipmentToProcess.forEach(eq => {
              eq.element.remove();
              removeEquipmentFromArsenal(eq.id);
              removeEquipmentFromLocalInventory(eq.id);
            });
            const dustGained = result.dustGained ?? 0;
            updateLocalInventoryGoldDust(0, dustGained);
            updateDustDisplayWithAnimation(dustGained);
            if (forgeState.disenchantInterval) {
              clearInterval(forgeState.disenchantInterval);
              forgeState.disenchantInterval = null;
            }
            showDisenchantCompletionInColumn(dustGained);
            const disenchantBtn = getDisenchantButton();
            if (disenchantBtn) updateDisenchantButtonState(disenchantBtn, 'normal');
            forgeState.isDisenchanting = false;
            forgeState.isDisenchantingInProgress = false;
          } else {
            if (forgeState.disenchantInterval) {
              clearInterval(forgeState.disenchantInterval);
              forgeState.disenchantInterval = null;
            }
            const disenchantBtn = getDisenchantButton();
            if (disenchantBtn) updateDisenchantButtonState(disenchantBtn, 'normal');
            updateDisenchantStatus(result.message || result.error || t('mods.betterForge.disenchantFailed'));
            forgeState.isDisenchanting = false;
            forgeState.isDisenchantingInProgress = false;
          }
        })
        .catch(error => {
          console.error('[Better Forge] Batch disenchant error:', error);
          handleError(error, 'performDisenchantStep', false);
          if (forgeState.disenchantInterval) {
            clearInterval(forgeState.disenchantInterval);
            forgeState.disenchantInterval = null;
          }
          const disenchantBtn = getDisenchantButton();
          if (disenchantBtn) updateDisenchantButtonState(disenchantBtn, 'normal');
          updateDisenchantStatus(t('mods.betterForge.disenchantFailed'));
          forgeState.isDisenchanting = false;
          forgeState.isDisenchantingInProgress = false;
        });
      
      if (forgeState.rateLimitedEquipment.size > 0 && forgeState.isDisenchanting) {
        setTimeout(() => {
          retryFailedDisenchants();
        }, 1000);
      }
      
    } catch (error) {
      handleError(error, 'performDisenchantStep', false);
      forgeState.isDisenchantingInProgress = false;
    }
  }
  
  
  

  

  
  
  // ============================================================================
  // 5. API AND NETWORK FUNCTIONS
  // ============================================================================
  
  /**
   * Disenchant multiple equipments in one API call (game.equipsToDust).
   * @param {string[]} equipmentIds - Array of equipment IDs to disenchant
   * @returns {Promise<{success: boolean, dustGained?: number, status?: number, message?: string, error?: string}>}
   */
  function disenchantEquipments(equipmentIds) {
    if (!equipmentIds || equipmentIds.length === 0) {
      return Promise.resolve({ success: false, error: 'No equipment IDs' });
    }
    return new Promise((resolve, reject) => {
      try {
        const payload = {
          "0": {
            "json": equipmentIds
          }
        };
        fetch('https://bestiaryarena.com/api/trpc/game.equipsToDust?batch=1', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Game-Version': String(globalThis.state?.GAME_VERSION ?? '1')
          },
          body: JSON.stringify(payload)
        })
        .then(response => {
          if (!response.ok) {
            if (response.status === 404) {
              return { success: false, status: 404, message: 'Equipment not found' };
            }
            if (response.status === 429) {
              return { success: false, status: 429, message: 'Rate limited' };
            }
            throw new Error(`HTTP error! status: ${response.status}`);
          }
          return response.json();
        })
        .then(data => {
          try {
            if (data && data.success === false) {
              resolve(data);
              return;
            }
            const result = data[0]?.result?.data?.json;
            if (result && result.dustDiff !== undefined) {
              resolve({
                success: true,
                dustGained: result.dustDiff
              });
            } else {
              resolve({
                success: false,
                error: 'Invalid response format'
              });
            }
          } catch (parseError) {
            resolve({
              success: false,
              error: `Failed to parse response: ${parseError.message}`
            });
          }
        })
        .catch(error => {
          reject(error);
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * Disenchant a single equipment (delegates to batch API with one ID for compatibility).
   */
  function disenchantEquipment(equipmentId) {
    return disenchantEquipments([equipmentId]);
  }

  // ============================================================================
  // FORGE API FUNCTIONS
  // ============================================================================

  function forgeEquipment(equipA, equipB) {
    return new Promise((resolve, reject) => {
      try {
        // Check rate limit
        if (!checkForgeRateLimit()) {
          console.warn('[Better Forge] ⏰ Rate limit exceeded');
          resolve({ success: false, status: 429, message: 'Rate limited' });
          return;
        }

        const payload = {
          "0": {
            "json": {
              "equipA": equipA,
              "equipB": equipB
            }
          }
        };
        
        fetch('https://bestiaryarena.com/api/trpc/inventory.forgeEquips?batch=1', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Game-Version': String(globalThis.state?.GAME_VERSION ?? '1')
          },
          body: JSON.stringify(payload)
        })
        .then(response => {
          if (!response.ok) {
            if (response.status === 404) {
              console.error('[Better Forge] ❌ Equipment not found (404)');
              return { success: false, status: 404, message: 'Equipment not found' };
            }
            if (response.status === 429) {
              console.warn('[Better Forge] ⏰ Rate limited (429)');
              return { success: false, status: 429, message: 'Rate limited' };
            }
            console.error(`[Better Forge] ❌ HTTP error: ${response.status}`);
            throw new Error(`HTTP error! status: ${response.status}`);
          }
          return response.json();
        })
        .then(data => {
          try {
            if (data && data.success === false) {
              console.error('[Better Forge] ❌ API returned success: false');
              resolve(data);
              return;
            }
            
            const result = data[0]?.result?.data?.json;
            if (result && result.nextEquip && result.dustDiff !== undefined) {
              resolve({
                success: true,
                nextEquip: result.nextEquip,
                dustDiff: result.dustDiff
              });
            } else {
              console.error('[Better Forge] ❌ Invalid response format:', result);
              resolve({
                success: false,
                error: 'Invalid response format'
              });
            }
          } catch (parseError) {
            console.error('[Better Forge] 💥 Response parsing error:', parseError);
            resolve({
              success: false,
              error: `Failed to parse response: ${parseError.message}`
            });
          }
        })
        .catch(error => {
          console.error('[Better Forge] 💥 Fetch error:', error);
          reject(error);
        });
        
      } catch (error) {
        console.error('[Better Forge] 💥 Forge equipment error:', error);
        reject(error);
      }
    });
  }

  function checkForgeRateLimit() {
    const now = Date.now();
    const { lastRequest, requestCount, maxRequests, timeWindow } = forgeState.forgeRateLimit;
    
    // Reset counter if time window has passed
    if (now - lastRequest > timeWindow) {
      forgeState.forgeRateLimit.requestCount = 0;
      forgeState.forgeRateLimit.lastRequest = now;
    }
    
    // Check if we're within rate limits
    if (requestCount >= maxRequests) {
      return false;
    }
    
    // Increment counter
    forgeState.forgeRateLimit.requestCount++;
    forgeState.forgeRateLimit.lastRequest = now;
    
    return true;
  }

  function calculateForgeSteps(equipment, stat, targetTier) {
    // Use only the highlighted equipment IDs for forging
    if (forgeState.highlightedEquipment.size === 0) {
      return { canForge: false, steps: [], error: t('mods.betterForge.errNoEquipmentHighlightedForging') };
    }
    
    // Get the actual equipment items from the highlighted IDs
    const userInventory = getUserOwnedEquipment();
    const highlightedItems = Array.from(forgeState.highlightedEquipment)
      .map(id => userInventory.find(item => item.id === id))
      .filter(Boolean);
    
    if (highlightedItems.length === 0) {
      return { canForge: false, steps: [], error: t('mods.betterForge.errHighlightedNotFound') };
    }

    // Validate that highlighted items match the expected equipment, stat, and can reach target tier
    const validation = validateHighlightedEquipment(highlightedItems, equipment, stat, targetTier);
    if (!validation.valid) {
      return { canForge: false, steps: [], error: validation.error };
    }
    
    // Group highlighted items by tier
    const itemsByTier = {};
    highlightedItems.forEach(item => {
      if (!itemsByTier[item.tier]) {
        itemsByTier[item.tier] = [];
      }
      itemsByTier[item.tier].push(item);
    });

    // Check if we can directly forge to target tier
    const directTier = targetTier - 1; // We need items from the tier below target
    const directItems = itemsByTier[directTier] || [];

    if (directItems.length >= 2) {
      // We can directly forge from the tier below target
      
      const forgePlan = [];
      for (let i = 0; i < Math.floor(directItems.length / 2); i++) {
        const item1 = directItems[i * 2];
        const item2 = directItems[i * 2 + 1];
        
        forgePlan.push({
          type: 'forge',
          equipA: item1.id,
          equipB: item2.id,
          fromTier: directTier,
          toTier: targetTier,
          equipment: equipment,
          stat: stat,
          stepOrder: 1,
          targetTier: targetTier
        });
      }
      
      return { canForge: true, steps: forgePlan };
    }
    
    // Skip T1-equivalent validation - create plan based on what we have
    
    // Create a complete forging plan that accounts for intermediate results
    const forgePlan = [];
    const itemsNeededByTier = {};
    
    // Calculate what we need at each tier
    for (let tier = 1; tier <= targetTier; tier++) {
      itemsNeededByTier[tier] = Math.pow(2, targetTier - tier);
    }

    // Step 1: Create T2 items from T1 items
    const t1Items = (itemsByTier[1] || []).length;
    const t2Needed = itemsNeededByTier[2] || 0; // 8 for T5
    const t2ToCreate = Math.min(Math.floor(t1Items / 2), t2Needed);

    if (t2ToCreate > 0) {
      for (let i = 0; i < t2ToCreate; i++) {
        const item1 = itemsByTier[1][i * 2];
        const item2 = itemsByTier[1][i * 2 + 1];
        
        forgePlan.push({
          type: 'forge',
          equipA: item1.id,
          equipB: item2.id,
          fromTier: 1,
          toTier: 2,
          equipment: equipment,
          stat: stat,
          stepOrder: 1,
          targetTier: targetTier
        });
      }
    }
    
    // Step 2: Create T3 items from T2 items (both existing and newly created)
    const t2Items = (itemsByTier[2] || []).length;
    const t3Needed = itemsNeededByTier[3] || 0; // 4 for T5
    const totalT2Available = t2Items + t2ToCreate; // Include newly created T2s
    const t3ToCreate = Math.min(Math.floor(totalT2Available / 2), t3Needed);

    if (t3ToCreate > 0) {
      // We'll need to create these steps dynamically as T2 items become available
      for (let i = 0; i < t3ToCreate; i++) {
        forgePlan.push({
          type: 'forge',
          equipA: null, // Will be filled dynamically
          equipB: null, // Will be filled dynamically
          fromTier: 2,
          toTier: 3,
          equipment: equipment,
          stat: stat,
          stepOrder: 2,
          targetTier: targetTier,
          needsDynamicItems: true
        });
      }
    }
    
    // Step 3: Create T4 items from T3 items (both existing and newly created)
    const t3Items = (itemsByTier[3] || []).length;
    const t4Needed = itemsNeededByTier[4] || 0; // 2 for T5
    const totalT3Available = t3Items + t3ToCreate; // Include newly created T3s
    const t4ToCreate = Math.min(Math.floor(totalT3Available / 2), t4Needed);

    if (t4ToCreate > 0) {
      for (let i = 0; i < t4ToCreate; i++) {
        forgePlan.push({
          type: 'forge',
          equipA: null, // Will be filled dynamically
          equipB: null, // Will be filled dynamically
          fromTier: 3,
          toTier: 4,
          equipment: equipment,
          stat: stat,
          stepOrder: 3,
          targetTier: targetTier,
          needsDynamicItems: true
        });
      }
    }
    
    // Step 4: Create T5 from T4 items (both existing and newly created)
    const t4Items = (itemsByTier[4] || []).length;
    const t5Needed = 1; // We only need 1 T5
    const totalT4Available = t4Items + t4ToCreate; // Include newly created T4s

    if (totalT4Available >= 2) {
      forgePlan.push({
        type: 'forge',
        equipA: null, // Will be filled dynamically
        equipB: null, // Will be filled dynamically
        fromTier: 4,
        toTier: 5,
        equipment: equipment,
        stat: stat,
        stepOrder: 4,
        targetTier: targetTier,
        needsDynamicItems: true
      });
    }
    
    // Sort by tier (T1 first, then T2, then T3, etc.)
    forgePlan.sort((a, b) => a.stepOrder - b.stepOrder);

    return { canForge: true, steps: forgePlan };
  }

  function validateHighlightedEquipment(highlightedItems, expectedEquipment, expectedStat, targetTier) {
    try {
      if (highlightedItems.length === 0) {
        return { valid: false, error: t('mods.betterForge.errNoEquipmentHighlighted') };
      }
      
      // Check that all items have the same equipment name and stat
      for (const item of highlightedItems) {
        if (item.name !== expectedEquipment) {
          return { 
            valid: false, 
            error: t('mods.betterForge.errEquipmentMismatch').replace('{expected}', expectedEquipment).replace('{got}', item.name)
          };
        }
        
        if (item.stat.toLowerCase() !== expectedStat.toLowerCase()) {
          return { 
            valid: false, 
            error: t('mods.betterForge.errStatMismatch').replace('{expected}', expectedStat).replace('{got}', item.stat)
          };
        }
        
        if (item.tier >= targetTier) {
          return { 
            valid: false, 
            error: t('mods.betterForge.errCannotUseTier').replace('{tier}', item.tier).replace('{target}', targetTier)
          };
        }
      }
      
      // Check that we have enough items to reach the target tier
      const itemsByTier = {};
      highlightedItems.forEach(item => {
        if (!itemsByTier[item.tier]) {
          itemsByTier[item.tier] = [];
        }
        itemsByTier[item.tier].push(item);
      });
      
      const totalT1Equivalent = calculateT1Equivalents(itemsByTier);
      const totalT1Needed = t1ValueOf(targetTier);
      
      if (totalT1Equivalent < totalT1Needed) {
        return { 
          valid: false, 
          error: t('mods.betterForge.errInsufficientMaterials').replace('{need}', totalT1Needed).replace('{have}', totalT1Equivalent)
        };
      }
      
      return { valid: true };
      
    } catch (error) {
      return { valid: false, error: t('mods.betterForge.errValidation').replace('{error}', error.message) };
    }
  }
  
  // ============================================================================
  // 6. UI UPDATE AND DISPLAY FUNCTIONS
  // ============================================================================
  
  function showDisenchantCompletionInColumn(totalDustGained) {
    try {
      const col2 = document.getElementById('disenchant-col2');
      if (!col2) return;
      
      col2.innerHTML = `<div style="color:rgb(160,160,160);text-align:center;padding:16px;grid-column: span 7;">${t('mods.betterForge.clickToSelectDisenchant')}</div>`;
      
      const disenchantBtn = getDisenchantButton();
      if (disenchantBtn) {
        updateDisenchantButtonState(disenchantBtn, 'normal');
      }
      
      forgeState.isDisenchanting = false;
      forgeState.isDisenchantingInProgress = false;
      
      updateDisenchantStatus(t('mods.betterForge.disenchantCompleted').replace('{dust}', totalDustGained), false, true);
      
    } catch (error) {
      handleError(error, 'showDisenchantCompletionInColumn', false);
    }
  }
  
  function removeEquipmentFromArsenal(equipmentId) {
    try {
      const arsenalGrid = getActiveArsenalEquipmentGrid();
      if (!arsenalGrid) return;
      const arsenalButtons = arsenalGrid.querySelectorAll('button[data-equipment-id]');
      for (const btn of arsenalButtons) {
        if (btn.getAttribute('data-equipment-id') === equipmentId) {
          btn.remove();
          break;
        }
      }
    } catch (error) {
      handleError(error, 'removeEquipmentFromArsenal', false);
    }
  }
  
  
  async function retryFailedDisenchants() {
    if (forgeState.rateLimitedEquipment.size === 0) return;
    
    const equipmentToRetry = Array.from(forgeState.rateLimitedEquipment);
    
    for (const equipmentId of equipmentToRetry) {
      const retryCount = forgeState.rateLimitedEquipmentRetryCount.get(equipmentId) || 0;
      if (retryCount >= 3) {
        forgeState.rateLimitedEquipment.delete(equipmentId);
        forgeState.rateLimitedEquipmentRetryCount.delete(equipmentId);
        continue;
      }
      
      try {
        const result = await disenchantEquipment(equipmentId);
        if (result.success) {
          forgeState.rateLimitedEquipment.delete(equipmentId);
          forgeState.rateLimitedEquipmentRetryCount.delete(equipmentId);
          removeEquipmentFromArsenal(equipmentId);
          removeEquipmentFromLocalInventory(equipmentId);
        } else if (result.status === 429) {
          forgeState.rateLimitedEquipmentRetryCount.set(equipmentId, retryCount + 1);
        } else {
          forgeState.rateLimitedEquipment.delete(equipmentId);
          forgeState.rateLimitedEquipmentRetryCount.delete(equipmentId);
        }
      } catch (error) {
        forgeState.rateLimitedEquipment.delete(equipmentId);
        forgeState.rateLimitedEquipmentRetryCount.delete(equipmentId);
      }
      
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }
  
  // ============================================================================
  // 7. FILTER AND SEARCH UTILITIES
  // ============================================================================

  const TYPE_FILTER_OPTIONS = ['All', 'Type', 'T1', 'T2', 'T3', 'T4', 'T5'];
  const getTypeFilterLabel = (option) => {
    if (option === 'All') return t('common.all');
    if (option === 'Type') return t('mods.betterForge.filterType');
    return option;
  };

  function compareEquipmentByTierThenName(a, b) {
    if (a.tier !== b.tier) return b.tier - a.tier;
    if (a.name !== b.name) return a.name.localeCompare(b.name);
    return a.stat.localeCompare(b.stat);
  }

  function compareEquipmentByNameThenTier(a, b) {
    if (a.name !== b.name) return a.name.localeCompare(b.name);
    if (a.tier !== b.tier) return b.tier - a.tier;
    return a.stat.localeCompare(b.stat);
  }

  function usesTypeSort(typeFilter) {
    return typeFilter === 'type';
  }

  function getEquipmentSortComparator(typeFilter) {
    return usesTypeSort(typeFilter) ? compareEquipmentByNameThenTier : compareEquipmentByTierThenName;
  }

  function sortEquipmentForDisplay(equipment, typeFilter) {
    return [...equipment].sort(getEquipmentSortComparator(typeFilter));
  }
  
  // Centralized type/tier filter logic
  function applyTypeFilter(equipment, typeFilter) {
    if (!typeFilter || typeFilter === 'all' || typeFilter === 'type') {
      return equipment;
    }
    const tierNum = parseInt(typeFilter.substring(1));
    return equipment.filter(equip => equip.tier === tierNum);
  }
  
  // Centralized search logic
  function resolveSearchTerm(searchBarContent, globalSearchTerm) {
    return searchBarContent || globalSearchTerm || '';
  }
  
  // Apply type filter and search filters
  function applyFilters(equipment, searchTerm, typeFilter) {
    let filtered = equipment;
    
    filtered = applyTypeFilter(filtered, typeFilter);
    
    // Apply search filter if present
    if (searchTerm) {
      filtered = filtered.filter(equip => 
        equip.name.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }
    
    return filtered;
  }
  
  // Update search input field
  function updateSearchInput(searchInput, searchTerm, searchBarContent) {
    if (searchInput && !searchBarContent && searchTerm) {
      searchInput.value = searchTerm;
    }
  }
  
  // Update type filter button text
  function updateFilterButtonText(filterBtn, typeFilter) {
    if (filterBtn && typeFilter) {
      const filterIndex = TYPE_FILTER_OPTIONS.findIndex(option => option.toLowerCase() === typeFilter);
      if (filterIndex >= 0) {
        filterBtn.textContent = getTypeFilterLabel(TYPE_FILTER_OPTIONS[filterIndex]);
      }
    }
  }

  // ============================================================================
  // 8. UI COMPONENT CREATION FUNCTIONS
  // ============================================================================
  
  // Helper function to create fallback equipment icon
  function createEquipmentFallbackIcon(container, equipment) {
    const fallbackDiv = document.createElement('div');
    fallbackDiv.style.cssText = 'width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; text-align: center; border: 1px solid #666; background: rgba(255,255,255,0.05);';
    fallbackDiv.textContent = equipment.substring(0, 3);
    container.appendChild(fallbackDiv);
  }
  
  // Generate equipment list dynamically from game data
  function generateEquipmentList() {
    const equipmentList = [];
    const utils = globalThis.state?.utils;
    
    if (!utils) {
      // Fallback to equipment database if game data is unavailable
      return window.equipmentDatabase?.ALL_EQUIPMENT || [];
    }
    
    // Iterate through all equipment IDs in the game
    for (let i = 1; ; i++) {
      try {
        const equipData = utils.getEquipment(i);
        if (equipData && equipData.metadata && equipData.metadata.name) {
          equipmentList.push(equipData.metadata.name);
        } else {
          break; // No more equipment
        }
      } catch {
        break; // Error or end of equipment
      }
    }
    
    // If no equipment found, fall back to equipment database
    if (equipmentList.length === 0) {
      return window.equipmentDatabase?.ALL_EQUIPMENT || [];
    }
    
    return equipmentList.sort(); // Alphabetical order
  }
  
  // Debounce mechanism to prevent rapid successive calls
  let selectionDebounceTimeout = null;
  
  // Generic selection handler factory
  function createSelectionHandler(type, value, updateFunction) {
    return (event) => {
      // Clear any existing debounce timeout
      if (selectionDebounceTimeout) {
        clearTimeout(selectionDebounceTimeout);
      }
      
      // Debounce the selection to prevent rapid successive calls
      selectionDebounceTimeout = setTimeout(() => {
        // Selection is locked while a forge is running
        if (forgeState.isForging || forgeState.isForgingInProgress) {
          updateAutoUpgradeStatus(t('mods.betterForge.stopForgeBeforeSelection'));
          return;
        }

        // Get current state to check for toggle
        const currentState = getCurrentSelection();
        
        // Check if this is a toggle (clicking the same item again)
        let isToggle = false;
        if (type === 'equipment' && currentState.selectedEquipment === value) {
          isToggle = true;
        }
        
        // Clear previous selection based on type
        const container = document.getElementById(`auto-upgrade-${type}-col`);
        if (container) {
          container.querySelectorAll('div').forEach(div => {
            div.classList.remove('selected');
          });
        }
        
        // Apply selection styling to clicked element (only if not toggling)
        let clickedElement = event.target.closest('div');
        
        // For equipment items, we need to find the parent div with the title attribute
        if (type === 'equipment' && clickedElement) {
          // Look for the div that has the title attribute (the equipment container)
          while (clickedElement && !clickedElement.title) {
            clickedElement = clickedElement.parentElement;
          }
        }
        
        if (clickedElement && !isToggle) {
          clickedElement.classList.add('selected');
        }
        
        // Update centralized state
        const newState = { ...currentState };
        
        if (type === 'equipment') {
          newState.selectedEquipment = isToggle ? null : value;
        } else if (type === 'tiers') {
          newState.selectedTier = value;
        } else if (type === 'stats') {
          newState.selectedStat = value;
        }
        
        updateAutoUpgradeSelection(newState.selectedEquipment, newState.selectedTier, newState.selectedStat);
        
        // Call custom update function if provided
        if (updateFunction) {
          updateFunction(newState.selectedEquipment || newState.selectedTier || newState.selectedStat);
        }
      }, 50); // 50ms debounce to prevent rapid successive calls
    };
  }
  
  // Game scrollbar for a list that fills the rest of its box
  function createListScroll(content) {
    const scroll = window.BAPanelStyle.scrollArea(content);
    scroll.style.flex = '1 1 0%';
    scroll.style.minHeight = '0';
    return scroll;
  }

  function createBox({title, content}) {
    const box = document.createElement('div');
    box.style.cssText = 'flex: 1 1 0; display: flex; flex-direction: column; min-height: 0; height: 100%; box-sizing: border-box;';
    
    const titleEl = document.createElement('h2');
    titleEl.className = 'widget-top widget-top-text pixel-font-16';
    titleEl.style.cssText = 'justify-content: center; text-align: center;';
    titleEl.textContent = title;
    box.appendChild(titleEl);
    
    const contentWrapper = document.createElement('div');
    contentWrapper.className = 'column-content-wrapper widget-bottom';
    contentWrapper.style.cssText = 'flex: 1 1 0; min-height: 0; padding: 0; overflow-y: auto; display: flex; flex-direction: column; align-items: center; justify-content: center;';
    
    if (typeof content === 'string') {
      contentWrapper.innerHTML = content;
    } else if (content instanceof HTMLElement) {
      contentWrapper.appendChild(content);
    }
    box.appendChild(contentWrapper);
    return box;
  }

  // ============================================================================
  // 8. FORGE CALCULATION FUNCTIONS
  // ============================================================================
  
  function calculateForgeRequirements(targetTier, currentTier = 1) {
    if (targetTier <= currentTier) {
      return { items: 0, tiers: [] };
    }
    
    // Calculate total T1 items needed: 2^(targetTier - 1)
    const requirements = {
      items: t1ValueOf(targetTier),
      tiers: []
    };
    
    // Calculate the forging steps needed
    for (let tier = 1; tier < targetTier; tier++) {
      const itemsNeeded = Math.pow(2, targetTier - tier - 1);
      requirements.tiers.push({
        tier: tier + 1,
        items: itemsNeeded
      });
    }
    
    return requirements;
  }
  
    function updateDetailsDisplay(equipment, tier, stat) {
    try {
      const detailsContent = document.getElementById('auto-upgrade-details-col');
      if (!detailsContent) return;
      
      // Only skip inventory analysis if we're actively forging
      if (forgeState.isForging === true) {
        return;
      }
      
      if (!equipment) {
        detailsContent.innerHTML = `<div style="text-align: center;">${t('mods.betterForge.selectEquipmentForOptions')}</div>`;
        updateForgeButtonColor(null); // Reset to default (grey)
        updateAutoUpgradeStatus(t('mods.betterForge.selectEquipmentForOptions'));
        return;
      }
      
      if (!tier || !stat) {
        detailsContent.innerHTML = `<div style="text-align: center;">${t('mods.betterForge.selectTierStatForDetails')}</div>`;
        updateForgeButtonColor(null); // Reset to default (grey)
        updateAutoUpgradeStatus(t('mods.betterForge.selectTierStatForDetails'));
        return;
      }
      
      const requirements = calculateForgeRequirements(tier, 1);
      
      if (requirements.items === 0) {
        detailsContent.innerHTML = `<div style="text-align: center;">${t('mods.betterForge.invalidTierSelection')}</div>`;
        updateForgeButtonColor(null); // Reset to default (grey)
        updateAutoUpgradeStatus(t('mods.betterForge.invalidTierSelection'));
        return;
      }
      
      // Create equipment icon container
      const iconContainer = document.createElement('div');
      iconContainer.style.cssText = 'display: flex; justify-content: center; margin-bottom: 6px; margin-top: 4px;';
      
      // Get equipment game ID and create icon
      const equipmentMap = buildEquipmentMap();
      const gameId = equipmentMap.get(equipment.toLowerCase());
      
      if (gameId && globalThis.state?.utils?.getEquipment) {
        try {
          const equipData = globalThis.state.utils.getEquipment(gameId);
          if (equipData && equipData.metadata && equipData.metadata.spriteId && api?.ui?.components?.createItemPortrait) {
            const itemPortrait = api.ui.components.createItemPortrait({
              itemId: equipData.metadata.spriteId,
              stat: stat,
              tier: tier,
              onClick: () => {} // No action needed for display
            });
            
            iconContainer.appendChild(itemPortrait);
          } else {
            createEquipmentFallbackIcon(iconContainer, equipment);
          }
        } catch (e) {
          console.warn(`[Better Forge] Error creating equipment icon for ${equipment}:`, e);
          createEquipmentFallbackIcon(iconContainer, equipment);
        }
      } else {
        // Fallback to text if no game ID found
        createEquipmentFallbackIcon(iconContainer, equipment);
      }
      
      // Check if forging is possible
      const canForge = checkIfCanForge(getItemCountsByTier(equipment, stat, tier), tier);
      
      // Create status message
      const statusDiv = document.createElement('div');
      statusDiv.style.cssText = 'text-align: center; margin-top: 4px;';
      
      if (canForge.canForge) {
        const dustCost = calculateDustCost(equipment, stat, tier);
        const userDust = getUserCurrentDust();
        
        if (userDust >= dustCost) {
          statusDiv.className = 'text-valid';
          statusDiv.textContent = t('mods.betterForge.costDust').replace('{dust}', dustCost);
          // Update forge button color - can forge
          updateForgeButtonColor(true);
        } else {
          statusDiv.className = 'text-invalid';
          statusDiv.textContent = t('mods.betterForge.notEnoughDust');
          // Update forge button color - cannot forge
          updateForgeButtonColor(false);
        }
      } else {
        statusDiv.className = 'text-invalid';
        statusDiv.textContent = t('mods.betterForge.notEnoughItems');
        // Update forge button color - cannot forge
        updateForgeButtonColor(false);
      }
        
        // Clear and populate content
      detailsContent.innerHTML = '';
      detailsContent.appendChild(iconContainer);
      detailsContent.appendChild(statusDiv);
      
      // Update status based on inventory
      updateAutoUpgradeStatusBasedOnInventory(equipment, tier, stat, canForge);
      
      // Highlight equipment that will be consumed
      highlightEquipmentForForging(equipment, stat, tier);
      
    } catch (error) {
      console.error('[Better Forge] Error updating details display:', error);
      const detailsContent = document.getElementById('auto-upgrade-details-col');
      if (detailsContent) {
        detailsContent.innerHTML = `<div class="text-invalid" style="text-align: center;">${t('mods.betterForge.errorCalculating')}</div>`;
      }
    }
  }

  // ============================================================================
  // 9. INVENTORY CHECKING AND STATUS FUNCTIONS
  // ============================================================================
  
  function parseDustAmount(value) {
    if (value == null) return null;
    if (typeof value === 'number') {
      return Number.isFinite(value) ? Math.max(0, value) : null;
    }
    if (typeof value === 'object') {
      const nested = value.count ?? value.amount ?? value.quantity;
      if (typeof nested === 'number' && Number.isFinite(nested)) {
        return Math.max(0, nested);
      }
    }
    if (typeof value === 'string') {
      const parsed = Number(value.replace(/,/g, ''));
      return Number.isFinite(parsed) ? Math.max(0, parsed) : null;
    }
    return null;
  }

  function readDustFromPlayerState(state) {
    if (!state) return 0;
    const candidates = [
      state.inventory?.dust,
      state.context?.inventory?.dust,
      state.dust,
      state.context?.dust,
    ];
    for (const candidate of candidates) {
      const parsed = parseDustAmount(candidate);
      if (parsed != null) return parsed;
    }
    return 0;
  }

  function formatDustDisplay(amount) {
    const safe = Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
    return safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function getUserCurrentDust() {
    try {
      return readDustFromPlayerState(globalThis.state?.player?.getSnapshot());
    } catch (error) {
      console.error('[Better Forge] Error getting user dust:', error);
      return 0;
    }
  }
  
  // Shared forge calculation utilities
  function getMatchingInventoryItems(equipment, stat, targetTier = null) {
    const userInventory = getUserOwnedEquipment();
    
    // Get newly forged items from intermediate results
    const intermediateItems = [];
    for (let tier = 1; tier <= 4; tier++) {
      const intermediateIds = forgeState.intermediateResults.get(tier) || [];
      intermediateIds.forEach(id => {
        // Create placeholder item for intermediate results
        intermediateItems.push({
          id: id,
          gameId: 29, // Default game ID
          name: equipment,
          tier: tier,
          stat: stat,
          count: 1
        });
      });
    }

    
    // Combine user inventory with newly forged items
    const allItems = [...userInventory, ...intermediateItems];
    
    const filteredItems = allItems.filter(item => 
      item.name === equipment && 
      item.stat && 
      item.stat.toLowerCase() === stat.toLowerCase() &&
      item.tier < 5 && // Exclude T5 items
      (targetTier === null || item.tier < targetTier) // Exclude target tier items
    );
    
    return filteredItems;
  }
  
  function groupItemsByTier(items) {
    const itemsByTier = {};
    items.forEach(item => {
      if (!itemsByTier[item.tier]) {
        itemsByTier[item.tier] = [];
      }
      itemsByTier[item.tier].push(item);
    });
    
    return itemsByTier;
  }
  
  // { tier: count } of owned items below targetTier for equipment+stat.
  function getItemCountsByTier(equipment, stat, targetTier) {
    const itemsByTier = groupItemsByTier(getMatchingInventoryItems(equipment, stat, targetTier));
    const counts = {};
    Object.keys(itemsByTier).forEach(tierKey => {
      counts[tierKey] = itemsByTier[tierKey].length;
    });
    return counts;
  }

  function calculateT1Equivalents(itemsByTier) {
    let total = 0;
    Object.keys(itemsByTier).forEach(tier => {
      const tierNum = parseInt(tier);
      const count = Array.isArray(itemsByTier[tierNum]) ? itemsByTier[tierNum].length : (itemsByTier[tierNum] || 0);
      const t1Value = t1ValueOf(tierNum);
      const tierContribution = (count || 0) * t1Value;
      
      total += tierContribution;
    });
    
    return total;
  }
  
  function calculateItemsToConsume(equipment, stat, targetTier) {
    const matchingItems = getMatchingInventoryItems(equipment, stat, targetTier);
    const itemsByTier = groupItemsByTier(matchingItems);
    
    // Calculate total T1 equivalents needed
    const totalT1Needed = t1ValueOf(targetTier);
    const existingT1Equivalent = calculateT1Equivalents(itemsByTier);
    
    // If we don't have enough items, return empty array
    if (existingT1Equivalent < totalT1Needed) {
      return [];
    }
    
    // Calculate which items to consume, prioritizing higher tiers
    const itemsToConsume = [];
    let remainingT1Needed = totalT1Needed;
    
    // Start from highest tier and work down (excluding T5)
    for (let tier = Math.min(targetTier - 1, 4); tier >= 1; tier--) {
      const availableItems = itemsByTier[tier] || [];
      if (availableItems.length > 0 && remainingT1Needed > 0) {
        const t1Value = t1ValueOf(tier);
        const maxCanUse = Math.min(availableItems.length, Math.floor(remainingT1Needed / t1Value));
        
        if (maxCanUse > 0) {
          // Add the items that will be consumed
          for (let i = 0; i < maxCanUse; i++) {
            itemsToConsume.push(availableItems[i]);
          }
          remainingT1Needed -= maxCanUse * t1Value;
        }
      }
    }
    
    return itemsToConsume;
  }
  
  function calculateDustCost(equipment, stat, targetTier) {
    // Calculate dust cost based on actual forging steps needed
    // 2x T1 to 1x T2 = 50 dust
    // 2x T2 to 1x T3 = 100 dust
    // 2x T3 to 1x T4 = 150 dust
    // 2x T4 to 1x T5 = 200 dust
    
    const matchingItems = getMatchingInventoryItems(equipment, stat, targetTier);
    const itemsByTier = groupItemsByTier(matchingItems);
    
    // Convert to count-based format for dust calculation
    const itemsByTierCount = {};
    Object.keys(itemsByTier).forEach(tier => {
      itemsByTierCount[tier] = itemsByTier[tier].length;
    });
    
    // Calculate total T1 equivalents needed
    const totalT1Needed = t1ValueOf(targetTier);
    const existingT1Equivalent = calculateT1Equivalents(itemsByTier);
    
    // If we don't have enough items, return 0 (can't forge)
    if (existingT1Equivalent < totalT1Needed) {
      return 0;
    }
    
    // Calculate cost for each forging step, accounting for existing inventory
    let totalCost = 0;
    let itemsNeeded = {};
    let itemsAvailable = {};
    
    // Initialize what we need and what we have
    for (let tier = 1; tier <= targetTier; tier++) {
      itemsNeeded[tier] = Math.pow(2, targetTier - tier);
      itemsAvailable[tier] = itemsByTierCount[tier] || 0;
    }
    
    // Calculate actual forging operations needed, accounting for higher tier contributions
    for (let tier = 1; tier < targetTier; tier++) {
      const nextTier = tier + 1;
      
      // How many items we need at the next tier
      let neededAtNextTier = itemsNeeded[nextTier];
      
      // How many we already have at the next tier
      let haveAtNextTier = itemsAvailable[nextTier];
      
      // Account for higher tier items that can contribute to this tier's needs
      for (let higherTier = nextTier + 1; higherTier <= targetTier; higherTier++) {
        const higherTierItems = itemsAvailable[higherTier] || 0;
        const contribution = higherTierItems * Math.pow(2, higherTier - nextTier);
        neededAtNextTier = Math.max(0, neededAtNextTier - contribution);
      }
      
      // How many we need to forge at this tier
      const needToForge = Math.max(0, neededAtNextTier - haveAtNextTier);
      
      // Each forging operation consumes 2 items and produces 1
      const forgingOperations = needToForge;
      
      // Add cost for this tier's forging operations
      const costPerOperation = 50 * tier; // T1->T2=50, T2->T3=100, etc.
      totalCost += forgingOperations * costPerOperation;
    }
    
    return totalCost;
  }
  
  function updateAutoUpgradeStatus(message) {
    try {
      const statusText = document.getElementById('auto-upgrade-status');
      if (statusText) {
        statusText.textContent = message;
      }
    } catch (error) {
      console.error('[Better Forge] Error updating auto-upgrade status:', error);
    }
  }

  function updateAutoUpgradeStatusElement(element) {
    try {
      const statusText = document.getElementById('auto-upgrade-status');
      if (statusText) {
        statusText.innerHTML = '';
        statusText.appendChild(element);
      }
    } catch (error) {
      console.error('[Better Forge] Error updating auto-upgrade status element:', error);
    }
  }

  function updateForgeButtonColor(canForge) {
    try {
      const forgeBtn = document.getElementById('auto-upgrade-forge-btn');
      if (!forgeBtn) return;
      
      // Green when it can be forged, red text when dust or items are missing
      const classes = window.BAPanelStyle.classes;
      forgeBtn.className = canForge === true ? classes.buttonPrimary : classes.button;
      forgeBtn.classList.toggle('text-invalid', canForge === false);
    } catch (error) {
      console.error('[Better Forge] Error updating forge button color:', error);
    }
  }
  
  function highlightEquipmentForForging(equipment, stat, targetTier) {
    try {
      // Clear previous highlights and tracked equipment
      forgeState.highlightedEquipment.clear();
      const allEquipmentButtons = document.querySelectorAll('button[data-equipment-id]');
      allEquipmentButtons.forEach(btn => {
        btn.style.background = 'none';
        btn.style.border = 'none';
        btn.style.position = 'static';
        btn.style.zIndex = 'auto';
        
        // Also reset the inner equipment portrait
        const equipmentPortrait = btn.querySelector('.equipment-portrait');
        if (equipmentPortrait) {
          equipmentPortrait.style.background = '';
          equipmentPortrait.style.position = '';
          equipmentPortrait.style.zIndex = '';
          
          // Remove stripe overlay
          const stripeOverlay = equipmentPortrait.querySelector('.stripe-overlay');
          if (stripeOverlay) {
            stripeOverlay.remove();
          }
        }
      });
      
      // If no equipment, tier, or stat selected, don't highlight anything
      if (!equipment || !stat || !targetTier) {
        return;
      }

      const modalGrid = getBetterForgeModalArsenalGrid();
      if (!modalGrid) {
        return;
      }
      
      // Calculate which items will be consumed (excludes target tier items)
      let itemsToConsume = calculateItemsToConsume(equipment, stat, targetTier);
      
      // If we're currently forging, also include equipment from remaining forge queue
      if (forgeState.isForging && forgeState.forgeQueue.length > 0) {
        const userInventory = getUserOwnedEquipment();
        const queueItems = [];
        
        // Get all equipment IDs that will be used in remaining forge steps
        forgeState.forgeQueue.forEach(step => {
          if (step.equipA && step.equipB) {
            const itemA = userInventory.find(item => item.id === step.equipA);
            const itemB = userInventory.find(item => item.id === step.equipB);
            if (itemA) queueItems.push(itemA);
            if (itemB) queueItems.push(itemB);
          }
        });
        
        // Add intermediate results that will be used
        for (let tier = 1; tier <= 4; tier++) {
          const intermediateIds = forgeState.intermediateResults.get(tier) || [];
          intermediateIds.forEach(id => {
            const item = userInventory.find(item => item.id === id);
            if (item) queueItems.push(item);
          });
        }
        
        // Combine with calculated items and remove duplicates
        const allItems = [...itemsToConsume, ...queueItems];
        const uniqueItems = allItems.filter((item, index, self) => 
          index === self.findIndex(t => t.id === item.id)
        );
        itemsToConsume = uniqueItems;
      }
      
      // Highlight the items that will be consumed and track their IDs (modal Arsenal only)
      itemsToConsume.forEach(item => {
        const equipmentButton = modalGrid.querySelector(`button[data-equipment-id="${item.id}"]`);
        if (equipmentButton) {
          // Track this equipment ID for forging
          forgeState.highlightedEquipment.add(item.id);
          
          // Find the inner equipment portrait element
          const equipmentPortrait = equipmentButton.querySelector('.equipment-portrait');
          if (equipmentPortrait) {
            // Create an overlay div for the stripes
            let stripeOverlay = equipmentPortrait.querySelector('.stripe-overlay');
            if (!stripeOverlay) {
              stripeOverlay = document.createElement('div');
              stripeOverlay.className = 'stripe-overlay';
              stripeOverlay.style.cssText = `
                position: absolute;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: repeating-linear-gradient(
                  45deg,
                  transparent,
                  transparent 4px,
                  rgba(255, 0, 0, 0.3) 4px,
                  rgba(255, 0, 0, 0.3) 8px
                );
                z-index: 100;
                pointer-events: none;
              `;
              equipmentPortrait.appendChild(stripeOverlay);
            }
          }
          
          equipmentButton.style.border = '2px solid #ff4444';
          equipmentButton.style.position = 'relative';
          equipmentButton.style.zIndex = '10';
        }
      });
      
    } catch (error) {
      console.error('[Better Forge] Error highlighting equipment for forging:', error);
    }
  }
  
  // Centralized state management functions
  function updateAutoUpgradeSelection(equipment, tier, stat) {
    // Reset forge confirmation mode if user changes selection
    resetForgeConfirmationModeIfActive();
    
    autoUpgradeState.selectedEquipment = equipment;
    autoUpgradeState.selectedTier = tier;
    autoUpgradeState.selectedStat = stat;
    
    // Update details display with new selection
    updateDetailsDisplay(equipment, tier, stat);
    
    // Filter col1 equipment display based on selected equipment
    filterCol1BySelectedEquipment(equipment);
  }
  
  function getCurrentSelection() {
    return {
      selectedEquipment: autoUpgradeState.selectedEquipment,
      selectedTier: autoUpgradeState.selectedTier,
      selectedStat: autoUpgradeState.selectedStat
    };
  }
  
  function resetBetterForgeModalSessionState() {
    equipmentButtonCache.clear();
    autoUpgradeState.selectedEquipment = null;
    autoUpgradeState.selectedTier = null;
    autoUpgradeState.selectedStat = null;
    forgeState.selectedEquipmentFilter = null;
    forgeState.highlightedEquipment.clear();
    forgeState.globalSearchTerm = '';
    forgeState.globalTypeFilter = 'all';
  }

  
  // Clear only visual selection without affecting search
  function clearAutoUpgradeVisualSelection() {
    // Reset forge confirmation mode if clearing selection
    resetForgeConfirmationModeIfActive();
    
    // Clear equipment filter FIRST before checking search bar
    forgeState.selectedEquipmentFilter = null;

    // Unlock the search bar (it was disabled + filled while an equipment was selected)
    setSearchInputLockedToEquipment(null);

    autoUpgradeState.selectedEquipment = null;
    autoUpgradeState.selectedTier = null;
    autoUpgradeState.selectedStat = null;
    forgeState.highlightedEquipment.clear();

    // Apply appropriate filtering based on search bar content
    setTimeout(() => {
      const dialog = document.querySelector('div[role="dialog"][data-state="open"]');
      if (dialog) {
        const actualMainContent = dialog.querySelector('.modal-content') || 
                                 dialog.querySelector('[class*="content"]') ||
                                 dialog.children[1];
        
        if (actualMainContent) {
          const scrollArea = actualMainContent.querySelector('div[style*="grid-template-columns: repeat(6, 34px)"]');
          const searchInput = actualMainContent.querySelector('input[type="text"]');
          
          if (scrollArea) {
            const allEquipment = getUserOwnedEquipment();
            
            // Resolve search term using centralized logic
            const searchBarContent = searchInput ? searchInput.value.trim() : '';
            const globalSearchTerm = forgeState.globalSearchTerm || '';
            const searchTerm = resolveSearchTerm(searchBarContent, globalSearchTerm);
            
            // Update filter button using centralized logic
            const filterBtn = actualMainContent.querySelector('#better-forge-type');
            updateFilterButtonText(filterBtn, forgeState.globalTypeFilter);
            
            if (searchTerm) {
              // Apply search filter if search bar has text or global search term exists
              // Update search input field using centralized logic
              updateSearchInput(searchInput, searchTerm, searchBarContent);
              
              // Apply filters using centralized logic
              const equipmentToSearch = applyFilters(allEquipment, searchTerm, forgeState.globalTypeFilter);
              
              applyEquipmentSearch(scrollArea, searchTerm, equipmentToSearch, transferToDisenchant);
            } else {
              // Apply tier filter even when no search term
              const equipmentToShow = applyFilters(allEquipment, '', forgeState.globalTypeFilter);
              
              renderEquipmentList(scrollArea, equipmentToShow, transferToDisenchant);
            }
          }
        }
      }
    }, 100);
  }
  
  // Lock the Arsenal (col1) search bar to a selected auto-upgrade equipment.
  // Passing a name fills the field and disables it (greyed out); passing a
  // falsy value re-enables and clears it.
  function setSearchInputLockedToEquipment(equipmentName, inputEl) {
    try {
      const searchInput = inputEl || document.getElementById('better-forge-search');
      if (!searchInput) return;

      if (equipmentName) {
        // Selecting an equipment discards any prior free-text search ("wh" etc.)
        forgeState.globalSearchTerm = '';

        searchInput.value = equipmentName;
        searchInput.disabled = true;
        searchInput.title = t('mods.betterForge.deselectToSearch');
        searchInput.style.opacity = '0.5';
        searchInput.style.cursor = 'not-allowed';
      } else {
        searchInput.disabled = false;
        searchInput.title = '';
        searchInput.style.opacity = '';
        searchInput.style.cursor = '';
        // Restore any free-text search term the user had typed before selecting
        const restored = forgeState.globalSearchTerm || '';
        if (searchInput.value !== restored) {
          searchInput.value = restored;
        }
      }
    } catch (error) {
      console.warn('[Better Forge] Error locking search input to equipment:', error);
    }
  }

  // Scroll a named item in the auto-upgrade equipment list into view, moving only
  // that list's own scrollbar (not the modal / page).
  function scrollAutoUpgradeItemIntoView(equipmentName) {
    try {
      if (!equipmentName) return;
      const col = document.getElementById('auto-upgrade-equipment-col');
      if (!col) return;

      const target = equipmentName.toLowerCase();
      const item = Array.from(col.querySelectorAll('.auto-upgrade-item')).find(el =>
        (el.getAttribute('title') || el.textContent || '').toLowerCase() === target
      );
      if (!item) return;

      const viewport = col.closest('.ba-scroll-viewport');
      if (!viewport) return;
      const viewRect = viewport.getBoundingClientRect();
      const itemRect = item.getBoundingClientRect();
      viewport.scrollTop += (itemRect.top - viewRect.top) - (viewport.clientHeight - item.clientHeight) / 2;
    } catch (error) {
      console.warn('[Better Forge] Error scrolling auto-upgrade item into view:', error);
    }
  }

  // Filter col1 equipment display based on selected equipment type
  function filterCol1BySelectedEquipment(selectedEquipment) {
    try {
      // Remember what was selected so we can restore the list's scroll position on deselect
      const previousEquipment = forgeState.selectedEquipmentFilter;

      // Store the selected equipment for when the modal opens
      if (selectedEquipment) {
        forgeState.selectedEquipmentFilter = selectedEquipment;
      } else {
        forgeState.selectedEquipmentFilter = null;
      }

      // Reflect the selection in the search bar (fill + disable, or clear + enable)
      setSearchInputLockedToEquipment(selectedEquipment);

      // Auto-upgrade equipment list: show only the selected item, or all when deselected
      if (selectedEquipment) {
        filterAutoUpgradeEquipmentList(selectedEquipment, null, true);
      } else {
        filterAutoUpgradeEquipmentList('');
        // Keep the just-deselected item in view instead of snapping back to the top
        scrollAutoUpgradeItemIntoView(previousEquipment);
      }

      // If modal is already open, apply the search filter immediately
      const dialog = document.querySelector('div[role="dialog"][data-state="open"]');
      
      if (dialog) {
        // Look for content inside the dialog
        const actualMainContent = dialog.querySelector('.modal-content') || 
                                 dialog.querySelector('[class*="content"]') ||
                                 dialog.children[1]; // Usually the second child is the content
        
        if (actualMainContent) {
          const scrollArea = actualMainContent.querySelector('div[style*="grid-template-columns: repeat(6, 34px)"]');
          
          if (scrollArea) {
            // Get all equipment and apply search filter directly
            const allEquipment = getUserOwnedEquipment();
            
            // Use global search term if no equipment selected, otherwise use equipment filter
            const searchTerm = selectedEquipment || forgeState.globalSearchTerm || '';
            applyEquipmentSearch(scrollArea, searchTerm, allEquipment, transferToDisenchant);
          }
        }
      }
      
    } catch (error) {
      console.warn('[Better Forge] Error filtering col1 equipment:', error);
    }
  }

  // Filter the auto-upgrade tab's "Equipment" list to match the Arsenal (col1) search term.
  // Purely a show/hide pass over the existing .auto-upgrade-item nodes.
  function filterAutoUpgradeEquipmentList(searchTerm, container, exact) {
    try {
      const col = container || document.getElementById('auto-upgrade-equipment-col');
      if (!col) return;

      const term = (searchTerm || '').toString().toLowerCase().trim();
      const items = col.querySelectorAll('.auto-upgrade-item');
      let visibleCount = 0;

      items.forEach(item => {
        const name = (item.getAttribute('title') || item.textContent || '').toLowerCase();
        const isMatch = !term || (exact ? name === term : name.includes(term));
        item.style.display = isMatch ? '' : 'none';
        if (isMatch) visibleCount++;
      });

      // Manage a lightweight "no results" placeholder
      let emptyMsg = col.querySelector('.auto-upgrade-equipment-empty');
      if (term && visibleCount === 0) {
        if (!emptyMsg) {
          emptyMsg = document.createElement('div');
          emptyMsg.className = 'auto-upgrade-equipment-empty';
          emptyMsg.style.cssText = 'color:rgb(160,160,160);text-align:center;padding:8px;word-wrap:break-word;overflow-wrap:break-word;';
          col.appendChild(emptyMsg);
        }
        emptyMsg.textContent = t('mods.betterForge.noEquipmentMatching').replace('{search}', searchTerm);
        emptyMsg.style.display = '';
      } else if (emptyMsg) {
        emptyMsg.style.display = 'none';
      }
    } catch (error) {
      console.warn('[Better Forge] Error filtering auto-upgrade equipment list:', error);
    }
  }

  function reapplyHighlighting() {
    // Re-apply highlighting based on current selection
    const { selectedEquipment, selectedTier, selectedStat } = getCurrentSelection();
    if (selectedEquipment && selectedTier && selectedStat) {
      highlightEquipmentForForging(selectedEquipment, selectedStat, selectedTier);
    }
  }

    function createEquipmentIcon(equipmentName, stat, tier, count = 1, gameId = null) {
    
    const container = document.createElement('div');
    container.style.cssText = `
      display: inline-flex;
      align-items: center;
      gap: 2px;
      margin: 0 1px;
    `;

    // Create equipment portrait
    const portrait = document.createElement('div');
    portrait.style.cssText = `
      position: relative;
      width: 34px;
      height: 34px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(0, 0, 0, 0.3);
      margin-top: 4px;
    `;

    // Add rarity background using the game's rarity system
    const rarityBg = document.createElement('div');
    rarityBg.className = 'has-rarity absolute inset-0 z-1 opacity-80';
    rarityBg.setAttribute('data-rarity', Math.min(5, tier));
    portrait.appendChild(rarityBg);

    // Simplified sprite creation using the game's existing system
    let spriteAdded = false;
    try {
      // Get the correct gameId - try to find any item with the same equipment name, regardless of stat
      let targetGameId = gameId;
      if (!targetGameId) {
        const userInventory = getUserOwnedEquipment();
        // First try to find exact match (name + stat)
        let matchingItem = userInventory.find(item => 
          item.name === equipmentName && item.stat && item.stat.toLowerCase() === stat.toLowerCase()
        );
        
        // If no exact match, try to find any item with the same equipment name
        if (!matchingItem) {
          matchingItem = userInventory.find(item => item.name === equipmentName);
        }
        
        targetGameId = matchingItem ? matchingItem.gameId : null;
      }

      if (targetGameId && globalThis.state?.utils?.getEquipment) {
        const equipData = globalThis.state.utils.getEquipment(targetGameId);
        if (equipData?.metadata?.spriteId) {
          // Use the game's sprite system directly
          const spriteContainer = document.createElement('div');
          spriteContainer.className = `sprite item id-${equipData.metadata.spriteId}`;
          
          const viewport = document.createElement('div');
          viewport.className = 'viewport';
          
          const img = document.createElement('img');
          img.alt = equipmentName;
          img.className = 'spritesheet';
          img.setAttribute('data-cropped', 'false');
          img.style.cssText = '--cropX: 0; --cropY: 0';
          
          viewport.appendChild(img);
          spriteContainer.appendChild(viewport);
          spriteContainer.style.cssText = `
            width: 30px;
            height: 30px;
          `;
          portrait.appendChild(spriteContainer);
          spriteAdded = true;
        }
      }
    } catch (e) {
      // Silently handle sprite creation errors
    }
    
    // Fallback to text if no sprite was added
    if (!spriteAdded) {
      const text = document.createElement('span');
      text.textContent = equipmentName.charAt(0).toUpperCase();
      text.className = 'pixel-font-14 text-whiteHighlight';
      portrait.appendChild(text);
    }

    // Add stat icon
    const statIcon = document.createElement('img');
    statIcon.style.cssText = `
      position: absolute;
      bottom: -2px;
      left: -2px;
      width: 12px;
      height: 12px;
      image-rendering: pixelated;
    `;
    
    const statType = stat.toLowerCase();
    if (statType === 'ad' || statType === 'attackdamage') {
      statIcon.src = '/assets/icons/attackdamage.png';
    } else if (statType === 'ap' || statType === 'abilitypower') {
      statIcon.src = '/assets/icons/abilitypower.png';
    } else if (statType === 'hp' || statType === 'health') {
      statIcon.src = '/assets/icons/heal.png';
    } else if (statType === 'armor') {
      statIcon.src = '/assets/icons/armor.png';
    } else if (statType === 'mr' || statType === 'magicresist') {
      statIcon.src = '/assets/icons/magicresist.png';
    } else {
      statIcon.src = '/assets/icons/attackdamage.png';
    }
    portrait.appendChild(statIcon);

    // Add quantity label (replacing tier label)
    const quantityLabel = document.createElement('div');
    quantityLabel.className = 'pixel-font-14 text-whiteHighlight';
    quantityLabel.textContent = `x${count}`;
    quantityLabel.style.cssText = `
      position: absolute;
      top: -8px;
      right: -8px;
      padding: 0 3px;
      min-width: 12px;
      text-align: center;
      z-index: 10;
      margin-top: 8px;
    `;
    
    // Set quantity label background color based on tier
    const tierColors = {
      1: '#999999', // Gray
      2: '#2ecc71', // Green
      3: '#3498db', // Blue
      4: '#9b59b6', // Purple
      5: '#f39c12'  // Orange
    };
    quantityLabel.style.background = tierColors[tier] || '#999999';
    portrait.appendChild(quantityLabel);

    container.appendChild(portrait);

    return container;
  }

  // Unified forge path visualization function
  function createForgePathVisualization(equipment, stat, targetTier, forgeSteps, isMissing = false) {
    const container = document.createElement('div');
    container.style.cssText = `
      display: flex;
      align-items: center;
      gap: 2px;
      flex-wrap: wrap;
    `;

    // Get gameId from existing inventory data
    const userInventory = getUserOwnedEquipment();
    let matchingItem = userInventory.find(item => 
      item.name === equipment && item.stat && item.stat.toLowerCase() === stat.toLowerCase()
    );
    
    // If no exact match, try to find any item with the same equipment name
    if (!matchingItem) {
      matchingItem = userInventory.find(item => item.name === equipment);
    }
    
    const gameId = matchingItem ? matchingItem.gameId : null;

    if (isMissing) {
      // Show missing items display
      const missingLabel = document.createElement('span');
      missingLabel.textContent = t('mods.betterForge.needLabel');
      missingLabel.className = 'text-invalid';
      container.appendChild(missingLabel);

      // Calculate total T1 items needed for the target tier
      const totalT1Needed = t1ValueOf(targetTier);
      
      // Use the same calculation method as checkIfCanForge for consistency
      const matchingItems = getMatchingInventoryItems(equipment, stat, targetTier);
      const itemsByTier = groupItemsByTier(matchingItems);
      const existingT1Equivalent = calculateT1Equivalents(itemsByTier);
      
      const actualT1Needed = Math.max(0, totalT1Needed - existingT1Equivalent);
      
      // Show T1 → target tier
      const t1Item = createEquipmentIcon(equipment, stat, 1, actualT1Needed, gameId);
      container.appendChild(t1Item);
      
      // Add arrow
      const arrow = document.createElement('span');
      arrow.textContent = '→';
      arrow.className = 'text-whiteHighlight';
      arrow.style.margin = '0 2px';
      container.appendChild(arrow);
      
      // Add target tier item
      const targetItem = createEquipmentIcon(equipment, stat, targetTier, 1, gameId);
      container.appendChild(targetItem);
    } else {
      // Show forge path - only show what will be consumed from inventory
      const pathElements = [];
      
      // Get consumption steps (items that will be consumed)
      const consumeSteps = forgeSteps.filter(step => step.action === 'consume');
      
      if (consumeSteps.length > 0) {
        // Add all items that will be consumed
        consumeSteps.forEach((step, index) => {
          if (index > 0) {
            // Add plus sign between multiple items
            const plusSign = document.createElement('span');
            plusSign.textContent = '+';
            plusSign.className = 'text-whiteHighlight';
      plusSign.style.margin = '0 2px';
            pathElements.push(plusSign);
          }
          
          pathElements.push(createEquipmentIcon(equipment, stat, step.tier, step.count, gameId));
        });
      }

      // Add arrow to target
      if (pathElements.length > 0) {
        const arrow = document.createElement('span');
        arrow.textContent = '→';
        arrow.className = 'text-whiteHighlight';
      arrow.style.margin = '0 2px';
        pathElements.push(arrow);
      }

      // Add target item
      pathElements.push(createEquipmentIcon(equipment, stat, targetTier, 1, gameId));

      // Add all elements to container
      pathElements.forEach(element => container.appendChild(element));
    }

    return container;
  }
  
  // canForge: result of checkIfCanForge for this exact selection, when the caller already has it.
  function updateAutoUpgradeStatusBasedOnInventory(equipment, tier, stat, knownCanForge = null) {
    try {
      const requirements = calculateForgeRequirements(tier, 1);

      if (requirements.items === 0) {
        updateAutoUpgradeStatus(t('mods.betterForge.invalidTierSelection'));
        return;
      }

      const canForge = knownCanForge || checkIfCanForge(getItemCountsByTier(equipment, stat, tier), tier);

      if (canForge.canForge) {
        const forgeSteps = canForge.forgeSteps;
        const statusElement = createForgePathVisualization(equipment, stat, tier, forgeSteps, false);
        updateAutoUpgradeStatusElement(statusElement);
      } else {
        const missing = canForge.missing;
        const statusElement = createForgePathVisualization(equipment, stat, tier, [], true);
        updateAutoUpgradeStatusElement(statusElement);
      }
      
    } catch (error) {
      console.error('[Better Forge] Error checking inventory for auto-upgrade:', error);
      updateAutoUpgradeStatus(t('mods.betterForge.errorCheckingInventory'));
    }
  }
  
  function generateForgingSteps(itemsToConsume, targetTier) {
    const steps = [];
    const availableItems = { ...itemsToConsume };
    
    // Calculate what we actually need to reach the target tier
    let currentTier = 1;
    let remainingT1Needed = t1ValueOf(targetTier);
    
    // Start from highest available tier and work down to find the most efficient path
    for (let tier = Math.min(targetTier - 1, 4); tier >= 1; tier--) {
      const available = availableItems[tier] || 0;
      if (available > 0) {
        const t1Value = t1ValueOf(tier);
        const maxCanUse = Math.min(available, Math.floor(remainingT1Needed / t1Value));
        
        if (maxCanUse > 0) {
          // Consume these items
          availableItems[tier] = available - maxCanUse;
          remainingT1Needed -= maxCanUse * t1Value;
          
          // If we consumed items, we might need to create steps to bridge gaps
          if (tier < targetTier - 1) {
            // We need to create items at tier+1 to reach target
            const itemsNeededAtNextTier = Math.pow(2, targetTier - tier - 2);
            if (itemsNeededAtNextTier > 0) {
              steps.push({
                action: 'forge',
                fromTier: tier,
                toTier: tier + 1,
                count: Math.min(maxCanUse, itemsNeededAtNextTier * 2),
                itemsNeeded: Math.min(maxCanUse, itemsNeededAtNextTier * 2)
              });
            }
          }
        }
      }
    }
    
    // If we still need items, create steps to bridge the remaining gap
    if (remainingT1Needed > 0) {
      // Find the highest tier where we can create items
      for (let tier = 1; tier < targetTier - 1; tier++) {
        const available = availableItems[tier] || 0;
        if (available >= 2) {
          const canForge = Math.floor(available / 2);
          steps.push({
            action: 'forge',
            fromTier: tier,
            toTier: tier + 1,
            count: canForge,
            itemsNeeded: canForge * 2
          });
          
          // Update available items
          availableItems[tier] = available - (canForge * 2);
          availableItems[tier + 1] = (availableItems[tier + 1] || 0) + canForge;
        }
      }
    }
    
    return steps;
  }
  
  function checkIfCanForge(itemsByTier, targetTier) {
    const result = {
      canForge: false,
      forgeSteps: [],
      missing: []
    };
    
    // Calculate total T1 equivalents needed
    const totalT1Needed = t1ValueOf(targetTier);
    const existingT1Equivalent = calculateT1Equivalents(itemsByTier);
    
    if (existingT1Equivalent >= totalT1Needed) {
      // We can forge!
      result.canForge = true;
      
      // Prioritize using higher tier items first
      let remainingT1Needed = totalT1Needed;
      const itemsToConsume = {};
      
      // Start from highest tier and work down (excluding T5)
      for (let tier = Math.min(targetTier - 1, 4); tier >= 1; tier--) {
        const available = Array.isArray(itemsByTier[tier]) ? itemsByTier[tier].length : (itemsByTier[tier] || 0);
        if (available > 0 && remainingT1Needed > 0) {
          const t1Value = t1ValueOf(tier);
          const maxCanUse = Math.min(available, Math.floor(remainingT1Needed / t1Value));
          
          if (maxCanUse > 0) {
            itemsToConsume[tier] = maxCanUse;
            remainingT1Needed -= maxCanUse * t1Value;
          }
        }
      }
      
      // Add consumption steps
      Object.keys(itemsToConsume).forEach(tier => {
        const tierNum = parseInt(tier);
        result.forgeSteps.push({
          action: 'consume',
          count: itemsToConsume[tierNum],
          tier: tierNum
        });
      });
      
      // Generate forging steps to reach target tier
      const forgingSteps = generateForgingSteps(itemsToConsume, targetTier);
      result.forgeSteps.push(...forgingSteps);
    } else {
      // We can't forge, calculate what's missing
      const missingT1 = totalT1Needed - existingT1Equivalent;
      result.missing.push({
        count: missingT1,
        tier: 1
      });
    }
    
    return result;
  }

  // ============================================================================
  // 10. DUST DISPLAY AND ANIMATION FUNCTIONS
  // ============================================================================
  
  function injectDustDisplayIntoModal() {
    try {
       const currentDust = getUserCurrentDust();
       
       const buttonContainer = document.querySelector('div[role="dialog"][data-state="open"] .flex.justify-end.gap-2');
       if (!buttonContainer) return;
       
       const dustDisplay = document.createElement('div');
      dustDisplay.className = 'pixel-font-16 frame-pressed-1 surface-darker flex items-center justify-end gap-1 px-1.5 pb-px text-right text-whiteRegular mr-auto';
      dustDisplay.id = 'better-forge-dust-display';
      
      const dustIcon = document.createElement('img');
      dustIcon.src = '/assets/icons/dust.png';
      dustIcon.alt = 'Dust';
      
             const dustAmount = document.createElement('span');
       dustAmount.id = 'better-forge-dust-amount';
       dustAmount.textContent = formatDustDisplay(currentDust);
       
       dustDisplay.appendChild(dustIcon);
       dustDisplay.appendChild(dustAmount);
       
       buttonContainer.insertBefore(dustDisplay, buttonContainer.firstChild);
      
      if (globalThis.state?.player?.select) {
          let previousDust = currentDust;
          let isFirstCallback = true;
          const dustSelectSubscription = globalThis.state.player
            .select((state) => readDustFromPlayerState(state))
            .subscribe((newDust) => {
              const numericDust = Number.isFinite(newDust) ? newDust : 0;

              if (isFirstCallback) {
                isFirstCallback = false;
                previousDust = numericDust;
                return;
              }

              const dustChange = numericDust - previousDust;

              if (dustChange !== 0) {
                updateDustDisplayWithAnimation(dustChange);
              } else {
                const dustAmountElement = document.getElementById('better-forge-dust-amount');
                if (dustAmountElement) {
                  dustAmountElement.textContent = formatDustDisplay(numericDust);
                }
              }

              previousDust = numericDust;
            });

          // .select(fn).subscribe(cb) may return a bare unsubscribe function OR an
          // { unsubscribe } object — handle both, else the subscription leaked per modal open.
          dustDisplay._unsubscribe = (typeof dustSelectSubscription === 'function')
            ? dustSelectSubscription
            : dustSelectSubscription?.unsubscribe?.bind(dustSelectSubscription);
        } else if (globalThis.state?.player?.subscribe) {
          let previousDust = currentDust;
          const unsubscribe = globalThis.state.player.subscribe(() => {
            const numericDust = getUserCurrentDust();
            const dustChange = numericDust - previousDust;

            if (dustChange !== 0) {
              updateDustDisplayWithAnimation(dustChange);
            } else {
              const dustAmountElement = document.getElementById('better-forge-dust-amount');
              if (dustAmountElement) {
                dustAmountElement.textContent = formatDustDisplay(numericDust);
              }
            }

            previousDust = numericDust;
          });

          dustDisplay._unsubscribe = unsubscribe;
        }
      
    } catch (error) {
      console.warn('[Better Forge] Error injecting dust display:', error);
    }
  }

  function updateDustDisplay() {
    try {
      const dustAmountElement = document.getElementById('better-forge-dust-amount');
      if (dustAmountElement) {
        const currentDust = getUserCurrentDust();
        dustAmountElement.textContent = formatDustDisplay(currentDust);
      }
    } catch (error) {
      console.warn('[Better Forge] Error updating dust display:', error);
    }
  }

  function animateDustCount(startValue, endValue, duration = 500) {
    try {
      const dustAmountElement = document.getElementById('better-forge-dust-amount');
      if (!dustAmountElement) return;
      
      // Ensure values are never negative for display
      const safeStartValue = Math.max(0, startValue);
      const safeEndValue = Math.max(0, endValue);
      
      const startTime = Date.now();
      const difference = safeEndValue - safeStartValue;
      
      function updateCount() {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);
        
        const easeProgress = 1 - Math.pow(1 - progress, 4);
        const currentValue = Math.floor(safeStartValue + (difference * easeProgress));
        
        // Ensure displayed value is never negative
        const displayValue = Math.max(0, currentValue);
        dustAmountElement.textContent = formatDustDisplay(displayValue);
        
        if (progress < 1) {
          requestAnimationFrame(updateCount);
        } else {
          dustAmountElement.style.transition = 'color 0.2s ease';
          dustAmountElement.style.color = '#4ade80';
          setTimeout(() => {
            dustAmountElement.style.color = '';
          }, 300);
        }
      }
      
      updateCount();
      
    } catch (error) {
      console.warn('[Better Forge] Error animating dust count:', error);
      updateDustDisplay();
    }
  }

  function updateDustDisplayWithAnimation(dustChange = 0, options = {}) {
    try {
      // Ensure dustChange is a number
      const numericDustChange = Number(dustChange) || 0;
      const cumulativeDisplay = options.cumulativeDisplay;

      const dustAmountElement = document.getElementById('better-forge-dust-amount');
      if (!dustAmountElement) {
        updateDustDisplay();
        return;
      }

      const currentDust = getUserCurrentDust();

      // Safety check: if dust is 0 but we're not supposed to have 0 dust, log a warning
      if (currentDust === 0 && numericDustChange > 0) {
        console.warn(`[Better Forge] ⚠️ Dust is 0 but we're adding ${numericDustChange} dust - potential state sync issue`);
      }

      if (numericDustChange !== 0) {
        let startValue, endValue;
        if (typeof cumulativeDisplay === 'number') {
          // Forge in progress: state not updated yet; show progressive total (initial + cumulative)
          endValue = currentDust + cumulativeDisplay;
          startValue = endValue - numericDustChange; // animate from previous total to new total
          startValue = Math.max(0, startValue);
          endValue = Math.max(0, endValue);
        } else {
          // Normal case: state already updated (e.g. after disenchant or single update)
          startValue = currentDust - numericDustChange;
          endValue = currentDust;
          startValue = Math.max(0, startValue);
          endValue = Math.max(0, endValue);
        }
        animateDustCount(startValue, endValue, 800);
      } else if (typeof cumulativeDisplay === 'number') {
        dustAmountElement.textContent = formatDustDisplay(currentDust + cumulativeDisplay);
      } else {
        dustAmountElement.textContent = formatDustDisplay(currentDust);
      }

    } catch (error) {
      console.warn('[Better Forge] Error updating dust display with animation:', error);
      updateDustDisplay();
    }
  }

  function cleanupDustDisplay() {
    try {
      const dustDisplay = document.getElementById('better-forge-dust-display');
      if (dustDisplay && dustDisplay._unsubscribe) {
        dustDisplay._unsubscribe();
        dustDisplay._unsubscribe = null;
      }
    } catch (error) {
      console.warn('[Better Forge] Error cleaning up dust display:', error);
    }
  }

  // ============================================================================
  // 11. MODAL AND UI MANAGEMENT FUNCTIONS
  // ============================================================================

  let activeBetterForgeModal = null;
  let betterForgeModalLayoutCleanup = null;

  const BETTER_FORGE_MODAL_CONFIG = {
    width: 620,
    height: 500,
    leftWidth: 260,
    rightWidth: 320,
    columnGap: 8,
    contentInset: 35,
    viewportPadding: 16,
    minWidth: 280,
    minHeight: 280
  };

  function getBetterForgeModalDimensions() {
    const pad = BETTER_FORGE_MODAL_CONFIG.viewportPadding * 2;
    return {
      width: Math.max(
        BETTER_FORGE_MODAL_CONFIG.minWidth,
        Math.min(BETTER_FORGE_MODAL_CONFIG.width, window.innerWidth - pad)
      ),
      height: Math.max(
        BETTER_FORGE_MODAL_CONFIG.minHeight,
        Math.min(BETTER_FORGE_MODAL_CONFIG.height, window.innerHeight - pad)
      )
    };
  }

  function getBetterForgeColumnWidths(modalWidth) {
    const { leftWidth, rightWidth, columnGap, contentInset, width } = BETTER_FORGE_MODAL_CONFIG;
    const contentWidth = modalWidth - contentInset;
    const totalDesktop = leftWidth + rightWidth;

    if (modalWidth >= width) {
      return {
        contentWidth: width - contentInset,
        leftWidth,
        rightWidth
      };
    }

    const available = contentWidth - columnGap;
    const scale = available / totalDesktop;
    const left = Math.max(120, Math.floor(leftWidth * scale));
    const right = Math.max(140, available - left);
    return { contentWidth, leftWidth: left, rightWidth: right };
  }

  function getBetterForgeDialog(modalRef) {
    if (modalRef?.element) return modalRef.element;
    if (modalRef instanceof HTMLElement) return modalRef;
    return document.querySelector('div[role="dialog"][data-state="open"]');
  }

  function clearBetterForgeModalLayoutCleanup() {
    if (betterForgeModalLayoutCleanup) {
      betterForgeModalLayoutCleanup();
      betterForgeModalLayoutCleanup = null;
    }
  }

  function applyBetterForgeColumnStyles(column, width) {
    if (!column) return;
    Object.assign(column.style, {
      width: `${width}px`,
      minWidth: `${width}px`,
      maxWidth: `${width}px`,
      flex: `0 0 ${width}px`,
      minHeight: '0',
      height: '100%',
      boxSizing: 'border-box'
    });
  }

  function applyBetterForgeModalLayout(modalRef, contentRoot, dimensions) {
    const dialog = getBetterForgeDialog(modalRef);
    if (!dialog) return;

    const { width, height } = dimensions;
    const { contentWidth, leftWidth, rightWidth } = getBetterForgeColumnWidths(width);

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
        flex: '1 1 0',
        minHeight: '0',
        height: '100%',
        maxHeight: 'none',
        width: '100%',
        minWidth: '0',
        maxWidth: '100%',
        boxSizing: 'border-box',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'row',
        gap: `${BETTER_FORGE_MODAL_CONFIG.columnGap}px`
      });

      applyBetterForgeColumnStyles(contentRoot.querySelector('.better-forge-modal-left'), leftWidth);
      applyBetterForgeColumnStyles(contentRoot.querySelector('.better-forge-modal-right'), rightWidth);

      contentRoot.querySelectorAll('.better-forge-modal-left .column-content-wrapper, .better-forge-modal-right .column-content-wrapper').forEach((wrapper) => {
        Object.assign(wrapper.style, {
          alignItems: 'stretch',
          justifyContent: 'flex-start',
          width: '100%',
          boxSizing: 'border-box'
        });
      });
    }
  }

  function setupBetterForgeModalResponsiveLayout(modalRef, contentRoot) {
    clearBetterForgeModalLayoutCleanup();
    const apply = () => applyBetterForgeModalLayout(modalRef, contentRoot, getBetterForgeModalDimensions());
    requestAnimationFrame(() => apply());
    const onResize = () => apply();
    window.addEventListener('resize', onResize);
    betterForgeModalLayoutCleanup = () => {
      window.removeEventListener('resize', onResize);
    };
  }

  function handleBetterForgeModalClose() {
    clearBetterForgeModalLayoutCleanup();
    activeBetterForgeModal = null;

    resetForgeConfirmationModeIfActive();

    if (forgeState.isDisenchanting || forgeState.isDisenchantingInProgress || forgeState.isConfirmationMode) {
      const disenchantBtn = getDisenchantButton();
      if (disenchantBtn) {
        stopDisenchanting(disenchantBtn);
      } else {
        forgeState.isDisenchanting = false;
        forgeState.isDisenchantingInProgress = false;
        forgeState.isConfirmationMode = false;
        clearAllIntervals();
        removeEscKeyHandler();
      }
    }

    if (forgeState.isForging || forgeState.isForgingInProgress) {
      stopForging();
    }

    resetBetterForgeModalSessionState();
    cleanupDustDisplay();
  }
  
     function showBetterForgeModal() {
       try {
         resetForgeConfirmationModeIfActive();
         
         if (forgeState.isDisenchanting || forgeState.isDisenchantingInProgress || forgeState.isConfirmationMode) {
           const disenchantBtn = getDisenchantButton();
           if (disenchantBtn) {
             stopDisenchanting(disenchantBtn);
           } else {
             forgeState.isDisenchanting = false;
             forgeState.isDisenchantingInProgress = false;
             forgeState.isConfirmationMode = false;
             clearAllIntervals();
             removeEscKeyHandler();
           }
         }
         
         // Stop forging if in progress
         if (forgeState.isForging || forgeState.isForgingInProgress) {
           stopForging();
         }

         resetBetterForgeModalSessionState();
         
         injectBetterForgeButtonStyles();
         clearBetterForgeModalLayoutCleanup();
         
         for (let i = 0; i < 2; i++) {
           document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, which: 27, bubbles: true }));
         }
         
         setTimeout(() => {
           try {
             const contentDiv = document.createElement('div');
             contentDiv.className = 'better-forge-modal-root ba-scroll-native pixel-font-14 text-whiteRegular';
             contentDiv.style.width = '100%';
             contentDiv.style.height = '100%';
             contentDiv.style.boxSizing = 'border-box';
             contentDiv.style.overflow = 'hidden';
             contentDiv.style.display = 'flex';
             contentDiv.style.flexDirection = 'row';
             contentDiv.style.gap = '8px';
             contentDiv.style.flex = '1 1 0';
             contentDiv.style.minHeight = '0';
             contentDiv.style.minWidth = '0';
             
             const arsenalBox = createBox({
               title: t('mods.betterForge.arsenalTitle'),
               content: getArsenalContent()
             });
             arsenalBox.classList.add('better-forge-modal-left');
             
             const forgeBox = createBox({
               title: t('mods.betterForge.forge'),
               content: getForgeContent()
             });
             forgeBox.classList.add('better-forge-modal-right');
             
             contentDiv.appendChild(arsenalBox);
             contentDiv.appendChild(forgeBox);
             
             const modalDimensions = getBetterForgeModalDimensions();
             activeBetterForgeModal = api.ui.components.createModal({
               title: 'Better Forge',
               width: modalDimensions.width,
               height: modalDimensions.height,
               content: contentDiv,
               buttons: [{ text: t('common.close'), primary: true }],
               onClose: handleBetterForgeModalClose
             });

             const originalClose = activeBetterForgeModal?.close?.bind(activeBetterForgeModal);
             if (originalClose) {
               activeBetterForgeModal.close = () => {
                 clearBetterForgeModalLayoutCleanup();
                 originalClose();
               };
             }

             setupBetterForgeModalResponsiveLayout(activeBetterForgeModal, contentDiv);
             
            setTimeout(() => {
              injectDustDisplayIntoModal();
            }, 100);
            
            // Watch for modal removal to ensure cleanup even if onClose isn't triggered
            setTimeout(() => {
              const dialog = document.querySelector('div[role="dialog"][data-state="open"]');
              if (dialog && dialog.parentNode) {
                const modalCleanupObserver = new MutationObserver((mutations) => {
                  for (const mutation of mutations) {
                    for (const node of mutation.removedNodes) {
                      if (node === dialog || (node.nodeType === Node.ELEMENT_NODE && node.contains(dialog))) {
                        // Stop forging if in progress
                        if (forgeState.isForging || forgeState.isForgingInProgress) {
                          stopForging();
                        }
                        
                        // Stop disenchanting if in progress
                        if (forgeState.isDisenchanting || forgeState.isDisenchantingInProgress) {
                          forgeState.isDisenchanting = false;
                          forgeState.isDisenchantingInProgress = false;
                          clearAllIntervals();
                        }
                        
                        // Reset forge confirmation mode
                        if (forgeState.isForgeConfirmationMode) {
                          resetForgeConfirmationModeIfActive();
                        }
                        
                        resetBetterForgeModalSessionState();
                        
                        cleanupDustDisplay();
                        modalCleanupObserver.disconnect();
                        break;
                      }
                    }
                  }
                });
                
                modalCleanupObserver.observe(dialog.parentNode, { childList: true });
              }
            }, 150);
           } catch (contentError) {
             handleError(contentError, 'modal content creation', true);
           }
         }, 50);
       } catch (error) {
         handleError(error, 'showBetterForgeModal', true);
       }
     }
   
               function getArsenalContent() {
                 try {
                   const div = document.createElement('div');
                   div.style.cssText = 'padding: 6px; display: flex; flex-direction: column; gap: 0; height: 100%; width: 100%; box-sizing: border-box;';
                   
                   const availableEquipment = getUserOwnedEquipment();
                   
                   const { searchContainer, searchInput, filterBtn } = createEquipmentSearchBar();
                   div.appendChild(searchContainer);
                   
                   const scrollArea = document.createElement('div');
                   scrollArea.id = 'better-forge-modal-arsenal-grid';
                   scrollArea.style.cssText = 'display: grid; grid-template-columns: repeat(6, 34px); grid-auto-rows: 34px; gap: 0; padding: 4px 0; box-sizing: border-box; justify-content: center;';
                   
                   let currentFilter = forgeState.globalTypeFilter || 'all';
                   let filteredEquipment = availableEquipment;
                   let currentSearchTerm = forgeState.globalSearchTerm || '';
                   let currentFilterIndex = TYPE_FILTER_OPTIONS.findIndex(option => option.toLowerCase() === currentFilter);
                   if (currentFilterIndex < 0) currentFilterIndex = 0;
                   
                   // Set search input to global search term
                   if (currentSearchTerm) {
                     searchInput.value = currentSearchTerm;
                     searchInput.dispatchEvent(new Event('input')); // turns the clear button on
                   }
                   
          // Set filter button to global tier filter using centralized logic
          updateFilterButtonText(filterBtn, currentFilter);
                   
                   // Apply equipment filter if one is selected in auto-upgrade tab
                   const selectedEquipment = forgeState.selectedEquipmentFilter || getCurrentSelection().selectedEquipment;
                   if (selectedEquipment) {
                     // Override with equipment filter if selected — lock the field (filled + disabled)
                     setSearchInputLockedToEquipment(selectedEquipment, searchInput);
                     currentSearchTerm = selectedEquipment;

                     // Apply the search filter using the search function
                     applyEquipmentSearch(scrollArea, selectedEquipment, availableEquipment, transferToDisenchant);
                   } else if (currentSearchTerm) {
                     // Apply global search term if no equipment filter
                     applyEquipmentSearch(scrollArea, currentSearchTerm, availableEquipment, transferToDisenchant);
                   } else {
                     renderEquipmentList(scrollArea, filteredEquipment, transferToDisenchant);
                   }
                   
                   const debouncedSearch = (value) => {
                     if (searchTimeout) clearTimeout(searchTimeout);
                     searchTimeout = setTimeout(() => {
                       currentSearchTerm = value;
                       forgeState.globalSearchTerm = value; // Store globally
                       const freshEquipment = getUserOwnedEquipment();

                       // Apply filters using centralized logic
                       const equipmentToSearch = applyFilters(freshEquipment, value, currentFilter);

                       applyEquipmentSearch(scrollArea, value, equipmentToSearch, transferToDisenchant);

                       // Mirror the search onto the auto-upgrade tab's equipment list
                       filterAutoUpgradeEquipmentList(value);
                       
                       setTimeout(() => {
                         hideSelectedEquipmentFromArsenal();
                       }, 50);
                     }, 150);
                   };
                   
                   eventManager.add(searchInput, 'input', (e) => {
                     debouncedSearch(e.target.value);
                   });
                   
                   eventManager.add(filterBtn, 'click', () => {
                     currentFilterIndex = (currentFilterIndex + 1) % TYPE_FILTER_OPTIONS.length;
                     const selectedFilter = TYPE_FILTER_OPTIONS[currentFilterIndex];
                     
                     currentFilter = selectedFilter.toLowerCase();
                     forgeState.globalTypeFilter = currentFilter;
                     
                     // Update filter button text using centralized logic
                     updateFilterButtonText(filterBtn, currentFilter);
                     
                     const freshEquipment = getUserOwnedEquipment();
                     
                     // Apply equipment filter first (from auto-upgrade selection)
                     let baseEquipment = freshEquipment;
                     const selectedEquipment = forgeState.selectedEquipmentFilter || getCurrentSelection().selectedEquipment;
                     if (selectedEquipment) {
                       baseEquipment = freshEquipment.filter(equip => 
                         equip.name.toLowerCase().includes(selectedEquipment.toLowerCase())
                       );
                     }
                     
                     // Apply tier filter using centralized logic
                     filteredEquipment = applyTypeFilter(baseEquipment, currentFilter);
                     
                     // No manual clear: the renderers keep the grid and only rebuild when needed.
                     if (currentSearchTerm && currentSearchTerm.trim()) {
                       applyEquipmentSearch(scrollArea, currentSearchTerm, filteredEquipment, transferToDisenchant);
                     } else {
                       renderEquipmentList(scrollArea, filteredEquipment, transferToDisenchant);
                     }
                     
                     setTimeout(() => {
                       hideSelectedEquipmentFromArsenal();
                       reapplyHighlighting();
                     }, 50);
                   });
                   
                   eventManager.add(scrollArea, 'searchCleared', () => {
                     // Restore the auto-upgrade tab's equipment list when the search is cleared
                     filterAutoUpgradeEquipmentList('');

                     // Recalculate filtered equipment with current filters
                     const freshEquipment = getUserOwnedEquipment();
                     
                     // Apply equipment filter first (from auto-upgrade selection)
                     let baseEquipment = freshEquipment;
                     const selectedEquipment = forgeState.selectedEquipmentFilter || getCurrentSelection().selectedEquipment;
                     if (selectedEquipment) {
                       baseEquipment = freshEquipment.filter(equip => 
                         equip.name.toLowerCase().includes(selectedEquipment.toLowerCase())
                       );
                     }
                     
                     // Apply tier filter using centralized logic
                     filteredEquipment = applyTypeFilter(baseEquipment, currentFilter);
                     
                     if (!filteredEquipment.length) {
                       scrollArea.innerHTML = '<div style="color:rgb(160,160,160);text-align:center;padding:16px;grid-column: span 6;max-width:100%;word-wrap:break-word;overflow-wrap:break-word;">' + t('mods.betterForge.noEquipmentFound') + '</div>';
                       return;
                     }
                     
                     scrollArea.style.cssText = 'display: grid; grid-template-columns: repeat(6, 34px); grid-auto-rows: 34px; gap: 0; padding: 4px 0; box-sizing: border-box; justify-content: center;';
                     renderEquipmentList(scrollArea, filteredEquipment, transferToDisenchant);
                     
                     setTimeout(() => {
                       hideSelectedEquipmentFromArsenal();
                       reapplyHighlighting();
                     }, 50);
                   });
                   
                   div.appendChild(window.BAPanelStyle.insetList(scrollArea));
                   
                   return div;
                 } catch (error) {
                   handleError(error, 'getArsenalContent', false);
                   return document.createElement('div');
                 }
               }
     
     function getUserOwnedEquipment() {
       try {
         // Force a fresh snapshot to ensure we have the latest data
         const playerSnapshot = globalThis.state?.player?.getSnapshot();
         if (!playerSnapshot) {
           console.warn('[Better Forge] ⚠️ Player snapshot not available');
           return [];
         }

         const playerContext = playerSnapshot.context;
         if (!playerContext) {
           console.warn('[Better Forge] ⚠️ Player context not available');
           return [];
         }

        const userEquips = playerContext.equips || [];

        // Callers sort/filter what they get, so hand out a copy of the cached list.
        if (userEquips === ownedEquipmentCache.equips && userEquips.length === ownedEquipmentCache.length) {
          return ownedEquipmentCache.list.slice();
        }

        if (!userEquips || userEquips.length === 0) {
          console.log('[Better Forge] 📦 No equipment found in player state');
          return [];
        }
         
         let cacheable = true; // false when a name lookup failed (state.utils not ready yet)
         const individualEquipment = userEquips
           .filter(equip => equip && equip.gameId)
           .map((equip, index) => {
             try {
               const equipData = globalThis.state?.utils?.getEquipment(equip.gameId);
               const equipmentName = equipData?.metadata?.name || `Equipment ID ${equip.gameId}`;
               if (!equipData?.metadata?.name) cacheable = false;
               
               return {
                 id: equip.id || `equip_${index}`,
                 gameId: equip.gameId,
                 name: equipmentName,
                 tier: equip.tier || 1,
                 stat: equip.stat || 'unknown',
                 count: 1
               };
             } catch (e) {
               console.warn(`[Better Forge] ⚠️ Error processing equipment ${equip.gameId}:`, e);
               cacheable = false;
               return null;
             }
           })
           .filter(Boolean);
         
         const sortedEquipment = individualEquipment.sort((a, b) => {
           if (a.tier !== b.tier) return b.tier - a.tier;
           if (a.name !== b.name) return a.name.localeCompare(b.name);
           return a.stat.localeCompare(b.stat);
         });
         
        if (cacheable) {
          ownedEquipmentCache = { equips: userEquips, length: userEquips.length, list: sortedEquipment };
          pruneEquipmentButtonCache(sortedEquipment);
          return sortedEquipment.slice();
        }
        return sortedEquipment;

       } catch (error) {
         console.error('[Better Forge] 💥 Error getting user owned equipment:', error);
         return [];
       }
     }
     
     function createEquipmentSearchBar() {
       try {
         const { bar, input: searchInput } = window.BAPanelStyle.searchInput({
           id: 'better-forge-search',
           placeholder: t('common.searchEquipment'),
           clearTitle: t('common.clear')
         });
         
         const filterBtn = document.createElement('button');
         filterBtn.type = 'button';
         filterBtn.id = 'better-forge-type';
         filterBtn.className = window.BAPanelStyle.classes.button;
         filterBtn.title = t('mods.betterForge.filterType');
         filterBtn.textContent = t('common.all');
         filterBtn.style.minWidth = '50px';
         
         const searchContainer = document.createElement('div');
         searchContainer.className = 'ba-form-row';
         searchContainer.style.cssText = 'grid-template-columns: minmax(0, 1fr) auto; flex-shrink: 0; padding: 2px 2px 6px;';
         searchContainer.append(bar, filterBtn);
         
         return { searchContainer, searchInput, filterBtn };
       } catch (error) {
         handleError(error, 'createEquipmentSearchBar', false);
         return { searchContainer: document.createElement('div'), searchInput: document.createElement('input'), filterBtn: document.createElement('button') };
       }
     }

     function createEquipmentButton(equipment, onSelect) {
       const btn = document.createElement('button');
       btn.className = 'focus-style-visible active:opacity-70';
       btn.setAttribute('data-state', 'closed');
       btn.setAttribute('data-equipment', equipment.name);
       btn.setAttribute('data-equipment-id', equipment.id);
       btn.setAttribute('data-tier', equipment.tier);
       btn.setAttribute('data-stat', equipment.stat);
       
       btn.style.width = '34px';
       btn.style.height = '34px';
       btn.style.minWidth = '34px';
       btn.style.minHeight = '34px';
       btn.style.maxWidth = '34px';
       btn.style.maxHeight = '34px';
       btn.style.display = 'flex';
       btn.style.alignItems = 'center';
       btn.style.justifyContent = 'center';
       btn.style.padding = '0';
       btn.style.margin = '0';
       btn.style.border = 'none';
       btn.style.background = 'none';
       btn.style.cursor = 'pointer';
       
       let spriteId = '';
       let equipName = equipment.name;
       try {
         const equipData = globalThis.state?.utils?.getEquipment(equipment.gameId);
         if (equipData && equipData.metadata) {
           spriteId = equipData.metadata.spriteId;
           equipName = equipData.metadata.name;
         }
       } catch (e) {
         console.warn(`[Better Forge] Error getting equipment data for ${equipment.name}:`, e);
       }
       
       if (spriteId && typeof api?.ui?.components?.createItemPortrait === 'function') {
         try {
           const itemPortrait = api.ui.components.createItemPortrait({
             itemId: spriteId,
             stat: equipment.stat,
             tier: equipment.tier,
             onClick: () => {
               if (onSelect) onSelect(equipment);
             }
           });
           
           btn.innerHTML = '';
           btn.appendChild(itemPortrait);
         } catch (e) {
           createFallbackEquipmentSprite(btn, spriteId);
         }
       } else {
         createFallbackEquipmentSprite(btn, spriteId);
       }
       
       btn.title = '';
       
       return btn;
     }
     
     function createFallbackEquipmentSprite(container, spriteId) {
       try {
         if (spriteId) {
           const sizeSprite = document.createElement('div');
           sizeSprite.className = 'relative size-sprite';
           sizeSprite.style.overflow = 'visible';
           
           const spriteDiv = document.createElement('div');
           spriteDiv.className = `sprite item relative id-${spriteId}`;
           
           const viewportDiv = document.createElement('div');
           viewportDiv.className = 'viewport';
           viewportDiv.style.width = '32px';
           viewportDiv.style.height = '32px';
           
           const img = document.createElement('img');
           img.alt = spriteId;
           img.setAttribute('data-cropped', 'false');
           img.className = 'spritesheet';
           img.style.setProperty('--cropX', '0');
           img.style.setProperty('--cropY', '0');
           
           viewportDiv.appendChild(img);
           spriteDiv.appendChild(viewportDiv);
           sizeSprite.appendChild(spriteDiv);
           container.appendChild(sizeSprite);
         } else {
           const img = document.createElement('img');
           img.className = 'pixelated ml-auto';
           img.alt = 'equipment';
           img.width = 34;
           img.height = 34;
           img.style.width = '34px';
           img.style.height = '34px';
           img.style.minWidth = '34px';
           img.style.minHeight = '34px';
           img.style.maxWidth = '34px';
           img.style.maxHeight = '34px';
           img.style.objectFit = 'contain';
           img.src = '/assets/spells/smith.png';
           container.appendChild(img);
         }
       } catch (error) {
         const fallbackDiv = document.createElement('div');
         fallbackDiv.style.cssText = 'width: 32px; height: 32px; background: #666; border: 1px solid #999; display: flex; align-items: center; justify-content: center; color: white; font-size: 10px;';
         fallbackDiv.textContent = '?';
         container.appendChild(fallbackDiv);
       }
     }



     // Equipment buttons are built in batches so a full inventory (~1000 items) never blocks one frame.
     // The first batch is synchronous (fills the visible grid); the rest follow on animation frames.
     // Cached button for an item, or a new one. A reused button is un-hidden here: it may have been
     // hidden as "transferred to disenchant"; hideSelectedEquipmentFromArsenal() re-hides it after render.
     let equipmentRenderStats = { reused: 0, built: 0 };
     function getEquipmentButton(equipment, onSelect) {
       const sig = `${equipment.gameId}|${equipment.name}|${equipment.tier}|${equipment.stat}`;
       const entry = equipmentButtonCache.get(equipment.id);
       if (entry && entry.sig === sig && entry.onSelect === onSelect) {
         const btn = entry.btn;
         btn.style.display = 'flex';
         // Clear the forge highlight too (reapplyHighlighting() only runs when a full selection exists).
         btn.style.border = 'none';
         btn.style.position = 'static';
         btn.style.zIndex = 'auto';
         btn.querySelector('.stripe-overlay')?.remove();
         equipmentRenderStats.reused++;
         return btn;
       }
       equipmentRenderStats.built++;
       const btn = createEquipmentButton(equipment, onSelect);
       equipmentButtonCache.set(equipment.id, { btn, sig, onSelect });
       return btn;
     }

     // Drop buttons for items no longer in the inventory.
     function pruneEquipmentButtonCache(currentEquipment) {
       if (equipmentButtonCache.size === 0) return;
       const liveIds = new Set(currentEquipment.map(item => item.id));
       for (const id of equipmentButtonCache.keys()) {
         if (!liveIds.has(id)) equipmentButtonCache.delete(id);
       }
     }

     // Invalidates any batches still queued for this grid (a newer render or a clear supersedes them).
     function cancelEquipmentRender(scrollArea) {
       scrollArea._betterForgeRenderToken = (scrollArea._betterForgeRenderToken || 0) + 1;
       return scrollArea._betterForgeRenderToken;
     }

     // Appends buttons in batches. Hiding already-transferred items and re-applying the forge
     // highlight run once the LAST batch is in, because both need every button to exist.
     // wantedIds (optional Set of string ids): buttons outside it are appended but marked
     // data-bf-filtered (hidden by CSS), so the grid can hold the whole inventory.
     function appendEquipmentButtonsChunked(scrollArea, items, onSelect, wantedIds = null) {
       const token = cancelEquipmentRender(scrollArea);
       const startedAt = performance.now();
       equipmentRenderStats = { reused: 0, built: 0 };
       let index = 0;
       const appendNextChunk = () => {
         if (scrollArea._betterForgeRenderToken !== token) return;
         if (index > 0 && !scrollArea.isConnected) return; // modal closed mid-render
         const fragment = document.createDocumentFragment();
         const end = Math.min(index + EQUIPMENT_RENDER_CHUNK_SIZE, items.length);
         for (; index < end; index++) {
           const btn = getEquipmentButton(items[index], onSelect);
           btn.toggleAttribute('data-bf-filtered', wantedIds ? !wantedIds.has(String(items[index].id)) : false);
           fragment.appendChild(btn);
         }
         scrollArea.appendChild(fragment);
         if (index < items.length) {
           requestAnimationFrame(appendNextChunk);
         } else {
           hideSelectedEquipmentFromArsenal();
           reapplyHighlighting();
           console.log(`[Better Forge] Arsenal render: ${items.length} items, ${equipmentRenderStats.reused} reused / ${equipmentRenderStats.built} built, ${Math.round(performance.now() - startedAt)}ms`);
         }
       };
       appendNextChunk();
     }

     // True when the grid's children are exactly these items' buttons, in this order.
     function gridHoldsItemsInOrder(scrollArea, items) {
       const children = scrollArea.children;
       if (children.length !== items.length) return false;
       for (let i = 0; i < items.length; i++) {
         if (children[i].getAttribute('data-equipment-id') !== String(items[i].id)) return false;
       }
       return true;
     }

     // Renders the arsenal grid. The grid holds the WHOLE inventory in display order; wantedItems
     // (search / selected-equipment / type filters) only decides which buttons are visible, via the
     // data-bf-filtered attribute. Select -> deselect therefore flips attributes instead of detaching
     // and re-attaching ~1000 buttons. The grid is rebuilt only when its content or order changed.
     function renderEquipmentGrid(scrollArea, wantedItems, onSelect) {
       const startedAt = performance.now();
       const full = sortEquipmentForDisplay(getUserOwnedEquipment(), forgeState.globalTypeFilter || 'all');
       const fullIds = new Set(full.map(item => String(item.id)));
       const wantedIds = new Set(wantedItems.map(item => String(item.id)));

       // Items outside the inventory list (should not happen): keep the plain render.
       if (wantedItems.some(item => !fullIds.has(String(item.id)))) {
         cancelEquipmentRender(scrollArea);
         scrollArea.innerHTML = '';
         appendEquipmentButtonsChunked(scrollArea, sortEquipmentForDisplay(wantedItems, forgeState.globalTypeFilter || 'all'), onSelect);
         return;
       }

       if (gridHoldsItemsInOrder(scrollArea, full)) {
         cancelEquipmentRender(scrollArea);
         for (const btn of scrollArea.children) {
           btn.toggleAttribute('data-bf-filtered', !wantedIds.has(btn.getAttribute('data-equipment-id')));
           // Drop a stale forge highlight (reapplyHighlighting() only re-adds it for a full selection).
           if (btn.style.border && btn.style.border !== 'none') {
             btn.style.border = 'none';
             btn.style.position = 'static';
             btn.style.zIndex = 'auto';
             btn.querySelector('.stripe-overlay')?.remove();
           }
         }
         hideSelectedEquipmentFromArsenal();
         reapplyHighlighting();
         return;
       }

       cancelEquipmentRender(scrollArea);
       scrollArea.innerHTML = '';
       appendEquipmentButtonsChunked(scrollArea, full, onSelect, wantedIds);
     }

     function renderEquipmentList(scrollArea, equipmentItems, onSelect) {
       cancelEquipmentRender(scrollArea);
       
       if (!equipmentItems.length) {
         scrollArea.innerHTML = '';
         scrollArea.innerHTML = '<div style="color:rgb(160,160,160);text-align:center;padding:16px;grid-column: span 6;max-width:100%;word-wrap:break-word;overflow-wrap:break-word;">' + t('mods.betterForge.noEquipmentFound') + '</div>';
         return;
       }
       
                if (forgeState.isDisenchanting || forgeState.isDisenchantingInProgress) {
           scrollArea.innerHTML = '<div style="color:#ffcc88;text-align:center;padding:16px;grid-column: span 6;max-width:100%;word-wrap:break-word;overflow-wrap:break-word;">' + t('mods.betterForge.disenchantInProgressWait') + '</div>';
           return;
         }
       
       renderEquipmentGrid(scrollArea, equipmentItems, onSelect);
     }

     function applyEquipmentSearch(scrollArea, searchValue, equipmentItems, onSelect) {
       try {
         if (!scrollArea || !(scrollArea instanceof HTMLElement)) {
           console.error('[Better Forge] Invalid scrollArea parameter');
           return;
         }
         
         if (typeof searchValue !== 'string') {
           console.error('[Better Forge] Search value must be a string');
           return;
         }
         
         const searchTerm = searchValue.toLowerCase().trim();
         
         if (searchTerm && searchTerm.length > 0) {
           const matchingEquipment = equipmentItems.filter(equipment => 
             equipment.name.toLowerCase().includes(searchTerm)
           );
           
           const typeFilter = forgeState.globalTypeFilter || 'all';
           const sortedMatches = sortEquipmentForDisplay(matchingEquipment, typeFilter);
           
           cancelEquipmentRender(scrollArea);
           requestAnimationFrame(() => {
             try {
               cancelEquipmentRender(scrollArea);

               if (sortedMatches.length === 0) {
                 scrollArea.innerHTML = '';
                 const noResultsMsg = document.createElement('div');
                 noResultsMsg.style.cssText = `
                   color: #bbb;
                   text-align: center;
                   padding: 16px;
                   grid-column: span 6;
                   max-width: 100%;
                   word-wrap: break-word;
                   overflow-wrap: break-word;
                 `;
                 noResultsMsg.textContent = t('mods.betterForge.noEquipmentFoundMatching').replace('{search}', searchValue);
                 scrollArea.appendChild(noResultsMsg);
               } else {
                 renderEquipmentGrid(scrollArea, sortedMatches, onSelect);
               }
               
                            } catch (e) {
                 console.error('[Better Forge] Error in equipment search:', e);
                 const equipmentButtons = scrollArea.querySelectorAll('button[data-equipment]');
               equipmentButtons.forEach(btn => {
                 const equipmentName = btn.title || '';
                 const isMatch = equipmentName.toLowerCase().includes(searchTerm.toLowerCase());
                 btn.style.display = isMatch ? 'block' : 'none';
               });
             }
           });
         } else {
           const event = new CustomEvent('searchCleared');
           scrollArea.dispatchEvent(event);
         }
       } catch (error) {
         console.error('[Better Forge] Error in applyEquipmentSearch:', error);
       }
     }


   
   function getForgeContent() {
     try {
       const div = document.createElement('div');
       div.style.cssText = 'padding: 6px; display: flex; flex-direction: column; gap: 6px; height: 100%; width: 100%; box-sizing: border-box;';
       
       const tabs = window.BAPanelStyle.tabBar([
         { id: 'disenchant', label: t('mods.betterForge.disenchant'), buttonId: 'better-forge-tab-disenchant' },
         { id: 'upgrade', label: t('mods.betterForge.autoUpgradeTab'), buttonId: 'better-forge-tab-upgrade' }
       ], { active: 'disenchant' });
       const { disenchant: disenchantBtn, upgrade: upgradeBtn } = tabs.buttons;
       
       const contentArea = document.createElement('div');
       contentArea.style.cssText = 'flex: 1 1 0; min-height: 0; min-width: 0; width: 100%; max-width: 100%; display: flex; flex-direction: column; box-sizing: border-box;';
       contentArea.id = 'forge-content-area';
       
       const disenchantContent = getDisenchantContent();
       contentArea.innerHTML = '';
       contentArea.appendChild(disenchantContent);
       
       eventManager.add(disenchantBtn, 'click', () => {
         // Tabs are locked while a forge is running — stop it first
         if (forgeState.isForging || forgeState.isForgingInProgress) {
           updateAutoUpgradeStatus(t('mods.betterForge.stopForgeBeforeTabs'));
           return;
         }

         tabs.setActive('disenchant');

         if (forgeState.isConfirmationMode) {
           resetConfirmationMode();
         }

         resetForgeConfirmationModeIfActive();

                 // Clear equipment highlights when switching to disenchant tab (but preserve search)
        clearAutoUpgradeVisualSelection();
        highlightEquipmentForForging(null, null, null);
         
         const disenchantContent = getDisenchantContent();
         contentArea.innerHTML = '';
         contentArea.appendChild(disenchantContent);
         
         // No special handling needed for disenchant tab
         
                  setTimeout(() => {
                    loadDisenchantEquipment();
                  }, 150);
       });
       
       eventManager.add(upgradeBtn, 'click', () => {
         // Tabs are locked while a forge is running — stop it first
         if (forgeState.isForging || forgeState.isForgingInProgress) {
           updateAutoUpgradeStatus(t('mods.betterForge.stopForgeBeforeTabs'));
           return;
         }

         tabs.setActive('upgrade');

         if (forgeState.isConfirmationMode) {
           resetConfirmationMode();
         }

         resetForgeConfirmationModeIfActive();

         restoreEquipmentToArsenal();
         
         const autoUpgradeContent = getAutoUpgradeContent();
         contentArea.innerHTML = '';
         contentArea.appendChild(autoUpgradeContent);
         
         // Clear equipment highlights when switching to auto-upgrade tab (but preserve search)
         setTimeout(() => {
           clearAutoUpgradeVisualSelection();
           highlightEquipmentForForging(null, null, null);
         }, 100);
       });
       
       div.appendChild(tabs.bar);
       div.appendChild(contentArea);
       
       return div;
     } catch (error) {
       handleError(error, 'getForgeContent', false);
                return document.createElement('div');
     }
   }
   
   function getDisenchantContent() {
     try {
       const div = document.createElement('div');
       div.style.cssText = 'display: flex; flex-direction: column; gap: 6px; height: 100%; width: 100%; box-sizing: border-box;';
       
       const columnContainer = document.createElement('div');
       columnContainer.style.cssText = 'display: flex; flex-direction: column; flex: 1; min-height: 0; width: 100%; min-width: 0; box-sizing: border-box;';
       
       const equipmentBox = document.createElement('div');
       equipmentBox.className = window.BAPanelStyle.classes.inset;
       equipmentBox.style.cssText = 'display: flex; flex-direction: column; flex: 1 1 0; padding: 4px; width: 100%; max-width: 100%; min-width: 0; min-height: 0; box-sizing: border-box;';
       
       const colTitle = document.createElement('h4');
       colTitle.className = 'pixel-font-14 text-whiteBrightest';
       colTitle.style.cssText = 'margin: 0 0 4px 0; text-align: center;';
       colTitle.textContent = t('mods.betterForge.selectedForDisenchant');
       
       const colContent = document.createElement('div');
       colContent.style.cssText = 'display: grid; grid-template-columns: repeat(7, 1fr); grid-auto-rows: 34px; gap: 0; padding: 2px; width: 100%; box-sizing: border-box;';
       colContent.id = 'disenchant-col2';
       
       if (forgeState.isDisenchanting || forgeState.isDisenchantingInProgress) {
         colContent.innerHTML = `<div style="color:#ffcc88;text-align:center;padding:16px;grid-column: span 7;">${t('mods.betterForge.disenchantInProgressLocked')}</div>`;
       } else {
         colContent.innerHTML = `<div style="color:rgb(160,160,160);text-align:center;padding:16px;grid-column: span 7;">${t('mods.betterForge.clickToSelectDisenchant')}</div>`;
       }
       
       const disenchantControls = document.createElement('div');
       disenchantControls.style.cssText = 'display: flex; align-items: center; gap: 8px; height: 40px; margin-top: 4px; width: 100%; min-width: 0; box-sizing: border-box;';
       
       const disenchantBtn = document.createElement('button');
      disenchantBtn.id = 'better-forge-disenchant-action-btn';
       
       disenchantBtn.type = 'button';
       disenchantBtn.style.cssText = 'flex: 1; min-height: 27px;';
       
       if (forgeState.isConfirmationMode) {
         updateDisenchantButtonState(disenchantBtn, 'confirmation');
       } else if (forgeState.isDisenchanting) {
         updateDisenchantButtonState(disenchantBtn, 'disenchanting');
       } else {
         updateDisenchantButtonState(disenchantBtn, 'normal');
       }
       
       eventManager.add(disenchantBtn, 'click', () => {
         if (!forgeState.isDisenchanting) {
           startDisenchanting(disenchantBtn);
         } else {
           stopDisenchanting(disenchantBtn);
         }
       });
       
       if (forgeState.isConfirmationMode) {
         addEscKeyHandler(disenchantBtn);
       }
       
       disenchantControls.appendChild(disenchantBtn);
       
       const statusSeparator = document.createElement('div');
       statusSeparator.className = 'separator my-2.5';
       statusSeparator.setAttribute('role', 'none');
       
       const statusRow = document.createElement('div');
       statusRow.style.cssText = 'display: flex; align-items: center; justify-content: center; min-height: 40px; margin: 5px 0 10px; width: 100%; min-width: 0; box-sizing: border-box;';
       
       const statusText = document.createElement('div');
       statusText.style.cssText = 'text-align: center;';
       
       if (forgeState.isConfirmationMode) {
         const confirmEquipmentItems = colContent.querySelectorAll('button[data-equipment-id]');
         const confirmCount = confirmEquipmentItems.length;
         let confirmDust = 0;
         confirmEquipmentItems.forEach(btn => {
           const tier = parseInt(btn.getAttribute('data-tier')) || 1;
           confirmDust += getDisenchantDust({ tier });
         });
         if (confirmCount > 0) {
           statusText.style.color = '';
          const targetLabel = getConfirmationDisenchantTargetLabel(confirmEquipmentItems);
          statusText.innerHTML = t('mods.betterForge.confirmDisenchantFor').replace('{target}', targetLabel).replace('{dust}', `<span style="color:#7dd3fc">${t('mods.betterForge.dustAmount').replace('{dust}', confirmDust)}</span>`);
         } else {
           statusText.textContent = t('mods.betterForge.noEquipmentSelected');
           statusText.style.color = '';
         }
       } else if (forgeState.isDisenchanting) {
         statusText.textContent = t('mods.betterForge.disenchantInProgress');
       } else {
         statusText.textContent = t('mods.betterForge.noEquipmentSelected');
       }
       
       statusText.id = 'disenchant-status';
       
       statusRow.appendChild(statusText);
       
       equipmentBox.appendChild(colTitle);
       equipmentBox.appendChild(createListScroll(colContent));
       columnContainer.appendChild(equipmentBox);
       columnContainer.appendChild(disenchantControls);
       columnContainer.appendChild(statusSeparator);
       columnContainer.appendChild(statusRow);
       
       div.appendChild(columnContainer);
       
       return div;
     } catch (error) {
       handleError(error, 'getDisenchantContent', false);
       return document.createElement('div');
     }
   }
   
   function getAutoUpgradeContent() {
    try {
      const div = document.createElement('div');
      div.id = 'auto-upgrade-content';
      div.style.cssText = 'display: flex; flex-direction: column; gap: 6px; height: 100%; width: 100%; box-sizing: border-box;';
      
      const columnContainer = document.createElement('div');
      columnContainer.style.cssText = 'display: flex; flex-direction: column; flex: 1; min-height: 0; width: 100%; min-width: 0; box-sizing: border-box;';
      
             // Three column boxes container
       const threeColumnContainer = document.createElement('div');
       threeColumnContainer.style.cssText = 'display: flex; gap: 4px; flex: 1 1 0; min-height: 0; width: 100%; min-width: 0; align-items: stretch; box-sizing: border-box;';
      
      // First box - Equipment list
      const equipmentBox = document.createElement('div');
      equipmentBox.className = window.BAPanelStyle.classes.inset;
      equipmentBox.style.cssText = 'display: flex; flex-direction: column; padding: 4px; flex: 1 1 0; min-width: 0; min-height: 0; box-sizing: border-box;';
      
      const equipmentTitle = document.createElement('h4');
      equipmentTitle.className = 'pixel-font-14 text-whiteBrightest';
       equipmentTitle.style.cssText = 'margin: 0 0 4px 0; text-align: center;';
      equipmentTitle.textContent = t('mods.betterForge.equipmentTitle');
      
             const equipmentContent = document.createElement('div');
       equipmentContent.style.cssText = 'display: flex; flex-direction: column; gap: 2px; padding: 2px; width: 100%; box-sizing: border-box;';
       equipmentContent.id = 'auto-upgrade-equipment-col';
      
             // Generate equipment list dynamically
       const equipmentList = generateEquipmentList();
       
       const equipmentMap = buildEquipmentMap();
       
       // Selection state is now managed centrally in autoUpgradeState
       
       equipmentList.forEach(equipmentName => {
         const item = document.createElement('div');
         item.className = 'auto-upgrade-item';
         item.title = equipmentName;
         
         // Try to get equipment icon
         const gameId = equipmentMap.get(equipmentName.toLowerCase());
         if (gameId && globalThis.state?.utils?.getEquipment) {
           try {
             const equipData = globalThis.state.utils.getEquipment(gameId);
             if (equipData && equipData.metadata && equipData.metadata.spriteId && api?.ui?.components?.createItemPortrait) {
               const itemPortrait = api.ui.components.createItemPortrait({
                 itemId: equipData.metadata.spriteId,
                 stat: null,
                 tier: null,
                 onClick: () => {
                   // Handle equipment selection
                 }
               });
               
               item.appendChild(itemPortrait);
             } else {
               // Fallback to text
               item.textContent = equipmentName;
             }
           } catch (e) {
             console.warn(`[Better Forge] Error creating equipment icon for ${equipmentName}:`, e);
             // Fallback to text
             item.textContent = equipmentName;
           }
                    } else {
             // Fallback to text if no game ID found
             item.textContent = equipmentName;
           }
        
                 eventManager.add(item, 'click', createSelectionHandler('equipment', equipmentName));
         
         // Mouse events are now handled by CSS classes
        
        equipmentContent.appendChild(item);
      });

      // Carry over an active Arsenal (col1) search term to this list
      if (forgeState.globalSearchTerm) {
        filterAutoUpgradeEquipmentList(forgeState.globalSearchTerm, equipmentContent);
      }

             // Second box - Tiers and Stats (split into two rows)
       const tiersBox = document.createElement('div');
       tiersBox.className = window.BAPanelStyle.classes.inset;
       tiersBox.style.cssText = 'display: flex; flex-direction: column; padding: 4px; flex: 1.2 1 0; min-width: 0; min-height: 0; box-sizing: border-box;';
       
       // Tiers row
       const tiersRow = document.createElement('div');
       tiersRow.style.cssText = 'display: flex; flex-direction: column;';
       
       const tiersTitle = document.createElement('h4');
       tiersTitle.className = 'pixel-font-14 text-whiteBrightest';
       tiersTitle.style.cssText = 'margin: 0 0 4px 0; text-align: center;';
       tiersTitle.textContent = t('mods.betterForge.tiersTitle');
       
       const tiersContent = document.createElement('div');
       tiersContent.style.cssText = 'display: grid; grid-template-columns: 1fr 1fr; gap: 6px 2px; padding: 2px; width: 100%; box-sizing: border-box; align-items: center; justify-items: center;';
       tiersContent.id = 'auto-upgrade-tiers-col';
       
       // Tier color function
       const getRarityBorderColor = (tierLevel) => {
         switch (tierLevel) {
           case 1: return "#ABB2BF"; // Grey
           case 2: return "#98C379"; // Green
           case 3: return "#61AFEF"; // Blue
           case 4: return "#C678DD"; // Purple
           case 5: return "#E5C07B"; // Yellow
           default: return "#3A404A";
         }
       };
       
       const tiers = [
         { name: 'T2', level: 2 },
         { name: 'T3', level: 3 },
         { name: 'T4', level: 4 },
         { name: 'T5', level: 5 }
       ];
       tiers.forEach(tier => {
         const tierItem = document.createElement('div');
         tierItem.className = 'auto-upgrade-tier pixel-font-14';
         tierItem.style.borderColor = getRarityBorderColor(tier.level);
         tierItem.textContent = tier.name;
         tierItem.title = t('mods.betterForge.tierN').replace('{n}', tier.level);
         
         eventManager.add(tierItem, 'click', createSelectionHandler('tiers', tier.level));
         
         // Mouse events are now handled by CSS classes
         
         tiersContent.appendChild(tierItem);
       });
       
       // Stats row
       const statsRow = document.createElement('div');
       statsRow.style.cssText = 'display: flex; flex-direction: column; margin-top: 12px;';
       
       const statsTitle = document.createElement('h4');
       statsTitle.className = 'pixel-font-14 text-whiteBrightest';
       statsTitle.style.cssText = 'margin: 0 0 4px 0; text-align: center;';
       statsTitle.textContent = t('mods.betterForge.statsTitle');
       
       const statsContent = document.createElement('div');
       statsContent.style.cssText = 'display: flex; flex-direction: row; gap: 4px; padding: 2px; width: 100%; box-sizing: border-box;';
       statsContent.id = 'auto-upgrade-stats-col';
       
       const stats = [
         { name: 'AD', icon: '/assets/icons/attackdamage.png' },
         { name: 'AP', icon: '/assets/icons/abilitypower.png' },
         { name: 'HP', icon: '/assets/icons/heal.png' }
       ];
       stats.forEach(stat => {
         const statItem = document.createElement('div');
         statItem.className = 'auto-upgrade-stat';
         statItem.title = stat.name;
         
         const statIcon = document.createElement('img');
         statIcon.src = stat.icon;
         statIcon.style.cssText = 'width: 12px; height: 12px; object-fit: contain;';
         statIcon.alt = stat.name;
         
         statItem.appendChild(statIcon);
         
         eventManager.add(statItem, 'click', createSelectionHandler('stats', stat.name));
         
         // Mouse events are now handled by CSS classes
         
         statsContent.appendChild(statItem);
       });
      
      // Third box - Details
      const detailsBox = document.createElement('div');
      detailsBox.className = window.BAPanelStyle.classes.inset;
      detailsBox.style.cssText = 'display: flex; flex-direction: column; padding: 4px; flex: 1 1 0; min-width: 0; min-height: 0; box-sizing: border-box;';
      
      const detailsTitle = document.createElement('h4');
      detailsTitle.className = 'pixel-font-14 text-whiteBrightest';
       detailsTitle.style.cssText = 'margin: 0 0 4px 0; text-align: center;';
      detailsTitle.textContent = t('mods.betterForge.resultTitle');
      
      const detailsContent = document.createElement('div');
      detailsContent.style.cssText = 'display: flex; flex-direction: column; align-items: center; justify-content: flex-start; color: rgb(160, 160, 160); text-align: center; padding: 8px; width: 100%; box-sizing: border-box; gap: 4px;';
      detailsContent.textContent = t('mods.betterForge.selectForResult');
      detailsContent.id = 'auto-upgrade-details-col';
      
             // Assemble the three columns
       equipmentBox.appendChild(equipmentTitle);
       equipmentBox.appendChild(createListScroll(equipmentContent));
       
       // Assemble tiers box with both rows
       tiersRow.appendChild(tiersTitle);
       tiersRow.appendChild(tiersContent);
       statsRow.appendChild(statsTitle);
       statsRow.appendChild(statsContent);
       tiersBox.appendChild(tiersRow);
       tiersBox.appendChild(statsRow);
       
       detailsBox.appendChild(detailsTitle);
       detailsBox.appendChild(createListScroll(detailsContent));
      
      threeColumnContainer.appendChild(equipmentBox);
      threeColumnContainer.appendChild(tiersBox);
      threeColumnContainer.appendChild(detailsBox);
      
      // Forge button and progress bar
      const forgeControls = document.createElement('div');
      forgeControls.style.cssText = 'display: flex; align-items: center; gap: 8px; height: 40px; margin-top: 4px; width: 100%; min-width: 0; box-sizing: border-box;';
      
      const forgeBtn = document.createElement('button');
      forgeBtn.id = 'auto-upgrade-forge-btn';
      forgeBtn.type = 'button';
      forgeBtn.className = window.BAPanelStyle.classes.button;
      forgeBtn.style.cssText = 'flex: 0.6; min-height: 27px;';
      forgeBtn.textContent = t('mods.betterForge.forge');
      
      eventManager.add(forgeBtn, 'click', () => {
        if (forgeState.isForging) {
          stopForging();
          return;
        }
        
        const { selectedEquipment, selectedTier, selectedStat } = getCurrentSelection();
        if (!selectedEquipment || !selectedTier || !selectedStat) {
          updateAutoUpgradeStatus(t('mods.betterForge.selectAllFirst'));
          return;
        }
        
        startForging(selectedEquipment, selectedStat, selectedTier);
      });
      
      const progressBar = document.createElement('div');
      progressBar.className = window.BAPanelStyle.classes.inset;
      progressBar.style.cssText = 'height: 25px; box-sizing: border-box; overflow: hidden; position: relative; flex: 0.4;';
      progressBar.id = 'auto-upgrade-progress';
      
      const progressFill = document.createElement('div');
      progressFill.style.cssText = 'width: 0%; height: 100%; background: rgb(62, 112, 52); transition: width 0.3s ease;';
      progressFill.id = 'auto-upgrade-progress-fill';
      
      const progressText = document.createElement('div');
      progressText.className = 'pixel-font-14 text-whiteHighlight';
      progressText.style.cssText = 'position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; z-index: 1;';
      progressText.textContent = '0%';
      progressText.id = 'auto-upgrade-progress-text';
      
      progressBar.appendChild(progressFill);
      progressBar.appendChild(progressText);
      
      forgeControls.appendChild(forgeBtn);
      forgeControls.appendChild(progressBar);
      
      // Separator after forge controls
      const separator2 = document.createElement('div');
      separator2.className = 'separator my-2.5';
      separator2.setAttribute('role', 'none');
      
      // Status message
      const statusRow = document.createElement('div');
      statusRow.style.cssText = 'display: flex; align-items: center; justify-content: center; min-height: 40px; margin: 5px 0 10px; width: 100%; min-width: 0; box-sizing: border-box;';
      
      const statusText = document.createElement('div');
      statusText.style.cssText = 'text-align: center;';
      statusText.textContent = t('mods.betterForge.selectToUpgrade');
      statusText.id = 'auto-upgrade-status';
      
      statusRow.appendChild(statusText);
      
      // Assemble everything
      columnContainer.appendChild(threeColumnContainer);
      columnContainer.appendChild(forgeControls);
      columnContainer.appendChild(separator2);
      columnContainer.appendChild(statusRow);
      
      div.appendChild(columnContainer);
      
      return div;
    } catch (error) {
      handleError(error, 'getAutoUpgradeContent', false);
      return document.createElement('div');
    }
   }

   function loadDisenchantEquipment() {
     try {
       const col2 = document.getElementById('disenchant-col2');
       
       if (!col2) {
         return;
       }
       
       col2.innerHTML = '';
       
       if (forgeState.isDisenchanting || forgeState.isDisenchantingInProgress) {
         col2.innerHTML = `<div style="color:#ffcc88;text-align:center;padding:16px;grid-column: span 7;">${t('mods.betterForge.disenchantInProgressLocked')}</div>`;
       } else {
         col2.innerHTML = `<div style="color:rgb(160,160,160);text-align:center;padding:16px;grid-column: span 7;">${t('mods.betterForge.clickToSelectDisenchant')}</div>`;
       }
       
       updateDisenchantStatus();
       
     } catch (error) {
       handleError(error, 'loadDisenchantEquipment', false);
     }
   }
   
   function createDisenchantEquipmentButton(equipment, sourceColumn) {
     const btn = document.createElement('button');
     btn.className = 'focus-style-visible active:opacity-70';
    btn.setAttribute('data-equipment', equipment.name || 'equipment');
     btn.setAttribute('data-equipment-id', equipment.id);
     btn.setAttribute('data-source-column', sourceColumn);
     btn.setAttribute('data-tier', equipment.tier || 1);
     
     btn.style.width = '34px';
     btn.style.height = '34px';
     btn.style.minWidth = '34px';
     btn.style.minHeight = '34px';
     btn.style.maxWidth = '34px';
     btn.style.maxHeight = '34px';
     btn.style.display = 'flex';
     btn.style.alignItems = 'center';
     btn.style.justifyContent = 'center';
     btn.style.padding = '0';
     btn.style.margin = '0';
     btn.style.border = 'none';
     btn.style.background = 'none';
     btn.style.cursor = 'pointer';
     
            if (forgeState.isDisenchanting || forgeState.isDisenchantingInProgress) {
         btn.style.opacity = '0.5';
         btn.style.cursor = 'not-allowed';
         btn.disabled = true;
       }
     
     let spriteId = '';
     try {
       const equipData = globalThis.state?.utils?.getEquipment(equipment.gameId);
       if (equipData && equipData.metadata) {
         spriteId = equipData.metadata.spriteId;
       }
     } catch (e) {
       console.warn(`[Better Forge] Error getting equipment data for ${equipment.name}:`, e);
     }
     
     if (spriteId && api?.ui?.components?.createItemPortrait) {
       try {
         const itemPortrait = api.ui.components.createItemPortrait({
           itemId: spriteId,
           stat: equipment.stat,
           tier: equipment.tier,
           onClick: () => {
             transferEquipment(equipment, sourceColumn);
           }
         });
         
         btn.innerHTML = '';
         btn.appendChild(itemPortrait);
         
         // Add warning symbol for T3, T4, T5 equipment
         const tier = equipment.tier || 1;
         if (tier >= 3) {
           addWarningSymbolToButton(btn);
         }
       } catch (e) {
         console.warn(`[Better Forge] Error creating item portrait for ${equipment.name}:`, e);
         createFallbackEquipmentSprite(btn, spriteId);
         
         // Add warning symbol for T3, T4, T5 equipment even for fallback
         const tier = equipment.tier || 1;
         if (tier >= 3) {
           addWarningSymbolToButton(btn);
         }
       }
     } else {
       createFallbackEquipmentSprite(btn, spriteId);
       
       // Add warning symbol for T3, T4, T5 equipment
       const tier = equipment.tier || 1;
       if (tier >= 3) {
         addWarningSymbolToButton(btn);
       }
     }
     
     eventManager.add(btn, 'click', () => {
       transferEquipment(equipment, sourceColumn);
     });
     
     return btn;
   }
   
     function updateDisenchantStatus(customMessage = null, isWarning = false, isSuccess = false) {
    try {
      const col2 = document.getElementById('disenchant-col2');
      const statusText = document.getElementById('disenchant-status');
      
      if (!col2 || !statusText) return;
      
      if (customMessage) {
        window.BANativeIcon.setText(statusText, customMessage);
        if (isSuccess) {
          statusText.style.color = '#4ade80';
        } else if (isWarning || customMessage.includes('WARNING')) {
          statusText.style.color = '#ff4444';
        } else {
          statusText.style.color = '';
        }
        return;
      }
      
      const equipmentItems = col2.querySelectorAll('button[data-equipment-id]');
      const totalItems = equipmentItems.length;
      
             equipmentItems.forEach(btn => {
        if (forgeState.isDisenchanting || forgeState.isDisenchantingInProgress) {
          btn.style.opacity = '0.5';
          btn.style.cursor = 'not-allowed';
          btn.disabled = true;
        } else {
          btn.style.opacity = '1';
          btn.style.cursor = 'pointer';
          btn.disabled = false;
        }
      });
      
      if (totalItems === 0) {
        statusText.textContent = t('mods.betterForge.noEquipmentSelected');
        statusText.style.color = '';
      } else {
        // Calculate total dust preview
        let totalDust = 0;
        equipmentItems.forEach(btn => {
          const tier = parseInt(btn.getAttribute('data-tier')) || 1;
          const equipment = { tier: tier };
          totalDust += getDisenchantDust(equipment);
        });
        
        if (forgeState.isConfirmationMode) {
          statusText.style.color = '';
          const targetLabel = getConfirmationDisenchantTargetLabel(equipmentItems);
          statusText.innerHTML = t('mods.betterForge.confirmDisenchantFor').replace('{target}', targetLabel).replace('{dust}', `<span style="color:#7dd3fc">${t('mods.betterForge.dustAmount').replace('{dust}', totalDust)}</span>`);
        } else {
          if (totalItems === 1) {
            statusText.textContent = t('mods.betterForge.oneItemSelected').replace('{dust}', totalDust);
          } else {
            statusText.textContent = t('mods.betterForge.itemsSelected').replace('{count}', totalItems).replace('{dust}', totalDust);
          }
          statusText.style.color = '';
        }
      }
    } catch (error) {
      handleError(error, 'updateDisenchantStatus', false);
    }
  }

   function transferToDisenchant(equipment) {
     try {
       if (forgeState.isDisenchanting || forgeState.isDisenchantingInProgress) {
         console.warn('[Better Forge] Cannot select equipment while disenchanting is in progress');
         return;
       }
       
       const col2 = document.getElementById('disenchant-col2');
       
       if (!col2) return;
       
       const existingBtn = col2.querySelector(`[data-equipment-id="${equipment.id}"]`);
       if (existingBtn) {
         return;
       }
       
       const instructionText = col2.querySelector('div[style*="grid-column: span 7"]');
       if (instructionText) {
         instructionText.remove();
       }
       
       const btn = createDisenchantEquipmentButton(equipment, 'col2');
       col2.appendChild(btn);
       
       hideEquipmentFromArsenal(equipment);
       
       if (forgeState.isConfirmationMode) {
         resetConfirmationMode();
       }
       
       // Refresh warning symbols for all equipment in disenchant box
       refreshWarningSymbols();
       
       updateDisenchantStatus();
       
     } catch (error) {
       handleError(error, 'transferToDisenchant', false);
     }
   }

   function transferEquipment(equipment, sourceColumn) {
     try {
       if (forgeState.isDisenchanting || forgeState.isDisenchantingInProgress) {
         console.warn('[Better Forge] Cannot remove equipment while disenchanting is in progress');
         return;
       }
       
       const col2 = document.getElementById('disenchant-col2');
       
       if (!col2) return;
       
       const sourceBtn = document.querySelector(`[data-equipment-id="${equipment.id}"][data-source-column="${sourceColumn}"]`);
       if (sourceBtn) {
         sourceBtn.remove();
         
         showEquipmentInArsenal(equipment);
         
         if (col2.children.length === 0) {
           col2.innerHTML = `<div style="color:rgb(160,160,160);text-align:center;padding:16px;grid-column: span 7;">${t('mods.betterForge.clickToSelectDisenchant')}</div>`;
         }
         
         if (forgeState.isConfirmationMode) {
           resetConfirmationMode();
         }
         
         // Refresh warning symbols for remaining equipment in disenchant box
         refreshWarningSymbols();
         
         updateDisenchantStatus();
       }
       
     } catch (error) {
       handleError(error, 'transferEquipment', false);
     }
   }

   function hideEquipmentFromArsenal(equipment) {
     try {
       const modalGrid = getBetterForgeModalArsenalGrid();
       if (!modalGrid) return;
       const arsenalButtons = modalGrid.querySelectorAll('button[data-equipment]');
       for (const btn of arsenalButtons) {
         if (btn.getAttribute('data-equipment') === equipment.name && 
             btn.getAttribute('data-equipment-id') === equipment.id) {
           btn.style.display = 'none';
           break;
         }
       }
     } catch (error) {
       handleError(error, 'hideEquipmentFromArsenal', false);
     }
   }

   function showEquipmentInArsenal(equipment) {
     try {
       const modalGrid = getBetterForgeModalArsenalGrid();
       if (!modalGrid) return;
       const arsenalButtons = modalGrid.querySelectorAll('button[data-equipment]');
       for (const btn of arsenalButtons) {
         if (btn.getAttribute('data-equipment') === equipment.name && 
             btn.getAttribute('data-equipment-id') === equipment.id) {
           btn.style.display = 'flex';
           break;
         }
       }
     } catch (error) {
       handleError(error, 'showEquipmentInArsenal', false);
     }
   }

  function hideSelectedEquipmentFromArsenal() {
    try {
      const col2 = document.getElementById('disenchant-col2');
      if (!col2) return;
      
      const selectedEquipmentIds = Array.from(col2.querySelectorAll('button[data-equipment-id]'))
        .map(btn => btn.getAttribute('data-equipment-id'));
      
      const arsenalScrollArea = getBetterForgeModalArsenalGrid();
      if (!arsenalScrollArea) return;
      
      selectedEquipmentIds.forEach(equipmentId => {
        const arsenalBtn = arsenalScrollArea.querySelector(`button[data-equipment-id="${equipmentId}"]`);
        if (arsenalBtn) {
          arsenalBtn.style.display = 'none';
        }
      });
    } catch (error) {
      console.warn('[Better Forge] Error hiding selected equipment:', error);
    }
  }
  
  function removeEquipmentFromLocalInventory(equipmentId) {
    try {
      if (!globalThis.state) {
        return;
      }
      
      const player = globalThis.state.player;
      if (!player) {
        return;
      }
      
      if (typeof player.send !== 'function') {
        return;
      }
      
      const currentState = player.getSnapshot?.();
      
      if (!currentState?.context?.equips) {
        return;
      }
      
              player.send({
          type: "setState",
          fn: (prev) => {
            if (prev?.equips) {
              const filteredEquips = prev.equips.filter(e => e.id !== equipmentId);
              return {
                ...prev,
                equips: filteredEquips
              };
            }
            
            if (prev?.context?.equips) {
              const filteredEquips = prev.context.equips.filter(e => e.id !== equipmentId);
              return {
                ...prev,
                context: {
                  ...prev.context,
                  equips: filteredEquips
                }
              };
            }
            
            return prev;
          },
        });
      
    } catch (e) {
      console.warn('[Better Forge] Failed to update local inventory for equipment:', e);
    }
  }

  function updateLocalInventoryGoldDust(goldChange = 0, dustChange = 0) {
    try {
      const player = globalThis.state?.player;
      if (!player) return;
      
      player.send({
        type: "setState",
        fn: (prev) => {
          const newState = { ...prev };
          newState.inventory = { ...prev.inventory };
          // Ensure context exists for dust updates
          newState.context = { ...prev.context };
          
          const currentGold = Number(prev.inventory?.gold ?? prev.gold ?? 0);
          const currentDust = readDustFromPlayerState(prev);
          
          if (goldChange !== 0) {
            const newGold = currentGold + goldChange;
            newState.inventory.gold = newGold;
            newState.gold = newGold;
          }
          
          if (dustChange !== 0) {
            const newDust = currentDust + dustChange;
            // Ensure dust never goes negative in local state
            const safeDust = Math.max(0, newDust);
            newState.inventory.dust = safeDust;
            newState.dust = safeDust;
            newState.context.dust = safeDust; // Also update context.dust for getUserCurrentDust()
          }
          
          return newState;
        },
      });
      
    } catch (e) {
      console.warn('[Better Forge] Failed to update local inventory gold/dust:', e);
    }
  }
  

  
  function restoreEquipmentToArsenal() {
    try {
      const col2 = document.getElementById('disenchant-col2');
      
      if (!col2) return;
      
      const disenchantButtons = col2.querySelectorAll('button[data-equipment-id]');
      
      const modalArsenalGrid = getBetterForgeModalArsenalGrid();
      disenchantButtons.forEach(btn => {
        const equipmentId = btn.getAttribute('data-equipment-id');
        const equipmentName = btn.getAttribute('data-equipment');
        
        if (!modalArsenalGrid) return;
        const arsenalButtons = modalArsenalGrid.querySelectorAll('button[data-equipment]');
        for (const arsenalBtn of arsenalButtons) {
          if (arsenalBtn.getAttribute('data-equipment') === equipmentName && 
              arsenalBtn.getAttribute('data-equipment-id') === equipmentId) {
            arsenalBtn.style.display = 'flex';
            break;
          }
        }
      });
      
      setTimeout(() => {
        try {
          if (modalArsenalGrid) {
            const hiddenArsenalButtons = modalArsenalGrid.querySelectorAll('button[data-equipment][style*="display: none"]');
            hiddenArsenalButtons.forEach(btn => {
              btn.style.display = 'flex';
            });
          }
          
          const arsenalScrollArea = getNativeArsenalEquipmentGrid();
          if (arsenalScrollArea) {
            arsenalScrollArea.style.opacity = '0.99';
            setTimeout(() => {
              arsenalScrollArea.style.opacity = '1';
            }, 10);
          }
        } catch (refreshError) {
          console.warn('[Better Forge] Could not refresh Arsenal display:', refreshError);
        }
      }, 100);
      
    } catch (error) {
      handleError(error, 'restoreEquipmentToArsenal', false);
    }
  }

   // ============================================================================
  // 12. INITIALIZATION AND CLEANUP FUNCTIONS
  // ============================================================================
  
  function injectBetterForgeButtonStyles() {
    if (!document.getElementById('betterforge-btn-css')) {
      const style = document.createElement('style');
      style.id = 'betterforge-btn-css';
      style.textContent = `
        button[data-bf-filtered] { display: none !important; }
        .auto-upgrade-item {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 2px;
          cursor: pointer;
          border: 1px solid transparent;
          height: 34px;
          min-height: 34px;
        }
        
        .auto-upgrade-item:hover {
          background: rgba(255,255,255,0.08);
          border-color: rgba(255,255,255,0.2);
        }
        
        .auto-upgrade-item.selected {
          border-color: #4CAF50 !important;
        }
        
        .auto-upgrade-tier {
          display: flex;
          align-items: center;
          justify-content: center;
          text-align: center;
          padding: 1px;
          cursor: pointer;
          border: 2px solid;
          background: rgba(255,255,255,0.05);
          width: 42px;
          height: 22px;
          box-sizing: border-box;
        }
        
        .auto-upgrade-tier:hover {
          background: rgba(255,255,255,0.15);
        }
        
        .auto-upgrade-tier.selected {
          outline: 2px solid #4CAF50 !important;
          outline-offset: 2px !important;
        }
        
        .auto-upgrade-stat {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 4px;
          cursor: pointer;
          border: 1px solid transparent;
          background: rgba(255,255,255,0.05);
          flex: 1;
          height: 24px;
          box-sizing: border-box;
        }
        
        .auto-upgrade-stat:hover {
          background: rgba(255,255,255,0.15);
          border-color: rgba(255,255,255,0.3);
        }
        
        .auto-upgrade-stat.selected {
          border-color: #4CAF50 !important;
        }

        /* While a forge is running, the pickers are locked */
        .forge-locked .auto-upgrade-item,
        .forge-locked .auto-upgrade-tier,
        .forge-locked .auto-upgrade-stat {
          pointer-events: none;
          cursor: not-allowed;
        }
        .forge-locked .auto-upgrade-item:not(.selected),
        .forge-locked .auto-upgrade-tier:not(.selected),
        .forge-locked .auto-upgrade-stat:not(.selected) {
          opacity: 0.45;
        }
      `;
      document.head.appendChild(style);
    }
  }

  let inventoryObserver = null;
  let buttonCheckInterval = null;
  let searchTimeout = null;
  let lastButtonCheck = 0;
  let failedAttempts = 0;
  let hasLoggedInventoryNotFound = false;
  let reinjectEventHandler = null;
  
  function observeInventory() {
    try {
      // Additional safety check for DOM readiness
      if (!document.body) {
        console.warn('[Better Forge] ⚠️ Document body not ready, retrying in 500ms...');
        setTimeout(observeInventory, 500);
        return;
      }

      if (inventoryObserver) {
        try { 
          inventoryObserver.disconnect(); 
        } catch (e) {
          console.warn('[Better Forge] Error disconnecting observer:', e);
        }
        inventoryObserver = null;
      }
      
      if (buttonCheckInterval) {
        clearInterval(buttonCheckInterval);
        buttonCheckInterval = null;
      }
      
      failedAttempts = 0;
      hasLoggedInventoryNotFound = false;
      
      lastButtonCheck = Date.now();
      buttonCheckInterval = setInterval(() => {
        try {
          const now = Date.now();
          if (now - lastButtonCheck > FORGE_CONFIG.BUTTON_CHECK_TIMEOUT) {
            clearInterval(buttonCheckInterval);
            buttonCheckInterval = null;
            return;
          }
          
          addBetterForgeButton();
        } catch (error) {
          handleError(error, 'button check interval', false);
        }
      }, FORGE_CONFIG.BUTTON_CHECK_INTERVAL);
      
      inventoryObserver = new MutationObserver((mutations) => {
        try {
          let shouldCheck = false;
          
          for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
              if (node.nodeType === Node.ELEMENT_NODE) {
                if (node.classList?.contains('container-inventory-4') ||
                    node.querySelector?.('.container-inventory-4') ||
                    node.querySelector?.('button.focus-style-visible')) {
                  shouldCheck = true;
                  break;
                }
              }
            }
            
            if (shouldCheck) break;
          }
          
          if (shouldCheck) {
            addBetterForgeButton();
          }
        } catch (error) {
          handleError(error, 'mutation observer', false);
        }
      });
      
      inventoryObserver.observe(document.body, { 
        childList: true, 
        subtree: true, ignoreBoardChurn: true,
        attributes: false,
        characterData: false
      });
      
      addBetterForgeButton();
    } catch (error) {
      handleError(error, 'observeInventory', false);
    }
  }
  
  function addBetterForgeButton() {
    try {
      // Additional safety checks
      if (!document || !document.body) {
        console.warn('[Better Forge] ⚠️ Document not ready, skipping button creation');
        return;
      }

      if (document.querySelector('.better-forge-inventory-button')) {
        failedAttempts = 0;
        hasLoggedInventoryNotFound = false;
        return;
      }
      
      const isOnInventoryPage = document.querySelector('.container-inventory-4') || 
                               document.querySelector('[data-page="inventory"]') ||
                               window.location.pathname.includes('inventory');
      
      if (!isOnInventoryPage) {
        return;
      }
      
      let inventoryContainer = document.querySelector('.container-inventory-4');
      
      if (!inventoryContainer) {
        failedAttempts++;
        if (failedAttempts >= FORGE_CONFIG.LOG_AFTER_ATTEMPTS && !hasLoggedInventoryNotFound) {
          console.log('[Better Forge] Inventory container not found, will retry...');
          hasLoggedInventoryNotFound = true;
        }
        return;
      }
      
      const forgeMiniElement = inventoryContainer.querySelector('img[src="/assets/misc/forge-mini.png"]');
      let targetButton = null;
      
      if (forgeMiniElement) {
        targetButton = forgeMiniElement.closest('button') || forgeMiniElement.closest('.focus-style-visible') || forgeMiniElement.parentElement;
      } else {
        const inventoryButtons = inventoryContainer.querySelectorAll('button.focus-style-visible');
        if (inventoryButtons.length > 0) {
          targetButton = inventoryButtons[inventoryButtons.length - 1];
        }
      }
      
      if (!targetButton) {
        failedAttempts++;
        if (failedAttempts >= FORGE_CONFIG.LOG_AFTER_ATTEMPTS && !hasLoggedInventoryNotFound) {
          console.log('[Better Forge] Target button not found, will retry...');
          hasLoggedInventoryNotFound = true;
        }
        return;
      }
      
      const forgeButton = document.createElement('button');
      forgeButton.className = 'focus-style-visible active:opacity-70 better-forge-inventory-button';
      const inventoryBorderStyle = window.betterUIConfig?.inventoryBorderStyle || 'Original';
      const borderDiv = window.getInventoryBorderStyle ? window.getInventoryBorderStyle(inventoryBorderStyle) : '';
      forgeButton.innerHTML = `
        <div data-hoverable="true" data-highlighted="false" data-disabled="false" class="container-slot surface-darker data-[disabled='true']:dithered data-[highlighted='true']:unset-border-image data-[hoverable='true']:hover:unset-border-image">
          <div class="relative grid h-full place-items-center">
            ${borderDiv}
            <img src="${SMITH_ICON_URL}" alt="Better Forge" style="width: 32px; height: 32px; object-fit: contain; position: relative; z-index: 2;">
            <div class="revert-pixel-font-spacing pointer-events-none absolute bottom-[3px] right-px flex h-2.5" style="z-index: 3;"><span class="relative" style="line-height: 1; font-size: 12px; color: #fff; font-family: 'Yalla', 'Trebuchet MS', Arial, sans-serif; letter-spacing: 0; font-weight: 600; text-shadow: -1px 0 0 #000, 1px 0 0 #000, 0 -1px 0 #000, 0 1px 0 #000; text-align: left; display: inline-block; width: 100%;" translate="no">Auto</span></div>
          </div>
        </div>
      `;
      eventManager.add(forgeButton, 'click', () => { 
        try {
          showBetterForgeModal(); 
        } catch (error) {
          handleError(error, 'forge button click', true);
        }
      });
      
      targetButton.insertAdjacentElement('afterend', forgeButton);
      failedAttempts = 0;
      hasLoggedInventoryNotFound = false;
      
      if (buttonCheckInterval) {
        clearInterval(buttonCheckInterval);
        buttonCheckInterval = null;
      }
    } catch (error) {
      handleError(error, 'addBetterForgeButton', false);
    }
  }

  function requestBetterForgeButtonReinject(source = 'unknown') {
    const hadButton = Boolean(document.querySelector('.better-forge-inventory-button'));
    addBetterForgeButton();
    const hasButtonNow = Boolean(document.querySelector('.better-forge-inventory-button'));
    console.log('[Better Forge] Reinjection request processed', { source, hadButton, hasButtonNow });
    return hasButtonNow;
  }
  
  function cleanup() {
    try {

      clearBetterForgeModalLayoutCleanup();
      activeBetterForgeModal = null;
      
      // Drop the cached inventory (holds a reference to the game's equips array)
      ownedEquipmentCache = { equips: null, length: -1, list: [] };
      equipmentButtonCache.clear();

      // Reset retry counters
      initRetryCount = 0;
      
      clearAllIntervals();
     
      if (buttonCheckInterval) {
        clearInterval(buttonCheckInterval);
        buttonCheckInterval = null;
      }
      
      // Cancel any ongoing animation frame
      if (currentAnimationFrame) {
        cancelAnimationFrame(currentAnimationFrame);
        currentAnimationFrame = null;
      }
      
      // Clear search timeout
      if (searchTimeout) {
        clearTimeout(searchTimeout);
        searchTimeout = null;
      }

      if (reinjectEventHandler) {
        try {
          window.removeEventListener('better-forge:reinject-button', reinjectEventHandler);
        } catch (e) {
          console.warn('[Better Forge] Error removing reinject listener:', e);
        }
        reinjectEventHandler = null;
      }
      
      forgeState.isDisenchanting = false;
      forgeState.isDisenchantingInProgress = false;
      forgeState.isConfirmationMode = false;
      forgeState.rateLimitedEquipment.clear();
      forgeState.rateLimitedEquipmentRetryCount.clear();
      
      // Clean up forging state
      forgeState.isForging = false;
      forgeState.isForgingInProgress = false;
      forgeState.isForgeConfirmationMode = false;
      forgeState.forgeQueue = [];
      forgeState.currentForgeStep = null;
      forgeState.forgeRateLimit = {
        lastRequest: 0,
        requestCount: 0,
        maxRequests: 30,
        timeWindow: 10000
      };
      forgeState.highlightedEquipment.clear();
      forgeState.intermediateResults.clear();
      
      removeEscKeyHandler();
      
      failedAttempts = 0;
      hasLoggedInventoryNotFound = false;
      
      clearDomCache();
      
      // Clean up dust display subscription
      cleanupDustDisplay();
      
      // Clean up all event listeners
      eventManager.cleanup();
      
      if (inventoryObserver) {
       try { 
         inventoryObserver.disconnect(); 
       } catch (e) {
         console.warn('[Better Forge] Error disconnecting observer:', e);
       }
       inventoryObserver = null;
     }
     
     // Remove UI elements
            try {
        const forgeButtons = document.querySelectorAll('.better-forge-inventory-button');
        forgeButtons.forEach(btn => {
          try {
            btn.remove();
          } catch (e) {
            console.warn('[Better Forge] Error removing button:', e);
          }
        });
      } catch (e) {
        console.warn('[Better Forge] Error removing forge buttons:', e);
      }
      
      try {
        const injectedStyle = document.getElementById('betterforge-btn-css');
        if (injectedStyle) {
          injectedStyle.remove();
        }
      } catch (e) {
        console.warn('[Better Forge] Error removing injected styles:', e);
      }
      
      if (typeof window !== 'undefined') {
       try {
         if (window.BetterForge) {
           delete window.BetterForge.cleanup;
           delete window.BetterForge.reinjectButton;
           delete window.BetterForge;
         }
       } catch (e) {
         console.warn('[Better Forge] Error cleaning global state:', e);
       }
     }
     
     console.log('[Better Forge] ✅ Cleanup completed successfully');
     
   } catch (error) {
     console.error('[Better Forge] 💥 Error during cleanup:', error);
   }
 }
  
  // Add proper initialization checks
  function initializeBetterForge() {
    try {
      // Check if required APIs are available
      if (!api) {
        console.error('[Better Forge] ❌ BestiaryModAPI not available');
        return false;
      }

      // Check if context is available
      if (!context) {
        console.error('[Better Forge] ❌ Mod context not available');
        return false;
      }

      // Check if game state is available
      if (!globalThis.state) {
        console.error('[Better Forge] ❌ Game state not available');
        return false;
      }

      // Check if player state is available
      if (!globalThis.state.player) {
        console.error('[Better Forge] ❌ Player state not available');
        return false;
      }

      // Wait for DOM to be ready before observing
      if (document.readyState === 'loading') {
        eventManager.add(document, 'DOMContentLoaded', () => {
          observeInventory();
        });
      } else {
        observeInventory();
      }
      
      console.log('[Better Forge] ✅ Initialized');
      return true;
    } catch (error) {
      console.error('[Better Forge] 💥 Initialization failed:', error);
      return false;
    }
  }

  // Retry logic for initialization
  let initRetryCount = 0;
  const MAX_INIT_RETRIES = 5;
  const INIT_RETRY_DELAY = 2000;

  function attemptInitialization() {
    if (initRetryCount >= MAX_INIT_RETRIES) {
      console.error(`[Better Forge] ❌ Failed to initialize after ${MAX_INIT_RETRIES} attempts`);
      return;
    }

    if (!initializeBetterForge()) {
      initRetryCount++;
      console.warn(`[Better Forge] ⚠️ Initialization attempt ${initRetryCount}/${MAX_INIT_RETRIES} failed, retrying in ${INIT_RETRY_DELAY}ms...`);
      
      setTimeout(attemptInitialization, INIT_RETRY_DELAY);
    }
  }

  if (config.enabled) {
    try {
      // Wait a bit for the game to fully load, then attempt initialization
      setTimeout(attemptInitialization, 1000);
      if (!reinjectEventHandler) {
        reinjectEventHandler = () => requestBetterForgeButtonReinject('custom-event');
        window.addEventListener('better-forge:reinject-button', reinjectEventHandler);
      }
    } catch (error) {
      handleError(error, 'initialization', false);
    }
  }
  
  if (typeof exports !== 'undefined') {
    exports.cleanup = cleanup;
    exports.showModal = showBetterForgeModal;
  }
  
  if (typeof window !== 'undefined') {
    window.BetterForge = window.BetterForge || {};
    window.BetterForge.cleanup = cleanup;
    window.BetterForge.showModal = showBetterForgeModal;
    window.BetterForge.reinjectButton = requestBetterForgeButtonReinject;
  }
  
})();

