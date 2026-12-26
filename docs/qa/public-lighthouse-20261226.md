# Public Lighthouse QA — 2026-12-26

## Baseline (official PageSpeed Insights, Lighthouse 13.9.0)

| Route | Form factor | Performance | Accessibility | Best practices | SEO | FCP | LCP | CLS | TBT |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| / | mobile | 74 | 96 | 100 | 100 | 1.7s | 6.5s | .047 | 0ms |
| / | desktop | 96 | 96 | 100 | 100 | .4s | 1.2s | .007 | 0ms |
| /episodios?episode=ep-b55551b8-ced1-4e8c-a6e7-a26e5755a2a2 | mobile | 77 | 100 | 100 | 100 | 1.5s | 1.5s | .608 | 0ms |
| same episode | desktop | 77 | 100 | 100 | 100 | .4s | .9s | .554 | 0ms |

Homepage: https://pagespeed.web.dev/analysis/https-mandarinita-art/4bzm81uzvghtc5cwvqzktg?form_factor=mobile
Episode: https://pagespeed.web.dev/analysis/https-mandarinita-art-episodios/prcnvdfpjmfjblvai0dtj3?form_factor=mobile

Homepage image-delivery opportunity 1,481 KiB mobile / 1,610 KiB desktop; deep archive 2,087 KiB mobile. Deep CLS main .601 from archive layout behind direct reader. No CrUX sample; lab scores fluctuate.

## QA implementation
- Existing 240w authorized thumbnails retained for static cards and corrected sizes. Local already-licensed fonts for homepage and archive. Carousel touch targets at least 44px, unique localized accessible download names.
- Optional art derivatives: 480/720/1080 pixels wide, only if original is at least that wide. Exact proportional height. First signed panel only; original signed PNG and download remain unchanged. Browser encoder quality .92 WebP/.90 AVIF, skip unsupported encoders, wrong MIME, larger files and oversize objects. Server validates headers, dimensions, revision and metadata; only advertises successfully written variants. No third-party image service.
- SSR uses source selection with one preferred preload (AVIF if present, otherwise WebP, otherwise PNG), actual dimensions if present, original PNG fallback. Carousel respects same approved revision and switches to PNG if a derivative fails.
- A direct episode link shows fixed loading UI and hides underlying archive until reader close. Archive does not build images/calendar in background, and there is one episode open. Loading releases if missing or after 8s; normal archive starts with first 3 eager, one high priority.
- Existing published manifests with no variant metadata render original PNG; this change does NOT optimize these existing hero files until a controlled backfill. Do not change originals, revision, publication state, schedule, share image, or licensing.

## Image quality fixture (read-only public signed ep106)
Original /api/published-episodes/ep-b55551b8-ced1-4e8c-a6e7-a26e5755a2a2/1.png?v=1af295f2-45cd-4ec8-a2f3-b9342c1d5115, 1080×1350, 872,567 bytes, SHA256 1cb13307b3752815993dc0aceccc84b9e216c87ee041105231a0e192dd957e28. Pillow LANCZOS reference, measured each resized version against that same reference. Generated in memory only, NOT uploaded. Browser encoder output may differ; compare actual generated output before release.

| Format | 480w bytes / PSNR | 720w bytes / PSNR | 1080w bytes / PSNR |
|---|---:|---:|---:|
| WebP Q92 | 44,468 / 37.27 | 74,874 / 39.52 | 125,344 / 41.60 |
| AVIF Q90 (4:4:4) | 45,272 / 44.39 | 78,117 / 45.26 | 133,559 / 46.51 |
| WebP lossless | 146,256 / exact | 265,812 / exact | 425,764 / exact |

At 720 pixels the visually compared text and black outlines remain legible; AVIF preserved color better. Lossless WebP is pixel-exact at its respective resized dimensions (not identical to full-res original when downsized). Preview compression is not an instruction to alter artwork or the download source.

## Release gate / safe backfill
1. Verify QA synthetic published manifest with all sizes and formats, missing variant, invalid size, revision mismatch, scheduled/withdrawn record, legacy unchanged, signed PNG download unchanged. Inspect browser network to confirm no alternate-format/full PNG double-fetch when variants exist and select from device DPR.
2. Verify direct archived episode with valid ID, missing ID, catalog failure, slow response >8s, finish/next/previous/close, keyboard focus, Spanish/English, standard archive filter/calendar, mobile and desktop. Compare three cold lab runs for each route, median LCP/CLS and screenshots. Do not assert 100 without measurements.
3. Existing hero backfill requires explicit approval and independent accounting of R2 usage. Generate from approved original in isolated local environment; visually confirm each size and verify source hash/revision. In an authorized write window, write new derivative keys only (id/revision/format/width), validate readback, append metadata atomically guarded by unchanged current revision/source hash. On manifest conflict stop; never replace original or mutate publish state. Re-audit real site after authorized deployment.
4. Existing previews remain functional without metadata. Do not enable a paid image service. Keep lossless option for any artwork that cannot tolerate lossy compression.

No production deployment or R2 mutations performed by this QA.
