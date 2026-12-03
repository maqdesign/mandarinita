"""Check review manifests, provenance, immutable original references and alpha."""
from collections import Counter
from pathlib import Path
import json
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
catalog = json.loads((ROOT / 'editor-art-catalog.json').read_text())
manifest = json.loads((ROOT / catalog['reviewCutoutManifest']).read_text())
archive = json.loads((ROOT / 'episodes.json').read_text())
published = {item['episodeNumber']: item for item in archive['episodes'] if item['status'] == 'published'}
published_sources = {panel.get('sourceSrc',panel['src']) for episode in published.values() for panel in episode['panels']}
records = manifest['assets']
originals = [asset for asset in records if not asset.get('generated')]
assert manifest['schemaVersion'] == 1
assert catalog['publishedArchiveAudit']['numberedEpisodes'] == 105
assert len({asset['id'] for asset in records}) == len(records)
assert len({asset['src'] for asset in records}) == len(records)
kinds = Counter('part' if asset.get('partKey') else asset['category'] for asset in originals)
assert len(originals) >= 22, kinds
assert all(kinds[k] >= n for k,n in {'character':4,'part':5,'object':12,'background':1}.items()),kinds
assert not any(r.get('generated') or r.get('episodeNumber') in (103,104,105) for r in records), 'Keep unapproved generated or uncertain sources out of the library'
script = (ROOT/'editor.js').read_text()
inline = json.loads(script.split('  const reviewAssets = ',1)[1].split(';\n',1)[0])
assert inline == [{k:v for k,v in row.items() if k not in ('recipe','canonicalStatus')} for row in records], 'Synchronize editor and manifest'
characters = {'mando','aguacatelo','mandy','morita','greg','limon-agrio','sra-pera','champi-ñon','los-cherrys','don-guineo','don-pepino','don-manzanillo','sandy','superfreso'}
part_keys = {'body','expression','eyes','mouth','arm','leg','leaf','accessory'}
for record in records:
    assert record['reviewOnly'] and record['draftUsable'] and record['canonicalStatus'] == 'unapproved'
    assert not record.get('approvedCutout')
    if record.get('generated'):
        assert record['originKind'] == 'ai-proposal' and record['reviewKind'] == 'ai-prop'
        assert record['category'] == 'object'
        assert not any(key in record for key in ('source','episodeNumber','panelOrder','characterId','partKey')),record
        if record.get('styleReference'):
            assert record['styleReference'] in published_sources,record
        assert any('IA' in record.get(key,'') for key in ('name','note')),record
    else:
        assert record['originKind'] == 'episode-crop'
        episode = published[record['episodeNumber']]
        source = next(item for item in episode['panels'] if item['order'] == record['panelOrder'])
        assert source.get('sourceSrc', source['src']) == record['source']
    if record['category']=='character':
        assert record['characterId'] in characters and record['variantName']
        if record.get('partKey'):
            assert record['partKey'] in part_keys and 'pose' not in record['tags']
    src = ROOT/record['src']
    assert src.is_relative_to(ROOT/'assets/taller-revision') and src.suffix == '.webp'
    asset = Image.open(src)
    assert asset.size == (record['width'], record['height'])
    assert isinstance(record['aliases'],list) and len(record['aliases']) > 2 and record['tags']
    if record['category'] == 'background':
        assert 'A' not in asset.getbands()
    else:
        assert asset.getchannel('A').getextrema() == (0, 255)
        assert asset.getpixel((0, 0))[-1] == 0
print(f'PASS: {len(originals)} original review assets; {len(records)-len(originals)} distinct AI proposals.')
