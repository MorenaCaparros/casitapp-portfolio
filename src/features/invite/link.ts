/** Letras y números sin ambiguos (sin 0/O/1/I/L), igual que `generate_invite_code` en la base. */
const CODE = /^[A-HJ-KM-NP-Z2-9]{10}$/;

/** Devuelve el código en mayúsculas si tiene el formato correcto; si no, null (nunca se confía en lo que llega de afuera). */
export function normalizeCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const code = raw.trim().toUpperCase();
  return CODE.test(code) ? code : null;
}

/** Enlace que abre CasitApp directo en la invitación (esquema `casitapp`, declarado en app.json). */
export function inviteLink(code: string): string {
  return `casitapp://invite/${code}`;
}

/** Saca el código de un enlace (`casitapp://invite/CODIGO`, `https://…/invite/CODIGO` o `…?code=CODIGO`). */
export function codeFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const byPath = url.match(/\/invite\/([A-Za-z0-9]+)/);
  if (byPath) return normalizeCode(byPath[1]);
  const byQuery = url.match(/[?&]code=([A-Za-z0-9]+)/);
  return byQuery ? normalizeCode(byQuery[1]) : null;
}
