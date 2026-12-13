
// Festival studio: the selection is independent of dated passport stamps unless user opts to sync.
const FestivalStudio = (() => {
  const lang=(zh,en)=>LANG==='en'?en:zh;
  const key='sparrow-festival-journals-v1';
  const series=p=>p.id.replace(/-20\d\d$/,'');
  // 能做总结的专题：除院线、常设空间外都可以（风格万相这类策展展映也行）
  const eligible=p=>!!p&&!p.id.startsWith('cinema-')&&!p.ongoing;
  // 影展＝带年份届次的专题。策展展映不进影展日历和「选一届」，在自己的专题页仍能做总结
  const isEdition=p=>/-20\d\d$/.test(p.id)&&eligible(p);
  const festivals=()=>PROGRAMMES.filter(isEdition);
  const shortName=p=>String(p.name||'').replace(/^20\d\d\s*年?\s*/,'').trim()||p.name||'';
  const compactName=p=>shortName(p).replace(/(国际)?(电影节|电影展|影展)$/,'')||shortName(p);
  const yearOf=p=>String(p.start||'').slice(0,4);
  const label=p=>shortName(p)+(yearOf(p)?' '+yearOf(p):'');
  const md=iso=>iso?String(iso).slice(5).replace('-','.'):'';
  const mdSlash=iso=>iso?String(iso).slice(5).replace('-','/'):'';
  const addDays=(iso,n)=>new Date(Date.parse(iso+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
  const STYLE_NAMES={passport:['护照典藏','Passport'],paper:['电影杂志','Magazine'],poster:['电影海报','Cinematic'],ticket:['复古票根','Ticket'],review:['影迷数据','Data review']};
  const styleName=s=>lang(...(STYLE_NAMES[s]||STYLE_NAMES.paper));
  function filmsFor(p){
    const ids=new Set([...progShows(p.id).map(s=>s.id),...(p.members||[])]);
    return catalogueFilms().filter(f=>!f.ev&&(f.prog===p.id||p.sections?.[f.id]||ids.has(f.id))).sort(filmOrder);
  }
  // 存储（2026-12-13 起随个人档案同步，js/sync.js 的 fjSnap / fjApply）：{届次id:总结（带修改时间 t）| {del:1,t}}
  function read(){
    const saved=JSON.parse(localStorage.getItem(key)||'{}');
    if(!saved||typeof saved!=='object'||Array.isArray(saved))throw Error('Invalid journal');
    return saved;
  }
  function journals(){try{const all=read(),out={};for(const id in all)if(all[id]&&!all[id].del)out[id]=all[id];return out;}catch{return {};}}
  function prior(p,films){
    const shows=new Set();
    for(const s of progShows(p.id)){
      if(F[s.id]?.ev)continue;
      for(const id of [s.id,...(F[s.id]?.screeningParts||[])])shows.add(id+'|'+keyOf(s)+'|'+showIso(s));
    }
    const here=new Set(), seen=new Set();
    for(const f of films){
      const rec=watched[f.id];
      if(!rec||rec.del||!rec.d)continue;
      seen.add(f.id);
      if(SparrowGrowth.views(rec).some(v=>v.k&&shows.has(f.id+'|'+resolveKey(v.k)+'|'+v.d)))here.add(f.id);
    }
    return {here,seen};
  }
  const SCREENING_TYPES=[
    ['official','正式展映','Official'],
    ['extended','延长展映','Extended'],
    ['tour','巡回展映','Touring'],
    ['market','市场放映','Market'],
    ['press','媒体场','Press'],
    ['masterclass','大师班','Masterclass'],
    ['forum','论坛活动','Forum'],
    ['other','非本届补看','Elsewhere']
  ];
  const DEFAULT_TYPES=['official','extended','tour','market','press'];
  function classifyScreening(show,film,p){
    if(show&&(show.kind||show.type)){
      const k=String(show.kind||show.type);
      if(SCREENING_TYPES.some(x=>x[0]===k))return k;
    }
    if(film&&film.ev){
      const txt=[film.cn,film.en,film.section].join(' ');
      return /大师班|讲堂|Masterclass/i.test(txt)?'masterclass':'forum';
    }
    const k=(show&&typeof keyOf==='function'&&keyOf(show))||show?.k||'';
    const note=String((film&&film.screeningNotes&&k?film.screeningNotes[k]:'')||'');
    if(/延长展映|Extended/i.test(note))return 'extended';
    if(/媒体|记者|Press|P&I/i.test(note))return 'press';
    if(/市场|Market/i.test(note))return 'market';
    if(/巡回|巡展|Tour/i.test(note))return 'tour';
    const d=show&&(show.d||(typeof showIso==='function'?showIso(show):''));
    const extStart=(DATES.milestones[p?.id]||[]).find(m=>/延长展映开始|Extended/i.test(m[1]||m[2]||''))?.[0];
    if(d&&extStart&&d>=extStart)return 'extended';
    return 'official';
  }
  function cleanPicks(raw){
    const out={};
    if(!raw||typeof raw!=='object')return out;
    for(const [k,,,type] of FestivalPrint.PICK_FIELDS){
      if(typeof raw[k]==='string'&&raw[k].trim())out[k]=raw[k].trim().slice(0,type==='text'?60:80);
    }
    return out;
  }
  function clean(raw,films){
    const valid=new Set(films.map(f=>f.id));
    const ids=a=>[...new Set(Array.isArray(a)?a:[])].filter(id=>valid.has(id));
    const here=ids(raw.here), elsewhere=ids(raw.elsewhere).filter(id=>!here.includes(id));
    const deckValid=new Set(FestivalPrint.DECK_DEFAULT);
    const deckOrder=Array.isArray(raw.deckOrder)?[...new Set(raw.deckOrder.filter(k=>deckValid.has(k)))]:[];
    const deckHidden=Array.isArray(raw.deckHidden)?[...new Set(raw.deckHidden.filter(k=>deckValid.has(k)))]:FestivalPrint.DECK_HIDDEN_DEFAULT.slice();
    const typeValid=new Set(SCREENING_TYPES.map(x=>x[0]));
    const includeTypes=Array.isArray(raw.includeTypes)?[...new Set(raw.includeTypes.filter(k=>typeValid.has(k)))]:[];
    return {here,elsewhere,city:typeof raw.city==='string'?raw.city.slice(0,80):'',top:ids(raw.top).filter(id=>here.includes(id)).slice(0,10),
      caption:typeof raw.caption==='string'?raw.caption.slice(0,48):'',
      style:['passport','paper','poster','ticket','review'].includes(raw.style)?raw.style:'paper',
      scope:raw.scope==='all'?'all':'here',
      posterTone:raw.posterTone==='light'?'light':'dark',
      coverSource:['poster','photo','collage'].includes(raw.coverSource)?raw.coverSource:'poster',
      coverFocus:['top','center','bottom'].includes(raw.coverFocus)?raw.coverFocus:'center',
      autoAccent:raw.autoAccent!==false,
      includeTypes:includeTypes.length?includeTypes:DEFAULT_TYPES.slice(),
      picks:cleanPicks(raw.picks),
      deckOrder:deckOrder.length?deckOrder:FestivalPrint.DECK_DEFAULT.slice(),
      deckHidden};
  }
  const button=(act,label,attr='')=>'<button type="button" data-fs="'+act+'" '+attr+'>'+label+'</button>';
  function entry(p){
    if(!eligible(p))return '';
    return '<div class="fs-entry">'+button('open',lang('做一份影展总结','Make a recap'),'data-id="'+esc(p.id)+'" class="fs-primary"')+
      (isEdition(p)?'<a href="#festival-'+series(p)+'">'+lang('历届与重要日期','Editions & dates')+' ›</a>':'')+'</div>';
  }
  // 片单页底部悬浮按钮只在闭幕后出现（做影展总结）；闭幕前不放，避免一直挡着片单，我的排片在导航里
  function stickyBar(p){
    if(!eligible(p))return '';
    const ended=!p.ongoing&&p.end&&p.end<todayISO();
    if(!ended)return '';
    return '<div class="fs-sticky-bar" role="region" aria-label="'+esc(lang('影展快捷操作','Festival actions'))+'">'+
      button('open',lang('做影展总结','Make a recap'),'data-id="'+esc(p.id)+'" class="fs-primary"')+'</div>';
  }
  // 日历里的全部届次：有片单的专题 + data/festival-dates.json 里只有日期的届次（柏林、戛纳…）
  // 2026 及更早、没有片单的届次不进影展日历（只是不显示，数据还在；以后补上片单会自动出现）
  const HIDE_NO_LIST_UNTIL='2026';
  const listed=p=>p.datesOnly?false:filmsFor(p).length>0;
  function allEditions(){
    return festivals().concat(DATES.editions.filter(a=>!PG[a[0]]).map(([id,zh,en,city,start,end])=>({id,name:lang(zh,en),en,city,start,end,datesOnly:true})))
      .filter(p=>yearOf(p)>HIDE_NO_LIST_UNTIL||listed(p));
  }
  function upcomingDates(days,limit){
    const today=todayISO(),end=addDays(today,days),out=[];
    for(const p of allEditions())milestones(p).forEach(([d,zh,en],i)=>{if(d>=today&&d<=end)out.push({d,zh,en,p,i});});
    return out.sort((a,b)=>a.d.localeCompare(b.d)||a.p.start.localeCompare(b.p.start)).slice(0,limit);
  }
  function hubDates(){
    const list=upcomingDates(60,2);
    if(!list.length)return '<span>'+lang('新的节点公布后会出现在这里','New key dates will show here')+'</span>';
    return list.map(x=>'<span><time>'+mdSlash(x.d)+'</time>'+esc(compactName(x.p))+' · '+esc(lang(x.zh,x.en))+'</span>').join('');
  }
  // 专题页顶部：左边影展日历（带最近两个节点），右边影展总结
  function nav(){
    if(!datesOk)loadDates().then(()=>{if(!datesOk)return;const el=document.querySelector('.fs-hub-dates');if(el)el.innerHTML=hubDates();});
    return '<div class="fs-hub">'+
      '<a class="fs-hub-card" href="#festivals"><span class="fs-kicker">'+lang('影展日历','Festival calendar')+'</span>'+
      '<span class="fs-hub-dates">'+hubDates()+'</span><span class="fs-hub-go" aria-hidden="true">›</span></a>'+
      '<button type="button" class="fs-hub-card" data-fs="choose"><span class="fs-kicker">'+lang('影展总结','Festival recap')+'</span>'+
      '<b>'+lang('选片、排最爱，存成小红书组图','Pick, rank and save a photo set')+'</b>'+
      '<span class="fs-hub-cta">'+lang('做一份总结','Make one')+'</span></button></div>';
  }
  function modal(title){
    const d=document.createElement('dialog');
    d.className='fs-dialog'; d.setAttribute('aria-label',title);
    d.innerHTML='<header><b>'+esc(title)+'</b>'+button('close',lang('关闭','Close'))+'</header><div class="fs-content"></div>';
    document.body.appendChild(d);
    const exit=()=>d.close();
    window.addEventListener('hashchange',exit);
    d.addEventListener('close',()=>{window.removeEventListener('hashchange',exit);d.remove();},{once:true});
    d.querySelector('[data-fs=close]').onclick=exit;
    d.showModal();return d;
  }
  // 一届影展的个人记录：存过总结就用存的，没存过就用护照里本届场次的盖章
  function recordOf(p){
    const local=!!PG[p.id],films=local?filmsFor(p):[],raw=journals()[p.id];
    const v=raw&&typeof raw==='object'?clean(raw,films):null;
    const pr=local&&!v?prior(p,films):{here:new Set()};
    return {p,films,here:v?v.here:[...pr.here],saved:!!v,style:v?v.style:'',top:v?v.top:[],
      city:v&&v.city&&cityCenter(v.city)?v.city:'',savedAt:raw&&typeof raw.savedAt==='string'?raw.savedAt:''};
  }
  const SWATCHES=['#8e2a22','#2f6f6c','#b26a1f','#3d4f7a','#6b4a7a','#5a6b3a'];
  const swatch=p=>SWATCHES[[...series(p)].reduce((a,ch)=>a+ch.charCodeAt(0),0)%SWATCHES.length];
  function choose(){
    loadDates();
    const d=modal(lang('为哪一届做总结？','Which edition?'));
    d.classList.add('fs-choose');
    const today=todayISO(),recs=festivals().map(recordOf);
    const mine=r=>r.saved||r.here.length;
    let mode=recs.some(mine)?'mine':'all',more=false;
    d.querySelector('.fs-content').innerHTML='<div class="fs-choose-bar"><input type="search" aria-label="'+lang('搜索影展','Search')+'" placeholder="'+lang('影展、城市、年份','Festival, city or year')+'">'+
      '<div class="fs-seg">'+button('ch-all',lang('全部 ','All ')+recs.length)+button('ch-mine',lang('我去过 ','Mine ')+recs.filter(mine).length)+'</div></div>'+
      '<p class="fs-choose-sub">'+lang('数字是你在本届实看的部数 / 片单总数','Numbers: films you saw here / programme size')+'</p>'+
      '<div class="fs-choose-list"></div><p class="fs-note">'+lang('风格万相等策展专题不在这里，去它的专题页做总结。','Curated series are not listed. Make their recap from the programme page.')+'</p>';
    const input=d.querySelector('input'),list=d.querySelector('.fs-choose-list');
    const row=r=>{
      const {p,films,here,saved}=r,pct=films.length?Math.min(100,Math.round(100*here.length/films.length)):0;
      return '<button type="button" class="fs-ch-row" data-fs="open" data-id="'+esc(p.id)+'" '+(films.length?'':'disabled')+'>'+
        '<span class="fs-ch-sw" style="background:'+swatch(p)+'"></span>'+
        '<span class="fs-ch-main"><b>'+esc(label(p))+'</b><small>'+md(p.start)+' — '+md(p.end)+(p.city?' · '+esc(p.city):'')+'</small></span>'+
        (saved?'<span class="fs-tag">'+lang('已存总结','Saved')+'</span>':'')+
        (films.length?'<span class="fs-ch-count"><span><b>'+here.length+'</b> / '+films.length+'</span><i><i style="width:'+pct+'%"></i></i></span>':'<span class="fs-ch-count">'+lang('片单待公布','Programme pending')+'</span>')+'</button>';
    };
    const soonRow=r=>button('open','<span class="fs-ch-sw" style="background:'+swatch(r.p)+'"></span><b>'+esc(compactName(r.p))+'</b> '+md(r.p.start)+' · '+(r.films.length?r.films.length+lang(' 部',' films'):lang('片单待公布','Pending')),'class="fs-ch-chip" data-id="'+esc(r.p.id)+'" '+(r.films.length?'':'disabled'));
    function render(){
      d.querySelector('[data-fs=ch-all]').setAttribute('aria-pressed',String(mode==='all'));
      d.querySelector('[data-fs=ch-mine]').setAttribute('aria-pressed',String(mode==='mine'));
      const q=input.value.trim().toLowerCase();
      const rows=recs.filter(r=>(mode==='all'||mine(r))&&(!q||[r.p.name,r.p.city,yearOf(r.p)].join(' ').toLowerCase().includes(q)));
      const live=rows.filter(r=>r.p.start<=today&&r.p.end>=today),past=rows.filter(r=>r.p.end<today).sort((a,b)=>b.p.start.localeCompare(a.p.start)),soon=rows.filter(r=>r.p.start>today);
      const head=(zh,en)=>'<h3>'+lang(zh,en)+'</h3>';
      const shown=more||q?past:past.slice(0,5),rest=past.slice(shown.length);
      list.innerHTML=(live.length?head('进行中','Now on')+live.map(row).join(''):'')+
        (past.length?head('已结束','Ended')+shown.map(row).join('')+(rest.length?'<p class="fs-ch-more">'+lang('还有 '+rest.length+' 届：','+'+rest.length+': ')+esc(rest.map(r=>compactName(r.p)).join('、'))+' '+button('ch-more',lang('展开','Show'))+'</p>':''):'')+
        (soon.length?head('即将开始 · 片单可以先看','Upcoming')+'<div class="fs-ch-chips">'+soon.map(soonRow).join('')+'</div>':'')||
        '<div class="fs-empty"><b>'+(mode==='mine'&&!q?lang('还没有影展记录','No festival records yet'):lang('没有匹配的影展','No matches'))+'</b><span>'+(mode==='mine'&&!q?lang('切到「全部」，挑一届开始选片。','Switch to All and pick an edition.'):lang('换个关键词试试。','Try another word.'))+'</span></div>';
    }
    input.oninput=render;
    d.addEventListener('click',e=>{
      const b=e.target.closest('[data-fs]');if(!b)return;
      if(b.dataset.fs==='ch-all'||b.dataset.fs==='ch-mine'){mode=b.dataset.fs.slice(3);render();}
      if(b.dataset.fs==='ch-more'){more=true;render();}
    });
    render();
  }
  function syncToPassport(p,filmIds){
    if(typeof watched!=='object'||typeof saveWatched!=='function')return 0;
    const today=typeof todayISO==='function'?todayISO():new Date().toISOString().slice(0,10);
    const defDay=p.end&&p.end<today?p.end:(p.start&&p.start<=today?today:(p.start||today));
    let added=0;
    for(const id of filmIds){
      const cur=watched[id];
      if(cur&&!cur.del&&cur.d)continue;
      watched[id]={d:defDay,r:0,k:'',t:Math.max(Date.now(),(cur?.t||0)+1)};
      added++;
    }
    if(added)saveWatched();
    return added;
  }
  function importLetterboxd(csvText,p,films){
    if(typeof SparrowEcosystem==='undefined'||typeof SparrowEcosystem.parseImportCSV!=='function')return {here:[],elsewhere:[],total:0};
    const res=SparrowEcosystem.parseImportCSV(csvText,films,typeof watched==='object'?watched:{});
    const here=[],elsewhere=[];
    for(const item of res.matched||[]){
      if(item.kind==='want')continue;
      const d=item.date||'';
      const inRange=!!(d&&p.start&&d>=p.start&&(!p.end||d<=p.end));
      if(inRange)here.push(item.film.id);else elsewhere.push(item.film.id);
    }
    return {here,elsewhere,total:here.length+elsewhere.length,source:res.source};
  }
  // 足迹：每届取总结里选的到访城市，没选就用举办城市；同城合并，按开幕日期排
  const geoOf=c=>typeof cityCenter==='function'?cityCenter(c):null;
  function hostCity(r){
    if(r.city&&geoOf(r.city))return r.city;
    return String(r.p.city||'').split(/[ ·、,\/]+/).map(s=>s.trim()).find(c=>c&&geoOf(c))||'';
  }
  function footprintData(records,year,current){
    const rs=records.filter(r=>(r.here.length||r.saved)&&(!year||yearOf(r.p)===year)).sort((a,b)=>a.p.start.localeCompare(b.p.start));
    const byCity=new Map();let films=0;
    for(const r of rs){
      films+=r.here.length;
      const city=hostCity(r),g=city&&geoOf(city);if(!g)continue;
      const pt=byCity.get(city)||{city,lat:g[0],lon:g[1],date:r.p.start,count:0,current:false};
      pt.count++;if(current&&r.p.id===current)pt.current=true;
      byCity.set(city,pt);
    }
    return {year,festivals:rs.length,cities:byCity.size,films,points:[...byCity.values()]};
  }
  function open(p){
    const films=filmsFor(p);
    if(!films.length)return toast(lang('片单待公布','Programme pending'));
    const byID=new Map(films.map(f=>[f.id,f])), previous=prior(p,films);
    const saved=journals()[p.id];
    const data=clean(saved||{here:[...previous.here],elsewhere:[...previous.seen]},films);
    const here=new Set(data.here), elsewhere=new Set(data.elsewhere);
    if(data.includeTypes.includes('other'))data.scope='all';
    let top=data.top, photos=[], holderImg=null, page=0, format='3:4', timer, step=0, disposed=false, busy=false;
    let dirty=false, saveTimer=null, showTip=!saved&&previous.here.size>0, flt='';
    const cache=new Map(),qr=qrMatrix(homeURL()+'#prog-'+p.id);
    if(!here.size&&elsewhere.size)data.scope='all';
    let holderName='';
    try{
      holderName=localStorage.getItem('sparrow-holder')||'';
      const photoSrc=localStorage.getItem('sparrow-holder-photo')||'';
      if(photoSrc&&typeof loadImg==='function')loadImg(photoSrc).then(im=>{if(im&&!disposed){holderImg=im;preview();}}).catch(()=>{});
    }catch{}
    const d=modal(label(p)), $=s=>d.querySelector(s);
    d.classList.add('fs-studio');
    const select=(k,options,extra='')=>'<select aria-label="'+esc(k)+'" '+extra+'>'+options.map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join('')+'</select>';
    const shows=progShows(p.id);
    const cities=[...new Set([...shows.map(s=>VN[s.v]?.city),...(p.city||'').split(' · ')].filter(v=>v&&geoOf(v)))];
    const units=[...new Set(Object.values(p.sections||{}).flat().filter(v=>typeof v==='string'))];
    const allDirs=[...new Set(films.flatMap(f=>String(f.dir||'').split(/[、,，\/]/).map(s=>s.trim()).filter(Boolean)))];
    const filmOpts=(preferred)=>{
      const pref=new Set(preferred||[]);
      const ordered=[...films.filter(f=>pref.has(f.id)),...films.filter(f=>!pref.has(f.id))];
      return [['',lang('跳过 / 不填','Skip')],...ordered.map(f=>[f.id,(p.filmTitles?.[f.id]||f.cn)+(f.year?' ('+f.year+')':'')])];
    };
    const pickRowsHTML=()=>FestivalPrint.PICK_FIELDS.map(([k,zh,en,type])=>{
      const val=data.picks[k]||'';
      if(type==='film')return '<label class="fs-pick-row"><span>'+esc(lang(zh,en))+'</span>'+select(zh,filmOpts(k==='missed'?films.filter(f=>!here.has(f.id)).map(f=>f.id):[...here]),'data-pick="'+k+'"')+'</label>';
      if(type==='dir')return '<label class="fs-pick-row"><span>'+esc(lang(zh,en))+'</span><input list="fs-dirs-'+esc(p.id)+'" data-pick="'+k+'" maxlength="40" placeholder="'+esc(lang('输入或选择导演','Director'))+'" value="'+esc(val)+'"></label>';
      return '<label class="fs-pick-row"><span>'+esc(lang(zh,en))+'</span><input data-pick="'+k+'" maxlength="60" placeholder="'+esc(lang('写下最难忘的一刻','A moment to remember'))+'" value="'+esc(val)+'"></label>';
    }).join('')+'<datalist id="fs-dirs-'+esc(p.id)+'">'+allDirs.map(x=>'<option value="'+esc(x)+'">').join('')+'</datalist>';
    const STEPS=[lang('选片','Films'),lang('最爱与寄语','Favourites'),lang('版式与导出','Style & export')];
    const seg=(items)=>'<div class="fs-seg">'+items.map(([act,l,attr])=>button(act,l,attr||'')).join('')+'</div>';

    $('.fs-content').innerHTML=`
      <nav class="fs-steps" aria-label="${lang('步骤','Steps')}">${STEPS.map((s,i)=>button('step','<i>'+(i+1)+'</i>'+s,'data-val="'+i+'"')).join('<span aria-hidden="true">›</span>')}</nav>
      <section class="fs-left">
        <div class="fs-step" data-step="0">
          <div class="fs-pick-tools">
            ${units.length>1?select('Section',[['',lang('单元：全部','All sections')],...units.map(x=>[x,x])],'class="fs-unit"'):''}
            <input type="search" placeholder="${lang('搜片名、导演','Search title or director')}" aria-label="${lang('搜索片单','Search films')}">
          </div>
          <div class="fs-chips-row">${[['',lang('全部','All')],['here',lang('本届看过','Here')],['else',lang('别处看过','Elsewhere')],['none',lang('没看','Not seen')]].map(([v,l])=>button('flt',l+' <span></span>','data-val="'+v+'"')).join('')}</div>
          <div class="fs-src-row">
            ${button('src-passport',lang('把护照记录都标成本届','Use passport stamps'))}
            ${button('src-lb',lang('导入 Letterboxd','Import Letterboxd'))}
            ${button('batch',lang('筛出来的都标成本届','Mark results'))}
            ${button('reset',lang('清空','Clear'))}
            <input hidden class="fs-csv" type="file" accept=".csv,text/csv">
          </div>
          <p class="fs-tip" hidden></p>
          <div class="fs-list"></div>
        </div>
        <div class="fs-step" data-step="1">
          <h3>${lang('我的最爱','My favourites')} <small>${lang('点片名排进来，最多 10 部，第 1 部上封面','Tap to rank up to 10. No. 1 is the cover.')}</small></h3>
          <div class="fs-top"></div>
          <label class="fs-field"><span>${lang('写给这一届的一句话','One line for this edition')} <small class="fs-cap-count"></small></span>
            <input class="fs-caption" maxlength="48" placeholder="${lang('可以不写','Optional')}" value="${esc(data.caption)}"></label>
          <label class="fs-field"><span>${lang('到访城市','City visited')} <small>${lang('用在封面和足迹页','Used on the cover and route page')}</small></span>
            ${select('Visited',[['',lang('不标记','None')],...cities.map(x=>[x,x])])}</label>
          <details class="fs-sub"><summary>${lang('影展之最 · 都可以跳过','Highlights · all optional')}</summary>
          <div class="fs-picks-box">${pickRowsHTML()}</div></details>
          <details class="fs-sub"><summary>${lang('现场照片 · 最多 9 张','Photos · up to 9')}</summary>
          <p class="fs-hint">${lang('照片只在这台设备上处理，不会随总结保存。','Photos stay on this device and are not saved.')}</p>
          <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple><div class="fs-photos"></div></details>
        </div>
        <div class="fs-step" data-step="2">
          <h3>${lang('版式','Style')}</h3>
          <div class="fs-themes">${Object.keys(STYLE_NAMES).map(id=>{const th=FestivalPrint.THEMES[id];
            return button(id,'<span class="fs-th-sw" style="background:'+th.paper+';color:'+th.accent+'"><i style="background:'+th.accent+'"></i><i style="background:'+th.ink+'"></i></span>'+styleName(id));}).join('')}</div>
          <div class="fs-poster-opts">
            <div class="fs-opt-row"><span>${lang('封面','Cover')}</span>${seg([['csrc-poster',lang('片海报','Poster')],['csrc-photo',lang('现场照片','Photo')],['csrc-collage',lang('多图拼贴','Collage')]])}</div>
            <div class="fs-opt-row"><span>${lang('裁切','Crop')}</span>${seg([['cfoc-top',lang('偏上','Top')],['cfoc-center',lang('居中','Center')],['cfoc-bottom',lang('偏下','Bottom')]])}</div>
            <div class="fs-opt-row"><span>${lang('底色','Tone')}</span>${seg([['tone-dark',lang('深色','Dark')],['tone-light',lang('浅色','Light')]])}${button('auto-accent',lang('跟海报取色','Match poster'),'class="fs-pill"')}</div>
          </div>
          <h3>${lang('怎么算部数','What counts')}</h3>
          ${seg([['here',''],['all','']])}
          <details class="fs-sub"><summary>${lang('按放映类型筛选','Filter by screening type')}</summary>
          <p class="fs-hint">${lang('只影响「本届」的部数，比如不算媒体场。','Only affects films seen here, e.g. leave out press screenings.')}</p>
          <div class="fs-types">${SCREENING_TYPES.filter(([k])=>k!=='other').map(([k,zh,en])=>button('stype-'+k,lang(zh,en),'class="fs-pill"')).join('')}</div></details>
          <h3>${lang('这一组有哪些页','Pages in this set')} <small>${lang('点名字开关，箭头调顺序','Tap to toggle, arrows to reorder')}</small></h3>
          <div class="fs-deck"></div>
          <details class="fs-sub"><summary>${lang('观影护照与备份','Passport & backup')}</summary>
            <div class="fs-actions">${button('sync-pp',lang('把本届实看记进观影护照','Add to my passport'))}</div>
            <p class="fs-hint">${lang('只补还没盖章的片，不改已有的评分和日期。','Adds unstamped films only. Ratings and dates stay.')}</p>
            <div class="fs-actions">${button('backup',lang('备份这一届','Back up'))}${button('restore',lang('读取备份','Restore'))}</div>
            <input hidden class="fs-json" type="file" accept=".json">
          </details>
        </div>
      </section>
      <section class="fs-right">
        <div class="fs-formats">${seg([['fmt-3:4',lang('3:4 组图','3:4 set')],['fmt-1:1',lang('1:1 组图','1:1 set')],['fmt-9:16',lang('9:16 组图','9:16 set')],['fmt-long',lang('长图','Long')]])}</div>
        <div class="fs-preview"><canvas width="1080" height="1440"></canvas></div>
        <div class="fs-pager">${button('prev','‹','aria-label="Previous"')}<span class="fs-counter"></span>${button('next','›','aria-label="Next"')}</div>
        <p class="fs-preview-note">${lang('勾选时，封面上的部数和海报会跟着变','The cover updates as you pick')}</p>
        <div class="fs-exports">${button('single',lang('存这一页','Save page'))}${button('long',lang('存成长图','Long image'))}${button('zip','','class="fs-primary"')}</div>
        <p class="fs-share">${button('share-web',lang('复制分享链接','Copy share link'),'class="fs-link"')}</p>
      </section>
      <footer class="fs-foot">
        <span class="fs-foot-sum"></span>
        ${button('undo',lang('撤销','Undo'),'class="fs-link" disabled')}
        <span class="fs-foot-nav">${button('back','‹ '+lang('上一步','Back'))}${button('next-step','','class="fs-primary"')}</span>
      </footer><div class="fs-msg" role="status"></div>`;
    const msg=text=>{$('.fs-msg').textContent=text;};
    const search=$('input[type=search]'),unit=$('.fs-unit');
    const city=$('select[aria-label=Visited]');
    city.value=data.city;
    for(const [k] of FestivalPrint.PICK_FIELDS){
      const el=d.querySelector('[data-pick="'+k+'"]');
      if(el)el.value=data.picks[k]||'';
    }
    const filmTypeOf=new Map();
    for(const s of shows){
      const f=F[s.id];if(!f)continue;
      const t=classifyScreening(s,f,p);
      for(const fid of [s.id,...(f.screeningParts||[])]){
        const set=filmTypeOf.get(fid)||new Set();set.add(t);filmTypeOf.set(fid,set);
      }
    }
    const hereCounted=()=>{
      const allowed=new Set(data.includeTypes),out=[];
      for(const id of here){
        const ts=filmTypeOf.get(id);
        if(!ts||[...ts].some(t=>allowed.has(t)))out.push(id);
      }
      return out;
    };
    const selected=()=>data.scope==='all'?[...hereCounted(),...elsewhere]:hereCounted();
    const snapshot=()=>({...data,here:[...here],elsewhere:[...elsewhere],top:[...top],picks:{...data.picks},deckOrder:[...data.deckOrder],deckHidden:[...data.deckHidden],includeTypes:[...data.includeTypes]});
    let undo=null, matches=[];
    function remember(){undo=snapshot();$('[data-fs=undo]').disabled=false;}
    function apply(v){
      Object.assign(data,v);top=v.top.slice();here.clear();elsewhere.clear();
      v.here.forEach(id=>here.add(id));v.elsewhere.forEach(id=>elsewhere.add(id));
      $('.fs-caption').value=v.caption;city.value=v.city;
      for(const [k] of FestivalPrint.PICK_FIELDS){
        const el=d.querySelector('[data-pick="'+k+'"]');
        if(el)el.value=data.picks[k]||'';
      }
    }
    // 自动保存：有改动才写，关掉对话框时立刻写
    function persist(){
      clearTimeout(saveTimer);
      if(!dirty)return;
      try{
        const all=read();
        if(!here.size&&!elsewhere.size){if(all[p.id]&&!all[p.id].del)all[p.id]={del:1,t:Date.now()};}
        else all[p.id]={...snapshot(),savedAt:todayISO(),t:Date.now()};
        localStorage.setItem(key,JSON.stringify(all));
        dirty=false;
      }catch{msg(lang('这台设备存不下，可以在「观影护照与备份」里下载备份','Unable to save here. Download a backup.'));}
    }
    function touch(){dirty=true;clearTimeout(saveTimer);saveTimer=setTimeout(persist,800);}
    const passDate=id=>previous.seen.has(id)&&watched[id]?.d?watched[id].d:'';
    function rows(){
      const q=search.value.trim().toLowerCase();
      const pool=films.filter(f=>(!unit||!unit.value||programmeFilmInSection(f,p.id,unit.value))&&
        (!q||[f.cn,f.en,f.o,f.dir,f.dirO,p.filmTitles?.[f.id]].join(' ').toLowerCase().includes(q)));
      const cnt={'':pool.length,here:0,else:0,none:0};
      for(const f of pool)cnt[here.has(f.id)?'here':elsewhere.has(f.id)?'else':'none']++;
      d.querySelectorAll('[data-fs=flt]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.val===flt));b.querySelector('span').textContent=cnt[b.dataset.val];});
      matches=pool.filter(f=>!flt||(flt==='here'?here.has(f.id):flt==='else'?elsewhere.has(f.id):!here.has(f.id)&&!elsewhere.has(f.id)));
      const list=$('.fs-list'),scroll=list.scrollTop;
      list.innerHTML=matches.map(f=>{
        const sec=(p.sections?.[f.id]||[])[0]||'',pd=passDate(f.id);
        const note=previous.here.has(f.id)&&pd?'<em class="fs-tag">'+lang('护照已记录 ','Stamped ')+mdSlash(pd)+'</em>':
          pd?'<em class="fs-tag fs-tag-soft">'+lang('以前在别处看过','Seen before')+'</em>':'';
        return `<div class="fs-row" data-id="${esc(f.id)}">
        <button type="button" class="fs-row-main" data-fs="film" aria-pressed="${here.has(f.id)}">
        ${pst(f.id)?pimg(f.id,360,'loading="lazy" alt=""'):'<span class="fs-noimg"></span>'}
        <span><b>${esc(p.filmTitles?.[f.id]||f.cn)}</b><small>${esc([f.dir,f.year,sec].filter(Boolean).join(' · '))}</small>${note}</span></button>
        <span class="fs-toggle" role="group" aria-label="${lang('在哪看的','Where')}">${button('film',lang('本届','Here'),'aria-pressed="'+here.has(f.id)+'"')}${button('else',lang('别处','Elsewhere'),'aria-pressed="'+elsewhere.has(f.id)+'"')}</span></div>`;
      }).join('')||'<p class="fs-hint">'+lang('没有匹配的影片','No matches')+'</p>';
      list.scrollTop=scroll;
      $('[data-fs=batch]').disabled=!matches.length||(!q&&!flt&&!(unit&&unit.value));
      const tip=$('.fs-tip');
      tip.hidden=!showTip;
      if(showTip)tip.innerHTML=lang('护照里有 '+previous.here.size+' 部本届的观影记录，已经帮你勾好。','Pre-selected '+previous.here.size+' films stamped at this edition. ')+button('tip-undo',lang('撤销','Undo'),'class="fs-link"');
    }
    function ranks(){
      $('.fs-top').innerHTML=[...top,...[...here].filter(id=>!top.includes(id))].map((id,i)=>{
        const ranked=i<top.length,f=byID.get(id);
        return '<div class="fs-row fs-rank'+(ranked?' is-ranked':'')+'" data-id="'+esc(id)+'">'+button('rank','<i>'+(ranked?i+1:'＋')+'</i><span>'+esc(p.filmTitles?.[id]||f.cn)+'<small>'+esc([f.dir,f.year].filter(Boolean).join(' · '))+'</small></span>','aria-pressed="'+ranked+'"')+
          (ranked?button('up','↑','aria-label="Up" '+(i?'':'disabled'))+button('down','↓','aria-label="Down" '+(i+1<top.length?'':'disabled')):'')+'</div>';
      }).join('')||'<p class="fs-hint">'+lang('在第 1 步把看过的片标成「本届」，这里就能排名。','Mark films as Here in step 1 to rank them.')+'</p>';
      $('.fs-cap-count').textContent=$('.fs-caption').value.length+' / 48';
    }
    function deckList(pages){
      const labelMap=new Map(FestivalPrint.DECK_ITEMS.map(([k,zh,en])=>[k,lang(zh,en)]));
      const hid=new Set(data.deckHidden),n={};
      for(const pg of pages)n[pg.type]=(n[pg.type]||0)+1;
      const why={top:lang('第 2 步排了最爱才有','Rank favourites first'),photos:lang('第 2 步加了照片才有','Add photos first'),closing:lang('写了寄语或影展之最才有','Add a line or highlights first'),
        footprint:lang('今年去过两座以上城市才有','Needs two or more cities this year'),ratings:lang('护照里有评分才有','Needs ratings'),stamps:lang('护照盖了章才有','Needs stamps')};
      $('.fs-deck').innerHTML=FestivalPrint.deckOrderOf(data.deckOrder).map((k,i,arr)=>{
        const on=!hid.has(k),cnt=n[k]||0;
        return '<div class="fs-row" data-deck="'+k+'">'+
        button('deck-toggle','<i class="fs-switch" aria-hidden="true"></i><span>'+esc(labelMap.get(k)||k)+'<small>'+(on?(cnt?cnt+lang(' 页',' p'):why[k]||''):lang('不放进这一组','Off'))+'</small></span>','aria-pressed="'+on+'"')+
        button('deck-up','↑','aria-label="Up" '+(i?'':'disabled'))+
        button('deck-down','↓','aria-label="Down" '+(i+1<arr.length?'':'disabled'))+'</div>';
      }).join('');
    }
    const plannedIds=[...new Set(shows.filter(s=>typeof picked!=='undefined'&&picked.has(keyOf(s))).map(s=>s.id))];
    let route=null;
    const model=()=>{
      const ids=selected(),order=[...top.filter(id=>ids.includes(id)),...ids.filter(id=>!top.includes(id))];
      const orderedFilms=order.map(id=>byID.get(id));
      let accentColor='';
      if(data.style==='poster'&&data.autoAccent){
        const srcImg=data.coverSource==='photo'&&photos[0]?photos[0].img:(orderedFilms[0]&&cache.get(orderedFilms[0].id));
        if(srcImg)accentColor=FestivalPrint.extractAccent(srcImg,data.posterTone!=='light');
      }
      if(!route){
        const recs=festivals().filter(x=>x.id!==p.id&&yearOf(x)===yearOf(p)).map(recordOf);
        route={recs};
      }
      const cur={p,here:[...here],saved:true,city:data.city&&geoOf(data.city)?data.city:''};
      return {p,qr,films:orderedFilms,allFilms:films,top:top.filter(id=>ids.includes(id)).map(id=>byID.get(id)),photos,caption:data.caption,style:data.style,
        city:data.city,holderName,holderPhoto:holderImg,posterTone:data.posterTone,coverSource:data.coverSource,coverFocus:data.coverFocus,accentColor,
        total:films.length,count:here.size,coverage:here.size+elsewhere.size,all:data.scope==='all',en:LANG==='en',cache,
        watched:typeof watched==='object'?watched:{},shows,planned:plannedIds,picks:data.picks,deckOrder:data.deckOrder,deckHidden:data.deckHidden,
        footprint:here.size?footprintData([...route.recs,cur],yearOf(p),p.id):null};
    };
    function picture(src,id){
      if(!src||cache.has(id))return;
      const img=new Image();
      cache.set(id,null);
      img.crossOrigin='anonymous';
      img.onload=()=>{if(!disposed){cache.set(id,img);preview();}};
      img.onerror=()=>{cache.set(id,false);preview();};
      img.src=src;
    }
    function preview(){
      if(disposed||busy)return;
      clearTimeout(timer);
      timer=setTimeout(()=>{
        const m=model(), pages=FestivalPrint.pages(m);
        const canvas=$('canvas');
        const hasFilms=m.films.length>0,fmt=step===2?format:'3:4';
        if(step===2)deckList(pages);
        $('[data-fs=zip]').textContent=lang('保存组图 · '+pages.length+' 张','Save set · '+pages.length);
        $('.fs-pager').hidden=fmt==='long'||!hasFilms;
        for(const name of ['single','long','zip','share-web'])$('[data-fs="'+name+'"]').disabled=!hasFilms;
        if(!hasFilms){
          canvas.width=1080;canvas.height=1440;
          FestivalPrint.paint(canvas,m,null);
          return;
        }
        if(fmt!=='long'){
          page=Math.max(0,Math.min(page,pages.length-1));
          const part=pages[page];
          if(part)for(const f of part.films||[])picture(myPoster(f.id),f.id);
          if(part?.type==='cover'&&(fmt!=='3:4'||data.coverSource==='collage'))for(const f of m.films.slice(0,6))picture(myPoster(f.id),f.id);
          const [fw,fh]=FestivalPrint.frameSize(fmt);
          canvas.width=fw;canvas.height=fh;
          FestivalPrint.paintPage(canvas,m,part,fmt,page,pages.length);
          $('.fs-counter').textContent=(page+1)+' / '+pages.length;
          $('[data-fs=prev]').disabled=!page;
          $('[data-fs=next]').disabled=page>=pages.length-1;
        }else{
          for(const f of m.films.slice(0,40))picture(myPoster(f.id),f.id);
          const rawH=FestivalPrint.longHeight(m),scale=Math.min(0.6,6000/rawH);
          canvas.width=Math.round(1080*scale);canvas.height=Math.round(rawH*scale);
          const ctx=canvas.getContext('2d');ctx.save();ctx.scale(scale,scale);
          FestivalPrint.paintLong(canvas,m);ctx.restore();
        }
      },40);
    }
    function update(){
      top=top.filter(id=>here.has(id));
      d.dataset.step=String(step);
      d.querySelectorAll('.fs-step').forEach(el=>{el.hidden=+el.dataset.step!==step;});
      d.querySelectorAll('[data-fs=step]').forEach(b=>{const i=+b.dataset.val;b.setAttribute('aria-current',i===step?'step':'false');b.classList.toggle('is-done',i<step);b.disabled=i>0&&!here.size&&!elsewhere.size;});
      $('.fs-foot-sum').innerHTML=lang('本届 <b>'+here.size+'</b> · 别处 <b>'+elsewhere.size+'</b> · 片单进度 '+(here.size+elsewhere.size)+' / '+films.length,'Here <b>'+here.size+'</b> · Elsewhere <b>'+elsewhere.size+'</b> · '+(here.size+elsewhere.size)+' / '+films.length);
      $('[data-fs=back]').hidden=!step;
      const nx=$('[data-fs=next-step]');
      nx.hidden=step===2;nx.disabled=!here.size&&!elsewhere.size;
      nx.textContent=step===0?lang('下一步：最爱与寄语','Next: favourites'):lang('下一步：版式与导出','Next: style & export');
      $('.fs-formats').hidden=$('.fs-exports').hidden=$('.fs-share').hidden=step!==2;
      $('.fs-preview-note').hidden=step!==0;
      $('.fs-poster-opts').hidden=data.style!=='poster';
      const hc=hereCounted().length;
      $('[data-fs=here]').textContent=lang('只算本届 · '+hc+' 部','Here only · '+hc);
      $('[data-fs=all]').textContent=lang('含别处看过 · '+(hc+elsewhere.size)+' 部','With elsewhere · '+(hc+elsewhere.size));
      const pressed={here:data.scope==='here',all:data.scope==='all','tone-dark':data.posterTone!=='light','tone-light':data.posterTone==='light','auto-accent':data.autoAccent,
        ['csrc-'+data.coverSource]:true,['cfoc-'+data.coverFocus]:true,[data.style]:true,['fmt-'+format]:true};
      d.querySelectorAll('.fs-step[data-step="2"] [data-fs], .fs-formats [data-fs]').forEach(b=>{
        const a=b.dataset.fs;
        if(a.startsWith('stype-'))b.setAttribute('aria-pressed',String(data.includeTypes.includes(a.slice(6))));
        else if(!a.startsWith('deck-')&&!['sync-pp','backup','restore'].includes(a))b.setAttribute('aria-pressed',String(!!pressed[a]));
      });
      $('[data-fs=single]').textContent=format==='long'?lang('存长图','Save long'):lang('存这一页','Save page');
      $('[data-fs=long]').hidden=$('[data-fs=zip]').hidden=format==='long';
      if(step===0)rows();else if(step===1)ranks();
      preview();
    }
    async function exportImages(kind){
      const m=model(),pages=FestivalPrint.pages(m);
      if(!m.films.length||busy)return;
      dirty=true;persist();
      const actualKind=kind==='single'&&format==='long'?'long':kind;
      const current=Math.min(page,Math.max(0,pages.length-1));
      const parts=actualKind==='single'?[pages[current]]:pages;
      busy=true;clearTimeout(timer);
      const content=$('.fs-content');content.inert=true;
      try{
        msg(lang('正在整理图片…','Preparing images…'));
        const filmPool=actualKind==='long'||actualKind==='zip'?m.films:parts[0]?.type==='cover'?m.films.slice(0,6):(parts[0]?.films||[]);
        const pickFilms=FestivalPrint.PICK_FIELDS.filter(([,,,t])=>t==='film').map(([k])=>byID.get(data.picks[k])).filter(Boolean);
        const wanted=new Map([...filmPool,...pickFilms].map(f=>[f.id,f]));
        for(const f of wanted.values())picture(myPoster(f.id),f.id);
        for(let i=0;i<60&&!disposed&&[...wanted.keys()].some(id=>cache.get(id)===null);i++)await new Promise(r=>setTimeout(r,100));
        if(disposed)return;
        const missing=[...wanted.keys()].filter(id=>!cache.get(id)).length;
        if(missing&&!confirm(lang(missing+' 张海报暂时打不开，用片名代替继续吗？',missing+' posters unavailable. Use title cards?')))return;
        m.cache=new Map(cache);
        const result=await FestivalPrint.output(m,parts,actualKind,format==='long'?'3:4':format,actualKind==='single'?current:0);
        if(disposed)return;
        const tag=format==='1:1'?'-square':format==='9:16'?'-story':'';
        const suffix=(actualKind==='single'?String(current+1):actualKind)+(actualKind==='long'?'':tag);
        const file=p.id+'-'+(m.all?'collection':'festival')+'-'+suffix;
        downloadBlob(result,file+(actualKind==='zip'?'.zip':'.jpg'));
        msg(lang('已保存，这份总结也放进了「我的影展档案」','Saved. This recap is in My festival archive.'));
      }catch(e){msg(lang('导出没成功，可以先存单页，或少放几张照片','Export failed. Try a single page or fewer photos.'));}
      finally{busy=false;content.inert=false;preview();}
    }
    function photoStrip(){
      const tagOpts=[['',lang('不标场景','No tag')],...FestivalPrint.PHOTO_TAGS.map(([zh,en])=>[lang(zh,en),lang(zh,en)])];
      $('.fs-photos').innerHTML=photos.map((item,i)=>
        '<div class="fs-photo-item" data-i="'+i+'"><img src="'+item.img.src+'" alt="">'+
        '<select data-photo-tag="'+i+'" aria-label="Tag">'+tagOpts.map(([v,l])=>'<option value="'+esc(v)+'"'+(item.tag===v?' selected':'')+'>'+esc(l)+'</option>').join('')+'</select>'+
        button('remove',lang('移除','Remove'))+'</div>'
      ).join('');
      preview();
    }
    search.oninput=()=>{rows();$('.fs-list').scrollTop=0;};
    if(unit)unit.onchange=search.oninput;
    city.onchange=()=>{data.city=city.value;touch();preview();};
    $('.fs-caption').oninput=e=>{data.caption=e.target.value;$('.fs-cap-count').textContent=data.caption.length+' / 48';touch();preview();};
    d.addEventListener('change',e=>{
      const pk=e.target.closest('[data-pick]');
      if(pk){data.picks[pk.dataset.pick]=pk.value.trim();touch();preview();return;}
      const pt=e.target.closest('[data-photo-tag]');
      if(pt){const idx=+pt.dataset.photoTag;if(photos[idx]){photos[idx].tag=pt.value;preview();}}
    });
    d.addEventListener('input',e=>{
      const pk=e.target.closest('input[data-pick]');
      if(pk){data.picks[pk.dataset.pick]=pk.value;touch();preview();}
    });
    $('.fs-csv').onchange=async e=>{
      const file=e.target.files[0];e.target.value='';if(!file)return;
      try{
        if(file.size>10000000)throw Error();
        const text=await file.text();
        const res=importLetterboxd(text,p,films);
        if(!res.total)return msg(lang('CSV 里没有这届片单上的片','No films from this programme in the CSV.'));
        remember();showTip=false;
        for(const id of res.here){elsewhere.delete(id);here.add(id);}
        for(const id of res.elsewhere)if(!here.has(id))elsewhere.add(id);
        touch();update();
        msg(lang('已导入 '+res.total+' 部：本届 '+res.here.length+'，别处 '+res.elsewhere.length,'Imported '+res.total+' films ('+res.here.length+' here, '+res.elsewhere.length+' elsewhere).'));
      }catch{msg(lang('读不了这个文件，请用 Letterboxd 导出的 watched.csv 或 diary.csv','Could not read it. Use Letterboxd watched.csv or diary.csv.'));}
    };
    $('.fs-json').onchange=async e=>{
      const file=e.target.files[0];e.target.value='';if(!file)return;
      try{
        if(file.size>2000000)throw Error();
        const v=JSON.parse(await file.text());
        if(v.edition!==p.id||!Array.isArray(v.here)||!Array.isArray(v.elsewhere))throw Error();
        remember();apply(clean(v,films));page=0;touch();update();msg(lang('已读取备份','Backup loaded'));
      }catch{msg(lang('请选这一届的备份文件','Choose a backup for this edition.'));}
    };
    $('input[multiple]').onchange=async e=>{
      const files=[...e.target.files];e.target.value='';
      for(const file of files){
        if(photos.length>=9||disposed)break;
        const url=URL.createObjectURL(file);
        try{
          const img=await loadImg(url);
          if(!img||!img.width)throw Error();
          const scale=Math.min(1,1440/Math.max(img.width,img.height)),cv=document.createElement('canvas');
          cv.width=Math.max(1,Math.round(img.width*scale));cv.height=Math.max(1,Math.round(img.height*scale));
          cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
          const small=await loadImg(cv.toDataURL('image/jpeg',.9));
          if(!small)throw Error();
          if(!disposed&&photos.length<9)photos.push({img:small,tag:''});
        }catch{msg(lang('有图片读不了，可以换成 JPG 或 PNG','Try JPEG or PNG.'));}
        finally{URL.revokeObjectURL(url);}
      }
      if(!disposed){page=Math.max(0,FestivalPrint.pages(model()).findIndex(x=>x.type==='photos'));photoStrip();}
    };
    d.addEventListener('click',e=>{
      const b=e.target.closest('[data-fs]');if(!b||busy)return;
      const a=b.dataset.fs,id=b.closest('[data-id]')?.dataset.id,dk=b.closest('[data-deck]')?.dataset.deck;
      msg('');
      if(['single','long','zip'].includes(a))return exportImages(a);
      if(a==='share-web'){
        if(!selected().length)return msg(lang('先选几部片','Select a film first'));
        const url=homeURL()+'#recap='+encodeRecap(p,snapshot(),holderName);
        if(navigator.clipboard&&navigator.clipboard.writeText){
          navigator.clipboard.writeText(url).then(()=>msg(lang('已复制链接，朋友打开能看到你的片单和最爱（不含照片）','Link copied. Friends see your films and favourites, not photos.'))).catch(()=>prompt(lang('复制分享链接','Copy link'),url));
        }else prompt(lang('复制分享链接','Copy link'),url);
        return;
      }
      if(a==='step'){step=+b.dataset.val;page=0;return update();}
      if(a==='next-step'){step=Math.min(2,step+1);page=0;return update();}
      if(a==='back'){step=Math.max(0,step-1);page=0;return update();}
      if(a==='flt'){flt=b.dataset.val;rows();$('.fs-list').scrollTop=0;return;}
      if(a.startsWith('stype-')){
        const k=a.slice(6),i=data.includeTypes.indexOf(k);
        if(i>=0)data.includeTypes.splice(i,1);else data.includeTypes.push(k);
        page=0;touch();update();return;
      }
      if(a==='src-lb')return $('.fs-csv').click();
      if(a==='src-passport'){
        const fresh=prior(p,films);
        if(!fresh.seen.size)return msg(lang('护照里还没有这届片单上的记录，直接在下面勾选就行','No passport stamps for this edition yet.'));
        remember();showTip=false;
        for(const fid of fresh.here){elsewhere.delete(fid);here.add(fid);}
        for(const fid of fresh.seen)if(!here.has(fid))elsewhere.add(fid);
        touch();update();msg(lang('已按护照标好 '+fresh.seen.size+' 部','Marked '+fresh.seen.size+' films from your passport.'));return;
      }
      if(a==='tip-undo'){
        remember();
        for(const fid of previous.here)here.delete(fid);
        for(const fid of previous.seen)elsewhere.delete(fid);
        showTip=false;update();return;
      }
      if(a==='sync-pp'){
        const added=syncToPassport(p,hereCounted());
        return msg(added?lang('已把 '+added+' 部记进观影护照','Added '+added+' films to your passport'):lang('这些片护照里都有记录了','Already in your passport'));
      }
      if(a==='backup')return downloadBlob(new Blob([JSON.stringify({edition:p.id,...snapshot()})],{type:'application/json'}),p.id+'-journal.json');
      if(a==='restore')return $('.fs-json').click();
      if(a==='remove'){photos.splice(+b.parentElement.dataset.i,1);return photoStrip();}
      if(a==='prev'||a==='next'){page+=a==='prev'?-1:1;return preview();}
      if(a.startsWith('fmt-')){format=a.slice(4);update();return;}
      if(a.startsWith('csrc-')){data.coverSource=a.slice(5);if(data.coverSource==='photo'&&!photos.length)msg(lang('先在第 2 步加几张现场照片','Add photos in step 2 first.'));touch();update();return;}
      if(a.startsWith('cfoc-')){data.coverFocus=a.slice(5);touch();update();return;}
      if(a==='tone-dark'||a==='tone-light'){data.posterTone=a.slice(5);touch();update();return;}
      if(a==='auto-accent'){data.autoAccent=!data.autoAccent;touch();update();return;}
      if(a==='deck-toggle'&&dk){
        const i=data.deckHidden.indexOf(dk);
        if(i>=0)data.deckHidden.splice(i,1);else data.deckHidden.push(dk);
        page=0;touch();update();return;
      }
      if((a==='deck-up'||a==='deck-down')&&dk){
        data.deckOrder=FestivalPrint.deckOrderOf(data.deckOrder);
        const i=data.deckOrder.indexOf(dk),j=i+(a==='deck-up'?-1:1);
        if(i>=0&&j>=0&&j<data.deckOrder.length)[data.deckOrder[i],data.deckOrder[j]]=[data.deckOrder[j],data.deckOrder[i]];
        page=0;touch();update();return;
      }
      if(a==='here'||a==='all'){
        data.scope=a;
        // 「含别处看过」和放映类型里的「非本届补看」是一回事，两边保持一致
        data.includeTypes=data.includeTypes.filter(k=>k!=='other');if(a==='all')data.includeTypes.push('other');
      }
      else if(STYLE_NAMES[a])data.style=a;
      else if(a==='undo'&&undo){apply(undo);undo=null;b.disabled=true;}
      else if(a==='film'||a==='else'){
        remember();showTip=false;
        const target=a==='film'?here:elsewhere;
        (target===here?elsewhere:here).delete(id);
        if(target.has(id))target.delete(id);else target.add(id);
      }else if(a==='batch'){
        // 批量只补「本届」，已经标成「别处」的片保持不变
        remember();showTip=false;for(const f of matches)if(!elsewhere.has(f.id))here.add(f.id);
        if(matches.some(f=>elsewhere.has(f.id)))msg(lang('标成「别处」的片没有改动','Elsewhere picks unchanged.'));
      }else if(a==='reset'){remember();showTip=false;here.clear();elsewhere.clear();}
      else if(a==='rank'){
        if(top.includes(id))top=top.filter(v=>v!==id);
        else if(top.length<10)top.push(id);
        else return msg(lang('最多排 10 部','Up to 10'));
      }else if(a==='up'||a==='down'){
        const i=top.indexOf(id),j=i+(a==='up'?-1:1);
        if(i>=0&&j>=0&&j<top.length)[top[i],top[j]]=[top[j],top[i]];
      }else return;
      page=0;touch();update();
    });
    d.addEventListener('close',()=>{
      disposed=true;clearTimeout(timer);
      const changed=dirty;persist();cache.clear();photos=[];
      if(changed&&typeof activeRoute==='string'&&(activeRoute==='festivals'||activeRoute.startsWith('festival-')))calendar(activeRoute);
    },{once:true});
    update();if(!matchMedia('(max-width:760px)').matches)search.focus({preventScroll:true});
  }
  // Calendar-only editions are separate from film programmes. Never imply a full catalogue.
  // 日期在 data/festival-dates.json（与小程序共用），改日期只改数据文件。读不到时日历只显示专题自己的开幕、闭幕。
  let DATES={editions:[],milestones:{},closing:{}},datesLoad=null,datesOk=false;
  const daysUntil=(iso,today)=>{
    if(!iso||!today||iso<=today)return 0;
    return Math.round((Date.parse(iso+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);
  };
  function loadDates(){
    if(!datesLoad)datesLoad=fetch('data/festival-dates.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('festival-dates.json '+r.status);return r.json();})
      .then(d=>{DATES={editions:Array.isArray(d.editions)?d.editions:[],milestones:d.milestones||{},closing:d.closing||{}};datesOk=true;}).catch(()=>{datesLoad=null;});
    return datesLoad;
  }
  function milestones(p){
    const close=DATES.closing[p.id]||['闭幕','Closing'];
    return [[p.start,'开幕','Opening'],...(DATES.milestones[p.id]||[]),[p.end,close[0],close[1]]]
      .filter(x=>x[0]).sort((a,b)=>a[0].localeCompare(b[0]));
  }
  function calendarFile(p,only){
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Sparrow Cinema//Festival dates//ZH'];
    const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z/,'Z');
    for(const [i,[day,zh,en]] of milestones(p).entries()){
      if(only!=null&&i!==only)continue;
      const label=(p.name+' · '+lang(zh,en)).replace(/[\\;,]/g,'\\$&').replace(/[\n\r]/g,' ');
      lines.push('BEGIN:VEVENT','UID:'+p.id+'-'+day+'-'+i+'@sparrowcinema.org','DTSTAMP:'+stamp,
        'DTSTART;VALUE=DATE:'+day.replace(/-/g,''),'SUMMARY:'+label,
        'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Festival reminder','TRIGGER:-P1D','END:VALARM','END:VEVENT');
    }
    downloadBlob(new Blob([lines.join('\r\n')+'\r\nEND:VCALENDAR\r\n'],{type:'text/calendar;charset=utf-8'}),p.id+(only!=null?'-'+(only+1):'')+'.ics');
  }
  function awardsOf(films){
    return films.filter(f=>Array.isArray(f.honors)&&f.honors.some(h=>/^获奖｜|Won/i.test(h))).map(f=>({
      f,won:f.honors.filter(h=>/^获奖｜|Won/i.test(h))[0]
    }));
  }
  const MONTHS=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  const filmWord=n=>n+lang(' 部',' films');
  // 节点小标签：过去的划掉，最近一个高亮，开票类用强调色
  function chipsHTML(p,today){
    const list=milestones(p),next=list.findIndex(([d])=>d>=today);
    if(list.length<=2&&!(DATES.milestones[p.id]||[]).length&&p.datesOnly!==true&&list.every(([d])=>d>=today))
      return '<span class="fs-tl-chip is-muted">'+lang('开票、注册节点官方暂未公布','Ticketing dates not announced')+'</span>';
    return list.map(([d,zh,en],i)=>{
      const cls=d<today?'is-past':i===next?'is-next':/开票|票|ticket/i.test(zh+en)?'is-ticket':'';
      return '<span class="fs-tl-chip '+cls+'">'+(i===next?lang('下一个 · ','Next · '):'')+'<time>'+mdSlash(d)+'</time> '+esc(lang(zh,en))+'</span>';
    }).join('');
  }
  function status(p,today){
    if(p.start<=today&&p.end>=today)return ['live',lang('进行中','Now on')];
    const cd=daysUntil(p.start,today);
    if(cd)return ['soon',cd<=60?lang('还有 '+cd+' 天','In '+cd+' days'):lang('即将开始','Upcoming')];
    return ['past',lang('已闭幕','Ended')];
  }
  // 影展日历：按月排的时间线，近期 / 往届两档
  function timeline(){
    const today=todayISO(),recs=allEditions().map(p=>p.datesOnly?{p,films:[],here:[],saved:false}:recordOf(p));
    const near=recs.filter(r=>r.p.end>=today).sort((a,b)=>a.p.start.localeCompare(b.p.start));
    const past=recs.filter(r=>r.p.end<today).sort((a,b)=>b.p.start.localeCompare(a.p.start));
    let tab='near';
    const strip=upcomingDates(30,8);
    main.innerHTML=`<section class="view gut fs-index fs-cal">
      <a class="fs-back" href="#programmes">‹ ${lang('专题','Programmes')}</a>
      <header class="fs-cal-head"><span class="fs-kicker">FESTIVAL CALENDAR</span><h1 class="sec">${lang('影展日历','Festival calendar')}</h1>
        <p>${lang('按举办地当地日期排列 · 只收官方已公布的节点','Local dates · confirmed milestones only')}</p></header>
      <div class="fs-cal-bar"><div class="fs-seg">${button('cal-tab',lang('近期 ','Upcoming ')+near.length,'data-val="near"')}${button('cal-tab',lang('往届 ','Past ')+past.length,'data-val="past"')}</div>
        <input type="search" aria-label="${lang('搜索影展','Search festivals')}" placeholder="${lang('影展、城市、年份','Festival, city or year')}"></div>
      ${strip.length?'<div class="fs-strip"><p>'+lang('接下来要记住的日子 · 30 天内 · 点 ＋ 加进手机日历','Coming up in 30 days · tap ＋ to add to your calendar')+'</p><div>'+
        strip.map(x=>'<span class="fs-strip-item"><time>'+mdSlash(x.d)+'</time><span><b>'+esc(compactName(x.p))+'</b>'+esc(lang(x.zh,x.en))+'</span>'+button('ics','＋','aria-label="'+esc(lang('加进日历','Add to calendar'))+'" data-id="'+esc(x.p.id)+'" data-i="'+x.i+'"')+'</span>').join('')+'</div></div>':''}
      <div class="fs-results"></div>
      <p class="fs-note">${lang('风格万相等策展展映不算影展，仍在「专题」里，也能做总结。','Curated series stay under Programmes and can still have a recap.')}</p></section>`;
    const host=main.querySelector('.fs-cal'),input=host.querySelector('input');
    const row=r=>{
      const {p,films,here,saved}=r,[st,stLabel]=status(p,today);
      return `<article class="fs-tl-row is-${st}">
        <div class="fs-tl-date"><b>${md(p.start)} – ${md(p.end)}</b><small>${esc(stLabel)}</small></div>
        <span class="fs-tl-dot" aria-hidden="true"></span>
        <div class="fs-tl-main"><h2>${p.datesOnly?esc(shortName(p)):'<a href="#festival-'+esc(series(p))+'">'+esc(shortName(p))+'</a>'}</h2>
          <small>${esc(p.city||'')}</small><div class="fs-tl-chips">${chipsHTML(p,today)}</div></div>
        <div class="fs-tl-side">${films.length?'<a href="#prog-'+esc(p.id)+'">'+lang('片单 ','Programme · ')+filmWord(films.length)+' ›</a>':'<span class="fs-muted">'+lang('片单待公布','Programme pending')+'</span>'}
          ${saved?'<span class="fs-tag">✓ '+lang('已存总结 · 实看 ','Recap saved · ')+here.length+'</span>':here.length?'<span class="fs-tag fs-tag-soft">'+lang('实看 ','Seen ')+here.length+'</span>':''}</div></article>`;
    };
    function render(){
      host.querySelectorAll('[data-fs=cal-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.val===tab)));
      const q=input.value.trim().toLowerCase();
      const rows=(tab==='near'?near:past).filter(({p})=>!q||[p.name,p.en,p.city,p.start].join(' ').toLowerCase().includes(q));
      let out='',last='';
      for(const r of rows){
        const ym=r.p.start.slice(0,7);
        if(ym!==last){last=ym;out+='<h3 class="fs-tl-month">'+Number(ym.slice(5))+lang(' 月',' ')+'<span>'+MONTHS[Number(ym.slice(5))-1]+' '+ym.slice(0,4)+'</span></h3>';}
        out+=row(r);
      }
      host.querySelector('.fs-results').innerHTML=out||'<div class="fs-empty"><b>'+lang('没有匹配的影展','No matching festivals')+'</b><span>'+lang('换个关键词，或切到另一档看看。','Try another word or tab.')+'</span></div>';
    }
    input.oninput=render;
    host.onclick=e=>{
      const b=e.target.closest('[data-fs]');if(!b)return;
      if(b.dataset.fs==='cal-tab'){tab=b.dataset.val;render();}
      if(b.dataset.fs==='ics'){const p=allEditions().find(x=>x.id===b.dataset.id);if(p)calendarFile(p,b.dataset.i==null?null:+b.dataset.i);}
    };
    render();
  }
  // 一个影展的主页：当届节点、我的总结、历届
  function seriesPage(family,pick){
    const today=todayISO();
    const recs=allEditions().filter(p=>series(p)===family).sort((a,b)=>b.start.localeCompare(a.start)).map(p=>p.datesOnly?{p,films:[],here:[],saved:false,top:[]}:recordOf(p));
    if(!recs.length){
      main.innerHTML='<section class="view gut fs-index"><a class="fs-back" href="#festivals">‹ '+lang('影展日历','Festival calendar')+'</a><div class="fs-empty"><b>'+lang('没有找到这个影展','Festival not found')+'</b></div></section>';
      return;
    }
    const cur=recs.find(r=>r.p.id===pick)||recs.find(r=>r.p.start<=today&&r.p.end>=today)||[...recs].reverse().find(r=>r.p.start>today)||recs[0];
    const {p}=cur,list=milestones(p);
    const cities=[...new Set(recs.flatMap(r=>String(r.p.city||'').split(/\s*·\s*/)).filter(Boolean))];
    const month=Number(String(p.start).slice(5,7));
    const went=recs.filter(r=>r.saved||r.here.length),seen=recs.reduce((n,r)=>n+r.here.length,0);
    const awards=awardsOf(cur.films);
    const byID=new Map(cur.films.map(f=>[f.id,f]));
    const favs=(cur.top||[]).slice(0,3).map(id=>byID.get(id)).filter(Boolean).map(f=>p.filmTitles?.[f.id]||f.cn);
    const recap=cur.films.length?`<div class="fs-card fs-recap-card-mine"><span class="fs-kicker">MY RECAP</span>
      ${cur.saved||cur.here.length?`<b>${lang('本届实看 ','Seen here: ')}${filmWord(cur.here.length)}</b>
        ${favs.length?'<p>'+lang('最爱：','Favourites: ')+esc(favs.join('、'))+'</p>':''}
        <small>${cur.saved?esc([styleName(cur.style),cur.savedAt?lang('保存于 ','Saved ')+md(cur.savedAt):''].filter(Boolean).join(' · ')):lang('还没做总结，护照里有本届的观影记录','From your passport stamps')}</small>`:
        `<b>${lang('还没有这一届的记录','No record for this edition yet')}</b><small>${lang('勾选看过的片，存成小红书组图','Pick the films you saw and save a photo set')}</small>`}
      <div class="fs-entry">${button('open',cur.saved?lang('继续编辑总结','Keep editing'):lang('做一份总结','Make a recap'),'class="fs-primary" data-id="'+esc(p.id)+'"')}</div></div>`:'';
    main.innerHTML=`<section class="view gut fs-index fs-series">
      <a class="fs-back" href="#festivals">‹ ${lang('影展日历','Festival calendar')}</a>
      <header class="fs-cal-head">${p.en?'<span class="fs-kicker">'+esc(String(p.en).replace(/^20\d\d\s*/,'').toUpperCase())+'</span>':''}
        <h1 class="sec">${esc(shortName(p))}</h1>
        <p>${esc(cities.join(' · '))}${month?' · '+lang('每年 '+month+' 月','Every '+MONTHS[month-1]):''} · ${lang('已收录 '+recs.length+' 届',recs.length+' editions')}</p></header>
      <div class="fs-kpis"><div><b>${went.length}</b><small>${lang('你去过的届数','Editions attended')}</small></div><div><b>${seen}</b><small>${lang('在这里实看','Films seen here')}</small></div></div>
      <div class="fs-series-grid">
        <div class="fs-card"><div class="fs-card-head"><b>${esc(label(p))}</b><small>${md(p.start)} – ${md(p.end)} · ${esc(p.city||'')} · ${esc(status(p,today)[1])}</small></div>
          <ol class="fs-ms">${list.map(([d,zh,en],i)=>'<li class="'+(d<today?'is-past':'')+'"><time>'+mdSlash(d)+'</time><span>'+esc(lang(zh,en))+'</span>'+
            (d<today?'<small>'+lang('已过','Passed')+'</small>':button('ics','＋ '+lang('提醒','Remind'),'class="fs-link" data-id="'+esc(p.id)+'" data-i="'+i+'"'))+'</li>').join('')}</ol>
          ${list.length<=2?'<p class="fs-muted">'+lang('开票、注册节点官方暂未公布','Ticketing dates not announced')+'</p>':''}
          <div class="fs-card-foot">${cur.films.length?'<a href="#prog-'+esc(p.id)+'">'+lang('片单 ','Programme · ')+filmWord(cur.films.length)+' ›</a>':'<span class="fs-muted">'+lang('片单待公布','Programme pending')+'</span>'}
            ${list.some(([d])=>d>=today)?button('ics',lang('全部节点导出到日历','Export all dates'),'class="fs-link" data-id="'+esc(p.id)+'"'):''}</div></div>
        ${recap}
      </div>
      ${awards.length?'<details class="fs-card fs-awards"><summary>'+lang('获奖影片','Award winners')+' · '+awards.length+'</summary>'+
        awards.slice(0,12).map(({f,won})=>'<p><a href="#film-'+esc(f.id)+'">'+esc(p.filmTitles?.[f.id]||f.cn)+'</a><small>'+esc(won.replace(/^获奖｜/,''))+'</small></p>').join('')+'</details>':''}
      <h2 class="fs-h2">${lang('历届','Editions')}</h2>
      <div class="fs-eds">${recs.map(r=>button('cal-ed','<b>'+esc(yearOf(r.p))+'</b><span>'+md(r.p.start)+' – '+md(r.p.end)+' · '+esc(r.p.city||'')+'</span><small>'+
        (r.saved?'✓ '+lang('已存总结 · 实看 ','Saved · ')+r.here.length:r.here.length?lang('实看 ','Seen ')+r.here.length:r.films.length?filmWord(r.films.length):lang('片单待公布','Pending'))+'</small>',
        'data-id="'+esc(r.p.id)+'" aria-current="'+(r===cur)+'"')).join('')}</div>
      <p class="fs-note">${lang('更早的届次还没有收录。收录后，你在护照里的记录会自动对上。','Earlier editions are not listed yet. Your passport records will match once they are.')}</p></section>`;
    const host=main.querySelector('.fs-series');
    host.onclick=e=>{
      const b=e.target.closest('[data-fs]');if(!b)return;
      if(b.dataset.fs==='cal-ed'){seriesPage(family,b.dataset.id);window.scrollTo({top:0});}
      if(b.dataset.fs==='ics'){const ed=allEditions().find(x=>x.id===b.dataset.id);if(ed)calendarFile(ed,b.dataset.i==null?null:+b.dataset.i);}
    };
  }
  // 我的影展档案：足迹、已存的总结、去过但还没做总结
  // 这里只使用公开 Web Key 和 HTTPS 代理地址，签名密钥保留在代理服务器。
  let mapReady;
  function loadRouteMap(cfg){
    if(window.AMap&&window.AMap.Map)return Promise.resolve(window.AMap);
    if(mapReady)return mapReady;
    window._AMapSecurityConfig={serviceHost:cfg.serviceHost};
    mapReady=new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      const deadline=setTimeout(fail,9000);
      function fail(){clearTimeout(deadline);s.remove();mapReady=null;reject(new Error('AMap unavailable'));}
      s.onerror=fail;
      s.onload=()=>{clearTimeout(deadline);if(window.AMap&&window.AMap.Map)resolve(window.AMap);else fail();};
      s.src='https://webapi.amap.com/maps?v=2.0&key='+encodeURIComponent(cfg.key);
      document.head.appendChild(s);
    });
    return mapReady;
  }
  function mapLinks(points){
    const links=[];
    for(let i=0;i<points.length;i+=10){
      const chunk=points.slice(i,i+10);
      const marks=chunk.map(p=>[p.lon,p.lat,encodeURIComponent(p.city.replace(/[,|]/g,' '))].join(',')).join('|');
      const range=points.length>10?' '+(i+1)+'–'+(i+chunk.length):'';
      links.push('<a rel="noreferrer noopener" target="_blank" href="https://uri.amap.com/marker?markers='+esc(marks)+'&amp;src=sparrowcinema&amp;callnative=0">'+lang('高德地图','AMap')+range+' ↗</a>');
    }
    return links.join(' ');
  }
  // 足迹印页用页面自己的配色（纸色底、深红点缀），深色模式下也跟着变
  function routePal(el){
    const cs=getComputedStyle(el),v=k=>cs.getPropertyValue(k).trim();
    const pal={bg:v('--bg'),fg:v('--fg'),muted:v('--muted'),line:v('--line'),accent:v('--accent'),onAccent:v('--on-accent')};
    Object.keys(pal).forEach(k=>{if(!pal[k])delete pal[k];});
    return pal;
  }
  function mountRoute(box,fp,records){
    const pts=fp.points,cfg=window.SPARROW_ROUTE_MAP||{
      key:'2bc692d281feb2665eb4318ccbc61e24',
      serviceHost:'https://sparrowcinema.org/_AMapService',probe:true
    };
    const enabled=!!(cfg.key&&/^https:\/\//.test(cfg.serviceHost||''));
    let active=0,map=null,timer,dead=false,serial=0;
    // 网页版：16:10 的图放左边，右边是按站排的列表和这一站的影展；窄屏上下排
    const stopDate=p=>String(p.date||'').slice(fp.year?5:0).replace(/-/g,'.');
    box.innerHTML='<div class="fs-route"><div class="fs-route-main"><div class="fs-chart"><canvas width="1440" height="900" role="img" aria-label="'+esc(pts.map(p=>p.city).join(' → '))+'"></canvas><div class="fs-basemap" hidden></div></div>'+
      '<div class="fs-route-tools"><span>'+lang('按影展开幕日排序 · 每城一站','By opening date · one stop per city')+'</span>'+
      (enabled?'<button type="button" class="fs-switch"></button>':'')+mapLinks(pts)+'</div></div>'+
      '<div class="fs-route-side"><div class="fs-stops">'+pts.map((p,i)=>'<button type="button" data-stop="'+i+'"><span class="fs-stop-n">'+String(i+1).padStart(2,'0')+'</span><b>'+esc(p.city)+'</b><small>'+esc(stopDate(p))+'</small></button>').join('')+'</div>'+
      '<div class="fs-stop-detail" aria-live="polite"></div></div></div>';
    const cv=box.querySelector('canvas'),el=box.querySelector('.fs-basemap'),toggle=box.querySelector('.fs-switch');
    const buttons=[...box.querySelectorAll('[data-stop]')];
    function select(i,focus){
      active=i;
      buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
      const stop=pts[i];
      if(!cv.hidden)FestivalPrint.routeCard(cv.getContext('2d'),{...fp,offset:Math.floor(i/12)*12},0,0,1440,900,routePal(box));
      if(focus&&map)map.setCenter([stop.lon,stop.lat]);
      box.querySelector('.fs-stop-detail').innerHTML=records.filter(r=>hostCity(r)===stop.city).map(r=>{
        const stamped=prior(r.p,r.films).here,n=r.here.filter(id=>stamped.has(id)).length;
        const titles=r.here.map(id=>'<a href="#film-'+esc(id)+'">'+esc(r.p.filmTitles?.[id]||F[id]?.cn||id)+'</a>');
        return '<section><div class="fs-card-head"><b>'+esc(label(r.p))+'</b>'+
          button('open',lang('看总结','Recap'),'data-id="'+esc(r.p.id)+'"')+'</div><small>'+
          lang(r.here.length+' 部实看 · '+n+' 部有本届盖章',r.here.length+' films · '+n+' stamped')+
          '</small><div>'+titles.join(' · ')+'</div></section>';
      }).join('');
    }
    buttons.forEach((b,i)=>b.onclick=()=>select(i,true));
    function reset(){
      serial++;clearTimeout(timer);
      if(map){map.destroy();map=null;}
      el.replaceChildren();
    }
    function art(){
      reset();el.hidden=true;cv.hidden=false;
      if(toggle)toggle.textContent=lang('看地图','Map');
      select(active);
    }
    async function showMap(){
      if(navigator.onLine===false){art();return;}
      const token=++serial;
      toggle.textContent=lang('加载中…','Loading…');
      try{
        if(cfg.probe){
          const controller=new AbortController();
          const deadline=setTimeout(()=>controller.abort(),3500);
          try{
            const probe=await fetch(cfg.serviceHost+'/ready',{cache:'no-store',signal:controller.signal});
            if(probe.status!==204||probe.headers.get('X-Sparrow-Map')!=='ready')throw Error('offline');
          }finally{clearTimeout(deadline);}
        }
        if(token!==serial||dead)return;
        const A=await loadRouteMap(cfg);
        if(token!==serial||dead)return;
        el.hidden=false;cv.hidden=true;toggle.hidden=false;toggle.textContent=lang('看印页','Route card');
        map=new A.Map(el,{mapStyle:'amap://styles/whitesmoke',viewMode:'2D',resizeEnable:true,
          zoom:6,center:[pts[0].lon,pts[0].lat],scrollWheel:false,showIndoorMap:false});
        timer=setTimeout(()=>{if(serial===token)art();},10000);
        map.on('complete',()=>{if(serial===token)clearTimeout(timer);});
        map.on('error',()=>{if(serial===token)art();});
        const path=pts.map(p=>[p.lon,p.lat]);
        const marks=pts.map((p,i)=>{
          const m=new A.Marker({position:path[i],anchor:'center',title:p.city,
            content:'<span class="fs-route-pin">'+(i+1)+'</span>'});
          m.on('click',()=>select(i,false));return m;
        });
        map.add(marks);
        if(marks.length>1){
          map.add(new A.Polyline({path,strokeColor:'#8e2a22',strokeWeight:3,strokeStyle:'dashed',strokeOpacity:.9}));
          map.setFitView(marks,true,[42,44,52,44]);
        }
      }catch{
        if(serial===token){art();toggle.hidden=true;}
      }
    }
    art();
    if(enabled){
      toggle.hidden=true;
      toggle.onclick=()=>map?art():showMap();
      window.addEventListener('offline',art);
      window.addEventListener('online',showMap);
      showMap();
    }
    const observer=new MutationObserver(()=>{if(!box.isConnected)dispose();});
    observer.observe(main,{childList:true,subtree:true});
    function dispose(){dead=true;observer.disconnect();window.removeEventListener('offline',art);window.removeEventListener('online',showMap);reset();}
    return dispose;
  }
  function archive(){
    const recs=festivals().map(recordOf).filter(r=>r.saved||r.here.length).sort((a,b)=>b.p.start.localeCompare(a.p.start));
    const all=footprintData(recs,'');
    const years=[...new Set(recs.map(r=>yearOf(r.p)))].sort().reverse();
    let year=years[0]||'';
    const saved=recs.filter(r=>r.saved),unsaved=recs.filter(r=>!r.saved);
    const item=(r,act)=>'<div class="fs-ar-row"><span class="fs-ch-sw" style="background:'+swatch(r.p)+'"></span><span class="fs-ch-main"><b>'+esc(label(r.p))+'</b><small>'+
      esc([lang('本届 ','Here ')+filmWord(r.here.length),r.saved?styleName(r.style):'',r.savedAt?md(r.savedAt):''].filter(Boolean).join(' · '))+'</small></span>'+
      button('open',act,'data-id="'+esc(r.p.id)+'"'+(r.saved?'':' class="fs-primary"'))+'</div>';
    main.innerHTML=`<section class="view gut fs-index fs-archive">
      <a class="fs-back" href="#my">‹ ${lang('我的','Me')}</a>
      <header class="fs-cal-head"><span class="fs-kicker">FESTIVAL ARCHIVE</span><h1 class="sec">${lang('我的影展档案','My festival archive')}</h1></header>
      ${recs.length?`<div class="fs-kpis"><div><b>${all.festivals}</b><small>${lang('去过的影展','Festivals')}</small></div><div><b>${all.cities}</b><small>${lang('座城市','Cities')}</small></div><div><b>${all.films}</b><small>${lang('部在影展实看','Films seen')}</small></div></div>
      <div class="fs-card"><div class="fs-card-head"><b>${lang('影展足迹','Festival route')}</b><div class="fs-seg">${[...years.map(y=>[y,y]),['',lang('全部','All')]].map(([v,l])=>button('ar-year',l,'data-val="'+v+'"')).join('')}</div></div>
        <div class="fs-fp-box"></div><p class="fs-muted">${lang('总结第 2 步可修改到访城市，默认使用举办城市。','Choose a city in step 2 of the recap. The host city is used by default.')}</p></div>
      ${saved.length?'<h2 class="fs-h2">'+lang('已存的总结 · ','Saved recaps · ')+saved.length+'</h2><div class="fs-card fs-ar-list">'+saved.map(r=>item(r,lang('继续编辑','Edit'))).join('')+'</div>':''}
      ${unsaved.length?'<h2 class="fs-h2">'+lang('去过但还没做总结','Attended, no recap yet')+'</h2><div class="fs-card fs-ar-list">'+unsaved.map(r=>item(r,lang('做一份','Make one'))).join('')+'</div>':''}`:
      `<div class="fs-empty"><b>${lang('还没有影展记录','No festival records yet')}</b><span>${lang('在观影护照里给影展场次盖章，或者做一份影展总结，这里就会出现你的足迹。','Stamp festival screenings in your passport, or make a recap, to start your route.')}</span>${button('choose',lang('做一份影展总结','Make a recap'),'class="fs-primary"')}</div>`}
      <details class="fs-card fs-sub"><summary>${lang('备份全部总结','Back up all recaps')}</summary>
        <p class="fs-muted">${lang('总结存在这台设备上。换设备前可以下载一份，到新设备上读取。','Recaps live on this device. Download a copy before switching devices.')}</p>
        <div class="fs-actions">${button('ar-export',lang('下载备份','Download'))}${button('ar-import',lang('读取备份','Restore'))}</div>
        <input hidden class="fs-ar-json" type="file" accept=".json"><p class="fs-msg" role="status"></p></details></section>`;
    const host=main.querySelector('.fs-archive'),msg=t=>{host.querySelector('.fs-msg').textContent=t;};
    let clearRoute;
    function paint(){
      if(clearRoute)clearRoute();
      host.querySelectorAll('[data-fs=ar-year]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.val===year)));
      const box=host.querySelector('.fs-fp-box');if(!box)return;
      const fp=footprintData(recs,year);
      if(fp.points.length)clearRoute=mountRoute(box,fp,recs.filter(r=>!year||yearOf(r.p)===year));
      else box.innerHTML='<p class="fs-muted">'+lang('这一年还没有能标在图上的城市','No cities to show for this year')+'</p>';
    }
    host.querySelector('.fs-ar-json').onchange=async e=>{
      const file=e.target.files[0];e.target.value='';if(!file)return;
      try{
        if(file.size>5000000)throw Error();
        const v=JSON.parse(await file.text());
        if(!v||typeof v!=='object'||!v.journals||typeof v.journals!=='object')throw Error();
        const cur=read();let n=0;
        for(const [id,raw] of Object.entries(v.journals)){
          if(!PG[id]||!raw||typeof raw!=='object')continue;
          cur[id]={...clean(raw,filmsFor(PG[id])),savedAt:typeof raw.savedAt==='string'?raw.savedAt.slice(0,10):todayISO(),t:Date.now()};n++;
        }
        localStorage.setItem(key,JSON.stringify(cur));
        archive();main.querySelector('.fs-archive .fs-msg').textContent=lang('已读取 '+n+' 份总结','Restored '+n+' recaps');
      }catch{msg(lang('请选「下载备份」存下来的文件','Choose a file saved with Download.'));}
    };
    host.onclick=e=>{
      const b=e.target.closest('[data-fs]');if(!b)return;
      if(b.dataset.fs==='ar-year'){year=b.dataset.val;paint();}
      if(b.dataset.fs==='ar-export')downloadBlob(new Blob([JSON.stringify({kind:'sparrow-festival-journals',journals:journals()})],{type:'application/json'}),'festival-recaps.json');
      if(b.dataset.fs==='ar-import')host.querySelector('.fs-ar-json').click();
    };
    paint();
  }
  function calendar(h){
    if(!datesOk)loadDates().then(()=>{if(datesOk&&activeRoute===h)calendar(h);});
    if(h==='festival-map')return archive();
    if(h==='festivals')return timeline();
    seriesPage(h.slice(9));
  }
  // 分享链接：v2 用每部片 id 的 4 位短码代替完整 id，链接短很多；片单里短码撞了就退回 v1 的完整 id
  const shortCode=id=>{let h=2166136261;for(const ch of String(id)){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)>>>0;}return ('000'+(h%1679616).toString(36)).slice(-4);};
  const b64url={
    enc(json){const bytes=typeof TextEncoder!=='undefined'?new TextEncoder().encode(json):Buffer.from(json,'utf8');
      let bin='';for(let i=0;i<bytes.length;i++)bin+=String.fromCharCode(bytes[i]);
      const b64=typeof btoa==='function'?btoa(bin):Buffer.from(bytes).toString('base64');
      return b64.replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');},
    dec(str){const b64=String(str||'').replace(/-/g,'+').replace(/_/g,'/');
      const pad=b64+'='.repeat((4-b64.length%4)%4);
      const bin=typeof atob==='function'?atob(pad):Buffer.from(pad,'base64').toString('binary');
      const bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
      return typeof TextDecoder!=='undefined'?new TextDecoder().decode(bytes):Buffer.from(bytes).toString('utf8');}
  };
  const filmPick=k=>FestivalPrint.PICK_FIELDS.some(([key,,,t])=>key===k&&t==='film');
  function encodeRecap(p,snap,holder){
    const base={e:p.id,n:(holder||'').slice(0,20),c:(snap.city||'').slice(0,40),s:snap.style||'paper',q:(snap.caption||'').slice(0,48)};
    const h=(snap.here||[]).slice(0,200),x=(snap.elsewhere||[]).slice(0,200),t=(snap.top||[]).slice(0,10),picks=snap.picks||{};
    const codes=new Map();let clash=false;
    for(const f of filmsFor(p)){const c=shortCode(f.id);if(codes.has(c)&&codes.get(c)!==f.id)clash=true;codes.set(c,f.id);}
    const known=id=>codes.get(shortCode(id))===id;
    if(!clash&&[...h,...x,...t].every(known)){
      const pk={};
      for(const [k,v] of Object.entries(picks))pk[k]=filmPick(k)&&known(v)?shortCode(v):v;
      return b64url.enc(JSON.stringify({v:2,...base,h:h.map(shortCode).join(''),x:x.map(shortCode).join(''),t:t.map(shortCode).join(''),p:pk}));
    }
    return b64url.enc(JSON.stringify({v:1,...base,h,x,t,p:picks}));
  }
  function decodeRecap(str,prog){
    try{
      const v=JSON.parse(b64url.dec(str));
      if(!v||typeof v!=='object'||typeof v.e!=='string')return null;
      if(v.v===2){
        const p=prog||(typeof PG!=='undefined'?PG[v.e]:null);if(!p)return null;
        const codes=new Map(filmsFor(p).map(f=>[shortCode(f.id),f.id]));
        const ids=s=>(String(s||'').match(/.{4}/g)||[]).map(c=>codes.get(c)).filter(Boolean);
        const picks={};
        for(const [k,val] of Object.entries(v.p||{}))if(typeof val==='string')picks[k]=filmPick(k)?codes.get(val)||'':val;
        return {...v,h:ids(v.h),x:ids(v.x),t:ids(v.t),p:picks};
      }
      return v;
    }catch{return null;}
  }
  // 朋友打开的网页版总结：海报拼贴封面、最爱海报、影展之最、片单
  function viewRecap(encoded){
    const v=decodeRecap(encoded),p=v&&PG[v.e];
    if(!p){
      main.innerHTML='<section class="view gut fs-recap-page"><div class="fs-empty"><b>'+lang('这个分享链接打不开','This recap link does not work')+'</b><span>'+lang('可能复制时少了一段，请对方重新发一次。','It may have been cut off. Ask for the link again.')+'</span><a href="#festivals">'+lang('去影展日历','Festival calendar')+' ›</a></div></section>';
      return;
    }
    const films=filmsFor(p),byID=new Map(films.map(f=>[f.id,f]));
    const here=(v.h||[]).filter(id=>byID.has(id)),els=(v.x||[]).filter(id=>byID.has(id)&&!here.includes(id));
    const top=(v.t||[]).filter(id=>here.includes(id)).slice(0,10);
    const ordered=[...top,...here.filter(id=>!top.includes(id))].map(id=>byID.get(id));
    const st=FestivalPrint.computeStats({p,films:ordered,allFilms:films,watched:{}});
    const hrs=Math.round(st.mins/60);
    const mySeen=id=>!!(typeof watched==='object'&&watched[id]&&!watched[id].del&&watched[id].d);
    const sharedCount=ordered.filter(f=>mySeen(f.id)).length;
    const title=f=>p.filmTitles?.[f.id]||f.cn;
    const poster=(f,w)=>pst(f.id)?pimg(f.id,w,'alt="" loading="lazy"'):'<span class="fs-noimg"><b>'+esc(title(f))+'</b></span>';
    const theme=FestivalPrint.THEMES[v.s]||FestivalPrint.THEMES.paper;
    const cover=ordered.slice(0,3);
    const pickCards=FestivalPrint.PICK_FIELDS.filter(([k,,,type])=>type!=='text'&&v.p&&typeof v.p[k]==='string'&&v.p[k].trim()).map(([k,zh,en,type])=>{
      const raw=v.p[k],f=type==='film'?byID.get(raw):null;
      if(type==='film'&&!f)return '';
      return '<div class="fs-recap-card">'+(f?'<a class="fs-recap-thumb" href="#film-'+esc(f.id)+'">'+poster(f,180)+'</a>':'')+'<div><small>'+esc(lang(zh,en))+'</small><b>'+(f?'<a href="#film-'+esc(f.id)+'">'+esc(title(f))+'</a>':esc(raw))+'</b>'+(f?'<span>'+esc([f.dir,f.year].filter(Boolean).join(' · '))+'</span>':'')+'</div></div>';
    }).join('');
    const moment=v.p&&typeof v.p.moment==='string'&&v.p.moment.trim();
    main.innerHTML=`<section class="view gut fs-recap-page" style="--rc-paper:${theme.paper};--rc-ink:${theme.ink};--rc-muted:${theme.muted};--rc-accent:${theme.accent}">
      <header class="fs-recap-hero">
        <div class="fs-recap-copy">
          <small>${esc(v.n?v.n+lang(' 的影展总结',' · festival recap'):lang('一位影迷的影展总结','A festival recap'))}</small>
          <h1>${esc(label(p))}</h1>
          <p>${esc([v.c||p.city,md(p.start)+' – '+md(p.end)].filter(Boolean).join(' · '))}</p>
          ${v.q?'<blockquote>'+esc(v.q)+'</blockquote>':''}
          <div class="fs-recap-kpis">
            <div><b>${ordered.length}</b><small>${lang('部本届实看','seen here')}</small></div>
            <div><b>${hrs}</b><small>${lang('小时','hours')}</small></div>
            <div><b>${st.countryCount||1}</b><small>${lang('个国家/地区','countries')}</small></div>
          </div>
        </div>
        ${cover.length?'<div class="fs-recap-cover n'+cover.length+'">'+cover.map(f=>'<a href="#film-'+esc(f.id)+'">'+poster(f,480)+'</a>').join('')+'</div>':''}
      </header>
      ${sharedCount?'<p class="fs-resonance">'+lang('这里面有 '+sharedCount+' 部你也看过','You have seen '+sharedCount+' of these too')+'</p>':''}
      ${top.length?'<h2 class="fs-h2">'+lang('最爱 TOP '+top.length,'Top '+top.length)+'</h2><ol class="fs-recap-top">'+top.map((id,i)=>{const f=byID.get(id);
        return '<li><a href="#film-'+esc(f.id)+'"><span class="fs-recap-rank">'+String(i+1).padStart(2,'0')+'</span>'+poster(f,360)+'<b>'+esc(title(f))+'</b><small>'+esc([f.dir,f.year].filter(Boolean).join(' · '))+'</small>'+(mySeen(f.id)?'<em>'+lang('我也看过','Seen it')+'</em>':'')+'</a></li>';}).join('')+'</ol>':''}
      ${pickCards||moment?'<h2 class="fs-h2">'+lang('影展之最','Highlights')+'</h2><div class="fs-recap-grid">'+pickCards+(moment?'<div class="fs-recap-card is-wide"><div><small>'+lang('最难忘的瞬间','Unforgettable moment')+'</small><b>'+esc(moment)+'</b></div></div>':'')+'</div>':''}
      <h2 class="fs-h2">${lang('本届看过的片','Films seen here')} · ${ordered.length}</h2>
      <div class="pg-grid">${ordered.map(f=>`<button class="pg-film" data-film="${esc(f.id)}">${pst(f.id)?pimg(f.id,360,'alt="" loading="lazy"'):''}<span class="pg-caption"><b class="pg-name">${esc(title(f))}</b>${mySeen(f.id)?'<span class="pg-sub1"><span>'+lang('我也看过','Seen')+'</span></span>':''}</span></button>`).join('')}</div>
      ${els.length?'<p class="src">'+lang('另有 '+els.length+' 部片单上的片是在别处看的','Plus '+els.length+' programme films seen elsewhere')+'</p>':''}
      <div class="fs-recap-cta"><b>${lang('也去过这一届？','Were you there too?')}</b><span>${lang('勾选你看过的片，存成一组自己的影展总结。','Pick the films you saw and make your own recap.')}</span>
        <div class="fs-entry">${button('open',lang('做我的影展总结','Make my recap'),'class="fs-primary" data-id="'+esc(p.id)+'"')}<a href="#prog-${esc(p.id)}">${lang('看完整片单','Full programme')} ›</a></div></div>
    </section>`;
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-fs]');if(!b)return;
    if(b.dataset.fs==='choose')choose();
    if(b.dataset.fs==='open'&&PG[b.dataset.id]){b.closest('dialog')?.close();open(PG[b.dataset.id]);}
  });
  return {entry,stickyBar,nav,calendar,viewRecap,choose,filmsFor,clean,prior,milestones,loadDates,syncToPassport,importLetterboxd,classifyScreening,encodeRecap,decodeRecap,SCREENING_TYPES};
})();
