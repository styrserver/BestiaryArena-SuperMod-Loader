// Better Cauldron Mod
// Adds search, a colour filter and a best-first order to the Monstrous Cauldron, and warns about sold shinies and tier 5 equipment.
// Game side (row markup, sold list, limits): docs/game_internals.md -> "Monstrous Cauldron".

(function() {
    'use strict';

    const t = (key) => {
        const a = (typeof api !== 'undefined' && api) ? api : window.BestiaryModAPI;
        return (a && a.i18n && typeof a.i18n.t === 'function') ? a.i18n.t(key) : key;
    };

    const STYLE_ID = 'better-cauldron-style';
    const CONTROLS_CLASS = 'better-cauldron-controls';
    const MARK = 'data-better-cauldron';
    const TIER_SEALED = 5;
    const TIER_AWAKENED = 6;

    // Titles/descriptions as the game renders them (EN + PT), plus the cauldron's sprite ids,
    // which match regardless of language.
    const CAULDRON_TITLES = ['Monstrous Cauldron', 'Monstruous Cauldron', 'Caldeirão Monstruoso', 'Caldeirao Monstruoso'];
    const CAULDRON_TEXTS = [
        'In the end, every thing goes to the cauldron',
        'No final, tudo vai para o caldeirão'
    ];
    const CAULDRON_SPRITE_SELECTOR = '.sprite.item.id-43670, .sprite.item.id-43671, .sprite.item.id-43672';

    const COLOR_OPTIONS = [
        { value: '1', textKey: 'mods.betterCauldron.rarityGrey' },
        { value: '2', textKey: 'mods.betterCauldron.rarityGreen' },
        { value: '3', textKey: 'mods.betterCauldron.rarityBlue' },
        { value: '4', textKey: 'mods.betterCauldron.rarityPurple' },
        { value: '5', textKey: 'mods.betterCauldron.rarityYellow' }
    ];
    const TAB_CONFIG = {
        creatures: {
            searchId: 'cauldron-search',
            filterId: 'cauldron-filter',
            placeholderKey: 'mods.betterCauldron.searchMonsters',
            helpKey: 'common.searchHelpCreature',
            allLabelKey: 'mods.betterCauldron.allMonsters'
        },
        equipment: {
            searchId: 'cauldron-search-equip',
            filterId: 'cauldron-filter-equip',
            placeholderKey: 'common.searchEquipment',
            helpKey: 'mods.betterCauldron.searchHelpEquipment',
            allLabelKey: 'mods.betterCauldron.allTiers'
        }
    };

    let disposed = false;
    let modalObserver = null;
    let playerSubscription = null;
    let lastSold = {}; // sold list name -> the list as last seen
    let openModal = null; // { element, title, tabs: Map<panel, { type, query, color, controls, dropdown, observer }> }

    // ---------------------------------------------------------------- Row data

    // The game renders each row with the sold item's id as React key
    function getRowItemId(row) {
        const fiberKey = Object.keys(row).find((key) => key.startsWith('__reactFiber$'));
        let fiber = fiberKey ? row[fiberKey] : null;
        for (let hops = 0; fiber && hops < 6; hops++) {
            if (fiber.key != null) return String(fiber.key);
            fiber = fiber.return;
        }
        return null;
    }

    function getRowName(row) {
        return row.querySelector('p.text-whiteHighlight')?.textContent.trim() || '';
    }

    function getMarkupColor(row) {
        return Number(row.querySelector('.has-rarity')?.getAttribute('data-rarity')) || 1;
    }

    // The game's own gene colour steps
    function getGeneColor(genes) {
        if (genes >= 80) return 5;
        if (genes >= 70) return 4;
        if (genes >= 60) return 3;
        if (genes >= 50) return 2;
        return 1;
    }

    function readCreatureRow(row, soldById) {
        const name = getRowName(row);
        const monster = soldById.get(getRowItemId(row));
        if (monster) {
            const geneTotal = ['hp', 'ad', 'ap', 'armor', 'magicResist'].reduce((sum, stat) => sum + (Number(monster[stat]) || 0), 0);
            return {
                row,
                name,
                shiny: monster.shiny ? 1 : 0,
                level: globalThis.state?.utils?.expToCurrentLevel?.(monster.exp) || 0,
                awakened: monster.tier === TIER_AWAKENED ? 1 : 0,
                sealed: monster.tier === TIER_SEALED ? 1 : 0,
                color: getGeneColor(geneTotal),
                genes: monster,
                geneTotal,
                soldAt: Number(monster.soldAt) || 0
            };
        }
        // Not in the sold list: use what the portrait shows. Sealed, awakened and 100% creatures have their own
        // background class instead of .has-rarity, and every creature with stars has a "star tier" icon.
        return {
            row,
            name,
            shiny: row.querySelector('img[alt="creature"][src*="-shiny.png"]') ? 1 : 0,
            level: 0,
            awakened: row.querySelector('.rarity-awaken, .rarity-hundo, .rarity-shiny') ? 1 : 0,
            sealed: row.querySelector('.rarity-sealed') ? 1 : 0,
            color: row.querySelector('.rarity-hundo, .rarity-shiny') ? 5 : getMarkupColor(row),
            genes: null,
            geneTotal: 0,
            soldAt: 0
        };
    }

    // Shiny, awakened then sealed, level, gene colour, gene total, name, newest sold.
    // Sealed goes before level: it is always level 30, so normal level 31-50 creatures would rank above it
    function compareCreatures(a, b) {
        return b.shiny - a.shiny
            || b.awakened - a.awakened
            || b.sealed - a.sealed
            || b.level - a.level
            || b.color - a.color
            || b.geneTotal - a.geneTotal
            || a.name.localeCompare(b.name)
            || b.soldAt - a.soldAt;
    }

    // Equipment: ad -> attack damage, ap -> ability power, hp -> heal (from stat icon src)
    const STAT_SEARCH_MAP = { ad: 'attackdamage', ap: 'abilitypower', hp: 'heal' };

    function getEquipmentStatType(row) {
        const icon = row.querySelector('.equipment-portrait img[alt="stat type"]');
        const match = icon?.src.match(/\/([^/]+)\.png$/);
        return match ? match[1].toLowerCase() : '';
    }

    // "ap" is the stat, "ap wand" the stat plus a name, anything else a name
    function matchesEquipment(item, term) {
        const [, short, name] = /^(ad|ap|hp)(?:\s+(.*))?$/i.exec(term) || [];
        if (!short) return window.BASearch.matchesText(item.name, term);
        return getEquipmentStatType(item.row) === STAT_SEARCH_MAP[short.toLowerCase()]
            && window.BASearch.matchesText(item.name, name || '');
    }

    // ---------------------------------------------------------------- Search, filter and order

    function readRows(type, rows) {
        if (type === 'equipment') {
            return rows
                .map((row) => ({ row, name: getRowName(row), color: getMarkupColor(row) }))
                .sort((a, b) => b.color - a.color);
        }
        const sold = globalThis.state?.player?.getSnapshot?.()?.context?.soldMonsters || [];
        const soldById = new Map(sold.map((monster) => [String(monster.id), monster]));
        return rows.map((row) => readCreatureRow(row, soldById)).sort(compareCreatures);
    }

    function applyTab(panel, tab) {
        const table = panel.querySelector('table');
        const tbody = table?.querySelector('tbody');
        if (!tbody) return;
        const rows = Array.from(tbody.children);
        // The empty-list footer needs the normal table layout
        table.toggleAttribute(MARK, rows.length > 0);

        const matches = tab.type === 'equipment' ? matchesEquipment : window.BASearch.matchesCreature;
        let visibleCount = 0;
        readRows(tab.type, rows).forEach((item, index) => {
            const visible = (tab.color === 'all' || String(item.color) === tab.color)
                && window.BASearch.test(tab.query, (term) => matches(item, term));
            // CSS order: React owns these rows, so they are never moved in the DOM
            item.row.style.order = String(index);
            item.row.style.display = visible ? '' : 'none';
            // The game stripes rows by DOM position, so stripe the visible order instead
            if (visible) item.row.setAttribute(MARK, String(visibleCount++ % 2));
        });
    }

    function createControls(panel, tab) {
        const PanelStyle = window.BAPanelStyle;
        const config = TAB_CONFIG[tab.type];
        const options = [
            { value: 'all', label: t(config.allLabelKey) },
            ...COLOR_OPTIONS.map(({ value, textKey }) => ({ value, label: t(textKey) }))
        ];
        const { bar } = PanelStyle.searchInput({
            id: config.searchId,
            placeholder: t(config.placeholderKey),
            title: t(config.helpKey),
            clearTitle: t('common.clear'),
            onInput: (value) => {
                tab.query = value;
                applyTab(panel, tab);
            }
        });
        tab.dropdown = PanelStyle.dropdown({
            idPrefix: config.filterId,
            tooltip: t('mods.betterCauldron.filterTooltip'),
            getOptions: () => options,
            getSelected: () => tab.color,
            getLabel: (value) => options.find((option) => option.value === value).label,
            onSelect: (value) => {
                tab.color = value;
                tab.dropdown.syncLabel();
                applyTab(panel, tab);
            }
        });
        tab.controls = document.createElement('div');
        tab.controls.className = `${CONTROLS_CLASS} ba-form-row ${PanelStyle.classes.inset}`;
        tab.controls.append(bar, tab.dropdown.element);
        // The panel has a single React child, which React appends: a node in front of it is never used as an anchor
        panel.prepend(tab.controls);
    }

    function refreshTab(panel) {
        const tab = openModal?.tabs.get(panel);
        if (!tab || !panel.querySelector('table')) return; // the inactive tab has no content
        if (!tab.controls) createControls(panel, tab);
        applyTab(panel, tab);
    }

    // ---------------------------------------------------------------- Cauldron window

    function isCauldronModal(element) {
        // Cheap test first: this runs for every element the game adds, and only few of those have tabs
        if (!element.querySelector('[role="tablist"]')) return false;
        // The dialog's first h2 is an empty screen-reader heading, so check every heading.
        if (Array.from(element.querySelectorAll('h2')).some((h2) => CAULDRON_TITLES.includes(h2.textContent.trim()))) return true;
        const text = element.textContent || '';
        if (CAULDRON_TEXTS.some((snippet) => text.includes(snippet))) return true;
        // The sprite also appears elsewhere (e.g. the store), but not together with tabs.
        return !!element.querySelector(CAULDRON_SPRITE_SELECTOR);
    }

    function closeDropdowns() {
        openModal?.tabs.forEach((tab) => tab.dropdown?.close());
    }

    function enhanceModal(element) {
        const panels = element.querySelectorAll('.widget-bottom [role="tabpanel"]');
        if (openModal || !panels.length) return;

        openModal = { element, title: null, tabs: new Map() };
        const title = element.querySelector('.tooltip-prose p.text-monster');
        if (title) {
            openModal.title = { element: title, text: title.textContent };
            title.textContent = t('mods.betterCauldron.activated');
            title.style.color = 'rgb(50, 205, 50)';
        }
        panels.forEach((panel, index) => {
            const isEquipment = panel.id ? panel.id.endsWith('-equip') : index === 1;
            // Rows come and go when the player switches tabs or something is sold while the window is open
            const tab = { type: isEquipment ? 'equipment' : 'creatures', query: '', color: 'all', controls: null, dropdown: null, observer: null };
            tab.observer = new MutationObserver((records) => {
                if (records.some((record) => !tab.controls?.contains(record.target))) refreshTab(panel);
            });
            openModal.tabs.set(panel, tab);
            refreshTab(panel);
            tab.observer.observe(panel, { childList: true, subtree: true });
        });
        document.addEventListener('click', closeDropdowns);
        console.debug('[Better Cauldron] Cauldron window enhanced');
    }

    function releaseModal() {
        document.removeEventListener('click', closeDropdowns);
        if (!openModal) return;
        openModal.tabs.forEach((tab, panel) => {
            tab.observer.disconnect();
            tab.controls?.remove();
            const table = panel.querySelector('table');
            table?.removeAttribute(MARK);
            table?.querySelectorAll('tbody > tr').forEach((row) => {
                row.removeAttribute(MARK);
                row.style.order = '';
                row.style.display = '';
            });
        });
        if (openModal.title) {
            openModal.title.element.textContent = openModal.title.text;
            openModal.title.element.style.color = '';
        }
        openModal = null;
    }

    function onBodyMutations(mutations) {
        if (openModal) {
            if (openModal.element.isConnected) return;
            releaseModal();
        }
        for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
                if (node.nodeType !== Node.ELEMENT_NODE || !isCauldronModal(node)) continue;
                enhanceModal(node); // before the first paint
                return;
            }
        }
    }

    // ---------------------------------------------------------------- Warnings for valuable sold items

    // Sold lists in the player state, what counts as valuable in each, and the texts: [one item, several]
    const SOLD_LISTS = {
        soldMonsters: {
            isValuable: (monster) => !!monster.shiny,
            getName: (monster) => monster.nickname || globalThis.state?.utils?.getMonster?.(monster.gameId)?.metadata?.name,
            icon: '/assets/icons/shiny-star.png',
            soldKeys: ['mods.betterCauldron.shinySold', 'mods.betterCauldron.shiniesSold'],
            waitingKeys: ['mods.betterCauldron.shinyWaiting', 'mods.betterCauldron.shiniesWaiting']
        },
        soldEquips: {
            isValuable: (equip) => equip.tier >= 5,
            getName: (equip) => globalThis.state?.utils?.getEquipment?.(equip.gameId)?.metadata?.name,
            icon: '/assets/icons/equips.png',
            soldKeys: ['mods.betterCauldron.equipSold', 'mods.betterCauldron.equipsSold'],
            waitingKeys: ['mods.betterCauldron.equipWaiting', 'mods.betterCauldron.equipsWaiting']
        }
    };

    function checkSoldList(listName, sold) {
        const previous = lastSold[listName];
        if (!Array.isArray(sold) || sold === previous) return;
        lastSold[listName] = sold;
        const { isValuable, getName, icon, soldKeys, waitingKeys } = SOLD_LISTS[listName];
        let items = sold.filter(isValuable);
        if (previous && items.length) {
            const known = new Set(previous.map((item) => item.id));
            items = items.filter((item) => !known.has(item.id));
        }
        if (!items.length) return;
        const keys = previous ? soldKeys : waitingKeys;
        window.BAToast?.show({
            mod: t('mods.betterCauldron.modName'),
            message: t(keys[items.length === 1 ? 0 : 1]).replace('{name}', getName(items[0]) || '').replace('{count}', items.length),
            type: 'warning',
            icon
        });
    }

    function onPlayerState(playerContext) {
        if (!playerContext?.loaded) return;
        Object.keys(SOLD_LISTS).forEach((listName) => checkSoldList(listName, playerContext[listName]));
    }

    function watchSoldItems() {
        if (disposed || playerSubscription) return;
        const player = globalThis.state.player;
        playerSubscription = player.subscribe((snapshot) => onPlayerState(snapshot?.context));
        onPlayerState(player.getSnapshot().context);
    }

    // ---------------------------------------------------------------- Lifecycle

    function cleanup() {
        disposed = true;
        modalObserver?.disconnect();
        modalObserver = null;
        releaseModal();
        if (playerSubscription) context.api.util.unsubscribe(playerSubscription);
        playerSubscription = null;
        lastSold = {};
        document.getElementById(STYLE_ID)?.remove();
        window.BAToast?.clearMod(t('mods.betterCauldron.modName'));
    }

    function initialize() {
        window.BAPanelStyle.ensureStyles();
        document.getElementById(STYLE_ID)?.remove();
        const style = document.createElement('style');
        style.id = STYLE_ID;
        // Grid instead of table layout, because "order" has no effect on table rows
        style.textContent = `
            .${CONTROLS_CLASS} { grid-template-columns: minmax(0, 1fr) minmax(100px, 140px); padding: 4px; margin-bottom: 2px; }
            table[${MARK}] { display: block; }
            table[${MARK}] > tbody { display: grid; grid-template-columns: minmax(0, 1fr) auto; }
            table[${MARK}] > tbody > tr { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; }
            table[${MARK}] > tbody > tr > td { width: auto; }
            tr[${MARK}="0"]:not(:hover) { background-color: rgb(72 72 72); }
            tr[${MARK}="1"]:not(:hover) { background-color: rgb(65 65 65); }
        `;
        document.head.appendChild(style);

        modalObserver = new MutationObserver(onBodyMutations);
        modalObserver.observe(document.body, { childList: true, subtree: true, ignoreBoardChurn: true });

        window.BAWait.gameState(watchSoldItems, {
            label: 'Better Cauldron',
            ready: (state) => !!(state?.player?.getSnapshot && state.utils?.getMonster && state.utils.getEquipment),
            slowRetries: 60,
            buildAnyway: false
        });
    }

    initialize();

    exports = { cleanup };
})();
