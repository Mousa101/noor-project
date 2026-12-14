import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AuthScreen } from '../../features/auth/AuthScreen';
import { useSession } from '../../features/auth/sessionStore';
import { LocationOnboardingScreen } from '../../features/location/LocationOnboardingScreen';
import { NotificationsScreen } from '../../features/notifications/NotificationsScreen';
import { NotificationsOnboardingScreen } from '../../features/notifications/NotificationsOnboardingScreen';
import { useOnboarding } from '../../features/onboarding/onboardingStore';
import { SplashScreen } from '../../features/onboarding/SplashScreen';
import { WelcomeScreen } from '../../features/onboarding/WelcomeScreen';
import { QiblaScreen } from '../../features/qibla/QiblaScreen';
import { TasbeehScreen } from '../../features/tasbeeh/TasbeehScreen';
import { AdhkarChapterScreen } from '../../features/adhkar/AdhkarChapterScreen';
import { AdhkarReaderScreen } from '../../features/adhkar/AdhkarReaderScreen';
import { AdhkarRemindersScreen } from '../../features/adhkar/AdhkarRemindersScreen';
import { HisnIndexScreen } from '../../features/adhkar/HisnIndexScreen';
import { MushafReaderScreen } from '../../features/quran/MushafReaderScreen';
import { PrayerTimesScreen } from '../../features/prayer/PrayerTimesScreen';
import { JourneyScreen } from '../../features/quran/JourneyScreen';
import { TafsirScreen } from '../../features/tafsir/TafsirScreen';
import { PlayerScreen } from '../../features/audio/PlayerScreen';
import { RecitersScreen } from '../../features/audio/RecitersScreen';
import { TasmeeAnalyticsScreen } from '../../features/tasmee/TasmeeAnalyticsScreen';
import { TasmeeReviewScreen } from '../../features/tasmee/TasmeeReviewScreen';
import { TasmeeHistoryScreen } from '../../features/tasmee/TasmeeHistoryScreen';
import { TasmeeHubScreen } from '../../features/tasmee/TasmeeHubScreen';
import { TasmeeRandomScreen } from '../../features/tasmee/TasmeeRandomScreen';
import { TasmeeRepeatScreen } from '../../features/tasmee/TasmeeRepeatScreen';
import { TasmeeRangeScreen } from '../../features/tasmee/TasmeeRangeScreen';
import { TasmeeSessionScreen } from '../../features/tasmee/TasmeeSessionScreen';
import { TasmeeSetupScreen } from '../../features/tasmee/TasmeeSetupScreen';
import { TasmeeSummaryScreen } from '../../features/tasmee/TasmeeSummaryScreen';
import { CreatorScreen } from '../../features/shorts/CreatorScreen';
import { CreatorShortsScreen } from '../../features/shorts/CreatorShortsScreen';
import { ReportScreen } from '../../features/shorts/ReportScreen';
import { SavedScreen } from '../../features/shorts/SavedScreen';
import { ShortDetailsScreen } from '../../features/shorts/ShortDetailsScreen';
import { ShortsFeedScreen } from '../../features/shorts/ShortsFeedScreen';
import { SettingsScreen } from '../../features/settings/SettingsScreen';
import { PendingDesign } from '../../shared/ui/PendingDesign';
import { PhasePlaceholder } from '../../shared/ui/PhasePlaceholder';
import { useTranslation } from 'react-i18next';
import { MainTabs } from './MainTabs';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

/**
 * First launch: Splash (28) → Welcome (29) → Auth (31) or straight in as a guest → Location (32, step 1/2)
 * → Notifications (30, step 2/2) → Main. Later launches go Splash → Main. Each step is also shown once to
 * existing installs that never answered it.
 * Guests never need an account to reach Main (ADR-004).
 */
export function RootNavigator() {
  const status = useSession(s => s.status);
  const onboarded = useOnboarding(s => s.completed);
  const completeOnboarding = useOnboarding(s => s.complete);
  const locationStepDone = useOnboarding(s => s.locationStepDone);
  const completeLocationStep = useOnboarding(s => s.completeLocationStep);
  const notificationStepDone = useOnboarding(s => s.notificationStepDone);
  const completeNotificationStep = useOnboarding(s => s.completeNotificationStep);
  const { t } = useTranslation();

  if (status === 'restoring') {
    return <SplashScreen />;
  }

  const showOnboarding = !onboarded && status === 'guest';
  const showLocationStep = !showOnboarding && !locationStepDone;
  const showNotificationStep = !showOnboarding && !showLocationStep && !notificationStepDone;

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
      ) : showNotificationStep ? (
        <Stack.Screen name="NotificationsOnboarding">
          {() => <NotificationsOnboardingScreen onDone={completeNotificationStep} />}
        </Stack.Screen>
      ) : (
        <>
          <Stack.Screen name="Main" component={MainTabs} />
          <Stack.Screen name="LocationSettings" options={{ animation: 'slide_from_left' }}>
            {({ navigation }) => (
              <LocationOnboardingScreen
                onDone={() => navigation.goBack()}
                onLater={() => navigation.goBack()}
                onChooseCityManually={() => navigation.navigate('CityPicker')}
              />
            )}
          </Stack.Screen>
          <Stack.Screen
            name="CityPicker"
            options={{ headerShown: true, title: t('location.manual'), animation: 'slide_from_left' }}>
            {() => <PendingDesign gapRef="M14" />}
          </Stack.Screen>
          <Stack.Screen name="Qibla" component={QiblaScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="Tasbeeh" component={TasbeehScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="AdhkarReader" component={AdhkarReaderScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="MushafReader" component={MushafReaderScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="Tafsir" component={TafsirScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="Reciters" component={RecitersScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="Player" component={PlayerScreen} options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="TasmeeHub" component={TasmeeHubScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="TasmeeRange" component={TasmeeRangeScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="TasmeeSetup" component={TasmeeSetupScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="TasmeeSession" component={TasmeeSessionScreen} options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
          <Stack.Screen name="TasmeeSummary" component={TasmeeSummaryScreen} options={{ animation: 'fade' }} />
          <Stack.Screen name="TasmeeReview" component={TasmeeReviewScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="TasmeeHistory" component={TasmeeHistoryScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="TasmeeAnalytics" component={TasmeeAnalyticsScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="TasmeeRepeat" component={TasmeeRepeatScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="TasmeeRandom" component={TasmeeRandomScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="ShortsFeed" component={ShortsFeedScreen} options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="ShortDetails" component={ShortDetailsScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="Creator" component={CreatorScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="CreatorShorts" component={CreatorShortsScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="Report" component={ReportScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="Saved" component={SavedScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="Settings" component={SettingsScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="Journey" component={JourneyScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="PrayerTimes" component={PrayerTimesScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="AdhkarReminders" component={AdhkarRemindersScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="HisnIndex" component={HisnIndexScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="AdhkarChapter" component={AdhkarChapterScreen} options={{ animation: 'slide_from_left' }} />
          <Stack.Screen name="Pending" options={({ route }) => ({ headerShown: true, title: route.params.title })}>
            {({ route }) => (
              <PhasePlaceholder title={route.params.title} phase={route.params.phase} designRef={route.params.designRef} />
            )}
          </Stack.Screen>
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
