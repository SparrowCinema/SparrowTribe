// 票根详情 / 编辑（2026-11-21 起独立成页，从收藏册 navigateTo 进来，系统返回手势与页面滚动都是原生的）。
// 预览：在隐藏画布上画好正面、背面，各存成一张图片（与收藏册缩略图同一条路，手机上稳定），
// 用 <image> 显示，倾斜、翻面用 CSS 3D 变换完成，高光是一层随手指移动的渐变——不再逐帧在画布上重画。
// 参数：key=票根键（已收藏或待制作），film=影片id（没有观影记录时新建手工票根）。
const R=require('../../../utils/tickets.js');
// 票根背面验真二维码（2026-11-22）
try{R.setQR(require('../utils/qrcode.js').matrix);}catch(e){}
const TitleFont=require('../utils/ticket-font.js');
const REVEALED='sk-ticket-revealed';
const revealedSet=()=>{try{return wx.getStorageSync(REVEALED)||{};}catch(e){return {};}};
function markRevealed(key){
  if(!key)return;const set=revealedSet();set[key]=1;const keys=Object.keys(set);
  if(keys.length>6000)keys.slice(0,keys.length-6000).forEach(k=>delete set[k]);
  try{wx.setStorageSync(REVEALED,set);}catch(e){}
}
const Art=require('../../../utils/ticket-sketch.js');
const readArtPreference=key=>wx.getStorageSync(key);
const Tix=require('../../../utils/ticketstore.js');
const W=require('../../../utils/watched.js');
const U=require('../../../utils/util.js');
const MyP=require('../../../utils/myposter.js');
const I=require('../../../utils/i18n.js');
const CFG=require('../../../utils/cfg.js');
const Fx=require('../../../utils/fx.js'); // 拆盲盒开票的光点小动画
const app=getApp();
const SITE='https://sparrowcinema.org/';
const FACE_W=600,FAST_W=360,FACE_H=Math.round(FACE_W*R.H/R.W);
const say=phrase=>wx.showToast({title:I.tr(phrase),icon:'none'});
const stock=(w,h)=>wx.createOffscreenCanvas({type:'2d',width:w,height:h});
const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const artworkUrl=src=>/^(posters|images)\//i.test(src||'')?SITE+src:src;
// 票面改动（裁切 / 配图）的指纹：和上次保存时不同才点亮「保存」
const artSig=d=>[d.crop,d.art].join('|');
const sigOf=(row,side)=>[side,row.layout||Art.normalizeLayout(),side==='front'?row.artStyle:'',side==='front'?row.artStrength:'',row.layout==='poster'?row.holder||'':'',R.lookSig(row.look),row.crop,row.art,row.title,row.subtitle,row.date,row.time,row.venue,row.hall,row.city,row.seat,row.format,row.programme,row.section,R.collectSig(row)].join('¦');
function canvas(page,id){return new Promise(resolve=>wx.createSelectorQuery().in(page).select('#'+id).fields({node:true}).exec(r=>resolve(r&&r[0]&&r[0].node||null)));}
function image(node,src){
  return new Promise(resolve=>{
    if(!src||!node||!node.createImage)return resolve(null);
    const im=node.createImage();
    const done=v=>{clearTimeout(timer);im.onload=im.onerror=null;resolve(v);};
    const timer=setTimeout(()=>done(null),6000);
    im.onload=()=>done(im);im.onerror=()=>done(null);im.src=artworkUrl(src);
  });
}

