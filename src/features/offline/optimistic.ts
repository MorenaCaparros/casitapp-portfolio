import type { QueryClient } from '@tanstack/react-query';

import type { AssignmentWithTask, PendingReview } from '@/features/week/api';

/** Muestra ya el contador nuevo; si el servidor lo rechaza, la recarga lo corrige. */
export function applySelfDone(client: QueryClient, assignmentId: string, value: number) {
  client.setQueriesData<AssignmentWithTask[]>({ queryKey: ['assignments'] }, (old) =>
    old?.map((a) => (a.id === assignmentId ? { ...a, self_done_count: value } : a)),
  );
}

/** La revisión ya se confirmó en este celular: se saca de la lista aunque falte enviarla. */
export function hidePendingReview(client: QueryClient, reviewId: string) {
  client.setQueriesData<PendingReview[]>({ queryKey: ['reviews'] }, (old) =>
    old?.filter((r) => r.id !== reviewId),
  );
}
