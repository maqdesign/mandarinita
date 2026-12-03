#!/usr/bin/env python3
"""Mask visible pixels from named original episode panels. No redrawing."""
import argparse
import json
import runpy
from pathlib import Path
from PIL import Image
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
extract = runpy.run_path(str(ROOT/'scripts/build-taller-review-batch-3.py'))['extract']
ROWS = [
 ("televisor-mueble-09-1","Televisor sobre mueble",9,1,(708,210,946,823),(701,523),
 ["tv","televisor","televisión","pantalla","mueble","sala"],"Televisor y mueble unidos como están en la escena; sin globos ni sombra del piso.",
 dict(shape=[(766,235),(775,218),(801,218),(837,236),(872,259),(893,283),(892,495),(942,659),(936,675),(938,725),(930,810),(811,817),(797,754),(784,701),(770,654),(747,596),(724,532),(714,478),(717,382),(722,369),(739,365),(768,367)])),
 ("cubeta-agua-45-1","Cubeta con agua",45,1,(309,692,454,808),(457,711),
 ["cubo","balde","cubeta","agua","fregar","limpieza","casa"],"Cubeta visible completa, con asa y agua del original.",
 dict(shape=[(316,769),(323,755),(335,740),(345,732),(349,720),(363,711),(380,705),(406,700),(427,702),(442,710),(448,720),(451,740),(444,756),(440,779),(435,789),(423,798),(404,804),(382,802),(366,797),(359,791),(341,794),(328,789),(317,781)])),
 ("charco-45-1","Charco pequeño",45,1,(396,788,585,868),(411,870),
 ["charco","agua","derrame","piso","mojado","puddle"],"Charco de agua pintado a mano. No contiene el calcetín ni la gota encima.",
 dict(shape=[(399,844),(403,834),(420,825),(461,816),(465,811),(459,809),(443,807),(442,800),(458,795),(491,793),(543,794),(572,798),(573,806),(563,816),(543,822),(561,827),(573,833),(582,842),(581,850),(568,858),(539,862),(482,864),(444,862),(412,855),(399,852)])),
 ("mandy-celebra-43-1","Mandy · celebrando de un salto",43,1,(21,261,728,918),(644,476),
 ["mandy","mandarinita","saltar","salta","celebra","alegre","feliz","brazos arriba"],"Pose completa con brazos y piernas abiertos; sin globo ni fregadero.",
 dict(characterId="mandy",variantName="Celebrando de un salto",shape=[(23,326),(36,313),(55,300),(91,299),(118,307),(132,326),(134,361),(149,378),(164,400),(177,435),(193,481),(218,461),(240,449),(266,440),(305,435),(351,445),(350,421),(346,397),(361,377),(388,357),(417,351),(479,352),(524,348),(548,331),(559,309),(551,290),(531,271),(534,266),(542,266),(573,284),(591,307),(600,331),(607,368),(600,419),(578,463),(548,493),(516,510),(553,550),(575,581),(588,616),(600,663),(631,662),(648,674),(648,689),(621,703),(599,705),(596,733),(632,712),(655,705),(673,714),(686,722),(705,723),(718,736),(718,756),(710,773),(708,796),(694,824),(677,842),(654,847),(628,844),(611,834),(575,826),(559,853),(534,877),(500,893),(456,907),(411,914),(366,916),(317,910),(263,900),(216,885),(176,867),(134,843),(111,850),(94,865),(80,862),(71,852),(64,831),(65,813),(75,794),(90,786),(112,796),(120,796),(102,765),(90,738),(82,690),(82,653),(96,624),(121,597),(133,570),(147,568),(160,554),(165,529),(153,501),(139,470),(126,448),(107,426),(79,406),(50,404),(35,389),(27,370),(25,350)])),
 ("greg-uniforme-pizza-92-4","Greg · con uniforme de pizzería",92,4,(631,280,895,810),(653,596),
 ["greg","zanahorio","gafas","lentes","gorra","pizza","repartidor","uniforme"],"Pose completa con gorra y gafas verdes; se excluyeron las otras figuras y la sombra del piso.",
 dict(characterId="greg",variantName="Con uniforme de pizzería",dark_below=(785,145),shape=[(636,434),(650,417),(687,410),(713,414),(728,393),(771,377),(797,351),(790,337),(791,315),(799,298),(814,287),(826,288),(834,298),(850,293),(871,294),(874,306),(871,324),(883,333),(891,346),(891,354),(881,369),(860,369),(863,390),(854,397),(831,393),(811,388),(823,405),(832,432),(838,482),(861,484),(872,490),(874,504),(859,521),(831,547),(826,628),(825,681),(822,698),(847,733),(858,781),(874,782),(878,791),(858,801),(846,800),(840,764),(830,742),(812,723),(798,726),(792,743),(791,797),(784,803),(760,801),(761,789),(776,785),(777,742),(779,719),(761,699),(741,675),(719,634),(707,663),(708,680),(701,689),(688,686),(676,679),(677,665),(693,644),(699,589),(699,558),(682,564),(669,557),(662,535),(663,506),(676,497),(695,488),(692,470),(660,466),(640,451)])),
]

def main():
    a=argparse.ArgumentParser()
    a.add_argument('--source-root',type=Path,default=ROOT)
    a.add_argument('--output-root',type=Path,default=ROOT)
    args=a.parse_args()
    episodes={e['episodeNumber']:e for e in json.loads((ROOT/'episodes.json').read_text())['episodes']
              if e['episodeNumber'] and e['status']=='published' and e['episodeNumber'] not in (103,104,105)}
    result=[]
    for slug,name,num,order,box,sample,aliases,note,spec in ROWS:
        p=next(p for p in episodes[num]['panels'] if p['order']==order)
        source=p.get('sourceSrc',p['src'])
        with Image.open(args.source_root/source) as original:
            asset=extract(original.convert('RGB'),box,sample,spec,slug)
        if slug == 'cubeta-agua-45-1':
            # The open handle shows turquoise backdrop. Preserve the turquoise
            # water above it and remove substrate only in the handle region.
            rgba=np.array(asset)
            r,g,b=rgba[:,:,:3].transpose(2,0,1).astype(float)
            y,x=np.ogrid[:asset.height,:asset.width]
            backdrop=np.clip((21-(np.minimum(g,b)-r))/16,0,1)
            outside_water=(x < asset.width*.31) | (y > asset.height*.53)
            rgba[:,:,3]=(rgba[:,:,3]*np.where(outside_water,backdrop,1)).astype('uint8')
            asset=Image.fromarray(rgba,'RGBA')
        source_file=f'assets/taller-revision/{slug}.webp'
        path=args.output_root/source_file
        path.parent.mkdir(parents=True,exist_ok=True)
        asset.save(path,lossless=True,method=6)
        asset_info={k:spec[k] for k in ('characterId','variantName') if k in spec}
        result.append(dict(id=slug,name=name,category='character' if asset_info else 'object',
            aliases=aliases+[f'episodio {num}',f'{num}.{order}'],tags=['pose' if asset_info else 'utilería'],
            src=source_file,source=source,episodeNumber=num,panelOrder=order,width=asset.width,height=asset.height,
            note=note,originKind='episode-crop', recipe='scripts/build-taller-original-additions.py',**asset_info))
    (args.output_root/'editor-art-original-candidates-additions.json').write_text(json.dumps(dict(schemaVersion=1,assets=result),ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__': main()
