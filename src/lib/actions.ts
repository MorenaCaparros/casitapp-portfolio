import { onlineManager } from '@tanstack/react-query';
import { t } from 'i18next';

import {
  confirmReview,
  fetchMemberReview,
  fetchReview,
  reviewMemberNow,
  setSelfDone,
  takeFreeTask,
} from '@/features/week/api';
import type { ReviewException } from '@/features/week/review';
import { requestVoucher } from '@/features/rewards/api';
import { ConflictError } from '@/lib/conflict';
import { track, type AnalyticsEvent } from '@/lib/analytics';
import { getErrorMessage } from '@/lib/errors';
import { appStorage } from '@/lib/appStorage';
import { newId } from '@/lib/id';
import { isNetworkError } from '@/lib/networkError';
import {
  createActionQueue,
  type ActionType,
  type ExecuteResult,
  type QueuedAction,
} from '@/lib/offlineQueue';
import { useSessionStore } from '@/stores/session';

export type ActionPayloads = {
  mark_done: { assignmentId: string; value: number };
  take_free: { taskId: string; memberId: string; times?: number };
  /** `reviewerId`: mi perfil, para saber si una revisión ya confirmada la confirmé yo. */
  confirm_review: { reviewId: string; exceptions: ReviewException[]; reviewerId: string };
  /** Revisión anticipada de una persona (semana abierta). */
  review_member: {
    weekId: string;
    memberId: string;
    exceptions: ReviewException[];
    reviewerId: string;
  };
  request_voucher: { rewardId: string; memberId: string };
};

/** Código de Postgres de "estado no permitido": confirm_review lo lanza si la revisión ya estaba confirmada. */
const ALREADY_DONE = '55000';

/** Manda UNA acción al servidor. Las que duplicarían efecto llevan el id de la acción como `clientId`. */
export async function executeAction(action: QueuedAction): Promise<ExecuteResult> {
  switch (action.type) {
    case 'mark_done': {
      const p = action.payload as ActionPayloads['mark_done'];
      await setSelfDone(p.assignmentId, p.value);
      return 'done';
    }
    case 'take_free': {
      const p = action.payload as ActionPayloads['take_free'];
      await takeFreeTask({ ...p, clientId: action.id });
      return 'done';
    }
    case 'confirm_review': {
      const p = action.payload as ActionPayloads['confirm_review'];
      try {
        await confirmReview(p.reviewId, p.exceptions);
        return 'done';
      } catch (error) {
        if ((error as { code?: string }).code !== ALREADY_DONE) throw error;
        // Ya no estaba pendiente: ver quién decidió para no perder cambios en silencio.
        const review = await fetchReview(p.reviewId);
        if (review?.status === 'confirmed' && review.reviewed_by === p.reviewerId) return 'already';
        if (review?.status === 'auto_closed' && p.exceptions.length === 0) return 'already';
        throw new ConflictError(
          review?.status === 'auto_closed' ? 'reviewAutoClosed' : 'reviewTaken',
        );
      }
    }
    case 'review_member': {
      const p = action.payload as ActionPayloads['review_member'];
      try {
        await reviewMemberNow(p.memberId, p.weekId, p.exceptions);
        return 'done';
      } catch (error) {
        if ((error as { code?: string }).code !== ALREADY_DONE) throw error;
        const review = await fetchMemberReview(p.weekId, p.memberId);
        if (review?.status === 'confirmed' && review.reviewed_by === p.reviewerId) return 'already';
        throw new ConflictError('reviewTaken');
      }
    }
    case 'request_voucher': {
      const p = action.payload as ActionPayloads['request_voucher'];
      await requestVoucher(p.rewardId, p.memberId, action.id);
      return 'done';
    }
  }
}

export const actionQueue = createActionQueue({
  storage: appStorage,
  getStorageKey: () => {
    const userId = useSessionStore.getState().session?.user.id;
    return userId ? `queue.${userId}` : null;
  },
  execute: executeAction,
  isNetworkError,
  describeError: (error, action) =>
    `${t(`offline.actions.${action.type}`)}: ${getErrorMessage(error as { message?: string; code?: string }, t)}`,
  uuid: newId,
});

export type SubmitResult = 'done' | 'queued';

const EVENT_FOR: Record<ActionType, AnalyticsEvent> = {
  mark_done: 'task_marked',
  take_free: 'free_task_taken',
  confirm_review: 'review_confirmed',
  review_member: 'review_confirmed',
  request_voucher: 'voucher_requested',
};

/**
 * Hace la acción ahora si hay conexión; si no, la guarda y se manda sola al volver.
 * Si ya hay acciones esperando, esta se pone detrás para no cambiar el orden.
 * Los rechazos del servidor (saldo, permisos, semana cerrada…) se propagan como error.
 */
export async function submitAction<T extends ActionType>(
  type: T,
  payload: T extends keyof ActionPayloads ? ActionPayloads[T] : never,
  options: { key?: string } = {},
): Promise<SubmitResult> {
  const id = newId();
  const data = payload as unknown as Record<string, unknown>;

  if (!onlineManager.isOnline() || actionQueue.size() > 0) {
    actionQueue.enqueue(type, data, { id, key: options.key });
    if (onlineManager.isOnline()) void actionQueue.flush();
    track(EVENT_FOR[type], { queued: true });
    return 'queued';
  }

  try {
    await executeAction({ id, type, payload: data, createdAt: Date.now(), attempts: 0 });
    track(EVENT_FOR[type], { queued: false });
    return 'done';
  } catch (error) {
    if (!isNetworkError(error)) throw error;
    // Pudo haber llegado al servidor sin que lo supiéramos: se reintenta con el MISMO id.
    actionQueue.enqueue(type, data, { id, key: options.key });
    track(EVENT_FOR[type], { queued: true });
    return 'queued';
  }
}
