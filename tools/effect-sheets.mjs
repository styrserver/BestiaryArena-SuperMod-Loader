/**
 * Effect sheet geometry and playback, read from the game stylesheet (the rules `.effect.id-N` / `.id-N .spritesheet` and the
 * `@keyframes effect-N` they name). Snapshotted into creature-database.js (EFFECT_SHEET_DATA) by
 * tools/check-ability-scenes.mjs, so the Cyclopedia scenes draw each effect the way the game does: a frame `w` x `h` px
 * (anchored bottom-right on the tile), `n` frames stacked in the sheet, played over `ms`:
 *   { from, to, steps }  `steps` equal steps from frame `from` to `to` (every frame once is from 0, to n, steps n)
 *   { keys: [[pct, frame], ...] }  frame jumps at `pct` % of `ms` (the game's step-end keyframes)
 * `sw` = sheet width when it is wider than one frame. The size rule is picked by the real sheet size (an id is also a
 * missile / item elsewhere in the CSS). The game serves the sheets as WebP (`/assets/EFFECT/{id}.webp`; they were PNG before the
 * King of the Hill update).
 */
import { fetchAsset, mapLimit } from './lib.mjs';

export const EFFECT_SHEET_BLOCK = /(\/\/ BEGIN EFFECT_SHEET_DATA\r?\n)[\s\S]*?(\/\/ END EFFECT_SHEET_DATA)/;

/** { w, h } of a PNG or WebP image, read from its header (no image decoder needed). */
export function imageSize(buf) {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf.length > 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const kind = buf.toString('ascii', 12, 16);
    if (kind === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    if (kind === 'VP8L') { const bits = buf.readUInt32LE(21); return { w: 1 + (bits & 0x3fff), h: 1 + ((bits >>> 14) & 0x3fff) }; }
    if (kind === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  }
  throw new Error('image is neither PNG nor WebP');
}

/** Meta for effect `id` from the stylesheet text `css`, given its sheet size `png = { w, h }`; null when not readable. */
export function parseEffectSheetFromCss(css, id, png) {
  // A rule only lists what differs from the game's defaults (`:where(.sprite.effect){--width:32px;--height:32px;--sWidth:32px;--sHeight:32px}`):
  // `.effect.id-1{--sHeight:192px}` is a 32x32 frame in a 32x192 sheet. Older builds wrote all four; both are read. An effect's own
  // `.effect.id-N` rules win over a bare `.id-N` (the same id is also a missile / item).
  const DEFAULT_SIZE = { width: 32, height: 32, sWidth: 32, sHeight: 32 };
  const rules = (selector) => [...css.matchAll(new RegExp(String.raw`${selector}\{([^}]*--(?:width|height|sWidth|sHeight):[^}]*)\}`, 'g'))];
  let size = null;
  for (const m of rules(String.raw`\.effect\.id-${id}`).length ? rules(String.raw`\.effect\.id-${id}`) : rules(String.raw`\.id-${id}`)) {
    const v = { ...DEFAULT_SIZE, ...Object.fromEntries([...m[1].matchAll(/--(\w+):([\d.]+)px/g)].map((x) => [x[1], Number(x[2])])) };
    if (v.sWidth === png.w && v.sHeight === png.h) size = v;
  }
  if (!size) return null;
  const base = { w: size.width, h: size.height, ...(size.sWidth !== size.width ? { sw: size.sWidth } : {}) };
  const n = Math.round(size.sHeight / size.height);
  // Animation: the last `animation:` of the `.id-N .spritesheet` rules that do not load a missile / item sheet.
  let anim = null;
  for (const m of css.matchAll(new RegExp(String.raw`(?:\.effect)?\.id-${id} \.spritesheet\{([^}]*)\}`, 'g'))) {
    if (/\/assets\/(MISSILE|ITEM)\//.test(m[1])) continue;
    const a = /animation:([^;}]*)/.exec(m[1]);
    if (a) anim = a[1].trim();
  }
  if (!anim) return { ...base, n };
  const am = /^([\w-]+)\s+([\d.]+)(ms|s)\s+(steps\((\d+)[^)]*\)|step-end|linear)/.exec(anim);
  if (!am) return null;
  const [, name, dur, unit, timing, stepsN] = am;
  const out = { ...base, n, ms: Math.round(Number(dur) * (unit === 's' ? 1000 : 1)) };
  // The frame position (in frames) a translateY value stands for.
  const frameOf = (val) => {
    const px = /calc\((-?[\d.]+)px/.exec(val);
    if (px) return Math.round(-Number(px[1]) / size.height);
    const pc = /(-?[\d.]+)%/.exec(val);
    if (pc) return (-Number(pc[1]) / 100) * (size.sHeight / size.height);
    return null;
  };
  const points = [];
  const kf = new RegExp(String.raw`@keyframes ${name}\{`).exec(css);
  if (kf) {
    let depth = 0;
    let i = kf.index + kf[0].length - 1;
    const start = i;
    for (; i < css.length; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}' && --depth === 0) break;
    }
    for (const m of css.slice(start + 1, i).matchAll(/(from|to|[\d.]+%)\{([^}]*)\}/g)) {
      const t = /transform:translateY\(([^;}]*)/.exec(m[2]);
      const f = t ? frameOf(t[1]) : null;
      const pct = m[1] === 'from' ? 0 : m[1] === 'to' ? 100 : Number(m[1].replace('%', ''));
      if (f != null) points.push([pct, f]);
    }
  }
  if (timing === 'step-end') {
    const keys = points.filter(([pct]) => pct < 99.5);
    if (!keys.length) return null;
    out.keys = keys;
    return out;
  }
  if (timing.startsWith('steps')) {
    // No own transform keyframes (the shared `disappearing-homogeneous-transition`): every frame once.
    if (!points.length || name === 'disappearing-homogeneous-transition') return { ...out, from: 0, to: n, steps: Number(stepsN) };
    return { ...out, from: points[0][1], to: points[points.length - 1][1], steps: Number(stepsN) };
  }
  return null;
}

/** { data: { id: meta }, unreadable: [id] } for the effect ids that are sprite sheets. */
export async function fetchEffectSheets(ids, css) {
  const data = {};
  const unreadable = [];
  const sorted = [...ids].sort((a, b) => a - b);
  const sheets = await mapLimit(sorted, 8, (id) => fetchAsset(`/assets/EFFECT/${id}.webp`));
  for (const [i, id] of sorted.entries()) {
    const buf = sheets[i];
    if (!buf) continue; // not a sprite sheet (e.g. 99005): reported with the other missing sheets
    const meta = parseEffectSheetFromCss(css, id, imageSize(buf));
    if (meta) data[id] = meta; else unreadable.push(id);
  }
  return { data, unreadable };
}

export function serializeEffectSheets(data) {
  const rows = Object.keys(data).map(Number).sort((a, b) => a - b).map((id) => `  ${id}: ${JSON.stringify(data[id])}`);
  return `const EFFECT_SHEET_DATA = {\n${rows.join(',\n')}\n};`;
}

/** The snapshot currently in creature-database.js (null when the block is missing). */
export function readEffectSheetSnapshot(dbText) {
  const m = EFFECT_SHEET_BLOCK.exec(dbText);
  if (!m) return null;
  const body = m[0].replace(/^\/\/ BEGIN[^\n]*\r?\n/, '').replace(/\r?\n?\/\/ END[^\n]*$/, '')
    .replace(/^\s*const EFFECT_SHEET_DATA = /, '').replace(/;\s*$/, '').replace(/^(\s*)(\d+):/gm, '$1"$2":');
  return JSON.parse(body);
}
