import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { analyticsDay, analyticsPath } from '../functions/_lib/analytics.js';
import { makeSessionCookie } from '../functions/_lib/session.js';
import { onRequestGet } from '../functions/api/admin/analytics.js';

const sql = new DatabaseSync(':memory:');
for (const file of ['0001_inquiries.sql','0004_admin_analytics.sql']) {
  sql.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
}
const env = {
  GITHUB_CLIENT_ID: 'fake', GITHUB_CLIENT_SECRET: 'fake', MANDARINITA_SYNC_EMAIL: 'owner@example.test', SESSION_SECRET: 'test-fixture',
  MANDARINITA_INBOX: {
    prepare: query => ({ query, args: [], bind: (...args) => ({ query, args }) }),
    batch: async batch => batch.map(({ query, args }) => ({ results: sql.prepare(query).all(...args) }))
  }
};
const cookie = async email => (await makeSessionCookie({ email }, env.SESSION_SECRET)).split(';')[0];
const token = await cookie('owner@example.test');
const fetchReport = async (days, session = token) => onRequestGet({
  request: new Request(`https://mandarinita.art/api/admin/analytics?days=${days}`, { headers:{ Cookie:session } }), env
});
const end = new Date(`${analyticsDay()}T04:00:00.000Z`);
const ago = n => new Date(end.getTime() - n * 86400000);
const key = n => ago(n).toISOString().slice(0, 10);
const view = sql.prepare('INSERT INTO public_page_views_daily (day, path, views) VALUES (?, ?, ?)');
view.run(key(8), '/', 3);
view.run(key(7), '/episodios', 4); // Excluded from the like-for-like comparison.
view.run(key(6), '/', 5);
view.run(key(4), '/share/ep-old', 2);
view.run(key(4), '/share/en/ep-old', 1);
view.run(key(0), '/colorea', 31);
const addInquiry = sql.prepare('INSERT INTO inquiries (id,name,email,project,message,status,created_at,updated_at,source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
for (const [id, date] of [
  ['before', new Date(end.getTime() - 1000).toISOString()],
  ['today', end.toISOString()]
]) addInquiry.run(id,'Ficticio','fake@example.test','Proyecto','Mensaje','new',date,date,'fixture');
assert.equal((await fetchReport(7, '')).status, 401);
assert.equal((await fetchReport(7, await cookie('other@example.test'))).status, 401);
const todayResponse = await fetchReport(1);
assert.equal(todayResponse.headers.get('Cache-Control'), 'no-store');
const today = await todayResponse.json();
assert.equal(today.visits, 31); assert.equal(today.inquiries, 1); assert.equal(today.comparison, null);
assert.equal(today.episodeMetrics.readerAvailable,false);
assert.equal(today.days[0].inHistory, true); assert.equal(today.pages[0].path, '/colorea');
const week = await (await fetchReport(7)).json();
assert.equal(week.days.length, 7); assert.equal(week.inquiries, 2); assert.equal(week.visits, 39);
assert.equal(week.days[5].inquiries, 1); assert.deepEqual(week.pages.find(page => page.path === '/share'), {path:'/share',visits:3});
assert.equal(week.episodeMetrics.directTotal,3);assert.equal(week.episodeMetrics.episodes.find(x=>x.id==='ep-old').directViews,3);
const month = await (await fetchReport(30)).json();
assert.equal(month.days.length, 30); assert.equal(month.days[0].inHistory, false);
assert.equal(month.days[0].visits, 0); assert.equal(month.comparison, null);
assert.equal(month.visits, 46); assert.equal(month.since, key(8));
view.run(key(13), '/personajes', 1);
const compare = await (await fetchReport(7)).json();
assert.equal(compare.comparison.days, 6); assert.equal(compare.comparison.current, 8); assert.equal(compare.comparison.previous, 4);
assert.equal((await (await fetchReport('constructor')).json()).days.length, 7);
assert.equal((await (await fetchReport('100000')).json()).days.length, 7);
const html = new Response('', { headers: { 'Content-Type':'text/html' }});
assert.equal(analyticsPath(new Request('https://mandarinita.art/colorea.html'), html), '/colorea');
assert.equal(analyticsPath(new Request('https://preview.mandarinita.pages.dev/colorea.html'), html), null);
assert.equal(analyticsPath(new Request('https://mandarinita.art/colorea.html?admin-banner-preview=true'), html), null);
assert.equal(analyticsPath(new Request('https://mandarinita.art/colorea.html', { headers: { 'Sec-Purpose':'prefetch' } }), html), null);
// After additive migration, opens have independent totals and no duplicate page views.
sql.exec(readFileSync(new URL('../migrations/0010_episode_insights.sql',import.meta.url),'utf8'));
const open=sql.prepare('INSERT INTO public_episode_opens_daily (day, episode_id, opens) VALUES (?, ?, ?)');
open.run(key(2),'ep-old',7);open.run(key(0),'ep-new',5);
const enhanced=await (await fetchReport(7)).json();
assert.equal(enhanced.visits,39);assert.equal(enhanced.episodeMetrics.readerTotal,12);assert.equal(enhanced.episodeMetrics.directTotal,3);assert.equal(enhanced.episodeMetrics.readerAvailable,true);assert.equal(enhanced.episodeMetrics.readerComparable,false);assert.equal(enhanced.episodeMetrics.episodes.find(x=>x.id==='ep-old').readerOpens,7);
console.log('Reporting periods, coverage, comparisons, independent episode totals, migration tolerance and admin access OK');
assert.equal(enhanced.episodeMetrics.engagementAvailable,false);
sql.exec(readFileSync(new URL('../migrations/0011_episode_engagement.sql',import.meta.url),'utf8'));
const engagement=sql.prepare('INSERT INTO public_episode_engagement_daily VALUES (?,?,?,?,?,?)');
engagement.run(key(2),'ep-old',10,7,5,3);engagement.run(key(0),'ep-new',4,0,0,1);
const reading=(await (await fetchReport(7)).json()).episodeMetrics;
assert.equal(reading.engagementAvailable,true);
assert.deepEqual(reading.engagementTotals,{trackedOpens:14,eligibleOpens:7,finishes:5,nexts:4});
assert.equal(reading.episodes.find(x=>x.id==='ep-old').finishes,5);
assert.equal(reading.episodes.find(x=>x.id==='ep-new').trackedOpens,4);
console.log('Continuity metrics are independent and migration tolerant');
