// 排片档案馆（2026-12-02，网站与小程序）：档案的清洗与同步合并、旧设备不会把归档的场次带回来、统计与热力条、整理提醒、
// 恢复分类、快照上限、体积预算、完整备份与清空云端，以及小程序档案书架 / 详情页与同步应用。
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.join(__dirname,'..');
const S=require('../shared/psync.js'),A=require('../shared/plan-archive.js'),B=require('../shared/profile-backup.js');
const row=(key,f,iso,t,min,v,extra)=>Object.assign({key,f,cn:'片'+f,ed:'4K修复',min,y:+iso.slice(0,4),iso,t,v,h:'h1',city:'台北'},extra||{});
const GH=[row('11/6-12:10-va-h1','a','2026-11-06','12:10',100,'va'),row('11/6-14:30-vb-h1','b','2026-11-06','14:30',120,'vb'),row('11/8-22:40-va-h1','c','2026-11-08','22:40',120,'va')];
const CIN='12/4-19:30-vc-h1';

// 1. 新建档案：快照、统计、热力条
const e=A.make({kind:'archive',now:1000,title:'我的金马',progs:['gh'],rows:GH});
assert.equal(e.kind,'archive');assert.deepEqual(e.range,['2026-11-06','2026-11-08']);
assert.deepEqual(e.snap['11/6-12:10-va-h1'],['a',2026,'va','h1']);assert.deepEqual(e.films.a,['片a','4K修复',100]);
assert.equal(Object.keys(e.out).length,3,'archive moves every screening out');
assert.equal(e.stats.n,3);assert.equal(e.stats.days,2);assert.equal(e.stats.venues,2);assert.equal(e.stats.min,340);
assert.equal(e.stats.maxDay,2);assert.equal(e.stats.gap,40,'12:10+100min=13:50 → 14:30');assert.equal(e.stats.late,'00:40','22:40+120 wraps past midnight');
assert.deepEqual(e.stats.heat,[2,0,1],'one cell per day across the range');
const snap=A.make({kind:'snapshot',now:1000,title:'理想',progs:['gh'],rows:GH});
assert.deepEqual(snap.out,{},'snapshot keeps the current plan');

// 2. 同步合并：旧设备后来改过排片（整份较新）也不会把归档的场次带回来
const id=A.newId(1000,()=>0.5);assert(/^a[0-9a-z]{6,24}$/.test(id));
const phone={picks:{k:[CIN],t:2000},arch:{[id]:e}};
const stale={picks:{k:GH.map(r=>r.key).concat([CIN,'12/5-10:00-vc-h1']),t:3000}};
let m=S.merge(stale,phone);
assert.deepEqual(m.picks.k,[CIN,'12/5-10:00-vc-h1'],'stale device keeps its new cinema pick, archived ones are filtered');
assert.equal(m.picks.t,3000);assert(m.arch[id]&&m.arch[id].kind==='archive','archive survives the merge');
m=S.merge(phone,stale);assert.deepEqual(m.picks.k,[CIN,'12/5-10:00-vc-h1'],'same result in either direction');
// 旧版云函数会丢掉 arch：客户端用本机档案再过滤一次
const oldCloud=S.clean(Object.assign({},stale,{arch:undefined}));assert.deepEqual(oldCloud.arch,{});
assert.deepEqual(A.filterPicks(oldCloud.picks.k,phone.arch),[CIN,'12/5-10:00-vc-h1']);
// 恢复（release）之后，这些场次可以留在排片里
const a2=JSON.parse(JSON.stringify(phone.arch));const changed=A.release(a2,['11/6-12:10-va-h1'],4000);
assert.deepEqual(changed,[id]);assert.equal(a2[id].t,4000);assert(!a2[id].out['11/6-12:10-va-h1']);
m=S.merge({picks:{k:[CIN,'11/6-12:10-va-h1'],t:4000},arch:a2},stale);assert(m.picks.k.includes('11/6-12:10-va-h1'),'restored key stays');
// 逐个档案取较新；删除留删除标记
m=S.merge({arch:{[id]:{del:1,t:5000}}},phone);assert.deepEqual(m.arch[id],{del:1,t:5000});
assert.deepEqual(S.merge({arch:{[id]:Object.assign({},e,{title:'新名',t:6000})}},phone).arch[id].title,'新名');
// 清洗：坏 id、坏键、超长字段
const dirty=S.cleanArch({'bad id':e,[id]:Object.assign({},e,{title:'x'.repeat(99),note:'y'.repeat(300),out:Object.assign({},e.out,{'不在快照里':1}),stats:{n:'3',late:'25:99:00',heat:[1,2,'x']}})});
assert(!dirty['bad id']);assert.equal(dirty[id].title.length,40);assert.equal(dirty[id].note.length,120);assert(!dirty[id].out['不在快照里'],'out keys must be in the snapshot');
assert.deepEqual(dirty[id].stats.heat,[1,2,0]);assert(!dirty[id].stats.late);
assert(S.same(S.merge(phone,phone),S.merge(phone,phone)),'merge is stable');

