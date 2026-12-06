"""Optional Tencent COS poster mirror/offload for the Pages build only."""
import concurrent.futures
import hashlib
import json
import mimetypes
import os
import pathlib
import re
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = 'https://sparrowcinema.org'
IMAGE = {'.jpg', '.jpeg', '.png', '.webp'}
BUCKET_RE = re.compile(r'^[a-z0-9-]+-[0-9]+$')
REGION_RE = re.compile(r'^[a-z0-9-]+$')

def origin(bucket, region):
    if not BUCKET_RE.fullmatch(bucket) or not REGION_RE.fullmatch(region):
        raise ValueError('COS_BUCKET must include APPID; COS_REGION must be a COS region')
    return f'https://{bucket}.cos.{region}.myqcloud.com/'

def assets(root):
    return {p.relative_to(root).as_posix(): p for p in sorted((root/'posters').rglob('*'))
            if p.is_file() and not p.is_symlink() and p.suffix.lower() in IMAGE}

def public_url(base, key):
    return base + urllib.parse.quote(key, safe='/')

def source_key(value):
    if not isinstance(value, str):
        return None
    for base in ('https://sparrowcinema.org/', 'https://sparrowcinema.github.io/SparrowTribe/'):
        if value.startswith(base):
            value = value[len(base):]
            break
    p = urllib.parse.urlsplit(value)
    if p.scheme or p.netloc or not p.path.startswith('posters/'):
        return None
    key = urllib.parse.unquote(p.path)
    if '..' in pathlib.PurePosixPath(key).parts:
        return None
    return key

def rewrite(value, selected, base):
    if isinstance(value, str):
        k = source_key(value)
        if k in selected:
            p = urllib.parse.urlsplit(value)
            return public_url(base, k) + (('?' + p.query) if p.query else '') + (('#' + p.fragment) if p.fragment else '')
        return value
    if isinstance(value, list):
        return [rewrite(x, selected, base) for x in value]
    if isinstance(value, dict):
        return {k: rewrite(v, selected, base) for k, v in value.items()}
    return value

def keep_keys(keys, legacy):
    # Keep older original URLs AND their generated derivatives, including future thumbnail sizes.
    stems = {pathlib.PurePosixPath(k).stem for k in legacy if k.startswith('posters/')}
    return {k for k in keys if k in legacy or pathlib.PurePosixPath(k).stem in stems}

def sha_file(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def sync_one(client, error_type, bucket, key, p):
    sha = sha_file(p)
    def existing():
        try:
            return {str(k).lower():v for k,v in client.head_object(Bucket=bucket, Key=key).items()}
        except error_type as e:
            if str(e.get_status_code()) == '404':
                return {}
            raise
    h = existing()
    if h.get('x-cos-meta-sha256') != sha or int(h.get('content-length', -1)) != p.stat().st_size:
        with p.open('rb') as f:
            client.put_object(Bucket=bucket, Key=key, Body=f, StorageClass='STANDARD',
                ContentType=mimetypes.guess_type(key)[0] or 'application/octet-stream',
                CacheControl='public,max-age=86400', Metadata={'x-cos-meta-sha256': sha})
        h = existing()
    if h.get('x-cos-meta-sha256') != sha or int(h.get('content-length', -1)) != p.stat().st_size:
        raise RuntimeError(f'COS integrity verification failed: {key}')
    return {'key':key, 'sha256':sha, 'size':p.stat().st_size}

def verify_public(base, item):
    # Anonymous read + canvas-safe CORS; never use credentials on a public request.
    req = urllib.request.Request(public_url(base, item['key']), method='HEAD', headers={'Origin':SITE})
    with urllib.request.urlopen(req, timeout=15) as r:
        if r.status != 200 or int(r.headers.get('Content-Length','-1')) != item['size']:
            raise RuntimeError('Public COS object size mismatch: '+item['key'])
        if r.headers.get('Access-Control-Allow-Origin') not in (SITE, '*'):
            raise RuntimeError('COS CORS not configured: '+item['key'])

def read_legacy(root):
    p = root/'data/cos-legacy.json'
    if not p.is_file():
        raise RuntimeError('Offload requires data/cos-legacy.json captured from the last site-only deployment')
    keys = json.loads(p.read_text(encoding='utf-8'))
    if not isinstance(keys,list) or not keys or any(not isinstance(k,str) or not k.startswith('posters/') or '..' in pathlib.PurePosixPath(k).parts for k in keys):
        raise RuntimeError('Invalid legacy keep list')
    return set(keys)

def apply_offload(root, files, selected, base):
    # Scope only to the deployed public metadata. User archives and Git source are never touched.
    # Check all transformed files before pruning any generated poster.
    targets = list((root/'data/programmes').glob('*.json'))+[root/'data/i18n/en.json']
    changes = []
    for p in targets:
        if p.is_file():
            d=json.loads(p.read_text(encoding='utf-8'))
            x=rewrite(d,selected,base)
            if x!=d:
                changes.append((p,json.dumps(x,ensure_ascii=False,separators=(',',':'))))
    for p, value in changes:
        p.write_text(value,encoding='utf-8')
    for key in selected:
        files[key].unlink()

def main():
    mode=os.environ.get('COS_POSTER_MODE','off')
    if mode in ('','off'):
        print('COS poster integration disabled; current site remains unchanged')
        return
    if mode not in ('mirror','offload'):
        raise ValueError('COS_POSTER_MODE must be off, mirror or offload')
    bucket=os.environ['COS_BUCKET'];region=os.environ['COS_REGION'];base=origin(bucket,region)
    files=assets(ROOT)
    if not files:
        raise RuntimeError('No poster assets found')
    if mode=='offload':
        if os.environ.get('COS_DOWNLOAD_DOMAIN_VERIFIED')!='true':
            raise RuntimeError('Verify mini-program downloadFile legal domain and native canvas first')
        legacy=read_legacy(ROOT)
        selected=set(files)-keep_keys(files,legacy)
    else:
        selected=set()
    from qcloud_cos import CosConfig, CosS3Client
    from qcloud_cos.cos_exception import CosServiceError
    client=CosS3Client(CosConfig(Region=region,SecretId=os.environ['COS_SECRET_ID'],
                               SecretKey=os.environ['COS_SECRET_KEY'],Scheme='https'))
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
        manifest=list(ex.map(lambda kv:sync_one(client,CosServiceError,bucket,*kv),files.items()))
    # Mirror probes representative objects; offload verifies every file that will leave Pages.
    probes=[x for x in manifest if x['key'] in selected] if mode=='offload' else manifest[:3]
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
        list(ex.map(lambda x:verify_public(base,x),probes))
    if mode=='offload':
        apply_offload(ROOT,files,selected,base)
    (ROOT/'data/cos-mirror-manifest.json').write_text(json.dumps({'base':base,'keys':sorted(files),'objects':manifest},ensure_ascii=False),encoding='utf-8')
    print(f'COS {mode}: {len(files)} verified objects, {len(selected)} omitted from Pages checkout, originals in Git unchanged')

if __name__=='__main__':
    main()
