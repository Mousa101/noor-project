import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, type ScrollViewInstance, Share, StyleSheet, View } from 'react-native';
import { type RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { RootStackParamList } from '../../app/navigation/types';
import { fonts, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import NativeNoorClipboard from '../../native/NativeNoorClipboard';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { arabicDigits } from '../home/homeModel';
import { VERSE_COUNT, hizbOf, juzOf, pageOf, quranSource, surah, verseKey, verseText } from '../quran/quranData';
import { useQuran } from '../quran/quranStore';
import { type TafsirResult, cachedBooks, fetchBooks, fetchTafsir, splitNotes } from './tafsirApi';
import { TAFSIR_FONT_STEPS, useTafsirPrefs } from './tafsirStore';

const num = (n: number) => arabicDigits(String(n));
const TOAST_MS = 2000;
const BOOK_ICONS: Record<string, IconName> = {
  tabari: 'menu_book',
  'ibn-kathir': 'history_edu',
  baghawi: 'auto_stories',
  qurtubi: 'balance',
  saadi: 'local_library',
  shawkani: 'menu_book',
  shinqiti: 'lightbulb',
};

function copy(label: string, text: string) {
  try {
    NativeNoorClipboard?.copy(label, text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Screen 09, Tafsir (design/mobile/screens/09-tafsir), for one verse at a time: verse header and card (copy, share,
 * save), the book selector (seven books, ADR-038), the commentary of the chosen book with its author and
 * attribution, text size, copy and share, previous/next verse and "المصحف" back to the same verse.
 * Unavailable states instead of content when a book has nothing for the verse, is not imported, or the device is
 * offline with nothing cached. Hidden until their sources exist (UI_MAPPING §5.5): word meanings (غريب),
 * reflections (هدايات), occasion of revelation, the image card, the "شرح موثق ومعتمد" badge (pending the
 * scholarly review, R-01), tajweed and recitation.
 */
export function TafsirScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const params = useRoute<RouteProp<RootStackParamList, 'Tafsir'>>().params;
  const [verseId, setVerseId] = useState(Math.min(VERSE_COUNT, Math.max(1, params.verseId)));
  const sourceId = useTafsirPrefs(s => s.sourceId);
  const setSource = useTafsirPrefs(s => s.setSource);
  const fontStep = useTafsirPrefs(s => s.fontStep);
  const cycleFont = useTafsirPrefs(s => s.cycleFont);
  const saved = useQuran(s => s.savedVerses.includes(verseId));
  const toggleSaved = useQuran(s => s.toggleSavedVerse);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => setVerseId(Math.min(VERSE_COUNT, Math.max(1, params.verseId))), [params.verseId]);
  useEffect(() => scroll.current?.scrollTo({ y: 0, animated: false }), [verseId]);
  useEffect(
    () => () => {
      if (toastTimer.current) {
        clearTimeout(toastTimer.current);
      }
    },
    [],
  );

  const books = useQuery({ queryKey: ['tafsir', 'books'], queryFn: fetchBooks, placeholderData: cachedBooks, staleTime: 5 * 60_000 });
  const tafsir = useQuery({
    queryKey: ['tafsir', sourceId, verseId],
    queryFn: () => fetchTafsir(sourceId, verseId),
    retry: 1,
    staleTime: Infinity,
  });

  const key = verseKey(verseId);
  const s = surah(key.surah);
  const page = pageOf(verseId);
  const book = (books.data ?? cachedBooks()).find(b => b.id === sourceId);
  const size = TAFSIR_FONT_STEPS[fontStep] ?? TAFSIR_FONT_STEPS[1];
  const reference = t('tafsir.verseRef', { name: s.nameArabic, n: `${key.surah}:${key.ayah}` });

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
    }
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  };

  const shareText = async (message: string) => {
    try {
      await Share.share({ message });
    } catch {
      // Optional; nothing to recover.
    }
  };

  const verseMessage = `${verseText(verseId)}\n\n${reference} — ${quranSource().attribution}`;
  const entry = tafsir.data?.kind === 'entry' ? tafsir.data.entry : null;
  const tafsirMessage = entry && book ? `${entry.text}\n\n${book.nameArabic} — ${book.author}\n${reference}` : '';

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top', 'bottom']} testID="tafsir-screen">
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => navigation.goBack()} style={styles.iconButton} testID="header-back">
          <Icon name="arrow_forward" size={24} color={colors.primary} />
        </Pressable>
        <AppText variant="headlineSm" color={colors.primary} numberOfLines={1} style={styles.shrink}>
          {t('tafsir.title')}
        </AppText>
        <View style={styles.iconButton} />
      </View>

      <ScrollView ref={scroll} contentContainerStyle={styles.content}>
        {/* Verse header */}
        <View style={styles.between}>
          <View style={[styles.row, styles.shrink]}>
            <View style={[styles.badge, { backgroundColor: colors.secondaryContainer }]}>
              <Icon name="auto_stories" size={18} color={colors.secondary} />
            </View>
            <View>
              <AppText variant="bodyLg" color={colors.primary} style={styles.sacredTitle} testID="tafsir-surah">
                {t('quran.surahName', { name: s.nameArabic })}
              </AppText>
              <AppText variant="labelMd" color={colors.onSurfaceVariant} testID="tafsir-position">
                {t('tafsir.position', {
                  ayah: num(key.ayah),
                  hizb: num(hizbOf(verseId)),
                  type: s.revelationType === 'Makki' ? t('quran.makki') : t('quran.madani'),
                })}
              </AppText>
            </View>
          </View>
          <View style={styles.row}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('quran.share')} onPress={() => shareText(verseMessage)} style={[styles.roundButton, { backgroundColor: colors.surfaceContainer }]} testID="tafsir-share-verse">
              <Icon name="ios_share" size={20} color={colors.primary} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('quran.saveVerse')}
              accessibilityState={{ selected: saved }}
              onPress={() => showToast(toggleSaved(verseId) ? t('quran.verseSaved') : t('quran.verseUnsaved'))}
              style={[styles.roundButton, { backgroundColor: colors.surfaceContainer }]}
              testID="tafsir-save-verse"
            >
              <Icon name={saved ? 'bookmark' : 'bookmark_border'} size={20} filled={saved} color={colors.primary} />
            </Pressable>
          </View>
        </View>

        {/* Verse card */}
        <View style={[styles.verseCard, { backgroundColor: colors.primary }]}>
          <View style={styles.between}>
            <View style={[styles.pill, styles.onDark]}>
              <AppText variant="labelMd" color={colors.secondaryContainer}>
                {t('quran.juzLabel', { n: num(juzOf(verseId)) })}
              </AppText>
            </View>
            <AppText variant="labelMd" color={colors.tertiaryFixed}>
              {t('quran.page', { n: num(page) })}
            </AppText>
          </View>
          <AppText variant="quranDisplayMobile" color={colors.onPrimary} style={styles.verseText} testID="tafsir-verse">
            {verseText(verseId)}
            <AppText variant="quranDisplayMobile" color={colors.tertiaryFixed}>{` ۝${num(key.ayah)}`}</AppText>
          </AppText>
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('tafsir.copyVerse')}
              onPress={() => copy(reference, verseMessage) && showToast(t('tafsir.verseCopied'))}
              style={[styles.roundButton, styles.onDark]}
              testID="tafsir-copy-verse"
            >
              <Icon name="content_copy" size={18} color={colors.onPrimary} />
            </Pressable>
          </View>
        </View>

        {/* Book selector */}
        <View style={styles.between}>
          <AppText variant="headlineSm" color={colors.primary}>
            {t('tafsir.chooseBook')}
          </AppText>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('tafsir.bookCount', { n: num((books.data ?? cachedBooks()).length) })}
          </AppText>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {(books.data ?? cachedBooks()).map(b => {
            const active = b.id === sourceId;
            return (
              <Pressable
                key={b.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setSource(b.id)}
                style={[styles.chip, { backgroundColor: active ? colors.primary : colors.surfaceContainerLowest }]}
                testID={`tafsir-book-${b.id}`}
              >
                <Icon name={BOOK_ICONS[b.id] ?? 'menu_book'} size={16} color={active ? colors.onPrimary : colors.secondary} />
                <AppText variant="bodyMd" color={active ? colors.onPrimary : colors.onSurfaceVariant} numberOfLines={1}>
                  {b.nameArabic}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Commentary */}
        <View style={[styles.tafsirCard, styles.shadow, { backgroundColor: colors.surfaceContainerLowest }]} testID="tafsir-card">
          {book && (
            <View style={styles.gapXs}>
              <View style={styles.between}>
                <View style={[styles.row, styles.shrink]}>
                  <View style={[styles.dot, { backgroundColor: colors.secondary }]} />
                  <AppText variant="headlineSm" color={colors.primary} style={styles.shrink} testID="tafsir-book-name">
                    {t('tafsir.bookHeading', { name: book.nameArabic })}
                  </AppText>
                </View>
              </View>
              <View style={[styles.authorChip, { backgroundColor: colors.surfaceContainer }]}>
                <AppText variant="labelMd" color={colors.onSurfaceVariant} testID="tafsir-author">
                  {book.author}
                </AppText>
              </View>
            </View>
          )}

          <TafsirBody result={tafsir.data} loading={tafsir.isPending} failed={tafsir.isError} onRetry={() => tafsir.refetch()} size={size} />

          {entry && (
            <View style={[styles.between, styles.cardFooter, { borderTopColor: colors.outlineVariant }]}>
              <AppText variant="labelMd" color={colors.onSurfaceVariant} style={styles.shrink} numberOfLines={2} testID="tafsir-attribution">
                {entry.attribution ?? book?.attribution ?? ''}
              </AppText>
              <View style={styles.row}>
                <Pressable accessibilityRole="button" accessibilityLabel={t('tafsir.font')} onPress={cycleFont} style={styles.smallButton} testID="tafsir-font">
                  <Icon name="format_size" size={18} color={colors.primary} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('tafsir.copy')}
                  onPress={() => copy(book?.nameArabic ?? '', tafsirMessage) && showToast(t('tafsir.copied'))}
                  style={styles.smallButton}
                  testID="tafsir-copy"
                >
                  <Icon name="content_copy" size={18} color={colors.primary} />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={t('quran.share')} onPress={() => shareText(tafsirMessage)} style={styles.smallButton} testID="tafsir-share">
                  <Icon name="ios_share" size={18} color={colors.primary} />
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Bottom navigation */}
      <View style={[styles.bottomBar, { backgroundColor: colors.surface }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('tafsir.previous')}
          disabled={verseId === 1}
          onPress={() => setVerseId(v => Math.max(1, v - 1))}
          style={[styles.prevButton, { backgroundColor: colors.surfaceContainer }, verseId === 1 && styles.disabled]}
          testID="tafsir-prev"
        >
          <Icon name="arrow_forward" size={20} color={colors.primary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.dispatch({ type: 'POP_TO', payload: { name: 'MushafReader', params: { page, verseId } } })}
          style={[styles.mushafButton, { backgroundColor: colors.surfaceContainer }]}
          testID="tafsir-mushaf"
        >
          <Icon name="menu_book" size={18} color={colors.primary} />
          <AppText variant="bodyMd" color={colors.primary}>
            {t('tafsir.mushaf', { n: num(page) })}
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={verseId === VERSE_COUNT}
          onPress={() => setVerseId(v => Math.min(VERSE_COUNT, v + 1))}
          style={[styles.nextButton, { backgroundColor: colors.primary }, verseId === VERSE_COUNT && styles.disabled]}
          testID="tafsir-next"
        >
          <AppText variant="bodyMd" color={colors.onPrimary}>
            {t('tafsir.next', { n: num(verseKey(Math.min(VERSE_COUNT, verseId + 1)).ayah) })}
          </AppText>
          <Icon name="arrow_back" size={18} color={colors.onPrimary} />
        </Pressable>
      </View>

      {toast && (
        <View style={[styles.toast, { backgroundColor: colors.primary }]} testID="tafsir-toast">
          <Icon name="check_circle" size={18} color={colors.tertiaryFixed} />
          <AppText variant="bodyMd" color={colors.onPrimary}>
            {toast}
          </AppText>
        </View>
      )}
    </SafeAreaView>
  );
}

function TafsirBody({
  result,
  loading,
  failed,
  onRetry,
  size,
}: {
  result: TafsirResult | undefined;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  size: number;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (loading) {
    return (
      <View style={styles.state} testID="tafsir-loading">
        <ActivityIndicator color={colors.secondary} />
      </View>
    );
  }
  if (failed || !result) {
    return (
      <View style={styles.state} testID="tafsir-offline">
        <Icon name="cloud_off" size={32} color={colors.outlineVariant} />
        <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
          {t('tafsir.offline')}
        </AppText>
        <Pressable accessibilityRole="button" onPress={onRetry} style={[styles.retry, { backgroundColor: colors.primary }]} testID="tafsir-retry">
          <AppText variant="bodyMd" color={colors.onPrimary}>
            {t('tafsir.retry')}
          </AppText>
        </Pressable>
      </View>
    );
  }
  if (result.kind !== 'entry') {
    return (
      <View style={styles.state} testID={`tafsir-${result.kind}`}>
        <Icon name="menu_book" size={32} color={colors.outlineVariant} />
        <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
          {result.kind === 'noEntry' ? t('tafsir.noEntry') : t('tafsir.unavailable')}
        </AppText>
      </View>
    );
  }
  const { entry } = result;
  const from = verseKey(entry.fromVerseId);
  const to = verseKey(entry.toVerseId);
  return (
    <View style={styles.gapSm}>
      {entry.fromVerseId !== entry.toVerseId && (
        <AppText variant="labelMd" color={colors.secondary} testID="tafsir-range">
          {t('tafsir.range', { from: num(from.ayah), to: num(to.ayah) })}
        </AppText>
      )}
      <AppText variant="bodyLg" color={colors.textMain} style={[styles.body, { fontSize: size, lineHeight: Math.round(size * 1.9) }]} testID="tafsir-text">
        {splitNotes(entry.text).map((part, i) =>
          part.note ? (
            <AppText key={i} variant="labelMd" color={colors.onSurfaceVariant}>
              {part.text}
            </AppText>
          ) : (
            part.text
          ),
        )}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { height: 64, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { padding: spacing.margin, paddingBottom: spacing.xl, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  shrink: { flexShrink: 1 },
  gapXs: { gap: spacing.xs },
  gapSm: { gap: spacing.sm },
  badge: { width: 40, height: 40, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  sacredTitle: { fontFamily: fonts.sacred, fontSize: 20, lineHeight: 32 },
  roundButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  verseCard: { borderRadius: radii.xl, padding: spacing.lg, gap: spacing.md },
  onDark: { backgroundColor: 'rgba(255,255,255,0.12)' },
  pill: { borderRadius: radii.full, paddingHorizontal: spacing.sm + 2, paddingVertical: 2 },
  verseText: { textAlign: 'justify', writingDirection: 'rtl' },
  chips: { gap: spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: radii.full, paddingHorizontal: spacing.md, height: 40, maxWidth: 260 },
  tafsirCard: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.md },
  shadow: { shadowColor: 'rgb(23, 60, 50)', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  authorChip: { alignSelf: 'flex-start', borderRadius: radii.full, paddingHorizontal: spacing.sm + 2, paddingVertical: 2 },
  body: { textAlign: 'justify', writingDirection: 'rtl' },
  cardFooter: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm },
  smallButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  state: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  retry: { borderRadius: radii.full, paddingHorizontal: spacing.lg, height: 40, justifyContent: 'center' },
  bottomBar: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  prevButton: { width: 52, height: 52, borderRadius: radii.lg, alignItems: 'center', justifyContent: 'center' },
  mushafButton: { flex: 1, height: 52, borderRadius: radii.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  nextButton: { flex: 1, height: 52, borderRadius: radii.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  disabled: { opacity: 0.5 },
  toast: {
    position: 'absolute',
    bottom: 88,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
});
