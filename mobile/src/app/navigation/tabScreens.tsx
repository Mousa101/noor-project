import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { spacing } from '../theme/tokens';
import { authService } from '../../features/auth/authService';
import { useSession } from '../../features/auth/sessionStore';
import { Button } from '../../shared/ui/Button';
import { PhasePlaceholder } from '../../shared/ui/PhasePlaceholder';

// Each tab's approved design is implemented in a later phase (IMPLEMENTATION_ROADMAP). Until then the tabs show
// a plain development placeholder that names the phase and the design it stands in for.

export function HomeTab() {
  const { t } = useTranslation();
  return <PhasePlaceholder title={t('tabs.home')} phase={3} designRef="01-home" />;
}

export function QuranTab() {
  const { t } = useTranslation();
  return <PhasePlaceholder title={t('tabs.quran')} phase={2} designRef="04-surah-index" />;
}

export function ShortsTab() {
  const { t } = useTranslation();
  return <PhasePlaceholder title={t('tabs.shorts')} phase={5} designRef="20-shorts-library" />;
}

export function AdhkarTab() {
  const { t } = useTranslation();
  return <PhasePlaceholder title={t('tabs.adhkar')} phase={3} designRef="10-adhkar-home" />;
}

/**
 * Profile (27) and its guest variant (M5) are Phase 4. In development builds the placeholder offers sign-in /
 * sign-out so the Phase 1 auth flow can be exercised on a device; release builds show the placeholder only.
 */
export function ProfileTab() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const status = useSession(s => s.status);
  const user = useSession(s => s.user);

  return (
    <View style={styles.root}>
      <PhasePlaceholder title={user ? user.displayName : t('tabs.profile')} phase={4} designRef="27-profile" />
      {__DEV__ && (
        <View style={styles.devActions}>
          {status === 'registered' ? (
            <Button testID="dev-logout" label="Dev: sign out" variant="secondary" onPress={() => authService.logout()} />
          ) : (
            <Button testID="dev-signin" label="Dev: sign in" variant="secondary" onPress={() => navigation.navigate('Auth')} />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  devActions: { position: 'absolute', bottom: spacing.lg, left: spacing.lg, right: spacing.lg },
});
