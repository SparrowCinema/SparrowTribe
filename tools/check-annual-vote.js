// tools/check-annual-vote.js — 验证 2026 年度十佳票选引擎（方案 A：2026 内地首次公映主榜 + 重映单列 + 影展仅个人海报）
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const AV = require(path.join(root, 'shared/annual-vote.js'));
const AP = require(path.join(root, 'shared/annual-poster.js'));

// 1. Convex weight scale & unordered flat mean
assert.deepStrictEqual(AV.WEIGHTS, [15, 12, 10, 8, 7, 6, 5, 4, 3, 2]);
assert.equal(AV.WEIGHTS.reduce((a, b) => a + b, 0), 72);
assert.deepStrictEqual(AV.slotPoints(3, false), [15, 12, 10]);
assert.deepStrictEqual(AV.slotPoints(10, true), Array(10).fill(7.2));
const flat5 = AV.slotPoints(5, true);
assert.equal(flat5.length, 5);
assert(Math.abs(flat5.reduce((a, b) => a + b, 0) - 52) < 0.001, 'unordered 5-film ballot preserves 52-pt budget');

// 2. Poll phases (2027-01-31 closes, 2027-02-02 reveals)
assert.equal(AV.phaseOf(Date.parse('2026-12-28T12:00:00+08:00')), 'voting');
assert.equal(AV.phaseOf(Date.parse('2027-01-31T23:59:59+08:00')), 'voting');
assert.equal(AV.phaseOf(Date.parse('2027-02-01T00:00:01+08:00')), 'counting');
assert.equal(AV.phaseOf(Date.parse('2027-02-02T00:00:00+08:00')), 'revealed');

// 3. Option A eligibility:
//    - mainIds: 2026 mainland first theatrical releases ONLY (any production year!)
//    - rereleaseIds: 2026 mainland theatrical re-releases (separate chart)
//    - festival films, 2025 releases, 2027 releases stay poster-only
const fullData = require('./full-data.js');
const pools = AV.cinemaPools(fullData.films, fullData.programmes, 2026);
assert(pools.mainIds.size >= 80, '2026 mainland first-run main pool should have >=80 films, got ' + pools.mainIds.size);
assert(pools.rereleaseIds.size >= 5, '2026 re-release pool should have >=5 films, got ' + pools.rereleaseIds.size);

// Classic films with 2026 mainland FIRST theatrical release MUST be in mainIds (not filtered by production year!)
assert(pools.mainIds.has('shawshank-redemption'), '1994 Shawshank (2026 mainland first release) must be in main');
assert(pools.mainIds.has('the-shining-1980'), '1980 The Shining (2026 mainland first release) must be in main');
assert(pools.mainIds.has('john-wick'), '2014 John Wick (2026 mainland first release) must be in main');
assert(pools.mainIds.has('jaws-1975'), '1975 Jaws (2026 50th anniv mainland first release) must be in main');
assert(pools.mainIds.has('three-kingdoms-luoyang'), '2026 first release later re-screened in Oct must be in main');

// Re-releases MUST be separated into rereleaseIds, never mainIds
for (const reId of ['legend-of-1900', 'dune-2021', 'dune-part-two', 'la-la-land-2016', 'avengers-endgame', 'robot-dreams']) {
  assert(pools.rereleaseIds.has(reId), reId + ' must be in rereleaseIds');
  assert(!pools.mainIds.has(reId), reId + ' must NOT be in mainIds');
}

// 2025 / 2027 / non-theatrical / festival-only films must be excluded from both official pools
assert(!pools.mainIds.has('witness-for-the-prosecution'), '2025 release must NOT be in 2026 main');
assert(!pools.mainIds.has('royal-tramp-1992'), '2025 release must NOT be in 2026 main');
assert(!pools.mainIds.has('gr26-002'), '2027 release must NOT be in 2026 main');
assert(!pools.mainIds.has('swordsman-2'), 'unscheduled classic must NOT be in 2026 main');
const festOnlyFilm = fullData.films.find(f => f.prog === 'golden-horse-2026' && !pools.mainIds.has(f.id) && !pools.rereleaseIds.has(f.id));
assert(festOnlyFilm, 'festival-only film exists and is excluded from official pools');

