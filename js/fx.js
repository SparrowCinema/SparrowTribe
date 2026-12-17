/* Lottie 小动画（2026-12-11）：盖章、现场签到成功时的印章落下，拆盲盒开票时的光点，典藏票根册 / 海报墙空状态的胶片盘。
   动画文件 data/lottie/<名>.json（tools/make-lottie.js 自绘生成，麻雀观影护照自有），播放库 vendor/lottie/lottie_light.min.js（lottie-web 5.13 SVG 精简版，MIT），
   都是第一次要播时才加载，不影响首屏。颜色按当前浅色 / 暗色主题换成 --accent / --gold / --muted（shared/lottie-fx.js 的 tint）。
   系统开了「减少动态效果」时：一次性动画不播，空状态只显示静止的一帧。
   用法：fxPlayAt("stamp", 元素)——在元素中心盖一下（叠在页面上方、不挡点击、播完自动移除）；
   空状态里放 <div class="fx-loop" data-fx-loop="reel" aria-hidden="true"></div>，出现在页面上就自动播，划出屏幕暂停，元素被移除时销毁。 */
const FX_LIB="vendor/lottie/lottie_light.min.js?v=5.13.0",FX_TINT="shared/lottie-fx.js?v=1",fxData={};
const fxQuiet=()=>!!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches);
function fxReady(name){
  const data=fxData[name]||(fxData[name]=fetch("data/lottie/"+name+".json").then(r=>{if(!r.ok)throw Error(name);return r.json();}).catch(e=>{delete fxData[name];throw e;}));
  return Promise.all([loadLib(FX_LIB),loadLib(FX_TINT),data]).then(a=>{if(!window.lottie||!window.SparrowFx||!window.SparrowFx.valid(a[2]))throw Error(name);return a[2];});
}
function fxPal(){
  const cs=getComputedStyle(document.documentElement),dark=matchMedia&&(document.documentElement.getAttribute("data-theme")==="dark"||(!document.documentElement.getAttribute("data-theme")&&matchMedia("(prefers-color-scheme: dark)").matches));
  const def=window.SparrowFx.PAL[dark?"dark":"light"],out={};
  [["ink","--accent"],["gold","--gold"],["muted","--muted"]].forEach(([k,v])=>{const c=cs.getPropertyValue(v).trim();out[k]=/^#[0-9a-f]{6}$/i.test(c)?c:def[k];});
  return out;
}
/* 在元素中心播一次。opts.k：动画边长是元素长边的几倍（默认 1.7）；opts.min / opts.max：边长上下限（像素）；opts.pal：换色（如隐藏款用金色） */
function fxPlayAt(name,el,opts){
  if(fxQuiet()||!el)return;
  const o=opts||{};
  fxReady(name).then(data=>{
    if(!el.isConnected)return;
    const r=el.getBoundingClientRect();if(!r.width||!r.height||r.bottom<0||r.top>innerHeight)return;
    const size=Math.round(Math.min(o.max||220,Math.max(o.min||120,Math.max(r.width,r.height)*(o.k||1.7))));
    const box=document.createElement("div");box.className="fx-pop";box.setAttribute("aria-hidden","true");
    box.style.cssText="width:"+size+"px;height:"+size+"px;left:"+Math.round(r.left+r.width/2-size/2)+"px;top:"+Math.round(r.top+r.height/2-size/2)+"px";
    document.body.appendChild(box);
    let a=null;const end=()=>{clearTimeout(t);try{a&&a.destroy();}catch(e){}box.remove();};
    const t=setTimeout(end,4000);
    try{a=lottie.loadAnimation({container:box,renderer:"svg",loop:false,autoplay:true,animationData:window.SparrowFx.tint(data,Object.assign(fxPal(),o.pal||{})),rendererSettings:{preserveAspectRatio:"xMidYMid meet"}});a.addEventListener("complete",end);}catch(e){end();}
  }).catch(()=>{});
}
/* 空状态循环动画 */
const fxLoops=new Set();
let fxIO=null,fxScan=0;
function fxMount(el){
  el.setAttribute("data-fx-on","1");
  fxReady(el.dataset.fxLoop).then(data=>{
    if(!el.isConnected)return;
    const still=fxQuiet(),a=lottie.loadAnimation({container:el,renderer:"svg",loop:!still,autoplay:false,animationData:window.SparrowFx.tint(data,fxPal()),rendererSettings:{preserveAspectRatio:"xMidYMid meet"}});
    el._fx=a;fxLoops.add(el);
    if(still){a.goToAndStop(0,true);return;}
    if(!fxIO&&window.IntersectionObserver)fxIO=new IntersectionObserver(es=>es.forEach(x=>{const an=x.target._fx;if(!an)return;if(x.isIntersecting)an.play();else an.pause();}));
    if(fxIO)fxIO.observe(el);else a.play();
  }).catch(()=>{el.removeAttribute("data-fx-on");el.setAttribute("data-fx-fail","1");});
}
function fxUnmount(el){if(fxIO)fxIO.unobserve(el);try{el._fx&&el._fx.destroy();}catch(e){}el._fx=null;fxLoops.delete(el);el.removeAttribute("data-fx-on");el.textContent="";}
function fxSweep(){
  fxScan=0;
  fxLoops.forEach(el=>{if(!el.isConnected)fxUnmount(el);});
  document.querySelectorAll("[data-fx-loop]:not([data-fx-on]):not([data-fx-fail])").forEach(fxMount);
}
function fxSoon(){if(!fxScan)fxScan=requestAnimationFrame(fxSweep);}
/* 换浅色 / 暗色主题后，空状态动画按新颜色重画 */
function fxRetint(){fxLoops.forEach(el=>{fxUnmount(el);});fxSoon();}
if(window.MutationObserver){
  new MutationObserver(fxSoon).observe(document.body,{childList:true,subtree:true});
  new MutationObserver(fxRetint).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
}
try{matchMedia("(prefers-color-scheme: dark)").addEventListener("change",fxRetint);}catch(e){}
fxSoon();