// 3. 列表、分年、快照
const s1=Object.assign({},snap,{at:1}),s2=Object.assign({},snap,{at:2});
const arch={[id]:e,aaaaaaa1:s1,aaaaaaa2:s2,aaaaaaa3:{del:1,t:1}};
assert.equal(A.list(arch).length,3,'deleted archives are not listed');assert.equal(A.list(arch)[0].kind,'archive','archive before snapshots of the same end date');
assert.deepEqual(A.byYear(arch).map(g=>g.year),['2026']);assert.deepEqual(A.snapshotsFor(arch,'gh').map(x=>x.id),['aaaaaaa1','aaaaaaa2'],'oldest first');
assert.equal(A.SNAP_MAX,5);

// 4. 档案行与统计：看过以护照为准、放弃、改期 / 取消
const e2=JSON.parse(JSON.stringify(e));e2.skip['11/8-22:40-va-h1']=1;
const rows=A.rowsOf(e2,{watchedOn:(f,iso)=>f==='a'&&iso==='2026-11-06'?{d:iso,r:8}:null,resolve:k=>k==='11/6-14:30-vb-h1'?null:undefined});
assert.deepEqual(rows.map(r=>[r.t,!!r.watched,r.skip,r.moved]),[['12:10',true,false,''],['14:30',false,false,'cancel'],['22:40',false,true,'']]);
const tl=A.tally(e2,{watchedOn:(f,iso)=>f==='a'?{d:iso}:null,isPastRow:()=>true});
assert.deepEqual([tl.n,tl.seen,tl.check],[3,1,1],'skipped screenings are not “to check”');assert.deepEqual(tl.missed.sort(),['b','c']);

// 5. 恢复分类
const res=A.planRestore(e,null,{exists:k=>k!=='11/6-14:30-vb-h1'&&k!=='MOVED',resolve:k=>k==='11/8-22:40-va-h1'?'12/9-22:40-va-h1':k==='11/6-14:30-vb-h1'?null:undefined,isPast:k=>k==='11/6-12:10-va-h1',picked:()=>false});
assert.deepEqual(res.past,['11/6-12:10-va-h1']);assert.deepEqual(res.gone,['11/6-14:30-vb-h1']);assert.deepEqual(res.moved,[['11/8-22:40-va-h1','12/9-22:40-va-h1']]);
assert.deepEqual(A.planRestore(e,['11/8-22:40-va-h1'],{exists:()=>true,resolve:()=>undefined,isPast:()=>false,picked:()=>true}).have,['11/8-22:40-va-h1']);

// 6. 整理提醒：影展全部散场；院线上个月 ≥5 场；「稍后」3 天内不再出现，最多提醒两次
const progs={gh:{name:'金马',kind:'影展专题'},cin:{name:'院线',kind:'院线'},sk:{name:'风格万相',kind:'影展专题'}};
const rr=[{key:'g1',p:'gh',iso:'2026-11-06',past:true},{key:'g2',p:'gh',iso:'2026-11-07',past:true},{key:'s1',p:'sk',iso:'2026-11-30',past:true},{key:'s2',p:'sk',iso:'2026-12-08',past:false}]
  .concat([1,2,3,4,5].map(i=>({key:'c'+i,p:'cin',iso:'2026-11-1'+i,past:true}))).concat([{key:'c9',p:'cin',iso:'2026-12-01',past:true}]);
const ctx=dis=>({rows:rr,progs,isDone:p=>p==='gh',nowISO:'2026-12-02',dismissed:dis||{},now:10*864e5});
let rs=A.reminders(ctx());
assert.deepEqual(rs.map(x=>x.id).sort(),['m:cin:2026-11','p:gh']);assert.deepEqual(rs.find(x=>x.kind==='month').keys,['c1','c2','c3','c4','c5'],'only last month, this month waits');
assert.deepEqual(rs.find(x=>x.kind==='fest').keys,['g1','g2']);
let dis=A.dismiss({},'p:gh',10*864e5);assert.equal(A.reminders(ctx(dis)).length,1,'later hides it for 3 days');
assert.equal(A.reminders(Object.assign(ctx(dis),{now:14*864e5})).length,2,'back after 3 days');
dis=A.dismiss(dis,'p:gh',14*864e5);assert.equal(A.reminders(Object.assign(ctx(dis),{now:30*864e5})).length,1,'at most two reminders');
assert.equal(A.reminders(Object.assign(ctx(),{rows:rr.filter(r=>r.key!=='c5')})).filter(x=>x.kind==='month').length,0,'fewer than 5 → no monthly reminder');
assert.equal(A.defaultTitle({name:'金马'}),'我的金马');assert.equal(A.defaultTitle({name:'金马',kind:'snapshot'}),'金马 · 快照');
assert.equal(A.defaultTitle({month:'2026-11',name:'院线'}),'2026年11月 · 院线');assert.equal(A.defaultTitle({month:'2026-11',name:'Cinema'},true),'Cinema · Nov 2026');

