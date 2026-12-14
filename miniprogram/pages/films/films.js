const T = require('../../utils/totop.js');
const GN = require('../../utils/glassnav.js');
const TB = require('../../utils/tabbar.js');
const U = require('../../utils/util.js');
const I = require('../../utils/i18n.js');
const plan = require('../../utils/plan.js');
const W = require('../../utils/watched.js');
const Want = require('../../utils/want.js');
const Library = require('../../utils/library.js');
const Stats = require('../../utils/stats.js');
const t = I.tr;
// 多选：reg / len / year / city / mine / pf 是 'all' 或逗号连接的多个值（同一筛选内为「或」）
const sl = Library.list, sh = Library.has;
const summ = (v, all, one, unit) => { const a = sl(v); return !a.length ? all : a.length === 1 ? one(a[0]) : t(a.length + ' ' + (I.isEn() && unit === '家影院' ? '家' : unit)); };
const app = getApp();
const MODES = [['all','全部影片','浏览完整片目'],['want','想看','标记了想看的影片 · 有新场次会标出'],['planned','已加入排片','已保存在个人排片中的影片'],['watched','已看过','收进观影护照的影片'],['unwatched','还没看过','继续探索新的银幕相遇'],['qa','主创映后场','有主创映后活动的影片'],['sub','字幕机','配有字幕机放映场次的影片'],['last','仅剩最后一场','当前仅余最后一场待映的影片'],['wp','全球首映','在本影展举行全球首映的影片'],['fit','可凑空档','与已选排片不冲突的待映影片']];
const modeName = (id, hasPicked) => t(id === 'fit' && hasPicked ? '零冲突凑空档' : ((MODES.find(x => x[0] === id) || [0, id])[1]));
const FOLD_KEY = 'sk-fold-v1';
// 片长分档（与网站一致）
const LEN_BINS = [['s','60 分钟以内',0,60],['m','60–90 分钟',61,90],['l','90–120 分钟',91,120],['xl','120 分钟以上',121,1e9]];
const lenOk = (f, k) => { const a = sl(k); if (!a.length) return true; return a.some(x => { const b = LEN_BINS.find(y => y[0] === x); return !!(b && f.min && f.min >= b[2] && f.min <= b[3]); }); };

/* 片目分组折叠（与网站一致）：
   · 进行中/即将开始的专题：标题右侧圆形折叠按钮（状态记在本机）；组内已放映完的片子收进底部「本专题已放映」小折叠。
   · 整个专题结束后：整组移到最底部「往期专题」，每个专题一张折叠卡片（默认收起），按结束时间由近到远。 */
