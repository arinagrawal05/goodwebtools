<div align="center">

# thetools.site — 193 Free, Privacy-First Web Tools That Run in Your Browser

**Compress images, edit PDFs, remove backgrounds, decode JWTs, scan QR codes, and 180+ more — with nothing ever uploaded.** Every tool runs 100% client-side with WebAssembly, Canvas, and on-device AI, so your files never leave your device.

[**🚀 Open thetools.site**](https://thetools.site) · [**🧩 Chrome extension**](https://chrome.google.com/webstore/detail/lpmlplhainfelpnahbjfhjmajhkcoojg) · [**🖥️ Desktop app**](https://github.com/arinagrawal05/goodwebtools/releases) · [**🤖 Ask Agent**](https://thetools.site/ask-agent)

![CI](https://github.com/arinagrawal05/goodwebtools/actions/workflows/ci.yml/badge.svg)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Live](https://img.shields.io/badge/live-thetools.site-6d28d9)](https://thetools.site)
[![Tools](https://img.shields.io/badge/tools-193-16a34a)](https://thetools.site)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-ec4899.svg)](#contributing)

<table>
  <tr>
    <td width="58%"><img src="docs/images/hero.png" alt="thetools.site on desktop — searchable grid of 214 privacy-first browser tools across Image, PDF, Dev, Media and more"></td>
    <td width="21%"><img src="docs/images/mobile-hero.png" alt="thetools.site on mobile — responsive tool grid that works in any phone browser"></td>
    <td width="21%"><img src="docs/images/mobile-menu.png" alt="thetools.site mobile floating category menu for quick navigation between tool categories"></td>
  </tr>
  <tr>
    <td align="center"><em>Desktop</em></td>
    <td align="center"><em>Mobile</em></td>
    <td align="center"><em>Mobile category menu</em></td>
  </tr>
</table>

⭐ **If thetools.site is useful, star the repo — it helps other people find privacy-first tools.**

</div>

## Why thetools.site?

Most "online tools" quietly **upload your files to a server**. thetools.site does all the work **in your browser** — with WebAssembly, Canvas, the File System Access API, and on-device machine-learning models — so:

- 🔒 **Nothing is uploaded.** Your images, PDFs, videos, and text stay on your device.
- ⚡ **No sign-up, no limits, no watermarks.** Just open a tool and use it.
- 📶 **Works offline.** It's an installable PWA — cache it once, use it on a plane.
- 🖥️ **Native desktop app** (Windows / macOS / Linux) built with Tauri, for tools that want the filesystem.
- 🤖 **Built-in AI agent** that drives the tools for you — fully on-device, or with your own API key.

## Tools

**214 tools across 13 categories.** Here's a taste — [**browse them all at thetools.site**](https://thetools.site).

| Category | Preview | Popular tools |
|---|---|---|
| **🖼️ Image** (30) | <a href="https://thetools.site/tools/image-bg-remove"><img src="docs/images/image-bg-remove.png" alt="Background remover tool" width="220"></a> | [Background Remover](https://thetools.site/tools/image-bg-remove) · [Image Compressor](https://thetools.site/tools/image-compress) · [Image Converter](https://thetools.site/tools/image-convert) · [HEIC to JPG](https://thetools.site/tools/image-heic-to-jpg) · [Favicon Generator](https://thetools.site/tools/favicon-generator) |
| **📄 PDF** (20) | <a href="https://thetools.site/tools/pdf-merge"><img src="docs/images/pdf-merge.png" alt="Merge PDF tool" width="220"></a> | [Merge PDF](https://thetools.site/tools/pdf-merge) · [Organize PDF](https://thetools.site/tools/pdf-organize) · [Fill & Sign PDF](https://thetools.site/tools/pdf-fill) · [Extract Images](https://thetools.site/tools/pdf-extract-images) · [Add Page Numbers](https://thetools.site/tools/pdf-page-numbers) |
| **🎬 Media** (29) | <a href="https://thetools.site/tools/video-compress"><img src="docs/images/video-compress.png" alt="Video compressor tool" width="220"></a> | [Video Compressor](https://thetools.site/tools/video-compress) · [Subtitle Editor](https://thetools.site/tools/subtitle-editor) · [Voice Recorder](https://thetools.site/tools/voice-recorder) · [White Noise](https://thetools.site/tools/white-noise) |
| **🎨 Draw** (3) | <a href="https://thetools.site/tools/db-diagram"><img src="docs/images/db-diagram.png" alt="DB Diagram DBML editor with live ER diagram" width="220"></a> | [DB Diagram (DBML)](https://thetools.site/tools/db-diagram) · [Whiteboard](https://thetools.site/tools/whiteboard) · [Signature Pad](https://thetools.site/tools/signature) |
| **💻 Dev** (57) | — | [JSON Formatter](https://thetools.site/tools/json-format) · [Base64](https://thetools.site/tools/base64) · [JWT Decoder](https://thetools.site/tools/jwt-decode) · [URL Encode/Decode](https://thetools.site/tools/url-encode) · [UUID Generator](https://thetools.site/tools/uuid-gen) |
| **📇 Documents** (14) | — | [3D Model Viewer](https://thetools.site/tools/3d-viewer) · [PPTX Viewer](https://thetools.site/tools/pptx-viewer) · [PPTX to PDF](https://thetools.site/tools/pptx-to-pdf) · [EML Email Viewer](https://thetools.site/tools/eml-viewer) · [GEDCOM Viewer](https://thetools.site/tools/gedcom-viewer) |
| **🧮 Calculators** (17) | — | [Percentage Calculator](https://thetools.site/tools/percentage-calculator) · [Time Zone Converter](https://thetools.site/tools/timezone-converter) · [Countdown Timer](https://thetools.site/tools/countdown) · [Roman Numerals](https://thetools.site/tools/roman-numerals) |
| **🗂️ Files** (6) | — | [Compress to Size](https://thetools.site/tools/compress-to-size) · [File Encrypt/Decrypt](https://thetools.site/tools/file-crypt) · [Zip / Unzip](https://thetools.site/tools/zip) · [Archive Extractor](https://thetools.site/tools/archive-extract) |
| **🔬 Testers** (7) | — | [Device Test](https://thetools.site/tools/device-test) · [Microphone Test](https://thetools.site/tools/mic-test) · [Webcam Test](https://thetools.site/tools/webcam-test) · [Keyboard Test](https://thetools.site/tools/keyboard-test) |
| **🗺️ Maps** (4) | — | [Coordinate Converter](https://thetools.site/tools/coord-convert) · [Map Explorer](https://thetools.site/tools/map-explorer) · [GeoJSON/GPX/KML Viewer](https://thetools.site/tools/geo-viewer) · [Static Map Maker](https://thetools.site/tools/static-map) |
| **🌐 Network** (3) | — | [P2P File Transfer](https://thetools.site/tools/file-transfer) · [Video Call](https://thetools.site/tools/video-call) · [Optical File Transfer](https://thetools.site/tools/optical-transfer) |
| **🎮 Games** (7) | — | [Wheel Spinner](https://thetools.site/tools/wheel-spinner) · [2048](https://thetools.site/tools/2048) · [Block Puzzle](https://thetools.site/tools/block-puzzle) · [Dino Run](https://thetools.site/tools/dino-run) |
| **🧪 Playground** (4) | — | [Code Scratchpad](https://thetools.site/tools/code-scratchpad) · [SQLite Playground](https://thetools.site/tools/sqlite-playground) · [Online Notepad](https://thetools.site/tools/notepad) · [Quick To-Do](https://thetools.site/tools/todo) |

## 🧩 Chrome extension — thetools.site Companion

[**Add to Chrome →**](https://chrome.google.com/webstore/detail/lpmlplhainfelpnahbjfhjmajhkcoojg) · [thetools.site/extension](https://thetools.site/extension)

Right-click any image or selected text to open it in the right tool, already loaded; search every tool from the toolbar; pin tools in the side panel; record a tab or your screen; save a page's images, video and audio or take a full-page screenshot — all still processed in your browser. Works in Chrome, Edge, Brave and other Chromium browsers. Source: [`extension/`](extension/).

## 🤖 Ask Agent — the tools, driven for you

<a href="https://thetools.site/ask-agent"><img src="docs/images/ask-agent.png" alt="Ask Agent — an in-browser AI assistant that runs thetools.site tools, on-device or with your own API key" width="640"></a>

Tell it what you want in plain language — *"compress this image to 100 KB"*, *"merge these PDFs"*, *"remove duplicate rows from this CSV and convert to Excel"* — and it picks the right tools, chains them, and hands back the result. It runs a small model **fully on-device** (WebGPU), or you can plug in **your own OpenAI-compatible / Anthropic API key**. Either way, the processing stays in your browser.

## Tech

- [**Astro**](https://astro.build) static site + **React islands** (each tool is its own lazy-loaded chunk)
- **100% client-side processing**: WebAssembly, Canvas, `onnxruntime-web`, `@imgly/background-removal`, `mupdf`, `mediabunny` (WebCodecs) with `ffmpeg.wasm` fallback, `transformers.js` / WebGPU
- Installable **PWA** with offline support
- Native **desktop app** via [Tauri 2](https://tauri.app)
- Deployed on **Cloudflare Workers** (static assets + R2 for on-demand ML models)

## Run locally

```bash
npm install --legacy-peer-deps
npm run dev            # http://localhost:4321
```

Build a production bundle with `npm run build`, run tests with `npx vitest run`.

## Contributing

PRs are very welcome — new tools, fixes, and translations. Every tool is a **thin React island** (`src/islands/<category>/`) over a **pure, unit-tested library** (`src/tools/<category>/*.lib.ts`), registered in `src/registry/tools.ts`. The golden rule: **keep everything client-side** — if a feature would need a server, it doesn't fit thetools.site.

1. Fork & branch (`feat/<your-tool>`)
2. Add your `*.lib.ts` (with tests) + a thin island, register it in `tools.ts`, add SEO copy in `tool-seo.ts`
3. `npx vitest run && npm run lint && npm run build`
4. Open a PR

See [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`DEPLOYMENT.md`](./DEPLOYMENT.md) for the full workflow and self-hosting guide.

## License

[MIT](./LICENSE) — free to use, self-host, and build on.
</content>
</invoke>
