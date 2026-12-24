import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { onRequestGet } from '../functions/api/published-episodes.js';

const staticCatalog = JSON.parse(await readFile(new URL('../episodes.json', import.meta.url)));
const find = id => staticCatalog.episodes.find(episode => episode.episodeNumber === id);
for (const [number, character] of [[15,'mandy-mandarinita'],[40,'morita'],[41,'greg-el-zanahorio'],[68,'aguacatelo'],[75,'mando-mandarinita'],[98,'aguacatelo']]) {
  assert.ok(find(number)?.characters.includes(character), `Episode ${number} must contain ${character}`);
}
assert.ok(!find(8).characters.includes('don-guineo'));

const reviewed = { id:'ep-ig-17910331569168126', revision:'957d7a4d-3fb2-44b7-9919-2027b12da735', episodeNumber:104,
  publishedAt:'2026-10-08', status:'published', complete:true, title:{ es:'Episodio',en:'Episode' }, panels:[{order:1,alt:{es:'Viñeta',en:'Panel'}}] };
async function getRecord(patch) {
  const record={...reviewed,...patch};
  const key=`published/episodes/${record.id}/manifest.json`;
  const context={env:{MANDARINITA_PROJECTS:{
    async list({prefix}) { return {objects:key.startsWith(prefix)?[{key}]:[],truncated:false}; },
    async get() { return { json:async () => record }; },
    async put() { throw new Error('Public listing must not write'); }
  }}};
  return (await (await onRequestGet(context)).json()).episodes;
}
const expected = ['mando-mandarinita','limon-agrio','greg-el-zanahorio','mandy-mandarinita','aguacatelo'];
assert.deepEqual((await getRecord({metadata:{characters:[]}}))[0].characters,expected);
assert.deepEqual((await getRecord({episodeNumber:204}))[0].characters,expected);
assert.deepEqual((await getRecord({metadata:{characters:['morita']}}))[0].characters,['morita']);
assert.deepEqual((await getRecord({id:'ep-synthetic'}))[0].characters,[]);
assert.deepEqual((await getRecord({revision:'11111111-1111-4111-8111-111111111111'}))[0].characters,[]);
assert.deepEqual(await getRecord({status:'unpublished'}),[]);
console.log('Verified character additions, public-only revision fallback, and editorial priority.');
