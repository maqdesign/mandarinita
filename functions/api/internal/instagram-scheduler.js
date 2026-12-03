import { isAllowedEmail } from '../../_lib/session.js';
import { testCarousel } from '../../instagram-qa.js';
import { SITE_ORIGIN, verifyDispatch } from '../../_lib/instagram-scheduler-auth.js';
import { MAX_LATE_MS, MAX_PROCESSING_MS, scheduleConfigured, stagedSlides, scheduleJSON } from '../../_lib/instagram-schedule.js';

const PUBLISH_RECEIPTS = 'ig-publish-receipts/';
const TRANSIENT_PREFIX = 'ig-qa/';
const QUOTA_PER_DISPATCH = 2;
const MESSAGE = {
  published: 'Publicado en Instagram.',
  duplicate: 'Ese mismo carrusel ya estaba publicado en Instagram. No se duplicó.',
  failed: 'No se publicó en Instagram. Revisa la conexión o las imágenes antes de programar de nuevo.',
  late: 'La ventana de programación venció. No se publicó en Instagram.',
  removed: 'La autorización de la cuenta cambió. No se publicó en Instagram.',
  uncertain: 'No se pudo confirmar si se publicó. Revisa @mandarinita.art antes de repetir.'
};

async function cleanup(bucket, keys) {
  if (keys.length) await bucket.delete(keys).catch(() => {});
}

async function writeOutcome(db, job, status, message, media = {}) {
  return db.prepare("UPDATE instagram_schedule_jobs SET status=?, message=?, media_id=?, permalink=?, updated_at=? WHERE id=? AND attempt=? AND status='processing' RETURNING id")
    .bind(status, message, media.id || null, media.permalink || null, Date.now(), job.id, job.attempt).first();
}

async function processJob(db, bucket, env, job, relay = testCarousel) {
  const root = crypto.randomUUID().replaceAll('-', '');
  const aliases = [];
  const originalKeys = stagedSlides(job);
  const receiptKey = PUBLISH_RECEIPTS + job.digest;
  let receiptClaimed = false;
  let startedPublishing = false;
  let resolved = false;
  try {
    if (!isAllowedEmail(env, job.owner)) {
      resolved = Boolean(await writeOutcome(db, job, 'failed', MESSAGE.removed)); return;
    }
    for (let i = 0; i < originalKeys.length; i++) {
      const object = await bucket.get(originalKeys[i]);
      if (!object || !object.size || object.size > 8 * 1024 * 1024) throw new Error('schedule_media_missing');
      const alias = root + '/' + String(i + 1).padStart(2, '0') + '.jpg';
      const stored = await bucket.put(TRANSIENT_PREFIX + alias, await object.arrayBuffer(), { httpMetadata:{ contentType:'image/jpeg' } });
      if (!stored) throw new Error('schedule_temp_media_missing');
      aliases.push(alias);
    }
    // The same receipt key is shared with the immediate publisher. Only one can hold it.
    receiptClaimed = Boolean(await bucket.put(receiptKey, '{"pending":true}', { onlyIf:new Headers({ 'If-None-Match':'*' }) }));
    if (!receiptClaimed) {
      const stored = await bucket.get(receiptKey);
      const prior = stored && await stored.json().catch(() => null);
      resolved = Boolean(await writeOutcome(db, job, /^\d{1,32}$/.test(prior?.id || '') ? 'published' : 'uncertain',
        /^\d{1,32}$/.test(prior?.id || '') ? MESSAGE.duplicate : MESSAGE.uncertain, prior || {}));
      return;
    }
    const urls = aliases.map(alias => SITE_ORIGIN + '/instagram-qa?media=' + alias);
    if (Date.now() > job.scheduled_at + MAX_LATE_MS) {
      resolved = Boolean(await writeOutcome(db,job,'failed',MESSAGE.late)); return;
    }
    const result = await relay(env.META_INSTAGRAM_PRODUCTION_TOKEN.trim(), undefined, undefined, urls, {
      caption: job.caption,
      async beforePublish() {
        const now = Date.now();
        const live = await db.prepare("SELECT id FROM instagram_schedule_jobs WHERE id=? AND attempt=? AND status='processing' AND updated_at>=? AND scheduled_at<=? AND scheduled_at>=?")
          .bind(job.id,job.attempt,now - MAX_PROCESSING_MS,now,now - MAX_LATE_MS).first();
        if (!live || !isAllowedEmail(env, job.owner) || !scheduleConfigured(env)) throw new Error('schedule_fence_closed');
        // After this point an ambiguous response is never retried automatically.
        startedPublishing = true;
      }
    });
    if (startedPublishing && result.status === 'PUBLISHED' && /^\d{1,32}$/.test(result.id || '')) {
      const receipt = { id:result.id, permalink:result.permalink };
      await bucket.put(receiptKey, JSON.stringify(receipt)).catch(() => {});
      resolved = Boolean(await writeOutcome(db, job, 'published', MESSAGE.published, receipt));
    } else {
      resolved = Boolean(await writeOutcome(db, job, startedPublishing ? 'uncertain' : 'failed', startedPublishing ? MESSAGE.uncertain : MESSAGE.failed));
    }
  } catch {
    resolved = Boolean(await writeOutcome(db, job, startedPublishing ? 'uncertain' : 'failed', startedPublishing ? MESSAGE.uncertain : MESSAGE.failed).catch(() => null));
  } finally {
    await cleanup(bucket, aliases.map(alias => TRANSIENT_PREFIX + alias));
    if (receiptClaimed && !startedPublishing) await cleanup(bucket, [receiptKey]);
    if (resolved) await cleanup(bucket, originalKeys);
  }
}

