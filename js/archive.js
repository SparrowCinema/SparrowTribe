/* js/archive.js — 排片档案馆（2026-12-02）：整理排片（收进档案 / 存快照 / 直接删除）、当前排片里已散场场次折叠、整理提醒、
   档案书架（#archive，复用往期专题书脊）与档案详情（#archive=<id>）。规则在 shared/plan-archive.js，同步规则在 shared/psync.js 的 arch。
   网站脚本按功能拆成 js/*.js，按 index.html 里的顺序加载；部署时 tools/build-assets.js 按同样顺序合并成一个 app.js。 */
const ARCH_KEY='sparrow-plan-archive-v1',ARCH_DIS_KEY='sparrow-plan-tidy-dismiss-v1';
const AV=(zh,en)=>LANG==='en'?en:zh,APL=n=>n===1?'':'s';
let archCache=null,archRev=0,archPastOpen=false,archYear='',archCmp={};
function archAll(){if(!archCache){try{archCache=SparrowArchive.clean(JSON.parse(localStorage.getItem(ARCH_KEY)||'{}'));}catch{archCache={};}}return archCache;}
function archSave(next){const c=SparrowArchive.clean(next);if(archCache&&JSON.stringify(c)===JSON.stringify(archCache))return true;try{localStorage.setItem(ARCH_KEY,JSON.stringify(c));}catch{toast(AV('档案保存失败，请检查本机存储','Could not save the archive on this device'));return false;}archCache=c;archRev++;return true;}
const archCopy=()=>JSON.parse(JSON.stringify(archAll()));
// 同步：合并而不是覆盖（旧版云函数不认识 arch，返回的档案里没有这一项）
function archMergeIn(remote){return archSave(SparrowArchive.merge(archAll(),remote||{}));}
// 在本机把档案里的场次重新加进排片（排片表、影片页、恢复）：从档案的 out 里去掉，同步时就不会再被过滤掉
function archOnPlanSave(){const out=SparrowArchive.out(archAll()),hit=[...picked].filter(k=>out[k]);if(!hit.length)return;const a=archCopy();SparrowArchive.release(a,hit,Date.now());archSave(a);}
function archCount(){return SparrowArchive.list(archAll()).length;}

/* ---- 场次 → 档案行 ---- */
function archRowOf(s){const f=F[s.id]||{},k=keyOf(s);return {key:k,f:s.id,cn:f.cn||'',ed:f.version||'',min:durationOf(s),y:+s.year||new Date(now()).getFullYear(),iso:SparrowArchive.isoOf(k,s.year),t:s.t,v:s.v,h:s.h,city:(VN[s.v]||{}).city||''};}
function archPlace(v,h){const vn=VN[v],hl=vn&&(vn.halls||[]).find(x=>x.id===h);return {v:vn?(vn.short||vn.name):'',h:hl?(hl.short||hl.name):'',city:vn?vn.city||'':''};}
function archIsEvent(f){return !!(F[f]&&F[f].ev);}
function archFilmIds(f){const o=F[f];if(o&&o.ev)return [];if(o&&Array.isArray(o.screeningParts)&&o.screeningParts.length)return o.screeningParts.filter(id=>F[id]&&!F[id].ev);return [f];}
function archWatchedEver(f){const rec=watched[f];return !!(rec&&!rec.del&&rec.d);}
function archWatchedOne(f,iso,key){const rec=watched[f];if(!rec||rec.del)return null;const vs=window.SparrowGrowth?window.SparrowGrowth.views(rec):(rec.d?[rec]:[]);return vs.find(v=>v.k===key)||vs.find(v=>v.d===iso)||null;}
function archWatchedOn(f,iso,key){if(archIsEvent(f))return null;const o=F[f];if(o&&Array.isArray(o.screeningParts)&&o.screeningParts.length){const direct=archWatchedOne(f,iso,key);if(direct)return direct;const parts=archFilmIds(f);if(!parts.length)return null;const hit=parts.map(id=>archWatchedOne(id,iso,key));return hit.every(Boolean)?hit[0]:null;}return archWatchedOne(f,iso,key);}
function archCtx(e){return {watchedOn:(f,iso)=>null,resolve:k=>typeof MOVES!=='undefined'&&MOVES&&MOVES[k]?MOVES[k].to:undefined,isPastRow:r=>{const sh=SH.find(x=>keyOf(x)===r.key);return sh?isPast(sh):r.iso<todayISO();}};}
function archRows(e){const c=archCtx(e);return SparrowArchive.rowsOf(e,c).map(r=>Object.assign(r,{ev:archIsEvent(r.f),watched:archWatchedOn(r.f,r.iso,r.key)}));}
function archTally(e){const rows=archRows(e),c=archCtx(e);let seen=0,check=0;const missSet=new Set();rows.forEach(r=>{if(r.ev)return;if(r.watched)seen++;else{if(!r.skip&&c.isPastRow(r))check++;archFilmIds(r.f).forEach(id=>{if(F[id]&&!F[id].ev&&!archWatchedEver(id)&&!isWant(id))missSet.add(id);});}});return {rows,n:rows.length,seen,check,miss:[...missSet]};}
function todayISO(){const d=new Date(now());return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}

/* ---- 盖章（档案里「待核对」的场次、收进档案时顺便盖章；活动场次不盖章，联映给各部影片分别盖章） ---- */
function archStamp(r){const G=window.SparrowGrowth;if(!G||!r.iso||archIsEvent(r.f))return [];const done=[];archFilmIds(r.f).forEach(id=>{if(archWatchedOne(id,r.iso,r.key))return;const prev=watched[id]?JSON.parse(JSON.stringify(watched[id])):null;const base=prev&&!prev.del?prev:{};const res=G.putView(base,-1,{d:r.iso,r:0,k:r.key});if(!res.rec)return;watched[id]=Object.assign(res.rec,{t:Date.now()});delete watched[id].del;done.push({f:id,prev});});return done;}
function archUnstamp(list){for(let i=(list||[]).length-1;i>=0;i--){const x=list[i];watched[x.f]=x.prev?x.prev:{del:1,t:Date.now()};if(x.prev)watched[x.f].t=Date.now();}if(list&&list.length)saveWatched();}

