const Screenings0 = require('./utils/screenings.js');
// 影片 reg 不在地区表里时（如录入成 intl），颜色为空，影片页「加入排片」按钮和头像会变成白底白字；与网站 normalizeFilm 一样归入「其他」（2026-12-06 棕榈泉专题）
const regFix = d => { const R = d && d.reg; if (R) (d.films || []).forEach(f => { if (!R[f.reg]) { R.ot = R.ot || { n: '其他', c: '#5f6b73' }; f.reg = 'ot'; } }); return d; };
const Screenings = Object.assign({}, Screenings0, { apply: d => regFix(Screenings0.apply(d)) });
// 场次按日期、开场时间排好：往期专题沿用旧数据再拼上当期场次时顺序会乱，排片页日期条就会出现 18…29 之后才是 21、22
const showSortKey = s => { const U = require('./utils/util.js'), [m, d] = String(s.d).split('/').map(Number); return U.year(s.d, s.year) * 1e6 + m * 1e4 + d * 100 + U.toMin(s.t) / 1e4; };
const sortShows = list => list.sort((a, b) => showSortKey(a) - showSortKey(b));
const DataCache = require('./utils/datacache.js');
const Scale = require('./utils/catalog-scale.js');
// 启动数据：安装包里的兜底数据（只含进行中 / 即将开始的专题）；本机有更新的缓存（上次联网取到的完整片目）时优先用缓存
const BUNDLED = require('./data/data.js');
let CACHED = false;
const LOCAL = Screenings.apply((() => { const c = DataCache.load(BUNDLED); CACHED = !!c; return c ? Object.assign({}, BUNDLED, c, { reg: BUNDLED.reg, minimal: 0 }) : BUNDLED; })());
sortShows(LOCAL.shows); // 安装包兜底数据按专题文件顺序排列，启动时与联网数据一样按日期时间排序（影片页场次依赖此顺序）
const plan = require('./utils/plan.js');
const watched = require('./utils/watched.js');
const I = require('./utils/i18n.js');
// 院线片上映满 30 天且没有待映场次时自动按已下映处理（utils/util.js 的 markAutoEnded）
const withEnded = d => require('./utils/util.js').markAutoEnded(d);
const community=require('./utils/community.js');
const sync = require('./utils/sync.js');
const CFG = require('./utils/cfg.js');

// 每个页面自动绑定云端配置（页面根节点 page-meta 用 ps 设置 --r 缩放，notice 为公告）
const _Page = Page;
try { Page = function (o) {
  const on = o.onLoad, off = o.onUnload, sh = o.onShow;
  try { CFG.reg(o); } catch (e) { } // 第一帧就按当前外观画（见 cfg.js 的 first）
  o.onLoad = function (q) { try { CFG.bind(this); CFG.chrome(); } catch (e) { } return on && on.call(this, q); }; // 原生栏在 onLoad 就按当前外观改，不等 onShow，减少新页面先露出系统浅色的时间
  o.onShow = function () { try { CFG.chrome(); } catch (e) { } return sh && sh.apply(this, arguments); }; // 每次显示按当前外观重设原生导航栏/标签栏
  o.onUnload = function () { try { this.__cfgOff && this.__cfgOff(); } catch (e) { } return off && off.call(this); };
  return _Page(o);
}; } catch (e) { }

