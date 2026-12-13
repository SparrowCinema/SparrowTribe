/* js/glass.js — 网页分段控件的液态玻璃透镜。仅增强显示，不写业务状态、不拦截点击。
   动画位置取按钮真实尺寸，独立于选中语义（aria-pressed/selected/checked 或原有 on）。
   页面重绘时仅同一路由、同一组控件的透镜从旧选项滑入；新路由直接显示正确选项。 */
(function(){
  "use strict";
  const specs=[".view-switch",".tt-dens",".lang-btn",".fp-tabs",".theme-seg",".pw-view-seg",".mr-tier-seg",".gt",".taste-tabs",".vm-sort",".vm-seg:not(.vm-sort)",".fs-seg",".fs-toggle"];
  const groups=specs.join(",");
  const selectedSelector='.on,[aria-pressed="true"],[aria-selected="true"],[aria-checked="true"]';
  const reduce=window.matchMedia?.("(prefers-reduced-motion: reduce)");
  let previous=new Map(), route=null, scheduled=false;
  const observed=new Set();
  const resize=typeof ResizeObserver==="function"?new ResizeObserver(queue):null;
  function queue(){
    if(scheduled)return;
    scheduled=true;
    requestAnimationFrame(()=>{scheduled=false;refresh();});
  }
  function measure(el){
    if(!el||!el.offsetWidth||!el.offsetHeight)return null;
    return {x:el.offsetLeft,y:el.offsetTop,w:el.offsetWidth,h:el.offsetHeight};
  }
  function put(el,prefix,rect){
    for(const k of ["x","y","w","h"]){
      const key=prefix+k,value=rect[k]+"px";
      if(el.style.getPropertyValue(key)!==value)el.style.setProperty(key,value);
    }
  }
  function refresh(){
    const current=location.hash||"#schedule";
    if(route!==current){previous=new Map();route=current;}
    const next=new Map(), counts=new Map(), live=new Set();
    for(const el of document.querySelectorAll(groups)){
      const spec=specs.find(s=>el.matches(s));
      const ordinal=counts.get(spec)||0;counts.set(spec,ordinal+1);
      const key=spec+":"+ordinal;
      live.add(el);
      if(resize&&!observed.has(el)){observed.add(el);resize.observe(el);}
      const options=Array.from(el.children).filter(b=>b.matches(el.matches(".lang-btn")?"b":"button"));
      const active=options.findIndex(b=>b.matches(selectedSelector));
      const old=previous.get(key), same=old?.el===el;
      const rect=measure(options[active]);
      if(!rect){
        el.removeAttribute("data-glass-ready");el.removeAttribute("data-glass-active");el.removeAttribute("data-glass-replay");
        // 隐藏的 details 首次展开时由 ResizeObserver / toggle 重新测量。
        next.set(key,{el,index:active});continue;
      }
      if(!same||old.index!==active){
        el.removeAttribute("data-glass-replay");
        if(!same&&old&&old.index!==active&&!reduce?.matches&&!el.matches(".fs-toggle")){
          const from=measure(options[old.index]);
          if(from){put(el,"--glass-from-",from);el.setAttribute("data-glass-replay","");}
        }
      }
      put(el,"--glass-",rect);
      el.setAttribute("data-glass-active","");
      el.setAttribute("data-glass-ready","");
      if(el.matches(".mr-tier-seg")){
        const tone=["t1","t2","t3"].find(t=>options[active].classList.contains(t));
        if(tone)el.setAttribute("data-glass-tone",tone);else el.removeAttribute("data-glass-tone");
      }
      next.set(key,{el,index:active});
    }
    for(const el of observed)if(!live.has(el)){resize.unobserve(el);observed.delete(el);}
    previous=next;
  }
  function containsGroup(node){return node.nodeType===1&&(node.matches(groups)||!!node.querySelector(groups));}
  function related(record){
    const t=record.target;
    if(t.nodeType===1&&(t.matches(groups)||t.parentElement?.matches(groups)))return true;
    return record.type==="childList"&&[...record.addedNodes,...record.removedNodes].some(containsGroup);
  }
  // 只处理涉及目标控件的 DOM 变更，电影列表的滚动加载和海报环动画不触发全页测量。
  if(typeof MutationObserver==="function")new MutationObserver(records=>{if(records.some(related))queue();})
    .observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["aria-pressed","aria-checked","aria-selected","class"]});
  document.addEventListener("animationend",e=>{if(e.animationName==="webGlassReplay"&&e.target.matches(groups))e.target.removeAttribute("data-glass-replay");});
  document.addEventListener("toggle",queue,true);
  window.addEventListener("resize",queue,{passive:true});
  window.addEventListener("hashchange",queue);
  document.fonts?.ready.then(queue);
  queue();
})();
