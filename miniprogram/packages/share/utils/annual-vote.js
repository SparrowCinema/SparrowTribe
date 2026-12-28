/* 由 tools/build-fallback.js 从 shared/annual-vote.js 复制，请改 shared/annual-vote.js 后重新运行。 */
/* 麻雀观影护照 · 2026 年度十佳票选核心引擎（UMD，零依赖）
 * 网站（shared/annual-vote.js，window.SparrowAnnualVote）、小程序分包（miniprogram/packages/share/utils/annual-vote.js）
 * 与 Node 校验脚本共用同一套权重、资格口径、多维榜单、两两 PK 排序与开榜个人共振算法。
 *
 * 规则口径（2026 年度 · 方案 A）：
 * - 主榜（2026 院线年度十佳）：只统计 2026 年中国内地首次公映的院线片（不按制片年份筛选，如 2026 年首次内地公映的经典修复片同样计入主榜）。
 * - 重映单列（2026 重映榜）：2026 年内地重映影片（含 2025.12 跨年重映）单独统计成重映榜，不与主榜混排。
 * - 影展片与手填片：2026 各影展专题片单与观众手动输入的片库外影片，仅展示在个人十佳海报中，不计入官方总榜。
 * - 权重：主榜 1–10 名采用微凸阶梯 [15, 12, 10, 8, 7, 6, 5, 4, 3, 2]（满票 72 分）；所有有效选票一视同仁（×1.0）。
 * - 残缺票：主榜满 3–10 部有效影片即可交票，按前 k 格实得分计，不拉伸总分；支持「不分先后」均分模式。
 * - 特别提及（0–3 部）：不计入主榜分，单列特别提及墙并作最末位平分打破项。
 * - 时间：2027-01-31 23:59:59 (+08:00) 封票；2027-02-02 00:00:00 (+08:00) 统一开榜（投票期只公开参与人数）。
 */
