// 小程序独立影片页与专题页冷启动（新用户扫码/点分享卡片首次进入）：
// 内置包 data.js 仅含常设专题（minimal: 1），云端片库未返回前应显示加载中，不误报「没有找到这部影片」，
// 云端到达后自动渲染（含 32 字符 scene 前缀和往期影片二阶段补齐），失败或超时后提供重试。
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const root = path.join(__dirname, '..');
const readMp = p => fs.readFileSync(path.join(root, 'miniprogram', p), 'utf8');
const fullData = require('./full-data.js');
const minimalData = require('../miniprogram/data/data.js');

assert.equal(minimalData.minimal, 1, 'built-in data.js is minimal fallback');

function createHarness(pageFile, initGD) {
  const waiters = [], toasts = [], reads = [], tabs = [], timers = new Map();
  let nextTimer = 1, remoteCalls = 0, navTitle = '';
  const app = {
    globalData: Object.assign({ data: minimalData, source: 'local', full: false, loading: true, loadErr: false }, initGD),
    onData(fn) { waiters.push(fn); return () => { const i = waiters.indexOf(fn); if (i >= 0) waiters.splice(i, 1); }; },
    loadRemote() {
      remoteCalls++;
      this.globalData.loadErr = false;
      if (this.globalData.source === 'local' || !this.globalData.full) {
        this.globalData.loading = true;
        waiters.slice().forEach(fn => fn(this.globalData.data));
      }
    },
    ensureDetail() { return null; }
  };
  const wx = {
    cloud: { init() {}, callFunction() { return Promise.resolve({ result: {} }); } },
    showToast(o) { toasts.push(o); },
    setNavigationBarTitle(o) { navTitle = o.title; },
    switchTab(o) { tabs.push(o.url); },
    getStorageSync() { return ''; },
    setStorageSync() {},
    removeStorageSync() {},
    getSystemInfoSync() { return { language: 'zh_CN', theme: 'light', windowWidth: 375, windowHeight: 700, pixelRatio: 2 }; }
  };
  const setTimeoutFake = (fn, ms) => { const id = nextTimer++; timers.set(id, { fn, ms }); return id; };
  const clearTimeoutFake = id => { timers.delete(id); };
  let def;
  const dir = path.dirname(path.join(root, 'miniprogram', pageFile));
  vm.runInNewContext(readMp(pageFile), {
    Page: p => { def = p; },
    getApp: () => app,
    getCurrentPages: () => [{}],
    console,
    setTimeout: setTimeoutFake,
    clearTimeout: clearTimeoutFake,
    wx,
    require: n => {
      if (n.endsWith('/community.js')) return {
        subscribe: () => () => {},
        read: ids => { reads.push(ids.slice()); return Promise.resolve(); },
        model: () => ({ connected: false, count: 0 }),
        withdraw() {}
      };
      if (n.endsWith('/tkimg.js')) return { local: () => Promise.resolve('') };
      if (n.endsWith('/remind.js')) return { ask() {}, cancel() {}, has() { return false; }, hasWant() { return false; }, refresh() {}, syncTmpl() {}, tmpl() { return ''; } };
      if (n.endsWith('/stats.js')) return { stat() {}, flush() {} };
      if (n.endsWith('/hometip.js')) return { show() {}, home() {}, close() {} };
      return require(path.join(dir, n));
    }
  });
  const page = Object.assign({}, def, {
    data: JSON.parse(JSON.stringify(def.data)),
    setData(o) { Object.assign(this.data, o); }
  });
  if (typeof page.buildMine === 'function') page.buildMine = () => {};
  if (typeof page.fitHero === 'function') page.fitHero = () => {};
  const emitData = patch => {
    Object.assign(app.globalData, patch);
    waiters.slice().forEach(fn => fn(app.globalData.data));
  };
  const fireTimers = () => {
    const list = [...timers.entries()];
    timers.clear();
    list.forEach(([, t]) => t.fn());
  };
  return { app, page, emitData, fireTimers, toasts, reads, tabs, timers, getRemoteCalls: () => remoteCalls, getNavTitle: () => navTitle };
}

