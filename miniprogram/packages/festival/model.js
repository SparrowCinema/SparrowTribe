const U=require('../../utils/util.js');
const Growth=require('../../utils/growth.js');
const scope=require('../../utils/festival-scope.js');
const series=p=>p.id.replace(/-20\d\d$/,'');
const key=id=>'sparrow-festival-v1:'+id;
function read(id){return wx.getStorageSync(key(id))||null;}
function write(id,value){wx.setStorageSync(key(id),value);}
  function clean(raw,films){
    const valid=new Set(films.map(f=>f.id));
    const ids=a=>[...new Set(Array.isArray(a)?a:[])].filter(id=>valid.has(id));
    const here=ids(raw.here), elsewhere=ids(raw.elsewhere).filter(id=>!here.includes(id));
    return {here,elsewhere,city:typeof raw.city==='string'?raw.city.slice(0,80):'',top:ids(raw.top).filter(id=>here.includes(id)).slice(0,10),
      caption:typeof raw.caption==='string'?raw.caption.slice(0,48):'',
      style:['paper','poster','ticket'].includes(raw.style)?raw.style:'paper',
      scope:raw.scope==='all'?'all':'here'};
  }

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
  return {films,state,places,cities,saved:!!saved};
}
function change(state,ids,kind){
  const selected=new Set(ids);
  for(const k of ['here','elsewhere'])state[k]=state[k].filter(id=>!selected.has(id));
  if(kind)state[kind].push(...selected);
  state.top=state.top.filter(id=>state.here.includes(id));
}
function printModel(state,lookup){
  const ranked=new Set(state.top);
  const order=state.top.concat(state.here.filter(id=>!ranked.has(id)));
  const all=state.scope==='all';
  if(all)order.push(...state.elsewhere);
  return {films:order.map(id=>lookup.get(id)),top:state.top.map(id=>lookup.get(id)),total:lookup.size,all,style:state.style,caption:state.caption};
}
module.exports={clean,series,extra,milestones,edition,read,write,change,printModel};
