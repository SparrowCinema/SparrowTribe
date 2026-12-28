/* 由 tools/build-fallback.js 从 shared/annual-poster.js 复制，请改 shared/annual-poster.js 后重新运行。 */
/* 麻雀观影护照 · 2026 年度十佳个人海报画布渲染器（UMD，零 DOM / 零 wx 依赖）
 * 网站（shared/annual-poster.js，window.SparrowAnnualPoster）与小程序分包
 * （miniprogram/packages/share/utils/annual-poster.js，由 tools/build-fallback.js 复制）共用同一套排版与配色。
 *
 * 画布比例 3:4（1200 × 1600），支持 3 种版式（tiers / grid / editorial）与 4 套主题（paper / bordeaux / noir / archive）。
 *
 * draw(ctx, opts) 的 opts：
 *   layout: 'tiers' | 'grid' | 'editorial'
 *   theme:  'paper' | 'bordeaux' | 'noir' | 'archive'
 *   title, subtitle, holder
 *   unordered: boolean
 *   showRank: boolean (默认 true)
 *   voted: boolean (是否已提交计入总榜，画上「2026 观众评委」印记)
 *   items: [{ id, title, en, dir, y, img, blurb, custom }] (1..10)
 *   bonus: [{ id, title }] (0..3)
 *   qr: 二维码布尔矩阵（网站） | qrImg: 小程序码 Image（小程序）
 *   en: boolean
 */
