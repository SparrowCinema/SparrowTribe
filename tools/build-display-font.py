#!/usr/bin/env python3
"""全站标题衬线字体与等宽数字字体自托管子集（不依赖 Google Fonts，中国大陆直连即生效）。

1. 标题衬线（SparrowSerif → fonts/display-serif.woff2）：
   源字体为 Noto Serif CJK SC Bold（SIL Open Font License 1.1），仅提取全站专题名、影片标题、
   导演姓名、界面标题与常用标点/ASCII 字符，子集化为 WOFF2。
2. 等宽数字与标签（SparrowMono → fonts/mono-num.woff2、fonts/mono-num-bold.woff2）：
   源字体为 Liberation Mono（SIL Open Font License 1.1），仅提取 ASCII 可打印字符与排版符号，
   约 10KB 左右，确保排片时间、日期、场次数字在离线或无法访问 Google Fonts 时保持等宽对齐。

若运行环境未安装 Noto Serif CJK / Liberation Mono 且仓库内已有生成好的 .woff2，脚本会跳过并保留现有文件；
本机或 CI 安装 fonts-noto-cjk / fonts-liberation 后可随时重跑更新子集：
  python3 tools/build-display-font.py
依赖：pip install fonttools brotli
"""
import glob, hashlib, json, os, re, sys
from fontTools import subset
from fontTools.ttLib import TTCollection, TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'fonts')

SERIF_CANDIDATES = [
    os.environ.get('NOTO_SERIF_SC_SRC', ''),
    '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc',
    '/usr/share/fonts/noto-cjk/NotoSerifCJK-Bold.ttc',
    '/usr/share/fonts/opentype/noto/NotoSerifCJKsc-Bold.otf',
]
MONO_REG_CANDIDATES = [
    os.environ.get('MONO_REG_SRC', ''),
    '/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',
]
MONO_BOLD_CANDIDATES = [
    os.environ.get('MONO_BOLD_SRC', ''),
    '/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf',
]

ASCII_PRINTABLE = ''.join(chr(c) for c in range(0x20, 0x7F))
PUNCT = '·—–…《》「」『』（）【】、，。：；？！～’‘“”×÷✦◆⌖▸▾▴›‹→←↗°•※'
UI_FIXED = (
    '麻雀观影护照映画部落展映排片表专题片目我的个人行程甘特图清单场次影院影厅导演演员编剧制片'
    '进行中即将开始已结束常设往期专题按书脊横向浏览展开收起全部筛选搜索城市年代地区片长口味'
    '看过想看评分趣味图谱典藏票根册观影总账影展总结海报墙同步码云端备份导出分享日历冲突提醒'
    '购票直达官网活动与论坛评审团与竞赛名单影院地图与交通映后交流字幕机无障碍全球首映待定'
    '放映档案使用指南更新动态返回顶部首页关于设置浅色暗色跟随系统语言简体中文英文'
    '第届国际电影节影展单元竞赛主展映重映修复数字胶片全景声杜比巨幕开幕闭幕'
)


def first_existing(paths):
    for p in paths:
        if p and os.path.isfile(p):
            return p
    return None


