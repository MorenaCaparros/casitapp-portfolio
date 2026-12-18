// Genera el logo de CasitApp (casita gordita con una tilde en la ventana y una estrella de premio)
// en todos los tamaños. Uso: node scripts/generate-icons.mjs
// Los colores de marca salen de src/theme/palette.ts (violeta): si cambia la marca, se actualizan acá también.
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const BRAND_LIGHT = '#8466FF';
const BRAND_DEEP = '#4F32D6';
const CORAL = '#FF7A59';
const BLUSH = '#FF9DB4';
const OUT = 'assets/images';

const HOUSE_PATH = 'M512 250 L790 480 L790 760 L234 760 L234 480 Z';
const WINDOW = { x: 392, y: 480, size: 240, radius: 70 };
const CHECK_PATH = 'M446 600 L496 650 L580 548';

const defs = `
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${BRAND_LIGHT}"/><stop offset="1" stop-color="${BRAND_DEEP}"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.28" cy="0.2" r="0.7">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.3"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="150%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="14"/><feOffset dy="16"/>
      <feComponentTransfer><feFuncA type="linear" slope="0.28"/></feComponentTransfer>
      <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>`;

const star = (fill) => {
  const [cx, cy, R, r] = [512, 190, 92, 40];
  const pts = [];
  for (let i = 0; i < 10; i += 1) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rad = i % 2 === 0 ? R : r;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(1)} ${(cy + rad * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join(' L')} Z`;
};
const STAR_PATH = star();

/** Dibujo completo a todo color (ícono de iPhone y fondo de Android). */
const art = `
  <g filter="url(#soft)"><path d="${HOUSE_PATH}" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="120" stroke-linejoin="round"/></g>
  <rect x="${WINDOW.x}" y="${WINDOW.y}" width="${WINDOW.size}" height="${WINDOW.size}" rx="${WINDOW.radius}" fill="${BRAND_DEEP}"/>
  <path d="${CHECK_PATH}" fill="none" stroke="#FFFFFF" stroke-width="50" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="372" cy="742" r="30" fill="${BLUSH}" opacity="0.9"/><circle cx="652" cy="742" r="30" fill="${BLUSH}" opacity="0.9"/>
  <g filter="url(#soft)">
    <path d="${STAR_PATH}" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="58" stroke-linejoin="round"/>
    <path d="${STAR_PATH}" fill="${CORAL}" stroke="${CORAL}" stroke-width="26" stroke-linejoin="round"/>
  </g>`;

/** Silueta de un solo color: casita con la ventana calada, la tilde adentro y la estrella. */
const silhouette = (houseColor, starColor) => `
  <defs><mask id="m"><rect width="1024" height="1024" fill="#000"/>
    <path d="${HOUSE_PATH}" fill="#FFF" stroke="#FFF" stroke-width="120" stroke-linejoin="round"/>
    <rect x="${WINDOW.x}" y="${WINDOW.y}" width="${WINDOW.size}" height="${WINDOW.size}" rx="${WINDOW.radius}" fill="#000"/>
    <path d="${CHECK_PATH}" fill="none" stroke="#FFF" stroke-width="50" stroke-linecap="round" stroke-linejoin="round"/>
  </mask></defs>
  <rect width="1024" height="1024" fill="${houseColor}" mask="url(#m)"/>
  <path d="${STAR_PATH}" fill="${starColor}" stroke="${starColor}" stroke-width="26" stroke-linejoin="round"/>`;

const svg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">${body}</svg>`;
const backdrop = `<rect width="1024" height="1024" fill="url(#bg)"/><rect width="1024" height="1024" fill="url(#glow)"/>`;
// El contenido va entre y=60 y y=830: se centra y se reduce para quedar en la zona segura que no recorta Android (66 %).
const scaled = (scale, body) =>
  `<g transform="translate(512 512) scale(${scale}) translate(-512 -445)">${body}</g>`;

const files = {
  icon: svg(`${defs}${backdrop}${art}`),
  background: svg(`${defs}${backdrop}`),
  foreground: svg(`${defs}${scaled(0.68, art)}`),
  monochrome: svg(scaled(0.68, silhouette('#FFFFFF', '#FFFFFF'))),
  splash: svg(silhouette('#FFFFFF', CORAL)),
};

await mkdir('assets/branding', { recursive: true });
await mkdir(OUT, { recursive: true });
for (const [name, content] of Object.entries(files))
  await writeFile(`assets/branding/${name}.svg`, content);

const png = (content, file, size = 1024) =>
  sharp(Buffer.from(content)).resize(size, size).png().toFile(`${OUT}/${file}`);
await png(files.icon, 'icon.png');
await png(files.background, 'android-icon-background.png');
await png(files.foreground, 'android-icon-foreground.png');
await png(files.monochrome, 'android-icon-monochrome.png');
await png(files.splash, 'splash-icon.png');
await png(files.icon, 'favicon.png', 96);
console.log('Logo generado en', OUT);
