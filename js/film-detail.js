/* js/film-detail.js — 影片详情页：荣誉、外链、评分、放映场次与筛选、购票码。
   网站脚本按功能拆成 js/*.js，按 index.html 里的顺序加载；部署时 tools/build-assets.js 按同样顺序合并成一个 app.js。 */

function honorHTML(x){const i=x.indexOf("｜");const t=i>0?x.slice(0,i):"",rest=i>0?x.slice(i+1):x;const m=rest.match(/^(\d{4})\s*(.*)$/);const yr=m?m[1]:"",body=m?m[2]:rest;const cls=t==="获奖"?"win":t==="提名"?"nom":/评选|入选/.test(t)?"list":"sel";const parts=body.split(" · ");return `<li class="fd-honor ${cls}"><span class="fd-ht">${esc(t||"荣誉")}</span><span class="fd-hy">${esc(yr)}</span><span class="fd-hb"><b>${esc(parts[0])}</b>${parts.length>1?`<small>${esc(parts.slice(1).join(" · "))}</small>`:""}</span></li>`;}
const EXT_ARROW='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>';
function extLinksHTML(f){const l=f.links||{},en=encodeURIComponent(f.en||f.o||f.cnZh||f.cn),zh=encodeURIComponent(f.cnZh||f.cn),y=f.y?" "+f.y:"";
  const items=[["Letterboxd",l.lb?`https://letterboxd.com/film/${l.lb}/`:l.imdb?`https://letterboxd.com/imdb/${l.imdb}`:`https://letterboxd.com/search/films/${en}${encodeURIComponent(y)}/`,!!(l.lb||l.imdb),"在 Letterboxd 上查看"],
    ["IMDb",l.imdb?`https://www.imdb.com/title/${l.imdb}/`:`https://www.imdb.com/find/?q=${en}${encodeURIComponent(y)}&s=tt`,!!l.imdb,"在 IMDb 上查看"],
    ["豆瓣",l.douban?`https://movie.douban.com/subject/${l.douban}/`:`https://search.douban.com/movie/subject_search?search_text=${zh}`,!!l.douban,"在豆瓣上查看"]];
  return `<nav class="fd-ext" aria-label="外部评分与影评">${items.map(([n,u,exact,lab])=>`<a class="fd-extl" href="${u}" target="_blank" rel="noopener noreferrer"${exact?"":' title="打开该站搜索结果"'}><span>${lab}</span>${EXT_ARROW}</a>`).join("")}</nav>`;}