/* ---- 整理提醒 ---- */
function archDismissed(){try{return JSON.parse(localStorage.getItem(ARCH_DIS_KEY)||'{}')||{};}catch{return {};}}
function archReminders(){const rows=selectedRows().map(s=>({key:keyOf(s),p:s.p,iso:SparrowArchive.isoOf(keyOf(s),s.year),past:isPast(s)}));
  return SparrowArchive.reminders({rows,progs:PG,isDone:pid=>!!PG[pid]&&progDone(PG[pid],now()),nowISO:todayISO(),dismissed:archDismissed(),now:Date.now()});}
// 第二版：「去年今日」——同一个影展的下一届进行中或即将开始时，提醒去年那一届的档案（点「知道了」后不再出现）
function archYearAgo(){const active=Object.keys(PG).filter(id=>{const p=PG[id];return p.kind!=='院线'&&!p.ongoing&&['live','soon'].includes(progStatus(p));});return SparrowArchive.yearAgo(archAll(),{progs:PG,active,dismissed:archDismissed()});}
function archYearAgoHTML(){const y=archYearAgo()[0];if(!y)return '';const t=archTally(y.last);
  return '<div class="arc-remind arc-yago" role="status"><span>'+esc(AV(y.year+' 年这一届你选了 '+t.n+' 场、看了 '+t.seen+' 场 · '+y.name+'又来了','In '+y.year+' you picked '+t.n+' and saw '+t.seen+' · '+y.name+' is back'))+'</span><button type="button" class="arc-remind-go" data-arch-yago="'+esc(y.last.id)+'">'+AV('翻看去年','See last year')+'</button><button type="button" class="arc-remind-later" data-arch-yok="'+esc(y.id)+'">'+AV('知道了','Got it')+'</button></div>';}
function archRemindHTML(){const r=archReminders()[0];if(!r)return archYearAgoHTML();
  const what=r.kind==='month'?AV(SparrowArchive.defaultTitle({month:r.month,name:''}).replace(/ · $/,'')+'的'+r.name+'已散场 · '+r.keys.length+' 场',r.name+' · '+r.keys.length+' finished in '+SparrowArchive.defaultTitle({month:r.month},true)):AV(r.name+'已全部散场 · '+r.keys.length+' 场',r.name+' is over · '+r.keys.length+' screening'+APL(r.keys.length));
  return '<div class="arc-remind" role="status"><span>'+esc(what)+'</span><button type="button" class="arc-remind-go" data-arch-remind="'+esc(r.id)+'">'+AV('收进档案','Archive')+'</button><button type="button" class="arc-remind-later" data-arch-later="'+esc(r.id)+'">'+AV('稍后','Later')+'</button></div>';}

/* ---- 当前排片：已散场的场次收成一行 ---- */
function archPlanRowsHTML(list){const past=list.filter(isPast),up=list.filter(s=>!isPast(s));if(!past.length)return planRowsHTML(list,true);
  const byP={};past.forEach(s=>{(byP[s.p]=byP[s.p]||[]).push(s);});
  const groups=Object.keys(byP).map(pid=>'<li><span>'+esc(PG[pid]?PG[pid].name:pid)+' · '+AV(byP[pid].length+' 场',byP[pid].length+'')+'</span><button type="button" class="text-button" data-arch-fold="'+esc(pid)+'">'+AV('收进档案','Archive')+'</button></li>').join('');
  return '<div class="arc-fold'+(archPastOpen?' open':'')+'"><button type="button" class="arc-fold-h" data-arch-pastopen aria-expanded="'+archPastOpen+'"><b>'+AV('已散场 · '+past.length+' 场','Finished · '+past.length)+'</b><span aria-hidden="true">'+(archPastOpen?'▴':'▾')+'</span></button><ul class="arc-fold-g">'+groups+'</ul>'+(archPastOpen?'<div class="arc-fold-body">'+planRowsHTML(past,true)+'</div>':'')+'</div>'+
    (up.length?planRowsHTML(up,true):'<p class="arc-none">'+AV('接下来没有已选的场次。','Nothing coming up in this plan.')+'</p>');}
// 档案馆入口：个人排片工具条里与「多人凑场」同款的方块（2026-12-03 从页面底部移上来）；排片清空后也在空状态里显示
function archToolHTML(cls){const n=archCount();return '<button type="button" class="'+(cls||'secondary-button')+'" data-tab="archive">'+AV('排片档案馆','Plan archive')+(n?' ('+n+')':'')+'</button>';}