// 4. Official ballot extraction splits main, rereleases, and poster-only cleanly
const mainSample = [...pools.mainIds].slice(0, 4);
const reSample = [...pools.rereleaseIds][0];
const draft = {
  picks: [
    { id: mainSample[0], custom: false },
    { id: reSample, custom: false },
    { id: festOnlyFilm.id, custom: false },
    { id: 'custom-xyz', custom: true, cn: '站外私心电影' },
    { id: mainSample[1], custom: false },
    { id: mainSample[2], custom: false },
    { id: mainSample[0], custom: false } // duplicate ignored
  ],
  bonus: [{ id: mainSample[3], custom: false }, { id: mainSample[0], custom: false }],
  unordered: false,
  blurbs: { [mainSample[0]]: '年度大银幕震撼！', [reSample]: '重映依然动人', [festOnlyFilm.id]: 'drop fest', 'custom-xyz': 'drop custom' }
};
const official = AV.extractOfficialBallot(draft, pools.mainIds, pools.rereleaseIds);
assert.equal(official.canSubmit, true);
assert.deepStrictEqual(official.picks, [mainSample[0], mainSample[1], mainSample[2]]);
assert.deepStrictEqual(official.rereleases, [reSample]);
assert.deepStrictEqual(official.bonus, [mainSample[3]]);
assert.equal(official.festivalCount, 1);
assert.equal(official.customCount, 1);
assert.equal(official.posterOnlyCount, 2);
assert.deepStrictEqual(official.blurbs, { [mainSample[0]]: '年度大银幕震撼！', [reSample]: '重映依然动人' });

// 2 main + 2 rerelease + 1 festival does NOT meet main 3-film minimum
const tooShort = AV.extractOfficialBallot({
  picks: [{ id: mainSample[0] }, { id: mainSample[1] }, { id: reSample }, { id: festOnlyFilm.id }]
}, pools.mainIds, pools.rereleaseIds);
assert.equal(tooShort.canSubmit, false);
assert.equal(tooShort.eligibleCount, 2);
assert.equal(tooShort.rereleaseCount, 1);

// 5. Equal-weight tally (including separate byRerelease), tie-breakers, resonance, lone wolf & taste twins
const ballots = [
  { picks: ['a', 'b', 'c', 'd'], rereleases: ['re1'], bonus: ['z'], unordered: false, blurbs: { a: '神作', re1: '经典重映' } },
  { picks: ['b', 'a', 'e'], rereleases: ['re1', 're2'], bonus: ['z'], unordered: false },
  { picks: ['a', 'c', 'f'], unordered: true },
  { picks: ['x', 'y'], unordered: false } // <3 picks ignored
];
const res = AV.tally(ballots, { a: 20, b: 20, c: 12 });
assert.equal(res.totalBallots, 3);
assert.equal(res.byMain[0].id, 'a');
assert.equal(res.byMain[1].id, 'b');
assert.equal(res.byRerelease[0].id, 're1');
assert.equal(res.byRerelease[0].voters, 2);
assert.equal(res.byRerelease[1].id, 're2');
assert.equal(res.byBonus[0].id, 'z');
assert.equal(res.byBonus[0].bonus, 2);

const mineRes = AV.resonance(ballots[0], res.byMain);
assert(mineRes.pct > 0 && mineRes.pct <= 100);
assert.equal(mineRes.matched, 4);
const wolves = AV.loneWolfBadges(ballots[0], res.byMain);
assert(wolves.some(w => w.id === 'd' && w.kind === 'sole_voter'), 'd has sole_voter badge');
const twins = AV.findTasteTwins(ballots[0], [ballots[1], ballots[2]], 2);
assert.equal(twins.length, 2);
assert(twins[0].pct >= twins[1].pct);

