import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { fonts, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import { arabicDigits } from '../home/homeModel';
import { surah, verseKey } from '../quran/quranData';
import { type ListenEntry, currentRecordingId, useAudio } from './audioStore';
import { playSurah } from './playerController';
import { RECITERS, type Reciter, isAvailable, recording as findRecording } from './reciters';

type Filter = 'all' | 'classical' | 'contemporary' | 'favourites';
const num = (n: number) => arabicDigits(String(n));

/**
 * Screen 07, reciters library (design/mobile/screens/07-reciters-library): search, the category chips of the
 * brief (classical / contemporary) plus favourites, recently listened (continue from the last ayah), and the
 * reciter cards with their recordings (Murattal / Mujawwad / Muallim), favourite and "١١٤ سورة كاملة".
 * Choosing a reciter opens the Quran tab in "الاستماع" mode to pick a surah (04). Hidden (UI_MAPPING §5.5):
 * voice search, "أئمة الحرمين" (no verified data), photos and biographies (no licensed source), downloads.
 */
export function RecitersScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const favourites = useAudio(s => s.favouriteReciters);
  const history = useAudio(s => s.history);

  const list = useMemo(() => {
    const q = query.trim();
    return RECITERS.filter(r => (filter === 'all' ? true : filter === 'favourites' ? favourites.includes(r.id) : r.category === filter)).filter(
      r => !q || r.nameArabic.includes(q) || r.nameEnglish.toLowerCase().includes(q.toLowerCase()),
    );
  }, [query, filter, favourites]);

  const chips: { key: Filter; label: string; icon: 'apps' | 'menu_book' | 'graphic_eq' | 'favorite' }[] = [
    { key: 'all', label: t('audio.chipAll'), icon: 'apps' },
    { key: 'classical', label: t('audio.chipClassical'), icon: 'menu_book' },
    { key: 'contemporary', label: t('audio.chipContemporary'), icon: 'graphic_eq' },
    { key: 'favourites', label: t('audio.chipFavourites'), icon: 'favorite' },
  ];

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top']} testID="reciters-screen">
      <DetailHeader title={t('audio.libraryTitle')} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.search, { backgroundColor: colors.surfaceContainerLow }]}>
          <Icon name="search" size={22} color={colors.onSurfaceVariant} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('audio.searchPlaceholder')}
            placeholderTextColor={colors.onSurfaceVariant}
            style={[styles.searchInput, { color: colors.textMain }]}
            testID="reciter-search"
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {chips.map(c => {
            const active = c.key === filter;
            return (
              <Pressable
                key={c.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setFilter(c.key)}
                style={[styles.chip, { backgroundColor: active ? colors.primary : colors.surfaceContainerLowest }]}
                testID={`reciter-chip-${c.key}`}
              >
                <Icon name={c.icon} size={16} color={active ? colors.onPrimary : colors.secondary} />
                <AppText variant="bodyMd" color={active ? colors.onPrimary : colors.onSurfaceVariant}>
                  {c.label}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        {history.length > 0 && filter === 'all' && !query && (
          <View style={styles.gapSm}>
            <AppText variant="headlineSm" color={colors.primary}>
              {t('audio.recentTitle')}
            </AppText>
            {history.slice(0, 3).map(h => (
              <RecentRow key={`${h.recordingId}-${h.surah}`} entry={h} onOpen={() => navigation.navigate('Player')} />
            ))}
          </View>
        )}

        <View style={styles.between}>
          <AppText variant="headlineSm" color={colors.primary}>
            {t('audio.recitersTitle')}
          </AppText>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('audio.recitersCount', { n: num(list.length) })}
          </AppText>
        </View>
        {list.map(r => (
          <ReciterCard
            key={r.id}
            reciter={r}
            onChoose={() => navigation.navigate('Main', { screen: 'Quran', params: { mode: 'listening' } } as never)}
          />
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function RecentRow({ entry, onOpen }: { entry: ListenEntry; onOpen: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const found = findRecording(entry.recordingId);
  if (!found) {
    return null;
  }
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        playSurah(entry.recordingId, entry.surah, verseKey(entry.verseId).ayah).catch(() => undefined);
        onOpen();
      }}
      style={[styles.recent, { backgroundColor: colors.surfaceContainerLowest }]}
      testID={`recent-${entry.recordingId}-${entry.surah}`}
    >
      <View style={[styles.recentIcon, { backgroundColor: colors.secondaryContainer }]}>
        <Icon name="volume_up" size={20} color={colors.secondary} />
      </View>
      <View style={styles.grow}>
        <AppText variant="bodyMd" color={colors.primary}>
          {found.reciter.nameArabic}
        </AppText>
        <AppText variant="labelMd" color={colors.onSurfaceVariant}>
          {t('audio.recentLine', { surah: surah(entry.surah).nameArabic, ayah: num(verseKey(entry.verseId).ayah) })}
        </AppText>
      </View>
      <Icon name="play_arrow" size={24} color={colors.primary} />
    </Pressable>
  );
}

function ReciterCard({ reciter: r, onChoose }: { reciter: Reciter; onChoose: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const favourite = useAudio(s => s.favouriteReciters.includes(r.id));
  const toggleFavourite = useAudio(s => s.toggleFavouriteReciter);
  const selectRecording = useAudio(s => s.selectRecording);
  const chosen = useAudio(s => (s.reciterId === r.id ? currentRecordingId(s) : (s.recordingByReciter[r.id] ?? r.recordings[0]?.id)));
  const available = isAvailable(r);
  const rec = r.recordings.find(x => x.id === chosen) ?? r.recordings[0];
  return (
    <View style={[styles.card, styles.shadow, { backgroundColor: colors.surfaceContainerLowest }, !available && styles.dim]} testID={`reciter-${r.id}`}>
      <View style={styles.between}>
        <View style={styles.grow}>
          <AppText variant="bodyLg" color={colors.primary} style={styles.name}>
            {`الشيخ ${r.nameArabic}`}
          </AppText>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('audio.riwayah')}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('audio.favouriteA11y')}
          accessibilityState={{ selected: favourite }}
          onPress={() => toggleFavourite(r.id)}
          hitSlop={8}
          testID={`reciter-fav-${r.id}`}
        >
          <Icon name="favorite" size={22} filled={favourite} color={favourite ? colors.tertiaryFixedDim : colors.outlineVariant} />
        </Pressable>
      </View>
      {available ? (
        <>
          <View style={styles.wrapRow}>
            {r.recordings.map(x => {
              const active = x.id === rec.id;
              return (
                <Pressable
                  key={x.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => selectRecording(r.id, x.id)}
                  style={[styles.styleChip, { backgroundColor: active ? colors.secondaryContainer : colors.surfaceContainer }]}
                  testID={`recording-${x.id}`}
                >
                  <AppText variant="labelMd" color={active ? colors.onSecondaryContainer : colors.onSurfaceVariant}>
                    {t(`audio.style${x.style}`)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.between}>
            <View style={styles.row}>
              <Icon name="library_books" size={16} color={colors.secondary} />
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {t('audio.fullQuran')}
              </AppText>
              <Icon name="high_quality" size={16} color={colors.secondary} />
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {t('audio.bitrate', { n: num(rec.bitrateKbps) })}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('audio.playA11y')}
              onPress={() => {
                selectRecording(r.id, rec.id);
                onChoose();
              }}
              style={[styles.play, { backgroundColor: colors.primary }]}
              testID={`reciter-choose-${r.id}`}
            >
              <Icon name="play_arrow" size={24} color={colors.onPrimary} />
            </Pressable>
          </View>
        </>
      ) : (
        <AppText variant="labelMd" color={colors.onSurfaceVariant} testID={`reciter-unavailable-${r.id}`}>
          {t('audio.unavailable')}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing.margin, paddingBottom: spacing.xl * 2, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  grow: { flex: 1, gap: 2 },
  gapSm: { gap: spacing.sm },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.full, paddingHorizontal: spacing.md, height: 52 },
  searchInput: { flex: 1, fontFamily: fonts.ui, fontSize: 14, textAlign: 'right', paddingVertical: 0 },
  chips: { gap: spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: radii.full, paddingHorizontal: spacing.md, height: 40 },
  recent: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radii.lg, padding: spacing.md },
  recentIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.sm },
  dim: { opacity: 0.6 },
  shadow: { shadowColor: 'rgb(23, 60, 50)', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 1 },
  name: { fontFamily: fonts.uiSemiBold },
  styleChip: { borderRadius: radii.full, paddingHorizontal: spacing.sm + 2, paddingVertical: 4 },
  play: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
