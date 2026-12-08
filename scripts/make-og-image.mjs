// Generate the default social-share (Open Graph) image at public/og.png.
// 1200x630, opaque, brand-matched (brutalist cream + clay). Run: node scripts/make-og-image.mjs
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';

const svg = `<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="#FAF9F5"/>
  <rect x="24" y="24" width="1152" height="582" fill="none" stroke="#141413" stroke-width="10"/>
  <rect x="88" y="96" width="156" height="156" fill="#D97757" stroke="#141413" stroke-width="8"/>
  <g transform="translate(120 128) scale(1.5)">
    <rect x="0" y="0" width="56" height="14" rx="4" fill="#FAF9F5"/>
    <rect x="21" y="0" width="14" height="48" rx="4" fill="#FAF9F5"/>
    <rect x="42" y="34" width="6" height="14" rx="2" fill="#FAF9F5"/>
  </g>
  <text x="90" y="380" font-family="Helvetica, Arial, sans-serif" font-size="100" font-weight="800" fill="#141413">thetools.site</text>
  <text x="94" y="452" font-family="Helvetica, Arial, sans-serif" font-size="38" font-weight="500" fill="#5e5d59">Privacy-first tools that run entirely in your browser.</text>
  <text x="94" y="524" font-family="Helvetica, Arial, sans-serif" font-size="32" font-weight="700" fill="#D97757">No uploads · No tracking · 100% client-side</text>
</svg>`;

const png = await sharp(Buffer.from(svg)).png().toBuffer();
writeFileSync(new URL('../public/og.png', import.meta.url), png);
console.log('Wrote public/og.png', png.length, 'bytes');
