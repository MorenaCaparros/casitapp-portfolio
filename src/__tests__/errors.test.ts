import i18n, { t as translate } from 'i18next';

import '@/lib/i18n';
import { getErrorMessage } from '@/lib/errors';

void i18n; // el módulo '@/lib/i18n' inicializa i18next
const t = translate;

describe('getErrorMessage', () => {
  it('traduce los códigos de Supabase Auth', () => {
    expect(
      getErrorMessage({ code: 'invalid_credentials', message: 'Invalid login credentials' }, t),
    ).toBe('El email o la contraseña no son correctos.');
    expect(getErrorMessage({ code: 'user_already_exists' }, t)).toContain('Ya existe una cuenta');
  });

  it('muestra el mensaje de las funciones de la base cuando es para la persona', () => {
    expect(getErrorMessage({ code: '22023', message: 'Invitación inválida o vencida' }, t)).toBe(
      'Invitación inválida o vencida',
    );
    expect(
      getErrorMessage({ code: '23505', message: 'Esta cuenta ya pertenece a un hogar' }, t),
    ).toBe('Esta cuenta ya pertenece a un hogar');
  });

  it('no muestra detalles técnicos de errores desconocidos', () => {
    expect(getErrorMessage({ code: 'XX000', message: 'relation "x" does not exist' }, t)).toBe(
      'Algo salió mal. Probá de nuevo en un rato.',
    );
    expect(getErrorMessage(null, t)).toBe('Algo salió mal. Probá de nuevo en un rato.');
  });

  it('avisa cuando no hay conexión', () => {
    expect(getErrorMessage({ message: 'Failed to fetch' }, t)).toContain('No hay conexión');
  });
});
