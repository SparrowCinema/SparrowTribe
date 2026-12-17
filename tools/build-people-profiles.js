// Build compact personal profile indexes from existing film bios (including short-film parts).
// A joint biography is never presented as an individual's biography. Editorial profiles take priority.
'use strict';
const P = require('../shared/people.js');
const clean = s => typeof s === 'string' ? s.trim() : '';
const score = s => {
  s = clean(s);
  if (!s) return 0;
  // Prefer substantial existing biographies over generic descriptions of a programme.
  return /个人履历.{0,8}(待|较少)|资料.{0,8}(待|暂无)|创作经历涵盖独立影像与短片实践|works in short-form filmmaking|This programme presents/i.test(s)
    ? Math.min(s.length, 40) : s.length;
};
function build(people, films, enFilms, editorial) {
  const idx = P.index(people), out = {}, ids = new Set(people.map(p => p.id));
  for (const p of people) out[p.id] = {};
  const best = {};
  const credits = {};
  function add(f, e, ref, parent) {
    if (!f || f.ev || f.blind || f.blindBox || !f.dir) return;
    const ds = P.directorsOf(f, e), matches = ds.map(d => P.idOf(d, idx));
    // Only a single, unambiguous directing credit may supply a personal biography.
    const solo = ds.length === 1 && !!matches[0] && !f.coDirector;
    for (const id of new Set(matches.filter(Boolean))) {
      if (!ids.has(id) || id === 'to-be-revealed') continue;
      const o = out[id], b = best[id] || (best[id] = {});
      if (ref.part !== undefined) {
        const title = clean(f.cn), titleEn = clean(f.en) || title;
        if (title) {
          const list = credits[id] || (credits[id] = []);
          const k = title + '|' + (f.y || '');
          if (!list.some(x => x.k === k)) list.push({k, title, titleEn, y: f.y || '', film: parent.id});
        }
      }
      const life = solo ? clean(f.dirLife) : '';
      if (life && !o.life) o.life = life;
      const lifeEn = solo ? clean(e && e.dirLife) : '';
      if (lifeEn && !o.lifeEn) o.lifeEn = lifeEn;
      for (const [lang, bio] of [['zh', clean(f.bio)], ['en', clean(f.bioEn) || clean(e && e.bio)]]) {
        const n = score(bio);
        if (!n) continue;
        // Use the best individual text; joint texts may be shown only with an explicit label.
        const slot = lang + (solo ? '' : 'Joint');
        if (!b[slot] || n > b[slot].n) {
          // A short-film text is stored directly, avoiding loading the entire omnibus.
          b[slot] = {n, value: ref.part === undefined ? {film: ref.film} : {text: bio}};
        }
      }
    }
  }
  for (const f of films) {
    if (!f || f.ev) continue;
    const e = (enFilms || {})[f.id] || {};
    // Do not use the omnibus's aggregated directing credits or biography for an individual.
    if (!Array.isArray(f.parts) || !f.parts.length) add(f, e, {film: f.id}, f);
    for (const [i, m] of (f.parts || []).entries()) add(m, null, {film:f.id, part:i}, f);
  }
  for (const p of people) {
    const id = p.id, o = out[id], b = best[id] || {}, ed = editorial[id];
    if (ed) {
      if (clean(ed.life) && !o.life) o.life = clean(ed.life);
      if (clean(ed.zh)) o.zh = {text: clean(ed.zh)};
      if (clean(ed.en)) o.en = {text: clean(ed.en)};
    }
    for (const lang of ['zh', 'en']) {
      if (o[lang]) continue;
      const item = b[lang] || b[lang+'Joint'];
      if (item) o[lang] = Object.assign({}, item.value, b[lang] ? {} : {joint:true});
    }
    if (credits[id]) o.shorts = credits[id].sort((a,b)=>(+b.y||0)-(+a.y||0)).map(({k,...x})=>x);
    // Empty profile deliberately remains empty: do not infer birthplace, awards or career.
  }
  return out;
}
module.exports = {build, score};
