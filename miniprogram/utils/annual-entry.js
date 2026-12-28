// 轻量年度十佳入口状态与成品缩略图辅助（主包用，不引入完整投票与画布引擎以控制主包体积）
const DRAFT_KEY = 'sk-annual-top10-2026-v1';
const RECEIPT_KEY = 'sk-annual-receipt-2026-v1';
const DISMISS_KEY = 'sk-at26-banner-v1';
const CLOSES_MS = Date.parse('2027-01-31T23:59:59+08:00');
const REVEALS_MS = Date.parse('2027-02-02T00:00:00+08:00');
const HOME_UNTIL_MS = Date.parse('2027-02-16T23:59:59+08:00');
const ARCHIVE_MS = Date.parse('2027-03-01T00:00:00+08:00');

function readDraft() {
  try { const r = wx.getStorageSync(DRAFT_KEY); return r && typeof r === 'object' ? r : null; } catch (e) { return null; }
}
function readReceipt() {
  try { return wx.getStorageSync(RECEIPT_KEY) || null; } catch (e) { return null; }
}
function readDismiss() {
  try { return String(wx.getStorageSync(DISMISS_KEY) || ''); } catch (e) { return ''; }
}
function dismiss(stage) {
  try { wx.setStorageSync(DISMISS_KEY, stage || 'voting'); } catch (e) {}
}

function stageOf(nowMs) {
  const t = typeof nowMs === 'number' ? nowMs : Date.now();
  if (t >= ARCHIVE_MS) return 'archived';
  if (t >= REVEALS_MS) return 'revealed';
  if (t > CLOSES_MS) return 'counting';
  return 'voting';
}

function meta(en, nowMs) {
  const t = typeof nowMs === 'number' ? nowMs : Date.now();
  const stage = stageOf(t);
  const draft = readDraft();
  const receipt = readReceipt();
  const picksN = draft && Array.isArray(draft.picks) ? draft.picks.length : 0;
  const voted = !!(receipt && receipt.updatedAt);
  const dis = readDismiss();
  const dismissedThis = dis === stage || dis === 'all';

  let badge, sub, cta, banner = '', showBanner = false;
  if (stage === 'archived') {
    badge = en ? 'ANNUAL ARCHIVE · 2026' : '历年榜单档案 · 2026';
    sub = en ? 'Revisit the 2026 Best 10 archive or craft your poster.' : '重温 2026 年度十佳榜单，或继续生成你的年度银幕记忆。';
    cta = en ? 'Open Archive →' : '查看 2026 档案 →';
  } else if (stage === 'revealed') {
    badge = en ? '2026 RESULTS REVEALED' : '2026 年度十佳揭晓';
    sub = en ? 'The 2026 Audience Top 10 & Re-release Chart are now live.' : '观众票选年度十佳与重映榜已揭晓，查看你的品味共振报告。';
    cta = en ? 'View Results →' : '查看年度十佳 →';
    banner = en ? '2026 Best 10 Revealed · Explore the audience chart' : '2026 年度十佳揭晓 · 查看护照观众总榜与个人共振报告';
    showBanner = t <= HOME_UNTIL_MS && !dismissedThis;
  } else if (stage === 'counting') {
    badge = en ? 'COUNTING · POSTER OPEN' : '正在计票 · 仍可制作个人海报';
    sub = en ? 'Ballots are tallied for Feb 2. You can still build your poster.' : '已封票计票中，2 月 2 日揭晓，现在仍可制作你的个人海报。';
    cta = en ? 'Make My Best 10 →' : '制作我的十佳 →';
    banner = en ? '2026 Best 10 counting · Reveals Feb 2 · Poster still open' : '2026 年度十佳正在计票 · 2 月 2 日揭晓，仍可制作个人海报';
    showBanner = !dismissedThis;
  } else {
    badge = en ? 'ANNUAL POLL OPEN' : '参与年度十佳票选';
    sub = en ? 'Pick your ten films and keep a magazine poster of your year.' : '选出你的十部电影，留住这一年的银幕记忆。';
    cta = en ? 'Make My Best 10 →' : '制作我的十佳 →';
    banner = en ? '2026 Best 10 Poll · Build your poster & vote in 1 min' : '2026 年度十佳票选 · 1 分钟生成个人海报并投票';
    showBanner = !voted && !dismissedThis;
  }

  let progLine = '';
  let progPct = Math.min(100, picksN * 10);
  if (stage === 'revealed' || stage === 'archived') {
    progLine = voted
      ? (en ? 'Ballot submitted · View 2026 chart & your resonance report' : '已参与 2026 票选 · 查看年度总榜与你的共振报告')
      : (en ? '2026 chart is live · Build your personal Best 10 poster' : '2026 年度总榜已揭晓 · 仍可制作你的个人十佳海报');
    if (voted) progPct = 100;
  } else if (voted) {
    const mainN = Array.isArray(receipt.picks) ? receipt.picks.length : 0;
    progLine = en
      ? ('Ballot submitted (' + mainN + ' main) · ' + picksN + '/10 on poster')
      : ('✓ 已提交 2026 选票（主榜 ' + mainN + ' 部）· 个人海报 ' + picksN + '/10');
    progPct = Math.max(progPct, Math.min(100, mainN * 10));
  } else if (picksN >= 10) {
    progLine = en ? '10/10 picked · Ready to export poster & submit ballot' : '已选满 10/10 · 可导出高清海报并提交总榜选票';
  } else if (picksN > 0) {
    progLine = en ? ('In progress: ' + picksN + '/10 picked · Continue') : ('制作进度 ' + picksN + '/10 部 · 继续挑选与排位');
  } else {
    progLine = en ? 'Not started · Pick films & export your 3:4 Best 10 poster' : '尚未开始 · 挑选你的 2026 年度十佳，生成 3:4 杂志海报';
  }

  return {
    stage,
    badge,
    title: en ? 'Best Films of 2026' : '2026 年度十佳',
    enKicker: stage === 'archived' ? 'BEST FILMS OF 2026 · ARCHIVE' : 'BEST FILMS OF 2026',
    sub,
    cta,
    banner,
    showBanner,
    picksN,
    voted,
    progLine,
    progPct
  };
}