// 6. Merge-sort pairwise duel sorter determinism & undo
const targetOrder = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10'];
const shuffled = ['f7', 'f2', 'f10', 'f1', 'f5', 'f9', 'f3', 'f8', 'f4', 'f6'];
const sorter = AV.createDuelSorter(shuffled);
let steps = 0;
let pair = sorter.next();
while (pair) {
  const [x, y] = pair;
  const winner = targetOrder.indexOf(x) < targetOrder.indexOf(y) ? x : y;
  if (steps === 3) {
    sorter.pick(winner === x ? y : x);
    pair = sorter.undo();
    assert.deepStrictEqual(pair, [x, y], 'undo restores exact pair');
  }
  pair = sorter.pick(winner);
  steps++;
  assert(steps <= 30, 'merge sort duel must terminate in <= 30 taps for 10 items');
}
assert.deepStrictEqual(sorter.state.result, targetOrder);

// 7. Canvas renderer smoke test across all layouts, 8 themes, and 6 surfaces (3:4 = 1200x1600)
assert.equal(AP.W, 1200);
assert.equal(AP.H, 1600);
assert.equal(Object.keys(AP.THEMES).length, 8, 'expected 8 poster themes');
assert(Array.isArray(AP.SURFACES) && AP.SURFACES.length === 6, 'expected 6 poster surface options');
const mockCtx = {
  save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
  closePath() {}, fill() {}, stroke() {}, clip() {}, fillRect() {}, drawImage() {},
  fillText() {}, measureText(s) { return { width: String(s || '').length * 18 }; },
  createLinearGradient() { return { addColorStop() {} }; }
};
for (const layout of AP.LAYOUTS.map(l => l.id)) {
  for (const theme of Object.keys(AP.THEMES)) {
    AP.draw(mockCtx, {
      layout, theme, surface: 'auto', title: '我的 2026 年度十佳', subtitle: '大银幕的一年',
      voted: true, showRank: true, showBonus: true, showSwatches: true,
      items: [{ id: 'a', title: '测试影片', dir: '导演', y: '2026', blurb: '真好看' }],
      bonus: [{ id: 'z', title: '特别提及片' }]
    });
  }
}
for (const sf of AP.SURFACES.map(s => s.id)) {
  AP.draw(mockCtx, {
    layout: 'tiers', theme: 'specimen', surface: sf, showSwatches: sf !== 'clean',
    title: '我的 2026 年度十佳', items: [{ id: 'a', title: '测试影片', dir: '导演', y: '2026' }]
  });
}

// 8. PSIFF 2027 included in 2026 poster browse pool (festival tab only, never leaks into official cinema pools)
const browseProgs = AV.posterBrowseProgrammes(fullData.programmes, 2026);
assert(browseProgs.some(p => p.id === 'psiff-2027'), 'psiff-2027 must be included in 2026 poster browse tabs');
const psiffOnlyFilm = fullData.films.find(f => f.prog === 'psiff-2027' && !pools.mainIds.has(f.id) && !pools.rereleaseIds.has(f.id));
assert(psiffOnlyFilm, 'psiff-2027 festival-only film remains excluded from official cinema pools');

// 9. 4-stage entryMeta lifecycle (voting -> counting -> revealed -> archived) & home banner auto-hide
const mVote = AV.entryMeta(Date.parse('2026-12-28T12:00:00+08:00'), { voted: false, dismissed: '' });
assert.equal(mVote.stage, 'voting');
assert.equal(mVote.showHomeBanner, true);
assert.equal(AV.entryMeta(Date.parse('2026-12-28T12:00:00+08:00'), { voted: true }).showHomeBanner, false, 'voted user auto-collapses home banner in voting stage');
assert.equal(AV.entryMeta(Date.parse('2026-12-28T12:00:00+08:00'), { dismissed: 'voting' }).showHomeBanner, false, 'dismissed user hides home banner');

const mCount = AV.entryMeta(Date.parse('2027-02-01T12:00:00+08:00'), { voted: true, dismissed: '' });
assert.equal(mCount.stage, 'counting');
assert.equal(mCount.showHomeBanner, true);
assert(mCount.badge.includes('正在计票'), 'counting badge mentions 正在计票');

