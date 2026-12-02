// 排片档案详情（2026-12-02，与网站 #archive=<id> 一致）：扉页（档名、档期、备注、四个数字、热力条、趣味纪录）、按天的只读日程
// （看过 / 待核对 / 放弃 / 改期取消）、没看的加入想看、恢复到当前排片（先分类：可加回 / 已改期换新场次 / 已散场 / 已取消）、改名与备注、删除。
const U = require('../../../utils/util.js'), I = require('../../../utils/i18n.js'), W = require('../../../utils/watched.js'), Want = require('../../../utils/want.js'), plan = require('../../../utils/plan.js'), V = require('../utils/archview.js');
const app = getApp(), t = I.tr, AR = V.AR;
const md = iso => iso ? (+iso.slice(5, 7)) + '/' + (+iso.slice(8, 10)) : '';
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
    wx.setNavigationBarTitle({ title: e.title || t('排片档案') });
    const sameYear = AR.list(V.Arch.all()).filter(x => x.kind === 'archive' && (x.range[1] || '').slice(0, 4) === (e.range[1] || '').slice(0, 4)).reverse();
    const no = e.kind === 'snapshot' ? 'SNAPSHOT' : 'No.' + (e.range[1] || '').slice(0, 4) + '-' + String(Math.max(1, sameYear.findIndex(x => x.id === this.id) + 1)).padStart(2, '0');
    const maxH = Math.max(1, ...(st.heat || [0]));
    const recs = [st.maxDay > 1 ? (en ? 'Up to ' + st.maxDay + ' a day' : '单日最多 ' + st.maxDay + ' 场') : '', st.gap >= 0 && st.maxDay > 1 ? (en ? 'Tightest gap ' + st.gap + ' min' : '最短转场 ' + st.gap + ' 分钟') : '', st.late ? (en ? 'Latest finish ' + st.late : '最晚散场 ' + st.late) : ''].filter(Boolean).join(' · ');
    const byDay = {}; tl.rows.forEach(r => { (byDay[r.iso] = byDay[r.iso] || []).push(r); });
    const keys = Object.keys(byDay).sort(), many = keys.length > 30;
    const days = keys.filter((d, di) => !many || this.allDays || di < 3).map(d => ({ d: md(d), wk: d ? U.wk(md(d), +d.slice(0, 4)) : '', cnt: en ? byDay[d].length + '' : byDay[d].length + ' 场', items: byDay[d].map(r => {
      const f = idx.F[r.f] || {}, past = c.isPastRow(r), s = r.ev ? 'ev' : r.watched ? 'seen' : r.skip ? 'skip' : past ? 'check' : 'plan';
      return { key: r.key, f: r.f, t: r.t, cn: f.cn || r.cn || r.f, ed: f.version || r.ed, place: V.place(idx, r.v, r.h), s, score: r.watched && r.watched.r ? (r.watched.r / 2).toFixed(1).replace('.0', '') + '★' : '', mv: r.moved === 'cancel' ? t('已取消') : r.moved === 'moved' ? t('已改期') : '' };
    }) }));
    const range = e.range[0] ? md(e.range[0]) + (e.range[1] && e.range[1] !== e.range[0] ? ' – ' + md(e.range[1]) : '') : '';
    const canRestore = tl.rows.some(r => !c.isPastRow(r));
    this.setData({ ok: true, no, title: e.title || t('我的排片'), range: range + (e.progs.length ? ' · ' + e.progs.map(p => (idx.PG[p] || {}).name).filter(Boolean).join('、') : ''), note: e.note,
      n: tl.n, seen: tl.seen, venues: st.venues || 0, hours: st.min ? Math.round(st.min / 6) / 10 : 0, heat: (st.heat || []).length > 1 ? st.heat.map(v => (0.12 + v / maxH * 0.88).toFixed(2)) : [], recs,
      checkTxt: tl.check ? (en ? tl.check + ' finished screening' + (tl.check === 1 ? '' : 's') + ' not in your passport yet. Stamp the ones you saw, skip the rest.' : tl.check + ' 场散场了还没盖章，看过的点「盖章」，没去的点「放弃」。') : '',
      days, moreDays: many && !this.allDays ? (en ? 'Show all ' + keys.length + ' days' : '展开全部 ' + keys.length + ' 天') : '',
      wantTxt: tl.miss.length ? (en ? 'Add ' + tl.miss.length + ' unseen to watchlist' : '没看的 ' + tl.miss.length + ' 部加入想看') : '', canRestore });
    this._tl = tl; this._data = data; this._idx = idx;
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
