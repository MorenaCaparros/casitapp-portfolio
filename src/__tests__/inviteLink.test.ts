import { codeFromUrl, inviteLink, normalizeCode } from '@/features/invite/link';
import { qrMatrix } from '@/features/invite/qr';

describe('enlaces de invitación', () => {
  it('arma el enlace que abre la app en la invitación', () => {
    expect(inviteLink('K7M2X9PQ4A')).toBe('casitapp://invite/K7M2X9PQ4A');
  });

  it('acepta el formato de la base y lo pasa a mayúsculas', () => {
    expect(normalizeCode('K7M2X9PQ4A')).toBe('K7M2X9PQ4A');
    expect(normalizeCode('  k7m2x9pq4a ')).toBe('K7M2X9PQ4A');
  });

  it.each([
    ['vacío', ''],
    ['corto', 'K7M2X9'],
    ['largo', 'K7M2X9PQ4AAA'],
    ['con letras ambiguas (0, O, 1, I, L)', 'K7M2X0PQ1L'],
    ['con símbolos', 'K7M2X9PQ4!'],
    ['intento de inyección', 'A1;DROP TABLE'],
  ])('rechaza un código %s', (_nombre, raw) => {
    expect(normalizeCode(raw)).toBeNull();
  });

  it('rechaza lo que no es texto', () => {
    expect(normalizeCode(null)).toBeNull();
    expect(normalizeCode(undefined)).toBeNull();
  });

  it('saca el código de los distintos formatos de enlace', () => {
    expect(codeFromUrl('casitapp://invite/K7M2X9PQ4A')).toBe('K7M2X9PQ4A');
    expect(codeFromUrl('https://casitapp.app/invite/k7m2x9pq4a')).toBe('K7M2X9PQ4A');
    expect(codeFromUrl('casitapp://join?code=K7M2X9PQ4A')).toBe('K7M2X9PQ4A');
  });

  it('no confía en enlaces con un código inválido', () => {
    expect(codeFromUrl('casitapp://invite/hola')).toBeNull();
    expect(codeFromUrl('casitapp://invite/')).toBeNull();
    expect(codeFromUrl('casitapp://otra-cosa')).toBeNull();
    expect(codeFromUrl(null)).toBeNull();
  });
});

describe('código QR', () => {
  it('genera una matriz cuadrada de módulos', () => {
    const matrix = qrMatrix('casitapp://invite/K7M2X9PQ4A');
    expect(matrix.length).toBeGreaterThanOrEqual(21);
    expect(matrix.every((row) => row.length === matrix.length)).toBe(true);
    expect(matrix.flat().some(Boolean)).toBe(true);
    expect(matrix.flat().some((m) => !m)).toBe(true);
  });

  it('el mismo texto da siempre el mismo QR y otro texto, otro distinto', () => {
    const a = qrMatrix('casitapp://invite/K7M2X9PQ4A');
    expect(qrMatrix('casitapp://invite/K7M2X9PQ4A')).toEqual(a);
    expect(qrMatrix('casitapp://invite/B3C4D5E6F7')).not.toEqual(a);
  });

  it('tiene los tres cuadrados de posición que usan las cámaras para orientarse', () => {
    const m = qrMatrix('casitapp://invite/K7M2X9PQ4A');
    const n = m.length;
    // Esquina superior izquierda, superior derecha e inferior izquierda: el borde de 7×7 es oscuro.
    for (const [r, c] of [
      [0, 0],
      [0, n - 7],
      [n - 7, 0],
    ]) {
      for (let i = 0; i < 7; i += 1) {
        expect(m[r][c + i]).toBe(true);
        expect(m[r + i][c]).toBe(true);
        expect(m[r + 6][c + i]).toBe(true);
        expect(m[r + i][c + 6]).toBe(true);
      }
    }
  });
});
