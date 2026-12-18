/**
 * Única fuente de los colores de la app, en modo claro y oscuro. Todo lo demás usa estos NOMBRES
 * (`bg-canvas`, `text-ink`, `bg-brand`…): cambiar un color acá cambia la app entera, en los dos modos.
 * Los nombres también están declarados en `tailwind.config.js` (un test verifica que coincidan).
 */
export const palette = {
  light: {
    canvas: '#F6F4FB', // fondo de pantalla
    card: '#FFFFFF', // tarjetas y campos
    muted: '#EDEAF6', // rellenos suaves y botón apretado
    line: '#E1DDEF', // bordes
    ink: '#1D1B2E', // texto principal
    'ink-soft': '#55526B', // texto secundario
    'ink-faint': '#6E6B86', // texto terciario
    'on-brand': '#FFFFFF', // texto sobre la marca
    'qr-ink': '#14121F', // módulos del QR (igual en los dos modos: la cámara necesita oscuro sobre claro)
    'qr-paper': '#FFFFFF', // fondo del QR
    danger: '#D63A40',
    'danger-strong': '#B92F35',
    'on-danger': '#FFFFFF',
    'danger-soft': '#FFE9EA',
    'danger-ink': '#A82227',
    warn: '#F5A524',
    'warn-soft': '#FFF1D6',
    'warn-ink': '#7A4A00',
    'success-soft': '#DDF6E8',
    'success-ink': '#146C3E',
    'flame-soft': '#FFE8DC',
    'flame-ink': '#A8390C',
  },
  dark: {
    canvas: '#12111A',
    card: '#1C1B27',
    muted: '#272636',
    line: '#35334C',
    ink: '#F3F2FA',
    'ink-soft': '#BAB7D1',
    'ink-faint': '#8C89A6',
    'on-brand': '#FFFFFF',
    'qr-ink': '#14121F',
    'qr-paper': '#FFFFFF',
    danger: '#D63A40',
    'danger-strong': '#B92F35',
    'on-danger': '#FFFFFF',
    'danger-soft': '#3A1A1D',
    'danger-ink': '#FFB6BA',
    warn: '#F5A524',
    'warn-soft': '#3A2A0C',
    'warn-ink': '#FFD58A',
    'success-soft': '#12301F',
    'success-ink': '#8BE0AE',
    'flame-soft': '#3A1F12',
    'flame-ink': '#FFB38A',
  },
} as const;

/**
 * Gamas de color a elegir (la "marca" de la app): cada una trae su versión clara y oscura, y todas cumplen
 * el contraste de accesibilidad (un test lo verifica). Para sumar una gama se agrega acá y un nombre en es.json.
 */
export const accents = {
  violeta: {
    light: {
      brand: '#6C4DF6',
      'brand-strong': '#5A3DE0',
      'brand-soft': '#ECE8FF',
      'brand-ink': '#4B2FC9',
    },
    dark: {
      brand: '#7050F0',
      'brand-strong': '#5B3BDB',
      'brand-soft': '#2A2552',
      'brand-ink': '#CFC5FF',
    },
  },
  oceano: {
    light: {
      brand: '#116CD4',
      'brand-strong': '#0F5BB3',
      'brand-soft': '#E5F1FF',
      'brand-ink': '#155093',
    },
    dark: {
      brand: '#1271DE',
      'brand-strong': '#0F60BD',
      'brand-soft': '#1B2F46',
      'brand-ink': '#D6E9FF',
    },
  },
  bosque: {
    light: {
      brand: '#1D7C50',
      'brand-strong': '#196B45',
      'brand-soft': '#E5FFF3',
      'brand-ink': '#1F6142',
    },
    dark: {
      brand: '#1E8052',
      'brand-strong': '#1A7048',
      'brand-soft': '#1B4632',
      'brand-ink': '#D6FFEC',
    },
  },
  atardecer: {
    light: {
      brand: '#BE4613',
      'brand-strong': '#A23C10',
      'brand-soft': '#FFEDE5',
      'brand-ink': '#883816',
    },
    dark: {
      brand: '#C84A14',
      'brand-strong': '#AC3F11',
      'brand-soft': '#46281B',
      'brand-ink': '#FFE2D6',
    },
  },
  rosa: {
    light: {
      brand: '#D31D6C',
      'brand-strong': '#B4185C',
      'brand-soft': '#FFE5F1',
      'brand-ink': '#901D4F',
    },
    dark: {
      brand: '#DC1E70',
      'brand-strong': '#BC1A60',
      'brand-soft': '#461B2E',
      'brand-ink': '#FFD6E8',
    },
  },
} as const;

export type AccentId = keyof typeof accents;
export const accentIds = Object.keys(accents) as AccentId[];
export const DEFAULT_ACCENT: AccentId = 'violeta';

export type Scheme = keyof typeof palette;
export type AccentToken = keyof (typeof accents)['violeta']['light'];
export type ColorToken = keyof typeof palette.light | AccentToken;

/** Todos los colores de un modo con la gama elegida. */
export function resolvePalette(
  scheme: Scheme,
  accent: AccentId = DEFAULT_ACCENT,
): Record<ColorToken, string> {
  return { ...palette[scheme], ...accents[accent][scheme] };
}

/** "#6C4DF6" → "108 77 246" (el formato que usa Tailwind para poder aplicar transparencia). */
export function hexToTriplet(hex: string): string {
  const value = hex.replace('#', '');
  const n = parseInt(value, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

/** Contraste WCAG entre dos colores (4,5 o más es lo mínimo para texto normal). */
export function contrastRatio(a: string, b: string): number {
  const luminance = (hex: string) => {
    const channel = (v: number) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    const [r, g, bl] = hexToTriplet(hex).split(' ').map(Number);
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(bl);
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** Colores de los avatares de las personas (datos que elige el usuario, no colores de la interfaz). */
export const avatarColors = [
  '#E5484D',
  '#3E63DD',
  '#30A46C',
  '#F5A524',
  '#8E4EC6',
  '#12A594',
  '#D6409F',
  '#6E9A1F',
] as const;
