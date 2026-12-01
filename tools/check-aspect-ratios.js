const fs = require('fs'), path = require('path'), assert = require('assert');
const A = require('../shared/aspect-ratio.js');
const root = path.resolve(__dirname, '..'), read = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const cat = read('data/catalog.json'), evidence = {}, partEvidence = {};
for (const n of fs.readdirSync(path.join(root, 'docs')).filter(n => /^aspect-ratio.*\.json$/.test(n))) {
  const records = read('docs/' + n);
  Object.assign(evidence, records.verifiedRecords || {});
  Object.assign(partEvidence, records.verifiedPartRecords || {});
}
const seen = new Map(), counts = {};
function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
  const [y, m, d] = s.split('-').map(Number), dt = new Date(Date.UTC(y, m - 1, d));
  return y >= 2020 && dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
for (const prog of cat.programmes) {
  if (!prog.file) continue;
  for (const f of read(prog.file).films || []) {
    if (f.ev) continue;
    const a = f.aspectRatio, label = f.id + ' ' + f.cn;
    assert(a && typeof a === 'object' && !Array.isArray(a), label + ' requires aspectRatio (run tools/fetch-aspect-ratios.js or build-fallback)');
    assert(['verified', 'partial', 'pending', 'unannounced', 'withheld', 'not-applicable'].includes(a.status), label + ' invalid aspectRatio.status');
    assert(Array.isArray(a.ratios), label + ' requires aspectRatio.ratios array');
    const uniq = new Set();
    for (const r of a.ratios) {
      assert(A.isValidRatio(r), label + ' invalid canonical aspect ratio "' + r + '" (expected N.NN:1 between 0.50:1 and 4.00:1)');
      assert(!uniq.has(r), label + ' duplicate aspect ratio "' + r + '"');
      uniq.add(r);
    }
    if (['verified', 'partial'].includes(a.status)) {
      assert(a.ratios.length >= 1, label + ' verified aspectRatio needs at least one ratio');
      assert(validDate(a.checked), label + ' verified aspectRatio needs YYYY-MM-DD checked date');
      if (a.uses || a.usesEn) {
        assert(Array.isArray(a.uses) && a.uses.length === a.ratios.length, label + ' aspectRatio.uses must match ratios length');
        assert(Array.isArray(a.usesEn) && a.usesEn.length === a.ratios.length, label + ' aspectRatio.usesEn must match ratios length');
        a.uses.forEach((u, i) => {
          assert(typeof u === 'string' && typeof a.usesEn[i] === 'string', label + ' aspectRatio.uses entries must be strings');
          assert(!u.trim() === !a.usesEn[i].trim(), label + ' aspectRatio.uses / usesEn must be filled together');
          assert(!/[\u3400-\u9fff]/.test(a.usesEn[i]), label + ' aspectRatio.usesEn must not contain CJK');
        });
      }
      if (a.note) {
        assert(typeof a.note === 'string' && a.note.trim(), label + ' invalid aspectRatio.note');
        assert(typeof a.noteEn === 'string' && a.noteEn.trim() && !/[\u3400-\u9fff]/.test(a.noteEn), label + ' aspectRatio.note needs non-CJK noteEn');
      }
      assert(evidence[f.id] && Array.isArray(evidence[f.id].sources) && evidence[f.id].sources.length > 0, label + ' verified aspectRatio needs internal evidence in docs/aspect-ratio*.json');
    }
    if (['pending', 'unannounced', 'withheld'].includes(a.status)) {
      assert(a.ratios.length === 0, label + ' unknown/withheld aspectRatio must not publish guessed ratios');
    }
    if (a.status === 'not-applicable') {
      assert(a.kind === 'collection' && f.parts && f.parts.length, label + ' not-applicable aspectRatio must be a short-film collection with parts');
      assert(a.ratios.length === 0, label + ' collection not-applicable aspectRatio should have empty ratios');
    }
    for (const m of f.parts || []) {
      if (!m.aspectRatio) continue;
      const part = m.aspectRatio;
      const label = f.id + ' / ' + m.cn;
      const record = partEvidence[m.links?.imdb];
      assert(part.status === 'verified' && validDate(part.checked), label + ' needs a verified aspect ratio and ISO date');
      assert(Array.isArray(part.ratios) && part.ratios.length > 0 && part.ratios.every(A.isValidRatio), label + ' has invalid aspect ratios');
      assert(new Set(part.ratios).size === part.ratios.length, label + ' has duplicate aspect ratios');
      assert(record && record.cn === m.cn && record.checked === part.checked && record.sources?.length, label + ' has no matching aspect ratio evidence');
      assert.deepStrictEqual(part.ratios, record.ratios, label + ' aspect ratios differ from the evidence');
    }
    if (seen.has(f.id)) {
      assert.deepStrictEqual(a, seen.get(f.id), label + ' aspectRatio differs between programmes');
    } else {
      seen.set(f.id, a);
      counts[a.status] = (counts[a.status] || 0) + 1;
    }
  }
}
// Unit assertions for shared/aspect-ratio.js
assert.strictEqual(A.normalizeRatio('1.85：1'), '1.85:1');
assert.strictEqual(A.normalizeRatio('1.9:1'), '1.90:1');
assert.strictEqual(A.normalizeRatio('1,43:1'), '1.43:1');
assert.strictEqual(A.normalizeRatio('4:3'), '1.33:1');
assert.strictEqual(A.normalizeRatio('16:9'), '1.78:1');
assert.strictEqual(A.normalizeRatio('2.39 : 1'), '2.39:1');
assert.strictEqual(A.normalizeRatio('1.375:1'), '1.37:1');
assert.strictEqual(A.normalizeRatio('99:1'), null);
assert.strictEqual(A.rows({ ev: 1 }, false).length, 0);
assert.strictEqual(A.rows({}, false)[0][1], '待核实');
assert.strictEqual(A.rows({ aspectRatio: { status: 'withheld', ratios: [] } }, true)[0][1], 'Not disclosed');
assert.strictEqual(A.format({ aspectRatio: { status: 'verified', ratios: ['1.85:1'] } }, false), '1.85:1（遮幅）');
assert.strictEqual(A.format({ aspectRatio: { status: 'verified', ratios: ['2.39:1'] } }, false), '2.39:1（宽银幕）');
assert.strictEqual(A.format({ aspectRatio: { status: 'verified', ratios: ['2.39:1', '1.90:1', '1.43:1'], note: 'IMAX 1.90:1 / 部分 1.43:1', noteEn: 'IMAX 1.90:1 / select scenes 1.43:1' } }, true), '2.39:1 (Scope)\n1.90:1 (IMAX)\n1.43:1 (IMAX)');
assert.strictEqual(A.format({ aspectRatio: { status: 'verified', ratios: ['1.43:1', '1.85:1'], uses: ['IMAX 70mm 与双激光 IMAX', ''], usesEn: ['IMAX 70mm & Dual Laser', ''] } }, false), '1.43:1（IMAX 70mm 与双激光 IMAX）\n1.85:1（遮幅）');
assert.strictEqual(A.format({ aspectRatio: { status: 'verified', ratios: ['1.43:1'], uses: ['IMAX 70mm 与双激光 IMAX'], usesEn: ['IMAX 70mm & Dual Laser'] } }, true), '1.43:1 (IMAX 70mm & Dual Laser)');
console.log('PASS: aspect ratio fields and evidence for ' + seen.size + ' films ' + JSON.stringify(counts));
