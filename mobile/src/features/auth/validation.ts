export type AuthMode = 'login' | 'register';

/** Values are i18n keys under `auth.errors`. */
export type FieldErrors = Partial<Record<'displayName' | 'email' | 'password', 'emailInvalid' | 'passwordTooShort' | 'passwordRequired' | 'nameRequired'>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Client-side checks mirror the API validators (RegisterValidator/LoginValidator) so users get instant feedback.
 * The server remains authoritative.
 */
export function validateAuthForm(
  mode: AuthMode,
  values: { displayName: string; email: string; password: string },
): FieldErrors {
  const errors: FieldErrors = {};

  if (!EMAIL.test(values.email.trim())) {
    errors.email = 'emailInvalid';
  }

  if (mode === 'register') {
    if (values.displayName.trim().length < 2) {
      errors.displayName = 'nameRequired';
    }
    if (values.password.length < 10) {
      errors.password = 'passwordTooShort';
    }
  } else if (values.password.length === 0) {
    errors.password = 'passwordRequired';
  }

  return errors;
}
