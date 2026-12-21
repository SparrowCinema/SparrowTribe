// 时区（shared/tz.js）、影院坐标与转场/映后提醒/冲突一键换场/想看一键排片（shared/planner.js）与订阅提醒多时区测试
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const TZ = require('../shared/tz.js');
const P = require('../shared/planner.js');
const R = require('../cloudfunctions/remind/rules.js');

const root = path.join(__dirname, '..');
const cat = JSON.parse(fs.readFileSync(path.join(root, 'data/catalog.json'), 'utf8'));

// 1. catalog.json 坐标与时区完整性
const geoVenues = cat.venues.filter(v => Array.isArray(v.geo));
assert.ok(geoVenues.length >= 36, 'expected >= 36 venues with geo, got ' + geoVenues.length);
geoVenues.forEach(v => {
  const g = P.geoOf(v);
  const url = P.mapURL(v);
  if (P.isOverseasGeo(v)) {
    assert.ok(g && g.lat >= -90 && g.lat <= 90 && g.lng >= -180 && g.lng <= 180, 'valid WGS-84 coord for ' + v.id);
    if (v.city === '台北') assert.strictEqual(v.tz, 'Asia/Taipei', 'Taipei venue tz: ' + v.id);
    if (v.city === '棕榈泉') assert.strictEqual(v.tz, 'America/Los_Angeles', 'Palm Springs venue tz: ' + v.id);
    assert.ok(url.startsWith('https://www.google.com/maps/'), 'Overseas/Taiwan venue should use Google Maps: ' + url);
  } else {
    assert.ok(g && g.lat > 18 && g.lat < 54 && g.lng > 73 && g.lng < 135, 'valid Mainland coord for ' + v.id);
    assert.ok(url.startsWith('https://uri.amap.com/marker?'), 'Mainland venue should use Amap: ' + url);
  }
});
const gh = cat.programmes.find(p => p.id === 'golden-horse-2026');
assert.strictEqual(gh && gh.tz, 'Asia/Taipei', 'golden-horse-2026 should declare Asia/Taipei');
const psiff = cat.programmes.find(p => p.id === 'psiff-2027');
assert.strictEqual(psiff && psiff.tz, 'America/Los_Angeles', 'psiff-2027 should declare America/Los_Angeles');
const sd27 = cat.programmes.find(p => p.id === 'sundance-2027');
assert.strictEqual(sd27 && sd27.tz, 'America/Denver', 'sundance-2027 should declare America/Denver');
const iffr27 = cat.programmes.find(p => p.id === 'iffr-2027');
assert.strictEqual(iffr27 && iffr27.tz, 'Europe/Amsterdam', 'iffr-2027 should declare Europe/Amsterdam');

// 2. shared/tz.js — 多时区（含夏令时 DST）与优先级
const vn = {
  hz: { id: 'hz', city: '杭州' },
  tp: { id: 'tp', city: '台北', tz: 'Asia/Taipei' },
  tyo: { id: 'tyo', city: '东京' },
  cannes: { id: 'cannes', city: '戛纳', tz: 'Europe/Paris' },
  tor: { id: 'tor', city: '多伦多', tz: 'America/Toronto' }
};
const pg = {
  p1: { id: 'p1', city: '杭州' },
  p2: { id: 'p2', city: '东京', tz: 'Asia/Tokyo' },
  p3: { id: 'p3', city: '戛纳' }
};
assert.strictEqual(TZ.tzOf({ v: 'hz', p: 'p1' }, vn, pg), 'Asia/Shanghai');
assert.strictEqual(TZ.tzOf({ v: 'tp', p: 'p1' }, vn, pg), 'Asia/Taipei');
assert.strictEqual(TZ.tzOf({ v: 'tyo', p: 'p1' }, vn, pg), 'Asia/Tokyo');
assert.strictEqual(TZ.tzOf({ v: 'hz', p: 'p2' }, vn, pg), 'Asia/Tokyo');
assert.strictEqual(TZ.tzOf({ v: 'hz', p: 'p1', tz: 'Europe/London' }, vn, pg), 'Europe/London');