// 7. 体积预算：3000 场（十年级别）清洗后的同步包不超过约 400KB
{const big={};let n=0;for(let a=0;a<20;a++){const rows=[];for(let i=0;i<150;i++){const d=new Date(Date.UTC(2026,0,1)+((a*150+i)%365)*864e5).toISOString().slice(0,10);rows.push(row((+d.slice(5,7))+'/'+(+d.slice(8,10))+'-'+String(10+i%12).padStart(2,'0')+':'+String(i%60).padStart(2,'0')+'-venue-'+(i%30)+'-hall-'+(i%9),'film-'+a+'-'+(i%60),d,'10:00',110,'venue-'+(i%30)));n++;}
  big[A.newId(1e12+a,()=>a/20)]=A.make({kind:'archive',now:1e12+a,title:'我的第 '+a+' 届影展',progs:['p'+a],rows});}
 const size=JSON.stringify(S.cleanArch(big)).length;assert(n===3000&&size<400*1024,'3000 archived screenings take '+Math.round(size/1024)+'KB');}

// 8. 完整备份恢复与清空云端都带上档案；坏档案键不能被静默丢弃
{const local={watched:{},holder:{n:'',t:0},photo:{d:'',t:0},picks:{k:[CIN],t:1},arch:{}};
 const backup=Object.assign({},S.clean({holder:{n:'',t:0},photo:{d:'',t:0},picks:{k:GH.map(r=>r.key),t:1},arch:{[id]:e}}));
 const r=B.restore(local,B.encode(backup),9000);assert(r.arch[id]&&r.arch[id].t===9000,'backup restores archives');
 assert.deepEqual(r.picks.k,[CIN],'restored plan drops screenings that the restored archive holds');
 const emptied=B.empty({arch:{[id]:e}},9000);assert.equal(emptied.arch[id].del,1,'clearing the cloud tombstones archives');
 const bad=B.encode(backup);bad.profile.arch['bad id']=e;
 assert.throws(()=>B.decode(bad),/Invalid archive data/,'malformed archive keys must not be silently dropped');}

// 9. 小程序：同步应用时先合并档案再过滤；本机重新加入排片会从档案的 out 里去掉；旧 plan 云备份也会过滤已归档场次
{const store={};let cloudGet=null;global.wx={getStorageSync:k=>store[k],setStorageSync:(k,v)=>{store[k]=JSON.parse(JSON.stringify(v));},removeStorageSync:k=>{delete store[k];},cloud:{callFunction:o=>o.name==='plan'&&o.data.action==='get'?Promise.resolve({result:{keys:cloudGet||[]}}):Promise.resolve({result:{}})}};
 global.getApp=()=>({globalData:{data:null}});
 for(const k of Object.keys(require.cache))if(k.includes(path.join('miniprogram','utils')))delete require.cache[k];
 const Arch=require('../miniprogram/utils/archstore.js'),plan=require('../miniprogram/utils/plan.js');
 Arch.mergeIn({[id]:e});assert.equal(Arch.count(),1);
 const before=Arch.rev();Arch.mergeIn({[id]:e});assert.equal(Arch.rev(),before,'merging the same archive is not a change');
 plan.replace(Arch.A.filterPicks(GH.map(r=>r.key).concat([CIN]),Arch.all()));assert.deepEqual([...plan.get()],[CIN]);
 plan.add('11/8-22:40-va-h1');assert(!Arch.all()[id].out['11/8-22:40-va-h1'],'adding it back on this device releases it from the archive');
 assert(store['sk-plan-archive-v1'][id],'saved under sk-plan-archive-v1');
 const sync=fs.readFileSync(path.join(root,'miniprogram/utils/sync.js'),'utf8');
 assert(/if \(d\.arch\) Arch\.mergeIn\(d\.arch\);\s*plan\.replace\(Arch\.A\.filterPicks\(d\.picks\.k, Arch\.all\(\)\)\);/.test(sync),'mini sync merges archives before filtering the plan');
 assert(sync.includes('arch: JSON.parse(JSON.stringify(Arch.all()))')&&sync.includes('Arch.onChange(changed)'),'mini snapshot + change trigger');
 const planSrc=fs.readFileSync(path.join(root,'miniprogram/utils/plan.js'),'utf8');
 assert(planSrc.includes('Arch.A.filterPicks(remote, Arch.all())'),'legacy plan.syncFromCloud filters archived screenings');
 delete global.wx;delete global.getApp;}

