/**
 * Analítica con las reglas de privacidad de CLAUDE.md: sin nombres, textos de tareas, fotos ni ids de
 * personas; apagada en modo niño y para menores; solo con el consentimiento de un adulto.
 * Mientras no haya un proveedor (Firebase, en la etapa de cuentas) todo esto es un no-op.
 */

export type AnalyticsEvent =
  | 'task_marked'
  | 'free_task_taken'
  | 'review_confirmed'
  | 'voucher_requested'
  | 'week_created'
  | 'invite_created';

/** Parámetros permitidos por evento. Cualquier otra clave se descarta. */
const ALLOWED_PARAMS: Record<AnalyticsEvent, readonly string[]> = {
  task_marked: ['queued'],
  free_task_taken: ['queued'],
  review_confirmed: ['queued', 'with_changes'],
  voucher_requested: ['queued'],
  week_created: [],
  invite_created: ['role'],
};

export type AnalyticsParams = Record<string, string | number | boolean>;
export type AnalyticsProvider = { logEvent: (name: string, params?: AnalyticsParams) => void };

/** Los textos solo pueden ser etiquetas (a-z, 0-9, guion bajo): nada de nombres, emails ni frases. */
const LABEL = /^[a-z0-9_]{1,40}$/;

let provider: AnalyticsProvider | null = null;
let consent = false;
let childMode = false;

export function setAnalyticsProvider(next: AnalyticsProvider | null) {
  provider = next;
}

const activeListeners = new Set<(active: boolean) => void>();

/** Recibe el estado de la analítica (y los reportes de errores) cada vez que se evalúa. */
export function onAnalyticsActiveChange(listener: (active: boolean) => void): () => void {
  activeListeners.add(listener);
  return () => activeListeners.delete(listener);
}

export function configureAnalytics(state: { consent: boolean; childMode: boolean }) {
  consent = state.consent;
  childMode = state.childMode;
  // Se aplica siempre, aunque "no cambie": Firebase recuerda en el celular si quedó prendido de otra vez.
  const active = consent && !childMode;
  activeListeners.forEach((listener) => listener(active));
}

export function isAnalyticsActive(): boolean {
  return provider !== null && consent && !childMode;
}

export function sanitizeParams(
  event: AnalyticsEvent,
  params: Record<string, unknown>,
): AnalyticsParams {
  const allowed = ALLOWED_PARAMS[event];
  const out: AnalyticsParams = {};
  for (const key of allowed) {
    const value = params[key];
    if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)))
      out[key] = value;
    else if (typeof value === 'string' && LABEL.test(value)) out[key] = value;
  }
  return out;
}

export function track(event: AnalyticsEvent, params: Record<string, unknown> = {}) {
  if (!isAnalyticsActive()) return;
  try {
    provider?.logEvent(event, sanitizeParams(event, params));
  } catch {
    // La analítica nunca puede romper la app.
  }
}
