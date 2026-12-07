/* js/taste-compare.js — 口味对比（#taste-compare 与 #taste-compare=<code>）：
   零账号、纯本机计算；支持新朋友打开后 10 秒极速勾片并自动收入本地观影护照。 */

const TC_NICK_KEY = 'sparrow-tc-nick';
let currentTasteCode = '';
let tcQuickExpanded = false;

function tcDefaultNick() {
  try { return localStorage.getItem(TC_NICK_KEY) || ''; } catch (e) { return ''; }
}

function tcLocalProfile(nickOverride) {
  const nick = nickOverride !== undefined ? nickOverride : tcDefaultNick();
  return SparrowTasteCompare.buildProfile(watched, want, {
    nick,
    validFilm: id => !!F[id]
  });
}

function tcShareURL(code) {
  return location.origin + location.pathname + '#taste-compare=' + code;
}

function tcScorePill(label, r, cls) {
  if (!r) return '<span class="tc-pill ' + (cls || '') + '">' + esc(label) + ' ' + tr('未评分') + '</span>';
  return '<span class="tc-pill ' + (cls || '') + '">' + esc(label) + ' <b>' + r + '</b></span>';
}

function tcFilmCardHTML(id, rightHTML, subText) {
  const f = F[id];
  if (!f) return '';
  const img = pst(id);
  return '<li class="tc-row">' +
    '<button type="button" class="tc-film" data-film="' + esc(id) + '">' +
      (img ? '<img class="tc-th" src="' + esc(img) + '" alt="" loading="lazy">' : '<span class="tc-th tc-th-empty" aria-hidden="true"></span>') +
      '<span class="tc-meta"><b>' + esc(f.cn) + editionHTML(f) + '</b>' +
        '<small>' + esc(subText || [f.y, f.dir].filter(Boolean).join(' · ')) + '</small></span>' +
    '</button>' +
    '<div class="tc-right">' + rightHTML + '</div>' +
  '</li>';
}

function tcQuickRowHTML(item, friendLabel) {
  const f = F[item.id];
  if (!f) return '';
  const rec = watched[item.id];
  const on = !!(rec && !rec.del && rec.d);
  const r = on ? (rec.r || 0) : 0;
  const img = pst(item.id);
  const taTag = item.rA ? (friendLabel + ' ' + item.rA + (LANG === 'en' ? '/10' : ' 分')) : (friendLabel + ' ' + tr('看过'));
  return '<li class="tc-qrow' + (on ? ' on' : '') + '">' +
    '<button type="button" class="tc-film" data-film="' + esc(item.id) + '">' +
      (img ? '<img class="tc-th" src="' + esc(img) + '" alt="" loading="lazy">' : '<span class="tc-th tc-th-empty" aria-hidden="true"></span>') +
      '<span class="tc-meta"><b>' + esc(f.cn) + '</b><small>' + esc([f.y, taTag].filter(Boolean).join(' · ')) + '</small></span>' +
    '</button>' +
    '<div class="tc-qact">' +
      (on
        ? starInput('data-tc-rate="' + esc(item.id) + '"', r, tr('给这部电影打分')) +
          '<span class="tc-qscore mono">' + (r ? r : tr('打分')) + '</span>' +
          '<span class="tc-qbadge">✓ ' + tr('已在护照') + '</span>'
        : '<button type="button" class="tc-qbtn" data-tc-watch="' + esc(item.id) + '">+ ' + tr('我也看过') + '</button>') +
    '</div>' +
  '</li>';
}

