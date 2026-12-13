// Per-user, per-edition snapshot. No images, watched history or caller-supplied identity.
const crypto=require('crypto');
// 页面类型只查格式（2026-12-13）：以前写死了一份列表，漏了后加的 footprint（影展足迹），备份时足迹页的隐藏和排序会丢。
// 具体取值由小程序 packages/festival/model.js 的 clean 按当前版本的 DECK_DEFAULT 再过滤；没写顺序时客户端用默认顺序。
const DECK_WORD=/^[a-z][a-zA-Z]{1,30}$/;
const PICKS=['favDir','surprise','recommend','disappoint','missed','moment'];
const TYPES=['official','extended','tour','market','press','masterclass','forum','other'];
function sanitize(value){
  if(!value||typeof value!=='object')throw Error('journal');
  const ids=a=>{
    if(!Array.isArray(a)||a.length>3000||!a.every(id=>typeof id==='string'&&/^[\w-]{1,100}$/.test(id)))throw Error('films');
    return [...new Set(a)];
  };
  const here=ids(value.here),selected=new Set(here);
  const string=(k,n)=>typeof value[k]==='string'?value[k].slice(0,n):'';
  const picks={};
  if(value.picks&&typeof value.picks==='object'){
    for(const k of PICKS)if(typeof value.picks[k]==='string'&&value.picks[k].trim())picks[k]=value.picks[k].trim().slice(0,80);
  }
  const typeSet=new Set(TYPES),deckOk=k=>typeof k==='string'&&DECK_WORD.test(k);
  const deckOrder=Array.isArray(value.deckOrder)?[...new Set(value.deckOrder.filter(deckOk).slice(0,40))]:[];
  const deckHidden=Array.isArray(value.deckHidden)?[...new Set(value.deckHidden.filter(deckOk).slice(0,40))]:[];
  const includeTypes=Array.isArray(value.includeTypes)?[...new Set(value.includeTypes.filter(k=>typeSet.has(k)))]:[];
  return {here,elsewhere:ids(value.elsewhere).filter(id=>!selected.has(id)),
    top:ids(value.top).filter(id=>selected.has(id)).slice(0,10),
    city:string('city',80),caption:string('caption',48),
    style:['passport','paper','poster','ticket','review'].includes(value.style)?value.style:'paper',
    scope:value.scope==='all'?'all':'here',
    posterTone:value.posterTone==='light'?'light':'dark',
    coverSource:['poster','photo','collage'].includes(value.coverSource)?value.coverSource:'poster',
    coverFocus:['top','center','bottom'].includes(value.coverFocus)?value.coverFocus:'center',
    includeTypes:includeTypes.length?includeTypes:['official','extended','tour','market','press'],
    picks,deckOrder,deckHidden};
}
module.exports=async function journal(db,openid,event){
  const {edition,op}=event;
  if(!openid||typeof edition!=='string'||!/^[\w-]{1,100}$/.test(edition))return {ok:false};
  const id=crypto.createHash('sha256').update(openid+'|'+edition).digest('hex').slice(0,32);
  const doc=db.collection('festival_journals').doc(id);
  if(op==='backup'){
    const value=sanitize(event.value);
    await doc.set({data:{edition,value,updatedAt:db.serverDate()}});
    return {ok:true};
  }
  if(op==='restore'){
    const {data}=await doc.get();
    return data&&data.edition===edition?{ok:true,value:sanitize(data.value)}:{ok:false};
  }
  if(op==='delete'){await doc.remove();return {ok:true};}
  return {ok:false};
};
