/**
 * Usage List — equipment & creature usage stats for Bestiary Arena.
 *
 * Consolidates the former Item_tier_list.js and Monster_tier_list.js into one
 * tabbed modal, styled after Highscore_Improvements.js (fixed-size responsive
 * modal, icon tab bar, frame-pressed tab panels with a stats footer).
 *
 * Data source: `globalThis.state.player.getSnapshot().context.boardConfigs` —
 * the native "Auto-setup" layouts the game itself persists per map and floor
 * (the same one the native Auto-setup button loads). This is NOT Setup
 * Manager's own library of named setups (stored separately in
 * localStorage) — a Setup Manager setup only counts here once it has also
 * been saved as that map's Auto-setup. Usage counts are how often the
 * saved Auto-setups place a given creature/equipment, not win rate or any
 * in-battle performance data.
 *
 * Portraits are hover-only (a floating tooltip with usage stats and the
 * list of maps it's used on) — there is no click behavior.
 *
 * Required globals: globalThis.state, context.api
 *
 * Lifecycle: module load registers toolbar button → showUsageListModal() → exports.cleanup()
 *
 * SECTION INDEX (line numbers shift as code moves):
 *   1. Configuration & Constants
 *   2. Global State
 *   3. Modal Layout & Shell
 *   4. Hover Tooltip
 *   5. Usage Bucketing
 *   6. Tab Content Builders
 *   7. Tab Shell
 *   8. Modal Orchestration
 *   9. Entry Point & Exports
 */
// =======================
// 1. Configuration
// =======================

const USAGE_LIST_MODAL_CONFIG = {
  width: 500,
  height: 600,
  viewportPadding: 16,
  minWidth: 280,
  minHeight: 240
};
const USAGE_LIST_MODAL_ID = 'usage-list-modal';
const USAGE_LIST_BUTTON_ID = 'usage-list-button';

const USAGE_TIER_LABELS = ['S', 'A', 'B', 'C'];

const USAGE_TAB_ICONS = {
  creatures: '/assets/icons/enemy.png',
  equipment: '/assets/icons/equips.png'
};


// =======================
// 2. Global State
// =======================

const t = (key) => api.i18n.t(key);
const USAGE_MUTED_COLOR = '#A9B0BC';

let activeUsageListModal = null;
let usageListModalLayoutCleanup = null;
let usageListModalTabsCleanup = null;
let activeUsageListTooltip = null;

// =======================
// 3. Modal Layout & Shell
// =======================

function tagUsageListModalElement(modalRef) {
  const dialog = getUsageListDialog(modalRef);
  if (dialog) {
    dialog.id = USAGE_LIST_MODAL_ID;
  }
  return dialog;
}

function getUsageListDialog(modalRef) {
  if (modalRef?.element) return modalRef.element;
  if (modalRef instanceof HTMLElement) return modalRef;
  return document.querySelector('div[role="dialog"][data-state="open"]');
}

function getUsageListModalDimensions() {
  const pad = USAGE_LIST_MODAL_CONFIG.viewportPadding * 2;
  return {
    width: Math.max(
      USAGE_LIST_MODAL_CONFIG.minWidth,
      Math.min(USAGE_LIST_MODAL_CONFIG.width, window.innerWidth - pad)
    ),
    height: Math.max(
      USAGE_LIST_MODAL_CONFIG.minHeight,
      Math.min(USAGE_LIST_MODAL_CONFIG.height, window.innerHeight - pad)
    )
  };
}

function clearUsageListModalLayoutCleanup() {
  if (usageListModalLayoutCleanup) {
    usageListModalLayoutCleanup();
    usageListModalLayoutCleanup = null;
  }
}

function clearUsageListModalTabsCleanup() {
  if (usageListModalTabsCleanup) {
    usageListModalTabsCleanup();
    usageListModalTabsCleanup = null;
  }
}

