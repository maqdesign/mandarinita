import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet } from '../functions/api/site-content.js';

const id='ep-banner-qa';
const stale='bdc458b5-a0ab-415d-8779-1215fb68d6ac';
const live='1af295f2-45cd-4ec8-a2f3-b9342c1d5115';
const path=(order,revision)=>`/api/published-episodes/${id}/${order}.png?v=${revision}`;
const row={id:'banner',media_type:'episode',episode_id:id,image_path:path(2,stale),cta_href:'/episodios.html?episode='+id,title_first_es:'Escena'};
const published={id,complete:true,status:'published',revision:live,panels:[{order:1},{order:2}]};
async function get(rows,manifest){
  const reads=[];
  const response=await onRequestGet({env:{
    MANDARINITA_INBOX:{prepare:()=>({all:async()=>({results:rows})})},
    MANDARINITA_PROJECTS:{get:async key=>{reads.push(key);return manifest?{json:async()=>manifest}:null;}}
  }});
  return {...await response.json(),reads};
}
test('refreshes the selected public panel in repeated banners with just one manifest read',async()=>{
  const {banners,content,reads}=await get([row,{...row,id:'other',image_path:path(1,stale)}],published);
  assert.equal(content['hero.image'].es,path(2,live));
  assert.equal(banners[0].fields['hero.title.first'].es,'Escena');
  assert.equal(banners[0].ctaHref,row.cta_href);
  assert.equal(banners[1].fields['hero.image'].en,path(1,live));
  assert.deepEqual(reads,[`published/episodes/${id}/manifest.json`]);
});
test('falls back to site artwork if the panel is missing, hidden or incomplete',async()=>{
  for(const record of [null,{...published,panels:[{order:1}]},{...published,status:'unpublished'},{...published,complete:false}]){
    const {content}=await get([row],record);
    assert.equal(content['hero.image'].es,'assets/hero-mandy-mando-morita.png');
  }
});
test('keeps custom artwork and does not resolve unrelated sources',async()=>{
  const custom='assets/custom.webp';
  const {banners,reads}=await get([{...row,image_path:custom},{...row,episode_id:'ep-other'},{...row,media_type:'image'}],published);
  assert.deepEqual(banners.map(b=>b.fields['hero.image'].es),[custom,path(2,stale),path(2,stale)]);
  assert.deepEqual(reads,[]);
});
