import { allowedEmails, isAuthConfigured, makeSessionCookie } from '../../../_lib/session.js';

function cookie(request, name) {
  return (request.headers.get('Cookie') || '').split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`))?.slice(name.length + 1) || '';
}

function authError(request, reason, clearStateCookie = '') {
  const url = new URL('/github-auth-error.html', request.url);
  url.searchParams.set('reason', reason);
  const headers = new Headers({ Location: url.toString(), 'Cache-Control': 'no-store' });
  if (clearStateCookie) headers.append('Set-Cookie', clearStateCookie);
  return new Response(null, { status: 303, headers });
}

export async function onRequestGet({ request, env }) {
  if (!isAuthConfigured(env)) return authError(request, 'not-configured');
  const url = new URL(request.url);
  const state = url.searchParams.get('state') || '';
  const validStateShape = /^[A-Za-z0-9_-]{43}$/.test(state);
  const stateCookieName = validStateShape ? `mandarinita_oauth_${state}` : '';
  const area = stateCookieName ? cookie(request, stateCookieName) : '';
  const clearStateCookie = stateCookieName
    ? `${stateCookieName}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`
    : '';
  if (!stateCookieName || !['admin', 'editor'].includes(area)) {
    console.warn('GitHub OAuth state validation failed', {
      hasState: Boolean(state), validStateShape, matchingCookiePresent: Boolean(area), host: url.hostname
    });
    return authError(request, validStateShape ? 'cookies' : 'expired', clearStateCookie);
  }
  if (url.searchParams.has('error')) return new Response(null, { status: 303, headers: {
    Location: new URL('/github-auth-error.html?reason=cancelled', request.url).toString(),
    'Set-Cookie': clearStateCookie, 'Cache-Control': 'no-store'
  } });

  const code = url.searchParams.get('code');
  if (!code) return authError(request, 'missing-code', clearStateCookie);
  const callback = new URL('/api/auth/github/callback', request.url).toString();
  let tokenResponse;
  try {
    tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID.trim(), client_secret: env.GITHUB_CLIENT_SECRET.trim(), code, redirect_uri: callback })
    });
  } catch (error) {
    console.error('GitHub OAuth token exchange request failed', { name: error?.name || 'Error' });
    return authError(request, 'network', clearStateCookie);
  }
  const token = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || !token.access_token) {
    console.error('GitHub OAuth token exchange failed', {
      status: tokenResponse.status, error: typeof token.error === 'string' ? token.error : 'unknown',
      requestId: tokenResponse.headers.get('x-github-request-id') || undefined
    });
    const reason = token.error === 'incorrect_client_credentials' ? 'oauth-config'
      : token.error === 'redirect_uri_mismatch' ? 'oauth-redirect'
      : token.error === 'bad_verification_code' ? 'oauth-code'
      : token.error === 'unverified_user_email' ? 'oauth-email'
      : 'oauth-exchange';
    return new Response(null, { status: 303, headers: {
      Location: new URL(`/github-auth-error.html?reason=${reason}`, request.url).toString(),
      'Set-Cookie': clearStateCookie, 'Cache-Control': 'no-store'
    } });
  }

  const headers = { Authorization: `Bearer ${token.access_token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Mandarinita-Editor' };
  const [userResponse, emailsResponse] = await Promise.all([
    fetch('https://api.github.com/user', { headers }), fetch('https://api.github.com/user/emails', { headers })
  ]);
  if (!userResponse.ok || !emailsResponse.ok) return authError(request, 'verify', clearStateCookie);
  const [user, emails] = await Promise.all([userResponse.json(), emailsResponse.json()]);
  const permittedEmails = allowedEmails(env);
  const verified = emails.find(entry => entry.verified && permittedEmails.includes(entry.email.trim().toLowerCase()));
  if (!verified) return new Response(null, { status: 303, headers: {
    Location: new URL('/github-auth-error.html?reason=not-authorized', request.url).toString(),
    'Set-Cookie': clearStateCookie, 'Cache-Control': 'no-store'
  } });

  const sessionCookie = await makeSessionCookie({ login: user.login, email: verified.email.trim().toLowerCase() }, env.SESSION_SECRET);
  const destination = area === 'admin' ? '/admin.html' : '/editor.html?github=connected';
  const response = new Response(null, { status: 303, headers: { Location: new URL(destination, request.url).toString(), 'Cache-Control': 'no-store' } });
  response.headers.append('Set-Cookie', sessionCookie);
  response.headers.append('Set-Cookie', clearStateCookie);
  return response;
}
