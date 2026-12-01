#!/usr/bin/env node
/* Automated Film Aspect-Ratio Retriever & Verification Queue CLI
   Queries legitimate public film technical databases for films missing verified aspectRatio:
     1. Blu-ray.com (Original aspect ratio, IMDb ID cross-checked)
     2. ShotOnWhat (distributed aspect ratios, including IMAX 1.90:1 / 1.43:1)
     3. Wikidata SPARQL (P345 IMDb ID -> P2061 aspect ratio)
     4. DVDCompare (Blu-ray / DVD technical specs, exact title + year match)
   Never fabricates or guesses aspect ratios; records verified source URLs in docs/aspect-ratio-evidence.json.

   Usage:
     node tools/fetch-aspect-ratios.js [--programme <id>] [--film <id>] [--apply] [--json] [--recheck]
*/
'use strict';

const fs = require('fs');
const path = require('path');
const A = require('../shared/aspect-ratio.js');

const ROOT = path.resolve(__dirname, '..');
const EVIDENCE_FILE = path.join(ROOT, 'docs/aspect-ratio-evidence.json');
const UA = 'Mozilla/5.0 (compatible; SparrowCinema/1.0; +https://sparrowcinema.org)';

function todayISO() {
  return new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
}

function normTitle(s) {
  return String(s || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]/g, '');
}

function slugify(s) {
  return String(s || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function fetchText(url, headers = {}, timeoutMs = 9000) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      headers: Object.assign({ 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' }, headers),
      signal: ac.signal
    });
    if (!r.ok) return { ok: false, status: r.status, text: '' };
    return { ok: true, status: r.status, text: await r.text() };
  } catch {
    return { ok: false, status: 0, text: '' };
  } finally {
    clearTimeout(timer);
  }
}

async function resolveImdbCandidate(f) {
  if (f.links && f.links.imdb) return f.links.imdb;
  const title = f.en || f.o;
  const yr = typeof f.y === 'number' ? f.y : parseInt(String(f.y || ''), 10);
  if (!title || !yr || /[\u3400-\u9fff]/.test(title)) return null;
  const q = title.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim();
  if (!q || !/^[a-z0-9]/.test(q)) return null;
  const r = await fetchText(`https://v3.sg.media-imdb.com/suggestion/${q[0]}/${encodeURIComponent(q)}.json`, {}, 7000);
  if (!r.ok) return null;
  try {
    const j = JSON.parse(r.text);
    const target = normTitle(title);
    const items = (j.d || []).filter(x => x.id && /^tt\d{6,10}$/.test(x.id) && x.y && Math.abs(x.y - yr) <= 1 && (!x.qid || ['movie', 'short', 'tvMovie'].includes(x.qid)));
    const hit = items.find(x => normTitle(x.l) === target && x.y === yr) || items.find(x => normTitle(x.l) === target);
    return hit ? hit.id : null;
  } catch {
    return null;
  }
}

async function queryWikidata(imdbIds) {
  const out = new Map();
  for (let i = 0; i < imdbIds.length; i += 70) {
    const chunk = imdbIds.slice(i, i + 70);
    const vals = chunk.map(x => `"${x}"`).join(' ');
    const q = `SELECT ?imdb ?item ?arLabel WHERE {
      VALUES ?imdb { ${vals} }
      ?item wdt:P345 ?imdb ; wdt:P2061 ?ar .
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    }`;
    const r = await fetchText('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), {
      Accept: 'application/sparql-results+json'
    }, 15000);
    if (r.ok) {
      try {
        const j = JSON.parse(r.text);
        for (const b of j.results.bindings) {
          const id = b.imdb.value;
          const norm = A.normalizeRatio(b.arLabel && b.arLabel.value);
          if (!norm) continue;
          if (!out.has(id)) out.set(id, { qid: b.item.value.split('/').pop(), ratios: new Set() });
          out.get(id).ratios.add(norm);
        }
      } catch {}
    }
    await new Promise(z => setTimeout(z, 250));
  }
  return out;
}

