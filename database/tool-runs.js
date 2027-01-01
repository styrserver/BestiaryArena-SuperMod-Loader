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
  abilityScenes: {"buildId":"Fa2qSMKZx5IkC8ScnLyHY","at":"2027-01-01T00:39:13.484Z","status":"ok"},
  creatureCombat: {"buildId":"Fa2qSMKZx5IkC8ScnLyHY","at":"2027-01-01T00:39:14.289Z","status":"ok"},
  inventoryItems: {"buildId":"Fa2qSMKZx5IkC8ScnLyHY","at":"2027-01-01T00:39:15.762Z","status":"ok"},
  roomScripts: {"buildId":"Fa2qSMKZx5IkC8ScnLyHY","at":"2027-01-01T00:39:17.078Z","status":"ok"},
  databaseNames: {"buildId":"Fa2qSMKZx5IkC8ScnLyHY","at":"2027-01-01T00:39:14.474Z","status":"ok"},
  outfitsMounts: {"buildId":"Fa2qSMKZx5IkC8ScnLyHY","at":"2027-01-01T00:39:16.587Z","status":"ok"},
  fastSimulation: {"buildId":"Fa2qSMKZx5IkC8ScnLyHY","at":"2027-01-01T00:39:14.609Z","status":"ok"}
};
// END TOOL_RUNS


if (typeof window !== 'undefined') {
  window.toolRuns = { runs: TOOL_RUNS };
}
if (typeof module !== 'undefined') {
  module.exports = { runs: TOOL_RUNS };
}
