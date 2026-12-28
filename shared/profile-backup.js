/* Portable user-owned backups; credentials are deliberately excluded. */
(function(root){
 'use strict';
 const S=typeof module!=='undefined'&&module.exports?require('./psync.js'):root.SparrowSync;
 function encode(profile,at){return {format:'sparrow-film-passport',version:1,exportedAt:new Date(at||Date.now()).toISOString(),profile:S.clean(profile)};}
 function decode(input){
  if(!input||input.format!=='sparrow-film-passport'||input.version!==1||!input.profile||input.profile.v!==1)throw new Error('Invalid passport backup');
  const d=input.profile;
  if(!d.watched||typeof d.watched!=='object'||Array.isArray(d.watched)||!d.holder||typeof d.holder.n!=='string'||!d.photo||typeof d.photo.d!=='string'||!d.picks||!Array.isArray(d.picks.k))throw new Error('Incomplete passport backup');
  if(JSON.stringify(d).length>2500000||Object.keys(d.watched).length>12000||d.picks.k.length>2000)throw new Error('Backup too large');
  for(const id of Object.keys(d.watched)){if(['__proto__','constructor','prototype'].includes(id))throw new Error('Invalid film key');const r=d.watched[id];if(r&&!r.del){const dt=new Date(String(r.d)+'T12:00:00Z');if(!Number.isFinite(dt.getTime())||dt.toISOString().slice(0,10)!==r.d)throw new Error('Invalid viewing date');}}
  const out=S.clean(d);
  // Never silently discard part of a purportedly complete backup.
  if(d.tix!==undefined&&(typeof d.tix!=='object'||Array.isArray(d.tix)||Object.keys(out.tix).length!==Object.keys(d.tix).length))throw new Error('Invalid ticket data');
  if(d.arch!==undefined&&(typeof d.arch!=='object'||Array.isArray(d.arch)||Object.keys(out.arch).length!==Object.keys(d.arch).length))throw new Error('Invalid archive data');
  if(d.fj!==undefined&&(typeof d.fj!=='object'||Array.isArray(d.fj)||Object.keys(out.fj).length!==Object.keys(d.fj).length))throw new Error('Invalid festival recap data');
  if(d.at!==undefined&&(typeof d.at!=='object'||Array.isArray(d.at)||Object.keys(out.at).length!==Object.keys(d.at).length))throw new Error('Invalid annual Top 10 data');
  if(Object.keys(out.watched).length!==Object.keys(d.watched).length||out.photo.d!==d.photo.d||out.holder.n!==d.holder.n||out.picks.k.length!==d.picks.k.length)throw new Error('Invalid passport data');
  return out;
 }
 function restore(local,backup,at){
  local=S.clean(local);backup=decode(backup);const t=at||Date.now();
  Object.keys(backup.watched).forEach(id=>{backup.watched[id].t=t;if(backup.watched[id].tasteAt)Object.keys(backup.watched[id].tasteAt).forEach(k=>backup.watched[id].tasteAt[k]=t);});
  ['holder','photo','picks'].forEach(k=>{backup[k].t=t;});
  Object.keys(backup.tix).forEach(k=>{backup.tix[k].t=t;});
  if(backup.art.d.s)backup.art.d.t=t;Object.keys(backup.art.f).forEach(id=>{backup.art.f[id].t=t;});
  if(backup.art.ld&&backup.art.ld.s)backup.art.ld.t=t;if(backup.art.lk)Object.keys(backup.art.lk).forEach(k=>{backup.art.lk[k].t=t;});
  if(backup.art.pd)backup.art.pd.t=t;
  Object.values(backup.art.pk||{}).forEach(e=>{e.t=t;});
  Object.keys(backup.pp).forEach(id=>{backup.pp[id].t=t;});
  Object.keys(backup.notes).forEach(id=>{backup.notes[id].t=t;});
  Object.keys(backup.arch||{}).forEach(id=>{backup.arch[id].t=t;}); // 排片档案馆（2026-12-02）
  Object.keys(backup.fj||{}).forEach(id=>{backup.fj[id].t=t;}); // 影展总结（2026-12-13）
  Object.keys(backup.at||{}).forEach(yr=>{backup.at[yr].t=t;}); // 年度十佳个人草稿（2026-12-28）
  // Preserve planned screenings already present on the importing device.
  backup.picks.k=[...new Set(local.picks.k.concat(backup.picks.k))];
  return S.merge(local,backup);
 }
 function empty(remote,at){remote=S.clean(remote);const out=S.clean({}),t=Math.max(at||Date.now(),...Object.values(remote.watched).map(r=>r.t+1),...['holder','photo','picks'].map(k=>remote[k].t+1));Object.keys(remote.watched).forEach(id=>{out.watched[id]={del:1,t};});Object.keys(remote.tix).forEach(k=>{out.tix[k]={del:1,t:Math.max(t,remote.tix[k].t+1)};});out.art.d={s:'',t:Math.max(t,remote.art.d.t+1)};Object.keys(remote.art.f).forEach(id=>{out.art.f[id]={del:1,t:Math.max(t,remote.art.f[id].t+1)};});if(remote.art.ld&&(remote.art.ld.s||remote.art.ld.t))out.art.ld={s:'',t:Math.max(t,remote.art.ld.t+1)};if(remote.art.lk&&Object.keys(remote.art.lk).length){out.art.lk={};Object.keys(remote.art.lk).forEach(k=>{out.art.lk[k]={del:1,t:Math.max(t,remote.art.lk[k].t+1)};});}
  if(remote.art.pd)out.art.pd={del:1,t:Math.max(t,remote.art.pd.t+1)};
  if(remote.art.pk){
   out.art.pk={};
   Object.keys(remote.art.pk).forEach(k=>{out.art.pk[k]={del:1,t:Math.max(t,remote.art.pk[k].t+1)};});
  }
  Object.keys(remote.pp).forEach(id=>{out.pp[id]={del:1,t:Math.max(t,remote.pp[id].t+1)};});Object.keys(remote.notes).forEach(id=>{out.notes[id]={del:1,t:Math.max(t,remote.notes[id].t+1)};});Object.keys(remote.arch||{}).forEach(id=>{out.arch[id]={del:1,t:Math.max(t,remote.arch[id].t+1)};});Object.keys(remote.fj||{}).forEach(id=>{out.fj[id]={del:1,t:Math.max(t,remote.fj[id].t+1)};});Object.keys(remote.at||{}).forEach(yr=>{out.at[yr]={del:1,t:Math.max(t,remote.at[yr].t+1)};});['holder','photo','picks'].forEach(k=>out[k].t=t);return out;}
 const api={encode,decode,restore,empty};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SparrowBackup=api;
})(typeof window!=='undefined'?window:this);
