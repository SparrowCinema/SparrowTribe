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
const ask=content=>new Promise(resolve=>wx.showModal({title:t('我的影展总结','Festival journal'),content,success:r=>resolve(r.confirm),fail:()=>resolve(false)}));
Page({
  data:{en:false,mode:'pick',format:'3:4',rows:[],photos:[],pos:0,count:0,query:'',filter:'all',top:[],rest:[],cities:[],busy:false,
    syncPassport:false,picksOpen:false,deckOpen:false,typesOpen:false,deckRows:[],typeRows:[],filmNames:[],filmIds:[],photoTags:[],picks:{},pickLabels:{},
    posterTone:'dark',coverSource:'poster',coverFocus:'center'},
  onLoad(q){
    this.id=q.id;this.seq=0;this.cache=new Map();
    const en=I.isEn();
    this.setData({en,photoTags:[t('无标签','No tag'),...Print.PHOTO_TAGS.map(([zh,e])=>en?e:zh)]});
    wx.setNavigationBarTitle({title:t('我的影展总结','Festival journal')});
    this.off=app.onData(()=>{if(!this.p||!this.edited)this.init();});
    this.init();
  },
  init(){
    const data=app.globalData.data;
    if(!data||!data.films)return;
    const idx=U.index(data),p=idx.PG[this.id];
    if(!p||!Scope.eligible(p))return;
    const info=M.edition(p,data,idx,W.all());
    if(!info.films.length)return;
    if(!app.globalData.full&&info.saved){
      const saved=M.read(p.id),ids=new Set(info.films.map(f=>f.id));
      if([...saved.here,...saved.elsewhere].some(id=>!ids.has(id)))return;
    }
    this.p=p;this.state=info.state;this.shows=info.shows||[];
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
    this.rows=this.films.map(f=>{
      const title=(!I.isEn()&&p.filmTitles&&p.filmTitles[f.id])||f.cn;
      return {id:f.id,title:[title,f.version].filter(Boolean).join(' · '),sub:[f.dir,f.year].filter(Boolean).join(' · '),
        src:U.thumb(f),hay:[title,f.cn,f.en,f.dir,(p.sections||{})[f.id],f.section].join(' ').toLowerCase()};
    });
    this.cards=new Map(this.rows.map(r=>[r.id,{id:r.id,title:r.title,src:r.src}]));
    const filmIds=['',...this.rows.map(r=>r.id)];
    const filmNames=[t('跳过 / 不填','Skip'),...this.rows.map(r=>r.title)];
    this.setData({name:p.name,total:this.films.length,cities:[t('未指定城市','No city'),...info.cities],saved:info.saved,filmIds,filmNames});
    this.refresh();
  },
  onReady(){Draw.canvas(this,'#preview').then(n=>{this.node=n;this.preview();}).catch(()=>toast(t('画布不可用','Canvas unavailable')));},
  onUnload(){this.dead=true;this.seq++;clearTimeout(this.timer);this.off&&this.off();this.cache.clear();},
  onShareAppMessage(){return {title:this.p?this.p.name+' · '+t('生成你的影展总结','Create your recap'):t('麻雀观影护照','Film Passport'),path:'/pages/programme/programme?id='+encodeURIComponent(this.id)};},
  model(){
    return {...M.printModel(this.state,this.lookup,{watched:W.all(),shows:this.shows||[],filmTypes:this.filmTypes,holderName:W.holder?W.holder():'',holderPhotoSrc:W.photo?W.photo():''}),p:this.p,photos:this.data.photos,en:this.data.en,seq:this.seq};
  },
  refresh(){
    const s=this.state,all=new Set(s.here),others=new Set(s.elsewhere),rank=new Set(s.top);
    const q=this.data.query.trim().toLowerCase(),filter=this.data.filter;
    this.visible=this.rows.filter(r=>r.hay.includes(q)&&(filter==='all'||(filter==='here'?all:others).has(r.id)));
    const rows=this.visible.map(r=>({...this.cards.get(r.id),sub:r.sub,here:all.has(r.id),other:others.has(r.id)}));
    const count=Print.pages(this.model()).length;
    const labelMap=new Map(Print.DECK_ITEMS.map(([k,zh,e])=>[k,this.data.en?e:zh]));
    const hid=new Set(s.deckHidden||[]);
    const deckRows=(s.deckOrder||Print.DECK_DEFAULT).map((k,i,arr)=>({id:k,label:labelMap.get(k)||k,on:!hid.has(k),first:i===0,last:i===arr.length-1}));
    const inc=new Set(s.includeTypes||[]);
    const typeRows=M.SCREENING_TYPES.map(([k,zh,e])=>({id:k,label:this.data.en?e:zh,on:inc.has(k)}));
    const pickLabels={};
    for(const [k,,,type] of Print.PICK_FIELDS){
      const v=(s.picks||{})[k]||'';
      if(type==='film')pickLabels[k]=v&&this.cards.get(v)?this.cards.get(v).title:v;
      else pickLabels[k]=v;
    }
    this.setData({rows,here:all.size,elsewhere:others.size,percent:((all.size+others.size)*100/this.films.length).toFixed(1),
      top:s.top.map(id=>this.cards.get(id)),rest:s.here.filter(id=>!rank.has(id)).map(id=>this.cards.get(id)),
      styleId:s.style,posterTone:s.posterTone||'dark',coverSource:s.coverSource||'poster',coverFocus:s.coverFocus||'center',
      city:s.city,caption:s.caption,scope:s.scope,count,pos:Math.max(0,Math.min(count-1,this.data.pos)),
      deckRows,typeRows,picks:s.picks||{},pickLabels});
    this.preview();
  },
  preview(){
    if(!this.node||!this.p||this.dead||this.data.mode!=='edit')return;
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
  dirty(){this.edited=true;this.setData({saved:false});},
  search(e){this.setData({query:e.detail.value});this.refresh();},
  filter(e){this.setData({filter:e.currentTarget.dataset.value});this.refresh();},
  switchMode(e){
    if(!this.p)return;
    const mode=e.currentTarget.dataset.value;
    if(mode==='edit'&&!this.state.here.length&&this.state.elsewhere.length)this.state.scope='all';
    this.seq++;clearTimeout(this.timer);this.setData({mode,pos:0});this.refresh();wx.pageScrollTo({scrollTop:0,duration:0});
  },
  setFormat(e){
    this.setData({format:e.currentTarget.dataset.value,pos:0});this.preview();
  },
  togglePanel(e){
    const k=e.currentTarget.dataset.panel;
    this.setData({[k]:!this.data[k]});
  },
  toggleSync(){this.setData({syncPassport:!this.data.syncPassport});},
  syncFromPassport(){
    const data=app.globalData.data;if(!data||!this.p)return;
    const idx=U.index(data),fresh=M.edition(this.p,data,idx,W.all());
    const ids=fresh.state.here.concat(fresh.state.elsewhere);
    if(!ids.length)return toast(t('护照暂无本届片单记录','No passport records for this edition'));
    this.undo={here:this.state.here.slice(),elsewhere:this.state.elsewhere.slice(),top:this.state.top.slice()};
    if(fresh.state.here.length)M.change(this.state,fresh.state.here,'here');
    if(fresh.state.elsewhere.length)M.change(this.state,fresh.state.elsewhere.filter(id=>!this.state.here.includes(id)),'elsewhere');
    this.setData({canUndo:true});this.dirty();this.refresh();toast(t('已从护照同步 '+ids.length+' 部','Synced '+ids.length+' from passport'));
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
        if(!here.length&&!elsewhere.length)return toast(t('未匹配到本届片单影片','No matching films in CSV'));
        this.undo={here:this.state.here.slice(),elsewhere:this.state.elsewhere.slice(),top:this.state.top.slice()};
        if(here.length)M.change(this.state,here,'here');
        if(elsewhere.length)M.change(this.state,elsewhere.filter(id=>!this.state.here.includes(id)),'elsewhere');
        this.setData({canUndo:true});this.dirty();this.refresh();
        toast(t('已导入 '+(here.length+elsewhere.length)+' 部','Imported '+(here.length+elsewhere.length)+' films'));
      }catch(e){toast(t('CSV 读取失败，请选 Letterboxd 导出文件','Could not read CSV'));}
    }});
  },
  pickFilm(e){
    const k=e.currentTarget.dataset.field,idx=+e.detail.value;
    this.state.picks=this.state.picks||{};
    this.state.picks[k]=this.data.filmIds[idx]||'';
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
    this.state.deckHidden=h;this.dirty();this.refresh();
  },
  deckMove(e){
    const id=e.currentTarget.dataset.id,dir=Number(e.currentTarget.dataset.dir),ord=this.state.deckOrder||Print.DECK_DEFAULT.slice();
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
  copyShareLink(){
    if(!this.p||!this.data.count)return toast(t('请先选片','Select a film first'));
    const url='https://sparrowcinema.org/#recap='+M.encodeRecap(this.p,M.clean(this.state,this.films),W.holder?W.holder():'');
    wx.setClipboardData({data:url,success:()=>toast(t('已复制分享网页链接','Share link copied'))});
  },
  select(e){
    const {id,kind}=e.currentTarget.dataset,s=this.state;
    const ids=id?[id]:this.visible.map(r=>r.id);
    if(!ids.length)return;
    this.undo={here:s.here.slice(),elsewhere:s.elsewhere.slice(),top:s.top.slice()};
    M.change(s,ids,id&&s[kind].includes(id)?'':kind);
    this.setData({canUndo:true});this.dirty();this.refresh();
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
    else return toast(t('最多选择十部','Up to ten favourites'));
    this.dirty();this.refresh();
  },
  option(e){
    const {field,value}=e.currentTarget.dataset;
    this.state[field]=value;this.setData({pos:0});this.dirty();this.refresh();
  },
  city(e){this.state.city=+e.detail.value?this.data.cities[e.detail.value]:'';this.dirty();this.refresh();},
  caption(e){this.state.caption=e.detail.value;this.dirty();this.preview();},
  turn(e){const pos=this.data.pos+Number(e.currentTarget.dataset.dir);if(pos>=0&&pos<this.data.count){this.setData({pos});this.preview();}},
  photos(){
    const a=this.data.photos;
    if(a.length>=9)return;
    wx.chooseImage({count:9-a.length,sizeType:['compressed'],sourceType:['album','camera'],success:r=>{
      const added=r.tempFilePaths.map(src=>({src,tag:''}));
      this.edited=true;this.setData({photos:a.concat(added).slice(0,9),pos:999});this.refresh();
    }});
  },
  tagPhoto(e){
    const i=+e.currentTarget.dataset.i,v=+e.detail.value,list=this.data.photos.slice();
    if(!list[i])return;
    list[i]={...list[i],tag:v?this.data.photoTags[v]:''};
    this.setData({photos:list});this.preview();
  },
  remove(e){this.setData({photos:this.data.photos.filter((_,i)=>i!==+e.currentTarget.dataset.i)});this.refresh();},
  save(){
    try{
      const cleaned=M.clean(this.state,this.films);
      M.write(this.id,cleaned);
      let note=t('已保存到本机，不含照片','Saved locally without photos');
      if(this.data.syncPassport){
        const ids=cleaned.scope==='all'?cleaned.here.concat(cleaned.elsewhere):cleaned.here;
        const today=W.iso(new Date()),defDay=this.p.end&&this.p.end<today?this.p.end:(this.p.start&&this.p.start<=today?today:(this.p.start||today));
        let added=0;
        for(const id of ids){
          if(W.get(id))continue;
          W.set(id,{d:defDay,r:0,k:''});added++;
        }
        note=added?t('已保存并补记 '+added+' 部到护照','Saved & added '+added+' to passport'):t('已保存 · 护照均已有记录','Saved · already in passport');
      }
      this.edited=true;this.setData({saved:true});toast(note);
    }catch(e){toast(t('未能保存，请检查本机空间','Storage unavailable'));}
  },
  async cloud(e){
    const action=e.currentTarget.dataset.action;
    if(this.data.busy)return;
    const prompts={
      backup:t('用当前选片、排名、城市与寄语覆盖本届微信云备份？不上传照片。','Replace this edition’s cloud backup? Includes text and city, never photos.'),
      restore:t('用微信云备份替换当前编辑内容？保存到本机后生效。','Replace your draft with the cloud copy? Save locally to keep it.'),
      delete:t('删除本届云备份？本机内容保留。','Delete this cloud backup? Local data stays.')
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
      wx.hideLoading();toast(t('操作成功','Done'));
    }catch(err){wx.hideLoading();toast(t('云备份不可用或尚未创建','Cloud backup unavailable'));}
    finally{this.setData({busy:false});}
  },
  async output(e){
    let mode=e.currentTarget.dataset.value;
    if(this.data.busy||!this.data.count)return;
    if(mode==='single'&&this.data.format==='1:1')mode='square';
    else if(mode==='single'&&this.data.format==='9:16')mode='story';
    else if(mode==='single'&&this.data.format==='long')mode='long';
    this.setData({busy:true});let done=0,urls=[];
    try{
      wx.showLoading({title:t('正在排版','Rendering'),mask:true});
      const result=await Draw.files(this,mode);urls=result.urls;
      wx.hideLoading();
      if(result.missing&&!await ask(t(result.missing+' 张海报加载失败，用片名替代继续？','Use titles for missing posters?')))return;
      if(mode==='single')return wx.previewImage({urls});
      if(urls.length>1&&!await ask(t('将按顺序保存 '+urls.length+' 张图片到系统相册，是否继续？','Save '+urls.length+' images to your album?')))return;
      for(const filePath of urls){
        if(this.dead)return;
        wx.showLoading({title:(done+1)+' / '+urls.length,mask:true});
        await new Promise((success,fail)=>wx.saveImageToPhotosAlbum({filePath,success,fail}));done++;
      }
      wx.hideLoading();toast(t('已保存到相册','Saved to album'));
    }catch(err){
      wx.hideLoading();
      if(this.dead)return;
      if(urls.length){
        if(await ask(t('已保存 '+done+' 张。可检查相册权限，或预览剩余图片并长按保存。','Saved '+done+'. Preview remaining images to save manually?')))wx.previewImage({urls:urls.slice(done)});
      }else toast(t('导出失败，请尝试单页预览','Try single-page preview'));
    }finally{if(!this.dead)this.setData({busy:false});}
  }
});
