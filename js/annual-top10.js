/* js/annual-top10.js — 2026 年度十佳票选与个人海报工作台（路由 #top10-2026）。
   方案 A 口径：
   - 主榜：仅统计 2026 年中国内地首次公映院线片（不按制片年份筛）；
   - 重映单列：2026 年内地重映影片单独计票成重映榜；
   - 影展片与手填片：保留选片与海报展示，仅进个人十佳海报，不计入官方总榜。 */
const AT_DRAFT_KEY = 'sparrow-annual-top10-2026-v1';
const AT_RECEIPT_KEY = 'sparrow-annual-receipt-2026-v1';
const AT_REV_CACHE_KEY = 'sparrow-annual-review-2026-v1';
const AT_REV_QUOTA_KEY = 'sparrow-annual-review-rl-v1';

let atDraft = null;
let atReceipt = null;
let atState = {
  view: 'studio',       // 'studio' | 'results'
  tab: 'main-2026',     // 'main-2026' | 'rerelease-2026' | 'watched' | festival prog id
  sort: 'default',      // 'default' | 'early' | 'late'
  q: '',
  expanded: false,
  dockTab: 'layout',    // 'layout' | 'theme' | 'display' | 'text'
  previewMode: 'poster', // 'poster' | 'long' | 'review'
  swapIdx: -1,
  bonusQ: '',
  lens: 'main',         // 'main' | 'rerelease' | 'consensus' | 'firsts' | 'bonus'
  busy: false,
  msg: '',
  msgErr: false,
  revBusy: false,
  revStep: 0,
  revMsg: '',
  revErr: false,
  remote: null,
  remoteLoadedAt: 0,
  exportBusy: false
};
const atImgCache = new Map();
let atRenderSeq = 0;
let atRevTimer = null;

function atDefaultDraft() {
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

function atLoadDraft() {
  if (atDraft) return atDraft;
  try {
    const raw = JSON.parse(localStorage.getItem(AT_DRAFT_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      atDraft = Object.assign(atDefaultDraft(), raw);
      if (!Array.isArray(atDraft.picks)) atDraft.picks = [];
      if (!Array.isArray(atDraft.bonus)) atDraft.bonus = [];
      if (!atDraft.blurbs || typeof atDraft.blurbs !== 'object') atDraft.blurbs = {};
      atDraft.t = Number.isFinite(+atDraft.t) ? +atDraft.t : 0;
      return atDraft;
    }
  } catch (e) {}
  atDraft = atDefaultDraft();
  return atDraft;
}

function atSaveDraft(opts) {
  if (!atDraft) atLoadDraft();
  atDraft.t = (opts && typeof opts.t === 'number') ? opts.t : Date.now();
  try { localStorage.setItem(AT_DRAFT_KEY, JSON.stringify(atDraft)); } catch (e) {}
}

function atReloadDraftFromSync() {
  atDraft = null;
  atLoadDraft();
  if ((location.hash.slice(1) || '') === 'top10-2026' && typeof atRender === 'function') atRender();
}

function atLoadReceipt() {
  if (atReceipt !== null) return atReceipt;
  try { atReceipt = JSON.parse(localStorage.getItem(AT_RECEIPT_KEY) || 'null') || false; } catch (e) { atReceipt = false; }
  return atReceipt;
}

function atSaveReceipt(r) {
  atReceipt = r || false;
  try { r ? localStorage.setItem(AT_RECEIPT_KEY, JSON.stringify(r)) : localStorage.removeItem(AT_RECEIPT_KEY); } catch (e) {}
}

function atPools() {
  const AV = window.SparrowAnnualVote;
  if (!AV) return { mainIds: new Set(), rereleaseIds: new Set() };
  return AV.cinemaPools(FILMS, PROGRAMMES, 2026);
}

function atBrowseProgs() {
  const AV = window.SparrowAnnualVote;
  if (!AV) return [];
  return AV.posterBrowseProgrammes(PROGRAMMES, 2026);
}

function atBrowseFilmSet(pools) {
  const out = new Set();
  pools.mainIds.forEach(id => out.add(id));
  pools.rereleaseIds.forEach(id => out.add(id));
  const progs = atBrowseProgs();
  const pidSet = new Set(progs.map(p => p.id));
  const memIds = new Set();
  progs.forEach(p => {
    if (p.sections && typeof p.sections === 'object') Object.keys(p.sections).forEach(id => memIds.add(id));
    if (Array.isArray(p.members)) p.members.forEach(id => memIds.add(id));
  });
  FILMS.forEach(f => {
    if (!f || !f.id || f.ev) return;
    if (pidSet.has(f.prog) || memIds.has(f.id)) out.add(f.id);
  });
  return out;
}

function atPhase() {
  const AV = window.SparrowAnnualVote;
  if (!AV) return 'voting';
  if (atState.remote && atState.remote.phase && !NOW_OVERRIDE) return atState.remote.phase;
  return AV.phaseOf(now(), atState.remote || {});
}

function atPosterUrl(f, full) {
  if (!f || !f.id) return '';
  if (typeof myPoster === 'function') {
    if (full || (typeof myPosterPicked === 'function' && myPosterPicked(f.id))) return myPoster(f.id) || '';
  }
  if (typeof pthumb === 'function') return pthumb(f.id, 360) || '';
  if (typeof pst === 'function') return pst(f.id) || '';
  return f.poster || f.posterUrl || '';
}

function atResolveItem(it, fullImg) {
  if (!it) return null;
  if (it.custom) {
    return { id: it.id, custom: true, cn: it.cn || it.id, en: it.cn || '', dir: it.dir || '', y: it.y || '', poster: '' };
  }
  const f = F[it.id];
  if (!f) return { id: it.id, custom: false, cn: it.id, en: '', dir: '', y: '', poster: '' };
  return {
    id: f.id,
    custom: false,
    cn: f.cn,
    en: f.en || '',
    dir: f.dir || '',
    y: f.y || '',
    poster: atPosterUrl(f, !!fullImg),
    film: f
  };
}

function atReleaseStamp(f) {
  const s = String(f.releaseZh || f.release || '');
  const m = s.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
  if (m) return +m[1] * 10000 + +m[2] * 100 + +m[3];
  const m2 = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m2) return +m2[1] * 10000 + +m2[2] * 100 + +m2[3];
  return Number(f.y) ? Number(f.y) * 10000 : 0;
}

function atWatchedBrowse(pools) {
  const browse = atBrowseFilmSet(pools);
  return watchEntries()
    .filter(e => browse.has(e.id))
    .sort((a, b) => {
      // Main first-run films first, then re-releases, then festival films
      const ka = pools.mainIds.has(a.id) ? 2 : pools.rereleaseIds.has(a.id) ? 1 : 0;
      const kb = pools.mainIds.has(b.id) ? 2 : pools.rereleaseIds.has(b.id) ? 1 : 0;
      if (ka !== kb) return kb - ka;
      return (Number(b.rec.r) || 0) - (Number(a.rec.r) || 0) || String(b.rec.d || '').localeCompare(String(a.rec.d || ''));
    })
    .map(e => e.f);
}

function atFilmsForTab(tabId, q, sort, pools) {
  const qNorm = String(q || '').trim().toLowerCase();
  let list = [];
  if (qNorm) {
    const browse = atBrowseFilmSet(pools);
    list = FILMS.filter(f => browse.has(f.id) && (
      String(f.cn || '').toLowerCase().includes(qNorm) ||
      String(f.en || '').toLowerCase().includes(qNorm) ||
      String(f.o || '').toLowerCase().includes(qNorm) ||
      String(f.dir || '').toLowerCase().includes(qNorm) ||
      String(f.dirO || '').toLowerCase().includes(qNorm)
    ));
  } else if (tabId === 'main-2026') {
    list = FILMS.filter(f => pools.mainIds.has(f.id));
  } else if (tabId === 'rerelease-2026') {
    list = FILMS.filter(f => pools.rereleaseIds.has(f.id));
  } else if (tabId === 'watched') {
    list = atWatchedBrowse(pools);
  } else {
    const p = PG[tabId];
    if (p) {
      const mem = new Set(Array.isArray(p.members) ? p.members : []);
      const secs = p.sections && typeof p.sections === 'object' ? p.sections : {};
      list = FILMS.filter(f => !f.ev && (f.prog === p.id || mem.has(f.id) || Object.prototype.hasOwnProperty.call(secs, f.id)));
    }
  }

  if (sort === 'early') {
    list = list.slice().sort((a, b) => (atReleaseStamp(a) || 99999999) - (atReleaseStamp(b) || 99999999));
  } else if (sort === 'late') {
    list = list.slice().sort((a, b) => atReleaseStamp(b) - atReleaseStamp(a));
  } else if (tabId !== 'watched') {
    list = list.slice().sort((a, b) => {
      if (qNorm) {
        const ka = pools.mainIds.has(a.id) ? 2 : pools.rereleaseIds.has(a.id) ? 1 : 0;
        const kb = pools.mainIds.has(b.id) ? 2 : pools.rereleaseIds.has(b.id) ? 1 : 0;
        if (ka !== kb) return kb - ka;
      }
      const wa = watched[a.id] && !watched[a.id].del && watched[a.id].d ? 1 : 0;
      const wb = watched[b.id] && !watched[b.id].del && watched[b.id].d ? 1 : 0;
      if (wa !== wb) return wb - wa;
      return atReleaseStamp(b) - atReleaseStamp(a);
    });
  }
  return list;
}

function atLoadImage(src) {
  if (!src) return Promise.resolve(null);
  if (atImgCache.has(src)) return atImgCache.get(src);
  const p = new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  atImgCache.set(src, p);
  return p;
}

function atRevGet(k) {
  try { return localStorage.getItem(k); } catch (e) { return null; }
}
function atRevSet(k, v) {
  try { localStorage.setItem(k, v); } catch (e) {}
}

function atCurrentReview() {
  const AV = window.SparrowAnnualVote;
  if (!AV || typeof AV.buildReviewPayload !== 'function') return { payload: null, fp: '', review: null };
  const d = atLoadDraft();
  const payload = AV.buildReviewPayload(d, F, { pools: atPools(), en: LANG === 'en' });
  if (!payload) return { payload: null, fp: '', review: null };
  const fp = AV.reviewFingerprint(payload);
  const hit = AV.readReviewCache(atRevGet, AT_REV_CACHE_KEY, fp);
  return { payload, fp, review: hit && hit.review ? hit.review : null };
}

async function atCallReviewEndpoint(payload) {
  const endpoint = (typeof SB_API === 'string' && SB_API)
    ? SB_API.replace(/\/rest\/v1\/rpc\/?$/, '/functions/v1/smooth-processor')
    : '';
  if (!endpoint || typeof SB_KEY !== 'string' || !SB_KEY) {
    throw new Error(tr('当前环境暂不支持在线生成评语'));
  }
  const headers = {
    'Content-Type': 'application/json',
    apikey: SB_KEY,
    Authorization: 'Bearer ' + SB_KEY
  };
  const post = async action => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(Object.assign({}, payload, { action }))
    });
    const j = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data: j };
  };
  let r = await post('annual_top10');
  if (!r.ok && r.status === 400 && r.data && r.data.reason === 'unsupported_action') {
    r = await post('taste_portrait');
  }
  return r;
}

const AT_THINK_STEPS = [
  { zh: '梳理十佳片单', en: 'Reading your Best 10', centerZh: '正在梳理你的 2026 片单…', centerEn: 'Reading your 2026 picks…' },
  { zh: '捕捉情绪与母题', en: 'Tracing motifs & moods', centerZh: '正在捕捉影像脉络…', centerEn: 'Tracing recurring motifs…' },
  { zh: '凝练银幕人格', en: 'Shaping screen persona', centerZh: '正在凝练年度银幕人格…', centerEn: 'Shaping your screen persona…' },
  { zh: '落笔年度评语', en: 'Writing year-end notes', centerZh: '即将落笔成章…', centerEn: 'Converging into notes…' }
];

