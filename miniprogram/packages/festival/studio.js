const app=getApp();
const U=require('../../utils/util.js');
const W=require('../../utils/watched.js');
const I=require('../../utils/i18n.js');
const Scope=require('../../utils/festival-scope.js');
const M=require('./model.js');
const Print=require('./print.js');
const Draw=require('./draw.js');
const t=(zh,en)=>I.isEn()?en:zh;
const toast=title=>wx.showToast({title,icon:'none'});
const ask=content=>new Promise(resolve=>wx.showModal({title:t('我的影展总结','Festival journal'),content,success:r=>resolve(r.confirm),fail:()=>resolve(false)}));
Page({
  data:{en:false,mode:'pick',rows:[],photos:[],pos:0,count:0,query:'',filter:'all',top:[],rest:[],cities:[],busy:false},
  onLoad(q){
    this.id=q.id;this.seq=0;this.cache=new Map();
    this.setData({en:I.isEn()});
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
    this.p=p;this.state=info.state;
    this.films=info.films;
    this.lookup=new Map(this.films.map(f=>[f.id,f]));
    this.rows=this.films.map(f=>{
      const title=(!I.isEn()&&p.filmTitles&&p.filmTitles[f.id])||f.cn;
      return {id:f.id,title:[title,f.version].filter(Boolean).join(' · '),sub:[f.dir,f.year].filter(Boolean).join(' · '),
        src:U.thumb(f),hay:[title,f.cn,f.en,f.dir,(p.sections||{})[f.id],f.section].join(' ').toLowerCase()};
    });
    this.cards=new Map(this.rows.map(r=>[r.id,{id:r.id,title:r.title,src:r.src}]));
    this.setData({name:p.name,total:this.films.length,cities:[t('未指定城市','No city'),...info.cities],saved:info.saved});
    this.refresh();
  },
  onReady(){Draw.canvas(this,'#preview').then(n=>{this.node=n;this.preview();}).catch(()=>toast(t('画布不可用','Canvas unavailable')));},
  onUnload(){this.dead=true;this.seq++;clearTimeout(this.timer);this.off&&this.off();this.cache.clear();},
  onShareAppMessage(){return {title:this.p?this.p.name+' · '+t('生成你的影展总结','Create your recap'):t('麻雀观影护照','Film Passport'),path:'/pages/programme/programme?id='+encodeURIComponent(this.id)};},
  model(){return {...M.printModel(this.state,this.lookup),p:this.p,photos:this.data.photos,en:this.data.en,seq:this.seq};},
  refresh(){
    const s=this.state,all=new Set(s.here),others=new Set(s.elsewhere),rank=new Set(s.top);
    const q=this.data.query.trim().toLowerCase(),filter=this.data.filter;
    this.visible=this.rows.filter(r=>r.hay.includes(q)&&(filter==='all'||(filter==='here'?all:others).has(r.id)));
    const rows=this.visible.map(r=>({...this.cards.get(r.id),sub:r.sub,here:all.has(r.id),other:others.has(r.id)}));
    const count=Print.pages(this.model()).length;
    this.setData({rows,here:all.size,elsewhere:others.size,percent:((all.size+others.size)*100/this.films.length).toFixed(1),
      top:s.top.map(id=>this.cards.get(id)),rest:s.here.filter(id=>!rank.has(id)).map(id=>this.cards.get(id)),
      styleId:s.style,city:s.city,caption:s.caption,scope:s.scope,count,pos:Math.max(0,Math.min(count-1,this.data.pos))});
    this.preview();
  },
  preview(){
    if(!this.node||!this.p||this.dead||this.data.mode!=='edit')return;
    clearTimeout(this.timer);
    const seq=++this.seq;
    this.timer=setTimeout(async()=>{
      const m=this.model(),part=Print.pages(m)[this.data.pos];
      if(!part)return;
      try{
        const missing=await Draw.paint(this,this.node,m,part,0,1,true);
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
      this.edited=true;this.setData({photos:a.concat(r.tempFilePaths).slice(0,9),pos:999});this.refresh();
    }});
  },
  remove(e){this.setData({photos:this.data.photos.filter((_,i)=>i!==+e.currentTarget.dataset.i)});this.refresh();},
  save(){
    try{M.write(this.id,M.clean(this.state,this.films));this.edited=true;this.setData({saved:true});toast(t('已保存到本机，不含照片','Saved locally without photos'));}
    catch(e){toast(t('未能保存，请检查本机空间','Storage unavailable'));}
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
    const mode=e.currentTarget.dataset.value;
    if(this.data.busy||!this.data.count)return;
    if(mode==='long'&&this.data.count>9)return toast(t('超过九页，请保存组图','Use carousel for more than 9 pages'));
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
