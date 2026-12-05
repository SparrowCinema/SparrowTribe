// 院线新片「购票直达」（2026-12-05）：只在填了 filmTicketShortLink 的专题出现；小程序直接跳转，失败时复制短链；网站弹层复制链接
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.join(__dirname,'..');
const cat=JSON.parse(fs.readFileSync(path.join(root,'data/catalog.json'),'utf8'));
const withLink=cat.programmes.filter(p=>p.filmTicketShortLink).map(p=>p.id);
assert.deepEqual(withLink,['cinema-2026','cinema-2027'],'只有院线新片配置了默认购票跳转（其他专题的购票码是别家小程序）');
for(const id of withLink)assert.match(cat.programmes.find(p=>p.id===id).filmTicketShortLink,/^#小程序:\/\/麻雀映画\//);

// 小程序页面
const wxml=fs.readFileSync(path.join(root,'miniprogram/pages/programme/programme.wxml'),'utf8');
assert.match(wxml,/wx:if="\{\{p\.filmTicketShortLink && p\.status !== 'ended'\}\}"[^>]*><view class="btn"[^>]*bindtap="buyDirect"/);
let page;const calls=[];
const wx={navigateToMiniProgram:o=>{calls.push(['nav',o.shortLink]);if(wx._fail)o.fail({errMsg:wx._fail});},setClipboardData:o=>{calls.push(['copy',o.data]);o.success&&o.success();},showModal:o=>calls.push(['modal',o.content]),showToast(){}};
const stub=new Proxy({},{get:(t,k)=>k==='tr'?(s=>s):(()=>({}))});
vm.runInNewContext(fs.readFileSync(path.join(root,'miniprogram/pages/programme/programme.js'),'utf8'),{require:()=>stub,getApp:()=>({globalData:{}}),Page:o=>{page=o;},wx,console});
const ctx=Object.assign(Object.create(page),{data:{p:{filmTicketShortLink:'#小程序://麻雀映画/home'}}});
ctx.buyDirect();assert.deepEqual(calls,[['nav','#小程序://麻雀映画/home']]);
calls.length=0;wx._fail='navigateToMiniProgram:fail cancel';ctx.buyDirect();assert.deepEqual(calls.map(c=>c[0]),['nav'],'用户取消不复制');
calls.length=0;wx._fail='navigateToMiniProgram:fail invalid';ctx.buyDirect();assert.deepEqual(calls.map(c=>c[0]),['nav','copy','modal'],'跳转失败时复制短链并提示');
assert.match(calls[2][1],/麻雀映画/);
calls.length=0;ctx.data.p={};ctx.buyDirect();assert.equal(calls.length,0);

// 网站
const web=fs.readFileSync(path.join(root,'js/programmes.js'),'utf8');
assert.match(web,/function buyDirectHTML\(p\)\{if\(!p\|\|!p\.filmTicketShortLink\|\|progStatus\(p\)==="ended"\)return "";/);
assert.match(web,/data-bd="copy"/);assert.match(web,/copyText\(p\.filmTicketShortLink\)/);
console.log('check-buy-direct: ok');