function atSyncThinkDOM() {
  const stage = document.querySelector('.at-think-stage');
  if (!stage) return;
  const step = Math.max(0, Math.min(AT_THINK_STEPS.length - 1, atState.revStep || 0));
  const en = LANG === 'en';
  const cur = AT_THINK_STEPS[step];
  const center = stage.querySelector('.at-think-status');
  if (center) center.textContent = en ? cur.centerEn : cur.centerZh;
  stage.querySelectorAll('.at-think-node').forEach((el, idx) => {
    el.classList.toggle('done', idx < step);
    el.classList.toggle('active', idx === step);
  });
  stage.querySelectorAll('.at-think-dots i').forEach((el, idx) => {
    el.classList.toggle('on', idx <= step);
  });
}

function atStartRevSteps() {
  atStopRevSteps();
  atState.revStep = 0;
  atRevTimer = setInterval(() => {
    if (!atState.revBusy) { atStopRevSteps(); return; }
    if (atState.revStep < AT_THINK_STEPS.length - 1) {
      atState.revStep++;
      atSyncThinkDOM();
    }
  }, 1750);
}

function atStopRevSteps() {
  if (atRevTimer) { clearInterval(atRevTimer); atRevTimer = null; }
}

function atThinkStageHTML() {
  const en = LANG === 'en';
  const step = Math.max(0, Math.min(AT_THINK_STEPS.length - 1, atState.revStep || 0));
  const cur = AT_THINK_STEPS[step];
  const sparks = Array.from({ length: 14 }, (_, i) => '<i class="at-spark s' + i + '"></i>').join('');
  const nodes = AT_THINK_STEPS.map((st, idx) =>
    '<span class="at-think-node n' + idx + (idx < step ? ' done' : idx === step ? ' active' : '') + '">' +
      '<em class="at-think-ic">' + (idx < step ? '✓' : '✦') + '</em>' +
      '<span>' + esc(en ? st.en : st.zh) + '</span>' +
    '</span>'
  ).join('');
  const dots = AT_THINK_STEPS.map((_, idx) => '<i' + (idx <= step ? ' class="on"' : '') + '></i>').join('');
  return '<div class="at-think-stage" role="status" aria-live="polite">' +
    '<div class="at-think-glow" aria-hidden="true"></div>' +
    '<div class="at-think-sparks" aria-hidden="true">' + sparks + '</div>' +
    '<div class="at-think-nodes">' + nodes + '</div>' +
    '<div class="at-think-core">' +
      '<span class="at-think-kicker">SPARROW ARCHIVE · 2026</span>' +
      '<strong class="at-think-status">' + esc(en ? cur.centerEn : cur.centerZh) + '</strong>' +
    '</div>' +
    '<div class="at-think-dots" aria-hidden="true">' + dots + '</div>' +
  '</div>';
}

async function atGenerateReview(force) {
  const AV = window.SparrowAnnualVote;
  if (!AV || atState.revBusy) return;
  const en = LANG === 'en';
  const cur = atCurrentReview();
  if (!cur.payload) {
    toast(tr('请先选择至少 3 部影片，再生成你的 2026 年度评语'));
    return;
  }
  if (!force && cur.review) {
    atState.previewMode = 'long';
    atRender();
    return;
  }
  const q = AV.checkReviewQuota(atRevGet, AT_REV_QUOTA_KEY);
  if (!q.ok) {
    atState.revMsg = AV.formatReviewQuotaMsg(q, en);
    atState.revErr = true;
    atRender();
    return;
  }
  atState.revBusy = true;
  atState.revMsg = '';
  atState.revErr = false;
  atStartRevSteps();
  atRender();
  try {
    const r = await atCallReviewEndpoint(cur.payload);
    if (!r.ok || !r.data || !r.data.ok) {
      if (r.status === 429 || (r.data && r.data.reason === 'rate_limited')) {
        throw new Error(tr('当前生成人数较多，请稍后再试'));
      }
      throw new Error((r.data && r.data.message) || tr('年度评语生成失败，请稍后重试'));
    }
    const normalized = AV.normalizeReview(r.data.review || r.data.portrait, en);
    if (!normalized) throw new Error(tr('年度评语解析失败，请稍后重试'));
    AV.writeReviewCache(atRevGet, atRevSet, AT_REV_CACHE_KEY, cur.fp, normalized);
    AV.recordReviewQuota(atRevGet, atRevSet, AT_REV_QUOTA_KEY);
    atState.previewMode = 'long';
    atState.revMsg = '';
    atState.revErr = false;
    toast(tr('已生成 2026 年度观影评语与银幕人格'));
  } catch (err) {
    atState.revMsg = (err && err.message) || tr('暂时无法生成年度评语，请稍后重试');
    atState.revErr = true;
  } finally {
    atStopRevSteps();
    atState.revBusy = false;
    atRender();
  }
}

function atApplyReviewTagline() {
  const cur = atCurrentReview();
  if (!cur.review || !cur.review.tagline) return;
  const d = atLoadDraft();
  d.subtitle = cur.review.tagline.slice(0, LANG === 'en' ? 80 : 36);
  atSaveDraft();
  atRender();
  toast(tr('已填入海报副标题'));
}

async function atPaintCanvas(canvasEl, overrideOpts) {
  const AP = window.SparrowAnnualPoster;
  if (!AP || !canvasEl) return;
  const seq = ++atRenderSeq;
  const d = atLoadDraft();
  const en = LANG === 'en';
  const resolved = d.picks.slice(0, 10).map(it => atResolveItem(it, true)).filter(Boolean);
  const imgs = await Promise.all(resolved.map(it => atLoadImage(it.poster)));
  if (!overrideOpts && seq !== atRenderSeq) return;

  const items = resolved.map((it, idx) => ({
    id: it.id,
    title: en ? (it.en || it.cn) : it.cn,
    dir: it.dir,
    y: it.y,
    img: imgs[idx] || null,
    blurb: (d.blurbs && d.blurbs[it.id]) || '',
    custom: !!it.custom
  }));
  const bonus = d.bonus.slice(0, 3).map(atResolveItem).filter(Boolean).map(it => ({
    id: it.id,
    title: en ? (it.en || it.cn) : it.cn
  }));

  const qr = typeof qrMatrix === 'function' ? qrMatrix('https://sparrowcinema.org/#top10-2026') : null;
  const receipt = atLoadReceipt();
  const holder = d.showHolder ? (typeof holderName === 'function' ? holderName() : '') : '';
  const curRev = atCurrentReview();
  const review = (overrideOpts && 'review' in overrideOpts) ? overrideOpts.review : curRev.review;
  const reqMode = (overrideOpts && overrideOpts.mode) || (review ? atState.previewMode : 'poster');
  const mode = review ? reqMode : 'poster';

  const opts = Object.assign({
    layout: d.layout || 'tiers',
    theme: d.theme || 'paper',
    surface: d.surface || 'auto',
    title: d.title || (en ? 'My Best 10 of 2026' : '我的 2026 年度十佳'),
    subtitle: d.subtitle || '',
    holder,
    unordered: !!d.unordered,
    showRank: d.showRank !== false,
    showBonus: d.showBonus !== false,
    showSwatches: d.showSwatches !== false,
    voted: !!(receipt && receipt.updatedAt),
    items,
    bonus,
    review,
    qr,
    en
  }, overrideOpts || {});

  const w = AP.W;
  let h = AP.H;
  const ctx = canvasEl.getContext('2d');
  if (mode === 'long' && review && typeof AP.longPosterHeight === 'function') {
    h = AP.longPosterHeight(ctx, opts);
  }
  if (canvasEl.width !== w) canvasEl.width = w;
  if (canvasEl.height !== h) canvasEl.height = h;
  const wrap = !overrideOpts && canvasEl.closest ? canvasEl.closest('.at-canvas-wrap') : null;
  if (wrap) wrap.classList.toggle('is-long', mode === 'long' && !!review);

  if (mode === 'review' && review && typeof AP.drawReviewCard === 'function') {
    AP.drawReviewCard(ctx, opts);
  } else if (mode === 'long' && review && typeof AP.drawLongPoster === 'function') {
    AP.drawLongPoster(ctx, opts);
  } else {
    AP.draw(ctx, opts);
  }
}

async function atFetchRemote(force) {
  if (!force && atState.remoteLoadedAt && Date.now() - atState.remoteLoadedAt < 25000) return atState.remote;
  try {
    const code = syncSt && syncSt.code ? syncSt.code : null;
    const res = await sbRpc('st_annual_results', { p_year: 2026, code });
    if (res && res.ok) {
      atState.remote = res;
      atState.remoteLoadedAt = Date.now();
      const d = atLoadDraft();
      if (res.mine && Array.isArray(res.mine.picks) && res.mine.picks.length) {
        atSaveReceipt({ updatedAt: res.mine.updatedAt, revision: res.mine.revision, picks: res.mine.picks, rereleases: res.mine.rereleases || [] });
        if (!d.picks.length && !d.t) {
          const restored = res.mine.picks.concat(res.mine.rereleases || []).slice(0, 10);
          d.picks = restored.map(id => ({ id, custom: false }));
          d.bonus = (res.mine.bonus || []).map(id => ({ id, custom: false }));
          d.unordered = !!res.mine.unordered;
          d.blurbs = Object.assign({}, res.mine.blurbs || {});
          atSaveDraft({ t: 0 });
        }
      }
      if (atPhase() === 'revealed' && !atState._userSwitchedView) {
        atState.view = 'results';
      }
      if ((location.hash.slice(1) || '') === 'top10-2026') atRender();
    }
  } catch (e) {}
  return atState.remote;
}

async function atEnsureSyncCode() {
  if (syncSt && syncSt.code) {
    try { await syncNow(); } catch (e) {}
    return syncSt.code;
  }
  const code = window.SparrowSync.newCode(n => crypto.getRandomValues(new Uint8Array(n)));
  syncSt = { code, rev: 0, at: 0 };
  syncSave();
  await syncNow();
  return code;
}

async function atSubmitBallot() {
  const AV = window.SparrowAnnualVote;
  if (!AV || atState.busy) return;
  const phase = atPhase();
  if (phase !== 'voting') {
    toast(tr('2026 年度投票已截止'));
    return;
  }
  const d = atLoadDraft();
  const pools = atPools();
  const official = AV.extractOfficialBallot(d, pools.mainIds, pools.rereleaseIds);
  if (!official.canSubmit) {
    toast(tr('请至少选择 3 部 2026 年内地首次公映院线片后提交'));
    return;
  }
  atState.busy = true;
  atState.msg = tr('正在提交选票…');
  atState.msgErr = false;
  atRender();
  try {
    const code = await atEnsureSyncCode();
    const rev = Date.now();
    const res = await sbRpc('st_annual_submit', {
      code,
      p_year: 2026,
      p_unordered: official.unordered,
      p_picks: official.picks,
      p_rereleases: official.rereleases,
      p_bonus: official.bonus,
      p_blurbs: official.blurbs,
      p_revision: rev
    });
    if (!res || !res.ok) {
      const map = {
        closed: tr('投票已截止，无法再修改选票'),
        too_few_picks: tr('主榜至少需要 3 部 2026 年内地首次公映院线片'),
        rate_limited: tr('操作太频繁，请稍后再试'),
        no_passport: tr('观影护照云端同步尚未就绪，请重试')
      };
      throw new Error(map[res && res.reason] || tr('提交失败，请稍后重试'));
    }
    atSaveReceipt({
      updatedAt: res.updatedAt || new Date().toISOString(),
      revision: rev,
      picks: res.picks || official.picks,
      rereleases: res.rereleases || official.rereleases,
      ballotCount: res.ballotCount
    });
    const minePayload = {
      unordered: official.unordered,
      picks: res.picks || official.picks,
      rereleases: res.rereleases || official.rereleases,
      bonus: res.bonus || official.bonus,
      blurbs: official.blurbs,
      revision: rev,
      updatedAt: res.updatedAt
    };
    if (atState.remote) {
      atState.remote.ballotCount = res.ballotCount;
      atState.remote.mine = minePayload;
    } else {
      atState.remote = { ok: true, phase: 'voting', ballotCount: res.ballotCount, mine: minePayload };
    }
    atState.msg = tr('已提交选票！你是第 ' + (res.ballotCount || 1) + ' 位 2026 年度评委，封票前可随时修改。');
    atState.msgErr = false;
    toast(tr('投票成功 · 已记入 2026 年度总榜'));
  } catch (err) {
    atState.msg = (err && err.message) || tr('暂时无法连接投票服务，你仍可先保存个人十佳海报');
    atState.msgErr = true;
  } finally {
    atState.busy = false;
    atRender();
  }
}