/* ---- 整理面板 ---- */
let TIDY=null;
function tidyOpen(opts){tidyClose(true);opts=opts||{};
  const scope=opts.keys?selectedRows().filter(s=>opts.keys.includes(keyOf(s))):scopedRows(),past=scope.filter(isPast),one=[...new Set(scope.map(s=>s.p))],name=opts.name||(one.length===1&&PG[one[0]]?PG[one[0]].name:planScopeName());
  const keysAll=opts.keys?opts.keys.slice():tidyKeys('all');if(!keysAll.length)return;
  const pids=[...new Set(scope.map(s=>s.p))];
  TIDY={opts,scope,name,pids,mode:past.length&&past.length<scope.length?'past':'all',month:opts.month||'',defTitle:''};
  const radios=past.length&&past.length<scope.length?'<div class="tidy-range" role="radiogroup" aria-label="'+AV('范围','Scope')+'"><label><input type="radio" name="tidy-mode" value="past" checked> '+AV('已散场的 '+past.length+' 场','The '+past.length+' finished')+'</label><label><input type="radio" name="tidy-mode" value="all"> '+AV('全部 '+scope.length+' 场（含 '+(scope.length-past.length)+' 场未开场）','All '+scope.length+' (incl. '+(scope.length-past.length)+' upcoming)')+'</label></div>':'';
  const defTitle=SparrowArchive.defaultTitle(TIDY.month?{month:TIDY.month,name}:{name},LANG==='en');TIDY.defTitle=defTitle;
  document.body.insertAdjacentHTML('beforeend','<div class="ts-wrap" id="tidy-sheet"><div class="ts-backdrop" data-tidy="close"></div><section class="ts-sheet" role="dialog" aria-modal="true" aria-labelledby="tidy-title"><span class="ts-grab" aria-hidden="true"></span><header class="ts-head"><div><small>TIDY UP · '+esc(name)+'</small><h3 id="tidy-title">'+AV('整理排片','Tidy up my plan')+'</h3></div><button type="button" class="ts-x" data-tidy="close" aria-label="'+AV('关闭','Close')+'">×</button></header><div class="ts-body">'+
    radios+'<label class="tidy-f"><span>'+AV('档名','Title')+'</span><input id="tidy-name" maxlength="40" value="'+esc(defTitle)+'"></label><label class="tidy-f"><span>'+AV('备注','Note')+'</span><input id="tidy-note" maxlength="120" placeholder="'+esc(AV('一句话留个念想（可不填）','A line to remember it by (optional)'))+'"></label>'+
    '<p class="tidy-pre" id="tidy-pre"></p><p class="tidy-warn" id="tidy-warn" hidden></p><label class="tidy-chk" id="tidy-stamp-wrap" hidden><input type="checkbox" id="tidy-stamp"> <span id="tidy-stamp-t"></span></label>'+
    '<button type="button" class="primary-button" style="width:100%" data-tidy="archive">'+AV('收进档案','Archive')+'</button>'+
    '<div class="tidy-links"><button type="button" class="text-button" data-tidy="snapshot">'+AV('只存一份快照，不移出','Save a snapshot only')+'</button><span aria-hidden="true">·</span><button type="button" class="text-button" data-tidy="more" aria-expanded="false">'+AV('更多','More')+' ⋯</button></div>'+
    '<div class="tidy-more" id="tidy-more" hidden><p class="mr-tip">'+AV('直接删除不会留下档案。','Deleting keeps no archive.')+'</p>'+(past.length?'<button type="button" class="text-button dy-del" data-tidy="past">'+AV('直接删除已散场的 '+past.length+' 场','Delete '+past.length+' finished, no archive')+'</button>':'')+'<button type="button" class="text-button dy-del" data-tidy="all">'+AV('直接删除这个范围的全部 '+keysAll.length+' 场','Delete all '+keysAll.length+', no archive')+'</button></div>'+
    '<p class="mr-tip" style="margin:12px 0 0">'+AV('档案在「我的 › 个人排片 › 排片档案馆」，可以随时恢复。观影护照、想看与评分不受影响。','Archives live under My plan › Plan archive and can be restored any time. Your passport, watchlist and ratings are not affected.')+'</p></div></section></div>');
  document.documentElement.classList.add('ts-lock');tidyPreview();const x=document.querySelector('#tidy-sheet .ts-x');if(x)x.focus({preventScroll:true});}
function tidyRowsNow(){if(!TIDY)return [];return TIDY.mode==='past'?TIDY.scope.filter(isPast):TIDY.scope;}
function tidyKeysNow(){if(!TIDY)return [];if(TIDY.opts.keys&&TIDY.mode==='all')return TIDY.opts.keys.slice();return TIDY.mode==='past'?tidyRowsNow().map(keyOf):(planFilt==='all'&&!TIDY.opts.keys?[...picked]:tidyRowsNow().map(keyOf));}
function tidyUnstamped(){return tidyRowsNow().filter(s=>isPast(s)&&!archIsEvent(s.id)&&!archWatchedOn(s.id,SparrowArchive.isoOf(keyOf(s),s.year),keyOf(s)));}
function tidyPreview(){if(!TIDY)return;const n=tidyRowsNow().length,keep=picked.size-tidyKeysNow().length,up=tidyRowsNow().filter(s=>!isPast(s)).length,un=tidyUnstamped().length;
  const pre=document.getElementById('tidy-pre');if(pre)pre.textContent=AV('收进档案 '+n+' 场 · 当前排片保留 '+Math.max(0,keep)+' 场','Archive '+n+' · '+Math.max(0,keep)+' stay in your plan');
  const w=document.getElementById('tidy-warn');if(w){w.hidden=!up;w.textContent=AV('其中 '+up+' 场还没开场，收进档案后会移出当前排片。','Includes '+up+' upcoming screening'+APL(up)+', which will leave your plan.');}
  const sw=document.getElementById('tidy-stamp-wrap'),st=document.getElementById('tidy-stamp-t');if(sw){sw.hidden=!un;if(st)st.textContent=AV(un+' 场散场了还没盖章，我都看了，顺便盖章',un+' finished screening'+APL(un)+' not stamped yet — I saw them, stamp now');}}
function tidyArchive(kind){if(!TIDY)return;const rows=tidyRowsNow();if(!rows.length)return;const nm=(document.getElementById('tidy-name')||{}).value||'',note=(document.getElementById('tidy-note')||{}).value||'',stampOn=(document.getElementById('tidy-stamp')||{}).checked;
  const a=archCopy(),now0=Date.now();
  if(kind==='snapshot'){const old=SparrowArchive.snapshotsFor(a,TIDY.pids[0]||'');if(old.length>=SparrowArchive.SNAP_MAX){if(!confirm(AV('这个专题已有 '+old.length+' 份快照，替换最早的一份？','This programme already has '+old.length+' snapshots. Replace the oldest?')))return;a[old[0].id]={del:1,t:now0};}}
  const id=SparrowArchive.newId(now0),e=SparrowArchive.make({kind,now:now0,title:(nm.trim()&&!(kind==='snapshot'&&nm.trim()===TIDY.defTitle))?nm.trim():SparrowArchive.defaultTitle(TIDY.month?{month:TIDY.month,name:TIDY.name}:{name:TIDY.name,kind},LANG==='en'),note,progs:TIDY.pids,rows:rows.map(archRowOf)});
  a[id]=e;const stamped=stampOn&&kind==='archive'?tidyUnstamped().reduce((arr,s)=>arr.concat(archStamp(archRowOf(s))),[]):[];if(stamped.length)saveWatched();
  if(!archSave(a)){archUnstamp(stamped);return;}const keys=kind==='archive'?tidyKeysNow():[];tidyClose();
  if(keys.length){keys.forEach(k=>picked.delete(k));saveSelection();}
  stat(kind==='archive'?'plan_remove':'export',kind==='archive'?'archive':'snapshot');const y=window.scrollY;route();window.scrollTo(0,y);
  if(kind==='archive')toast(AV('已收进档案馆 · '+rows.length+' 场','Archived '+rows.length+' screening'+APL(rows.length)),SparrowArchive.KEEP_UNDO,{label:AV('撤销','Undo'),fn:()=>{const b=archCopy();b[id]={del:1,t:Date.now()};archSave(b);archUnstamp(stamped);keys.forEach(k=>picked.add(k));saveSelection();const y2=window.scrollY;route();window.scrollTo(0,y2);toast(AV('已恢复','Restored'));}});
  else toast(AV('已存一份快照','Snapshot saved'),4000,{label:AV('查看','View'),fn:()=>go('archive='+id)});}
