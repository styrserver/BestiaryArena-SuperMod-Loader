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
  abilityScenes: {"buildId":"2aEHDJ8tPCSDpP55-wcZh","at":"2026-12-25T14:05:32.252Z","status":"ok"},
  creatureCombat: {"buildId":"2aEHDJ8tPCSDpP55-wcZh","at":"2026-12-25T14:05:32.862Z","status":"ok"},
  inventoryItems: {"buildId":"2aEHDJ8tPCSDpP55-wcZh","at":"2026-12-25T14:05:33.960Z","status":"ok"},
  roomScripts: {"buildId":"2aEHDJ8tPCSDpP55-wcZh","at":"2026-12-25T14:05:35.189Z","status":"ok"},
  databaseNames: {"buildId":"2aEHDJ8tPCSDpP55-wcZh","at":"2026-12-25T14:05:33.047Z","status":"ok"},
  outfitsMounts: {"buildId":"2aEHDJ8tPCSDpP55-wcZh","at":"2026-12-25T14:05:34.744Z","status":"ok"},
  fastSimulation: {"buildId":"2aEHDJ8tPCSDpP55-wcZh","at":"2026-12-25T14:05:33.175Z","status":"ok"}
};
// END TOOL_RUNS


if (typeof window !== 'undefined') {
  window.toolRuns = { runs: TOOL_RUNS };
}
if (typeof module !== 'undefined') {
  module.exports = { runs: TOOL_RUNS };
}
