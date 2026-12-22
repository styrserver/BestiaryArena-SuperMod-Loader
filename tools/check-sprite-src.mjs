#!/usr/bin/env node
/**
 * Offline test of window.BASpriteSrc (content/client.js). The game gives item / effect / missile sprite images a
 * real src (/assets/ITEM/{id}.webp) and its stylesheet no longer maps them, so mod markup that copies the game's
 * <div class="sprite item id-N"><img class="spritesheet"> without a src draws broken icons. BASpriteSrc fills the src
 * in. This runs the real helper (the block between "BEGIN BASpriteSrc" and "END BASpriteSrc") against a small fake
 * DOM and checks what it does and, as important, what it leaves alone:
 *
 *   FAIL  a sprite image that gets no / the wrong src, or an image it must not touch (outfits, images with a src)
 *
 * Usage:
 *   node tools/check-sprite-src.mjs
 *
 * Exit code: 0 all pass, 1 a case failed, 2 the helper could not be loaded.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { ROOT } from './lib.mjs';

class FakeEl {
  constructor(tag, classes = [], attrs = {}) {
    this.nodeType = 1;
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parentElement = null;
    this.attrs = new Map(Object.entries(attrs));
    this.classes = new Set(classes);
    const self = this;
    this.classList = { contains: (name) => self.classes.has(name), [Symbol.iterator]: () => self.classes[Symbol.iterator]() };
  }
  append(child) { child.parentElement = this; this.children.push(child); return child; }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  hasAttribute(name) { return this.attrs.has(name); }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  removeAttribute(name) { this.attrs.delete(name); }
  closest(selector) { // only ".class"
    for (let el = this; el; el = el.parentElement) if (el.classes.has(selector.slice(1))) return el;
    return null;
  }
  querySelectorAll() { // only "img.spritesheet"
    const found = [];
    const walk = (el) => el.children.forEach((child) => { if (child.tagName === 'IMG' && child.classes.has('spritesheet')) found.push(child); walk(child); });
    walk(this);
    return found;
  }
}

class FakeObserver {
  static instances = [];
  constructor(callback) { this.callback = callback; this.target = null; this.connected = false; FakeObserver.instances.push(this); }
  observe(target, options) { this.target = target; this.options = options; this.connected = true; }
  disconnect() { this.connected = false; }
  fire(...nodes) { if (this.connected) this.callback([{ addedNodes: nodes }]); }
}

/** <div class="sprite {kind} id-{id}"><div class="viewport"><img class="spritesheet"></div></div>; returns { sprite, img }. */
function sprite(kind, id, { imgClasses = ['spritesheet'], src, extra = [] } = {}) {
  const box = new FakeEl('div', ['sprite', kind, ...(id == null ? [] : [`id-${id}`]), ...extra]);
  const img = new FakeEl('img', imgClasses, src == null ? {} : { src });
  box.append(new FakeEl('div', ['viewport'])).append(img);
  return { sprite: box, img };
}

const source = readFileSync(join(ROOT, 'content/client.js'), 'utf8');
const block = /\/\/ BEGIN BASpriteSrc\r?\n([\s\S]*?)\/\/ END BASpriteSrc/.exec(source)?.[1];
if (!block) { console.error('FAILED: the BEGIN/END BASpriteSrc block was not found in content/client.js'); process.exit(2); }

function load() {
  FakeObserver.instances.length = 0;
  const root = new FakeEl('html');
  const win = {};
  runInNewContext(block, { window: win, document: { documentElement: root }, MutationObserver: FakeObserver });
  return { api: win.BASpriteSrc, root, win };
}

