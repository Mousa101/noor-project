# tools/shorts-dev-seed

Synthetic Shorts content for development (ADR-041), until real shorts can be uploaded and moderated (M1–M4 and
the admin console have no designs yet).

```bash
node tools/shorts-dev-seed/generate.mjs tools/shorts-dev-seed/out     # needs ffmpeg/ffprobe, Node >= 22
```

It writes `out/media/{shortId}/` (HLS `master.m3u8` → `index.m3u8` + 4 s `.ts` segments, 540×960 H.264/AAC, and
`poster.jpg`) and `out/manifest.json`. The API imports the manifest at start-up **in Development only**
(`DevSeed:ShortsManifest`) and serves the media from `Media:Local:Root` through path-scoped signed links.

**What it is, and is not**
- Video: a colour background with ffmpeg's `testsrc2` pattern; audio: a plain 440 Hz tone. **No recitation**,
  no voice, no music.
- Titles say "مقطع تجريبي" (test clip); descriptions say it is generated test media. No tafsir or reflection text.
- Creators are test accounts ("منشئ تجريبي"), flagged `IsTestData`; they are not real people.
- Verse ranges are references (`VerseId`s computed from the app's Tanzil data, `mobile/src/assets/data/quran.json`);
  the app shows the real text for them. Nothing Quranic is written here (CLAUDE.md rule 1).
- 12 published shorts (8 picked for "مختارات نور"), one `PendingReview` and one `Removed` short that must never be
  visible (the `PublishedShorts` rule), 6 series (one featured, one per topic, one creator series).

Ids are derived from names, so every machine gets the same seed. `out/` is not committed.