function atMarkPickedWatched() {
  const d = atLoadDraft();
  const today = isoOf(new Date(now()));
  const stampDate = today.startsWith('2026-') ? today : '2026-12-31';
  const t = Date.now();
  let added = 0;
  d.picks.forEach(it => {
    if (!it || it.custom || !F[it.id]) return;
    if (!watched[it.id] || watched[it.id].del || !watched[it.id].d) {
      watched[it.id] = { d: stampDate, r: 0, k: '', t };
      added++;
    }
  });
  if (added) {
    saveWatched();
    if (syncSt && syncSt.code) syncQuiet();
    toast(tr('已将 ' + added + ' 部影片顺手存入你的 2026 观影护照'));
    atRender();
  } else {
    toast(tr('所选站内影片都已在你的已看记录里啦'));
  }
}

function atUnwatchedPickedCount() {
  const d = atLoadDraft();
  return d.picks.filter(it => it && !it.custom && F[it.id] && (!watched[it.id] || watched[it.id].del || !watched[it.id].d)).length;
}

function atToggleFilm(id) {
  const d = atLoadDraft();
  const idx = d.picks.findIndex(x => x.id === id);
  if (idx >= 0) {
    d.picks.splice(idx, 1);
    atState.swapIdx = -1;
    atSaveDraft();
    atRender();
    return;
  }
  if (d.picks.length >= 10) {
    atOpenSwapDialog({ id, custom: false });
    return;
  }
  d.picks.push({ id, custom: false });
  d.bonus = d.bonus.filter(x => x.id !== id);
  atSaveDraft();
  atRender();
}

function atAddCustomFilm(title, dir, year) {
  const cn = String(title || '').trim().slice(0, 80);
  if (!cn) { toast(tr('请输入片名')); return; }
  const item = { id: 'custom-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), custom: true, cn, dir: String(dir || '').trim().slice(0, 60), y: String(year || '').trim().slice(0, 12) };
  const d = atLoadDraft();
  if (d.picks.length >= 10) {
    atOpenSwapDialog(item);
    return;
  }
  d.picks.push(item);
  document.getElementById('at-custom-form')?.reset();
  atSaveDraft();
  atRender();
  toast(tr('已加入个人海报（片库外影片不计入官方总榜）'));
}

function atOpenSwapDialog(incoming) {
  document.getElementById('at-swap-dialog')?.remove();
  const d = atLoadDraft();
  const en = LANG === 'en';
  const incInfo = atResolveItem(incoming);
  const dlg = document.createElement('dialog');
  dlg.id = 'at-swap-dialog';
  dlg.className = 'at-dialog';
  dlg.innerHTML =
    '<div class="at-dialog-head"><h3>' + esc(tr('已选满 10 部 · 点选要替换的影片')) + '</h3>' +
    '<button type="button" class="selector-close" data-at-close aria-label="' + esc(tr('关闭')) + '">×</button></div>' +
    '<p class="at-hint" style="margin:0 0 12px">' + esc(tr('将用')) + ' <b>' + esc(en ? (incInfo.en || incInfo.cn) : incInfo.cn) + '</b> ' + esc(tr('替换下方所选位次')) + '</p>' +
    '<div class="at-swap-grid">' + d.picks.map((it, i) => {
      const info = atResolveItem(it);
      const name = en ? (info.en || info.cn) : info.cn;
      return '<button type="button" class="at-card" data-at-swap-slot="' + i + '">' +
        '<span class="at-card-img">' + (info.poster ? '<img src="' + esc(info.poster) + '" alt="" loading="lazy">' : '<span class="at-card-ph">' + esc(name) + '</span>') +
        '<span class="at-card-badge">' + (i + 1) + '</span></span>' +
        '<span class="at-card-name">' + esc(name) + '</span></button>';
    }).join('') + '</div>';
  document.body.appendChild(dlg);
  dlg.addEventListener('click', e => {
    if (e.target === dlg || e.target.closest('[data-at-close]')) { dlg.close(); return; }
    const slot = e.target.closest('[data-at-swap-slot]');
    if (slot) {
      const idx = Number(slot.dataset.atSwapSlot);
      if (idx >= 0 && idx < d.picks.length) {
        d.picks[idx] = incoming;
        if (!incoming.custom) d.bonus = d.bonus.filter(x => x.id !== incoming.id);
        else document.getElementById('at-custom-form')?.reset();
        atSaveDraft();
        dlg.close();
        atRender();
      }
    }
  });
  dlg.addEventListener('close', () => dlg.remove());
  dlg.showModal();
}

function atOpenDuelDialog() {
  const AV = window.SparrowAnnualVote;
  const d = atLoadDraft();
  if (!AV || d.picks.length < 3) return;
  document.getElementById('at-duel-dialog')?.remove();
  const ids = d.picks.map(x => x.id);
  const byId = new Map(d.picks.map(x => [x.id, x]));
  const sorter = AV.createDuelSorter(ids);
  const en = LANG === 'en';

  const dlg = document.createElement('dialog');
  dlg.id = 'at-duel-dialog';
  dlg.className = 'at-dialog';

  function paint() {
    const pair = sorter.next();
    const prog = sorter.progress();
    if (!pair) {
      const ordered = (sorter.state.result || ids).map(id => byId.get(id)).filter(Boolean);
      d.picks = ordered;
      d.unordered = false;
      atSaveDraft();
      dlg.close();
      atRender();
      toast(tr('已完成两两 PK 排序！'));
      return;
    }
    const a = atResolveItem(byId.get(pair[0]));
    const b = atResolveItem(byId.get(pair[1]));
    const card = (info) => {
      const name = en ? (info.en || info.cn) : info.cn;
      const meta = [info.y, info.dir].filter(Boolean).join(' · ');
      return '<button type="button" class="at-duel-opt" data-duel-pick="' + esc(info.id) + '">' +
        '<span class="at-card-img">' + (info.poster ? '<img src="' + esc(info.poster) + '" alt="">' : '<span class="at-card-ph">' + esc(name) + '</span>') + '</span>' +
        '<b>' + esc(name) + '</b>' + (meta ? '<small>' + esc(meta) + '</small>' : '') + '</button>';
    };
    const top = dlg.scrollTop;
    dlg.innerHTML =
      '<div class="at-dialog-head"><h3>⚔️ ' + esc(tr('帮我排个序 · 更喜欢哪一部？')) + '</h3>' +
      '<button type="button" class="selector-close" data-at-close aria-label="' + esc(tr('关闭')) + '">×</button></div>' +
      '<div class="at-duel-prog"><i style="width:' + prog.pct + '%"></i></div>' +
      '<div class="at-duel-pair">' + card(a) + card(b) + '</div>' +
      '<div class="at-duel-foot"><span>' + esc(tr('进度约 ' + prog.pct + '%（第 ' + (prog.doneSteps + 1) + ' 轮）')) + '</span>' +
      '<button type="button" class="text-button" data-duel-undo' + (prog.canUndo ? '' : ' disabled') + '>' + esc(tr('撤回上一步')) + '</button></div>';
    dlg.scrollTop = top;
  }

  document.body.appendChild(dlg);
  dlg.addEventListener('click', e => {
    if (e.target === dlg || e.target.closest('[data-at-close]')) { dlg.close(); return; }
    if (e.target.closest('[data-duel-undo]')) { sorter.undo(); paint(); return; }
    const pick = e.target.closest('[data-duel-pick]');
    if (pick) { sorter.pick(pick.dataset.duelPick); paint(); }
  });
  dlg.addEventListener('close', () => dlg.remove());
  paint();
  dlg.showModal();
}

async function atExportPosterPNG(mode) {
  const d = atLoadDraft();
  if (!d.picks.length) { toast(tr('请先选择至少 1 部影片')); return; }
  const curRev = atCurrentReview();
  const exportMode = (mode === 'long' || mode === 'review') && curRev.review ? mode : 'poster';
  const fileMap = {
    poster: 'sparrow-best10-2026.png',
    long: 'sparrow-best10-2026-long.png',
    review: 'sparrow-best10-2026-review.png'
  };
  const titleMap = {
    poster: tr('我的 2026 年度十佳'),
    long: tr('我的 2026 年度十佳与评语长图'),
    review: tr('我的 2026 年度观影鉴片签')
  };
  const toastMap = {
    poster: tr('已下载 3:4 年度十佳高清海报'),
    long: tr('已下载完整长图（十佳 + 评语）'),
    review: tr('已下载 3:4 年度观影鉴片签')
  };
  atState.exportBusy = true;
  atRender();
  try {
    const cv = document.createElement('canvas');
    await atPaintCanvas(cv, { mode: exportMode, review: curRev.review });
    const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
    if (!blob) throw new Error('export failed');
    const url = URL.createObjectURL(blob);
    const fname = fileMap[exportMode];
    if (typeof showImgSheet === 'function' && /iPhone|iPad|MicroMessenger/i.test(navigator.userAgent)) {
      showImgSheet(url, fname, titleMap[exportMode]);
    } else {
      const a = document.createElement('a');
      a.href = url;
      a.download = fname;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast(toastMap[exportMode]);
    }
  } catch (e) {
    toast(tr('海报生成失败，请稍后重试'));
  } finally {
    atState.exportBusy = false;
    atRender();
  }
}

function atCopyTextList() {
  const AV = window.SparrowAnnualVote;
  const d = atLoadDraft();
  if (!AV || !d.picks.length) { toast(tr('请先选择至少 1 部影片')); return; }
  const txt = AV.formatTextList(d, F, { en: LANG === 'en' });
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(() => toast(tr('已复制年度十佳纯文本片单')), () => toast(tr('复制失败，请手动复制')));
  } else {
    toast(tr('当前浏览器不支持自动复制'));
  }
}

function atHeroHTML() {
  const phase = atPhase();
  const cnt = atState.remote && typeof atState.remote.ballotCount === 'number' ? atState.remote.ballotCount : null;
  const receipt = atLoadReceipt();
  const phaseText = phase === 'revealed'
    ? tr('2026 观众年度十佳（内地首次公映）与重映单列榜已揭晓')
    : phase === 'counting'
      ? tr('投票已于 2027.01.31 截止 · 计票中，2027.02.02 统一开榜')
      : tr('主榜统计 2026 年内地首次公映院线片（不按制片年份筛）；2026 重映单列；影展片与手填片仅展示于你的个人海报。');

  return '<header class="at-hero">' +
    '<div class="at-hero-copy">' +
      '<span class="at-kicker">SPARROW FILM PASSPORT · 2026 ANNUAL POLL</span>' +
      '<h1 class="sec">' + esc(tr('2026 年度十佳票选')) + '</h1>' +
      '<p class="at-hero-sub">' + esc(phaseText) + '</p>' +
    '</div>' +
    '<div class="at-hero-meta">' +
      '<span class="at-pill">' + esc(tr('封票 2027.01.31 · 开榜 02.02')) + '</span>' +
      (cnt !== null ? '<span class="at-pill">' + esc(tr('已收到')) + ' <b>' + cnt + '</b> ' + esc(tr('份选票')) + '</span>' : '') +
      (receipt && receipt.updatedAt ? '<span class="at-pill on">✓ ' + esc(tr('已参与投票')) + '</span>' : '') +
    '</div>' +
  '</header>';
}

