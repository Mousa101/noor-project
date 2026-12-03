#!/usr/bin/env node
// Converts a Tanzil download (fetch-tanzil.mjs) into a QuranText content package
// (tools/content-import/FORMAT.md §4.1). Scripted and reviewed. Verse text is copied exactly as
// Tanzil publishes it: Tanzil's terms forbid changing it, and so does CLAUDE.md rule 1. No
// normalisation, trimming or correction anywhere.
//
//   node tools/quran/build-package.mjs <download-dir> <new-package-dir> [retrievedAt YYYY-MM-DD]
//
// Then seal and validate with noor-content (README.md). No dependencies (Node >= 22).

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const TEXT_URL =
  'https://tanzil.net/pub/download/index.php?marks=true&sajdah=true&rub=true&quranType=uthmani&outType=txt-2&agree=true';

const [rawArg, outArg, retrievedAt = new Date().toISOString().slice(0, 10)] = process.argv.slice(2);
if (!rawArg || !outArg) {
  console.error('usage: node tools/quran/build-package.mjs <download-dir> <new-package-dir> [retrievedAt]');
  process.exit(2);
}
const raw = resolve(rawArg);
const out = resolve(outArg);
const fail = msg => {
  throw new Error(msg);
};
const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);

const present = (await readdir(raw)).sort().join(',');
if (present !== 'quran-data.xml,quran-uthmani.txt') fail(`download folder holds: ${present}`);

// --- Metadata (quran-data.xml): attributes only, read with a strict pattern per element.
const xml = decode(await readFile(join(raw, 'quran-data.xml')));
function elements(tag) {
  const list = [];
  for (const m of xml.matchAll(new RegExp(`<${tag}\\s([^>]*?)/>`, 'g'))) {
    const attrs = {};
    for (const a of m[1].matchAll(/(\w+)="([^"]*)"/g)) attrs[a[1]] = a[2];
    list.push(attrs);
  }
  return list;
}
const int = (v, what) => (/^\d+$/.test(v ?? '') ? Number(v) : fail(`${what}: not an integer (${v})`));

const suraMeta = elements('sura');
if (suraMeta.length !== 114) fail(`metadata has ${suraMeta.length} suras`);
const surahs = suraMeta.map((s, i) => {
  if (int(s.index, 'sura index') !== i + 1) fail(`sura ${i + 1}: index ${s.index}`);
  const revelationType = { Meccan: 'Makki', Medinan: 'Madani' }[s.type] ?? fail(`sura ${s.index}: type ${s.type}`);
  return {
    number: i + 1,
    nameArabic: s.name,
    nameTransliterated: s.tname,
    nameEnglish: s.ename,
    revelationType,
    revelationOrder: int(s.order, 'order'),
    ayahCount: int(s.ayas, 'ayas'),
  };
});
const firstVerse = [];
let running = 0;
for (const s of surahs) {
  firstVerse[s.number] = running + 1;
  if (int(suraMeta[s.number - 1].start, 'start') !== running) fail(`sura ${s.number}: start does not match the ayah counts`);
  running += s.ayahCount;
}
const verseId = (sura, aya, what) => {
  const s = int(sura, what);
  const a = int(aya, what);
  if (s < 1 || s > 114 || a < 1 || a > surahs[s - 1].ayahCount) fail(`${what}: ${sura}:${aya} out of range`);
  return firstVerse[s] + a - 1;
};
const starts = tag =>
  elements(tag).map((e, i) => {
    if (int(e.index, tag) !== i + 1) fail(`${tag} ${i + 1}: index ${e.index}`);
    return verseId(e.sura, e.aya, `${tag} ${e.index}`);
  });
