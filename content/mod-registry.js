/**
 * Centralized Mod Registry: the only copy of the bundled mod lists.
 *
 * A classic script (not an ES module) so every context can load it and read globalThis.BestiaryModRegistry:
 * - background: importScripts (Chrome) / manifest_firefox.json background.scripts
 * - popup: <script> tag in popup/popup.html
 * - game page: injected by content/injector.js before local-mods.js
 *
 * To add a mod: add its filename below, add its popup.modDescriptions line in both locales (unless hidden),
 * then run `node tools/check-mod-lists.mjs`.
 */
(function (global) {
  'use strict';

  // Database mods - core functionality mods that load first
  const DATABASE_MODS = [
    'welcome.js',
    'inventory-database.js',
    'creature-database.js',
    'equipment-database.js',
    'tool-runs.js',
    'maps-database.js',
    'firebase-admins.js'
  ];

  // Official mods - included with the extension
  const OFFICIAL_MODS = [
    'Bestiary_Automator.js',
    'Board Analyzer.js',
    'Custom_Display.js',
    'Hero_Editor.js',
    'Highscore_Improvements.js',
    'Setup_Manager.js',
    'Team_Copier.js',
    'Tick_Tracker.js',
    'Turbo Mode.js',
    'Usage_List.js'
  ];

  // Super mods - enhanced/advanced mods
  const SUPER_MODS = [
    'Autoseller.js',
    'Autoscroller.js',
    'Battle_Helper.js',
    'Better Analytics.js',
    'Better Bestiary.js',
    'Better Boosted Maps.js',
    'Better Cauldron.js',
    'Better Codex.js',
    'Better Daycare.js',
    'Better Exaltation Chest.js',
    'Better Forge.js',
    'Better Highscores.js',
    'Better Hy\'genie.js',
    'Better Rune Recycler.js',
    'Better Setups.js',
    'Better Tasker.js',
    'Better Teleporter.js',
    'Better Yasir.js',
    'Cyclopedia.js',
    'Dice_Roller.js',
    'Depot Manager.js',
    'Hunt Analyzer.js',
    'Mod Settings.js',
    'Outfiter.js',
    'Raid_Hunter.js',
    'Manual Runner.js',
    'RunTracker.js',
    'Stamina Optimizer.js',
    'Awaken Tracker.js'
  ];

  // OT mods - community/social mods
  const OT_MODS = [
    'Challenges.js',
    'Quests.js',
    'Guilds.js',
    'VIP List.js',
    'Map_Editor.js'
  ];

  // Mods that are enabled by default for new users
  const DEFAULT_ENABLED_MODS = [
    'database/welcome.js',
    'database/inventory-database.js',
    'database/creature-database.js',
    'database/equipment-database.js',
    'database/tool-runs.js',
    'database/maps-database.js',
    'database/firebase-admins.js',
    'Official Mods/Bestiary_Automator.js',
    'Official Mods/Board Analyzer.js',
    'Official Mods/Highscore_Improvements.js',
    'Official Mods/Setup_Manager.js',
    'Official Mods/Usage_List.js',
    // Super Mods enabled by default (user-toggleable in popup)
    'Super Mods/Autoseller.js',
    'Super Mods/Cyclopedia.js',
    'Super Mods/Hunt Analyzer.js',
    // Hidden Super Mods - enabled by default since users can't toggle them in popup
    'Super Mods/Mod Settings.js',
    'Super Mods/RunTracker.js',
    'Super Mods/Outfiter.js'
    // All other mods are disabled by default - users must manually enable them
  ];

  // Mods that should be hidden from the UI (utility/system mods)
  const HIDDEN_MODS = [
    'welcome.js',
    'inventory-database.js',
    'creature-database.js',
    'equipment-database.js',
    'tool-runs.js',
    'maps-database.js',
    'firebase-admins.js',
    'Mod Settings.js',
    'RunTracker.js',
    'Outfiter.js'
  ];

  function getAllMods() {
    return [
      ...DATABASE_MODS.map(name => `database/${name}`),
      ...OFFICIAL_MODS.map(name => `Official Mods/${name}`),
      ...SUPER_MODS.map(name => `Super Mods/${name}`),
      ...OT_MODS.map(name => `OT Mods/${name}`)
    ];
  }

  function getModCounts() {
    const counts = {
      database: DATABASE_MODS.length,
      official: OFFICIAL_MODS.length,
      super: SUPER_MODS.length,
      ot: OT_MODS.length
    };
    return { ...counts, total: counts.database + counts.official + counts.super + counts.ot };
  }

  global.BestiaryModRegistry = Object.freeze({
    DATABASE_MODS,
    OFFICIAL_MODS,
    SUPER_MODS,
    OT_MODS,
    DEFAULT_ENABLED_MODS,
    HIDDEN_MODS,
    getAllMods,
    getModCounts
  });
})(globalThis);
