#!/usr/bin/env python3
"""Rebuild non-canonical review crops from unchanged Mandarinita source art.

Requires Pillow, NumPy and SciPy. No inpainting, drawing, external images, or
automatic identity tagging. Crop/mask points are on a normalized 1000-square.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import label

ROOT = Path(__file__).resolve().parents[1]
RECIPES = [
    ("Mando · sentado de espaldas", "character", "mando-espaldas-71-1", 71, 1,
     ["mando", "mandarino", "espaldas", "sentado"], ["pose", "baño"],
     "La vista trasera conserva el asiento, integrado en el dibujo. No son partes separadas.",
     (282, 258, 701, 849), (4, 6), (10, 72),
     [(285,562),(385,449),(423,372),(420,279),(490,259),(605,260),(676,283),(701,560),(701,756),(597,775),(593,818),(572,820),(560,832),(562,841),(556,845),(545,844),(540,839),(540,827),(544,820),(422,820),(421,835),(422,842),(410,846),(401,844),(398,839),(398,832),(394,821),(381,817),(377,802),(373,775),(287,754)]),
    ("Aguacatelo · con una funda de pan", "character", "aguacatelo-funda-pan-80-1", 80, 1,
     ["aguacatelo", "aguacate", "pan", "funda"], ["pose", "de pie", "sosteniendo", "expresión"],
     "La funda está unida a la mano en el original. La pose se conserva completa.",
     (185,132,842,891), (825,165), (8,65),
     [(184,534),(334,528),(357,440),(445,423),(462,140),(670,127),(741,175),(840,398),(845,726),(806,797),(650,809),(651,840),(657,851),(668,858),(666,874),(650,881),(615,884),(600,879),(596,872),(602,864),(614,856),(632,852),(627,831),(629,789),(530,791),(529,833),(534,851),(541,861),(538,872),(529,879),(504,882),(483,877),(477,872),(482,865),(492,857),(509,849),(502,827),(508,775),(428,731),(345,713),(347,825),(297,879),(195,877),(192,807),(201,727),(243,682),(233,605)]),
    ("Regalo con lazo", "object", "regalo-lazo-22-5", 22, 5,
     ["regalo","lazo","caja","envoltorio"], ["utilería", "sorpresa"],
     "El regalo sale de la tarjeta intermedia del especial; se excluyó el título y la línea del suelo fuera de la caja.",
     (248,208,791,802), (790,215), (10,60),
     [(249,542),(349,425),(251,424),(254,345),(299,332),(343,344),(340,272),(380,208),(493,208),(510,272),(562,230),(666,231),(687,331),(766,329),(791,414),(650,457),(739,531),(689,801),(310,801),(248,557)]),
    ("Cucaracha en vuelo", "object", "cucaracha-vuelo-35-4", 35, 4,
     ["cucaracha","insecto","bicho","vuelo"], ["utilería", "alas", "volando"],
     "El insecto y las líneas de las alas son del original. Se excluyó la onomatopeya y la trayectoria.",
     (251,145,437,265), (255,150), (6,50), None),
    ("Sol dibujado", "object", "sol-30-2", 30, 2,
     ["sol","día","verano","clima"], ["utilería", "cielo"],
     "Sol original con sus rayos, sin escena ni texto.",
     (433,14,749,300), (440,28), (6,68),
     [(433,14),(749,14),(749,270),(631,276),(622,300),(584,300),(580,266),(473,273),(433,247)]),
    ("Cielo turquesa con nube", "background", "cielo-turquesa-nube-30-2", 30, 2,
     ["cielo","fondo","nube","turquesa"], ["fondo", "exterior", "día"],
     "Franja original de cielo sin personajes, texto ni marcas. No se amplió ni reconstruyó el paisaje.",
     (24,10,439,274), None, None, None),
]

def cutout(image, crop, sample, threshold, polygon, slug):
    w, h = image.size
    point = lambda xy: (round(xy[0] * w / 1000), round(xy[1] * h / 1000))
    left, top = point(crop[:2])
    right, bottom = point(crop[2:])
    dst = image.crop((left, top, right, bottom))
    if sample is None:
        dst.thumbnail((720, 720), Image.Resampling.LANCZOS)
        return dst
    # Keep distant colors opaque. Threshold removes only an edge-connected
    # stretch of the background; highlights inside the original drawing survive.
    sx, sy = point(sample)
    bs = np.asarray(image.crop((max(0,sx-3),max(0,sy-3),sx+4,sy+4)), dtype=np.float32)
    bg = np.median(bs[:, :, :3].reshape(-1, 3), axis=0)
    data = np.asarray(dst.convert("RGBA")).copy()
    diff = np.max(np.abs(data[:, :, :3].astype(np.float32)-bg), axis=2)
    region = Image.new("L", (right-left, bottom-top), 255 if not polygon else 0)
    if polygon:
        ImageDraw.Draw(region).polygon([(x-left,y-top) for x,y in map(point,polygon)],fill=255)
    permitted = np.asarray(region) != 0
    labels, _ = label((diff < threshold[1]) | ~permitted, structure=np.ones((3,3)))
    border = np.unique(np.r_[labels[0],labels[-1],labels[:,0],labels[:,-1]])
    connected = np.isin(labels, border[border != 0])
    alpha = np.ones(diff.shape, dtype=np.float32) * 255
    alpha[connected] = (np.clip((diff[connected]-threshold[0])/(threshold[1]-threshold[0]), 0, 1) * 255)
    if slug == "cucaracha-vuelo-35-4":
        # These enclosed blue slivers are holes between the transparent strokes
        # of the wings, not painted blue: they match the original sky.
        alpha = np.minimum(alpha, np.clip((diff-threshold[0])/(threshold[1]-threshold[0]), 0, 1) * 255)
    elif slug == "sol-30-2":
        # A detached speck in the sky is not part of the sun or its rays.
        marks, _ = label(alpha * permitted > 0, structure=np.ones((3,3)))
        sizes = np.bincount(marks.ravel())
        alpha[sizes[marks] < (w*h/10000)] = 0
    alpha[~permitted] = 0
    data[:,:,3] = alpha.astype(np.uint8)
    result = Image.fromarray(data)
    result = result.crop(result.getbbox())
    result.thumbnail((720, 720), Image.Resampling.LANCZOS)
    # Retain a transparent gutter on every edge, including pieces close to a crop bound.
    padded = Image.new("RGBA",(result.width+8,result.height+8))
    padded.paste(result,(4,4))
    return padded

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-root",type=Path,default=ROOT)
    parser.add_argument("--output-root",type=Path,default=ROOT)
    args = parser.parse_args()
    catalog = json.loads((ROOT/"episodes.json").read_text())
    published = {e["episodeNumber"]: e for e in catalog["episodes"] if e["status"] == "published"}
    index = []
    for name, kind, slug, ep, order, aliases, tags, note, crop, sample, threshold, polygon in RECIPES:
        entry = published[ep]
        panel = next(p for p in entry["panels"] if p["order"]==order)
        source=panel.get("sourceSrc",panel["src"])
        src=f"assets/taller-revision/{slug}.webp"
        destination=args.output_root/src
        destination.parent.mkdir(parents=True,exist_ok=True)
        original=Image.open(args.source_root/source).convert("RGB")
        result=cutout(original,crop,sample,threshold,polygon,slug)
        result.save(destination,lossless=True,method=6)
        index.append({"id":slug,"name":f"{name} · {ep}.{order}","category":kind,
                      "aliases":aliases+[f"episodio {ep}",f"{ep}.{order}"],"tags":tags,
                      "src":src,"source":source,"episodeNumber":ep,"panelOrder":order,
                      "width":result.width,"height":result.height,"note":note,
                      "reviewKind":{"character":"character-cutout","object":"object-cutout","background":"background-extract"}[kind],
                      "reviewOnly":True,"draftUsable":True, "canonicalStatus":"unapproved",
                      "recipe":"scripts/build-taller-review-assets.py"})
    target=args.output_root/"editor-art-review-assets.json"
    target.write_text(json.dumps({"schemaVersion":1,"assets":index},ensure_ascii=False,indent=2)+"\n")
    print(f"Generated {len(index)} review items.")

if __name__ == "__main__":
    main()
