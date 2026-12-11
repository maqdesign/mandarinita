import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { episodeShareRequest, episodeShareMarkup, publishedEpisodeShare } from '../functions/_lib/episode-share.js';
import { existingShareRevisions } from '../functions/_lib/episode-share-backfill.js';
import { onRequestGet as media } from '../functions/api/published-episodes/[id]/[panel].js';
import { onRequestGet as catalog } from '../functions/api/published-episodes.js';

const id = 'ep-b55551b8-ced1-4e8c-a6e7-a26e5755a2a2';
const revision = existingShareRevisions[id];
const url = new URL(`https://mandarinita.art/episodios?episode=${id}`);
const record = {
  id, revision, complete:true, status:'published', episodeNumber:106, publishedAt:'2020-01-01',
  title:{es:'La pizza va así',en:'This side up'}, panels:[1,2,3,4].map(order=>({order,alt:{es:'Los personajes hablan',en:'The characters talk'}}))
};
const envFor = record => ({
  MANDARINITA_PROJECTS:{
    async list({prefix}) {return {objects:prefix.endsWith('/overrides/')?[]:[{key:'release/manifest.json'}]};},
    async get(key) {return key.endsWith('/manifest.json')?{json:async()=>record}:{body:new Uint8Array([1,2]),httpEtag:'"sample"'};}
  }
});
test('both archive routes recognize a public workshop deep link, with English preserved',()=>{
  assert.deepEqual(episodeShareRequest(url,'GET'),{id,lang:'es'});
  assert.deepEqual(episodeShareRequest(new URL(`/episodios.html?episode=${id}&lang=en`,url),'GET'),{id,lang:'en'});
  assert.equal(episodeShareRequest(new URL('/episodios?episode=ep-001-la-mosca',url),'GET'),null);
  assert.equal(episodeShareRequest(url,'POST'),null);
});
test('a compact signed cover is served for the exact known revision',async()=>{
  const meta=publishedEpisodeShare(url,record,{id,lang:'es'});
  assert.match(meta.title,/Episodio 106 · La pizza va así/);
  assert.match(meta.summary,/las 4 viñetas/);
  assert.equal(meta.imageType,'image/jpeg');
  for(const knownId of Object.keys(existingShareRevisions)){
    const file=new URL(`../assets/episode-previews/workshop-${knownId}.jpg`,import.meta.url);
    assert.ok((await stat(file)).size<=260000);
    assert.deepEqual(Array.from((await readFile(file)).subarray(0,3)),[255,216,255]);
  }
  const english=publishedEpisodeShare(url,{...record,shareCover:true},{id,lang:'en'});
  assert.match(english.url,/lang=en$/);assert.match(english.image,/share\.jpg\?v=/);
  const different=publishedEpisodeShare(url,{...record,revision:'43363c2e-8e6f-4dca-a91d-2a80a344c352'},{id,lang:'es'});
  assert.match(different.image,/1\.png\?v=/);
});
test('private and future episodes cannot add title or cover data to crawler HTML',()=>{
  for(const change of [{status:'unpublished'},{complete:false},{status:'scheduled',publishedAt:'2999-01-01'},{unpublishAt:'2021-01-01'},{id:'other'}]){
    assert.equal(publishedEpisodeShare(url,{...record,...change},{id,lang:'es'}),null);
  }
  const markup=episodeShareMarkup(publishedEpisodeShare(url,{...record,title:{es:'<img src=x>'}},{id,lang:'es'}));
  assert.ok(!markup.includes('<img src=x>'));assert.match(markup,/&lt;img src=x&gt;/);assert.match(markup,/og:image:alt/);
});
test('archive gets a credited download per panel; correct MIME, attachment name and published access',async()=>{
  const data=await (await catalog({env:envFor(record)})).json();
  const download=data.episodes[0].panels[1].watermarkedSrc;
  assert.match(download,/\/2\.png\?v=.+&download=1$/);
  const fetchPanel=(state,panel,path=download)=>media({params:{id,panel},env:envFor(state),request:new Request(new URL(path,url))});
  const file=await fetchPanel(record,'2.png');
  assert.equal(file.status,200);assert.equal(file.headers.get('content-type'),'image/png');
  assert.match(file.headers.get('content-disposition'),/attachment; filename="mandarinita-episodio-106-vineta-2\.png"/);
  assert.deepEqual(Array.from(new Uint8Array(await file.arrayBuffer())),[1,2]);
  assert.equal((await fetchPanel({...record,status:'unpublished'},'2.png')).status,404);
  assert.equal((await fetchPanel({...record,revision:'43363c2e-8e6f-4dca-a91d-2a80a344c352'},'2.png')).status,404);
  const jpegPath=`/api/published-episodes/${id}/share.jpg?v=${revision}`;
  assert.equal((await fetchPanel(record,'share.jpg',jpegPath)).status,404);
  assert.equal((await fetchPanel({...record,shareCover:true},'share.jpg',jpegPath)).headers.get('content-type'),'image/jpeg');
});
