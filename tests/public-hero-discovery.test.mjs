import fs from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesPreview } from '../functions/_lib/responsive-panels.js';
const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('fallback artwork retains canonical assets and has three proportional alpha-capable WebP previews',()=>{
  const html=read('index.html'),middleware=read('functions/_middleware.js'),client=read('site-content.js');
  for(const width of [480,720,1080]){
    const path='assets/hero-mandy-mando-morita-'+width+'.webp';
    const bytes=fs.readFileSync(new URL('../'+path,import.meta.url));
    assert.ok(matchesPreview(bytes,'webp',width,width*3/4));
    assert.ok(bytes.length<200000);
    assert.ok(html.includes('/'+path+' '+width+'w'));
  }
  assert.match(html,/src="assets\/hero-mandy-mando-morita.webp"/);
  assert.match(middleware,/if\(!isStaticHero\)\{\s*rewriter\.on\('source.hero-static-preview'/);
  assert.match(client,/if\(isStaticHero\(original\)\)return format==='webp'\?STATIC_HERO_SRCSET:''/);
});
test('decorative orbit has the same selected episode links in a stable discovery list',()=>{
  const html=read('index.html'),css=read('styles.css'),orbit=read('hero-orbit.js');
  assert.match(html,/class="hero-episode-orbit" aria-hidden="true"/);
  assert.match(html,/id="hero-discover-list"/);
  assert.match(orbit,/const anchor = document.createElement\('div'\)/);
  assert.match(orbit,/cards\.push\(\{ anchor, episode, index, link, title \}\)/);
  assert.match(orbit,/link.href = `episodios.html\?episode=\$\{encodeURIComponent\(episode.id\)\}/);
  assert.doesNotMatch(orbit,/anchor.href/);
  assert.match(css,/\.hero-discover a\{[^}]*min-height:44px/);
});
test('Instagram reader link is only attached with its verified original permalink',()=>{
  const reader=read('episode-reader-instagram.js');
  assert.match(reader,/if\(url\)\{anchor.href=url;anchor.hidden=false;if\(!anchor.isConnected\)utility.append\(anchor\);\}/);
  assert.match(reader,/else \{anchor.remove\(\);anchor.hidden=true;anchor.removeAttribute\('href'\);\}/);
  assert.match(reader,/if\(state.id===id\)show\(anchor,url\|\|fallback,utility\)/);
  assert.equal((reader.match(/utility\.append\(anchor\)/g)||[]).length,1);
});
