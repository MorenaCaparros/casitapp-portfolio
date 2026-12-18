export const MIN_PASSWORD_LENGTH = 8;

export type CredentialErrors = {
  email?: 'invalidEmail';
  password?: 'required' | 'passwordTooShort';
};

/** Devuelve las claves de los errores (vacío = todo bien); la pantalla las traduce. */
export function validateCredentials(
  mode: 'login' | 'register',
  email: string,
  password: string,
): CredentialErrors {
  const errors: CredentialErrors = {};
  if (!email.includes('@')) errors.email = 'invalidEmail';
  if (!password) errors.password = 'required';
  else if (mode === 'register' && password.length < MIN_PASSWORD_LENGTH) {
    errors.password = 'passwordTooShort';
  }
  return errors;
}
