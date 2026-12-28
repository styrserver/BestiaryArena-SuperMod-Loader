(function () {
  'use strict';

  console.log('[Better Rune Recycler] Mod loaded');

  // Translation helper (use api from loader, context, or BestiaryModAPI)
  const t = (key) => {
    const a = (typeof api !== 'undefined' && api) ? api : (typeof context !== 'undefined' && context && context.api) ? context.api : window.BestiaryModAPI;
    return (a && a.i18n && typeof a.i18n.t === 'function') ? a.i18n.t(key) : key;
  };

  // =====================================================
  // Constants and Configuration
  // =====================================================
  
  const MOD_NAME = 'Better Rune Recycler';
  
  const RUNE_RECYCLER_MODAL_CONFIG = {
    width: 650,
    height: 515,
    viewportPadding: 16,
    minWidth: 280,
    minHeight: 280
  };

  const STYLE_ID = 'better-rune-recycler-css';

  let runeRecyclerModalLayoutCleanup = null;
  let activeRuneRecyclerModal = null;

  const inventoryDB = window.inventoryDatabase;
  if (!inventoryDB?.getRuneTypes || !inventoryDB.resolveItemKey || !inventoryDB.getInventoryItemCount) {
    console.error('[Better Rune Recycler] Requires inventory-database.js. Enable it in mod settings.');
    return;
  }

  const RUNE_TYPES = inventoryDB.getRuneTypes();
  const RECYCLABLE_RUNE_TYPES = inventoryDB.getRecyclableRuneTypes();

  function createDefaultRecyclingConfig() {
    const config = {
      cycles: 1,
      useBlankRune: false,
      useMaxCycles: false,
    };
    RECYCLABLE_RUNE_TYPES.forEach(rune => {
      config[rune.key] = 0;
    });
    return config;
  }

  function getSacrificeCountPerCycle(config) {
    return RECYCLABLE_RUNE_TYPES.reduce((sum, rune) => sum + (config[rune.key] || 0), 0);
  }

  /** Map API alias keys (e.g. runeRecycleMonster) to canonical rune keys for stats/display. */
  function normalizeRuneKey(runeKey) {
    return inventoryDB.resolveItemKey(runeKey);
  }

  function trackRuneCreated(runeKey, count = 1) {
    const canonical = normalizeRuneKey(runeKey);
    recyclingStats.runesCreated[canonical] = (recyclingStats.runesCreated[canonical] || 0) + count;
  }

  // =====================================================
  // State Management
  // =====================================================
  
  let isRuneRecyclerActive = false;
  let recycleInProgress = false;
  
  // Recycling configuration
  let recyclingConfig = createDefaultRecyclingConfig();
  
  // Statistics tracking
  let recyclingStats = {
    cyclesCompleted: 0,
    totalCyclesTarget: null, // set at start of each run so "X / Y" keeps Y fixed
    runesConsumed: {},
    runesCreated: {},
    goldSpent: 0,
    errors: 0,
  };
  
  // API rate limiting
  const API_DELAY = 500; // ms between API calls
  const BLANK_RUNE_GOLD_COST = 3000; // gold cost per blank rune use
  const RECYCLE_GOLD_COST = 5000; // gold cost per recycle


  // =====================================================
  // Game State API Access
  // =====================================================

  /**
   * Get player's inventory from game state
   */
  function getPlayerInventory() {
    try {
      const inventory = globalThis.state?.player?.getSnapshot?.()?.context?.inventory;
      return inventory || null;
    } catch (error) {
      console.error('[Better Rune Recycler] Error getting inventory:', error);
      return null;
    }
  }

  /**
   * Get count of a specific rune type in inventory
   */
  function getRuneCount(runeKey) {
    const inventory = getPlayerInventory();
    if (!inventory) return 0;
    return inventoryDB.getInventoryItemCount(inventory, runeKey);
  }

  /**
   * Get all rune counts
   */
  function getAllRuneCounts() {
    const inventory = getPlayerInventory();
    if (!inventory) return {};
    
    const counts = {};
    RUNE_TYPES.forEach(rune => {
      counts[rune.key] = getRuneCount(rune.key);
    });
    
    return counts;
  }

  /**
   * Log current inventory state
   */
  function logInventoryState() {
    const runeCounts = getAllRuneCounts();
    console.log('[Better Rune Recycler] Current rune inventory:', runeCounts);
  }

  /**
   * Get player's current gold
   */
  function getPlayerGold() {
    try {
      const gold = globalThis.state?.player?.getSnapshot?.()?.context?.gold;
      return gold || 0;
    } catch (error) {
      console.error('[Better Rune Recycler] Error getting gold:', error);
      return 0;
    }
  }

  // =====================================================
  // Rune Recycling Logic
  // =====================================================

  /**
   * Update local inventory based on API response
   */
  function updateLocalInventory(inventoryDiff, goldDiff) {
    try {
      // Update via globalThis.state if available
      if (globalThis.state?.player?.send) {
        globalThis.state.player.send({
          type: 'setState',
          fn: (prev) => {
            const newInventory = { ...prev.inventory };
            const newGold = prev.gold + (goldDiff || 0);
            
            // Apply inventory differences
            if (inventoryDiff) {
              Object.keys(inventoryDiff).forEach(key => {
                const currentAmount = newInventory[key] || 0;
                const change = inventoryDiff[key];
                newInventory[key] = Math.max(0, currentAmount + change);
              });
            }
            
            return { 
              ...prev, 
              inventory: newInventory,
              gold: newGold
            };
          }
        });
        console.log('[Better Rune Recycler] Local inventory updated via state.player.send');
      } else {
        console.warn('[Better Rune Recycler] Cannot update local inventory - state.player.send not available');
      }
    } catch (error) {
      console.error('[Better Rune Recycler] Error updating local inventory:', error);
    }
  }

  /**
   * Perform a single rune recycle via API
   */
  async function performRuneRecycle(rune1, rune2, rune3) {
    try {
      const url = 'https://bestiaryarena.com/api/trpc/inventory.useRecycleRune?batch=1';
      const payload = {
        "0": {
          "json": [rune1, rune2, rune3]
        }
      };

      console.log('[Better Rune Recycler] Performing recycle with:', [rune1, rune2, rune3]);

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'accept': '*/*',
          'content-type': 'application/json',
          'x-game-version': String(globalThis.state?.GAME_VERSION ?? '1')
        },
        credentials: 'include',
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error(`API returned status ${response.status}`);
      }

      const data = await response.json();
      console.log('[Better Rune Recycler] Recycle response:', data);

      // Parse the response
      const result = data[0]?.result?.data?.json;
      if (!result) {
        throw new Error('Invalid response format');
      }

      // Update local inventory immediately
      updateLocalInventory(result.inventoryDiff, result.goldDiff);

      return {
        success: true,
        inventoryDiff: result.inventoryDiff,
        goldDiff: result.goldDiff,
        runeCreated: result.rune,
        achievementUnlocked: result.achiev
      };

    } catch (error) {
      console.error('[Better Rune Recycler] Error performing recycle:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Use one Blank Rune via API (e.g. to convert to another rune).
   */
  async function performUseBlankRune() {
    try {
      const url = 'https://bestiaryarena.com/api/trpc/inventory.useBlankRune?batch=1';
      const payload = { "0": { "json": null, "meta": { "values": ["undefined"] } } };

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'accept': '*/*',
          'content-type': 'application/json',
          'x-game-version': String(globalThis.state?.GAME_VERSION ?? '1')
        },
        credentials: 'include',
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error(`API returned status ${response.status}`);
      }

      const data = await response.json();
      const result = data[0]?.result?.data?.json;
      const runeCreated = result?.rune ?? result?.runeCreated;
      if (result && result.inventoryDiff != null) {
        updateLocalInventory(result.inventoryDiff, result.goldDiff || 0);
        return { success: true, inventoryDiff: result.inventoryDiff, runeCreated };
      } else {
        updateLocalInventory({ runeBlank: -1 }, 0);
        return { success: true, inventoryDiff: { runeBlank: -1 }, runeCreated };
      }
    } catch (error) {
      console.error('[Better Rune Recycler] Error using blank rune:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Returns true if we can perform at least one more cycle (either blank or recycle).
   */
  function canDoOneMoreCycle() {
    const config = recyclingConfig;
    const inv = getPlayerInventory();
    if (!inv) return false;
    const gold = getPlayerGold();
    const sacrifice = buildSacrificeArray(config);
    const useBlank = config.useBlankRune && getRuneCount('runeBlank') > 0 && gold >= BLANK_RUNE_GOLD_COST;
    if (useBlank) return true;
    if (gold < RECYCLE_GOLD_COST) return false;
    const needRecycle = 1 + sacrifice.filter(k => k === 'runeRecycle').length;
    if (getRuneCount('runeRecycle') < needRecycle) return false;
    for (const key of sacrifice) {
      const count = getRuneCount(key);
      const need = (key === 'runeRecycle' ? needRecycle : 1);
      if (count < need) return false;
    }
    return true;
  }

  /**
   * Validate if recycling is possible with current resources.
   * When useBlankRune is on, blank cycles cost 3000 gold each, recycle cycles cost 5000 each.
   * When useMaxCycles is on, we only need to be able to do at least one cycle.
   */
  function validateRecycling(config) {
    const inventory = getPlayerInventory();
    if (!inventory) {
      return { valid: false, reason: 'Cannot access inventory' };
    }

    const gold = getPlayerGold();
    const cycles = config.useMaxCycles ? 1 : (config.cycles || 1);
    const blankCount = getRuneCount('runeBlank');
    const useBlank = !!config.useBlankRune;
    const blankCycles = useBlank ? Math.min(blankCount, cycles) : 0;
    const recycleCycles = cycles - blankCycles;

    if (config.useMaxCycles && !canDoOneMoreCycle()) {
      return { valid: false, reason: t('mods.betterRuneRecycler.cannotPerformOneCycle') };
    }

    // Gold: 3000 per blank cycle, 5000 per recycle cycle
    const goldNeeded = blankCycles * BLANK_RUNE_GOLD_COST + recycleCycles * RECYCLE_GOLD_COST;
    if (gold < goldNeeded) {
      return { valid: false, reason: `Not enough gold (have ${gold}, need ${goldNeeded})` };
    }

    // Check if we have enough runes to sacrifice for recycle cycles (including Recycle Runes if used)
    const runesNeeded = {};
    RECYCLABLE_RUNE_TYPES.forEach(rune => {
      runesNeeded[rune.key] = (config[rune.key] || 0) * recycleCycles;
    });
    runesNeeded.runeRecycle += recycleCycles;

    for (const [runeKey, needed] of Object.entries(runesNeeded)) {
      if (needed > 0) {
        const available = getRuneCount(runeKey);
        if (available < needed) {
          const runeName = inventoryDB.getRuneType(runeKey)?.displayName || runeKey;
          const forRecycling = runeKey === 'runeRecycle' ? ` (${recycleCycles} to use + ${config.runeRecycle * recycleCycles} to sacrifice)` : '';
          return { valid: false, reason: `Not enough ${runeName}${forRecycling} (have ${available}, need ${needed})` };
        }
      }
    }

    // Check if exactly 3 runes are selected per cycle (needed when we do any recycle)
    const totalRunesPerCycle = getSacrificeCountPerCycle(config);
    if (totalRunesPerCycle !== 3) {
      return { valid: false, reason: `Must select exactly 3 runes per cycle (currently ${totalRunesPerCycle})` };
    }

    return { valid: true };
  }

  /**
   * Get maximum cycles possible with current rune selection, inventory, and gold.
   * When useBlankRune is on: blank cycles cost 3000 gold each, recycle cycles 5000 each.
   */
  function getMaxCycles() {
    const totalRunesPerCycle = getSacrificeCountPerCycle(recyclingConfig);
    if (totalRunesPerCycle !== 3) return 999;

    const inventory = getPlayerInventory();
    if (!inventory) return 999;

    const gold = getPlayerGold();

    const perCycle = {};
    RECYCLABLE_RUNE_TYPES.forEach(rune => {
      perCycle[rune.key] = recyclingConfig[rune.key] || 0;
    });
    perCycle.runeRecycle += 1; // +1 for the 1 Recycle Rune cost per cycle

    let maxRecycleCyclesFromRunes = 999;
    for (const [runeKey, needPerCycle] of Object.entries(perCycle)) {
      if (needPerCycle > 0) {
        const available = getRuneCount(runeKey);
        maxRecycleCyclesFromRunes = Math.min(maxRecycleCyclesFromRunes, Math.floor(available / needPerCycle));
      }
    }
    maxRecycleCyclesFromRunes = Math.max(0, maxRecycleCyclesFromRunes);

    if (recyclingConfig.useBlankRune) {
      const blankCount = getRuneCount('runeBlank');
      const maxBlankFromGold = Math.floor(gold / BLANK_RUNE_GOLD_COST);
      const maxBlankCycles = Math.min(blankCount, maxBlankFromGold);
      const goldAfterBlanks = gold - maxBlankCycles * BLANK_RUNE_GOLD_COST;
      const maxRecycleFromGold = Math.floor(goldAfterBlanks / RECYCLE_GOLD_COST);
      const maxRecycleCycles = Math.min(maxRecycleCyclesFromRunes, maxRecycleFromGold);
      return Math.max(1, maxBlankCycles + maxRecycleCycles);
    }

    const maxFromGold = Math.floor(gold / RECYCLE_GOLD_COST);
    const maxRecycleCycles = Math.min(maxRecycleCyclesFromRunes, maxFromGold);
    return Math.max(1, maxRecycleCycles);
  }

  /**
   * Build the sacrifice array for one cycle based on config
   */
  function buildSacrificeArray(config) {
    const sacrifice = [];
    RECYCLABLE_RUNE_TYPES.forEach(rune => {
      for (let i = 0; i < (config[rune.key] || 0); i++) sacrifice.push(rune.key);
    });
    return sacrifice;
  }

  /**
   * Update statistics after a recycle
   */
  function updateStats(result, sacrifice) {
    if (result.success) {
      recyclingStats.cyclesCompleted++;
      
      // Track consumed runes (the 3 sacrificed)
      sacrifice.forEach(runeKey => {
        if (!recyclingStats.runesConsumed[runeKey]) {
          recyclingStats.runesConsumed[runeKey] = 0;
        }
        recyclingStats.runesConsumed[runeKey]++;
      });
      // Each recycle also consumes 1 Recycle Rune as the cost to use the recycler
      recyclingStats.runesConsumed['runeRecycle'] = (recyclingStats.runesConsumed['runeRecycle'] || 0) + 1;
      
      // Track created rune
      const createdRune = result.runeCreated;
      if (createdRune) {
        trackRuneCreated(createdRune);
      }
      
      // Track gold spent
      recyclingStats.goldSpent += Math.abs(result.goldDiff || 0);
    } else {
      recyclingStats.errors++;
    }
  }

  /**
   * Update statistics after using a Blank Rune (instead of recycling for that cycle).
   * Blank rune use costs BLANK_RUNE_GOLD_COST gold.
   */
  function updateStatsForBlankRune(blankResult) {
    if (!blankResult.success) return;
    recyclingStats.cyclesCompleted++;
    recyclingStats.runesConsumed['runeBlank'] = (recyclingStats.runesConsumed['runeBlank'] || 0) + 1;
    recyclingStats.goldSpent += BLANK_RUNE_GOLD_COST;
    const diff = blankResult.inventoryDiff;
    if (diff && typeof diff === 'object') {
      for (const [runeKey, delta] of Object.entries(diff)) {
        if (typeof delta === 'number' && delta > 0) {
          trackRuneCreated(runeKey, delta);
        }
      }
    }
    // Also add resulting rune from API when returned as single field (rune / runeCreated)
    const createdRune = blankResult.runeCreated;
    if (typeof createdRune === 'string' && createdRune) {
      const alreadyFromDiff = diff && typeof diff[createdRune] === 'number' && diff[createdRune] > 0;
      if (!alreadyFromDiff) {
        trackRuneCreated(createdRune);
      }
    }
  }

  /**
   * Start automated recycling process
   */
  async function startRecycling() {
    if (recycleInProgress) {
      console.log('[Better Rune Recycler] Recycling already in progress');
      return;
    }

    // Validate configuration
    const validation = validateRecycling(recyclingConfig);
    if (!validation.valid) {
      updateStatusMessage(validation.reason, 'error');
      return;
    }

    recycleInProgress = true;
    const cyclesAtRunStart = recyclingStats.cyclesCompleted;
    const useMaxCycles = !!recyclingConfig.useMaxCycles;
    const totalCycles = useMaxCycles ? null : recyclingConfig.cycles;
    recyclingStats.totalCyclesTarget = totalCycles; // null = "Max" mode, show "X / Max"
    
    const sacrifice = buildSacrificeArray(recyclingConfig);

    const statusTotal = useMaxCycles ? t('mods.betterRuneRecycler.maxCheckboxLabel') : String(totalCycles);
    updateStatusMessage(useMaxCycles ? t('mods.betterRuneRecycler.startingRecyclingMax') : t('mods.betterRuneRecycler.startingRecycling').replace('{total}', statusTotal), 'info');
    updateStartStopButton(true);

    let i = 0;
    const runCycle = async () => {
      if (!recycleInProgress) return false;
      if (!isRuneRecyclerModalOpen()) {
        recycleInProgress = false;
        updateStatusMessage(t('mods.betterRuneRecycler.stoppedAtCycle').replace('{current}', String(i)).replace('{total}', statusTotal), 'warning');
        return false;
      }
      if (useMaxCycles && !canDoOneMoreCycle()) return false;

      updateStatusMessage(t('mods.betterRuneRecycler.recyclingProgress').replace('{current}', String(i + 1)).replace('{total}', statusTotal), 'info');

      const useBlankThisCycle = recyclingConfig.useBlankRune && getRuneCount('runeBlank') > 0 && getPlayerGold() >= BLANK_RUNE_GOLD_COST;

      if (useBlankThisCycle) {
        const blankResult = await performUseBlankRune();
        if (blankResult.success) {
          const fromField = blankResult.runeCreated;
          const fromDiff = blankResult.inventoryDiff && Object.entries(blankResult.inventoryDiff)
            .filter(([, d]) => typeof d === 'number' && d > 0)
            .map(([k]) => k);
          const created = fromField ? [fromField] : (fromDiff || []);
          if (created.length) console.log('[Better Rune Recycler] Blank rune created:', created);
        }
        updateStatsForBlankRune(blankResult);
        if (!blankResult.success) {
          updateStatusMessage(t('mods.betterRuneRecycler.errorAtCycle').replace('{current}', String(i + 1)).replace('{error}', blankResult.error || ''), 'error');
          recycleInProgress = false;
          return false;
        }
      } else {
        const result = await performRuneRecycle(sacrifice[0], sacrifice[1], sacrifice[2]);
        updateStats(result, sacrifice);
        if (!result.success) {
          updateStatusMessage(t('mods.betterRuneRecycler.errorAtCycle').replace('{current}', String(i + 1)).replace('{error}', result.error || ''), 'error');
          recycleInProgress = false;
          return false;
        }
      }

      updateStatsDisplay();
      updateInventoryDisplay();
      i++;
      return true;
    };

    if (useMaxCycles) {
      while (recycleInProgress && isRuneRecyclerModalOpen() && canDoOneMoreCycle()) {
        const ok = await runCycle();
        if (!ok) break;
        const chunk = 100;
        for (let waited = 0; waited < API_DELAY && recycleInProgress && isRuneRecyclerModalOpen(); waited += chunk) {
          await new Promise(resolve => setTimeout(resolve, chunk));
        }
      }
      recyclingStats.totalCyclesTarget = recyclingStats.cyclesCompleted - cyclesAtRunStart; // this run only, for status text
    } else {
      for (; i < totalCycles; ) {
        const ok = await runCycle();
        if (!ok) break;
        if (i < totalCycles) {
          const chunk = 100;
          for (let waited = 0; waited < API_DELAY && recycleInProgress && isRuneRecyclerModalOpen(); waited += chunk) {
            await new Promise(resolve => setTimeout(resolve, chunk));
          }
        }
      }
    }

    const completedThisRun = recyclingStats.cyclesCompleted - cyclesAtRunStart;
    const totalDisplayForMessage = recyclingStats.totalCyclesTarget != null ? String(recyclingStats.totalCyclesTarget) : statusTotal;
    if (recycleInProgress) {
      recycleInProgress = false;
      updateStatusMessage(t('mods.betterRuneRecycler.completedCycles').replace('{completed}', String(completedThisRun)).replace('{total}', totalDisplayForMessage), 'success');
      updateStartStopButton(false);
      updateInventoryDisplay();
    } else {
      updateStatusMessage(t('mods.betterRuneRecycler.stoppedAtCycle').replace('{current}', String(completedThisRun)).replace('{total}', totalDisplayForMessage), 'warning');
      updateStartStopButton(false);
    }
  }

  /**
   * Stop the recycling process
   */
  function stopRecycling() {
    if (!recycleInProgress) return;
    recycleInProgress = false;
    updateStatusMessage(t('common.stopping'), 'warning');
    console.log('[Better Rune Recycler] Recycling stopped by user');
  }

  /**
   * Check if the Better Rune Recycler modal is still open (like Autoscroller's isModalOpen).
   * When the user closes the modal (button, overlay, Escape), content is unmounted so our button is gone.
   */
  function isRuneRecyclerModalOpen() {
    const dialog = document.querySelector('div[role="dialog"][data-state="open"]');
    if (!dialog) return false;
    return !!dialog.querySelector('#start-stop-btn');
  }

  // =====================================================
  // UI Components
  // =====================================================


  /**
   * Add Better Rune Recycler button inside the inventory grid (like Better Forge)
   */
  let buttonCheckInterval = null;
  let inventoryObserver = null;
  let failedAttempts = 0;
  let hasLoggedInventoryNotFound = false;
  const LOG_AFTER_ATTEMPTS = 5;

  function addRuneRecyclerButton() {
    // Check if button already exists
    if (document.querySelector('.better-rune-recycler-inventory-button')) {
      failedAttempts = 0;
      hasLoggedInventoryNotFound = false;
      return;
    }
    
    // Check if we're on the inventory page
    const isOnInventoryPage = document.querySelector('.container-inventory-4') || 
                             document.querySelector('[data-page="inventory"]') ||
                             window.location.pathname.includes('inventory');
    
    if (!isOnInventoryPage) {
      return; // Don't try to add button if not on inventory page
    }
    
    let inventoryContainer = document.querySelector('.container-inventory-4');
    
    if (!inventoryContainer) {
      failedAttempts++;
      if (failedAttempts >= LOG_AFTER_ATTEMPTS && !hasLoggedInventoryNotFound) {
        console.log('[Better Rune Recycler] Inventory container not found, will retry...');
        hasLoggedInventoryNotFound = true;
      }
      return;
    }
    
    // Look for the runes backpack (item ID 21445) in the inventory
    // The runes backpack has class "id-21445"
    let runesBackpackElement = inventoryContainer.querySelector('.id-21445, [class*="id-21445"]');
    let targetButton = null;
    
    if (runesBackpackElement) {
      // Find the button containing the runes backpack
      targetButton = runesBackpackElement.closest('button.focus-style-visible');
      if (!targetButton) {
        // Fallback: try to find parent button
        targetButton = runesBackpackElement.closest('button');
      }
    } else {
      // Fallback: use last button in inventory
      const inventoryButtons = inventoryContainer.querySelectorAll('button.focus-style-visible');
      if (inventoryButtons.length > 0) {
        targetButton = inventoryButtons[inventoryButtons.length - 1];
      }
    }
    
    if (!targetButton) {
      failedAttempts++;
      if (failedAttempts >= LOG_AFTER_ATTEMPTS && !hasLoggedInventoryNotFound) {
        console.log('[Better Rune Recycler] Target button not found, will retry...');
        hasLoggedInventoryNotFound = true;
      }
      return;
    }
    
    // Create the Better Rune Recycler button (following Better Forge pattern)
    const betterRuneRecyclerButton = document.createElement('button');
    betterRuneRecyclerButton.className = 'focus-style-visible active:opacity-70 better-rune-recycler-inventory-button';
    
    // Get inventory border style (same as Better Forge)
    const inventoryBorderStyle = window.betterUIConfig?.inventoryBorderStyle || 'Original';
    const borderDiv = window.getInventoryBorderStyle ? window.getInventoryBorderStyle(inventoryBorderStyle) : '';
    
    betterRuneRecyclerButton.innerHTML = `
      <div data-hoverable="true" data-highlighted="false" data-disabled="false" class="container-slot surface-darker data-[disabled='true']:dithered data-[highlighted='true']:unset-border-image data-[hoverable='true']:hover:unset-border-image">
        <div class="relative grid h-full place-items-center">
          ${borderDiv}
          <img src="/assets/icons/rune-recycle.png" alt="Better Rune Recycler" style="width: 32px; height: 32px; object-fit: contain; position: relative; z-index: 2;">
          <div class="revert-pixel-font-spacing pointer-events-none absolute bottom-[3px] right-px flex h-2.5" style="z-index: 3;"><span class="relative" style="line-height: 1; font-size: 12px; color: #fff; font-family: 'Yalla', 'Trebuchet MS', Arial, sans-serif; letter-spacing: 0; font-weight: 600; text-shadow: -1px 0 0 #000, 1px 0 0 #000, 0 -1px 0 #000, 0 1px 0 #000; text-align: left; display: inline-block; width: 100%;" translate="no">${t('mods.betterRuneRecycler.buttonLabelAuto')}</span></div>
        </div>
      </div>
    `;
    
    betterRuneRecyclerButton.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openRuneRecyclerModal();
    });
    
    // Insert after the target button
    if (targetButton.nextSibling) {
      targetButton.parentNode.insertBefore(betterRuneRecyclerButton, targetButton.nextSibling);
    } else {
      targetButton.parentNode.appendChild(betterRuneRecyclerButton);
    }
    
    failedAttempts = 0;
    hasLoggedInventoryNotFound = false;
  }
  
  function observeInventory() {
    // Check periodically for button
    buttonCheckInterval = setInterval(() => {
      addRuneRecyclerButton();
    }, 1000);
    
    // Also observe DOM changes
    inventoryObserver = new MutationObserver((mutations) => {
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
        addRuneRecyclerButton();
      }
    });
    
    inventoryObserver.observe(document.body, { 
      childList: true, 
      subtree: true, ignoreBoardChurn: true,
      attributes: false,
      characterData: false
    });
    
    addRuneRecyclerButton();
  }

  /**
   * Layout only: the look comes from the game's own classes via window.BAPanelStyle (content/client.js).
   */
  function ensureModalStyles() {
    window.BAPanelStyle.ensureStyles();
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .brr-root {
        --brr-muted: #A9B0BC;
        --brr-green: #98C379;
        --brr-red: #E06C75;
        --brr-gold: rgb(248, 200, 16);
        flex: 1 1 0; min-width: 0; min-height: 0;
        display: flex; flex-direction: column;
        container-type: inline-size;
      }
      .brr-columns { flex: 1 1 0; min-height: 0; display: flex; gap: 8px; }
      .brr-column { flex: 1 1 0; min-width: 0; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
      .brr-config { flex-grow: 354; }
      .brr-stats { flex-grow: 254; }
      .brr-column > h2 { margin: 0; flex: 0 0 auto; }
      .brr-body { flex: 1 1 0; min-height: 0; box-sizing: border-box; padding: 6px; display: flex; flex-direction: column; gap: 6px; line-height: 17px; }
      .brr-body > :not(.brr-fill) { flex: 0 0 auto; }
      .brr-fill { flex: 1 1 0; min-height: 0; }
      /* Info text and rune cards: one block, centered above the first separator; shrinks and scrolls when low on room */
      .brr-config .brr-body > :first-child { margin-top: auto; }
      .brr-config .brr-fill { flex: 0 1 auto; margin-bottom: auto; }
      .brr-muted { color: var(--brr-muted); }
      .brr-center { text-align: center; }
      .brr-rune-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
      .brr-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; }
      .brr-card { box-sizing: border-box; padding: 4px 6px; }
      .brr-group { display: flex; align-items: center; gap: 6px; min-width: 0; }
      .brr-group > img { flex-shrink: 0; }
      .brr-rune-icon { width: 32px; height: 32px; image-rendering: pixelated; }
      .brr-mini-icon { width: 12px; height: auto; image-rendering: pixelated; }
      .brr-help { cursor: help; }
      .brr-root label { cursor: pointer; user-select: none; }
      .brr-rune-input { width: 44px; height: 25px; }
      .brr-cycles-input { width: 64px; height: 25px; }
      .brr-status { min-height: 34px; display: flex; align-items: center; justify-content: center; text-align: center; }
      .brr-status[data-type="idle"] { color: var(--brr-muted); }
      .brr-status[data-type="success"] { color: var(--brr-green); }
      .brr-status[data-type="warning"] { color: var(--brr-gold); }
      .brr-status[data-type="error"] { color: var(--brr-red); }
      .brr-start { width: 100%; min-height: 27px; cursor: pointer; }
      .brr-stats-list { display: flex; flex-direction: column; gap: 2px; padding-right: 6px; }
      .brr-section { display: flex; flex-direction: column; gap: 4px; }
      .brr-section > :first-child { flex: 0 0 auto; }
      /* Whole pixels: an even split can put the second section's separators on a half pixel */
      .brr-section:first-child { flex: 0 0 round(down, calc(50% - 40px), 1px); }
      .brr-consumed { color: var(--brr-red); }
      .brr-created { color: var(--brr-green); }
      /* The game tiles a 158px image for this line; between pixels its tiles get different brightness. Same colours
         as borders stay even at any position or zoom. Includes the dialog's own line above the footer. */
      [role="dialog"]:has(.brr-root) .separator {
        box-sizing: border-box; background: none;
        border: solid; border-width: 1px 0; border-color: rgb(41, 41, 41) transparent rgb(117, 117, 117);
      }
      /* Phones: stack the columns and scroll the window body */
      @container (max-width: 520px) {
        .brr-columns { flex-direction: column; overflow-y: auto; scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, 0.3) rgba(0, 0, 0, 0.35); }
        .brr-column, .brr-body, .brr-config .brr-fill { flex: 0 0 auto; }
        .brr-section, .brr-section:first-child { flex: 0 0 150px; }
      }
      @media (pointer: coarse) {
        .brr-rune-input, .brr-cycles-input, .brr-start { height: 32px; }
      }
    `;
    document.head.appendChild(style);
  }

  function createEl(tag, className = '', text = '') {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  /**
   * One modal column: inset game frame with a title bar
   */
  function createColumn(title, body, className) {
    const column = createEl('div', `brr-column ${className} ${window.BAPanelStyle.classes.inset}`);
    body.classList.add('brr-body');
    column.append(createEl('h2', 'widget-top widget-top-text pixel-font-16 brr-center', title), body);
    return column;
  }

  function getRuneRecyclerModalDimensions() {
    const { width, height, minWidth, minHeight, viewportPadding } = RUNE_RECYCLER_MODAL_CONFIG;
    const fit = (size, min, viewport) => Math.max(min, Math.min(size, viewport - viewportPadding * 2));
    return {
      width: fit(width, minWidth, window.innerWidth),
      height: fit(height, minHeight, window.innerHeight)
    };
  }

  function clearRuneRecyclerModalLayoutCleanup() {
    if (runeRecyclerModalLayoutCleanup) {
      runeRecyclerModalLayoutCleanup();
      runeRecyclerModalLayoutCleanup = null;
    }
  }

  /**
   * createModal sizes the dialog when it opens; this keeps it inside the window afterwards.
   */
  function setupRuneRecyclerModalResponsiveLayout(dialog) {
    clearRuneRecyclerModalLayoutCleanup();
    const onResize = () => {
      const { width, height } = getRuneRecyclerModalDimensions();
      dialog.style.width = dialog.style.minWidth = dialog.style.maxWidth = `${width}px`;
      dialog.style.height = dialog.style.minHeight = dialog.style.maxHeight = `${height}px`;
    };
    window.addEventListener('resize', onResize);
    runeRecyclerModalLayoutCleanup = () => window.removeEventListener('resize', onResize);
  }

  /**
   * Open the Better Rune Recycler modal
   */
  function openRuneRecyclerModal() {
    try {
      // Check if API is available
      const api = window.BestiaryModAPI;
      if (!api || !api.ui || !api.ui.components || !api.ui.components.createModal) {
        console.error('[Better Rune Recycler] BestiaryModAPI not ready yet, retrying...');
        setTimeout(openRuneRecyclerModal, 500);
        return;
      }
      
      // Close existing modal if open (send ESC keys)
      for (let i = 0; i < 2; i++) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, which: 27, bubbles: true }));
      }
      
      clearRuneRecyclerModalLayoutCleanup();
      activeRuneRecyclerModal = null;

      setTimeout(() => {
        try {
          const modalDimensions = getRuneRecyclerModalDimensions();

          ensureModalStyles();
          const contentDiv = createEl('div', 'brr-root pixel-font-14 text-whiteRegular');
          const columns = createEl('div', 'brr-columns');
          columns.append(
            createColumn(t('mods.betterRuneRecycler.configuration'), getConfigContent(), 'brr-config'),
            createColumn(t('mods.betterRuneRecycler.statistics'), getStatsContent(), 'brr-stats')
          );
          contentDiv.appendChild(columns);
          
          const modalInstance = api.ui.components.createModal({
            title: t('mods.betterRuneRecycler.modalTitle'),
            width: modalDimensions.width,
            height: modalDimensions.height,
            content: contentDiv,
            buttons: [{ text: t('common.close'), primary: true }],
            onClose: () => {
              clearRuneRecyclerModalLayoutCleanup();
              activeRuneRecyclerModal = null;
              // Force-stop recycling when modal is closed (by button, overlay, or Escape)
              if (recycleInProgress) {
                stopRecycling();
              }
            }
          });

          activeRuneRecyclerModal = modalInstance;
          setupRuneRecyclerModalResponsiveLayout(modalInstance.element);
          
          // Setup event listeners after modal is created (only if our modal is still open)
          setTimeout(() => {
            if (!isRuneRecyclerModalOpen()) return;
            setupModalEventListeners();
            updateStatsDisplay();
          }, 100);
          
          // Inject "Created by btlucas" into the framework footer (same pattern as Better Forge)
          setTimeout(() => {
            if (!isRuneRecyclerModalOpen()) return;
            injectCreatedByIntoModalFooter();
          }, 100);
          
        } catch (contentError) {
          console.error('[Better Rune Recycler] Error creating modal content:', contentError);
        }
      }, 50);
    } catch (error) {
      console.error('[Better Rune Recycler] Error in openRuneRecyclerModal:', error);
    }
  }

  /**
   * Rune icon with the owned count next to it
   */
  function createRuneCount(rune, count) {
    const group = createEl('div', 'brr-group brr-help');
    group.title = rune.displayName;
    const img = createEl('img', 'brr-rune-icon');
    img.src = rune.icon;
    img.alt = rune.displayName;
    const countEl = createEl('span', 'rune-count-display brr-muted', `(${count || 0})`);
    countEl.dataset.runeKey = rune.key;
    group.append(img, countEl);
    return group;
  }

  function createNumberInput({ id, className, min, max, value }) {
    const input = createEl('input', `ba-num focus-style-visible pixel-font-14 ${className}`);
    input.type = 'number';
    input.id = id;
    input.min = String(min);
    input.max = String(max);
    input.value = String(value);
    return input;
  }

  function createCheckbox(id, checked, title) {
    const checkbox = createEl('input', 'ba-check focus-style-visible');
    checkbox.type = 'checkbox';
    checkbox.id = id;
    checkbox.checked = checked;
    checkbox.title = title;
    return checkbox;
  }

  /**
   * Get configuration column content
   */
  function getConfigContent() {
    const PS = window.BAPanelStyle;
    const runeCounts = getAllRuneCounts();
    const container = createEl('div');
    container.appendChild(createEl('div', 'brr-muted brr-center', t('mods.betterRuneRecycler.infoText')));
    
    // One card per rune
    const runeGrid = createEl('div', 'brr-rune-grid');
    runeGrid.id = 'config-rune-grid';
    const addCard = (rune, control) => {
      const card = createEl('div', 'brr-row brr-card frame-1 surface-regular');
      card.append(createRuneCount(rune, runeCounts[rune.key]), control);
      runeGrid.appendChild(card);
    };
    
    RECYCLABLE_RUNE_TYPES.forEach(rune => {
      const input = createNumberInput({
        id: `config-${rune.key}`,
        className: 'brr-rune-input',
        min: 0,
        max: 3,
        value: recyclingConfig[rune.key] ?? 0
      });
      input.dataset.runeKey = rune.key;
      input.setAttribute('aria-label', rune.displayName);
      addCard(rune, input);
    });
    
    // Blank Rune: checkbox (use when available) instead of an amount
    const blankRune = RUNE_TYPES.find(r => r.key === 'runeBlank');
    if (blankRune) {
      const helpText = t('mods.betterRuneRecycler.useBlankRuneHelp');
      const right = createEl('div', 'brr-group');
      const help = createEl('span', 'brr-help brr-muted', '(?)');
      help.title = helpText;
      right.append(createCheckbox('config-useBlankRune', !!recyclingConfig.useBlankRune, helpText), help);
      addCard(blankRune, right);
    }
    
    const runeScroll = PS.scrollArea(runeGrid);
    runeScroll.classList.add('brr-fill');
    container.append(runeScroll, PS.separator());
    
    // Cycles input + Max checkbox
    const initialMax = getMaxCycles();
    const initialCycles = Math.min(recyclingConfig.cycles ?? 1, initialMax);
    recyclingConfig.cycles = initialCycles;
    const cyclesInput = createNumberInput({
      id: 'config-cycles',
      className: 'brr-cycles-input',
      min: 1,
      max: initialMax,
      value: initialCycles
    });
    cyclesInput.disabled = !!recyclingConfig.useMaxCycles;
    
    const cyclesLabel = createEl('label', '', t('mods.betterRuneRecycler.numberOfCycles'));
    cyclesLabel.htmlFor = 'config-cycles';
    const maxLabel = createEl('label', '', t('mods.betterRuneRecycler.maxCheckboxLabel'));
    maxLabel.htmlFor = 'config-useMaxCycles';
    
    const cyclesRight = createEl('div', 'brr-group');
    cyclesRight.append(
      cyclesInput,
      createCheckbox('config-useMaxCycles', !!recyclingConfig.useMaxCycles, t('mods.betterRuneRecycler.maxCheckboxTitle')),
      maxLabel
    );
    const cyclesRow = createEl('div', 'brr-row');
    cyclesRow.append(cyclesLabel, cyclesRight);
    container.append(cyclesRow, PS.separator());
    
    // Status message (above button) - always visible
    const statusMsg = createEl('div', 'brr-status', t('mods.betterRuneRecycler.noRunesSelected'));
    statusMsg.id = 'status-message';
    statusMsg.dataset.type = 'idle';
    container.appendChild(statusMsg);
    
    // Start button
    const startBtn = createEl('button', `brr-start ${PS.classes.buttonPrimary}`, t('mods.betterRuneRecycler.startRecycling'));
    startBtn.type = 'button';
    startBtn.id = 'start-stop-btn';
    container.appendChild(startBtn);
    
    return container;
  }

  /**
   * Get statistics column content (col2)
   */
  function getStatsContent() {
    const PS = window.BAPanelStyle;
    const container = createEl('div');
    
    const addSection = (titleText, listId) => {
      const section = createEl('div', 'brr-section brr-fill');
      const { header, title } = PS.titledSeparator();
      title.textContent = titleText;
      const list = createEl('div', 'brr-stats-list');
      list.id = listId;
      const scroll = PS.scrollArea(list);
      scroll.classList.add('brr-fill');
      section.append(header, scroll);
      container.appendChild(section);
    };
    addSection(t('mods.betterRuneRecycler.consumed'), 'consumed-stats');
    addSection(t('mods.betterRuneRecycler.created'), 'created-stats');
    container.appendChild(PS.separator());
    
    const addTotal = (icon, labelText, valueId) => {
      const row = createEl('div', 'brr-row');
      const label = createEl('div', 'brr-group');
      label.append(window.BANativeIcon.el(icon, 16), createEl('span', '', labelText));
      const value = createEl('span', 'text-whiteBrightest', '0');
      value.id = valueId;
      row.append(label, value);
      container.appendChild(row);
    };
    addTotal('goldpile', t('mods.betterRuneRecycler.goldSpent'), 'gold-spent-stat');
    addTotal('rune-recycle', t('mods.betterRuneRecycler.cycles'), 'cycles-completed-stat');
    
    return container;
  }

  /**
   * Inject "Created by btlucas" into the modal footer (same pattern as Better Forge's dust display).
   */
  function injectCreatedByIntoModalFooter() {
    try {
      const buttonContainer = document.querySelector('div[role="dialog"][data-state="open"] .flex.justify-end.gap-2');
      if (!buttonContainer) return;
      if (!buttonContainer.closest('div[role="dialog"]')?.querySelector('#start-stop-btn')) return;
      const createdBy = document.createElement('div');
      createdBy.className = 'pixel-font-14 mr-auto';
      createdBy.style.cssText = 'align-self: center; color: #A9B0BC;';
      const createdByText = document.createTextNode(t('mods.betterRuneRecycler.createdBy').trim() + ' ');
      const btlucasLink = document.createElement('a');
      btlucasLink.href = 'https://bestiaryarena.com/profile/btlucas';
      btlucasLink.target = '_blank';
      btlucasLink.rel = 'noopener noreferrer';
      btlucasLink.textContent = 'btlucas';
      btlucasLink.style.cssText = 'color: #61AFEF; text-decoration: none;';
      btlucasLink.addEventListener('mouseenter', () => { btlucasLink.style.textDecoration = 'underline'; });
      btlucasLink.addEventListener('mouseleave', () => { btlucasLink.style.textDecoration = 'none'; });
      createdBy.appendChild(createdByText);
      createdBy.appendChild(btlucasLink);
      buttonContainer.insertBefore(createdBy, buttonContainer.firstChild);
    } catch (error) {
      console.warn('[Better Rune Recycler] Error injecting created-by footer:', error);
    }
  }

  /**
   * Setup event listeners for modal interactions
   */
  function setupModalEventListeners() {
    // Wait a bit for DOM to be ready
    setTimeout(() => {
      // Input validation for rune configuration
      const runeInputs = document.querySelectorAll('input[id^="config-rune"]');
      runeInputs.forEach(input => {
        input.addEventListener('input', () => {
          // Ensure value is between 0 and 3
          const value = parseInt(input.value) || 0;
          input.value = Math.max(0, Math.min(3, value));
          
          // Update config
          const runeKey = input.dataset.runeKey;
          if (runeKey) {
            recyclingConfig[runeKey] = parseInt(input.value) || 0;
          }
          
          // Validate total is 3
          validateRuneSelection();
        });
      });

      // Cycles input validation (max is dynamic from getMaxCycles())
      const cyclesInput = document.getElementById('config-cycles');
      if (cyclesInput) {
        cyclesInput.addEventListener('input', () => {
          const maxC = getMaxCycles();
          cyclesInput.max = String(maxC);
          const value = parseInt(cyclesInput.value) || 1;
          cyclesInput.value = Math.max(1, Math.min(maxC, value));
          recyclingConfig.cycles = parseInt(cyclesInput.value) || 1;
          validateRuneSelection();
        });
      }

      // Start/Stop button
      const startStopBtn = document.getElementById('start-stop-btn');
      if (startStopBtn) {
        startStopBtn.addEventListener('click', () => {
          if (recycleInProgress) {
            stopRecycling();
          } else {
            startRecycling();
          }
        });
      }

      // Use Blank Rune checkbox
      const useBlankRuneCheckbox = document.getElementById('config-useBlankRune');
      if (useBlankRuneCheckbox) {
        useBlankRuneCheckbox.addEventListener('change', () => {
          recyclingConfig.useBlankRune = useBlankRuneCheckbox.checked;
          validateRuneSelection();
        });
      }

      // Max cycles checkbox: disable cycles input when checked
      const maxCheckbox = document.getElementById('config-useMaxCycles');
      const cyclesInputForMax = document.getElementById('config-cycles');
      if (maxCheckbox && cyclesInputForMax) {
        maxCheckbox.addEventListener('change', () => {
          recyclingConfig.useMaxCycles = maxCheckbox.checked;
          cyclesInputForMax.disabled = maxCheckbox.checked;
          validateRuneSelection();
        });
      }

      // Sync status message to current selection (e.g. after reopening modal)
      validateRuneSelection();
    }, 100);
  }

  /**
   * Update the cycles input max from getMaxCycles() and clamp value to [1, max].
   * No-op when useMaxCycles is checked (input is disabled).
   */
  function updateCyclesInputLimit() {
    if (recyclingConfig.useMaxCycles) return;
    const cyclesInput = document.getElementById('config-cycles');
    if (!cyclesInput) return;
    const maxC = getMaxCycles();
    cyclesInput.max = String(maxC);
    const current = parseInt(cyclesInput.value, 10) || 1;
    const clamped = Math.max(1, Math.min(maxC, current));
    if (clamped !== current) {
      cyclesInput.value = String(clamped);
      recyclingConfig.cycles = clamped;
    }
  }

  /**
   * Validate that exactly 3 runes are selected
   */
  function validateRuneSelection() {
    const total = getSacrificeCountPerCycle(recyclingConfig);
    
    // Update cycles input max from inventory (limited by lowest rune count)
    updateCyclesInputLimit();

    if (total === 0) {
      updateStatusMessage(t('mods.betterRuneRecycler.noRunesSelected'), 'idle');
    } else if (total !== 3) {
      updateStatusMessage(t('mods.betterRuneRecycler.mustSelectThree').replace('{total}', String(total)), 'warning');
    } else if (recyclingConfig.useMaxCycles) {
      updateStatusMessage(t('mods.betterRuneRecycler.readyMax'));
    } else {
      const cycles = recyclingConfig.cycles;
      const goldCost = cycles * 5000;
      updateStatusMessage(t('mods.betterRuneRecycler.readyCycles')
        .replace('{cycles}', String(cycles))
        .replace('{runes}', String(cycles * 3))
        .replace('{gold}', window.BestiaryModAPI.i18n.formatNumber(goldCost)));
    }
  }

  /**
   * Update the status message. type: idle | info | success | warning | error (colours in ensureModalStyles)
   */
  function updateStatusMessage(message, type = 'info') {
    const statusMsg = document.getElementById('status-message');
    if (!statusMsg) return;
    statusMsg.dataset.type = type;
    statusMsg.textContent = message;
  }

  /**
   * Update the start/stop button state
   */
  function updateStartStopButton(isRunning) {
    const btn = document.getElementById('start-stop-btn');
    if (!btn) return;
    const { buttonPrimary, buttonDanger } = window.BAPanelStyle.classes;
    btn.className = `brr-start ${isRunning ? buttonDanger : buttonPrimary}`;
    btn.textContent = t(isRunning ? 'mods.betterRuneRecycler.stopRecycling' : 'mods.betterRuneRecycler.startRecycling');
  }

  /**
   * Update the inventory display in the modal
   */
  function updateInventoryDisplay() {
    if (!isRuneRecyclerModalOpen()) return;
    const runeCounts = getAllRuneCounts();

    // Update rune counts in config section (including Blank Rune row)
    RUNE_TYPES.forEach(rune => {
      const countDisplay = document.querySelector(`.rune-count-display[data-rune-key="${rune.key}"]`);
      if (countDisplay) {
        countDisplay.textContent = `(${runeCounts[rune.key] || 0})`;
      }
    });

    // Cycles max may have changed (e.g. after recycling)
    updateCyclesInputLimit();
  }

  /**
   * Fill one statistics list (Consumed / Created) with [runeKey, count] rows
   */
  function renderRuneStats(listId, entries, sign, colorClass) {
    const list = document.getElementById(listId);
    if (!list) return;
    const rows = entries.filter(([, count]) => count > 0).map(([runeKey, count]) => {
      const rune = inventoryDB.getRuneType(runeKey);
      const row = createEl('div', 'brr-row');
      const label = createEl('div', 'brr-group');
      const img = createEl('img', 'brr-mini-icon');
      img.src = inventoryDB.miniIcons[rune?.key] || inventoryDB.miniIcons.runeBlank;
      img.alt = '';
      img.addEventListener('error', () => { img.style.display = 'none'; });
      const name = createEl('span', 'ba-clip', rune ? rune.displayName.replace(' Rune', '') : runeKey.replace('rune', ''));
      name.title = rune?.displayName || runeKey;
      label.append(img, name);
      row.append(label, createEl('span', colorClass, `${sign}${count}`));
      return row;
    });
    if (!rows.length) rows.push(createEl('div', 'brr-muted brr-center', t('mods.betterRuneRecycler.noDataYet')));
    list.replaceChildren(...rows);
  }

  /**
   * Update the statistics display
   */
  function updateStatsDisplay() {
    if (!isRuneRecyclerModalOpen()) return;
    renderRuneStats('consumed-stats', Object.entries(recyclingStats.runesConsumed), '-', 'brr-consumed');
    renderRuneStats('created-stats', Object.entries(recyclingStats.runesCreated).sort((a, b) => b[1] - a[1]), '+', 'brr-created');

    // Update gold spent
    const goldSpentStat = document.getElementById('gold-spent-stat');
    if (goldSpentStat) {
      goldSpentStat.textContent = window.BestiaryModAPI.i18n.formatNumber(recyclingStats.goldSpent);
    }

    // Update cycles completed (show count only)
    const cyclesCompletedStat = document.getElementById('cycles-completed-stat');
    if (cyclesCompletedStat) {
      cyclesCompletedStat.textContent = window.BestiaryModAPI.i18n.formatNumber(recyclingStats.cyclesCompleted);
    }
  }

  // =====================================================
  // Initialization
  // =====================================================

  /**
   * Initialize the Better Rune Recycler mod
   */
  function init() {
    // Observe inventory and add button
    observeInventory();
  }

  /**
   * Cleanup function
   */
  function cleanup() {
    // Closing runs onClose, which also stops a running recycle
    activeRuneRecyclerModal?.close();
    clearRuneRecyclerModalLayoutCleanup();
    activeRuneRecyclerModal = null;

    // Clear intervals
    if (buttonCheckInterval) {
      clearInterval(buttonCheckInterval);
      buttonCheckInterval = null;
    }
    
    // Disconnect observer
    if (inventoryObserver) {
      inventoryObserver.disconnect();
      inventoryObserver = null;
    }
    
    // Remove button
    const button = document.querySelector('.better-rune-recycler-inventory-button');
    if (button) button.remove();
    
    document.getElementById(STYLE_ID)?.remove();
    
    console.log('[Better Rune Recycler] Cleanup complete');
  }

  // Start the mod
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Export for debugging
  window.BetterRuneRecycler = {
    version: '1.0.0',
    getAllRuneCounts,
    logInventoryState,
    openRuneRecyclerModal,
    cleanup,
  };

  // Expose cleanup to the mod loader (previously only on window.BetterRuneRecycler,
  // so disable/reload never tore down the button-poll interval + inventory observer).
  if (typeof context !== 'undefined') {
    context.exports = { cleanup, openRuneRecyclerModal };
  }

})();