Page({
  data:{i:{},ps:'',ok:false,draft:{},seatMode:'num',seatRow:'',seatCol:'',seatLetters:R.SEAT_LETTERS,seatPresets:R.SEAT_PRESETS,seatLetterIdx:0,seatColFocus:false,front:true,frontImg:'',backImg:'',turnReq:{side:'front',n:0},tiltReq:{n:0},edge:'',shine:'metal',fx:'none',layoutMode:Art.normalizeLayout(),layersF:[],layersB:[],craftChips:[],custom:false,revealing:false,
    arts:[],artIndex:0,layoutLabels:[],layoutIndex:0,artStyleLabels:[],artStyleIndex:0,shows:[],showIdx:-1,existing:false,linked:false,loading:false,busy:true,artDirty:false,ocrBusy:false,ocrMode:'wx',ocrTone:'',ocrMsg:'',ocrCanRetryAi:false},
  seatStateOf(seat){
    const sp=R.parseSeat(seat);
    const idx=sp.mode==='alpha'?Math.max(0,R.SEAT_LETTERS.indexOf(sp.row)):0;
    return {seatMode:sp.mode,seatRow:sp.row,seatCol:sp.col,seatLetterIdx:idx};
  },
  onLoad(q){
    this._albumArtStyle=Art.normalize();
    this._albumLayout=Art.normalizeLayout();
    this._posterPrefs=Art.readPoster(readArtPreference);
    try{this._albumArtStyle=Art.normalize(readArtPreference(Art.storageKey));this._albumLayout=Art.normalizeLayout(readArtPreference(Art.layoutStorageKey));}catch(_){}
    this._ready=true;this._turn=0;this._cache=new Map();this._lastOcrImg=null;
    CFG.bind(this);this.setData({i:I.dict(),layoutLabels:Art.ticketLayoutOptions.map(o=>I.tr(o.label)),artStyleLabels:Art.filmStyleOptions.map(style=>I.tr(style.label))});
    this.data_=app.globalData.data;this.idx=U.index(this.data_);this.base=Tix.baseFor(this.data_,this.idx);
    const key=q.key?decodeURIComponent(q.key):'',film=q.film?decodeURIComponent(q.film):'';
    const built=Tix.build(this.data_,this.idx),views=Tix.viewings(this.idx);
    let row=null,original='';
    const fresh=item=>{const r=R.build([item],{[item.key]:{t:Date.now()}},this.base).tickets[0];return r;};
    if(key){
      const have=built.tickets.find(r=>r.key===key);
      if(have){row={...have,look:{...have.look}};original=key;}
      else{const item=views.find(x=>x.key===key);if(item)row=fresh(item);}
    }else if(film&&this.idx.F[film]){
      const mine=views.filter(x=>x.filmId===film).sort((a,b)=>b.view.d.localeCompare(a.view.d));
      // 每次观影一张：打开最近一次观影的票根（没做过就新建）
      const item=mine[0];
      const have=item&&built.tickets.find(r=>r.key===item.key);
      if(have){row={...have,look:{...have.look}};original=item.key;}
      else if(item)row=fresh(item);
      else{
        // 先找这部电影以前做过、现在没对上观影记录的票根（比如移出过护照），接着编辑它
        const st=Tix.all(),old=Object.keys(st).filter(k=>k.startsWith(film+'|')&&!st[k].del&&R.parseKey(k)).sort((x,y)=>(st[y].t||0)-(st[x].t||0))[0];
        const prev=old&&R.draft(old,st[old],this.base);
        if(prev){row=prev;original=old;}
        else{const k=Tix.freeKey(film,iso(new Date()),this.idx);const r=k&&R.draft(k,{t:Date.now()},this.base);if(r){row=r;}}}
    }
    if(!row){say('找不到这张票根');setTimeout(()=>wx.navigateBack({fail:()=>wx.redirectTo({url:'/packages/collect/tickets/tickets'})}),600);return;}
    const item=row.linked?views.find(x=>x.key===row.key):null;
    this._view=item?item.view:null;this._original=original;
    this.setup(row);
    this._agOff=Tix.onAutograph&&Tix.onAutograph(()=>{if(!this._ready||!this._draft)return;const fresh=Tix.build(this.data_,this.idx).tickets.find(r=>r.key===this._draft.key);if(fresh){this._draft.autographs=fresh.autographs||[];this.renderFaces();}});
    wx.setNavigationBarTitle({title:I.tr(original?'编辑票根':'新票根')});
  },
  onShow(){CFG.chrome();this.startTilt();},
  onHide(){this.stopTilt();},
  onUnload(){Fx.leave(this);this.stopTilt();this._ready=false;this._turn++;this._lastOcrImg=null;this.__cfgOff&&this.__cfgOff();this._agOff&&this._agOff();},
  startTilt(){
    if(!wx.startAccelerometer||!wx.onAccelerometerChange||this._tiltOn)return;
    this._tiltOn=true;this._tiltN=0;this._tiltBx=null;this._tiltBy=null;this._tiltAt=0;
    this._tiltCb=res=>{
      if(!this._ready||!res)return;
      const now=Date.now();if(now-this._tiltAt<110)return;this._tiltAt=now;
      const x=Number(res.x)||0,y=Number(res.y)||0;
      if(this._tiltBx===null){this._tiltBx=x;this._tiltBy=y;return;}
      const dx=x-this._tiltBx,dy=y-this._tiltBy;
      this._tiltBx+=dx*0.03;this._tiltBy+=dy*0.03;
      const lit=Math.hypot(dx,dy)>0.06;
      this.setData({tiltReq:{n:++this._tiltN,dy:Math.round(dx*26*10)/10,dx:Math.round(dy*20*10)/10,lit}});
    };
    try{wx.onAccelerometerChange(this._tiltCb);wx.startAccelerometer({interval:'ui'});}catch(e){this._tiltOn=false;}
  },
  stopTilt(){
    if(!this._tiltOn)return;
    this._tiltOn=false;
    try{if(wx.offAccelerometerChange&&this._tiltCb)wx.offAccelerometerChange(this._tiltCb);wx.stopAccelerometer&&wx.stopAccelerometer();}catch(e){}
    this._tiltCb=null;
  },
  setup(row){
    if(row.art)row.art=artworkUrl(row.art);
    this._draft=row;
    // 拆盲盒（2026-11-22）：本机第一次打开这张票根时先亮背面，再自动翻到正面揭晓（已拆过的键存在本机 sk-ticket-revealed）
    this._reveal=revealedSet()[row.key]?'':'pending';
    const style=Art.readFilmStyles(readArtPreference).get(row.filmId)||'';
    this._artStyle=style||this._albumArtStyle;
    const lay=Art.readTicketLayouts(readArtPreference).get(row.key)||'';
    this._layout=lay||this._albumLayout;
    this._artSaved=this._original?artSig(row):'';
    this._art=[...(row.arts||[])].map(artworkUrl);
    if(row.art&&!this._art.includes(row.art))this._art.unshift(row.art);
    // 场次：手工票根列出本片全部场次；来自观影记录的只列当天
    this._shows=(this.data_.shows||[]).filter(x=>x.id===row.filmId).map(x=>{const v=this.idx.VN[x.v];return {date:iso(U.showDate(x)),time:x.t,venue:(v&&v.name)||'',hall:this.idx.hallName(x)||'',city:(v&&v.city)||''};})
      .filter(x=>!row.linked||x.date===row.date).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
    this.setData({ok:true,draft:row,...this.seatStateOf(row.seat),seatColFocus:false,existing:!!this._original,artDirty:!this._original,linked:!!row.linked,
      ...this.posterState(),layoutMode:this._layout,layoutIndex:Art.ticketLayoutOptions.findIndex(option=>option.id===lay),
      artStyleIndex:Art.filmStyleOptions.findIndex(option=>option.id===style),
      arts:this._art.map((a,i)=>{const l=MyP.label(this.idx.F[row.filmId],a)||'海报 '+(i+1);return /^海报 \d+$/.test(l)?I.tr('海报')+' '+l.slice(3):I.tr(l);}),artIndex:Math.max(0,this._art.indexOf(row.art)),
      shows:this._shows.map(x=>`${x.date.slice(5).replace('-','/')} ${x.time} · ${x.venue}${x.hall?' '+x.hall:''}`),showIdx:this.showIndex(),
      craftChips:R.craftSpec(row,I.tr).chips,
      shine:R.shineOf(row.look.finish).kind},()=>this.renderFaces());
  },
  showIndex(){const d=this._draft;return this._shows.findIndex(x=>x.date===d.date&&x.time===d.time&&x.venue===d.venue);},
  renderRow(){
    const art=this._layout==='poster'?Art.posterFields(this._posterPrefs,this._draft.key):{artStyle:this._artStyle};
    if(this._layout==='poster'&&this._previewPower!=null)art.artStrength=this._previewPower;
    return {...this._draft,...art,layout:this._layout,holder:typeof W.holder==='function'?W.holder():''};
  },
  // ——— 预览：画成图片 ———
  // fast：拖动裁切时用，导出一张较小的图（编码快很多），松手后再画清晰的
  async faceImage(node,side,turn,fast){
    const row=this.renderRow(),sig=sigOf(row,side)+(fast?'¦fast':'');
    if(this._cache.has(sig))return this._cache.get(sig);
    let art=null;
    if(side==='front'&&row.art){
      if(this._artSrc!==row.art){this._artSrc=row.art;this._artImage=image(node,row.art);}
      art=await this._artImage;
    }
    await TitleFont.ready();
    if(turn!==this._turn||!this._ready)return '';
    node.width=FACE_W;node.height=FACE_H;
    const ctx=node.getContext('2d');
    ctx.clearRect(0,0,FACE_W,FACE_H);
    R.draw(ctx,row,side,art,{x:0,y:0,w:FACE_W,h:FACE_H},stock);
    const path=await new Promise(resolve=>wx.canvasToTempFilePath({canvas:node,fileType:'png',...(fast?{destWidth:FAST_W,destHeight:Math.round(FAST_W*FACE_H/FACE_W)}:{}),success:r=>resolve(r.tempFilePath),fail:()=>resolve('')},this));
    if(path&&turn===this._turn&&this._ready){this._cache.set(sig,path);if(this._cache.size>24)this._cache.delete(this._cache.keys().next().value);}
    return path;
  },
  // 工艺反光层：每面最多四层——底箔反光、最多两项烫印增效（同一张工艺遮罩）、隐形底纹（正面在海报上、遮罩从海报算出；背面铺满背面）。
  // 遮罩画在隐藏画布上转成 data URI 给 .te-fx 当 mask-image；尺寸小即可（210px 宽）
  async fxLayers(node,side,turn){
    const row=this.renderRow(),base=R.fxOf(row.look.finish),extras=R.parseCraft(row.look.craft).foil.filter(fx=>fx!==base);
    const sig=sigOf(row,side)+'¦fx';
    if(this._cache.has(sig))return this._cache.get(sig);
    const art=side==='front'&&row.art?await this._artImage:null;
    if(turn!==this._turn||!this._ready)return [];
    const w=210,h=Math.round(w*R.H/R.W),layers=[];
    const snap=paint=>{node.width=w;node.height=h;const ctx=node.getContext('2d');ctx.clearRect(0,0,w,h);try{return paint(ctx)?node.toDataURL('image/png'):'';}catch(e){return '';}};
    if(base!=='none'||extras.length){
      const m=snap(ctx=>R.foilMask(ctx,row,side,{x:0,y:0,w,h},stock,!!art));
      if(m){if(base!=='none')layers.push({i:'b',fx:base,k:1,m});extras.forEach((fx,idx)=>layers.push({i:'e'+idx,fx,k:idx?.6:.72,m}));}
    }
    if(art){
      let mask=null;try{mask=R.artMask(row,art,stock,w);}catch(e){mask=null;}
      const m=mask&&snap(ctx=>{ctx.drawImage(mask,0,0,w,h);return true;});
      if(m)layers.push({i:'a',fx:mask.fx,k:1,m});
    }
    if(side==='front'){
      let mask=null;try{mask=R.stubMask(row,stock,w);}catch(e){mask=null;}
      const m=mask&&snap(ctx=>{ctx.drawImage(mask,0,0,w,h);return true;});
      if(m)layers.push({i:'s',fx:mask.fx,k:1,m});
    }
    if(side==='back'){
      let mask=null;try{mask=R.backMask(row,stock,w);}catch(e){mask=null;}
      const m=mask&&snap(ctx=>{ctx.drawImage(mask,0,0,w,h);return true;});
      if(m)layers.push({i:'k',fx:mask.fx,k:1,m});
    }
    if(turn===this._turn)this._cache.set(sig,layers);
    return layers;
  },
  async renderFaces(first=this.data.front?'front':'back'){
    if(!this._draft||!this._ready)return;
    const turn=++this._turn;
    let node=null;
    for(let i=0;i<10&&!node;i++){node=await canvas(this,'te-worker');if(!node)await new Promise(r=>setTimeout(r,60));if(turn!==this._turn)return;}
    if(!node)return;
    this.setData({busy:true});
    // 先画当前看的一面，另一面随后补上
    const second=first==='front'?'back':'front';
    for(const side of [first,second]){
      if(turn!==this._turn||!this._ready)return;
      const path=await this.faceImage(node,side,turn);
      if(turn!==this._turn||!this._ready)return;
      if(path)this.setData({[side==='front'?'frontImg':'backImg']:path});
    }
    const styled=this.renderRow();
    const {kind,fx}=R.shineOf(styled.look.finish);
    const layersF=await this.fxLayers(node,'front',turn),layersB=await this.fxLayers(node,'back',turn);
    if(turn!==this._turn||!this._ready)return;
    const custom=R.lookSig(this._draft.look)!==R.lookSig(R.sanitize({...this._draft,look:null}).look);
    const patch={busy:false,shine:kind,fx,layoutMode:this._layout,layersF,layersB,craftChips:R.craftSpec(styled,I.tr).chips,custom,edge:R.edgeOf(styled),turnReq:{...this.data.turnReq,kind,fx}};
    if(this._reveal==='pending'){
      this._reveal='running';this._turnN=(this._turnN||0)+1;patch.turnReq={side:'back',n:this._turnN,kind,fx,snap:1};patch.front=false;
      const key=this._draft.key;
      setTimeout(()=>{
        if(!this._ready)return;
        this.setData({revealing:true});this.turnTo('front');
        Fx.play(this,'reveal',{at:'#te-card',k:1.15,min:200,max:420,pal:this._draft&&this._draft.hidden?{ink:CFG.isDark()?'#d8b46a':'#b8892f'}:null});
        setTimeout(()=>{if(this._ready){this._reveal='done';this.setData({revealing:false});}markRevealed(key);},2000);
        if(this._draft&&this._draft.hidden)setTimeout(()=>{if(this._ready)wx.showToast({title:I.tr('开出隐藏款 · 1/1 孤品'),icon:'none'});},900);
      },750);
    }
    this.setData(patch);
  },
  // 拖动裁切时实时预览（与网页一致）：只重画正面，上一张还没画完就只记下「还要再画」，画完立刻按最新位置再画一张，
  // 不会排队堆积，也不用等手指停下；松手（bindchange）后再按原来的流程画清晰的正反面
  async liveCrop(){
    if(this._liveBusy){this._livePending=true;return;}
    this._liveBusy=true;
    try{
      do{
        this._livePending=false;
        const turn=++this._turn,node=await canvas(this,'te-worker');
        if(!node||turn!==this._turn||!this._ready)break;
        const path=await this.faceImage(node,'front',turn,true);
        if(path&&turn===this._turn&&this._ready)this.setData({frontImg:path});
      }while(this._livePending&&this._ready);
    }finally{this._liveBusy=false;}
  },
  soon(ms){clearTimeout(this._soonT);this._soonT=setTimeout(()=>this.renderFaces(),ms);},
  // ——— 360° 转动（turn.wxs 在视图层跟手，这里只发请求、收结果） ———
  turnTo(side){this._turnN=(this._turnN||0)+1;this.setData({turnReq:{side,n:this._turnN,kind:this.data.shine,fx:this.data.fx}});},
  flip(){this.turnTo(this.data.front?'back':'front');},
  turned(e){const front=!!(e&&e.front);if(front!==this.data.front)this.setData({front});},
  setSide(e){if((e.currentTarget.dataset.side==='front')!==this.data.front)this.turnTo(e.currentTarget.dataset.side);},
  // ——— 编辑 ———
  reset(){this._draft.look=R.sanitize({...this._draft,look:null}).look;this.renderFaces();},
  changeField(e){
    const name=e.currentTarget.dataset.field,d=this._draft;
    d[name]=name==='crop'?Number(e.detail.value):e.detail.value;
    const patch={['draft.'+name]:d[name]};
    if(['date','time','venue'].includes(name))patch.showIdx=this.showIndex();
    if(name==='seat'){const sp=R.parseSeat(d.seat);patch.seatRow=sp.row;patch.seatCol=sp.col;}
    this.setData(patch);
    // 裁切只作用于正面海报：在看背面时拖动先翻回正面
    if(name==='crop'){this.artState();if(!this.data.front)this.turnTo('front');}
    if(name==='crop'&&e.type==='changing'){clearTimeout(this._soonT);this.liveCrop();return;}
    this.soon(name==='crop'?120:350);
  },
  // 座位快捷数字 / 字母排输入（123 / A-Z / 自填）：排号支持数字键盘或 A–Z 滚轮，座号直弹数字键盘，自动拼接「X排Y座」
  changeSeatPart(e){
    if(!this._draft)return;
    const part=e.currentTarget.dataset.part;
    const val=String((e.detail&&e.detail.value)||'').replace(/\D/g,'').slice(0,3);
    const mode=this.data.seatMode==='alpha'?'alpha':'num';
    const row=part==='row'?val:this.data.seatRow;
    const col=part==='col'?val:this.data.seatCol;
    const seat=R.composeSeat(row,col,mode);
    this._draft.seat=seat;
    this.setData({seatRow:row,seatCol:col,'draft.seat':seat});
    this.soon(300);
  },
  pickSeatLetter(e){
    if(!this._draft)return;
    const idx=Number(e.detail&&e.detail.value);
    const letter=R.SEAT_LETTERS[idx]||'';
    const col=this.data.seatCol;
    const seat=R.composeSeat(letter,col,'alpha');
    this._draft.seat=seat;
    this.setData({seatMode:'alpha',seatRow:letter,seatLetterIdx:idx>=0?idx:0,'draft.seat':seat,seatColFocus:!!(letter&&!col)});
    this.soon(200);
  },
  focusSeatCol(){this.setData({seatColFocus:true});},
  blurSeatCol(){if(this.data.seatColFocus)this.setData({seatColFocus:false});},
  toggleSeatMode(e){
    if(!this._draft)return;
    const mode=e.currentTarget.dataset.mode==='custom'?'custom':e.currentTarget.dataset.mode==='alpha'?'alpha':'num';
    if(mode==='custom'){this.setData({seatMode:'custom',seatColFocus:false});return;}
    const sp=R.parseSeat(this._draft.seat);
    const row=sp.mode===mode?sp.row:'';
    const col=sp.col||this.data.seatCol||'';
    const idx=mode==='alpha'?Math.max(0,R.SEAT_LETTERS.indexOf(row)):0;
    this.setData({seatMode:mode,seatRow:row,seatCol:col,seatLetterIdx:idx,seatColFocus:false});
  },
  tapSeatPreset(e){
    if(!this._draft)return;
    const preset=e.currentTarget.dataset.preset;
    const next=R.applySeatPreset(this._draft.seat,preset,I.tr);
    this._draft.seat=next;
    this.setData({'draft.seat':next});
    this.soon(200);
  },
  chooseShow(e){
    const x=this._shows[Number(e.detail.value)],d=this._draft;if(!x)return;
    if(!d.linked)d.date=x.date;
    Object.assign(d,{time:x.time,venue:x.venue,hall:x.hall,city:x.city});
    this.setData({draft:d,showIdx:Number(e.detail.value)});this.renderFaces();
  },
  // 拍照识票（2026-11-24，2026-11-25 新增 AI 识票增强）：支持微信识字（默认）与 Gemini AI 增强，AI 不可用时云函数自动回退微信识字
  scanTicket(e){
    if(this.data.ocrBusy||!this._draft)return;
    const mode=(e&&e.currentTarget&&e.currentTarget.dataset&&e.currentTarget.dataset.mode)==='ai'?'ai':'wx';
    if(!wx.cloud){
      this.setData({ocrBusy:false,ocrMode:mode,ocrTone:'warn',ocrCanRetryAi:false,ocrMsg:I.tr('当前环境暂不支持云端识票，请直接在下方手动填写。')});
      return;
    }
    wx.chooseMedia({
      count:1,mediaType:['image'],sizeType:['compressed'],sourceType:['camera','album'],
      success:res=>{
        const file=res&&res.tempFiles&&res.tempFiles[0];if(!file||!file.tempFilePath)return;
        this.setData({ocrBusy:true,ocrMode:mode,ocrTone:'',ocrCanRetryAi:false,ocrMsg:I.tr(mode==='ai'?'正在增强识别票面信息（仅本次识别，不保存图片）…':'正在识别票面文字…')});
        wx.getFileSystemManager().readFile({
          filePath:file.tempFilePath,encoding:'base64',
          success:rf=>{
            const ext=(file.tempFilePath.split('.').pop()||'jpg').toLowerCase();
            const contentType=ext==='png'?'image/png':ext==='webp'?'image/webp':'image/jpeg';
            this._lastOcrImg={imgBase64:rf.data,contentType};
            this.runOcrCall(rf.data,contentType,mode);
          },
          fail:()=>{this.setData({ocrBusy:false,ocrTone:'warn',ocrCanRetryAi:false,ocrMsg:I.tr('未能识别票面文字，请直接在下方手动填写。')});}
        });
      }
    });
  },
  retryAiScan(){
    if(this.data.ocrBusy||!this._draft||!this._lastOcrImg)return;
    this.setData({ocrBusy:true,ocrMode:'ai',ocrTone:'',ocrCanRetryAi:false,ocrMsg:I.tr('正在增强识别票面信息（仅本次识别，不保存图片）…')});
    this.runOcrCall(this._lastOcrImg.imgBase64,this._lastOcrImg.contentType,'ai');
  },
  runOcrCall(imgBase64,contentType,mode){
    const en=I.isEn();
    const d=this._draft,data=app.globalData.data||{};
    const defaultYear=Number((d.date||'').slice(0,4))||new Date().getFullYear();
    const fail=(msg,canRetry)=>{
      if(!this._ready)return;
      this.setData({ocrBusy:false,ocrTone:'warn',ocrCanRetryAi:!!canRetry,ocrMsg:msg||I.tr('未能识别票面文字，请直接在下方手动填写。')});
    };
    wx.cloud.callFunction({
      name:'ticketOcr',
      data:{imgBase64,contentType,mode,hint:{title:d.title||'',defaultYear}}
    }).then(cr=>{
      if(!this._ready)return;
      const out=cr&&cr.result;
      if(!out||!out.ok){fail('',mode==='wx'&&!!this._lastOcrImg);return;}
      const TicketOcr=require('../utils/ticket-ocr.js');
      const ctx={venues:data.venues||[],shows:this._shows||[],defaultYear};
      const viaAi=out.mode==='ai'&&out.fields;
      let parsed=null;
      if(viaAi){
        parsed=TicketOcr.normalizeAiResult({fields:out.fields,raw:out.text||''},ctx);
      }else if(out.text){
        parsed=TicketOcr.parseTicketText(out.text,ctx);
      }else{
        fail('',mode==='wx'&&!!this._lastOcrImg);return;
      }
      const labels={date:I.tr('日期'),time:I.tr('时间'),venue:I.tr('影院'),hall:I.tr('影厅'),seat:I.tr('座位'),format:I.tr('版本')};
      const filled=[];
      ['date','time','venue','hall','seat','format'].forEach(k=>{
        if(!parsed[k])return;
        if(k==='date'&&d.linked)return;
        d[k]=parsed[k];filled.push(labels[k]);
      });
      if(parsed.matchedShow&&parsed.matchedShow.city)d.city=parsed.matchedShow.city;
      const fbPrefix=out.fallback
        ?(out.fallbackReason==='rate_limited'
          ?I.tr('增强识票请求过于频繁，已自动改用微信识字。')+' '
          :I.tr('增强识票暂不可用，已自动改用微信识字。')+' ')
        :'';
      const canRetry=mode==='wx'&&!!this._lastOcrImg;
      if(filled.length){
        const sep=en?', ':'、';
        const tag=I.tr('已自动填入：');
        this.setData({draft:d,...this.seatStateOf(d.seat),showIdx:this.showIndex(),ocrBusy:false,ocrTone:'ok',ocrCanRetryAi:canRetry,ocrMsg:fbPrefix+tag+filled.join(sep)+I.tr('（可继续核对修改）')});
        this.renderFaces();
        say(I.tr('已识别并填入')+' '+filled.join(sep));
      }else{
        fail(fbPrefix+I.tr('未能从图片中提取到场次或座位信息，请直接在下方手动填写。'),canRetry);
      }
    }).catch(()=>fail('',mode==='wx'&&!!this._lastOcrImg));
  },
  pickLayout(e){
    const layoutIndex=Number(e.detail.value),option=Art.ticketLayoutOptions[layoutIndex];
    if(!option||layoutIndex===this.data.layoutIndex)return;
    if(!Art.saveTicketLayout(readArtPreference,(key,value)=>wx.setStorageSync(key,value),this._draft.key,option.id)){
      say('票根保存失败，请检查本机存储');return;
    }
    Art.markLayout(readArtPreference,(k,v)=>wx.setStorageSync(k,v),this._draft.key);Tix.nudge();
    this._layout=option.id||this._albumLayout;
    this.setData({layoutIndex,layoutMode:this._layout});
    if(!this.data.front)this.turnTo('front');
    this.renderFaces('front');
  },
  posterState(){
    const key=this._draft.key,choice=Art.posterChoice(this._posterPrefs,key);
    const {s,p}=Art.posterFor(this._posterPrefs,key);
    const name=I.tr(Art.posterStyles.find(o=>o.id===s).label);
    const album=Art.posterFor(this._posterPrefs);
    const follow=I.tr(Art.posterStyles.find(o=>o.id===album.s).label)+(album.s==='original'?'':' · '+album.p+'%');
    return {posterLabels:Art.posterOptions.map(o=>I.tr(o.label)+(o.id?'':' · '+follow)),
      posterIndex:Art.posterOptions.findIndex(o=>o.id===(choice?choice.s:'')),
      posterName:name,filtered:s!=='original',posterPower:p,powerLabel:p};
  },
  pickPoster(e){
    const option=Art.posterOptions[Number(e.detail.value)];
    if(option)this.savePoster(option.id,this.data.posterPower);
  },
  changePower(e){
    const p=Number(e.detail.value);
    if(e.type==='changing'){
      this._previewPower=p;this.setData({powerLabel:p});
      if(!this.data.front)this.turnTo('front');
      this.liveCrop();return;
    }
    this.savePoster(Art.posterFor(this._posterPrefs,this._draft.key).s,p);
  },
  savePoster(style,power){
    this._previewPower=null;this._livePending=false;
    const prefs=Art.savePoster(readArtPreference,(k,v)=>wx.setStorageSync(k,v),this._draft.key,style,power);
    if(prefs){this._posterPrefs=prefs;Tix.nudge();}
    else say('票根保存失败，请检查本机存储');
    this.setData(this.posterState());
    if(!this.data.front)this.turnTo('front');
    this.renderFaces('front');
  },
  pickArtStyle(e){
    const artStyleIndex=Number(e.detail.value),style=Art.filmStyleOptions[artStyleIndex];
    if(!style||artStyleIndex===this.data.artStyleIndex)return;
    if(!Art.saveFilmStyle(readArtPreference,(key,value)=>wx.setStorageSync(key,value),this._draft.filmId,style.id)){
      say('票根保存失败，请检查本机存储');return;
    }
    Art.markArt(readArtPreference,(k,v)=>wx.setStorageSync(k,v),this._draft.filmId);Tix.nudge();
    this._artStyle=style.id||this._albumArtStyle;
    this.setData({artStyleIndex});
    if(!this.data.front)this.turnTo('front');
    this.renderFaces('front');
  },
  chooseArt(e){const k=Number(e.detail.value);if(this._art[k]===this._draft.art)return;this._draft.art=this._art[k];this._draft.crop=50;this.setData({artIndex:k,'draft.crop':50});this.artState();if(!this.data.front)this.turnTo('front');this.renderFaces();},
  artOnly(){wx.showModal({title:I.tr('票面图像'),content:I.tr('这部影片暂时只有这一张图像，补充备用海报或剧照后可以在这里更换'),showCancel:false,confirmText:I.tr('知道了')});},
  artState(){const dirty=!this._original||artSig(this._draft)!==this._artSaved;if(dirty!==this.data.artDirty)this.setData({artDirty:dirty});},
  saveHere(){if(this.data.artDirty)this.store(true);},
  store(stay){
    const d=this._draft,row=R.sanitize({...d});
    if(!row.date){say('请填写放映日期');return;}
    const wasExisting=!!this._original,oldKey=d.key;
    let key=d.key,stamped=false;
    // 给还没盖章的电影做票根时同时盖章（观影日期＝票根日期），票根与观影护照保持一部一张
    const rec=W.get(row.filmId);
    if(!d.linked&&(!rec||rec.del)){
      W.set(row.filmId,{d:row.date,r:0,k:''});stamped=true;
      const item=Tix.viewings(this.idx).find(x=>x.filmId===row.filmId);
      if(item){key=item.key;d.key=key;d.linked=true;this._view=item.view;this.setData({linked:true});}
    }
    if(!d.linked){const p=R.parseKey(key);if(!p||p.date!==row.date)key=Tix.freeKey(row.filmId,row.date,this.idx,this._original);if(!key){say('这一天的票根已经太多了');return;}}
    const base=this.base(row.filmId,d.linked?this._view:null,row.date);
    const changes={[key]:base?R.entryFrom({...row,id:key},{...base,id:key}):{t:Date.now(),...(R.serialValid(row.serial)?{n:row.serial}:{})}};
    if(this._original&&this._original!==key){
      changes[this._original]={del:1,t:Date.now()};
      const oldLay=Art.readTicketLayouts(readArtPreference).get(this._original);
      if(oldLay){
        if(Art.saveTicketLayout(readArtPreference,(k,v)=>wx.setStorageSync(k,v),key,oldLay))Art.markLayout(readArtPreference,(k,v)=>wx.setStorageSync(k,v),key);
        if(Art.saveTicketLayout(readArtPreference,(k,v)=>wx.setStorageSync(k,v),this._original,''))Art.markLayout(readArtPreference,(k,v)=>wx.setStorageSync(k,v),this._original);
      }
    }
    if(!Tix.set(changes,this.data_,this.idx))return;
    const filter=Art.posterChoice(this._posterPrefs,oldKey);
    if(oldKey!==key&&filter){
      const prefs=Art.savePoster(readArtPreference,(k,v)=>wx.setStorageSync(k,v),key,filter.s,filter.p,oldKey);
      if(prefs){this._posterPrefs=prefs;Tix.nudge();}
      else say('票根保存失败，请检查本机存储');
    }
    // 保存后保留在票根详情页，方便继续核对、翻面或直接导出，不再自动退回收藏册
    this._original=key;this._draft.key=key;this._artSaved=artSig(this._draft);
    clearTimeout(this._soonT);
    this.setData({existing:true,artDirty:false,...this.posterState()});
    if(!wasExisting)wx.setNavigationBarTitle({title:I.tr('编辑票根')});
    this.renderFaces();
    say(stamped?'已同时盖章 · 加入观影护照':(wasExisting||stay===true?'已保存':'已收进典藏票根册'));
  },
  remove(){
    const linked=this._draft&&this._draft.linked;
    wx.showModal({title:I.tr('移出票根'),content:I.tr(linked?'将这张票根移出收藏册？这次观影会回到「待制作」。':'将这张票根移出收藏册？'),success:r=>{
      if(r.confirm&&Tix.set({[this._original]:{del:1,t:Date.now()}},this.data_,this.idx))wx.navigateBack({fail:()=>wx.redirectTo({url:'/packages/collect/tickets/tickets'})});
    }});
  },
  // ——— 导出这张 ———
  // 正反面合成（片名海报底图，1440 × 1800）/ 正面 / 背面；导出时烘焙一道固定角度的烫印反光（shared/tickets.js 的 bakeSheen）
  // 一键导出正反面合成图；需要单面的在保存菜单里顺手再导（2026-11-22）
  exportSingle(){this.exportAs('both');},
  async exportAs(mode){
    if(this.data.loading)return;
    const both=mode==='both',side=both?'front':mode;
    this.setData({loading:true});wx.showLoading({title:I.tr('正在生成图片'),mask:true});
    try{
      // 背面和合成图带发行序号：还没领到号的已收藏票根，先领一次再导出
      if(mode!=='front'&&this._original&&!this._draft.issue){
        try{await Tix.issueNow();}catch(e){}
        const e=Tix.all()[this._original];if(e&&e.q)this._draft.issue=e.q;
      }
      const row={...this.renderRow(),look:{...this._draft.look}};
      const node=await canvas(this,'te-export');if(!node)throw Error('canvas');
      const [art]=await Promise.all([side==='front'||both?image(node,row.art):null,TitleFont.ready()]);
      if(both){node.width=1440;node.height=Math.round(1440*R.SHOW_H/R.SHOW_W);R.drawShowcase(node.getContext('2d'),row,art,stock,{width:1440});}
      else{node.width=R.W*3;node.height=R.H*3;const rect={x:0,y:0,w:node.width,h:node.height},ctx=node.getContext('2d');R.draw(ctx,row,side,art,rect,stock);R.bakeSheen(ctx,row,side,rect,stock,side==='front'&&!!art,-.62,side==='front'?art:null);}
      const file=await new Promise((resolve,reject)=>wx.canvasToTempFilePath({canvas:node,fileType:both?'jpg':'png',quality:.92,success:r=>resolve(r.tempFilePath),fail:reject},this));
      wx.hideLoading();this.setData({loading:false});
      if((side==='front'||both)&&row.art&&!art)say('海报读取失败，已用片名代替');
      const items=[I.tr('保存到相册'),I.tr('预览并发给朋友')].concat(both?[I.tr('也导出正面'),I.tr('也导出背面')]:[]);
      wx.showActionSheet({itemList:items,success:c=>{
        if(c.tapIndex===0)wx.saveImageToPhotosAlbum({filePath:file,success:()=>say('已保存到相册'),fail:()=>wx.previewImage({urls:[file]})});
        else if(c.tapIndex===1)wx.previewImage({urls:[file]});
        else this.exportAs(c.tapIndex===2?'front':'back');
      }});
    }catch(e){wx.hideLoading();this.setData({loading:false});say('图片生成失败，请稍后再试');}
  }
});
