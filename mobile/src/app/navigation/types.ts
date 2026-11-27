export type RootStackParamList = {
  Splash: undefined;
  Welcome: undefined;
  /** Sign-in during first-launch onboarding (31). A separate route from `Auth` so that finishing onboarding
   *  replaces the stack with Main instead of keeping the user on a same-named route. */
  OnboardingAuth: undefined;
  /** Sign-in opened later from inside the app (31, presented modally). */
  Auth: undefined;
  /** Screen 32, step 1 of 2 (location). Shown once, after the welcome flow, to guests and signed-in users. */
  LocationOnboarding: undefined;
  /** Screen 30, step 2 of 2 (notifications). Shown once, after the location step. */
  NotificationsOnboarding: undefined;
  /** Manual city picker linked from 32/03/23/26: no approved design yet (UI_MAPPING gap M14). */
  CityPicker: undefined;
  Main: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Quran: undefined;
  Shorts: undefined;
  Adhkar: undefined;
  Profile: undefined;
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