App({
  onShow(o) { plan.flushPending(); try { require('./utils/remind.js').syncTmpl(); } catch (e) { } try { require('./utils/addtip.js').scene(o && o.scene); } catch (e) { } }, // 从「我的小程序」打开说明已添加（utils/addtip.js）
  onHide() { try { require('./utils/stats.js').flush(); } catch (e) { } },
  // full：片库是否完整（本机缓存是往期专题补齐后才写的；往期专题补齐后置为 true）。典藏票根的封版与满贯只在完整时判断
  globalData: { data: LOCAL, source: 'local', raw: LOCAL, full: CACHED, guide: null, loading: !CACHED, loadErr: false },
  // 使用手册：getData 返回网站 data/guide.json（改手册不用重新上传小程序），存本机 sk-guide-v1 供下次离线打开；都没有时用分包里的兜底
  setGuide(g) { if (!g || !Array.isArray(g.chapters) || !g.chapters.length) return; this.globalData.guide = g; try { wx.setStorageSync('sk-guide-v1', g); } catch (e) { } },
  guideLatest() { const g = this.globalData.guide; return g && Array.isArray(g.news) ? g.news.filter(n => n && n.d && n.only !== 'web').reduce((m, n) => (n.d > m ? n.d : m), '') : ''; },
  _waiters: [],

  onLaunch() {
    try { const g = wx.getStorageSync('sk-guide-v1'); if (g && g.chapters) this.globalData.guide = g; } catch (e) { }
    I.init(); if (I.isEn() && LOCAL.scaleEN) I.setEN(LOCAL.scaleEN); this.globalData.data = withEnded(I.localize(LOCAL)); this.chrome();
    try { require('./utils/addtip.js').launch(); } catch (e) { } // 记启动次数，第 2 次启动起才提示「添加到我的小程序」
    try { require('./utils/update.js').check(wx, I.tr); } catch (e) { } // 新版本下载好后提示重启（utils/update.js）
    // 场次变更：个人排片一变就记下各场次的影片与时间（utils/planchange.js），之后数据里找不到时才能提示
    try { const PC = require('./utils/planchange.js'), P = require('./utils/plan.js'); P.onChange(() => PC.track(this.globalData.data)); PC.track(this.globalData.data); } catch (e) { } try { watched.migrate(LOCAL.aliases); } catch (e) { }
    if (wx.cloud) {
      wx.cloud.init({ env: 'cloud1-d9gvudh6vc59007ac', traceUser: true });
      this.loadRemote();
      plan.syncFromCloud();
      watched.syncFromCloud();
      sync.init();community.init();sync.onStatus(()=>{if(sync.status.state==='ok'){community.changed();community.flush();}});
    } else {
      this.globalData.loading = false;
    }
  },

  // 优先使用云数据库中的排片；为空或失败时使用内置数据
  loadRemote(force, noRefresh) {
    if (force) { // 强制刷新云端缓存（只刷新、返回很小），完成后再用普通请求读取，不再循环刷新
      wx.cloud.callFunction({ name: 'getData', data: { refresh: true, quiet: true } }).then(() => this.loadRemote(false, true)).catch(() => {});
      return;
    }
    this.globalData.loadErr = false;
    if (this.globalData.source === 'local' || !this.globalData.full) {
      this.globalData.loading = true;
      this._waiters.forEach(fn => fn(this.globalData.data));
    }
    const lang = I.isEn() ? 'en' : 'zh';
    const token = this._scaleToken = (this._scaleToken || 0) + 1;
    this.loadScale(lang, token).then(ok => {
      if (!ok && this._scaleToken === token) this.loadLegacy(lang, noRefresh);
    }).catch(() => { if (this._scaleToken === token) this.loadLegacy(lang, noRefresh); });
  },

  // Old cloud deployment and old static site remain usable during a staged rollout.
  loadLegacy(lang, noRefresh) {
    this._scaleVersion = ''; this._detailReq = {};
    const fail = () => {
      if (this.globalData.source === 'local' || !this.globalData.full) {
        this.globalData.loading = false; this.globalData.loadErr = true;
        this._waiters.forEach(fn => fn(this.globalData.data));
      }
    };
    // v2：首屏只要当期专题、不带长文；中文界面不要英文层（详见 cloudfunctions/getData 的 v2 说明）。云函数还没重新部署时返回旧格式，照旧处理。
    wx.cloud.callFunction({ name: 'getData', data: { v: 2, lang } }).then(res => {
      const r = res.result || {};
      if (r.guide) this.setGuide(r.guide);
      if (r.v2) { if (r.config) CFG.set(r.config); if (r.films && r.films.length && r.shows && r.shows.length) { this.applyV2(r, lang); return; } fail(); return; }
      // 云端缓存超过 3 分钟：再单独请求一次强制刷新（失败不影响当前数据）
      if (!noRefresh && r.source === 'cache' && r.cachedAt && Date.now() - r.cachedAt > 180000) setTimeout(() => this.loadRemote(true), 300);
      if (r.config) CFG.set(r.config);
      if (r.films && r.films.length && r.shows && r.shows.length) {
        if (r.en) I.setEN(r.en);
        this.globalData.raw = Screenings.apply(Object.assign({}, LOCAL, r, { reg: LOCAL.reg, scaleVersion:'',scaleEN:null }));
        this.globalData.data = withEnded(I.localize(this.globalData.raw));
        this.globalData.source = 'cloud';
        this.globalData.full = true;
        this.globalData.loading = false;
        this.globalData.loadErr = false;
        DataCache.save(r);
        try { require('./utils/planchange.js').track(this.globalData.data); } catch (e) { }
        try { watched.migrate(this.globalData.raw.aliases); } catch (e) { }
        this._waiters.forEach(fn => fn(this.globalData.data));
        if (r.lean && r.detailParts) this.loadDetail(r.detailParts, r.en);
      } else { fail(); }
    }).catch(fail);
  },

  // V3: first load the metadata and current catalogue, then fill the compact historical index.
  // All details are on demand; a complete unchanged file cache needs only the manifest request.
  async loadScale(lang, token) {
    const request = data => wx.cloud.callFunction({name:'getData',data:Object.assign({lang},data)}).then(r=>r.result||{});
    let m;
    try { m = await request({v:3,kind:'manifest'}); } catch(e) { return false; }
    if (!Scale.validManifest(m)) return false;
    if (this._scaleToken !== token) return true;
    const prev = this.globalData.raw || LOCAL;
    // 导演人物表（people）是 2026-12-12 起随清单下发的：旧版代码存的本机缓存版本号相同但没有人物表（或为空数组）时，照常重新读一遍
    if (this.globalData.full && prev.scaleVersion===m.version && prev.scaleLang===lang && Array.isArray(prev.people) && prev.people.length > 0) {
      this._scaleVersion=m.version; this._enLang=lang;
      if(lang==='en'&&prev.scaleEN){this._en=prev.scaleEN;I.setEN(this._en);}
      if(prev.guide)this.setGuide(prev.guide); if(prev.config)CFG.set(prev.config);
      this.globalData.source='cloud';
      this.globalData.loading=false; this.globalData.loadErr=false;
      this.globalData.data=withEnded(I.localize(prev));
      this._waiters.forEach(fn=>fn(this.globalData.data));
      return true;
    }
    const d = Scale.empty();
    await Scale.readPhase(m,'meta',0,m.metaPages,request,rows=>Scale.addMeta(d,rows));
    await Scale.readPhase(m,'page',0,m.initialPages,request,rows=>Scale.addPage(d,rows));
    if(this._scaleToken!==token)return true;
    const act=new Set(m.active), known=new Set(d.programmes.map(p=>p.id));
    const current=new Map((prev.films||[]).filter(f=>known.has(f.prog)&&!act.has(f.prog)&&!Object.prototype.hasOwnProperty.call(d.aliases,f.id)).map(f=>[f.id,f]));
    d.films.forEach(f=>current.set(f.id,f));
    const oldShows=(prev.shows||[]).filter(s=>known.has(s.p)&&!act.has(s.p));
    const apply=(complete,films,shows)=>{
      if(this._scaleToken!==token)return;
      // A previous index can contain an older version of the film. Never mark a partial snapshot as cache-complete.
      this._scaleVersion=m.version; this._detailReq={}; this._enLang=lang;
      const en = lang==='en' ? { ...d.en, films:{...d.en.films} } : null;
      this._en=en;
      if(en)I.setEN(en);
      const raw = Screenings.apply(Object.assign({},LOCAL,d,{en:undefined,films,shows:sortShows(shows.slice()),reg:LOCAL.reg,
        scaleVersion:complete?m.version:'',scaleLang:lang,scaleEN:en}));
      this.globalData.raw=raw; this.globalData.data=withEnded(I.localize(raw));this.globalData.source='cloud';this.globalData.full=complete;this.globalData.loading=false;this.globalData.loadErr=false;
      if(d.guide)this.setGuide(d.guide); if(d.config)CFG.set(d.config);
      try{watched.migrate(raw.aliases);}catch(e){}
      if(complete){
        DataCache.save(raw);
        try{require('./utils/planchange.js').track(this.globalData.data);}catch(e){}
      }
      this._waiters.forEach(fn=>fn(this.globalData.data));
    };
    if(m.initialPages===m.pageCount){
      if(!Scale.complete(m,d))return false;
      apply(true,d.films,d.shows);return true;
    }
    apply(false,[...current.values()],oldShows.concat(d.shows));
    // Background pages contain search/list fields only, not synopses or director essays.
    Scale.readPhase(m,'page',m.initialPages,m.pageCount,request,rows=>Scale.addPage(d,rows)).then(()=>{
      if(this._scaleToken===token){
        if(Scale.complete(m,d))apply(true,d.films,d.shows);
        else if(!this.globalData.full){this.globalData.loadErr=true;this._waiters.forEach(fn=>fn(this.globalData.data));}
      }
    }).catch(()=>{
      if(this._scaleToken===token&&!this.globalData.full){this.globalData.loadErr=true;this._waiters.forEach(fn=>fn(this.globalData.data));}
    }); // Keep the last good cache; retry on next launch.
    return true;
  },

  // v2 首屏：把当期专题的影片与场次叠加到已有数据上（往期专题先沿用本机缓存 / 上次的数据），再在后台逐个补齐往期专题，最后取长文
  applyV2(r, lang) {
    if (!(r.films && r.films.length && r.shows && r.shows.length)) return;
    this.globalData.loading = false; this.globalData.loadErr = false;
    const prev = this.globalData.raw || LOCAL, act = new Set(r.active || []);
    // 本机缓存里的旧影片：已改名合并的旧 id（aliases 的键）和当期专题里已被删掉的影片都不再沿用，否则同一部片会在专题里出现两次
    const gone = new Set(Object.keys(r.aliases || prev.aliases || {})), fresh = new Set(r.films.map(f => f.id));
    const byId = new Map((prev.films || []).filter(f => !gone.has(f.id) && !(act.has(f.prog) && !fresh.has(f.id))).map(f => [f.id, f]));
    r.films.forEach(f => byId.set(f.id, f));
    const known = new Set((r.active || []).concat(r.past || []));
    const shows = sortShows((prev.shows || []).filter(s => !act.has(s.p) && known.has(s.p)).concat(r.shows)); // 往期专题的场次先沿用旧数据，已删除的专题不再保留
    if (r.en) { this._en = r.en; I.setEN(r.en); }
    this._enLang = r.en ? 'en' : (this._enLang || '');
    const base = Object.assign({}, LOCAL, r,{scaleVersion:'',scaleEN:null}); delete base.en;
    this.globalData.raw = Screenings.apply(Object.assign(base, { films: [...byId.values()], shows, reg: LOCAL.reg }));
    this.globalData.data = withEnded(I.localize(this.globalData.raw));
    this.globalData.source = 'cloud';
    try { require('./utils/planchange.js').track(this.globalData.data); } catch (e) { }
    try { watched.migrate(this.globalData.raw.aliases); } catch (e) { }
    this._waiters.forEach(fn => fn(this.globalData.data));
    if (r.detailParts) this.loadDetail(r.detailParts, this._en, lang); // 长文和往期专题同时取（合并时按 id 找当前影片，往期专题换成新对象也不丢）
    this.loadPast(r.past || [], lang).then(() => {
      DataCache.save(this.globalData.raw); // 往期专题补齐后再存本机缓存，避免把不完整的数据存进去
    });
  },
  // 往期专题：每次取一个专题（单个专题远小于云函数返回上限），两个一组并行
  loadPast(ids, lang) {
    if (!ids.length) { this.globalData.full = true; this._waiters.forEach(fn => fn(this.globalData.data)); return Promise.resolve(); }
    const raw = this.globalData.raw;
    const one = id => wx.cloud.callFunction({ name: 'getData', data: { v: 2, prog: id, lang } }).then(res => {
      const r = res.result || {}; if (!r.ok || !r.films) return;
      const fresh = new Set(r.films.map(f => f.id)), gone = new Set(Object.keys(raw.aliases || {})); // 该专题里已删除 / 已改名的旧影片不再沿用
      const byId = new Map(raw.films.filter(f => !gone.has(f.id) && !(f.prog === id && !fresh.has(f.id))).map(f => [f.id, f])); r.films.forEach(f => byId.set(f.id, Object.assign({}, byId.get(f.id) || {}, f)));
      raw.films = [...byId.values()];
      raw.shows = sortShows(raw.shows.filter(s => s.p !== id).concat(Screenings.apply({ films: raw.films, shows: r.shows }).shows));
      if (this._en && r.e) Object.assign(this._en.films || (this._en.films = {}), r.e);
    }).catch(() => {});
    return (async () => {
      for (let i = 0; i < ids.length; i += 2) await Promise.all([one(ids[i]), ids[i + 1] ? one(ids[i + 1]) : null]);
      if (this._en) I.setEN(this._en);
      this.globalData.data = withEnded(I.localize(raw));
      this.globalData.full = true;
      try { require('./utils/planchange.js').track(this.globalData.data); } catch (e) { } // 往期专题换成最新数据后再核对一次场次变更
      this._waiters.forEach(fn => fn(this.globalData.data));
    })();
  },

  // 剧情简介、影人介绍、获奖等长文字段分段取回（云函数单次返回有大小上限），取到一段合并一段
  // 合并时按 id 找当前的影片对象（往期专题补齐时会换成新对象）；失败的分段再试一次
  loadDetail(n, en, lang) {
    const raw = this.globalData.raw;
    let done = 0;
    const merge = r => { this.mergeDetail(raw, r.d, en, r.e); };
    const refresh = () => { if (this.globalData.raw !== raw) return; if (en) I.setEN(en); this.globalData.data = withEnded(I.localize(raw)); this._waiters.forEach(fn => fn(this.globalData.data)); };
    const call = i => wx.cloud.callFunction({ name: 'getData', data: lang ? { v: 2, part: i, lang } : { part: i } }).then(res => res.result || {});
    const one = i => call(i).catch(() => call(i)).then(r => { if (r && r.ok) { merge(r); if (++done % 2 === 0) refresh(); } }).catch(() => {});
    (async () => { for (let i = 0; i < n; i += 2) await Promise.all([one(i), i + 1 < n ? one(i + 1) : null]); refresh(); })();
  },
  mergeDetail(raw, d, en, e) {
    const byId = {}; (raw.films || []).forEach(f => { byId[f.id] = f; });
    Object.keys(d || {}).forEach(id => { if (byId[id]) { Object.assign(byId[id], d[id]); byId[id]._full = 1; } });
    const ef = en && en.films; if (ef) Object.keys(e || {}).forEach(id => { ef[id] = Object.assign(ef[id] || {}, e[id]); });
  },
  // 影片页打开时：这部片的长文还没取到，就单独取一次（云函数还没重新部署时取不到，照旧等分段）。不需要取时返回 null
  ensureDetail(id) {
    const raw = this.globalData.raw, f = raw && (raw.films || []).find(x => x.id === id);
    const lang = I.isEn() ? 'en' : 'zh', en = this._en,version=this._scaleVersion;
    if (!f || this.globalData.source !== 'cloud' || (version ? (f._full && (lang==='zh'||f._fullLang==='en')) : (f._full || f.syn || f.bio || f.st))) return null;
    this._detailReq = this._detailReq || {};
    const key=id+'|'+lang;if(this._detailReq[key])return this._detailReq[key];
    const call = data => wx.cloud.callFunction({ name: 'getData', data }).then(res => res.result || {});
    const ok = r => r && r.ok && r.film === id;
    // v3 取不到（网站部署后旧版本目录已删除、或旧版 getData 云函数）时退回 v2 单片长文（读云端缓存），并在后台重新读清单换成新版本（2026-12-08）
    const fetch = version
      ? call({v:3,kind:'film',version,film:id,lang}).catch(() => ({})).then(r => {
          const stale = () => { if (!this._scaleStaleAt || Date.now() - this._scaleStaleAt > 60000) { this._scaleStaleAt = Date.now(); this.loadRemote(); } };
          if (ok(r)) { if (r.version && r.version !== version) stale(); return r; }
          stale();
          return call({v:2,film:id,lang});
        })
      : call({v:2,film:id,lang});
    const p = fetch.then(r => {
      if (!ok(r)) return false;
      this.mergeDetail(raw, { [id]: r.d || {} }, en, r.e ? { [id]: r.e } : null);
      const loaded=raw.films.find(x=>x.id===id);if(loaded&&version)loaded._fullLang=lang;
      if (this.globalData.raw === raw) { if (en) I.setEN(en); this.globalData.data = withEnded(I.localize(raw)); this._waiters.forEach(fn => fn(this.globalData.data)); }
      return true;
    }).catch(() => false).then(ok => { if (!ok && this._detailReq[key]===p) delete this._detailReq[key]; return ok; });
    this._detailReq[key] = p;
    return p;
  },

  // 底部标签栏是自定义组件（custom-tab-bar），切语言 reLaunch 后按新语言重建；这里保留空方法给旧调用
  chrome() { },
  // 切换中英文：记住选择，重新进入首页，所有页面按新语言重建
  switchLang() { I.set(I.isEn() ? 'zh' : 'en'); if (I.isEn() && this.globalData.source === 'cloud' && this._enLang !== 'en') this.loadRemote(); /* 中文首屏没带英文层：切到英文时取一次，期间用安装包里的英文 */ this.globalData.data = withEnded(I.localize(this.globalData.raw)); this.chrome(); const ps = getCurrentPages(), r = ps.length === 1 && ps[0].route; wx.reLaunch({ url: '/' + (/^pages\/(schedule|programmes|films|my)\//.test(r || '') ? r : 'pages/schedule/schedule') }); },

  // 页面订阅数据更新
  onData(fn) { this._waiters.push(fn); return () => { this._waiters = this._waiters.filter(f => f !== fn); }; }
});
