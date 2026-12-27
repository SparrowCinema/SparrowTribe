// 云配额保护：-501003 后退避30分钟，自动同步/启动拉取不重试，手动可试、成功清除；plan get在此合并
const KEY='sk-cloud-quota-backoff-until',BACKOFF_MS=30*60*1000;
const QUOTA_RE=/-501003|-501004|-501015|-501016|exceed request|LimitExceeded|quota|配额/i;
const isQuotaError=e=>QUOTA_RE.test(!e?'':typeof e==='string'?e:String(e.message||e.errMsg||e.msg||e));
const backoffUntil=()=>{try{return Number(wx.getStorageSync(KEY))||0}catch(e){return 0}};
const inBackoff=now=>backoffUntil()>(now||Date.now());
const noteQuotaError=(e,now)=>{if(!isQuotaError(e))return false;try{wx.setStorageSync(KEY,(now||Date.now())+BACKOFF_MS)}catch(err){}return true};
const clearBackoff=()=>{try{wx.removeStorageSync(KEY)}catch(e){}};
let pg=null,pgAt=0;
function planGet(){if(inBackoff())return Promise.resolve(null);const now=Date.now();if(pg&&now-pgAt<30000)return pg;pgAt=now;return pg=wx.cloud.callFunction({name:'plan',data:{action:'get'}}).then(r=>{clearBackoff();return (r&&r.result)||{}}).catch(e=>{noteQuotaError(e);pg=null;throw e})}
module.exports={BACKOFF_MS,isQuotaError,backoffUntil,inBackoff,noteQuotaError,clearBackoff,planGet};
