"""Assert that the local review manifest is complete and that the assets remain non-canonical."""
from pathlib import Path
import json
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
catalog = json.loads((ROOT / 'editor-art-catalog.json').read_text())
manifest = json.loads((ROOT / catalog['reviewCutoutManifest']).read_text())
script = (ROOT / 'editor.js').read_text()
records = json.loads(script.split('  const reviewAssets = ', 1)[1].split(';\n', 1)[0])
archive = json.loads((ROOT / 'episodes.json').read_text())
published = {item['episodeNumber']: item for item in archive['episodes'] if item['status'] == 'published'}
assert catalog['publishedArchiveAudit']['numberedEpisodes'] == 105
assert len(records) == len(manifest['assets']) == 6
assert len({asset['id'] for asset in records}) == 6
for record, original in zip(records, manifest['assets']):
    assert record == {k: v for k, v in original.items() if k not in ('recipe','canonicalStatus')}
    assert record['reviewOnly'] and record['draftUsable'] and original['canonicalStatus'] == 'unapproved'
    assert not record.get('approvedCutout')
    episode = published[record['episodeNumber']]
    source = next(item for item in episode['panels'] if item['order'] == record['panelOrder'])
    assert source.get('sourceSrc', source['src']) == record['source']
    asset = Image.open(ROOT / record['src'])
    assert asset.size == (record['width'], record['height'])
    assert len(record['aliases']) > 2 and record['tags']
    if record['category'] == 'background':
        assert 'A' not in asset.getbands()
    else:
        assert asset.getchannel('A').getextrema() == (0, 255)
        assert asset.getpixel((0, 0))[-1] == 0
print('PASS: six review assets, canonical sources, alpha and editor data are consistent.')
