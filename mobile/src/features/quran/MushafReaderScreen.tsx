import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { type RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import type { RootStackParamList } from '../../app/navigation/types';
import { fonts, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import { arabicDigits } from '../home/homeModel';
import {
  PAGE_COUNT,
  hizbOf,
  juzOf,
  pageVerses,
  quranSource,
  splitBasmala,
  surah,
  verseKey,
  verseText,
} from './quranData';
import { MUSHAF_FONT_STEPS, useQuran } from './quranStore';
import { READ_AFTER_MS, useReadingLog } from './readingLog';
import { currentRecordingId, useAudio } from '../audio/audioStore';
import { playSurah } from '../audio/playerController';

const num = (n: number) => arabicDigits(String(n));
const PAGES = Array.from({ length: PAGE_COUNT }, (_, i) => i + 1);
const TOAST_MS = 2000;
/** End-of-ayah sign followed by the Arabic-Indic number: Amiri draws it as the ayah medallion. */
const ayahMark = (ayah: number) => `۝${num(ayah)}`;

/**
 * Screen 06, the Mushaf reader (design/mobile/screens/06-mushaf-reader): one Madani page per swipe (Tanzil's
 * 604 page starts), header with surah, juz and hizb, the page frame, surah headers with the basmala line,
 * verse selection with the "الآية المحددة" sheet (save, share), the page bookmark ribbon and the toolbar.
 * The text flows within each page: line-exact Mushaf layout needs a licensed layout dataset and the KFGQPC
 * font (ADR-027). Hidden until their content exists (UI_MAPPING §5.5): tajweed colouring and legend, the
 * day/night switch, recitation (D-15), tafsir (D-13) and Tasmee' (Phase 7).
 */
export function MushafReaderScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const params = useRoute<RouteProp<RootStackParamList, 'MushafReader'>>().params;
  const startPage = Math.min(PAGE_COUNT, Math.max(1, params.page));
  const [page, setPage] = useState(startPage);
  const [selected, setSelected] = useState<number | null>(params.verseId ?? null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const read = useQuran(s => s.read);
  const bookmarked = useQuran(s => s.bookmarkedPages.includes(page));
  const toggleBookmark = useQuran(s => s.toggleBookmarkPage);
  const cycleFont = useQuran(s => s.cycleFont);

  const pager = useRef<FlatList<number>>(null);
  // Other screens (Tafsir, Tasmee', audio) reopen the reader at a verse: follow the new page and selection.
  useEffect(() => {
    const target = Math.min(PAGE_COUNT, Math.max(1, params.page));
    setPage(target);
    setSelected(params.verseId ?? null);
    pager.current?.scrollToIndex({ index: target - 1, animated: false });
  }, [params.page, params.verseId]);

  const first = pageVerses(page)[0];
  const firstKey = verseKey(first);

  // "تابع تلاوتك": the page being read, under the surah it starts with.
  useEffect(() => {
    read({ surah: firstKey.surah, verseId: first, page });
  }, [read, first, firstKey.surah, page]);
  // The reading log (25, 27): a page counts once it has stayed on screen, with the app open.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (AppState.currentState === 'active') {
        useReadingLog.getState().pageRead(page);
      }
    }, READ_AFTER_MS);
    return () => clearTimeout(timer);
  }, [page]);
  useEffect(
    () => () => {
      if (toastTimer.current) {
        clearTimeout(toastTimer.current);
      }
    },
    [],
  );

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
    }
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  };

  const onViewable = useRef(({ viewableItems }: { viewableItems: { item: number }[] }) => {
    const visible = viewableItems[0]?.item;
    if (visible) {
      setPage(visible);
    }
  }).current;

  const onSelect = useCallback((verseId: number) => {
    setSelected(verseId);
    setSheetOpen(true);
  }, []);

  const pending = () => navigation.navigate('Pending', { title: t('quran.toolGoTo'), phase: 2, designRef: 'M11' });

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top', 'bottom']} testID="mushaf-reader">
      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.row, styles.shrink]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            onPress={() => navigation.goBack()}
            style={styles.iconButton}
            testID="header-back"
          >
            <Icon name="arrow_forward" size={24} color={colors.primary} />
          </Pressable>
          <View style={styles.shrink}>
            <AppText variant="bodyLg" color={colors.primary} style={styles.headerSurah} numberOfLines={1} testID="mushaf-surah">
              {t('quran.surahName', { name: surah(firstKey.surah).nameArabic })}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant} testID="mushaf-position">
              {`${t('quran.juzLabel', { n: num(juzOf(first)) })} • ${t('quran.hizbLabel', { n: num(hizbOf(first)) })}`}
            </AppText>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('quran.bookmarkA11y')}
          accessibilityState={{ selected: bookmarked }}
          onPress={() => showToast(toggleBookmark(page) ? t('quran.bookmarkAdded') : t('quran.bookmarkRemoved'))}
          style={styles.iconButton}
          testID="mushaf-bookmark"
        >
          <Icon name="bookmark" size={24} filled={bookmarked} color={bookmarked ? colors.error : colors.primary} />
        </Pressable>
      </View>

      <FlatList
        ref={pager}
        data={PAGES}
        keyExtractor={p => String(p)}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={startPage - 1}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        windowSize={3}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        renderItem={({ item }) => (
          <View style={{ width }}>
            <MushafPage page={item} selected={selected} onSelect={onSelect} />
          </View>
        )}
        testID="mushaf-pager"
      />

      {/* Toolbar */}
      <View style={[styles.toolbar, styles.shadow, { backgroundColor: colors.surfaceContainerLowest }]}>
        <ToolButton icon="find_in_page" label={t('quran.toolGoTo')} onPress={pending} testID="tool-goto" />
        <ToolButton icon="format_size" label={t('quran.toolFont')} onPress={cycleFont} testID="tool-font" />
        <ToolButton
          icon="bookmarks"
          label={t('quran.toolBookmarks')}
          onPress={() => navigation.navigate('Pending', { title: t('quran.toolBookmarks'), phase: 2, designRef: 'M11' })}
          testID="tool-bookmarks"
        />
      </View>

      <VerseSheet
        verseId={selected}
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onToast={showToast}
        onTafsir={id => {
          setSheetOpen(false);
          navigation.navigate('Tafsir', { verseId: id });
        }}
        onListen={id => {
          setSheetOpen(false);
          const recordingId = currentRecordingId(useAudio.getState());
          if (!recordingId) {
            navigation.navigate('Reciters');
            return;
          }
          const { surah: s, ayah } = verseKey(id);
          playSurah(recordingId, s, ayah).catch(() => undefined);
          navigation.navigate('Player');
        }}
      />

      {toast && (
        <View style={[styles.toast, { backgroundColor: colors.primary }]} testID="mushaf-toast">
          <Icon name="check_circle" size={18} color={colors.tertiaryFixed} />
          <AppText variant="bodyMd" color={colors.onPrimary}>
            {toast}
          </AppText>
        </View>
      )}
    </SafeAreaView>
  );
}

