/* js/core.js — 数据全局变量与通用工具：影片 / 影院 / 场次索引、城市筛选、专题状态、海报与缩略图、转义与格式化、品牌。
   网站脚本按功能拆成 js/*.js，按 index.html 里的顺序加载；部署时 tools/build-assets.js 按同样顺序合并成一个 app.js。 */
// 地图图钉：iconoir map-pin（MIT），跟随文字颜色
const ICON_PIN='<svg class="ic-pin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10C20 14.4183 12 22 12 22C12 22 4 14.4183 4 10C4 5.58172 7.58172 2 12 2C16.4183 2 20 5.58172 20 10Z"/><path d="M12 11C12.5523 11 13 10.5523 13 10C13 9.44772 12.5523 9 12 9C11.4477 9 11 9.44772 11 10C11 10.5523 11.4477 11 12 11Z" fill="currentColor"/></svg>';
const REG = {cn:{n:"华语",c:"var(--oxblood)"},eu:{n:"欧洲",c:"var(--teal)"},us:{n:"美国",c:"var(--ochre)"},as:{n:"亚洲",c:"var(--olive)"},me:{n:"非洲",c:"#6d4c6f"},la:{n:"拉美",c:"#8a6350"}};
/* 影片、影院、专题与排片数据在 data/ 目录：data/catalog.json（专题与影院）+ data/programmes/<专题id>.json（片目与排片）。新增影展只需新增一个专题文件并在 catalog 中登记。 */
let FILMS=[], VENUES=[], PROGRAMMES=[], SH=[], VN={}, F={}, PG={}, days=[];
/* 只在个别页面用到的共用脚本（趣味图谱、分享海报、识票、签名描摹）不在首屏加载，进入对应功能时再加载（2026-11-25） */
const LAZY_LIBS={tasteReport:"shared/taste-report.js",tastePortrait:"shared/taste-portrait.js?v=4",sharePoster:"shared/share-poster.js",ticketOcr:"shared/ticket-ocr.js?v=2",trace:"shared/autograph-trace.js?v=1",archivePoster:"shared/archive-poster.js?v=1",annualVote:"shared/annual-vote.js?v=3",annualPoster:"shared/annual-poster.js?v=5",jsqr:"vendor/jsqr.js?v=1"},lazyLibP={};
/* 链接里的影片 / 专题已不存在（改名、合并、下架）时给出提示，不再悄悄跳到别的页面 */
function notFoundPage(kind){if(kind==="person"){main.innerHTML='<section class="view gut nf-view"><h1 class="sec">'+tr("找不到这位导演")+'</h1><p class="sub">'+tr("链接里的导演编号可能已合并或更改。可以在片目里搜索导演名字。")+'</p><div class="nf-actions"><button type="button" class="primary-button" data-tab="films">'+tr("去片目搜索")+'</button><button type="button" class="secondary-button" data-tab="schedule">'+tr("回到排片表")+'</button></div></section>';window.scrollTo(0,0);return;}const film=kind==="film";main.innerHTML='<section class="view gut nf-view"><h1 class="sec">'+tr(film?"找不到这部影片":"找不到这个专题")+'</h1><p class="sub">'+tr(film?"链接里的影片可能已更名、合并或下架。可以在片目里搜索，或回到排片表。":"链接里的专题可能已更名或下架。可以在专题页查看全部专题。")+'</p><div class="nf-actions"><button type="button" class="primary-button" data-tab="'+(film?"films":"programmes")+'">'+tr(film?"去片目搜索":"查看全部专题")+'</button><button type="button" class="secondary-button" data-tab="schedule">'+tr("回到排片表")+'</button></div></section>';window.scrollTo(0,0);}
function loadLib(name){const src=LAZY_LIBS[name]||name;return lazyLibP[src]||(lazyLibP[src]=new Promise((ok,no)=>{const s=document.createElement("script");s.src=src;s.onload=()=>ok();s.onerror=()=>{delete lazyLibP[src];no(new Error(src));};document.head.appendChild(s);}));}

const hallOf = s => VN[s.v].halls.find(x=>x.id===s.h);
const placeOf = s => `${venueLabel(VN[s.v])} ${hallOf(s).name}`;
const placeHTML = s => `${esc(venueLabel(VN[s.v]))}<span class="hall-tag">${esc(hallOf(s).name)}</span>`; /* 影厅名较长时（如「5号Dolby Cinema 杜比影院厅」）作为独立小标签整体换行，不挤乱影院名 */
/* 场次变更记录（部署时 tools/build-changes.js 生成 data/changes.json，loadData 读入）：{旧场次键:{to,f,sid,was,reused}}。
   resolveKey：旧场次键 → 现在的场次键（改期后），用于分享链接、观影记录关联的场次；找不到时原样返回。 */
