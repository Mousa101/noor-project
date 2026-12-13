import React, { useState } from 'react';
import { ScrollView, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { type RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { RootStackParamList } from '../../app/navigation/types';
import { fonts, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { Pressable } from '../../shared/ui/Pressable';
import { useSession } from '../auth/sessionStore';
import { CreatorHeader, CreatorSeriesCard, CreatorState, CreatorToast } from './CreatorParts';
import { ShortTile } from './ShortTile';
import { type Creator, fetchCreatorSeries, fetchCreatorShorts, useCreator, useFollow } from './creators';
import { compactCount } from './shortsModel';
import { useToast } from './useToast';

/** Newest shorts shown here; the rest are on 19. */
const GRID_LIMIT = 9;
const GRID_GAP = 8;

/**
 * Screen 18, the creator's profile (design/mobile/screens/18-creator-profile): who they are, counts, follow, bell, share,
 * their series and newest shorts. Hidden (UI_MAPPING §5.5): the photo and the credential line (not in the API, D-28),
 * the pinned short, and the "الأوراد" tab (content undefined).
 */
export function CreatorScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { creatorId } = useRoute<RouteProp<RootStackParamList, 'Creator'>>().params;
  const creator = useCreator(creatorId);
  const gone = creator.error?.message === 'creators.not_found';

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top', 'bottom']} testID="creator-screen">
      <CreatorHeader title={t('shorts.creatorTitle')} />
      {creator.data ? (
        <Profile creator={creator.data} />
      ) : creator.isPending ? (
        <CreatorState loading testID="creator-loading" />
      ) : (
        <CreatorState icon={gone ? 'person' : 'cloud_off'} text={gone ? t('shorts.creatorGone') : t('shorts.offline')} onRetry={gone ? undefined : () => creator.refetch()} testID="creator-failed" />
      )}
    </SafeAreaView>
  );
}

function Profile({ creator }: { creator: Creator }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const registered = useSession(s => s.status === 'registered');
  const follow = useFollow(creator.id);
  const [tab, setTab] = useState<'shorts' | 'series'>('shorts');
  const [toast, showToast] = useToast(2400);

  const shorts = useQuery({ queryKey: ['creators', 'newest', creator.id], queryFn: () => fetchCreatorShorts(creator.id, { sort: 'newest' }, null) });
  const series = useQuery({ queryKey: ['creators', 'series', creator.id], queryFn: () => fetchCreatorSeries(creator.id) });
  const tile = Math.floor((width - spacing.margin * 2 - GRID_GAP * 2) / 3);
  const failed = () => showToast(t('shorts.followFailed'));

  const toggleFollow = () => {
    if (!registered) {
      navigation.navigate('Auth');
      return;
    }
    follow.mutate(
      { follow: !creator.isFollowing },
      { onSuccess: s => showToast(s.isFollowing ? t('shorts.followed', { name: creator.displayName }) : t('shorts.unfollowed')), onError: failed },
    );
  };

  const toggleBell = () => {
    if (!registered) {
      navigation.navigate('Auth');
      return;
    }
    if (!creator.isFollowing) {
      showToast(t('shorts.bellNeedsFollow'));
      return;
    }
    follow.mutate({ notify: !creator.notifyOnPublish }, { onSuccess: s => showToast(s.notifyOnPublish ? t('shorts.bellOn') : t('shorts.bellOff')), onError: failed });
  };

  const share = async () => {
    try {
      await Share.share({ message: [creator.displayName, creator.headline, t('shorts.shareFooter')].filter(Boolean).join('\n') });
    } catch {
      // Optional; nothing to recover.
    }
  };

  const openAll = () => navigation.navigate('CreatorShorts', { creatorId: creator.id });

  const stat = (value: number, label: string, onPress?: () => void, testID?: string) => (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={[styles.stat, { backgroundColor: colors.surfaceContainer }]} testID={testID}>
      <AppText variant="bodyMd" color={colors.primary} style={styles.bold}>
        {compactCount(value)}
      </AppText>
      <AppText variant="labelMd" color={colors.onSurfaceVariant}>
        {label}
      </AppText>
    </Pressable>
  );

  const tabButton = (value: 'shorts' | 'series', icon: IconName, label: string) => {
    const active = tab === value;
    return (
      <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => setTab(value)} style={[styles.tab, active && { backgroundColor: colors.surfaceCard }, active && styles.raised]} testID={`creator-tab-${value}`}>
        <Icon name={icon} size={18} color={active ? colors.primary : colors.onSurfaceVariant} />
        <AppText variant="labelMd" color={active ? colors.primary : colors.onSurfaceVariant} style={styles.tabText}>
          {label}
        </AppText>
      </Pressable>
    );
  };

  const items = shorts.data?.items.slice(0, GRID_LIMIT) ?? [];
  const bell = creator.isFollowing && creator.notifyOnPublish;

  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.identity}>
          <View style={[styles.ring, { borderColor: colors.tertiaryFixedDim }]}>
            <View style={[styles.avatar, { backgroundColor: colors.surfaceContainer }]}>
              <Icon name="person" size={48} color={colors.secondary} />
            </View>
            {creator.isVerified && (
              <View style={[styles.verified, { backgroundColor: colors.primaryAction }]}>
                <Icon name="verified" size={17} filled color={colors.tertiaryFixed} accessibilityLabel={t('shorts.verifiedA11y')} />
              </View>
            )}
          </View>
          <AppText variant="headlineLg" color={colors.primary} align="center" testID="creator-name">
            {creator.displayName}
          </AppText>
          {creator.headline && (
            <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
              {creator.headline}
            </AppText>
          )}
        </View>
        {creator.bio && (
          <View style={[styles.bio, { backgroundColor: colors.surfaceContainerLow }]}>
            <AppText variant="bodyMd" color={colors.onSurface}>
              {creator.bio}
            </AppText>
          </View>
        )}
        <View style={styles.row}>
          {stat(creator.shortCount, t('shorts.statShorts'), openAll, 'creator-stat-shorts')}
          {stat(creator.followerCount, t('shorts.statFollowers'), undefined, 'creator-stat-followers')}
          {stat(creator.seriesCount, t('shorts.statSeries'), () => setTab('series'), 'creator-stat-series')}
        </View>
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: creator.isFollowing, busy: follow.isPending }}
            disabled={follow.isPending}
            onPress={toggleFollow}
            style={[styles.follow, { backgroundColor: creator.isFollowing ? colors.secondaryContainer : colors.primary }]}
            testID="creator-follow">
            <Icon name={creator.isFollowing ? 'check' : 'person_add'} size={20} color={creator.isFollowing ? colors.onSecondaryContainer : colors.onPrimary} />
            <AppText variant="headlineSm" color={creator.isFollowing ? colors.onSecondaryContainer : colors.onPrimary}>
              {creator.isFollowing ? t('shorts.followingHim') : t('shorts.follow')}
            </AppText>
          </Pressable>
          <Pressable accessibilityRole="switch" accessibilityLabel={t('shorts.bellA11y')} accessibilityState={{ checked: bell }} disabled={follow.isPending} onPress={toggleBell} style={[styles.round, { backgroundColor: bell ? colors.secondaryContainer : colors.surfaceContainer }]} testID="creator-bell">
            <Icon name={bell ? 'notifications_active' : 'notifications_none'} size={22} filled={bell} color={bell ? colors.onSecondaryContainer : colors.onSurface} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('shorts.shareCreatorA11y')} onPress={share} style={[styles.share, { backgroundColor: colors.surfaceContainer }]} testID="creator-share">
            <Icon name="share" size={20} color={colors.primary} />
            <AppText variant="labelMd" color={colors.primary}>
              {t('quran.share')}
            </AppText>
          </Pressable>
        </View>

        {(series.data?.length ?? 0) > 0 && (
          <View style={styles.gapSm}>
            <View style={styles.between}>
              <View style={styles.rowXs}>
                <Icon name="auto_stories" size={20} filled color={colors.secondary} />
                <AppText variant="headlineSm" color={colors.primary}>
                  {t('shorts.featuredSeries')}
                </AppText>
              </View>
              <Pressable accessibilityRole="button" onPress={() => setTab('series')} hitSlop={8} style={styles.rowXs} testID="creator-all-series">
                <AppText variant="labelMd" color={colors.secondary}>
                  {t('shorts.showAll')}
                </AppText>
                <Icon name="chevron_left" size={16} color={colors.secondary} />
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.carousel}>
              {series.data!.map(s => (
                <CreatorSeriesCard key={s.id} series={s} />
              ))}
            </ScrollView>
          </View>
        )}

        <View style={[styles.tabs, { backgroundColor: colors.surfaceContainerLow }]} accessibilityRole="tablist">
          {tabButton('shorts', 'play_circle', t('shorts.tabShorts'))}
          {tabButton('series', 'featured_play_list', t('shorts.tabSeries'))}
        </View>

        {tab === 'shorts' ? (
          shorts.isPending ? (
            <CreatorState loading testID="creator-shorts-loading" />
          ) : shorts.isError && !shorts.data ? (
            <CreatorState text={t('shorts.offline')} onRetry={() => shorts.refetch()} testID="creator-shorts-failed" />
          ) : items.length === 0 ? (
            <CreatorState icon="video_library" text={t('shorts.empty')} testID="creator-shorts-empty" />
          ) : (
            <View style={styles.gapSm}>
              <View style={styles.between}>
                <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                  {t('shorts.sortedNewest')}
                </AppText>
                <Pressable accessibilityRole="button" onPress={openAll} hitSlop={8} style={styles.rowXs} testID="creator-all-shorts">
                  <AppText variant="labelMd" color={colors.secondary}>
                    {t('shorts.showAll')}
                  </AppText>
                  <Icon name="chevron_left" size={16} color={colors.secondary} />
                </Pressable>
              </View>
              <View style={styles.grid}>
                {items.map(s => (
                  <ShortTile key={s.id} short={s} width={tile} />
                ))}
              </View>
            </View>
          )
        ) : series.isPending ? (
          <CreatorState loading testID="creator-series-loading" />
        ) : series.isError && !series.data ? (
          <CreatorState text={t('shorts.offline')} onRetry={() => series.refetch()} testID="creator-series-failed" />
        ) : series.data.length === 0 ? (
          <CreatorState icon="featured_play_list" text={t('shorts.noSeries')} testID="creator-series-empty" />
        ) : (
          <View style={styles.gapSm} testID="creator-series-list">
            {series.data.map(s => (
              <CreatorSeriesCard key={s.id} series={s} wide />
            ))}
          </View>
        )}
      </ScrollView>
      {toast && <CreatorToast text={toast} />}
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bold: { fontFamily: fonts.uiBold },
  content: { paddingHorizontal: spacing.margin, paddingBottom: spacing.xl * 2, gap: spacing.md },
  identity: { alignItems: 'center', gap: spacing.xs },
  ring: { width: 104, height: 104, borderRadius: 52, borderWidth: 3, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  avatar: { width: 92, height: 92, borderRadius: 46, alignItems: 'center', justifyContent: 'center' },
  verified: { position: 'absolute', bottom: 0, start: 0, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  bio: { borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowXs: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gapSm: { gap: spacing.sm },
  stat: { flex: 1, alignItems: 'center', borderRadius: radii.md, paddingVertical: spacing.sm },
  follow: { flex: 1, height: 48, borderRadius: radii.full, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  share: { height: 48, borderRadius: radii.full, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: 6 },
  bleed: { marginHorizontal: -spacing.margin },
  carousel: { gap: spacing.sm, paddingHorizontal: spacing.margin },
  tabs: { flexDirection: 'row', borderRadius: radii.md, padding: spacing.xs },
  tab: { flex: 1, minHeight: 44, borderRadius: radii.default, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tabText: { fontSize: 13, lineHeight: 20 },
  raised: { elevation: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },
});