function noticeHTML(f){const ws=f.warnings||[],r=f.contentReview||{};return `<section class="fd-block fd-notes"><h3 class="fd-h">内容提示 <small>CONTENT NOTES</small></h3><div class="fd-content-card"><p class="fd-content-summary">${ws.length?ws.map(esc).join(' · '):tr('现有资料未确认特别提示内容。')}</p><details class="fd-notice-scope"><summary>提示说明</summary><p>${esc(f.contentNote||tr('具体内容尚待核实，不代表没有敏感内容或适合所有年龄。'))}</p><p>${r.sensory==='flashing'?tr('已查到闪烁影像提示；光敏观众请谨慎选择。'):tr('闪烁与突发音量尚未核实；有需要请提前询问影院。')}${tr('提示可能涉及轻微剧透，不是官方分级。')}</p></details></div></section>`;}
function ratingsHTML(f){if(!(f.r||[]).length)return "";const R=[["豆瓣",10],["IMDb",10],["烂番茄",100],["MTC",100],["Letterboxd",5]];return `<div class="fd-ratings">${f.r.map((v,i)=>{const na=v==null;const shown=na?"—":i===2?v+"%":i===4?v.toFixed(1):(i<2?Number(v).toFixed(1):v);const pct=na?0:Math.max(0,Math.min(100,v/R[i][1]*100));return `<div class="fd-rt${na?" na":""}"><span class="fd-rl">${R[i][0]}</span><b aria-label="${R[i][0]} ${na?"暂无评分":shown}">${shown}</b><span class="fd-rbar"><i style="width:${pct}%"></i></span></div>`;}).join("")}</div>`;}
function giftsHTML(f){const g=f.gifts||[];return `<section class="fd-block fd-gifts"><h3 class="fd-h">伴手礼周边 <small>${g.length?"GIFTS":"待公布"}</small></h3>${g.length?g.map(x=>`<div class="fd-gift">${x.label?`<b class="fd-gl">${esc(x.label)}</b>`:""}<ul>${x.items.map(i=>`<li>${esc(i)}</li>`).join("")}</ul></div>`).join("")+`<p class="fd-gnote">数量有限，以影院现场发放为准。</p>`:`<div class="fd-noshow"><b>伴手礼信息待公布</b><span>公布后会更新到这里。</span></div>`}</section>`;}
function qaPanelHTML(f){const ready=!!(f.qaStart&&f.qaEnd&&f.qaGuest);return `<section class="fd-block fd-qa-section"><h3 class="fd-h">映后交流 <small>POST-SCREENING</small></h3><div class="fd-qa-panel${ready?"":" fd-qa-empty"}"><div class="fd-qa-panel-head"><span class="fd-qa-label">✦ ${ready?"映后交流 · DIRECTOR Q&A":"映后信息"}</span>${ready?`<b class="fd-qa-time">${esc(f.qaStart)} – ${esc(f.qaEnd)}</b>`:""}</div><div class="fd-qa-panel-body">${ready?esc(f.qaGuest):Object.values(f.screeningNotes||{}).some(x=>x.includes("映后"))?"映后活动安排见各场次备注，嘉宾以实际到场为准。":"暂无映后交流安排"}</div></div></section>`;}
function pastRowHTML(s,f){const [m,d]=s.d.split("/"),v=VN[s.v]||{},h=(v.halls||[]).find(x=>x.id===s.h),date=`${typeof year==="function"?year(s.d,s.year):showDate(s).getFullYear()}.${m.padStart(2,"0")}.${d.padStart(2,"0")}`,place=[v.city?tr(v.city):"",stripCity(v.short||v.brand||v.name||"",v),h?hShort(h):""].filter(Boolean).join(" · "),time=s.t,programme=PG[s.p||f.prog]?.name||"",label=[place,programme].filter(Boolean).join(" · ");return `<div class="fd-prow" title="${esc(date+" "+time+" "+label)}"><span class="fd-pd">${date}</span><span class="fd-pt">${time}</span><span class="fd-pp">${esc(label)}</span></div>`;}
function pastShowsHTML(allShows,f,hasUp){const L=allShows.filter(s=>isPast(s)&&keepPast(PG[s.p])).sort((a,b)=>showDate(a)-showDate(b));if(!L.length)return "";return `<details class="fd-past"${hasUp?"":" open"}><summary>已放映 ${L.length} 场 <i>▾</i></summary>${L.map(s=>pastRowHTML(s,f)).join("")}</details>`;}
/* 影片页放映场次筛选：「只看我的」适用所有有待映场次的影片；院线片另可按日期、影院多选筛选（只影响本页显示；换一部影片自动清空） */
let FSF={id:'',d:[],v:[],mine:false};
const isCinemaFilm=f=>filmProgsOf(f).some(x=>x.p&&x.p.kind==='院线')||SH.some(x=>x.id===f.id&&PG[x.p]&&PG[x.p].kind==='院线');
const sfPicked=s=>typeof picked!=="undefined"&&typeof keyOf==="function"&&picked.has(keyOf(s));
function sfState(f){if(FSF.id!==f.id)FSF={id:f.id,d:[],v:[],mine:false,open:false};return FSF;}
function sfApply(f,shows){const st=sfState(f);return shows.filter(x=>(!st.mine||sfPicked(x))&&(!st.d.length||st.d.includes(x.d))&&(!st.v.length||st.v.includes(x.v)));}
function sfMineCount(shows){return shows.filter(sfPicked).length;}
function showMineHTML(f,shows){if(!shows.length)return "";const st=sfState(f),n=sfMineCount(shows),off=!n&&!st.mine;/* 本片一场都没加入时置灰（已打开时仍可关掉） */return `<button type="button" class="mine-chip fd-mine-chip${st.mine?" on":""}" data-sf-mine aria-pressed="${st.mine}"${off?` disabled title="${esc(tr("还没有加入本片的场次"))}"`:""}><i aria-hidden="true">✓</i>${tr("只看我的")}<small>${n}</small></button>`;}
function showCountText(f,shows){const n=sfApply(f,shows).length;return n===shows.length?tr(shows.length+" 场"):tr(n+" / "+shows.length+" 场");}
/* 场次折叠：筛选后仍多于 SH_FOLD 场时只显示前 SH_SHOW 场（时间最近的），其余收进「展开其余 N 场」；展开状态记在 FSF.open，换一部影片清零 */
const SH_FOLD=4,SH_SHOW=3;
function showFoldHTML(f,list){const st=sfState(f),hid=list.length-SH_SHOW,open=!!st.open;
 const rest=list.slice(SH_SHOW),last=rest[rest.length-1],span=last&&rest[0].d!==last.d?rest[0].d+"–"+last.d:(last?last.d:"");
 return list.slice(0,SH_SHOW).map(x=>screeningHTML(x,f)).join("")+`<div id="fd-showmore" class="fd-showmore"${open?"":" hidden"}>${rest.map(x=>screeningHTML(x,f)).join("")}</div><button type="button" class="fd-shfold${open?" on":""}" data-shfold aria-expanded="${open}" aria-controls="fd-showmore">${open?`<b>${tr("收起")}</b><small>${tr("只看最近 "+SH_SHOW+" 场")}</small>`:`<b>${tr("展开其余 "+hid+" 场")}</b><small>${esc(span)}</small>`}<i aria-hidden="true">${filterChevron}</i></button>`;}