// 精确 UTC 转换：上海 (+8)、东京 (+9)、巴黎夏令时 (+2) 与冬令时 (+1)、多伦多夏令时 (-4) 与冬令时 (-5)
assert.strictEqual(TZ.showMs({ d: '11/20', t: '19:30', year: 2026, v: 'hz', p: 'p1' }, vn, pg), Date.UTC(2026, 10, 20, 11, 30));
assert.strictEqual(TZ.showMs({ d: '11/20', t: '19:30', year: 2026, v: 'tyo', p: 'p2' }, vn, pg), Date.UTC(2026, 10, 20, 10, 30));
assert.strictEqual(TZ.showMs({ d: '5/18', t: '20:00', year: 2026, v: 'cannes', p: 'p3' }, vn, pg), Date.UTC(2026, 4, 18, 18, 0)); // CEST +2
assert.strictEqual(TZ.showMs({ d: '1/18', t: '20:00', year: 2027, v: 'cannes', p: 'p3' }, vn, pg), Date.UTC(2027, 0, 18, 19, 0)); // CET +1
assert.strictEqual(TZ.showMs({ d: '9/10', t: '19:00', year: 2026, v: 'tor', p: 'p1' }, vn, pg), Date.UTC(2026, 8, 10, 23, 0)); // EDT -4
assert.strictEqual(TZ.showMs({ d: '12/10', t: '19:00', year: 2026, v: 'tor', p: 'p1' }, vn, pg), Date.UTC(2026, 11, 11, 0, 0)); // EST -5

// nowParts / showIso / weekday 不受本机时区影响
const npParis = TZ.nowParts(Date.UTC(2026, 4, 18, 22, 30), 'Europe/Paris');
assert.strictEqual(npParis.iso, '2026-05-19');
assert.strictEqual(npParis.dayKey, '5/19');
assert.strictEqual(npParis.min, 30);
assert.strictEqual(TZ.showIso({ d: '11/5', year: 2026 }), '2026-11-05');
assert.strictEqual(TZ.weekday('11/20', 2026), 5); // 2026-11-20 is Friday

// ICS 时区输出
const vtz = TZ.icsTimezones(['Asia/Shanghai', 'Asia/Taipei', 'Europe/Paris', 'Asia/Shanghai']);
assert.ok(vtz.includes('TZID:Asia/Shanghai') && vtz.includes('TZID:Asia/Taipei') && vtz.includes('TZID:Europe/Paris'));
assert.strictEqual(vtz.filter(l => l === 'BEGIN:VTIMEZONE').length, 3);
const icsEv = TZ.icsEventDates({ d: '5/18', t: '22:30', year: 2026, v: 'cannes', p: 'p3' }, 120, vn, pg);
assert.strictEqual(icsEv.dtstart, 'DTSTART;TZID=Europe/Paris:20260518T223000');
assert.strictEqual(icsEv.dtend, 'DTEND;TZID=Europe/Paris:20260519T003000');

// 3. cloudfunctions/remind/rules.js 多时区提醒验证
const rIdx = R.index({
  films: [{ id: 'f1', cn: '东京物语' }, { id: 'f2', cn: '戛纳首映' }],
  venues: [
    { id: 'v-tyo', name: '东京日比谷影院', city: '东京', tz: 'Asia/Tokyo', halls: [{ id: 'h1', name: '1厅' }] },
    { id: 'v-can', name: '卢米埃尔大厅', city: '戛纳', tz: 'Europe/Paris', halls: [{ id: 'h1', name: '主厅' }] }
  ],
  programmes: [{ id: 'p-tyo', tz: 'Asia/Tokyo' }, { id: 'p-can', tz: 'Europe/Paris' }],
  shows: [
    { d: '11/20', t: '19:00', id: 'f1', v: 'v-tyo', h: 'h1', p: 'p-tyo' },
    { d: '5/18', t: '20:00', year: 2026, id: 'f2', v: 'v-can', h: 'h1', p: 'p-can' }
  ]
});
const stTyo = R.startOf(rIdx.shows[0], rIdx);
assert.strictEqual(stTyo, Date.UTC(2026, 10, 20, 10, 0)); // 19:00 JST = 10:00 UTC
const decTyo = R.decide({ kind: 'show', key: R.keyOf(rIdx.shows[0]), film: 'f1', start: stTyo, show: rIdx.shows[0] }, rIdx, stTyo - 30 * 60e3, true);
assert.strictEqual(decTyo.act, 'send');
assert.strictEqual(decTyo.data.time2.value, '2026年11月20日 19:00');
const stCan = R.startOf(rIdx.shows[1], rIdx);
assert.strictEqual(stCan, Date.UTC(2026, 4, 18, 18, 0)); // 20:00 CEST = 18:00 UTC
const decCan = R.decide({ kind: 'show', key: R.keyOf(rIdx.shows[1]), film: 'f2', start: stCan, show: rIdx.shows[1] }, rIdx, stCan - 40 * 60e3, true);
assert.strictEqual(decCan.act, 'send');
assert.strictEqual(decCan.data.time2.value, '2026年5月18日 20:00');

