
// Festival studio: the selection is independent of dated passport stamps unless user opts to sync.
const FestivalStudio = (() => {
  const lang=(zh,en)=>LANG==='en'?en:zh;
  const key='sparrow-festival-journals-v1';
  const series=p=>p.id.replace(/-20\d\d$/,'');
  const festivals=()=>PROGRAMMES.filter(p=>!p.id.startsWith('cinema-')&&!p.ongoing);
  function filmsFor(p){
    const ids=new Set([...progShows(p.id).map(s=>s.id),...(p.members||[])]);
    return catalogueFilms().filter(f=>!f.ev&&(f.prog===p.id||p.sections?.[f.id]||ids.has(f.id))).sort(filmOrder);
  }
  function read(){
    const saved=JSON.parse(localStorage.getItem(key)||'{}');
    if(!saved||typeof saved!=='object'||Array.isArray(saved))throw Error('Invalid journal');
    return saved;
  }
  function journals(){try{return read();}catch{return {};}}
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
    const deckHidden=Array.isArray(raw.deckHidden)?[...new Set(raw.deckHidden.filter(k=>deckValid.has(k)))]:[];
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
    if(!festivals().includes(p))return '';
    return '<div class="fs-entry">'+button('open',lang('生成影展总结','Make a recap'),'data-id="'+esc(p.id)+'" class="fs-primary"')+
      '<a href="#festival-'+series(p)+'">'+lang('历届与重要日期','Editions & dates')+' ↗</a></div>';
  }
  function stickyBar(p){
    if(!festivals().includes(p))return '';
    return '<div class="fs-sticky-bar" role="region" aria-label="'+esc(lang('影展快捷操作','Festival actions'))+'">'+
      button('plan',lang('我的排片','My plan'),'data-id="'+esc(p.id)+'"')+
      '<span class="fs-sticky-sep" aria-hidden="true"></span>'+
      button('open',lang('生成影展总结','Make a recap'),'data-id="'+esc(p.id)+'" class="fs-primary"')+'</div>';
  }
  function nav(){
    return '<div class="fs-entry"><a href="#festivals">'+lang('全球影展日历','Festival calendar')+' ↗</a><a href="#festival-map">'+lang('我的影展地图','My festival map')+' ↗</a>'+
      button('choose',lang('生成影展总结','Make a recap'),'class="fs-primary"')+'</div>';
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
  function choose(){
    const d=modal(lang('选择一届影展','Choose an edition'));
    d.querySelector('.fs-content').innerHTML='<div class="fs-stack">'+festivals().sort((a,b)=>b.start.localeCompare(a.start)).map(p=>
      button('open',esc(p.name)+' · '+filmsFor(p).length,'data-id="'+p.id+'"')).join('')+'</div>';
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
  function open(p){
    const films=filmsFor(p);
    if(!films.length)return toast(lang('片单待公布','Programme pending'));
    const byID=new Map(films.map(f=>[f.id,f])), previous=prior(p,films);
    const saved=journals()[p.id];
    const data=clean(saved||{here:[...previous.here],elsewhere:[...previous.seen]},films);
    const here=new Set(data.here), elsewhere=new Set(data.elsewhere);
    let top=data.top, photos=[], holderImg=null, page=0, format='3:4', timer, edit=false, disposed=false, busy=false;
    const cache=new Map(),qr=qrMatrix(homeURL()+'#prog-'+p.id);
    if(!here.size&&elsewhere.size)data.scope='all';
    let holderName='';
    try{
      holderName=localStorage.getItem('sparrow-holder')||'';
      const photoSrc=localStorage.getItem('sparrow-holder-photo')||'';
      if(photoSrc&&typeof loadImg==='function')loadImg(photoSrc).then(im=>{if(im&&!disposed){holderImg=im;preview();}}).catch(()=>{});
    }catch{}
    const d=modal(p.name), $=s=>d.querySelector(s);
    d.classList.add('fs-studio');
    const select=(k,options,extra='')=>'<select aria-label="'+esc(k)+'" '+extra+'>'+options.map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join('')+'</select>';
    const shows=progShows(p.id);
    const cities=[...new Set([...shows.map(s=>VN[s.v]?.city),...(p.city||'').split(' · ')].filter(v=>v&&cityCenter(v)))];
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
      if(type==='dir')return '<label class="fs-pick-row"><span>'+esc(lang(zh,en))+'</span><input list="fs-dirs-'+esc(p.id)+'" data-pick="'+k+'" maxlength="40" placeholder="'+esc(lang('可选，输入或选择导演','Optional director'))+'" value="'+esc(val)+'"></label>';
      return '<label class="fs-pick-row"><span>'+esc(lang(zh,en))+'</span><input data-pick="'+k+'" maxlength="60" placeholder="'+esc(lang('写下最难忘的一刻（可选）','Optional moment'))+'" value="'+esc(val)+'"></label>';
    }).join('')+'<datalist id="fs-dirs-'+esc(p.id)+'">'+allDirs.map(x=>'<option value="'+esc(x)+'">').join('')+'</datalist>';

    $('.fs-content').innerHTML=`
      <section class="fs-left">
        <div class="fs-summary"></div>
        <div class="fs-pick">
          <div class="fs-sources">
            ${button('src-passport',lang('从观影护照读取','From Passport'))}
            ${button('src-lb',lang('从 Letterboxd 导入','Import Letterboxd'))}
            <input hidden class="fs-csv" type="file" accept=".csv,text/csv">
          </div>
          <p>${lang('点片名记为本届观看。仅补片单进度，请选「别处看过」。','Tap a title for this festival or mark it seen elsewhere.')}</p>
          <input type="search" placeholder="${lang('搜片名、导演','Search title or director')}" aria-label="${lang('搜索片单','Search films')}">
          <div class="fs-filters">${select('Filter',[['',lang('全部影片','All films')],['here',lang('本届观看','At festival')],['else',lang('别处看过','Elsewhere')],['none',lang('未选','Unselected')]])}
          ${select('Section',[['',lang('全部单元','All sections')],...units.map(x=>[x,x])])}</div>
          <div class="fs-actions">${button('batch',lang('勾选筛选结果','Select results'))}${button('undo',lang('撤销','Undo'),'disabled')}${button('reset',lang('清空选择','Clear'))}</div>
          <div class="fs-list"></div>
        </div>
        <div class="fs-edit" hidden>
          <p>${lang('视觉模板','Theme')}</p>
          <div class="fs-actions">${[['passport',lang('护照典藏','Passport')],['paper',lang('电影杂志','Magazine')],['poster',lang('电影海报','Cinematic')],['ticket',lang('复古票根','Ticket')],['review',lang('影迷数据','Data review')]].map(([id,v])=>button(id,v)).join('')}</div>
          <div class="fs-poster-opts" hidden>
            <div class="fs-actions">${[['poster',lang('最爱海报','Film poster')],['photo',lang('现场照片','My photo')],['collage',lang('多图拼贴','Collage')]].map(([id,v])=>button('csrc-'+id,v)).join('')}</div>
            <div class="fs-actions">${[['top',lang('裁切偏上','Top')],['center',lang('居中','Center')],['bottom',lang('偏下','Bottom')]].map(([id,v])=>button('cfoc-'+id,v)).join('')}
            ${button('tone-dark',lang('深色','Dark'))}${button('tone-light',lang('浅色','Light'))}${button('auto-accent',lang('自动取色','Auto color'))}</div>
          </div>
          <input class="fs-caption" maxlength="48" placeholder="${lang('写一句影展记忆（可选）','Caption (optional)')}" value="${esc(data.caption)}">
          <p>${lang('我的最爱 · 点选排序，最多 10 部，首位做封面','Rank up to 10 favourites. First is the cover.')}</p>
          <div class="fs-top"></div>
          <details><summary>${lang('影展之最 · 自由填写（均可跳过）','Highlights & reflection (optional)')}</summary>
          <div class="fs-picks-box">${pickRowsHTML()}</div></details>
          <details><summary>${lang('我的影展瞬间 · 最多 9 张（可标场景）','Photo journal · up to 9 with tags')}</summary>
          <p>${lang('仅在本机处理，照片不随记录保存。','Photos are local and excluded from saved entries.')}</p>
          <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple><div class="fs-photos"></div></details>
          <details><summary>${lang('组图页面与顺序 · 可删改排序','Pages & order (toggle / reorder)')}</summary>
          <div class="fs-deck"></div></details>
          <details><summary>${lang('统计范围 · 按放映类型勾选','Screening types in stats')}</summary>
          <p>${lang('区分三类记录：个人电影档案（我看过）、本届真实观影（在本届现场看）、片单收集进度（含别处补看）。','Separates personal archive, attended screenings, and programme coverage.')}</p>
          <div class="fs-types">${SCREENING_TYPES.map(([k,zh,en])=>button('stype-'+k,lang(zh,en))).join('')}</div></details>
          <label>${lang('标记亲自到访的城市（可选）','City visited (optional)')}
            ${select('Visited',[['',lang('不标记','No pin')],...cities.map(x=>[x,x])])}</label>
          <label class="fs-check"><input type="checkbox" class="fs-sync-pp"><span>${lang('保存时同时记入「我的观影护照」（只补未盖章影片，不改已有评分和日期）','Also save to My Film Passport (adds unstamped films only)')}</span></label>
          <div class="fs-actions">${button('backup',lang('备份记录','Backup'))}${button('restore',lang('读取备份','Restore'))}</div>
          <input hidden class="fs-json" type="file" accept=".json">
          <p>${lang('默认仅用于本次生成与独立档案；勾选上方选项可同步写入观影护照。','Selection stays separate unless you opt in to sync with your passport.')}</p>
        </div>
        <div class="fs-next"></div>
      </section>
      <section class="fs-right">
        <div class="fs-actions">${button('here',lang('本届实看','At festival'))}${button('all',lang('片单进度','Coverage'))}</div>
        <div class="fs-actions fs-formats">${[['3:4',lang('3:4 组图','3:4 Deck')],['1:1',lang('1:1 方图','1:1 Square')],['9:16',lang('9:16 竖图','9:16 Story')],['long',lang('完整长图','Long poster')]].map(([id,v])=>button('fmt-'+id,v)).join('')}</div>
        <div class="fs-preview"><canvas width="1080" height="1440"></canvas></div>
        <div class="fs-actions fs-pager">${button('prev','‹','aria-label="Previous"')}<span class="fs-counter"></span>${button('next','›','aria-label="Next"')}</div>
        <div class="fs-actions">${button('single',lang('存本页','Save current'))}${button('long',lang('存完整长图','Long poster'))}${button('zip',lang('小红书组图','All pages ZIP'),'class="fs-primary"')}${button('share-web',lang('分享网页','Share link'))}</div>
      </section><div class="fs-msg" role="status"></div>`;
    const msg=text=>{$('.fs-msg').textContent=text;};
    const search=$('input[type=search]'),[filter,unit]=d.querySelectorAll('.fs-filters select');
    const city=$('select[aria-label=Visited]');
    city.value=data.city;
    city.onchange=()=>{data.city=city.value;preview();};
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
    const selected=()=>{
      const allowed=new Set(data.includeTypes);
      const out=[];
      for(const id of here){
        const ts=filmTypeOf.get(id);
        if(!ts||[...ts].some(t=>allowed.has(t)))out.push(id);
      }
      if(data.scope==='all'||allowed.has('other'))for(const id of elsewhere)out.push(id);
      return out;
    };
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
    function rows(){
      const q=search.value.trim().toLowerCase(),mode=filter.value;
      matches=films.filter(f=>(!unit.value||programmeFilmInSection(f,p.id,unit.value))&&
        (!mode||(mode==='here'?here.has(f.id):mode==='else'?elsewhere.has(f.id):!here.has(f.id)&&!elsewhere.has(f.id)))&&
        (!q||[f.cn,f.en,f.o,f.dir,f.dirO,p.filmTitles?.[f.id]].join(' ').toLowerCase().includes(q)));
      const list=$('.fs-list'),scroll=list.scrollTop;
      list.innerHTML=matches.map(f=>`<div class="fs-row" data-id="${esc(f.id)}">
        <button type="button" data-fs="film" aria-pressed="${here.has(f.id)}"><span>${here.has(f.id)?'✓':'○'}</span>
        ${pst(f.id)?pimg(f.id,360,'loading="lazy" alt=""'):''}
        <span>${esc(p.filmTitles?.[f.id]||f.cn)}<small>${esc([editionOf(f),f.dir,f.year].filter(Boolean).join(' · '))}</small></span></button>
        ${button('else',(elsewhere.has(f.id)?'✓ ':'')+lang('别处看过','Elsewhere'),'aria-pressed="'+elsewhere.has(f.id)+'"')}</div>`).join('')||'<p>'+lang('没有匹配影片','No matches')+'</p>';
      list.scrollTop=scroll;
      $('[data-fs=batch]').disabled=!matches.length;
    }
    function ranks(){
      $('.fs-top').innerHTML=[...top,...[...here].filter(id=>!top.includes(id))].map((id,i)=>{
        const ranked=i<top.length;
        return '<div class="fs-row" data-id="'+esc(id)+'">'+button('rank',(ranked?(i+1)+' · ':'＋ ')+esc(byID.get(id).cn),'aria-pressed="'+ranked+'"')+
          (ranked?button('up','↑','aria-label="Up" '+(i?'':'disabled'))+button('down','↓','aria-label="Down" '+(i+1<top.length?'':'disabled')):'')+'</div>';
      }).join('')||lang('暂无本届观看记录','No festival picks');
    }
    function deckList(){
      const labelMap=new Map(FestivalPrint.DECK_ITEMS.map(([k,zh,en])=>[k,lang(zh,en)]));
      const hid=new Set(data.deckHidden);
      $('.fs-deck').innerHTML=data.deckOrder.map((k,i)=>
        '<div class="fs-row" data-deck="'+k+'">'+
        button('deck-toggle',(hid.has(k)?'○ ':'✓ ')+esc(labelMap.get(k)||k),'aria-pressed="'+(!hid.has(k))+'"')+
        button('deck-up','↑','aria-label="Up" '+(i?'':'disabled'))+
        button('deck-down','↓','aria-label="Down" '+(i+1<data.deckOrder.length?'':'disabled'))+'</div>'
      ).join('');
    }
    const plannedIds=[...new Set(shows.filter(s=>typeof picked!=='undefined'&&picked.has(keyOf(s))).map(s=>s.id))];
    const model=()=>{
      const ids=selected(),order=[...top,...ids.filter(id=>!top.includes(id))];
      const orderedFilms=order.map(id=>byID.get(id));
      let accentColor='';
      if(data.style==='poster'&&data.autoAccent){
        const srcImg=data.coverSource==='photo'&&photos[0]?photos[0].img:(orderedFilms[0]&&cache.get(orderedFilms[0].id));
        if(srcImg)accentColor=FestivalPrint.extractAccent(srcImg,data.posterTone!=='light');
      }
      return {p,qr,films:orderedFilms,allFilms:films,top:top.map(id=>byID.get(id)),photos,caption:data.caption,style:data.style,
        city:data.city,holderName,holderPhoto:holderImg,posterTone:data.posterTone,coverSource:data.coverSource,coverFocus:data.coverFocus,accentColor,
        total:films.length,count:here.size,coverage:here.size+elsewhere.size,all:data.scope==='all',en:LANG==='en',cache,
        watched:typeof watched==='object'?watched:{},shows,planned:plannedIds,picks:data.picks,deckOrder:data.deckOrder,deckHidden:data.deckHidden};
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
        const hasFilms=m.films.length>0;
        $('.fs-pager').hidden=format!=='3:4';
        if(!hasFilms){
          canvas.width=1080;canvas.height=1440;
          FestivalPrint.paint(canvas,m,null);
          $('.fs-counter').textContent='0 / 0';
          for(const name of ['single','long','zip'])$('[data-fs='+name+']').disabled=true;
          return;
        }
        if(format==='3:4'){
          page=Math.max(0,Math.min(page,pages.length-1));
          const part=pages[page];
          if(part)for(const f of part.films||[])picture(myPoster(f.id),f.id);
          if(part?.type==='cover'&&data.coverSource==='collage')for(const f of m.films.slice(0,4))picture(myPoster(f.id),f.id);
          canvas.width=1080;canvas.height=1440;
          FestivalPrint.paint(canvas,m,part);
          $('.fs-counter').textContent=(page+1)+' / '+pages.length;
          $('[data-fs=prev]').disabled=!page;
          $('[data-fs=next]').disabled=page>=pages.length-1;
        }else if(format==='1:1'){
          for(const f of m.films.slice(0,5))picture(myPoster(f.id),f.id);
          canvas.width=1080;canvas.height=1080;
          FestivalPrint.paintSquare(canvas,m);
        }else if(format==='9:16'){
          for(const f of m.films.slice(0,6))picture(myPoster(f.id),f.id);
          canvas.width=1080;canvas.height=1920;
          FestivalPrint.paintStory(canvas,m);
        }else{
          for(const f of m.films.slice(0,40))picture(myPoster(f.id),f.id);
          const rawH=FestivalPrint.longHeight(m),scale=Math.min(0.6,6000/rawH);
          canvas.width=Math.round(1080*scale);canvas.height=Math.round(rawH*scale);
          const ctx=canvas.getContext('2d');ctx.save();ctx.scale(scale,scale);
          FestivalPrint.paintLong(canvas,m);ctx.restore();
        }
        for(const name of ['single','long','zip'])$('[data-fs='+name+']').disabled=!hasFilms;
      },40);
    }
    function update(){
      top=top.filter(id=>here.has(id));
      $('.fs-summary').textContent=lang('本届实看 ','At festival ')+here.size+lang(' 部　·　片单进度 ','  ·  Coverage ')+(here.size+elsewhere.size)+' / '+films.length;
      $('.fs-pick').hidden=edit;$('.fs-edit').hidden=!edit;
      d.classList.toggle('fs-editing',edit);
      $('.fs-poster-opts').hidden=data.style!=='poster';
      $('.fs-next').innerHTML=edit?button('back',lang('← 调整片单','← Edit films'))+button('save',lang('保存影展档案','Save journal'),'class="fs-primary"'):
        button('edit',lang('预览与编辑','Preview & edit')+' →','class="fs-primary" '+(here.size+elsewhere.size?'':'disabled'));
      for(const name of ['passport','paper','ticket','poster','review','here','all'])$('[data-fs='+name+']').setAttribute('aria-pressed',String(name===data.style||name===data.scope));
      for(const fmt of ['3:4','1:1','9:16','long'])$('[data-fs="fmt-'+fmt+'"]').setAttribute('aria-pressed',String(fmt===format));
      for(const src of ['poster','photo','collage'])$('[data-fs="csrc-'+src+'"]').setAttribute('aria-pressed',String(src===data.coverSource));
      for(const foc of ['top','center','bottom'])$('[data-fs="cfoc-'+foc+'"]').setAttribute('aria-pressed',String(foc===data.coverFocus));
      $('[data-fs=tone-dark]').setAttribute('aria-pressed',String(data.posterTone!=='light'));
      $('[data-fs=tone-light]').setAttribute('aria-pressed',String(data.posterTone==='light'));
      $('[data-fs=auto-accent]').setAttribute('aria-pressed',String(data.autoAccent));
      for(const [k] of SCREENING_TYPES)$('[data-fs="stype-'+k+'"]')?.setAttribute('aria-pressed',String(data.includeTypes.includes(k)));
      $('[data-fs=single]').textContent=format==='1:1'?lang('存 1:1 方图','Save 1:1'):format==='9:16'?lang('存 9:16 竖图','Save 9:16'):lang('存本页','Save page');
      if(edit){ranks();deckList();}else rows();
      if(!edit&&!here.size&&elsewhere.size&&data.scope==='here'){
        data.scope='all';$('[data-fs=all]').setAttribute('aria-pressed','true');$('[data-fs=here]').setAttribute('aria-pressed','false');
      }
      preview();
    }
    async function exportImages(kind){
      const m=model(),pages=FestivalPrint.pages(m);
      if(!m.films.length||busy)return;
      const actualKind=kind==='single'?(format==='1:1'?'square':format==='9:16'?'story':format==='long'?'long':'single'):kind;
      const current=Math.min(page,Math.max(0,pages.length-1));
      const parts=actualKind==='single'?[pages[current]]:pages;
      busy=true;clearTimeout(timer);
      const content=$('.fs-content');content.inert=true;
      try{
        msg(lang('正在整理图片…','Preparing images…'));
        const filmPool=actualKind==='long'||actualKind==='zip'?m.films:actualKind==='square'||actualKind==='story'?m.films.slice(0,6):(parts[0]?.films||[]);
        const pickFilms=FestivalPrint.PICK_FIELDS.filter(([,,,t])=>t==='film').map(([k])=>byID.get(data.picks[k])).filter(Boolean);
        const wanted=new Map([...filmPool,...pickFilms].map(f=>[f.id,f]));
        for(const f of wanted.values())picture(myPoster(f.id),f.id);
        for(let i=0;i<60&&!disposed&&[...wanted.keys()].some(id=>cache.get(id)===null);i++)await new Promise(r=>setTimeout(r,100));
        if(disposed)return;
        const missing=[...wanted.keys()].filter(id=>!cache.get(id)).length;
        if(missing&&!confirm(lang(missing+' 张海报暂时不可用，使用片名替代并继续？',missing+' unavailable posters. Use title cards?')))return;
        m.cache=new Map(cache);
        const result=await FestivalPrint.output(m,parts,actualKind);
        if(disposed)return;
        const suffix=actualKind==='single'?String(current+1):actualKind;
        const file=p.id+'-'+(m.all?'collection':'festival')+'-'+suffix;
        downloadBlob(result,file+(actualKind==='zip'?'.zip':'.jpg'));
        msg(lang('已生成。想留作个人档案？可点「保存影展档案」并选择同步观影护照。','Ready. Save locally or sync to your passport below.'));
      }catch(e){msg(lang('导出失败，请换用单页或减少照片。','Export failed. Try a single page.'));}
      finally{busy=false;content.inert=false;preview();}
    }
    function photoStrip(){
      const tagOpts=[['',lang('无场景标签','No tag')],...FestivalPrint.PHOTO_TAGS.map(([zh,en])=>[lang(zh,en),lang(zh,en)])];
      $('.fs-photos').innerHTML=photos.map((item,i)=>
        '<div class="fs-photo-item" data-i="'+i+'"><img src="'+item.img.src+'" alt="">'+
        '<select data-photo-tag="'+i+'" aria-label="Tag">'+tagOpts.map(([v,l])=>'<option value="'+esc(v)+'"'+(item.tag===v?' selected':'')+'>'+esc(l)+'</option>').join('')+'</select>'+
        button('remove',lang('移除','Remove'))+'</div>'
      ).join('');
      preview();
    }
    search.oninput=filter.onchange=unit.onchange=()=>{rows();$('.fs-list').scrollTop=0;};
    $('.fs-caption').oninput=e=>{data.caption=e.target.value;preview();};
    d.addEventListener('change',e=>{
      const pk=e.target.closest('[data-pick]');
      if(pk){data.picks[pk.dataset.pick]=pk.value.trim();preview();return;}
      const pt=e.target.closest('[data-photo-tag]');
      if(pt){const idx=+pt.dataset.photoTag;if(photos[idx]){photos[idx].tag=pt.value;preview();}}
    });
    d.addEventListener('input',e=>{
      const pk=e.target.closest('input[data-pick]');
      if(pk){data.picks[pk.dataset.pick]=pk.value;preview();}
    });
    $('.fs-csv').onchange=async e=>{
      const file=e.target.files[0];e.target.value='';if(!file)return;
      try{
        if(file.size>10000000)throw Error();
        const text=await file.text();
        const res=importLetterboxd(text,p,films);
        if(!res.total)return msg(lang('未在 CSV 中匹配到本届片单影片','No matching films found in CSV.'));
        remember();
        for(const id of res.here){elsewhere.delete(id);here.add(id);}
        for(const id of res.elsewhere)if(!here.has(id))elsewhere.add(id);
        update();
        msg(lang('已导入 '+res.total+' 部（本届 '+res.here.length+' · 别处 '+res.elsewhere.length+'）','Imported '+res.total+' films ('+res.here.length+' here, '+res.elsewhere.length+' elsewhere).'));
      }catch{msg(lang('CSV 解析失败，请上传 Letterboxd 导出的 watched.csv / diary.csv','Could not parse CSV. Upload Letterboxd watched.csv or diary.csv.'));}
    };
    $('.fs-json').onchange=async e=>{
      const file=e.target.files[0];e.target.value='';if(!file)return;
      try{
        if(file.size>2000000)throw Error();
        const v=JSON.parse(await file.text());
        if(v.edition!==p.id||!Array.isArray(v.here)||!Array.isArray(v.elsewhere))throw Error();
        remember();apply(clean(v,films));page=0;update();msg(lang('已读取，点保存后生效。','Loaded. Save to keep.'));
      }catch{msg(lang('请使用本届的备份文件','Choose a backup for this edition.'));}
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
        }catch{msg(lang('有图片读取失败，请尝试 JPG 或 PNG','Try JPEG or PNG.'));}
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
        if(!selected().length)return msg(lang('请先选片','Select a film first'));
        const url=homeURL()+'#recap='+encodeRecap(p,snapshot(),holderName);
        if(navigator.clipboard&&navigator.clipboard.writeText){
          navigator.clipboard.writeText(url).then(()=>msg(lang('已复制分享网页链接，发给朋友即可互动查看（不含本地照片）','Share link copied (no local photos).'))).catch(()=>prompt(lang('复制分享链接','Copy link'),url));
        }else prompt(lang('复制分享链接','Copy link'),url);
        return;
      }
      if(a.startsWith('stype-')){
        const k=a.slice(6),i=data.includeTypes.indexOf(k);
        if(i>=0)data.includeTypes.splice(i,1);else data.includeTypes.push(k);
        page=0;update();return;
      }
      if(a==='src-lb')return $('.fs-csv').click();
      if(a==='src-passport'){
        const fresh=prior(p,films);
        if(!fresh.seen.size)return msg(lang('观影护照中暂无本届片单记录，可直接勾选下方影片','No passport stamps for this edition yet. Pick films below.'));
        remember();
        for(const fid of fresh.here){elsewhere.delete(fid);here.add(fid);}
        for(const fid of fresh.seen)if(!here.has(fid))elsewhere.add(fid);
        update();msg(lang('已从观影护照同步 '+fresh.seen.size+' 部','Synced '+fresh.seen.size+' films from passport.'));return;
      }
      if(a==='save'){
        if(!here.size&&!elsewhere.size)return msg(lang('请先选片','Select a film first'));
        try{
          const all=read();all[p.id]=snapshot();localStorage.setItem(key,JSON.stringify(all));
          let ppNote='';
          if($('.fs-sync-pp')?.checked){
            const added=syncToPassport(p,selected());
            ppNote=added?lang(' · 已补记 '+added+' 部到观影护照',' · Added '+added+' to passport'):lang(' · 观影护照均已有记录',' · Already in passport');
          }
          if(activeRoute==='festival-map')calendar(activeRoute);
          msg(lang('已保存影展档案','Saved locally')+ppNote);
        }catch{msg(lang('本机保存失败，请下载备份','Unable to save. Download a backup.'));}
        return;
      }
      if(a==='backup')return downloadBlob(new Blob([JSON.stringify({edition:p.id,...snapshot()})],{type:'application/json'}),p.id+'-journal.json');
      if(a==='restore')return $('.fs-json').click();
      if(a==='remove'){photos.splice(+b.parentElement.dataset.i,1);return photoStrip();}
      if(a==='prev'||a==='next'){page+=a==='prev'?-1:1;return preview();}
      if(a.startsWith('fmt-')){format=a.slice(4);update();return;}
      if(a.startsWith('csrc-')){data.coverSource=a.slice(5);if(data.coverSource==='photo'&&!photos.length)msg(lang('请先在下方上传影展照片','Upload photos below first.'));update();return;}
      if(a.startsWith('cfoc-')){data.coverFocus=a.slice(5);update();return;}
      if(a==='tone-dark'||a==='tone-light'){data.posterTone=a.slice(5);update();return;}
      if(a==='auto-accent'){data.autoAccent=!data.autoAccent;update();return;}
      if(a==='deck-toggle'&&dk){
        const i=data.deckHidden.indexOf(dk);
        if(i>=0)data.deckHidden.splice(i,1);else data.deckHidden.push(dk);
        page=0;update();return;
      }
      if((a==='deck-up'||a==='deck-down')&&dk){
        const i=data.deckOrder.indexOf(dk),j=i+(a==='deck-up'?-1:1);
        if(i>=0&&j>=0&&j<data.deckOrder.length)[data.deckOrder[i],data.deckOrder[j]]=[data.deckOrder[j],data.deckOrder[i]];
        page=0;update();return;
      }
      if(a==='edit'||a==='back'){edit=a==='edit';if(!here.size&&elsewhere.size)data.scope='all';}
      else if(a==='here'||a==='all')data.scope=a;
      else if(['passport','paper','ticket','poster','review'].includes(a))data.style=a;
      else if(a==='undo'&&undo){apply(undo);undo=null;b.disabled=true;}
      else if(a==='film'||a==='else'){
        remember();
        const target=a==='film'?here:elsewhere;
        (target===here?elsewhere:here).delete(id);
        if(target.has(id))target.delete(id);else target.add(id);
      }else if(a==='batch'){
        remember();for(const f of matches)if(!elsewhere.has(f.id))here.add(f.id);
        if(matches.some(f=>elsewhere.has(f.id)))msg(lang('已保留「别处看过」标记','Elsewhere picks unchanged.'));
      }else if(a==='reset'){remember();here.clear();elsewhere.clear();}
      else if(a==='rank'){
        if(top.includes(id))top=top.filter(v=>v!==id);
        else if(top.length<10)top.push(id);
        else return msg(lang('最多选择 10 部','Choose up to 10'));
      }else if(a==='up'||a==='down'){
        const i=top.indexOf(id),j=i+(a==='up'?-1:1);
        if(i>=0&&j>=0&&j<top.length)[top[i],top[j]]=[top[j],top[i]];
      }else return;
      page=0;update();
    });
    d.addEventListener('close',()=>{disposed=true;clearTimeout(timer);cache.clear();photos=[];},{once:true});
    update();if(!matchMedia('(max-width:760px)').matches)search.focus({preventScroll:true});
  }
  // Calendar-only editions are separate from film programmes. Never imply a full catalogue.
  // 日期在 data/festival-dates.json（与小程序共用），改日期只改数据文件。读不到时日历只显示专题自己的开幕、闭幕。
  let DATES={editions:[],milestones:{},closing:{}},datesLoad=null,datesOk=false;
  const CITY_COUNTRY={'三亚':'中国','海口':'中国','杭州':'中国','上海':'中国','平遥':'中国','厦门':'中国','北京':'中国','宁波':'中国','嘉兴':'中国','陵水':'中国','台北':'中国台湾','香港':'中国香港','柏林':'德国','戛纳':'法国','釜山':'韩国','鹿特丹':'荷兰','博尔德':'美国','棕榈泉':'美国','威尼斯':'意大利','多伦多':'加拿大','东京':'日本','圣塞巴斯蒂安':'西班牙','洛迦诺':'瑞士'};
  const countryOf=p=>{
    for(const c of String(p.city||'').split(/[ ·、,\/]/))if(CITY_COUNTRY[c.trim()])return CITY_COUNTRY[c.trim()];
    return lang('其他地区','Other');
  };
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
  function calendarFile(p){
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Sparrow Cinema//Festival dates//ZH'];
    const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z/,'Z');
    for(const [i,[day,zh,en]] of milestones(p).entries()){
      const label=(p.name+' · '+lang(zh,en)).replace(/[\\;,]/g,'\\$&').replace(/[\n\r]/g,' ');
      lines.push('BEGIN:VEVENT','UID:'+p.id+'-'+day+'-'+i+'@sparrowcinema.org','DTSTAMP:'+stamp,
        'DTSTART;VALUE=DATE:'+day.replace(/-/g,''),'SUMMARY:'+label,
        'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Festival reminder','TRIGGER:-P1D','END:VALARM','END:VEVENT');
    }
    downloadBlob(new Blob([lines.join('\r\n')+'\r\nEND:VCALENDAR\r\n'],{type:'text/calendar;charset=utf-8'}),p.id+'.ics');
  }
  function mapHTML(places,note){
    const pins=[...places].map(([city,[lat,lon]],i)=>'<span style="left:'+vmMercX(lon,1)/512*100+'%;top:'+vmMercY(lat,1)/512*100+'%" title="'+esc(city)+'">'+(i+1)+'</span>');
    return (pins.length?'<div class="fs-map">'+[0,1,2,3].map(i=>'<img alt="" referrerpolicy="no-referrer" src="'+esc(vmTileUrl(1,i%2,Math.floor(i/2),true))+'">').join('')+pins.join('')+'</div><small>Esri World Street Map · Esri, HERE, Garmin, OpenStreetMap contributors</small><p>'+[...places.keys()].map((v,i)=>(i+1)+' · '+esc(v)).join('　')+'</p>':'')+
      '<p>'+note+'</p>';
  }
  function footprint(records){
    const places=new Map();
    for(const {p,here,city:visit} of records){
      const cities=new Set(visit&&here.length?[visit]:[]);
      for(const s of progShows(p.id)){
        if(!VN[s.v]?.city||F[s.id]?.ev)continue;
        const k=keyOf(s);
        const ids=F[s.id]?.screeningParts||[s.id];
        if(ids.some(id=>here.includes(id)&&watched[id]?.d&&!watched[id].del&&SparrowGrowth.views(watched[id]).some(v=>v.k&&resolveKey(v.k)===k&&v.d===showIso(s))))cities.add(VN[s.v].city);
      }
      for(const city of cities){
        const geo=cityCenter(city);if(geo)places.set(city,geo);
      }
    }
    return mapHTML(places,lang('只标出你选过的到访城市和已绑定场次的影院城市。','Pins show chosen cities and linked screenings.'));
  }
  function globalMap(records){
    const places=new Map();
    for(const {p} of records){
      for(const c of String(p.city||'').split(/[ ·、,\/]/)){
        const city=c.trim();if(!city||places.has(city))continue;
        const geo=typeof cityCenter==='function'?cityCenter(city):null;
        if(geo)places.set(city,geo);
      }
    }
    return mapHTML(places,lang('全球影展分布地图（按已收录影展举办城市标记）。','Global festival map by host city.'));
  }
  function awardsOf(films){
    return films.filter(f=>Array.isArray(f.honors)&&f.honors.some(h=>/^获奖｜|Won/i.test(h))).map(f=>({
      f,won:f.honors.filter(h=>/^获奖｜|Won/i.test(h))[0]
    }));
  }
  function calendar(h){
    if(!datesOk)loadDates().then(()=>{if(datesOk&&activeRoute===h)calendar(h);});
    const map=h==='festival-map', family=h==='festivals'||map?'':h.slice(9);
    const all=festivals().concat(DATES.editions.filter(a=>!PG[a[0]]).map(([id,zh,en,city,start,end])=>({id,name:lang(zh,en),city,start,end})))
      .filter(p=>!family||series(p)===family).sort((a,b)=>a.start.localeCompare(b.start));
    const saved=journals(),today=todayISO();
    const records=all.map(p=>{
      const local=PG[p.id],films=local?filmsFor(p):[],v=saved[p.id],pr=local?prior(p,films):{here:new Set(),seen:new Set()};
      const here=v?clean(v,films).here:[...pr.here];
      const seen=new Set([...(v?clean(v,films).elsewhere:[]),...here,...pr.seen]);
      return {p,films,here,seenCount:seen.size,awards:awardsOf(films),country:countryOf(p),month:(p.start||'').slice(5,7),year:(p.start||'').slice(0,4),
        city:v&&typeof v.city==='string'&&(Object.prototype.hasOwnProperty.call(CITIES,v.city)||VENUES.some(z=>z.city===v.city))?v.city:'',saved:!!v};
    }).filter(r=>!map||r.saved||r.here.length);
    const title=map?lang('我的影展地图','My festival map'):family?(all[0]?.name||lang('历届档案','Archive')).replace(/^20\d\d年?\s*/,''):lang('全球影展日历','Festival calendar');
    let tab=family?'all':'global',selCountry='',selMonth='',selYear='';
    const countries=[...new Set(records.map(r=>r.country))].sort();
    const years=[...new Set(records.map(r=>r.year).filter(Boolean))].sort().reverse();
    const familySeenTotal=family?new Set(records.flatMap(r=>r.films.filter(f=>r.here.includes(f.id)||(watched[f.id]&&!watched[f.id].del&&watched[f.id].d)).map(f=>f.id))).size:0;

    const row=({p,films,here,seenCount,awards,saved})=>{
      const list=milestones(p),cd=daysUntil(p.start,today);
      const badge=p.start<=today&&p.end>=today?'<span class="fs-badge live">'+lang('正在进行','Live')+'</span>':
        cd?'<span class="fs-badge soon">'+lang('距开幕还有 '+cd+' 天','In '+cd+' days')+'</span>':
        '<span class="fs-badge past">'+lang('已闭幕','Past')+'</span>';
      return `<article class="fs-event">
        <small>${badge} ${esc(p.start)} — ${esc(p.end)}　·　${esc(p.city||'')}</small>
        <h2><a href="#festival-${series(p)}">${esc(p.name)}</a></h2>
        ${map?'<p>'+lang('本届观看 ','Watched ')+here.length+' / '+films.length+'</p>':
        (seenCount?'<p>'+lang('个人记录：本届实看 ','Your record: ')+here.length+lang(' 部 · 累计看过 ',' here · ')+seenCount+' / '+films.length+'</p>':'')+
        '<details '+(family?'open':'')+'><summary>'+lang('重要日期','Dates')+' · '+list.length+'</summary>'+
        list.map(([date,zh,en])=>'<p><time>'+date+'</time>　'+lang(zh,en)+'</p>').join('')+
        button('ics',lang('导出全天提醒','Export day reminders'),'data-id="'+p.id+'"')+'</details>'+
        (awards.length?'<details><summary>'+lang('获奖影片归档','Awards archive')+' · '+awards.length+'</summary>'+
        awards.slice(0,12).map(({f,won})=>'<p><a href="#film-'+esc(f.id)+'">'+esc(f.cn)+'</a> · '+esc(won.replace(/^获奖｜/,''))+'</p>').join('')+'</details>':'')}
        <div class="fs-entry">${films.length?'<a href="#prog-'+p.id+'">'+lang('完整片单','Programme')+' ↗</a>'+button('open',saved?lang('重开总结','Open journal'):lang('生成总结','Make recap'),'class="fs-primary" data-id="'+p.id+'"'):lang('仅收录日期','Dates only')}</div></article>`;
    };
    const tabsHTML=!map&&!family?`<div class="fs-tabs">${[['live',lang('正在进行','Live')],['soon',lang('即将开始','Upcoming')],['global',lang('全球影展','Global')],['past',lang('历届档案','Archive')]].map(([id,l])=>button('cal-tab',l,'data-val="'+id+'"')).join('')}</div>`:'';
    const familyBar=family?`<div class="fs-family-hero"><p>${lang('永久影展主页 · 历年累计看过 ','Permanent archive · Seen across editions: ')}<b>${familySeenTotal}</b> ${lang('部入选影片','selected films')}</p><div class="fs-tabs">${[['',lang('全部届次','All editions')],...years.map(y=>[y,y+lang(' 届','')])].map(([id,l])=>button('cal-year',l,'data-val="'+id+'"')).join('')}</div></div>`:'';
    const globalFilters=!map&&!family?`<div class="fs-filters fs-global-filters">
      <select class="fs-f-country" aria-label="Country"><option value="">${lang('全部国家/地区','All countries')}</option>${countries.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')}</select>
      <select class="fs-f-month" aria-label="Month"><option value="">${lang('全年 1–12 月','All months')}</option>${Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0')).map(m=>'<option value="'+m+'">'+Number(m)+lang(' 月','')+'</option>').join('')}</select>
    </div>`:'';
    main.innerHTML=`<section class="view gut fs-index">
      <a href="#programmes">← ${lang('专题','Programmes')}</a>
      <h1 class="sec">${esc(title)}</h1>${nav()}${tabsHTML}${familyBar}
      ${map?footprint(records):'<div class="fs-global-map"></div><p>'+lang('按举办地当地日期排列，提醒为全天事件。未公布的节点不推算。','Local dates, all-day reminders. Only confirmed milestones are shown.')+'</p>'}
      <input type="search" aria-label="Search festivals" placeholder="${lang('搜索电影节、城市、年份','Festival, city or year')}">
      ${globalFilters}
      <div class="fs-results"></div></section>`;
    const host=main.querySelector('.fs-index'),input=host.querySelector('input');
    const cSel=host.querySelector('.fs-f-country'),mSel=host.querySelector('.fs-f-month');
    function render(){
      const q=input.value.trim().toLowerCase();
      host.querySelectorAll('[data-fs=cal-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.val===tab)));
      host.querySelectorAll('[data-fs=cal-year]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.val===selYear)));
      if(cSel)cSel.parentElement.hidden=tab!=='global';
      let rows=records.filter(({p,country,month,year})=>
        (!q||[p.name,p.en,p.city,p.start,p.end,country].join(' ').toLowerCase().includes(q))&&
        (!selYear||year===selYear)&&
        (tab!=='global'||(!selCountry||country===selCountry)&&(!selMonth||month===selMonth))
      );
      if(!map&&!family){
        if(tab==='live')rows=rows.filter(r=>r.p.start<=today&&r.p.end>=today);
        else if(tab==='soon')rows=rows.filter(r=>r.p.start>today);
        else if(tab==='past')rows=rows.filter(r=>r.p.end<today).reverse();
      }
      const gMap=host.querySelector('.fs-global-map');
      if(gMap)gMap.innerHTML=(!family&&tab==='global'&&rows.length)?globalMap(rows):'';
      if(tab==='global'||map||family){
        const upcoming=rows.filter(r=>r.p.end>=today),past=rows.filter(r=>r.p.end<today).reverse();
        host.querySelector('.fs-results').innerHTML=rows.length?(upcoming.map(row).join('')+
          (past.length?'<h2>'+lang('历届档案','Past editions')+'</h2>'+past.map(row).join(''):'')):
          '<p>'+lang('暂无匹配影展。','No matching festivals.')+'</p>';
      }else{
        host.querySelector('.fs-results').innerHTML=rows.length?rows.map(row).join(''):'<p>'+lang('当前分类暂无影展。','No festivals in this tab.')+'</p>';
      }
    }
    input.oninput=render;
    if(cSel)cSel.onchange=()=>{selCountry=cSel.value;render();};
    if(mSel)mSel.onchange=()=>{selMonth=mSel.value;render();};
    render();
    host.onclick=e=>{
      const b=e.target.closest('[data-fs]');if(!b)return;
      if(b.dataset.fs==='ics')calendarFile(all.find(x=>x.id===b.dataset.id));
      if(b.dataset.fs==='cal-tab'){tab=b.dataset.val;render();}
      if(b.dataset.fs==='cal-year'){selYear=b.dataset.val;render();}
    };
  }
  function encodeRecap(p,snap,holder){
    const payload={v:1,e:p.id,n:(holder||'').slice(0,20),c:(snap.city||'').slice(0,40),s:snap.style||'paper',q:(snap.caption||'').slice(0,48),
      h:(snap.here||[]).slice(0,200),x:(snap.elsewhere||[]).slice(0,200),t:(snap.top||[]).slice(0,10),p:snap.picks||{}};
    const json=JSON.stringify(payload);
    const bytes=typeof TextEncoder!=='undefined'?new TextEncoder().encode(json):Buffer.from(json,'utf8');
    let bin='';for(let i=0;i<bytes.length;i++)bin+=String.fromCharCode(bytes[i]);
    const b64=typeof btoa==='function'?btoa(bin):Buffer.from(bytes).toString('base64');
    return b64.replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  function decodeRecap(str){
    try{
      const b64=String(str||'').replace(/-/g,'+').replace(/_/g,'/');
      const pad=b64+'='.repeat((4-b64.length%4)%4);
      const bin=typeof atob==='function'?atob(pad):Buffer.from(pad,'base64').toString('binary');
      const bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
      const text=typeof TextDecoder!=='undefined'?new TextDecoder().decode(bytes):Buffer.from(bytes).toString('utf8');
      const v=JSON.parse(text);
      if(!v||typeof v!=='object'||typeof v.e!=='string')return null;
      return v;
    }catch{return null;}
  }
  function viewRecap(encoded){
    const v=decodeRecap(encoded),p=v&&PG[v.e];
    if(!p){
      main.innerHTML='<section class="view gut fs-recap-page"><h1>'+lang('分享链接无效或已过期','Invalid recap link')+'</h1><p><a href="#festivals">← '+lang('去全球影展日历','Go to festival calendar')+'</a></p></section>';
      return;
    }
    const films=filmsFor(p),byID=new Map(films.map(f=>[f.id,f]));
    const here=(v.h||[]).filter(id=>byID.has(id)),els=(v.x||[]).filter(id=>byID.has(id)&&!here.includes(id));
    const top=(v.t||[]).filter(id=>here.includes(id)).slice(0,10);
    const ordered=[...top,...here.filter(id=>!top.includes(id))].map(id=>byID.get(id));
    const st=FestivalPrint.computeStats({p,films:ordered,allFilms:films,watched:{}});
    const dur=Math.floor(st.mins/60)+'h '+String(st.mins%60).padStart(2,'0')+'m';
    const mySeen=id=>!!(typeof watched==='object'&&watched[id]&&!watched[id].del&&watched[id].d);
    const sharedCount=ordered.filter(f=>mySeen(f.id)).length;
    const pickCards=FestivalPrint.PICK_FIELDS.filter(([k])=>v.p&&typeof v.p[k]==='string'&&v.p[k].trim()).map(([k,zh,en,type])=>{
      const raw=v.p[k],f=type==='film'?byID.get(raw):null;
      return '<div class="fs-recap-card"><small>'+esc(lang(zh,en))+'</small><b>'+(f?'<a href="#film-'+esc(f.id)+'">'+esc(p.filmTitles?.[f.id]||f.cn)+'</a>':esc(raw))+'</b></div>';
    }).join('');
    main.innerHTML=`<section class="view gut fs-recap-page">
      <a href="#prog-${esc(p.id)}">← ${esc(p.name)}</a>
      <header class="fs-recap-hero">
        <small>SPARROW FILM PASSPORT · ${esc(v.n||lang('影迷分享','Festival recap'))}</small>
        <h1 class="sec">${esc(p.name)}</h1>
        <p>${esc([v.c||p.city,p.period].filter(Boolean).join(' · '))}</p>
        ${v.q?'<blockquote>“'+esc(v.q)+'”</blockquote>':''}
        <div class="fs-recap-kpis">
          <div><b>${ordered.length}</b><small>${lang('本届实看','At festival')}</small></div>
          <div><b>${dur}</b><small>${lang('累计观影','Runtime')}</small></div>
          <div><b>${st.countryCount||1}</b><small>${lang('国家/地区','Countries')}</small></div>
          <div><b>${st.directorCount||1}</b><small>${lang('涉及导演','Directors')}</small></div>
        </div>
        ${sharedCount?'<p class="fs-resonance">'+lang('你们有 '+sharedCount+' 部共同看过的本届影片','You share '+sharedCount+' films from this festival')+'</p>':''}
        <div class="fs-entry">${button('open',lang('生成我的同款影展总结','Make my own recap'),'class="fs-primary" data-id="'+esc(p.id)+'"')}<a href="#prog-${esc(p.id)}">${lang('查看完整片单','Full programme')} ↗</a></div>
      </header>
      ${pickCards?'<h2>'+lang('影展之最','Festival highlights')+'</h2><div class="fs-recap-grid">'+pickCards+'</div>':''}
      ${top.length?'<h2>'+lang('私人最爱 TOP '+top.length,'My Top '+top.length)+'</h2><ol class="fs-recap-top">'+top.map((id,i)=>{const f=byID.get(id);return '<li><a href="#film-'+esc(f.id)+'"><span>'+String(i+1).padStart(2,'0')+'</span><b>'+esc(p.filmTitles?.[f.id]||f.cn)+'</b><small>'+esc([f.dir,f.year].filter(Boolean).join(' · '))+'</small>'+(mySeen(f.id)?'<em>'+lang('我也看过','Also seen')+'</em>':'')+'</a></li>';}).join('')+'</ol>':''}
      <h2>${lang('观影片单','Films watched')} (${ordered.length})</h2>
      <div class="pg-grid">${ordered.map(f=>`<button class="pg-film" data-film="${esc(f.id)}">${pst(f.id)?pimg(f.id,360,'alt="" loading="lazy"'):''}<span class="pg-caption"><b class="pg-name">${esc(p.filmTitles?.[f.id]||f.cn)}</b>${mySeen(f.id)?'<span class="pg-sub1"><span>'+lang('我也看过','Seen')+'</span></span>':''}</span></button>`).join('')}</div>
      ${els.length?'<p class="src">'+lang('另含 '+els.length+' 部在别处看过的本届片单影片','Plus '+els.length+' programme films seen elsewhere.')+'</p>':''}
    </section>`;
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-fs]');if(!b)return;
    if(b.dataset.fs==='choose')choose();
    if(b.dataset.fs==='open'&&PG[b.dataset.id]){b.closest('dialog')?.close();open(PG[b.dataset.id]);}
    if(b.dataset.fs==='plan'&&PG[b.dataset.id]){if(typeof planFilt!=='undefined')planFilt=b.dataset.id;if(typeof go==='function')go('plan');}
  });
  return {entry,stickyBar,nav,calendar,viewRecap,choose,filmsFor,clean,prior,milestones,loadDates,syncToPassport,importLetterboxd,classifyScreening,encodeRecap,decodeRecap,SCREENING_TYPES};
})();
