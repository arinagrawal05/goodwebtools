# Chrome Web Store listing — thetools.site Companion

Everything to paste into the Chrome Web Store developer dashboard
(<https://chrome.google.com/webstore/devconsole>). Package:
`npm run build && node scripts/pack-extension.mjs` →
`dist-extension/thetools-site-companion-<version>.zip`.

## Graphic assets — ready to upload

Everything for the dashboard's "Graphic assets" tab is in `store/upload/`
(rebuild with `node scripts/store-assets.mjs` then `node scripts/store-upload-set.mjs`;
the second script checks every file's size, PNG format and "no alpha").

| Dashboard field | File | Spec |
|---|---|---|
| Store icon | `upload/1-store-icon-128x128.png` | 128×128 (96×96 art in a 16px transparent border) |
| Global screenshots (max 5) | `upload/screenshots/01…05-*.png` | 1280×800, 24-bit PNG, no alpha |
| Localized screenshots | same five files (optional; reuse them) | same |
| Small promo tile | `upload/3-small-promo-tile-440x280.png` | 440×280, no alpha |
| Marquee promo tile (optional) | `upload/4-marquee-promo-tile-1400x560.png` | 1400×560, no alpha |
| Global / localized promo video | leave empty (optional YouTube URL) | — |

---

## Store listing (English — default)

**Name:** thetools.site Companion  *(from the manifest)*

**Summary** (≤ 132 characters, from the manifest):
Right-click images, PDFs or text to open them in 200+ free tools, search every tool, and capture the screen — all in your browser.

**Category:** Productivity → Tools
**Language:** English (Indonesian added as a second listing language)

**Description:**

thetools.site is a collection of 200+ free tools that run entirely in your browser —
nothing is uploaded. The Companion brings them to every page you visit.

RIGHT-CLICK → THE RIGHT TOOL
The menu shows only what fits what you right-clicked. For each file type there are two
choices: "Do it here" runs the action instantly inside the extension (nothing is
uploaded), and "Open in tool" opens the matching tool with your file already loaded.
• On a PDF (a link to one, or one open in a tab): page count and info, split into pages,
  merge two PDFs, rotate, compress, remove metadata — or open it in the PDF tools to
  organize, sign, watermark, protect, unlock or convert to images/Word.
• On JSON and CSV files: format, minify, convert JSON to CSV and CSV to JSON.
• On any image: compress, convert (WebP, PNG, JPG…), resize, crop, annotate, add a
  watermark, remove the background, extract its color palette or text (OCR), read a
  QR code, upscale it, or save it as PDF.
• On selected plain text: count words, read it aloud, change case, make a QR code, or compare
  two selections side by side. When the selection looks like code or data, matching
  developer tools appear too: format/view JSON, Base64, hash, decode a JWT, URL
  encode/decode, convert a timestamp, format SQL, test a regex, preview Markdown.
• In a text or password field: insert a strong password, made on your device.
• On a page: read it aloud, word count and reading time, list all its links (copy or
  CSV), its color palette, or a QR code.
The tool opens with your image, PDF or text already loaded.

SEARCH EVERY TOOL
The toolbar popup searches all thetools.site tools in English and Bahasa Indonesia.
Star favorites, reopen recent tools, make a QR code of the current page.

TOOLS BESIDE ANY PAGE
Keep any tool in Chrome's side panel — Pomodoro timer, to-do list, notepad,
calculator, music player, converters and more. Browse by category and pin favorites;
the popup opens productivity tools there in one click. They keep running while you
switch tabs.

RECORD A TAB OR YOUR SCREEN
Record the current tab with its sound (no picker) or a screen/window, optionally with
your microphone. Alt+Shift+R starts and stops. Then download the video (seekable WebM),
an MP4 made on your device, or an animated GIF.

GRAB WHAT YOU NEED FROM A PAGE
• Save the page's images — pick, convert to WebP/PNG/JPG, download as one zip.
• Save the page's video and audio files — preview, download, or open them in the
  video/audio converter. HLS streams are joined and saved as MP4.
• Full-page screenshot — scrolls and stitches the whole page.
• Color picker — click anywhere on screen, copy HEX/RGB/HSL.
• Data files (optional) — open JSON (API responses, .json), YAML, TOML and Markdown files
  in their thetools.site viewers, with a bar or automatically.
• Copy a full-page screenshot to the clipboard — no download needed.

PRIVATE BY DESIGN
No accounts, no analytics, no ads in the extension. Your files and text go from the
extension to the thetools.site tab in your own browser and are processed there.
Access to other websites is optional and only asked for when a feature needs it.
Made by Arin Agrawal — https://arinbuilds.com

Also: Ctrl/⌘+Shift+Y captures the screen even while another app is focused.

---

## Store listing (Bahasa Indonesia)

**Ringkasan:**
Klik kanan gambar, PDF, atau teks untuk membukanya di 200+ tool gratis, cari semua tool, dan tangkap layar — semua di browser Anda.

**Deskripsi:**

thetools.site adalah kumpulan 200+ tool gratis yang berjalan sepenuhnya di browser Anda
— tidak ada yang diunggah. Companion menghadirkannya di setiap halaman yang Anda buka.

KLIK KANAN → TOOL YANG TEPAT
Menu hanya menampilkan yang cocok dengan apa yang Anda klik kanan. Untuk tiap jenis berkas
ada dua pilihan: "Kerjakan di sini" menjalankan aksinya langsung di dalam ekstensi (tidak
ada yang diunggah), dan "Buka di tool" membuka tool yang sesuai dengan berkas Anda sudah dimuat.
• Pada PDF (tautan ke PDF, atau PDF yang terbuka di tab): jumlah halaman dan info, pisah
  per halaman, gabungkan dua PDF, putar, kompres, hapus metadata — atau buka di tool PDF
  untuk mengatur, menandatangani, memberi watermark, melindungi, membuka kunci, atau
  mengubah ke gambar/Word.
• Pada berkas JSON dan CSV: rapikan, minify, ubah JSON ke CSV dan CSV ke JSON.
• Pada gambar apa pun: kompres, konversi (WebP, PNG, JPG…), ubah ukuran, potong,
  anotasi, beri watermark, hapus latar belakang, ambil palet warna atau teksnya (OCR),
  baca kode QR, perbesar, atau simpan sebagai PDF.
• Pada teks biasa yang dipilih: hitung kata, bacakan, ubah huruf, buat kode QR, atau
  bandingkan dua pilihan. Jika pilihan berupa kode atau data, tool developer yang cocok
  juga muncul: format/lihat JSON, Base64, hash, dekode JWT, encode/decode URL, konversi
  timestamp, format SQL, uji regex, pratinjau Markdown.
• Di kolom teks atau kata sandi: sisipkan kata sandi kuat, dibuat di perangkat Anda.
• Pada halaman: bacakan, jumlah kata dan waktu baca, daftar semua tautan (salin atau
  CSV), palet warnanya, atau kode QR.
Tool terbuka dengan gambar, PDF, atau teks Anda sudah dimuat.

CARI SEMUA TOOL
Popup di toolbar mencari semua tool thetools.site dalam Bahasa Indonesia dan Inggris.
Tandai favorit, buka lagi tool terakhir, buat kode QR halaman yang sedang dibuka.

TOOL DI SAMPING HALAMAN APA PUN
Simpan tool mana pun di panel samping Chrome — timer Pomodoro, daftar tugas, notepad,
kalkulator, pemutar musik, konverter, dan lainnya. Jelajahi per kategori dan sematkan
favorit; popup membuka tool produktivitas di sana dengan sekali klik. Tetap berjalan
saat Anda berpindah tab.

REKAM TAB ATAU LAYAR
Rekam tab yang sedang dibuka beserta suaranya (tanpa memilih sumber) atau layar/jendela,
bisa dengan mikrofon. Alt+Shift+R untuk mulai dan berhenti. Lalu unduh videonya (WebM yang
bisa digeser), MP4 yang dibuat di perangkat Anda, atau GIF animasi.

AMBIL YANG ANDA PERLUKAN DARI HALAMAN
• Simpan gambar di halaman — pilih, ubah ke WebP/PNG/JPG, unduh sebagai satu zip.
• Simpan berkas video dan audio di halaman — pratinjau, unduh, atau buka di konverter
  video/audio. Stream HLS digabung dan disimpan sebagai MP4.
• Tangkapan layar satu halaman penuh — menggulir dan menyatukan seluruh halaman.
• Pengambil warna — klik di mana saja di layar, salin HEX/RGB/HSL.
• Berkas data (opsional) — buka berkas JSON (respons API, .json), YAML, TOML, dan Markdown
  di penampil thetools.site, lewat bar atau otomatis.
• Salin tangkapan layar satu halaman penuh ke clipboard — tanpa perlu mengunduh.

PRIVAT SEJAK AWAL
Tanpa akun, tanpa analitik, tanpa iklan di ekstensi. Berkas dan teks Anda berpindah dari
ekstensi ke tab thetools.site di browser Anda sendiri dan diproses di sana. Akses ke
situs lain bersifat opsional dan hanya diminta saat sebuah fitur membutuhkannya.
Dibuat oleh Arin Agrawal — https://arinbuilds.com

Juga: Ctrl/⌘+Shift+Y menangkap layar meski aplikasi lain sedang aktif.

---

## Privacy practices tab

Paste each text into the matching field (all are under the 1,000-character limit).

**Single purpose:**
Quick access to thetools.site's in-browser tools: send the file, image or text the user chooses to the matching tool (or run a quick action on it), and capture the current tab or screen for those tools. Everything is processed on the user's device.

**Permission justifications:**

| Field | Justification |
|---|---|
| `contextMenus` | Adds the extension's right-click menu on images, files (PDF, JSON, CSV), links, selected text, text fields and pages, showing only the actions that fit what was clicked. |
| `activeTab` | Reads the image, file or selected text the user right-clicked, and runs the page actions the user starts (color picker, save images and media, full-page screenshot, read aloud, word count, list links, record this tab) on that tab only. |
| `scripting` | Runs code in the page only after a user action: the color picker, collecting a page's image and media links, scrolling for a full-page screenshot, and reading a right-clicked file the page can already access. With the user's optional site access it also registers two scripts: a data-file detector (JSON, YAML, TOML, Markdown) and a selection watcher that passes the selected text to the extension itself, so the menu can hide tools that don't fit. That text is never stored or sent off the device. |
| `storage` | Stores the user's settings (language, favorites, recent and pinned tools, microphone choice, image quality) and holds a file or text for up to 5 minutes while it is handed to the tool tab the user opened. |
| `notifications` | Shows progress and the result of an action (Working..., Done - click to show in folder) and tells the user when an action could not run, for example an image that can't be read or a capture that failed. |
| `downloads` | Saves the result of a Do-it-here action the user chose (for example a split PDF or a converted image) to the user's Downloads folder, and shows it in its folder when the user clicks the notification. Used only after the user picks an action. |
| `tabCapture` | Record this tab: records the tab the user started the recording on, with its sound, when the user chooses Record tab. |
| `offscreen` | Chrome's screen and window picker (getDisplayMedia), frame capture, the MediaRecorder and playing a captured tab's sound back need a document, which a service worker does not have. Used only for screenshots and recordings the user starts. |
| `sidePanel` | Shows thetools.site tools (Pomodoro, notepad, calculator, music player and more) in Chrome's side panel next to the page, so they stay available while the user browses. |
| Host permission use | https://thetools.site/*: hands the user's chosen file or text to the thetools.site tool tab and refreshes the tool list. Optional access to all sites, asked only when the user clicks Allow site access or runs an action that needs it: reading a right-clicked image or file from another site, saving a page's images and media, opening JSON/YAML/TOML/Markdown files in viewers, and noticing which text is selected so the menu shows only fitting tools. It can be revoked at any time; everything else works without it. |

**Remote code:** No. All code is in the package; the extension opens thetools.site
pages (a website, not code executed by the extension).

**Data usage** — tick **none** of the data-type boxes. The extension does not transmit
any of those categories off the user's device: images, files and text the user chooses
to send go to the thetools.site tab in their own browser and are processed there; the
selection watcher passes text only to the extension itself.
Then tick all three certifications: data is not sold to third parties; not used or
transferred for purposes unrelated to the item's single purpose; not used or
transferred to determine creditworthiness or for lending purposes.

**Privacy policy URL:** https://thetools.site/privacy#extension

**Account → Settings (required before publishing):** enter the publisher contact email,
then open the verification email Google sends and confirm it. Save Draft afterwards.

---

## Other fields

- **Official URL:** leave blank (only selectable once thetools.site is verified in Google Search Console)
- **Homepage URL:** https://thetools.site
- **Support URL:** https://thetools.site/contact
- **Mature content:** No
- **Visibility:** Public · **Regions:** all

## Submitting (once the developer account exists)

1. Create the developer account at <https://chrome.google.com/webstore/devconsole>
   (one-time $5 fee) with the Google account that should own the listing.
2. *New item* → upload the zip from `dist-extension/`.
3. *Store listing*: paste the English summary and description above; add Indonesian
   via *Add language*. Upload the files from `store/upload/` (see the table above).
4. *Privacy practices*: paste the single purpose and each permission justification;
   answer data usage as above; privacy policy URL.
5. *Submit for review*. Reviews with `<all_urls>` (optional) and capture permissions
   can take several days; the justifications above are what reviewers read.
6. After approval, put the store link in the README and on the site.
