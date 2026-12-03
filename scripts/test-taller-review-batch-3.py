"""Check the third batch and match all records to the live Taller index."""
import json
from collections import Counter
from pathlib import Path
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
candidates=json.loads((ROOT/"editor-art-review-candidates-batch-3.json").read_text())["assets"]
prior=json.loads((ROOT/"editor-art-review-assets.json").read_text())["assets"]
episodes={ep["episodeNumber"]:ep for ep in json.loads((ROOT/"episodes.json").read_text())["episodes"]
          if ep["status"]=="published" and ep["source"]["kind"]=="notion-archive"}
keys={asset["id"] for asset in candidates}
assert len(keys)==len(candidates)
index={asset["id"]: asset for asset in prior}
assert all(all(index[asset["id"]][k]==v for k,v in asset.items() if k not in ("reviewOnly","draftUsable","canonicalStatus")) for asset in candidates)
assert Counter(asset.get("partKey","whole-"+asset["category"]) for asset in candidates)==dict(
    eyes=1,mouth=1,**{"whole-character":7,"whole-object":10})
for asset in candidates:
    assert asset["reviewOnly"] and asset["draftUsable"] and not asset.get("generated") and not asset.get("approvedCutout")
    assert asset["canonicalStatus"]=="unapproved" and asset["originKind"]=="episode-crop"
    assert asset["episodeNumber"] not in (103,104,105)
    entry=episodes[asset["episodeNumber"]]
    panel=next(p for p in entry["panels"] if p["order"]==asset["panelOrder"])
    assert asset["source"]==panel.get("sourceSrc",panel["src"])
    assert asset["category"]!="character" or asset["characterId"] in ("mando","mandy","morita")
    if asset.get("partKey"):
        assert "pose" not in asset["tags"] and asset["variantName"]
    assert len(asset["aliases"])>4
    dest=ROOT/asset["src"]
    assert dest.is_relative_to(ROOT/"assets/taller-revision") and dest.suffix==".webp"
    image=Image.open(dest).convert("RGBA")
    assert image.size==(asset["width"],asset["height"])
    a=image.getchannel("A")
    assert a.getextrema()==(0,255)
    assert all(a.getpixel(point)==0 for point in [(0,0),(0,image.height-1),(image.width-1,0),(image.width-1,image.height-1)])
assert sum((ROOT/asset["src"]).stat().st_size for asset in candidates)<2_500_000
print(f"PASS: {len(candidates)} review assets, exact original sources, isolation metadata and transparent gutters.")
