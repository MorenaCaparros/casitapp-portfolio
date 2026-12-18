import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Las pantallas y componentes solo usan colores de la paleta (`bg-canvas`, `text-ink`…), nunca valores sueltos. */
const ROOTS = ['src/app', 'src/components', 'src/features'];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

const sources = ROOTS.flatMap(files).map((path) => ({ path, text: readFileSync(path, 'utf8') }));

// Clases de color de la paleta de Tailwind (sky-600, neutral-900…) o blanco/negro fijos.
const RAW_CLASS =
  /\b(?:bg|text|border|ring|fill|stroke)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})\b/;
const HEX = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/;
const DARK_VARIANT = /\bdark:/;

describe('colores de la interfaz', () => {
  it('hay archivos para revisar', () => {
    expect(sources.length).toBeGreaterThan(20);
  });

  it('ninguna pantalla ni componente usa clases de color sueltas', () => {
    const offenders = sources.filter(({ text }) => RAW_CLASS.test(text)).map(({ path }) => path);
    expect(offenders).toEqual([]);
  });

  it('ninguna usa colores hexadecimales (salvo la paleta de avatares, que vive en el tema)', () => {
    const offenders = sources.filter(({ text }) => HEX.test(text)).map(({ path }) => path);
    expect(offenders).toEqual([]);
  });

  it('ninguna usa variantes dark: (los nombres de la paleta ya se adaptan al modo oscuro)', () => {
    const offenders = sources.filter(({ text }) => DARK_VARIANT.test(text)).map(({ path }) => path);
    expect(offenders).toEqual([]);
  });
});
