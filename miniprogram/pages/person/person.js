// 导演页（2026-12-12，第三步）：与网站 #person-<人物编号>（js/people.js 的 personPage）同一套内容。
// 人物表随片库清单下发（utils/directors.js），影片页「导演介绍」卡片和「影片信息」里的导演名对上编号后可以点进来；
// 编剧、主演、出镜里的名字是人物表里已有的人时也可以点（2026-12-12），这一页另列这些影片。
const U = require('../../utils/util.js');
const W = require('../../utils/watched.js');
const I = require('../../utils/i18n.js');
const Lib = require('../../utils/library.js');
const MyP = require('../../utils/myposter.js');
const Dirs = require('../../utils/directors.js');
const People = require('../../utils/people.js');
const Stats = require('../../utils/stats.js');
const t = I.tr;
const app = getApp();
const para = s => String(s || '').split(/\n{2,}/).filter(Boolean);

Page({
  data: { i: {}, state: 'loading', cols: 5, name: '', meta: '', alts: '', count: '', items: [], also: [], alsoTitle: '', alsoCount: '', bio: [] },
  onLoad(q) {
    this.id = decodeURIComponent((q && q.id) || '');
    this.setData({ i: I.dict() });
    this.measure();
    this._resize = e => this.measure(e.size); wx.onWindowResize && wx.onWindowResize(this._resize);
    this.offData = app.onData(() => this.build());
    this.offWatch = W.onChange(() => this.build());
    this.build();
    // 人物表随联网数据一起到；旧版云函数或断网时一直等不到，过一会儿改为提示稍后再试
    this._waitT = setTimeout(() => { if (this.data.state === 'loading') this.setData({ state: 'fail' }); }, 15000);
  },
  onUnload() { clearTimeout(this._waitT); this._resize && wx.offWindowResize && wx.offWindowResize(this._resize); this.offData && this.offData(); this.offWatch && this.offWatch(); },
  measure(size) { let v = size; try { if (!v) v = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(); } catch (e) { } this.setData({ cols: Lib.posterColumns(v && v.windowWidth, v && v.windowHeight) }); },
  // 头像取不到时退回名字第一个字，署名一起去掉
  photoError() { this._photoFail = this.data.photo; this.setData({ photo: '' }); },
  build() {
    const data = app.globalData.data, id = this.id;
    if (!data) return;
    if (!Dirs.index(data)) { this.setData({ state: app.globalData.source === 'cloud' ? 'fail' : 'loading' }); return; }
    const p = Dirs.person(id, data);
    if (!p) { wx.setNavigationBarTitle({ title: t('导演') }); this.setData({ state: 'none' }); return; }
    const en = I.isEn(), idx = U.index(data), all = W.all();
    const films = (Dirs.filmMap(data).get(id) || []).slice().sort((a, b) => (+b.y || 0) - (+a.y || 0) || String(a.cn).localeCompare(String(b.cn), en ? 'en' : 'zh'));
    const solo = films.filter(f => Dirs.entries(f, false, data).length === 1 && !f.coDirector);
    const pb = (data.peopleBios && data.peopleBios[id]) || null;
    const life = (pb && pb.life) || (solo.find(f => f.dirLife) || {}).dirLife || '';
    const name = en ? (p.o || p.cn) : p.cn, other = en ? (p.o ? p.cn : '') : (p.o || '');
    const alts = Dirs.alts(p, en);
    const seenOf = f => { const w = all[f.id]; return !!(w && !w.del && w.d); };
    const card = f => {
      const ns = U.nextShowOf(f, data.shows, idx);
      return { id: f.id, cn: f.cn, y: f.y || '', label: f.cn + (f.y ? ' (' + f.y + ')' : ''), poster: MyP.pick(f) || U.thumb(f), seen: seenOf(f),
        next: ns ? t('下一场') + ' ' + ns.d + ' ' + U.wk(ns.d, ns.year) : '' };
    };
    const items = films.map(card);
    // 做编剧、主演、出镜的影片（不含上面已列的执导作品），每部注明担任什么
    const also = (Dirs.creditMap(data).get(id) || []).filter(x => !films.includes(x.f)).sort((a, b) => (+b.f.y || 0) - (+a.f.y || 0) || String(a.f.cn).localeCompare(String(b.f.cn), en ? 'en' : 'zh'));
    const alsoItems = also.map(x => Object.assign(card(x.f), { y: [x.f.y, ...x.roles.map(t)].filter(Boolean).join(' · ') }));
    const alsoRoles = [...new Set(also.flatMap(x => x.roles))];
    const alsoTitle = also.length ? (en ? 'Other credits' : alsoRoles.join('、') + '作品') : '';
    const alsoCount = also.length ? (en ? also.length + (also.length === 1 ? ' FILM' : ' FILMS') : also.length + ' 部') : '';
    const seen = items.filter(x => x.seen).length, upcoming = items.filter(x => x.next).length, n = films.length;
    const count = en ? n + ' ' + (n === 1 ? 'film' : 'films') + ' in the library' + (seen ? ', ' + seen + ' seen' : '') + (upcoming ? ', ' + upcoming + ' screening soon' : '')
      : '片库里有 ' + n + ' 部' + (seen ? '，你看过 ' + seen + ' 部' : '') + (upcoming ? '，' + upcoming + ' 部有排片' : '');
    clearTimeout(this._waitT);
    wx.setNavigationBarTitle({ title: name });
    const ph = p.ph && p.ph.u ? p.ph : null;
    const directBio = pb ? (en ? pb.en : pb.zh) : '';
    if (directBio) this._bio = para(directBio);
    this.setData({ state: 'ok', name, meta: [other, life].filter(Boolean).join(' · '), alts: alts.join(en ? ', ' : '、'), count, items, also: alsoItems, alsoTitle, alsoCount, bio: this._bio || [],
      initial: People.initial(p, en), photo: ph && this._photoFail !== ph.u ? ph.u : '', credit: ph ? People.photoCredit(ph, en) : '' });
    if (this._statted !== id) { this._statted = id; Stats.stat('pv', 'person'); }
    if (!directBio) this.loadBio(id, solo, films, pb);
  },
  // 导演介绍：优先取独立履历库 peopleBios，未收录（或英文版无译文）时回退到单独执导或联合执导影片的 bio，最多看 4 部
  loadBio(id, solo, films, pb) {
    if (this._bioFor === id) return;
    this._bioFor = id;
    const generic = /多位导演的短片合辑|本场为.*合辑|盲盒放映/;
    const cands = solo.length ? solo : (films || []);
    (async () => {
      for (const f0 of cands.slice(0, 4)) {
        let f = f0;
        if (!f.bio) {
          const p = app.ensureDetail && app.ensureDetail(f.id);
          if (p) { try { await p; } catch (e) { } }
          const d = app.globalData.data; f = (d && U.index(d).F[f.id]) || f;
        }
        if (this.id !== id) return;
        if (f.bio && !generic.test(f.bio)) { this._bio = para(f.bio); this.setData({ bio: this._bio }); return; }
      }
      if (pb && pb.zh && this.id === id) { this._bio = para(pb.zh); this.setData({ bio: this._bio }); return; }
      this._bioFor = ''; // 都没取到（如断网）时，下次数据更新再试
    })();
  },
  openFilm(e) { const fid = e.currentTarget.dataset.id; if (!fid) return; const url = '/pages/film/film?id=' + encodeURIComponent(fid); if (getCurrentPages().length >= 8) wx.redirectTo({ url }); else wx.navigateTo({ url }); },
  posterError(e) { const list = e.currentTarget.dataset.list === 'also' ? 'also' : 'items', k = Number(e.currentTarget.dataset.index), it = this.data[list][k]; if (!it) return; const data = app.globalData.data, f = data && U.index(data).F[it.id], full = f ? U.poster(f) : ''; this.setData({ [list + '[' + k + '].poster']: /\/w360\//.test(it.poster) && full && full !== it.poster ? full : '' }); },
  toFilms() { wx.switchTab({ url: '/pages/films/films' }); },
  toSchedule() { wx.switchTab({ url: '/pages/schedule/schedule' }); },
  onShareAppMessage() { Stats.stat('share', 'person'); return { title: (this.data.name ? t('导演') + ' ' + this.data.name + ' · ' : '') + t('麻雀观影护照'), path: '/pages/person/person?id=' + encodeURIComponent(this.id) }; }
});
