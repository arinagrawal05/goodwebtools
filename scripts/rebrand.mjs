// Re-applies the thetools.site fork identity (name, domain, palette, links, icons)
// on top of the upstream (slaveofcode/goodwebtools) source. Idempotent: safe to run
// any number of times. Run it after every upstream merge:  npm run rebrand
// (scripts/sync-upstream.sh does the merge + this for you.)
//
// Anything upstream might touch is handled by RULES below; files that are wholly ours
// (icon generators, binary icons) live in brand/overrides/ and are copied over the tree.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, extname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
process.chdir(ROOT);

// ---- brand constants -------------------------------------------------------
const NAME = 'thetools.site';
const DOMAIN = 'thetools.site';
const REPO = 'arinagrawal05/goodwebtools'; // our fork
const BUY_ME_A_COFFEE = 'https://buymeacoffee.com/arinbuilds';

// ---- files never touched ---------------------------------------------------
const SKIP = [
  /^node_modules\//, /^\.git\//, /^\.astro\//, /^dist\//, /^docs\//, /^brand\//,
  /^CHANGELOG\.md$/, /^LICENSE$/, /package-lock\.json$/, /Cargo\.lock$/,
  /^scripts\/rebrand\.mjs$/, /hash\.lib\.test\.ts$/, /^src\/vendor\//, /^extension\/vendor\//, /^scripts\/sync-upstream\.sh$/,
  // test fixtures whose bytes are generated from the old name
  /^scripts\/make-media-fixtures\.sh$/, /media-tags\.node\.test\.ts$/,
];

// Only these extensions are ever rewritten (media fixtures etc. must stay byte-exact).
const TEXT = new Set(['.md', '.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.jsonc', '.css', '.html', '.astro', '.yml', '.yaml', '.toml', '.rs', '.webmanifest', '.sh', '.txt']);

