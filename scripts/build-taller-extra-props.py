"""Source-only masked extractions, no redraws. Requires NumPy, Pillow and SciPy."""
from pathlib import Path
import argparse, json, numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import label, binary_dilation
base=Path(__file__).resolve().parents[1]
cli=argparse.ArgumentParser(description='Prepare seven isolated props and one contact proof from original episode pixels.')
cli.add_argument('--source-root',type=Path,default=base)
cli.add_argument('--output-dir',type=Path,required=True)
args=cli.parse_args()
out=args.output_dir
out.mkdir(parents=True,exist_ok=True)
root=args.source_root
publish=json.loads((base/'episodes.json').read_text())['episodes']
episodes={ep['episodeNumber']:ep for ep in publish if ep.get('status')=='published'}
P=[
('tablas-madera-28-3','Tablas de madera',28,3,[(18,348),(30,335),(123,293),(145,292),(145,305),(77,389),(17,387)],(162,176,210),['tablas','madera','tablones','muebles','armar'],None),
('caja-carton-abierta-28-3','Caja de cartón abierta',28,3,[(180,175),(270,173),(270,208),(253,228),(223,229),(213,218),(209,213),(184,210)],(162,176,210),['caja','cartón','empaque','mudanza'],None),
('caja-piezas-28-3','Caja con piezas',28,3,[(269,325),(306,318),(339,332),(341,347),(312,362),(280,362),(266,351)],(162,176,210),['caja','piezas','madera','cartón','muebles'],None),
('altavoz-azul-32-4','Bocina azul',32,4,[(10,269),(74,257),(90,284),(88,319),(62,342),(13,332)],(156,206,108),['bocina','altavoz','música','radio','parlante'],None),
('espejo-pie-53-3','Espejo de pie',53,3,[(0,94),(63,94),(77,226),(68,238),(72,260),(75,285),(91,329),(92,349),(0,350)],(240,231,10),['espejo','tocador','vestidor','mueble'],None),
('vaso-turquesa-43-4','Vaso turquesa',43,4,[(248,163),(299,163),(300,191),(283,209),(263,209),(250,191)],(216,193,255),['vaso','cristal','taza','agua','turquesa'],None),
('morita-lengua-40-3','Morita · lengua afuera',40,3,[(102,238),(155,238),(157,277),(100,277)],(255,216,130),['morita','perro','mascota','lengua','sentada'],('morita','Lengua afuera')),
]
pics=[]; records=[]
for id,name,ep,n,poly,paper,aliases,family in P:
 panel=next(p for p in episodes[ep]['panels'] if p['order']==n)
 source=panel.get('sourceSrc',panel['src'])
 im=Image.open(root/source).convert('RGB'); im.load()
 pts=[(round(x*im.width/400),round(y*im.height/400)) for x,y in poly]
 selection=Image.new('L',im.size);ImageDraw.Draw(selection).polygon(pts,fill=255);bb=selection.getbbox()
 box=im.crop(bb); roi=np.asarray(box).astype('float32'); mask=np.asarray(selection.crop(bb))
 bg=np.array(paper,dtype='float32')
 unit=bg/(np.linalg.norm(bg) or 1)
 angular=np.linalg.norm(roi-(roi@unit)[...,None]*unit,axis=-1)
 brightness=np.linalg.norm(roi,axis=-1)
 alpha=np.clip((angular-12)/18,0,1)
 # Very dark ink can have the same chroma as its paper; keep it where the color key is insufficient.
 alpha=np.maximum(alpha,np.clip((85-brightness)/34,0,1))
 if ep==28:
  alpha *= np.clip((roi[:,:,0]-roi[:,:,2]+5)/15,0,1)
 strength=alpha*mask
 components,k=label(strength>115)
 counts=np.bincount(components.ravel());counts[0]=0
 keep=np.flatnonzero(counts>max(15,counts.max()*.016))
 strength*=binary_dilation(np.isin(components,keep),iterations=5)
 mat=Image.fromarray(np.uint8(np.round(strength)))
 comp=box.copy();comp.putalpha(mat); b=mat.getbbox()
 comp=comp.crop((max(0,b[0]-3),max(0,b[1]-3),min(box.width,b[2]+3),min(box.height,b[3]+3)))
 comp.thumbnail((610,610),Image.Resampling.LANCZOS)
 # Pad transparent pixels without altering the drawing.
 padded=Image.new('RGBA',(comp.width+4,comp.height+4))
 padded.alpha_composite(comp,(2,2))
 target=out/(id+'.webp');padded.save(target,lossless=True,method=6); pics.append((padded,id));rec=dict(id=id,name=name,category='character' if family else 'object',
     aliases=aliases+[f'episodio {ep}',f'{ep}.{n}'],tags=['pose'] if family else ['utilería','recorte original'],
     src='assets/taller-revision/'+target.name,source=source,episodeNumber=ep,panelOrder=n,width=padded.width,height=padded.height,
     note=f'Recorte de la forma visible en la viñeta {ep}.{n}. No se completaron partes ocultas ni se modificó la viñeta.',
     reviewKind='character-cutout' if family else 'object-cutout',reviewOnly=True,draftUsable=True,canonicalStatus='unapproved',originKind='episode-crop',recipe='scripts/build-taller-extra-props.py')
 if family:rec.update(characterId=family[0],variantName=family[1])
 records.append(rec)
sheet=Image.new('RGB',(960,210*((len(pics)+2)//3)))
for i,(img,name) in enumerate(pics):
 img=img.copy();img.thumbnail((136,174)); x=i%3*320;y=i//3*210
 for j,color in enumerate(('#fffaf2','#302e2d')):
  c=Image.new('RGBA',(160,180),color);c.alpha_composite(img,((160-img.width)//2,(180-img.height)//2));sheet.paste(c.convert('RGB'),(x+j*160,y))
 ImageDraw.Draw(sheet).text((x+8,y+182),name,fill='white')
sheet.save(out/'proof.jpg',quality=93)
(out/'records.json').write_text(json.dumps(records,ensure_ascii=False,indent=2))
