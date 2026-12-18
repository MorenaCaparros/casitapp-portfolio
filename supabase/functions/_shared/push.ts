// Lógica pura del envío de notificaciones (sin Deno ni red): se prueba con Jest.

export type OutboxRow = {
  id: string;
  user_id: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  attempts: number;
};

export type TokenRow = { token: string; user_id: string };

export type PushMessage = {
  to: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  sound: 'default';
  /** Para saber a qué fila de la bandeja corresponde cada respuesta. */
  _outboxId: string;
};

export type ExpoTicket =
  { status: 'ok' } | { status: 'error'; message?: string; details?: { error?: string } };

export const EXPO_BATCH_SIZE = 100;
export const MAX_ATTEMPTS = 5;

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Un mensaje por cada celular (token) de la persona. */
export function buildMessages(rows: OutboxRow[], tokens: TokenRow[]): PushMessage[] {
  const byUser = new Map<string, string[]>();
  for (const t of tokens) byUser.set(t.user_id, [...(byUser.get(t.user_id) ?? []), t.token]);
  return rows.flatMap((row) =>
    (byUser.get(row.user_id) ?? []).map((to) => ({
      to,
      title: row.title,
      body: row.body,
      data: row.data,
      sound: 'default' as const,
      _outboxId: row.id,
    })),
  );
}

export type Outcome = {
  /** Filas de la bandeja que se pueden dar por enviadas (al menos un celular lo recibió, o no hay celulares). */
  sentIds: string[];
  /** Filas para reintentar más tarde (falló el envío a todos sus celulares). */
  retryIds: string[];
  /** Tokens que Expo dice que ya no existen: se borran. */
  invalidTokens: string[];
};

/** Cruza los mensajes enviados con las respuestas (mismo orden) y decide qué hacer con cada fila. */
export function classifyTickets(
  rows: OutboxRow[],
  messages: PushMessage[],
  tickets: ExpoTicket[],
): Outcome {
  const okByRow = new Map<string, boolean>();
  const invalidTokens: string[] = [];
  messages.forEach((message, index) => {
    const ticket = tickets[index];
    const ok = ticket?.status === 'ok';
    okByRow.set(message._outboxId, (okByRow.get(message._outboxId) ?? false) || ok);
    if (ticket?.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
      invalidTokens.push(message.to);
    }
  });

  const sentIds: string[] = [];
  const retryIds: string[] = [];
  for (const row of rows) {
    const had = okByRow.has(row.id);
    // Sin celulares registrados no hay nada que reintentar; con celulares, si ninguno lo recibió, se reintenta.
    if (!had || okByRow.get(row.id)) sentIds.push(row.id);
    else if (row.attempts + 1 >= MAX_ATTEMPTS) sentIds.push(row.id);
    else retryIds.push(row.id);
  }
  return { sentIds, retryIds, invalidTokens };
}
