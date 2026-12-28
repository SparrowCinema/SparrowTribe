// 个人档案同步码（与网站共用）：经 psync 云函数与 Supabase 合并，规则见 psync.js
const S = require('./psync.js');
const Backup=require('./profile-backup.js');
const W = require('./watched.js');
const Want = require('./want.js');
const MyP = require('./myposter.js');
const plan = require('./plan.js');
const Tix = require('./ticketstore.js');
const Art = require('./ticket-sketch.js');
const Notes = require('./notes.js');
const Arch = require('./archstore.js');
const FJ = require('./festival-journal.js');
const AE = require('./annual-entry.js');
const Quota = require('./cloudquota.js');
const artRead = k => wx.getStorageSync(k), artWrite = (k, v) => wx.setStorageSync(k, v);
const KEY = 'sk-sync';
let busy = null, applying = false, clearing = false, timer = 0, dirty = false;
// 云端与本机不一致时自动补同步的次数上限（旧版云函数清新字段时不再转圈，2026-11-22）
let echo = 0;
const ECHO_MAX = 2;
const status = { state: 'idle', msg: '', at: 0 };
const listeners = [];

const state = () => { try { return wx.getStorageSync(KEY) || null; } catch (e) { return null; } };
const setState = v => { try { v ? wx.setStorageSync(KEY, v) : wx.removeStorageSync(KEY); } catch (e) { } };
const emit = () => listeners.forEach(fn => fn());
const onStatus = fn => { listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; };
async function call(data) {
  const started = Quota.generation();
  try {
    const r = (await wx.cloud.callFunction({ name: 'psync', data })).result || {};
    if (!r.ok && Quota.isQuotaError(r)) throw new Error(r.msg || r.errMsg || r.message);
    if (r.ok && data.action === 'sync') {
      Quota.clearBackoff(started);
      plan.flushPending();
    }
    return r;
  } catch (e) { Quota.noteQuotaError(e); throw e; }
}

function photoB64() {
  const p = W.photo(); if (!p) return '';
  try { return 'data:image/jpeg;base64,' + wx.getFileSystemManager().readFileSync(p, 'base64'); } catch (e) { return ''; }
}
function snapshot(forCloud) {
  const m = W.meta();
  return { v: 1, watched: W.all(), holder: { n: W.holder(), t: m.holder || 0 }, photo: { d: photoB64(), t: m.photo || 0 }, picks: { k: [...plan.get()], t: m.picks || 0 }, want: JSON.parse(JSON.stringify(Want.all())), tix: Tix.snapshot(), art: Art.artSnapshot(artRead), pp: JSON.parse(JSON.stringify(MyP.all())), notes: forCloud ? Notes.forCloud() : JSON.parse(JSON.stringify(Notes.all())), arch: JSON.parse(JSON.stringify(Arch.all())), fj: FJ.all(), at: AE && AE.draftSnap ? AE.draftSnap() : {} };
}
function apply(d) {
  applying = true;
  try {
    W.replaceAll(d.watched);
    W.setHolder(d.holder.n, true);
    const old = W.photo(), fs = wx.getFileSystemManager();
    if (d.photo.d) {
      const cur = photoB64();
      if (cur !== d.photo.d) {
        const path = wx.env.USER_DATA_PATH + '/holder-' + Date.now() + '.jpg';
        fs.writeFileSync(path, d.photo.d.replace(/^data:image\/jpeg;base64,/, ''), 'base64');
        W.setPhoto(path, true); if (old) { try { fs.unlinkSync(old); } catch (e) { } }
      }
    } else if (old) { W.setPhoto('', true); try { fs.unlinkSync(old); } catch (e) { } }
    // 排片档案馆合并而不是覆盖，再去掉已收进档案的场次
    if (d.arch) Arch.mergeIn(d.arch);
    plan.replace(Arch.A.filterPicks(d.picks.k, Arch.all()));
    if (d.want) Want.replaceAll(d.want);
    // 票根合并而不是覆盖（旧版云函数不认识 tix，覆盖会清空本机票根）
    if (d.tix) Tix.replaceAll(S.mergeTix(Tix.all(), d.tix));
    if (d.art) Art.applyArt(artRead, artWrite, d.art);
    if (d.pp) MyP.replaceAll(S.mergePP(MyP.all(), d.pp)); // 海报同理合并
    if (d.fj) FJ.replaceAll(S.mergeFJ(FJ.all(), d.fj)); // 影展总结：合并而不是覆盖（旧版云函数不认识 fj）
    if (d.at && AE && AE.draftApply) AE.draftApply(S.mergeAT(AE.draftSnap(), d.at)); // 年度十佳个人草稿同样合并
    if (d.notes) Notes.mergeCloud(d.notes);
    W.setMeta({ holder: d.holder.t, photo: d.photo.t, picks: d.picks.t });
  } finally { applying = false; try { require('./tabbar.js').touch(); } catch (e) { } } // 静默写入不触发 onChange：让标签页下次显示时重建
}

