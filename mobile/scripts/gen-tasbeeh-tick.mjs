// Generates android/app/src/main/res/raw/tasbeeh_tick.wav: the "صوت هادئ" tick of screen 24.
// Same synthesis as the approved design's prototype: a sine sweeping 680 → 320 Hz (exponential) over 50 ms,
// gain 0.12 decaying exponentially to 0.001. 44.1 kHz, 16-bit mono PCM. Run: node scripts/gen-tasbeeh-tick.mjs
import { writeFileSync } from 'node:fs';

const rate = 44100;
const duration = 0.05;
const n = Math.round(rate * duration);
const pcm = Buffer.alloc(n * 2);
let phase = 0;
for (let i = 0; i < n; i++) {
  const t = i / n;
  const freq = 680 * Math.pow(320 / 680, t);
  const gain = 0.12 * Math.pow(0.001 / 0.12, t);
  phase += (2 * Math.PI * freq) / rate;
  pcm.writeInt16LE(Math.round(Math.sin(phase) * gain * 32767), i * 2);
}
const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + pcm.length, 4);
header.write('WAVE', 8);
header.write('fmt ', 12);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20); // PCM
header.writeUInt16LE(1, 22); // mono
header.writeUInt32LE(rate, 24);
header.writeUInt32LE(rate * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36);
header.writeUInt32LE(pcm.length, 40);
writeFileSync(new URL('../android/app/src/main/res/raw/tasbeeh_tick.wav', import.meta.url), Buffer.concat([header, pcm]));
