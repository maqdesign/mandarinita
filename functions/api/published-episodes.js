import { listArtwork } from '../_lib/archive-art.js';
import { publicEpisodeCharacters } from '../_lib/episode-character-backfill.js';
import { episodeMoment, episodeWindowStatus, publicEpisodeAvailable, santoDomingoMinute, validEpisodeTime } from '../_lib/episode-schedule.js';
import { authorizeProjectRequest, isValidProjectId } from '../_lib/projects.js';
import { json } from '../_lib/session.js';
import { pngDimensions, panelPreviewKey, panelPreviewUrls, acceptedFirstPanelPreviews, PREVIEW_TYPES } from '../_lib/responsive-panels.js';
import { isRecoveryPlaceholder } from '../../editor-episode-recovery.js';

const PREFIX = 'published/episodes/';
const OVERRIDES_PREFIX = `${PREFIX}overrides/`;
const MAX_PANELS = 20;
const MAX_PANEL_BYTES = 16 * 1024 * 1024;
const MAX_TOTAL_BYTES = 80 * 1024 * 1024;
const PUBLIC_ID = /^ep-[a-zA-Z0-9_-]{1,96}$/;

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function listOverrides(bucket) {
  const overrides = [];
  let cursor;
  do {
    const page = await bucket.list({ prefix: OVERRIDES_PREFIX, cursor, limit: 1000 });
    for (const object of page.objects) {
      try {
        const data = await bucket.get(object.key);
        const value = data && await data.json();
        if (value && PUBLIC_ID.test(value.id || '')) overrides.push(value);
      } catch { /* Ignore broken editorial notes and keep the public catalog usable. */ }
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return overrides;
}

async function listManifests(bucket) {
  const records = [];
  let cursor;
  do {
    const page = await bucket.list({ prefix: PREFIX, cursor, limit: 1000 });
    for (const object of page.objects) {
      if (!object.key.endsWith('/manifest.json')) continue;
      try {
        const data = await bucket.get(object.key);
        const record = data && await data.json();
        if (record && PUBLIC_ID.test(record.id)) records.push(record);
      } catch { /* An unreadable manifest stays private. */ }
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return records;
}

function publicEpisode(record) {
  return {
    id: record.id,
    episodeNumber: record.episodeNumber,
    title: record.title,
    publishedAt: record.publishedAt,
    unpublishAt: record.unpublishAt || null,
    publishTime: record.publishTime || null,
    unpublishTime: record.unpublishTime || null,
    status: 'published',
    type: record.type === 'publication' ? 'publication' : 'comic',
    complete: true,
    exportTemplate: record.exportTemplate,
    characters: publicEpisodeCharacters(record),
    objects: record.metadata?.objects || [],
    themes: record.metadata?.themes || [],
    colors: record.metadata?.colors || [],
    searchTerms: record.metadata?.searchTerms || [],
    spokenText: record.metadata?.spokenText || '',
    externalLinks: record.metadata?.externalLinks || record.source?.externalLinks || [],
    source: { ...(record.source || {}), externalLinks: record.metadata?.externalLinks || record.source?.externalLinks || [] },
    panels: record.panels.map(panel => ({
      order: panel.order,
      src: `/api/published-episodes/${record.id}/${panel.order}.png?v=${record.revision}`,
      watermarkedSrc: `/api/published-episodes/${record.id}/${panel.order}.png?v=${record.revision}&download=1`,
      alt: panel.alt,
      ...(panelPreviewUrls(record.id,record.revision,panel) || {})
    }))
  };
}

export async function onRequestGet({ env }) {
  if (!env.MANDARINITA_PROJECTS) return json({ episodes: [] });
  try {
    const now = santoDomingoMinute();
    const [records, overrides, revisions] = await Promise.all([listManifests(env.MANDARINITA_PROJECTS), listOverrides(env.MANDARINITA_PROJECTS), listArtwork(env.MANDARINITA_PROJECTS).catch(() => [])]);
    const overrideIndex = new Map(overrides.map(item=>[item.id,item]));
    const artwork = revisions.filter(item=>!overrideIndex.has(item.id) || episodeWindowStatus(overrideIndex.get(item.id),now)==='published');
    const episodes = records.filter(record => record.type !== 'publication' && publicEpisodeAvailable(record, now) && Number.isInteger(record.episodeNumber) && Array.isArray(record.panels))
      .map(publicEpisode)
      .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || '') || b.episodeNumber - a.episodeNumber);
    const publications = records.filter(record => record.type === 'publication' && record.episodeNumber === null && publicEpisodeAvailable(record, now) && Array.isArray(record.panels)).map(publicEpisode).sort((a,b)=>(b.publishedAt||'').localeCompare(a.publishedAt||'') || (b.publishTime||'').localeCompare(a.publishTime||'') || a.id.localeCompare(b.id));
    return json({ schemaVersion: 1, episodes, publications, overrides, artwork }, 200, { 'Cache-Control': artwork.length || records.some(record => record.status === 'scheduled' || record.unpublishAt) ? 'no-store' : 'public, max-age=30, s-maxage=60' });
  } catch (error) {
    console.error('Published episodes could not be read', { name: error?.name || 'Error' });
    return json({ episodes: [] }, 200, { 'Cache-Control': 'no-store' });
  }
}

export async function onRequestPost(context) {
  const auth = await authorizeProjectRequest(context, true);
  if (auth.response) return auth.response;
  const { request, env } = context;
  let form;
  try { form = await request.formData(); }
  catch { return json({ error: 'No pude leer el paquete del episodio.' }, 400); }

  let input;
  try { input = JSON.parse(String(form.get('metadata') || '')); }
  catch { return json({ error: 'Los datos editoriales no son válidos.' }, 400); }

  const id = input?.id;
  const projectId = input?.projectId;
  if (typeof projectId === 'string' && projectId.startsWith('archive-')) return json({error:'Este borrador enlazado solo puede actualizar el arte del episodio original.'},409);
  const kind = input?.publicationKind ?? 'episode';
  if (!['episode','publication'].includes(kind)) return json({error:'Tipo de publicación no válido.'},400);
  const isPublication = kind === 'publication';
  const episodeNumber = isPublication ? null : Number(input?.episodeNumber);
  if(isPublication && input.episodeNumber != null) return json({error:'Una publicación sin número no puede ocupar un número de episodio.'},400);
  const title = { es: String(input?.title?.es || '').trim(), en: String(input?.title?.en || '').trim() };
  const publishedAt = input?.publishedAt;
  const panels = input?.panels;
  const metadata = normalizeMetadata(input?.metadata);
  const unpublishAt = input?.unpublishAt || null;
  const publishTime = input?.publishTime || null;
  const unpublishTime = input?.unpublishTime || null;
  if (!PUBLIC_ID.test(id || '') || !isValidProjectId(projectId) || id !== `ep-${projectId}`) return json({ error: 'El identificador del episodio no es válido.' }, 400);
  if (!isPublication && (!Number.isInteger(episodeNumber) || episodeNumber < 1 || episodeNumber > 9999)) return json({ error: 'El número de episodio no es válido.' }, 400);
  if (!title.es || title.es.length > 180 || !title.en || title.en.length > 180) return json({ error: 'Escribe el título del episodio en español e inglés (máximo 180 caracteres).' }, 400);
  if (!validDate(publishedAt)) return json({ error: 'Elige una fecha de publicación válida.' }, 400);
  if ((publishTime && !validEpisodeTime(publishTime)) || (unpublishTime && (!unpublishAt || !validEpisodeTime(unpublishTime)))) return json({ error: 'Elige horas válidas para el horario de Santo Domingo.' }, 400);
  if (unpublishAt && (!validDate(unpublishAt) || episodeMoment(unpublishAt, unpublishTime) <= episodeMoment(publishedAt, publishTime))) return json({ error: 'El retiro debe ser posterior a la publicación.' }, 400);
  if (!Array.isArray(panels) || panels.length < 1 || panels.length > MAX_PANELS) return json({ error: `El episodio debe tener entre 1 y ${MAX_PANELS} viñetas.` }, 400);

  const checkedPanels = [];
  let totalBytes = 0;
  for (let index = 0; index < panels.length; index++) {
    const panel = panels[index];
    const order = index + 1;
    const alt = { es: String(panel?.alt?.es || '').trim(), en: String(panel?.alt?.en || '').trim() };
    const file = form.get(`panel-${order}`);
    if (panel?.order !== order || alt.es.length < 8 || alt.en.length < 8 || alt.es.length > 300 || alt.en.length > 300) {
      return json({ error: `Completa el texto alternativo de la viñeta ${order} en español e inglés.` }, 400);
    }
    if (!(file instanceof File) || file.type !== 'image/png' || file.size < 1 || file.size > MAX_PANEL_BYTES) {
      return json({ error: `La imagen de la viñeta ${order} no es un PNG válido o supera 16 MB.` }, 400);
    }
    totalBytes += file.size;
    if (totalBytes > MAX_TOTAL_BYTES) return json({ error: 'El conjunto de imágenes supera 80 MB.' }, 413);
    // Optional metadata, read from the PNG bytes, not supplied by the client.
    let dimensions=null;
    try { dimensions=pngDimensions(new Uint8Array(await file.slice(0,24).arrayBuffer())); } catch {}
    checkedPanels.push({ order, alt, file, ...(dimensions || {}) });
  }

  const previews=await acceptedFirstPanelPreviews(form,checkedPanels[0],MAX_TOTAL_BYTES-totalBytes);
  const submittedCover = form.get('share-cover');
  const cover = submittedCover instanceof File && submittedCover.type === 'image/jpeg' && submittedCover.size > 3 && submittedCover.size <= 260000
    && new Uint8Array(await submittedCover.slice(0,3).arrayBuffer()).join(',') === '255,216,255' ? submittedCover : null;
  const bucket = env.MANDARINITA_PROJECTS;
  const manifestKey = `${PREFIX}${id}/manifest.json`;
  let previousObject;
  try { previousObject = await bucket.get(manifestKey); }
  catch { return json({ error: 'El almacenamiento público no está disponible ahora. El borrador sigue guardado.' }, 503); }
  let previous = null;
  if (previousObject) {
    try { previous = await previousObject.json(); } catch { return json({ error: 'El registro anterior del episodio está dañado y no se reemplazó.' }, 409); }
    if (previous.projectId !== projectId) return json({ error: 'Ese identificador ya pertenece a otro proyecto.' }, 409);
    if ((previous.type === 'publication') !== isPublication) return json({error:'No se puede cambiar el tipo de una publicación existente. Crea un nuevo borrador.'},409);
  }

  if (!isPublication) {
  let existingRecords;
  try { existingRecords = await listManifests(bucket); }
  catch { return json({ error: 'No se pudo comprobar el archivo público. Intenta publicar de nuevo.' }, 503); }
  try {
    const catalogResponse = await fetch(new URL('/episodes.json', request.url), { headers: { Accept: 'application/json' }, cf: { cacheTtl: 60 } });
    if (!catalogResponse.ok) throw new Error('Static episode catalog unavailable');
    const catalog = await catalogResponse.json();
    if (!Array.isArray(catalog.episodes)) throw new Error('Invalid static episode catalog');
    const staticConflicts = catalog.episodes.filter(record => record.id !== id && Number(record.episodeNumber) === episodeNumber);
    // A private, incomplete review stub is not a published issue. Keep it intact,
    // but allow the complete replacement unless an editor has promoted the stub.
    const overrides = staticConflicts.some(isRecoveryPlaceholder) ? await listOverrides(bucket) : [];
    if (staticConflicts.some(record => !isRecoveryPlaceholder(record) || overrides.some(entry => entry.id === record.id))) {
      return json({ error: `El episodio ${episodeNumber} ya existe en el archivo. Elige otro número.` }, 409);
    }
  } catch {
    return json({ error: 'No se pudo comprobar el número de episodio contra el archivo actual. Intenta publicar de nuevo.' }, 503);
  }
  const duplicate = existingRecords.find(record => record.id !== id && !(record.archiveListHidden === true && record.status === 'unpublished') && Number(record.episodeNumber) === episodeNumber);
  if (duplicate) return json({ error: `El episodio ${episodeNumber} ya está publicado o programado. Elige otro número.` }, 409);

  }
  const now = santoDomingoMinute();
  const status = episodeMoment(publishedAt, publishTime) > now ? 'scheduled' : 'published';
  const revision = crypto.randomUUID();
  const exportTemplate = ['classic', 'cream', 'footer', 'bleed'].includes(input.exportTemplate) ? input.exportTemplate : 'classic';
  const next = {
    schemaVersion: 1,
    editorialPolicy: 'manual-approval',
    id,
    projectId,
    revision,
    episodeNumber,
    title,
    publishedAt,
    status,
    unpublishAt,
    publishTime,
    unpublishTime,
    type: isPublication ? 'publication' : 'comic',
    complete: true,
    exportTemplate,
    recoveredFromInstagram: previous?.recoveredFromInstagram === true || input.recoveredFromInstagram === true || /^ig-\d{1,32}$/.test(projectId),
    metadata,
    source: { kind: 'editor-publish', instagramMediaId: null, instagramPermalink: null },
    panels: checkedPanels.map(({ order, alt, width, height }) => ({ order, alt, ...(width&&height?{width,height}:{}) }))
  };

  try {
    for (const { order, file } of checkedPanels) {
      const panelKey = `${PREFIX}${id}/releases/${revision}/panels/${String(order).padStart(2, '0')}.png`;
      await bucket.put(panelKey, file.stream(), {
        httpMetadata: { contentType: 'image/png', cacheControl: 'public, max-age=31536000, immutable' },
        customMetadata: { episodeId: id, order: String(order) }
      });
    }
    for(const {format,width,height,bytes,file} of previews) {
      try {
        await bucket.put(panelPreviewKey(PREFIX,id,revision,1,format,width),file.stream(),{
          httpMetadata:{contentType:PREVIEW_TYPES[format],cacheControl:'public, max-age=31536000, immutable'},
          customMetadata:{episodeId:id,order:'1',width:String(width),height:String(height),responsive:'true'}
        });
        (next.panels[0].previews ||= []).push({format,width,height,bytes});
      } catch { /* A failed derivative never invalidates the signed original. */ }
    }
    if (cover) {
      try {
        await bucket.put(`${PREFIX}${id}/releases/${revision}/share.jpg`, cover.stream(), {
          httpMetadata: { contentType: 'image/jpeg', cacheControl: 'no-store' }
        });
        next.shareCover = true;
      } catch { /* The signed first panel remains a usable social fallback. */ }
    }
    await bucket.put(manifestKey, JSON.stringify(next), {
      httpMetadata: { contentType: 'application/json; charset=utf-8', cacheControl: 'no-store' },
      customMetadata: { episodeId: id, episodeNumber: isPublication ? '' : String(episodeNumber), status, publishedAt }
    });
  } catch (error) {
    console.error('Episode could not be published', { name: error?.name || 'Error', episodeId: id });
    return json({ error: 'No se pudo guardar el episodio en el sitio. El borrador del editor sigue intacto.' }, 503);
  }

  return json({ ok: true, episode: { ...publicEpisode(next), status }, scheduled: status === 'scheduled' }, 200);
}

function normalizeMetadata(input = {}) {
  const list = (value, max = 24) => Array.isArray(value)
    ? [...new Set(value.map(item => String(item || '').trim()).filter(Boolean))].slice(0, max)
    : [];
  const externalLinks = Array.isArray(input.externalLinks) ? input.externalLinks.slice(0, 12).flatMap(link => {
    const label = String(link?.label || '').trim().slice(0, 60);
    const url = String(link?.url || '').trim();
    try {
      const parsed = new URL(url);
      return label && parsed.protocol === 'https:' ? [{ label, url: parsed.href.slice(0, 500) }] : [];
    } catch { return []; }
  }) : [];
  return {
    characters: list(input.characters), objects: list(input.objects), themes: list(input.themes),
    colors: list(input.colors), searchTerms: list(input.searchTerms),
    spokenText: String(input.spokenText || '').trim().slice(0, 8000), externalLinks
  };
}
