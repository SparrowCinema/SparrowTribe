/* Film aspect-ratio metadata and bilingual credit rows shared by web and mini-program. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SparrowAspect = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const LABELS = {
    '0.56:1': ['竖屏 9:16', 'Vertical 9:16'],
    '0.75:1': ['竖屏', 'Vertical'],
    '1.00:1': ['方形', 'Square'],
    '1.19:1': ['早期有声', 'Movietone'],
    '1.20:1': ['早期有声', 'Early sound'],
    '1.31:1': ['默片', 'Silent'],
    '1.33:1': ['4:3', '4:3'],
    '1.37:1': ['学院', 'Academy'],
    '1.43:1': ['IMAX', 'IMAX'],
    '1.50:1': ['3:2', '3:2'],
    '1.66:1': ['欧洲遮幅', 'European flat'],
    '1.75:1': ['遮幅', 'Flat'],
    '1.78:1': ['16:9', '16:9'],
    '1.85:1': ['遮幅', 'Flat'],
    '1.90:1': ['IMAX', 'IMAX'],
    '2.00:1': ['2:1', '2:1'],
    '2.20:1': ['70mm', '70mm'],
    '2.35:1': ['宽银幕', 'Scope'],
    '2.39:1': ['宽银幕', 'Scope'],
    '2.40:1': ['宽银幕', 'Scope'],
    '2.55:1': ['CinemaScope', 'CinemaScope'],
    '2.66:1': ['早期 CinemaScope', 'Early CinemaScope'],
    '2.76:1': ['Ultra Panavision 70', 'Ultra Panavision 70']
  };

  const ALIASES = {
    '4:3': '1.33:1',
    '16:9': '1.78:1',
    '3:2': '1.50:1',
    '1:1': '1.00:1',
    '2:1': '2.00:1',
    '5:4': '1.25:1',
    '5:3': '1.66:1',
    '9:16': '0.56:1',
    '3:4': '0.75:1',
    '1.375:1': '1.37:1',
    '1.333:1': '1.33:1',
    '1.778:1': '1.78:1',
    '1.667:1': '1.66:1',
    '2.38:1': '2.39:1',
    '1.896:1': '1.90:1'
  };

  function pending() {
    return { status: 'pending', ratios: [] };
  }

  function isValidRatio(s) {
    if (typeof s !== 'string') return false;
    const m = /^(\d+\.\d{2}):1$/.exec(s);
    if (!m) return false;
    const n = parseFloat(m[1]);
    return Number.isFinite(n) && n >= 0.5 && n <= 4.0;
  }

  function normalizeRatio(raw) {
    if (raw == null) return null;
    let s = String(raw)
      .trim()
      .replace(/[：;；]/g, ':')
      .replace(/,/g, '.')
      .replace(/\s+/g, '');
    if (!s) return null;
    if (ALIASES[s]) return ALIASES[s];
    const frac = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(s);
    if (frac) {
      const a = parseFloat(frac[1]);
      const b = parseFloat(frac[2]);
      if (!Number.isFinite(a) || !Number.isFinite(b) || b <= 0) return null;
      const val = a / b;
      if (val < 0.5 || val > 4.0) return null;
      const fixed = val.toFixed(2) + ':1';
      if (Math.abs(val - 1.375) < 0.004) return '1.37:1';
      if (Math.abs(val - 1.6667) < 0.004) return '1.66:1';
      return isValidRatio(fixed) ? fixed : null;
    }
    const bare = /^(\d+(?:\.\d+)?)$/.exec(s);
    if (bare) {
      const val = parseFloat(bare[1]);
      if (!Number.isFinite(val) || val < 0.5 || val > 4.0) return null;
      if (Math.abs(val - 1.375) < 0.004) return '1.37:1';
      if (Math.abs(val - 1.6667) < 0.004) return '1.66:1';
      const fixed = val.toFixed(2) + ':1';
      return isValidRatio(fixed) ? fixed : null;
    }
    return null;
  }

  function labelOf(ratio, en) {
    const pair = LABELS[ratio];
    return pair ? pair[en ? 1 : 0] : '';
  }

  function format(f, en) {
    const a = (f && f.aspectRatio) || pending();
    const t = (zh, eng) => (en ? eng : zh);
    if (a.status === 'withheld') return t('暂不公开', 'Not disclosed');
    if (a.status === 'unannounced') return t('尚未公布', 'Not announced');
    if (a.status === 'not-applicable' || a.kind === 'collection') {
      return t('按收录作品分别登记', 'Varies by included work');
    }
    const ratios = Array.isArray(a.ratios) ? a.ratios.filter(Boolean) : [];
    if (!ratios.length || a.status === 'pending') return t('待核实', 'To be verified');
    // 每个画幅一行：「1.85:1（遮幅）」；填了 uses / usesEn（与 ratios 一一对应的版本或影厅）时括号里写版本，
    // 如「1.43:1（IMAX 70mm 与双激光 IMAX）」。不显示 note 备注。
    const uses = (en ? a.usesEn : a.uses) || [];
    return ratios.map((r, i) => {
      const n = String(r);
      const tag = (typeof uses[i] === 'string' && uses[i].trim()) || labelOf(r, en);
      if (!tag) return n;
      return en ? `${n} (${tag})` : `${n}（${tag}）`;
    }).join('\n');
  }

  function rows(f, en) {
    if (!f || f.ev) return [];
    return [[en ? 'Aspect ratio' : '画幅', format(f, en)]];
  }

  return { LABELS, pending, isValidRatio, normalizeRatio, labelOf, format, rows };
});