async function probeBlurayTheatrical(title, yr, imdb) {
  const target = normTitle(title);
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 9000);
  let srText = '';
  try {
    const r = await fetch('https://www.blu-ray.com/search/quicksearch.php', {
      method: 'POST',
      headers: {
        'User-Agent': UA,
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Requested-With': 'XMLHttpRequest'
      },
      body: `section=theatrical&userid=-1&country=US&keyword=${encodeURIComponent(title)}`,
      signal: ac.signal
    });
    if (r.ok) srText = await r.text();
  } catch {} finally {
    clearTimeout(timer);
  }
  if (!srText) return null;
  const urlsM = srText.match(/var urls = new Array\(([^)]*)\)/);
  if (!urlsM) return null;
  const urls = [...urlsM[1].matchAll(/'(https:\/\/www\.blu-ray\.com\/[^']+)'/g)].map(m => m[1]);
  const labels = [...srText.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map(m => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  const cands = [];
  for (let i = 0; i < urls.length; i++) {
    const lbl = labels[i] || '';
    const ym = lbl.match(/\b(19\d\d|20\d\d)\b/);
    const cy = ym ? +ym[1] : null;
    if (yr && cy && Math.abs(cy - yr) > 1) continue;
    const nt = normTitle(lbl.replace(/\b(19\d\d|20\d\d)\b/g, ''));
    if (nt === target || nt.replace(/^the/, '') === target.replace(/^the/, '')) {
      cands.push({ href: urls[i], exact: nt === target && cy === yr });
    }
  }
  cands.sort((a, b) => b.exact - a.exact);
  for (const c of cands.slice(0, 3)) {
    const dr = await fetchText(c.href);
    if (!dr.ok) continue;
    const im = dr.text.match(/imdb\.com\/title\/(tt\d{6,10})/i);
    const pageImdb = im ? im[1] : null;
    if (imdb && pageImdb && imdb !== pageImdb) continue;
    if (!pageImdb && !c.exact) continue;
    const tdM = dr.text.match(/<td[^>]*class="specmenu"[^>]*>\s*Technical details\s*<\/td>\s*<td[^>]*class="specitem"[^>]*>([\s\S]*?)<\/td>/i);
    const oarM = dr.text.match(/Original aspect ratio:\s*([^<\n]+)/i);
    const raw = (tdM && tdM[1]) || (oarM && oarM[1]) || '';
    const ratios = [...new Set([...raw.matchAll(/\b\d+\.\d{1,2}\s*:\s*1\b/g)].map(m => A.normalizeRatio(m[0])).filter(Boolean))];
    if (ratios.length) {
      return { ratios, source: c.href, provider: 'blu-ray.com', exactOar: true };
    }
  }
  return null;
}

async function probeBluray(f, imdb) {
  const yr = typeof f.y === 'number' ? f.y : parseInt(String(f.y || ''), 10) || null;
  const titles = [...new Set([f.en, f.o].filter(t => t && !/[\u3400-\u9fff]/.test(t) && t.trim().length >= 2))];
  for (const title of titles) {
    const target = normTitle(title);
    for (const sec of ['bluraymovies', 'digital', 'dvdmovies']) {
      const searchUrl = `https://www.blu-ray.com/search/?quicksearch=1&quicksearch_country=all&quicksearch_keyword=${encodeURIComponent(title)}&section=${sec}`;
      const sr = await fetchText(searchUrl);
      if (!sr.ok) continue;
      const pat = sec === 'digital'
        ? /href="(https:\/\/www\.blu-ray\.com\/(?:digital|itunes)\/[^"]+\/\d+\/)"[^>]*title="([^"]+)"/gi
        : sec === 'dvdmovies'
          ? /href="(https:\/\/www\.blu-ray\.com\/dvd\/[^"]+\/\d+\/)"[^>]*title="([^"]+)"/gi
          : /href="(https:\/\/www\.blu-ray\.com\/movies\/[^"]+\/\d+\/)"[^>]*title="([^"]+)"/gi;
      const cands = [];
      const seen = new Set();
      for (const m of sr.text.matchAll(pat)) {
        const href = m[1], t = m[2];
        if (seen.has(href)) continue;
        seen.add(href);
        const ym = t.match(/\((\d{4})\)/);
        const cy = ym ? +ym[1] : null;
        if (yr && cy && Math.abs(cy - yr) > 1) continue;
        const nt = normTitle(t.replace(/\(\d{4}\)/g, ''));
        if (nt === target || nt.replace(/^the/, '') === target.replace(/^the/, '')) {
          cands.push({ href, exact: nt === target && cy === yr });
        }
      }
      cands.sort((a, b) => b.exact - a.exact);
      for (const c of cands.slice(0, 3)) {
        const dr = await fetchText(c.href);
        if (!dr.ok) continue;
        const im = dr.text.match(/imdb\.com\/title\/(tt\d{6,10})/i);
        const pageImdb = im ? im[1] : null;
        if (imdb && pageImdb && imdb !== pageImdb) continue;
        if (!pageImdb && !c.exact) continue;
        const oarM = dr.text.match(/Original aspect ratio:\s*([^<\n]+)/i);
        const arM = dr.text.match(/(?<!Original )Aspect ratio:\s*([^<\n]+)/i);
        const raw = (oarM && oarM[1]) || (arM && arM[1]) || '';
        const ratios = [...new Set([...raw.matchAll(/\b\d+\.\d{1,2}\s*:\s*1\b/g)].map(m => A.normalizeRatio(m[0])).filter(Boolean))];
        if (ratios.length) {
          return { ratios, source: c.href, provider: 'blu-ray.com', exactOar: !!oarM };
        }
      }
    }
    const theatrical = await probeBlurayTheatrical(title, yr, imdb);
    if (theatrical) return theatrical;
  }
  return null;
}

async function probeShotOnWhat(f) {
  const yr = typeof f.y === 'number' ? f.y : parseInt(String(f.y || ''), 10) || null;
  if (!yr) return null;
  const urls = [];
  for (const t of [f.en, f.o]) {
    if (!t || /[\u3400-\u9fff]/.test(t)) continue;
    const s = slugify(t);
    if (!s) continue;
    urls.push(`https://shotonwhat.com/${s}-${yr}`);
    if (s.startsWith('the-')) urls.push(`https://shotonwhat.com/${s.slice(4)}-${yr}`);
  }
  for (const url of [...new Set(urls)]) {
    const r = await fetchText(url, {}, 7000);
    if (!r.ok) continue;
    const raw = [...r.text.matchAll(/distributed-aspect-ratio\/[^"]+"[^>]*>([^<]+)</gi)].map(m => m[1].trim());
    const ratios = [...new Set(raw.map(x => A.normalizeRatio(x.replace(/\([^)]*\)/g, ''))).filter(Boolean))];
    if (ratios.length) return { ratios, source: url, provider: 'shotonwhat.com' };
  }
  return null;
}

async function probeDvdCompare(f) {
  const title = f.en || f.o;
  const yr = typeof f.y === 'number' ? f.y : parseInt(String(f.y || ''), 10) || null;
  if (!title || !yr || /[\u3400-\u9fff]/.test(title)) return null;
  const sr = await fetchText(`https://www.dvdcompare.net/comparisons/search.php?param=${encodeURIComponent(title)}&searchtype=text`);
  if (!sr.ok) return null;
  const target = normTitle(title);
  const hits = [];
  for (const m of sr.text.matchAll(/<a href="(film\.php\?fid=\d+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const txt = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const ym = txt.match(/\((\d{4})\)\s*$/);
    if (!ym || Math.abs(+ym[1] - yr) > 1) continue;
    const nm = normTitle(txt.slice(0, ym.index).replace(/\(blu-ray\)|\(4k.*?\)/gi, ''));
    if (nm === target || nm.replace(/^the/, '') === target.replace(/^the/, '')) {
      hits.push({ href: m[1], isBD: /blu-ray|4k/i.test(txt), exact: +ym[1] === yr });
    }
  }
  if (!hits.length) return null;
  hits.sort((a, b) => (b.exact - a.exact) || (b.isBD - a.isBD));
  const detailUrl = `https://www.dvdcompare.net/comparisons/${hits[0].href}`;
  const dr = await fetchText(detailUrl);
  if (!dr.ok) return null;
  const counts = new Map();
  for (const m of dr.text.matchAll(/<div class="label">Aspect Ratio:<\/div>\s*<div class="description">([^<]+)<\/div>/gi)) {
    const r = A.normalizeRatio(m[1]);
    if (r) counts.set(r, (counts.get(r) || 0) + 1);
  }
  if (!counts.size) return null;
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  return { ratios: [sorted[0][0]], source: detailUrl, provider: 'dvdcompare.net' };
}

let _enFilmsCache = null;
function getEnDir(id) {
  if (!_enFilmsCache) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/i18n/en.json'), 'utf8'));
      _enFilmsCache = j.films || {};
    } catch { _enFilmsCache = {}; }
  }
  return (_enFilmsCache[id] && _enFilmsCache[id].dir) || '';
}

