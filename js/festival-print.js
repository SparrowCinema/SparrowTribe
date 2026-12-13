/* 影展总结画布（网站）：核心绘图在 shared/festival-print.js（与小程序共用，2026-12-13 起不再两份手工维护），
   这里只加网站专用的导出：组图打包 ZIP、单张 JPEG。 */
const FestivalPrint=(()=>{
  const P=SparrowFestivalPrint,{W,pages,paintPage,frameSize,paintLong,paintSquare,paintStory,longHeight}=P;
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
  return {...P,output,zip};
})();