let MOVES={};
const resolveKey = k => { if(validKeys.has(k)) return k; const m=MOVES[k]; return m&&m.to&&validKeys.has(m.to)?m.to:k; };
const keyOf = s => window.SparrowScreenings.keyOf(s);
let vfilt = "all", cityFilt = "all", venueQuery = "";
/* 排片页城市（2026-12-01 起）：默认显示全部城市，不再自动只看所在城市；点了定位后所在城市的影院与场次排在最前（router.js 的 venueRank / applyHome），
   片目、专题页同样把定位城市的专题排前。手动选择的城市（含「全部城市」）记在本机 sparrow-city-pref，下次打开沿用；「重置筛选」清除。 */
const CITY_PREF="sparrow-city-pref";
let cityInit=false;
function cityManual(save){cityInit=true;if(save)try{localStorage.setItem(CITY_PREF,cityFilt);}catch(e){}}
function cityDefault(){
 if(cityInit)return;cityInit=true;let p=null;try{p=localStorage.getItem(CITY_PREF);}catch(e){}
 if(p!==null)cityFilt=selList(p).filter(c=>VENUES.some(v=>v.city===c)).join(",")||"all";
}
// 多选筛选：值为 "all" 或逗号连接的多个 id（同一筛选内为「或」）
const selList=v=>SparrowLibrary.list(v),selHas=(v,i)=>SparrowLibrary.has(v,i),selToggle=(v,i)=>SparrowLibrary.toggle(v,i);
const selLabel=(v,all,one,unit)=>{const a=selList(v);return !a.length?all:a.length===1?one(a[0]):tr(a.length+" "+(LANG==="en"&&unit==="家影院"?"家":unit));};
const editionOf = f => f.version||"";
const fhue = id => { const i=Object.keys(F).indexOf(id); return Math.round((i<0?0:i)*137.508%360); };
const langSub = f => f.langTag || [f.language, f.subtitles].filter(Boolean).join(" ｜ ");
const editionHTML = f => f.version ? ` <small class="edition">${esc(f.version)}</small>` : "";
const progOf = f => PG[f.prog||"style-kaleidoscope"];
/* 同一部影片可出现在多个影展：主影展 f.prog 加上 catalog 里 sections 登记过的影展 */
const filmProgsOf = f => { const main=progOf(f), out=[{p:main,sec:f.section||main.sections?.[f.id]||""}]; PROGRAMMES.forEach(p=>{ if(p.id!==main.id&&(p.sections?.[f.id]||p.members?.includes(f.id))) out.push({p,sec:p.sections?.[f.id]||""}); }); return out; };
/* 按专题分组的场次（SH 换成新数组或长度变化时重建）：progShows 在散场判断、时区推导里每场都会调用，原来每次扫一遍全部场次 */
let shByProg=null,shByProgSrc=null,shByProgN=-1;
const progShows = pid => { if(shByProgSrc!==SH||shByProgN!==SH.length){shByProg=new Map();for(const x of SH){let a=shByProg.get(x.p);if(!a)shByProg.set(x.p,a=[]);a.push(x);}shByProgSrc=SH;shByProgN=SH.length;} return (shByProg.get(pid)||[]).slice(); };
let pfilt = "all";
let sectionFilter="", sectionProgramme="", moodFilter=[]; // moodFilter：专题页选中的口味标签（shared/moods.js），换专题时清空
const durationOf=s=>{const e=F[s.id].screeningEnds?.[keyOf(s)];return e?toMin(e)-toMin(s.t):F[s.id].min;};
const inProg = x => selHas(pfilt,x.p);
/* 时间：?now=2026-11-07T15:00 可模拟当前时间，便于检查“已放映 / 已结束”的显示 */
const NOW_OVERRIDE = (()=>{try{const q=new URLSearchParams(location.search).get("now");const t=q?Date.parse(q):NaN;return isNaN(t)?null:t;}catch{return null;}})();
const now = () => NOW_OVERRIDE ?? Date.now();
const tzOfShow = s => SparrowTZ.tzOf(s, VN, PG);
const progTzOf = p => SparrowTZ.progTz(p, VN, progShows(p.id));
const showIso = s => SparrowTZ.showIso(s);
const ymd = (v, tz) => SparrowTZ.ymdMs(v, tz || SparrowTZ.DEFAULT_TZ);
const showEnd = s => showDate(s).getTime()+durationOf(s)*60000;
const showPostMin = s => (typeof SparrowPlanner !== "undefined" && SparrowPlanner.postMinOf) ? SparrowPlanner.postMinOf(s, { F, keyOf, durationOf }) : 0;
const isPast = s => showEnd(s) + showPostMin(s) * 60000 < now();
const STATUS = {live:"进行中", soon:"即将开始", ended:"已结束"};
function progRange(p){ const sh=progShows(p.id), tz=progTzOf(p); const a=p.start?ymd(p.start,tz):(sh.length?showDate(sh[0]).getTime():null); const b=p.end?ymd(p.end,tz)+864e5:(sh.length?Math.max(...sh.map(showEnd)):null); return [a,b]; }
/* 常设专题（catalog 中 ongoing:true，如麻雀部落电影空间）：开始后一直算进行中，不进入往期 */
/* 提前结束：结束日前 2 天内（含结束日当天），已公布的场次全部散场，就算已结束——不必等到结束日 24:00（如 2026德国电影展最后一场 11/22，结束日写 11/23）。院线专题不录全部场次，不提前结束。 */
const PROG_EARLY=2*864e5;
function progDone(p,t){ if(p.ongoing||!p.end||p.kind==="院线") return false; const sh=progShows(p.id); return sh.length>0&&t>=ymd(p.end,progTzOf(p))-PROG_EARLY&&sh.every(isPast); }
/* 院线片自动下映：出现在院线专题（kind 院线，本籍或 members / sections 挂进来的都算）里的影片，release 里的上映日期（「YYYY年M月D日」）已过、又没有待映场次时，视为已下映（等同手写 ended:true），专题页、片目归入已结束：
   录入过的场次已全部放完 → 马上算；一场都没录过 → 上映满 RUN_DAYS 天才算。没写具体上映日的不处理；之后补了新场次会自动回到即将放映。 */
