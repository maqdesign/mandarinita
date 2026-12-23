import assert from 'node:assert/strict';
import {createRequire} from 'node:module';import { DatabaseSync } from 'node:sqlite';import {readFileSync} from 'node:fs';
import {onRequestPost} from '../functions/api/episode-open.js';
const require=createRequire(import.meta.url);
const {rank,nextAction}=require('../admin-insights-model.js');
const names=new Map([['ep-one',{title:'El árbol',episodeNumber:1,link:'/episodios?episode=ep-one'}],['ep-two',{title:'Otro',episodeNumber:2,link:'/episodios?episode=ep-two'}]]);
const data={readerAvailable:true,readerTotal:21,directTotal:5,readerComparable:true,directComparable:false,episodes:[{id:'ep-one',readerOpens:14,directViews:1,currentCompleteReaderOpens:12,previousReaderOpens:6},{id:'ep-two',readerOpens:7,directViews:4}]};
assert.equal(rank(data,'reader',names)[0].id,'ep-one');assert.equal(rank(data,'direct',names)[0].id,'ep-two');assert.equal(rank(data,'reader',names,'arbol')[0].count,14);assert.equal(rank(data,'reader',names)[0].change,1);
assert.match(nextAction(data,'reader',names).detail,/El árbol/);assert.match(nextAction(data,'direct',names).title,/pocas/);assert.match(nextAction({episodes:[]},'reader',names).title,/reunir/);
const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../migrations/0010_episode_insights.sql',import.meta.url),'utf8'));
const env={
 ASSETS:{fetch:async()=>Response.json({schemaVersion:1,editorialPolicy:'manual-approval',episodes:[{id:'ep-one',status:'published',complete:true,type:'comic',panels:[{}]},{id:'ep-private',status:'draft',complete:true,type:'comic',panels:[{}]}]})},
 MANDARINITA_PROJECTS:{get:async key=>key==='published/episodes/ep-new/manifest.json'?{json:async()=>({id:'ep-new',status:'published',complete:true,panels:[{}]})}:null},
 MANDARINITA_INBOX:{prepare:q=>({bind:(...args)=>({run:async()=>sqlite.prepare(q).run(...args)})})}
};
async function send(id,headers={},body=null,host='https://mandarinita.art') {
 const request=new Request(host+'/api/episode-open',{method:'POST',headers:{Origin:'https://mandarinita.art','Sec-Fetch-Site':'same-origin','Content-Type':'application/json','User-Agent':'Mozilla/5.0',...headers},body:body??JSON.stringify({id})});
 return onRequestPost({request,env});
}
await send('ep-one');await send('ep-one');await send('ep-new');await send('ep-private');await send('ep-unknown');await send('ep-one',{Origin:'https://outside.test'});await send('ep-one',{'User-Agent':'crawler'});await send('ep-one',{},JSON.stringify({id:'ep-one',user:'private'}));await send('ep-one',{},'x'.repeat(300));await send('ep-one',{},null,'https://preview.mandarinita.pages.dev');
const rows=sqlite.prepare('SELECT episode_id,opens FROM public_episode_opens_daily ORDER BY episode_id').all();
assert.deepEqual(rows.map(row=>({...row})),[{episode_id:'ep-new',opens:1},{episode_id:'ep-one',opens:2}]);
assert.equal(Object.keys(rows[0]).length,2);
console.log('Rankings, data-backed decisions, private episode validation, cross-origin/bot exclusion, aggregate event counts OK');
sqlite.exec(readFileSync(new URL('../migrations/0011_episode_engagement.sql',import.meta.url),'utf8'));
for(const action of ['open-long','finish','next','open'])await send('ep-one',{},JSON.stringify({id:'ep-one',action}));
await send('ep-private',{},JSON.stringify({id:'ep-private',action:'finish'}));
await send('ep-one',{},JSON.stringify({id:'ep-one',action:'invalid'}));
await send('ep-one',{},JSON.stringify({id:'ep-one',action:'next',visitor:'private'}));
const engagement=sqlite.prepare('SELECT episode_id,tracked_opens,eligible_opens,finishes,nexts FROM public_episode_engagement_daily').all();
assert.deepEqual(engagement.map(row=>({...row})),[{episode_id:'ep-one',tracked_opens:2,eligible_opens:1,finishes:1,nexts:1}]);
assert.equal(sqlite.prepare("SELECT opens FROM public_episode_opens_daily WHERE episode_id='ep-one'").get().opens,4);
const m={episodes:[{id:'ep-one',finishes:7,eligibleOpens:10,nexts:8,trackedOpens:20},{id:'ep-two',finishes:1,eligibleOpens:1,nexts:1,trackedOpens:1},{id:'ep-three',finishes:3,eligibleOpens:2,nexts:3,trackedOpens:2},{id:'ep-four',finishes:0,eligibleOpens:6,nexts:0,trackedOpens:6}]};
assert.equal(rank(m,'finish',names)[0].id,'ep-one');assert.equal(rank(m,'finish',names)[0].count,.7);
assert.equal(rank(m,'next',names)[0].count,.4);
assert.equal(rank(m,'finish',names).at(-1).id,'ep-two');
assert.ok(!rank(m,'finish',names).find(row=>row.id==='ep-three'));
assert.match(nextAction(m,'next',names).detail,/hipótesis editorial/);
assert.match(nextAction({episodes:[m.episodes[1]]},'next',names).title,/muestra/);
console.log('Engagement, sample safeguards and invalid-event rejection OK');
const {opportunities}=require('../admin-insights-model.js');
const recommendationsNames=new Map([
 ['ep-high',{title:'Éxito',link:'/episodios?episode=ep-high'}],
 ['ep-hidden',{title:'Joya',link:'/episodios?episode=ep-hidden'}],
 ['ep-drop',{title:'Mucho tráfico',link:'/episodios?episode=ep-drop'}],
 ['ep-middle',{title:'Promedio',link:'/episodios?episode=ep-middle'}],
 ['ep-small',{title:'Azar',link:'/episodios?episode=ep-small'}]
]);
const recommendations={episodes:[{id:'ep-high',trackedOpens:40,nexts:24},{id:'ep-hidden',trackedOpens:12,nexts:9},{id:'ep-drop',trackedOpens:50,nexts:5},{id:'ep-middle',trackedOpens:25,nexts:8},{id:'ep-small',trackedOpens:2,nexts:2}]};
const plan=opportunities(recommendations,recommendationsNames);
assert.equal(plan.qualified,4);assert.equal(plan.medianOpens,32.5);
assert.equal(plan.items.find(x=>x.key==='feature').id,'ep-hidden');
assert.equal(plan.items.find(x=>x.key==='review').id,'ep-drop');
assert.equal(plan.items.find(x=>x.key==='reference').id,'ep-high');
assert.equal(plan.items.find(x=>x.key==='feature').actionTitle,'Volver a destacar');
assert.equal(opportunities({episodes:recommendations.episodes.slice(0,2)},recommendationsNames).items.length,0);
console.log('Editorial opportunity model compares only sufficiently measured episodes');