function atStyleDockHTML(d) {
  const AP = window.SparrowAnnualPoster;
  const en = LANG === 'en';
  const tabs = [
    ['layout', tr('版式')],
    ['theme', tr('主题')],
    ['display', tr('显示')],
    ['text', tr('文案')]
  ];
  let pane = '';
  if (atState.dockTab === 'layout') {
    const wf = {
      tiers: '<span class="at-wf" style="grid-template-columns:repeat(3,1fr);grid-template-rows:1.6fr 1fr .8fr"><i></i><i></i><i></i><i></i><i></i><i></i><i style="grid-column:span 3"></i></span>',
      grid: '<span class="at-wf" style="grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(3,1fr)">' + '<i></i>'.repeat(12) + '</span>',
      editorial: '<span class="at-wf" style="grid-template-columns:1fr 1fr;grid-template-rows:1.4fr 1fr 1fr"><i style="grid-column:span 2"></i><i></i><i></i><i></i><i></i></span>'
    };
    pane = '<div class="at-choice-grid">' + AP.LAYOUTS.map(l =>
      '<button type="button" class="at-choice" data-at-layout="' + l.id + '" aria-pressed="' + (d.layout === l.id) + '">' +
      (wf[l.id] || '') + '<span>' + esc(en ? l.nameEn : l.name) + '</span></button>'
    ).join('') + '</div>';
  } else if (atState.dockTab === 'theme') {
    const curSf = d.surface || 'auto';
    pane = '<div class="at-choice-grid cols4">' + Object.values(AP.THEMES).map(th => {
      const dots = (th.swatches || [th.accent, th.gold]).slice(0, 3);
      const sfCls = ' sf-' + (th.defaultSurface || 'grain');
      return '<button type="button" class="at-choice" data-at-theme="' + th.id + '" aria-pressed="' + (d.theme === th.id) + '">' +
        '<span class="at-swatch' + sfCls + '" style="background:' + th.bg + '">' +
          '<i class="at-sw-dots">' + dots.map(c => '<em style="background:' + c + '"></em>').join('') + '</i>' +
          '<span style="background:' + th.accent + '"></span>' +
        '</span>' +
        '<span>' + esc(en ? th.nameEn : th.name) + '</span></button>';
    }).join('') + '</div>' +
    (Array.isArray(AP.SURFACES)
      ? '<div class="at-surface-bar">' +
          '<span class="at-surface-lab">' + esc(tr('表面肌理')) + '</span>' +
          '<div class="at-surface-pills" role="group" aria-label="' + esc(tr('表面肌理')) + '">' +
            AP.SURFACES.map(sf =>
              '<button type="button" class="at-sf-pill" data-at-surface="' + sf.id + '" aria-pressed="' + (curSf === sf.id) + '">' +
              esc(en ? sf.shortEn : sf.short) + '</button>'
            ).join('') +
          '</div>' +
        '</div>'
      : '');
  } else if (atState.dockTab === 'display') {
    pane = '<div class="at-toggles">' +
      '<label class="at-toggle-row"><span>' + esc(tr('在海报上显示名次（1–10）')) + '</span><input type="checkbox" data-at-opt="showRank"' + (d.showRank !== false ? ' checked' : '') + '></label>' +
      '<label class="at-toggle-row"><span>' + esc(tr('在海报底部展示「特别提及」')) + '</span><input type="checkbox" data-at-opt="showBonus"' + (d.showBonus !== false ? ' checked' : '') + '></label>' +
      '<label class="at-toggle-row"><span>' + esc(tr('显示护照持有人署名')) + '</span><input type="checkbox" data-at-opt="showHolder"' + (d.showHolder !== false ? ' checked' : '') + '></label>' +
      '<label class="at-toggle-row"><span>' + esc(tr('显示胶片色票与油墨密度条')) + '</span><input type="checkbox" data-at-opt="showSwatches"' + (d.showSwatches !== false ? ' checked' : '') + '></label>' +
    '</div>';
  } else {
    const top1 = d.picks[0] ? atResolveItem(d.picks[0]) : null;
    pane = '<div class="at-custom-form">' +
      '<input type="text" class="at-input" maxlength="30" data-at-field="title" value="' + esc(d.title || '') + '" placeholder="' + esc(tr('海报标题（默认：我的 2026 年度十佳）')) + '">' +
      '<input type="text" class="at-input" maxlength="36" data-at-field="subtitle" value="' + esc(d.subtitle || '') + '" placeholder="' + esc(tr('一句话年度注脚（选填，例如：大银幕最动人的一年）')) + '">' +
      (top1 ? '<input type="text" class="at-input" maxlength="40" data-at-blurb="' + esc(top1.id) + '" value="' + esc((d.blurbs && d.blurbs[top1.id]) || '') + '" placeholder="' + esc(tr('给第 1 名《' + top1.cn + '》写一句推荐语（选填，≤40 字）')) + '">' : '') +
    '</div>';
  }
  return '<section class="at-dock" aria-label="' + esc(tr('海报样式')) + '">' +
    '<div class="at-dock-tabs" role="tablist">' + tabs.map(([k, lab]) =>
      '<button type="button" role="tab" data-at-dock="' + k + '" aria-selected="' + (atState.dockTab === k) + '">' + esc(lab) + '</button>'
    ).join('') + '</div>' +
    '<div class="at-dock-pane">' + pane + '</div>' +
  '</section>';
}

function atBonusResultsHTML(d, pools) {
  const en = LANG === 'en';
  if (d.bonus.length >= 3 || !atState.bonusQ.trim()) return '';
  const bq = atState.bonusQ.trim().toLowerCase();
  const pickedIds = new Set(d.picks.map(x => x.id));
  const bonusIds = new Set(d.bonus.map(x => x.id));
  const bonusMatches = FILMS.filter(f => (pools.mainIds.has(f.id) || pools.rereleaseIds.has(f.id)) && !pickedIds.has(f.id) && !bonusIds.has(f.id) && (
    String(f.cn || '').toLowerCase().includes(bq) || String(f.en || '').toLowerCase().includes(bq) || String(f.dir || '').toLowerCase().includes(bq)
  )).slice(0, 8);
  return bonusMatches.map(f =>
    '<button type="button" class="at-bonus-res" data-at-bonus-add="' + esc(f.id) + '"><span>' + esc(en ? (f.en || f.cn) : f.cn) + '</span><small>＋ ' + esc(tr('添加')) + '</small></button>'
  ).join('');
}

