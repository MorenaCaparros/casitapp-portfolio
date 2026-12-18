import { onlineManager } from '@tanstack/react-query';

import '@/lib/i18n';

import {
  confirmReview,
  fetchMemberReview,
  fetchReview,
  reviewMemberNow,
  setSelfDone,
  takeFreeTask,
} from '@/features/week/api';
import { requestVoucher } from '@/features/rewards/api';
import { actionQueue, executeAction, submitAction } from '@/lib/actions';
import { setAppStorage, createMemoryStorage } from '@/lib/appStorage';
import { ConflictError } from '@/lib/conflict';
import { useSessionStore } from '@/stores/session';

jest.mock('@/features/week/api', () => ({
  confirmReview: jest.fn(),
  fetchReview: jest.fn(),
  fetchMemberReview: jest.fn(),
  reviewMemberNow: jest.fn(),
  setSelfDone: jest.fn(),
  takeFreeTask: jest.fn(),
}));
jest.mock('@/features/rewards/api', () => ({ requestVoucher: jest.fn() }));

const mockConfirm = jest.mocked(confirmReview);
const mockFetchReview = jest.mocked(fetchReview);
const mockReviewNow = jest.mocked(reviewMemberNow);
const mockMemberReview = jest.mocked(fetchMemberReview);
const mockSelfDone = jest.mocked(setSelfDone);
const mockTake = jest.mocked(takeFreeTask);
const mockRequest = jest.mocked(requestVoucher);

const NETWORK = Object.assign(new Error('TypeError: Failed to fetch'), { code: '' });

function login(userId: string | null) {
  useSessionStore.setState({ session: userId ? ({ user: { id: userId } } as never) : null });
}

