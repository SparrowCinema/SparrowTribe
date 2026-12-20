/* 导演个人页（2026-12-11，第二步）：#person-<人物编号>。
   人物编号与各种译名在 data/people.json，按名字对编号的规则在 shared/people.js（网站、检查脚本共用）。影片数据里不存编号：
   打开影片页或导演页时按导演名字对上。影片页里的导演名字（导演介绍卡片、影片信息）对上编号后可以点，进到这一页。
   编剧、主演、出镜里的名字是人物表里已有的人时也可以点（2026-12-12），这一页另列这些影片。
   英文版影片的 dir 已换成英文，中文原名留在 dirZh（js/i18n.js），对编号仍按中文名，和 tools/check-people.js 的规则一致。 */
let PEOPLE_IDX=null,PEOPLE_LOAD=null,PEOPLE_FILMS=null,PEOPLE_KEY="",PEOPLE_VER="",PEOPLE_PHOTOS={},PEOPLE_PROFILES={};
function resetPeople(){PEOPLE_IDX=null;PEOPLE_LOAD=null;PEOPLE_FILMS=null;PEOPLE_CREDITS=null;PEOPLE_IDS=new Map();PEOPLE_KEY="";PEOPLE_CREDITS_KEY="";PEOPLE_IDS_KEY="";PEOPLE_VER="";}
function peopleQuery(){return typeof dataSignature==="string"&&dataSignature.startsWith("v:")?"?v="+encodeURIComponent(dataSignature.slice(2)):"";}
function loadPeople(){
  const ver=typeof dataSignature==="string"?dataSignature:"";
  if(PEOPLE_IDX&&PEOPLE_VER===ver)return Promise.resolve(PEOPLE_IDX);
  if(typeof SparrowPeople==="undefined")return Promise.resolve(null);
  if(PEOPLE_VER!==ver){PEOPLE_LOAD=null;}
  /* 导演头像署名（data/people-photos.json，2026-12-12）和人物表一起取；带上当前数据版本参数，避免新片上线后仍命中旧缓存；头像没取到不影响导演页 */
  if(!PEOPLE_LOAD){const q=peopleQuery();PEOPLE_VER=ver;PEOPLE_LOAD=Promise.all([fetch("data/people.json"+q,{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error("people.json "+r.status);return r.json();}),
    fetch("data/people-photos.json"+q,{cache:"no-cache"}).then(r=>r.ok?r.json():{}).catch(()=>({})),
    fetch("data/people-profiles.json"+q,{cache:"no-cache"}).then(r=>r.ok?r.json():{}).catch(()=>({}))])
    .then(([j,ph,profiles])=>{PEOPLE_PROFILES=profiles.profiles||{};PEOPLE_PHOTOS={};((ph&&ph.photos)||[]).forEach(x=>{if(x&&x.id&&x.f)PEOPLE_PHOTOS[x.id]=x;});PEOPLE_IDX=SparrowPeople.index(j);PEOPLE_FILMS=null;PEOPLE_CREDITS=null;PEOPLE_IDS=new Map();return PEOPLE_IDX;})
    .catch(e=>{console.warn("导演资料未加载",e);PEOPLE_LOAD=null;return null;});}
  return PEOPLE_LOAD;
}
const PEOPLE_SPLIT_SHOWN=/\s*(?:\/|、|，|,|＆|&|\s+and\s+)\s*/;
/* 一部影片的导演（co=true 时是联合导演）：[{id,name}]，name 是本片里的写法（英文版用英文写法） */
function dirEntries(f,co){
  const zh=co?(f.coDirectorZh??f.coDirector):(f.dirZh??f.dir);
  if(!zh||!PEOPLE_IDX)return [];
  const en=!co&&LANG==="en"&&f.dirZh!=null?{dir:f.dir}:null;
  const ds=SparrowPeople.directorsOf({dir:zh,dirO:co?"":(f.dirOZh??f.dirO)},en);
  const shown=LANG==="en"?String((co?f.coDirector:f.dir)||"").replace(/\s*[（(][^）)]*[）)]\s*/g," ").split(PEOPLE_SPLIT_SHOWN).map(s=>s.trim()).filter(Boolean):[];
  return ds.map((d,i)=>{const id=SparrowPeople.idOf(d,PEOPLE_IDX),p=id?PEOPLE_IDX.byId[id]:null;
    return {id,name:LANG==="en"?(shown.length===ds.length?shown[i]:(p&&p.o)||d.o||d.cn):d.cn};});
}
/* 影片页里的导演名字：对上编号的名字是链接，样子和原来的文字一样；资料没到时先显示原文，到了再换（refreshDirLinks） */
function dirNamesHTML(f,co){
  const raw=co?f.coDirector:f.dir;if(!raw)return "";
  const es=dirEntries(f,co);
  const inner=es.some(e=>e.id)?es.map(e=>e.id?`<a class="dir-link" href="#person-${esc(e.id)}">${esc(e.name)}</a>`:esc(e.name)).join(" / "):esc(raw);
  return `<span class="dir-names" data-dirs="${esc(f.id)}"${co?' data-co="1"':""}>${inner}</span>`;
}
/* 影片信息里的编剧、主演、出镜（2026-12-12）：名字是人物表里已有的人（目前都是导演）就链到这一页，其余照常是文字；
   英文版显示英文写法，按中文资料（writersZh / castZh，js/i18n.js）对编号 */
