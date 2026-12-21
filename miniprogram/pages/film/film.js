const Taste=require('../../utils/taste.js'),C=require('../../utils/community.js');
const T = require('../../utils/totop.js');
const U = require('../../utils/util.js');
const MyP = require('../../utils/myposter.js');
const artText = s => /^海报 \d+$/.test(s) ? I.tr('海报') + ' ' + s.slice(3) : I.tr(s);
const Premiere = require('../../utils/premiere.js');
const AspectRatio = require('../../utils/aspect-ratio.js');
const Library = require('../../utils/library.js');
const Recommend = require('../../utils/recommend.js');
const P = require('../../utils/people.js');
const Dirs = require('../../utils/directors.js'); // 导演名可点，进导演页（pages/person）；同导演推荐按人物编号
const Moods = require('../../utils/moods.js'); // 口味标签与「你可能还会喜欢」（shared/moods.js 复制），与网站影片页一致
const Notes = require('../../utils/notes.js');
const NI = require('../../utils/note-imgs.js'); // 私密笔记图片：只存本机
const plan = require('../../utils/plan.js');
const W = require('../../utils/watched.js');
const Want = require('../../utils/want.js');
const G = require('../../utils/growth.js');
const I = require('../../utils/i18n.js');
const TKI = require('../../utils/tkimg.js');
const t = I.tr;

// 仅用于影片页展示。路演不一定在映后，不能把放映时间当作交流时间。
function talkRows(shows, en) {
  return shows.filter(s => s.ev || /路演|映后(?:活动|交流|见面会|谈|座谈|分享|互动|对谈)|\broadshow\b|post[- ]screening|\bQ&A\b/i.test(s.note || '')).map(s => ({
    key: s.key,
    screening: [en ? 'Screening' : '放映', s.d, s.t, s.venue, s.hall].filter(Boolean).join(' '),
    detail: s.note,
    pending: /\d{1,2}[:：]\d{2}/.test(s.note) ? '' : (en ? 'Discussion time TBA' : '交流时间待定')
  }));
}

const app = getApp();
const RT = [['豆瓣', 10], ['IMDb', 10], ['烂番茄', 100], ['MTC', 100], ['Letterboxd', 5]];

function honor(x) {
  const i = x.indexOf('｜'); const t = i > 0 ? x.slice(0, i) : ''; const rest = i > 0 ? x.slice(i + 1) : x;
  const m = rest.match(/^(\d{4})\s*(.*)$/); const yr = m ? m[1] : ''; const body = m ? m[2] : rest;
  const parts = body.split(' · ');
  const cls = t === '获奖' ? 'win' : t === '提名' ? 'nom' : /评选|入选/.test(t) ? 'list' : 'sel';
  return { t: I.tr(t || '荣誉'), yr, a: parts[0], b: parts.slice(1).join(' · '), cls };
}

