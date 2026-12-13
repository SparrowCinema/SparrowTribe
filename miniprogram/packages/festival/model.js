const U=require('../../utils/util.js');
const Growth=require('../../utils/growth.js');
const scope=require('../../utils/festival-scope.js');
const Print=require('./print.js');
const series=p=>p.id.replace(/-20\d\d$/,'');
const key=id=>'sparrow-festival-v1:'+id;
function read(id){return wx.getStorageSync(key(id))||null;}
function write(id,value){wx.setStorageSync(key(id),value);}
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
  return {here,elsewhere,city:typeof raw.city==='string'?raw.city.slice(0,80):'',top:ids(raw.top).filter(id=>here.includes(id)).slice(0,10),
    caption:typeof raw.caption==='string'?raw.caption.slice(0,48):'',
    style:['passport','paper','poster','ticket','review'].includes(raw.style)?raw.style:'paper',
    scope:raw.scope==='all'?'all':'here',
    posterTone:raw.posterTone==='light'?'light':'dark',
    coverSource:['poster','photo','collage'].includes(raw.coverSource)?raw.coverSource:'poster',
    coverFocus:['top','center','bottom'].includes(raw.coverFocus)?raw.coverFocus:'center',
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
  const ranked=new Set(state.top);
  const order=state.top.concat(state.here.filter(id=>!ranked.has(id)));
  const all=state.scope==='all';
  if(all)order.push(...state.elsewhere);
  return Object.assign({
    films:order.map(id=>lookup.get(id)).filter(Boolean),
    allFilms:[...lookup.values()],
    top:state.top.map(id=>lookup.get(id)).filter(Boolean),
    total:lookup.size,all,style:state.style,caption:state.caption,city:state.city||'',
    posterTone:state.posterTone||'dark',coverSource:state.coverSource||'poster',coverFocus:state.coverFocus||'center',
    picks:state.picks||{},deckOrder:state.deckOrder||Print.DECK_DEFAULT.slice(),deckHidden:state.deckHidden||[]
  },extra||{});
}
module.exports={clean,series,editions,milestones,edition,read,write,change,printModel};
