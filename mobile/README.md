# NOOR mobile

React Native 0.88 (bare workflow, New Architecture, Hermes), TypeScript. **Android first** (ADR-001); the `ios/` folder
is kept as generated but is not built or released in v1.

## Structure
```
src/
  app/        App root, navigation (root stack + 5 tabs), theme (tokens from design/mobile/DESIGN.md)
  features/   auth (screen 31, session, API calls), onboarding (splash 28, welcome 29)
  api/        openapi-fetch client + types generated from the backend OpenAPI document
  shared/     ui kit (Icon, AppText, Button, TextField), i18n (Arabic), config & feature flags, storage
  assets/     images (emblem)
android/app/src/main/assets/fonts/   IBM Plex Sans Arabic, Amiri, Inter, Material Symbols (subset) + licences
```

## Rules that apply here
- **Approved designs are the source of truth** (`design/mobile/screens`). Do not invent UI for missing screens.
  Tabs whose designs belong to later phases show a plain development placeholder.
- **No Quranic text in code or assets.** It comes from the verified content package (Phase 2, D-02). Screen 28's
  verse slots stay empty until then.
- **Guests have no server identity.** The app works fully without signing in. Only registered users get tokens:
  the access token is kept in memory, and the refresh token in the Android Keystore (when "remember me" is on).
- Icons: only icons present in the approved designs are in the bundled Material Symbols subset
  (`src/shared/ui/iconCodepoints.ts`). Regenerate the subset when an approved design adds an icon.

## Run on a phone
1. Enable USB debugging on the phone and connect it (`adb devices` should list it).
2. Start the backend API (`dotnet run --project backend/src/Hosts/Noor.Api`, port 5080).
3. `npm run android:device`. This forwards the phone's `localhost:5080` to the PC (`adb reverse`) and installs the debug build.

## Scripts
| Script | Purpose |
|---|---|
| `npm run verify` | Lint, type-check and unit tests (what CI runs) |
| `npm run api:export` / `npm run api:generate` | Refresh the OpenAPI document from a running API and regenerate `src/api/generated/mobile.d.ts` |
| `npm run android:device` | Build, install and start on a connected phone |
