// Deploy only on sparrowcinema.org/_AMapService/*, never as the static site.
const prefix='/_AMapService/';
const origin='https://sparrowcinema.org';
const webKey='2bc692d281feb2665eb4318ccbc61e24'; // JS API public client identifier
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    const deny=(status=403)=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});
    if(url.origin!==origin||!url.pathname.startsWith(prefix))return deny(404);
    if(request.method!=='GET')return deny(405);
    if(!env.AMAP_SECURITY_CODE)return deny(503);
    if(url.pathname===prefix+'ready')return new Response(null,{status:204,
      headers:{'X-Sparrow-Map':'ready','Cache-Control':'no-store'}});
    const ref=request.headers.get('Referer')||'';
    if(!ref.startsWith(origin+'/')||url.searchParams.get('key')!==webKey)return deny();
    const path=url.pathname.slice(prefix.length);
    // Restrict this to map rendering. No search, directions or user-supplied destinations.
    const styles=/^v4\/map\/styles(?:\/|$)/.test(path);
    if(!styles&&!/^v3\/log\/init$/.test(path))return deny(404);
    const target=new URL(styles?'https://webapi.amap.com':'https://restapi.amap.com');
    target.pathname='/'+path;
    target.search=url.search;
    target.searchParams.set('key',webKey);
    target.searchParams.set('jscode',env.AMAP_SECURITY_CODE);
    try{
      const response=await fetch(target,{redirect:'error',headers:{Referer:origin+'/'}});
      if(!response.ok)return deny(502);
      return new Response(response.body,{headers:{
        'Content-Type':response.headers.get('Content-Type')||'application/octet-stream',
        'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'none'; sandbox"
      }});
    }catch{return deny(502);}
  }
};
