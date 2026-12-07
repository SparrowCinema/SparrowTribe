/* 由 tools/build-fallback.js 从 shared/taste-compare.js 复制，请改 shared/taste-compare.js 后重新运行。 */
/* 口味对比（Taste Match）与刚散场提醒：零后端、纯本机计算，网站与小程序共用。
   小程序副本 miniprogram/utils/taste-compare.js 由 tools/build-fallback.js 复制，不要直接改小程序那份。
   编码载荷格式（脱敏只读快照，不含私密笔记、座位号与同步码）：
     { v: 1, n: 昵称, t: 看过总数, w: [[filmId, r?, fun?, bore?], ...], q: [wantFilmId, ...] }
   r 为 0–10 星级（0 表示未评分），fun/bore 为 0–5 趣味分（省略或 -1 表示未打分）。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SparrowTasteCompare = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const MAX_WATCHED = 50;
  const MAX_WANT = 15;
  const POST_WINDOW_MS = 4 * 3600 * 1000;

  function utf8Encode(str) {
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        const c2 = str.charCodeAt(++i);
        c = ((c - 0xd800) << 10) + (c2 - 0xdc00) + 0x10000;
      }
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }

  function utf8Decode(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length;) {
      const b0 = bytes[i++];
      if (b0 < 0x80) s += String.fromCharCode(b0);
      else if ((b0 & 0xe0) === 0xc0) s += String.fromCharCode(((b0 & 31) << 6) | (bytes[i++] & 63));
      else if ((b0 & 0xf0) === 0xe0) s += String.fromCharCode(((b0 & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63));
      else {
        const cp = (((b0 & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63)) - 0x10000;
        s += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023));
      }
    }
    return s;
  }

  function b64uEncode(bytes) {
    let r = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const a = bytes[i], b = i + 1 < bytes.length ? bytes[i + 1] : 0, c = i + 2 < bytes.length ? bytes[i + 2] : 0;
      r += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)];
      if (i + 1 < bytes.length) r += B64[((b & 15) << 2) | (c >> 6)];
      if (i + 2 < bytes.length) r += B64[c & 63];
    }
    return r;
  }

  function b64uDecode(str) {
    const clean = String(str || '').replace(/[\s=]+/g, '');
    if (!clean) return null;
    const map = {};
    for (let i = 0; i < B64.length; i++) map[B64[i]] = i;
    const out = [];
    for (let i = 0; i < clean.length; i += 4) {
      const a = map[clean[i]], b = map[clean[i + 1]];
      if (a == null || b == null) return null;
      out.push((a << 2) | (b >> 4));
      if (i + 2 < clean.length) {
        const c = map[clean[i + 2]];
        if (c == null) return null;
        out.push(((b & 15) << 4) | (c >> 2));
        if (i + 3 < clean.length) {
          const d = map[clean[i + 3]];
          if (d == null) return null;
          out.push(((c & 3) << 6) | d);
        }
      }
    }
    return out;
  }

  function validRate(v) {
    const n = Number(v);
    return Number.isFinite(n) && n >= 1 && n <= 10 ? Math.round(n) : 0;
  }

  function validTaste(v) {
    if (v === '' || v == null || v === false) return -1;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 && n <= 5 ? Math.round(n * 2) / 2 : -1;
  }

  function normNick(n) {
    return String(n || '').replace(/[\r\n]/g, ' ').trim().slice(0, 16);
  }

  // 补记观影日期：旧片按上映年份记为 YYYY-01-01，避免把几年前看过的老片算进今年观影结算；当年新片或有明确排片场次时沿用场次/今天
  function quickDate(filmYear, fallbackIso, hasScreening) {
    const fb = String(fallbackIso || '');
    if (hasScreening && /^\d{4}-\d{2}-\d{2}$/.test(fb)) return fb;
    const curY = Number(fb.slice(0, 4)) || new Date().getFullYear();
    const fy = Number(String(filmYear || '').slice(0, 4));
    if (Number.isFinite(fy) && fy >= 1895 && fy < curY) return fy + '-01-01';
    return /^\d{4}-\d{2}-\d{2}$/.test(fb) ? fb : (curY + '-01-01');
  }

  // 把本地 watched / want 结构整理成待编码或待比对的标准化档案
  function buildProfile(watchedMap, wantMap, opts) {
    const o = opts || {};
    const validFilm = typeof o.validFilm === 'function' ? o.validFilm : () => true;
    const rawW = [];
    if (watchedMap && typeof watchedMap === 'object') {
      Object.keys(watchedMap).forEach(id => {
        const rec = watchedMap[id];
        if (!rec || rec.del || !rec.d || !validFilm(id)) return;
        const r = validRate(rec.r);
        const fun = validTaste(rec.fun);
        const bore = validTaste(rec.bore);
        const hasTaste = fun >= 0 && bore >= 0;
        rawW.push({
          id: String(id).slice(0, 80),
          r,
          fun: hasTaste ? fun : -1,
          bore: hasTaste ? bore : -1,
          d: String(rec.d || ''),
          ts: Number(rec.t) || 0
        });
      });
    }
    const total = rawW.length;
    // 优先保留：有星级且有趣味分 > 有星级 > 最近看过
    rawW.sort((a, b) => {
      const pa = (a.r > 0 ? 2 : 0) + (a.fun >= 0 && a.bore >= 0 ? 1 : 0);
      const pb = (b.r > 0 ? 2 : 0) + (b.fun >= 0 && b.bore >= 0 ? 1 : 0);
      if (pb !== pa) return pb - pa;
      if (b.d !== a.d) return b.d > a.d ? 1 : -1;
      return b.ts - a.ts;
    });

    const watchedSet = new Set(rawW.map(x => x.id));
    const rawQ = [];
    if (wantMap && typeof wantMap === 'object') {
      Object.keys(wantMap).forEach(id => {
        const rec = wantMap[id];
        if (!rec || rec.del || watchedSet.has(id) || !validFilm(id)) return;
        const p = rec.p === 1 || rec.p === 3 ? rec.p : 2;
        rawQ.push({ id: String(id).slice(0, 80), p, ts: Number(rec.t) || 0 });
      });
    }
    // 必看优先，其次可看、随缘，同档按最近加入
    rawQ.sort((a, b) => a.p - b.p || b.ts - a.ts);

    return {
      n: normNick(o.nick),
      t: total,
      w: rawW.map(({ id, r, fun, bore }) => ({ id, r, fun, bore })),
      q: rawQ.map(x => x.id)
    };
  }

  // v2 紧凑文本格式：2\n<nick>\n<total>\n<id>[:r[:fun:bore]],...\n<want1>,<want2>...
  // 去掉 JSON 引号与括号开销，50 部片链接控制在 ~1KB 左右，微信内不易截断且可出二维码
  function encodeProfile(profile) {
    const p = profile || {};
    const wList = (Array.isArray(p.w) ? p.w : []).slice(0, MAX_WATCHED);
    const qList = [...new Set((Array.isArray(p.q) ? p.q : []).filter(x => typeof x === 'string' && x && x.length <= 80 && !/[\r\n,:]/.test(x)))].slice(0, MAX_WANT);
    const wTokens = [];
    const seen = new Set();
    wList.forEach(item => {
      if (!item || typeof item.id !== 'string' || !item.id || item.id.length > 80 || /[\r\n,:]/.test(item.id) || seen.has(item.id)) return;
      seen.add(item.id);
      const r = validRate(item.r);
      const fun = validTaste(item.fun);
      const bore = validTaste(item.bore);
      if (fun >= 0 && bore >= 0) wTokens.push(item.id + ':' + r + ':' + fun + ':' + bore);
      else if (r > 0) wTokens.push(item.id + ':' + r);
      else wTokens.push(item.id);
    });
    const total = Math.max(wTokens.length, Number(p.t) || wTokens.length);
    const lines = ['2', normNick(p.n), String(total), wTokens.join(',')];
    if (qList.length) lines.push(qList.join(','));
    return b64uEncode(utf8Encode(lines.join('\n')));
  }

  function decodeProfile(str) {
    try {
      const bytes = b64uDecode(str);
      if (!bytes || !bytes.length) return null;
      const text = utf8Decode(bytes);
      if (text.startsWith('2\n')) {
        const lines = text.split('\n');
        const nick = normNick(lines[1]);
        const rawW = (lines[3] || '').split(',').filter(Boolean);
        const seen = new Set();
        const w = [];
        rawW.slice(0, MAX_WATCHED).forEach(tok => {
          const parts = tok.split(':');
          const id = parts[0];
          if (!id || id.length > 80 || seen.has(id)) return;
          seen.add(id);
          const r = validRate(parts[1]);
          const fun = validTaste(parts[2]);
          const bore = validTaste(parts[3]);
          const hasTaste = fun >= 0 && bore >= 0;
          w.push({ id, r, fun: hasTaste ? fun : -1, bore: hasTaste ? bore : -1 });
        });
        const q = [...new Set((lines[4] || '').split(',').filter(id => id && id.length <= 80 && !seen.has(id)))].slice(0, MAX_WANT);
        const t = Math.max(w.length, Number.isFinite(Number(lines[2])) ? Math.round(Number(lines[2])) : w.length);
        return { n: nick, t, w, q };
      }
      // 兼容 v1 JSON 载荷
      const d = JSON.parse(text);
      if (!d || d.v !== 1 || !Array.isArray(d.w)) return null;
      const seen = new Set();
      const w = [];
      d.w.slice(0, 120).forEach(row => {
        if (!Array.isArray(row) || typeof row[0] !== 'string' || !row[0] || row[0].length > 80) return;
        const id = row[0];
        if (seen.has(id)) return;
        seen.add(id);
        const r = validRate(row[1]);
        const fun = validTaste(row[2]);
        const bore = validTaste(row[3]);
        const hasTaste = fun >= 0 && bore >= 0;
        w.push({ id, r, fun: hasTaste ? fun : -1, bore: hasTaste ? bore : -1 });
      });
      const q = [...new Set((Array.isArray(d.q) ? d.q : []).filter(x => typeof x === 'string' && x && x.length <= 80 && !seen.has(x)))].slice(0, 40);
      const t = Math.max(w.length, Number.isFinite(Number(d.t)) ? Math.round(Number(d.t)) : w.length);
      return { n: normNick(d.n), t, w, q };
    } catch (e) {
      return null;
    }
  }

  function verdictFor(score, confidence) {
    if (score == null) {
      return {
        key: 'none',
        zh: '还没撞到共同看过的片',
        en: 'No overlap yet',
        subZh: '勾出你也看过的片，立刻算出你们的契合度',
        subEn: 'Tick films you have also seen to calculate your match'
      };
    }
    if (confidence === 'watch-only') {
      return {
        key: 'watch',
        zh: '同路观影人',
        en: 'Fellow Moviegoers',
        subZh: '有共同看过的电影，补上星级评分就能算出更准的契合度',
        subEn: 'You share watched films — add star ratings for an exact match score'
      };
    }
    if (score >= 85) {
      return {
        key: 'twin',
        zh: '银幕双生',
        en: 'Cinema Twins',
        subZh: '口味高度同频，你们可以闭眼互相抄片单',
        subEn: 'On the exact same wavelength — trade watchlists with confidence'
      };
    }
    if (score >= 70) {
      return {
        key: 'sync',
        zh: '同频影友',
        en: 'Same Wavelength',
        subZh: '大部分电影想法一致，偶尔也有好玩的小分歧',
        subEn: 'Mostly in sync, with just enough spark to debate after the credits'
      };
    }
    if (score >= 50) {
      return {
        key: 'mix',
        zh: '和而不同',
        en: 'Complementary Tastes',
        subZh: '各有各的审美雷达，散场后最适合喝一杯吵一架',
        subEn: 'Different radars — the best kind of company for post-screening debates'
      };
    }
    return {
      key: 'opp',
      zh: '欢喜冤家',
      en: 'Opposites Attract',
      subZh: '同一部片能看出两种完全不同的世界，反着参考也很准',
      subEn: 'You see totally different films in the same frame — fascinating contrast'
    };
  }

  function compareProfiles(theirs, mine, opts) {
    const o = opts || {};
    const validFilm = typeof o.validFilm === 'function' ? o.validFilm : () => true;
    const T = theirs || { n: '', t: 0, w: [], q: [] };
    const M = mine || { n: '', t: 0, w: [], q: [] };

    const tw = (T.w || []).filter(x => x && validFilm(x.id));
    const mw = (M.w || []).filter(x => x && validFilm(x.id));
    const tMap = new Map(tw.map(x => [x.id, x]));
    const mMap = new Map(mw.map(x => [x.id, x]));

    const common = [];
    tw.forEach(a => {
      const b = mMap.get(a.id);
      if (!b) return;
      const bothRated = a.r > 0 && b.r > 0;
      const bothTaste = a.fun >= 0 && a.bore >= 0 && b.fun >= 0 && b.bore >= 0;
      const diff = bothRated ? Math.abs(a.r - b.r) : null;
      const tasteDist = bothTaste ? Math.hypot(a.fun - b.fun, a.bore - b.bore) : null;
      common.push({
        id: a.id,
        rA: a.r,
        rB: b.r,
        diff,
        avg: bothRated ? (a.r + b.r) / 2 : (a.r || b.r || 0),
        bothRated,
        bothTaste,
        tasteDist,
        funA: a.fun,
        boreA: a.bore,
        funB: b.fun,
        boreB: b.bore
      });
    });

    const ratedCommon = common.filter(x => x.bothRated);
    const tasteCommon = common.filter(x => x.bothTaste);

    let score = null;
    let confidence = 'none';
    let avgDiff = null;

    if (ratedCommon.length >= 2) {
      avgDiff = ratedCommon.reduce((s, x) => s + x.diff, 0) / ratedCommon.length;
      let rateScore = Math.max(0, 100 - avgDiff * 13);
      if (tasteCommon.length >= 2) {
        const avgTD = tasteCommon.reduce((s, x) => s + x.tasteDist, 0) / tasteCommon.length;
        const maxTD = Math.SQRT2 * 5;
        const tasteScore = Math.max(0, (1 - avgTD / maxTD) * 100);
        rateScore = rateScore * 0.75 + tasteScore * 0.25;
      }
      const depthBonus = Math.min(8, Math.floor(Math.log2(common.length + 1) * 2));
      if (ratedCommon.length >= 3 && avgDiff === 0) {
        score = 100;
      } else {
        score = Math.max(12, Math.min(99, Math.round(rateScore + depthBonus - 3)));
      }
      confidence = ratedCommon.length >= 4 ? 'high' : 'medium';
    } else if (ratedCommon.length === 1) {
      avgDiff = ratedCommon[0].diff;
      score = Math.max(30, Math.min(92, Math.round(92 - avgDiff * 10)));
      confidence = 'low';
    } else if (common.length > 0) {
      const denom = Math.max(1, Math.min(tw.length, mw.length));
      score = Math.max(45, Math.min(82, Math.round(45 + (common.length / denom) * 37)));
      confidence = 'watch-only';
    }

    const agreements = ratedCommon
      .filter(x => x.diff <= 1)
      .slice()
      .sort((a, b) => a.diff - b.diff || b.avg - a.avg)
      .slice(0, 6);

    const clashes = ratedCommon
      .filter(x => x.diff >= 2)
      .slice()
      .sort((a, b) => b.diff - a.diff || b.avg - a.avg)
      .slice(0, 6);

    const theirFavesForMe = tw
      .filter(a => !mMap.has(a.id))
      .slice()
      .sort((a, b) => b.r - a.r)
      .slice(0, 12);

    const myFavesForThem = mw
      .filter(b => !tMap.has(b.id) && b.r >= 8)
      .slice()
      .sort((a, b) => b.r - a.r)
      .slice(0, 8);

    const tWants = new Set((T.q || []).filter(id => validFilm(id) && !tMap.has(id) && !mMap.has(id)));
    const sharedWants = (M.q || []).filter(id => tWants.has(id));

    // 新朋友极速勾片候选：按 TA 的高分优先，展示最多 18 部
    const quickPickCandidates = tw
      .slice()
      .sort((a, b) => b.r - a.r)
      .slice(0, 18)
      .map(a => ({ id: a.id, rA: a.r, mine: mMap.get(a.id) || null }));

    const verdict = verdictFor(score, confidence);

    return {
      score,
      confidence,
      avgDiff: avgDiff == null ? null : Math.round(avgDiff * 10) / 10,
      verdict,
      theirsCount: Math.max(tw.length, T.t || 0),
      theirsIncluded: tw.length,
      mineCount: Math.max(mw.length, M.t || 0),
      common,
      ratedCommon,
      tasteCommon,
      agreements,
      clashes,
      theirFavesForMe,
      myFavesForThem,
      sharedWants,
      quickPickCandidates,
      needsQuickPick: mw.length < 3 || common.length === 0
    };
  }

  // 刚散场提醒：从用户已选场次中找出过去 windowMs 内散场、且尚未盖章、未被忽略的场次
  function recentEnded(shows, opts) {
    const o = opts || {};
    const nowMs = o.now == null ? Date.now() : o.now;
    const windowMs = o.windowMs == null ? POST_WINDOW_MS : o.windowMs;
    const key = o.key;
    const span = o.span;
    const isStamped = o.isStamped || (() => false);
    const dismissed = o.dismissed instanceof Set ? o.dismissed : new Set(o.dismissed || []);
    const limit = o.limit == null ? 2 : o.limit;
    if (!Array.isArray(shows) || !key || !span) return [];

    const out = [];
    shows.forEach(s => {
      const k = key(s);
      if (!k || dismissed.has(k)) return;
      const sp = span(s);
      if (!sp || !Number.isFinite(sp[1])) return;
      const endMs = sp[1];
      const agoMs = nowMs - endMs;
      if (agoMs < 0 || agoMs > windowMs) return;
      if (isStamped(s)) return;
      out.push({ show: s, key: k, endMs, agoMin: Math.max(1, Math.round(agoMs / 60000)) });
    });
    out.sort((a, b) => b.endMs - a.endMs);
    return out.slice(0, limit);
  }

  return {
    MAX_WATCHED,
    MAX_WANT,
    POST_WINDOW_MS,
    quickDate,
    buildProfile,
    encodeProfile,
    decodeProfile,
    compareProfiles,
    recentEnded
  };
});
