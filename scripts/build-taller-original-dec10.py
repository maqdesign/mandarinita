#!/usr/bin/env python3
"""Extract only original illustrated pixels from Mandarinita #15.3 and #18.3."""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import label

ROOT=Path(__file__).resolve().parents[1]
ASSETS=[
 ('mandy-confundida-18-3','Mandy · confundida',18,3,'mandy','Confundida',
 ['mandarinita','mandy','duda','extrañada','confundida','gesto'],
 'Pose de Mandy con una mano levantada; se excluyeron el texto y la sombra.',
 [(75,440),(108,443),(161,446),(186,450),(211,463),(223,480),(236,479),(242,491),(239,505),(218,520),(252,526),(278,532),(309,552),(330,579),(349,611),(355,626),(366,625),(365,614),(376,609),(379,615),(375,637),(360,642),(361,667),(353,693),(336,718),(308,738),(279,749),(234,757),(236,798),(229,805),(218,799),(217,757),(204,757),(208,800),(201,805),(193,802),(188,756),(161,750),(124,736),(96,719),(76,698),(60,663),(55,631),(60,598),(78,572),(102,551),(129,538),(161,527),(134,527),(111,518),(94,504),(81,482),(74,461)]),
 ('mando-mascara-respirador-18-3','Mando · con respirador y gafas',18,3,'mando','Con respirador y gafas',
 ['mando','mandarino','mascara','respirador','gafas','antiparras','bandana'],
 'Pose completa con el equipo que aparece en la escena; sin globo ni sombra.',
 [(443,637),(453,627),(463,629),(469,633),(480,629),(482,614),(490,586),(507,567),(528,553),(554,539),(584,528),(605,525),(607,514),(598,493),(592,480),(602,466),(617,463),(624,451),(643,439),(666,435),(690,439),(715,444),(739,438),(739,448),(729,471),(712,489),(695,502),(667,512),(645,514),(628,507),(624,526),(652,529),(680,533),(708,546),(716,548),(727,545),(740,551),(752,551),(777,552),(795,567),(813,613),(823,612),(835,605),(835,625),(830,643),(811,646),(796,641),(784,632),(780,649),(792,666),(816,664),(834,674),(825,696),(806,697),(782,689),(765,674),(753,650),(752,681),(746,704),(732,724),(710,737),(677,748),(677,787),(683,788),(680,794),(665,794),(660,774),(657,749),(624,755),(571,751),(565,770),(563,786),(551,790),(536,785),(535,779),(547,773),(547,756),(554,742),(525,730),(510,718),(496,721),(482,708),(476,685),(478,655),(462,654),(452,651)]),
 ('fogata-15-3','Fogata con leña',15,3,None,None,
 ['fuego','fogata','leña','llamas','campamento','campfire','hoguera'],
 'Fogata original con su leña y la punta de la ramita visible entre las llamas; sin personaje ni resplandor de fondo.',
 [(577,746),(611,727),(662,715),(685,711),(659,703),(633,692),(617,670),(608,646),(604,608),(606,556),(600,526),(619,522),(618,499),(626,479),(659,453),(671,427),(693,424),(705,445),(698,475),(681,504),(693,492),(712,448),(716,421),(706,392),(689,365),(675,345),(680,332),(694,329),(724,347),(746,370),(757,391),(759,418),(753,452),(744,486),(753,475),(769,445),(773,420),(784,404),(801,417),(815,446),(823,475),(817,504),(801,545),(803,568),(811,545),(822,517),(841,487),(856,481),(857,501),(848,525),(846,555),(855,588),(869,630),(868,657),(853,682),(817,703),(837,704),(874,710),(893,725),(897,752),(891,783),(882,786),(860,768),(852,801),(828,813),(795,811),(782,801),(768,783),(759,808),(744,837),(714,844),(681,836),(670,822),(674,795),(643,804),(610,794),(578,774)])
]
def process(original,poly,slug):
 w,h=original.size
 coords=[(round(x*w/900),round(y*h/900)) for x,y in poly]
 mask=Image.new('L',original.size)
 ImageDraw.Draw(mask).polygon(coords,fill=255)
 left,top,right,bottom=mask.getbbox()
 region=original.crop((left,top,right,bottom)).convert('RGB')
 rgb=np.array(region).astype(float)
 r,g,b=rgb.transpose(2,0,1)
 y,x=np.ogrid[top:bottom,left:right]
 x=x*900/w;y=y*900/h
 if slug=='fogata-15-3':
  # Suppress the dusty pink printed substrate and the skewer against it.
  bg=(r>=g)&(b>=g+7)
  strength=np.clip((g-b+17)/17,0,1)
  strength=np.where(bg,strength,1)
  strength=np.where((x<640)&(y>610)&(y<635)&(r-g<77)&(g-b<76)&(r<170),0,strength)
 else:
  # A green background is visible around each outline and between legs.
  strength=np.clip((26-(g-np.maximum(r,b)))/18,0,1)
  if slug.startswith('mando'):
   # The paper is pale green and nearly white at the right margin.
   strength=np.where((r>153)&(g>158)&(b>146),0,strength)
  # Protect enclosed leaf paint, mask details, and turquoise glass:
  # only color-key pixels if tunable backdrop evidence connects to outside.
  permitted=np.asarray(mask.crop((left,top,right,bottom)))>0
  groups,_=label((strength<.99)|~permitted,structure=np.ones((3,3)))
  edge_ids=np.unique(groups[~permitted]);edge_ids=edge_ids[edge_ids!=0]
  strength=np.where(np.isin(groups,edge_ids),strength,1)
 alpha=(np.asarray(mask.crop((left,top,right,bottom)))*strength).astype('uint8')
 out=Image.fromarray(np.dstack((np.asarray(region),alpha)),'RGBA')
 out=out.crop(out.getbbox());out.thumbnail((660,660),Image.Resampling.LANCZOS)
 padded=Image.new('RGBA',(out.width+8,out.height+8));padded.paste(out,(4,4));return padded

def main():
 episode_map={e['episodeNumber']:e for e in json.loads((ROOT/'episodes.json').read_text())['episodes'] if e.get('episodeNumber') and e['status']=='published'}
 manifest_path=ROOT/'editor-art-review-assets.json'
 manifest=json.loads(manifest_path.read_text())
 output=[e for e in manifest['assets'] if e['id'] not in {i[0] for i in ASSETS}]
 for slug,name,ep,idx,char,variant,aliases,note,poly in ASSETS:
  panel=next(p for p in episode_map[ep]['panels'] if p['order']==idx)
  source=panel.get('sourceSrc',panel['src'])
  assert '/assets/' not in source and source.startswith('assets/episodes/')
  with Image.open(ROOT/source) as original: crop=process(original,poly,slug)
  src=f'assets/taller-revision/{slug}.webp'
  (ROOT/src).parent.mkdir(exist_ok=True,parents=True)
  crop.save(ROOT/src,lossless=True,method=6)
  output.append(dict(id=slug,name=f'{name} · {ep}.{idx}',category='character' if char else 'object',
     aliases=aliases+[f'episodio {ep}',f'{ep}.{idx}'],tags=['pose'] if char else ['utilería','exterior'],
     src=src,source=source,episodeNumber=ep,panelOrder=idx,width=crop.width,height=crop.height,note=note,
     reviewKind='character-cutout' if char else 'object-cutout',recipe='scripts/build-taller-original-dec10.py',
     originKind='episode-crop',**(dict(characterId=char,variantName=variant) if char else {}),
     catalogStatus='original',approvedCutout=True))
 manifest['assets']=output
 manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':main()
