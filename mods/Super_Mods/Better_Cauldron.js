// Better Cauldron Mod
// This mod enhances the native cauldron table with search and filter functionality

(function() {
    'use strict';

    const t = (key) => {
        const a = (typeof api !== 'undefined' && api) ? api : window.BestiaryModAPI;
        return (a && a.i18n && typeof a.i18n.t === 'function') ? a.i18n.t(key) : key;
    };
    
    // Configuration
    const CONFIG = {
        MOD_NAME: 'Better Cauldron',
        DEBUG: true
    };
    
    // State management
    let cauldronState = {
        isInitialized: false,
        currentFilter: 'all',
        controlsAdded: false,
        originalRows: []
    };
    
    // Memory leak prevention
    let mainObserver = null;
    let closeObserver = null;
    let eventListeners = new Map();
    
    // Main functionality
    function initializeCauldronUpgrade() {
        if (cauldronState.isInitialized) {
            return;
        }
        
        
        // Set up mutation observer to watch for cauldron modal opening
        mainObserver = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                mutation.addedNodes.forEach((node) => {
                    if (node.nodeType === Node.ELEMENT_NODE) {
                        // Check if this is a cauldron modal
                        if (isCauldronModal(node)) {
                            console.debug('[Better Cauldron] Cauldron modal detected, adding controls...');
                            // Enhance right away (before paint) when the table is already rendered;
                            // otherwise wait briefly for the modal content.
                            if (node.querySelector('.widget-bottom table')) {
                                enhanceCauldronTable(node);
                            } else {
                                setTimeout(() => enhanceCauldronTable(node), 50);
                            }
                        }
                    }
                });
            });
        });
        
        mainObserver.observe(document.body, {
            childList: true,
            subtree: true
        });
        
        cauldronState.isInitialized = true;
    }
    
    // Titles/descriptions as the game renders them (EN + PT), plus the cauldron's sprite ids,
    // which match regardless of language.
    const CAULDRON_TITLES = ['Monstrous Cauldron', 'Monstruous Cauldron', 'Caldeirão Monstruoso', 'Caldeirao Monstruoso'];
    const CAULDRON_TEXTS = [
        'In the end, every thing goes to the cauldron',
        'All sold creatures go to the cauldron',
        'No final, tudo vai para o caldeirão'
    ];
    const CAULDRON_SPRITE_SELECTOR = '.sprite.item.id-43670, .sprite.item.id-43671, .sprite.item.id-43672';

    function isCauldronModal(element) {
        if (!element || !element.querySelectorAll) return false;
        // The dialog's first h2 is an empty screen-reader heading, so check every heading.
        const hasCauldronTitle = Array.from(element.querySelectorAll('h2'))
            .some(h2 => CAULDRON_TITLES.includes(h2.textContent.trim()));
        const text = element.textContent || '';
        const hasCauldronText = CAULDRON_TEXTS.some(snippet => text.includes(snippet));
        // Sprite only counts inside the cauldron's tabbed dialog (the sprite also appears elsewhere, e.g. the store).
        const hasCauldronSprite = !!element.querySelector(CAULDRON_SPRITE_SELECTOR) &&
            !!element.querySelector('[role="tablist"]');

        return hasCauldronTitle || hasCauldronText || hasCauldronSprite;
    }
    
    function enhanceCauldronTable(modalElement) {
        try {
            // Prevent duplicate enhancement
            if (cauldronState.controlsAdded) {
                console.debug('[Better Cauldron] Controls already added, skipping...');
                return;
            }
            
            const contentContainer = modalElement.querySelector('.widget-bottom');
            if (!contentContainer) {
                console.debug('[Better Cauldron] Content container not found');
                return;
            }
            
            // Check if controls already exist (equipment controls indicate both tabs were enhanced)
            if (contentContainer.querySelector('#cauldron-search-equip')) {
                console.debug('[Better Cauldron] Controls already exist in this modal');
                return;
            }
            
            // Update tooltip title to indicate Better Cauldron (green like "Better Yasir activated!")
            const tooltipTitle = modalElement.querySelector('.tooltip-prose p.text-monster');
            if (tooltipTitle) {
                tooltipTitle.textContent = t('mods.betterCauldron.activated');
                tooltipTitle.classList.add('inline');
                tooltipTitle.style.color = 'rgb(50, 205, 50)';
            }
            
            const tabPanels = contentContainer.querySelectorAll('[role="tabpanel"]');
            let creaturesTabPanel = null;
            let creaturesTable = null;
            let equipTabPanel = null;
            let equipTable = null;
            
            for (const panel of tabPanels) {
                const table = panel.querySelector('table');
                if (!table) continue;
                const isEquipment = table.querySelector('.equipment-portrait');
                if (isEquipment) {
                    equipTabPanel = panel;
                    equipTable = table;
                } else {
                    creaturesTabPanel = panel;
                    creaturesTable = table;
                }
            }
            
            // Fallback: single table (old layout or only one tab has content)
            if (!creaturesTable && !equipTable) {
                const nativeTable = contentContainer.querySelector('table');
                if (nativeTable) {
                    creaturesTable = nativeTable;
                    creaturesTabPanel = nativeTable.closest('[role="tabpanel"]');
                }
            }
            
            if (creaturesTable) {
                console.debug('[Better Cauldron] Adding controls to Creatures tab...');
                const tbody = creaturesTable.querySelector('tbody');
                if (tbody) {
                    cauldronState.originalRows = Array.from(tbody.querySelectorAll('tr'));
                }
                const controlsContainer = createControls('creatures');
                if (creaturesTabPanel && creaturesTabPanel.firstElementChild) {
                    creaturesTabPanel.insertBefore(controlsContainer, creaturesTabPanel.firstElementChild);
                } else {
                    const scrollArea = contentContainer.querySelector('[data-radix-scroll-area-viewport]');
                    if (scrollArea) {
                        scrollArea.parentNode.parentNode.insertBefore(controlsContainer, scrollArea.parentNode);
                    } else {
                        creaturesTable.parentNode.insertBefore(controlsContainer, creaturesTable);
                    }
                }
                setupTabEventListeners('creatures', controlsContainer, creaturesTable, creaturesTabPanel);
            }
            
            if (equipTable && equipTabPanel) {
                console.debug('[Better Cauldron] Adding controls to Equipments tab...');
                const equipControls = createControls('equipment');
                equipTabPanel.insertBefore(equipControls, equipTabPanel.firstElementChild);
                setupTabEventListeners('equipment', equipControls, equipTable, equipTabPanel);
            } else if (tabPanels.length >= 2) {
                // Equipments tab may be lazy-rendered when user switches to it; observe for table
                const otherPanel = Array.from(tabPanels).find(p => p !== creaturesTabPanel);
                if (otherPanel && !otherPanel.querySelector('#cauldron-search-equip')) {
                    const tryAddEquipControls = () => {
                        const table = otherPanel.querySelector('table');
                        if (!table || !table.querySelector('.equipment-portrait')) return false;
                        if (otherPanel.querySelector('#cauldron-search-equip')) return true;
                        console.debug('[Better Cauldron] Adding controls to Equipments tab...');
                        const equipControls = createControls('equipment');
                        otherPanel.insertBefore(equipControls, otherPanel.firstElementChild);
                        setupTabEventListeners('equipment', equipControls, table, otherPanel);
                        return true;
                    };
                    if (!tryAddEquipControls()) {
                        const equipObserver = new MutationObserver(() => {
                            if (tryAddEquipControls()) {
                                equipObserver.disconnect();
                                eventListeners.delete('equip-lazy-observer');
                            }
                        });
                        equipObserver.observe(otherPanel, { childList: true, subtree: true });
                        eventListeners.set('equip-lazy-observer', { observer: equipObserver, disconnect: () => equipObserver.disconnect() });
                    }
                }
            }
            
            cauldronState.controlsAdded = true;
            console.debug('[Better Cauldron] Cauldron table(s) enhanced successfully');
            
        } catch (error) {
            console.debug('[Better Cauldron] Error enhancing cauldron table:', error);
        }
    }
    
    // Shared tier options (both creatures and equipment filter by tier)
    const TIER_OPTIONS = [
        { value: '1', textKey: 'mods.betterCauldron.rarityGrey' },
        { value: '2', textKey: 'mods.betterCauldron.rarityGreen' },
        { value: '3', textKey: 'mods.betterCauldron.rarityBlue' },
        { value: '4', textKey: 'mods.betterCauldron.rarityPurple' },
        { value: '5', textKey: 'mods.betterCauldron.rarityYellow' }
    ];

    const TAB_CONFIG = {
        creatures: {
            searchId: 'cauldron-search',
            filterId: 'cauldron-filter-select',
            placeholderKey: 'mods.betterCauldron.searchMonsters',
            allLabelKey: 'mods.betterCauldron.allMonsters',
            eventKeyPrefix: 'creatures'
        },
        equipment: {
            searchId: 'cauldron-search-equip',
            filterId: 'cauldron-filter-equip',
            placeholderKey: 'common.searchEquipment',
            allLabelKey: 'mods.betterCauldron.allTiers',
            eventKeyPrefix: 'equip'
        }
    };

    function createControls(type) {
        const config = TAB_CONFIG[type];
        const filterOptions = [
            { value: 'all', text: t(config.allLabelKey) },
            ...TIER_OPTIONS.map(option => ({ value: option.value, text: t(option.textKey) }))
        ];
        
        const container = document.createElement('div');
        container.className = 'cauldron-controls';
        container.style.cssText = `
            display: flex;
            gap: 16px;
            padding: 8px 12px;
            background: rgba(0, 0, 0, 0.3);
            border: 1px solid rgba(255, 255, 255, 0.1);
            border-radius: 4px;
            align-items: center;
            margin: 8px 0;
            font-family: inherit;
        `;
        
        const searchContainer = document.createElement('div');
        searchContainer.style.cssText = 'display: flex; align-items: center; flex: 1;';
        
        const searchInput = document.createElement('input');
        searchInput.id = config.searchId;
        searchInput.placeholder = t(config.placeholderKey);
        searchInput.style.cssText = `
            background: rgba(255, 255, 255, 0.1);
            color: #fff;
            border: 1px solid rgba(255, 255, 255, 0.2);
            padding: 4px 8px;
            border-radius: 3px;
            font-size: 14px;
            flex: 1;
            font-family: inherit;
            outline: none;
        `;
        
        searchInput.addEventListener('focus', () => {
            searchInput.style.borderColor = 'rgba(255, 255, 255, 0.4)';
        });
        searchInput.addEventListener('blur', () => {
            searchInput.style.borderColor = 'rgba(255, 255, 255, 0.2)';
        });
        
        searchContainer.appendChild(searchInput);
        
        const filterContainer = document.createElement('div');
        filterContainer.style.cssText = 'display: flex; align-items: center;';
        
        const filterSelect = document.createElement('select');
        filterSelect.id = config.filterId;
        filterSelect.style.cssText = `
            background: rgba(255, 255, 255, 0.1);
            color: #fff;
            border: 1px solid rgba(255, 255, 255, 0.2);
            padding: 4px 8px;
            border-radius: 3px;
            font-size: 14px;
            font-family: inherit;
            outline: none;
            cursor: pointer;
            min-width: 120px;
        `;
        
        filterOptions.forEach(option => {
            const optionElement = document.createElement('option');
            optionElement.value = option.value;
            optionElement.textContent = option.text;
            optionElement.style.cssText = 'background: #333; color: #fff;';
            filterSelect.appendChild(optionElement);
        });
        
        filterContainer.appendChild(filterSelect);
        container.appendChild(searchContainer);
        container.appendChild(filterContainer);
        
        return container;
    }
    
    function isTabActive(tabPanel) {
        if (!tabPanel) return true;
        return tabPanel.getAttribute('data-state') === 'active' && !tabPanel.hasAttribute('hidden');
    }
    
    function setupTabEventListeners(type, controlsContainer, table, tabPanel) {
        const config = TAB_CONFIG[type];
        const searchInput = controlsContainer.querySelector('#' + config.searchId);
        const filterSelect = controlsContainer.querySelector('#' + config.filterId);
        if (!searchInput || !filterSelect) return;

        const applyIfActive = () => {
            if (isTabActive(tabPanel)) {
                applyTabFiltering(type, table, tabPanel);
            }
        };

        searchInput.addEventListener('input', applyIfActive);
        eventListeners.set('search-input-' + config.eventKeyPrefix, { element: searchInput, event: 'input', handler: applyIfActive });

        const filterHandler = () => {
            if (type === 'creatures') cauldronState.currentFilter = filterSelect.value;
            applyIfActive();
        };
        filterSelect.addEventListener('change', filterHandler);
        eventListeners.set('filter-select-' + config.eventKeyPrefix, { element: filterSelect, event: 'change', handler: filterHandler });

        if (tabPanel) {
            const tabObserver = new MutationObserver(() => {
                if (isTabActive(tabPanel)) {
                    applyTabFiltering(type, table, tabPanel);
                }
            });
            tabObserver.observe(tabPanel, {
                attributes: true,
                attributeFilter: ['data-state', 'hidden']
            });
            eventListeners.set('tab-observer-' + config.eventKeyPrefix, { observer: tabObserver, disconnect: () => tabObserver.disconnect() });
        }

        setTimeout(applyIfActive, 100);
    }
    
    function getRowTier(row, type) {
        const selector = type === 'equipment' ? '.equipment-portrait .has-rarity' : '.has-rarity';
        const el = row.querySelector(selector);
        return el ? (el.getAttribute('data-rarity') || '1') : '1';
    }

    // Equipment: ad -> attack damage, ap -> ability power, hp -> heal (from stat icon src)
    const STAT_SEARCH_MAP = { ad: 'attackdamage', ap: 'abilitypower', hp: 'heal' };

    function getEquipmentStatType(row) {
        const icon = row.querySelector('.equipment-portrait img[alt="stat type"]');
        if (!icon || !icon.src) return '';
        const match = icon.src.match(/\/([^/]+)\.png$/);
        return match ? match[1].toLowerCase() : '';
    }

    function parseEquipmentSearch(searchValue) {
        const trimmed = searchValue.trim().toLowerCase();
        for (const [short, stat] of Object.entries(STAT_SEARCH_MAP)) {
            if (trimmed === short) {
                return { statFilter: stat, nameSearch: '' };
            }
            if (trimmed.startsWith(short + ' ')) {
                return { statFilter: stat, nameSearch: trimmed.slice(short.length).trim() };
            }
        }
        return { statFilter: null, nameSearch: trimmed };
    }

    function applyTabFiltering(type, table, tabPanel) {
        if (tabPanel && !isTabActive(tabPanel)) return;

        const config = TAB_CONFIG[type];
        const searchInput = document.querySelector('#' + config.searchId);
        const filterSelect = document.querySelector('#' + config.filterId);
        if (!searchInput || !filterSelect) return;

        const currentTable = tabPanel ? tabPanel.querySelector('table') : table;
        const tableToUse = currentTable || table;
        const tbody = tableToUse.querySelector('tbody');
        if (!tbody) return;

        const searchValue = searchInput.value.toLowerCase();
        const filterValue = filterSelect.value;
        const rows = Array.from(tbody.querySelectorAll('tr'));

        // Creatures: prioritize shiny, then awakened, then sealed (tier 5), then tier when showing all
        if (type === 'creatures' && filterValue === 'all') {
            rows.sort((a, b) => {
                const isSealed = (row) => (parseInt(getRowTier(row, 'creatures')) || 1) === 5 ? 1 : 0;
                const isAwakened = (row) => {
                    return row.querySelector('.rarity-awaken, .tier-stars, img[alt="star tier"]') ? 1 : 0;
                };
                const isShiny = (row) => {
                    const img = row.querySelector('img');
                    return img && img.src.includes('-shiny.png') ? 1 : 0;
                };
                const getRarity = (row) => parseInt(getRowTier(row, 'creatures')) || 1;
                const shinyDiff = isShiny(b) - isShiny(a);
                if (shinyDiff !== 0) return shinyDiff;
                const awakenedDiff = isAwakened(b) - isAwakened(a);
                if (awakenedDiff !== 0) return awakenedDiff;
                const sealedDiff = isSealed(b) - isSealed(a);
                if (sealedDiff !== 0) return sealedDiff;
                return getRarity(b) - getRarity(a);
            });
            rows.forEach(row => tbody.appendChild(row));
        }

        // Equipment: sort by tier when "All Tiers" is selected (same as creatures default)
        if (type === 'equipment' && filterValue === 'all') {
            rows.sort((a, b) => {
                const getRarity = (row) => parseInt(getRowTier(row, 'equipment')) || 1;
                return getRarity(b) - getRarity(a);
            });
            rows.forEach(row => tbody.appendChild(row));
        }

        const equipmentSearch = type === 'equipment' ? parseEquipmentSearch(searchValue) : null;

        rows.forEach(row => {
            const nameCell = row.querySelector('p.text-whiteHighlight');
            const name = nameCell ? nameCell.textContent.toLowerCase() : '';
            const tier = getRowTier(row, type);
            let show = true;
            if (type === 'equipment' && equipmentSearch) {
                if (equipmentSearch.statFilter !== null) {
                    const rowStat = getEquipmentStatType(row);
                    if (rowStat !== equipmentSearch.statFilter) show = false;
                }
                if (show && equipmentSearch.nameSearch && !name.includes(equipmentSearch.nameSearch)) show = false;
            } else if (searchValue && !name.includes(searchValue)) {
                show = false;
            }
            if (filterValue !== 'all' && tier !== filterValue) show = false;
            row.style.display = show ? 'table-row' : 'none';
        });

        console.debug('[Better Cauldron] Applied ' + type + ' filtering:', { searchValue, filterValue, visibleRows: rows.filter(r => r.style.display !== 'none').length });
    }
    
    function cleanupEventListeners() {
        eventListeners.forEach((listener) => {
            try {
                if (listener.observer) {
                    if (listener.disconnect) listener.disconnect();
                    else if (listener.observer.disconnect) listener.observer.disconnect();
                } else if (listener.element && listener.handler) {
                    listener.element.removeEventListener(listener.event, listener.handler);
                }
            } catch (error) {
                console.debug('[Better Cauldron] Error removing event listener:', error);
            }
        });
        eventListeners.clear();
    }

    // Reset state when modal closes
    function resetState() {
        cauldronState.controlsAdded = false;
        cauldronState.originalRows = [];
        cleanupEventListeners();
        console.debug('[Better Cauldron] State reset');
    }

    // Complete cleanup function
    function cleanup() {
        console.debug('[Better Cauldron] Cleaning up Better Cauldron mod...');
        if (mainObserver) {
            mainObserver.disconnect();
            mainObserver = null;
        }
        if (closeObserver) {
            closeObserver.disconnect();
            closeObserver = null;
        }
        cleanupEventListeners();
        cauldronState.isInitialized = false;
        cauldronState.controlsAdded = false;
        cauldronState.originalRows = [];
        if (window.CauldronUpgrade) {
            delete window.CauldronUpgrade;
        }
        console.debug('[Better Cauldron] Better Cauldron mod cleaned up successfully');
    }
    
    // Watch for modal closing
    closeObserver = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            mutation.removedNodes.forEach((node) => {
                if (node.nodeType === Node.ELEMENT_NODE && isCauldronModal(node)) {
                    console.debug('[Better Cauldron] Cauldron modal closed, resetting state');
                    resetState();
                }
            });
        });
    });
    
    closeObserver.observe(document.body, {
        childList: true,
        subtree: true
    });
    
    // Initialize the mod when the page loads
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initializeCauldronUpgrade);
    } else {
        initializeCauldronUpgrade();
    }
    
    // Export for potential external access
    window.CauldronUpgrade = {
        initialize: initializeCauldronUpgrade,
        config: CONFIG,
        state: cauldronState,
        reset: resetState,
        cleanup: cleanup
    };
    
    // Export cleanup function for mod loader
    exports = {
        cleanup: cleanup,
        reset: resetState,
        initialize: initializeCauldronUpgrade
    };
    
    
})();

