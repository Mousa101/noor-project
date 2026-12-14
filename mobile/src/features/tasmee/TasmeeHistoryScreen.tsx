import React, { useMemo, useState } from 'react';
import { FlatList, Modal, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Pressable } from '../../shared/ui/Pressable';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import { surah } from '../quran/quranData';
import { type SessionResult, isReviewed } from './tasmeeModel';
import { type HistoryFilter, accuracyPercent, filterHistory, historyStats, revealNotes } from './tasmeeHistory';
import { dayTimeLabel, durationLabel, num, revealedLabel, weekSessionsLabel } from './tasmeeFormat';
import { useTasmee } from './tasmeeStore';

const FILTERS: { key: HistoryFilter; label: string }[] = [
  { key: 'all', label: 'tasmee.filterAll' },
  { key: 'pending', label: 'tasmee.filterPending' },
  { key: 'reviewed', label: 'tasmee.filterReviewed' },
  { key: 'revealed', label: 'tasmee.filterRevealed' },
];

const RING = 64;
const R = 26;
const C = 2 * Math.PI * R;

/**
 * Screen 40, the Tasmee' history (design/mobile/screens/40-tasmee-history): this week's sessions, the share of
 * tested ayat recited without revealing a word (ring), reviewed / to review / total time, search by surah or
 * ayah, the four chips, and every finished session. A session opens the design's sheet: duration, revealed
 * words, the share recited without help, the ayat where words were revealed, and "تحديد كمُراجَعة".
 * ADR-040: nothing is judged, so the design's "أخطاء" are the words the user revealed. An ayah in the
 * sheet opens on 37. Hidden: the sheet's "استماع للتسجيل" button, because ayat are recorded one by one on 37, not
 * whole sessions (ADR-046). Interpretations in UI_MAPPING §5.5.
 */
