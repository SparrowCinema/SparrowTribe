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

const REV_CACHE_KEY = 'sparrow-annual-review-2026-v1';
const REV_QUOTA_KEY = 'sparrow-annual-review-rl-v1';
function revGet(key) { return wx.getStorageSync(key); }
function revSet(key, value) { wx.setStorageSync(key, value); }

const THINK_STEPS = [
  { zh: '梳理十佳片单', en: 'Reading your Best 10', centerZh: '正在梳理你的 2026 片单…', centerEn: 'Reading your 2026 picks…' },
  { zh: '捕捉情绪与母题', en: 'Tracing motifs & moods', centerZh: '正在捕捉影像脉络…', centerEn: 'Tracing recurring motifs…' },
  { zh: '凝练银幕人格', en: 'Shaping screen persona', centerZh: '正在凝练年度银幕人格…', centerEn: 'Shaping your screen persona…' },
  { zh: '落笔年度评语', en: 'Writing year-end notes', centerZh: '即将落笔成章…', centerEn: 'Converging into notes…' }
];

function defaultDraft() {
  return {
    picks: [],
    bonus: [],
    blurbs: {},
    unordered: false,
    layout: 'tiers',
    theme: 'paper',
    surface: 'auto',
    showRank: true,
    showBonus: true,
    showHolder: true,
    showSwatches: true,
    title: '',
    subtitle: '',
    t: 0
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
      d.t = Number.isFinite(+d.t) ? +d.t : 0;
      return d;
    }
  } catch (e) {}
  return defaultDraft();
}

function saveDraft(d, keepTime) {
  if (d && !keepTime) d.t = Date.now();
  try { wx.setStorageSync(DRAFT_KEY, d); } catch (e) {}
  try { require('../../../utils/tabbar.js').touch(); } catch (e) {}
  if (!keepTime) { try { Sync.changed && Sync.changed(); } catch (e) {} }
}

function loadReceipt() {
  try { return wx.getStorageSync(RECEIPT_KEY) || null; } catch (e) { return null; }
}