async function probeRottenTomatoes(f) {
  const yr = typeof f.y === 'number' ? f.y : parseInt(String(f.y || ''), 10) || null;
  const titles = [...new Set([f.en, f.o].filter(t => t && !/[\u3400-\u9fff]/.test(t) && t.trim().length >= 2))];
  const urls = [];
  for (const t of titles) {
    const s = slugify(t).replace(/-/g, '_');
    if (!s) continue;
    if (yr) urls.push(`https://www.rottentomatoes.com/m/${s}_${yr}`);
    urls.push(`https://www.rottentomatoes.com/m/${s}`);
  }
  const dirTokens = String([f.d || '', getEnDir(f.id)].join(' ')).toLowerCase().split(/[^a-z]+/).filter(x => x.length >= 4);
  for (const url of [...new Set(urls)]) {
    const r = await fetchText(url, {}, 7000);
    if (!r.ok) continue;
    const m = r.text.match(/data-qa="item-label"[^>]*>\s*Aspect Ratio\s*<\/rt-text>[\s\S]*?data-qa="item-value"[^>]*>([^<]+)<\/rt-text>/i);
    if (!m) continue;
    const ldM = r.text.match(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/i);
    let pageYear = null, pageName = '', dirMatch = false;
    if (ldM) {
      try {
        const ld = JSON.parse(ldM[1]);
        pageName = ld.name || '';
        const dc = ld.dateCreated || ld.datePublished || '';
        const ym = String(dc).match(/\b(19\d\d|20\d\d)\b/);
        if (ym) pageYear = +ym[1];
        const dirs = Array.isArray(ld.director) ? ld.director : (ld.director ? [ld.director] : []);
        const dirText = dirs.map(d => d && d.name || '').join(' ').toLowerCase();
        if (dirTokens.length && dirTokens.some(tok => dirText.includes(tok))) dirMatch = true;
      } catch {}
    }
    if (!pageYear) {
      const ym2 = r.text.match(/Release Date[^<]*<\/rt-text>[\s\S]*?(\b(?:19|20)\d\d\b)/i);
      if (ym2) pageYear = +ym2[1];
    }
    // Require either matching year or matching director surname to prevent title collisions
    const yearOk = !!(yr && pageYear && Math.abs(pageYear - yr) <= 2);
    if (!yearOk && !dirMatch) continue;
    if (yr && pageYear && Math.abs(pageYear - yr) > 2) continue;
    if (pageName) {
      const pn = normTitle(pageName);
      const titleOk = titles.some(t => {
        const tn = normTitle(t);
        return pn === tn || pn.replace(/^the/, '') === tn.replace(/^the/, '');
      });
      if (!titleOk) continue;
    }
    const raw = m[1].trim();
    const ratios = [...new Set([...raw.matchAll(/\b\d+\.\d{1,2}\s*:\s*1\b|\b4\s*:\s*3\b|\b16\s*:\s*9\b/g)].map(x => A.normalizeRatio(x[0])).filter(Boolean))];
    if (ratios.length) return { ratios, source: url, provider: 'rottentomatoes.com' };
  }
  return null;
}

