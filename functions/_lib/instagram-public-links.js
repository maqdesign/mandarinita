import { episodeMoment, santoDomingoMinute } from './episode-schedule.js';
import { normalizedInstagramPermalink } from '../../editor-instagram-matching.js';

export const INSTAGRAM_PUBLIC_CACHE = 'users/mauricio/editor-private/instagram-public-links.v1.json';
export const INSTAGRAM_PUBLIC_ORIGIN = 'https://mandarinita.art';
export const MEDIA_ID = /^\d{1,32}$/;
export const EPISODE_ID = /^ep-[A-Za-z0-9_-]{1,96}$/;
export const MAX_VERIFIED_POSTS = 300;
export const MAX_PUBLIC_LINK_QUERY = 36;
const reasons = new Set(['identity','permalink','number-and-title','title-and-date']);
const type = value => value === 'editor' || value === 'catalog';
export const canonicalPermalink = value => {
  const code = normalizedInstagramPermalink(value);
  return code ? 'https://www.instagram.com/p/' + code + '/' : '';
};

export async function readInstagramPublicIndex(bucket) {
  const object = await bucket.get(INSTAGRAM_PUBLIC_CACHE);
  if (!object) return { posts:[], links:[], when:new Headers({'If-None-Match':'*'}) };
  const data = await object.json();
  const etag = object.httpEtag || (object.etag && '"' + object.etag + '"');
  if (!etag || data?.schemaVersion !== 1 || !Array.isArray(data.posts) || !Array.isArray(data.links)
    || data.posts.length > MAX_VERIFIED_POSTS || data.links.length > MAX_VERIFIED_POSTS
    || !data.posts.every(post => typeof post?.id === 'string' && MEDIA_ID.test(post.id) && post.permalink && canonicalPermalink(post.permalink) === post.permalink
      && typeof post.caption === 'string' && post.caption.length <= 4000 && Number.isFinite(post.verifiedAt)
      && (post.publishedAt == null || (typeof post.publishedAt === 'string' && post.publishedAt.length <= 32 && Number.isFinite(Date.parse(post.publishedAt)))))
    || !data.links.every(link => typeof link?.episodeId === 'string' && EPISODE_ID.test(link.episodeId)
      && typeof link.postId === 'string' && MEDIA_ID.test(link.postId) && type(link.sourceType)
      && reasons.has(link.reason) && link.permalink && canonicalPermalink(link.permalink) === link.permalink)) {
    throw Error('invalid_instagram_public_index');
  }
  const posts = new Map(data.posts.map(post=>[post.id,post.permalink]));
  if (posts.size !== data.posts.length || new Set(data.links.map(link=>link.episodeId)).size !== data.links.length
    || new Set(data.links.map(link=>link.postId)).size !== data.links.length
    || data.links.some(link=>posts.get(link.postId)!==link.permalink)) throw Error('unverified_instagram_public_link');
  return { posts:data.posts,links:data.links,when:new Headers({'If-Match':etag}) };
}

export function privateDecisionIndex(decisions) {
  const rejected = new Set(), postLinks = new Map(), episodeLinks = new Map();
  for (const decision of decisions) {
    const { postId,episodeId } = decision;
    if (decision.decision === 'rejected') rejected.add(postId + '/' + episodeId);
    else if (decision.decision === 'linked') {
      const post = postLinks.get(postId) || new Set(), episode = episodeLinks.get(episodeId) || new Set();
      post.add(episodeId);episode.add(postId);
      postLinks.set(postId,post);episodeLinks.set(episodeId,episode);
    }
  }
  return ({postId,episodeId}) => {
    const post = postLinks.get(postId), episode = episodeLinks.get(episodeId);
    return !rejected.has(postId + '/' + episodeId)
      && (!post || (post.size === 1 && post.has(episodeId)))
      && (!episode || (episode.size === 1 && episode.has(postId)));
  };
}