// Pick a real non-minimal active film, a long-id (>32 char) film, and a past film
const minIds = new Set((minimalData.films || []).map(f => f.id));
const minProgs = new Set((minimalData.programmes || []).map(p => p.id));
const activeFilm = fullData.films.find(f => f.prog === 'cinema-2026' && !minIds.has(f.id));
assert(activeFilm, 'cinema-2026 has a film outside minimal fallback');
const longFilm = fullData.films.find(f => f.id.length > 32 && !minIds.has(f.id));
assert(longFilm, 'catalogue has a >32-char film id for QR scene prefix test');
const pastProg = fullData.programmes.find(p => !minProgs.has(p.id) && p.id !== 'cinema-2026' && fullData.films.some(f => f.prog === p.id && !f.ev && !f.screeningParts));
assert(pastProg, 'catalogue has a second non-minimal programme');
const pastFilm = fullData.films.find(f => f.prog === pastProg.id && !f.ev && !f.screeningParts);
assert(pastFilm, 'second programme has a film');

// Partial stage-1 snapshot: contains cinema-2026 + longFilm, excludes pastProg/pastFilm
const stage1Data = Object.assign({}, fullData, {
  programmes: fullData.programmes.filter(p => p.id !== pastProg.id),
  films: fullData.films.filter(f => f.id !== pastFilm.id && f.prog !== pastProg.id)
});

// 1. 新用户冷启动直接打开当期院线影片：先加载中且不弹「没有找到」，云端返回后渲染
{
  const h = createHarness('pages/film/film.js');
  h.page.onLoad({ id: activeFilm.id });
  assert.equal(h.page.data.filmState, 'loading', 'new user sees loading state');
  assert.equal(h.page.data.f, null);
  assert.equal(h.toasts.length, 0, 'no false "film not found" toast during cold start');
  assert.equal(h.reads.length, 0, 'community read waits until film resolves');
  assert.ok(h.timers.size >= 1, 'fallback timeout armed');

  h.emitData({ data: stage1Data, source: 'cloud', full: false, loading: false, loadErr: false });
  assert.equal(h.page.data.filmState, '', 'loading clears once film renders');
  assert.equal(h.page.data.f.id, activeFilm.id);
  assert.equal(h.timers.size, 0, 'timeout cleared once film renders');
  assert.deepEqual(h.reads, [[activeFilm.id]], 'community read fires once with resolved film id');
  h.page.onUnload();
}

// 2. 新用户直接打开往期影片：一阶段（full: false）仍保持加载中，二阶段（full: true）到达后渲染
{
  const h = createHarness('pages/film/film.js');
  h.page.onLoad({ id: pastFilm.id });
  assert.equal(h.page.data.filmState, 'loading');
  h.emitData({ data: stage1Data, source: 'cloud', full: false, loading: false, loadErr: false });
  assert.equal(h.page.data.filmState, 'loading', 'still loading while background pages are pending');
  assert.equal(h.toasts.length, 0);

  h.emitData({ data: fullData, source: 'cloud', full: true, loading: false, loadErr: false });
  assert.equal(h.page.data.filmState, '');
  assert.equal(h.page.data.f.id, pastFilm.id);
  h.page.onUnload();
}

// 3. 超过 32 字符的影片 ID 通过小程序码 scene 截断进入：冷启动后匹配完整 ID 并用完整 ID 拉社区评分
{
  const h = createHarness('pages/film/film.js');
  const scenePrefix = longFilm.id.slice(0, 32);
  h.page.onLoad({ scene: encodeURIComponent(scenePrefix) });
  assert.equal(h.page.data.filmState, 'loading');
  assert.equal(h.reads.length, 0);

  h.emitData({ data: fullData, source: 'cloud', full: true, loading: false, loadErr: false });
  assert.equal(h.page.id, longFilm.id, '32-char scene prefix resolves to full id');
  assert.equal(h.page.data.f.id, longFilm.id);
  assert.deepEqual(h.reads, [[longFilm.id]], 'community read uses full resolved id');
  h.page.onUnload();
}