const creditRole=(f,kind)=>kind==="cast"?((f.genre||[]).includes("纪录片")?"出镜":"主演"):(f.writerLabel||"编剧");
function creditNamesHTML(f,kind){
  const list=f[kind]||[];if(!list.length)return "";
  const es=PEOPLE_IDX?SparrowPeople.creditIds(list,f[kind+"Zh"],PEOPLE_IDX):[];
  const inner=es.some(e=>e.id)?es.map(e=>e.id?`<a class="dir-link" href="#person-${esc(e.id)}">${esc(e.name)}</a>`:esc(e.name)).join(" / "):esc(list.join(" / "));
  return `<span class="dir-names" data-credits="${esc(f.id)}" data-kind="${kind}">${inner}</span>`;
}
/* 影片页导演介绍卡片的圆形头像（2026-12-12）：一位导演、导演页有照片时显示照片（悬停看署名，点进导演页有完整署名），没有照片显示名字的第一个字。
   几位导演合拍（含联合导演）时每位一个小圆，叠在一起，点哪个进哪位的导演页；超过三位时第三个圆写「+几」 */
function dirAvatarHTML(f){
  const es=PEOPLE_IDX?[...dirEntries(f,false),...dirEntries(f,true)]:[];
  if(es.length<2){
    const one=es.length===1&&es[0].id?es[0].id:"",ph=one?PEOPLE_PHOTOS[one]:null;
    const credit=ph?SparrowPeople.photoCredit(ph,LANG==="en"):"";
    return `<span class="fd-av${ph?" has-ph":""}" data-dir-av="${esc(f.id)}"${credit?` title="${esc(credit)}"`:""}>${esc(String(f.dir||"").charAt(0))}${ph?`<img src="${esc(ph.f)}" alt="" loading="lazy" decoding="async">`:""}</span>`;
  }
  const en=LANG==="en",shown=es.length>3?es.slice(0,2):es,more=es.length-shown.length;
  const circle=e=>{const p=e.id?PEOPLE_IDX.byId[e.id]:null,ph=e.id?PEOPLE_PHOTOS[e.id]:null,credit=ph?SparrowPeople.photoCredit(ph,en):"";
    const ini=esc(p?SparrowPeople.initial(p,en):String(e.name||"").charAt(0)),img=ph?`<img src="${esc(ph.f)}" alt="" loading="lazy" decoding="async">`:"";
    const cls=`fd-av${ph?" has-ph":""}`,tip=` title="${esc(e.name+(credit?" · "+credit:""))}"`;
    /* 名字已经是链接，圆形头像不再重复进键盘顺序和读屏 */
    return e.id?`<a class="${cls}" href="#person-${esc(e.id)}" tabindex="-1" aria-hidden="true"${tip}>${ini}${img}</a>`:`<span class="${cls}" aria-hidden="true"${tip}>${ini}</span>`;};
  return `<span class="fd-avs n${Math.min(es.length,3)}" data-dir-av="${esc(f.id)}">${shown.map(circle).join("")}${more?`<span class="fd-av fd-more" aria-hidden="true">+${more}</span>`:""}</span>`;
}
document.addEventListener("error",e=>{const t=e.target;if(t&&t.tagName==="IMG"&&t.parentNode&&t.parentNode.classList&&t.parentNode.classList.contains("fd-av")){t.parentNode.classList.remove("has-ph");t.parentNode.removeAttribute("title");t.remove();}},true);
/* 短片合辑「收录短片」里每部短片的导演（2026-12-12）：对上编号的名字同样可以点；英文版有外文名时显示外文名 */
function partDirNamesHTML(f,i){
  const m=(f.parts||[])[i];if(!m||!m.dir)return "";
  const en=LANG==="en";let inner=esc(en&&m.dirO?m.dirO:m.dir);
  if(PEOPLE_IDX){
    const ds=SparrowPeople.directorsOf({dir:m.dir,dirO:m.dirO||""});
    const shown=en&&m.dirO?String(m.dirO).split(PEOPLE_SPLIT_SHOWN).map(s=>s.trim()).filter(Boolean):[];
    const es=ds.map((d,k)=>({id:SparrowPeople.idOf(d,PEOPLE_IDX),name:shown.length===ds.length?shown[k]:(en&&d.o)||d.cn}));
    if(es.some(e=>e.id))inner=es.map(e=>e.id?`<a class="dir-link" href="#person-${esc(e.id)}">${esc(e.name)}</a>`:esc(e.name)).join(" / ");
  }
  return `<span class="dir-names" data-part-dirs="${esc(f.id)}" data-i="${i}">${inner}</span>`;
}
function refreshDirLinks(){
  document.querySelectorAll("[data-part-dirs]").forEach(el=>{const f=F[el.dataset.partDirs];if(f)el.outerHTML=partDirNamesHTML(f,+el.dataset.i);});
  document.querySelectorAll("[data-dir-av]").forEach(el=>{const f=F[el.dataset.dirAv];if(f)el.outerHTML=dirAvatarHTML(f);});
  document.querySelectorAll("[data-dirs]").forEach(el=>{const f=F[el.dataset.dirs];if(f)el.outerHTML=dirNamesHTML(f,!!el.dataset.co);});
  document.querySelectorAll("[data-credits]").forEach(el=>{const f=F[el.dataset.credits];if(f)el.outerHTML=creditNamesHTML(f,el.dataset.kind);});
}
/* 人物编号 → 这个人在片库里做编剧、主演或出镜的影片：[{f, roles}]，同一部片只算一次 */
let PEOPLE_CREDITS=null,PEOPLE_CREDITS_KEY="";
function personCreditMap(){
  const key=dataSignature+":"+FILMS.length+":"+LANG;
  if(PEOPLE_CREDITS&&PEOPLE_CREDITS_KEY===key)return PEOPLE_CREDITS;
  const m=new Map(),done=new Set();
  for(const x of FILMS){
    const f=F[x.id]||x;
    if(done.has(f.id)||!window.SparrowLibrary.catalogueFilm(f))continue;
    done.add(f.id);
    ["writers","cast"].forEach(kind=>SparrowPeople.creditIds(f[kind],f[kind+"Zh"],PEOPLE_IDX).forEach(e=>{
      if(!e.id)return;let a=m.get(e.id);if(!a)m.set(e.id,a=[]);
      let r=a.find(y=>y.f===f);if(!r)a.push(r={f,roles:[]});const role=creditRole(f,kind);if(!r.roles.includes(role))r.roles.push(role);
    }));
  }
  PEOPLE_CREDITS=m;PEOPLE_CREDITS_KEY=key;return m;
}
function filmDirLinks(){if(!PEOPLE_IDX)loadPeople().then(idx=>{if(idx&&activeRoute.startsWith("film-"))refreshDirLinks();});}
/* 一部影片所有导演（含联合导演）的编号，按资料版本缓存；推荐「同导演」也用它 */
let PEOPLE_IDS=new Map(),PEOPLE_IDS_KEY="";
function filmDirIds(f){
  if(!PEOPLE_IDX||!f)return [];
  const key=dataSignature+":"+LANG;if(PEOPLE_IDS_KEY!==key){PEOPLE_IDS=new Map();PEOPLE_IDS_KEY=key;}
  let ids=PEOPLE_IDS.get(f.id);
  if(!ids){ids=[...new Set(dirEntries(f,false).concat(dirEntries(f,true)).map(e=>e.id).filter(Boolean))];PEOPLE_IDS.set(f.id,ids);}
  return ids;
}
/* 人物编号 → 片库里这位导演执导（含联合导演）的影片；活动、联映组合不算，同一部片只算一次 */
function personFilmMap(){
  const key=dataSignature+":"+FILMS.length+":"+LANG;
  if(PEOPLE_FILMS&&PEOPLE_KEY===key)return PEOPLE_FILMS;
  const m=new Map(),done=new Set();
  for(const x of FILMS){
    const f=F[x.id]||x;
    if(done.has(f.id)||!window.SparrowLibrary.catalogueFilm(f))continue;
    done.add(f.id);
    filmDirIds(f).forEach(id=>{let a=m.get(id);if(!a)m.set(id,a=[]);a.push(f);});
  }
  PEOPLE_FILMS=m;PEOPLE_KEY=key;return m;
}
const personSeen=id=>{const w=watched[id];return !!(w&&!w.del&&w.d);};
function personPage(id){
  topEl.innerHTML=`<div class="row"><button class="back" data-back><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m15 6-6 6 6 6"/></svg>返回</button><span class="sp"></span><span class="pill">导演</span></div>`;
  if(!PEOPLE_IDX){
    main.innerHTML=`<p class="muted" style="padding:40px 0;text-align:center">${esc(tr("加载中…"))}</p>`;
    loadPeople().then(idx=>{if(activeRoute!=="person-"+id)return;if(idx)personPage(id);else main.innerHTML=`<p class="muted" style="padding:40px 0;text-align:center">${esc(tr("导演资料没有加载出来，请稍后再试。"))}</p>`;});
    return;
  }
  const p=PEOPLE_IDX.byId[id];
  if(!p){notFoundPage("person");return;}
  try{routeMeta(activeRoute);}catch(e){}
  const en=LANG==="en",films=(personFilmMap().get(id)||[]).slice().sort((a,b)=>(b.y||0)-(a.y||0)||String(a.cn).localeCompare(String(b.cn),en?"en":"zh"));
  const solo=films.filter(f=>dirEntries(f,false).length===1&&!f.coDirector);
  const profile=PEOPLE_PROFILES[id]||{},life=(en?profile.lifeEn:profile.life)||(solo.find(f=>f.dirLife)||{}).dirLife||"";
  const name=en?(p.o||p.cn):p.cn, other=en?(p.o?p.cn:""):(p.o||"");
  /* 也译作：只列真正不同的写法（只差间隔号、空格、大小写的不算） */
  const alts=(p.alt||[]).filter(a=>en?/[A-Za-z]/.test(a)&&SparrowPeople.enKey(a)!==SparrowPeople.enKey(p.o||""):/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(a)&&SparrowPeople.cnKey(a)!==SparrowPeople.cnKey(p.cn));
  const seen=films.filter(f=>personSeen(f.id)).length, upcoming=films.filter(f=>nextShow(f)).length;
  const count=en?`${films.length} ${films.length===1?"film":"films"} in the library${seen?`, ${seen} seen`:""}${upcoming?`, ${upcoming} screening soon`:""}`
    :`片库里有 ${films.length} 部${seen?`，你看过 ${seen} 部`:""}${upcoming?`，${upcoming} 部有排片`:""}`;
  const cols=window.SparrowLibrary.posterColumns(innerWidth,innerHeight);
  const card=(f,roles)=>{const ns=nextShow(f),s=personSeen(f.id),sub=[f.y,...(Array.isArray(roles)?roles:[]).map(r=>tr(r))].filter(Boolean).join(" · ");
    return `<div class="pw-cell"><a class="pw-card pp-card" href="#film-${esc(f.id)}" aria-label="${esc(f.cn+(f.y?" ("+f.y+")":""))}"><div class="pw-poster"><span class="pw-placeholder">${esc(f.cn)}</span>${pst(f.id)?pimg(f.id,360,'loading="lazy" class="pw-image" alt=""'):""}${s?`<span class="pp-seen">${esc(tr("已看"))}</span>`:""}</div><span class="pp-cap"><b>${esc(f.cn)}</b>${sub?`<small>${esc(sub)}</small>`:""}${ns?`<small class="pp-next"><em>${esc(tr("下一场"))} ${esc(ns.d)} ${esc(tr(wk(ns.d)))}</em></small>`:""}</span></a></div>`;};
  /* 做编剧、主演、出镜的影片（不含上面已列的执导作品），每部注明担任什么 */
  const also=(personCreditMap().get(id)||[]).filter(x=>!films.includes(x.f)).sort((a,b)=>(b.f.y||0)-(a.f.y||0)||String(a.f.cn).localeCompare(String(b.f.cn),en?"en":"zh"));
  const alsoRoles=[...new Set(also.flatMap(x=>x.roles))];
  /* 头像：有照片用照片（维基共享资源，下方注明作者和授权），没有就显示名字的第一个字 */
  const ph=PEOPLE_PHOTOS[id],credit=ph?SparrowPeople.photoCredit(ph,en):"";
  const avatar=`<div class="pp-avatar" aria-hidden="true"><span>${esc(SparrowPeople.initial(p,en))}</span>${ph?`<img src="${esc(ph.f)}" alt="" loading="lazy" decoding="async">`:""}</div>`;
  main.innerHTML=`<section class="view gut person-page" data-person="${esc(id)}"><div class="page-heading pp-head">${avatar}<div class="pp-headt"><small>DIRECTOR</small><h1 class="sec">${esc(name)}</h1>${other||life?`<p class="pp-meta">${[other,life].filter(Boolean).map(esc).join(" · ")}</p>`:""}${alts.length?`<p class="pp-meta pp-alt">${esc(tr("也译作"))} ${alts.map(esc).join(en?", ":"、")}</p>`:""}${credit?`<p class="pp-credit">${ph.src?`<a href="${esc(ph.src)}" target="_blank" rel="noopener">${esc(credit)}</a>`:esc(credit)}</p>`:""}</div></div>
  <p class="pw-hint pp-count">${esc(count)}</p>
  ${films.length?`<div class="pw-grid" style="--cols:${cols}">${films.map(f=>card(f)).join("")}</div>`:`<div class="empty-plan"><h3>${esc(profile.shorts&&profile.shorts.length?(en?"Short films included in the library":"片库收录于短片合辑"):tr("片库里暂时没有这位导演的影片"))}</h3></div>`}
  ${also.length?`<section class="pp-also"><h2 class="fd-st"><span>${esc(en?"Other credits":alsoRoles.join("、")+"作品")}</span><small>${also.length} ${en?(also.length===1?"FILM":"FILMS"):"部"}</small></h2><div class="pw-grid" style="--cols:${cols}">${also.map(x=>card(x.f,x.roles)).join("")}</div></section>`:""}
  <section class="fd-sec pp-bio" id="pp-bio" hidden><h2 class="fd-st"><span>导演介绍</span><small>DIRECTOR</small></h2><div class="fd-dcard"></div></section></section>`;
  main.querySelectorAll(".pw-image,.pp-avatar img").forEach(img=>img.addEventListener("error",()=>{img.hidden=true;const c=main.querySelector(".pp-credit");if(img.closest(".pp-avatar")&&c)c.hidden=true;}));
  personBio(id,solo,profile);
}
/* Director profiles: editorial biographies first, then the best individual source across full films and shorts.
   Joint film biographies are explicitly labelled; unavailable details never invent a personal career. */