// 4. shared/planner.js — 转场、映后 30 分钟、冲突一键换场、想看一键排片
const VN = {
  v1: { id: 'v1', name: '杭州百美汇影城', short: '百美汇', city: '杭州', geo: [30.260416, 120.161926], halls: [{ id: 'h1', name: '1厅' }, { id: 'h2', name: '2厅' }] },
  v2: { id: 'v2', name: '杭州万象影城', short: '万象城', city: '杭州', geo: [30.251753, 120.215513], halls: [{ id: 'h1', name: 'IMAX厅' }] },
  v3: { id: 'v3', name: '台北信义威秀', short: '信义威秀', city: '台北', tz: 'Asia/Taipei', geo: [25.0355, 121.5671], halls: [{ id: 'h1', name: '1厅' }] }
};
const F = {
  a: { id: 'a', cn: '电影A', min: 100, screeningNotes: { '11/20-14:00-v1-h1': '映后活动 · 导演交流' } },
  b: { id: 'b', cn: '电影B', min: 110 },
  c: { id: 'c', cn: '电影C', min: 90 },
  d: { id: 'd', cn: '电影D', min: 100 },
  e: { id: 'e', cn: '电影E', min: 100 }
};
const ctx = {
  F, VN, PG: {},
  keyOf: s => `${s.d}-${s.t}-${s.v}-${s.h}`,
  durationOf: s => F[s.id].min,
  showMs: s => TZ.showMs(s, VN, {}),
  isPast: () => false,
  preferredCity: '杭州'
};

// 4a. 同影院 + 映后 40 分钟提醒：A 14:00-15:40（含映后至 16:20），B 16:00 开场 → 间隔 20 分钟本够换厅，但留步映后会重叠！
const sA = { d: '11/20', t: '14:00', id: 'a', v: 'v1', h: 'h1' };
const sB = { d: '11/20', t: '16:00', id: 'b', v: 'v1', h: 'h2' };
// A roadshow on one date must not extend other screenings of the same film.
{
  const sh = {d:'12/25',t:'19:30',v:'sh-grand-cinema',h:'luxe',id:'film'};
  const key = '12/25-19:30-sh-grand-cinema-luxe';
  const film = {min:127,qaShowKey:key,qaStart:'21:37',qaEnd:'22:20',qaGuest:'Guests',screeningNotes:{[key]:'映后活动 · 上海路演'}};
  const context = {F:{film}};
  assert.strictEqual(P.postMinOf(sh, context), 43);
  assert.strictEqual(P.postMinOf({...sh,d:'11/6',t:'14:00'}, context), 0);
}
const trSameQa = P.transfer(sA, sB, ctx);
assert.strictEqual(trSameQa.kind, 'same');
assert.strictEqual(trSameQa.gap, 20);
assert.strictEqual(trSameQa.postMin, 40);
assert.strictEqual(trSameQa.postOverlap, true);
const fgQa = P.formatGap(trSameQa, { en: false, toVenue: '百美汇' });
assert.strictEqual(fgQa.cls, 'tight');
assert.ok(fgQa.txt.includes('映后'), 'should warn about post-screening Q&A: ' + fgQa.txt);

// 4b. 跨影院距离估算 + 映后留步偏紧
const sCrossOk = { d: '11/20', t: '16:25', id: 'b', v: 'v2', h: 'h1' }; // 间隔 45 分钟，无映后够用，有映后只剩 15 分钟不够转场
const trCrossQa = P.transfer(sA, sCrossOk, ctx);
assert.strictEqual(trCrossQa.kind, 'cross');
assert.ok(trCrossQa.km > 4 && trCrossQa.taxi > 10 && trCrossQa.metro > 15);
assert.strictEqual(trCrossQa.tight, false);
assert.strictEqual(trCrossQa.postTight, true);
assert.strictEqual(P.formatGap(trCrossQa, { en: false, toVenue: '万象城' }).cls, 'tight');