describe('acciones sin conexión', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setAppStorage(createMemoryStorage());
    login('u1');
    onlineManager.setOnline(true);
    [mockSelfDone, mockConfirm].forEach((m) => m.mockResolvedValue(undefined));
    mockTake.mockResolvedValue('assignment');
    mockRequest.mockResolvedValue('voucher');
  });

  describe('executeAction', () => {
    const action = (
      type: Parameters<typeof actionQueue.enqueue>[0],
      payload: Record<string, unknown>,
    ) => ({
      id: 'cid-1',
      type,
      payload,
      createdAt: 0,
      attempts: 0,
    });

    describe('review_member (Revisar ahora)', () => {
      const payload = { weekId: 'w1', memberId: 'm2', exceptions: [], reviewerId: 'm1' };

      it('llama a la revisión anticipada de esa persona y semana', async () => {
        mockReviewNow.mockResolvedValue(undefined);
        await expect(executeAction(action('review_member', payload))).resolves.toBe('done');
        expect(mockReviewNow).toHaveBeenCalledWith('m2', 'w1', []);
      });

      it('si ya la confirmé yo (reenvío) cuenta como hecha', async () => {
        mockReviewNow.mockRejectedValue({ code: '55000' });
        mockMemberReview.mockResolvedValue({
          id: 'r',
          status: 'confirmed',
          reviewed_by: 'm1',
        } as never);
        await expect(executeAction(action('review_member', payload))).resolves.toBe('already');
      });

      it('si la confirmó otra persona avisa el conflicto en vez de perder los cambios en silencio', async () => {
        mockReviewNow.mockRejectedValue({ code: '55000' });
        mockMemberReview.mockResolvedValue({
          id: 'r',
          status: 'confirmed',
          reviewed_by: 'm9',
        } as never);
        await expect(executeAction(action('review_member', payload))).rejects.toBeInstanceOf(
          ConflictError,
        );
      });
    });

    it('tomar una libre manda el id de la acción como clientId (así reenviarla no suma dos veces)', async () => {
      await executeAction(action('take_free', { taskId: 't1', memberId: 'm1' }));
      expect(mockTake).toHaveBeenCalledWith({ taskId: 't1', memberId: 'm1', clientId: 'cid-1' });
    });

    it('pedir una recompensa también', async () => {
      await executeAction(action('request_voucher', { rewardId: 'r1', memberId: 'm1' }));
      expect(mockRequest).toHaveBeenCalledWith('r1', 'm1', 'cid-1');
    });

    const ALREADY = { code: '55000', message: 'La revisión ya fue confirmada' };
    const confirmAction = (exceptions: unknown[] = []) =>
      action('confirm_review', { reviewId: 'r1', exceptions, reviewerId: 'me' });
    const reviewState = (status: string, reviewed_by: string | null) =>
      mockFetchReview.mockResolvedValue({ status, reviewed_by } as never);

    it('si ya la había confirmado yo (se perdió la respuesta) cuenta como hecha', async () => {
      mockConfirm.mockRejectedValue(ALREADY);
      reviewState('confirmed', 'me');
      await expect(
        executeAction(confirmAction([{ assignment_id: 'a1', completed: 5, half: 0 }])),
      ).resolves.toBe('already');
    });

    it('si se cerró sola como Todo OK y yo también tocaba Todo OK, da lo mismo', async () => {
      mockConfirm.mockRejectedValue(ALREADY);
      reviewState('auto_closed', null);
      await expect(executeAction(confirmAction([]))).resolves.toBe('already');
    });

    it('si se cerró sola y yo tenía cambios, avisa que no se aplicaron (no se pierden en silencio)', async () => {
      mockConfirm.mockRejectedValue(ALREADY);
      reviewState('auto_closed', null);
      await expect(
        executeAction(confirmAction([{ assignment_id: 'a1', completed: 5, half: 0 }])),
      ).rejects.toMatchObject({
        code: 'conflict',
        reason: 'reviewAutoClosed',
      });
    });

    it('si la revisó otra persona, avisa', async () => {
      mockConfirm.mockRejectedValue(ALREADY);
      reviewState('confirmed', 'otro');
      await expect(executeAction(confirmAction([]))).rejects.toMatchObject({
        code: 'conflict',
        reason: 'reviewTaken',
      });
    });

    it('si no se puede consultar por falta de red, queda para reintentar', async () => {
      mockConfirm.mockRejectedValue(ALREADY);
      mockFetchReview.mockRejectedValue(NETWORK);
      await expect(executeAction(confirmAction([]))).rejects.toBe(NETWORK);
    });

    it('otros rechazos de la revisión sí se propagan', async () => {
      mockConfirm.mockRejectedValue({ code: '42501', message: 'No autorizado' });
      await expect(
        executeAction(
          action('confirm_review', { reviewId: 'r1', exceptions: [], reviewerId: 'me' }),
        ),
      ).rejects.toMatchObject({
        code: '42501',
      });
    });

    it('marcar una tarea de una semana cerrada es un conflicto', async () => {
      mockSelfDone.mockRejectedValue(new ConflictError());
      await expect(
        executeAction(action('mark_done', { assignmentId: 'a1', value: 2 })),
      ).rejects.toMatchObject({
        code: 'conflict',
      });
    });
  });

  describe('submitAction', () => {
    it('con conexión lo hace en el momento y no deja nada en la cola', async () => {
      await expect(submitAction('take_free', { taskId: 't1', memberId: 'm1' })).resolves.toBe(
        'done',
      );
      expect(mockTake).toHaveBeenCalledTimes(1);
      expect(actionQueue.size()).toBe(0);
    });

    it('sin conexión la guarda y no llama al servidor', async () => {
      onlineManager.setOnline(false);
      await expect(submitAction('take_free', { taskId: 't1', memberId: 'm1' })).resolves.toBe(
        'queued',
      );
      expect(mockTake).not.toHaveBeenCalled();
      expect(actionQueue.size()).toBe(1);
    });

    it('al volver la conexión se manda UNA vez, con el id con el que se guardó', async () => {
      onlineManager.setOnline(false);
      await submitAction('request_voucher', { rewardId: 'r1', memberId: 'm1' });
      const savedId = actionQueue.items()[0].id;

      onlineManager.setOnline(true);
      const result = await actionQueue.flush();
      await actionQueue.flush();

      expect(result.sent).toBe(1);
      expect(mockRequest).toHaveBeenCalledTimes(1);
      expect(mockRequest).toHaveBeenCalledWith('r1', 'm1', savedId);
      expect(actionQueue.size()).toBe(0);
    });

    it('si falla la red a mitad de camino, se guarda con el MISMO id que se intentó', async () => {
      mockTake.mockRejectedValueOnce(NETWORK);
      await expect(submitAction('take_free', { taskId: 't1', memberId: 'm1' })).resolves.toBe(
        'queued',
      );
      const firstTryId = mockTake.mock.calls[0][0].clientId;

      expect(actionQueue.items()[0].id).toBe(firstTryId);
      await actionQueue.flush();
      expect(mockTake.mock.calls[1][0].clientId).toBe(firstTryId);
    });

    it('un rechazo del servidor llega a la pantalla y no se encola', async () => {
      mockRequest.mockRejectedValue({ code: '23514', message: 'Saldo insuficiente' });
      await expect(
        submitAction('request_voucher', { rewardId: 'r1', memberId: 'm1' }),
      ).rejects.toMatchObject({
        code: '23514',
      });
      expect(actionQueue.size()).toBe(0);
    });

    it('si ya hay acciones esperando, la nueva se pone detrás (no cambia el orden)', async () => {
      onlineManager.setOnline(false);
      await submitAction('take_free', { taskId: 't1', memberId: 'm1' });
      onlineManager.setOnline(true);
      const order: string[] = [];
      mockTake.mockImplementation(async () => {
        order.push('take');
        return 'x';
      });
      mockConfirm.mockImplementation(async () => {
        order.push('confirm');
      });

      await expect(
        submitAction('confirm_review', { reviewId: 'r1', exceptions: [], reviewerId: 'me' }),
      ).resolves.toBe('queued');
      await actionQueue.flush();
      expect(order).toEqual(['take', 'confirm']);
    });

    it('marcar la misma tarea varias veces sin conexión manda solo la última', async () => {
      onlineManager.setOnline(false);
      for (const value of [1, 2, 3]) {
        await submitAction('mark_done', { assignmentId: 'a1', value }, { key: 'mark:a1' });
      }
      expect(actionQueue.size()).toBe(1);

      onlineManager.setOnline(true);
      await actionQueue.flush();
      expect(mockSelfDone).toHaveBeenCalledTimes(1);
      expect(mockSelfDone).toHaveBeenCalledWith('a1', 3);
    });

    it('una acción que el servidor rechaza al reenviar deja un aviso con el motivo', async () => {
      onlineManager.setOnline(false);
      await submitAction('mark_done', { assignmentId: 'a1', value: 2 }, { key: 'mark:a1' });
      mockSelfDone.mockRejectedValue(new ConflictError());

      onlineManager.setOnline(true);
      const result = await actionQueue.flush();

      expect(result.failed).toBe(1);
      expect(actionQueue.failures()[0].message).toMatch(/Marcar tarea/);
      expect(actionQueue.failures()[0].message).toMatch(/semana se cerró/);
    });

    it('cada persona tiene su cola: al cambiar de cuenta no se mandan las acciones de otra', async () => {
      onlineManager.setOnline(false);
      await submitAction('take_free', { taskId: 't1', memberId: 'm1' });
      login('u2');
      expect(actionQueue.size()).toBe(0);

      onlineManager.setOnline(true);
      await actionQueue.flush();
      expect(mockTake).not.toHaveBeenCalled();

      login('u1');
      expect(actionQueue.size()).toBe(1);
    });
  });
});