const RUN_DAYS=30;
function autoEnded(f,shows,t){ if(f.ended||f.ev) return false;
  if(!PROGRAMMES.some(p=>p.kind==="院线"&&(f.prog===p.id||p.members?.includes(f.id)||p.sections?.[f.id]))) return false;
  const m=String(f.releaseZh||f.release||"").match(/(\d{4})年(\d{1,2})月(\d{1,2})日/); if(!m) return false; const rel=SparrowTZ.zonedMs(+m[1],+m[2],+m[3],0,0,SparrowTZ.DEFAULT_TZ); if(t<rel) return false;
  const mine=shows.filter(s=>s.id===f.id); if(mine.some(s=>!isPast(s))) return false;
  return mine.length>0||t>=rel+RUN_DAYS*864e5; }
/* 院线专题里的「已结束」（只影响院线专题页与片目的院线分组，不改影片页、不改影展专题）：
   本片出现在院线专题、上映日已过、院线专题里没有待映场次，同时又录过影展等其他专题的场次（不论放完与否）→ 在院线专题算已结束；
   院线专题以外一场都没录过的仍按上面的 RUN_DAYS 规则（autoEnded）。 */
function cinemaEnded(f,shows,t){ if(f.ended) return true; if(f.ev) return false;
  if(!PROGRAMMES.some(p=>p.kind==="院线"&&(f.prog===p.id||p.members?.includes(f.id)||p.sections?.[f.id]))) return false;
  const m=String(f.releaseZh||f.release||"").match(/(\d{4})年(\d{1,2})月(\d{1,2})日/); if(!m) return false; if(t<SparrowTZ.zonedMs(+m[1],+m[2],+m[3],0,0,SparrowTZ.DEFAULT_TZ)) return false;
  const mine=shows.filter(s=>s.id===f.id), cin=s=>PG[s.p||f.prog]?.kind==="院线";
  if(mine.some(s=>cin(s)&&!isPast(s))) return false;
  return mine.some(s=>!cin(s)); }
