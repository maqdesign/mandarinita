import assert from 'node:assert/strict';
import { matchInstagramEpisodes, normalizedInstagramPermalink } from '../editor-instagram-matching.js';
import { makeSessionCookie } from '../functions/_lib/session.js';
import { onRequestGet, onRequestPost } from '../functions/api/editor/instagram-links.js';

const en = { id:'ep-004-en', episodeNumber:4, title:{es:'El metro',en:'The subway'}, instagramMediaId:'111' };
const es = { id:'ep-082-yo', episodeNumber:82, title:{es:'Yo como que te he visto',en:'I think I have seen you'}, source:{instagramPermalink:'https://www.instagram.com/p/CaseSensitive/'} };
const accent = { id:'ep-008-fruta', episodeNumber:8, title:{es:'Fruta incómoda'} };
const oneWord = { id:'ep-020-ansiosa', episodeNumber:20, title:{es:'Ansiosa'} };
const noTitle = { id:'ep-021-default', episodeNumber:21, title:{es:'Episodio nuevo'} };
const episodes = [en,es,accent,oneWord,noTitle];
const feed = [
  {id:'111',caption:'Estación',permalink:'https://www.instagram.com/p/XX/'},
  {id:'222',caption:'Un día cualquiera',permalink:'https://instagram.com/reel/CaseSensitive?utm_source=ig'},
  {id:'333',caption:'🍊 Episodio 008: «FRUTA INCOMODA». #Mandarinita'},
  {id:'444',caption:'Episodio 20: Ansiosa.'},
  {id:'555',caption:'Episodio 21: Episodio nuevo.'},
  {id:'666',caption:'Episodio 20: otra cosa. ¿Estás ansiosa?'},
  {id:'777',caption:'Escenas favoritas de Fruta incómoda 8'},
  {id:'888',caption:'Episodio 8: la fruta.'}
];
const matches = (posts=feed, records=episodes, links=[]) => matchInstagramEpisodes(posts,records,links);
const status = value => value.matches.map(m => [m.post.id,m.episode.id,m.reason]);
assert.deepEqual(status(matches()),[
  ['111',en.id,'identity'],['222',es.id,'permalink'],['333',accent.id,'number-and-title'],['444',oneWord.id,'number-and-title']
]);
assert.equal(normalizedInstagramPermalink('https://www.instagram.com/p/Real-Code?x=1#f'),'Real-Code');
assert.equal(normalizedInstagramPermalink('https://www.instagram.com.attacker.invalid/p/Real-Code'),'');
assert.equal(normalizedInstagramPermalink('https://www.instagram.com/accounts/Real-Code'),'');
assert.equal(normalizedInstagramPermalink('https://bad@www.instagram.com/p/Real-Code'),'');
assert.equal(normalizedInstagramPermalink('https://www.instagram.com/p/real-code'),'real-code');
assert.equal(matches([{ id:'111',permalink:'https://www.instagram.com/p/CaseSensitive' }]).ambiguousPosts.length,1);
assert.deepEqual(status(matches([{ id:'700',caption:'Episodio 4: El metro' }])),[]);
assert.deepEqual(status(matches([{ id:'700',caption:'Episodio 8 Fruta incómoda. Ve también episodio 82.' }])),[]);
assert.equal(matches([{ id:'700',caption:'Episodio 8 Fruta incómoda' }],[accent,{...accent,id:'ep-deux'}]).ambiguousPosts.length,1);
const shared = matches([{id:'5555',caption:'Episodio 8 Fruta incómoda'},{id:'6666',caption:'Episodio 8: Fruta incómoda'}]);
assert.equal(shared.matches.length,0);
assert.equal(shared.ambiguousPosts.length,2);
const recovered = {id:'ep-076-stop',episodeNumber:76,title:{es:'STOP!'},publishedAt:'2021-10-10'};
const numbered = {id:'540',caption:'🍊 #076 · «STOP!»\nUn episodio especial.'};
assert.deepEqual(status(matches([numbered],[recovered])),[['540',recovered.id,'number-and-title']]);
assert.deepEqual(status(matches([{...numbered,caption:'El dibujo #76 no es STOP!'}],[recovered])),[]);
assert.deepEqual(status(matches([{...numbered,caption:numbered.caption+' Revisa episodio 75.'}],[recovered])),[]);
const historical = {...accent,publishedAt:'2020-04-11'};
const sameDate = {id:'541',caption:'«FRUTA INCÓMODA» #Mandarinita\nNuevo cómic.',publishedAt:'2020-04-12T02:25:00Z'};
assert.deepEqual(status(matches([sameDate],[historical])),[['541',historical.id,'title-and-date']]);
for (const evidence of [{publishedAt:'2020-04-12T05:00:00Z'},{publishedAt:undefined},{caption:'Ve también Fruta incómoda'},{caption:'Fruta incómoda\nVer episodio 34'}]) {
  assert.deepEqual(status(matches([{...sameDate,...evidence}],[historical])),[]);
}
assert.equal(matches([sameDate],[historical,{...historical,id:'ep-copy',episodeNumber:9}]).ambiguousPosts.length,1);
assert.equal(matches([sameDate,{...sameDate,id:'542'}],[historical]).matches.length,0);
assert.deepEqual(status(matches([sameDate],[historical],[{postId:'541',episodeId:historical.id,decision:'rejected'}])),[]);
const reject = { postId:'333',episodeId:accent.id,decision:'rejected' };
assert.deepEqual(status(matches([feed[2]],episodes,[reject])),[]);
const manual = { ...reject,decision:'linked' };
assert.deepEqual(status(matches([feed[2]],episodes,[manual])),[['333',accent.id,'manual']]);
assert.deepEqual(status(matches([feed[2]],episodes,[{...manual,postId:'999'}])),[]);
assert.deepEqual(status(matches([feed[0],feed[2]],episodes,[{ postId:'111',episodeId:accent.id,decision:'linked' }])),[['111',accent.id,'manual']]);

