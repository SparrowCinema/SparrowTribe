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

// 8. 完整备份恢复与清空云端都带上档案
{const local={watched:{},holder:{n:'',t:0},photo:{d:'',t:0},picks:{k:[CIN],t:1},arch:{}};
 const backup=Object.assign({},S.clean({holder:{n:'',t:0},photo:{d:'',t:0},picks:{k:GH.map(r=>r.key),t:1},arch:{[id]:e}}));
 const r=B.restore(local,B.encode(backup),9000);assert(r.arch[id]&&r.arch[id].t===9000,'backup restores archives');
 assert.deepEqual(r.picks.k,[CIN],'restored plan drops screenings that the restored archive holds');
 const emptied=B.empty({arch:{[id]:e}},9000);assert.equal(emptied.arch[id].del,1,'clearing the cloud tombstones archives');}

// 9. 小程序：同步应用时先合并档案再过滤；本机重新加入排片会从档案的 out 里去掉
{const store={};global.wx={getStorageSync:k=>store[k],setStorageSync:(k,v)=>{store[k]=JSON.parse(JSON.stringify(v));},removeStorageSync:k=>{delete store[k];},cloud:null};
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
 delete global.wx;delete global.getApp;}

// 10. 小程序档案书架与详情页
{const store={'sk-plan-archive-v1':{[id]:e,aaaaaaa1:s1}};
 const wx={getStorageSync:k=>store[k],setStorageSync:(k,v)=>{store[k]=JSON.parse(JSON.stringify(v));},setNavigationBarTitle(){},showToast(){},navigateTo(o){wx.last=o.url;},showModal(o){wx.modal=o;}};
 global.wx=wx;global.getApp=()=>app;
 const shows=GH.map(r=>{const [md,t]=r.key.split('-');return {d:md,t,id:r.f,v:r.v,h:'h1',year:2026};});
 const data={films:['a','b','c'].map(f=>({id:f,cn:'影片'+f,version:'4K'})),shows,programmes:[{id:'gh',name:'2026金马影展',kind:'影展专题'}],venues:[{id:'va',name:'甲影院',city:'台北',halls:[{id:'h1',name:'1厅'}]},{id:'vb',name:'乙影院',city:'台北',halls:[]}],changes:{}};
 const app={globalData:{data},onData:()=>()=>{}};
 const pg=dir=>{let def;const src=fs.readFileSync(path.join(root,'miniprogram/packages/collect',dir,dir+'.js'),'utf8');
  vm.runInNewContext(src,{Page:p=>def=p,getApp:()=>app,wx,console,setTimeout,require:n=>require(path.join(root,'miniprogram/packages/collect',dir,n))});
  const page=Object.assign({data:JSON.parse(JSON.stringify(def.data)),setData(o){Object.assign(this.data,o);}},def);for(const k in def)if(typeof def[k]==='function')page[k]=def[k].bind(page);return page;};
 for(const k of Object.keys(require.cache))if(k.includes('miniprogram'))delete require.cache[k];
 const shelf=pg('archive');shelf.onLoad();shelf.build();
 assert.equal(shelf.data.groups.length,1);const sp=shelf.data.groups[0].items;assert.equal(sp.length,2);
 assert.equal(sp[0].name,'金马','spine drops 我的 and the year');assert(/看过 0\/3/.test(sp[0].sub));assert(sp[1].snap&&sp[1].sub==='快照');
 shelf.open({currentTarget:{dataset:{id}}});assert(wx.last.endsWith('archive-detail?id='+id));
 const det=pg('archive-detail');det.onLoad({id});det.build();
 assert(det.data.ok&&det.data.title==='我的金马'&&/No\.2026-0\d/.test(det.data.no));
 assert.deepEqual([det.data.n,det.data.seen,det.data.venues],[3,0,2]);assert.equal(det.data.days.length,2);
 assert.equal(det.data.days[0].items[0].place,'台北 · 甲影院 · 1厅');assert.equal(det.data.days[0].items[0].s,'check','past + not stamped = to check');
 det.stamp({currentTarget:{dataset:{key:'11/6-12:10-va-h1'}}});det.build();
 assert.equal(det.data.seen,1,'stamping from the archive writes the passport');assert(store['sk-watched-v1'].a.d==='2026-11-06');
 det.skip({currentTarget:{dataset:{key:'11/8-22:40-va-h1'}}});det.build();assert.equal(det.data.days[1].items[0].s,'skip');
 assert(det.data.wantTxt.includes('2 部'));assert(!det.data.canRestore,'every screening is over');
 delete global.wx;delete global.getApp;}

// 11. 网站接线
{const web=fs.readFileSync(path.join(root,'js/archive.js'),'utf8'),sync=fs.readFileSync(path.join(root,'js/sync.js'),'utf8'),idx=fs.readFileSync(path.join(root,'index.html'),'utf8'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 ['archivePage','archDetailPage','tidyOpen','tidyArchive','archOnPlanSave','archPlanRowsHTML','archRemindHTML','archRestoreOpen'].forEach(f=>assert(web.includes('function '+f+'('),f));
 assert(sync.includes('if(d.arch)archMergeIn(d.arch);d.picks.k=SparrowArchive.filterPicks(d.picks.k,archAll());'),'web applies archives before the plan');
 assert(/arch:JSON\.parse\(JSON\.stringify\(archAll\(\)\)\)/.test(sync)&&sync.includes('notesRev,archRev]'),'web snapshot + change detection');
 const v=(idx.match(/shared\/plan-archive\.js\?v=(\w+)/)||[])[1];assert(v&&sw.includes('./shared/plan-archive.js?v='+v),'service worker caches the same plan-archive.js version');
 assert.equal((idx.match(/shared\/psync\.js\?v=(\w+)/)||[])[1],(sw.match(/shared\/psync\.js\?v=(\w+)/)||[])[1],'psync.js version matches sw.js');
 const at=f=>idx.indexOf('<script src="js/'+f+'"');assert(at('archive.js')>at('share-export.js')&&at('archive.js')<at('router.js'),'js/archive.js loads after share-export.js, before router.js');
 const mp=fs.readFileSync(path.join(root,'miniprogram/utils/plan-archive.js'),'utf8');assert(mp.includes(fs.readFileSync(path.join(root,'shared/plan-archive.js'),'utf8')),'mini copy is up to date (run node tools/build-fallback.js)');}
console.log('PASS: plan archive — snapshots + stats, stale devices cannot bring archived screenings back (both merge directions, old cloud function), restore/release, reminders (festival / monthly cinema, later ×2), 3000-screening size budget, backup + clear, mini-program shelf/detail/sync, web wiring');
