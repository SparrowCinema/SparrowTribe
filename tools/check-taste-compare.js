// 检查 shared/taste-compare.js（口味对比编解码、比对算法、补记日期与刚散场提醒）及网站 / 小程序同步接线
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const TC = require('../shared/taste-compare.js');

// 1. buildProfile + v2 encodeProfile / decodeProfile 往返与隐私脱敏
const watched = {
  'f-a': { d: '2026-12-01', r: 9, fun: 4.5, bore: 0.5, k: '12/01-19:00-v1-h1', t: 100 },
  'f-b': { d: '2026-12-02', r: 8, t: 200 },
  'f-c': { d: '2026-12-03', r: 0, t: 300 },
  'f-del': { del: 1, d: '2026-12-01', r: 10, t: 400 }
};
const want = {
  'f-w1': { p: 1, t: 10 },
  'f-w2': { p: 3, t: 20 },
  'f-a': { p: 1, t: 30 }, // 已看过，应被排除出想看
  'f-wdel': { del: 1, t: 40 }
};
const prof = TC.buildProfile(watched, want, { nick: '阿明 · 杭州' });
assert.strictEqual(prof.t, 3);
assert.strictEqual(prof.w.length, 3);
assert.deepStrictEqual(prof.q, ['f-w1', 'f-w2']);

const code = TC.encodeProfile(prof);
assert.ok(code && /^[A-Za-z0-9_-]+$/.test(code), 'base64url format');
const dec = TC.decodeProfile(code);
assert.ok(dec);
assert.strictEqual(dec.n, '阿明 · 杭州');
assert.strictEqual(dec.t, 3);
assert.strictEqual(dec.w.length, 3);
assert.strictEqual(dec.w[0].id, 'f-a');
assert.strictEqual(dec.w[0].r, 9);
assert.strictEqual(dec.w[0].fun, 4.5);
assert.strictEqual(dec.w[0].bore, 0.5);
assert.deepStrictEqual(dec.q, ['f-w1', 'f-w2']);
assert.strictEqual(TC.decodeProfile('not-valid-base64!!!'), null);
assert.strictEqual(TC.decodeProfile(''), null);

// 1b. 兼容 v1 JSON 载荷
const v1 = Buffer.from(JSON.stringify({ v: 1, n: '旧版', t: 2, w: [['f-a', 9, 4, 1], ['f-b', 7]], q: ['f-w1'] })).toString('base64url');
const decV1 = TC.decodeProfile(v1);
assert.ok(decV1 && decV1.n === '旧版' && decV1.w.length === 2 && decV1.w[0].fun === 4);

// 2. 超过 MAX_WATCHED（50）时优先保留评分过与最近看过的影片，同时保留 total 且编码紧凑
const bigW = {};
for (let i = 0; i < 150; i++) {
  bigW['film-' + i] = { d: '2026-01-' + String((i % 28) + 1).padStart(2, '0'), r: i < 50 ? 9 : 0, t: i };
}
const bigP = TC.buildProfile(bigW, {}, { nick: '老影迷' });
const bigCode = TC.encodeProfile(bigP);
assert.ok(bigCode.length < 1400, '50-film v2 code should stay compact, got ' + bigCode.length);
const bigDec = TC.decodeProfile(bigCode);
assert.strictEqual(bigDec.t, 150);
assert.strictEqual(bigDec.w.length, TC.MAX_WATCHED);
assert.strictEqual(bigDec.w.slice(0, 50).every(x => x.r === 9), true);

// 2b. quickDate：旧片按上映年份补记，不污染当年结算；当年新片或有场次时沿用场次/今天
assert.strictEqual(TC.quickDate(1993, '2026-12-07', false), '1993-01-01');
assert.strictEqual(TC.quickDate('2019', '2026-12-07', false), '2019-01-01');
assert.strictEqual(TC.quickDate(2026, '2026-12-07', false), '2026-12-07');
assert.strictEqual(TC.quickDate(1993, '2026-11-15', true), '2026-11-15');

// 3. compareProfiles：银幕双生（全一致）
const twinA = { n: '甲', t: 4, w: [{ id: 'a', r: 9, fun: 4, bore: 1 }, { id: 'b', r: 8, fun: 4, bore: 1 }, { id: 'c', r: 7, fun: 3, bore: 2 }, { id: 'd', r: 10, fun: -1, bore: -1 }], q: ['w1', 'w2'] };
const twinB = { n: '乙', t: 3, w: [{ id: 'a', r: 9, fun: 4, bore: 1 }, { id: 'b', r: 8, fun: 4, bore: 1 }, { id: 'c', r: 7, fun: 3, bore: 2 }], q: ['w2', 'w3'] };
const resTwin = TC.compareProfiles(twinA, twinB);
assert.strictEqual(resTwin.score, 100);
assert.strictEqual(resTwin.verdict.key, 'twin');
assert.strictEqual(resTwin.agreements.length, 3);
assert.strictEqual(resTwin.clashes.length, 0);
assert.deepStrictEqual(resTwin.sharedWants, ['w2']);
assert.strictEqual(resTwin.theirFavesForMe[0].id, 'd');
assert.strictEqual(resTwin.needsQuickPick, false);

