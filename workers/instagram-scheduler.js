import { DISPATCH_PATH, SITE_ORIGIN, signDispatch, schedulerSecretReady } from '../functions/_lib/instagram-scheduler-auth.js';

async function record(env, checkedAt, phase, status = null) {
  try {
    await env.META_INSTAGRAM_SCHEDULE_DB?.prepare(
      'INSERT INTO instagram_scheduler_dispatch (slot,checked_at,phase,http_status) VALUES (1,?,?,?) ON CONFLICT(slot) DO UPDATE SET checked_at=excluded.checked_at,phase=excluded.phase,http_status=excluded.http_status WHERE excluded.checked_at >= instagram_scheduler_dispatch.checked_at'
    ).bind(checkedAt,phase,status).run();
  } catch { /* Diagnostics must not stop a confirmed job. */ }
}

// Cron-only, no HTTP handler or public Worker host.
export default {
  async scheduled(_event, env) {
    const checkedAt = Date.now();
    let phase = 'missing_secret', status = null;
    try {
      if (!schedulerSecretReady(env.META_INSTAGRAM_SCHEDULER_SECRET)) throw new Error();
      phase = 'signing';
      const headers = await signDispatch(env.META_INSTAGRAM_SCHEDULER_SECRET);
      phase = 'fetch';
      const response = await fetch(SITE_ORIGIN + DISPATCH_PATH, {
        method:'POST', headers, redirect:'manual', signal:AbortSignal.timeout(220000)
      });
      status = response.status;
      phase = 'http';
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.ok !== true) {
        if (['scheduler_disabled','scheduler_unavailable'].includes(result?.error)) phase = result.error;
        throw new Error();
      }
      phase = 'ok';
    } catch {
      throw new Error('mandarinita_instagram_scheduler_' + phase + (status ? '_' + status : ''));
    } finally { await record(env, checkedAt, phase, status); }
  }
};
