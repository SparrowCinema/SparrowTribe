/* 由 tools/build-fallback.js 从 shared/recap.js 复制，请改 shared/recap.js 后重新运行。 */
/* 麻雀观影护照 · 观影总账长图（原「影展观影结算」） + 观影印章（画布版）
 * 网站（shared/recap.js，以 window.SparrowRecap 使用）与小程序（miniprogram/utils/recap.js，由 tools/build-fallback.js 复制）共用同一份代码。
 * 只依赖 2d 画布接口，不碰 DOM / wx。
 *
 * draw(c, o) / heightOf(o) 的 o：
 *   title, sub, kicker                 页眉文字
 *   stats: [[值, 标签], ...]           6 项为宜
 *   fav: 条目 | null                    评分最高的一部（条目结构同 items）
 *   progs: [{ name, n, avg }]           按专题
 *   items: [{ title, en, date, dstamp, venue, score, color, shape, tilt, top, img }]
 *   qr: 二维码矩阵 | null；url          网站页脚用；没有二维码时页脚改为微信搜索引导
 *   marks: [Image|null, Image|null]     两枚品牌标
 *   sections: [id, ...]                可选内容；省略时全部展示，品牌与二维码始终保留
 *   T: 翻译函数；en: 是否英文
 */
(function (root) {
  const SERIF = '"Noto Serif SC","Songti SC",serif', SANS = '"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif', MONO = '"IBM Plex Mono",Menlo,monospace';
  const C = { paper: '#efe6d4', card: '#f8f2e6', ink: '#2b2117', muted: '#7a6a55', line: '#d8cbb1', red: '#8e2a22', leather: '#5a1712', gold: '#d9bc80', teal: '#2f6f6c' };
  const W = 1080, P = 64, CJK = /[　-〿㐀-鿿＀-￯]/;
  const L = { HEAD: 460, STATS: 380, FAV: 430, TICKET: 510, PROGH: 120, PROGROW: 76, WALLH: 110, CELL: 310, LISTH: 120, ROW: 172, FOOT: 420 };
  const SECTIONS = [['cover', '封面'], ['stats', '观影统计'], ['favorite', '本期最爱'], ['programmes', '专题统计'], ['stamps', '印章墙'], ['list', '观影清单']];
  const hasSection = (o, id) => id === 'footer' || !Array.isArray(o.sections) || o.sections.includes(id);

  function wrapLines(c, text, max) {
    text = String(text || ''); const out = []; let line = '';
    if (!CJK.test(text) && /\s/.test(text)) {
      text.split(/\s+/).forEach(w => { const t = line ? line + ' ' + w : w; if (c.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; });
    } else {
      for (const ch of text) { if (c.measureText(line + ch).width > max && line) { out.push(line); line = ch; } else line += ch; }
    }
    if (line) out.push(line);
    // 行首不放标点
    for (let i = 1; i < out.length; i++) { const m = out[i].match(/^[：:，,、。.！!？?）)」』·]+/); if (m) { out[i - 1] += m[0]; out[i] = out[i].slice(m[0].length); } }
    return out.filter(Boolean);
  }
  const clip1 = (c, t, max) => { const ls = wrapLines(c, t, max); return ls.length > 1 ? ls[0].replace(/\s+$/, '') + '…' : (ls[0] || ''); };
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function cover(c, im, x, y, w, h, r) { c.save(); rr(c, x, y, w, h, r); c.clip(); const s = Math.max(w / im.width, h / im.height), iw = im.width * s, ih = im.height * s; c.drawImage(im, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); c.restore(); }

  function starPath(c, cx, cy, R) { c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? R * 0.45 : R, a = -Math.PI / 2 + i * Math.PI / 5; c[i ? 'lineTo' : 'moveTo'](cx + r * Math.cos(a), cy + r * Math.sin(a)); } c.closePath(); }
  // 五星十分制：score 0–10，每颗星 2 分，可半颗
  function stars(c, x, y, R, score, on, off) {
    for (let i = 0; i < 5; i++) {
      const cx = x + R + i * R * 2.25, part = Math.max(0, Math.min(2, (score || 0) - i * 2)) / 2;
      starPath(c, cx, y, R); c.fillStyle = off; c.fill();
      if (part > 0) { c.save(); c.beginPath(); c.rect(cx - R, y - R, R * 2 * part, R * 2); c.clip(); starPath(c, cx, y, R); c.fillStyle = on; c.fill(); c.restore(); }
    }
    return R * 2.25 * 5 - R * 0.25;
  }

  // 弧形文字（印章外圈）；top=true 写在上半圈，从左到右
  function arcText(c, text, cx, cy, r, top) {
    text = String(text || ''); if (!text) return;
    const chars = [...text], ws = chars.map(ch => c.measureText(ch).width), total = ws.reduce((a, b) => a + b, 0), span = total / r;
    let a = top ? -Math.PI / 2 - span / 2 : Math.PI / 2 + span / 2;
    chars.forEach((ch, i) => {
      const half = ws[i] / 2 / r; a += top ? half : -half;
      c.save(); c.translate(cx + r * Math.cos(a), cy + r * Math.sin(a)); c.rotate(top ? a + Math.PI / 2 : a - Math.PI / 2); c.fillText(ch, 0, 0); c.restore();
      a += top ? half : -half;
    });
  }

  function octagon(c, cx, cy, s) { const k = s * 0.42; c.beginPath(); [[-k, -s], [k, -s], [s, -k], [s, k], [k, s], [-k, s], [-s, k], [-s, -k]].forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](cx + x, cy + y)); c.closePath(); }

  // 一枚观影印章：size 为外框边长；it.shape 0 圆章 / 1 方章 / 2 八角章 / 3 票根章
  function drawStamp(c, it, cx, cy, size, T) {
    T = T || (x => x);
    const col = it.color || C.red, s = size / 2;
    c.save(); c.translate(cx, cy); c.rotate((it.tilt || 0) * Math.PI / 180); c.globalAlpha = 0.9;
    c.strokeStyle = col; c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle';
    const shape = it.shape || 0;
    let inner = s * 1.5, ty = -s * 0.1;
    if (shape === 0) {
      c.lineWidth = size * 0.03; c.beginPath(); c.arc(0, 0, s - c.lineWidth / 2, 0, Math.PI * 2); c.stroke();
      c.lineWidth = size * 0.01; c.beginPath(); c.arc(0, 0, s * 0.74, 0, Math.PI * 2); c.stroke();
      c.font = '700 ' + Math.round(size * 0.06) + 'px ' + MONO; arcText(c, String(it.top || 'SPARROW FILM PASSPORT').toUpperCase().split(/ · | & /)[0].slice(0, 26), 0, 0, s * 0.86, true);
      c.font = '500 ' + Math.round(size * 0.058) + 'px ' + SANS; arcText(c, it.vs || it.venue || T('影院观影'), 0, 0, s * 0.86, false);
      [-1, 1].forEach(k => { starPath(c, k * s * 0.86, 0, size * 0.022); c.fill(); });
      inner = s * 1.28; ty = -s * 0.16;
    } else if (shape === 1 || shape === 3) {
      c.lineWidth = size * 0.028; rr(c, -s + 3, -s * 0.82, size - 6, s * 1.64, shape === 1 ? size * 0.06 : 4); c.stroke();
      c.lineWidth = size * 0.009; rr(c, -s + size * 0.07, -s * 0.82 + size * 0.05, size - size * 0.14, s * 1.64 - size * 0.1, shape === 1 ? size * 0.03 : 2); c.stroke();
      c.font = '700 ' + Math.round(size * 0.055) + 'px ' + MONO; c.fillText(clip1(c, String(it.top || 'SPARROW FILM PASSPORT').toUpperCase().split(/ · | & /)[0], size * 0.8), 0, -s * 0.6);
      c.font = '500 ' + Math.round(size * 0.055) + 'px ' + SANS; c.fillText(clip1(c, it.vs || it.venue || T('影院观影'), size * 0.8), 0, s * 0.62);
      inner = size * 0.82; ty = -s * 0.14;
    } else {
      c.lineWidth = size * 0.028; octagon(c, 0, 0, s - 3); c.stroke(); c.lineWidth = size * 0.009; octagon(c, 0, 0, s * 0.86); c.stroke();
      c.font = '700 ' + Math.round(size * 0.055) + 'px ' + MONO; c.fillText(clip1(c, String(it.top || 'SPARROW FILM PASSPORT').toUpperCase().split(/ · | & /)[0], size * 0.62), 0, -s * 0.62);
      c.font = '500 ' + Math.round(size * 0.055) + 'px ' + SANS; c.fillText(clip1(c, it.vs || it.venue || T('影院观影'), size * 0.62), 0, s * 0.64);
      inner = size * 0.74; ty = -s * 0.14;
    }
    // 片名（最多两行）、日期、评分
    // 片名：与网站 / 小程序印章同一套排版（stampTitle，200×200 坐标按 size 等比换算）
    const st = stampTitle(it.title, shape), fs = st.fs * size / 200, ls = st.lines; c.font = '900 ' + Math.round(fs) + 'px ' + SERIF;
    const lh = fs * 1.12, y0 = ty - (ls.length - 1) * lh / 2;
    ls.forEach((l, i) => c.fillText(l, 0, y0 + i * lh));
    c.font = '700 ' + Math.round(size * 0.07) + 'px ' + MONO; c.fillText(it.dstamp || '', 0, s * 0.2);
    if (it.score) { const R = size * 0.032, w = R * 2.25 * 5 - R * 0.25; stars(c, -w / 2, s * 0.38, R, it.score, col, 'rgba(0,0,0,0)'); c.lineWidth = 1.2; for (let i = 0; i < 5; i++) { starPath(c, -w / 2 + R + i * R * 2.25, s * 0.38, R); c.stroke(); } }
    c.restore();
  }

  function posterLayout(o){const cols=Math.max(5,Math.min(10,Math.round(Number(o.posterCols)||5))),gap=16,w=(W-2*P-gap*(cols-1))/cols;return {cols,gap,w,h:w*1.5,row:w*1.5+(o.posterScores===false?20:58)};} /* posterScores:false 时海报下不画评分，行高随之缩短 */
  function posterHeight(o){return Array.isArray(o.sections)&&o.sections.includes('posters')&&(o.items||[]).length?60+Math.ceil(o.items.length/posterLayout(o).cols)*posterLayout(o).row:0;}
  // Keep all recap sections on the same set of films. Exclusions live only in the open sheet.
  function selectedFilms(pool, excluded) {
    return pool.filter(e => !excluded.has(e.id));
  }

  /* 一次观影是在哪个专题看的（2026-12-15 收紧，海报墙、观影总账按专题筛选和「专题分布」都用它；护照盖章的显示也从这里出发）：
     1. 绑了场次（且场次日期和观影日期一致）→ 那一场所在的专题；
     2. 没绑场次 → 看这部片当天有没有放映：当天的场次都在同一个专题 → 那个专题；
     3. 当天没有它的场次 → 影片所属专题里，会期包含观影日期的只有一个 → 那个专题；
     4. 都对不上，或者同时对上几个（金鸡、金马、风格万相、院线会期常有重叠）→ 不算进任何专题，只出现在「全部专题」里。
     以前第 3 步先看主专题、对不上再「归主专题」，同时在几个影展片单里的片会被塞进没在那里看的影展。
     views：这部片的几次观影（可先按所选年份 / 月份筛过）。o: { main, progs: 影片所属的全部专题, showOf(view) → 场次或 null, progOfShow(场次) → 专题, showsOnDay(view) → 这部片在观影当天的场次 } */
  function watchedIn(views, o) {
    const out = [], progs = ((o && o.progs) || []).concat(o && o.main ? [o.main] : []).filter(Boolean);
    const add = p => { if (p && p.id && !out.some(x => x.id === p.id)) out.push(p); };
    const uniq = list => list.filter((p, i) => p && p.id && list.findIndex(x => x && x.id === p.id) === i);
    (views || []).forEach(v => {
      const s = v && v.k && o.showOf ? o.showOf(v) : null, sp = s && o.progOfShow ? o.progOfShow(s) : null;
      if (sp) return add(sp);
      const d = v && v.d; if (!d) return;
      const day = uniq((o.showsOnDay ? o.showsOnDay(v) || [] : []).map(x => o.progOfShow ? o.progOfShow(x) : null));
      if (day.length) { if (day.length === 1) add(day[0]); return; }
      const hit = uniq(progs).filter(p => p.start && p.start <= d && (!p.end || d <= p.end));
      if (hit.length === 1) add(hit[0]);
    });
    return out;
  }
  /* 一条盖章算进哪些专题：同 watchedIn；一个都对不上时归主专题（护照印章顶上的专题名、总账里每部片的专题名需要有一个）。 */
  function watchProgrammes(views, o) {
    const out = watchedIn(views, o);
    if (!out.length && o && o.main) out.push(o.main);
    return out;
  }
  function festivalStats(items, en) {
    const days = new Map();
    for (const {date} of items) {
      if (date) days.set(date, (days.get(date) || 0) + 1);
    }
    const peak = [...days.keys()].sort().sort((a,b) => days.get(b) - days.get(a))[0];
    return [[days.size, en ? 'Days at the movies' : '观影天数'],
      [peak ? days.get(peak) : '—', (en ? 'Most in a day' : '单日最多') + (peak ? ' · ' + peak.slice(5).replace('-', '.') : '')]];
  }

  // Fit the entire photo, including portrait tickets, inside the paper borders.
  function photoLayout(o) {
    const img=o.photo;
    if(!img || !img.width || !img.height || !hasSection(o,'cover')) return null;
    const scale=Math.min((W-2*P)/img.width,1000/img.height);
    const w=Math.round(img.width*scale), h=Math.round(img.height*scale);
    return {w,h,x:(W-w)/2, total:h+100};
  }

  function heightOf(o) {
    const n = (o.items || []).length;
    const photo=photoLayout(o);
    return (photo ? photo.total : 0) + (hasSection(o, 'cover') ? coverHeight(o) : 0) + (hasSection(o, 'stats') ? L.STATS : 0) + (hasSection(o, 'favorite') && o.fav ? L.FAV : 0) + (hasSection(o, 'programmes') && (o.progs || []).length > 1 ? L.PROGH + o.progs.length * L.PROGROW : 0) + (hasSection(o, 'stamps') && n ? L.WALLH + Math.ceil(n / 3) * L.CELL + 20 : 0) + (hasSection(o, 'list') && n ? L.LISTH + n * (L.ROW + (o.includeNotes ? 34 : 0)) : 0) + posterHeight(o) + (hasSection(o, 'footer') ? L.FOOT : 0);
  }

  // A two-colour cinema ticket. Keep the poster wall's existing cover separate.
  function festivalCover(c, o, T, items) {
    const wine = '#68152a', coral = '#b33836', cream = '#fff1d2', gold = '#f6c477';
    c.save();
    c.fillStyle = wine; c.fillRect(0, 0, W, L.TICKET);
    c.beginPath(); c.rect(0, 0, W, L.TICKET); c.clip();
    // Projector rays and a film reel in the right-hand ticket stub.
    const cx = 936, cy = 217;
    for (let i = 0; i < 36; i++) {
      c.save(); c.translate(cx, cy); c.rotate(i * Math.PI / 18);
      c.fillStyle = '#862033'; c.beginPath(); c.moveTo(0,0);
      c.lineTo(392,-17); c.lineTo(392,17); c.closePath(); c.fill(); c.restore();
    }
    const disk = (x, y, r, color) => {
      c.fillStyle = color; c.beginPath(); c.arc(x,y,r,0,2*Math.PI); c.fill();
    };
    disk(cx,cy,163,coral); disk(cx,cy,154,wine); disk(cx,cy,147,gold);
    for(let i=0;i<5;i++){
      const a=i*2*Math.PI/5-1.25;
      disk(cx+Math.cos(a)*89,cy+Math.sin(a)*89,40,wine);
    }
    disk(cx,cy,27,wine); disk(cx,cy,13,gold);
    c.fillStyle = gold; c.font = '600 23px ' + MONO;
    c.fillText('SPARROW  /  FILM PASSPORT', P, 72);
    c.fillRect(P, 100, 610, 2);
    c.fillStyle = cream; c.font = '900 78px ' + SERIF;
    c.fillText(o.title || T('我的观影总账'), P - 3, 209, 670);
    const sub=(o.sub || '').replace(/^(\d{4}) · \1(?=\D)/,'$1 · ');
    c.font = '600 36px ' + SANS;
    if(c.measureText(sub).width>650)c.font='600 29px '+SANS;
    c.fillText(clip1(c, sub, 640), P, 282, 670);
    c.fillStyle = gold; c.font = '400 31px ' + SERIF;
    const caption=o.caption || T('麻雀映画 × 麻雀部落');
    if(c.measureText(caption).width>704)c.font='400 26px '+SERIF;
    c.fillText(caption, P, 365, 704);
    c.fillStyle = cream;
    for(let x=32;x<W-24;x+=24)c.fillRect(x,406,12,2);
    disk(0,407,20,C.paper); disk(W,407,20,C.paper);
    c.fillStyle = gold; c.font = '600 24px ' + MONO;
    c.fillText('ADMIT ONE   /   ' + (o.yearTag || ''), P, 466);
    c.textAlign = 'right';
    c.fillText(String(items.length).padStart(2,'0') + (items.length===1?' FILM':' FILMS'), W-P, 466);
    c.restore();
  }

  function festivalStatsPanel(c, o, y) {
    const cw = (W - 2*P) / 3;
    c.save(); c.textAlign='center';
    c.fillStyle=C.line; c.fillRect(P,y+184,W-2*P,2);
    for(let i=1;i<=2;i++)c.fillRect(P+i*cw,y+48,2,274);
    (o.stats || []).slice(0,6).forEach(([value,label],i)=>{
      const x=P+(i%3+.5)*cw, top=y+Math.floor(i/3)*144;
      c.fillStyle=i===0?'#901f32':C.ink; c.font='700 63px '+MONO;
      c.fillText(String(value),x,top+104,cw-30);
      c.fillStyle=C.muted; c.font='500 27px '+SANS;
      const labels={'部影片':'观影片数','家影院':'到访影院'};
      c.fillText(labels[label] || label,x,top+148,cw-20);
    });
    c.restore();
  }

  function featuredFilm(c, f, y, T) {
    const x=P+268, tw=W-P-x-30, gold='#f6ca82';
    c.save();
    c.fillStyle='#113f3d'; rr(c,P,y,W-2*P,380,16); c.fill();
    if(f.img)cover(c,f.img,P+24,y+24,218,332,6);
    else {
      c.fillStyle='#20514d'; c.fillRect(P+24,y+24,218,332);
      c.fillStyle=gold; starPath(c,P+133,y+190,68); c.fill();
    }
    c.fillStyle=gold; c.font='700 26px '+SANS;
    const label = T('本期最爱');
    c.fillText(label,x,y+63,tw);
    if(label==='本期最爱') c.fillText('/   TOP RATED',x+c.measureText(label).width+24,y+63);
    c.fillStyle='#fffaec'; c.font='900 50px '+SERIF;
    const lines=wrapLines(c,f.title,tw);
    c.fillText(lines[0]||'',x,y+139,tw);
    if(lines.length>1)c.fillText(lines[1]+(lines.length>2?'…':''),x,y+194,tw);
    if(f.en && f.en!==f.title){
      c.font='italic 400 26px '+SERIF;
      c.fillText(clip1(c,f.en,tw),x,y+(lines.length>1?233:189),tw);
    }
    stars(c,x,y+275,19,f.score,gold,'#557471');
    c.fillStyle=gold; c.font='700 32px '+MONO; c.fillText(f.score+'/10',x+240,y+286);
    c.fillStyle='#d2e2d9'; c.font='500 25px '+SANS;
    c.fillText(clip1(c,[f.dstamp,f.venue].filter(Boolean).join(' · '),tw),x,y+341,tw);
    c.restore();
  }

  function coverHeight(o) { return hasSection(o, 'posters') && Array.isArray(o.sections) ? L.HEAD : L.TICKET; }

  function draw(c, o) {
    const T = o.T || (x => x), H = heightOf(o), items = o.items || [];
    c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    c.fillStyle = C.paper; c.fillRect(0, 0, W, H);

    let y = 0;
    // 页眉：护照封皮
    if (hasSection(o, 'cover') && coverHeight(o)===L.TICKET) {
      festivalCover(c,o,T,items); y+=L.TICKET;
    } else if (hasSection(o, 'cover')) {
    const g = c.createLinearGradient(0, 0, W, L.HEAD); g.addColorStop(0, '#6e1d16'); g.addColorStop(1, '#431009');
    c.fillStyle = g; c.fillRect(0, 0, W, L.HEAD);
    c.strokeStyle = C.gold; c.globalAlpha = 0.75; c.lineWidth = 2; c.strokeRect(28, 28, W - 56, L.HEAD - 56); c.lineWidth = 1; c.strokeRect(38, 38, W - 76, L.HEAD - 76); c.globalAlpha = 1;
    c.fillStyle = C.gold; c.font = '600 22px ' + MONO; c.fillText(o.kicker || 'SPARROW FILM PASSPORT', P + 10, 112);
    c.fillStyle = '#fffaf0'; { const tt = o.title || T('我的观影总账'), maxW = W - 2 * P - 300; let fz = o.en ? 58 : 70; c.font = '900 ' + fz + 'px ' + SERIF; while (fz > 36 && c.measureText(tt).width > maxW) { fz -= 2; c.font = '900 ' + fz + 'px ' + SERIF; } c.fillText(tt, P + 10, 210, maxW); }
    c.font = '400 28px ' + SANS; c.globalAlpha = 0.85; c.fillText(clip1(c, o.sub || '', W - 2 * P - 320), P + 10, 262); c.globalAlpha = 1;
    c.fillStyle = C.gold; c.fillRect(P + 10, 300, 64, 3);
    c.font = '400 22px ' + SANS; c.globalAlpha = 0.75; c.fillStyle = '#fffaf0'; c.fillText(T('麻雀观影护照') + ' · ' + T('麻雀映画 × 麻雀部落'), P + 10, 350); c.globalAlpha = 1;
    // 右上：金色大印
    c.save(); c.translate(W - P - 130, 200); c.rotate(-0.12); c.strokeStyle = C.gold; c.fillStyle = C.gold; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 4; c.beginPath(); c.arc(0, 0, 118, 0, Math.PI * 2); c.stroke(); c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, 90, 0, Math.PI * 2); c.stroke();
    c.font = '700 17px ' + MONO; arcText(c, 'SPARROW · FILM · PASSPORT', 0, 0, 104, true); arcText(c, 'ADMIT ONE · ' + (o.yearTag || ''), 0, 0, 104, false);
    c.font = '900 64px ' + MONO; c.fillText(String(items.length), 0, -6); c.font = '600 18px ' + SANS; c.fillText(T('部影片'), 0, 42);
    c.restore();
    if (o.caption) {
      c.fillStyle = C.gold; c.font = '600 30px ' + SANS;
      c.fillText(clip1(c, o.caption, W - 2 * P - 60), P + 10, 400);
    }
    y += L.HEAD;
    }

    const photo=photoLayout(o);
    if(photo){
      c.save();
      c.fillStyle=C.card; c.fillRect(P-10,y+36,W-2*P+20,photo.h+20);
      c.drawImage(o.photo,photo.x,y+46,photo.w,photo.h);
      c.fillStyle=C.muted; c.font='500 21px '+MONO;
      c.fillText(o.en?'FESTIVAL SNAPSHOT':'我的影展瞬间',P,y+photo.total-4);
      c.textAlign='right'; c.fillText('FRAME  01',W-P,y+photo.total-4);
      c.restore();
      y+=photo.total;
    }
    if (hasSection(o, 'stats')) {
      festivalStatsPanel(c,o,y); y+=L.STATS;
    }

    const head = (zh, en, yy) => {
      c.fillStyle=C.ink; c.font='900 42px '+SERIF;
      c.fillText(T(zh),P,yy+49,590);
      c.fillStyle=C.red; c.font='600 23px '+MONO; c.textAlign='right';
      c.fillText(en,W-P,yy+46); c.textAlign='left';
      c.fillStyle=C.red; c.fillRect(P,yy+72,W-2*P,2);
    };

    if (hasSection(o, 'favorite') && o.fav) {
      featuredFilm(c,o.fav,y,T); y+=L.FAV;
    }

    // 按专题
    if (hasSection(o, 'programmes') && (o.progs || []).length > 1) {
      head('按专题', 'BY PROGRAMME', y); let yy = y + 90; const max = Math.max(...o.progs.map(p => p.n));
      o.progs.forEach(p => {
        c.fillStyle = C.ink; c.font = '700 28px ' + SANS; c.fillText(clip1(c, p.name, 330), P, yy + 30);
        const bx = P + 350, bw = W - P - 290 - bx; c.fillStyle = C.line; rr(c, bx, yy + 10, bw, 26, 13); c.fill(); c.fillStyle = C.red; rr(c, bx, yy + 10, Math.max(26, bw * p.n / max), 26, 13); c.fill();
        c.fillStyle = C.ink; c.font = '600 26px ' + MONO; c.textAlign = 'right'; c.fillText(T(p.n + ' 部') + (p.avg ? '  ★' + p.avg.toFixed(1) : ''), W - P, yy + 32); c.textAlign = 'left';
        yy += L.PROGROW;
      });
      y += L.PROGH + o.progs.length * L.PROGROW;
    }

    // 印章墙
    if (hasSection(o, 'stamps') && items.length) {
      head('印章墙', 'STAMPS', y); const cell = (W - 2 * P) / 3;
      items.forEach((it, i) => {
        const row = Math.floor(i / 3), count = Math.min(3, items.length - 3 * row);
        const cx = P + cell * ((3 - count) / 2 + i % 3 + 0.5);
        const cy = y + L.WALLH + (row + 0.5) * L.CELL - 10;
        drawStamp(c, it, cx, cy, Math.min(cell, L.CELL) - 44, T);
      });
      y += L.WALLH + Math.ceil(items.length / 3) * L.CELL + 20;
    }

      // 清单
    if (hasSection(o, 'list') && items.length) {
      head('观影清单', 'FILM LOG  /  '+String(items.length).padStart(2,'0'), y); y += L.LISTH;
      const rowStep = o.includeNotes ? L.ROW + 34 : L.ROW;
      items.forEach((it, i) => {
        const yy = y + i * rowStep;
        if (i) { c.fillStyle = C.line; c.fillRect(P, yy - 14, W - 2 * P, 1.5); }
        c.fillStyle = C.red; c.font = '600 26px ' + MONO; c.fillText(String(i + 1).padStart(2, '0'), P, yy + 40);
        const px = P + 60; if (it.img) cover(c, it.img, px, yy, 96, 140, 8); else { c.fillStyle = it.color || C.red; rr(c, px, yy, 96, 140, 8); c.fill(); c.fillStyle = '#fffaf0'; c.font = '900 40px ' + SERIF; c.fillText([...String(it.title)][0] || '', px + 28, yy + 84); }
        const tx = px + 124, tw = W - P - 230 - tx;
        c.fillStyle = C.ink; c.font = '700 34px ' + SANS; c.fillText(clip1(c, it.title, tw), tx, yy + 42, tw);
        c.fillStyle = C.muted; c.font = '400 22px ' + SANS; c.fillText(clip1(c, [it.en !== it.title ? it.en : '', it.prog].filter(Boolean).join(' · '), tw), tx, yy + 80, tw);
        c.fillStyle = C.teal; c.font = '500 22px ' + SANS; c.fillText(clip1(c, [it.dstamp, it.venue].filter(Boolean).join(' · '), W - P - tx), tx, yy + 116, W - P - tx);
        if (o.includeNotes && it.note) {
          c.fillStyle = C.muted; c.font = 'italic 400 21px ' + SERIF;
          c.fillText(clip1(c, '“' + String(it.note).replace(/\s+/g, ' ').trim() + '”', W - P - tx), tx, yy + 150);
        }
        if (it.score) { stars(c, W - P - 200, yy + 40, 16, it.score, C.red, C.line); c.fillStyle = C.red; c.font = '700 28px ' + MONO; c.textAlign = 'right'; c.fillText(it.score + '/10', W - P, yy + 92); c.textAlign = 'left'; }
        else { c.fillStyle = C.muted; c.font = '400 22px ' + SANS; c.textAlign = 'right'; c.fillText(T('未评分'), W - P, yy + 48); c.textAlign = 'left'; }
      });
      y += items.length * rowStep;
    }

    if(posterHeight(o)){
      const g=posterLayout(o);y+=40;
      items.forEach((it,i)=>{const x=P+(i%g.cols)*(g.w+g.gap),yy=y+Math.floor(i/g.cols)*g.row;
        if(it.img)cover(c,it.img,x,yy,g.w,g.h,5);else{c.fillStyle=C.card;rr(c,x,yy,g.w,g.h,5);c.fill();c.fillStyle=C.ink;c.font='700 20px '+SANS;c.fillText(clip1(c,it.title,g.w-16),x+8,yy+g.h/2);}
        if(o.posterScores===false){}else if(it.score){const radius=Math.min(12,g.w/13),width=radius*11;stars(c,x+(g.w-width)/2,yy+g.h+26,radius,it.score,C.teal,C.line);}else{c.textAlign='center';c.fillStyle=C.muted;c.font='600 '+(g.cols>7?16:22)+'px '+SANS;c.fillText(T('未评分'),x+g.w/2,yy+g.h+30);c.textAlign='left';}
      });y+=Math.ceil(items.length/g.cols)*g.row+20;
    }
    footer(c, o, y, H);
  }
  const SLOGAN = '找到下一场电影，收藏看过的每一场。';
  // 页脚（观影结算、海报墙、趣味图谱、AI 观影画像共用）
  function footer(c, o, y, H) {
    const T = o.T || (x => x);
    if (o.qrImg) { // 小程序 / 含小程序码：深色通栏铺满左右与底边，右侧小程序码
      const fy = y + 30, hb = H - fy; c.fillStyle = C.ink; c.fillRect(0, fy, W, hb);
      const Q = 270, qx = W - P - Q, qy = fy + (hb - 24 - Q) / 2, tw = qx - P - 40;
      c.fillStyle = '#fffaf0'; c.font = '700 38px ' + SANS; c.fillText(o.en ? 'Search “麻雀观影护照”' : '微信搜索「麻雀观影护照」', P, fy + 86);
      c.font = '400 24px ' + SANS; c.globalAlpha = 0.8; wrapLines(c, o.footLine || T('盖下你的下一枚观影印章 · 记录每一场银幕'), tw).slice(0, 2).forEach((l, i) => c.fillText(l, P, fy + 134 + i * 34)); c.globalAlpha = 1;
      c.fillStyle = '#fffaf0'; rr(c, qx, qy, Q, Q, Q / 2); c.fill();
      c.save(); c.beginPath(); c.arc(qx + Q / 2, qy + Q / 2, Q / 2 - 10, 0, Math.PI * 2); c.clip(); c.drawImage(o.qrImg, qx + 10, qy + 10, Q - 20, Q - 20); c.restore();
      const R = 44, cy = fy + hb - 66 - R;
      (o.marks || []).forEach((im, i) => {
        const cx = P + R + i * (R * 2 + 18); c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
        if (im) { const k = Math.min((R * 1.5) / im.width, (R * 1.5) / im.height), w = im.width * k, h = im.height * k; c.drawImage(im, cx - w / 2, cy - h / 2, w, h); }
      });
      const bx = P + 2 * (R * 2 + 18) + 12; c.fillStyle = '#e0b9a6'; c.font = 'italic 900 28px ' + SERIF; c.fillText(T('麻雀观影护照'), bx, cy - 4);
      c.fillStyle = '#fffaf0'; c.globalAlpha = 0.7; c.font = '400 20px ' + SANS; c.fillText(T('麻雀映画 × 麻雀部落'), bx, cy + 30);
      c.globalAlpha = 0.5; c.font = '400 18px ' + SANS; c.textAlign = 'center'; c.fillText(T(SLOGAN), W / 2, H - 18); c.textAlign = 'left'; c.globalAlpha = 1;
      return;
    }
    const fy = y + 30; c.fillStyle = C.ink; rr(c, P, fy, W - 2 * P, L.FOOT - 90, 20); c.fill();
    let fx = P + 36;
    if (o.qr) {
      const m = o.qr, qs = 250, qx = P + 36, qy = fy + 40; c.fillStyle = '#fff'; rr(c, qx, qy, qs, qs, 10); c.fill();
      const n = m.length, cell = (qs - 24) / (n + 8); c.fillStyle = '#1d1712';
      for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (m[r][k]) c.fillRect(Math.floor(qx + 12 + (k + 4) * cell), Math.floor(qy + 12 + (r + 4) * cell), Math.ceil(cell), Math.ceil(cell));
      fx = qx + qs + 40;
      c.fillStyle = '#fffaf0'; c.font = '700 36px ' + SANS; c.fillText(o.footHead || T('扫码盖下你的观影印章'), fx, fy + 100);
      c.font = '400 23px ' + SANS; c.globalAlpha = 0.8; wrapLines(c, o.footLine || T('麻雀观影护照：影展、艺术影院与院线排片'), W - P - 36 - fx).slice(0, 2).forEach((l, i) => c.fillText(l, fx, fy + 148 + i * 32)); c.globalAlpha = 0.55; c.font = '400 19px ' + MONO; c.fillText(clip1(c, o.url || '', W - P - 36 - fx), fx, fy + 210); c.globalAlpha = 1;
    } else {
      c.fillStyle = '#fffaf0'; c.font = '700 36px ' + SANS; c.fillText(o.en ? 'Search “麻雀观影护照” on WeChat' : '微信搜索「麻雀观影护照」', fx, fy + 96);
      c.font = '400 23px ' + SANS; c.globalAlpha = 0.8; c.fillText(T('盖下你的下一枚观影印章'), fx, fy + 144); c.globalAlpha = 1;
    }
    (o.marks || []).forEach((im, i) => {
      const R = 40, cx = (o.qr ? fx : fx) + R + i * (R * 2 + 16), cy = fy + 268 - (o.qr ? 0 : 20);
      c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
      if (im) { const s = Math.min((R * 1.5) / im.width, (R * 1.5) / im.height), w = im.width * s, h = im.height * s; c.drawImage(im, cx - w / 2, cy - h / 2, w, h); }
    });
    const bx = fx + 2 * 80 + 16 + 30; c.fillStyle = '#e0b9a6'; c.font = 'italic 900 28px ' + SERIF; c.fillText(T('麻雀观影护照'), bx, fy + 262 - (o.qr ? 0 : 20)); c.fillStyle = '#fffaf0'; c.globalAlpha = 0.7; c.font = '400 20px ' + SANS; c.fillText(T('麻雀映画 × 麻雀部落'), bx, fy + 296 - (o.qr ? 0 : 20));
    c.fillStyle = C.muted; c.globalAlpha = 0.78; c.font = '400 18px ' + SANS; c.textAlign = 'center'; c.fillText(T(SLOGAN), W / 2, H - 22); c.textAlign = 'left'; c.globalAlpha = 1;
  }

  // 印章外观：按影片 id 固定形状、倾角；颜色按地区
  function hash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  const INKS = ['#8e2a22', '#2f5d8a', '#2f6f6c', '#6b3f8f', '#a8541d', '#4f6b2a'];
  function look(id, i) { const h = hash(id); return { shape: (h + (i || 0)) % 4, tilt: (h % 15) - 7, ink: INKS[(h >>> 3) % INKS.length] }; }
  const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  function dstamp(iso) { if (!iso) return ''; const [y, m, d] = String(iso).split('-'); return d + ' ' + (MON[+m - 1] || m) + ' ' + y; }


  // —— 印章片名排版（2026-11-18，网站 SVG 印章、小程序印章、长图画布印章共用）——
  // 在 200×200 的印章坐标里给出 {lines, fs}：先试一行（字号 28 → 20），再两行（21 → 16），再三行（15.5 → 13.5），
  // 能放下就用；三行最小字号还放不下才在末行加「…」。断行优先在「：」「·」、空格之后，或「（」之前；英文单词不拆开；
  // 行首不放「，。、：）」等，行尾不放「（「」。宽度按字估算：中日文和全角符号 1 个字宽，英文字母约 0.56，空格 0.3。
  const ST_W = { 0: 128, 1: 148, 2: 138, 3: 148 }; // 各形状片名区可用宽度（圆章最窄）
  const ST_TRY = [[1, [28, 24, 21, 19.5]], [2, [21, 19, 17.5, 16, 15]], [3, [15.5, 14.5, 13.5]]];
  const WIDE = /[⺀-鿿豈-﫿　-〿＀-￯぀-ヿ가-힯]/;
  const OPEN = /^[（「『《〈(\[“‘]$/, CLOSE = /^[，。、：；！？）」』》〉,.:;!?)\]”’…·]$/;
  function stTokens(t) { return String(t || '').replace(/\s+/g, ' ').trim().match(/[⺀-鿿豈-﫿　-〿＀-￯぀-ヿ가-힯]|[^\s⺀-鿿豈-﫿　-〿＀-￯぀-ヿ가-힯]+|\s/g) || []; }
  function stW(tok) { if (tok === ' ') return 0.3; if (WIDE.test(tok)) return 1; let w = 0; for (const ch of tok) w += /[A-Z]/.test(ch) ? 0.66 : /[\s'.,:;!|il]/.test(ch) ? 0.3 : 0.56; return w; }
  // 在 n 行内、每行不超过 cap 个字宽的前提下，选「最长一行最短」且断点最自然的分法（动态规划，片名很短，代价可忽略）
  function stSplit(toks, n, cap) {
    const T = toks.length, ws = toks.map(stW), pre = [0];
    ws.forEach(w => pre.push(pre[pre.length - 1] + w));
    const width = (a, b) => { while (a < b && toks[a] === ' ') a++; while (b > a && toks[b - 1] === ' ') b--; return pre[b] - pre[a]; };
    const okBreak = i => i > 0 && i < T && !CLOSE.test(toks[i]) && !OPEN.test(toks[i - 1]);
    const bonus = i => (toks[i - 1] === ' ' || toks[i] === ' ' || /^[：:·—，、；]$/.test(toks[i - 1]) || OPEN.test(toks[i])) ? 0 : (WIDE.test(toks[i - 1]) && WIDE.test(toks[i]) ? 0.35 : 3);
    const memo = new Map();
    const best = (a, k) => { // 从第 a 个记号起排成 k 行：[最长行, 断点代价, 断点列表]
      const key = a + ',' + k; if (memo.has(key)) return memo.get(key);
      let r = null;
      if (k === 1) { const w = width(a, T); r = w <= cap ? [w, 0, []] : null; }
      else for (let b = a + 1; b < T; b++) {
        if (!okBreak(b)) continue; const w = width(a, b); if (w > cap) break; if (w === 0) continue;
        const rest = best(b, k - 1); if (!rest) continue;
        const cand = [Math.max(w, rest[0]), rest[1] + bonus(b), [b].concat(rest[2])];
        if (!r || cand[1] < r[1] - 1e-9 || (Math.abs(cand[1] - r[1]) < 1e-9 && cand[0] < r[0])) r = cand; // 先看断点是否自然，再看各行是否匀称
      }
      memo.set(key, r); return r;
    };
    const r = best(0, n); if (!r) return null;
    const cuts = [0].concat(r[2], [T]), out = [];
    for (let i = 0; i < cuts.length - 1; i++) out.push(toks.slice(cuts[i], cuts[i + 1]).join('').trim());
    return { lines: out.filter(Boolean), pen: r[1] };
  }
  function stampTitle(title, shape) {
    const toks = stTokens(title), W0 = ST_W[shape || 0] || 140;
    if (!toks.length) return { lines: [], fs: 21 };
    // 每种行数取能放下的最大字号，再在各行数之间比较：字号越大越好，但在词中间断开（如「蓝调时 / 光」）扣分，三行略扣分
    let pick = null;
    for (const [n, sizes] of ST_TRY) for (const fs of sizes) {
      const r = stSplit(toks, n, W0 / fs); if (!r) continue;
      const score = fs - r.pen * 11.5 - (n === 3 ? 1.5 : 0);
      if (!pick || score > pick.score + 0.01) pick = { lines: r.lines, fs, score };
    }
    if (pick) return { lines: pick.lines, fs: pick.fs };
    // 三行最小字号也放不下：逐个记号填满三行，末行加省略号
    const fs = 13.5, cap = W0 / fs, lines = []; let cur = '', w = 0;
    for (const tok of toks) { const tw = stW(tok); if (w + tw > cap && cur.trim()) { lines.push(cur.trim()); if (lines.length === 3) break; cur = ''; w = 0; if (tok === ' ') continue; } cur += tok; w += tw; }
    if (lines.length < 3 && cur.trim()) lines.push(cur.trim());
    const last = [...lines[2] || lines[lines.length - 1]]; lines[lines.length - 1] = last.slice(0, Math.max(1, last.length - 1)).join('') + '…';
    return { lines: lines.slice(0, 3), fs };
  }

  // —— 护照印章 SVG（网站护照页与小程序护照页共用，2026-11-18）——
  // e: {id, title, top, venue, date(ISO), r(0–10), views}；opt.ink=false 去掉油墨滤镜（小程序：手机对 SVG 滤镜按低分辨率处理会让字发虚，改用 CSS 遮罩做纹理），opt.badge=false 不画 ×N 角标；图片模式的固有尺寸是 600px（坐标仍是 200），让手机按高分辨率栅格化油墨滤镜，文字与边框不发虚；opt.inline=true 时自带油墨滤镜与字体（小程序当图片用），否则用网站的 CSS 类与 #pp-ink 滤镜
  const FONT = { mono: '"IBM Plex Mono",ui-monospace,Menlo,monospace', body: '"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif', display: '"Noto Serif SC","Songti SC","STSong",serif' };
  const ST_CSS = { 'st-arc': ['mono', 700, 12.5, 1.2], 'st-arc st-v': ['body', 600, 12, 0.6], 'st-s': ['mono', 700, 11.5, 1], 'st-s st-v': ['body', 600, 11.5, 0.4], 'st-d': ['mono', 700, 14, 1] };
  const INK_FILTER = '<feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.1" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="3" seed="11" result="b"/><feColorMatrix in="b" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -2.2 2.05" result="m"/><feComposite in="d" in2="m" operator="in"/>';
  // 图片模式自带的样式：与网站 app.css 的 .st-g / .st-arc / .st-s / .st-t / .st-d 相同
  const ST_STYLE = '.st-g text{stroke:none;text-anchor:middle;dominant-baseline:middle}.st-g circle,.st-g rect,.st-g polygon,.st-g [fill="none"]{fill:none}.st-t{font-family:' + FONT.display + ';font-weight:900}' +
    Object.keys(ST_CSS).map(k => { const c = ST_CSS[k]; return '.' + k.replace(' ', '.') + '{font:' + c[1] + ' ' + c[2] + 'px ' + FONT[c[0]] + ';letter-spacing:' + c[3] + 'px}'; }).join('');
  function xesc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function svgStar(cx, cy, R) { let p = ''; for (let i = 0; i < 10; i++) { const r = i % 2 ? R * 0.45 : R, a = -Math.PI / 2 + i * Math.PI / 5; p += (i ? 'L' : 'M') + (cx + r * Math.cos(a)).toFixed(1) + ' ' + (cy + r * Math.sin(a)).toFixed(1); } return p + 'Z'; }
  function octPts(s) { const k = s * 0.42; return [[-k, -s], [k, -s], [s, -k], [s, k], [k, s], [-k, s], [-s, k], [-s, -k]].map(([x, y]) => (100 + x) + ',' + (100 + y)).join(' '); }
  // 印章在页面上的姿态：位置略有偏移、角度各不相同（单位：页宽的 1%；同一枚章每次位置固定）
  function stampPose(id, i) { const h = hash(id), row = Math.floor(i / 3); return { tilt: +(((h % 21) - 10) * 1.1).toFixed(1), dx: +(((h >>> 5) % 9 - 4) * 0.5 + (row % 2 ? 1.6 : -0.4)).toFixed(2), dy: +(((h >>> 9) % 7 - 3) * 0.55).toFixed(2) }; }
  function stampSVG(e, opt) {
    opt = opt || {}; const inl = !!opt.inline, ink = opt.ink !== false, badge = opt.badge !== false, lk = look(e.id), col = lk.ink, uid = 'st-' + String(e.id).replace(/[^\w-]/g, '_');
    const topRaw = String(e.top || 'SPARROW FILM PASSPORT').toUpperCase().split(/ · | & /)[0], top = xesc(topRaw.slice(0, 26)), venue = xesc(e.venue || '影院观影'), date = dstamp(e.date), r = e.r || 0;
    const T = cls => 'class="' + cls + '"', TT = 'class="st-t"';
    const stt = stampTitle(e.title, lk.shape), ls = stt.lines, fs = stt.fs;
    let frame = '', ty = 88, dy = 124, sy = 146, topY = 0, botY = 0;
    if (lk.shape === 0) { frame = '<circle cx="100" cy="100" r="95" stroke-width="5"/><circle cx="100" cy="100" r="71" stroke-width="1.6"/><path id="' + uid + '-a" d="M22 100a78 78 0 0 1 156 0" fill="none" stroke="none"/><path id="' + uid + '-b" d="M15 100a85 85 0 0 0 170 0" fill="none" stroke="none"/>' +
      '<text ' + T('st-arc') + '><textPath href="#' + uid + '-a" startOffset="50%" text-anchor="middle">' + top + '</textPath></text><text ' + T('st-arc st-v') + '><textPath href="#' + uid + '-b" startOffset="50%" text-anchor="middle">' + venue + '</textPath></text><path d="' + svgStar(14, 100, 4) + svgStar(186, 100, 4) + '" stroke="none"/>'; ty = 86; dy = 122; sy = 143; }
    else if (lk.shape === 2) { frame = '<polygon points="' + octPts(94) + '" stroke-width="5"/><polygon points="' + octPts(81) + '" stroke-width="1.6"/>'; topY = 40; botY = 163; ty = 84; dy = 120; sy = 141; }
    else { const t = lk.shape === 3; frame = '<rect x="5" y="14" width="190" height="172" rx="' + (t ? 3 : 16) + '" stroke-width="5"/><rect x="15" y="24" width="170" height="152" rx="' + (t ? 2 : 9) + '" stroke-width="1.6"' + (t ? ' stroke-dasharray="5 4"' : '') + '/>'; topY = 44; botY = 164; ty = 84; dy = 120; sy = 141; }
    const lines = ls.map((l, i) => '<text ' + TT + ' x="100" y="' + (ty - (ls.length - 1) * fs * 0.56 + i * fs * 1.12) + '" font-size="' + fs + '">' + xesc(l) + '</text>').join('');
    const side = topY ? '<text ' + T('st-s') + ' x="100" y="' + topY + '">' + xesc(topRaw.slice(0, lk.shape === 2 ? 16 : 20)) + '</text><text ' + T('st-s st-v') + ' x="100" y="' + botY + '">' + venue + '</text>' : '';
    const sc = r ? [1, 2, 3, 4, 5].map(i => { const part = Math.max(0, Math.min(2, r - (i - 1) * 2)) / 2, cx = 72 + (i - 1) * 14; return '<path d="' + svgStar(cx, sy, 5.4) + '" fill="none" stroke-width="1.1"/>' + (part ? '<path d="' + svgStar(cx, sy, 5.4) + '" stroke="none" clip-path="url(#' + uid + '-c' + i + ')"/><clipPath id="' + uid + '-c' + i + '"><rect x="' + (cx - 6) + '" y="' + (sy - 6) + '" width="' + (12 * part) + '" height="12"/></clipPath>' : ''); }).join('') : '';
    const fid = inl ? uid + '-ink' : 'pp-ink', views = e.views || 0;
    const head = inl ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="600" height="600" overflow="visible"><style>' + ST_STYLE + '</style>' + (ink ? '<defs><filter id="' + fid + '" x="-5%" y="-5%" width="110%" height="110%">' + INK_FILTER + '</filter></defs>' : '') + '<g opacity=".9">'
      : '<svg class="st-svg" viewBox="0 0 200 200" role="img" aria-label="' + xesc(e.title) + ' · ' + date + (r ? ' · ' + r + '/10' : '') + '" style="--ink:' + col + '">';
    return head + '<g class="st-g"' + (ink ? ' filter="url(#' + fid + ')"' : '') + ' fill="' + col + '" stroke="' + col + '">' + frame + side + lines + '<text ' + T('st-d') + ' x="100" y="' + dy + '">' + date + '</text>' + sc + '</g>' +
      (views > 1 && badge ? '<g class="st-x"><circle cx="172" cy="28" r="19" fill="#8e2a22" stroke="#f8f2e6" stroke-width="3"/><text x="172" y="34" text-anchor="middle" font-size="16" font-weight="700" fill="#fff6e4" font-family="ui-monospace,Menlo,monospace">×' + views + '</text></g>' : '') + (inl ? '</g>' : '') + '</svg>';
  }

  const api = { selectedFilms, watchedIn, watchProgrammes, festivalStats, W, SECTIONS, hasSection, heightOf, draw, footer, FOOT: L.FOOT, drawStamp, look, dstamp, hash, INKS, stampTitle, stampSVG, stampPose };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SparrowRecap = api;
})(typeof window !== 'undefined' ? window : this);