(function (root) {
  'use strict';

  const YEAR = 2026;
  const WEIGHTS = [15, 12, 10, 8, 7, 6, 5, 4, 3, 2];
  const MIN_PICKS = 3;
  const MAX_PICKS = 10;
  const MAX_BONUS = 3;
  const MAX_RERELEASES = 10;
  const MAX_BLURB = 40;
  const CLOSES_AT = '2027-01-31T23:59:59+08:00';
  const REVEALS_AT = '2027-02-02T00:00:00+08:00';
  const HOME_BANNER_UNTIL = '2027-02-16T23:59:59+08:00';
  const ARCHIVE_AT = '2027-03-01T00:00:00+08:00';
  const EXTRA_BROWSE_PROGS = { 2026: ['psiff-2027'] }; // 棕榈泉 2027.01 放映均为 2026 颁奖季新片
  const BONUS_KINDS = ['重映经典', '影展遗珠', '短片', '剧集', '其他'];

  function parseMs(v, fallback) {
    const t = typeof v === 'number' ? v : Date.parse(String(v || ''));
    return Number.isFinite(t) ? t : fallback;
  }

  function pollWindow(cfg) {
    const c = cfg || {};
    const closesAt = parseMs(c.closesAt || c.closes_at || CLOSES_AT, Date.parse(CLOSES_AT));
    const revealsAt = parseMs(c.revealsAt || c.reveals_at || REVEALS_AT, Date.parse(REVEALS_AT));
    const homeUntil = parseMs(c.homeUntil || HOME_BANNER_UNTIL, Date.parse(HOME_BANNER_UNTIL));
    const archiveAt = parseMs(c.archiveAt || ARCHIVE_AT, Date.parse(ARCHIVE_AT));
    return { year: Number(c.year) || YEAR, closesAt, revealsAt, homeUntil, archiveAt };
  }

  function phaseOf(nowMs, cfg) {
    const t = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
    const w = pollWindow(cfg);
    if (cfg && cfg.status === 'revealed') return 'revealed';
    if (t >= w.revealsAt) return 'revealed';
    if ((cfg && cfg.status === 'closed') || t > w.closesAt) return 'counting';
    return 'voting';
  }

  // 4-stage entry metadata for home slim banner, programmes magazine cover card, and "Me" progress card
  function entryMeta(nowMs, opts) {
    const o = opts || {};
    const t = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
    const w = pollWindow(o);
    const phase = phaseOf(t, o);
    const stage = phase === 'revealed' && t >= w.archiveAt ? 'archived' : phase;
    const voted = !!o.voted;
    const dismissed = String(o.dismissed || '');
    const dismissedThis = dismissed === stage || dismissed === 'all';

    if (stage === 'archived') {
      return {
        stage: 'archived',
        badge: '历年榜单档案 · 2026',
        badgeEn: 'ANNUAL ARCHIVE · 2026',
        title: '2026 年度十佳',
        titleEn: 'Best Films of 2026',
        enKicker: 'BEST FILMS OF 2026 · ARCHIVE',
        sub: '重温 2026 年度十佳榜单，或继续生成你的年度银幕记忆。',
        subEn: 'Revisit the 2026 Audience Top 10 or create your personal Best 10 poster.',
        cta: '收入历年榜单档案 · 查看 →',
        ctaEn: 'Open 2026 Archive →',
        banner: '',
        bannerEn: '',
        showHomeBanner: false
      };
    }
    if (stage === 'revealed') {
      return {
        stage: 'revealed',
        badge: '2026 年度十佳揭晓',
        badgeEn: '2026 RESULTS REVEALED',
        title: '2026 年度十佳',
        titleEn: 'Best Films of 2026',
        enKicker: 'BEST FILMS OF 2026',
        sub: '观众票选年度十佳与重映榜已正式揭晓，查看你的品味共振报告。',
        subEn: 'The 2026 Audience Top 10 & Re-release Chart are live. See your resonance report.',
        cta: '查看 2026 年度十佳 →',
        ctaEn: 'View 2026 Results →',
        banner: '2026 年度十佳揭晓 · 查看护照观众总榜与个人共振报告',
        bannerEn: '2026 Best 10 Revealed · Explore the community chart',
        showHomeBanner: t <= w.homeUntil && !dismissedThis
      };
    }
    if (stage === 'counting') {
      return {
        stage: 'counting',
        badge: '正在计票 · 仍可制作个人海报',
        badgeEn: 'COUNTING · POSTER OPEN',
        title: '2026 年度十佳',
        titleEn: 'Best Films of 2026',
        enKicker: 'BEST FILMS OF 2026',
        sub: '2026 年度票选已封票，2 月 2 日正式揭晓，现在仍可制作你的个人海报。',
        subEn: 'Ballots are being tallied for the Feb 2 reveal. You can still build your poster.',
        cta: '制作我的十佳 →',
        ctaEn: 'Make My Best 10 →',
        banner: '2026 年度十佳正在计票 · 2 月 2 日揭晓，仍可制作个人海报',
        bannerEn: '2026 Best 10 counting · Reveals Feb 2 · Poster still open',
        showHomeBanner: !dismissedThis
      };
    }
    return {
      stage: 'voting',
      badge: '参与年度十佳票选',
      badgeEn: 'ANNUAL POLL OPEN',
      title: '2026 年度十佳',
      titleEn: 'Best Films of 2026',
      enKicker: 'BEST FILMS OF 2026',
      sub: '选出你的十部电影，留住这一年的银幕记忆。',
      subEn: 'Pick your ten films and keep a magazine poster of your year at the cinema.',
      cta: '制作我的十佳 →',
      ctaEn: 'Make My Best 10 →',
      banner: '2026 年度十佳票选 · 1 分钟生成个人海报并投票',
      bannerEn: '2026 Best 10 Poll · Build your poster & vote in 1 min',
      showHomeBanner: !voted && !dismissedThis
    };
  }

  function isEligibleProgramme(prog, year) {
    if (!prog || !prog.id) return false;
    const y = String(year || YEAR);
    return String(prog.id) === 'cinema-' + y;
  }

  function isBrowseProgramme(prog, year) {
    if (!prog || !prog.id) return false;
    const y = String(year || YEAR);
    const id = String(prog.id);
    const extras = EXTRA_BROWSE_PROGS[Number(y)] || [];
    if (extras.includes(id)) return true;
    const start = String(prog.start || '');
    if (start.startsWith(y + '-')) return true;
    if (!start && id.includes(y)) return true;
    return false;
  }

  function eligibleProgrammes(programmes, year) {
    return (programmes || []).filter(p => isEligibleProgramme(p, year));
  }

  function posterBrowseProgrammes(programmes, year) {
    const y = String(year || YEAR);
    return (programmes || []).filter(p => isBrowseProgramme(p, y) && String(p.id) !== 'cinema-' + y);
  }

  // Classify a film in cinema-<year> as:
  //   'main'        — first mainland China theatrical release in <year> (any production year)
  //   'rerelease'   — mainland China theatrical re-release in <year> (incl. cross-year 跨年重映)
  //   'poster_only' — non-<year> release or festival/non-theatrical film (personal poster only)
  function classifyCinemaFilm(film, year) {
    if (!film || !film.id || film.ev || film.custom) return 'poster_only';
    const y = Number(year) || YEAR;
    const rel = String(film.releaseZh || film.release || '').trim();
    const ver = String(film.version || '').trim();
    // Ignore parenthetical secondary notes like （10月17日重映） or （2019年4月24日首映）
    const mainRel = rel.replace(/[（(][^）)]*[）)]/g, '').trim();
    const isFirstMention = /首次公映/.test(mainRel);
    const isRerelease = !isFirstMention && (/重映/.test(mainRel) || ver === '重映');
    const mYear = mainRel.match(/^(\d{4})年/);
    const relYear = mYear ? Number(mYear[1]) : 0;

    if (isRerelease && (relYear === y || (relYear === y - 1 && /跨年重映/.test(mainRel)))) {
      return 'rerelease';
    }
    if (!isRerelease && relYear === y) {
      return 'main';
    }
    return 'poster_only';
  }

  function cinemaPools(films, programmes, year) {
    const y = Number(year) || YEAR;
    const cinemaId = 'cinema-' + y;
    const prog = (programmes || []).find(p => p && p.id === cinemaId) || null;
    const memberIds = new Set();
    if (prog) {
      if (prog.sections && typeof prog.sections === 'object') {
        Object.keys(prog.sections).forEach(id => memberIds.add(id));
      }
      if (Array.isArray(prog.members)) {
        prog.members.forEach(id => memberIds.add(id));
      }
    }
    const mainIds = new Set();
    const rereleaseIds = new Set();
    (films || []).forEach(f => {
      if (!f || !f.id || f.ev || f.custom) return;
      const inCinema = f.prog === cinemaId || memberIds.has(f.id);
      if (!inCinema) return;
      const cls = classifyCinemaFilm(f, y);
      if (cls === 'main') mainIds.add(f.id);
      else if (cls === 'rerelease') rereleaseIds.add(f.id);
    });
    return { mainIds, rereleaseIds };
  }

  function eligibleFilmIds(films, programmes, year) {
    return cinemaPools(films, programmes, year).mainIds;
  }

  function rereleaseFilmIds(films, programmes, year) {
    return cinemaPools(films, programmes, year).rereleaseIds;
  }

  function slotPoints(count, unordered) {
    const k = Math.min(Math.max(Number(count) || 0, 0), MAX_PICKS);
    if (!k) return [];
    const slice = WEIGHTS.slice(0, k);
    if (!unordered) return slice;
    const sum = slice.reduce((a, b) => a + b, 0);
    const avg = Math.round((sum / k) * 10000) / 10000;
    return Array(k).fill(avg);
  }

  function cleanBlurb(s) {
    return String(s || '').replace(/\s+/g, ' ').trim().slice(0, MAX_BLURB);
  }

  function normalizeItem(it) {
    if (!it) return null;
    if (typeof it === 'string') return { id: it, custom: false };
    if (typeof it !== 'object') return null;
    const id = String(it.id || '').trim();
    if (!id) return null;
    if (it.custom) {
      return {
        id,
        custom: true,
        cn: String(it.cn || '').trim().slice(0, 80),
        dir: String(it.dir || '').trim().slice(0, 60),
        y: String(it.y || '').trim().slice(0, 12),
        poster: String(it.poster || '').trim()
      };
    }
    return { id, custom: false };
  }

  function extractOfficialBallot(draft, mainSet, rereleaseSet) {
    const d = draft || {};
    const hasMain = mainSet && typeof mainSet.has === 'function';
    const hasRe = rereleaseSet && typeof rereleaseSet.has === 'function';
    const validId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id);
    const isMain = id => validId(id) && (!hasMain || mainSet.has(id));
    const isRe = id => validId(id) && hasRe && rereleaseSet.has(id);

    const picks = [];
    const seenMain = new Set();
    const rereleases = [];
    const seenRe = new Set();
    let customCount = 0;
    let festivalOrOtherCount = 0;

    for (const raw of (d.picks || [])) {
      const it = normalizeItem(raw);
      if (!it) continue;
      if (it.custom) { customCount++; continue; }
      if (isMain(it.id)) {
        if (!seenMain.has(it.id) && picks.length < MAX_PICKS) {
          seenMain.add(it.id);
          picks.push(it.id);
        }
        continue;
      }
      if (isRe(it.id)) {
        if (!seenRe.has(it.id) && rereleases.length < MAX_RERELEASES) {
          seenRe.add(it.id);
          rereleases.push(it.id);
        }
        continue;
      }
      festivalOrOtherCount++;
    }

    const bonus = [];
    const seenBonus = new Set();
    for (const raw of (d.bonus || [])) {
      const it = normalizeItem(raw);
      if (!it || it.custom) continue;
      if (!isMain(it.id) && !isRe(it.id)) continue;
      if (seenMain.has(it.id) || seenRe.has(it.id) || seenBonus.has(it.id)) continue;
      seenBonus.add(it.id);
      bonus.push(it.id);
      if (bonus.length >= MAX_BONUS) break;
    }

    const blurbs = {};
    const rawBlurbs = d.blurbs && typeof d.blurbs === 'object' ? d.blurbs : {};
    const allowedBlurbs = new Set(picks.concat(rereleases, bonus));
    allowedBlurbs.forEach(id => {
      const txt = cleanBlurb(rawBlurbs[id]);
      if (txt) blurbs[id] = txt;
    });

    return {
      unordered: !!d.unordered,
      picks,
      rereleases,
      bonus,
      blurbs,
      eligibleCount: picks.length,
      rereleaseCount: rereleases.length,
      customCount,
      festivalCount: festivalOrOtherCount,
      posterOnlyCount: customCount + festivalOrOtherCount,
      canSubmit: picks.length >= MIN_PICKS
    };
  }

  function wilsonLower(k, n, z) {
    if (!n || k <= 0) return 0;
    const Z = z || 1.96;
    const p = Math.min(k / n, 1);
    const z2 = Z * Z;
    const num = p + z2 / (2 * n) - Z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
    return Math.max(0, num / (1 + z2 / n));
  }

  function assignRanks(rows, sameFn) {
    let rank = 1;
    return rows.map((row, idx) => {
      const tiedPrev = idx > 0 && sameFn(rows[idx - 1], row);
      const tiedNext = idx + 1 < rows.length && sameFn(row, rows[idx + 1]);
      if (!tiedPrev) rank = idx + 1;
      return Object.assign({}, row, { rank, tied: tiedPrev || tiedNext });
    });
  }

  function tally(ballots, watchedMap, opts) {
    const o = opts || {};
    const minWatched = Number(o.minWatched) > 0 ? Number(o.minWatched) : 10;
    const minGemVotes = Number(o.minGemVotes) > 0 ? Number(o.minGemVotes) : 3;
    const map = new Map();
    const reMap = new Map();
    const ensure = id => {
      if (!map.has(id)) {
        map.set(id, {
          id, score: 0, voters: 0, firsts: 0, top3: 0, bonus: 0,
          rankSum: 0, rankedVotes: 0, blurbs: []
        });
      }
      return map.get(id);
    };
    const ensureRe = id => {
      if (!reMap.has(id)) {
        reMap.set(id, { id, voters: 0, blurbs: [] });
      }
      return reMap.get(id);
    };

    let validBallots = 0;
    for (const b of (ballots || [])) {
      if (!b || !Array.isArray(b.picks)) continue;
      const seen = new Set();
      const picks = [];
      for (const p of b.picks) {
        const id = typeof p === 'string' ? p : (p && p.id);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        picks.push(id);
        if (picks.length >= MAX_PICKS) break;
      }
      if (picks.length < MIN_PICKS) continue;
      validBallots++;
      const pts = slotPoints(picks.length, !!b.unordered);
      const bBlurbs = b.blurbs && typeof b.blurbs === 'object' ? b.blurbs : {};

      picks.forEach((id, idx) => {
        const row = ensure(id);
        row.score += pts[idx];
        row.voters += 1;
        if (!b.unordered) {
          const rk = idx + 1;
          row.rankSum += rk;
          row.rankedVotes += 1;
          if (rk === 1) row.firsts += 1;
          if (rk <= 3) row.top3 += 1;
        }
        const qt = cleanBlurb(bBlurbs[id]);
        if (qt && row.blurbs.length < 12 && !row.blurbs.includes(qt)) row.blurbs.push(qt);
      });

      const seenRe = new Set();
      for (const rawR of (b.rereleases || [])) {
        const rid = typeof rawR === 'string' ? rawR : (rawR && rawR.id);
        if (!rid || seenRe.has(rid)) continue;
        seenRe.add(rid);
        const row = ensureRe(rid);
        row.voters += 1;
        const qt = cleanBlurb(bBlurbs[rid]);
        if (qt && row.blurbs.length < 10 && !row.blurbs.includes(qt)) row.blurbs.push(qt);
        if (seenRe.size >= MAX_RERELEASES) break;
      }

      const seenBonus = new Set();
      for (const rawB of (b.bonus || [])) {
        const bid = typeof rawB === 'string' ? rawB : (rawB && rawB.id);
        if (!bid || seen.has(bid) || seenRe.has(bid) || seenBonus.has(bid)) continue;
        seenBonus.add(bid);
        const row = ensure(bid);
        row.bonus += 1;
        const qt = cleanBlurb(bBlurbs[bid]);
        if (qt && row.blurbs.length < 12 && !row.blurbs.includes(qt)) row.blurbs.push(qt);
        if (seenBonus.size >= MAX_BONUS) break;
      }
    }

    const rows = Array.from(map.values()).map(r => {
      const watched = (watchedMap && Number(watchedMap[r.id])) || 0;
      const conversion = watched >= minWatched && r.voters >= minGemVotes
        ? wilsonLower(r.voters, watched) : 0;
      return {
        id: r.id,
        score: Math.round(r.score * 100) / 100,
        voters: r.voters,
        firsts: r.firsts,
        top3: r.top3,
        bonus: r.bonus,
        avgRank: r.rankedVotes ? Math.round((r.rankSum / r.rankedVotes) * 10) / 10 : null,
        watched,
        conversion: Math.round(conversion * 10000) / 10000,
        blurbs: r.blurbs
      };
    });

    const sameMain = (a, b) => a.score === b.score && a.firsts === b.firsts && a.top3 === b.top3 && a.voters === b.voters && a.bonus === b.bonus;
    const byMain = assignRanks(
      rows.filter(r => r.voters > 0).sort((a, b) =>
        b.score - a.score || b.firsts - a.firsts || b.top3 - a.top3 || b.voters - a.voters || b.bonus - a.bonus || a.id.localeCompare(b.id)
      ),
      sameMain
    );
    const byConsensus = assignRanks(
      rows.filter(r => r.voters > 0).sort((a, b) =>
        b.voters - a.voters || b.score - a.score || b.firsts - a.firsts || a.id.localeCompare(b.id)
      ),
      (a, b) => a.voters === b.voters && a.score === b.score
    );
    const byFirsts = assignRanks(
      rows.filter(r => r.firsts > 0).sort((a, b) =>
        b.firsts - a.firsts || b.top3 - a.top3 || b.score - a.score || a.id.localeCompare(b.id)
      ),
      (a, b) => a.firsts === b.firsts && a.top3 === b.top3
    );
    const byHiddenGem = assignRanks(
      rows.filter(r => r.conversion > 0).sort((a, b) =>
        b.conversion - a.conversion || b.voters - a.voters || b.score - a.score || a.id.localeCompare(b.id)
      ),
      (a, b) => a.conversion === b.conversion && a.voters === b.voters
    );
    const byBonus = assignRanks(
      rows.filter(r => r.bonus > 0).sort((a, b) =>
        b.bonus - a.bonus || b.voters - a.voters || b.score - a.score || a.id.localeCompare(b.id)
      ),
      (a, b) => a.bonus === b.bonus
    );
    const byRerelease = assignRanks(
      Array.from(reMap.values()).filter(r => r.voters > 0).sort((a, b) => b.voters - a.voters || a.id.localeCompare(b.id)),
      (a, b) => a.voters === b.voters
    );

    return {
      totalBallots: validBallots,
      totalFilms: byMain.length,
      byMain,
      byRerelease,
      byConsensus,
      byFirsts,
      byHiddenGem,
      byBonus
    };
  }

  function resonance(myBallot, byMain) {
    const picks = (myBallot && myBallot.picks || []).map(p => (typeof p === 'string' ? p : p && p.id)).filter(Boolean).slice(0, MAX_PICKS);
    if (!picks.length || !Array.isArray(byMain) || !byMain.length) {
      return { pct: 0, matched: 0, archetype: '孤勇布道者', archetypeEn: 'Lone Evangelist' };
    }
    const top10 = byMain.slice(0, 10);
    const rankMap = new Map(top10.map((r, i) => [r.id, i + 1]));
    const pts = slotPoints(picks.length, !!myBallot.unordered);
    let hit = 0, total = 0, matched = 0;
    picks.forEach((id, idx) => {
      const w = pts[idx];
      total += w;
      if (rankMap.has(id)) {
        matched++;
        const myRk = myBallot.unordered ? 5.5 : (idx + 1);
        const commRk = rankMap.get(id);
        const rankMatch = Math.max(0, 1 - Math.abs(myRk - commRk) / 9);
        hit += w * (0.5 + 0.5 * rankMatch);
      }
    });
    const pct = total ? Math.round((hit / total) * 100) : 0;
    let archetype = '孤勇布道者', archetypeEn = 'Lone Evangelist';
    if (pct >= 70) { archetype = '时代同频者'; archetypeEn = 'Voice of the Year'; }
    else if (pct >= 40) { archetype = '平衡策展人'; archetypeEn = 'Balanced Curator'; }
    else if (pct >= 15) { archetype = '偏锋猎手'; archetypeEn = 'Offbeat Scout'; }
    return { pct, matched, archetype, archetypeEn };
  }

  function loneWolfBadges(myBallot, byMain) {
    if (!myBallot || !Array.isArray(myBallot.picks) || !Array.isArray(byMain)) return [];
    const byId = new Map(byMain.map(r => [r.id, r]));
    const out = [];
    myBallot.picks.forEach((p, idx) => {
      const id = typeof p === 'string' ? p : (p && p.id);
      const r = byId.get(id);
      if (!r) return;
      if (r.voters === 1) out.push({ id, kind: 'sole_voter' });
      else if (!myBallot.unordered && idx === 0 && r.firsts === 1) out.push({ id, kind: 'sole_first' });
    });
    return out;
  }

  function ballotSimilarity(a, b) {
    const vec = x => {
      const m = new Map();
      const picks = (x && x.picks || []).map(p => (typeof p === 'string' ? p : p && p.id)).filter(Boolean).slice(0, MAX_PICKS);
      const pts = slotPoints(picks.length, !!(x && x.unordered));
      picks.forEach((id, i) => m.set(id, pts[i]));
      return m;
    };
    const va = vec(a), vb = vec(b);
    let dot = 0, na = 0, nb = 0;
    va.forEach((w, id) => { na += w * w; if (vb.has(id)) dot += w * vb.get(id); });
    vb.forEach(w => { nb += w * w; });
    return na && nb ? Math.round((dot / (Math.sqrt(na) * Math.sqrt(nb))) * 1000) / 1000 : 0;
  }

  function findTasteTwins(myBallot, otherBallots, limit) {
    const myIds = new Set((myBallot && myBallot.picks || []).map(p => (typeof p === 'string' ? p : p && p.id)).filter(Boolean));
    if (!myIds.size) return [];
    const out = [];
    for (const ob of (otherBallots || [])) {
      if (!ob || !Array.isArray(ob.picks) || ob.picks.length < MIN_PICKS) continue;
      const sim = ballotSimilarity(myBallot, ob);
      if (sim <= 0) continue;
      const theirIds = ob.picks.map(p => (typeof p === 'string' ? p : p && p.id)).filter(Boolean);
      const shared = theirIds.filter(id => myIds.has(id));
      const unseenRecs = theirIds.filter(id => !myIds.has(id)).slice(0, 3);
      out.push({ pct: Math.round(sim * 100), sharedCount: shared.length, shared, recs: unseenRecs });
    }
    return out.sort((a, b) => b.pct - a.pct || b.sharedCount - a.sharedCount).slice(0, limit || 3);
  }

  function createDuelSorter(ids) {
    const list = Array.from(new Set((ids || []).filter(Boolean)));
    const n = list.length;
    let estTotal = 0;
    for (let i = 2; i <= n; i++) estTotal += Math.ceil(Math.log2(i));
    const history = [];

    function makeInit() {
      return {
        runs: list.map(id => [id]),
        merging: null,
        done: n < 2,
        result: n < 2 ? list.slice() : null,
        steps: 0
      };
    }

    function cloneState(s) {
      return {
        runs: s.runs.map(r => r.slice()),
        merging: s.merging ? { left: s.merging.left.slice(), right: s.merging.right.slice(), out: s.merging.out.slice() } : null,
        done: s.done,
        result: s.result ? s.result.slice() : null,
        steps: s.steps
      };
    }

    let state = makeInit();

    function advance() {
      while (!state.done) {
        if (!state.merging) {
          if (state.runs.length <= 1) {
            state.done = true;
            state.result = state.runs[0] ? state.runs[0].slice() : [];
            return null;
          }
          const left = state.runs.shift();
          const right = state.runs.shift();
          state.merging = { left, right, out: [] };
        }
        const m = state.merging;
        if (!m.left.length || !m.right.length) {
          state.runs.push(m.out.concat(m.left, m.right));
          state.merging = null;
          continue;
        }
        return [m.left[0], m.right[0]];
      }
      return null;
    }

    function pick(winnerId) {
      const cur = advance();
      if (!cur) return null;
      const m = state.merging;
      if (winnerId !== m.left[0] && winnerId !== m.right[0]) return cur;
      history.push(cloneState(state));
      if (winnerId === m.left[0]) m.out.push(m.left.shift());
      else m.out.push(m.right.shift());
      state.steps++;
      return advance();
    }

    function undo() {
      if (!history.length) return advance();
      state = history.pop();
      return advance();
    }

    function progress() {
      const doneSteps = state.steps;
      const total = Math.max(doneSteps, estTotal, 1);
      const pct = state.done ? 100 : Math.min(99, Math.round((doneSteps / total) * 100));
      return { doneSteps, estTotal: total, pct, canUndo: history.length > 0 };
    }

    return {
      next: advance,
      pick,
      undo,
      progress,
      get state() { return state; }
    };
  }

  function formatTextList(draft, filmLookup, opts) {
    const o = opts || {};
    const en = !!o.en;
    const title = (draft && draft.title) || (en ? 'My Best 10 of 2026' : '我的 2026 年度十佳');
    const lines = [title];
    if (draft && draft.subtitle) lines.push(draft.subtitle);
    if (draft && draft.unordered) lines.push(en ? '(Unordered)' : '（不分先后）');
    lines.push('');
    const picks = (draft && draft.picks) || [];
    const blurbs = (draft && draft.blurbs) || {};
    picks.forEach((raw, idx) => {
      const it = normalizeItem(raw);
      if (!it) return;
      const f = it.custom ? it : (typeof filmLookup === 'function' ? filmLookup(it.id) : filmLookup && filmLookup[it.id]);
      const name = (f && (en ? (f.en || f.cn) : f.cn)) || it.cn || it.id;
      const prefix = draft && draft.unordered ? '· ' : (idx + 1) + '. ';
      const b = cleanBlurb(blurbs[it.id]);
      lines.push(prefix + name + (b ? ' — ' + b : ''));
    });
    const bonus = (draft && draft.bonus) || [];
    if (bonus.length) {
      lines.push('');
      lines.push(en ? 'Special Mentions:' : '特别提及：');
      bonus.forEach(raw => {
        const it = normalizeItem(raw);
        if (!it) return;
        const f = it.custom ? it : (typeof filmLookup === 'function' ? filmLookup(it.id) : filmLookup && filmLookup[it.id]);
        const name = (f && (en ? (f.en || f.cn) : f.cn)) || it.cn || it.id;
        lines.push('✦ ' + name);
      });
    }
    lines.push('');
    lines.push(en ? '— Sparrow Film Passport · https://sparrowcinema.org/#top10-2026' : '— 麻雀观影护照 2026 年度十佳票选 · https://sparrowcinema.org/#top10-2026');
    return lines.join('\n');
  }

  // ---------------------------------------------------------------------------
  // 8. 2026 年度观影评语与银幕人格（纯摘要构造、缓存指纹、结构归一化与限流）
  //    不含同步码、私密笔记或隐私数据；UI 文案不出现「AI」字眼。
  // ---------------------------------------------------------------------------
  const REVIEW_MIN_FILMS = 3;
  const REVIEW_HOUR_LIMIT = 3;
  const REVIEW_DAY_LIMIT = 5;
  const REVIEW_HOUR_MS = 60 * 60 * 1000;
  const REVIEW_DAY_MS = 24 * 60 * 60 * 1000;
  const REVIEW_CACHE_MAX = 8;

  function rvClamp(s, n) {
    return String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
  }
  function rvMultiline(s, n) {
    return String(s || '').replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
  }
  function rvFnv1a(str, seed) {
    let h = seed >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function buildReviewPayload(draft, filmMap, opts) {
    const d = draft || {};
    const o = opts || {};
    const en = !!o.en;
    const pools = o.pools || { mainIds: new Set(), rereleaseIds: new Set() };
    const picks = Array.isArray(d.picks) ? d.picks.slice(0, 10) : [];
    const bonus = Array.isArray(d.bonus) ? d.bonus.slice(0, 3) : [];
    const blurbs = d.blurbs && typeof d.blurbs === 'object' ? d.blurbs : {};

    let mainCount = 0, rereleaseCount = 0, festivalCount = 0, customCount = 0;
    const dirCnt = {}, genreCnt = {}, moodCnt = {}, years = [];

    const topFilms = picks.map((it, idx) => {
      if (!it || !it.id) return null;
      const isCustom = !!it.custom;
      const f = !isCustom && filmMap ? filmMap[it.id] : null;
      const title = isCustom
        ? rvClamp(it.cn || it.id, 60)
        : rvClamp(f ? (en ? (f.en || f.cn) : f.cn) : it.id, 60);
      if (!title) return null;

      let pool = 'festival';
      if (isCustom) { pool = 'custom'; customCount++; }
      else if (pools.mainIds && pools.mainIds.has(it.id)) { pool = 'main'; mainCount++; }
      else if (pools.rereleaseIds && pools.rereleaseIds.has(it.id)) { pool = 'rerelease'; rereleaseCount++; }
      else { pool = 'festival'; festivalCount++; }

      const out = { rk: idx + 1, t: title, pool };
      const y = isCustom ? rvClamp(it.y, 8) : (f && f.y ? rvClamp(String(f.y), 8) : '');
      const dir = isCustom ? rvClamp(it.dir, 36) : (f && f.dir ? rvClamp(f.dir, 36) : '');
      if (y) {
        out.y = y;
        const yn = parseInt(y, 10);
        if (yn >= 1900 && yn <= 2099) years.push(yn);
      }
      if (dir) {
        out.d = dir;
        dir.split(/\s*[\/、,，]\s*/).filter(Boolean).forEach(nm => { dirCnt[nm] = (dirCnt[nm] || 0) + 1; });
      }
      if (f && f.c) out.c = rvClamp(f.c, 28);
      if (f && f.genre) {
        const gs = Array.isArray(f.genre) ? f.genre : String(f.genre).split(/\s*[\/、,，]\s*/);
        const cleanG = gs.map(x => rvClamp(x, 16)).filter(Boolean);
        if (cleanG.length) {
          out.g = cleanG.slice(0, 3).join('/');
          cleanG.forEach(g => { genreCnt[g] = (genreCnt[g] || 0) + 1; });
        }
      }
      if (f && Array.isArray(f.moods) && f.moods.length) {
        out.m = f.moods.slice(0, 3).map(x => rvClamp(x, 16)).filter(Boolean);
        out.m.forEach(m => { moodCnt[m] = (moodCnt[m] || 0) + 1; });
      }
      const b = rvClamp(blurbs[it.id] || '', 40);
      if (b) out.blurb = b;
      return out;
    }).filter(Boolean);

    if (topFilms.length < REVIEW_MIN_FILMS) return null;

    const bonusTitles = bonus.map(it => {
      if (!it || !it.id) return '';
      if (it.custom) return rvClamp(it.cn || it.id, 60);
      const f = filmMap ? filmMap[it.id] : null;
      return rvClamp(f ? (en ? (f.en || f.cn) : f.cn) : it.id, 60);
    }).filter(Boolean);

    const topK = (obj, k) => Object.keys(obj)
      .sort((a, b) => obj[b] - obj[a])
      .slice(0, k)
      .map(name => ({ name, n: obj[name] }));

    const yearSpan = years.length ? (Math.min(...years) === Math.max(...years) ? String(years[0]) : Math.min(...years) + '–' + Math.max(...years)) : '';

    return {
      lang: en ? 'en' : 'zh',
      scope: en ? 'My 2026 Best 10 List' : '我的 2026 年度十佳片单',
      watchedCount: topFilms.length,
      unordered: !!d.unordered,
      topFilms,
      bonus: bonusTitles,
      stats: {
        total: topFilms.length,
        mainCount,
        rereleaseCount,
        festivalCount,
        customCount,
        yearSpan,
        topDirectors: topK(dirCnt, 4),
        topGenres: topK(genreCnt, 4),
        topMoods: topK(moodCnt, 4)
      }
    };
  }

  function reviewFingerprint(payload) {
    if (!payload || !Array.isArray(payload.topFilms)) return '';
    const sig = JSON.stringify([
      payload.lang || 'zh',
      !!payload.unordered,
      payload.topFilms.map(f => [f.rk, f.t, f.pool, f.blurb || '']),
      payload.bonus || []
    ]);
    return 'ar1-' + rvFnv1a(sig, 2166136261).toString(36) + '-' + rvFnv1a(sig, 33554467).toString(36);
  }

  function normalizeReview(raw, en) {
    if (!raw || typeof raw !== 'object') return null;
    const persona = rvClamp(raw.persona || raw.headline, en ? 64 : 36);
    const summary = rvMultiline(raw.summary || raw.commentary, en ? 1000 : 520);
    if (!summary && !persona) return null;
    const rawTags = Array.isArray(raw.tags) ? raw.tags : [];
    const tags = rawTags.map(x => rvClamp(String(x || '').replace(/^#/, ''), en ? 36 : 16)).filter(Boolean).slice(0, 3);
    const top1Note = rvClamp(raw.top1Note || '', en ? 220 : 120);
    let tagline = rvClamp(raw.tagline || raw.nextHint || '', en ? 80 : 36);
    if (!tagline && persona) tagline = persona.slice(0, en ? 64 : 28);
    return {
      persona: persona || (en ? '2026 Screen Wanderer' : '2026 银幕漫游者'),
      tags,
      summary,
      top1Note,
      tagline
    };
  }

  function readReviewCache(getFn, key, fp) {
    try {
      const obj = JSON.parse(getFn(key) || 'null');
      if (!obj || typeof obj !== 'object') return null;
      const hit = obj[fp];
      if (!hit || !hit.review) return null;
      return hit;
    } catch (e) { return null; }
  }

  function writeReviewCache(getFn, setFn, key, fp, review) {
    if (!fp || !review) return false;
    try {
      let obj = {};
      try { const prev = JSON.parse(getFn(key) || 'null'); if (prev && typeof prev === 'object') obj = prev; } catch (e) {}
      obj[fp] = { review, at: Date.now() };
      const ks = Object.keys(obj).sort((a, b) => (obj[b].at || 0) - (obj[a].at || 0));
      if (ks.length > REVIEW_CACHE_MAX) ks.slice(REVIEW_CACHE_MAX).forEach(k => { delete obj[k]; });
      setFn(key, JSON.stringify(obj));
      return true;
    } catch (e) { return false; }
  }

  function checkReviewQuota(getFn, key, nowMs) {
    const t = typeof nowMs === 'number' ? nowMs : Date.now();
    let ts = [];
    try {
      const raw = JSON.parse(getFn(key) || '[]');
      if (Array.isArray(raw)) ts = raw.filter(x => Number.isFinite(x) && x > t - REVIEW_DAY_MS);
    } catch (e) {}
    const hr = ts.filter(x => x > t - REVIEW_HOUR_MS);
    if (hr.length >= REVIEW_HOUR_LIMIT) {
      return { ok: false, scope: 'hour', retryAfterSec: Math.max(60, Math.ceil((hr[0] + REVIEW_HOUR_MS - t) / 1000)), limit: REVIEW_HOUR_LIMIT };
    }
    if (ts.length >= REVIEW_DAY_LIMIT) {
      return { ok: false, scope: 'day', retryAfterSec: Math.max(60, Math.ceil((ts[0] + REVIEW_DAY_MS - t) / 1000)), limit: REVIEW_DAY_LIMIT };
    }
    return { ok: true, remainDay: REVIEW_DAY_LIMIT - ts.length };
  }

  function recordReviewQuota(getFn, setFn, key, nowMs) {
    const t = typeof nowMs === 'number' ? nowMs : Date.now();
    let ts = [];
    try {
      const raw = JSON.parse(getFn(key) || '[]');
      if (Array.isArray(raw)) ts = raw.filter(x => Number.isFinite(x) && x > t - REVIEW_DAY_MS);
    } catch (e) {}
    ts.push(t);
    try { setFn(key, JSON.stringify(ts.slice(-12))); } catch (e) {}
  }

  function formatReviewQuotaMsg(q, en) {
    if (!q || q.ok) return '';
    const mins = Math.max(1, Math.ceil((q.retryAfterSec || 60) / 60));
    if (q.scope === 'day') {
      return en ? 'Daily generation limit reached. Please try again tomorrow.' : '今日生成次数已达上限，明天再试。';
    }
    return en ? ('Generated frequently — try again in about ' + mins + ' min.') : ('生成较频繁，约 ' + mins + ' 分钟后再试。');
  }

  const api = {
    YEAR,
    WEIGHTS,
    MIN_PICKS,
    MAX_PICKS,
    MAX_BONUS,
    MAX_RERELEASES,
    MAX_BLURB,
    CLOSES_AT,
    REVEALS_AT,
    HOME_BANNER_UNTIL,
    ARCHIVE_AT,
    EXTRA_BROWSE_PROGS,
    BONUS_KINDS,
    REVIEW_MIN_FILMS,
    pollWindow,
    phaseOf,
    entryMeta,
    isEligibleProgramme,
    isBrowseProgramme,
    eligibleProgrammes,
    posterBrowseProgrammes,
    classifyCinemaFilm,
    cinemaPools,
    eligibleFilmIds,
    rereleaseFilmIds,
    slotPoints,
    cleanBlurb,
    normalizeItem,
    extractOfficialBallot,
    wilsonLower,
    tally,
    resonance,
    loneWolfBadges,
    ballotSimilarity,
    findTasteTwins,
    createDuelSorter,
    formatTextList,
    buildReviewPayload,
    reviewFingerprint,
    normalizeReview,
    readReviewCache,
    writeReviewCache,
    checkReviewQuota,
    recordReviewQuota,
    formatReviewQuotaMsg
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SparrowAnnualVote = api;
})(typeof self !== 'undefined' ? self : this);