function showListHTML(f,shows){const st=sfState(f),list=sfApply(f,shows);if(list.length>SH_FOLD)return showFoldHTML(f,list);if(list.length)return list.map(x=>screeningHTML(x,f)).join("");if(st.mine&&!sfMineCount(shows))return `<div class="fd-noshow"><b>${tr("你还没有加入本片的排片")}</b><span><button type="button" class="text-button" data-sf="reset">${tr("查看全部场次")}</button></span></div>`;if(st.mine)return `<div class="fd-noshow"><b>${tr("当前筛选下没有你加入的场次")}</b><span><button type="button" class="text-button" data-sf="reset">${tr("清除筛选")}</button></span></div>`;return `<div class="fd-noshow"><b>${tr("所选日期和影院暂无场次")}</b><span><button type="button" class="text-button" data-sf="reset">${tr("清除筛选")}</button></span></div>`;}
function sfVenueName(id,cities){const v=VN[id]||{};const n=stripCity(v.short||v.brand||v.name||id,v);return cities.size>1&&v.city?tr(v.city)+" · "+n:n;}
function sfDims(f,shows){const dates=[...new Set(shows.map(x=>x.d))],vs=VENUES.map(v=>v.id).filter(id=>shows.some(x=>x.v===id));return {dates,vs,cities:new Set(vs.map(v=>VN[v]&&VN[v].city))};}
function showFilterHTML(f,shows){
 if(!isCinemaFilm(f))return "";const st=sfState(f),{dates,vs,cities}=sfDims(f,shows);if(dates.length<2&&vs.length<2)return "";
 const dl=d=>{const x=shows.find(y=>y.d===d);return d+" "+tr(typeof wk==="function"?wk(d,x&&x.year):WK[showDate(x).getDay()]);};
 const sum=(sel,all,lab,unit)=>!sel.length?tr(all):sel.length===1?lab(sel[0]):lab(sel[0])+(LANG==="en"?" +"+(sel.length-1):" 等 "+sel.length+" "+unit);
 const cells=[];if(dates.length>1)cells.push(["date","放映日期",sum(st.d,"全部日期",dl,"天"),st.d.length]);if(vs.length>1)cells.push(["venue","影院",sum(st.v,"全部影院",v=>sfVenueName(v,cities),"家"),st.v.length]);
 const n=sfApply(f,shows).length,on=st.d.length+st.v.length>0;
 return `<div class="fd-sf" data-sf-film="${esc(f.id)}"><div class="schedule-filterbar fd-sf-bar" style="grid-template-columns:repeat(${cells.length},minmax(0,1fr))" aria-label="${tr("场次筛选")}">${cells.map(([k,label,val,c])=>`<button type="button" class="schedule-filter${c?" active":""}" data-showf-filter="${k}" aria-haspopup="dialog" aria-label="${esc(tr(label)+"："+val)}"><span><small>${tr(label)}</small><b>${esc(val)}</b></span>${filterChevron}</button>`).join("")}</div>${on?`<p class="fd-sf-note">${tr("已筛选")} <b>${n} / ${shows.length}</b> ${tr("场")} · <button type="button" class="text-button" data-sf="reset">${tr("清除")}</button></p>`:""}</div>`;}
function showfRows(type){const f=F[FSF.id];if(!f)return [];const shows=SH.filter(x=>x.id===f.id&&!isPast(x)),st=sfState(f),{dates,vs,cities}=sfDims(f,shows);
 if(type==="date")return [{id:"all",name:tr("全部日期"),sub:tr(shows.length+" 场"),selected:!st.d.length},...dates.map(d=>{const xs=shows.filter(x=>x.d===d);return {id:d,name:d+" "+tr(typeof wk==="function"?wk(d,xs[0]&&xs[0].year):WK[showDate(xs[0]).getDay()]),sub:tr(xs.length+" 场")+" · "+xs.map(x=>x.t).join(" "),selected:st.d.includes(d)};})];
 return [{id:"all",name:tr("全部影院"),sub:tr(shows.length+" 场"),selected:!st.v.length},...vs.map(v=>{const xs=shows.filter(x=>x.v===v),V=VN[v]||{};return {id:v,name:sfVenueName(v,cities),sub:[cities.size>1?"":tr(V.city||""),tr(xs.length+" 场")].filter(Boolean).join(" · "),selected:st.v.includes(v)};})];}
function sfRerender(){const f=F[FSF.id];if(!f)return;const shows=SH.filter(x=>x.id===f.id&&!isPast(x)),bar=document.querySelector(".fd-sf"),mine=document.querySelector("[data-sf-mine]"),list=document.getElementById("fd-showlist"),cnt=document.getElementById("fd-showcount");
 if(bar)bar.outerHTML=showFilterHTML(f,shows);if(mine)mine.outerHTML=showMineHTML(f,shows);if(list)list.innerHTML=showListHTML(f,shows);if(cnt)cnt.textContent=showCountText(f,shows);}
document.addEventListener("click",e=>{const b=e.target.closest("[data-shfold]");if(!b)return;const f=F[FSF.id];if(!f)return;const st=sfState(f);st.open=!st.open;const list=document.getElementById("fd-showlist");if(!list)return;
 list.innerHTML=showListHTML(f,SH.filter(x=>x.id===f.id&&!isPast(x)));const nb=list.querySelector("[data-shfold]");if(!nb)return;nb.focus({preventScroll:true});
 /* 收起后按钮回到第 3 场下面；若已在屏幕上方，滚回去，别让人停在一片空白里 */if(!st.open){const r=nb.getBoundingClientRect();if(r.top<0||r.bottom>innerHeight)nb.scrollIntoView({block:"center",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});}});
