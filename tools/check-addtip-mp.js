// 小程序「添加到我的小程序」轻提示（miniprogram/utils/addtip.js）：出现时机、已添加判断、关闭、次数与间隔、胶囊定位。
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.resolve(__dirname, '..');
const SRC = fs.readFileSync(path.join(root, 'miniprogram/utils/addtip.js'), 'utf8');

function env(o = {}) {
  const store = Object.assign({}, o.store), timers = [];
  let now = o.now || Date.UTC(2026, 11, 10, 12);
  const wx = {
    getStorageSync: k => store[k] === undefined ? '' : JSON.parse(JSON.stringify(store[k])),
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    getDeviceInfo: () => ({ platform: o.platform || 'ios' }),
    getWindowInfo: () => ({ windowWidth: 375 }),
    getMenuButtonBoundingClientRect: () => ({ left: 281, right: 368, width: 87, top: 50, height: 32 })
  };
  if (o.api !== false) wx.checkIsAddedToMyMiniProgram = opt => opt.success({ added: !!o.added });
  const globalData = {};
  const sandbox = {
    wx, module: { exports: {} }, getApp: () => ({ globalData }),
    require: () => ({ isEn: () => !!o.en, tip: (k, d) => d }),
    setTimeout: (fn, ms) => { timers.push({ fn, at: now + ms }); return timers.length; },
    clearTimeout: id => { if (id && timers[id - 1]) timers[id - 1].fn = null; },
    Date: { now: () => now }, Math, Number, String
  };
  vm.runInNewContext(SRC, sandbox);
  const AT = sandbox.module.exports;
  const page = { data: {}, setData(d) { Object.assign(this.data, d); } };
  const run = ms => { now += ms; for (const t of timers) if (t.fn && t.at <= now) { const f = t.fn; t.fn = null; f(); } };
  const open = () => { AT.visible(page, true); AT.show(page); run(1600); };
  return { AT, page, store, globalData, run, open, wx, tick: ms => { now += ms; } };
}

// 第一次启动不出现
let e = env(); e.AT.launch(); e.open(); assert(!e.page.data.addTip, 'first launch stays quiet');
// 第二次启动：1.5 秒后出现，箭头对准「···」，10 秒后自动收起
e = env({ store: { 'sk-addtip': { n: 1 } } }); e.AT.launch(); e.AT.visible(e.page, true); e.AT.show(e.page);
assert(!e.page.data.addTip, 'waits before showing'); e.run(1600);
const tip = e.page.data.addTip; assert(tip && tip.t === '添加到「我的小程序」', 'shows on 2nd launch');
assert.equal(tip.r, 7); assert.equal(tip.a, Math.round(87 * 0.75 - 7));
assert.equal(e.store['sk-addtip'].k, 1);
e.run(10000); assert(!e.page.data.addTip, 'auto hides after 10s');
// 同一次启动不再出现
e.open(); assert.equal(e.store['sk-addtip'].k, 1, 'once per launch');
// 已添加：接口返回 added，记下来以后不再查
e = env({ store: { 'sk-addtip': { n: 3 } }, added: true }); e.open(); assert(!e.page.data.addTip); assert.equal(e.store['sk-addtip'].added, 1);
// 从「我的小程序」列表打开（1104）当作已添加
e = env({ store: { 'sk-addtip': { n: 3 } } }); e.AT.scene(1104); e.open(); assert(!e.page.data.addTip); assert.equal(e.store['sk-addtip'].added, 1);
e = env({ store: { 'sk-addtip': { n: 3 } } }); e.AT.scene(1007); e.open(); assert(e.page.data.addTip, 'share-card scene does not count as added');
// 点 × 以后不再出现；点气泡只收起这一次
e.AT.close(e.page); assert(!e.page.data.addTip); assert.equal(e.store['sk-addtip'].off, 1);
e = env({ store: { 'sk-addtip': { n: 3 } } }); e.open(); e.AT.hide(e.page); assert(!e.page.data.addTip); assert(!e.store['sk-addtip'].off);
// 两次之间至少隔 3 天，累计最多 3 次
e = env({ store: { 'sk-addtip': { n: 5, k: 1, last: Date.UTC(2026, 11, 9) } } }); e.open(); assert(!e.page.data.addTip, '3-day gap');
e = env({ store: { 'sk-addtip': { n: 5, k: 1, last: Date.UTC(2026, 11, 6) } } }); e.open(); assert(e.page.data.addTip, 'after the gap');
e = env({ store: { 'sk-addtip': { n: 9, k: 3, last: Date.UTC(2026, 10, 1) } } }); e.open(); assert(!e.page.data.addTip, 'max 3 times');
// 等待期间切走、电脑版微信、本次已弹「主页」提示：都不出现
e = env({ store: { 'sk-addtip': { n: 3 } } }); e.AT.visible(e.page, true); e.AT.show(e.page); e.AT.visible(e.page, false); e.run(1600); assert(!e.page.data.addTip, 'left the page');
e.open(); assert(e.page.data.addTip, 'can still show when coming back');
e = env({ store: { 'sk-addtip': { n: 3 } }, platform: 'windows' }); e.open(); assert(!e.page.data.addTip, 'not on PC');
e = env({ store: { 'sk-addtip': { n: 3 } } }); e.globalData.homeTipShown = 1; e.open(); assert(!e.page.data.addTip, 'not after the Home tip');
// 旧基础库没有检查接口：按次数规则照常提示；英文界面用英文文案
e = env({ store: { 'sk-addtip': { n: 3 } }, api: false, en: true }); e.open(); assert.equal(e.page.data.addTip.t, 'Add to My Mini Programs');

// 页面接线
const wxml = fs.readFileSync(path.join(root, 'miniprogram/pages/schedule/schedule.wxml'), 'utf8');
const js = fs.readFileSync(path.join(root, 'miniprogram/pages/schedule/schedule.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'miniprogram/app.js'), 'utf8');
const wxss = fs.readFileSync(path.join(root, 'miniprogram/app.wxss'), 'utf8');
assert(/class="add-tip"[^>]*catchtap="addTipTap"/.test(wxml) && /catchtap="addTipClose"/.test(wxml), 'schedule wxml wiring');
assert(/onShow\(\) \{[^\n]*AT\.visible\(this, true\); AT\.show\(this\)/.test(js) && /onHide\(\) \{[^\n]*AT\.visible\(this, false\)/.test(js), 'schedule js wiring');
assert(/addtip\.js'\)\.launch\(\)/.test(app) && /addtip\.js'\)\.scene\(o && o\.scene\)/.test(app), 'app.js wiring');
assert(/\.add-tip\{/.test(wxss) && /\.add-tip-arrow\{/.test(wxss), 'styles');
console.log('PASS: add-to-My-Mini-Programs tip — quiet on first launch, shows once per launch from the 2nd, hides when already added (API or 1103/1104/1257/1023), × stops it, 3-day gap and 3-time cap, not on PC or after the Home tip, arrow under the capsule ···.');