function tasteCompareSelfHTML() {
  const nick = tcDefaultNick();
  const prof = tcLocalProfile(nick);
  if (!prof.w.length) {
    return '<section class="view gut tc-view">' + subBackHTML() +
      '<div class="page-heading"><div><small>TASTE MATCH</small><h1 class="sec">' + tr('电影口味对比') + '</h1></div></div>' +
      '<div class="empty-plan"><span>✦</span><h3>' + tr('先在护照里盖几枚章') + '</h3>' +
      '<p>' + tr('标记你看过的电影并打个星级，就能生成专属口味对比链接，发给朋友立刻算出契合度。') + '</p>' +
      '<div class="empty-plan-acts"><button type="button" class="primary-button" data-tab="films">' + tr('去片目标记看过') + '</button></div></div></section>';
  }
  const code = SparrowTasteCompare.encodeProfile(prof);
  const url = tcShareURL(code);
  const ratedN = prof.w.filter(x => x.r > 0).length;
  const canShare = !!navigator.share;
  const qr = url.length <= 1800 ? qrSVG(url) : '';
  const capNote = prof.t > SparrowTasteCompare.MAX_WATCHED
    ? '<p class="tc-cap-note">' + (LANG === 'en'
        ? 'You have ' + prof.t + ' watched films; the link carries your top ' + SparrowTasteCompare.MAX_WATCHED + ' rated & recent titles.'
        : '你共看过 ' + prof.t + ' 部，链接已自动优先收入评分过与最近看过的 ' + SparrowTasteCompare.MAX_WATCHED + ' 部。') + '</p>'
    : '';

  return '<section class="view gut tc-view">' + subBackHTML() +
    '<div class="page-heading"><div><small>TASTE MATCH</small><h1 class="sec">' + tr('和朋友比比电影口味') + '</h1></div>' +
      '<button type="button" class="text-button" data-tab="taste-map">' + tr('趣味图谱') + '</button></div>' +
    '<div class="tc-self-card">' +
      '<div class="tc-self-stats">' +
        '<span><b>' + prof.t + '</b><small>' + tr('看过') + '</small></span>' +
        '<span><b>' + ratedN + '</b><small>' + tr('已评分') + '</small></span>' +
        '<span><b>' + prof.q.length + '</b><small>' + tr('想看') + '</small></span>' +
      '</div>' +
      '<label class="tc-nick-row"><span>' + tr('你的昵称') + '</span>' +
        '<input id="tc-nick" type="text" maxlength="16" value="' + esc(nick) + '" placeholder="' + esc(tr('默认匿名，可填昵称（不带护照真名）')) + '"></label>' +
      '<div class="link-row"><input id="tc-url" readonly value="' + esc(url) + '" aria-label="' + esc(tr('口味对比链接')) + '">' +
        '<button type="button" class="primary-button" data-tc-action="copy">' + tr('复制链接') + '</button></div>' +
      (canShare ? '<button type="button" class="text-button share-sys" data-tc-action="share">' + tr('通过手机转发给朋友…') + '</button>' : '') +
      capNote +
      (qr ? '<div class="tc-qr-wrap"><div class="qr-box">' + qr + '</div><p>' + tr('朋友微信扫码或点开链接，即可与自己的护照在本机比对口味。') + '</p></div>' : '') +
    '</div>' +
    '<p class="local-note">' + tr('零账号、纯本机比对：链接仅含片目、星级、趣味分与想看列表，不含私密笔记、票根座位与同步码，数据不上传服务器。') + '</p>' +
  '</section>';
}

