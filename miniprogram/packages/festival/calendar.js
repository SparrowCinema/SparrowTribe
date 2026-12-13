const app=getApp();
const U=require('../../utils/util.js');
const W=require('../../utils/watched.js');
const I=require('../../utils/i18n.js');
const Scope=require('../../utils/festival-scope.js');
const M=require('./model.js');
const t=(zh,en)=>I.isEn()?en:zh;
// Approximate city centres for visits & global festival pins.
const centres={'三亚':[18.25,109.51],'海口':[20.04,110.34],'杭州':[30.27,120.16],'上海':[31.23,121.47],'平遥':[37.19,112.18],
  '厦门':[24.48,118.09],'北京':[39.9,116.4],'宁波':[29.87,121.55],'嘉兴':[30.75,120.76],'棕榈泉':[33.83,-116.55],
  '鹿特丹':[51.92,4.48],'博尔德':[40.02,-105.27],'釜山':[35.18,129.08],'戛纳':[43.55,7.02],'柏林':[52.52,13.4],
  '台北':[25.03,121.56],'香港':[22.32,114.17],'威尼斯':[45.44,12.32],'多伦多':[43.65,-79.38],'东京':[35.68,139.65]};
const CITY_COUNTRY={'三亚':'中国','海口':'中国','杭州':'中国','上海':'中国','平遥':'中国','厦门':'中国','北京':'中国','宁波':'中国','嘉兴':'中国','陵水':'中国','台北':'中国台湾','香港':'中国香港','柏林':'德国','戛纳':'法国','釜山':'韩国','鹿特丹':'荷兰','博尔德':'美国','棕榈泉':'美国','威尼斯':'意大利','多伦多':'加拿大','东京':'日本'};
function countryOf(p){
  for(const c of String(p.city||'').split(/[ ·、,\/]/))if(CITY_COUNTRY[c.trim()])return CITY_COUNTRY[c.trim()];
  return t('其他地区','Other');
}
function daysUntil(iso,today){
  if(!iso||!today||iso<=today)return 0;
  return Math.round((Date.parse(iso+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);
}
Page({
  data:{rows:[],markers:[],points:[],map:false,tab:'global',query:'',en:false,countries:[],countryIdx:0,months:[],monthIdx:0,years:[],selYear:'',familySeen:0},
  onLoad(q){
    this.family=q.family||'';
    const months=[t('全年 1–12 月','All months'),...Array.from({length:12},(_,i)=>String(i+1)+t(' 月',''))];
    this.setData({map:q.mode==='map',family:this.family,en:I.isEn(),months});
    this.off=app.onData(()=>this.build());
  },
  onShow(){this.build();},
  onUnload(){this.off&&this.off();},
  onShareAppMessage(){return {title:t('全球影展日历','Festival calendar'),path:'/packages/festival/calendar?family='+encodeURIComponent(this.family)};},
  toggle(e){this.family='';this.setData({map:e.currentTarget.dataset.mode==='map',query:'',family:'',selYear:''});this.build();},
  setTab(e){this.setData({tab:e.currentTarget.dataset.tab});this.filter();},
  setYear(e){this.setData({selYear:e.currentTarget.dataset.year});this.filter();},
  pickCountry(e){this.setData({countryIdx:+e.detail.value});this.filter();},
  pickMonth(e){this.setData({monthIdx:+e.detail.value});this.filter();},
  build(){
    const data=app.globalData.data;
    if(!data||!data.programmes)return;
    const idx=U.index(data),watched=W.all(),map=this.data.map;
    wx.setNavigationBarTitle({title:map?t('我的影展地图','Festival map'):this.family?t('历届与重要日期','Editions'):t('全球影展日历','Festival calendar')});
    const all=data.programmes.filter(Scope.eligible).concat(M.editions().filter(a=>!idx.PG[a[0]]).map(([id,zh,en,city,start,end])=>({id,name:t(zh,en),city,start,end})));
    const pins=new Map(),now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
    const rows=[],seenSet=new Set();
    for(const p of all){
      if(this.family&&this.family!==M.series(p))continue;
      const local=!!idx.PG[p.id];
      const r=local?M.edition(p,data,idx,watched):null;
      if(map&&(!r||(!r.saved&&!r.state.here.length)))continue;
      const cities=new Set();
      if(map){
        for(const {id,venue} of r.places){
          if(!r.state.here.includes(id)||!venue.city)continue;
          cities.add(venue.city);
          const g=U.geoOf(venue);
          if(g)pins.set(venue.city,g);
        }
        if(r.state.city&&r.state.here.length)cities.add(r.state.city);
        for(const city of cities){
          if(pins.has(city))continue;
          const v=data.venues.find(v=>v.city===city&&U.geoOf(v));
          const coords=centres[city];
          if(v)pins.set(city,U.geoOf(v));else if(coords)pins.set(city,{lat:coords[0],lng:coords[1]});
        }
      }
      const films=r?r.films:[];
      for(const f of films){
        if((r&&r.state.here.includes(f.id))||(watched[f.id]&&!watched[f.id].del&&watched[f.id].d))seenSet.add(f.id);
      }
      const awards=films.filter(f=>Array.isArray(f.honors)&&f.honors.some(h=>/^获奖｜|Won/i.test(h))).slice(0,6).map(f=>({
        id:f.id,name:f.cn,won:f.honors.find(h=>/^获奖｜|Won/i.test(h)).replace(/^获奖｜/,'')
      }));
      const live=!!(p.start&&p.start<=today&&(!p.end||p.end>=today));
      const soon=!!(p.start&&p.start>today);
      const past=!!p.end&&p.end<today;
      const cd=daysUntil(p.start,today);
      rows.push({id:p.id,name:p.name,year:(p.start||'').slice(0,4),month:(p.start||'').slice(5,7),country:countryOf(p),
        city:map?[...cities].join(' · '):p.city||'',family:M.series(p),
        start:p.start||'',end:p.end||'',live,soon,past,cd,
        statusLabel:live?t('正在进行','Live'):cd?t('距开幕还有 '+cd+' 天','In '+cd+'d'):t('已闭幕','Past'),
        local,available:!!(r&&r.films.length),saved:!!(r&&r.saved),awards,
        n:r?r.state.here.length:0,events:M.milestones(p).map(([date,zh,en])=>({date,label:t(zh,en),future:date>today}))});
    }
    this.all=rows.sort((a,b)=>a.past===b.past?(a.past?-1:1)*a.start.localeCompare(b.start):a.past?1:-1);
    const countries=[t('全部国家/地区','All countries'),...Array.from(new Set(rows.map(x=>x.country))).sort()];
    const years=Array.from(new Set(rows.map(x=>x.year).filter(Boolean))).sort().reverse();
    this.myMarkers=Array.from(pins,([city,g],i)=>({id:i+1,latitude:g.lat,longitude:g.lng,title:city,callout:{content:city,display:'ALWAYS',padding:4,borderRadius:5}}));
    this.setData({countries,years,familySeen:seenSet.size});
    this.filter();
  },
  search(e){this.setData({query:e.detail.value});this.filter();},
  filter(){
    const q=this.data.query.toLowerCase().trim(),tab=this.data.tab,selYear=this.data.selYear;
    const cVal=this.data.countryIdx?this.data.countries[this.data.countryIdx]:'';
    const mVal=this.data.monthIdx?String(this.data.monthIdx).padStart(2,'0'):'';
    let rows=(this.all||[]).filter(x=>
      (!q||[x.name,x.id,x.city,x.start,x.country].join(' ').toLowerCase().includes(q))&&
      (!selYear||x.year===selYear)&&
      (this.data.map||this.family||tab!=='global'||((!cVal||x.country===cVal)&&(!mVal||x.month===mVal)))
    );
    if(!this.data.map&&!this.family){
      if(tab==='live')rows=rows.filter(x=>x.live);
      else if(tab==='soon')rows=rows.filter(x=>x.soon);
      else if(tab==='past')rows=rows.filter(x=>x.past);
    }
    let markers=this.myMarkers||[];
    if(!this.data.map&&!this.family&&tab==='global'){
      const gPins=new Map();
      for(const r of rows){
        for(const c of String(r.city||'').split(/[ ·、,\/]/)){
          const city=c.trim();if(!city||gPins.has(city)||!centres[city])continue;
          gPins.set(city,centres[city]);
        }
      }
      markers=Array.from(gPins,([city,co],i)=>({id:i+1,latitude:co[0],longitude:co[1],title:city,callout:{content:city,display:'ALWAYS',padding:4,borderRadius:5}}));
    }
    this.setData({rows,markers,points:markers.map(({latitude,longitude})=>({latitude,longitude}))});
  },
  open(e){
    const {kind,id}=e.currentTarget.dataset;
    const url=kind==='family'?'/packages/festival/calendar?family=':kind==='topic'?'/pages/programme/programme?id=':kind==='film'?'/pages/film/film?id=':'/packages/festival/studio?id=';
    wx.navigateTo({url:url+encodeURIComponent(id)});
  },
  remind(e){
    const {date,label,name}=e.currentTarget.dataset;
    const [y,m,d]=date.split('-').map(Number);
    const startTime=new Date(y,m-1,d-1,9).getTime()/1000;
    const title=name+' · '+date+' '+label;
    if(!wx.addPhoneCalendar||startTime<=Date.now()/1000)return wx.setClipboardData({data:title});
    wx.addPhoneCalendar({title,startTime,endTime:startTime+900,alarm:true,alarmOffset:0,
      fail:err=>{if(!/cancel/i.test(err.errMsg||''))wx.showModal({title:t('日历未添加','Not added'),content:title,confirmText:t('复制','Copy'),success:r=>{if(r.confirm)wx.setClipboardData({data:title});}});}});
  }
});
