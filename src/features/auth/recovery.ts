/** Enlace del mail de "olvidé mi contraseña" (vuelve como `casitapp://reset-password?code=…`). */
export const RESET_REDIRECT = 'casitapp://reset-password';
/** Vuelta del login con Google y de la confirmación de email. */
export const OAUTH_REDIRECT = 'casitapp://auth-callback';

export type RecoveryLink = { kind: 'code'; code: string } | { kind: 'error'; code: string } | null;

/**
 * Lee el enlace (Google o recuperación): los datos pueden venir en el fragmento (#) o en la consulta (?).
 * Solo se acepta un código (PKCE), que sirve únicamente en el celular que lo pidió: un enlace ajeno con
 * tokens se ignora, así nadie puede meterte en su sesión. Null si no trae nada útil.
 */
export function parseRecoveryLink(url: string | null | undefined): RecoveryLink {
  if (!url) return null;
  const params = new URLSearchParams();
  const hashAt = url.indexOf('#');
  const queryAt = url.indexOf('?');
  if (queryAt >= 0) {
    new URLSearchParams(url.slice(queryAt + 1, hashAt > queryAt ? hashAt : undefined)).forEach(
      (v, k) => params.set(k, v),
    );
  }
  if (hashAt >= 0) new URLSearchParams(url.slice(hashAt + 1)).forEach((v, k) => params.set(k, v));

  const error = params.get('error_code') ?? params.get('error');
  if (error) return { kind: 'error', code: error };
  const code = params.get('code');
  if (code) return { kind: 'code', code };
  return null;
}
