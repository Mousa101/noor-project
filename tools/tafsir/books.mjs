// The seven tafsir books (ADR-038), in the order the product owner listed them. `slug` is the dataset's id in
// spa5k/tafsir_api (a mirror of the Quranic Universal Library exports, qul.tarteel.ai); `qul` is the QUL
// resource it was exported from. Names and authors are the books' bibliographic titles.
export const DATASET_VERSION = 'v1.2.3';
export const DATASET_BASE = `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@${DATASET_VERSION}/tafsir`;

export const BOOKS = [
  { id: 'tabari', slug: 'ar-tafsir-al-tabari', qul: 37, nameArabic: 'جامع البيان عن تأويل آي القرآن', author: 'محمد بن جرير الطبري' },
  { id: 'ibn-kathir', slug: 'ar-tafsir-ibn-kathir', qul: 22, nameArabic: 'تفسير القرآن العظيم', author: 'إسماعيل بن عمر ابن كثير' },
  { id: 'baghawi', slug: 'ar-tafsir-al-baghawi', qul: 27, nameArabic: 'معالم التنزيل', author: 'الحسين بن مسعود البغوي' },
  { id: 'qurtubi', slug: 'ar-tafseer-al-qurtubi', qul: 23, nameArabic: 'الجامع لأحكام القرآن', author: 'محمد بن أحمد القرطبي' },
  { id: 'saadi', slug: 'ar-tafseer-al-saddi', qul: 24, nameArabic: 'تيسير الكريم الرحمن في تفسير كلام المنان', author: 'عبد الرحمن بن ناصر السعدي' },
  { id: 'shawkani', slug: 'fath-al-qadir-al-shawkani', qul: 494, nameArabic: 'فتح القدير', author: 'محمد بن علي الشوكاني' },
  { id: 'shinqiti', slug: 'adwa-al-bayan', qul: 525, nameArabic: 'أضواء البيان في إيضاح القرآن بالقرآن', author: 'محمد الأمين الشنقيطي' },
];
