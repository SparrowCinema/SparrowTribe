'use strict';
const assert = require('assert');
const Scale = require('../cloudfunctions/getData/scale.js');
const Client = require('../miniprogram/utils/catalog-scale.js');
const Library = require('../shared/library.js');
async function main(){
 const progs = Array.from({length:100},(_,i)=>({id:'p'+i,start:'2027-01-01',end:i<10?'2027-03-01':'2025-12-31',name:'Programme '+i,sections:{}}));
 const data={programmes:progs,venues:[{id:'v',city:'杭州'}],aliases:{old:'f0'},changes:{a:{to:'b'}},config:{test:1},guide:{chapters:[]},films:[],shows:[],en:{ui:{'片目':'Films'},exact:{},programmes:{},venues:{},films:{}}};
 const long='影人介绍和电影资料。'.repeat(150);
 for(let i=0;i<10000;i++){
   const id='f'+i,p='p'+Math.floor(i/100);
   const f={id,prog:p,cn:'电影 '+i,dir:'导演 '+(i%30),cast:['演员'],poster:'posters/'+id+'.jpg',honors:['入围｜2026 戛纳电影节 · 最佳导演'],syn:long,bio:long,worldPremiere:{kind:'festival',date:'2026-01-01'}};
   data.films.push(f);data.en.films[id]={title:'Film '+i,dir:'Director '+i,syn:'Description '.repeat(150),honors:['入围｜2026 Cannes Film Festival · Best Director']};
   for(let j=0;j<2;j++)data.shows.push({id,p,d:'1/'+(1+i%28),t:j?'19:00':'12:00',v:'v',h:'h',sid:'s'+i+'-'+j});
 }
 const files=new Map(), reads=[];
 const m=Scale.build(data,(p,x)=>files.set(p,x),'2026-12-06');
 const read=async p=>{reads.push(p);assert(files.has(p),'missing '+p);return files.get(p);};
 const req=async x=>Scale.serve({...x,lang:'en'},read);
 const got=await req({v:3,kind:'manifest'});assert(Client.validManifest(got));assert.strictEqual(m.films,10000);assert.strictEqual(m.shows,20000);
 assert(m.initialPages>0&&m.initialPages<m.pageCount);
 const d=Client.empty();
 const maxima={meta:0,page:0,film:0};
 const request=async ev=>{const r=await req(ev);maxima[ev.kind]=Math.max(maxima[ev.kind]||0,Scale.bytes(r));assert(Scale.bytes(r)<800*1024);return r;};
 await Client.readPhase(m,'meta',0,m.metaPages,request,rows=>Client.addMeta(d,rows));
 await Client.readPhase(m,'page',0,m.initialPages,request,rows=>Client.addPage(d,rows));
 assert.strictEqual(d.films.length,1000);assert.strictEqual(d.shows.length,2000);
 await Client.readPhase(m,'page',m.initialPages,m.pageCount,request,rows=>Client.addPage(d,rows));
 assert(Client.complete(m,d));assert.strictEqual(new Set(d.shows.map(s=>s.sid)).size,20000);
 assert(d.films.every(f=>!('syn'in f)&&!('bio'in f)&&f.honors.length&&f.worldPremiere));
 assert.strictEqual(d.en.films.f9999.title,'Film 9999');assert(!d.en.films.f9999.syn);
 assert.strictEqual(d.aliases.old,'f0');assert.strictEqual(d.en.ui['片目'],'Films');
 const n=reads.length;
 const film=await request({v:3,kind:'film',version:m.version,film:'f9999'});
 assert.strictEqual(reads.length,n+1);assert.strictEqual(film.d.syn,long);assert.strictEqual(film.e.syn,data.en.films.f9999.syn);
 const zh=await Scale.serve({v:3,kind:'page',version:m.version,index:0,lang:'zh'},read);
 assert(zh.rows.filter(r=>r[0]==='film').every(r=>r.length===2));
 const wrong=await Scale.serve({v:3,kind:'page',version:'../../',index:0},read);assert(!wrong.ok);
 // 网站部署后旧版本目录已删除：影片长文改读当前清单的版本（2026-12-08）
 {const stale='0'.repeat(24),fid=[...files.keys()].find(k=>k.includes('/film/'));const id=files.get(fid).film;
  const r=await Scale.serve({v:3,kind:'film',version:stale,film:id,lang:'zh'},read);
  assert(r.ok&&r.film===id&&r.version===m.version,'stale version film detail falls back to current manifest');
  const miss=await Scale.serve({v:3,kind:'film',version:stale,film:'no-such-film',lang:'zh'},read);assert(!miss.ok);}
 const invalid=await Scale.serve({v:3,kind:'page',version:m.version,index:-1},read);assert(!invalid.ok);
 let failed=0;await Client.readPhase(m,'page',0,1,async ev=>{if(!failed++)return {ok:false};return request(ev)},()=>{});assert.equal(failed,2);
 const pages=[];let state={};
 for(let n=0;n<Math.ceil(d.films.length/48);n++){state.all=n;const w=Client.pageWindow(d.films,'all',state);assert(w.rows.length<=48);pages.push(...w.rows);}
 assert.equal(pages.length,10000);assert.equal(new Set(pages.map(f=>f.id)).size,10000);
 // No repeated whole-catalogue scans: indexed membership, aliases and scoped screening status agree.
 const ctx={films:d.films,shows:d.shows,programmes:d.programmes,programmeIds:f=>[f.prog],programmeOf:f=>f.prog,showProgramme:s=>s.p,cityOfShow:()=> '杭州',programme:'all',city:'all',picked:new Set(),watched:{},keyOf:s=>s.sid,isPast:()=>false};
 const start=Date.now(), ix=Library.indexedContext(ctx);
 assert.equal(ix.showsByFilm.size,10000);
 for(const f of d.films){assert(Library.inProgramme(f,f.prog,ix));assert(Library.inCity(f,'杭州',ix));assert.equal(Library.showsOf(f,ix).length,2);}
 for(const f of d.films.slice(0,20)){assert.deepStrictEqual(Library.status(f,ix),Library.status(f,ctx));assert.equal(Library.matches(f,'戛纳 最佳导演'),true);}
 const summary='PASS scale v3: '+m.films+' films / '+m.shows+' screenings; '+m.metaPages+' metadata pages / '+m.pageCount+' index pages; first '+m.initialPages+' pages; max page '+Math.ceil(maxima.page/1024)+' KiB; max meta '+Math.ceil(maxima.meta/1024)+' KiB; detail 1 read; indexed checks '+(Date.now()-start)+'ms';console.log(summary);return summary;
}
main().catch(e=>{console.error(e);process.exitCode=1;});
