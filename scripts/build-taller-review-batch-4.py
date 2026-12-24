"""Extract more archived episode layers; only source pixels are used."""
from pathlib import Path
import argparse
import json

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_closing, binary_dilation, binary_fill_holes, label

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--source-root', type=Path, default=ROOT)
parser.add_argument('--output-dir', type=Path, required=True)
args = parser.parse_args()
args.output_dir.mkdir(parents=True, exist_ok=True)

EPISODES = {row['episodeNumber']: row for row in json.loads((ROOT / 'episodes.json').read_text())['episodes']
            if row['status'] == 'published'}
# Visible contours are bounded in fractions of the original 400px review board.
# No path is used to redraw any hidden shape: masks only control alpha.
OBJECTS = [
    ('auto-sin-ocupantes-100-2','Auto sin ocupantes',100,2,
     [(160,240),(171,209),(201,176),(271,173),(298,201),(302,254),(287,274),(230,289),(168,278)],
     (255,255,255),'neutral',None,['auto','carro','vehículo','coche','transporte','vacío'],
     'Auto de la segunda viñeta, sin un personaje dentro. Conserva la sombra bajo las ruedas y el dibujo claro de la carrocería.'),
    ('greg-con-mascarilla-82-4','Greg con mascarilla',82,4,
     [(50,128),(109,129),(121,174),(152,218),(152,287),(144,318),(146,355),(73,355),(72,326),(52,290)],
     (245,244,240),'neutral',('greg','Con mascarilla y lentes azules'),['greg','zanahorio','mascarilla','lentes','de pie'],
     'La pose conserva los lentes y la mascarilla del dibujo.'),
    ('mando-aplastado-87-2','Mando aplastado por el calor',87,2,
     [(67,252),(105,222),(135,175),(201,169),(203,138),(282,136),(310,175),(314,272),(286,303),(204,325),(74,331),(67,282)],
     (245,244,240),'neutral',('mando','Aplastado por el calor'),['mando','calor','agachado','aplastado','bajo','cansado'],
     'Dibujo deliberadamente bajo. Se mantiene el óvalo amarillo original bajo los pies.'),
    ('mando-derretido-87-3','Mando derretido por el calor',87,3,
      [(38,279),(82,249),(208,251),(209,216),(312,214),(334,251),(363,290),(364,323),(329,337),(49,344),(39,329)],
      (245,244,240),'neutral',('mando','Derretido por el calor'),['mando','calor','derretido','charco','aplastado'],
      'El color, la deformación y el charco amarillo se toman del original.'),
    ('mandy-de-pie-22-9','Mandy de pie junto al fregadero',22,9,
     [(15,230),(27,205),(18,177),(73,178),(99,192),(125,224),(148,253),(148,285),(117,319),(30,339),(13,318)],
     (170,200,247),'key',('mandy','De pie, junto al fregadero'),['mandy','mandarinita','de pie','cocina','fregadero'],
     'Solo la figura de Mandy. No incluye el otro personaje, el mueble ni el diálogo.'),
]
BACKGROUNDS = [
    ('cielo-dos-nubes-85-4','Cielo con dos nubes',85,4,(28,44,365,130),['cielo','nubes','turquesa','fondo','exterior']),
    ('franja-agua-100-4','Franja de agua de lluvia',100,4,(38,292,360,353),['agua','lluvia','ondas','charco','inundación','fondo']),
    ('lavado-azul-86-2','Mancha azul de fondo',86,2,(263,163,368,317),['mancha','azul','acuarela','textura','fondo']),
]

def get_panel(ep, panel_number):
    panel = next(p for p in EPISODES[ep]['panels'] if p['order'] == panel_number)
    source = panel.get('sourceSrc', panel['src'])
    return source, Image.open(args.source_root / source).convert('RGB')

def scale_coords(im, x, y):
    return round(x*im.width/400), round(y*im.height/400)

