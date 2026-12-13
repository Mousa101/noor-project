/**
 * Voice reveal (ADR-040), the listening loop without any native code, so it can be tested. Audio arrives in
 * quarter-second chunks of 16 kHz PCM; while the user speaks, the audio heard since the current ayah began is
 * transcribed about once a second (never two at a time) and the transcript is matched against the ayah. Only a
 * match reveals it. Nothing is stored.
 *
 * A reciter does not wait for the phone: while an ayah is being recognised the next one has begun. So after a match the
 * audio that follows the ayah is kept and becomes the start of the next one's.
 */
import { isAyahPassed, isAyahRecited, recitedPrefix, recitedUntil } from '../recitationMatch';

export const SAMPLE_RATE = 16_000;
/**
 * RMS loudness (0–1) above which a chunk counts as speech; silence is never transcribed (whisper invents text). The
 * limit follows the room: three times its quietest recent level, but always between these two. Phones differ a lot in
 * how loud they record, and a fixed limit ignored quiet reciters.
 */
export const SPEECH_LEVEL = 0.02;
export const QUIET_SPEECH_LEVEL = 0.006;
const OVER_ROOM = 3;
/** How fast the remembered quiet level rises again (per chunk), so a louder room is learned in a minute or so. */
const ROOM_RISE = 1.01;
/** Transcribe again once this much new audio has arrived. */
const MIN_NEW_SECONDS = 1;
/** whisper.cpp reads 30-second windows; stay inside one. */
const WINDOW_SECONDS = 28;
/** Rest at least this many times as long as the last transcription took: the phone must stay responsive. */
const REST = 1;
/** A long ayah: past this, keep the words already heard and listen for the rest. Short windows are quick to transcribe. */
const ROLL_SECONDS = 12;
/** Audio kept when rolling over, so a word cut at the edge is heard again. */
const KEEP_SECONDS = 3;
/**
 * Audio kept from before the end of a matched ayah. Where it ended is an estimate, and the model hears the next ayah
 * better after whole words than from the middle of one. The words heard twice do no harm: only the next ayah is matched.
 */
const OVERLAP_SECONDS = 3;
/** The next ayah is expected at once. If none is after this long, the audio kept for it is dropped. */
const CARRY_SECONDS = 3;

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
  next: readonly string[];
}

interface Chunk {
  pcm: Int16Array;
  speech: boolean;
}

export class AyahListener {
  private expected: Expected | null = null;
  /** Words of a long ayah already heard (see ROLL_SECONDS). */
  private offset = 0;
  private chunks: Chunk[] = [];
  private samples = 0;
  private newSamples = 0;
  private speech = false;
  /** After a match: samples heard while waiting for the next ayah; null when not waiting. */
  private carried: number | null = null;
  /** The ayah just matched, and the samples after it. */
  private matched: { words: readonly string[]; after: number } | null = null;
  /** The audio since the last speech has been transcribed too: nothing more to learn until someone speaks. */
  private settled = true;
  /** The quietest level of the room lately. */
  private room = QUIET_SPEECH_LEVEL / OVER_ROOM;
  /** How long the last transcription took. */
  private lastSeconds = 0;
  private running: Promise<void> | null = null;
  /** Bumped by `expect` so a transcript for the previous ayah is ignored. */
  private generation = 0;

  constructor(
    private readonly transcriber: Transcriber,
    private readonly onRecited: () => void,
    private readonly onError: (error: unknown) => void = () => undefined,
    private readonly now: () => number = Date.now,
  ) {}

  /** Listen for this ayah from now on. Forgets the audio heard so far, except what followed an ayah just matched. */
  expect(words: readonly string[], opensWithLetters = false, next: readonly string[] = []): void {
    this.expected = words.length > 0 ? { words, opensWithLetters, next } : null;
    this.generation += 1;
    this.offset = 0;
    if (this.carried !== null && this.expected) {
      // An ayah that says the same as the one before it (94:5-6) must be heard again, not found in the overlap.
      if (this.matched && isAyahRecited(words, this.matched.words.join(' '))) {
        this.trimTo(this.matched.after + this.carried);
      }
      this.carried = null;
      this.newSamples = this.samples;
      this.speech = this.chunks.some(c => c.speech);
      this.settled = !this.speech;
    } else {
      this.clear();
    }
  }