function atStudioHTML() {
  const AV = window.SparrowAnnualVote;
  const d = atLoadDraft();
  const en = LANG === 'en';
  const pools = atPools();
  const festProgs = atBrowseProgs();
  const watchedList = atWatchedBrowse(pools);
  const phase = atPhase();
  const official = AV.extractOfficialBallot(d, pools.mainIds, pools.rereleaseIds);
  const receipt = atLoadReceipt();

  if (atState.tab === 'watched' && !watchedList.length) atState.tab = 'main-2026';
  const films = atFilmsForTab(atState.tab, atState.q, atState.sort, pools);
  const rankMap = new Map(d.picks.map((it, idx) => [it.id, idx + 1]));

  const tabBtns = [
    ['main-2026', tr('2026 院线首映') + ' (' + pools.mainIds.size + ')'],
    ['rerelease-2026', tr('2026 重映单列') + ' (' + pools.rereleaseIds.size + ')']
  ];
  if (watchedList.length) tabBtns.push(['watched', tr('我的已看') + ' (' + watchedList.length + ')']);
  festProgs.forEach(p => {
    const short = en && p.en ? p.en : p.name.replace(/^2026/, '');
    tabBtns.push([p.id, short]);
  });

  const isFestTab = !atState.q && atState.tab !== 'main-2026' && atState.tab !== 'rerelease-2026' && atState.tab !== 'watched';
  const scopeNote = atState.q
    ? ''
    : atState.tab === 'rerelease-2026'
      ? '<p class="at-scope-note">' + esc(tr('2026 年内地重映影片不计入首次公映主榜，将自动汇总进开榜后的「2026 重映榜（单列）」。')) + '</p>'
      : isFestTab
        ? '<p class="at-scope-note">' + esc(tr('影展专题片可自由选入你的个人十佳海报，不计入 2026 院线官方总榜。')) + '</p>'
        : '';

  const unwatchedN = atUnwatchedPickedCount();

  const dockParts = [tr('主榜 ' + official.eligibleCount + ' 部')];
  if (official.rereleaseCount) dockParts.push(tr('重映 ' + official.rereleaseCount + ' 部'));
  if (official.posterOnlyCount) dockParts.push(tr('仅海报 ' + official.posterOnlyCount + ' 部'));

  const leftHTML =
    '<section class="at-panel" aria-label="' + esc(tr('选片工作台')) + '">' +
      '<div class="at-panel-head"><h2>' + esc(tr('挑选 2026 影片')) + '</h2><small>' + esc(tr('点海报即入榜 · 再点取消')) + '</small></div>' +
      '<div class="at-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
        '<input type="search" id="at-search" value="' + esc(atState.q) + '" placeholder="' + esc(tr('搜 2026 院线首映、重映或影展片名、导演…')) + '" aria-label="' + esc(tr('搜索影片')) + '">' +
        '<button type="button" class="at-clear-q" data-at-clear-q aria-label="' + esc(tr('清除搜索')) + '"' + (atState.q ? '' : ' hidden') + '>×</button>' +
      '</div>' +
      '<div class="at-choices">' +
      (!atState.q ? '<div class="at-tabs" role="group" aria-label="' + esc(tr('片单分类')) + '">' + tabBtns.map(([id, lab]) =>
        '<button type="button" class="at-tab" data-at-tab="' + esc(id) + '" aria-pressed="' + (atState.tab === id) + '">' + esc(lab) + '</button>'
      ).join('') + '</div>' : '') +
      scopeNote +
      '<div class="at-sort-row"><div class="at-sorts">' +
        [['default', tr('推荐顺序')], ['early', tr('上映由早到晚')], ['late', tr('上映由晚到早')]].map(([k, lab]) =>
          '<button type="button" class="at-sort-btn" data-at-sort="' + k + '" aria-pressed="' + (atState.sort === k) + '">' + esc(lab) + '</button>'
        ).join('') +
      '</div><button type="button" class="at-expand-btn" data-at-expand>' + esc(atState.expanded ? tr('收起列表') : tr('展开全部') + ' (' + films.length + ')') + '</button></div>' +
      (films.length
        ? '<div class="at-grid' + (atState.expanded ? ' expanded' : '') + '">' + films.map(f => {
            const rk = rankMap.get(f.id) || 0;
            const img = atPosterUrl(f, false);
            const seen = !!(watched[f.id] && !watched[f.id].del && watched[f.id].d);
            const isRe = pools.rereleaseIds.has(f.id);
            const isMain = pools.mainIds.has(f.id);
            const name = en ? (f.en || f.cn) : f.cn;
            const cornerTag = seen ? tr('已看') : isRe ? tr('重映') : (!isMain && atState.q ? tr('仅海报') : '');
            return '<button type="button" class="at-card" data-at-pick="' + esc(f.id) + '" aria-pressed="' + (rk > 0) + '">' +
              '<span class="at-card-img">' +
                (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : '<span class="at-card-ph">' + esc(name) + '</span>') +
                (rk ? '<span class="at-card-badge">' + (d.unordered ? '✓' : rk) + '</span>' : '') +
                (cornerTag ? '<span class="at-card-seen">' + esc(cornerTag) + '</span>' : '') +
              '</span><span class="at-card-name">' + esc(name) + '</span></button>';
          }).join('') + '</div>'
        : '<p class="at-hint" style="text-align:center;padding:24px 0">' + esc(tr('没有找到匹配的影片，可在下方手动添加至个人海报')) + '</p>') +
      '</div>' +
      '<div class="at-dockbar">' +
        '<div class="at-dock-l"><span class="at-dock-cnt">' + d.picks.length + '/10</span>' +
          '<span class="at-dock-sub">' + esc(dockParts.join(' · ')) + '</span></div>' +
        '<div class="at-dock-r">' +
          (d.picks.length ? '<button type="button" class="at-dock-btn" data-at-clear>' + esc(tr('清空')) + '</button>' : '') +
          '<button type="button" class="at-dock-btn go" data-at-jump>' + esc(tr('查看海报 ↓')) + '</button>' +
        '</div>' +
      '</div>' +
      '<details class="at-fold" id="at-custom"><summary><span>＋ ' + esc(tr('手动添加片库外电影')) + '</span><small>' + esc(tr('仅展示于个人海报')) + '</small></summary>' +
        '<div class="at-fold-body"><form class="at-custom-form" id="at-custom-form">' +
          '<input type="text" class="at-input" name="cn" maxlength="80" placeholder="' + esc(tr('输入影片片名（必填）')) + '" required>' +
          '<div class="at-custom-row"><input type="text" class="at-input" name="dir" maxlength="60" placeholder="' + esc(tr('导演（选填）')) + '">' +
          '<input type="text" class="at-input" name="y" maxlength="12" placeholder="' + esc(tr('年份')) + '"></div>' +
          '<button type="submit" class="secondary-button">' + esc(tr('加入我的个人十佳海报')) + '</button>' +
        '</form><p class="at-hint">' + esc(tr('提示：主榜仅统计 2026 年内地首次公映院线片，2026 重映单列榜单；影展片与手填片仅展示在你的个人海报中。')) + '</p></div>' +
      '</details>' +
      '<details class="at-fold" id="at-bonus"><summary><span>✦ ' + esc(tr('特别提及（0–3 部，选填）')) + '</span><small>' + d.bonus.length + '/3</small></summary>' +
        '<div class="at-fold-body">' +
          '<p class="at-hint">' + esc(tr('没挤进前十但很想提名的 2026 院线片可放在特别提及，不占主榜分数。')) + '</p>' +
          '<div class="at-bonus-chips">' + d.bonus.map(it => {
            const info = atResolveItem(it);
            return '<span class="at-bonus-chip">✦ ' + esc(en ? (info.en || info.cn) : info.cn) + '<button type="button" data-at-bonus-del="' + esc(it.id) + '" aria-label="' + esc(tr('移除')) + '">×</button></span>';
          }).join('') + '</div>' +
          '<div style="margin-top:8px"' + (d.bonus.length >= 3 ? ' hidden' : '') + '><input type="search" id="at-bonus-q" class="at-input" value="' + esc(atState.bonusQ) + '" placeholder="' + esc(tr('搜索 2026 院线片加入特别提及…')) + '"></div>' +
          '<div class="at-bonus-results">' + atBonusResultsHTML(d, pools) + '</div>' +
        '</div>' +
      '</details>' +
    '</section>';

  // Main-pool official slot points for display
  const mainPts = AV.slotPoints(official.picks.length, d.unordered);
  const mainIdxMap = new Map(official.picks.map((id, i) => [id, i]));

  const rankRows = d.picks.map((it, idx) => {
    const info = atResolveItem(it);
    const name = en ? (info.en || info.cn) : info.cn;
    const isMain = !it.custom && mainIdxMap.has(it.id);
    const isRe = !it.custom && pools.rereleaseIds.has(it.id);
    let badgeTag = '';
    if (isMain) {
      const pts = mainPts[mainIdxMap.get(it.id)] || 0;
      badgeTag = '<span class="mono">' + (d.unordered ? tr('主榜均分') : ('+' + pts + ' ' + tr('分'))) + '</span>';
    } else if (isRe) {
      badgeTag = '<span class="at-tag-re">' + esc(tr('重映单列')) + '</span>';
    } else {
      badgeTag = '<span class="at-tag-custom">' + esc(it.custom ? tr('仅个人海报') : tr('影展 · 仅个人海报')) + '</span>';
    }
    return '<div class="at-rank-item' + (idx < 3 && !d.unordered ? ' top3' : '') + '" draggable="true" data-at-row="' + idx + '">' +
      '<span class="at-rank-num">' + (d.unordered ? '·' : (idx + 1)) + '</span>' +
      '<div class="at-rank-info"><span class="at-rank-title">' + esc(name) + '</span>' +
        '<div class="at-rank-meta">' + badgeTag + (info.dir ? '<span>' + esc(info.dir) + '</span>' : '') + '</div>' +
      '</div>' +
      '<div class="at-rank-ops">' +
        (!d.unordered ? '<button type="button" class="at-ic-btn" data-at-up="' + idx + '"' + (idx === 0 ? ' disabled' : '') + ' aria-label="' + esc(tr('上移')) + '">↑</button>' : '') +
        (!d.unordered ? '<button type="button" class="at-ic-btn" data-at-down="' + idx + '"' + (idx === d.picks.length - 1 ? ' disabled' : '') + ' aria-label="' + esc(tr('下移')) + '">↓</button>' : '') +
        '<button type="button" class="at-ic-btn del" data-at-rm="' + idx + '" aria-label="' + esc(tr('移除')) + '">×</button>' +
      '</div>' +
    '</div>';
  }).join('');

  const curRev = atCurrentReview();
  const rev = curRev.review;
  const activePvMode = rev ? atState.previewMode : 'poster';
  const pvModes = [
    ['poster', tr('3:4 十佳海报')],
    ['long', tr('完整长图')],
    ['review', tr('3:4 鉴片签')]
  ];
  const pvTabsHTML = '<div class="at-pv-tabs" role="tablist" aria-label="' + esc(tr('海报预览模式')) + '"' + (rev ? '' : ' hidden') + '>' +
    pvModes.map(([m, lab]) =>
      '<button type="button" role="tab" data-at-pv-mode="' + m + '" aria-selected="' + (activePvMode === m) + '">' + esc(lab) + '</button>'
    ).join('') + '</div>';

  const canGenRev = d.picks.length >= (AV.REVIEW_MIN_FILMS || 3);
  const revCardHTML = '<section class="at-rev-card" aria-label="' + esc(tr('2026 年度观影评语与银幕人格')) + '">' +
    '<div class="at-rev-head">' +
      '<h3>✦ ' + esc(tr('2026 年度观影评语与银幕人格')) + '</h3>' +
      (rev
        ? '<button type="button" class="at-tool-btn" data-at-rev-regen' + (atState.revBusy ? ' disabled' : '') + '>' + esc(atState.revBusy ? tr('生成中…') : tr('重新生成')) + '</button>'
        : '<span class="at-rev-req">' + esc(canGenRev ? tr('已就绪') : tr('满 3 部即可生成')) + '</span>') +
    '</div>' +
    (atState.revBusy
      ? atThinkStageHTML()
      : rev
        ? '<div class="at-rev-body">' +
            '<div class="at-rev-persona">' + esc(rev.persona) + '</div>' +
            (rev.tags && rev.tags.length
              ? '<div class="at-rev-tags">' + rev.tags.map(tg => '<span class="at-rev-tag">#' + esc(tg) + '</span>').join('') + '</div>'
              : '') +
            (rev.top1Note ? '<div class="at-rev-top1"><b>' + esc(tr('榜首判词')) + '</b><span>' + esc(rev.top1Note) + '</span></div>' : '') +
            '<div class="at-rev-sum">' + String(rev.summary || '').split(/\n+/).filter(Boolean).map(p => '<p>' + esc(p) + '</p>').join('') + '</div>' +
            (rev.tagline
              ? '<div class="at-rev-quote"><span>「' + esc(rev.tagline) + '」</span>' +
                '<button type="button" class="at-tool-btn" data-at-rev-tagline>' + esc(tr('填入海报副标题')) + '</button></div>'
              : '') +
            '<p class="at-hint" style="margin:0">' + esc(tr('可在上方切换预览，导出「完整长图」，或导出「3:4 十佳海报 + 3:4 鉴片签」双图发小红书 / 朋友圈。')) + '</p>' +
          '</div>'
        : '<div class="at-rev-empty">' +
            '<p class="at-hint" style="margin:0">' + esc(tr('根据你挑选的 2026 年度片单，自动提炼你的银幕人格、观影关键词、榜首判词与年度总评，可直接合成进完整长图或 3:4 鉴片签。')) + '</p>' +
            '<button type="button" class="at-rev-go" data-at-rev-gen' + (!canGenRev || atState.revBusy ? ' disabled' : '') + '>' +
              esc(atState.revBusy ? tr('正在生成年度评语…') : tr('✦ 生成我的年度评语')) +
            '</button>' +
          '</div>') +
    (atState.revMsg ? '<p class="at-status-msg' + (atState.revErr ? ' err' : '') + '" role="status">' + esc(atState.revMsg) + '</p>' : '') +
  '</section>';

  const voteTitle = phase === 'voting'
    ? (receipt && receipt.updatedAt ? tr('已计入 2026 观众总榜 · 封票前可更新') : tr('提交参与 2026 观影护照年度十佳投票'))
    : phase === 'counting'
      ? tr('投票已于 2027.01.31 截止 · 等待 02.02 开榜')
      : tr('2026 观众年度十佳已揭晓');

  const voteDesc = phase === 'voting'
    ? (official.canSubmit
        ? tr('主榜将提交 ' + official.eligibleCount + ' 部 2026 内地首次公映院线片（权重 15→2，所有有效选票一视同仁）' + (official.rereleaseCount ? '，另含 ' + official.rereleaseCount + ' 部重映单列' : '') + '。投票期不公开排名，2027.02.02 统一开榜。')
        : tr('主榜还差 ' + (3 - official.eligibleCount) + ' 部 2026 内地首次公映院线片即可提交（满 3–10 部即可交票；未满也可先导出个人海报）。'))
    : tr('个人年度十佳海报随时可继续编辑和导出。');

  const rightHTML =
    '<section class="at-stage" id="at-stage" aria-label="' + esc(tr('海报预览与投票提交')) + '">' +
      '<div class="at-canvas-card">' +
        pvTabsHTML +
        '<div class="at-canvas-wrap' + (activePvMode === 'long' && rev ? ' is-long' : '') + '"><canvas id="at-canvas" width="1200" height="1600"></canvas></div>' +
        '<div class="at-rank-tools">' +
          '<div class="at-rank-tools-l">' +
            '<button type="button" class="at-tool-btn teal" data-at-duel' + (d.picks.length < 3 ? ' disabled' : '') + '>⚔️ ' + esc(tr('帮我排个序（两两 PK）')) + '</button>' +
            '<button type="button" class="at-tool-btn" data-at-unordered aria-pressed="' + (!!d.unordered) + '">' + esc(tr('不分先后')) + '</button>' +
          '</div>' +
          '<span class="at-hint" style="margin:0">' + esc(d.picks.length ? tr('可上下调位或拖拽排序') : tr('从左侧点选海报开始')) + '</span>' +
        '</div>' +
        '<div class="at-rank-list">' + rankRows + '</div>' +
      '</div>' +
      atStyleDockHTML(d) +
      revCardHTML +
      '<section class="at-action-card">' +
        '<div class="at-vote-box">' +
          '<h3>' + esc(voteTitle) + '</h3>' +
          '<p>' + esc(voteDesc) + '</p>' +
          (phase === 'voting'
            ? '<div class="at-btn-row"><button type="button" class="primary-button" data-at-submit' + (!official.canSubmit || atState.busy ? ' disabled' : '') + '>' +
                esc(atState.busy ? tr('提交中…') : (receipt && receipt.updatedAt ? tr('更新我的 2026 选票') : tr('提交选票 · 计入护照总榜'))) +
              '</button></div>'
            : '') +
          (atState.msg ? '<p class="at-status-msg' + (atState.msgErr ? ' err' : '') + '" role="status">' + esc(atState.msg) + '</p>' : '') +
        '</div>' +
        (rev
          ? '<div class="at-btn-row">' +
              '<button type="button" class="secondary-button at-btn-emph" data-at-export="long"' + (!d.picks.length || atState.exportBusy ? ' disabled' : '') + '>' + esc(atState.exportBusy ? tr('生成中…') : tr('导出完整长图（十佳 + 评语）')) + '</button>' +
            '</div>' +
            '<div class="at-btn-row">' +
              '<button type="button" class="secondary-button" data-at-export="poster"' + (!d.picks.length || atState.exportBusy ? ' disabled' : '') + '>' + esc(tr('导出 3:4 十佳海报')) + '</button>' +
              '<button type="button" class="secondary-button" data-at-export="review"' + (!d.picks.length || atState.exportBusy ? ' disabled' : '') + '>' + esc(tr('导出 3:4 鉴片签')) + '</button>' +
            '</div>' +
            '<div class="at-btn-row">' +
              '<button type="button" class="secondary-button" data-at-copy-txt' + (!d.picks.length ? ' disabled' : '') + '>' + esc(tr('复制纯文本片单')) + '</button>' +
            '</div>'
          : '<div class="at-btn-row">' +
              '<button type="button" class="secondary-button" data-at-export="poster"' + (!d.picks.length || atState.exportBusy ? ' disabled' : '') + '>' + esc(atState.exportBusy ? tr('生成中…') : tr('导出高清海报 PNG')) + '</button>' +
              '<button type="button" class="secondary-button" data-at-copy-txt' + (!d.picks.length ? ' disabled' : '') + '>' + esc(tr('复制纯文本片单')) + '</button>' +
            '</div>') +
        (unwatchedN > 0
          ? '<div class="at-watched-nudge"><span>' + esc(tr('有 ' + unwatchedN + ' 部已选影片尚未在护照里标记「看过」')) + '</span>' +
            '<button type="button" class="text-button" data-at-mark-watched>' + esc(tr('顺手存入我的 2026 观影护照')) + ' ›</button></div>'
          : '') +
      '</section>' +
    '</section>';

  return '<div class="at-studio">' + leftHTML + rightHTML + '</div>';
}