// A human-confirmed pair may differ from the automatic matcher. Require
// the exact post in the account-verified index and fail closed on ambiguity.
export function publicLinkCandidates(index, decisions, ids) {
  const allowed=privateDecisionIndex(decisions);
  const verified=new Map(index.posts.map(post=>[post.id,post.permalink]));
  const candidates=new Map();
  const wants=id=>!ids||ids.has(id);
  for(const decision of decisions){
    if(decision.decision!=='linked'||!wants(decision.episodeId)||!allowed(decision))continue;
    const permalink=verified.get(decision.postId);
    if(!permalink)continue;
    candidates.set(decision.episodeId,{episodeId:decision.episodeId,postId:decision.postId,permalink,sourceType:'confirmed'});
  }
  for(const link of index.links){
    if(wants(link.episodeId)&&allowed(link)&&!candidates.has(link.episodeId))candidates.set(link.episodeId,link);
  }
  return [...candidates.values()].slice(0,MAX_PUBLIC_LINK_QUERY);
}

async function initialCatalog(env) {
  const url = INSTAGRAM_PUBLIC_ORIGIN + '/episodes.json';
  const headers = { Accept:'application/json' };
  // Pages serves one current static artifact; never call Meta, list buckets or crawl the site here.
  const response = env.ASSETS?.fetch ? await env.ASSETS.fetch(new Request(url,{headers}))
    : await fetch(url,{headers,redirect:'error'});
  if (!response.ok) throw Error('public_episode_index_unavailable');
  const { episodes } = await response.json();
  if (!Array.isArray(episodes)) throw Error('invalid_public_episode_index');
  const map = new Map();
  for (const episode of episodes) {
    if (typeof episode?.id !== 'string' || !EPISODE_ID.test(episode.id)) continue;
    map.set(episode.id,map.has(episode.id) ? null : episode);
  }
  return map;
}

function eligible(base, override, minute) {
  if (!base || base.complete !== true || base.type !== 'comic'
    || !Array.isArray(base.panels) || !base.panels.length || base.archiveListHidden === true
    || override?.archiveListHidden === true || (override && override.id !== base.id)) return false;
  const status = override?.status || base.status;
  const published = override?.publishedAt || base.publishedAt;
  const retire = override?.unpublishAt || base.unpublishAt;
  if ((published && !/^\d{4}-\d\d-\d\d$/.test(published)) || (retire && !/^\d{4}-\d\d-\d\d$/.test(retire))) return false;
  const start = episodeMoment(published, override?.publishTime || base.publishTime);
  const end = episodeMoment(retire, override?.unpublishTime || base.unpublishTime);
  if (end && end <= minute) return false;
  return (status === 'published' && (!start || start <= minute))
    || (status === 'scheduled' && !!start && start <= minute);
}

export async function stillPublicEpisodeLinks(env, records, now = new Date()) {
  if (records.length > MAX_PUBLIC_LINK_QUERY) throw Error('instagram_visibility_batch_limit');
  const bucket = env.MANDARINITA_PROJECTS;
  const catalog = records.some(entry => entry.sourceType === 'catalog' || entry.sourceType === 'confirmed') ? await initialCatalog(env) : null;
  const minute = santoDomingoMinute(now);
  const links = {};
  // Bounded point reads keep visitor traffic off both the private catalog listing and the Meta API.
  for (let offset = 0; offset < records.length; offset += 4) {
    await Promise.all(records.slice(offset,offset+4).map(async record => {
      const { episodeId,sourceType } = record;
      let base, override;
      if (sourceType === 'catalog' || (sourceType === 'confirmed' && catalog?.has(episodeId))) {
        base = catalog?.get(episodeId);
        if (!base) return;
        const stored = await bucket.get('published/episodes/overrides/' + episodeId + '.json');
        if (stored) override = await stored.json();
      } else {
        const stored = await bucket.get('published/episodes/' + episodeId + '/manifest.json');
        if (stored) base = await stored.json();
      }
      if (base?.id === episodeId && eligible(base,override,minute)) links[episodeId] = record.permalink;
    }));
  }
  return links;
}
