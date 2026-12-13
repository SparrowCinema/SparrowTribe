
// Festival studio: the selection is independent of dated passport stamps.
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
  function clean(raw,films){
    const valid=new Set(films.map(f=>f.id));
    const ids=a=>[...new Set(Array.isArray(a)?a:[])].filter(id=>valid.has(id));
    const here=ids(raw.here), elsewhere=ids(raw.elsewhere).filter(id=>!here.includes(id));
    return {here,elsewhere,city:typeof raw.city==='string'?raw.city.slice(0,80):'',top:ids(raw.top).filter(id=>here.includes(id)).slice(0,10),
      caption:typeof raw.caption==='string'?raw.caption.slice(0,48):'',
      style:['paper','poster','ticket'].includes(raw.style)?raw.style:'paper',
      scope:raw.scope==='all'?'all':'here'};
  }
  const button=(act,label,attr='')=>'<button type="button" data-fs="'+act+'" '+attr+'>'+label+'</button>';
  function entry(p){
    if(!festivals().includes(p))return '';
    return '<div class="fs-entry">'+button('open',lang('生成影展总结','Make a recap'),'data-id="'+esc(p.id)+'" class="fs-primary"')+
      '<a href="#festival-'+series(p)+'">'+lang('历届与重要日期','Editions & dates')+' ↗</a></div>';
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
  function open(p){
    const films=filmsFor(p);
    if(!films.length)return toast(lang('片单待公布','Programme pending'));
    const byID=new Map(films.map(f=>[f.id,f])), previous=prior(p,films);
    const saved=journals()[p.id];
    const data=clean(saved||{here:[...previous.here],elsewhere:[...previous.seen]},films);
    const here=new Set(data.here), elsewhere=new Set(data.elsewhere);
    let top=data.top, photos=[], page=0, timer, edit=false, disposed=false, busy=false;
    const cache=new Map(),qr=qrMatrix(homeURL()+'#prog-'+p.id);
    if(!here.size&&elsewhere.size)data.scope='all';
    const d=modal(p.name), $=s=>d.querySelector(s);
    d.classList.add('fs-studio');
    const select=(k,options)=>'<select aria-label="'+esc(k)+'">'+options.map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join('')+'</select>';
    const cities=[...new Set([...progShows(p.id).map(s=>VN[s.v]?.city),...(p.city||'').split(' · ')].filter(v=>v&&cityCenter(v)))];
    const units=[...new Set(Object.values(p.sections||{}).flat().filter(v=>typeof v==='string'))];
    $('.fs-content').innerHTML=`
      <section class="fs-left">
        <div class="fs-summary"></div>
        <div class="fs-pick">
          <p>${lang('点片名记为本届观看。仅补片单进度，请选「别处看过」。','Tap a title for this festival or mark it seen elsewhere.')}</p>
          <input type="search" placeholder="${lang('搜片名、导演','Search title or director')}" aria-label="${lang('搜索片单','Search films')}">
          <div class="fs-filters">${select('Filter',[['',lang('全部影片','All films')],['here',lang('本届观看','At festival')],['else',lang('别处看过','Elsewhere')],['none',lang('未选','Unselected')]])}
          ${select('Section',[['',lang('全部单元','All sections')],...units.map(x=>[x,x])])}</div>
          <div class="fs-actions">${button('batch',lang('勾选筛选结果','Select results'))}${button('undo',lang('撤销','Undo'),'disabled')}${button('reset',lang('清空选择','Clear'))}</div>
          <div class="fs-list"></div>
        </div>
        <div class="fs-edit" hidden>
          <p>${lang('封面风格','Cover')}</p>
          <div class="fs-actions">${[['paper',lang('电影杂志','Magazine')],['poster',lang('电影海报','Poster')],['ticket',lang('复古票根','Ticket')]].map(([id,v])=>button(id,v)).join('')}</div>
          <input class="fs-caption" maxlength="48" placeholder="${lang('写一句影展记忆（可选）','Caption (optional)')}" value="${esc(data.caption)}">
          <p>${lang('我的最爱 · 点选排序，最多 10 部，首位做封面','Rank up to 10 favourites. First is the cover.')}</p>
          <div class="fs-top"></div>
          <details><summary>${lang('摄影手册 · 最多 9 张','Photo journal · up to 9')}</summary>
          <p>${lang('仅在本机处理，照片不随记录保存。','Photos are local and excluded from saved entries.')}</p>
          <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple><div class="fs-photos"></div></details>
          <label>${lang('标记亲自到访的城市（可选）','City visited (optional)')}
            ${select('Visited',[['',lang('不标记','No pin')],...cities.map(x=>[x,x])])}</label>
          <div class="fs-actions">${button('backup',lang('备份记录','Backup'))}${button('restore',lang('读取备份','Restore'))}</div>
          <input hidden class="fs-json" type="file" accept=".json">
          <p>${lang('独立保留选片、排名和寄语，不改原有评分或日期。换设备前请备份。','Selection, ranking and caption stay on this device. Back up before switching devices.')}</p>
        </div>
        <div class="fs-next"></div>
      </section>
      <section class="fs-right">
        <div class="fs-actions">${button('here',lang('本届实看','At festival'))}${button('all',lang('片单进度','Coverage'))}</div>
        <div class="fs-preview"><canvas width="1080" height="1440"></canvas></div>
        <div class="fs-actions">${button('prev','‹','aria-label="Previous"')}<span class="fs-counter"></span>${button('next','›','aria-label="Next"')}</div>
        <div class="fs-actions">${button('single',lang('存本页','Save page'))}${button('long',lang('存长图','Long image'))}${button('zip',lang('小红书组图','All pages ZIP'),'class="fs-primary"')}</div>
      </section><div class="fs-msg" role="status"></div>`;
    const msg=text=>{$('.fs-msg').textContent=text;};
    const search=$('input[type=search]'),[filter,unit]=d.querySelectorAll('select');
    const city=$('select[aria-label=Visited]');
    city.value=data.city;
    city.onchange=()=>{data.city=city.value;};
    const selected=()=>data.scope==='all'?[...here,...elsewhere]:[...here];
    const snapshot=()=>({...data,here:[...here],elsewhere:[...elsewhere],top:[...top]});
    let undo=null, matches=[];
    function remember(){undo=snapshot();$('[data-fs=undo]').disabled=false;}
    function apply(v){
      Object.assign(data,v);top=v.top.slice();here.clear();elsewhere.clear();
      v.here.forEach(id=>here.add(id));v.elsewhere.forEach(id=>elsewhere.add(id));
      $('.fs-caption').value=v.caption;city.value=v.city;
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
    const model=()=>{
      const ids=selected(),order=[...top,...ids.filter(id=>!top.includes(id))];
      return {p,qr,films:order.map(id=>byID.get(id)),top:top.map(id=>byID.get(id)),photos,caption:data.caption,style:data.style,
        total:films.length,count:here.size,coverage:here.size+elsewhere.size,all:data.scope==='all',en:LANG==='en',cache};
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
        page=Math.max(0,Math.min(page,pages.length-1));
        const part=pages[page];
        if(part)for(const f of part.films||[])picture(myPoster(f.id),f.id);
        const canvas=$('canvas');
        FestivalPrint.paint(canvas,m,part);
        $('.fs-counter').textContent=(pages.length?page+1:0)+' / '+pages.length;
        $('[data-fs=prev]').disabled=!page;
        $('[data-fs=next]').disabled=page>=pages.length-1;
        for(const name of ['single','long','zip'])$('[data-fs='+name+']').disabled=!pages.length;
      },40);
    }
    function update(){
      top=top.filter(id=>here.has(id));
      $('.fs-summary').textContent=lang('本届实看 ','At festival ')+here.size+lang(' 部　·　片单进度 ','  ·  Coverage ')+(here.size+elsewhere.size)+' / '+films.length;
      $('.fs-pick').hidden=edit;$('.fs-edit').hidden=!edit;
      d.classList.toggle('fs-editing',edit);
      $('.fs-next').innerHTML=edit?button('back',lang('← 调整片单','← Edit films'))+button('save',lang('保存影展档案','Save journal'),'class="fs-primary"'):
        button('edit',lang('预览与编辑','Preview & edit')+' →','class="fs-primary" '+(here.size+elsewhere.size?'':'disabled'));
      for(const name of ['paper','ticket','poster','here','all'])$('[data-fs='+name+']').setAttribute('aria-pressed',String(name===data.style||name===data.scope));
      if(edit)ranks();else rows();
      if(!edit&&!here.size&&elsewhere.size&&data.scope==='here'){
        data.scope='all';$('[data-fs=all]').setAttribute('aria-pressed','true');$('[data-fs=here]').setAttribute('aria-pressed','false');
      }
      preview();
    }
    async function exportImages(kind){
      const m=model(),pages=FestivalPrint.pages(m);
      if(!pages.length||busy)return;
      const current=Math.min(page,pages.length-1);
      const parts=kind==='single'?[pages[current]]:pages;
      if(kind==='long'&&parts.length>9){msg(lang('超过九页，请用组图导出，避免手机截断。','Use ZIP for over nine pages.'));return;}
      busy=true;clearTimeout(timer);
      const content=$('.fs-content');content.inert=true;
      try{
        msg(lang('正在整理图片…','Preparing images…'));
        const wanted=new Map(parts.flatMap(s=>s.films||[]).map(f=>[f.id,f]));
        for(const f of wanted.values())picture(myPoster(f.id),f.id);
        for(let i=0;i<60&&!disposed&&[...wanted.keys()].some(id=>cache.get(id)===null);i++)await new Promise(r=>setTimeout(r,100));
        if(disposed)return;
        const missing=[...wanted.keys()].filter(id=>!cache.get(id)).length;
        if(missing&&!confirm(lang(missing+' 张海报暂时不可用，使用片名替代并继续？',missing+' unavailable posters. Use title cards?')))return;
        m.cache=new Map(cache);
        const result=await FestivalPrint.output(m,parts,kind);
        if(disposed)return;
        const file=p.id+'-'+(m.all?'collection':'festival')+'-'+(kind==='single'?current+1:kind);
        downloadBlob(result,file+(kind==='zip'?'.zip':'.jpg'));
        msg(lang('已生成。想下次继续编辑？可以保存到本机影展档案。','Ready. Save locally to edit later.'));
      }catch(e){msg(lang('导出失败，请换用单页或减少照片。','Export failed. Try a single page.'));}
      finally{busy=false;content.inert=false;preview();}
    }
    function photoStrip(){
      $('.fs-photos').innerHTML=photos.map((f,i)=>'<div data-i="'+i+'"><img src="'+f.src+'" alt="">'+button('remove',lang('移除','Remove'))+'</div>').join('');
      preview();
    }
    search.oninput=filter.onchange=unit.onchange=()=>{rows();$('.fs-list').scrollTop=0;};
    $('.fs-caption').oninput=e=>{data.caption=e.target.value;page=0;preview();};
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
          if(!disposed&&photos.length<9)photos.push(small);
        }catch{msg(lang('有图片读取失败，请尝试 JPG 或 PNG','Try JPEG or PNG.'));}
        finally{URL.revokeObjectURL(url);}
      }
      if(!disposed){page=FestivalPrint.pages(model()).length-1;photoStrip();}
    };
    d.addEventListener('click',e=>{
      const b=e.target.closest('[data-fs]');if(!b||busy)return;
      const a=b.dataset.fs,id=b.closest('[data-id]')?.dataset.id;
      msg('');
      if(['single','long','zip'].includes(a))return exportImages(a);
      if(a==='save'){
        if(!here.size&&!elsewhere.size)return msg(lang('请先选片','Select a film first'));
        try{const all=read();all[p.id]=snapshot();localStorage.setItem(key,JSON.stringify(all));if(activeRoute==='festival-map')calendar(activeRoute);msg(lang('已保存在本机 · 专题 → 我的影展地图可重开','Saved locally. Reopen from your map.'));}
        catch{msg(lang('本机保存失败，请下载备份','Unable to save. Download a backup.'));}
        return;
      }
      if(a==='backup')return downloadBlob(new Blob([JSON.stringify({edition:p.id,...snapshot()})],{type:'application/json'}),p.id+'-journal.json');
      if(a==='restore')return $('.fs-json').click();
      if(a==='remove'){photos.splice(+b.parentElement.dataset.i,1);return photoStrip();}
      if(a==='prev'||a==='next'){page+=a==='prev'?-1:1;return preview();}
      if(a==='edit'||a==='back'){edit=a==='edit';if(!here.size&&elsewhere.size)data.scope='all';}
      else if(a==='here'||a==='all')data.scope=a;
      else if(['paper','ticket','poster'].includes(a))data.style=a;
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
  const extra=[
    ['berlin-2026','柏林国际电影节','Berlinale','柏林','2026-02-12','2026-02-22'],
    ['berlin-2027','柏林国际电影节','Berlinale','柏林','2027-02-10','2027-02-21'],
    ['cannes-2026','戛纳电影节','Festival de Cannes','戛纳','2026-05-12','2026-05-23'],
    ['cannes-2027','戛纳电影节','Festival de Cannes','戛纳','2027-05-11','2027-05-22'],
    ['busan-2026','釜山国际电影节','Busan International Film Festival','釜山','2026-10-06','2026-10-15']
  ];
  const dates={
    'hainan-2026':[['2026-12-03','猫眼开票 12:00','Tickets 12:00'],['2026-12-12','正展闭幕','Festival closes'],['2026-12-14','延长展映开始','Extended run starts']],
    'sundance-2027':[['2026-12-09','长片与剧集公布','Features and series announced'],['2027-01-08','单场票公开发售','Single tickets']],
    'iffr-2027':[['2026-10-28','产业、媒体及学生注册开放','Accreditation opens'],['2027-01-06','常规注册费截止','Regular rate ends'],['2027-01-14','公众开票 20:00','Public sale 20:00'],['2027-01-30','产业日开始','Pro Days begin']],
    'berlin-2027':[['2027-01-14','影展证及市场证常规费截止','Badge regular rate ends']],
    'cannes-2027':[['2027-02-15','La Cinef 学生片申请截止','La Cinef deadline'],['2027-03-01','短片报名截止','Short film deadline'],['2027-03-15','长片报名截止','Feature deadline']]
  };
  function milestones(p){
    return [[p.start,'开幕','Opening'],...(dates[p.id]||[]),[p.end,p.id==='hainan-2026'?'延长展映结束':'闭幕',p.id==='hainan-2026'?'Extended run ends':'Closing']]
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
    const pins=[...places].map(([city,[lat,lon]],i)=>'<span style="left:'+vmMercX(lon,1)/512*100+'%;top:'+vmMercY(lat,1)/512*100+'%" title="'+esc(city)+'">'+(i+1)+'</span>');
    return (pins.length?'<div class="fs-map">'+[0,1,2,3].map(i=>'<img alt="" referrerpolicy="no-referrer" src="'+esc(vmTileUrl(1,i%2,Math.floor(i/2),true))+'">').join('')+pins.join('')+'</div><small>Esri World Street Map · Esri, HERE, Garmin, OpenStreetMap contributors</small><p>'+[...places.keys()].map((v,i)=>(i+1)+' · '+esc(v)).join('　')+'</p>':'')+
      '<p>'+lang('只标出你选过的到访城市和已绑定场次的影院城市。','Pins show chosen cities and linked screenings.')+'</p>';
  }
  function calendar(h){
    const map=h==='festival-map', family=h==='festivals'||map?'':h.slice(9);
    const all=festivals().concat(extra.map(([id,zh,en,city,start,end])=>({id,name:lang(zh,en),city,start,end})))
      .filter(p=>!family||series(p)===family).sort((a,b)=>a.start.localeCompare(b.start));
    const saved=journals(),today=todayISO();
    const records=all.map(p=>{
      const local=PG[p.id],films=local?filmsFor(p):[],v=saved[p.id];
      const here=v?clean(v,films).here:map?[...prior(p,films).here]:[];
      return {p,films,here,city:v&&typeof v.city==='string'&&(Object.prototype.hasOwnProperty.call(CITIES,v.city)||VENUES.some(z=>z.city===v.city))?v.city:'',saved:!!v};
    }).filter(r=>!map||r.saved||r.here.length);
    const title=map?lang('我的影展地图','My festival map'):family?(all[0]?.name||lang('历届档案','Archive')).replace(/^20\d\d年?\s*/,''):lang('全球影展日历','Festival calendar');
    const row=({p,films,here,saved})=>{
      const list=milestones(p);
      return `<article class="fs-event">
        <small>${esc(p.start)} — ${esc(p.end)}　·　${esc(p.city||'')}</small>
        <h2><a href="#festival-${series(p)}">${esc(p.name)}</a></h2>
        ${map?'<p>'+lang('本届观看 ','Watched ')+here.length+' / '+films.length+'</p>':
        '<details '+(family?'open':'')+'><summary>'+lang('重要日期','Dates')+' · '+list.length+'</summary>'+
        list.map(([date,zh,en])=>'<p><time>'+date+'</time>　'+lang(zh,en)+'</p>').join('')+
        button('ics',lang('导出全天提醒','Export day reminders'),'data-id="'+p.id+'"')+'</details>'}
        <div class="fs-entry">${films.length?'<a href="#prog-'+p.id+'">'+lang('完整片单','Programme')+' ↗</a>'+button('open',saved?lang('重开总结','Open journal'):lang('生成总结','Make recap'),'class="fs-primary" data-id="'+p.id+'"'):lang('仅收录日期','Dates only')}</div></article>`;
    };
    main.innerHTML=`<section class="view gut fs-index">
      <a href="#programmes">← ${lang('专题','Programmes')}</a>
      <h1 class="sec">${esc(title)}</h1>${nav()}
      ${map?footprint(records):'<p>'+lang('按举办地当地日期排列，提醒为全天事件。未公布的节点不推算。','Local dates, all-day reminders. Only confirmed milestones are shown.')+'</p>'}
      <input type="search" aria-label="Search festivals" placeholder="${lang('搜索电影节、城市、年份','Festival, city or year')}">
      <div class="fs-results"></div></section>`;
    const host=main.querySelector('.fs-index'),input=host.querySelector('input');
    function render(){
      const q=input.value.trim().toLowerCase(),rows=records.filter(({p})=>[p.name,p.en,p.city,p.start,p.end].join(' ').toLowerCase().includes(q));
      const upcoming=rows.filter(r=>r.p.end>=today),past=rows.filter(r=>r.p.end<today).reverse();
      host.querySelector('.fs-results').innerHTML=rows.length?(upcoming.map(row).join('')+
        (past.length?'<h2>'+lang('历届档案','Past editions')+'</h2>'+past.map(row).join(''):'')):
        '<p>'+lang('暂无记录，去专题选片并保存一份总结。','No matches. Save a journal from a programme.')+'</p>';
    }
    input.oninput=render;render();
    host.onclick=e=>{const b=e.target.closest('[data-fs=ics]');if(b)calendarFile(all.find(x=>x.id===b.dataset.id));};
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-fs]');if(!b)return;
    if(b.dataset.fs==='choose')choose();
    if(b.dataset.fs==='open'&&PG[b.dataset.id]){b.closest('dialog')?.close();open(PG[b.dataset.id]);}
  });
  return {entry,nav,calendar,choose,filmsFor,clean,prior,milestones};
})();
