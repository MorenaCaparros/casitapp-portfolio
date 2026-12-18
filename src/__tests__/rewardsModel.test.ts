import {
  audienceAllows,
  canApprove,
  canUse,
  missingPoints,
  nextBonus,
  type BonusTier,
} from '@/features/rewards/model';

describe('audiencia de las recompensas', () => {
  it.each([
    ['all', 'child', true],
    ['all', 'admin', true],
    ['adults', 'admin', true],
    ['adults', 'adult', true],
    ['adults', 'teen', false],
    ['adults', 'child', false],
    ['minors', 'child', true],
    ['minors', 'teen', true],
    ['minors', 'adult', false],
    ['minors', 'admin', false],
  ] as const)('%s para %s -> %s', (audience, role, expected) => {
    expect(audienceAllows(audience, role)).toBe(expected);
  });
});

describe('puntos y permisos', () => {
  it('calcula cuántos puntos faltan', () => {
    expect(missingPoints(60, 45)).toBe(15);
    expect(missingPoints(60, 60)).toBe(0);
    expect(missingPoints(60, 100)).toBe(0);
  });

  it('un adulto aprueba lo de otros, pero lo propio solo si es el único adulto', () => {
    const base = { meId: 'me', requestedBy: 'kid', adultCount: 2 };
    expect(canApprove({ ...base, meRole: 'adult' })).toBe(true);
    expect(canApprove({ ...base, meRole: 'teen' })).toBe(false);
    expect(canApprove({ ...base, meRole: 'child' })).toBe(false);
    expect(canApprove({ ...base, meRole: 'adult', requestedBy: 'me' })).toBe(false);
    expect(canApprove({ ...base, meRole: 'admin', requestedBy: 'me', adultCount: 1 })).toBe(true);
  });

  it('usa un vale aprobado un adulto, o la adolescente si es suyo', () => {
    const base = { meId: 'me', requestedBy: 'kid', status: 'approved' as const };
    expect(canUse({ ...base, meRole: 'adult' })).toBe(true);
    expect(canUse({ ...base, meRole: 'teen' })).toBe(false);
    expect(canUse({ ...base, meRole: 'teen', requestedBy: 'me' })).toBe(true);
    expect(canUse({ ...base, meRole: 'child' })).toBe(false);
    expect(canUse({ ...base, meRole: 'adult', status: 'requested' })).toBe(false);
    expect(canUse({ ...base, meRole: 'adult', status: 'used' })).toBe(false);
  });
});

describe('bonus de la próxima semana perfecta', () => {
  const tiers: BonusTier[] = [
    { weeks: 1, bonus_pct: 0 },
    { weeks: 2, bonus_pct: 10 },
    { weeks: 3, bonus_pct: 20 },
    { weeks: 4, bonus_pct: 30 },
  ];

  it.each([
    [0, 0],
    [1, 10],
    [2, 20],
    [3, 30],
    [9, 30],
  ])('racha %s -> próximo bonus %s %%', (weeks, expected) => {
    expect(nextBonus(weeks, tiers)).toBe(expected);
  });

  it('sin tramos no hay bonus', () => {
    expect(nextBonus(3, [])).toBe(0);
  });
});
