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
    getInitialNotification: jest.fn(async () => null),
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

// react-native-track-player (ADR-039): an in-memory queue so the player controller can be tested without native code.
jest.mock('react-native-track-player', () => {
  const state = { queue: [], index: undefined, playing: false, rate: 1, position: 0 };
  const listeners = {};
  const api = {
    __state: state,
    __reset: () => Object.assign(state, { queue: [], index: undefined, playing: false, rate: 1, position: 0 }),
    setupPlayer: jest.fn(async () => {}),
    updateOptions: jest.fn(async () => {}),
    registerPlaybackService: jest.fn(),
    addEventListener: jest.fn((event, fn) => {
      listeners[event] = fn;
      return { remove: jest.fn() };
    }),
    reset: jest.fn(async () => Object.assign(state, { queue: [], index: undefined, playing: false })),
    add: jest.fn(async tracks => {
      state.queue.push(...tracks);
    }),
    skip: jest.fn(async (index, position = 0) => {
      state.index = index;
      state.position = position;
    }),
    skipToNext: jest.fn(async () => {}),
    skipToPrevious: jest.fn(async () => {}),
    play: jest.fn(async () => {
      state.playing = true;
    }),
    pause: jest.fn(async () => {
      state.playing = false;
    }),
    seekBy: jest.fn(async s => {
      state.position += s;
    }),
    seekTo: jest.fn(async s => {
      state.position = s;
    }),
    setRate: jest.fn(async r => {
      state.rate = r;
    }),
    getQueue: jest.fn(async () => state.queue),
  };
  return {
    __esModule: true,
    default: api,
    Event: {
      RemotePlay: 'remote-play',
      RemotePause: 'remote-pause',
      RemoteNext: 'remote-next',
      RemotePrevious: 'remote-previous',
      RemoteSeek: 'remote-seek',
      PlaybackActiveTrackChanged: 'playback-active-track-changed',
      PlaybackQueueEnded: 'playback-queue-ended',
    },
    Capability: { Play: 0, Pause: 1, SkipToNext: 2, SkipToPrevious: 3, SeekTo: 4 },
    AppKilledPlaybackBehavior: { StopPlaybackAndRemoveNotification: 'stop-playback-and-remove-notification' },
    useActiveTrack: () => (state.index === undefined ? undefined : state.queue[state.index]),
    useIsPlaying: () => ({ playing: state.playing, bufferingDuringPlay: false }),
    useProgress: () => ({ position: state.position, duration: 30, buffered: 30 }),
  };
});

// whisper.rn (ADR-040 voice reveal): native only. Tests drive the recogniser through its listener instead.
jest.mock('whisper.rn/index', () => ({
  initWhisper: jest.fn(async () => ({
    transcribeData: jest.fn(() => ({
      stop: jest.fn(),
      promise: Promise.resolve({ result: '', language: 'ar', segments: [], isAborted: false }),
    })),
    release: jest.fn(),
  })),
}));

// react-native-video (ADR-042): a host view that exposes its props, with a seek that tests can read.
jest.mock('react-native-video', () => {
  const React = require('react');
  const { View } = require('react-native');
  const seek = jest.fn();
  const Video = React.forwardRef((props, ref) => {
    React.useImperativeHandle(ref, () => ({ seek }));
    return React.createElement(View, props);
  });
  return { __esModule: true, default: Video, __seek: seek };
});
