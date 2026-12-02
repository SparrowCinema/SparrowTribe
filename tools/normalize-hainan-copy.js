// 海南专题和跨专题复用的影片共用一份中文用词规则。
const fs = require('fs');
const path = require('path');

const normalizeDebutWording = text => text.replace(/处女作/g, '首作');
const FILM_COPY = [
  'syn', 'synEn', 'bio', 'bioEn', 'st', 'highlights', 'honors', 'contentNote',
  'editorial', 'warnings', 'screeningNotes', 'posterNote'
];

function normalizeValue(value) {
  if (typeof value === 'string') return normalizeDebutWording(value);
  if (Array.isArray(value)) return value.map(normalizeValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, normalizeValue(child)]));
  }
  return value;
}

function normalizeFields(record, fields) {
  for (const field of fields) {
    if (Object.hasOwn(record, field)) record[field] = normalizeValue(record[field]);
  }
}

function normalizeFilm(film) {
  normalizeFields(film, FILM_COPY);
  for (const part of film.parts || []) normalizeFields(part, FILM_COPY);
}

function normalizeHainanCopy(root) {
  const read = file => {
    const filename = path.join(root, file);
    const data = JSON.parse(fs.readFileSync(filename, 'utf8'));
    const before = JSON.stringify(data);
    return {
      data,
      save() {
        if (JSON.stringify(data) === before) return;
        fs.writeFileSync(filename, JSON.stringify(data, null, 2) + '\n');
        console.log('已统一用词：' + file);
      }
    };
  };
  const catalog = read('data/catalog.json');
  const hainan = catalog.data.programmes.filter(programme =>
    /^hainan(?:-|$)/i.test(programme.id) || /海南岛国际电影节/.test(programme.name)
  );
  if (!hainan.length) return;

  const packs = new Map(catalog.data.programmes.filter(programme => programme.file).map(programme =>
    [programme.id, read(programme.file)]
  ));
  const english = read('data/i18n/en.json');
  const filmIds = new Set();
  for (const programme of hainan) {
    normalizeFields(programme, ['blurb', 'sectionNotes']);
    const translation = english.data.programmes[programme.id];
    if (translation) normalizeFields(translation, ['blurb', 'sectionNotes']);
    const pack = packs.get(programme.id)?.data;
    for (const film of pack?.films || []) filmIds.add(film.id);
    for (const show of pack?.shows || []) filmIds.add(show[2]);
    for (const id of Object.keys(programme.sections || {})) filmIds.add(id);
    for (const id of Object.keys(programme.filmTitles || {})) filmIds.add(id);
    for (const id of Object.values(programme.extraSections || {}).flat()) filmIds.add(id);
  }

  for (const pack of packs.values()) {
    for (const film of pack.data.films || []) {
      if (filmIds.has(film.id)) normalizeFilm(film);
    }
    pack.save();
  }
  for (const id of filmIds) {
    const translation = english.data.films[id];
    if (translation) normalizeFilm(translation);
  }
  catalog.save();
  english.save();
}

if (require.main === module) normalizeHainanCopy(path.join(__dirname, '..'));
module.exports = { normalizeDebutWording };