def create_record(key, name, ep, panel_number, source, art, aliases, note, category, family=None):
    art.thumbnail((728,728), Image.Resampling.LANCZOS)
    if category != 'background':
        padded = Image.new('RGBA', (art.width+4, art.height+4))
        padded.alpha_composite(art,(2,2))
        art = padded
    file = key + '.webp'
    art.save(args.output_dir / file, lossless=True, method=6)
    pics.append((art,key))
    rec = dict(id=key, name=name, category=category, aliases=aliases+[f'episodio {ep}', f'{ep}.{panel_number}'],
               tags={'background':['fondo','recorte original'],'object':['utilería','recorte original'],'character':['pose']}[category],
               src='assets/taller-revision/'+file, source=source, episodeNumber=ep, panelOrder=panel_number,
               width=art.width, height=art.height, note=note, reviewKind={'background':'background-extract','object':'object-cutout','character':'character-cutout'}[category],
               reviewOnly=True, draftUsable=True, canonicalStatus='unapproved', originKind='episode-crop',
               recipe='scripts/build-taller-review-batch-4.py')
    if family:
        rec.update(characterId=family[0], variantName=family[1])
    records.append(rec)

pics, records = [], []
for key,name,ep,n,points,paper,mode,family,aliases,note in OBJECTS:
    source,source_image = get_panel(ep,n)
    selection=Image.new('L',source_image.size)
    ImageDraw.Draw(selection).polygon([scale_coords(source_image,x,y) for x,y in points],fill=255)
    bb=selection.getbbox()
    im=source_image.crop(bb)
    mask=np.asarray(selection.crop(bb), dtype=np.float32)/255
    rgb=np.asarray(im,dtype=np.float32)
    bg=np.array(paper,dtype=np.float32)
    if mode == 'neutral':
        dist=np.linalg.norm(rgb-bg,axis=-1)
        alpha=np.clip((dist-10)/23,0,1)
        # Restore white paint inside closed original ink shapes, not outside them.
        if key=='auto-sin-ocupantes-100-2':
            bounded = binary_fill_holes(binary_closing((alpha>.59)&(mask>0),iterations=3))
            alpha[bounded]=1
    else:
        u=bg/np.linalg.norm(bg)
        angular=np.linalg.norm(rgb-(rgb@u)[...,None]*u,axis=-1)
        alpha=np.clip((angular-13)/18,0,1)
        alpha=np.maximum(alpha,np.clip((90-np.linalg.norm(rgb,axis=-1))/46,0,1))
    if key=='greg-con-mascarilla-82-4':
        # On this cream paper the soft painted ground is much lighter than the legs.
        y=np.arange(im.height)+bb[1]
        ground=y >= round(326*source_image.height/400)
        alpha[ground] *= np.clip((137-rgb[ground].max(axis=-1))/43,0,1)
    alpha *= mask
    components, _=label(alpha>.45)
    counts=np.bincount(components.ravel())
    counts[0]=0
    keep=np.flatnonzero(counts>max(14,counts.max()*.012))
    alpha*=binary_dilation(np.isin(components,keep),iterations=5)
    im.putalpha(Image.fromarray(np.uint8(np.round(alpha*255))))
    art=im.crop(im.getbbox())
    create_record(key,name,ep,n,source,art,aliases,note,'character' if family else 'object',family)

for key,name,ep,n,(l,t,r,b),aliases in BACKGROUNDS:
    source,im=get_panel(ep,n)
    art=im.crop((*scale_coords(im,l,t),*scale_coords(im,r,b)))
    create_record(key,name,ep,n,source,art,aliases,
                  'Franja de la viñeta original. No incluye globos, personajes ni marcas; conserva los bordes rectos del recorte.',
                  'background')

sheet=Image.new('RGB',(960,210*((len(pics)+2)//3)))
for i,(img,name) in enumerate(pics):
    img=img.convert('RGBA')
    img.thumbnail((145,174))
    x,y=i%3*320,i//3*210
    for j,color in enumerate(('#fffaf2','#302e2d')):
        pane=Image.new('RGBA',(160,180),color)
        pane.alpha_composite(img,((160-img.width)//2,(180-img.height)//2))
        sheet.paste(pane.convert('RGB'),(x+j*160,y))
    ImageDraw.Draw(sheet).text((x+8,y+182),name,fill='white')
sheet.save(args.output_dir/'proof.jpg',quality=93)
(args.output_dir/'records.json').write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n')
