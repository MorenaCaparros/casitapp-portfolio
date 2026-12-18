import { configureAnalytics, setAnalyticsProvider, track } from '@/lib/analytics';
import { initFirebase } from '@/lib/firebase';

const mockLogEvent = jest.fn();
const mockSetAnalytics = jest.fn();
const mockSetCrashlytics = jest.fn();
const mockReset = jest.fn();
const mockDeleteReports = jest.fn();
jest.mock('@react-native-firebase/analytics', () => ({
  getAnalytics: () => 'A',
  logEvent: (...a: unknown[]) => mockLogEvent(...a),
  resetAnalyticsData: (...a: unknown[]) => mockReset(...a),
  setAnalyticsCollectionEnabled: (...a: unknown[]) => mockSetAnalytics(...a),
}));
jest.mock('@react-native-firebase/crashlytics', () => ({
  getCrashlytics: () => 'C',
  deleteUnsentReports: (...a: unknown[]) => mockDeleteReports(...a),
  setCrashlyticsCollectionEnabled: (...a: unknown[]) => mockSetCrashlytics(...a),
}));

describe('Firebase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    configureAnalytics({ consent: false, childMode: false });
    initFirebase();
  });
  afterAll(() => setAnalyticsProvider(null));

  it('arranca apagado: sin consentimiento no se manda nada', () => {
    track('task_marked', { queued: false });
    expect(mockLogEvent).not.toHaveBeenCalled();
  });

  it('con el consentimiento de un adulto se prenden analítica y reportes de errores', () => {
    configureAnalytics({ consent: true, childMode: false });
    expect(mockSetAnalytics).toHaveBeenLastCalledWith('A', true);
    expect(mockSetCrashlytics).toHaveBeenLastCalledWith('C', true);
    track('task_marked', { queued: false, nombre: 'Ana' });
    expect(mockLogEvent).toHaveBeenCalledWith('A', 'task_marked', { queued: false });
  });

  it('en modo niño se apagan las dos', () => {
    configureAnalytics({ consent: true, childMode: false });
    configureAnalytics({ consent: true, childMode: true });
    expect(mockSetAnalytics).toHaveBeenLastCalledWith('A', false);
    expect(mockSetCrashlytics).toHaveBeenLastCalledWith('C', false);
  });

  it('al iniciar apaga explícitamente, aunque hubiera quedado prendido de antes', () => {
    expect(mockSetAnalytics).toHaveBeenCalledWith('A', false);
    expect(mockSetCrashlytics).toHaveBeenCalledWith('C', false);
  });

  it('abrir directo en modo niño también manda apagar', () => {
    mockSetAnalytics.mockClear();
    configureAnalytics({ consent: true, childMode: true });
    expect(mockSetAnalytics).toHaveBeenLastCalledWith('A', false);
  });

  it('al apagarse borra lo que quedaba sin mandar', () => {
    configureAnalytics({ consent: true, childMode: false });
    expect(mockReset).not.toHaveBeenCalled();
    configureAnalytics({ consent: false, childMode: false });
    expect(mockReset).toHaveBeenCalled();
    expect(mockDeleteReports).toHaveBeenCalled();
  });
});
