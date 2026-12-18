import { createMemoryStorage } from '@/lib/appStorage';
import { createActionQueue, type ExecuteResult, type QueuedAction } from '@/lib/offlineQueue';
import { isNetworkError } from '@/lib/networkError';

const NETWORK = Object.assign(new Error('TypeError: Failed to fetch'), { code: '' });
const SERVER = Object.assign(new Error('Saldo insuficiente'), { code: '23514' });

function setup(
  options: { userKey?: string | null; execute?: (a: QueuedAction) => Promise<ExecuteResult> } = {},
) {
  const storage = createMemoryStorage();
  let userKey: string | null = options.userKey === undefined ? 'queue.u1' : options.userKey;
  const calls: QueuedAction[] = [];
  let counter = 0;
  const make = (
    execute: (a: QueuedAction) => Promise<ExecuteResult> = options.execute ?? (async () => 'done'),
  ) =>
    createActionQueue({
      storage,
      getStorageKey: () => userKey,
      execute: async (a) => {
        calls.push(a);
        return execute(a);
      },
      isNetworkError,
      describeError: (error) => (error as Error).message,
      uuid: () => `id-${(counter += 1)}`,
      now: () => 1000,
    });
  return { storage, queue: make(), make, calls, setUser: (k: string | null) => (userKey = k) };
}

