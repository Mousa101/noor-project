import React from 'react';
import { Image, Share, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { fonts, palette, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { Pressable } from '../../shared/ui/Pressable';
import { emphasisedWird, isDone, todaysWird, wirdItems, wirdPercent } from '../adhkar/adhkarModel';
import { useAdhkar } from '../adhkar/adhkarStore';
import { currentRecordingId, useAudio } from '../audio/audioStore';
import { playSurah } from '../audio/playerController';
import { recording } from '../audio/reciters';
import { quranSource, splitBasmala, surah as surahOf, verseKey } from '../quran/quranData';
import { useQuran } from '../quran/quranStore';
import { dayKey, pagesRead, readingStreak, useReadingLog } from '../quran/readingLog';
import { fetchFeed, type Short } from '../shorts/shortsApi';
import { clock, compactCount } from '../shorts/shortsModel';
import { arabicDigits, formatClock } from './homeModel';
import { verseOfDay } from './verseOfDay';

const num = (n: number) => arabicDigits(String(n));
const MINUTE = 60_000;
/** Chapter of Hisn al-Muslim "الدعاء عند إفطار الصائم". */
const IFTAR_CHAPTER = 68;
const SHORTS = 3;

interface Props {
  /** Today's Maghrib in Ramadan, while it is still ahead; null otherwise. */
  iftar: Date | null;
  timeZone?: string;
  /** The current minute, so this part of the page is not drawn again every second. */
  minute: number;
}

/**
 * The lower half of Home (01): the Quran wird, the verse of the day, the adhkar of this time of day, the iftar card in
 * Ramadan, and a few shorts. Everything but the shorts comes from this phone.
 */
export const HomeSections = React.memo(function Sections({ iftar, timeZone, minute }: Props) {
  return (
    <>
      <WirdCard minute={minute} />
      <VerseCard day={dayKey(minute * MINUTE)} />
      <View style={styles.pair}>
        <AdhkarCard minute={minute} />
        {iftar && <IftarCard at={iftar} timeZone={timeZone} minute={minute} />}
      </View>
      <ShortsRail />
    </>
  );
});

function WirdCard({ minute }: { minute: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const { days, timeMs, wird } = useReadingLog();
  const last = useQuran(s => s.history[0]);
  const page = last?.page ?? 1;
  const bookmarked = useQuran(s => s.bookmarkedPages.includes(page));
  const toggleBookmark = useQuran(s => s.toggleBookmarkPage);

  const now = minute * MINUTE;
  const today = new Set(days[dayKey(now)] ?? []).size;
  const left = Math.max(0, wird - today);
  const percent = Math.min(100, Math.round((today / wird) * 100));
  const streak = readingStreak(days, now);
  const allPages = pagesRead(days);
  const allMs = Object.values(timeMs).reduce((a, b) => a + b, 0);
  // The reader's own pace, once there is enough of it to mean something.
  const minutes = allPages >= 5 && allMs > 0 ? Math.max(1, Math.round(((allMs / allPages) * left) / MINUTE)) : null;

  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceContainerLowest }]} testID="home-wird">
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: colors.secondaryContainer }]}>
          <Icon name="auto_stories" size={24} color={colors.onSecondaryContainer} />
        </View>
        <View style={styles.flex}>
          <AppText variant="headlineSm" color={colors.primary}>
            {t('home.wirdTitle')}
          </AppText>
          <AppText variant="labelMd" color={colors.onSurfaceVariant} testID="home-wird-place">
            {last
              ? t('home.wirdPlace', { surah: surahOf(last.surah).nameArabic, page: num(page), ayah: num(verseKey(last.verseId).ayah) })
              : t('home.wirdStart')}
          </AppText>
        </View>
        <Pressable accessibilityRole="switch" accessibilityLabel={t('home.bookmarkPage')} accessibilityState={{ checked: bookmarked }} onPress={() => toggleBookmark(page)} style={styles.round} testID="home-bookmark">
          <Icon name="bookmark" filled={bookmarked} size={24} color={colors.onTertiaryContainer} />
        </Pressable>
      </View>
      <View style={[styles.progress, { backgroundColor: colors.surfaceContainerLow }]}>
        <View style={styles.between}>
          <AppText variant="labelMd" color={colors.onSurface} testID="home-wird-today">
            {left === 0 ? t('home.wirdDone') : t('home.wirdToday', { n: num(today), total: num(wird) })}
          </AppText>
          <AppText variant="labelMd" color={colors.onSurface}>
            {t('home.percent', { n: num(percent) })}
          </AppText>
        </View>
        <Bar percent={percent} color={colors.onTertiaryContainer} />
      </View>
      <View style={styles.between}>
        <View style={styles.flex}>
          {left > 0 && (
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('home.wirdLeft', { n: num(left) }) + (minutes ? ` • ${t('home.wirdMinutes', { n: num(minutes) })}` : '')}
            </AppText>
          )}
          {streak > 0 && (
            <AppText variant="labelMd" color={colors.secondary}>
              {t('home.wirdStreak', { n: num(streak) })}
            </AppText>
          )}
        </View>
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate('MushafReader', { page, verseId: last?.verseId })} style={[styles.button, { backgroundColor: colors.primaryContainer }]} testID="home-wird-continue">
          <Icon name="play_arrow" size={20} color={palette.light.onPrimary} />
          <AppText variant="labelMd" color={palette.light.onPrimary}>
            {t(last ? 'home.wirdContinue' : 'home.wirdBegin')}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

