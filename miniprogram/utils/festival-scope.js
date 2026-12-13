const U=require('./util.js');
const Library=require('./library.js');
function eligible(p){return !p.id.startsWith('cinema-')&&!p.ongoing;}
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
module.exports={eligible,screenings,catalogue};
