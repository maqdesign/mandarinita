import { isAllowedEmail, isAuthConfigured, json, readSession } from '../../_lib/session.js';

export async function onRequestGet({ request, env }) {
  if (!isAuthConfigured(env)) return json({ configured: false, user: null, canEditEpisodes: false, canUsePrivateTaller:false }, 200, { 'Cache-Control': 'private, no-store', Vary: 'Cookie' });
  const user = await readSession(request, env.SESSION_SECRET);
  const canUsePrivateTaller=Boolean(isAllowedEmail(env,user?.email));
  return json({ configured: true, user: user ? { login: user.login, email: user.email } : null,
    canUsePrivateTaller, canEditEpisodes: Boolean(env.MANDARINITA_PROJECTS && canUsePrivateTaller)
  }, 200, { 'Cache-Control': 'private, no-store', Vary: 'Cookie' });
}
