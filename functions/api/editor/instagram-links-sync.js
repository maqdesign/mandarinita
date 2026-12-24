import { authorizeProjectRequest } from '../../_lib/projects.js';
import { json } from '../../_lib/session.js';
import { onRequestGet as loadEpisodes } from './episodes.js';
import { recoverSelectedInstagramMetadata } from './instagram-import.js';
import { readInstagramLinkDecisions } from './instagram-links.js';
import { matchInstagramEpisodes } from '../../../editor-instagram-matching.js';
import { INSTAGRAM_PUBLIC_ORIGIN, INSTAGRAM_PUBLIC_CACHE, MAX_VERIFIED_POSTS, EPISODE_ID,
  canonicalPermalink, readInstagramPublicIndex, privateDecisionIndex } from '../../_lib/instagram-public-links.js';

const MAX_REQUEST_BYTES = 4096;
const limit = 12;
const failed = (message,status) => json({error:message},status);

async function requested(request) {
  if (!request.body || Number(request.headers.get('Content-Length')) > MAX_REQUEST_BYTES
    || !/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) return null;
  let size = 0;
  const bounded = request.body.pipeThrough(new TransformStream({
    transform(chunk,controller) {
      size += chunk.byteLength;
      if (size > MAX_REQUEST_BYTES) throw Error('body_limit');
      controller.enqueue(chunk);
    }
  }));
  try {
    const data = await new Response(bounded).json();
    if (!Array.isArray(data?.selections) || !data.selections.length || data.selections.length > limit) return null;
    return data.selections;
  } catch { return null; }
}
const candidate = episode => episode?.status === 'published' && episode.type === 'comic' && episode.complete === true
  && episode.archiveListHidden !== true && Number.isInteger(episode.panelCount) && episode.panelCount > 0
  && EPISODE_ID.test(episode.id || '') && ['editor','catalog'].includes(episode.sourceType);
const signature = entries => JSON.stringify(entries);

export async function onRequestPost(context) {
  const { request,env } = context;
  const url = new URL(request.url);
  if (url.origin !== INSTAGRAM_PUBLIC_ORIGIN || url.search) return failed('No disponible en este entorno.',404);
  const auth = await authorizeProjectRequest(context,true);
  if (auth.response) return auth.response;
  const selections = await requested(request);
  if (!selections) return failed('Selecciona las publicaciones de la página actual.',400);
  let verified;
  try {
    verified = await recoverSelectedInstagramMetadata(env,auth.session.email,selections);
  } catch (error) {
    const status = [400,403,424,429,502].includes(error?.status) ? error.status : 502;
    return failed(status === 403 ? 'Actualiza la página de Instagram antes de sincronizar.'
      : 'No se pudieron verificar las publicaciones de Instagram.',status);
  }
  try {
    const bucket = env.MANDARINITA_PROJECTS;
    const archive = await loadEpisodes(context);
    if (!archive.ok) throw Error('episode_index_unavailable');
    const {episodes} = await archive.json();
    if (!Array.isArray(episodes)) throw Error('episode_index_invalid');
    const usable = episodes.filter(candidate);
    const decisions = await readInstagramLinkDecisions(bucket);
    const allowed = privateDecisionIndex(decisions);
    const now = Date.now();
    for (let attempt = 0; attempt < 4; attempt++) {
      const original = await readInstagramPublicIndex(bucket);
      const combined = new Map(original.posts.map(post => [post.id,post]));
      for (const post of verified) {
        const permalink = canonicalPermalink(post.permalink);
        if (!permalink) throw Error('invalid_canonical_permalink');
        const last = combined.get(post.id);
        if (last?.caption === post.caption && last?.permalink === permalink && (last.publishedAt || null) === post.publishedAt) continue;
        combined.set(post.id,{ id:post.id,caption:post.caption,permalink,publishedAt:post.publishedAt,verifiedAt:now });
      }
      const posts = [...combined.values()].sort((a,b) => b.verifiedAt-a.verifiedAt || a.id.localeCompare(b.id)).slice(0,MAX_VERIFIED_POSTS);
      // A previously automatic pair stays eligible if later confirmed manually unchanged.
      // Manually making a novel pair is not. A conflicting manual pair reserves both ends.
      const matches = matchInstagramEpisodes(posts,usable,decisions.filter(d=>d.decision === 'rejected')).matches;
      const links = matches.map(({post,episode,reason}) => ({
        episodeId:episode.id,postId:post.id,permalink:post.permalink,sourceType:episode.sourceType,reason
      })).filter(allowed);
      const prior = new Map(original.links.map(link => [link.episodeId,link.permalink]));
      const current = new Map(links.map(link => [link.episodeId,link.permalink]));
      const updated = [...new Set([...prior.keys(),...current.keys()])].filter(id => prior.get(id)!==current.get(id)).length;
      if (signature(posts) === signature(original.posts) && signature(links) === signature(original.links)) {
        return json({ok:true,updated:0,matched:links.length});
      }
      const stored = await bucket.put(INSTAGRAM_PUBLIC_CACHE,JSON.stringify({schemaVersion:1,posts,links}),{
        onlyIf:original.when,httpMetadata:{contentType:'application/json; charset=utf-8',cacheControl:'private, no-store'}
      });
      if (stored) return json({ok:true,updated,matched:links.length});
    }
    return failed('La lista cambió durante la sincronización. Inténtalo otra vez.',409);
  } catch {
    return failed('No se pudo sincronizar la lista privada de enlaces.',503);
  }
}
