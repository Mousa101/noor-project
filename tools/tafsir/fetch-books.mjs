#!/usr/bin/env node
// Downloads the seven tafsir books (ADR-038) from the pinned dataset release into an empty folder,
// byte for byte: <dir>/<book-id>/<surah>.json, 114 files per book. No dependencies (Node >= 22).
//
//   node tools/tafsir/fetch-books.mjs <empty-download-dir> [book-id ...]

import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { BOOKS, DATASET_BASE } from './books.mjs';

const [dirArg, ...only] = process.argv.slice(2);
if (!dirArg) {
  console.error('usage: node tools/tafsir/fetch-books.mjs <empty-download-dir> [book-id ...]');
  process.exit(2);
}
const out = resolve(dirArg);
await mkdir(out, { recursive: true });
if ((await readdir(out)).length > 0) {
  console.error(`${out} is not empty. Use a new, empty folder for every download.`);
  process.exit(2);
}

async function get(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      if (attempt >= 4) throw new Error(`${url}: ${e.message}`);
      await new Promise(r => setTimeout(r, 1500 * attempt));
    }
  }
}

for (const book of BOOKS.filter(b => only.length === 0 || only.includes(b.id))) {
  await mkdir(join(out, book.id));
  let bytes = 0;
  const surahs = Array.from({ length: 114 }, (_, i) => i + 1);
  // Four at a time: polite to the CDN, fast enough for ~800 files.
  for (let i = 0; i < surahs.length; i += 4) {
    await Promise.all(
      surahs.slice(i, i + 4).map(async s => {
        const data = await get(`${DATASET_BASE}/${book.slug}/${s}.json`);
        bytes += data.length;
        await writeFile(join(out, book.id, `${s}.json`), data);
      }),
    );
  }
  console.log(`${book.id}: 114 files, ${(bytes / 1e6).toFixed(1)} MB`);
}
