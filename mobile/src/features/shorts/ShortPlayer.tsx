import React, { useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import Video from 'react-native-video';
import { palette, radii, spacing } from '../../app/theme/tokens';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import { Pressable } from '../../shared/ui/Pressable';
import { type Short, fetchPlayback, recordView } from './shortsApi';
import { VIEW_SECONDS, clock } from './shortsModel';

const c = palette.light;

/**
 * The player card of screen 16: nothing is loaded until play is touched. The short is upright while the card is wide,
 * so it is shown whole over its blurred poster. Full screen continues from the same position.
 */
export function ShortPlayer({
  short,
  playing,
  onPlaying,
  onPosition,
}: {
  short: Short;
  playing: boolean;
  onPlaying: (playing: boolean) => void;
  /** Seconds played so far, for a report (22). */
  onPosition?: (seconds: number) => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const retried = useRef(false);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [full, setFull] = useState(false);
  const [muted, setMuted] = useState(false);
  const [position, setPosition] = useState(0);
  /** Where a newly mounted player starts (ms): set when full screen opens or closes, and after the end. */
  const [start, setStart] = useState(0);
  const [run, setRun] = useState(0);

  const playback = useQuery({
    queryKey: ['shorts', 'playback', short.id],
    queryFn: () => fetchPlayback(short.id),
    enabled: started,
    staleTime: 4 * 60_000,
    gcTime: 0,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  const broken = failed || playback.isError;

  const toggle = () => {
    if (broken) {
      retried.current = false;
      setFailed(false);
      playback.refetch();
      onPlaying(true);
      return;
    }
    setStarted(true);
    onPlaying(!playing);
  };

  const switchFull = (on: boolean) => {
    setStart(Math.round(position * 1000));
    setFull(on);
  };

  const video = started && playback.data && !broken && (
    <Video
      key={`${full}-${run}`}
      source={{ uri: playback.data, type: 'm3u8', startPosition: start }}
      style={StyleSheet.absoluteFill}
      resizeMode="contain"
      paused={!playing}
      muted={muted}
      progressUpdateInterval={250}
      onProgress={p => {
        setPosition(p.currentTime);
        onPosition?.(p.currentTime);
        if (p.currentTime >= VIEW_SECONDS) {
          recordView(short.id);
        }
      }}
      onEnd={() => {
        recordView(short.id);
        onPlaying(false);
        setPosition(0);
        setStart(0);
        setRun(r => r + 1);
      }}
      onError={() => {
        // Most often an expired link: ask for a new one once, then offer a retry.
        if (retried.current) {
          setFailed(true);
          onPlaying(false);
          return;
        }
        retried.current = true;
        setStart(Math.round(position * 1000));
        playback.refetch();
      }}
      testID="details-video"
    />
  );

  const controls = (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? t('shorts.pauseA11y') : t('shorts.playA11y')} onPress={toggle} style={[StyleSheet.absoluteFill, styles.center]} testID="details-play">
        {broken ? (
          <View style={styles.message}>
            <Icon name="cloud_off" size={22} color={c.tertiaryFixed} />
            <AppText variant="labelMd" color={c.onPrimary} align="center">
              {t('shorts.videoFailed')}
            </AppText>
          </View>
        ) : started && playback.isPending ? (
          <ActivityIndicator color={c.onPrimary} />
        ) : (
          !playing && (
            <View style={styles.play}>
              <Icon name="play_arrow" size={32} filled color={c.primary} />
            </View>
          )
        )}
      </Pressable>
      <View style={[styles.bottom, full && { bottom: insets.bottom + spacing.sm }]} pointerEvents="box-none">
        <View style={styles.time} pointerEvents="none">
          <AppText variant="labelMd" color={c.onSurface} testID="details-time">
            {started && position > 0 ? `${clock(position)} / ${clock(short.durationMs / 1000)}` : clock(short.durationMs / 1000)}
          </AppText>
        </View>
        <View style={styles.row}>
          <Pressable accessibilityRole="switch" accessibilityLabel={t('shorts.soundA11y')} accessibilityState={{ checked: !muted }} onPress={() => setMuted(m => !m)} hitSlop={6} style={[styles.control, muted && styles.off]} testID="details-sound">
            <Icon name={muted ? 'volume_down' : 'volume_up'} size={20} color={c.onPrimary} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={full ? t('shorts.exitFullA11y') : t('shorts.fullA11y')} onPress={() => switchFull(!full)} hitSlop={6} style={styles.control} testID="details-fullscreen">
            <Icon name={full ? 'close' : 'fullscreen'} size={20} color={c.onPrimary} />
          </Pressable>
        </View>
      </View>
    </>
  );

  const lines = Math.min(short.width, short.height);
  return (
    <View style={styles.card} testID="details-player">
      {short.posterUrl && (
        <>
          <Image source={{ uri: short.posterUrl }} style={[StyleSheet.absoluteFill, styles.backdrop]} resizeMode="cover" blurRadius={12} accessibilityIgnoresInvertColors />
          {(!started || full) && <Image source={{ uri: short.posterUrl }} style={StyleSheet.absoluteFill} resizeMode="contain" accessibilityIgnoresInvertColors />}
        </>
      )}
      {!full && video}
      {lines >= 720 && (
        <View style={styles.quality} pointerEvents="none">
          <AppText variant="labelNumeric" color={c.onPrimary}>{`HD ${lines}`}</AppText>
        </View>
      )}
      {!full && controls}
      <Modal visible={full} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => switchFull(false)}>
        <View style={styles.full} testID="details-full">
          {full && video}
          {full && controls}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', aspectRatio: 16 / 9, overflow: 'hidden', backgroundColor: c.primary },
  full: { flex: 1, backgroundColor: c.primary },
  backdrop: { opacity: 0.5 },
  center: { alignItems: 'center', justifyContent: 'center' },
  play: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: c.secondaryContainer },
  message: { alignItems: 'center', gap: spacing.xs, borderRadius: radii.md, padding: spacing.md, backgroundColor: 'rgba(23, 60, 50, 0.9)' },
  quality: { position: 'absolute', top: spacing.sm, start: spacing.sm, borderRadius: radii.full, paddingHorizontal: spacing.sm, paddingVertical: 2, backgroundColor: 'rgba(0, 38, 29, 0.8)' },
  bottom: { position: 'absolute', bottom: spacing.sm, start: spacing.sm, end: spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  time: { borderRadius: radii.full, paddingHorizontal: spacing.sm, paddingVertical: 2, backgroundColor: 'rgba(228, 226, 220, 0.9)' },
  row: { flexDirection: 'row', gap: spacing.sm },
  control: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0, 38, 29, 0.6)' },
  off: { opacity: 0.6 },
});
