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
  abilityScenes: {"buildId":"TE5s82VYl8JkH5aMXBAMY","at":"2026-12-03T13:45:26.266Z","status":"ok"},
  creatureCombat: {"buildId":"TE5s82VYl8JkH5aMXBAMY","at":"2026-12-03T13:45:26.793Z","status":"ok"},
  inventoryItems: {"buildId":"TE5s82VYl8JkH5aMXBAMY","at":"2026-12-03T13:45:27.930Z","status":"ok"},
  roomScripts: {"buildId":"TE5s82VYl8JkH5aMXBAMY","at":"2026-12-03T13:45:28.586Z","status":"ok"},
  databaseNames: {"buildId":"TE5s82VYl8JkH5aMXBAMY","at":"2026-12-03T13:45:26.912Z","status":"ok"},
  outfitsMounts: {"buildId":"TE5s82VYl8JkH5aMXBAMY","at":"2026-12-03T13:45:28.367Z","status":"ok"},
  fastSimulation: {"buildId":"TE5s82VYl8JkH5aMXBAMY","at":"2026-12-03T13:45:27.019Z","status":"ok"}
};
// END TOOL_RUNS


if (typeof window !== 'undefined') {
  window.toolRuns = { runs: TOOL_RUNS };
}
if (typeof module !== 'undefined') {
  module.exports = { runs: TOOL_RUNS };
}
