/**
 * Reciter catalogue (ADR-039), separate from where recordings come from. A reciter lists its recordings; each
 * recording names a provider and the provider's id for it, and `audioSource.ts` turns that into URLs, so the
 * provider can change without touching the player. Biographies and photos are left empty until a verified,
 * licensed source exists (UI_MAPPING §5.5): nothing about a reciter is invented.
 */
export type ReciterCategory = 'classical' | 'contemporary';
export type RecitationStyle = 'Murattal' | 'Mujawwad' | 'Muallim';

export interface Recording {
  /** Stable id used in stored preferences and queues. */
  id: string;
  provider: 'everyayah';
  /** The provider's folder for this recording. */
  providerKey: string;
  riwayah: 'Hafs';
  style: RecitationStyle;
  bitrateKbps: number;
  format: 'mp3';
  /** Per-ayah files: repeat-ayah, ranges and ayah follow-along work without timing data. */
  granularity: 'ayah';
}

export interface Reciter {
  id: string;
  nameArabic: string;
  nameEnglish: string;
  category: ReciterCategory;
  bio: string | null;
  image: string | null;
  recordings: Recording[];
}

const everyayah = (id: string, providerKey: string, style: RecitationStyle, bitrateKbps: number): Recording => ({
  id,
  provider: 'everyayah',
  providerKey,
  riwayah: 'Hafs',
  style,
  bitrateKbps,
  format: 'mp3',
  granularity: 'ayah',
});

/** The product owner's list, in its order. A reciter without recordings is shown as unavailable. */
export const RECITERS: readonly Reciter[] = [
  {
    id: 'abdulbasit',
    nameArabic: 'عبد الباسط عبد الصمد',
    nameEnglish: 'Abdul Basit Abdus Samad',
    category: 'classical',
    bio: null,
    image: null,
    recordings: [
      everyayah('abdulbasit-murattal', 'Abdul_Basit_Murattal_192kbps', 'Murattal', 192),
      everyayah('abdulbasit-mujawwad', 'Abdul_Basit_Mujawwad_128kbps', 'Mujawwad', 128),
    ],
  },
  {
    id: 'minshawi',
    nameArabic: 'محمد صديق المنشاوي',
    nameEnglish: 'Mohamed Siddiq al-Minshawi',
    category: 'classical',
    bio: null,
    image: null,
    recordings: [
      everyayah('minshawi-murattal', 'Minshawy_Murattal_128kbps', 'Murattal', 128),
      everyayah('minshawi-mujawwad', 'Minshawy_Mujawwad_192kbps', 'Mujawwad', 192),
    ],
  },
  {
    id: 'husary',
    nameArabic: 'محمود خليل الحصري',
    nameEnglish: 'Mahmoud Khalil al-Husary',
    category: 'classical',
    bio: null,
    image: null,
    recordings: [
      everyayah('husary-murattal', 'Husary_128kbps', 'Murattal', 128),
      everyayah('husary-muallim', 'Husary_Muallim_128kbps', 'Muallim', 128),
    ],
  },
  {
    id: 'banna',
    nameArabic: 'محمود علي البنا',
    nameEnglish: 'Mahmoud Ali al-Banna',
    category: 'classical',
    bio: null,
    image: null,
    recordings: [everyayah('banna-murattal', 'mahmoud_ali_al_banna_32kbps', 'Murattal', 32)],
  },
  {
    id: 'shashai',
    nameArabic: 'عبد الفتاح الشعشاعي',
    nameEnglish: "Abdul Fattah al-Sha'sha'i",
    category: 'classical',
    bio: null,
    image: null,
    recordings: [], // No licensed per-ayah source found (ADR-039).
  },
  {
    id: 'muaiqly',
    nameArabic: 'ماهر المعيقلي',
    nameEnglish: 'Maher al-Muaiqly',
    category: 'contemporary',
    bio: null,
    image: null,
    recordings: [everyayah('muaiqly-murattal', 'MaherAlMuaiqly128kbps', 'Murattal', 128)],
  },
  {
    id: 'ghamdi',
    nameArabic: 'سعد الغامدي',
    nameEnglish: 'Saad al-Ghamdi',
    category: 'contemporary',
    bio: null,
    image: null,
    recordings: [everyayah('ghamdi-murattal', 'Ghamadi_40kbps', 'Murattal', 40)],
  },
  {
    id: 'dosari',
    nameArabic: 'ياسر الدوسري',
    nameEnglish: 'Yasser al-Dosari',
    category: 'contemporary',
    bio: null,
    image: null,
    recordings: [everyayah('dosari-murattal', 'Yasser_Ad-Dussary_128kbps', 'Murattal', 128)],
  },
  {
    id: 'ajmi',
    nameArabic: 'أحمد العجمي',
    nameEnglish: 'Ahmed al-Ajmi',
    category: 'contemporary',
    bio: null,
    image: null,
    recordings: [everyayah('ajmi-murattal', 'Ahmed_ibn_Ali_al-Ajamy_128kbps_ketaballah.net', 'Murattal', 128)],
  },
  {
    id: 'shatri',
    nameArabic: 'أبو بكر الشاطري',
    nameEnglish: 'Abu Bakr al-Shatri',
    category: 'contemporary',
    bio: null,
    image: null,
    recordings: [everyayah('shatri-murattal', 'Abu_Bakr_Ash-Shaatree_128kbps', 'Murattal', 128)],
  },
];

export const DEFAULT_RECITER = 'husary';

export function reciter(id: string): Reciter | undefined {
  return RECITERS.find(r => r.id === id);
}

export function recording(id: string): { reciter: Reciter; recording: Recording } | undefined {
  for (const r of RECITERS) {
    const found = r.recordings.find(x => x.id === id);
    if (found) {
      return { reciter: r, recording: found };
    }
  }
  return undefined;
}

export const isAvailable = (r: Reciter) => r.recordings.length > 0;
