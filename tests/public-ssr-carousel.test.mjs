import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {activeBanner,activeBanners,carouselDotsMarkup} from '../functions/_lib/public-banners.js';
const make=(id,start='',end='',es='Título',en='Title')=>({id,fields:{'hero.startAt':{es:start},'hero.endAt':{es:end},'hero.title.first':{es,en}}});
const at=new Date('2026-12-26T18:00:00Z');
test('same current ordering and boundaries for zero, one and many scheduled banners',()=>{
 const early=make('early','','2026-12-26T14:00:00-04:00');
 const future=make('future','2026-12-26T14:00:01-04:00');
 const start=make('start','2026-12-26T14:00:00-04:00');
 const always=make('always');
 assert.deepEqual(activeBanners([early,future],at),[]);
 assert.equal(activeBanner([early,future],at),null);
 assert.deepEqual(activeBanners([early,future,start],at),[start]);
 assert.deepEqual(activeBanners([early,always,future,start],at),[always,start]);
 assert.equal(activeBanner([early,always,future,start],at),always);
});
test('exact two ordered localized SSR controls with escaped approved title',()=>{
 const a=make('A"','', '', 'Uno " & <', 'One " & <'),b=make('B');
 assert.equal(carouselDotsMarkup([],'es'),'');
 assert.equal(carouselDotsMarkup([a],'en'),'');
 const es=carouselDotsMarkup([a,b],'es'),en=carouselDotsMarkup([a,b],'en');
 assert.equal((es.match(/<button /g)||[]).length,2);
 assert.equal((en.match(/aria-current="true"/g)||[]).length,1);
 assert.match(es,/data-banner-id="A&quot;" aria-current="true" aria-label="Mostrar banner 1: Uno &quot; &amp; &lt;"/);
 assert.match(en,/Show banner 2: Title/);
});
test('SSR uses identical active list and client reuses initial dots; no fake row with one banner',()=>{
 const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const middleware=read('functions/_middleware.js'),client=read('site-content.js'),html=read('index.html'),css=read('styles.css');
 assert.match(middleware,/const active = activeBanners\(banners,instant\)/);
 assert.match(middleware,/if\(active.length>=2\)\{/);
 assert.match(middleware,/node.removeAttribute\('hidden'\);node.setAttribute\('inert',''\)/);
 assert.match(middleware,/node.setInnerContent\(carouselDotsMarkup\(active,lang\),\{html:true\}\)/);
 assert.match(client,/existing.every\(\(dot,index\)=>dot.tagName==='BUTTON'&&dot.dataset.bannerId===String\(banners\[index\].id\)\)/);
 assert.match(client,/controls.removeAttribute\('inert'\)/);
 assert.match(html,/id="hero-carousel-controls"[^>]* hidden/);
 assert.match(css,/min-width:44px;min-height:44px/);
});