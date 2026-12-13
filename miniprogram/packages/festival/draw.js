const U=require('../../utils/util.js');
const Print=require('./print.js');
const SM=require('../../utils/share-make.js');
function canvas(page,selector){
  return new Promise((resolve,reject)=>wx.createSelectorQuery().in(page).select(selector).fields({node:true}).exec(r=>{
    const node=r&&r[0]&&r[0].node;
    if(node)resolve(node);else reject(Error('canvas'));
  }));
}
function image(node,src){
  if(!src)return Promise.resolve(null);
  return new Promise(resolve=>{
    const im=node.createImage();
    const timeout=setTimeout(()=>done(null),10000);
    function done(value){clearTimeout(timeout);resolve(value);}
    im.onload=()=>done(im);im.onerror=()=>done(null);im.src=src;
  });
}
function temp(node){
  return new Promise((resolve,reject)=>wx.canvasToTempFilePath({canvas:node,fileType:'jpg',quality:0.95,
    width:node.width,height:node.height,destWidth:node.width,destHeight:node.height,
    success:r=>resolve(r.tempFilePath),fail:reject}));
}
function startCode(page){
  page.code=Promise.race([SM.pageCode('pages/programme/programme',page.p.id.slice(0,32)),
    new Promise(resolve=>setTimeout(()=>resolve(null),8000))]).then(src=>src||'/images/brand/miniprogram-code.jpg');
}
async function loadCode(page,load,preview){
  if(!page.code)startCode(page);
  if(preview){
    if(!page.waiting){
      page.waiting=true;
      page.code.then(path=>{page.path=path;if(!page.dead)page.preview();});
    }
    return page.path?load(page.path):null;
  }
  return load(await page.code);
}
async function paint(page,node,m,part,preview,format,index,total){
  const fmt=format||'3:4';
  const cache=new Map(),failures=[];
  async function load(src){
    if(!preview)return image(node,src);
    if(!page.cache.has(src)){
      if(page.cache.size>=32)page.cache.delete(page.cache.keys().next().value);
      page.cache.set(src,image(node,src));
    }
    return page.cache.get(src);
  }
  const needCode=fmt==='long'||!part||part.type==='cover'||part.type==='closing';
  const code=needCode?await loadCode(page,load,preview):null;
  const holderPhoto=m.style==='passport'&&m.holderPhotoSrc?await load(m.holderPhotoSrc):null;
  const needCoverPhotos=m.style==='poster'&&(m.coverSource==='photo'||m.coverSource==='collage');
  const rawPhotos=(fmt==='long'||needCoverPhotos)?(m.photos||[]):((part&&part.photos)||[]);
  const photos=await Promise.all(rawPhotos.map(async item=>{
    const src=typeof item==='string'?item:item.src;
    const tag=typeof item==='string'?'':(item.tag||'');
    const img=await load(src);
    return img?{img,tag}:null;
  }));
  if(photos.some(x=>!x))throw Error('photo');
  const pickPool=Print.PICK_FIELDS.filter(([,,,t])=>t==='film').map(([k])=>(m.allFilms||m.films||[]).find(f=>f.id===m.picks?.[k])).filter(Boolean);
  const coverExtra=needCoverPhotos?(m.films||[]).slice(0,4):[];
  const squareCover=(fmt==='1:1'||fmt==='9:16')&&(!part||part.type==='cover');
  const filmList=fmt==='long'?[...(m.films||[]),...pickPool]:squareCover?(m.films||[]).slice(0,6):[...((part&&part.films)||[]),...coverExtra];
  const unique=new Map(filmList.map(f=>[f.id,f]));
  await Promise.all([...unique.values()].map(async f=>{
    const im=await load(U.thumb(f))||await load(U.poster(f));
    if(im)cache.set(f.id,im);else failures.push(f.id);
  }));
  if(page.dead||preview&&m.seq!==page.seq)return [];
  let cw=1080,ch=1440,scale=1;
  if(fmt==='1:1'){
    cw=preview?540:1080;ch=cw;scale=cw/1080;
  }else if(fmt==='9:16'){
    cw=preview?405:1080;ch=Math.round(cw*16/9);scale=cw/1080;
  }else if(fmt==='long'){
    const rawH=Print.longHeight(m);
    const maxH=preview?2400:7800;
    scale=Math.min(preview?0.45:1,maxH/rawH);
    cw=Math.round(1080*scale);ch=Math.round(rawH*scale);
  }else{
    cw=preview?540:1080;ch=Math.round(cw*4/3);scale=cw/1080;
  }
  node.width=cw;node.height=ch;
  // 长图预览框固定 680rpx 高：按长图真实比例收窄宽度，不然画面会被纵向压扁（导出的图不受影响）
  if(preview&&page.node===node){
    const longStyle=fmt==='long'?'width:'+Math.min(420,Math.round(680*cw/ch))+'rpx':'';
    if(page.data.longStyle!==longStyle)page.setData({longStyle});
  }
  const c=node.getContext('2d');
  c.save();
  try{
    c.scale(scale,scale);
    const fullM={...m,cache,code,holderPhoto,photos};
    if(fmt==='long')Print.paintLong(node,fullM);
    else if(!part&&fmt==='1:1')Print.paintSquare(node,fullM);
    else if(!part&&fmt==='9:16')Print.paintStory(node,fullM);
    else Print.paintPage(node,fullM,{...part,photos},fmt,index||0,total||1);
  }finally{c.restore();}
  return failures;
}
async function files(page,mode,format){
  const node=await canvas(page,'#output');
  const m=page.model(),parts=Print.pages(m),urls=[],missing=new Set();
  try{
    if(mode==='long'||mode==='square'||mode==='story'){
      const fmt=mode==='square'?'1:1':mode==='story'?'9:16':'long';
      const absent=await paint(page,node,m,null,false,fmt);
      absent.forEach(id=>missing.add(id));
      urls.push(await temp(node));
      return {urls,missing:missing.size};
    }
    const fmt=format==='1:1'||format==='9:16'?format:'3:4';
    const start=mode==='single'?Math.max(0,Math.min(page.data.pos,parts.length-1)):0;
    const list=mode==='single'?[parts[start]]:parts;
    for(let i=0;i<list.length;i++){
      if(page.dead)throw Error('closed');
      const absent=await paint(page,node,m,list[i],false,fmt,start+i,parts.length);
      absent.forEach(id=>missing.add(id));
      urls.push(await temp(node));
    }
    return {urls,missing:missing.size};
  }finally{node.width=1;node.height=1;}
}
module.exports={paint,canvas,files};
