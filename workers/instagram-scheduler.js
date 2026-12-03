import { DISPATCH_PATH, SITE_ORIGIN, signDispatch } from '../functions/_lib/instagram-scheduler-auth.js';

// Run from Cloudflare Cron Triggers, not from a browser. Do not expose workers.dev or any HTTP route.
export default {
  async scheduled(_event, env) {
    const headers = await signDispatch(env.META_INSTAGRAM_SCHEDULER_SECRET);
    const response = await fetch(SITE_ORIGIN + DISPATCH_PATH, {
      method:'POST', headers, redirect:'error', signal:AbortSignal.timeout(220000)
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.ok !== true) throw new Error('mandarinita_instagram_scheduler_dispatch_failed');
  }
};
