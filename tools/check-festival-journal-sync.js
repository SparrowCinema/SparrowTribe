// 影展总结随个人档案同步与完整备份（2026-12-13）：shared/psync.js 的 fj、shared/profile-backup.js、
// 小程序 utils/festival-journal.js、云函数 plan/journal.js（以前漏了 footprint 页）。
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const S = require('../shared/psync.js'), B = require('../shared/profile-backup.js');
global.window = global.window || {};
const Print = require('../miniprogram/packages/festival/print.js');

// 1. 逐届取较新、删除标记、页面类型只查格式（footprint 保留、坏值丢掉）
const j1 = { autoAccent: false, here: ['a', 'b'], elsewhere: ['b', 'c'], top: ['b', 'x'], city: '台北', caption: '好看', style: 'poster', deckOrder: ['cover', 'footprint', 'bad word'], deckHidden: ['footprint'], includeTypes: ['official'], picks: { moment: ' 雨夜 ', '<x>': 'no' }, photos: ['data:image/jpeg;base64,AAAA'], savedAt: '2026-12-13' };
const c = S.clean({ fj: { e1: { j: j1, t: 5 }, 'bad id!': { j: j1, t: 1 } } }).fj;
assert.deepStrictEqual(Object.keys(c), ['e1']);
assert.deepStrictEqual(c.e1.j.elsewhere, ['c']); assert.deepStrictEqual(c.e1.j.top, ['b']);
assert.deepStrictEqual(c.e1.j.deckOrder, ['cover', 'footprint']); assert.deepStrictEqual(c.e1.j.deckHidden, ['footprint']);
assert.strictEqual(c.e1.j.picks.moment, '雨夜'); assert.strictEqual(c.e1.j.autoAccent, false); assert(!('<x>' in c.e1.j.picks)); assert(!('photos' in c.e1.j), '照片不进同步');
for (const k of Print.DECK_DEFAULT) assert(S.clean({ fj: { e: { j: { deckHidden: [k] }, t: 1 } } }).fj.e.j.deckHidden[0] === k, '页面类型 ' + k + ' 会被同步丢掉');
const m = S.merge({ fj: { e1: { j: j1, t: 5 }, e2: { j: { here: ['a'] }, t: 9 } } }, { fj: { e1: { del: 1, t: 7 }, e2: { j: { here: ['z'] }, t: 3 }, e3: { j: { here: ['q'] }, t: 1 } } }).fj;
assert.deepStrictEqual(m.e1, { del: 1, t: 7 }); assert.deepStrictEqual(m.e2.j.here, ['a']); assert.deepStrictEqual(m.e3.j.here, ['q']);
// 旧版云函数不认识 fj：云端那份没有 fj 时，本机的不受影响
assert.deepStrictEqual(Object.keys(S.merge({ fj: { e1: { j: j1, t: 5 } } }, { watched: {} }).fj), ['e1']);

// 2. 完整备份：导出、读回、恢复（时间刷新）、清空云端（全部留删除标记）
const prof = { v: 1, watched: {}, holder: { n: '', t: 0 }, photo: { d: '', t: 0 }, picks: { k: [], t: 0 }, fj: { e1: { j: j1, t: 5 } } };
const enc = JSON.parse(JSON.stringify(B.encode(prof)));
assert.deepStrictEqual(B.decode(enc).fj.e1.j.deckHidden, ['footprint']);
const back = B.restore({ v: 1, watched: {}, holder: { n: '', t: 0 }, photo: { d: '', t: 0 }, picks: { k: [], t: 0 }, fj: { e1: { del: 1, t: 50 } } }, enc, 100);
assert.strictEqual(back.fj.e1.t, 100); assert.deepStrictEqual(back.fj.e1.j.here, ['a', 'b']);
assert.deepStrictEqual(B.empty(prof, 10).fj.e1, { del: 1, t: 10 });
const bad = JSON.parse(JSON.stringify(enc)); bad.profile.fj['bad id!'] = { j: {}, t: 1 };
assert.throws(() => B.decode(bad), /festival recap/);

