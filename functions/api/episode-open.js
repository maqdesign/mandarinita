import { analyticsDay } from '../_lib/analytics.js';
import { publicEpisodeAvailable, episodeWindowStatus } from '../_lib/episode-schedule.js';
const validId = /^ep-[a-zA-Z0-9_-]{1,96}$/;
const automation = /bot\b|crawler|spider|curl\/|wget\/|headlesschrome|lighthouse|facebookexternalhit|facebookcatalog|meta-external|slackbot/i;
let catalogPromise, cacheUntil = 0;
const noContent = () => new Response(null, { status: 204, headers: {'Cache-Control':'no-store'} });

async function curatedIndex(env, request) {
  if (!catalogPromise || Date.now() > cacheUntil) {
    cacheUntil = Date.now() + 60000;
    const catalogRequest=new Request(new URL('/episodes.json', request.url),{headers:{Accept:'application/json'}});
    catalogPromise = (env.ASSETS?.fetch ? env.ASSETS.fetch(catalogRequest) : fetch(catalogRequest, { redirect:'error' })).then(async r => {
      if (!r.ok) throw Error('catalog');
      const data = await r.json();
      if (data.schemaVersion !== 1 || data.editorialPolicy !== 'manual-approval' || !Array.isArray(data.episodes)) throw Error('catalog');
      return new Map(data.episodes.filter(entry => validId.test(entry.id || '')).map(entry => [entry.id, entry]));
    }).catch(error => { console.error('Reader catalog unavailable',{name:error?.name||'Error'}); cacheUntil = Date.now() + 30000; return new Map(); });
  }
  return catalogPromise;
}
async function publicID(env, request, id) {
  const entry = (await curatedIndex(env, request)).get(id);
  if (entry) {
    let current = entry;
    if (env.MANDARINITA_PROJECTS) {
      const override = await env.MANDARINITA_PROJECTS.get('published/episodes/overrides/' + id + '.json');
      if (override) current = {...entry, ...(await override.json())};
    }
    return current.complete === true && Array.isArray(entry.panels) && entry.panels.length > 0
      && ['comic','reel'].includes(entry.type) && episodeWindowStatus(current) === 'published';
  }
  if (!env.MANDARINITA_PROJECTS) return false;
  const object = await env.MANDARINITA_PROJECTS.get('published/episodes/' + id + '/manifest.json');
  if (!object) return false;
  const record = await object.json();
  return record?.id === id && publicEpisodeAvailable(record) && Array.isArray(record.panels) && record.panels.length > 0;
}
export async function onRequestPost({request,env}) {
  const url = new URL(request.url);
  if (url.origin !== 'https://mandarinita.art' || request.headers.get('Origin') !== url.origin || request.headers.get('Sec-Fetch-Site') === 'cross-site' || automation.test(request.headers.get('User-Agent') || '')) return noContent();
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json' || !env.MANDARINITA_INBOX) return noContent();
  try {
    const reader = request.body?.getReader(); if (!reader) return noContent();
    const fragments=[]; let length=0;
    for (;;) {const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>256){await reader.cancel();return noContent();}fragments.push(value);}
    const bytes = new Uint8Array(length); let offset=0;for(const f of fragments){bytes.set(f,offset);offset+=f.byteLength;}
    const event = JSON.parse(new TextDecoder().decode(bytes));
    if (!event || typeof event.id !== 'string' || !validId.test(event.id)) return noContent();
    const keys=Object.keys(event), action=event.action;
    const legacy=keys.length===1 && keys[0]==='id';
    if (!legacy && (keys.length!==2 || !keys.includes('action') || !['open','open-long','finish','next'].includes(action))) return noContent();
    if (!(await publicID(env,request,event.id))) return noContent();
    const db=env.MANDARINITA_INBOX,day=analyticsDay();
    if (legacy || action==='open' || action==='open-long') {
      await db.prepare('INSERT INTO public_episode_opens_daily (day, episode_id, opens) VALUES (?, ?, 1) ON CONFLICT(day, episode_id) DO UPDATE SET opens = opens + 1').bind(day,event.id).run();
    }
    if (!legacy) {
      const counts={'open':[1,0,0,0],'open-long':[1,1,0,0],finish:[0,0,1,0],next:[0,0,0,1]}[action];
      await db.prepare('INSERT INTO public_episode_engagement_daily (day,episode_id,tracked_opens,eligible_opens,finishes,nexts) VALUES (?,?,?,?,?,?) ON CONFLICT(day,episode_id) DO UPDATE SET tracked_opens=tracked_opens+excluded.tracked_opens,eligible_opens=eligible_opens+excluded.eligible_opens,finishes=finishes+excluded.finishes,nexts=nexts+excluded.nexts').bind(day,event.id,...counts).run();
    }
  } catch (error) { console.error('Reader metric write unavailable',{name:error?.name||'Error'}); /* No identifiers or raw request data. */ }
  return noContent();
}
