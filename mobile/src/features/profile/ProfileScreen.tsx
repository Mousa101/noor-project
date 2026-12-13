import React from 'react';
import { Alert, Image, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { usePreferences } from '../../shared/preferences/preferencesStore';
import { fonts, palette, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { Pressable } from '../../shared/ui/Pressable';
import { Toggle } from '../../shared/ui/Toggle';
import { useAudio } from '../audio/audioStore';
import { RECITERS, isAvailable } from '../audio/reciters';
import { authService } from '../auth/authService';
import { useSession } from '../auth/sessionStore';
import { arabicDigits } from '../home/homeModel';
import { PAGE_COUNT, surah, surahs, verseKey } from '../quran/quranData';
import { MUSHAF_FONT_STEPS, useQuran } from '../quran/quranStore';
import { pagesRead, readingStreak, useReadingLog } from '../quran/readingLog';
import { fetchFollowing } from '../shorts/creators';
import { useShorts } from '../shorts/shortsStore';
import { agoLabel, countLabel } from '../tasmee/tasmeeFormat';
import { accuracyPercent } from '../tasmee/tasmeeHistory';
import { surahMastery, todayStats } from '../tasmee/tasmeeModel';
import { useTasmee } from '../tasmee/tasmeeStore';

const num = (n: number) => arabicDigits(String(n));
/** Mastered surahs named on the card; the rest are on 41. */
const NAMED_SURAHS = 6;

/**
 * Screen 27, the profile tab (design/mobile/screens/27-profile). Everything shown is real: the account, and what this
 * phone recorded (reading, Tasmee', saved items, preferences). Guests see the same without an account, with sign-in in
 * place of the name (M5 has no design). Hidden (UI_MAPPING §5.5): photo, verified badge and "member since" (not in the
 * API), edit profile (M9), sharing an account, the khatmah's goal (no design to set one), the review reminder.
 */
export function ProfileScreen() {
  const { t } = useTranslation();
  const { colors, scheme } = useTheme();
  const navigation = useNavigation();
  const user = useSession(s => s.user);
  const registered = useSession(s => s.status === 'registered');
  const days = useReadingLog(s => s.days);
  const khatmahs = useReadingLog(s => s.khatmah.completed);
  const last = useQuran(s => s.history[0]);
  const savedVerses = useQuran(s => s.savedVerses.length);
  const fontStep = useQuran(s => s.fontStep);
  const cycleFont = useQuran(s => s.cycleFont);
  const savedShorts = useShorts(s => s.savedShorts.length);
  const favourites = useAudio(s => s.favouriteReciters);
  const selectReciter = useAudio(s => s.selectReciter);
  const theme = usePreferences(s => s.theme);
  const setTheme = usePreferences(s => s.setTheme);
  const following = useQuery({ queryKey: ['creators', 'following', user?.id], queryFn: fetchFollowing, enabled: registered });

  const reciters = RECITERS.filter(r => favourites.includes(r.id) && isAvailable(r));
  const card = { backgroundColor: colors.surfaceCard };
  const signOut = () =>
    Alert.alert(t('profile.signOut'), t('profile.signOutBody'), [
      { text: t('profile.cancel'), style: 'cancel' },
      { text: t('profile.signOut'), style: 'destructive', onPress: () => authService.logout() },
    ]);

  const stat = (value: number, label: string, testID: string, icon?: IconName) => (
    <View style={styles.stat} testID={testID}>
      <View style={styles.rowXs}>
        {icon && <Icon name={icon} size={18} filled color={colors.onTertiaryContainer} />}
        <AppText variant="headlineSm" color={colors.primary} style={styles.bold}>
          {num(value)}
        </AppText>
      </View>
      <AppText variant="labelMd" color={colors.onSurfaceVariant} align="center">
        {label}
      </AppText>
    </View>
  );

  const heading = (icon: IconName, title: string, action?: { label: string; onPress: () => void; testID: string }) => (
    <View style={styles.between}>
      <View style={[styles.rowXs, styles.shrink]}>
        <Icon name={icon} size={20} color={colors.secondary} />
        <AppText variant="headlineSm" color={colors.primary} style={styles.shrink}>
          {title}
        </AppText>
      </View>
      {action && (
        <Pressable accessibilityRole="button" onPress={action.onPress} hitSlop={10} testID={action.testID}>
          <AppText variant="labelMd" color={colors.secondary}>
            {action.label}
          </AppText>
        </Pressable>
      )}
    </View>
  );

  const tool = (icon: IconName, title: string, hint: string, onPress: () => void, testID: string) => (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.tool, card]} testID={testID}>
      <View style={[styles.toolIcon, { backgroundColor: colors.secondaryContainer }]}>
        <Icon name={icon} size={22} color={colors.onSecondaryContainer} />
      </View>
      <AppText variant="bodyMd" color={colors.primary} align="center" style={styles.semiBold}>
        {title}
      </AppText>
      <AppText variant="labelMd" color={colors.onSurfaceVariant} align="center">
        {hint}
      </AppText>
    </Pressable>
  );

  const tile = (icon: IconName, count: string, title: string, tab: 'shorts' | 'verses') => (
    <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Saved', { tab })} style={[styles.tile, card]} testID={`profile-saved-${tab}`}>
      <View style={styles.between}>
        <View style={[styles.tileIcon, { backgroundColor: colors.surfaceContainer }]}>
          <Icon name={icon} size={20} filled color={colors.primary} />
        </View>
        <Icon name="chevron_left" size={20} color={colors.onSurfaceVariant} />
      </View>
      <AppText variant="labelMd" color={colors.onSurfaceVariant}>
        {count}
      </AppText>
      <AppText variant="bodyLg" color={colors.primary} style={styles.semiBold}>
        {title}
      </AppText>
    </Pressable>
  );

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top']} testID="profile-screen">
      <View style={styles.header}>
        <View style={styles.row}>
          <Image source={require('../../assets/images/noor-emblem.png')} style={styles.logo} resizeMode="contain" />
          <AppText variant="headlineSm" color={colors.primary}>
            {t('tabs.profile')}
          </AppText>
        </View>
        <View style={styles.rowXs}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('home.notifications')} onPress={() => navigation.navigate('Pending', { title: t('home.notifications'), designRef: '02-notifications-center', phase: 3 })} style={styles.iconButton} testID="profile-notifications">
            <Icon name="notifications" size={22} color={colors.onSurfaceVariant} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('profile.settings')} onPress={() => navigation.navigate('Settings')} style={styles.iconButton} testID="profile-settings">
            <Icon name="settings" size={22} color={colors.onSurfaceVariant} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.identity, styles.shadow, card]}>
          <View style={[styles.ring, { borderColor: colors.tertiaryFixedDim }]}>
            <View style={[styles.avatar, { backgroundColor: colors.surfaceContainer }]}>
              <Icon name="person" size={48} color={colors.secondary} />
            </View>
          </View>
          <AppText variant="headlineLg" color={colors.primary} align="center" testID="profile-name">
            {user ? user.displayName : t('profile.guest')}
          </AppText>
          <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
            {user ? user.email : t('profile.guestBody')}
          </AppText>
          {!registered && (
            <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Auth')} style={[styles.signIn, { backgroundColor: colors.primaryAction }]} testID="profile-signin">
              <Icon name="login" size={20} color={palette.light.onPrimary} />
              <AppText variant="bodyLg" color={palette.light.onPrimary} style={styles.semiBold}>
                {t('profile.signIn')}
              </AppText>
            </Pressable>
          )}
        </View>

        <Pressable accessibilityRole="button" accessibilityLabel={t('journey.title')} onPress={() => navigation.navigate('Journey')} style={[styles.statsCard, styles.shadow, card]} testID="profile-journey">
          <View style={styles.stats}>
            {stat(pagesRead(days), t('profile.statPages'), 'profile-stat-pages')}
            {stat(readingStreak(days), t('profile.statStreak'), 'profile-stat-streak', 'local_fire_department')}
            {stat(khatmahs, t('profile.statKhatmahs'), 'profile-stat-khatmahs')}
            {stat(savedShorts, t('profile.statSaved'), 'profile-stat-saved')}
          </View>
          <View style={[styles.rowXs, styles.center]}>
            <AppText variant="labelMd" color={colors.secondary}>
              {t('journey.title')}
            </AppText>
            <Icon name="chevron_left" size={16} color={colors.secondary} />
          </View>
        </Pressable>

        {last && (
          <View style={styles.reading}>
            <View style={styles.between}>
              <View style={styles.shrink}>
                <View style={styles.rowXs}>
                  <Icon name="auto_stories" size={16} color={palette.light.tertiaryFixed} />
                  <AppText variant="labelMd" color={palette.light.tertiaryFixed}>
                    {t('profile.lastReading')}
                  </AppText>
                </View>
                <AppText variant="headlineSm" color={palette.light.onPrimary} testID="profile-last-reading">
                  {t('quran.verseRef', { name: surah(verseKey(last.verseId).surah).nameArabic, n: num(verseKey(last.verseId).ayah) })}
                </AppText>
              </View>
              <AppText variant="labelMd" color={palette.light.tertiaryFixed}>
                {t('profile.pageOf', { n: num(last.page), total: num(PAGE_COUNT) })}
              </AppText>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${(last.page / PAGE_COUNT) * 100}%` }]} />
            </View>
            <Pressable accessibilityRole="button" onPress={() => navigation.navigate('MushafReader', { page: last.page, verseId: last.verseId })} hitSlop={10} style={[styles.rowXs, styles.end]} testID="profile-continue">
              <AppText variant="bodyMd" color={palette.light.tertiaryFixed} style={styles.semiBold}>
                {t('profile.continueReading')}
              </AppText>
              <Icon name="chevron_left" size={18} color={palette.light.tertiaryFixed} />
            </Pressable>
          </View>
        )}

        <View style={styles.section}>
          {heading('mic', t('profile.tasmee'), { label: t('profile.open'), onPress: () => navigation.navigate('TasmeeHub'), testID: 'profile-tasmee' })}
          <Memorization />
        </View>

        <View style={styles.section}>
          {heading('graphic_eq', t('profile.reciters'), { label: t('profile.manage'), onPress: () => navigation.navigate('Reciters'), testID: 'profile-reciters' })}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.strip}>
            {reciters.map(r => (
              <Pressable
                key={r.id}
                accessibilityRole="button"
                onPress={() => {
                  selectReciter(r.id);
                  navigation.navigate('Reciters');
                }}
                style={[styles.reciter, card]}
                testID={`profile-reciter-${r.id}`}>
                <View style={[styles.reciterIcon, { backgroundColor: colors.surfaceContainer }]}>
                  <Icon name="record_voice_over" size={24} color={colors.secondary} />
                </View>
                <AppText variant="labelMd" color={colors.primary} align="center" numberOfLines={2}>
                  {r.nameArabic}
                </AppText>
              </Pressable>
            ))}
            <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Reciters')} style={[styles.reciter, { backgroundColor: colors.surfaceContainerLow }]} testID="profile-add-reciter">
              <View style={[styles.reciterIcon, { backgroundColor: colors.surfaceContainerHighest }]}>
                <Icon name="add" size={24} color={colors.primary} />
              </View>
              <AppText variant="labelMd" color={colors.onSurfaceVariant} align="center">
                {t('profile.addReciter')}
              </AppText>
            </Pressable>
          </ScrollView>
        </View>

        <View style={styles.section}>
          {heading('bookmark', t('profile.library'), { label: t('shorts.showAll'), onPress: () => navigation.navigate('Saved'), testID: 'profile-library' })}
          <View style={styles.row}>
            {tile('menu_book', t('profile.savedCount', { n: num(savedVerses) }), t('profile.verses'), 'verses')}
            {tile('smart_display', t('profile.savedCount', { n: num(savedShorts) }), t('profile.shorts'), 'shorts')}
          </View>
        </View>

        {(following.data?.length ?? 0) > 0 && (
          <View style={styles.section}>
            {heading('groups', t('profile.creators'))}
            {following.data!.map(c => (
              <Pressable key={c.id} accessibilityRole="button" onPress={() => navigation.navigate('Creator', { creatorId: c.id })} style={[styles.creator, card]} testID={`profile-creator-${c.id}`}>
                <View style={[styles.creatorIcon, { backgroundColor: colors.surfaceContainer }]}>
                  <Icon name="person" size={24} color={colors.secondary} />
                </View>
                <View style={styles.flex}>
                  <View style={styles.rowXs}>
                    <AppText variant="bodyLg" color={colors.primary} numberOfLines={1} style={[styles.semiBold, styles.shrink]}>
                      {c.displayName}
                    </AppText>
                    {c.isVerified && <Icon name="verified" size={15} filled color={colors.secondary} accessibilityLabel={t('shorts.verifiedA11y')} />}
                  </View>
                  {c.headline && (
                    <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1}>
                      {c.headline}
                    </AppText>
                  )}
                </View>
                <Icon name="chevron_left" size={20} color={colors.onSurfaceVariant} />
              </Pressable>
            ))}
          </View>
        )}

        <View style={styles.section}>
          {heading('settings_suggest', t('profile.preferences'))}
          <View style={[styles.list, card]}>
            <Preference icon="translate" title={t('profile.riwayah')} value={t('profile.riwayahValue')} />
            <Preference icon="format_size" title={t('profile.fontSize')} value={t('profile.fontSizeValue', { n: num(fontStep + 1), total: num(MUSHAF_FONT_STEPS.length) })} onPress={cycleFont} testID="profile-font" />
            <Preference
              icon="dark_mode"
              title={t('profile.dark')}
              value={theme === 'auto' ? t('profile.themeAuto') : scheme === 'dark' ? t('profile.themeDark') : t('profile.themeLight')}
              trailing={<Toggle value={scheme === 'dark'} onValueChange={on => setTheme(on ? 'dark' : 'light')} accessibilityLabel={t('profile.dark')} testID="profile-dark" />}
            />
          </View>
        </View>

        <View style={styles.section}>
          {heading('explore', t('profile.tools'))}
          <View style={styles.row}>
            {tool('touch_app', t('profile.tasbeeh'), t('profile.tasbeehHint'), () => navigation.navigate('Tasbeeh'), 'profile-tasbeeh')}
            {tool('explore', t('profile.qibla'), t('profile.qiblaHint'), () => navigation.navigate('Qibla'), 'profile-qibla')}
            {tool('schedule', t('home.prayerTimes'), t('profile.prayerHint'), () => navigation.navigate('Main', { screen: 'Home' }), 'profile-prayer')}
          </View>
        </View>

        {registered && (
          <Pressable accessibilityRole="button" onPress={signOut} style={[styles.signOut, { borderColor: colors.outlineVariant }]} testID="profile-signout">
            <Icon name="power_settings_new" size={20} color={colors.error} />
            <AppText variant="bodyLg" color={colors.error}>
              {t('profile.signOut')}
            </AppText>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** The memorization card: the last session, today's goal and the surahs recited whole without help (ADR-040). */
function Memorization() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const results = useTasmee(s => s.results);
  const active = useTasmee(s => s.active);
  const latest = results[0];
  const now = Date.now();
  if (!latest) {
    return (
      <View style={[styles.memorization, { backgroundColor: colors.surfaceCard }]} testID="profile-tasmee-empty">
        <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
          {t('profile.tasmeeEmpty')}
        </AppText>
      </View>
    );
  }
  const today = todayStats(results, active, now);
  const mastered = surahs().filter(s => surahMastery(results, s.number).percent === 100);
  return (
    <View style={[styles.memorization, { backgroundColor: colors.surfaceCard }]}>
      <View style={styles.between}>
        <View style={styles.flex}>
          <AppText variant="bodyLg" color={colors.primary} style={styles.semiBold}>
            {`${t('quran.surahName', { name: surah(latest.surah).nameArabic })} (${num(latest.from)}–${num(latest.to)})`}
          </AppText>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('profile.lastTasmee', { when: agoLabel(t, latest.finishedAt, now), percent: num(accuracyPercent(latest)) })}
          </AppText>
        </View>
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate('TasmeeSummary', { resultId: latest.id })} hitSlop={8} style={styles.rowXs} testID="profile-last-tasmee">
          <AppText variant="labelMd" color={colors.secondary}>
            {t('profile.review')}
          </AppText>
          <Icon name="chevron_left" size={16} color={colors.secondary} />
        </Pressable>
      </View>
      <View style={styles.gapXs}>
        <View style={styles.between}>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('profile.dailyGoal')}
          </AppText>
          <AppText variant="labelMd" color={colors.primary}>
            {t('tasmee.percent', { n: num(Math.round(today.progress * 100)) })}
          </AppText>
        </View>
        <View style={[styles.goalTrack, { backgroundColor: colors.surfaceContainerHighest }]}>
          <View style={[styles.goalFill, { width: `${today.progress * 100}%`, backgroundColor: colors.secondary }]} />
        </View>
      </View>
      {mastered.length > 0 && (
        <View style={styles.gapXs} testID="profile-mastered">
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('profile.mastered', { count: countLabel(t, 'surah', mastered.length) })}
          </AppText>
          <View style={styles.wrap}>
            {mastered.slice(0, NAMED_SURAHS).map(s => (
              <View key={s.number} style={[styles.chip, { backgroundColor: colors.secondaryContainer }]}>
                <Icon name="check_circle" size={14} color={colors.onSecondaryContainer} />
                <AppText variant="labelMd" color={colors.onSecondaryContainer}>
                  {t('quran.surahName', { name: s.nameArabic })}
                </AppText>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

function Preference({ icon, title, value, onPress, trailing, testID }: { icon: IconName; title: string; value: string; onPress?: () => void; trailing?: React.ReactNode; testID?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={styles.preference} testID={testID}>
      <View style={[styles.tileIcon, { backgroundColor: colors.surfaceContainer }]}>
        <Icon name={icon} size={20} color={colors.primary} />
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyLg" color={colors.primary}>
          {title}
        </AppText>
        <AppText variant="labelMd" color={colors.onSurfaceVariant}>
          {value}
        </AppText>
      </View>
      {trailing ?? (onPress && <Icon name="chevron_left" size={20} color={colors.onSurfaceVariant} />)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  bold: { fontFamily: fonts.uiBold },
  semiBold: { fontFamily: fonts.uiSemiBold },
  header: { height: 64, paddingHorizontal: spacing.margin, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logo: { width: 32, height: 32 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: spacing.margin, paddingBottom: spacing.xl, gap: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.sm },
  rowXs: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  end: { alignSelf: 'flex-end' },
  gapXs: { gap: spacing.xs },
  section: { gap: 12 },
  shadow: { elevation: 1 },
  identity: { alignItems: 'center', gap: spacing.xs, borderRadius: radii.lg, padding: spacing.lg },
  ring: { width: 104, height: 104, borderRadius: 52, borderWidth: 3, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  avatar: { width: 92, height: 92, borderRadius: 46, alignItems: 'center', justifyContent: 'center' },
  signIn: { marginTop: spacing.sm, minHeight: 48, borderRadius: radii.full, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  statsCard: { borderRadius: radii.lg, paddingVertical: spacing.md, gap: spacing.sm },
  stats: { flexDirection: 'row' },
  center: { justifyContent: 'center' },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: spacing.xs },
  reading: { borderRadius: radii.lg, padding: spacing.lg, gap: spacing.md, backgroundColor: palette.light.primaryContainer },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', flexDirection: 'row', backgroundColor: 'rgba(0, 38, 29, 0.6)' },
  fill: { height: 8, borderRadius: 4, backgroundColor: palette.light.tertiaryFixed },
  memorization: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.md, elevation: 1 },
  goalTrack: { height: 6, borderRadius: 3, overflow: 'hidden', flexDirection: 'row' },
  goalFill: { height: 6, borderRadius: 3 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: radii.full, paddingHorizontal: 10, paddingVertical: spacing.xs },
  bleed: { marginHorizontal: -spacing.margin },
  strip: { gap: spacing.sm, paddingHorizontal: spacing.margin, paddingVertical: 2 },
  reciter: { width: 112, alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, padding: 12, elevation: 1 },
  reciterIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  tile: { flex: 1, borderRadius: radii.md, padding: spacing.md, gap: spacing.xs, elevation: 1 },
  tileIcon: { width: 40, height: 40, borderRadius: radii.default, alignItems: 'center', justifyContent: 'center' },
  creator: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radii.md, padding: 12, elevation: 1 },
  creatorIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  list: { borderRadius: radii.md, paddingVertical: spacing.xs, elevation: 1 },
  preference: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  tool: { flex: 1, alignItems: 'center', gap: spacing.xs, borderRadius: radii.md, paddingVertical: spacing.md, paddingHorizontal: spacing.xs, elevation: 1 },
  toolIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  signOut: { minHeight: 50, borderRadius: radii.full, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
});
