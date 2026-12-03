#!/usr/bin/env node
// Writes the app's bundled adhkar (mobile/src/assets/data/adhkar.json) from a SEALED and
// VALIDATED Adhkar package (ADR-036). Every file is checked against the manifest's SHA-256 first,
// so the app ships exactly the bytes both approvers saw. The package SHA-256 travels with the data.
//
//   node tools/adhkar/export-mobile.mjs <package-dir>
//
// Run `noor-content validate <package-dir>` first; this script repeats only the checksum checks.

import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgArg = process.argv[2];
if (!pkgArg) {
  console.error('usage: node tools/adhkar/export-mobile.mjs <package-dir>');
  process.exit(2);
}
const pkg = resolve(pkgArg);
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const target = join(repo, 'mobile', 'src', 'assets', 'data', 'adhkar.json');

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const manifestBytes = await readFile(join(pkg, 'manifest.json'));
const manifest = JSON.parse(manifestBytes.toString('utf8'));
if (manifest.kind !== 'Adhkar') throw new Error(`not an Adhkar package: ${manifest.kind}`);

const files = {};
for (const f of manifest.files) {
  const bytes = await readFile(join(pkg, ...f.path.split('/')));
  if (bytes.length !== f.bytes || sha256(bytes) !== f.sha256) {
    throw new Error(`${f.path} does not match the manifest; seal and validate the package first`);
  }
  files[f.role] = bytes.toString('utf8');
}

const chapters = JSON.parse(files.chapters).map(({ id, title, sortOrder }) => ({ id, title, sortOrder }));
const items = files.items
  .split('\n')
  .filter(line => line.length > 0)
  .map(line => {
    const { id, chapterId, position, text, repeat } = JSON.parse(line);
    return { id, chapterId, position, text, repeat };
  });

const out = {
  packageId: manifest.packageId,
  version: manifest.version,
  packageSha256: sha256(manifestBytes),
  source: { name: manifest.source.name, attribution: manifest.source.attribution, url: manifest.source.url },
  chapters,
  items,
};
await writeFile(target, JSON.stringify(out) + '\n', 'utf8');
console.log(`Wrote ${chapters.length} chapters, ${items.length} items (package ${out.packageSha256}) to ${target}`);
