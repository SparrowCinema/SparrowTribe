// 片目搜索影展（2026-12-01，网站与小程序）：搜影展名列出在「影展与荣誉」里出现过的影片，同一影展的不同叫法互通，并标出命中的那条荣誉
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.join(__dirname,'..');
global.window=global.window||{};
const L=require('../shared/library.js');
const films=[];for(const f of fs.readdirSync(path.join(root,'data/programmes'))){const p=JSON.parse(fs.readFileSync(path.join(root,'data/programmes',f),'utf8'));films.push(...(p.films||[]).filter(x=>!x.ev));}
const hits=q=>films.filter(f=>L.matches(f,q));
// 1. 同一影展不同叫法搜到同一批影片
const cannesFilms=films.filter(f=>(f.honors||[]).some(h=>/戛纳(国际)?电影节|戛纳影展|坎城/.test(h)));
assert(cannesFilms.length>10,'catalogue has Cannes films');
for(const q of ['戛纳电影节','戛纳影展','Cannes','cannes'])assert.deepEqual(hits(q).map(f=>f.id).sort(),hits('戛纳国际电影节').map(f=>f.id).sort(),q+' finds the same films');
cannesFilms.forEach(f=>assert(L.matches(f,'Cannes'),'Cannes finds '+f.id));
assert.deepEqual(hits('日舞影展').map(f=>f.id).sort(),hits('圣丹斯').map(f=>f.id).sort(),'日舞影展 = 圣丹斯');
// 2. 短词不误配：只有奥斯卡金像奖的片不会被「香港电影金像奖」搜到
const oscarOnly=films.filter(f=>(f.honors||[]).some(h=>/奥斯卡/.test(h))&&!(f.honors||[]).some(h=>/香港电影金像奖/.test(h)));
assert(oscarOnly.length>0);oscarOnly.forEach(f=>assert(!L.matches(f,'香港电影金像奖'),'no Oscar→HK leak: '+f.id));
// 3. 多个词要落在同一条荣誉里
hits('金马奖 最佳导演').forEach(f=>{const h=L.honorHit(f,'金马奖 最佳导演');assert(/金马/.test(h)&&/最佳导演/.test(h),f.id+': '+h);});
// 4. 片名 / 导演命中时不显示荣誉行；只靠荣誉命中时显示
const any=films.find(f=>(f.honors||[]).length&&f.dir);
assert.equal(L.honorHit(any,any.cn),'','title match shows no honour line');
const fest=L.festList(any.honors)[0];assert(L.honorHit(any,fest.replace(/^\S*\d{4}\S*\s+/,'')),'festival match shows the honour');
// 5. 小程序首屏没有 honors 时用 fx 也能搜到
const lean={cn:any.cn,fx:L.festList(any.honors)};assert(L.matches(lean,fest.split(/\s+/).pop()),'fx alone is searchable');
assert.deepEqual(L.festList(['获奖｜2025 翠贝卡电影节 · 最佳剧本','提名｜2025 翠贝卡电影节 · 最佳导演','入选｜第九届平遥国际电影展']),['2025 翠贝卡电影节','第九届平遥国际电影展']);
assert(L.matches({cn:'x',honors:[]},'')&&!L.matches({cn:'x'},'戛纳'),'empty query matches all; no honours → no festival match');
// 6. 小程序片目行带 hit，模板四处列表都显示
const store={};const realWx=global.wx;global.wx={getStorageSync:k=>store[k],setStorageSync(){},getSystemInfoSync:()=>({windowWidth:375})};
try{
  const dir=path.join(root,'miniprogram/pages/films');let def;
  vm.runInNewContext(fs.readFileSync(path.join(dir,'films.js'),'utf8'),{Page:p=>def=p,getApp:()=>({globalData:{data:{films:[],shows:[],venues:[],programmes:[]}},onData:()=>()=>{}}),console,wx:global.wx,require:n=>require(path.resolve(dir,n)),setTimeout,clearTimeout});
  const cf=cannesFilms.find(f=>!/戛纳|cannes/i.test([f.cn,f.en,f.o,f.dir].join(' ')));
  const h=def.hitOf.call({data:{q:'Cannes'}},cf);assert(/戛纳|Cannes/.test(h)&&/ · /.test(h)&&!h.includes('｜'),'mini-program hit line: '+h);
  assert.equal(def.hitOf.call({data:{q:''}},cf),'');
}finally{if(realWx===undefined)delete global.wx;else global.wx=realWx;}
const wxml=fs.readFileSync(path.join(root,'miniprogram/pages/films/films.wxml'),'utf8');
assert.equal((wxml.match(/class="fhit">\{\{item\.hit\}\}/g)||[]).length,4,'all four film-row templates show the hit line');
assert(wxml.includes("搜索片名、导演、演员、影展"));
// 7. 网站卡片
const web=fs.readFileSync(path.join(root,'js/films.js'),'utf8');
assert(/function honorHitHTML\(f\)/.test(web)&&web.includes('${honorHitHTML(f)}'),'web card shows the hit line');
console.log('PASS: festival search — '+hits('Cannes').length+' Cannes films via 戛纳/戛纳影展/Cannes, aliases without false matches, multi-word queries stay within one honour, mini-program fx + hit line, web card hit line.');
