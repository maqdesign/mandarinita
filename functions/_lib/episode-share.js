import { publicEpisodeAvailable } from './episode-schedule.js';
import { existingShareRevisions } from './episode-share-backfill.js';

const releaseID = /^ep-(?:[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}|ig-\d{1,32})$/i;
const validRevision = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const safeText = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[char]));

export function episodeShareRequest(url, method) {
  if (method !== 'GET' || !['/episodios','/episodios.html','/episodios/'].includes(url.pathname)) return null;
  const id = url.searchParams.get('episode');
  return releaseID.test(id || '') ? { id, lang:url.searchParams.get('lang') === 'en' ? 'en' : 'es' } : null;
}

export function publishedEpisodeShare(url, record, { id, lang }) {
  if (!releaseID.test(id || '') || record?.id !== id || !publicEpisodeAvailable(record)
      || !validRevision.test(record.revision || '') || !Number.isInteger(record.episodeNumber)
      || !Array.isArray(record.panels) || record.panels.length < 1 || record.panels.length > 20) return null;
  const first = record.panels.find(panel => panel?.order === 1);
  if (!first) return null;
  const english = lang === 'en';
  const title = String((english ? record.title?.en : record.title?.es) || record.title?.es || record.title?.en || '').trim().slice(0,180);
  if (!title) return null;
  const count = record.panels.length;
  const canonical = new URL('/episodios', url);
  canonical.searchParams.set('episode',id);
  if (english) canonical.searchParams.set('lang','en');
  const isBackfill = !record.shareCover && existingShareRevisions[id] === record.revision;
  const hasJpeg = record.shareCover === true || isBackfill;
  const path = isBackfill
    ? `/assets/episode-previews/workshop-${id}.jpg?v=${record.revision}`
    : `/api/published-episodes/${id}/${hasJpeg ? 'share.jpg' : '1.png'}?v=${record.revision}`;
  return {
    title:`${english ? 'Episode' : 'Episodio'} ${record.episodeNumber} · ${title} — Mandarinita®`,
    summary:english ? `Read ${count} comic ${count===1?'panel':'panels'} from “${title}” in the Mandarinita archive.`
      : `Lee ${count===1?'la viñeta':`las ${count} viñetas`} de «${title}» en el archivo de Mandarinita.`,
    url:canonical.href,
    locale:english?'en_US':'es_DO',
    image:new URL(path,url).href,
    imageType:hasJpeg?'image/jpeg':'image/png',
    alt:String(first.alt?.[lang] || first.alt?.es || title).slice(0,300)
  };
}

export function episodeShareMarkup(meta) {
  const fields = [
    ['property','og:site_name','Mandarinita®'],['property','og:type','article'],
    ['property','og:url',meta.url],['property','og:locale',meta.locale],['property','og:title',meta.title],
    ['property','og:description',meta.summary],['property','og:image',meta.image],
    ['property','og:image:secure_url',meta.image],['property','og:image:type',meta.imageType],
    ['property','og:image:alt',meta.alt],['name','description',meta.summary],
    ['name','twitter:card','summary_large_image'],['name','twitter:title',meta.title],
    ['name','twitter:description',meta.summary],['name','twitter:image',meta.image],['name','twitter:image:alt',meta.alt]
  ];
  return `<title>${safeText(meta.title)}</title><link rel="canonical" href="${safeText(meta.url)}">`
    + fields.map(([attribute,key,value])=>`<meta ${attribute}="${key}" content="${safeText(value)}">`).join('');
}

export async function rewriteEpisodeShare(url, env, response, share) {
  if (!env.MANDARINITA_PROJECTS) return response;
  try {
    const object = await env.MANDARINITA_PROJECTS.get(`published/episodes/${share.id}/manifest.json`);
    const meta = object && publishedEpisodeShare(url, await object.json(), share);
    if (!meta) return response;
    return new HTMLRewriter()
      .on('head title, head link[rel="canonical"], head meta[name="description"], head meta[property^="og:"], head meta[name^="twitter:"]', {
        element(node) { node.remove(); }
      })
      .on('head',{ element(node) { node.append(episodeShareMarkup(meta), { html:true }); } })
      .transform(response);
  } catch (error) {
    console.error('Episode sharing metadata unavailable', { name:error?.name || 'Error' });
    return response;
  }
}
