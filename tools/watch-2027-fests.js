#!/usr/bin/env node
/* 监测 2027 圣丹斯电影节与 2027 鹿特丹国际电影节官网片单/排片更新。
 * 用法：node tools/watch-2027-fests.js [--json]
 * 只做只读抓取与比对，不自动改写数据；检测到更新时输出结构化摘要，供人工或代理同步到护照网站。 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const read = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

const KNOWN_SUNDANCE_SLUGS = new Set([
  '2027-sundance-film-festival-reveals-legacy-programming',
  '2027-sundance-film-festival-announces-new-frontier-program',
  '2027-sundance-film-festival-to-take-place-january-21-31-in-boulder-colorado',
  'what-to-know-about-the-2027-sundance-film-festival'
]);

const KNOWN_IFFR_SLUGS = new Set([
  'blog-international-film-festival-rotterdam-unveils-first-world-premieres-for-2027-edition',
  'blog-international-film-festival-rotterdam-reveals-focus-programmes-for-2027-edition',
  'blog-iffr-2027-competition-juries-unveiled'
]);

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'SparrowCinema-FestivalMonitor/1.0 (+https://sparrowcinema.org)' },
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

async function checkSundance() {
  const prog = read('data/programmes/sundance-2027.json');
  const out = {
    festival: 'sundance-2027',
    localFilms: (prog.films || []).length,
    localShows: (prog.shows || []).length,
    newAnnouncements: [],
    error: null
  };
  try {
    const html = await fetchText('https://www.sundance.org/blogs/');
    const re = /href="https?:\/\/www\.sundance\.org\/blogs\/([^"/]*2027[^"/]*)\/"/gi;
    const seen = new Set();
    let m;
    while ((m = re.exec(html)) !== null) {
      const slug = m[1];
      if (seen.has(slug) || KNOWN_SUNDANCE_SLUGS.has(slug)) continue;
      if (!/(lineup|program|premiere|competition|short|episodic|midnight|spotlight|schedule|films)/i.test(slug)) continue;
      seen.add(slug);
      out.newAnnouncements.push(`https://www.sundance.org/blogs/${slug}/`);
    }
  } catch (e) {
    out.error = e.message;
  }
  return out;
}

async function checkIFFR() {
  const prog = read('data/programmes/iffr-2027.json');
  const out = {
    festival: 'iffr-2027',
    localFilms: (prog.films || []).length,
    localShows: (prog.shows || []).length,
    newAnnouncements: [],
    showsLive: false,
    error: null
  };
  try {
    const newsHtml = await fetchText('https://iffr.com/en/news');
    const re = /href="(?:https?:\/\/iffr\.com)?\/en\/(blog-[^"]*2027[^"]*)"/gi;
    const seen = new Set();
    let m;
    while ((m = re.exec(newsHtml)) !== null) {
      const slug = m[1].replace(/\/$/, '');
      if (seen.has(slug) || KNOWN_IFFR_SLUGS.has(slug)) continue;
      if (!/(programme|lineup|competition|tiger|big-screen|limelight|harbour|bright-future|opening|closing|premiere|schedule|films)/i.test(slug)) continue;
      seen.add(slug);
      out.newAnnouncements.push(`https://iffr.com/en/${slug}`);
    }
    const showsHtml = await fetchText('https://iffr.com/en/shows');
    if (!/0 results for films/i.test(showsHtml) && /results for/i.test(showsHtml)) {
      out.showsLive = true;
    }
  } catch (e) {
    out.error = e.message;
  }
  return out;
}

(async () => {
  const [sundance, iffr] = await Promise.all([checkSundance(), checkIFFR()]);
  const hasUpdates = sundance.newAnnouncements.length > 0 || iffr.newAnnouncements.length > 0 || iffr.showsLive;
  const payload = { checkedAt: new Date().toISOString(), hasUpdates, sundance, iffr };
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(payload, null, 2));
  } else {
    console.log(`[2027 Festival Monitor] checked at ${payload.checkedAt}`);
    console.log(`- Sundance 2027: ${sundance.localFilms} films, ${sundance.localShows} shows, ${sundance.newAnnouncements.length} new announcement(s)${sundance.error ? ' [err: ' + sundance.error + ']' : ''}`);
    sundance.newAnnouncements.forEach(u => console.log('  * ' + u));
    console.log(`- IFFR 2027: ${iffr.localFilms} films, ${iffr.localShows} shows, ${iffr.newAnnouncements.length} new announcement(s), schedule live: ${iffr.showsLive}${iffr.error ? ' [err: ' + iffr.error + ']' : ''}`);
    iffr.newAnnouncements.forEach(u => console.log('  * ' + u));
  }
})();
