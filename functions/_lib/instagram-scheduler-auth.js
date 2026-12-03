export const DISPATCH_PATH = '/api/internal/instagram-scheduler';
export const DISPATCH_WINDOW_MS = 90000;
export const SITE_ORIGIN = 'https://mandarinita.art';
const encode = new TextEncoder();
const key = secret => crypto.subtle.importKey('raw', encode.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const payload = timestamp => encode.encode(['mandarinita-instagram-scheduler-v1', 'POST', SITE_ORIGIN, DISPATCH_PATH, timestamp].join('\n'));
export function schedulerSecretReady(secret) {
  return typeof secret === 'string' && secret.length >= 32;
}
export async function signDispatch(secret, now = Date.now()) {
  if (!schedulerSecretReady(secret)) throw new Error('missing_scheduler_secret');
  const timestamp = String(now);
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', await key(secret), payload(timestamp)));
  return {
    'X-Mandarinita-Timestamp': timestamp,
    'X-Mandarinita-Signature': Array.from(signature, byte => byte.toString(16).padStart(2, '0')).join('')
  };
}
export async function verifyDispatch(request, secret, now = Date.now()) {
  if (!schedulerSecretReady(secret) || request.method !== 'POST') return false;
  const url = new URL(request.url);
  if (url.origin !== SITE_ORIGIN || url.pathname !== DISPATCH_PATH || url.search) return false;
  const length = request.headers.get('Content-Length');
  if (length !== null && length !== '0') return false;
  const timestamp = request.headers.get('X-Mandarinita-Timestamp') || '';
  const signature = request.headers.get('X-Mandarinita-Signature') || '';
  if (!/^\d{13}$/.test(timestamp) || !/^[a-f0-9]{64}$/.test(signature)
    || Math.abs(now - Number(timestamp)) > DISPATCH_WINDOW_MS) return false;
  const bytes = Uint8Array.from(signature.match(/../g), pair => parseInt(pair, 16));
  if (!await crypto.subtle.verify('HMAC', await key(secret), bytes, payload(timestamp))) return false;
  // A proxy can present an empty POST as an empty readable stream instead of null.
  // Check only authenticated requests and never accept a non-empty body.
  if (!request.body) return true;
  const reader = request.body.getReader();
  try {
    for (let i = 0; i < 2; i++) {
      const {value,done} = await reader.read();
      if (done) return true;
      if (value?.byteLength) return false;
    }
    return false;
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
