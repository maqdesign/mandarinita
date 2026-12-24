import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../'+p, import.meta.url), 'utf8');
const master = read('assets/mandarinita-logo.svg');
const original = Array.from(master.matchAll(/<path d="([^"]+)"([^>]*)\/>/g), m => m[1]);
const catalog = JSON.parse(read('assets/brand/catalog.json'));
const pathList = svg => Array.from(svg.matchAll(/<path(?: fill-rule="evenodd")? d="([^"]+)"\/>/g),m=>m[1]);
test('monochrome brand candidates keep canonical geometry and face cutouts', () => {
  assert.equal(catalog.assets.length, 4);
  assert.equal(new Set(catalog.assets.map(a=>a.id)).size,4);
  for (const a of catalog.assets) {
    const svg=read(a.path);
    assert(svg.includes(`viewBox="0 0 ${a.width} 151" fill="${a.ink}"`));
    assert(svg.includes('fill-rule="evenodd"'));
    const expected=[original[0], [original[1],original[2],original[4],original[6]].join(' ')];
    if(a.width===405)expected.push(...original.slice(8));
    assert.deepEqual(pathList(svg), expected);
    assert(!/<(?:rect|image|mask|filter|text|script|use)\b/i.test(svg));
    assert.equal(new Set(svg.match(/#[0-9a-f]{6}/gi)).size,1);
  }
});
test('black and white paths match exactly for both lockups', () => {
  for (const lockup of ['imagotipo','simbolo']){
    const b=read(`assets/brand/mandarinita-${lockup}-negro.svg`);
    const w=read(`assets/brand/mandarinita-${lockup}-blanco.svg`);
    assert.deepEqual(pathList(b),pathList(w));
  }
});
test('preview has guarded noindex interface and references all four variants', () => {
 const demo=read('prototypes/brand-monochrome-preview.html');
 assert(demo.includes('noindex,nofollow'));
 assert(demo.includes('id="sheet"'));
 assert(demo.includes('mandarinita-bbb'));
 for(const a of catalog.assets)assert(demo.includes('/'+a.path));
});
