/**
 * When each tools/ drift check last ran, and against which game build.
 *
 * The block between the markers is rewritten by tools/tool-runs.mjs (recordRun) at the end of every
 * completed run of tools/check-creature-combat.mjs, check-ability-scenes.mjs, check-inventory-items.mjs,
 * check-room-scripts.mjs, check-database-names.mjs, check-outfits-mounts.mjs and check-fast-simulation.mjs.
 * Never edit it by hand.
 *
 *   buildId  Next.js build id of the game when the tool ran (changes on every deploy)
 *   at       ISO time of the run
 *   status   'ok' (nothing to do) or 'drift' (the tool reported differences)
 *
 * Mod_Settings.js compares these with the live game's build id and reminds Firebase admins to re-run
 * the tools when the game has been redeployed since.
 */
// BEGIN TOOL_RUNS
const TOOL_RUNS = {
  abilityScenes: {"buildId":"-ixj5NI_AAiec7iDseXZB","at":"2026-12-30T04:12:42.401Z","status":"ok"},
  creatureCombat: {"buildId":"-ixj5NI_AAiec7iDseXZB","at":"2026-12-30T04:12:43.069Z","status":"ok"},
  inventoryItems: {"buildId":"-ixj5NI_AAiec7iDseXZB","at":"2026-12-30T04:12:44.295Z","status":"ok"},
  roomScripts: {"buildId":"-ixj5NI_AAiec7iDseXZB","at":"2026-12-30T04:12:45.638Z","status":"ok"},
  databaseNames: {"buildId":"-ixj5NI_AAiec7iDseXZB","at":"2026-12-30T04:12:43.275Z","status":"ok"},
  outfitsMounts: {"buildId":"-ixj5NI_AAiec7iDseXZB","at":"2026-12-30T04:12:45.139Z","status":"ok"},
  fastSimulation: {"buildId":"-ixj5NI_AAiec7iDseXZB","at":"2026-12-30T04:12:43.424Z","status":"ok"}
};
// END TOOL_RUNS


if (typeof window !== 'undefined') {
  window.toolRuns = { runs: TOOL_RUNS };
}
if (typeof module !== 'undefined') {
  module.exports = { runs: TOOL_RUNS };
}
