// =======================
// Autoscroller.js - Bestiary Arena Auto Scroll Mod
// =======================
(function() {
  
// =======================
// MODULE 1: Configuration & Constants
// =======================
  const t = (key) => {
    const modApi = (typeof api !== 'undefined' && api) ? api : (typeof context !== 'undefined' && context && context.api) ? context.api : window.BestiaryModAPI;
    return (modApi && modApi.i18n && typeof modApi.i18n.t === 'function') ? modApi.i18n.t(key) : key;
  };

  // Game-style inventory count ("4,6K", "11K"); shared helper lives in client.js, fallback covers older loaders
  const formatItemCount = (count) => {
    const modApi = (typeof api !== 'undefined' && api) ? api : (typeof context !== 'undefined' && context && context.api) ? context.api : window.BestiaryModAPI;
    if (modApi && modApi.util && typeof modApi.util.formatItemCount === 'function') return modApi.util.formatItemCount(count);
    if (count >= 10000) return `${Math.floor(count / 1000)}K`;
    if (count >= 1000) return `${(Math.round(count / 100) / 10).toFixed(1).replace('.', ',')}K`;
    return String(count);
  };

  const defaultConfig = { enabled: true };
  const config = Object.assign({}, defaultConfig, context?.config);
  
  const PERFORMANCE = {
    DOM_CACHE_TIMEOUT: 1000,
    INVENTORY_CACHE_TIMEOUT: 200,
    API_THROTTLE_MIN: 100,
    API_THROTTLE_MAX: 2000,
    RATE_LIMIT_RETRY_DELAY: 2000,
    RATE_LIMIT_MAX_RETRIES: 5,
    RATE_LIMIT_EXPONENTIAL_BACKOFF: true,
    RATE_LIMIT_BASE_DELAY: 1000,
    RATE_LIMIT_MAX_DELAY: 30000,
    ANIMATION_INTERVAL: 400,
    SELL_RETRY_DELAY: 5000,
    SELL_MAX_RETRIES: 3
  };

  // Error handling configuration
  const ERROR_HANDLING = {
    MAX_CONSECUTIVE_ERRORS: 5,
    ERROR_RECOVERY_DELAY: 5000,
    CIRCUIT_BREAKER_THRESHOLD: 10,
    CIRCUIT_BREAKER_TIMEOUT: 60000, // 1 minute
    NETWORK_ERROR_RETRY_DELAY: 2000,
    NETWORK_ERROR_MAX_RETRIES: 3
  };
  
  // Import official inventory data from centralized database
  const inventoryDB = (typeof window !== 'undefined' && window.inventoryDatabase) || {};
  const SCROLL_KEYS = inventoryDB.variants?.['Summon Scrolls'] || 
    ['summonScroll1', 'summonScroll2', 'summonScroll3', 'summonScroll4', 'summonScroll5'];
  
  const SCROLL_CONFIG = {
    SUMMON_SCROLL_API_URL: 'https://bestiaryarena.com/api/trpc/inventory.summonScroll?batch=1',
    GREEN_BACKGROUND_URL: window.BAAssets.url('background-green'),
    SCROLL_RARITIES: {
      GREY: 1,
      GREEN: 2,
      BLUE: 3,
      PURPLE: 4,
      YELLOW: 5
    },
    // Custom UI colors optimized for Autoscroller interface readability
    // Official game rarity colors: inventoryDB.rarityColors = {'1': '#9d9d9d', '2': '#1eff00', '3': '#0070dd', '4': '#a335ee', '5': '#ff8000'}
    TIER_COLORS: ['#888888', '#4ade80', '#60a5fa', '#a78bfa', '#fbbf24'],
    TIER_NAMES: ['grey', 'green', 'blue', 'purple', 'yellow'],
    DEFAULT_TIER_TARGETS: [0, 5, 4, 3, 2],
    // Tier thresholds based on total stats (HP + AD + AP + Armor + MR)
    TIER_THRESHOLDS: {
      TIER_5: 80,  // Yellow/Exceptional
      TIER_4: 70,  // Purple/Superior
      TIER_3: 60,  // Blue/Rare
      TIER_2: 50   // Green/Uncommon (below 50 = Grey/Common = Tier 1)
    }
  };

  // Style constants and theme management
  const THEME = {
    colors: {
      primary: 'rgb(230, 215, 176)',
      white: 'rgb(255, 255, 255)',
      background: '#2a2a2a',
      border: '#444',
      error: '#ff6b6b',
      warning: '#ff9800'
    },
    fonts: {
      small: '12px',
      medium: '12px',
      large: '12px'
    },
    spacing: {
      inputPadding: '2px 4px',
      borderRadius: '0',
      gap: '8px',
      marginBottom: '5px'
    }
  };

  // Style utility functions
  const StyleUtils = {
    applyThemeColor: (element, colorKey) => {
      element.style.color = THEME.colors[colorKey];
    },
    
    applyInputStyles: (element) => {
      element.className = 'ba-num focus-style-visible text-whiteRegular';
    },
    
    applyLabelStyles: (element, fontSize = 'large') => {
      element.style.color = THEME.colors.primary;
      element.style.fontSize = THEME.fonts[fontSize];
    },
    
    applySectionStyles: (element) => {
      element.style.fontSize = THEME.fonts.large;
      element.style.marginBottom = THEME.spacing.marginBottom;
    }
  };

  // DOM utility functions for consistent element creation
  const DOMUtils = {
    createElement: (tag, className = '', styles = {}) => {
      const element = document.createElement(tag);
      if (className) element.className = className;
      Object.assign(element.style, styles);
      return element;
    },

    createFlexColumn: (className = '', styles = {}) => {
      return DOMUtils.createElement('div', className, {
        display: 'flex',
        flexDirection: 'column',
        ...styles
      });
    },

    createFlexRow: (className = '', styles = {}) => {
      return DOMUtils.createElement('div', className, {
        display: 'flex',
        flexDirection: 'row',
        ...styles
      });
    },

    createModalColumn: (width, className = '', styles = {}) => {
      return DOMUtils.createElement('div', className, {
        width: width,
        minWidth: width,
        maxWidth: width,
        height: '100%',
        flex: `0 0 ${width}`,
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        ...styles
      });
    },

    createInput: (type = 'text', styles = {}) => {
      const input = DOMUtils.createElement('input', '', {
        fontSize: THEME.fonts.medium,
        ...styles
      });
      input.type = type;
      StyleUtils.applyInputStyles(input);
      return input;
    },

    createCheckbox: (styles = {}) => {
      const checkbox = DOMUtils.createElement('input', 'ba-check focus-style-visible', styles);
      checkbox.type = 'checkbox';
      return checkbox;
    },

    applyModalColumnStyles: (element, width) => {
      const styles = {
        width: width,
        minWidth: width,
        maxWidth: width,
        height: '100%',
        flex: `0 0 ${width}`,
        display: 'flex',
        flexDirection: 'column',
        gap: '8px'
      };
      Object.assign(element.style, styles);
    }
  };
  
  // Pre-computed strings for better performance
  const STRING_CACHE = {
    tierNames: SCROLL_CONFIG.TIER_NAMES,
    tierColors: SCROLL_CONFIG.TIER_COLORS,
    scrollKeys: SCROLL_KEYS, // From inventory database
    commonMessages: {
      noScrolls: 'No scrolls available',
      selectCreatures: 'Select creatures first',
      setTarget: 'Set target > 0',
      setTierTargets: 'Set tier targets',
      selectRule: 'Select stopping rule',
      ready: 'Ready to autoscroll',
      starting: 'Starting autoscroll...',
      autoscrolling: 'Autoscrolling...',
      rateLimited: 'Rate-limited',
      error: 'Error - Circuit Open'
    }
  };
  
  const SUMMON_SCROLL_API_URL = SCROLL_CONFIG.SUMMON_SCROLL_API_URL;
  
  // Lazy-loaded creature list to reduce initial memory footprint
  let ALL_CREATURES_CACHE = null;
  let MONSTER_NAME_CACHE = new Map(); // Cache monster name lookups
  let MONSTER_ID_CACHE = new Map(); // Cache monster ID lookups
  
  function isExcludedFromAutoscrollPicker(creatureName) {
    const db = window.creatureDatabase;
    if (typeof db?.isEventCreatureName === 'function' && db.isEventCreatureName(creatureName)) {
      return true;
    }
    if (typeof db?.isNonScrollCreatureName === 'function' && db.isNonScrollCreatureName(creatureName)) {
      return true;
    }
    if (typeof db?.isGazerCreatureName === 'function') {
      return db.isGazerCreatureName(creatureName);
    }
    const lower = String(creatureName ?? '').toLowerCase();
    return lower.includes('gazer') || lower === 'gummy raider';
  }

  function getAllCreatures() {
    if (!ALL_CREATURES_CACHE) {
      const db = window.creatureDatabase;
      if (typeof db?.getAutoscrollAutosellerCreaturePickerNames === 'function') {
        ALL_CREATURES_CACHE = db.getAutoscrollAutosellerCreaturePickerNames().filter((name) => !isExcludedFromAutoscrollPicker(name));
      } else if (typeof db?.getCreaturePickerNames === 'function') {
        ALL_CREATURES_CACHE = db.getCreaturePickerNames().filter((name) => !isExcludedFromAutoscrollPicker(name));
      } else if (typeof db?.getCyclopediaCreatureNames === 'function') {
        ALL_CREATURES_CACHE = db.getCyclopediaCreatureNames().filter((name) => !isExcludedFromAutoscrollPicker(name));
      } else {
        ALL_CREATURES_CACHE = (db?.ALL_CREATURES || []).filter((name) => !isExcludedFromAutoscrollPicker(name));
      }

    }
    return ALL_CREATURES_CACHE;
  }

  function getOwnedMonsterDisplayName(monster) {
    const db = window.creatureDatabase;
    if (typeof db?.getDisplayNameForOwnedMonster === 'function') {
      return db.getDisplayNameForOwnedMonster(monster);
    }
    return getMonsterNameFromGameId(monster?.gameId);
  }

  function isMonsterSelectedForAutoscroll(monster) {
    if (!monster || !selectedCreatures.length) return false;
    const db = window.creatureDatabase;
    if (typeof db?.monsterMatchesCreatureDisplay === 'function') {
      return selectedCreatures.some((name) => db.monsterMatchesCreatureDisplay(name, monster));
    }
    const monsterName = getMonsterNameFromGameId(monster.gameId);
    return monsterName && selectedCreatures.includes(monsterName);
  }

  function filterOwnedForDisplayCreature(creatureName, monsters) {
    const db = window.creatureDatabase;
    if (typeof db?.filterMonstersForCreatureDisplay === 'function') {
      return db.filterMonstersForCreatureDisplay(creatureName, monsters);
    }
    const monsterId = getMonsterIdFromName(creatureName);
    if (!monsterId) return [];
    return (monsters || []).filter((m) => m && m.gameId === monsterId);
  }
  
  // Memory management for monster caches
  function clearMonsterCaches() {
    MONSTER_NAME_CACHE.clear();
    MONSTER_ID_CACHE.clear();
  }
  
  // Limit cache sizes to prevent memory leaks
  function limitCacheSize(cache, maxSize = 100) {
    if (cache.size > maxSize) {
      const entries = Array.from(cache.entries());
      const toDelete = entries.slice(0, cache.size - maxSize);
      toDelete.forEach(([key]) => cache.delete(key));
    }
  }

// =======================
// MODULE 2: State Management
// =======================
  // Core state variables
  let autoscrollStats = {
    totalScrolls: 0,
    successfulSummons: 0,
    targetCreatures: new Set(),
    foundCreatures: new Map(),
    soldMonsters: 0,
    soldGold: 0,
    shinyCount: 0,
    foundShinies: []
  };
  
  // Helper function to get proper pluralization for shiny creatures
  function getShinyCreatureText(count) {
    return count === 1 ? t('mods.autoscroller.shinyCreatureOne') : t('mods.autoscroller.shinyCreatureMany').replace('{count}', count);
  }
  
  // Why the last run ended (renderStatus options), so a late update keeps the reason on screen
  let stopStatus = {};
  
  // UI state
  let selectedScrollTier = 1;
  let selectedCreatures = [];
  let autoscrolling = false;
  let activeRun = null; // promise of the running startAutoscroll(); a new run waits for it, so two never overlap
  const runWaiters = new Set();
  
  /** Wait inside a run; ends at once when autoscrolling stops. */
  function waitWhileRunning(ms) {
    return new Promise((resolve) => {
      if (!autoscrolling) {
        resolve();
        return;
      }
      const done = () => {
        clearTimeout(timer);
        runWaiters.delete(done);
        resolve();
      };
      const timer = setTimeout(done, ms);
      runWaiters.add(done);
    });
  }
  
  // Player state cache (updated reactively via subscription)
  let cachedPlayerState = null;
  let playerStateSubscription = null;
  
  // Configuration state
  let stopConditions = {
    useTotalCreatures: true,
    totalCreaturesTarget: 15,
    useTierSystem: false,
    tierTargets: [...SCROLL_CONFIG.DEFAULT_TIER_TARGETS]
  };
  
  // Autosell state
  let autosellNonSelected = false;
  let autosellGenesMin = 5;
  let autosellGenesMax = 79;
  let autosqueezeGenesMin = 80;
  let autosqueezeGenesMax = 100;
  
  // Scroll limit state
  let scrollLimit = 0; // 0 = unlimited, 1-999 = limit
  
  // Rate limiting state
  // Rate-limited sells/squeezes waiting for a retry: monsterId -> { action: 'sell' | 'squeeze', attempts, retryAt }
  const pendingOps = new Map();
  let lastApiCall = 0;
  let userDefinedSpeed = 400;
  let rateLimitedInterval = null;
  
  // Error handling state
  let errorState = {
    consecutiveErrors: 0,
    lastErrorTime: 0,
    circuitBreakerOpen: false,
    circuitBreakerOpenTime: 0,
    totalErrors: 0,
    errorTypes: new Map()
  };
  
  // API request queue management with batching
  let apiRequestQueue = {
    pending: [],
    processing: false,
    lastRequestTime: 0,
    batchSize: 3, // Process up to 3 requests in a batch
    maxQueueSize: 20,
    batchTimeout: 100, // Wait up to 100ms to collect requests for batching
    lastBatchTime: 0,
    
    // Add request to queue with batching logic
    addRequest(request) {
      if (this.pending.length >= this.maxQueueSize) {
        console.warn('[Autoscroller] API queue full, dropping oldest request');
        this.pending.shift(); // Remove oldest request
      }
      this.pending.push(request);
      
      // Start processing if not already processing
      if (!this.processing) {
        this.processQueue();
      }
    },
    
    // Process queue with batching
    async processQueue() {
      if (this.processing || this.pending.length === 0) {
        return;
      }
      
      this.processing = true;
      
      while (this.pending.length > 0 && autoscrolling) {
        // Check if we should batch requests
        const shouldBatch = this.pending.length >= this.batchSize && 
                           (Date.now() - this.lastBatchTime) < this.batchTimeout;
        
        if (shouldBatch) {
          // Process batch of requests
          const batch = this.pending.splice(0, this.batchSize);
          await this.processBatch(batch);
        } else {
          // Process single request
          const request = this.pending.shift();
          await this.processSingleRequest(request);
        }
      }
      
      this.processing = false;
    },
    
    // Process a batch of requests
    async processBatch(batch) {
      try {
        // Ensure minimum delay between batches
        const now = Date.now();
        const timeSinceLastRequest = now - this.lastRequestTime;
        const minDelay = Math.max(userDefinedSpeed, PERFORMANCE.API_THROTTLE_MIN);
        
        if (timeSinceLastRequest < minDelay) {
          await new Promise(resolve => setTimeout(resolve, minDelay - timeSinceLastRequest));
        }
        
        // Process all requests in batch
        const promises = batch.map(request => this.executeRequest(request));
        const results = await Promise.allSettled(promises);
        
        // Handle results
        results.forEach((result, index) => {
          const request = batch[index];
          if (result.status === 'fulfilled') {
            request.resolve(result.value);
          } else {
            request.reject(result.reason);
          }
        });
        
        this.lastRequestTime = Date.now();
        this.lastBatchTime = Date.now();
        
      } catch (error) {
        console.error('[Autoscroller] Batch processing error:', error);
        // Reject all requests in batch
        batch.forEach(request => request.reject(error));
      }
    },
    
    // Process single request
    async processSingleRequest(request) {
      try {
        // Ensure minimum delay between requests
        const now = Date.now();
        const timeSinceLastRequest = now - this.lastRequestTime;
        const minDelay = Math.max(userDefinedSpeed, PERFORMANCE.API_THROTTLE_MIN);
        
        if (timeSinceLastRequest < minDelay) {
          await new Promise(resolve => setTimeout(resolve, minDelay - timeSinceLastRequest));
        }
        
        const result = await this.executeRequest(request);
        request.resolve(result);
        this.lastRequestTime = Date.now();
        
      } catch (error) {
        request.reject(error);
      }
    },
    
    // Execute a single request
    async executeRequest(request) {
      return await request.execute();
    }
  };
  
  // Event handling management
  let eventHandlers = {
    listeners: new Map(),
    delegatedEvents: new Map(),
    
    // UI update optimization
    uiUpdateQueue: new Set(),
    uiUpdateScheduled: false,
    uiUpdateTimeout: null,
    
    // Schedule UI update with batching
    scheduleUIUpdate(updateFunction) {
      this.uiUpdateQueue.add(updateFunction);
      
      if (!this.uiUpdateScheduled) {
        this.uiUpdateScheduled = true;
        this.uiUpdateTimeout = requestAnimationFrame(() => {
          this.processUIUpdates();
        });
      }
    },
    
    // Process all queued UI updates
    processUIUpdates() {
      this.uiUpdateScheduled = false;
      
      for (const updateFunction of this.uiUpdateQueue) {
        try {
          updateFunction();
        } catch (error) {
          console.warn('[Autoscroller] UI update error:', error);
        }
      }
      
      this.uiUpdateQueue.clear();
    },
    
    // Cancel pending UI updates
    cancelUIUpdates() {
      if (this.uiUpdateTimeout) {
        cancelAnimationFrame(this.uiUpdateTimeout);
        this.uiUpdateTimeout = null;
      }
      this.uiUpdateScheduled = false;
      this.uiUpdateQueue.clear();
    },
    
    // Add event listener with cleanup tracking
    add(element, event, handler, options = {}) {
      const key = `${event}_${element.id || element.className || 'unknown'}`;
      if (!this.listeners.has(key)) {
        this.listeners.set(key, []);
      }
      this.listeners.get(key).push({ element, event, handler, options });
      element.addEventListener(event, handler, options);
    },
    
    // Remove specific event listener
    remove(element, event, handler) {
      const key = `${event}_${element.id || element.className || 'unknown'}`;
      const listeners = this.listeners.get(key);
      if (listeners) {
        const index = listeners.findIndex(l => l.element === element && l.handler === handler);
        if (index !== -1) {
          element.removeEventListener(event, handler);
          listeners.splice(index, 1);
        }
      }
    },
    
    // Add delegated event listener
    addDelegated(container, selector, event, handler) {
      const key = `${event}_${selector}`;
      if (!this.delegatedEvents.has(key)) {
        this.delegatedEvents.set(key, []);
      }
      this.delegatedEvents.get(key).push({ container, selector, event, handler });
      
      container.addEventListener(event, (e) => {
        const target = e.target.closest(selector);
        if (target && container.contains(target)) {
          handler.call(target, e, target);
        }
      });
    },
    
    // Clean up all event listeners
    cleanup() {
      // Clean up regular listeners
      for (const [key, listeners] of this.listeners) {
        for (const { element, event, handler } of listeners) {
          try {
            element.removeEventListener(event, handler);
          } catch (error) {
            console.warn('[Autoscroller] Error removing event listener:', error);
          }
        }
      }
      this.listeners.clear();
      
      // Clean up delegated events
      this.delegatedEvents.clear();
    }
  };

// =======================
// MODULE 3: DOM Cache Management
// =======================
  const DOMCache = {
    cache: new Map(),
    persistentCache: new Map(), // For elements that rarely change
    cacheTimeout: PERFORMANCE.DOM_CACHE_TIMEOUT,
    inventoryCacheTimeout: 500, // Shorter timeout for inventory elements
    maxCacheSize: 100, // Maximum number of cached items
    maxPersistentCacheSize: 50, // Maximum number of persistent cached items

    get: function(selector, context = document) {
      const key = `${selector}_${context === document ? 'doc' : context.id || 'ctx'}`;
      const cached = this.cache.get(key);
      
      if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
        return cached.element;
      }
      
      const element = context.querySelector(selector);
      this.addToCache(key, element);
      return element;
    },

    getPersistent: function(selector, context = document) {
      const key = `${selector}_${context === document ? 'doc' : context.id || 'ctx'}`;
      const cached = this.persistentCache.get(key);
      
      if (cached && cached.element && document.contains(cached.element)) {
        return cached.element;
      }
      
      const element = context.querySelector(selector);
      if (element) {
        this.addToPersistentCache(key, element);
      }
      return element;
    },

    getAll: function(selector, context = document) {
      const key = `all_${selector}_${context === document ? 'doc' : context.id || 'ctx'}`;
      const cached = this.cache.get(key);
      
      if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
        return cached.elements;
      }
      
      const elements = context.querySelectorAll(selector);
      this.addToCache(key, elements);
      return elements;
    },

    clear: function() {
      this.cache.clear();
      this.persistentCache.clear();
    },

    clearSelector: function(selector) {
      for (const key of this.cache.keys()) {
        if (key.includes(selector)) {
          this.cache.delete(key);
        }
      }
      for (const key of this.persistentCache.keys()) {
        if (key.includes(selector)) {
          this.persistentCache.delete(key);
        }
      }
    },

    // New method for inventory-specific caching
    getInventoryElement: function(selector) {
      const key = `inventory_${selector}`;
      const cached = this.cache.get(key);
      
      if (cached && Date.now() - cached.timestamp < this.inventoryCacheTimeout) {
        return cached.element;
      }
      
      const element = document.querySelector(selector);
      this.addToCache(key, element);
      return element;
    },

    // Clear inventory cache when inventory changes
    clearInventoryCache: function() {
      for (const key of this.cache.keys()) {
        if (key.startsWith('inventory_')) {
          this.cache.delete(key);
        }
      }
    },

    // Manage cache size to prevent memory leaks
    manageCacheSize: function() {
      // Manage regular cache
      if (this.cache.size > this.maxCacheSize) {
        const entries = Array.from(this.cache.entries());
        entries.sort((a, b) => a[1].timestamp - b[1].timestamp);
        const toRemove = entries.slice(0, this.cache.size - this.maxCacheSize);
        toRemove.forEach(([key]) => this.cache.delete(key));
      }

      // Manage persistent cache
      if (this.persistentCache.size > this.maxPersistentCacheSize) {
        const entries = Array.from(this.persistentCache.entries());
        entries.sort((a, b) => a[1].timestamp - b[1].timestamp);
        const toRemove = entries.slice(0, this.persistentCache.size - this.maxPersistentCacheSize);
        toRemove.forEach(([key]) => this.persistentCache.delete(key));
      }
    },

    // Add cache entry with size management
    addToCache: function(key, element, timestamp = Date.now()) {
      this.cache.set(key, { element, timestamp });
      this.manageCacheSize();
    },

    addToPersistentCache: function(key, element, timestamp = Date.now()) {
      this.persistentCache.set(key, { element, timestamp });
      this.manageCacheSize();
    }
  };

