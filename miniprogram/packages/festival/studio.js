const app=getApp();
const U=require('../../utils/util.js');
const W=require('../../utils/watched.js');
const I=require('../../utils/i18n.js');
const Eco=require('../../utils/ecosystem.js');
const Scope=require('../../utils/festival-scope.js');
const M=require('./model.js');
const Print=require('./print.js');
const Draw=require('./draw.js');
const t=(zh,en)=>I.isEn()?en:zh;
const toast=title=>wx.showToast({title,icon:'none'});
const ask=content=>new Promise(resolve=>wx.showModal({title:t('我的影展总结','Festival recap'),content,success:r=>resolve(r.confirm),fail:()=>resolve(false)}));
const mdSlash=iso=>iso?String(iso).slice(5).replace('-','/'):'';
const STYLE_NAMES={passport:['护照典藏','Passport'],paper:['电影杂志','Magazine'],poster:['电影海报','Cinematic'],ticket:['复古票根','Ticket'],review:['影迷数据','Data review']};
// 三步：选片 › 最爱与寄语 › 版式与导出。改动自动存在本机
Page({
  data:{en:false,step:0,format:'3:4',rows:[],photos:[],pos:0,count:0,query:'',filter:'',unitIdx:0,units:[],top:[],rest:[],cities:[],busy:false,
    picksOpen:false,photosOpen:false,deckOpen:false,typesOpen:false,ppOpen:false,deckRows:[],typeRows:[],filmNames:[],filmIds:[],photoTags:[],picks:{},pickLabels:{},
    posterTone:'dark',coverSource:'poster',coverFocus:'center',themes:[],tip:0,counts:{},canUndo:false},
  onLoad(q){
    this.id=q.id;this.seq=0;this.cache=new Map();
    const en=I.isEn();
    const themes=Object.keys(STYLE_NAMES).map(id=>{const th=Print.THEMES[id];return {id,label:t(...STYLE_NAMES[id]),paper:th.paper,accent:th.accent,ink:th.ink};});
    this.setData({en,themes,photoTags:[t('无标签','No tag'),...Print.PHOTO_TAGS.map(([zh,e])=>en?e:zh)]});
    wx.setNavigationBarTitle({title:t('我的影展总结','Festival recap')});
    this.off=app.onData(()=>{if(!this.p||!this.edited)this.init();});
    this.init();
  },
  init(){
    const data=app.globalData.data;
    if(!data||!data.films)return;
    const idx=U.index(data),p=idx.PG[this.id];
    if(!p||!Scope.eligible(p))return;
    const watched=W.all(),info=M.edition(p,data,idx,watched);
    if(!info.films.length)return;
    if(!app.globalData.full&&info.saved){
      const saved=M.read(p.id),ids=new Set(info.films.map(f=>f.id));
      if([...saved.here,...saved.elsewhere].some(id=>!ids.has(id)))return;
    }
    this.p=p;this.state=info.state;this.shows=info.shows||[];
    if((this.state.includeTypes||[]).includes('other'))this.state.scope='all';
    this.preHere=new Set(info.preHere);this.preElse=new Set(info.preElse);
    this.filmTypes=new Map();
    for(const s of this.shows){
      const f=idx.F[s.id];if(!f)continue;
      const tp=M.classifyScreening(s,f,p);
      for(const fid of [s.id,...(f.screeningParts||[])]){
        const set=this.filmTypes.get(fid)||new Set();set.add(tp);this.filmTypes.set(fid,set);
      }
    }
    this.films=info.films;
    this.lookup=new Map(this.films.map(f=>[f.id,f]));
    const secOf=f=>[].concat((p.sections||{})[f.id]||[]).filter(x=>typeof x==='string');
    this.rows=this.films.map(f=>{
      const title=(!I.isEn()&&p.filmTitles&&p.filmTitles[f.id])||f.cn,rec=watched[f.id];
      const stamp=rec&&!rec.del&&rec.d?(this.preHere.has(f.id)?t('护照已记录 ','Stamped ')+mdSlash(rec.d):t('以前在别处看过','Seen elsewhere before')):'';
      return {id:f.id,title:[title,f.version].filter(Boolean).join(' · '),sub:[f.dir,f.year].filter(Boolean).join(' · '),stamp,
        src:U.thumb(f),units:secOf(f),hay:[title,f.cn,f.en,f.dir,...secOf(f),f.section].join(' ').toLowerCase()};
    });
    this.cards=new Map(this.rows.map(r=>[r.id,{id:r.id,title:r.title,src:r.src}]));
    const units=[...new Set(this.rows.flatMap(r=>r.units))];
    const filmIds=['',...this.rows.map(r=>r.id)];
    const filmNames=[t('跳过 / 不填','Skip'),...this.rows.map(r=>r.title)];
    const label=String(p.name||'').replace(/^20\d\d\s*年?\s*/,'')+(p.start?' '+p.start.slice(0,4):'');
    this.setData({name:label||p.name,total:this.films.length,cities:[t('不标记','None'),...info.cities.filter(c=>M.cityGeo(c,data))],
      units:units.length>1?[t('单元：全部','All sections'),...units]:[],tip:!info.saved?this.preHere.size:0,filmIds,filmNames});
    this.refresh();
  },
  onReady(){Draw.canvas(this,'#preview').then(n=>{this.node=n;this.preview();}).catch(()=>toast(t('画布不可用','Canvas unavailable')));},
  onHide(){this.persist();this.fpOthers=null;},
  onUnload(){this.persist();this.dead=true;this.seq++;clearTimeout(this.timer);clearTimeout(this.saveTimer);this.off&&this.off();this.cache.clear();},
  onShareAppMessage(){return {title:this.p?this.p.name+' · '+t('做你的影展总结','Make your recap'):t('麻雀观影护照','Film Passport'),path:'/pages/programme/programme?id='+encodeURIComponent(this.id)};},
  // 足迹页：同一年去过的各届 + 这一届
  footprint(){
    const data=app.globalData.data;if(!data||!this.p)return null;
    const year=M.yearOf(this.p);
    // 同年其他各届的记录只算一次；编辑本届时只换掉本届这一条
    if(!this.fpOthers||this.fpOthers.data!==data||this.fpOthers.id!==this.p.id){
      const idx=U.index(data),watched=W.all();
      this.fpOthers={data,id:this.p.id,recs:data.programmes.filter(x=>Scope.isEdition(x)&&x.id!==this.p.id&&M.yearOf(x)===year).map(x=>M.record(x,data,idx,watched))};
    }
    const recs=this.fpOthers.recs;
    const cur={p:this.p,here:this.state.here,saved:true,city:this.state.city};
    return M.footprint([...recs,cur],year,this.p.id,data);
  },
  model(){
    if(!this.fp)this.fp=this.footprint();
    return {...M.printModel(this.state,this.lookup,{watched:W.all(),shows:this.shows||[],filmTypes:this.filmTypes,footprint:this.fp,holderName:W.holder?W.holder():'',holderPhotoSrc:W.photo?W.photo():''}),p:this.p,photos:this.data.photos,en:this.data.en,seq:this.seq};
  },
  matches(){
    const q=this.data.query.trim().toLowerCase(),unit=this.data.unitIdx?this.data.units[this.data.unitIdx]:'';
    return this.rows.filter(r=>(!q||r.hay.includes(q))&&(!unit||r.units.includes(unit)));
  },
  refresh(){
    const s=this.state,here=new Set(s.here),others=new Set(s.elsewhere),rank=new Set(s.top),flt=this.data.filter;
    const base=this.matches();
    const state=id=>here.has(id)?'here':others.has(id)?'else':'none';
    this.visible=base.filter(r=>!flt||state(r.id)===flt);
    const counts={all:base.length,here:0,else:0,none:0};
    for(const r of base)counts[state(r.id)]++;
    const rows=this.visible.map(r=>({...this.cards.get(r.id),sub:r.sub,stamp:r.stamp,st:state(r.id)}));
    const m=this.model(),deck=Print.pages(m),count=deck.length;
    const labelMap=new Map(Print.DECK_ITEMS.map(([k,zh,e])=>[k,this.data.en?e:zh]));
    const hid=new Set(s.deckHidden||[]),inDeck=new Map();
    for(const part of deck)inDeck.set(part.type,(inDeck.get(part.type)||0)+1);
    const why={top:t('第 2 步排了最爱才有','Rank favourites first'),photos:t('第 2 步加了照片才有','Add photos first'),closing:t('写了寄语或影展之最才有','Add a line or highlights first'),
      footprint:t('今年去过两座以上城市才有','Needs two or more cities this year'),ratings:t('护照里有评分才有','Needs ratings'),stamps:t('护照盖了章才有','Needs stamps')};
    const deckRows=Print.deckOrderOf(s.deckOrder);
    const typeRows=M.SCREENING_TYPES.filter(([k])=>k!=='other').map(([k,zh,e])=>({id:k,label:this.data.en?e:zh,on:(s.includeTypes||[]).includes(k)}));
    const pickLabels={};
    for(const [k,,,type] of Print.PICK_FIELDS){
      const v=(s.picks||{})[k]||'';
      pickLabels[k]=type==='film'&&v&&this.cards.get(v)?this.cards.get(v).title:v;
    }
    const hereN=M.printModel(Object.assign({},s,{scope:'here',includeTypes:(s.includeTypes||[]).filter(k=>k!=='other')}),this.lookup,{filmTypes:this.filmTypes}).films.length;
    this.setData({rows,counts,here:here.size,elsewhere:others.size,percent:Math.round((here.size+others.size)*100/this.films.length),
      top:s.top.map((id,i)=>({...this.cards.get(id),n:i+1})),rest:s.here.filter(id=>!rank.has(id)).map(id=>this.cards.get(id)),
      styleId:s.style,posterTone:s.posterTone||'dark',coverSource:s.coverSource||'poster',coverFocus:s.coverFocus||'center',
      city:s.city,caption:s.caption,capN:(s.caption||'').length,scope:s.scope,count,pos:Math.max(0,Math.min(count-1,this.data.pos)),
      scopeHere:hereN,scopeAll:hereN+others.size,batchOn:!!(this.data.query.trim()||this.data.unitIdx),
      deckRows:deckRows.map((k,i,arr)=>{const on=!hid.has(k),n=inDeck.get(k)||0;
        return {id:k,label:labelMap.get(k)||k,on,note:!on?t('已关','Off'):n?n+t(' 页',n>1?' pages':' page'):(why[k]||''),first:i===0,last:i===arr.length-1};}),
      typeRows,picks:s.picks||{},pickLabels});
    this.preview();
  },
  preview(){
    if(!this.node||!this.p||this.dead||this.data.step!==2)return;
    clearTimeout(this.timer);
    const seq=++this.seq;
    this.timer=setTimeout(async()=>{
      const m=this.model(),fmt=this.data.format,part=Print.pages(m)[this.data.pos];
      if(!m.films.length)return;
      try{
        const missing=await Draw.paint(this,this.node,m,part,true,fmt);
        if(seq===this.seq)this.setData({missing:missing.length});
      }catch(e){if(seq===this.seq)toast(t('请检查照片后重试','Check your photos'));}
    },90);
  },
  // 改动 0.8 秒后存进本机；全部清空时删掉这一届的记录
  dirty(){
    this.edited=true;this.fp=null;
    clearTimeout(this.saveTimer);
    this.saveTimer=setTimeout(()=>this.persist(),800);
  },
  persist(){
    if(!this.edited||!this.p)return;
    clearTimeout(this.saveTimer);
    try{
      const cleaned=M.clean(this.state,this.films);
      if(cleaned.here.length+cleaned.elsewhere.length)M.write(this.id,cleaned);else M.remove(this.id);
    }catch(e){toast(t('未能保存，请检查手机空间','Storage unavailable'));}
  },
  remember(){this.undo={here:this.state.here.slice(),elsewhere:this.state.elsewhere.slice(),top:this.state.top.slice()};this.setData({canUndo:true,tip:0});},
  search(e){this.setData({query:e.detail.value});this.refresh();},
  pickUnit(e){this.setData({unitIdx:+e.detail.value});this.refresh();},
  setFilter(e){this.setData({filter:e.currentTarget.dataset.value});this.refresh();},
  go(e){
    if(!this.p)return;
    const step=Math.max(0,Math.min(2,e.currentTarget.dataset.step==null?this.data.step+Number(e.currentTarget.dataset.dir):+e.currentTarget.dataset.step));
    if(step===2&&!this.state.here.length&&this.state.elsewhere.length)this.state.scope='all';
    this.seq++;clearTimeout(this.timer);this.setData({step,pos:0});this.refresh();wx.pageScrollTo({scrollTop:0,duration:0});
  },
  setFormat(e){this.setData({format:e.currentTarget.dataset.value,pos:0});this.preview();},
  togglePanel(e){const k=e.currentTarget.dataset.panel;this.setData({[k]:!this.data[k]});},
  // 每行一个「本届 | 别处」开关：再点一次已选的那边就取消
  mark(e){
    const {id,kind}=e.currentTarget.dataset,s=this.state;
    this.remember();
    M.change(s,[id],s[kind].includes(id)?'':kind);
    this.dirty();this.refresh();
  },
  // 筛出来的都标成本届：已标成别处的不动
  batch(){
    if(!this.data.batchOn)return toast(t('先搜索或选一个单元，再批量标记','Search or pick a section first'));
    const s=this.state,ids=this.matches().map(r=>r.id).filter(id=>!s.elsewhere.includes(id));
    if(!ids.length)return;
    this.remember();M.change(s,ids,'here');this.dirty();this.refresh();
    toast(t('已标成本届 '+ids.length+' 部','Marked '+ids.length+' films'));
  },
  clearAll(){
    const s=this.state;if(!s.here.length&&!s.elsewhere.length)return;
    this.remember();s.here=[];s.elsewhere=[];s.top=[];this.dirty();this.refresh();
  },
  tipUndo(){
    const s=this.state;
    this.remember();
    M.change(s,[...this.preHere,...this.preElse],'');
    this.setData({tip:0});this.dirty();this.refresh();
  },
  fromPassport(){
    const data=app.globalData.data;if(!data||!this.p)return;
    const fresh=M.edition(this.p,data,U.index(data),W.all());
    if(!fresh.preHere.length&&!fresh.preElse.length)return toast(t('护照里还没有这届片单上的记录','No passport stamps for this edition yet'));
    this.remember();
    M.change(this.state,fresh.preHere,'here');
    M.change(this.state,fresh.preElse.filter(id=>!this.state.here.includes(id)),'elsewhere');
    this.dirty();this.refresh();toast(t('已按护照标好 '+(fresh.preHere.length+fresh.preElse.length)+' 部','Marked '+(fresh.preHere.length+fresh.preElse.length)+' films'));
  },
  importLB(){
    if(!wx.chooseMessageFile)return toast(t('当前微信版本不支持选择文件','File picker unavailable'));
    wx.chooseMessageFile({count:1,type:'file',extension:['csv'],success:r=>{
      const path=r.tempFiles&&r.tempFiles[0]&&r.tempFiles[0].path;if(!path)return;
      try{
        const text=wx.getFileSystemManager().readFileSync(path,'utf8');
        const res=Eco.parseImportCSV(text,this.films,W.all());
        const here=[],elsewhere=[];
        for(const item of res.matched||[]){
          if(item.kind==='want')continue;
          const d=item.date||'';
          if(d&&this.p.start&&d>=this.p.start&&(!this.p.end||d<=this.p.end))here.push(item.film.id);else elsewhere.push(item.film.id);
        }
        if(!here.length&&!elsewhere.length)return toast(t('没有对上本届片单的影片','No matching films in CSV'));
        this.remember();
        if(here.length)M.change(this.state,here,'here');
        if(elsewhere.length)M.change(this.state,elsewhere.filter(id=>!this.state.here.includes(id)),'elsewhere');
        this.dirty();this.refresh();
        toast(t('已导入 '+(here.length+elsewhere.length)+' 部','Imported '+(here.length+elsewhere.length)+' films'));
      }catch(e){toast(t('读不了这个文件，请选 Letterboxd 导出的 CSV','Could not read CSV'));}
    }});
  },
  reverse(){if(!this.undo)return;Object.assign(this.state,this.undo);this.undo=null;this.setData({canUndo:false});this.dirty();this.refresh();},
  rank(e){
    const {id,dir}=e.currentTarget.dataset,top=this.state.top,i=top.indexOf(id);
    if(dir){
      const j=i+Number(dir);
      if(i<0||j<0||j>=top.length)return;
      [top[i],top[j]]=[top[j],top[i]];
    }else if(i>=0)top.splice(i,1);
    else if(top.length<10)top.push(id);
    else return toast(t('最多选十部','Up to ten favourites'));
    this.dirty();this.refresh();
  },
  pickFilm(e){
    const k=e.currentTarget.dataset.field,i=+e.detail.value;
    this.state.picks=this.state.picks||{};
    this.state.picks[k]=this.data.filmIds[i]||'';
    this.dirty();this.refresh();
  },
  pickText(e){
    const k=e.currentTarget.dataset.field;
    this.state.picks=this.state.picks||{};
    this.state.picks[k]=e.detail.value;
    this.dirty();this.preview();
  },
  deckToggle(e){
    const id=e.currentTarget.dataset.id,h=this.state.deckHidden||[];
    const i=h.indexOf(id);
    if(i>=0)h.splice(i,1);else h.push(id);
    this.state.deckHidden=h;this.setData({pos:0});this.dirty();this.refresh();
  },
  deckMove(e){
    const id=e.currentTarget.dataset.id,dir=Number(e.currentTarget.dataset.dir),ord=Print.deckOrderOf(this.state.deckOrder);
    const i=ord.indexOf(id),j=i+dir;
    if(i<0||j<0||j>=ord.length)return;
    [ord[i],ord[j]]=[ord[j],ord[i]];
    this.state.deckOrder=ord;this.dirty();this.refresh();
  },
  toggleType(e){
    const id=e.currentTarget.dataset.id,inc=this.state.includeTypes||[];
    const i=inc.indexOf(id);
    if(i>=0)inc.splice(i,1);else inc.push(id);
    this.state.includeTypes=inc;this.dirty();this.refresh();
  },
  // 怎么算部数：只算本届，或者把别处看过的也算上（和放映类型里的「非本届补看」是同一件事）
  setScope(e){
    const v=e.currentTarget.dataset.value,s=this.state,inc=(s.includeTypes||[]).filter(k=>k!=='other');
    s.scope=v;s.includeTypes=v==='all'?inc.concat('other'):inc;
    this.setData({pos:0});this.dirty();this.refresh();
  },
  option(e){
    const {field,value}=e.currentTarget.dataset;
    this.state[field]=value;this.setData({pos:0});this.dirty();this.refresh();
  },
  city(e){this.state.city=+e.detail.value?this.data.cities[e.detail.value]:'';this.dirty();this.refresh();},
  caption(e){this.state.caption=e.detail.value;this.setData({capN:e.detail.value.length});this.dirty();this.preview();},
  turn(e){const pos=this.data.pos+Number(e.currentTarget.dataset.dir);if(pos>=0&&pos<this.data.count){this.setData({pos});this.preview();}},
  photos(){
    const a=this.data.photos;
    if(a.length>=9)return;
    wx.chooseImage({count:9-a.length,sizeType:['compressed'],sourceType:['album','camera'],success:r=>{
      const added=r.tempFilePaths.map(src=>({src,tag:''}));
      this.edited=true;this.setData({photos:a.concat(added).slice(0,9)});this.refresh();
    }});
  },
  tagPhoto(e){
    const i=+e.currentTarget.dataset.i,v=+e.detail.value,list=this.data.photos.slice();
    if(!list[i])return;
    list[i]={...list[i],tag:v?this.data.photoTags[v]:''};
    this.setData({photos:list});this.preview();
  },
  remove(e){this.setData({photos:this.data.photos.filter((_,i)=>i!==+e.currentTarget.dataset.i)});this.refresh();},
  copyShareLink(){
    if(!this.p||!this.data.count)return toast(t('先选片','Select a film first'));
    const url='https://sparrowcinema.org/#recap='+M.encodeRecap(this.p,M.clean(this.state,this.films),W.holder?W.holder():'',this.films);
    wx.setClipboardData({data:url,success:()=>toast(t('已复制分享链接','Share link copied'))});
  },
  // 把本届实看记进观影护照：只补还没盖章的片，不改已有的评分和日期
  async syncPassport(){
    const ids=this.state.here;
    if(!ids.length)return toast(t('还没有标成本届的片','No films marked here'));
    const missing=ids.filter(id=>!W.get(id));
    if(!missing.length)return toast(t('这些片护照里都有记录了','Already in your passport'));
    if(!await ask(t('把 '+missing.length+' 部还没盖章的片记进观影护照？已有的评分和日期不变。','Add '+missing.length+' unstamped films to your passport?')))return;
    const today=W.iso(new Date()),day=this.p.end&&this.p.end<today?this.p.end:(this.p.start&&this.p.start<=today?today:(this.p.start||today));
    W.setMany(missing.reduce((m,id)=>(m[id]={d:day,r:0,k:''},m),{}));
    this.fpOthers=null;this.fp=null;
    toast(t('已记进护照 '+missing.length+' 部','Added '+missing.length+' films'));
  },
  async cloud(e){
    const action=e.currentTarget.dataset.action;
    if(this.data.busy)return;
    const prompts={
      backup:t('用现在的选片、排名、城市和寄语覆盖这一届的微信云备份？照片不会上传。','Replace this edition’s cloud backup? Includes text and city, never photos.'),
      restore:t('用微信云备份替换现在的内容？','Replace your recap with the cloud copy?'),
      delete:t('删除这一届的云备份？手机上的内容保留。','Delete this cloud backup? Data on this phone stays.')
    };
    if(!await ask(prompts[action]))return;
    this.setData({busy:true});wx.showLoading({title:t('处理中','Working'),mask:true});
    try{
      const data={action:'festivalJournal',op:action,edition:this.id};
      if(action==='backup')data.value=M.clean(this.state,this.films);
      const {result}=await wx.cloud.callFunction({name:'plan',data});
      if(!result||!result.ok)throw Error('cloud');
      if(action==='restore'){
        const restored=M.clean(result.value,this.films);
        if(restored.here.length+restored.elsewhere.length!==result.value.here.length+result.value.elsewhere.length){
          wx.hideLoading();return toast(t('片单不全，暂不恢复','Incomplete film list'));
        }
        this.state=restored;this.undo=null;
        this.setData({pos:0,canUndo:false});this.dirty();this.refresh();
      }
      wx.hideLoading();toast(t('好了','Done'));
    }catch(err){wx.hideLoading();toast(t('云备份不可用或还没有创建','Cloud backup unavailable'));}
    finally{this.setData({busy:false});}
  },
  async output(e){
    let mode=e.currentTarget.dataset.value;
    if(this.data.busy||!this.data.count)return;
    this.persist();
    if(mode==='single'&&this.data.format==='1:1')mode='square';
    else if(mode==='single'&&this.data.format==='9:16')mode='story';
    else if(mode==='single'&&this.data.format==='long')mode='long';
    this.setData({busy:true});let done=0,urls=[];
    try{
      wx.showLoading({title:t('正在排版','Rendering'),mask:true});
      const result=await Draw.files(this,mode);urls=result.urls;
      wx.hideLoading();
      if(result.missing&&!await ask(t(result.missing+' 张海报没加载出来，用片名代替继续？','Use titles for missing posters?')))return;
      if(mode==='single')return wx.previewImage({urls});
      if(urls.length>1&&!await ask(t('按顺序把 '+urls.length+' 张图存进相册？','Save '+urls.length+' images to your album?')))return;
      for(const filePath of urls){
        if(this.dead)return;
        wx.showLoading({title:(done+1)+' / '+urls.length,mask:true});
        await new Promise((success,fail)=>wx.saveImageToPhotosAlbum({filePath,success,fail}));done++;
      }
      wx.hideLoading();toast(t('已存进相册','Saved to album'));
    }catch(err){
      wx.hideLoading();
      if(this.dead)return;
      if(urls.length){
        if(await ask(t('已存 '+done+' 张。可以检查相册权限，或者打开剩下的图长按保存。','Saved '+done+'. Preview remaining images to save manually?')))wx.previewImage({urls:urls.slice(done)});
      }else toast(t('没存成功，可以先存单页试试','Try saving a single page'));
    }finally{if(!this.dead)this.setData({busy:false});}
  }
});
