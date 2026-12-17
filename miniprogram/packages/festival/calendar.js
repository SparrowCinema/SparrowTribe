const app=getApp();
const U=require('../../utils/util.js');
const W=require('../../utils/watched.js');
const I=require('../../utils/i18n.js');
const Scope=require('../../utils/festival-scope.js');
const M=require('./model.js');
const Print=require('./print.js');
const t=(zh,en)=>I.isEn()?en:zh;
// 一个页面四种视图：影展日历（默认）、一个影展的历届页（family）、选一届做总结（mode=choose）、我的影展档案（mode=archive，旧的 mode=map 也到这里）
const shortName=p=>String(p.name||'').replace(/^20\d\d\s*年?\s*/,'').trim()||p.name||'';
const compactName=p=>shortName(p).replace(/(国际)?(电影节|电影展|影展)$/,'')||shortName(p);
const md=iso=>iso?String(iso).slice(5).replace('-','.'):'';
const mdSlash=iso=>iso?String(iso).slice(5).replace('-','/'):'';
const label=p=>shortName(p)+(M.yearOf(p)?' '+M.yearOf(p):'');
const MONTHS=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
const STYLE_NAMES={passport:['护照典藏','Passport'],paper:['电影杂志','Magazine'],poster:['电影海报','Cinematic'],ticket:['复古票根','Ticket'],review:['影迷数据','Data review']};
const styleName=s=>t(...(STYLE_NAMES[s]||STYLE_NAMES.paper));
const SWATCHES=['#8e2a22','#2f6f6c','#b26a1f','#3d4f7a','#6b4a7a','#5a6b3a'];
const swatch=p=>SWATCHES[[...M.series(p)].reduce((a,ch)=>a+ch.charCodeAt(0),0)%SWATCHES.length];
const addDays=(iso,n)=>new Date(Date.parse(iso+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
function daysUntil(iso,today){
  if(!iso||!today||iso<=today)return 0;
  return Math.round((Date.parse(iso+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);
}
function status(p,today){
  if(p.start<=today&&p.end>=today)return ['live',t('进行中','Now on')];
  const cd=daysUntil(p.start,today);
  if(cd)return ['soon',cd<=60?t('还有 '+cd+' 天','In '+cd+' days'):t('即将开始','Upcoming')];
  return ['past',t('已闭幕','Ended')];
}
// 节点小标签：过去的划掉，最近一个高亮，开票类用强调色
function chips(p,today){
  const list=M.milestones(p),next=list.findIndex(([d])=>d>=today);
  return list.map(([d,zh,en],i)=>({key:d+i,iso:d,date:mdSlash(d),label:t(zh,en),next:i===next,future:d>=today,
    cls:d<today?'past':i===next?'next':/开票|票|ticket/i.test(zh+en)?'ticket':''}));
}
// 按地图框大小算出能装下所有城市的中心和缩放级别（与 includePoints 同样的留白），只取整数级别保证全装下
const FP_PAD=[54,42,34,42];
function fitView(pts,size){
  if(pts.length===1)return {lat:pts[0].latitude,lng:pts[0].longitude,scale:6};
  const X=lon=>(lon+180)/360;
  const Y=lat=>{const s=Math.sin(Math.max(-85,Math.min(85,lat))*Math.PI/180);return 0.5-Math.log((1+s)/(1-s))/(4*Math.PI);};
  const xs=pts.map(p=>X(p.longitude)),ys=pts.map(p=>Y(p.latitude));
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const [pt,pr,pb,pl]=FP_PAD,aw=Math.max(40,size.w-pl-pr),ah=Math.max(40,size.h-pt-pb);
  const z=Math.log2(Math.min(aw/Math.max((x1-x0)*256,1e-9),ah/Math.max((y1-y0)*256,1e-9)));
  const scale=Math.max(3,Math.min(10,Math.floor(z)));
  const world=256*Math.pow(2,scale);
  const cx=(x0+x1)/2-(pl-pr)/2/world,cy=(y0+y1)/2-(pt-pb)/2/world;
  return {lng:cx*360-180,lat:(2*Math.atan(Math.exp(Math.PI*(1-2*cy)))-Math.PI/2)*180/Math.PI,scale};
}
const TITLES={timeline:['影展日历','Festival calendar'],series:['历届与重要日期','Editions'],choose:['选一届做总结','Choose an edition'],archive:['我的影展档案','My festival archive']};
Page({
  data:{view:'timeline',en:false,tab:'near',query:'',chooseTab:'all',moreOpen:false,year:''},
  onLoad(q){
    this.family=q.family||'';this.pick=q.id||'';
    const view=this.family?'series':q.mode==='choose'?'choose':(q.mode==='archive'||q.mode==='map')?'archive':'timeline';
    wx.setNavigationBarTitle({title:t(...TITLES[view])});
    this.setData({view,en:I.isEn()});
    if(view==='archive'){
      this.fpNetwork=e=>{
        this.fpOffline=e.isConnected===false||e.networkType==='none';
        if(this.archiveRecs)this.paintMap();
      };
      wx.getNetworkType({success:this.fpNetwork});
      wx.onNetworkStatusChange(this.fpNetwork);
    }
    this.off=app.onData(()=>this.build());
  },
  onShow(){this.build();},
  onUnload(){
    this.off&&this.off();this.fpToken=null;
    if(this.fpNetwork&&wx.offNetworkStatusChange)wx.offNetworkStatusChange(this.fpNetwork);
  },
  onShareAppMessage(){
    const series=this.data.view==='series';
    return {title:t(...TITLES[series?'series':'timeline']),path:'/packages/festival/calendar'+(series?'?family='+encodeURIComponent(this.family):'')};
  },
  editions(data,idx){
    const progs=data.programmes.filter(Scope.isEdition);
    const extra=M.editions().filter(a=>!idx.PG[a[0]]).map(([id,zh,en,city,start,end])=>({id,name:t(zh,en),en,city,start,end,datesOnly:true}));
    return progs.concat(extra);
  },
  build(){
    const data=app.globalData.data;
    if(!data||!data.programmes)return;
    this.idx=U.index(data);this.watched=W.all();this.today=M.today();
    // 2026 及更早、没有片单的届次不进影展日历（只是不显示，补上片单后自动出现），和网页一致
    this.recs=this.editions(data,this.idx).map(p=>M.record(p,data,this.idx,this.watched))
      .filter(r=>M.yearOf(r.p)>'2026'||(!r.p.datesOnly&&r.films.length>0));
    const v=this.data.view;
    if(v==='series')this.series();
    else if(v==='choose')this.choose();
    else if(v==='archive')this.archive();
    else this.timeline();
  },
  // 影展日历：按月排的时间线，近期 / 往届两档
  timeline(){
    const today=this.today,recs=this.recs;
    this.near=recs.filter(r=>r.p.end>=today).sort((a,b)=>a.p.start.localeCompare(b.p.start));
    this.past=recs.filter(r=>r.p.end<today).sort((a,b)=>b.p.start.localeCompare(a.p.start));
    const strip=[],end=addDays(today,30);
    for(const r of recs)M.milestones(r.p).forEach(([d,zh,en])=>{if(d>=today&&d<=end)strip.push({key:r.p.id+d+zh,iso:d,date:mdSlash(d),name:compactName(r.p),label:t(zh,en),full:shortName(r.p)});});
    strip.sort((a,b)=>a.iso.localeCompare(b.iso));
    this.setData({strip:strip.slice(0,6),nearN:this.near.length,pastN:this.past.length});
    this.filter();
  },
  setTab(e){this.setData({tab:e.currentTarget.dataset.tab});this.filter();},
  search(e){this.setData({query:e.detail.value});if(this.data.view==='choose')this.choose();else this.filter();},
  filter(){
    const q=this.data.query.trim().toLowerCase(),today=this.today;
    const list=(this.data.tab==='near'?this.near:this.past)||[];
    const groups=[];let cur=null;
    for(const r of list){
      const p=r.p;
      if(q&&![p.name,p.en,p.city,p.start].join(' ').toLowerCase().includes(q))continue;
      const ym=p.start.slice(0,7);
      if(!cur||cur.ym!==ym){cur={ym,month:Number(ym.slice(5))+t(' 月',''),label:MONTHS[Number(ym.slice(5))-1]+' '+ym.slice(0,4),rows:[]};groups.push(cur);}
      const [st,stLabel]=status(p,today);
      const announced=M.milestones(p).length>2||p.start<today;
      cur.rows.push({id:p.id,family:M.series(p),name:shortName(p),city:p.city||'',dates:md(p.start)+' – '+md(p.end),st,stLabel,
        chips:announced?chips(p,today):[],films:r.films.length,saved:r.saved,here:r.here.length,datesOnly:!!p.datesOnly});
    }
    this.setData({groups});
  },
  // 一个影展的主页：当届节点、我的总结、历届
  series(){
    const today=this.today,family=this.family;
    const recs=this.recs.filter(r=>M.series(r.p)===family).sort((a,b)=>b.p.start.localeCompare(a.p.start));
    if(!recs.length)return this.setData({missing:true});
    const cur=recs.find(r=>r.p.id===this.pick)||recs.find(r=>r.p.start<=today&&r.p.end>=today)||[...recs].reverse().find(r=>r.p.start>today)||recs[0];
    const p=cur.p,list=M.milestones(p);
    const cities=[...new Set(recs.flatMap(r=>String(r.p.city||'').split(/\s*·\s*/)).filter(Boolean))];
    const month=Number(String(p.start).slice(5,7));
    const titleOf=f=>(!I.isEn()&&p.filmTitles&&p.filmTitles[f.id])||f.cn;
    const byID=new Map(cur.films.map(f=>[f.id,f]));
    const favs=(cur.top||[]).slice(0,3).map(id=>byID.get(id)).filter(Boolean).map(titleOf);
    const awards=cur.films.filter(f=>Array.isArray(f.honors)&&f.honors.some(h=>/^获奖｜|Won/i.test(h))).slice(0,12).map(f=>({
      id:f.id,name:titleOf(f),won:f.honors.find(h=>/^获奖｜|Won/i.test(h)).replace(/^获奖｜/,'')}));
    this.setData({missing:false,
      head:{kicker:p.en?String(p.en).replace(/^20\d\d\s*/,'').toUpperCase():'',name:shortName(p),
        meta:[cities.join(' · '),month?t('每年 '+month+' 月','Every '+MONTHS[month-1]):'',t('已收录 '+recs.length+' 届',recs.length+' editions')].filter(Boolean).join(' · ')},
      kpis:{went:recs.filter(r=>r.saved||r.here.length).length,seen:recs.reduce((n,r)=>n+r.here.length,0)},
      cur:{id:p.id,name:shortName(p),label:label(p),meta:md(p.start)+' – '+md(p.end)+' · '+(p.city||'')+' · '+status(p,today)[1],
        films:cur.films.length,saved:cur.saved,here:cur.here.length,favs:favs.join('、'),
        note:cur.saved?[styleName(cur.style),cur.savedAt?t('保存于 ','Saved ')+md(cur.savedAt):''].filter(Boolean).join(' · '):t('还没做总结，护照里有本届的观影记录','From your passport stamps'),
        ms:list.map(([d,zh,en],i)=>({key:d+i,iso:d,date:mdSlash(d),label:t(zh,en),past:d<today})),few:list.length<=2},
      awards,
      eds:recs.map(r=>({id:r.p.id,year:M.yearOf(r.p),meta:md(r.p.start)+' – '+md(r.p.end)+' · '+(r.p.city||''),on:r===cur,
        note:r.saved?'✓ '+t('已存总结 · 实看 ','Saved · ')+r.here.length:r.here.length?t('实看 ','Seen ')+r.here.length:r.films.length?r.films.length+t(' 部',' films'):t('片单待公布','Pending')}))});
  },
  pickEdition(e){this.pick=e.currentTarget.dataset.id;this.series();wx.pageScrollTo({scrollTop:0,duration:0});},
  // 选一届：进行中、已结束、即将开始三组；即将开始的只列日期
  setChoose(e){this.setData({chooseTab:e.currentTarget.dataset.tab});this.choose();},
  more(){this.setData({moreOpen:true});this.choose();},
  choose(){
    const today=this.today,q=this.data.query.trim().toLowerCase(),mine=this.data.chooseTab==='mine';
    const match=r=>(!q||[r.p.name,r.p.en,r.p.city,r.p.start].join(' ').toLowerCase().includes(q))&&(!mine||r.saved||r.here.length);
    const row=r=>({id:r.p.id,name:label(r.p),swatch:swatch(r.p),saved:r.saved,
      sub:[md(r.p.start)+' – '+md(r.p.end),r.p.city||'',r.saved?'✓ '+t('已存总结','Saved'):r.here.length?t('护照记录 ','In passport ')+r.here.length:r.films.length+t(' 部',' films')].filter(Boolean).join(' · ')});
    const recs=this.recs.filter(match);
    const live=recs.filter(r=>r.films.length&&r.p.start<=today&&r.p.end>=today);
    const ended=recs.filter(r=>r.films.length&&r.p.end<today).sort((a,b)=>b.p.start.localeCompare(a.p.start));
    const soon=mine?[]:recs.filter(r=>r.p.start>today).sort((a,b)=>a.p.start.localeCompare(b.p.start)).slice(0,8);
    const open=this.data.moreOpen||q||mine;
    this.setData({live:live.map(row),ended:(open?ended:ended.slice(0,5)).map(row),endedMore:open?0:Math.max(0,ended.length-5),
      soon:soon.map(r=>({id:r.p.id,family:M.series(r.p),name:compactName(r.p),date:mdSlash(r.p.start),pending:!r.films.length})),
      empty:!live.length&&!ended.length&&!soon.length});
  },
  // 我的影展档案：足迹、已存的总结、去过但还没做总结
  archive(){
    const data=app.globalData.data;
    const recs=this.recs.filter(r=>!r.p.datesOnly&&(r.saved||r.here.length)).sort((a,b)=>b.p.start.localeCompare(a.p.start));
    this.archiveRecs=recs;
    const all=M.footprint(recs,'',null,data);
    const years=[...new Set(recs.map(r=>M.yearOf(r.p)))].sort().reverse();
    if(this.year===undefined)this.year=years[0]||'';
    this.yearIds=years.concat(['']);
    const item=r=>({id:r.p.id,name:label(r.p),swatch:swatch(r.p),saved:r.saved,
      sub:[t('本届 ','Here ')+r.here.length+t(' 部',''),r.saved?styleName(r.style):'',r.savedAt?md(r.savedAt):''].filter(Boolean).join(' · ')});
    this.setData({arN:recs.length,arKpi:{festivals:all.festivals,cities:all.cities,films:all.films},
      years:years.map(y=>({id:y,label:y})).concat([{id:'',label:t('全部','All')}]),
      saved:recs.filter(r=>r.saved).map(item),unsaved:recs.filter(r=>!r.saved).map(item)});
    this.paintMap();
  },
  setYear(e){this.year=e.currentTarget.dataset.year;this.paintMap();},
  // 地图只在影展分包里使用，断网或手动选择印页时不挂载地图。
  // 地图一次就停在最终位置：先量出地图框大小，自己算好中心和缩放级别再挂地图，
  // 不再先停第一座城、再用 includePoints 动画挪过去；足迹没变时（联网回调、数据刷新、返回本页）不重设地图。
  paintMap(){
    const data=app.globalData.data;
    const fp=M.footprint(this.archiveRecs,this.year,null,data);
    const pts=fp.points.map(p=>({latitude:p.lat,longitude:p.lon}));
    const art=!!(this.fpOffline||this.wantArt||this.mapFailed);
    const key=JSON.stringify([this.year,art,!!this.fpOffline,fp.points.map(p=>[p.city,p.lat,p.lon])]);
    const active=Math.max(0,fp.points.findIndex(p=>p.city===this.fpCity));
    this.fp=fp;
    if(key===this.fpKey){this.selectStop(active);return;}
    this.fpKey=key;
    const token=this.fpToken={};
    const base={year:this.year,yearK:(this.yearIds||[]).indexOf(this.year),fpEmpty:!pts.length,fpArt:art,fpOffline:!!this.fpOffline,
      fpCities:fp.points.map(p=>p.city)};
    const show=()=>{
      if(this.fpToken!==token)return;
      const view=art||!pts.length?{}:fitView(pts,this.fpSize);
      this.setData({...base,
        fpMap:{ready:!art&&!!pts.length,lat:view.lat||0,lng:view.lng||0,scale:view.scale||6,
          markers:pts.map((p,i)=>({...p,id:i+1,width:16,height:23,
            callout:{content:fp.points[i].city,display:'ALWAYS',padding:5,borderRadius:6,
              fontSize:12,bgColor:'#f8f2e6',color:'#8e2a22',borderWidth:1,borderColor:'#d8cbb1'}})),
          lines:pts.length>1?[{points:pts,color:'#8e2a22cc',width:3,dottedLine:true}]:[]}},
        ()=>{if(this.fpToken===token&&pts.length)this.selectStop(active);});
    };
    if(art||!pts.length||this.fpSize)return show();
    // 第一次：先放一个同样大小的空框，量好尺寸再挂地图
    this.setData({...base,fpMap:{ready:false}},()=>{
      if(this.fpToken!==token)return;
      wx.createSelectorQuery().in(this).select('#routeBox').boundingClientRect(r=>{
        if(r&&r.width&&r.height)this.fpSize={w:r.width,h:r.height};
        else{const w=(wx.getWindowInfo?wx.getWindowInfo():wx.getSystemInfoSync()).windowWidth;this.fpSize={w:w-48,h:w*474/750};}
        show();
      }).exec();
    });
  },
  routeError(){
    if(!this.data.fpArt){this.mapFailed=true;this.paintMap();}
  },
  switchRoute(){
    this.wantArt=!this.data.fpArt;this.mapFailed=false;this.paintMap();
  },
  tapStop(e){
    const id=e.detail&&e.detail.markerId||e.markerId;
    this.selectStop(id?id-1:Number(e.currentTarget.dataset.i));
  },
  selectStop(i){
    const pt=this.fp.points[i];if(!pt)return;
    this.fpCity=pt.city;
    const data=app.globalData.data;
    const stopList=this.archiveRecs.filter(r=>(!this.year||M.yearOf(r.p)===this.year)&&M.hostCity(r,data)===pt.city)
      .map(r=>{
        const stamped=new Set(r.stamped||[]);
        return {id:r.p.id,name:label(r.p),count:r.here.length,stamps:r.here.filter(id=>stamped.has(id)).length,
          titles:r.here.map(id=>(r.p.filmTitles||{})[id]||(this.idx.F[id]||{}).cn).filter(Boolean).join(' · ')};
      });
    const token=this.fpToken;
    this.setData({stopIndex:i,stopList},()=>{
      if(!this.data.fpArt||token!==this.fpToken||i!==this.data.stopIndex)return;
      wx.createSelectorQuery().in(this).select('#routeArt').fields({node:true}).exec(res=>{
        const cv=res[0]&&res[0].node;
        if(!cv||token!==this.fpToken||i!==this.data.stopIndex)return;
        cv.width=960;cv.height=720;
        Print.routeCard(cv.getContext('2d'),{...this.fp,offset:Math.floor(i/12)*12},0,0,960,720);
      });
    });
  },
  // 备份：把已存的总结复制成一段文字，换手机前可以发给自己
  backup(){
    const journals={};
    for(const r of this.archiveRecs||[])if(r.saved)journals[r.p.id]=M.read(r.p.id);
    const n=Object.keys(journals).length;
    if(!n)return wx.showToast({title:t('还没有已存的总结','No saved recaps'),icon:'none'});
    wx.setClipboardData({data:JSON.stringify({kind:'sparrow-festival-journals',journals}),
      success:()=>wx.showToast({title:t('已复制 '+n+' 份总结','Copied '+n+' recaps'),icon:'none'})});
  },
  open(e){
    const {kind,id}=e.currentTarget.dataset;
    if(kind==='choose')return wx.navigateTo({url:'/packages/festival/calendar?mode=choose'});
    if(!id)return;
    const url={family:'/packages/festival/calendar?family=',topic:'/pages/programme/programme?id=',film:'/pages/film/film?id='}[kind]||'/packages/festival/studio?id=';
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