function ToolButton({ icon, label, onPress, testID }: { icon: 'find_in_page' | 'format_size' | 'bookmarks'; label: string; onPress: () => void; testID: string }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.tool} testID={testID}>
      <Icon name={icon} size={22} color={colors.primary} />
      <AppText variant="labelMd" color={colors.onSurfaceVariant}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** Runs of verses between surah starts, so each surah header breaks the flowing text. */
function pageBlocks(page: number): { surahStart: number | null; verses: number[] }[] {
  const blocks: { surahStart: number | null; verses: number[] }[] = [];
  for (const id of pageVerses(page)) {
    const { surah: s, ayah } = verseKey(id);
    if (ayah === 1 || blocks.length === 0) {
      blocks.push({ surahStart: ayah === 1 ? s : null, verses: [] });
    }
    blocks[blocks.length - 1].verses.push(id);
  }
  return blocks;
}

const MushafPage = memo(function MushafPageView({
  page,
  selected,
  onSelect,
}: {
  page: number;
  selected: number | null;
  onSelect: (verseId: number) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const fontStep = useQuran(s => s.fontStep);
  const size = MUSHAF_FONT_STEPS[fontStep] ?? MUSHAF_FONT_STEPS[1];
  const lineHeight = Math.round(size * 2.15);
  const first = pageVerses(page)[0];
  const surahName = surah(verseKey(first).surah).nameArabic;

  return (
    <ScrollView contentContainerStyle={styles.pageScroll} accessibilityLabel={t('quran.pageA11y', { n: num(page) })}>
      <View style={[styles.frame, { backgroundColor: colors.surfaceContainerLowest, borderColor: colors.outlineVariant }]}>
        <View style={styles.between}>
          <AppText variant="labelMd" color={colors.secondary}>
            {t('quran.juzLabel', { n: num(juzOf(first)) })}
          </AppText>
          <View style={[styles.pagePill, { backgroundColor: colors.surfaceContainer }]}>
            <Icon name="menu_book" size={14} color={colors.primary} />
            <AppText variant="labelMd" color={colors.primary} testID={`page-number-${page}`}>
              {num(page)}
            </AppText>
          </View>
          <AppText variant="labelMd" color={colors.secondary} style={{ fontFamily: fonts.sacred }}>
            {t('quran.surahName', { name: surahName })}
          </AppText>
        </View>

        {pageBlocks(page).map(block => {
          const s = block.surahStart ? surah(block.surahStart) : null;
          const split = block.surahStart ? splitBasmala(block.verses[0]) : null;
          return (
            <View key={block.verses[0]} style={styles.block}>
              {s && (
                <View style={[styles.surahHeader, { backgroundColor: colors.surfaceContainer }]} testID={`surah-header-${s.number}`}>
                  <Icon name="star" size={22} color={colors.outlineVariant} />
                  <View style={styles.center}>
                    <AppText variant="headlineSm" color={colors.primary} style={styles.sacred}>
                      {t('quran.surahName', { name: s.nameArabic })}
                    </AppText>
                    <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                      {t('quran.surahHeaderMeta', {
                        type: s.revelationType === 'Makki' ? t('quran.makkiyya') : t('quran.madaniyya'),
                        n: num(s.ayahCount),
                      })}
                    </AppText>
                  </View>
                  <Icon name="star" size={22} color={colors.outlineVariant} />
                </View>
              )}
              {split?.basmala && (
                <AppText
                  variant="quranDisplayMobile"
                  color={colors.primary}
                  align="center"
                  style={{ fontSize: size, lineHeight }}
                  testID={`basmala-${block.surahStart}`}
                >
                  {split.basmala}
                </AppText>
              )}
              <AppText
                variant="quranDisplayMobile"
                color={colors.primary}
                style={[styles.verses, { fontSize: size, lineHeight }]}
              >
                {block.verses.map((id, i) => {
                  const text = i === 0 && split ? split.rest : verseText(id);
                  const active = id === selected;
                  return (
                    <AppText
                      key={id}
                      variant="quranDisplayMobile"
                      color={colors.primary}
                      onPress={() => onSelect(id)}
                      style={[{ fontSize: size, lineHeight }, active && { backgroundColor: colors.secondaryContainer }]}
                      accessibilityLabel={t('quran.verseA11y', { n: num(verseKey(id).ayah) })}
                      testID={`verse-${id}`}
                    >
                      {text}
                      <AppText variant="quranDisplayMobile" color={colors.tertiaryFixedDim} style={{ fontSize: size, lineHeight }}>
                        {` ${ayahMark(verseKey(id).ayah)} `}
                      </AppText>
                    </AppText>
                  );
                })}
              </AppText>
            </View>
          );
        })}

        <View style={styles.between}>
          <AppText variant="labelMd" color={colors.secondary}>
            {t('quran.surahName', { name: surahName })}
          </AppText>
          <View style={[styles.pagePill, { backgroundColor: colors.surfaceContainer }]}>
            <AppText variant="labelMd" color={colors.primary}>
              {num(page)}
            </AppText>
          </View>
          <AppText variant="labelMd" color={colors.secondary}>
            {t('quran.juzLabel', { n: num(juzOf(first)) })}
          </AppText>
        </View>
      </View>
    </ScrollView>
  );
});

function VerseSheet({
  verseId,
  visible,
  onClose,
  onToast,
  onTafsir,
  onListen,
}: {
  verseId: number | null;
  visible: boolean;
  onClose: () => void;
  onToast: (message: string) => void;
  onTafsir: (verseId: number) => void;
  onListen: (verseId: number) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const saved = useQuran(s => (verseId ? s.savedVerses.includes(verseId) : false));
  const toggleSaved = useQuran(s => s.toggleSavedVerse);
  if (verseId === null) {
    return null;
  }
  const key = verseKey(verseId);
  const name = surah(key.surah).nameArabic;

  const share = async () => {
    // The verse travels verbatim with its reference and Tanzil's attribution (its terms require the source).
    const footer = t('quran.shareFooter', { name, n: `${key.surah}:${key.ayah}`, attribution: quranSource().attribution });
    try {
      await Share.share({ message: `${verseText(verseId)}\n\n${footer}` });
    } catch {
      // Sharing is optional; nothing to recover.
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={t('quran.close')} />
      <View style={[styles.sheet, { backgroundColor: colors.surface }]} testID="verse-sheet">
        <View style={styles.between}>
          <View>
            <AppText variant="headlineSm" color={colors.primary}>
              {t('quran.selectedTitle')}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant} testID="verse-sheet-ref">
              {t('quran.verseRef', { name, n: num(key.ayah) })}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('quran.close')}
            onPress={onClose}
            style={[styles.iconButton, { backgroundColor: colors.surfaceContainer }]}
          >
            <Icon name="close" size={20} color={colors.primary} />
          </Pressable>
        </View>
        <View style={styles.sheetActions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => onListen(verseId)}
            style={[styles.sheetAction, { backgroundColor: colors.surfaceContainerLow }]}
            testID="verse-listen"
          >
            <Icon name="play_circle" size={24} color={colors.primary} />
            <AppText variant="labelMd" color={colors.primary}>
              {t('audio.listenAction')}
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => onTafsir(verseId)}
            style={[styles.sheetAction, { backgroundColor: colors.surfaceContainerLow }]}
            testID="verse-tafsir"
          >
            <Icon name="menu_book" size={24} color={colors.primary} />
            <AppText variant="labelMd" color={colors.primary}>
              {t('tafsir.action')}
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => onToast(toggleSaved(verseId) ? t('quran.verseSaved') : t('quran.verseUnsaved'))}
            style={[styles.sheetAction, { backgroundColor: colors.surfaceContainerLow }]}
            testID="verse-save"
          >
            <Icon name="bookmark_add" size={24} filled={saved} color={colors.primary} />
            <AppText variant="labelMd" color={colors.primary}>
              {saved ? t('quran.unsaveVerse') : t('quran.saveVerse')}
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={share}
            style={[styles.sheetAction, { backgroundColor: colors.surfaceContainerLow }]}
            testID="verse-share"
          >
            <Icon name="share" size={24} color={colors.primary} />
            <AppText variant="labelMd" color={colors.primary}>
              {t('quran.share')}
            </AppText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    height: 64,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerSurah: { fontFamily: fonts.sacred, fontSize: 20, lineHeight: 30 },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  shrink: { flexShrink: 1 },
  center: { alignItems: 'center' },
  sacred: { fontFamily: fonts.sacred },
  pageScroll: { padding: spacing.md, paddingBottom: spacing.xl },
  frame: { borderRadius: radii.lg, borderWidth: 1, padding: spacing.md, gap: spacing.md },
  pagePill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radii.full, paddingHorizontal: spacing.sm + 2, paddingVertical: 2 },
  block: { gap: spacing.sm },
  surahHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  verses: { textAlign: 'justify', writingDirection: 'rtl' },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: radii.xl,
    paddingVertical: spacing.sm,
  },
  tool: { alignItems: 'center', gap: 2, minWidth: 72 },
  shadow: {
    shadowColor: 'rgb(23, 60, 50)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 4,
  },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, padding: spacing.margin, gap: spacing.md },
  sheetActions: { flexDirection: 'row', gap: spacing.md },
  sheetAction: { flex: 1, alignItems: 'center', gap: spacing.xs, borderRadius: radii.md, paddingVertical: spacing.md },
  toast: {
    position: 'absolute',
    bottom: 96,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
});
