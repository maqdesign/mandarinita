import { isAuthConfigured, json, readSession } from '../../_lib/session.js';

export async function onRequestGet({ request, env }) {
  if (!isAuthConfigured(env)) return json({ error: 'La administración privada no está configurada.' }, 503);
  const session = await readSession(request, env.SESSION_SECRET);
  if (!session || session.email !== env.MANDARINITA_SYNC_EMAIL.trim().toLowerCase()) {
    return json({ error: 'Inicia sesión con tu cuenta autorizada de GitHub.' }, 401);
  }
  const db = env.MANDARINITA_INBOX;
  if (!db) return json({ error: 'No hay base de datos conectada.' }, 503);
  const now = new Date().toISOString();
  // Read counts only. The landing page never requests the private messages.
  const [banners, inbox] = await Promise.allSettled([
    db.prepare(`SELECT
      COALESCE(SUM(CASE WHEN enabled=1 AND (starts_at='' OR starts_at<=?) AND (ends_at='' OR ends_at>?) THEN 1 ELSE 0 END),0) AS active,
      COALESCE(SUM(CASE WHEN enabled=1 AND starts_at>? AND (ends_at='' OR ends_at>starts_at) THEN 1 ELSE 0 END),0) AS scheduled
      FROM hero_banners`).bind(now, now, now).first(),
    db.prepare("SELECT COUNT(*) AS new_count FROM inquiries WHERE status='new'").first()
  ]);
  if (banners.status === 'rejected' || inbox.status === 'rejected') {
    console.error('Could not read one or more Admin summary counters');
  }
  return json({
    banners: banners.status === 'fulfilled' && banners.value ? {
      active: Number(banners.value.active), scheduled: Number(banners.value.scheduled)
    } : null,
    inbox: inbox.status === 'fulfilled' && inbox.value ? { new: Number(inbox.value.new_count) } : null
  });
}