// =======================
// MODULE 4: Error Handling & Circuit Breaker
// =======================
  function handleError(error, context = 'unknown') {
    // Don't count "Autoscroll stopped by user" as an error
    if (error.message && error.message.includes('Autoscroll stopped by user')) {
      return { shouldStop: false, reason: null };
    }
    
    const now = Date.now();
    errorState.totalErrors++;
    errorState.lastErrorTime = now;
    errorState.consecutiveErrors++;
    
    // Track error types
    const errorType = error.name || 'Unknown';
    errorState.errorTypes.set(errorType, (errorState.errorTypes.get(errorType) || 0) + 1);
    
    console.error(`[Autoscroller] Error in ${context}:`, error);
    
    // Check circuit breaker
    if (errorState.consecutiveErrors >= ERROR_HANDLING.CIRCUIT_BREAKER_THRESHOLD) {
      errorState.circuitBreakerOpen = true;
      errorState.circuitBreakerOpenTime = now;
      console.warn(`[Autoscroller] Circuit breaker opened due to ${errorState.consecutiveErrors} consecutive errors`);
      
      const { autoscrollBtn } = getAutoscrollButtons();
      if (autoscrollBtn) {
        autoscrollBtn.textContent = t('mods.autoscroller.errorCircuitOpen');
        autoscrollBtn.style.color = '#ff6b6b';
      }
      
      return { shouldStop: true, reason: 'circuit_breaker' };
    }
    
    // Check if we should stop autoscroll
    if (errorState.consecutiveErrors >= ERROR_HANDLING.MAX_CONSECUTIVE_ERRORS) {
      console.warn(`[Autoscroller] Stopping autoscroll due to ${errorState.consecutiveErrors} consecutive errors`);
      return { shouldStop: true, reason: 'max_errors' };
    }
    
    return { shouldStop: false, reason: null };
  }
  
  function resetErrorState() {
    errorState.consecutiveErrors = 0;
    errorState.circuitBreakerOpen = false;
    errorState.circuitBreakerOpenTime = 0;
    
    const { autoscrollBtn } = getAutoscrollButtons();
    if (autoscrollBtn) {
      autoscrollBtn.style.color = '';
    }
  }
  
  function isCircuitBreakerOpen() {
    if (!errorState.circuitBreakerOpen) return false;
    
    const now = Date.now();
    if (now - errorState.circuitBreakerOpenTime >= ERROR_HANDLING.CIRCUIT_BREAKER_TIMEOUT) {
      errorState.circuitBreakerOpen = false;
              return false;
    }
    
    return true;
  }
  
  function handleSuccess() {
    errorState.consecutiveErrors = 0;
    if (errorState.circuitBreakerOpen) {
      errorState.circuitBreakerOpen = false;
      // Circuit breaker closed due to successful operation
    }
  }
  
  // API Queue Management with batching
  function addToApiQueue(request) {
    apiRequestQueue.addRequest(request);
  }
  
  // Flag to prevent operations during queue clearing
  let isQueueClearing = false;
  
  function clearApiQueue() {
    isQueueClearing = true;
    apiRequestQueue.pending.forEach(request => {
      request.reject(new Error('Queue cleared'));
    });
    apiRequestQueue.pending = [];
    apiRequestQueue.processing = false;
    apiRequestQueue.lastBatchTime = 0;
    // Reset flag after a short delay to allow cleanup
    setTimeout(() => {
      isQueueClearing = false;
    }, 100);
  }

