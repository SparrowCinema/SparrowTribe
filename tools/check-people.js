/* 人物编号（导演）检查：data/people.json 的编号唯一、格式正确；片单里每一位导演都能对上一个编号；
   同一人的不同译法（间隔号、大小写、台湾 / 大陆译名）对到同一个编号。
   新导入影片后运行 node tools/assign-people.js 补上新导演，再跑本检查。
   PR 检查里找不到编号会报错；发布工作流设了 PEOPLE_WARN_ONLY=1，只提示不拦发布。规则见 CONTRIBUTING.md「人物编号（导演）」。 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const P = require('../shared/people.js');
const root = path.resolve(__dirname, '..'), read = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));

// 1. 拆名字与比对规则
assert.deepStrictEqual(P.directorsOf({ dir: '袁和平', dirO: 'Yuen Woo-ping' }).map(d => d.cn), ['袁和平'], '「和」不是分隔符');
assert.deepStrictEqual(P.directorsOf({ dir: '西川美和', dirO: 'NISHIKAWA Miwa' }).map(d => d.cn), ['西川美和']);
assert.deepStrictEqual(P.directorsOf({ dir: '郭家禧 / 李振杰', dirO: 'KWOK Ka-hei / Jack LEE Chun-kit' }), [{ cn: '郭家禧', o: 'KWOK Ka-hei' }, { cn: '李振杰', o: 'Jack LEE Chun-kit' }]);
assert.deepStrictEqual(P.directorsOf({ dir: '甲、乙', dirO: 'A' }).map(d => d.o), ['', ''], '中外文人数对不上时外文留空');
assert.deepStrictEqual(P.directorsOf({ dir: '乔尔·科恩', dirO: 'Joel Coen（与伊桑·科恩合作）' })[0].o, 'Joel Coen', '括号里的说明不算名字');
assert.equal(P.cnKey('阿巴斯·基亚罗斯塔米'), P.cnKey('阿巴斯基亚罗斯塔米'));
assert.equal(P.enKey('Quentin DUPIEUX'), P.enKey('Quentin Dupieux'));
assert.equal(P.enKey('Ruben Östlund'), P.enKey('Ostlund Ruben'));
assert.equal(P.enKey('许鞍华'), '', '中文写法不当外文名比');
const demo = P.index([{ id: 'wang-jing', cn: '王晶', o: 'Wong Jing' }, { id: 'wang-jing-2', cn: '王京', o: 'Wong Jing' }, { id: 'agnes-varda', cn: '阿涅斯·瓦尔达', o: 'Agnès Varda', alt: ['安妮华达'] }]);
assert.equal(P.idOf({ cn: '王京', o: 'WONG Jing' }, demo), 'wang-jing-2', '外文同名的两个人按中文名分开');
assert.equal(P.idOf({ cn: '邹靖', o: 'Zou Jing' }, P.index([{ id: 'zou-jing', cn: '邹静', o: 'ZOU Jing' }])), '', '人物表未更新时，不同汉字的中日韩同名拼音绝不能跨人误配');
assert.equal(P.idOf({ cn: '安妮华达', o: 'Agnès VARDA' }, demo), 'agnes-varda', '其他译法对到同一人');
assert.equal(P.idOf({ cn: '阿涅斯瓦尔达', o: '' }, demo), 'agnes-varda');
assert.equal(P.idOf({ cn: '新人', o: 'Somebody New' }, demo), '');
assert.equal(P.newId('鲁本·奥斯特伦德', 'Ruben Östlund'), 'ruben-ostlund');
assert(/^p-[a-z2-9]{7}$/.test(P.newId('蔡明亮', '')), '没有外文名时用短码');
assert.equal(P.newId('蔡明亮', ''), P.newId('蔡明·亮', ''), '短码只看中文名本身');
assert.equal(P.newId('x', 'Ang Lee', { 'ang-lee': 1 }), 'ang-lee-2');

// 2. 人物资料
const reg = read('data/people.json'), people = reg.people;
assert(Array.isArray(people) && people.length, 'data/people.json needs a people list');
const ids = new Set();
for (const p of people) {
  assert(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.id), 'bad person id: ' + p.id);
  assert(!ids.has(p.id), 'duplicate person id: ' + p.id); ids.add(p.id);
  assert(typeof p.cn === 'string' && p.cn.trim(), p.id + ' needs cn');
  assert(!p.alt || (Array.isArray(p.alt) && p.alt.every(n => typeof n === 'string' && n.trim())), p.id + ' alt must be a list of names');
  assert.deepStrictEqual(Object.keys(p).filter(k => !['id', 'cn', 'o', 'alt'].includes(k)), [], p.id + ' has unknown fields');
}
// 两个人物不能中文名和外文名都相同（那就是同一个人）
const sig = new Map();
for (const p of people) {
  const cs = new Set([p.cn].concat(p.alt || []).filter(n => !P.enKey(n)).map(P.cnKey));
  const es = new Set([p.o].concat(p.alt || []).map(P.enKey).filter(Boolean));
  for (const c of cs) for (const e of (es.size ? es : [''])) {
    const k = c + '|' + e;
    assert(!sig.has(k) || sig.get(k) === p.id, p.id + ' and ' + sig.get(k) + ' share both a Chinese and a foreign name — merge them (put the other spellings in alt)');
    sig.set(k, p.id);
  }
}

// 3. 片单里的每位导演都有编号
let creditCount = 0, partDirCount = 0;
const idx = P.index(people), cat = read('data/catalog.json'), en = read('data/i18n/en.json').films || {};
const missing = [], used = new Set(); let n = 0;
for (const prog of cat.programmes || []) {
  if (!prog.file) continue;
  for (const f of read(prog.file).films || []) {
    if (f.ev) continue;
    P.directorsOf(f, en[f.id]).forEach(d => {
      n++;
      const id = P.idOf(d, idx), p = id && idx.byId[id];
      // 中文名和外文名都要记在这位人物下（标准名或 alt），只靠其中一个对上的写法要先跑 assign-people 认一遍
      const has = (n, key) => !n || [p.cn, p.o].concat(p.alt || []).some(x => x && key(x) === key(n));
      const ok = p && has(d.cn, P.cnKey) && (!d.o || has(d.o, P.enKey));
      if (ok) used.add(id); else missing.push(f.id + ' ' + f.cn + '：' + d.cn + (d.o ? ' / ' + d.o : '') + (p ? '（写法未登记，接近 ' + id + '）' : ''));
    });
  }
}
const unused = people.filter(p => !used.has(p.id)).map(p => p.id);
if (unused.length) console.log('note: ' + unused.length + ' person id(s) not used by any current film (kept so ids stay stable): ' + unused.slice(0, 10).join(', '));
if (missing.length) {
  const msg = missing.length + ' director credit(s) have no person id or use an unregistered spelling. Run node tools/assign-people.js and commit data/people.json:\n  ' + [...new Set(missing)].slice(0, 30).join('\n  ');
  if (process.env.PEOPLE_WARN_ONLY === '1') console.log('WARNING: ' + msg);
  else assert.fail(msg);
}
// 已知的几位译名不同的导演对到同一人
const same = [['阿巴斯·基亚罗斯塔米', '阿巴斯基亚罗斯塔米'], ['阿涅斯·瓦尔达', '安妮华达'], ['昆汀·杜皮约', '昆汀杜皮尔'], ['安德烈·萨金塞夫', '安德烈·兹维亚金采夫']];
for (const [a, b] of same) if (idx.byCn[P.cnKey(a)]) assert.equal(P.idOf({ cn: a, o: '' }, idx), P.idOf({ cn: b, o: '' }, idx), a + ' and ' + b + ' should be one person');
assert.equal(P.idOf({ cn: '许鞍华', o: 'Ann Hui' }, idx), P.idOf({ cn: '许鞍华', o: 'HUI On Wah Ann' }, idx), '许鞍华 is one person');

// 4. 小程序导演页（第三步）：规则文件原样复制；人物表随片库清单下发；影片的导演名在小程序里也都能对上编号
assert.equal(fs.readFileSync(path.join(root, 'miniprogram/utils/people.js'), 'utf8'), fs.readFileSync(path.join(root, 'shared/people.js'), 'utf8'), 'miniprogram/utils/people.js must match shared/people.js');
assert(JSON.parse(fs.readFileSync(path.join(root, 'miniprogram/app.json'), 'utf8')).pages.includes('pages/person/person'), 'app.json must register pages/person/person');
{
  const Scale = require('../cloudfunctions/getData/scale.js'), CS = require('../miniprogram/utils/catalog-scale.js');
  const rows = [];
  Scale.build({ programmes: [], venues: [], films: [], shows: [], people }, (file, value) => { if (/meta-\d+\.json$/.test(file)) rows.push(...value.rows); });
  const d = CS.empty(); CS.addMeta(d, rows);
  assert.deepStrictEqual(d.people, people, 'the v3 catalogue meta must carry data/people.json for the mini program');
  global.wx = global.wx || { getStorageSync: () => 'zh', getSystemInfoSync: () => ({ language: 'zh_CN' }) };
  const Dirs = require('../miniprogram/utils/directors.js');
  const films = [];
  for (const prog of cat.programmes || []) if (prog.file) for (const f of read(prog.file).films || []) films.push(Object.assign({ prog: prog.id }, f));
  const data = { films, people };
  let credits = 0, linked = 0;
  for (const f of films) {
    if (f.ev) continue;
    for (const co of [false, true]) { const es = Dirs.entries(f, co, data); credits += es.length; linked += es.filter(e => e.id).length; }
  }
  assert.equal(linked, credits - missing.length, 'mini program director links must match the person ids above');
  const varda = Dirs.filmMap(data).get('agnes-varda') || [];
  assert(varda.length >= 2, 'Agnès Varda films under both spellings belong to one director page');
  assert.equal(Dirs.links({ id: 'x', dir: '没有这个人', dirO: 'Nobody Here' }, false, data).length, 0, 'unknown directors stay plain text');
  // 短片合辑里每部短片的导演（2026-12-12）：都要对上编号，网站和小程序才能点
  for (const f of films) for (const m of f.parts || []) {
    if (!m.dir) continue;
    const ls = Dirs.partLinks(m, data);
    assert(ls.length && ls.every(x => x.id), 'short-film director not in data/people.json: ' + f.id + ' ' + m.dir);
    partDirCount += ls.length;
  }
  assert.equal(Dirs.partLinks({ dir: '没有这个人' }, data).length, 0, 'unknown short-film directors stay plain text');
}

// 网站导演页：影片卡片 card(f, roles) 的第二个参数是担任什么；不能写 films.map(card)，map 会把序号当成 roles 传进去，
// 两部以上影片的导演页会报错打不开（2026-12-12 出过一次）
{
  const src = fs.readFileSync(path.join(root, 'js/people.js'), 'utf8');
  assert(!/\.map\(card\)/.test(src), 'js/people.js: call card(f) explicitly, .map(card) passes the index as roles');
}

// 5. 导演头像（2026-12-12）：署名表里每张照片都在、属于人物表里的人、公开授权且有来源；hide 里的人没有头像；署名和首字的写法
let photoCount = 0;
{
  // JPEG 的宽高：读到第一个 SOF 段
  const jpegSize = b => {
    if (b[0] !== 0xFF || b[1] !== 0xD8) return null;
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xFF) return null;
      const m = b[i + 1], len = b.readUInt16BE(i + 2);
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + len;
    }
    return null;
  };
  const pf = path.join(root, 'data/people-photos.json');
  if (fs.existsSync(pf)) {
    const store = JSON.parse(fs.readFileSync(pf, 'utf8')), ids = new Set(people.map(p => p.id)), hide = new Set(store.hide || []), seenIds = new Set();
    for (const x of store.photos || []) {
      assert(ids.has(x.id), 'people-photos.json: unknown person id ' + x.id);
      assert(!seenIds.has(x.id), 'people-photos.json: duplicate ' + x.id); seenIds.add(x.id);
      assert(!hide.has(x.id), 'people-photos.json: ' + x.id + ' is hidden but still has a photo');
      assert.equal(x.f, 'people/' + x.id + '.jpg', 'people-photos.json: photo path for ' + x.id);
      assert(fs.existsSync(path.join(root, x.f)), 'missing photo file ' + x.f);
      // 头像裁成正方形（tools/crop-director-photos.py，按脸的位置），圆形头像不会把头裁掉
      assert([1, 2].includes(x.sq) && x.w === x.h, 'people-photos.json: ' + x.id + ' is not cropped to a square; run python3 tools/crop-director-photos.py');
      const dim = jpegSize(fs.readFileSync(path.join(root, x.f)));
      assert(dim && dim[0] === x.w && dim[1] === x.h, 'people-photos.json: ' + x.f + ' is ' + (dim ? dim.join('x') : 'not a JPEG') + ', credits say ' + x.w + 'x' + x.h);
      // 影展手册等印刷品没有网址：写 ref（手册名与页码）代替 src
      assert(/^https?:\/\//.test(x.src || '') || (x.site && String(x.ref || '').trim()), 'people-photos.json: ' + x.id + ' needs a source URL (or site + ref for a printed source)');
      if (/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(x.src || '')) {
        assert(/public domain|^pd\b|^pdm|cc0|^cc by(-sa)? \d|^cc-by/i.test(String(x.lic || '').trim()), 'people-photos.json: ' + x.id + ' needs a free licence, got ' + x.lic);
      } else {
        assert(typeof x.site === 'string' && x.site.trim(), 'people-photos.json: non-Commons photo ' + x.id + ' needs site label');
      }
      photoCount++;
    }
    const files = fs.existsSync(path.join(root, 'people')) ? fs.readdirSync(path.join(root, 'people')).filter(f => !f.startsWith('.')) : [];
    for (const f of files) assert(seenIds.has(f.replace(/\.jpg$/, '')), 'people/' + f + ' has no credit in data/people-photos.json');
  }
  assert.equal(P.photoCredit({ by: 'Jane Doe', lic: 'CC BY-SA 4.0' }, false), '照片：Jane Doe · CC BY-SA 4.0 · 维基共享资源');
  assert.equal(P.photoCredit({ by: '', lic: 'Public domain' }, true), 'Photo: Public domain · Wikimedia Commons');
  assert.equal(P.photoCredit({ by: '', lic: '', site: 'MUBI' }, false), '照片：MUBI');
  assert.equal(P.photoCredit({ by: '', lic: '', site: '第八届海南岛国际电影节手册', siteEn: '8th HIIFF Booklet' }, true), 'Photo: 8th HIIFF Booklet');
  { // 维基共享资源候选头像的文件名筛选（tools/find-commons-portraits.js，联网部分在 GitHub Actions 里跑）
    const C = require('./find-commons-portraits.js'), tok = C.nameTokens({ o: 'Hélène Rosselet-Ruiz', cn: '海伦娜·罗塞莱-鲁伊斯' });
    assert(C.candidateFile('Hélène_Rosselet-Ruiz_at_the_2026_Cannes_Film_Festival.jpg', tok), 'commons candidate: single portrait');
    assert(C.candidateFile('Rosselet-Ruiz Helene, Berlinale 2024, portrait.JPG', tok), 'commons candidate: name order and accents');
    assert(!C.candidateFile('Hélène Rosselet-Ruiz and cast at Cannes.jpg', tok), 'commons candidate: group photo');
    assert(!C.candidateFile('Hélène Rosselet-Ruiz signature.svg', tok), 'commons candidate: not a photo');
    assert(!C.candidateFile('Hélène Dupont at Cannes.jpg', tok), 'commons candidate: other person');
    assert(!C.candidateFile('Ruiz at Cannes.jpg', C.nameTokens({ o: 'Ruiz' })), 'commons candidate: one-word names are too ambiguous');
    assert(C.candidateFile('王丽娜_2026.jpg', C.nameTokens({ cn: '王丽娜' })), 'commons candidate: Chinese name');
    assert.equal(C.birthYear('1934–1987'), '1934'); assert.equal(C.birthYear('监制：徐克'), '');
  }
  assert.equal(P.initial({ cn: '阿涅斯·瓦尔达', o: 'agnès Varda' }, false), '阿');
  assert.equal(P.initial({ cn: '阿涅斯·瓦尔达', o: 'agnès Varda' }, true), 'A');
  assert.equal(P.initial({ cn: '许鞍华' }, true), '许', 'no foreign name: use the Chinese name in English too');
}

// 6. 编剧、主演、出镜的名字（2026-12-12）：已知的人对上编号，括号说明不算名字，一格几个人的不拆，英文版按中文写法对
{
  const c = (shown, zh) => P.creditIds(shown, zh, demo).map(x => x.id);
  assert.deepStrictEqual(c(['阿涅斯·瓦尔达（本人）', '某演员']), ['agnes-varda', ''], 'writer/cast names match known people; notes in brackets are ignored');
  assert.deepStrictEqual(c(['Agnès Varda', 'Some Actor'], ['安妮华达', '某演员']), ['agnes-varda', ''], 'English names match via the Chinese list');
  assert.deepStrictEqual(c(['王晶 / 王京']), [''], 'a cell naming several people is left as text');
  assert.deepStrictEqual(c(['王京'], null), ['wang-jing-2'], 'Chinese names keep the same-pinyin directors apart');
  assert.deepStrictEqual(P.creditIds([], null, demo), []);
  assert.deepStrictEqual(P.creditIds(['王晶'], null, null), [{ name: '王晶', id: '' }], 'no people table yet: plain text');
  let linked = 0;
  for (const p of cat.programmes || []) {
    if (!p.file || !fs.existsSync(path.join(root, p.file))) continue;
    for (const f of read(p.file).films || []) ['writers', 'cast'].forEach(k => { linked += P.creditIds(f[k], null, idx).filter(x => x.id).length; });
  }
  creditCount = linked;
}


// 7. Personal profiles: individual and short-film sources, bilingual editorial text, joint attribution,
// and no invented profile for blind boxes or unknown directors.
{
  const Profiles = require('./build-people-profiles.js');
  const { corroborates } = require('./audit-director-photos.js');
  const people = [{id:'one',cn:'甲',o:'Director One'},{id:'two',cn:'乙',o:'Director Two'},{id:'three',cn:'丙',o:'Director Three'},{id:'to-be-revealed',cn:'开场揭晓'}];
  const films = [
    {id:'solo-new',dir:'甲',bio:'短介绍',y:2026},
    {id:'solo-old',dir:'甲',bio:'独立创作履历。'.repeat(15),y:2018},
    {id:'joint',dir:'甲 / 乙',bio:'二人的合作经历。'.repeat(10),y:2025},
    {id:'shorts',dir:'甲 / 丙',bio:'合辑介绍，不应变成导演履历。',parts:[{cn:'短片',en:'Short',y:2025,dir:'丙',bio:'短片导演的独立履历。',bioEn:'Individual biography of the short-film director.'}]},
    {id:'blind',dir:'开场揭晓',bio:'保密'}
  ];
  const en = {'solo-old':{bio:'Independent biography.'},joint:{bio:'Joint film production.'}};
  const profiles = Profiles.build(people, films, en, {});
  assert.equal(profiles.one.zh.film,'solo-old');
  assert.equal(profiles.one.en.film,'solo-old');
  assert.equal(profiles.two.zh.joint,true);
  assert.equal(profiles.three.zh.text,'短片导演的独立履历。');
  assert.equal(profiles.three.en.text,'Individual biography of the short-film director.');
  assert.equal(profiles.three.shorts[0].film,'shorts');
  assert.deepStrictEqual(profiles['to-be-revealed'],{});
  assert.equal(Profiles.build(people, films, en, {one:{zh:'独立编审',en:'Edited profile'}}).one.zh.text,'独立编审');
  assert(corroborates({en:'The Example',y:2025},{title:'The Example',year:'2025'}));
  assert(!corroborates({en:'The Example',y:2025},{title:'The Example',year:'2020'}));
  assert(corroborates({links:{imdb:'tt1234567'},en:'Different label'},{imdb:'tt1234567'}));
  const curated = read('data/people-bios.json').profiles;
  for (const [id,p] of Object.entries(curated)) {
    assert(ids.has(id), 'unknown editorial profile '+id);
    assert(typeof p.zh==='string' && p.zh.length>=60 && !/处女作/.test(p.zh), 'editorial zh profile '+id);
    if (p.en !== undefined) assert(typeof p.en==='string' && p.en.length>=60 && !/处女作/.test(p.en), 'editorial en profile '+id);
    if (p.sources !== undefined) assert(Array.isArray(p.sources) && p.sources.length && p.sources.every(x=>/^https:\/\//.test(x)), 'sources for '+id);
  }
  const reviewed = read('data/people-photo-reviewed.json').photos;
  const hide = new Set(read('data/people-photos.json').hide||[]), seen = new Set();
  for (const x of reviewed) {
    assert(ids.has(x.id) && !hide.has(x.id) && !seen.has(x.id), 'invalid reviewed photo '+x.id);
    seen.add(x.id);
    assert(x.image && x.src && x.src.startsWith('https://commons.wikimedia.org/wiki/File:') && x.checked, 'review evidence '+x.id);
  }
}

console.log('PASS: ' + people.length + ' directors have stable person ids; ' + (n - missing.length) + ' of ' + n + ' director credits resolve, spelling variants merge' + (photoCount ? '; ' + photoCount + ' director photos have credits' : '') + '; ' + creditCount + ' writer/cast names and ' + partDirCount + ' short-film directors link to a person page.');