// 3. 小程序本机存储（假 wx）
const store = {};
global.wx = { getStorageSync: k => store[k] === undefined ? '' : JSON.parse(JSON.stringify(store[k])), setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); }, removeStorageSync: k => { delete store[k]; }, getStorageInfoSync: () => ({ keys: Object.keys(store) }) };
const FJ = require('../miniprogram/utils/festival-journal.js');
let calls = 0; FJ.onChange(() => calls++);
store['sparrow-festival-v1:old'] = { here: ['a'], savedAt: '2026-11-01' }; // 改版前存的总结没有 t
FJ.write('e1', { here: ['a'], deckHidden: ['footprint'] });
assert(FJ.read('e1').t > 0 && FJ.read('e1').savedAt); assert.strictEqual(calls, 1);
let all = FJ.all(); assert.strictEqual(all.old.t, 0); assert.deepStrictEqual(all.e1.j.deckHidden, ['footprint']); assert(!('t' in all.e1.j));
FJ.remove('e1'); assert.strictEqual(FJ.read('e1'), null); assert.strictEqual(FJ.all().e1.del, 1); assert.strictEqual(calls, 2);
FJ.remove('never'); assert.strictEqual(calls, 2, '没有的届次不留删除标记');
const t0 = FJ.all().e1.t;
FJ.replaceAll(S.mergeFJ(FJ.all(), { e1: { j: { here: ['z'] }, t: t0 + 1 }, old: { j: { here: ['b'] }, t: 0 }, e9: { del: 1, t: 4 } }));
assert.deepStrictEqual(FJ.read('e1').here, ['z']); assert.deepStrictEqual(FJ.read('old').here, ['a'], '同一时间以本机为准');
assert.strictEqual(FJ.read('e9'), null); assert.strictEqual(calls, 2, '同步写回不触发同步');
const M = require('../miniprogram/packages/festival/model.js');
assert.strictEqual(M.read, FJ.read); assert.strictEqual(M.write, FJ.write); assert.strictEqual(M.remove, FJ.remove);

// 4. 云函数 plan 的「微信云备份」：足迹页的隐藏与顺序不再丢
(async () => {
  const J = require('../cloudfunctions/plan/journal.js'); let saved;
  const db = { collection: () => ({ doc: () => ({ set: async x => { saved = x.data; }, get: async () => ({ data: saved }), remove: async () => { } }) }), serverDate: () => 0 };
  await J(db, 'o', { op: 'backup', edition: 'e1', value: { here: ['a'], elsewhere: [], top: [], deckOrder: Print.DECK_DEFAULT, deckHidden: ['footprint', 'x y'] } });
  const v = (await J(db, 'o', { op: 'restore', edition: 'e1' })).value;
  assert.deepStrictEqual(v.deckOrder, Print.DECK_DEFAULT); assert.deepStrictEqual(v.deckHidden, ['footprint']);

  // 5. 接线：两端快照与合并都带上 fj；共用代码副本一致
  const mpSync = fs.readFileSync(path.join(root, 'miniprogram/utils/sync.js'), 'utf8');
  assert(/fj: FJ\.all\(\)/.test(mpSync) && /FJ\.replaceAll\(S\.mergeFJ/.test(mpSync) && /FJ\.onChange\(changed\)/.test(mpSync));
  const web = fs.readFileSync(path.join(root, 'js/sync.js'), 'utf8');
  assert(/fj:fjSnap\(\)/.test(web) && (web.match(/fjApply\(d\.fj\)/g) || []).length === 2 && /ARCH_KEY,FJ_KEY/.test(web) && /getItem\(FJ_KEY\)/.test(web));
  const studio = fs.readFileSync(path.join(root, 'js/festival-studio.js'), 'utf8');
  assert(/savedAt:todayISO\(\),t:Date\.now\(\)\}/.test(studio) && /\{del:1,t:Date\.now\(\)\}/.test(studio));
  for (const [a, b] of [['shared/psync.js', 'miniprogram/utils/psync.js'], ['shared/profile-backup.js', 'miniprogram/utils/profile-backup.js']])
    assert(fs.readFileSync(path.join(root, b), 'utf8').includes(fs.readFileSync(path.join(root, a), 'utf8').slice(200, 2000)), b + ' 不是最新，运行 node tools/build-fallback.js');
  console.log('PASS: festival recaps sync & backup — per-edition merge with tombstones, footprint page kept (cloud backup too), photos stay local, old cloud functions do not wipe local recaps, backup restore/empty, mini-program store.');
})().catch(e => { console.error(e); process.exit(1); });
