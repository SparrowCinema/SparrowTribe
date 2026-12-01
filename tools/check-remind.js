// 订阅消息规则测试（cloudfunctions/remind/rules.js）：开场提醒、场次变更、想看新场次、字段长度与时间格式
const assert = require('assert');
const fs = require('fs'), path = require('path');
const R = require('../cloudfunctions/remind/rules.js');
const root = path.join(__dirname, '..');
const cat = JSON.parse(fs.readFileSync(path.join(root, 'data/catalog.json'), 'utf8'));
const films = [], shows = [], seen = new Set();
cat.programmes.forEach(p => {
  if (!p.file) return;
  const pk = JSON.parse(fs.readFileSync(path.join(root, p.file), 'utf8'));
  (pk.films || []).forEach(f => { if (!seen.has(f.id)) { seen.add(f.id); films.push(f); } });
  (pk.shows || []).forEach(r => { const [d, t, id, v = 'premiere', h = 'luxe'] = Array.isArray(r) ? r : [r.d, r.t, r.id, r.v, r.h]; shows.push({ d, t, id, v, h, p: p.id }); });
});
const data = { films, shows, venues: cat.venues };
const idx = R.index(data);

// 时间：北京时间、年份规则与小程序一致
assert.strictEqual(R.timeText(R.startOf({ d: '11/20', t: '19:30' })), '2026年11月20日 19:30');
assert.strictEqual(R.timeText(R.startOf({ d: '1/5', t: '09:05' })), '2027年1月5日 09:05');
assert.strictEqual(R.timeText(R.startOf({ d: '3/1', t: '10:00', year: 2026 })), '2026年3月1日 10:00');
assert.strictEqual(Array.from(R.cut('一二三四五六七八九十一二三四五六七八九十一')).length, 20);

// 全部场次：消息字段都合规（thing ≤ 20 字、非空，time 格式正确）
const checkMsg = m => {
  ['thing1', 'thing5', 'thing6', 'thing8'].forEach(k => { const v = m[k].value; assert.ok(v && Array.from(v).length <= 20, k + ' ' + v); });
  assert.match(m.time2.value, /^\d{4}年\d{1,2}月\d{1,2}日 \d{2}:\d{2}$/);
};
let n = 0;
shows.forEach(s => { if (!idx.F[s.id]) return; checkMsg(R.message('start', idx.F[s.id], s, idx, R.startOf(s))); n++; });
assert.ok(n > 100, 'checked ' + n);

const s = shows.find(x => idx.F[x.id] && !idx.F[x.id].ev);
const st = R.startOf(s), key = R.keyOf(s);
const doc = { kind: 'show', key, film: s.id, start: st, show: { d: s.d, t: s.t, v: s.v, h: s.h } };
// 开场前 1 小时内才发；更早等待；开场后过期
assert.strictEqual(R.decide(doc, idx, st - 2 * R.HOUR, true).act, 'wait');
const go = R.decide(doc, idx, st - 50 * 60e3, true);
assert.strictEqual(go.act, 'send'); assert.strictEqual(go.kind, 'start');
assert.strictEqual(go.page, 'pages/film/film?id=' + encodeURIComponent(s.id));
assert.strictEqual(R.decide(doc, idx, st + 20 * 60e3, true).act, 'expire');

// 场次键消失（改时间 / 影厅）：数据可信时发变更通知，地点用原场次；数据不可信时不发
const moved = Object.assign({}, doc, { key: key + 'x' });
const ch = R.decide(moved, idx, st - 5 * R.HOUR, true);
assert.strictEqual(ch.kind, 'change'); assert.strictEqual(ch.data.thing5.value, R.placeOf(s, idx)); checkMsg(ch.data);
assert.strictEqual(R.decide(moved, idx, st - 5 * R.HOUR, false).act, 'wait');

// 场次变更记录：改期按新时间新地点发「已改期」；取消发「已取消」；不依赖数据新鲜度
const ns = shows.find(x => idx.F[x.id] && x !== s && R.startOf(x) > st + 3 * R.HOUR);
const idxM = Object.assign({}, idx, { moves: { [key + 'z']: { to: R.keyOf(ns), f: s.id }, [key + 'y']: { to: null, f: s.id } } });
const mv = R.decide(Object.assign({}, doc, { key: key + 'z' }), idxM, st - 5 * R.HOUR, false);
assert.strictEqual(mv.kind, 'moved'); assert.strictEqual(mv.data.time2.value, R.timeText(R.startOf(ns))); assert.strictEqual(mv.data.thing5.value, R.placeOf(ns, idx)); checkMsg(mv.data);
const cc = R.decide(Object.assign({}, doc, { key: key + 'y' }), idxM, st - 5 * R.HOUR, false);
assert.strictEqual(cc.kind, 'cancelled'); assert.strictEqual(cc.data.time2.value, R.timeText(st)); checkMsg(cc.data);

