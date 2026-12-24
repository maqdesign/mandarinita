import { isAllowedEmail, isAuthConfigured, json, readSession } from '../../_lib/session.js';

export async function onRequestGet({ request, env }) {
  if (!isAuthConfigured(env)) return json({ configured: false, user: null, canEditEpisodes: false });
  const user = await readSession(request, env.SESSION_SECRET);
  return json({ configured: true, user: user ? { login: user.login, email: user.email } : null,
    canEditEpisodes: Boolean(env.MANDARINITA_PROJECTS && isAllowedEmail(env, user?.email))
  }, 200, { 'Cache-Control': 'private, no-store', Vary: 'Cookie' });
}
