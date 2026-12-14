module.exports = {
  preset: '@react-native/jest-preset',
  // The first render in a suite loads the whole Quran file: over 5 s when every suite runs at once.
  testTimeout: 20_000,
  setupFiles: ['./jest.setup.js'],
  // ESM-only packages that must be transformed by Babel.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|react-native-.*|openapi-fetch|zustand|i18next|react-i18next)/)',
  ],
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/'],
};