// 想看：已知场次不提醒；出现新场次提醒最早的一场
const now = st - 3 * R.HOUR, ups = R.upcoming(idx, s.id, now);
assert.strictEqual(R.decide({ kind: 'want', film: s.id, known: ups.map(R.keyOf) }, idx, now, true).act, 'wait');
const w = R.decide({ kind: 'want', film: s.id, known: [] }, idx, now, true);
assert.strictEqual(w.kind, 'want'); checkMsg(w.data);

// 影院 id 含「-」的场次（如厦门金鸡）地点也正确
const dash = shows.find(x => /-/.test(x.v) && idx.F[x.id]);
if (dash) assert.ok(!/^[\w-]+$/.test(R.placeOf(dash, idx)), 'place for ' + dash.v);

// 客户端 + 云函数取消提醒可靠性测试（无本地缓存取消、竞态 add-then-cancel、replace/clear 同步取消、plan.add、服务端兜底核对）
const vm = require('vm');
const plain = x => JSON.parse(JSON.stringify(x));
(async () => {
  // 1. miniprogram/utils/remind.js：无本地缓存也发 cancel；add 在路上时被 cancel 会补发 cancel；cancelShows 批量发一条
  const store = {}, cloudCalls = [];
  let pendingAdd = null;
  const wxMock = {
    getStorageSync: k => store[k],
    setStorageSync: (k, v) => { store[k] = v; },
    getAccountInfoSync: () => ({ miniProgram: { envVersion: 'release' } }),
    showToast() {},
    requestSubscribeMessage: ({ tmplIds, success }) => success({ [tmplIds[0]]: 'accept' }),
    cloud: {
      callFunction: ({ name, data: d }) => {
        cloudCalls.push({ name, data: d });
        if (name === 'remind' && d.action === 'add') return new Promise(res => { pendingAdd = () => res({ result: { ok: true } }); });
        return Promise.resolve({ result: { ok: true } });
      }
    }
  };
  const remMod = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'miniprogram/utils/remind.js'), 'utf8'), {
    wx: wxMock, require: () => ({ tr: x => x }), module: remMod, exports: remMod.exports, console
  });
  const Remind = remMod.exports;

  // 1a. 本地没有 sk-remind-v1 记录（换机/清缓存），cancel 仍必须发云端取消
  Remind.cancel({ kind: 'show', key: 'k-other-device' });
  assert.strictEqual(cloudCalls.length, 1);
  assert.deepStrictEqual(plain(cloudCalls[0]), { name: 'remind', data: { action: 'cancel', kind: 'show', key: 'k-other-device' } });

  // 1b. 竞态：刚允许订阅 add 还在路上，用户立刻取消 -> add 返回后不标本地、并补发一次云端 cancel
  cloudCalls.length = 0;
  Remind.ask({ kind: 'show', key: 'k-race', film: s.id }, false);
  assert.strictEqual(cloudCalls.length, 1);
  assert.strictEqual(cloudCalls[0].data.action, 'add');
  Remind.cancel({ kind: 'show', key: 'k-race' });
  assert.strictEqual(cloudCalls.length, 2);
  assert.strictEqual(cloudCalls[1].data.action, 'cancel');
  pendingAdd();
  await new Promise(r => setImmediate(r));
  assert.strictEqual(Remind.has('k-race'), false, 'late add must not re-mark cancelled show');
  assert.strictEqual(cloudCalls.length, 3, 'late add must issue follow-up cancel');
  assert.strictEqual(cloudCalls[2].data.action, 'cancel');

  // 1c. cancelShows 批量取消只发一次云函数调用
  cloudCalls.length = 0;
  Remind.cancelShows(['k1', 'k2', 'k1']);
  assert.strictEqual(cloudCalls.length, 1);
  assert.deepStrictEqual(plain(cloudCalls[0].data), { action: 'cancel', kind: 'show', keys: ['k1', 'k2'] });

  // 2. miniprogram/utils/plan.js：add() 存在；replace()/clear() 取消被移除的场次提醒
  const planStore = {}, remEvents = [];
  const planMod = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'miniprogram/utils/plan.js'), 'utf8'), {
    wx: { getStorageSync: k => planStore[k], setStorageSync: (k, v) => { planStore[k] = v; }, cloud: { callFunction: () => Promise.resolve({}) } },
    getApp: () => ({ globalData: { data: { shows: [] } } }),
    require: n => n === './remind.js'
      ? { cancel: p => remEvents.push(['one', p.key]), cancelShows: ks => remEvents.push(['many', ks]) }
      : { touch() {}, stat() {} },
    module: planMod, exports: planMod.exports, console
  });
  const Plan = planMod.exports;
  assert.strictEqual(typeof Plan.add, 'function', 'plan.add must be exported for conflictSwap');
  assert.strictEqual(Plan.add('a'), true);
  assert.strictEqual(Plan.add('b'), true);
  assert.strictEqual(Plan.add('b'), false);
  Plan.replace(['b', 'c']); // 'a' removed
  assert.deepStrictEqual(plain(remEvents[0]), ['many', ['a']]);
  Plan.clear(); // 'b', 'c' removed
  assert.deepStrictEqual(plain(remEvents[1]), ['many', ['b', 'c']]);

  // 3. cloudfunctions/plan/index.js：action:'set' 自动撤销不在 keys 里的待发场次提醒
  const remindUpdates = [];
  const planCfMod = { exports: {} };
  const planDb = {
    command: { set: x => x, nin: arr => ({ $nin: arr }) },
    serverDate: () => 0,
    createCollection: async () => {},
    collection: colName => ({
      doc: () => ({ update: async () => ({ stats: { updated: 1 } }), set: async () => {} }),
      where: q => ({ update: async u => { remindUpdates.push({ colName, q, u }); } })
    })
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'cloudfunctions/plan/index.js'), 'utf8'), {
    require: n => n === 'wx-server-sdk' ? { init() {}, database: () => planDb, getWXContext: () => ({ OPENID: 'u1' }) } : {},
    module: planCfMod, exports: planCfMod.exports, console
  });
  await planCfMod.exports.main({ action: 'set', keys: ['k-keep'] });
  assert.strictEqual(remindUpdates.length, 1);
  assert.strictEqual(remindUpdates[0].colName, 'remind');
  assert.deepStrictEqual(plain(remindUpdates[0].q), { openid: 'u1', kind: 'show', state: 'wait', key: { $nin: ['k-keep'] } });
  assert.deepStrictEqual(plain(remindUpdates[0].u), { data: { state: 'cancel' } });

  // 4. cloudfunctions/remind/index.js：tick() 发送前核对 plans 集合，已移出排片不发送并标 cancel；支持批量 keys 取消
  const sentMsgs = [], docUpdates = [], cancelQueries = [];
  const nearShow = shows.find(x => idx.F[x.id] && !idx.F[x.id].ev);
  const nearKey = R.keyOf(nearShow), nearStart = R.startOf(nearShow);
  const fakeNow = nearStart - 30 * 60e3;
  const waitDocs = [
    { _id: 'd-removed', openid: 'u-removed', kind: 'show', key: nearKey, film: nearShow.id, start: nearStart, env: 'release', state: 'wait' },
    { _id: 'd-kept', openid: 'u-kept', kind: 'show', key: nearKey, film: nearShow.id, start: nearStart, env: 'release', state: 'wait' },
    { _id: 'd-noplan', openid: 'u-noplan', kind: 'show', key: nearKey, film: nearShow.id, start: nearStart, env: 'release', state: 'wait' }
  ];
  const plansByUser = { 'u-removed': { keys: [] }, 'u-kept': { keys: [nearKey] } };
  const remDb = {
    command: { set: x => x, in: arr => ({ $in: arr }) },
    collection: colName => ({
      doc: id => ({
        get: async () => {
          if (colName === 'cache' && id === 'site') return { data: { at: fakeNow, json: JSON.stringify(data) } };
          if (colName === 'plans') { if (plansByUser[id]) return { data: plansByUser[id] }; throw new Error('not exist'); }
          return { data: null };
        },
        update: async u => { docUpdates.push({ colName, id, data: u.data }); }
      }),
      where: q => ({
        skip: () => ({ limit: () => ({ get: async () => ({ data: waitDocs }) }) }),
        update: async u => { cancelQueries.push({ colName, q, data: u.data }); }
      })
    })
  };
  const remCfMod = { exports: {} };
  const FakeDate = class extends Date { constructor(...a) { super(...(a.length ? a : [fakeNow])); } static now() { return fakeNow; } };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'cloudfunctions/remind/index.js'), 'utf8'), {
    Date: FakeDate,
    process,
    console: { log() {}, warn() {} },
    require: n => n === 'wx-server-sdk' ? {
      init() {},
      database: () => remDb,
      getWXContext: () => ({ OPENID: 'u-kept' }),
      openapi: { subscribeMessage: { getTemplateList: async () => ({ data: [] }), send: async p => { sentMsgs.push(p); } } }
    } : n === './rules.js' ? R : require(n),
    module: remCfMod, exports: remCfMod.exports
  });
  const tickRes = await remCfMod.exports.main({ Type: 'Timer' });
  assert.strictEqual(tickRes.ok, true);
  assert.strictEqual(tickRes.sent, 2, 'only kept and no-plan users receive reminders, removed user is skipped');
  assert.deepStrictEqual(plain(sentMsgs.map(m => m.touser)), ['u-kept', 'u-noplan']);
  assert.deepStrictEqual(plain(docUpdates.find(u => u.id === 'd-removed').data), { state: 'cancel' });

  await remCfMod.exports.main({ action: 'cancel', kind: 'show', keys: ['k1', 'k2'] });
  assert.deepStrictEqual(plain(cancelQueries[0].q), { openid: 'u-kept', kind: 'show', state: 'wait', key: { $in: ['k1', 'k2'] } });

  console.log('check-remind ok · ' + n + ' screenings (incl. cancel reliability & server guards)');
})().catch(e => { console.error(e); process.exitCode = 1; });