// 影片在某专题里是否按已结束处理：全局已下映，或院线专题里的 cinEnded
const endedIn=(f,pid)=>!!f.ended||(!!f.cinEnded&&PG[pid]?.kind==="院线");
function progStatus(p){ const [a,b]=progRange(p), t=now(); if(a!=null&&t<a) return "soon"; if(!p.ongoing&&b!=null&&t>=b) return "ended"; if(progDone(p,t)) return "ended"; return "live"; }
function progOrdered(){ const rank={live:0,soon:1,ended:2}; return PROGRAMMES.slice().sort((x,y)=>{const sx=progStatus(x),sy=progStatus(y),lx=localProg(x),ly=localProg(y);if(lx!==ly)return lx?-1:1;if(sx!==sy)return rank[sx]-rank[sy];const ux=progShows(x.id).some(s=>!isPast(s)),uy=progShows(y.id).some(s=>!isPast(s));if(ux!==uy)return ux?-1:1;const [ax,bx]=progRange(x),[ay,by]=progRange(y);return sx==="ended"?(by||0)-(bx||0):(ax||0)-(ay||0);}); }
function defaultProg(){ const open=progOrdered().filter(p=>progStatus(p)!=="ended"); const pick=open.find(p=>progShows(p.id).some(s=>!isPast(s)))||open.find(p=>progShows(p.id).length)||open[0]; return pick?pick.id:"all"; }
const statusTag = p => { const st=progStatus(p); return `<i class="pst pst-${st}">${p.ongoing&&st==="live"?"常设":STATUS[st]}</i>`; };
const progChips = (cur=pfilt) => { const open=progOrdered().filter(p=>progStatus(p)!=="ended"||p.id===cur); return `<div class="filters prog-chips">${[["all","全部专题"],...open.map(p=>[p.id,p.name])].map(([k,n])=>`<button class="fchip" data-pf="${k}" aria-pressed="${cur===k}">${esc(n)}</button>`).join("")}</div>`; };
const dateSpan = list => { if(!list.length) return ""; const ds=[...new Set(list.map(x=>x.d))]; return ds[0]+" – "+ds[ds.length-1]; };
/* 专题专属馆藏主题色与干净局部裁切焦点（2026-12-28）：与纸本档案基调协调，明暗对比均满足 WCAG AA（≥4.5:1）；artPos 避开横幅大字，保证水晶冰箱贴底图无残字。 */
function progTheme(id){
  return window.SparrowLibrary?.programmeTheme?.(id)||{bg:"#663c58",fg:"#fffaf2",soft:"#ebd5cc",deep:"#342838",artPos:"50% 50%"};
}
function progSpineMeta(p){
  const m=/^(\d{4})-(\d{2})/.exec(String(p.end||p.start||""));
  if(m)return m[1]+"."+m[2];
  const yr=window.SparrowLibrary?.progEndYear?window.SparrowLibrary.progEndYear(p,progRange(p)[1]):"";
  return yr&&yr!=="其他"?yr:(p.kind||"专题");
}
function progSpineHTML(p,opts={}){
  const L=window.SparrowLibrary;
  const th=progTheme(p.id);
  const title=L?.spineTitle?L.spineTitle(p.name):p.name;
  const meta=opts.meta||progSpineMeta(p);
  const sub=opts.sub||(opts.count!=null?tr(opts.count+" 部"):"");
  const art=p.cardCover||p.cover||opts.art||"";
  const attr=opts.attr||`data-prog="${esc(p.id)}"`;
  const longCls=String(title||"").length>=6?" is-long":"";
  return `<button type="button" class="pspine ps-crystal${th.light?" is-light":""}${longCls}${opts.active?" on":""}${opts.cls?" "+opts.cls:""}" ${attr} style="--sp-bg:${th.bg};--sp-ink:${th.fg};--sp-deep:${th.deep};--sp-pos:${th.artPos||"50% 50%"}" aria-label="${esc(p.name+(sub?" · "+sub:""))}">${art?`<img class="ps-tint" src="${esc(art)}" alt="" loading="lazy">`:""}<span class="ps-top"><small class="ps-date mono">${esc(meta)}</small>${sub?`<span class="ps-cnt mono">${esc(sub)}</span>`:""}</span><span class="ps-mid"><b class="ps-title">${esc(title)}</b></span><span class="ps-art">${art?`<img src="${esc(art)}" alt="" loading="lazy">`:`<i class="ps-art-ph">${esc(String(title||"")[0]||"")}</i>`}</span></button>`;
}
function progMiniSpinesHTML(list){
  return '<span class="fp-minis" aria-hidden="true">'+list.slice(0,5).map(p=>`<i style="background:${progTheme(p.id).bg}"></i>`).join("")+'</span>';
}
// Keep the moving highlight local to the hovered magnet. Native horizontal
// scrolling and keyboard activation still belong to the shelf and buttons.
document.addEventListener("pointerover",e=>{
  if(e.pointerType!=="mouse")return;
  const spine=e.target.closest?.(".ps-crystal");
  if(!spine||(e.relatedTarget instanceof Node&&spine.contains(e.relatedTarget))||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  let frame=0,x,y;
  function light(ev){
    x=ev.clientX;y=ev.clientY;
    if(frame)return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      const r=spine.getBoundingClientRect();
      if(!r.width||!r.height)return;
      spine.style.setProperty("--glint-x",((x-r.left)/r.width*100).toFixed(1)+"%");
      spine.style.setProperty("--glint-y",((y-r.top)/r.height*100).toFixed(1)+"%");
    });
  }
  light(e);
  spine.addEventListener("pointermove",light,{passive:true});
  spine.addEventListener("pointerleave",()=>{
    cancelAnimationFrame(frame);
    spine.removeEventListener("pointermove",light);
    spine.style.removeProperty("--glint-x");
    spine.style.removeProperty("--glint-y");
  },{once:true});
});

