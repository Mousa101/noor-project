import React, { useEffect, useState } from 'react';
import { StatusBar } from 'react-native';
import { DefaultTheme, NavigationContainer, Theme as NavigationTheme } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import '../shared/i18n/i18n';
import { authService } from '../features/auth/authService';
import { useAdhanScheduling } from '../features/notifications/useAdhanScheduling';
import { SplashScreen } from '../features/onboarding/SplashScreen';
import { navigationRef, openPressedReminder, useReminderLink } from './navigation/reminderLink';
import { RootNavigator } from './navigation/RootNavigator';
import { ThemeProvider, useTheme } from './theme/ThemeProvider';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 2, staleTime: 60_000 },
    mutations: { retry: false },
  },
});

/** Minimum time the splash (28) stays visible, so it does not flash on fast devices. */
export const MIN_SPLASH_MS = 900;

const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

export default function App() {
  const [ready, setReady] = useState(false);
  useAdhanScheduling();

  useEffect(() => {
    // restore() never rejects for expected failures (offline, expired session): it falls back to guest.
    Promise.allSettled([authService.restore(), delay(MIN_SPLASH_MS)]).then(() => setReady(true));
  }, []);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>{ready ? <ThemedNavigation /> : <SplashScreen />}</ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

function ThemedNavigation() {
  const { colors, scheme } = useTheme();
  useReminderLink();
  const navigationTheme: NavigationTheme = {
    ...DefaultTheme,
    dark: scheme === 'dark',
    colors: {
      ...DefaultTheme.colors,
      primary: colors.primaryAction,
      background: colors.canvas,
      card: colors.surfaceCard,
      text: colors.textMain,
      border: colors.border,
      notification: colors.gold,
    },
  };

  return (
    <NavigationContainer ref={navigationRef} theme={navigationTheme} onReady={openPressedReminder} onStateChange={openPressedReminder}>
      <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <RootNavigator />
    </NavigationContainer>
  );
}
