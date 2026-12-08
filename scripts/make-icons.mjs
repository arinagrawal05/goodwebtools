// Generate the PWA / app icons with the thetools.site "T" mark.
// Maskable-safe: full-bleed clay background, "T" mark kept within the center safe
// zone. Run: node scripts/make-icons.mjs
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';

const clay = '#D97757';

// fontFactor: text size as a fraction of the icon side. Smaller = more safe-zone
// padding (for maskable). Apple icons don't need a safe zone, so they run larger.
function iconSvg(size, fontFactor) {
  const fs = Math.round(size * fontFactor);
  const y = Math.round(size * 0.5 + fs * 0.35); // optical vertical centering
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${size}" height="${size}" fill="${clay}"/>
  <g transform="translate(${size * 0.22} ${size * 0.26}) scale(${(size * 0.56) / 56})">
    <rect x="0" y="0" width="56" height="14" rx="4" fill="#FAF9F5"/>
    <rect x="21" y="0" width="14" height="48" rx="4" fill="#FAF9F5"/>
    <rect x="42" y="34" width="6" height="14" rx="2" fill="#FAF9F5"/>
  </g>
</svg>`;
}

const targets = [
  { file: '../extension/icons/icon128.png', size: 128, font: 0.28 },
  { file: '../extension/icons/icon48.png', size: 48, font: 0.28 },
  { file: '../extension/icons/icon32.png', size: 32, font: 0.28 },
  { file: '../extension/icons/icon16.png', size: 16, font: 0.28 },
  { file: 'icon-512.png', size: 512, font: 0.28 }, // maskable safe zone
  { file: 'icon-192.png', size: 192, font: 0.28 }, // maskable safe zone
  { file: 'apple-touch-icon.png', size: 180, font: 0.34 }, // iOS just rounds corners
];

for (const t of targets) {
  const png = await sharp(Buffer.from(iconSvg(t.size, t.font))).png().toBuffer();
  writeFileSync(new URL(t.file.startsWith('../') ? t.file : `../public/${t.file}`, import.meta.url), png);
  console.log(`Wrote public/${t.file} (${t.size}x${t.size}, ${png.length} bytes)`);
}
