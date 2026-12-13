// Fixed 3:4 pages keep the live preview, JPEG and carousel in sync.
const FestivalPrint=(()=>{
  const W=1080,H=1440,serif='"Noto Serif SC","Songti SC",serif',sans='"PingFang SC",sans-serif';
  function pages(m){
    if(!m.films.length)return [];
    const pages=[{type:'cover',films:m.films.slice(0,1)}];
    const batch=(type,rows,n)=>{for(let i=0;i<rows.length;i+=n)pages.push({type,offset:i,films:rows.slice(i,i+n)});};
    batch('top',m.top,5);
    batch('list',m.films,9);
    for(let i=0;i<m.photos.length;i+=3)pages.push({type:'photos',photos:m.photos.slice(i,i+3)});
    return pages;
  }
  function paint(cv,m,part){
    const c=cv.getContext('2d'), dark=m.style==='poster',ticket=m.style==='ticket';
    const paper=dark?'#141918':ticket?'#671b2a':'#f7f1e3', ink=dark||ticket?'#fff5dd':'#173e35',accent=dark?'#d1ed91':ticket?'#ffd38c':'#a0392d';
    const t=(zh,en)=>m.en?en:zh;
    const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
    function text(s,x,y,size,max=940,color=ink,font=sans,weight=600){
      c.fillStyle=color;c.font=weight+' '+size+'px '+font;
      let str=String(s||'');
      while(size>26&&c.measureText(str).width>max){size-=2;c.font=weight+' '+size+'px '+font;}
      if(c.measureText(str).width>max){
        const a=[...str];while(a.length&&c.measureText(a.join('')+'…').width>max)a.pop();str=a.join('')+'…';
      }
      c.fillText(str,x,y,max);
    }
    function image(im,x,y,w,h,fit=false){
      if(!im)return;
      const k=(fit?Math.min:Math.max)(w/im.width,h/im.height),iw=im.width*k,ih=im.height*k;
      c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.drawImage(im,x+(w-iw)/2,y+(h-ih)/2,iw,ih);c.restore();
    }
    function film(f,x,y,w,h){
      const im=m.cache.get(f.id);
      if(im)image(im,x,y,w,h);
      else{rect(x,y,w,h,accent);text(f.cn,x+14,y+h/2,34,w-28,paper,serif);}
    }
    const title=f=>[m.p.filmTitles?.[f.id]||f.cn,editionOf(f)].filter(Boolean).join(' · ');
    const num=n=>String(n).padStart(2,'0');
    c.save();rect(0,0,W,H,paper);
    if(!part){
      text(t('选一部电影，开始排版','Choose a film to begin'),68,680,62,940,ink,serif);
      text(t('在别处看过？切换到「片单进度」','Seen elsewhere? Choose Coverage.'),68,764,36);
      c.restore();return;
    }
    const f=part.films?.[0],n=m.films.length;
    if(part.type==='cover'&&dark){
      image(m.cache.get(f.id),0,0,W,1090);
      const g=c.createLinearGradient(0,0,0,1090);
      g.addColorStop(0,'rgba(0,0,0,.78)');g.addColorStop(.35,'rgba(0,0,0,.04)');g.addColorStop(1,paper);
      rect(0,0,W,1090,g);
    }
    text('SPARROW   /   FILM PASSPORT',64,76,26,535,ink,'monospace');
    text(m.all?t('片单进度','COVERAGE'):t('本届实看','FESTIVAL DIARY'),780,76,26,238,ink);
    rect(64,107,952,2,ink);
    if(part.type==='cover'){
      const mins=m.films.reduce((s,f)=>s+(Number(f.min)||0),0);
      if(!dark){
        text(m.p.name,64,225,78,950,ink,serif,900);
        text([m.p.city,m.p.period].filter(Boolean).join('   /   '),66,282,29);
        if(ticket){
          for(let i=0;i<W;i+=38){rect(i,315,23,3,accent);rect(i,1010,23,3,accent);}
          for(let y=358;y<990;y+=45){rect(40,y,18,26,accent);rect(1022,y,18,26,accent);}
        }
        const left=ticket?90:64;
        film(f,left,348,418,626);
        text(m.top.length?t('我的首选','MY NO. 01'):t('封面电影','COVER FILM'),552,421,30,430,accent);
        text(title(f),552,533,64,438,ink,serif,900);
        text(f.en!==f.cn?f.en:'',552,598,30,430);
        text([f.dir,f.year].filter(Boolean).join(' · '),552,665,28,430);
        text(num(n),542,874,162,436,accent,serif,900);
        text(t('部电影','FILMS'),556,940,32,420);
      }else{
        text(m.p.name,64,804,76,948,ink,serif,900);
        text((m.top.length?'NO. 01   /   ':'')+title(f),64,908,56,940,accent,serif);
        text([m.p.city,m.p.period].filter(Boolean).join('   /   '),64,975,30);
      }
      if(m.qr){
        const size=m.qr.length,cell=Math.floor(174/(size+8)),side=(size+8)*cell;
        rect(1016-side,1038,side,side,'#ffffff');
        m.qr.forEach((row,i)=>row.forEach((v,j)=>{
          if(v)rect(1016-side+(4+j)*cell,1038+(4+i)*cell,cell,cell,'#171717');
        }));
      }
      const unknown=m.films.some(f=>!Number(f.min));
      const duration=Math.floor(mins/60)+'h '+num(mins%60)+'m';
      const headline=m.all?t('已看 '+n+' / '+m.total+' 部　'+(100*n/m.total).toFixed(1)+'%','Seen '+n+' / '+m.total):t('本届看了 '+n+' 部电影',n+' films at the festival');
      if(dark||m.all){
        text(headline,64,1112,53,736,ink,serif);
        text((unknown?t('已知片长合计 ','Known runtimes '):'')+duration+(m.all?t('   ·   含别处观看','   ·   Includes other screenings'):''),66,1170,32,736,accent);
      }else{
        text(duration,64,1124,80,736,ink,serif);
        text(unknown?t('仅统计已知片长','Known runtimes only'):t('片长合计 · 不含映后交流','Total runtime · Excludes Q&As'),66,1176,30,736,accent);
      }
      const chars=[...m.caption];
      [0,24].forEach((i,j)=>text(chars.slice(i,i+24).join(''),64,1252+47*j,36,940,ink,serif));
    }else{
      const top=part.type==='top';
      text(part.type==='photos'?t('影展瞬间','Photo journal'):top?t('我的最爱','My favourites'):t('我的片单','Film index'),64,213,67,930,ink,serif,900);
      text(m.p.name,65,270,31);
      if(part.type==='photos'){
        const a=part.photos;
        if(a.length===1)image(a[0],64,310,952,980,true);
        else if(a.length===2)a.forEach((im,i)=>image(im,64+i*486,310,466,980,true));
        else{image(a[0],64,305,952,506,true);a.slice(1).forEach((im,i)=>image(im,64+i*486,832,466,478,true));}
      }else part.films.forEach((f,i)=>{
        const k=part.offset+i+1;
        if(!top&&part.films.length<=3){
          const y=310+i*337;
          film(f,64,y,202,303);
          text(num(k)+'   /   '+(f.year||''),300,y+62,28,698,accent);
          text(title(f),300,y+140,48,705,ink,serif);
          text(f.en===f.cn?'':f.en,300,y+198,30,697);
          text([f.dir,f.min?f.min+' min':''].filter(Boolean).join(' · '),300,y+262,28,697);
        }else if(top){
          const roomy=part.films.length<=3;
          const y=308+i*(roomy?334:204);
          if(roomy){
            rect(64,y,952,1,accent);text(num(k),65,y+166,55,105,accent,serif);
            film(f,180,y+19,190,285);text(title(f),408,y+126,48,606,ink,serif);
            text(f.en===f.cn?'':f.en,408,y+183,28,600);
            text([f.dir,f.year].filter(Boolean).join(' · '),408,y+238,28,600);
            return;
          }
          rect(64,y,952,1,accent);text(num(k),65,y+112,50,100,accent,serif);
          film(f,180,y+12,118,176);text(title(f),332,y+87,44,680,ink,serif);
          text([f.dir,f.year].filter(Boolean).join(' · '),332,y+142,28,676);
        }else{
          const x=64+i%3*324,y=303+Math.floor(i/3)*344;
          film(f,x,y,302,266);text(num(k)+'  '+title(f),x,y+307,28,301);
        }
      });
    }
    rect(64,1340,952,2,ink);
    text('麻雀观影护照    /    sparrowcinema.org',64,1396,25,680);
    text('VOL. '+String(m.p.start||'').slice(0,4),804,1396,25,205,accent,'monospace');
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
  async function output(m,parts,kind){
    const cv=document.createElement('canvas');cv.width=W;cv.height=H;
    const encode=c=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Canvas limit')),'image/jpeg',.94));
    const images=[],strip=kind==='long'?document.createElement('canvas'):null;
    if(strip){strip.width=W;strip.height=H*parts.length;}
    for(const [i,part] of parts.entries()){
      paint(cv,m,part);
      if(strip)strip.getContext('2d').drawImage(cv,0,i*H);
      else if(kind==='single')return encode(cv);
      else images.push(new Uint8Array(await (await encode(cv)).arrayBuffer()));
    }
    return strip?encode(strip):zip(images);
  }
  return {pages,paint,output,zip};
})();
