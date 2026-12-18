// Gráficos de la ficha de Google Play a partir del logo. Uso: node scripts/generate-store-assets.mjs
import { mkdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';

await mkdir('store', { recursive: true });
const icon = await readFile('assets/branding/icon.svg');

await sharp(icon).resize(512, 512).png().toFile('store/play-icon-512.png');

const logo = await sharp(icon)
  .resize(360, 360)
  .composite([
    {
      input: Buffer.from(
        '<svg width="360" height="360"><rect width="360" height="360" rx="80"/></svg>',
      ),
      blend: 'dest-in',
    },
  ])
  .png()
  .toBuffer();

const banner = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#6C4DF6"/><stop offset="1" stop-color="#3A22A8"/></linearGradient></defs>
  <rect width="1024" height="500" fill="url(#bg)"/>
  <g font-family="Helvetica, Arial, sans-serif" fill="#FFFFFF">
    <text x="470" y="230" font-size="84" font-weight="700">CasitApp</text>
    <text x="472" y="290" font-size="34">Las tareas de casa, entre todos.</text>
    <text x="472" y="338" font-size="34">Puntos y recompensas.</text>
  </g>
</svg>`;

// Play pide el gráfico destacado sin transparencia.
await sharp(Buffer.from(banner))
  .composite([{ input: logo, left: 70, top: 70 }])
  .flatten({ background: '#6C4DF6' })
  .png()
  .toFile('store/play-feature-1024x500.png');
console.log('Gráficos generados en store/');
