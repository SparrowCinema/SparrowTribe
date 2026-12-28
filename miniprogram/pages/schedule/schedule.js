const T = require('../../utils/totop.js');
const TB = require('../../utils/tabbar.js');
const U = require('../../utils/util.js');
const plan = require('../../utils/plan.js');
const I = require('../../utils/i18n.js');
const Lib = require('../../utils/library.js');
const Screenings = require('../../utils/screenings.js');
const Stats = require('../../utils/stats.js');
const Remind = require('../../utils/remind.js');
const TixCheck = require('../../utils/tickets.js');
const TC = require('../../utils/taste-compare.js');
const W = require('../../utils/watched.js');
const Growth = require('../../utils/growth.js');
const AT = require('../../utils/addtip.js');
const AE = require('../../utils/annual-entry.js');
const POST_DISMISS_KEY = 'sk-post-dismiss-v1';
const t = I.tr;
// 多选：pf / city / vf 是 'all' 或逗号连接的多个 id（同一筛选内为「或」）
const sl = Lib.list, sh = Lib.has;
const summ = (v, all, one, unit) => { const a = sl(v); return !a.length ? all : a.length === 1 ? one(a[0]) : t(a.length + ' ' + (I.isEn() && unit === '家影院' ? '家' : unit)); };
const app = getApp();
const PAD = 20; // 时刻表顶部留白（rpx）：第一个整点刻度也能居中压在格线上
// 时刻表密度（2026-12-01，与网站一致）：标准每分钟 3.4rpx（每小时约 204rpx，片名与版本标签都能完整显示）；
// 总览每分钟 2rpx、列更窄，色块只留开场时间与片名，一屏看更多影厅。选择记在本机 sk-tt-density
const DENS = { std: { K: 3.4, minH: 150, qaH: 60, col: 300 }, dense: { K: 2, minH: 80, qaH: 36, col: 200 } }; // col：影厅列宽（与 wxss 的 .col / .hcol 一致）

const vShort = v => (v.city ? t(v.city) + ' · ' : '') + (v.short || v.brand || v.name).replace(new RegExp('^(' + [v.city,t(v.city||'')].filter(Boolean).join('|') + ')\\s*[·・]?\\s*'), '');
const hShort = h => h.short || h.name;

