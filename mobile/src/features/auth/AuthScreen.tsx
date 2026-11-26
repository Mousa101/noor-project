import React, { useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInputInstance, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { featureFlags } from '../../shared/config/config';
import { AppText } from '../../shared/ui/AppText';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';
import { IconName } from '../../shared/ui/iconCodepoints';
import { TextField } from '../../shared/ui/TextField';
import { AuthError, authService } from './authService';
import { validateAuthForm, AuthMode, FieldErrors } from './validation';

const emblem = require('../../assets/images/noor-emblem.png');

interface AuthScreenProps {
  onAuthenticated: () => void;
  onContinueAsGuest: () => void;
}

/**
 * Screen 31 (design/mobile/screens/31-auth-login-register). Sign in, create an account, or continue as a
 * guest. Per D-20 (ADR-018) v1 accepts email only; Google, Apple and password reset are behind flags until
 * they are configured or designed, which hides those elements without altering the rest of the design.
 */
export function AuthScreen({ onAuthenticated, onContinueAsGuest }: AuthScreenProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const submit = useMutation({
    mutationFn: () =>
      mode === 'login'
        ? authService.login(email.trim(), password, remember)
        : authService.register(displayName.trim(), email.trim(), password, remember),
    onSuccess: onAuthenticated,
  });

  const onSubmit = () => {
    const errors = validateAuthForm(mode, { displayName, email, password });
    setFieldErrors(errors);
    if (Object.keys(errors).length === 0) {
      submit.mutate();
    }
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setFieldErrors({});
    submit.reset();
  };

  const apiError = submit.error instanceof AuthError ? submit.error.code : submit.error ? 'unknown' : null;
  const showProviders = featureFlags.googleSignIn || featureFlags.appleSignIn;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.canvas }]} testID="auth-screen">
      <KeyboardAvoidingView style={styles.root} behavior="height">
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={[styles.logo, { backgroundColor: colors.surfaceContainerLow }]}>
            <Image source={emblem} style={styles.logoImage} accessibilityIgnoresInvertColors />
          </View>

          <View style={[styles.companion, { backgroundColor: colors.secondaryContainer }]}>
            <Icon name="auto_awesome" size={16} color={colors.onSecondaryContainer} filled />
            <AppText variant="labelMd" color={colors.onSecondaryContainer}>
              {t('auth.companion')}
            </AppText>
          </View>

          <AppText variant="headlineXlMobile" align="center" accessibilityRole="header">
            {t('auth.welcome')}
          </AppText>
          <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
            {t('auth.subtitle')}
          </AppText>

          <View style={[styles.tabs, { backgroundColor: colors.surfaceContainerHigh }]} accessibilityRole="tablist">
            <ModeTab active={mode === 'login'} icon="login" label={t('auth.tabLogin')} onPress={() => switchMode('login')} />
            <ModeTab active={mode === 'register'} icon="person_add" label={t('auth.tabRegister')} onPress={() => switchMode('register')} />
          </View>

          {mode === 'register' && (
            <TextField
              testID="auth-name"
              label={t('auth.fullName')}
              placeholder={t('auth.fullNamePlaceholder')}
              icon="badge"
              value={displayName}
              onChangeText={setDisplayName}
              autoComplete="name"
              textContentType="name"
              returnKeyType="next"
              onSubmitEditing={() => emailRef.current?.focus()}
              error={fieldErrors.displayName ? t(`auth.errors.${fieldErrors.displayName}`) : undefined}
            />
          )}

          <TextField
            ref={emailRef}
            testID="auth-email"
            label={t('auth.email')}
            placeholder={t('auth.emailPlaceholder')}
            icon="alternate_email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            error={fieldErrors.email ? t(`auth.errors.${fieldErrors.email}`) : undefined}
          />

          <TextField
            ref={passwordRef}
            testID="auth-password"
            label={t('auth.password')}
            placeholder="••••••••••"
            icon="lock"
            value={password}
            onChangeText={setPassword}
            secureToggle={{ showLabel: t('auth.showPassword'), hideLabel: t('auth.hidePassword') }}
            autoCapitalize="none"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            textContentType={mode === 'login' ? 'password' : 'newPassword'}
            returnKeyType="go"
            onSubmitEditing={onSubmit}
            error={fieldErrors.password ? t(`auth.errors.${fieldErrors.password}`) : undefined}
          />

          <View style={styles.optionsRow}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: remember }}
              onPress={() => setRemember(v => !v)}
              style={styles.remember}
              hitSlop={8}>
              <View style={[styles.checkbox, { borderColor: colors.outline }, remember && { backgroundColor: colors.primaryAction }]}>
                {remember ? <Icon name="check" size={16} color="#FFFFFF" /> : null}
              </View>
              <AppText variant="bodyMd">{t('auth.rememberMe')}</AppText>
            </Pressable>
            {featureFlags.passwordReset && (
              <AppText variant="bodyMd" color={colors.secondarySage}>
                {t('auth.forgotPassword')}
              </AppText>
            )}
          </View>

          {apiError ? (
            <View style={[styles.errorBox, { backgroundColor: colors.errorContainer }]} accessibilityLiveRegion="assertive">
              <AppText variant="bodyMd" color={colors.error} testID="auth-error">
                {t(`auth.errors.${apiError}`, { defaultValue: t('auth.errors.unknown') })}
              </AppText>
            </View>
          ) : null}

          <Button
            testID="auth-submit"
            label={mode === 'login' ? t('auth.submitLogin') : t('auth.submitRegister')}
            icon={mode === 'login' ? 'login' : 'person_add'}
            iconPosition="trailing"
            loading={submit.isPending}
            onPress={onSubmit}
          />

          {showProviders && (
            <View style={styles.dividerRow}>
              <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
              <AppText variant="labelMd" color={colors.textSecondary}>
                {t('auth.orContinueWith')}
              </AppText>
              <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
            </View>
          )}

          <View style={[styles.guestCard, { backgroundColor: colors.surfaceContainer, borderColor: colors.border }]}>
            <View style={styles.guestHeader}>
              <View style={[styles.guestIcon, { backgroundColor: colors.surfaceCard }]}>
                <Icon name="verified_user" size={24} color={colors.secondary} />
              </View>
              <View style={styles.guestText}>
                <View style={styles.guestTitleRow}>
                  <AppText variant="headlineSm" style={styles.flexShrink}>
                    {t('auth.guestTitle')}
                  </AppText>
                  <View style={[styles.guestBadge, { backgroundColor: colors.tertiaryFixed }]}>
                    <AppText variant="labelMd" color={colors.tertiaryContainer}>
                      {t('auth.guestBadge')}
                    </AppText>
                  </View>
                </View>
                <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
                  {t('auth.guestBody')}
                </AppText>
              </View>
            </View>
            <Pressable
              testID="auth-guest"
              accessibilityRole="button"
              onPress={onContinueAsGuest}
              style={({ pressed }) => [styles.guestButton, { backgroundColor: colors.surfaceCard, opacity: pressed ? 0.85 : 1 }]}>
              <AppText variant="bodyLg" color={colors.primaryAction}>
                {t('auth.guestContinue')}
              </AppText>
              <Icon name="arrow_forward" size={20} color={colors.primaryAction} style={styles.flipForRtl} />
            </Pressable>
          </View>

          <View style={[styles.trustRow, { backgroundColor: colors.surfaceContainerLow }]}>
            <TrustItem icon="lock_reset" label={t('auth.trustEncryption')} />
            <View style={[styles.trustDivider, { backgroundColor: colors.border }]} />
            <TrustItem icon="cloud_sync" label={t('auth.trustSync')} />
            <View style={[styles.trustDivider, { backgroundColor: colors.border }]} />
            <TrustItem icon="privacy_tip" label={t('auth.trustPrivacy')} />
          </View>

          <AppText variant="labelMd" color={colors.textSecondary} align="center" style={styles.terms}>
            {t('auth.termsPrefix')} <AppText variant="labelMd" style={styles.link}>{t('auth.terms')}</AppText> {t('auth.and')}{' '}
            <AppText variant="labelMd" style={styles.link}>{t('auth.privacy')}</AppText> {t('auth.termsSuffix')}
          </AppText>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ModeTab({ active, icon, label, onPress }: { active: boolean; icon: IconName; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.tab, active && [styles.tabActive, { backgroundColor: colors.surfaceCard }]]}>
      <Icon name={icon} size={20} color={active ? colors.textMain : colors.onSurfaceVariant} />
      <AppText variant="headlineSm" color={active ? colors.textMain : colors.onSurfaceVariant} style={styles.tabLabel}>
        {label}
      </AppText>
    </Pressable>
  );
}

