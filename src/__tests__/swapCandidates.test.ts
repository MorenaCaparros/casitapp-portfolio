import { swapCandidates, type SwapAssignment } from '@/features/swaps/model';

const a = (
  id: string,
  member_id: string,
  task_id: string,
  extra: Partial<SwapAssignment> = {},
): SwapAssignment => ({
  id,
  member_id,
  task_id,
  source: 'assigned',
  quota: 1,
  ...extra,
});

describe('candidatos a intercambio', () => {
  it('ofrece las tareas de otras personas que no se cruzan con las propias', () => {
    const all = [a('1', 'mom', 'barrer'), a('2', 'kid', 'trapo'), a('3', 'dad', 'bano')];
    expect(swapCandidates(all, '1').map((x) => x.id)).toEqual(['2', '3']);
  });

  it('no ofrece las propias', () => {
    const all = [a('1', 'mom', 'barrer'), a('2', 'mom', 'trapo'), a('3', 'kid', 'bano')];
    expect(swapCandidates(all, '1').map((x) => x.id)).toEqual(['3']);
  });

  it('no ofrece una tarea que yo ya tengo (la base lo rechazaría)', () => {
    const all = [
      a('1', 'mom', 'barrer'),
      a('2', 'mom', 'platos', { source: 'shared_quota' }),
      a('3', 'kid', 'platos', { source: 'shared_quota' }),
    ];
    expect(swapCandidates(all, '1')).toEqual([]);
  });

  it('no ofrece si la otra persona ya tiene mi tarea', () => {
    const all = [
      a('1', 'mom', 'platos', { source: 'shared_quota' }),
      a('2', 'kid', 'platos', { source: 'shared_quota' }),
      a('3', 'kid', 'trapo'),
    ];
    expect(swapCandidates(all, '1').map((x) => x.id)).toEqual([]);
  });

  it('las libres tomadas no se intercambian, ni de un lado ni del otro', () => {
    const all = [
      a('1', 'mom', 'auto', { source: 'free_taken' }),
      a('2', 'kid', 'trapo'),
      a('3', 'dad', 'bano', { source: 'free_taken' }),
      a('4', 'dad', 'barrer'),
    ];
    expect(swapCandidates(all, '1')).toEqual([]);
    expect(swapCandidates(all, '4').map((x) => x.id)).toEqual(['2']);
  });

  it('ignora las asignaciones sin cuota y devuelve vacío si no existe la de origen', () => {
    const all = [a('1', 'mom', 'barrer'), a('2', 'kid', 'trapo', { quota: 0 })];
    expect(swapCandidates(all, '1')).toEqual([]);
    expect(swapCandidates(all, 'nada')).toEqual([]);
  });
});