function atResultsHTML() {
  const AV = window.SparrowAnnualVote;
  const en = LANG === 'en';
  const rem = atState.remote;
  const films = (rem && Array.isArray(rem.films)) ? rem.films : [];
  const rereleases = (rem && Array.isArray(rem.rereleases)) ? rem.rereleases : [];

  if (!films.length && !rereleases.length) {
    return '<section class="at-panel" style="text-align:center;padding:36px 18px">' +
      '<h2 style="margin:0 0 8px">' + esc(tr('2026 观影护照年度十佳正在汇票中')) + '</h2>' +
      '<p class="at-hint">' + esc(tr('暂无公开汇总数据，你仍可切换到「我的个人十佳海报」制作并导出分享图。')) + '</p>' +
    '</section>';
  }

  const byMain = films.filter(x => x.voters > 0).slice().sort((a, b) => b.score - a.score || b.firsts - a.firsts || b.top3 - a.top3 || b.voters - a.voters || b.bonus - a.bonus);
  const byConsensus = films.filter(x => x.voters > 0).slice().sort((a, b) => b.voters - a.voters || b.score - a.score);
  const byFirsts = films.filter(x => x.firsts > 0).slice().sort((a, b) => b.firsts - a.firsts || b.top3 - a.top3 || b.score - a.score);
  const byBonus = films.filter(x => x.bonus > 0).slice().sort((a, b) => b.bonus - a.bonus || b.voters - a.voters);
  const byRe = rereleases.filter(x => x.voters > 0).slice().sort((a, b) => b.voters - a.voters);

  const activeList = atState.lens === 'rerelease' ? byRe : atState.lens === 'consensus' ? byConsensus : atState.lens === 'firsts' ? byFirsts : atState.lens === 'bonus' ? byBonus : byMain;

  let personalHTML = '';
  const mine = rem && rem.mine;
  if (mine && Array.isArray(mine.picks) && mine.picks.length) {
    const res = AV.resonance(mine, byMain);
    const wolves = AV.loneWolfBadges(mine, byMain);
    const twins = Array.isArray(rem.twins) ? rem.twins : [];
    personalHTML = '<section class="at-res-card">' +
      '<div class="at-res-top"><div><small class="at-kicker" style="margin-bottom:2px">' + esc(tr('你的 2026 开榜个人共振报告')) + '</small>' +
      '<div class="at-res-arch">' + esc(en ? res.archetypeEn : res.archetype) + '</div></div>' +
      '<div class="at-res-pct">' + res.pct + '%</div></div>' +
      '<p class="at-hint" style="margin:0">' + esc(tr('你的主榜十佳与全站 2026 首次公映总榜 Top 10 命中 ' + res.matched + ' 部。')) + '</p>' +
      (wolves.length ? '<div class="at-wolf-list">' + wolves.map(w => {
        const f = F[w.id];
        const title = f ? (en ? (f.en || f.cn) : f.cn) : w.id;
        return '<span class="at-wolf">✦ ' + esc(w.kind === 'sole_voter' ? tr('独行侠 · 唯一把《' + title + '》送进年度十佳的人') : tr('唯一把《' + title + '》排在第 1 名的人')) + '</span>';
      }).join('') + '</div>' : '') +
      (twins.length ? '<div class="at-twins">' + twins.map((tw, i) =>
        '<div class="at-twin"><b>' + esc(tr('匿名品味双生子 #' + (i + 1) + ' · 重合度 ' + tw.pct + '% · 共同选了 ' + tw.sharedCount + ' 部')) + '</b>' +
        (tw.recs && tw.recs.length ? '<div class="at-twin-recs"><span style="color:var(--muted)">' + esc(tr('TA 投了但你没选：')) + '</span>' + tw.recs.map(id => {
          const f = F[id];
          if (!f) return '';
          const on = typeof isWant === 'function' && isWant(id);
          return '<button type="button" class="at-sort-btn" data-at-want="' + esc(id) + '" aria-pressed="' + on + '">' + (on ? '✓ ' : '＋ ') + esc(en ? (f.en || f.cn) : f.cn) + '</button>';
        }).join('') + '</div>' : '') + '</div>'
      ).join('') + '</div>' : '') +
    '</section>';
  }

  const lenses = [
    ['main', tr('年度总榜（首次公映）')],
    ['rerelease', tr('2026 重映榜（单列）')],
    ['consensus', tr('全民共识榜')],
    ['firsts', tr('年度挚爱榜')],
    ['bonus', tr('特别提及墙')]
  ];

  const rowsHTML = activeList.slice(0, 30).map((row, idx) => {
    const f = F[row.id];
    const name = f ? (en ? (f.en || f.cn) : f.cn) : row.id;
    const img = f ? atPosterUrl(f, false) : '';
    const quote = Array.isArray(row.blurbs) && row.blurbs[0] ? row.blurbs[0] : '';
    const metric = atState.lens === 'rerelease' || atState.lens === 'consensus'
      ? ('<strong>' + row.voters + '</strong><small>' + esc(tr('人票选')) + '</small>')
      : atState.lens === 'firsts'
        ? ('<strong>' + row.firsts + '</strong><small>' + esc(tr('次第一')) + '</small>')
        : atState.lens === 'bonus'
          ? ('<strong>' + row.bonus + '</strong><small>' + esc(tr('次提及')) + '</small>')
          : ('<strong>' + row.score + '</strong><small>' + esc(tr('分')) + '</small>');

    return '<a class="at-chart-row' + (idx < 3 ? ' top3' : '') + '" href="#film-' + esc(row.id) + '">' +
      '<span class="at-chart-rk">' + String(idx + 1).padStart(2, '0') + '</span>' +
      '<span class="at-chart-img">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : '') + '</span>' +
      '<div class="at-chart-body"><b>' + esc(name) + (f && f.version ? ' <small class="edition">' + esc(f.version) + '</small>' : '') + '</b>' +
        '<div class="at-chart-meta">' + esc([f && f.dir, row.voters ? row.voters + tr(' 人选入') : '', row.firsts ? row.firsts + tr(' 次 #1') : ''].filter(Boolean).join(' · ')) + '</div>' +
        (quote ? '<p class="at-chart-quote">“' + esc(quote) + '”</p>' : '') +
      '</div>' +
      '<div class="at-chart-score">' + metric + '</div>' +
    '</a>';
  }).join('');

  return '<div class="at-results">' +
    personalHTML +
    '<div class="at-lens-tabs">' + lenses.map(([k, lab]) =>
      '<button type="button" class="at-tab" data-at-lens="' + k + '" aria-pressed="' + (atState.lens === k) + '">' + esc(lab) + '</button>'
    ).join('') + '</div>' +
    (rowsHTML ? '<div class="at-chart-list">' + rowsHTML + '</div>' : '<p class="at-hint" style="text-align:center;padding:24px 0">' + esc(tr('该分榜暂无上榜影片')) + '</p>') +
  '</div>';
}

// Keep picker positions in this page session, separate from the saved ballot.
// Use the key attached at render time: click handlers change atState before rendering.
const atPickerPositions = new Map();
const atPickerKeys = new WeakMap();
let atPickerQuery = '';
function atRememberPicker(node) {
  const key = atPickerKeys.get(node);
  if (!key || !node.isConnected) return;
  atPickerPositions.set(key, { left: node.scrollLeft, top: node.scrollTop });
}
function atBindPicker(node, key) {
  if (!node || atPickerKeys.get(node) === key) return;
  if (!atPickerKeys.has(node)) {
    node.addEventListener('scroll', () => atRememberPicker(node), { passive: true });
  }
  atPickerKeys.set(node, key);
  const saved = atPickerPositions.get(key);
  if (saved) {
    node.scrollLeft = saved.left;
    node.scrollTop = saved.top;
  }
}
function atPickerKey() {
  // Don't retain a list of search terms. Each new query starts at its first result.
  const mode = atState.expanded ? 'expanded' : 'strip';
  if (atState.q) return 'search:' + mode;
  // Reordering the same list should not move the scroller.
  return mode + ':' + atState.tab;
}

// Keep the live search inputs, forms, disclosure elements and canvas attached.
// Replacing an open <details> or its focused input dismisses the mobile keyboard.
function atUpdateStudio(html, studio) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const next = template.content;
  if (!next.querySelector('.at-studio') ||
      !!main.querySelector('.at-mode-seg') !== !!next.querySelector('.at-mode-seg')) {
    main.innerHTML = html;
    return;
  }
  for (const selector of [
    '.at-hero', '.at-choices', '.at-dockbar', '#at-bonus summary small',
    '.at-bonus-chips', '.at-bonus-results', '.at-pv-tabs', '.at-rank-tools', '.at-rank-list',
    '.at-dock', '.at-rev-card', '.at-action-card'
  ]) {
    const current = main.querySelector(selector);
    const fresh = next.querySelector(selector);
    if (!current || !fresh) { main.innerHTML = html; return; }
    if (current.isEqualNode(fresh)) continue;
    const top = current.scrollTop;
    current.replaceWith(fresh);
    if (top) fresh.scrollTop = top;
  }
  const search = studio.querySelector('#at-search');
  if (search.value !== atState.q) search.value = atState.q;
  studio.querySelector('[data-at-clear-q]').hidden = !atState.q;
  const bonus = studio.querySelector('#at-bonus-q');
  bonus.parentElement.hidden = atLoadDraft().bonus.length >= 3;
  if (bonus.value !== atState.bonusQ) bonus.value = atState.bonusQ;
}