document.addEventListener('change',e=>{if(e.target&&e.target.name==='tidy-mode'&&TIDY){TIDY.mode=e.target.value;tidyPreview();}});

/* ---- 档案书架 #archive ---- */
function archSpineHTML(e){const t=archTally(e),pid=e.progs[0],p=PG[pid]||{};const cover=p.cardCover||p.cover||'';const end=(e.range[1]||'').slice(0,7).replace('-','.');
  return progSpineHTML({id:pid||e.id,name:(e.title||AV('我的排片','My plan')).replace(/^我的(?=.{2})/,'').replace(/^My (?=.{2})/,''),cover},{meta:end,sub:e.kind==='snapshot'?AV('快照','Snapshot'):AV('看过 '+t.seen+'/'+t.n,'Seen '+t.seen+'/'+t.n),attr:'data-arch-open="'+esc(e.id)+'"',cls:e.kind==='snapshot'?'pspine-snap':''});}
function archivePage(){const groups=SparrowArchive.byYear(archAll()),years=groups.map(g=>g.year);if(archYear&&!years.includes(archYear))archYear='';
  const show=archYear?groups.filter(g=>g.year===archYear):groups;
  main.innerHTML='<section class="view gut">'+'<button class="sub-back" data-tab="plan" aria-label="'+esc(AV('返回个人排片','Back to my plan'))+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg><span>'+AV('个人排片','My plan')+'</span></button>'+
    '<div class="page-heading"><div><small>PLAN ARCHIVE</small><h1 class="sec">'+AV('排片档案馆','Plan archive')+'</h1></div></div>'+
    (groups.length?(years.length>1?'<div class="past-ybar arc-ybar"><button type="button" class="past-ypill'+(!archYear?' on':'')+'" data-arch-year="">'+AV('全部','All')+'</button>'+years.map(y=>'<button type="button" class="past-ypill'+(archYear===y?' on':'')+'" data-arch-year="'+esc(y)+'">'+esc(y)+'</button>').join('')+'</div>':'')+
      show.map(g=>'<section class="arc-year"><h2 class="arc-yh">'+esc(g.year)+' <small>'+AV(g.items.length+' 份',g.items.length+'')+'</small></h2><div class="pshelf">'+g.items.map(archSpineHTML).join('')+'</div></section>').join('')
    :'<div class="empty-plan"><span>▤</span><h3>'+AV('还没有排片档案','No archived plans yet')+'</h3><p>'+AV('影展结束后，在个人排片点「整理排片 › 收进档案」，那一届的日程就会收在这里，可以随时翻看和恢复。','When a festival ends, use Tidy up › Archive in My plan. That run of screenings is kept here to revisit or restore.')+'</p><button class="primary-button" data-tab="plan">'+AV('去个人排片','Go to my plan')+'</button></div>')+
    '<p class="local-note">'+AV('档案保存在本机，并随个人档案云端同步。看过的场次以观影护照为准。','Archives are stored on this device and sync with your profile. “Seen” follows your passport.')+'</p></section>';}

/* ---- 第二版（2026-12-03）：理想排片 vs 最终排片对照、战报长图、分享这份档案 ---- */
// 当前对照的另一份档案（默认：档案找最近的同专题快照）。返回 {ps 可对照的, p 另一份, a 较早, b 较晚, r compare 结果, tag 场次键→标签}
function archCmpOf(id){const ps=SparrowArchive.partners(archAll(),id);if(!ps.length)return null;const pick=archCmp[id]===''?null:(ps.find(x=>x.id===archCmp[id])||ps[0]);if(!pick)return {ps,p:null};
  const e=Object.assign({id},archAll()[id]),a=pick.at<=e.at?pick:e,b=a===pick?e:pick,r=SparrowArchive.compare(a,b),tag={};
  if(b.id===id){r.added.forEach(k=>tag[k]=AV('新增','Added'));r.swapped.forEach(x=>tag[x[1]]=AV('换场','Swapped'));}else{r.dropped.forEach(k=>tag[k]=AV('后来没留','Dropped later'));r.swapped.forEach(x=>tag[x[0]]=AV('后来换场','Swapped later'));}
  return {ps,p:pick,a,b,r,tag};}
