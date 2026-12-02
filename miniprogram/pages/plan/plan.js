const T = require('../../utils/totop.js');
const U = require('../../utils/util.js');
const CFG = require('../../utils/cfg.js');
const plan = require('../../utils/plan.js');
const PC = require('../../utils/planchange.js');
const poster = require('../../utils/poster.js');
const W = require('../../utils/watched.js');
const Want = require('../../utils/want.js');
const I = require('../../utils/i18n.js');
const Lib = require('../../utils/library.js');
const Stats = require('../../utils/stats.js');
const Remind = require('../../utils/remind.js');
const Arch = require('../../utils/archstore.js');
const G = require('../../utils/growth.js');
const SY = require('../../utils/sync.js');
const AR = Arch.A;
const t = I.tr;
// 多选：pf 是 'all' 或逗号连接的多个专题 id（「或」关系）
const sl = Lib.list, sh = Lib.has;
const app = getApp();

Page({
  onPageScroll(e) { T.scroll(this, e); },
  toTop() { T.go(); },
  data: { i: {}, planSelectorOpen: false, planQuery: '', planOptions: [], stats: {}, days: [], clash: 0, swaps: [], wantN: 0, wantReady: 0, smartOpen: false, smartEmpty: false, smartSummary: '', smartPicks: [], smartUnsched: [], smartSelCount: 0, empty: true, pf: 'all', progs: [], moved: [], gone: [], undoTxt: '', undoCan: false, undoView: false, remind: null, yago: null, fold: null, upEmpty: false, archN: 0, tidyOpen: false, tidyKind: 'archive', tidyHead: '', tidyTitle: '', tidyNote: '', tidyPre: '', tidyWarn: '', tidyStampTxt: '', tidyStampOn: false },
  onLoad(q) { this.to = q && q.to; this.setData({ i: I.dict() }); this.off1 = plan.onChange(() => this.build()); this.off2 = app.onData(() => this.build()); this.off3 = Want.onChange(() => this.build()); this.off4 = Arch.onChange(() => this.build()); },
  onUnload() { clearTimeout(this._undoT); this.off1 && this.off1(); this.off2 && this.off2(); this.off3 && this.off3(); this.off4 && this.off4(); },
  goneSwap(e) { const d = e.currentTarget.dataset; PC.swap(d.k, d.to); wx.showToast({ title: t('已换成新场次'), icon: 'none' }); this.build(); },
  goneOk(e) { PC.dismiss(e.currentTarget.dataset.k); this.build(); },
  movedOk(e) { PC.movedOk(e.currentTarget.dataset.k); this.build(); },
  conflictSwap(e) {
    const d = e.currentTarget.dataset;
    if (!d.from || !d.to) return;
    plan.remove(d.from); plan.add(d.to);
    wx.showToast({ title: t('已换成无冲突场次'), icon: 'none' });
    this.build();
  },
  openSmartPlan() {
    const data = app.globalData.data, idx = U.index(data), en = I.isEn();
    const wantIds = data.films.filter(f => Want.isOn(f.id)).map(f => f.id);
    if (!wantIds.length) {
      this.setData({ smartOpen: true, smartEmpty: true, smartPicks: [], smartUnsched: [], smartTradeoffs: [], smartTiers: [], smartSelCount: 0, smartSummary: '' });
      return;
    }
    const picked = plan.get();
    const existing = data.shows.filter(s => idx.F[s.id] && picked.has(U.keyOf(s))).sort((a, b) => U.showDate(a, idx) - U.showDate(b, idx));
    const ctx = U.plannerCtx(idx, { preferredCity: U.homeCity(data), tierOf: id => Want.tierOf(id) });
    const res = U.Planner.suggestPlan(wantIds, existing, data.shows.filter(s => idx.F[s.id]), ctx);
    this._tradeoffs = res.tradeoffs || [];
    const reasonText = r => r === 'no_upcoming' ? t('暂无待映场次') : r === 'all_conflict' ? t('与你已有排片全部冲突') : t('与其他推荐场次时间冲突');
    const bt = (res.stats && res.stats.byTier) || {};
    const smartTiers = [1, 2, 3].filter(tp => bt[tp] && bt[tp].want > 0).map(tp => ({
      t: tp, label: Want.tierLabel(tp, en), stat: (bt[tp].added + bt[tp].already) + '/' + bt[tp].want
    }));
    const picks = res.picks.map(p => {
      const f = idx.F[p.filmId], s = p.show, st = U.toMin(s.t);
      return {
        key: p.key, filmId: p.filmId, tier: p.tier, tierLabel: Want.tierLabel(p.tier, en),
        title: f ? f.cn : p.filmId, ver: f ? t(f.version || '') : '',
        when: s.d + ' ' + U.wk(s.d, s.year) + ' ' + s.t + ' – ' + U.fmt(st + U.durationOf(s, idx)),
        place: idx.venueName(s) + ' · ' + idx.hallName(s),
        tags: p.tags.map(tg => ({ txt: t(tg), warn: tg.indexOf('偏紧') >= 0 })),
        selected: true
      };
    });
    const tradeoffs = (res.tradeoffs || []).map((tf, i) => {
      const f = idx.F[tf.filmId], s = tf.show, st = U.toMin(s.t);
      const dropTxt = tf.drop.map(x => {
        const df = idx.F[x.filmId];
        const tl = x.tier ? Want.tierLabel(x.tier, en) + ' ' : (en ? 'Picked ' : '已选 ');
        return tl + '《' + (df ? df.cn : x.filmId) + '》' + x.show.d + ' ' + x.show.t;
      }).join('、');
      return {
        idx: i, key: tf.key, filmId: tf.filmId, title: f ? f.cn : tf.filmId,
        when: s.d + ' ' + U.wk(s.d, s.year) + ' ' + s.t + ' – ' + U.fmt(st + U.durationOf(s, idx)),
        place: idx.venueName(s) + ' · ' + idx.hallName(s),
        dropTxt: (en ? 'Drop: ' : '让出：') + dropTxt
      };
    });
    const unsched = res.unscheduled.map(u => ({
      filmId: u.filmId, tier: u.tier, tierLabel: Want.tierLabel(u.tier, en),
      title: (idx.F[u.filmId] || {}).cn || u.filmId, reason: reasonText(u.reason)
    }));
    const summary = picks.length
      ? (en ? 'Suggested ' + picks.length + ' conflict-free screenings from ' + res.stats.wantTotal + ' wanted films' : '从 ' + res.stats.wantTotal + ' 部想看影片中，为你排入 ' + picks.length + ' 场无冲突放映')
        + (res.stats.alreadyCount ? (en ? ' (' + res.stats.alreadyCount + ' already planned)' : '（另有 ' + res.stats.alreadyCount + ' 部已在排片中）') : '')
      : (res.stats.alreadyCount ? (en ? 'All ' + res.stats.alreadyCount + ' wanted films are already in your plan.' : '你想看的 ' + res.stats.alreadyCount + ' 部影片都已经在个人排片里了。') : t('目前没有能避开冲突排入的新场次。'));
    this.setData({ smartOpen: true, smartEmpty: false, smartSummary: summary, smartTiers, smartPicks: picks, smartTradeoffs: tradeoffs, smartUnsched: unsched, smartSelCount: picks.length });
  },
  applyTradeoff(e) {
    const i = +e.currentTarget.dataset.idx;
    const tf = this._tradeoffs && this._tradeoffs[i];
    if (!tf) return;
    const picked = plan.get();
    tf.drop.forEach(x => { if (picked.has(x.key)) plan.remove(x.key); });
    plan.addMany([tf.key]);
    Stats.stat('plan_add', 'smart_tradeoff');
    const idx = U.index(app.globalData.data);
    wx.showToast({ title: (I.isEn() ? 'Swapped in ' : '已换入必看 ') + ((idx.F[tf.filmId] || {}).cn || tf.filmId), icon: 'none' });
    this.build();
    this.openSmartPlan();
  },
  closeSmartPlan() { this.setData({ smartOpen: false }); },
  smartToggle(e) {
    const k = e.currentTarget.dataset.key;
    const picks = this.data.smartPicks.map(p => p.key === k ? Object.assign({}, p, { selected: !p.selected }) : p);
    this.setData({ smartPicks: picks, smartSelCount: picks.filter(p => p.selected).length });
  },
  smartApply() {
    const chosen = this.data.smartPicks.filter(p => p.selected);
    const picked = plan.get();
    const toAdd = chosen.map(p => p.key).filter(k => !picked.has(k));
    this.setData({ smartOpen: false });
    if (toAdd.length) {
      plan.addMany(toAdd);
      Stats.stat('plan_add', 'smart_suggest');
      wx.showToast({ title: I.isEn() ? 'Added ' + toAdd.length + ' screenings' : '已加入 ' + toAdd.length + ' 场到个人排片', icon: 'none' });
      this.build();
    }
  },
  toFilms() { this.setData({ smartOpen: false }); wx.switchTab({ url: '/pages/films/films' }); },
  onShow() { Stats.stat('pv', 'plan'); wx.setNavigationBarTitle({ title: t('个人排片') }); this.build(); Remind.refresh(() => this.build()); if (SY && SY.stale && SY.stale()) SY.quiet(); },
  // 开场提醒（微信订阅消息）：未开启时请求订阅；已开启时可关闭
  remindTap(e) {
    const { key, film } = e.currentTarget.dataset;
    if (Remind.has(key)) { wx.showActionSheet({ itemList: [t('关闭这场的开场提醒')], itemColor: '#8e2a22', success: () => { Remind.cancel({ kind: 'show', key }); this.build(); } }); return; }
    Remind.ask({ kind: 'show', key, film }, false, () => this.build());
  },
  onReady() { if (this.to === 'tools') setTimeout(() => wx.pageScrollTo({ selector: '#plan-tools', offsetTop: -12, duration: 300 }), 200); },
  noop() { },
  openPlanSelector(){this.setData({planSelectorOpen:true,planQuery:'',planOptions:this.data.progs});},
  closePlanSelector(){this.setData({planSelectorOpen:false});},
  searchPlanSelector(e){const q=e.detail.value.toLocaleLowerCase();this.setData({planQuery:e.detail.value,planOptions:this.data.progs.filter(p=>p.n.toLocaleLowerCase().includes(q))});},
  choosePlanScope(e){const id=e.currentTarget.dataset.id;this.setData({pf:id==='all'?'all':Lib.toggle(this.data.pf,id)});this.build();const q=(this.data.planQuery||'').toLocaleLowerCase();this.setData({planOptions:this.data.progs.filter(p=>p.n.toLocaleLowerCase().includes(q))});},
  openMap(e) { const v = app.globalData.data.venues.find(x => x.id === e.currentTarget.dataset.v); if (v) U.openMap(v); },

  build() {
    const data = app.globalData.data, idx = U.index(data), picked = plan.get(), en = I.isEn();
    { // 场次变更：已选但最新排片里找不到的场次（规则见 utils/planchange.js）
      const place = (v, h) => { const vn = idx.VN[v], hl = vn && vn.halls.find(x => x.id === h); return vn ? W.vShort(vn) + (hl ? ' ' + hl.name : '') : ''; };
      PC.track(data);
      this.setData({ gone: PC.list(data).map(g => { const f = idx.F[g.f]; return { k: g.k, title: f ? f.cn : t('原场次'), ver: f ? t(f.version || '') : '', cancel: !!g.cancel, was: g.d + ' ' + t(U.wk(g.d)) + ' ' + g.t + ' · ' + place(g.v, g.h),
        alts: g.alts.map(s => ({ to: U.keyOf(s), txt: t('换成') + ' ' + s.d + ' ' + t(U.wk(s.d, s.year)) + ' ' + s.t + ' · ' + place(s.v, s.h) })) }; }),
        goneHead: (n => en ? n + (n === 1 ? ' screening in your plan changed' : ' screenings in your plan changed') : n + ' 场排片有变动')(PC.list(data).length) });
      const mv = PC.moved(data);
      this.setData({ moved: mv.map(g => ({ k: g.k, title: (idx.F[g.f] || {}).cn || '', ver: t((idx.F[g.f] || {}).version || ''), was: g.d + ' ' + t(U.wk(g.d)) + ' ' + g.t + ' · ' + place(g.v, g.h), now: g.s.d + ' ' + t(U.wk(g.s.d, g.s.year)) + ' ' + g.s.t + ' · ' + place(g.s.v, g.s.h) })),
        movedHead: en ? mv.length + (mv.length === 1 ? ' screening in your plan was updated to the new schedule' : ' screenings in your plan were updated to the new schedule') : mv.length + ' 场排片已按最新排片更新' });
    }
    const all = data.shows.filter(s => idx.F[s.id] && picked.has(U.keyOf(s))).sort((a, b) => U.showDate(a, idx) - U.showDate(b, idx));
    const plannedFilmIds = new Set(all.map(s => s.id));
    const wantIds = data.films.filter(f => Want.isOn(f.id)).map(f => f.id);
    const wantReady = wantIds.filter(id => !plannedFilmIds.has(id) && data.shows.some(s => s.id === id && !U.ended(s, idx))).length;
    // 专题筛选：只要个人排片不为空就显示；列出所有有放映场次的专题（未加入的显示「未加入」），与网站一致
    const pids = data.programmes.map(p => p.id).filter(id => data.shows.some(s => idx.F[s.id] && U.progForShow(s, idx).id === id));
    const progs = all.length ? [{ id: 'all', n: t('全部专题'), c: all.length, lab: t('合并 ' + all.length + ' 场') }].concat(pids.map(id => { const c = all.filter(s => U.progForShow(s, idx).id === id).length; return { id, n: idx.PG[id].name, c, lab: c ? t(c + ' 场') : t('未加入') }; })) : [];
    const pf = sl(this.data.pf).filter(id => pids.includes(id)).join(',') || 'all';
    const list = all.filter(s => sh(pf, U.progForShow(s, idx).id));
    this._list = list;
    progs.forEach(p => { p.selected = p.id === 'all' ? !sl(pf).length : sl(pf).includes(p.id); });
    const minutes = list.reduce((n, s) => n + idx.F[s.id].min, 0);
    const pCtx = U.plannerCtx(idx, { preferredCity: U.homeCity(data) });
    const clash = U.Planner.findConflicts(list, pCtx).length;
    const swaps = clash ? U.Planner.conflictSwaps(list, data.shows.filter(s => idx.F[s.id]), pCtx).map(sw => {
      const f = idx.F[sw.from.id];
      return {
        fromKey: sw.fromKey,
        title: f ? f.cn : sw.from.id,
        cur: sw.from.d + ' ' + U.wk(sw.from.d, sw.from.year) + ' ' + sw.from.t,
        alts: sw.alts.map(a => {
          const ts = [];
          if (a.sameVenue) ts.push(t('同影院')); else if (a.sameCity) ts.push(t('同城'));
          if (a.sameDay) ts.push(t('同日'));
          if (a.sameVenueAdj) ts.push(t('顺路'));
          if (a.tight) ts.push(t('转场偏紧'));
          return {
            to: a.key,
            txt: t('换成') + ' ' + a.show.d + ' ' + U.wk(a.show.d, a.show.year) + ' ' + a.show.t + ' · ' + W.vShort(idx.VN[a.show.v]) + ' ' + idx.hallName(a.show),
            tag: ts.join(' · ')
          };
        })
      };
    }) : [];
    // 排片档案馆：已散场的场次收成一行（点开才显示），整理提醒、档案馆入口（规则 utils/plan-archive.js，与网站 js/archive.js 一致）
    const pastL = list.filter(s => U.ended(s, idx)), showL = this.pastOpen ? list : list.filter(s => !U.ended(s, idx));
    this.archTidy(all, list, pastL, idx, data);
    const days = this.buildDays(showL, idx, data, picked, en);
    const totalDays = new Set(list.map(s => s.d)).size;
    this.keys = list.map(U.keyOf);
    this.pgs = [...new Set(list.map(x => U.progForShow(x, idx).name))];
    this.setData({planScopeName: !sl(pf).length ? t('全部专题') : sl(pf).length === 1 ? ((progs.find(p => p.id === pf) || {}).n || t('全部专题')) : t(sl(pf).length + ' 个专题'), clashTxt: t('有 ' + clash + ' 组场次时间重叠'), swaps, wantN: wantIds.length, wantReady, smartBtnTxt: wantReady ? t('想看一键排片') + ' (' + wantReady + ')' : t('想看一键排片'), progs, pf, days, clash, empty: !all.length, pfEmpty: !!all.length && !list.length, stats: { n: list.length, d: totalDays, hm: Math.floor(minutes / 60) + 'h' + String(minutes % 60).padStart(2, '0') } });
  },
  buildDays(rows, idx, data, picked, en) {
    const byDay = [];
    (rows || []).forEach(s => { let g = byDay.find(x => x.d === s.d); if (!g) { g = { y: U.year(s.d, s.year), d: s.d, wk: U.wk(s.d, s.year), items: [] }; byDay.push(g); } g.items.push(s); });
    return byDay.map(g => {
      const items = g.items.map((s, i) => {
        const v = U.showView(s, idx, data, picked);
        if (i) {
          const prev = g.items[i - 1], tr = U.transfer(prev, s, idx), vb = idx.VN[s.v];
          const fg = U.Planner.formatGap(tr, { en, toVenue: vb ? W.vShort(vb) : '', durText: U.durText, warnPrefix: true });
          v.gap = { cls: fg.cls, txt: fg.txt, mapName: U.geoOf(vb) && tr.kind === 'cross' ? vb.id : '' };
        }
        v.canRm = U.showDate(s, idx).getTime() - Date.now() > 15 * 60e3; v.rm = v.canRm && Remind.has(v.key);
        return v;
      });
      return { y: g.y, past: g.items.every(s => U.ended(s, idx)), d: g.d, wk: g.wk, cnt: t(items.length + ' 场'), items, range: g.items[0].t + ' – ' + items[items.length - 1].end };
    });
  },
  // 排片长图：与网站同版式，只含当前所选专题；保存到相册，或预览后发给朋友
  // 一键把当前所选排片里还没放映的场次加入手机日历（逐场写入；已加过的记住，重复点不会重复添加）
  addAllCalendar() {
    const en = I.isEn();
    wx.showActionSheet({ itemList: [en ? 'Recommended: one-tap import on the web (Safari)' : '推荐：网页版一键导入（iPhone 用 Safari）', en ? 'Import all at once (calendar file)' : '一次导入全部（生成日历文件）', en ? 'Add one by one to phone calendar' : '逐场写入手机日历'], success: r => {
      if (r.tapIndex === 0) this.webImportTip(); else if (r.tapIndex === 1) this.shareIcs(); else this.addEachCalendar();
    } });
  },
  // 推荐路线：网页版「导出与分享」里点「导入日历」，iPhone 自带 Safari 可一键导入全部（谷歌浏览器不行）。网页要先用同步码连上这份排片
  webImportTip() {
    U.webTip('#export', CFG.tip('export', ['① iPhone 请用自带的 Safari 打开这个网址（谷歌等浏览器无法一键导入日历）；安卓用谷歌浏览器或自带浏览器都可以。', '② 进入「导出与分享」，点「导入日历」：iPhone 直接导入；安卓会下载日历文件，点开用「日历」打开，全部排片一次导入。', '首次使用，请先在网页「我的」里用同步码连接：在小程序「我的 → 个人档案云端同步」复制同步码。']), t);
  },
  // 生成 .ics 日历文件，通过微信「发送文件」交给聊天（文件传输助手/自己），点开后用系统日历一次导入全部（按影院/专题时区输出 VTIMEZONE）
  shareIcs() {
    const data = app.globalData.data, idx = U.index(data), en = I.isEn();
    let list = this._list || []; const up = list.filter(s => !U.ended(s, idx)); if (up.length) list = up;
    if (!list.length) { wx.showToast({ title: t('这个专题还没有加入场次'), icon: 'none' }); return; }
    const esc = x => String(x == null ? '' : x).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z/, 'Z');
    const tzs = list.map(s => U.tzOf(s, idx)), primaryTz = tzs[0] || U.TZ.DEFAULT_TZ;
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SparrowCinema//Sparrow Film Passport//ZH', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:' + t('麻雀观影护照'), 'X-WR-TIMEZONE:' + primaryTz, ...U.TZ.icsTimezones(tzs)];
    list.forEach(s => {
      const f = idx.F[s.id], ev = U.TZ.icsEventDates(s, U.durationOf(s, idx), idx.VN, idx.PG), pg = U.progForShow(s, idx);
      L.push('BEGIN:VEVENT', 'UID:' + encodeURIComponent(U.keyOf(s)) + '@style-kaleidoscope', 'DTSTAMP:' + stamp, ev.dtstart, ev.dtend,
        'SUMMARY:' + esc(en ? f.cn + (f.version ? ' · ' + t(f.version) : '') : `《${f.cn}》${f.version ? ' · ' + f.version : ''}`), 'LOCATION:' + esc(idx.venueName(s) + ' · ' + idx.hallName(s)),
        'DESCRIPTION:' + esc((pg && pg.name ? pg.name : '') + '\n' + t('麻雀观影护照')), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(f.cn), 'TRIGGER:-PT1H', 'END:VALARM', 'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    const name = (en ? 'Sparrow-Film-Passport-My-Schedule' : '麻雀观影护照_我的观影日程') + '.ics', path = wx.env.USER_DATA_PATH + '/' + name;
    try { wx.getFileSystemManager().writeFileSync(path, L.join('\r\n') + '\r\n', 'utf8'); } catch (e) { wx.showToast({ title: t('日历文件生成失败'), icon: 'none' }); return; }
    if (!wx.shareFileMessage) { wx.showToast({ title: t('当前微信版本不支持发送文件，请改用「逐场写入」'), icon: 'none', duration: 2500 }); return; }
    wx.shareFileMessage({ filePath: path, fileName: name, fail: err => { if (!/cancel/.test((err && err.errMsg) || '')) wx.showToast({ title: t('未能发送文件，请改用「逐场写入」'), icon: 'none', duration: 2500 }); } });
  },
  addEachCalendar() {
    if (this.calBusy) return;
    const data = app.globalData.data, idx = U.index(data);
    let done = {}; try { done = wx.getStorageSync('sk-cal-done') || {}; } catch (e) { }
    const todo = (this._list || []).filter(s => !U.ended(s, idx) && !done[U.keyOf(s)]);
    if (!todo.length) { wx.showToast({ title: t((this._list || []).length ? '没有需要新加入的场次' : '这个专题还没有加入场次'), icon: 'none' }); return; }
    wx.showModal({ title: t('排片表批量导入日历'), content: I.isEn() ? 'Add ' + todo.length + ' upcoming screenings to your phone calendar (1-hour reminder)? Ones already added are skipped.' : '把 ' + todo.length + ' 场还没放映的排片加入手机日历（开场前 1 小时提醒）？已加入过的不会重复添加。', confirmText: t('导入'), cancelText: t('取消'), success: async r => {
      if (!r.confirm) return;
      this.calBusy = true; let ok = 0, stop = false;
      for (const s of todo) {
        const f = idx.F[s.id], start = Math.floor(U.showDate(s, idx).getTime() / 1000);
        const res = await new Promise(rs => wx.addPhoneCalendar({
          title: I.isEn() ? f.cn + (f.version ? ' · ' + t(f.version) : '') : `《${f.cn}》${f.version ? ' · ' + f.version : ''}`, startTime: start, endTime: start + U.durationOf(s, idx) * 60,
          location: idx.venueName(s) + ' · ' + idx.hallName(s), description: t('麻雀观影护照'), alarm: true, alarmOffset: 3600,
          success: () => rs(1), fail: err => rs(/cancel/.test((err && err.errMsg) || '') ? -1 : 0) }));
        if (res === 1) { ok++; done[U.keyOf(s)] = 1; Stats.stat('remind', s.id); } else if (res === -1) { stop = true; break; }
      }
      try { wx.setStorageSync('sk-cal-done', done); } catch (e) { }
      this.calBusy = false;
      wx.showToast({ title: I.isEn() ? (stop ? ok + ' added, the rest cancelled' : ok === todo.length ? ok + ' screenings added to your calendar' : ok + ' added, some failed') : (stop ? '已加入 ' + ok + ' 场，其余已取消' : ok === todo.length ? '已加入 ' + ok + ' 场到手机日历' : '已加入 ' + ok + ' 场，部分未成功'), icon: 'none', duration: 2500 });
    } });
  },
  makeImage() {
    if (this.busy) return;
    const list = this._list || [];
    if (!list.length) { wx.showToast({ title: t('这个专题还没有加入场次'), icon: 'none' }); return; }
    this.busy = true; wx.showLoading({ title: t('正在生成长图…'), mask: true });
    const fail = msg => { this.busy = false; wx.hideLoading(); wx.showToast({ title: msg || t('生成失败，请稍后再试'), icon: 'none' }); };
    wx.createSelectorQuery().select('#poster').fields({ node: true, size: true }).exec(async res => {
      try {
        const canvas = res && res[0] && res[0].node; if (!canvas) return fail();
        const data = app.globalData.data, idx = U.index(data), en = I.isEn();
        const days = this.buildDays(list, idx, data, plan.get(), en), k = 0.7, c = canvas.getContext('2d');
        const head = poster.layout(c, { pgs: this.pgs, en });
        canvas.width = Math.round(poster.D.W * k); canvas.height = Math.round(poster.heightOf(days, head.HEAD, c) * k);
        c.scale(k, k);
        const load = src => new Promise(r => { if (!src) return r(null); const im = canvas.createImage(); im.onload = () => r(im); im.onerror = () => r(null); im.src = src; });
        const items = days.reduce((a, g) => a.concat(g.items), []), imgs = {};
        await Promise.all([...new Set(items.map(i => i.id))].map(async id => { imgs[id] = await load((items.find(i => i.id === id) || {}).poster); }));
        const marks = await Promise.all(['/images/brand/sparrow-movies-sq.png', '/images/brand/sparrow-tribe-sq.png'].map(load));
        const qr = await load('/images/brand/miniprogram-code.jpg');
        poster.draw(c, { days, head, pgs: this.pgs, stats: this.data.stats, title: t('我的观影日程'), imgs, marks, qr, T: t, en });
        wx.canvasToTempFilePath({ canvas, fileType: 'png', success: r => { this.busy = false; wx.hideLoading(); this.showImage(r.tempFilePath); }, fail: () => fail() });
      } catch (e) { fail(); }
    });
  },
  showImage(path) {
    wx.showActionSheet({ itemList: [t('保存到相册'), t('预览并发给朋友')], success: r => { if (r.tapIndex === 0) this.saveImage(path); else wx.previewImage({ urls: [path] }); } });
  },
  saveImage(path) {
    wx.saveImageToPhotosAlbum({ filePath: path,
      success: () => wx.showToast({ title: t('已保存到相册'), icon: 'success' }),
      fail: err => {
        const m = (err && err.errMsg) || '';
        if (/cancel/.test(m)) return;
        if (/auth/.test(m)) wx.showModal({ title: t('需要相册权限'), content: t('请在设置里允许保存到相册；或选择「预览并发给朋友」后长按图片保存。'), confirmText: t('去设置'), success: r => { if (r.confirm) wx.openSetting(); } });
        else wx.showToast({ title: t('保存失败'), icon: 'none' });
      } });
  },
  setProg(e) { this.setData({ pf: e.currentTarget.dataset.id }); this.build(); },
  remove(e) { plan.remove(e.currentTarget.dataset.key); wx.showToast({ title: t('已移出'), icon: 'none' }); },
  // 整理排片（2026-12-02，与网站 js/plan.js 的 tidyOpen 一致）：原来的「清空」不管专题筛选、一次清掉全部（连云端）。
  // 现在只作用于当前筛选的专题：可「只移出已散场的场次」或「移出这个范围的全部场次」，完成后 6 秒内可撤销。
  clear() {
    const data = app.globalData.data, idx = U.index(data), en = I.isEn(), scope = this._list || [];
    const whole = !sl(this.data.pf).length, pl = n => n === 1 ? '' : 's';
    const pastKeys = scope.filter(s => U.ended(s, idx)).map(U.keyOf);
    const allKeys = whole ? [...plan.get()] : scope.map(U.keyOf);
    if (!allKeys.length) return;
    const names = (this.data.progs || []).filter(p => p.selected && p.id !== 'all').map(p => p.n);
    const name = !names.length ? t('全部专题') : names.length > 2 ? names.slice(0, 2).join('、') + (en ? ' and ' + (names.length - 2) + ' more' : ' 等 ' + names.length + ' 个专题') : names.join('、');
    const rest = whole ? 0 : plan.get().size - allKeys.length, past = pastKeys.length, all = allKeys.length;
    const opts = [];
    if (past) opts.push({ txt: en ? 'Remove ' + past + ' finished screening' + pl(past) : '移出已散场的 ' + past + ' 场', keys: pastKeys, mode: 'past' });
    opts.push({ txt: whole ? (en ? 'Clear all ' + all + ' screening' + pl(all) : '清空全部 ' + all + ' 场') : (en ? 'Remove all ' + all + ' in this scope' : '移出这个范围的全部 ' + all + ' 场'), keys: allKeys, mode: 'all' });
    const tip = en ? name + ' · ' + all + ' screening' + pl(all) + (past ? ', ' + past + ' over' : '') + (rest > 0 ? ' · other ' + rest + ' kept' : '')
      : name + ' · 共 ' + all + ' 场' + (past ? '，已散场 ' + past + ' 场' : '') + (rest > 0 ? ' · 其他专题 ' + rest + ' 场不受影响' : '');
    // 整理面板：收进档案（已散场 / 全部）、存一份快照、直接删除…（不留档案，原来的两项移到二级菜单）
    const pids = [...new Set(scope.map(s => U.progForShow(s, idx).id))], pname = pids.length === 1 ? ((idx.PG[pids[0]] || {}).name || name) : name;
    const scopeKeys = scope.map(U.keyOf), items = [];
    if (past) items.push({ txt: en ? 'Archive ' + past + ' finished' : '收进档案 · 已散场的 ' + past + ' 场', go: () => this.openTidyModal('archive', pastKeys, pname) });
    if (scope.length > past || !past) items.push({ txt: en ? 'Archive all ' + scope.length : '收进档案 · 全部 ' + scope.length + ' 场', go: () => this.openTidyModal('archive', scopeKeys, pname) });
    items.push({ txt: en ? 'Save a snapshot only' : '存一份快照（不移出）', go: () => this.openTidyModal('snapshot', scopeKeys, pname) });
    items.push({ txt: en ? 'Delete, no archive…' : '直接删除，不留档案…', go: () => wx.showActionSheet({ alertText: tip, itemList: opts.map(o => o.txt), itemColor: '#8e2a22', success: r => { const o = opts[r.tapIndex]; if (o) this.tidyRun(o.keys, o.mode); } }) });
    wx.showActionSheet({ alertText: tip, itemList: items.map(o => o.txt), success: r => { const o = items[r.tapIndex]; if (o) o.go(); } });
  },
  archTidy(all, list, pastL, idx, data) {
    const en = I.isEn(), byP = {};
    pastL.forEach(s => { const p = U.progForShow(s, idx); (byP[p.id] = byP[p.id] || { pid: p.id, name: p.name, n: 0 }).n++; });
    const progs = {}; data.programmes.forEach(p => { progs[p.id] = { name: p.name, kind: p.kind, ongoing: p.ongoing }; });
    const rows = all.map(s => ({ key: U.keyOf(s), p: U.progForShow(s, idx).id, iso: AR.isoOf(U.keyOf(s), s.year || U.year(s.d, s.year)), past: U.ended(s, idx) }));
    const rs = AR.reminders({ rows, progs, isDone: pid => { const p = idx.PG[pid]; return !!p && U.progInfo(p, data, idx).status === 'ended'; }, nowISO: W.iso(new Date()), dismissed: Arch.dismissed(), now: Date.now() });
    this._reminds = rs;
    const r = rs[0];
    const remind = r ? { id: r.id, txt: r.kind === 'month' ? (en ? r.name + ' · ' + r.keys.length + ' finished in ' + AR.defaultTitle({ month: r.month }, true) : AR.defaultTitle({ month: r.month, name: '' }).replace(/ · $/, '') + '的' + r.name + '已散场 · ' + r.keys.length + ' 场') : (en ? r.name + ' is over · ' + r.keys.length + ' screening' + (r.keys.length === 1 ? '' : 's') : r.name + '已全部散场 · ' + r.keys.length + ' 场') } : null;
    // 第二版：「去年今日」——同一个影展的下一届进行中或即将开始时，提醒去年那一届的档案（与网站 archYearAgo 一致）
    let yago = null;
    if (!remind) {
      const active = data.programmes.filter(p => p.kind !== '院线' && !p.ongoing && ['live', 'soon'].includes(U.progInfo(p, data, idx).status)).map(p => p.id);
      const y = AR.yearAgo(Arch.all(), { progs: idx.PG, active, dismissed: Arch.dismissed() })[0];
      if (y) {
        const G = require('../../utils/growth.js'), wa = W.all(), keys = Object.keys(y.last.snap), seen = keys.filter(k => { const s = y.last.snap[k], rec = wa[s[0]]; if (!rec || rec.del) return false; const iso = AR.isoOf(k, s[1]); return G.views(rec).some(v => v.k === k || v.d === iso); }).length;
        yago = { id: y.id, aid: y.last.id, txt: en ? 'In ' + y.year + ' you picked ' + keys.length + ' and saw ' + seen + ' · ' + y.name + ' is back' : y.year + ' 年这一届你选了 ' + keys.length + ' 场、看了 ' + seen + ' 场 · ' + y.name + '又来了' };
      }
    }
    const n = Arch.count();
    this.setData({ remind, yago, fold: pastL.length ? { n: pastL.length, open: !!this.pastOpen, txt: en ? 'Finished · ' + pastL.length : '已散场 · ' + pastL.length + ' 场', groups: Object.values(byP).map(g => ({ pid: g.pid, txt: g.name + ' · ' + (en ? g.n : g.n + ' 场') })) } : null,
      upEmpty: pastL.length > 0 && pastL.length === list.length, archN: n });
  },
  yagoGo(e) { wx.navigateTo({ url: '/packages/collect/archive-detail/archive-detail?id=' + e.currentTarget.dataset.id }); },
  yagoOk(e) { Arch.dismiss(e.currentTarget.dataset.id); this.build(); },
  togglePast() { this.pastOpen = !this.pastOpen; this.build(); },
  remindLater(e) { Arch.dismiss(e.currentTarget.dataset.id); this.build(); },
  remindGo(e) { const r = (this._reminds || []).find(x => x.id === e.currentTarget.dataset.id); if (r) this.openTidyModal('archive', r.keys, r.name, r.month); },
  foldArchive(e) { const pid = e.currentTarget.dataset.pid, data = app.globalData.data, idx = U.index(data); const ks = (this._list || []).filter(s => U.progForShow(s, idx).id === pid && U.ended(s, idx)).map(U.keyOf); this.openTidyModal('archive', ks, (idx.PG[pid] || {}).name || pid); },
  toArchive() { wx.navigateTo({ url: '/packages/collect/archive/archive' }); },
  // 活动场次不参与盖章，联映场次按组成影片判断 / 盖章（与网站 js/archive.js 一致）
  archFilmIds(f, idx) {
    const o = idx && idx.F && idx.F[f];
    if (o && o.ev) return [];
    if (o && Array.isArray(o.screeningParts) && o.screeningParts.length) return o.screeningParts.filter(id => idx.F[id] && !idx.F[id].ev);
    return [f];
  },
  archWatchedOne(f, iso, key) { const rec = W.all()[f]; if (!rec || rec.del) return null; const vs = G.views(rec); return vs.find(v => v.k === key) || vs.find(v => v.d === iso) || null; },
  archWatchedOn(f, iso, key, idx) {
    const o = idx && idx.F && idx.F[f];
    if (o && o.ev) return null;
    if (o && Array.isArray(o.screeningParts) && o.screeningParts.length) {
      const direct = this.archWatchedOne(f, iso, key);
      if (direct) return direct;
      const parts = this.archFilmIds(f, idx);
      return parts.length && parts.every(id => this.archWatchedOne(id, iso, key)) ? { d: iso } : null;
    }
    return this.archWatchedOne(f, iso, key);
  },
  archStampRows(rows, idx) {
    const done = [];
    (rows || []).forEach(r => {
      if (!r.past || !r.iso) return;
      this.archFilmIds(r.f, idx).forEach(id => {
        if (this.archWatchedOne(id, r.iso, r.key)) return;
        const prev = W.all()[id] ? JSON.parse(JSON.stringify(W.all()[id])) : null;
        const base = prev && !prev.del ? prev : {};
        const res = G.putView(base, -1, { d: r.iso, r: 0, k: r.key });
        if (!res.rec) return;
        const o = Object.assign({}, res.rec); delete o.del; W.set(id, o);
        done.push({ f: id, prev });
      });
    });
    return done;
  },
  archUnstamp(list) {
    for (let i = (list || []).length - 1; i >= 0; i--) {
      const x = list[i];
      if (x.prev && !x.prev.del && x.prev.d) W.set(x.f, x.prev);
      else W.remove(x.f);
    }
  },
  // 收进档案 / 存快照：rows 是要存的场次，keys 是要移出当前排片的场次键（快照不移出）
  archiveRows(keys) { const data = app.globalData.data, idx = U.index(data), set = new Set(keys); return data.shows.filter(s => idx.F[s.id] && set.has(U.keyOf(s))).map(s => { const f = idx.F[s.id], vn = idx.VN[s.v] || {}, k = U.keyOf(s), y = s.year || U.year(s.d, s.year); return { key: k, f: s.id, cn: f.cn, ed: f.version || '', min: U.durationOf(s, idx), y: +y, iso: AR.isoOf(k, y), t: s.t, v: s.v, h: s.h, city: vn.city || '', p: U.progForShow(s, idx).id, past: U.ended(s, idx) }; }); },
  openTidyModal(kind, keys, name, month) {
    const en = I.isEn(), rows = this.archiveRows(keys); if (!rows.length) return;
    const data = app.globalData.data, idx = U.index(data), pl = n => n === 1 ? '' : 's';
    const defTitle = AR.defaultTitle(month ? { month, name } : { name, kind }, en);
    const keep = Math.max(0, plan.get().size - keys.length);
    const up = kind === 'archive' ? rows.filter(r => !r.past).length : 0;
    const unstamped = kind === 'archive' ? rows.filter(r => r.past && this.archFilmIds(r.f, idx).length && !this.archWatchedOn(r.f, r.iso, r.key, idx)).length : 0;
    this._tidyCtx = { kind, keys, name, month };
    this.setData({
      tidyOpen: true, tidyKind: kind,
      tidyHead: kind === 'snapshot' ? t('存一份快照') : t('收进档案'),
      tidyTitle: defTitle, tidyNote: '',
      tidyPre: kind === 'snapshot'
        ? (en ? 'Save ' + rows.length + ' screening' + pl(rows.length) + ' · current plan unchanged' : '存为快照 ' + rows.length + ' 场 · 当前排片不变')
        : (en ? 'Archive ' + rows.length + ' · ' + keep + ' stay in your plan' : '收进档案 ' + rows.length + ' 场 · 当前排片保留 ' + keep + ' 场'),
      tidyWarn: up ? (en ? 'Includes ' + up + ' upcoming screening' + pl(up) + ', which will leave your plan.' : '其中 ' + up + ' 场还没开场，收进档案后会移出当前排片。') : '',
      tidyStampTxt: unstamped ? (en ? unstamped + ' finished screening' + pl(unstamped) + ' not stamped yet — I saw them, stamp now' : unstamped + ' 场散场了还没盖章，我都看了，顺便盖章') : '',
      tidyStampOn: false
    });
  },
  closeTidyModal() { this._tidyCtx = null; this.setData({ tidyOpen: false }); },
  onTidyTitle(e) { this.setData({ tidyTitle: e.detail.value }); },
  onTidyNote(e) { this.setData({ tidyNote: e.detail.value }); },
  toggleTidyStamp() { this.setData({ tidyStampOn: !this.data.tidyStampOn }); },
  tidyConfirm() {
    const ctx = this._tidyCtx; if (!ctx) return;
    const title = String(this.data.tidyTitle || '').trim(), note = String(this.data.tidyNote || '').trim(), stampOn = !!this.data.tidyStampOn;
    this.closeTidyModal();
    this.archiveDo(ctx.kind, ctx.keys, ctx.name, ctx.month, { title, note, stampOn });
  },
  archiveAsk(keys, name, month) { this.openTidyModal('archive', keys, name, month); },
  archiveDo(kind, keys, name, month, opts) {
    opts = opts || {};
    const en = I.isEn(), rows = this.archiveRows(keys); if (!rows.length) return;
    const data = app.globalData.data, idx = U.index(data);
    const a = Arch.copy(), now = Date.now(), pids = [...new Set(rows.map(r => r.p))];
    if (kind === 'snapshot') {
      const old = AR.snapshotsFor(a, pids[0] || '');
      if (old.length >= AR.SNAP_MAX) {
        if (!opts.skipSnapConfirm) {
          wx.showModal({
            title: en ? 'Replace oldest snapshot?' : '替换最早的快照？',
            content: en ? 'This programme already has ' + old.length + ' snapshots. Replace the oldest?' : '这个专题已有 ' + old.length + ' 份快照，替换最早的一份？',
            confirmText: en ? 'Replace' : '替换', confirmColor: '#8e2a22',
            success: r => { if (r.confirm) this.archiveDo(kind, keys, name, month, Object.assign({}, opts, { skipSnapConfirm: true })); }
          });
          return;
        }
        a[old[0].id] = { del: 1, t: now };
      }
    }
    const id = AR.newId(now), title = (opts.title && opts.title.trim()) || AR.defaultTitle(month ? { month, name } : { name, kind }, en), note = opts.note || '';
    a[id] = AR.make({ kind, now, title, note, progs: pids, rows });
    const stamped = kind === 'archive' && opts.stampOn ? this.archStampRows(rows, idx) : [];
    if (!Arch.put(a)) { this.archUnstamp(stamped); wx.showToast({ title: t('保存失败'), icon: 'none' }); return; }
    try { Stats.stat(kind === 'archive' ? 'plan_remove' : 'export', kind); } catch (e) { }
    if (kind === 'archive') {
      plan.removeMany(keys);
      this.undoShow(en ? 'Archived ' + rows.length : '已收进档案馆 · ' + rows.length + ' 场', () => { const b = Arch.copy(); b[id] = { del: 1, t: Date.now() }; Arch.put(b); this.archUnstamp(stamped); plan.addMany(keys); }, id);
    } else this.undoShow(en ? 'Snapshot saved' : '已存一份快照', null, id);
    this.build();
  },
  undoShow(txt, fn, viewId) {
    clearTimeout(this._undoT); this._undoFn = fn; this._undoView = viewId || '';
    this.setData({ undoTxt: txt, undoCan: !!fn, undoView: !!viewId });
    this._undoT = setTimeout(() => this.setData({ undoTxt: '' }), AR.KEEP_UNDO);
  },
  undoViewTap() { const id = this._undoView; this.setData({ undoTxt: '' }); if (id) wx.navigateTo({ url: '/packages/collect/archive-detail/archive-detail?id=' + id }); },
  tidyRun(keys, mode) {
    const n = plan.removeMany(keys);
    if (!n) return;
    try { Stats.stat('plan_remove', 'tidy-' + mode); } catch (e) { }
    this.undoShow(I.isEn() ? 'Removed ' + n + ' screening' + (n === 1 ? '' : 's') : '已移出 ' + n + ' 场排片', () => plan.addMany(keys));
  },
  tidyUndo() {
    clearTimeout(this._undoT);
    const fn = this._undoFn; this._undoFn = null;
    if (fn) fn();
    this.setData({ undoTxt: '' });
    wx.showToast({ title: t('已恢复'), icon: 'none' });
  },
  open(e) { wx.navigateTo({ url: '/pages/film/film?id=' + e.currentTarget.dataset.id }); },
  toSchedule() { wx.switchTab({ url: '/pages/schedule/schedule' }); },
  openGroupPlan() {
    const data = app.globalData.data, en = I.isEn();
    const OV = require('../../utils/overlap.js');
    let nick = '';
    try { nick = wx.getStorageSync('sk-group-nick') || (W.holder && W.holder()) || ''; } catch (e) { }
    const keys = (this._list || []).map(U.keyOf);
    const wants = data.films.filter(f => Want.isOn(f.id)).map(f => f.id);
    const code = OV.encodeRelay([{ n: nick || (en ? 'Me' : '我'), k: keys, w: wants }]);
    Stats.stat('share', 'group');
    wx.navigateTo({ url: '/pages/share/share?g=' + encodeURIComponent(code) });
  },
  onShareAppMessage(res) {
    if (res.from === 'button' && this.keys && this.keys.length) {
      return { title: t('我的观影日程') + (this.data.pf !== 'all' && this.data.progs.length ? ' · ' + this.data.planScopeName : '') + ' · ' + t(this.keys.length + ' 场电影'), path: '/pages/share/share?k=' + encodeURIComponent(this.keys.join('~')) };
    }
    return { title: t('麻雀观影护照 · 影展排片与观影日程'), path: '/pages/schedule/schedule' };
  }
});
