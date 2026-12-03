import assert from 'node:assert/strict';
import {santoDomingoDate, historicalGaps, suggestRecovery, isRecoveryPlaceholder, isInstagramRecovery} from '../editor-episode-recovery.js';
import {onRequestPost} from '../functions/api/published-episodes.js';
import {onRequestGet} from '../functions/api/editor/episodes.js';
import {makeSessionCookie} from '../functions/_lib/session.js';

const published = n => ({id:'ep-fixture-'+n,episodeNumber:n,type:'comic',complete:true,status:'published'});
const stub = {...published(89),complete:false,status:'review',title:{es:'¿Persiguiendo tus sueños o ellos a ti?'}};
const archive = [published(1), ...Array.from({length:99},(_,i) => i+2).filter(n=>![89,91,93,97].includes(n)).map(published),
  {...published(91),status:'scheduled',publishedAt:'2070-08-01'},
  {...published(93),status:'unpublished'},
  {...published(97),status:'unpublished',archiveListHidden:true}];
const gaps = historicalGaps(archive,[stub], '2026-12-03');
assert.deepEqual(gaps.map(v=>v.number),[89,97]);
assert.equal(isRecoveryPlaceholder(stub),true);
assert.equal(isInstagramRecovery({projectId:'ig-7600'}),true);
const legacy = {projectId:'copied',panels:[{items:[{type:'image',category:'instagram'}]}]};
assert.equal(isInstagramRecovery(legacy),false);
assert.equal(isInstagramRecovery({...legacy,editorialMetadata:{externalLinks:[{url:'https://www.instagram.com/p/test/'}]}}),true);
assert.deepEqual(suggestRecovery({caption:'STOP!'},[{number:76,title:{es:'STOP!'}}]),{number:76,reason:'title'});
assert.equal(isRecoveryPlaceholder({...stub,status:'unpublished'}),false);
assert.equal(santoDomingoDate('2022-08-14T03:20:00+0000'),'2022-08-13');
assert.equal(santoDomingoDate('2022-08-14T04:00:00Z'),'2022-08-14');
assert.equal(santoDomingoDate('2022-02-30T04:00:00Z'),'');
assert.equal(santoDomingoDate('not a date'),'');
assert.deepEqual(suggestRecovery({caption:'🍊 Ep. 89 - ¿Persiguiendo tus sueños o ellos a ti?. “Mando” y su lucha\n#mandarinita'},gaps),{number:89,reason:'number'});
assert.deepEqual(suggestRecovery({caption:'¿Persiguiendo tus suenos o ellos a ti?\n#Mandarinita'},gaps),{number:89,reason:'title'});
assert.equal(suggestRecovery({caption:'Ya casi llegamos al episodio 89.'},gaps),null);
assert.equal(suggestRecovery({caption:'Ep. 89\nVe también el episodio 97'},gaps),null);
assert.equal(suggestRecovery({caption:'Ep. 106 – Especial'},gaps),null);
assert.equal(suggestRecovery({caption:'Ep. 97\nPersiguiendo tus sueños o ellos a ti'},gaps),null);
assert.equal(suggestRecovery({caption:'Ep. 89'},historicalGaps([...archive,published(89)],[stub])),null);
assert.deepEqual(historicalGaps([published(1),{...published(106),status:'scheduled',publishedAt:'2070-08-01'}],[], '2026-12-03'),[]);

const r2 = new Map();
const bucket = {
  async get(key) { const value = r2.get(key); return value === undefined ? null : {json:async()=>JSON.parse(value)}; },
  async put(key,value) { r2.set(key,typeof value === 'string' ? value : await new Response(value).arrayBuffer()); },
  async list({prefix}) { return {objects:[...r2.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))}; }
};
const env = {MANDARINITA_PROJECTS:bucket,SESSION_SECRET:'ephemeral-test',GITHUB_CLIENT_ID:'dummy',GITHUB_CLIENT_SECRET:'dummy',MANDARINITA_SYNC_EMAIL:'test@example.test'};
const cookie = (await makeSessionCookie({email:env.MANDARINITA_SYNC_EMAIL},env.SESSION_SECRET)).split(';')[0];
const origin = 'https://mandarinita.art';
globalThis.fetch = async url => {
  assert.equal(new URL(url).href,origin + '/episodes.json');
  return Response.json({episodes:[stub,published(88),published(90)]});
};
const context = (path,method='GET',body) => ({request:new Request(origin+path,{method,body,headers:{origin,cookie}}),env});
const get = async () => (await onRequestGet(context('/api/editor/episodes'))).json();
const post = (projectId,episodeNumber) => {
  const body = new FormData();
  body.set('metadata',JSON.stringify({id:'ep-'+projectId,projectId,episodeNumber,
    title:{es:'Una prueba privada',en:'A private test'},publishedAt:'2022-08-13',panels:[{order:1,alt:{es:'Imagen simulada',en:'Simulated image'}}]}));
  body.set('panel-1',new File([new Uint8Array([137,80,78,71,13,10,26,10])],'fixture.png',{type:'image/png'}));
  return onRequestPost(context('/api/published-episodes','POST',body));
};
assert.deepEqual((await get()).recoveryPlaceholders,[{episodeNumber:89,title:stub.title}]);
assert.equal((await post('collision',88)).status,409);
r2.set('published/episodes/overrides/'+stub.id+'.json',JSON.stringify({id:stub.id,status:'published'}));
assert.equal((await get()).recoveryPlaceholders.length,0);
assert.equal((await post('override',89)).status,409);
r2.clear();
const response = await post('ig-8890',89);
assert.equal(response.status,200,await response.clone().text());
assert.equal((await response.json()).episode.publishedAt,'2022-08-13');
assert.equal((await post('ig-8900',89)).status,409);
assert.equal((await get()).episodes.find(e=>e.episodeNumber===89).status,'published');
console.log('PASS: historical date, safe candidate suggestions, publishing into a gap, protecting existing and managed records. No production writes.');