// 10. 小程序档案书架与详情页（含：快照不占正式编号、活动场次不待核对/不盖章/不入想看、联映按组成影片盖章、已看/已想看不重复算、单弹层改名备注、删除后 6 秒撤销）
{const EV_KEY='11/6-18:00-va-h1',JT_KEY='11/7-15:00-va-h1';
 const GH_EXT=GH.concat([row(EV_KEY,'ev1','2026-11-06','18:00',60,'va'),row(JT_KEY,'jt1','2026-11-07','15:00',90,'va')]);
 const eExt=A.make({kind:'archive',now:1000,title:'我的金马',progs:['gh'],rows:GH_EXT});
 const sOld=Object.assign({},snap,{at:500,t:500});
 const store={'sk-plan-archive-v1':{[id]:eExt,aaaaaaa1:sOld},'sk-watched-v1':{c:{d:'2026-11-20',r:8,k:'',t:100}}};
 const wx={getStorageSync:k=>store[k],setStorageSync:(k,v)=>{store[k]=JSON.parse(JSON.stringify(v));},setNavigationBarTitle(){},showToast(){},navigateTo(o){wx.last=o.url;},navigateBack(){wx.backed=true;},redirectTo(o){wx.redir=o.url;},showModal(o){wx.modal=o;}};
 global.wx=wx;global.getApp=()=>app;
 const shows=GH_EXT.map(r=>{const [md,t]=r.key.split('-');return {d:md,t,id:r.f,v:r.v,h:'h1',year:2026};});
 const data={films:['a','b','c','p1','p2'].map(f=>({id:f,cn:'影片'+f,version:'4K'})).concat([{id:'ev1',cn:'大师讲堂',ev:1},{id:'jt1',cn:'双片联映',screeningParts:['p1','p2']}]),shows,programmes:[{id:'gh',name:'2026金马影展',kind:'影展专题'}],venues:[{id:'va',name:'甲影院',city:'台北',halls:[{id:'h1',name:'1厅'}]},{id:'vb',name:'乙影院',city:'台北',halls:[]}],changes:{}};
 const app={globalData:{data},onData:()=>()=>{}};
 const pg=dir=>{let def;const src=fs.readFileSync(path.join(root,'miniprogram/packages/collect',dir,dir+'.js'),'utf8');
  vm.runInNewContext(src,{Page:p=>def=p,getApp:()=>app,wx,console,setTimeout:()=>1,clearTimeout(){},require:n=>require(path.join(root,'miniprogram/packages/collect',dir,n))});
  const page=Object.assign({data:JSON.parse(JSON.stringify(def.data)),setData(o){Object.assign(this.data,o);}},def);for(const k in def)if(typeof def[k]==='function')page[k]=def[k].bind(page);return page;};
 for(const k of Object.keys(require.cache))if(k.includes('miniprogram'))delete require.cache[k];
 const shelf=pg('archive');shelf.onLoad();shelf.build();
 assert.equal(shelf.data.groups.length,1);const sp=shelf.data.groups[0].items;assert.equal(sp.length,2);
 assert.equal(sp[0].name,'金马','spine drops 我的 and the year');assert(/看过 0\/5/.test(sp[0].sub));assert(sp[1].snap&&sp[1].sub==='快照');
 shelf.open({currentTarget:{dataset:{id}}});assert(wx.last.endsWith('archive-detail?id='+id));
 const det=pg('archive-detail');det.onLoad({id});det.build();
 assert(det.data.ok&&det.data.title==='我的金马'&&det.data.no==='No.2026-01','snapshots do not shift formal archive serial number');
 assert.deepEqual([det.data.n,det.data.seen,det.data.venues],[5,0,2]);assert.equal(det.data.days.length,3);
 const day1=det.data.days[0].items,day2=det.data.days[1].items;
 assert.equal(day1[0].place,'台北 · 甲影院 · 1厅');assert.equal(day1[0].s,'check','past + not stamped = to check');
 assert.equal(day1[2].s,'ev','event screening is marked ev, not to-check');
 // c watched on another day (2026-11-20), ev1 is event → miss should be [a, b, p1, p2] (4 films)
 assert(det.data.wantTxt.includes('4 部'),'miss excludes ev and films already watched on another date');
 det.stamp({currentTarget:{dataset:{key:'11/6-12:10-va-h1'}}});det.build();
 assert.equal(det.data.seen,1,'stamping from the archive writes the passport');assert(store['sk-watched-v1'].a.d==='2026-11-06');
 // stamping joint screening stamps p1 and p2 (not jt1), and marks row seen
 det.stamp({currentTarget:{dataset:{key:JT_KEY}}});det.build();
 assert(store['sk-watched-v1'].p1&&store['sk-watched-v1'].p2&&!store['sk-watched-v1'].jt1,'joint screening stamps constituent films');
 assert.equal(det.data.seen,2);
 // stamping event does nothing
 det.stamp({currentTarget:{dataset:{key:EV_KEY}}});det.build();
 assert(!store['sk-watched-v1'].ev1,'event cannot be stamped');
 det.skip({currentTarget:{dataset:{key:'11/8-22:40-va-h1'}}});det.build();assert.equal(det.data.days[2].items[0].s,'skip');
 // wantAll adds only remaining unseen & non-wanted film (b), then wantTxt disappears
 assert(det.data.wantTxt.includes('1 部'));
 det.wantAll();assert.equal(det.data.wantTxt,'','want button disappears once all unseen films are in watchlist');
 assert(store['sk-want-v1'].b&&!store['sk-want-v1'].c&&!store['sk-want-v1'].ev1,'want excludes already-watched and event');
 // unified edit modal saves title & note together
 det.edit();assert(det.data.editOpen&&det.data.editTitle==='我的金马');
 det.onEditTitle({detail:{value:'金马 2026 终版'}});det.onEditNote({detail:{value:'很棒的一届'}});det.saveEdit();
 assert(!det.data.editOpen&&det.data.title==='金马 2026 终版'&&det.data.note==='很棒的一届');
 assert(!det.data.canRestore,'every screening is over');
 // delete + 6s undo on archive shelf
 det.del();assert(wx.modal);wx.modal.success({confirm:true});
 assert(wx.backed&&app.globalData.archUndo&&app.globalData.archUndo.id===id,'delete passes undo payload to shelf');
 shelf.onShow();assert(shelf.data.undoTxt==='档案已删除'&&shelf.data.groups[0].items.length===1);
 shelf.undoDel();assert(shelf.data.undoTxt===''&&shelf.data.groups[0].items.length===2,'undo restores deleted archive');
 delete global.wx;delete global.getApp;}