async function personBio(id,solo,profile){
  const en=LANG==="en", entry=profile[en?"en":"zh"];
  let bio=entry&&entry.text||"";
  if(!bio&&entry&&entry.film){
    const f=F[entry.film];
    if(f){if(f._lite){try{await ensureFull(f);}catch(e){}}
      bio=(F[entry.film]||f).bio||"";
    }
  }
  if(activeRoute!=="person-"+id)return;
  if(bio&&entry&&entry.joint)bio=(en?"Joint filmmaking background (not an individual biography):":"合作影片的创作背景（并非个人独立履历）：")+"\n\n"+bio;
  if(!bio){
    for(const f of solo.slice(0,4)){
      if(f._lite){try{await ensureFull(f);}catch(e){}}
      if(activeRoute!=="person-"+id)return;
      if((F[f.id]||f).bio){bio=(F[f.id]||f).bio;break;}
    }
  }
  const shortList=(profile.shorts||[]).map(x=>(en?x.titleEn:"《"+x.title+"》")+(x.y?" ("+x.y+")":""));
  if(shortList.length)bio=[bio,(en?"Short films included in the library: ":"片库收录短片：")+shortList.join(en?", ":"、")].filter(Boolean).join("\n\n");
  if(!bio&&id!=="to-be-revealed")bio=en?"An individual biography is being researched. The catalogue credits shown here are available in the meantime.":"个人独立履历仍在核实，现阶段可先查看片库中已收录的作品与演职员记录。";
  const sec=main.querySelector("#pp-bio");if(!sec||!bio)return;
  sec.querySelector(".fd-dcard").innerHTML=paragraphsHTML(bio);sec.hidden=false;
}
function personTitle(id){const p=PEOPLE_IDX&&PEOPLE_IDX.byId[id];return p?(LANG==="en"?(p.o||p.cn):p.cn):"";}
