import { VERSE_COUNT, verseIdOf, verseKey } from '../../quran/quranData';
import { wordsOf } from '../tasmeeModel';
import { expectedForms, isAyahRecited, opensWithLetters, recitedPrefix, similarity, skeleton, substringDistance, recitedUntil } from '../recitationMatch';
import fixture from './fixtures/recitationTranscripts.json';

describe('recitation matching (ADR-040 voice reveal)', () => {
  it('reduces Uthmani and ordinary spelling to the same skeleton', () => {
    expect(skeleton('ٱلْكِتَٰبُ')).toBe(skeleton('الْكِتَابُ'));
    expect(skeleton('يَتَسَآءَلُونَ')).toBe(skeleton('يَتَسَاءَلُونَ'));
    expect(skeleton('ٱلرَّحْمَٰنِ')).toBe(skeleton('الرَّحْمَنِ'));
    expect(skeleton('مَٰلِكِ يَوْمِ ٱلدِّينِ')).toBe(skeleton('مَالِكِ يَوْمِ الدِّينِ'));
    expect(skeleton('لَا رَيْبَ ۛ فِيهِ ۛ')).toBe(skeleton('لا ريب فيه'));
    expect(skeleton('قُلْ هُوَ ٱللَّهُ أَحَدٌ')).toBe('قلهوللهحد');
  });

  it('finds the pattern anywhere in the text, at the fewest edits', () => {
    expect(substringDistance('abc', 'xxabcxx')).toBe(0);
    expect(substringDistance('abc', 'xxabxx')).toBe(1);
    expect(substringDistance('abc', '')).toBe(3);
    expect(substringDistance('', 'abc')).toBe(0);
  });

  it('accepts every real transcript of the model for its own ayah', () => {
    for (const t of fixture.transcripts) {
      expect({ ayah: `${t.reciter} ${t.surah}:${t.ayah}`, recited: isAyahRecited(wordsOf(t.surah, t.ayah), t.text) }).toEqual({
        ayah: `${t.reciter} ${t.surah}:${t.ayah}`,
        recited: true,
      });
    }
  });

  it('refuses a transcript of another ayah', () => {
    const texts = fixture.transcripts.filter(t => t.reciter === 'Husary_128kbps');
    for (const expected of texts) {
      for (const heard of texts) {
        if (heard !== expected) {
          expect(isAyahRecited(wordsOf(expected.surah, expected.ayah), heard.text)).toBe(false);
        }
      }
    }
  });

  it('waits for the end of the ayah, and tracks progress through a long one', () => {
    const kursi = fixture.transcripts[0];
    const words = wordsOf(2, 255);
    const heard = kursi.text.split(' ');
    const half = heard.slice(0, Math.floor(heard.length / 2)).join(' ');
    expect(isAyahRecited(words, half)).toBe(false);
    const prefix = recitedPrefix(words, half);
    expect(prefix).toBeGreaterThan(words.length * 0.35);
    expect(prefix).toBeLessThan(words.length * 0.65);
    expect(recitedPrefix(words, kursi.text)).toBe(words.length);
    expect(recitedPrefix(words, '')).toBe(0);
  });

  it('needs an exact match for very short ayat', () => {
    expect(isAyahRecited(wordsOf(112, 1), 'قل هو الله أحد')).toBe(true);
    expect(isAyahRecited(wordsOf(112, 1), 'قل هو الله')).toBe(false);
    expect(isAyahRecited(wordsOf(55, 1), 'الرحمن')).toBe(true);
    expect(isAyahRecited(wordsOf(55, 1), 'الرحيم')).toBe(false);
    expect(similarity('الرحمن', '')).toBe(0);
  });

  it('accepts disconnected letters written as letters or by their names', () => {
    expect(expectedForms(wordsOf(2, 1), true)).toHaveLength(2);
    expect(expectedForms(wordsOf(2, 2))).toHaveLength(1);
    expect(isAyahRecited(wordsOf(2, 1), 'الم', true)).toBe(true);
    expect(isAyahRecited(wordsOf(2, 1), 'أَلِفْ لَامْ مِيمْ', true)).toBe(true);
    expect(isAyahRecited(wordsOf(19, 1), 'كاف ها يا عين صاد', opensWithLetters(verseIdOf(19, 1)))).toBe(true);
    expect(isAyahRecited(wordsOf(36, 1), 'يا سين', opensWithLetters(verseIdOf(36, 1)))).toBe(true);
    expect(isAyahRecited(wordsOf(20, 1), 'طا ها', opensWithLetters(verseIdOf(20, 1)))).toBe(true);
    expect(isAyahRecited(wordsOf(2, 2), 'الم', opensWithLetters(verseIdOf(2, 2)))).toBe(false);
  });

  it('finds exactly the 29 surahs that open with disconnected letters, and 42:2', () => {
    const found: string[] = [];
    for (let id = 1; id <= VERSE_COUNT; id++) {
      if (opensWithLetters(id)) {
        const k = verseKey(id);
        found.push(`${k.surah}:${k.ayah}`);
      }
    }
    const surahs = [2, 3, 7, 10, 11, 12, 13, 14, 15, 19, 20, 26, 27, 28, 29, 30, 31, 32, 36, 38, 40, 41, 42, 43, 44, 45, 46, 50, 68];
    expect(found).toEqual([...surahs.slice(0, 23).map(n => `${n}:1`), '42:2', ...surahs.slice(23).map(n => `${n}:1`)]);
  });
});

describe('the end of an ayah', () => {
  const ikhlas = [1, 2, 3, 4].map(ayah => wordsOf(112, ayah));
  const fatiha7 = wordsOf(1, 7);

  it('is needed: most of a long ayah is not the ayah', () => {
    expect(isAyahRecited(fatiha7, fatiha7.slice(0, -2).join(' '))).toBe(false);
    expect(recitedPrefix(fatiha7, fatiha7.slice(0, 5).join(' '))).toBe(5);
    expect(isAyahRecited(fatiha7, fatiha7.join(' '))).toBe(true);
  });

  it('tells how much of the transcript belongs to the next ayah', () => {
    expect(recitedUntil(ikhlas[0], ikhlas[0].join(' '))).toBe(1);
    const both = recitedUntil(ikhlas[0], [...ikhlas[0], ...ikhlas[1]].join(' '));
    expect(both).toBeGreaterThan(0.4);
    expect(both).toBeLessThan(0.7);
  });
});
