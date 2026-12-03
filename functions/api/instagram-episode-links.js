import { readInstagramLinkDecisions } from './editor/instagram-links.js';
import { INSTAGRAM_PUBLIC_ORIGIN, EPISODE_ID, MAX_PUBLIC_LINK_QUERY, readInstagramPublicIndex,
  privateDecisionIndex, stillPublicEpisodeLinks } from '../_lib/instagram-public-links.js';

const output = links => Response.json({ links }, { headers:{ 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'X-Robots-Tag':'noindex, nofollow' } });

export async function onRequestGet({ request,env }) {
  const url = new URL(request.url);
  if (url.origin !== INSTAGRAM_PUBLIC_ORIGIN || !env.MANDARINITA_PROJECTS) return output({});
  let ids;
  if (url.searchParams.has('ids')) {
    const raw = url.searchParams.get('ids');
    if (!raw || raw.length > MAX_PUBLIC_LINK_QUERY * 101 || url.searchParams.getAll('ids').length !== 1) return output({});
    const parsed = raw.split(',');
    if (parsed.length > MAX_PUBLIC_LINK_QUERY || !parsed.every(id=>EPISODE_ID.test(id))) return output({});
    ids = new Set(parsed);
  }
  try {
    const bucket = env.MANDARINITA_PROJECTS;
    const index = await readInstagramPublicIndex(bucket);
    const shortlisted = (ids ? index.links.filter(match => ids.has(match.episodeId)) : index.links).slice(0,MAX_PUBLIC_LINK_QUERY);
    if (!shortlisted.length) return output({});
    const allowed = privateDecisionIndex(await readInstagramLinkDecisions(bucket));
    return output(await stillPublicEpisodeLinks(env,shortlisted.filter(allowed)));
  } catch {
    // If the current status or private decisions cannot be proven, expose no cached association.
    return output({});
  }
}