const sajdaType = { recommended: 'Recommended', obligatory: 'Obligatory' };
const divisions = {
  juz: starts('juz'),
  hizbQuarters: starts('quarter'),
  pages: starts('page'),
  sajdas: elements('sajda').map(e => ({
    verseId: verseId(e.sura, e.aya, `sajda ${e.index}`),
    type: sajdaType[e.type] ?? fail(`sajda ${e.index}: type ${e.type}`),
  })),
};
const metaCopyright = /<quran[^>]*copyright="([^"]*)"[^>]*license="([^"]*)"/.exec(xml) ?? fail('metadata copyright missing');

// --- Text (quran-uthmani.txt): "sura|aya|text" lines, then Tanzil's "#" copyright block.
const text = decode(await readFile(join(raw, 'quran-uthmani.txt')));
if (text.startsWith('﻿')) fail('unexpected BOM');
const lines = text.split(/\r?\n/);
const verses = [];
const notice = [];
for (const line of lines) {
  if (line.startsWith('#')) {
    notice.push(line);
    continue;
  }
  if (line === '') continue;
  const m = /^(\d+)\|(\d+)\|(.*)$/s.exec(line) ?? fail(`unexpected line: ${line.slice(0, 40)}`);
  const id = verseId(m[1], m[2], 'verse');
  if (id !== verses.length + 1) fail(`verse ${m[1]}:${m[2]} out of order`);
  verses.push({ verseId: id, surah: Number(m[1]), ayah: Number(m[2]), textUthmani: m[3] });
}
if (verses.length !== 6236) fail(`text has ${verses.length} verses`);
if (!notice.some(l => l.includes('Tanzil'))) fail('Tanzil copyright block missing');

await mkdir(join(out, 'data'), { recursive: true });
if ((await readdir(out)).some(f => f !== 'data') || (await readdir(join(out, 'data'))).length > 0) fail(`${out} is not empty`);

const noticeText =
  notice.join('\n') +
  `\n\n# Metadata (surah names, revelation order, juz, hizb quarters, pages, sajdas):\n# quran-data.xml ${metaCopyright[1]}, license: ${metaCopyright[2]}\n`;
await writeFile(join(out, 'data', 'surahs.json'), '[\n' + surahs.map(s => '  ' + JSON.stringify(s)).join(',\n') + '\n]\n', 'utf8');
await writeFile(join(out, 'data', 'verses.jsonl'), verses.map(v => JSON.stringify(v)).join('\n') + '\n', 'utf8');
await writeFile(join(out, 'data', 'divisions.json'), JSON.stringify(divisions) + '\n', 'utf8');
await writeFile(join(out, 'data', 'NOTICE.txt'), noticeText, 'utf8');

const zero = '0'.repeat(64);
const manifest = {
  format: 'noor-content-package',
  formatVersion: 1,
  kind: 'QuranText',
  packageId: 'quran-text-tanzil-uthmani-hafs',
  version: '1.0.0',
  riwayah: 'Hafs',
  description:
    'Tanzil Quran Text (Uthmani), verbatim, with pause marks, sajdah and rub-el-hizb signs as Tanzil serves them; surah names, revelation order, juz, hizb quarters, the 604 Madani page starts and sajdas from Tanzil quran-data.xml. Tanzil copyright block in data/NOTICE.txt.',
  source: {
    name: 'Tanzil Quran Text (Uthmani)',
    publisher: 'Tanzil Project',
    url: TEXT_URL,
    license: 'Creative Commons Attribution 3.0; verbatim copies only, changing the text is not allowed; cite Tanzil Project and link to tanzil.net; keep the copyright notice (data/NOTICE.txt).',
    licenseUrl: 'https://tanzil.net/docs/text_license',
    attribution: 'Quran text: Tanzil Project (tanzil.net), Uthmani, CC BY 3.0',
    retrievedAt,
    upstreamVersion: (/Tanzil Quran Text \(Uthmani, Version ([\d.]+)\)/.exec(text) ?? [])[1],
  },
  files: [
    { path: 'data/surahs.json', role: 'surahs', sha256: zero, bytes: 0 },
    { path: 'data/verses.jsonl', role: 'verses', sha256: zero, bytes: 0 },
    { path: 'data/divisions.json', role: 'divisions', sha256: zero, bytes: 0 },
    { path: 'data/NOTICE.txt', role: 'notice', sha256: zero, bytes: 0 },
  ],
};
await writeFile(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`Wrote 114 surahs, ${verses.length} verses, divisions and notice to ${out} (unsealed).`);
