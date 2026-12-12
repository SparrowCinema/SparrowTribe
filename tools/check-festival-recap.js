// Run with node tools/check-festival-recap.js
const assert = require('node:assert/strict');
for (const R of [require('../shared/recap.js'), require('../miniprogram/utils/recap.js')]) {
  const films = [
    {id:'a', date:'2026-12-10'}, {id:'b', date:'2026-12-09'},
    {id:'c', date:'2026-12-10'}, {id:'d', date:'2025-12-10'}
  ];
  const skipped = new Set(['b','d']);
  assert.deepEqual(R.festivalStats(films,false), [[3,'观影天数'],[2,'单日最多 · 12.10']]);
  const selected = R.selectedFilms(films,skipped);
  assert.deepEqual(selected.map(f=>f.id), ['a','c']);
  assert.deepEqual(R.festivalStats(selected,false), [[1,'观影天数'],[2,'单日最多 · 12.10']]);
  assert.equal(R.selectedFilms(films,new Set(films.map(f=>f.id))).length,0);
  skipped.clear();
  assert.equal(R.selectedFilms(films,skipped).length,4);

  // All combinations must end at the same offset from the bottom of the canvas.
  const fav = {title:'很长的电影片名'.repeat(8),en:'A very long title '.repeat(8),score:9,shape:1};
  const items = [fav,{title:'第二部',note:'笔记',shape:2}];
  const progs = [{name:'甲',n:1},{name:'乙',n:1}];
  let footerY, depth=0;
  const ctx = new Proxy({
    measureText:t=>({width:String(t).length*25}),
    save(){depth++;},restore(){depth--;},
    createLinearGradient:()=>({addColorStop(){}}),
    fillText(t,x,y){if(t==='扫码盖下你的观影印章')footerY=y;}
  }, {get:(o,k)=>o[k] ?? (()=>{})});
  for(let mask=0;mask<64;mask++){
    const sections=R.SECTIONS.filter((_,i)=>mask&(1<<i)).map(([key])=>key);
    for(const includeNotes of [true,false]){
      const options={items,fav,sections,progs,includeNotes,qr:[[1]],caption:'片'.repeat(26),
        stats:R.festivalStats(films,false),sub:'2026 · 2026海南岛国际电影节'};
      footerY=null;
      R.draw(ctx,options);
      assert.equal(depth,0);
      assert.equal(footerY,R.heightOf(options)-R.FOOT+130);
    }
  }
  for(const photo of [{width:2000,height:800},{width:800,height:2000}]){
    const opts={items,photo,sections:['cover'],qr:[[1]]};
    let drawn;
    ctx.drawImage=(img,x,y,w,h)=>{if(img===photo)drawn={x,y,w,h};};
    R.draw(ctx,opts);
    assert(drawn.x>=64 && drawn.h<=1000);
    assert(Math.abs(drawn.w/drawn.h-photo.width/photo.height)<0.01);
    assert.equal(footerY,R.heightOf(opts)-R.FOOT+130);
    drawn=null;R.draw(ctx,{...opts,sections:['stats']});assert.equal(drawn,null);
  }
  const wall={items,qr:[[1]],sections:['cover','posters']};
  R.draw(ctx,wall);
  assert.ok(Math.abs(footerY-(R.heightOf(wall)-R.FOOT+130)) < 0.01);
}