function atRender() {
  // A late vote/export response must not replace a page the user navigated to.
  if (location.hash !== '#top10-2026') return;
  const view = main.querySelector('.at-view');
  const studio = main.querySelector('.at-studio');
  const y = window.scrollY;
  main.querySelectorAll('.at-tabs, .at-grid').forEach(atRememberPicker);
  if (atState.q !== atPickerQuery) {
    atPickerPositions.delete('search:strip');
    atPickerPositions.delete('search:expanded');
    atPickerQuery = atState.q;
  }
  const focused = document.activeElement;
  const focusKey = focused && view?.contains(focused)
    ? Object.keys(focused.dataset).find(k => /^at[A-Z]/.test(k)) : null;
  const phase = atPhase();
  const modeSeg = phase === 'revealed'
    ? '<div class="at-mode-seg" role="group" aria-label="' + esc(tr('切换视图')) + '">' +
        '<button type="button" data-at-view="results" aria-pressed="' + (atState.view === 'results') + '">' + esc(tr('2026 护照年度总榜')) + '</button>' +
        '<button type="button" data-at-view="studio" aria-pressed="' + (atState.view === 'studio') + '">' + esc(tr('我的个人十佳海报')) + '</button>' +
      '</div>'
    : '';

  const html =
    '<section class="view gut at-view" data-at-lang="' + LANG + '">' +
      subBackHTML() +
      atHeroHTML() +
      modeSeg +
      (phase === 'revealed' && atState.view === 'results' ? atResultsHTML() : atStudioHTML()) +
    '</section>';

  if (studio && view.dataset.atLang === LANG) atUpdateStudio(html, studio);
  else main.innerHTML = html;

  atBindPicker(main.querySelector('.at-tabs'), 'tabs');
  atBindPicker(main.querySelector('.at-grid'), atPickerKey());
  if (focusKey && !focused.isConnected) {
    const target = Array.from(main.querySelectorAll('button, input')).find(el =>
      el.dataset[focusKey] === focused.dataset[focusKey] && !el.disabled);
    target?.focus({ preventScroll: true });
    if (target && focused.selectionStart != null) {
      target.setSelectionRange(focused.selectionStart, focused.selectionEnd);
    }
  }
  if (view && window.scrollY !== y) window.scrollTo({ top: y, behavior: 'instant' });

  const cv = document.getElementById('at-canvas');
  if (cv) atPaintCanvas(cv);
}

function annualTop10Page() {
  if (!window.SparrowAnnualVote || !window.SparrowAnnualPoster) {
    main.innerHTML = '<section class="view gut at-view">' + subBackHTML() + '<p class="muted" style="padding:40px 0;text-align:center">' + esc(tr('加载 2026 年度十佳中…')) + '</p></section>';
    Promise.all([loadLib('annualVote'), loadLib('annualPoster')]).then(() => {
      if ((location.hash.slice(1) || '') === 'top10-2026') annualTop10Page();
    }).catch(() => {
      main.innerHTML = '<section class="view gut at-view">' + subBackHTML() + '<p class="muted" style="padding:40px 0;text-align:center">' + esc(tr('加载失败，请检查网络后刷新')) + '</p></section>';
    });
    return;
  }
  atLoadDraft();
  if (atPhase() === 'revealed' && !atState._userSwitchedView) atState.view = 'results';
  atRender();
  atFetchRemote(false);
}

const AT_BANNER_DISMISS_KEY = 'sparrow-at26-banner-v1';

function atEntryMetaLocal() {
  const receipt = atLoadReceipt();
  const voted = !!(receipt && receipt.updatedAt);
  let dismissed = '';
  try { dismissed = localStorage.getItem(AT_BANNER_DISMISS_KEY) || ''; } catch (e) {}
  const t = typeof now === 'function' ? now() : Date.now();
  if (window.SparrowAnnualVote && typeof window.SparrowAnnualVote.entryMeta === 'function') {
    return window.SparrowAnnualVote.entryMeta(t, { voted, dismissed });
  }
  const closes = Date.parse('2027-01-31T23:59:59+08:00');
  const reveals = Date.parse('2027-02-02T00:00:00+08:00');
  const homeUntil = Date.parse('2027-02-16T23:59:59+08:00');
  const archiveAt = Date.parse('2027-03-01T00:00:00+08:00');
  const stage = t >= archiveAt ? 'archived' : t >= reveals ? 'revealed' : t > closes ? 'counting' : 'voting';
  const dis = dismissed === stage || dismissed === 'all';
  if (stage === 'archived') {
    return { stage, badge: '历年榜单档案 · 2026', badgeEn: 'ANNUAL ARCHIVE · 2026', title: '2026 年度十佳', titleEn: 'Best Films of 2026', enKicker: 'BEST FILMS OF 2026 · ARCHIVE', sub: '重温 2026 年度十佳榜单，或继续生成你的年度银幕记忆。', subEn: 'Revisit the 2026 Audience Top 10 or create your personal poster.', cta: '收入历年榜单档案 · 查看 →', ctaEn: 'Open 2026 Archive →', banner: '', bannerEn: '', showHomeBanner: false };
  }
  if (stage === 'revealed') {
    return { stage, badge: '2026 年度十佳揭晓', badgeEn: '2026 RESULTS REVEALED', title: '2026 年度十佳', titleEn: 'Best Films of 2026', enKicker: 'BEST FILMS OF 2026', sub: '观众票选年度十佳与重映榜已正式揭晓，查看你的品味共振报告。', subEn: 'The 2026 Audience Top 10 & Re-release Chart are live.', cta: '查看 2026 年度十佳 →', ctaEn: 'View 2026 Results →', banner: '2026 年度十佳揭晓 · 查看护照观众总榜与个人共振报告', bannerEn: '2026 Best 10 Revealed · Explore the community chart', showHomeBanner: t <= homeUntil && !dis };
  }
  if (stage === 'counting') {
    return { stage, badge: '正在计票 · 仍可制作个人海报', badgeEn: 'COUNTING · POSTER OPEN', title: '2026 年度十佳', titleEn: 'Best Films of 2026', enKicker: 'BEST FILMS OF 2026', sub: '2026 年度票选已封票，2 月 2 日正式揭晓，现在仍可制作你的个人海报。', subEn: 'Ballots are being tallied for Feb 2. You can still build your poster.', cta: '制作我的十佳 →', ctaEn: 'Make My Best 10 →', banner: '2026 年度十佳正在计票 · 2 月 2 日揭晓，仍可制作个人海报', bannerEn: '2026 Best 10 counting · Reveals Feb 2 · Poster still open', showHomeBanner: !dis };
  }
  return { stage, badge: '参与年度十佳票选', badgeEn: 'ANNUAL POLL OPEN', title: '2026 年度十佳', titleEn: 'Best Films of 2026', enKicker: 'BEST FILMS OF 2026', sub: '选出你的十部电影，留住这一年的银幕记忆。', subEn: 'Pick your ten films and keep a magazine poster of your year at the cinema.', cta: '制作我的十佳 →', ctaEn: 'Make My Best 10 →', banner: '2026 年度十佳票选 · 1 分钟生成个人海报并投票', bannerEn: '2026 Best 10 Poll · Build your poster & vote in 1 min', showHomeBanner: !voted && !dis };
}

function atSamplePosterUrls(limit) {
  const out = [];
  const seen = new Set();
  const pushFilm = f => {
    if (!f || !f.id || seen.has(f.id)) return;
    const u = atPosterUrl(f, false);
    if (!u) return;
    seen.add(f.id);
    out.push(u);
  };
  const d = atLoadDraft();
  (d.picks || []).forEach(it => { if (it && !it.custom && F[it.id]) pushFilm(F[it.id]); });
  ['dune-part-three', 'the-odyssey', 'marty-supreme', 'sentimental-value-2025', 'project-hail-mary', 'shawshank-redemption', 'the-shining-1980', 'lin-chong-2026'].forEach(id => {
    if (out.length < limit && F[id]) pushFilm(F[id]);
  });
  if (out.length < limit) {
    FILMS.forEach(f => { if (out.length < limit && f && !f.ev && f.prog === 'cinema-2026') pushFilm(f); });
  }
  return out.slice(0, limit);
}

function atMiniPosterHTML(cls, urls, heading) {
  const top3 = [0, 1, 2].map(i => urls[i] ? '<img src="' + esc(urls[i]) + '" alt="" loading="lazy">' : '<i></i>').join('');
  const mid3 = [3, 4, 5].map(i => urls[i] ? '<img src="' + esc(urls[i]) + '" alt="" loading="lazy">' : '<i></i>').join('');
  return '<span class="at-mp ' + cls + '" aria-hidden="true">' +
    '<span class="at-mp-bar"></span>' +
    '<span class="at-mp-hd">' + esc(heading) + '</span>' +
    '<span class="at-mp-t3">' + top3 + '</span>' +
    '<span class="at-mp-bot"><span class="at-mp-mini">' + mid3 + '</span><span class="at-mp-lines"><s></s><s></s><s></s><s></s></span></span>' +
    '<span class="at-mp-ft"><b></b><u></u></span>' +
  '</span>';
}

/* 1. 首页（排片页）顶部：紧凑可关闭活动横条 */
function annualHomeBannerHTML() {
  const m = atEntryMetaLocal();
  if (!m.showHomeBanner) return '';
  const en = LANG === 'en';
  const txt = en ? m.bannerEn : m.banner;
  return '<div class="at-home-banner" id="at-home-banner">' +
    '<button type="button" class="at-hb-go" data-tab="top10-2026">' +
      '<span class="at-hb-star" aria-hidden="true">✦</span>' +
      '<span class="at-hb-txt">' + esc(txt) + '</span>' +
      '<span class="at-hb-arr" aria-hidden="true">›</span>' +
    '</button>' +
    '<button type="button" class="at-hb-x" data-at-banner-close="' + esc(m.stage) + '" aria-label="' + esc(tr('关闭提示')) + '">×</button>' +
  '</div>';
}

/* 2. 专题页顶部：电影杂志年度特刊封面专属卡片 */
function annualMagazineCardHTML() {
  const m = atEntryMetaLocal();
  const en = LANG === 'en';
  const urls = atSamplePosterUrls(6);
  const rot1 = urls.slice(2).concat(urls.slice(0, 2));
  const rot2 = urls.slice(4).concat(urls.slice(0, 4));
  return '<button type="button" class="at-mag" data-tab="top10-2026">' +
    '<div class="at-mag-l">' +
      '<span class="at-mag-10" aria-hidden="true">10</span>' +
      '<div class="at-mag-copy">' +
        '<div class="at-mag-top"><span class="at-mag-en">' + esc(m.enKicker) + '</span><span class="at-mag-pill">' + esc(en ? m.badgeEn : m.badge) + '</span></div>' +
        '<h2 class="at-mag-title">' + esc(en ? m.titleEn : m.title) + '</h2>' +
        '<p class="at-mag-sub">' + esc(en ? m.subEn : m.sub) + '</p>' +
        '<span class="at-mag-cta">' + esc(en ? m.ctaEn : m.cta) + '</span>' +
      '</div>' +
    '</div>' +
    '<div class="at-mag-fan" aria-hidden="true">' +
      atMiniPosterHTML('p-l', rot1, 'BEST 10 · 2026') +
      atMiniPosterHTML('p-c', urls, en ? 'My Best 10' : '我的 2026 年度十佳') +
      atMiniPosterHTML('p-r', rot2, 'SPARROW · 2026') +
    '</div>' +
  '</button>';
}

