import type { TFunction } from 'i18next';

type ErrorLike =
  { message?: string; code?: string; status?: number; reason?: string } | null | undefined;

// Códigos de Postgres que lanzan las funciones de la base con un mensaje ya pensado para la persona.
const SERVER_MESSAGE_CODES = new Set(['22023', '23505', '23514', '42501', '55000']);

// Códigos de Supabase Auth (`error.code`) con texto propio.
const AUTH_CODES: Record<string, string> = {
  invalid_credentials: 'errors.invalidCredentials',
  user_already_exists: 'errors.userExists',
  email_exists: 'errors.userExists',
  weak_password: 'errors.weakPassword',
  email_not_confirmed: 'errors.emailNotConfirmed',
  over_request_rate_limit: 'errors.tooManyRequests',
  over_email_send_rate_limit: 'errors.tooManyRequests',
  validation_failed: 'errors.invalidEmail',
};

export function getErrorMessage(error: ErrorLike, t: TFunction): string {
  if (!error) return t('errors.generic');
  if (error.code === 'conflict') return t(`errors.${error.reason ?? 'conflict'}`);
  if (error.code && AUTH_CODES[error.code]) return t(AUTH_CODES[error.code]);
  if (error.code && SERVER_MESSAGE_CODES.has(error.code) && error.message) return error.message;
  if (error.message === 'Failed to fetch' || error.message === 'Network request failed') {
    return t('errors.network');
  }
  return t('errors.generic');
}
