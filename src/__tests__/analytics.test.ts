import {
  configureAnalytics,
  isAnalyticsActive,
  sanitizeParams,
  setAnalyticsProvider,
  track,
} from '@/lib/analytics';

const logEvent = jest.fn();

describe('analítica y privacidad', () => {
  beforeEach(() => {
    logEvent.mockReset();
    setAnalyticsProvider({ logEvent });
    configureAnalytics({ consent: true, childMode: false });
  });
  afterAll(() => setAnalyticsProvider(null));

  it('con el consentimiento de un adulto y un proveedor, manda el evento', () => {
    track('review_confirmed', { queued: false, with_changes: true });
    expect(logEvent).toHaveBeenCalledWith('review_confirmed', {
      queued: false,
      with_changes: true,
    });
  });

  it('sin consentimiento no manda nada', () => {
    configureAnalytics({ consent: false, childMode: false });
    track('task_marked');
    expect(logEvent).not.toHaveBeenCalled();
    expect(isAnalyticsActive()).toBe(false);
  });

  it('en modo niño no manda nada, aunque el adulto haya dado el consentimiento', () => {
    configureAnalytics({ consent: true, childMode: true });
    track('task_marked');
    expect(logEvent).not.toHaveBeenCalled();
  });

  it('sin proveedor (todavía no hay Firebase) es un no-op', () => {
    setAnalyticsProvider(null);
    expect(() => track('task_marked')).not.toThrow();
    expect(isAnalyticsActive()).toBe(false);
  });

  it('descarta cualquier parámetro que no esté permitido (nombres, textos, ids)', () => {
    track('voucher_requested', {
      queued: false,
      reward_name: 'Helado de Mica',
      member_id: 'abc',
      email: 'a@b.com',
    });
    expect(logEvent).toHaveBeenCalledWith('voucher_requested', { queued: false });
  });

  it('solo deja pasar etiquetas, no frases ni emails', () => {
    expect(sanitizeParams('invite_created', { role: 'adult' })).toEqual({ role: 'adult' });
    expect(sanitizeParams('invite_created', { role: 'Mica Pérez' })).toEqual({});
    expect(sanitizeParams('invite_created', { role: 'mica@correo.com' })).toEqual({});
    expect(sanitizeParams('invite_created', { role: 'x'.repeat(41) })).toEqual({});
    expect(sanitizeParams('task_marked', { queued: NaN })).toEqual({});
  });

  it('si el proveedor falla, la app sigue', () => {
    logEvent.mockImplementation(() => {
      throw new Error('boom');
    });
    expect(() => track('task_marked')).not.toThrow();
  });
});