const mRevEarly = AV.entryMeta(Date.parse('2027-02-02T12:00:00+08:00'), { voted: true, dismissed: '' });
assert.equal(mRevEarly.stage, 'revealed');
assert.equal(mRevEarly.showHomeBanner, true);
assert(mRevEarly.badge.includes('揭晓'), 'revealed badge mentions 揭晓');

const mRevLate = AV.entryMeta(Date.parse('2027-02-17T08:00:00+08:00'), { voted: false, dismissed: '' });
assert.equal(mRevLate.stage, 'revealed');
assert.equal(mRevLate.showHomeBanner, false, 'home banner auto-hides 2 weeks after reveal');

const mArch = AV.entryMeta(Date.parse('2027-03-02T10:00:00+08:00'), { voted: false, dismissed: '' });
assert.equal(mArch.stage, 'archived');
assert.equal(mArch.showHomeBanner, false);
assert(mArch.badge.includes('档案'), 'archived badge mentions 档案');

// 10. Regression guard: Web annual-top10.js never passes film object to HTML-returning pimgMine()
const webJs = fs.readFileSync(path.join(root, 'js/annual-top10.js'), 'utf8');
assert(!/pimgMine\s*\(\s*f\s*\)/.test(webJs), 'js/annual-top10.js must use atPosterUrl() instead of pimgMine(f)');

// 11. Verify miniprogram share subpackage copies are in sync with shared/
const mpVote = path.join(root, 'miniprogram/packages/share/utils/annual-vote.js');
const mpPoster = path.join(root, 'miniprogram/packages/share/utils/annual-poster.js');
assert(fs.existsSync(mpVote), 'miniprogram/packages/share/utils/annual-vote.js exists');
assert(fs.existsSync(mpPoster), 'miniprogram/packages/share/utils/annual-poster.js exists');
assert(fs.readFileSync(mpVote, 'utf8').endsWith(fs.readFileSync(path.join(root, 'shared/annual-vote.js'), 'utf8')));
assert(fs.readFileSync(mpPoster, 'utf8').endsWith(fs.readFileSync(path.join(root, 'shared/annual-poster.js'), 'utf8')));

// 11b. Verify full personal Top 10 draft cloud sync (psync.at) & backup/restore across Web & Mini-Program
const PS = require(path.join(root, 'shared/psync.js'));
const BK = require(path.join(root, 'shared/profile-backup.js'));
const draftA = {
  picks: [
    { id: 'dune-part-three', custom: false },
    { id: 'ps27-001', custom: false }, // festival film preserved in personal order
    { id: 'custom-123', custom: true, cn: '站外私心电影', dir: '某导演', y: '2026' }
  ],
  bonus: [{ id: 'the-odyssey', custom: false }],
  blurbs: { 'dune-part-three': '年度最佳大银幕体验' },
  unordered: false,
  layout: 'editorial',
  theme: 'bordeaux',
  surface: 'grain',
  showRank: true,
  showBonus: true,
  showHolder: false,
  showSwatches: true,
  title: '我的 2026 银幕十佳',
  subtitle: '在影院度过的一年'
};
const draftB = Object.assign({}, draftA, {
  picks: [{ id: 'custom-123', custom: true, cn: '站外私心电影', dir: '某导演', y: '2026' }, { id: 'dune-part-three', custom: false }],
  layout: 'grid',
  theme: 'cinestill',
  surface: 'ribbed',
  showSwatches: false
});
const profOld = PS.clean({ at: { '2026': { j: draftA, t: 1000 } } });
const profNew = PS.clean({ at: { '2026': { j: draftB, t: 2000 } } });
assert.equal(profOld.at['2026'].j.picks.length, 3);
assert.equal(profOld.at['2026'].j.picks[2].cn, '站外私心电影');
assert.equal(profOld.at['2026'].j.layout, 'editorial');
assert.equal(profOld.at['2026'].j.theme, 'bordeaux');
assert.equal(profOld.at['2026'].j.surface, 'grain');
assert.equal(profOld.at['2026'].j.showSwatches, true);
const mergedAT = PS.merge(profOld, profNew);
assert.equal(mergedAT.at['2026'].t, 2000);
assert.equal(mergedAT.at['2026'].j.layout, 'grid');
assert.equal(mergedAT.at['2026'].j.theme, 'cinestill');
assert.equal(mergedAT.at['2026'].j.surface, 'ribbed');
assert.equal(mergedAT.at['2026'].j.showSwatches, false);
assert.equal(mergedAT.at['2026'].j.picks[0].id, 'custom-123', 'newer cloud draft preserves exact personal order including custom film');
// Backup encode -> decode -> restore -> empty roundtrip
const encodedBK = BK.encode(profOld, 3000);
const decodedBK = BK.decode(encodedBK);
assert.deepStrictEqual(decodedBK.at, profOld.at);
const restoredBK = BK.restore(PS.clean({}), encodedBK, 4000);
assert.equal(restoredBK.at['2026'].t, 4000);
assert.equal(restoredBK.at['2026'].j.title, '我的 2026 银幕十佳');
const clearedBK = BK.empty(restoredBK, 5000);
assert.equal(clearedBK.at['2026'].del, 1);