(function (root) {
  'use strict';

  const W = 1200;
  const H = 1600;
  const SERIF = '"Noto Serif SC","Songti SC","STSong",Georgia,serif';
  const SANS = '"Noto Sans SC","PingFang SC","Microsoft YaHei",-apple-system,sans-serif';
  const MONO = '"IBM Plex Mono","SF Mono",Menlo,monospace';
  const CJK = /[　-〿㐀-鿿＀-￯]/;

  const THEMES = {
    paper: {
      id: 'paper', name: '暖纸刊物', nameEn: 'Archival Paper',
      bg: '#f6efe2', card: '#fbf7ef', ink: '#261d14', muted: '#756653',
      line: '#ddd0ba', accent: '#8e2a22', gold: '#b58d46', badgeBg: '#261d14', badgeFg: '#fbf7ef',
      footBg: '#261d14', footFg: '#fbf7ef', footMuted: 'rgba(251,247,239,0.68)', dark: false
    },
    bordeaux: {
      id: 'bordeaux', name: '酒红特刊', nameEn: 'Bordeaux Special',
      bg: '#4e1a20', card: '#5e232a', ink: '#fbf5e8', muted: '#dfb9b0',
      line: 'rgba(245,222,188,0.32)', accent: '#e3b868', gold: '#e3b868', badgeBg: '#e3b868', badgeFg: '#351115',
      footBg: '#361015', footFg: '#fbf5e8', footMuted: 'rgba(251,245,232,0.68)', dark: true
    },
    noir: {
      id: 'noir', name: '暗夜银幕', nameEn: 'Cinema Noir',
      bg: '#131110', card: '#1e1b18', ink: '#f5efe5', muted: '#a4998b',
      line: 'rgba(245,239,229,0.24)', accent: '#e0705e', gold: '#d8b46c', badgeBg: '#d8b46c', badgeFg: '#141210',
      footBg: '#0b0a09', footFg: '#f5efe5', footMuted: 'rgba(245,239,229,0.62)', dark: true
    },
    archive: {
      id: 'archive', name: '胶片档案', nameEn: 'Film Archive',
      bg: '#ecefe9', card: '#f7f9f5', ink: '#1d2522', muted: '#5d6b65',
      line: '#ced6cd', accent: '#2c6f6a', gold: '#9b7b3e', badgeBg: '#2c6f6a', badgeFg: '#f7f9f5',
      footBg: '#1d2522', footFg: '#f7f9f5', footMuted: 'rgba(247,249,245,0.68)', dark: false
    }
  };

  const LAYOUTS = [
    { id: 'tiers', name: '金字塔', nameEn: 'Tiers' },
    { id: 'grid', name: '海报墙', nameEn: 'Mosaic' },
    { id: 'editorial', name: '影评卡', nameEn: 'Editorial' }
  ];

  function rr(c, x, y, w, h, r) {
    const R = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + R, y);
    c.arcTo(x + w, y, x + w, y + h, R);
    c.arcTo(x + w, y + h, x, y + h, R);
    c.arcTo(x, y + h, x, y, R);
    c.arcTo(x, y, x + w, y, R);
    c.closePath();
  }

  function wrapLines(c, text, maxW) {
    text = String(text || '').trim();
    if (!text) return [];
    const out = [];
    let line = '';
    if (!CJK.test(text) && /\s/.test(text)) {
      text.split(/\s+/).forEach(w => {
        const next = line ? line + ' ' + w : w;
        if (c.measureText(next).width > maxW && line) { out.push(line); line = w; }
        else line = next;
      });
    } else {
      for (const ch of text) {
        if (c.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; }
        else line += ch;
      }
    }
    if (line) out.push(line);
    for (let i = 1; i < out.length; i++) {
      const m = out[i].match(/^[：:，,、。.！!？?）)」』·]+/);
      if (m) { out[i - 1] += m[0]; out[i] = out[i].slice(m[0].length); }
    }
    return out.filter(Boolean);
  }

  function clamp(c, text, maxW, maxLines) {
    const ls = wrapLines(c, text, maxW);
    if (ls.length <= maxLines) return ls;
    const cut = ls.slice(0, maxLines);
    cut[maxLines - 1] = cut[maxLines - 1].replace(/.$/, '') + '…';
    return cut;
  }

  function drawCover(c, im, x, y, w, h, r) {
    c.save();
    rr(c, x, y, w, h, r);
    c.clip();
    const iw0 = im.width || im.naturalWidth || 1;
    const ih0 = im.height || im.naturalHeight || 1;
    const s = Math.max(w / iw0, h / ih0);
    const iw = iw0 * s, ih = ih0 * s;
    c.drawImage(im, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
    c.restore();
  }

  function drawPlaceholder(c, x, y, w, h, r, item, th) {
    c.save();
    rr(c, x, y, w, h, r);
    c.fillStyle = th.card;
    c.fill();
    c.strokeStyle = th.line;
    c.lineWidth = 2;
    c.stroke();
    c.clip();
    // Subtle decorative corner line
    c.fillStyle = th.accent;
    c.fillRect(x, y, w, Math.max(4, Math.round(h * 0.018)));
    const title = (item && item.title) || '—';
    const fs = Math.max(18, Math.min(34, Math.round(w * 0.13)));
    c.fillStyle = th.ink;
    c.font = '800 ' + fs + 'px ' + SERIF;
    c.textAlign = 'center';
    const lines = clamp(c, title, w - 24, 3);
    const lh = fs * 1.3;
    const startY = y + h * 0.5 - ((lines.length - 1) * lh) / 2 + fs * 0.35;
    lines.forEach((l, i) => c.fillText(l, x + w / 2, startY + i * lh));
    if (item && (item.dir || item.y)) {
      c.fillStyle = th.muted;
      c.font = '500 ' + Math.max(13, Math.round(fs * 0.52)) + 'px ' + SANS;
      const meta = [item.y, item.dir].filter(Boolean).join(' · ');
      c.fillText(clamp(c, meta, w - 24, 1)[0] || '', x + w / 2, y + h - 18);
    }
    c.restore();
  }

  function drawPosterCard(c, x, y, w, h, r, item, rankNum, th, opts) {
    c.save();
    c.shadowColor = th.dark ? 'rgba(0,0,0,0.45)' : 'rgba(38,29,20,0.16)';
    c.shadowBlur = 16;
    c.shadowOffsetY = 6;
    rr(c, x, y, w, h, r);
    c.fillStyle = th.card;
    c.fill();
    c.restore();

    if (item && item.img) drawCover(c, item.img, x, y, w, h, r);
    else drawPlaceholder(c, x, y, w, h, r, item, th);

    // Subtle border
    c.save();
    rr(c, x, y, w, h, r);
    c.strokeStyle = th.dark ? 'rgba(255,255,255,0.12)' : 'rgba(38,29,20,0.08)';
    c.lineWidth = 1.5;
    c.stroke();

    if (rankNum && opts.showRank) {
      if (opts.bigNum) {
        // Editorial large numeral at bottom-left with gradient legibility scrim (Tiers #1-#3)
        c.clip();
        const grad = c.createLinearGradient(x, y + h * 0.58, x, y + h);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, 'rgba(0,0,0,0.72)');
        c.fillStyle = grad;
        c.fillRect(x, y + h * 0.58, w, h * 0.42);
        const fs = Math.round(Math.min(112, w * 0.34));
        c.font = '900 ' + fs + 'px ' + SERIF;
        c.fillStyle = '#fffaf0';
        c.textAlign = 'left';
        c.textBaseline = 'alphabetic';
        c.fillText(String(rankNum), x + 16, y + h - 14);
      } else {
        // Crisp circular rank badge at top-left
        const rad = Math.max(16, Math.min(22, Math.round(w * 0.11)));
        const cx = x + rad + 8, cy = y + rad + 8;
        c.fillStyle = rankNum <= 3 ? th.accent : th.badgeBg;
        c.beginPath();
        c.arc(cx, cy, rad, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.4)';
        c.lineWidth = 1.5;
        c.stroke();
        c.fillStyle = rankNum <= 3 ? '#fffaf0' : th.badgeFg;
        c.font = '700 ' + Math.round(rad * 0.95) + 'px ' + MONO;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(String(rankNum), cx, cy + 1);
      }
    }
    c.restore();
  }

  function drawHeader(c, th, o) {
    const en = !!o.en;
    // Top ribbon bar
    c.fillStyle = th.accent;
    c.fillRect(0, 0, W, 10);

    // Subtle film-sprocket motif for archive theme
    if (th.id === 'archive') {
      c.fillStyle = th.line;
      for (let x = 36; x < W - 36; x += 48) {
        rr(c, x, 20, 22, 10, 3);
        c.fill();
      }
    }

    const kickerY = th.id === 'archive' ? 66 : 58;
    c.fillStyle = th.accent;
    c.font = '700 20px ' + MONO;
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    c.fillText('SPARROW FILM PASSPORT · 2026 BEST 10', 60, kickerY);

    if (o.voted) {
      const badge = en ? '2026 VOTER' : '2026 观众评委';
      c.font = '700 18px ' + SANS;
      const bw = c.measureText(badge).width + 28;
      const bx = W - 60 - bw, by = kickerY - 22;
      rr(c, bx, by, bw, 32, 999);
      c.fillStyle = th.dark ? 'rgba(227,184,104,0.18)' : 'rgba(142,42,34,0.10)';
      c.fill();
      c.strokeStyle = th.accent;
      c.lineWidth = 1.5;
      c.stroke();
      c.fillStyle = th.accent;
      c.textAlign = 'center';
      c.fillText(badge, bx + bw / 2, kickerY - 1);
    }

    const title = String(o.title || (en ? 'My Best 10 of 2026' : '我的 2026 年度十佳')).trim();
    c.fillStyle = th.ink;
    c.font = '900 54px ' + SERIF;
    c.textAlign = 'left';
    const tLines = clamp(c, title, W - 120, 1);
    const titleY = kickerY + 64;
    c.fillText(tLines[0] || '', 60, titleY);

    const subParts = [];
    if (o.subtitle) subParts.push(String(o.subtitle).trim());
    if (o.unordered) subParts.push(en ? 'Unordered' : '不分先后');
    if (o.holder) subParts.push((en ? 'By ' : '观影护照 · ') + String(o.holder).trim());
    const subY = titleY + 38;
    if (subParts.length) {
      c.fillStyle = th.muted;
      c.font = '500 23px ' + SANS;
      c.fillText(clamp(c, subParts.join(' · '), W - 120, 1)[0] || '', 60, subY);
    }

    const lineY = subParts.length ? subY + 22 : titleY + 24;
    c.strokeStyle = th.line;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(60, lineY);
    c.lineTo(W - 60, lineY);
    c.stroke();
    return lineY + 24;
  }

  function drawIndexBlock(c, x, y, w, h, items, th, o) {
    c.save();
    rr(c, x, y, w, h, 14);
    c.fillStyle = th.card;
    c.fill();
    c.strokeStyle = th.line;
    c.lineWidth = 1.6;
    c.stroke();

    const padX = 24, padY = 20;
    const count = items.length;
    const showHeader = h >= 400 && w >= 340;
    let bodyY = y + padY;
    let bodyH = h - padY * 2;
    if (showHeader) {
      const en = !!o.en;
      c.textBaseline = 'middle';
      c.font = '700 15px ' + MONO;
      c.fillStyle = th.accent;
      c.textAlign = 'left';
      c.fillText(en ? 'BEST 10 INDEX' : '✦ 片单索引', x + padX, y + padY + 8);
      c.fillStyle = th.muted;
      c.textAlign = 'right';
      c.fillText(String(count).padStart(2, '0') + (en ? ' FILMS' : ' 部'), x + w - padX, y + padY + 8);
      c.strokeStyle = th.line;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x + padX, y + padY + 24);
      c.lineTo(x + w - padX, y + padY + 24);
      c.stroke();
      bodyY = y + padY + 32;
      bodyH = h - padY * 2 - 32;
    }

    const rowH = Math.min(60, Math.floor(bodyH / Math.max(count, 1)));
    const fs = rowH >= 52 ? 28 : rowH >= 44 ? 25 : rowH >= 36 ? 22 : rowH >= 28 ? 20 : 18;
    const blockH = rowH * count;
    const topY = bodyY + Math.max(0, Math.round((bodyH - blockH) / 2));
    const numW = o.unordered || !o.showRank ? Math.round(fs * 0.85) : Math.round(fs * 1.7);

    items.forEach((it, idx) => {
      const cy = topY + idx * rowH + rowH / 2;
      if (cy > y + h - 10) return;
      if (idx > 0) {
        c.save();
        c.globalAlpha = 0.42;
        c.strokeStyle = th.line;
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(x + padX, topY + idx * rowH);
        c.lineTo(x + w - padX, topY + idx * rowH);
        c.stroke();
        c.restore();
      }
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      const label = o.unordered || !o.showRank ? '·' : String(idx + 1).padStart(2, '0');
      c.fillStyle = idx < 3 && !o.unordered && o.showRank ? th.accent : th.muted;
      c.font = '700 ' + (fs - 2) + 'px ' + MONO;
      c.fillText(label, x + padX, cy + 1);

      const tx = x + padX + numW;
      c.fillStyle = th.ink;
      c.font = (idx < 3 ? '700 ' : '500 ') + fs + 'px ' + SANS;
      const name = it.title || it.cn || it.id || '';
      c.fillText(clamp(c, name, w - (tx - x) - padX, 1)[0] || '', tx, cy);
    });
    c.restore();
  }

  function drawTiers(c, startY, endY, items, th, o) {
    const pad = 60, innerW = W - pad * 2;
    const n = items.length;
    const showRank = o.showRank !== false && !o.unordered;

    // Adaptive top row for 1..10 items
    const topCount = Math.min(3, n);
    const gap1 = 18;
    const w1 = topCount === 1 ? 350 : topCount === 2 ? 360 : Math.floor((innerW - gap1 * 2) / 3);
    const h1 = Math.min(516, Math.round(w1 * 1.48));
    const x1Start = topCount < 3 ? Math.round((W - (w1 * topCount + gap1 * (topCount - 1))) / 2) : pad;

    for (let i = 0; i < topCount; i++) {
      drawPosterCard(c, x1Start + i * (w1 + gap1), startY, w1, h1, 12, items[i], i + 1, th, { showRank, bigNum: true });
    }

    const restY = startY + h1 + 22;
    const availH = Math.max(240, endY - restY);

    if (n <= 3) {
      // Show a handsome quote + list card underneath for 1..3 picks
      drawIndexBlock(c, pad, restY, innerW, Math.min(availH, 260), items, th, o);
      return;
    }

    // Left 62% holds row 2 (#4-#6) & row 3 (#7-#10); right 38% holds full numbered index
    const leftW = Math.round(innerW * 0.62);
    const rightX = pad + leftW + 20;
    const rightW = innerW - leftW - 20;

    const midItems = items.slice(3, 6);
    const botItems = items.slice(6, 10);

    if (!botItems.length) {
      // Only 4..6 items: 3 large cards in mid row
      const g2 = 14, w2 = Math.floor((leftW - g2 * 2) / 3);
      const h2 = Math.min(availH, Math.round(w2 * 1.48));
      midItems.forEach((it, i) => {
        drawPosterCard(c, pad + i * (w2 + g2), restY, w2, h2, 10, it, i + 4, th, { showRank, bigNum: false });
      });
    } else {
      const g2 = 14;
      const w2 = Math.floor((leftW - g2 * 2) / 3);
      const h2 = Math.min(Math.floor((availH - 18) * 0.56), Math.round(w2 * 1.48));
      midItems.forEach((it, i) => {
        drawPosterCard(c, pad + i * (w2 + g2), restY, w2, h2, 10, it, i + 4, th, { showRank, bigNum: false });
      });

      const g3 = 12;
      const row3Y = restY + h2 + 18;
      const w3 = Math.floor((leftW - g3 * 3) / 4);
      const h3 = Math.min(availH - h2 - 18, Math.round(w3 * 1.48));
      botItems.forEach((it, i) => {
        drawPosterCard(c, pad + i * (w3 + g3), row3Y, w3, h3, 8, it, i + 7, th, { showRank, bigNum: false });
      });
    }

    drawIndexBlock(c, rightX, restY, rightW, availH, items, th, o);
  }

  function drawGrid(c, startY, endY, items, th, o) {
    const pad = 60, innerW = W - pad * 2, availH = endY - startY;
    const showRank = o.showRank !== false && !o.unordered;
    const cols = 4, gapX = 18, gapY = 20;
    const cw = Math.floor((innerW - gapX * (cols - 1)) / cols);
    const ch = Math.min(Math.floor((availH - gapY * 2) / 3), Math.round(cw * 1.48));

    items.forEach((it, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = pad + col * (cw + gapX);
      const y = startY + row * (ch + gapY);
      drawPosterCard(c, x, y, cw, ch, 10, it, idx + 1, th, { showRank, bigNum: false });
    });

    // Place numbered index in bottom-right 2 cells when items <= 10 (row 2, cols 2..3)
    if (items.length <= 10) {
      const ix = pad + 2 * (cw + gapX);
      const iy = startY + 2 * (ch + gapY);
      const iw = cw * 2 + gapX;
      drawIndexBlock(c, ix, iy, iw, ch, items, th, o);
    }
  }

  function drawEditorial(c, startY, endY, items, th, o) {
    const pad = 60, innerW = W - pad * 2;
    const showRank = o.showRank !== false && !o.unordered;
    const en = !!o.en;

    // #1 Hero Card
    const hero = items[0];
    const heroH = 336;
    c.save();
    rr(c, pad, startY, innerW, heroH, 16);
    c.fillStyle = th.card;
    c.fill();
    c.strokeStyle = th.line;
    c.lineWidth = 1.5;
    c.stroke();
    c.restore();

    if (hero) {
      const pw = 200, ph = 296;
      drawPosterCard(c, pad + 20, startY + 20, pw, ph, 10, hero, 1, th, { showRank, bigNum: false });
      const tx = pad + 20 + pw + 32;
      const tw = pad + innerW - tx - 26;
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';
      c.fillStyle = th.accent;
      c.font = '700 18px ' + MONO;
      c.fillText(o.unordered ? (en ? 'FEATURED PICK' : '年度私心推荐') : (en ? 'NO. 01 · FILM OF THE YEAR' : 'NO. 01 · 年度最佳'), tx, startY + 58);

      c.fillStyle = th.ink;
      c.font = '900 42px ' + SERIF;
      const tLines = clamp(c, hero.title || '', tw, 2);
      tLines.forEach((l, i) => c.fillText(l, tx, startY + 112 + i * 52));

      let metaY = startY + 112 + tLines.length * 52 + 4;
      const meta = [hero.y, hero.dir].filter(Boolean).join(' · ');
      if (meta) {
        c.fillStyle = th.muted;
        c.font = '500 22px ' + SANS;
        c.fillText(clamp(c, meta, tw, 1)[0] || '', tx, metaY);
        metaY += 38;
      }

      if (hero.blurb) {
        c.fillStyle = th.ink;
        c.font = 'italic 500 24px ' + SERIF;
        const bLines = clamp(c, '“' + hero.blurb + '”', tw, 2);
        bLines.forEach((l, i) => c.fillText(l, tx, Math.min(startY + heroH - 22, metaY + 14 + i * 34)));
      }
    }

    // Remaining #2..#10 in 2 crisp columns
    const rest = items.slice(1);
    if (!rest.length) return;
    const listY = startY + heroH + 24;
    const availH = Math.max(220, endY - listY);
    const cols = rest.length <= 4 ? 1 : 2;
    const gapX = 20, gapY = 14;
    const colW = cols === 1 ? innerW : Math.floor((innerW - gapX) / 2);
    const rowsPerCol = Math.ceil(rest.length / cols);
    const rowH = Math.min(148, Math.floor((availH - gapY * (rowsPerCol - 1)) / rowsPerCol));

    rest.forEach((it, idx) => {
      const col = cols === 1 ? 0 : (idx < rowsPerCol ? 0 : 1);
      const row = cols === 1 ? idx : (idx < rowsPerCol ? idx : idx - rowsPerCol);
      const x = pad + col * (colW + gapX);
      const y = listY + row * (rowH + gapY);

      c.save();
      rr(c, x, y, colW, rowH, 12);
      c.fillStyle = th.card;
      c.fill();
      c.strokeStyle = th.line;
      c.lineWidth = 1.2;
      c.stroke();
      c.restore();

      const ph = rowH - 18, pw = Math.round(ph * 0.68);
      drawPosterCard(c, x + 10, y + 9, pw, ph, 6, it, 0, th, { showRank: false });

      const rk = idx + 2;
      const tx = x + 10 + pw + 16;
      const tw = x + colW - tx - 14;
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';

      const rkStr = showRank ? (rk <= 3 ? '(' + rk + ')' : String(rk).padStart(2, '0')) : '·';
      c.fillStyle = rk <= 3 && showRank ? th.accent : th.muted;
      c.font = '700 22px ' + MONO;
      c.fillText(rkStr, tx, y + 36);

      c.fillStyle = th.ink;
      c.font = '700 24px ' + SANS;
      const rkW = c.measureText(rkStr).width + 10;
      c.fillText(clamp(c, it.title || '', tw - rkW, 1)[0] || '', tx + rkW, y + 36);

      const subText = it.blurb ? ('“' + it.blurb + '”') : [it.y, it.dir].filter(Boolean).join(' · ');
      if (subText && rowH >= 74) {
        c.fillStyle = th.muted;
        c.font = (it.blurb ? 'italic 400 ' : '400 ') + '18px ' + SANS;
        c.fillText(clamp(c, subText, tw, 1)[0] || '', tx, y + 68);
      }
    });
  }

  function drawBonusStrip(c, y, bonus, th, en) {
    const pad = 60, innerW = W - pad * 2, h = 64;
    c.save();
    rr(c, pad, y, innerW, h, 12);
    c.fillStyle = th.card;
    c.fill();
    c.strokeStyle = th.line;
    c.lineWidth = 1.6;
    c.stroke();

    c.textBaseline = 'middle';
    const countTag = '+' + String(bonus.length).padStart(2, '0');
    c.font = '700 18px ' + MONO;
    c.fillStyle = th.muted;
    c.textAlign = 'right';
    c.fillText(countTag, pad + innerW - 22, y + h / 2 + 1);
    const rw = c.measureText(countTag).width + 24;

    c.textAlign = 'left';
    const lab = en ? 'SPECIAL MENTIONS' : '特别提及';
    c.fillStyle = th.accent;
    c.font = '700 23px ' + MONO;
    c.fillText('✦ ' + lab, pad + 22, y + h / 2 + 1);
    const lw = c.measureText('✦ ' + lab).width + 22;

    c.fillStyle = th.ink;
    c.font = '500 25px ' + SANS;
    const names = bonus.map(b => b.title || b.cn || b.id).filter(Boolean).join('  /  ');
    c.fillText(clamp(c, names, innerW - lw - rw - 36, 1)[0] || '', pad + 22 + lw, y + h / 2 + 1);
    c.restore();
    return h;
  }

  const CARD_FOOT = 180, LONG_FOOT = 220;
  // Long posters retain the original film section height independent of the card footer.
  const LONG_TOP_END = H - 160;

  function drawFooter(c, fy, th, o, long = false) {
    const en = !!o.en;
    const fh = long ? LONG_FOOT : CARD_FOOT;
    const tx = 60, mid = fy + fh / 2;
    c.fillStyle = th.footBg;
    c.fillRect(0, fy, W, fh);
    c.strokeStyle = th.line;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(0, fy + 0.75);
    c.lineTo(W, fy + 0.75);
    c.stroke();

    const Q = long ? 164 : 132;
    const inset = o.qrImg ? 8 : 16;
    const qx = W - tx - inset - Q, qy = mid - Q / 2;
    if (o.qrImg || o.qr) {
      c.fillStyle = '#ffffff';
      rr(c, qx - inset, qy - inset, Q + inset * 2, Q + inset * 2, 12);
      c.fill();
      if (o.qrImg) {
        c.drawImage(o.qrImg, qx, qy, Q, Q);
      } else {
        const m = o.qr, n = m.length;
        c.fillStyle = '#1b140e';
        for (let r = 0; r < n; r++) {
          const y = Math.round(r * Q / n);
          for (let k = 0; k < n; k++) {
            if (!m[r][k]) continue;
            const x = Math.round(k * Q / n);
            c.fillRect(qx + x, qy + y, Math.round((k + 1) * Q / n) - x, Math.round((r + 1) * Q / n) - y);
          }
        }
      }
    }

    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillStyle = th.gold;
    c.font = '900 ' + (long ? 38 : 34) + 'px ' + SERIF;
    c.fillText(en ? 'Sparrow Film Passport' : '麻雀观影护照', tx, mid - (long ? 45 : 38));

    c.fillStyle = th.footFg;
    c.font = '500 ' + (long ? 26 : 23) + 'px ' + SANS;
    const scan = !!(o.qrImg || o.qr);
    const prompt = en ? (scan ? 'Scan to create your 2026 Top 10' : 'Create your 2026 Top 10')
                      : (scan ? '扫码生成你的 2026 年度十佳' : '生成你的 2026 年度十佳');
    c.fillText(prompt, tx, mid + 4);

    c.fillStyle = th.footMuted;
    c.font = '500 ' + (long ? 20 : 18) + 'px ' + MONO;
    c.fillText(!scan ? 'sparrowcinema.org/#top10-2026' : en ? 'SPARROWCINEMA.ORG' : 'SPARROW FILM PASSPORT', tx, mid + (long ? 46 : 40));
  }

  function draw(c, o) {
    const opts = o || {};
    const th = THEMES[opts.theme] || THEMES.paper;
    const layout = opts.layout || 'tiers';
    const items = (opts.items || []).slice(0, 10);
    const bonus = opts.showBonus === false ? [] : (opts.bonus || []).slice(0, 3);

    c.save();
    c.fillStyle = th.bg;
    c.fillRect(0, 0, W, H);

    const startY = drawHeader(c, th, opts);
    const footY = H - CARD_FOOT;
    const bonusH = bonus.length ? 80 : 0;
    const contentEndY = footY - 20 - bonusH;

    if (!items.length) {
      c.fillStyle = th.muted;
      c.font = '500 28px ' + SANS;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(opts.en ? 'Pick films on the left to build your Best 10' : '选择影片，实时生成你的 2026 年度十佳海报', W / 2, (startY + contentEndY) / 2);
    } else if (layout === 'grid') {
      drawGrid(c, startY, contentEndY, items, th, opts);
    } else if (layout === 'editorial') {
      drawEditorial(c, startY, contentEndY, items, th, opts);
    } else {
      drawTiers(c, startY, contentEndY, items, th, opts);
    }

    if (bonus.length) {
      drawBonusStrip(c, footY - 18 - 64, bonus, th, !!opts.en);
    }

    drawFooter(c, footY, th, opts);
    c.restore();
  }

  // Wrap multiline paragraph text for review card & long poster
  function wrapParagraphs(c, text, maxW, maxLinesPerPara, maxTotalLines) {
    const paras = String(text || '').split(/\n+/).map(s => s.trim()).filter(Boolean);
    const out = [];
    for (let p = 0; p < paras.length; p++) {
      const lines = clamp(c, paras[p], maxW, maxLinesPerPara);
      for (let i = 0; i < lines.length; i++) {
        if (out.length < maxTotalLines) {
          out.push({ text: lines[i], gapBefore: p > 0 && i === 0, isLast: i === lines.length - 1 });
        }
      }
    }
    return out;
  }

  function drawJustifiedLine(c, text, x, y, maxW, justify) {
    if (!justify || !CJK.test(text)) {
      c.fillText(text, x, y);
      return;
    }
    const chars = Array.from(text);
    if (chars.length < 8) {
      c.fillText(text, x, y);
      return;
    }
    const naturalW = c.measureText(text).width;
    if (naturalW >= maxW || naturalW < maxW * 0.72) {
      c.fillText(text, x, y);
      return;
    }
    const extra = Math.min(4.5, (maxW - naturalW) / (chars.length - 1));
    let cx = x;
    for (let i = 0; i < chars.length; i++) {
      c.fillText(chars[i], cx, y);
      cx += c.measureText(chars[i]).width + extra;
    }
  }

  // Draw the companion 3:4 (1200x1600) Editorial Review & Screen Persona Card (Xiaohongshu dual-image set #2)
  function drawReviewCard(c, o) {
    const opts = o || {};
    const th = THEMES[opts.theme] || THEMES.paper;
    const rev = opts.review || {};
    const en = !!opts.en;
    const items = (opts.items || []).slice(0, 10);
    const top1 = items[0] || null;
    const pad = 64, innerW = W - pad * 2;

    c.save();
    c.fillStyle = th.bg;
    c.fillRect(0, 0, W, H);

    // Top editorial accent bar & subtle inner frame
    c.fillStyle = th.accent;
    c.fillRect(0, 0, W, 10);
    c.strokeStyle = th.line;
    c.lineWidth = 1.5;
    rr(c, 28, 28, W - 56, H - 188, 18);
    c.stroke();

    // Kicker row
    let y = 92;
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    c.fillStyle = th.accent;
    c.font = '700 20px ' + MONO;
    c.fillText(en ? 'SPARROW FILM PASSPORT · 2026 SCREEN PERSONA' : 'SPARROW FILM PASSPORT · 2026 年度观影鉴片签', pad, y);

    if (opts.holder) {
      c.textAlign = 'right';
      c.fillStyle = th.muted;
      c.font = '500 20px ' + SANS;
      c.fillText((en ? 'By ' : '观影护照 · ') + String(opts.holder).trim().slice(0, 18), W - pad, y);
      c.textAlign = 'left';
    }

    // Oversized serif Persona Title
    y += 74;
    c.fillStyle = th.ink;
    c.font = '900 62px ' + SERIF;
    const pLines = clamp(c, rev.persona || (en ? '2026 Screen Wanderer' : '2026 银幕漫游者'), innerW, 2);
    pLines.forEach((l, i) => { c.fillText(l, pad, y + i * 74); });
    y += (pLines.length - 1) * 74 + 34;

    // 3 taste tags
    const tags = Array.isArray(rev.tags) ? rev.tags.slice(0, 3) : [];
    if (tags.length) {
      let tx = pad;
      c.font = '600 22px ' + SANS;
      tags.forEach(tg => {
        const label = '#' + String(tg).replace(/^#/, '');
        const tw = Math.ceil(c.measureText(label).width) + 34;
        if (tx + tw > W - pad) return;
        rr(c, tx, y, tw, 44, 22);
        c.fillStyle = th.card;
        c.fill();
        c.strokeStyle = th.gold;
        c.lineWidth = 1.5;
        c.stroke();
        c.fillStyle = th.accent;
        c.textBaseline = 'middle';
        c.fillText(label, tx + 17, y + 23);
        tx += tw + 14;
      });
      c.textBaseline = 'alphabetic';
      y += 72;
    } else {
      y += 18;
    }

    // #1 Film spotlight card (when top1 exists)
    if (top1) {
      const boxH = 248;
      rr(c, pad, y, innerW, boxH, 16);
      c.fillStyle = th.card;
      c.fill();
      c.strokeStyle = th.line;
      c.lineWidth = 1.5;
      c.stroke();

      const pw = 144, ph = 212;
      drawPosterCard(c, pad + 18, y + 18, pw, ph, 10, top1, 1, th, { showRank: !opts.unordered, bigNum: false });
      const rx = pad + 18 + pw + 26;
      const rw = W - pad - rx - 22;

      c.fillStyle = th.accent;
      c.font = '700 18px ' + MONO;
      c.fillText(opts.unordered ? (en ? 'SIGNATURE PICK' : '年度代表之选') : (en ? 'NO. 01 · FILM OF THE YEAR' : 'NO. 01 · 年度榜首判词'), rx, y + 48);

      c.fillStyle = th.ink;
      c.font = '900 34px ' + SERIF;
      c.fillText(clamp(c, top1.title || '', rw, 1)[0] || '', rx, y + 92);

      const meta = [top1.y, top1.dir].filter(Boolean).join(' · ');
      if (meta) {
        c.fillStyle = th.muted;
        c.font = '500 20px ' + SANS;
        c.fillText(clamp(c, meta, rw, 1)[0] || '', rx, y + 124);
      }

      const noteText = rev.top1Note || top1.blurb || '';
      if (noteText) {
        c.fillStyle = th.ink;
        c.font = '500 23px ' + SERIF;
        const nLines = clamp(c, noteText, rw, 3);
        nLines.forEach((l, i) => drawJustifiedLine(c, l, rx, y + 162 + i * 32, rw, i < nLines.length - 1));
      }
      y += boxH + 30;
    }

    // Editorial Summary Card
    const footY = H - CARD_FOOT;
    const quoteH = rev.tagline ? 82 : 0;
    const sumH = Math.max(240, footY - 30 - quoteH - y);
    rr(c, pad, y, innerW, sumH, 16);
    c.fillStyle = th.card;
    c.fill();
    c.strokeStyle = th.line;
    c.lineWidth = 1.5;
    c.stroke();

    c.fillStyle = th.gold;
    c.font = '700 18px ' + MONO;
    c.fillText(en ? '2026 YEAR-END NOTES' : '✦ 2026 年度观影总评', pad + 30, y + 44);

    c.fillStyle = th.ink;
    c.font = '400 28px ' + SANS;
    const sumW = innerW - 60;
    const sLines = wrapParagraphs(c, rev.summary || '', sumW, 8, 12);
    let sy = y + 92;
    const lh = 44;
    sLines.forEach(item => {
      if (item.gapBefore) sy += 16;
      if (sy <= y + sumH - 22) {
        drawJustifiedLine(c, item.text, pad + 30, sy, sumW, !item.isLast);
        sy += lh;
      }
    });

    // Bottom tagline quote
    if (rev.tagline) {
      const qy = footY - 26 - 30;
      c.textAlign = 'center';
      c.fillStyle = th.accent;
      c.font = 'italic 700 28px ' + SERIF;
      c.fillText(clamp(c, '「' + rev.tagline + '」', innerW, 1)[0] || '', W / 2, qy);
      c.textAlign = 'left';
    }

    drawFooter(c, footY, th, opts);
    c.restore();
  }

  // Measure height of the seamless single Long Poster (Top 10 + Year-End Review + Unified Footer)
  function measureReviewSection(c, o) {
    const rev = (o && o.review) || {};
    const pad = 60, innerW = W - pad * 2;
    const inPad = 32, textW = innerW - inPad * 2;
    c.save();
    c.font = '900 44px ' + SERIF;
    const pLines = clamp(c, rev.persona || '', textW, 2);
    c.font = '400 27px ' + SANS;
    const sLines = wrapParagraphs(c, rev.summary || '', textW, 8, 12);
    c.font = 'italic 500 23px ' + SERIF;
    const nLines = rev.top1Note ? clamp(c, rev.top1Note, textW - 36, 3) : [];
    c.restore();

    let h = 86 + Math.max(1, pLines.length) * 54; // kicker + persona title
    const tags = Array.isArray(rev.tags) ? rev.tags.slice(0, 3) : [];
    h += tags.length ? 58 : 16;
    h += 22; // full-width hairline divider
    if (nLines.length) h += nLines.length * 34 + 26 + 22;
    if (sLines.length) {
      let sh = 26;
      sLines.forEach(it => { sh += 42 + (it.gapBefore ? 14 : 0); });
      h += sh + 6;
    }
    h += rev.tagline ? 56 : 18;
    return { cardH: h, pLines, sLines, nLines, tags };
  }

  function longPosterHeight(c, o) {
    const opts = o || {};
    const rev = opts.review;
    if (!rev) return H;
    const m = measureReviewSection(c, opts);
    return LONG_TOP_END + 18 + m.cardH + 26 + LONG_FOOT;
  }

  function drawLongPoster(c, o) {
    const opts = o || {};
    if (!opts.review) { draw(c, opts); return; }
    const th = THEMES[opts.theme] || THEMES.paper;
    const layout = opts.layout || 'tiers';
    const items = (opts.items || []).slice(0, 10);
    const bonus = opts.showBonus === false ? [] : (opts.bonus || []).slice(0, 3);
    const en = !!opts.en;
    const rev = opts.review;
    const m = measureReviewSection(c, opts);
    const topEnd = LONG_TOP_END;
    const totalH = topEnd + 18 + m.cardH + 26 + LONG_FOOT;

    c.save();
    c.fillStyle = th.bg;
    c.fillRect(0, 0, W, totalH);

    // 1. Upper Top 10 Poster (identical layout to 3:4 poster)
    const startY = drawHeader(c, th, opts);
    const bonusH = bonus.length ? 80 : 0;
    const contentEndY = topEnd - 20 - bonusH;

    if (!items.length) {
      c.fillStyle = th.muted;
      c.font = '500 28px ' + SANS;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(en ? 'Pick films to build your Best 10' : '选择影片，实时生成你的 2026 年度十佳海报', W / 2, (startY + contentEndY) / 2);
    } else if (layout === 'grid') {
      drawGrid(c, startY, contentEndY, items, th, opts);
    } else if (layout === 'editorial') {
      drawEditorial(c, startY, contentEndY, items, th, opts);
    } else {
      drawTiers(c, startY, contentEndY, items, th, opts);
    }

    if (bonus.length) {
      drawBonusStrip(c, topEnd - 18 - 64, bonus, th, en);
    }

    // 2. Seamless Editorial Review Section
    const pad = 60, innerW = W - pad * 2;
    const inPad = 32, lx = pad + inPad, rxEdge = pad + innerW - inPad, textW = innerW - inPad * 2;
    const ry = topEnd + 10;
    rr(c, pad, ry, innerW, m.cardH, 16);
    c.fillStyle = th.card;
    c.fill();
    c.strokeStyle = th.line;
    c.lineWidth = 1.6;
    c.stroke();

    // Accent left rule inside review block
    c.fillStyle = th.accent;
    rr(c, pad, ry + 22, 6, m.cardH - 44, 3);
    c.fill();

    let y = ry + 42;
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    c.fillStyle = th.accent;
    c.font = '700 18px ' + MONO;
    c.fillText(en ? '✦ 2026 SCREEN PERSONA & YEAR-END REVIEW' : '✦ 2026 年度银幕人格与观影评语', lx, y);

    c.textAlign = 'right';
    c.fillStyle = th.muted;
    c.font = '700 16px ' + MONO;
    c.fillText(en ? ('2026 · ' + String(items.length).padStart(2, '0') + ' FILMS') : ('2026 · 年度总评'), rxEdge, y);
    c.textAlign = 'left';

    y += 50;
    c.fillStyle = th.ink;
    c.font = '900 44px ' + SERIF;
    m.pLines.forEach((l, i) => c.fillText(l, lx, y + i * 54));
    y += Math.max(1, m.pLines.length) * 54 - 6;

    if (m.tags.length) {
      let tx = lx;
      c.font = '600 20px ' + SANS;
      m.tags.forEach(tg => {
        const label = '#' + String(tg).replace(/^#/, '');
        const tw = Math.ceil(c.measureText(label).width) + 28;
        if (tx + tw > rxEdge) return;
        rr(c, tx, y, tw, 38, 19);
        c.fillStyle = th.bg;
        c.fill();
        c.strokeStyle = th.gold;
        c.lineWidth = 1.2;
        c.stroke();
        c.fillStyle = th.accent;
        c.textBaseline = 'middle';
        c.fillText(label, tx + 14, y + 20);
        tx += tw + 12;
      });
      c.textBaseline = 'alphabetic';
      y += 58;
    } else {
      y += 16;
    }

    // Full-width subtle hairline separating header/tags from commentary body
    c.save();
    c.globalAlpha = 0.65;
    c.strokeStyle = th.line;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(lx, y);
    c.lineTo(rxEdge, y);
    c.stroke();
    c.restore();
    y += 22;

    if (m.nLines.length) {
      const boxH = m.nLines.length * 34 + 26;
      rr(c, lx, y, textW, boxH, 10);
      c.fillStyle = th.bg;
      c.fill();
      c.strokeStyle = th.line;
      c.lineWidth = 1;
      c.stroke();
      c.fillStyle = th.ink;
      c.font = 'italic 500 23px ' + SERIF;
      m.nLines.forEach((l, i) => drawJustifiedLine(c, l, lx + 18, y + 34 + i * 34, textW - 36, i < m.nLines.length - 1));
      y += boxH + 22;
    }

    if (m.sLines.length) {
      c.fillStyle = th.ink;
      c.font = '400 27px ' + SANS;
      let sy = y + 26;
      m.sLines.forEach(it => {
        if (it.gapBefore) sy += 14;
        drawJustifiedLine(c, it.text, lx, sy, textW, !it.isLast);
        sy += 42;
      });
      y = sy + 6;
    }

    if (rev.tagline) {
      c.fillStyle = th.accent;
      c.font = 'italic 700 25px ' + SERIF;
      const qt = clamp(c, '「' + rev.tagline + '」', textW - 40, 1)[0] || '';
      const qw = c.measureText(qt).width;
      const qy = y + 22;
      const ruleY = qy - 8;
      const leftRuleEnd = W / 2 - qw / 2 - 18;
      const rightRuleStart = W / 2 + qw / 2 + 18;
      if (leftRuleEnd > lx + 20) {
        c.save();
        c.globalAlpha = 0.55;
        c.strokeStyle = th.gold;
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(lx, ruleY);
        c.lineTo(leftRuleEnd, ruleY);
        c.moveTo(rightRuleStart, ruleY);
        c.lineTo(rxEdge, ruleY);
        c.stroke();
        c.restore();
      }
      c.textAlign = 'center';
      c.fillText(qt, W / 2, qy);
      c.textAlign = 'left';
    }

    // 3. Unified Footer + QR
    drawFooter(c, totalH - LONG_FOOT, th, opts, true);
    c.restore();
  }

  const api = { W, H, THEMES, LAYOUTS, draw, drawReviewCard, longPosterHeight, drawLongPoster };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SparrowAnnualPoster = api;
})(typeof self !== 'undefined' ? self : this);
