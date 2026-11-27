import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AuthScreen } from '../../features/auth/AuthScreen';
import { useSession } from '../../features/auth/sessionStore';
import { LocationOnboardingScreen } from '../../features/location/LocationOnboardingScreen';
import { useOnboarding } from '../../features/onboarding/onboardingStore';
import { SplashScreen } from '../../features/onboarding/SplashScreen';
import { WelcomeScreen } from '../../features/onboarding/WelcomeScreen';
import { PendingDesign } from '../../shared/ui/PendingDesign';
import { useTranslation } from 'react-i18next';
import { MainTabs } from './MainTabs';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

/**
 * First launch: Splash (28) → Welcome (29) → Auth (31) or straight in as a guest → Location (32) → Main.
 * Later launches go Splash → Main. Location (32) is also shown once to existing installs that never answered it.
 * Notification onboarding (30, step 2 of 2) joins when local alarm scheduling exists.
 * Guests never need an account to reach Main (ADR-004).
 */
export function RootNavigator() {
  const status = useSession(s => s.status);
  const onboarded = useOnboarding(s => s.completed);
  const completeOnboarding = useOnboarding(s => s.complete);
  const locationStepDone = useOnboarding(s => s.locationStepDone);
  const completeLocationStep = useOnboarding(s => s.completeLocationStep);
  const { t } = useTranslation();

  if (status === 'restoring') {
    return <SplashScreen />;
  }

  const showOnboarding = !onboarded && status === 'guest';
  const showLocationStep = !showOnboarding && !locationStepDone;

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
      ) : showLocationStep ? (
        <>
          <Stack.Screen name="LocationOnboarding">
            {({ navigation }) => (
              <LocationOnboardingScreen
                onDone={completeLocationStep}
                onLater={completeLocationStep}
                onChooseCityManually={() => navigation.navigate('CityPicker')}
              />
            )}
          </Stack.Screen>
          <Stack.Screen
            name="CityPicker"
            options={{ headerShown: true, title: t('location.manual'), animation: 'slide_from_left' }}>
            {() => <PendingDesign gapRef="M14" />}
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
