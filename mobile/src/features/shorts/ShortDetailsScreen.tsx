import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, Share, StyleSheet, View } from 'react-native';
import { type RouteProp, StackActions, useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useActiveTrack, useIsPlaying } from 'react-native-track-player';
import { useTranslation } from 'react-i18next';
import type { RootStackParamList } from '../../app/navigation/types';
import { palette, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import NativeNoorClipboard from '../../native/NativeNoorClipboard';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { Pressable } from '../../shared/ui/Pressable';
import { currentRecordingId, useAudio } from '../audio/audioStore';
import { playDrill, togglePlay } from '../audio/playerController';
import { useSession } from '../auth/sessionStore';
import { arabicDigits } from '../home/homeModel';
import { hizbOf, juzOf, pageOf, quranSource, splitBasmala, surah, verseKey, verseText } from '../quran/quranData';
import { daysAgo } from '../quran/quranStore';
import { ShortPlayer } from './ShortPlayer';
import { type Short, fetchRelated, fetchShort, setFollowing } from './shortsApi';
import { clock, compactCount } from './shortsModel';
import { useShorts } from './shortsStore';
import { useToast } from './useToast';
import { useCommentary, useVerseReference, verseIds } from './verses';

const num = (n: number) => arabicDigits(String(n));
const COPIED_MS = 2000;

/**
 * Screen 16, short details (design/mobile/screens/16-short-details): the player, the verse with listen / copy / Mushaf,
 * commentary from the reader's chosen book, the creator with follow, the reciter, and related shorts.
 * Hidden (UI_MAPPING §5.5): the verse-sync pill (D-29), "432Hz", "هداية الآية ونفحاتها" (no licensed source), the word
 * "المعتمد" with its badge (pending the scholarly review, R-01) and the recitation style.
 */
export function ShortDetailsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const { shortId } = useRoute<RouteProp<RootStackParamList, 'ShortDetails'>>().params;
  const short = useQuery({ queryKey: ['shorts', 'detail', shortId], queryFn: () => fetchShort(shortId) });
  const gone = short.error?.message === 'shorts.not_found';

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top', 'bottom']} testID="short-details">
      <View style={styles.header}>
        <View style={[styles.row, styles.shrink]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => navigation.goBack()} style={styles.iconButton} testID="header-back">
            <Icon name="arrow_forward" size={24} color={colors.onSurface} />
          </Pressable>
          <AppText variant="headlineSm" color={colors.primary} numberOfLines={1} style={styles.shrink}>
            {t('shorts.detailsTitle')}
          </AppText>
        </View>
        {short.data && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('shorts.reportA11y')}
            onPress={() => navigation.navigate('Pending', { title: t('shorts.reportA11y'), phase: 5, designRef: '22-content-report' })}
            style={styles.iconButton}
            testID="details-more">
            <Icon name="more_vert" size={22} color={colors.onSurfaceVariant} />
          </Pressable>
        )}
      </View>
      {short.data ? (
        <Details short={short.data} />
      ) : short.isPending ? (
        <View style={styles.state} testID="details-loading">
          <ActivityIndicator color={colors.secondary} />
        </View>
      ) : (
        <View style={styles.state} testID="details-failed">
          <Icon name={gone ? 'video_library' : 'cloud_off'} size={32} color={colors.outlineVariant} />
          <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
            {gone ? t('shorts.gone') : t('shorts.offline')}
          </AppText>
          {!gone && (
            <Pressable accessibilityRole="button" onPress={() => short.refetch()} style={[styles.pill, { backgroundColor: colors.primary }]} testID="details-retry">
              <AppText variant="bodyMd" color={colors.onPrimary}>
                {t('shorts.retry')}
              </AppText>
            </Pressable>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

function Details({ short }: { short: Short }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const focused = useIsFocused();
  const reference = useVerseReference(short.fromVerseId, short.toVerseId);
  const commentary = useCommentary(short.fromVerseId, true);
  const related = useQuery({ queryKey: ['shorts', 'related', short.id], queryFn: () => fetchRelated(short.id) });
  const [playing, setPlaying] = useState(false);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [toast, showToast] = useToast();
  const saved = useShorts(s => s.savedShorts.includes(short.id));
  const toggleSaved = useShorts(s => s.toggleSavedShort);
  const track = useActiveTrack();
  const { playing: audioPlaying } = useIsPlaying();

  const verses = verseIds(short.fromVerseId, short.toVerseId);
  const first = verseKey(short.fromVerseId);
  const last = verseKey(short.toVerseId);
  const trackVerse = Number(track?.id);
  const reciting = audioPlaying === true && trackVerse >= short.fromVerseId && trackVerse <= short.toVerseId;

  useEffect(() => {
    if (!focused) {
      setPlaying(false);
    }
  }, [focused]);
  useEffect(
    () => () => {
      if (copiedTimer.current) {
        clearTimeout(copiedTimer.current);
      }
    },
    [],
  );

  const play = (on: boolean) => {
    if (on) {
      // The short and a recitation never sound together.
      togglePlay(true).catch(() => undefined);
    }
    setPlaying(on);
  };

  const listen = () => {
    if (reciting) {
      togglePlay(true).catch(() => undefined);
      return;
    }
    const recordingId = currentRecordingId(useAudio.getState());
    if (!recordingId) {
      navigation.navigate('Reciters');
      return;
    }
    setPlaying(false);
    // One pass over the verses, then it stops. A range that crosses into another surah stops at the surah's end.
    const to = last.surah === first.surah ? last.ayah : surah(first.surah).ayahCount;
    playDrill(recordingId, first.surah, first.ayah, to, 1).catch(() => showToast(t('shorts.listenFailed')));
  };

  const verseMessage = `${verses.map(verseText).join('\n')}\n\n${reference} — ${quranSource().attribution}`;

  const copy = () => {
    try {
      NativeNoorClipboard?.copy(reference, verseMessage);
    } catch {
      return;
    }
    setCopied(true);
    if (copiedTimer.current) {
      clearTimeout(copiedTimer.current);
    }
    copiedTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
  };

  const share = async () => {
    try {
      await Share.share({ message: `${short.title}\n\n${verseMessage}` });
    } catch {
      // Optional; nothing to recover.
    }
  };

  const days = daysAgo(Date.parse(short.publishedAt));
  const age = days === 0 ? t('quran.today') : days === 1 ? t('quran.yesterday') : days === 2 ? t('quran.twoDaysAgo') : t(days <= 10 ? 'quran.daysAgo' : 'quran.longAgo', { n: num(days) });

  const tool = (icon: IconName, label: string, onPress: () => void, testID: string, active = false) => (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.tool, { backgroundColor: active ? colors.secondaryContainer : colors.surfaceCard }]} testID={testID}>
      <Icon name={icon} size={20} color={active ? colors.onSecondaryContainer : colors.primary} />
      <AppText variant="labelMd" align="center" color={active ? colors.onSecondaryContainer : colors.onSurfaceVariant}>
        {label}
      </AppText>
    </Pressable>
  );

  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.card, styles.clip, { backgroundColor: colors.surfaceCard }]}>
          <ShortPlayer short={short} playing={playing && focused} onPlaying={play} />
          <View style={styles.info}>
            <View style={styles.rowXs}>
              <Icon name="auto_awesome" size={16} filled color={colors.secondary} />
              <AppText variant="labelMd" color={colors.secondary}>
                {t('shorts.kind')}
              </AppText>
            </View>
            <AppText variant="headlineSm" color={colors.primary} testID="details-title">
              {short.title}
            </AppText>
            <View style={styles.row}>
              <View style={styles.rowXs}>
                <Icon name="visibility" size={15} color={colors.onSurfaceVariant} />
                <AppText variant="labelMd" color={colors.onSurfaceVariant} testID="details-views">
                  {t('shorts.views', { n: compactCount(short.viewCount) })}
                </AppText>
              </View>
              <View style={styles.rowXs}>
                <Icon name="schedule" size={15} color={colors.onSurfaceVariant} />
                <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                  {age}
                </AppText>
              </View>
            </View>
          </View>
        </View>

        <View style={[styles.card, styles.padded, { backgroundColor: colors.surfaceContainerLow }]}>
          <View style={styles.between}>
            <View style={[styles.reference, styles.shrink, { backgroundColor: colors.surfaceContainerHighest }]}>
              <Icon name="menu_book" size={16} color={colors.primary} />
              <AppText variant="labelMd" color={colors.primary} style={styles.shrink} testID="details-reference">
                {reference}
              </AppText>
            </View>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('shorts.division', { juz: num(juzOf(short.fromVerseId)), hizb: num(hizbOf(short.fromVerseId)) })}
            </AppText>
          </View>
          <AppText variant="quranDisplayMobile" color={colors.onSurface} align="center" style={styles.verse} testID="details-verse">
            {verses.map((v, i) => {
              const { basmala, rest } = splitBasmala(v);
              return (
                <React.Fragment key={v}>
                  {basmala && `${i > 0 ? '\n' : ''}${basmala}\n`}
                  {rest}
                  <AppText variant="quranDisplayMobile" color={colors.onTertiaryContainer}>
                    {` ۝${num(verseKey(v).ayah)} `}
                  </AppText>
                </React.Fragment>
              );
            })}
          </AppText>
          <View style={styles.tools}>
            {tool(reciting ? 'pause' : 'headphones', reciting ? t('shorts.stopListening') : t('shorts.listen'), listen, 'details-listen', reciting)}
            {tool(copied ? 'check' : 'content_copy', copied ? t('shorts.copied') : t('shorts.copy'), copy, 'details-copy', copied)}
            {tool('open_in_new', t('shorts.inMushaf'), () => navigation.navigate('MushafReader', { page: pageOf(short.fromVerseId), verseId: short.fromVerseId }), 'details-mushaf')}
          </View>
        </View>

        {commentary && (
          <View style={[styles.card, styles.padded, { backgroundColor: colors.surfaceCard }]} testID="details-tafsir">
            <View style={styles.rowXs}>
              <Icon name="auto_stories" size={22} color={colors.secondary} />
              <AppText variant="headlineSm" color={colors.primary}>
                {t('shorts.tafsirTitle')}
              </AppText>
            </View>
            <View style={[styles.author, { backgroundColor: colors.secondaryContainer }]}>
              <AppText variant="labelMd" color={colors.onSecondaryContainer}>
                {commentary.author}
              </AppText>
            </View>
            <AppText variant="bodyMd" color={colors.onSurface} numberOfLines={8} style={styles.commentary}>
              {commentary.text}
            </AppText>
            <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Tafsir', { verseId: short.fromVerseId })} style={styles.more} testID="details-full-tafsir">
              <AppText variant="labelMd" color={colors.secondary}>
                {t('shorts.fullTafsir')}
              </AppText>
              <Icon name="chevron_left" size={18} color={colors.secondary} />
            </Pressable>
          </View>
        )}

        {short.creator && <CreatorCard short={short} onFailed={() => showToast(t('shorts.followFailed'))} />}

        {short.reciterName && (
          <View style={[styles.card, styles.person, { backgroundColor: colors.surfaceCard }]}>
            <View style={[styles.reciterIcon, { backgroundColor: colors.secondaryContainer }]}>
              <Icon name="record_voice_over" size={22} color={colors.onSecondaryContainer} />
            </View>
            <View style={styles.flex}>
              <AppText variant="bodyLg" color={colors.primary} numberOfLines={1}>
                {short.reciterName}
              </AppText>
              {short.riwayah && (
                <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1}>
                  {short.riwayah}
                </AppText>
              )}
            </View>
          </View>
        )}

        {(related.data?.length ?? 0) > 0 && (
          <View style={styles.gapSm} testID="details-related">
            <AppText variant="headlineSm" color={colors.primary}>
              {t('shorts.related')}
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.relatedRow}>
              {related.data!.map(r => (
                <Pressable key={r.id} accessibilityRole="button" onPress={() => navigation.dispatch(StackActions.push('ShortDetails', { shortId: r.id }))} style={[styles.related, { backgroundColor: colors.surfaceCard }]} testID={`related-${r.id}`}>
                  <View style={[styles.thumb, { backgroundColor: colors.surfaceContainer }]}>
                    {r.posterUrl && <Image source={{ uri: r.posterUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />}
                    <View style={styles.length}>
                      <AppText variant="labelMd" color={palette.light.onPrimary} style={styles.lengthText}>
                        {clock(r.durationMs / 1000)}
                      </AppText>
                    </View>
                  </View>
                  <View style={styles.relatedText}>
                    <AppText variant="bodyMd" color={colors.primary} numberOfLines={2}>
                      {r.title}
                    </AppText>
                    <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1}>
                      {t('shorts.relatedMeta', { name: surah(verseKey(r.fromVerseId).surah).nameArabic, n: compactCount(r.viewCount) })}
                    </AppText>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}
      </ScrollView>

      <View style={[styles.bar, { backgroundColor: colors.surfaceCard }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('shorts.saveShortA11y')}
          accessibilityState={{ selected: saved }}
          onPress={() => showToast(toggleSaved(short.id) ? t('shorts.shortSaved') : t('shorts.shortUnsaved'))}
          style={[styles.save, { backgroundColor: saved ? colors.secondaryContainer : colors.surfaceContainer }]}
          testID="details-save">
          <Icon name={saved ? 'bookmark' : 'bookmark_border'} size={24} filled={saved} color={saved ? colors.onSecondaryContainer : colors.onSurface} />
        </Pressable>
        <Pressable accessibilityRole="button" onPress={share} style={[styles.share, { backgroundColor: colors.primary }]} testID="details-share">
          <Icon name="share" size={20} color={colors.onPrimary} />
          <AppText variant="headlineSm" color={colors.onPrimary} numberOfLines={1} style={styles.shrink}>
            {t('shorts.shareBoth')}
          </AppText>
        </Pressable>
      </View>

      {toast && (
        <View style={[styles.toast, { backgroundColor: colors.primary }]} testID="details-toast">
          <AppText variant="labelMd" color={colors.onPrimary}>
            {toast}
          </AppText>
        </View>
      )}
    </>
  );
}

/** The creator, with follow for registered users; guests are taken to sign-in (31). */
function CreatorCard({ short, onFailed }: { short: Short; onFailed: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const client = useQueryClient();
  const registered = useSession(s => s.status === 'registered');
  const creator = short.creator!;
  const follow = useMutation({
    mutationFn: (on: boolean) => setFollowing(creator.id, on),
    onSuccess: on => {
      client.setQueryData<Short>(['shorts', 'detail', short.id], old => old && { ...old, creator: { ...creator, isFollowing: on } });
      client.invalidateQueries({ queryKey: ['shorts', 'feed', 'following'] });
      // The same creator's other shorts, when opened again.
      client.invalidateQueries({ queryKey: ['shorts', 'detail'], refetchType: 'none' });
    },
    onError: onFailed,
  });
  const following = registered && creator.isFollowing;

  return (
    <View style={[styles.card, styles.person, { backgroundColor: colors.surfaceCard }]}>
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Pending', { title: creator.displayName, phase: 5, designRef: '18-creator-profile' })} style={styles.creator} testID="details-creator">
        <View style={[styles.avatar, { backgroundColor: colors.surfaceContainer }]}>
          <Icon name="person" size={26} color={colors.secondary} />
        </View>
        <View style={styles.flex}>
          <View style={styles.rowXs}>
            <AppText variant="headlineSm" color={colors.primary} numberOfLines={1} style={styles.shrink}>
              {creator.displayName}
            </AppText>
            {creator.isVerified && <Icon name="verified" size={16} filled color={colors.secondary} accessibilityLabel={t('shorts.verifiedA11y')} />}
          </View>
          {creator.headline && (
            <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1}>
              {creator.headline}
            </AppText>
          )}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: following, busy: follow.isPending }}
        disabled={follow.isPending}
        onPress={() => (registered ? follow.mutate(!creator.isFollowing) : navigation.navigate('Auth'))}
        hitSlop={6}
        style={[styles.follow, { backgroundColor: following ? colors.secondaryContainer : colors.primary }]}
        testID="details-follow">
        <AppText variant="labelMd" color={following ? colors.onSecondaryContainer : colors.onPrimary}>
          {following ? t('shorts.following') : t('shorts.follow')}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  header: { height: 64, paddingHorizontal: spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: spacing.margin, paddingBottom: spacing.lg, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowXs: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  gapSm: { gap: spacing.sm },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.xl },
  pill: { borderRadius: radii.full, paddingHorizontal: spacing.lg, height: 44, justifyContent: 'center' },
  card: { borderRadius: radii.md, shadowColor: 'rgb(23, 60, 50)', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 1 },
  clip: { overflow: 'hidden' },
  padded: { padding: spacing.md, gap: spacing.sm },
  info: { padding: spacing.md, gap: spacing.xs },
  reference: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: radii.full, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  verse: { writingDirection: 'rtl', marginVertical: spacing.sm },
  tools: { flexDirection: 'row', gap: spacing.xs },
  tool: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, borderRadius: radii.default, paddingVertical: spacing.sm, paddingHorizontal: spacing.xs, minHeight: 60 },
  author: { alignSelf: 'flex-start', borderRadius: radii.full, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  commentary: { lineHeight: 26, writingDirection: 'rtl' },
  more: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: 36 },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  creator: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  reciterIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  follow: { borderRadius: radii.full, paddingHorizontal: spacing.md, minHeight: 32, justifyContent: 'center' },
  bleed: { marginHorizontal: -spacing.margin },
  relatedRow: { gap: spacing.sm, paddingHorizontal: spacing.margin, paddingBottom: spacing.xs },
  related: { width: 176, borderRadius: radii.md, overflow: 'hidden', elevation: 1 },
  thumb: { height: 112 },
  length: { position: 'absolute', bottom: 6, start: 6, borderRadius: radii.sm, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: 'rgba(0, 38, 29, 0.8)' },
  lengthText: { fontSize: 11 },
  relatedText: { padding: spacing.sm, gap: spacing.xs },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginHorizontal: spacing.margin, marginBottom: spacing.sm, padding: spacing.sm, borderRadius: radii.full, elevation: 6 },
  save: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  share: { flex: 1, height: 48, borderRadius: radii.full, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.md },
  toast: { position: 'absolute', bottom: 96, alignSelf: 'center', borderRadius: radii.full, paddingHorizontal: spacing.md, paddingVertical: 10 },
});
