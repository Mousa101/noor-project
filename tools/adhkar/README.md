# tools/adhkar

Builds the adhkar the mobile app bundles (`mobile/src/assets/data/adhkar.json`) from **Hisn al-Muslim as published by hisnmuslim.com** (D-16, ADR-036). Adhkar enter NOOR only as a sealed, validated content package (CLAUDE.md rule 1, `tools/content-import/FORMAT.md` §4.2). No dependencies (Node ≥ 22).

**Source:** حصن المسلم من أذكار الكتاب والسنة, سعيد بن علي بن وهف القحطاني, Arabic edition served by `https://www.hisnmuslim.com/api/ar/`. Free to use (product owner, 2026-12-03). Attribution in the app: "حصن المسلم — سعيد بن علي بن وهف القحطاني (hisnmuslim.com)" (`adhkarSource()` in `mobile/src/features/adhkar/adhkarData.ts`), for the about/licences page (26).

## Rebuild
Use a new, empty folder for every download. Packages are not committed (`tools/content-import/packages/` is ignored).
```bash
node tools/adhkar/fetch-hisnmuslim.mjs /tmp/hisn-raw                       # index + 132 chapter files, byte for byte
node tools/adhkar/build-package.mjs /tmp/hisn-raw tools/content-import/packages/adhkar-hisn 2026-12-03
cd tools/content-import
dotnet run --project src/Noor.ContentImport.Cli -- seal     packages/adhkar-hisn
dotnet run --project src/Noor.ContentImport.Cli -- validate packages/adhkar-hisn   # must print VALID
cd ../..
node tools/adhkar/export-mobile.mjs tools/content-import/packages/adhkar-hisn
```
v1.0.0 (retrieved 2026-12-03): 132 chapters, 267 items, package SHA-256 `550a4dc71ae31cd636129637f9b812e4a73ad298bb4622ab487883b17174b690`, 9 ADH009 warnings (edge whitespace in the source, kept).

## What the converter does
- Keeps the site's chapter order and ids, and each item's id, position, Arabic text, repeat count and audio link.
- Removes only the UTF-8 byte-order mark the site sends (encoding, not text). No other change: no trimming, normalisation or correction.
- Fails on any unexpected field, a non-empty translation field, or a file that is missing or not listed.

## What the app receives
`export-mobile.mjs` re-checks every file against the manifest and writes chapters (id, title, order) and items (id, chapter, position, text, repeat) with the package id, version, SHA-256 and source. Audio links stay in the package until audio playback is built (D-15). The app trims edge whitespace for display only.

## Known gaps in this edition
No source references, gradings or virtue texts; morning and evening share one chapter. Some titles carry artefacts from the publisher's PDF conversion (UI_MAPPING §5.5). These are reported, never fixed by hand.
