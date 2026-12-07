const U = require('../../../utils/util.js');
const W = require('../../../utils/watched.js');
const Want = require('../../../utils/want.js');
const plan = require('../../../utils/plan.js');
const TC = require('../../../utils/taste-compare.js');
const I = require('../../../utils/i18n.js');
const cfg = require('../../../utils/cfg.js');
const t = I.tr;
const app = getApp();
const NICK_KEY = 'sk-tc-nick';

Page({
  data: {
    ps: '',
    i: {},
    mode: 'self',
    bad: false,
    nick: '',
    selfStats: null,
    capNote: '',
    cmp: null,
    quickOpen: false,
    scores: [2, 4, 6, 7, 8, 9, 10]
  },

  onLoad(q) {
    this.setData({ i: I.dict(), ps: cfg.pageStyle ? cfg.pageStyle() : '' });
    const raw = q && q.c ? decodeURIComponent(q.c) : '';
    let nick = '';
    try { nick = wx.getStorageSync(NICK_KEY) || (W.holder && W.holder()) || ''; } catch (e) { }
    this._code = raw;
    this.setData({ nick, mode: raw ? 'compare' : 'self' });
    wx.setNavigationBarTitle({ title: t(raw ? '电影口味对比' : '和朋友比比电影口味') });
    this.render();
    this._offW = W.onChange(() => this.render());
    this._offQ = Want.onChange(() => this.render());
  },

  onUnload() {
    this._offW && this._offW();
    this._offQ && this._offQ();
  },

  _localProfile(nickOverride) {
    const data = app.globalData.data || { films: [] };
    const idx = U.index(data);
    const nick = nickOverride !== undefined ? nickOverride : this.data.nick;
    return TC.buildProfile(W.all(), Want.all(), {
      nick,
      validFilm: id => !!idx.F[id]
    });
  },

  render() {
    const data = app.globalData.data || { films: [], shows: [] };
    const idx = U.index(data);
    const en = I.isEn();

    if (!this._code) {
      const prof = this._localProfile();
      const code = prof.w.length ? TC.encodeProfile(prof) : '';
      this._myCode = code;
      const ratedN = prof.w.filter(x => x.r > 0).length;
      const capNote = prof.t > TC.MAX_WATCHED
        ? (en ? 'Carrying your top ' + TC.MAX_WATCHED + ' rated & recent titles out of ' + prof.t + '.' : '你共看过 ' + prof.t + ' 部，已优先收入评分过与最近看过的 ' + TC.MAX_WATCHED + ' 部。')
        : '';
      this.setData({
        mode: 'self',
        bad: false,
        selfStats: { total: prof.t, rated: ratedN, want: prof.q.length, empty: !prof.w.length },
        capNote
      });
      return;
    }

    const theirs = TC.decodeProfile(this._code);
    if (!theirs || !theirs.w.length) {
      this.setData({ mode: 'compare', bad: true });
      return;
    }

    const mine = this._localProfile();
    const cmp = TC.compareProfiles(theirs, mine, { validFilm: id => !!idx.F[id] });
    const friendName = theirs.n || t('朋友');
    const wAll = W.all();

    const mapFilm = (id, extra) => {
      const f = idx.F[id];
      if (!f) return null;
      return Object.assign({
        id,
        cn: f.cn,
        y: f.y || '',
        sub: [f.y, f.dir].filter(Boolean).join(' · '),
        poster: U.posterUrl ? U.posterUrl(f, data) : (f.poster || '')
      }, extra || {});
    };

    const agreements = cmp.agreements.map(x => mapFilm(x.id, { rA: x.rA, rB: x.rB })).filter(Boolean);
    const clashes = cmp.clashes.map(x => mapFilm(x.id, { rA: x.rA, rB: x.rB, diff: x.diff })).filter(Boolean);
    const sharedWants = cmp.sharedWants.map(id => {
      const ns = data.shows.find(s => s.id === id && !U.ended(s, idx));
      return mapFilm(id, { nextTxt: ns ? (en ? 'Next ' + ns.d + ' ' + ns.t : '下一场 ' + ns.d + ' ' + ns.t) : '' });
    }).filter(Boolean);
    const faves = cmp.theirFavesForMe.map(x => mapFilm(x.id, { rA: x.r, wanted: Want.isOn(x.id) })).filter(Boolean);
    const quick = cmp.quickPickCandidates.map(x => {
      const rec = wAll[x.id];
      const on = !!(rec && !rec.del && rec.d);
      return mapFilm(x.id, {
        rA: x.rA,
        on,
        rB: on ? (rec.r || 0) : 0,
        taTag: x.rA ? (friendName + ' ' + x.rA + (en ? '/10' : ' 分')) : (friendName + ' ' + t('看过'))
      });
    }).filter(Boolean);

    this.setData({
      mode: 'compare',
      bad: false,
      cmp: {
        friendName,
        scoreTxt: cmp.score == null ? '—' : cmp.score + '%',
        verdict: en ? cmp.verdict.en : cmp.verdict.zh,
        verdictSub: en ? cmp.verdict.subEn : cmp.verdict.subZh,
        lowConf: cmp.confidence === 'low',
        commonN: cmp.common.length,
        sharedWantN: cmp.sharedWants.length,
        avgDiff: cmp.avgDiff != null ? String(cmp.avgDiff) : '—',
        theirsCount: cmp.theirsCount,
        needsQuick: cmp.needsQuickPick,
        agreements,
        clashes,
        sharedWants,
        faves,
        quick
      }
    });
  },

  onNick(e) {
    const val = (e.detail.value || '').trim().slice(0, 16);
    try { wx.setStorageSync(NICK_KEY, val); } catch (err) { }
    this.setData({ nick: val });
    const prof = this._localProfile(val);
    this._myCode = prof.w.length ? TC.encodeProfile(prof) : '';
  },

  copyWebLink() {
    const code = this._myCode;
    if (!code) return;
    wx.setClipboardData({
      data: 'https://sparrowcinema.org/#taste-compare=' + code,
      success: () => wx.showToast({ title: t('网页对比链接已复制'), icon: 'none' })
    });
  },

  toggleQuick() {
    this.setData({ quickOpen: !this.data.quickOpen });
  },

  toggleWatch(e) {
    const id = e.currentTarget.dataset.id;
    const data = app.globalData.data || { films: [], shows: [] };
    const idx = U.index(data);
    if (!idx.F[id]) return;
    const cur = W.get(id);
    if (cur && cur.d) {
      W.remove(id);
      wx.showToast({ title: t('已移出观影护照'), icon: 'none' });
    } else {
      const g = W.guess(id, data, idx, plan.get());
      W.set(id, { d: g.d, k: g.k, r: 0 });
      wx.showToast({ title: t('已收入观影护照'), icon: 'none' });
    }
  },

  setQuickRate(e) {
    const id = e.currentTarget.dataset.id;
    const r = Number(e.currentTarget.dataset.r) || 0;
    const data = app.globalData.data || { films: [], shows: [] };
    const idx = U.index(data);
    if (!idx.F[id]) return;
    const cur = W.get(id);
    const nextR = cur && cur.r === r ? 0 : r;
    if (cur && cur.d) {
      W.set(id, Object.assign({}, cur, { r: nextR }));
    } else {
      const g = W.guess(id, data, idx, plan.get());
      W.set(id, { d: g.d, k: g.k, r: nextR });
    }
  },

  toggleWant(e) {
    const id = e.currentTarget.dataset.id;
    const next = !Want.isOn(id);
    Want.set(id, next);
    wx.showToast({ title: t(next ? '已加入想看清单' : '已取消想看'), icon: 'none' });
  },

  openFilm(e) {
    wx.navigateTo({ url: '/pages/film/film?id=' + e.currentTarget.dataset.id });
  },

  toSelf() {
    wx.redirectTo({ url: '/packages/collect/taste-compare/taste-compare' });
  },

  toFilms() {
    wx.switchTab({ url: '/pages/films/films' });
  },

  onShareAppMessage() {
    const prof = this._localProfile();
    const code = this._code || (prof.w.length ? TC.encodeProfile(prof) : '');
    const name = this.data.nick || t('我');
    return {
      title: I.isEn() ? 'Compare film tastes with ' + name : '来测测你和 ' + name + ' 的电影口味契合度',
      path: code ? '/packages/collect/taste-compare/taste-compare?c=' + encodeURIComponent(code) : '/packages/collect/taste-compare/taste-compare'
    };
  }
});
