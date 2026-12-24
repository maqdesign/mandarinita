// Shared editorial rules for finding gaps and reviewing an Instagram import.
export function episodeNumberOf(value) {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d{1,4}$/.test(value.trim()))) return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 9999 ? n : null;
}

export function isRecoveryPlaceholder(record) {
  return record?.type === 'comic' && record.status === 'review' && record.complete === false;
}

export function santoDomingoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/.test(value)) return '';
  const day = value.slice(0,10);
  const utc = new Date(day + 'T00:00:00Z');
  const date = new Date(value);
  if (!Number.isFinite(utc.getTime()) || utc.toISOString().slice(0,10) !== day || !Number.isFinite(date.getTime())) return '';
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone:'America/Santo_Domingo', year:'numeric', month:'2-digit', day:'2-digit'
  }).formatToParts(date).map(p => [p.type,p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function historicalGaps(episodes = [], placeholders = [], today) {
  const byNumber = new Map();
  for (const record of episodes) {
    const n = episodeNumberOf(record?.episodeNumber);
    if (!n || record.archiveListHidden) continue;
    const records = byNumber.get(n) || [];
    records.push(record);
    byNumber.set(n,records);
  }
  const visible = episodes.filter(e => !e.archiveListHidden && ['comic','reel'].includes(e.type) && e.complete === true &&
    (e.status === 'published' || (e.status === 'scheduled' && today && e.publishedAt && e.publishedAt <= today)) &&
    (!today || ((!e.unpublishAt || e.unpublishAt > today) && (!e.publishedAt || e.publishedAt <= today))));
  const numbers = visible.map(e => episodeNumberOf(e.episodeNumber)).filter(Boolean);
  if (!numbers.length) return [];
  const known = new Map();
  for (const p of placeholders) {
    const n = episodeNumberOf(p.episodeNumber);
    if (n) known.set(n, known.has(n) ? null : p.title);
  }
  const gaps = [];
  // Start from the first number of the comic, not from any filtered list.
  for (let n = 1, max = Math.max(...numbers); n < max; n++) {
    if (byNumber.has(n)) continue; // A scheduled or withdrawn issue isn't a recovery opportunity.
    gaps.push({number:n,title:known.get(n) || null});
  }
  return gaps;
}

const EXPLICIT = /(?:^|[^\p{L}\p{N}_])(?:episodio|episode|ep\.?)(?:\s*[:.#№-]?\s*)(\d{1,4})(?![\p{L}\p{N}_])/giu;
const HEADING = /^[^\p{L}\p{N}#]*(?:episodio|episode|ep\.?)(?:\s*[:.#№-]?\s*)(\d{1,4})(?![\p{L}\p{N}_])/iu;
const words = value => String(value || '').normalize('NFKD').replace(/\p{M}+/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function isInstagramRecovery(project) {
  if (!project) return false;
  if (project.instagramSource || /^ig-\d{1,32}$/.test(project.projectId || '')) return true;
  // Older files can retain an original link and imported photo layers, without
  // the import's metadata block. Editable copies deliberately clear the link.
  const hasImportedPhoto = project.panels?.some(panel => panel.items?.some(item => item?.type === 'image' && item.category === 'instagram'));
  return Boolean(hasImportedPhoto && project.editorialMetadata?.externalLinks?.some(link => {
    try {
      const url = new URL(link.url);
      return url.protocol === 'https:' && ['www.instagram.com','instagram.com','m.instagram.com'].includes(url.hostname)
        && !url.username && !url.password && !url.port && /^\/(?:p|reel|tv)\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname);
    } catch { return false; }
  }));
}

function titleKeys(title) {
  return (typeof title === 'string' ? [title] : [title?.es,title?.en])
    .map(words).filter(s => s.length >= 4 && !/^\d+$/.test(s) && !/^(?:episodio|episode|mandarinita|instagram|sin titulo)(?: \d+)?$/.test(s));
}

export function suggestRecovery(post, gaps = []) {
  const caption = String(post?.caption || '').slice(0,5000);
  const headings = caption.split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#')).slice(0,2);
  const explicit = [...new Set([...caption.matchAll(EXPLICIT)].map(m => episodeNumberOf(m[1])).filter(Boolean))];
  const leading = [...new Set(headings.map(line => episodeNumberOf(line.match(HEADING)?.[1])).filter(Boolean))];
  const number = leading.length === 1 && explicit.length === 1 ? leading[0] : null;
  if (explicit.length > 1) return null;
  const titles = headings.map(words);
  const titleMatches = gaps.filter(gap => titleKeys(gap.title).some(title => titles.some(line => (
    line === title || (title.includes(' ') && new RegExp(`^(?:episodio|episode|ep) ?0*${gap.number} +`).test(line) && (
      line.endsWith(' '+title) || line.includes(' '+title+' ')
    ))
  ))));
  if (titleMatches.length > 1 || (number && titleMatches.length && titleMatches[0].number !== number)
    || (explicit.length && !number && titleMatches.some(g => g.number !== explicit[0]))) return null;
  const gap = number ? gaps.find(g => g.number === number) : titleMatches[0];
  return gap ? {number:gap.number,reason:number ? 'number' : 'title'} : null;
}