// 11. 小程序个人排片：已散场折叠时 stats.d 与长图保持完整天数；整理弹窗支持改名/备注/顺便盖章及同片多次盖章倒序撤销；快照上限弹窗确认；「我的」页显示档案数
{const sameFilm2=[row('11/6-12:10-va-h1','a','2026-11-06','12:10',100,'va'),row('11/8-19:00-va-h1','a','2026-11-08','19:00',100,'va')];
 const shows=sameFilm2.map(r=>{const [md,t]=r.key.split('-');return {d:md,t,id:r.f,v:r.v,h:'h1',year:2026,p:'gh'};});
 const data={reg:{},films:[{id:'a',cn:'重映片A',version:'4K',min:100,prog:'gh'}],shows,programmes:[{id:'gh',name:'2026金马影展',kind:'影展专题',start:'2026-11-01',end:'2026-11-10'}],venues:[{id:'va',name:'甲影院',city:'台北',halls:[{id:'h1',name:'1厅'}]}],changes:{}};
 const store={'sk-plan-v1':sameFilm2.map(r=>r.key),'sk-watched-v1':{},'sk-plan-archive-v1':{}};
 let modal=null,posterDays=null;
 const wx={getStorageSync:k=>store[k],setStorageSync:(k,v)=>{store[k]=JSON.parse(JSON.stringify(v));},removeStorageSync:k=>{delete store[k];},setNavigationBarTitle(){},showToast(){},showLoading(){},hideLoading(){},showModal(o){modal=o;},showActionSheet(){},createSelectorQuery:()=>({select:()=>({fields:()=>({exec:cb=>cb([{node:{width:0,height:0,getContext:()=>({scale(){},measureText:()=>({width:10}),fillRect(){},fillText(){},beginPath(){},arcTo(){},closePath(){},fill(){},stroke(){},save(){},restore(){},clip(){},arc(){},drawImage(){}}),createImage:()=>({set src(v){this.onload&&this.onload();}})}}])})})}),canvasToTempFilePath(o){o.success({tempFilePath:'/tmp/p.png'});}};
 const app={globalData:{data},onData:()=>()=>{}};
 global.wx=wx;global.getApp=()=>app;
 for(const k of Object.keys(require.cache))if(k.includes('miniprogram'))delete require.cache[k];
 let def;const src=fs.readFileSync(path.join(root,'miniprogram/pages/plan/plan.js'),'utf8');
 vm.runInNewContext(src,{Page:p=>def=p,getApp:()=>app,wx,console,setTimeout:()=>1,clearTimeout(){},require:n=>{
   if(n==='../../utils/poster.js')return {D:{W:1080},layout:()=>({HEAD:200}),heightOf:(days)=>{posterDays=days;return 800;},draw(){}};
   return require(path.join(root,'miniprogram/pages/plan',n));
 }});
 const page=Object.assign({data:JSON.parse(JSON.stringify(def.data)),setData(o){Object.assign(this.data,o);}},def);
 for(const k in def)if(typeof def[k]==='function')page[k]=def[k].bind(page);
 page.onLoad({});page.build();
 assert.equal(page.data.days.length,0,'past screenings are folded by default');
 assert.deepEqual([page.data.stats.n,page.data.stats.d],[2,2],'stats.d counts all scoped days even when past screenings are folded');
 page.makeImage();assert(posterDays&&posterDays.length===2&&posterDays[0].y===2026,'makeImage renders all scoped days with year even when folded');
 const planWxml=fs.readFileSync(path.join(root,'miniprogram/pages/plan/plan.wxml'),'utf8');
 assert(planWxml.includes('class="head-add"')&&planWxml.includes('class="btn ghost tool-sub"'),'mini plan moves Keep picking to header and dims tidy/archive strip');
 const archPageSrc=fs.readFileSync(path.join(root,'miniprogram/packages/collect/archive/archive.js'),'utf8');
 assert(src.includes('Arch.onChange')&&src.includes('SY.stale()')&&archPageSrc.includes('SY.stale()'),'mini plan and archive shelf auto-sync onShow and react to Arch.onChange');
 // tidy modal with custom title, note, and batch stamp on 2 screenings of the same film + undo
 page.openTidyModal('archive',sameFilm2.map(r=>r.key),'2026金马影展');
 assert(page.data.tidyOpen&&/2 场散场了还没盖章/.test(page.data.tidyStampTxt));
 page.onTidyTitle({detail:{value:'金马二刷纪念'}});page.onTidyNote({detail:{value:'两刷神作'}});page.toggleTidyStamp();page.tidyConfirm();
 assert(!page.data.tidyOpen&&store['sk-watched-v1'].a&&store['sk-watched-v1'].a.v.length===2,'batch stamp records both views of same film');
 const savedArch=Object.values(store['sk-plan-archive-v1']).find(x=>!x.del);
 assert(savedArch&&savedArch.title==='金马二刷纪念'&&savedArch.note==='两刷神作');
 page.tidyUndo();
 assert(!store['sk-watched-v1'].a||store['sk-watched-v1'].a.del===1,'reverse undo cleanly removes both views of the same film');
 // snapshot limit confirmation
 for(let i=0;i<5;i++)store['sk-plan-archive-v1']['asnap000'+i]=Object.assign({},snap,{at:i+1,t:i+1,progs:['gh']});
 for(const k of Object.keys(require.cache))if(k.includes('archstore'))delete require.cache[k];
 // reload with 5 snapshots
 let def2;vm.runInNewContext(src,{Page:p=>def2=p,getApp:()=>app,wx,console,setTimeout:()=>1,clearTimeout(){},require:n=>require(path.join(root,'miniprogram/pages/plan',n))});
 const page2=Object.assign({data:JSON.parse(JSON.stringify(def2.data)),setData(o){Object.assign(this.data,o);}},def2);
 for(const k in def2)if(typeof def2[k]==='function')page2[k]=def2[k].bind(page2);
 modal=null;page2.archiveDo('snapshot',sameFilm2.map(r=>r.key),'2026金马影展');
 assert(modal&&/已有 5 份快照/.test(modal.content),'snapshot overwrite asks for confirmation at SNAP_MAX');
 modal.success({confirm:true});
 assert(store['sk-plan-archive-v1']['asnap0000'].del===1,'confirming replaces the oldest snapshot');
 // mini my.js shows archive count
 const mySrc=fs.readFileSync(path.join(root,'miniprogram/pages/my/my.js'),'utf8');
 assert(mySrc.includes("require('../../utils/archstore.js')")&&mySrc.includes('Arch.onChange')&&mySrc.includes("'档案 ' + archN + ' 份'"),'mini my page shows archive count and subscribes to archive changes');
 delete global.wx;delete global.getApp;}