// 云函数报错转人话（原文在控制台）
function friendly(m, silent) {
  if (m && typeof m === 'object') m = m.message || m.errMsg || '';
  m = String(m || ''); if (!silent) { try { console.warn('[sync]', m); } catch (e) { } }
  if (/-504002|functions execute fail/i.test(m)) return '云函数执行失败（psync · -504002），请稍后重试。';
  if (/FUNCTION_NOT_FOUND|-501000|FunctionName/.test(m)) return '云函数 psync 还没部署到当前云环境（需在开发者工具里上传并部署）';
  if (Quota.isQuotaError(m)) return '云同步配额已用完，稍后再试；本机记录已保存';
  if (/-501007|INVALID_ENV|env not exist|-501001/.test(m)) return '云开发环境不可用，请检查环境 ID';
  if (/timeout|time out|-504003|-501002/i.test(m)) return '网络超时，稍后再试';
  return m.length > 60 ? m.slice(0, 60) + '…' : m;
}
function run() {
  const st = state(); if (!st || !st.code) return Promise.resolve();
  status.state = 'busy'; emit(); dirty = false;
  return call({ action: 'sync', code: st.code, state: snapshot(true) }).then(r => {
    if (!r.ok) throw new Error(r.msg || 'fail');
    // 请求在路上时本机可能又改了：先和现在的本机再合并一次，避免旧快照覆盖新改动
    if (r.changed || dirty) {
      const cloud = S.clean(r.merged), local = snapshot(true), next = S.merge(local, cloud);
      if (!S.same(next, local)) apply(next);
      if (!S.same(next, cloud)) {
        if (++echo <= ECHO_MAX) dirty = true;
        else { try { console.warn('[sync] 云端返回的档案缺少本机的部分字段（psync 云函数可能需要重新部署），暂停自动补同步'); } catch (e) { } }
      } else echo = 0;
    }
    setState(Object.assign({}, st, { rev: r.rev, at: Date.now() }));
    status.state = 'ok'; status.msg = ''; status.at = Date.now(); emit(); return r;
  }).catch(e => { status.state = 'error'; status.msg = friendly(e); emit(); throw e; });
}
// auto=自动同步，退避期内跳过；手动同步不传，仍可试一次
function track(task) {
  busy = Promise.resolve().then(task).finally(() => {
    busy = null;
    if (dirty && !clearing) { dirty = false; clearTimeout(timer); timer = setTimeout(quiet, 1500); }
  });
  return busy;
}
function sync(auto) {
  if (clearing) return Promise.resolve();
  if (auto && Quota.inBackoff()) return Promise.resolve(null);
  return busy || track(run);
}
const quiet = () => sync(true).catch(() => { });
async function syncBeforeVote() { if (busy) await busy; if (Quota.inBackoff()) return; return sync(true); }
const OFF = 'sk-sync-off';
const setOff = v => { try { v ? wx.setStorageSync(OFF, 1) : wx.removeStorageSync(OFF); } catch (e) { } };
const isOff = () => { try { return !!wx.getStorageSync(OFF); } catch (e) { return false; } };
// 微信登录：openid 绑定同步码，换手机自动取回；取不到身份退回随机码
function wxLogin(allowNew = false) {
  if (busy || clearing) return Promise.reject(new Error('同步中，请稍后再试'));
  return track(async () => {
    let r, wxBound = true;
    try {
      r = await call({ action: 'wx' });
      if (!r.ok || !r.code) throw new Error(r.msg || 'fail');
    } catch (e) {
      if (!allowNew || Quota.isQuotaError(e)) throw e;
      wxBound = false;
      r = await call({ action: 'new' });
      if (!r.code) throw new Error('fail');
    }
    setOff(false); setState({ code: r.code, rev: 0, at: 0, wx: wxBound ? 1 : 0 });
    return run();
  });
}
function start() { return wxLogin(true); }
async function join(input) {
  const code = S.normalize(input); if (!code) throw new Error('bad');
  // 等旧档案写完再切换，绑定失败时保留原码、版本、上次同步时间和停止同步设置。
  if (busy) await busy.catch(() => {});
  if (busy || clearing) throw new Error('同步中，请稍后再试');
  return track(async () => {
    status.state = 'busy'; emit();
    try {
      const r = await call({ action: 'bind', code });
      if (!r.ok || (r.code && r.code !== code)) throw new Error(r.msg || '同步码绑定失败');
      wx.setStorageSync(KEY, { code, rev: 0, at: 0, wx: 1 });
      setOff(false);
    } catch (e) {
      status.state = 'error'; status.msg = friendly(e); emit(); throw e;
    }
    return run();
  });
}
// 扫码连接网站：解析 SPARROW-SYNC:<同步码>，认不出返回 ''
function fromScan(text) { const m = /SP-[A-Za-z0-9-]+/i.exec(String(text || '')); return m ? (S.normalize(m[0]) || '') : ''; }
function stop() { setOff(true); setState(null); status.state = 'idle'; status.msg = ''; status.at = 0; emit(); }
// 本机有改动时 3 秒后自动同步；应用从后台回来或进入「我的」页时拉取一次
function changed() { if (applying||clearing||Quota.inBackoff()) return; echo = 0; const st = state(); if (!st || !st.code) return; if (busy) dirty = true; clearTimeout(timer); timer = setTimeout(quiet, 3000); }
function init() { W.onChange(changed); plan.onChange(changed); Want.onChange(changed); Tix.onChange(changed); MyP.onChange(changed); Notes.onChange(changed); Arch.onChange(changed); FJ.onChange(changed); if (Quota.inBackoff()) return; const st = state(); if (st && st.code) quiet(); else if (!isOff() && !clearing) wxLogin().catch(() => { }); }
function stale() { const st = state(); return !!(st && st.code && !Quota.inBackoff() && Date.now() - (st.at || 0) > 30000); }

async function restore(value){if(busy)await busy;const next=Backup.restore(snapshot(false),value);apply(next);changed();}
async function clearCloud(){if(clearing)return;if(busy)await busy;await sync();clearing=true;clearTimeout(timer);try{const st=state();if(!st?.code)throw new Error('No sync code');const empty=Backup.empty(snapshot(true)),r=await call({action:'sync',code:st.code,state:empty});if(!r.ok)throw new Error('Cloud clear failed');stop();}finally{clearing=false;}}
module.exports = { fromScan, snapshot,restore,clearCloud,state, status, onStatus, sync, quiet, syncBeforeVote, start, join, stop, init, stale, changed, friendly, normalize: S.normalize };
