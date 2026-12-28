// 小程序影片页购票码（2026-12-05）：长按识别用本地文件（utils/tkimg.js + getData {tk}），点击跳转 / 放大，提示文案
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.join(__dirname,'..');
const readMp=p=>fs.readFileSync(path.join(root,'miniprogram',p),'utf8');

// 1. tkimg：路径白名单、并发合并、3 天缓存、失败退回
(async()=>{
  const files={};let calls=0,fail=false;
  const wx={env:{USER_DATA_PATH:'wxfile://usr'},cloud:{callFunction:({name,data})=>{calls++;assert.equal(name,'getData');assert.match(data.tk,/^tickets\//);return fail?Promise.reject(new Error('x')):Promise.resolve({result:{ok:true,b64:'QUJD'}});}},
    getFileSystemManager:()=>({statSync:f=>{if(!files[f])throw new Error('none');return {lastModifiedTime:files[f]};},writeFile:({filePath,data,encoding,success})=>{assert.equal(encoding,'base64');assert.equal(data,'QUJD');files[filePath]=Date.now()/1000;success();}})};
  const mod={exports:{}};vm.runInNewContext(readMp('utils/tkimg.js'),{module:mod,exports:mod.exports,wx,Date,Promise});
  const T=mod.exports;
  assert.equal(T.pathOf('https://sparrowcinema.org/tickets/a.png?v=2'),'tickets/a.png');
  assert.equal(T.pathOf('https://sparrowcinema.github.io/SparrowTribe/tickets/b.jpg'),'tickets/b.jpg');
  for(const u of ['https://evil.com/tickets/a.png','https://sparrowcinema.org/data/x.json','https://sparrowcinema.org/tickets/../x.png','/images/tickets/a.jpg','']) assert.equal(T.pathOf(u),'',u);
  const u='https://sparrowcinema.org/tickets/a.png';
  const [a,b]=await Promise.all([T.local(u),T.local(u)]);
  assert.equal(a,'wxfile://usr/tk-a.png');assert.equal(b,a);assert.equal(calls,1,'并发只取一次');
  assert.equal(await T.local(u),a);assert.equal(calls,1,'3 天内用本地文件');
  files[a]-=4*86400;fail=true;assert.equal(await T.local(u),a,'过期但取不到时仍用旧文件');
  assert.equal(await T.local('https://sparrowcinema.org/tickets/none.png'),'','取不到且没有旧文件时退回在线图');
  assert.equal(await T.local('https://evil.com/x.png'),'');

  // 2. getData 只接受 tickets/ 下的图片
  const gd=fs.readFileSync(path.join(root,'cloudfunctions/getData/index.js'),'utf8');
  assert.match(gd,/event\.tk === 'string'\) return ticketImage/);
  const re=new RegExp(gd.match(/const TK_RE = \/(.+)\/i;/)[1],'i');
  assert(re.test('tickets/avengers-doomsday.png')&&re.test('tickets/x.jpg'));
  for(const p of ['tickets/a/b.png','data/catalog.json','tickets/x.svg','/tickets/a.png']) assert(!re.test(p),p);

  // 3. 页面：image 保留 show-menu-by-longpress 并优先本地文件；点击跳转或放大；提示文案
  const wxml=readMp('pages/film/film.wxml');
  assert.match(wxml,/<image class="qr-img" src="\{\{item\.src \|\| item\.url\}\}"[^>]*show-menu-by-longpress="\{\{true\}\}"/);
  assert.match(wxml,/class="qr" data-k="\{\{index\}\}" bindtap="previewTicket"/);
  const base=require('./full-data.js'),data=JSON.parse(JSON.stringify(base)),app={globalData:{data},onData:()=>()=>{}};
  const nav=[],prev=[];
  let def;vm.runInNewContext(readMp('pages/film/film.js'),{Page:p=>def=p,getApp:()=>app,console,
    require:n=>n.endsWith('/tkimg.js')?{local:x=>Promise.resolve('wxfile://usr/tk-'+x.split('/').pop())}:n.endsWith('/remind.js')?{ask(){},cancel(){},has(){return false},hasWant(){return false},refresh(){},syncTmpl(){},tmpl(){return ''}}:n.endsWith('/stats.js')?{stat(){},flush(){}}:require(path.join(root,'miniprogram/pages/film',n)),
    wx:{setNavigationBarTitle(){},navigateToMiniProgram:o=>nav.push(o),previewImage:o=>prev.push(o),getStorageSync(){return ''},setStorageSync(){}}});
  const page=Object.assign({},def,{data:JSON.parse(JSON.stringify(def.data)),setData(o){for(const k in o){const m=k.match(/^tickets\[(\d+)\]\.(\w+)$/);if(m)this.data.tickets[+m[1]][m[2]]=o[k];else this.data[k]=o[k];}}});
  page.buildMine=()=>{};page.fitHero=()=>{};
  const f=data.films.find(x=>x.id==='avengers-doomsday');assert(f&&f.ticketUrl,'复仇者联盟5 有购票码');
  const home=data.programmes.find(p=>p.id===f.prog);assert.equal(home.filmTicketShortLink,'#小程序://麻雀映画/WUHek33elQaW6FE','院线新片默认跳转到麻雀映画首页');
  // 内存副本补一场未来场次，避免原片排期散场后导致测试随日期失效
  const nextY=new Date().getFullYear()+1;home.end=nextY+'-12-31';const s0=data.shows.find(s=>s.id===f.id);if(s0)data.shows.push(Object.assign({},s0,{year:nextY,d:'12/31',t:'20:00'}));
  const tk=()=>{page.id=f.id;page.build();return page.data.tickets[0];};
  let x=tk();
  const realLink=f.ticketShortLink;assert.equal(realLink,'#小程序://麻雀映画/HCUYTI5VUb7iTOz','复仇者联盟5 已配置跳转链接');
  {const k=f.ticketShortLink,hd=home.filmTicketShortLink;delete f.ticketShortLink;delete home.filmTicketShortLink;x=tk();home.filmTicketShortLink=hd;
  if(!f.ticketShortLink){
    assert.equal(x.jump,false);assert.match(x.hint,/^长按识别小程序码购票 · 点击放大/);
    page.previewTicket({currentTarget:{dataset:{k:0}}});assert.equal(nav.length,0);assert.equal(prev.length,1);
  }
  await new Promise(r=>setTimeout(r,0));assert.equal(page.data.tickets[0].src,'wxfile://usr/tk-avengers-doomsday.png','换成本地文件');
  page.previewTicket({currentTarget:{dataset:{k:0}}});assert.equal(prev[prev.length-1].urls[0],'wxfile://usr/tk-avengers-doomsday.png');}
  // 配上 shortLink / appId 后点击直接跳转
  f.ticketShortLink='#小程序://测试/abc';x=tk();assert.equal(x.jump,true);assert.match(x.hint,/^点击跳转购票 · 也可长按识别小程序码/);assert.equal(x.jumpLabel,'去购票');
  assert.equal(x.src,'wxfile://usr/tk-avengers-doomsday.png','重建时保留本地文件');
  page.previewTicket({currentTarget:{dataset:{k:0}}});assert.deepEqual({s:nav[0].shortLink},{s:'#小程序://测试/abc'});
  // 专题默认跳转：本片没配链接时用所属专题的 filmTicketShortLink，自己配了的优先
  const hp=data.programmes.find(p=>p.id===f.prog);const keep=hp.filmTicketShortLink;hp.filmTicketShortLink='#小程序://麻雀映画/home';
  f.ticketShortLink='#小程序://测试/abc';assert.equal(tk().shortLink,'#小程序://测试/abc','影片自己的链接优先');
  delete f.ticketShortLink;x=tk();assert.equal(x.jump,true);assert.equal(x.shortLink,'#小程序://麻雀映画/home','没配时用专题默认');
  if(keep===undefined)delete hp.filmTicketShortLink;else hp.filmTicketShortLink=keep;
  delete f.ticketShortLink;f.ticketAppId='wx0000000000000000';f.ticketPath='pages/index/index';tk();
  page.previewTicket({currentTarget:{dataset:{k:0}}});assert.equal(nav[1].appId,'wx0000000000000000');assert.equal(nav[1].path,'pages/index/index');
  // 跳转失败（非取消）时退回放大
  const n0=prev.length;nav[1].fail({errMsg:'navigateToMiniProgram:fail'});assert.equal(prev.length,n0+1);nav[1].fail({errMsg:'navigateToMiniProgram:fail cancel'});assert.equal(prev.length,n0+1);
  console.log('PASS: mini program ticket code uses a local file for long-press recognition, taps jump or enlarge, hints updated.');
})().catch(e=>{console.error(e);process.exit(1);});
