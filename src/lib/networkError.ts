const NETWORK_MESSAGE =
  /failed to fetch|network request failed|network error|fetch failed|load failed|networkerror|timed out|timeout|offline/i;

/** ¿El error es de conexión (reintentable) y no un rechazo del servidor? Los de Postgres traen un código de 5 caracteres. */
export function isNetworkError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { message, code, status } = error as {
    message?: unknown;
    code?: unknown;
    status?: unknown;
  };
  if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return false;
  if (typeof status === 'number' && status >= 400) return false;
  if (error instanceof TypeError) return true;
  return typeof message === 'string' && NETWORK_MESSAGE.test(message);
}