function clearUsageListModalCleanup() {
  closeUsageListTooltip();
  clearUsageListModalTabsCleanup();
  clearUsageListModalLayoutCleanup();
}

function closeUsageListModal() {
  if (activeUsageListModal?.close) {
    activeUsageListModal.close();
  }
  clearUsageListModalCleanup();
  activeUsageListModal = null;
}

function applyUsageListModalLayout(modalRef, contentRoot, dimensions) {
  const dialog = getUsageListDialog(modalRef);
  if (!dialog) return;

  const { width, height } = dimensions;

  dialog.style.width = `${width}px`;
  dialog.style.minWidth = '0';
  dialog.style.maxWidth = `${width}px`;
  dialog.style.height = `${height}px`;
  dialog.style.minHeight = '0';
  dialog.style.maxHeight = `${height}px`;
  dialog.style.boxSizing = 'border-box';
  dialog.classList.remove('max-w-[300px]', 'w-full');

  const rootWrapper = dialog.querySelector(':scope > div');
  if (rootWrapper) {
    Object.assign(rootWrapper.style, {
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      flex: '1 1 0',
      minHeight: '0'
    });
  }

  const widgetBottom = dialog.querySelector('.widget-bottom');
  if (widgetBottom) {
    Object.assign(widgetBottom.style, {
      display: 'flex',
      flexDirection: 'column',
      flex: '1 1 auto',
      minHeight: '0',
      overflowY: 'hidden',
      overflowX: 'hidden'
    });
  }

  if (contentRoot) {
    Object.assign(contentRoot.style, {
      flex: '1 1 auto',
      minHeight: '0',
      height: '100%',
      maxHeight: 'none',
      width: '100%',
      boxSizing: 'border-box',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column'
    });
  }
}

function setupUsageListModalResponsiveLayout(modalRef, contentRoot) {
  clearUsageListModalLayoutCleanup();
  activeUsageListModal = modalRef;

  const apply = () => applyUsageListModalLayout(
    modalRef,
    contentRoot,
    getUsageListModalDimensions()
  );
  requestAnimationFrame(() => apply());
  const onResize = () => apply();
  window.addEventListener('resize', onResize);

  let modalCloseObserver = null;
  const dialog = getUsageListDialog(modalRef);
  if (dialog) {
    modalCloseObserver = new MutationObserver(() => {
      if (!document.contains(dialog) || dialog.getAttribute('data-state') === 'closed') {
        clearUsageListModalCleanup();
        if (activeUsageListModal === modalRef) {
          activeUsageListModal = null;
        }
      }
    });
    modalCloseObserver.observe(dialog, { attributes: true, attributeFilter: ['data-state'] });
    modalCloseObserver.observe(document.body, { childList: true, subtree: true });
  }

  usageListModalLayoutCleanup = () => {
    window.removeEventListener('resize', onResize);
    if (modalCloseObserver) {
      modalCloseObserver.disconnect();
      modalCloseObserver = null;
    }
    if (activeUsageListModal === modalRef) {
      activeUsageListModal = null;
    }
  };
}

// =======================
// 4. Hover Tooltip
// =======================

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Same rarity palette as the game's own .has-rarity[data-rarity] backgrounds, brightened for text. */
const USAGE_TIER_COLORS = {
  1: '#aaaaaa',
  2: '#43c463',
  3: '#5c8dff',
  4: '#c15fe0',
  5: '#ffa733'
};

function getUsageTierColor(tier) {
  return USAGE_TIER_COLORS[tier] || USAGE_TIER_COLORS[1];
}

const USAGE_STAT_COLORS = {
  ad: '#ff6b6b',
  ap: '#5c8dff',
  hp: '#98c379'
};

function getUsageStatColor(stat) {
  return USAGE_STAT_COLORS[stat] || USAGE_STAT_COLORS.ad;
}