let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? `  (${extra})` : ''}`); };
let api;
try { ({ api } = load()); if (!api?.fix) throw new Error('no API'); } catch (error) { console.error(`FAILED: ${error.message}`); process.exit(2); }

// What it fills in
for (const [kind, folder] of [['item', 'ITEM'], ['effect', 'EFFECT'], ['missile', 'MISSILE']]) {
  const { img } = sprite(kind, 409);
  check(`${kind} sprite gets /assets/${folder}/409.webp`, api.fix(img) && img.getAttribute('src') === `/assets/${folder}/409.webp`, String(img.getAttribute('src')));
}
{
  const { img } = sprite('item', 3253, { extra: ['relative', 'pointer-events-none'] });
  api.fix(img);
  check('other classes on the sprite do not matter', img.getAttribute('src') === '/assets/ITEM/3253.webp');
}
{
  const { img } = sprite('item', 21383);
  check('urlFor returns the url without changing the image', api.urlFor(img) === '/assets/ITEM/21383.webp' && !img.hasAttribute('src'));
}

// The game gives ids above its limits no src: its CSS draws those custom sprites
for (const [kind, max] of [['item', 999969], ['effect', 999], ['missile', 999]]) {
  const last = sprite(kind, max).img;
  const custom = sprite(kind, max + 1).img;
  check(`${kind} ${max} gets a src, ${max + 1} does not`, api.fix(last) && !api.fix(custom) && !custom.hasAttribute('src'));
}
{
  const { sprite: box, img } = sprite('effect', 5);
  api.fix(img);
  box.classes.delete('id-5');
  box.classes.add('id-99000');
  check('a filled-in image that becomes a custom sprite loses its src', api.fix(img) && !img.hasAttribute('src') && !img.hasAttribute('data-ba-src'));
}

// What it must leave alone
{
  const { img } = sprite('outfit', 39, { imgClasses: ['actor', 'spritesheet'] });
  check('outfit image (actor) is not touched', !api.fix(img) && !img.hasAttribute('src'));
}
{
  const { img } = sprite('item', 39, { imgClasses: ['actor', 'spritesheet'] });
  check('an actor image is never touched, even inside an item sprite', !api.fix(img) && !img.hasAttribute('src'));
}
{
  const { img } = sprite('outfit', 39);
  check('outfit sprite is not touched even without the actor class', !api.fix(img) && !img.hasAttribute('src'));
}
{
  const { img } = sprite('item', 409, { src: '/assets/ITEM/351.webp' });
  check('an image that already has a src (the game\'s or a mod\'s) keeps it', !api.fix(img) && img.getAttribute('src') === '/assets/ITEM/351.webp' && !img.hasAttribute('data-ba-src'));
}
{
  const { img } = sprite('item', 409, { imgClasses: ['icon'] });
  check('an image without the spritesheet class is not touched', !api.fix(img) && !img.hasAttribute('src'));
}
{
  const { img } = sprite('item', null);
  check('a sprite without an id-N class is not touched', !api.fix(img) && !img.hasAttribute('src'));
}
{
  const { img } = sprite('npc', 409);
  check('a sprite that is not item / effect / missile is not touched', !api.fix(img) && !img.hasAttribute('src'));
}
{
  const loose = new FakeEl('img', ['spritesheet']);
  check('an image outside any .sprite is not touched', !api.fix(loose) && !loose.hasAttribute('src'));
}
{
  const div = new FakeEl('div', ['sprite', 'item', 'id-5']);
  check('a non-image element is not touched', !api.fix(div) && !div.hasAttribute('src'));
  check('fix(null) is safe', api.fix(null) === false && api.scan(null) === 0);
}

// Re-scans
{
  const { sprite: box, img } = sprite('item', 409);
  api.fix(img);
  check('a second pass changes nothing', api.fix(img) === false && api.scan(box) === 0);
  box.classes.delete('id-409');
  box.classes.add('id-410');
  check('an image this helper filled in follows a changed id', api.scan(box) === 1 && img.getAttribute('src') === '/assets/ITEM/410.webp');
}
{
  const { sprite: box, img } = sprite('item', 409);
  img.setAttribute('src', '/assets/ITEM/1.webp'); // a mod sets its own src after the helper marked nothing
  box.classes.delete('id-409');
  box.classes.add('id-410');
  check('a src the helper did not write is never replaced', api.scan(box) === 0 && img.getAttribute('src') === '/assets/ITEM/1.webp');
}

// scan() over a subtree
{
  const root = new FakeEl('div');
  const a = sprite('item', 1), b = sprite('effect', 2), c = sprite('outfit', 3, { imgClasses: ['actor', 'spritesheet'] }), d = sprite('item', 4, { src: '/x.webp' });
  [a, b, c, d].forEach((s) => root.append(s.sprite));
  check('scan fixes every image under a subtree and reports the count', api.scan(root) === 2 && a.img.getAttribute('src') === '/assets/ITEM/1.webp' && b.img.getAttribute('src') === '/assets/EFFECT/2.webp');
  check('scan skips outfits and images with a src in the same subtree', !c.img.hasAttribute('src') && d.img.getAttribute('src') === '/x.webp');
  check('scan on an image fixes just that image', api.scan(sprite('item', 7).img) === 1);
  check('scan ignores a non-element node', api.scan({ nodeType: 3 }) === 0);
}

// The observer
{
  const { api: loaded, root, win } = load();
  const observer = FakeObserver.instances[0];
  check('start() observes the document once, for added nodes in the whole tree', FakeObserver.instances.length === 1 && observer.connected && observer.target === root && observer.options.childList && observer.options.subtree);
  loaded.start();
  check('start() twice does not create a second observer', FakeObserver.instances.length === 1);
  const added = sprite('item', 409);
  observer.fire(added.sprite);
  check('a sprite added to the page gets its src', added.img.getAttribute('src') === '/assets/ITEM/409.webp');
  const direct = sprite('effect', 16);
  observer.fire(direct.img);
  check('an image added on its own gets its src', direct.img.getAttribute('src') === '/assets/EFFECT/16.webp');
  const text = { nodeType: 3 };
  observer.fire(text);
  check('a text node added to the page is ignored', true);
  loaded.stop();
  const late = sprite('item', 1);
  observer.fire(late.sprite);
  check('stop() disconnects: nothing is fixed afterwards', !observer.connected && !late.img.hasAttribute('src'));
  loaded.start();
  check('start() after stop() observes again', FakeObserver.instances.length === 2 && FakeObserver.instances[1].connected);
  check('the install is idempotent: a second run of the block keeps the first helper', (() => {
    const again = runInNewContext(block + '\nwindow.BASpriteSrc', { window: win, document: { documentElement: root }, MutationObserver: FakeObserver });
    return again === loaded;
  })());
}
{
  // Images already on the page when the helper starts
  FakeObserver.instances.length = 0;
  const root = new FakeEl('html');
  const early = sprite('item', 351);
  root.append(early.sprite);
  runInNewContext(block, { window: {}, document: { documentElement: root }, MutationObserver: FakeObserver });
  check('images already on the page when it starts are fixed too', early.img.getAttribute('src') === '/assets/ITEM/351.webp');
}
{
  // No MutationObserver (very old page) must not throw
  const win = {};
  let threw = false;
  try { runInNewContext(block, { window: win, document: { documentElement: new FakeEl('html') } }); } catch (_) { threw = true; }
  check('without MutationObserver it still installs and does not throw', !threw && typeof win.BASpriteSrc?.fix === 'function');
}

// Wiring
check('content/client.js declares BASpriteSrc once', (source.match(/window\.BASpriteSrc = /g) || []).length === 1);

console.log(failed ? `\nFAILED: ${failed} case(s) did not pass.` : '\nOK: BASpriteSrc fills in item / effect / missile sprite images and leaves everything else alone.');
process.exit(failed ? 1 : 0);