// =======================
// MODULE 5: API Functions & Request Queue
// =======================
  /**
   * Queue an API request for processing with rate limiting and error handling
   * @param {Function} executeFn - Async function that performs the API call
   * @returns {Promise} Promise that resolves/rejects based on API result
   */
  function queueApiRequest(executeFn) {
    return new Promise((resolve, reject) => {
      const request = {
        execute: executeFn,
        resolve,
        reject
      };
      addToApiQueue(request);
    });
  }

  async function summonScroll(rarity) {
    return queueApiRequest(async () => {
          // Check circuit breaker
          if (isCircuitBreakerOpen()) {
            throw new Error('Circuit breaker is open - too many consecutive errors');
          }
          
          let response;
          let retryCount = 0;
          let wasRateLimited = false;
          
          while (true) {
            if (!autoscrolling) {
              throw new Error('Autoscroll stopped by user');
            }
            
            try {
              response = await fetch(SUMMON_SCROLL_API_URL, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'X-Game-Version': String(globalThis.state?.GAME_VERSION ?? '1')
                },
                body: JSON.stringify({
                  "0": {
                    "json": {
                      "rarity": rarity
                    }
                  }
                })
              });
            } catch (err) {
              const errorResult = handleError(err, 'summonScroll_network');
              if (errorResult.shouldStop) {
                throw new Error(`Network error: ${errorResult.reason}`);
              }
              
              retryCount++;
              if (retryCount > ERROR_HANDLING.NETWORK_ERROR_MAX_RETRIES) {
                throw new Error('Network error after max retries');
              }
              await waitWhileRunning(ERROR_HANDLING.NETWORK_ERROR_RETRY_DELAY);
              continue;
            }
      
              if (response.status !== 429) {
          if (wasRateLimited) {
            const { autoscrollBtn } = getAutoscrollButtons();
            if (autoscrollBtn && autoscrolling) {
              if (rateLimitedInterval) {
                clearInterval(rateLimitedInterval);
                rateLimitedInterval = null;
              }
              autoscrollBtn.textContent = t('mods.autoscroller.autoscrolling');
            }
          }
          break;
        }
        
        // Handle rate limiting
        retryCount++;
        
        if (retryCount > PERFORMANCE.RATE_LIMIT_MAX_RETRIES) {
          const { autoscrollBtn } = getAutoscrollButtons();
          if (autoscrollBtn) {
            let dotCount = 1;
            autoscrollBtn.textContent = t('common.rateLimited') + '.';
            if (rateLimitedInterval) clearInterval(rateLimitedInterval);
            rateLimitedInterval = setInterval(() => {
              dotCount = (dotCount % 3) + 1;
              autoscrollBtn.textContent = t('common.rateLimited') + '.'.repeat(dotCount);
            }, PERFORMANCE.ANIMATION_INTERVAL);
          }
          
          // Instead of throwing, return a rate limit indicator
          return { rateLimited: true, retryCount };
        }
        
        // Calculate wait time with exponential backoff
        let waitTime = PERFORMANCE.RATE_LIMIT_BASE_DELAY;
        if (PERFORMANCE.RATE_LIMIT_EXPONENTIAL_BACKOFF) {
          waitTime = Math.min(
            PERFORMANCE.RATE_LIMIT_BASE_DELAY * Math.pow(2, retryCount - 1),
            PERFORMANCE.RATE_LIMIT_MAX_DELAY
          );
        }
        
        const { autoscrollBtn } = getAutoscrollButtons();
        if (autoscrollBtn) {
          let dotCount = 1;
          autoscrollBtn.textContent = t('common.rateLimited') + '.';
          if (rateLimitedInterval) clearInterval(rateLimitedInterval);
          rateLimitedInterval = setInterval(() => {
            dotCount = (dotCount % 3) + 1;
            autoscrollBtn.textContent = t('common.rateLimited') + '.'.repeat(dotCount);
          }, PERFORMANCE.ANIMATION_INTERVAL);
        }
        
        wasRateLimited = true;
        setActivity('rateLimitedWaiting');
        await waitWhileRunning(waitTime);
        lastApiCall = Date.now();
        setActivity('rolling');
      }
      
      let data;
      try {
        data = await response.json();
      } catch (err) {
        const errorResult = handleError(err, 'summonScroll_json_parse');
        if (errorResult.shouldStop) {
          throw new Error(`JSON parse error: ${errorResult.reason}`);
        }
        throw new Error('API returned non-JSON response');
      }
      
      if (!response.ok) {
        const errorResult = handleError(new Error(`HTTP ${response.status}: ${response.statusText}`), 'summonScroll_http');
        if (errorResult.shouldStop) {
          throw new Error(`HTTP error: ${errorResult.reason}`);
        }
        throw new Error(`API request failed: ${response.status} ${response.statusText} - ${JSON.stringify(data)}`);
      }
      
      // Success - reset error state
      handleSuccess();
      
      return data[0]?.result?.data?.json;
    });
  }
  
  /**
   * Update the local inventory state using inventoryDiff from API response
   */
  function updateLocalInventoryAfterRoll(inventoryDiff) {
    try {
      const player = globalThis.state?.player;
      if (!player) return;
      
      if (!inventoryDiff || Object.keys(inventoryDiff).length === 0) return;
      
      player.send({
        type: 'setState',
        fn: (prev) => {
          const newState = { ...prev };
          // Ensure nested inventory exists
          newState.inventory = { ...prev.inventory };
          
          Object.entries(inventoryDiff).forEach(([itemKey, change]) => {
            if (change === 0) return;
            if (!newState.inventory[itemKey]) newState.inventory[itemKey] = 0;
            newState.inventory[itemKey] = Math.max(0, newState.inventory[itemKey] + change);
            // Mirror on root for compatibility
            newState[itemKey] = newState.inventory[itemKey];
          });
          
          return newState;
        }
      });
    } catch (error) {
      console.warn('[Autoscroller] Error updating local inventory:', error);
    }
  }
  
  /**
   * Update the summon scroll counts in the UI to reflect current inventory
   */
  function updateSelectedScrollTierBorder() {
    const scrollButtons = document.querySelectorAll('.autoscroller-scroll-button');
    scrollButtons.forEach((btn, index) => {
      const tier = index + 1;
      const slot = btn.querySelector('.container-slot');
      if (slot) {
        if (tier === selectedScrollTier) {
          btn.setAttribute('data-state', 'selected');
          slot.style.boxShadow = '0 0 0 2px #00ff00';
          slot.style.borderRadius = '0';
        } else {
          btn.setAttribute('data-state', 'closed');
          slot.style.boxShadow = 'none';
          slot.style.borderRadius = '0';
        }
      }
    });
  }

  function updateSummonScrollCounts() {
    try {
      const playerContext = cachedPlayerState?.context;
      if (!playerContext) return;
      
      const inventory = playerContext.inventory || {};
      
      // Find all summon scroll count elements in the modal
      const scrollButtons = document.querySelectorAll('.autoscroller-scroll-button');
      
      scrollButtons.forEach((btn, index) => {
        const tier = index + 1; // 1-5 for summon scroll tiers
        const key = STRING_CACHE.scrollKeys[index]; // Use cached key
        const count = inventory[key] || 0;
        
        // Find the count element below the button
        const countElement = btn.parentElement?.querySelector('span[translate="no"]');
        if (countElement) {
          if (count === 0) {
            countElement.textContent = '0';
            countElement.style.color = '#888';
            countElement.style.fontStyle = 'italic';
            countElement.style.fontWeight = 'normal';
          } else {
            countElement.textContent = formatItemCount(count);
            countElement.style.color = '#fff';
            countElement.style.fontStyle = 'normal';
            countElement.style.fontWeight = 'bold';
          }
        }
      });
    } catch (error) {
      console.warn('[Autoscroller] Error updating summon scroll counts:', error);
    }
  }
  
  function addMonsterToLocalInventory(monsterData) {
    try {
      const player = globalThis.state?.player;
      if (!player) return;
      
      player.send({
        type: "setState",
        fn: (prev) => ({
          ...prev,
          monsters: [...prev.monsters, monsterData]
        }),
      });
    } catch (e) {
      console.warn('[Autoscroller] Failed to update local inventory:', e);
    }
  }
  
  function removeMonsterFromLocalInventory(monsterId) {
    try {
      const player = globalThis.state?.player;
      if (!player) return;
      
      player.send({
        type: "setState",
        fn: (prev) => ({
          ...prev,
          monsters: prev.monsters.filter(m => m.id !== monsterId)
        }),
      });
    } catch (e) {
      console.warn('[Autoscroller] Failed to remove monster from local inventory:', e);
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
          // Ensure nested inventory exists
          newState.inventory = { ...prev.inventory };
          
          // Get current values from both possible locations
          const currentGold = prev.inventory?.gold ?? prev.gold ?? 0;
          const currentDust = prev.inventory?.dust ?? prev.dust ?? 0;
          
          // Update inventory values by ADDING to current values
          if (goldChange !== 0) {
            newState.inventory.gold = currentGold + goldChange;
            // Mirror on root for compatibility (like updateLocalInventoryAfterRoll does)
            newState.gold = newState.inventory.gold;
          }
          
          if (dustChange !== 0) {
            newState.inventory.dust = currentDust + dustChange;
            // Mirror on root for compatibility
            newState.dust = newState.inventory.dust;
          }
          
          return newState;
        },
      });
    } catch (e) {
      console.warn('[Autoscroller] Failed to update local inventory gold/dust:', e);
    }
  }
  
  function getMonsterNameFromGameId(gameId) {
    // Check cache first
    if (MONSTER_NAME_CACHE.has(gameId)) {
      return MONSTER_NAME_CACHE.get(gameId);
    }
    
    try {
      const utils = globalThis.state?.utils;
      if (!utils || !utils.getMonster) {
        console.warn('[Autoscroller] Monster API not available');
        return null;
      }
      
      const monster = utils.getMonster(gameId);
      const name = monster?.metadata?.name || null;
      
      // Cache the result
      if (name) {
        MONSTER_NAME_CACHE.set(gameId, name);
        limitCacheSize(MONSTER_NAME_CACHE, 200); // Limit cache size
      }
      
      return name;
    } catch (error) {
      console.error('[Autoscroller] Error getting monster name:', error);
      return null;
    }
  }
  
  function calculateTierFromStats(monster) {
    if (!monster) return 1;
    
    const statSum = (monster.hp || 0) + 
                   (monster.ad || 0) + 
                   (monster.ap || 0) + 
                   (monster.armor || 0) + 
                   (monster.magicResist || 0);
    
    const thresholds = SCROLL_CONFIG.TIER_THRESHOLDS;
    if (statSum >= thresholds.TIER_5) return 5;
    if (statSum >= thresholds.TIER_4) return 4;
    if (statSum >= thresholds.TIER_3) return 3;
    if (statSum >= thresholds.TIER_2) return 2;
    return 1;
  }
  
  function isShinyHuntMode() {
    return autosellNonSelected && selectedCreatures.length === 0 && selectedScrollTier === 5;
  }

  function isLateGameHuntLabelMode() {
    return selectedCreatures.length === 0 && selectedScrollTier === 5;
  }

  function getAutosellOptionLabelText() {
    if (isLateGameHuntLabelMode()) {
      return t('mods.autoscroller.lateGameHunt');
    }
    return t('mods.autoscroller.autosellNonSelected');
  }

  function getAutosellOptionTooltip() {
    if (isLateGameHuntLabelMode()) {
      return t('mods.autoscroller.lateGameHuntTooltip');
    }
    return t('mods.autoscroller.autosellNonSelectedTooltip');
  }

  function updateAutosellOptionLabel(labelEl, warningEl) {
    const label = labelEl || document.getElementById('autoscroller-autosell-label');
    const warning = warningEl || document.getElementById('autoscroller-autosell-warning');
    if (!label) return;
    const tooltip = getAutosellOptionTooltip();
    label.textContent = getAutosellOptionLabelText();
    label.title = tooltip;
    if (warning) {
      warning.title = tooltip;
      warning.setAttribute('aria-label', tooltip);
    }
  }
  
  /**
   * Find which creature (if any) has reached the target count
   * @returns {string|null} Name of creature that reached target, or null
   */
  function findReachedCreature() {
    if (!stopConditions.useTotalCreatures) return null;
    const gameState = cachedPlayerState?.context;
    const monsters = gameState?.monsters || [];
    
    for (const creatureName of selectedCreatures) {
      const creatureMonsters = filterOwnedForDisplayCreature(creatureName, monsters);
      if (creatureMonsters.length >= stopConditions.totalCreaturesTarget) {
        return creatureName;
      }
    }
    return null;
  }
  
  function areTierTargetsReached() {
    return !stopConditions.useTotalCreatures && stopConditions.useTierSystem && shouldStopAutoscroll();
  }
  
  /** Text with {count} filled in, singular for 1. Keys are written out in full so check-mod-lists.mjs finds them. */
  function tCount(count, oneKey, manyKey) {
    return t(count === 1 ? oneKey : manyKey).replace('{count}', count);
  }
  
  /** Session totals as sentences: the status text for tiers 1-4, the hover text of the tier 5 icons. */
  function getStatusTexts() {
    const tierKey = STRING_CACHE.tierNames[selectedScrollTier - 1];
    const tierName = tierKey ? t('mods.autoscroller.tierName' + tierKey[0].toUpperCase() + tierKey.slice(1)) : '?';
    const totalFound = Array.from(autoscrollStats.foundCreatures.values()).reduce((sum, count) => sum + count, 0);
    return {
      tierName,
      totalFound,
      rolled: tCount(autoscrollStats.totalScrolls, 'mods.autoscroller.msgRolledOne', 'mods.autoscroller.msgRolled').replace('{tier}', tierName),
      selected: tCount(totalFound, 'mods.autoscroller.msgFoundSelectedOne', 'mods.autoscroller.msgFoundSelected'),
      shinies: t('mods.autoscroller.msgFoundShinies').replace('{shinies}', getShinyCreatureText(autoscrollStats.shinyCount)),
      sold: tCount(autoscrollStats.soldMonsters, 'mods.autoscroller.msgSoldOne', 'mods.autoscroller.msgSold').replace('{gold}', autoscrollStats.soldGold),
      squeezed: tCount(autoscrollStats.squeezedMonsters, 'mods.autoscroller.msgSqueezedOne', 'mods.autoscroller.msgSqueezed').replace('{dust}', autoscrollStats.squeezedDust)
    };
  }
  
  // What the run is doing right now: a mods.autoscroller.* key
  let activity = '';
  
  function setActivity(key) {
    if (activity === key) return;
    activity = key;
    // Only the text changes, so the hover text of the totals survives
    const line = document.querySelector('#autoscroll-status [data-activity]');
    if (line && autoscrolling) line.textContent = t(`mods.autoscroller.${key}`);
    else updateStatusDisplay();
  }
  
  function getActivityText() {
    return autoscrolling && activity ? t(`mods.autoscroller.${activity}`) : '';
  }
  
  function buildStatusMessage({ notice = '', scrollLimitReached = false } = {}) {
    const texts = getStatusTexts();
    const reachedCreature = findReachedCreature();
    const messageParts = [];
    
    const activityText = getActivityText();
    const targetReached = reachedCreature || areTierTargetsReached();
    if (notice) messageParts.push(notice);
    else if (activityText) messageParts.push(activityText);
    else if (!scrollLimitReached && !targetReached) messageParts.push(t('mods.autoscroller.stopped'));
    if (scrollLimitReached) {
      messageParts.push(tCount(autoscrollStats.totalScrolls, 'mods.autoscroller.msgScrollLimitReachedOne', 'mods.autoscroller.msgScrollLimitReached').replace('{limit}', scrollLimit).replace('{tier}', texts.tierName));
      if (texts.totalFound > 0) messageParts.push(texts.selected);
    } else if (reachedCreature && !activityText) {
      messageParts.push(t(autoscrollStats.totalScrolls === 1 ? 'mods.autoscroller.msgTargetReachedOne' : 'mods.autoscroller.msgTargetReached').replace('{count}', stopConditions.totalCreaturesTarget).replace('{creature}', reachedCreature).replace('{rolled}', autoscrollStats.totalScrolls).replace('{tier}', texts.tierName));
    } else {
      if (targetReached && !activityText) messageParts.push(t('mods.autoscroller.msgTierTargetsReached'));
      messageParts.push(texts.rolled);
      if (texts.totalFound > 0) messageParts.push(texts.selected);
    }
    if (autosellNonSelected && autoscrollStats.soldMonsters > 0) messageParts.push(texts.sold);
    if (autosellNonSelected && autoscrollStats.squeezedMonsters > 0) messageParts.push(texts.squeezed);
    
    return messageParts.join('\n');
  }
  
  /**
   * Short amounts so the totals fit on one line (hover has the exact number).
   * Normal: 9,999 then 11.3K / 123K. Tight (five totals): 999 then 1.2K / 11K / 120K.
   */
  function formatStatusAmount(value, tight) {
    const { formatNumber } = window.BestiaryModAPI.i18n;
    if (value < (tight ? 1000 : 10000)) return formatNumber(value);
    // Not Intl's compact notation: Portuguese writes "11 mil" there. The limit is where the K value rounds up to 1000.
    const [divisor, suffix] = value >= (tight ? 995000 : 999500) ? [1e6, 'M'] : [1e3, 'K'];
    return formatNumber(value / divisor, { maximumSignificantDigits: tight ? 2 : 3 }) + suffix;
  }
  
  /** Icon + amount without a sign: green for gained, red for spent (pass it negative). */
  function createStatusTotal(iconName, iconSize, value, tooltip, tight) {
    const total = document.createElement('span');
    total.title = tooltip;
    total.style.cssText = 'display:inline-flex;align-items:center;gap:3px;white-space:nowrap;';
    const icon = window.BANativeIcon.el(iconName, iconSize);
    icon.style.objectFit = 'contain'; // not every icon is square
    const amount = document.createElement('span');
    amount.textContent = formatStatusAmount(Math.abs(value), tight);
    amount.className = value > 0 ? 'text-ally' : 'text-invalid';
    total.append(icon, amount);
    return total;
  }
  
  /** Portraits of this run's shinies, newest first. Kept on the stats object so updates only add new ones. */
  function getShinyGrid() {
    if (!autoscrollStats.shinyGrid) {
      autoscrollStats.shinyGrid = document.createElement('div');
      autoscrollStats.shinyGrid.style.cssText = 'display:flex;flex-wrap:wrap;gap:2px;justify-content:center;';
    }
    const grid = autoscrollStats.shinyGrid;
    autoscrollStats.foundShinies.slice(grid.childElementCount).forEach((shiny) => {
      const slot = createPortraitSlot(shiny.gameId, shiny.name, { shiny: true, foil: true });
      const createGenes = (text) => {
        const genes = document.createElement('span');
        genes.className = 'has-rarity-text';
        genes.setAttribute('data-rarity', String(shiny.tier));
        genes.textContent = text;
        return genes;
      };
      // Star, white name and coloured genes, as the game writes a creature's name
      window.BAGeneHover.attach(slot, shiny.genes, () => {
        const header = document.createElement('div');
        header.className = 'pixel-font-16 flex items-center gap-[3px] whitespace-nowrap text-whiteHighlight';
        const total = document.createElement('span');
        total.className = 'text-whiteDark';
        total.append('(', createGenes(`${shiny.totalGenes}%`), ')');
        header.append(window.BANativeIcon.el('shiny-star', 10), shiny.name, total);
        return header;
      });
      const star = window.BANativeIcon.el('shiny-star', 10);
      star.className = 'pointer-events-none absolute right-0 top-0 z-2';
      star.style.filter = 'drop-shadow(0 0 1px black)';
      // Same corner and shading as the level on the game's own portraits
      const counter = document.createElement('div');
      counter.className = 'pixel-font-16 pointer-events-none absolute bottom-0 left-0 z-2 flex size-full items-end pl-0.5';
      counter.style.cssText = 'line-height:0.8;background:radial-gradient(circle at bottom left, rgba(0,0,0,0.6) 8px, transparent 24px);';
      counter.appendChild(createGenes(shiny.totalGenes));
      slot.append(star, counter);
      grid.prepend(slot);
    });
    return grid;
  }
  
  /** Tier 5 status: a short reason line (if any), icon totals, then the shiny portraits. */
  function buildCompactStatus({ notice = '', scrollLimitReached = false } = {}) {
    const texts = getStatusTexts();
    const reachedCreature = findReachedCreature();
    // The root and shiny grid stay in place between updates, so a hovered portrait keeps its gene panel
    if (!autoscrollStats.statusRoot) {
      autoscrollStats.statusRoot = document.createElement('div');
      autoscrollStats.statusRoot.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:6px;line-height:1;';
      autoscrollStats.statusRoot.appendChild(getShinyGrid());
    }
    const root = autoscrollStats.statusRoot;
    const grid = getShinyGrid();
    grid.style.display = autoscrollStats.foundShinies.length > 0 ? 'flex' : 'none';
    Array.from(root.children).forEach((child) => { if (child !== grid) child.remove(); });
    const addLine = (text) => {
      const line = document.createElement('div');
      line.textContent = text;
      root.insertBefore(line, grid);
    };
    
    const activityText = getActivityText();
    if (notice) {
      addLine(notice);
    } else if (activityText) {
      addLine(activityText);
      root.firstElementChild.setAttribute('data-activity', '');
    } else if (scrollLimitReached) {
      addLine(t('mods.autoscroller.msgScrollLimitShort'));
    } else if (reachedCreature) {
      addLine(t('mods.autoscroller.msgTargetReachedShort').replace('{count}', stopConditions.totalCreaturesTarget).replace('{creature}', reachedCreature));
    } else if (areTierTargetsReached()) {
      addLine(t('mods.autoscroller.msgTierTargetsReached'));
    } else {
      addLine(t('mods.autoscroller.stopped'));
    }
    
    const tight = selectedCreatures.length > 0 && autosellNonSelected; // all five totals
    const totals = document.createElement('div');
    totals.style.cssText = `display:flex;flex-wrap:wrap;justify-content:center;gap:4px ${tight ? 4 : 8}px;${tight ? 'letter-spacing:0;' : ''}`;
    const addTotal = (iconName, iconSize, value, tooltip) => {
      if (value) totals.appendChild(createStatusTotal(iconName, iconSize, value, tooltip, tight)); // 0 is hidden
    };
    addTotal('summonscroll5', 16, -autoscrollStats.totalScrolls, texts.rolled);
    addTotal('creature', 10, texts.totalFound, texts.selected);
    addTotal('shiny-star', 10, autoscrollStats.shinyCount, texts.shinies);
    addTotal('goldpile', 12, autoscrollStats.soldGold, texts.sold);
    addTotal('dust', 12, autoscrollStats.squeezedDust, texts.squeezed);
    root.insertBefore(totals, grid);
    
    return root;
  }
  
  /**
   * Show the session status.
   * @param {Object} options
   * @param {string} options.notice - Why the run stopped (no scrolls, errors)
   * @param {boolean} options.scrollLimitReached - The scroll limit ended the run
   */
  function renderStatus(options = {}) {
    const statusElement = document.getElementById('autoscroll-status');
    if (!statusElement) return;
    
    if (autoscrollStats.totalScrolls === 0) {
      // Nothing rolled: only the activity or the reason matters
      const reachedCreature = findReachedCreature();
      const reason = options.notice
        || getActivityText()
        || (reachedCreature && t('mods.autoscroller.msgTargetAlreadyReached').replace('{count}', stopConditions.totalCreaturesTarget).replace('{creature}', reachedCreature))
        || (areTierTargetsReached() && t('mods.autoscroller.msgTierTargetsReached'));
      statusElement.textContent = reason || t('mods.autoscroller.ready');
      return;
    }
    if (selectedScrollTier === 5) {
      const root = buildCompactStatus(options);
      if (root.parentNode !== statusElement || statusElement.childNodes.length !== 1) statusElement.replaceChildren(root);
    } else {
      statusElement.textContent = buildStatusMessage(options);
    }
  }
  
  function saveStateToStorage() {
    try {
      const stateToSave = {
        selectedScrollTier,
        selectedCreatures: [...selectedCreatures],
        stopConditions: { ...stopConditions },
        userDefinedSpeed,
        autosellNonSelected,
        autosellGenesMin,
        autosellGenesMax,
        autosqueezeGenesMin,
        autosqueezeGenesMax,
        scrollLimit
      };
      localStorage.setItem('autoscroller_state', JSON.stringify(stateToSave));
    } catch (error) {
      console.warn('[Autoscroller] Failed to save state:', error);
    }
  }
  
  function loadStateFromStorage() {
    try {
      const saved = localStorage.getItem('autoscroller_state');
      if (saved) {
        const state = JSON.parse(saved);
        
        if (state.selectedScrollTier) selectedScrollTier = state.selectedScrollTier;
        if (state.selectedCreatures) {
          selectedCreatures = [...state.selectedCreatures].filter((c) => !isExcludedFromAutoscrollPicker(c));
        }
        if (state.stopConditions) stopConditions = { ...stopConditions, ...state.stopConditions };
        if (state.userDefinedSpeed) userDefinedSpeed = state.userDefinedSpeed;
        if (state.autosellNonSelected !== undefined) autosellNonSelected = state.autosellNonSelected;
        if (state.autosellGenesMin !== undefined) autosellGenesMin = state.autosellGenesMin;
        if (state.autosellGenesMax !== undefined) autosellGenesMax = state.autosellGenesMax;
        if (state.autosqueezeGenesMin !== undefined) autosqueezeGenesMin = state.autosqueezeGenesMin;
        if (state.autosqueezeGenesMax !== undefined) autosqueezeGenesMax = state.autosqueezeGenesMax;
        if (state.scrollLimit !== undefined) scrollLimit = state.scrollLimit;
      }
    } catch (error) {
      console.warn('[Autoscroller] Failed to load state:', error);
    }
  }

  function resetAutoscrollState() {
    // Reset core state
    autoscrollStats = {
      totalScrolls: 0,
      successfulSummons: 0,
      targetCreatures: new Set(),
      foundCreatures: new Map(),
      soldMonsters: 0,
      soldGold: 0,
      squeezedMonsters: 0,
      squeezedDust: 0,
      shinyCount: 0,
      foundShinies: []
    };
    
    // Reset UI state
    selectedScrollTier = 1;
    selectedCreatures = [];
    autoscrolling = false;
    
    // Reset configuration state
    stopConditions = {
      useTotalCreatures: true,
      totalCreaturesTarget: 15,
      useTierSystem: false,
      tierTargets: [...SCROLL_CONFIG.DEFAULT_TIER_TARGETS]
    };
    
    // Reset autosell state
    autosellNonSelected = false;
    autosellGenesMin = 5;
    autosellGenesMax = 79;
    autosqueezeGenesMin = 80;
    autosqueezeGenesMax = 100;
    
    // Reset scroll limit state
    scrollLimit = 0;
    
    // Reset rate limiting state
    pendingOps.clear();
    lastApiCall = 0;
    userDefinedSpeed = 400;
    
    if (rateLimitedInterval) {
      clearInterval(rateLimitedInterval);
      rateLimitedInterval = null;
    }
    
    // Reset error state
    resetErrorState();
    
    // Clear API queue
    clearApiQueue();
  }
  
  function setUILocked(locked) {
    const creatureItems = document.querySelectorAll('.autoscroller-creature-icon');
    creatureItems.forEach(item => {
      if (locked) {
        item.style.opacity = '0.5';
        item.style.cursor = 'not-allowed';
        item.style.pointerEvents = 'none';
      } else {
        item.style.opacity = '1';
        item.style.cursor = 'pointer';
        item.style.pointerEvents = 'auto';
      }
    });
    
    const ruleInputs = document.querySelectorAll('#total-creatures-checkbox, #tier-system-checkbox, #total-creatures-input, .tier-input, #autosell-checkbox');
    ruleInputs.forEach(input => {
      if (locked) {
        input.disabled = true;
        input.style.opacity = '0.5';
      } else {
        input.disabled = false;
        input.style.opacity = '1';
      }
    });
    
    const speedInput = document.querySelector('#autoscroll-speed-input');
    if (speedInput) {
      if (locked) {
        speedInput.disabled = true;
        speedInput.style.opacity = '0.5';
      } else {
        speedInput.disabled = false;
        speedInput.style.opacity = '1';
      }
    }
    
    const scrollButtons = document.querySelectorAll('.autoscroller-scroll-button');
    scrollButtons.forEach(btn => {
      if (locked) {
        btn.style.opacity = '0.5';
        btn.style.cursor = 'not-allowed';
        btn.style.pointerEvents = 'none';
      } else {
        btn.style.opacity = '1';
        btn.style.cursor = 'pointer';
        btn.style.pointerEvents = 'auto';
      }
    });
  }
  
  function getMonsterIdFromName(creatureName) {
    const lowerName = creatureName.toLowerCase();

    // Check cache first
    if (MONSTER_ID_CACHE.has(lowerName)) {
      return MONSTER_ID_CACHE.get(lowerName);
    }

    try {
      const fromDb = window.creatureDatabase?.findMonsterByName?.(creatureName);
      if (fromDb?.gameId != null) {
        MONSTER_ID_CACHE.set(lowerName, fromDb.gameId);
        limitCacheSize(MONSTER_ID_CACHE, 200);
        return fromDb.gameId;
      }

      const utils = globalThis.state?.utils;
      if (!utils || !utils.getMonster) {
        console.warn('[Autoscroller] Monster API not available');
        return null;
      }

      // Search through monster IDs to find matching name
      for (let i = 1; i < 1000; i++) {
        try {
          const monster = utils.getMonster(i);
          if (monster && monster.metadata && monster.metadata.name) {
            if (monster.metadata.name.toLowerCase() === lowerName) {
              // Cache the result
              MONSTER_ID_CACHE.set(lowerName, i);
              limitCacheSize(MONSTER_ID_CACHE, 200); // Limit cache size
              return i; // Return the monster ID
            }
          }
        } catch (error) {
          continue;
        }
      }
      return null;
    } catch (error) {
      console.error('[Autoscroller] Error getting monster ID:', error);
      return null;
    }
  }
  
  function shouldStopAutoscroll() {
          if (stopConditions.useTotalCreatures) {
        const gameState = cachedPlayerState?.context;
        const monsters = gameState?.monsters || [];
        
        for (const creatureName of selectedCreatures) {
          const creatureMonsters = filterOwnedForDisplayCreature(creatureName, monsters);
          if (creatureMonsters.length >= stopConditions.totalCreaturesTarget) {
            return true;
          }
        }
      }
    
          if (stopConditions.useTierSystem) {
        const gameState = cachedPlayerState?.context;
        const monsters = gameState?.monsters || [];
        
        const tierCounts = [0, 0, 0, 0, 0];
        
        for (const creatureName of selectedCreatures) {
          const creatureMonsters = filterOwnedForDisplayCreature(creatureName, monsters);
          creatureMonsters.forEach(monster => {
            const tier = calculateTierFromStats(monster);
            tierCounts[tier - 1]++;
          });
        }
        
        for (let tier = 0; tier < 5; tier++) {
          const tierTarget = stopConditions.tierTargets[tier];
          if (tierTarget > 0 && tierCounts[tier] < tierTarget) {
            return false;
          }
        }
        
        return true;
      }
    
    return false;
  }
  
  /**
   * Squeeze monsters by their IDs using the same API as Autoseller
   * @param {Array<number>} monsterIds - Array of monster IDs to squeeze
   * @returns {Promise<Object>} API response
   */
  async function squeezeMonsters(monsterIds) {
    return queueApiRequest(async () => {
      try {
            const url = 'https://bestiaryarena.com/api/trpc/inventory.monsterSqueezer?batch=1';
            const body = { "0": { json: monsterIds } };
            
            const response = await fetch(url, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Game-Version': String(globalThis.state?.GAME_VERSION ?? '1')
              },
              body: JSON.stringify(body)
            });
            
            if (!response.ok) {
              if (response.status === 404) {
                console.log(`[Autoscroller] Monsters not found (already squeezed or removed)`);
                return { success: false, status: 404, message: 'Monsters not found' };
              }
              if (response.status === 429) {
                console.log(`[Autoscroller] Rate limited while squeezing monsters - will retry later`);
                return { success: false, status: 429, message: 'Rate limited' };
              }
              throw new Error(`Squeeze API failed: HTTP ${response.status}`);
            }
            
            const data = await response.json();
            const apiResponse = data[0]?.result?.data?.json;
            
            if (apiResponse && apiResponse.dustDiff != null) {
              return { success: true, dustDiff: apiResponse.dustDiff };
            } else {
              console.warn(`[Autoscroller] Unexpected squeeze API response format:`, apiResponse);
              return { success: false, message: 'Unexpected response format' };
            }
      } catch (error) {
        console.error(`[Autoscroller] Error squeezing monsters:`, error);
        return { success: false, error: error.message };
      }
    });
  }

  /**
   * Sell a monster by its ID using the same API as Autoseller
   * @param {number} monsterId - The monster ID to sell
   * @returns {Promise<Object>} API response
   */
  async function sellMonster(monsterId) {
    return queueApiRequest(async () => {
      try {
            const url = 'https://bestiaryarena.com/api/trpc/game.sellMonster?batch=1';
            const body = { "0": { json: monsterId } };
            
            const response = await fetch(url, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Game-Version': String(globalThis.state?.GAME_VERSION ?? '1')
              },
              body: JSON.stringify(body)
            });
            
            if (!response.ok) {
              if (response.status === 404) {
                console.log(`[Autoscroller] Monster ${monsterId} not found (already sold or removed)`);
                return { success: false, status: 404, message: 'Monster not found' };
              }
              if (response.status === 429) {
                console.log(`[Autoscroller] Rate limited while selling monster ${monsterId} - will retry later`);
                return { success: false, status: 429, message: 'Rate limited' };
              }
              throw new Error(`Sell API failed: HTTP ${response.status}`);
            }
            
            const data = await response.json();
            const apiResponse = data[0]?.result?.data?.json;
            
        if (apiResponse && apiResponse.goldValue != null) {
          return { success: true, goldValue: apiResponse.goldValue };
        } else {
          console.warn(`[Autoscroller] Unexpected sell API response format:`, apiResponse);
          return { success: false, message: 'Unexpected response format' };
        }
      } catch (error) {
        console.error(`[Autoscroller] Error selling monster ${monsterId}:`, error);
        return { success: false, error: error.message };
      }
    });
  }
  
  /**
   * Calculate total genes for a monster
   * @param {Object} monster - Monster object
   * @returns {number} Total gene percentage
   */
  function getMonsterGenes(monster) {
    if (!monster) return 0;
    return (monster.hp || 0) + (monster.ad || 0) + (monster.ap || 0) + (monster.armor || 0) + (monster.magicResist || 0);
  }

  // Chubby/Spiky/Psychic/Sturdy/Mystic Gazer gameIds
  const PROTECTED_GAZER_GAME_IDS = new Set([93, 94, 95, 96, 97]);

  function isSealedCreature(monster) {
    if (!monster) return false;
    const tier = Number(monster.tierLevel ?? monster.tier ?? monster.starTier);
    return monster.sealed === true || tier === 5;
  }

  function isAwakenedCreature(monster) {
    if (!monster) return false;
    const tier = Number(monster.tierLevel ?? monster.tier ?? monster.starTier);
    return (
      monster.awaken === true ||
      monster.awakened === true ||
      monster.isAwakened === true ||
      tier >= 6 ||
      Number(monster.level) > 50
    );
  }

  /**
   * Check if a monster should be sold (not in selected creatures list)
   * @param {Object} monster - Monster object from summon result
   * @returns {Object} Object with action: 'sell', 'squeeze', or 'keep'
   */
  function shouldProcessMonster(monster) {
    if (!autosellNonSelected || !monster || !monster.gameId) {
      return { action: 'keep' };
    }
    
    if (!getMonsterNameFromGameId(monster.gameId)) {
      console.warn('[Autoscroller] Could not determine monster name for gameId:', monster.gameId);
      return { action: 'keep' };
    }

    const isSelected = isMonsterSelectedForAutoscroll(monster);
    
    // Keep if selected
    if (isSelected) {
      return { action: 'keep' };
    }
    
    // Keep protected creature types - never autosell or autosqueeze these
    if (
      monster.shiny === true ||
      isSealedCreature(monster) ||
      isAwakenedCreature(monster) ||
      PROTECTED_GAZER_GAME_IDS.has(Number(monster.gameId))
    ) {
      return { action: 'keep' };
    }
    
    // Calculate genes for non-selected monsters
    const genes = getMonsterGenes(monster);
    
    // Squeeze if genes are 80-100%
    if (genes >= autosqueezeGenesMin && genes <= autosqueezeGenesMax) {
      return { action: 'squeeze', genes };
    }
    
    // Sell if genes are 5-79%
    if (genes >= autosellGenesMin && genes <= autosellGenesMax) {
      return { action: 'sell', genes };
    }
    
    // Keep if genes are outside both ranges
    return { action: 'keep', genes };
  }
  
  /**
   * Sell or squeeze one creature and count the result. Rate-limited ones wait in pendingOps
   * with their action, so a retry never sells a creature that was meant to be squeezed.
   */
  async function processMonster(monsterId, action, attempts = 0) {
    try {
      const result = action === 'squeeze' ? await squeezeMonsters([monsterId]) : await sellMonster(monsterId);
      
      if (result.success) {
        if (action === 'squeeze') {
          autoscrollStats.squeezedMonsters++;
          autoscrollStats.squeezedDust += result.dustDiff;
          updateLocalInventoryGoldDust(0, result.dustDiff);
        } else {
          autoscrollStats.soldMonsters++;
          autoscrollStats.soldGold += result.goldValue;
          updateLocalInventoryGoldDust(result.goldValue, 0);
        }
      }
      if (result.success || result.status === 404) {
        // Sold/squeezed, or already gone on the server
        removeMonsterFromLocalInventory(monsterId);
      } else if (result.status === 429 && autoscrolling && attempts < PERFORMANCE.SELL_MAX_RETRIES) {
        pendingOps.set(monsterId, { action, attempts: attempts + 1, retryAt: Date.now() + PERFORMANCE.SELL_RETRY_DELAY });
        return;
      } else {
        // The creature stays in the inventory
        console.warn(`[Autoscroller] Failed to ${action} monster ${monsterId}:`, result.message || result.error);
      }
    } catch (error) {
      if (error.message === 'Queue cleared') {
        // Expected when the API queue is reset mid-request (modal reopened, autoscroll
        // stopped, mod reloaded) - not a real failure, so don't spam the Error Log.
        console.log('[Autoscroller] Autosell/autosqueeze request cancelled by queue reset');
      } else {
        console.error('[Autoscroller] Error during autosell/autosqueeze:', error);
      }
    }
    pendingOps.delete(monsterId);
  }
  
  /** Retry the pending sells/squeezes that are due. Stops as soon as autoscrolling stops. */
  async function retryPendingOps() {
    for (const [monsterId, op] of Array.from(pendingOps)) {
      if (!autoscrolling || isQueueClearing) return;
      if (Date.now() < op.retryAt) continue;
      await processMonster(monsterId, op.action, op.attempts);
      updateStatusDisplay();
      await waitWhileRunning(500);
    }
  }
  
  /** The run ended by itself: finish the pending sells/squeezes first, then show why it ended. */
  async function finishAutoscroll(status) {
    while (autoscrolling && pendingOps.size > 0) {
      if (!DOM_ELEMENTS.isModalOpen()) {
        autoscrolling = false;
        return;
      }
      setActivity('rateLimitedWaiting');
      await retryPendingOps();
      await waitWhileRunning(500);
    }
    if (autoscrolling) stopAutoscroll(status); // else the user stopped it meanwhile
  }
  
  async function autoscrollLoop() {
    try {
      // Check if queue is being cleared - if so, stop operations
      if (isQueueClearing) {
        console.log('[Autoscroller] Queue is being cleared, stopping operations');
        return;
      }
      
      // Check if modal is still open - if not, stop autoscrolling
      if (!DOM_ELEMENTS.isModalOpen()) {
        autoscrolling = false;
        return;
      }
      
      // Update UI first to ensure we have the latest inventory state
      if (window.AutoscrollerRenderSelectedCreatures) {
        window.AutoscrollerRenderSelectedCreatures();
      }
      
      // Check scroll limit
      if (scrollLimit > 0 && autoscrollStats.totalScrolls >= scrollLimit) {
        await finishAutoscroll({ scrollLimitReached: true });
        return;
      }
      
      if (shouldStopAutoscroll()) {
        await finishAutoscroll();
        return;
      }
      
      const playerContext = cachedPlayerState?.context;
      const inventory = playerContext?.inventory || {};
      const scrollKey = `summonScroll${selectedScrollTier}`;
      const availableScrolls = inventory[scrollKey] || 0;
      
      if (availableScrolls <= 0) {
        await finishAutoscroll({ notice: t('mods.autoscroller.noScrolls') });
        return;
      }
      
      setActivity('rolling');
      const result = await summonScroll(selectedScrollTier);
      
      // Handle rate limiting response
      if (result && result.rateLimited) {
        // Wait a bit longer before continuing
        setActivity('rateLimitedWaiting');
        await waitWhileRunning(PERFORMANCE.RATE_LIMIT_BASE_DELAY * 2);
        return; // Return to allow the loop in startAutoscroll to continue
      }
      
      autoscrollStats.totalScrolls++;
      
      // Update local inventory using inventoryDiff from API response
      if (result && result.inventoryDiff) {
        updateLocalInventoryAfterRoll(result.inventoryDiff);
        
        // Add a small delay to ensure state update is processed
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      
      if (result && result.summonedMonster) {
        autoscrollStats.successfulSummons++;
        
        // Track shiny monsters
        if (result.summonedMonster.shiny === true) {
          autoscrollStats.shinyCount++;
          const monsterName = getOwnedMonsterDisplayName(result.summonedMonster)
            || getMonsterNameFromGameId(result.summonedMonster.gameId);
          const totalGenes = getMonsterGenes(result.summonedMonster);
          console.log(`[Autoscroller] ✨ SHINY FOUND! ${monsterName || 'Unknown'} (${totalGenes}% genes)`);
          autoscrollStats.foundShinies.push({
            gameId: result.summonedMonster.gameId,
            name: monsterName || 'Unknown',
            totalGenes: totalGenes,
            genes: result.summonedMonster,
            tier: calculateTierFromStats(result.summonedMonster)
          });
        }

        const monsterName = getOwnedMonsterDisplayName(result.summonedMonster)
          || getMonsterNameFromGameId(result.summonedMonster.gameId);
        
        if (monsterName && autoscrollStats.targetCreatures.has(monsterName)) {
          const currentCount = autoscrollStats.foundCreatures.get(monsterName) || 0;
          autoscrollStats.foundCreatures.set(monsterName, currentCount + 1);
          
          if (window.AutoscrollerRenderSelectedCreatures) {
            window.AutoscrollerRenderSelectedCreatures();
          }
        }
        
        addMonsterToLocalInventory(result.summonedMonster);
        
        // Check if we should process this monster (if it's not in selected creatures)
        const processResult = shouldProcessMonster(result.summonedMonster);
        if (processResult.action !== 'keep') {
          // Get the monster ID from the summoned monster
          const monsterId = result.summonedMonster.id;
          if (monsterId) {
            // Add a small delay to avoid rate limiting
            await waitWhileRunning(200);
            if (autoscrolling) await processMonster(monsterId, processResult.action);
          }
        }
      }
      
      // Update summon scroll counts to reflect current inventory
      updateSummonScrollCounts();
      
      updateStatusDisplay();
      
    } catch (error) {
      // Handle "Autoscroll stopped by user" separately - not an error
      if (error.message.includes('Autoscroll stopped by user')) {
        console.log('[Autoscroller] Autoscroll stopped by user');
        return;
      }
      
      const errorResult = handleError(error, 'autoscrollLoop');
      
      // Handle specific error types
      if (error.message.includes('Circuit breaker is open')) {
        console.warn('[Autoscroller] Circuit breaker is open, pausing autoscroll');
        setActivity('pausedTooManyErrors');
        await waitWhileRunning(ERROR_HANDLING.ERROR_RECOVERY_DELAY);
        return;
      }
      
      if (errorResult.shouldStop) {
        console.warn(`[Autoscroller] Stopping autoscroll due to errors: ${errorResult.reason}`);
        stopAutoscroll({ notice: t(errorResult.reason === 'circuit_breaker' ? 'mods.autoscroller.stoppedTooManyErrors' : 'mods.autoscroller.stoppedErrorLimit') });
        return;
      }
      
      // For recoverable errors, log and continue
      console.warn('[Autoscroller] Recoverable error occurred, continuing autoscroll:', error.message);
      setActivity('retryingAfterError');
      await waitWhileRunning(ERROR_HANDLING.ERROR_RECOVERY_DELAY);
    }
  }
  
  async function startAutoscroll() {
    stopStatus = {};
    setUILocked(true);
    
    // Update coordination system state
    if (window.ModCoordination) {
      window.ModCoordination.updateModState('Autoscroller', { active: true });
    }
    
    // Update summon scroll counts to reflect current inventory before starting
    updateSummonScrollCounts();
    
    autoscrollStats = {
      totalScrolls: 0,
      successfulSummons: 0,
      targetCreatures: new Set(selectedCreatures),
      foundCreatures: new Map(),
      soldMonsters: 0,
      soldGold: 0,
      squeezedMonsters: 0,
      squeezedDust: 0,
      shinyCount: 0,
      foundShinies: []
    };
    
    selectedCreatures.forEach(creature => {
      autoscrollStats.foundCreatures.set(creature, 0);
    });
    setActivity('starting');
    
    // Clear rate-limited sales tracking
    pendingOps.clear();
    
    while (autoscrolling) {
      try {
        // Check if modal is still open
        if (!DOM_ELEMENTS.isModalOpen()) {
                  autoscrolling = false;
        break;
        }
        
        await autoscrollLoop();
        
        await retryPendingOps();
        
        if (autoscrolling) {
          const delay = Math.max(userDefinedSpeed, PERFORMANCE.API_THROTTLE_MIN);
          await waitWhileRunning(delay);
        }
      } catch (error) {
        console.error('[Autoscroller] Error in autoscroll loop:', error);
        
        // Handle specific error types
        if (error.message.includes('Autoscroll stopped by user')) {
          console.log('[Autoscroller] Autoscroll stopped by user');
          break;
        }
        
        if (error.message.includes('Rate limit reached too many times')) {
          console.warn('[Autoscroller] Rate limit reached too many times, pausing temporarily');
          // Wait longer before continuing
          await waitWhileRunning(PERFORMANCE.RATE_LIMIT_MAX_DELAY);
          continue;
        }
        
        // For other errors, log and continue
        console.warn('[Autoscroller] Non-critical error, continuing:', error.message);
        await waitWhileRunning(1000); // Brief pause
      }
    }
  }
  
  /** @param {Object} status - renderStatus options saying why the run ended */
  function stopAutoscroll(status = {}) {
    autoscrolling = false;
    stopStatus = status;
    activity = '';
    pendingOps.clear(); // creatures still waiting stay in the inventory
    Array.from(runWaiters).forEach((done) => done());
    
    // Update coordination system state
    if (window.ModCoordination) {
      window.ModCoordination.updateModState('Autoscroller', { active: false });
    }
    
    if (rateLimitedInterval) {
      clearInterval(rateLimitedInterval);
      rateLimitedInterval = null;
    }
    
    setUILocked(false);
    
    // Invalidate cache to ensure we get the current button
    DOM_ELEMENTS.lastCacheTime = 0;
    const { autoscrollBtn, stopBtn } = getAutoscrollButtons();
    
    if (autoscrollBtn) {
      autoscrollBtn.style.display = 'inline-flex';
      if (window.updateAutoscrollButtonAppearance) {
        window.updateAutoscrollButtonAppearance();
      }
    }
    
    if (stopBtn) {
      stopBtn.textContent = t('common.reset');
      stopBtn.className = 'autoscroller-btn ' + window.BAPanelStyle.classes.button;
      stopBtn.style.display = 'inline-flex';
    }
    
    // Maintain scroll tier border
    updateSelectedScrollTierBorder();
    
    renderStatus(stopStatus);
  }
  
  function injectAutoscrollerButtonStyles() {
    window.BAPanelStyle.ensureStyles();
    if (!document.getElementById('autoscroller-btn-css')) {
      const style = document.createElement('style');
      style.id = 'autoscroller-btn-css';
      style.textContent = `
        .autoscroller-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-sizing: border-box;
          cursor: pointer;
          flex-direction: row;
          flex: 0 0 auto;
          height: 24px;
          white-space: nowrap;
          margin: 0;
          padding: 0 12px;
          font-size: 14px;
        }
      `;
      document.head.appendChild(style);
    }
  }

// =======================
// MODULE 6: Utility Functions
// =======================
  // Cached DOM elements for better performance
  const DOM_ELEMENTS = {
    autoscrollBtn: null,
    stopBtn: null,
    inventoryContainer: null,
    summonScrollButtons: null,
    modal: null,
    lastCacheTime: 0,
    cacheTimeout: 2000, // Cache for 2 seconds
    
    // Clear all cached elements
    clear() {
      this.autoscrollBtn = null;
      this.stopBtn = null;
      this.inventoryContainer = null;
      this.summonScrollButtons = null;
      this.modal = null;
      this.lastCacheTime = 0;
    },
    
    // Check if cache is still valid
    isCacheValid() {
      return Date.now() - this.lastCacheTime < this.cacheTimeout;
    },
    
    // Get modal with caching
    getModal() {
      if (!this.modal || !this.isCacheValid()) {
        this.modal = document.querySelector('div[role="dialog"][data-state="open"]');
        this.lastCacheTime = Date.now();
      }
      return this.modal;
    },
    
    // Check if modal is open and has autoscroll button
    isModalOpen() {
      const modal = this.getModal();
      return modal && modal.querySelector('.autoscroller-btn');
    }
  };

  function getAutoscrollButtons() {
    if (!DOM_ELEMENTS.isCacheValid()) {
      DOM_ELEMENTS.autoscrollBtn = DOMCache.get('.autoscroller-btn');
      DOM_ELEMENTS.stopBtn = DOMCache.get('.autoscroller-btn + .autoscroller-btn');
      DOM_ELEMENTS.lastCacheTime = Date.now();
    }
    return {
      autoscrollBtn: DOM_ELEMENTS.autoscrollBtn,
      stopBtn: DOM_ELEMENTS.stopBtn
    };
  }

  function getInventoryContainer() {
    if (!DOM_ELEMENTS.inventoryContainer || !DOM_ELEMENTS.isCacheValid()) {
      DOM_ELEMENTS.inventoryContainer = DOMCache.getInventoryElement('.container-inventory-4');
      DOM_ELEMENTS.lastCacheTime = Date.now();
    }
    return DOM_ELEMENTS.inventoryContainer;
  }

  function getSummonScrollButtons() {
    if (!DOM_ELEMENTS.summonScrollButtons || !DOM_ELEMENTS.isCacheValid()) {
      // Only search within the inventory container to avoid false positives
      const inventoryContainer = getInventoryContainer();
      if (!inventoryContainer) {
        DOM_ELEMENTS.summonScrollButtons = [];
        DOM_ELEMENTS.lastCacheTime = Date.now();
        return DOM_ELEMENTS.summonScrollButtons;
      }
      
      // Get buttons with the focus style only within inventory container, but exclude autoscroller buttons
      const allButtons = inventoryContainer.querySelectorAll('button.focus-style-visible.active\\:opacity-70');
      DOM_ELEMENTS.summonScrollButtons = Array.from(allButtons).filter(button => 
        !button.classList.contains('autoscroller-inventory-button') &&
        !button.classList.contains('autoscroller-scroll-button')
      );
      DOM_ELEMENTS.lastCacheTime = Date.now();
    }
    return DOM_ELEMENTS.summonScrollButtons;
  }

  function applyCreatureIconSelectedStyle(btn, selected) {
    const slot = btn.querySelector('.container-slot');
    if (selected) {
      btn.classList.add('autoscroller-creature-selected');
      btn.setAttribute('data-state', 'selected');
      if (slot) {
        slot.style.background = `url("${SCROLL_CONFIG.GREEN_BACKGROUND_URL}") repeat`;
      }
    } else {
      btn.classList.remove('autoscroller-creature-selected');
      btn.setAttribute('data-state', 'closed');
      if (slot) {
        slot.style.background = '';
      }
    }
  }

  /** 34px creature portrait in the game's slot; foil = the game's shiny frame. The art is 32px, so it is never stretched. */
  function createPortraitSlot(gameId, name, { shiny = false, foil = false } = {}) {
    const slot = document.createElement('div');
    slot.className = 'container-slot surface-darker relative flex items-center justify-center overflow-hidden';
    slot.setAttribute('data-highlighted', 'false');
    slot.setAttribute('data-recent', 'false');
    slot.setAttribute('data-multiselected', 'false');
    slot.style.width = '34px';
    slot.style.height = '34px';
    slot.style.minWidth = '34px';
    slot.style.minHeight = '34px';
    slot.style.maxWidth = '34px';
    slot.style.maxHeight = '34px';

    const rarityDiv = document.createElement('div');
    rarityDiv.setAttribute('role', 'none');
    rarityDiv.className = `${foil ? 'rarity-foil' : 'has-rarity'} absolute inset-0 z-1 opacity-80`;
    if (!foil) rarityDiv.setAttribute('data-rarity', '1');
    slot.appendChild(rarityDiv);

    const db = window.creatureDatabase;
    if (gameId != null) {
      const img = document.createElement('img');
      img.className = 'pixelated ml-auto';
      img.alt = name;
      img.width = 32;
      img.height = 32;
      img.style.width = '32px';
      img.style.height = '32px';
      img.style.minWidth = '32px';
      img.style.minHeight = '32px';
      img.style.maxWidth = '32px';
      img.style.maxHeight = '32px';
      img.style.objectFit = 'contain';
      if (db?.getMonsterPortraitUrl) {
        img.src = db.getMonsterPortraitUrl(gameId, shiny);
      } else {
        img.src = `/assets/portraits/${gameId}${shiny ? '-shiny' : ''}.png`;
      }
      img.draggable = false;
      slot.appendChild(img);
    }

    return slot;
  }

  /** One icon per species (display name → single gameId portrait), styled like Dice_Roller.createCreatureButton. */
  function createSpeciesPickerButton(creatureName, isSelected, onToggle) {
    const gameId = getMonsterIdFromName(creatureName);
    const db = window.creatureDatabase;
    const resolved = db?.resolveCreatureDisplay?.(creatureName);
    const useShinyPortrait = resolved?.forceShiny === true;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'focus-style-visible active:opacity-70 autoscroller-creature-icon';
    btn.setAttribute('data-state', isSelected ? 'selected' : 'closed');
    btn.setAttribute('data-gameid', gameId != null ? String(gameId) : '');
    btn.setAttribute('data-creature-name', creatureName);
    btn.title = creatureName;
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

    btn.appendChild(createPortraitSlot(gameId, creatureName, { shiny: useShinyPortrait }));
    applyCreatureIconSelectedStyle(btn, isSelected);

    const handleClick = () => {
      const nowSelected = !btn.classList.contains('autoscroller-creature-selected');
      applyCreatureIconSelectedStyle(btn, nowSelected);
      if (onToggle) {
        onToggle(creatureName, nowSelected);
      }
    };
    eventHandlers.add(btn, 'click', handleClick);

    return btn;
  }

  function createAutoscrollerCreatureSearchBar() {
    const { bar, input } = window.BAPanelStyle.searchInput({
      placeholder: t('common.search'),
      title: t('common.searchHelpName'),
      clearTitle: t('common.clear'),
      id: 'autoscroller-creature-search'
    });
    const searchContainer = document.createElement('div');
    searchContainer.style.cssText = 'margin: 2px; flex-shrink: 0;';
    searchContainer.appendChild(bar);
    return { searchContainer, searchInput: input };
  }

  function renderSpeciesPickerGrid(scrollContainer, creatures, selectedSet, onToggleCreature) {
    scrollContainer.innerHTML = '';
    creatures.forEach((name) => {
      scrollContainer.appendChild(createSpeciesPickerButton(name, selectedSet.has(name), onToggleCreature));
    });
  }

  function applyAutoscrollerSpeciesSearch(scrollContainer, allCreatures, searchValue, selectedSet, onToggleCreature) {
    const searchTerm = String(searchValue ?? '').toLowerCase().trim();
    if (!searchTerm) {
      renderSpeciesPickerGrid(scrollContainer, allCreatures, selectedSet, onToggleCreature);
      return;
    }

    const matching = allCreatures.filter((name) => window.BASearch.test(searchTerm, (term) => window.BASearch.matchesText(name, term)));
    scrollContainer.innerHTML = '';

    if (!matching.length) {
      const noResults = document.createElement('div');
      noResults.style.cssText = 'color:#A9B0BC;text-align:center;padding:16px;grid-column:1 / -1;';
      noResults.textContent = t('mods.autoscroller.noCreaturesMatching').replace('{search}', searchValue);
      scrollContainer.appendChild(noResults);
      return;
    }

    matching.forEach((name) => {
      scrollContainer.appendChild(createSpeciesPickerButton(name, selectedSet.has(name), onToggleCreature));
    });
  }

  function createCreatureIconPicker({ title, creatures, selectedCreatures: selectedList, onToggleCreature }) {
    const selectedSet = new Set(selectedList || []);
    const handleToggleCreature = (creatureName, isSelected) => {
      if (isSelected) selectedSet.add(creatureName);
      else selectedSet.delete(creatureName);
      if (onToggleCreature) onToggleCreature(creatureName, isSelected);
    };
    const allCreatures = [...creatures];
    const box = document.createElement('div');
    box.style.flex = '1 1 0';
    box.style.display = 'flex';
    box.style.flexDirection = 'column';
    box.style.margin = '0';
    box.style.padding = '0';
    box.style.minHeight = '0';
    box.style.height = '100%';
    box.className = 'frame-pressed-1 surface-dark';
    box.style.overflow = 'hidden';

    const titleEl = document.createElement('h2');
    titleEl.className = 'widget-top widget-top-text pixel-font-16';
    titleEl.style.margin = '0';
    titleEl.style.padding = '2px 8px';
    titleEl.style.textAlign = 'center';
    titleEl.style.color = 'rgb(255, 255, 255)';

    const p = document.createElement('p');
    p.textContent = title;
    p.className = 'pixel-font-16';
    p.style.margin = '0';
    p.style.padding = '0';
    p.style.textAlign = 'center';
    p.style.color = 'rgb(255, 255, 255)';
    titleEl.appendChild(p);
    box.appendChild(titleEl);

    const { searchContainer, searchInput } = createAutoscrollerCreatureSearchBar();
    box.appendChild(searchContainer);

    const scrollContainer = window.BAPanelStyle.slotGrid({ columns: 5 });
    scrollContainer.className = 'autoscroller-creature-grid';
    scrollContainer.style.padding = '2px';
    const pickerScroll = window.BAPanelStyle.scrollArea(scrollContainer);
    pickerScroll.style.flex = '1 1 0';
    pickerScroll.style.minHeight = '0';

    renderSpeciesPickerGrid(scrollContainer, allCreatures, selectedSet, handleToggleCreature);

    let searchTimeout = null;
    const debouncedSearch = (value) => {
      if (searchTimeout) clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        applyAutoscrollerSpeciesSearch(scrollContainer, allCreatures, value, selectedSet, handleToggleCreature);
      }, 200);
    };

    eventHandlers.add(searchInput, 'input', (e) => {
      debouncedSearch(e.target.value);
    });

    box.appendChild(pickerScroll);
    return box;
  }

  function getAutoscrollPickerCreatures() {
    return getAllCreatures();
  }
  
  function createBox({title, content}) {
    const box = document.createElement('div');
    box.style.flex = '1 1 0';
    box.style.display = 'flex';
    box.style.flexDirection = 'column';
    box.style.margin = '0';
    box.style.padding = '0';
    box.style.minHeight = '0';
    box.style.height = '100%';
    box.className = 'frame-pressed-1 surface-dark';
    box.style.overflow = 'hidden';
    
    const titleEl = document.createElement('h2');
    titleEl.className = 'widget-top widget-top-text pixel-font-16';
    titleEl.style.margin = '0';
    titleEl.style.padding = '2px 8px';
    titleEl.style.textAlign = 'center';
    titleEl.style.color = 'rgb(255, 255, 255)';
    
    const p = document.createElement('p');
    p.textContent = title;
    p.className = 'pixel-font-16';
    p.style.margin = '0';
    p.style.padding = '0';
    p.style.textAlign = 'center';
    p.style.color = 'rgb(255, 255, 255)';
    titleEl.appendChild(p);
    box.appendChild(titleEl);
    
    const contentWrapper = document.createElement('div');
    contentWrapper.className = 'column-content-wrapper';
    contentWrapper.style.flex = '1 1 0';
    contentWrapper.style.height = '100%';
    contentWrapper.style.minHeight = '0';
    contentWrapper.style.overflowY = 'auto';
    contentWrapper.style.display = 'flex';
    contentWrapper.style.flexDirection = 'column';
    contentWrapper.style.alignItems = 'stretch';
    contentWrapper.style.justifyContent = 'flex-start';
    contentWrapper.style.padding = '0';
    
    if (typeof content === 'string') {
      contentWrapper.innerHTML = content;
    } else if (content instanceof HTMLElement) {
      contentWrapper.appendChild(content);
    }
    box.appendChild(contentWrapper);
    return box;
  }

