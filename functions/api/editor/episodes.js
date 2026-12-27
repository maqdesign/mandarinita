import { episodeMoment, episodeWindowStatus, santoDomingoMinute, validEpisodeTime } from '../../_lib/episode-schedule.js';
import { authorizeProjectRequest } from '../../_lib/projects.js';
import { json } from '../../_lib/session.js';
import { isRecoveryPlaceholder } from '../../../editor-episode-recovery.js';

const ROOT = 'published/episodes/';
const OVERRIDES = `${ROOT}overrides/`;
const ID_PATTERN = /^ep-[a-zA-Z0-9_-]{1,96}$/;
const STATUSES = new Set(['published', 'scheduled', 'unpublished']);

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function normalizeMetadata(input = {}) {
  const list = value => Array.isArray(value)
    ? [...new Set(value.map(item => String(item || '').trim()).filter(Boolean))].slice(0, 24)
    : [];
  const externalLinks = Array.isArray(input.externalLinks) ? input.externalLinks.slice(0, 12).flatMap(link => {
    const label = String(link?.label || '').trim().slice(0, 60);
    const url = String(link?.url || '').trim();
    try { return label && new URL(url).protocol === 'https:' ? [{ label, url: new URL(url).href.slice(0, 500) }] : []; }
    catch { return []; }
  }) : [];
  return {
    characters: list(input.characters), objects: list(input.objects), themes: list(input.themes),
    colors: list(input.colors), searchTerms: list(input.searchTerms),
    spokenText: String(input.spokenText || '').trim().slice(0, 8000), externalLinks
  };
}

async function readJson(bucket, key) {
  const object = await bucket.get(key);
  if (!object) return null;
  try { return await object.json(); } catch { throw new Error('invalid_json'); }
}

