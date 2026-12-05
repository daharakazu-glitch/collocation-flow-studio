import fs from 'node:fs';
import path from 'node:path';
import { BUILTIN_COLLOCATIONS, CATEGORIES_META, LEVELS_META } from '../js/data/index.js';

const validCats = new Set(CATEGORIES_META.map((c) => c.id));
const validLevels = new Set(Object.keys(LEVELS_META).map(Number));
const ids = new Set();
const byLevel = { 1: 0, 2: 0, 3: 0 };

if (BUILTIN_COLLOCATIONS.length !== 120) {
  throw new Error(`Expected 120 items, got ${BUILTIN_COLLOCATIONS.length}`);
}

for (const item of BUILTIN_COLLOCATIONS) {
  if (ids.has(item.id)) throw new Error(`Duplicate id: ${item.id}`);
  ids.add(item.id);
  if (!validLevels.has(item.level)) throw new Error(`Invalid level on id ${item.id}: ${item.level}`);
  byLevel[item.level]++;
  if (!validCats.has(item.category)) throw new Error(`Invalid category on id ${item.id}: ${item.category}`);
  for (const key of ['collocation', 'ngTrap', 'ja', 'sentence', 'sentenceJa', 'quizStem', 'tip']) {
    if (typeof item[key] !== 'string' || !item[key].trim()) {
      throw new Error(`Missing/empty ${key} on id ${item.id}`);
    }
  }
  if (!Array.isArray(item.choices) || item.choices.length !== 4) {
    throw new Error(`Invalid choices on id ${item.id}`);
  }
  if (typeof item.answer !== 'number' || item.answer < 0 || item.answer > 3) {
    throw new Error(`Invalid answer index on id ${item.id}: ${item.answer}`);
  }
  if (!item.quizStem.includes('-------')) {
    throw new Error(`quizStem missing blank on id ${item.id}`);
  }
}

if (byLevel[1] !== 40 || byLevel[2] !== 40 || byLevel[3] !== 40) {
  throw new Error(`Unexpected level counts: ${JSON.stringify(byLevel)}`);
}

const outPath = new URL('./collocations_export.json', import.meta.url);
fs.writeFileSync(outPath, JSON.stringify(BUILTIN_COLLOCATIONS, null, 2), 'utf8');
console.log('Validated 120 collocations OK:', byLevel, '-> exported to', outPath.pathname);