// =======================
// MODULE 7: Modal UI & Rendering
// =======================

  let activeAutoscrollerModal = null;
  let autoscrollerModalLayoutCleanup = null;

  const AUTOSCROLLER_MODAL_CONFIG = {
    width: 797, // col1 + col2 + col3 + two 8px gaps + inset; last column absorbs any slack
    height: 520,
    col1Width: 210, // 5 slot columns + scrollbar
    col2Width: 272,
    col3Width: 264,
    contentInset: 35,
    viewportPadding: 16,
    minWidth: 280,
    minHeight: 280,
    phoneMaxWidth: 560, // under this the three columns stack and the window scrolls
    stackedHeights: [340, 440, 420]
  };

  function getAutoscrollerModalDimensions() {
    const pad = AUTOSCROLLER_MODAL_CONFIG.viewportPadding * 2;
    return {
      width: Math.max(
        AUTOSCROLLER_MODAL_CONFIG.minWidth,
        Math.min(AUTOSCROLLER_MODAL_CONFIG.width, window.innerWidth - pad)
      ),
      height: Math.max(
        AUTOSCROLLER_MODAL_CONFIG.minHeight,
        Math.min(AUTOSCROLLER_MODAL_CONFIG.height, window.innerHeight - pad)
      )
    };
  }

  function getAutoscrollerColumnWidths(modalWidth) {
    const contentWidth = modalWidth - AUTOSCROLLER_MODAL_CONFIG.contentInset;
    const { col1Width, col2Width, col3Width } = AUTOSCROLLER_MODAL_CONFIG;
    const totalDesktop = col1Width + col2Width + col3Width;

    if (modalWidth >= AUTOSCROLLER_MODAL_CONFIG.width) {
      return {
        contentWidth: AUTOSCROLLER_MODAL_CONFIG.width - AUTOSCROLLER_MODAL_CONFIG.contentInset,
        col1Width,
        col2Width,
        col3Width
      };
    }

    const scale = contentWidth / totalDesktop;
    const col1 = Math.max(90, Math.floor(col1Width * scale));
    const col2 = Math.max(100, Math.floor(col2Width * scale));
    const col3 = Math.max(100, contentWidth - col1 - col2);
    return { contentWidth, col1Width: col1, col2Width: col2, col3Width: col3 };
  }

  function getAutoscrollerDialog(modalRef) {
    if (modalRef?.element) return modalRef.element;
    if (modalRef instanceof HTMLElement) return modalRef;
    return document.querySelector('div[role="dialog"][data-state="open"]');
  }

  function clearAutoscrollerModalLayoutCleanup() {
    if (autoscrollerModalLayoutCleanup) {
      autoscrollerModalLayoutCleanup();
      autoscrollerModalLayoutCleanup = null;
    }
  }

  function applyAutoscrollerColumnStyles(column, width) {
    if (!column) return;
    Object.assign(column.style, {
      width: `${width}px`,
      minWidth: `${width}px`,
      maxWidth: `${width}px`,
      flex: `0 0 ${width}px`,
      minHeight: '0',
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px'
    });
  }

  function applyAutoscrollerModalLayout(modalRef, contentRoot, dimensions) {
    const dialog = getAutoscrollerDialog(modalRef);
    if (!dialog) return;

    const { width, height } = dimensions;
    const { contentWidth, col1Width, col2Width, col3Width } = getAutoscrollerColumnWidths(width);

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
        width: '100%',
        minWidth: '0',
        maxWidth: 'none'
      });

      applyAutoscrollerColumnStyles(contentRoot.querySelector('.autoscroller-modal-col1'), col1Width);
      applyAutoscrollerColumnStyles(contentRoot.querySelector('.autoscroller-modal-col2'), col2Width);
      applyAutoscrollerColumnStyles(contentRoot.querySelector('.autoscroller-modal-col3'), col3Width);
      // Last column takes whatever width is left, so the modal never has a dead zone on the right
      const col3El = contentRoot.querySelector('.autoscroller-modal-col3');
      if (col3El) {
        col3El.style.flex = '1 1 0';
        col3El.style.maxWidth = 'none';
        col3El.style.width = 'auto';
      }

      // Phone: stack the columns (explicit heights, the boxes size by flex share) and scroll the window.
      // Desktop: the row layout above; styles are always set both ways so a resize restores it exactly.
      const stacked = width < AUTOSCROLLER_MODAL_CONFIG.phoneMaxWidth;
      // Phone: as many 34px creature columns as fit; desktop: 5
      const creatureGrid = contentRoot.querySelector('.autoscroller-creature-grid');
      if (creatureGrid) creatureGrid.style.gridTemplateColumns = stacked ? 'repeat(auto-fill, 34px)' : 'repeat(5, 34px)';
      contentRoot.style.flexDirection = stacked ? 'column' : 'row';
      contentRoot.style.overflowY = stacked ? 'auto' : 'hidden';
      contentRoot.style.overflowX = 'hidden';
      ['col1', 'col2', 'col3'].forEach((name, i) => {
        const el = contentRoot.querySelector('.autoscroller-modal-' + name);
        if (!el || !stacked) return;
        el.style.width = '100%';
        el.style.minWidth = '0';
        el.style.maxWidth = 'none';
        el.style.flex = '0 0 auto';
        el.style.height = AUTOSCROLLER_MODAL_CONFIG.stackedHeights[i] + 'px';
      });
    }
  }

  function setupAutoscrollerModalResponsiveLayout(modalRef, contentRoot) {
    clearAutoscrollerModalLayoutCleanup();
    const apply = () => applyAutoscrollerModalLayout(modalRef, contentRoot, getAutoscrollerModalDimensions());
    requestAnimationFrame(() => apply());
    const onResize = () => apply();
    window.addEventListener('resize', onResize);
    autoscrollerModalLayoutCleanup = () => {
      window.removeEventListener('resize', onResize);
    };
  }

  function showAutoscrollerModal() {
    injectAutoscrollerButtonStyles();
    clearAutoscrollerModalLayoutCleanup();
    
    for (let i = 0; i < 2; i++) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, which: 27, bubbles: true }));
    }
    setTimeout(() => {
      let lastStatusMessage = '';
      const contentDiv = DOMUtils.createElement('div', 'autoscroller-modal-root', {
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'row',
        gap: '8px',
        flex: '1 1 0',
        minHeight: '0',
        minWidth: '0'
      });
      
      // Load saved state first
      loadStateFromStorage();
      
      selectedCreatures = Array.from(new Set(selectedCreatures)).filter((c) => !isExcludedFromAutoscrollPicker(c));
      
      // Only reset autoscroll state, not the configuration
      autoscrollStats = {
        totalScrolls: 0,
        successfulSummons: 0,
        targetCreatures: new Set(),
        foundCreatures: new Map(),
        soldMonsters: 0,
        soldGold: 0,
        squeezedMonsters: 0,
        squeezedDust: 0,
        shinyCount: 0,
        foundShinies: []
      };
      
      // Reset rate limiting state
      pendingOps.clear();
      lastApiCall = 0;
      
      if (rateLimitedInterval) {
        clearInterval(rateLimitedInterval);
        rateLimitedInterval = null;
      }
      
      // Reset error state
      resetErrorState();
      
      // Clear API queue
      clearApiQueue();
      
      function render(statusMessage) {
        if (typeof statusMessage === 'string') {
          lastStatusMessage = statusMessage;
        }
        
        contentDiv.innerHTML = '';
        
        const col1 = DOMUtils.createModalColumn(`${AUTOSCROLLER_MODAL_CONFIG.col1Width}px`, 'autoscroller-modal-col1');

        const pickerCreatures = getAutoscrollPickerCreatures();
        const creaturesBox = createCreatureIconPicker({
          title: t('mods.autoscroller.sectionCreatures'),
          creatures: pickerCreatures,
          selectedCreatures,
          onToggleCreature: (creatureName, isSelected) => {
            if (isSelected) {
              if (!selectedCreatures.includes(creatureName)) {
                selectedCreatures.push(creatureName);
                selectedCreatures.sort();
              }
            } else {
              selectedCreatures = selectedCreatures.filter((c) => c !== creatureName);
            }
            saveStateToStorage();
            if (window.AutoscrollerRenderSelectedCreatures) {
              window.AutoscrollerRenderSelectedCreatures();
            }
            if (window.updateAutoscrollButtonAppearance) {
              window.updateAutoscrollButtonAppearance();
            }
            updateSelectedScrollTierBorder();
          }
        });
        creaturesBox.style.flex = '1 1 0';
        creaturesBox.style.minHeight = '0';

        col1.appendChild(creaturesBox);
        
        const col2 = createBox({
          title: t('mods.autoscroller.sectionRules'),
          content: getRulesColumn()
        });
        col2.classList.add('autoscroller-modal-col2');
        DOMUtils.applyModalColumnStyles(col2, `${AUTOSCROLLER_MODAL_CONFIG.col2Width}px`);
        col2.querySelector('.column-content-wrapper')?.classList.add('ba-scroll-native');
        
        const col3 = createBox({
          title: t('mods.autoscroller.sectionAutoscrolling'),
          content: getAutoscrollingColumn()
        });
        col3.classList.add('autoscroller-modal-col3');
        DOMUtils.applyModalColumnStyles(col3, `${AUTOSCROLLER_MODAL_CONFIG.col3Width}px`);
        
        contentDiv.appendChild(col1);
        contentDiv.appendChild(col2);
        contentDiv.appendChild(col3);

        if (activeAutoscrollerModal) {
          applyAutoscrollerModalLayout(activeAutoscrollerModal, contentDiv, getAutoscrollerModalDimensions());
        }
      }
      
      function getRulesColumn() {
        const div = document.createElement('div');
        div.style.padding = '6px 8px';
        div.style.display = 'flex';
        div.style.flexDirection = 'column';
        div.style.gap = '4px';
        div.style.flex = '1 0 auto';
        div.style.boxSizing = 'border-box';

        // Titled group (game inset frame), same structure as the other panels' sections
        const makeSection = (titleKey) => {
          const section = document.createElement('div');
          section.style.cssText = 'box-sizing:border-box;display:flex;flex-direction:column;gap:10px;';
          if (div.childElementCount) {
            const divider = document.createElement('div');
            divider.className = 'separator my-2.5';
            divider.setAttribute('role', 'none');
            divider.style.margin = '8px 0';
            div.appendChild(divider);
          }
          const heading = document.createElement('div');
          heading.textContent = t(titleKey);
          heading.style.cssText = 'color:#ffe066;text-align:center;';
          section.appendChild(heading);
          div.appendChild(section);
          return section;
        };
        const stopSection = makeSection('mods.autoscroller.sectionStop');
        const optionsSection = makeSection('mods.autoscroller.sectionOptions');

        // One grid per section with the same columns (checkbox | label | field | unit/info), so every
        // field lines up in one column across rows and sections.
        const makeGrid = (section) => {
          const grid = document.createElement('div');
          grid.style.cssText = 'display:grid;grid-template-columns:16px minmax(0,1fr) 54px 34px;column-gap:6px;row-gap:8px;align-items:center;';
          section.appendChild(grid);
          return grid;
        };
        const gridCell = (grid, node, span) => {
          const cell = node || document.createElement('span');
          if (span) cell.style.gridColumn = span;
          grid.appendChild(cell);
          return cell;
        };
        const stopGrid = makeGrid(stopSection);
        const optionsGrid = makeGrid(optionsSection);
        const fitField = (input) => {
          input.style.width = '100%';
          input.style.height = '20px';
        };
        
        const totalCheckbox = DOMUtils.createCheckbox();
        totalCheckbox.type = 'checkbox';
        totalCheckbox.id = 'total-creatures-checkbox';
        totalCheckbox.checked = stopConditions.useTotalCreatures !== false; // Preserve state, default to true
        
        const totalLabel = document.createElement('label');
        totalLabel.htmlFor = 'total-creatures-checkbox';
        totalLabel.textContent = t('mods.autoscroller.collectTotal');
        StyleUtils.applyLabelStyles(totalLabel);
        totalLabel.style.cursor = 'pointer';
        
        const totalInput = DOMUtils.createInput('number');
        fitField(totalInput);
        totalInput.id = 'total-creatures-input';
        totalInput.min = '1';
        totalInput.value = stopConditions.totalCreaturesTarget || '15';
        totalInput.disabled = !stopConditions.useTotalCreatures;
        
        gridCell(stopGrid, totalCheckbox);
        gridCell(stopGrid, totalLabel);
        gridCell(stopGrid, totalInput);
        gridCell(stopGrid);
        
        const tierCheckbox = DOMUtils.createCheckbox();
        tierCheckbox.type = 'checkbox';
        tierCheckbox.id = 'tier-system-checkbox';
        tierCheckbox.checked = stopConditions.useTierSystem === true; // Preserve state, default to false
        
        const tierLabel = document.createElement('label');
        tierLabel.htmlFor = 'tier-system-checkbox';
        tierLabel.textContent = t('mods.autoscroller.collectByTier');
        StyleUtils.applyLabelStyles(tierLabel);
        tierLabel.style.cursor = 'pointer';
        
        gridCell(stopGrid, tierCheckbox);
        gridCell(stopGrid, tierLabel, '2 / 5');
        
        const rarities = [
          { name: 'grey', color: '#888888' },
          { name: 'green', color: '#4ade80' },
          { name: 'blue', color: '#60a5fa' },
          { name: 'purple', color: '#a78bfa' },
          { name: 'yellow', color: '#fbbf24' }
        ];
        
        const tierInputs = [];
        
        rarities.forEach((rarity, index) => {
          const input = DOMUtils.createInput('number');
          fitField(input);
          input.classList.add('tier-input');
          input.min = '0';
          const defaultValues = [0, 5, 4, 3, 2];
          input.value = stopConditions.tierTargets[index] || defaultValues[index];
          
          const creatureText = document.createElement('span');
          creatureText.textContent = `${rarity.name} creatures.`;
          creatureText.style.color = rarity.color;
          creatureText.style.whiteSpace = 'nowrap';
          
          gridCell(stopGrid);
          gridCell(stopGrid, creatureText);
          gridCell(stopGrid, input);
          gridCell(stopGrid);
          tierInputs.push(input);
        });
        
        
        totalCheckbox.addEventListener('change', () => {
          if (totalCheckbox.checked) {
            tierCheckbox.checked = false;
            totalInput.disabled = false;
            tierInputs.forEach(input => input.disabled = true);
            stopConditions.useTotalCreatures = true;
            stopConditions.useTierSystem = false;
          } else {
            if (!tierCheckbox.checked) {
              totalCheckbox.checked = true;
              return;
            }
            totalInput.disabled = true;
          }
          saveStateToStorage();
        });
        
        tierCheckbox.addEventListener('change', () => {
          if (tierCheckbox.checked) {
            totalCheckbox.checked = false;
            totalInput.disabled = true;
            tierInputs.forEach(input => input.disabled = false);
            stopConditions.useTotalCreatures = false;
            stopConditions.useTierSystem = true;
          } else {
            if (!totalCheckbox.checked) {
              tierCheckbox.checked = true;
              return;
            }
            tierInputs.forEach(input => input.disabled = true);
          }
          saveStateToStorage();
        });
        
        totalInput.addEventListener('change', () => {
          stopConditions.totalCreaturesTarget = parseInt(totalInput.value) || 15;
          saveStateToStorage();
          if (window.AutoscrollerRenderSelectedCreatures) {
            window.AutoscrollerRenderSelectedCreatures();
          }
        });
        
        tierInputs.forEach((input, index) => {
          input.addEventListener('change', () => {
            stopConditions.tierTargets[index] = parseInt(input.value) || 0;
            saveStateToStorage();
            if (window.AutoscrollerRenderSelectedCreatures) {
              window.AutoscrollerRenderSelectedCreatures();
            }
          });
        });
        
        tierInputs.forEach(input => input.disabled = !stopConditions.useTierSystem);
        
        // Add autosell checkbox
        const autosellCheckbox = DOMUtils.createCheckbox();
        autosellCheckbox.type = 'checkbox';
        autosellCheckbox.id = 'autosell-checkbox';
        autosellCheckbox.checked = autosellNonSelected; // Use the preserved state
        
        const autosellLabel = document.createElement('label');
        autosellLabel.id = 'autoscroller-autosell-label';
        autosellLabel.htmlFor = 'autosell-checkbox';
        StyleUtils.applyLabelStyles(autosellLabel);
        autosellLabel.style.cursor = 'pointer';
        autosellLabel.style.color = '#ffcc66';
        
        const autosellWarningIcon = document.createElement('span');
        autosellWarningIcon.id = 'autoscroller-autosell-warning';
        autosellWarningIcon.replaceChildren(window.BANativeIcon.el('info', 11));
        autosellWarningIcon.style.cursor = 'help';
        autosellWarningIcon.style.color = '#ffcc66';
        
        gridCell(optionsGrid, autosellCheckbox);
        gridCell(optionsGrid, autosellLabel, '2 / 4');
        gridCell(optionsGrid, autosellWarningIcon);
        updateAutosellOptionLabel(autosellLabel, autosellWarningIcon);
        
        // Add event listener for autosell checkbox
        autosellCheckbox.addEventListener('change', () => {
          autosellNonSelected = autosellCheckbox.checked;
          saveStateToStorage();
          updateAutosellOptionLabel();
          if (window.updateAutoscrollButtonAppearance) {
            window.updateAutoscrollButtonAppearance();
          }
        });
        
        const speedLabel = document.createElement('span');
        speedLabel.textContent = t('mods.autoscroller.speedLabel');
        StyleUtils.applyLabelStyles(speedLabel);
        gridCell(optionsGrid, speedLabel, '1 / 3');
        
        const speedInput = DOMUtils.createInput('number');
        fitField(speedInput);
        speedInput.id = 'autoscroll-speed-input';
        speedInput.min = '100';
        speedInput.max = '2000';
        speedInput.step = '100';
        speedInput.value = userDefinedSpeed;
        speedInput.onchange = () => {
          userDefinedSpeed = Math.max(100, Math.min(2000, parseInt(speedInput.value) || 400));
          speedInput.value = userDefinedSpeed;
          saveStateToStorage();
          
          speedInput.setAttribute('aria-invalid', String(userDefinedSpeed < 400));
        };
        
        // Set initial color based on default speed
        speedInput.setAttribute('aria-invalid', String(userDefinedSpeed < 400));
        gridCell(optionsGrid, speedInput);
        
        const speedUnit = document.createElement('span');
        speedUnit.textContent = 'ms';
        StyleUtils.applyThemeColor(speedUnit, 'white');
        const speedEnd = document.createElement('span');
        speedEnd.style.cssText = 'display:flex;align-items:center;gap:4px;';
        speedEnd.appendChild(speedUnit);
        
        // Add info tooltip after "ms"
        const speedTooltip = DOMUtils.createElement('span', '', {
          cursor: 'help'
        });
        speedTooltip.replaceChildren(window.BANativeIcon.el('info', 11));
        speedTooltip.title = t('common.rateLimitTooltip');
        speedEnd.appendChild(speedTooltip);
        gridCell(optionsGrid, speedEnd);
        
        // Scroll Limit section
        const scrollLimitLabel = document.createElement('span');
        scrollLimitLabel.textContent = t('mods.autoscroller.scrollLimitLabel');
        StyleUtils.applyLabelStyles(scrollLimitLabel);
        gridCell(optionsGrid, scrollLimitLabel, '1 / 3');
        
        const scrollLimitInput = DOMUtils.createInput('number');
        fitField(scrollLimitInput);
        scrollLimitInput.id = 'scroll-limit-input';
        scrollLimitInput.min = '0';
        scrollLimitInput.max = '999';
        scrollLimitInput.value = scrollLimit || '0';
        scrollLimitInput.onchange = () => {
          scrollLimit = Math.max(0, Math.min(999, parseInt(scrollLimitInput.value) || 0));
          scrollLimitInput.value = scrollLimit;
          saveStateToStorage();
        };
        gridCell(optionsGrid, scrollLimitInput);
        
        const scrollLimitHint = document.createElement('span');
        scrollLimitHint.style.cursor = 'help';
        scrollLimitHint.replaceChildren(window.BANativeIcon.el('info', 11));
        scrollLimitHint.title = t('mods.autoscroller.scrollLimitTooltip');
        gridCell(optionsGrid, scrollLimitHint);
        
        
        return div;
      }
      
      function getAutoscrollingColumn() {
        const div = document.createElement('div');
        div.style.display = 'flex';
        div.style.flexDirection = 'column';
        div.style.height = '100%';
        div.style.gap = '0';
        
        const summonScrollsRow = getSummonScrollManipulatorsRow();
        summonScrollsRow.style.flex = '0 0 15%';
        summonScrollsRow.style.minHeight = '0';
        
        const separator1 = document.createElement('div');
        separator1.className = 'separator my-2.5';
        separator1.setAttribute('role', 'none');
        separator1.style.margin = '6px 0';
        separator1.style.setProperty('width', 'calc(100% - 8px)', 'important');
        separator1.style.alignSelf = 'center';
        
        const controlsRow = document.createElement('div');
        controlsRow.style.flex = '0 0 40%';
        controlsRow.style.minHeight = '0';
        controlsRow.style.display = 'flex';
        controlsRow.style.flexDirection = 'column';
        controlsRow.style.padding = '8px';
        controlsRow.style.overflow = 'hidden';
        
        // Title
        const title = document.createElement('h3');
        title.textContent = t('mods.autoscroller.selectedCreaturesTitle');
        title.style.margin = '0 0 8px 0';
        title.style.padding = '0';
        title.style.fontSize = '14px';
        title.style.color = 'rgb(255, 255, 255)';
        title.style.textAlign = 'center';
        controlsRow.appendChild(title);
        
        const gridContainer = document.createElement('div');
        gridContainer.style.padding = '4px 14px 4px 0';
        gridContainer.style.boxSizing = 'border-box';
        
        function renderSelectedCreatures() {
          gridContainer.innerHTML = '';
          
          if (selectedCreatures.length === 0) {
            const emptyMsg = document.createElement('div');
            emptyMsg.textContent = t('mods.autoscroller.noCreaturesSelected');
            emptyMsg.style.textAlign = 'center';
            emptyMsg.style.color = '#A9B0BC';
            emptyMsg.style.padding = '20px 0';
            gridContainer.appendChild(emptyMsg);
            return;
          }
          
          selectedCreatures.forEach(creatureName => {
            const creatureRow = document.createElement('div');
            creatureRow.style.display = 'grid';
            creatureRow.style.gridTemplateColumns = '14px 26px minmax(0, 1fr) repeat(5, 22px)';
            creatureRow.style.gap = '1px';
            creatureRow.style.padding = '2px 4px';
            creatureRow.style.alignItems = 'center';
            creatureRow.style.background = 'rgba(255,255,255,0.04)';
            creatureRow.style.marginBottom = '1px';
            creatureRow.style.width = '100%';
            creatureRow.style.maxWidth = '100%';
            
            const gameState = cachedPlayerState?.context;
            const monsters = gameState?.monsters || [];
            
            const creatureMonsters = filterOwnedForDisplayCreature(creatureName, monsters);

            const totalCount = creatureMonsters.length;
            
            const tierCounts = [0, 0, 0, 0, 0];
            creatureMonsters.forEach(monster => {
              const tier = calculateTierFromStats(monster);
              tierCounts[tier - 1]++;
            });
            
            // Note: tierCounts already includes all monsters in inventory, including those added during this session
            // No need to add autoscrollCount again as it would double-count
            
            let targetReached = false;
            
            if (stopConditions.useTotalCreatures) {
              targetReached = totalCount >= stopConditions.totalCreaturesTarget;
            } else if (stopConditions.useTierSystem) {
              let allTierTargetsMet = true;
              for (let tier = 0; tier < 5; tier++) {
                const tierTarget = stopConditions.tierTargets[tier];
                if (tierTarget > 0 && tierCounts[tier] < tierTarget) {
                  allTierTargetsMet = false;
                  break;
                }
              }
              targetReached = allTierTargetsMet;
            }
            
            const markerCell = document.createElement('div');
            markerCell.style.display = 'flex';
            markerCell.style.justifyContent = 'center';
            markerCell.style.alignItems = 'center';
            markerCell.style.width = '16px';
            markerCell.style.height = '14px';
            
            if (targetReached) {
              markerCell.innerHTML = `
                <svg width="14" height="14" viewBox="0 0 18 18" fill="none" style="vertical-align:middle;display:inline-block;">
                  <path d="M4 9.5L8 13L14 6" stroke="#28c76f" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>`;
              markerCell.title = t('mods.autoscroller.targetReachedMarker');
            } else {
              markerCell.innerHTML = '';
              markerCell.title = '';
            }
            creatureRow.appendChild(markerCell);
            
            const totalCell = document.createElement('div');
            totalCell.textContent = totalCount;
            totalCell.style.color = 'rgb(255, 255, 255)';
            totalCell.style.textAlign = 'center';
            creatureRow.appendChild(totalCell);
            
            const nameCell = document.createElement('div');
            nameCell.textContent = creatureName;
            nameCell.style.color = 'rgb(230, 215, 176)';
            nameCell.style.textAlign = 'left';
            nameCell.style.overflow = 'hidden';
            nameCell.style.textOverflow = 'ellipsis';
            nameCell.style.whiteSpace = 'nowrap';
            creatureRow.appendChild(nameCell);
            
            const tierColors = ['#888888', '#4ade80', '#60a5fa', '#a78bfa', '#fbbf24'];
            tierCounts.forEach((count, index) => {
              const countCell = document.createElement('div');
              countCell.textContent = count;
              countCell.style.color = tierColors[index];
              countCell.style.textAlign = 'center';
              creatureRow.appendChild(countCell);
            });
            
            gridContainer.appendChild(creatureRow);
          });
                  }
          
          renderSelectedCreatures();
          
          window.AutoscrollerRenderSelectedCreatures = renderSelectedCreatures;
        
        const gridScroll = window.BAPanelStyle.scrollArea(gridContainer);
        gridScroll.style.flex = '1 1 0';
        gridScroll.style.minHeight = '0';
        controlsRow.appendChild(gridScroll);
        
        const separator2 = document.createElement('div');
        separator2.className = 'separator my-2.5';
        separator2.setAttribute('role', 'none');
        separator2.style.margin = '6px 0';
        separator2.style.setProperty('width', 'calc(100% - 8px)', 'important');
        separator2.style.alignSelf = 'center';
        
        const statusRow = document.createElement('div');
        statusRow.style.flex = '0 0 20%';
        statusRow.style.minHeight = '0';
        statusRow.style.display = 'flex';
        statusRow.style.alignItems = 'center';
        statusRow.style.justifyContent = 'center';
        statusRow.style.padding = '4px';
        statusRow.style.overflowY = 'auto'; // a long message (limit + shinies + sold) scrolls instead of spilling out
        statusRow.style.color = 'rgb(230, 215, 176)';
        statusRow.style.textAlign = 'center';
        
        // Status text
        const statusText = document.createElement('div');
        statusText.textContent = t('mods.autoscroller.ready');
        statusText.id = 'autoscroll-status';
        statusText.className = 'pixel-font-14';
        statusText.style.whiteSpace = 'pre-line'; // Allow line breaks with \n
        statusText.style.lineHeight = '1.5';
        statusText.style.margin = 'auto'; // centred, but never cut off at the top when it overflows
        statusRow.appendChild(statusText);
        
        const buttonRow = document.createElement('div');
        buttonRow.style.flex = '0 0 15%';
        buttonRow.style.minHeight = '0';
        buttonRow.style.display = 'flex';
        buttonRow.style.alignItems = 'center';
        buttonRow.style.justifyContent = 'center';
        buttonRow.style.padding = '10px';
        
        const buttonWrapper = document.createElement('div');
        buttonWrapper.style.display = 'flex';
        buttonWrapper.style.flexDirection = 'row';
        buttonWrapper.style.gap = '8px';
        buttonWrapper.style.alignItems = 'center';
        
        const autoscrollBtn = document.createElement('button');
        autoscrollBtn.className = 'autoscroller-btn ' + window.BAPanelStyle.classes.buttonPrimary;
        autoscrollBtn.style.width = '140px'; // Compact width for short hunt label
        autoscrollBtn.style.margin = '0 4px';
        autoscrollBtn.style.boxSizing = 'border-box';
        autoscrollBtn.style.setProperty('min-width', '140px', 'important'); // Ensure consistent width
        
        // Helper functions for button state management
        const showButtonError = (errorMessage, duration = 2000) => {
          const originalNodes = Array.from(autoscrollBtn.childNodes);
          autoscrollBtn.textContent = errorMessage;
          setTimeout(() => autoscrollBtn.replaceChildren(...originalNodes), duration);
        };

        // Function to update button appearance based on conditions
        const updateButtonAppearance = () => {
          updateAutosellOptionLabel();
          if (isShinyHuntMode()) {
            // Create late-game hunt button with protected-creature icons
            // One nowrap row, so the icons never become separate flex items of the button
            const huntLabel = document.createElement('span');
            huntLabel.style.cssText = 'display:inline-flex;align-items:center;gap:4px;white-space:nowrap;';
            huntLabel.append(
              window.BANativeIcon.el('shiny-star', 10),
              window.BANativeIcon.el('star-tier-5', 10),
              document.createTextNode('Hunt'),
              window.BANativeIcon.el('star-tier-6', 10),
              window.BANativeIcon.el('shiny-star', 10)
            );
            autoscrollBtn.replaceChildren(huntLabel);
            autoscrollBtn.style.removeProperty('background');
            autoscrollBtn.style.removeProperty('background-size');
            autoscrollBtn.style.removeProperty('animation');
            autoscrollBtn.style.removeProperty('color');
            autoscrollBtn.style.removeProperty('text-shadow');
          } else {
            autoscrollBtn.textContent = t('mods.autoscroller.autoscrollButton');
            autoscrollBtn.style.removeProperty('background');
            autoscrollBtn.style.removeProperty('background-size');
            autoscrollBtn.style.removeProperty('animation');
            autoscrollBtn.style.removeProperty('color');
            autoscrollBtn.style.removeProperty('text-shadow');
          }
        };
        
        // Initial button appearance
        updateButtonAppearance();
        
        // Store the update function globally so it can be called when conditions change
        window.updateAutoscrollButtonAppearance = updateButtonAppearance;
        
        buttonWrapper.appendChild(autoscrollBtn);
        
        const stopBtn = document.createElement('button');
        stopBtn.textContent = t('common.reset');
        stopBtn.className = 'autoscroller-btn ' + window.BAPanelStyle.classes.button; // red while it reads Stop
        stopBtn.style.setProperty('width', '60px', 'important');
        stopBtn.style.setProperty('min-width', '60px', 'important');
        stopBtn.style.setProperty('max-width', '60px', 'important');
        stopBtn.style.margin = '0 4px';
        stopBtn.style.boxSizing = 'border-box';
        buttonWrapper.appendChild(stopBtn);
        
        let startQueued = false;
        const handleAutoscrollClick = async () => {
          if (!autoscrolling) {
            // Just stopped: let the old run finish its last request before starting a new one
            if (activeRun) {
              if (startQueued) return;
              startQueued = true;
              await activeRun;
              startQueued = false;
              if (autoscrolling || !autoscrollBtn.isConnected) return;
            }
            
            // Start autoscroll
            // Check if creatures need to be selected (skip for shiny hunt mode)
            if (selectedCreatures.length === 0 && !isShinyHuntMode()) {
              showButtonError(t('mods.autoscroller.selectCreaturesFirst'));
              return;
            }
            
            const playerContext = cachedPlayerState?.context;
            const inventory = playerContext?.inventory || {};
            const scrollKey = `summonScroll${selectedScrollTier}`;
            const availableScrolls = inventory[scrollKey] || 0;
            
            if (availableScrolls <= 0) {
              showButtonError(t('mods.autoscroller.noScrolls'));
              return;
            }
            
            if (stopConditions.useTotalCreatures) {
              if (stopConditions.totalCreaturesTarget <= 0) {
                showButtonError(t('mods.autoscroller.setTarget'));
                return;
              }
            } else if (stopConditions.useTierSystem) {
              const hasValidTarget = stopConditions.tierTargets.some(target => target > 0);
              if (!hasValidTarget) {
                showButtonError(t('mods.autoscroller.setTierTargets'));
                return;
              }
            } else {
              showButtonError(t('mods.autoscroller.selectRule'));
              return;
            }
            
            autoscrolling = true;
            autoscrollBtn.textContent = t('mods.autoscroller.autoscrolling');
            stopBtn.textContent = t('common.stop');
            stopBtn.className = 'autoscroller-btn ' + window.BAPanelStyle.classes.buttonDanger;
            autoscrollBtn.style.display = 'none';
            stopBtn.style.display = 'inline-flex';
            
            // Maintain scroll tier border
            updateSelectedScrollTierBorder();
            
            activeRun = startAutoscroll()
              .catch((error) => console.error('[Autoscroller] Autoscroll run failed:', error))
              .finally(() => { activeRun = null; });
          }
        };
        
        const handleStopClick = () => {
          if (autoscrolling) {
            if (rateLimitedInterval) {
              clearInterval(rateLimitedInterval);
              rateLimitedInterval = null;
            }
            stopAutoscroll();
          } else {
            resetAutoscrollState();
            localStorage.removeItem('autoscroller_state');
            selectedCreatures = selectedCreatures.filter((c) => !isExcludedFromAutoscrollPicker(c));
            lastStatusMessage = '';
            render();
            if (window.AutoscrollerRenderSelectedCreatures) {
              window.AutoscrollerRenderSelectedCreatures();
            }
            if (window.updateAutoscrollButtonAppearance) {
              window.updateAutoscrollButtonAppearance();
            }
            updateSelectedScrollTierBorder();
          }
        };
        
        // Add event listeners with tracking
        eventHandlers.add(autoscrollBtn, 'click', handleAutoscrollClick);
        eventHandlers.add(stopBtn, 'click', handleStopClick);
        
        buttonRow.appendChild(buttonWrapper);
        
        div.appendChild(summonScrollsRow);
        div.appendChild(separator1);
        div.appendChild(controlsRow);
        div.appendChild(separator2);
        div.appendChild(statusRow);
        div.appendChild(buttonRow);
        return div;
      }
      
      function getSummonScrollManipulatorsRow() {
        const playerContext = cachedPlayerState?.context;
        const inventory = playerContext?.inventory || {};
        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.flexDirection = 'row';
        row.style.alignItems = 'center';
        row.style.justifyContent = 'center';
        row.style.gap = '8px';
        row.style.marginTop = '4px';
        row.style.height = '50%';
        row.style.flex = '0 0 50%';
        
        for (let i = 1; i <= 5; i++) {
          const key = `summonScroll${i}`;
          const count = inventory[key] || 0;
          
          const wrapper = document.createElement('div');
          wrapper.style.display = 'flex';
          wrapper.style.flexDirection = 'column';
          wrapper.style.alignItems = 'center';
          wrapper.style.justifyContent = 'flex-start';
          
          const btn = document.createElement('button');
          btn.className = 'focus-style-visible active:opacity-70 autoscroller-scroll-button';
          btn.setAttribute('data-state', i === selectedScrollTier ? 'selected' : 'closed'); // Use selectedScrollTier
          btn.style.background = 'none';
          btn.style.border = 'none';
          btn.style.padding = '0';
          btn.style.margin = '0';
          btn.style.cursor = 'pointer';
          const handleScrollTierClick = () => {
            const currentState = btn.getAttribute('data-state');
            
            if (currentState === 'selected') {
              return;
            }
            
            // Clear all button states and borders
            const allButtons = row.querySelectorAll('button');
            allButtons.forEach(otherBtn => {
              otherBtn.setAttribute('data-state', 'closed');
              const otherSlot = otherBtn.querySelector('.container-slot');
              if (otherSlot) {
                otherSlot.style.boxShadow = 'none';
                otherSlot.style.borderRadius = '0';
              }
            });
            
            // Set this button as selected
            btn.setAttribute('data-state', 'selected');
            selectedScrollTier = i;
            saveStateToStorage();
            
            const slot = btn.querySelector('.container-slot');
            if (slot) {
              slot.style.boxShadow = '0 0 0 2px #00ff00';
              slot.style.borderRadius = '0';
            }
            
            // Update button appearance when scroll tier changes
            if (window.updateAutoscrollButtonAppearance) {
              window.updateAutoscrollButtonAppearance();
            }
          };
          
          eventHandlers.add(btn, 'click', handleScrollTierClick);
          
          // Container slot
          const slot = document.createElement('div');
          slot.setAttribute('data-hoverable', 'true');
          slot.setAttribute('data-highlighted', 'false');
          slot.setAttribute('data-disabled', 'false');
          slot.className = "container-slot surface-darker data-[disabled='true']:dithered data-[highlighted='true']:unset-border-image data-[hoverable='true']:hover:unset-border-image";
          slot.style.overflow = 'visible';
          
          // Rarity border
          const rarityDiv = document.createElement('div');
          rarityDiv.className = 'has-rarity relative grid h-full place-items-center';
          rarityDiv.setAttribute('data-rarity', String(i)); // 1-5 for rarity
          
          // Summon scroll image
          const img = document.createElement('img');
          img.alt = `summon scroll ${i}`;
          img.className = 'pixelated';
          img.width = '32';
          img.height = '32';
          img.src = `https://bestiaryarena.com/assets/icons/summonscroll${i}.png`;
          
          rarityDiv.appendChild(img);
          slot.appendChild(rarityDiv);
          btn.appendChild(slot);
          
          if (i === selectedScrollTier) {
            slot.style.boxShadow = '0 0 0 2px #00ff00';
            slot.style.borderRadius = '0';
          }
          
          wrapper.appendChild(btn);
          
          const countBelow = document.createElement('span');
          countBelow.style.display = 'block';
          countBelow.style.textAlign = 'center';
          countBelow.style.fontSize = '12px';
          countBelow.style.marginTop = '4px';
          countBelow.setAttribute('translate', 'no');
          if (count === 0) {
            countBelow.textContent = '0';
            countBelow.style.color = '#888';
          } else {
            countBelow.textContent = formatItemCount(count);
            countBelow.style.color = '#fff';
          }
          wrapper.appendChild(countBelow);
          
          row.appendChild(wrapper);
        }
        return row;
      }
      
      render();
      
      // Update summon scroll counts to reflect current inventory
      setTimeout(() => {
        updateSummonScrollCounts();
        updateSelectedScrollTierBorder();
        updateAutosellOptionLabel();
        if (window.updateAutoscrollButtonAppearance) {
          window.updateAutoscrollButtonAppearance();
        }
      }, 100);
      
      const modalDimensions = getAutoscrollerModalDimensions();
      activeAutoscrollerModal = api.ui.components.createModal({
        title: 'Auto Scroller',
        width: modalDimensions.width,
        height: modalDimensions.height,
        content: contentDiv,
        buttons: [{ text: t('common.close'), primary: true }],
        onClose: () => {
          clearAutoscrollerModalLayoutCleanup();
          activeAutoscrollerModal = null;
          // Force stop autoscrolling when modal is closed
          if (autoscrolling) {
            autoscrolling = false; // Force stop the loop
            stopAutoscroll();
          }
          
          // Update coordination system state
          if (window.ModCoordination) {
            window.ModCoordination.updateModState('Autoscroller', { active: false });
          }
          
          // Clear modal cache since modal is closing
          DOM_ELEMENTS.modal = null;
          
          // Save state before resetting
          saveStateToStorage();
          resetAutoscrollState();
        }
      });

      const originalClose = activeAutoscrollerModal?.close?.bind(activeAutoscrollerModal);
      if (originalClose) {
        activeAutoscrollerModal.close = () => {
          clearAutoscrollerModalLayoutCleanup();
          originalClose();
        };
      }

      setupAutoscrollerModalResponsiveLayout(activeAutoscrollerModal, contentDiv);

      setTimeout(() => {
        // Add rainbow animation CSS
        const style = document.createElement('style');
        style.textContent = `
          @keyframes rainbow {
            0% { background-position: 0% 50%; }
            50% { background-position: 100% 50%; }
            100% { background-position: 0% 50%; }
          }
        `;
        document.head.appendChild(style);
      }, 0);
    }, 50);
  }