const SM = require('../../utils/share-make.js');
const HT = require('../../utils/hometip.js');
const Stats = require('../../utils/stats.js');
const Fx = require('../../utils/fx.js'); // 盖章小动画
const Remind = require('../../utils/remind.js');
Page({
  onPageScroll(e) { T.scroll(this, e); },
  toTop() { T.go(); },
  data: { i: {}, f: null, filmState: '', open: false, fs: 1, tsShow: false, tsRow: {}, lgShow: false, ntShow: false, ntKb: 0, nt: { text: '', tb: false, rc: false, has: false, encrypted: false, imgs: [] }, ntImgMax: NI.MAX, noteRow: {}, lg: { shows: [], fmt: { cols: [[], []], val: [0, 0] }, stars: [0, 0, 0, 0, 0] } },
  onLoad(q) { this._loaded = 1; this.setData({ i: I.dict() }); HT.show(this); this.id = SM.fromScene(q, ((app.globalData.data || {}).films || []).map(x => x.id)); this.off1 = app.onData(() => this.build()); this.off2 = plan.onChange(() => this.build()); this.off3 = W.onChange(() => this.buildMine()); this.off4 = Notes.onChange(() => this.buildMine()); this.offC=C.subscribe(()=>this.setData({community:C.model(this.id,I.isEn()),tsRow:this.tsRowModel()}));this.build(); },
  loadCommunity(){if(!this.id)return;C.read([this.id]).then(()=>this.setData({community:C.model(this.id,I.isEn()),tsRow:this.tsRowModel(),communityError:false})).catch(()=>this.setData({communityError:true}));},
  withdrawCommunity(){C.withdraw(this.id);},
  clearWait() { if (this._waitT && typeof clearTimeout === 'function') clearTimeout(this._waitT); this._waitT = 0; },
  startWait() {
    if (this._waitT || typeof setTimeout !== 'function') return;
    this._waitT = setTimeout(() => {
      this._waitT = 0;
      if (this.data.filmState === 'loading') this.setData({ filmState: 'error' });
    }, 15000);
  },
  retryLoad() {
    this.clearWait();
    this.setData({ filmState: 'loading' });
    this.startWait();
    if (typeof app.loadRemote === 'function') app.loadRemote();
  },
  toFilms() { wx.switchTab({ url: '/pages/films/films' }); },
  // 我的海报（2026-11-23）：资料里有 2 张以上的图时点大海报选一张，只改本人的影片页、海报墙、观影总账长图和典藏票根默认票面图
  ppOpen() {
    const f = app.globalData.data && U.index(app.globalData.data).F[this.id]; if (!f) return;
    const arts = MyP.artOf(f); if (arts.length < 2) return;
    const cur = MyP.pick(f) || arts[0], labels = arts.map((a, i) => (a === cur ? '✓ ' : '') + artText(MyP.label(f, a) || '海报 ' + (i + 1))).slice(0, 6);
    wx.showActionSheet({ alertText: I.tr('只改你自己看到的：影片页、海报墙、观影总账长图和典藏票根默认票面图'), itemList: labels, success: r => {
      const u = arts[r.tapIndex]; if (!u || u === cur) return;
      MyP.set(f, u); this.setData({ 'f.poster': MyP.pick(f) || U.poster(f) });
      wx.showToast({ title: I.tr(r.tapIndex ? '已换成你选的海报' : '已恢复主海报'), icon: 'none' });
    } });
  },
  toggleGone() { this.setData({ goneOpen: !this.data.goneOpen }); },
  homeTipGo() { HT.home(); },
  homeTipClose() { HT.close(this); },
  onUnload() { this.clearWait(); Fx.leave(this); if (typeof clearTimeout === 'function') clearTimeout(this._homeTipT); this.offC&&this.offC();this.off1 && this.off1(); this.off2 && this.off2(); this.off3 && this.off3(); this.off4 && this.off4(); },
  build() {
    const gd = app.globalData || {}, data = gd.data, idx = U.index(data);
    if (this.id && data.aliases && data.aliases[this.id]) this.id = data.aliases[this.id];
    if (this.id && !idx.F[this.id]) { const hit = Object.keys(idx.F).find(k => k.startsWith(this.id)); if (hit) this.id = hit; } // 扫码 scene 只含 id 前 32 字符
    const isWaiting = () => {
      const hasCloud = typeof wx !== 'undefined' && !!wx.cloud;
      return !!this.id && !gd.loadErr && (gd.loading || gd.full === false || (gd.source === 'local' && (!!data.minimal || hasCloud)));
    };
    const showMissing = () => {
      if (isWaiting()) {
        if (this.data.filmState !== 'loading') this.setData({ filmState: 'loading' });
        this.startWait();
      } else {
        this.clearWait();
        const st = this.id && gd.loadErr ? 'error' : 'none';
        if (this.data.filmState !== st) this.setData({ filmState: st });
      }
    };
    const parts = idx.F[this.id]?.screeningParts;
    if (parts?.length) {
      const id = parts[parts.length - 1];
      if (!idx.F[id]) { showMissing(); return; }
      this.id = id;
    }
    const f = idx.F[this.id];
    if (!f) { showMissing(); return; }
    this.clearWait();
    const dp = app.ensureDetail && app.ensureDetail(this.id); // 长文还没取到时单独取这一部
    if (dp && !this._dlWait) { this._dlWait = 1; this.setData({ detailLoading: true }); dp.then(() => { this._dlWait = 0; this.setData({ detailLoading: false }); }); }
    if (this._loaded && this._commId !== f.id) { this._commId = f.id; this.loadCommunity(); }
    wx.setNavigationBarTitle({ title: f.cn });
    const picked = plan.get(), p = idx.progOf(f);
    const allShows = data.shows.filter(s => s.id === f.id), multi = idx.progsOf(f).length > 1;
    const shows = allShows.filter(s => !U.ended(s, idx)).map(s => {
      const v = U.showView(s, idx, data, picked); const [m, d] = s.d.split('/');
      return Object.assign(v, { progTag: multi ? U.progForShow(s, idx).name : '', m, dd: d, mon: U.year(s.d, s.year) + '.' + m, vid: s.v, sd: s.d, geo: !!U.geoOf(idx.VN[s.v]) });
    });
    // 影片页放映场次筛选：「只看我的」适用所有有待映场次的影片；院线片另可按日期、影院多选筛选（只影响本页显示，与网站一致）
    const sfSt = this.sf || (this.sf = { d: [], v: [], mine: false }), cinema = idx.progsOf(f).some(x => x.p && x.p.kind === '院线') || allShows.some(s => (U.progForShow(s, idx) || {}).kind === '院线');
    const sfDates = [...new Set(shows.map(x => x.sd))], sfVs = [...new Set(shows.map(x => x.vid))], sfCities = new Set(sfVs.map(v => (idx.VN[v] || {}).city));
    const vLabel = id => { const v = idx.VN[id] || {}, n = String(v.short || v.brand || v.name || id).replace(new RegExp('^(' + [v.city, t(v.city || '')].filter(Boolean).join('|') + ')\\s*[·・]?\\s*'), ''); return sfCities.size > 1 && v.city ? t(v.city) + ' · ' + n : n; };
    const sfShow = cinema && (sfDates.length > 1 || sfVs.length > 1);
    const sum = (sel, all, lab, unit) => !sel.length ? t(all) : sel.length === 1 ? lab(sel[0]) : lab(sel[0]) + (I.isEn() ? ' +' + (sel.length - 1) : ' 等 ' + sel.length + ' ' + unit);
    const dLabel = d => d + ' ' + U.wk(d);
    const showsAllN = shows.length, mineN = shows.filter(x => x.picked).length;
    this._sf = { shows: shows.slice(), dates: sfDates, vs: sfVs, dLabel, vLabel, cities: sfCities };
    if (sfShow || sfSt.mine) shows.splice(0, shows.length, ...shows.filter(x => (!sfSt.mine || x.picked) && (!sfShow || ((!sfSt.d.length || sfSt.d.includes(x.sd)) && (!sfSt.v.length || sfSt.v.includes(x.vid))))));
    // 场次折叠（与网站 showFoldHTML 一致）：筛选后仍多于 4 场时只显示前 3 场，其余收进「展开其余 N 场」；展开状态记在 this.shOpen
    const talks = U.qaOf(f) ? [] : talkRows(shows, I.isEn());
    const SH_FOLD = 4, SH_SHOW = 3, shRest = shows.length > SH_FOLD ? shows.slice(SH_SHOW) : [], shLast = shRest[shRest.length - 1];
    const shMore = { fold: shRest.length > 0, open: !!this.shOpen, show: SH_SHOW, txt: I.isEn() ? 'Show ' + shRest.length + ' more screening' + (shRest.length === 1 ? '' : 's') : '展开其余 ' + shRest.length + ' 场',
      lessTxt: I.isEn() ? 'Show only the next ' + SH_SHOW : '只看最近 ' + SH_SHOW + ' 场', span: shLast ? (shRest[0].sd !== shLast.sd ? shRest[0].sd + '–' + shLast.sd : shLast.sd) : '' };
    const sfFiltered = sfShow && (sfSt.d.length + sfSt.v.length > 0), sfActive = sfFiltered || !!sfSt.mine;
    const sfEmpty = showsAllN > 0 && !shows.length ? (sfSt.mine && !mineN ? t('你还没有加入本片的排片') : sfSt.mine ? t('当前筛选下没有你加入的场次') : t('所选日期和影院暂无场次')) : '';
    const sf = { show: sfShow, filtered: sfFiltered, active: sfActive, mine: !!sfSt.mine, mineN, empty: sfEmpty, emptyBtn: sfEmpty ? t(sfSt.mine && !mineN ? '查看全部场次' : '清除筛选') : '', hasD: sfDates.length > 1, hasV: sfVs.length > 1,
      dText: sum(sfSt.d, '全部日期', dLabel, '天'), vText: sum(sfSt.v, '全部影院', vLabel, '家'), dOn: !!sfSt.d.length, vOn: !!sfSt.v.length };
    // 影展内已放映的场次：窄条保留（黑白、无操作按钮）；院线片不显示
    const pastRow = s => {
      const v = idx.VN[s.v] || {}, h = (v.halls || []).find(x => x.id === s.h), nm = (v.short || v.brand || v.name || '').replace(new RegExp('^' + (v.city || '@@') + '\\s*[·・]?\\s*'), '');
      return { key: U.keyOf(s), d: U.year(s.d, s.year)+'.'+s.d.split('/').map(n=>n.padStart(2,'0')).join('.'), t: s.t, place: [v.city, nm, h && (h.short || h.name), U.progForShow(s,idx).name].filter(Boolean).join(' · ') };
    };
    const chronological = (a, b) => U.showDate(a, idx) - U.showDate(b, idx);
    const goneShows = allShows.filter(s => U.ended(s, idx) && U.keepPast(U.progForShow(s, idx))).sort(chronological).map(pastRow);
    const ratings = (f.r || []).map((v, i) => ({
      l: t(RT[i][0]), na: v == null,
      v: v == null ? '—' : i === 2 ? v + '%' : i === 4 ? Number(v).toFixed(1) : i < 2 ? Number(v).toFixed(1) : v,
      pct: v == null ? 0 : Math.min(100, v / RT[i][1] * 100)
    }));
    const credits = [...Premiere.rows(f,I.isEn()), ['导演', f.dir, 'dir'], ['联合导演', f.coDirector, 'co'], [f.writerLabel || '编剧', (f.writers || []).join(' / '), 'writers'], ['原著', t(f.book || '')],
      [(f.genre || []).includes('纪录片') ? '出镜' : '主演', (f.cast || []).join(' / '), 'cast'], ['影片版权', (I.isEn() && f.printSourceEn) || f.printSource], ['类型', (f.genre || []).map(t).join(' / ')], ['原始语言', t(f.language)], ...AspectRatio.rows(f,I.isEn()), ['海报说明', t(f.posterNote || '')]]
      .filter(x => x[1]).map(x => ({ k: t(x[0]), v: x[1], dirs: x[2] === 'dir' || x[2] === 'co' ? Dirs.links(f, x[2] === 'co', data) : x[2] ? Dirs.creditLinks(f, x[2], data) : [] }));
    const all = data.films.filter(Library.catalogueFilm), i = all.indexOf(f);
    const nav = (f.ev ? [null, null] : [all[i - 1], all[i + 1]]).map(x => x ? { id: x.id, cn: x.cn, poster: U.thumb(x) } : null);
    const screeningGroups = Library.screeningGroups(f.id, data.films).map(group => ({
      id: group.id,
      // 未散场的联映场次照常可加入排片（与网站一致），已放映的保留窄条
      up: data.shows.filter(s => s.id === group.id && !U.ended(s, idx)).sort(chronological).map(s => { const v = U.showView(s, idx, data, picked); const [m, d] = s.d.split('/'); return Object.assign(v, { m, dd: d, mon: U.year(s.d, s.year) + '.' + m, vid: s.v, sd: s.d, geo: !!U.geoOf(idx.VN[s.v]) }); }),
      rows: data.shows.filter(s => s.id === group.id && U.ended(s, idx)).sort(chronological).map(pastRow),
      partners: group.screeningParts.filter(id => id !== f.id && idx.F[id]).map(id => ({ id, cn: idx.F[id].cn }))
    }));
    const para = s => String(s || '').split(/\n{2,}/).filter(Boolean);
    // 购票码：影片自带 + 所属各专题的购票码（跨影展影片可有多张，按专题标注）
    const SITE = 'https://sparrowcinema.org/', tks = [], seenTk = {};
    // 提示（2026-12-05）：能跳转时「点击跳转购票 · 也可长按识别小程序码」；微信码「长按识别小程序码购票 · 点击放大」；其他平台照旧「XX扫码购票」
    const hintOf = (pl, lb, h, jump) => { const w = lb || '购票', lead = jump ? '点击跳转' + w + ' · 也可长按识别小程序码' : (!pl || /^微信/.test(pl)) ? '长按识别小程序码' + w + ' · 点击放大' : pl + '扫码' + w; return t([lead, (h || '').replace(/^淘票票扫码购票\s*[·・]?\s*/, '')].filter(Boolean).join(' · ')); };
    // 去重只看文件路径（2026-11-24）：影片自带的码由 getData 拼地址、专题的码在这里拼，换域名期间两边站点前缀可能不同（旧 github.io / 新 sparrowcinema.org），同一张码会显示两次
    const tkKey = u => String(u).replace(/^https?:\/\/[^/]+\/(SparrowTribe\/)?/i, '').replace(/[?#].*$/, '');
    // 点击跳转：shortLink（目标小程序「··· → 复制链接」得到的 #小程序://…）或 appId + path，都没有时点击放大
    const addTk = (url, pl, lb, h, p, sl, jl, ai, ap) => { if (!url || seenTk[tkKey(url)]) return; seenTk[tkKey(url)] = 1; const jump = !!(sl || ai); tks.push({ url, src: '', hint: hintOf(pl, lb, h, jump), label: t(lb || '购票'), prog: p ? p.name : '', jump, shortLink: sl || '', appId: ai || '', path: ap || '', jumpLabel: jump ? t(jl || '去' + (lb || '购票')) : '' }); };
    // 专题已结束 / 影片已下映 / 全部场次已放映后，不再显示购票码（待排片的保留）
    const progEnded = p => !!p && U.progInfo(p, data, idx).status === 'ended';
    // 按专题分开算（与网站 ticketLive 相同）：影展专题里本片在该专题还有未散场场次、或场次未公布时显示，全部放完隐藏，加场后自动恢复；院线专题看本片全部场次
    const tkLive = p => { if (U.endedIn(f, p) || progEnded(p)) return false; const mine = p && p.kind !== '院线' ? allShows.filter(s => (s.p || f.prog) === p.id) : allShows; return !mine.length || mine.some(s => !U.ended(s, idx)); };
    const filmLive = tkLive(idx.progOf(f));
    // 影片自带的码没配跳转时，用所属专题的默认跳转 filmTicketShortLink（如院线新片的码都是麻雀映画小程序）
    const hp = idx.progOf(f) || {}, ownJump = !!(f.ticketShortLink || f.ticketAppId);
    if (filmLive) addTk(U.ticket(f), f.ticketPlatform, f.ticketLabel, f.ticketHint, idx.progOf(f), ownJump ? f.ticketShortLink : hp.filmTicketShortLink, f.ticketJumpLabel, f.ticketAppId, f.ticketPath);
    (f.tickets || []).forEach(x => { const pp = (idx.progsOf(f).find(y => y.p && y.p.id === x.prog) || {}).p; if (pp && x.ticket && tkLive(pp)) addTk(/^https?:|^\//.test(x.ticket) ? x.ticket : SITE + x.ticket, x.ticketPlatform, x.ticketLabel, x.ticketHint, pp, x.ticketShortLink, x.ticketJumpLabel, x.ticketAppId, x.ticketPath); }); // 同一部影片在其他专题另有报名码（与网站 ticketsOf 一致）
    if (!f.ev) idx.progsOf(f).forEach(x => { if (x.p.ticket && tkLive(x.p) && !(f.hideProgTickets || []).includes(x.p.id)) addTk(/^https?:|^\//.test(x.p.ticket) ? x.p.ticket : SITE + x.p.ticket, x.p.ticketPlatform, '', x.p.ticketHint, x.p, x.p.ticketShortLink, x.p.ticketJumpLabel || x.p.ticketLabel, x.p.ticketAppId, x.p.ticketPath); });
    if (tks.length < 2) tks.forEach(x => { x.prog = ''; });
    { const was = {}; (this.data.tickets || []).forEach(x => { if (x.src) was[x.url] = x.src; }); tks.forEach(x => { x.src = was[x.url] || ''; }); }
    this.localTickets(tks);
    this.setData({
      filmState: '',
      tickets: tks,
      f: {
        id: f.id, ev: !!f.ev, ended: !!f.ended, cn: f.cn, cnDb: (!I.isEn() && f.cnDb && f.cnDb !== f.cn) ? f.cnDb : '',warnings:f.warnings||[],contentNote:f.contentNote||t('具体内容尚待核实，不代表没有敏感内容或适合所有年龄。'),sensory:f.contentReview?.sensory==='flashing', en: f.en || f.o, minText: t(f.min ? f.min + ' 分钟' : '片长待定'), release: t(f.release || ''), o: f.o !== f.cn && f.o !== (f.en || f.o) ? f.o : '', y: f.y, c: t(f.c), min: f.min, lang: t(f.language),
        version: t(f.version || ''), genre: (f.genre || []).map(t), dir: f.dir, dirs: Dirs.links(f, false, data), dirO: f.dirO, dirLife: f.dirLife,
        color: (data.reg[f.reg] || {}).c, reg: t((data.reg[f.reg] || {}).n || ''), poster: MyP.pick(f) || U.poster(f), ppN: MyP.artOf(f).length, ticket: U.ticket(f), ticketHint: t([f.ticketPlatform ? f.ticketPlatform + "扫码" + (f.ticketLabel || "购票") : "", (f.ticketHint || "").replace(/^淘票票扫码购票\s*[·・]?\s*/, "")].filter(Boolean).join(" · ")), section: t(f.section || ""), ticketLabel: t(f.ticketLabel || '购票'),
        prog: { id: p.id, name: p.name, kind: t(p.kind) }, progs: Library.featuredProgrammes(idx.progsOf(f),p=>U.progInfo(p,data,idx)).map(x => ({ id: x.p.id, name: x.p.name, kind: t(x.p.kind), section: t(x.sec || '') })), multi: idx.progsOf(f).length > 1, section: t(f.section || ''),
        syn: para(f.syn), bio: para(f.bio), st: para(f.st), long: String(f.syn || '').length > 220, hasDir: !!(f.dir && (f.bio || f.dirO || f.dirLife)), noIntro: !(f.syn || f.bio || f.st || f.editorial || (f.highlights || []).length || (f.honors || []).length), /* 与网站 has.dir / 「影片介绍整理中」一致：空板块不显示标题 */
        ini: (f.dir || '').charAt(0), dirPh: this.dirPhoto(f, data), avs: this.dirAvatars(f, data), highlights: [f.editorial,...(f.highlights || [])].filter(Boolean).map((x, k) => ({ n: String(k + 1).padStart(2, '0'), x })),
        honors: (f.honors || []).map(honor),
        gifts: (f.gifts || []).map((g, k) => ({ k, label: t(g.label || ''), items: (g.items || []).map(t) }))
      },
      talks,
      qa: (q => q ? { label: f.qaStart + ' – ' + f.qaEnd, guest: t(f.qaGuest) } : null)(U.qaOf(f)),
      sfAll: showsAllN, cnt: !allShows.length && screeningGroups.length ? t('联映场次') : !showsAllN && f.ended ? t('已下映') : sf.active && shows.length !== showsAllN ? t(shows.length + ' / ' + showsAllN + ' 场') : t(showsAllN + ' 场'), sf,
      shows, shMore, goneShows, goneN: t(goneShows.length + ' 场'), goneOpen: this.data.goneOpen === undefined ? !showsAllN : this.data.goneOpen, ratings, credits, nav, screeningGroups, splitScreening: !!f.screeningParts?.length, parts: (f.parts || []).map((m, i) => { const en = I.isEn(); const linked = idx.F[f.screeningParts?.[i]]; return { id: linked?.id || '', aspect: AspectRatio.format(linked?.aspectRatio ? linked : m, en).split('\n').join(' / '), n: en ? m.en : m.cn, sub: [en ? m.cn : m.en, m.y, m.min ? m.min + t('分钟') : '', m.c].filter(Boolean).join(' · '), dir: (en && m.dirO) || m.dir || '', dirs: Dirs.partLinks(m, data), src: (en && m.printSourceEn) || m.printSource || '', syn: (en ? m.synEn : m.syn) || '', bio:(en?m.bioEn:m.bio)||'', honors: (m.honors || []).map(honor) }; }), ended: allShows.length > 0 && !showsAllN
    });
    this.buildMine();
    Want.markSeen(this.id, this.wantKeys());
    if (this._statted !== this.id) { this._statted = this.id; Stats.stat('pv', 'film'); Stats.stat('film', this.id); }
    this.setData({ fs: 1 }, () => this.fitHero());
  },
  // 头图：文字较多时逐步缩小字号，使文字区高度不超过海报（上下对齐）
  fitHero() {
    wx.createSelectorQuery().in(this).select('#hero-tt').boundingClientRect().select('#hero-pst').boundingClientRect().exec(r => {
      const t = r && r[0], p = r && r[1]; if (!t || !p) return;
      if (t.height > p.height + 1 && this.data.fs > 0.55) this.setData({ fs: Math.round((this.data.fs - 0.08) * 100) / 100 }, () => this.fitHero());
    });
  },
  // 我的观影：看过 + 五星十分制评分（每颗星 2 分，可半颗）
  // 想看：切换后按当前待映场次记下「已见过」，之后新增的场次在片目标「新场次」
  wantKeys() { const data = app.globalData.data, idx = U.index(data); return data.shows.filter(s => s.id === this.id && !U.ended(s, idx)).map(U.keyOf); },
  toggleWant() { const on = !Want.isOn(this.id); Want.set(this.id, on, this.wantKeys()); if (on) Stats.stat('want', this.id); wx.showToast({ title: on ? t('已加入想看') : t('已移出想看'), icon: 'none' }); if (on) Remind.ask({ kind: 'want', film: this.id }, true); else Remind.cancel({ kind: 'want', film: this.id }); this.buildMine(); },
  setWantTier(e) { const p = +e.currentTarget.dataset.p; Want.setTier(this.id, p, this.wantKeys()); wx.showToast({ title: (I.isEn() ? 'Set to ' : '已设为 ') + Want.tierLabel(p, I.isEn()), icon: 'none' }); this.buildMine(); },
  recWant(e) {
    const id = e.currentTarget.dataset.id; if (!id) return;
    const data = app.globalData.data, idx = U.index(data);
    const on = !Want.isOn(id);
    Want.set(id, on, data.shows.filter(s => s.id === id && !U.ended(s, idx)).map(U.keyOf));
    if (on) Stats.stat('want', id);
    wx.showToast({ title: on ? t('已加入想看') : t('已移出想看'), icon: 'none' });
    this.buildRecs();
  },
  buildRecs() {
    const data = app.globalData.data, idx = U.index(data), f = idx.F[this.id];
    if (!f || f.ev) { this.setData({ likes: [], simMine: '' }); return; }
    // 你可能还会喜欢（原「片单里相似的片」与「看完再看」合并，同网站 js/film-detail.js likeHTML）：
    // 先列本片所在、未结束的影展片单里口味相同的片（最多 4 部），再用看完再看的规则补上同导演、同单元、类型或趣味评分相近的片，一共最多 6 部；没有口味相同的片时补满 4 部
    const simItems = Moods.similar(f, { films: data.films.filter(Library.catalogueFilm), programmes: data.programmes, live: p => U.progInfo(p, data, idx).status !== 'ended', shows: data.shows, isPast: s => U.ended(s, idx), showDate: s => U.showDate(s, idx) }, 4);
    const simIds = simItems.map(it => it.film.id), watched = W.all();
    const sims = simItems.map(it => ({
      id: it.film.id, cn: it.film.cn, poster: U.thumb(it.film), color: (data.reg[it.film.reg] || {}).c,
      why: t('同为') + (I.isEn() ? ' ' : '') + it.moods.map(t).join(' · '),
      slot: it.nextShow ? it.nextShow.d + ' ' + it.nextShow.t : t('场次待公布'),
      lastChance: it.lastChance, seen: !!(watched[it.film.id] && !watched[it.film.id].del && watched[it.film.id].d), wanted: Want.isOn(it.film.id)
    }));
    const overlaps = (a, b) => { const sa = U.showDate(a, idx), sb = U.showDate(b, idx), da = (idx.F[a.id] && idx.F[a.id].min) || 120, db = (idx.F[b.id] && idx.F[b.id].min) || 120; return sa < sb + db * 60000 - 120000 && sb < sa + da * 60000 - 120000; };
    const items = Recommend.forFilm(f, {
      films: data.films.filter(x => Library.catalogueFilm(x) && simIds.indexOf(x.id) < 0), shows: data.shows, programmes: data.programmes, watched, want: Want.all(), picked: plan.get(),
      keyOf: U.keyOf, isPast: s => U.ended(s, idx), showDate: s => U.showDate(s, idx), overlaps, tasteGet: id => C.get(id),
      directorIds: Dirs.index(data) ? x => Dirs.filmIds(x, data) : null // 同导演按人物编号认（不同译名也算），人物表没到时按名字
    }, Math.max(4, sims.length + 2) - sims.length);
    const recs = items.map(it => ({
      id: it.film.id, cn: it.film.cn, poster: U.thumb(it.film), color: (data.reg[it.film.reg] || {}).c,
      why: it.reasons.slice(0, 2).map(t).join(' · '),
      slot: it.nextShow ? it.nextShow.d + ' ' + it.nextShow.t + (it.fitsPlan ? ' ✓' : '') : '',
      lastChance: it.lastChance, seen: it.seen, wanted: Want.isOn(it.film.id)
    }));
    const likes = sims.concat(recs);
    this.setData({ likes, simMine: likes.length ? Moods.of(f).map(t).join(' · ') : '' });
  },
  dyToggle() { this.dyOpen = !this.dyOpen; this.buildMine(); },
  buildMine() {
    const data = app.globalData.data, idx = U.index(data), rec = W.get(this.id), r = rec ? rec.r || 0 : 0, en = I.isEn();
    const vs = rec ? G.views(rec) : [], n = vs.length;
    const fname = id => { const x = G.FMT[id]; return x ? (en ? x.en : x.zh) : ''; };
    const diary = vs.map((v, i) => { const sh = v.k && data.shows.find(x => U.keyOf(x) === v.k), fv = fname(v.f), l1 = sh ? W.vShort(idx.VN[sh.v]) + ' · ' + sh.t : fv;
      return { i, md: v.d.slice(5).replace('-', '.'), y: v.d.slice(0, 4), l1: l1 || (en ? 'Add screening & format' : '补充场次与版本'), l1Nil: !l1, l2: sh && fv ? fv : '', rs: v.r ? String(v.r) : '—', rNil: !v.r,
        tag: n > 1 ? (i === n - 1 ? (en ? 'Latest' : '最近') : i === 0 ? (en ? 'First' : '首刷') : '') : '' }; }).reverse();
    const fold = n > 3, open = !!this.dyOpen, hid = n - 3, shown = fold && !open ? diary.slice(0, 3) : diary;
    const taste = rec ? ['fun','bore'].map(k => ({ key:k, value: Taste.valid(rec[k]) ? rec[k] : null, stars: [1,2,3,4,5].map(n => ({ n, fill: Taste.valid(rec[k]) ? (rec[k] >= n ? 100 : rec[k] >= n - 0.5 ? 50 : 0) : 0 })) })) : ['fun','bore'].map(k => ({ key:k, value:null, stars:[1,2,3,4,5].map(n=>({n,fill:0})) }));
    const note = Notes.get(this.id), imgN = NI.count(this.id);
    const imgTxt = imgN ? (en ? imgN + (imgN > 1 ? ' photos' : ' photo') : imgN + ' 张图片') : '';
    const noteRow = !note ? { text: '', locked: false, badge: imgN ? (en ? 'Local' : '仅本机') : '', imgTxt }
      : note.locked ? { text: '', locked: true, badge: en ? 'Encrypted' : '已加密', imgTxt: '' }
      : { text: note.text.replace(/\s+/g, ' '), locked: false, imgTxt, badge: note.tb || note.rc ? [note.tb ? (en ? 'Ticket' : '票根') : '', note.rc ? (en ? 'Recap' : '总结') : ''].filter(Boolean).join('·') : (note.encrypted ? (en ? 'E2E' : '加密同步') : (en ? 'Local' : '仅本机')) };
    const wantOn = Want.isOn(this.id), wTier = Want.tierOf(this.id);
    this.setData({ community:C.model(this.id,I.isEn()), tsRow:this.tsRowModel(), noteRow, taste, mine: { seen: !!rec, n, r, diary: shown, dyFold: fold, dyOpen: open, dyMoreTxt: open ? (en ? 'Show fewer' : '收起较早的观影') : (en ? 'Show ' + hid + ' earlier' : '展开其余 ' + hid + ' 次'), nTxt: en ? '×' + n : n + ' 次', stars: [1, 2, 3, 4, 5].map(i => Math.max(0, Math.min(2, r - (i - 1) * 2)) * 50),
      want: wantOn, wantTier: wTier, wantK: wTier >= 1 && wTier <= 3 ? wTier - 1 : -1, wantTiers: [1, 2, 3].map(p => ({ p, label: Want.tierLabel(p, en), on: wTier === p })),
      wantTxt: wantOn ? (en ? '★ On my list' : '★ 已想看') : (en ? '☆ Want to see' : '☆ 想看'),
      seenTxt: I.isEn() ? '+ Watched · stamp' : '＋ 看过 · 盖章', scoreTxt: r ? r + '/10' : t('点星打分') } });
    this.buildRecs();
  },
  // 影片页一行摘要（与网页 tasteRowHTML 同规则）；点开为底部弹层 page-container
  tsRowModel(){const rec=W.get(this.id),en=I.isEn(),a=C.get(this.id),v=k=>rec&&Taste.valid(rec[k])?String(rec[k]):'—',seen=!!rec,mine=seen&&(Taste.valid(rec.fun)||Taste.valid(rec.bore));
    const fa=a&&a.funAvg!=null?Number(a.funAvg).toFixed(1):'',ba=a&&a.boreAvg!=null?Number(a.boreAvg).toFixed(1):'',n=a?Math.max(a.funN||0,a.boreN||0):0;
    const comm=!a?'':fa||ba?(en?'Community ':'社区 ')+(fa||'—')+' · '+(ba||'—'):n?(en?n+' ratings':n+' 人评价'):seen?(en?'Be the first to rate':'成为第一个评价的人'):(en?'No ratings yet':'社区暂无评价');
    return {mine,fun:v('fun'),bore:v('bore'),comm};},
  openTaste(){this.setData({tsShow:true,lgShow:false,ntShow:false});if(C.status()==='error')C.flush();this.loadCommunity();},
  ntOpen(){
    const n = Notes.get(this.id);
    if (n && n.locked) {
      wx.showModal({ title: t('云端加密笔记'), content: t('这条笔记由你的独立口令加密。请先在「我的 → 个人档案云端同步」输入笔记口令解锁。'), confirmText: t('去解锁'), success: r => { if (r.confirm) wx.switchTab({ url: '/pages/my/my' }); } });
      return;
    }
    const imgs = NI.list(this.id);
    this.setData({ tsShow: false, lgShow: false, ntShow: true, nt: { text: (n && n.text) || '', tb: !!(n && n.tb), rc: !!(n && n.rc), has: !!((n && n.text) || imgs.length), encrypted: !!Notes.pass(), imgs } });
  },
  // 私密笔记加图片（2026-12-12）：先压缩成长边约 1280 的图放在弹层里，点「保存」才写进本机；不保存直接关掉就不留下
  ntAddImg(){
    const left = NI.MAX - ((this.data.nt && this.data.nt.imgs) || []).length;
    if (left <= 0 || this._ntPicking) return;
    this._ntPicking = true;
    wx.chooseMedia({ count: left, mediaType: ['image'], sizeType: ['compressed'], sourceType: ['album', 'camera'],
      success: r => {
        const files = ((r && r.tempFiles) || []).map(f => f && f.tempFilePath).filter(Boolean).slice(0, left);
        const squeeze = f => new Promise(ok => wx.compressImage({ src: f, quality: 80, compressedWidth: 1280, success: c => ok(c.tempFilePath || f), fail: () => ok(f) }));
        Promise.all(files.map(squeeze)).then(out => {
          this._ntPicking = false;
          if (!this.data.ntShow) return;
          const cur = (this.data.nt && this.data.nt.imgs) || [];
          this.setData({ 'nt.imgs': cur.concat(out).slice(0, NI.MAX) });
        });
      },
      fail: () => { this._ntPicking = false; }
    });
  },
  ntImgView(e){ const imgs = (this.data.nt && this.data.nt.imgs) || [], u = imgs[+e.currentTarget.dataset.k]; if (u) wx.previewImage({ urls: imgs, current: u }); },
  ntImgDel(e){ const imgs = ((this.data.nt && this.data.nt.imgs) || []).slice(); imgs.splice(+e.currentTarget.dataset.k, 1); this.setData({ 'nt.imgs': imgs }); },
  ntInput(e){ this.setData({ 'nt.text': e.detail.value }); },
  // 键盘弹出时弹层整体抬高（2026-12-11）：输入框关掉微信自带的上推和 iOS「完成」条（它不算在键盘高度里，会压住输入框），
  // 改为按键盘实际高度给弹层底部留白，标题、输入框和「保存」都停在键盘上方
  ntKbH(e){ const h = Math.max(0, Math.round((e && e.detail && e.detail.height) || 0)); if (h !== this.data.ntKb) this.setData({ ntKb: h }); },
  ntBlur(){ if (this.data.ntKb) this.setData({ ntKb: 0 }); },
  ntTogTb(e){ this.setData({ 'nt.tb': !!e.detail.value }); },
  ntTogRc(e){ this.setData({ 'nt.rc': !!e.detail.value }); },
  ntSave(){
    const o = this.data.nt || {}, en = I.isEn();
    const im = NI.commit(this.id, o.imgs || []);
    Notes.save(this.id, o.text || '', { tb: !!o.tb, rc: !!o.rc });
    this.setData({ ntShow: false, ntKb: 0 });
    if (im.failed) { wx.showToast({ title: en ? im.failed + ' photo(s) not saved. Phone storage may be full.' : im.failed + ' 张图片没存上，手机空间可能不够了', icon: 'none', duration: 3000 }); return; }
    wx.showToast({ title: (o.text || '').trim() || im.saved ? t('私密笔记已保存') : t('已删除这条笔记'), icon: 'none' });
  },
  ntDel(){
    const nImg = ((this.data.nt && this.data.nt.imgs) || []).length;
    wx.showModal({ title: t('删除这条私密笔记？'), content: nImg ? (I.isEn() ? 'Its photos will be deleted too.' : '笔记里的 ' + nImg + ' 张图片也会一起删除。') : '', confirmColor: '#8e2a22', success: r => { if (!r.confirm) return; NI.clear(this.id); Notes.save(this.id, '', {}); this.setData({ ntShow: false, ntKb: 0 }); wx.showToast({ title: t('已删除这条笔记'), icon: 'none' }); } });
  },
  ntClose(){ if (this.data.ntShow || this.data.ntKb) this.setData({ ntShow: false, ntKb: 0 }); },
  sheetLeave(){this.closeTaste();this.lgClose();this.ntClose();},
  closeTaste(){if(this.data.tsShow)this.setData({tsShow:false});},
  toTasteMap(){this.setData({tsShow:false});wx.navigateTo({url:'/packages/collect/taste-map/taste-map'});},
  tasteRate(e){const rec=W.get(this.id),k=e.currentTarget.dataset.k,n=Number(e.currentTarget.dataset.n);if(rec&&['fun','bore'].includes(k)&&Taste.valid(n))W.set(this.id,Taste.rateForCommunity(rec,k,n));},
  // 多次观影：保存时让顶层字段与各次观影一致（规则在 shared/growth.js setViews）
  saveViews(vs) { const rec = W.get(this.id); if (!rec) return; const o = G.setViews(rec, vs); if (o) W.set(this.id, o); },
  // —— 观影日记：点一行或「再看一次」打开底部编辑弹层（与网页 lgOpen 同规则）——
  lgPast() { const data = app.globalData.data, idx = U.index(data); return data.shows.filter(x => x.id === this.id && U.ended(x, idx)).sort((a, b) => U.showDate(b, idx) - U.showDate(a, idx)); },
  lgLabel(s) { const md = s.d.split('/'), idx = U.index(app.globalData.data); return (+md[0]) + '.' + String(md[1]).padStart(2, '0') + ' ' + s.t + ' · ' + W.vShort(idx.VN[s.v]); },
  lgLink(d, k) { const past = this._past || []; if (k) { const s = past.find(x => U.keyOf(x) === k); if (s && U.showIso(s) === d) return k; } const s = past.find(x => U.showIso(x) === d); return s ? U.keyOf(s) : ''; },
  lgOpen(e) {
    try { this.lgOpen0(e); } catch (err) { console.error('lgOpen', err); wx.showToast({ title: I.isEn() ? 'Could not open' : '暂时无法打开，请重试', icon: 'none' }); }
  },
  lgOpen0(e) {
    const rec = W.get(this.id); if (!rec) return; const vs = G.views(rec), i = e && e.currentTarget.dataset.i !== undefined ? +e.currentTarget.dataset.i : -1;
    this._past = this.lgPast();
    if (i >= 0 && vs[i]) this._lg = { i, isNew: false, d: vs[i].d, k: vs[i].k || '', f: vs[i].f || '', r: vs[i].r || 0 };
    else { const d = W.iso(new Date()); this._lg = { i: -1, isNew: true, d, k: '', f: '', r: 0 }; this._lg.k = this.lgLink(d, ''); }
    this.lgPaint(true);
  },
  lgPaint(show) {
    const o = this._lg; if (!o) return; const en = I.isEn(), past = this._past || [], n = G.views(W.get(this.id)).length, si = past.findIndex(x => U.keyOf(x) === o.k), s = si >= 0 ? past[si] : null;
    const lg = { d: o.d, dShow: o.d.replace(/-/g, '.'), today: W.iso(new Date()), hasPast: past.length > 0, shows: [en ? 'No linked screening' : '不关联场次'].concat(past.map(x => this.lgLabel(x))), showIdx: si + 1,
      at: s ? this.lgLabel(s) : (past.length ? (en ? 'None' : '不关联') : (en ? 'No past screenings' : '本片暂无已放映场次')), atNil: !s, fmt: this.fmtModel(o.f), r: o.r,
      stars: [1, 2, 3, 4, 5].map(k => Math.max(0, Math.min(2, o.r - (k - 1) * 2)) * 50), scoreTxt: o.r ? o.r + '/10' : (en ? '—' : '未评'),
      title: o.isNew ? (en ? 'Log another viewing' : '再看一次') : n > 1 ? (en ? 'Viewing ' + (o.i + 1) : '第 ' + (o.i + 1) + ' 次观影') : (en ? 'Viewing' : '观影记录'),
      delTxt: o.isNew ? '' : n > 1 ? (en ? 'Delete this viewing' : '删除这一次') : (en ? 'Remove from passport' : '移出观影护照') };
    const d = { lg }; if (show) { d.lgShow = true; d.tsShow = false; } this.setData(d);
  },
  lgDate(e) { const o = this._lg, d = e.detail.value; if (!o || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return; o.d = d; o.k = this.lgLink(d, o.k); this.lgPaint(); },
  lgPick(e) { const o = this._lg; if (!o) return; const k = +e.detail.value, s = k > 0 ? (this._past || [])[k - 1] : null; o.k = s ? U.keyOf(s) : ''; if (s) o.d = U.showIso(s); this.lgPaint(); },
  lgRate(e) { const o = this._lg; if (!o) return; const v = +e.currentTarget.dataset.v; o.r = o.r === v ? 0 : v; this.lgPaint(); },
  lgClose() { this._lg = null; if (this.data.lgShow) this.setData({ lgShow: false }); },
  lgSave() {
    const o = this._lg, rec = W.get(this.id); if (!o || !rec) return;
    const res = G.putView(rec, o.isNew ? -1 : o.i, { d: o.d, r: o.r, k: o.k, f: o.f }); if (res.rec) W.set(this.id, res.rec);
    wx.showToast({ title: o.isNew ? (I.isEn() ? 'Viewing logged' : '已记下这一次观影') : (I.isEn() ? 'Saved' : '已保存'), icon: 'none' }); this.lgClose();
  },
  lgDel() {
    const o = this._lg, rec = W.get(this.id); if (!o || !rec) return; const n = G.views(rec).length;
    if (n < 2) { wx.showModal({ title: t('移出观影护照？'), content: t('这部电影的印章和评分会一起删除。'), confirmText: t('移出'), confirmColor: '#8e2a22', success: r => { if (r.confirm) { this.lgClose(); W.remove(this.id); wx.showToast({ title: t('已移出观影护照'), icon: 'none' }); } } }); return; }
    wx.showModal({ title: t('删除这一次观影记录？'), confirmColor: '#8e2a22', success: r => { if (!r.confirm) return; const x = G.dropView(rec, o.i); if (x) W.set(this.id, x); this.lgClose(); } });
  },
  // 放映版本：两列选择器（类型 → 具体版本）
  fmtModel(cur) {
    const en = I.isEn(), pl = G.pickList(cur || ''), gs = G.FORMAT_GROUPS.filter(g => pl.some(x => x.group === g.id)), none = en ? 'Not set' : '未填写';
    const groups = [{ id: '', n: none, items: [{ id: '', n: none }] }].concat(gs.map(g => ({ id: g.id, n: en ? g.en : g.zh, items: pl.filter(x => x.group === g.id).map(x => ({ id: x.id, n: en ? x.en : x.zh })) })));
    this._fm = groups;
    const gi = cur ? Math.max(0, groups.findIndex(g => g.items.some(x => x.id === cur))) : 0, ii = cur && gi ? groups[gi].items.findIndex(x => x.id === cur) : 0;
    return { cols: [groups.map(g => g.n), groups[gi].items.map(x => x.n)], val: [gi, ii], txt: cur ? groups[gi].items[ii].n : none, on: !!cur };
  },
  fmtCol(e) {
    if (e.detail.column !== 0 || !this._fm) return;
    const g = this._fm[e.detail.value]; if (!g) return;
    this.setData({ 'lg.fmt.cols[1]': g.items.map(x => x.n), 'lg.fmt.val': [e.detail.value, 0] });
  },
  setFmt(e) {
    const o = this._lg, v = e.detail.value; if (!o || !this._fm) return;
    const it = (this._fm[v[0]] || { items: [] }).items[v[1]]; o.f = it && it.id ? it.id : ''; this.lgPaint();
  },
  toggleSeen() {
    if (!W.get(this.id)) Stats.stat('watched', this.id);
    if (W.get(this.id)) {
      wx.showModal({ title: t('移出观影护照？'), content: t('这部电影的印章和评分会一起删除。'), confirmText: t('移出'), confirmColor: '#8e2a22', success: r => { if (r.confirm) { W.remove(this.id); wx.showToast({ title: t('已移出观影护照'), icon: 'none' }); } } });
    } else { const data = app.globalData.data; W.set(this.id, W.guess(this.id, data, U.index(data), plan.get())); wx.showToast({ title: t('已盖章 · 加入观影护照'), icon: 'none' }); Fx.play(this, 'stamp', { at: '.mr-stamp' }); }
  },
  rate(e) {
    const v = +e.currentTarget.dataset.v, data = app.globalData.data, old = W.get(this.id), rec = old || W.guess(this.id, data, U.index(data), plan.get());
    const vs = G.views(rec);
    if (old && vs.length > 1) { vs[vs.length - 1].r = vs[vs.length - 1].r === v ? 0 : v; this.saveViews(vs); }
    else W.set(this.id, Object.assign({}, rec, { r: rec.r === v ? 0 : v }));
    if (!old) { wx.showToast({ title: t('已盖章 · 加入观影护照'), icon: 'none' }); Fx.play(this, 'stamp', { at: '.mr-stamp' }); }
  },
  // 「已盖章」：到「我的」展开护照并翻到这部电影印章所在页（my.js ppJump）
  // 「已盖章」：弹出菜单——在护照中查看 / 取消印章（整部移出），不再直接跳转
  stampMenu() {
    wx.showActionSheet({ itemList: [t('在护照中查看印章'), t('查看典藏票根'), t('取消印章 · 移出观影护照')], success: r => {
      if (r.tapIndex === 0) this.toStamp();
      else if (r.tapIndex === 1) wx.navigateTo({ url: '/packages/collect/tickets/tickets?film=' + encodeURIComponent(this.id) });
      else wx.showModal({ title: t('移出观影护照？'), content: t('这部电影的印章和评分会一起删除。'), confirmText: t('移出'), confirmColor: '#8e2a22', success: m => { if (m.confirm) { W.remove(this.id); wx.showToast({ title: t('已移出观影护照'), icon: 'none' }); } } });
    } });
  },
  toStamp() { app.globalData.openPassport = this.id; wx.switchTab({ url: '/pages/my/my' }); },
  toMy() { app.globalData.openPassport = 1; wx.switchTab({ url: '/pages/my/my' }); },
  openMap(e) { const v = app.globalData.data.venues.find(x => x.id === e.currentTarget.dataset.v); if (v) U.openMap(v); },
  toggle(e) { const key = e.currentTarget.dataset.key, film = e.currentTarget.dataset.film || this.id, on = plan.toggle(key); wx.showToast({ title: t(on ? '已加入排片' : '已移出排片'), icon: 'none' }); if (on) Remind.ask({ kind: 'show', key, film }, true); },
  calendar(e) {
    Stats.stat('remind', this.id);
    const data = app.globalData.data, s = data.shows.find(x => U.keyOf(x) === e.currentTarget.dataset.key), idx = U.index(data), f = idx.F[s.id];
    const start = Math.floor(U.showDate(s, idx).getTime() / 1000);
    wx.addPhoneCalendar({
      title: I.isEn() ? f.cn + (f.version ? ' · ' + t(f.version) : '') : `《${f.cn}》${f.version ? ' · ' + f.version : ''}`, startTime: start, endTime: start + U.durationOf(s, idx) * 60,
      location: idx.venueName(s) + ' · ' + idx.hallName(s), description: t('麻雀观影护照'), alarm: true, alarmOffset: 3600,
      success: () => wx.showToast({ title: t('已加入手机日历'), icon: 'none' }),
      fail: (err) => { if (!/cancel/.test(err.errMsg || '')) wx.showToast({ title: t('未能加入日历'), icon: 'none' }); }
    });
  },
  // 点购票码或下面的链接：配了跳转就直接打开购票小程序，否则（或跳转失败）放大预览，预览里同样可以长按识别
  previewTicket(e) {
    const k = (e && e.currentTarget.dataset.k) || 0, x = (this.data.tickets || [])[k], u = x ? (x.src || x.url) : (this.data.f && this.data.f.ticket);
    const prev = () => { if (u) wx.previewImage({ urls: [u], current: u, showmenu: true }); };
    if (x && x.jump && typeof wx.navigateToMiniProgram === 'function') {
      const o = x.shortLink ? { shortLink: x.shortLink } : { appId: x.appId, path: x.path || '' };
      wx.navigateToMiniProgram(Object.assign(o, { fail: err => { if (!/cancel/i.test((err && err.errMsg) || '')) prev(); } }));
      return;
    }
    prev();
  },
  // 购票码换成本地文件，长按「识别小程序码」才认得出（见 utils/tkimg.js）
  localTickets(tks) {
    if (!TKI || typeof TKI.local !== 'function') return;
    (tks || []).forEach((x, i) => TKI.local(x.url).then(f => { const cur = (this.data.tickets || [])[i]; if (f && cur && cur.url === x.url && cur.src !== f) this.setData({ ['tickets[' + i + '].src']: f }); }));
  },
  more() { this.setData({ open: !this.data.open }); },
  openFilm(e) { wx.redirectTo({ url: '/pages/film/film?id=' + e.currentTarget.dataset.id }); },
  // 导演页（2026-12-12）：返回回到本片；在导演页与影片页之间来回点时页面层数接近上限就改为替换当前页
  // 导演介绍卡片的圆形头像（2026-12-12）：一位导演、导演页有照片时显示照片，没有照片显示名字的第一个字；几位导演合拍见 dirAvatars
  dirPhoto(f, data) {
    const es = Dirs.entries(f, false, data);
    const p = es.length === 1 && es[0].id && !f.coDirector ? Dirs.person(es[0].id, data) : null;
    const u = p && p.ph && p.ph.u ? p.ph.u : '';
    return u && u !== this._dirPhFail ? u : '';
  },
  dirPhotoError() { this._dirPhFail = this.data.f && this.data.f.dirPh; this.setData({ 'f.dirPh': '' }); },
  // 几位导演合拍（含联合导演，2026-12-12）：每位一个小圆叠在一起，点哪个进哪位的导演页；超过三位时第三个圆写「+几」，和网站影片页一致
  dirAvatars(f, data) {
    const es = Dirs.entries(f, false, data).concat(Dirs.entries(f, true, data));
    if (es.length < 2) return [];
    const en = I.isEn(), shown = es.length > 3 ? es.slice(0, 2) : es;
    const out = shown.map(e => { const p = e.id ? Dirs.person(e.id, data) : null;
      return { id: e.id || '', ini: p ? P.initial(p, en) : String(e.name || '').charAt(0), ph: p && p.ph && p.ph.u ? p.ph.u : '' }; });
    if (es.length > shown.length) out.push({ id: '', ini: '+' + (es.length - shown.length), ph: '', more: true });
    return out;
  },
  dirAvError(e) { const i = +e.currentTarget.dataset.i; if (this.data.f && this.data.f.avs && this.data.f.avs[i]) this.setData({ ['f.avs[' + i + '].ph']: '' }); },
  openPerson(e) { const id = e.currentTarget.dataset.id; if (!id) return; const url = '/pages/person/person?id=' + encodeURIComponent(id); if (getCurrentPages().length >= 8) wx.redirectTo({ url }); else wx.navigateTo({ url }); },
  openProg(e) { wx.navigateTo({ url: '/pages/programme/programme?id=' + ((e && e.currentTarget.dataset.id) || this.data.f.prog.id) }); },
  toSchedule() { wx.switchTab({ url: '/pages/schedule/schedule' }); },
  seeDay(e) { app.globalData.jumpDay = e.currentTarget.dataset.d; wx.switchTab({ url: '/pages/schedule/schedule' }); },
  // 收起后若按钮已在屏幕上方，滚回按钮附近
  shToggle() { this.shOpen = !this.shOpen; this.setData({ 'shMore.open': this.shOpen }, () => { if (this.shOpen) return; wx.createSelectorQuery().in(this).select('#sh-more').boundingClientRect().selectViewport().scrollOffset().exec(r => { const b = r && r[0], v = r && r[1]; if (b && v && b.top < 0) wx.pageScrollTo({ scrollTop: Math.max(0, v.scrollTop + b.top - 240), duration: 200 }); }); }); },
  toggleMine() { const st = this.sf || (this.sf = { d: [], v: [], mine: false }); if (!st.mine && !(this.data.sf && this.data.sf.mineN)) return; /* 本片一场都没加入时置灰，点了不动 */ st.mine = !st.mine; this.build(); },
  sfTap(e) { const st = this.sf || (this.sf = { d: [], v: [], mine: false }); st.d = []; st.v = []; st.mine = false; this.build(); },
  sfRows(type, q) { const x = this._sf; if (!x) return []; const st = this.sf || { d: [], v: [], mine: false }, all = x.shows;
    const rows = type === 'date' ? [{ id: 'all', name: t('全部日期'), sub: t(all.length + ' 场'), selected: !st.d.length }, ...x.dates.map(d => { const xs = all.filter(s => s.sd === d); return { id: d, name: x.dLabel(d), sub: t(xs.length + ' 场') + ' · ' + xs.map(s => s.t || '').join(' '), selected: st.d.includes(d) }; })]
      : [{ id: 'all', name: t('全部影院'), sub: t(all.length + ' 场'), selected: !st.v.length }, ...x.vs.map(v => { const xs = all.filter(s => s.vid === v); return { id: v, name: x.vLabel(v), sub: t(xs.length + ' 场'), selected: st.v.includes(v) }; })];
    const m = String(q || '').trim().toLowerCase(); return m ? rows.filter(r => (r.name + ' ' + r.sub).toLowerCase().includes(m)) : rows; },
  sfOpen(e) { const type = e.currentTarget.dataset.type; this.setData({ sfSel: type, sfQ: '', sfTitle: t(type === 'date' ? '选择放映日期' : '选择影院'), sfPh: t(type === 'date' ? '搜索日期' : '搜索影院或城市'), sfRowsV: this.sfRows(type, '') }); },
  sfSearch(e) { this.setData({ sfQ: e.detail.value, sfRowsV: this.sfRows(this.data.sfSel, e.detail.value) }); },
  sfPick(e) { const id = e.currentTarget.dataset.id, st = this.sf || (this.sf = { d: [], v: [], mine: false }), k = this.data.sfSel === 'date' ? 'd' : 'v'; if (id === 'all') st[k] = []; else { const i = st[k].indexOf(id); if (i >= 0) st[k].splice(i, 1); else st[k].push(id); } this.setData({ sfRowsV: this.sfRows(this.data.sfSel, this.data.sfQ) }); },
  sfClose() { this.setData({ sfSel: '' }); this.build(); },
  sfStop() {},
  sharePoster() {
    const data = app.globalData.data, idx = U.index(data), f = idx.F[this.id]; if (!f) return;
    const p = idx.progOf(f), up = data.shows.filter(s => s.id === f.id && !U.ended(s, idx)).sort((a, b) => U.showDate(a, idx) - U.showDate(b, idx)).slice(0, 3);
    SM.make(this, { page: 'pages/film/film', scene: f.id.slice(0, 32), build: async load => ({
      kind: 'film', kicker: 'SPARROW FILM PASSPORT · ' + String(p.en || 'FILM').toUpperCase(), title: f.cn, tag: t(f.version || ''), en: f.en || f.o || '',
      meta: [f.dir ? t('导演') + ' ' + f.dir : '', [f.y, t(f.c || ''), f.min && !f.minTbd ? t(f.min + ' 分钟') : ''].filter(Boolean).join(' · '), p.name].filter(Boolean),
      lines: up.map(s => ({ when: U.ymd(s) + ' ' + s.t, where: idx.venueName(s) + ' · ' + idx.hallName(s) })),
      img: await load(U.poster(f)), qrText: t('长按识别小程序码'), qrSub: t('查看影片详情、场次与购票') }) });
  },
  onShareAppMessage() { Stats.stat('share', 'f'); const f = this.data.f || {}; return { title: (I.isEn() ? f.cn + (f.version ? ' ' + f.version : '') : `《${f.cn}》${f.version ? f.version : ''}`) + ' · ' + t('麻雀观影护照'), path: '/pages/film/film?id=' + this.id, imageUrl: f.poster || undefined }; },
  onShareTimeline() { const f = this.data.f || {}; return { title: (I.isEn() ? f.cn : `《${f.cn}》`) + ' · ' + t('麻雀观影护照'), query: 'id=' + this.id }; }
});
