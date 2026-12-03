// Conservative private editorial matching. No network, title guesses, or writes.
const EXPLICIT_NUMBER = /(?:^|[^\p{L}\p{N}_])(?:episodio|episode|ep\.?)(?:\s*[:.#№-]\s*|\s+|\s*(?=\d))(\d{1,4})(?![\p{L}\p{N}_])/giu;
const HEADING_PREFIX = /^(?:[^\p{L}\p{N}#]*)(?:(?:episodio|episode|ep\.?)[\s:.#№-]*|#\s*)(\d{1,4})(?![\p{L}\p{N}_])/iu;
const LOCAL_DATE = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santo_Domingo',year:'numeric',month:'2-digit',day:'2-digit'});
const GENERIC_TITLE = new Set(['a','an','and','de','del','el','en','episodio','episode','la','las','los','mandarinita','new','nuevo','nueva','para','post','prueba','sin','test','the','titulo','untitled','y']);

export function normalizedInstagramPermalink(input) {
  if (typeof input !== 'string') return '';
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' || url.port || url.username || url.password
      || !/^(?:(?:www|m)\.)?instagram\.com$/i.test(url.hostname)) return '';
    return url.pathname.match(/^\/(?:p|reel|tv)\/([A-Za-z0-9_-]{2,40})\/?$/i)?.[1] || '';
  } catch { return ''; }
}

function number(value) {
  if (typeof value === 'string' && !/^\d{1,4}$/.test(value.trim())) return null;
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric > 0 && numeric <= 9999 ? numeric : null;
}
function numberClaims(post) {
  const extracted = [...(typeof post.caption === 'string' ? post.caption : '').matchAll(EXPLICIT_NUMBER)]
    .map(match => number(match[1])).filter(Boolean);
  return new Set([...extracted, captionHeading(post).number, number(post.episodeNumber)].filter(Boolean));
}
function words(value) {
  return typeof value === 'string' ? value.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim() : '';
}
function titles(value) {
  if (typeof value === 'string') return [words(value)].filter(Boolean);
  if (!value || typeof value !== 'object') return [];
  return [...new Set([words(value.es),words(value.en)].filter(Boolean))];
}
function usefulTitle(title) {
  const names = title.split(' ');
  return title.length >= 5 && names.some(token => token.length >= 3 && !GENERIC_TITLE.has(token) && !/^\d+$/.test(token));
}
function captionHeading(post) {
  const line = String(post.caption || '').split(/\r?\n/).map(line => line.trim()).find(Boolean) || '';
  const prefix = line.match(HEADING_PREFIX);
  return {number:number(prefix?.[1]),title:words((prefix ? line.slice(prefix[0].length) : line)
    .replace(/(?:\s+[·|–—]\s+)?(?:#|https?:\/\/).*$/u,''))};
}
function validTitle(title) {
  return title.split(' ').some(token => token.length >= 3 && !GENERIC_TITLE.has(token) && /\p{L}/u.test(token));
}
function sameOriginalDate(post,episode) {
  return typeof post.publishedAt === 'string' && /^\d{4}-\d\d-\d\dT/.test(post.publishedAt)
    && Number.isFinite(Date.parse(post.publishedAt)) && LOCAL_DATE.format(new Date(post.publishedAt)) === episode.publishedAt;
}
function titleCorroborates(post, episode) {
  const known = titles(episode.title);
  const provided = titles(post.title);
  // An explicit title is stronger than incidental words in a caption.
  if (provided.length) return provided.some(title => validTitle(title) && known.includes(title));
  const heading = captionHeading(post);
  if (heading.number === number(episode.episodeNumber) && validTitle(heading.title) && known.includes(heading.title)) return true;
  const candidates = known.filter(usefulTitle);
  if (!candidates.length) return false;
  const caption = ' ' + words(String(post.caption || '').replace(/https?:\/\/\S+|#[\p{L}\p{N}_]+/gu, ' ')) + ' ';
  const n = number(episode.episodeNumber);
  return candidates.some(title => {
    if (title.includes(' ')) return caption.includes(' ' + title + ' ');
    const heading = new RegExp(' (?:episodio|episode|ep) ?0*' + n + ' ' + title + ' ');
    return heading.test(caption);
  });
}
function mediaId(value) {
  return (typeof value === 'string' || Number.isSafeInteger(value)) && /^\d{1,32}$/.test(String(value)) ? String(value) : '';
}
function references(episode) {
  const ids = new Set([episode.instagramMediaId, episode.source?.instagramMediaId].map(mediaId).filter(Boolean));
  const codes = new Set([episode.instagramPermalink, episode.source?.instagramPermalink].map(normalizedInstagramPermalink).filter(Boolean));
  // Episodes published from the Taller can preserve the original post as an editorial
  // external link, not yet as a first-class source. Do not override explicit provenance.
  if (!codes.size && !ids.size) {
    const external = [episode.externalLinks,episode.source?.externalLinks].flatMap(list => Array.isArray(list) ? list : []);
    const known = external.filter(link => /^(?:instagram|publicaci[oó]n original en instagram)$/i.test(String(link?.label || '').trim()));
    for (const link of known.length ? known : external) {
      const match = normalizedInstagramPermalink(link?.url);
      if (match) codes.add(match);
    }
  }
  return {ids,codes};
}
function conflicts(post, ref) {
  const id = mediaId(post.id);
  const code = normalizedInstagramPermalink(post.permalink);
  return ref.ids.size > 1 || ref.codes.size > 1
    || Boolean(id && ref.ids.size && !ref.ids.has(id)) || Boolean(code && ref.codes.size && !ref.codes.has(code));
}
function byId(values) {
  const index = new Map();
  const duplicateIds = new Set();
  for (const value of values || []) {
    const id = typeof value?.id === 'string' || Number.isSafeInteger(value?.id) ? String(value.id) : '';
    if (!id) continue;
    if (index.has(id)) {
      if (index.get(id) !== value) duplicateIds.add(id);
    } else index.set(id,value);
  }
  return { index, duplicateIds };
}
const pair = (postId,episodeId) => JSON.stringify([String(postId),String(episodeId)]);

export function matchInstagramEpisodes(posts, episodes, links = []) {
  const feed = byId(posts);
  const archive = byId(episodes);
  const refs = new Map([...archive.index].map(([id,episode]) => [id,references(episode)]));
  const rejected = new Set();
  const manual = new Map();
  const occupied = new Set();
  const results = new Map();
  const ambiguous = new Set();
  const records = [...feed.index];
  function accept(postId, episodeId, reason) {
    results.set(postId,{ post:feed.index.get(postId),episode:archive.index.get(episodeId),reason });
    occupied.add(episodeId);
  }
  for (const decision of links || []) {
    if (!decision?.postId || !decision?.episodeId) continue;
    const postId = String(decision.postId), episodeId = String(decision.episodeId);
    if (decision.decision === 'rejected') rejected.add(pair(postId,episodeId));
    if (decision.decision !== 'linked') continue;
    const candidates = manual.get(postId) || new Set();
    candidates.add(episodeId);
    manual.set(postId,candidates);
  }
  const manualCounts = new Map();
  for (const candidates of manual.values()) for (const episodeId of candidates) {
    manualCounts.set(episodeId, (manualCounts.get(episodeId) || 0) + 1);
  }
  for (const [postId,candidates] of manual) {
    // Reserve manual destinations even if the linked post is not present in the current page of the feed.
    for (const episodeId of candidates) occupied.add(episodeId);
    if (!feed.index.has(postId)) continue;
    const episodeId = [...candidates][0];
    if (candidates.size === 1 && archive.index.has(episodeId) && !archive.duplicateIds.has(episodeId)
      && !feed.duplicateIds.has(postId) && manualCounts.get(episodeId) === 1 && !rejected.has(pair(postId,episodeId))) {
      accept(postId,episodeId,'manual');
    } else ambiguous.add(postId);
  }
  const strongerPosts = new Set();
  function resolvePhase(candidates) {
    const quotas = new Map();
    for (const { episodeId } of candidates) quotas.set(episodeId, (quotas.get(episodeId) || 0) + 1);
    for (const { postId,episodeId,reason } of candidates) {
      if (occupied.has(episodeId) || quotas.get(episodeId) !== 1) ambiguous.add(postId);
      else accept(postId,episodeId,reason);
    }
  }
  const direct = [];
  for (const [postId,post] of records) {
    if (feed.duplicateIds.has(postId)) ambiguous.add(postId);
    if (manual.has(postId) || ambiguous.has(postId)) continue;
    const code = normalizedInstagramPermalink(post.permalink);
    const claims = [...refs.entries()].filter(([,ref]) => ref.ids.has(mediaId(post.id)) || (code && ref.codes.has(code)));
    if (!claims.length) continue;
    strongerPosts.add(postId);
    const [episodeId,ref] = claims[0];
    if (claims.length > 1 || archive.duplicateIds.has(episodeId) || conflicts(post,ref)) {
      ambiguous.add(postId); continue;
    }
    if (rejected.has(pair(postId,episodeId))) continue;
    direct.push({ postId,episodeId,reason:ref.ids.has(mediaId(post.id)) ? 'identity' : 'permalink' });
  }
  resolvePhase(direct);
  const byNumber = new Map();
  for (const [episodeId,episode] of archive.index) {
    const n = number(episode.episodeNumber);
    if (!n) continue;
    const ids = byNumber.get(n) || [];
    ids.push(episodeId);
    byNumber.set(n,ids);
  }
  const corroborated = [];
  for (const [postId,post] of records) {
    if (manual.has(postId) || strongerPosts.has(postId) || ambiguous.has(postId)) continue;
    const claims = numberClaims(post);
    if (claims.size > 1) { ambiguous.add(postId); continue; }
    const candidates = byNumber.get([...claims][0]) || [];
    if (candidates.length > 1) { ambiguous.add(postId); continue; }
    const episodeId = candidates[0];
    if (!episodeId || rejected.has(pair(postId,episodeId)) || !titleCorroborates(post,archive.index.get(episodeId))) continue;
    if (archive.duplicateIds.has(episodeId) || conflicts(post,refs.get(episodeId))) {
      ambiguous.add(postId); continue;
    }
    corroborated.push({ postId,episodeId,reason:'number-and-title' });
  }
  resolvePhase(corroborated);
  const historicalTitles = [];
  for (const [postId,post] of records) {
    if (results.has(postId) || manual.has(postId) || strongerPosts.has(postId) || ambiguous.has(postId) || numberClaims(post).size) continue;
    const {title} = captionHeading(post);
    if (!usefulTitle(title)) continue;
    const candidates = [...archive.index].filter(([,episode]) => sameOriginalDate(post,episode) && titles(episode.title).includes(title));
    if (candidates.length > 1) { ambiguous.add(postId); continue; }
    if (!candidates.length) continue;
    const [episodeId,episode] = candidates[0];
    if (rejected.has(pair(postId,episodeId))) continue;
    if (archive.duplicateIds.has(episodeId) || (byNumber.get(number(episode.episodeNumber)) || []).length !== 1 || conflicts(post,refs.get(episodeId))) {
      ambiguous.add(postId); continue;
    }
    historicalTitles.push({postId,episodeId,reason:'title-and-date'});
  }
  resolvePhase(historicalTitles);
  const matchedEpisodes = new Set([...results.values()].map(result => String(result.episode.id)));
  return {
    matches: records.filter(([id]) => results.has(id)).map(([id]) => results.get(id)),
    unmatchedPosts: records.filter(([id]) => !results.has(id)).map(([,post]) => post),
    unmatchedEpisodes: [...archive.index].filter(([id]) => !matchedEpisodes.has(id)).map(([,episode]) => episode),
    ambiguousPosts: records.filter(([id]) => ambiguous.has(id) && !results.has(id)).map(([,post]) => post)
  };
}
