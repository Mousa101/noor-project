#!/usr/bin/env node
// Converts a tafsir download (fetch-books.mjs) into one Tafsir content package per book
// (tools/content-import/FORMAT.md §4.3). Scripted and reviewed; commentary is copied exactly as the
// dataset gives it: no normalisation, trimming or correction (CLAUDE.md rule 1).
//
//   node tools/tafsir/build-packages.mjs <download-dir> <new-packages-dir> [retrievedAt YYYY-MM-DD]
//
// When a book explains several ayahs together, the dataset repeats the same commentary under each of them
// (or, in some books, leaves the later ones empty). Consecutive ayahs whose text is byte-identical, or empty,
// are folded into one entry covering the range; the text itself is never touched. Ayahs a book leaves out
// are gaps (shown as unavailable). Verse counts come from the bundled Quran text (ADR-037).

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOOKS, DATASET_BASE, DATASET_VERSION } from './books.mjs';

const [rawArg, outArg, retrievedAt = new Date().toISOString().slice(0, 10)] = process.argv.slice(2);
if (!rawArg || !outArg) {
  console.error('usage: node tools/tafsir/build-packages.mjs <download-dir> <new-packages-dir> [retrievedAt]');
  process.exit(2);
}
const raw = resolve(rawArg);
const out = resolve(outArg);
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const fail = msg => {
  throw new Error(msg);
};

const quran = JSON.parse(await readFile(join(repo, 'mobile', 'src', 'assets', 'data', 'quran.json'), 'utf8'));
const ayahCounts = quran.surahs.map(s => s.ayahCount);
const firstVerse = [];
ayahCounts.reduce((next, count, i) => ((firstVerse[i + 1] = next), next + count), 1);

await mkdir(out, { recursive: true });
if ((await readdir(out)).length > 0) fail(`${out} is not empty`);

const zero = '0'.repeat(64);
for (const book of BOOKS) {
  const files = (await readdir(join(raw, book.id))).sort();
  if (files.length !== 114) fail(`${book.id}: ${files.length} files`);
  const entries = [];
  let gaps = 0;
  for (let s = 1; s <= 114; s++) {
    const bytes = await readFile(join(raw, book.id, `${s}.json`));
    const list = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, ''));
    if (!Array.isArray(list) || list.length > ayahCounts[s - 1]) fail(`${book.id} ${s}: ${list.length} ayahs, at most ${ayahCounts[s - 1]}`);
    let open = null; // the entry the next ayah may extend
    let lastAyah = 0;
    for (const item of list) {
      const keys = Object.keys(item).sort().join(',');
      if (keys !== 'ayah,surah,text') fail(`${book.id} ${s}: fields ${keys}`);
      if (item.surah !== s || !Number.isInteger(item.ayah) || item.ayah <= lastAyah || item.ayah > ayahCounts[s - 1]) {
        fail(`${book.id} ${s}: ayah label ${item.surah}:${item.ayah} after ${lastAyah}`);
      }
      if (typeof item.text !== 'string') fail(`${book.id} ${s}:${item.ayah}: text is not a string`);
      const verseId = firstVerse[s] + item.ayah - 1;
      const adjacent = open && open.toVerseId === verseId - 1;
      if (item.ayah !== lastAyah + 1) open = null; // an omitted ayah ends any group
      lastAyah = item.ayah;
      if (item.text.trim() === '' || (adjacent && open && item.text === open.text)) {
        if (open) open.toVerseId = verseId;
        else gaps++;
        continue;
      }
      open = { fromVerseId: verseId, toVerseId: verseId, text: item.text };
      entries.push(open);
    }
    gaps += ayahCounts[s - 1] - list.length;
  }

  const dir = join(out, `tafsir-${book.id}`);
  await mkdir(join(dir, 'data'), { recursive: true });
  await writeFile(join(dir, 'data', 'book.json'), JSON.stringify({ nameArabic: book.nameArabic, author: book.author }) + '\n', 'utf8');
  await writeFile(join(dir, 'data', 'entries.jsonl'), entries.map(e => JSON.stringify(e)).join('\n') + '\n', 'utf8');
  const manifest = {
    format: 'noor-content-package',
    formatVersion: 1,
    kind: 'Tafsir',
    packageId: `tafsir-${book.id}-ar`,
    version: '1.0.0',
    description: `${book.nameArabic} — ${book.author}. QUL resource ${book.qul}, via spa5k/tafsir_api ${DATASET_VERSION} (${book.slug}). Ayahs explained together are one entry covering their range.`,
    source: {
      name: `${book.nameArabic} — ${book.author}`,
      publisher: 'Quranic Universal Library (Tarteel), mirrored by spa5k/tafsir_api',
      url: `${DATASET_BASE}/${book.slug}/`,
      license: 'Free to use, confirmed by the product owner on 2026-12-03 (ADR-038). Publisher terms for this edition to be filed in ContentSources before release.',
      licenseUrl: `https://qul.tarteel.ai/resources/tafsir/${book.qul}`,
      attribution: `${book.nameArabic} — ${book.author} (Quranic Universal Library, qul.tarteel.ai)`,
      retrievedAt,
      upstreamVersion: DATASET_VERSION,
    },
    files: [
      { path: 'data/book.json', role: 'book', sha256: zero, bytes: 0 },
      { path: 'data/entries.jsonl', role: 'entries', sha256: zero, bytes: 0 },
    ],
  };
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  const covered = entries.reduce((n, e) => n + e.toVerseId - e.fromVerseId + 1, 0);
  console.log(`${book.id}: ${entries.length} entries covering ${covered} verses, ${gaps} without commentary (unsealed)`);
}
