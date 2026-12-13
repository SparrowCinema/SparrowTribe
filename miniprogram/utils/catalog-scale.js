// v3 catalogue: immutable versioned pages, bounded concurrency, no eager detail requests.
const empty = () => ({films:[],shows:[],programmes:[],venues:[],aliases:{},changes:{},peopleBios:{},en:{ui:{},exact:{},programmes:{},venues:{},films:{}}});
function addMeta(data, rows) {
  for (const [kind,key,value] of rows) {
    if (kind === 'programme') data.programmes.push(key);
    else if (kind === 'venue') data.venues.push(key);
    else if (kind === 'alias') data.aliases[key] = value;
    else if (kind === 'change') data.changes[key] = value;
    else if (kind === 'config' || kind === 'guide') data[kind] = key;
    else if (kind === 'festivalDates') data.festivalDates = key; // 影展日历的重要日期（packages/festival/model.js）
    else if (kind === 'people') data.people = key; // 导演人物表（utils/directors.js）
    else if (kind === 'personBio') { if (!data.peopleBios) data.peopleBios = {}; data.peopleBios[key] = value; }
    else if (kind.startsWith('en.')) {const dict = data.en[kind.slice(3)]; if (dict) dict[key] = value;}
  }
}
function addPage(data, rows) {
  for (const [kind,value,en] of rows) {
    if (kind === 'film') { data.films.push(value); if (en) data.en.films[value.id] = en; }
    else if (kind === 'show') data.shows.push(value);
  }
}
function validManifest(m) {
  return !!(m && m.ok && m.scale === 3 && /^[a-f0-9]{24}$/.test(m.version) &&
    ['metaPages','initialPages','pageCount','films','shows'].every(k=>Number.isSafeInteger(m[k])&&m[k]>=0) &&
    m.initialPages<=m.pageCount && m.metaPages<=100000 && m.pageCount<=100000 && Array.isArray(m.active));
}
async function batch(start,end,fetch,consume,limit=3) {
  for(let i=start;i<end;i+=limit) {
    const a=await Promise.all(Array.from({length:Math.min(limit,end-i)},(_,j)=>fetch(i+j)));
    a.forEach(consume);
  }
}
async function readPhase(m, kind, from, to, request, consume) {
  await batch(from,to,async index=>{
    const params={v:3,kind,index,version:m.version};
    const get=async()=>{const r=await request(params);if(!r||!r.ok||r.version!==m.version||!Array.isArray(r.rows))throw Error('catalogue page unavailable');return r.rows;};
    try{return await get();}catch(e){return get();}
  },consume);
}
function complete(m,d){
  return d.films.length===m.films && new Set(d.films.map(f=>f.id)).size===m.films && d.shows.length===m.shows;
}
function pageWindow(rows,key,state,limit=48){
  const pages=Math.max(1,Math.ceil(rows.length/limit)),page=Math.max(0,Math.min(pages-1,state[key]||0));
  state[key]=page;
  return {rows:rows.slice(page*limit,(page+1)*limit),pager:{key,page:page+1,pages,prev:page>0,next:page+1<pages,n:rows.length}};
}
module.exports={empty,addMeta,addPage,validManifest,readPhase,complete,pageWindow};
