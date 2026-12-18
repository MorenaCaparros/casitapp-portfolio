import type { Member, MemberWithBalance } from '@/features/household/api';
import {
  balanceOf,
  canManage,
  colorFor,
  initialOf,
  PROFILE_COLORS,
  switchableProfiles,
} from '@/features/household/profiles';

function member(overrides: Partial<Member>): Member {
  return {
    id: 'm0',
    household_id: 'h1',
    user_id: null,
    display_name: 'Sin nombre',
    role: 'child',
    avatar: null,
    color: null,
    birth_year: null,
    analytics_enabled: false,
    created_at: '2026-11-17T00:00:00Z',
    removed_at: null,
    ...overrides,
  };
}

describe('switchableProfiles', () => {
  const me = member({ id: 'me', user_id: 'u1', role: 'admin', display_name: 'Mamá' });
  const otherAdult = member({ id: 'dad', user_id: 'u2', role: 'adult', display_name: 'Papá' });
  const kid = member({ id: 'kid', display_name: 'Mica' });
  const teenWithoutAccount = member({ id: 'teen', role: 'teen', display_name: 'Joaquín' });
  const teenWithAccount = member({ id: 'teen2', role: 'teen', user_id: 'u3' });
  const removedKid = member({ id: 'old', removed_at: '2026-11-01T00:00:00Z' });

  it('incluye mi perfil y los perfiles sin cuenta, y deja afuera a los demás adultos y cuentas', () => {
    const ids = switchableProfiles(
      [me, otherAdult, kid, teenWithoutAccount, teenWithAccount, removedKid],
      me,
    ).map((m) => m.id);
    expect(ids).toEqual(['me', 'kid', 'teen']);
  });
});

describe('perfiles', () => {
  it('usa el color de la persona o uno estable derivado de su id', () => {
    expect(colorFor({ id: 'a', color: '#123456' })).toBe('#123456');
    const derived = colorFor({ id: 'abc', color: null });
    expect(PROFILE_COLORS).toContain(derived);
    expect(colorFor({ id: 'abc', color: null })).toBe(derived);
  });

  it('toma la inicial en mayúscula', () => {
    expect(initialOf('  lucía')).toBe('L');
    expect(initialOf('')).toBe('?');
  });

  it('lee el saldo sea objeto, lista o vacío', () => {
    const base = member({}) as MemberWithBalance;
    expect(balanceOf({ ...base, member_balances: { balance: 30 } })).toBe(30);
    expect(balanceOf({ ...base, member_balances: [{ balance: 12 }] })).toBe(12);
    expect(balanceOf({ ...base, member_balances: null })).toBe(0);
  });

  it('solo el administrador gestiona', () => {
    expect(canManage({ role: 'admin' })).toBe(true);
    expect(canManage({ role: 'adult' })).toBe(false);
    expect(canManage({ role: 'child' })).toBe(false);
  });
});
