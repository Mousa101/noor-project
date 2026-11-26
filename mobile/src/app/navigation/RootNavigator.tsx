import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AuthScreen } from '../../features/auth/AuthScreen';
import { useSession } from '../../features/auth/sessionStore';
import { useOnboarding } from '../../features/onboarding/onboardingStore';
import { SplashScreen } from '../../features/onboarding/SplashScreen';
import { WelcomeScreen } from '../../features/onboarding/WelcomeScreen';
import { MainTabs } from './MainTabs';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

/**
 * First launch: Splash (28) → Welcome (29) → Auth (31) or straight in as a guest → Main.
 * Later launches go Splash → Main. Location (32) and notification (30) onboarding join in Phase 3.
 * Guests never need an account to reach Main (ADR-004).
 */
export function RootNavigator() {
  const status = useSession(s => s.status);
  const onboarded = useOnboarding(s => s.completed);
  const completeOnboarding = useOnboarding(s => s.complete);

  if (status === 'restoring') {
    return <SplashScreen />;
  }

  const showOnboarding = !onboarded && status === 'guest';

  return (
    <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade' }}>
      {showOnboarding ? (
        <>
          <Stack.Screen name="Welcome">
            {({ navigation }) => (
              <WelcomeScreen onSignIn={() => navigation.navigate('OnboardingAuth')} onExploreAsGuest={completeOnboarding} />
            )}
          </Stack.Screen>
          <Stack.Screen name="OnboardingAuth">
            {() => <AuthScreen onAuthenticated={completeOnboarding} onContinueAsGuest={completeOnboarding} />}
          </Stack.Screen>
        </>
      ) : (
        <>
          <Stack.Screen name="Main" component={MainTabs} />
          <Stack.Screen name="Auth" options={{ presentation: 'modal', animation: 'slide_from_bottom' }}>
            {({ navigation }) => (
              <AuthScreen onAuthenticated={() => navigation.goBack()} onContinueAsGuest={() => navigation.goBack()} />
            )}
          </Stack.Screen>
        </>
      )}
    </Stack.Navigator>
  );
}