// Pick 3 real 2026 poster thumbnails (preferring user's own picks, else curated 2026 cinema films)
function samplePosters(data, idx, thumbFn) {
  const out = [];
  const seen = new Set();
  const add = f => {
    if (!f || !f.id || seen.has(f.id)) return;
    const u = thumbFn(f);
    if (!u) return;
    seen.add(f.id);
    out.push(u);
  };
  const draft = readDraft();
  if (draft && Array.isArray(draft.picks)) {
    draft.picks.forEach(it => { if (it && !it.custom && idx.F[it.id]) add(idx.F[it.id]); });
  }
  const preferred = ['dune-part-three', 'the-odyssey', 'marty-supreme', 'sentimental-value-2025', 'project-hail-mary', 'shawshank-redemption', 'the-shining-1980'];
  preferred.forEach(id => { if (out.length < 6 && idx.F[id]) add(idx.F[id]); });
  if (out.length < 6) {
    (data.films || []).forEach(f => { if (out.length < 6 && f && !f.ev && f.prog === 'cinema-2026') add(f); });
  }
  return out.slice(0, 6);
}

function draftSnap() {
  const raw = readDraft();
  if (!raw) return {};
  const hasData = (Array.isArray(raw.picks) && raw.picks.length) || (Array.isArray(raw.bonus) && raw.bonus.length) || raw.title || raw.subtitle || (raw.layout && raw.layout !== 'tiers') || (raw.theme && raw.theme !== 'paper') || raw.unordered;
  const t = Number.isFinite(+raw.t) && +raw.t > 0 ? +raw.t : (hasData ? 1 : 0);
  if (!t) return {};
  const j = Object.assign({}, raw);
  delete j.t;
  return { '2026': { j, t } };
}

function draftApply(merged) {
  const r = merged && merged['2026'];
  if (!r) return;
  const next = r.del
    ? { picks: [], bonus: [], blurbs: {}, unordered: false, layout: 'tiers', theme: 'paper', showRank: true, showBonus: true, showHolder: true, title: '', subtitle: '', t: r.t }
    : Object.assign({}, r.j, { t: r.t });
  try { wx.setStorageSync(DRAFT_KEY, next); } catch (e) {}
}

module.exports = { meta, dismiss, samplePosters, stageOf, draftSnap, draftApply };
