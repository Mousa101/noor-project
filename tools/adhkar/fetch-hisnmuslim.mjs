#!/usr/bin/env node
// Downloads the Arabic Hisn al-Muslim data published by hisnmuslim.com (D-16, ADR-036)
// into an empty folder, byte for byte. Nothing is parsed into the repo here: the files are
// untrusted downloads until build-package.mjs has read them and noor-content has validated
// the package.
//
//   node tools/adhkar/fetch-hisnmuslim.mjs <empty-download-dir>
//
// Writes husn_ar.json (the chapter index) and <chapterId>.json for each chapter.
// No dependencies (Node >= 22).

import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const BASE = 'https://www.hisnmuslim.com/api/ar/';
const INDEX = 'husn_ar.json';

const dir = process.argv[2];
if (!dir) {
  console.error('usage: node tools/adhkar/fetch-hisnmuslim.mjs <empty-download-dir>');
  process.exit(2);
}
const out = resolve(dir);
await mkdir(out, { recursive: true });
if ((await readdir(out)).length > 0) {
  console.error(`${out} is not empty. Use a new, empty folder for every download.`);
  process.exit(2);
}

async function get(name) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(BASE + name, { signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = Buffer.from(await res.arrayBuffer());
      await writeFile(join(out, name), bytes);
      return bytes;
    } catch (e) {
      if (attempt >= 3) throw new Error(`${name}: ${e.message}`);
      await new Promise(r => setTimeout(r, 1000 * attempt));
    }
  }
}

const index = JSON.parse((await get(INDEX)).toString('utf8').replace(/^﻿/, ''));
const chapters = Object.values(index)[0];
if (!Array.isArray(chapters)) throw new Error('unexpected index shape');

const ids = chapters.map(c => c.ID);
if (ids.some(id => !Number.isInteger(id) || id <= 0) || new Set(ids).size !== ids.length) {
  throw new Error('chapter ids are not unique positive integers');
}
for (const id of ids) {
  await get(`${id}.json`); // sequential: be gentle with a small volunteer site
}
console.log(`Downloaded the index and ${ids.length} chapters to ${out}`);