function archCmpText(x){const r=x.r;return AV((x.a.title||'')+' '+r.a+' 场 → '+(x.b.title||'')+' '+r.b+' 场：保留 '+r.kept.length+' · 换场 '+r.swapped.length+' · 新增 '+r.added.length+' · 没保留 '+r.dropped.length,(x.a.title||'')+' '+r.a+' → '+(x.b.title||'')+' '+r.b+': kept '+r.kept.length+' · swapped '+r.swapped.length+' · added '+r.added.length+' · dropped '+r.dropped.length);}
function archCmpHTML(id,x){if(!x)return '';const fd=a=>{const d=new Date(a);return (d.getMonth()+1)+'/'+d.getDate();};
  const chips='<div class="arc-cmp-chips"><span>'+AV('对照','Compare')+'</span>'+x.ps.map(p=>'<button type="button" class="past-ypill'+(x.p&&x.p.id===p.id?' on':'')+'" data-arch-cmp="'+esc(p.id)+'">'+esc(p.title||AV('快照','Snapshot'))+' · '+fd(p.at)+'</button>').join('')+'<button type="button" class="past-ypill'+(!x.p?' on':'')+'" data-arch-cmp="">'+AV('不对照','Off')+'</button></div>';
  if(!x.p)return '<section class="arc-cmp">'+chips+'</section>';
  const when=(e,k)=>{const s=e.snap[k];if(!s)return k;const d=SparrowArchive.isoOf(k,s[1]);return (+d.slice(5,7))+'/'+(+d.slice(8,10))+' '+SparrowArchive.timeOf(k);};
  const name=(e,k)=>{const s=e.snap[k];if(!s)return k;const f=e.films[s[0]]||[];return ((F[s[0]]||{}).cn||f[0]||s[0])+' · '+when(e,k);};
  const li=(t,arr)=>arr.length?'<li><b>'+t+'</b>'+arr.map(v=>'<span>'+esc(v)+'</span>').join('')+'</li>':'';
  return '<section class="arc-cmp">'+chips+'<p class="arc-cmp-sum">'+esc(archCmpText(x))+'</p><ul class="arc-cmp-l">'+li(AV('换了场次','Swapped'),x.r.swapped.map(s=>name(x.a,s[0])+' → '+when(x.b,s[1])))+li(AV('没有保留','Dropped'),x.r.dropped.map(k=>name(x.a,k)))+li(AV('后来新增','Added later'),x.r.added.map(k=>name(x.b,k)))+'</ul></section>';}
function archReportData(id){const e=archAll()[id],t=archTally(e),st=e.stats||{},c=archCtx(e),x=archCmpOf(id);
  const fmtR=r=>r?(+r.slice(5,7))+'/'+(+r.slice(8,10)):'',byDay={};t.rows.forEach(r=>{(byDay[r.iso]=byDay[r.iso]||[]).push(r);});
  const days=Object.keys(byDay).sort().map(d=>({d:fmtR(d),wk:d?wk(fmtR(d),+d.slice(0,4)):'',items:byDay[d].map(r=>{const pl=archPlace(r.v,r.h);return {t:r.t,title:(F[r.f]||{}).cn||r.cn||r.f,ed:(F[r.f]||{}).version||r.ed,place:[pl.city,pl.v,pl.h].filter(Boolean).join(' · '),st:r.ev?'plan':r.watched?'seen':r.skip?'skip':c.isPastRow(r)?'check':'plan',score:r.watched&&r.watched.r?(r.watched.r/2).toFixed(1).replace('.0','')+'★':''};})}));
  const range=e.range[0]?(fmtR(e.range[0])+(e.range[1]&&e.range[1]!==e.range[0]?' – '+fmtR(e.range[1]):'')):'';
  return {title:e.title||AV('我的排片','My plan'),range:[(e.range[0]||'').slice(0,4),range,e.progs.map(p=>PG[p]?PG[p].name:'').filter(Boolean).join('、')].filter(Boolean).join(' · '),note:e.note,kicker:e.kind==='snapshot'?'SPARROW FILM PASSPORT · PLAN SNAPSHOT':'SPARROW FILM PASSPORT · PLAN ARCHIVE',
    stats:[[t.n,tr('选了')],[t.seen,tr('看过')],[st.venues||0,tr('家影院')],[st.min?Math.round(st.min/6)/10:0,tr('小时')]],heat:st.heat||[],
    recs:[st.maxDay>1?AV('单日最多 '+st.maxDay+' 场','Up to '+st.maxDay+' a day'):'',st.gap>=0&&st.maxDay>1?AV('最短转场 '+st.gap+' 分钟','Tightest gap '+st.gap+' min'):'',st.late?AV('最晚散场 '+st.late,'Latest finish '+st.late):''].filter(Boolean).join(' · '),
    cmp:x&&x.p?archCmpText(x):'',days,T:tr,en:LANG==='en',footHead:tr('扫码整理你的影展排片'),footLine:tr('麻雀观影护照：影展排片、观影护照与排片档案馆')};}
async function archReport(id,btn){const e=archAll()[id];if(!e)return;if(btn)btn.disabled=true;
  try{await loadLib('archivePoster');const R=window.SparrowRecap,AP=window.SparrowArchivePoster,o=archReportData(id);
    o.marks=await Promise.all(['brand/mark-movies.png','brand/mark-tribe.png'].map(loadImg));o.qr=qrMatrix(homeURL());o.url=location.host+location.pathname;
    const cv=document.createElement('canvas');cv.width=AP.W;cv.height=10;cv.height=AP.size(cv.getContext('2d'),o);AP.draw(cv.getContext('2d'),o,R);
    const blob=await new Promise(r=>cv.toBlob(r,'image/png'));if(!blob){toast(AV('图片生成失败，请稍后再试','Could not create the image'));return;}
    stat('export','archive');showImageSheet(blob,{file:'麻雀观影护照_'+(e.title||'排片档案')+'.png',head:AV('排片战报已生成','Plan report ready'),alt:AV('排片档案战报长图','Plan archive report')});
  }catch(err){toast(AV('图片生成失败，请稍后再试','Could not create the image'));}finally{if(btn)btn.disabled=false;}}
// 分享这份档案：沿用排片分享链接（#share=场次键），改期的场次按变更记录换成新场次；对方看到只读日程，可以和自己的排片对照
function archShareURL(e){const ks=Object.keys(e.snap).map(k=>typeof MOVES!=='undefined'&&MOVES&&MOVES[k]&&MOVES[k].to?MOVES[k].to:k);return location.origin+location.pathname+'#share='+encodeURIComponent(ks.join('~'));}
async function archShare(id){const e=archAll()[id];if(!e)return;const url=archShareURL(e);stat('share','archive');
  if(navigator.share){try{await navigator.share({title:e.title,text:AV('我的排片档案 · '+e.title,'My plan archive · '+e.title),url});return;}catch(err){if(err&&err.name==='AbortError')return;}}
  try{await navigator.clipboard.writeText(url);toast(AV('档案链接已复制','Archive link copied'));}catch{archLinkSheet(url);}}
