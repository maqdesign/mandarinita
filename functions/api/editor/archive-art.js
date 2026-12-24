import { ART_REVISION, ORIGINAL_ID, archiveEditorial, artPointer, artRelease, legacyOriginal, readArtwork } from '../../_lib/archive-art.js';
import { authorizeProjectRequest } from '../../_lib/projects.js';
import { json } from '../../_lib/session.js';

const MAX_PANEL = 16 * 1024 * 1024;
const MAX_TOTAL = 80 * 1024 * 1024;
const PNG = [137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82];
function record(original, artwork) {
  return { id:original.id, number:original.episodeNumber, title:original.title, count:original.panels.length,
    revision:artwork.revision, previous:artwork.previous, orders:artwork.orders, assets:artwork.assets, etag:artwork.etag };
}
async function target(context, write) {
  const auth = await authorizeProjectRequest(context, write);
  if (auth.response) return { response:auth.response };
  const id = new URL(context.request.url).searchParams.get('id');
  if (!ORIGINAL_ID.test(id || '')) return { response:json({error:'No se reconoce el episodio.'},400) };
  const bucket = context.env.MANDARINITA_PROJECTS;
  if (!bucket) return { response:json({error:'El almacenamiento no está disponible.'},503) };
  const original = await legacyOriginal(context.request,id);
  const editorial = await archiveEditorial(bucket,id);
  if (!original || !editorial.visible || await bucket.head('published/episodes/' + id + '/manifest.json'))
    return { response:json({error:'Este episodio no admite retoques del archivo histórico.'},404) };
  return { id, bucket, original:{...original, episodeNumber:editorial.number ?? original.episodeNumber, title:editorial.title ?? original.title}, artwork:await readArtwork(bucket,id) };
}
export async function onRequestGet(context) {
  try {
    const t = await target(context,false);
    return t.response || json(record(t.original,t.artwork));
  } catch { return json({error:'No pude leer el original y su revisión.'},503); }
}
export async function onRequestPost(context) {
  try {
    const t = await target(context,true);
    if (t.response) return t.response;
    const { id,bucket,original,artwork } = t;
    const form = await context.request.formData();
    const action = form.get('action');
    if (form.get('confirmedId') !== id || (action !== 'replace' && action !== 'restore'))
      return json({error:'Confirma el episodio y la acción.'},400);
    if (form.get('expected') !== (artwork.etag || ''))
      return json({error:'Otro dispositivo cambió la publicación. Abre de nuevo la vista previa.'},409);
    const count = original.panels.length;
    if (artwork.count && artwork.count !== count) return json({error:'Cambió el número de viñetas del original.'},409);
    let revision, previous, orders, previousOrders, assets, previousAssets;
    if (action === 'restore') {
      if (!artwork.revision) return json({error:'Ya están visibles los originales.'},409);
      revision = artwork.previous;
      previous = null; orders = artwork.previousOrders; previousOrders = []; assets = artwork.previousAssets; previousAssets = {};
      if (revision !== null) {
        if (!ART_REVISION.test(revision)) return json({error:'No pude identificar la copia anterior.'},409);
        for (const i of orders) if (!await bucket.head(artRelease(id,assets[i],i)))
          return json({error:'Falta una viñeta de la copia anterior. No cambié el episodio.'},409);
      }
    } else {
      const panelKeys = [...form.keys()].filter(key=>key.startsWith('panel-'));
      if (form.getAll('confirmedId').length !== 1 || !panelKeys.length || new Set(panelKeys).size !== panelKeys.length
          || panelKeys.some(key=>!/^panel-[1-9][0-9]?$/.test(key) || Number(key.slice(6))>count))
        return json({error:'Conserva la cantidad y el orden de las viñetas originales.'},400);
      let expectedAssets;
      try { expectedAssets = JSON.parse(String(form.get('baseAssets') || '{}')); }
      catch { return json({error:'La base del borrador no se reconoce.'},400); }
      if (!expectedAssets || typeof expectedAssets !== 'object' || Array.isArray(expectedAssets))
        return json({error:'La base del borrador no se reconoce.'},400);
      const files = [];
      let total = 0;
      const updates = panelKeys.map(key=>Number(key.slice(6))).sort((a,b)=>a-b);
      const stale = updates.filter(order=>(expectedAssets[order] || null) !== (artwork.assets[order] || null));
      if (stale.length) return json({error:'Tu borrador parte de una versión anterior de las viñetas ' + stale.join(', ') + '. La publicación no cambió.'},409);
      for (const i of updates) {
        const file = form.get('panel-' + i);
        if (!(file instanceof File) || file.type !== 'image/png' || file.size < 33 || file.size > MAX_PANEL)
          return json({error:'Una viñeta no es un PNG válido o supera 16 MB.'},400);
        const prefix = new Uint8Array(await file.slice(0,24).arrayBuffer());
        const dimensions = new DataView(prefix.buffer);
        if (PNG.some((byte,n)=>prefix[n]!==byte) || !dimensions.getUint32(16) || !dimensions.getUint32(20)
            || dimensions.getUint32(16)>4096 || dimensions.getUint32(20)>4096)
          return json({error:'Una viñeta no es un PNG válido o supera 4096 píxeles.'},400);
        total += file.size;
        if (total > MAX_TOTAL) return json({error:'El conjunto supera 80 MB.'},413);
        files.push(file);
      }
      revision = crypto.randomUUID();
      previous = artwork.revision; previousOrders = artwork.orders; previousAssets = artwork.assets;
      assets = {...artwork.assets};
      for (const i of updates) assets[i]=revision;
      orders = Object.keys(assets).map(Number).sort((a,b)=>a-b);
      for (const [index,i] of updates.entries()) await bucket.put(artRelease(id,revision,i),await files[index].arrayBuffer(),{
        httpMetadata:{contentType:'image/png',cacheControl:'public, max-age=31536000, immutable'}
      });
    }
    const commit = { id, revision, previous, count, orders, previousOrders, assets, previousAssets };
    const next = await bucket.put(artPointer(id),JSON.stringify(commit),{
      httpMetadata:{contentType:'application/json',cacheControl:'no-store'},
      customMetadata:{revision:revision || '',count:String(count),orders:orders.join(',')},
      onlyIf:artwork.etag ? {etagMatches:artwork.etag} : {etagDoesNotMatch:'*'}
    });
    if (!next) return json({error:'Otro dispositivo cambió la publicación. No se sustituyó la versión visible.'},409);
    return json(record(original,{...commit,etag:next.etag}));
  } catch { return json({error:'No pude confirmar el retoque. Vuelve a abrir la vista previa para verificar qué versión quedó publicada.'},503); }
}
