// 小程序「一直在同步」（2026-11-22）的回归测试：
// 1. 社区趣味评分一批投票只在开头同步一次档案（以前每张票同步一次，N 部公开评分 = 连续 N 次同步）；
// 2. 小程序 utils/sync.js 在云端合并结果和本机不一致时最多自动补同步 2 次（旧版 psync 云函数清掉新字段时不再转圈）。
const assert=require('assert'),fs=require('fs'),path=require('path');
const Client=require('../shared/taste-client.js');

(async()=>{
  // ——— 1. 投票前同步：一批只同步一次 ———
  let syncs=0,votes=0;const saved={};
  const c=Client.create({defer:f=>setTimeout(f,0),load:()=>({}),save:v=>Object.assign(saved,v),beforeVote:async()=>{syncs++;},
    rpc:async(fn,body)=>{votes++;return {ok:true,summary:{film:body.film}};}});
  const rec={d:'2026-11-01',fun:4,bore:1,tastePublic:true,t:5,tasteAt:{fun:5,bore:5,tastePublic:5}};
  for(let i=0;i<30;i++)c.enqueue('SP-CODE','f'+i,rec);
  for(let i=0;i<200&&(votes<30||c.status()==='busy'||c.status()==='pending');i++)await new Promise(r=>setTimeout(r,5));
  assert.equal(votes,30,'all 30 votes sent');
  // 第一张票开始发送时其余的还没排进来，所以是两批：两次同步（以前 30 次）
  assert(syncs<=2,'at most two profile syncs for 30 votes, got '+syncs);
  // 撤回（fun/bore 为空）不需要同步
  syncs=0;c.enqueue('SP-CODE','f1',{...rec,tastePublic:false});await c.flush();
  assert.equal(syncs,0,'withdraw needs no sync');

  // ——— 2. 小程序同步补同步次数有上限 ———
  const src=fs.readFileSync(path.join(__dirname,'../miniprogram/utils/sync.js'),'utf8');
  assert(/ECHO_MAX\s*=\s*2/.test(src),'echo cap defined');
  assert(/if \(\+\+echo <= ECHO_MAX\) dirty = true;/.test(src),'cloud-differs resync is capped');
  assert(/function changed\(\) \{ if \(applying\|\|clearing\|\|Quota\.inBackoff\(\)\) return; echo = 0;/.test(src),'real local change resets the cap (outside quota backoff)');
  // 社区已排队签名持久化（网站与小程序）
  assert(/sk-taste-observed-v1/.test(fs.readFileSync(path.join(__dirname,'../miniprogram/utils/community.js'),'utf8')),'mini keeps observed votes');
  assert(/sparrow-taste-observed-v1/.test(fs.readFileSync(path.join(__dirname,'../js/sync.js'),'utf8')),'web keeps observed votes');

  // ——— 3. PostgreSQL jsonb 键序重排不触发误判不同（无改动同步不再重复 mg_push） ———
  const S=require('../shared/psync.js');
  const pgJsonb=v=>{
    if(Array.isArray(v))return v.map(pgJsonb);
    if(v&&typeof v==='object'){
      const out={};
      Object.keys(v).sort((a,b)=>a.length-b.length||(a<b?-1:a>b?1:0)).forEach(k=>{out[k]=pgJsonb(v[k]);});
      return out;
    }
    return v;
  };
  const profile=S.clean({
    v:1,
    watched:{
      'very-long-film-id-alpha':{d:'2026-12-20',r:9,k:'',t:100,fun:4,bore:1,tasteAt:{fun:100,bore:100}},
      'ab':{d:'2026-12-21',r:8,k:'',t:200}
    },
    holder:{n:'麻雀',t:50},
    photo:{d:'',t:0},
    picks:{k:['12/25-19:00-v1-h1','12/26-14:00-v2-h2'],t:60},
    want:{'long-want-id':{t:30,p:1},'x':{t:40}},
    tix:{
      'very-long-film-id-alpha|2026-12-20':{t:100,st:'5排6座'},
      'ab|2026-12-21':{t:200,sk:1}
    },
    art:{
      d:{s:'crayon',t:10},
      f:{'very-long-film-id-alpha':{s:'crt',t:11},'ab':{s:'vhs',t:12}},
      ld:{s:'poster',t:15},
      lk:{'very-long-film-id-alpha|2026-12-20':{s:'classic',t:16},'ab|2026-12-21':{s:'poster',t:17}},
      pd:{s:'crayon',p:55,t:18},
      pk:{'very-long-film-id-alpha|2026-12-20':{s:'crt',p:70,t:19},'ab|2026-12-21':{s:'original',p:55,t:20}}
    }
  });
  const remoteFromPg=pgJsonb(profile);
  assert.equal(S.same(profile,remoteFromPg),true,'same() ignores Postgres jsonb object key reordering');
  assert.equal(S.same(S.merge(profile,remoteFromPg),remoteFromPg),true,'no-op merge equals Postgres jsonb remote (skips mg_push)');
  // 数组顺序差异和值差异仍须判为不同
  const reorderedPicks=Object.assign({},profile,{picks:{k:profile.picks.k.slice().reverse(),t:60}});
  assert.equal(S.same(profile,reorderedPicks),false,'same() preserves array order');
  const changedRating=Object.assign({},profile,{watched:Object.assign({},profile.watched,{ab:{d:'2026-12-21',r:7,k:'',t:200}})});
  assert.equal(S.same(profile,changedRating),false,'same() detects real value changes');

  // ——— 4. 小程序 -501003 配额超限报错转成可读提示 ———
  assert(/isQuotaError/.test(src)&&/云同步配额已用完，稍后再试；本机记录已保存/.test(src),'sync.js translates -501003 quota errors');
  assert(/SY\.friendly/.test(fs.readFileSync(path.join(__dirname,'../miniprogram/pages/my/my.js'),'utf8')),'my.js uses SY.friendly for error toasts');

  // ——— 5. 配额保护：plan action=get 合并为一次、调用前判断、-501003 退避（2026-12-26） ———
  let planCalls=0; const qStore={}, prevWx=global.wx;
  global.wx={getStorageSync:k=>qStore[k],setStorageSync:(k,v)=>{qStore[k]=v;},removeStorageSync:k=>{delete qStore[k];},
    cloud:{callFunction:async()=>{planCalls++;return {result:{keys:['k1'],watched:{f1:{d:'2026-12-20',t:1}}}};}}};
  delete require.cache[require.resolve('../miniprogram/utils/cloudquota.js')];
  const Q=require('../miniprogram/utils/cloudquota.js');
  assert(Q.BACKOFF_MS>=30*60*1000,'quota backoff is at least 30 minutes');
  assert(Q.isQuotaError({errMsg:'cloud.callFunction:fail Error: errCode: -501003 exceed request limit'}),'recognizes -501003');
  assert(!Q.isQuotaError(new Error('network timeout')),'non-quota errors do not trigger backoff');
  const pair=await Promise.all([Q.planGet(),Q.planGet()]);
  assert.equal(planCalls,1,'plan/watched share one action=get request');
  assert(pair[0]===pair[1]&&pair[0].keys[0]==='k1'&&pair[0].watched.f1,'shared result carries keys and watched');
  assert.equal(Q.noteQuotaError(new Error('errCode: -501003 exceed request limit')),true,'quota error starts backoff');
  assert(Q.inBackoff(),'in backoff after quota error');
  assert.equal(await Q.planGet(),null,'planGet is skipped during backoff');
  assert.equal(planCalls,1,'no extra cloud call during backoff');
  Q.clearBackoff(); assert(!Q.inBackoff(),'manual success path can clear backoff');
  const planSrc=fs.readFileSync(path.join(__dirname,'../miniprogram/utils/plan.js'),'utf8');
  const watchedSrc=fs.readFileSync(path.join(__dirname,'../miniprogram/utils/watched.js'),'utf8');
  assert(planSrc.indexOf('if (code || get().size)')<planSrc.indexOf('planGet()'),'plan checks sync code/local picks before calling');
  assert(!/callFunction\(\{ name: 'plan', data: \{ action: 'get'/.test(planSrc+watchedSrc),'plan/watched no longer call action=get directly');
  assert(/planGet\(\)/.test(watchedSrc),'watched uses shared planGet');
  assert(/sync\(true\)/.test(src)&&/Quota\.inBackoff\(\)/.test(src),'auto sync respects quota backoff');
  assert(/function sync\(auto\)/.test(src),'manual sync remains available during backoff');
  assert(/inBackoff\(\)/.test(planSrc)&&/noteQuotaError/.test(planSrc),'plan.save honors quota backoff and records quota errors');
  assert(/inBackoff\(\)/.test(watchedSrc)&&/noteQuotaError/.test(watchedSrc),'watched.save honors quota backoff and records quota errors');
  // 行为验证：plan/watched 写入命中 -501003 会进入退避，退避期内本地保存照常但不再发云调用
  let writeCalls=0, failQuota=true;
  global.wx.cloud.callFunction=async()=>{writeCalls++;if(failQuota)throw new Error('errCode: -501003 exceed request limit');return {result:{}};};
  delete require.cache[require.resolve('../miniprogram/utils/plan.js')];
  delete require.cache[require.resolve('../miniprogram/utils/watched.js')];
  const P=require('../miniprogram/utils/plan.js'), W=require('../miniprogram/utils/watched.js');
  P.add('2026-12-27-15:00-v1-h1');
  await new Promise(r=>setTimeout(r,0));
  assert.equal(writeCalls,1,'plan.add attempts cloud push outside backoff');
  assert(Q.inBackoff(),'plan.save quota error starts backoff');
  P.add('2026-12-27-19:00-v1-h2');
  W.set('f1',{d:'2026-12-27',r:8});
  await new Promise(r=>setTimeout(r,0));
  assert.equal(writeCalls,1,'plan/watched skip cloud pushes during backoff');
  assert(P.get().has('2026-12-27-19:00-v1-h2')&&W.get('f1').r===8,'local plan/watched writes still persist during backoff');
  Q.clearBackoff();
  if(prevWx===undefined)delete global.wx;else global.wx=prevWx; // 不污染 check-companion 后续检查

  await require('./check-sync-recovery.js')();
  console.log('PASS: sync quiet — 30 community votes → ≤2 profile syncs (was 30); cloud-differs resync capped at 2; queued votes remembered across launches; jsonb key-order same(); -501003 friendly hint; shared plan get + quota backoff.');
})().catch(e=>{console.error(e);process.exit(1);});
