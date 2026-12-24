import { isAllowedEmail, readSession } from '../../_lib/session.js';
import { readEpisode, episodeDigest } from '../../instagram-qa.js';
import { SITE_ORIGIN } from '../../_lib/instagram-scheduler-auth.js';
import { SCHEDULE_CONFIRMATION, UUID, scheduleConfigured, plannedTime, hasHeartbeat, stageKey,
  stagedSlides, publicJob, scheduleJSON } from '../../_lib/instagram-schedule.js';

function error(message, status) { return scheduleJSON({ error: message }, status); }
const GET_MANY = 'SELECT * FROM instagram_schedule_jobs WHERE owner=? ORDER BY CASE WHEN status IN (\'scheduled\',\'processing\') THEN 0 ELSE 1 END, CASE WHEN status IN (\'scheduled\',\'processing\') THEN scheduled_at END ASC, updated_at DESC LIMIT 100';
const GET_REQUEST = 'SELECT * FROM instagram_schedule_jobs WHERE owner=? AND request_id=?';
const cleanup = (bucket, keys) => bucket?.delete(keys).catch(() => {});

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  if (url.origin !== SITE_ORIGIN) return error('La programación solo está disponible en el Taller público.', 404);
  if (!['GET','POST','DELETE'].includes(request.method)) return error('Método no permitido.', 405);
  const session = await readSession(request, env.SESSION_SECRET);
  const owner = String(session?.email || '').trim().toLowerCase();
  if (!isAllowedEmail(env, owner)) return error('Tu sesión ya no está activa. Vuelve a iniciar sesión.', 401);
  if (request.method !== 'GET' && request.headers.get('Origin') !== SITE_ORIGIN) return error('Recarga el Taller antes de intentarlo.', 403);
  const db = env.META_INSTAGRAM_SCHEDULE_DB;
  const bucket = env.META_INSTAGRAM_PRODUCTION_MEDIA;
  if (!db) return request.method === 'GET' ? scheduleJSON({ enabled:false, jobs:[] }) : error('La programación de Instagram aún no está disponible.', 503);
  try {
    if (request.method === 'GET') {
      const { results } = await db.prepare(GET_MANY).bind(owner).all();
      return scheduleJSON({ enabled: scheduleConfigured(env) && await hasHeartbeat(db), jobs: results.map(publicJob) });
    }
    if (request.method === 'DELETE') {
      const id = url.searchParams.get('id') || '';
      if (!UUID.test(id)) return error('No encontramos esa programación.', 404);
      const row = await db.prepare("UPDATE instagram_schedule_jobs SET status='cancelled', updated_at=?, message='Programación cancelada.' WHERE id=? AND owner=? AND status='scheduled' RETURNING *")
        .bind(Date.now(), id, owner).first();
      if (!row) {
        const previous = await db.prepare('SELECT * FROM instagram_schedule_jobs WHERE id=? AND owner=?').bind(id, owner).first();
        if (!previous) return error('No encontramos esa programación.', 404);
        if (previous.status === 'cancelled') return scheduleJSON({ ok:true, job:publicJob(previous) });
        return error('Ya no se puede cancelar: comprueba el estado de Instagram.', 409);
      }
      await cleanup(bucket, stagedSlides(row));
      return scheduleJSON({ ok:true, job:publicJob(row) });
    }
    if (!scheduleConfigured(env)) return error('La programación de Instagram aún no está disponible.', 503);
    const input = await readEpisode(request, ['scheduledAt','idempotencyKey']).catch(() => null);
    const supplied = input?.fields?.idempotencyKey;
    if (!input || !UUID.test(typeof supplied === 'string' ? supplied : '') || input.confirmation !== SCHEDULE_CONFIRMATION) {
      return error('Confirma la programación y revisa el texto y las 2 a 8 imágenes JPG.', 400);
    }
    const requestId = supplied.toLowerCase();
    const digest = await episodeDigest(input.slides, input.caption);
    const existing = await db.prepare(GET_REQUEST).bind(owner, requestId).first();
    if (existing) {
      return existing.digest === digest && new Date(existing.scheduled_at).toISOString() === input.fields.scheduledAt
        ? scheduleJSON({ ok:true, job:publicJob(existing) }) : error('Ya existe una programación distinta con esta confirmación.', 409);
    }
    const now = Date.now();
    const planned = plannedTime(input.fields.scheduledAt, now);
    if (planned === null) return error('Elige una fecha y hora válida: desde 2 minutos hasta 180 días en el futuro.', 400);
    if (!await hasHeartbeat(db, now)) return error('El programador no está conectado ahora. No se guardó ninguna publicación nueva.', 503);
    const id = crypto.randomUUID();
    const keys = input.slides.map((_, i) => stageKey(id, i));
    // The table's unique constraints are the final arbiter even during concurrent submissions.
    const listed = await db.prepare("SELECT COUNT(*) AS count FROM instagram_schedule_jobs WHERE owner=? AND status IN ('scheduled','processing')").bind(owner).first();
    if (Number(listed?.count) >= 50) return error('Hay 50 publicaciones pendientes. Cancela alguna para añadir otra.', 409);
    try {
      for (let i = 0; i < keys.length; i++) {
        const object = await bucket.put(keys[i], await input.slides[i].arrayBuffer(), { httpMetadata:{ contentType:'image/jpeg', cacheControl:'no-store' } });
        if (!object) throw new Error('schedule_storage_unavailable');
      }
    } catch {
      await cleanup(bucket, keys);
      return error('No se pudieron guardar las imágenes. No se creó la programación.', 503);
    }
    const inserted = await db.prepare("INSERT OR IGNORE INTO instagram_schedule_jobs (id,owner,request_id,digest,caption,slide_count,scheduled_at,created_at,updated_at,status,message) SELECT ?,?,?,?,?,?,?,?,?,'scheduled','Programado para Instagram.' WHERE (SELECT COUNT(*) FROM instagram_schedule_jobs WHERE owner=? AND status IN ('scheduled','processing')) < 50 RETURNING *")
      .bind(id, owner, requestId, digest, input.caption, keys.length, planned, now, now, owner).first();
    if (inserted) return scheduleJSON({ ok:true, job:publicJob(inserted) }, 201);
    await cleanup(bucket, keys);
    const winner = await db.prepare(GET_REQUEST).bind(owner, requestId).first();
    if (winner && winner.scheduled_at === planned && winner.digest === digest) return scheduleJSON({ ok:true, job:publicJob(winner) });
    return error('Ya existe una programación o publicación idéntica, o se alcanzó el límite de pendientes.', 409);
  } catch {
    // An ambiguous INSERT may have succeeded; keep staging intact for the worker/lifecycle rule.
    return error('No se pudo confirmar la operación. Vuelve a consultar la lista antes de repetirla.', 503);
  }
}