// =======================
// MODULE 8: Inventory Integration & Button Management
// =======================
  // Optimized inventory observer with debouncing and filtering
  let inventoryObserver = null;
  let buttonCheckInterval = null;
  let lastButtonCheck = 0;
  let failedAttempts = 0;
  let hasLoggedInventoryNotFound = false;
  let observerDebounceTimeout = null;
  let buttonRetryTimeout = null;
  let reinjectEventHandler = null;
  const BUTTON_RETRY_MAX = 10;
  const BUTTON_RETRY_DELAY = 50;
  const BUTTON_CHECK_INTERVAL = 1000;
  const BUTTON_CHECK_TIMEOUT = 10000;
  const LOG_AFTER_ATTEMPTS = 3;

  function observeInventory() {
    if (inventoryObserver) {
      try { inventoryObserver.disconnect(); } catch (e) {}
      inventoryObserver = null;
    }
    
    if (buttonCheckInterval) {
      clearInterval(buttonCheckInterval);
      buttonCheckInterval = null;
    }
    
    if (buttonRetryTimeout) {
      clearTimeout(buttonRetryTimeout);
      buttonRetryTimeout = null;
    }
    
    if (observerDebounceTimeout) {
      clearTimeout(observerDebounceTimeout);
      observerDebounceTimeout = null;
    }
    
    lastButtonCheck = Date.now();
    buttonCheckInterval = setInterval(() => {
      const now = Date.now();
      if (now - lastButtonCheck > BUTTON_CHECK_TIMEOUT) {
        clearInterval(buttonCheckInterval);
        buttonCheckInterval = null;
        return;
      }
      
      // Clear caches and add button
      clearCachesAndAddButton();
    }, BUTTON_CHECK_INTERVAL);
    
    // No throttle: the filter is a cheap added-node scan, and a throttled/debounced add
    // made the backpack button appear noticeably after the inventory opened.
    inventoryObserver = new MutationObserver((mutations) => {
      processInventoryMutations(mutations);
    });
    
    inventoryObserver.observe(document.body, { 
      childList: true, 
      subtree: true, ignoreBoardChurn: true,
      attributes: false,
      characterData: false
    });
    
    addAutoscrollerButton();
  }
  
  // Process inventory mutations with optimized filtering
  function processInventoryMutations(mutations) {
    let shouldCheck = false;
    
    // Use a more efficient mutation filter
    for (const mutation of mutations) {
      // Skip if no added nodes
      if (mutation.addedNodes.length === 0) continue;
      
      // Check if any added node is relevant
      for (const node of mutation.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          // Use more specific checks to reduce false positives
          if (node.classList?.contains('container-inventory-4') ||
              (node.querySelector && (
                node.querySelector('.container-inventory-4') ||
                node.querySelector('button.focus-style-visible')
              ))) {
            shouldCheck = true;
            break;
          }
        }
      }
      
      if (shouldCheck) break;
    }
    
    if (shouldCheck) {
      clearCachesAndAddButton();
    }
  }
  
  // Centralized cache clearing and button adding
  function clearCachesAndAddButton(retry = 0) {
    if (buttonRetryTimeout) {
      clearTimeout(buttonRetryTimeout);
      buttonRetryTimeout = null;
    }
    DOMCache.clearInventoryCache();
    DOM_ELEMENTS.clear();
    const added = addAutoscrollerButton();
    if (!added && retry < BUTTON_RETRY_MAX) {
      buttonRetryTimeout = setTimeout(() => {
        clearCachesAndAddButton(retry + 1);
      }, BUTTON_RETRY_DELAY);
    }
  }

  function requestAutoscrollerButtonReinject(source = 'unknown') {
    const hadButton = Boolean(document.querySelector('.autoscroller-inventory-button'));
    clearCachesAndAddButton();
    const hasButtonNow = Boolean(document.querySelector('.autoscroller-inventory-button'));
    console.log('[Autoscroller] Reinjection request processed', { source, hadButton, hasButtonNow });
    return hasButtonNow;
  }
  
  function addAutoscrollerButton() {
    if (document.querySelector('.autoscroller-inventory-button')) {
      failedAttempts = 0;
      hasLoggedInventoryNotFound = false;
      return true;
    }
    
    // Clear DOM cache when attempting to add button to ensure fresh lookups
    DOM_ELEMENTS.clear();
    
    // Check if we're on the inventory page
    const isOnInventoryPage = document.querySelector('.container-inventory-4') || 
                             document.querySelector('[data-page="inventory"]') ||
                             window.location.pathname.includes('inventory');
    
    if (!isOnInventoryPage) {
      return false; // Don't try to add button if not on inventory page
    }
    
    let inventoryContainer = getInventoryContainer();
    if (!inventoryContainer) {
      inventoryContainer = document.querySelector('.container-inventory-4');
    }
    
    if (!inventoryContainer) {
      failedAttempts++;
      if (failedAttempts >= LOG_AFTER_ATTEMPTS && !hasLoggedInventoryNotFound) {
        hasLoggedInventoryNotFound = true;
      }
      return false;
    }
    
    let summonScrollButtons = getSummonScrollButtons();
    
    if (!summonScrollButtons || summonScrollButtons.length === 0) {
      // Fallback: get all buttons within inventory container but filter out autoscroller buttons
      const allButtons = inventoryContainer.querySelectorAll('button.focus-style-visible.active\\:opacity-70');
      summonScrollButtons = Array.from(allButtons).filter(button => 
        !button.classList.contains('autoscroller-inventory-button') &&
        !button.classList.contains('autoscroller-scroll-button')
      );
    }
    
    if (!summonScrollButtons || summonScrollButtons.length === 0) {
      failedAttempts++;
      if (failedAttempts >= LOG_AFTER_ATTEMPTS && !hasLoggedInventoryNotFound) {
        hasLoggedInventoryNotFound = true;
      }
      return false;
    }
    
    let targetButton = null;
    
    // Look for summon scrolls in descending tier order (T6, T5, T4, T3, T2, T1)
    const tierOrder = ['summonscroll6.png', 'summonscroll5.png', 'summonscroll4.png', 'summonscroll3.png', 'summonscroll2.png', 'summonscroll1.png'];
    
    // Search through ALL buttons to find summon scrolls
    const summonScrollButtonsFound = [];
    for (let i = 0; i < summonScrollButtons.length; i++) {
      const button = summonScrollButtons[i];
      const img = button.querySelector('img');
      if (img && img.src && img.src.includes('summonscroll')) {
        summonScrollButtonsFound.push(button);
      }
    }
    
    // Additional safety check: ensure we're not in an autoplay session or other non-inventory context
    if (summonScrollButtonsFound.length === 0 && summonScrollButtons.length > 0) {
      // Check if any of the buttons are actually summon scrolls by looking for summon scroll images
      const hasActualSummonScrolls = summonScrollButtons.some(button => {
        const img = button.querySelector('img');
        return img && img.src && img.src.includes('summonscroll');
      });
      
      if (!hasActualSummonScrolls) {
        // No actual summon scrolls found, likely in wrong context (like autoplay session)
        console.log('[Autoscroller] No actual summon scrolls found in current context, skipping button addition');
        return;
      }
    }
    
    // Use the found summon scroll buttons instead of all buttons
    const buttonsToSearch = summonScrollButtonsFound.length > 0 ? summonScrollButtonsFound : summonScrollButtons;
    
    for (const tier of tierOrder) {
      for (const button of buttonsToSearch) {
        const img = button.querySelector('img');
        if (img && img.src && img.src.includes(tier)) {
          targetButton = button;
          break;
        }
      }
      if (targetButton) break;
    }
    
    if (!targetButton && summonScrollButtonsFound.length > 0) {
      const lastButton = summonScrollButtonsFound[summonScrollButtonsFound.length - 1];
      const img = lastButton.querySelector('img');
      if (img && img.src && img.src.includes('summonscroll')) {
        targetButton = lastButton;
      }
    }
    
    if (!targetButton) {
      failedAttempts++;
      if (failedAttempts >= LOG_AFTER_ATTEMPTS && !hasLoggedInventoryNotFound) {
        hasLoggedInventoryNotFound = true;
      }
      return false;
    }
    
    const autoButton = document.createElement('button');
    autoButton.className = 'focus-style-visible active:opacity-70 autoscroller-inventory-button';
    const inventoryBorderStyle = window.betterUIConfig?.inventoryBorderStyle || 'Original';
    const borderDiv = window.getInventoryBorderStyle ? window.getInventoryBorderStyle(inventoryBorderStyle) : '';
    autoButton.innerHTML = `<div data-hoverable="true" data-highlighted="false" data-disabled="false" class="container-slot surface-darker data-[disabled='true']:dithered data-[highlighted='true']:unset-border-image data-[hoverable='true']:hover:unset-border-image"><div class="relative grid h-full place-items-center">${borderDiv}<img alt="summon scroll" class="pixelated" width="32" height="32" src="https://bestiaryarena.com/assets/icons/summonscroll5.png"><div class="revert-pixel-font-spacing pointer-events-none absolute bottom-[3px] right-px flex h-2.5" style="z-index: 2;"><span class="relative" style="line-height: 1; font-size: 12px; color: #fff; font-family: 'Yalla', 'Trebuchet MS', Arial, sans-serif; letter-spacing: 0; font-weight: 600; text-shadow: -1px 0 0 #000, 1px 0 0 #000, 0 -1px 0 #000, 0 1px 0 #000; text-align: left; display: inline-block; width: 100%;" translate="no">Auto</span></div></div></div>`;
        const handleAutoButtonClick = () => { showAutoscrollerModal(); };
    eventHandlers.add(autoButton, 'click', handleAutoButtonClick);
    
    try {
      targetButton.insertAdjacentElement('afterend', autoButton);
      failedAttempts = 0;
      hasLoggedInventoryNotFound = false;
      
      if (buttonCheckInterval) {
        clearInterval(buttonCheckInterval);
        buttonCheckInterval = null;
      }
    } catch (error) {
      console.error('[Autoscroller] Error adding button:', error);
      return false;
    }
    
    return true;
  }
  
