// Teste la fusion de la progression entre deux appareils (js/core/sync.js des applis).
//   node tools/sync-test.mjs
import assert from 'node:assert/strict';
import { mergeData } from '../../FrançaisOwen/js/core/sync.js';

let n = 0;
const test = (label, fn) => {
  fn();
  n++;
  console.log('  ok ', label);
};

const base = {
  stars: 100,
  progress: { 'mot:chat': { box: 2, seen: 4, ok: 3, ko: 1, last: 1000 } },
  records: { 'hunt:best': 10 },
  history: [{ t: 1000, correct: 8, asked: 10 }],
  days: ['2026-12-10'],
  adventure: { done: { 'i1-1': 2 } },
  wordsearch: { level: 'easy' },
};
const copy = (o) => JSON.parse(JSON.stringify(o));

test('étoiles gagnées des deux côtés : additionnées', () => {
  const l = { ...copy(base), stars: 110 }; // +10 chez maman
  const r = { ...copy(base), stars: 105 }; // +5 chez papa
  assert.equal(mergeData(l, r, base).stars, 115);
});

test('sans base (premier lien) : le maximum, jamais une addition en double', () => {
  assert.equal(mergeData({ ...base, stars: 452 }, { ...base, stars: 452 }, null).stars, 452);
});

test('progression par élément : la plus récente gagne', () => {
  const l = copy(base);
  const r = copy(base);
  l.progress['mot:chat'] = { box: 3, seen: 5, ok: 4, ko: 1, last: 2000 };
  r.progress['mot:chien'] = { box: 1, seen: 1, ok: 1, ko: 0, last: 1500 };
  const m = mergeData(l, r, base);
  assert.equal(m.progress['mot:chat'].box, 3);
  assert.equal(m.progress['mot:chien'].box, 1);
});

test('séances : réunies sans doublon, plus récentes en premier', () => {
  const l = copy(base);
  const r = copy(base);
  l.history.unshift({ t: 3000 });
  r.history.unshift({ t: 2000 });
  assert.deepEqual(mergeData(l, r, base).history.map((s) => s.t), [3000, 2000, 1000]);
});

test('jours joués : réunis', () => {
  const l = { ...copy(base), days: ['2026-12-12', '2026-12-10'] };
  const r = { ...copy(base), days: ['2026-12-11', '2026-12-10'] };
  assert.deepEqual(mergeData(l, r, base).days, ['2026-12-12', '2026-12-11', '2026-12-10']);
});

test('aventure : la meilleure note de chaque étape', () => {
  const l = copy(base);
  const r = copy(base);
  l.adventure.done['i1-1'] = 3;
  r.adventure.done['i1-2'] = 1;
  r.adventure.seen = 4;
  const m = mergeData(l, r, base);
  assert.deepEqual(m.adventure.done, { 'i1-1': 3, 'i1-2': 1 });
  assert.equal(m.adventure.seen, 4);
});

test('préférences (mots mêlés…) : le côté qui a changé gagne', () => {
  const l = copy(base);
  const r = { ...copy(base), wordsearch: { level: 'hard' } };
  assert.equal(mergeData(l, r, base).wordsearch.level, 'hard');
  assert.equal(mergeData(r, l, base).wordsearch.level, 'hard');
});

test('records : le côté qui a changé gagne', () => {
  const r = { ...copy(base), records: { 'hunt:best': 14, 'rain:best': 3 } };
  assert.deepEqual(mergeData(copy(base), r, base).records, { 'hunt:best': 14, 'rain:best': 3 });
});

console.log(`${n} tests ok`);