// 剪贴板不可用时：底部弹层里放一个已选中的只读输入框，长按即可复制（不用原生 prompt）
function archLinkSheet(url){tidyClose(true);document.body.insertAdjacentHTML('beforeend','<div class="ts-wrap" id="tidy-sheet"><div class="ts-backdrop" data-tidy="close"></div><section class="ts-sheet" role="dialog" aria-modal="true" aria-labelledby="al-title"><span class="ts-grab" aria-hidden="true"></span><header class="ts-head"><div><small>SHARE</small><h3 id="al-title">'+AV('复制这个链接','Copy this link')+'</h3></div><button type="button" class="ts-x" data-tidy="close" aria-label="'+AV('关闭','Close')+'">×</button></header><div class="ts-body"><label class="tidy-f"><span>'+AV('档案链接','Archive link')+'</span><input id="arch-link" readonly value="'+esc(url)+'"></label></div></section></div>');
  document.documentElement.classList.add('ts-lock');const el=document.getElementById('arch-link');if(el){el.focus({preventScroll:true});el.select();}}

/* ---- 档案详情 #archive=<id> ---- */
function archDetailPage(id){const e=archAll()[id];if(!e||e.del){main.innerHTML='<section class="view gut"><div class="empty-plan"><h3>'+AV('找不到这份档案','Archive not found')+'</h3><button class="primary-button" data-tab="archive">'+AV('回到档案馆','Back to archive')+'</button></div></section>';return;}
  const t=archTally(e),st=e.stats||{},c=archCtx(e),cx=archCmpOf(id),ctag=cx&&cx.tag||{},n0=SparrowArchive.list(archAll()).filter(x=>x.kind==='archive'&&(x.range[1]||'').slice(0,4)===(e.range[1]||'').slice(0,4)).reverse().findIndex(x=>x.id===id)+1;
  const fmtR=r=>r?(+r.slice(5,7))+'/'+(+r.slice(8,10)):'';const range=e.range[0]?(fmtR(e.range[0])+(e.range[1]&&e.range[1]!==e.range[0]?' – '+fmtR(e.range[1]):'')):'';
  const hours=st.min?(Math.round(st.min/6)/10):0,maxH=Math.max(1,...(st.heat||[0]));
  const heat=(st.heat||[]).length>1?'<div class="arc-heat" aria-hidden="true">'+st.heat.map(v=>'<i style="--h:'+(v/maxH).toFixed(2)+'"></i>').join('')+'</div>':'';
  const recs=[st.maxDay>1?AV('单日最多 '+st.maxDay+' 场','Up to '+st.maxDay+' a day'):'',st.gap>=0&&st.maxDay>1?AV('最短转场 '+st.gap+' 分钟','Tightest gap '+st.gap+' min'):'',st.late?AV('最晚散场 '+st.late,'Latest finish '+st.late):''].filter(Boolean);
  const byDay={};t.rows.forEach(r=>{(byDay[r.iso]=byDay[r.iso]||[]).push(r);});
  const days=Object.keys(byDay).sort().map((d,di)=>{const items=byDay[d],hid=Object.keys(byDay).length>30&&di>=3;return '<section class="arc-day'+(hid?' arc-day-more':'')+'"'+(hid?' hidden':'')+'><header><b>'+esc(fmtR(d))+'</b><span>'+esc(d?wk(fmtR(d),+d.slice(0,4)):'')+'</span><small>'+AV(items.length+' 场',items.length+'')+'</small></header><ol>'+items.map(r=>{
      const pl=archPlace(r.v,r.h),past=c.isPastRow(r),stt=r.ev?'ev':r.watched?'seen':r.skip?'skip':past?'check':'plan';
      const badge=stt==='ev'?'<span class="arc-st skip">'+AV('活动场次','Event')+'</span>':stt==='seen'?'<span class="arc-st seen" title="'+esc(AV('看过','Seen'))+'">✓'+(r.watched.r?' '+(r.watched.r/2).toFixed(1).replace('.0','')+'★':'')+'</span>':stt==='check'?'<span class="arc-st check">'+AV('待核对','To check')+'</span>':stt==='skip'?'<span class="arc-st skip">'+AV('放弃','Skipped')+'</span>':'';
      const mv=r.moved==='cancel'?'<span class="arc-mv">'+AV('已取消','Cancelled')+'</span>':r.moved==='moved'?'<span class="arc-mv">'+AV('已改期','Rescheduled')+'</span>':'';
      const acts=stt==='check'?'<button type="button" class="text-button" data-arch-stamp="'+esc(r.key)+'">'+AV('盖章','Stamp')+'</button><button type="button" class="text-button" data-arch-skip="'+esc(r.key)+'">'+AV('放弃','Skip')+'</button>':stt==='skip'?'<button type="button" class="text-button" data-arch-skip="'+esc(r.key)+'">'+AV('撤回放弃','Undo skip')+'</button>':'';
      return '<li class="arc-row '+stt+'"><div class="arc-t"><b>'+esc(r.t)+'</b></div><div class="arc-i"><button type="button" class="ptitle" data-film="'+esc(r.f)+'"><b>'+esc((F[r.f]||{}).cn||r.cn||r.f)+'</b>'+(((F[r.f]||{}).version||r.ed)?'<span class="ped">'+esc((F[r.f]||{}).version||r.ed)+'</span>':'')+'</button><small>'+esc([pl.city,pl.v,pl.h].filter(Boolean).join(' · '))+'</small>'+(mv||ctag[r.key]?'<div>'+mv+(ctag[r.key]?'<span class="arc-ctag">'+esc(ctag[r.key])+'</span>':'')+'</div>':'')+'</div><div class="arc-s">'+badge+(acts?'<span class="arc-acts">'+acts+'</span>':'')+'</div></li>';}).join('')+'</ol></section>';}).join('');
  const more=Object.keys(byDay).length>30?'<button type="button" class="secondary-button arc-showall" data-arch-days>'+AV('展开全部 '+Object.keys(byDay).length+' 天','Show all '+Object.keys(byDay).length+' days')+'</button>':'';
  const canRestore=t.rows.some(r=>!c.isPastRow(r));
  main.innerHTML='<section class="view gut arc-detail">'+'<button class="sub-back" data-tab="archive" aria-label="'+esc(AV('返回档案馆','Back to archive'))+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg><span>'+AV('档案馆','Archive')+'</span></button>'+
    '<header class="arc-cover"><small class="mono">'+(e.kind==='snapshot'?'SNAPSHOT':'No.'+esc((e.range[1]||'').slice(0,4))+'-'+String(Math.max(1,n0)).padStart(2,'0'))+'</small><h1 class="sec">'+esc(e.title||AV('我的排片','My plan'))+'</h1><p class="arc-range">'+esc(range)+(e.progs.length?' · '+esc(e.progs.map(p=>PG[p]?PG[p].name:'').filter(Boolean).join('、')):'')+'</p>'+(e.note?'<p class="arc-note">'+esc(e.note)+'</p>':'')+
    '<div class="arc-stats"><div><b>'+t.n+'</b><span>'+AV('选了','Picked')+'</span></div><div><b>'+t.seen+'</b><span>'+AV('看过','Seen')+'</span></div><div><b>'+(st.venues||0)+'</b><span>'+AV('影院','Cinemas')+'</span></div><div><b>'+hours+'</b><span>'+AV('小时','Hours')+'</span></div></div>'+heat+(recs.length?'<p class="arc-recs">'+esc(recs.join(' · '))+'</p>':'')+'</header>'+
    archCmpHTML(id,cx)+(t.check?'<p class="arc-tip">'+AV(t.check+' 场散场了还没盖章，看过的点「盖章」，没去的点「放弃」。',t.check+' finished screening'+APL(t.check)+' not in your passport yet. Stamp the ones you saw, skip the rest.')+'</p>':'')+
    '<div class="arc-days">'+days+'</div>'+more+
    '<div class="arc-actions">'+(t.miss.length?'<button type="button" class="primary-button" data-arch-want="'+esc(id)+'">'+AV('没看的 '+t.miss.length+' 部加入想看','Add '+t.miss.length+' unseen to watchlist')+'</button>':'')+'<button type="button" class="secondary-button" data-arch-restore="'+esc(id)+'"'+(canRestore?'':' disabled title="'+esc(AV('这份档案的场次都已散场','All screenings here are over'))+'"')+'>'+AV('恢复到当前排片','Restore to my plan')+'</button><button type="button" class="secondary-button" data-arch-report="'+esc(id)+'">'+AV('生成战报长图','Report image')+'</button><button type="button" class="secondary-button" data-arch-share="'+esc(id)+'">'+AV('分享这份档案','Share')+'</button><button type="button" class="secondary-button" data-arch-edit="'+esc(id)+'">'+AV('改名与备注','Rename')+'</button><button type="button" class="text-button dy-del" data-arch-del="'+esc(id)+'">'+AV('删除档案','Delete archive')+'</button></div>'+
    (canRestore?'':'<p class="local-note">'+AV('这份档案的场次都已散场，不能恢复到当前排片。','Every screening here is over, so it cannot go back into your plan.')+'</p>')+'</section>';}

