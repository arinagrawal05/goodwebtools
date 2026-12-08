# Analytics (Mixpanel) — event catalogue

Code: `src/lib/analytics.ts` (client), `src/lib/analytics-auto.ts` (delegated listeners),
`src/lib/analytics-utils.ts` (pure helpers, tested). Setup: see "Mixpanel analytics" in `DEPLOYMENT.md`.

**Rules:** nothing is sent before the cookie banner is accepted · production hosts + desktop app only ·
never file contents, file names, typed text or results — only ids, coarse buckets, extensions and sanitized UI labels.

Naming: events are `Object Verb` in Title Case; properties are `snake_case`.

## Properties on every event

| Group | Properties |
|---|---|
| Source | `traffic_source` (extension · desktop_app · pwa · paid · organic_search · social · ai_assistant · email · internal · referral · direct), `traffic_medium`, `referrer_domain`, `utm_*`, `landing_path`, `first_touch_*`, `is_returning_visitor` |
| Surface | `surface` (web · extension_sidepanel · extension_launched · embedded_iframe · desktop_app · pwa), `from_extension`, `extension_installed`, `handoff_entry`, `is_desktop_app` |
| Page | `page_type` (home · tool · category · guide · page · not_found), `page_path`, `page_name`, `tool_id`, `tool_category`, `category_slug`, `guide_slug`, `lang`, `theme` |
| Device | `device_type`, `viewport_*`, `$browser`, `$os` |
| Session | `session_id`, `session_page_count`, `session_seconds`, `build_sha` |

## Events

| Event | When | Extra properties |
|---|---|---|
| Session Started / Page Viewed | each session / each page (incl. client-side navigation) | `page_title`, `is_landing_page`, `load_ms` |
| Consent Granted | banner accepted | `queued_events` |
| Page Engaged | page hidden/left | `active_seconds`, `interactions`, `max_scroll_percent`, `tool_used` |
| Tool Opened | tool page mounts | `tool_name`, `tool_status`, `entry_method` (`direct_url`, `link:<where>`, `search_palette`, `extension_handoff`, `extension:<medium>`, `url_prefill`) |
| Tool Loaded | tool code finished loading | `load_ms` |
| Tool Used | first meaningful interaction per tool page (activation) | `trigger` |
| Tool Action | button/tab clicked inside a tool | `action_label`, `element` |
| Tool Option Changed | select/checkbox/radio/slider changed | `option_label`, `option_value` (choices only) |
| File Selected | picker / drag-drop / paste | `method`, `file_count`, `file_extensions`, `file_mime_types`, `total_size_bucket` |
| Text Entered / Text Pasted | first typing / paste per field | `length_bucket` |
| File Downloaded | any download | `file_extension`, `mime_type`, `size_bucket`, `size_bytes`, `method` |
| Result Copied | clipboard write | `kind` (text · image), `length_bucket` / `size_bucket` |
| Tool Error / Client Error | crash / uncaught error | `error_name`, `error_message` (≤120 chars) |
| Search Opened / Performed / Result Selected | command palette | `method`, `mode`, `query` (tool searches only), `results_count` |
| Agent Suggestion Selected / Agent Message Sent | AI agent | `length_bucket`, `attachment_count` |
| Tool Link Clicked / Category Link Clicked / Link Clicked | internal links | `link_location`, `target_*` |
| Extension Promo Shown / Dismissed | install banner | `variant`, `angle` |
| Extension Install Clicked | any Chrome Web Store link | `link_location` |
| Extension Handoff Received | right-click / launcher data arrives | `payload_kind`, `received`, `delivered` |
| URL Prefill Applied | `?text=` link | `payload_kind`, `delivered` |
| Support Link Clicked · Desktop Download Clicked · Outbound Link Clicked · Contact Link Clicked | external/support links | `target_domain`, `target_path`, `asset` |
| Share Clicked | share menu | `channel` |
| Language Changed · Theme Changed | header controls | `from`, `to` |
| Report Submitted / Report Failed | problem report | `attached_file`, `had_message` |
| PWA Install Available / PWA Installed | install flow | — |
| Desktop Update Checked / Installed | desktop app updater | `update_available`, `new_version` |

## Extension attribution

The extension collects and sends nothing (see `/privacy`). Tabs it opens are labelled
`?utm_source=extension&utm_medium=<popup|context_menu|panel_popout|auto_open>`; the side panel is
detected from the iframe's parent origin (`chrome-extension://`), and right-click hand-offs from the
`#gwt-handoff=` hash. Extension-side changes ship with the next Chrome Web Store release.

## Not covered (yet)

Per-game events (Snake score, Flappy Bird deaths, …) and tool-specific outcomes (e.g. "PDF merged with N
files") — the generic events above cover them via Tool Action / File Downloaded. Add `track('…')` calls
in the individual island when needed.
