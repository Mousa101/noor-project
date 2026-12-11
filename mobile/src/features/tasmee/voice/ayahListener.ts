/**
 * Voice reveal (ADR-040), the listening loop without any native code, so it can be tested. Audio arrives in
 * quarter-second chunks of 16 kHz PCM; while the user speaks, the audio heard since the current ayah began is
 * transcribed about once a second (never two at a time) and the transcript is matched against the ayah. Only a
 * match reveals it. Nothing is stored.
 */
import { isAyahRecited, recitedPrefix } from '../recitationMatch';

export const SAMPLE_RATE = 16_000;
/** RMS loudness (0–1) above which a chunk counts as speech; silence is never transcribed (whisper invents text). */
export const SPEECH_LEVEL = 0.02;
/** Transcribe again once this much new audio has arrived. */
const MIN_NEW_SECONDS = 1;
/** whisper.cpp reads 30-second windows; stay inside one. */
const WINDOW_SECONDS = 28;
/** A long ayah: past this, keep the words already heard and listen for the rest. */
const ROLL_SECONDS = 24;
/** Audio kept when rolling over, so a word cut at the edge is heard again. */
const KEEP_SECONDS = 3;

export interface Transcriber {
  transcribe(pcm: Int16Array): Promise<string>;
}

/** Decodes the native module's base64 chunk (little-endian int16) into samples. */
/* eslint-disable no-bitwise -- byte and sample arithmetic */
export function decodePcm(base64: string): Int16Array {
  const table = new Int16Array(128).fill(-1);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  for (let i = 0; i < alphabet.length; i++) {
    table[alphabet.charCodeAt(i)] = i;
  }
  const clean = base64.replace(/[=]+$/, '');
  const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let out = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = table[clean.charCodeAt(i)];
    const b = table[clean.charCodeAt(i + 1)];
    const c = i + 2 < clean.length ? table[clean.charCodeAt(i + 2)] : 0;
    const d = i + 3 < clean.length ? table[clean.charCodeAt(i + 3)] : 0;
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    bytes[out++] = (n >> 16) & 0xff;
    if (i + 2 < clean.length) {
      bytes[out++] = (n >> 8) & 0xff;
    }
    if (i + 3 < clean.length) {
      bytes[out++] = n & 0xff;
    }
  }
  const samples = new Int16Array(out >> 1);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = ((bytes[2 * i] | (bytes[2 * i + 1] << 8)) << 16) >> 16;
  }
  return samples;
}
/* eslint-enable no-bitwise */

interface Expected {
  words: readonly string[];
  opensWithLetters: boolean;
}

export class AyahListener {
  private expected: Expected | null = null;
  /** Words of a long ayah already heard (see ROLL_SECONDS). */
  private offset = 0;
  private chunks: Int16Array[] = [];
  private samples = 0;
  private newSamples = 0;
  private speech = false;
  private running: Promise<void> | null = null;
  /** Bumped by `expect` so a transcript for the previous ayah is ignored. */
  private generation = 0;

  constructor(
    private readonly transcriber: Transcriber,
    private readonly onRecited: () => void,
    private readonly onError: (error: unknown) => void = () => undefined,
  ) {}

  /** Listen for this ayah from now on (forgets the audio heard so far). */
  expect(words: readonly string[], opensWithLetters = false): void {
    this.expected = words.length > 0 ? { words, opensWithLetters } : null;
    this.generation += 1;
    this.offset = 0;
    this.clear();
  }

  /** Stop matching until the next `expect`. */
  idle(): void {
    this.expected = null;
    this.generation += 1;
    this.clear();
  }

  /** Feeds a chunk; returns the transcription it started, if any (for tests). */
  push(pcm: Int16Array, level: number): Promise<void> | null {
    if (!this.expected) {
      return null;
    }
    this.chunks.push(pcm);
    this.samples += pcm.length;
    this.newSamples += pcm.length;
    if (level >= SPEECH_LEVEL) {
      this.speech = true;
    }
    this.trimTo(WINDOW_SECONDS * SAMPLE_RATE);
    if (this.running || !this.speech || this.newSamples < MIN_NEW_SECONDS * SAMPLE_RATE) {
      return null;
    }
    this.running = this.run().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async run(): Promise<void> {
    const generation = this.generation;
    const expected = this.expected;
    if (!expected) {
      return;
    }
    const audio = this.snapshot();
    this.newSamples = 0;
    this.speech = false;
    let transcript: string;
    try {
      transcript = await this.transcriber.transcribe(audio);
    } catch (error) {
      this.onError(error);
      return;
    }
    if (generation !== this.generation) {
      return; // the ayah changed while transcribing
    }
    const rest = expected.words.slice(this.offset);
    if (isAyahRecited(rest, transcript, expected.opensWithLetters && this.offset === 0)) {
      this.idle();
      this.onRecited();
      return;
    }
    if (this.samples >= ROLL_SECONDS * SAMPLE_RATE) {
      const heard = recitedPrefix(rest, transcript);
      if (heard > 1) {
        this.offset += heard - 1; // keep the last word heard in play
        this.trimTo(KEEP_SECONDS * SAMPLE_RATE);
      }
    }
  }

  private clear() {
    this.chunks = [];
    this.samples = 0;
    this.newSamples = 0;
    this.speech = false;
  }

  /** Drops the oldest chunks beyond `limit` samples. */
  private trimTo(limit: number) {
    while (this.samples > limit && this.chunks.length > 1) {
      this.samples -= this.chunks.shift()!.length;
    }
  }

  private snapshot(): Int16Array {
    const out = new Int16Array(this.samples);
    let at = 0;
    for (const c of this.chunks) {
      out.set(c, at);
      at += c.length;
    }
    return out;
  }

  /** For tests: the words of a long ayah already heard. */
  get heardWords(): number {
    return this.offset;
  }
}