/** Name in its rarity colour, tier (and stat), how often it is used and the maps it is used on. */
function buildUsageTooltipHtml(name, entry, stat = '') {
  const statHtml = stat ? `<span style="color:${getUsageStatColor(stat)};">${stat.toUpperCase()}</span>` : '';
  return `
    <div style="display:flex; align-items:baseline; gap:6px;">
      <span class="pixel-font-16" style="color:${getUsageTierColor(entry.tier)};">${escapeHtml(name)}</span>
      ${statHtml}
      <span>T${entry.tier}</span>
    </div>
    <div style="color:rgb(248, 200, 16);">${t('mods.usageList.usedTimes').replace('{count}', entry.count)}</div>
    <div role="none" class="separator" style="margin:6px 0;"></div>
    <div style="color:${USAGE_MUTED_COLOR};">${t('mods.usageList.usedOn')}</div>
    ${formatUsedOnHtml(entry.regionGroups)}
  `;
}

function closeUsageListTooltip() {
  if (activeUsageListTooltip) {
    activeUsageListTooltip.remove();
    activeUsageListTooltip = null;
  }
}

function showUsageListTooltip(anchorEl, html) {
  closeUsageListTooltip();

  const tooltip = document.createElement('div');
  tooltip.className = 'usage-list-tooltip frame-1 surface-dark pixel-font-14 text-whiteRegular';
  tooltip.style.cssText = `
    position: fixed;
    z-index: 10000001;
    box-sizing: border-box;
    width: max-content;
    max-width: min(320px, calc(100vw - 16px));
    padding: 6px 8px;
    pointer-events: none;
  `;
  tooltip.innerHTML = html;
  document.body.appendChild(tooltip);

  const anchorRect = anchorEl.getBoundingClientRect();
  const tooltipRect = tooltip.getBoundingClientRect();
  const padding = 8;

  let left = anchorRect.right + padding;
  if (left + tooltipRect.width + padding > window.innerWidth) {
    left = anchorRect.left - tooltipRect.width - padding;
  }
  left = Math.max(padding, Math.min(left, window.innerWidth - tooltipRect.width - padding));

  const top = Math.max(padding, Math.min(anchorRect.top, window.innerHeight - tooltipRect.height - padding));

  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;

  activeUsageListTooltip = tooltip;
}

function attachUsageListHoverTooltip(wrapperEl, buildHtml) {
  wrapperEl.addEventListener('mouseenter', () => showUsageListTooltip(wrapperEl, buildHtml()));
  wrapperEl.addEventListener('mouseleave', () => closeUsageListTooltip());
}

/** Renders a "Used on" section grouped by region, each region on its own line, in canonical order. */
function formatUsedOnHtml(regionGroups) {
  if (!regionGroups.length) return '<div>—</div>';
  return regionGroups
    .map((group) => `<div><span style="color:#88c8ff;">${escapeHtml(group.regionName)}:</span> ${escapeHtml(group.rooms.join(', '))}</div>`)
    .join('');
}

// =======================
// 5. Usage Bucketing
// =======================

/** Splits a usage list (sorted desc by count) into S/A/B/C buckets by save-count. */
function bucketUsageIntoTiers(list) {
  return [
    list.filter((item) => item.count >= 10), // Tier S: 10+
    list.filter((item) => item.count >= 6 && item.count <= 9), // Tier A: 6-9
    list.filter((item) => item.count >= 2 && item.count <= 5), // Tier B: 2-5
    list.filter((item) => item.count === 1) // Tier C: 1
  ];
}

/** Ties favor the higher tier (best-owned copy) since tiers are iterated ascending. */
function pickMostUsedTier(tierCounts) {
  let bestTier = 1;
  let bestCount = -1;
  for (let tier = 1; tier <= 5; tier++) {
    const count = tierCounts?.[tier] || 0;
    if (count >= bestCount) {
      bestCount = count;
      bestTier = tier;
    }
  }
  return bestTier;
}

function getUsageListRoomNames() {
  return globalThis.state.utils.ROOM_NAME || {};
}