document.addEventListener("click",e=>{const m=e.target.closest("[data-sf-mine]");if(m){const f=F[FSF.id];if(!f)return;const st=sfState(f);st.mine=!st.mine;sfRerender();return;}const t=e.target.closest("[data-showf-filter]");if(t){openScheduleSelector(t.dataset.showfFilter,"showf");return;}const b=e.target.closest("[data-sf]");if(!b)return;const f=F[FSF.id];if(!f)return;const st=sfState(f);st.d=[];st.v=[];st.mine=false;sfRerender();});
function screeningHTML(s,f){const k=keyOf(s),yes=picked.has(k),gone=isPast(s);const [m,d]=s.d.split("/");const mapUrl=typeof SparrowPlanner!=="undefined"?SparrowPlanner.mapURL(VN[s.v]):"";const aud=typeof SparrowScreenings!=="undefined"?SparrowScreenings.audienceType(s,f):"public",audLbl=(aud==="industry"||aud==="press")?SparrowScreenings.audienceLabel(aud,LANG==="en"):"";const acc=typeof SparrowScreenings!=="undefined"?SparrowScreenings.accessList(s,f,VN[s.v]):[];return `<div class="fd-ticket${gone?" past":""}"><div class="fd-tdate fc" style="--h:${fhue(s.id)}"><small>${m}月</small><b>${d}</b><span>${wk(s.d,s.year)}</span></div><div class="fd-tbody"><div class="fd-ttime"><b>${s.t}</b><span>–</span><b class="end">${f.minTbd?"":fmt(toMin(s.t)+durationOf(s))}</b>${gone?'<em class="fd-gone">已放映</em>':""}${audLbl?`<em class="aud-tag">${esc(audLbl)}</em>`:""}${acc.length?`<em class="acc-pill" title="${esc(acc.map(tr).join(" · "))}">${esc(tr("无障碍"))}</em>`:""}</div><small class="fd-place"><span>${placeHTML(s)}</span>${mapUrl?`<a class="fd-map" href="${esc(mapUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(tr("在地图中打开")+" "+(VN[s.v]?.name||""))}">📍 ${tr("地图")}</a>`:""}</small>${subTagHTML(f.screeningNotes?.[k])}${(PG[s.p]&&filmProgsOf(f).length>1)?`<span class="fd-sprog">${esc(PG[s.p].name)}</span>`:""}${f.screeningNotes?.[k]?noteHTML(f.screeningNotes[k]):""}${preWarnHTML(s)}<div class="fd-tact"><button class="fd-add${yes?" on":""}" data-plan="${esc(k)}" aria-pressed="${yes}">${yes?"✓ 已加入排片":"+ 加入排片"}</button><button class="fd-see" data-jump="${k}">在排片中查看</button>${gone?"":`<button class="fd-see fd-remind" data-remind="${esc(k)}" title="${esc(tr("下载日历文件，开场前 1 小时提醒"))}">⏰ 提醒我</button>`}</div></div></div>`;}
// 购票码：影片自带的购票码 + 所属各专题的购票码（跨影展影片会有多张，按专题标注）
const TK={};
// 购票码是否显示（按专题分开算）：专题已结束或影片已下映不显示；影展专题里这部片在该专题还有未散场的场次、或场次还没公布时显示，全部放完就隐藏，补了加场会自动重新出现。院线专题不录全部场次，沿用「本片任一场未散场或尚无场次」
function ticketLive(f,p){
  p=p||PG[f.prog]; if(p&&progStatus(p)==="ended") return false;
  if(f.ended) return false;
  if(f.cinEnded&&p&&p.kind==="院线") return false; // 院线专题已结束（只剩影展场次）时不显示院线购票码
  const all=SH.filter(s=>s.id===f.id),mine=p&&p.kind!=="院线"?all.filter(s=>(s.p||f.prog)===p.id):all;
  return !mine.length||mine.some(s=>!isPast(s));
}
function ticketsOf(f){
  if(f.ev) return f.ticket&&ticketLive(f)?[{ticket:f.ticket,ticketPlatform:f.ticketPlatform,ticketHint:f.ticketHint,ticketLabel:f.ticketLabel,p:PG[f.prog]}]:[];
  const out=[],seen=new Set(),add=(t,p)=>{if(!t.ticket||seen.has(t.ticket))return;seen.add(t.ticket);out.push(Object.assign({},t,{p}));};
  if(f.ticket&&ticketLive(f)) add({ticket:f.ticket,ticketPlatform:f.ticketPlatform,ticketHint:f.ticketHint,ticketLabel:f.ticketLabel},PG[f.prog]);
  (f.tickets||[]).forEach(t=>{const p=PG[t.prog];if(p&&ticketLive(f,p))add(t,p);}); // 同一部影片在其他专题另有报名码：{prog,ticket,ticketLabel,ticketHint,ticketPlatform}
  (typeof filmProgsOf==="function"&&F[f.id]?filmProgsOf(f):[]).forEach(({p})=>{if(p.ticket&&ticketLive(f,p)&&!(f.hideProgTickets||[]).includes(p.id))add({ticket:p.ticket,ticketPlatform:p.ticketPlatform,ticketHint:p.ticketHint,ticketUrl:p.ticketUrl,ticketLabel:p.ticketLabel},p);});
  return out;
}
function ticketCardHTML(t,cn,key,tag){TK[key]=Object.assign({cn},t);const w=t.ticketLabel||'购票',sw=t.ticketUrl?'购票':w;const act=t.ticketUrl?`<a class="ticket-expand" href="${esc(t.ticketUrl)}" target="_blank" rel="noopener">${esc(w)} ↗</a>`:`<button class="ticket-expand" data-ticket="${esc(key)}">查看${w}码 ↗</button>`;return `<section class="ticket-card" aria-label="${esc(cn)}${w}"><div class="ticket-copy"><small>BOOK YOUR SEAT${tag?` · ${esc(tag)}`:""}</small><h2>银幕见</h2><p>${esc(t.ticketPlatform||"微信")}扫码${sw}<br>${esc((t.ticketHint||"麻雀映画小程序").replace(/^淘票票扫码购票\s*[·・]?\s*/,""))}</p>${act}</div><button class="ticket-code" data-ticket="${esc(key)}" aria-label="放大${esc(cn)}${sw}码"><img src="${t.ticket}" alt="${esc(cn)}${sw}码" width="430" height="430"></button></section>`;}
function ticketHTML(f){const ts=ticketsOf(f),multi=ts.length>1||(typeof filmProgsOf==="function"&&filmProgsOf(f).length>1);return ts.map((t,i)=>ticketCardHTML(t,f.cn,f.id+"#"+i,multi&&t.p?t.p.name:"")).join("");} // 跨影展影片只剩一张购票码时也标出是哪个影展
document.addEventListener('click',e=>{const b=e.target.closest('[data-ticket]');if(!b)return;const f=TK[b.dataset.ticket],src=f&&f.ticket;if(!f||!src)return;const w=f.ticketLabel||'购票';document.getElementById('ticket-modal')?.remove();const d=document.createElement('dialog');d.id='ticket-modal';d.className='ticket-modal';d.setAttribute('aria-label',f.cn+w);d.innerHTML=`<header><h2>${esc(f.cn)} · ${w}</h2><button class="ticket-close" aria-label="关闭${w}码">×</button></header><img src="${src}" alt="${esc(f.cn)}${w}码"><p>${esc(f.ticketHint||"微信内可长按图片识别。其他浏览器请先保存图片，再用微信「扫一扫」从相册选择。")}</p><a class="primary-button ticket-save" href="${src}" download="${esc(f.cn)}-${w}码.${src.endsWith(".jpg")?"jpg":"png"}">保存${w}码</a>`;document.body.append(d);d.querySelector('.ticket-close').onclick=()=>d.close();d.onclick=ev=>{if(ev.target===d){const r=d.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)d.close();}};d.addEventListener('close',()=>{d.remove();if(b.isConnected)b.focus({preventScroll:true});});d.showModal();});

