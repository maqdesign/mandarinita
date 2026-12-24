#!/usr/bin/env python3
"""Extract visible original drawing pixels only, without reconstruction.

Each recipe declares a panel, a normalized crop window, and a color/outline
mask. Drawing pixels stay unchanged except for uniform downsampling to WebP.
Manually bounded keep paths preserve paint that has the same hue as the paper.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import label

ROOT = Path(__file__).resolve().parents[1]
# id, title, episode, panel, crop, backing sample, search phrases, optional entries
RECIPES = [
    ("mando-gesticulando-01-2", "Mando · gesticulando", 1, 2, (472,288,931,716), (811,240),
     ["mando","mandarino","manos","sonrisa","gesticulando"], {
        "characterId":"mando","variantName":"Gesticulando · trazo de 2019",
        "note":"Pose completa de 2019. Se excluyó la otra figura y la sombra integrada.",
        "dark_below":(644,124)}),
    ("mandy-disgustada-01-2", "Mandy · disgustada", 1, 2, (48,286,450,710), (391,292),
     ["mandy","mandarinita","disgustada","molesta","enojada","de pie"], {
        "characterId":"mandy","variantName":"Disgustada · trazo de 2019",
        "note":"Pose completa de 2019; solo la figura de Mandy.",
        "dark_below":(649,127)}),
    ("goma-suelta-14-3", "Goma suelta de vehículo", 14, 3, (201,695,312,773), (170,715),
     ["goma","llanta","neumático","rueda","carro","auto","vehículo"], {
        "note":"Goma en el suelo del panel original, sin la guagua ni la sombra.",
        "shape":[(201,742),(207,721),(224,704),(254,697),(284,697),(304,705),(309,717),(305,741),(294,754),(275,765),(243,771),(219,766),(205,757)]}),
    ("llave-cruz-14-3", "Llave de ruedas en cruz", 14, 3, (427,689,553,766), (553,720),
     ["llave","llave de cruz","vehículo","rueda","taller","carro"], {
       "note":"Herramienta original junto a la goma, sin reconstrucción.",
       "shape":[(427,742),(450,729),(469,720),(449,714),(442,701),(444,693),(457,688),(488,701),(503,708),(526,695),(551,689),(553,712),(526,722),(515,726),(547,741),(548,758),(520,758),(500,741),(468,749),(451,762),(430,757)]}),
    ("cesto-ropa-30-2", "Canasta de ropa", 30, 2, (397,628,611,816), (626,670),
     ["cesto","canasta","ropa","lavandería","casa","laundry"], {
       "note":"Canasta con ropa tal como aparece; no incluye el área de suelo amarilla.",
       "shape":[(401,722),(425,705),(438,687),(446,676),(462,667),(468,650),(487,637),(515,632),(544,634),(565,647),(581,669),(594,681),(610,701),(610,747),(587,759),(583,790),(555,809),(482,814),(452,804),(424,781),(416,753)]}),
    ("ventilador-pedestal-31-2", "Ventilador de pedestal", 31, 2, (15,420,143,779), (17,645),
     ["ventilador","abanico","calor","pedestal","casa"], {
       "note":"Conserva la silueta lateral y su base. Se excluyó el brazo ajeno y la sombra.",
       "shape":[(17,505),(43,453),(70,433),(95,432),(116,443),(130,496),(130,557),(134,582),(126,616),(110,658),(97,672),(101,711),(121,719),(140,736),(142,751),(119,771),(80,777),(43,773),(19,752),(18,734),(35,719),(63,711),(64,672),(42,645),(26,614),(19,575)]}),
    ("espejo-reflejo-33-1", "Espejo de pie con reflejo", 33, 1, (99,355,385,901), (81,456),
     ["espejo","espejo de pie","reflejo","cuarto","dormitorio","vestidor"], {
       "note":"Espejo con el reflejo naranja que ya aparece dibujado en el cristal. No es un espejo vacío.",
       "shape":[(116,368),(160,357),(259,355),(284,367),(303,445),(318,526),(340,562),(347,603),(334,631),(350,703),(358,759),(372,785),(382,798),(379,833),(364,855),(328,859),(300,835),(286,844),(263,839),(252,835),(248,883),(231,901),(201,901),(180,876),(176,858),(150,852),(138,880),(106,880),(100,850),(103,816),(147,806),(155,657),(130,635),(136,599),(140,569),(132,496),(119,421)],
       "keep":[(149,385),(266,383),(289,493),(316,625),(331,779),(233,793),(203,680),(177,562)]}),
    ("mandy-vestido-azul-33-1", "Mandy · con vestido azul en las manos", 33, 1, (376,275,860,858), (873,510),
     ["mandy","mandarinita","vestido","ropa","feliz","sonrisa"], {
       "characterId":"mandy","variantName":"Sosteniendo un vestido azul",
       "note":"Pose completa sosteniendo el vestido. La prenda no está separada de las manos.",
       "shape":[(371,736),(385,688),(383,599),(394,543),(432,503),(492,475),(558,457),(600,460),(612,436),(599,398),(604,359),(628,329),(670,320),(704,319),(742,319),(747,309),(735,284),(751,276),(781,293),(798,322),(808,356),(806,394),(790,421),(763,445),(729,461),(690,468),(715,471),(783,485),(824,520),(851,565),(857,623),(830,687),(781,745),(707,769),(698,807),(693,847),(670,857),(649,849),(628,835),(613,851),(587,851),(578,833),(543,830),(501,815),(455,827),(417,821),(387,808),(376,787)]}),
    ("ducha-cabezal-39-2", "Cabezal de ducha", 39, 2, (731,3,975,201), (723,75),
     ["ducha","regadera","baño","cabezal","agua","grifo"], {
       "note":"Cabezal y tramo visible de tubería; no incluye las gotas ni el texto de la escena.",
       "shape":[(729,118),(752,98),(797,67),(819,59),(848,33),(888,14),(922,4),(966,0),(978,9),(975,43),(950,48),(928,55),(887,77),(864,94),(872,118),(877,165),(866,186),(845,201),(805,194),(766,174),(735,150)]}),
    ("maceta-pedestal-55-4", "Maceta sobre pedestal", 55, 4, (539,548,735,862), (757,557),
     ["maceta","planta","vegetación","pedestal","decoración","mesa amarilla"], {
       "note":"La maceta y el pedestal amarillo se mantienen juntos, tal como aparecen en el fondo.",
       "shape":[(539,606),(553,593),(553,580),(566,565),(582,550),(601,551),(623,567),(634,587),(646,600),(649,625),(633,653),(615,663),(713,661),(733,665),(733,698),(724,711),(725,790),(731,849),(714,861),(570,860),(567,802),(561,707),(550,692),(555,667),(570,663),(551,646),(542,628)]}),
    ("telefono-mesita-58-4", "Teléfono sobre mesita", 58, 4, (25,638,224,848), (26,700),
     ["teléfono","telefono","teléfono fijo","mesita","mesa","mueble","sala"], {
       "note":"Teléfono rosa y mesa del episodio, sin los personajes de la escena.",
       "shape":[(28,688),(54,671),(79,649),(80,642),(168,641),(177,665),(202,686),(207,710),(192,715),(193,729),(219,732),(223,747),(216,766),(216,842),(184,848),(179,770),(74,766),(79,845),(40,847),(33,768),(27,762),(29,729),(67,726),(63,715),(49,719),(32,712)]}),
    ("dispensador-agua-71-4", "Dispensador de agua", 71, 4, (171,464,425,868), (169,648),
     ["agua","dispensador","botellón","garrafón","jarra","botella","cocina"], {
       "note":"Se conserva el bidón, la bomba y el pedestal dibujados juntos.",
       "shape":[(169,713),(216,708),(218,683),(224,656),(213,632),(226,607),(221,583),(226,560),(268,536),(261,525),(257,472),(273,463),(336,468),(353,461),(370,483),(373,496),(343,494),(327,511),(326,533),(354,547),(378,577),(369,604),(376,646),(374,665),(382,706),(406,709),(416,733),(424,862),(402,868),(196,867),(180,851)]}),
    ("mando-ojos-asustados-88-4", "Mando · mirada asustada", 88, 4, (270,321,513,434), (409,363),
     ["mando","ojos","mirada","asustado","sorpresa","expresión"], {
       "characterId":"mando","variantName":"Ojos asustados","partKey":"eyes",
       "note":"Dos ojos completos del dibujo, con contorno y blanco originales; no es un rostro completo.",
       "multi":[[(270,395),(282,372),(306,349),(330,344),(351,350),(363,376),(368,413),(343,428),(291,430),(271,413)],[(428,364),(432,345),(454,326),(481,321),(500,330),(509,346),(509,361),(512,380),(496,393),(466,404),(445,399),(431,384)]],
       "avoid_orange":True}),
    ("mando-aburrido-90-1", "Mando · gesto de tedio", 90, 1, (83,422,487,877), (144,411),
     ["mando","tedio","aburrido","fastidio","expresión","juernes"], {
       "characterId":"mando","variantName":"Gesto de tedio · silueta",
       "note":"Silueta expresiva de Mando tal como fue dibujada, sin extremidades en este original. No es un cuerpo neutro para rig.",
       "shape":[(90,466),(159,433),(212,422),(257,428),(288,444),(294,484),(288,520),(247,541),(305,545),(344,554),(370,569),(388,625),(409,634),(414,654),(448,672),(472,687),(487,707),(486,759),(469,807),(441,839),(390,860),(346,873),(277,877),(226,870),(180,852),(141,823),(116,784),(110,743),(116,670),(135,614),(172,566),(205,546),(173,543),(146,527),(149,497),(132,484)]}),
    ("cajas-pizza-92-2", "Dos cajas de pizza", 92, 2, (75,674,330,851), (66,730),
     ["pizza","caja","comida","restaurante","pedido"], {
       "note":"Dos cajas apiladas con el elemento dibujado sobre la tapa, sin el personaje de la escena.",
       "shape":[(80,732),(118,726),(102,696),(120,682),(163,675),(191,681),(188,719),(246,722),(294,731),(328,740),(330,795),(318,810),(273,827),(210,850),(106,829),(78,819)]}),
    ("mandy-boca-grito-102-1", "Mandy · boca de grito", 102, 1, (597,611,824,800), (819,765),
     ["mandy","mandarinita","boca","gesto","grito","expresión"], {
       "characterId":"mandy","variantName":"Boca abierta de grito","partKey":"mouth",
       "note":"Dientes, interior y lengua tal como aparecen en el gesto de Mandy. No se reconstruyó una cara.",
       "shape":[(598,685),(609,649),(632,629),(667,614),(725,613),(765,620),(796,636),(809,665),(821,705),(819,748),(805,777),(777,794),(746,799),(694,790),(661,777),(637,758),(616,729),(601,711)],
       "avoid_orange":True}),
    ("mando-con-sueno-24-4", "Mando · con sueño", 24, 4, (45,430,407,906), (429,628),
     ["mando","mandarino","sueño","cansado","bostezo","somnoliento"], {
       "characterId":"mando","variantName":"Con sueño",
       "note":"Pose original completa, separada de Mandy y del diálogo.",
       "dark_below":(842,113)}),
    ("mandy-traje-24-4", "Mandy · con traje", 24, 4, (530,427,923,881), (855,479),
     ["mandy","mandarinita","traje","ropa","vestido","elegante"], {
       "characterId":"mandy","variantName":"Con traje negro y rojo",
       "note":"Pose completa con el traje original. No se separó la ropa del cuerpo.",
       "dark_below":(818,115)}),
    ("morita-lengua-40-4", "Morita · sacando la lengua", 40, 4, (77,651,278,820), (50,673),
     ["morita","mora","mascota","lengua","de pie","asomando"], {
       "characterId":"morita","variantName":"De frente con la lengua afuera",
       "note":"Pose frontal de Morita, identificada en el atlas original del panel; se excluyeron letras y suelo.",
       "dark_below":(776,132)}),

]

def extract(image, box, sample, spec, slug):
    w,h=image.size
    xy=lambda p:(round(p[0]*w/1000),round(p[1]*h/1000))
    left,top=xy(box[:2]); right,bottom=xy(box[2:])
    region=image.crop((left,top,right,bottom)).convert("RGB")
    data=np.asarray(region)
    rgb=data.astype(np.float32)
    bx,by=xy(sample)
    key=np.median(np.asarray(image.crop((bx-3,by-3,bx+4,by+4))).reshape(-1,3),axis=0)
    diff=np.max(np.abs(rgb-key),axis=2)
    low,high=spec.get("threshold",(10,64))
    matte=Image.new("L",region.size,255)
    polygons=spec.get("multi") or ([spec["shape"]] if "shape" in spec else None)
    def paint(target,poly):
        ImageDraw.Draw(target).polygon([(x-left,y-top) for x,y in map(xy,poly)],fill=255)
    if polygons:
        matte=Image.new("L",region.size)
        for polygon in polygons: paint(matte,polygon)
    permitted=np.asarray(matte)>0
    edge,_=label((diff<high)|~permitted,structure=np.ones((3,3)))
    ids=np.unique(np.r_[edge[0],edge[-1],edge[:,0],edge[:,-1]])
    outside=np.isin(edge,ids[ids!=0])
    alpha=np.ones(diff.shape,dtype=np.float32)*255
    alpha[outside]=np.clip((diff[outside]-low)/(high-low),0,1)*255
    if "keep" in spec:
        interior=Image.new("L",region.size)
        paint(interior,spec["keep"])
        alpha=np.maximum(alpha,np.asarray(interior))
    if "dark_below" in spec:
        floor,threshold=spec["dark_below"]
        trim=np.arange(top,bottom)[:,None]>=xy((0,floor))[1]
        keep=np.clip((threshold-rgb.max(axis=2))/38,0,1)
        alpha*=np.where(trim,keep,1)
    r,g,b=rgb[...,0],rgb[...,1],rgb[...,2]
    ys=np.arange(top,bottom)[:,None]
    xs=np.arange(left,right)[None,:]
    if spec.get("avoid_orange"):
        # Orange substrate is not part of the inked face. Purple tongue, white
        # teeth and dark paint stay untouched.
        orange=(r>158)&(g>42)&(b<g-9)&(r>g+31)
        alpha[orange]=0
    if slug in ("goma-suelta-14-3","llave-cruz-14-3"):
        alpha*=np.clip((24-(b-r))/20,0,1)
        if slug=="llave-cruz-14-3":
            alpha*=np.clip((89-rgb.max(axis=2))/53,0,1)
    if slug=="cesto-ropa-30-2":
        gold=(r>154)&(g>100)&(b<g-37)
        alpha[gold&(ys>=xy((0,738))[1])]=0
    if slug=="ventilador-pedestal-31-2":
        gold=(r-b>39)&(r>81)
        alpha[gold&(ys>=xy((0,704))[1])]=0
    if slug=="espejo-reflejo-33-1":
        outside_glass=(b-r)>21
        alpha[outside_glass&(ys>=xy((0,795))[1])]=0
    if slug=="mandy-vestido-azul-33-1":
        backdrop=((b-r)>23)&((g-r)<34)
        alpha[backdrop&(ys>=xy((0,754))[1])]=0
    if slug=="ducha-cabezal-39-2":
        alpha*=np.clip((26-(g-np.maximum(r,b)))/23,0,1)
    if slug=="maceta-pedestal-55-4":
        alpha[((g-r)>16)&(b>r)&(ys>=xy((0,805))[1])]=0
    if slug=="telefono-mesita-58-4":
        alpha[((b-g)>14)&(b-r>14)]=0
    if slug=="dispensador-agua-71-4":
        alpha[((r-b)>35)&(g>72)&(ys>=xy((0,812))[1])]=0
    if slug=="mandy-traje-24-4":
        alpha[(xs<xy((560,0))[0])&(ys<xy((0,500))[1])]=0
    if slug=="morita-lengua-40-4":
        alpha[(xs<xy((115,0))[0])&(ys<xy((0,676))[1])]=0
        alpha[((r-b)>23)&(r>102)&(ys>=xy((0,754))[1])]=0
    alpha[~permitted]=0
    cut=Image.fromarray(np.dstack((data,alpha.astype(np.uint8))),'RGBA')
    bounds=cut.getbbox()
    if not bounds: raise ValueError("Empty cutout")
    cut=cut.crop(bounds)
    cut.thumbnail((620,620),Image.Resampling.LANCZOS)
    padded=Image.new("RGBA",(cut.width+8,cut.height+8))
    padded.paste(cut,(4,4))
    return padded

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--source-root",type=Path,default=ROOT)
    parser.add_argument("--output-root",type=Path,default=ROOT)
    args=parser.parse_args()
    episodes={entry["episodeNumber"]:entry for entry in json.loads((ROOT/"episodes.json").read_text())["episodes"]
              if entry["status"]=="published" and entry["episodeNumber"] and entry["episodeNumber"] not in (103,104,105)}
    output=[]
    for slug,name,episode,pos,box,sample,aliases,spec in RECIPES:
        p=next(p for p in episodes[episode]["panels"] if p["order"]==pos)
        source=p.get("sourceSrc",p["src"])
        original=Image.open(args.source_root/source).convert("RGB")
        asset=extract(original,box,sample,spec,slug)
        cat="character" if spec.get("characterId") else "object"
        tags=["pieza","rasgos"] if spec.get("partKey") else (["pose"] if cat=="character" else ["utilería"])
        src=f"assets/taller-revision/{slug}.webp"
        path=args.output_root/src
        path.parent.mkdir(parents=True,exist_ok=True)
        asset.save(path,lossless=True,method=6)
        output.append(dict(id=slug,name=f"{name} · {episode}.{pos}",category=cat,aliases=aliases+[f"episodio {episode}",f"{episode}.{pos}"],
            tags=tags,src=src,source=source,episodeNumber=episode,panelOrder=pos,width=asset.width,height=asset.height,
            note=spec["note"],reviewKind="character-cutout" if cat=="character" else "object-cutout",
            reviewOnly=True,draftUsable=True,canonicalStatus="unapproved",recipe="scripts/build-taller-review-batch-3.py",
            originKind="episode-crop",**{key:spec[key] for key in ("characterId","variantName","partKey") if key in spec}))
    (args.output_root/"editor-art-review-candidates-batch-3.json").write_text(json.dumps(dict(schemaVersion=1,assets=output),ensure_ascii=False,indent=2)+"\n")
    print(f"{len(output)} original assets generated; no generated content.")

if __name__=="__main__":main()
