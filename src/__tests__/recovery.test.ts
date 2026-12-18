import { RESET_REDIRECT, parseRecoveryLink } from '@/features/auth/recovery';

describe('enlace de recuperación de contraseña', () => {
  it('ignora un enlace con tokens: nadie puede meterte en su sesión', () => {
    expect(
      parseRecoveryLink(
        'casitapp://reset-password#access_token=AAA&refresh_token=BBB&type=recovery',
      ),
    ).toBeNull();
  });

  it('lee el código si viene en la consulta', () => {
    expect(parseRecoveryLink('casitapp://reset-password?code=abc123')).toEqual({
      kind: 'code',
      code: 'abc123',
    });
  });

  it('un enlace vencido o usado se reconoce como error', () => {
    expect(
      parseRecoveryLink('casitapp://reset-password#error=access_denied&error_code=otp_expired'),
    ).toEqual({ kind: 'error', code: 'otp_expired' });
  });

  it('sin datos útiles devuelve null', () => {
    expect(parseRecoveryLink(null)).toBeNull();
    expect(parseRecoveryLink('casitapp://reset-password')).toBeNull();
  });

  it('el destino del mail es la ruta de la app', () => {
    expect(RESET_REDIRECT).toBe('casitapp://reset-password');
  });
});
