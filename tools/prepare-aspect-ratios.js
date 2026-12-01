// New film imports receive explicit aspectRatio fields; automated lookup (tools/fetch-aspect-ratios.js)
// or curated research must supply verified values.
const fs = require('fs'), path = require('path'), A = require('../shared/aspect-ratio.js');
const root = path.resolve(__dirname, '..');
const cat = JSON.parse(fs.readFileSync(path.join(root, 'data/catalog.json'), 'utf8'));
const packs = cat.programmes.filter(p => p.file).map(p => {
  const file = path.join(root, p.file);
  const raw = fs.readFileSync(file, 'utf8');
  const indent = (raw.match(/\n( +)"/) || ['', ' '])[1].length;
  return { file, indent, pack: JSON.parse(raw) };
});
const known = new Map();
for (const { pack } of packs) {
  for (const f of pack.films || []) {
    if (f.aspectRatio) known.set(f.id, f.aspectRatio);
  }
}
for (const { file, indent, pack } of packs) {
  let changed = false;
  for (const f of pack.films || []) {
    if (f.ev) continue;
    if (!f.aspectRatio) {
      let init = known.get(f.id);
      if (!init) {
        if (f.worldPremiere && f.worldPremiere.status === 'withheld') {
          init = { status: 'withheld', ratios: [] };
        } else if (f.parts && f.parts.length && (!f.worldPremiere || f.worldPremiere.kind === 'collection')) {
          init = { status: 'not-applicable', ratios: [], kind: 'collection' };
        } else {
          init = A.pending();
        }
      }
      f.aspectRatio = JSON.parse(JSON.stringify(init));
      changed = true;
    }
  }
  if (changed) fs.writeFileSync(file, JSON.stringify(pack, null, indent) + '\n');
}