// 4b2. 按城市选择交通方式：有地铁写地铁，没地铁写打车/骑行，很近写步行
assert.strictEqual(trCrossQa.mode, 'metro');
assert.ok(P.formatGap(trCrossQa, { en: false }).txt.includes('地铁约'));
{
  const hk = (id, city, geo, extra) => Object.assign({ id, city, geo }, extra || {});
  const far = P.venueLegs(hk('h1', '海口', [20.044, 110.199]), hk('h2', '海口', [20.020, 110.330]));
  assert.strictEqual(far.mode, 'road');
  assert.ok(!far.text.includes('地铁') && far.text.includes('打车约'), far.text);
  const nearBike = P.venueLegs(hk('j1', '嘉兴', [30.746, 120.756]), hk('j2', '嘉兴', [30.760, 120.780]));
  assert.ok(nearBike.bike > 0 && nearBike.text.includes('骑行约') && !nearBike.text.includes('地铁'), nearBike.text);
  const walk = P.venueLegs(hk('p1', '平遥', [37.200, 112.180]), hk('p2', '平遥', [37.203, 112.184]));
  assert.strictEqual(walk.mode, 'walk');
  assert.ok(walk.text.startsWith('步行约'), walk.text);
  const metro = P.venueLegs(hk('x1', '厦门', [24.48, 118.09]), hk('x2', '厦门', [24.52, 118.15]), { en: true });
  assert.ok(metro.text.includes('metro'), metro.text);
  const off = P.venueLegs(hk('x1', '厦门', [24.48, 118.09]), hk('x3', '厦门', [24.52, 118.15], { metro: false }));
  assert.ok(!off.text.includes('地铁'), off.text);
  const viaTransit = P.venueLegs(hk('s1', '三亚', [18.25, 109.50], { transit: { metro: '1号线' } }), hk('s2', '三亚', [18.30, 109.56], { transit: { metro: '1号线' } }));
  assert.strictEqual(viaTransit.mode, 'metro');
  assert.ok(!P.hasMetro({ city: '三亚' }) && !P.hasMetro({ city: '陵水' }) && P.hasMetro({ city: '台北' }));
}

// 4c. 跨城市同一天
const sCity = { d: '11/20', t: '17:00', id: 'b', v: 'v3', h: 'h1' };
const trCity = P.transfer(sA, sCity, ctx);
assert.strictEqual(trCity.kind, 'city');
assert.strictEqual(trCity.clash, true);

// 4d. 冲突一键换场
const sClash = { d: '11/20', t: '15:00', id: 'b', v: 'v1', h: 'h2' }; // 与 sA (14:00-15:40) 冲突
const sBAlt1 = { d: '11/20', t: '16:30', id: 'b', v: 'v1', h: 'h2' }; // 同日同影院无冲突
const sBAlt2 = { d: '11/21', t: '19:00', id: 'b', v: 'v2', h: 'h1' }; // 次日跨影院无冲突
const sBAltBad = { d: '11/20', t: '14:30', id: 'b', v: 'v2', h: 'h1' }; // 仍然冲突，应被排除
const swaps = P.conflictSwaps([sA, sClash], [sA, sClash, sBAlt1, sBAlt2, sBAltBad], ctx);
assert.strictEqual(swaps.length, 1);
assert.strictEqual(swaps[0].fromKey, ctx.keyOf(sClash));
assert.strictEqual(swaps[0].alts.length, 2);
assert.strictEqual(swaps[0].alts[0].key, ctx.keyOf(sBAlt1), 'same-day same-venue comfortable swap should rank first');

