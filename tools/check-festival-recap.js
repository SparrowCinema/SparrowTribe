// Run with node tools/check-festival-recap.js
const assert = require('node:assert/strict');
for (const R of [require('../shared/recap.js'), require('../miniprogram/utils/recap.js')]) {
  const films = [
    {id:'a', date:'2026-12-10'}, {id:'b', date:'2026-12-09'},
    {id:'c', date:'2026-12-10'}, {id:'d', date:'2025-12-10'}
  ];
  const skipped = new Set(['b','d']);
  assert.deepEqual(R.festivalStats(films,false), [[3,'观影天数'],[2,'单日最多 · 12.10']]);
  const selected = R.selectedFilms(films,skipped);
  assert.deepEqual(selected.map(f=>f.id), ['a','c']);
  assert.deepEqual(R.festivalStats(selected,false), [[1,'观影天数'],[2,'单日最多 · 12.10']]);
  assert.equal(R.selectedFilms(films,new Set(films.map(f=>f.id))).length,0);
  skipped.clear();
  assert.equal(R.selectedFilms(films,skipped).length,4);
}
