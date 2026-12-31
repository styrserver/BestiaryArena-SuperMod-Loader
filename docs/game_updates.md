# After a game update

Run `node tools/check-all.mjs`, then follow the part for whatever it reports.

- [Ability scenes](#ability-scenes)
- [Creature combat snapshot](#creature-combat-snapshot)
- [Fast simulation](#fast-simulation)

## Ability scenes

Hovering a creature's ability icon in the Cyclopedia shows a small scene: numbered tiles, the creature's
own sprite as caster, a projectile, the hit area flashing, and the game's effect animation. The scene
shows at once and starts playing after 0.5 seconds, from the beginning, every hover.

The game exposes none of this through its API. It lives in each creature's class in the minified creature
bundle (area masks like `"\nOOXOO\nXX+XX\n..."`, `missile:"fire"`, `effect:"largeFireExplosion"`), and the
effect sprite ids in a separate effect table (`{bleed:1,...,largeFireExplosion:7,...}`). So the mod ships a
snapshot, same idea as `docs/game_updates.md`:

- **Live first.** `BestiaryCombatOverrides.getLiveScenes()` (`content/ba-combat.js`) parses the scenes and the effect /
  missile id tables from the running game's own modules, so a game update needs no snapshot refresh (see
  [Live creature data](#live-creature-data)). `getAbilityScene` order: hand-written `ABILITY_SCENE_OVERRIDES`, then live data,
  then the snapshot (used when the live data is not available). Cooldown constants are live too. The
  row builder `sceneRowFrom` is shared with the tool. Effect frame counts come from the snapshot, else are measured
  from the sheet on first use (the effect is omitted until it has loaded); missile sheets are probed the same way.
  Log: `[creature-database] combat data source: live game`.
- `ABILITY_SCENE_DATA` (now the fallback, and the check that live parsing still matches) in `database/creature-database.js`, between the `// BEGIN ABILITY_SCENE_DATA` and
  `// END ABILITY_SCENE_DATA` markers. Never edit it by hand: `tools/check-ability-scenes.mjs` writes it.
- Read through `creatureDatabase.getAbilityScene(gameId)` -> `{ name, masks, missiles, effects }`.
- Parser: the `sc` field in `content/ba-combat.js` (`sceneFields`), shared with the combat snapshot parser.
- Renderer: `createCyclopediaAbilityScene` in `mods/Super_Mods/Cyclopedia.js`.

### Data shape

```
128: {"n":"Orshabaal","sc":{
  "m":  [{ "a": "target", "rows": ["OOOOOXOOOOO", ..., "XXXXX+XXXXX", ...] }],
  "mi": [{ "n": "fire", "id": 4 }],
  "fx": [{ "n": "largeFireExplosion", "id": 7, "f": 14, "b": 1 }]
}}
```

- `m`: one entry per area mask the class uses. `rows`: `+` origin tile, `X` hit, `O` not hit. `a`:
  `target` (mask centred on the enemy, caster in the corner, projectile flies over) or `self` (mask
  centred on the caster, no projectile). Several masks render side by side. The grid is a square window sized to the ability (farthest hit tile + 1 tile of padding, at least 5 x 5, origin in the middle); tile numbers are the game board's (15 x 11, row by row, origin 82), blank outside the board.
- `mi`: missiles `{ n, id }`. `id` is the sheet `/assets/MISSILE/{id}.webp` (96x96: eight 32px direction frames in a 3x3 layout); the scene picks the frame facing from caster to target.
- `fx`: effects the class publishes. `b: 1` (set by the tool for the game's `large*` effects) means one big burst on the origin
  tile; any other effect (fire, ...) plays on every tile the mask covers. `id` is the sheet `/assets/EFFECT/{id}.webp`; `f` its frame count
  (PNG height / width: square frames, 64px wide for most sheets, 32px for some like `energy`, stacked vertically). Effect ids that have no sheet (for example
  99005 `corymVanguardFx`) are left out and printed as a `WARN`.
- `fx.w: 'self'`: the effect plays on the caster (buffs); without it, on the target / the hit tiles. The tool reads
  this from the emitter in the class (`this.fxEmitter` = self, anything else = target).
- `m.g: 1`: generic one-tile mask. When a class has no area mask (single-target hits, buffs), the tool writes
  `['+']` around the target if the ability throws a missile or plays an effect elsewhere, around the caster if
  every effect is on itself. A creature with no mask, missile or effect has no extracted scene.

- `m.line: 1` (hand-written only): the hit tiles are the straight run from the caster to the target (electric chains,
  Dark Apprentice / Dark Magician); the mask only sizes the grid.

### Hand-written overrides

`ABILITY_SCENE_OVERRIDES` in `database/creature-database.js` (between its own BEGIN / END markers) holds scenes for
creatures the tool cannot read: abilities in shared components (Dragon's fireball), pulses on neighbouring tiles
(Ghoul), buffs (Tortoise). Same row shape as the generated data; an entry wins over the extracted row. The tool
never rewrites this block. An entry of `null` means "no scene on purpose" (a quote-only ability, a match rule).
Single-target and passive/buff entries were read from the ability text and only place the ability (target tile or
caster), not its exact area. The tool prints a `COVERAGE` line and lists creatures with neither an extracted scene nor an
override as `TODO` (information only, exit code unchanged); read the creature's class in the bundle, then add an
entry.

### Floor tiles

Each tile is the game's own ground sprite (`CYCLOPEDIA_SCENE_FLOOR` in Cyclopedia.js: sprite id 351, 4 x 4 crop variants),
the same markup the Map Editor places (`.sprite.item.id-N > .viewport > img.spritesheet` with `--cropX` / `--cropY`).
The game's stylesheet paints it; the variant per tile is picked deterministically so the floor looks varied but
stable. If the page cannot paint the sprite the tile keeps a dark fallback colour; the `floor sprite` debug line
reports `painted`.

### When to run it

After a game update, or when a scene looks wrong (wrong area, missing effect). `check-all.mjs` and the
`/check-game-update` skill run the check automatically.

```bash
node tools/check-ability-scenes.mjs            # read-only; exit 1 on NEW / CHANGED / REMOVED
node tools/check-ability-scenes.mjs --update   # rewrite the data block
```

| Output / exit code | Meaning |
|---|---|
| `OK: N creatures with scenes match the snapshot.` (0) | Current. |
| `NEW` / `CHANGED` / `REMOVED` (1) | Snapshot differs from the game; review, then `--update`. |
| error message (2) | Download or parsing failed. Not "OK". |

### Hint marker

A creature with a scene gets a small play badge (▶) in the top-right corner of its ability icon (`data-ability-scene-hint`), so the
player knows there is something to see on hover.

### Several abilities, timing and placement

- **Parts:** a creature with several abilities lists them under `sc.p` (hand-written rows only; Demon: energy beam +
  great fireball). `getAbilityScene` returns `{ name, parts }`, one part per ability with `label`, `masks`, `missiles`,
  `effects` and `cooldownMs`; parts render side by side with a caption each. A row without `p` is one part.
- **Timing:** one loop is the ability's real cooldown from `CREATURE_COMBAT_DATA` (`cd` names the constant, default
  `COOLDOWN_MS` / `BASE_COOLDOWN_MS`, clamped to 1.5 - 8 s). The projectile flies about 70 ms per tile, effects play
  about 60 ms per frame (500 ms at least), the area flash lasts a little longer than the projectile.
- **Placement:** the scene shows in a fixed panel appended to `<body>`, right of the ability icon and top-aligned with
  it, the same place for every creature, kept inside the window; it ignores the mouse so the hover stays stable. It is
  removed on mouse-leave, or when the creature view is replaced while hovering (a 300 ms guard interval).

### Reading the game live

Prefer extracting over hand-writing, so a game update fixes scenes by itself:
- The scene class is found through `super({...t,...<metaVar>})`, also for classes with fields before the constructor.
- Masks are read both as `var=(0,K.fO)("...")` and as object properties (`tx={inner:...,outer:...}` -> `tx.inner`).
- A `scanCoordinates(<mask>(...))` whose mask the parser cannot resolve is printed as `WARN area scans with a mask the
  parser cannot resolve`; such a creature gets no generic one-tile scene (it shows as TODO) until the parser or an
  override covers it.
- A missile or effect name whose sprite sheet does not exist (`oldFire`, `oldFireFx`, ...) is left out and printed
  as a `WARN`.
Add a hand-written override only when the class cannot be read (shared components, `tile.neighbors`, buffs).

### Lifecycle

The scene is built on the first hover of the ability icon (not when the creature view renders) and reused for
later hovers. Sprite sizes (floor, caster) are measured when it is first shown, inside the hover handler. Timing
constants live in `CYCLOPEDIA_SCENE_TIMING`. Each asset URL is probed (size check) once per page.

### Debugging

Set the popup **Log Level** to `verbose` and filter the console for `[Cyclopedia][ability-scene]`: it logs
the scene build, each grid's size, every missile and effect (name, id, URL, size) and an `asset ok` / `SIZE MISMATCH` line per image (a failed load is a `console.error`), the caster sprite fit, and hover start,
play and end. A creature without scene data logs `hasSceneData: false`.

If the parser stops finding masks, check the regexes in `sceneFields` against the live bundle first (the
mask is `<var>=(0,<mod>.<fn>)("\n...")`, used as `<var>(t.position)` or `<var>(this.position)`).

### Mechanic tags and templates

Some abilities have no area to draw (a push, a sleep then charge). The parser tags them by code shape (`sc.t`, in
`content/ba-combat.js`): `push` = the auto attack calls `displaceTarget` (Ancient Scarab; the Wyvern's screech also
displaces, but over an area, so it keeps its extracted scene) and `sleep` = `sleepPassiveTicker` (Bear), `arena` = `tryCreateArena` (Behemoth). Tags travel in
the snapshot row (`"t":["push"]`, written by the tool) and the live row. `getAbilityScene` replaces the extracted area
by the tag's template in `ABILITY_SCENE_TEMPLATES` (`database/creature-database.js`), drawn against a dummy by
`createCyclopediaPushGrid` (modes `push`, `charge`). A new mechanic = a tag regex, a template, and (if it moves
actors) a renderer mode; creatures that match nothing keep the generic area scene or are listed as TODO by the tool.
Hand-written `ABILITY_SCENE_OVERRIDES` still win over tags.

### Effect sheets: frame size and playback come from the game's stylesheet

Every effect (`/assets/EFFECT/N.webp`) has its frame size, frame order and timing in the game CSS (`.effect.id-N`,
`@keyframes effect-N`): e.g. `floorSpike` (294) is 64x64 frames over 1.2s (frame jumps at 0/17/25/67/75/83/92%), `smoke` (242)
is 12 frames of 32x64 and plays frames 6-11 in 0.6s. A frame sits with its bottom-right on the tile (so a 64px frame spills one
tile up and left). Nothing of this is hardcoded in the scenes:

- `creatureDatabase.getEffectSheet(id)` reads it **live**: it puts an element with the game's own markup (`sprite effect id-N`)
  in the page and lets the browser's CSS cascade resolve the size and animation, then reads the named `@keyframes`.
- `EFFECT_SHEET_DATA` in `creature-database.js` is only the fallback (when the page has no rule). `node tools/check-ability-scenes.mjs`
  reads the same rules from the live site's stylesheet (`tools/effect-sheets.mjs`) and fails on drift; `--update` rewrites the fallback.
- The scene draws effects through `cyclopediaSceneEffectPlan` / `...Css` / `...Keyframes` in `Cyclopedia.js`.
  Only hand-sized bursts (`sz`, e.g. Blue Djinn) and the Elf/Geomancer rune and stone sprites use their own code.

### Writing a hand-built scene (the `scene<Creature>()` functions)

Most creatures from id 1 on have a function in `database/creature-database.js` (`sceneKnight()`, `sceneCyclopsSmith(awaken)`, ...) wired in `ABILITY_SCENE_OVERRIDES`, and a second entry in `ABILITY_SCENE_AWAKENED` when the awakened class differs. Build one from the creature's **class in the game bundle** (`loadChunks()` in `tools/check-creature-combat.mjs`), not from the tooltip: colours, sizes, timings and effect ids all come from the code.

- **Shared helpers** (next to `SCENE_FX`): `sceneSelf()` (the caster alone), `sceneDmg(at, on, how, crit, dtype)` / `sceneHeal(at, on, crit)` / `sceneTaunt` / `sceneArea(mask)`, `SCENE_FX` (`heal`, `poof`, `magicPoof`, `teleportBlue`, `haste`, `moe`, `raiseStat`), `SCENE_BAR` (cooldown blue, ability power purple), `SCENE_TICK_MS` (62.5), `walkStepMs(speed)`, `sceneInvisibleLoops(at, count, where)` (the looping `heal` that stands in for an invisible creature), `SCENE_MISSILE_MS` (225: every missile flies that long) and `SCENE_VILLAIN_TI` (the villain Ti attacker). Reuse them; do not retype an effect id.
- **Scene bases:** `sceneBoard(half)` (the caster alone on a `half`-tile board with `noBlood`: most scenes start with `...sceneBoard(3)`), `sceneTarget()` (the target tile alone, for a scene spelled out in effects), `sceneTiMate(dx, dy, facing, extra)` (a villain Ti; `extra` adds mate options) and `sceneWebs(at, ms)` (the spider's web items on the target and its four neighbours). Use these instead of retyping the object.
- **Moving things (engine options added with the Bride, Werefox and Black Knight):** a `casterFlee` step is `[dx, dy, speedBonus, waitBefore]` (a pause before it); a mate `walk` step is `[dx, dy, waitBefore]` and a mate may be an item sprite (`item: spriteId`, the Bride's heart, the Tentugly tentacle). `casterInvisible: { at, until }` fades the walking caster out and back (a `filter` fade). The overlay `circle` takes `whirl: true` (the Yeti's spinning snow layers). `showCyclopediaWindows` merges overlapping chip windows, so a scene cannot crash the panel with them.
- **Grid size:** the grid always reaches one tile beyond the farthest spell: a mask's farthest `X` tile, a flash tile, or a tile of an effect that covers 3 or more tiles at once (a wave, a burst: not an effect on one creature's tile), plus one (`L.padding`). `gridHalf` only asks for more (a caster standing in a corner at its range).
- **Start:** every loop starts with 1 s of cooldown left: the first cast is at 1 s (a scene that casts sooner is moved later as a whole, `warpCyclopediaSceneStart`) and the cooldown bar fills to ready at the cast. The Bear, walls, arena and barrel grids keep their own timing.
- **Target:** the default target on the target tile is the villain Ti (id 119), also for the push / charge / arena templates; the Dead Tree (id 75) is only for a scene that needs a real tree (Black Knight). Creatures stand unless they move between tiles (separate walking and standing copies, `buildCyclopediaSceneWalker`).
- **Blood:** every damage number on a creature leaves floor blood on its tile, the game's `hp.bleed`: the splash item 2889 on a normal hit, the pool item 2886 on a crit or a kill (blood colour of the creature, 40% opacity). `noBlood` only stops the automatic blood effect. Corpses are drawn at native size, bottom-right on the tile.
- **Coordinates:** effect `tiles` count from the TARGET tile (the caster in a self-anchored scene); `to`, status icon / bar / stun / number `on` count from the CASTER; `anchor: 'target'` for mates and overlays placed from the target; flight `from` / `to` are relative to the scene centre.
- **Things that move:** a number, bar, stun or status icon whose `on` is `'self'` follows the walking caster (`casterFlee`), and one whose `on` is the tile a walking mate STARTS on follows that mate (`cyclopediaMateWalkKeys`). An `on` that is already the tile it ends on stays where it is.
- **Cooldown bar:** automatic from the class (`cb` / `cv` in the snapshot, drawn over `cooldownMs` from the cast, `cooldownCastAt` to move the cast). `noCooldownBar: true` when the scene draws its own `bars`.
- **Normal attacks:** a generic attack loop is added for creatures with a ranged or melee auto attack, played 100% faster than the real attack delay (`SCENE_ATTACK_SPEEDUP` in `autoAttackOf`: half the delay, rounded to 100 ms, at least 500 ms); the explicit hit times of a hand-built scene stay real; `noAutoAttack: true` (and the `SCENE_NO_AUTO_ATTACK` list) when the scene already draws its own hits.
- **Which parts show:** `getAbilityScene` drops a part that animates nothing. A part counts when it has `mi`, `fx`, `overlays`, `flights`, `mates` or `passives` (or an `X` in a mask); a scene with only `numbers` / `bars` is dropped.
- **Left out on purpose:** effects and missiles with no sprite sheet (`corymVanguardFx`, `thalasArrow`, `hunterTrap`), the Monster Cauldron head transformation, awakened-only buffs that change nothing visible. Say so in the function's comment.
- **Always write the function comment first:** one paragraph with what the class does (numbers, timings, ids) and what the preview shows.

#### Checking a scene

```
node tools/check-ability-scenes.mjs        # snapshot + effect sheets vs the live game
node tools/check-scene-data.mjs            # every scene is well formed (kinds, ranges, timings; warns on numbers 1-100 ms from a landing)
node tools/audit-scenes.mjs --from 59 --md docs/scene_audit.md   # what each class does that its scene does not
```

The seven `check-scene-data` warnings for Elf Scout, Magma Crystal and Cake Drake are intentional (the game schedules those hits just before or after the missile lands). The audit reads code, not pixels: a wrong position or timing still needs a look in the Cyclopedia. After a refactor of `creature-database.js`, run `node tools/check-scene-data.mjs --dump before.json` and again with `--dump after.json`, then `node tools/check-scene-data.mjs --diff before.json after.json`: the scenes must be identical.

## Creature combat snapshot

The Cyclopedia "Combat details" panel (title-bar toggle beside the creature name) shows each
creature's ability constants: cooldowns, durations, damage bases, AP ratios, caps. The game does not
expose them through its API, only inside its minified creature bundle, so the mod ships a snapshot:

- `CREATURE_COMBAT_DATA` in `database/creature-database.js`, between the
  `// BEGIN CREATURE_COMBAT_DATA` and `// END CREATURE_COMBAT_DATA` markers.
- Never edit that block by hand. It is generated by `tools/check-creature-combat.mjs`.

Nothing refreshes it automatically. After a game update the snapshot stays at the old numbers until
you run the steps below. Background on what the constants mean: `docs/game_internals.md`,
"Per-creature ability constants".

### When to run it

- After the game ships an update (patch notes, new creatures, rebalanced abilities).
- When a Cyclopedia combat panel looks wrong (for example constants that do not match the in-game
  ability tooltip).

### Steps

Run from the project folder (the one that contains `tools/` and `database/`). Needs Node 18+ (global
`fetch`) and an internet connection; it downloads the live game chunks from bestiaryarena.com.

1. Check for drift (read-only, changes nothing):

   ```bash
   node tools/check-creature-combat.mjs
   ```

2. Read the result:

   | Output / exit code | Meaning |
   |---|---|
   | `OK: N creatures match the snapshot.` (exit 0) | Snapshot is current. Stop here. |
   | `NEW <id> <name>` (exit 1) | Creature in the game with no snapshot entry. |
   | `CHANGED <id> <name>: KEY: old -> new` (exit 1) | A constant, or `attackDelayMs`, differs. |
   | `REMOVED <id> <name>` (exit 1) | Snapshot entry for a creature the game no longer has. |
| `EXTRA <id> <name>: KEY = value no longer appears ...` (exit 1) | A hand-written `CREATURE_COMBAT_EXTRA` number is gone from the game's code: the game changed it. Re-read it (see below) and fix the row by hand. |
   | error message (exit 2) | Download or parsing failed. The result is not "OK": do not trust the snapshot as current. |

3. Review the lines. Check that each change is plausible: a rebalance shows as a few `CHANGED`
   constants; a whole creature gaining or losing its constants usually means the extractor picked the
   wrong definition (see "Troubleshooting").

4. Write the new snapshot:

   ```bash
   node tools/check-creature-combat.mjs --update
   ```

5. Re-run the check. It must now print `OK`:

   ```bash
   node tools/check-creature-combat.mjs
   ```

6. Open the Cyclopedia in the game, toggle the combat panel on a creature you changed, and compare
   with the game's own ability tooltip. Commit `database/creature-database.js`.

### Troubleshooting

- **Exit 2, `creature bundle not found` / `only N creature entries found`.** The game's bundle
  layout changed, so the extractor's anchors no longer match. Fix `tools/check-creature-combat.mjs`;
  do not run `--update` until the check parses normally.
- **The creature code is one webpack module per creature (King of the Hill update, 2026-12-18).** Until then the
  whole creature layer was one module. Now the metadata (`name:"X",roles:[...],queryTags:`), the ability constants
  (`A={...}`), the class and its exports (`{Name, NameData}`) live in each creature's own module, and an eager
  registry module lists all ids (`1:{constructor:iv.Rat,metadata:iv.RatData},...`, with `alias=i(<moduleId>)` in its
  header); some creatures are written inline in the registry module (Orc, Barrel Goblin, ...). The name -> id table
  (`Rat:1,Minotaur:2`) is in another chunk. **Never join the chunks into one source:** minified names (`sV`, `r`, ...)
  repeat between modules, so constants are read from the wrong scope (a trial join dropped `r`, `rc`, `am`, `cb` and
  summons for dozens of creatures). `analyzeChunks(chunks)` in `content/ba-combat.js` (via `analyzeCreatures()` in
  `tools/lib.mjs`) splits every chunk into modules, reads the registry, and analyses each creature module alone
  (`analyzeModule` with `nameToId`, `baseOf`, `imported`). Event variants (`X={...alias.BaseData,name:"...",skill:p}`) take their
  base from the module the alias points to, and tooltip constants imported as `alias.ABILITY.KEY` are resolved through that
  module's exports. It needs the registry (at least 100 ids) and exits 2 with a message when it is not found.
  If a creature looks wrong after a game update, open its module (`registry[id].moduleId`) and compare with the snapshot
  before `--update`. Gazers (ids 93-97) have no `name:` metadata and no snapshot rows on purpose.
  The page side (live reader and Map Editor overrides) uses the same parser per module since 6.1.0.
- **Hundreds of `REMOVED effect sheet N` lines, or "effects or missiles with no sprite sheet" (same update).** The game now serves
  `/assets/ITEM`, `EFFECT`, `MISSILE`, `playerMount`, `playerOutfit`, `playerOutfitMounted` and `OUTFIT` only as **`.webp`**
  (`.png` is 404). `portraits`, `icons`, `spells`, `room-thumbnails` and `playerOutfitOverride` are still PNG. The tools
  read both formats (`imageSize()` in `tools/effect-sheets.mjs`). The game's CSS also stopped repeating the default
  32x32 frame: `.effect.id-1{--sHeight:192px}` means a 32x32 frame in a 32x192 sheet, so the parser fills in
  `:where(.sprite.effect){--width:32px;--height:32px;--sWidth:32px;--sHeight:32px}` first. If the extension's own
  sprites go blank after an update, check the file extension before anything else.
- **Mod-built item / effect / missile icons draw as broken images (same update).** The stylesheet no longer maps those sprites
  to files (only a handful of `.sprite.item.id-N` rules are left; outfits still have theirs). The game now writes a real
  `src` (`/assets/ITEM/{id}.webp`, folder from the `item` / `effect` / `missile` class, id from `id-N`) on each image it
  renders. Mod markup that copies the game's `<div class="sprite item id-N"><img class="spritesheet">` without a `src`
  therefore shows a broken icon (the Cyclopedia scene floor tiles were the visible case). `window.BASpriteSrc`
  (`content/client.js`) fills the `src` in for every such image, found at load and through a `MutationObserver`; it never
  touches outfit images (class `actor`) or an image that already has a `src`. Like the game, it gives ids above a limit no
  `src` (`MAX_ID`; the game has `{ITEM:999969,EFFECT:999,MISSILE:999}` in `_app-*.js`): those are custom sprites drawn by
  CSS, and a `src` for them is a 404. A new mod needs no extra code. If icons break
  again, the helper's rule no longer matches what the game does: compare a game-made `.sprite .spritesheet[src]` with
  `BASpriteSrc.urlFor`. `node tools/check-sprite-src.mjs` tests the helper offline.
- **Cyclopedia Codex progress falls back to a rougher count ("Codex progress resolver failed").** The game's Codex
  resolver now reads `ownedMonsters` (owned creatures already grouped per creature: `{ gameId, count, best: { rarityLevel,
  tier, shiny, hundo, level } }`) where it used to read the raw `monsters` list and group it itself, so the old call threw
  `Cannot read properties of undefined (reading 'map')`. `getCyclopediaCodexCatalog()` finds the game's own grouping
  function by shape and uses it; `aggregateCyclopediaOwnedMonsters()` in `content/client.js` (`window.BACodexOwned`, shared with Better Codex) is a local copy of the same rule
  (highest tier first with sealed last, then genes, shiny, exp) for when it cannot be found. Every resolver call (Cyclopedia, Better Codex) passes
  `monsters` and `ownedMonsters`. `node tools/check-codex-resolver.mjs` tests the grouping offline and fails when the game's
  resolver reads a key the mod does not pass or ranks copies differently.
- **A creature shows constants that belong to something else.** Two metadata objects can share a name.
  Example: the "Old Minotaur Archer" boss (lifesteal below 25% HP) reuses the name "Minotaur Archer"
  but the playable one (id 34) stocks bolts. The extractor resolves this with the game's registry
  entry `34:{constructor:..,metadata:..}`; if a creature is still wrong, look for a second definition
  of that name in the chunk and check which one the registry points to.
- **Creatures missing from the snapshot.** Chubby / Spiky / Psychic / Sturdy / Mystic Gazer and
  Football Elemental are known gaps: their metadata is not in either shape the tool reads.
- **Attack delay.** `ad` is the base auto-attack delay in ms. `null` means the 2000 ms engine
  default.

### Values by variant (`v`)

A constant that is a flat table of numbers by variant (Knight's `EXORI_CD_MS: { NONE, CLUB, SWORD, AXE }`, one cooldown per
weapon) is extracted into the entry's `v` field, not `c`: there is no single number to override. The Cyclopedia and the Bestiary
show each variant as its own row ("Exori cd axe"); the Map Editor does not list them.

### Hand-written extras

`CREATURE_COMBAT_EXTRA` (same file, below the generated block) holds numbers the game keeps in unnamed
minified variables (Wasp poison, Bug stacks, Tortoise armor, Rat transform buffs, ...). The tool cannot
extract them, so they are written by hand and shown in the Cyclopedia only (the Map Editor never lists
them). The check confirms each number still appears in its creature's code; it cannot tell what the
number means, so after an `EXTRA` line read the creature's class in the bundle and update the row.

### Related

- `database/creature-database.js`: the snapshot and `getCreatureCombatData(gameId)`.
- `tools/check-creature-combat.mjs`: extractor, check and `--update`.
- `docs/game_internals.md`: "Per-creature ability constants" and "Combat engine rules".

### Live creature data

`creatureDatabase.getCreatureCombatData()` and `getAbilityScene()` use the running game's numbers, so a balance patch or a new
creature shows without a release. `BestiaryCombatOverrides.getLiveCombat()` takes the module sources from webpack's module table
on first use (about 100 ms, once) and runs the parser the check tools use. The snapshot is used while the game is loading, when
the registry or a table is not found, or when fewer than 80% of the saved creatures still have all their constants
(`getLiveCombatRows` in `database/creature-database.js`; it logs a warning). Not live: `CREATURE_COMBAT_EXTRA`,
`ABILITY_SCENE_OVERRIDES` and the awakened scenes, which are hand-written. Works in the Firefox build too, where `content/injector.js`
loads the script. Keep the snapshot current after an update all the same: it is the fallback and what the 80% rule compares with.

### Constant overrides (experimental, Map Editor)

The Map Editor creature panel lists every snapshot constant under "Native combat constants" as an
editable number (times in ticks). Like Attack CD, the numbers are saved on the placed creature
(`actor.combatConstants`, snapshot units) and apply only while the Map Editor test battle runs; leaving
the test restores the originals.

- `content/ba-combat.js`, part 1: shared parser. `tools/check-creature-combat.mjs` `require`s the same
  file, so a drift check that passes means the instrumenter still finds the same constant objects.
  (Part 2 is a no-op under Node.)
- `content/ba-combat.js`, part 2: MAIN-world script (`world: "MAIN"`, `document_start` in
  `manifest.json`). Wraps `webpackChunk_N_E.push` and instruments each creature module so every constant
  object registers itself (`self.__baCT`); no value is changed at load. API:
  `window.BestiaryCombatOverrides.applyLive(overrides)` / `restoreLive()` / `canOverride()` / `isReady()`.
  The check tool reports `HOOK` lines when an instrumented module no longer parses or a constant is out of reach.
- Same-type creatures on a map share one constant table, so differing values on them: last one wins.
  Event variants that share a constant object behave the same way.
- Values the game copies elsewhere at module load (not read from the table at use time) are not affected.
- Chrome build only. `manifest_firefox.json` (MV2) has no MAIN-world content scripts, so the script loads too late
  (`canOverride()` is false); the panel says so and the values are saved but not applied.
- If a game update changes the module layout, the hook leaves the original module untouched and logs an
  Error Log entry; run the check tool, fix `ba-combat.js`, then `--update`.

## Fast simulation

Optional mode of `mods/Official_Mods/Board_Analyzer.js` (setting `fastSimulation`, off by default,
checkbox "Fast simulation" under Analysis). The engine code is adapted from Orw's Better Board
Analyzer (https://bestiaryarena.com/profile/orw).

### What it is

The game's own `World` class (see "Combat engine rules" in `docs/game_internals.md`) run headless. It is
not a second combat implementation: the rules, RNG (`xoroshiro128plus(seed)`) and tick loop are the
game's. Fast mode only skips what real mode needs the board for.

| | Real mode (default) | Fast mode |
|---|---|---|
| How a run is played | Sets `customSandboxSeed` and `gameStarted` on the board; the game plays it | `new World(...)`, then `tickEngine._advanceTick()` in a loop, like `serverPlay()` |
| Board | Sandbox mode, hidden, turbo, restored afterwards | Never driven |
| Speed | About 2 to 4 ms per tick at turbo | About 0.2 to 0.5 ms per tick (measured on one board: roughly 7 times faster) |

### Where it lives in `Board_Analyzer.js`

- `getNativeCombat()`: finds the game's minified modules by source shape (via `webpackChunk_N_E`) and
  returns `capture()` (live board to plain setup data), `createWorld()` and `result()` (ticks, grade,
  rank points). Uses the exports `aD` (rooms), `DG` (tiers), `yk` / `tE` (rank), and `Fc`, `B$`, `tt`,
  `nb`, `js` (rules). Those names are minified and can change in any game build.
- `createFastRunner()`: runs one seed, yielding to the page every `FAST_YIELD_BUDGET_MS`. An exception
  counts as a villain win, like `serverPlay()`.
- `prepareFastEngine()` / `finishFastEngine()`: build the engine, verify it, hand it to the run loop.

`capture()` and `createWorld()` copy the game's own sandbox setup: pieces spawn villains first then by
`tileIndex`, every piece is tagged `playerMonster`, `file` pieces get genes `Fc + B$ * floor`, and the
rank counts survivors that are not spawned villains, alive and tagged. If the game changes any of that,
fast results drift from real ones.

### How it stays correct

1. **Verification at run time (automatic).** The first fast run on a room and floor plays 3 seeds through
   the real game and through the engine and compares `ticks`, win or loss, and `rankPoints` on wins.
   Each comparison is logged (`Fast check 1/3 seed N: real ... | fast ... | match`). Any mismatch, or
   any error building the engine, shows a toast and uses real simulation.
2. **Remembered result.** A passing room/floor is kept in `localStorage`
   (`board-analyzer-fast-verified`) for 24 hours, keyed by the game's build id
   (`__NEXT_DATA__.buildId`), `FAST_ENGINE_REVISION` and the room/floor. A game update or a bumped
   revision forces a new check. Without a build id only the current session is trusted.
3. **Verified rooms leave the board alone.** When the board is in sandbox mode and the room/floor is
   verified, the analysis skips sandbox switching, turbo and the board restore. It still hides the
   board if "Hide game board during analysis" is on. If the board is not in sandbox mode, or the room
   is not verified, the normal preparation runs, the board is captured again afterwards and
   verification happens on that board.
4. **Early warning after a game update:** `node tools/check-fast-simulation.mjs` (also run by
   `tools/check-all.mjs`). It downloads the game chunks and checks that the module markers, export names
   and the sandbox/rank setup above still exist. Exit 1 means review `getNativeCombat()` and
   `createFastRunner()`, bump `FAST_ENGINE_REVISION`, and run it again. It stamps
   `database/tool-runs.js` (key `fastSimulation`) like the other checks.

The tool cannot prove results are identical. It also cannot check what only exists at run time: the
`expToCurrentLevel` module match, the `ROOMS` match for the maps module, and the player-monster level
conversion (`min(expToCurrentLevel(exp), maxByTier[tier])`). Only the run-time verification covers those.

### Logging

At the default log level only errors print. At Info or Verbose: the per-seed verification lines, `Fast
simulation verified` or `already verified`, and one line per analysis with the average world setup and
tick time (`Fast engine: N runs, world setup X ms/run, ticks Y ms/run`).

### Limits

- Experience is still an estimate (random), as in real mode.
- Piece types other than `player`, `custom` and `file` throw `unsupportedPiece` and fall back to real mode.
- Rooms changed by other mods are not covered unless the game's room lookup returns them.
- Edits made while an analysis is running (for example in Hero Editor) are not picked up: the setup is
  captured once at the start.
- The 3-seed check can pass by luck on a rare divergence. Compare victory and S+ rates between the two
  modes on a few rooms if in doubt.

### After a game update

1. `node tools/check-all.mjs`.
2. If `check-fast-simulation.mjs` reports DRIFT: compare `getNativeCombat()` / `createFastRunner()` with
   the game's chunks (the chunk-reading approach is in `.claude/CLAUDE.md`, "Debugging native-code
   crashes"), update them, bump `FAST_ENGINE_REVISION`, re-run the tool.
3. In the game, run Fast simulation once on a room. The log should show `Fast simulation verified: 3/3`.