function makeAspectRecord(ratios, checked) {
  const clean = [...new Set(ratios.map(A.normalizeRatio).filter(Boolean))];
  const rec = { status: 'verified', ratios: clean, checked };
  if (clean.includes('1.90:1') || clean.includes('1.43:1')) {
    const partsZh = [], partsEn = [];
    if (clean.includes('1.90:1')) { partsZh.push('IMAX 1.90:1'); partsEn.push('IMAX 1.90:1'); }
    if (clean.includes('1.43:1')) { partsZh.push('IMAX 1.43:1'); partsEn.push('IMAX 1.43:1'); }
    if (clean.length > 1) {
      rec.note = '含 ' + partsZh.join(' / ');
      rec.noteEn = 'Includes ' + partsEn.join(' / ');
    }
  }
  return rec;
}

async function lookupFilm(f, wdMap) {
  const imdb = await resolveImdbCandidate(f);
  const sources = [];
  let chosen = null;

  // Prefer ShotOnWhat for multi-ratio/IMAX theatrical specs, Blu-ray.com for OAR/theatrical, then Wikidata, DVDCompare, Rotten Tomatoes.
  const sow = await probeShotOnWhat(f);
  if (sow) {
    sources.push(sow.source);
    chosen = sow.ratios;
  }
  const br = await probeBluray(f, imdb);
  if (br) {
    sources.push(br.source);
    if (!chosen || (br.exactOar && chosen.length === 1 && br.ratios.length === 1)) {
      chosen = br.ratios;
    }
  }
  const wd = imdb && wdMap ? wdMap.get(imdb) : null;
  if (wd && wd.ratios.size) {
    sources.push(`https://www.wikidata.org/wiki/${wd.qid}`);
    if (!chosen) chosen = [...wd.ratios];
  }
  if (!chosen) {
    const dvd = await probeDvdCompare(f);
    if (dvd) {
      sources.push(dvd.source);
      chosen = dvd.ratios;
    }
  }
  if (!chosen) {
    const rt = await probeRottenTomatoes(f);
    if (rt) {
      sources.push(rt.source);
      chosen = rt.ratios;
    }
  }
  if (!chosen || !chosen.length) return { ok: false, imdb, sources };
  return { ok: true, imdb, ratios: chosen, sources };
}

