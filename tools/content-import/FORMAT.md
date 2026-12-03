# NOOR content package format, version 1

Status: **v1 (P1-T5; `Adhkar` rules P3-T7)**. The `QuranText` and `Adhkar` kinds have content rules. Every other kind is rejected by the validator (fail-closed) until its rules are written and reviewed.

A content package is the only way Quran text, word data, Mushaf layouts, tajweed, tafsir, translations, adhkar and recitation timings enter NOOR (CLAUDE.md rule 1, ADR-010). The data in a package comes from a licensed, verified source. It is never typed by hand, generated, or "corrected" by the tool.

## 1. Layout
A package is a directory (later also a `.zip` of that directory, with the same contents):

```
<package>/
├── manifest.json        # this format; the only file outside data/
└── data/                # every data file, all listed in manifest.json
    ├── surahs.json
    └── verses.jsonl
```

- Every file under the package must be listed in `manifest.json`. Unlisted files (including `.DS_Store`, notes, backups) make the package invalid.
- Paths are relative, use `/`, start with `data/`, and each segment uses only ASCII letters, digits, `.`, `_` and `-`. No `.`/`..` segments and no symbolic links or junctions.
- Text files (`.json`, `.jsonl`, `.txt`, `.csv`, `.tsv`, `.xml`) are UTF-8 **without** a byte-order mark. JSON Lines use LF line endings.
- Text is stored **exactly as the source provides it**. No Unicode normalisation, trimming or re-encoding anywhere in the pipeline (DATABASE_DESIGN §1).

## 2. `manifest.json`
```json
{
  "format": "noor-content-package",
  "formatVersion": 1,
  "kind": "QuranText",
  "packageId": "quran-text-hafs-example",
  "version": "1.0.0",
  "riwayah": "Hafs",
  "description": "Optional free text",
  "source": {
    "name": "Source name",
    "publisher": "Optional publisher",
    "url": "https://source.example/download",
    "license": "Licence name or terms",
    "licenseUrl": "https://source.example/licence",
    "attribution": "Attribution text the licence requires",
    "retrievedAt": "2026-01-01",
    "upstreamVersion": "Optional upstream version or release tag"
  },
  "files": [
    { "path": "data/surahs.json",  "role": "surahs", "sha256": "<64 lowercase hex>", "bytes": 12345 },
    { "path": "data/verses.jsonl", "role": "verses", "sha256": "<64 lowercase hex>", "bytes": 67890 }
  ]
}
```

| Field | Rule |
|---|---|
| `format`, `formatVersion` | Exactly `"noor-content-package"` and `1`. |
| `kind` | `QuranText`, `Mushaf`, `Tafsir`, `Adhkar`, `Timings`, `Translation` (same as `ContentPackages.Kind`). |
| `packageId` | 3–64 chars, lowercase letters/digits separated by `.` or `-`. Stable across versions of the same package. |
| `version` | `MAJOR.MINOR.PATCH`. |
| `riwayah` | Optional in general; if present it must be `Hafs` (D-22). **Required** (`Hafs`) for `QuranText`. |
| `source.*` | `name`, `url` (absolute http/https), `license`, `attribution` and `retrievedAt` (not in the future) are required. `licenseUrl` is recommended (warning if missing). Maps to `quran.ContentSources`. |
| `files[]` | Non-empty. Unique paths (case-insensitive) and unique `role`s (lowercase letters, digits, `-`). `sha256` and `bytes` describe the file exactly. |

Parsing is strict: unknown properties, missing required properties, `null` in a required field, comments, trailing commas and numeric enum values are all errors.

## 3. Checksums and the package SHA-256
- Each file's `sha256` is the SHA-256 of its exact bytes; `bytes` is its length.
- The **package SHA-256** is the SHA-256 of the exact bytes of `manifest.json`. Because the manifest contains every file's checksum, this single value identifies the whole package. It is the value stored in `ContentPackages.Sha256`, shown to both approvers, and checked again by the mobile app when it installs the package.
- `noor-content seal` writes `sha256` and `bytes` for every listed file and rewrites the manifest deterministically (2-space indent, LF, trailing newline), so sealing an unchanged package gives the same package SHA-256.

## 4. Kind rules

### 4.1 `QuranText` (Hafs)
Two required files, by role, and two optional ones (§4.1.1):

**`surahs`**: a JSON array of 114 objects, in order (fields follow `quran.Surahs`):

| Field | Type | Rule |
|---|---|---|
| `number` | int | 1…114, equal to its position |
| `nameArabic` | string | non-empty, no leading/trailing whitespace |
| `nameTransliterated`, `nameEnglish` | string? | optional |
| `revelationType` | `"Makki"` \| `"Madani"` | required |
| `revelationOrder` | int? | optional; 1…114, unique |
| `ayahCount` | int | ≥ 1; the 114 counts must add up to **6236** |

**`verses`**: JSON Lines, one verse per line, 6236 lines in `VerseId` order (fields follow `quran.Verses`):

```json
{"verseId":1,"surah":1,"ayah":1,"textUthmani":"…","textImlaei":"…"}
```

| Field | Rule |
|---|---|
| `verseId` | equals the line number (1…6236), never renumbered (CLAUDE.md rule 2) |
| `surah`, `ayah` | must match the position implied by the surah table's `ayahCount`s (`VerseKey = "surah:ayah"`) |
| `textUthmani` | required; not empty, no leading/trailing whitespace, no control characters, no U+FFFD |
| `textImlaei` | optional (search text); same text rules when present |