// =======================
// MODULE 9: Cleanup & Exports
// =======================
  function cleanup() {
    if (autoscrolling) {
      stopAutoscroll();
    }

    clearAutoscrollerModalLayoutCleanup();
    activeAutoscrollerModal = null;
    
    // Update coordination system state
    if (window.ModCoordination) {
      window.ModCoordination.updateModState('Autoscroller', { active: false });
      window.ModCoordination.unregisterMod('Autoscroller');
    }
    
    if (buttonCheckInterval) {
      clearInterval(buttonCheckInterval);
      buttonCheckInterval = null;
    }
    
    if (observerDebounceTimeout) {
      clearTimeout(observerDebounceTimeout);
      observerDebounceTimeout = null;
    }

    if (reinjectEventHandler) {
      try {
        window.removeEventListener('autoscroller:reinject-button', reinjectEventHandler);
      } catch (e) {
        console.warn('[Autoscroller] Error removing reinject listener:', e);
      }
      reinjectEventHandler = null;
    }
    
    failedAttempts = 0;
    hasLoggedInventoryNotFound = false;
    
    // Unsubscribe from player state
    if (playerStateSubscription) {
      try {
        playerStateSubscription.unsubscribe();
      } catch (e) {
        console.warn('[Autoscroller] Error unsubscribing from player state:', e);
      }
      playerStateSubscription = null;
      cachedPlayerState = null;
    }
    
    if (inventoryObserver) {
      try { 
        inventoryObserver.disconnect(); 
      } catch (e) {
        console.warn('[Autoscroller] Error disconnecting inventory observer:', e);
      }
      inventoryObserver = null;
    }
    
    const autoButtons = document.querySelectorAll('.autoscroller-inventory-button');
    autoButtons.forEach(btn => {
      try {
        btn.remove();
      } catch (e) {
        console.warn('[Autoscroller] Error removing button:', e);
      }
    });
    
    resetAutoscrollState();
    
    if (window.AutoscrollerRenderSelectedCreatures) {
      delete window.AutoscrollerRenderSelectedCreatures;
    }
    if (window.Autoscroller?.reinjectButton) {
      delete window.Autoscroller.reinjectButton;
    }
    
    // Clear all caches
    DOMCache.clear();
    DOM_ELEMENTS.clear(); // Clear DOM element cache
    ALL_CREATURES_CACHE = null;
    clearMonsterCaches(); // Clear monster caches
    
    // Clear API queue
    clearApiQueue();
    
    // Clean up event handlers and UI updates
    eventHandlers.cleanup();
    eventHandlers.cancelUIUpdates();
  }
  
  // =======================
  // MODULE INITIALIZATION
  // =======================
  function initializeAutoscroller() {
    console.log('[Autoscroller] initializing...');
    
    // Register with mod coordination system
    if (window.ModCoordination) {
      window.ModCoordination.registerMod('Autoscroller', {
        priority: 120,
        metadata: { description: 'Automatic scroll summoning system' }
      });
      window.ModCoordination.updateModState('Autoscroller', { enabled: true });
    }
    
    // Log database integration status
    if (window.inventoryDatabase) {
      console.log('[Autoscroller] Using centralized inventory database for scroll keys');
    } else {
      console.warn('[Autoscroller] Inventory database not found, using fallback scroll keys');
    }
    
    // Initialize modules
    resetAutoscrollState();
    DOMCache.clear();
    clearApiQueue();
    
    // Set up reactive player state subscription
    if (globalThis.state?.player) {
      playerStateSubscription = globalThis.state.player.subscribe((playerState) => {
        cachedPlayerState = playerState;
        // Automatically update scroll counts when inventory changes
        if (autoscrolling || DOM_ELEMENTS.isModalOpen()) {
          updateSummonScrollCounts();
        }
      });
      // Get initial state
      cachedPlayerState = globalThis.state.player.getSnapshot();
    }
    
    if (config.enabled) {
      observeInventory();
      if (!reinjectEventHandler) {
        reinjectEventHandler = () => requestAutoscrollerButtonReinject('custom-event');
        window.addEventListener('autoscroller:reinject-button', reinjectEventHandler);
      }
          // Initialization complete
  } else {
    // Disabled in configuration
  }
  }
  
  // Start initialization
  initializeAutoscroller();
  
  if (typeof window !== 'undefined') {
    window.Autoscroller = window.Autoscroller || {};
    window.Autoscroller.cleanup = cleanup;
    window.Autoscroller.reinjectButton = requestAutoscrollerButtonReinject;
  }

  // Assign the whole object once — a trailing `exports = {}` used to run here and
  // wipe the earlier exports.cleanup, leaving the mod with no loader-visible cleanup.
  exports = { cleanup, reinjectButton: requestAutoscrollerButtonReinject };
  
  /**
   * Retry selling monsters that failed due to rate limiting
   */
  /**
   * Update the status display with comprehensive information
   */
  function updateStatusDisplay() {
    eventHandlers.scheduleUIUpdate(() => {
      renderStatus(stopStatus);
    });
  }
})();