// 12. 网站接线
{const web=fs.readFileSync(path.join(root,'js/archive.js'),'utf8'),planWeb=fs.readFileSync(path.join(root,'js/plan.js'),'utf8'),sync=fs.readFileSync(path.join(root,'js/sync.js'),'utf8'),idx=fs.readFileSync(path.join(root,'index.html'),'utf8'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 ['archivePage','archDetailPage','archEditOpen','tidyOpen','tidyArchive','archOnPlanSave','archPlanRowsHTML','archRemindHTML','archRestoreOpen'].forEach(f=>assert(web.includes('function '+f+'('),f));
 assert(!web.includes('prompt('),'web rename/note uses sheet instead of chained prompt()');
 assert(web.includes("x.kind==='archive'"),'web archive serial number excludes snapshots');
 assert(web.includes('for(let i=(list||[]).length-1;i>=0;i--)'),'web archUnstamp restores in reverse order');
 assert(planWeb.includes("window.addEventListener('hashchange',()=>{if(document.getElementById('tidy-sheet'))tidyClose(true);});"),'tidy-sheet closes on hashchange');
 assert(sync.includes('if(d.arch)archMergeIn(d.arch);d.picks.k=SparrowArchive.filterPicks(d.picks.k,archAll());'),'web applies archives before the plan');
 assert(sync.includes('[c.watched,c.want,c.holder,c.photo,c.picks,c.arch]')&&sync.includes("['my','','plan','archive']"),'web sync refreshes plan and archive routes on remote archive change');
 assert(sync.includes('WATCH_KEY,HOLDER_KEY,PHOTO_KEY,PLAN_KEY,META_KEY,ARCH_KEY')&&sync.includes('archCache=null;'),'applyProfileSafely rolls back ARCH_KEY on storage failure');
 assert(/arch:JSON\.parse\(JSON\.stringify\(archAll\(\)\)\)/.test(sync)&&sync.includes('notesRev,archRev]'),'web snapshot + change detection');
 const v=(idx.match(/shared\/plan-archive\.js\?v=(\w+)/)||[])[1];assert(v&&sw.includes('./shared/plan-archive.js?v='+v),'service worker caches the same plan-archive.js version');
 assert.equal((idx.match(/shared\/psync\.js\?v=(\w+)/)||[])[1],(sw.match(/shared\/psync\.js\?v=(\w+)/)||[])[1],'psync.js version matches sw.js');
 assert.equal((idx.match(/shared\/profile-backup\.js\?v=(\w+)/)||[])[1],(sw.match(/shared\/profile-backup\.js\?v=(\w+)/)||[])[1],'profile-backup.js version matches sw.js');
 const at=f=>idx.indexOf('<script src="js/'+f+'"');assert(at('archive.js')>at('share-export.js')&&at('archive.js')<at('router.js'),'js/archive.js loads after share-export.js, before router.js');
 const mp=fs.readFileSync(path.join(root,'miniprogram/utils/plan-archive.js'),'utf8');assert(mp.includes(fs.readFileSync(path.join(root,'shared/plan-archive.js'),'utf8')),'mini copy is up to date (run node tools/build-fallback.js)');}
// 12. 第二版：理想排片 vs 最终排片对照、可对照的档案、「去年今日」、战报长图、分享
{const R=(k,f,iso,t)=>row(k,f,iso,t,90,'va');
 const sn=A.make({kind:'snapshot',now:100,title:'理想',progs:['golden-horse-2025'],rows:[R('11/1-10:00-va-h1','a','2025-11-01','10:00'),R('11/2-10:00-va-h1','b','2025-11-02','10:00'),R('11/3-10:00-va-h1','c','2025-11-03','10:00')]});
 const fin=A.make({kind:'archive',now:200,title:'最终',progs:['golden-horse-2025'],rows:[R('11/1-10:00-va-h1','a','2025-11-01','10:00'),R('11/4-12:00-va-h1','b','2025-11-04','12:00'),R('11/5-10:00-va-h1','d','2025-11-05','10:00')]});
 const cmp=A.compare(sn,fin);
 assert.deepEqual(cmp.kept,['11/1-10:00-va-h1']);assert.deepEqual(cmp.swapped,[['11/2-10:00-va-h1','11/4-12:00-va-h1']],'same film, new time = swapped');
 assert.deepEqual(cmp.added,['11/5-10:00-va-h1']);assert.deepEqual(cmp.dropped,['11/3-10:00-va-h1']);assert.deepEqual([cmp.a,cmp.b],[3,3]);
 const ar={aaaaaaa1:sn,aaaaaaa2:fin,aaaaaaa3:A.make({kind:'archive',now:300,progs:['other'],rows:[]})};
 assert.deepEqual(A.partners(ar,'aaaaaaa2').map(x=>x.id),['aaaaaaa1'],'archive pairs with snapshots of the same programme');
 assert.deepEqual(A.partners(ar,'aaaaaaa1').map(x=>x.id),['aaaaaaa2'],'snapshot pairs with the archive');
 assert.deepEqual(A.seriesOf('golden-horse-2026'),{s:'golden-horse',y:2026});assert.equal(A.seriesOf('sparrow-tribe-space'),null);
 const ya=A.yearAgo(ar,{progs:{'golden-horse-2026':{name:'2026金马'}},active:['golden-horse-2026','sparrow-tribe-space'],dismissed:{}});
 assert.equal(ya.length,1);assert.equal(ya[0].year,2025);assert.equal(ya[0].last.title,'最终','only real archives, not snapshots');
 assert.equal(A.yearAgo(ar,{progs:{},active:['golden-horse-2026'],dismissed:A.dismiss({},'y:golden-horse-2026',1)}).length,0,'“知道了” hides it for good');
 assert.equal(A.yearAgo(ar,{progs:{},active:['golden-horse-2025'],dismissed:{}}).length,0,'same year is not “last year”');
 // 战报长图：假画布跑一遍，检查高度、文字、超长时的截断
 const P=require('../shared/archive-poster.js'),Rc=require('../shared/recap.js');
 const texts=[];const fake=()=>new Proxy({canvas:{height:4000},measureText:t=>({width:String(t).length*20}),fillText:t=>texts.push(String(t))},{get:(o,k)=>k in o?o[k]:(()=>{}),set:(o,k,v)=>{o[k]=v;return true;}});
 const o={title:'我的2025金马影展',range:'2025 · 11/1 – 11/5',note:'暴雨里跑完',stats:[[3,'选了'],[1,'看过'],[1,'家影院'],[4.5,'小时']],heat:[1,1,0,1,1],recs:'最晚散场 12:00',cmp:'理想 3 场 → 最终 3 场',days:[{d:'11/1',wk:'周六',items:[{t:'10:00',title:'片a',ed:'4K修复',place:'台北 · 甲',st:'seen',score:'4★'},{t:'12:00',title:'片b',place:'台北 · 甲',st:'skip'}]}],T:x=>x};
 const h=P.size(fake(),o);assert(h>1200&&h<2200,'report height '+h);texts.length=0;P.draw(fake(),o,Rc);
 ['我的2025金马影展','10:00','片a  4K修复','看过 4★','放弃','理想 3 场 → 最终 3 场','“暴雨里跑完”'].forEach(t=>assert(texts.some(x=>x.includes(t)),'report draws '+t));
 const many={days:[{d:'1/1',wk:'',items:Array.from({length:120},(_,i)=>({t:'10:00',title:'片'+i,place:'',st:'plan'}))}],stats:[],T:x=>x};texts.length=0;P.draw(fake(),many,Rc);
 assert(texts.some(x=>x.includes('还有 40 场')),'long archives stop at '+P.MAX_ROWS+' rows');assert(P.size(fake(),many)<P.MAX_ROWS*96+2000);
 const mpP=fs.readFileSync(path.join(root,'miniprogram/packages/collect/utils/archive-poster.js'),'utf8');assert(mpP.includes(fs.readFileSync(path.join(root,'shared/archive-poster.js'),'utf8')),'mini copy of archive-poster.js is up to date');
 // 网站接线
 const web=fs.readFileSync(path.join(root,'js/archive.js'),'utf8'),core=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 ['archCmpOf','archCmpHTML','archReport','archReportData','archShare','archYearAgo','archYearAgoHTML'].forEach(f=>assert(web.includes('function '+f+'('),f));
 assert(/archivePoster:"shared\/archive-poster\.js\?v=(\d+)"/.test(core)&&sw.includes('./shared/archive-poster.js?v='+core.match(/archive-poster\.js\?v=(\d+)/)[1]),'archive-poster lazy-loaded and cached at the same version');
 assert(web.includes("if(!r)return archYearAgoHTML();"),'year-ago shows when there is no tidy reminder');
 // 小程序详情页：对照、标签、分享路径
 const store={'sk-plan-archive-v1':{aaaaaaa1:sn,aaaaaaa2:fin},'sk-watched-v1':{}};
 const wx={getStorageSync:k=>store[k],setStorageSync:(k,v)=>{store[k]=JSON.parse(JSON.stringify(v));},setNavigationBarTitle(){},showToast(){},navigateTo(){},showModal(){}};global.wx=wx;
 const data={films:['a','b','c','d'].map(f=>({id:f,cn:'影片'+f})),shows:[],programmes:[{id:'golden-horse-2025',name:'2025金马',kind:'影展专题'}],venues:[{id:'va',name:'甲影院',city:'台北',halls:[{id:'h1',name:'1厅'}]}],changes:{'11/4-12:00-va-h1':{to:'11/9-12:00-va-h1'}}};
 const app={globalData:{data},onData:()=>()=>{}};global.getApp=()=>app;
 for(const k of Object.keys(require.cache))if(k.includes('miniprogram'))delete require.cache[k];
 let def;vm.runInNewContext(fs.readFileSync(path.join(root,'miniprogram/packages/collect/archive-detail/archive-detail.js'),'utf8'),{Page:p=>def=p,getApp:()=>app,wx,console,setTimeout,require:n=>require(path.join(root,'miniprogram/packages/collect/archive-detail',n))});
 const page=Object.assign({data:JSON.parse(JSON.stringify(def.data)),setData(o){Object.assign(this.data,o);}},def);for(const k in def)if(typeof def[k]==='function')page[k]=def[k].bind(page);
 page.onLoad({id:'aaaaaaa2'});page.build();
 assert(page.data.cmp&&/保留 1 · 换场 1 · 新增 1 · 没保留 1/.test(page.data.cmp.sum),page.data.cmp&&page.data.cmp.sum);
 assert.deepEqual(page.data.cmpChips.map(c=>[c.id,c.on]),[['aaaaaaa1',true]]);
 const tags=[].concat(...page.data.days.map(d=>d.items)).map(i=>i.ctag).filter(Boolean).sort();assert.deepEqual(tags,['换场','新增']);
 page.setCmp({currentTarget:{dataset:{id:''}}});assert(!page.data.cmp&&page.data.cmpOff,'comparison can be switched off');
 const sh=page.onShareAppMessage();assert(sh.path.startsWith('/pages/share/share?k='));assert(decodeURIComponent(sh.path.split('k=')[1]).split('~').includes('11/9-12:00-va-h1'),'shared keys follow reschedules');
 const wxml=fs.readFileSync(path.join(root,'miniprogram/packages/collect/archive-detail/archive-detail.wxml'),'utf8');assert(wxml.includes('bindtap="report"')&&wxml.includes('open-type="share"')&&wxml.includes('id="arc-canvas"'));
 const pw=fs.readFileSync(path.join(root,'miniprogram/pages/plan/plan.wxml'),'utf8');assert(pw.includes('bindtap="yagoGo"')&&pw.includes('bindtap="yagoOk"'),'mini plan page shows the year-ago reminder');
 delete global.wx;delete global.getApp;}

console.log('PASS: plan archive — snapshots + stats, stale devices cannot bring archived screenings back (both merge directions, old cloud function), restore/release, reminders (festival / monthly cinema, later ×2), 3000-screening size budget, backup + clear + decode guard, mini-program shelf/detail/plan/my/sync parity, event/joint films, web wiring; v2: snapshot vs final comparison, year-ago reminder, report image, archive sharing');
