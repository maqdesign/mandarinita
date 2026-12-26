import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const app = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');

// Dimensions are the actual 240w WebP headers from the published main tree.
// The small file is a responsive preview; the original download is unchanged.
const expected = {
  "assets/home-portraits/mandy-transparent-240.webp": [
    240,
    271
  ],
  "assets/home-portraits/mando-transparent-240.webp": [
    240,
    248
  ],
  "assets/home-portraits/greg-transparent-240.webp": [
    240,
    288
  ],
  "assets/home-portraits/limon-agrio-transparent-240.webp": [
    240,
    227
  ],
  "assets/home-portraits/aguacatelo-transparent-240.webp": [
    240,
    376
  ],
  "assets/home-portraits/morita-240.webp": [
    240,
    192
  ],
  "assets/home-portraits/don-guineo-transparent-240.webp": [
    240,
    327
  ],
  "assets/home-portraits/manzanillo-transparent-240.webp": [
    240,
    223
  ],
  "assets/home-portraits/sra-pera-transparent-240.webp": [
    240,
    360
  ],
  "assets/home-portraits/sandy-transparent-240.webp": [
    240,
    275
  ],
  "assets/home-portraits/cherrys-transparent-240.webp": [
    240,
    210
  ],
  "assets/home-portraits/superfreso-transparent-240.webp": [
    240,
    233
  ],
  "assets/home-portraits/don-pepino-transparent-240.webp": [
    240,
    428
  ],
  "assets/home-portraits/champi-transparent-240.webp": [
    240,
    295
  ]
};

test('home cast uses the 14 real 240w previews, real proportions, lazy auto sizes, and retains original downloads', () => {
  const tags = [...index.matchAll(/<img\b[^>]*>/g)].map(match=>match[0]);
  for(const [path,[width,height]] of Object.entries(expected)) {
    const tag = tags.find(value=>value.includes('src="'+path+'"'));
    assert.ok(tag, path);
    assert.ok(tag.includes('srcset="'+path+' 240w,'), path);
    assert.ok(tag.includes('sizes="auto, '), path);
    assert.ok(tag.includes('width="'+width+'" height="'+height+'"'), path);
    assert.ok(tag.includes('loading="lazy" decoding="async" fetchpriority="low"'), path);
    assert.ok(tag.includes('data-download-src="assets/watermarked/characters/'), path);
  }
});

test('public carousel preserves small marker while providing a 44px target outside the export preview', () => {
  assert.ok(css.includes('body:not(.hero-only-preview) .hero-carousel-dot[aria-current=true]'));
  assert.ok(css.includes('flex:0 0 44px;width:44px;height:44px;min-width:44px;min-height:44px'));
  assert.ok(css.includes('.hero-carousel-dot::before{content:"";width:9px;height:9px;'));
});

test('download labels distinguish episodes in Spanish and English and update on switching language', () => {
  assert.ok(app.includes('Descargar imagen con firma del episodio ${entry.episodeNumber}: ${catalogTitle(entry)}'));
  assert.ok(app.includes('Download credited image for episode ${entry.episodeNumber}: ${catalogTitle(entry)}'));
  assert.ok(app.includes('download.setAttribute(\'aria-label\',downloadCopy())'));
  assert.ok(app.includes('downloadCopy()));'));
});

test('home cover dimensions come from the loaded original ratio, not a guessed ratio', () => {
  assert.ok(app.includes('cover.width=cover.naturalWidth;cover.height=cover.naturalHeight'));
  assert.ok(app.includes("cover.addEventListener('load',setNaturalSize)"));
});

test('home loads the licensed local variable fonts with swap; only the heading face is preloaded', () => {
  assert.ok(index.includes("font-family:'Fredoka';src:url('/assets/fonts/fredoka-latin.woff2') format('woff2');font-style:normal;font-weight:400 700;font-display:swap"));
  assert.ok(index.includes("font-family:'Work Sans';src:url('/assets/fonts/work-sans-latin.woff2') format('woff2');font-style:normal;font-weight:400 700;font-display:swap"));
  assert.ok(index.includes('rel="preload" href="/assets/fonts/fredoka-latin.woff2" as="font"'));
  assert.equal(index.includes('fonts.googleapis.com'), false);
  assert.equal(index.includes('fonts.gstatic.com'), false);
  assert.equal(index.includes('rel="preload" href="/assets/fonts/work-sans-latin.woff2"'), false);
});
