// 排片档案馆书架（2026-12-02，与网站 #archive 一致）：按年份排列，每份档案是一本书脊（复用往期专题书脊，颜色按专题 id 固定），快照细一号、颜色浅一点。
const U = require('../../../utils/util.js'), I = require('../../../utils/i18n.js'), Lib = require('../../../utils/library.js'), W = require('../../../utils/watched.js'), SY = require('../../../utils/sync.js'), V = require('../utils/archview.js');
const app = getApp(), t = I.tr;
Page({
  data: { i: {}, groups: [], years: [], yf: '', empty: true, undoTxt: '' },
  onLoad() { this.setData({ i: I.dict() }); this.off1 = V.Arch.onChange(() => this.build()); this.off2 = W.onChange(() => this.build()); this.off3 = app.onData(() => this.build()); },
  onUnload() { clearTimeout(this._undoT); this.off1 && this.off1(); this.off2 && this.off2(); this.off3 && this.off3(); },
  onShow() {
    wx.setNavigationBarTitle({ title: t('排片档案馆') });
    this.build();
    if (SY && SY.stale && SY.stale()) SY.quiet();
    const u = app.globalData && app.globalData.archUndo;
    if (u && Date.now() - u.at < V.AR.KEEP_UNDO * 2) {
      app.globalData.archUndo = null;
      this._undo = u;
      clearTimeout(this._undoT);
      this.setData({ undoTxt: t('档案已删除') });
      this._undoT = setTimeout(() => { this._undo = null; this.setData({ undoTxt: '' }); }, V.AR.KEEP_UNDO);
    }
  },
  undoDel() {
    clearTimeout(this._undoT);
    const u = this._undo; this._undo = null;
    this.setData({ undoTxt: '' });
    if (!u || !u.id || !u.prev) return;
    const a = V.Arch.copy();
    a[u.id] = Object.assign(u.prev, { t: Date.now() });
    V.Arch.put(a);
    wx.showToast({ title: t('已恢复'), icon: 'none' });
  },
  build() {
    const data = app.globalData.data; if (!data) return;
    const idx = U.index(data), en = I.isEn(), all = V.AR.byYear(V.Arch.all()), years = all.map(g => g.year);
    const yf = years.includes(this.data.yf) ? this.data.yf : '';
    const groups = all.filter(g => !yf || g.year === yf).map(g => ({ year: g.year, cnt: en ? g.items.length + '' : g.items.length + ' 份', items: g.items.map(e => {
      const pid = e.progs[0], p = idx.PG[pid] || {}, st = Lib.spineStyle(pid || e.id), tl = V.tally(e, data, idx);
      const name = (e.title || t('我的排片')).replace(/^我的(?=.{2})/, '').replace(/^My (?=.{2})/, '');
      return { id: e.id, snap: e.kind === 'snapshot', bg: st.bg, ink: st.ink, meta: (e.range[1] || '').slice(0, 7).replace('-', '.'), sub: e.kind === 'snapshot' ? t('快照') : (en ? 'Seen ' : '看过 ') + tl.seen + '/' + tl.n, name: Lib.spineTitle(name), art: V.abs(p.cardCover || p.cover || ''), ch: name[0] || '', en };
    }) }));
    this.setData({ groups, years, yf, empty: !all.length });
  },
  setYear(e) { this.setData({ yf: e.currentTarget.dataset.y }); this.build(); },
  open(e) { wx.navigateTo({ url: '/packages/collect/archive-detail/archive-detail?id=' + e.currentTarget.dataset.id }); },
  toPlan() { wx.navigateBack({ fail: () => wx.navigateTo({ url: '/pages/plan/plan' }) }); }
});