// A short, non-interactive copy bridges the hash change without delaying it.
function liftProgrammeMagnet(spine){
  if(typeof spine.animate!=="function"||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const r=spine.getBoundingClientRect(),copy=spine.cloneNode(true);
  copy.inert=true;
  copy.tabIndex=-1;
  copy.setAttribute("aria-hidden","true");
  copy.removeAttribute("data-prog");
  Object.assign(copy.style,{position:"fixed",pointerEvents:"none",zIndex:100,
    left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px",margin:0});
  document.body.appendChild(copy);
  const anim=copy.animate([
    {transform:"scale(.98)",opacity:1},
    {transform:"translateY(-6px) scale(1.12)",opacity:1,offset:.42},
    {transform:"translateY(-14px) scale(1.32)",opacity:0}
  ],{duration:260,easing:"ease-out"});
  anim.onfinish=anim.oncancel=()=>copy.remove();
}

let pgPastOpen=false, pgPastYearFold={}, pgPastYearLimit={}, pgPastYearFilt="";
function pastProgsArchiveHTML(past){
  if(!past.length)return "";
  const L=window.SparrowLibrary;
  const getEnd=p=>progRange(p)[1]||0;
  const items=past.slice().sort((a,b)=>getEnd(b)-getEnd(a));
  const grouped=L?.groupPastByYear?L.groupPastByYear(items,p=>L.progEndYear(p,getEnd(p))):{byYear:false,years:[{year:"全部",items}],batchSize:12};
  const showYearBar=grouped.byYear;
  const visibleYears=showYearBar&&pgPastYearFilt?grouped.years.filter(y=>y.year===pgPastYearFilt):grouped.years;
  const renderShelf=(list,yr)=>{
    const lim=pgPastYearLimit[yr]||grouped.batchSize;
    const shown=list.slice(0,lim), rest=list.length-shown.length;
    const cards=shown.map(p=>{
      const fn=FestivalStudio.filmsFor(p).length;
      const f0=FILMS.find(f=>(f.prog===p.id||p.sections?.[f.id]||p.members?.includes(f.id))&&pst(f.id));
      return progSpineHTML(p,{count:fn,art:f0?pthumb(f0.id,360):""});
    }).join("");
    const more=rest>0?`<button type="button" class="pspine pspine-more" data-pg-past-more="${esc(yr)}"><b>${esc(tr("展开其余"))}</b><em class="mono">+${rest}</em></button>`:"";
    return `<div class="pshelf">${cards}${more}</div>`;
  };
  let inner="";
  if(pgPastOpen){
    const yBar=showYearBar?`<div class="past-ybar" role="group" aria-label="${esc(tr("按年份筛选往期专题"))}"><button type="button" class="past-ypill${!pgPastYearFilt?" on":""}" aria-pressed="${!pgPastYearFilt}" data-pg-past-y="">${esc(tr("全部年份"))}</button>${grouped.years.map(g=>`<button type="button" class="past-ypill${pgPastYearFilt===g.year?" on":""}" aria-pressed="${pgPastYearFilt===g.year}" data-pg-past-y="${esc(g.year)}">${esc(g.year==="其他"?tr("其他"):g.year)}<em class="mono">${g.items.length}</em></button>`).join("")}</div>`:"";
    const body=grouped.byYear?visibleYears.map((g,i)=>{
      const open=!!pgPastYearFilt||(pgPastYearFold[g.year]!=null?pgPastYearFold[g.year]===1:g.defOpen);
      const yLabel=g.year==="其他"?tr("其他"):(LANG==="en"?g.year:g.year+" 年");
      return `<section class="pyear${open?" open":""}"><button type="button" class="pyear-h" data-pg-past-yfold="${esc(g.year)}" aria-expanded="${open}"><b>${esc(yLabel)}</b><small class="mono">${esc(tr(g.items.length+" 个专题"))}</small><span class="pyear-ar" aria-hidden="true">${CHEV}</span></button>${open?renderShelf(g.items,g.year):""}</section>`;
    }).join(""):renderShelf(items,"all");
    inner=`<div class="past-drawer-body">${yBar}${body}</div>`;
  }
  return `<section class="past-drawer${pgPastOpen?" open":""}" id="pg-past-drawer"><button type="button" class="past-drawer-h" data-pg-past-toggle aria-expanded="${pgPastOpen}"><span class="pd-copy"><b>${esc(tr("往期专题"))}</b><small>${esc(tr(items.length+" 个已结束"))} · ${esc(tr("按书脊横向浏览"))}</small></span>${progMiniSpinesHTML(items)}<span class="fold-btn" aria-hidden="true">${CHEV}</span></button>${inner}</section>`;
}
document.addEventListener("click",e=>{
  const t=e.target.closest("[data-pg-past-toggle]");
  if(t){pgPastOpen=!pgPastOpen;const y=window.scrollY;const box=document.getElementById("pg-past-drawer");if(box){box.outerHTML=pastProgsArchiveHTML(progOrdered().filter(p=>progStatus(p)==="ended"));}else route();window.scrollTo(0,y);return;}
  const yf=e.target.closest("[data-pg-past-yfold]");
  if(yf){const yr=yf.dataset.pgPastYfold,cur=yf.getAttribute("aria-expanded")==="true";pgPastYearFold[yr]=cur?0:1;const y=window.scrollY;const box=document.getElementById("pg-past-drawer");if(box)box.outerHTML=pastProgsArchiveHTML(progOrdered().filter(p=>progStatus(p)==="ended"));window.scrollTo(0,y);return;}
  const yp=e.target.closest("[data-pg-past-y]");
  if(yp){pgPastYearFilt=yp.dataset.pgPastY;const y=window.scrollY;const box=document.getElementById("pg-past-drawer");if(box)box.outerHTML=pastProgsArchiveHTML(progOrdered().filter(p=>progStatus(p)==="ended"));window.scrollTo(0,y);return;}
  const pm=e.target.closest("[data-pg-past-more]");
  if(pm){const yr=pm.dataset.pgPastMore;pgPastYearLimit[yr]=(pgPastYearLimit[yr]||12)+24;const y=window.scrollY;const box=document.getElementById("pg-past-drawer");if(box)box.outerHTML=pastProgsArchiveHTML(progOrdered().filter(p=>progStatus(p)==="ended"));window.scrollTo(0,y);}
});
function progCardHTML(p){
  const films=FestivalStudio.filmsFor(p), n=progShows(p.id).filter(s=>!F[s.id]?.ev).length;
  const cover=p.cardCover||p.cover, id=esc(p.id), name=esc(p.name);
  const posters=films.filter(f=>pst(f.id)).slice(0,4).map(f=>{
    const label=esc((LANG!=="en"&&p.filmTitles?.[f.id])||f.cn||f.en||f.id);
    return `<button type="button" data-film="${esc(f.id)}" aria-label="${label}" title="${label}">${pimg(f.id,360,'alt="" loading="lazy"')}<span>${label}</span></button>`;
  }).join("");
  return `<article class="prog-card pc-${progStatus(p)}" style="--pg-accent:${progTheme(p.id).bg}">
    <button type="button" class="pc-open" data-prog="${id}" aria-label="${esc(tr("进入专题"))} · ${name}">
      ${cover?`<img class="pc-cover" src="${esc(cover)}" alt="" loading="lazy">`:""}
      <span class="pc-body"><small>${statusTag(p)}${esc(p.kind)} · ${esc(p.period)}${p.city?` · ${esc(p.city)}`:""}</small><b>${name}</b><span>${esc(p.sub)} · ${films.length} 部${n?` / ${n} 场`:""}</span>${p.blurb?`<span class="pc-blurb">${esc(tr(p.blurb))}</span>`:""}</span>
      <span class="pc-go">${esc(tr("进入专题"))} ›</span>
    </button>
    ${posters?`<details class="pc-preview"><summary aria-label="${esc(tr("片单速览"))} · ${name}">${esc(tr("片单速览"))}</summary><div class="pc-films">${posters}</div></details>`:""}
  </article>`;
}

// Native disclosure on touch. Mouse and keyboard can preview in the cover's
// existing space without moving the other cards. Keep explicit opens on touch.
function bindProgrammePreviews(root){
  const desktop=matchMedia("(min-width: 768px) and (hover: hover) and (pointer: fine)");
  root.querySelectorAll(".pc-preview").forEach(details=>{
    const card=details.closest(".prog-card"), open=card.querySelector(".pc-open");
    let timer;
    card.addEventListener("pointerenter",e=>{
      if(e.pointerType!=="mouse"||!desktop.matches)return;
      timer=setTimeout(()=>{details.open=true;},240);
    });
    card.addEventListener("pointerleave",e=>{
      clearTimeout(timer);
      if(e.pointerType==="mouse"&&desktop.matches&&!card.matches(":focus-within"))details.open=false;
    });
    details.querySelector("summary").addEventListener("click",()=>clearTimeout(timer));
    open.addEventListener("focus",()=>{
      if(desktop.matches&&open.matches(":focus-visible"))details.open=true;
    });
    card.addEventListener("focusout",e=>{
      if(desktop.matches&&!card.contains(e.relatedTarget))details.open=false;
    });
    card.addEventListener("keydown",e=>{
      if(e.key!=="Escape"||!details.open)return;
      clearTimeout(timer);
      if(details.contains(document.activeElement))details.querySelector("summary").focus({preventScroll:true});
      details.open=false;
    });
  });
}
function programmesPage(){
  const all=progOrdered(), live=all.filter(p=>progStatus(p)==="live"), soon=all.filter(p=>progStatus(p)==="soon"), past=all.filter(p=>progStatus(p)==="ended");
  const sec=(t,en,list)=>list.length?`<h3 class="blockh pgl-h">${t} <small>${list.length} · ${en}</small></h3><div class="prog-strip">${list.map(progCardHTML).join("")}</div>`:"";
  main.innerHTML=`<section class="view gut"><h1 class="sec">专题</h1><p class="sub">影展、院线新片与艺术影院 · ${live.length+soon.length} 个进行中或即将开始</p>
    ${FestivalStudio.nav()}
    ${typeof annualMagazineCardHTML==="function"?annualMagazineCardHTML():""}
    ${sec("进行中","NOW ON",live)}${sec("即将开始","COMING UP",soon)}
    ${pastProgsArchiveHTML(past)}
    ${all.length?"":`<div class="g-empty"><b>专题整理中</b><span>新的影展与放映专题会陆续上线</span></div>`}
    ${presentersHTML()}</section>`;
  bindProgrammePreviews(main);
}
function progCardsHTML(){ const all=progOrdered(), open=all.filter(p=>progStatus(p)!=="ended"), past=all.filter(p=>progStatus(p)==="ended");
  return `<div class="prog-strip">${open.map(progCardHTML).join("")}</div>${pastProgsArchiveHTML(past)}`; }
const pst = id => (F[id]&&F[id].poster)||null;
/* 海报缩略图：部署时 tools/build-thumbs.py 生成 posters/w360、w720（WebP），data/version.json 带 th:1 时启用；
   列表 / 网格 / 海报墙用 w360，影片页大图用 w720，长图与分享海报等画布仍用原图。图片带 data-full，缩略图读不到时自动换回原图。 */
let THUMBS=false;
const pthumb = (id,w=360) => { const p=pst(id); if(!p||!THUMBS) return p; const m=/^(https:\/\/[a-z0-9-]+-\d+\.cos\.[a-z0-9-]+\.myqcloud\.com\/)?posters\/([^/?#]+)\.(jpe?g|png)$/i.exec(p); return m?(m[1]||'')+'posters/w'+w+'/'+m[2]+'.webp':p; };
const pimg = (id,w,attrs) => '<img src="'+esc(pthumb(id,w))+'" data-full="'+esc(pst(id))+'" '+attrs+'>';
/* 我的海报（2026-11-23）：影片资料里已有的图（poster / posterUrl / stills，本站同一张图的两种地址只算一张）中，本人选的那张。
   本机 sparrow-poster-pick-v1 = {影片id:{u,t}|{del:1,t}}，随个人档案同步（shared/psync.js 的 pp）。
   只用在影片页大海报、海报墙、观影结算长图、典藏票根默认票面图；片目、排片、专题页、分享海报仍用官方海报。 */
const PP_KEY='sparrow-poster-pick-v1';
let posterPicks=(()=>{try{const o=JSON.parse(localStorage.getItem(PP_KEY)||'{}');return o&&typeof o==='object'&&!Array.isArray(o)?o:{};}catch{return {};}})();
/* 每张图带一个名字（2026-11-24）：都是官方海报，按海报上的字标注——影片 posterLabel（缺省「主海报」），stills 写 {url,label}（缺省「海报 N」）；小程序 utils/myposter.js 同一规则 */
function filmArtItems(f){ if(!f) return [];
  const raw=[[f.poster,f.posterLabel||"主海报"],[f.posterUrl,f.posterLabel||"主海报"],...(Array.isArray(f.stills)?f.stills.map(item=>typeof item==="string"?[item,""]:[item?.url,item?.label||""]):[])];
  const seen=new Set(),out=[];
  raw.forEach(([u,label])=>{ if(typeof u!=="string"||!/^(https:\/\/|posters\/|images\/)/i.test(u)) return; const k=artKey(u); if(seen.has(k)) return; seen.add(k); out.push({u,label:label||"海报 "+(out.length+1)}); });
  return out; }
const filmArtLabel = (f,u) => { const k=artKey(u), hit=filmArtItems(f).find(x=>artKey(x.u)===k); return hit?hit.label:""; };
const artLabelText = s => /^海报 \d+$/.test(s)?tr("海报")+" "+s.slice(3):tr(s);
function filmArtwork(f){ if(!f) return [];
  const assets=[f.poster,f.posterUrl,...(Array.isArray(f.stills)?f.stills.map(item=>typeof item==="string"?item:item?.url):[])];
  // posterUrl 常是本站同一张海报的绝对地址（带 ?v= 让微信刷新缓存），按站内路径去重，不算第二张图
  const seen=new Set();
  return assets.filter(url=>typeof url==="string"&&/^(https:\/\/|posters\/|images\/)/i.test(url)).filter(url=>{const k=artKey(url);if(seen.has(k))return false;seen.add(k);return true;}); }
/* 同一张图的比对键：本站地址去掉站点前缀和 ?v=，站内相对路径去掉 ?v=；外站地址原样（小程序 utils/myposter.js 同一规则） */
function artKey(u){ u=String(u||"").replace(/^https:\/\/(?:www\.)?sparrowcinema\.org\//i,"").replace(/^https:\/\/sparrowcinema\.github\.io\/SparrowTribe\//i,""); /* 新旧站点地址都去掉前缀（换域名前保存的也认） */ u=u.replace(/^https:\/\/[a-z0-9-]+-\d+\.cos\.[a-z0-9-]+\.myqcloud\.com\/(?=posters\/)/i,""); return /^(posters|images)\//i.test(u)?u.replace(/[?#].*$/,""):u; }
const myPosterOf = f => { const arts=filmArtwork(f), r=f&&posterPicks[f.id], k=r&&!r.del?artKey(r.u):null, hit=k?arts.find(a=>artKey(a)===k):null; return hit||arts[0]||""; };
const myPoster = id => myPosterOf(F[id])||pst(id);
const myPosterPicked = id => { const f=F[id]; return !!f&&myPosterOf(f)!==(filmArtwork(f)[0]||""); };
function setMyPoster(id,u){ const f=F[id];if(!f)return; const def=filmArtwork(f)[0]||""; posterPicks[id]=!u||artKey(u)===artKey(def)?{del:1,t:Date.now()}:{u:artKey(u),t:Date.now()};
  try{localStorage.setItem(PP_KEY,JSON.stringify(posterPicks));}catch{toast('当前浏览器无法保存，离开页面后可能丢失');} }
const pimgMine = (id,w,attrs) => { const u=myPoster(id); return !myPosterPicked(id)?pimg(id,w,attrs):'<img src="'+esc(u)+'" data-full="'+esc(u)+'" '+attrs+'>'; };
document.addEventListener('error',e=>{const t=e.target;if(t&&t.tagName==='IMG'&&t.dataset&&t.dataset.full&&!t.src.endsWith(t.dataset.full)){t.src=t.dataset.full;}},true);
const minText = f => f.minTbd ? "片长待定" : f.min+" 分钟";
const slateHTML = f => pst(f.id) ? `<span class="slate has" style="background:${REG[f.reg].c}">${pimg(f.id,360,`alt="${esc(f.cn)} 海报" loading="lazy"`)}</span>` : `<span class="slate" style="background:${REG[f.reg].c}"><b>${esc(f.cn[0])}</b><span>${f.y}</span></span>`;
const WK = ["周日","周一","周二","周三","周四","周五","周六"];
const year = (d, explicit) => SparrowTZ.yearOf(d, explicit);
const wk = (d, explicit) => WK[SparrowTZ.weekday(d, explicit)];
const toMin = t => { const [h,m]=t.split(":").map(Number); return h*60+m; };
const fmt = m => String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
const esc = s => String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]));
const paragraphsHTML = value => String(value||"").split(/\n{2,}/).map(p=>`<p>${esc(p)}</p>`).join("");
const creditsHTML = f => [
  ...SparrowPremiere.rows(f,LANG==="en"),
  ["导演", f.dir, typeof dirNamesHTML==="function"?dirNamesHTML(f):""],
  ["联合导演", f.coDirector, typeof dirNamesHTML==="function"?dirNamesHTML(f,true):""],
  [f.writerLabel||"编剧", (f.writers||[]).join(" / "), typeof creditNamesHTML==="function"?creditNamesHTML(f,"writers"):""],
  ["原著", f.book],
  [(f.genre||[]).includes("纪录片")?"出镜":"主演", (f.cast||[]).join(" / "), typeof creditNamesHTML==="function"?creditNamesHTML(f,"cast"):""],
  ["类型", (f.genre||[]).join(" / ")],
  ["国别", f.c],
  ["放映语言", f.language],
  ...(typeof SparrowAspect!=="undefined"?SparrowAspect.rows(f,LANG==="en"):[]),
  ["字幕", f.subtitles],
  ["影片版权", LANG==="en"&&f.printSourceEn?f.printSourceEn:f.printSource],
  ["放映格式", f.medium],
  ["海报说明", f.posterNote],
  ["年龄提示", f.ageRating],
  ["无障碍", (f.access||[]).join(" / ")]
].filter(([,value])=>value).map(([name,value,html])=>`<dt>${esc(name)}</dt><dd>${html||esc(value).replace(/\n/g,"<br>")}</dd>`).join("");

const chevron = '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 6 6 6-6 6"/></svg>';
const topEl = document.getElementById("topbar"), main = document.getElementById("main");

const logoImg = (base, alt, cls="") => `<img class="lg-l ${cls}" src="brand/${base}.png" alt="${alt}" loading="lazy" decoding="async"><img class="lg-d ${cls}" src="brand/${base}-dark.png" alt="${alt}" loading="lazy" decoding="async">`;
const DUO = `<span class="duo" aria-hidden="true"><span class="seal">${logoImg("mark-movies","")}</span><span class="seal">${logoImg("mark-tribe","")}</span></span>`;
const DUO_PRINT = '<span class="duo" aria-hidden="true"><span class="seal seal-print"><img src="brand/mark-movies.png" alt=""></span><span class="seal seal-print"><img src="brand/mark-tribe.png" alt=""></span></span>';
const lockup = (k) => { const en = k==="movies" ? "Movies" : "Tribe", cn = k==="movies" ? "麻雀映画" : "麻雀部落"; const txt = `<span class="lk-txt"><span class="lk-en">Sparrow<br>${en}</span><span class="lk-cn">${cn}</span></span>`, mk = `<span class="lk-mark">${logoImg("mark-"+k,"")}</span>`; return `<span class="lk lk-${k}" aria-label="${cn} Sparrow ${en}">${k==="movies"?txt+mk:mk+txt}</span>`; };
const brandBar = () => `<div class="row lk-row sq-row"><span class="sq-logos" role="img" aria-label="麻雀映画 × 麻雀部落"><span class="sq-logo">${logoImg("sparrow-movies-sq","")}</span><span class="lk-x" aria-hidden="true">×</span><span class="sq-logo">${logoImg("sparrow-tribe-sq","")}</span></span><span class="sp"></span><button class="lang-btn" data-lang-toggle aria-label="Language / 语言" title="中文 / English"><b class="${LANG==="zh"?"on":""}">中</b><b class="${LANG==="en"?"on":""}">EN</b></button><span class="lk-tag">观影<br>护照</span></div>`;
const presentersHTML = () => `<section class="presenters"><p class="pres-k">制作设计 · PRODUCED &amp; DESIGNED BY</p><div class="pres-row"><span class="pres-sq">${logoImg("sparrow-movies-sq","麻雀映画 Sparrow Movies")}</span><span class="pres-x" aria-hidden="true">×</span><span class="pres-sq">${logoImg("sparrow-tribe-sq","麻雀部落 Sparrow Tribe")}</span></div><p class="pres-d">电影放映与策展</p><p class="pres-upd"${dataUpd?"":" hidden"}>数据更新于 <span class="data-upd">${dataUpd||""}</span></p></section>`;