export function TasmeeHistoryScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const results = useTasmee(s => s.results);
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const now = Date.now();
  const stats = historyStats(results, now);
  const list = useMemo(() => filterHistory(results, filter, query), [results, filter, query]);
  const open = results.find(r => r.id === openId) ?? null;

  const reset = () => {
    setFilter('all');
    setQuery('');
  };

  const header = (
    <View style={styles.gap}>
      <View style={[styles.hero, { backgroundColor: colors.primaryContainer }]} testID="tasmee-history-stats">
        <View style={styles.heroTop}>
          <View style={styles.shrink}>
            <AppText variant="labelMd" color={colors.onPrimaryContainer}>
              {t('tasmee.historyLabel')}
            </AppText>
            <AppText variant="headlineLg" color={colors.onPrimary}>
              {t('tasmee.historyTitle')}
            </AppText>
            <AppText variant="bodyMd" color={colors.onPrimaryContainer} testID="tasmee-history-week">
              {weekSessionsLabel(t, stats.weekSessions)}
            </AppText>
          </View>
          <View style={styles.ring} accessible accessibilityLabel={t('tasmee.accuracyA11y', { n: num(stats.percent) })}>
            <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
              <Circle cx={RING / 2} cy={RING / 2} r={R} stroke={colors.onPrimaryContainer} strokeOpacity={0.25} strokeWidth={5} fill="none" />
              <Circle
                cx={RING / 2}
                cy={RING / 2}
                r={R}
                stroke={colors.tertiaryFixed}
                strokeWidth={5}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${C} ${C}`}
                strokeDashoffset={C * (1 - stats.percent / 100)}
                transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
              />
            </Svg>
            <AppText variant="labelMd" color={colors.onPrimary} testID="tasmee-history-percent">
              {t('tasmee.percent', { n: num(stats.percent) })}
            </AppText>
          </View>
        </View>
        <View style={styles.statRow}>
          <Stat value={num(stats.reviewed)} label={t('tasmee.statReviewed')} testID="tasmee-stat-reviewed" />
          <Stat value={num(stats.pending)} label={t('tasmee.statPending')} testID="tasmee-stat-pending" />
          <Stat value={t('tasmee.minutesShort', { n: num(stats.totalMinutes) })} label={t('tasmee.statTime')} testID="tasmee-stat-time" />
        </View>
      </View>

      <View style={[styles.search, { backgroundColor: colors.surfaceContainerLowest, borderColor: colors.border }]}>
        <Icon name="search" size={22} color={colors.onSurfaceVariant} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('tasmee.historySearch')}
          placeholderTextColor={colors.onSurfaceVariant}
          style={[styles.searchInput, { color: colors.textMain }]}
          returnKeyType="search"
          testID="tasmee-history-search"
        />
        {query.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel={t('tasmee.clearSearch')} onPress={() => setQuery('')} hitSlop={8}>
            <Icon name="close" size={20} color={colors.onSurfaceVariant} />
          </Pressable>
        )}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {FILTERS.map(f => {
          const on = f.key === filter;
          const dot = f.key === 'pending' ? colors.gold : f.key === 'reviewed' ? colors.secondary : null;
          return (
            <Pressable
              key={f.key}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => setFilter(f.key)}
              style={[styles.chip, { backgroundColor: on ? colors.primaryContainer : colors.surfaceContainerLow }]}
              testID={`tasmee-filter-${f.key}`}
            >
              {dot && !on && <View style={[styles.dot, { backgroundColor: dot }]} />}
              <AppText variant="labelMd" color={on ? colors.onPrimary : colors.onSurfaceVariant}>
                {t(f.label)}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  const empty =
    results.length === 0 ? (
      <EmptyState title={t('tasmee.noSessionsTitle')} body={t('tasmee.noSessionsBody')} />
    ) : (
      <EmptyState title={t('tasmee.noMatchTitle')} body={t('tasmee.noMatchBody')} action={t('tasmee.showAll')} onAction={reset} />
    );

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top']} testID="tasmee-history">
      <DetailHeader title={t('tasmee.modeHistory')} />
      <FlatList
        data={list}
        keyExtractor={r => r.id}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => <SessionRow item={item} now={now} onPress={() => setOpenId(item.id)} />}
      />
      {open && <SessionSheet result={open} now={now} onClose={() => setOpenId(null)} />}
    </SafeAreaView>
  );
}

function Stat({ value, label, testID }: { value: string; label: string; testID: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.stat}>
      <AppText variant="headlineSm" color={colors.tertiaryFixed} testID={testID}>
        {value}
      </AppText>
      <AppText variant="labelMd" color={colors.onPrimaryContainer}>
        {label}
      </AppText>
    </View>
  );
}

function StatusBadge({ reviewed }: { reviewed: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: reviewed ? colors.secondaryContainer : colors.tertiaryFixed }]}>
      <AppText variant="labelMd" color={reviewed ? colors.onSecondaryContainer : colors.tertiary}>
        {reviewed ? t('tasmee.statusReviewed') : t('tasmee.statusPending')}
      </AppText>
    </View>
  );
}

function SessionRow({ item, now, onPress }: { item: SessionResult; now: number; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const revealed = item.revealedWords > 0;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.row, { backgroundColor: colors.surfaceContainerLowest, borderColor: colors.border }]}
      testID={`tasmee-history-${item.id}`}
    >
      <View style={styles.rowTop}>
        <View style={[styles.rowIcon, { backgroundColor: colors.surfaceContainerLow }]}>
          <Icon name="auto_stories" size={20} color={colors.primary} />
        </View>
        <View style={styles.shrink}>
          <AppText variant="headlineSm" color={colors.onSurface} numberOfLines={1}>
            {t('tasmee.historySurah', { name: surah(item.surah).nameArabic })}
            <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
              {` • ${t('tasmee.historyRange', { from: num(item.from), to: num(item.to) })}`}
            </AppText>
          </AppText>
          <AppText variant="labelMd" color={colors.outline}>
            {dayTimeLabel(t, item.finishedAt, now)}
          </AppText>
        </View>
        <StatusBadge reviewed={isReviewed(item)} />
      </View>
      <View style={styles.between}>
        <View style={styles.row2}>
          <View style={styles.row2}>
            <Icon name="schedule" size={16} color={colors.onSurfaceVariant} />
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {durationLabel(t, item.durationMs)}
            </AppText>
          </View>
          <View style={[styles.countBadge, { backgroundColor: revealed ? colors.errorContainer : colors.surfaceContainer }]}>
            <AppText variant="labelMd" color={revealed ? colors.onErrorContainer : colors.onSurfaceVariant}>
              {revealed ? revealedLabel(t, item.revealedWords) : t('tasmee.noReveal')}
            </AppText>
          </View>
        </View>
        <Icon name="chevron_left" size={18} color={colors.outline} />
      </View>
    </Pressable>
  );
}

function SessionSheet({ result, now, onClose }: { result: SessionResult; now: number; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const reviewed = isReviewed(result);
  const notes = revealNotes(result);
  const toggle = () => {
    useTasmee.getState().toggleReviewed(result.id);
    onClose();
  };
  const review = (ayah: number) => {
    onClose();
    navigation.navigate('TasmeeReview', { surah: result.surah, ayah, resultId: result.id });
  };
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={t('tasmee.closeSheet')} />
      <View style={[styles.sheet, { backgroundColor: colors.surface }]} testID="tasmee-history-sheet">
        <View style={[styles.handle, { backgroundColor: colors.outlineVariant }]} />
        <View style={styles.rowTop}>
          <View style={styles.shrink}>
            <View style={styles.row2}>
              <AppText variant="headlineSm" color={colors.primary}>
                {t('tasmee.historySurah', { name: surah(result.surah).nameArabic })}
              </AppText>
              <StatusBadge reviewed={reviewed} />
            </View>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {`${t('tasmee.historyRange', { from: num(result.from), to: num(result.to) })} • ${dayTimeLabel(t, result.finishedAt, now)}`}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('tasmee.closeSheet')}
            onPress={onClose}
            style={[styles.round, { backgroundColor: colors.surfaceContainer }]}
            testID="tasmee-sheet-close"
          >
            <Icon name="close" size={20} color={colors.onSurfaceVariant} />
          </Pressable>
        </View>
        <View style={styles.sheetStats}>
          <SheetStat label={t('tasmee.sheetDuration')} value={durationLabel(t, result.durationMs)} />
          <SheetStat label={t('tasmee.sheetRevealed')} value={num(result.revealedWords)} testID="tasmee-sheet-revealed" />
          <SheetStat label={t('tasmee.sheetAccuracy')} value={t('tasmee.percent', { n: num(accuracyPercent(result)) })} testID="tasmee-sheet-accuracy" />
        </View>
        <AppText variant="labelMd" color={colors.onSurfaceVariant}>
          {t('tasmee.sheetNotes')}
        </AppText>
        <ScrollView style={styles.notes} contentContainerStyle={styles.gapSm}>
          {notes.length === 0 ? (
            <View style={[styles.note, styles.row2, { backgroundColor: colors.secondaryContainer }]}>
              <Icon name="verified" size={20} color={colors.onSecondaryContainer} />
              <AppText variant="bodyMd" color={colors.onSecondaryContainer} style={styles.shrink}>
                {t('tasmee.noNotes')}
              </AppText>
            </View>
          ) : (
            notes.map(n => (
              <Pressable
                key={n.ayah}
                accessibilityRole="button"
                onPress={() => review(n.ayah)}
                style={[styles.note, { backgroundColor: colors.surfaceContainerLow }]}
                testID={`tasmee-note-${n.ayah}`}
              >
                <AppText variant="labelMd" color={colors.primary}>
                  {t('tasmee.ayahChip', { n: num(n.ayah) })}
                </AppText>
                <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
                  {revealedLabel(t, n.words)}
                </AppText>
              </Pressable>
            ))
          )}
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          onPress={toggle}
          style={[styles.toggle, { backgroundColor: reviewed ? colors.surfaceContainerHigh : colors.primary }]}
          testID="tasmee-toggle-reviewed"
        >
          <Icon name="check_circle" size={20} color={reviewed ? colors.primary : colors.onPrimary} />
          <AppText variant="bodyMd" color={reviewed ? colors.primary : colors.onPrimary}>
            {reviewed ? t('tasmee.markPending') : t('tasmee.markReviewed')}
          </AppText>
        </Pressable>
      </View>
    </Modal>
  );
}

function SheetStat({ label, value, testID }: { label: string; value: string; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.sheetStat, { backgroundColor: colors.surfaceContainerLow }]}>
      <AppText variant="labelMd" color={colors.onSurfaceVariant}>
        {label}
      </AppText>
      <AppText variant="headlineSm" color={colors.primary} testID={testID}>
        {value}
      </AppText>
    </View>
  );
}

function EmptyState({ title, body, action, onAction }: { title: string; body: string; action?: string; onAction?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty} testID="tasmee-history-empty">
      <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceContainerLow }]}>
        <Icon name="menu_book" size={32} color={colors.primary} />
      </View>
      <AppText variant="headlineSm" color={colors.primary}>
        {title}
      </AppText>
      <AppText variant="bodyMd" color={colors.onSurfaceVariant} style={styles.center}>
        {body}
      </AppText>
      {action && onAction && (
        <Pressable accessibilityRole="button" onPress={onAction} style={[styles.emptyButton, { backgroundColor: colors.primaryContainer }]} testID="tasmee-history-reset">
          <AppText variant="bodyMd" color={colors.onPrimary}>
            {action}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing.margin, gap: spacing.md, paddingBottom: spacing.xl },
  gap: { gap: spacing.md, marginBottom: spacing.sm },
  gapSm: { gap: spacing.sm },
  shrink: { flex: 1, flexShrink: 1 },
  center: { textAlign: 'center' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  row2: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  hero: { borderRadius: radii.xl, padding: spacing.lg, gap: spacing.md, overflow: 'hidden' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  statRow: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: radii.md, paddingVertical: spacing.sm, gap: 2 },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.full, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.md, height: 52 },
  searchInput: { flex: 1, textAlign: 'right' },
  chips: { gap: spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.full },
  dot: { width: 8, height: 8, borderRadius: 4 },
  row: { borderRadius: radii.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md, gap: spacing.sm },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  rowIcon: { width: 40, height: 40, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  badge: { paddingHorizontal: spacing.sm + 2, paddingVertical: 4, borderRadius: radii.full },
  countBadge: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radii.sm },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, padding: spacing.margin, gap: spacing.md, maxHeight: '80%' },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  sheetStats: { flexDirection: 'row', gap: spacing.sm },
  sheetStat: { flex: 1, alignItems: 'center', borderRadius: radii.md, paddingVertical: spacing.sm, gap: 2 },
  notes: { flexGrow: 0 },
  note: { borderRadius: radii.md, padding: spacing.sm, gap: 2 },
  toggle: { height: 52, borderRadius: radii.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  emptyButton: { marginTop: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm + 2, borderRadius: radii.full },
});