Page({
  onPageScroll(e) { T.scroll(this, e); GN.scroll(this, e); },
  toTop() { T.go(); },
  data: { reg:'all',len:'all',year:'all',city:'all',mine:'all',q:'',selectorType:'',selectorQuery:'',selectorRows:[],pf: 'all', progs: [], secs: [], past: [], pastN: 0, n: 0 },
  switchLang() { app.switchLang(); },
  onLoad() { try { const TB = require('../../utils/tabbar.js'); if (TB && TB.watch) TB.watch(this, ['selectorType']); } catch (e) { } /* 弹层打开时收起液态玻璃底栏 */
    let f = {}; try { f = wx.getStorageSync(FOLD_KEY) || {}; } catch (e) { }
    this.folds = f; this.pastOpen = {}; this.goneOpen = {};
    this.setData({ i: I.dict(), en: I.isEn() }); wx.setNavigationBarTitle({ title: t('片目') });
    this.off = app.onData(() => this.build());this.offPlan=plan.onChange(()=>this.build());this.offWatched=W.onChange(()=>this.build());this.offWant=Want.onChange(()=>this.build());this.build();
  },
  onUnload() {if(this._io)this._io.disconnect();this.off&&this.off();this.offPlan&&this.offPlan();this.offWatched&&this.offWatched();this.offWant&&this.offWant();},
  onShow() { TB.select(this, 2); Stats.stat('pv', 'films');const mode=app.globalData.jumpLibraryMine;if(mode){app.globalData.jumpLibraryMine='';this.setData({mine:mode,pf:'all',q:''});}try { require('../../utils/locate.js').locate(app.globalData.data, () => this.build()); } catch (e) { } if (mode || TB.stale(this)) this.build(); /* 刚建过就不重建，见 utils/tabbar.js 的 stale */},
  context(data=app.globalData.data,idx=U.index(data)) {
    const overlaps=(a,b)=>{const sa=U.showDate(a,idx),sb=U.showDate(b,idx),da=(idx.F[a.id]&&idx.F[a.id].min)||120,db=(idx.F[b.id]&&idx.F[b.id].min)||120;return sa<sb+db*60000-120000&&sb<sa+da*60000-120000;};
    return Library.indexedContext({films:data.films,shows:data.shows,programmes:data.programmes,picked:plan.get(),watched:W.all(),want:Want.all(),keyOf:U.keyOf,isPast:s=>U.ended(s,idx),overlaps,programme:this.data.pf,city:this.data.city,cityOfShow:s=>idx.VN[s.v]?.city,programmeOf:f=>idx.progOf(f).id,programmeIds:f=>idx.progsOf(f).map(x=>x.p.id),showProgramme:s=>U.progForShow(s,idx).id});
  },

  row(f, data, idx, withNext, pid, ctx) {
    const nx = withNext ? Library.showsOf(f,ctx).filter(s=>!U.ended(s,idx)&&(pid?U.progForShow(s,idx).id===pid:sh(this.data.pf,U.progForShow(s,idx).id))&&sh(this.data.city,idx.VN[s.v]?.city)).sort((a,b)=>U.showDate(a)-U.showDate(b)) : null, nxl = nx && U.localFirst(nx, idx), status=Library.status(f,ctx);
    const wanted=status.wanted,fresh=wanted&&Want.newCount(f.id,Library.showsOf(f,ctx).filter(s=>!U.ended(s,idx)).map(U.keyOf))>0;
    const wTier=wanted?Want.tierOf(f.id):2,wantTag=wTier===1?t('必看'):wTier===3?t('随缘'):t('想看');
    return {wanted,wTier,wantTag,fresh,planned:status.planned,watched:status.watched,event:status.event,lastChance:status.lastChance,id:f.id, cn: f.cn, en: f.en || f.o, dir: f.dir, c: t(f.c), y: f.y, version: t(f.version || ''), db: f.r && f.r[0] != null ? f.r[0] : '—',
      release: f.ended ? t('已下映') : t(f.release || ''), poster: U.thumb(f), color: (data.reg[f.reg] || {}).c, next: nxl ? U.ymd(nxl) + ' ' + nxl.t : '', hit: this.hitOf(f) };
  },
  // 只靠「影展与荣誉」搜到的影片，多一行命中的荣誉（与网站 honorHitHTML 一致）；honors 还没载入时用 getData 首屏带的 fx（年份 + 影展名）
  hitOf(f) {
    const q = this.data.q; if (!q) return '';
    const h = Library.honorHit(f, q); if (!h) return '';
    const i = h.indexOf('｜'); return i >= 0 ? t(h.slice(0, i)) + ' · ' + h.slice(i + 1) : h;
  },
  // 长列表滚到底自动加载（2026-12-06，用户选定，与网站片目一致）：每个列表先给 48 部，「继续显示」进入视野（或点它）再加 48 部；
  // setData 只放已显示的行，大片库时也不会一次塞几千行。筛选、搜索变化时清零（见 build 的 _pageSig）。
  windowRows(rows,key,limit=48) {
    const st=this._pageWindows||(this._pageWindows={}),k=Math.max(1,st[key]||1),shown=k*limit;
    return {rows:rows.slice(0,shown),pager:{key,more:Math.max(0,rows.length-shown),n:rows.length}};
  },
  moreRows(e) {
    const key=typeof e==='string'?e:e&&e.currentTarget&&e.currentTarget.dataset.key;if(!key)return;
    const st=this._pageWindows||(this._pageWindows={});st[key]=Math.max(1,st[key]||1)+1;this.build();
  },
  // 「继续显示」离屏幕底部 400rpx 内就自动加载；同一时刻只处理一次，加载后重新观察（列表还不够长时会接着加载）
  watchMore() {
    if(this._io){this._io.disconnect();this._io=null;}
    if(typeof this.createIntersectionObserver!=='function')return;
    try{
      this._io=this.createIntersectionObserver({observeAll:true});
      this._io.relativeToViewport({bottom:400}).observe('.cat-more',res=>{
        if(!res||!(res.intersectionRatio>0)||this._moreBusy)return;
        const key=res.dataset&&res.dataset.key;if(!key)return;
        this._moreBusy=true;setTimeout(()=>{this._moreBusy=false;},250);this.moreRows(key);
      });
    }catch(e){}
  },
  build() {
    TB.mark(this);
    const sig=[this.data.mine,this.data.pf,this.data.q,this.data.city,this.data.year,this.data.reg,this.data.len].join('|');
    if(sig!==this._pageSig){this._pageSig=sig;this._pageWindows={};}
    const data = app.globalData.data, idx = U.index(data), {mine,pf,q}=this.data,ctx=this.context(data,idx);
    const fest = p => U.isFest(p) ? 0 : 1;
    const base=data.films.filter(Library.catalogueFilm).filter(f=>Library.inProgramme(f,pf,ctx)&&Library.inCity(f,this.data.city,ctx)&&Library.yearMatches(f,this.data.year)&&sh(this.data.reg,f.reg)&&lenOk(f,this.data.len)&&Library.category(f,mine,ctx)&&Library.matches(f,q));
    const byProgramme=new Map(); for(const f of base){const ids=new Set(ctx.programmeIds(f).concat(Library.showsOf(f,ctx).map(ctx.showProgramme)));for(const id of ids){if(!byProgramme.has(id))byProgramme.set(id,[]);byProgramme.get(id).push(f);}}
    const info = {}; data.programmes.forEach(p => { info[p.id] = U.progInfo(p, data, idx); });
    const showsIn = (f, p) => Library.showsOf(f,ctx).filter(s => U.progForShow(s, idx).id === p.id);
    const isLiveIn = (f, p) => { const ss = showsIn(f, p); return ss.some(s => !U.ended(s, idx)) || (!ss.length && !U.endedIn(f, p) && info[p.id].status !== 'ended'); };
    const loc = p => U.localProg(p, data, idx, info[p.id].status) ? 0 : 1; // 定位城市的专题排最前（没有定位时全为 1，保持原顺序）
    const order = data.programmes.slice().sort((a, b) => loc(a) - loc(b) || fest(a) - fest(b));
    const kind = p => t(U.isFest(p) ? '影展' : p.kind || '专题');
    const stack = rows => rows.slice(0, 4).map(r => ({ id: r.id, poster: r.poster, color: r.color, ch: r.cn[0] }));
    const abs = u => !u || /^(https?:|\/)/.test(u) ? u : 'https://sparrowcinema.org/' + u;
    const secs = [], past = [];
    // 收起的专题、「本专题已放映」「往期专题」不把影片行发给页面（片库变大后 setData 体积只跟展开的部分有关），完整行留在 this._rows，展开时再补
    const full = this._rows = { live: {}, gone: {}, past: {} };
    const watchedMap = W.all();
    order.forEach(p => {
      if (!sh(pf, p.id)) return;
      const ms = (byProgramme.get(p.id)||[]).slice(); if (!ms.length) return;
      if (info[p.id].status === 'ended') {
        const rows = ms.sort((a, b) => U.relTime(b) - U.relTime(a)).map(f => this.row(f, data, idx, false, p.id, ctx));
        const end = info[p.id].b || 0;
        const yr = Library.progEndYear ? Library.progEndYear(p, end) : '其他';
        const st = Library.spineStyle ? Library.spineStyle(p.id) : { bg: '#663c58', ink: '#fffaf2' };
        const mDate = /^(\d{4})-(\d{2})/.exec(String(p.end || p.start || ''));
        const meta = mDate ? (mDate[1] + '.' + mDate[2]) : (yr !== '其他' ? yr : kind(p));
        const art = abs(p.cardCover || p.cover) || (rows.find(r => r.poster) || {}).poster || '';
        const hasWatched = rows.some(r => { const w = watchedMap[r.id]; return !!(w && !w.del && w.d); });
        full.past[p.id] = rows;
        past.push({ id: p.id, kind: kind(p), name: p.name, spineName: Library.spineTitle ? Library.spineTitle(p.name) : p.name, meta, sub: t(rows.length + ' 部'), period: p.period || '', n: rows.length, rows: [], stack: stack(rows), open: false, end, year: yr, bg: st.bg, ink: st.ink, art, ch: (p.name || '')[0] || '', hasWatched });
      } else {
        const autoSec = !!q || mine !== 'all';
        const live = ms.filter(f => isLiveIn(f, p)).sort(U.filmOrder(data.shows.filter(s => U.progForShow(s, idx).id === p.id))).map(f => this.row(f, data, idx, true, p.id, ctx));
        const gone = ms.filter(f => !isLiveIn(f, p)).sort((a, b) => U.relTime(b) - U.relTime(a)).map(f => this.row(f, data, idx, false, p.id, ctx));
        const all = live.concat(gone);
        const open = autoSec || this.folds[p.id] !== 0, goneOpen = autoSec || !!this.goneOpen[p.id]; full.live[p.id] = live; full.gone[p.id] = gone;
        const lp=this.windowRows(live,'live:'+p.id),gp=this.windowRows(gone,'gone:'+p.id);
        secs.push({ id: p.id, kind: kind(p), name: p.name, meta: all.length, en: p.en || '', live: open ? lp.rows : [], gone: open && goneOpen ? gp.rows : [], livePager:lp.pager,gonePager:gp.pager,goneN: gone.length, stack: stack(all), open, goneOpen });
      }
    });
    past.sort((a, b) => b.end - a.end);
    // 搜索或「我的」筛选时不用书架：命中的往期影片按专题全部列出（pastList），不藏在没点开的书脊后面
    const listMode = !!q || mine !== 'all';
    const pastList = listMode ? past.map(x => {const w=this.windowRows(full.past[x.id]||[],'past:'+x.id);return { id: x.id, kind: x.kind, name: x.name, period: x.period, n: x.n, stack: x.stack, rows:w.rows,pager:w.pager };}) : [];
    // 选了某个往期专题时自动打开抽屉并选中它；用户手动开合过就以手动为准（换筛选后恢复自动）
    const autoOpen = !listMode && pf !== 'all' && past.length > 0;
    const pastDrawerOpen = !listMode && (this.pastDrawerOpen == null ? autoOpen : !!this.pastDrawerOpen);
    const pastN = past.reduce((n, x) => n + x.n, 0);
    const pastMinis = past.slice(0, 5).map(x => ({ id: x.id, bg: x.bg }));
    const pastAnyWatched = past.some(x => x.hasWatched);
    // 「我看过的」：只留看过的影片（书脊部数、展开的片单都只算看过的），与网站一致
    const seenRow = r => { const w = watchedMap[r.id]; return !!(w && !w.del && w.d); }, seenRows = {};
    const pastPool = this.pastWatchedOnly ? past.filter(x => x.hasWatched).map(x => { const rs = (full.past[x.id] || []).filter(seenRow); seenRows[x.id] = rs; return Object.assign({}, x, { n: rs.length, sub: t(rs.length + ' 部'), stack: stack(rs) }); }) : past;
    const grouped = Library.groupPastByYear ? Library.groupPastByYear(pastPool, x => x.year) : { byYear: false, years: [{ year: 'all', items: pastPool }], batchSize: 12 };
    const pastYearPills = grouped.byYear ? grouped.years.map(g => ({ year: g.year, label: g.year === '其他' ? t('其他') : g.year, cnt: g.items.length })) : [];
    const curYearFilt = grouped.byYear && this.pastYearFilt && grouped.years.some(g => g.year === this.pastYearFilt) ? this.pastYearFilt : '';
    const visYears = curYearFilt ? grouped.years.filter(g => g.year === curYearFilt) : grouped.years;
    const visItems = visYears.flatMap(g => g.items);
    let pickId = this.pastPick || '';
    if (pickId && !visItems.some(x => x.id === pickId)) pickId = '';
    if (!pickId && autoOpen && !this.pastPickNone && visItems.length) pickId = visItems[0].id;
    let pastPanel = null;
    if (pastDrawerOpen && pickId) {
      const hit = visItems.find(x => x.id === pickId);
      if (hit) {
        const hitRows = seenRows[hit.id] || full.past[hit.id] || [];
        const w=this.windowRows(hitRows,'panel:'+hit.id);
        hit.open = true; hit.rows = w.rows;
        pastPanel = { id: hit.id, kind: hit.kind, name: hit.name, meta: t(hit.n + ' 部') + (hit.period ? ' · ' + hit.period : ''), rows: w.rows,pager:w.pager };
      }
    }
    const yrLimits = this.pastYearLimit || {}, yrFolds = this.pastYearFold || {};
    const pastYears = pastDrawerOpen ? visYears.map((g, i) => {
      const hasPick = !!(pickId && g.items.some(x => x.id === pickId));
      const open = !grouped.byYear || !!curYearFilt || hasPick || (yrFolds[g.year] != null ? yrFolds[g.year] === 1 : g.defOpen);
      const lim = yrLimits[g.year] || grouped.batchSize;
      const shown = open ? g.items.slice(0, lim).map(x => Object.assign({}, x, { rows: [], on: x.id === pickId })) : [];
      const rest = Math.max(0, g.items.length - shown.length);
      const filmsCount = g.items.reduce((n, x) => n + x.n, 0);
      return { year: g.year, label: g.year === '其他' ? t('其他') : (I.isEn() ? g.year : g.year + ' 年'), meta: t(g.items.length + ' 个专题') + ' · ' + t(filmsCount + ' 部'), open, items: shown, rest, panel: open && hasPick ? pastPanel : null };
    }) : [];
    const stat = { total: data.films.filter(f => !f.ev).length, live: data.films.filter(f => !f.ev).filter(f => U.nextShowOf(f, Library.showsOf(f,ctx),idx)).length, progs: data.programmes.filter(p => data.films.some(f => idx.progOf(f).id === p.id || ((p.sections || {})[f.id] || (p.members || []).includes(f.id)))).length };
    const hasPicked = !!(ctx.picked && ctx.picked.size);
    const pastGroups=this.windowRows(pastList,'@past',6); // 进行中 / 即将开始的专题全部显示；搜索时命中的往期专题每次 6 个
    this.setData({regName:summ(this.data.reg,t('全部地区'),i=>t((data.reg[i]||{}).n||i),'个地区'),lenName:summ(this.data.len,t('全部片长'),i=>t((LEN_BINS.find(x=>x[0]===i)||[0,i])[1]),'档片长'),yearName:summ(this.data.year,t('全部年份'),i=>t(Library.decadeLabel(i)),'项年份'),cityName:summ(this.data.city,t('全部城市'),i=>t(i),'座城市'),programmeName:summ(pf,t('全部专题'),i=>(idx.PG[i]||{}).name||i,'个专题'),mineName:summ(mine,t(MODES[0][1]),i=>modeName(i,hasPicked),'个分类'),active:pf!=='all'||this.data.city!=='all'||this.data.year!=='all'||this.data.reg!=='all'||this.data.len!=='all'||mine!=='all'||!!q,stat, secs,past, pastN, pastCount: listMode ? 0 : past.length, pastList:pastGroups.rows,pastGroupsPager:pastGroups.pager, pastListN: t(past.length + ' 个专题') + ' · ' + t('命中的往期影片按专题列出'), pastSummary: t(past.length + ' 个专题') + ' · ' + t(pastN + ' 部影片'), pastDrawerOpen, pastMinis, pastByYear: grouped.byYear, pastYears, pastYearPills, pastYearFilt: curYearFilt, pastAnyWatched, pastShowTools: pastYearPills.length > 0 || (past.length >= 6 && pastAnyWatched), pastWatchedOnly: !!this.pastWatchedOnly, pastPick: pickId, n: base.length, regs: Object.keys(data.reg).map(k => ({ k, n: t(data.reg[k].n) })), progs: data.programmes.length > 1 ? data.programmes.map(p=>({id:p.id,name:p.name})) : [] },()=>this.watchMore());
  },
  search(e) {this.pastPickNone = false; this.pastDrawerOpen = null; this.setData({q:e.detail.value});this.build();},
  resetFilters() {this.pastPickNone = false; this.pastDrawerOpen = null; this.setData({mine:'all',pf:'all',city:'all',year:'all',reg:'all',len:'all',q:''});this.build();},
  filterOptions(type,query) {const data=app.globalData.data,ctx=this.context(),idx=U.index(data),q=(query||'').trim().toLocaleLowerCase(),hasPicked=!!(ctx.picked&&ctx.picked.size);
    const yb=data.films.filter(f=>Library.catalogueFilm(f)&&Library.inProgramme(f,this.data.pf,ctx)),ys=[...new Set(yb.map(f=>f.y).filter(Boolean))].sort((a,b)=>b-a);
    const decades=(Library.DECADES||[]).map(([id,name])=>({id,name:t(name),n:yb.filter(f=>Library.yearMatches(f,id)).length,selected:sl(this.data.year).includes(id)})).filter(x=>x.n).map(x=>({id:x.id,name:x.name,sub:t(x.n+' 部影片'),selected:x.selected}));
    const progsOrdered = type === 'programme' ? data.programmes.map(p => ({ p, info: U.progInfo(p, data, idx) })).sort((a, b) => (a.info.status === 'ended' ? 1 : 0) - (b.info.status === 'ended' ? 1 : 0) || (a.info.status === 'ended' ? ((b.info.b || 0) - (a.info.b || 0)) : 0)) : [];
    const rows=type==='region'?[{id:'all',name:t('全部地区'),sub:t(yb.length+' 部影片'),selected:!sl(this.data.reg).length},...Object.keys(data.reg).map(k=>({id:k,name:t(data.reg[k].n),n:yb.filter(f=>f.reg===k).length,selected:sl(this.data.reg).includes(k)})).filter(x=>x.n).map(x=>Object.assign(x,{sub:t(x.n+' 部影片')}))]:type==='length'?[{id:'all',name:t('全部片长'),sub:t(yb.length+' 部影片'),selected:!sl(this.data.len).length},...LEN_BINS.map(([k,n])=>({id:k,name:t(n),sub:t(yb.filter(f=>lenOk(f,k)).length+' 部影片'),selected:sl(this.data.len).includes(k)}))]:type==='year'?[{id:'all',name:t('全部年份'),sub:t(yb.length+' 部影片'),selected:!sl(this.data.year).length},...decades,...ys.map(y=>({id:String(y),name:String(y),sub:t(yb.filter(f=>String(f.y)===String(y)).length+' 部影片'),selected:sl(this.data.year).includes(String(y))}))]:type==='city'?[{id:'all',name:t('全部城市'),sub:t('按已收录场次所在城市筛选'),selected:!sl(this.data.city).length},...[...new Set(data.venues.map(v=>v.city).filter(Boolean))].map(c=>({id:c,name:t(c),sub:t(data.films.filter(f=>!f.ev&&Library.inProgramme(f,this.data.pf,ctx)&&Library.inCity(f,c,ctx)).length+' 部影片'),selected:sl(this.data.city).includes(c)}))]:type==='programme'?[{id:'all',name:t('全部专题'),sub:t('浏览完整片目'),selected:!sl(this.data.pf).length},...progsOrdered.map(({p,info})=>{const ended=info.status==='ended',yr=ended&&Library.progEndYear?Library.progEndYear(p,info.b):'';return {id:p.id,name:p.name,sub:[ended?t('往期')+(yr&&yr!=='其他'?' · '+yr:''):'',t(data.films.filter(f=>!f.ev&&Library.inProgramme(f,p.id,ctx)).length+' 部影片'),t(p.city||'')].filter(Boolean).join(' · '),selected:sl(this.data.pf).includes(p.id)};})]:MODES.map(([id,,sub])=>({id,name:modeName(id,hasPicked),sub:t(sub)+' · '+t(data.films.filter(f=>!f.ev&&Library.inProgramme(f,this.data.pf,ctx)&&Library.category(f,id,ctx)).length+' 部影片'),selected:id==='all'?!sl(this.data.mine).length:sl(this.data.mine).includes(id)}));
    return rows.filter(x=>!q||(x.name+' '+x.sub).toLocaleLowerCase().includes(q));
  },
  openSelector(e) {const type=e.currentTarget.dataset.type;this.setData({selectorType:type,selectorQuery:'',selectorTitle:t(type==='programme'?'选择专题':type==='region'?'选择地区':type==='length'?'选择片长':type==='year'?'选择年份':type==='city'?'选择城市':'我的影片'),selectorPlaceholder:t(type==='programme'?'搜索专题':type==='region'?'搜索地区':type==='length'?'搜索片长':type==='year'?'搜索年份':type==='city'?'搜索城市':'搜索我的分类'),selectorRows:this.filterOptions(type,'')});},
  searchSelector(e) {this.setData({selectorQuery:e.detail.value,selectorRows:this.filterOptions(this.data.selectorType,e.detail.value)});},
  chooseFilter(e) {
    const ty = this.data.selectorType, v = e.currentTarget.dataset.id, key = ty === 'programme' ? 'pf' : ty === 'region' ? 'reg' : ty === 'length' ? 'len' : ty === 'year' ? 'year' : ty === 'city' ? 'city' : 'mine';
    this.pastPickNone = false; this.pastDrawerOpen = null;
    this.setData(Object.assign({ [key]: v === 'all' ? 'all' : Library.toggle(this.data[key], v) }, ty === 'programme' ? { year: 'all' } : {}));
    this.build(); this.setData({ selectorRows: this.filterOptions(ty, this.data.selectorQuery) });
  },
  closeSelector() {this.setData({selectorType:'',selectorQuery:''});},
  stopMove() {},
  toggleSec(e) { const id = e.currentTarget.dataset.id, i = this.data.secs.findIndex(s => s.id === id); if (i < 0) return; const open = !this.data.secs[i].open; this.folds[id] = open ? 1 : 0; try { wx.setStorageSync(FOLD_KEY, this.folds); } catch (er) { } const R = this._rows || { live: {}, gone: {} }, o = { ['secs[' + i + '].open']: open }; if (open) { const w=this.windowRows(R.live[id]||[],'live:'+id);o['secs['+i+'].live']=w.rows;o['secs['+i+'].livePager']=w.pager; if (this.data.secs[i].goneOpen) {const w=this.windowRows(R.gone[id]||[],'gone:'+id);o['secs['+i+'].gone']=w.rows;o['secs['+i+'].gonePager']=w.pager;} } this.setData(o,()=>this.watchMore()); },
  toggleGone(e) { const id = e.currentTarget.dataset.id, i = this.data.secs.findIndex(s => s.id === id); if (i < 0) return; const v = !this.data.secs[i].goneOpen; this.goneOpen[id] = v; const o = { ['secs[' + i + '].goneOpen']: v }; if(v){const w=this.windowRows(((this._rows||{}).gone||{})[id]||[],'gone:'+id);o['secs['+i+'].gone']=w.rows;o['secs['+i+'].gonePager']=w.pager;} this.setData(o,()=>this.watchMore()); },
  togglePastDrawer() { this.pastDrawerOpen = !this.data.pastDrawerOpen; this.build(); },
  togglePast(e) { const id = e.currentTarget.dataset.id; if (this.pastPick === id) { this.pastPick = ''; this.pastPickNone = true; } else { this.pastPick = id; this.pastPickNone = false; } this.build(); },
  closePastPanel() { this.pastPick = ''; this.pastPickNone = true; this.build(); },
  togglePastYear(e) { const yr = e.currentTarget.dataset.year; this.pastYearFold = this.pastYearFold || {}; const g = (this.data.pastYears || []).find(x => x.year === yr); this.pastYearFold[yr] = g && g.open ? 0 : 1; this.build(); },
  setPastYear(e) { this.pastYearFilt = e.currentTarget.dataset.year || ''; this.build(); },
  togglePastWatched() { this.pastWatchedOnly = !this.pastWatchedOnly; this.build(); },
  morePastYear(e) { const yr = e.currentTarget.dataset.year; this.pastYearLimit = this.pastYearLimit || {}; this.pastYearLimit[yr] = (this.pastYearLimit[yr] || Library.PAST_YEAR_BATCH || 12) + 24; this.build(); },
  openProg(e) { wx.navigateTo({ url: '/pages/programme/programme?id=' + e.currentTarget.dataset.id }); },
  setProg(e) { this.setData({ pf: e.currentTarget.dataset.k }); this.build(); },
  open(e) { wx.navigateTo({ url: '/pages/film/film?id=' + e.currentTarget.dataset.id }); },
  onShareAppMessage() { return { title: t('片目 · 麻雀观影护照'), path: '/pages/films/films' }; }
});