// 11c. Verify 2026 Year-End Review payload, normalization, cache/quota, long & review poster canvas, and zero-"AI" wording
const filmMap = Object.fromEntries(fullData.films.map(f => [f.id, f]));
const tooFewPayload = AV.buildReviewPayload({ picks: draftA.picks.slice(0, 2) }, filmMap, { pools });
assert.equal(tooFewPayload, null, 'review payload requires at least 3 picks');
const rvPayload = AV.buildReviewPayload(draftA, filmMap, { pools, en: false });
assert(rvPayload && rvPayload.topFilms.length === 3, 'review payload builds 3 topFilms');
assert.equal(rvPayload.stats.customCount, 1);
const fp1 = AV.reviewFingerprint(rvPayload);
assert(fp1.startsWith('ar1-'), 'reviewFingerprint has ar1- prefix');
const rvPayload2 = AV.buildReviewPayload(draftB, filmMap, { pools, en: false });
assert.notEqual(fp1, AV.reviewFingerprint(rvPayload2), 'fingerprint changes when order changes');

const normNative = AV.normalizeReview({
  persona: '银幕时间拾荒者',
  tags: ['#长镜头', '荒诞诗意', '大银幕美学'],
  summary: '第一段总评。\n\n第二段总评。',
  top1Note: '《沙丘3》把史诗压进每一次呼吸。',
  tagline: '这一年，在黑暗里重新认出了时间'
}, false);
assert.equal(normNative.persona, '银幕时间拾荒者');
assert.deepStrictEqual(normNative.tags, ['长镜头', '荒诞诗意', '大银幕美学']);
assert(normNative.top1Note.includes('沙丘3'));
assert.equal(normNative.tagline, '这一年，在黑暗里重新认出了时间');

const normFallback = AV.normalizeReview({
  headline: '夜场漫游者',
  tags: ['慢镜头', '冷幽默'],
  commentary: '来自画像接口的兼容总评。',
  nextHint: '把银幕光留给慢热的故事'
}, false);
assert.equal(normFallback.persona, '夜场漫游者');
assert.equal(normFallback.summary, '来自画像接口的兼容总评。');
assert.equal(normFallback.tagline, '把银幕光留给慢热的故事');

const memStore = {};
const mGet = k => (Object.prototype.hasOwnProperty.call(memStore, k) ? memStore[k] : null);
const mSet = (k, v) => { memStore[k] = String(v); };
assert.equal(AV.readReviewCache(mGet, 'rv', fp1), null);
AV.writeReviewCache(mGet, mSet, 'rv', fp1, normNative);
assert.equal(AV.readReviewCache(mGet, 'rv', fp1).review.persona, '银幕时间拾荒者');

