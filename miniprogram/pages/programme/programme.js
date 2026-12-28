const Scope = require('../../utils/festival-scope.js');
const T = require('../../utils/totop.js');
const U = require('../../utils/util.js');
const I = require('../../utils/i18n.js');
const Library = require('../../utils/library.js');
const Moods = require('../../utils/moods.js'); // 口味标签（shared/moods.js 复制），与网站专题页一致
const t = I.tr;
const app = getApp();
const SM = require('../../utils/share-make.js');
const HT = require('../../utils/hometip.js');
const Stats = require('../../utils/stats.js');
Page({
  data: { i: {}, progState: '', evGroups: [], evN: 0, evOpen: false, juryGroups: [], juryN: 0, jurySub: '', juryOpen: false, venueN: 0, venueSub: '', secNote: null, p: null, films: [], gone: [], goneOpen: undefined, stats: {}, section: "", sections: [], selOpen: false, selRows: [], selQuery: "", selTitle: "", selPlaceholder: "", sectionName: "", sectionN: 0, moods: [], moodChips: [] },
  onLoad(q) { this.setData({ i: I.dict() }); HT.show(this); this.id = SM.fromScene(q, ((app.globalData.data || {}).programmes || []).map(x => x.id)) || 'style-kaleidoscope'; this.off = app.onData(() => this.build()); this.build(); },
  homeTipGo() { HT.home(); },
  homeTipClose() { HT.close(this); },
  clearWait() { if (this._waitT && typeof clearTimeout === 'function') clearTimeout(this._waitT); this._waitT = 0; },
  startWait() {
    if (this._waitT || typeof setTimeout !== 'function') return;
    this._waitT = setTimeout(() => {
      this._waitT = 0;
      if (this.data.progState === 'loading') this.setData({ progState: 'error' });
    }, 15000);
  },
  retryLoad() {
    this.clearWait();
    this.setData({ progState: 'loading' });
    this.startWait();
    if (typeof app.loadRemote === 'function') app.loadRemote();
  },
  toProgrammes() { wx.switchTab({ url: '/pages/programmes/programmes' }); },
  onUnload() { this.clearWait(); if (typeof clearTimeout === 'function') clearTimeout(this._homeTipT); this.off && this.off(); },
  build() {
    const gd = app.globalData || {}, data = gd.data, idx = U.index(data);
    if (this.id && !idx.PG[this.id]) { const hit = Object.keys(idx.PG).find(k => k.startsWith(this.id)); if (hit) this.id = hit; }
    if (this._statted !== this.id && idx.PG[this.id]) { this._statted = this.id; Stats.stat('pv', 'prog'); Stats.stat('prog', this.id); }
    const p = idx.PG[this.id];
    if (!p) {
      const hasCloud = typeof wx !== 'undefined' && !!wx.cloud;
      const waiting = !!this.id && !gd.loadErr && (gd.loading || gd.full === false || (gd.source === 'local' && (!!data.minimal || hasCloud)));
      if (waiting) {
        if (this.data.progState !== 'loading') this.setData({ progState: 'loading' });
        this.startWait();
      } else {
        this.clearWait();
        const st = this.id && gd.loadErr ? 'error' : 'none';
        if (this.data.progState !== st) this.setData({ progState: st });
      }
      return;
    }
    this.clearWait();
    wx.setNavigationBarTitle({ title: p.name });
    this.buildEvents(p);
    const en = I.isEn();
    const shows = Scope.screenings(p,data,idx);
    // 评审团与竞赛名单
    const juryGroups = Array.isArray(p.jury) ? p.jury.map(g => ({
      unit: (en && g.unitEn) || g.unit || '',
      members: (g.members || []).map(m => { const nm = (en && m.nameEn) || m.name || ''; return { ini: nm.charAt(0) || '?', name: nm, president: !!m.president, role: (en && m.roleEn) || m.role || '', bio: (en && m.bioEn) || m.bio || '' }; })
    })).filter(g => g.members.length) : [];
    const juryN = juryGroups.reduce((n, g) => n + g.members.length, 0);
    const jurySub = juryGroups.map(g => g.unit).filter(Boolean).join(' · ');
    // 站内影院与交通入口摘要（完整地图与交通见独立页面 pages/venues/venues）
    const vIds = [...new Set([...shows.map(s => s.v), ...(Array.isArray(p.venues) ? p.venues : [])])];
    const venues = data.venues.filter(v => vIds.includes(v.id));
    const hasAcc = venues.some(v => {
      const hIds = new Set(shows.filter(s => s.v === v.id).map(s => s.h));
      return !!(v.access && v.access.length) || (v.halls || []).some(h => (!hIds.size || hIds.has(h.id)) && h.access && h.access.length);
    });
    const venueSub = [venues.map(v => v.short || v.name).slice(0, 3).join(' · ') + (venues.length > 3 ? '…' : ''), hasAcc ? t('含无障碍影厅') : ''].filter(Boolean).join(' · ');
    // 单元策展导读
    const rawNote = this.data.section && p.sectionNotes && p.sectionNotes[this.data.section];
    const secNote = rawNote ? { title: t(this.data.section), intro: (en && (rawNote.en || rawNote.introEn)) || rawNote.intro || '', curator: (en && (rawNote.curatorEn || rawNote.curator)) || rawNote.curator || '' } : null;
    const groups = f => Library.screeningGroups(f.id, data.films);
    const mk = f => {
      const ids = [f.id, ...groups(f).map(x => x.id)];
      const mine = shows.filter(s => ids.includes(s.id)).sort((x, y) => U.showDate(x) - U.showDate(y)), next = U.localFirst(mine.filter(s => !U.ended(s, idx)), idx), last = mine[mine.length - 1];
      const first = next || last;
      const title = (!I.isEn() && p.filmTitles && p.filmTitles[f.id]) || f.cn;
      return { id: f.id, cn: title, ini: (title || '')[0], version: t(f.version || ''), poster: U.thumb(f), color: (data.reg[f.reg] || {}).c, first: first ? (first.id === f.id ? U.ymd(first) + ' ' + first.t : t('联映场次')) : '',
        at: next ? U.showDate(next).getTime() : Infinity, lastAt: last ? U.showDate(last).getTime() : (U.endedIn(f, p) ? U.relTime(f) : 0), gone: (!!mine.length || U.endedIn(f, p)) && !next };
    };
    const base = Scope.catalogue(p,data,idx,shows);
    const secPool = base.filter(f => !this.data.section || [f, ...groups(f)].some(x => Library.inSection(p, x.id, this.data.section)));
    // 按口味选片：未结束、且片单里已打口味标签的影片够多时显示开关；多选取交集，数字是再选上它后剩下的部数（同网站 js/programmes.js）
    const moodOn = U.progInfo(p, data, idx).status !== 'ended' && Moods.eligible(base), sel = moodOn ? this.data.moods : [];
    const moodChips = moodOn ? Moods.chips(secPool, sel).map(c => ({ tag: c.tag, name: t(c.tag), on: c.on, off: c.disabled, n: c.count })) : [];
    const all = secPool.filter(f => Moods.matches(f, sel)).map(mk);
    // 即将放映（含场次待公布）按下一场先后；已结束按最近一场由近及远（与网站一致）
    const films = all.filter(f => !f.gone).sort((x, y) => (x.at === y.at ? 0 : x.at < y.at ? -1 : 1) || x.cn.localeCompare(y.cn, I.isEn() ? 'en' : 'zh'));
    const gone = all.filter(f => f.gone).sort((x, y) => y.lastAt - x.lastAt || x.cn.localeCompare(y.cn, I.isEn() ? 'en' : 'zh'));
    const st = U.progInfo(p, data, idx).status;
    this.setData({ theme: Library.programmeTheme(p.id), progState: '', studio: Scope.eligible(p), edition: Scope.isEdition(p), family:p.id.replace(/-20\d\d$/,''), juryGroups, juryN, jurySub, venueN: venues.length, venueSub, secNote: secNote && secNote.intro ? secNote : null, sectionName: this.data.section ? t(this.data.section) : t('全部单元'), sectionN: secPool.length, moodChips, sections: [{name:t("全部单元"),value:""},...Array.from(new Set(Object.values(p.sections||{}))).map(n=>({name:t(n),value:n}))], p: Object.assign({}, p, { cover: /^(https?:|\/|$)/.test(p.cover || '') ? p.cover : 'https://sparrowcinema.org/' + p.cover, periodT: t(p.period), status: st, statusText: t(p.ongoing && st === 'live' ? '常设' : { live: '进行中', soon: '即将开始', ended: '已结束' }[st]) }), upN: t(films.length + ' 部'), goneN: t(gone.length + ' 部'), films, gone, goneOpen: this.data.goneOpen === undefined ? !films.length : this.data.goneOpen, stats: { f: base.length, s: shows.length, d: new Set(shows.map(s => U.showIso(s))).size, h: new Set(shows.map(s => s.v + s.h)).size } });
  },
  toggleJury() { this.setData({ juryOpen: !this.data.juryOpen }); },
  openVenues() { wx.navigateTo({ url: '/pages/venues/venues?id=' + this.id }); },
  buildEvents(p) {
    const en = I.isEn(), now = new Date(), today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    const evs = p.events || [];
    const groups = (p.eventKinds || []).map(k => ({
      name: (en && p.kindEn && p.kindEn[k.id]) || k.name,
      items: evs.filter(e => e.kind === k.id).sort((a, b) => String((a.dates || [])[0] || '9').localeCompare(String((b.dates || [])[0] || '9'))).map(e => {
        const o = (en && p.evEn && p.evEn[e.id]) || {}, last = (e.dates || []).slice().sort().pop();
        return { id: e.id, title: o.title || e.title, desc: o.desc || e.desc, lines: (o.lines || e.lines || []).map(l => ({ k: l[0], v: l[1] })), free: !!e.free, ended: !!last && last < today };
      })
    })).filter(g => g.items.length);
    this.setData({ evGroups: groups, evN: evs.length });
  },
  openEvents() { wx.navigateTo({ url: '/pages/events/events?id=' + this.id }); },
  // 单元选择：检索弹层（与网站一致）
  selRowsFor(q) {
    const data = app.globalData.data, idx = U.index(data), p = idx.PG[this.id], sec = (p && p.sections) || {}, cur = this.data.section, m = (q || '').trim().toLocaleLowerCase();
    const films = data.films.filter(f => !f.ev && (idx.progOf(f).id === p.id || sec[f.id])), names = Array.from(new Set(Object.values(sec)));
    const rows = [{ id: '', name: t('全部单元'), sub: t(films.length + ' 部影片'), selected: cur === '' }, ...names.map(n => ({ id: n, name: t(n), sub: t(films.filter(f => Library.inSection(p, f.id, n)).length + ' 部影片'), selected: cur === n }))];
    return rows.filter(x => !m || (x.name + ' ' + x.sub).toLocaleLowerCase().includes(m));
  },
  openSec() { this.setData({ selOpen: true, selQuery: '', selTitle: t('选择单元'), selPlaceholder: t('搜索单元'), selRows: this.selRowsFor('') }); },
  searchSel(e) { this.setData({ selQuery: e.detail.value, selRows: this.selRowsFor(e.detail.value) }); },
  chooseSel(e) { this.setData({ section: e.currentTarget.dataset.id || '', selOpen: false }); this.build(); },
  toggleMood(e) { const d = e.currentTarget.dataset; if (d.off) return; const cur = this.data.moods; this.setData({ moods: cur.indexOf(d.tag) >= 0 ? cur.filter(x => x !== d.tag) : cur.concat([d.tag]) }); this.build(); },
  closeSel() { this.setData({ selOpen: false, selQuery: '' }); },
  stopMove() {},
  subCal() { U.calSub(this.id, I.isEn(), t); },
  copyTicket() {
    const p = this.data.p || {};
    const copy = () => wx.setClipboardData({ data: p.ticketUrl, success: () => wx.showToast({ title: t('购票链接已复制，请在浏览器打开'), icon: 'none' }) });
    if (p.ticketShortLink && typeof wx.navigateToMiniProgram === 'function') {
      wx.navigateToMiniProgram({ shortLink: p.ticketShortLink, fail: err => { if (!/cancel/i.test((err && err.errMsg) || '')) copy(); } });
      return;
    }
    copy();
  },
  // 购票直达（2026-12-05）：院线新片专题 filmTicketShortLink（麻雀映画小程序）。跳不过去（基础库太旧、用户未授权等）时复制短链，发到聊天里点开
  buyDirect() {
    const p = this.data.p || {}, link = p.filmTicketShortLink, app = p.filmTicketApp || '麻雀映画';
    if (!link) return;
    const copy = () => wx.setClipboardData({ data: link, success: () => wx.showModal({ title: t('已复制购票链接'), content: t('发到任意微信聊天（如文件传输助手）后点开，即可进入「' + app + '」小程序购票；也可以在微信里搜索「' + app + '」。'), showCancel: false, confirmText: t('知道了') }) });
    if (typeof wx.navigateToMiniProgram !== 'function') { copy(); return; }
    wx.navigateToMiniProgram({ shortLink: link, fail: err => { if (!/cancel/i.test((err && err.errMsg) || '')) copy(); } });
  },
  previewTicket() { wx.previewImage({urls:["https://sparrowcinema.org/"+this.data.p.ticket]}); },
  toggleGone() { this.setData({ goneOpen: !this.data.goneOpen }); },
  open(e) { wx.navigateTo({ url: '/pages/film/film?id=' + e.currentTarget.dataset.id }); },
  jump(e) {
    const to = e.currentTarget.dataset.to;
    if (to === 'gone' && !this.data.gone.length) { wx.showToast({ title: t('暂无已结束的影片'), icon: 'none' }); return; }
    const go = () => wx.createSelectorQuery().select(to === 'gone' ? '#pg-gone' : '#pg-up').boundingClientRect(r => { if (!r) return; wx.pageScrollTo({ scrollTop: Math.max(0, r.top + (this.scrollTop || 0) - 8), duration: 300 }); }).selectViewport().scrollOffset(s => { this.scrollTop = s.scrollTop; }).exec();
    if (to === 'gone' && !this.data.goneOpen) this.setData({ goneOpen: true }, go); else go();
  },
  onPageScroll(e) { this.scrollTop = e.scrollTop; T.scroll(this, e); },
  toTop() { T.go(); },
  toSchedule() { app.globalData.jumpProg = this.id; wx.switchTab({ url: '/pages/schedule/schedule' }); },
  sharePoster() {
    const p = this.data.p, st = this.data.stats || {}; if (!p) return;
    SM.make(this, { page: 'pages/programme/programme', scene: this.id.slice(0, 32), build: async load => ({
      kind: 'programme', kicker: 'SPARROW FILM PASSPORT · ' + String(p.en || p.kind || 'PROGRAMME').toUpperCase(), title: p.name, en: I.isEn() ? '' : (p.en || ''),
      meta: [[p.periodT || p.period, t(p.city || '')].filter(Boolean).join(' · ')].filter(Boolean),
      stats: st.f != null ? [[st.f, t('部影片')], [st.s, t('场放映')], [st.d, t('个放映日')], [st.h, t('个影厅')]] : [],
      blurb: p.blurb || '', img: await load(p.cover), posters: await Promise.all((this.data.films || []).slice(0, 5).map(x => load(x.poster))),
      qrText: t('长按识别小程序码'), qrSub: t('查看专题片单、排片与活动') }) });
  },
  onShareAppMessage() { Stats.stat('share', 'p'); const p = this.data.p || {}; return { title: p.name, path: '/pages/programme/programme?id=' + this.id }; }
});