// ---- text rules applied everywhere ----------------------------------------
const GLOBAL_RULES = [
  [/slaveofcode\/goodwebtools/g, REPO],
  [/GoodWebTools/g, NAME],
  [/com\.goodwebtools\.app/g, 'site.thetools.app'],
  [/goodwebtools\.com/g, DOMAIN],
  [/contact \[at\] goodwebtools \[dot\] com/g, 'contact [at] thetools [dot] site'],
  // identifiers / resource names (the GitHub repo name itself stays: it is the real repo)
  [/goodwebtools_priv\.pem/g, 'thetools-site_priv.pem'],
  [/goodwebtools_\$\{/g, 'thetools.site_${'],
  [/goodwebtools-/g, 'thetools-site-'],
  [/"name": "goodwebtools"/g, '"name": "thetools-site"'],
  [/^name = "goodwebtools"/gm, 'name = "thetools-site"'],
  [/'goodwebtools'/g, "'thetools.site'"],
  [/GOODWEBTOOLS/g, 'THETOOLS.SITE'],
  [/"name": "gwt",/g, '"name": "thetools-site",'],
  [/GWT_FIRST_RUN_DONE/g, 'TT_FIRST_RUN_DONE'],
  [/GWT Workspace/g, 'thetools.site Workspace'],
  [/a GWT tool/g, 'a thetools.site tool'],
  // internal id prefix gwt -> tt (keeps the .gwtenc/.gwtvault file formats and GWTENC magic)
  [/(?<![A-Za-z0-9])gwt(?!enc|vault)/g, "tt"],
  [/GwtCapture/g, 'TtCapture'],
];

// ---- palette (explicit file list: user-data colours in tests/tools stay put) ---
const PALETTE_FILES = [
  'extension/sidepanel.css', 'extension/popup.css', 'extension/select.css',
  'extension/inject/json-detect.js', 'extension/lib/inject.js',
  'scripts/generate-og.mjs', 'scripts/make-tool-icons.mjs', 'scripts/store-assets.mjs',
  'worker/report-email.js', 'src/tools/pwa/manifest.lib.ts', 'src/layouts/Base.astro',
  'src/islands/playground/monaco-setup.ts', 'src/islands/maps/GeoViewer.tsx',
  'src/islands/maps/MapExplorer.tsx', 'src/islands/calculators/JadwalSholat.tsx',
  'src/styles/global.css',
];
const PALETTE_RULES = [
  [/#7c3aed/gi, '#D97757'], [/#a78bfa/gi, '#E8957A'], [/#6d28d9/gi, '#B5502F'],
  [/#fffdf5/gi, '#FAF9F5'], [/#faf7f0/gi, '#FAF9F5'], [/#0a0a0a/gi, '#141413'],
  [/rgba\(124, 58, 237/g, 'rgba(217, 119, 87'],
];

const THEME_TOKENS = `:root {
  --background: 250 249 245; /* ivory */
  --foreground: 20 20 19; /* ink */
  --border: 20 20 19; /* solid ink outlines */
  --muted: 255 255 255; /* white surface blocks */
  --muted-foreground: 94 93 89;
  --accent: 217 119 87; /* clay */
  --accent-foreground: 20 20 19;
  --shadow: 20 20 19; /* hard offset shadow color */
}

.dark {
  --background: 20 20 19;
  --foreground: 250 249 245;
  --border: 250 249 245; /* light outlines pop on dark */
  --muted: 31 30 29;
  --muted-foreground: 176 174 165;
  --accent: 232 149 122; /* lighter clay */
  --accent-foreground: 20 20 19;
  --shadow: 250 249 245; /* light hard shadow on dark */
}
`;

// ---- file-specific rules: [file, [[regex, replacement], ...]] ---------------
const FILE_RULES = {
  'scripts/generate-og.mjs': [[/#444444/g, '#5e5d59']],
  'src/styles/global.css': [
    [/:root \{[\s\S]*?\n\}\n\n\.dark \{[\s\S]*?\n\}\n/, THEME_TOKENS],
    [/keys \/ tags — violet/, 'keys / tags — clay'],
    [/- Cream light \/ near-black dark/, '- Ivory light / ink dark'],
  ],
  'src/config.ts': [
    // our own coffee page; upstream's checkout link is not ours
    [/Polar \(polar\.sh\) hosted checkout link/, 'Buy Me a Coffee page'],
    [/ Payment happens in Polar's embedded overlay\./, ''],
    [/export const POLAR_CHECKOUT_URL = '[^']*';/, `export const POLAR_CHECKOUT_URL = '${BUY_ME_A_COFFEE}';`],
    // upstream's Google Analytics property is not ours: off until PUBLIC_GA_ID is set
    [/import\.meta\.env\.PUBLIC_GA_ID \|\| 'G-[A-Z0-9]+'/, "import.meta.env.PUBLIC_GA_ID || ''"],
  ],
  'src/pages/[...locale]/support.astro': [
    [/by Polar in/g, 'by Buy Me a Coffee in'], [/oleh Polar di/g, 'oleh Buy Me a Coffee di'],
  ],
  'e2e/support.spec.ts': [
    [/buy\.polar\.sh/g, 'buymeacoffee.com'], [/Polar's hosted checkout/g, 'the Buy Me a Coffee page'],
    [/Polar href/g, 'Buy Me a Coffee href'],
  ],
  'public/manifest.webmanifest': [[/"short_name": "GWT"/, '"short_name": "Tools"']],
  'src-tauri/Cargo.toml': [[/authors = \["[^"]*"\]/, 'authors = ["arinagrawal05"]']],
  'CLAUDE.md': [[/Commit as the maintainer: `[^`]*`\./, 'Commit as the maintainer: `arinagrawal05 <arinagrawal07128@gmail.com>`.']],
};

// ---- helpers ----------------------------------------------------------------
const files = execSync('git ls-files -co --exclude-standard', { encoding: 'utf8', maxBuffer: 1 << 28 })
  .split('\n').filter(Boolean).filter((f) => existsSync(f));
const wanted = (f) => !SKIP.some((re) => re.test(f)) && TEXT.has(extname(f).toLowerCase());

let changed = 0;
function apply(f, rules) {
  let s;
  try { s = readFileSync(f, 'utf8'); } catch { return; }
  const before = s;
  for (const [re, to] of rules) s = s.replace(re, to);
  if (s !== before) { writeFileSync(f, s); changed++; }
}

for (const f of files.filter(wanted)) {
  apply(f, GLOBAL_RULES);
  if (PALETTE_FILES.includes(f)) apply(f, PALETTE_RULES);
  if (FILE_RULES[f]) apply(f, FILE_RULES[f]);
  if (/^src\/islands\/media\/.*\.tsx$/.test(f)) apply(f, [[/accent-violet-600/g, 'accent-accent']]);
}

// Lockfiles: only our own package name.
apply('package-lock.json', [[/"name": "gwt"/g, '"name": "thetools-site"']]);
apply('src-tauri/Cargo.lock', [[/^name = "goodwebtools"/gm, 'name = "thetools-site"']]);

// Text on the clay accent must be ink, not white (contrast).
for (const f of ['extension/popup.css', 'extension/sidepanel.css']) {
  if (existsSync(f)) apply(f, [[/--muted: #555;/, '--muted: #5e5d59;'], [/background: var\(--accent\); color: #fff/g, 'background: var(--accent); color: var(--fg)']]);
}
if (existsSync('extension/select.css')) apply('extension/select.css', [[/(background: var\(--accent\);\n\s*color: )#fff/, '$1var(--fg)']]);
for (const f of ['extension/lib/inject.js', 'extension/inject/json-detect.js']) {
  if (existsSync(f)) apply(f, [[/background:#D97757;color:#fff/g, 'background:#D97757;color:#141413']]);
}

// MIT requires keeping the upstream notice; add ours alongside it.
if (existsSync('LICENSE')) {
  let lic = readFileSync('LICENSE', 'utf8');
  if (!lic.includes('arinagrawal05')) {
    lic = lic.replace(/^(Copyright \(c\) .*slaveofcode.*)$/m, '$1\nCopyright (c) 2026 arinagrawal05 (thetools.site modifications)');
    writeFileSync('LICENSE', lic);
    changed++;
  }
}

// Whole-file / binary overrides (icon generators, icons, OG image).
function copyTree(src, dest) {
  for (const e of readdirSync(src)) {
    const s = join(src, e), d = join(dest, e);
    if (statSync(s).isDirectory()) copyTree(s, d);
    else { mkdirSync(dirname(d), { recursive: true }); copyFileSync(s, d); }
  }
}
copyTree('brand/overrides', '.');

console.log(`rebrand: ${changed} text file(s) updated, overrides copied from brand/overrides/.`);
