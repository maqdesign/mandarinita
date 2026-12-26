import fs from 'node:fs';import test from 'node:test';import assert from 'node:assert/strict';
const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('hero discovery occupies its final row before scripts execute',()=>{
 const html=read('index.html'),orbit=read('hero-orbit.js'),css=read('styles.css');
 assert.match(html,/<details id="hero-discover" class="hero-discover">/);
 assert.match(html,/<ul id="hero-discover-list"><li><a href="\/episodios">/);
 assert.doesNotMatch(orbit,/discovery\.hidden\s*=/);
 assert.match(orbit,/reduceMotion\.matches/);
 assert.match(css,/\.hero-episode-orbit\{position:absolute;inset:0;width:100%;height:100%;contain:layout style;/);
 assert.match(css,/\.episode-orbit-card\{position:absolute;left:50%;top:50%;/);
 assert.doesNotMatch(orbit,/anchor\.style\.(left|top)\s*=/);
});
test('optional machine-readable public summary is explicit; unsupported ARD routes are 404',()=>{
 const llms=read('llms.txt'),middleware=read('functions/_middleware.js');
 assert.match(llms,/^# Mandarinita/);
 assert.match(llms,/https:\/\/mandarinita\.art\/episodios\)/);
 assert.doesNotMatch(llms,/\/\/mandarinita\.art\/(?:admin|editor|taller|qa|api)/i);
 assert.match(middleware,/path==='\/\.well-known\/ard\.json'\|\|path==='\/\.well-known\/ai-catalog\.json'\)\{\s*return new Response\(null,\{status:404/);
});