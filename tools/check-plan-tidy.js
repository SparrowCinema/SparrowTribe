// 整理排片（2026-12-02，网站与小程序）：原来的「清空排片」不管专题筛选、一次清掉全部。现在只作用于当前筛选的专题，
// 可「只移出已散场的场次」或「移出这个范围的全部场次」，6 秒内可撤销；筛选「全部专题」时才清空全部（含已找不到的旧场次键）。
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.join(__dirname,'..');
const NOW=Date.UTC(2026,11,2,7);
const shows=[ // [key, programme, past]
  ['11/6-12:10-a-1','golden-horse-2026',true],['11/7-12:10-a-1','golden-horse-2026',true],
  ['12/1-19:30-b-1','style-kaleidoscope',true],['12/3-19:30-b-1','style-kaleidoscope',false],
  ['12/4-19:30-c-1','cinema-2026',false]].map(([k,p,past])=>({k,p,past}));
const ORPHAN='10/1-10:00-gone-1';

// 1. 网站：tidyKeys / tidyRun / 撤销
{
  const web=fs.readFileSync(path.join(root,'js/plan.js'),'utf8');
  const pick=name=>{const i=web.indexOf('function '+name+'(');assert(i>=0,name);let d=0,j=web.indexOf('{',i);for(;j<web.length;j++){if(web[j]==='{')d++;else if(web[j]==='}'&&!--d)break;}return web.slice(i,j+1);};
  const ctx={picked:new Set([...shows.map(s=>s.k),ORPHAN]),planFilt:'all',LANG:'zh',PG:{'style-kaleidoscope':{name:'风格万相'},'golden-horse-2026':{name:'金马影展'}},
    selList:f=>f==='all'?[]:f.split(','),isPast:s=>s.past,keyOf:s=>s.k,saveSelection(){ctx.saved++;},saved:0,stat(){},route(){},scrollY:0,
    window:{scrollTo(){}},document:{getElementById:()=>null,documentElement:{classList:{remove(){}}}},matchMedia:()=>({matches:true}),
    toast(m,ms,act){ctx.lastToast={m,ms,act};}};
  ctx.scopedRows=()=>{const all=shows.filter(s=>ctx.picked.has(s.k));return ctx.planFilt==='all'?all:all.filter(s=>ctx.selList(ctx.planFilt).includes(s.p));};
  vm.createContext(ctx);vm.runInContext(['const tidyV=(zh,en)=>LANG===\'en\'?en:zh;',pick('planScopeName'),pick('tidyKeys'),pick('tidyClose'),pick('tidyRun')].join('\n')+';this.tidyKeys=tidyKeys;this.tidyRun=tidyRun;this.planScopeName=planScopeName;',ctx);
  ctx.planFilt='style-kaleidoscope';
  assert.deepEqual(ctx.tidyKeys('past'),['12/1-19:30-b-1'],'past: only finished screenings in scope');
  assert.deepEqual(ctx.tidyKeys('all').sort(),['12/1-19:30-b-1','12/3-19:30-b-1'],'all: whole scope, other programmes untouched');
  assert.equal(ctx.planScopeName(),'风格万相');
  ctx.tidyRun('past');
  assert(!ctx.picked.has('12/1-19:30-b-1')&&ctx.picked.size===5,'removed one');
  assert(ctx.lastToast.ms===6000&&ctx.lastToast.act&&/已移出 1 场/.test(ctx.lastToast.m),'undo toast');
  ctx.lastToast.act.fn();assert(ctx.picked.has('12/1-19:30-b-1')&&ctx.picked.size===6,'undo restores');
  ctx.tidyRun('all');assert.equal(ctx.picked.size,4,'scope all keeps golden horse + cinema + orphan');
  assert(ctx.picked.has('11/6-12:10-a-1')&&ctx.picked.has('12/4-19:30-c-1')&&ctx.picked.has(ORPHAN));
  ctx.planFilt='golden-horse-2026,style-kaleidoscope';assert(/金马影展、风格万相/.test(ctx.planScopeName()));
  ctx.planFilt='all';assert.deepEqual(ctx.tidyKeys('past').sort(),['11/6-12:10-a-1','11/7-12:10-a-1']);
  assert(ctx.tidyKeys('all').includes(ORPHAN),'all programmes: clear also drops keys no longer in the schedule');
  const se=fs.readFileSync(path.join(root,'js/share-export.js'),'utf8');
  assert(se.includes("case 'clear-plan':tidyOpen();")&&!se.includes('picked.clear()'),'toolbar opens the tidy sheet, no blind clear');
}