// 4. compareProfiles：分歧与新朋友零数据快速勾片
const oppB = { n: '丙', t: 3, w: [{ id: 'a', r: 3, fun: -1, bore: -1 }, { id: 'b', r: 2, fun: -1, bore: -1 }, { id: 'c', r: 10, fun: -1, bore: -1 }], q: [] };
const resOpp = TC.compareProfiles(twinA, oppB);
assert.ok(resOpp.score < 50, 'opposite ratings should score low, got ' + resOpp.score);
assert.strictEqual(resOpp.clashes.length, 3);
assert.strictEqual(resOpp.clashes[0].diff, 6);

const resNew = TC.compareProfiles(twinA, { n: '', t: 0, w: [], q: [] });
assert.strictEqual(resNew.score, null);
assert.strictEqual(resNew.needsQuickPick, true);
assert.strictEqual(resNew.quickPickCandidates.length, 4);
assert.strictEqual(resNew.quickPickCandidates[0].id, 'd'); // 最高分 10 排第一

// 5. recentEnded：4 小时内刚散场提醒
const T0 = Date.UTC(2026, 11, 7, 12, 0, 0);
const shows = [
  { id: 'future', k: 'k1', start: T0 + 3600e3, end: T0 + 7200e3 },
  { id: 'just30m', k: 'k2', start: T0 - 9000e3, end: T0 - 1800e3 },
  { id: 'just2h', k: 'k3', start: T0 - 14400e3, end: T0 - 7200e3 },
  { id: 'tooOld', k: 'k4', start: T0 - 30000e3, end: T0 - 20000e3 },
  { id: 'stamped', k: 'k5', start: T0 - 8000e3, end: T0 - 600e3 },
  { id: 'dismissed', k: 'k6', start: T0 - 8000e3, end: T0 - 300e3 }
];
const ended = TC.recentEnded(shows, {
  now: T0,
  key: s => s.k,
  span: s => [s.start, s.end],
  isStamped: s => s.id === 'stamped',
  dismissed: ['k6']
});
assert.deepStrictEqual(ended.map(x => x.show.id), ['just30m', 'just2h']);
assert.strictEqual(ended[0].agoMin, 30);

// 6. 检查小程序轻量分包接线、海报/深色模式/隐私/防误删与 JS 语法
const root = path.join(__dirname, '..');
const mpCopy = fs.readFileSync(path.join(root, 'miniprogram/utils/taste-compare.js'), 'utf8');
assert.ok(mpCopy.includes('quickDate'), 'miniprogram/utils/taste-compare.js synced');
const mpAppJson = JSON.parse(fs.readFileSync(path.join(root, 'miniprogram/app.json'), 'utf8'));
const sharePkg = (mpAppJson.subPackages || []).find(p => p.root === 'packages/share');
assert.ok(sharePkg && sharePkg.pages.includes('taste-compare/taste-compare'), 'taste-compare registered in packages/share subpackage');
assert.ok(!mpAppJson.pages.includes('pages/taste-compare/taste-compare'), 'taste-compare does not occupy main package');
const mpTcJs = fs.readFileSync(path.join(root, 'miniprogram/packages/share/taste-compare/taste-compare.js'), 'utf8');
assert.ok(mpTcJs.includes('U.thumb(f)'), 'mp taste-compare uses U.thumb(f)');
assert.ok(mpTcJs.includes('CFG.bind(this)') && mpTcJs.includes('CFG.chrome()'), 'mp taste-compare binds CFG theme/font');
assert.ok(!mpTcJs.includes('W.holder'), 'mp taste-compare does not leak holder real name');
assert.ok(!mpTcJs.includes('W.remove'), 'mp taste-compare does not destructively delete watched films');
const webTcJs = fs.readFileSync(path.join(root, 'js/taste-compare.js'), 'utf8');
assert.ok(!webTcJs.includes('holderName()'), 'web taste-compare does not leak holder real name');
assert.ok(!webTcJs.includes('del: 1'), 'web taste-compare does not destructively delete watched films');
const mpSchedJs = fs.readFileSync(path.join(root, 'miniprogram/pages/schedule/schedule.js'), 'utf8');
assert.ok(mpSchedJs.includes('W.onChange'), 'mp schedule subscribes to W.onChange for justEnded');

for (const rel of [
  'shared/taste-compare.js',
  'js/taste-compare.js',
  'js/schedule.js',
  'js/router.js',
  'js/passport.js',
  'js/my.js',
  'miniprogram/pages/schedule/schedule.js',
  'miniprogram/packages/share/taste-compare/taste-compare.js'
]) {
  new vm.Script(fs.readFileSync(path.join(root, rel), 'utf8'), { filename: rel });
}

console.log('check-taste-compare ok');
