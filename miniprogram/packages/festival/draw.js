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
async function paint(page,node,m,part,row,count,preview){
  const cache=new Map();
  const failures=[];
  async function load(src){
    if(!preview)return image(node,src);
    if(!page.cache.has(src)){
      if(page.cache.size>=24)page.cache.delete(page.cache.keys().next().value);
      page.cache.set(src,image(node,src));
    }
    return page.cache.get(src);
  }
  let code=null;
  if(part.type==='cover'){
    if(!page.code)startCode(page);
    if(preview){
      if(!page.waiting){
        page.waiting=true;
        page.code.then(path=>{page.path=path;if(!page.dead)page.preview();});
      }
      if(page.path)code=await load(page.path);
    }else code=await load(await page.code);
  }
  const photos=await Promise.all((part.photos||[]).map(load));
  if(photos.some(im=>!im))throw Error('photo');
  await Promise.all((part.films||[]).map(async f=>{
    const im=await load(U.thumb(f))||await load(U.poster(f));
    if(im)cache.set(f.id,im);else failures.push(f.id);
  }));
  if(page.dead||preview&&m.seq!==page.seq)return [];
  if(!row){
    node.width=preview?540:count===1?1080:Math.min(1080,Math.floor(8100/count/4)*3);
    node.height=node.width*4/3*count;
  }
  const c=node.getContext('2d');
  c.save();
  try{
    c.scale(node.width/1080,node.width/1080);c.translate(0,row*1440);
    c.beginPath();c.rect(0,0,1080,1440);c.clip();
    Print.paint(node,{...m,cache,code},{...part,photos});
  }finally{c.restore();}
  return failures;
}
async function files(page,mode){
  const node=await canvas(page,'#output');
  const m=page.model(),parts=Print.pages(m),long=mode==='long',urls=[],missing=new Set();
  const list=mode==='single'?[parts[page.data.pos]]:parts;
  try{
    for(let i=0;i<list.length;i++){
      if(page.dead)throw Error('closed');
      const absent=await paint(page,node,m,list[i],long?i:0,long?list.length:1,false);
      absent.forEach(id=>missing.add(id));
      if(!long||i===list.length-1)urls.push(await temp(node));
    }
    return {urls,missing:missing.size};
  }finally{node.width=1;node.height=1;}
}
module.exports={paint,canvas,files};