/** Room → region lookup built from state.utils.REGIONS (same source maps-database.js reads). */
function buildRoomRegionLookup() {
  const lookup = new Map();
  try {
    const regions = globalThis.state?.utils?.REGIONS;
    if (Array.isArray(regions)) {
      for (const region of regions) {
        if (!Array.isArray(region?.rooms)) continue;
        for (const room of region.rooms) {
          if (room?.id) lookup.set(room.id, region.id);
        }
      }
    }
  } catch (_) { /* ignore */ }
  return lookup;
}

/** Region ids in canonical game order, via maps-database.js when available. */
function getUsageListOrderedRegionIds() {
  const db = globalThis.mapsDatabase;
  if (db && typeof db.getRegionsInOrder === 'function') {
    return db.getRegionsInOrder().map((region) => region.id);
  }
  return [];
}

function getUsageListRegionDisplayName(regionId) {
  const db = globalThis.mapsDatabase;
  if (db && typeof db.getRegionDisplayName === 'function') {
    return db.getRegionDisplayName(regionId);
  }
  return regionId || 'Unknown Region';
}

/** Sorts room codes by canonical in-game playing order (maps-database.js), falling back to alphabetical. */
function compareRoomCodesByGameOrder(a, b) {
  const db = globalThis.mapsDatabase;
  if (db && typeof db.compareMapsByGameOrder === 'function') {
    return db.compareMapsByGameOrder(a, b);
  }
  return String(a).localeCompare(String(b));
}

/**
 * Groups room codes by region and returns them region-first in canonical game order, with each
 * region's own rooms in canonical playing order too. Rooms with no known region are grouped last
 * under "Other".
 */
function groupRoomCodesByRegion(roomCodes, roomRegionLookup, roomNames) {
  const UNKNOWN_REGION = '__unknown__';
  const groups = new Map();

  for (const code of roomCodes) {
    const regionId = roomRegionLookup.get(code) || UNKNOWN_REGION;
    const bucket = groups.get(regionId) || [];
    bucket.push(code);
    groups.set(regionId, bucket);
  }

  const orderedRegionIds = [];
  const seen = new Set();
  for (const regionId of getUsageListOrderedRegionIds()) {
    if (groups.has(regionId) && !seen.has(regionId)) {
      orderedRegionIds.push(regionId);
      seen.add(regionId);
    }
  }
  for (const regionId of groups.keys()) {
    if (!seen.has(regionId)) {
      orderedRegionIds.push(regionId);
      seen.add(regionId);
    }
  }

  return orderedRegionIds.map((regionId) => ({
    regionName: regionId === UNKNOWN_REGION ? t('mods.usageList.regionOther') : getUsageListRegionDisplayName(regionId),
    rooms: groups.get(regionId)
      .slice()
      .sort(compareRoomCodesByGameOrder)
      .map((code) => roomNames[code] || code)
  }));
}

// =======================
// 6. Tab Content Builders
// =======================

function createUsageCountBadge(count) {
  const badge = document.createElement('span');
  badge.className = 'pixel-font-16';
  badge.textContent = count;
  badge.style.cssText = 'position:absolute; bottom:2px; left:3px; z-index:3; color:#fff; line-height:1; pointer-events:none; text-shadow:1px 0 0 #000, -1px 0 0 #000, 0 1px 0 #000, 0 -1px 0 #000;';
  return badge;
}

/**
 * One tab: the used entries grouped by usage tier in a game list box, with the totals below.
 * createPortrait(entry) returns { portrait, tooltipHtml } (tooltipHtml is a function, run on hover).
 */
