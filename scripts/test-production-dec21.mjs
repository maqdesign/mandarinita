import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync,existsSync } from 'node:fs';
import { onRequestGet } from '../functions/api/site-content.js';
const id='ep-test-hero';
const old='00000000-0000-4000-8000-000000000001';
const current='00000000-0000-4000-8000-000000000002';
const url=(n,v=old)=>`/api/published-episodes/${id}/${n}.png?v=${v}`;
const row=(image_path,media_type='episode')=>({id:'test',episode_id:id,media_type,image_path});
const published={id,revision:current,status:'published',complete:true,panels:[{order:1},{order:2}]};
async function render(rows,record){
 let reads=0;
 const q=await onRequestGet({env:{MANDARINITA_INBOX:{prepare:()=>({all:async()=>({results:rows})})},MANDARINITA_PROJECTS:{get:async key=>{assert.equal(key,'published/episodes/'+id+'/manifest.json');reads++;return {json:async()=>record}}}}});
 const p=await q.json();return {urls:p.banners.map(x=>x.fields['hero.image'].es),reads};
}
test('banner gets the current public revision and preserves static image and selected panel',async()=>{
 assert.deepEqual(await render([row(url(1)),row(url(2)),row('assets/custom.png','image')],published),{urls:[url(1,current),url(2,current),'assets/custom.png'],reads:1});
});
test('no unpublished, missing or removed panel in the public response',async()=>{
 for(const record of [null,{...published,status:'unpublished'},{...published,status:'scheduled',publishedAt:'2099-01-01'},{...published,panels:[{order:2}]}]){
  assert.deepEqual((await render([row(url(1))],record)).urls,[null]);
 }
});
test('the Taller initializes with two ink toggles and keeps them in sync',()=>{
 const js=readFileSync('editor.js','utf8');
 const s=/const lineSnapControls=[^\n]+;[\s\S]+?(?=\n    \$\('#group-drawing'\)\.onclick)/.exec(js)?.[0];
 assert.ok(s);
 for(const size of [0,1,2]){
  const inputs=Array.from({length:size},()=>({addEventListener(_,fn){this.change=fn}}));
  const writes=[];
  vm.runInNewContext('let snapReleasedLine = true;'+s,{$:()=>inputs[0],$$:()=>inputs,localStorage:{setItem(...params){writes.push(params)}},SNAP_RELEASED_LINE_KEY:'snap'});
  assert.ok(inputs.every(x=>x.checked));
  if(size){inputs[0].checked=false;inputs[0].change();assert.ok(inputs.every(x=>!x.checked));assert.deepEqual(writes,[['snap','0']]);}
 }
});
test('home has a lighter default plus fallback and all optimized files resolve',()=>{
 const home=readFileSync('index.html','utf8'), script=readFileSync('site-content.js','utf8');
 const paths=[...home.matchAll(/src="(assets\/(?:home-previews\/[^"]+|hero-mandy-mando-morita\.webp))"/g)].map(x=>x[1]);
 assert.ok(paths.length>=1);
 for(const file of paths)assert.ok(existsSync(file),file);
 assert.match(script,/heroImage\?\.addEventListener\('error', restoreHeroArt\)/);
});