function VerseCard({ day }: { day: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const recordingId = useAudio(currentRecordingId);
  const reciter = recordingId ? recording(recordingId)?.reciter : undefined;
  const verseId = verseOfDay(day);
  const { surah, ayah } = verseKey(verseId);
  // The source joins the basmala to a surah's first verse; it is not part of the verse (except in al-Fatihah).
  const text = splitBasmala(verseId).rest;
  const reference = t('home.verseRef', { surah: surahOf(surah).nameArabic, ayah: num(ayah) });

  const listen = () => {
    if (recordingId) {
      playSurah(recordingId, surah, ayah).catch(() => undefined);
      navigation.navigate('Player');
    }
  };
  const share = () => Share.share({ message: `${text}\n\n${reference} — ${quranSource().attribution}` }).catch(() => undefined);
  const action = (icon: IconName, label: string, onPress: () => void, testID: string) => (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.action, testID === 'home-verse-listen' && styles.grow, { backgroundColor: colors.surfaceContainerLowest }]} testID={testID}>
      <Icon name={icon} size={18} color={colors.secondary} />
      <AppText variant="labelMd" color={colors.primary} numberOfLines={1} style={styles.shrink}>
        {label}
      </AppText>
    </Pressable>
  );

  return (
    <View style={[styles.card, styles.flat, { backgroundColor: colors.surfaceContainerLow }]} testID="home-verse">
      <View style={styles.between}>
        <View style={styles.rowXs}>
          <Icon name="stars" size={22} color={colors.onTertiaryContainer} />
          <AppText variant="headlineSm" color={colors.primary}>
            {t('home.verseTitle')}
          </AppText>
        </View>
        <AppText variant="labelMd" color={colors.onSurfaceVariant}>
          {reference}
        </AppText>
      </View>
      <AppText variant="quranDisplayMobile" color={colors.primary} align="center" testID="home-verse-text">
        {text}
      </AppText>
      <View style={styles.actions}>
        {reciter && action('play_circle', t('home.listenTo', { name: reciter.nameArabic }), listen, 'home-verse-listen')}
        {action('menu_book', t('home.tafsir'), () => navigation.navigate('Tafsir', { verseId }), 'home-verse-tafsir')}
        <Pressable accessibilityRole="button" accessibilityLabel={t('home.shareVerse')} onPress={share} style={[styles.shareButton, { backgroundColor: colors.surfaceContainerLowest }]} testID="home-verse-share">
          <Icon name="share" size={18} color={colors.secondary} />
        </Pressable>
      </View>
    </View>
  );
}

function AdhkarCard({ minute }: { minute: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const now = new Date(minute * MINUTE);
  const wird = todaysWird(
    useAdhkar(s => s.wird),
    now,
  );
  const which = emphasisedWird(wird, now);
  const items = wirdItems();
  const done = items.filter(i => isDone(i, wird[which])).length;
  const percent = wirdPercent(wird[which]);
  return (
    <View style={[styles.card, styles.half, { backgroundColor: colors.surfaceContainerLowest }]} testID="home-adhkar">
      <View style={styles.between}>
        <View style={[styles.smallIcon, { backgroundColor: colors.secondaryContainer }]}>
          <Icon name={which === 'morning' ? 'wb_twilight' : 'nightlight'} size={20} color={colors.onSecondaryContainer} />
        </View>
        <View style={[styles.pill, { backgroundColor: colors.surfaceContainer }]}>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('home.percent', { n: num(percent) })}
          </AppText>
        </View>
      </View>
      <AppText variant="headlineSm" color={colors.primary}>
        {t(`adhkar.${which}`)}
      </AppText>
      <AppText variant="labelMd" color={colors.onSurfaceVariant} testID="home-adhkar-count">
        {t('home.adhkarCount', { n: num(done), total: num(items.length) })}
      </AppText>
      <Bar percent={percent} color={colors.secondary} />
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('AdhkarReader', { wird: which })} style={[styles.wide, { backgroundColor: colors.surfaceContainerLow }]} testID="home-adhkar-open">
        <AppText variant="labelMd" color={colors.primary}>
          {t(percent === 0 ? 'home.adhkarStart' : percent === 100 ? 'home.adhkarAgain' : 'home.adhkarContinue')}
        </AppText>
        <Icon name="arrow_back" size={16} color={colors.primary} />
      </Pressable>
    </View>
  );
}