const data = new Map();
const touched = new Set();
let sequence=0;
const bucket = {
  async get(key) {
    touched.add(key);
    const captured=data.get(key);
    // A fixed read snapshot produces a real CAS race for Promise.all.
    return captured ? { httpEtag:captured.etag, json:async()=>JSON.parse(captured.body) } : null;
  },
  async put(key,body,{onlyIf}={}) {
    const existing=data.get(key);
    if (onlyIf?.get('If-None-Match') === '*' && existing) return null;
    if (onlyIf?.has('If-Match') && onlyIf.get('If-Match') !== existing?.etag) return null;
    const stored={etag:'"'+(++sequence)+'"',body};
    touched.add(key);data.set(key,stored);return stored;
  }
};
const email='person@example.test';
const env={MANDARINITA_PROJECTS:bucket,MANDARINITA_SYNC_EMAIL:email,SESSION_SECRET:'ephemeral-test',GITHUB_CLIENT_ID:'fake',GITHUB_CLIENT_SECRET:'fake'};
const origin='https://mandarinita.art';
const cookie=(await makeSessionCookie({email},env.SESSION_SECRET)).split(';')[0];
const other=(await makeSessionCookie({email:'other@example.test'},env.SESSION_SECRET)).split(';')[0];
const call=(method='GET', body, headers={}) => (method === 'GET' ? onRequestGet : onRequestPost)({
  request:new Request(origin + '/api/editor/instagram-links', {
    method,body:body == null ? undefined : JSON.stringify(body),
    headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json',...headers}
  }),env
});
assert.equal((await call('GET',null,{Cookie:''})).status,401);
assert.equal((await call('GET',null,{Cookie:other})).status,401);
assert.equal((await call('POST',manual,{Origin:'https://unverified.example.test'})).status,403);
assert.equal((await call('POST',{...manual,episodeId:'unverified'})).status,400);
assert.equal((await call('POST',{...manual,notes:'x'.repeat(10000)})).status,400);
assert.deepEqual((await (await call()).json()).links,[]);
assert.equal((await call('POST',reject)).status,200);
assert.equal((await (await call()).json()).links[0].decision,'rejected');
assert.equal((await call('POST',manual)).status,200);
assert.equal((await (await call()).json()).links[0].decision,'linked');
assert.equal((await call('POST',{...manual,episodeId:es.id})).status,409);
assert.equal((await call('POST',{...manual,postId:'999'})).status,409);
assert.equal((await call('POST',reject)).status,200);
assert.equal((await call('POST',{...manual,episodeId:es.id})).status,200);
const two = await Promise.all([
  call('POST',{postId:'701',episodeId:oneWord.id,decision:'linked'}),
  call('POST',{postId:'702',episodeId:oneWord.id,decision:'linked'})
]);
assert.deepEqual(two.map(result=>result.status).sort(),[200,409]);
const saved = (await (await call()).json()).links;
assert.equal(saved.find(l=>l.postId===reject.postId&&l.episodeId===reject.episodeId).decision,'rejected');
assert.equal(saved.filter(l=>l.episodeId===oneWord.id).length,1);
assert.equal(touched.size,1);
assert.ok([...touched][0].startsWith('users/mauricio/editor-private/'));
const imported = {id:'ep-recovered-example',episodeNumber:104,title:{es:'Ejemplo recuperado'},externalLinks:[{label:'Instagram',url:'https://www.instagram.com/p/Original104/?igsh=ignored'}]};
assert.equal(matches([{id:'904',permalink:'https://www.instagram.com/p/Original104/',caption:'Un texto distinto'}],[imported]).matches[0].reason,'permalink');
assert.equal(matches([{id:'904',permalink:'https://www.instagram.com/p/Original104/'}],[{...imported,instagramPermalink:'https://www.instagram.com/p/OtherPost/'}]).matches.length,0);
console.log('Instagram matching and private CAS decisions passed; no public catalog mutation or network.');
