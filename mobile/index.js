/**
 * @format
 */

import { AppRegistry } from 'react-native';
import notifee from '@notifee/react-native';
import App from './src/app/App';
import {
  handleNotificationEvent,
  rescheduleAdhan,
  scheduleTestAdhan,
} from './src/features/notifications/adhanScheduler';
import TrackPlayer from 'react-native-track-player';
import { name as appName } from './app.json';
import { PlaybackService } from './src/features/audio/playerController';

// Runs headless when an adhan is delivered while the app is closed, to keep the alarm plan topped up.
notifee.onBackgroundEvent(handleNotificationEvent);

// Recitation playback (ADR-039): remote controls and repeat rules, also with the screen off.
TrackPlayer.registerPlaybackService(() => PlaybackService);

if (__DEV__) {
  // Device checks from the debugger; never part of a release build.
  global.__noorTestAdhan = scheduleTestAdhan;
  global.__noorRescheduleAdhan = rescheduleAdhan;
}

AppRegistry.registerComponent(appName, () => App);
