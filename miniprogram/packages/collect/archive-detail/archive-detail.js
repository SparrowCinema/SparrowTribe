// 排片档案详情（2026-12-02，与网站 #archive=<id> 一致）：扉页（档名、档期、备注、四个数字、热力条、趣味纪录）、按天的只读日程
// （看过 / 待核对 / 放弃 / 改期取消）、没看的加入想看、恢复到当前排片（先分类：可加回 / 已改期换新场次 / 已散场 / 已取消）、改名与备注、删除。
const U = require('../../../utils/util.js'), I = require('../../../utils/i18n.js'), W = require('../../../utils/watched.js'), Want = require('../../../utils/want.js'), plan = require('../../../utils/plan.js'), V = require('../utils/archview.js');
const app = getApp(), t = I.tr, AR = V.AR;
const md = iso => iso ? (+iso.slice(5, 7)) + '/' + (+iso.slice(8, 10)) : '';
const fd = at => { const d = new Date(at); return (d.getMonth() + 1) + '/' + d.getDate(); };
Page({
  data: { i: {}, ok: false, editOpen: false, editTitle: '', editNote: '' },
  onLoad(q) { this.id = q.id || ''; this.setData({ i: I.dict() }); this.off1 = V.Arch.onChange(() => this.build()); this.off2 = W.onChange(() => this.build()); this.off3 = app.onData(() => this.build()); },
  onUnload() { this.off1 && this.off1(); this.off2 && this.off2(); this.off3 && this.off3(); },
  onShow() { this.build(); },
  noop() { },
  build() {
    const data = app.globalData.data, e = V.Arch.all()[this.id];
    if (!data || !e || e.del) { this.setData({ ok: false }); return; }
    const idx = U.index(data), en = I.isEn(), tl = V.tally(e, data, idx), st = e.stats || {}, c = tl.ctx;
    // 第二版：理想排片 vs 最终排片对照（与网站 archCmpOf 一致：默认对照最近一份同专题快照，可切换或关闭）
    const ps = AR.partners(V.Arch.all(), this.id), pick = !ps.length || this.cmp === '' ? null : (ps.find(x => x.id === this.cmp) || ps[0]);
    let cmp = null, ctag = {};
    if (pick) {
      const me = Object.assign({ id: this.id }, e), a = pick.at <= me.at ? pick : me, b = a === pick ? me : pick, r = AR.compare(a, b);
      if (b.id === this.id) { r.added.forEach(k => ctag[k] = t('新增')); r.swapped.forEach(x => ctag[x[1]] = t('换场')); } else { r.dropped.forEach(k => ctag[k] = t('后来没留')); r.swapped.forEach(x => ctag[x[0]] = t('后来换场')); }
      const when = (x, k) => { const s = x.snap[k]; return s ? md(AR.isoOf(k, s[1])) + ' ' + AR.timeOf(k) : k; }, name = (x, k) => { const s = x.snap[k]; return s ? ((idx.F[s[0]] || {}).cn || (x.films[s[0]] || [])[0] || s[0]) + ' · ' + when(x, k) : k; };
      cmp = { sum: en ? (a.title || '') + ' ' + r.a + ' → ' + (b.title || '') + ' ' + r.b + ': kept ' + r.kept.length + ' · swapped ' + r.swapped.length + ' · added ' + r.added.length + ' · dropped ' + r.dropped.length : (a.title || '') + ' ' + r.a + ' 场 → ' + (b.title || '') + ' ' + r.b + ' 场：保留 ' + r.kept.length + ' · 换场 ' + r.swapped.length + ' · 新增 ' + r.added.length + ' · 没保留 ' + r.dropped.length,
        lists: [[t('换了场次'), r.swapped.map(x => name(a, x[0]) + ' → ' + when(b, x[1]))], [t('没有保留'), r.dropped.map(k => name(a, k))], [t('后来新增'), r.added.map(k => name(b, k))]].filter(x => x[1].length).map(x => ({ t: x[0], v: x[1].join('；') })) };
    }
    this._cmpSum = cmp ? cmp.sum : '';
    wx.setNavigationBarTitle({ title: e.title || t('排片档案') });
    const sameYear = AR.list(V.Arch.all()).filter(x => x.kind === 'archive' && (x.range[1] || '').slice(0, 4) === (e.range[1] || '').slice(0, 4)).reverse();
    const no = e.kind === 'snapshot' ? 'SNAPSHOT' : 'No.' + (e.range[1] || '').slice(0, 4) + '-' + String(Math.max(1, sameYear.findIndex(x => x.id === this.id) + 1)).padStart(2, '0');
    const maxH = Math.max(1, ...(st.heat || [0]));
    const recs = [st.maxDay > 1 ? (en ? 'Up to ' + st.maxDay + ' a day' : '单日最多 ' + st.maxDay + ' 场') : '', st.gap >= 0 && st.maxDay > 1 ? (en ? 'Tightest gap ' + st.gap + ' min' : '最短转场 ' + st.gap + ' 分钟') : '', st.late ? (en ? 'Latest finish ' + st.late : '最晚散场 ' + st.late) : ''].filter(Boolean).join(' · ');
    const byDay = {}; tl.rows.forEach(r => { (byDay[r.iso] = byDay[r.iso] || []).push(r); });
    const keys = Object.keys(byDay).sort(), many = keys.length > 30;
    const days = keys.filter((d, di) => !many || this.allDays || di < 3).map(d => ({ d: md(d), wk: d ? U.wk(md(d), +d.slice(0, 4)) : '', cnt: en ? byDay[d].length + '' : byDay[d].length + ' 场', items: byDay[d].map(r => {
      const f = idx.F[r.f] || {}, past = c.isPastRow(r), s = r.ev ? 'ev' : r.watched ? 'seen' : r.skip ? 'skip' : past ? 'check' : 'plan';
      return { key: r.key, f: r.f, t: r.t, cn: f.cn || r.cn || r.f, ed: f.version || r.ed, place: V.place(idx, r.v, r.h), s, ctag: ctag[r.key] || '', score: r.watched && r.watched.r ? (r.watched.r / 2).toFixed(1).replace('.0', '') + '★' : '', mv: r.moved === 'cancel' ? t('已取消') : r.moved === 'moved' ? t('已改期') : '' };
    }) }));
    const range = e.range[0] ? md(e.range[0]) + (e.range[1] && e.range[1] !== e.range[0] ? ' – ' + md(e.range[1]) : '') : '';
    const canRestore = tl.rows.some(r => !c.isPastRow(r));
    this.setData({ ok: true, no, title: e.title || t('我的排片'), range: range + (e.progs.length ? ' · ' + e.progs.map(p => (idx.PG[p] || {}).name).filter(Boolean).join('、') : ''), note: e.note,
      n: tl.n, seen: tl.seen, venues: st.venues || 0, hours: st.min ? Math.round(st.min / 6) / 10 : 0, heat: (st.heat || []).length > 1 ? st.heat.map(v => (0.12 + v / maxH * 0.88).toFixed(2)) : [], recs,
      checkTxt: tl.check ? (en ? tl.check + ' finished screening' + (tl.check === 1 ? '' : 's') + ' not in your passport yet. Stamp the ones you saw, skip the rest.' : tl.check + ' 场散场了还没盖章，看过的点「盖章」，没去的点「放弃」。') : '',
      days, moreDays: many && !this.allDays ? (en ? 'Show all ' + keys.length + ' days' : '展开全部 ' + keys.length + ' 天') : '',
      cmpChips: ps.length ? ps.map(p => ({ id: p.id, txt: (p.title || t('快照')) + ' · ' + fd(p.at), on: !!pick && pick.id === p.id })) : [], cmpOff: !pick, cmp,
      wantTxt: tl.miss.length ? (en ? 'Add ' + tl.miss.length + ' unseen to watchlist' : '没看的 ' + tl.miss.length + ' 部加入想看') : '', canRestore });
    this._tl = tl; this._data = data; this._idx = idx;
  },
  setCmp(e) { this.cmp = e.currentTarget.dataset.id; this.build(); },
  // 战报长图（shared/archive-poster.js，与网站同版式；小程序页脚用小程序码）
  report() {
    if (this.busy || !this._tl) return; const data = this._data, idx = this._idx, e = V.Arch.all()[this.id]; if (!e) return;
    const R = require('../../../utils/recap.js'), AP = require('../utils/archive-poster.js'), en = I.isEn(), st = e.stats || {}, c = this._tl.ctx;
    const byDay = {}; this._tl.rows.forEach(r => { (byDay[r.iso] = byDay[r.iso] || []).push(r); });
    const days = Object.keys(byDay).sort().map(d => ({ d: md(d), wk: d ? U.wk(md(d), +d.slice(0, 4)) : '', items: byDay[d].map(r => ({ t: r.t, title: (idx.F[r.f] || {}).cn || r.cn || r.f, ed: (idx.F[r.f] || {}).version || r.ed, place: V.place(idx, r.v, r.h), st: r.watched ? 'seen' : r.skip ? 'skip' : c.isPastRow(r) ? 'check' : 'plan', score: r.watched && r.watched.r ? (r.watched.r / 2).toFixed(1).replace('.0', '') + '★' : '' })) }));
    const o = { title: this.data.title, range: [(e.range[0] || '').slice(0, 4), this.data.range].filter(Boolean).join(' · '), note: e.note, kicker: e.kind === 'snapshot' ? 'SPARROW FILM PASSPORT · PLAN SNAPSHOT' : 'SPARROW FILM PASSPORT · PLAN ARCHIVE',
      stats: [[this.data.n, t('选了')], [this.data.seen, t('看过')], [this.data.venues, t('家影院')], [this.data.hours, t('小时')]], heat: st.heat || [], recs: this.data.recs, cmp: this._cmpSum, days, T: t, en, footLine: t('长按识别小程序码，整理你的影展排片') };
    this.busy = true; wx.showLoading({ title: t('正在生成…'), mask: true });
    const fail = () => { this.busy = false; wx.hideLoading(); wx.showToast({ title: t('图片生成失败，请稍后再试'), icon: 'none' }); };
    wx.createSelectorQuery().in(this).select('#arc-canvas').fields({ node: true, size: true }).exec(async res => { try {
      const canvas = res && res[0] && res[0].node; if (!canvas) return fail();
      const load = src => new Promise(r => { const im = canvas.createImage(); im.onload = () => r(im); im.onerror = () => r(null); im.src = src; });
      o.marks = await Promise.all(['/images/brand/sparrow-movies-sq.png', '/images/brand/sparrow-tribe-sq.png'].map(load)); o.qrImg = await load('/images/brand/miniprogram-code.jpg');
      const k = 0.8, c0 = canvas.getContext('2d'), H = AP.size(c0, o); canvas.width = Math.round(AP.W * k); canvas.height = Math.round(H * k); const cc = canvas.getContext('2d'); cc.scale(k, k); AP.draw(cc, o, R);
      wx.canvasToTempFilePath({ canvas, fileType: 'png', success: r => { this.busy = false; wx.hideLoading(); wx.previewImage({ urls: [r.tempFilePath], current: r.tempFilePath }); }, fail });
    } catch (err) { fail(); } });
  },
  // 分享这份档案：沿用排片分享页（pages/share?k=场次键），改期的场次按变更记录换成新场次
  onShareAppMessage() {
    const e = V.Arch.all()[this.id]; if (!e || e.del) return { title: t('麻雀观影护照'), path: '/pages/schedule/schedule' };
    const ch = (this._data && this._data.changes) || {}, ks = Object.keys(e.snap).map(k => ch[k] && ch[k].to ? ch[k].to : k).slice(0, 150);
    return { title: (I.isEn() ? 'My plan archive · ' : '我的排片档案 · ') + (e.title || ''), path: '/pages/share/share?k=' + encodeURIComponent(ks.join('~')) };
  },
  showAll() { this.allDays = true; this.build(); },
  open(e) { wx.navigateTo({ url: '/pages/film/film?id=' + e.currentTarget.dataset.f }); },
  stamp(e) { const r = (this._tl.rows || []).find(x => x.key === e.currentTarget.dataset.key); if (r && V.stamp(r, this._idx).length) wx.showToast({ title: t('已盖章'), icon: 'none' }); this.build(); },
  skip(e) { const k = e.currentTarget.dataset.key, a = V.Arch.copy(), x = a[this.id]; if (!x) return; if (x.skip[k]) delete x.skip[k]; else x.skip[k] = 1; x.t = Date.now(); V.Arch.put(a); },
  wantAll() { const ids = (this._tl && this._tl.miss) || []; ids.forEach(f => Want.set(f, true)); wx.showToast({ title: ids.length ? (I.isEn() ? 'Added ' + ids.length : '已加入想看 · ' + ids.length + ' 部') : t('都已经在想看里了'), icon: 'none' }); this.build(); },
  restore() {
    if (!this.data.canRestore) return;
    const e = V.Arch.all()[this.id]; if (!e) return; const en = I.isEn(), c = V.ctx(this._data, this._idx), pk = plan.get();
    const res = AR.planRestore(e, null, { exists: k => c.byKey.has(k), resolve: c.resolve, isPast: k => { const s = c.byKey.get(k); return !s || U.ended(s, this._idx); }, picked: k => pk.has(k) });
    const add = res.ok.length + res.moved.length;
    const lines = [res.ok.length ? (en ? res.ok.length + ' can go back' : '可以加回 ' + res.ok.length + ' 场') : '', res.moved.length ? (en ? res.moved.length + ' rescheduled — new times will be added' : '已改期 ' + res.moved.length + ' 场，会换成新场次') : '', res.have.length ? (en ? res.have.length + ' already in your plan' : '已在当前排片 ' + res.have.length + ' 场') : '', res.past.length ? (en ? res.past.length + ' already over, kept here' : '已散场 ' + res.past.length + ' 场，留在档案里') : '', res.gone.length ? (en ? res.gone.length + ' cancelled' : '已取消 ' + res.gone.length + ' 场') : ''].filter(Boolean).join('\n');
    if (!add) { wx.showModal({ title: t('恢复到当前排片'), content: lines || t('没有可以加回的场次。'), showCancel: false }); return; }
    wx.showModal({ title: t('恢复到当前排片'), content: lines, confirmText: en ? 'Add ' + add : '加回 ' + add + ' 场', confirmColor: '#8e2a22', success: r => {
      if (!r.confirm) return; const a = V.Arch.copy(), x = a[this.id]; if (!x) return;
      res.ok.concat(res.moved.map(m => m[0])).forEach(k => { delete x.out[k]; }); x.t = Date.now(); V.Arch.put(a);
      plan.addMany(res.ok.concat(res.moved.map(m => m[1])));
      wx.showToast({ title: en ? 'Added ' + add + ' back' : '已加回 ' + add + ' 场', icon: 'none' });
    } });
  },
  edit() {
    const x = V.Arch.all()[this.id]; if (!x || x.del) return;
    this.setData({ editOpen: true, editTitle: x.title || '', editNote: x.note || '' });
  },
  closeEdit() { this.setData({ editOpen: false }); },
  onEditTitle(e) { this.setData({ editTitle: e.detail.value }); },
  onEditNote(e) { this.setData({ editNote: e.detail.value }); },
  saveEdit() {
    const a = V.Arch.copy(), y = a[this.id]; if (!y || y.del) { this.setData({ editOpen: false }); return; }
    const nm = String(this.data.editTitle || '').trim().slice(0, 40), nt = String(this.data.editNote || '').trim().slice(0, 120);
    y.title = nm || y.title; y.note = nt; y.t = Date.now();
    V.Arch.put(a);
    this.setData({ editOpen: false });
    wx.showToast({ title: I.isEn() ? 'Saved' : '已保存', icon: 'none' });
  },
  del() {
    const x = V.Arch.all()[this.id]; if (!x) return; const en = I.isEn();
    wx.showModal({ title: en ? 'Delete this archive?' : '删除这份档案？', content: en ? 'Its screenings will not return to your plan.' : '「' + x.title + '」里的场次不会回到当前排片。', confirmText: en ? 'Delete' : '删除', confirmColor: '#8e2a22', success: r => {
      if (!r.confirm) return;
      const a = V.Arch.copy(), prev = JSON.parse(JSON.stringify(a[this.id]));
      a[this.id] = { del: 1, t: Date.now() }; V.Arch.put(a);
      app.globalData.archUndo = { id: this.id, prev, at: Date.now() };
      wx.navigateBack({ fail: () => wx.redirectTo({ url: '/packages/collect/archive/archive' }) });
    } });
  }
});
