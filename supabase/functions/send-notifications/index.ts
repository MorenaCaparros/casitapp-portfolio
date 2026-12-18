// Edge Function: vacía la bandeja de notificaciones y las manda por el servicio de push de Expo.
// Se invoca con un cron (pg_cron + pg_net, cada minuto); el secreto lo genera y valida la base (Vault). NO se probó contra
// Expo real todavía (hace falta un proyecto de Expo y un celular); la lógica pura está en _shared/push.ts.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import {
  buildMessages,
  chunk,
  classifyTickets,
  EXPO_BATCH_SIZE,
  MAX_ATTEMPTS,
  type ExpoTicket,
  type OutboxRow,
  type TokenRow,
} from '../_shared/push.ts';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

Deno.serve(async (req) => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // El secreto vive en la base (Vault): se lo preguntamos a ella en vez de guardarlo acá.
  const { data: authorized } = await supabase.rpc('verify_notifications_secret', {
    p_secret: req.headers.get('x-notifications-secret') ?? '',
  });
  if (authorized !== true) return new Response('unauthorized', { status: 401 });

  const { data: rows, error } = await supabase
    .from('notifications_outbox')
    .select('id, user_id, title, body, data, attempts')
    .is('sent_at', null)
    .lt('attempts', MAX_ATTEMPTS)
    .order('created_at')
    .limit(200);
  if (error) return new Response(error.message, { status: 500 });
  if (!rows || rows.length === 0) return Response.json({ sent: 0 });

  const outbox = rows as OutboxRow[];
  const userIds = [...new Set(outbox.map((r) => r.user_id))];
  const { data: tokenRows } = await supabase
    .from('push_tokens')
    .select('token, user_id')
    .in('user_id', userIds);
  const messages = buildMessages(outbox, (tokenRows ?? []) as TokenRow[]);

  const tickets: ExpoTicket[] = [];
  for (const batch of chunk(messages, EXPO_BATCH_SIZE)) {
    try {
      const response = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        // _outboxId es solo nuestro: no se manda a Expo.
        body: JSON.stringify(batch.map(({ _outboxId: _unused, ...message }) => message)),
      });
      const json = await response.json();
      const data = (json?.data ?? []) as ExpoTicket[];
      // Si Expo no respondió por todos, lo que falta cuenta como error (se reintenta).
      batch.forEach((_, i) =>
        tickets.push(data[i] ?? { status: 'error', message: 'sin respuesta' }),
      );
    } catch {
      batch.forEach(() => tickets.push({ status: 'error', message: 'red' }));
    }
  }

  const { sentIds, retryIds, invalidTokens } = classifyTickets(outbox, messages, tickets);
  if (sentIds.length) {
    await supabase
      .from('notifications_outbox')
      .update({ sent_at: new Date().toISOString() })
      .in('id', sentIds);
  }
  for (const id of retryIds) {
    const row = outbox.find((r) => r.id === id)!;
    await supabase
      .from('notifications_outbox')
      .update({ attempts: row.attempts + 1 })
      .eq('id', id);
  }
  if (invalidTokens.length) await supabase.from('push_tokens').delete().in('token', invalidTokens);

  return Response.json({
    sent: sentIds.length,
    retry: retryIds.length,
    removedTokens: invalidTokens.length,
  });
});
