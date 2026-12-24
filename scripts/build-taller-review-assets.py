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
    ("Mesa con dos cuencos", "object", "mesa-cuencos-59-4", 59, 4,
     ["mesa","mesita","comedor","plato","cuenco"], ["utilería", "mueble"],
     "Mesa con sus cuencos tal como se dibujó. No incluye a los personajes ni el suelo.",
     (239,510,709,778), (460,565), (9,68),
     [(242,580),(266,578),(250,536),(278,534),(279,519),(342,516),(352,534),(379,536),(374,562),(368,578),(573,578),(565,553),(569,543),(588,542),(592,527),(656,525),(675,542),(688,542),(686,560),(678,578),(706,580),(704,624),(699,773),(650,776),(647,628),(310,628),(309,774),(265,776),(261,626),(242,621)]),
    ("Escritorio volcado", "object", "escritorio-volcado-35-4", 35, 4,
     ["escritorio","mesa","mesita","mueble"], ["oficina","utilería","volcado"],
     "Se conserva la vista lateral visible. La silla, el crédito lateral y las sombras del suelo no forman parte del recorte.",
     (365,587,766,866), (480,595), (9,57),
     [(368,627),(510,614),(521,607),(753,588),(764,596),(763,711),(757,797),(747,813),(540,866),(370,853),(373,824),(407,814),(515,819),(516,665),(369,667)]),
    ("Auto con Mando al volante", "object", "auto-mando-100-3", 100, 3,
     ["auto","carro","automóvil","coche","vehículo","transporte","mando"], ["utilería", "carro en marcha"],
     "Auto original con Mando dentro y su sombra dibujada. No es un auto vacío; se separaron las letras y la nube de polvo.",
     (407,439,756,729), (713,459), (9,50),
     [(405,627),(438,594),(446,581),(455,535),(468,500),(489,471),(509,456),(534,445),(559,440),(594,440),(646,453),(679,477),(717,528),(738,550),(742,595),(731,612),(753,616),(756,648),(742,683),(664,708),(573,728),(491,724),(409,705),(416,671)]),
    ("Mando · en silla plegable", "character", "mando-silla-22-7", 22, 7,
     ["mando","mandarino","silla","silla azul","silla plegable","sentado"], ["pose", "cocina"],
     "Pose sentada con la silla azul y el vaso del dibujo original, unidos a la escena del personaje. No es una silla vacía.",
     (43,266,548,928), (525,407), (12,68),
     [(42,790),(84,786),(68,655),(60,519),(108,518),(144,467),(211,427),(299,410),(248,387),(164,335),(139,275),(190,275),(319,264),(367,282),(366,370),(346,408),(425,442),(457,480),(476,451),(493,450),(494,475),(541,474),(547,504),(535,532),(503,567),(533,585),(528,613),(502,665),(451,719),(445,760),(422,780),(412,818),(375,840),(372,875),(310,882),(189,858),(150,857),(142,919),(101,927),(64,918)]),
    ("Aguacatelo · brazo sujetando", "character", "aguacatelo-brazo-sujeta-80-2", 80, 2,
     ["aguacatelo","aguacate","brazo","extremidad","mano","sujetar"], ["pieza", "brazo"],
     "Brazo derecho del encuadre, ya dibujado separado del cuerpo. Se conserva la forma visible, no se dibujó la unión oculta.",
     (554,195,809,487), (791,211), (15,60),
     [(555,221),(571,199),(603,196),(633,209),(635,243),(667,255),(702,275),(735,302),(764,339),(788,375),(806,421),(804,450),(793,473),(743,484),(702,484),(685,468),(690,420),(683,377),(667,350),(640,321),(610,296),(591,273),(575,264),(560,248)]),
    ("Aguacatelo · brazo en pinza", "character", "aguacatelo-brazo-pinza-80-2", 80, 2,
     ["aguacatelo","aguacate","brazo","extremidad","mano","pinza"], ["pieza", "brazo"],
     "Brazo izquierdo del encuadre, aislado del cuerpo en el dibujo. Se ha dejado fuera el cierre de la funda.",
     (139,176,389,489), (156,185), (15,60),
     [(139,463),(146,414),(161,366),(185,329),(218,296),(256,272),(240,262),(229,248),(228,218),(247,213),(268,233),(268,198),(282,178),(312,178),(320,201),(315,211),(338,207),(364,211),(382,221),(387,238),(383,249),(365,254),(374,272),(383,290),(381,311),(365,326),(340,334),(315,326),(295,319),(276,348),(255,392),(241,430),(238,465),(247,485),(142,489)]),
    ("Mando · hoja angulosa", "character", "mando-hoja-angular-92-2", 92, 2,
     ["mando","mandarino","hoja","hojita"], ["pieza", "hoja"],
     "Hoja del diseño angular, dibujada separada del cuerpo en este panel. Recorte directo sin prolongar la unión.",
     (198,429,343,530), (210,437), (9,48),
     [(198,467),(233,447),(286,431),(342,434),(342,473),(337,489),(316,527),(258,528),(254,494),(198,491)]),
    ("Mando · bigote del gesto de duda", "character", "mando-bigote-82-3", 82, 3,
     ["mando","mandarino","bigote","expresión","cara"], ["pieza", "rasgos"],
     "Rasgo aislado de la cara. Solo contiene el bigote original, no la boca ni una expresión completa.",
     (509,693,722,800), (777,685), (9,52),
     [(508,734),(526,730),(552,706),(573,695),(595,696),(612,708),(631,696),(649,701),(669,712),(680,742),(691,756),(721,755),(720,775),(694,786),(656,797),(613,787),(590,775),(574,783),(547,795),(519,775),(507,753)]),
    ("Mando · ojos mirando al lado", "character", "mando-ojos-mirada-lateral-92-2", 92, 2,
     ["mando","mandarino","ojos","mirada","expresión","cara"], ["pieza", "rasgos"],
     "Solo los dos trazos originales de los ojos sobre piel naranja. Se conservó su color; no incluye cejas ni rostro completo.",
     (383,514,466,588), (424,552), (6,60), None),

]

