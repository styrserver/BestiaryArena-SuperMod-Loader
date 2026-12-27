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
  abilityScenes: {"buildId":"BK0tXXj7bqZ5vmlHN8Rx7","at":"2026-12-27T16:12:40.823Z","status":"ok"},
  creatureCombat: {"buildId":"BK0tXXj7bqZ5vmlHN8Rx7","at":"2026-12-27T16:12:41.491Z","status":"ok"},
  inventoryItems: {"buildId":"BK0tXXj7bqZ5vmlHN8Rx7","at":"2026-12-27T16:12:42.667Z","status":"ok"},
  roomScripts: {"buildId":"BK0tXXj7bqZ5vmlHN8Rx7","at":"2026-12-27T16:12:44.008Z","status":"ok"},
  databaseNames: {"buildId":"BK0tXXj7bqZ5vmlHN8Rx7","at":"2026-12-27T16:12:41.695Z","status":"ok"},
  outfitsMounts: {"buildId":"BK0tXXj7bqZ5vmlHN8Rx7","at":"2026-12-27T16:12:43.508Z","status":"ok"},
  fastSimulation: {"buildId":"BK0tXXj7bqZ5vmlHN8Rx7","at":"2026-12-27T16:12:41.836Z","status":"ok"}
};
// END TOOL_RUNS


if (typeof window !== 'undefined') {
  window.toolRuns = { runs: TOOL_RUNS };
}
if (typeof module !== 'undefined') {
  module.exports = { runs: TOOL_RUNS };
}
