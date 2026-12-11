// Generates synthetic Shorts test content for development (ADR-041): test-pattern videos with a plain tone (no
// recitation), as HLS with a poster, plus a manifest the API imports in Development only. Nothing here is real
// content: titles say "test clip", creators are test accounts, and verse ranges are references computed from the
// app's Tanzil data (the app shows the real text for them). Needs ffmpeg and ffprobe on PATH. Node >= 22.
//
//   node tools/shorts-dev-seed/generate.mjs tools/shorts-dev-seed/out
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.argv[2] ?? join(here, 'out'));
if (existsSync(out) && readdirSync(out).length > 0) {
  console.error(`${out} is not empty: use a new, empty folder`);
  process.exit(1);
}

/** Stable ids from a name, so the seed is the same on every machine. */
const uuid = name => {
  const h = createHash('sha256').update(`noor-shorts-dev-seed:${name}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

// VerseIds from the app's Quran data (Tanzil, ADR-037): never typed by hand.
const quran = JSON.parse(readFileSync(join(here, '../../mobile/src/assets/data/quran.json'), 'utf8'));
const surahStart = [];
let next = 1;
for (const s of quran.surahs) {
  surahStart[s.number] = next;
  next += s.ayahCount;
}
const ayahCount = n => quran.surahs[n - 1].ayahCount;
const verse = (surah, ayah) => {
  if (ayah < 1 || ayah > ayahCount(surah)) {
    throw new Error(`no ayah ${surah}:${ayah}`);
  }
  return surahStart[surah] + ayah - 1;
};

const arabic = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);

const creators = [1, 2, 3].map(i => ({
  id: uuid(`creator-${i}`),
  handle: `test-creator-${i}`,
  displayName: `منشئ تجريبي ${arabic(i)}`,
  headline: 'حساب تجريبي لأغراض التطوير',
  bio: 'حساب تجريبي مُولَّد آلياً لاختبار التطبيق. لا يمثل شخصاً حقيقياً.',
  verified: i === 1,
}));

// Verse ranges the test clips point at (surah, from, to).
const ranges = [
  [1, 1, 7], [112, 1, 4], [67, 1, 5], [2, 255, 255], [18, 1, 10], [36, 1, 12],
  [55, 1, 13], [103, 1, 3], [94, 1, 8], [2, 284, 286], [59, 22, 24], [93, 1, 11],
];
const topics = ['tranquility', 'stories', 'healing', 'rulings'];
const colours = ['0x173c32', '0xb69b5d', '0x2d5a4a', '0x5c4a2a'];

const shorts = [];
const media = join(out, 'media');
mkdirSync(media, { recursive: true });

function render(id, seconds, colour) {
  const dir = join(media, id);
  mkdirSync(dir, { recursive: true });
  // Test pattern over a solid colour, 540x960, with a plain 440 Hz tone: unmistakably test media.
  execFileSync('ffmpeg', [
    '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', `color=c=${colour}:s=540x960:r=30:d=${seconds}`,
    '-f', 'lavfi', '-i', `testsrc2=s=360x360:r=30:d=${seconds}`,
    '-f', 'lavfi', '-i', `sine=frequency=440:sample_rate=44100:d=${seconds}`,
    '-filter_complex', '[0:v][1:v]overlay=(W-w)/2:(H-h)/2[v]',
    '-map', '[v]', '-map', '2:a',
    '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-g', '60',
    '-c:a', 'aac', '-b:a', '96k',
    '-f', 'hls', '-hls_time', '4', '-hls_playlist_type', 'vod',
    '-hls_segment_filename', join(dir, 'seg_%03d.ts'),
    join(dir, 'index.m3u8'),
  ]);
  writeFileSync(
    join(dir, 'master.m3u8'),
    '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-STREAM-INF:BANDWIDTH=900000,RESOLUTION=540x960,CODECS="avc1.4d401f,mp4a.40.2"\nindex.m3u8\n',
  );
  execFileSync('ffmpeg', [
    '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', `color=c=${colour}:s=540x960:d=1`,
    '-f', 'lavfi', '-i', 'testsrc2=s=360x360:d=1',
    '-filter_complex', '[0:v][1:v]overlay=(W-w)/2:(H-h)/2',
    '-frames:v', '1', join(dir, 'poster.jpg'),
  ]);
}

ranges.forEach(([surah, from, to], i) => {
  const n = i + 1;
  const id = uuid(`short-${n}`);
  const seconds = 12 + (i % 4) * 6;
  render(id, seconds, colours[i % colours.length]);
  shorts.push({
    id,
    creatorId: creators[i % creators.length].id,
    status: 'Published',
    picked: i % 3 !== 2,
    title: `مقطع تجريبي ${arabic(n)}`,
    description: 'مقطع اختبار مُولَّد آلياً لأغراض التطوير، لا يحتوي على تلاوة.',
    fromVerseId: verse(surah, from),
    toVerseId: verse(surah, to),
    reciterName: null,
    riwayah: null,
    topic: topics[i % topics.length],
    durationMs: seconds * 1000,
    width: 540,
    height: 960,
    ageDays: i,
    views: 1000 - i * 70,
    hls: `${id}/master.m3u8`,
    poster: `${id}/poster.jpg`,
  });
});

// Two that must never be visible: one waiting for review, one removed (ADR-041 tests the PublishedShorts rule).
for (const [name, status] of [['pending', 'PendingReview'], ['removed', 'Removed']]) {
  const id = uuid(`short-${name}`);
  render(id, 6, '0x000000');
  shorts.push({
    id, creatorId: creators[0].id, status, picked: true,
    title: `مقطع تجريبي غير منشور (${name})`, description: null,
    fromVerseId: verse(1, 1), toVerseId: verse(1, 7), reciterName: null, riwayah: null, topic: 'tranquility',
    durationMs: 6000, width: 540, height: 960, ageDays: 0, views: 0, hls: `${id}/master.m3u8`, poster: `${id}/poster.jpg`,
  });
}

const published = shorts.filter(s => s.status === 'Published');
const series = [
  { id: uuid('series-featured'), ownerId: null, title: 'سلسلة تجريبية مميزة', description: 'سلسلة اختبار مُولَّدة آلياً لعرض بطاقة "مختارات المشرفين".', badge: 'بيانات تجريبية', topic: 'tranquility', featured: true, shortIds: published.slice(0, 5).map(s => s.id) },
  ...topics.map((topic, i) => ({
    id: uuid(`series-${topic}`), ownerId: null, title: `قائمة تجريبية ${arabic(i + 1)}`, description: 'قائمة اختبار مُولَّدة آلياً.', badge: 'بيانات تجريبية', topic, featured: false,
    shortIds: published.filter(s => s.topic === topic).map(s => s.id),
  })),
  { id: uuid('series-creator-1'), ownerId: creators[0].id, title: 'سلسلة منشئ تجريبية', description: 'سلسلة اختبار لصفحة المنشئ.', badge: null, topic: null, featured: false, shortIds: published.filter(s => s.creatorId === creators[0].id).map(s => s.id) },
];

writeFileSync(join(out, 'manifest.json'), JSON.stringify({ generatedBy: 'tools/shorts-dev-seed', testData: true, creators, shorts, series }, null, 2) + '\n');
console.log(`${shorts.length} test shorts (${published.length} published), ${series.length} series, ${creators.length} test creators → ${out}`);
