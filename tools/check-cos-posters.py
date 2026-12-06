import importlib.util
import json
import pathlib
import tempfile
spec=importlib.util.spec_from_file_location('cos_posters',pathlib.Path(__file__).with_name('cos-posters.py'))
c=importlib.util.module_from_spec(spec);spec.loader.exec_module(c)
base=c.origin('sparrow-posters-1250000000','ap-shanghai')
assert base=='https://sparrow-posters-1250000000.cos.ap-shanghai.myqcloud.com/'
with tempfile.TemporaryDirectory() as n:
    root=pathlib.Path(n)
    for key in ['posters/old.jpg','posters/w360/old.webp','posters/new.jpg','posters/w360/new.jpg','posters/w720/new.webp']:
        p=root/key;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b'image')
    files=c.assets(root)
    selected=set(files)-c.keep_keys(files,{'posters/old.jpg'})
    assert selected=={'posters/new.jpg','posters/w360/new.jpg','posters/w720/new.webp'}
    p=root/'data/programmes/p.json';p.parent.mkdir(parents=True)
    v={'films':[{'id':'unchanged','poster':'posters/new.jpg','stills':[{'url':'https://sparrowcinema.org/posters/new.jpg?v=1'},{'url':'posters/old.jpg'}]}],'shows':[['1/1','12:00','unchanged','v','h']]}
    p.write_text(json.dumps(v))
    assert c.source_key('https://not-our-site.example/posters/new.jpg') is None
    c.apply_offload(root,files,selected,base)
    out=json.loads(p.read_text())
    assert out['films'][0]['poster']==base+'posters/new.jpg'
    assert out['films'][0]['stills'][0]['url']==base+'posters/new.jpg?v=1'
    assert out['films'][0]['stills'][1]['url']=='posters/old.jpg'
    assert out['shows']==v['shows'] and out['films'][0]['id']=='unchanged'
    assert (root/'posters/old.jpg').exists() and (root/'posters/w360/old.webp').exists()
    assert not (root/'posters/new.jpg').exists()
print('PASS COS mirror/offload path mapping, temporary checkout pruning and legacy preservation')
