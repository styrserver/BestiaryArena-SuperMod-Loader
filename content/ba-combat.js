/**
 * Reads the ability numbers and ability scenes out of the game's minified creature code, and lets the Map Editor change them.
 *
 * Every creature is its own webpack module, holding its ability numbers in plain objects like
 * `sV={STONE_TOSS_MS:1e3,BASE_HEAL:15,...}` that the game reads at runtime as `sV.BASE_HEAL`. This file finds those
 * objects, ties them to creature ids, and can rewrite a module so each object registers itself when the module runs
 * (`sV=self.__baCT("<module>:<offset>",{...})`), which lets a page script change a value live.
 *
 * Two parts in one file:
 *   1. Parser (`BestiaryCombatChunk`): pure string work, no DOM or game access. Browser:
 *      `globalThis.BestiaryCombatChunk`; Node: `require` (the tools/check-*.mjs drift checks and snapshots).
 *   2. Live data and overrides (`BestiaryCombatOverrides`), below: the page (MAIN world) side. It does nothing
 *      under Node.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BestiaryCombatChunk = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MS_PER_TICK = 62.5;
  const NAME_TABLE_START = 'Rat:1,Minotaur:2,"Minotaur Mage":3';
  /** Room obstacles (a crate, an event ball): they share a module with a creature but are nobody's summon. */
  const OWNERLESS_SUMMONS = new Set(['Trash', 'Ball']);
  /** Entry fields read from the creature's class instead of its constants; present only when the class has them. */
  const CLASS_FIELDS = ['r', 'rc', 'ic', 's', 'am', 'aa', 'cb', 'cv', 'v'];

  /** Whether `src` holds both the creature metadata and the name -> id table (the chunks joined into one text do). */
  function isCreatureBundle(src) {
    return src.includes('queryTags:') && src.includes(NAME_TABLE_START);
  }

  /** Whether `src` is a module that defines at least one creature. */
  const isCreatureModule = (src) => /name:"[^"]+",roles:\[[^\]]*\],queryTags:/.test(src);

  /** Splits the `{...}` literal opening at `open` on top-level commas -> [{start, end}] (absolute offsets). */
  function splitTopLevel(src, open, limit = 4000) {
    let depth = 0;
    let partStart = open + 1;
    const parts = [];
    for (let i = open; i < src.length && i - open < limit; i++) {
      const c = src[i];
      if (c === '{' || c === '(' || c === '[') depth++;
      else if (c === '}' || c === ')' || c === ']') {
        depth--;
        if (depth === 0) { parts.push({ start: partStart, end: i }); return parts; }
      } else if (c === ',' && depth === 1) { parts.push({ start: partStart, end: i }); partStart = i + 1; }
    }
    return null;
  }

  /** Every `var={UPPER_KEY:...}` constant object: minified var -> [{ at, open, close, obj: key -> {raw, start, end} }]. */
  function indexConstantObjects(src) {
    const byVar = new Map();
    const re = /(?:^|[,;{ ])([A-Za-z_$][\w$]{0,5})=\{(?=[A-Z][A-Z0-9_]+:)/g;
    let m;
    while ((m = re.exec(src))) {
      const open = m.index + m[0].length - 1;
      const parts = splitTopLevel(src, open);
      if (!parts) continue;
      const obj = {};
      for (const p of parts) {
        const text = src.slice(p.start, p.end);
        const km = /^([A-Z][A-Z0-9_]+):/.exec(text);
        // a lowercase sibling (Elf's `bonusRange:1`) is not a constant: skip it, keep the UPPER ones
        if (!km) continue;
        obj[km[1]] = { raw: text.slice(km[0].length), start: p.start + km[0].length, end: p.end };
      }
      if (!Object.keys(obj).length) continue;
      if (!byVar.has(m[1])) byVar.set(m[1], []);
      byVar.get(m[1]).push({ at: m.index, open, close: parts[parts.length - 1].end, obj });
    }
    return byVar;
  }

  /** The number a minified variable is declared as (`iw=3500`, or `ar=HX(1e3)` -> 1000) nearest before `at`, else null. */
  function declaredNumber(src, name, at) {
    const decl = new RegExp(String.raw`(?:^|[,;{}\s])${name.replace(/\$/g, '\\$')}=(?:\(0,[A-Za-z_$][\w$]*\.HX0?\)\()?(\d+\.?\d*(?:e[+-]?\d+)?)\)?(?=[,;])`, 'gi');
    let found = null;
    for (let m; (m = decl.exec(src.slice(0, at))); ) found = Number(m[1]);
    return found;
  }

  /** Returns { v, ms } (ms: already milliseconds, i.e. wrapped in the game's ms->ticks `HX()`). */
  function scalar(raw, src, at) {
    const v = String(raw).trim();
    const ms = /^\(0,[A-Za-z_$][\w$]*\.HX0?\)\(([\d.e+-]+)\)$/.exec(v);
    if (ms) return { v: Number(ms[1]), ms: true };
    // `HX(iw)` with `iw=3500` declared just above the table (Elf Arcanist's channel time): the nearest earlier
    // numeric declaration of that name.
    const viaVar = /^\(0,[A-Za-z_$][\w$]*\.HX0?\)\(([A-Za-z_$][\w$]*)\)$/.exec(v);
    if (viaVar && src) {
      const found = declaredNumber(src, viaVar[1], at);
      if (found != null) return { v: found, ms: true };
    }
    if (/^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(v)) return { v: Number(v), ms: false };
    return undefined; // nested objects, fractions, references: not shown
  }

  /**
   * A constant whose value is a flat object of numbers by variant -> { VARIANT: number }, times in milliseconds
   * (`*_TICKS` raw tick counts converted, `HX(ms)` values already ms), or null when it is anything else.
   */
  function variantTable(field, src, isTicks = false) {
    if (!field.raw.trim().startsWith('{')) return null;
    const parts = splitTopLevel(src, field.start);
    if (!parts || parts.length < 2) return null;
    const table = {};
    for (const p of parts) {
      const m = /^([A-Za-z_$][\w$]*):([\s\S]*)$/.exec(src.slice(p.start, p.end));
      const val = m ? scalar(m[2], src, p.start) : undefined;
      if (!val) return null;
      table[m[1]] = isTicks && !val.ms ? val.v * MS_PER_TICK : val.v;
    }
    return table;
  }

  /** Index just past the `}` that closes the object literal opening at `start` (capped at 20000 chars). */
  function objectEnd(src, start) {
    let depth = 0;
    const limit = Math.min(src.length, start + 20000);
    for (let i = start; i < limit; i++) {
      const c = src[i];
      if (c === '{' || c === '(' || c === '[') depth++;
      else if (c === '}' || c === ')' || c === ']') {
        depth--;
        if (depth === 0) return i + 1;
      }
    }
    return limit;
  }

  /** The attack delay in ms written in `seg` (which starts at offset `from` of `src`), or null. */
  function readAttackDelay(src, seg, from) {
    const delay = /attackDelayTicks:(?:\(0,[\w$]+\.HX0?\)\(([\d.e+-]+)\)|(\d+)|([A-Za-z_$][\w$]*)(?=[,}]))/.exec(seg);
    // `attackDelayTicks:ar` with `ar=HX(1e3)` declared above (Goblin, Rotworm): read the variable
    const viaVar = delay?.[3] ? declaredNumber(src, delay[3], from + delay.index) : null;
    return delay ? (viaVar != null ? viaVar : delay[1] ? Number(delay[1]) : delay[2] ? Number(delay[2]) * MS_PER_TICK : null) : null;
  }

  function parseNameToId(src) {
    const anchor = src.indexOf(NAME_TABLE_START);
    if (anchor < 0) throw new Error('creature name -> id table not found');
    const open = src.lastIndexOf('{', anchor);
    const close = src.indexOf('}', anchor);
    const json = src.slice(open, close + 1).replace(/([{,])([A-Za-z_$][\w$]*):/g, '$1"$2":');
    return JSON.parse(json);
  }

  /**
   * The combat numbers of every creature one module defines:
   *   { [gameId]: { n: name, ad: attack delay ms | null, r?: attack range, rc?: ranged flag, ic?: first-cast delay ms, s?: [{ n, st: baseStats, r?, rc?, ic? }] summons, sc?: ability scene hints (see sceneFields), c: { SNAPSHOT_KEY: number },
   *                 loc: { SNAPSHOT_KEY: { table, rawKey, ms, isTicks } } } }
   * `c` is the shape stored in CREATURE_COMBAT_DATA; `loc` says which constant object (`table`: module id and
   * source offset of its `{`, see tableId) and key hold the value, and how the game wrote it (see tableValue).
   *
   * `opts.moduleId`: the module's id; `opts.nameToId`: the name -> id table (another module);
   * `opts.baseOf(metaExport)`: the entry of the creature whose metadata another module exports (an event variant spreads
   * it: `X={...alias.GoblinData,...}`); `opts.imported(text)`: `{ c, loc }` of the constants `text` reads from other
   * modules (`alias.ABILITY.KEY`).
   */
  function analyzeModule(src, opts) {
    const { nameToId } = opts;
    const objects = indexConstantObjects(src);
    const metas = [...src.matchAll(/name:"([^"]+)",roles:\[[^\]]*\],queryTags:/g)];
    const metaStarts = metas.map((m) => m.index);

    /** Constants and attack delay read from the metadata text starting at `from`. */
    const readEntry = (from, to) => {
      const seg = src.slice(from, Math.min(to, from + 14000));
      const constants = {};
      const loc = {};
      const variants = {};
      const ownClass = src.indexOf('class ', from); // behind it comes whatever follows the creature: other creatures' tooltip helpers
      for (const r of seg.matchAll(/\b([A-Za-z_$][\w$]{0,5})\.([A-Z][A-Z0-9_]{2,})\b/g)) {
        const defs = objects.get(r[1]);
        if (!defs) continue;
        let def = null;
        // Nearest preceding definition. One defined after the next creature's metadata starts (`d.at >= to`)
        // belongs to that later creature: the segment only reaches it through a tooltip helper function
        // that sits between two creatures (Cyclops Smith used to read Dark Magician's DMG_BASE 5 / DMG_PER_AP 0.6).
        for (const d of defs) if (d.at <= from + 14000 && d.at < to) def = d;
        // A table written right in front of another creature's metadata is that creature's (Goblin's `al={...}` sits just before
        // `name:"Goblin"`). Read from behind this creature's class it is a neighbour's tooltip helper: Goblin Scavenger's window holds
        // the Gumslinger tooltip that prints Goblin's attack speed per level.
        // A table from another module (Regeneration Tank shares one defined far away) is a deliberate share, not a neighbour's.
        if (def && from + r.index > ownClass && ownClass > from && Math.abs(from - def.at) < 20000) {
          // The owner is the creature whose text holds the table (Goblin Assassin's `aw={STEROID...}`), or the one right behind it
          // (Goblin's `al`). It only counts when that creature's own text uses the table: one left behind by the creature before
          // it (Obelisk's `BASE_AP`) is nobody else's.
          const startOf = metaStarts.filter((at) => at <= def.at).pop();
          const claimedBy = metaStarts.find((at) => at > def.at && at - def.at < 2000);
          const usedBy = (at) => at != null && at !== from && src.slice(at, metaStarts.find((x) => x > at) ?? src.length).includes(`${r[1]}.${r[2]}`);
          if (usedBy(startOf) || usedBy(claimedBy)) continue;
        }
        const field = def && r[2] in def.obj ? def.obj[r[2]] : undefined;
        const val = field ? scalar(field.raw, src, field.start) : undefined;
        // A table of values by variant (Knight's `EXORI_CD_MS:{NONE:8e3,CLUB:8e3,SWORD:8e3,AXE:3e3}`, one per weapon) is kept
        // beside the constants, not in them: there is no single value to override live.
        if (!val && field) {
          const table = variantTable(field, src, r[2].endsWith('_TICKS'));
          if (table) variants[r[2].replace(/_TICKS$/, '_MS')] = table;
          continue;
        }
        if (!val) continue;
        // *_TICKS constants are stored in milliseconds under a *_MS name, so the panel has one unit.
        // A raw tick count is converted; an HX() value is already milliseconds.
        const isTicks = r[2].endsWith('_TICKS');
        const msName = r[2].replace(/_TICKS$/, '_MS');
        const name = isTicks && !(msName in def.obj) ? msName : r[2];
        constants[name] = isTicks && !val.ms ? val.v * MS_PER_TICK : val.v;
        loc[name] = { table: tableId(opts.moduleId, def.open), rawKey: r[2], ms: val.ms, isTicks };
      }
      // A creature whose own text reads no table, but whose tooltip is a shared helper (`TooltipContent:e0("apprentice")`, the
      // Dark Apprentice, which shares the Dark Magician's ability): the helper reads the shared table, defined after it. Take
      // that whole table, as the other creature's entry does.
      if (!Object.keys(constants).length) {
        const helper = /TooltipContent:([A-Za-z_$][\w$]*)\(/.exec(seg);
        const at = helper ? src.indexOf(`function ${helper[1]}(`) : -1;
        const refs = at >= 0 ? src.slice(at, at + 4000).matchAll(/\b([A-Za-z_$][\w$]{0,5})\.([A-Z][A-Z0-9_]{2,})\b/g) : [];
        for (const r of refs) {
          const def = objects.get(r[1])?.find((d) => d.at > at && d.at - at < 20000);
          if (!def) continue;
          for (const [key, field] of Object.entries(def.obj)) {
            const val = scalar(field.raw, src, field.start);
            if (!val) continue;
            const isTicks = key.endsWith('_TICKS');
            const msName = key.replace(/_TICKS$/, '_MS');
            const name = isTicks && !(msName in def.obj) ? msName : key;
            constants[name] = isTicks && !val.ms ? val.v * MS_PER_TICK : val.v;
            loc[name] = { table: tableId(opts.moduleId, def.open), rawKey: key, ms: val.ms, isTicks };
          }
          break;
        }
      }
      return {
        ad: readAttackDelay(src, seg, from),
        c: constants,
        loc,
        v: Object.keys(variants).length ? variants : null
      };
    };

    /** Adds the constants `text` reads from other modules; the entry's own win on a clash. */
    const addImported = (entry, text) => {
      const other = opts.imported(text);
      entry.c = { ...other.c, ...entry.c };
      entry.loc = { ...other.loc, ...entry.loc };
    };

    const out = {};
    const byVar = new Map(); // minified variable of a metadata object -> its entry
    metas.forEach((m, k) => {
      const end = k + 1 < metas.length ? metas[k + 1].index : src.length;
      const entry = { n: m[1], ...readEntry(m.index, end) };
      // Constants the tooltip reads from another module (`alias.ABILITY.KEY`); a table of this module wins on a clash.
      addImported(entry, src.slice(m.index, Math.min(end, m.index + 14000)));
      const owner = /(?:^|[,;{ ])([A-Za-z_$][\w$]*)=\{$/.exec(src.slice(Math.max(0, m.index - 24), m.index));
      if (owner) byVar.set(owner[1], entry);
      const id = nameToId[m[1]];
      if (id && !out[id]) out[id] = entry; // summons have no id; later duplicates are variants
    });

    // Some numbers are not ability constants: each creature class writes them inline after
    // `super({...t,...<metadataVar>})`, e.g. `rangeComponent=this.addComponent(new h.e({range:4,rangedCreature:!0,...}))`
    // and `new g.e({cooldownMilliseconds:..,initialCooldownTicks:(0,o.HX)(5e3)})`. Stored beside `c`, not in it:
    // there is no constant object to override live. A class with several different literals (a ranged/melee
    // switch, a computed value) is left out.
    //   r: attack range   rc: true = ranged creature   ic: first ability cast delay in ms
    // The metadata is spread into `super({...})`: `constructor(t){super({...t,...X})` (X a module variable), or since the
    // King of the Hill update `constructor(e,s=X){super({...e,...s},e.world)` (X is the default of the second parameter).
    const classes = [...src.matchAll(/class ([\w$]+) extends [\w$.]+\{constructor\(([^)]{0,80})\)\{super\(\{([^}]{0,80})\}/g)]
      .map((m) => {
        const params = m[2].split(',').map((p) => p.trim());
        const first = params[0]?.split('=')[0].trim();
        const defaults = new Map(params.map((p) => p.split('=')).filter((p) => p.length === 2).map(([k, v]) => [k.trim(), v.trim()]));
        const spread = [...m[3].matchAll(/\.\.\.([\w$]+)/g)].map((x) => x[1]).find((v) => v !== first && v !== 't');
        const fallback = spread && defaults.get(spread);
        return { name: m[1], index: m.index, metaVar: fallback && /^[\w$]+$/.test(fallback) ? fallback : spread };
      });
    const single = (body, re, read) => {
      const found = new Set();
      for (const m of body.matchAll(re)) found.add(read(m));
      const [only] = found;
      return found.size === 1 && only != null ? only : undefined;
    };
    // Area masks are written once as `l6=(0,K.fO)("\nOOXOO\nXX+XX\n...")` ('+' = origin tile, 'X' = hit) and
    // used in a class as `l6(t.position)` (around the target) or `l6(this.position)` (around the caster).
    const maskDefs = new Map();
    for (const m of src.matchAll(/(?:^|[,;{ ])([A-Za-z_$][\w$]*)=\(0,[\w$]+\.[\w$]+\)\("((?:\\n[OX+]+)+\\n)"\)/g)) {
      maskDefs.set(m[1], m[2].split('\\n').filter(Boolean));
    }
    // Some classes keep several masks in one object (`tx={inner:(0,K.fO)("..."),outer:(0,K.fO)("...")}`, used as
    // `tx.inner(this.position)`): indexed as `tx.inner`, `tx.outer`.
    const maskLiteral = String.raw`\(0,[\w$]+\.[\w$]+\)\("(?:\\n[OX+]+)+\\n"\)`;
    for (const obj of src.matchAll(new RegExp(String.raw`(?:^|[,;{ ])([A-Za-z_$][\w$]*)=\{((?:[A-Za-z_$][\w$]*:${maskLiteral},?)+)\}`, 'g'))) {
      for (const prop of obj[2].matchAll(/([A-Za-z_$][\w$]*):\(0,[\w$]+\.[\w$]+\)\("((?:\\n[OX+]+)+\\n)"\)/g)) {
        maskDefs.set(`${obj[1]}.${prop[1]}`, prop[2].split('\\n').filter(Boolean));
      }
    }
    /**
     * Ability scene hints from a creature class: `sc = { m: [{ a: 'target'|'self', rows }], mi: [missile names], fx: [{ n, w: 'self'|'target' }] }`.
     * `fx` are the effects the class publishes on an fxEmitter (`effect:"largeFireExplosion"`); the numeric sprite id
     * comes from the game's effect table (tools/check-ability-scenes.mjs). Undefined when the class has none of them.
     */
    const sceneFields = (body) => {
      const masks = [];
      for (const [name, rows] of maskDefs) {
        const esc = name.replace(/[$.]/g, '\\$&');
        const use = new RegExp(String.raw`(?<![\w$.])${esc}\(([\w$.]*)\)`).exec(body);
        if (!use || masks.some((x) => x.rows.join() === rows.join())) continue;
        masks.push({ a: use[1].startsWith('this.') ? 'self' : 'target', rows });
      }
      // `scanCoordinates(<name>(...))` calls whose mask this parser could not resolve (a new way the game defines
      // masks): reported by the tool so a wrong or missing area never goes unnoticed. 1-char names are callback params.
      const unresolved = [...new Set([...body.matchAll(/scanCoordinates\(([\w$.]{2,})\(/g)].map((x) => x[1]))]
        .filter((name) => !maskDefs.has(name));
      const mi = [...new Set([...body.matchAll(/missile:"(\w+)"/g)].map((x) => x[1]))];
      // Each effect plays on the caster ('self': `this.fxEmitter.publish`) or elsewhere ('target': another actor's
      // emitter, or the world's, on tiles). Looked up from the `<owner>.fxEmitter` right before the effect name.
      const fx = [];
      for (const x of body.matchAll(/effect:"(\w+)"/g)) {
        const before = body.slice(Math.max(0, x.index - 120), x.index);
        const at = before.lastIndexOf('fxEmitter');
        const owner = at >= 0 ? /([\w$.]+)\.fxEmitter$/.exec(before.slice(0, at + 'fxEmitter'.length))?.[1] : undefined;
        const w = owner === 'this' ? 'self' : 'target';
        if (!fx.some((e) => e.n === x[1] && e.w === w)) fx.push({ n: x[1], w });
      }
      return masks.length || mi.length || fx.length || unresolved.length
        ? { m: masks, mi, fx, ...(unresolved.length ? { u: unresolved } : {}) } : undefined;
    };
    // The regular attack of a class body: { aa: false } when it has no auto-attack component (a healer / support), else { am } with the missile its attack fires
    // (`missile:"arrow"` inside `this.autoAttack=this.addComponent(new r.A({... attack: ...}))`); no `am` for a melee attack or one that goes through a shared helper.
    const attackFields = (own) => {
      const attackAt = own.indexOf('this.autoAttack=this.addComponent(');
      if (attackAt < 0) return { aa: false };
      const attackBody = own.slice(attackAt, attackAt + 1200);
      const stop = attackBody.search(/this\.targetSelection=|this\.onTick=|this\.targetComponent=/);
      const missile = /missile:"(\w+)"/.exec(stop > 0 ? attackBody.slice(0, stop) : attackBody);
      return missile ? { am: missile[1] } : {};
    };
    // The cooldown bar a class shows above the creature (`this.renderCooldownBars.add(this.<cooldown>)`, the cooldown made by `new <alias>.e({... color:"cooldown" ...})`): { cb: its colour, cv: 1 when it only
    // shows while the cooldown runs (`visibleOnlyWhileInProgress`) }. A bar that drains (`invertBar`: a duration, not a cooldown) is left out.
    const barFields = (own) => {
      for (const m of own.matchAll(/renderCooldownBars\.add\(this\.([\w$]+)\)/g)) {
        // The cooldown class's minified alias (`g`, `w`, ...) changes with every game build, so match any.
        const at = own.search(new RegExp('this\\.' + m[1].replace(/\$/g, '\\$') + '=new [\\w$]+\\.e\\(\\{'));
        if (at < 0) continue;
        const opts = own.slice(at, own.indexOf('})', at));
        if (/invertBar:!0/.test(opts)) continue;
        const color = /color:"(\w+)"/.exec(opts)?.[1];
        if (color) return { cb: color, ...(/visibleOnlyWhileInProgress:!0/.test(opts) ? { cv: 1 } : {}) };
      }
      return {};
    };
    const classFields = (cls, k, constants, withScene = false) => {
      const end = Math.min(k + 1 < classes.length ? classes[k + 1].index : src.length, cls.index + 20000);
      const body = src.slice(cls.index, end);
      const fields = {};
      if (withScene) {
        const sc = sceneFields(body);
        if (sc) fields.sc = sc;
      }
      // Read from this class only: `body` can run on into the classes after it (it ends at the next class matching the pattern above, or 20000 characters on).
      const nextDecl = /\}class [\w$]+ extends /g;
      nextDecl.lastIndex = cls.index + 10;
      Object.assign(fields, attackFields(src.slice(cls.index, Math.min(end, nextDecl.exec(src)?.index ?? end))));
      const range = single(body, /rangeComponent=this\.addComponent\(new [\w$.]+\(\{range:(\d+),rangedCreature:!([01])/g, (m) => `${m[1]}:${m[2]}`);
      if (range) {
        const [r, flag] = range.split(':');
        fields.r = Number(r);
        fields.rc = flag === '0';
      }
      // Creatures that already list INITIAL_*COOLDOWN* among their constants keep that single source.
      if (!Object.keys(constants || {}).some((key) => /INITIAL.*COOLDOWN|COOLDOWN.*INITIAL/.test(key))) {
        const ic = single(body, /initialCooldownTicks:(?:\(0,[\w$]+\.HX0?\)\(([\d.e+-]+)\)|(\d+))[,}]/g,
          (m) => (m[1] ? Number(m[1]) : Number(m[2]) * MS_PER_TICK));
        if (ic > 0) fields.ic = ic;
      }
      return fields;
    };
    classes.forEach((cls, k) => {
      const entry = cls.metaVar && byVar.get(cls.metaVar);
      if (entry) Object.assign(entry, classFields(cls, k, entry.c, true));
    });
    // Ability scene, second pass: found from the class that spreads the creature's metadata into
    // `super({...t,...<metaVar>})`. Unlike `classes` above this also finds classes with fields or methods before
    // their constructor, and ends the body at the next class declaration. It replaces the scene read by the first pass.
    const classStartBefore = (index) => {
      for (let p = src.lastIndexOf('class ', index); p >= 0; p = src.lastIndexOf('class ', p - 1)) {
        if (/^class [\w$]+ extends /.test(src.slice(p, p + 80))) return p;
      }
      return -1;
    };
    byVar.forEach((entry, metaVar) => {
      const esc = metaVar.replace(/\$/g, '\\$');
      // Or a class shared by several creatures that takes its metadata as a default parameter, `constructor(t,e=<metaVar>)`
      // (Dwarf Geomancer / Merrymancer).
      const sup = new RegExp(String.raw`super\(\{[^}]{0,80}\.\.\.${esc}[,}]`).exec(src)
        || new RegExp(String.raw`constructor\([\w$]+,[\w$]+=${esc}[,)]`).exec(src);
      if (!sup) return;
      const start = classStartBefore(sup.index);
      if (start < 0) return;
      const next = src.slice(sup.index).search(/class [\w$]+ extends [\w$.]+\{/);
      const end = Math.min(next > 0 ? sup.index + next : src.length, start + 20000);
      const body = src.slice(start, end);
      const sc = sceneFields(body);
      delete entry.aa; delete entry.am; delete entry.cb; delete entry.cv;
      Object.assign(entry, attackFields(body), barFields(body));
      // Mechanics the Cyclopedia has a scene template for (see ABILITY_SCENE_TEMPLATES in database/creature-database.js),
      // found by code shape: `push` = the auto attack displaces its target (displaceTarget), `arena` = it raises an arena of spikes (Behemoth), `perimeter` = it drops stones along the board rim (Dwarf Geomancer), `barrel` = it drops a barrel that explodes later (Dwarf), `walls` = it roots enemies with runes on their neighbour tiles (Elf), `sleep` = it sleeps and heals,
      // then wakes and attacks (sleepPassiveTicker).
      const t = [];
      // Only the auto attack counts: the Wyvern's screech also displaces, but over an area (its own extracted scene).
      if (/autoAttack=this\.addComponent\(new [\w$.]+\(\{[^]{0,500}?displaceTarget/.test(body)) t.push('push');
      if (/sleepPassiveTicker/.test(body)) t.push('sleep');
      // Named game assets the class (and the helper classes it builds with `new X(`) refers to, as `o.pE.floorSpike`:
      // effect sheets, item sprites. Only names; a tool resolves them against the game's effect / sprite tables, so
      // each creature's real assets are found, not guessed. `refs` is information (nothing draws from it by itself).
      const refNames = new Set();
      const scanRefs = (text) => {
        for (const m of text.matchAll(/(?<![\w$.])[\w$]{1,2}\.([\w$]{1,3})\.([A-Za-z][\w$]{2,})\b/g)) refNames.add(m[2]);
      };
      scanRefs(body);
      for (const helper of new Set([...body.matchAll(/new ([\w$]{1,3})\(/g)].map((x) => x[1]))) {
        const at = src.indexOf(`class ${helper} extends `);
        if (at >= 0) scanRefs(src.slice(at, at + 3000));
      }
      if (refNames.size) entry.refs = [...refNames].slice(0, 80);
      if (/tryCreateArena|innerArenaTiles/.test(body)) t.push('arena');
      if (/castWalls/.test(body)) t.push('walls');
      if (/trySetBarrel/.test(body)) t.push('barrel');
      if (/getConvexHull/.test(body)) t.push('perimeter');
      if (sc || t.length) entry.sc = { ...(sc || { m: [], mi: [], fx: [] }), ...(t.length ? { t } : {}) };
    });

    // Summons (no id in the name table: Werefox Statue, Larva, Troll-Trained Salamander ...) belong to the
    // creature that spawns them. Linked by code: the owner's class contains `new <summonClass>(`; else by
    // tooltip: it prints the summon's name (any case, plural ok), or reads `<summonMetaVar>.baseStats`; last, by position. Summons with neither link come
    // back in `unlinkedSummons` so a tool can warn instead of silently dropping them.
    const unlinkedSummons = [];
    const summonStats = (from, to) => {
      const bs = /baseStats:\{([^}]*)\}/.exec(src.slice(from, Math.min(to, from + 1200)))?.[1];
      if (!bs) return null;
      const st = {};
      for (const key of ['hp', 'ad', 'ap', 'armor', 'magicResist', 'speed']) {
        const v = new RegExp(String.raw`(?:^|,)${key}:(-?[\d.e+-]+)(?=,|$)`).exec(bs)?.[1];
        if (v != null) st[key] = Number(v);
      }
      return Object.keys(st).length ? st : null;
    };
    const ownerClassAt = (index) => {
      for (let i = classes.length - 1; i >= 0; i--) {
        if (classes[i].index >= index) continue;
        const e = classes[i].metaVar && byVar.get(classes[i].metaVar);
        return e && nameToId[e.n] ? i : -1;
      }
      return -1;
    };
    metas.forEach((m, k) => {
      if (nameToId[m[1]]) return;
      const owner = /(?:^|[,;{ ])([A-Za-z_$][\w$]*)=\{$/.exec(src.slice(Math.max(0, m.index - 24), m.index))?.[1];
      if (!owner || byVar.get(owner)?.n !== m[1]) return;
      const end = k + 1 < metas.length ? metas[k + 1].index : src.length;
      const st = summonStats(m.index, end);
      if (!st) return;
      const summon = { n: m[1], st };
      const ci = classes.findIndex((c) => c.metaVar === owner);
      let ownerEntry;
      if (ci >= 0) {
        Object.assign(summon, classFields(classes[ci], ci, null));
        const esc = classes[ci].name.replace(/\$/g, '\\$');
        for (const use of src.matchAll(new RegExp(String.raw`new ${esc}\(`, 'g'))) {
          const oi = ownerClassAt(use.index);
          if (oi >= 0) { ownerEntry = byVar.get(classes[oi].metaVar); break; }
        }
      }
      if (!ownerEntry) {
        // Tooltip text names its summons (Ancient Scarab's tooltip prints "Larva" and "Scarab"): if exactly one
        // creature's tooltip prints this summon's name as a string, that creature owns it.
        const nameRe = new RegExp(String.raw`\b${m[1].replace(/[^\w ]/g, '.')}s?\b`);
        // Longer creature names that contain this one ("Ancient Scarab" holds "Scarab") are blanked out first.
        const longer = Object.keys(nameToId).filter((n) => n !== m[1] && n.includes(m[1]));
        const prints = (text) => {
          for (const lit of text.matchAll(/"((?:[^"\\]|\\.)*)"/g)) {
            if (nameRe.test(longer.reduce((t, n) => t.split(n).join(''), lit[1]))) return true;
          }
          return false;
        };
        const holdersOf = () => metas.filter((o, j) => nameToId[o[1]]
          && prints(src.slice(o.index, Math.min(j + 1 < metas.length ? metas[j + 1].index : src.length, o.index + 14000))));
        const holders = holdersOf();
        if (holders.length === 1) {
          const ownerVar = /(?:^|[,;{ ])([A-Za-z_$][\w$]*)=\{$/.exec(src.slice(Math.max(0, holders[0].index - 24), holders[0].index))?.[1];
          ownerEntry = ownerVar && byVar.get(ownerVar);
        }
      }
      if (!ownerEntry) {
        const esc = owner.replace(/\$/g, '\\$');
        const reader = metas.find((o, j) => {
          const e = byVar.get(/(?:^|[,;{ ])([A-Za-z_$][\w$]*)=\{$/.exec(src.slice(Math.max(0, o.index - 24), o.index))?.[1] ?? '');
          return e && e.n !== m[1] && nameToId[e.n]
            && new RegExp(String.raw`(?<![\w$.])${esc}\.baseStats`).test(src.slice(o.index, Math.min(j + 1 < metas.length ? metas[j + 1].index : src.length, o.index + 14000)));
        });
        if (reader) ownerEntry = byVar.get(/(?:^|[,;{ ])([A-Za-z_$][\w$]*)=\{$/.exec(src.slice(Math.max(0, reader.index - 24), reader.index))[1]);
      }
      if (!ownerEntry) {
        // Last resort: the game defines a summon's metadata right after its owner's class (`class X..{}} let h8={name:"Statue"`)
        // when other modules spawn it, so the nearest creature class with no other metadata in between is the owner.
        const oi = ownerClassAt(m.index);
        const near = oi >= 0 && m.index - classes[oi].index < 20000
          && !metas.some((o) => o.index > classes[oi].index && o.index < m.index);
        if (near) ownerEntry = byVar.get(classes[oi].metaVar);
      }
      if (!ownerEntry) { unlinkedSummons.push(m[1]); return; }
      (ownerEntry.s ||= []).push(summon);
    });

    // Two metadata objects can share a name (the "Old Minotaur Archer" boss reuses "Minotaur Archer"
    // with other numbers), so the first one is not always the playable creature. The registry
    // `34:{constructor:rH,metadata:rX}` says which one the game actually builds for each id.
    for (const reg of src.matchAll(/[,{ ](\d+):\{constructor:[\w$]+,metadata:([\w$]+)\}/g)) {
      const entry = byVar.get(reg[2]);
      if (entry && nameToId[entry.n] === Number(reg[1])) out[reg[1]] = entry;
    }

    // Event variants are written as `X={...Base,queryTags:[...],skill:{...}}` (or with a few sprite fields before queryTags) (Clot = Slime, Reindeer =
    // Deer B, ...): they inherit Base's numbers and override whatever their own tooltip reads. The
    // variant's id comes from its own `name:"..."`, else from the first creature name its tooltip prints.
    // `...alias.XData` is the metadata of a creature another module exports (resolved by `opts.baseOf`).
    const spreads = [...src.matchAll(/(?:^|[,;{ ])([A-Za-z_$][\w$]*)=\{\.\.\.([A-Za-z_$][\w$]*)(?:\.([A-Za-z_$][\w$]*))?,(?:[A-Za-z]+:[\w$.]+,){0,4}queryTags:/g)];
    for (const sp of spreads) {
      const base = sp[3] ? opts.baseOf(sp[3]) : byVar.get(sp[2]);
      if (!base) continue;
      const objStart = src.indexOf('{', sp.index);
      const from = sp.index + sp[0].length - 'queryTags:'.length;
      const objEnd = objectEnd(src, objStart); // the variant's own object, not the code after it
      const head = src.slice(from, objEnd);
      const ownName = /^[^]{0,400}?\bname:"([^"]+)"/.exec(head)?.[1]
        ?? /className:"text-monster",children:"([^"]+?)(?:'s)?"/.exec(head)?.[1]; // "Gummy Raider's"
      const id = nameToId[ownName];
      if (!id || out[id]) continue;
      const own = readEntry(from, objEnd);
      // `skill:p`: the tooltip is a separate object defined before the variant (`p={...alias.GoblinData.skill,TooltipContent:...}`)
      let text = head;
      const skillVar = /\bskill:([A-Za-z_$][\w$]*)\b/.exec(head)?.[1];
      const skillDef = skillVar && [...src.slice(0, sp.index).matchAll(new RegExp(String.raw`(?<![\w$])${skillVar.replace(/\$/g, '\\$')}=\{`, 'g'))].pop();
      if (skillDef) {
        const open = src.indexOf('{', skillDef.index);
        const skillEnd = objectEnd(src, open);
        const skill = readEntry(open, skillEnd);
        own.c = { ...skill.c, ...own.c };
        own.loc = { ...skill.loc, ...own.loc };
        text += src.slice(open, skillEnd);
      }
      addImported(own, text);
      out[id] = { n: ownName, ad: own.ad ?? base.ad, c: { ...base.c, ...own.c }, loc: { ...base.loc, ...own.loc } };
      for (const key of ['r', 'rc', 'ic', 's', 'sc', 'v']) if (base[key] != null) out[id][key] = base[key];
    }
    return { entries: out, unlinkedSummons };
  }

  /** One chunk file as its webpack modules: `{ [moduleId]: source }`. A module runs from its `<id>:function(e,s,a){` header to the next one. */
  function splitModules(chunk) {
    const heads = [...chunk.matchAll(/[{,](\d{1,6}):function\(([\w$]+),([\w$]+)(?:,([\w$]+))?\)\{/g)];
    const out = {};
    heads.forEach((m, i) => { out[m[1]] = chunk.slice(m.index + 1, i + 1 < heads.length ? heads[i + 1].index + 1 : chunk.length); });
    return out;
  }

  /**
   * The game's creature registry: the module that holds `1:{constructor:iv.Rat,metadata:iv.RatData},2:{constructor:er.Minotaur,...}`
   * for every game id. `alias.Name` points into another module (`alias=i(<moduleId>)` in the registry module's header); a bare
   * name is a creature written inline in the registry module itself. -> { [gameId]: { moduleId, meta, ctor } }, `meta` = the
   * metadata export (or inline variable) name, `ctor` the class's. Empty when no module has a registry.
   */
  function parseCreatureRegistry(modules) {
    const row = /[{,](\d+):\{constructor:([\w$]+)(?:\.([\w$]+))?,metadata:([\w$]+)(?:\.([\w$]+))?\}/g;
    for (const [registryId, src] of Object.entries(modules)) {
      if (!/[{,]1:\{constructor:[\w$]+\.Rat,/.test(src)) continue;
      const aliases = new Map([...src.matchAll(/(?<![\w$])([A-Za-z_$][\w$]*)=[A-Za-z_$][\w$]*\((\d{3,6})\)/g)].map((m) => [m[1], m[2]]));
      const out = {};
      for (const m of src.matchAll(row)) {
        const moduleId = m[3] ? aliases.get(m[2]) : registryId;
        if (moduleId) out[m[1]] = { moduleId, meta: m[5] || m[4], ctor: m[3] || m[2] };
      }
      return out;
    }
    return {};
  }

  /**
   * A reader for the constants a module takes from other modules: `alias.ABILITY.KEY`, where `alias=i(<moduleId>)` is in the
   * module header and `ABILITY` is an export of that module naming its constants object. -> `(text) => { c, loc }` as in analyzeModule.
   */
  function makeImportedReader(src, modules) {
    const aliases = new Map();
    for (const m of src.slice(0, 3000).matchAll(/(?<![\w$])([A-Za-z_$][\w$]*)=[A-Za-z_$][\w$]*\((\d{3,6})\)/g)) {
      if (modules[m[2]]) aliases.set(m[1], m[2]);
    }
    const tables = new Map(); // module id -> its constant objects
    return (text) => {
      const constants = {};
      const loc = {};
      for (const r of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]{0,5})\.([A-Z][A-Z0-9_]+)\.([A-Z][A-Z0-9_]{2,})\b/g)) {
        const moduleId = aliases.get(r[1]);
        const mod = moduleId && modules[moduleId];
        const local = mod && new RegExp(String.raw`[{,]${r[2]}:function\(\)\{return ([\w$]+)\}`).exec(mod.slice(0, 4000))?.[1];
        if (!local) continue;
        if (!tables.has(moduleId)) tables.set(moduleId, indexConstantObjects(mod));
        const def = tables.get(moduleId).get(local)?.find((d) => r[3] in d.obj);
        const field = def?.obj[r[3]];
        const val = field && scalar(field.raw, mod, field.start);
        if (!val) continue;
        const isTicks = r[3].endsWith('_TICKS');
        const msName = r[3].replace(/_TICKS$/, '_MS');
        const name = isTicks && !(msName in def.obj) ? msName : r[3];
        constants[name] = isTicks && !val.ms ? val.v * MS_PER_TICK : val.v;
        loc[name] = { table: tableId(moduleId, def.open), rawKey: r[3], ms: val.ms, isTicks };
      }
      return { c: constants, loc };
    };
  }

  /**
   * Every creature of the game from its webpack modules (`{ [moduleId]: source }`), found through the game's registry.
   * Minified names repeat between modules, so each module is analysed alone, and a creature is taken only from the module
   * the registry names for its id (the "Old Minotaur Archer" boss shares a name but not a module). Returns
   * { entries, unlinkedSummons, moduleOf: id -> module source, registry: id -> { moduleId, meta, ctor } }.
   * Throws when the name table or the registry is missing, so a layout change never yields half a result.
   */
  function analyzeModules(modules) {
    const tableSrc = Object.values(modules).find((src) => src.includes(NAME_TABLE_START));
    if (!tableSrc) throw new Error('creature name -> id table not found');
    const nameToId = parseNameToId(tableSrc);
    const loaders = parseCreatureRegistry(modules);
    if (Object.keys(loaders).length < 100) throw new Error(`only ${Object.keys(loaders).length} creatures in the game's registry`);
    const byModule = new Map();
    for (const [id, loader] of Object.entries(loaders)) {
      if (!byModule.has(loader.moduleId)) byModule.set(loader.moduleId, []);
      byModule.get(loader.moduleId).push(id);
    }
    const entries = {};
    const moduleOf = {};
    const unlinked = new Map();
    const idByMeta = Object.fromEntries(Object.entries(loaders).map(([id, l]) => [l.meta, id]));
    const baseOf = (meta) => entries[idByMeta[meta]];
    // An event variant spreads a creature of another module, so it can only be read once that creature is: modules that
    // still lack an entry (the variants) are read again, up to three rounds. Creatures the snapshot never listed (the Gazers)
    // stay without one.
    for (let round = 0; round < 3; round++) {
      let grew = false;
      for (const [moduleId, ids] of byModule) {
        if (ids.every((id) => entries[id])) continue;
        const src = modules[moduleId];
        if (!src) throw new Error(`creature module ${moduleId} not found`);
        const result = analyzeModule(src, { moduleId, nameToId, baseOf, imported: makeImportedReader(src, modules) });
        unlinked.set(moduleId, result.unlinkedSummons);
        for (const id of ids) {
          moduleOf[id] = src;
          if (!entries[id] && result.entries[id]) { entries[id] = result.entries[id]; grew = true; }
        }
      }
      if (!grew) break;
    }
    const unlinkedSummons = [...unlinked.values()].flat();
    return { entries, unlinkedSummons, moduleOf, registry: loaders };
  }

  /** analyzeModules() for downloaded chunk files. */
  const analyzeChunks = (chunks) => analyzeModules(Object.assign({}, ...chunks.map(splitModules)));

  /** The CREATURE_COMBAT_DATA row of an analysed creature. Shared by the snapshot tool and the live Cyclopedia. */
  function combatRowFrom(entry) {
    const row = { n: entry.n, ad: entry.ad, c: entry.c };
    CLASS_FIELDS.forEach((key) => { if (entry[key] != null) row[key] = entry[key]; });
    if (row.s) {
      row.s = row.s.filter((summon) => !OWNERLESS_SUMMONS.has(summon.n));
      if (!row.s.length) delete row.s;
    }
    return row;
  }

  /**
   * The number the game's constant object holds for a snapshot-unit value (ms for times): `HX(ms)`
   * literals hold ticks, raw `*_TICKS` literals hold ticks, everything else holds the number itself.
   */
  function tableValue(loc, value) {
    if (loc.ms) return Math.round(0.016 * value);
    if (loc.isTicks) return value / MS_PER_TICK;
    return value;
  }

  const tableId = (moduleId, open) => `${moduleId}:${open}`;

  /**
   * One creature module with every constant object registering itself when the module runs:
   * `sV={...}` becomes `sV=self.__baCT("<tableId>",{...})` (same object, same identity).
   */
  function instrument(src, moduleId) {
    const edits = [];
    indexConstantObjects(src).forEach((defs) => defs.forEach(({ open, close }) => {
      edits.push({ at: open, text: `self.__baCT("${tableId(moduleId, open)}",` }, { at: close + 1, text: ')' });
    }));
    let next = src;
    edits.sort((a, b) => b.at - a.at).forEach((e) => { next = next.slice(0, e.at) + e.text + next.slice(e.at); });
    return next;
  }

  /** The game's id tables are plain object literals, e.g. `{bleed:1,drown:2,...}`; null when `src` has none. */
  function parseIdTable(src, firstPairs) {
    const m = new RegExp(String.raw`\{${firstPairs},[^}]*\}`).exec(src);
    return m ? JSON.parse(m[0].replace(/([{,])([A-Za-z_$][\w$]*):/g, '$1"$2":')) : null;
  }
  const parseEffectIds = (src) => parseIdTable(src, 'bleed:1,drown:2');
  const parseMissileIds = (src) => parseIdTable(src, 'spear:1,bolt:2');

  /**
   * One ability-scene row from an analyzed creature entry (`analyze` output) and the game's id tables:
   * `{ m, mi: [{ n, id }], fx: [{ n, id, b?, w? }] }` (no frame count `f`: the caller measures the sheet), or null
   * when the creature has no scene. `unknown` lists effect / missile names the tables lack. Shared by the offline
   * tool (tools/check-ability-scenes.mjs) and the live Cyclopedia, so both build the same scene from the same source.
   */
  function sceneRowFrom(entry, effectIds, missileIds) {
    const sc = entry && entry.sc;
    if (!sc) return null;
    // The class scans an area through a mask the parser could not resolve: a generic one-tile scene would be wrong.
    if (sc.u && sc.u.length && !sc.m.length && !(sc.t && sc.t.length)) return null; // a tagged template draws it anyway
    // No area mask in the class (single-target hits, buffs): a one-tile scene, around the target when the ability
    // throws a missile or plays an effect elsewhere, around the caster when every effect is on itself. g: 1 marks it.
    let masks = sc.m;
    if (!masks.length) {
      if (sc.mi.length || sc.fx.some((x) => x.w === 'target')) masks = [{ a: 'target', rows: ['+'], g: 1 }];
      else if (sc.fx.length) masks = [{ a: 'self', rows: ['+'], g: 1 }];
      else if (sc.t && sc.t.length) masks = [{ a: 'self', rows: ['+'], g: 1 }]; // a template draws the scene
      else return null;
    }
    const unknown = [];
    const fx = [];
    for (const { n, w } of sc.fx) {
      const id = effectIds[n];
      if (id == null) { unknown.push(n); continue; }
      // b: 1 = one big burst on the origin tile (the game's "large*" effects); otherwise it covers every hit tile.
      fx.push({ n, id, ...(/^large/i.test(n) ? { b: 1 } : {}), ...(w === 'self' ? { w: 'self' } : {}) });
    }
    const mi = [];
    for (const n of sc.mi) {
      const id = missileIds[n];
      if (id == null) unknown.push(`missile ${n}`);
      else mi.push({ n, id });
    }
    return { m: masks, mi, fx, ...(sc.t && sc.t.length ? { t: sc.t } : {}), unknown };
  }

  return { isCreatureBundle, isCreatureModule, analyzeModules, analyzeChunks, splitModules, combatRowFrom, OWNERLESS_SUMMONS, CLASS_FIELDS, instrument, tableValue, parseNameToId, parseEffectIds, parseMissileIds, sceneRowFrom };
});

// ---- Part 2: live data and overrides (browser MAIN world only; skipped when required from Node) ----
/**
 * Reading (Cyclopedia, Map Editor hints): `getLiveCombat()` and `getLiveScenes()` parse the running game's own modules, so
 * a balance patch or a new creature shows without a new snapshot. The sources come from webpack's module table when they are
 * first asked for. Both return null while the game has not loaded them or its layout changed; callers then use the snapshot.
 *
 * Changing (Map Editor -> creature -> Native combat constants): the constants are out of reach of any mod, so at
 * document_start, before the game's own scripts (Chrome manifest `world: "MAIN"`), this wraps the `webpackChunk_N_E` push
 * and instruments each creature module before webpack registers it. The rewrite changes no value, it only exposes the
 * objects. `applyLive(overrides)` then sets values on them and `restoreLive()` puts every original back. Nothing is
 * stored here: the Map Editor keeps the numbers on each placed creature and applies them only while its test battle runs.
 * Firefox gets this script injected too late for that (see content/injector.js); reading still works there.
 */
(function () {
  'use strict';
  const lib = globalThis.BestiaryCombatChunk;
  // Under Node the parser lives on module.exports, not a global: nothing to hook.
  if (!lib || globalThis.BestiaryCombatOverrides) return;

  const CHUNK_GLOBAL = 'webpackChunk_N_E';
  const MAX_READ_TRIES = 5;
  const READ_RETRY_MS = 5000;

  /** table id -> the game's constant object, filled when an instrumented module runs. */
  const tables = new Map();
  /** `${table}:${rawKey}` -> { object, rawKey, original } for every value currently overridden. */
  const changed = new Map();
  /** module id -> source before it was instrumented: table ids are offsets into it. Emptied once analysed. */
  const originalSources = new Map();
  let instrumentFailed = false;
  let webpackRequire = null;
  /** { entries, effectIds, missileIds } of the running game (see analyzeModules), once read. */
  let liveGame = null;
  let readTries = 0;
  let lastReadAt = 0;
  let liveScenes = null;
  let liveCombat = null;

  Object.defineProperty(self, '__baCT', {
    configurable: true,
    enumerable: false,
    value: (id, object) => { tables.set(id, object); return object; }
  });

  /** Instruments the creature module factories of `chunk[1]` in place. */
  function patchChunk(chunk) {
    const modules = chunk && chunk[1];
    if (!modules || typeof modules !== 'object') return;
    Object.keys(modules).forEach((id) => {
      // Webpack ignores a module it already has, so a second copy must not replace the source kept for the first
      if (typeof modules[id] !== 'function' || originalSources.has(id)) return;
      const src = String(modules[id]);
      if (!lib.isCreatureModule(src)) return;
      try {
        modules[id] = (0, eval)(`(${lib.instrument(src, id)})\n//# sourceURL=${location.origin}/bestiary-mod/Combat_Constants_${id}.js`);
        originalSources.set(id, src);
      } catch (error) {
        // The original factory stays in place: the game runs unmodified. One report is enough for a changed layout.
        if (!instrumentFailed) console.error('[CombatOverrides] Could not instrument creature module', id, error);
        instrumentFailed = true;
      }
    });
  }

  /**
   * Webpack's runtime replaces `chunkLoadingGlobal.push` with its own callback, which registers
   * modules before calling the old push, so patching in a plain push would be too late. Intercept
   * the assignment instead and wrap whatever push is installed so every chunk is seen first.
   */
  function installHook() {
    const array = self[CHUNK_GLOBAL] = [];
    const wrap = (push) => function (...chunks) {
      chunks.forEach(patchChunk);
      return push.apply(this, chunks);
    };
    let wrapped = wrap(array.push);
    Object.defineProperty(array, 'push', {
      configurable: true,
      enumerable: false,
      get: () => wrapped,
      set: (push) => { wrapped = wrap(push); }
    });
  }

  // Once the game's scripts have started, some creature modules may already have run: too late to instrument.
  const hooked = !self[CHUNK_GLOBAL];
  if (hooked) {
    try {
      installHook();
    } catch (error) {
      console.error('[CombatOverrides] Could not hook the webpack chunk loader', error);
    }
  }

  /** Webpack's module table `{ [moduleId]: factory }`, or null before its runtime has started. */
  function getFactories() {
    if (!webpackRequire && Array.isArray(self[CHUNK_GLOBAL])) {
      self[CHUNK_GLOBAL].push([[`ba-combat-${Date.now()}`], {}, (req) => { webpackRequire = req; }]);
    }
    return webpackRequire?.m ?? null;
  }

  /** Reads and analyses the running game once; a miss (modules not loaded yet) is retried a few times. */
  function readLiveGame() {
    if (liveGame || readTries >= MAX_READ_TRIES || Date.now() - lastReadAt < READ_RETRY_MS) return liveGame;
    const factories = getFactories();
    if (!factories) return null;
    readTries++;
    lastReadAt = Date.now();
    try {
      const modules = {};
      Object.keys(factories).forEach((id) => { modules[id] = originalSources.get(id) ?? String(factories[id]); });
      const sources = Object.values(modules);
      const { entries } = lib.analyzeModules(modules);
      const effects = sources.find((src) => src.includes('bleed:1,drown:2'));
      const missiles = sources.find((src) => src.includes('spear:1,bolt:2'));
      if (!effects || !missiles) throw new Error('effect or missile id table not found');
      liveGame = { entries, effectIds: lib.parseEffectIds(effects), missileIds: lib.parseMissileIds(missiles) };
      originalSources.clear();
    } catch (error) {
      if (readTries >= MAX_READ_TRIES) console.warn('[CombatOverrides] Live creature data unavailable, the saved copy is used:', error);
    }
    return liveGame;
  }

  /** `{ [gameId]: row }` in the shape of CREATURE_COMBAT_DATA, or null (see readLiveGame). */
  function getLiveCombat() {
    if (!liveCombat && readLiveGame()) {
      liveCombat = Object.fromEntries(Object.entries(liveGame.entries).map(([id, entry]) => [id, lib.combatRowFrom(entry)]));
    }
    return liveCombat;
  }

  /** Puts one overridden value back as a plain data property (drops the read counter). */
  function restoreSlot(entry) {
    Object.defineProperty(entry.object, entry.rawKey, {
      value: entry.original, writable: true, enumerable: true, configurable: true
    });
  }

  function restoreLive() {
    changed.forEach(restoreSlot);
    changed.clear();
  }

  /**
   * Live ability scenes, the same rows as the snapshot's ABILITY_SCENE_DATA but without effect frame counts:
   * `{ entries: { [gameId]: { n, c, r, rc, row: { m, mi, fx } | null } }, unknown: [...], effectIds }`, or null (see readLiveGame).
   */
  function getLiveScenes() {
    if (liveScenes || !readLiveGame()) return liveScenes;
    const entries = {};
    const unknown = new Set();
    Object.entries(liveGame.entries).forEach(([id, e]) => {
      const row = lib.sceneRowFrom(e, liveGame.effectIds, liveGame.missileIds);
      if (row) row.unknown.forEach((u) => unknown.add(`${e.n}: ${u}`));
      entries[id] = { n: e.n, c: e.c, r: e.r, rc: e.rc, row: row && { m: row.m, mi: row.mi, fx: row.fx, ...(row.t ? { t: row.t } : {}) } };
    });
    liveScenes = { entries, unknown: [...unknown], effectIds: liveGame.effectIds };
    return liveScenes;
  }

  /** A game sprite id from its enum entry (`spikesA:388`), scanning the loaded modules; cached, null if not found. */
  const spriteIds = new Map();
  function findSpriteId(name) {
    if (!/^\w+$/.test(name)) return null;
    if (spriteIds.has(name)) return spriteIds.get(name);
    const re = new RegExp(`[,{]${name}:(\\d+)[,}]`);
    for (const factory of Object.values(getFactories() ?? {})) {
      const m = re.exec(String(factory));
      if (m) { spriteIds.set(name, Number(m[1])); return Number(m[1]); }
    }
    return null; // not cached: the module may load later
  }

  globalThis.BestiaryCombatOverrides = {
    getLiveCombat,
    getLiveScenes,
    findSpriteId,
    /** Whether constants can be changed on this page: the hook was in place before the game's scripts. */
    canOverride: () => hooked && !instrumentFailed,
    /** True once instrumented creature modules ran (their constant tables registered). */
    isReady: () => tables.size > 0,
    /**
     * Sets constants on the game's objects. `overrides`: { [gameId]: { SNAPSHOT_KEY: number } } in
     * snapshot units (ms for times). The result matches `overrides` exactly: values no longer listed
     * are restored, unchanged ones are left alone (so read counts survive repeated calls).
     * Creatures that share one constant object share edits: the last one wins.
     * Each overridden property counts how often the game reads it (see getReport).
     * Returns { applied: number, missed: ['gameId.KEY', ...] }.
     */
    applyLive(overrides) {
      const desired = new Map();
      const missed = [];
      Object.entries(overrides || {}).forEach(([gameId, keys]) => {
        Object.entries(keys || {}).forEach(([key, value]) => {
          const loc = readLiveGame()?.entries[gameId]?.loc[key];
          const object = loc && tables.get(loc.table);
          const num = Number(value);
          if (!object || value === '' || value == null || !Number.isFinite(num)) {
            missed.push(`${gameId}.${key}`);
            return;
          }
          desired.set(`${loc.table}:${loc.rawKey}`, { gameId, key, object, loc, value: lib.tableValue(loc, num) });
        });
      });
      changed.forEach((entry, slot) => {
        if (!desired.has(slot)) { restoreSlot(entry); changed.delete(slot); }
      });
      desired.forEach((want, slot) => {
        const entry = changed.get(slot);
        if (entry) {
          entry.gameId = want.gameId;
          entry.key = want.key;
          entry.current = want.value;
          return;
        }
        const created = {
          object: want.object,
          rawKey: want.loc.rawKey,
          original: want.object[want.loc.rawKey],
          gameId: want.gameId,
          key: want.key,
          current: want.value,
          reads: 0
        };
        Object.defineProperty(want.object, want.loc.rawKey, {
          configurable: true,
          enumerable: true,
          get() { created.reads += 1; return created.current; },
          set(v) { created.current = v; }
        });
        changed.set(slot, created);
      });
      return { applied: desired.size, missed };
    },
    /** Every overridden constant: { gameId, key, original, value, reads }. reads = game reads since it was set. */
    getReport() {
      return [...changed.values()].map((e) => ({
        gameId: e.gameId, key: e.key, original: e.original, value: e.current, reads: e.reads
      }));
    },
    restoreLive
  };
})();