The validator holds **no Quranic data of its own**. It checks the frozen totals (114 surahs, 6236 verses) and the package's internal consistency. It does not check that the text is correct. Correctness comes from the verified source (D-02), the two-person approval and the scholarly review (R-01).

#### 4.1.1 Optional roles
**`divisions`** (JSON object): start VerseIds of the Madani Mushaf divisions and the sajda verses.

```json
{"juz":[1,149,…],"hizbQuarters":[1,33,…],"pages":[1,8,…],"sajdas":[{"verseId":1160,"type":"Recommended"},…]}
```
`juz` has 30 entries, `hizbQuarters` 240, `pages` 604; each starts at 1 and increases strictly within 1–6236. `sajdas` is non-empty, increasing, `type` `Recommended` or `Obligatory`. Errors: QRN012.

**`notice`** (text): the source's copyright and licence text, verbatim, where the licence requires it to travel with derived files (Tanzil). Must not be empty (QRN013).

Words, Mushaf line layout and tajweed are separate roles or kinds, added with their own rules when their sources are chosen.

### 4.2 `Adhkar`
Exactly two files, by role. The validator checks structure only; it holds no adhkar text and never judges wording, sources or grading.

**`chapters`**: a JSON array, in display order (fields follow `adhkar.Categories`):

| Field | Type | Rule |
|---|---|---|
| `id` | int | ≥ 1, unique (the source's chapter id; never renumbered) |
| `title` | string | not empty; no control characters or U+FFFD |
| `sortOrder` | int | equal to its position (1…n) |
| `audioUrl` | string? | absolute http(s) URL when present |

**`items`**: JSON Lines, one item per line (fields follow `adhkar.Items`):

```json
{"id":75,"chapterId":27,"position":1,"text":"…","repeat":1,"audioUrl":"…"}
```

| Field | Rule |
|---|---|
| `id` | ≥ 1, unique |
| `chapterId` | must be in the chapter table |
| `position` | 1, 2, 3… within each chapter, in file order |
| `text` | not empty; no control characters other than `\n`, no U+FFFD. Leading/trailing whitespace is kept as the source has it and reported as a warning (ADH009). |
| `repeat` | ≥ 1 |
| `audioUrl` | optional; absolute http(s) URL |

Every chapter must have at least one item.

## 5. Rule codes
Codes are stable: never renumber or reuse one. Errors make a package invalid; warnings do not.

| Code | Meaning |
|---|---|
| PKG001 | `manifest.json` missing |
| PKG002 | Manifest does not match the schema, or a header field is invalid (warning: `licenseUrl` missing) |
| PKG003 | Unsafe path, symbolic link or junction |
| PKG004 | Listed file does not exist |
| PKG005 | File size differs from `bytes` |
| PKG006 | File SHA-256 differs from `sha256` |
| PKG007 | File present but not listed |
| PKG008 | Text file is not strict UTF-8, or has a byte-order mark |
| PKG009 | No rules exist for this kind yet (fail-closed) |
| PKG010 | Riwayah missing (QuranText) or not `Hafs` |
| PKG011 | Path or role listed twice |
| PKG012 | (warning) Kind rules skipped because integrity checks failed |
| PKG999 | Too many issues; the list was truncated |
| QRN001 | Surah count is not 114 |
| QRN002 | Surah numbers are not 1…114 in order |
| QRN003 | An `ayahCount` is < 1, or the counts do not add up to 6236 |
| QRN004 | Invalid surah field (`nameArabic`, `revelationOrder`) |
| QRN005 | Malformed record (surah table, or a verse line), or CR line endings |
| QRN006 | Verse line count is not 6236 |
| QRN007 | `verseId` out of sequence |
| QRN008 | `surah:ayah` disagrees with the surah table |
| QRN009 | QuranText roles missing `surahs`/`verses`, or a role other than those and `divisions`/`notice` |
| QRN011 | Invalid verse text |
| QRN012 | Invalid `divisions` (counts, order, range, sajda type) |
| QRN013 | Empty `notice` file |
| ADH001 | Adhkar file roles are not exactly `chapters` + `items` |
| ADH002 | Malformed record (chapter table or item line), or CR line endings |
| ADH003 | Invalid chapter field (`id`, `sortOrder`, `title`, `audioUrl`) |
| ADH004 | Invalid item field (`id`, `repeat`, `audioUrl`) |
| ADH005 | Item refers to a chapter that is not in the table |
| ADH006 | Item positions are not 1, 2, 3… within a chapter |
| ADH007 | Invalid item text |
| ADH008 | Chapter without items |
| ADH009 | (warning) Text has leading/trailing whitespace, kept as the source has it |

## 6. Lifecycle (where this tool stops)
1. **Prepare** (tool, offline): convert the licensed source into the layout above with a reviewed, scripted converter. Never edit text by hand.
2. **Seal** (tool): `noor-content seal <dir>`.
3. **Validate** (tool): `noor-content validate <dir>` must exit 0.
4. **Upload → validate → diff → approve (a second person) → activate → rollback**: on the server, `/api/admin/v1/content/packages` (API_CONTRACTS, Phase 2). The server re-runs this same validator. Approval must come from a different person than the importer (ADR-010, AUTHENTICATION). **The tool never approves or activates anything.**
