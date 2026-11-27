/* eslint-env jest */

// In-memory keychain: tests must never touch real secure storage.
jest.mock('react-native-keychain', () => {
  let stored = null;
  return {
    ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'AccessibleWhenUnlockedThisDeviceOnly' },
    setGenericPassword: jest.fn(async (username, password) => {
      stored = { username, password, service: 'test' };
      return { service: 'test', storage: 'test' };
    }),
    getGenericPassword: jest.fn(async () => stored ?? false),
    resetGenericPassword: jest.fn(async () => {
      stored = null;
      return true;
    }),
  };
});

// In-memory MMKV.
jest.mock('react-native-mmkv', () => ({
  createMMKV: () => {
    const map = new Map();
    return {
      set: (k, v) => map.set(k, v),
      getString: k => map.get(k),
      getBoolean: k => map.get(k),
      getNumber: k => map.get(k),
      contains: k => map.has(k),
      remove: k => map.delete(k),
      clearAll: () => map.clear(),
      getAllKeys: () => [...map.keys()],
    };
  },
}));

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// Geolocation: tests set the next result with `require('@react-native-community/geolocation').__setNext(...)`.
jest.mock('@react-native-community/geolocation', () => {
  let next = { coords: { latitude: 31.95, longitude: 35.93 } };
  return {
    setRNConfiguration: jest.fn(),
    getCurrentPosition: jest.fn((success, error) => (next instanceof Error ? error(next) : success(next))),
    __setNext: value => {
      next = value;
    },
  };
});

// Notifee: in-memory trigger store. Tests read `__triggers()` and set permission with `__setSettings(...)`.
jest.mock('@notifee/react-native', () => {
  const triggers = new Map();
  const AUTHORIZED = 1;
  const DENIED = 0;
  const ENABLED = 1;
  const DISABLED = 0;
  let settings = { authorizationStatus: AUTHORIZED, android: { alarm: ENABLED } };
  const api = {
    getNotificationSettings: jest.fn(async () => settings),
    requestPermission: jest.fn(async () => settings),
    createChannel: jest.fn(async channel => channel.id),
    deleteChannel: jest.fn(async () => undefined),
    createTriggerNotification: jest.fn(async (notification, trigger) => {
      triggers.set(notification.id, { notification, trigger });
      return notification.id;
    }),
    getTriggerNotificationIds: jest.fn(async () => [...triggers.keys()]),
    cancelTriggerNotifications: jest.fn(async ids => ids.forEach(id => triggers.delete(id))),
    openAlarmPermissionSettings: jest.fn(async () => undefined),
    onForegroundEvent: jest.fn(() => () => undefined),
    onBackgroundEvent: jest.fn(),
    __triggers: () => [...triggers.values()],
    __reset: () => {
      triggers.clear();
      settings = { authorizationStatus: AUTHORIZED, android: { alarm: ENABLED } };
    },
    __setSettings: value => {
      settings = value;
    },
  };
  return {
    __esModule: true,
    default: api,
    AuthorizationStatus: { DENIED, AUTHORIZED, PROVISIONAL: 2, NOT_DETERMINED: -1 },
    AndroidNotificationSetting: { NOT_SUPPORTED: -1, DISABLED, ENABLED },
    AndroidImportance: { DEFAULT: 3, HIGH: 4 },
    AndroidVisibility: { PRIVATE: 0, PUBLIC: 1 },
    AndroidCategory: { REMINDER: 'reminder', ALARM: 'alarm' },
    AlarmType: { SET: 0, SET_AND_ALLOW_WHILE_IDLE: 1, SET_EXACT: 2, SET_EXACT_AND_ALLOW_WHILE_IDLE: 3, SET_ALARM_CLOCK: 4 },
    TriggerType: { TIMESTAMP: 0, INTERVAL: 1 },
    EventType: { UNKNOWN: -1, DISMISSED: 0, PRESS: 1, ACTION_PRESS: 2, DELIVERED: 3 },
  };
});