// 2. 小程序：pages/plan 的 clear → 操作菜单 → tidyRun / tidyUndo
{
  let def,sheet,removed=[],added=[],planSet=new Set([...shows.map(s=>s.k),ORPHAN]);
  const plan={get:()=>planSet,removeMany(keys){const r=keys.filter(k=>planSet.has(k));r.forEach(k=>planSet.delete(k));removed.push(...r);return r.length;},addMany(keys){keys.forEach(k=>planSet.add(k));added.push(...keys);}};
  const Lib=require('../miniprogram/utils/library.js');
  const stub=new Proxy({},{get:()=>()=>{}});
  const mods={'../../utils/util.js':{index:()=>({PG:{}}),ended:s=>s.past,keyOf:s=>s.k,progForShow:s=>({id:s.p,name:s.p})},'../../utils/plan.js':plan,'../../utils/i18n.js':{tr:x=>x,isEn:()=>false,dict:()=>({})},'../../utils/library.js':Lib,'../../utils/stats.js':{stat(){}},'../../utils/archstore.js':{A:require('../shared/plan-archive.js'),all:()=>({}),copy:()=>({}),put:()=>true,count:()=>0,dismissed:()=>({}),dismiss(){},onChange:()=>()=>{}}};
  const wx={showActionSheet:o=>{sheet=o;},showToast(){},getStorageSync(){}};
  vm.runInNewContext(fs.readFileSync(path.join(root,'miniprogram/pages/plan/plan.js'),'utf8'),{Page:p=>def=p,getApp:()=>({globalData:{data:{}}}),console,wx,require:n=>mods[n]||stub,setTimeout:()=>1,clearTimeout(){}});
  const page={data:{pf:'style-kaleidoscope',progs:[{id:'all',n:'全部专题',selected:false},{id:'style-kaleidoscope',n:'风格万相',selected:true}]},_list:shows.filter(s=>s.p==='style-kaleidoscope'),setData(o){Object.assign(this.data,o);}};
  for(const k of ['clear','tidyRun','tidyUndo','undoShow','archiveDo','archiveRows'])page[k]=def[k].bind(page);
  // 第一层是收进档案 / 存快照 / 直接删除…，原来的两项删除在「直接删除，不留档案…」里
  const del=()=>{assert.deepEqual(sheet.itemList.slice(-2),['存一份快照（不移出）','直接删除，不留档案…']);sheet.success({tapIndex:sheet.itemList.length-1});};
  page.clear();
  assert.deepEqual(sheet.itemList.slice(0,2),['收进档案 · 已散场的 1 场','收进档案 · 全部 2 场']);del();
  assert.deepEqual(sheet.itemList,['移出已散场的 1 场','移出这个范围的全部 2 场']);
  assert(/风格万相 · 共 2 场，已散场 1 场 · 其他专题 4 场不受影响/.test(sheet.alertText),sheet.alertText);
  sheet.success({tapIndex:0});assert.deepEqual(removed,['12/1-19:30-b-1']);assert.equal(page.data.undoTxt,'已移出 1 场排片');
  page.tidyUndo();assert(planSet.has('12/1-19:30-b-1')&&page.data.undoTxt==='','undo restores');
  page.clear();del();sheet.success({tapIndex:1});assert.equal(planSet.size,4,'scope all keeps other programmes');
  page.data.pf='all';page.data.progs.forEach(p=>p.selected=p.id==='all');page._list=shows.filter(s=>planSet.has(s.k));
  page.clear();del();assert.equal(sheet.itemList[1],'清空全部 4 场');sheet.success({tapIndex:1});assert.equal(planSet.size,0,'all programmes clears every key, including stale ones');
  const wxml=fs.readFileSync(path.join(root,'miniprogram/pages/plan/plan.wxml'),'utf8');
  assert(wxml.includes("L.t(i,'整理排片')")&&wxml.includes('bindtap="tidyUndo"'),'toolbar label and undo bar');
}
console.log('PASS: plan tidy — web and mini-program tidy only the filtered programmes, past-only option, 6s undo, clear-all still drops stale keys');