/* ---- 改名与备注（单张底部抽屉，避免两次原生 prompt 取消第二步丢第一步） ---- */
function archEditOpen(id){const x=archAll()[id];if(!x||x.del)return;tidyClose(true);
  document.body.insertAdjacentHTML('beforeend','<div class="ts-wrap" id="tidy-sheet"><div class="ts-backdrop" data-tidy="close"></div><section class="ts-sheet" role="dialog" aria-modal="true" aria-labelledby="ae-title"><span class="ts-grab" aria-hidden="true"></span><header class="ts-head"><div><small>EDIT ARCHIVE</small><h3 id="ae-title">'+AV('改名与备注','Rename')+'</h3></div><button type="button" class="ts-x" data-tidy="close" aria-label="'+AV('关闭','Close')+'">×</button></header><form class="ts-body" id="arch-edit-form" data-arch-edit-id="'+esc(id)+'"><label class="tidy-f"><span>'+AV('档名','Title')+'</span><input id="ae-name" maxlength="40" value="'+esc(x.title||'')+'"></label><label class="tidy-f"><span>'+AV('备注','Note')+'</span><input id="ae-note" maxlength="120" value="'+esc(x.note||'')+'" placeholder="'+esc(AV('一句话留个念想（可不填）','A line to remember it by (optional)'))+'"></label><button type="submit" class="primary-button" style="width:100%">'+AV('保存','Save')+'</button></form></section></div>');
  document.documentElement.classList.add('ts-lock');const el=document.getElementById('ae-name');if(el)el.focus({preventScroll:true});}

/* ---- 恢复 ---- */
function archRestoreOpen(id){const e=archAll()[id];if(!e)return;const exists=k=>SH.some(s=>keyOf(s)===k),res=SparrowArchive.planRestore(e,null,{exists,resolve:k=>typeof MOVES!=='undefined'&&MOVES&&MOVES[k]?MOVES[k].to:undefined,isPast:k=>{const s=SH.find(x=>keyOf(x)===k);return !s||isPast(s);},picked:k=>picked.has(k)});
  const add=res.ok.length+res.moved.length;const line=(n,zh,en)=>n?'<li>'+AV(zh,en)+'</li>':'';
  tidyClose(true);document.body.insertAdjacentHTML('beforeend','<div class="ts-wrap" id="tidy-sheet"><div class="ts-backdrop" data-tidy="close"></div><section class="ts-sheet" role="dialog" aria-modal="true" aria-labelledby="ar-title"><span class="ts-grab" aria-hidden="true"></span><header class="ts-head"><div><small>RESTORE · '+esc(e.title)+'</small><h3 id="ar-title">'+AV('恢复到当前排片','Restore to my plan')+'</h3></div><button type="button" class="ts-x" data-tidy="close" aria-label="'+AV('关闭','Close')+'">×</button></header><div class="ts-body"><ul class="arc-rl">'+
    line(res.ok.length,'可以加回 '+res.ok.length+' 场',res.ok.length+' can go back')+line(res.moved.length,'已改期 '+res.moved.length+' 场，会换成新场次',res.moved.length+' rescheduled — the new times will be added')+line(res.have.length,'已在当前排片 '+res.have.length+' 场',res.have.length+' already in your plan')+line(res.past.length,'已散场 '+res.past.length+' 场，留在档案里',res.past.length+' already over — they stay archived')+line(res.gone.length,'已取消 '+res.gone.length+' 场',res.gone.length+' cancelled')+'</ul>'+
    (add?'<button type="button" class="primary-button" style="width:100%" data-arch-restore-go="'+esc(id)+'">'+AV('加回 '+add+' 场','Add '+add+' back')+'</button>':'<p class="mr-tip">'+AV('没有可以加回的场次。','Nothing can be added back.')+'</p>')+'</div></section></div>');
  document.documentElement.classList.add('ts-lock');archRestoreOpen.res=res;}