const t0 = 1800000000000;
assert.equal(AV.checkReviewQuota(mGet, 'q', t0).ok, true);
for (let k = 0; k < 3; k++) AV.recordReviewQuota(mGet, mSet, 'q', t0 + k * 1000);
const qBlocked = AV.checkReviewQuota(mGet, 'q', t0 + 5000);
assert.equal(qBlocked.ok, false);
assert.equal(qBlocked.scope, 'hour');
assert(!/\bAI\b|人工智能/i.test(AV.formatReviewQuotaMsg(qBlocked, false)), 'quota message must not contain AI wording');
assert(!/\bAI\b|人工智能/i.test(AV.formatReviewQuotaMsg(qBlocked, true)), 'EN quota message must not contain AI wording');

for (const theme of Object.keys(AP.THEMES)) {
  const rvOpts = {
    layout: 'tiers', theme, title: '我的 2026 年度十佳', subtitle: normNative.tagline,
    holder: '麻雀影迷', voted: true, showRank: true, showBonus: true,
    items: [{ id: 'a', title: '测试影片', dir: '导演', y: '2026', blurb: '真好看' }],
    bonus: [{ id: 'z', title: '特别提及片' }],
    review: normNative
  };
  AP.drawReviewCard(mockCtx, rvOpts);
  const lh = AP.longPosterHeight(mockCtx, rvOpts);
  assert(lh > AP.H, 'longPosterHeight must exceed standard 3:4 height when review is present');
  AP.drawLongPoster(mockCtx, rvOpts);
}

// Zero-"AI" wording guard across all annual Top 10 user-facing files
for (const rel of [
  'shared/annual-vote.js',
  'shared/annual-poster.js',
  'js/annual-top10.js',
  'miniprogram/packages/share/top10-2026/top10-2026.wxml',
  'miniprogram/packages/share/top10-2026/top10-2026.js'
]) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8');
  assert(!/人工智能/.test(src), rel + ' must not contain 人工智能');
  assert(!/['"`][^'"`\n]*\bAI\b[^'"`\n]*['"`]/.test(src), rel + ' must not contain AI in user-facing strings');
}

console.log('PASS: annual Top 10 Option A — ' + pools.mainIds.size + ' first-run main + ' + pools.rereleaseIds.size + ' re-releases, ' + browseProgs.length + ' festival tabs (incl. psiff-2027), 4-stage entries, full draft psync & backup, year-end review + long/review canvas, duel sorter (' + steps + ' taps), poster canvas & MP sync.');

