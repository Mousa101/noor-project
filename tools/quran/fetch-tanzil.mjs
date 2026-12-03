#!/usr/bin/env node
// Downloads the Tanzil Uthmani text (Hafs) and Tanzil's Quran metadata into an empty folder,
// byte for byte (D-02, ADR-026). The files stay untrusted downloads until build-package.mjs has
// read them and noor-content has validated the package.
//
//   node tools/quran/fetch-tanzil.mjs <empty-download-dir>
//
// Text options (recorded in the package): pause marks, sajdah signs and rub-el-hizb signs ON,
// output "txt-2" (sura|aya|text, with Tanzil's copyright block). No dependencies (Node >= 22).

import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export const TEXT_URL =
  'https://tanzil.net/pub/download/index.php?marks=true&sajdah=true&rub=true&quranType=uthmani&outType=txt-2&agree=true';
export const METADATA_URL = 'https://tanzil.net/res/text/metadata/quran-data.xml';

const dir = process.argv[2];
if (!dir) {
  console.error('usage: node tools/quran/fetch-tanzil.mjs <empty-download-dir>');
  process.exit(2);
}
const out = resolve(dir);
await mkdir(out, { recursive: true });
if ((await readdir(out)).length > 0) {
  console.error(`${out} is not empty. Use a new, empty folder for every download.`);
  process.exit(2);
}

for (const [url, name] of [
  [TEXT_URL, 'quran-uthmani.txt'],
  [METADATA_URL, 'quran-data.xml'],
]) {
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  await writeFile(join(out, name), Buffer.from(await res.arrayBuffer()));
}
console.log(`Downloaded quran-uthmani.txt and quran-data.xml to ${out}`);