function archRestoreGo(id){const res=archRestoreOpen.res;if(!res)return;const a=archCopy(),e=a[id];if(!e)return;const back=res.ok.concat(res.moved.map(x=>x[0])),to=res.ok.concat(res.moved.map(x=>x[1]));
  back.forEach(k=>{delete e.out[k];});e.t=Date.now();archSave(a);to.forEach(k=>picked.add(k));saveSelection();tidyClose();toast(AV('已加回 '+to.length+' 场','Added '+to.length+' back'));go('plan');}

/* ---- 事件 ---- */
document.addEventListener('submit',e=>{if(e.target.id!=='arch-edit-form')return;e.preventDefault();const id=e.target.dataset.archEditId,a=archCopy(),x=a[id];if(!x||x.del){tidyClose();return;}
  const nm=(document.getElementById('ae-name')||{}).value||'',nt=(document.getElementById('ae-note')||{}).value||'';
  x.title=nm.trim().slice(0,40)||x.title;x.note=nt.trim().slice(0,120);x.t=Date.now();archSave(a);tidyClose();const y=window.scrollY;route();window.scrollTo(0,y);toast(AV('已保存','Saved'));});
document.addEventListener('click',e=>{const t=e.target.closest('[data-arch-cmp],[data-arch-report],[data-arch-share],[data-arch-yago],[data-arch-yok],[data-arch-open],[data-arch-year],[data-arch-remind],[data-arch-later],[data-arch-fold],[data-arch-pastopen],[data-arch-stamp],[data-arch-skip],[data-arch-want],[data-arch-restore],[data-arch-restore-go],[data-arch-edit],[data-arch-del],[data-arch-days]');if(!t)return;const d=t.dataset;
  const rerender=()=>{const y=window.scrollY;route();window.scrollTo(0,y);};
  if(d.archOpen!==undefined){go('archive='+d.archOpen);return;}
  if(d.archYago!==undefined){go('archive='+d.archYago);return;}
  if(d.archYok!==undefined){const dis=SparrowArchive.dismiss(archDismissed(),d.archYok,Date.now());try{localStorage.setItem(ARCH_DIS_KEY,JSON.stringify(dis));}catch{}rerender();return;}
  if(d.archYear!==undefined){archYear=d.archYear;rerender();return;}
  if(d.archPastopen!==undefined){archPastOpen=!archPastOpen;rerender();return;}
  if(d.archFold!==undefined){const ks=scopedRows().filter(s=>s.p===d.archFold&&isPast(s)).map(keyOf);tidyOpen({keys:ks,name:PG[d.archFold]?PG[d.archFold].name:d.archFold});return;}
  if(d.archRemind!==undefined){const r=archReminders().find(x=>x.id===d.archRemind);if(r)tidyOpen({keys:r.keys,name:r.name,month:r.month});return;}
  if(d.archLater!==undefined){const dis=SparrowArchive.dismiss(archDismissed(),d.archLater,Date.now());try{localStorage.setItem(ARCH_DIS_KEY,JSON.stringify(dis));}catch{}rerender();return;}
  if(d.archDays!==undefined){document.querySelectorAll('.arc-day-more').forEach(x=>x.hidden=false);t.remove();return;}
  const id=(location.hash.match(/archive=([\w]+)/)||[])[1];
  if(d.archCmp!==undefined&&id){archCmp[id]=d.archCmp;rerender();return;}
  if(d.archReport!==undefined){archReport(d.archReport,t);return;}
  if(d.archShare!==undefined){archShare(d.archShare);return;}
  if(d.archStamp!==undefined&&id){const e0=archAll()[id],r=e0&&archRows(e0).find(x=>x.key===d.archStamp);if(r&&archStamp(r).length){saveWatched();toast(AV('已盖章','Stamped'));rerender();}return;}
  if(d.archSkip!==undefined&&id){const a=archCopy(),x=a[id];if(!x)return;if(x.skip[d.archSkip])delete x.skip[d.archSkip];else x.skip[d.archSkip]=1;x.t=Date.now();archSave(a);rerender();return;}
  if(d.archWant!==undefined){const e0=archAll()[d.archWant];if(!e0)return;const ids=archTally(e0).miss;ids.forEach(f=>setWant(f,true));toast(ids.length?AV('已加入想看 · '+ids.length+' 部','Added '+ids.length+' to watchlist'):AV('都已经在想看里了','Already on your watchlist'));rerender();return;}
  if(d.archRestore!==undefined){archRestoreOpen(d.archRestore);return;}
  if(d.archRestoreGo!==undefined){archRestoreGo(d.archRestoreGo);return;}
  if(d.archEdit!==undefined){archEditOpen(d.archEdit);return;}
  if(d.archDel!==undefined){const x=archAll()[d.archDel];if(!x)return;if(!confirm(AV('删除「'+x.title+'」？档案里的场次不会回到当前排片。','Delete “'+x.title+'”? Its screenings will not return to your plan.')))return;const a=archCopy(),prev=a[d.archDel];a[d.archDel]={del:1,t:Date.now()};archSave(a);go('archive');toast(AV('档案已删除','Archive deleted'),SparrowArchive.KEEP_UNDO,{label:AV('撤销','Undo'),fn:()=>{const b=archCopy();b[d.archDel]=Object.assign(prev,{t:Date.now()});archSave(b);go('archive='+d.archDel);}});return;}
});