Page({
  onPageScroll(e) { T.scroll(this, e); },
  toTop() { T.go(); },
  // 「标准 / 总览」切换（日期标题右侧，与网站一致）：切换后同一个影厅仍贴在左边、吸顶表头下方还是同一时刻（按影厅与时间定位）
  setDense(e) {
    const mode = e && e.currentTarget && e.currentTarget.dataset.mode, dense = mode ? mode === 'overview' : !this.data.dense;
    if (dense === this.data.dense) return;
    const apply = a => {
      this.setData({ dense }); try { wx.setStorageSync('sk-tt-density', dense ? 'overview' : 'standard'); } catch (err) { }
      this.build();
      if (!a) return;
      const c = this.ttCtx, nk = dense ? DENS.dense : DENS.std, left = a.solo ? 0 : Math.round((a.ci + a.fr) * nk.col * a.u);
      const ttLeft = left === this.data.ttLeft ? left + 0.5 : left; // 同值不会触发 scroll-view 重新定位
      this.setData({ ttLeft }, () => {
        if (a.tm == null || !c) { this._ttLast = { a, left: ttLeft, top: a.top }; return; }
        wx.createSelectorQuery().in(this).select('.tt').boundingClientRect().selectViewport().scrollOffset().exec(r => {
          if (!r || !r[0] || !r[1]) return;
          const want = a.ref - (PAD + (a.tm - c.S) * c.K) * a.u, top = Math.max(0, r[1].scrollTop + (r[0].top - want));
          this._ttLast = { a, left: ttLeft, top };
          wx.pageScrollTo({ scrollTop: top, duration: 0 });
        });
      });
    };
    wx.createSelectorQuery().in(this).select('.cols-scroll').scrollOffset().select('.col').boundingClientRect().select('.tt-hbar').boundingClientRect().select('.tt').boundingClientRect().selectViewport().scrollOffset().exec(r => {
      const [sv, col, hb, tt, vp] = r || [];
      if (!sv || !col || !hb || !tt || !vp || !this.ttCtx) return apply(null);
      const L = this._ttLast; // 滚到最右时靠后的影厅贴不到左边：没再滚动就来回切换时沿用上次的定位
      if (L && Math.abs(L.left - sv.scrollLeft) < 1 && Math.abs(L.top - vp.scrollTop) < 2) return apply(L.a);
      const ok = this.data.dense ? DENS.dense : DENS.std, u = col.width / ok.col, cw = col.width;
      const ci = Math.floor(sv.scrollLeft / cw + 1e-6), fr = Math.max(0, Math.min(1, (sv.scrollLeft - ci * cw) / cw));
      const ref = hb.bottom, c = this.ttCtx;
      apply({ u, ci, fr, solo: (this.data.cols || []).length === 1, ref, top: vp.scrollTop, tm: tt.top < ref ? c.S + ((ref - tt.top) / u - PAD) / c.K : null });
    });
  },
  setView(e){const view=e.currentTarget.dataset.view;this.setData({view});try{wx.setStorageSync('sk-schedule-view',view);}catch{}},
  data: {view:wx.getStorageSync('sk-schedule-view')||'gantt', dense:wx.getStorageSync('sk-tt-density')==='overview', ttHH:204, onlyMine: false, hideRestricted: false, onlyAccess: false, restN: 0, accN: 0, selectorType: '', selectorQuery: '', selectorRows: [], programmeName: '', cityName: '', city: 'all', cityIndex: 0, cities: [], venueQuery: '', venueName: '', pf: 'all', vf: 'all', day: '', days: [], nowLine: null, todayOpen: false, myToday: [], myTodayTitle: '', progs: [], vchips: [], venues: [], vOpen: false, cols: [], ticks: [], H: 0, dayList: [], legend: [], span: '', count: 0, dayTitle: '', empty: '', scrollInto: '' },

  onLoad(q) { try { const TB = require('../../utils/tabbar.js'); if (TB && TB.watch) TB.watch(this, ['selectorType']); } catch (e) { } /* 弹层打开时收起液态玻璃底栏 */
    let om = false, hr = false; try { om = !!wx.getStorageSync('sk-only-mine'); hr = !!wx.getStorageSync('sk-hide-restricted'); } catch (e) { }
    this.setData({ i: I.dict(), en: I.isEn(), onlyMine: om, hideRestricted: hr });
    wx.setNavigationBarTitle({ title: t('麻雀观影护照') }); // 标题只需设一次（标签页不销毁），放 onLoad 比 onShow 早，英文版少闪一下中文标题
    if (q && q.day) this.setData({ day: q.day });
    this.off1 = app.onData(() => this.build());
    this.off2 = plan.onChange(() => this.build());
    this.off3 = W.onChange(() => this.build());
    this.build();
  },
  onUnload() { this.off1 && this.off1(); this.off2 && this.off2(); this.off3 && this.off3(); this.stopTick(); AT.visible(this, false); AT.hide(this); },
  onHide() { this.stopTick(); AT.visible(this, false); AT.hide(this); },
  // 「添加到我的小程序」轻提示（utils/addtip.js）：点气泡收起这一次，点 × 以后不再出现
  addTipTap() { AT.hide(this); },
  addTipClose() { AT.close(this); },
  // 当前时间线：每 30 秒移动一次（跨天时整页重建）
  startTick() { this.stopTick(); this.timer = setInterval(() => this.tick(), 30000); },
  stopTick() { if (this.timer) { clearInterval(this.timer); this.timer = null; } },
  tick() {
    const c = this.ttCtx; if (!c) return;
    const p = U.TZ.nowParts(Date.now(), c.tz || U.TZ.DEFAULT_TZ);
    if (p.dayKey !== c.today) { this.build(); return; }
    this.setData({ nowLine: this.nowLineOf(c) });
  },
  nowLineOf(c) {
    if (!c.isToday) return null;
    const p = U.TZ.nowParts(Date.now(), c.tz || U.TZ.DEFAULT_TZ), m = p.min;
    return m >= c.S && m <= c.E ? { top: PAD + Math.round((m - c.S) * c.K), label: U.fmt(m) } : null;
  },
  onShow() { TB.select(this, 0); AT.visible(this, true); AT.show(this); Stats.stat('pv', 'schedule'); app.chrome(); try { require('../../utils/locate.js').locate(app.globalData.data, () => this.build()); } catch (e) { } this.startTick(); const j = app.globalData.jumpDay, jp = app.globalData.jumpProg; if (j) { app.globalData.jumpDay = ''; this.cityManual(); this.setData({ pf: 'all', vf: 'all', city: 'all', venueQuery: '', day: j }); } if (jp) { app.globalData.jumpProg = ''; this.cityManual(); this.setData({ pf: jp, vf: 'all', city: 'all', venueQuery: '', day: '' }); } if (j || jp || TB.stale(this)) this.build(); /* 刚建过就不重建，见 utils/tabbar.js 的 stale */ },
  onPullDownRefresh() { app.loadRemote(); setTimeout(() => { this.build(); wx.stopPullDownRefresh(); }, 600); },

  // 排片页城市（2026-12-01 起，与网站一致）：默认显示全部城市，不再自动只看所在城市；定位后所在城市的影院排最前（utils/util.js 的 index）。
  // 手动选择的城市记在本机 sk-city-pref，下次打开沿用；「重置筛选」清除。
  cityManual(save) { this.cityInit = true; if (save !== undefined) try { wx.setStorageSync('sk-city-pref', save); } catch (e) { } },
  cityDefault(data) {
    if (this.cityInit) return; this.cityInit = true;
    let p = ''; try { p = wx.getStorageSync('sk-city-pref') || ''; } catch (e) { }
    if (p) this.data.city = sl(p).filter(c => data.venues.some(v => v.city === c)).join(',') || 'all';
  },

  build() {
    TB.mark(this);
    const data = app.globalData.data, idx = U.index(data), picked = plan.get();
    this.cityDefault(data, idx);
    const { pf, vf, city, venueQuery, hideRestricted, onlyAccess } = this.data;
    const basePool = data.shows.filter(s => idx.F[s.id] && !U.ended(s, idx) && sh(pf, U.progForShow(s, idx).id) && sh(vf, s.v) && sh(city, idx.VN[s.v].city) && (!this.data.onlyMine || picked.has(U.keyOf(s))));
    const restN = basePool.filter(s => Screenings.isRestricted(s, idx.F[s.id])).length;
    const accN = basePool.filter(s => Screenings.hasAccess(s, idx.F[s.id], idx.VN[s.v])).length;
    const list = basePool.filter(s => (!hideRestricted || !Screenings.isRestricted(s, idx.F[s.id])) && (!onlyAccess || Screenings.hasAccess(s, idx.F[s.id], idx.VN[s.v])));
    const tzForList = xs => { const tzs = [...new Set(xs.map(s => U.tzOf(s, idx)))]; if (tzs.length === 1) return tzs[0]; if (sl(pf).length === 1 && idx.PG[sl(pf)[0]]) return U.progTz(idx.PG[sl(pf)[0]], idx, xs); return U.TZ.DEFAULT_TZ; };
    const listTz = tzForList(list);
    // 首页顶部：今天我的排片中尚未散场的场次，按时间线排列
    const upc = data.shows.filter(s => idx.F[s.id] && picked.has(U.keyOf(s)) && !U.ended(s, idx)).sort((a, b) => U.showDate(a, idx) - U.showDate(b, idx));
    const upTz = upc.length ? U.tzOf(upc[0], idx) : listTz;
    const npUp = U.TZ.nowParts(Date.now(), upTz);
    const nkey = upc.length ? upc[0].d : npUp.dayKey;
    const t0 = Date.UTC(npUp.y, npUp.m - 1, npUp.d);
    const d1p = upc.length ? U.showIso(upc[0]).split('-').map(Number) : [npUp.y, npUp.m, npUp.d];
    const off = Math.round((Date.UTC(d1p[0], d1p[1] - 1, d1p[2]) - t0) / 864e5);
    const myToday = upc.filter(s => s.d === nkey)
      .sort((a, b) => U.toMin(a.t) - U.toMin(b.t))
      .map(s => { const vw = U.showView(s, idx, data, picked); return { key: vw.key, id: s.id, t: vw.t, end: vw.end, endTxt: I.isEn() ? 'ends ' + vw.end : vw.end + ' 散场', cn: vw.cn, venue: vw.venue, hall: vw.hall, tone: vw.tone, color: vw.color, poster: vw.poster, dir: vw.dir, minTxt: vw.minTxt, version: vw.version }; });
    let dis = []; try { dis = wx.getStorageSync(POST_DISMISS_KEY) || []; } catch (e) { }
    const wAll = W.all();
    const justEnded = TC.recentEnded(data.shows.filter(s => idx.F[s.id] && picked.has(U.keyOf(s))), {
      now: Date.now(),
      key: U.keyOf,
      span: s => { const a = U.showDate(s, idx).getTime(); return [a, a + (U.durationOf(s, idx) + U.postMinOf(s, idx)) * 60000]; },
      dismissed: dis,
      isStamped: s => {
        const rec = wAll[s.id];
        if (!rec || rec.del || !rec.d) return false;
        const k = U.keyOf(s), iso = U.showIso(s);
        const vs = Growth.views(rec);
        return vs.some(v => v.k === k || v.d === iso);
      }
    }).map(it => {
      const s = it.show, f = idx.F[s.id], v = idx.VN[s.v] || {};
      const m = it.agoMin;
      const ago = I.isEn() ? (m < 60 ? m + 'm ago' : Math.floor(m / 60) + 'h ago') : (m < 60 ? '散场 ' + m + ' 分钟前' : '散场约 ' + Math.floor(m / 60) + ' 小时前');
      return { key: it.key, id: s.id, cn: f ? f.cn : s.id, sub: ago + ' · ' + vShort(v), iso: U.showIso(s) };
    });
    const dayKey = d => { const [m, dd] = d.split('/').map(Number); return U.year(d) * 1e4 + m * 100 + dd; }, allDays = [...new Set(data.shows.map(s => s.d))].sort((a, b) => dayKey(a) - dayKey(b)); // 日期条按日期排，不依赖场次数组的顺序
    const ds = allDays.filter(d => list.some(s => s.d === d));
    let day = this.data.day;
    if (!ds.includes(day)) {
      const todayIso = U.TZ.nowParts(Date.now(), listTz).iso;
      day = ds.find(d => { const [m, dd] = d.split('/').map(Number); return U.year(d) + '-' + String(m).padStart(2, '0') + '-' + String(dd).padStart(2, '0') >= todayIso; }) || ds[0] || '';
    }
    let lastM = '';
    const days = ds.map(d => {
      const [m, dd] = d.split('/'); const mon = (m !== lastM || d === day) ? t(m + '月') : ''; lastM = m;
      return { d, mon, dd, wk: U.wk(d), n: list.filter(s => s.d === d).length, mine: data.shows.some(s => s.d === d && picked.has(U.keyOf(s))) };
    });

    // 单日时刻表：纵轴时间，横向影厅
    const dl = list.filter(s => s.d === day).sort((x, y) => U.toMin(x.t) - U.toMin(y.t));
    let cols = [], ticks = [], H = 0, nowLine = null;
    const D = this.data.dense ? DENS.dense : DENS.std, K = D.K;
    this.ttCtx = null;
    if (dl.length) {
      const qaForShow = s => {
        const f = idx.F[s.id];
        return f.qaShowKey && f.qaShowKey !== U.keyOf(s) ? null : U.qaOf(f);
      };
      const postM = (U.Planner && U.Planner.POST_MIN) || 40;
      let S = Math.min(...dl.map(s => U.toMin(s.t))), E = Math.max(...dl.map(s => Math.max(U.toMin(s.t) + U.durationOf(s, idx) + (U.showView(s, idx, data, picked).ev ? postM : 0), (qaForShow(s) || {}).end || 0)));
      // Only show the current-time marker inside the screening window (in the festival's local timezone).
      const dayTz = tzForList(dl), todayKey = U.TZ.nowParts(Date.now(), dayTz).dayKey, isToday = todayKey === day;
      // Leave 30–59 minutes before the first screening.
      S = Math.max(0, Math.floor((S - 15) / 60) * 60); // 从整点开始，刻度与粗线都落在整点（与网站一致）
      E = Math.ceil(E / 60) * 60; if (E - S < 180) E = S + 180;
      this.ttCtx = { day, S, E, isToday, today: todayKey, tz: dayTz, K };
      nowLine = this.nowLineOf(this.ttCtx);
      H = PAD + Math.round((E - S) * K) + 30;
      for (let m = S; m <= E; m += 60) ticks.push({ y: PAD + Math.round((m - S) * K), t: U.fmt(m) });
      data.venues.forEach(v => v.halls.forEach(h => {
        const hs = dl.filter(s => s.v === v.id && s.h === h.id);
        if (!hs.length) return;
        const qas = [];
        cols.push({ key: v.id + h.id, vn: vShort(v), hn: hShort(h), qas, blocks: hs.map(s => {
          const vw = U.showView(s, idx, data, picked), st = U.toMin(s.t), qa = qaForShow(s);
          if (qa) qas.push({ key: vw.key + '-qa', nm: '映后交流', id: s.id, top: PAD + Math.round((qa.start - S) * K), h: Math.max(D.qaH, Math.round((qa.end - qa.start) * K) - 6), label: qa.label });
          else if (vw.ev) { const pe = st + U.durationOf(s, idx), nx = Math.min(Infinity, ...hs.map(y => U.toMin(y.t)).filter(m => m > st)), pm = nx - pe >= postM ? postM : Math.min(30, nx - pe); if (pm >= 10) qas.push({ key: vw.key + '-post', nm: '映后', id: s.id, top: PAD + Math.round((pe - S) * K), h: Math.round(pm * K) - 6, label: U.fmt(pe) + '–' + U.fmt(pe + pm) }); }
          return Object.assign(vw, { top: PAD + Math.round((st - S) * K), h: Math.max(D.minH, Math.round(U.durationOf(s, idx) * K) - 6) });
        }) });
      }));
    }
    // 专题筛选：已结束的专题不再列出（当前选中的除外），与网站一致
    const progs = data.programmes.map(p => {
      const info = U.progInfo(p, data, idx);
      const fn = data.films.filter(f => !f.ev && idx.progOf(f).id === p.id || (p.sections||{})[f.id] || (p.members||[]).includes(f.id)).length;
      return Object.assign({}, p, { n: info.shows.length, fn, status: info.status });
    }).filter(p => p.status !== 'ended' || sl(pf).includes(p.id));
    // 影院筛选：只列出当前专题里还有待放映场次的影院；只有一家时不显示
    const upInProg = data.shows.filter(s => idx.F[s.id] && !U.ended(s, idx) && sh(pf, U.progForShow(s, idx).id));
    const vlist = data.venues.filter(v => upInProg.some(s => s.v === v.id) || sl(vf).includes(v.id));
    const cities = [{id:'all', name:t('全部城市')}].concat([...new Set(data.venues.map(v => v.city).filter(Boolean))].map(id=>({id,name:t(id)})));
    const venues = data.venues.filter(v => sh(city, v.city) && (!venueQuery || [v.city,v.name,v.short,...v.halls.map(h=>h.name)].join(' ').toLowerCase().includes(venueQuery.toLowerCase()))).map(v => {
      const n = upInProg.filter(s => s.v === v.id).length;
      return { id: v.id, short: vShort(v), name: v.name, city: t(v.city||''), label: v.name.replace(new RegExp('^'+(v.city||'$^')),''), fmt: t((v.fmt || []).join(' · ')), n, halls: v.halls.length ? v.halls.map(h => h.name).join(' · ') : t('影厅待补充') };
    });
    const vname = sl(vf).length === 1 && idx.VN[sl(vf)[0]] ? idx.VN[sl(vf)[0]].name : t('当前筛选');
    const venueGroups=data.venues.filter(v=>dl.some(s=>s.v===v.id)).map(v=>({id:v.id,name:vShort(v),halls:v.halls.filter(h=>dl.some(s=>s.v===v.id&&s.h===h.id)).map(h=>({id:h.id,name:h.short||h.name,rows:dl.filter(s=>s.v===v.id&&s.h===h.id).map(s=>{const r=U.showView(s,idx,data,picked);r.mpa=idx.F[s.id].mpa?.rating||'';return r;})}))}));
    // 横向位置 ttLeft 只在换日期时归零（新时刻表从最左开始）。平时刷新（点 + 加入 / 移出、数据更新）不能带上它：
    // setData 里只要有 scroll-left，小程序就会按这个值重新定位，用户手动滑到的位置会被拉回去（2026-12-01 修复）
    if (day !== this._ttDay) { this._ttDay = day; if (this.data.ttLeft) this.setData({ ttLeft: 0 }); }
    const booting = app.globalData.source === 'local' && !app.globalData.full && !!data.minimal;
    const loadState = booting ? (app.globalData.loading ? 'loading' : (app.globalData.loadErr ? 'error' : '')) : '';
    const am = AE.meta(I.isEn());
    this.setData({
      atBanner: { show: am.showBanner, text: am.banner, stage: am.stage },
      loadState,
      city,
      venueGroups,day, days, cols, ticks, H, nowLine, ttHH: 60 * K, ttKey: day, /* 只有换日期才重建时刻表、回到最左；切换密度由 setDense 按影厅定位 */ progs, venues, myToday, justEnded, cities, cityIndex: Math.max(0,cities.findIndex(c=>c.id===city)), venueName: summ(vf, t('全部影院'), i => idx.VN[i] ? vShort(idx.VN[i]) : i, '家影院'), programmeName: summ(pf, t('全部专题'), i => idx.PG[i] ? idx.PG[i].name : i, '个专题'), cityName: summ(city, t('全部城市'), i => t(i), '座城市'),
      myTodayDay: nkey.replace('/', '/') + ' ' + U.wk(nkey), myTodayRange: myToday.length ? myToday[0].t + ' – ' + myToday[myToday.length - 1].end : '',
      todayHead: t(off <= 0 ? '今日我的排片' : off === 1 ? '明日我的排片' : '近期我的排片'),
      myTodayTitle: t(nkey.replace('/', '月') + '日') + ' ' + U.wk(nkey) + ' · ' + t(off <= 0 ? '接下来 ' + myToday.length + ' 场' : off === 1 ? myToday.length + ' 场' : off + ' 天后 · ' + myToday.length + ' 场'),
      todayToggle: t(this.data.todayOpen ? '收起' : '还有 ' + Math.max(0, myToday.length - 1) + ' 场 · 展开全部'),
      vchips: vlist.length > 1 ? [{ id: 'all', n: t('全部影院') }].concat(vlist.map(v => ({ id: v.id, n: vShort(v) }))) : [],
      dayList: dl.map(s => U.showView(s, idx, data, picked)),
      dayTitle: day ? t(day.replace('/', '月') + '日') + ' ' + U.wk(day) : '',
      hallCount: new Set(dl.map(s => s.v + s.h)).size,
      empty: ds.length ? '' : (this.data.onlyMine ? t('当前筛选下还没有你加入的场次') : t(vname + '暂无排片')), geoOn: !!U.geoCity() && U.geoCity() === U.homeCity(data), geoText: (!!U.geoCity() && U.geoCity() === U.homeCity(data)) ? t(U.geoCity()) + ' ' + t('优先') : t('定位'), mineN: data.shows.filter(s => idx.F[s.id] && !U.ended(s, idx) && picked.has(U.keyOf(s)) && sh(pf, U.progForShow(s, idx).id)).length,
      legend: Object.keys(data.reg).map(k => data.reg[k]),
      span: ds.length ? ds[0] + ' – ' + ds[ds.length - 1] : '', count: list.length,
      scrollInto: 'd' + (ds.indexOf(day) > 1 ? ds.indexOf(day) - 1 : 0)
    });
  },
  toTop10() { wx.navigateTo({ url: '/packages/share/top10-2026/top10-2026' }); },
  dismissAtBanner() { AE.dismiss((this.data.atBanner && this.data.atBanner.stage) || 'voting'); this.setData({ 'atBanner.show': false }); },
  retryLoad() { app.loadRemote(); },

  selectorOptions(type, query) {
    const data=app.globalData.data, idx=U.index(data), q=(query||'').trim().toLowerCase();let rows;
    if(type==='programme')rows=[{id:'all',name:t('全部专题'),sub:t('查看所有专题的排片'),selected:!sl(this.data.pf).length},...this.data.progs.map(p=>({id:p.id,name:p.name,sub:[p.city,p.period].filter(Boolean).join(' · '),selected:sl(this.data.pf).includes(p.id)}))];
    else if(type==='city')rows=this.data.cities.map(c=>({id:c.id,name:c.name,sub:'',selected:c.id==='all'?!sl(this.data.city).length:sl(this.data.city).includes(c.id)}));
    else rows=[{id:'all',name:t('全部影院'),sub:this.data.cityName,selected:!sl(this.data.vf).length},...data.venues.filter(v=>sh(this.data.city,v.city)).map(v=>{const n=data.shows.filter(s=>s.v===v.id&&!U.ended(s,idx)&&sh(this.data.pf,U.progForShow(s,idx).id)).length;return {id:v.id,n,name:vShort(v),sub:[t(n+' 场'),...v.halls.map(h=>h.name)].filter(Boolean).join(' · '),selected:sl(this.data.vf).includes(v.id)};}).sort((a,b)=>Number(b.n>0)-Number(a.n>0))];
    return rows.filter(x=>!q||(x.name+' '+x.sub).toLowerCase().includes(q));
  },
  openSelector(e) { const type=e.currentTarget.dataset.type;this.setData({selectorType:type,selectorQuery:'',selectorTitle:t({programme:'选择专题',city:'选择城市',venue:'选择影院'}[type]),selectorPlaceholder:t({programme:'搜索专题',city:'搜索城市',venue:'搜索影院、城市或影厅'}[type]),selectorRows:this.selectorOptions(type,'')}); },
  searchSelector(e) {this.setData({selectorQuery:e.detail.value,selectorRows:this.selectorOptions(this.data.selectorType,e.detail.value)});},
  closeSelector() {this.setData({selectorType:'',selectorQuery:''});},
  stopMove() {},
  chooseFilter(e) {
    const id = e.currentTarget.dataset.id, type = this.data.selectorType, all = id === 'all', d = this.data, o = { day: '' };
    if (type === 'programme') { o.pf = all ? 'all' : Lib.toggle(d.pf, id); o.vf = 'all'; o.city = 'all'; o.venueQuery = ''; this.cityManual(); }
    else if (type === 'city') { o.city = all ? 'all' : Lib.toggle(d.city, id); this.cityManual(o.city); const cs = sl(o.city), VN = U.index(app.globalData.data).VN; o.vf = sl(d.vf).filter(v => !cs.length || (VN[v] && cs.includes(VN[v].city))).join(',') || 'all'; }
    else { o.vf = all ? 'all' : Lib.toggle(d.vf, id); this.cityManual(); }
    this.setData(o); this.build(); this.setData({ selectorRows: this.selectorOptions(type, this.data.selectorQuery) });
  },
  resetFilters() {try{wx.removeStorageSync('sk-city-pref');}catch(e){}this.cityInit=false;this.setData({pf:'all',city:'all',vf:'all',day:'',venueQuery:''});this.build();},
  setProg(e) { this.cityManual(); this.setData({ pf: e.currentTarget.dataset.id, vf: 'all', city: 'all', venueQuery: '', day: '' }); this.build(); },
  setVenue(e) { this.cityManual(); this.setData({ vf: e.currentTarget.dataset.id, vOpen: false }); this.build(); },
  setCity(e) { this.cityManual(this.data.cities[+e.detail.value].id); this.setData({city:this.data.cities[+e.detail.value].id,vf:'all',venueQuery:'',day:''}); this.build(); },
  searchVenue(e) { this.setData({venueQuery:e.detail.value}); this.build(); },
  locate() { const data = app.globalData.data; wx.showLoading({ title: t('定位中'), mask: false }); require('../../utils/locate.js').locate(data, () => this.build(), true, ok => { wx.hideLoading(); this.build(); const c = U.geoCity(); wx.showToast({ title: ok ? (c ? t(c) + ' ' + t('优先') : t('定位城市暂无排片，按默认顺序显示')) : t('没有获得定位权限，按默认顺序显示'), icon: 'none' }); }); },
  toggleMine() { const v = !this.data.onlyMine; try { wx.setStorageSync('sk-only-mine', v ? 1 : 0); } catch (e) { } this.setData({ onlyMine: v }); this.build(); },
  setDay(e) { this.setData({ day: e.currentTarget.dataset.d }); this.build(); },
  toggleToday() { this.setData({ todayOpen: !this.data.todayOpen }); this.build(); },
  switchLang() { app.switchLang(); },
  toggleVenues() { this.setData({ vOpen: !this.data.vOpen }); },
  openFilm(e) { wx.navigateTo({ url: '/pages/film/film?id=' + e.currentTarget.dataset.id }); },
  openProg(e) { wx.navigateTo({ url: '/pages/programme/programme?id=' + e.currentTarget.dataset.id }); },
  toggle(e) {
    const key = e.currentTarget.dataset.key, on = plan.toggle(key);
    wx.showToast({ title: t(on ? '已加入排片' : '已移出排片'), icon: 'none' });
    if (on) { const s = ((app.globalData.data || {}).shows || []).find(x => U.keyOf(x) === key); if (s) Remind.ask({ kind: 'show', key, film: s.id }, true); }
  },
  // 首页「现场签到」快捷扫码（2026-11-28）：兼容方案 A 微信小程序码与方案 B 网页二维码，识别后直接进入现场认证页
  scanCheckin() {
    wx.scanCode({
      onlyFromCamera: true,
      success: res => {
        const path = (res && res.path) || '', result = (res && res.result) || '';
        const raw = (TixCheck.checkinSceneParse(path) && path)
          || (TixCheck.checkinSceneParse(result) && result)
          || (TixCheck.checkinParse(result) && result)
          || '';
        if (!raw) { wx.showToast({ title: t('这不是现场签到码'), icon: 'none' }); return; }
        wx.navigateTo({ url: '/pages/checkin/checkin?q=' + encodeURIComponent(raw) });
      }
    });
  },
  jeDismiss(e) {
    const k = e.currentTarget.dataset.key;
    let dis = []; try { dis = wx.getStorageSync(POST_DISMISS_KEY) || []; } catch (err) { }
    if (!dis.includes(k)) dis = dis.concat([k]).slice(-30);
    try { wx.setStorageSync(POST_DISMISS_KEY, dis); } catch (err) { }
    this.build();
  },
  jeStamp(e) {
    const { id, key, iso } = e.currentTarget.dataset;
    let dis = []; try { dis = wx.getStorageSync(POST_DISMISS_KEY) || []; } catch (err) { }
    if (key && !dis.includes(key)) {
      dis = dis.concat([key]).slice(-30);
      try { wx.setStorageSync(POST_DISMISS_KEY, dis); } catch (err) { }
    }
    const day = iso || W.iso(new Date());
    const cur = W.get(id);
    const vs = cur && cur.d ? Growth.views(cur) : [];
    const already = vs.some(v => (key && v.k === key) || v.d === day);
    if (!already) {
      if (cur && cur.d) {
        const res = Growth.putView(cur, -1, { d: day, k: key || '', r: 0, f: '' });
        if (res.rec) W.set(id, res.rec);
      } else {
        W.set(id, { d: day, k: key || '', r: 0 });
      }
      wx.showToast({ title: t('已盖章 · 顺手打个星'), icon: 'none' });
    }
    this.build();
    wx.navigateTo({ url: '/pages/film/film?id=' + id });
  },
  onShareAppMessage() { return { title: t('麻雀观影护照 · 影展排片与观影日程'), path: '/pages/schedule/schedule' }; },
  onShareTimeline() { return { title: t('麻雀观影护照 · 影展排片与观影日程') }; }
});
