#!/usr/bin/env node
// Converts a hisnmuslim.com download (fetch-hisnmuslim.mjs) into an Adhkar content package
// (tools/content-import/FORMAT.md §4.2). Scripted and reviewed; text is copied exactly as the
// source gives it: no normalisation, trimming or correction (CLAUDE.md rule 1).
//
//   node tools/adhkar/build-package.mjs <download-dir> <new-package-dir> [retrievedAt YYYY-MM-DD]
//
// Then seal and validate with noor-content (see README.md). No dependencies (Node >= 22).

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const [rawArg, outArg, retrievedAt = new Date().toISOString().slice(0, 10)] = process.argv.slice(2);
if (!rawArg || !outArg) {
  console.error('usage: node tools/adhkar/build-package.mjs <download-dir> <new-package-dir> [retrievedAt]');
  process.exit(2);
}
const raw = resolve(rawArg);
const out = resolve(outArg);

const fail = msg => {
  throw new Error(msg);
};

/** Reads one downloaded JSON file. The site serves UTF-8 with a BOM; the BOM is encoding, not text. */
async function readSourceJson(name) {
  const bytes = await readFile(join(raw, name));
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '');
  return JSON.parse(text);
}

/** The site wraps every list in an object with a single (language or chapter-title) key. */
function singleList(obj, what) {
  const values = Object.values(obj);
  if (values.length !== 1 || !Array.isArray(values[0])) fail(`${what}: expected one list`);
  return values[0];
}

function exactKeys(obj, keys, what) {
  const got = Object.keys(obj).sort().join(',');
  if (got !== [...keys].sort().join(',')) fail(`${what}: fields are ${got}`);
}

const index = singleList(await readSourceJson('husn_ar.json'), 'index');
const expectedFiles = new Set(['husn_ar.json', ...index.map(c => `${c.ID}.json`)]);
const present = await readdir(raw);
const extra = present.filter(f => !expectedFiles.has(f));
const missing = [...expectedFiles].filter(f => !present.includes(f));
if (extra.length || missing.length) fail(`download folder mismatch; extra: ${extra}, missing: ${missing}`);

const chapters = [];
const items = [];
for (const [i, c] of index.entries()) {
  exactKeys(c, ['ID', 'TITLE', 'AUDIO_URL', 'TEXT'], `chapter ${c.ID}`);
  if (typeof c.TITLE !== 'string' || typeof c.AUDIO_URL !== 'string') fail(`chapter ${c.ID}: field types`);
  chapters.push({ id: c.ID, title: c.TITLE, sortOrder: i + 1, audioUrl: c.AUDIO_URL });

  const list = singleList(await readSourceJson(`${c.ID}.json`), `chapter ${c.ID}`);
  if (list.length === 0) fail(`chapter ${c.ID}: no items`);
  for (const [p, it] of list.entries()) {
    exactKeys(it, ['ID', 'ARABIC_TEXT', 'LANGUAGE_ARABIC_TRANSLATED_TEXT', 'TRANSLATED_TEXT', 'REPEAT', 'AUDIO'], `item ${it.ID}`);
    // The Arabic edition leaves both translation fields empty; refuse silently dropping real content.
    if (it.LANGUAGE_ARABIC_TRANSLATED_TEXT !== '' || it.TRANSLATED_TEXT !== '') fail(`item ${it.ID}: unexpected translation text`);
    if (typeof it.ARABIC_TEXT !== 'string' || !Number.isInteger(it.REPEAT) || typeof it.AUDIO !== 'string') {
      fail(`item ${it.ID}: field types`);
    }
    items.push({ id: it.ID, chapterId: c.ID, position: p + 1, text: it.ARABIC_TEXT, repeat: it.REPEAT, audioUrl: it.AUDIO });
  }
}

await mkdir(join(out, 'data'), { recursive: true });
if ((await readdir(out)).some(f => f !== 'data') || (await readdir(join(out, 'data'))).length > 0) {
  fail(`${out} is not empty`);
}

const chaptersJson = '[\n' + chapters.map(c => '  ' + JSON.stringify(c)).join(',\n') + '\n]\n';
const itemsJsonl = items.map(it => JSON.stringify(it)).join('\n') + '\n';
await writeFile(join(out, 'data', 'chapters.json'), chaptersJson, 'utf8');
await writeFile(join(out, 'data', 'items.jsonl'), itemsJsonl, 'utf8');

const zero = '0'.repeat(64);
const manifest = {
  format: 'noor-content-package',
  formatVersion: 1,
  kind: 'Adhkar',
  packageId: 'adhkar-hisn-al-muslim-ar',
  version: '1.0.0',
  description:
    'Hisn al-Muslim (Arabic), as published by hisnmuslim.com: chapters in the site order, item text and repeat counts exactly as served. No source references, gradings or virtue texts are in this edition.',
  source: {
    name: 'حصن المسلم من أذكار الكتاب والسنة — سعيد بن علي بن وهف القحطاني',
    publisher: 'hisnmuslim.com',
    url: 'https://www.hisnmuslim.com/api/ar/husn_ar.json',
    license: 'Free to use and redistribute unchanged; confirmed by the product owner on 2026-12-03 (D-16, ADR-036). Publisher terms to be filed in ContentSources before release.',
    licenseUrl: 'https://www.hisnmuslim.com/',
    attribution: 'حصن المسلم — سعيد بن علي بن وهف القحطاني (hisnmuslim.com)',
    retrievedAt,
  },
  files: [
    { path: 'data/chapters.json', role: 'chapters', sha256: zero, bytes: 0 },
    { path: 'data/items.jsonl', role: 'items', sha256: zero, bytes: 0 },
  ],
};
await writeFile(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`Wrote ${chapters.length} chapters and ${items.length} items to ${out} (unsealed).`);
