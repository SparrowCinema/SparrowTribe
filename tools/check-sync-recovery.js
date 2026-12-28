// 隔离微信存储、时钟边界和云调用。每次 launch 都重建模块，模拟杀进程后再启动。
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
function launch(storage, request) {
  const wx = {
    getStorageSync: k => storage[k],
    setStorageSync: (k, v) => { storage[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: k => { delete storage[k]; },
    cloud: { callFunction: ({ data }) => request(data) }
  };
  const empty = () => ({});
  const deps = {
    './watched.js': { touch() {}, photo: () => '', holder: () => '', all: empty, meta: empty },
    './archstore.js': { all: empty, release() {}, A: { filterPicks: v => v } },
    './remind.js': { cancel() {}, cancelShows() {} },
    './psync.js': require('../miniprogram/utils/psync.js'),
    './want.js': { all: empty }, './myposter.js': { all: empty }, './ticketstore.js': { snapshot: empty },
    './festival-journal.js': { all: empty }, './notes.js': { forCloud: empty }, './ticket-sketch.js': { artSnapshot: empty }
  };
  function read(name) {
    const module = { exports: {} };
    const src = fs.readFileSync(path.join(__dirname, '../miniprogram/utils', name + '.js'), 'utf8');
    vm.runInNewContext(src, { module, wx, require: k => deps[k], setTimeout, clearTimeout, console: { warn() {} } });
    return deps['./' + name + '.js'] = module.exports;
  }
  return { Q: read('cloudquota'), P: read('plan'), S: read('sync') };
}
const ok = { result: { ok: true, rev: 2 } };
const expiry = 'sk-cloud-quota-backoff-until', pending = 'sk-plan-pending-v1';
const code = c => 'SP-' + Array(6).fill(c.repeat(4)).join('-');
module.exports = async function checkRecovery() {
  const old = { code: code('A'), at: 42, wx: 1, rev: 9 };
  for (const failure of [new Error('-501003'), new Error('timeout'), { result: { ok: false, msg: 'rejected' } }]) {
    const db = { 'sk-sync': old, 'sk-sync-off': 1 }, calls = [];
    const { S } = launch(db, async d => {
      calls.push(d.action);
      if (failure instanceof Error) throw failure;
      return failure;
    });
    await assert.rejects(S.join(code('B')));
    assert.deepEqual(calls, ['bind']);
    assert.deepEqual(db['sk-sync'], old);
    assert.equal(db['sk-sync-off'], 1);
    assert.equal(S.status.state, 'error');
  }
  {
    const db = { 'sk-sync': old }, calls = [];
    const { S } = launch(db, async d => { calls.push([d.action, d.code]); return ok; });
    await S.join(code('B'));
    assert.deepEqual(calls, [['bind', code('B')], ['sync', code('B')]]);
    assert.equal(S.state().code, code('B'));
    assert.equal(S.status.state, 'ok');
  }
  {
    const db = { 'sk-plan-v1': ['show'], 'sk-sync-off': 1 }, calls = [];
    const request = async d => {
      calls.push(d);
      return d.action === 'get' ? { result: { keys: ['show'] } } : ok;
    };
    const first = launch(db, request);
    first.Q.noteQuotaError('-501003');
    first.P.remove('show');
    await launch(db, request).P.syncFromCloud();
    assert.equal(calls.length, 0);
    db[expiry] = Date.now() - 1;
    await launch(db, async () => { throw new Error('offline'); }).P.syncFromCloud();
    assert.equal(db[pending], 1);
    const next = launch(db, request);
    await next.P.syncFromCloud();
    assert.equal(next.P.get().size, 0);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].action, 'set');
    assert.deepEqual(calls[0].keys, []);
    assert.equal(db[pending], undefined);
    const fresh = launch({}, request);
    assert.equal(await fresh.P.syncFromCloud(), true);
    assert(fresh.P.get().has('show'), 'valid legacy restore still works');
  }
  {
    let finish;
    const db = {}, writes = [];
    const { P } = launch(db, d => {
      writes.push(d.keys);
      return writes.length === 1 ? new Promise(resolve => { finish = resolve; }) : Promise.resolve(ok);
    });
    P.add('a');
    const first = P.flushPending();
    await Promise.resolve();
    P.remove('a'); P.add('b');
    finish(ok);
    await first;
    await P.flushPending();
    assert.deepEqual(writes, [['a'], ['b']]);
    assert.equal(db[pending], undefined);
  }
  for (const action of ['get', 'sync']) {
    let finish;
    const { Q, S } = launch({ 'sk-sync': old }, () => new Promise(resolve => { finish = resolve; }));
    const before = action === 'get' ? Q.planGet() : S.sync();
    await Promise.resolve();
    Q.noteQuotaError('-501003');
    finish(ok);
    await before;
    assert(Q.inBackoff(), 'late ' + action + ' must not clear newer backoff');
    const manual = S.sync();
    await Promise.resolve();
    finish(ok);
    await manual;
    assert(!Q.inBackoff(), 'fresh manual sync clears backoff');
  }
  console.log('PASS: sync recovery, failed binds, pending empty plan, serialized saves and late responses');
};
