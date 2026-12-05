// 到了新城市自动更新定位（2026-12-05）：小程序 utils/locate.js 的自动刷新规则，以及网站 router.js 的接线
const assert = require('assert'), path = require('path'), fs = require('fs');
const root = path.join(__dirname, '..');
const prevWx = global.wx;
const store = {}; let auth, pos, calls = 0, toasts = [], failNext = false;
global.wx = {
  getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; },
  getSetting: o => o.success({ authSetting: auth === undefined ? {} : { 'scope.userFuzzyLocation': auth } }),
  getFuzzyLocation: o => { calls++; if (failNext) { failNext = false; return o.fail({}); } o.success({ latitude: pos[0], longitude: pos[1] }); },
  showToast: o => toasts.push(o.title)
};
const L = require(path.join(root, 'miniprogram/utils/locate.js'));
const data = { venues: [{ id: 'hz', city: '杭州', geo: [30.27, 120.15] }, { id: 'tp', city: '台北', geo: [25.04, 121.56] }], programmes: [], shows: [] };
const realNow = Date.now; let clock = realNow();
Date.now = () => clock;
let changed = [];
const run = () => L.locate(data, c => changed.push(c));
// 1. 从没问过：自动请求一次，得到杭州
pos = [30.27, 120.15]; run();
assert.strictEqual(calls, 1); assert.strictEqual(store['sk-geo-city'].c, '杭州'); assert.deepStrictEqual(changed, ['杭州']);
// 2. 10 分钟内再显示页面：不重复定位
auth = true; clock += 5 * 6e4; run(); assert.strictEqual(calls, 1);
// 3. 超过 10 分钟、人到了台北：静默刷新并切换（以前要等 1 天或手动点「定位」）
clock += 6 * 6e4; pos = [25.03, 121.55]; run();
assert.strictEqual(calls, 2); assert.strictEqual(store['sk-geo-city'].c, '台北'); assert.deepStrictEqual(changed, ['杭州', '台北']);
// 4. 城市没变：不触发重排
clock += 11 * 6e4; run(); assert.strictEqual(calls, 3); assert.strictEqual(changed.length, 2);
// 5. 拒绝过授权：不再自动弹窗
auth = false; clock += 11 * 6e4; run(); assert.strictEqual(calls, 3);
// 6. 手动点「定位」（force）：仍然尝试
let fin = null; L.locate(data, null, true, ok => { fin = ok; }); assert.strictEqual(calls, 4); assert.strictEqual(fin, true);
// 7. 定位失败后 1 天内不自动重试，1 天后再试
auth = true; clock += 11 * 6e4; failNext = true; run(); assert.strictEqual(calls, 5);
clock += 11 * 6e4; run(); assert.strictEqual(calls, 5);
clock += 864e5; run(); assert.strictEqual(calls, 6);
Date.now = realNow;
// 8. 页面接线：排片、片目、专题页显示时都调用 locate
['schedule', 'films', 'programmes'].forEach(p => {
  const s = fs.readFileSync(path.join(root, `miniprogram/pages/${p}/${p}.js`), 'utf8');
  const show = s.slice(s.indexOf('onShow()'), s.indexOf('onShow()') + 700);
  assert(/utils\/locate\.js'\)\.locate\(/.test(show), p + ' onShow 调用 locate');
});
// 9. 网站：回到前台时重新定位，权限查询不可用时按以前成功过的记录刷新
const r = fs.readFileSync(path.join(root, 'js/router.js'), 'utf8');
assert(/addEventListener\("visibilitychange"[^\n]*geoBoot\(\)/.test(r), '网站回到前台调用 geoBoot');
assert(/!known&&ok/.test(r), '网站权限查询不可用时的兜底');
global.wx = prevWx; if (prevWx === undefined) delete global.wx;
console.log('check-geo-auto: OK');
