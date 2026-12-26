import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const html=fs.readFileSync(new URL('episodios.html',root),'utf8');
const app=fs.readFileSync(new URL('app.js',root),'utf8');
const archive=fs.readFileSync(new URL('episodes-page.js',root),'utf8');
const css=fs.readFileSync(new URL('styles.css',root),'utf8');
const boot=html.match(/<script>\s*(\(\(\)=>\{const root=document\.documentElement,[\s\S]*?\}\)\(\);)\s*<\/script>/)?.[1];
function run(search){
  const documentElement={dataset:{}},events=[],timers=[];
  vm.runInNewContext(boot,{document:{documentElement},location:{search},URLSearchParams,Event,window:{dispatchEvent:event=>events.push(event.type)},setTimeout:(fn,ms)=>timers.push({fn,ms})});
  return{documentElement,events,timers};
}
test('deep entry marks direct reader before paint and releases after a failed load',()=>{
  assert.ok(boot);
  const d=run('?episode=ep-fixture&lang=en');
  assert.equal(d.documentElement.dataset.directEpisode,'pending');
  assert.equal(d.documentElement.dataset.directLanguage,'en');
  assert.equal(d.timers[0].ms,8000);
  d.timers[0].fn();
  assert.equal(d.documentElement.dataset.directEpisode,undefined);
  assert.deepEqual(d.events,['mandarinita:direct-reader-release']);
});
test('completed direct reader stays open until close and ordinary archive is unaffected',()=>{
  const d=run('?episode=ep-fixture');
  d.documentElement.dataset.directEpisode='open';
  d.timers[0].fn();
  assert.equal(d.documentElement.dataset.directEpisode,'open');
  assert.equal(d.events.length,0);
  for(const search of ['', '?episode=invalid', '?character=mando']){
    const ordinary=run(search);
    assert.equal(ordinary.documentElement.dataset.directEpisode,undefined);
    assert.equal(ordinary.timers.length,0);
  }
});
test('archive avoids background render and duplicate direct reader opens',()=>{
  assert.match(css,/html\[data-direct-episode\] body>:[\s\S]*?display:none/);
  assert.match(html,/class="reader-loading" role="status"><img[^>]+width="405" height="151"/);
  assert.match(app,/if\(document\.documentElement\.dataset\.directEpisode==='pending'\)document\.documentElement\.dataset\.directEpisode='open'/);
  assert.match(app,/dialog\.addEventListener\('close',\(\)=>\{\s*if\(dialog\.open\)return;\s*releaseDirectReader\(\)/);
  assert.match(archive,/function renderBatch\(\) \{\s*if\(!archiveInitialized\)return/);
  assert.match(archive,/addEventListener\('mandarinita:direct-reader-release',initializeArchive,\{once:true\}\)/);
  assert.doesNotMatch(archive,/if\(requested\)setTimeout\(\(\)=>openEpisodeFromArchive/);
});
