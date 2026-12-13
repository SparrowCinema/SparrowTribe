const app=getApp();
const U=require('../../utils/util.js');
const W=require('../../utils/watched.js');
const I=require('../../utils/i18n.js');
const Scope=require('../../utils/festival-scope.js');
const M=require('./model.js');
const t=(zh,en)=>I.isEn()?en:zh;
// Approximate city centres for visits without a linked venue.
const centres={'三亚':[18.25,109.51],'海口':[20.04,110.34],'杭州':[30.27,120.16],'上海':[31.23,121.47],'平遥':[37.19,112.18],
  '厦门':[24.48,118.09],'北京':[39.9,116.4],'宁波':[29.87,121.55],'嘉兴':[30.75,120.76],'棕榈泉':[33.83,-116.55],
  '鹿特丹':[51.92,4.48],'博尔德':[40.02,-105.27],'釜山':[35.18,129.08],'戛纳':[43.55,7.02],'柏林':[52.52,13.4]};
Page({
  data:{rows:[],markers:[],map:false,query:'',en:false},
  onLoad(q){
    this.family=q.family||'';
    this.setData({map:q.mode==='map',family:this.family,en:I.isEn()});
    this.off=app.onData(()=>this.build());
  },
  onShow(){this.build();},
  onUnload(){this.off&&this.off();},
  onShareAppMessage(){return {title:t('全球影展日历','Festival calendar'),path:'/packages/festival/calendar?family='+encodeURIComponent(this.family)};},
  toggle(e){this.family='';this.setData({map:e.currentTarget.dataset.mode==='map',query:'',family:''});this.build();},
  build(){
    const data=app.globalData.data;
    if(!data||!data.programmes)return;
    const idx=U.index(data),watched=W.all(),map=this.data.map;
    wx.setNavigationBarTitle({title:map?t('我的影展地图','Festival map'):this.family?t('历届与重要日期','Editions'):t('全球影展日历','Festival calendar')});
    const all=data.programmes.filter(Scope.eligible).concat(M.editions().filter(a=>!idx.PG[a[0]]).map(([id,zh,en,city,start,end])=>({id,name:t(zh,en),city,start,end})));
    const pins=new Map(),now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
    const rows=[];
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
      rows.push({id:p.id,name:p.name,year:(p.start||'').slice(0,4),city:map?[...cities].join(' · '):p.city||'',family:M.series(p),
        start:p.start||'',end:p.end||'',past:!!p.end&&p.end<today,local,available:!!(r&&r.films.length),saved:!!(r&&r.saved),
        n:r?r.state.here.length:0,events:M.milestones(p).map(([date,zh,en])=>({date,label:t(zh,en),future:date>today}))});
    }
    this.all=rows.sort((a,b)=>a.past===b.past?(a.past?-1:1)*a.start.localeCompare(b.start):a.past?1:-1);
    const markers=Array.from(pins,([city,g],i)=>({id:i+1,latitude:g.lat,longitude:g.lng,title:city,callout:{content:city,display:'ALWAYS',padding:4,borderRadius:5}}));
    this.setData({markers,points:markers.map(({latitude,longitude})=>({latitude,longitude}))});this.filter();
  },
  search(e){this.setData({query:e.detail.value});this.filter();},
  filter(){const q=this.data.query.toLowerCase().trim();this.setData({rows:this.all.filter(x=>[x.name,x.id,x.city,x.start].join(' ').toLowerCase().includes(q))});},
  open(e){
    const {kind,id}=e.currentTarget.dataset;
    const url=kind==='family'?'/packages/festival/calendar?family=':kind==='topic'?'/pages/programme/programme?id=':'/packages/festival/studio?id=';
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