async function listR2(bucket, prefix, suffix) {
  const records = [];
  let cursor;
  do {
    const page = await bucket.list({ prefix, cursor, limit: 1000 });
    for (const object of page.objects) {
      if (suffix && !object.key.endsWith(suffix)) continue;
      try {
        const record = await readJson(bucket, object.key);
        if (record && ID_PATTERN.test(record.id || '')) records.push(record);
      } catch { /* Bad old metadata must not take the whole manager down. */ }
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return records;
}

async function staticCatalog(request) {
  const response = await fetch(new URL('/episodes.json', request.url), { headers: { Accept: 'application/json' }, cf: { cacheTtl: 30 } });
  if (!response.ok) throw new Error('catalog_unavailable');
  const catalog = await response.json();
  return Array.isArray(catalog.episodes) ? catalog.episodes : [];
}

function editableRecord(record, override = null, source = 'catalog') {
  const metadata = { ...(record.metadata || {}), ...(override?.metadata || {}) };
  const baseStatus = override?.status || record.status || 'unpublished';
  const publishedAt = override?.publishedAt || record.publishedAt || '';
  const unpublishAt = override?.unpublishAt || record.unpublishAt || '';
  const publishTime = source === 'editor' ? record.publishTime || null : null;
  const unpublishTime = source === 'editor' ? record.unpublishTime || null : null;
  const status = episodeWindowStatus({ status:baseStatus, publishedAt, unpublishAt, publishTime, unpublishTime });
  const cover = record.panels?.[0];
  // Editor manifests store a revision and panel order, not a catalog asset path.
  // Only point at an already public release. The panel handler still validates
  // the current revision and publication window on every uncached request.
  const publishedCover = source === 'editor' && status === 'published' && record.complete === true
    && ID_PATTERN.test(record.id || '') && /^[a-f0-9-]{36}$/i.test(record.revision || '')
    && Number.isInteger(cover?.order) && cover.order >= 1 && cover.order <= 20
    ? '/api/published-episodes/' + record.id + '/' + cover.order + '.png?v=' + record.revision
    : '';
  return {
    id: record.id,
    episodeNumber: override?.episodeNumber ?? record.episodeNumber ?? null,
    title: override?.title || record.title || { es: 'Episodio sin título', en: '' },
    status,
    publishedAt,
    unpublishAt,
    publishTime,
    unpublishTime,
    type: record.type || 'comic',
    complete: record.complete === true,
    panelCount: record.panels?.length || 0,
    thumbnail: source === 'editor' ? publishedCover : cover?.src || cover?.asset || '',
    characters: metadata.characters || record.characters || [],
    objects: metadata.objects || record.objects || [],
    themes: metadata.themes || [],
    colors: metadata.colors || [],
    searchTerms: metadata.searchTerms || [],
    spokenText: metadata.spokenText || '',
    externalLinks: metadata.externalLinks || record.source?.externalLinks || [],
    instagramMediaId: record.source?.instagramMediaId || null,
    instagramPermalink: record.source?.instagramPermalink || null,
    sourceType: source,
    projectId: record.projectId || null,
    archiveListHidden: source === 'editor' && record.archiveListHidden === true,
    canArchive: source === 'editor' && record.status === 'unpublished',
    exportTemplate: record.exportTemplate || 'classic'
  };
}

async function readAll(context) {
  const { request, env } = context;
  if (!env.MANDARINITA_PROJECTS) return { response: json({ error: 'El almacenamiento de episodios no está disponible.' }, 503) };
  try {
    const [catalog, overrides, manifests] = await Promise.all([
      staticCatalog(request), listR2(env.MANDARINITA_PROJECTS, OVERRIDES, '.json'), listR2(env.MANDARINITA_PROJECTS, ROOT, '/manifest.json')
    ]);
    const overrideById = new Map(overrides.map(entry => [entry.id, entry]));
    const entries = catalog.filter(entry => ['comic','reel'].includes(entry.type) && entry.complete === true && entry.status === 'published')
      .map(entry => editableRecord(entry, overrideById.get(entry.id), 'catalog'));
    const known = new Set(entries.map(entry => entry.id));
    for (const override of overrides) {
      if (known.has(override.id)) continue;
      const source = catalog.find(entry => entry.id === override.id);
      if (source) { entries.push(editableRecord(source, override, 'catalog')); known.add(source.id); }
    }
    for (const manifest of manifests) {
      entries.push(editableRecord(manifest, null, 'editor'));
      known.add(manifest.id);
    }
    entries.sort((a, b) => (Number(b.episodeNumber) || 0) - (Number(a.episodeNumber) || 0) || a.id.localeCompare(b.id));
    return { entries, catalog, overrides: overrideById, manifests: new Map(manifests.map(entry => [entry.id, entry])) };
  } catch (error) {
    console.error('Episode management list could not be read', { name: error?.name || 'Error' });
    return { response: json({ error: 'No se pudo cargar el catálogo de episodios. Intenta actualizar el editor.' }, 503) };
  }
}

export async function onRequestGet(context) {
  const auth = await authorizeProjectRequest(context);
  if (auth.response) return auth.response;
  const params = new URL(context.request.url).searchParams;
  const id = params.get('id');
  if (id !== null) {
    if (!ID_PATTERN.test(id)) return json({ error:'El identificador del episodio no es válido.' }, 400);
    try {
      const bucket = context.env.MANDARINITA_PROJECTS;
      const manifest = await readJson(bucket, ROOT + id + '/manifest.json');
      if (manifest?.id === id) return json({ episodes:[editableRecord(manifest,null,'editor')] }, 200, { 'Cache-Control':'private, no-store' });
      const [catalog, override] = await Promise.all([staticCatalog(context.request),readJson(bucket,OVERRIDES+id+'.json')]);
      const original = catalog.find(record => record.id === id && record.complete === true && ['comic','reel'].includes(record.type));
      return json({ episodes:original ? [editableRecord(original,override,'catalog')] : [] }, 200, { 'Cache-Control':'private, no-store' });
    } catch {
      return json({ error:'No pude consultar el episodio. Inténtalo otra vez.' }, 503);
    }
  }
  const data = await readAll(context);
  if (data.response) return data.response;
  const archived = params.get('archived') === '1';
  const recoveryPlaceholders = archived ? [] : data.catalog.filter(record => isRecoveryPlaceholder(record) && !data.overrides.has(record.id))
    .map(({episodeNumber,title}) => ({episodeNumber,title}));
  return json({ episodes: data.entries.filter(entry => entry.archiveListHidden === archived), recoveryPlaceholders }, 200, { 'Cache-Control': 'private, no-store' });
}

export async function onRequestPatch(context) {
  const auth = await authorizeProjectRequest(context, true);
  if (auth.response) return auth.response;
  const { request, env } = context;
  let input;
  try { input = await request.json(); } catch { return json({ error: 'Los cambios no tienen un formato válido.' }, 400); }
  const id = String(input?.id || '');
  if (!ID_PATTERN.test(id)) return json({ error: 'El identificador del episodio no es válido.' }, 400);
  if (Object.hasOwn(input, 'archiveListHidden')) {
    if (typeof input.archiveListHidden !== 'boolean') return json({ error: 'La acción de archivo no es válida.' }, 400);
    return setArchiveListVisibility(context, id, input.archiveListHidden);
  }
  const title = { es: String(input?.title?.es || '').trim(), en: String(input?.title?.en || '').trim() };
  const status = String(input?.status || '');
  const requestedPublishedAt = String(input?.publishedAt || '');
  const unpublishAt = input?.unpublishAt ? String(input.unpublishAt) : null;
  let episodeNumber = Number(input?.episodeNumber);
  if (!STATUSES.has(status)) return json({ error: 'Elige Publicado, Programado o No publicado.' }, 400);
  if (!title.es || title.es.length > 180 || title.en.length > 180) return json({ error: 'El título en español es obligatorio; ambos títulos admiten hasta 180 caracteres.' }, 400);
  if (requestedPublishedAt && !validDate(requestedPublishedAt)) return json({ error: 'Revisa la fecha de publicación.' }, 400);

  const data = await readAll(context);
  if (data.response) return data.response;
  const target = data.entries.find(entry => entry.id === id);
  if (!target) return json({ error: 'No encontramos el episodio en el catálogo actual.' }, 404);
  const isPublication = target.type === 'publication';
  if (isPublication) { if (input.episodeNumber != null) return json({error:'La publicación no tiene número.'},400); episodeNumber=null; }
  else if (!Number.isInteger(episodeNumber) || episodeNumber < 1 || episodeNumber > 9999) return json({ error: 'El número debe estar entre 1 y 9999.' }, 400);
  if (target.archiveListHidden) return json({ error: 'Devuelve el registro a la lista antes de editarlo.' }, 409);
  const publishedAt = requestedPublishedAt || target.publishedAt || '';
  const editorSource = target.sourceType === 'editor';
  const publishTime = editorSource ? (Object.hasOwn(input, 'publishTime') ? input.publishTime || null : target.publishTime) : null;
  const unpublishTime = editorSource && unpublishAt ? (Object.hasOwn(input, 'unpublishTime') ? input.unpublishTime || null : target.unpublishTime) : null;
  if ((publishTime && (!publishedAt || !validEpisodeTime(publishTime))) || (unpublishTime && !validEpisodeTime(unpublishTime))) return json({ error: 'Revisa las horas en Santo Domingo.' }, 400);
  const now = santoDomingoMinute();
  const start = episodeMoment(publishedAt, publishTime);
  if (status === 'scheduled' && (!validDate(publishedAt) || start <= now)) return json({ error: 'Para programarlo, elige una fecha y hora futuras.' }, 400);
  if (unpublishAt && (!validDate(unpublishAt) || (start && episodeMoment(unpublishAt, unpublishTime) <= start))) return json({ error: 'El retiro debe ser posterior a la publicación.' }, 400);
  const duplicate = !isPublication && data.entries.find(entry => entry.id !== id && !entry.archiveListHidden && Number(entry.episodeNumber) === episodeNumber);
  if (duplicate) return json({ error: `El episodio ${episodeNumber} ya está asignado a «${duplicate.title.es}».` }, 409);

  const effectiveStatus = editorSource && status === 'published' && publishTime && start > now ? 'scheduled' : status;
  const update = {
    id, episodeNumber, title, status: effectiveStatus, publishedAt, unpublishAt,
    ...(editorSource ? {publishTime, unpublishTime} : {}),
    metadata: normalizeMetadata(input?.metadata), updatedAt: new Date().toISOString()
  };
  const key = target.sourceType === 'editor' ? `${ROOT}${id}/manifest.json` : `${OVERRIDES}${id}.json`;
  try {
    const stored = target.sourceType === 'editor' ? data.manifests.get(id) : data.overrides.get(id);
    const next = target.sourceType === 'editor' ? { ...stored, ...update } : update;
    await env.MANDARINITA_PROJECTS.put(key, JSON.stringify(next), {
      httpMetadata: { contentType: 'application/json; charset=utf-8', cacheControl: 'no-store' },
      customMetadata: { episodeId: id, episodeNumber: String(episodeNumber), status: effectiveStatus, publishedAt, unpublishAt: unpublishAt || '' }
    });
    return json({ ok: true, episode: editableRecord(next, null, target.sourceType) });
  } catch (error) {
    console.error('Episode editorial changes could not be saved', { name: error?.name || 'Error', episodeId: id });
    return json({ error: 'No se pudieron guardar los cambios. El episodio mantiene su estado anterior.' }, 503);
  }
}

async function setArchiveListVisibility(context, id, archived) {
  const bucket = context.env.MANDARINITA_PROJECTS;
  if (!bucket) return json({ error: 'El almacenamiento de episodios no está disponible.' }, 503);
  const key = `${ROOT}${id}/manifest.json`;
  try {
    const object = await bucket.get(key);
    const current = object && await object.json();
    if (!current || current.id !== id) return json({ error: 'Solo puedes archivar registros creados en el Taller.' }, 404);
    if (current.status !== 'unpublished') return json({ error: 'Retira el episodio de la web antes de archivarlo.' }, 409);
    if ((current.archiveListHidden === true) === archived) return json({ ok: true, episode: editableRecord(current, null, 'editor') });
    if (!archived) {
      const data = await readAll(context);
      if (data.response) return data.response;
      if (current.type !== 'publication' && data.entries.some(entry => !entry.archiveListHidden && entry.id !== id && Number(entry.episodeNumber) === Number(current.episodeNumber))) {
        return json({ error: 'Otro episodio ya usa este número. El registro de prueba se mantiene archivado.' }, 409);
      }
    }
    const next = { ...current, archiveListHidden: archived, updatedAt: new Date().toISOString() };
    const written = await bucket.put(key, JSON.stringify(next), {
      ...(object.etag ? { onlyIf: { etagMatches: object.etag } } : {}),
      httpMetadata: { contentType: 'application/json; charset=utf-8', cacheControl: 'no-store' },
      customMetadata: { ...object.customMetadata, episodeId: id, episodeNumber: String(current.episodeNumber), status: 'unpublished' }
    });
    if (written === null) return json({ error: 'El registro cambió. Actualiza la lista e inténtalo otra vez.' }, 409);
    return json({ ok: true, episode: editableRecord(next, null, 'editor') });
  } catch {
    return json({ error: 'No se pudo actualizar el archivo. No se borró el borrador.' }, 503);
  }
}
