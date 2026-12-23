#!/usr/bin/env node
/**
 * Hunt Analyzer reads drops from the game's reward screen (serverResults.rewardScreen). A game update that adds a
 * drop type (codex cards were one) is invisible to it until someone notices. Two parts:
 *
 *   FIELDS  live: every field the game's reward dialog destructures must be in KNOWN_REWARD_KEYS (Hunt_Analyzer.js),
 *           whether the analyzer reads it or deliberately ignores it
 *   CARDS   live: every <category>CardDrop the game registers needs a name table and an icon for its category
 *           (REWARD_CARD_TABLES / REWARD_CARD_ICONS); without one the card still counts, just as "<category> card #id"
 *
 * Presence only: it sees what the dialog renders. A field the server sends but the dialog ignores is caught at run
 * time instead (Hunt Analyzer reports it once to the popup Error Log as "Unknown rewardScreen field").
 *
 * Usage:
 *   node tools/check-reward-screen.mjs
 *
 * Exit code: 0 OK, 1 the game drifted, 2 network or parse failure.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, loadChunks } from './lib.mjs';

const source = readFileSync(join(ROOT, 'mods/Super_Mods/Hunt_Analyzer.js'), 'utf8');
const literal = (re, what) => {
  const body = re.exec(source)?.[1];
  if (body === undefined) { console.error(`FAILED: ${what} not found in Hunt_Analyzer.js`); process.exit(2); }
  return body;
};
const known = new Set(literal(/const KNOWN_REWARD_KEYS = new Set\(\[([\s\S]*?)\]\);/, 'KNOWN_REWARD_KEYS').match(/'(\w+)'/g).map((s) => s.slice(1, -1)));
const tableCategories = new Set([...literal(/const REWARD_CARD_TABLES = \{([\s\S]*?)\n\};/, 'REWARD_CARD_TABLES').matchAll(/^\s*(\w+):/gm)].map((m) => m[1]));
const iconCategories = new Set([...literal(/const REWARD_CARD_ICONS = \{([^}]*)\}/, 'REWARD_CARD_ICONS').matchAll(/(\w+):/g)].map((m) => m[1]));

// Fields of the dialog's props that the game builds itself, never sent by the server
const CLIENT_ONLY = new Set(['cardDrops', 'onClose', 'onNextRoomAction']);

try {
  const code = (await loadChunks()).join('\n');

  // let{victory:t,roomId:a,isTickHighscore:l=!1,...,onClose:C,...}=e
  const head = /let\{victory:[\w$]+,((?:[\w$]+:[\w$]+(?:=[^,{}]+)?,?)+)\}=e/.exec(code);
  if (!head) throw new Error('the reward dialog\'s destructured field list (starting with "victory") was not found');
  const fields = ['victory', ...head[1].split(',').map((part) => part.split(':')[0])].filter((key) => !CLIENT_ONLY.has(key));

  // ti={mountCardDrop:e=>({category:"mount",mountId:e}),backpackCardDrop:e=>({category:"backpack",spriteId:e})}
  const cards = [...code.matchAll(/(\w+)CardDrop:[\w$]+=>\(\{category:"(\w+)"/g)].map((m) => ({ key: `${m[1]}CardDrop`, category: m[2] }));
  if (!cards.length) throw new Error('the game\'s <category>CardDrop registry was not found');

  const drift = [];
  const cardKeys = new Set(cards.map((card) => card.key));
  for (const key of fields) {
    if (!known.has(key) && !cardKeys.has(key)) drift.push(`FIELDS   the game's reward dialog reads "${key}"; add it to KNOWN_REWARD_KEYS in Hunt_Analyzer.js (after deciding whether it is a drop to count)`);
  }
  // Sent by the server or read as a fallback, but never destructured by the dialog
  for (const key of known) {
    if (!fields.includes(key) && !['monsters', 'bestFloorTicks'].includes(key)) drift.push(`FIELDS   KNOWN_REWARD_KEYS lists "${key}", which the game's reward dialog no longer reads`);
  }
  for (const { key, category } of cards) {
    if (!tableCategories.has(category)) drift.push(`CARDS    ${key} (category "${category}") has no name table in REWARD_CARD_TABLES; the card counts as "${category} card #id"`);
    if (!iconCategories.has(category)) drift.push(`CARDS    ${key} (category "${category}") has no icon in REWARD_CARD_ICONS`);
  }

  console.log(`live: reward dialog reads ${fields.length} fields; card drops: ${cards.map((c) => c.key).join(', ')}`);
  for (const d of drift) console.log(d);
  console.log(drift.length ? `\nDRIFT: ${drift.length} problem(s).` : '\nOK: Hunt Analyzer knows every reward-screen field and card type the game uses.');
  process.exit(drift.length ? 1 : 0);
} catch (error) {
  console.error(`FAILED: ${error.message}`);
  process.exit(2);
}
