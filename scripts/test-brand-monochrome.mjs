import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BRAND_PALETTE, BRAND_BACKGROUNDS, getBrandSwatch, getBrandVariant, getBrandContrast } from '../assets/brand/brand-palette.mjs';
const read = p => readFileSync(new URL('../'+p, import.meta.url), 'utf8');
const master = read('assets/mandarinita-logo.svg');
const original = Array.from(master.matchAll(/<path d="([^"]+)"([^>]*)\/>/g), m => m[1]);
const catalog = JSON.parse(read('assets/brand/catalog.json'));
const pathList = svg => Array.from(svg.matchAll(/<path(?: fill-rule="evenodd")? d="([^"]+)"\/>/g),m=>m[1]);
test('monochrome brand candidates keep canonical geometry and face cutouts', () => {
  assert.equal(catalog.assets.length, 10);
  assert.equal(new Set(catalog.assets.map(a=>a.id)).size,10);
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
test('preview has guarded noindex interface, fixed swatches and no arbitrary colors', () => {
 const demo=read('prototypes/brand-monochrome-preview.html');
 assert(demo.includes('noindex,nofollow'));
 assert(demo.includes('id="sheet"'));
 assert(demo.includes('mandarinita-taller-qa.pages.dev'));
 for(const p of BRAND_PALETTE)assert(demo.includes('data-ink="'+p.id+'"'));
 assert(demo.includes('/assets/brand/brand-palette.mjs'));
 assert(!demo.includes('type="color"'));
});

test('exact source palette and allowlist, all paths and colors fixed', () => {
  const official = Array.from(master.matchAll(/(?:fill|stroke)="(#[0-9a-f]{6})"/gi),x=>x[1].toUpperCase());
  assert.deepEqual(new Set(official),new Set(['#607D3B','#F87209','#55504D']));
  assert.deepEqual(BRAND_PALETTE.map(s=>s.ink),['#000000','#FFFFFF','#F87209','#607D3B','#55504D']);
  assert.deepEqual(BRAND_PALETTE,catalog.palette.swatches);
  for (const a of catalog.assets) {
    const lockup=a.width===405?'imagotipo':'simbolo';
    const v=getBrandVariant(a.paletteId,lockup);
    assert.equal(v.path,'/'+a.path);assert.equal(v.ink,a.ink);assert.equal(v.id,a.id);
  }
  for (const invalid of ['#FF0000','custom','toString','__proto__','../logo','',null]) {
    assert.equal(getBrandSwatch(invalid),null);assert.equal(getBrandVariant(invalid),null);
  }
  assert.equal(getBrandVariant('verde','../foo'),null);
  assert.equal(getBrandContrast('verde','toString'),null);
});
test('all 5 × 2 contrast ratios match independent calculation and color recommendations', () => {
  const luminance=h=>{const c=h.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
  for (const s of BRAND_PALETTE) for (const [bg,color] of Object.entries(BRAND_BACKGROUNDS)){
    const x=luminance(s.ink),y=luminance(color);
    const ratio=+( (Math.max(x,y)+.05)/(Math.min(x,y)+.05)).toFixed(2);
    assert.equal(getBrandContrast(s.id,bg).ratio,ratio);
    assert.equal(getBrandContrast(s.id,bg).passes,ratio>=4.5);
    if(bg===s.recommendedBackground)assert(ratio>=4.5);
  }
});