PARTS_AND_VARIANTS = {
    "mando-espaldas-71-1": {"characterId": "mando", "variantName": "Sentado de espaldas"},
    "aguacatelo-funda-pan-80-1": {"characterId": "aguacatelo", "variantName": "Con una funda de pan"},
    "mando-silla-22-7": {"characterId": "mando", "variantName": "En silla plegable"},
    "aguacatelo-brazo-sujeta-80-2": {"characterId": "aguacatelo", "partKey": "arm", "partSide": "right", "variantName": "Brazo sujetando"},
    "aguacatelo-brazo-pinza-80-2": {"characterId": "aguacatelo", "partKey": "arm", "partSide": "left", "variantName": "Brazo en pinza"},
    "mando-hoja-angular-92-2": {"characterId": "mando", "partKey": "leaf", "variantName": "Hoja angulosa"},
    "mando-bigote-82-3": {"characterId": "mando", "partKey": "accessory", "variantName": "Bigote · gesto de duda"},
    "mando-ojos-mirada-lateral-92-2": {"characterId": "mando", "partKey": "eyes", "variantName": "Ojos mirando al lado"},
}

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
    if slug == "mando-ojos-mirada-lateral-92-2":
        region = Image.new("L", dst.size, 0)
        marks = ImageDraw.Draw(region)
        for bounds in [(392,527,413,586),(438,517,464,564)]:
            a, b = point(bounds[:2])
            c, d = point(bounds[2:])
            marks.rectangle((a-left,b-top,c-left,d-top),fill=255)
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
    elif slug == "auto-mando-100-3":
        # White paint inside the open-line hood has the same RGB as the page.
        # Mark the visible shell interior as foreground to keep its original
        # pixels; don't draw the missing shell or recolor existing pixels.
        hull = Image.new("L", dst.size)
        ImageDraw.Draw(hull).polygon([
            (x-left,y-top) for x,y in map(point, [(414,630),(438,609),(451,597),(458,584),
             (493,571),(527,553),(553,536),(576,530),(593,540),(609,550),(633,556),(654,553),
             (672,550),(690,547),(708,539),(722,548),(733,562),(736,583),(730,599),(715,607),
             (704,604),(692,582),(678,589),(656,612),(637,629),(618,636),(613,613),(597,604),
             (574,618),(559,640),(549,654),(523,654),(494,657),(465,659),(439,656),(420,650)])
        ], fill=255)
        alpha = np.maximum(alpha, np.asarray(hull))
    elif slug == "mando-silla-22-7":
        rgb = data[:, :, :3].astype(np.float32)
        lower = np.arange(top,bottom)[:,None] >= point((0,773))[1]
        behind_chair = np.arange(left,right)[None,:] > point((153,0))[0]
        # Reduce blue-tinted ground around the neutral chair supports while
        # keeping the cyan drinking glass as drawn.
        blue = rgb[...,2]-rgb[...,0]
        keep = np.clip((35-blue)/29,0,1)
        trim = lower & behind_chair
        alpha[trim] *= keep[trim]
    elif slug == "escritorio-volcado-35-4":
        # The original desk is brown, with neutral dark outline.
        # Knock out the remaining blue ground in the edge feather.
        rgb = data[:, :, :3].astype(np.float32)
        alpha *= np.clip((29-(rgb[...,2]-rgb[...,0]))/27,0,1)
    elif slug == "mando-hoja-angular-92-2":
        rgb = data[:, :, :3].astype(np.float32)
        alpha *= np.clip((48-(rgb[...,0]-rgb[...,1]))/20,0,1)
    elif slug in ("mando-bigote-82-3", "mando-ojos-mirada-lateral-92-2"):
        rgb = data[:, :, :3].astype(np.float32)
        # Preserve the exact dark mark, suppressing orange skin and paper.
        luminance = rgb[...,0]*.2126+rgb[...,1]*.7152+rgb[...,2]*.0722
        saturation = rgb.max(axis=2)-rgb.min(axis=2)
        alpha = np.minimum(alpha, np.clip((145-luminance)/45,0,1)*np.clip((83-saturation)/41,0,1)*255)
        if slug == "mando-ojos-mirada-lateral-92-2":
            eye_regions, _ = label((alpha > 0) & permitted, structure=np.ones((3,3)))
            sizes = np.bincount(eye_regions.ravel())
            largest = np.argsort(sizes[1:])[-2:] + 1
            alpha[~np.isin(eye_regions,largest)] = 0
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
                      "recipe":"scripts/build-taller-review-assets.py",
                      "originKind":"episode-crop", **PARTS_AND_VARIANTS.get(slug,{})})
    target=args.output_root/"editor-art-review-assets.json"
    # AI studies have explicit separate provenance; never turn them into episode
    # crops or erase them when regenerating the original-pixel recipe.
    existing = target if target.exists() else ROOT/"editor-art-review-assets.json"
    if existing.exists():
        index.extend(entry for entry in json.loads(existing.read_text())["assets"]
                     if entry.get("originKind") == "ai-proposal" and entry.get("generated") is True)
    target.write_text(json.dumps({"schemaVersion":1,"assets":index},ensure_ascii=False,indent=2)+"\n")
    print(f"Generated {len(index)} review items.")

if __name__ == "__main__":
    main()
