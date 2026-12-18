/** @type {import('tailwindcss').Config} */

// Cada color es un NOMBRE que apunta a una variable CSS (`--color-<nombre>`) definida en `src/theme/palette.ts`
// para modo claro y oscuro. No se escriben colores sueltos en las pantallas. Un test verifica que esta lista
// y la paleta coincidan.
const token = (name) => `rgb(var(--color-${name}) / <alpha-value>)`;
const names = [
  'canvas',
  'card',
  'muted',
  'line',
  'ink',
  'ink-soft',
  'ink-faint',
  'brand',
  'brand-strong',
  'on-brand',
  'qr-ink',
  'qr-paper',
  'brand-soft',
  'brand-ink',
  'danger',
  'danger-strong',
  'on-danger',
  'danger-soft',
  'danger-ink',
  'warn',
  'warn-soft',
  'warn-ink',
  'success-soft',
  'success-ink',
  'flame-soft',
  'flame-ink',
];

module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  // 'class' evita un error en web de NativeWind 4 con 'media'; sin fijarlo a mano sigue el modo del sistema.
  darkMode: 'class',
  theme: {
    extend: {
      colors: Object.fromEntries(names.map((name) => [name, token(name)])),
    },
  },
  plugins: [],
  themeColorNames: names,
};
