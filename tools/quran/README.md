# tools/quran

Builds the Quran text the mobile app bundles (`mobile/src/assets/data/quran.json`) from **Tanzil** (D-02, ADR-026, ADR-037). The Quran text enters NOOR only as a sealed, validated `QuranText` content package (CLAUDE.md rule 1, `tools/content-import/FORMAT.md` §4.1). No dependencies (Node ≥ 22).

**Sources**
- Tanzil Quran Text (Uthmani, v1.1), Hafs, downloaded with pause marks, sajdah signs and rub-el-hizb signs on, format `txt-2`. Licence: CC BY 3.0, **verbatim copies only, no changes**, cite Tanzil Project with a link to tanzil.net, and keep Tanzil's copyright block in every derived file (it is `data/NOTICE.txt` in the package and `notice` in the app data).
- Tanzil `quran-data.xml` (CC BY): surah names (Arabic, transliterated, English), Makki/Madani, revelation order, juz, hizb quarters, the 604 Madani page starts, sajdas.

## Rebuild
Use a new, empty folder for every download. Packages are not committed (`tools/content-import/packages/` is ignored).
```bash
node tools/quran/fetch-tanzil.mjs /tmp/tanzil-raw
node tools/quran/build-package.mjs /tmp/tanzil-raw tools/content-import/packages/quran-tanzil 2026-12-03
cd tools/content-import
dotnet run --project src/Noor.ContentImport.Cli -- seal     packages/quran-tanzil
dotnet run --project src/Noor.ContentImport.Cli -- validate packages/quran-tanzil   # must print VALID
cd ../..
node tools/quran/export-mobile.mjs tools/content-import/packages/quran-tanzil
```
v1.0.0 (retrieved 2026-12-03): 114 surahs, 6236 verses, package SHA-256 `d863b022a744cc9dfaddc81854ac0672c4c372676c6e91bba5e6dbc429a9f4f8`, no warnings. Rebuilding `sura|aya|text` from the package reproduces Tanzil's verse lines byte for byte.

## What the converter does
- Copies each verse's text exactly as served (no trimming, normalisation or correction) with its VerseId (1–6236), surah and ayah.
- Converts the metadata's `sura:aya` positions to VerseIds and checks the surah starts against the ayah counts.
- Copies Tanzil's `#` copyright block verbatim into `NOTICE.txt`, plus the metadata's copyright line.
- Fails on any unexpected line, file, type or order.

## What the app does with it
Shows the text unchanged. Layout only: the basmala of surahs 2–114 (except 9), which Tanzil keeps at the start of verse 1, is shown on its own line above the verse (ADR-037). Shared verses carry the attribution.