function tasteComparePage(code) {
  currentTasteCode = code || '';
  if (!code) {
    main.innerHTML = tasteCompareSelfHTML();
    return;
  }
  const theirs = SparrowTasteCompare.decodeProfile(code);
  if (!theirs || !theirs.w.length) {
    main.innerHTML = '<section class="view gut tc-view">' + subBackHTML() +
      '<h1 class="sec">' + tr('这个口味对比链接无法读取') + '</h1>' +
      '<p>' + tr('链接可能不完整，请让朋友重新复制一份。') + '</p>' +
      '<button type="button" class="primary-button" data-tab="taste-compare">' + tr('生成我的口味对比链接') + '</button></section>';
    return;
  }

  const mine = tcLocalProfile();
  const cmp = SparrowTasteCompare.compareProfiles(theirs, mine, { validFilm: id => !!F[id] });
  const friendName = theirs.n || tr('一位影友');
  const vTitle = LANG === 'en' ? cmp.verdict.en : cmp.verdict.zh;
  const vSub = LANG === 'en' ? cmp.verdict.subEn : cmp.verdict.subZh;
  const scoreTxt = cmp.score == null ? '—' : cmp.score + '%';
  const showQuick = cmp.needsQuickPick || tcQuickExpanded;

  const agreeHTML = cmp.agreements.map(x =>
    tcFilmCardHTML(x.id, tcScorePill(friendName, x.rA, 'ta') + tcScorePill(tr('我'), x.rB, 'me'))
  ).join('');

  const clashHTML = cmp.clashes.map(x =>
    tcFilmCardHTML(x.id,
      tcScorePill(friendName, x.rA, 'ta') + tcScorePill(tr('我'), x.rB, 'me') +
      '<span class="tc-delta">' + (LANG === 'en' ? 'Δ' + x.diff : '差 ' + x.diff + ' 分') + '</span>')
  ).join('');

  const sharedWantsHTML = cmp.sharedWants.map(id => {
    const nextShow = SH.find(s => s.id === id && !isPast(s));
    const sub = nextShow
      ? (LANG === 'en' ? 'Next: ' + nextShow.d + ' ' + nextShow.t : '下一场 ' + nextShow.d + ' ' + wk(nextShow.d, nextShow.year) + ' ' + nextShow.t)
      : '';
    return tcFilmCardHTML(id, '<button type="button" class="secondary-button tc-go-btn" data-film="' + esc(id) + '">' + tr(nextShow ? '看场次' : '看详情') + '</button>', sub);
  }).join('');

  const favesHTML = cmp.theirFavesForMe.map(x => {
    const wanted = isWant(x.id);
    return tcFilmCardHTML(x.id,
      tcScorePill(friendName, x.r, 'ta') +
      '<button type="button" class="tc-want-btn' + (wanted ? ' on' : '') + '" data-tc-want="' + esc(x.id) + '" aria-pressed="' + wanted + '">' +
        (wanted ? '★ ' + tr('已想看') : '☆ ' + tr('想看')) + '</button>');
  }).join('');

  const quickHTML = cmp.quickPickCandidates.length
    ? '<section class="tc-sec tc-quick' + (cmp.needsQuickPick ? ' highlight' : '') + '">' +
        '<div class="tc-sec-h"><div><h3>' + tr(cmp.needsQuickPick ? '10 秒极速勾片 · 立刻算出契合度' : '补勾几部 ' + friendName + ' 看过的片') + '</h3>' +
        '<p>' + tr('点出你也看过的电影（顺手打个星更准）；旧片按上映年份补记，不计入今年结算，可在影片页修改或移出。') + '</p></div>' +
        (!cmp.needsQuickPick ? '<button type="button" class="text-button" data-tc-action="toggle-quick">' + tr(showQuick ? '收起' : '展开') + '</button>' : '') +
        '</div>' +
        (showQuick ? '<ul class="tc-list">' + cmp.quickPickCandidates.map(x => tcQuickRowHTML(x, friendName)).join('') + '</ul>' : '') +
      '</section>'
    : '';

  const sec = (title, sub, body) => body
    ? '<section class="tc-sec"><div class="tc-sec-h"><div><h3>' + esc(title) + '</h3>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div></div><ul class="tc-list">' + body + '</ul></section>'
    : '';

  main.innerHTML = '<section class="view gut tc-view">' + subBackHTML() +
    '<div class="page-heading"><div><small>TASTE MATCH</small><h1 class="sec">' +
      (LANG === 'en' ? esc(friendName) + ' × You' : esc(friendName) + ' × 我 · 口味对比') + '</h1></div>' +
      '<button type="button" class="text-button" data-tab="taste-compare">' + tr('发我的给 TA') + '</button></div>' +
    '<div class="tc-hero">' +
      '<div class="tc-score-ring"><b class="mono">' + scoreTxt + '</b><span>' + tr('口味契合度') + '</span></div>' +
      '<div class="tc-verdict"><h2>' + esc(vTitle) + '</h2><p>' + esc(vSub) + '</p>' +
        (cmp.confidence === 'low' ? '<small class="tc-conf">' + tr('目前只有 1 部共同评分，再多评几部会更准') + '</small>' : '') +
      '</div>' +
      '<div class="tc-kpis">' +
        '<span><b class="mono">' + cmp.common.length + '</b><small>' + tr('共同看过') + '</small></span>' +
        '<span><b class="mono">' + cmp.sharedWants.length + '</b><small>' + tr('共同想看') + '</small></span>' +
        '<span><b class="mono">' + (cmp.avgDiff != null ? cmp.avgDiff : '—') + '</b><small>' + tr('平均分差') + '</small></span>' +
        '<span><b class="mono">' + cmp.theirsCount + '</b><small>' + (LANG === 'en' ? esc(friendName) + ' seen' : esc(friendName) + ' 看过') + '</small></span>' +
      '</div>' +
    '</div>' +
    quickHTML +
    sec(tr('最默契'), tr('两人都打分且分差不超过 1 分的电影'), agreeHTML) +
    sec(tr('最大分歧'), tr('分差 2 分及以上，最适合散场后辩论的片'), clashHTML) +
    sec(tr('共同想看'), tr('你们都标了想看，有排片的话正好约一场'), sharedWantsHTML) +
    sec(LANG === 'en' ? friendName + '\'s picks you haven\'t seen' : friendName + ' 的高分安利（你还没看）', tr('点「想看」直接加入你的想看清单'), favesHTML) +
    '<div class="tc-cta">' +
      '<p>' + tr('想让 ' + friendName + ' 也看看你们的对比结果？') + '</p>' +
      '<button type="button" class="primary-button" data-tab="taste-compare">' + tr('生成我的口味对比链接') + '</button>' +
    '</div>' +
    '<p class="local-note">' + tr('纯本机比对：你的观影记录只保存在当前浏览器，不会上传到任何服务器。') + '</p>' +
  '</section>';
}

