import assert from 'node:assert/strict';
import { episodeMoment, episodeWindowStatus, publicEpisodeAvailable, santoDomingoMinute, santoDomingoScheduleISO, validEpisodeTime } from '../functions/_lib/episode-schedule.js';
import { onRequestGet as list } from '../functions/api/published-episodes.js';
import { onRequestGet as panel } from '../functions/api/published-episodes/[id]/[panel].js';

const record = { id:'ep-test', episodeNumber:106, revision:'12345678-1234-1234-1234-123456789abc', complete:true,
  status:'scheduled', publishedAt:'2027-01-10', publishTime:'18:15', unpublishAt:'2027-01-10', unpublishTime:'22:30', panels:[{order:1}] };
const manifest = { json:async()=>record };
const key = 'published/episodes/ep-test/manifest.json';
const env = { MANDARINITA_PROJECTS: {
  list: async ({prefix}) => ({objects:prefix.includes('/overrides/')?[]:[{key}]}),
  get: async name=>name===key?manifest:{body:'fixture',httpEtag:'"fixture"'}
}};
const params = {id:record.id,panel:'1.png'};
const request = new Request('https://mandarinita.test/api/published-episodes/ep-test/1.png?v='+record.revision);
const OriginalDate=Date;
for(const [iso,isVisible] of [['2027-01-10T22:14:59Z',false],['2027-01-10T22:15:00Z',true],['2027-01-11T02:29:59Z',true],['2027-01-11T02:30:00Z',false]]){
  globalThis.Date=class extends OriginalDate { constructor(...args){ super(...(args.length?args:[iso])); } };
  const listed=await list({env}), image=await panel({params,env,request});
  assert.equal((await listed.json()).episodes.length,isVisible?1:0);
  assert.equal(image.status,isVisible?200:404);
  assert.equal(listed.headers.get('cache-control'),'no-store');
  if(isVisible)assert.equal(image.headers.get('cache-control'),'no-store');
}
globalThis.Date=OriginalDate;
assert.equal(validEpisodeTime('24:00'),false);
assert.equal(episodeMoment('2027-01-10',null),'2027-01-10T00:00');
assert.equal(episodeWindowStatus({...record,status:'unpublished'},'2027-01-10T20:00'),'unpublished');
assert.equal(publicEpisodeAvailable({...record,publishTime:null,unpublishAt:null},'2027-01-10T00:00'),true);
assert.equal(santoDomingoMinute(new Date('2027-01-11T02:30:00Z')),'2027-01-10T22:30');
assert.equal(santoDomingoScheduleISO(record.unpublishAt,record.unpublishTime),'2027-01-11T02:30:00.000Z');
console.log('Catalog and panel route enforce minute boundaries; legacy midnight and UTC banner conversion passed.');
