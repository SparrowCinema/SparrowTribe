const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.resolve(__dirname,'..'),read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
require('./check-premieres.js');
require('./check-aspect-ratios.js');
require('./check-intro.js').run();
const cat=read('data/catalog.json'),en=read('data/i18n/en.json'),films=new Map();
for(const p of cat.programmes){if(!p.file)continue;for(const f of read(p.file).films){
 const label=f.id+' '+f.cn,r=f.contentReview,e=en.films[f.id];
 // 地区只能用小程序地区表里有的键：否则小程序影片页颜色为空，「加入排片」按钮与头像白底白字（2026-12-06 棕榈泉专题写成 intl）
 assert(f.ev||['cn','eu','us','as','me','la'].includes(f.reg),label+' reg must be one of cn/eu/us/as/me/la (got '+f.reg+')');
 assert(Array.isArray(f.warnings),label+' requires a warnings array (empty only when explicitly unverified)');
 assert(r&&['synopsis-reviewed','official-advisory','pending'].includes(r.status),label+' requires contentReview.status');
 assert(/^\d{4}-\d{2}-\d{2}$/.test(r.checked||''),label+' requires review date');
 assert(['unverified','flashing'].includes(r.sensory),label+' requires explicit sensory verification state');
 assert(f.contentNote&&f.editorial,label+' requires guidance and an individual selection note');
 assert(e&&e.contentNote&&e.editorial&&Array.isArray(e.warnings),label+' requires English guidance and note');
 assert(!/[\u3400-\u9fff]/.test(e.contentNote+e.editorial+e.warnings.join('')),label+' English layer contains untranslated material');
 assert(!f.warnings.some(w=>/^(同性恋|同性恋情|跨性别|残障|移民|宗教|女性)$/.test(w)),label+' identity itself must not be a warning');
 if(f.mpa){assert(['G','PG','PG-13','R','NC-17'].includes(f.mpa.rating),label+' invalid MPA classification');assert(f.mpa.checked&&f.mpa.edition,label+' rating needs edition/date');}
 // posterUrl 只用于指向本站的地址（如加 ?v= 刷新缓存）；外链海报写在 poster 里，部署时自动存成站内文件。外链 posterUrl 会让小程序海报丢失
 if(f.posterUrl!==undefined)assert(typeof f.posterUrl==='string'&&(f.posterUrl.startsWith('https://sparrowcinema.org/')||f.posterUrl.startsWith('https://sparrowcinema.github.io/SparrowTribe/')),label+' posterUrl must point to this site; put external poster URLs in poster');
 if(films.has(f.id)){const prev=films.get(f.id);for(const k of ['warnings','contentReview','contentNote','editorial','mpa','worldPremiere','aspectRatio'])assert.deepStrictEqual(f[k],prev[k],label+' guidance differs between programmes');}
 films.set(f.id,f);
}}
// 影展活动格式：线上小程序（已发布版本）的专题页直接 e.lines.map，缺 lines 会让整页空白（2026-12-06 棕榈泉专题）
for(const p of cat.programmes){const kinds=new Set((p.eventKinds||[]).map(k=>k.id)),evEn=((en.programmes||{})[p.id]||{}).evEn||{};
 for(const e of p.events||[]){const label=p.id+' event '+e.id;
  assert(e.id&&e.title&&kinds.has(e.kind),label+' needs id, title and a kind listed in eventKinds');
  assert(Array.isArray(e.lines)&&e.lines.length&&e.lines.every(l=>Array.isArray(l)&&l.length===2&&l.every(x=>typeof x==='string')),label+' needs lines: [["时间","…"],["地点","…"]]');
  assert(Array.isArray(e.dates)&&e.dates.every(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)),label+' needs dates: ["YYYY-MM-DD"]');
  const o=evEn[e.id];if(o&&o.lines)assert(Array.isArray(o.lines)&&o.lines.every(l=>Array.isArray(l)&&l.length===2),label+' English lines must be [[label,value]]');
 }}
// 用词规范（2026-12-02 用户要求）：介绍文字一律写「首作」，不写「处女作」。检查全部数据与界面文案
for(const p of ['data/catalog.json','data/guide.json','data/i18n/en.json',...cat.programmes.filter(p=>p.file).map(p=>p.file)]){
 const txt=fs.readFileSync(path.join(root,p),'utf8');
 assert(!txt.includes('处女作'),p+' contains 处女作; write 首作 instead (e.g. 长片首作 / 最佳首作奖)');
}
console.log('PASS: content notes, verification states and bilingual individual notes for '+films.size+' unique films.');
