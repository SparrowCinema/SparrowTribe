// Per-user, per-edition snapshot. No images, watched history or caller-supplied identity.
const crypto=require('crypto');
const DECK=['cover','stats','top','list','ratings','analysis','photos','stamps','closing'];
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
  const deckSet=new Set(DECK),typeSet=new Set(TYPES);
  const deckOrder=Array.isArray(value.deckOrder)?[...new Set(value.deckOrder.filter(k=>deckSet.has(k)))]:[];
  const deckHidden=Array.isArray(value.deckHidden)?[...new Set(value.deckHidden.filter(k=>deckSet.has(k)))]:[];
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
    picks,deckOrder:deckOrder.length?deckOrder:DECK.slice(),deckHidden};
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
