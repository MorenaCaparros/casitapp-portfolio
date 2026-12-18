import {
  buildMessages,
  chunk,
  classifyTickets,
  MAX_ATTEMPTS,
  type ExpoTicket,
  type OutboxRow,
} from '../../supabase/functions/_shared/push';

const row = (id: string, user_id: string, attempts = 0): OutboxRow => ({
  id,
  user_id,
  title: 'Hay una semana para revisar',
  body: 'Entrá a CasitApp.',
  data: { route: '/home' },
  attempts,
});

describe('envío de notificaciones (lógica pura)', () => {
  it('manda un mensaje por cada celular de la persona', () => {
    const messages = buildMessages(
      [row('n1', 'u1')],
      [
        { token: 'T-celular', user_id: 'u1' },
        { token: 'T-tablet', user_id: 'u1' },
        { token: 'T-otro', user_id: 'u2' },
      ],
    );
    expect(messages.map((m) => m.to)).toEqual(['T-celular', 'T-tablet']);
    expect(messages[0]).toMatchObject({
      title: 'Hay una semana para revisar',
      data: { route: '/home' },
      sound: 'default',
    });
  });

  it('sin celulares no hay mensajes', () => {
    expect(buildMessages([row('n1', 'u1')], [])).toEqual([]);
  });

  it('parte en lotes de a 100', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 100)).toEqual([]);
  });

  it('con un celular que lo recibió, la fila se da por enviada', () => {
    const rows = [row('n1', 'u1')];
    const messages = buildMessages(rows, [
      { token: 'A', user_id: 'u1' },
      { token: 'B', user_id: 'u1' },
    ]);
    const tickets: ExpoTicket[] = [{ status: 'ok' }, { status: 'error', message: 'x' }];
    expect(classifyTickets(rows, messages, tickets)).toEqual({
      sentIds: ['n1'],
      retryIds: [],
      invalidTokens: [],
    });
  });

  it('si falló en todos los celulares se reintenta', () => {
    const rows = [row('n1', 'u1')];
    const messages = buildMessages(rows, [{ token: 'A', user_id: 'u1' }]);
    expect(classifyTickets(rows, messages, [{ status: 'error', message: 'red' }])).toEqual({
      sentIds: [],
      retryIds: ['n1'],
      invalidTokens: [],
    });
  });

  it('después de varios intentos se da por perdida (no se reintenta para siempre)', () => {
    const rows = [row('n1', 'u1', MAX_ATTEMPTS - 1)];
    const messages = buildMessages(rows, [{ token: 'A', user_id: 'u1' }]);
    expect(classifyTickets(rows, messages, [{ status: 'error' }]).sentIds).toEqual(['n1']);
  });

  it('una persona sin celulares registrados no se reintenta', () => {
    const rows = [row('n1', 'u1')];
    expect(classifyTickets(rows, [], [])).toEqual({
      sentIds: ['n1'],
      retryIds: [],
      invalidTokens: [],
    });
  });

  it('marca para borrar los tokens que Expo dice que ya no existen', () => {
    const rows = [row('n1', 'u1')];
    const messages = buildMessages(rows, [
      { token: 'VIEJO', user_id: 'u1' },
      { token: 'NUEVO', user_id: 'u1' },
    ]);
    const tickets: ExpoTicket[] = [
      { status: 'error', details: { error: 'DeviceNotRegistered' } },
      { status: 'ok' },
    ];
    const outcome = classifyTickets(rows, messages, tickets);
    expect(outcome.invalidTokens).toEqual(['VIEJO']);
    expect(outcome.sentIds).toEqual(['n1']);
  });
});