/* 片单里相似的片（2026-12-10）：只在本片所在、仍在进行或即将开始的影展片单里，按口味标签找相近的影片（shared/moods.js similar）。
   标签由 AI 根据简介估算，「怎么匹配的」里写明本片口味与打分规则、仅供参考，做法同内容提示的「提示说明」。
   这里列出的影片不再出现在下面的「看完再看」里，免得重复。 */
function similarItems(f){
  if(!f||f.ev||typeof SparrowMoods==="undefined"||typeof FILMS==="undefined")return [];
  return SparrowMoods.similar(f,{films:FILMS.filter(SparrowLibrary.catalogueFilm),programmes:PROGRAMMES,live:p=>progStatus(p)!=="ended",shows:SH,isPast,showDate},4);
}
function similarHTML(f,items){
  if(!items.length)return "";
  const mine=SparrowMoods.of(f).map(t=>tr(t)).join(" · ");
  return `<section class="fd-sec fd-rec fd-sim" id="fd-sim"><h2 class="fd-st"><span>片单里相似的片</span><small>SIMILAR IN THE LINEUP</small></h2><div class="rec-list">${items.map(it=>{
    const x=it.film,on=typeof isWant==="function"?isWant(x.id):false,seen=!!(watched[x.id]&&!watched[x.id].del&&watched[x.id].d);
    const why=tr("同为")+(LANG==="en"?" ":"")+it.moods.map(t=>tr(t)).join(" · ");
    const slot=it.nextShow?`${it.nextShow.d} ${it.nextShow.t}`:tr("场次待公布");
    const subParts=[esc(why),`<span class="rec-slot mono">${esc(slot)}</span>`].join(`<span class="rec-sep">·</span>`);
    const act=seen
      ? `<span class="rec-seen">${esc(tr("已看"))}</span>`
      : `<button type="button" class="rec-star${on?" on":""}" data-rec-want="${esc(x.id)}" aria-pressed="${on}" aria-label="${esc(on?tr("已想看"):tr("想看"))}" title="${esc(on?tr("已想看"):tr("想看"))}">${on?"★":"☆"}</button>`;
    return `<div class="rec-row"><button type="button" class="rec-go" data-film="${esc(x.id)}"><span class="rec-thumb">${pst(x.id)?pimg(x.id,360,`alt="" loading="lazy"`):`<span class="rec-ph" style="background:${REG[x.reg].c}">${esc(x.cn[0])}</span>`}</span><span class="rec-copy"><span class="rec-head"><b class="rec-title">${esc(x.cn)}</b>${it.lastChance?`<em class="rec-last">${esc(tr("最后一场"))}</em>`:""}</span><span class="rec-sub">${subParts}</span></span></button>${act}</div>`;
  }).join("")}</div><details class="fd-notice-scope"><summary>${esc(tr("怎么匹配的"))}</summary><p>${esc(tr("本片口味："))}${esc(mine)}</p><p>${esc(tr("口味标签由 AI 根据影片简介估算。只在本片所在、仍在进行或即将开始的影展片单里找，至少要有一个相同的口味标签：每个相同标签 3 分，相同类型每个 1.5 分（最多算 2 个），同一单元再加 1 分。仅供参考，不是官方分类。"))}</p></details></section>`;
}
function recommendHTML(f,skip){
  if(!f||f.ev||typeof SparrowRecommend==="undefined"||typeof FILMS==="undefined")return "";
  const items=SparrowRecommend.forFilm(f,{
    films:FILMS.filter(x=>SparrowLibrary.catalogueFilm(x)&&!(skip&&skip.has(x.id))),shows:SH,programmes:PROGRAMMES,watched,want,picked,keyOf,isPast,showDate,
    overlaps:typeof showsOverlap==="function"?showsOverlap:null,
    tasteGet:typeof TC!=="undefined"&&TC&&typeof TC.get==="function"?id=>TC.get(id):null
  },4);
  if(!items.length)return "";
  return `<section class="fd-sec fd-rec" id="fd-rec"><h2 class="fd-st"><span>看完再看</span><small>NEXT UP</small></h2><div class="rec-list">${items.map(it=>{
    const x=it.film,on=typeof isWant==="function"?isWant(x.id):it.wanted;
    const why=it.reasons.slice(0,2).map(tr).join(" · ");
    const slot=it.nextShow?`${it.nextShow.d} ${it.nextShow.t}`:"";
    const subParts=[why,slot?`<span class="rec-slot mono">${esc(slot)}${it.fitsPlan?" ✓":""}</span>`:""].filter(Boolean).join(`<span class="rec-sep">·</span>`);
    const act=it.seen
      ? `<span class="rec-seen">${esc(tr("已看"))}</span>`
      : `<button type="button" class="rec-star${on?" on":""}" data-rec-want="${esc(x.id)}" aria-pressed="${on}" aria-label="${esc(on?tr("已想看"):tr("想看"))}" title="${esc(on?tr("已想看"):tr("想看"))}">${on?"★":"☆"}</button>`;
    return `<div class="rec-row"><button type="button" class="rec-go" data-film="${esc(x.id)}"><span class="rec-thumb">${pst(x.id)?pimg(x.id,360,`alt="" loading="lazy"`):`<span class="rec-ph" style="background:${REG[x.reg].c}">${esc(x.cn[0])}</span>`}</span><span class="rec-copy"><span class="rec-head"><b class="rec-title">${esc(x.cn)}</b>${it.lastChance?`<em class="rec-last">${esc(tr("最后一场"))}</em>`:""}</span>${subParts?`<span class="rec-sub">${subParts}</span>`:""}</span></button>${act}</div>`;
  }).join("")}</div></section>`;
}
function detail(id){
  const f=F[id]; if(!f){ notFoundPage("film"); return; }
  id=f.id;
  const col = REG[f.reg].c, P = pst(id);
  const allShows = SH.filter(x=>x.id===id), shows = allShows.filter(x=>!isPast(x));
  const screeningGroups = window.SparrowLibrary.screeningGroups(f.id,FILMS);
  const groupLinks = screeningGroups.map(group=>{
    const rows = SH.filter(x=>x.id===group.id).sort((a,b)=>showDate(a)-showDate(b));
    const partners = group.screeningParts.filter(id=>id!==f.id&&F[id]);
    // 联映：本片和其他影片同场连映，场次挂在联映条目上。未散场的场次照常可加入排片（加入的是这场联映），已放映的收进窄条
    const up = rows.filter(x=>!isPast(x)), past = rows.filter(x=>isPast(x));
    const head = `<div class="fd-noshow"><b>${esc(tr("联映场次"))}</b>${partners.length?`<span>${esc(tr("与"))} ${partners.map(id=>`<a class="text-button" href="#film-${esc(id)}">${esc(F[id].cn)}</a>`).join(" / ")} ${esc(tr("同场连映"))}</span>`:""}${up.length?"":past.map(x=>pastRowHTML(x,group)).join("")}</div>`;
    return head+up.map(x=>screeningHTML(x,group)).join("")+(up.length&&past.length?`<details class="fd-past"><summary>已放映 ${past.length} 场 <i>▾</i></summary>${past.map(x=>pastRowHTML(x,group)).join("")}</details>`:"");
  }).join("");
  const sib = FILMS.filter(x=>!x.screeningParts?.length&&(x.prog===f.prog||PG[f.prog]?.sections?.[x.id]||PG[f.prog]?.members?.includes(x.id))), idx = sib.indexOf(f), prev = sib[idx-1], next = sib[idx+1];
  topEl.innerHTML = `<div class="row"><button class="back" data-back><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m15 6-6 6 6 6"/></svg>返回</button><span class="sp"></span><span class="pill">${f.ev?esc(tr("活动场次")):String(idx+1).padStart(2,"0")+" / "+sib.length}</span></div>`;
  const syn = String(f.syn||""), long = syn.length > 220;
  const has = {syn:!!syn, watch:!!f.editorial||f.highlights.length>0, hon:f.honors.length>0, dir:!!(f.dir&&(f.bio||f.dirO||f.dirLife)), ctx:!!f.st};
  const sims = typeof similarItems==="function"?similarItems(f):[];
  const secs = [["fd-syn","剧情",has.syn],["fd-watch","荐片",has.watch],["fd-hon","荣誉",has.hon],["fd-dir","导演",has.dir],["fd-ctx","背景",has.ctx]].filter(x=>x[2]);
  const navBtn = (x,lab) => x?`<button class="fd-nb" data-film="${x.id}">${pst(x.id)?pimg(x.id,360,'alt=""'):`<span class="fd-nbs" style="background:${REG[x.reg].c}">${esc(x.cn[0])}</span>`}<span><small>${lab}</small><b>${esc(x.cn)}</b></span></button>`:"<span></span>";
  main.innerHTML = `<article class="fd" style="--fc:${col}">
  <header class="fd-hero">${P?pimg(id,360,'class="fd-bg" alt=""'):""}<div class="fd-shade"></div>
    <div class="fd-hin gut">
<div class="fd-progrow">${window.SparrowLibrary.featuredProgrammes(filmProgsOf(f),p=>{const [a,b]=progRange(p);return {status:progStatus(p),a,b};}).map(x=>`<button class="fd-prog" data-prog="${x.p.id}">${esc(x.p.kind)} · ${esc(x.p.name)} ›</button>${x.sec?`<span class="fd-unit"><i aria-hidden="true">◆</i><span class="sr-only">展映单元：</span>${esc(x.sec)}</span>`:""}`).join("")}</div>
      ${P?(filmArtwork(f).length>1?`<button type="button" class="fd-pp-btn" data-my-poster="${esc(id)}" aria-haspopup="dialog" aria-label="${esc(tr("我的海报"))}">${pimgMine(id,720,`class="fd-poster" alt="${esc(f.cn)} 海报"`)}<span class="fd-pp-badge">${tr("可换")} ${filmArtwork(f).length}</span></button>`:pimg(id,720,`class="fd-poster" alt="${esc(f.cn)} 海报"`)):`<div class="fd-poster fd-ph"><b>${esc(f.cn[0])}</b></div>`}
      <div class="fd-title">
        <div class="fd-eyebrow"><span class="fd-reg">${REG[f.reg].n}</span><span title="${esc([f.y,f.c].filter(Boolean).join(" · "))}">${[f.y,f.c].filter(Boolean).map(esc).join(" · ")}</span></div>
        <h1>${esc(f.cn)}</h1>
        ${f.cnDb&&LANG!=="en"&&f.cnDb!==f.cn?`<div class="fd-native">豆瓣译名 ${esc(f.cnDb)}</div>`:""}
        <div class="fd-orig">${esc(f.en||f.o||"")}</div>${f.o&&f.o!==f.cn&&f.o!==(f.en||f.o)?`<div class="fd-native">原名 ${esc(f.o)}</div>`:""}
        <div class="fd-chips">${f.version?`<span class="fd-ed">${esc(f.version)}</span>`:""}<span>${minText(f)}</span>${f.language?`<span>${esc(f.language)}</span>`:""}${f.genre.map(g=>`<span>${esc(g)}</span>`).join("")}</div>
        <div class="fd-acts"><button class="fd-act" type="button" data-share="f:${f.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>分享影片</button><button class="fd-act" type="button" data-sposter="f:${f.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 15l3-3 2 2 3-3"/><circle cx="9" cy="8" r="1.5"/></svg>分享海报</button></div>
      </div>
    </div>
  </header>
  <div class="fd-body gut">
    <aside class="fd-side">
      ${/* 顺序：先看场次、加入排片，再购票、记录观影，最后才是各家评分 */""}<section class="fd-block"><h3 class="fd-h${shows.length?" fd-h-shows":""}"><span>放映场次 <small id="fd-showcount">${shows.length?showCountText(f,shows):(screeningGroups.length?tr("联映场次"):allShows.length?"已放映":f.ended?"已下映":"排片待公布")}</small></span>${showMineHTML(f,shows)}</h3>${shows.length?showFilterHTML(f,shows)+`<div id="fd-showlist">${showListHTML(f,shows)}</div>`+pastShowsHTML(allShows,f,true):(allShows.length||!groupLinks)?`<div class="fd-noshow"><b>${allShows.length?"本片场次已全部放映结束":(f.ended?"已下映":f.release?esc(f.release):"上映信息待公布")}</b><span>${allShows.length?(pastShowsHTML(allShows,f,false)?"":"已放映的场次不再显示在这里。"):(f.ended?"本片院线放映已结束，麻雀观影护照未收录具体场次。":"麻雀观影护照收录的场次公布后会更新到这里，也可以先在各影院售票平台查看。")}</span></div>`+pastShowsHTML(allShows,f,false):""}${groupLinks}</section>
      ${ticketHTML(f)}
      ${f.ev?"":myRateHTML(f)}
      ${f.ev?"":ratingsHTML(f)}
      ${f.ev?"":extLinksHTML(f)}
      ${f.ev||f._lite?"":noticeHTML(f)}
      ${f.ev?"":qaPanelHTML(f)}
      ${giftsHTML(f)}
      <section class="fd-block"><h3 class="fd-h">影片信息</h3><dl class="fd-credits">${creditsHTML(f)}</dl></section>${f._lite?"":partsHTML(f)}
    </aside>
    <div class="fd-main">
      <nav class="fd-jump" aria-label="页面目录">${secs.map(([a,l])=>`<button data-scroll="${a}">${l}</button>`).join("")}</nav>
      ${f._lite?`<p class="fd-empty" role="status">影片介绍加载中…</p>`:!secs.length?`<p class="fd-empty">影片介绍整理中，排片与场次信息已可查看。</p>`:""}${!has.syn?"":`<section class="fd-sec" id="fd-syn"><h2 class="fd-st"><span>剧情简介</span><small>SYNOPSIS</small></h2><div class="fd-syn${long?" clamp":""}">${paragraphsHTML(syn)}</div>${long?`<button class="fd-more" data-expand>展开全文</button>`:""}</section>`}
      ${!has.watch?"":`<section class="fd-sec" id="fd-watch"><h2 class="fd-st"><span>荐片笔记</span><small>CURATOR'S NOTES</small></h2><ol class="fd-watch">${[f.editorial,...f.highlights].filter(Boolean).map((x,i)=>`<li><span>${String(i+1).padStart(2,"0")}</span><p>${esc(x)}</p></li>`).join("")}</ol></section>`}
      ${f.honors.length?`<section class="fd-sec" id="fd-hon"><h2 class="fd-st"><span>影展与荣誉</span><small>FESTIVALS & AWARDS</small></h2><ul class="fd-honors">${f.honors.map(honorHTML).join("")}</ul></section>`:""}
      ${!has.dir?"":`<section class="fd-sec" id="fd-dir"><h2 class="fd-st"><span>导演介绍</span><small>DIRECTOR</small></h2><div class="fd-dcard"><div class="fd-dhead"><span class="fd-av">${esc(f.dir[0])}</span><span><b>${esc(f.dir)}</b>${f.dirO&&f.dirO!==f.dir?`<small>${esc(f.dirO)}</small>`:""}${f.dirLife?`<small>${esc(f.dirLife)}</small>`:""}</span></div>${paragraphsHTML(f.bio)}</div></section>`}
      ${!has.ctx?"":`<section class="fd-sec" id="fd-ctx"><h2 class="fd-st"><span>创作背景</span><small>CONTEXT</small></h2><blockquote class="fd-ctx">${paragraphsHTML(f.st)}</blockquote></section>`}
      ${typeof similarHTML==="function"?similarHTML(f,sims):""}
      ${typeof recommendHTML==="function"?recommendHTML(f,new Set(sims.map(x=>x.film.id))):""}
      ${f.ev?"":`<nav class="fd-nav">${navBtn(prev,"上一部")}${navBtn(next,"下一部")}</nav>`}
    </div>
  </div>
  <div class="gut">${presentersHTML()}</div></article>`;
  fitHero(); document.fonts?.ready.then(fitHero);
}
// 头图：片名等文字较多时逐步缩小字号，使文字区上下与海报对齐（不超过海报高度）
function fitHero(){
  const t=main.querySelector('.fd-title'), p=main.querySelector('.fd-poster'); if(!t||!p) return;
  t.classList.remove('fd-tight'); const parts=[...t.querySelectorAll('h1,.fd-orig,.fd-native,.fd-chips span')]; parts.forEach(x=>x.style.fontSize='');
  const base=parts.map(x=>parseFloat(getComputedStyle(x).fontSize)), fits=()=>t.scrollHeight<=p.offsetHeight+1;
  for(let k=.94; !fits() && k>=.5; k-=.06) parts.forEach((x,i)=>x.style.fontSize=Math.max(x.tagName==='H1'?15:9.5, base[i]*k)+'px');
  t.classList.toggle('fd-tight', !fits());
}
window.addEventListener('resize',()=>{clearTimeout(fitHero.t);fitHero.t=setTimeout(fitHero,150);});
document.addEventListener("click",e=>{
  const rw=e.target.closest("[data-rec-want]");
  if(rw){const rid=rw.dataset.recWant,on=!isWant(rid);setWant(rid,on);if(on)stat('want',rid);rw.classList.toggle("on",on);rw.setAttribute("aria-pressed",String(on));const lb=on?tr("已想看"):tr("想看");rw.setAttribute("aria-label",lb);rw.title=lb;rw.textContent=on?"★":"☆";toast(on?tr("已加入想看 · 有新场次时会在片目标出"):tr("已移出想看"));return;}
  const s=e.target.closest("[data-scroll]");if(s){e.preventDefault();const t=document.getElementById(s.dataset.scroll);if(t){const top=t.getBoundingClientRect().top+window.scrollY-(document.getElementById("topbar").offsetHeight+12);window.scrollTo({top,behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"});}return;}
  const x=e.target.closest("[data-expand]");if(x){const b=x.previousElementSibling;b.classList.toggle("clamp");x.textContent=b.classList.contains("clamp")?"展开全文":"收起";}
});

/* 我的海报（2026-11-23）：影片页点大海报（这部片资料里有 2 张以上的图时）选一张，只改本人的影片页、海报墙、观影结算长图和典藏票根默认票面图。 */
function openMyPoster(id){ const f=F[id];if(!f)return; const arts=filmArtwork(f),cur=myPosterOf(f);
  document.getElementById("pp-sheet")?.remove();
  const d=document.createElement("dialog");d.id="pp-sheet";d.className="schedule-selector ticket-selector";d.setAttribute("aria-labelledby","pp-title");
  d.innerHTML=`<header class="selector-head"><h2 id="pp-title">${tr("我的海报")}</h2><button type="button" class="selector-close" data-pp="close" aria-label="${tr("关闭")}">×</button></header>
    <p class="pp-note">${tr("只改你自己看到的：影片页、海报墙、观影结算长图和典藏票根默认票面图。片目、排片和分享海报仍用主海报。")}</p>
    <div class="selector-results" role="listbox">${arts.map((a,i)=>`<button type="button" class="selector-option te-art-opt" role="option" aria-selected="${a===cur}" data-pp-pick="${esc(a)}"><img src="${esc(i===0?(pthumb(id,360)||a):a)}" alt="" loading="lazy"><span><b>${esc(artLabelText(filmArtLabel(f,a)))}</b></span><span class="selector-check" aria-hidden="true">${a===cur?"✓":""}</span></button>`).join("")}</div>`;
  document.body.appendChild(d);
  d.addEventListener("click",e=>{ if(e.target===d||e.target.closest('[data-pp="close"]')){d.close();return;}
    const b=e.target.closest("[data-pp-pick]");if(!b)return; const u=b.dataset.ppPick;d.close();if(u===cur)return;
    setMyPoster(id,u);route();toast(u===arts[0]?tr("已恢复主海报"):tr("已换成你选的海报")); });
  d.addEventListener("close",()=>{d.remove();document.querySelector(`[data-my-poster="${CSS.escape(id)}"]`)?.focus({preventScroll:true});});
  addEventListener("hashchange",()=>{if(d.open)d.close();},{once:true}); /* 弹层开着时换了页面（如按返回）就关掉 */
  d.showModal(); }
document.addEventListener("click",e=>{const b=e.target.closest("[data-my-poster]");if(b)openMyPoster(b.dataset.myPoster);});
