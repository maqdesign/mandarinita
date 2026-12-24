import { analyticsDay } from '../../_lib/analytics.js';
import { isAuthConfigured, json, readSession } from '../../_lib/session.js';

const DAY_MS = 86400000;
const dayKey = date => date.toISOString().slice(0, 10);
const sum = (items, key) => items.reduce((total, item) => total + (item[key] || 0), 0);

export async function onRequestGet({ request, env }) {
  if (!isAuthConfigured(env)) return json({ error: 'La administración privada no está configurada.' }, 503);
  const session = await readSession(request, env.SESSION_SECRET);
  if (!session || session.email !== env.MANDARINITA_SYNC_EMAIL.trim().toLowerCase()) {
    return json({ error: 'Inicia sesión con tu cuenta autorizada de GitHub.' }, 401);
  }
  if (!env.MANDARINITA_INBOX) return json({ error: 'Las estadísticas no tienen una base de datos conectada en este entorno.' }, 503);

  const rawPeriod = new URL(request.url).searchParams.get('days');
  const length = ['1', '7', '30'].includes(rawPeriod) ? Number(rawPeriod) : 7;
  const today = new Date(`${analyticsDay()}T04:00:00.000Z`);
  const shift = (date, days) => new Date(date.getTime() + days * DAY_MS);
  const start = shift(today, 1 - length);
  const nextDay = shift(today, 1);
  const comparisonStart = shift(start, -length);
  const comparisonEnd = shift(today, -length);
  const startDate = dayKey(start);
  const endDate = dayKey(today);
  const rangeStart = dayKey(comparisonStart);
  const db = env.MANDARINITA_INBOX;
  let pageViews, inquiryRows, coverage, readerRows = null, readerCoverage = null, engagementRows = null, engagementCoverage = null;
  try {
    [pageViews, inquiryRows, coverage] = await db.batch([
      db.prepare('SELECT day, path, views FROM public_page_views_daily WHERE day >= ? AND day <= ?')
        .bind(rangeStart, endDate),
      db.prepare(`SELECT date(created_at, '-4 hours') AS day, COUNT(*) AS count
        FROM inquiries WHERE created_at >= ? AND created_at < ? GROUP BY date(created_at, '-4 hours')`)
        .bind(comparisonStart.toISOString(), nextDay.toISOString()),
      db.prepare('SELECT MIN(day) AS since FROM public_page_views_daily')
    ]);
  } catch (error) {
    console.error('Admin analytics query failed', { name: error?.name || 'Error' });
    return json({ error: 'No se pudieron leer las estadísticas. Actualiza la sección para volver a intentarlo.' }, 503);
  }

  // The historical page-view report remains usable even before the additive
  // reader-event migration has been deployed.
  try {
    [readerRows, readerCoverage] = await db.batch([
      db.prepare('SELECT day, episode_id, opens FROM public_episode_opens_daily WHERE day >= ? AND day <= ?').bind(rangeStart, endDate),
      db.prepare('SELECT MIN(day) AS since FROM public_episode_opens_daily')
    ]);
  } catch { /* Report absence of instrumentation explicitly. */ }
  try {
    [engagementRows,engagementCoverage]=await db.batch([db.prepare('SELECT day,episode_id,tracked_opens,eligible_opens,finishes,nexts FROM public_episode_engagement_daily WHERE day >= ? AND day <= ?').bind(startDate,endDate),db.prepare('SELECT MIN(day) AS since FROM public_episode_engagement_daily WHERE tracked_opens>0')]);
  } catch { /* Missing migration is not a zero rate. */ }
  const engagementSince=engagementCoverage?.results?.[0]?.since??null;
  const readerSince = readerCoverage?.results?.[0]?.since ?? null;
  const episodeMap = new Map();
  const episodeID = /^ep-[a-z0-9_-]{1,96}$/i;
  const startEpisode = id => {
    if (!episodeMap.has(id)) episodeMap.set(id, { id, directViews: 0, readerOpens: 0, previousDirectViews: 0, previousReaderOpens: 0 });
    return episodeMap.get(id);
  };
  const directID = path => /^\/share\/(?:en\/)?(ep-[a-z0-9_-]{1,96})$/i.exec(path)?.[1];
  // Compare completed dates only, using the same periods as the headline.
  const currentEnd = dayKey(shift(today, -1));
  const previousEnd = dayKey(shift(comparisonEnd, -1));
  for (const row of pageViews.results || []) {
    const id = directID(row.path);
    if (!id) continue;
    const entry = startEpisode(id), n = Number(row.views) || 0;
    if (row.day >= startDate) entry.directViews += n;
    else if (length > 1 && row.day >= rangeStart && row.day <= previousEnd) entry.previousDirectViews += n;
    if (row.day >= startDate && row.day <= currentEnd) entry.currentCompleteDirectViews = (entry.currentCompleteDirectViews || 0) + n;
  }
  for (const row of readerRows?.results || []) {
    if (!episodeID.test(row.episode_id)) continue;
    const entry = startEpisode(row.episode_id), n = Number(row.opens) || 0;
    if (row.day >= startDate) entry.readerOpens += n;
    else if (length > 1 && row.day >= rangeStart && row.day <= previousEnd) entry.previousReaderOpens += n;
    if (row.day >= startDate && row.day <= currentEnd) entry.currentCompleteReaderOpens = (entry.currentCompleteReaderOpens || 0) + n;
  }
  for(const row of engagementRows?.results||[]){
    if(!episodeID.test(row.episode_id))continue;
    const e=startEpisode(row.episode_id);
    for(const [key,col] of [['trackedOpens','tracked_opens'],['eligibleOpens','eligible_opens'],['finishes','finishes'],['nexts','nexts']])e[key]=(e[key]||0)+(Number(row[col])||0);
  }
  const episodes = [...episodeMap.values()].filter(entry => entry.directViews > 0 || entry.readerOpens > 0 || entry.trackedOpens > 0 || entry.finishes > 0 || entry.nexts > 0);

  const since = coverage.results?.[0]?.since ?? null;
  const viewsByDate = new Map();
  const byPage = new Map();
  for (const row of pageViews.results || []) {
    const count = Number(row.views) || 0;
    viewsByDate.set(row.day, (viewsByDate.get(row.day) || 0) + count);
    if (row.day >= startDate) {
      const section = row.path.startsWith('/share/') ? '/share' : row.path;
      byPage.set(section, (byPage.get(section) || 0) + count);
    }
  }
  const inquiriesByDate = new Map((inquiryRows.results || []).map(row => [row.day, Number(row.count) || 0]));
  const rows = from => Array.from({ length }, (_, index) => {
    const day = dayKey(shift(from, index));
    return { date: day, visits: viewsByDate.get(day) || 0, inquiries: inquiriesByDate.get(day) || 0, inHistory: !!since && day >= since };
  });
  const days = rows(start);
  const previous = rows(comparisonStart);
  const comparison = length > 1 && since && since <= rangeStart ? {
    current: sum(days.slice(0, -1), 'visits'),
    previous: sum(previous.slice(0, -1), 'visits'),
    days: length - 1,
    currentEnd: dayKey(shift(today, -1)),
    previousStart: rangeStart,
    previousEnd: dayKey(shift(comparisonEnd, -1))
  } : null;
  // Separate optional opt-in cohorts and real commercial activity from historical page counts.
  let journeyRows=null, merchTrials=null, merchQuotes=null;
  try{journeyRows=(await db.batch([db.prepare('SELECT channel,stage,SUM(events) AS count FROM public_reader_journey_daily WHERE day>=? AND day<=? GROUP BY channel,stage').bind(startDate,endDate)]))[0].results}catch{}
  try{merchTrials=(await db.batch([db.prepare('SELECT product,art_id,art_category,episode_id,SUM(trials) AS trials FROM public_merch_interest_daily WHERE day>=? AND day<=? GROUP BY product,art_id,art_category,episode_id ORDER BY trials DESC LIMIT 100').bind(startDate,endDate)]))[0].results}catch{}
  try{merchQuotes=(await db.batch([db.prepare("SELECT d.product,d.art_id,d.art_category,d.episode_id,COUNT(*) AS requests FROM inquiry_merch_details d JOIN inquiries i ON i.id=d.inquiry_id WHERE i.source='production' AND i.created_at>=? AND i.created_at<? GROUP BY d.product,d.art_id,d.art_category,d.episode_id ORDER BY requests DESC LIMIT 100").bind(start.toISOString(),nextDay.toISOString())]))[0].results}catch{}
  return json({
    audience:{enabled:env.JOURNEY_METRICS_ENABLED==='true',rows:journeyRows,estimated:false},
    merchandise:{enabled:env.MERCH_INSIGHTS_ENABLED==='true',trials:merchTrials,quotes:merchQuotes},
    period: { start: startDate, end: endDate },
    since,
    visits: sum(days, 'visits'),
    inquiries: sum(days, 'inquiries'),
    pages: [...byPage].map(([path, visits]) => ({ path, visits }))
      .sort((a, b) => b.visits - a.visits || a.path.localeCompare(b.path)),
    comparison,
    episodeMetrics: {
      directSince: since,
      readerAvailable: readerRows !== null,
      readerSince,
      engagementAvailable:engagementRows!==null,
      engagementSince,
      engagementTotals:engagementRows===null?null:Object.fromEntries(['trackedOpens','eligibleOpens','finishes','nexts'].map(key=>[key,sum(episodes,key)])),
      directComparable: length > 1 && !!since && since <= rangeStart,
      readerComparable: length > 1 && !!readerSince && readerSince <= rangeStart,
      episodes,
      directTotal: sum(episodes, 'directViews'),
      readerTotal: readerRows === null ? null : sum(episodes, 'readerOpens')
    },
    days
  });
}