function buildUsageTab({ list, emptyText, totalLines, createPortrait }) {
  const listEl = document.createElement('div');
  listEl.style.cssText = 'padding:4px 6px;';

  bucketUsageIntoTiers(list).forEach((entries, idx) => {
    if (entries.length === 0) return;

    const { header, title } = window.BAPanelStyle.titledSeparator('shrink-0 text-whiteHighlight');
    title.textContent = `${t('mods.usageList.tierPrefix')} ${USAGE_TIER_LABELS[idx]}`;
    listEl.appendChild(header);

    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid; grid-template-columns:repeat(auto-fill, 34px); gap:6px; justify-content:center; padding:6px 0;';
    entries.forEach((entry) => {
      const { portrait, tooltipHtml } = createPortrait(entry);
      const wrapper = document.createElement('div');
      wrapper.style.cssText = 'position:relative; width:34px; height:34px;';
      wrapper.append(portrait, createUsageCountBadge(entry.count));
      attachUsageListHoverTooltip(wrapper, tooltipHtml);
      grid.appendChild(wrapper);
    });
    listEl.appendChild(grid);
  });

  if (list.length === 0) {
    listEl.style.cssText += 'text-align:center; padding:20px;';
    listEl.textContent = emptyText;
  }

  const stats = document.createElement('div');
  stats.className = `${window.BAPanelStyle.classes.inset} p-2`;
  stats.style.flexShrink = '0';
  stats.innerHTML = `
    ${totalLines.map((line) => `<div>${line}</div>`).join('')}
    <div style="color:${USAGE_MUTED_COLOR};">${t('mods.usageList.explainer')}</div>
  `;

  const panel = document.createElement('div');
  panel.style.cssText = 'display:none; flex-direction:column; flex:1 1 0; min-height:0; gap:4px;';
  panel.append(window.BAPanelStyle.insetList(listEl), stats);
  return panel;
}

/**
 * createItemPortrait() (real and fallback) returns a <button>, meant for click handling we no
 * longer use here (portraits are hover-only). Unwraps it into a plain <div> with the same
 * children so it doesn't carry button semantics/focus outline/active-state styling.
 */
function unwrapPortraitButton(portraitEl) {
  if (!(portraitEl instanceof HTMLElement) || portraitEl.tagName !== 'BUTTON') return portraitEl;
  const replacement = document.createElement('div');
  while (portraitEl.firstChild) {
    replacement.appendChild(portraitEl.firstChild);
  }
  return replacement;
}