// 4. 云端加载失败 -> 显示失败态 -> 点重试恢复加载中 -> 超时转失败态；全量加载后确实不存在 -> 显示未找到
{
  const h = createHarness('pages/film/film.js');
  h.page.onLoad({ id: activeFilm.id });
  h.emitData({ loading: false, loadErr: true });
  assert.equal(h.page.data.filmState, 'error', 'shows error card on cloud failure');
  assert.equal(h.toasts.length, 0);

  h.page.retryLoad();
  assert.equal(h.getRemoteCalls(), 1, 'retryLoad triggers app.loadRemote');
  assert.equal(h.page.data.filmState, 'loading');

  h.fireTimers();
  assert.equal(h.page.data.filmState, 'error', '15s timeout exits loading state cleanly');
  h.page.toFilms();
  assert.deepEqual(h.tabs, ['/pages/films/films']);
  h.page.onUnload();

  const h2 = createHarness('pages/film/film.js');
  h2.page.onLoad({ id: 'definitely-not-a-real-film-id-2099' });
  assert.equal(h2.page.data.filmState, 'loading');
  h2.emitData({ data: fullData, source: 'cloud', full: true, loading: false, loadErr: false });
  assert.equal(h2.page.data.filmState, 'none', 'shows not-found card once full cloud data loaded');
  h2.page.onUnload();
}

// 5. 老用户持昨日缓存（source: local, full: true）打开今天刚新增的新片链接：等待云端同步后渲染
{
  const staleCache = Object.assign({}, fullData, { films: fullData.films.filter(f => f.id !== activeFilm.id) });
  const h = createHarness('pages/film/film.js', { data: staleCache, source: 'local', full: true, loading: false, loadErr: false });
  h.page.onLoad({ id: activeFilm.id });
  assert.equal(h.page.data.filmState, 'loading', 'stale-cache user waits for cloud sync for brand-new film');
  h.emitData({ data: fullData, source: 'cloud', full: true, loading: false, loadErr: false });
  assert.equal(h.page.data.filmState, '');
  assert.equal(h.page.data.f.id, activeFilm.id);
  h.page.onUnload();
}

// 6. 独立专题页冷启动（如扫码进入 cinema-2026）：不再白屏，云端到达后自动渲染，失败可重试
{
  const h = createHarness('pages/programme/programme.js');
  h.page.onLoad({ id: 'cinema-2026' });
  assert.equal(h.page.data.progState, 'loading', 'new user on programme page sees loading card instead of blank');
  assert.equal(h.page.data.p, null);

  h.emitData({ loading: false, loadErr: true });
  assert.equal(h.page.data.progState, 'error');
  h.page.retryLoad();
  assert.equal(h.getRemoteCalls(), 1);
  assert.equal(h.page.data.progState, 'loading');

  h.emitData({ data: fullData, source: 'cloud', full: true, loading: false, loadErr: false });
  assert.equal(h.page.data.progState, '');
  assert.equal(h.page.data.p.id, 'cinema-2026');
  h.page.toProgrammes();
  assert.deepEqual(h.tabs, ['/pages/programmes/programmes']);
  h.page.onUnload();

  const h2 = createHarness('pages/programme/programme.js');
  h2.page.onLoad({ id: 'no-such-programme-2099' });
  h2.emitData({ data: fullData, source: 'cloud', full: true, loading: false, loadErr: false });
  assert.equal(h2.page.data.progState, 'none');
  h2.page.onUnload();
}

// 7. WXML 包含三种状态视图与重试绑定
const filmWxml = readMp('pages/film/film.wxml');
const progWxml = readMp('pages/programme/programme.wxml');
assert.match(filmWxml, /filmState === 'loading'/);
assert.match(filmWxml, /filmState === 'error'/);
assert.match(filmWxml, /filmState === 'none'/);
assert.match(filmWxml, /bindtap="retryLoad"/);
assert.match(progWxml, /progState === 'loading'/);
assert.match(progWxml, /progState === 'error'/);
assert.match(progWxml, /progState === 'none'/);
assert.match(progWxml, /bindtap="retryLoad"/);

console.log('PASS: mini-program standalone film & programme cold-start loading, two-stage wait, 32-char scene prefix, stale-cache sync, error retry & not-found states.');
