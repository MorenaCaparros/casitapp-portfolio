import { validateCredentials } from '@/features/auth/validation';
import { isValidPin } from '@/features/household/pin';

describe('validateCredentials', () => {
  it('acepta credenciales correctas', () => {
    expect(validateCredentials('login', 'ana@mail.com', 'secreto')).toEqual({});
  });

  it('pide un email con @ y una contraseña', () => {
    expect(validateCredentials('login', 'ana', '')).toEqual({
      email: 'invalidEmail',
      password: 'required',
    });
  });

  it('al registrarse exige al menos 8 caracteres, pero al entrar no', () => {
    expect(validateCredentials('register', 'ana@mail.com', '1234567')).toEqual({
      password: 'passwordTooShort',
    });
    expect(validateCredentials('login', 'ana@mail.com', '12345')).toEqual({});
  });
});

describe('isValidPin', () => {
  it.each([
    ['1234', true],
    ['123456', true],
    ['123', false],
    ['1234567', false],
    ['12a4', false],
    ['', false],
  ])('%s -> %s', (pin, expected) => {
    expect(isValidPin(pin)).toBe(expected);
  });
});
