# thetools.site fork: branding & upstream sync

This is a rebrand of [arinagrawal05/goodwebtools](https://github.com/arinagrawal05/goodwebtools).
Only the **name**, **domain**, **links** and **colour palette / icons** differ from upstream.

| | |
|---|---|
| Name / domain | `thetools.site` |
| Palette | clay `#D97757`, ivory `#FAF9F5`, ink `#141413` (dark accent `#E8957A`) |
| Mark | "T" with a dash, `brand/overrides/` |
| Coffee link | https://buymeacoffee.com/arinbuilds |

## How the brand is kept

Everything is re-applied by [`scripts/rebrand.mjs`](scripts/rebrand.mjs) (idempotent):
text/regex rules for the name, domain, repo links, palette and a few config values, plus
`brand/overrides/` (icon generators, PNG/ICO/ICNS icons, OG image) copied over the tree.
To change a brand value, edit the script (or `brand/overrides/`), not individual files.

## Pulling updates from the original repo

```bash
git switch main && git status      # must be clean
npm run sync:upstream              # fetch + merge upstream/main + re-apply brand
npm test && npm run build          # sanity check, then deploy
```

The merge uses `-X theirs` (upstream wins textual conflicts) because `rebrand.mjs` re-applies
our changes straight afterwards. If upstream adds new colours/strings you want branded, add a
rule to `rebrand.mjs`. Never push to `upstream` (its push URL is disabled).

## Intentionally *not* rebranded
`LICENSE` keeps upstream's MIT notice (ours is added next to it), `CHANGELOG.md`, `docs/`,
Cloudflare worker/bucket names, and the `gwt-*` internal identifiers (avoids needless merge conflicts).

## Needs your own accounts (not automatable)
- Google Analytics: set `PUBLIC_GA_ID` at build time (upstream's ID was removed).
- Cloudflare Turnstile site key + worker secret, for the in-app error-report form
  (`TURNSTILE_SITE_KEY` in `src/config.ts` is still upstream's).
- Mailboxes `contact@`, `reports@` on thetools.site.
- Desktop releases: Tauri updater signing key (`src-tauri/tauri.conf.json`) is upstream's.
- Chrome Web Store listing: `CHROME_EXTENSION_URL` is still upstream's.
- Worker-only features (model downloads, reports, LLM proxy, P2P signaling) need the Cloudflare Worker; they don't run on Vercel.
