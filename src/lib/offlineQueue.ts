import type { KeyValueStorage } from '@/lib/appStorage';

export type ActionType =
  'mark_done' | 'take_free' | 'confirm_review' | 'review_member' | 'request_voucher';

export type QueuedAction = {
  /** Id generado en el cliente: el servidor lo usa para no aplicar dos veces la misma acción. */
  id: string;
  type: ActionType;
  payload: Record<string, unknown>;
  createdAt: number;
  attempts: number;
  /** Acciones con la misma clave se reemplazan entre sí (gana la última). */
  key?: string;
};

export type Failure = { id: string; type: ActionType; message: string; at: number };

/** `already`: el servidor ya la tenía aplicada (un reintento después de que la respuesta se perdió). */
export type ExecuteResult = 'done' | 'already';

export type FlushResult = { sent: number; failed: number; remaining: number; offline: boolean };
export type QueueSnapshot = { pending: number; failures: Failure[] };

type Deps = {
  storage: KeyValueStorage;
  /** Clave de almacenamiento de la persona que tiene la sesión (null = sin sesión: la cola no hace nada). */
  getStorageKey: () => string | null;
  execute: (action: QueuedAction) => Promise<ExecuteResult>;
  isNetworkError: (error: unknown) => boolean;
  describeError: (error: unknown, action: QueuedAction) => string;
  uuid: () => string;
  now?: () => number;
};

const MAX_FAILURES = 20;

/**
 * Cola de acciones simples para cuando no hay internet.
 *  - Se guarda en el almacenamiento del celular: sobrevive a cerrar la app.
 *  - Se envía en orden. Un error de red frena el envío y deja todo en la cola; un rechazo del servidor
 *    saca la acción y deja un aviso (el servidor decide, el cliente muestra el resultado).
 *  - Cada persona tiene su propia cola.
 */
export function createActionQueue(deps: Deps) {
  const now = deps.now ?? Date.now;
  const listeners = new Set<() => void>();
  let running: Promise<FlushResult> | null = null;
  let snapshot: QueueSnapshot = { pending: 0, failures: [] };
  let snapshotKey: string | null | undefined;

  const itemsKey = (base: string) => `${base}.items`;
  const failuresKey = (base: string) => `${base}.failures`;

  function read<T>(storageKey: string): T[] {
    const raw = deps.storage.getItem(storageKey);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }

  function write(storageKey: string, value: unknown[]) {
    if (value.length === 0) deps.storage.removeItem(storageKey);
    else deps.storage.setItem(storageKey, JSON.stringify(value));
  }

  function load(): { base: string; items: QueuedAction[]; failures: Failure[] } | null {
    const base = deps.getStorageKey();
    if (!base) return null;
    return {
      base,
      items: read<QueuedAction>(itemsKey(base)),
      failures: read<Failure>(failuresKey(base)),
    };
  }

  function computeSnapshot() {
    const state = load();
    snapshotKey = state?.base ?? null;
    snapshot = { pending: state?.items.length ?? 0, failures: state?.failures ?? [] };
  }

  function emit() {
    computeSnapshot();
    listeners.forEach((listener) => listener());
  }

  function enqueue(
    type: ActionType,
    payload: Record<string, unknown>,
    options: { id?: string; key?: string } = {},
  ): QueuedAction {
    const state = load();
    if (!state) throw new Error('No hay una sesión para guardar la acción');
    const action: QueuedAction = {
      id: options.id ?? deps.uuid(),
      type,
      payload,
      createdAt: now(),
      attempts: 0,
      ...(options.key ? { key: options.key } : {}),
    };
    const items = options.key
      ? state.items.filter((item) => item.key !== options.key)
      : state.items;
    write(itemsKey(state.base), [...items, action]);
    emit();
    return action;
  }

  async function runFlush(): Promise<FlushResult> {
    let sent = 0;
    let failed = 0;

    for (;;) {
      const state = load();
      if (!state || state.items.length === 0) return { sent, failed, remaining: 0, offline: false };
      const action = state.items[0];

      try {
        await deps.execute(action);
        sent += 1;
        // Se vuelve a leer: pudieron encolarse otras acciones mientras se enviaba esta.
        const latest = load();
        if (latest)
          write(
            itemsKey(latest.base),
            latest.items.filter((item) => item.id !== action.id),
          );
        emit();
      } catch (error) {
        const latest = load();
        if (!latest) return { sent, failed, remaining: 0, offline: false };
        if (deps.isNetworkError(error)) {
          write(
            itemsKey(latest.base),
            latest.items.map((item) =>
              item.id === action.id ? { ...item, attempts: item.attempts + 1 } : item,
            ),
          );
          emit();
          return { sent, failed, remaining: latest.items.length, offline: true };
        }
        failed += 1;
        const failure: Failure = {
          id: action.id,
          type: action.type,
          message: deps.describeError(error, action),
          at: now(),
        };
        write(
          itemsKey(latest.base),
          latest.items.filter((item) => item.id !== action.id),
        );
        write(failuresKey(latest.base), [...latest.failures, failure].slice(-MAX_FAILURES));
        emit();
      }
    }
  }

  /** Envía lo pendiente, en orden. Si ya hay un envío en curso devuelve ese mismo. */
  function flush(): Promise<FlushResult> {
    if (running) return running;
    running = runFlush().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    enqueue,
    flush,
    size: () => load()?.items.length ?? 0,
    items: () => load()?.items ?? [],
    failures: () => load()?.failures ?? [],
    isFlushing: () => running !== null,
    dismissFailure(id: string) {
      const state = load();
      if (!state) return;
      write(
        failuresKey(state.base),
        state.failures.filter((f) => f.id !== id),
      );
      emit();
    },
    /** Tira lo pendiente y los avisos (al borrar la cuenta). */
    clearAll() {
      const state = load();
      if (!state) return;
      write(itemsKey(state.base), []);
      write(failuresKey(state.base), []);
      emit();
    },
    clearFailures() {
      const state = load();
      if (!state) return;
      write(failuresKey(state.base), []);
      emit();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Foto estable (mismo objeto hasta que algo cambia) para `useSyncExternalStore`. */
    getSnapshot(): QueueSnapshot {
      // Solo recalcula (sin avisar): avisar a los oyentes durante el render de React no está permitido.
      if (snapshotKey !== (deps.getStorageKey() ?? null)) computeSnapshot();
      return snapshot;
    },
    /** Vuelve a leer del almacenamiento (por ejemplo cuando entra otra persona). */
    refresh: emit,
  };
}

export type ActionQueue = ReturnType<typeof createActionQueue>;
