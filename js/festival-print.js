// Fixed 3:4 pages, 1:1 square, 9:16 story, and bespoke continuous long poster.
const FestivalPrint=(()=>{
  const W=1080,H=1440,serif='"Noto Serif SC","Songti SC",serif',sans='"PingFang SC","Noto Sans SC",sans-serif',mono='"IBM Plex Mono",Menlo,monospace';
  const THEMES={
    passport:{paper:'#561614',card:'#6a1d1a',ink:'#fff4dc',muted:'#dfb8a0',accent:'#e2c17e',accent2:'#f7dca0',line:'#8b3930',dark:true},
    paper:{paper:'#f7f1e3',card:'#efe7d4',ink:'#173e35',muted:'#586d65',accent:'#a0392d',accent2:'#2f6f6c',line:'#d5c8ae',dark:false},
    poster:{paper:'#141918',card:'#1d2422',ink:'#fff5dd',muted:'#a9b3ac',accent:'#d1ed91',accent2:'#f2c97d',line:'#2d3735',dark:true},
    ticket:{paper:'#611826',card:'#742031',ink:'#fff4db',muted:'#e0b8b0',accent:'#f2c97d',accent2:'#ffdba0',line:'#8e3848',dark:true},
    review:{paper:'#f2f4f0',card:'#ffffff',ink:'#182220',muted:'#5c6b66',accent:'#1f6e66',accent2:'#b84a39',line:'#d6dcd5',dark:false}
  };
  const POSTER_LIGHT={paper:'#f5f2ea',card:'#ffffff',ink:'#18201e',muted:'#5d6864',accent:'#8e2a22',accent2:'#2f6f6c',line:'#d8d1c2',dark:false};
  const DECK_ITEMS=[
    ['cover','封面','Cover'],
    ['stats','本届观影数据','Festival stats'],
    ['top','我的最爱','My favourites'],
    ['list','我的片单','Film index'],
    ['ratings','个人评分榜','My ratings'],
    ['analysis','国家、导演与单元','Insights & breakdown'],
    ['photos','影展瞬间','Photo journal'],
    ['stamps','典藏印章','Passport stamps'],
    ['footprint','我的影展足迹','Festival route'],
    ['closing','影展之最与寄语','Highlights & reflection']
  ];
  const DECK_DEFAULT=DECK_ITEMS.map(x=>x[0]);
  // 评分榜和印章与海报墙列的是同一批片，默认收起，需要时在「这一组有哪些页」里打开
  const DECK_HIDDEN_DEFAULT=['ratings','stamps'];
  function deckOrderOf(o){
    if(!Array.isArray(o)||!o.length)return DECK_DEFAULT.slice();
    const out=o.filter((k,i)=>DECK_DEFAULT.includes(k)&&o.indexOf(k)===i);
    for(const k of DECK_DEFAULT){
      if(out.includes(k))continue;
      const next=DECK_DEFAULT.slice(DECK_DEFAULT.indexOf(k)+1).find(x=>out.includes(x));
      out.splice(next?out.indexOf(next):out.length,0,k);
    }
    return out;
  }
  // 旅行印页只表达时间顺序，不使用地理边界或外部图片。每页至多 12 站。
  function routeArt(c,fp,x,y,w,h){
    const pts=fp.points.slice(fp.offset||0,(fp.offset||0)+12),n=pts.length;
    if(!n)return;
    const W=960,H=h*W/w,gold='#ecc88a',ivory='#fff1d0',ink='#103e38';
    c.save();c.translate(x,y);c.scale(w/W,w/W);
    const line=(color,width=1)=>{c.strokeStyle=color;c.lineWidth=width;c.stroke();};
    const ring=(x,y,r,stroke,width,fill)=>{
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);
      if(fill){c.fillStyle=fill;c.fill();}line(stroke,width);
    };
    function label(s,x,y,size,color,font,max=700){
      c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';
      c.font='600 '+size+'px '+font;c.fillText(s,x,y,max);
    }
    const g=c.createLinearGradient(0,0,W,H);
    g.addColorStop(0,'#123d38');g.addColorStop(.5,'#195047');g.addColorStop(1,'#072e2b');
    c.fillStyle=g;c.fillRect(0,0,W,H);
    // 细线雕刻纹与罗盘
    for(let i=0;i<37;i++){
      c.beginPath();c.moveTo(0,H-155+i*4);
      c.bezierCurveTo(300,H+100-i*7,610,H-265+i*11,W,H-96+i*2);
      line('rgba(206,205,139,.13)',1);
    }
    c.strokeStyle='#bfab76';c.lineWidth=1.5;c.strokeRect(16,16,W-32,H-32);
    c.strokeStyle='#778967';c.lineWidth=1;c.strokeRect(23,23,W-46,H-46);
    label('F E S T I V A L   R O U T E',226,72,23,gold,serif);
    c.beginPath();c.moveTo(415,72);c.lineTo(689,72);line('#87946e');
    label(fp.year||'ALL',758,73,26,gold,mono,94);
    c.save();c.translate(871,87);
    ring(0,0,36,gold,1.2);
    for(let i=0;i<8;i++){
      const r=i%2?28:51;
      c.beginPath();c.moveTo(0,0);c.lineTo(-8,-9);c.lineTo(0,-r);c.lineTo(8,-9);c.closePath();line(gold,1.3);
      c.beginPath();c.moveTo(0,0);c.lineTo(-8,-9);c.lineTo(0,-r);c.fillStyle=gold;c.fill();
      c.rotate(Math.PI/4);
    }
    ring(0,0,6,gold,2,ink);c.restore();
    const cols=n<4?n:n===4?2:n<7?3:4,rows=Math.ceil(n/cols);
    const stops=pts.map((p,i)=>{
      const row=Math.floor(i/cols),len=Math.min(cols,n-row*cols),j=i%cols;
      return {x:480+((row%2?len-1-j:j)-(len-1)/2)*Math.min(330,880/cols),
        y:115+(H-161)*(row+.5)/rows-32+(j%2?-1:1)*(rows===3?6:18)};
    });
    c.save();
    if(c.setLineDash)c.setLineDash([8,10]);
    for(let i=1;i<n;i++){
      const a=stops[i-1],b=stops[i],turn=i%cols===0;
      const edge=a.x>480?911:49;
      c.beginPath();c.moveTo(a.x,a.y);
      if(turn)c.bezierCurveTo(edge,a.y,edge,b.y,b.x,b.y);
      else c.quadraticCurveTo((a.x+b.x)/2,(a.y+b.y)/2-65,b.x,b.y);
      line(gold,3);
    }
    c.restore();
    const compact=rows===3;
    stops.forEach(({x,y},i)=>{
      const p=pts[i],r=compact?23:30;
      ring(x,y,r+6,gold,1.5,ink);
      ring(x,y,r,gold,2,p.current?'#9c3729':'#692e26');
      label(String((fp.offset||0)+i+1).padStart(2,'0'),x,y+1,compact?22:27,ivory,mono);
      label(p.city,x,y+r+(compact?26:34),compact?32:42,ivory,serif,820/cols);
      if(!compact)label(String(p.date||'').slice(fp.year?5:0).replace(/-/g,'.'),x,y+r+77,24,gold,mono,820/cols);
    });
    c.restore();
  }
  // 档案页里的足迹印页：跟网页 / 小程序同一套纸色、深红点缀，不用墨绿和金色；pal 取页面配色（网页深色模式也跟着变）
  const ROUTE_PAPER={bg:'#efe6d4',fg:'#2b2117',muted:'#6b5c48',line:'#d8cbb1',accent:'#8e2a22',onAccent:'#fffaf0'};
  function routeCard(c,fp,x,y,w,h,pal){
    const pts=fp.points.slice(fp.offset||0,(fp.offset||0)+12),n=pts.length;
    if(!n)return;
    const P={...ROUTE_PAPER,...(pal||{})},W=960,H=h*W/w;
    c.save();c.translate(x,y);c.scale(w/W,w/W);
    c.fillStyle=P.bg;c.fillRect(0,0,W,H);
    function label(s,x,y,size,color,font,max=700,weight=600,align='center'){
      c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';
      c.font=weight+' '+size+'px '+font;c.fillText(s,x,y,max);
    }
    // 左上角小标签，和页面上的 kicker 一样：灰字 + 年份深红
    label('FESTIVAL ROUTE',48,58,20,P.muted,mono,400,600,'left');
    c.font='600 20px '+mono;
    label(fp.year||'ALL',48+((c.measureText('FESTIVAL ROUTE')||{}).width||190)+18,58,20,P.accent,mono,120,700,'left');
    c.beginPath();c.moveTo(48,88);c.lineTo(W-48,88);c.strokeStyle=P.line;c.lineWidth=1.5;c.stroke();
    const cols=n<4?n:n===4?2:n<7?3:4,rows=Math.ceil(n/cols);
    const stops=pts.map((p,i)=>{
      const row=Math.floor(i/cols),len=Math.min(cols,n-row*cols),j=i%cols;
      return {x:480+((row%2?len-1-j:j)-(len-1)/2)*Math.min(330,880/cols),
        y:128+(H-170)*(row+.5)/rows-36+(j%2?-1:1)*(rows===3?6:14)};
    });
    c.save();
    if(c.setLineDash)c.setLineDash([6,10]);
    c.globalAlpha=.55;
    for(let i=1;i<n;i++){
      const a=stops[i-1],b=stops[i],turn=i%cols===0,edge=a.x>480?911:49;
      c.beginPath();c.moveTo(a.x,a.y);
      if(turn)c.bezierCurveTo(edge,a.y,edge,b.y,b.x,b.y);
      else c.quadraticCurveTo((a.x+b.x)/2,(a.y+b.y)/2-55,b.x,b.y);
      c.strokeStyle=P.accent;c.lineWidth=3;c.stroke();
    }
    c.restore();
    const compact=rows===3;
    stops.forEach(({x,y},i)=>{
      const p=pts[i],r=compact?19:24;
      c.beginPath();c.arc(x,y,r+6,0,Math.PI*2);c.fillStyle=P.bg;c.fill();c.strokeStyle=P.line;c.lineWidth=2;c.stroke();
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=P.accent;c.fill();
      label(String((fp.offset||0)+i+1).padStart(2,'0'),x,y+1,compact?17:21,P.onAccent,mono,60,700);
      label(p.city,x,y+r+(compact?30:38),compact?30:38,P.fg,serif,820/cols,700);
      if(!compact)label(String(p.date||'').slice(fp.year?5:0).replace(/-/g,'.'),x,y+r+80,22,P.muted,mono,820/cols,500);
    });
    c.restore();
  }
  const PHOTO_TAGS=[
    ['电影节证件','Badge'],['导演合影','With director'],['现场照片','On site'],
    ['影院门头','Cinema facade'],['手写签名','Autograph'],['纸质票根','Paper ticket'],
    ['场刊','Catalogue'],['城市街景','City street'],['和朋友的合照','With friends']
  ];
  const PICK_FIELDS=[
    ['favDir','最爱导演','Favourite director','dir'],
    ['surprise','最大惊喜','Biggest surprise','film'],
    ['recommend','最想推荐','Top recommendation','film'],
    ['disappoint','最失望的一部','Biggest letdown','film'],
    ['missed','最遗憾错过','Most missed','film'],
    ['moment','最难忘的瞬间','Unforgettable moment','text']
  ];
  function themeOf(s,m){
    const base=s==='poster'&&m?.posterTone==='light'?POSTER_LIGHT:(THEMES[s]||THEMES.paper);
    if(s==='poster'&&m?.accentColor&&/^#[0-9a-f]{6}$/i.test(m.accentColor))return {...base,accent:m.accentColor};
    return base;
  }
  const focusY=f=>f==='top'?0.15:f==='bottom'?0.85:0.5;
  function extractAccent(im,dark=true){
    try{
      if(!im||!im.width||typeof document==='undefined')return '';
      const cv=document.createElement('canvas');cv.width=16;cv.height=16;
      const c=cv.getContext('2d');c.drawImage(im,0,0,16,16);
      const d=c.getImageData(0,0,16,16).data;
      let best=null,bestScore=-1;
      for(let i=0;i<d.length;i+=4){
        const r=d[i],g=d[i+1],b=d[i+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b),sat=mx?(mx-mn)/mx:0,lum=(0.299*r+0.587*g+0.114*b)/255;
        const okLum=dark?(lum>0.38&&lum<0.88):(lum>0.18&&lum<0.62);
        const sc=sat*(okLum?2:0.4)+(dark?lum*0.4:(1-lum)*0.4);
        if(sc>bestScore){bestScore=sc;best=[r,g,b];}
      }
      if(!best)return '';
      const clamp=v=>Math.max(0,Math.min(255,Math.round(v)));
      const boost=dark?1.15:0.85;
      const hex=v=>clamp(v*boost).toString(16).padStart(2,'0');
      return '#'+hex(best[0])+hex(best[1])+hex(best[2]);
    }catch{return '';}
  }
  const num=n=>String(n).padStart(2,'0');
  const titleOf=(m,f)=>[m.p?.filmTitles?.[f.id]||f.cn,typeof editionOf==='function'?editionOf(f):(f.version||'')].filter(Boolean).join(' · ');
  const photoImg=p=>p&&typeof p==='object'&&'img' in p?p.img:p;
  const photoTag=p=>p&&typeof p==='object'&&typeof p.tag==='string'?p.tag:'';

  function splitList(v){
    return String(v||'').split(/[、,，\/·&]|(?:\s+and\s+)/i).map(s=>s.trim()).filter(Boolean);
  }
  function filmUnits(p,f){
    const s=p?.sections?.[f.id];
    if(Array.isArray(s))return s.filter(Boolean);
    if(typeof s==='string'&&s)return [s];
    if(typeof f.section==='string'&&f.section)return [f.section];
    return [];
  }
  function computeStats(m){
    const films=m.films||[],p=m.p||{},w=m.watched||{};
    const mins=films.reduce((s,f)=>s+(Number(f.min)||0),0);
    const knownMins=films.filter(f=>Number(f.min)>0);
    const longest=knownMins.length?knownMins.reduce((a,b)=>Number(b.min)>Number(a.min)?b:a):null;
    const shortest=knownMins.length>1?knownMins.reduce((a,b)=>Number(b.min)<Number(a.min)?b:a):null;
    const countries=new Map(),directors=new Map(),sections=new Map(),decades=new Map(),moods=new Map();
    const rated=[],stamps=[],dayMap=new Map();
    let worldPremieres=0,qaCount=0;
    const allUnits=new Set(Object.values(p.sections||{}).flat().filter(v=>typeof v==='string'&&v));
    const showByKey=new Map();
    if(Array.isArray(m.shows)){
      for(const s of m.shows){
        const k=s.key||s.k||(typeof keyOf==='function'?keyOf(s):'');
        if(k)showByKey.set(k,s);
      }
    }
    for(const f of films){
      for(const c of splitList(f.c||f.country))countries.set(c,(countries.get(c)||0)+1);
      for(const d of splitList(f.dir))directors.set(d,(directors.get(d)||0)+1);
      for(const u of filmUnits(p,f)){sections.set(u,(sections.get(u)||0)+1);allUnits.add(u);}
      const y=parseInt(f.year,10);
      if(y>=1900&&y<=2099){const dec=Math.floor(y/10)*10+'s';decades.set(dec,(decades.get(dec)||0)+1);}
      if(Array.isArray(f.moods))for(const mo of f.moods)moods.set(mo,(moods.get(mo)||0)+1);
      if(f.premiere==='WP'||f.premiere==='世界首映'||(Array.isArray(f.honors)&&f.honors.some(h=>/世界首映|World Premiere/i.test(h))))worldPremieres++;
      const rec=w[f.id];
      if(rec&&!rec.del&&rec.d){
        const views=Array.isArray(rec.v)&&rec.v.length?rec.v:[rec];
        let matchedDay='';
        for(const v of views){
          const sh=v.k&&showByKey.get(v.k);
          const inRange=p.start&&v.d&&v.d>=p.start&&(!p.end||v.d<=p.end);
          if(sh||inRange){
            if(!matchedDay)matchedDay=v.d;
            dayMap.set(v.d,(dayMap.get(v.d)||0)+1);
            if(sh&&(sh.qa||sh.qaStart||(f.screeningNotes&&/映后|Q&A/i.test(f.screeningNotes[v.k]||''))))qaCount++;
          }
        }
        const score=Number(rec.r)||0;
        if(score>0)rated.push({f,score});
        stamps.push({f,date:matchedDay||rec.d,score});
      }
    }
    rated.sort((a,b)=>b.score-a.score);
    const avgScore=rated.length?(rated.reduce((s,x)=>s+x.score,0)/rated.length):0;
    const scoreBuckets=[0,0,0,0,0];
    for(const r of rated)scoreBuckets[Math.min(4,Math.max(0,Math.ceil(r.score/2)-1))]++;
    const days=dayMap.size,maxPerDay=days?Math.max(...dayMap.values()):0;
    const topN=(mp,n)=>[...mp.entries()].sort((a,b)=>b[1]-a[1]).slice(0,n);
    const planned=Array.isArray(m.planned)?m.planned:(m.planned instanceof Set?[...m.planned]:[]);
    const filmIdSet=new Set(films.map(f=>f.id));
    const planTotal=planned.length,planDone=planned.filter(id=>filmIdSet.has(id)).length;
    const missedCount=Math.max(0,planTotal-planDone);
    return {
      count:films.length,mins,unknownMins:films.some(f=>!Number(f.min)),
      longest,shortest,days,maxPerDay,qaCount,worldPremieres,
      countryCount:countries.size,topCountries:topN(countries,5),
      directorCount:directors.size,topDirectors:topN(directors,5),
      sectionsCovered:sections.size,sectionsTotal:allUnits.size,topSections:topN(sections,5),
      decades:topN(decades,5).sort((a,b)=>a[0].localeCompare(b[0])),
      keywords:topN(moods,5).map(x=>x[0]),
      rated,avgScore,scoreBuckets,stamps,
      planTotal,planDone,missedCount,
      daily:[...dayMap.entries()].sort((a,b)=>a[0].localeCompare(b[0]))
    };
  }

  function hasPicks(picks){
    return !!(picks&&PICK_FIELDS.some(([k])=>typeof picks[k]==='string'&&picks[k].trim()));
  }

  function resolvePick(m,key,val){
    if(!val)return null;
    const pool=m.allFilms||m.films||[];
    const hit=pool.find(f=>f.id===val);
    if(hit)return {film:hit,text:titleOf(m,hit),sub:[hit.dir,hit.year].filter(Boolean).join(' · ')};
    return {film:null,text:String(val),sub:''};
  }

  function pages(m){
    if(!m.films||!m.films.length)return [];
    const st=computeStats(m);
    const hidden=new Set(Array.isArray(m.deckHidden)?m.deckHidden:[]);
    const order=deckOrderOf(m.deckOrder);
    const out=[];
    const batch=(type,rows,n)=>{for(let i=0;i<rows.length;i+=n)out.push({type,offset:i,films:rows.slice(i,i+n)});};
    for(const kind of order){
      if(hidden.has(kind))continue;
      if(kind==='cover')out.push({type:'cover',films:m.films.slice(0,1)});
      else if(kind==='stats')out.push({type:'stats',films:[]});
      else if(kind==='top'&&m.top&&m.top.length)batch('top',m.top,5);
      else if(kind==='list')batch('list',m.films,9);
      else if(kind==='ratings'&&st.rated.length)batch('ratings',st.rated.map(x=>x.f),6);
      else if(kind==='analysis'&&(st.topCountries.length||st.topSections.length||st.decades.length||st.keywords.length))out.push({type:'analysis',films:[]});
      else if(kind==='photos'&&m.photos&&m.photos.length){
        for(let i=0;i<m.photos.length;i+=3)out.push({type:'photos',photos:m.photos.slice(i,i+3)});
      }else if(kind==='stamps'&&st.stamps.length){
        for(let i=0;i<st.stamps.length;i+=6)out.push({type:'stamps',offset:i,stamps:st.stamps.slice(i,i+6),films:[]});
      }else if(kind==='footprint'&&m.footprint&&m.footprint.points&&m.footprint.points.length>=2){
        for(let offset=0;offset<m.footprint.points.length;offset+=12)out.push({type:'footprint',offset,films:[]});
      }else if(kind==='closing'&&(m.caption||hasPicks(m.picks))){
        const pickFilms=PICK_FIELDS.filter(([,,,t])=>t==='film').map(([k])=>resolvePick(m,k,m.picks?.[k])?.film).filter(Boolean);
        out.push({type:'closing',films:pickFilms});
      }
    }
    return out.length?out:[{type:'cover',films:m.films.slice(0,1)}];
  }

  function makeDraw(c,th,m){
    const t=(zh,en)=>m.en?en:zh;
    const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
    function rr(x,y,w,h,r){
      c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();
    }
    function pill(x,y,w,h,r,fill,stroke){
      rr(x,y,w,h,r);
      if(fill){c.fillStyle=fill;c.fill();}
      if(stroke){c.strokeStyle=stroke;c.lineWidth=2;c.stroke();}
    }
    function text(s,x,y,size,max=940,color=th.ink,font=sans,weight=600,align='left'){
      c.save();c.fillStyle=color;c.textAlign=align;c.font=weight+' '+size+'px '+font;
      let str=String(s||'');
      while(size>22&&c.measureText(str).width>max){size-=2;c.font=weight+' '+size+'px '+font;}
      if(c.measureText(str).width>max){
        const a=[...str];while(a.length&&c.measureText(a.join('')+'…').width>max)a.pop();str=a.join('')+'…';
      }
      c.fillText(str,x,y,max);c.restore();
    }
    function wrap(s,x,y,size,max,lh,maxLines,color=th.ink,font=serif,weight=600){
      c.save();c.fillStyle=color;c.font=weight+' '+size+'px '+font;
      const chars=[...String(s||'')];const lines=[];let cur='';
      for(const ch of chars){
        if(ch==='\n'){lines.push(cur);cur='';continue;}
        if(c.measureText(cur+ch).width>max&&cur){lines.push(cur);cur=ch;}else cur+=ch;
      }
      if(cur)lines.push(cur);
      const show=lines.slice(0,maxLines);
      if(lines.length>maxLines&&show.length)show[show.length-1]=show[show.length-1].slice(0,-1)+'…';
      show.forEach((ln,i)=>c.fillText(ln,x,y+i*lh,max));
      c.restore();
      return show.length;
    }
    function image(im,x,y,w,h,fit=false,r=0,fy=0.5){
      if(!im||!im.width||!im.height)return;
      const k=(fit?Math.min:Math.max)(w/im.width,h/im.height),iw=im.width*k,ih=im.height*k;
      c.save();if(r){rr(x,y,w,h,r);c.clip();}else{c.beginPath();c.rect(x,y,w,h);c.clip();}
      c.drawImage(im,x+(w-iw)/2,y+(h-ih)*fy,iw,ih);c.restore();
    }
    function drawHeroBg(x,y,w,h){
      const fy=focusY(m.coverFocus),pList=(m.photos||[]).map(photoImg).filter(im=>im&&im.width);
      const src=m.coverSource||'poster';
      if(src==='collage'){
        const pool=pList.length>=2?pList:(m.films||[]).slice(0,4).map(f=>m.cache&&m.cache.get(f.id)).filter(Boolean);
        if(pool.length>=2){
          const halfW=Math.floor(w/2),halfH=Math.floor(h/2);
          if(pool.length===2){image(pool[0],x,y,halfW,h,false,0,fy);image(pool[1],x+halfW,y,w-halfW,h,false,0,fy);}
          else if(pool.length===3){image(pool[0],x,y,halfW,h,false,0,fy);image(pool[1],x+halfW,y,w-halfW,halfH,false,0,fy);image(pool[2],x+halfW,y+halfH,w-halfW,h-halfH,false,0,fy);}
          else{image(pool[0],x,y,halfW,halfH,false,0,fy);image(pool[1],x+halfW,y,w-halfW,halfH,false,0,fy);image(pool[2],x,y+halfH,halfW,h-halfH,false,0,fy);image(pool[3],x+halfW,y+halfH,w-halfW,h-halfH,false,0,fy);}
          return true;
        }
      }
      if(src==='photo'&&pList.length){
        image(pList[Math.min(pList.length-1,Math.max(0,Number(m.coverPhotoIdx)||0))],x,y,w,h,false,0,fy);
        return true;
      }
      const f0=m.films?.[0],im=f0&&m.cache&&m.cache.get(f0.id);
      if(im){image(im,x,y,w,h,false,0,fy);return true;}
      return false;
    }
    function passportSeal(cx,cy,r){
      c.save();c.translate(cx,cy);c.rotate(-0.18);c.strokeStyle=th.accent;c.fillStyle=th.accent;c.globalAlpha=0.92;
      c.lineWidth=4;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();
      c.lineWidth=1.5;c.beginPath();c.arc(0,0,r*0.84,0,Math.PI*2);c.stroke();
      c.textAlign='center';c.textBaseline='middle';
      c.font='700 16px '+mono;c.fillText('SPARROW PASSPORT',0,-r*0.46,r*1.4);
      c.font='900 24px '+serif;c.fillText((m.p.city||m.p.name||'').slice(0,8),0,0,r*1.45);
      c.font='700 17px '+mono;c.fillText(String(m.p.start||'').slice(0,4)+' EDITION',0,r*0.44,r*1.4);
      c.restore();
    }
    function film(f,x,y,w,h,r=6){
      const im=m.cache&&m.cache.get(f.id);
      if(im)image(im,x,y,w,h,false,r);
      else{pill(x,y,w,h,r,th.accent);text(f.cn,x+14,y+h/2+10,30,w-28,th.paper,serif,700);}
    }
    function drawQR(x,y,size=168){
      if(m.code){rect(x,y,size,size,'#ffffff');image(m.code,x+6,y+6,size-12,size-12,true);}
      else if(m.qr){
        const n=m.qr.length,cell=Math.floor(size/(n+8)),side=(n+8)*cell;
        rect(x+size-side,y,side,side,'#ffffff');
        m.qr.forEach((row,i)=>row.forEach((v,j)=>{if(v)rect(x+size-side+(4+j)*cell,y+(4+i)*cell,cell,cell,'#171717');}));
      }
    }
    function stars(score,x,y,size=20){
      const full=Math.floor(score/2),half=score%2>=1;
      let str='★'.repeat(full)+(half?'½':'')+'☆'.repeat(Math.max(0,5-full-(half?1:0)));
      text(str+'  '+score.toFixed(1),x,y,size,260,th.accent,mono,700);
    }
    function stamp(item,cx,cy,size){
      const id=item.f.id;let hash=0;for(let i=0;i<id.length;i++)hash=(hash*31+id.charCodeAt(i))|0;
      const shape=Math.abs(hash)%3,tilt=((Math.abs(hash>>3)%15)-7)*Math.PI/180;
      const col=th.dark?th.accent:th.accent;
      c.save();c.translate(cx,cy);c.rotate(tilt);c.globalAlpha=0.88;
      c.strokeStyle=col;c.fillStyle=col;c.textAlign='center';c.textBaseline='middle';
      const s=size/2;
      if(shape===0){
        c.lineWidth=5;c.beginPath();c.arc(0,0,s-4,0,Math.PI*2);c.stroke();
        c.lineWidth=2;c.beginPath();c.arc(0,0,s*0.8,0,Math.PI*2);c.stroke();
      }else if(shape===1){
        c.lineWidth=5;rr(-s+4,-s*0.78,size-8,s*1.56,12);c.stroke();
        c.lineWidth=2;rr(-s+14,-s*0.78+10,size-28,s*1.56-20,6);c.stroke();
      }else{
        const k=s*0.42;
        const oct=sc=>{c.beginPath();[[-k,-s],[k,-s],[s,-k],[s,k],[k,s],[-k,s],[-s,k],[-s,-k]].forEach(([px,py],i)=>c[i?'lineTo':'moveTo'](px*sc,py*sc));c.closePath();};
        c.lineWidth=5;oct(0.97);c.stroke();c.lineWidth=2;oct(0.84);c.stroke();
      }
      c.font='700 16px '+mono;c.fillText('SPARROW PASSPORT',0,-s*0.52,size*0.74);
      const name=titleOf(m,item.f);
      c.font='900 '+(name.length>7?22:28)+'px '+serif;
      c.fillText(name.length>10?name.slice(0,9)+'…':name,0,-6,size*0.76);
      c.font='700 18px '+mono;c.fillText(item.date||'',0,s*0.32,size*0.74);
      if(item.score){c.font='700 18px '+mono;c.fillText('★ '+item.score.toFixed(1),0,s*0.56,size*0.7);}
      c.restore();
    }
    function tagBadge(label,x,y){
      if(!label)return;
      c.save();c.font='600 22px '+sans;
      const tw=Math.min(260,c.measureText(label).width+28);
      pill(x,y,tw,42,21,'rgba(16,20,19,.78)');
      c.fillStyle='#fff6e2';c.fillText(label,x+14,y+29,tw-28);
      c.restore();
    }
    return {t,rect,rr,pill,text,wrap,image,drawHeroBg,passportSeal,film,drawQR,stars,stamp,tagBadge};
  }

  function kpiList(st,m){
    const t=(zh,en)=>m.en?en:zh;
    const dur=Math.floor(st.mins/60)+'h '+num(st.mins%60)+'m';
    const items=[
      [String(st.count),t('看过电影','Films')],
      [dur,st.unknownMins?t('已知时长','Known time'):t('累计观影','Runtime')],
      st.days?[st.days+t(' 天','d'),t('参展天数','Festival days')]:[String(st.countryCount||1),t('国家/地区','Countries')],
      st.maxPerDay?[st.maxPerDay+t(' 部',''),t('单日最高','Best day')]:[String(st.directorCount||1),t('涉及导演','Directors')],
      st.sectionsTotal?[st.sectionsCovered+'/'+st.sectionsTotal,t('单元覆盖','Sections')]:[String(st.directorCount||1),t('涉及导演','Directors')],
      st.avgScore?[st.avgScore.toFixed(1),t('平均评分','Avg rating')]:[String(st.countryCount||1),t('国家/地区','Countries')]
    ];
    if(st.days&&st.countryCount)items.push([String(st.countryCount),t('国家/地区','Countries')]);
    if(st.maxPerDay&&st.directorCount)items.push([String(st.directorCount),t('涉及导演','Directors')]);
    if(st.qaCount)items.push([st.qaCount+t(' 场',''),t('映后交流','Q&As')]);
    if(st.worldPremieres)items.push([st.worldPremieres+t(' 部',''),t('世界首映','World prem.')]);
    if(st.longest)items.push([st.longest.min+t(' 分','m'),t('最长影片','Longest')]);
    if(st.shortest)items.push([st.shortest.min+t(' 分','m'),t('最短影片','Shortest')]);
    if(st.planTotal)items.push([st.planDone+'/'+st.planTotal,t('排片完成','Plan done')]);
    const seen=new Set();
    return items.filter(([,lbl])=>!seen.has(lbl)&&seen.add(lbl)).slice(0,9);
  }

  function paint(cv,m,part){
    const c=cv.getContext('2d'),th=themeOf(m.style,m),d=makeDraw(c,th,m);
    const {t,rect,pill,text,wrap,image,drawHeroBg,passportSeal,film,drawQR,stars,stamp,tagBadge}=d;
    const dark=m.style==='poster',ticket=m.style==='ticket',review=m.style==='review',pass=m.style==='passport';
    c.save();rect(0,0,W,H,th.paper);
    if(!part){
      text(t('选一部电影，开始排版','Choose a film to begin'),68,680,62,940,th.ink,serif);
      text(t('在别处看过？切换到「片单进度」','Seen elsewhere? Choose Coverage.'),68,764,36,940,th.muted);
      c.restore();return;
    }
    const st=computeStats(m),f=part.films?.[0],n=m.films.length;
    if(part.type==='cover'&&dark){
      drawHeroBg(0,0,W,1090);
      const g=c.createLinearGradient(0,0,0,1090);
      if(m.posterTone==='light'){
        g.addColorStop(0,'rgba(245,242,234,.72)');g.addColorStop(.38,'rgba(245,242,234,.08)');g.addColorStop(1,th.paper);
      }else{
        g.addColorStop(0,'rgba(0,0,0,.78)');g.addColorStop(.35,'rgba(0,0,0,.04)');g.addColorStop(1,th.paper);
      }
      rect(0,0,W,1090,g);
    }
    if(pass){
      c.strokeStyle=th.accent;c.lineWidth=3;c.strokeRect(28,28,W-56,H-56);
      c.lineWidth=1;c.strokeRect(40,40,W-80,H-80);
    }
    text('SPARROW   /   FILM PASSPORT',64,76,26,535,pass?th.accent:th.ink,mono,600);
    text(m.all?t('片单进度','COVERAGE'):t('本届实看','FESTIVAL DIARY'),1016,76,26,260,th.accent,sans,700,'right');
    rect(64,107,952,2,pass?th.accent:th.ink);

    if(part.type==='cover'){
      const dur=Math.floor(st.mins/60)+'h '+num(st.mins%60)+'m';
      if(pass){
        const serial='SP-'+String(m.p.start||'2026').slice(0,4)+'-'+String(m.p.id||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
        text(t('麻雀观影护照 · 典藏版','FILM PASSPORT · COLLECTOR EDITION'),64,170,25,680,th.accent,mono,700);
        text(m.p.name,64,254,72,720,th.ink,serif,900);
        text([m.city||m.p.city,m.p.period].filter(Boolean).join('   ·   '),66,312,28,720,th.muted);
        // Holder avatar + passport metadata card
        pill(64,352,952,238,18,th.card,th.accent);
        if(m.holderPhoto){image(m.holderPhoto,94,382,176,176,false,88);}
        else{
          pill(94,382,176,176,88,th.paper,th.accent);
          text((m.holderName||'SP').slice(0,2).toUpperCase(),182,488,56,140,th.accent,serif,900,'center');
        }
        text(t('护照持有人','PASSPORT HOLDER'),302,422,22,420,th.muted,mono,700);
        text(m.holderName||t('麻雀影迷','Cinephile'),302,474,44,420,th.ink,serif,900);
        text(t('护照编号 ','NO. ')+serial,302,522,24,420,th.accent,mono,700);
        text((m.city||m.p.city||t('观影足迹','Festival'))+'   ·   '+(st.days?st.days+t(' 天',' days'):st.count+t(' 部',' films')),302,562,24,420,th.muted);
        passportSeal(884,470,96);
        // Collector ticket stub preview
        pill(64,622,952,370,18,th.card,th.line);
        for(let i=92;i<990;i+=28)rect(i,642,14,2,th.accent);
        for(let i=92;i<990;i+=28)rect(i,970,14,2,th.accent);
        if(f)film(f,96,670,184,274,8);
        text(t('典藏票根 · 本届首选','COLLECTOR STUB · TOP PICK'),312,718,22,660,th.accent,mono,700);
        if(f){
          text(titleOf(m,f),312,782,48,660,th.ink,serif,900);
          text([f.dir,f.year].filter(Boolean).join(' · '),312,834,26,660,th.muted);
        }
        text(num(n)+' '+t('部电影','FILMS')+'   ·   '+dur,312,918,36,660,th.accent,serif,900);
        drawQR(848,1038,168);
        text(t('观影足迹 · ','FOOTPRINT · ')+(m.city||m.p.city||m.p.name),64,1096,34,740,th.accent,serif,700);
        text((st.days?st.days+t(' 个观影日 · ', ' days · '):'')+(st.countryCount?st.countryCount+t(' 国/地区 · ',' countries · '):'')+st.directorCount+t(' 位导演',' directors'),64,1152,26,740,th.muted);
        wrap(m.caption,64,1228,36,740,46,2,th.ink,serif,600);
      }else if(review){
        text(t('影迷数据报告','FESTIVAL DATA REVIEW'),64,174,26,950,th.accent,mono,700);
        text(m.p.name,64,255,74,950,th.ink,serif,900);
        text([m.p.city,m.p.period].filter(Boolean).join('   ·   '),66,312,28,940,th.muted);
        const topKpi=kpiList(st,m).slice(0,6);
        topKpi.forEach(([val,lbl],i)=>{
          const col=i%3,row=Math.floor(i/3),x=64+col*326,y=360+row*198;
          pill(x,y,302,174,18,th.card,th.line);
          text(val,x+26,y+96,64,250,col===0&&row===0?th.accent2:th.accent,serif,900);
          text(lbl,x+26,y+144,26,250,th.muted,sans,600);
        });
        if(f){
          pill(64,782,952,218,18,th.card,th.line);
          film(f,88,806,114,170,8);
          text(m.top?.length?t('本届首选 · NO.01','MY NO.01'):t('封面影片','FEATURED FILM'),228,846,24,520,th.accent,mono,700);
          text(titleOf(m,f),228,906,46,540,th.ink,serif,900);
          text([f.dir,f.year,f.min?f.min+' min':''].filter(Boolean).join(' · '),228,958,26,540,th.muted);
        }
        drawQR(848,1038,168);
        if(st.keywords.length){
          text(t('本届观影关键词','FESTIVAL KEYWORDS'),64,1076,24,720,th.muted,mono,700);
          let kx=64;
          for(const kw of st.keywords.slice(0,4)){
            const kwW=Math.min(180,kw.length*28+36);
            pill(kx,1100,kwW,52,26,th.card,th.accent);
            text(kw,kx+kwW/2,1135,24,kwW-16,th.accent,sans,700,'center');
            kx+=kwW+14;
          }
        }
        wrap(m.caption,64,1222,34,740,46,2,th.ink,serif,600);
      }else if(!dark){
        text(m.p.name,64,225,78,950,th.ink,serif,900);
        text([m.p.city,m.p.period].filter(Boolean).join('   /   '),66,282,29,940,th.muted);
        if(ticket){
          for(let i=0;i<W;i+=38){rect(i,315,23,3,th.accent);rect(i,1010,23,3,th.accent);}
          for(let y=358;y<990;y+=45){rect(40,y,18,26,th.accent);rect(1022,y,18,26,th.accent);}
        }
        const left=ticket?90:64;
        if(f)film(f,left,348,418,626,8);
        text(m.top?.length?t('我的首选','MY NO. 01'):t('封面电影','COVER FILM'),552,421,30,430,th.accent);
        if(f){
          text(titleOf(m,f),552,533,64,438,th.ink,serif,900);
          text(f.en!==f.cn?f.en:'',552,598,30,430,th.muted);
          text([f.dir,f.year].filter(Boolean).join(' · '),552,665,28,430,th.muted);
        }
        text(num(n),542,874,162,436,th.accent,serif,900);
        text(t('部电影','FILMS'),556,940,32,420);
        drawQR(848,1038,168);
        const headline=m.all?t('已看 '+n+' / '+m.total+' 部　'+(100*n/m.total).toFixed(1)+'%','Seen '+n+' / '+m.total):dur;
        text(headline,64,1118,m.all?52:78,736,th.ink,serif,900);
        text(m.all?((st.unknownMins?t('已知片长合计 ','Known '):'')+dur+t(' · 含别处观看',' · Incl. elsewhere')):(st.unknownMins?t('仅统计已知片长','Known runtimes only'):t('片长合计 · 不含映后交流','Total runtime · Excludes Q&As')),66,1176,30,736,th.accent);
        wrap(m.caption,64,1252,36,740,46,2,th.ink,serif,600);
      }else{
        text(m.p.name,64,804,76,948,th.ink,serif,900);
        if(f)text((m.top?.length?'NO. 01   /   ':'')+titleOf(m,f),64,908,56,940,th.accent,serif);
        text([m.p.city,m.p.period].filter(Boolean).join('   /   '),64,975,30,940,th.muted);
        drawQR(848,1038,168);
        const headline=m.all?t('已看 '+n+' / '+m.total+' 部　'+(100*n/m.total).toFixed(1)+'%','Seen '+n+' / '+m.total):t('本届看了 '+n+' 部电影',n+' films at the festival');
        text(headline,64,1112,53,736,th.ink,serif);
        text((st.unknownMins?t('已知片长合计 ','Known runtimes '):'')+dur+(m.all?t('   ·   含别处观看','   ·   Includes other screenings'):''),66,1170,32,736,th.accent);
        wrap(m.caption,64,1252,36,740,46,2,th.ink,serif,600);
      }
    }else if(part.type==='stats'){
      text(t('本届观影数据','Festival stats'),64,213,67,930,th.ink,serif,900);
      text(m.p.name,65,270,30,930,th.muted);
      const kpis=kpiList(st,m),kRows=Math.max(1,Math.ceil(kpis.length/3)),extra=st.longest||st.shortest?176:0;
      // 卡片高度随行数撑满整页，避免下方大片空白
      const step=Math.min(300,Math.max(226,Math.floor((1300-320-extra)/kRows))),ch=step-28;
      kpis.forEach(([val,lbl],i)=>{
        const col=i%3,row=Math.floor(i/3),x=64+col*326,y=320+row*step;
        pill(x,y,302,ch,18,th.card,th.line);
        text(val,x+26,y+Math.round(ch*.5)+10,64,250,i===0?th.accent:th.ink,serif,900);
        text(lbl,x+26,y+Math.round(ch*.5)+64,26,250,th.muted,sans,600);
      });
      const baseY=320+kRows*step+6;
      if(st.longest&&baseY<1160){
        pill(64,baseY,464,142,16,th.card,th.line);
        text(t('最长影片','LONGEST FILM'),88,baseY+44,22,410,th.accent,mono,700);
        text(titleOf(m,st.longest),88,baseY+90,34,410,th.ink,serif,700);
        text(st.longest.min+t(' 分钟',' min'),88,baseY+124,24,410,th.muted);
      }
      if(st.shortest&&baseY<1160){
        pill(552,baseY,464,142,16,th.card,th.line);
        text(t('最短影片','SHORTEST FILM'),576,baseY+44,22,410,th.accent,mono,700);
        text(titleOf(m,st.shortest),576,baseY+90,34,410,th.ink,serif,700);
        text(st.shortest.min+t(' 分钟',' min'),576,baseY+124,24,410,th.muted);
      }
    }else if(part.type==='ratings'){
      text(t('个人评分榜','My ratings'),64,213,67,930,th.ink,serif,900);
      text(m.p.name+'   ·   '+t('均分 ','Avg ')+st.avgScore.toFixed(1),65,270,30,930,th.muted);
      part.films.forEach((item,i)=>{
        const rec=m.watched?.[item.id],sc=Number(rec?.r)||0,y=316+i*166;
        rect(64,y,952,1,th.line);
        text(num(part.offset+i+1),64,y+96,42,74,th.accent,serif,900);
        film(item,146,y+14,92,136,6);
        text(titleOf(m,item),262,y+72,40,510,th.ink,serif,700);
        text([item.dir,item.year].filter(Boolean).join(' · '),262,y+118,26,510,th.muted);
        text(sc.toFixed(1),1016,y+96,52,180,th.accent,serif,900,'right');
      });
    }else if(part.type==='analysis'){
      text(t('国家、导演与单元','Insights & breakdown'),64,213,67,930,th.ink,serif,900);
      text(m.p.name,65,270,30,930,th.muted);
      const drawBars=(title,rows,x,y,w,gap=74)=>{
        text(title,x,y,26,w,th.accent,mono,700);
        const mx=Math.max(1,...rows.map(r=>r[1]));
        rows.forEach(([k,v],i)=>{
          const ry=y+46+i*gap;
          text(k,x,ry,28,w-84,th.ink,sans,600);
          text(String(v),x+w,ry,28,74,th.accent,mono,700,'right');
          pill(x,ry+14,w,16,8,th.card);
          pill(x,ry+14,Math.max(24,Math.round(w*v/mx)),16,8,th.accent);
        });
      };
      // 三块内容按实际高度排，剩下的空间平均分到块与块之间
      const right=st.topSections.length?[t('影展单元分布','SECTIONS'),st.topSections]:st.topDirectors.length?[t('涉及导演 TOP 5','TOP DIRECTORS'),st.topDirectors]:null;
      const barRows=Math.max(st.topCountries.length,right?right[1].length:0);
      let kwRows=0;
      if(st.keywords.length){kwRows=1;let kx=64;for(const kw of st.keywords){const kwW=Math.min(220,kw.length*30+44);if(kx+kwW>1016){kx=64;kwRows++;}kx+=kwW+16;}}
      const rowGap=barRows&&barRows<=3?92:74;
      const blocks=[barRows?['bars',46+barRows*rowGap]:null,st.decades.length?['decades',256]:null,kwRows?['kw',34+kwRows*70]:null].filter(Boolean);
      const free=1290-330-blocks.reduce((a,b)=>a+b[1],0),gap=blocks.length>1?Math.max(56,Math.min(150,Math.floor(free/(blocks.length-.4)))):0;
      let ay=340;
      for(const [kind,hgt] of blocks){
        if(kind==='bars'){
          if(st.topCountries.length)drawBars(t('国家及地区 TOP 5','TOP COUNTRIES'),st.topCountries,64,ay,446,rowGap);
          if(right)drawBars(right[0],right[1],st.topCountries.length?570:64,ay,st.topCountries.length?446:952,rowGap);
        }else if(kind==='decades'){
          text(t('影片年代分布','DECADES'),64,ay,26,950,th.accent,mono,700);
          const mx=Math.max(1,...st.decades.map(r=>r[1]));
          const bw=Math.floor((952-(st.decades.length-1)*18)/st.decades.length);
          st.decades.forEach(([dec,v],i)=>{
            const bx=64+i*(bw+18),bh=Math.max(24,Math.round(140*v/mx));
            pill(bx,ay+62+(140-bh),bw,bh,10,th.accent);
            text(String(v),bx+bw/2,ay+62+(140-bh)-12,24,bw,th.ink,mono,700,'center');
            text(dec,bx+bw/2,ay+238,24,bw,th.muted,mono,600,'center');
          });
        }else{
          text(t('本届观影关键词','FESTIVAL MOOD KEYWORDS'),64,ay,26,950,th.accent,mono,700);
          let kx=64,ky=ay+34;
          for(const kw of st.keywords){
            const kwW=Math.min(220,kw.length*30+44);
            if(kx+kwW>1016){kx=64;ky+=70;}
            pill(kx,ky,kwW,54,27,th.card,th.accent);
            text(kw,kx+kwW/2,ky+36,26,kwW-20,th.accent,sans,700,'center');
            kx+=kwW+16;
          }
        }
        ay+=hgt+gap;
      }
    }else if(part.type==='stamps'){
      text(t('典藏印章','Passport stamps'),64,213,67,930,th.ink,serif,900);
      text(m.p.name+'   ·   '+st.stamps.length+t(' 枚',' stamps'),65,270,30,930,th.muted);
      part.stamps.forEach((it,i)=>{
        const col=i%2,row=Math.floor(i/2);
        stamp(it,296+col*488,468+row*306,276);
      });
    }else if(part.type==='footprint'){
      const fp=m.footprint;
      text(t((fp.year?fp.year+' 年':'')+'影展足迹','Festival route '+(fp.year||'')),64,213,67,930,th.ink,serif,900);
      text(t(fp.festivals+' 个影展 · '+fp.cities+' 座城市 · 按影展开幕日期排序',fp.festivals+' festivals · '+fp.cities+' cities · by opening date'),65,270,30,930,th.muted);
      routeArt(c,{...fp,offset:part.offset||0},64,320,952,720);
      const fy=1100;
      [[fp.festivals,t('个影展','festivals')],[fp.cities,t('座城市','cities')],[fp.films,t('部在影展实看','films seen')]].forEach(([v,l],i)=>{
        const x=64+i*326;
        text(String(v),x,fy+80,72,300,i===0?th.accent:th.ink,serif,900);
        text(l,x,fy+126,26,300,th.muted);
      });
    }else if(part.type==='closing'){
      text(t('影展之最与寄语','Highlights & reflection'),64,213,67,930,th.ink,serif,900);
      text(m.p.name,65,270,30,930,th.muted);
      let cy=324;
      const cards=PICK_FIELDS.filter(([k,,,type])=>type!=='text'&&m.picks?.[k]?.trim());
      cards.forEach(([k,zh,en],i)=>{
        // 单数张时最后一张占满一行，不留半格空位
        const full=cards.length%2===1&&i===cards.length-1;
        const col=i%2,row=Math.floor(i/2),x=full?64:64+col*488,y=cy+row*186,cw=full?952:464;
        const resolved=resolvePick(m,k,m.picks[k]);
        pill(x,y,cw,164,16,th.card,th.line);
        if(resolved?.film)film(resolved.film,x+18,y+18,86,128,6);
        const tx=resolved?.film?x+122:x+24,tw=cw-(resolved?.film?142:48);
        text(t(zh,en),tx,y+50,24,tw,th.accent,mono,700);
        text(resolved?.text||m.picks[k],tx,y+102,36,tw,th.ink,serif,900);
        if(resolved?.sub)text(resolved.sub,tx,y+140,22,tw,th.muted);
      });
      cy+=Math.ceil(cards.length/2)*186+16;
      if(m.picks?.moment?.trim()&&cy<1020){
        pill(64,cy,952,160,18,th.card,th.line);
        text(t('最难忘的一个瞬间','UNFORGETTABLE MOMENT'),92,cy+44,22,890,th.accent,mono,700);
        wrap(m.picks.moment,92,cy+92,32,890,42,2,th.ink,serif,600);
        cy+=184;
      }
      if(m.caption&&cy<1180){
        // 寄语紧跟在卡片下方，空间宽裕时字号放大
        const big=cy<880,qy=Math.min(cy+(big?96:70),1120);
        text('“',64,qy+14,big?96:74,90,th.accent,serif,900);
        wrap(m.caption,big?132:118,qy,big?48:38,big?860:680,big?64:50,2,th.ink,serif,700);
      }
      drawQR(848,1136,168);
    }else{
      const top=part.type==='top';
      text(part.type==='photos'?t('影展瞬间','Photo journal'):top?t('我的最爱','My favourites'):t('我的片单','Film index'),64,213,67,930,th.ink,serif,900);
      text(m.p.name,65,270,31,930,th.muted);
      if(part.type==='photos'){
        const a=part.photos;
        const drawPhoto=(p,x,y,w,h)=>{image(photoImg(p),x,y,w,h,true,12);tagBadge(photoTag(p),x+16,y+16);};
        if(a.length===1)drawPhoto(a[0],64,310,952,980);
        else if(a.length===2)a.forEach((im,i)=>drawPhoto(im,64+i*486,310,466,980));
        else{drawPhoto(a[0],64,305,952,506);a.slice(1).forEach((im,i)=>drawPhoto(im,64+i*486,832,466,478));}
      }else part.films.forEach((item,i)=>{
        const k=part.offset+i+1;
        if(!top&&part.films.length<=3){
          const y=310+i*337;
          film(item,64,y,202,303,8);
          text(num(k)+'   /   '+(item.year||''),300,y+62,28,698,th.accent);
          text(titleOf(m,item),300,y+140,48,705,th.ink,serif,900);
          text(item.en===item.cn?'':item.en,300,y+198,30,697,th.muted);
          text([item.dir,item.min?item.min+' min':''].filter(Boolean).join(' · '),300,y+262,28,697,th.muted);
        }else if(top){
          const roomy=part.films.length<=3;
          const y=308+i*(roomy?334:204);
          if(roomy){
            rect(64,y,952,1,th.accent);text(num(k),65,y+166,55,105,th.accent,serif,900);
            film(item,180,y+19,190,285,8);text(titleOf(m,item),408,y+126,48,606,th.ink,serif,900);
            text(item.en===item.cn?'':item.en,408,y+183,28,600,th.muted);
            text([item.dir,item.year].filter(Boolean).join(' · '),408,y+238,28,600,th.muted);
            return;
          }
          rect(64,y,952,1,th.accent);text(num(k),65,y+112,50,100,th.accent,serif,900);
          film(item,180,y+12,118,176,6);text(titleOf(m,item),332,y+87,44,680,th.ink,serif,900);
          text([item.dir,item.year].filter(Boolean).join(' · '),332,y+142,28,676,th.muted);
        }else{
          const x=64+i%3*324,y=303+Math.floor(i/3)*344;
          const sc=Number(m.watched?.[item.id]?.r)||0;
          film(item,x,y,302,266,8);text(num(k)+'  '+titleOf(m,item),x,y+307,28,sc?218:301);
          if(sc)text('★ '+sc.toFixed(1),x+302,y+307,24,84,th.accent,mono,700,'right');
        }
      });
    }
    rect(64,1340,952,2,th.ink);
    text('麻雀观影护照    /    sparrowcinema.org',64,1396,25,680);
    text('VOL. '+String(m.p.start||'').slice(0,4),1016,1396,25,205,th.accent,mono,700,'right');
    c.restore();
  }

  // Bespoke 1:1 square card (1080x1080) for WeChat Moments 9-grid
  function paintSquare(cv,m){
    const c=cv.getContext('2d'),th=themeOf(m.style,m),d=makeDraw(c,th,m);
    const {t,rect,pill,text,wrap,drawHeroBg,passportSeal,film,drawQR}=d;
    const st=computeStats(m),f=m.films[0],dark=m.style==='poster',pass=m.style==='passport';
    c.save();rect(0,0,W,W,th.paper);
    if(dark){
      drawHeroBg(0,0,W,W);
      const g=c.createLinearGradient(0,0,0,W);
      if(m.posterTone==='light'){
        g.addColorStop(0,'rgba(245,242,234,.72)');g.addColorStop(.45,'rgba(245,242,234,.22)');g.addColorStop(1,'rgba(245,242,234,.95)');
      }else{
        g.addColorStop(0,'rgba(12,16,15,.72)');g.addColorStop(.45,'rgba(12,16,15,.22)');g.addColorStop(1,'rgba(12,16,15,.94)');
      }
      rect(0,0,W,W,g);
    }
    if(pass){c.strokeStyle=th.accent;c.lineWidth=3;c.strokeRect(24,24,W-48,W-48);}
    text('SPARROW / FILM PASSPORT',60,68,24,600,pass?th.accent:th.ink,mono,700);
    text(m.all?t('片单进度','COVERAGE'):t('影展总结','FESTIVAL'),1020,68,24,260,th.accent,sans,700,'right');
    rect(60,92,960,2,pass?th.accent:th.ink);
    text(m.p.name,60,176,62,960,th.ink,serif,900);
    text([m.city||m.p.city,m.p.period].filter(Boolean).join('  ·  '),60,224,26,960,th.muted);
    if(!dark&&f){
      film(f,60,264,348,522,12);
      const dur=Math.floor(st.mins/60)+'h '+num(st.mins%60)+'m';
      text(num(st.count),450,400,136,560,th.accent,serif,900);
      text(t('部电影  ·  ',' FILMS  ·  ')+dur,454,458,30,560,th.ink,sans,700);
      const topShow=(m.top&&m.top.length?m.top:m.films).slice(0,4);
      text(m.top?.length?t('我的最爱','MY FAVOURITES'):t('观影精选','HIGHLIGHTS'),454,522,22,560,th.accent,mono,700);
      topShow.forEach((it,i)=>text(num(i+1)+'  '+titleOf(m,it),454,572+i*54,30,560,th.ink,serif,700));
      if(pass)passportSeal(908,354,76);
    }else{
      const dur=Math.floor(st.mins/60)+'h '+num(st.mins%60)+'m';
      text(st.count+t(' 部电影',' FILMS')+'  ·  '+dur,60,720,48,740,th.accent,serif,900);
      if(f)text((m.top?.length?'NO.01  ':'')+titleOf(m,f),60,784,38,740,th.ink,serif,700);
    }
    rect(60,828,960,1,th.line);
    wrap(m.caption||((m.p.name||'')+' · '+t('麻雀观影护照','Sparrow Film Passport')),60,896,32,740,44,2,th.ink,serif,600);
    text('sparrowcinema.org',60,1012,24,600,th.muted,mono,600);
    drawQR(868,856,152);
    c.restore();
  }

  // Bespoke 9:16 vertical story (1080x1920) for IG Story / wallpaper
  function paintStory(cv,m){
    const SH=1920,c=cv.getContext('2d'),th=themeOf(m.style,m),d=makeDraw(c,th,m);
    const {t,rect,pill,text,wrap,drawHeroBg,passportSeal,film,drawQR}=d;
    const st=computeStats(m),f=m.films[0],dark=m.style==='poster',pass=m.style==='passport';
    c.save();rect(0,0,W,SH,th.paper);
    if(drawHeroBg(0,0,W,980)){
      const g=c.createLinearGradient(0,0,0,980);
      if(dark&&m.posterTone==='light'){
        g.addColorStop(0,'rgba(245,242,234,.7)');g.addColorStop(.45,'rgba(245,242,234,.14)');g.addColorStop(1,th.paper);
      }else{
        g.addColorStop(0,'rgba(12,16,15,.74)');g.addColorStop(.45,dark?'rgba(12,16,15,.15)':'rgba(12,16,15,.22)');g.addColorStop(1,th.paper);
      }
      rect(0,0,W,980,g);
    }
    if(pass){c.strokeStyle=th.accent;c.lineWidth=3;c.strokeRect(24,24,W-48,SH-48);passportSeal(912,236,84);}
    text('SPARROW   /   FILM PASSPORT',64,92,26,640,dark&&m.posterTone==='light'?th.ink:'#fff6e2',mono,700);
    text(m.all?t('片单进度','COVERAGE'):t('本届实看','DIARY'),1016,92,26,260,th.dark?th.accent:'#ffd685',sans,700,'right');
    text(m.p.name,64,772,78,950,th.ink,serif,900);
    text([m.city||m.p.city,m.p.period].filter(Boolean).join('   ·   '),64,838,30,950,th.muted);
    const k4=kpiList(st,m).slice(0,4);
    k4.forEach(([val,lbl],i)=>{
      const x=64+i*244;
      pill(x,888,226,150,16,th.card,th.line);
      text(val,x+20,970,48,186,i===0?th.accent:th.ink,serif,900);
      text(lbl,x+20,1014,22,186,th.muted,sans,600);
    });
    const list=(m.top&&m.top.length?m.top:m.films).slice(0,5);
    text(m.top?.length?t('私人最爱 TOP '+list.length,'MY TOP '+list.length):t('本届观影精选','FESTIVAL PICKS'),64,1104,26,950,th.accent,mono,700);
    list.forEach((it,i)=>{
      const y=1136+i*104;
      rect(64,y,952,1,th.line);
      text(num(i+1),64,y+66,36,64,th.accent,serif,900);
      film(it,138,y+12,56,82,5);
      text(titleOf(m,it),216,y+52,34,790,th.ink,serif,700);
      text([it.dir,it.year].filter(Boolean).join(' · '),216,y+86,22,790,th.muted);
    });
    if(m.caption)wrap('“'+m.caption+'”',64,1712,34,740,46,2,th.ink,serif,600);
    text('麻雀观影护照  ·  sparrowcinema.org',64,1856,24,680,th.muted,mono,600);
    drawQR(856,1704,160);
    c.restore();
  }

  // 1:1 and 9:16 photo sets: the cover keeps its bespoke card, other pages
  // are the 3:4 page fitted into the frame with a page-number margin.
  const FRAME={'1:1':[1080,1080],'9:16':[1080,1920],'3:4':[1080,1440]};
  function frameSize(fmt){return FRAME[fmt]||FRAME['3:4'];}
  function paintPage(cv,m,part,fmt,index,total){
    if(fmt==='1:1'&&(!part||part.type==='cover'))return part?paintSquare(cv,m):paint(cv,m,part);
    if(fmt==='9:16'&&(!part||part.type==='cover'))return part?paintStory(cv,m):paint(cv,m,part);
    if(fmt!=='1:1'&&fmt!=='9:16')return paint(cv,m,part);
    const [FW,FH]=FRAME[fmt],c=cv.getContext('2d'),th=themeOf(m.style,m),d=makeDraw(c,th,m);
    const {t,rect,text}=d,pass=m.style==='passport';
    const pageNo=num((index||0)+1)+' / '+num(total||1);
    c.save();rect(0,0,FW,FH,th.paper);
    if(fmt==='9:16'){
      // full width, 240px bands above and below
      text(m.p.name,64,128,40,700,th.ink,serif,900);
      text(pageNo,1016,128,34,240,th.accent,mono,700,'right');
      rect(64,170,952,2,pass?th.accent:th.ink);
      c.save();c.translate(0,240);paint(cv,m,part);c.restore();
      // page dots, so a swiped story set reads as one series
      const n=Math.min(total||1,24),gap=34,x0=FW/2-(n-1)*gap/2;
      for(let i=0;i<n;i++){c.beginPath();c.arc(x0+i*gap,1800,i===Math.min(index||0,n-1)?9:6,0,Math.PI*2);c.fillStyle=i===Math.min(index||0,n-1)?th.accent:th.line;c.fill();}
    }else{
      // 3:4 page scaled to 810x1080, centred, margins carry the page number
      const s=0.75,x=(FW-W*s)/2;
      c.save();c.translate(x,0);c.scale(s,s);paint(cv,m,part);c.restore();
      rect(x-1,0,1,FH,th.line);rect(x+W*s,0,1,FH,th.line);
      const side=(label,cx,rot,color,size,font,weight)=>{c.save();c.translate(cx,FH/2);c.rotate(rot);text(label,0,0,size,900,color,font,weight,'center');c.restore();};
      side(pageNo,x/2+12,-Math.PI/2,th.accent,34,mono,700);
      side('SPARROW  /  FILM PASSPORT',FW-x/2-10,Math.PI/2,th.muted,22,mono,600);
    }
    c.restore();
  }

  // Bespoke continuous editorial long image (NOT stitched 3:4 pages)
  function longPlan(m){
    const st=computeStats(m);
    const hidden=new Set(Array.isArray(m.deckHidden)?m.deckHidden:[]);
    const show=k=>!hidden.has(k);
    const heroH=m.style==='poster'?920:m.style==='passport'?760:m.style==='review'?430:680;
    const kpis=show('stats')?kpiList(st,m):[];
    const kpiRows=Math.ceil(kpis.length/3);
    const kpiH=kpiRows?110+kpiRows*182+20:0;
    const pickCards=show('closing')?PICK_FIELDS.filter(([k,,,type])=>type!=='text'&&m.picks?.[k]?.trim()):[];
    const hasMoment=show('closing')&&!!m.picks?.moment?.trim();
    const picksH=(pickCards.length||hasMoment)?(104+Math.ceil(pickCards.length/2)*168+(hasMoment?168:0)+24):0;
    const topFilms=show('top')&&m.top?m.top.slice(0,10):[];
    const topH=topFilms.length?(112+250+Math.max(0,topFilms.length-1)*126+24):0;
    const hasAnalysis=show('analysis')&&(st.topCountries.length||st.topSections.length||st.decades.length||st.keywords.length);
    const analysisH=hasAnalysis?(110+(st.topCountries.length||st.topSections.length?370:0)+(st.decades.length?230:0)+(st.keywords.length?124:0)+20):0;
    const wallFilms=show('list')?m.films:[];
    const wallCols=wallFilms.length<=6?3:wallFilms.length<=12?4:5;
    const wallGap=18,wallW=(952-(wallCols-1)*wallGap)/wallCols,wallImgH=Math.round(wallW*1.45),wallRowH=wallImgH+66;
    const wallRows=Math.ceil(wallFilms.length/wallCols);
    const wallH=wallFilms.length?(112+wallRows*wallRowH+24):0;
    const photos=show('photos')&&m.photos?m.photos.slice(0,9):[];
    const photoH=photos.length?(112+(photos.length===1?620:photos.length===2?460:photos.length===3?780:460+Math.ceil((photos.length-1)/2)*320)+24):0;
    const stamps=show('stamps')?st.stamps.slice(0,12):[];
    const stampH=stamps.length?(112+Math.ceil(stamps.length/4)*246+20):0;
    const footH=(m.caption?154:40)+246;
    const total=heroH+kpiH+picksH+topH+analysisH+wallH+photoH+stampH+footH;
    return {st,heroH,kpis,kpiH,pickCards,hasMoment,picksH,topFilms,topH,hasAnalysis,analysisH,wallFilms,wallCols,wallGap,wallW,wallImgH,wallRowH,wallH,photos,photoH,stamps,stampH,footH,total};
  }
  function longHeight(m){return m.films&&m.films.length?longPlan(m).total:1440;}

  function paintLong(cv,m){
    const plan=longPlan(m),HLong=plan.total;
    const c=cv.getContext('2d'),th=themeOf(m.style,m),d=makeDraw(c,th,m);
    const {t,rect,pill,text,wrap,image,drawHeroBg,passportSeal,film,drawQR,stars,stamp,tagBadge}=d;
    const {st}=plan,f0=m.films[0],dark=m.style==='poster',ticket=m.style==='ticket',review=m.style==='review',pass=m.style==='passport';
    const dur=Math.floor(st.mins/60)+'h '+num(st.mins%60)+'m';
    c.save();rect(0,0,W,HLong,th.paper);
    if(pass){c.strokeStyle=th.accent;c.lineWidth=3;c.strokeRect(24,24,W-48,HLong-48);}

    let y=0;
    // 1. Bespoke Hero Masthead
    if(dark){
      drawHeroBg(0,0,W,820);
      const g=c.createLinearGradient(0,0,0,820);
      if(m.posterTone==='light'){
        g.addColorStop(0,'rgba(245,242,234,.72)');g.addColorStop(.4,'rgba(245,242,234,.12)');g.addColorStop(1,th.paper);
      }else{
        g.addColorStop(0,'rgba(12,16,15,.72)');g.addColorStop(.4,'rgba(12,16,15,.1)');g.addColorStop(1,th.paper);
      }
      rect(0,0,W,820,g);
      text('SPARROW   /   FILM PASSPORT',64,74,24,600,m.posterTone==='light'?th.ink:'#fff5dd',mono,700);
      text(m.all?t('片单进度','COVERAGE'):t('影展年度档案','FESTIVAL ARCHIVE'),1016,74,24,300,th.accent,sans,700,'right');
      rect(64,100,952,2,m.posterTone==='light'?th.line:'rgba(255,245,221,.38)');
      text(m.p.name,64,650,82,950,th.ink,serif,900);
      text([m.city||m.p.city,m.p.period].filter(Boolean).join('   ·   '),64,714,30,950,th.muted);
      if(f0)text((m.top?.length?'NO. 01   /   ':'')+titleOf(m,f0),64,782,42,950,th.accent,serif,700);
      text(st.count+t(' 部电影',' FILMS')+'   ·   '+dur+(m.all?t('   ·   含别处观看','   ·   Incl. elsewhere'):''),64,846,30,950,th.ink,sans,600);
      y=plan.heroH;
    }else if(pass){
      const serial='SP-'+String(m.p.start||'2026').slice(0,4)+'-'+String(m.p.id||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
      text('SPARROW   /   COLLECTOR PASSPORT',64,74,24,640,th.accent,mono,700);
      text(m.all?t('片单进度','COVERAGE'):t('护照典藏版','COLLECTOR'),1016,74,24,260,th.accent,sans,700,'right');
      rect(64,102,952,2,th.accent);
      text(m.p.name,64,196,74,760,th.ink,serif,900);
      text([m.city||m.p.city,m.p.period].filter(Boolean).join('   ·   '),64,252,28,760,th.muted);
      pill(64,292,952,216,18,th.card,th.accent);
      if(m.holderPhoto){image(m.holderPhoto,92,320,160,160,false,80);}
      else{pill(92,320,160,160,80,th.paper,th.accent);text((m.holderName||'SP').slice(0,2).toUpperCase(),172,418,48,130,th.accent,serif,900,'center');}
      text(t('护照持有人','HOLDER')+'   ·   '+serial,280,356,22,460,th.accent,mono,700);
      text(m.holderName||t('麻雀影迷','Cinephile'),280,408,42,460,th.ink,serif,900);
      text(st.count+t(' 部电影 · ',' films · ')+dur+(st.days?' · '+st.days+t(' 天','d'):''),280,456,26,460,th.muted);
      passportSeal(888,400,88);
      if(f0){
        pill(64,536,952,188,16,th.card,th.line);
        film(f0,88,556,100,148,6);
        text(t('典藏票根 · 本届首选','COLLECTOR STUB · TOP PICK'),214,598,22,760,th.accent,mono,700);
        text(titleOf(m,f0),214,650,42,760,th.ink,serif,900);
        text([f0.dir,f0.year].filter(Boolean).join(' · '),214,694,24,760,th.muted);
      }
      y=plan.heroH;
    }else if(review){
      text('SPARROW   /   FESTIVAL DATA REVIEW',64,74,24,640,th.accent,mono,700);
      text(m.all?t('片单进度','COVERAGE'):t('本届实看','DIARY'),1016,74,24,260,th.muted,mono,700,'right');
      rect(64,102,952,3,th.ink);
      text(m.p.name,64,206,76,950,th.ink,serif,900);
      text([m.city||m.p.city,m.p.period].filter(Boolean).join('   ·   '),64,262,28,950,th.muted);
      pill(64,300,952,96,16,th.card,th.line);
      text(t('本届观影 ','WATCHED ')+st.count+t(' 部',' FILMS'),96,360,36,440,th.accent,serif,900);
      text(dur+(m.all?t(' · 片单进度 ',' · Coverage ')+(100*st.count/Math.max(1,m.total)).toFixed(1)+'%':''),984,358,28,460,th.ink,mono,700,'right');
      y=plan.heroH;
    }else{
      text('SPARROW   /   FILM PASSPORT',64,74,24,600,th.ink,mono,700);
      text(m.all?t('片单进度','COVERAGE'):t('本届实看','FESTIVAL DIARY'),1016,74,24,260,th.accent,sans,700,'right');
      rect(64,100,952,3,th.ink);
      if(!ticket)rect(64,108,952,1,th.ink);
      text(m.p.name,64,202,74,950,th.ink,serif,900);
      text([m.city||m.p.city,m.p.period].filter(Boolean).join('   /   '),64,256,28,950,th.muted);
      if(ticket){
        for(let i=0;i<W;i+=36){rect(i,288,20,3,th.accent);rect(i,640,20,3,th.accent);}
        for(let py=320;py<626;py+=40){rect(32,py,16,22,th.accent);rect(1032,py,16,22,th.accent);}
      }
      const lx=ticket?84:64;
      if(f0)film(f0,lx,316,204,306,8);
      text(m.top?.length?t('我的首选 · NO.01','MY NO.01'):t('封面影片','FEATURED FILM'),lx+236,360,24,420,th.accent,mono,700);
      if(f0){
        text(titleOf(m,f0),lx+236,422,48,460,th.ink,serif,900);
        text([f0.dir,f0.year].filter(Boolean).join(' · '),lx+236,474,26,460,th.muted);
      }
      text(num(st.count),lx+236,594,110,200,th.accent,serif,900);
      text(t('部电影','FILMS'),lx+412,544,28,240,th.ink,sans,700);
      text(dur,lx+412,590,34,300,th.ink,mono,700);
      y=plan.heroH;
    }

    let secNo=0;
    const secHead=(zh,en)=>{
      secNo++;
      rect(64,y,952,1,th.line);
      text(num(secNo)+'  /  '+en.toUpperCase(),64,y+44,22,480,th.accent,mono,700);
      text(t(zh,en),64,y+90,42,940,th.ink,serif,900);
      y+=112;
    };

    // 2. KPI Dashboard Grid
    if(plan.kpiH){
      secHead('本届观影数据','Festival Overview');
      plan.kpis.forEach(([val,lbl],i)=>{
        const col=i%3,row=Math.floor(i/3),x=64+col*326,ky=y+row*182;
        pill(x,ky,302,160,16,th.card,th.line);
        text(val,x+24,ky+88,54,254,i===0?th.accent:th.ink,serif,900);
        text(lbl,x+24,ky+134,24,254,th.muted,sans,600);
      });
      y+=Math.ceil(plan.kpis.length/3)*182+18;
    }

    // 3. 6 Free-form Highlights
    if(plan.picksH){
      secHead('影展之最','Festival Highlights');
      plan.pickCards.forEach(([k,zh,en],i)=>{
        const col=i%2,row=Math.floor(i/2),x=64+col*488,py=y+row*168;
        const resolved=resolvePick(m,k,m.picks[k]);
        pill(x,py,464,148,16,th.card,th.line);
        if(resolved?.film)film(resolved.film,x+16,py+16,78,116,6);
        const tx=resolved?.film?x+112:x+24,tw=resolved?.film?332:416;
        text(t(zh,en),tx,py+46,22,tw,th.accent,mono,700);
        text(resolved?.text||m.picks[k],tx,py+92,32,tw,th.ink,serif,900);
        if(resolved?.sub)text(resolved.sub,tx,py+126,20,tw,th.muted);
      });
      y+=Math.ceil(plan.pickCards.length/2)*168;
      if(plan.hasMoment){
        pill(64,y,952,148,16,th.card,th.line);
        text(t('最难忘的一个瞬间','UNFORGETTABLE MOMENT'),90,y+40,22,890,th.accent,mono,700);
        wrap(m.picks.moment,90,y+84,30,890,40,2,th.ink,serif,600);
        y+=168;
      }
      y+=16;
    }

    // 4. Ranked TOP Spotlight
    if(plan.topH){
      secHead('私人最爱榜','My Favourites');
      const first=plan.topFilms[0];
      pill(64,y,952,232,18,th.card,th.accent);
      film(first,88,y+20,128,192,8);
      text('NO. 01   /   '+t('本届最爱','TOP PICK'),244,y+62,24,740,th.accent,mono,700);
      text(titleOf(m,first),244,y+122,48,740,th.ink,serif,900);
      text([first.dir,first.year,first.min?first.min+' min':''].filter(Boolean).join(' · '),244,y+168,26,740,th.muted);
      const r0=Number(m.watched?.[first.id]?.r)||0;
      if(r0>0)stars(r0,244,y+208,22);
      y+=250;
      plan.topFilms.slice(1).forEach((it,i)=>{
        rect(64,y,952,1,th.line);
        text(num(i+2),64,y+74,40,66,th.accent,serif,900);
        film(it,140,y+14,66,98,6);
        text(titleOf(m,it),228,y+58,34,620,th.ink,serif,700);
        text([it.dir,it.year].filter(Boolean).join(' · '),228,y+96,24,620,th.muted);
        const sc=Number(m.watched?.[it.id]?.r)||0;
        if(sc>0)text('★ '+sc.toFixed(1),1016,y+72,30,140,th.accent,mono,700,'right');
        y+=126;
      });
      y+=24;
    }

    // 5. Data Insights
    if(plan.analysisH){
      secHead('国家、单元与口味','Data Insights');
      if(st.topCountries.length||st.topSections.length){
        const drawBars=(title,rows,x,by,w)=>{
          text(title,x,by,24,w,th.accent,mono,700);
          const mx=Math.max(1,...rows.map(r=>r[1]));
          rows.forEach(([k,v],i)=>{
            const ry=by+42+i*62;
            text(k,x,ry,24,w-64,th.ink,sans,600);
            text(String(v),x+w,ry,24,56,th.accent,mono,700,'right');
            pill(x,ry+12,w,14,7,th.card);
            pill(x,ry+12,Math.max(20,Math.round(w*v/mx)),14,7,th.accent);
          });
        };
        if(st.topCountries.length)drawBars(t('国家及地区 TOP 5','TOP COUNTRIES'),st.topCountries,64,y+16,446);
        if(st.topSections.length)drawBars(t('影展单元分布','SECTIONS'),st.topSections,570,y+16,446);
        else if(st.topDirectors.length)drawBars(t('涉及导演 TOP 5','DIRECTORS'),st.topDirectors,570,y+16,446);
        y+=370;
      }
      if(st.decades.length){
        text(t('影片年代分布','DECADES'),64,y+16,24,950,th.accent,mono,700);
        const mx=Math.max(1,...st.decades.map(r=>r[1]));
        const bw=Math.floor((952-(st.decades.length-1)*16)/st.decades.length);
        st.decades.forEach(([dec,v],i)=>{
          const bx=64+i*(bw+16),bh=Math.max(22,Math.round(112*v/mx));
          pill(bx,y+46+(112-bh),bw,bh,8,th.accent);
          text(String(v),bx+bw/2,y+46+(112-bh)-10,22,bw,th.ink,mono,700,'center');
          text(dec,bx+bw/2,y+188,22,bw,th.muted,mono,600,'center');
        });
        y+=230;
      }
      if(st.keywords.length){
        text(t('本届观影关键词','FESTIVAL KEYWORDS'),64,y+16,24,950,th.accent,mono,700);
        let kx=64;
        for(const kw of st.keywords){
          const kwW=Math.min(200,kw.length*28+40);
          if(kx+kwW>1016)break;
          pill(kx,y+38,kwW,50,25,th.card,th.accent);
          text(kw,kx+kwW/2,y+71,24,kwW-16,th.accent,sans,700,'center');
          kx+=kwW+14;
        }
        y+=124;
      }
      y+=18;
    }

    // 6. Flowing Film Poster Contact Sheet
    if(plan.wallH){
      secHead('全部影片海报墙','Film Index');
      plan.wallFilms.forEach((it,i)=>{
        const col=i%plan.wallCols,row=Math.floor(i/plan.wallCols);
        const x=64+col*(plan.wallW+plan.wallGap),fy=y+row*plan.wallRowH;
        film(it,x,fy,plan.wallW,plan.wallImgH,8);
        pill(x+8,fy+8,42,30,8,'rgba(14,18,17,.74)');
        text(num(i+1),x+29,fy+30,18,38,'#fff5dd',mono,700,'center');
        text(titleOf(m,it),x,fy+plan.wallImgH+30,plan.wallCols>=5?21:24,plan.wallW,th.ink,sans,600);
        const sc=Number(m.watched?.[it.id]?.r)||0;
        if(sc>0)text('★ '+sc.toFixed(1),x,fy+plan.wallImgH+54,19,plan.wallW,th.accent,mono,700);
      });
      y+=Math.ceil(plan.wallFilms.length/plan.wallCols)*plan.wallRowH+24;
    }

    // 7. Editorial Photo Journal Collage
    if(plan.photoH){
      secHead('我的影展瞬间','Photo Journal');
      const a=plan.photos;
      const drawPhoto=(p,x,y0,w,h)=>{image(photoImg(p),x,y0,w,h,false,12);tagBadge(photoTag(p),x+14,y0+14);};
      if(a.length===1){drawPhoto(a[0],64,y,952,600);y+=620;}
      else if(a.length===2){a.forEach((p,i)=>drawPhoto(p,64+i*486,y,466,440));y+=460;}
      else if(a.length===3){drawPhoto(a[0],64,y,952,440);a.slice(1).forEach((p,i)=>drawPhoto(p,64+i*486,y+460,466,300));y+=780;}
      else{
        drawPhoto(a[0],64,y,952,440);y+=460;
        a.slice(1).forEach((p,i)=>{
          const col=i%2,row=Math.floor(i/2);
          drawPhoto(p,64+col*486,y+row*320,466,300);
        });
        y+=Math.ceil((a.length-1)/2)*320;
      }
      y+=24;
    }

    // 8. Collector Stamps Ribbon
    if(plan.stampH){
      secHead('典藏印章','Passport Stamps');
      plan.stamps.forEach((it,i)=>{
        const col=i%4,row=Math.floor(i/4);
        stamp(it,176+col*242,y+118+row*246,214);
      });
      y+=Math.ceil(plan.stamps.length/4)*246+20;
    }

    // 9. Closing Quote & Brand Footer
    rect(64,y,952,2,th.ink);y+=36;
    if(m.caption){
      text('“',64,y+52,64,70,th.accent,serif,900);
      wrap(m.caption,116,y+44,36,880,48,2,th.ink,serif,700);
      y+=118;
    }
    text('麻雀观影护照',64,y+64,40,680,th.ink,serif,900);
    text('SPARROW FILM PASSPORT   ·   sparrowcinema.org',64,y+108,24,720,th.muted,mono,600);
    text(m.p.name+'   ·   VOL. '+String(m.p.start||'').slice(0,4),64,y+152,24,720,th.accent,sans,600);
    drawQR(848,y+12,168);
    c.restore();
  }

  // Store JPEGs as-is in a ZIP. No server, dependency or re-compression.
  const table=Array.from({length:256},(_,x)=>{for(let i=0;i<8;i++)x=(x>>>1)^((x&1)?0xedb88320:0);return x;});
  function zip(images){
    const local=[],central=[];let offset=0,size=0;
    const u16=x=>[x&255,(x>>>8)&255],u32=x=>[...u16(x),...u16(x>>>16)];
    images.forEach((bytes,i)=>{
      const name=Array.from(String(i+1).padStart(3,'0')+'.jpg',c=>c.charCodeAt(0));
      let crc=-1;for(const b of bytes)crc=(crc>>>8)^table[(crc^b)&255];
      const info=[...u16(20),0,0,0,0,0,0,33,0,...u32(~crc),...u32(bytes.length),...u32(bytes.length),...u16(name.length),0,0];
      const header=new Uint8Array([80,75,3,4,...info,...name]);
      const row=new Uint8Array([80,75,1,2,20,0,...info,...Array(10).fill(0),...u32(offset),...name]);
      local.push(header,bytes);central.push(row);size+=row.length;offset+=header.length+bytes.length;
    });
    const n=u16(images.length);
    return new Blob([...local,...central,new Uint8Array([80,75,5,6,0,0,0,0,...n,...n,...u32(size),...u32(offset),0,0])],{type:'application/zip'});
  }
  async function output(m,parts,kind,fmt='3:4',start=0){
    const cv=document.createElement('canvas');
    const encode=c=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Canvas limit')),'image/jpeg',.94));
    if(kind==='square'){
      cv.width=W;cv.height=W;paintSquare(cv,m);return encode(cv);
    }
    if(kind==='story'){
      cv.width=W;cv.height=1920;paintStory(cv,m);return encode(cv);
    }
    if(kind==='long'){
      const rawH=longHeight(m);
      const scale=rawH>12000?12000/rawH:1;
      cv.width=Math.round(W*scale);cv.height=Math.round(rawH*scale);
      const ctx=cv.getContext('2d');
      ctx.save();if(scale!==1)ctx.scale(scale,scale);
      paintLong(cv,m);ctx.restore();
      return encode(cv);
    }
    const [FW,FH]=frameSize(fmt);
    cv.width=FW;cv.height=FH;
    const images=[],total=pages(m).length;
    for(let i=0;i<parts.length;i++){
      const part=parts[i];
      paintPage(cv,m,part,fmt,start+i,total);
      if(kind==='single')return encode(cv);
      images.push(new Uint8Array(await (await encode(cv)).arrayBuffer()));
    }
    return zip(images);
  }
  return {pages,paint,paintPage,frameSize,paintLong,paintSquare,paintStory,longHeight,computeStats,extractAccent,output,zip,deckOrderOf,routeArt,routeCard,ROUTE_PAPER,DECK_ITEMS,DECK_DEFAULT,DECK_HIDDEN_DEFAULT,PHOTO_TAGS,PICK_FIELDS,THEMES,W,H};
})();