function IftarCard({ at, timeZone, minute }: { at: Date; timeZone?: string; minute: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const left = Math.max(0, Math.ceil(at.getTime() / MINUTE - minute));
  const value = `${num(Math.floor(left / 60))}:${arabicDigits(String(left % 60).padStart(2, '0'))}`;
  return (
    <View style={[styles.card, styles.half, { backgroundColor: colors.surfaceContainerLowest }]} testID="home-iftar">
      <View style={[styles.smallIcon, { backgroundColor: colors.surfaceContainer }]}>
        <Icon name="restaurant" size={20} color={colors.onTertiaryContainer} />
      </View>
      <AppText variant="headlineSm" color={colors.primary}>
        {t('home.iftar')}
      </AppText>
      <AppText variant="labelMd" color={colors.onSurfaceVariant}>
        {t('home.iftarAt', { time: formatClock(at, timeZone) })}
      </AppText>
      <AppText variant="bodyLg" color={colors.onTertiaryContainer} style={styles.semiBold} testID="home-iftar-left">
        {t('home.iftarLeft', { value })}
      </AppText>
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('AdhkarChapter', { chapterIds: [IFTAR_CHAPTER] })} style={[styles.wide, { backgroundColor: colors.surfaceContainerLow }]} testID="home-iftar-duas">
        <AppText variant="labelMd" color={colors.primary}>
          {t('home.iftarDuas')}
        </AppText>
      </Pressable>
    </View>
  );
}

/** Shorts need the server; without it (or without shorts) the section is left out. */
function ShortsRail() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const { data } = useQuery({ queryKey: ['shorts', 'home'], queryFn: () => fetchFeed('picks', null), staleTime: 10 * MINUTE });
  const shorts = data?.items.slice(0, SHORTS) ?? [];
  if (shorts.length === 0) {
    return null;
  }
  const row = (short: Short) => (
    <Pressable key={short.id} accessibilityRole="button" accessibilityLabel={short.title} onPress={() => navigation.navigate('ShortsFeed', { shortIds: shorts.slice(shorts.indexOf(short)).map(s => s.id) })} style={[styles.card, styles.short, { backgroundColor: colors.surfaceContainerLowest }]} testID={`home-short-${short.id}`}>
      <View style={[styles.poster, { backgroundColor: palette.light.primaryContainer }]}>
        {short.posterUrl && <Image source={{ uri: short.posterUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />}
        <View style={styles.play}>
          <Icon name="play_arrow" size={20} color={palette.light.primary} />
        </View>
      </View>
      <View style={[styles.flex, styles.shortText]}>
        {short.creator && (
          <AppText variant="labelMd" color={colors.onTertiaryContainer} numberOfLines={1}>
            {short.creator.displayName}
          </AppText>
        )}
        <AppText variant="bodyLg" color={colors.primary} numberOfLines={2} style={styles.semiBold}>
          {short.title}
        </AppText>
        <View style={styles.row}>
          <View style={styles.rowXs}>
            <Icon name="timer" size={14} color={colors.onSurfaceVariant} />
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {clock(short.durationMs / 1000)}
            </AppText>
          </View>
          <View style={styles.rowXs}>
            <Icon name="visibility" size={14} color={colors.onSurfaceVariant} />
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {compactCount(short.viewCount)}
            </AppText>
          </View>
        </View>
      </View>
    </Pressable>
  );
  return (
    <View style={styles.section} testID="home-shorts">
      <View style={styles.between}>
        <View style={styles.rowXs}>
          <Icon name="smart_display" size={22} color={colors.secondary} />
          <AppText variant="headlineSm" color={colors.primary}>
            {t('home.shortsTitle')}
          </AppText>
        </View>
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Main', { screen: 'Shorts' } as never)} hitSlop={10} testID="home-shorts-more">
          <AppText variant="labelMd" color={colors.secondary}>
            {t('home.more')}
          </AppText>
        </Pressable>
      </View>
      {shorts.map(row)}
    </View>
  );
}

function Bar({ percent, color }: { percent: number; color: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.track, { backgroundColor: colors.surfaceContainerHighest }]}>
      <View style={[styles.fill, { width: `${percent}%`, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  semiBold: { fontFamily: fonts.uiSemiBold },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowXs: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  section: { gap: 12 },
  card: { borderRadius: radii.lg, padding: spacing.md, gap: 12, elevation: 1 },
  flat: { elevation: 0 },
  pair: { flexDirection: 'row', gap: 12 },
  half: { flex: 1, gap: spacing.sm },
  icon: { width: 44, height: 44, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  smallIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  round: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pill: { borderRadius: radii.full, paddingHorizontal: 10, paddingVertical: spacing.xs },
  progress: { borderRadius: radii.md, padding: 12, gap: spacing.sm },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', flexDirection: 'row' },
  fill: { height: 8, borderRadius: 4 },
  button: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, borderRadius: radii.full, paddingHorizontal: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.sm },
  grow: { flex: 1 },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: radii.md, paddingHorizontal: 10 },
  shareButton: { width: 44, height: 44, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  wide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: radii.md },
  short: { flexDirection: 'row', alignItems: 'center', padding: 10 },
  shortText: { gap: spacing.xs },
  poster: { width: 112, height: 80, borderRadius: radii.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  play: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255, 255, 255, 0.85)', alignItems: 'center', justifyContent: 'center' },
});
