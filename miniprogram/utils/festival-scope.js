const U=require('./util.js');
const Library=require('./library.js');
function eligible(p){return !!p&&!p.id.startsWith('cinema-')&&!p.ongoing;}
// 带年份的届次才算影展；风格万相等策展展映不进影展日历，但在自己的专题页仍能做总结
function isEdition(p){return eligible(p)&&/-20\d\d$/.test(p.id);}
function screenings(p,data,idx){
  return data.shows.filter(s=>idx.F[s.id]&&!idx.F[s.id].ev&&U.progForShow(s,idx).id===p.id);
}
function catalogue(p,data,idx,shows){
  const ids=new Set([...(p.members||[]),...Object.keys(p.sections||{})]);
  for(const s of shows){
    ids.add(s.id);
    for(const id of idx.F[s.id].screeningParts||[])ids.add(id);
  }
  return data.films.filter(f=>Library.catalogueFilm(f)&&(idx.progOf(f).id===p.id||ids.has(f.id)));
}
module.exports={eligible,isEdition,screenings,catalogue};