  /** Stop matching until the next `expect`. */
  idle(): void {
    this.expected = null;
    this.generation += 1;
    this.clear();
  }

  /** Feeds a chunk; returns the transcription it started, if any (for tests). */
  push(pcm: Int16Array, level: number): Promise<void> | null {
    const speech = this.isSpeech(level);
    if (this.expected === null && this.carried === null) {
      return null;
    }
    this.chunks.push({ pcm, speech });
    this.samples += pcm.length;
    this.newSamples += pcm.length;
    if (speech) {
      this.speech = true;
    }
    this.trimTo(WINDOW_SECONDS * SAMPLE_RATE);
    if (this.carried !== null) {
      this.carried += pcm.length;
      if (this.carried > CARRY_SECONDS * SAMPLE_RATE) {
        this.clear();
      }
      return null;
    }
    const due = Math.max(MIN_NEW_SECONDS, this.lastSeconds * (1 + REST)) * SAMPLE_RATE;
    // One more look after the last speech: a soft ending is often below the limit.
    if (this.running || (!this.speech && this.settled) || this.newSamples < due) {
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
    this.settled = !this.speech;
    this.speech = false;
    let transcript: string;
    const started = this.now();
    try {
      transcript = await this.transcriber.transcribe(audio);
      this.lastSeconds = (this.now() - started) / 1000;
    } catch (error) {
      this.onError(error);
      return;
    }
    if (generation !== this.generation) {
      return; // the ayah changed while transcribing
    }
    const rest = expected.words.slice(this.offset);
    const letters = expected.opensWithLetters && this.offset === 0;
    if (isAyahRecited(rest, transcript, letters)) {
      const after = (1 - recitedUntil(rest, transcript, letters)) * audio.length + this.newSamples;
      this.trimTo(after + OVERLAP_SECONDS * SAMPLE_RATE);
      this.found(expected.words, after);
      return;
    }
    if (isAyahPassed(rest, expected.next, transcript, letters)) {
      this.found(expected.words, this.samples); // the next ayah is in this audio: keep it all
      return;
    }
    if (this.samples >= ROLL_SECONDS * SAMPLE_RATE) {
      const heard = recitedPrefix(rest, transcript);
      if (heard > 1) {
        this.offset += heard - 1; // keep the last word heard in play
        this.trimTo(KEEP_SECONDS * SAMPLE_RATE + this.newSamples);
      }
    }
  }

  private found(words: readonly string[], after: number) {
    this.expected = null;
    this.generation += 1;
    this.carried = 0;
    this.matched = { words, after };
    this.onRecited();
  }

  private clear() {
    this.chunks = [];
    this.samples = 0;
    this.newSamples = 0;
    this.speech = false;
    this.settled = true;
    this.carried = null;
    this.matched = null;
  }

  private isSpeech(level: number): boolean {
    const limit = Math.min(SPEECH_LEVEL, Math.max(QUIET_SPEECH_LEVEL, this.room * OVER_ROOM));
    this.room = Math.max(0.0001, Math.min(level, this.room * ROOM_RISE));
    return level >= limit;
  }

  /** Drops the oldest chunks beyond `limit` samples. */
  private trimTo(limit: number) {
    while (this.samples > limit && this.chunks.length > 1) {
      this.samples -= this.chunks.shift()!.pcm.length;
    }
  }

  private snapshot(): Int16Array {
    const out = new Int16Array(this.samples);
    let at = 0;
    for (const c of this.chunks) {
      out.set(c.pcm, at);
      at += c.pcm.length;
    }
    return out;
  }

  /** For tests: the words of a long ayah already heard. */
  get heardWords(): number {
    return this.offset;
  }
}
