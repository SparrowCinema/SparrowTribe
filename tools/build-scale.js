// Build static v3 catalogue files from the same published source as getData v2.
'use strict';
const fs = require('fs'), path = require('path');
const Scale = require('../cloudfunctions/getData/scale.js');
const Profiles = require('./build-people-profiles.js');
const ROOT = path.join(__dirname,'..');
const SITE = 'https://sparrowcinema.org/', OLD_SITE = 'https://sparrowcinema.github.io/SparrowTribe/';
const BUNDLED = require('../cloudfunctions/getData/bundled.json');
const read = p => JSON.parse(fs.readFileSync(path.join(ROOT,p),'utf8'));
const optional = (p, fallback) => {try{return read(p)}catch(e){if(e.code==='ENOENT')return fallback;throw e}};
// 导演头像（2026-12-12）：把 data/people-photos.json 的照片和署名并进人物表的 ph，小程序导演页照着显示（照片地址写成站内绝对地址）
function withPhotos(people, photos) {
  const by = new Map(photos.filter(x => x && x.id && x.f && fs.existsSync(path.join(ROOT, x.f))).map(x => [x.id, x]));
  return people.map(p => { const x = by.get(p.id); return x ? Object.assign({}, p, { ph: Object.assign({ u: SITE + x.f, by: x.by || '', lic: x.lic || '' }, x.site ? Object.assign({ site: x.site }, x.siteEn ? { siteEn: x.siteEn } : {}) : {}) }) : p; });
}
function dataset() {
  const cat = read('data/catalog.json'), progs = cat.programmes || [];
  const packs = progs.map(p => p.file ? read(p.file) : null);
  const stale = [], prev = null;
  const has = (dir, name) => BUNDLED[dir].includes(name);
  const films = [], shows = [], seen = new Set();
  progs.forEach((p, i) => {
    const pk = packs[i];
    if (!pk && stale.includes(p.id)) { // 沿用上次缓存
      (prev.films || []).forEach(f => { if (f.prog === p.id && !seen.has(f.id)) { seen.add(f.id); films.push(f); } });
      (prev.shows || []).forEach(x => { if (x.p === p.id) shows.push(x); });
      return;
    }
    if (!pk) return;
    (pk.films || []).forEach(f => {
      if (seen.has(f.id)) return; seen.add(f.id);
      const o = Object.assign({}, f, { prog: f.prog || p.id });
      delete o.ticket;
      // 海报地址只认站内：资料里手写的 posterUrl 只有指向本站（如加 ?v= 刷新缓存）才用，其余一律按 poster 推出。
    // 部署时 tools/localize-posters.py 会把外链 poster 和同值的字段一起改成相对路径 posters/x-<id>.jpg，不能原样交给小程序（相对路径会被当成安装包内文件）
    if (typeof o.posterUrl === 'string') o.posterUrl = o.posterUrl.replace(OLD_SITE, SITE); // 换域名前写的站内地址
    if (!(typeof o.posterUrl === 'string' && o.posterUrl.startsWith(SITE))) delete o.posterUrl;
    if (!has('posters', f.id + '.jpg') && f.poster && !o.posterUrl) o.posterUrl = /^https?:\/\//.test(f.poster) ? f.poster : SITE + f.poster.replace(/^\//, '');
      if (has('tickets', f.id + '.jpg')) o.ticketUrl = '/images/tickets/' + f.id + '.jpg';
      else if (f.ticket) o.ticketUrl = SITE + f.ticket;
      films.push(o);
    });
    (pk.shows || []).forEach(r => {
      const [d, t, id, v = 'premiere', h = 'luxe', sid] = Array.isArray(r) ? r : [r.d, r.t, r.id, r.v, r.h, r.sid];
      let py = (!Array.isArray(r) && r.year) ? r.year : null;
      if (!py && p && p.start && p.end) {
        const sy = +String(p.start).slice(0, 4), sm = +String(p.start).slice(5, 7), ey = +String(p.end).slice(0, 4);
        if (Number.isInteger(sy) && Number.isInteger(ey) && sy >= 1888 && ey >= sy) py = sy === ey ? sy : (+String(d || '').split('/')[0] >= sm ? sy : ey);
      }
      shows.push(Object.assign({ d, t, id, v, h, p: p.id }, sid ? { sid } : {}, py ? { year: py } : {})); // sid：固定场次编号（见 tools/assign-sids.js） // p：场次所属专题（跨影展合并影片按此区分）
    });
  });
  const programmes = progs.map(p => {
    const o = Object.assign({}, p); delete o.file;
    // 联网时头图一律用网站在线图（部署生成的 930px 缩略图 programmes/w930/），换图后无需重新上传小程序；包内缩略图只在离线兜底数据里使用（build-fallback.js）。catalog 可写 coverV 让微信图片缓存失效
    o.cover = p.cover ? SITE + p.cover.replace(/^programmes\/([^/]+)\.(jpe?g|png)$/i, 'programmes/w930/$1.jpg') + (p.coverV ? '?v=' + p.coverV : '') : (has('brand', 'prog-' + p.id + '.jpg') ? '/images/brand/prog-' + p.id + '.jpg' : '');
    o.cardCover = p.cardCover ? SITE + p.cardCover : '';
    return o;
  });

  const en = read('data/i18n/en.json');
  const festivalDates = () => { const d = optional('data/festival-dates.json', null); return d ? {editions:d.editions||[], milestones:d.milestones||{}, closing:d.closing||{}} : null; };
  const people = optional('data/people.json',{people:[]}).people||[];
  const profiles = Profiles.build(people, films, en.films||{}, optional('data/people-bios.json',{profiles:{}}).profiles||{});
  const peopleWithPhotos = withPhotos(people, optional('data/people-photos.json',{photos:[]}).photos||[]);
  return {films,shows,programmes,venues:cat.venues||[],aliases:cat.aliases||{},en,config:require('./build-lottie.js').withLottie(optional('data/config.json',null)),changes:(optional('data/changes.json',{}).moves||{}),guide:optional('data/guide.json',null),festivalDates:festivalDates(),people:peopleWithPhotos,peopleBios:profiles};
}
function main() {
  const check = process.argv.includes('--check');
  if (!check) fs.rmSync(path.join(ROOT,'data/scale'),{recursive:true,force:true});
  let max = 0, total = 0;
  const d=dataset();
  const write=(p, value) => {
    const data = JSON.stringify(value); const size = Buffer.byteLength(data);
    max=Math.max(max,size);total+=size;
    if(!check){const target=path.join(ROOT,p);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,data);}
  };
  const out = Scale.build(d,write);
  // Same profile data consumed by the website on demand and the mini program via v3 metadata.
  write('data/people-profiles.json', {profiles:d.peopleBios||{}});
  const en={...d.en,films:Object.fromEntries(Object.entries(d.en.films||{}).map(([id,f])=>[id,Object.fromEntries(Object.entries(f).filter(([k])=>!Scale.DROP.includes(k)))]))};
  write('data/scale/en-lite.json',en);
  console.log('scale v3:',JSON.stringify(out),'max',Math.round(max/1024)+'KB','total',Math.round(total/1024)+'KB');
}
if (require.main === module) main();
module.exports = {dataset};