function saveReceipt(r) {
  try { r ? wx.setStorageSync(RECEIPT_KEY, r) : wx.removeStorageSync(RECEIPT_KEY); } catch (e) {}
  try { require('../../../utils/tabbar.js').touch(); } catch (e) {}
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
    tabsLeft: 0,
    shelf: [],
    tab: 'main-2026',
    scopeNote: '',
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
    surface: 'auto',
    themeList: [],
    surfaceList: [],
    showRank: true,
    showBonus: true,
    showHolder: true,
    showSwatches: true,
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
    previewUrl: '',
    previewBusy: false,
    previewMode: 'poster',
    previewIsLong: false,
    review: null,
    reviewParas: [],
    canGenRev: false,
    revBusy: false,
    revStep: 0,
    thinkNodes: [],
    thinkStatus: '',
    revMsg: '',
    revErr: false,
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
    this._imgCache = {};
    this._cvNode = null;
    this._pvTimer = null;
    this._revTimer = null;
    this._pvSeq = 0;
    this._pvKey = '';
    this.render();
    this.fetchRemote();
    this._offData = app.onData(() => this.render());
    this._offW = W.onChange(() => this.render());
    this._offSync = Sync.onStatus(() => {
      if (Sync.status && Sync.status.state !== 'ok') return;
      const fresh = loadDraft();
      if ((fresh.t || 0) !== (this._draft && this._draft.t || 0)) {
        this._draft = fresh;
        this.render();
      }
    });
    if (Sync.stale && Sync.stale()) Sync.quiet();
  },

  onShow() {
    CFG.chrome();
    const fresh = loadDraft();
    if ((fresh.t || 0) !== (this._draft && this._draft.t || 0)) this._draft = fresh;
    this.render();
    if (Sync.stale && Sync.stale()) Sync.quiet();
  },

  onUnload() {
    if (this._pvTimer) { clearTimeout(this._pvTimer); this._pvTimer = null; }
    if (this._revTimer) { clearInterval(this._revTimer); this._revTimer = null; }
    this.__cfgOff && this.__cfgOff();
    this._offData && this._offData();
    this._offW && this._offW();
    this._offSync && this._offSync();
  },

  _ctx() {
    const data = app.globalData.data || { films: [], programmes: [], shows: [] };
    const idx = U.index(data);
    const films = (data.films || []).filter(f => f && !f.ev);
    const progs = data.programmes || [];
    const pools = AV.cinemaPools(films, progs, 2026);
    const festProgs = AV.posterBrowseProgrammes(progs, 2026);
    const browseSet = new Set();
    pools.mainIds.forEach(id => browseSet.add(id));
    pools.rereleaseIds.forEach(id => browseSet.add(id));
    const festPidSet = new Set(festProgs.map(p => p.id));
    const festMem = new Set();
    festProgs.forEach(p => {
      if (p.sections && typeof p.sections === 'object') Object.keys(p.sections).forEach(id => festMem.add(id));
      if (Array.isArray(p.members)) p.members.forEach(id => festMem.add(id));
    });
    films.forEach(f => {
      if (festPidSet.has(f.prog) || festMem.has(f.id)) browseSet.add(f.id);
    });
    return { data, idx, films, progs, pools, festProgs, browseSet };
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

  // Native scroll views keep their nodes while picking. Save offsets only on
  // the page instance, without sending a setData for every scroll event.
  rememberTabs(e) { this._tabsLeft = Math.max(0, e.detail.scrollLeft); },
  rememberShelf(e) {
    const key = e.currentTarget.dataset.key;
    if (key === this.data.shelf[0]?.key) this._shelfLeft.set(key, Math.max(0, e.detail.scrollLeft));
  },
  pickerPatch(tab, tabs, gridFilms, q) {
    if (!this._shelfLeft) this._shelfLeft = new Map();
    if (this._pickerQuery !== q) {
      this._shelfLeft.delete(this._searchKey);
      this._searchSeq = (this._searchSeq || 0) + 1;
      this._searchKey = 'search:' + this._searchSeq;
      this._pickerQuery = q;
    }
    const key = q ? this._searchKey : tab;
    const patch = { tabsLeft: this._tabsLeft || 0 };
    if (JSON.stringify(tabs) !== JSON.stringify(this.data.tabs)) patch.tabs = tabs;
    // Key the single horizontal shelf so switching lists resets even when
    // the previous and next initial scroll-left bindings both equal zero.
    const old = this.data.shelf[0], left = this._shelfLeft.get(key) || 0;
    if (!old || old.key !== key || old.left !== left) {
      patch.shelf = [{ key, left }];
    }
    const prev = this.data.gridFilms;
    if (prev.length !== gridFilms.length || gridFilms.some((f, i) =>
      ['id', 'name', 'poster', 'corner'].some(k => f[k] !== prev[i][k]))) {
      patch.gridFilms = gridFilms;
    } else {
      gridFilms.forEach((f, i) => {
        if (prev[i].rk !== f.rk) patch['gridFilms[' + i + '].rk'] = f.rk;
      });
    }
    return patch;
  },

  render() {
    const { idx, films, pools, festProgs, browseSet } = this._ctx();
    const d = this._draft || loadDraft();
    const en = I.isEn();
    const phase = this._phase();
    const wAll = W.all();

    const watchedBrowse = films
      .filter(f => browseSet.has(f.id) && wAll[f.id] && !wAll[f.id].del && wAll[f.id].d)
      .sort((a, b) => {
        const ka = pools.mainIds.has(a.id) ? 2 : pools.rereleaseIds.has(a.id) ? 1 : 0;
        const kb = pools.mainIds.has(b.id) ? 2 : pools.rereleaseIds.has(b.id) ? 1 : 0;
        if (ka !== kb) return kb - ka;
        return (Number(wAll[b.id].r) || 0) - (Number(wAll[a.id].r) || 0) || String(wAll[b.id].d || '').localeCompare(String(wAll[a.id].d || ''));
      });

    const tabs = [
      { id: 'main-2026', label: t('2026 院线首映') + ' (' + pools.mainIds.size + ')' },
      { id: 'rerelease-2026', label: t('2026 重映单列') + ' (' + pools.rereleaseIds.size + ')' }
    ];
    if (watchedBrowse.length) tabs.push({ id: 'watched', label: t('我的已看') + ' (' + watchedBrowse.length + ')' });
    festProgs.forEach(p => {
      const label = en && p.en ? p.en : p.name.replace(/^2026/, '');
      tabs.push({ id: p.id, label });
    });

    let tab = this.data.tab;
    if (tab === 'watched' && !watchedBrowse.length) tab = 'main-2026';
    if (!tabs.some(x => x.id === tab)) tab = 'main-2026';

    const q = String(this.data.q || '').trim().toLowerCase();
    let list = [];
    if (q) {
      list = films.filter(f => browseSet.has(f.id) && (
        String(f.cn || '').toLowerCase().includes(q) ||
        String(f.en || '').toLowerCase().includes(q) ||
        String(f.o || '').toLowerCase().includes(q) ||
        String(f.dir || '').toLowerCase().includes(q)
      ));
    } else if (tab === 'main-2026') {
      list = films.filter(f => pools.mainIds.has(f.id));
    } else if (tab === 'rerelease-2026') {
      list = films.filter(f => pools.rereleaseIds.has(f.id));
    } else if (tab === 'watched') {
      list = watchedBrowse;
    } else {
      const p = idx.PG && idx.PG[tab];
      if (p) {
        const mem = new Set(Array.isArray(p.members) ? p.members : []);
        const secs = p.sections && typeof p.sections === 'object' ? p.sections : {};
        list = films.filter(f => f.prog === p.id || mem.has(f.id) || Object.prototype.hasOwnProperty.call(secs, f.id));
      }
    }

    const sort = this.data.sort;
    if (sort === 'early') list = list.slice().sort((a, b) => (releaseStamp(a) || 99999999) - (releaseStamp(b) || 99999999));
    else if (sort === 'late') list = list.slice().sort((a, b) => releaseStamp(b) - releaseStamp(a));
    else if (tab !== 'watched') {
      list = list.slice().sort((a, b) => {
        if (q) {
          const ka = pools.mainIds.has(a.id) ? 2 : pools.rereleaseIds.has(a.id) ? 1 : 0;
          const kb = pools.mainIds.has(b.id) ? 2 : pools.rereleaseIds.has(b.id) ? 1 : 0;
          if (ka !== kb) return kb - ka;
        }
        const wa = wAll[a.id] && !wAll[a.id].del && wAll[a.id].d ? 1 : 0;
        const wb = wAll[b.id] && !wAll[b.id].del && wAll[b.id].d ? 1 : 0;
        if (wa !== wb) return wb - wa;
        return releaseStamp(b) - releaseStamp(a);
      });
    }

    const isFestTab = !q && tab !== 'main-2026' && tab !== 'rerelease-2026' && tab !== 'watched';
    const scopeNote = q
      ? ''
      : tab === 'rerelease-2026'
        ? t('2026 年内地重映影片不计入首次公映主榜，将自动汇总进开榜后的「2026 重映榜（单列）」。')
        : isFestTab
          ? t('影展专题片可自由选入你的个人十佳海报，不计入 2026 院线官方总榜。')
          : '';

    const rkMap = new Map(d.picks.map((it, i) => [it.id, i + 1]));
    const gridFilms = list.map(f => {
      const seen = !!(wAll[f.id] && !wAll[f.id].del && wAll[f.id].d);
      const isRe = pools.rereleaseIds.has(f.id);
      const isMain = pools.mainIds.has(f.id);
      const corner = seen ? t('已看') : isRe ? t('重映') : (!isMain && q ? t('仅海报') : '');
      return {
        id: f.id,
        name: en ? (f.en || f.cn) : f.cn,
        poster: U.thumb(f),
        rk: rkMap.get(f.id) || 0,
        corner
      };
    });

    const official = AV.extractOfficialBallot(d, pools.mainIds, pools.rereleaseIds);
    const mainPts = AV.slotPoints(official.picks.length, d.unordered);
    const mainIdxMap = new Map(official.picks.map((id, i) => [id, i]));

    const picksView = d.picks.map(it => {
      const info = this._resolve(it, idx);
      let tag = '';
      if (!it.custom && mainIdxMap.has(it.id)) {
        const pts = mainPts[mainIdxMap.get(it.id)] || 0;
        tag = d.unordered ? t('主榜均分') : ('+' + pts + ' ' + t('分'));
      } else if (!it.custom && pools.rereleaseIds.has(it.id)) {
        tag = t('重映单列');
      } else {
        tag = it.custom ? t('仅个人海报') : t('影展 · 仅个人海报');
      }
      return Object.assign(info, { meta: [tag, info.dir].filter(Boolean).join(' · ') });
    });

    const bonusView = d.bonus.map(it => this._resolve(it, idx)).filter(Boolean);
    const bq = String(this.data.bonusQ || '').trim().toLowerCase();
    let bonusMatches = [];
    if (bq && d.bonus.length < 3) {
      const pSet = new Set(d.picks.map(x => x.id));
      const bSet = new Set(d.bonus.map(x => x.id));
      bonusMatches = films.filter(f => (pools.mainIds.has(f.id) || pools.rereleaseIds.has(f.id)) && !pSet.has(f.id) && !bSet.has(f.id) && (
        String(f.cn || '').toLowerCase().includes(bq) || String(f.en || '').toLowerCase().includes(bq) || String(f.dir || '').toLowerCase().includes(bq)
      )).slice(0, 6).map(f => ({ id: f.id, name: en ? (f.en || f.cn) : f.cn }));
    }

    const voted = !!(this._receipt && this._receipt.updatedAt);
    const unwatchedN = d.picks.filter(it => it && !it.custom && idx.F[it.id] && (!wAll[it.id] || wAll[it.id].del || !wAll[it.id].d)).length;

    const phaseDesc = phase === 'revealed'
      ? t('2026 观众年度十佳（内地首次公映）与重映单列榜已揭晓')
      : phase === 'counting'
        ? t('投票已于 2027.01.31 截止 · 计票中，2027.02.02 统一开榜')
        : t('主榜统计 2026 年内地首次公映院线片（不按制片年份筛）；2026 重映单列；影展片与手填片仅进个人海报。');

    const voteTitle = phase === 'voting'
      ? (voted ? t('已计入 2026 观众总榜 · 封票前可更新') : t('提交参与 2026 观影护照年度十佳投票'))
      : phase === 'counting'
        ? t('投票已截止 · 等待 2027.02.02 开榜')
        : t('2026 观众年度十佳已揭晓');

    const voteDesc = phase === 'voting'
      ? (official.canSubmit
          ? t('主榜将提交 ') + official.eligibleCount + t(' 部 2026 内地首次公映院线片（所有有效选票一视同仁）') + (official.rereleaseCount ? t('，另含 ') + official.rereleaseCount + t(' 部重映单列') : '') + t('。2027.02.02 统一开榜。')
          : t('主榜还差 ') + (3 - official.eligibleCount) + t(' 部 2026 内地首次公映院线片即可提交（满 3–10 部即可交票）。'))
      : t('个人年度十佳海报随时可继续编辑与保存。');

    const dockParts = [t('主榜 ') + official.eligibleCount + t(' 部')];
    if (official.rereleaseCount) dockParts.push(t('重映 ') + official.rereleaseCount + t(' 部'));
    if (official.posterOnlyCount) dockParts.push(t('仅海报 ') + official.posterOnlyCount + t(' 部'));

    const top1Id = d.picks[0] ? d.picks[0].id : '';
    const view = phase === 'revealed' && !this._userView ? 'results' : this.data.view;

    let resCard = null;
    let chartRows = [];
    if (phase === 'revealed' && this._remote) {
      const raw = Array.isArray(this._remote.films) ? this._remote.films : [];
      const rawRe = Array.isArray(this._remote.rereleases) ? this._remote.rereleases : [];
      const byMain = raw.filter(x => x.voters > 0).slice().sort((a, b) => b.score - a.score || b.firsts - a.firsts || b.top3 - a.top3 || b.voters - a.voters);
      const byRe = rawRe.filter(x => x.voters > 0).slice().sort((a, b) => b.voters - a.voters);
      const byConsensus = raw.filter(x => x.voters > 0).slice().sort((a, b) => b.voters - a.voters || b.score - a.score);
      const byFirsts = raw.filter(x => x.firsts > 0).slice().sort((a, b) => b.firsts - a.firsts || b.top3 - a.top3 || b.score - a.score);
      const byBonus = raw.filter(x => x.bonus > 0).slice().sort((a, b) => b.bonus - a.bonus || b.voters - a.voters);
      const lens = this.data.lens;
      const active = lens === 'rerelease' ? byRe : lens === 'consensus' ? byConsensus : lens === 'firsts' ? byFirsts : lens === 'bonus' ? byBonus : byMain;
      chartRows = active.slice(0, 30).map((r, i) => {
        const f = idx.F[r.id];
        return {
          id: r.id,
          rkStr: String(i + 1).padStart(2, '0'),
          name: f ? (en ? (f.en || f.cn) : f.cn) : r.id,
          poster: f ? U.thumb(f) : '',
          meta: [f && f.dir, r.voters ? r.voters + t(' 人选入') : '', r.firsts ? r.firsts + t(' 次 #1') : ''].filter(Boolean).join(' · '),
          quote: Array.isArray(r.blurbs) && r.blurbs[0] ? r.blurbs[0] : '',
          val: lens === 'rerelease' || lens === 'consensus' ? r.voters : lens === 'firsts' ? r.firsts : lens === 'bonus' ? r.bonus : r.score,
          unit: lens === 'rerelease' || lens === 'consensus' ? t('人票选') : lens === 'firsts' ? t('次第一') : lens === 'bonus' ? t('次提及') : t('分')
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
          line: t('你的主榜十佳与全站 2026 首次公映总榜 Top 10 命中 ') + res.matched + t(' 部。'),
          wolves,
          twins
        };
      }
    }

    const curRev = this._currentReview(idx, pools);
    const review = curRev.review;
    const reviewParas = review && review.summary ? String(review.summary).split(/\n+/).filter(Boolean) : [];
    const activePvMode = review ? this.data.previewMode : 'poster';
    const themeList = Object.values(AP.THEMES || {}).map(th => ({
      id: th.id,
      name: en ? (th.shortEn || th.nameEn) : (th.short || th.name),
      bg: th.bg,
      accent: th.accent,
      dots: (th.swatches || [th.accent, th.gold]).slice(0, 3)
    }));
    const surfaceList = (AP.SURFACES || []).map(sf => ({
      id: sf.id,
      name: en ? sf.shortEn : sf.short
    }));

    this.setData({
      phase,
      phaseDesc,
      ballotCount: this._remote && typeof this._remote.ballotCount === 'number' ? this._remote.ballotCount : null,
      voted,
      view,
      ...this.pickerPatch(tab, tabs, gridFilms, q),
      tab,
      scopeNote,
      picksView,
      bonusView,
      bonusMatches,
      dockSub: dockParts.join(' · '),
      unordered: !!d.unordered,
      layout: d.layout || 'tiers',
      theme: d.theme || 'paper',
      surface: d.surface || 'auto',
      themeList,
      surfaceList,
      showRank: d.showRank !== false,
      showBonus: d.showBonus !== false,
      showHolder: d.showHolder !== false,
      showSwatches: d.showSwatches !== false,
      title: d.title || '',
      subtitle: d.subtitle || '',
      top1Blurb: top1Id ? ((d.blurbs && d.blurbs[top1Id]) || '') : '',
      canSubmit: official.canSubmit,
      review,
      reviewParas,
      canGenRev: d.picks.length >= (AV.REVIEW_MIN_FILMS || 3),
      previewIsLong: activePvMode === 'long' && !!review,
      voteTitle,
      voteDesc,
      unwatchedN,
      resCard,
      chartRows
    });
    if (view === 'studio') this._schedulePreview();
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
          this._receipt = { updatedAt: res.mine.updatedAt, revision: res.mine.revision, picks: res.mine.picks, rereleases: res.mine.rereleases || [] };
          saveReceipt(this._receipt);
          if (!this._draft.picks.length && !this._draft.t) {
            const restored = res.mine.picks.concat(res.mine.rereleases || []).slice(0, 10);
            this._draft.picks = restored.map(id => ({ id, custom: false }));
            this._draft.bonus = (res.mine.bonus || []).map(id => ({ id, custom: false }));
            this._draft.unordered = !!res.mine.unordered;
            this._draft.blurbs = Object.assign({}, res.mine.blurbs || {});
            saveDraft(this._draft, true);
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
      this.setData({ swapModal: true, swapIncomingName: cn });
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
      else this.setData({ customCn: '', customDir: '', customY: '' });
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
      this.render();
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
  setSurface(e) { this._draft.surface = e.currentTarget.dataset.v; saveDraft(this._draft); this.render(); },
  toggleOpt(e) { const k = e.currentTarget.dataset.k; this._draft[k] = !(this._draft[k] !== false); saveDraft(this._draft); this.render(); },
  onTitle(e) { this._draft.title = e.detail.value; saveDraft(this._draft); },
  onSubtitle(e) { this._draft.subtitle = e.detail.value; saveDraft(this._draft); },
  onTop1Blurb(e) {
    const top1 = this._draft.picks[0];
    if (!top1) return;
    this._draft.blurbs[top1.id] = String(e.detail.value || '').slice(0, 40);
    saveDraft(this._draft);
  },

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
    const { pools } = this._ctx();
    const official = AV.extractOfficialBallot(this._draft, pools.mainIds, pools.rereleaseIds);
    if (!official.canSubmit) {
      wx.showToast({ title: t('主榜至少选择 3 部 2026 内地首次公映院线片'), icon: 'none' });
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
          rereleases: official.rereleases,
          bonus: official.bonus,
          blurbs: official.blurbs,
          revision: rev
        }
      })).result;
      if (!res || !res.ok) {
        const msg = res && res.reason === 'closed' ? t('投票已截止') : res && res.reason === 'rate_limited' ? t('操作太频繁，请稍后再试') : t('提交失败，请稍后重试');
        throw new Error(msg);
      }
      this._receipt = { updatedAt: res.updatedAt || new Date().toISOString(), revision: rev, picks: res.picks || official.picks, rereleases: res.rereleases || official.rereleases };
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
    const { idx } = this._ctx();
    const wAll = W.all();
    const nowD = new Date();
    const iso = nowD.getFullYear() === 2026
      ? nowD.getFullYear() + '-' + String(nowD.getMonth() + 1).padStart(2, '0') + '-' + String(nowD.getDate()).padStart(2, '0')
      : '2026-12-31';
    let added = 0;
    this._draft.picks.forEach(it => {
      if (!it || it.custom || !idx.F[it.id]) return;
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

  _currentReview(idxOpt, poolsOpt) {
    if (!AV || typeof AV.buildReviewPayload !== 'function') return { payload: null, fp: '', review: null };
    const ctx = (idxOpt && poolsOpt) ? { idx: idxOpt, pools: poolsOpt } : this._ctx();
    const payload = AV.buildReviewPayload(this._draft, ctx.idx.F, { pools: ctx.pools, en: I.isEn() });
    if (!payload) return { payload: null, fp: '', review: null };
    const fp = AV.reviewFingerprint(payload);
    const hit = AV.readReviewCache(revGet, REV_CACHE_KEY, fp);
    return { payload, fp, review: hit && hit.review ? hit.review : null };
  },

  setPreviewMode(e) {
    const m = e.currentTarget.dataset.m || 'poster';
    if (m === this.data.previewMode) return;
    this.setData({ previewMode: m, previewIsLong: m === 'long' && !!this.data.review }, () => this._schedulePreview());
  },

  generateReview() { this._runReview(false); },
  refreshReview() { this._runReview(true); },

  _buildThinkData(step, en) {
    const idx = Math.max(0, Math.min(THINK_STEPS.length - 1, step | 0));
    const thinkNodes = THINK_STEPS.map((st, i) => ({
      idx: i,
      cls: i < idx ? 'done' : (i === idx ? 'active' : ''),
      mark: i < idx ? '✓' : (i === idx ? '●' : '○'),
      label: en ? st.en : st.zh
    }));
    const cur = THINK_STEPS[idx] || THINK_STEPS[0];
    return { revStep: idx, thinkNodes, thinkStatus: en ? cur.centerEn : cur.centerZh };
  },

  _startThinkSteps(en) {
    this._stopThinkSteps();
    let step = 0;
    this.setData(this._buildThinkData(0, en));
    this._revTimer = setInterval(() => {
      if (!this.data.revBusy) { this._stopThinkSteps(); return; }
      if (step < THINK_STEPS.length - 1) {
        step++;
        this.setData(this._buildThinkData(step, en));
      }
    }, 1500);
  },

  _stopThinkSteps() {
    if (this._revTimer) { clearInterval(this._revTimer); this._revTimer = null; }
  },

  async _runReview(force) {
    if (this.data.revBusy) return;
    const en = I.isEn();
    const cur = this._currentReview();
    if (!cur.payload) {
      wx.showToast({ title: t('请先选择至少 3 部影片'), icon: 'none' });
      return;
    }
    if (!force && cur.review) {
      this.setData({ previewMode: 'long', previewIsLong: true }, () => this._schedulePreview());
      return;
    }
    const q = AV.checkReviewQuota(revGet, REV_QUOTA_KEY);
    if (!q.ok) {
      this.setData({ revMsg: AV.formatReviewQuotaMsg(q, en), revErr: true });
      return;
    }
    this.setData(Object.assign({ revBusy: true, revMsg: '', revErr: false }, this._buildThinkData(0, en)));
    this._startThinkSteps(en);
    try {
      const res = (await wx.cloud.callFunction({
        name: 'taste',
        data: { action: 'annualReview', payload: cur.payload }
      })).result;
      if (!res || !res.ok) {
        const msg = res && res.reason === 'rate_limited'
          ? t('当前生成人数较多，请稍后再试')
          : (res && res.message) || t('年度评语生成失败，请稍后重试');
        throw new Error(msg);
      }
      const normalized = AV.normalizeReview(res.review || res.portrait, en);
      if (!normalized) throw new Error(t('年度评语解析失败，请稍后重试'));
      AV.writeReviewCache(revGet, revSet, REV_CACHE_KEY, cur.fp, normalized);
      AV.recordReviewQuota(revGet, revSet, REV_QUOTA_KEY);
      this._stopThinkSteps();
      this.setData({ revBusy: false, revMsg: '', revErr: false, previewMode: 'long' }, () => this.render());
      wx.showToast({ title: t('已生成年度观影评语'), icon: 'success' });
    } catch (err) {
      console.warn('[annualReview] taste', err && (err.errCode || err.code) || 'unavailable');
      this._stopThinkSteps();
      this.setData({
        revBusy: false,
        revMsg: en ? 'Review unavailable. Your list is unchanged. Please try again later.' : '评语暂时无法生成，已选片单不受影响。请稍后重试。',
        revErr: true
      });
    }
  },

  applyReviewTagline() {
    const rev = this.data.review;
    if (!rev || !rev.tagline) return;
    this._draft.subtitle = String(rev.tagline).slice(0, I.isEn() ? 80 : 36);
    saveDraft(this._draft);
    this.render();
    wx.showToast({ title: t('已填入海报副标题'), icon: 'none' });
  },

  _getCanvasNode() {
    if (this._cvNode) return Promise.resolve(this._cvNode);
    return new Promise(resolve => {
      const q = wx.createSelectorQuery().in(this);
      q.select('#at-cv').fields({ node: true, size: true }).exec(res => {
        const node = res && res[0] && res[0].node;
        if (node) this._cvNode = node;
        resolve(node || null);
      });
    });
  },

  async _renderPoster(isPreview, modeOverride) {
    const node = await this._getCanvasNode();
    if (!node) throw new Error('canvas unavailable');
    const { idx, pools } = this._ctx();
    const d = this._draft;
    const en = I.isEn();
    const resolved = d.picks.slice(0, 10).map(it => this._resolve(it, idx)).filter(Boolean);
    const cache = this._imgCache || (this._imgCache = {});

    const loadImg = url => {
      if (!url) return Promise.resolve(null);
      if (cache[url]) return Promise.resolve(cache[url]);
      return new Promise(ok => {
        const im = node.createImage();
        im.onload = () => { cache[url] = im; ok(im); };
        im.onerror = () => ok(null);
        im.src = url;
      });
    };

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
    const curRev = this._currentReview(idx, pools);
    const review = curRev.review;
    const reqMode = modeOverride || (review ? this.data.previewMode : 'poster');
    const mode = review ? reqMode : 'poster';

    const qrImg = await loadImg('/images/brand/miniprogram-code.jpg');
    if (!qrImg && !isPreview) throw new Error('Mini program code unavailable');
    const opts = {
      qrImg,
      layout: d.layout || 'tiers',
      theme: d.theme || 'paper',
      surface: d.surface || 'auto',
      title: d.title || (en ? 'My Best 10 of 2026' : '我的 2026 年度十佳'),
      subtitle: d.subtitle || '',
      holder: d.showHolder !== false ? W.holder() : '',
      unordered: !!d.unordered,
      showRank: d.showRank !== false,
      showBonus: d.showBonus !== false,
      showSwatches: d.showSwatches !== false,
      voted: !!(this._receipt && this._receipt.updatedAt),
      items,
      bonus,
      review,
      en
    };

    const ctx = node.getContext('2d');
    const h = (mode === 'long' && review && typeof AP.longPosterHeight === 'function')
      ? AP.longPosterHeight(ctx, opts)
      : AP.H;
    node.width = AP.W;
    node.height = h;

    if (mode === 'review' && review && typeof AP.drawReviewCard === 'function') {
      AP.drawReviewCard(ctx, opts);
    } else if (mode === 'long' && review && typeof AP.drawLongPoster === 'function') {
      AP.drawLongPoster(ctx, opts);
    } else {
      AP.draw(ctx, opts);
    }

    return new Promise((resolve, reject) => {
      wx.canvasToTempFilePath({
        canvas: node,
        width: AP.W,
        height: h,
        destWidth: isPreview ? 600 : AP.W,
        destHeight: isPreview ? Math.round(h / 2) : h,
        fileType: isPreview ? 'jpg' : 'png',
        quality: isPreview ? 0.88 : 1,
        success: out => resolve(out.tempFilePath),
        fail: err => reject(err || new Error('export failed'))
      });
    });
  },

  _schedulePreview() {
    const d = this._draft;
    if (!d || !d.picks || !d.picks.length) {
      this._pvKey = '';
      if (this.data.previewUrl || this.data.previewBusy) this.setData({ previewUrl: '', previewBusy: false });
      return;
    }
    const rev = this.data.review;
    const mode = rev ? this.data.previewMode : 'poster';
    const key = JSON.stringify([
      d.picks, d.bonus, d.blurbs, d.layout, d.theme, d.surface || 'auto', !!d.unordered,
      d.showRank !== false, d.showBonus !== false, d.showHolder !== false, d.showSwatches !== false,
      d.title || '', d.subtitle || '', !!(this._receipt && this._receipt.updatedAt), I.isEn(),
      mode, rev ? rev.persona : ''
    ]);
    if (key === this._pvKey && this.data.previewUrl) return;
    this._pvKey = key;
    if (this._pvTimer) clearTimeout(this._pvTimer);
    const seq = ++this._pvSeq;
    this.setData({ previewBusy: true });
    this._pvTimer = setTimeout(async () => {
      this._pvTimer = null;
      try {
        const path = await this._renderPoster(true, mode);
        if (seq !== this._pvSeq) return;
        this.setData({ previewUrl: path, previewBusy: false });
      } catch (e) {
        if (seq === this._pvSeq) this.setData({ previewBusy: false });
      }
    }, 160);
  },

  previewPoster() {
    if (this.data.previewUrl) wx.previewImage({ urls: [this.data.previewUrl] });
  },

  async exportPoster(e) {
    if (this.data.exportBusy || !this._draft.picks.length) return;
    const rawMode = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.mode;
    const mode = (rawMode === 'long' || rawMode === 'review') && this.data.review ? rawMode : 'poster';
    const toastMap = {
      poster: t('已保存 3:4 十佳海报到相册'),
      long: t('已保存完整长图到相册'),
      review: t('已保存 3:4 鉴片签到相册')
    };
    this.setData({ exportBusy: true });
    wx.showLoading({ title: t('正在绘制海报…'), mask: true });
    try {
      const path = await this._renderPoster(false, mode);
      wx.hideLoading();
      this.setData({ exportBusy: false });
      wx.saveImageToPhotosAlbum({
        filePath: path,
        success: () => wx.showToast({ title: toastMap[mode], icon: 'success' }),
        fail: () => wx.previewImage({ urls: [path] })
      });
    } catch (e2) {
      wx.hideLoading();
      this.setData({ exportBusy: false });
      wx.showToast({ title: t('海报生成失败，请重试'), icon: 'none' });
    }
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
