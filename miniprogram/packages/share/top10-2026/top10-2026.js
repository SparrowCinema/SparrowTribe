const U = require('../../../utils/util.js');
const W = require('../../../utils/watched.js');
const Want = require('../../../utils/want.js');
const Sync = require('../../../utils/sync.js');
const I = require('../../../utils/i18n.js');
const CFG = require('../../../utils/cfg.js');
const AV = require('../utils/annual-vote.js');
const AP = require('../utils/annual-poster.js');
const t = I.tr;
const app = getApp();

const DRAFT_KEY = 'sk-annual-top10-2026-v1';
const RECEIPT_KEY = 'sk-annual-receipt-2026-v1';

function defaultDraft() {
  return {
    picks: [],
    bonus: [],
    blurbs: {},
    unordered: false,
    layout: 'tiers',
    theme: 'paper',
    showRank: true,
    showBonus: true,
    showHolder: true,
    title: '',
    subtitle: ''
  };
}

function loadDraft() {
  try {
    const raw = wx.getStorageSync(DRAFT_KEY);
    if (raw && typeof raw === 'object') {
      const d = Object.assign(defaultDraft(), raw);
      if (!Array.isArray(d.picks)) d.picks = [];
      if (!Array.isArray(d.bonus)) d.bonus = [];
      if (!d.blurbs || typeof d.blurbs !== 'object') d.blurbs = {};
      return d;
    }
  } catch (e) {}
  return defaultDraft();
}

function saveDraft(d) {
  try { wx.setStorageSync(DRAFT_KEY, d); } catch (e) {}
}

function loadReceipt() {
  try { return wx.getStorageSync(RECEIPT_KEY) || null; } catch (e) { return null; }
}

function saveReceipt(r) {
  try { r ? wx.setStorageSync(RECEIPT_KEY, r) : wx.removeStorageSync(RECEIPT_KEY); } catch (e) {}
}

function releaseStamp(f) {
  const s = String(f.releaseZh || f.release || '');
  const m = s.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
  if (m) return +m[1] * 10000 + +m[2] * 100 + +m[3];
  const m2 = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m2) return +m2[1] * 10000 + +m2[2] * 100 + +m2[3];
  return Number(f.y) ? Number(f.y) * 10000 : 0;
}

