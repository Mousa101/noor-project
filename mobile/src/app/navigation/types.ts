export type RootStackParamList = {
  Splash: undefined;
  Welcome: undefined;
  /** Sign-in during first-launch onboarding (31). A separate route from `Auth` so that finishing onboarding
   *  replaces the stack with Main instead of keeping the user on a same-named route. */
  OnboardingAuth: undefined;
  /** Sign-in opened later from inside the app (31, presented modally). */
  Auth: undefined;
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