/* 3. 「我的」页：护照下方个人参与入口，展示个人制作进度 */
function annualMyEntryHTML() {
  const m = atEntryMetaLocal();
  const en = LANG === 'en';
  const d = atLoadDraft();
  const receipt = atLoadReceipt();
  const picksN = (d.picks || []).length;
  const voted = !!(receipt && receipt.updatedAt);
  let progLine = '';
  let pct = Math.min(100, picksN * 10);

  if (m.stage === 'revealed' || m.stage === 'archived') {
    progLine = voted
      ? (en ? 'Ballot submitted · View 2026 chart & your resonance report' : '已参与 2026 票选 · 查看年度总榜与你的共振报告')
      : (en ? '2026 chart is live · Build your personal Best 10 poster' : '2026 年度总榜已揭晓 · 仍可制作个人十佳海报');
    if (voted) pct = 100;
  } else if (voted) {
    const mainN = Array.isArray(receipt.picks) ? receipt.picks.length : 0;
    progLine = en
      ? ('✓ Ballot submitted (' + mainN + ' first-run) · ' + picksN + '/10 on poster')
      : ('✓ 已提交 2026 选票（主榜 ' + mainN + ' 部）· 个人海报 ' + picksN + '/10');
    pct = Math.max(pct, Math.min(100, mainN * 10));
  } else if (picksN >= 10) {
    progLine = en ? '10/10 picked · Ready to export poster & submit ballot' : '已选满 10/10 · 可导出高清海报并提交总榜选票';
  } else if (picksN > 0) {
    progLine = en ? ('In progress: ' + picksN + '/10 picked · Continue') : ('制作进度 ' + picksN + '/10 部 · 继续挑选与排位');
  } else {
    progLine = en ? 'Not started · Pick 10 films & craft your 3:4 magazine poster' : '尚未开始 · 挑选你的 2026 年度十佳，生成 3:4 杂志海报';
  }

  const urls = atSamplePosterUrls(6);
  const miniThumb = '<span class="at-my-thumb" aria-hidden="true">' +
    '<span class="at-mp-bar"></span>' +
    '<span class="at-mp-t3" style="padding:3px 3px 0">' + [0, 1, 2].map(i => urls[i] ? '<img src="' + esc(urls[i]) + '" alt="" loading="lazy">' : '<i></i>').join('') + '</span>' +
    '<span class="at-mp-bot" style="padding:2px 3px 0"><span class="at-mp-mini">' + [3, 4, 5].map(i => urls[i] ? '<img src="' + esc(urls[i]) + '" alt="" loading="lazy">' : '<i></i>').join('') + '</span><span class="at-mp-lines"><s></s><s></s><s></s></span></span>' +
    '<span class="at-mp-ft" style="height:6px;padding:0 3px"><b style="width:14px"></b><u style="width:4px;height:4px"></u></span>' +
  '</span>';

  return '<button type="button" class="at-my-card" data-tab="top10-2026">' +
    '<div class="at-my-body">' +
      '<div class="at-my-top"><span class="at-my-k">' + esc(m.enKicker) + '</span><span class="at-my-badge">' + esc(en ? m.badgeEn : m.badge) + '</span></div>' +
      '<b>' + esc(en ? m.titleEn : m.title) + '</b>' +
      '<span class="at-my-prog-txt">' + esc(progLine) + '</span>' +
      '<span class="at-my-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></span>' +
    '</div>' +
    '<div class="at-my-side">' + miniThumb + '<span class="me-go" aria-hidden="true">›</span></div>' +
  '</button>';
}

document.addEventListener('click', e => {
  const cl = e.target.closest?.('[data-at-banner-close]');
  if (!cl) return;
  e.preventDefault();
  e.stopPropagation();
  try { localStorage.setItem(AT_BANNER_DISMISS_KEY, cl.dataset.atBannerClose || 'voting'); } catch (err) {}
  document.getElementById('at-home-banner')?.remove();
});

let atDragIdx = -1;
document.addEventListener('dragstart', e => {
  const row = e.target.closest?.('[data-at-row]');
  if (!row) return;
  atDragIdx = Number(row.dataset.atRow);
  e.dataTransfer.effectAllowed = 'move';
});
document.addEventListener('dragover', e => {
  if (atDragIdx < 0) return;
  if (e.target.closest?.('[data-at-row]')) e.preventDefault();
});
document.addEventListener('drop', e => {
  if (atDragIdx < 0) return;
  const row = e.target.closest?.('[data-at-row]');
  if (!row) { atDragIdx = -1; return; }
  e.preventDefault();
  const to = Number(row.dataset.atRow);
  const d = atLoadDraft();
  if (to >= 0 && to < d.picks.length && to !== atDragIdx) {
    const [moved] = d.picks.splice(atDragIdx, 1);
    d.picks.splice(to, 0, moved);
    atSaveDraft();
    atRender();
  }
  atDragIdx = -1;
});

document.addEventListener('input', e => {
  if (e.target.id === 'at-search') {
    atState.q = e.target.value;
    atRender();
    return;
  }
  if (e.target.id === 'at-bonus-q') {
    atState.bonusQ = e.target.value;
    const results = main.querySelector('.at-bonus-results');
    results.innerHTML = atBonusResultsHTML(atLoadDraft(), atPools());
    results.scrollTop = 0;
    return;
  }
  const fld = e.target.dataset?.atField;
  if (fld) {
    const d = atLoadDraft();
    d[fld] = e.target.value;
    e.target.defaultValue = e.target.value;
    atSaveDraft();
    const cv = document.getElementById('at-canvas');
    if (cv) atPaintCanvas(cv);
    return;
  }
  const bl = e.target.dataset?.atBlurb;
  if (bl) {
    const d = atLoadDraft();
    d.blurbs[bl] = e.target.value.slice(0, 40);
    e.target.defaultValue = e.target.value;
    atSaveDraft();
    const cv = document.getElementById('at-canvas');
    if (cv) atPaintCanvas(cv);
  }
});

document.addEventListener('change', e => {
  const opt = e.target.dataset?.atOpt;
  if (opt) {
    const d = atLoadDraft();
    d[opt] = !!e.target.checked;
    e.target.defaultChecked = e.target.checked;
    atSaveDraft();
    const cv = document.getElementById('at-canvas');
    if (cv) atPaintCanvas(cv);
  }
});

document.addEventListener('submit', e => {
  if (e.target.id === 'at-custom-form') {
    e.preventDefault();
    const fd = new FormData(e.target);
    atAddCustomFilm(fd.get('cn'), fd.get('dir'), fd.get('y'));
  }
});

document.addEventListener('click', e => {
  const t = e.target;
  if (!t || !t.closest) return;

  const pick = t.closest('[data-at-pick]');
  if (pick) { atToggleFilm(pick.dataset.atPick); return; }

  const tab = t.closest('[data-at-tab]');
  if (tab) { atState.tab = tab.dataset.atTab; atRender(); return; }

  const sort = t.closest('[data-at-sort]');
  if (sort) { atState.sort = sort.dataset.atSort; atRender(); return; }

  if (t.closest('[data-at-clear-q]')) { atState.q = ''; atRender(); return; }
  if (t.closest('[data-at-expand]')) { atState.expanded = !atState.expanded; atRender(); return; }
  if (t.closest('[data-at-clear]')) {
    if (!confirm(tr('清空当前已选的所有影片？'))) return;
    const d = atLoadDraft();
    d.picks = []; d.bonus = []; d.blurbs = {};
    atSaveDraft(); atRender(); return;
  }
  if (t.closest('[data-at-jump]')) {
    document.getElementById('at-stage')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  const up = t.closest('[data-at-up]');
  if (up) {
    const i = Number(up.dataset.atUp), d = atLoadDraft();
    if (i > 0 && i < d.picks.length) { [d.picks[i - 1], d.picks[i]] = [d.picks[i], d.picks[i - 1]]; atSaveDraft(); atRender(); }
    return;
  }
  const dn = t.closest('[data-at-down]');
  if (dn) {
    const i = Number(dn.dataset.atDown), d = atLoadDraft();
    if (i >= 0 && i < d.picks.length - 1) { [d.picks[i], d.picks[i + 1]] = [d.picks[i + 1], d.picks[i]]; atSaveDraft(); atRender(); }
    return;
  }
  const rm = t.closest('[data-at-rm]');
  if (rm) {
    const i = Number(rm.dataset.atRm), d = atLoadDraft();
    if (i >= 0 && i < d.picks.length) { d.picks.splice(i, 1); atSaveDraft(); atRender(); }
    return;
  }

  if (t.closest('[data-at-duel]')) { atOpenDuelDialog(); return; }
  if (t.closest('[data-at-unordered]')) {
    const d = atLoadDraft();
    d.unordered = !d.unordered;
    atSaveDraft(); atRender(); return;
  }

  const dock = t.closest('[data-at-dock]');
  if (dock) { atState.dockTab = dock.dataset.atDock; atRender(); return; }

  const lay = t.closest('[data-at-layout]');
  if (lay) { const d = atLoadDraft(); d.layout = lay.dataset.atLayout; atSaveDraft(); atRender(); return; }

  const th = t.closest('[data-at-theme]');
  if (th) { const d = atLoadDraft(); d.theme = th.dataset.atTheme; atSaveDraft(); atRender(); return; }

  const sf = t.closest('[data-at-surface]');
  if (sf) { const d = atLoadDraft(); d.surface = sf.dataset.atSurface; atSaveDraft(); atRender(); return; }

  const bAdd = t.closest('[data-at-bonus-add]');
  if (bAdd) {
    const d = atLoadDraft(), id = bAdd.dataset.atBonusAdd;
    if (d.bonus.length < 3 && !d.bonus.some(x => x.id === id) && !d.picks.some(x => x.id === id)) {
      d.bonus.push({ id, custom: false });
      atSaveDraft(); atRender();
    }
    return;
  }
  const bDel = t.closest('[data-at-bonus-del]');
  if (bDel) {
    const d = atLoadDraft();
    d.bonus = d.bonus.filter(x => x.id !== bDel.dataset.atBonusDel);
    atSaveDraft(); atRender(); return;
  }

  const pvm = t.closest('[data-at-pv-mode]');
  if (pvm) { atState.previewMode = pvm.dataset.atPvMode || 'poster'; atRender(); return; }
  if (t.closest('[data-at-rev-gen]')) { atGenerateReview(false); return; }
  if (t.closest('[data-at-rev-regen]')) { atGenerateReview(true); return; }
  if (t.closest('[data-at-rev-tagline]')) { atApplyReviewTagline(); return; }

  if (t.closest('[data-at-submit]')) { atSubmitBallot(); return; }
  const exp = t.closest('[data-at-export]');
  if (exp) { atExportPosterPNG(exp.dataset.atExport || 'poster'); return; }
  if (t.closest('[data-at-copy-txt]')) { atCopyTextList(); return; }
  if (t.closest('[data-at-mark-watched]')) { atMarkPickedWatched(); return; }

  const vw = t.closest('[data-at-view]');
  if (vw) { atState.view = vw.dataset.atView; atState._userSwitchedView = true; atRender(); return; }

  const ln = t.closest('[data-at-lens]');
  if (ln) { atState.lens = ln.dataset.atLens; atRender(); return; }

  const wt = t.closest('[data-at-want]');
  if (wt && typeof setWant === 'function') {
    const id = wt.dataset.atWant;
    setWant(id, !isWant(id));
    atRender();
  }
});
