import { validateAuthForm } from '../validation';

describe('validateAuthForm', () => {
  it('accepts a valid login', () => {
    expect(validateAuthForm('login', { displayName: '', email: 'a@noor.app', password: 'x' })).toEqual({});
  });

  it('requires a password and a well-formed email to log in', () => {
    expect(validateAuthForm('login', { displayName: '', email: 'not-an-email', password: '' })).toEqual({
      email: 'emailInvalid',
      password: 'passwordRequired',
    });
  });

  it('mirrors the API registration rules (name ≥ 2, password ≥ 10)', () => {
    expect(validateAuthForm('register', { displayName: 'ع', email: 'a@noor.app', password: 'short' })).toEqual({
      displayName: 'nameRequired',
      password: 'passwordTooShort',
    });
    expect(validateAuthForm('register', { displayName: 'عبد', email: 'a@noor.app', password: '0123456789' })).toEqual({});
  });
});