function TrustItem({ icon, label }: { icon: IconName; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.trustItem}>
      <Icon name={icon} size={22} color={colors.secondary} />
      <AppText variant="labelMd" color={colors.onSurfaceVariant} align="center">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: spacing.margin, paddingVertical: spacing.md, gap: spacing.md },
  logo: { alignSelf: 'center', width: 96, height: 96, borderRadius: radii.xl, alignItems: 'center', justifyContent: 'center' },
  logoImage: { width: 80, height: 80, borderRadius: radii.lg },
  companion: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  tabs: { flexDirection: 'row', borderRadius: radii.lg, padding: spacing.xs, marginTop: spacing.sm },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderRadius: radii.md, minHeight: 56 },
  tabActive: { shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  tabLabel: { fontSize: 16 },
  optionsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  remember: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  checkbox: { width: 22, height: 22, borderRadius: radii.sm, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  errorBox: { borderRadius: radii.md, padding: spacing.md },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  dividerLine: { flex: 1, height: 1 },
  guestCard: { borderRadius: radii.xl, borderWidth: 1, padding: spacing.lg, gap: spacing.md, marginTop: spacing.sm },
  guestHeader: { flexDirection: 'row', gap: spacing.md },
  guestIcon: { width: 48, height: 48, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  guestText: { flex: 1, gap: spacing.xs },
  guestTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  flexShrink: { flexShrink: 1 },
  guestBadge: { borderRadius: radii.full, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  guestButton: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    minHeight: 52,
  },
  flipForRtl: { transform: [{ scaleX: -1 }] },
  trustRow: { flexDirection: 'row', alignItems: 'center', borderRadius: radii.lg, paddingVertical: spacing.md },
  trustItem: { flex: 1, alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.xs },
  trustDivider: { width: 1, height: 36 },
  terms: { lineHeight: 22, marginBottom: spacing.lg },
  link: { textDecorationLine: 'underline' },
});