// 4e. 想看一键排片：稀缺度优先 + 最大化排入影片数 + 保留已有排片不动
const sCOnly = { d: '11/21', t: '14:00', id: 'c', v: 'v1', h: 'h1' }; // C 唯一场次
const sD1 = { d: '11/21', t: '14:30', id: 'd', v: 'v1', h: 'h2' }; // D 第一场与 C 冲突
const sD2 = { d: '11/21', t: '16:30', id: 'd', v: 'v1', h: 'h2' }; // D 第二场与 C 同影院顺路不冲突
const allForSuggest = [sA, sCOnly, sD1, sD2]; // E 无待映场次
const sug = P.suggestPlan(['a', 'c', 'd', 'e'], [sA], allForSuggest, ctx);
assert.deepStrictEqual(sug.alreadyPlanned, ['a']);
assert.strictEqual(sug.picks.length, 2, 'should schedule both C and D by picking D2');
assert.deepStrictEqual(sug.picks.map(x => x.key), [ctx.keyOf(sCOnly), ctx.keyOf(sD2)]);
assert.ok(sug.picks[0].tags.includes('唯一场次'));
assert.ok(sug.picks[1].tags.includes('同影院顺路'));
assert.strictEqual(sug.unscheduled.length, 1);
assert.strictEqual(sug.unscheduled[0].filmId, 'e');
assert.strictEqual(sug.unscheduled[0].reason, 'no_upcoming');
assert.strictEqual(sug.unscheduled[0].tier, 2, 'default tier is 可看');
assert.strictEqual(sug.stats.byTier[2].want, 4);

// 4f. 想看分级：必看优先于可看，即使可看能多排一部
// M（必看）唯一场与 X、Y（可看）都冲突；X、Y 互不冲突 → 不分级时会选 X+Y，分级后必须排 M
const F2 = Object.assign({}, F, { m: { id: 'm', cn: '必看M', min: 180 }, x: { id: 'x', cn: '可看X', min: 80 }, y: { id: 'y', cn: '可看Y', min: 80 }, z: { id: 'z', cn: '随缘Z', min: 90 } });
const ctx2 = Object.assign({}, ctx, { F: F2, durationOf: s => F2[s.id].min });
const sM = { d: '11/22', t: '13:00', id: 'm', v: 'v1', h: 'h1' };   // 13:00-16:00
const sX = { d: '11/22', t: '13:30', id: 'x', v: 'v1', h: 'h2' };   // 13:30-14:50
const sY = { d: '11/22', t: '15:00', id: 'y', v: 'v1', h: 'h2' };   // 15:00-16:20
const flat = P.suggestPlan(['m', 'x', 'y'], [], [sM, sX, sY], ctx2);
assert.deepStrictEqual(flat.picks.map(p => p.filmId).sort(), ['x', 'y'], 'without tiers, maximise count');
const tiers = { m: 1, x: 2, y: 2, z: 3 };
const ctxT = Object.assign({}, ctx2, { tierOf: id => tiers[id] });
const tiered = P.suggestPlan(['m', 'x', 'y'], [], [sM, sX, sY], ctxT);
assert.deepStrictEqual(tiered.picks.map(p => p.filmId), ['m'], 'must-see wins over two maybes');
assert.strictEqual(tiered.picks[0].tier, 1);
assert.strictEqual(tiered.stats.byTier[1].added, 1);
assert.strictEqual(tiered.stats.byTier[2].missed, 2);
assert.strictEqual(tiered.tradeoffs.length, 0);

// 4g. 随缘只填空档：与已选场次转场偏紧时不排
const sZTight = { d: '11/23', t: '15:45', id: 'z', v: 'v2', h: 'h1' }; // 已选 B 14:00-15:50 @v1，跨影院
const sBPicked = { d: '11/23', t: '14:00', id: 'b', v: 'v1', h: 'h1' };
const zr = P.suggestPlan(['z'], [sBPicked], [sBPicked, Object.assign({}, sZTight, { t: '16:00' })], ctxT);
assert.strictEqual(zr.picks.length, 0, 'whatever-tier should not take a tight transfer');
const zr2 = P.suggestPlan(['z'], [sBPicked], [sBPicked, { d: '11/23', t: '19:00', id: 'z', v: 'v2', h: 'h1' }], ctxT);
assert.strictEqual(zr2.picks.length, 1);

