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