document.addEventListener('input', e => {
  if (e.target && e.target.id === 'tc-nick') {
    const val = e.target.value.trim().slice(0, 16);
    try { localStorage.setItem(TC_NICK_KEY, val); } catch (err) {}
    const prof = tcLocalProfile(val);
    const code = SparrowTasteCompare.encodeProfile(prof);
    const url = tcShareURL(code);
    const inp = document.getElementById('tc-url');
    if (inp) inp.value = url;
  }
});

document.addEventListener('click', async e => {
  const act = e.target.closest('[data-tc-action]');
  if (act) {
    const a = act.dataset.tcAction;
    if (a === 'copy') {
      const inp = document.getElementById('tc-url');
      if (!inp) return;
      try { await navigator.clipboard.writeText(inp.value); toast(tr('口味对比链接已复制，发给朋友吧')); }
      catch (err) { inp.focus(); inp.select(); toast(tr('请复制已选中的链接')); }
      stat('share', 'taste_compare');
      return;
    }
    if (a === 'share') {
      const inp = document.getElementById('tc-url');
      if (!inp) return;
      try {
        await navigator.share({
          title: tr('麻雀观影护照 · 电影口味对比'),
          text: tr('来测测我们的电影口味契合度！'),
          url: inp.value
        });
        stat('share', 'taste_compare');
      } catch (err) {}
      return;
    }
    if (a === 'toggle-quick') {
      tcQuickExpanded = !tcQuickExpanded;
      const y = window.scrollY;
      tasteComparePage(currentTasteCode);
      window.scrollTo(0, y);
      return;
    }
  }

  const wBtn = e.target.closest('[data-tc-watch]');
  if (wBtn) {
    const id = wBtn.dataset.tcWatch;
    const f = F[id];
    if (!f) return;
    const rec = watched[id];
    if (rec && !rec.del && rec.d) return; // 已在护照的影片不在对比页直接移出，避免误删
    const g = watchGuess(id);
    const d = SparrowTasteCompare.quickDate(f.y, g.d, !!g.k);
    watched[id] = { d, k: g.k, r: 0, t: Date.now() };
    saveWatched();
    toast(tr('已补记进观影护照 · 顺手打个星更准'));
    if (typeof safeNudge === 'function') safeNudge();
    const y = window.scrollY;
    tasteComparePage(currentTasteCode);
    window.scrollTo(0, y);
    return;
  }

  const rBtn = e.target.closest('[data-tc-rate]');
  if (rBtn) {
    const id = rBtn.dataset.tcRate, v = +rBtn.dataset.v;
    const f = F[id];
    if (!f || !v) return;
    const cur = watched[id];
    const nextR = cur && cur.r === v ? 0 : v;
    if (cur && !cur.del && cur.d) {
      if (Array.isArray(cur.v) && cur.v.length >= 2 && window.SparrowGrowth) {
        const vs = window.SparrowGrowth.views(cur);
        const last = vs[vs.length - 1];
        const res = window.SparrowGrowth.putView(cur, vs.length - 1, Object.assign({}, last, { r: nextR }));
        watched[id] = Object.assign(res.rec || cur, { r: nextR, t: Date.now() });
      } else {
        watched[id] = Object.assign({}, cur, { r: nextR, t: Date.now() });
      }
    } else {
      const g = watchGuess(id);
      const d = SparrowTasteCompare.quickDate(f.y, g.d, !!g.k);
      watched[id] = { d, k: g.k, r: nextR, t: Date.now() };
    }
    saveWatched();
    const y = window.scrollY;
    tasteComparePage(currentTasteCode);
    window.scrollTo(0, y);
    return;
  }

  const wantBtn = e.target.closest('[data-tc-want]');
  if (wantBtn) {
    const id = wantBtn.dataset.tcWant;
    if (!F[id]) return;
    const next = !isWant(id);
    setWant(id, next);
    toast(next ? tr('已加入想看清单') : tr('已取消想看'));
    const y = window.scrollY;
    tasteComparePage(currentTasteCode);
    window.scrollTo(0, y);
    return;
  }
});
