# thetools.site (extension) — progress log

Extension name: "thetools.site Companion" (menu title "thetools.site"). Chrome only.
After editing code: `chrome://extensions` → click the ↻ reload icon on the extension (no re-upload).
Menus rebuild on reload. Selection hiding needs site access (granted from the popup).

## Done
- [x] Right-click file actions that run in the extension ("Do it here"), saved to `Downloads/thetools.site/`
  - PDF: info, split (ZIP), rotate, compress, remove metadata, merge (pick two)
  - Image: convert PNG/JPG/WebP, compress (quality in Settings), resize 50%, rotate
  - JSON: format, minify, → CSV · CSV/TSV: → JSON
- [x] "Open in tool" submenu per file type (file pre-loaded in the site tool)
- [x] Menus shown only for the matching file type (URL patterns); no empty submenus
- [x] Progress notifications ("Working…" → result; click shows file in folder); errors explained
- [x] Developer submenu hidden unless the selection looks like JSON/JWT/Base64/URL/timestamp/SQL/Markdown/code
- [x] Selection watcher also injected into already-open tabs; first install opens the popup to grant access
- [x] Settings page: image compression quality
- [x] Fixed doubled "thetools.site ▸ thetools.site" menu: one top-level item only (Chrome nests extra folders when two top-level items apply, e.g. selected text inside a link); structure covered by tests
- [x] Fixed "Extension context invalidated" / "reading 'sendMessage'" errors: after reloading the extension, old content scripts in open tabs (`inject/selection-watch.js`, `content.js`) now stop quietly instead of throwing; unit-tested (`lib/content-scripts.test.js`)
- [x] Pre-flight check `npm run check:extension`: loads the extension in real Chromium, drives test pages, and fails on any service-worker/page/content-script error; checks selection → Developer menu and all file actions. Run it (plus `npx vitest run extension`) before every hand test
- [x] Text tools (count words, read aloud, …) only for plain selected text; none when the selection is a link / file name (selection watcher reports `inLink`); covered by `check:extension`
- [x] Menu is thetools.site ▸ "Open in tool" ▸ … and "Do it here" ▸ … per right-clicked file type (`ENABLE_LOCAL_ACTIONS` in `lib/menus.js` can hide "Do it here" later, e.g. for premium)
- [x] Right-clicked images always get "Do it here" + "Open in tool" (no URL-extension filter: CDN images often have none); removed dead `localMenuEntries`
- [x] "Do it here" is listed above "Open in tool". Note: Chrome can't show two top-level items from one extension without wrapping them in an extension-name folder, so thetools.site ▸ {Do it here ▸, Open in tool ▸} is the shallowest layout that offers both
- [x] Fixed images not arriving pre-loaded in the site's tool: the file's real type and extension are now detected from its bytes (`lib/sniff.js`) instead of trusting the server's Content-Type/URL (CDNs often send octet-stream, a wrong image type, or no extension); error pages served as 200 are rejected; clearer error message. Verified end-to-end against the real site: `npm run dev` + `npm run check:handoff` (all 12 image tools + 5 awkward-image cases)
- [x] Extension renamed to "thetools.site Companion" (was "My Tool" temporarily); downloads go to `Downloads/thetools.site/`
- [x] Verified in real Chromium: loads, no console errors, image actions, downloads, notifications

## Ready for the Chrome Web Store (v2.7.0)
- [x] Store zip builds: `node scripts/pack-extension.mjs` → `dist-extension/thetools-site-companion-2.7.0.zip` (checks pass on the unzipped package)
- [x] Listing text (EN + ID), permission justifications (incl. `downloads`), support URL updated in `store/LISTING.md`; images regenerated with the new icon/colour (`node scripts/store-assets.mjs`)
- [x] Image / PDF / JSON / CSV "Open in tool" handoff verified end-to-end against the real site (`npm run check:handoff`, needs `npm run dev`)
- [ ] Still to do before submitting: your Chrome developer account, privacy-policy page section `#extension` re-read, then put the store link in `src/config.ts` (`CHROME_EXTENSION_URL`) and README

## Open / next
- [ ] Hands-on check of the native menu (cannot be screenshotted from automation), incl. selection hiding
- [ ] Links without a file extension (`/download?id=1`) show no file actions (needs content-type check)
- [ ] PDF → images and PDF text extraction (needs pdf.js); use "Open in tool" meanwhile
- [ ] "Open in tool" pre-fills the file but doesn't auto-start (needs site change in src/services/companion-handoff.ts)
- [ ] More types: ZIP, DOCX/XLSX, audio/video, text/Markdown
- [ ] More settings: rotation direction, page ranges, output folder
- [ ] Final name, icon, store listing (`store/LISTING.md`: add `downloads` permission justification)
- [ ] Premium gating of "Do it here" (later)