// 12. Force full replacement to exercise the scroll fallback in the actual render
// and click handlers with scrollers that, like fresh DOM nodes, always start at 0.
{
  const vm = require('node:vm');
  const events = {};
  const doc = { addEventListener(k, fn) { events[k] = fn; }, getElementById() { return null; } };
  const rail = () => ({ isConnected: true, scrollLeft: 0, scrollTop: 0, dataset: {},
    addEventListener(k, fn) { this[k] = fn; } });
  const main = {
    set innerHTML(html) {
      if (this.grid) {
        this.grid.isConnected = this.tabs.isConnected = false;
        ctx.window.scrollY = 0;
      }
      this.tabs = rail(); this.grid = rail();
      this.poster = { dataset:{ atPick:'film' }, focus(options) { this.opts = options; } };
    },
    querySelectorAll(s) { return s === 'button, input' ? [this.poster] : this.grid ? [this.tabs, this.grid] : []; },
    querySelector(s) {
      if (s === '.at-view' && this.grid) return { contains:()=>true, dataset:{} };
      return s === '.at-tabs' ? this.tabs : s === '.at-grid' ? this.grid : null;
    }
  };
  const ctx = vm.createContext({ document:doc, main, subBackHTML:()=>'', LANG:'zh',
    location:{ hash:'#top10-2026' }, window:{ scrollY:640, scrollTo(opts) { this.scrollY = opts.top; } } });
  const run = src => vm.runInContext(src, ctx);
  run(webJs);
  run('atPhase=()=>"voting"; atHeroHTML=atStudioHTML=()=>""; atRender()');
  const click = (attr, field, id) => events.click({ target: {
    closest: sel => sel === '[data-at-' + attr + ']' ? {dataset:{[field]:id}} : null
  } });
  main.tabs.scrollLeft = 711;
  main.grid.scrollLeft = 502;
  doc.activeElement = main.poster;
  click('pick', 'atPick', 'film');
  assert(main.poster.opts.preventScroll);
  assert.equal(ctx.window.scrollY,640);
  assert.equal(main.grid.scrollLeft,502);
  click('pick','atPick','film');
  assert.equal(main.grid.scrollLeft,502);
  doc.activeElement = null;
  click('sort','atSort','early');
  assert.equal(main.grid.scrollLeft,502);
  click('tab','atTab','pingyao-2026');
  assert.equal(main.tabs.scrollLeft,711);
  assert.equal(main.grid.scrollLeft,0);
  main.grid.scrollLeft = 245;
  click('expand','atExpand','');
  main.grid.scrollTop = 604;
  click('pick','atPick','film');
  assert.equal(main.grid.scrollTop,604);
  click('expand','atExpand','');
  assert.equal(main.grid.scrollLeft,245);
  click('tab','atTab','main-2026');
  assert.equal(main.grid.scrollLeft,502);
  run('atState.q="test";atRender()');
  assert.equal(main.grid.scrollLeft,0);
  main.grid.scrollLeft = 83;
  run('atRender()');
  assert.equal(main.grid.scrollLeft,83);
  run('atState.q="";atRender()');
  assert.equal(main.grid.scrollLeft,502);

  let page;
  const mp = fs.readFileSync(path.join(root, 'miniprogram/packages/share/top10-2026/top10-2026.js'), 'utf8');
  vm.runInNewContext(mp, { require:()=>({tr:x=>x,isEn:()=>false}), getApp:()=>({}), Page:def=>{page=def;} });
  const tabs = [{id:'a',label:'A'},{id:'b',label:'B'}];
  const patch = (tab,rk) => page.pickerPatch(tab,tabs,[{id:'film',rk}],'');
  Object.assign(page.data,patch('a',0));
  page.rememberTabs({detail:{scrollLeft:344}});
  page.rememberShelf({currentTarget:{dataset:{key:page.data.shelf[0].key}},detail:{scrollLeft:416}});
  const picked = patch('a',1);
  assert.equal(picked['gridFilms[0].rk'],1);
  assert(!picked.gridFilms && !picked.tabs);
  assert.equal(picked.tabsLeft,344);
  Object.assign(page.data,patch('b',0));
  assert.equal(page.data.shelf[0].left,0);
  assert.equal(patch('a',0).shelf[0].left,416);
  page._draft = { picks:[], bonus:[] };
  page.setData = (patch, cb) => { Object.assign(page.data, patch); if (cb) cb(); };
  page.render = () => {};
  page.toggleBonusOpen();
  page.onBonusSearch({ detail:{ value:'沙丘' } });
  const tap = id => ({ currentTarget:{ dataset:{ id } } });
  for (const id of ['a','b','c']) page.addBonus(tap(id));
  page.removeBonus(tap('b'));
  assert.equal(page._draft.bonus.length,2);
  assert(page.data.bonusOpen && page.data.bonusQ === '沙丘');
  page._draft.picks = Array.from({length:10}, (_,i)=>({id:'film'+i}));
  page.toggleCustomOpen();
  page.onCustomCn({ detail:{value:'片名'} });
  page.addCustom();
  page.closeSwap();
  assert(page.data.customOpen && page.data.customCn === '片名');
  page.addCustom();
  page.confirmSwap({currentTarget:{dataset:{idx:2}}});
  assert.equal(page._draft.picks[2].cn,'片名');
  assert.equal(page.data.customCn,'');
  console.log('PASS: annual picker tab, shelf, expanded grid, search and mini-program positions.');
}

// Optional browser coverage on runners with Chrome. No account or network required.
if (fs.existsSync('/usr/bin/google-chrome')) require('./check-annual-ui.js');
else console.log('SKIP: annual browser test requires Google Chrome on Linux.');
