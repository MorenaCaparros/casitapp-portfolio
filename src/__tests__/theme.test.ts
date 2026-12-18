import {
  accentIds,
  accents,
  contrastRatio,
  hexToTriplet,
  palette,
  resolvePalette,
} from '@/theme/palette';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const tailwindConfig = require('../../tailwind.config.js') as {
  themeColorNames: string[];
  theme: { extend: { colors: Record<string, string> } };
};

describe('paleta de colores', () => {
  it('modo claro y oscuro definen exactamente los mismos colores', () => {
    expect(Object.keys(palette.dark).sort()).toEqual(Object.keys(palette.light).sort());
  });

  it('todas las gamas definen los mismos colores de marca en claro y oscuro', () => {
    const names = Object.keys(accents.violeta.light).sort();
    for (const id of accentIds) {
      expect(Object.keys(accents[id].light).sort()).toEqual(names);
      expect(Object.keys(accents[id].dark).sort()).toEqual(names);
    }
  });

  it('hay varias gamas para elegir', () => {
    expect(accentIds.length).toBeGreaterThanOrEqual(5);
  });

  it('los nombres de la paleta coinciden con los de Tailwind (ninguno falta ni sobra)', () => {
    const all = Object.keys(resolvePalette('light')).sort();
    expect([...tailwindConfig.themeColorNames].sort()).toEqual(all);
    for (const name of all) {
      expect(tailwindConfig.theme.extend.colors[name]).toBe(
        `rgb(var(--color-${name}) / <alpha-value>)`,
      );
    }
  });

  it('todos son colores hexadecimales válidos', () => {
    for (const id of accentIds) {
      for (const scheme of ['light', 'dark'] as const) {
        for (const hex of Object.values(resolvePalette(scheme, id)))
          expect(hex).toMatch(/^#[0-9A-F]{6}$/);
      }
    }
  });

  it('convierte hexadecimal a tres números', () => {
    expect(hexToTriplet('#6C4DF6')).toBe('108 77 246');
    expect(hexToTriplet('#000000')).toBe('0 0 0');
  });

  describe('accesibilidad (WCAG AA) en TODAS las gamas y los dos modos', () => {
    // Texto normal: 4,5 o más.
    const textPairs: [string, string][] = [
      ['ink', 'canvas'],
      ['ink', 'card'],
      ['ink-soft', 'canvas'],
      ['ink-soft', 'card'],
      ['ink-faint', 'card'],
      ['on-brand', 'brand'],
      ['qr-ink', 'qr-paper'],
      ['brand-ink', 'brand-soft'],
      ['on-danger', 'danger'],
      ['danger-ink', 'danger-soft'],
      ['warn-ink', 'warn-soft'],
      ['success-ink', 'success-soft'],
      ['flame-ink', 'flame-soft'],
    ];
    for (const id of accentIds) {
      for (const scheme of ['light', 'dark'] as const) {
        const colors = resolvePalette(scheme, id) as Record<string, string>;
        it.each(textPairs)(`${id} ${scheme}: %s sobre %s`, (text, background) => {
          expect(contrastRatio(colors[text], colors[background])).toBeGreaterThanOrEqual(4.5);
        });
        it(`${id} ${scheme}: el color de marca se distingue del fondo (3 o más, para botones y bordes)`, () => {
          expect(contrastRatio(colors.brand, colors.canvas)).toBeGreaterThanOrEqual(3);
        });
      }
    }
  });
});