// No caller may name a job, alter content, force a retry, or bypass the due-time condition.
export async function runDue(env, relay = testCarousel) {
  const db = env.META_INSTAGRAM_SCHEDULE_DB;
  const bucket = env.META_INSTAGRAM_PRODUCTION_MEDIA;
  const now = Date.now();
  await db.prepare("INSERT INTO instagram_scheduler_heartbeat (slot,checked_at) VALUES (1,?) ON CONFLICT(slot) DO UPDATE SET checked_at=MAX(checked_at,excluded.checked_at)").bind(now).run();
  const expired = await db.prepare("UPDATE instagram_schedule_jobs SET status='failed', updated_at=?, message=? WHERE id IN (SELECT id FROM instagram_schedule_jobs WHERE status='scheduled' AND scheduled_at<? LIMIT 30) RETURNING id,slide_count")
    .bind(now,MESSAGE.late,now - MAX_LATE_MS).all();
  const abandoned = await db.prepare("UPDATE instagram_schedule_jobs SET status='uncertain', updated_at=?, message=? WHERE id IN (SELECT id FROM instagram_schedule_jobs WHERE status='processing' AND updated_at<? LIMIT 30) RETURNING id,slide_count")
    .bind(now,MESSAGE.uncertain,now - MAX_PROCESSING_MS).all();
  await cleanup(bucket, [...expired.results,...abandoned.results].flatMap(stagedSlides));
  const due = await db.prepare("SELECT id FROM instagram_schedule_jobs WHERE status='scheduled' AND scheduled_at<=? AND scheduled_at>=? ORDER BY scheduled_at,created_at LIMIT 8")
    .bind(now,now - MAX_LATE_MS).all();
  let processed = 0;
  for (const {id} of due.results) {
    if (processed >= QUOTA_PER_DISPATCH) break;
    const when = Date.now();
    const job = await db.prepare("UPDATE instagram_schedule_jobs SET status='processing',attempt=?,updated_at=?,message='Publicación en curso.' WHERE id=? AND status='scheduled' AND scheduled_at<=? AND scheduled_at>=? RETURNING *")
      .bind(crypto.randomUUID(),when,id,when,when - MAX_LATE_MS).first();
    if (!job) continue;
    await processJob(db,bucket,env,job,relay);
    processed++;
  }
  return processed;
}

export async function onRequest({ request, env }) {
  if (!await verifyDispatch(request,env.META_INSTAGRAM_SCHEDULER_SECRET).catch(() => false)) {
    return new Response(null,{ status:404, headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'} });
  }
  if (!scheduleConfigured(env) || !String(env.MANDARINITA_SYNC_EMAIL || '').trim()) return scheduleJSON({ error:'scheduler_disabled' },503);
  try {
    return scheduleJSON({ ok:true, processed:await runDue(env) });
  } catch {
    console.error('mandarinita_instagram_scheduler_dispatch_failed');
    return scheduleJSON({ error:'scheduler_unavailable' },503);
  }
}
