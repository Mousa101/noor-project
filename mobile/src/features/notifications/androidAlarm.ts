import { AlarmType, type TimestampTrigger, TriggerType } from '@notifee/react-native';

/**
 * Android look of every NOOR notification. The small icon must be single-colour (Android tints it), so it is the
 * mosque symbol from screen 32 (res/drawable-*dpi/ic_stat_noor); the full-colour emblem is the large icon.
 * Both are Android resources by name, never `require(...)`: Notifee loads the large icon before it shows anything, and
 * in a debug build a required image comes from the computer, which held an adhan back for almost three minutes (ADR-045).
 */
export const ANDROID_LOOK = {
  smallIcon: 'ic_stat_noor',
  color: '#406654',
  largeIcon: 'noor_emblem',
  circularLargeIcon: false,
} as const;

/**
 * An alarm at `time`. With exact alarms allowed it is an alarm-clock alarm: the only kind Android delivers on time in
 * deep sleep; the weaker "allow while idle" kind was held until the app was opened (ADR-045). It shows Android's small
 * alarm symbol in the status bar. Without the permission the alarm is inexact, never silence.
 */
export function alarmAt(time: Date, exact: boolean): TimestampTrigger {
  return {
    type: TriggerType.TIMESTAMP,
    timestamp: time.getTime(),
    alarmManager: { type: exact ? AlarmType.SET_ALARM_CLOCK : AlarmType.SET_AND_ALLOW_WHILE_IDLE },
  };
}
