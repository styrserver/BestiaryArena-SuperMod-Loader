# Game Internals

`database/*` globals, game rules and server endpoints.

- [Game mechanics and mod databases](#game-mechanics-and-mod-databases)
- [Server API](#server-api)

## Game mechanics and mod databases

The `database/*` globals and the game rules they describe. Client state is documented in [Game State API](game_state.md#state-api).

### Mod Databases (`database/*`)

Scripts in `database/` run before game mods and expose `window.*` globals (static game data and lookup helpers) so mods do not hardcode creature, equipment or map lists.

- `creatureDatabase` and `equipmentDatabase` poll `state.utils` and start as a **placeholder object**; real data is merged into that same object later. Caching the global early is safe, but arrays are empty and lookups return `null` / `[]` until init finishes. Never reassign these globals; mutate in place (see [Game integration gotchas](mod_development_guide.md#game-integration-gotchas)).
- `mapsDatabase` and `inventoryDatabase` are ready at load. `mapsDatabase` getters scan `state.utils.ROOMS` live and may return empty results while room data loads, so call them at use time and prefer them over the static snapshots (`ALL_MAPS`, ...).
- Use optional chaining (`window.creatureDatabase?.findMonsterByName?.(n)`) and handle empty results.
- `window.FirebaseAdminsAPI` is documented in [chat_documentation.md](chat_documentation.md#firebase-admins-api).

#### `window.creatureDatabase`

Source: `database/creature-database.js`.

Data:

- `ALL_CREATURES` — obtainable creatures only (built from `state.utils`; map-only species are in `UNOBTAINABLE_CREATURES`). These arrays are reassigned when the database hydrates, so read them at use time, never into a load-time constant.
- `UNOBTAINABLE_CREATURES`, `NON_AWAKENABLE_CREATURES`, `NON_SCROLL_CREATURES`, `EVENT_CREATURES` (read from the game: creatures whose metadata `queryTags` hold `"event"`; filled in place when the registry is scanned, so it is empty before that)
- `CYCLOPEDIA_EXTRA_CREATURES`, `CYCLOPEDIA_HIDDEN_CREATURES`, `SHINY_ALIAS_CREATURES`, `BOSS_ALIAS_CREATURES` (display-only room bosses, e.g. Hemorrhage = nicknamed Clot; see "Villain / room-script creature mechanics" below)
- `ALL_GAZER_GAME_IDS`, `MYSTIC_GAZER_GAME_ID`
- `getMapMonsterBaseStats(name, speciesBaseStats)` (map-only creature stats computed from the species `baseStats`; see "Map creature stats" below), `getCreatureCombatData(gameId)` (ability constants snapshot; see "Per-creature ability constants"), `MONSTER_STAT_DISPLAY_CONFIG`

Lookups:

- `getMonsterById(gameId)` → the raw game monster (no `gameId` merged in) or `null`. Use this instead of calling `state.utils.getMonster` in a mod.
- `findMonsterByGameId(gameId)` → `{ gameId, ...monster }` or `undefined`.
- `findMonsterByName(name)` → same shape (`undefined` on a miss); case-insensitive; resolves shiny alias and boss alias display names.
- `getMonsterNameMap()` → cached lowercase name → `{ monster, gameId, index }`. All lookups share one cached scan of `state.utils.getMonster`; until the game's monster registry is ready they return an uncached empty result, so an early call is retried later.
- `getAllMonstersWithPortraits()`, `getMonsterPortraitUrl(...)`, `getMonsterPortraitUrls(...)`

Classification predicates (take a creature name unless stated):

- `isEventCreatureName`, `isNonScrollCreatureName`, `isGazerCreatureName`,
  `isCreatureAwakenableName`, `isShinyProgressCreatureName`, `isGazerMonster(monster)`

Display / picker helpers:

- `resolveCreatureDisplay(name)`, `creatureHasShinyVariant(name)`,
  `filterMonstersForCreatureDisplay(...)`, `monsterMatchesCreatureDisplay(...)`,
  `getDisplayNameForOwnedMonster(monster)`, `buildOldOutfitsCss(...)`
- Name lists: `getCyclopediaCreatureNames()`, `getCreaturePickerNames()`,
  `getAutoscrollAutosellerCreaturePickerNames()`, `getGazerCreatureNames()`,
  `getShinyProgressCreatureNames()`

**Used by**

- `Autoseller` (`findMonsterByGameId`, `EVENT_CREATURES`)
- `Awaken_Tracker` (`ALL_CREATURES`, `NON_AWAKENABLE_CREATURES`, `UNOBTAINABLE_CREATURES`, finders)
- `Better_Tasker` (finders)
- Also `Autoscroller`, `Better_Analytics`, `Better_Teleporter`, `Cyclopedia`, `Depot_Manager`, `Hunt_Analyzer`, `Manual_Runner`, `Mod_Settings`, `Challenges`, `Map_Editor`, `Quests`, `content/event-competition.js`

##### Villain / room-script creature mechanics

Findings from the native game chunks (`https://bestiaryarena.com/_next/static/chunks/*.js`).
Nothing in the game keys off a creature's `nickname`; a creature behaves differently because of
its **villain flag** plus a **per-room script variable**. Re-verify against the live chunks after
a game update.

World defaults (`979-*.js`):
`_customRoomVariables = { halloweenSlimeMaxSpawn: 0, halloweenPaleCountAbilityDurationMs: null }`.
Floor numbers below are the Cyclopedia / in-game 0-15 indices. Room scripts are keyed by the **room file name** (`setupGameMap` runs `scripts[file.name]`), and a
room's `floorFiles` picks the file per floor. Scripts set the variables at world creation; creature
code reads them only when `actor.villany.wasSpawnVillain` is true, so a player-owned copy is
unaffected. Player-facing text for each script lives in `mapsDatabase.ROOM_SCRIPT_NOTES` (keyed by
script name); `mapsDatabase.getRoomScriptNotes(room)` groups a room's floors by their live
`floorFiles[i].name`, so floor ranges are never hardcoded. The Cyclopedia map stats panel and a
boss alias's "Special ability" column (`BOSS_ALIAS_CREATURES[].roomScript`) both read from it. To
document a new script, add one `ROOM_SCRIPT_NOTES` entry (plus a `roomScript` on a boss alias if it
has a nicknamed creature).

| Room (floors) | Script | Effect |
| --- | --- | --- |
| `crhw` Halloween Mansion (6-10) | `crhw2` | `halloweenSlimeMaxSpawn = 9`; on game start every villain gets `setAwaken(true)` |
| `crhw` (11-15) | `crhw3` | `halloweenPaleCountAbilityDurationMs = maxDurationTicks` in ms (Pale Count bats last the whole fight, end on his death) |
| `vcage` (0-5) | `vcage1` | villain Witches (`witch-perma-frog`): frog spell hits a fixed 18-tile set instead of a 5x5 diamond around the target, recast cooldown halved, AP -50% |
| `vcage` (6-10) | `vcage2` | same as `vcage1` |
| `vcage` (11-15) | `vcage3` | same `witch-perma-frog` behaviour, AP -80%; other villains AD -40% |
| `vmama` (0-5 / 6-15) | `vmama1` / `vmama2` | villain spiders awakened, raised to at least 1002 max HP |
| `edanni` (0) | `edanni1` | villains tagged `regular-spider-annihi`: ability cooldowns staggered evenly (`baseCooldown / n * i`) |
| `edanni` (6) | `edanni7` | villains tagged `minotaur-mage-annihi` get an extra "closest enemy, range 999" target selection |
| `edanni` (11 / 12 / 13) | `edanni12` / `13` / `14` | flat villain stat cuts: MR -30/-50/-25, armor -50/-50/-25, and AD -10 / AP -55 / AP -40 |
| `edvamp` (6-10) | `edvamp2` | villains tagged `vampire-bride-bloody-crypt` get `vampire-bride-spawn-heart-at-pool`: heart spawns on tile 111/112 if free |

These are all 13 room scripts in the game's main bundles (only the chunks the home page loads were
checked; lazily loaded chunks could hold more). Every script has a `ROOM_SCRIPT_NOTES` entry.

The note text is hand-written (the scripts are minified code), so drift is checked two ways, both
using `mapsDatabase.extractRoomScripts` / `diffRoomScripts` and the `ROOM_SCRIPT_FINGERPRINTS`
block in `maps-database.js`. They report `NEW` (script with no note), `CHANGED` (a script's
numeric/string literals differ from the fingerprint stored when its note was reviewed) and
`REMOVED`:

- **Manual:** `node tools/check-room-scripts.mjs` downloads the game's chunks. Exit code 1 means
  review the flagged scripts, fix `ROOM_SCRIPT_NOTES`, then run it with `--update` to rewrite the
  fingerprint block; exit code 2 means the download or the extraction pattern failed (never read as
  OK).
- **Automatic, Firebase admins only:** `Mod_Settings.js` (`runAdminRoomScriptCheck`) runs the same
  check about 20 s after load, at most once per 24 h (`localStorage` key
  `ba-room-script-check-last`, stamped only after a completed check), and reports drift to the
  popup Error Log as source "Room script check". For each new set of problems (signature kept in
  `ba-room-script-check-reported`, so unchanged drift is not re-alerted daily) it also shows a toast
  and auto-downloads `room-script-report-<date>.txt` (`mapsDatabase.buildRoomScriptReport`), written
  as a self-contained task to paste to Claude: TASK, STEPS (which files to edit, the check/`--update`
  commands, patch notes), NOTE STYLE, PROBLEMS with an ADD / REWRITE / DELETE action each, one
  section per script (room usage, current note, fingerprints, the numbers and strings in the live
  source, the minified source) and all existing notes as a style reference. If the browser blocks the download, the toast points to
  the Error Log instead. Non-admins never run it or make the requests.

**Clot / Hemorrhage.** Hemorrhage is a Clot (`gameId` 127) placed by room `crhw`
(Halloween Mansion floors 6-10) as `{ id: 127, level: 125, nickname: "Hemorrhage" }`. Clone cap
(`o$` component, `skill.src: "summonslime"`):

```js
cap = MAX_SPAWN_COUNT + 1 + (owner.awaken ? AWAKEN_EXTRA_SPAWN : 0);  // 2 + 1 (+1)
if (owner.villany.wasSpawnVillain) cap += world._customRoomVariables.halloweenSlimeMaxSpawn;
if (original.hp.isAlive + original.spawnList.length >= cap) return;   // else spawnSlime()
```

Player-owned or ordinary-room Clot: 3 (4 awakened). Villain Clot in a `crhw2` room: 12 (13
awakened). Constants: `MAX_SPAWN_COUNT 2`, `AWAKEN_EXTRA_SPAWN 1`, `STARTING_HP 5`,
`BASE_COOLDOWN_MS 12000`, `CDR_PER_AP 80`. When the cap variable is `> 0`, each clone gets a random
T5 HP equipment piece instead of copying the mother's; clones killed under a villain mother bump
`world.killedClot`; an awakened mother's death promotes a living clone.

**Loader representation.** `BOSS_ALIAS_CREATURES` (`{ displayName, gameId: 127, baseSpecies:
'Clot', bossOnly: true }`) gives Hemorrhage its own Cyclopedia / picker entry.
`resolveCreatureDisplay()` reports `bossOnly: true`; boss entries never match owned monsters, have
no shiny variant, and count as event creatures. Cyclopedia shows Clot's species stats; the room's
level 125 and the cap rules are not modelled.

##### Map creature stats

An actor's stats are `scaledBaseStats[stat] = scaleStat({ stat: baseStats[stat], level, geneValue: genes[stat] })` (actor constructor, chunk 509; `state.utils.scaleStat`). Fitted constants: `ceil(stat*0.2 + stat*0.8*(level/50 + gene/20)/2)`. No map-only creature has stored stats: Map-only means a name in `UNOBTAINABLE_CREATURES`; there is no stored level list. The level is read at runtime from the highest-level room actor of that species (`getMapMonsterRoomLevel()`; no board, no scaling), and `getMapMonsterBaseStats()` scales the species `baseStats` at max genes (20) with no equipment, which is what Cyclopedia and the Lua export show.

Genes and equipment are not read because room actors only carry them optionally and the room data is not in the chunks (it only exists at runtime). A room can give its own copy different numbers, so these are not always what a creature has in a fight. Checked 2026-10-31 against the old stored totals: seven matched exactly (Old Giant Spider, Willi Wasp, Dead Tree, Earth/Magma Crystal, Morguthis, Grynch Clan Mastermind). The old totals that differed, now replaced by the formula, were: Rahemos (fits genes of about 24 on every stat), Regeneration Tank (HP exactly 2x), the four Tibian Legends (about 1.86x on every stat, so not equipment alone), and Cobra Statue, Dharalion, Energy Crystal, Obelisk, Omruc and Monster Cauldron (unexplained or partly gear). Multi-floor quest rooms also scale monsters +20% per floor.

##### Awakened ability availability

The Cyclopedia awaken button is data-driven (`isCreatureAwakenableName` in `creature-database.js`). A creature's ability is `skill.TooltipContent`, either `() => ...` (takes no props, so no awakened text) or `t => ...` (reads `awaken`). The button shows when the tooltip takes props, so Orshabaal and Monster Cauldron (and therefore Tentugly) have none. A boss alias is judged by its base species (`findMonsterByName` resolves it by `gameId`), so Hemorrhage follows Clot, whose tooltip also takes no props. Gazers, `EVENT_CREATURES` (non-alias) and `NON_AWAKENABLE_CREATURES` are still excluded by name: they have awaken-aware tooltips, but the loader treats them as not awakenable, and the game chunks hold no rule for it.

##### Other hidden game mechanics (chunk review, 2026-10-31)

Found by downloading every chunk in the build manifest (`/_next/static/<buildId>/_buildManifest.js`,
59 files including lazy page chunks) and searching the minified source. Re-verify after a game
update. Nothing here is read by a mod yet unless stated.

**Hidden pages.** The manifest lists these Next.js pages besides `/` and `/game`:

| Page | What it is | Loader use |
| --- | --- | --- |
| `/abilities` | "Abilities viewer" | Ability script data is already used for the Units / ability-CD previews |
| `/recolor` | "Color palette editor" with image import (drop zone, color filter) | none |
| `/seasons` | Season / rank-badge info page ("Awakening system", "Phoenix Evoker", "Challenger") | referenced by `Cyclopedia.js`, `Mod_Settings.js` |
| `/admin` | Server-gated admin tools | only the admin check in `Mod_Settings.js` / `firebase-admins.js`; do not call its endpoints |
| `/background`, `/iframe`, `/iframe-obs-2`, `/iframe-obs-3`, `/iframe-obs-4`, `/promo-chest`, `/promo-scroll` | embed, stream-overlay and promo pages | none |
| `/profile/[player]` | Public player profile (the README links to it) | none |

Full page list from the live build manifest (build `G63aArHsrfaeZKknNhxai`, checked 2026-11-04): `/`, `/game`,
`/profile/[player]`, `/abilities`, `/recolor`, `/seasons`, `/admin`, `/background`, `/iframe`, `/iframe-obs-2`,
`/iframe-obs-3`, `/iframe-obs-4`, `/promo-chest`, `/promo-scroll` (plus Next.js internals `/_app`, `/_error`; every
page also exists under the `/pt` locale prefix). No video or movie page exists. `manifest.json` injects content
scripts only on `/game` and `/pt/game`; `host_permissions` covers the whole site, so the other pages are reachable
but get no mods. To refresh the list: read `buildId` from the home page HTML, then
`curl https://bestiaryarena.com/_next/static/<buildId>/_buildManifest.js`.

The only non-tRPC `/api/` route found in the chunks is `/api/player-count`. The full tRPC procedure inventory (170 procedures) and the server-authoritative battle flow are in
[game_internals.md](#server-api).

**World state flags.** The world constructor (`979-*.js`) initializes, besides
`_customRoomVariables`:

```js
this.roomId = "";
this.killedGummy = 0;
this.killedClot = 0;
this.tentuglyTransformed = false;
this.wcEventWin = false;
this.grynchBAllyGoblinAchievement = false;
this.calculateExtraRankPoints = () => 0;
this.gameEndCondition = { villains: [], nonVillains: [] };
```

| Flag | Set by |
| --- | --- |
| `killedGummy` | `++` when a summoned Gummy dies |
| `killedClot` | `++` when a villain Clot clone dies (`o$` skill, see Hemorrhage above) or a villain `o3` Clot dies |
| `tentuglyTransformed` | `true` when Tentugly casts its transform |
| `grynchBAllyGoblinAchievement` | `true` when Grynch's mind control hits an actor on the other side from Grynch |
| `wcEventWin` | `true` when the World Cup event ends with the villain score at 0 |
| `calculateExtraRankPoints` | Replaced by one creature type to return the count of living spawn-villains carrying its misc tag; the result is added to the win's rank points |

No client code reads the five counters/booleans, so they are most likely checked server-side as
achievement conditions. This is inferred from the source, not confirmed in the live game. The
achievements UI exists (`trophyRoom` category `achievements`, text "Requires achievement").
`calculateExtraRankPoints` is read by the end-of-game handler, which sends
`rankPoints` and `readableGrade` in the `setState` victory/defeat event.

**World Cup event room.** `isEvent()` is true when `world.roomId` equals one fixed room id. In it
a scoreboard counts villain vs non-villain points, `buffTeam` is applied to the scoring side, and
the game ends with a "Red wins!" / "Green wins!" text on tile 82. Creatures tagged
`immuneToWcEventMindControl` ignore the event's mind control.

**Creature tags.** Set with `tags.add("...")` in the creature constructors. Counts are uses in
the bundle. None are referenced by the loader.

| Tag | Uses | Meaning (from context) |
| --- | --- | --- |
| `cantChangeVillany` | 34 | `villany.canChangeVillany` is false, so `villany.setVillain` cannot flip the creature to the other side |
| `shamanCantRevive` | 23 | verified: an Orc Shaman's revive on a kill skips a killed actor with this tag |
| `disableSkullHelmet` | 22 | verified: the Skull Helmet health-pool passive is disabled on the owner |
| `ghostCantRevive` | 17 | not verified: no `tags.has("ghostCantRevive")` reader found in the chunks; probably the ghost-revive equivalent of `shamanCantRevive` |
| `noImpactAnalyser` | 15 | not verified: summons such as Gummy carry it |
| `monsterCauldronShouldNotRevive` | 7 | verified: Tentugly's transform skips actors with this tag (no HP drain, no revive) |
| `noXPDrop` | 3 | gives no XP |
| `immuneToWcEventMindControl` | 3 | see World Cup event room |
| `playerMonster` | 2 | marks player-owned monsters; used to count living player creatures for rank points |
| `grynchObstacle`, `grynchBarrel`, `grynchGoblinGumslinger` | 1 each | Grynch encounter objects |
| `hitByWaterElementalBall`, `regenerationTank`, `obelisk`, `hasPaladinArmor`, `witch`, `witchHat`, `vampSlippers`, `wasp` | 1 each | per-creature bookkeeping |

**Tentugly floor effects.** When Tentugly transforms it creates four floor entities named
`tentuglyFloorA` to `tentuglyFloorD` on tiles 125, 126, 140 and 141. Their effect is not modelled
by the loader.

Transform (from the `ll` class in the game chunk): every enemy without the
`monsterCauldronShouldNotRevive` tag is, in turn, either dropped to 1 HP with true damage (only
when `world.floor > 0`) or, if dead, revived with 1 HP. It then summons tentacles around tile 129.
Tentugly is not a species: the game builds a Monster Cauldron (`gameId` 83, class `la` metadata)
and renames it to "Tentugly" at transform. The loader therefore lists it as a `BOSS_ALIAS_CREATURES`
entry (`baseSpecies: 'Monster Cauldron'`), so Cyclopedia shows the Cauldron's stats and abilities,
and its Special ability text comes from `CREATURE_ABILITY_NOTES` in `database/creature-database.js`.
Tentugly is no longer in `CYCLOPEDIA_HIDDEN_CREATURES`.

**Room-script check coverage gap.** `tools/check-room-scripts.mjs` (`loadChunks()`) scans only
chunk URLs found in the HTML of `/`. The build manifest lists more, including the large
`pages/game` and numbered chunks. The 13-script count above may be a lower bound. To widen the
scan, also read `_buildManifest.js` and rerun the tool.

##### Combat engine rules (chunk review, 2026-10-31)

Read from `509-*.js` (actor, HP, cooldown, movement, stun, modifier classes), `979-*.js` (world,
tick engine) and the shared constants module (`88057`, in `_app-*.js`). Minified names in
parentheses. Re-verify after a game update. Per-creature numbers are in
`CREATURE_COMBAT_DATA` in `database/creature-database.js` (see "Per-creature ability constants" below).

**Time.** 1 tick = 62.5 ms (`Qb`, 16 ticks/s). `ms -> ticks = round(0.016 * ms)` (`HX`),
`ticks -> ms = round(62.5 * ticks)` (`aD`). A battle ends in a draw at `maxDurationTicks = 1440`
(`V7`, 90 s). Win check (`getWinner`, run every tick): players win if every villain is dead (checked
first, so a simultaneous wipe is a player win); villains win if every player unit is dead **or**
`tick >= maxDurationTicks`. So timing out is a loss, not a separate draw result. The world also has
`serverPlay()`, which loops `_advanceTick()` until a winner exists and returns
`{ villainsWon, ticks, draw, crash }` (an exception counts as a villain win with `crash: true`).
That is the same engine running headless, which is how the server reproduces a battle from its
seed. Board Analyzer's Fast simulation runs it that way in the page: see `docs/game_updates.md`.
Each tick the world pops scheduled actions,
dispatches queued events, then calls `notifyTick` on every entity. If the timer runs late, the tick
engine replays the missed ticks (`floor(lag / interval)`) before scheduling the next one, so
results do not depend on frame rate. The RNG is `xoroshiro128plus(seed)`; helpers are `dice.d6/d10/d20`,
`advantageRoll`, `shuffle`, `sampleFrom`.

**Grid.** The world is 15 x 11 (`YO`); the playable area is 10 x 10 starting at x=2, y=0 (`t0`).
Neighbours are 8-directional. Range distance is Chebyshev (`max(|dx|, |dy|)`). Pathfinding is A*
with cost 1 for cardinal and sqrt 2 for diagonal steps and a Manhattan heuristic. A path counts as
found once the goal is within the wanted range.

**Tier enum** (`Vf`): `STARS_0..STARS_4` = 0-4, `SEALED_5` = 5, `AWAKEN_6` = 6. Level caps by tier:
30 / 35 / 40 / 45 / 50 / 50 / 99. Genes range 1-20 per stat. Max level is 99. `hundo` = total
genes >= 100 **and** tier `AWAKEN_6` **and** level >= 99.

**Stat scaling** (`sn`), with `maxLevel = 50` even for levels above 50:

```js
scaled = ceil(stat * 0.2 + stat * 0.8 * (level / 50 + gene / 20) / 2)
```

So a level-99, gene-20 monster scales to about 1.99x the base stat. `speed` and `attackDelayTicks`
are **not** scaled. A villain's `floorGeneMultiplier = genes.ap / 20`.

**Stat modifiers** (`14973`, used by `ad`, `ap`, `attackDelay`, `armor`, `magicResist`, `speed`,
`lifesteal`). Flat and percentage modifiers are kept separately:

```text
value = round(flat) + round(flat) * percent        // then clamped to min / max
percent = r2(1 - prod(1 - p for p > 0)) - r2(1 - prod(1 - |p| for p < 0))   // r2 = round to 2 dp
```

Positive and negative percentages each combine multiplicatively (diminishing returns), then are
subtracted. A percentage below -1 throws. Min values: `ad` 0, `ap` 0, `armor` 0, `magicResist` 0,
**`attackDelay` 3 ticks (187.5 ms)**. Default attack delay is `mL = 2000 ms` (32 ticks) when a
creature's metadata sets none. Because armor and MR are floored at 0, negative resist never
amplifies damage.

**Damage** (`HP.calculateAppliedDamage`):

```js
if (type !== "trueDamage") dmg *= 100 / (100 + (type === "physical" ? armor : magicResist));
dmg = max(floor(dmg), 0)              // 0 damage is a no-op; HP floors at 0
```

Damage types are `physical`, `magic`, `trueDamage`. Each armor/MR point is worth `1/(1+x/100)`, so 100
armor halves physical damage. Healing is `floor(abs(points))`, capped at `max - hp`, and runs
through the before-healing hooks. Lifesteal is `lifesteal.currentValue / 100`.

**Damage hooks.** `addOnBeforeApplyingDamage({ fn, priority })` handlers run highest priority first and
each can rewrite the damage. The named priorities (`l` table) show the exact order the game resolves
effects in:

| Priority | Names |
| --- | --- |
| 100 | `RAHEMOS_PEACE`, `VLADRUKH_DMG_CAP` |
| 90 | `GOLDEN_ARMOR_ZHONYA` |
| 62 / 61 | `BEHEMOTH_DMG_REDUCTION` / `AMAZON_ARMOR_BLOCK` |
| 60 | `BAT_INVULNERABILITY`, `DODGE` |
| 50 | `NIGHTSTALKER_INVULNERABILITY`, `GRYNCH_REFLECT_IMMUNITY`, `GRYNCH_BARREL_AOE`, `WILLI_WASP`, `ECTOPLASMIC_SHIELD`, `YETI_AUTO_ATTACK_SNOW`, `GREEN_DJINN_JAR`, `GHOST_AWAKEN_CHANNEL` |
| 10 | `AMAZON_HELMET_REDUCTION` |
| 5 | `CORYM_VANGUARD_PASSIVE`, `DWARF_GUARD_PASSIVE`, `DEMON_ARMOR_REDUCTION` |
| -99 | `ORC_BERSERKER_AWAKEN_IMMORTALITY` |
| -100 / -101 | `AMULET_OF_LOSS` / `DEMON_NON_FATAL` |

Before-healing hooks have one named priority: `50_REDUCE_HEAL`. Dodge runs before every other
50-or-lower effect, and Amulet of Loss runs after everything else, so it sees the final damage.
Kill credit (`participation`) lasts 8000 ms (128 ticks) after the last damaging hit.

**Cooldowns** (`40159`). A cooldown counts down by 1 per tick and can only be refreshed to a
higher value (`addNonStackingCooldown`). `setBaseCooldown(n)` keeps the same fraction of the cooldown
remaining. Every actor has `cooldown.autoAttack`, whose base follows `attackDelay`. The ability
cooldown is a separate `abilityCooldown`. Creatures built on the common pattern (seen in the Orc
Leader-style classes; not checked for all 135) rebuild its base on every cooldown-reduction update
as `max(COOLDOWN_MS_in_ticks * percentageBasis + flatTicks, MIN_COOLDOWN_TICKS)`. That is how
equipment CDR and `CDR_PER_AP` apply.

**Walking** (`61256`). Step time depends on the speed stat `s`:

```js
e = s > -261.29 ? max(floor(857.36 * ln(s / 2 + 261.29) - 4794.51), 1) : 1;
stepMs = floor(100000 / e);            // walk cooldown = round(0.016 * stepMs) ticks
```

Example (computed from the formula): speed 100 -> 787 ms per step, about 1.27 steps/s. A diagonal step doubles the walk
cooldown. Wander cooldown is `walk cooldown * 2`. Idle wandering picks a random cardinal neighbour.
`Map_Editor.js` already has this formula (`nativeWalkCooldownTicksFromSpeed`).

**Targeting and the attack loop.** Each tick a living, non-stunned actor runs its `onTick`: with
a target, it attacks if the auto-attack cooldown is ready and the target is in range, otherwise it
walks toward it; with no target it asks `targetSelection.tryFindTarget()`, and if that finds
nothing and it can wander, it wanders. Default selection (`findByDistance`, criteria
`"closest"`) takes enemies that are alive, **not invisible**, and reachable by path within range,
sorted by **Euclidean** distance (nearest first). `"farthest"` takes the last. `findByHPPercent`
(`"lowest"` / `"highest"`) sorts by HP fraction, then distance. Target selectors can be stacked with
priorities (`ELVISH_BOW` 10, `CYC_DRONE_JUMP_TARGET` 1, `ANNI_MINO_MAGE` 1, `DEFAULT` 0).
While mind-controlled, an actor runs the mind-control effect's `onTick` instead of its own.

**Stun** (`40589`). A non-stacking cooldown: a new stun only matters if it is longer than what is
left. A stunned actor skips `onTick` entirely, but its cooldowns and passives keep ticking
(`notifyTick` still runs). `setIgnoreStun(fn)` registers immunities; an ignored stun fires
`onStunIgnored` instead.

**Other actor status components.** `invisibility` (counted stack; enemy targeting skips invisible
actors), `silenced` (counted), `cantBeDisplaced` (stack), `mindControl` (immunity list; an actor
cannot control itself), `setAwaken` / `setTempAwakenModifier` (stacked temporary awaken, so effects
can wake a unit for part of a fight). The actor event list shows which status effects exist:
`onSlow`, `onPoison`, `onBuff`, `onDebuff`, `onDisarmed`, `onHealReduction`, `onDisplaced`.

**Per-creature ability constants.** The chunk holds 135 creature metadata entries (119 have a
`gameId`; the rest are summons such as Larva or Bat), plus event variants written as
`{...Base, queryTags:[..., "event"], skill:{...}}` (Football Elemental also lists spriteId / corpseId before queryTags) (Clot = Slime, Reindeer = Deer B, Dwarf
Merrymancer, Gummy Raider). A variant inherits its base's numbers and overrides those its own
tooltip reads; its id comes from its own `name` or the first creature name its tooltip prints.
The snapshot has 128 creatures. Still missing: Chubby / Spiky / Psychic / Sturdy / Mystic Gazer
(their metadata is not in either shape the tool reads). For each, the numbers its ability tooltip
reads (cooldowns, durations, damage bases, AP ratios, caps) are read live from the game, with the `CREATURE_COMBAT_DATA`
snapshot in `database/creature-database.js` (keyed by `gameId`) as fallback; see "Live creature data" in `docs/game_updates.md`. Only plain numbers are kept (nested
tables such as `EXORI_CD_MS`, fractions and references are skipped). `*_TICKS` constants are stored
in ms under a `*_MS` name. `ad: null` means the 2000 ms default attack delay. Numbers written inline in a
creature's class instead of a constant object are stored beside `c`, each only when the class holds
exactly one literal (a ranged/melee switch or a computed value is left out): `r` attack range
(`rangeComponent ... range:4`; `99` is the game's own unlimited reach), `rc` whether it is a ranged
creature (`rangedCreature`), `ic` first-cast delay in ms (`initialCooldownTicks`, skipped when the
constants already hold an `INITIAL_*COOLDOWN*`). `getCreatureCombatData` returns them as `range`,
`ranged`, `initialCooldownMs`. `s` lists the creature's summons (`[{ n, st: baseStats, r?, rc?, ic? }]`,
returned as `summons`): summon metadata has no creature id, so each one is tied to its owner by
`new <summonClass>(` inside the owner's class, else by the owner's tooltip reading `<summonVar>.baseStats`,
else by sitting right after the owner's class with no other metadata between (the game's layout when another
module spawns it; a heuristic). The tooltip rule matches a whole word (plural ok) inside a string literal and
blanks longer creature names first ("Ancient Scarab" does not hold "Scarab"). The tool prints `WARN` for
summons it cannot place (currently Trash and Ball, map objects) instead of dropping them silently.
`describeSummonOwnerRows(gameId, summon, formatTicks)` picks the owner constants that feed a summon: keys with a
word of the summon's name (`WOLF_BASE_HP` for War Wolf) or `USER` / `PARENT` / `SPAWN` (`HP_PER_USER_AP`).
`describeCreatureCombatSections(gameId, formatTicks, withExtra, { ap, ad })` (Cyclopedia, Better Bestiary) returns readable
rows instead of raw constants: `base + scaling * stat` as one total with its `formula`, the AP-shortened cooldown
(`max(base - CDR_PER_AP * ap, MIN_COOLDOWN)`), engine-only constants dropped. `*_AP_RATIO` beside a percentage base counts
whole percents (divided by 100). Constants whose game formula differs are listed in `COMBAT_NO_TOTAL_KEY`. Without the
stats (Map Editor) every constant stays a row of its own. A second `Minotaur Archer` entry (the "Old
Minotaur Archer" boss: lifesteal below 25% HP) is not the playable one; the tool uses the registry
`34:{constructor:..,metadata:..}` to pick the entry the game builds per id.

- Read it with `creatureDatabase.getCreatureCombatData(gameId)` ->
  `{ name, attackDelayMs, constants }` or `null`.
- The Cyclopedia creature page uses it for a title-bar toggle button (same style as the shiny / old
  sprites buttons, green when on) beside the creature name, which swaps the stat bars for the combat
  numbers (the choice is kept across creatures; the button is not shown when the snapshot has no
  entry). The numbers are grouped into Basics / Ability / Timing / Awakened sections, and all times
  show in seconds by default (a Seconds/Ticks button in the Basics heading switches; state is
  `cyclopediaState.combatTimeUnit`, also used by the hover text). The stat bars also get
  hover text: armor / magic resist show the share of damage taken, speed shows ticks per step, and
  Attack Damage shows attack delay and DPS (damage per second). Those use the live
  `metadata.baseStats` (including `attackDelayTicks`), not the snapshot.
- Manual update steps: `docs/game_updates.md`.
- The ability constants are **not** exposed by the game API, only by the chunk. After a game update
  run `node tools/check-creature-combat.mjs` (exit 1 on `NEW` / `CHANGED` / `REMOVED`, exit 2 on a
  download or parsing failure) and `--update` to rewrite the block. Unlike the room-script check,
  it has no automatic admin run in `Mod_Settings.js`.

**Reading the stats in a mod.** The stat half is available at runtime:
`state.utils.getMonster(id).metadata.baseStats` (includes `speed` and `attackDelayTicks`).

#### `window.equipmentDatabase`

Source: `database/equipment-database.js`.

Data:

- `ALL_EQUIPMENT` — every equipment item (`{ gameId, ...item }`).
- `EQUIPMENT_BY_STAT` — `{ ad, ap, hp, armor, magicResist }`. Catalog items carry no fixed stat
  (stat lives on owned equips), so these are normally empty.
- `HARDCODED_BOOSTED_MAP` — equipment name → comma-separated map display names where it can be
  boosted. Used by `Better_Boosted_Maps`.
- `EQUIPMENT_BY_SLOT`: equipment names grouped by slot, from the game's `group`. Read by `Guilds`.
- `EVENT_EQUIPMENT`: names of equipment whose metadata `codexAvailability` is `exclusive`, filled in place from the game when the database is built.
- `EQUIPMENT_TIER_COLOR_BY_NUMBER`, `DEFAULT_EQUIPMENT_EFFECT_TIER`

Functions: `getAllEquipment()` (raw uncached scan), `getEquipmentNameMap()` (cached lowercase name →
`{ gameId, item }`), `isEventEquipmentName(name)`, `getBisProgressEquipmentNames()`,
`getListedEquipmentNames(names?)` (drops event items that are out of season and not owned; display only, never use it for
saved lists),
`getEquipmentCdrPercentByGameIdMap()`, `getEquipmentCooldownReductionPercent(...)`,
`clampEquipmentTier(tier)` (1–5), `getEquipmentTierColorLabel(...)`,
`mountEquipmentEffectComponent(...)` (see [game_state.md](game_state.md#state-api)).

**Used by**

- `Better_Boosted_Maps` (`HARDCODED_BOOSTED_MAP`, `ALL_EQUIPMENT`)
- `Autoseller` (`ALL_EQUIPMENT`)
- `Guilds` (`EQUIPMENT_BY_SLOT`)
- Also `Better_Analytics`, `Better_Exaltation_Chest`, `Better_Forge`, `Cyclopedia`, `Mod_Settings`, `Map_Editor`

#### `window.mapsDatabase`

Source: `database/maps-database.js`.

Static snapshots (built at load; prefer the getters): `ALL_MAPS`, `RAID_MAPS`, `NON_RAID_MAPS`,
`MAPS_BY_DIFFICULTY` (`{1,2,3}`), `EVENT_TO_ROOM_MAPPING`,
`MAP_ORDER_UNKNOWN`.

Rooms and filters:

- `getAllMaps()`, `getMapById(id)`
- `getMapsByDifficulty(d)`, `getMapsByMaxTeamSize(n)`, `getMapsByStaminaCost(n)`
- `getRaidMaps()`, `getNonRaidMaps()`, `isRaid(mapId)`, `isMapRaidComprehensive(mapId)`,
  `isDynamicEventMap(mapId)`
- `getMaxRankPoints(roomId)` → max rank points, scored on floor 0 (`2 * maxTeamSize - 1`, plus 1 per Beer Barrel on the
  board), or `null` when the team size is unknown.
- `getSavedBoards(boardConfigs)` → the player's saved Auto-setup boards as `[{ mapId, floor, pieces }]`, without event maps;
  `getSavedBoardForFloor(boardConfigs, mapId, floor)` → the board the game's Auto-setup loads on that floor, or `null`.
- `getEventFlag(mapId)` → the seasonal quest-log flag an event raid unlocks on (`'halloween'`, `'xmas'`, `'wc'`, …),
  `null` for a permanent raid, `undefined` while the game data is not ready. Read live from the room's own
  `isUnlocked` source and cached. `isDynamicEventMap` uses it (the static `EVENT_TO_ROOM_MAPPING` is only the
  fallback), so a new event or permanent raid needs no list edit.
- `getEventRaidSetIds(mapId)` → the room ids released together with an event raid (same flag), including itself;
  `[mapId]` for anything without a flag. Raid Hunter lists a whole set while any map of it is running.
- `getRunningEventFlags()` → `Set` of the flags of the events running now. Read from the game's own event settings
  (webpack module exporting `HW_EVENT` / `XMAS_EVENT`: `passPurchaseKey` prefix = flag, `mainRaidEndsAt`, and the phase
  getters' `raidPool` switch), plus the flag of any open event raid. `getRunningEventGameIds()` → the creatures of those
  events' raids; `getRunningEventEquipmentNames()` → their equipment (`edition.equipNames`), or `null` when it cannot be
  told; `creatureDatabase.getLiveEventCreatureNames()` uses it. Checked by `tools/check-database-names.mjs`.

Board monsters (see [game_state.md](game_state.md#state-api) for the floor rules):

- `getMultiFloorRoomIds()` → `string[]`, live scan of `state.utils.ROOMS`.
- `getBoardMonstersForFloor(roomId, floorIndex = 0)` → board pieces (`villain: true`, `gameId`, `level`, ...).
- `getFloorCreatureGameIds(roomId, floorIndex = 0)` → `Set<number>`: board villains on that floor plus
  its drop-only creatures (`getExtraMonsterDropGameIds(roomId, floorIndex)`), deduplicated.
- `getBoardMonsterGameIds({ includeRaids = false, includeDrops = false })` → `Set<number>`; empty
  while room data is not loaded. `includeDrops` adds `extraMonsterDrops`.
- `getExtraMonsterDropGameIds(roomOrId, floorIndex?)` → `number[]` of drop-only creatures (may
  contain duplicates across floors). With `floorIndex`, the room's own drops plus that floor's
  `floorRules[floorIndex]`; without it, the room's own drops plus every floor's.
- `getExtraMonsterDropFloors(roomOrId, gameId)` → `null` when the room itself lists the creature
  (every floor), else the 0-based `floorRules` indices that list it (`[]` = does not drop here).

Drop chances (formula: [Rune and equipment drop chance](#rune-and-equipment-drop-chance-chunk-review-2026-12-23)):

- `getMapStaminaCost(mapId, floor = 0)` → stamina per battle on that floor, or `null`.
- `getKingDropPool(mapId, floor)` → `{ creatures: [{ id, level }], hasEquipment }` of the king's team on the board, or `null`.
  Read it when the battle ends and keep it with the battle: it changes with every reign.
- `getMapDropChances(mapId, floor, isBoosted = false, kingPool = null)` → chances per win `{ runes: [{ rune: 'runeAr', chance: 0.0125 }],
  equipment, equipmentItems: [{ id, chance }], sealed, shiny, cards: [{ category: 'mount', id, chance }], tokens, genes }`.
  `equipmentItems` splits `equipment` over the map's pool (`id` null: boosted item or king's team, not known). `tokens` is the average
  number of event tokens per battle, not a chance (0 on maps without tokens). `cards` holds the sleigh and Santa
  Backpack cards of the Christmas side raids (`[]` elsewhere, or when the game no longer has them). `genes` maps a gameId to the `{ mean, variance }` of a normal drop's gene total. A field is `null` when it cannot be told (`isBoosted` null and it matters, or King of the
  Hill without `kingPool`); the whole result is `null` while the game's tables cannot be read. It calls the game's own functions, so it
  follows game updates. Used by Hunt Analyzer's loot luck meter and the Cyclopedia Maps tab; checked by `tools/check-database-names.mjs`.

Regions and ordering:

- `getRegionsInOrder()`, `getRegionDisplayName(regionId)`, `getRegionDisplayNameFromRegion(region)`
- `getCanonicalTableRowOrder()`, `buildMapOrderIndex()`, `getMapOrderIndex(mapId)`,
  `compareMapsByGameOrder(a, b)`

**Used by**

- `Autoseller` (`getBoardMonsterGameIds`, `getExtraMonsterDropGameIds`)
- `Awaken_Tracker` (`isRaid`, `getFloorCreatureGameIds`, `getExtraMonsterDropGameIds`, `getBoardMonstersForFloor`)
- `Better_Tasker` (`getBoardMonsterGameIds`, `getBoardMonstersForFloor`, `getMultiFloorRoomIds`, `getMapById`)
- `Raid_Hunter` (`getRegionDisplayName*`, `EVENT_TO_ROOM_MAPPING`)
- `Better_Boosted_Maps` (`getRegionDisplayName*`)
- Also `Battle_Helper`, `Better_Setups`, `Better_Teleporter`, `Cyclopedia`, `Hunt_Analyzer`, `Mod_Settings`, `RunTracker`, `Stamina_Optimizer`, `Challenges`, `Map_Editor`, `Highscore_Improvements`, `Usage_List`

#### `window.inventoryDatabase`

Source: `database/inventory-database.js`.

Currencies: the player context holds `gold`, `coin` (Beast Coins), `dust` and `shards`; Hunting Marks are
`questLog.task.points`. The Cyclopedia lists the keys in `itemKeyGroups.currency` and reads their balances from
`CURRENCY_SOURCES` in `Cyclopedia.js` (state path per key); name, icon and tier come from `tooltips`. A new
currency needs a `tooltips` entry, a `variants` label, the `itemKeyGroups.currency` key and its state path.

Data tables: `tooltips`, `categories`, `variants`, `storeTabs`, `upgradeableItems`, `rarityText`,
`rarityColors` (the game's own names and colours), `itemKeyGroups`, `itemKeyAliases`, `gameDisplayNames`,
`nameAliases`, `miniIcons`, `runeKeysOrder`,
`runeNonSacrificableKeys`.

Functions: `resolveItemKey(...)`, `findItemKey(...)`, `findItemKeyByIcon(...)`,
`getInventoryItemCount(...)`, `getRuneType(...)`, `getRuneTypes()`, `getRecyclableRuneTypes()`.

`window.inventoryTooltips` is kept for backward compatibility (same data as `tooltips`).

**Used by**

- `Autoscroller`, `Better_Rune_Recycler`, `Cyclopedia`, `Depot_Manager`, `Hunt_Analyzer`, `Bestiary_Automator`

## Server API

The game's HTTP endpoints. Client state is documented in [Game State API](game_state.md#state-api).

### Public Highscores API (Trophy Room)

`game.getFullTrophyRoomData` returns every room's #1 tick, rank and floor record, plus the global top-20 boards, in **one public GET** (no login needed, ~43 KB). It returns the same records as the logged-in `game.getTickHighscores` + `game.getRoomsHighscores` pair (verified identical for all 100 rooms, 2026-09-23), so prefer it for new code. All bundled mods (Better Highscores, Highscore Improvements, Cyclopedia, Guilds, Mod Settings run-upload validation) now use it; only `game.getTickLeaderboards` (per-room top lists) is still fetched separately.

In mods, fetch it through the shared helper rather than calling `fetch` yourself:

```javascript
const { highscores, leaderboards } = await window.BestiaryModAPI.util.fetchTrophyRoomData();

highscores.tick.rkswrs;   // #1 speedrun on Sewers
highscores.rank.rkswrs;   // #1 rank-points run
highscores.floor.rkswrs;  // #1 floor run
leaderboards.floor;       // global top 20 by total floors
```

`util.fetchTrophyRoomData()` (in `content/client.js`) always fetches fresh, but has a **2-second cooldown** shared by every mod: calls made within 2 s of the last request (or while it's in flight) get that request's result. The cooldown runs from when the last request finished. This way several mods reacting to the same map change or battle end cost one request. The game's rate limit is shared across its whole API (e.g. Guilds' profile bursts), so on a `429` the helper waits `Retry-After` (default 1 s, max 5 s) and retries once. If a fetch still fails, it returns the **last successful payload** instead of rejecting; it only rejects if nothing has loaded yet. Don't add a longer cache on top for one-off reads: consumers are expected to get the latest records. The exception is a **bulk operation that also spends the server's budget of 30 requests per 10 s** (e.g. Guilds' panel load, which sends up to 28 profile requests per 10 s). Take one snapshot for the whole operation and send it through the same rate limiter. Guilds' `getRoomsHighscoresCached()` does this (30 s snapshot via `withProfileRateLimit`); re-fetching every 2 s there caused profile 429s and 10 s back-offs.

If you call the endpoint directly: it's a plain GET (`/api/trpc/game.getFullTrophyRoomData`), **not** the `?batch=1&input=…` form, so the payload is `json.result.data.json` (no `[0]`).

Every entry also carries the holder's `userId`, `userName` and outfit (`outfitId`, `head`, `body`, `legs`, `feet`):

| Path | Keyed by | Extra fields |
|------|----------|--------------|
| `highscores.tick[roomCode]` | room code | `ticks` |
| `highscores.rank[roomCode]` | room code | `rank` (points), `ticks` |
| `highscores.floor[roomCode]` | room code | `floor`, `ticks` (the old `getRoomsHighscores` could also say `floorTicks`) |
| `leaderboards.tick[]` | top 20, sorted | `ticks` (sum over rooms) |
| `leaderboards.rank[]` | top 20, sorted | `points`, `ticks` |
| `leaderboards.floor[]` | top 20, sorted | `floors` (sum), `ticks` |

### Game tRPC API (chunk review, 2026-10-31)

Found by downloading every chunk in the build manifest (`/_next/static/<buildId>/_buildManifest.js`)
plus the home-page chunks, and searching the minified source for `<router>.<procedure>.useMutation /
useQuery / mutate`. Re-verify after a game update. `game.getFullTrophyRoomData` is covered under Public Highscores API above.

**Do not call these from a mod unless a mod already does.** They are the game's own server API. Many
spend gold, dust, coins or stamina, and the server is the authority. The mod-side request budget
(25 `/api/` calls per 10 s across all mods, see `docs/mod_development_guide.md`) applies.

#### Transport

- Endpoint `POST /api/trpc/<router>.<procedure>`; reads are `GET` with `?batch=1&input=<json>`.
- Batched body shape, as used by `Autoscroller.js` / `Autoseller.js`: `{ "0": { "json": <input> } }`.
  The response is `[{ result: { data: { json: ... } } }]`.
- Plain `GET /api/trpc/game.getFullTrophyRoomData` is unbatched: payload is `json.result.data.json`.
- Two client objects exist in the bundle: a React hook client (`x.S.<router>.<proc>.useMutation`) and
  a vanilla client (`ea.ID.` / `ea.iX.<router>.<proc>.mutate()`).
- The only non-tRPC route is `GET /api/player-count`.

#### Native Stamina Refill

Store item `staminaRefiller` (150,000 gold, needs Autoplay; `player.flagsB` bit 16). Read from the chunks, 2026-12-27.

- The bottle is `board.context.autoplay.staminaRefiller` = `{ stamina1..stamina5 }` (counts). Client state only: the potions
  stay in the inventory, and it is empty after a reload, `setPlayMode`, `selectRoomById` and `mapPickerSubmit`.
- When an autoplay battle ends and stamina is below the map's cost, the game takes potions from tier 1 up until the next
  battle is affordable, sets `autoplay.state = "refilling"` and emits `shouldRefillStamina { refill }`. The Session widget
  calls `inventory.staminaRefill`, applies the answer, subtracts the used potions from the bottle and goes back to `"running"`.
  On an error it stops autoplay (`"initial"`).
- The battle-end code does not check the unlock, but the widget part exists only with it: a filled bottle without the
  unlock leaves autoplay stuck in `"refilling"`. Never emit `shouldRefillStamina` from a mod: it spends potions.
- `Bestiary_Automator.js` (`syncNativeRefiller`) keeps the bottle at `inventory - amount to keep` for the ticked potions, and
  its own potion loop only runs outside a session, and in autoplay mode only up to the map's cost. Setting `useNativeStaminaRefill` (default on, shown only with the unlock) turns this off. `autoplay.state` is `initial`, `running`, `refilling` or `stopped`; use
  `window.BAAutomation.isAutoplaySessionRunning()`. The board has no `isRunning` / `autoplayRunning` field.

- Multi-floor maps (e.g. most raids) have no `room.staminaCost`, only `room.floorRules[floor].staminaCost`. Read the cost with
  `window.BAAutomation.getSelectedFloorStaminaCost()`: a mod that waits for another number than Auto-refill refills to never starts.
- The player state has no current or max stamina, only `staminaWillBeFullAt`, `staminaExcessMs` and `extraStaminaPoints` (cap =
  120 + extra + 120 with Premium, 1 per minute). The header and the Start button use a React value that is recalculated on a
  state change and otherwise once a minute, so it can lag behind the exact number. Read the header, and react to changes with
  `window.BAAutomation.onStaminaChange(cb)`: inside `player.subscribe` the header still shows the old value.

#### Buying stamina potions

`store.buyStamina5`, input = the amount as a plain number (the game sends 1, or 10 with Shift). Read from the chunks, 2027-01-01.

- Price: 15 Beast Coins each, in the store's Beast Coin price table (`{premium:300,...,stamina5:15,...}`). Answer: `{ inventoryDiff, coinDiff }`.
- **Beast Coins are real money.** Only `window.BAStore.buyStaminaPotion()` (`content/ba-shared.js`) may call it. It refuses with any
  potion left, never repeats a request, and counts a purchase before sending it (5 in any 24 hours by default, 1 to 50, 5 minutes apart, over all tabs).
  A failed purchase or another price than the confirmed one switches automatic buying off; the new price is kept in `ba-store` and shown from then on.
- After a failed purchase or a failed potion use the local potion count is a guess. `BAStore.requireReload()` then blocks every
  purchase until a reload. Any code that lowers a potion count without a server answer must call it.
- State: localStorage `ba-store`. It is in `BACKUP_SKIP_KEYS`, so importing a backup never switches automatic buying on.
- `buyPotionIfOut` in `Bestiary_Automator.js` buys. The game charges stamina when a battle starts and stops autoplay when it ends
  with too little stamina and an empty refill bottle, so during a session the potion is bought while that battle runs.

#### Routers and procedure counts

| Router | Procedures | Notes |
| --- | --- | --- |
| `game` | 16 | battle start/skip/log, selling, locking, equipping, leaderboards, player/daily/raid snapshots |
| `inventory` | 31 | every consumable and rune, daycare, forge, nicknames |
| `quest` | 32 | hunting tasks, Halloween (`hwQuest*`), achievement rewards, DLC expansions |
| `store` | 42 | every `buy*`, plus Yasir stock/exchange |
| `account` | 7 | outfit, coins, gift codes, level reward, Pix payments |
| `trade` | 7 | card trading: offers, finished trades, history, card holders |
| `admin` | 42 | server-gated; **never call** |
| `serverSide` | 1+ | `serverSide.profilePageData` (used by `Guilds.js`) |

`game.hideMonster` is also called by a mod (`/api/trpc/game.hideMonster`) but is not in the chunks'
React hooks.

#### `game` router

| Procedure | Kind | What the client does |
| --- | --- | --- |
| `getFullPlayerData` | mutation | Called once at `/game` page load and cached (`ef`); fills `state.player` |
| `getLatestDailyData` | mutation | Boosted map, Yasir stock, `msUntilNextEpochDay`, `willUpdateAt`; refetched by a timer set to `msUntilNextEpochDay` |
| `getLatestRaids` | mutation | Raid list; refetched on the same kind of timer, gated on the `raids` flag in `flagsB` |
| `gameServer` | mutation | **Starts a battle.** Server returns `serverResults`. Retried while `attempt < 2`, never when the error message contains `"Raid is over"` |
| `logMatch` | mutation | Mismatch telemetry, see below |
| `skipBattle` | mutation | Skips a pending/manual battle; response `{ nextStaminaWillBeFullAt, staminaExcessMsDiff }` |
| `sellMonster` / `multisellMonster` | mutation | Single id / array of ids (`Autoseller.js` posts `{ "0": { json: id } }`) |
| `equipToDust` / `equipsToDust` | mutation | Disenchant one / many equipment ids |
| `lockMonster` | mutation | `{ locked, monsterId }` |
| `setMonsterEquip` | mutation | `{ monsterId }` plus the equipment change |
| `getRoomsHighscores`, `getTickLeaderboards`, `getRankLeaderboards`, `getFloorLeaderboards` | query | Leaderboard views |

##### Server-authoritative battle flow

The client simulates the battle, but the server decides the result:

1. Start: `game.gameServer` returns `serverResults`, stored in the game-store context
   (`setState({ serverResults, gameStarted: true, enableFreeSkip: serverResults.enableSkip, openRewards: false })`).
2. `serverResults` carries `seed`, `next.staminaWillBeFullAt`, `next.staminaExcessMsDiff`,
   `next.battleWillBeReadyAt`, and `rewardScreen` (`victory`, `roomId`, `floor`, `gameTicks`,
   `rankPoints`, `readableGrade`; reward items not itemised here). The player store gets the `next.*` values
   immediately (`staminaWillBeFullAt`, `staminaExcessMs += staminaExcessMsDiff`, `battleWillBeReadyAt`).
3. The client replays the battle with that `seed`. On a winning rewardScreen with a `boardConfig`
   it also saves `boardConfigs[roomKey(roomId, floor)]` locally.
4. `onGameEnd`: if the local winner (`nonVillains` vs `villains`) disagrees with
   `rewardScreen.victory` (and the client is not in the sandbox), the client sends
   `game.logMatch` with a JSON **string**:

```js
{ type: "mismatch", userId, userName, userAgent /* + " / brave" */, timestamp,
  clientResult,            // "nonVillains" | "villains"
  ticks,                   // world.tickEngine.getCurrentTick()
  roomId,
  comp: { seed, setup /* non-villain gameMonsterData */, floor } }
```

   A mod that forces a seed or edits the board will make the client disagree with the server and
   will **send this report with the user's id, name and user agent**. Sandbox mode (`Q`) returns
   from `onGameEnd` before the comparison, so it never reports (verified). That sandbox also skips
   `gameServer` is inferred, not confirmed. Keep custom/sandbox battles out of the real result path.
5. If the server says a new game version exists, the client shows "A new update is available,
   please refresh" with a `?v=<gameVersion>` link (the same `gameVersion` as `state.utils`).
6. Power-saving mode (`powerSaving.mode` `on`/`turningOn`) records `gameStartedAt` and
   `gameWillEndAt = now + ticksToMs(gameTicks) + 2000` so the UI can sleep through the replay.

#### `inventory` router (31)

`input` is what the client sends (only where the call site was readable).

| Group | Procedures (input) |
| --- | --- |
| Chests/bags | `equipChest`, `surpriseCube`, `summonScroll` (rarity). `outfitBag` / `hunterOutfitBag` were removed in the Codex update (old bags became Standard packs) |
| Fusion | `fuseSummonScrolls { rarity }`, `fuseDiceManipulators { rarity }`, `forgeEquips { equipA, equipB }` |
| Stamina | `staminaPotion { rarity, amount }`, `staminaRefill { stamina1..stamina5 }` (counts; see Native Stamina Refill) |
| Monster upgrade | `monsterStatRune { rune, monsterId }`, `insightStone { rarity, monsterId }`, `upgradeMonsterTier`, `monsterSoup`, `equipSoup`, `monsterSqueezer`, `diceManipulator` |
| Runes | `useBlankRune`, `useConversionRune { rune, equipId }`, `useDowngradeEquipRune { equipId }`, `useRecycleRune (list)`, `useRecycleMonsterRune (monster ids)`, `useShinyTransferRune { shinyId, recipientId }`, `useAvariceRune`, `useGenie`, `useDoctor` |
| Daycare | `addToDaycare { slotId, monsterId }`, `removeFromDaycare { slotId }`, `levelUpAtDaycare { slotId }` |
| Codex | `openPacks { amount, variant }` (`"default"` \| `"premium"`) |
| Names | `nicknameMonster { monsterId, nickname? }` (omit `nickname` to remove it), `nicknameChange` |

#### `quest` router (32)

- Hunting tasks: `setNewHuntingTask`, `finishHuntingTask`, `removeHuntingTask`,
  `refreshHuntingTaskCooldown`, `huntingTaskStore`.
- Halloween event: `hwQuestA` … `hwQuestL`, `hwQuestAll`, `hwTokens`, `hwCashoutBank`,
  `getHwStoreAchievementReward`. The "full bestiary" variants (`fullBestiary: t >= a`) are the ones
  gated on the player's collection size.
- Achievement rewards: `getBestiaryContainerFromAchievement`,
  `getBestiaryContainerFromAllMapsAchievement`, `getAnnihilatorAchievementReward`,
  `getBlackKnightReward`, `getAmazonReward`.
- DLC/expansion claims: `getKazExpansion`, `getOrcFortressExpansion`.
- Others: `tutorial`, `seashell`, `plantEat { monsterIds }`, `plantRedeem`.

#### `store` router (42)

All `buy*` mutations. Currency is chosen by input where a product has two prices:
`buyBestiaryContainerSlots { currency: "coin" | "gold" }`. The gold / Beast Coin grouping below
comes from the price icon next to each button (`goldpile.png` vs `beastcoin.png`); a few
(`buyExtraStaminaPoints`, `buyGoldenOutfit`, DLC packs) were not checked individually. Products:

- **Gold:** `buyAutosetup`, `buyBoostedMap`, `buyDaycareSlot`, `buyDoctor`, `buyFloors`, `buyForge`,
  `buyGenie`, `buyGoto`, `buyMonsterSoup`, `buyMonsterSqueezer`, `buyNicknameChange`,
  `buyNicknameMonster`, `buyNpcTask`, `buyRaids`, `buySandbox`, `buyYasir`, `buyExtraStaminaPoints`,
  `buyAnkDlc`, `buyCarlinDlc`, `buyRookgaardDlc`, `buyVillainDlc`, `buyMountainFortress`,
  `buyMountainFortressB`, `buyGoldenOutfit`.
- **Beast Coin:** `buyPremium`, `buyEquipChest`,
  `buyStamina5`, `buySummonScroll5`, `buySurpriseCube5`, `buyDiceManipulator5`, `buyGazerBundle`,
  `buyStarterBundle`, `buyBestiaryContainerSlots`, `buyDoctor` (alt price).
- **Event:** `buyHalloween`, `buyHalloweenPass`.
- **Yasir (daily NPC):** `yasirDailyStock { amount, location }` (`"libertyBay"` | `"carlin"`),
  `yasirDustExchange { amount, location }`, `buyRecycleRuneYasir { amount }`.
- **Need Autoplay:** `buyPlant`, `buyStaminaRefiller` are real purchases that spend gold. Only the game's own button opens the store at
  the `autoplay` item instead when the player has no Autoplay.

Flag names in the product gating (`s.floors`, `s.forge`, `s.raids`, `s.yasir`, `s.boostedMap`,
`s.monsterSqueezer`, `s.doctor`, `s.sandbox`…) are the same bit-flag set as `flagsB`
(see [Player Flags](game_state.md#player-flags)).

#### `account` router (7)

`changeOutfit { outfitId, alt, mountId }` (outfit objects may also carry `head/body/legs/feet`
colors), `getPlayerCoins`, `getCoinHistory { pageIndex, pageSize }`, `redeemPlayerLevelReward`,
`redeemLoyaltyReward` (mount card, see Codex), `useGiftCode`, `createPix` / `pollPixStatus { pixPaymentId }` (Brazilian Pix payments).

#### `trade` router (7)

Used by `Better_Codex.js`. `trade.sync`, `findSpares` and `acceptOffer` follow what the mod runs; the
rest, and every client behaviour noted here, was read from the game's chunks (2026-11-25), not called.
Send the header `x-game-version: String(state.GAME_VERSION)`. Reads are batched `GET`s and writes
batched `POST`s, as in Transport above.

| Procedure | Input | Answer / effect |
| --- | --- | --- |
| `sync` (query) | `{ afterTradeId }` (the player's `lastTradeId`) | `{ received, sent, trades }`: open offers to you, open offers from you, finished trades newer than `afterTradeId` |
| `findSpares` (query) | `{ card }` | players with a spare: `[{ id, name, look, sparesPlayerMisses }]` |
| `getTradeWith` (mutation) | `{ partnerId }` | `status` (`ready`, `playerCantTrade`, `partnerCantTrade`); when ready also the open `offer`, `partnerCodex` and `codex` |
| `saveOffer` (mutation) | `{ partnerId, give, get, revision }` | sends or changes an offer; `revision` is `null` for a new one |
| `acceptOffer` (mutation) | `{ offerId, revision }` | makes the trade |
| `removeOffer` (mutation) | `{ offerId }` | cancels your offer or declines theirs |
| `getTradeHistory` (query) | none | the newest 20 finished trades: `id`, `partner`, `give`, `get`, `createdAt` |

- **Offer shape** (`received` / `sent`): `{ id, revision, partner: { id, name }, give, get, proposedByPlayer,
  expiresAt }`. `give` is always your side.
- **Items:** `{ type: 'card', amount, card }`. `card` is `{ category }` plus one id field: `outfitId`,
  `mountId`, `gameId` (monster) or `spriteId` (backpack).
- **Finished trades** (`trades`) have `id`, `give`, `get`. After parsing them the client also reads
  `partnerName` and `proposedByPlayer`.
- **Full trade history** (called live 2026-12-23): `getTradeHistory` stops at 20, but `sync` from `afterTradeId: 0`
  pages through every finished trade, oldest first, 20 per page (291 on that account). Better Codex's
  History tab reads them this way, through `BAProfileApi.schedule` (a burst causes 429s).
- **Older trades have no date** (raw answers and all 69 chunks checked 2026-12-23). `getTradeHistory` sends
  `id, createdAt, proposedByPlayer, partner, give, get`; `sync` trades have only `id, proposedByPlayer, partnerName,
  give, get`. In the client, `createdAt` of a trade is read in one place, the History entry. `getTradeHistory` is
  called with no input, so there is no known way to ask it for older trades, and `state.player` keeps only
  `lastTradeId`. So a date is lost once a trade leaves the newest 20: Better Codex saves the dates of those 20 in
  `localStorage` (`better-codex-trade-dates`) and shows "No date (older trade)" for the rest.
- **Side rules** the game's editor checks: `EMPTY_SIDE`, `UNEVEN_SIDES`, `TOO_MANY_COPIES`,
  `CANT_HAVE_SPARES`, `BANNED_CARD`, `REPEATED_CARD`.
- **Tradable cards** (chunks read 2026-12-28): the module holding `Unknown codex availability` exports the list, an array of
  `{ category, <id field> }`. It is every `pack` card plus the three snowman mounts (`exclusive`), and as `obtainable` the Elven
  outfit, the nine sleigh mounts and the Santa Backpack. Cards banned from trades (none on that date) stay in this list; only the
  trade check (`BANNED_CARD`) knows them. Do not infer it from `codexAvailability`; `getTradableCards()` in `Better_Codex.js` reads it.
- **Game's own sync:** react-query key `[['trade','sync']]`, refetched every 5 minutes and on window
  focus; it asks again until a page of `trades` is not full, then applies them to `state.player`. After
  calling a write yourself, invalidate that key (the `QueryClient` is a `client` prop up the React fiber
  tree) or the game shows old data until its next sync.

#### `admin` router (42): listed, not for use

The game's own admin tools. The `/admin` page and these procedures are server-gated and are deliberately not listed
here. Nothing in the loader may call them.

#### Still not covered

- `game.gameServer` **input** shape: the mutate call site is built through a wrapper that this
  review did not resolve.
- Exact `serverResults.rewardScreen` field list beyond the names above.
- Server-side validation rules (the chunks hold only the client).
- `serverSide.*` procedures other than `profilePageData`.

### Monstrous Cauldron (chunk review 2026-12-23)

The game calls it `monsterSoup`; the window is in `pages/game-*.js`. Used by `Better_Cauldron.js`.

- **Data.** `state.player` context `soldMonsters` and `soldEquips`. A sold creature is the raw record (`id`, `gameId`,
  `exp`, `tier`, `shiny`, `nickname`, flat `hp`/`ad`/`ap`/`armor`/`magicResist` genes, `createdAt`) plus `soldAt`. Level,
  gene total and `hundo` are calculated on render, not stored.
- **Limit.** After a sale the client keeps the 100 newest sold creatures and drops the rest, so a mass sale can push an
  older one out. When the server dissolves them is not in the chunks.
- **Sales.** `game.sellMonster` and `game.multisellMonster` move creatures from `monsters` to `soldMonsters` in one
  `setState`. A sale a mod sends straight to the API only shows up there if the mod updates that state itself.
- **Restoring.** `inventory.monsterSoup` (gold, the creature's sell value) and `inventory.equipSoup` (dust). A restored
  item stays in the sold list, with its row struck through, until the window closes.
- **Order.** Newest `soldAt` first, then newest `createdAt` (creatures).
- **Tabs.** Panels `monster` and `equip`; the inactive one has no content. Each row's React key is the sold item's `id`.
- **Tiers.** 0-4 stars, 5 sealed, 6 awakened. Level caps are 30/35/40/45/50 and awakened 99. Sealed is always level 30
  (fixed exp 738500) and awakened at least 50. A sealed or awakened creature restores for `5 * (500 + gene total)` gold.
- **Portrait markup** (shared with the inventory). First match wins: 100% awakened `rarity-hundo` (`rarity-shiny` when
  shiny), sealed `rarity-sealed`, awakened `rarity-awaken`, else `has-rarity` with `data-rarity` 2-5 (none for grey).
  `img[alt="star tier"]` is on every creature with stars, so it does not mean awakened, and it comes before the
  portrait, so a row's first `img` does not tell whether the creature is shiny. Use `img[alt="creature"]`.
- **Gene colours.** Total 80+ yellow (5), 70+ purple (4), 60+ blue (3), 50+ green (2), below that grey (1).

### Enemy stats by floor (chunk review 2026-12-31)

Enemies on a map (board pieces with `type: "file"`, King of the Hill teams included) get their stats from the floor:

- All five genes are 20 on floor 0 and rise by 4 per floor (80 on floor 15). The level does not change with the floor.
- They are awakened from floor 11.
- HP, AD, AP, armor and MR = `state.utils.scaleStat({ stat: baseStat, level, geneValue })`. Speed and attack delay do not scale.
- Equipment comes on top and is not part of this number.

`Cyclopedia.js` (Maps tab) keeps these numbers as `ENEMY_BASE_GENE`, `FLOOR_STEP_PERCENT` (4 is 20% of 20) and
`ENEMY_AWAKEN_FLOOR`. `tools/check-database-names.mjs` checks the 4 per floor and floor 11.

### Rune and equipment drop chance (chunk review 2026-12-23)

These are the formulas behind the in-game "Drop chance" panel. They give the displayed chance per win; the real roll is
on the server and was not checked. Search the chunks for `staminaPerJackpot` to find them again.

| Drop | Chance per win |
|---|---|
| Rune | `stamina * (1 + 0.02 * min(floor, 10)) / staminaPerJackpot` |
| Equipment | `stamina * (1 + 0.005 * floor) / 720` |
| Equipment, boosted map or raid | `stamina * 2 / 720` (no floor bonus) |
| Sealed creature | 0 up to floor 10, then `0.02 * (floor - 10)`, +0.05 on a boosted map or raid |
| Shiny creature | `0.00001` up to floor 5, then `+ 0.0000025 * (floor - 5)`; raids 0.0001, Christmas side raids 0.001 |

- **`stamina`** is the map's `staminaCost` on that floor. Without an explicit value the game sets it at load to 3 per
  team slot on that floor's board (not `maxTeamSize`, which can be lower), so read it from the live room.
- **`floor`** is 0-15. The rune bonus stops at floor 10 (+20%); the equipment bonus does not (+7.5% at floor 15).
- **Equipment** is the total for the map, split evenly over its equipment pool (an item listed twice counts twice). On a
  boosted map the pool is only the boosted item.
- **Sealed and shiny** are totals for the map, split evenly over its creature pool.
- **The panel** rounds to 3 decimals of a percent.

| Region or map | Rune | `staminaPerJackpot` |
|---|---|---|
| Rookgaard | Avarice | 720 |
| Carlin | Ability Power | 720 |
| Folda | Magic Resist | 720 |
| Ab'Dendriel | Hitpoints | 720 |
| Kazordoon | Armor | 720 |
| Venore | Attack Damage | 720 |
| Ankrahmun, Edron | Avarice | 1440 |
| Halloween Mansion (`crhw`), Jolly Axeman Tavern (`kxmas`) (replaces the region's rune) | each of the five stat runes | 3600 |

Example: 9 stamina in Kazordoon on floor 1 is `9 * 1.02 / 720` = 1.275% per win.

Also in the panel:

- **Christmas side raids** (`fxmas`, `crxmas`, `vxmas`): sleigh I 0.1%, II 0.05%, III 0.01%; Santa Backpack 0.01%.
- **Event tokens** (Christmas and Halloween): "small chance" on the main event map, "higher chance" on the side raids, where
  each floor adds 10%. The settings (`tokenDrop`) say 2 tokens per stamina on average and a main map ratio of 0.5; the
  client does not use those two values itself. Hunt Analyzer therefore expects
  `stamina * 2 * (1 + 0.1 * floor) - 0.5` on side raids and `stamina * 2 * 0.5 - 0.5` on the main map. That combination is inferred
  from the names. Real drops confirm it for wins on floor 0 (2026-12-24: 128 battles on `crxmas`, average 18.4 against 18,
  spread evenly from 0 to 35, so an even whole-number roll from 0 up to, but not including, twice the average). That is
  why 0.5 is subtracted: 9979 battles on `kxmas` averaged 8.54, against 8.5 with it and 9 without. Without it, thousands
  of battles always rate "Cursed". Wins on floor 15 of `crxmas` (4877) fit the floor bonus too. Lost battles are
  unconfirmed, so loot luck rates only won battles; at log level `verbose` the mod logs both.
- **Dust**: "small chance", listed on the boosted map only.

Other odds in the chunks, not map drops:

- **Summon Scrolls 1-5** give at least 40/50/60/70/80 total genes, 6 at least 80, 7 no minimum. The scroll table has
  `d20Advantage` -1 (two rolls, keep the lower) for 1-3 and 0 for 4-7; rolls below the minimum are repeated.
  The store text gives the summoned creature a 1% shiny chance.
- **Dragon Plant** levels 2/3/4/5/6 multiply the Blank Rune chance by 1.01/1.02/1.04/1.06/1.08 and the gold by
  1.01/1.02/1.03/1.04/1.05. The base chance is not in the chunks.
- **Booster Pack**: the premium pack guarantees 1 foil card (store text); no other odds.
- **Exaltation Chest, Surprise Cube, Blank and Recycle Rune**: only "random", no odds.

**Genes.** A normal drop's gene total averages 35.9 below level 30 and rises by 3.3 at levels 30, 35, 40, 45 and 50, up to
52.5. A boosted map always averages 52.5. The roll is `rollForMonsterDrop` in
[game_state.md](game_state.md) (server code, not in the chunks).

Checked on 2026-12-23 against the live build: the panel's own functions and the formulas above agree on all 112 maps, every
floor, boosted or not (King of the Hill: runes only, its other drops follow the reigning king's board).

**Not in the chunks:** chances for gold, potions and dust, whether a normal creature always drops, and the gene rolls of
sealed and shiny creatures.

**Raids** roll genes by creature level, not like a boosted map. Checked on 2026-12-24 with 65 Goblin Gumslingers (level 5)
from White Wave Cellar: 7 had 50+ total genes; the level rule predicts 6.8, boosted rolls 38.

Jolly Axeman Tavern costs 9 stamina on floors 0-10 and 12 on floors 11-15, so each stat rune is 0.25% on floor 0, 0.3% on
floor 10 and 0.4% from floor 11 (`12 * 1.2 / 3600`).

### King of the Hill (chunk review 2026-12-18, live since 2026-12-19)

A new Christmas-event map where players fight the board of the **reigning king**, a player. The client code is in
the bundle, switched by the event phase table (chunk with the Christmas config, keys `live`, `wind-down`,
`closed`). It was `closed` on 2026-12-18 and `live` in the bundle of 2026-12-19. Everything below comes from the
client source only.

#### Phases and flags

| Phase | `kingOfTheHill` (room visible) | `kingOfTheHillLeaderboard` |
| --- | --- | --- |
| `live` | yes | yes |
| `wind-down` | no | yes |
| `closed` | no | no |

The room's `hidden()` is `!phase.kingOfTheHill`. The admin panel (chunk 15, tab "King of the Hill") warns
"King of the Hill is closed: what is saved here applies once it opens".

#### The room

| Field | Value |
| --- | --- |
| `id` / name | `fking` / "King of the Hill" |
| `type` | **`"king"`** (the only room found with this type; the others are `single`, `multi`, `raid`) |
| Files | has **`defaultFile`** and **no `file`**: the board comes from the reign (see below) |
| `defaultKing` | "Gamemaster" outfit, used while no player holds the hill |
| `kingWalkTiles` | `[33, 34, 35]` (tiles the king sprite walks over on the board) |
| `maxTeamSize` / `staminaCost` / `difficulty` | 4 / 9 / 3 |
| Flags | `ladderDisabled`, `highscoresDisabled`, `codexAvailability: "hidden"` |
| Unlock | quest log flag `xmas` |

Mods that read `room.file.data` get `undefined` on this room. `Custom_Display`, `Challenges` and `Setup_Manager`
guard for it; Board Analyzer's `capture()` rejects a room without `file.data.hitboxes`, so Fast simulation does not
run there. `Map_Editor.js` (`{ ...room.file.data }` near the room-patch code) was not checked against this room.

#### Reigns

- A reign is `{ reignId, holder }` kept in a per-room store (`FC(roomId)`), where `holder` is
  `{ king, defaultKing, actors }`. `king` is the crowned player (name and outfit look) or `null`; `actors` is the
  king's team as `{ id, level, direction, shiny, equip }` by tile index.
- The villains of the board are those `actors`, copied into the `defaultFile` actor slots (`U1`). The board
  config pieces are `type: "file"`, `villain: true`. The room is therefore **different every reign**.
- Starting a fight sends `kingReignId` with `game.gameServer`. The client compares the stored reign with the one
  the board was built from; on a change it shows the toast "A new king took the hill!" and rebuilds the board
  (`showNewKing`). Replaying the result without the reign throws "Can't setup a King of the Hill game without the
  reign it was fought against".
- The reign change is announced by the event `KING_OF_THE_HILL_REIGN_CHANGED`.
- The store is `state.raids`: `getSnapshot().context.kingOfTheHill` is a list of `{ roomId, reignId, endsAt, holder }`,
  refilled with the raid list (`game.getLatestRaids`). The player's progress is `questLog.xmas.defeatedReigns`
  (`{ count, lastReignId }`). `player.rooms.fking` only holds placeholder bests (9600 ticks, rank 0), never real ones.
- A reign lasts about an hour. Admin text: "Nobody won with a full team yet: the king would keep the hill for
  another hour."

#### Placing the king on the board (chunk review 2026-12-21)

The king is **not a board actor**. He is a DOM decoration drawn over the board, so he is absent from
`world.grid.actors`, hitboxes and the tile layers. Only his team (the reign `actors`) are real villains. Source:
the game page chunk (`/game`, components `T`, `A`, `V`, `G`, `B`) and the room list chunk.

| Step | What the game does |
| --- | --- |
| Which king | `context.kingOfTheHillReign.holder.king ?? holder.defaultKing ?? null`. Only built when `selectedRoom.type === "king"`; the decoration props are `{ king, walkTiles: room.kingWalkTiles }`. |
| King shape | `{ name, look, alt, sprite? }`. `look` is `{ outfitId, head, body, legs, feet, mountId }` (the Gamemaster default has `mountId: null`). `sprite` is optional and keyed by state (`idle`, `moving`), each `{ src, size, frameDurationsMs, pingPong }`. |
| Look | With a usable `sprite`: the animated spritesheet component (`sprite outfit idle|moving <direction>`, `--size`, `--sWidth`, `--sHeight`). Without one, or after `onSpriteError`: a 64x64 canvas (`C9`, scaled with `calc(64px*var(--zoomFactor))`) that tints `outfitId` with `head/body/legs/feet` and, if `mountId` resolves, draws the mounted rider over the mount sprite (same compositing as the player outfit; see Codex notes in [game_state.md](game_state.md)). |
| Position | Absolutely placed on the board grid at a tile index, `right`/`bottom` animated with a `600 ms linear` transition. `z-index` comes from the tile (`N7`) while standing and from the step pair (`WH`) while moving. |
| Walk | Path is `kingWalkTiles` (`[33, 34, 35]`). Starts on the middle tile, facing `south`. Rests 2-5 s, then steps 600 ms: from an end tile always inward, from the middle 50/50 left or right. Direction is computed from the tile delta. |
| Facing | The animated `sprite` path has directions. Its sheet has one column per direction (`north 0, east 1, south 2, west 3`, `--sWidth = 4 * size`) and one row per frame; the game's CSS shifts the sheet by the direction class (`.outfit.east .actor { translate: -1 * size }`, and so on). Rest direction is `south`; while moving it is computed from the tile step (`getAnimationDirection`: angle to east / north / west / south). The canvas fallback never changes direction. |
| Sprite source | The `sprite` object is in the reign data (`game.getLatestRaids` -> `kingOfTheHill[].holder.king.sprite`), and **the server renders it for any look**: `https://api.bestiaryarena.com/sprites/<version>/playerLook/<outfitId>-<head>-<body>-<legs>-<feet>-<mountId>/{idle,moving}.png` (mount `0` = none, a wrong mount id is a 404). `idle.png` is 256x64 (4 directions, 1 frame); `moving.png` is 256x512 (4 directions, 8 frames of 300 ms, squeezed into the 600 ms step). The version (`1.815cd7ca5119` on 2026-12-21) changes with the server, so read it from the live king's `sprite.idle.src`. Files are immutable-cached and loaded as plain images (no CORS). The Mod Settings Easter egg builds the same URL for the player's own look.
| Pause | The walk hook gets `isPaused: battleWinner !== null`. The king keeps walking **during** the fight and stands still, facing south, once the battle has a winner. |
| Pool | A red blood-pool sprite (`POOL.LARGE` = 2886, red crop) is drawn on his tile in the background scene stack **only after he has died** (the player won). While he is alive there is no pool. |
| HUD | The same actor HUD component as creatures (`F`, `color: "villain"` = `#ff6666`; allies use `#60c060`): a 192px-wide centred column whose bottom edge sits on the tile's top edge (`translate: calc(x*32px*zoom + 16px*zoom - 50%) clamp(-6px, calc(y*32px*zoom - 100%), 999999px)`), z-index 20000 (`ACTOR_HUD_ALIVE`). Name: 16px outlined pixel font, centred. Bar: fixed 27px x 4px (not zoomed), 1px black border, black background, fill `width = hp%`. HP percent before a battle: 100%. In battle: the HP of the villain actors (`world.grid.actors.filter(a => a.villain)`), never below `1 / (zw - 2)`. |
| Battle end | `villains` win: orange fireworks on him, he stays. `nonVillains` win: grim-reaper effect, he dies 500 ms later (sprite removed, bleed effect), walking stops and he faces south. |

Board config and the player's place on it:

- The reign `actors` are turned into the room file by `U1({ room, actors })`: a copy of `defaultFile` whose
  `data.actors` is `null` everywhere except the reign tiles. That null-padded array is the game's own room-file
  data. Never feed it to board state (see the sparse-layer rule in `.claude/CLAUDE.md`).
- Each actor becomes a `{ type: "file", tileIndex, villain: true, gameId, level, direction, shiny, equip, nickname }`
  board piece. Their equip is the king's own item (`{ ...equip, id: null }`), or the boosted-map item if one applies.
- The player's own team goes on the **other** tiles. Dropping a piece on a villain tile is rejected with the "error"
  sound unless in sandbox mode (`!L && piece?.villain`). `b()` drops any setup entry whose tile is a villain tile, and
  a floor or reign change keeps the villains and removes player pieces that collide with them or sit on `blocked`.
- A stale board is detected by comparing `kingOfTheHillReign.reignId` with the stored reign (`S()`); `showNewKing`
  rebuilds the board config, resets autoplay to `initial` and stops the autoplay session. Not applied in sandbox.
- `maxTeamSize` 4 is checked at load: the default file must hold exactly 4 villains, or the room list throws.
- Mods that draw over the board must treat the king as a DOM overlay, not an actor: nothing in the engine or
  hitboxes knows about him.

#### Crowning

Each reign draws one **strategy** when it starts, never the one the previous reign drew; it crowns the next
king when the reign ends, among the players who won against the reign with a full team. Strategies (admin UI
labels): `exotic` "Most exotic", `fastest` "Fastest", `floor` "Highest floor", `rankPoints` "Most rank points".
Admins pick which strategies are allowed; **players never see the one that was drawn**. The admin panel shows the
reigns, the strategy toggles and a "Next reign preview" (admin tRPC `kingOfTheHillReigns`,
`kingOfTheHillStrategies`, `setKingOfTheHillStrategies`, `kingOfTheHillNextKingsPreview`; do not call).

#### Drops and rewards

- Drops (`Sm`): with no king, the room's normal pools. With a king, the monster pool is the king's own team
  members that drop in a normal (non-raid, non-king) room and are not on the excluded list; the equipment pool is
  the equipment on those actors whose codex availability is `obtainable`.
- Trophy Room has a category `kingOfTheHillLeaderboards` ("Most reigns this Christmas", query
  `game.getKingOfTheHillLeaderboards`), behind the `kingOfTheHillLeaderboard` flag.
- The Christmas quest config has a task entry `{ reignsRequired: 10, tokenReward: 2000 }` (10 reigns).
- Map info shows `king-banner.png` / `king-banner-mini.png` with the tooltip "This is the King of the Hill".

#### Extension notes

- Anything keyed on a room's board contents (best runs, setups, Board Analyzer, repository setups) is meaningless
  here because the enemy team changes each reign. Test for `room.type === 'king'`, never for the room id.
- `mapsDatabase.isDynamicEventMap('fking')` is true although the room is not a raid, so totals and usage stats skip it.
- Handled by `Better_Highscores` (panel hidden), `RunTracker` (runs and replays not saved) and the Cyclopedia page
  (`createKingOfTheHillSection`). The page reads `kingOfTheHill` and `questLog.<event flag>.defeatedReigns` live; its
  rules text is `KING_ROOM_NOTE` in `maps-database.js`.
- Check tools: if a game update moves the creature or room-script code, `check-all` fails with "creature bundle
  not found" or "no chunk defines setupGameMap"; see `docs/game_updates.md`.

### Native toasts and the big card toast (chunk review 2026-12-30)

The game uses `react-hot-toast` with one shared `Toaster` and two looks: the normal one-line toast and a bigger
**card toast** (heading bar, 34px icon, two text lines, shine). Source: webpack module `70620` (minified exports `Us`
card, `i2` clickable wrapper, `x7` Toaster, `CA` icons). Module ids and export names change with game builds: find it
again by searching the chunks for `animate-fillWidth ease-out-expo` or `toastOptions:{duration:5e3}`.
Everything below comes from the client source; it was not checked in the running game.

#### Shared Toaster

| Setting | Value |
| --- | --- |
| Position | from 1024px wide: `bottom-right`, `bottom: 64`; below: `top-right`, `top: 32` (other sides 16px, `z-index` 9999) |
| Duration | 5000 ms for every type unless the call passes `duration` (`Infinity` = until dismissed) |
| Hover | pauses the timers of all toasts |
| Same `id` | updates the toast already shown instead of adding one |
| Wrapper | `<button>` with `non-dismissable-dialogs`; enter `animate-in fade-in zoom-in-95 slide-in-from-top lg:slide-in-from-bottom`, leave `animate-out fade-out zoom-out-95 fill-mode-forwards` |
| Click | dismisses the toast, then runs the optional `onClick` |

Normal toasts (`toast(...)`, `.success`, `.error`) get the frame from the Toaster: an empty `widget-top h-2.5` over a
`widget-bottom` row, wrapper class `shadow-lg`. Card toasts use `toast.custom(...)`, which skips that frame, so the
card brings its own.

#### Card markup

Props: `heading`, `icon`, `children`.

```html
<button class="non-dismissable-dialogs animate-in fade-in zoom-in-95 slide-in-from-top lg:slide-in-from-bottom" data-cuelume-press="true">
  <div class="max-w-[calc(100vw-32px)] text-left drop-shadow-lg">
    <div class="relative min-w-[50px] animate-fillWidth overflow-hidden ease-out-expo [animation-delay:300ms] [animation-duration:500ms] [animation-fill-mode:backwards]">
      <div class="widget-top widget-top-text overflow-hidden whitespace-nowrap">HEADING</div>
      <div class="widget-bottom pixel-font-16 overflow-hidden pr-2">
        <div class="flex w-max max-w-[calc(100vw-52px)] items-center gap-2">
          ICON (34x34, shrink-0)
          <div class="grid min-w-0">LINE 1, LINE 2</div>
        </div>
      </div>
      <div role="none" class="pointer-events-none absolute left-0 top-0 h-full w-full overflow-hidden">
        <div class="ui-effects-shine-animation absolute top-1/2 h-[300%] bg-gradient-to-r from-transparent via-whiteExp/20 to-transparent opacity-0"
             style="width: 40px; animation-iteration-count: 1; animation-delay: 600ms"></div>
      </div>
    </div>
  </div>
</button>
```

- **Unfold:** `fill-width` (width 0 to 100%) runs 500 ms after a 300 ms delay. `backwards` holds width 0 during the
  delay, so `min-w-[50px]` shows a 50px stub first. `w-max` keeps the content from rewrapping while it opens.
- **Shine:** one 40px diagonal streak after 600 ms. The `shine` keyframes last 8 s but the streak crosses in the first
  12% (about 1 s).
- **Press sound:** `data-cuelume-press` plays the game's `press` sound on pointer down.

#### The two card toasts

| | Item obtained | Quest completed |
| --- | --- | --- |
| Source | module `52836`, export `N1(isEn, itemKey, amount, options)` | module `88041`, internal `p(isEn, quest, { title, subtitle, icon, onClick, ...options })` |
| Heading (en / pt) | "Item obtained" / "Item obtido" | "Quest completed" / "Missão concluída" |
| Icon | item slot, `size-[34px]`, rarity frame, amount shown when above 0 | `container-slot surface-darker` 34px slot: quest icon, dark radial corner, `checked.png` (18x14) bottom right |
| Line 1 | item name, `text-whiteExp` | quest title, `pixel-font-14 text-whiteRegular` |
| Line 2 | the item's rarity label in its rarity colour (or a per-item custom colour), `pixel-font-14`, hidden when the item has none | `subtitle`, or "Reward ready" / "Recompensa pronta" in `text-ally` with `redeem.png` |
| Duration | 5 s (no caller found passes `options`) | `Infinity`, `id: "tutorial-quest-completed"` |
| Click | opens the inventory with the item selected | opens the quest log at the tutorial quest |

- **Item obtained** is used for single item rewards: quest rewards, store and Yasir purchases, runes and surprise
  cubes. After a battle it only announces a surprise cube drop, and only when no tutorial quest became ready.
- **Quest completed** only fires for the tutorial quest line, when a server response has `tutorial` in `readyQuestIds`
  together with `questLogDiff.tutorial`. The step picks the title: "Rookgaard Quests", "Mainland Quests" or "Path to
  Awakening"; the subtitle is the finished step's objective. Redeeming the reward dismisses it.
- The quest table also has titles and icons for `codex`, `task`, `halloween` and `xmas`, but nothing calls the toast with
  them yet. Those quests only make the quest button blip (`setQuestBlip`).
- Gold, dust, shards, exp, tokens, stamina, outfits, mounts and achievements still use the normal toast.
- The icon set (`CA`) also has a `tip` icon (`/assets/icons/questionmark-mini.png`, 13x13), but no toast using it was found
  in the chunks (checked 2027-01-01). The board hints below use a different image, `tip.png`.

#### Extension notes

- `window.BAToast` copies both: the normal toast, and the card when `heading` is passed. Mods cannot call the native
  toast function (it is module-private).
- The bracketed classes above (`[animation-delay:300ms]`, `size-[34px]`) exist only while the game itself uses them, so
  the copy sets those values as inline styles. It relies on the game's `fill-width` and `shine` keyframes; without
  them the card still shows, only unanimated.
- `BAToast` finds the native Toaster by its inline styles (`z-index: 9999` and `pointer-events: none` on a fixed `div`)
  and starts its own stack beyond the native toasts. If a game update changes those styles, the two stacks overlap again.

### Native board hints (chunk review 2027-01-01)

The "Hint" / "Dica" box in the bottom left corner of the board. It is not a toast: no timer, no Toaster, and it stays
until the player closes it. Source: the `game-*.js` page chunk; find it again by searching for `BoardTip` or
`closedTipIds`. The Sewers hint was seen on the live page, the rest comes from the source.

#### When it shows

- Only on the eleven free Rookgaard maps, one hint per map, and only for a player of level 20 or lower.
- Never in sandbox mode or before the player is loaded.
- Open at first on a map that is not beaten yet, collapsed to a small button with a shine on a beaten one.
- `state.menu` flag `flags.forceTip` shows it at any level and open at first (still not in sandbox mode).
  It is set by the "Force tip" checkbox in the game's own devtools panel, which also saves it under the `devtools` storage key.
- It fades out (`data-dragging="true"`) while a creature is dragged.

Open and closed state is in `state.board`, per hint id: `closedTipIds` (hints of unbeaten maps that were closed) and
`openedBeatenTipIds` (hints of beaten maps that were opened).

| Map | Hint id | Hint | Tiles marked |
| --- | --- | --- | --- |
| `rkswrs` | `sewers` | Drag your Orc Spearman to the map and press Start | 83 |
| `rkwht` | `wheatField` | Claim the tutorial reward, else use a Summon Scroll, else positioning | 81 |
| `rkevgr` | `evergreenFields` | Claim the tutorial reward, else focus on the same enemy | 50, 65 |
| `rkwlf` | `wolfsDen` | Positioning can be the key to victory | 114, 85 |
| `rkhny` | `honeyflowerTower` | Quest reward ready, else use a Summon Scroll, else complete quests | - |
| `rkspdr` | `spiderLair` | Use Insight Stones, else leave creatures at the Daycare | - |
| `rkgblnb` | `goblinBridge` | Position ranged and melee creatures properly | 66, 81, 96 |
| `rkgblnt` | `goblinTemple` | Spend gold at the Store, else upgrades and bundles | - |
| `rkminom`, `rksklt`, `rkktn` | `minotaurMageRoom`, `upgradeTier`, `katanaQuest` | The general hint below | - |

General hint, first match: a reward to claim (level, tutorial, task, cards or seashell quest), Insight Stones, Dice
Manipulators of rarity 4 or 5, "go back to previous maps to grind" (owns the Mountain Fortress and a creature with a
tier), Mountain Fortress.

**Marked tiles:** while the hint is open, each listed tile gets a dashed `stroke-tip` square (one map uses
`stroke-drowning`), a bouncing `/assets/icons/pointer-down.png` and a grey picture of the suggested creature. The mark
goes away when something stands on the tile. The element has `data-highlighted-tile-index="<tile>"`.

#### Markup (open)

```html
<div data-dragging="false" class="opacity-100 transition-opacity data-[dragging=true]:pointer-events-none data-[dragging=true]:opacity-0 absolute bottom-1.5 left-1.5 z-4 drop-shadow-[0_0_18px_#00000030] animate-in fade-in max-w-[190px] lg:max-w-[300px]">
  <div class="pointer-events-none absolute -bottom-1.5 -left-1.5 -right-8 -top-5 -z-1" style="background: radial-gradient(...)"></div>
  <button class="group focus-style-visible widget-top widget-top-text flex w-full items-center gap-1.5" aria-label="Close hint" data-cuelume-press="true">
    <img src="/assets/icons/tip.png" alt="" width="11" height="11" class="pixelated">Hint
    <span class="widget-top-button group-active:frame-mini-pressed">(lucide x icon)</span>
  </button>
  <div class="widget-bottom pixel-font-14 px-1.5 text-whiteRegular lg:pixel-font-16">TEXT</div>
</div>
```

In the text, `text-whiteExp` marks game terms, `text-tip` (`#f8c810`) the benefit, and `action-link` buttons open a menu.
Each hint sets its own width per language. Collapsed, it is a normal small button with the icon, "Hint" and an endless shine.

#### Extension notes

- The box belongs to React: never move or remove it. To find it, use `img[src*="icons/tip.png"]`, not the label (translated).
- Mods cannot add a hint to the game's table (it is module-private). A mod hint needs its own element.
- The bottom left corner of the board is taken on these maps for new players, so do not put an overlay there.