describe('cola de acciones sin conexión', () => {
  it('guarda las acciones y sobreviven a cerrar la app', async () => {
    const { queue, make } = setup();
    queue.enqueue('take_free', { taskId: 't1' });
    queue.enqueue('request_voucher', { rewardId: 'r1' });

    const reopened = make();
    expect(reopened.items().map((i) => i.type)).toEqual(['take_free', 'request_voucher']);
  });

  it('las envía en el orden en que se encolaron', async () => {
    const { queue, calls } = setup();
    queue.enqueue('take_free', { n: 1 });
    queue.enqueue('confirm_review', { n: 2 });
    queue.enqueue('request_voucher', { n: 3 });

    const result = await queue.flush();
    expect(calls.map((c) => c.payload.n)).toEqual([1, 2, 3]);
    expect(result).toEqual({ sent: 3, failed: 0, remaining: 0, offline: false });
    expect(queue.size()).toBe(0);
  });

  it('cada acción lleva un id propio que no cambia entre reintentos', async () => {
    let attempt = 0;
    const { queue, calls } = setup({
      execute: async () => {
        attempt += 1;
        if (attempt === 1) throw NETWORK;
        return 'done';
      },
    });
    const action = queue.enqueue('take_free', { taskId: 't1' });
    await queue.flush();
    await queue.flush();

    expect(calls.map((c) => c.id)).toEqual([action.id, action.id]);
  });

  it('un error de red frena el envío y deja todo en la cola', async () => {
    let fail = true;
    const { queue, calls } = setup({
      execute: async (a) => {
        if (a.payload.n === 2 && fail) throw NETWORK;
        return 'done';
      },
    });
    queue.enqueue('take_free', { n: 1 });
    queue.enqueue('take_free', { n: 2 });
    queue.enqueue('take_free', { n: 3 });

    const first = await queue.flush();
    expect(first).toEqual({ sent: 1, failed: 0, remaining: 2, offline: true });
    expect(queue.items().map((i) => i.payload.n)).toEqual([2, 3]);
    expect(queue.items()[0].attempts).toBe(1);
    expect(calls.map((c) => c.payload.n)).toEqual([1, 2]);

    fail = false;
    const second = await queue.flush();
    expect(second.sent).toBe(2);
    expect(queue.size()).toBe(0);
  });

  it('un rechazo del servidor saca la acción, deja un aviso y sigue con las demás', async () => {
    const { queue } = setup({
      execute: async (a) => {
        if (a.payload.n === 1) throw SERVER;
        return 'done';
      },
    });
    queue.enqueue('request_voucher', { n: 1 });
    queue.enqueue('take_free', { n: 2 });

    const result = await queue.flush();
    expect(result).toEqual({ sent: 1, failed: 1, remaining: 0, offline: false });
    expect(queue.size()).toBe(0);
    expect(queue.failures()).toEqual([
      { id: 'id-1', type: 'request_voucher', message: 'Saldo insuficiente', at: 1000 },
    ]);
  });

  it('"ya estaba aplicada" cuenta como enviada', async () => {
    const { queue } = setup({ execute: async () => 'already' });
    queue.enqueue('confirm_review', { reviewId: 'r1' });
    expect((await queue.flush()).sent).toBe(1);
    expect(queue.failures()).toEqual([]);
  });

  it('si la app se cierra a mitad del envío, al volver se reenvía con el MISMO id', async () => {
    // El servidor recibe la acción, pero la app se cierra antes de sacarla de la cola.
    const { queue, make, calls } = setup({ execute: () => new Promise(() => undefined) });
    const action = queue.enqueue('take_free', { taskId: 't1' });
    void queue.flush();
    expect(calls.map((c) => c.id)).toEqual([action.id]);

    // Al abrir la app de nuevo, la acción sigue en la cola y se reenvía con el mismo id.
    const reopened = make(async () => 'already');
    expect(reopened.items().map((i) => i.id)).toEqual([action.id]);
    const result = await reopened.flush();

    expect(calls.map((c) => c.id)).toEqual([action.id, action.id]);
    expect(result.sent).toBe(1);
    expect(reopened.size()).toBe(0);
  });

  it('dos envíos a la vez no duplican: el segundo espera al primero', async () => {
    const { queue, calls } = setup();
    queue.enqueue('take_free', { n: 1 });
    const [a, b] = await Promise.all([queue.flush(), queue.flush()]);

    expect(a).toBe(b);
    expect(calls).toHaveLength(1);
  });

  it('lo que se encola mientras se envía sale en el mismo envío', async () => {
    let queueRef: ReturnType<typeof setup>['queue'];
    const ctx = setup({
      execute: async (a) => {
        if (a.payload.n === 1) queueRef.enqueue('take_free', { n: 2 });
        return 'done';
      },
    });
    queueRef = ctx.queue;
    ctx.queue.enqueue('take_free', { n: 1 });

    const result = await ctx.queue.flush();
    expect(result.sent).toBe(2);
    expect(ctx.queue.size()).toBe(0);
  });

  it('acciones con la misma clave se reemplazan (gana la última)', async () => {
    const { queue, calls } = setup();
    queue.enqueue('mark_done', { assignmentId: 'a1', value: 1 }, { key: 'mark:a1' });
    queue.enqueue('mark_done', { assignmentId: 'a2', value: 4 }, { key: 'mark:a2' });
    queue.enqueue('mark_done', { assignmentId: 'a1', value: 3 }, { key: 'mark:a1' });

    expect(queue.size()).toBe(2);
    await queue.flush();
    expect(calls.map((c) => `${c.payload.assignmentId}=${c.payload.value}`)).toEqual([
      'a2=4',
      'a1=3',
    ]);
  });

  it('cada persona tiene su propia cola', async () => {
    const { queue, setUser } = setup();
    queue.enqueue('take_free', { n: 1 });
    setUser('queue.u2');
    expect(queue.size()).toBe(0);
    queue.enqueue('take_free', { n: 2 });
    setUser('queue.u1');
    expect(queue.items().map((i) => i.payload.n)).toEqual([1]);
  });

  it('sin sesión no encola ni envía', async () => {
    const { queue } = setup({ userKey: null });
    expect(() => queue.enqueue('take_free', {})).toThrow();
    expect(await queue.flush()).toEqual({ sent: 0, failed: 0, remaining: 0, offline: false });
  });

  it('avisa a quien escucha y entrega una foto estable', async () => {
    const { queue } = setup();
    const listener = jest.fn();
    const unsubscribe = queue.subscribe(listener);
    const before = queue.getSnapshot();
    expect(queue.getSnapshot()).toBe(before);

    queue.enqueue('take_free', {});
    expect(listener).toHaveBeenCalled();
    const after = queue.getSnapshot();
    expect(after).not.toBe(before);
    expect(after.pending).toBe(1);
    expect(queue.getSnapshot()).toBe(after);
    unsubscribe();
  });

  it('guarda como máximo 20 avisos y se pueden descartar', async () => {
    const { queue } = setup({ execute: async () => Promise.reject(SERVER) });
    for (let i = 0; i < 25; i += 1) queue.enqueue('request_voucher', { i });
    await queue.flush();

    expect(queue.failures()).toHaveLength(20);
    const first = queue.failures()[0];
    queue.dismissFailure(first.id);
    expect(queue.failures()).toHaveLength(19);
    queue.clearFailures();
    expect(queue.failures()).toEqual([]);
  });

  it('ignora datos guardados que no se pueden leer', async () => {
    const { queue, storage } = setup();
    storage.setItem('queue.u1.items', '{no es json');
    expect(queue.items()).toEqual([]);
    queue.enqueue('take_free', {});
    expect(queue.size()).toBe(1);
  });
});

describe('isNetworkError', () => {
  it.each([
    [new TypeError('Network request failed'), true],
    [{ message: 'TypeError: Failed to fetch', code: '' }, true],
    [{ message: 'fetch failed' }, true],
    [{ message: 'Load failed' }, true],
    [{ code: '23514', message: 'Saldo insuficiente' }, false],
    [{ code: '42501', message: 'No autorizado' }, false],
    [{ message: 'Invalid login credentials', status: 400 }, false],
    [null, false],
    ['texto', false],
  ])('%j -> %s', (error, expected) => {
    expect(isNetworkError(error)).toBe(expected);
  });
});
