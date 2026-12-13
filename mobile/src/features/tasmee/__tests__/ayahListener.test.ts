import { wordsOf } from '../tasmeeModel';
import { AyahListener, SAMPLE_RATE, SPEECH_LEVEL, type Transcriber, decodePcm } from '../voice/ayahListener';
import fixture from './fixtures/recitationTranscripts.json';

const QUARTER = SAMPLE_RATE / 4;

/** Base64 of the samples' little-endian bytes, as the native module sends them. */
/* eslint-disable no-bitwise -- reference encoder for the decoder under test */
function encodePcm(samples: Int16Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += alphabet[(n >> 18) & 63] + alphabet[(n >> 12) & 63];
    out += i + 1 < bytes.length ? alphabet[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? alphabet[n & 63] : '=';
  }
  return out;
}
/* eslint-enable no-bitwise */
const chunk = () => new Int16Array(QUARTER);
const LOUD = SPEECH_LEVEL * 2;

/** A transcriber whose answers the test controls. */
function fake(...answers: string[]) {
  const calls: number[] = [];
  const t: Transcriber = {
    transcribe: async pcm => {
      calls.push(pcm.length);
      return answers.length > 1 ? answers.shift()! : answers[0] ?? '';
    },
  };
  return { t, calls };
}

async function speak(listener: AyahListener, seconds: number, level = LOUD) {
  for (let i = 0; i < seconds * 4; i++) {
    await listener.push(chunk(), level);
  }
}

const mulk1 = fixture.transcripts.find(x => x.surah === 67 && x.ayah === 1)!.text;
const mulk2 = fixture.transcripts.find(x => x.surah === 67 && x.ayah === 2)!.text;