// 4h. 必看取舍：必看唯一场被已选的可看场次挡住 → 给出「放弃可看」方案；被必看挡住则不给
const xr = P.suggestPlan(['m', 'x'], [sX], [sM, sX], ctxT);
assert.strictEqual(xr.picks.length, 0);
assert.strictEqual(xr.unscheduled[0].filmId, 'm');
assert.strictEqual(xr.unscheduled[0].reason, 'all_conflict');
assert.strictEqual(xr.tradeoffs.length, 1);
assert.strictEqual(xr.tradeoffs[0].key, ctx.keyOf(sM));
assert.deepStrictEqual(xr.tradeoffs[0].drop.map(d => [d.filmId, d.tier, d.existing]), [['x', 2, true]]);
const tiers2 = { m: 1, x: 1 };
const xr2 = P.suggestPlan(['m', 'x'], [sX], [sM, sX], Object.assign({}, ctx2, { tierOf: id => tiers2[id] }));
assert.strictEqual(xr2.tradeoffs.length, 0, 'never drop another must-see');
assert.strictEqual(P.normTier(undefined), 2);
assert.strictEqual(P.normTier('1'), 1);

// 4i. psync 同步保留想看分级 p=1/3，默认档 2 不写 p，合并取较新者
const PS = require('../shared/psync.js');
const cl = PS.clean({ v: 1, want: { a: { t: 100, p: 1 }, b: { t: 100, p: 2 }, c: { t: 100, p: 3 }, d: { t: 100, p: 99 } } });
assert.deepStrictEqual(cl.want, { a: { t: 100, p: 1 }, b: { t: 100 }, c: { t: 100, p: 3 }, d: { t: 100 } });
const mg = PS.merge({ v: 1, want: { a: { t: 100, p: 1 }, c: { t: 200, p: 3 } } }, { v: 1, want: { a: { t: 200 }, c: { t: 100, p: 1 } } });
assert.deepStrictEqual(mg.want, { a: { t: 200 }, c: { t: 200, p: 3 } });

// 4j. 加入排片之前的冲突预警（preAddCheck / preAddText）
{
  const t = s => s.cn || F[s.id].cn;
  const ex = [{ d: '11/21', t: '14:00', id: 'b', v: 'v1', h: 'h1' }]; // B 14:00–15:50 同影院
  const ov = P.preAddCheck({ d: '11/21', t: '15:20', id: 'c', v: 'v1', h: 'h2' }, ex, ctx);
  assert.strictEqual(ov.level, 'overlap'); assert.strictEqual(ov.min, 30);
  assert.strictEqual(P.preAddText(ov, { title: t }), '与《电影B》重叠 30 分钟');
  assert.strictEqual(P.preAddText(ov, { en: true, title: t }), 'Overlaps “电影B” by 30 min');
  const tightSame = P.preAddCheck({ d: '11/21', t: '15:55', id: 'c', v: 'v1', h: 'h2' }, ex, ctx);
  assert.strictEqual(tightSame.level, 'tight'); assert.strictEqual(tightSame.gap, 5); assert.strictEqual(tightSame.need, 10);
  assert.ok(P.preAddText(tightSame, { title: t }).includes('换厅约需 10 分钟'));
  assert.strictEqual(P.preAddCheck({ d: '11/21', t: '16:05', id: 'c', v: 'v1', h: 'h2' }, ex, ctx), null, 'same cinema 15 min gap is enough');
  const before = P.preAddCheck({ d: '11/21', t: '12:00', id: 'c', v: 'v1', h: 'h2' }, ex, ctx); // C 12:00–13:30，离 B 开场 30 分钟，同影院够
  assert.strictEqual(before, null);
  assert.strictEqual(P.preAddCheck({ d: '11/21', t: '14:00', id: 'b', v: 'v1', h: 'h1' }, ex, ctx), null, 'already picked show is skipped');
  assert.strictEqual(P.preAddCheck({ d: '11/22', t: '14:00', id: 'c', v: 'v1', h: 'h1' }, ex, ctx), null, 'other day');
  const city = P.preAddCheck({ d: '11/21', t: '17:00', id: 'c', v: 'v3', h: 'h1' }, ex, ctx);
  assert.strictEqual(city.level, 'city');
  const pastCtx = Object.assign({}, ctx, { isPast: () => true });
  assert.strictEqual(P.preAddCheck({ d: '11/21', t: '15:20', id: 'c', v: 'v1', h: 'h2' }, ex, pastCtx), null, 'ended shows ignored');
}

console.log('PASS: planner & tz — ' + geoVenues.length + ' venues with geo, multi-TZ/DST, Q&A 30-min transfer, conflict swaps, smart want-list suggestion, must/maybe/whatever tiers & trade-offs.');