function buildCreaturesTabContent() {
  const { monsters, boardConfigs } = globalThis.state.player.getSnapshot().context;
  const monsterLookup = new Map(monsters.map((m) => [m.id, m.gameId]));
  const roomNames = getUsageListRoomNames();
  const roomRegionLookup = buildRoomRegionLookup();

  const countMap = new Map();
  const tierUsageMap = new Map();
  const roomUsageMap = new Map();

  monsters.forEach((monster) => {
    if (!tierUsageMap.has(monster.gameId)) {
      tierUsageMap.set(monster.gameId, { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
    }
  });

  // Event maps rotate in and out, so getSavedBoards() leaves them out of the counts
  globalThis.mapsDatabase.getSavedBoards(boardConfigs).forEach(({ mapId, pieces }) => {
    pieces.forEach(({ monsterId }) => {
      if (monsterId == null) return;
      const gid = monsterLookup.get(monsterId);
      if (gid == null) return;

      countMap.set(gid, (countMap.get(gid) || 0) + 1);

      const monster = monsters.find((m) => m.id === monsterId);
      if (monster && Number.isFinite(monster.tier)) {
        const tierCounts = tierUsageMap.get(gid) || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        const clampedTier = Math.min(5, Math.max(1, monster.tier));
        tierCounts[clampedTier]++;
        tierUsageMap.set(gid, tierCounts);
      }

      const rooms = roomUsageMap.get(gid) || new Set();
      rooms.add(mapId);
      roomUsageMap.set(gid, rooms);
    });
  });

  const total = Array.from(countMap.values()).reduce((a, b) => a + b, 0);
  const list = Array.from(countMap.entries())
    .map(([gameId, cnt]) => ({
      gameId,
      count: cnt,
      tier: pickMostUsedTier(tierUsageMap.get(gameId)),
      regionGroups: groupRoomCodesByRegion(Array.from(roomUsageMap.get(gameId) || []), roomRegionLookup, roomNames)
    }))
    .sort((a, b) => b.count - a.count);

  return buildUsageTab({
    list,
    emptyText: t('mods.usageList.emptyCreatures'),
    totalLines: [
      t('mods.usageList.distinctCreatures').replace('{count}', list.length),
      t('mods.usageList.totalCreaturePlacements').replace('{count}', total)
    ],
    createPortrait: (monster) => {
      let monsterName = `Monster #${monster.gameId}`;
      try {
        const monsterData = globalThis.state.utils.getMonster(monster.gameId);
        if (monsterData?.metadata?.name) monsterName = monsterData.metadata.name;
      } catch (e) { /* ignore */ }

      const portrait = unwrapPortraitButton(api.ui.components.createMonsterPortrait({ monsterId: monster.gameId, tier: monster.tier }));
      // The portrait's level text would sit under our usage count
      portrait.querySelectorAll('span').forEach((span) => span.remove());

      return {
        portrait,
        tooltipHtml: () => buildUsageTooltipHtml(monsterName, monster)
      };
    }
  });
}

/** Equipment usage is split per stat variant, so "Fire Axe (AD)" and "Fire Axe (AP)" are tracked separately. */
function buildEquipmentEntryKey(gameId, stat) {
  return `${gameId}::${stat || 'none'}`;
}

function buildEquipmentTabContent() {
  const { equips, boardConfigs } = globalThis.state.player.getSnapshot().context;
  const equipById = new Map(equips.map((equip) => [equip.id, equip]));
  const roomNames = getUsageListRoomNames();
  const roomRegionLookup = buildRoomRegionLookup();

  const entries = new Map();

  const getOrCreateEntry = (gameId, stat) => {
    const key = buildEquipmentEntryKey(gameId, stat);
    let entry = entries.get(key);
    if (!entry) {
      entry = {
        gameId,
        stat: stat || null,
        count: 0,
        tierCounts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
        rooms: new Set()
      };
      entries.set(key, entry);
    }
    return entry;
  };

  // Event maps rotate in and out, so getSavedBoards() leaves them out of the counts
  globalThis.mapsDatabase.getSavedBoards(boardConfigs).forEach(({ mapId, pieces }) => {
    pieces.forEach(({ equipId }) => {
      if (equipId == null) return;
      const equip = equipById.get(equipId);
      if (!equip) return;

      const entry = getOrCreateEntry(equip.gameId, equip.stat);
      entry.count++;
      if (Number.isFinite(equip.tier)) {
        const clampedTier = Math.min(5, Math.max(1, equip.tier));
        entry.tierCounts[clampedTier]++;
      }
      entry.rooms.add(mapId);
    });
  });

  const total = Array.from(entries.values()).reduce((sum, entry) => sum + entry.count, 0);
  const list = Array.from(entries.values())
    .map((entry) => ({
      gameId: entry.gameId,
      stat: entry.stat,
      count: entry.count,
      tier: pickMostUsedTier(entry.tierCounts),
      regionGroups: groupRoomCodesByRegion(Array.from(entry.rooms), roomRegionLookup, roomNames)
    }))
    .sort((a, b) => b.count - a.count);

  return buildUsageTab({
    list,
    emptyText: t('mods.usageList.emptyEquipment'),
    totalLines: [
      t('mods.usageList.distinctEquipment').replace('{count}', list.length),
      t('mods.usageList.totalEquipmentPlacements').replace('{count}', total)
    ],
    createPortrait: (item) => {
      let spriteId = '';
      let equipName = 'Unknown Item';
      try {
        const equipData = globalThis.state.utils.getEquipment(item.gameId);
        spriteId = equipData.metadata.spriteId;
        equipName = equipData.metadata.name;
      } catch (e) { /* ignore */ }

      const stat = item.stat || 'ad';
      return {
        portrait: unwrapPortraitButton(api.ui.components.createItemPortrait({ itemId: spriteId, stat, tier: item.tier })),
        tooltipHtml: () => buildUsageTooltipHtml(equipName, item, stat)
      };
    }
  });
}

// =======================
// 7. Tab Shell
// =======================

function createUsageListTabs(creaturesPanel, equipmentPanel) {
  window.BAPanelStyle.ensureStyles();
  const container = document.createElement('div');
  container.className = 'usage-list-modal-content pixel-font-14';
  container.style.gap = '4px';

  const panels = { creatures: creaturesPanel, equipment: equipmentPanel };
  const { bar, buttons, setActive } = window.BAPanelStyle.tabBar([
    { id: 'creatures', label: t('mods.usageList.tabCreatures') },
    { id: 'equipment', label: t('mods.usageList.tabEquipment') }
  ], { onSelect: activateTab });

  function activateTab(id) {
    closeUsageListTooltip();
    setActive(id);
    for (const [panelId, panel] of Object.entries(panels)) panel.style.display = panelId === id ? 'flex' : 'none';
  }

  for (const [id, button] of Object.entries(buttons)) {
    const icon = document.createElement('img');
    icon.src = USAGE_TAB_ICONS[id];
    icon.alt = '';
    icon.className = 'pixelated';
    button.prepend(icon);
  }

  container.append(bar, creaturesPanel, equipmentPanel);
  activateTab('creatures');

  return {
    element: container,
    cleanup: () => closeUsageListTooltip()
  };
}

// =======================
// 8. Modal Orchestration
// =======================

function showUsageListModal() {
  console.log('Showing Usage List modal...');
  clearUsageListModalCleanup();

  try {
    const creaturesPanel = buildCreaturesTabContent();
    const equipmentPanel = buildEquipmentTabContent();
    const tabbedContent = createUsageListTabs(creaturesPanel, equipmentPanel);

    const modalDims = getUsageListModalDimensions();
    const modalRef = api.ui.components.createModal({
      title: t('mods.usageList.title'),
      width: modalDims.width,
      height: modalDims.height,
      content: tabbedContent.element,
      buttons: [
        {
          text: t('common.close'),
          primary: true,
          onClick: () => clearUsageListModalCleanup()
        }
      ]
    });

    tagUsageListModalElement(modalRef);
    usageListModalTabsCleanup = tabbedContent.cleanup;
    setupUsageListModalResponsiveLayout(modalRef, tabbedContent.element);

    console.log('Usage List modal displayed successfully');
  } catch (error) {
    console.error('Error showing Usage List modal:', error);

    api.ui.components.createModal({
      title: t('common.error'),
      content: `<p>${t('mods.usageList.errorGenerate')}</p>`,
      buttons: [{ text: 'OK', primary: true }]
    });
  }
}

// =======================
// 9. Entry Point & Exports
// =======================


if (api) {
  console.log('BestiaryModAPI available in Usage List mod');

  window.usageListButton = api.ui.addButton({
    id: USAGE_LIST_BUTTON_ID,
    text: t('mods.usageList.buttonText'),
    tooltip: t('mods.usageList.buttonTooltip'),
    primary: false,
    onClick: showUsageListModal
  });

  console.log('Usage List button added');
} else {
  console.error('BestiaryModAPI not available in Usage List mod');
}

console.log('Usage List mod initialization complete');

exports = {
  showUsageList: showUsageListModal
};

exports.cleanup = function() {
  console.log('[Usage List] Running cleanup...');

  closeUsageListModal();

  if (api?.ui?.removeButton) {
    api.ui.removeButton(USAGE_LIST_BUTTON_ID);
  }
  if (typeof window.usageListButton !== 'undefined') {
    delete window.usageListButton;
  }

  console.log('[Usage List] Cleanup completed');
};
