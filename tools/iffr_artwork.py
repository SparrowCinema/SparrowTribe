"""Fill missing IFFR 2027 artwork in the deployment only, never replace a poster."""
import json
import re
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen


class Metadata(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta = {}
        self.words = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'meta' and attrs.get('property', '').startswith('og:'):
            self.meta[attrs['property']] = attrs.get('content', '')

    def handle_data(self, data):
        if len(data) < 2048:
            self.words.append(data)


def norm(s):
    return ''.join(c for c in unicodedata.normalize('NFKD', s.casefold()) if c.isalnum())


def candidate(film, page):
    doc = Metadata()
    doc.feed(page)
    title = norm(re.split(r'\s+[-–|]\s+IFFR', doc.meta.get('og:title', ''), flags=re.I)[0])
    names = {norm(film[k]) for k in ('o', 'en')}
    director = norm(film['dirO'].split(',')[0])
    if not title or title not in names or not director or director not in norm(' '.join(doc.words)):
        return None
    url = doc.meta.get('og:image', '')
    parsed = urlsplit(url)
    if (parsed.scheme == 'https' and parsed.netloc in ('iffr.com', 'www.iffr.com')
            and '/wp-content/uploads/' in parsed.path
            and not re.search(r'logo|placeholder|default|fallback|social.share', parsed.path, re.I)):
        return url


def fill(root, save, ua, missing):
    path = root / 'data/programmes/iffr-2027.json'
    if not path.exists():
        return
    data = json.loads(path.read_text(encoding='utf8'))
    films = [f for f in data['films'] if (not f.get('poster') or f['id'] in missing) and f.get('dirO')]
    if not films:
        return
    evidence = root / 'docs/world-premiere-iffr-2027-full-lineup-2026-12-17.json'
    records = json.loads(evidence.read_text(encoding='utf8'))['verifiedRecords'] if evidence.exists() else {}
    base = 'https://iffr.com/en/iffr/2027/films/'
    def get(url, limit):
        with urlopen(Request(url, headers={'User-Agent': ua}), timeout=8) as r:
            if urlsplit(r.url).netloc not in ('iffr.com', 'www.iffr.com'):
                raise ValueError('Unexpected image or page host')
            return r.read(limit)

    def find(f):
        fid = f['id']
        slug = re.sub(r'[^\w]+', '-', f['en'].lower().replace('’', '').replace("'", '')).strip('-')
        page = records.get(fid, {}).get('sources', [base + slug])[0]
        if not page.startswith(base) or not re.fullmatch(r'iffr27-[a-z0-9-]+', fid):
            return None
        try:
            for guess in dict.fromkeys([page, base + fid[7:]]):
                try:
                    image = candidate(f, get(quote(guess, safe=':/%'), 2000000).decode('utf8'))
                    if image:
                        return image
                except OSError:
                    continue
            return None
        except Exception as exc:
            print(f'{fid} IFFR page: {exc}')
            return None

    with ThreadPoolExecutor(max_workers=4) as pool:
        urls = list(pool.map(find, films))
        def download(pair):
            f, url = pair
            if not url or urls.count(url) != 1:
                return 0
            rel = 'posters/' + f['id'] + '-still.jpg'
            try:
                save(get(quote(url, safe=':/%?&='), 16000000), root / rel)
                f.update(poster=rel, posterLabel='影展配图')
                print(f'{rel} <- {url}')
                return 1
            except Exception as exc:
                print(f'{rel}: {exc}')
                return 0
        count = sum(pool.map(download, zip(films, urls)))
    if count:
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    print(f'IFFR artwork: {count}/{len(films)}')