Page({
  data: {
    i: {},
    phase: 'voting',
    phaseDesc: '',
    ballotCount: null,
    voted: false,
    view: 'studio',
    lens: 'main',
    tabs: [],
    tab: 'cinema-2026',
    sort: 'default',
    q: '',
    expanded: false,
    gridFilms: [],
    picksView: [],
    bonusView: [],
    bonusMatches: [],
    bonusQ: '',
    dockSub: '',
    unordered: false,
    dockTab: 'layout',
    layout: 'tiers',
    theme: 'paper',
    showRank: true,
    showBonus: true,
    showHolder: true,
    title: '',
    subtitle: '',
    top1Blurb: '',
    customOpen: false,
    customCn: '',
    customDir: '',
    customY: '',
    bonusOpen: false,
    canSubmit: false,
    busy: false,
    exportBusy: false,
    voteTitle: '',
    voteDesc: '',
    statusMsg: '',
    statusErr: false,
    unwatchedN: 0,
    swapModal: false,
    swapIncomingName: '',
    duelModal: false,
    duelPct: 0,
    duelA: {},
    duelB: {},
    duelProgText: '',
    duelCanUndo: false,
    resCard: null,
    chartRows: []
  },

  onLoad() {
    CFG.bind(this);
    this.setData({ i: I.dict() });
    wx.setNavigationBarTitle({ title: t('2026 年度十佳票选') });
    this._draft = loadDraft();
    this._receipt = loadReceipt();
    this._remote = null;
    this._userView = false;
    this._swapIncoming = null;
    this._duelSorter = null;
    this.render();
    this.fetchRemote();
    this._offData = app.onData(() => this.render());
    this._offW = W.onChange(() => this.render());
  },

  onShow() {
    CFG.chrome();
    this.render();
  },

  onUnload() {
    this.__cfgOff && this.__cfgOff();
    this._offData && this._offData();
    this._offW && this._offW();
  },

  _ctx() {
    const data = app.globalData.data || { films: [], programmes: [], shows: [] };
    const idx = U.index(data);
    const films = (data.films || []).filter(f => f && !f.ev);
    const progs = data.programmes || [];
    const eligSet = AV.eligibleFilmIds(films, progs, 2026);
    const eligProgs = AV.eligibleProgrammes(progs, 2026).slice().sort((a, b) => (a.id === 'cinema-2026' ? -1 : b.id === 'cinema-2026' ? 1 : 0));
    return { data, idx, films, progs, eligSet, eligProgs };
  },

  _phase() {
    if (this._remote && this._remote.phase) return this._remote.phase;
    return AV.phaseOf(Date.now(), this._remote || {});
  },

  _resolve(it, idx) {
    if (!it) return null;
    const en = I.isEn();
    if (it.custom) {
      return { id: it.id, custom: true, name: it.cn || it.id, dir: it.dir || '', y: it.y || '', poster: '' };
    }
    const f = idx.F[it.id];
    if (!f) return { id: it.id, custom: false, name: it.id, dir: '', y: '', poster: '' };
    return { id: f.id, custom: false, name: en ? (f.en || f.cn) : f.cn, dir: f.dir || '', y: f.y || '', poster: U.thumb(f) };
  },

  render() {
    const { idx, films, eligSet, eligProgs } = this._ctx();
    const d = this._draft || loadDraft();
    const en = I.isEn();
    const phase = this._phase();
    const wAll = W.all();

    const watchedElig = films
      .filter(f => eligSet.has(f.id) && wAll[f.id] && !wAll[f.id].del && wAll[f.id].d)
      .sort((a, b) => (Number(wAll[b.id].r) || 0) - (Number(wAll[a.id].r) || 0) || String(wAll[b.id].d || '').localeCompare(String(wAll[a.id].d || '')));

    const tabs = [];
    if (watchedElig.length) tabs.push({ id: 'watched', label: t('我的已看') + ' (' + watchedElig.length + ')' });
    eligProgs.forEach(p => {
      const label = p.id === 'cinema-2026' ? t('2026 院线') : (en && p.en ? p.en : p.name.replace(/^2026/, ''));
      tabs.push({ id: p.id, label });
    });

    let tab = this.data.tab;
    if (tab === 'watched' && !watchedElig.length) tab = (eligProgs[0] && eligProgs[0].id) || 'cinema-2026';
    if (!tabs.some(x => x.id === tab) && tabs.length) tab = tabs[0].id;

    const q = String(this.data.q || '').trim().toLowerCase();
    let list = [];
    if (q) {
      list = films.filter(f => eligSet.has(f.id) && (
        String(f.cn || '').toLowerCase().includes(q) ||
        String(f.en || '').toLowerCase().includes(q) ||
        String(f.o || '').toLowerCase().includes(q) ||
        String(f.dir || '').toLowerCase().includes(q)
      ));
    } else if (tab === 'watched') {
      list = watchedElig;
    } else {
      const p = idx.PG && idx.PG[tab];
      if (p) {
        const mem = new Set(Array.isArray(p.members) ? p.members : []);
        const secs = p.sections && typeof p.sections === 'object' ? p.sections : {};
        list = films.filter(f => eligSet.has(f.id) && (f.prog === p.id || mem.has(f.id) || Object.prototype.hasOwnProperty.call(secs, f.id)));
      } else {
        list = films.filter(f => eligSet.has(f.id));
      }
    }

    const sort = this.data.sort;
    if (sort === 'early') list = list.slice().sort((a, b) => (releaseStamp(a) || 99999999) - (releaseStamp(b) || 99999999));
    else if (sort === 'late') list = list.slice().sort((a, b) => releaseStamp(b) - releaseStamp(a));
    else if (tab !== 'watched' && !q) {
      list = list.slice().sort((a, b) => {
        const wa = wAll[a.id] && !wAll[a.id].del && wAll[a.id].d ? 1 : 0;
        const wb = wAll[b.id] && !wAll[b.id].del && wAll[b.id].d ? 1 : 0;
        if (wa !== wb) return wb - wa;
        return releaseStamp(b) - releaseStamp(a);
      });
    }

    const rkMap = new Map(d.picks.map((it, i) => [it.id, i + 1]));
    const gridFilms = list.slice(0, this.data.expanded ? 120 : 40).map(f => ({
      id: f.id,
      name: en ? (f.en || f.cn) : f.cn,
      poster: U.thumb(f),
      rk: rkMap.get(f.id) || 0,
      seen: !!(wAll[f.id] && !wAll[f.id].del && wAll[f.id].d)
    }));

    const pts = AV.slotPoints(d.picks.length, d.unordered);
    const picksView = d.picks.map((it, i) => {
      const info = this._resolve(it, idx);
      const meta = it.custom
        ? t('仅个人海报')
        : [(d.unordered ? t('均分') : '+' + (pts[i] || 0) + ' ' + t('分')), info.dir].filter(Boolean).join(' · ');
      return Object.assign(info, { meta });
    });

    const bonusView = d.bonus.map(it => this._resolve(it, idx)).filter(Boolean);
    const bq = String(this.data.bonusQ || '').trim().toLowerCase();
    let bonusMatches = [];
    if (bq && d.bonus.length < 3) {
      const pSet = new Set(d.picks.map(x => x.id));
      const bSet = new Set(d.bonus.map(x => x.id));
      bonusMatches = films.filter(f => eligSet.has(f.id) && !pSet.has(f.id) && !bSet.has(f.id) && (
        String(f.cn || '').toLowerCase().includes(bq) || String(f.en || '').toLowerCase().includes(bq) || String(f.dir || '').toLowerCase().includes(bq)
      )).slice(0, 6).map(f => ({ id: f.id, name: en ? (f.en || f.cn) : f.cn }));
    }

    const official = AV.extractOfficialBallot(d, eligSet);
    const voted = !!(this._receipt && this._receipt.updatedAt);
    const unwatchedN = d.picks.filter(it => it && !it.custom && eligSet.has(it.id) && (!wAll[it.id] || wAll[it.id].del || !wAll[it.id].d)).length;

    const phaseDesc = phase === 'revealed'
      ? t('2026 观众年度十佳已揭晓')
      : phase === 'counting'
        ? t('投票已于 2027.01.31 截止 · 计票中，2027.02.02 统一开榜')
        : t('选出你的 2026 年度十佳：生成高清个人海报，同时提交计入麻雀观影护照年度总榜。');

    const voteTitle = phase === 'voting'
      ? (voted ? t('已计入 2026 观众总榜 · 封票前可更新') : t('提交参与 2026 观影护照年度十佳投票'))
      : phase === 'counting'
        ? t('投票已截止 · 等待 2027.02.02 开榜')
        : t('2026 观众年度十佳已揭晓');

    const voteDesc = phase === 'voting'
      ? (official.canSubmit
          ? t('将按当前顺位提交 ') + official.eligibleCount + t(' 部站内 2026 影片（所有有效选票一视同仁）。投票期不公开排名，2027.02.02 统一开榜。')
          : t('还差 ') + (3 - official.eligibleCount) + t(' 部 2026 站内片库影片即可提交总榜（满 3–10 部即可交票）。'))
      : t('个人年度十佳海报随时可继续编辑与保存。');

    const top1Id = d.picks[0] ? d.picks[0].id : '';
    const view = phase === 'revealed' && !this._userView ? 'results' : this.data.view;

    // Revealed results computation
    let resCard = null;
    let chartRows = [];
    if (phase === 'revealed' && this._remote && Array.isArray(this._remote.films)) {
      const raw = this._remote.films;
      const byMain = raw.filter(x => x.voters > 0).slice().sort((a, b) => b.score - a.score || b.firsts - a.firsts || b.top3 - a.top3 || b.voters - a.voters);
      const byConsensus = raw.filter(x => x.voters > 0).slice().sort((a, b) => b.voters - a.voters || b.score - a.score);
      const byFirsts = raw.filter(x => x.firsts > 0).slice().sort((a, b) => b.firsts - a.firsts || b.top3 - a.top3 || b.score - a.score);
      const byBonus = raw.filter(x => x.bonus > 0).slice().sort((a, b) => b.bonus - a.bonus || b.voters - a.voters);
      const lens = this.data.lens;
      const active = lens === 'consensus' ? byConsensus : lens === 'firsts' ? byFirsts : lens === 'bonus' ? byBonus : byMain;
      chartRows = active.slice(0, 30).map((r, i) => {
        const f = idx.F[r.id];
        return {
          id: r.id,
          rkStr: String(i + 1).padStart(2, '0'),
          name: f ? (en ? (f.en || f.cn) : f.cn) : r.id,
          poster: f ? U.thumb(f) : '',
          meta: [f && f.dir, r.voters + t(' 人选入'), r.firsts ? r.firsts + t(' 次 #1') : ''].filter(Boolean).join(' · '),
          quote: Array.isArray(r.blurbs) && r.blurbs[0] ? r.blurbs[0] : '',
          val: lens === 'consensus' ? r.voters : lens === 'firsts' ? r.firsts : lens === 'bonus' ? r.bonus : r.score,
          unit: lens === 'consensus' ? t('人票选') : lens === 'firsts' ? t('次第一') : lens === 'bonus' ? t('次提及') : t('分')
        };
      });

      const mine = this._remote.mine;
      if (mine && Array.isArray(mine.picks) && mine.picks.length) {
        const res = AV.resonance(mine, byMain);
        const wolves = AV.loneWolfBadges(mine, byMain).map(w => {
          const f = idx.F[w.id];
          const nm = f ? (en ? (f.en || f.cn) : f.cn) : w.id;
          return w.kind === 'sole_voter' ? t('独行侠 · 唯一把《') + nm + t('》送进年度十佳的人') : t('唯一把《') + nm + t('》排在第 1 名的人');
        });
        const twins = (this._remote.twins || []).map((tw, i) => ({
          head: t('匿名品味双生子 #') + (i + 1) + ' · ' + t('重合度 ') + tw.pct + '% · ' + t('共同选了 ') + tw.sharedCount + t(' 部'),
          recs: (tw.recs || []).map(id => {
            const f = idx.F[id];
            return f ? { id, name: en ? (f.en || f.cn) : f.cn, wanted: Want.isOn(id) } : null;
          }).filter(Boolean)
        }));
        resCard = {
          pct: res.pct,
          archetype: en ? res.archetypeEn : res.archetype,
          line: t('你的年度十佳与全站观众总榜 Top 10 命中 ') + res.matched + t(' 部。'),
          wolves,
          twins
        };
      }
    }

    this.setData({
      phase,
      phaseDesc,
      ballotCount: this._remote && typeof this._remote.ballotCount === 'number' ? this._remote.ballotCount : null,
      voted,
      view,
      tabs,
      tab,
      gridFilms,
      picksView,
      bonusView,
      bonusMatches,
      dockSub: t('站内有效 ') + official.eligibleCount + t(' 部') + (official.customCount ? ' · ' + t('自填 ') + official.customCount + t(' 部') : ''),
      unordered: !!d.unordered,
      layout: d.layout || 'tiers',
      theme: d.theme || 'paper',
      showRank: d.showRank !== false,
      showBonus: d.showBonus !== false,
      showHolder: d.showHolder !== false,
      title: d.title || '',
      subtitle: d.subtitle || '',
      top1Blurb: top1Id ? ((d.blurbs && d.blurbs[top1Id]) || '') : '',
      canSubmit: official.canSubmit,
      voteTitle,
      voteDesc,
      unwatchedN,
      resCard,
      chartRows
    });
  },

  async fetchRemote() {
    try {
      const st = Sync.state();
      const res = (await wx.cloud.callFunction({
        name: 'taste',
        data: { action: 'annualResults', year: 2026, code: st && st.code ? st.code : null }
      })).result;
      if (res && res.ok) {
        this._remote = res;
        if (res.mine && Array.isArray(res.mine.picks) && res.mine.picks.length) {
          this._receipt = { updatedAt: res.mine.updatedAt, revision: res.mine.revision, picks: res.mine.picks };
          saveReceipt(this._receipt);
          if (!this._draft.picks.length) {
            this._draft.picks = res.mine.picks.map(id => ({ id, custom: false }));
            this._draft.bonus = (res.mine.bonus || []).map(id => ({ id, custom: false }));
            this._draft.unordered = !!res.mine.unordered;
            this._draft.blurbs = Object.assign({}, res.mine.blurbs || {});
            saveDraft(this._draft);
          }
        }
        this.render();
      }
    } catch (e) {}
  },

  noop() {},
  setView(e) { this._userView = true; this.setData({ view: e.currentTarget.dataset.v }); },
  setLens(e) { this.setData({ lens: e.currentTarget.dataset.l }, () => this.render()); },
  setTab(e) { this.setData({ tab: e.currentTarget.dataset.id }, () => this.render()); },
  setSort(e) { this.setData({ sort: e.currentTarget.dataset.s }, () => this.render()); },
  onSearch(e) { this.setData({ q: e.detail.value }, () => this.render()); },
  clearSearch() { this.setData({ q: '' }, () => this.render()); },
  toggleExpand() { this.setData({ expanded: !this.data.expanded }, () => this.render()); },
  toggleCustomOpen() { this.setData({ customOpen: !this.data.customOpen }); },
  toggleBonusOpen() { this.setData({ bonusOpen: !this.data.bonusOpen }); },
  onCustomCn(e) { this.setData({ customCn: e.detail.value }); },
  onCustomDir(e) { this.setData({ customDir: e.detail.value }); },
  onCustomY(e) { this.setData({ customY: e.detail.value }); },
  onBonusSearch(e) { this.setData({ bonusQ: e.detail.value }, () => this.render()); },
  setDockTab(e) { this.setData({ dockTab: e.currentTarget.dataset.t }); },

  scrollToStage() {
    wx.pageScrollTo({ selector: '#at-stage', duration: 280 });
  },

  togglePick(e) {
    const id = e.currentTarget.dataset.id;
    const d = this._draft;
    const idx = d.picks.findIndex(x => x.id === id);
    if (idx >= 0) {
      d.picks.splice(idx, 1);
      saveDraft(d);
      this.render();
      return;
    }
    if (d.picks.length >= 10) {
      const { idx: cidx } = this._ctx();
      const info = this._resolve({ id, custom: false }, cidx);
      this._swapIncoming = { id, custom: false };
      this.setData({ swapModal: true, swapIncomingName: info.name });
      return;
    }
    d.picks.push({ id, custom: false });
    d.bonus = d.bonus.filter(x => x.id !== id);
    saveDraft(d);
    this.render();
  },

  addCustom() {
    const cn = String(this.data.customCn || '').trim().slice(0, 80);
    if (!cn) { wx.showToast({ title: t('请输入片名'), icon: 'none' }); return; }
    const item = {
      id: 'custom-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      custom: true,
      cn,
      dir: String(this.data.customDir || '').trim().slice(0, 60),
      y: String(this.data.customY || '').trim().slice(0, 12)
    };
    const d = this._draft;
    if (d.picks.length >= 10) {
      this._swapIncoming = item;
      this.setData({ swapModal: true, swapIncomingName: cn, customCn: '', customDir: '', customY: '' });
      return;
    }
    d.picks.push(item);
    saveDraft(d);
    this.setData({ customCn: '', customDir: '', customY: '' });
    this.render();
    wx.showToast({ title: t('已加入个人海报'), icon: 'none' });
  },

  closeSwap() { this._swapIncoming = null; this.setData({ swapModal: false }); },
  confirmSwap(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const inc = this._swapIncoming;
    if (inc && idx >= 0 && idx < this._draft.picks.length) {
      this._draft.picks[idx] = inc;
      if (!inc.custom) this._draft.bonus = this._draft.bonus.filter(x => x.id !== inc.id);
      saveDraft(this._draft);
    }
    this._swapIncoming = null;
    this.setData({ swapModal: false });
    this.render();
  },

  addBonus(e) {
    const id = e.currentTarget.dataset.id;
    const d = this._draft;
    if (d.bonus.length < 3 && !d.bonus.some(x => x.id === id) && !d.picks.some(x => x.id === id)) {
      d.bonus.push({ id, custom: false });
      saveDraft(d);
      this.setData({ bonusQ: '' }, () => this.render());
    }
  },
  removeBonus(e) {
    const id = e.currentTarget.dataset.id;
    this._draft.bonus = this._draft.bonus.filter(x => x.id !== id);
    saveDraft(this._draft);
    this.render();
  },

  moveUp(e) {
    const i = Number(e.currentTarget.dataset.idx), d = this._draft;
    if (i > 0 && i < d.picks.length) {
      [d.picks[i - 1], d.picks[i]] = [d.picks[i], d.picks[i - 1]];
      saveDraft(d); this.render();
    }
  },
  moveDown(e) {
    const i = Number(e.currentTarget.dataset.idx), d = this._draft;
    if (i >= 0 && i < d.picks.length - 1) {
      [d.picks[i], d.picks[i + 1]] = [d.picks[i + 1], d.picks[i]];
      saveDraft(d); this.render();
    }
  },
  removePick(e) {
    const i = Number(e.currentTarget.dataset.idx), d = this._draft;
    if (i >= 0 && i < d.picks.length) {
      d.picks.splice(i, 1);
      saveDraft(d); this.render();
    }
  },
  clearAll() {
    wx.showModal({
      title: t('清空当前已选影片？'),
      success: r => {
        if (!r.confirm) return;
        this._draft.picks = []; this._draft.bonus = []; this._draft.blurbs = {};
        saveDraft(this._draft); this.render();
      }
    });
  },

  toggleUnordered() { this._draft.unordered = !this._draft.unordered; saveDraft(this._draft); this.render(); },
  setLayout(e) { this._draft.layout = e.currentTarget.dataset.v; saveDraft(this._draft); this.render(); },
  setTheme(e) { this._draft.theme = e.currentTarget.dataset.v; saveDraft(this._draft); this.render(); },
  toggleOpt(e) { const k = e.currentTarget.dataset.k; this._draft[k] = !(this._draft[k] !== false); saveDraft(this._draft); this.render(); },
  onTitle(e) { this._draft.title = e.detail.value; saveDraft(this._draft); },
  onSubtitle(e) { this._draft.subtitle = e.detail.value; saveDraft(this._draft); },
  onTop1Blurb(e) {
    const top1 = this._draft.picks[0];
    if (!top1) return;
    this._draft.blurbs[top1.id] = String(e.detail.value || '').slice(0, 40);
    saveDraft(this._draft);
  },

  // Pairwise Duel Sorter
  openDuel() {
    if (this._draft.picks.length < 3) return;
    const ids = this._draft.picks.map(x => x.id);
    this._duelMap = new Map(this._draft.picks.map(x => [x.id, x]));
    this._duelSorter = AV.createDuelSorter(ids);
    this._paintDuel();
  },
  _paintDuel() {
    const s = this._duelSorter;
    if (!s) return;
    const pair = s.next();
    const prog = s.progress();
    if (!pair) {
      const ordered = (s.state.result || []).map(id => this._duelMap.get(id)).filter(Boolean);
      this._draft.picks = ordered;
      this._draft.unordered = false;
      saveDraft(this._draft);
      this._duelSorter = null;
      this.setData({ duelModal: false });
      this.render();
      wx.showToast({ title: t('已完成两两 PK 排序'), icon: 'none' });
      return;
    }
    const { idx } = this._ctx();
    const a = this._resolve(this._duelMap.get(pair[0]), idx);
    const b = this._resolve(this._duelMap.get(pair[1]), idx);
    this.setData({
      duelModal: true,
      duelPct: prog.pct,
      duelA: Object.assign(a, { meta: [a.y, a.dir].filter(Boolean).join(' · ') }),
      duelB: Object.assign(b, { meta: [b.y, b.dir].filter(Boolean).join(' · ') }),
      duelProgText: t('进度约 ') + prog.pct + '%',
      duelCanUndo: prog.canUndo
    });
  },
  pickDuel(e) { if (this._duelSorter) { this._duelSorter.pick(e.currentTarget.dataset.id); this._paintDuel(); } },
  undoDuel() { if (this._duelSorter) { this._duelSorter.undo(); this._paintDuel(); } },
  closeDuel() { this._duelSorter = null; this.setData({ duelModal: false }); },

  async submitBallot() {
    if (this.data.busy || !this.data.canSubmit) return;
    const { eligSet } = this._ctx();
    const official = AV.extractOfficialBallot(this._draft, eligSet);
    if (!official.canSubmit) {
      wx.showToast({ title: t('至少选择 3 部 2026 站内片库影片'), icon: 'none' });
      return;
    }
    this.setData({ busy: true, statusMsg: t('正在提交选票…'), statusErr: false });
    try {
      let st = Sync.state();
      if (!st || !st.code) {
        await Sync.start();
        st = Sync.state();
      }
      if (!st || !st.code) throw new Error(t('请先在「我的」开启微信同步'));
      await Sync.syncBeforeVote();
      const rev = Date.now();
      const res = (await wx.cloud.callFunction({
        name: 'taste',
        data: {
          action: 'annualSubmit',
          code: st.code,
          year: 2026,
          unordered: official.unordered,
          picks: official.picks,
          bonus: official.bonus,
          blurbs: official.blurbs,
          revision: rev
        }
      })).result;
      if (!res || !res.ok) {
        const msg = res && res.reason === 'closed' ? t('投票已截止') : res && res.reason === 'rate_limited' ? t('操作太频繁，请稍后再试') : t('提交失败，请稍后重试');
        throw new Error(msg);
      }
      this._receipt = { updatedAt: res.updatedAt || new Date().toISOString(), revision: rev, picks: res.picks || official.picks };
      saveReceipt(this._receipt);
      this._remote = Object.assign({}, this._remote || { ok: true, phase: 'voting' }, { ballotCount: res.ballotCount });
      this.setData({
        busy: false,
        statusMsg: t('提交成功！你是第 ') + (res.ballotCount || 1) + t(' 位 2026 年度评委，封票前可随时修改。'),
        statusErr: false
      });
      this.render();
      wx.showToast({ title: t('投票成功'), icon: 'success' });
    } catch (err) {
      this.setData({
        busy: false,
        statusMsg: (err && err.message) || t('提交失败，你仍可先保存个人十佳海报'),
        statusErr: true
      });
    }
  },

  markWatched() {
    const { eligSet } = this._ctx();
    const wAll = W.all();
    const nowD = new Date();
    const iso = nowD.getFullYear() === 2026
      ? nowD.getFullYear() + '-' + String(nowD.getMonth() + 1).padStart(2, '0') + '-' + String(nowD.getDate()).padStart(2, '0')
      : '2026-12-31';
    let added = 0;
    this._draft.picks.forEach(it => {
      if (!it || it.custom || !eligSet.has(it.id)) return;
      if (!wAll[it.id] || wAll[it.id].del || !wAll[it.id].d) {
        W.mark(it.id, iso);
        added++;
      }
    });
    if (added) {
      wx.showToast({ title: t('已将 ') + added + t(' 部影片存入 2026 护照'), icon: 'none' });
      this.render();
    }
  },

  copyText() {
    const { idx } = this._ctx();
    const txt = AV.formatTextList(this._draft, idx.F, { en: I.isEn() });
    wx.setClipboardData({ data: txt });
  },

  exportPoster() {
    if (this.data.exportBusy || !this._draft.picks.length) return;
    this.setData({ exportBusy: true });
    wx.showLoading({ title: t('正在绘制海报…'), mask: true });
    const q = wx.createSelectorQuery();
    q.select('#at-cv').fields({ node: true, size: true }).exec(async res => {
      try {
        const node = res && res[0] && res[0].node;
        if (!node) throw new Error('canvas unavailable');
        node.width = AP.W;
        node.height = AP.H;
        const ctx = node.getContext('2d');
        const { idx } = this._ctx();
        const d = this._draft;
        const en = I.isEn();
        const resolved = d.picks.slice(0, 10).map(it => this._resolve(it, idx)).filter(Boolean);

        const loadImg = url => new Promise(ok => {
          if (!url) return ok(null);
          const im = node.createImage();
          im.onload = () => ok(im);
          im.onerror = () => ok(null);
          im.src = url;
        });

        const imgs = await Promise.all(resolved.map(it => loadImg(it.poster)));
        const items = resolved.map((it, i) => ({
          id: it.id,
          title: it.name,
          dir: it.dir,
          y: it.y,
          img: imgs[i] || null,
          blurb: (d.blurbs && d.blurbs[it.id]) || '',
          custom: !!it.custom
        }));
        const bonus = d.bonus.slice(0, 3).map(it => this._resolve(it, idx)).filter(Boolean).map(it => ({ id: it.id, title: it.name }));

        AP.draw(ctx, {
          layout: d.layout || 'tiers',
          theme: d.theme || 'paper',
          title: d.title || (en ? 'My Best 10 of 2026' : '我的 2026 年度十佳'),
          subtitle: d.subtitle || '',
          holder: d.showHolder !== false ? W.holder() : '',
          unordered: !!d.unordered,
          showRank: d.showRank !== false,
          showBonus: d.showBonus !== false,
          voted: !!(this._receipt && this._receipt.updatedAt),
          items,
          bonus,
          en
        });

        wx.canvasToTempFilePath({
          canvas: node,
          width: AP.W,
          height: AP.H,
          destWidth: AP.W,
          destHeight: AP.H,
          fileType: 'png',
          success: out => {
            wx.hideLoading();
            this.setData({ exportBusy: false });
            wx.saveImageToPhotosAlbum({
              filePath: out.tempFilePath,
              success: () => wx.showToast({ title: t('已保存 4:5 高清海报到相册'), icon: 'success' }),
              fail: () => wx.previewImage({ urls: [out.tempFilePath] })
            });
          },
          fail: () => {
            wx.hideLoading();
            this.setData({ exportBusy: false });
            wx.showToast({ title: t('海报生成失败，请重试'), icon: 'none' });
          }
        });
      } catch (e) {
        wx.hideLoading();
        this.setData({ exportBusy: false });
        wx.showToast({ title: t('海报生成失败，请重试'), icon: 'none' });
      }
    });
  },

  toggleWant(e) {
    const id = e.currentTarget.dataset.id;
    Want.toggle(id);
    this.render();
  },
  openFilm(e) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: '/pages/film/film?id=' + encodeURIComponent(id) });
  },

  onShareAppMessage() {
    return {
      title: t('2026 年度十佳票选 · 生成你的年度十佳海报并参与麻雀观影护照总榜投票'),
      path: '/packages/share/top10-2026/top10-2026'
    };
  },
  onShareTimeline() {
    return {
      title: t('麻雀观影护照 2026 年度十佳票选 · 2027.01.31 封票 · 02.02 开榜')
    };
  }
});