def collect_display_chars():
    chars = set(ASCII_PRINTABLE + PUNCT + UI_FIXED)

    # 1. catalog.json: programme names, subtitles, kinds, sections (rendered in --f-display)
    cat_path = os.path.join(ROOT, 'data/catalog.json')
    if os.path.isfile(cat_path):
        cat = json.load(open(cat_path, encoding='utf-8'))
        for p in cat.get('programmes', []):
            for k in ('name', 'sub', 'kind', 'city'):
                if p.get(k):
                    chars |= set(str(p[k]))
            for sec in (p.get('sections') or {}).values():
                chars |= set(str(sec))
        for r in (cat.get('reg') or {}).values():
            if isinstance(r, dict) and r.get('n'):
                chars |= set(str(r['n']))

    # 2. programme JSON files: film titles & part titles (rendered in --f-display)
    for path in sorted(glob.glob(os.path.join(ROOT, 'data/programmes/*.json'))):
        try:
            d = json.load(open(path, encoding='utf-8'))
        except Exception:
            continue
        for f in d.get('films', []):
            for k in ('cn', 'cnZh', 'en', 'version'):
                if f.get(k):
                    chars |= set(str(f[k]))
            for pt in f.get('parts') or []:
                for k in ('cn', 'en'):
                    if pt.get(k):
                        chars |= set(str(pt[k]))

    # 3. guide.json titles & section headers
    guide_path = os.path.join(ROOT, 'data/guide.json')
    if os.path.isfile(guide_path):
        g = json.load(open(guide_path, encoding='utf-8'))
        for n in g.get('news', []):
            if isinstance(n, dict) and n.get('t'):
                chars |= set(str(n['t']))
        for ch in g.get('chapters', []):
            if not isinstance(ch, dict):
                continue
            if ch.get('t'):
                chars |= set(str(ch['t']))
            for it in ch.get('items', []):
                if isinstance(it, dict) and it.get('t'):
                    chars |= set(str(it['t']))
                elif isinstance(it, list) and it:
                    chars |= set(str(it[0]))

    # 4. UI Chinese headings in js/*.js and index.html
    for path in [os.path.join(ROOT, 'index.html')] + sorted(glob.glob(os.path.join(ROOT, 'js/*.js'))):
        try:
            src = open(path, encoding='utf-8').read()
        except OSError:
            continue
        for m in re.finditer(r'<h[1-4][^>]*>([^<]{1,60})</h[1-4]>', src):
            chars |= set(m.group(1))

    return ''.join(sorted(c for c in chars if c.strip() or c == ' '))


def load_noto_serif_sc(src):
    if src.lower().endswith('.ttc'):
        ttc = TTCollection(src)
        for f in ttc.fonts:
            names = ' '.join(r.toUnicode() for r in f['name'].names if r.nameID in (1, 4, 6))
            if 'CJK SC' in names or 'CJKsc' in names:
                return f
        return ttc.fonts[0]
    return TTFont(src)


def subset_woff2(font_obj, text, out_path):
    cmap = font_obj.getBestCmap()
    keep = ''.join(c for c in text if ord(c) in cmap)
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.hinting = False
    opts.layout_features = ['kern', 'liga', 'tnum', 'locl']
    opts.name_IDs = [0, 1, 2, 4, 6]
    opts.name_languages = ['*']
    opts.notdef_outline = True
    opts.drop_tables += ['FFTM', 'DSIG']
    s = subset.Subsetter(opts)
    s.populate(text=keep)
    s.subset(font_obj)
    font_obj.flavor = 'woff2'
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    font_obj.save(out_path)
    size_kb = os.path.getsize(out_path) / 1024
    digest = hashlib.sha1(open(out_path, 'rb').read()).hexdigest()[:10]
    return len(keep), size_kb, digest


def build():
    serif_out = os.path.join(OUT_DIR, 'display-serif.woff2')
    mono_reg_out = os.path.join(OUT_DIR, 'mono-num.woff2')
    mono_bold_out = os.path.join(OUT_DIR, 'mono-num-bold.woff2')

    serif_src = first_existing(SERIF_CANDIDATES)
    if serif_src:
        text = collect_display_chars()
        font = load_noto_serif_sc(serif_src)
        n, kb, h = subset_woff2(font, text, serif_out)
        print(f'display serif (Noto Serif CJK SC Bold): {n} chars, {kb:.1f}KB, v={h}')
    elif os.path.isfile(serif_out):
        print(f'display serif: source font not installed, keeping existing {serif_out}')
    else:
        print('ERROR: Noto Serif CJK SC source font not found and fonts/display-serif.woff2 missing', file=sys.stderr)
        return 1

    mono_chars = ASCII_PRINTABLE + '·–—×°•→←↗±'
    for label, cands, out_path in (
        ('mono regular', MONO_REG_CANDIDATES, mono_reg_out),
        ('mono bold', MONO_BOLD_CANDIDATES, mono_bold_out),
    ):
        src = first_existing(cands)
        if src:
            n, kb, h = subset_woff2(TTFont(src), mono_chars, out_path)
            print(f'{label}: {n} chars, {kb:.1f}KB, v={h}')
        elif os.path.isfile(out_path):
            print(f'{label}: source font not installed, keeping existing {out_path}')
        else:
            print(f'ERROR: {label} source font not found and {out_path} missing', file=sys.stderr)
            return 1
    return 0


if __name__ == '__main__':
    sys.exit(build())
