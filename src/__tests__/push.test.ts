import { registerPushToken, unregisterPushToken } from '@/features/notifications/api';
import { disablePush, enablePush, isPushEnabled } from '@/features/notifications/push';
import { createMemoryStorage, setAppStorage } from '@/lib/appStorage';

const mockDevice = { isDevice: true };
const mockConstants: { expoConfig: unknown; easConfig: unknown } = {
  expoConfig: { extra: { eas: { projectId: 'proj-1' } } },
  easConfig: undefined,
};
const mockNotifications = {
  __esModule: true,
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  AndroidImportance: { DEFAULT: 3 },
};

jest.mock('expo-device', () => ({
  __esModule: true,
  get isDevice() {
    return mockDevice.isDevice;
  },
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return mockConstants.expoConfig;
    },
    get easConfig() {
      return mockConstants.easConfig;
    },
  },
}));
jest.mock('expo-notifications', () => mockNotifications);
jest.mock('expo-secure-store', () => ({}));
jest.mock('@/features/notifications/api', () => ({
  registerPushToken: jest.fn(),
  unregisterPushToken: jest.fn(),
}));

const mockRegister = jest.mocked(registerPushToken);
const mockUnregister = jest.mocked(unregisterPushToken);

describe('avisos push', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setAppStorage(createMemoryStorage());
    mockDevice.isDevice = true;
    mockConstants.expoConfig = { extra: { eas: { projectId: 'proj-1' } } };
    mockNotifications.getPermissionsAsync.mockResolvedValue({ status: 'granted' });
    mockNotifications.getExpoPushTokenAsync.mockResolvedValue({
      data: 'ExponentPushToken[abc123abc123]',
    });
    mockRegister.mockResolvedValue(undefined);
    mockUnregister.mockResolvedValue(undefined);
  });

  it('con permiso y proyecto, registra el token en el servidor', async () => {
    await expect(enablePush()).resolves.toBe('registered');
    expect(mockRegister).toHaveBeenCalledWith(
      'ExponentPushToken[abc123abc123]',
      expect.stringMatching(/ios|android/),
    );
    expect(isPushEnabled()).toBe(true);
  });

  it('si todavía no hay permiso lo pide', async () => {
    mockNotifications.getPermissionsAsync.mockResolvedValue({ status: 'undetermined' });
    mockNotifications.requestPermissionsAsync.mockResolvedValue({ status: 'granted' });
    await expect(enablePush()).resolves.toBe('registered');
    expect(mockNotifications.requestPermissionsAsync).toHaveBeenCalled();
  });

  it('si la persona no da el permiso, no registra nada', async () => {
    mockNotifications.getPermissionsAsync.mockResolvedValue({ status: 'denied' });
    mockNotifications.requestPermissionsAsync.mockResolvedValue({ status: 'denied' });
    await expect(enablePush()).resolves.toBe('denied');
    expect(mockRegister).not.toHaveBeenCalled();
    expect(isPushEnabled()).toBe(false);
  });

  it('sin proyecto de Expo todavía, no está disponible y no toca nada', async () => {
    mockConstants.expoConfig = {};
    await expect(enablePush()).resolves.toBe('unavailable');
    expect(mockNotifications.getPermissionsAsync).not.toHaveBeenCalled();
  });

  it('en un simulador no está disponible', async () => {
    mockDevice.isDevice = false;
    await expect(enablePush()).resolves.toBe('unavailable');
  });

  it('si algo falla (por ejemplo Expo Go) no rompe la app', async () => {
    mockNotifications.getExpoPushTokenAsync.mockRejectedValue(new Error('no disponible'));
    await expect(enablePush()).resolves.toBe('unavailable');
    expect(isPushEnabled()).toBe(false);
  });

  it('desactivar da de baja el token y este celular deja de usarlo, aunque falle la red', async () => {
    await enablePush();
    mockUnregister.mockRejectedValue(new Error('sin conexión'));
    await expect(disablePush()).resolves.toBeUndefined();
    expect(mockUnregister).toHaveBeenCalledWith('ExponentPushToken[abc123abc123]');
    expect(isPushEnabled()).toBe(false);
  });
});
