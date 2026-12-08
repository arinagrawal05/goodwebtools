// Builds the ready-to-upload Chrome Web Store graphic set in extension/store/upload/ and
// checks every file against the dashboard's rules (size, PNG, no alpha channel).
//
//   node scripts/store-upload-set.mjs [chromiumExecutablePath]
//
// Inputs: extension/icons/icon128.png, extension/store/promo-440x280.png and
// extension/store/screenshots/*.png (made by scripts/store-assets.mjs). Makes the store icon and
// the optional 1400×560 marquee tile; copies the rest under upload-friendly names.
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const STORE = path.join(root, 'extension', 'store');
const OUT = path.join(STORE, 'upload');
const exe = process.argv[2] || undefined;
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'screenshots'), { recursive: true });
const b64 = (f) => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
const icon = path.join(root, 'extension', 'icons', 'icon128.png');

// 1. Store icon: 128×128, the 96×96 artwork centred in a 16px transparent border (Chrome's icon guideline).
const art = await sharp(icon).resize(96, 96).png().toBuffer();
await sharp({ create: { width: 128, height: 128, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: art, left: 16, top: 16 }]).png().toFile(path.join(OUT, '1-store-icon-128x128.png'));

// 2. Screenshots (global listing; also usable as the localized set): 1280×800, 24-bit PNG.
const shots = fs.readdirSync(path.join(STORE, 'screenshots')).filter((f) => f.endsWith('.png')).sort();
for (const f of shots) await sharp(path.join(STORE, 'screenshots', f)).removeAlpha().png().toFile(path.join(OUT, 'screenshots', f));

// 3. Small promo tile 440×280.
await sharp(path.join(STORE, 'promo-440x280.png')).removeAlpha().png().toFile(path.join(OUT, '3-small-promo-tile-440x280.png'));

// 4. Marquee promo tile 1400×560 (optional).
const row = (t, on) => `<div class="mi${on ? ' on' : ''}">${t}</div>`;
const html = `<style>
*{box-sizing:border-box}body{margin:0;width:1400px;height:560px;background:#D97757;font-family:Inter,system-ui,sans-serif;color:#141413;display:flex;align-items:center;padding:0 72px;gap:56px;overflow:hidden}
.copy{flex:1}.logo{display:flex;align-items:center;gap:18px;margin-bottom:26px}.logo img{width:84px;height:84px;border:3px solid #141413;box-shadow:5px 5px 0 #141413}
.logo b{font-size:30px;font-weight:900;color:#fff;letter-spacing:.2px}
h1{margin:0 0 20px;font-size:66px;line-height:1;font-weight:900;text-transform:uppercase;color:#fff}
p{margin:0;font-size:25px;line-height:1.4;color:#fff;opacity:.96;max-width:640px}
.chips{margin-top:26px;display:flex;gap:10px;flex-wrap:wrap}.chips span{background:#FAF9F5;border:3px solid #141413;padding:5px 14px;font-weight:800;font-size:19px;box-shadow:3px 3px 0 #141413}
.card{width:560px;background:#fff;border:3px solid #141413;box-shadow:10px 10px 0 #141413;padding:20px 22px;font-size:17px}
.file{font-weight:800;font-size:15px;color:#5e5d59;margin-bottom:10px;text-transform:uppercase;letter-spacing:.4px}
.top{font-weight:800;padding:8px 12px;background:#FBEEE8;border-radius:6px;margin-bottom:12px}
.cols{display:flex;gap:16px}.col{flex:1}.h{font-weight:900;font-size:14px;text-transform:uppercase;letter-spacing:.6px;margin:0 0 6px;color:#B5502F}
.mi{padding:6px 10px;border-radius:5px}.mi.on{background:#F6DDD3;font-weight:700}
</style>
<div class="copy"><div class="logo"><img src="${b64(icon)}"><b>thetools.site Companion</b></div>
<h1>Right-click.<br>Done.</h1>
<p>Do it instantly in your browser, or open the matching tool with your file already loaded. Nothing is uploaded.</p>
<div class="chips"><span>PDF</span><span>Images</span><span>JSON</span><span>CSV</span><span>200+ tools</span></div></div>
<div class="card"><div class="file">report.pdf — right-click</div><div class="top">thetools.site ▸</div>
<div class="cols"><div class="col"><div class="h">Do it here</div>${['Page count &amp; info', 'Split into pages (ZIP)', 'Merge two PDFs', 'Rotate 90°', 'Compress', 'Remove metadata'].map((x, i) => row(x, i === 1)).join('')}</div>
<div class="col"><div class="h">Open in tool</div>${['Compress PDF', 'Organize PDF', 'Sign PDF', 'Watermark PDF', 'PDF to Word', 'Protect PDF'].map((x) => row(x)).join('')}</div></div></div>`;
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 560 } });
await page.setContent(html);
await page.waitForTimeout(300);
const marquee = await page.screenshot({ type: 'png' });
await browser.close();
await sharp(marquee).removeAlpha().png().toFile(path.join(OUT, '4-marquee-promo-tile-1400x560.png'));

// 5. Verify against the dashboard's rules.
const rules = [
  ['1-store-icon-128x128.png', 128, 128, true],
  ...shots.map((f) => [`screenshots/${f}`, 1280, 800, false]),
  ['3-small-promo-tile-440x280.png', 440, 280, false],
  ['4-marquee-promo-tile-1400x560.png', 1400, 560, false],
];
let bad = 0;
for (const [f, w, h, alphaOk] of rules) {
  const m = await sharp(path.join(OUT, f)).metadata();
  const ok = m.format === 'png' && m.width === w && m.height === h && (alphaOk || !m.hasAlpha);
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${f}  ${m.width}×${m.height} ${m.format} ${m.hasAlpha ? 'alpha' : 'no alpha'}`);
}
if (shots.length < 1 || shots.length > 5) { bad++; console.log(`✗ screenshots: ${shots.length} (need 1–5)`); }
process.exit(bad ? 1 : 0);