async function runCli() {
  const argv = process.argv.slice(2);
  const doApply = argv.includes('--apply');
  const asJson = argv.includes('--json');
  const recheck = argv.includes('--recheck');
  const pIdx = argv.indexOf('--programme');
  const progFilter = pIdx >= 0 ? argv[pIdx + 1] : '';
  const fIdx = argv.indexOf('--film');
  const filmFilter = fIdx >= 0 ? argv[fIdx + 1] : '';

  const cat = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/catalog.json'), 'utf8'));
  const targets = [];
  const seen = new Set();

  for (const p of cat.programmes || []) {
    if (progFilter && p.id !== progFilter) continue;
    if (!p.file) continue;
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, p.file), 'utf8'));
    for (const f of d.films || []) {
      if (f.ev || seen.has(f.id)) continue;
      if (filmFilter && f.id !== filmFilter) continue;
      seen.add(f.id);
      const st = f.aspectRatio && f.aspectRatio.status;
      if (!recheck && st && ['verified', 'withheld', 'not-applicable'].includes(st)) continue;
      targets.push({ prog: p.id, file: p.file, f });
    }
  }

  // Batch Wikidata lookup for all target IMDb IDs
  const imdbIds = [...new Set(targets.map(x => x.f.links && x.f.links.imdb).filter(Boolean))];
  const wdMap = imdbIds.length ? await queryWikidata(imdbIds) : new Map();

  const resolved = [];
  const unresolved = [];
  const today = todayISO();

  let i = 0;
  async function worker() {
    while (i < targets.length) {
      const item = targets[i++];
      const res = await lookupFilm(item.f, wdMap);
      if (res.ok) {
        resolved.push({
          id: item.f.id,
          cn: item.f.cn,
          programme: item.prog,
          aspectRatio: makeAspectRecord(res.ratios, today),
          sources: res.sources
        });
      } else {
        const q = encodeURIComponent([item.f.en || item.f.o || item.f.cn, item.f.y || ''].filter(Boolean).join(' '));
        unresolved.push({
          id: item.f.id,
          cn: item.f.cn,
          en: item.f.en || item.f.o || '',
          year: item.f.y || null,
          programme: item.prog,
          searchUrls: {
            imdbTechnical: res.imdb ? `https://www.imdb.com/title/${res.imdb}/technical/` : `https://www.imdb.com/find/?q=${q}`,
            bluray: `https://www.blu-ray.com/search/?quicksearch=1&quicksearch_country=all&quicksearch_keyword=${q}&section=bluraymovies`,
            google: `https://www.google.com/search?q=${q}+%22aspect+ratio%22`
          }
        });
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));

  if (doApply && resolved.length) {
    const byId = new Map(resolved.map(r => [r.id, r]));
    for (const p of cat.programmes || []) {
      if (!p.file) continue;
      const fp = path.join(ROOT, p.file);
      const rawText = fs.readFileSync(fp, 'utf8');
      const indent = (rawText.match(/\n( +)"/) || ['', ' '])[1].length;
      const pack = JSON.parse(rawText);
      let changed = false;
      for (const f of pack.films || []) {
        const hit = byId.get(f.id);
        if (!hit) continue;
        f.aspectRatio = hit.aspectRatio;
        changed = true;
      }
      if (changed) fs.writeFileSync(fp, JSON.stringify(pack, null, indent) + '\n');
    }
    let ev = { checked: today, verifiedRecords: {} };
    if (fs.existsSync(EVIDENCE_FILE)) ev = JSON.parse(fs.readFileSync(EVIDENCE_FILE, 'utf8'));
    ev.checked = today;
    ev.verifiedRecords = ev.verifiedRecords || {};
    for (const r of resolved) {
      ev.verifiedRecords[r.id] = {
        cn: r.cn,
        ratios: r.aspectRatio.ratios,
        checked: today,
        sources: r.sources
      };
    }
    fs.writeFileSync(EVIDENCE_FILE, JSON.stringify(ev, null, 2) + '\n');
  }

  if (asJson) {
    console.log(JSON.stringify({ checked: targets.length, resolved: resolved.length, unresolved: unresolved.length, items: resolved, queue: unresolved }, null, 2));
  } else {
    console.log(`Aspect-ratio lookup complete: ${resolved.length} verified, ${unresolved.length} unresolved (out of ${targets.length} scanned).`);
    resolved.slice(0, 20).forEach(r => console.log(`  ✓ ${r.id} (${r.cn}): ${r.aspectRatio.ratios.join(' / ')} [${r.sources[0]}]`));
    if (unresolved.length) {
      console.log(`Unresolved verification queue (${unresolved.length}):`);
      unresolved.slice(0, 20).forEach(u => console.log(`  - [${u.programme}] ${u.id} (${u.cn}) -> ${u.searchUrls.imdbTechnical}`));
      if (unresolved.length > 20) console.log(`  ... and ${unresolved.length - 20} more (pass --json for full queue).`);
    }
  }
}

if (require.main === module) {
  runCli().catch(err => { console.error(err); process.exit(1); });
}

module.exports = { lookupFilm, queryWikidata, makeAspectRecord };
