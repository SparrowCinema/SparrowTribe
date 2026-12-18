import concurrent.futures, json, pathlib, re, runpy, urllib.request, urllib.parse
import cv2, numpy as np

root = pathlib.Path(__file__).resolve().parents[1]
crop = runpy.run_path(str(root / "tools/crop-director-photos.py"))
photo_file = root / "data/people-photos.json"
store = json.loads(photo_file.read_text())
known = {p["id"]:p for p in json.loads((root/"data/people.json").read_text())["people"]}
skip = set(store["hide"]) | {p["id"] for p in store["photos"]}
rows = json.loads((root/"tools/festival-portraits.json").read_text())
used = {p.get("src") for p in store["photos"]}
assert len(set(r["id"] for r in rows)) == len(rows)
class StaticOnly(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def get(r):
    try:
        assert r["id"] in known and known[r["id"]]["o"] == r["name"]
        assert re.fullmatch("[a-z0-9-]+",r["id"])
        url = r["image"]
        if r.get('profile'):
            import html
            assert re.fullmatch(r'https://www.imdb.com/name/nm[0-9]+/?',url)
            req=urllib.request.Request(url,headers={'User-Agent':'SparrowCinema portrait review','Accept-Language':'en-US'})
            with urllib.request.build_opener(StaticOnly()).open(req,timeout=10) as page:
                txt=page.read(1200000).decode("utf8")
            tag=re.search(r'<script[^>]+type="application/ld\+json"[^>]*>(.*?)</script>',txt,re.S)
            ld=json.loads(tag.group(1))
            assert ld['@type']=='Person' and ' '.join(html.unescape(ld['name']).split())==' '.join(r['name'].split())
            url=ld['image']
            assert url.startswith('https://m.media-amazon.com/images/M/')
        parsed = urllib.parse.urlsplit(url)
        assert parsed.scheme == "https" and parsed.netloc in ALLOWED
        with urllib.request.build_opener(StaticOnly()).open(urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0"}),timeout=15) as resp:
            raw=resp.read(10000001)
        assert len(raw)<=10000000 and raw.startswith((b"\xff\xd8", b"\x89PNG", b"RIFF"))
        return raw
    except Exception as e:
        print("SKIP",r["id"],str(e)[:70])
        return None

def process(r,raw):
    ident = r["id"]
    if not raw or ident in skip or r['src'] in used:
        return
    im=cv2.imdecode(np.frombuffer(raw,np.uint8), cv2.IMREAD_COLOR)
    if im is None or min(im.shape[:2])<160:
        print("SMALL",ident)
        return
    if max(im.shape[:2])>1200:
        scale=1200/max(im.shape[:2])
        im=cv2.resize(im,None,fx=scale,fy=scale,interpolation=cv2.INTER_AREA)
    h,w=im.shape[:2]
    detector=crop["DETECTOR"]
    detector.setInputSize((w,h))
    _, faces=detector.detect(im)
    if faces is None or len(faces)!=1 or faces[0][3]<max(48,min(w,h)*0.12):
        print("CHECK",ident,0 if faces is None else len(faces))
        return
    x,y,side,kind=crop["square_for"](im)
    if kind!=1:
        print("POSITION",ident)
        return
    out=im[y:y+side,x:x+side]
    if side>320:
        side=320
        out=cv2.resize(out,(side,side),interpolation=cv2.INTER_AREA)
    path="people/"+ident+".jpg"
    assert not (root/path).exists()
    assert cv2.imwrite(str(root/path),out,[cv2.IMWRITE_JPEG_QUALITY,88,cv2.IMWRITE_JPEG_PROGRESSIVE,1])
    store["photos"].append(dict(id=ident,f=path,w=side,h=side,by=r.get("by",""),lic="",site=r["site"],src=r["src"],sq=1))
    used.add(r['src'])
    print("ADDED",ident)
ALLOWED = set(["m.media-amazon.com","medias.unifrance.org","www.lefilmfrancais.com","screenanarchy.com","images.mubicdn.net","images.entertainment.ie","cdns.klimg.com","pics.filmaffinity.com","image.tmdb.org","m.media-amazon.com","www.centrepompidou.fr","www.ucr.edu","d3q27bh1u24u2o.cloudfront.net","www.witnessme.com","www.college.columbia.edu","chickeneggfilms.org","images.squarespace-cdn.com","images.thebrag.com","www.kviff.com","imgproxy.filmmakers.eu","www.imdb.com"])
with concurrent.futures.ThreadPoolExecutor(4) as pool:
    for r,raw in zip(rows,pool.map(get,rows)):
        process(r,raw)
photos=sorted(store['photos'],key=lambda p:p['id'])
dump=lambda p: json.dumps(p,ensure_ascii=False,separators=(',',':'))
photo_file.write_text('{"note": '+dump(store['note'])+',\n"hide": '+dump(store['hide'])+',\n"photos": [\n'+',\n'.join(map(dump,photos))+'\n]}\n',encoding="utf8")