describe('voice reveal listening loop', () => {
  it('decodes little-endian int16 from base64', () => {
    const samples = Int16Array.from([0, 1, -1, 32767, -32768, 1234]);
    expect(Array.from(decodePcm(encodePcm(samples)))).toEqual(Array.from(samples));
    expect(Array.from(decodePcm(encodePcm(Int16Array.from([7]))))).toEqual([7]);
    expect(encodePcm(Int16Array.from([1, 2]))).toBe('AQACAA==');
  });

  it('never transcribes silence, and nothing before an ayah is expected', async () => {
    const { t, calls } = fake(mulk1);
    const listener = new AyahListener(t, jest.fn());
    await speak(listener, 3);
    listener.expect(wordsOf(67, 1));
    await speak(listener, 3, 0.001);
    expect(calls).toHaveLength(0);
  });

  it('transcribes about once a second of speech and reveals when the ayah is heard', async () => {
    const onRecited = jest.fn();
    const { t, calls } = fake('تبارك الذي', mulk1);
    const listener = new AyahListener(t, onRecited);
    listener.expect(wordsOf(67, 1));
    await speak(listener, 1);
    expect(calls).toEqual([SAMPLE_RATE]);
    expect(onRecited).not.toHaveBeenCalled();
    await speak(listener, 1);
    expect(calls).toEqual([SAMPLE_RATE, 2 * SAMPLE_RATE]);
    expect(onRecited).toHaveBeenCalledTimes(1);
    await speak(listener, 2);
    expect(calls).toHaveLength(2); // idle until the next ayah
  });

  it('keeps the start of the next ayah, recited while the first was being recognised', async () => {
    const heard: number[] = [];
    const releases: ((text: string) => void)[] = [];
    const onRecited = jest.fn();
    const listener = new AyahListener(
      {
        transcribe: pcm => {
          heard.push(pcm.length / SAMPLE_RATE);
          return new Promise<string>(resolve => releases.push(resolve));
        },
      },
      onRecited,
    );
    const say = (seconds: number) => {
      for (let i = 0; i < seconds * 4; i++) {
        listener.push(chunk(), LOUD);
      }
    };
    listener.expect(wordsOf(67, 1));
    say(1);
    say(2); // the second ayah has begun
    releases[0](mulk1);
    await new Promise<void>(resolve => setImmediate(() => resolve()));
    expect(onRecited).toHaveBeenCalledTimes(1);
    listener.expect(wordsOf(67, 2));
    say(0.25);
    expect(heard).toEqual([1, 3.25]); // all of the first second + 2 s + 0.25 s
    releases[1](mulk2);
    await new Promise<void>(resolve => setImmediate(() => resolve()));
    expect(onRecited).toHaveBeenCalledTimes(2);
  });

  it('looks once more after the last speech, for a soft last word, and then rests', async () => {
    const onRecited = jest.fn();
    const answers = ['تبارك الذي', mulk1];
    const calls: number[] = [];
    const listener = new AyahListener({ transcribe: async pcm => answers[calls.push(pcm.length) - 1] ?? '' }, onRecited);
    listener.expect(wordsOf(67, 1));
    await speak(listener, 1);
    await speak(listener, 1, 0.001);
    expect(onRecited).toHaveBeenCalledTimes(1);
    listener.expect(wordsOf(2, 255));
    await speak(listener, 6, 0.001);
    expect(calls.length).toBeLessThanOrEqual(4);
  });

  it('goes on when the next ayah is clearly heard and this one roughly', async () => {
    const onRecited = jest.fn();
    const rough = 'ما لف يوم إياك نعبد وإياك نستعين'; // what the model wrote for 1:4-5 from a quiet recording
    const listener = new AyahListener({ transcribe: async () => rough }, onRecited);
    listener.expect(wordsOf(1, 4), false, wordsOf(1, 5));
    await speak(listener, 1);
    expect(onRecited).toHaveBeenCalledTimes(1);
    listener.expect(wordsOf(1, 5), false, wordsOf(1, 6));
    await speak(listener, 0.25);
    expect(onRecited).toHaveBeenCalledTimes(2);
    const skipped = new AyahListener({ transcribe: async () => 'إياك نعبد وإياك نستعين' }, onRecited);
    skipped.expect(wordsOf(1, 4), false, wordsOf(1, 5));
    await speak(skipped, 3);
    expect(onRecited).toHaveBeenCalledTimes(2); // 1:4 was left out, not misheard
  });

  it('does not count an ayah twice when the next one says the same (94:5-6)', async () => {
    const lengths: number[] = [];
    const onRecited = jest.fn();
    const listener = new AyahListener(
      { transcribe: async pcm => (lengths.push(pcm.length / SAMPLE_RATE) > 0 ? 'فإن مع العسر يسرا' : '') },
      onRecited,
    );
    listener.expect(wordsOf(94, 5), false, wordsOf(94, 6));
    await speak(listener, 1);
    expect(onRecited).toHaveBeenCalledTimes(1);
    listener.expect(wordsOf(94, 6));
    await speak(listener, 0.5);
    expect(lengths).toEqual([1]); // only the last quarter second was kept: new audio is needed
  });

  it('drops the audio kept for a next ayah that never comes', async () => {
    const { t, calls } = fake(mulk1);
    const listener = new AyahListener(t, jest.fn());
    listener.expect(wordsOf(67, 1));
    await speak(listener, 1);
    await speak(listener, 4);
    listener.expect(wordsOf(67, 2));
    await speak(listener, 1);
    expect(calls).toEqual([SAMPLE_RATE, SAMPLE_RATE]);
  });

  it('hears a quiet reciter in a quiet room, but not the room', async () => {
    const { t, calls } = fake('');
    const listener = new AyahListener(t, jest.fn());
    listener.expect(wordsOf(67, 1));
    await speak(listener, 2, 0.002);
    expect(calls).toHaveLength(0);
    await speak(listener, 1, 0.01);
    expect(calls.length).toBeGreaterThan(0);
  });

  it('rests as long as a slow transcription took', async () => {
    let clock = 0;
    const times: number[] = [];
    let said = 0;
    const transcribe = async () => {
      clock += 3000;
      times.push(said);
      return '';
    };
    const listener = new AyahListener({ transcribe }, jest.fn(), undefined, () => clock);
    listener.expect(wordsOf(67, 1));
    for (; said < 14; said += 0.25) {
      await listener.push(chunk(), LOUD);
    }
    expect(times).toEqual([0.75, 6.75, 12.75]);
  });

  it('does not reveal for another ayah', async () => {
    const onRecited = jest.fn();
    const listener = new AyahListener(fake(mulk2).t, onRecited);
    listener.expect(wordsOf(67, 1));
    await speak(listener, 3);
    expect(onRecited).not.toHaveBeenCalled();
  });

  it('ignores a transcript that arrives after moving to the next ayah', async () => {
    let release: (text: string) => void = () => undefined;
    const onRecited = jest.fn();
    const listener = new AyahListener({ transcribe: () => new Promise<string>(r => (release = r)) }, onRecited);
    listener.expect(wordsOf(67, 1));
    for (let i = 0; i < 4; i++) {
      listener.push(chunk(), LOUD);
    }
    listener.expect(wordsOf(67, 2));
    release(mulk1);
    await Promise.resolve();
    await Promise.resolve();
    expect(onRecited).not.toHaveBeenCalled();
  });

  it('runs one transcription at a time', async () => {
    let calls = 0;
    const transcribe = () => {
      calls++;
      return new Promise<string>(() => undefined);
    };
    const listener = new AyahListener({ transcribe }, jest.fn());
    listener.expect(wordsOf(67, 1));
    for (let i = 0; i < 20; i++) {
      listener.push(chunk(), LOUD);
    }
    expect(calls).toBe(1);
  });

  it('keeps the words heard through a long ayah and listens for the rest', async () => {
    const kursi = fixture.transcripts.find(x => x.surah === 2 && x.ayah === 255 && x.reciter.startsWith('Husary'))!.text.split(' ');
    const firstHalf = kursi.slice(0, 20).join(' ');
    const secondHalf = kursi.slice(18).join(' ');
    const onRecited = jest.fn();
    const answers = [firstHalf];
    const listener = new AyahListener({ transcribe: async () => answers[0] }, onRecited);
    listener.expect(wordsOf(2, 255));
    await speak(listener, 25);
    expect(listener.heardWords).toBeGreaterThan(10);
    expect(onRecited).not.toHaveBeenCalled();
    answers[0] = secondHalf;
    await speak(listener, 2);
    expect(onRecited).toHaveBeenCalledTimes(1);
  });

  it('reports a failed transcription and keeps listening', async () => {
    const onError = jest.fn();
    const onRecited = jest.fn();
    let fail = true;
    const listener = new AyahListener(
      { transcribe: async () => (fail ? Promise.reject(new Error('boom')) : mulk1) },
      onRecited,
      onError,
    );
    listener.expect(wordsOf(67, 1));
    await speak(listener, 1);
    expect(onError).toHaveBeenCalledTimes(1);
    fail = false;
    await speak(listener, 1);
    expect(onRecited).toHaveBeenCalledTimes(1);
  });
});
