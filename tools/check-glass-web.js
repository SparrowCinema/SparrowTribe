/* Liquid Glass web regression: runs without a browser, modelling only the DOM/observer contract.
   Browser layout and backdrop-filter compositing still need real-device verification. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
const src=fs.readFileSync(path.join(root,'js/glass.js'),'utf8');
const css=fs.readFileSync(path.join(root,'app.css'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.ok(html.indexOf('js/glass.js')>=0&&html.indexOf('js/glass.js')<html.indexOf('<script src="js/router.js"'),'loaded before router');
assert.ok(css.includes('webGlassReplay')&&css.includes('prefers-reduced-motion:reduce')&&css.includes('prefers-reduced-transparency:reduce'));
const make=(cls,tag='div',attrs={},rect={x:0,y:0,w:100,h:32})=>{
  const classes=new Set(cls.split(' ').filter(Boolean)),a=new Map(Object.entries(attrs)),s=new Map();
  const el={nodeType:1,children:[],parentElement:null,classList:{contains:k=>classes.has(k)},
    offsetLeft:rect.x,offsetTop:rect.y,offsetWidth:rect.w,offsetHeight:rect.h,
    style:{getPropertyValue:k=>s.get(k)||'',setProperty:(k,v)=>s.set(k,v)},
    setAttribute:(k,v)=>a.set(k,v),removeAttribute:k=>a.delete(k),hasAttribute:k=>a.has(k),getAttribute:k=>a.get(k),
    matches(sel){return sel.split(',').some(q=>{q=q.trim();if(q==='button'||q==='b')return q===tag;if(q==='.vm-seg:not(.vm-sort)')return classes.has('vm-seg')&&!classes.has('vm-sort');if(q.startsWith('.'))return classes.has(q.slice(1));const m=/^\[([^=]+)="([^"]+)"\]$/.exec(q);return !!m&&a.get(m[1])===m[2];});},
    querySelector(sel){for(const n of this.children){if(n.matches(sel))return n;const nested=n.querySelector(sel);if(nested)return nested;}return null;}
  };return el;
};
const group=(cls,n,index,attr='aria-pressed',widths=[40,70,90])=>{
  const el=make(cls),t=cls==='lang-btn'?'b':'button';let x=3;
  for(let i=0;i<n;i++){const b=make(cls==='mr-tier-seg'?'mr-tier-b t'+(i+1)+(index===i?' on':''):cls==='lang-btn'&&index===i?'on':'',t,attr?{[attr]:String(i===index)}:{},{x,y:3,w:widths[i],h:30});x+=widths[i]+3;b.parentElement=el;el.children.push(b);}
  return el;
};
let elements=[group('view-switch',2,0),group('theme-seg',3,0,'aria-checked'),group('mr-tier-seg',3,1,null),group('lang-btn',2,0,null),group('rc-seg',3,1)];
let observers,resizeCallback,raf=[],listeners={},winListeners={};const location={hash:'#schedule'},reduced={matches:false};let reads=0,seen=new Set();
const doc={body:make('body'),querySelectorAll:s=>{reads++;return elements.filter(el=>el.matches(s));},addEventListener:(k,f)=>listeners[k]=f,fonts:null};
const win={matchMedia:()=>reduced,addEventListener:(k,f)=>winListeners[k]=f};
vm.runInNewContext(src,{document:doc,window:win,location,requestAnimationFrame:f=>raf.push(f),
  MutationObserver:class{constructor(f){observers=f;}observe(){}},
  ResizeObserver:class{constructor(f){resizeCallback=f;}observe(x){seen.add(x);}unobserve(x){seen.delete(x);}}
});
const flush=()=>{while(raf.length)raf.shift()()};
const changed=(el)=>{observers([{type:'attributes',target:el}]);flush()};
const replace=(i,el)=>{const old=elements[i];elements[i]=el;observers([{type:'childList',target:doc.body,addedNodes:[el],removedNodes:[old]}]);flush();return old;};
const x=el=>el.style.getPropertyValue('--glass-x');
flush();
assert.equal(x(elements[0]),'3px');
assert.ok(elements[0].hasAttribute('data-glass-ready'));
assert.equal(elements[2].getAttribute('data-glass-tone'),'t2');
assert.ok(!elements[4].hasAttribute('data-glass-ready'),'multi-select remains independent');
let next=group('view-switch',2,1);const old=replace(0,next);
assert.equal(x(next),'46px');assert.equal(next.style.getPropertyValue('--glass-from-x'),'3px');assert.ok(next.hasAttribute('data-glass-replay'));
assert.ok(!seen.has(old),'old DOM no longer observed');
listeners.animationend({animationName:'webGlassReplay',target:next});
assert.ok(!next.hasAttribute('data-glass-replay'));
elements[1].children[0].setAttribute('aria-checked','false');elements[1].children[2].setAttribute('aria-checked','true');changed(elements[1].children[2]);assert.equal(x(elements[1]),'119px');
assert.ok(!elements[1].hasAttribute('data-glass-replay'),'existing node uses transition');
location.hash='#other';next=group('view-switch',2,0);replace(0,next);assert.ok(!next.hasAttribute('data-glass-replay'),'no cross-route replay');
reduced.matches=true;next=group('view-switch',2,1);replace(0,next);assert.ok(!next.hasAttribute('data-glass-replay'),'reduced motion');
next.children[1].setAttribute('aria-pressed','false');changed(next.children[1]);assert.ok(!next.hasAttribute('data-glass-ready'),'no selected item must not show lens');
next.children[1].setAttribute('aria-pressed','true');next.children[1].offsetWidth=0;changed(next.children[1]);assert.ok(!next.hasAttribute('data-glass-ready'),'hidden control not measured');
next.children[1].offsetWidth=70;resizeCallback();flush();assert.ok(next.hasAttribute('data-glass-ready'));
const count=reads;const unrelated=make('movie-card');observers([{type:'childList',target:doc.body,addedNodes:[unrelated],removedNodes:[]}]);flush();assert.equal(reads,count,'unrelated list updates do not remeasure all switches');
// 底栏放大镜透镜（与小程序同步）：副本不带 data-tab、不接收点击；停着时两层缩放抵消；只在 .mov 时放大与亮彩虹
{const css=fs.readFileSync(path.join(root,'app.css'),'utf8');
 assert.ok(/'<span class="tab tbm-it">'/.test(src)&&!/tbm-it"[^>]*data-tab/.test(src)&&/setAttribute\("aria-hidden","true"\)/.test(src),'tab bar lens copies are inert');
 assert.ok(/tabs\.forEach\(t=>mo\.observe\(t,/.test(src),'observes only the real tabs (no feedback loop with copies)');
 assert.ok(/\.tbm\{[^}]*pointer-events:none/.test(css)&&/\.tbm-bub\{[^}]*transform:scale\(\.9,\.72\)/.test(css)&&/\.tbm-mag\{[^}]*transform:scale\(1\.1111,1\.3889\)/.test(css),'rest lens maps 1:1');
 assert.ok(/\.tbm\.mov \.tbm-mag\{transform:scale\(1\.22\)\}/.test(css)&&/\.tbm\.mov \.tbm-rim\{opacity:var\(--tbm-rainbow\)\}/.test(css),'magnify + rainbow only while moving');
 const tr=x=>(css.match(new RegExp('\\'+x+'\\{[^}]*transition:transform ([^,;]+)'))||[])[1];assert.ok(tr('.tbm')&&tr('.tbm')===tr('.tbm-track'),'lens and copy share one transition');}
console.log('PASS: web glass — selection semantics, variable widths, rerender replay, route isolation, reduced motion, hidden/no selection, multiselect and bounded observation.');
// 样式表括号必须配平：漏掉一个 } 会把后面的玻璃规则全关进某个 @media（2026-12-08 桌面端玻璃失效、按钮图标偏移）。
for(const f of ['app.css','styles/companion.css','styles/tickets.css']){
  const t=fs.readFileSync(path.join(root,f),'utf8').replace(/\/\*[\s\S]*?\*\//g,'');
  let d=0,min=0;for(const ch of t){if(ch==='{')d++;else if(ch==='}'){d--;min=Math.min(min,d);}}
  assert.ok(d===0&&min===0,f+' braces unbalanced ('+d+')');
}
assert.ok(/body \.view-switch>button[^{]*\{[^}]*padding:0/.test(css),'view-switch icons centred (no padding inside fixed 40x36 button)');
console.log('PASS: web glass stylesheet braces balanced, view-switch icons centred.');
