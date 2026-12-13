import React, { useEffect, useRef, useState } from 'react';
import { Image, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import Video, { type VideoRef } from 'react-native-video';
import { palette, radii, spacing } from '../../app/theme/tokens';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { Pressable } from '../../shared/ui/Pressable';
import { arabicDigits } from '../home/homeModel';
import { hizbOf, pageOf, quranSource, splitBasmala, surah, verseKey, verseText } from '../quran/quranData';
import { useQuran } from '../quran/quranStore';
import { cachedBooks, fetchTafsir, splitNotes } from '../tafsir/tafsirApi';
import { useTafsirPrefs } from '../tafsir/tafsirStore';
import { type Short, fetchPlayback, recordView } from './shortsApi';
import { clock, timelineRatio } from './shortsModel';
import { useToast } from './useToast';

const num = (n: number) => arabicDigits(String(n));
const c = palette.light;
/** A view counts after this much playback (or at the end of a shorter clip). */
const VIEW_SECONDS = 3;

/** "سورة البقرة • الآية ١٨٦", or a range within or across surahs. */
function useVerseReference(from: number, to: number) {
  const { t } = useTranslation();
  const a = verseKey(from);
  const b = verseKey(to);
  const name = surah(a.surah).nameArabic;
  if (from === to) {
    return t('shorts.verse', { name, n: num(a.ayah) });
  }
  return a.surah === b.surah
    ? t('shorts.verses', { name, from: num(a.ayah), to: num(b.ayah) })
    : t('shorts.versesAcross', { name, from: num(a.ayah), name2: surah(b.surah).nameArabic, to: num(b.ayah) });
}

interface PageProps {
  short: Short;
  height: number;
  top: number;
  bottom: number;
  /** On screen now: only this page has a player. */
  active: boolean;
  /** The feed itself is the visible screen. */
  focused: boolean;
  repeat: boolean;
  onToggleRepeat: () => void;
  /** Moves to the next short; absent on the last one. */
  onNext?: () => void;
}

/**
 * One short of the feed (17). The verse text is the app's own Quran data for the short's verse range, and the tafsir
 * line is from the reader's chosen book (screen 09): neither is ever text sent with the short.
 */
export function ShortPage({ short, height, top, bottom, active, focused, repeat, onToggleRepeat, onNext }: PageProps) {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const reference = useVerseReference(short.fromVerseId, short.toVerseId);
  const video = useRef<VideoRef>(null);
  const retried = useRef(false);
  const [paused, setPaused] = useState(false);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(short.durationMs / 1000);
  const [barWidth, setBarWidth] = useState(0);
  const [toast, showToast] = useToast(1200);

  const verses = Array.from({ length: short.toVerseId - short.fromVerseId + 1 }, (_, i) => short.fromVerseId + i);
  const page = pageOf(short.fromVerseId);
  const saved = useQuran(s => verses.every(v => s.savedVerses.includes(v)));

  // Links expire after a few minutes, so an old one is never reused. While it plays it is not refreshed either:
  // a new link would restart the video.
  const playback = useQuery({
    queryKey: ['shorts', 'playback', short.id],
    queryFn: () => fetchPlayback(short.id),
    enabled: active,
    staleTime: 4 * 60_000,
    gcTime: 0,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  useEffect(() => {
    if (!active) {
      setPaused(false);
      setEnded(false);
      setFailed(false);
      setPosition(0);
      retried.current = false;
    }
  }, [active]);

  const sourceId = useTafsirPrefs(s => s.sourceId);
  const tafsir = useQuery({
    queryKey: ['tafsir', sourceId, short.fromVerseId],
    queryFn: () => fetchTafsir(sourceId, short.fromVerseId),
    enabled: active,
    retry: 1,
    staleTime: Infinity,
  });
  const book = cachedBooks().find(b => b.id === sourceId);
  const commentary =
    tafsir.data?.kind === 'entry'
      ? splitNotes(tafsir.data.entry.text)
          .filter(p => !p.note)
          .map(p => p.text)
          .join('')
          .trim()
      : '';

  const onError = () => {
    // Most often an expired link: ask for a new one once, then offer a retry.
    if (retried.current) {
      setFailed(true);
      return;
    }
    retried.current = true;
    playback.refetch();
  };

  const retry = () => {
    retried.current = false;
    setFailed(false);
    playback.refetch();
  };

  const toggle = () => {
    if (ended) {
      video.current?.seek(0);
      setEnded(false);
      setPaused(false);
    } else {
      setPaused(p => !p);
    }
  };

  const seekTo = (seconds: number) => {
    const to = Math.min(duration, Math.max(0, seconds));
    video.current?.seek(to);
    setPosition(to);
    setEnded(false);
  };

  const onEnd = () => {
    recordView(short.id);
    if (!repeat) {
      setEnded(true);
      onNext?.();
    }
  };

  const save = () => {
    const { savedVerses, toggleSavedVerse } = useQuran.getState();
    verses.filter(v => savedVerses.includes(v) === saved).forEach(v => toggleSavedVerse(v));
    if (!saved) {
      showToast(t('shorts.dhikr'));
    }
  };

  const share = async () => {
    try {
      await Share.share({ message: `${verses.map(verseText).join('\n')}\n\n${reference} — ${quranSource().attribution}` });
    } catch {
      // Optional; nothing to recover.
    }
  };

  const broken = active && (failed || playback.isError);
  const stopped = paused || ended;

  return (
    <View style={[styles.page, { height }]} testID={`short-${short.id}`}>
      {short.posterUrl && <Image source={{ uri: short.posterUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />}
      {active && playback.data && !failed && (
        <Video
          ref={video}
          source={{ uri: playback.data, type: 'm3u8' }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          paused={!focused || stopped}
          repeat={repeat}
          progressUpdateInterval={250}
          onLoad={d => d.duration > 0 && setDuration(d.duration)}
          onProgress={p => {
            setPosition(p.currentTime);
            if (p.currentTime >= VIEW_SECONDS) {
              recordView(short.id);
            }
          }}
          onEnd={onEnd}
          onError={onError}
          testID={`video-${short.id}`}
        />
      )}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="scrim" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.primary} stopOpacity={0.8} />
              <Stop offset="0.25" stopColor={c.primary} stopOpacity={0.2} />
              <Stop offset="0.5" stopColor={c.primary} stopOpacity={0.65} />
              <Stop offset="1" stopColor={c.primary} stopOpacity={0.97} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#scrim)" />
        </Svg>
      </View>

      {/* Touching the picture pauses and resumes. */}
      <Pressable accessibilityRole="button" accessibilityLabel={stopped ? t('shorts.playA11y') : t('shorts.pauseA11y')} onPress={toggle} style={StyleSheet.absoluteFill} testID={`toggle-${short.id}`} />

      <View style={[styles.overlay, { paddingTop: top, paddingBottom: bottom + spacing.md }]} pointerEvents="box-none">
        <View style={styles.verseBadge} pointerEvents="none">
          <Icon name="menu_book" size={18} color={c.tertiaryFixed} />
          <AppText variant="labelMd" color={c.onPrimary} style={styles.shrink} testID={`reference-${short.id}`}>
            {t('shorts.reference', { verse: reference, hizb: num(hizbOf(short.fromVerseId)), page: num(page) })}
          </AppText>
        </View>

        <View style={styles.middle} pointerEvents="box-none">
          {broken && (
            <Pressable accessibilityRole="button" onPress={retry} style={styles.message} testID={`video-retry-${short.id}`}>
              <Icon name="cloud_off" size={24} color={c.tertiaryFixed} />
              <AppText variant="bodyMd" color={c.onPrimary} align="center">
                {t('shorts.videoFailed')}
              </AppText>
            </Pressable>
          )}
          {!broken && active && stopped && (
            <View style={styles.playMark} pointerEvents="none">
              <Icon name="play_arrow" size={40} filled color={c.onPrimary} />
            </View>
          )}
        </View>

        <View style={styles.columns} pointerEvents="box-none">
          <View style={styles.details} pointerEvents="box-none">
            <View style={styles.creatorRow} pointerEvents="box-none">
              {short.creator && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => navigation.navigate('Pending', { title: short.creator!.displayName, phase: 5, designRef: '18-creator-profile' })}
                  style={styles.creator}
                  testID={`creator-${short.id}`}>
                  <View style={styles.avatar}>
                    <Icon name="person" size={20} color={c.tertiaryFixed} />
                  </View>
                  <View style={styles.shrink}>
                    <View style={styles.nameRow}>
                      <AppText variant="headlineSm" color={c.onPrimary} style={[styles.creatorName, styles.shrink]} numberOfLines={1}>
                        {short.creator.displayName}
                      </AppText>
                      {short.creator.isVerified && <Icon name="verified" size={15} filled color={c.secondaryContainer} accessibilityLabel={t('shorts.verifiedA11y')} />}
                    </View>
                    {short.creator.headline && (
                      <AppText variant="labelMd" color={c.onPrimaryContainer} numberOfLines={1}>
                        {short.creator.headline}
                      </AppText>
                    )}
                  </View>
                </Pressable>
              )}
              {short.reciterName && (
                <View style={[styles.reciter, styles.glass]}>
                  <Icon name="graphic_eq" size={15} color={c.tertiaryFixed} />
                  <AppText variant="labelMd" color={c.onPrimary} style={styles.shrink} numberOfLines={1}>
                    {short.riwayah ? `${short.reciterName} (${short.riwayah})` : short.reciterName}
                  </AppText>
                </View>
              )}
            </View>

            {/* A long range scrolls inside the card instead of being cut. */}
            <View style={[styles.verseCard, { maxHeight: height * 0.34 }]}>
              <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false} contentContainerStyle={styles.verseContent}>
                <AppText variant="quranDisplayMobile" color={c.onPrimary} style={styles.verseText} testID={`verse-${short.id}`}>
                  {verses.map((v, i) => {
                    // As in the Mushaf, a surah's basmala stands on its own line (layout only; the text is unchanged).
                    const { basmala, rest } = splitBasmala(v);
                    return (
                      <React.Fragment key={v}>
                        {basmala && `${i > 0 ? '\n' : ''}${basmala}\n`}
                        {rest}
                        <AppText variant="quranDisplayMobile" color={c.tertiaryFixed} style={styles.verseText}>
                          {`\u00a0۝${num(verseKey(v).ayah)} `}
                        </AppText>
                      </React.Fragment>
                    );
                  })}
                </AppText>
              </ScrollView>
            </View>

            {commentary !== '' && book && (
              <View style={styles.tafsirCard} testID={`tafsir-${short.id}`}>
                <Icon name="lightbulb" size={18} color={c.tertiaryFixed} />
                <View style={styles.flex}>
                  <AppText variant="labelMd" color={c.tertiaryFixed} numberOfLines={1}>
                    {t('shorts.tafsirFrom', { author: book.author })}
                  </AppText>
                  <AppText variant="labelMd" color={c.surfaceContainerHighest} numberOfLines={2} style={styles.tafsirText}>
                    {commentary}
                  </AppText>
                </View>
              </View>
            )}

            <View style={styles.actions}>
              <Pressable accessibilityRole="button" onPress={() => navigation.navigate('MushafReader', { page, verseId: short.fromVerseId })} style={[styles.action, styles.actionSolid]} testID={`mushaf-${short.id}`}>
                <Icon name="menu_book" size={18} color={c.tertiaryFixed} />
                <AppText variant="labelMd" color={c.onPrimary} align="center" style={[styles.actionText, styles.shrink]} numberOfLines={2}>
                  {t('shorts.readInMushaf', { n: num(page) })}
                </AppText>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Tafsir', { verseId: short.fromVerseId })} style={[styles.action, styles.actionGlass]} testID={`open-tafsir-${short.id}`}>
                <Icon name="auto_stories" size={18} color={c.tertiaryFixed} />
                <AppText variant="labelMd" color={c.onPrimary} align="center" style={[styles.actionText, styles.shrink]} numberOfLines={1}>
                  {t('shorts.tafsirAction')}
                </AppText>
              </Pressable>
            </View>
          </View>

          <View style={styles.rail} pointerEvents="box-none">
            <RailButton icon="bookmark" label={t('shorts.saveVerse')} selected={saved} onPress={save} testID={`save-${short.id}`} />
            <RailButton icon="share" label={t('shorts.share')} onPress={share} testID={`share-${short.id}`} />
            <RailButton icon="repeat" label={t('shorts.repeat')} selected={repeat} onPress={onToggleRepeat} testID={`repeat-${short.id}`} />
            <View style={styles.emblem} pointerEvents="none">
              <Icon name="graphic_eq" size={18} color={c.tertiaryFixed} />
            </View>
          </View>
        </View>

        <View style={styles.timeline}>
          <View
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={t('shorts.timelineA11y')}
            accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(position) }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={e => seekTo(position + (e.nativeEvent.actionName === 'increment' ? 5 : -5))}
            onLayout={e => setBarWidth(e.nativeEvent.layout.width)}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderRelease={e => seekTo(timelineRatio(e.nativeEvent.locationX, barWidth) * duration)}
            style={styles.barTouch}
            testID={`timeline-${short.id}`}>
            <View style={styles.bar} pointerEvents="none">
              <View style={[styles.barFill, { width: `${duration > 0 ? Math.min(100, (position / duration) * 100) : 0}%` }]} />
            </View>
          </View>
          <View style={styles.times}>
            <AppText variant="labelMd" color={c.tertiaryFixedDim} testID={`position-${short.id}`}>
              {t('shorts.position', { time: clock(position) })}
            </AppText>
            <AppText variant="labelMd" color={c.onPrimaryContainer}>
              {clock(duration)}
            </AppText>
          </View>
        </View>
      </View>

      {toast && (
        <View style={styles.dhikr} pointerEvents="none" testID="feed-toast">
          <Icon name="favorite" size={36} filled color={c.tertiaryFixed} />
          <AppText variant="headlineSm" color={c.onPrimary}>
            {toast}
          </AppText>
        </View>
      )}
    </View>
  );
}

function RailButton({ icon, label, selected = false, onPress, testID }: { icon: IconName; label: string; selected?: boolean; onPress: () => void; testID: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={styles.railButton} testID={testID}>
      <View style={[styles.railCircle, styles.glass]}>
        <Icon name={icon} size={20} filled={selected} color={selected ? c.tertiaryFixed : c.onPrimary} />
      </View>
      <AppText variant="labelMd" color={c.surfaceContainerHighest} align="center" numberOfLines={1} style={styles.railLabel}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  glass: { backgroundColor: 'rgba(255, 255, 255, 0.15)' },
  page: { overflow: 'hidden', backgroundColor: c.primary },
  overlay: { flex: 1, paddingHorizontal: spacing.margin },
  verseBadge: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: radii.full, borderWidth: 1, borderColor: 'rgba(193, 200, 196, 0.2)', paddingHorizontal: spacing.md, paddingVertical: 6, backgroundColor: 'rgba(23, 60, 50, 0.8)' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  playMark: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(23, 60, 50, 0.7)' },
  message: { alignItems: 'center', gap: spacing.sm, borderRadius: radii.lg, padding: spacing.md, backgroundColor: 'rgba(23, 60, 50, 0.9)' },
  columns: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  details: { flex: 1, gap: spacing.sm },
  creatorRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  creator: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  avatar: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(254, 223, 155, 0.3)', alignItems: 'center', justifyContent: 'center', backgroundColor: c.primaryContainer },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  creatorName: { fontSize: 16, lineHeight: 24 },
  reciter: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radii.full, paddingHorizontal: 10, paddingVertical: spacing.xs, flexShrink: 1 },
  verseCard: { borderRadius: radii.lg, borderWidth: 1, borderColor: 'rgba(193, 200, 196, 0.15)', backgroundColor: 'rgba(23, 60, 50, 0.7)' },
  verseContent: { padding: spacing.md },
  verseText: { fontSize: 24, lineHeight: 54, writingDirection: 'rtl' },
  tafsirCard: { flexDirection: 'row', gap: spacing.xs, borderRadius: radii.md, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.1)', padding: spacing.sm, backgroundColor: 'rgba(255, 255, 255, 0.1)' },
  tafsirText: { fontSize: 13, lineHeight: 21 },
  actions: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.xs },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radii.full, paddingHorizontal: 10, minHeight: 48 },
  actionSolid: { flex: 1.3, backgroundColor: c.secondary },
  actionGlass: { borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.2)', backgroundColor: 'rgba(255, 255, 255, 0.2)' },
  actionText: { fontSize: 13, lineHeight: 19 },
  rail: { width: 56, alignItems: 'center', gap: spacing.md },
  railButton: { alignItems: 'center', gap: spacing.xs },
  railCircle: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.15)', alignItems: 'center', justifyContent: 'center' },
  railLabel: { fontSize: 11, width: 64 },
  emblem: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(254, 223, 155, 0.3)', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(23, 60, 50, 0.9)' },
  timeline: { paddingTop: spacing.sm },
  barTouch: { height: 24, justifyContent: 'center' },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden', flexDirection: 'row', backgroundColor: 'rgba(255, 255, 255, 0.2)' },
  barFill: { height: 6, borderRadius: 3, backgroundColor: c.tertiaryFixed },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  dhikr: { position: 'absolute', top: '42%', alignSelf: 'center', alignItems: 'center', gap: spacing.xs, borderRadius: radii.lg, padding: spacing.md, backgroundColor: 'rgba(23, 60, 50, 0.9)' },
});
