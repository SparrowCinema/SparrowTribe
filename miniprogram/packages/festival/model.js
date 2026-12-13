const U=require('../../utils/util.js');
const Growth=require('../../utils/growth.js');
const scope=require('../../utils/festival-scope.js');
const Print=require('./print.js');
const series=p=>p.id.replace(/-20\d\d$/,'');
const key=id=>'sparrow-festival-v1:'+id;
function read(id){return wx.getStorageSync(key(id))||null;}
function write(id,value){wx.setStorageSync(key(id),value);}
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
  const k=show?U.keyOf(show):'';
  const note=String((film&&film.screeningNotes&&k?film.screeningNotes[k]:'')||'');
  if(/延长展映|Extended/i.test(note))return 'extended';
  if(/媒体|记者|Press|P&I/i.test(note))return 'press';
  if(/市场|Market/i.test(note))return 'market';
  if(/巡回|巡展|Tour/i.test(note))return 'tour';
  const d=show?U.showIso(show):'';
  const extStart=((datesData().milestones||{})[p?.id]||[]).find(m=>/延长展映开始|Extended/i.test(m[1]||m[2]||''))?.[0];
  if(d&&extStart&&d>=extStart)return 'extended';
  return 'official';
}
function cleanPicks(raw){
  const out={};
  if(!raw||typeof raw!=='object')return out;
  for(const [k,,,type] of Print.PICK_FIELDS){
    if(typeof raw[k]==='string'&&raw[k].trim())out[k]=raw[k].trim().slice(0,type==='text'?60:80);
  }
  return out;
}
function clean(raw,films){
  const valid=new Set(films.map(f=>f.id));
  const ids=a=>[...new Set(Array.isArray(a)?a:[])].filter(id=>valid.has(id));
  const here=ids(raw.here), elsewhere=ids(raw.elsewhere).filter(id=>!here.includes(id));
  const deckValid=new Set(Print.DECK_DEFAULT);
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
    includeTypes:includeTypes.length?includeTypes:DEFAULT_TYPES.slice(),
    picks:cleanPicks(raw.picks),
    deckOrder:deckOrder.length?deckOrder:Print.DECK_DEFAULT.slice(),
    deckHidden};
}

// 影展日期：联网后用 getData（v3）带回的 data/festival-dates.json，改日期不用重新上传小程序；还没取到时用包里这份（tools/build-fallback.js 生成的 dates.js）
const BUNDLED=require('./dates.js');
function datesData(){
  let d=null;
  try{const a=getApp();d=a&&a.globalData&&a.globalData.data&&a.globalData.data.festivalDates;}catch(e){}
  return d&&Array.isArray(d.editions)?d:BUNDLED;
}
function editions(){return datesData().editions||[];}
function milestones(p){
  const D=datesData(),close=(D.closing||{})[p.id]||['闭幕','Closing'];
  return [[p.start,'开幕','Opening'],...((D.milestones||{})[p.id]||[]),[p.end,close[0],close[1]]]
    .filter(x=>x[0]).sort((a,b)=>a[0].localeCompare(b[0]));
}

function edition(p,data,idx,watched){
  const shows=scope.screenings(p,data,idx);
  const films=scope.catalogue(p,data,idx,shows);
  const byKey=new Map(shows.map(s=>[U.keyOf(s),s]));
  const here=[],elsewhere=[],places=[];
  for(const f of films){
    const rec=watched[f.id];
    if(!rec||rec.del||!rec.d)continue;
    let attended=false;
    for(const v of Growth.views(rec)){
      const s=v.k&&byKey.get(v.k);
      if(!s||U.showIso(s)!==v.d)continue;
      if(s.id!==f.id&&!(idx.F[s.id].screeningParts||[]).includes(f.id))continue;
      attended=true;
      const venue=idx.VN[s.v];
      if(venue)places.push({id:f.id,venue});
    }
    (attended?here:elsewhere).push(f.id);
  }
  const saved=read(p.id);
  const state=clean(saved||{here,elsewhere},films);
  if(!state.here.length&&state.elsewhere.length)state.scope='all';
  const cities=Array.from(new Set(shows.map(s=>idx.VN[s.v]?.city).concat((p.city||'').split(' · ')).filter(Boolean)));
  return {films,shows,state,places,cities,saved:!!saved};
}
function change(state,ids,kind){
  const selected=new Set(ids);
  for(const k of ['here','elsewhere'])state[k]=state[k].filter(id=>!selected.has(id));
  if(kind)state[kind].push(...selected);
  state.top=state.top.filter(id=>state.here.includes(id));
}
function printModel(state,lookup,extra){
  const allowed=new Set(state.includeTypes||DEFAULT_TYPES);
  const filmTypes=extra&&extra.filmTypes;
  const hereFiltered=state.here.filter(id=>{
    if(!filmTypes)return true;
    const ts=filmTypes.get(id);
    return !ts||[...ts].some(t=>allowed.has(t));
  });
  const ranked=new Set(state.top.filter(id=>hereFiltered.includes(id)));
  const order=[...ranked].concat(hereFiltered.filter(id=>!ranked.has(id)));
  const all=state.scope==='all'||allowed.has('other');
  if(all)order.push(...state.elsewhere);
  return Object.assign({
    films:order.map(id=>lookup.get(id)).filter(Boolean),
    allFilms:[...lookup.values()],
    top:[...ranked].map(id=>lookup.get(id)).filter(Boolean),
    total:lookup.size,all,style:state.style,caption:state.caption,city:state.city||'',
    posterTone:state.posterTone||'dark',coverSource:state.coverSource||'poster',coverFocus:state.coverFocus||'center',
    picks:state.picks||{},deckOrder:state.deckOrder||Print.DECK_DEFAULT.slice(),deckHidden:state.deckHidden||[]
  },extra||{});
}
function utf8Bytes(str){
  const out=[];
  for(let i=0;i<str.length;i++){
    let c=str.charCodeAt(i);
    if(c>=0xd800&&c<=0xdbff&&i+1<str.length){c=0x10000+((c-0xd800)<<10)+(str.charCodeAt(++i)-0xdc00);}
    if(c<0x80)out.push(c);
    else if(c<0x800)out.push(0xc0|(c>>6),0x80|(c&63));
    else if(c<0x10000)out.push(0xe0|(c>>12),0x80|((c>>6)&63),0x80|(c&63));
    else out.push(0xf0|(c>>18),0x80|((c>>12)&63),0x80|((c>>6)&63),0x80|(c&63));
  }
  return new Uint8Array(out);
}
function encodeRecap(p,state,holder){
  const payload={v:1,e:p.id,n:(holder||'').slice(0,20),c:(state.city||'').slice(0,40),s:state.style||'paper',q:(state.caption||'').slice(0,48),
    h:(state.here||[]).slice(0,200),x:(state.elsewhere||[]).slice(0,200),t:(state.top||[]).slice(0,10),p:state.picks||{}};
  const bytes=utf8Bytes(JSON.stringify(payload));
  const b64=typeof wx!=='undefined'&&wx.arrayBufferToBase64?wx.arrayBufferToBase64(bytes.buffer):Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
module.exports={clean,series,editions,milestones,edition,read,write,change,printModel,classifyScreening,encodeRecap,SCREENING_TYPES};
