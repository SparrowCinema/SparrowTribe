// 小程序「加入排片之前的冲突预警」：showView 用真实数据算出 warn / warnLv，三处模板都绑定（2026-11-30）
const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'..'),base=require('./full-data.js'),U=require('../miniprogram/utils/util.js');
const data=JSON.parse(JSON.stringify(base)),idx=U.index(data);
// 找同一天两场时间重叠、都在未来的场次；没有就造一对
let up=data.shows.filter(s=>idx.F[s.id]&&!U.ended(s,idx)),pair=null;
const ctx=U.plannerCtx(idx);
for(const a of up){for(const c of up){if(a!==c&&a.d===c.d&&a.id!==c.id&&U.Planner.pairConflict(a,c,ctx)==='overlap'){pair=[a,c];break;}}if(pair)break;}
if(!pair){const v=data.venues.find(x=>x.halls.length>1)||data.venues[0],fs2=data.films.filter(f=>f.min).slice(0,2);const d='12/31';
  const a={id:fs2[0].id,p:fs2[0].prog,d,t:'14:00',v:v.id,h:v.halls[0].id},c={id:fs2[1].id,p:fs2[1].prog,d,t:'14:30',v:v.id,h:(v.halls[1]||v.halls[0]).id};data.shows.push(a,c);pair=[a,c];}
const [a,c]=pair,picked=new Set([U.keyOf(a)]);
const va=U.showView(a,U.index(data),data,picked),vc=U.showView(c,U.index(data),data,picked);
assert.equal(va.warn,'','picked show carries no warning');
assert.equal(vc.warnLv,'clash');assert.ok(/^与《.+》重叠 \d+ 分钟$/.test(vc.warn),vc.warn);
assert.equal(U.showView(c,U.index(data),data,new Set()).warn,'','no plan → no warning');
for(const [f,b] of [['pages/film/film.wxml','item.warn'],['pages/schedule/schedule.wxml','item.warn'],['pages/venues/venues.wxml','r.warn']])
  assert.ok(fs.readFileSync(path.join(root,'miniprogram',f),'utf8').includes(b),f+' binds '+b);
assert.ok(fs.readFileSync(path.join(root,'miniprogram/app.wxss'),'utf8').includes('.prewarn'));
console.log('PASS: mini-program pre-add clash warning — '+vc.warn+' (film, schedule list and venue board templates).');
