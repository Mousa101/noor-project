#!/usr/bin/env node
// Writes the app's bundled Quran text (mobile/src/assets/data/quran.json) from a SEALED and VALIDATED
// QuranText package (ADR-026, ADR-037). Every file is checked against the manifest first, so the app
// ships exactly the bytes both approvers saw. Verse text is copied verbatim; Tanzil's copyright
// notice travels with it, as its licence requires.
//
//   node tools/quran/export-mobile.mjs <package-dir>

import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgArg = process.argv[2];
if (!pkgArg) {
  console.error('usage: node tools/quran/export-mobile.mjs <package-dir>');
  process.exit(2);
}
const pkg = resolve(pkgArg);
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const target = join(repo, 'mobile', 'src', 'assets', 'data', 'quran.json');

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const manifestBytes = await readFile(join(pkg, 'manifest.json'));
const manifest = JSON.parse(manifestBytes.toString('utf8'));
if (manifest.kind !== 'QuranText' || manifest.riwayah !== 'Hafs') throw new Error('not a Hafs QuranText package');

const files = {};
for (const f of manifest.files) {
  const bytes = await readFile(join(pkg, ...f.path.split('/')));
  if (bytes.length !== f.bytes || sha256(bytes) !== f.sha256) {
    throw new Error(`${f.path} does not match the manifest; seal and validate the package first`);
  }
  files[f.role] = bytes.toString('utf8');
}
for (const role of ['surahs', 'verses', 'divisions', 'notice']) {
  if (!(role in files)) throw new Error(`package has no ${role} file`);
}

const verses = files.verses
  .split('\n')
  .filter(line => line.length > 0)
  .map(line => JSON.parse(line));
verses.forEach((v, i) => {
  if (v.verseId !== i + 1) throw new Error(`verse order broken at ${i + 1}`);
});

const out = {
  packageId: manifest.packageId,
  version: manifest.version,
  packageSha256: sha256(manifestBytes),
  riwayah: manifest.riwayah,
  attribution: manifest.source.attribution,
  notice: files.notice,
  surahs: JSON.parse(files.surahs).map(s => ({
    number: s.number,
    nameArabic: s.nameArabic,
    nameTransliterated: s.nameTransliterated,
    revelationType: s.revelationType,
    ayahCount: s.ayahCount,
  })),
  divisions: JSON.parse(files.divisions),
  // Index i holds VerseId i + 1 (CLAUDE.md rule 2: VerseIds are frozen, 1–6236).
  verses: verses.map(v => v.textUthmani),
};
await writeFile(target, JSON.stringify(out) + '\n', 'utf8');
console.log(`Wrote ${out.surahs.length} surahs, ${out.verses.length} verses (package ${out.packageSha256}) to ${target}`);
