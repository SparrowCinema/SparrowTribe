/* Film-library membership. Shared by the website and mini-program.
   多选：筛选值是 'all'（不限）、单个 id，或逗号连接的多个 id（如 'a,b'）；同一筛选内多个值是「或」。 */
(function(root){
 'use strict';
 const list=v=>Array.isArray(v)?v.map(String).filter(Boolean):(v==null||v===''||v==='all'?[]:String(v).split(',').filter(x=>x&&x!=='all'));
 const has=(v,id)=>{const a=list(v);return !a.length||a.includes(String(id));};
 const toggle=(v,id)=>{const a=list(v),i=a.indexOf(String(id));if(i<0)a.push(String(id));else a.splice(i,1);return a.length?a.join(','):'all';};
 /* 影展搜索（2026-12-01）：片目搜索也查影片的「影展与荣誉」。同一影展在资料里写法不一（戛纳国际电影节 / 戛纳影展 / 戛纳电影节、
    日舞影展＝圣丹斯、Cannes），FESTS 每组是同一影展的各种叫法：荣誉里出现其中一个，整组都算进可搜索的文字，搜任一叫法都能找到。
    别名只写不会误配的全称或专名（不要写「金像奖」这种会同时命中奥斯卡金像奖的短词）。影片的 honors 没有载入时（小程序首屏）用 fx：
    由 honors 提取的「年份 影展名」清单，getData 云函数随首屏下发（规则同 festList）。 */
 const FESTS=[
  ['戛纳国际电影节','戛纳电影节','戛纳影展','坎城影展','Cannes'],
  ['柏林国际电影节','柏林电影节','柏林影展','Berlinale','Berlin International Film Festival'],
  ['威尼斯国际电影节','威尼斯电影节','威尼斯影展','Venice Film Festival','Venice International Film Festival','Mostra'],
  ['多伦多国际电影节','多伦多电影节','多伦多影展','Toronto International Film Festival'],
  ['圣丹斯电影节','日舞影展','圣丹斯','Sundance'],
  ['釜山国际电影节','釜山电影节','釜山影展','Busan International Film Festival'],
  ['鹿特丹国际电影节','鹿特丹电影节','鹿特丹影展','Rotterdam','IFFR'],
  ['洛迦诺国际电影节','洛迦诺电影节','洛迦诺影展','罗卡诺影展','Locarno'],
  ['卡罗维发利国际电影节','卡罗维发利电影节','卡罗维瓦利影展','卡罗维发利','Karlovy Vary'],
  ['圣塞巴斯蒂安国际电影节','圣塞巴斯蒂安电影节','圣塞巴斯蒂安影展','San Sebastián','San Sebastian'],
  ['东京国际电影节','东京电影节','东京影展','Tokyo International Film Festival'],
  ['金马奖','金马影展','金马国际影展','台北金马','Golden Horse'],
  ['金鸡奖','金鸡影展','金鸡百花电影节','中国电影金鸡奖','Golden Rooster'],
  ['奥斯卡金像奖','奥斯卡','Academy Award','Oscar'],
  ['香港电影金像奖','Hong Kong Film Award'],
  ['香港国际电影节','香港电影节','HKIFF','Hong Kong International Film Festival'],
  ['上海国际电影节','上海电影节','金爵奖','金爵国际影展','Shanghai International Film Festival','SIFF'],
  ['北京国际电影节','北京电影节','天坛奖','Beijing International Film Festival','BJIFF'],
  ['平遥国际电影展','平遥电影展','平遥影展','Pingyao'],
  ['FIRST青年电影展','FIRST影展','FIRST International Film Festival'],
  ['海南岛国际电影节','海南国际电影节','Hainan Island International Film Festival'],
  ['吴天明青年电影展','吴天明青年电影','Wu Tianming'],
  ['金球奖','Golden Globe'],
  ['英国电影学院奖','英国学院奖','BAFTA'],
  ['欧洲电影奖','European Film Award'],
  ['纽约电影节','纽约影展','New York Film Festival','NYFF'],
  ['伦敦电影节','伦敦影展','BFI London Film Festival','London Film Festival'],
  ['特柳赖德电影节','特柳赖德影展','Telluride'],
  ['翠贝卡电影节','翠贝卡影展','Tribeca'],
  ['西南偏南','SXSW'],
  ['新西兰国际电影节','新西兰电影节','纽西兰影展','New Zealand International Film Festival'],
  ['蒙特利尔','蒙特娄','Montréal','Montreal'],
  ['墨尔本国际电影节','墨尔本电影节','墨尔本影展','Melbourne International Film Festival'],
  ['悉尼电影节','悉尼影展','Sydney Film Festival'],
  ['温哥华国际电影节','温哥华电影节','温哥华影展','Vancouver International Film Festival'],
  ['耶路撒冷电影节','耶路撒冷影展','Jerusalem Film Festival'],
  ['苏黎世电影节','苏黎世影展','Zurich Film Festival'],
  ['锡切斯','Sitges'],
  ['安纳西国际动画电影节','安纳西','Annecy'],
  ['戈雅奖','Goya Award'],
  ['独立精神奖','Independent Spirit'],
  ['凯撒奖','César Award','Cesar Award'],
  ['大卫奖','意大利大卫','David di Donatello'],
  ['电影旬报','Kinema Junpo']
 ].map(g=>g.map(a=>a.toLocaleLowerCase()));
 const HON_SEP='｜';
 const honorText=h=>{const t=String(h==null?'':h),i=t.indexOf(HON_SEP);return (i>=0?t.slice(i+1):t).trim();};
 // 「获奖｜2025 翠贝卡电影节 · 最佳剧本」→「2025 翠贝卡电影节」
 const honorBase=h=>honorText(h).split(/\s+[·•]\s+/)[0].trim();
 function festList(honors){const out=[];(honors||[]).forEach(h=>{const b=honorBase(h);if(b&&!out.includes(b))out.push(b);});return out;}
 function festHay(f){
  const parts=(f.honors||[]).map(honorText).concat(f.fx||[]);if(!parts.length)return '';
  const t=parts.join(' ').toLocaleLowerCase(),ext=[];
  FESTS.forEach(g=>{if(g.some(a=>t.includes(a)))ext.push(...g);});
  return t+' '+ext.join(' ');
 }
 const words=q=>String(q||'').toLocaleLowerCase().split(/\s+/).filter(Boolean);
 function baseHay(f){return [f.cn,f.cnZh,f.cnDb,...(f.titleAliases||[]),f.en,f.o,f.dir,f.dirO,f.c,(f.cast||[]).join(' '),f.version].filter(Boolean).join(' ').toLocaleLowerCase();}
 /* 片名、导演等字段没有的词，必须落在同一条荣誉里：「金马奖 最佳导演」只找金马奖最佳导演，不把金马奖某项提名和别的奖的最佳导演拼在一起 */
 function honorHit(f,query){
  const w=words(query);if(!w.length)return '';const base=baseHay(f);if(w.every(x=>base.includes(x)))return '';
  const rest=w.filter(x=>!base.includes(x)),list=(f.honors&&f.honors.length?f.honors:(f.fx||[])).map(String);
  return list.find(h=>{const t=festHay({honors:[h]});return rest.every(x=>t.includes(x));})||'';
 }
 function matches(f,query){const w=words(query);if(!w.length)return true;const base=baseHay(f);return w.every(x=>base.includes(x))||!!honorHit(f,query);}
 /* honorHit：只靠影展与荣誉命中时，返回命中的那条荣誉，片目卡片上显示「为什么搜到这部」；片名、导演等已命中则返回 '' */
 function catalogueFilm(f){return !f.ev&&!f.screeningParts?.length;}
 function inSection(programme,id,section){
  return programme.sections?.[id]===section||Boolean(programme.extraSections?.[section]?.includes(id));
 }
 function screeningGroups(id,films){
  const groups=new Map();
  for(const f of films)if(f.screeningParts?.includes(id))groups.set(f.id,f);
  return [...groups.values()];
 }
 // Build immutable lookup tables once for a catalogue snapshot, not once per film.
 function indexedContext(ctx){
  const showsByFilm=new Map(), groupsByPart=new Map(), programmeByFilm=new Map();
  const push=(map,k,v)=>{let a=map.get(k);if(!a)map.set(k,a=[]);a.push(v);};
  for(const s of ctx.shows||[])push(showsByFilm,s.id,s);
  for(const f of ctx.films||[])for(const id of f.screeningParts||[])push(groupsByPart,id,f.id);
  for(const p of ctx.programmes||[])for(const id of new Set(Object.keys(p.sections||{}).filter(id=>p.sections[id]).concat(p.members||[])))push(programmeByFilm,id,p.id);
  const programmeIds=f=>[...new Set([f.prog||ctx.programmeOf?.(f),...(programmeByFilm.get(f.id)||[])].filter(Boolean))];
  return Object.assign({},ctx,{showsByFilm,groupsByPart,programmeIds,pickedShows:(ctx.shows||[]).filter(s=>ctx.picked?.has(ctx.keyOf(s))&&(!ctx.isPast||!ctx.isPast(s)))});
 }
 const showsOf=(f,ctx)=>ctx.showsByFilm?(ctx.showsByFilm.get(f.id)||[]):(ctx.shows||[]).filter(s=>s.id===f.id);
 function inProgramme(f,id,ctx){const a=list(id);return !a.length||a.some(p=>(f.prog||ctx.programmeOf?.(f))===p||(ctx.programmeIds?.(f)||[]).includes(p)||showsOf(f,ctx).some(s=>ctx.showProgramme(s)===p));}
 function inCity(f,city,ctx){const c=list(city);if(!c.length)return true;const ids=[f.id,...(ctx.groupsByPart?(ctx.groupsByPart.get(f.id)||[]):screeningGroups(f.id,ctx.films||[]).map(x=>x.id))];return ids.some(id=>showsOf({id},ctx).some(s=>ctx.cityOfShow&&c.includes(ctx.cityOfShow(s))&&has(ctx.programme,ctx.showProgramme(s))));}
 const DECADES=[
  ['d:2020','2020年代',2020,2029],
  ['d:2010','2010年代',2010,2019],
  ['d:2000','2000年代',2000,2009],
  ['d:1990','1990年代',1990,1999],
  ['d:classic','1990年前经典',0,1989]
 ];
 const TRAITS=[
  ['qa','有映后'],
  ['sub','字幕机'],
  ['last','仅剩最后一场'],
  ['wp','全球首映'],
  ['fit','可凑空档']
 ];
 function decadeLabel(k){const d=DECADES.find(x=>x[0]===k);return d?d[1]:String(k);}
 function yearMatches(f,sel){
  const a=list(sel);if(!a.length)return true;
  const yr=parseInt(f&&f.y,10),ys=String(f&&f.y||'');
  return a.some(k=>{
   const d=DECADES.find(x=>x[0]===k);
   if(d)return Number.isFinite(yr)&&yr>=d[2]&&yr<=d[3];
   return ys===String(k);
  });
 }
 const minutes=t=>{const m=/^(\d{1,2}):(\d{2})$/.exec(String(t||''));return m?+m[1]*60+(+m[2]):NaN;};
 const SUB_RE=/字幕机|Subtitle display/i;
 const QA_RE=/^\s*(?:映后活动|映后交流|Post-screening event|Q&A)/i;
 function normFest(s){return String(s||'').replace(/20\d{2}|第?\d+届|中国|国际|电影节|影展|展映|专题|[\s·・\-—()（）]/g,'').toLowerCase();}
 function isFestivalWorldPremiere(f,ctx){
  const wp=f&&f.worldPremiere;if(!wp||wp.kind!=='festival')return false;
  if(wp.atProgramme===true)return true;
  const dt=String(wp.date||'');if(dt.length<7)return false;
  const progs=(ctx&&ctx.programmes)||[];
  const pids=new Set([f.prog,...(ctx&&ctx.programmeIds?ctx.programmeIds(f):[])].filter(Boolean));
  const fn=normFest(wp.festival),fen=normFest(wp.festivalEn);
  return progs.some(p=>{
   if(!p||!pids.has(p.id)||!/影展|festival/i.test(p.kind||''))return false;
   const pn=normFest(p.name),pen=normFest(p.en);
   const same=(pn&&fn&&(fn.includes(pn)||pn.includes(fn)))||(pen&&fen&&(fen.includes(pen)||pen.includes(fen)));
   return same&&p.start&&p.end&&dt>=p.start.slice(0,dt.length)&&dt<=p.end.slice(0,dt.length);
  });
 }
 function scopedShows(f,ctx){
  return showsOf(f,ctx).filter(s=>has(ctx.programme,ctx.showProgramme(s))&&has(ctx.city,ctx.cityOfShow&&ctx.cityOfShow(s)));
 }
 function hasQaShow(f,shows,ctx){
  return shows.some(s=>QA_RE.test((f.screeningNotes||{})[ctx.keyOf(s)]||'')||!!((!f.qaShowKey||f.qaShowKey===ctx.keyOf(s))&&f.qaGuest&&minutes(f.qaEnd)>minutes(f.qaStart)));
 }
 function hasSubtitleMachine(f,shows,ctx){
  if(SUB_RE.test(String(f.subtitles||'')))return true;
  const notes=f.screeningNotes||{};
  return shows.some(s=>SUB_RE.test(String(notes[ctx.keyOf(s)]||'')));
 }
 function showFitsPicked(s,pickedShows,ctx){
  if(!pickedShows.length)return true;
  if(ctx.overlaps)return !pickedShows.some(p=>ctx.overlaps(s,p));
  const s1=ctx.showRange?ctx.showRange(s):null;if(!s1)return true;
  return !pickedShows.some(p=>{const s2=ctx.showRange?ctx.showRange(p):null;if(!s2)return false;return s1[0]<s2[1]-2&&s2[0]<s1[1]-2;});
 }
 function traitStatus(f,ctx){
  const shows=scopedShows(f,ctx);
  const up=ctx.isPast?shows.filter(s=>!ctx.isPast(s)):shows;
  const qa=hasQaShow(f,shows,ctx);
  const sub=hasSubtitleMachine(f,shows,ctx);
  const last=ctx.isPast?up.length===1:false;
  const wp=isFestivalWorldPremiere(f,ctx);
  let fit=false;
  if(up.length){
   const pickedShows=ctx.pickedShows||((ctx.picked&&ctx.picked.size)?(ctx.shows||[]).filter(s=>ctx.picked.has(ctx.keyOf(s))&&(!ctx.isPast||!ctx.isPast(s))):[]);
   fit=up.some(s=>!ctx.picked?.has(ctx.keyOf(s))&&showFitsPicked(s,pickedShows,ctx));
  }
  return {qa,sub,last,wp,fit,upcomingCount:up.length};
 }
 function matchesTraits(f,traits,ctx){
  const a=list(traits);if(!a.length)return true;
  const ts=traitStatus(f,ctx);
  return a.every(k=>!!ts[k]);
 }
 function status(f,ctx){
  const shows=scopedShows(f,ctx);
  const rec=ctx.watched[f.id],seen=!!(rec&&!rec.del&&rec.d);
  const w=ctx.want&&ctx.want[f.id];
  const upCount=ctx.isPast?shows.filter(s=>!ctx.isPast(s)).length:0;
  return {planned:shows.some(s=>ctx.picked.has(ctx.keyOf(s))),watched:seen,wanted:!seen&&!!(w&&!w.del),event:hasQaShow(f,shows,ctx),lastChance:ctx.isPast?upCount===1:false};
 }
 function category(f,mode,ctx){const m=list(mode);if(!m.length)return true;const s=status(f,ctx);let ts=null;const getTs=()=>ts||(ts=traitStatus(f,ctx));return m.some(k=>k==='planned'?s.planned:k==='want'?s.wanted:k==='watched'?s.watched:k==='unwatched'?!s.watched:k==='qa'?s.event:k==='sub'?getTs().sub:k==='last'?getTs().last:k==='wp'?getTs().wp:k==='fit'?getTs().fit:false);}
 // Film-hero labels only: retain full programme membership everywhere else.
 function featuredProgrammes(entries,info){
  const seen=new Set();
  return entries.filter(x=>x.p&&!seen.has(x.p.id)&&seen.add(x.p.id)).map(x=>({entry:x,info:info(x.p)})).sort((a,b)=>{
   const past=x=>x.info.status==='ended'?1:0,latest=x=>(x.info.status==='ended'?x.info.b:x.info.a)||x.info.b||0;
   return past(a)-past(b)||latest(b)-latest(a)||String(a.entry.p.id).localeCompare(String(b.entry.p.id));
  }).slice(0,2).map(x=>x.entry);
 }
 // Portrait -> landscape: fill the viewport with 5–10 posters, never a wide strip.
 function posterColumns(width,height){const ratio=Number(width)/Number(height);return Number.isFinite(ratio)&&ratio>0?Math.round(5+5*Math.min(1,Math.max(0,(ratio-.8)/.4))):5;}
 function posterPeriod(date,mode){const m=/^(\d{4})-(0[1-9]|1[0-2])-\d{2}$/.exec(String(date||''));if(!m)return '';return mode==='month'?m[1]+'-'+m[2]:mode==='quarter'?m[1]+'-Q'+Math.ceil(+m[2]/3):m[1];}
 function posterPeriods(entries,mode){return [...new Set(entries.map(e=>posterPeriod(e.rec.d,mode)).filter(Boolean))].sort().reverse();}
 /* 海报墙按专题筛选（2026-12-15）：给了 ctx.watchProgrammeIds 时按这部片在所选时段内每次观影实际所在的专题（绑定的场次；没绑场次的按观影日期落在哪个专题会期，与护照盖章同一套 shared/recap.js 的 watchProgrammes），
   不再按影片在不在该专题片单里——在别的影展看过、只是也在这个片单里的片不会混进来。没给时沿用片单归属。 */
 function posterEntries(entries,mode,period,programme='all',ctx={shows:[]}){const want=list(programme);return entries.filter(e=>posterPeriod(e.rec.d,mode)===period&&(!want.length||(ctx.watchProgrammeIds?ctx.watchProgrammeIds(e,v=>!!v&&posterPeriod(v.d,mode)===period).some(id=>want.includes(id)):inProgramme(e.f,programme,ctx))));}
 // 海报墙导出标题：二选一——选了专题按专题命名（时间放副标题），否则按年/季/月命名
 const EN_MON=['January','February','March','April','May','June','July','August','September','October','November','December'];
 function posterPeriodLabel(period,en){const s=String(period||'');let m=/^(\d{4})-Q([1-4])$/.exec(s);if(m)return en?'Q'+m[2]+' '+m[1]:m[1]+'年第'+'一二三四'[m[2]-1]+'季度';m=/^(\d{4})-(\d{2})$/.exec(s);if(m)return en?EN_MON[+m[2]-1]+' '+m[1]:m[1]+'年'+(+m[2])+'月';return /^\d{4}$/.test(s)?(en?s:s+'年'):s;}
 function posterTitle(o){const en=!!o.en,h=String(o.holder||'').trim(),lab=posterPeriodLabel(o.period,en),name=o.programmeName||'';
  if(name)return en?{title:(h?h+"'s ":'My ')+name+' Poster Wall',sub:'Cinema log'+(lab?' · '+lab:'')}:{title:(h||'我')+'的'+name+'海报墙',sub:'影院观影'+(lab?' · '+lab:'')};
  return en?{title:(lab?lab+' ':'')+'Cinema Poster Wall',sub:(h?h+"'s":'My')+' Film Passport'}:{title:lab+'影院观影海报墙',sub:(h||'我')+'的观影护照'};}
 // 往期专题书脊档案：按专题 id 固定复古馆藏色系，支持跨年分卷与单年分批展开（应对上百个专题）
const PROG_THEMES={
  "style-kaleidoscope":{bg:"#6d1f1d",fg:"#fdf8ef",soft:"#ebd5cc",deep:"#3f0e0d",artPos:"66% 52%"},
  "sundance-2027":{bg:"#0c3082",fg:"#f6f9ff",soft:"#c9dbff",deep:"#06194a",artPos:"50% 50%"},
  "iffr-2027":{bg:"#e0bd2f",fg:"#191407",soft:"#4a3d0a",deep:"#9c8010",light:true,artPos:"50% 50%"},
  "psiff-2027":{bg:"#144c49",fg:"#f7f4ec",soft:"#bfe0dc",deep:"#0a2b29",artPos:"50% 50%"},
  "sparrow-tribe-space":{bg:"#163d2d",fg:"#f6f2e8",soft:"#c2dbc9",deep:"#0b2218",artPos:"50% 54%"},
  "cinema-2026":{bg:"#243454",fg:"#f5f7fb",soft:"#c8d4ea",deep:"#131d33",artPos:"82% 50%"},
  "cinema-2027":{bg:"#4e3322",fg:"#fbf6ee",soft:"#e2cfc0",deep:"#2b1a10",artPos:"82% 50%"},
  "hainan-2026":{bg:"#144963",fg:"#f4f9fc",soft:"#c0dce9",deep:"#092838",artPos:"50% 80%"},
  "golden-horse-2026":{bg:"#342838",fg:"#fbf5f8",soft:"#e0cfde",deep:"#19111c",artPos:"52% 86%"},
  "golden-rooster-2026":{bg:"#493c54",fg:"#fdf7f0",soft:"#dfd5e8",deep:"#251d2d",artPos:"74% 48%"},
  "german-film-2026":{bg:"#354569",fg:"#f5f7fb",soft:"#cbd6ec",deep:"#1c263d",artPos:"75% 50%"},
  "tiantan-tour-2026":{bg:"#782c22",fg:"#fdf7f0",soft:"#efd2c9",deep:"#42140e",artPos:"92% 78%"},
  "wutianming-2026":{bg:"#1a4d57",fg:"#f5fafb",soft:"#c0dfe5",deep:"#0b282e",artPos:"56% 78%"},
  "pingyao-2026":{bg:"#1c4e6b",fg:"#f4f9fc",soft:"#c2ddec",deep:"#0d2a3b",artPos:"50% 62%"},
  "shanyi-2026":{bg:"#6b5346",fg:"#fdf8f2",soft:"#e7dad0",deep:"#3b2b23",artPos:"82% 50%"}
};
function programmeTheme(id){
  if(PROG_THEMES[id])return PROG_THEMES[id];
  const st=spineStyle(id);
  return {bg:st.bg,fg:st.ink||"#fffaf2",soft:"rgba(255,250,242,.8)",deep:"rgba(0,0,0,.35)",artPos:"50% 50%"};
}

 const SPINE_PALETTES=[
  {bg:'#9b4752',ink:'#fffaf2'},
  {bg:'#564882',ink:'#fffaf2'},
  {bg:'#2d6d88',ink:'#fffaf2'},
  {bg:'#663c58',ink:'#fffaf2'},
  {bg:'#3c4a7c',ink:'#fffaf2'},
  {bg:'#965a34',ink:'#fffaf2'},
  {bg:'#3e6552',ink:'#fffaf2'},
  {bg:'#6e523e',ink:'#fffaf2'}
 ];
 function spineStyle(id){
  let h=0,s=String(id||'');
  for(let i=0;i<s.length;i++)h=((h*31)+s.charCodeAt(i))>>>0;
  return SPINE_PALETTES[h%SPINE_PALETTES.length];
 }
 function spineTitle(name){
  const s=String(name||'').trim();
  const stripped=s.replace(/^(?:19|20)\d{2}\s*[年·・\-—]?\s*/,'').trim();
  return stripped.length>=2?stripped:s;
 }
 function progEndYear(p,endMs){
  const m1=/^(\d{4})/.exec(String(p&&p.end||''));
  if(m1)return m1[1];
  if(endMs&&Number.isFinite(endMs)&&endMs>0)return String(new Date(endMs).getUTCFullYear());
  const ms=String(p&&p.period||'').match(/\d{4}/g);
  if(ms&&ms.length)return ms[ms.length-1];
  const m2=/^(\d{4})/.exec(String(p&&p.start||''));
  return m2?m2[1]:'其他';
 }
 const PAST_YEAR_BATCH=12, PAST_OPEN_MIN=6;
 function groupPastByYear(items,getYear,batchSize=PAST_YEAR_BATCH){
  const map=new Map();
  (items||[]).forEach(item=>{
   const y=String(getYear(item)||'其他');
   if(!map.has(y))map.set(y,[]);
   map.get(y).push(item);
  });
  const years=[...map.entries()].sort((a,b)=>{
   if(a[0]==='其他')return 1;if(b[0]==='其他')return -1;
   return b[0].localeCompare(a[0]);
  }).map(([year,list])=>({year,items:list}));
  // 专题不多（≤ 一批）时不分年份，书脊一排放完，少点一层；分年时默认展开最近一年，
  // 不足 PAST_OPEN_MIN 个就连下一年一起展开，避免最近一年只有一两个专题、其余全收起
  const total=(items||[]).length;
  const byYear=years.length>1&&total>batchSize;
  let opened=0;
  years.forEach((g,i)=>{g.defOpen=!byYear||i===0||opened<PAST_OPEN_MIN;opened+=g.defOpen?g.items.length:0;});
  return {byYear,years,batchSize};
 }
 const api={indexedContext,showsOf,catalogueFilm,inSection,screeningGroups,matches,honorHit,festList,festHay,FESTS,inProgramme,inCity,status,category,list,has,toggle,DECADES,TRAITS,decadeLabel,yearMatches,traitStatus,matchesTraits,isFestivalWorldPremiere,featuredProgrammes,posterColumns,posterPeriod,posterPeriods,posterEntries,posterPeriodLabel,posterTitle,SPINE_PALETTES,programmeTheme,spineStyle,spineTitle,progEndYear,PAST_YEAR_BATCH,groupPastByYear};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SparrowLibrary=api;
})(typeof window!=='undefined'?window:this);
