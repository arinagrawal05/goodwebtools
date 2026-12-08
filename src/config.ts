/** Public GitHub repository for the project. */
export const REPO_URL = 'https://github.com/arinagrawal05/goodwebtools';

/** Canonical production origin — used for canonical URLs, sitemap, and OG tags. */
export const SITE_URL = 'https://thetools.site';

/** thetools.site Companion on the Chrome Web Store (installs in Chrome, Edge, Brave, Opera…). */
export const CHROME_EXTENSION_URL = 'https://chrome.google.com/webstore/detail/lpmlplhainfelpnahbjfhjmajhkcoojg';

export const SITE_NAME = 'thetools.site';
export const SITE_TAGLINE = 'Privacy-first client-side utilities that run entirely in your browser';

/**
 * Buy Me a Coffee page for optional "Buy me a coffee" support.
 * A checkout link is a public payment URL (not a secret). When empty, the
 * support entry points are hidden.
 */
export const POLAR_CHECKOUT_URL = 'https://buymeacoffee.com/arinbuilds';

/**
 * Google Analytics 4 measurement ID. A GA4 ID is not secret — it's visible in
 * every visitor's page source — so it lives in the repo for reliability (a
 * Cloudflare build var kept getting dropped). Forks/staging/localhost never report
 * to it: the loader in Base.astro only runs GA on the production host(s) below, and
 * only after cookie consent (GDPR). PUBLIC_GA_ID (build var) still overrides if set.
 */
export const GA_ID = import.meta.env.PUBLIC_GA_ID || '';

/**
 * Mixpanel project token (product analytics). Like the GA ID it's a public,
 * write-only token (it ships in every visitor's page), but it is injected at build
 * time (PUBLIC_MIXPANEL_TOKEN, set from SITE_MIXPANEL_TOKEN on the production branch)
 * rather than committed, so forks never report to the upstream project. Empty =
 * Mixpanel tracking is disabled. Events are only ever sent after cookie consent.
 */
export const MIXPANEL_TOKEN = import.meta.env.PUBLIC_MIXPANEL_TOKEN || '';

/** Mixpanel ingestion host. Use https://api-eu.mixpanel.com for an EU-residency project. */
export const MIXPANEL_API_HOST = import.meta.env.PUBLIC_MIXPANEL_API_HOST || 'https://api-js.mixpanel.com';

/** Hostnames on which analytics may run (keeps forks/staging/localhost out). */
export const GA_ALLOWED_HOSTS = ['thetools.site', 'www.thetools.site'];

/**
 * When PUBLIC_NOINDEX is "1"/"true", every page emits robots noindex. Set it on
 * the staging build so search engines don't index the staging site.
 */
export const NOINDEX =
  import.meta.env.PUBLIC_NOINDEX === '1' || import.meta.env.PUBLIC_NOINDEX === 'true';

/** Short git SHA of the deployed build, injected at build time (see astro.config.mjs).
 * Falls back to 'dev' for local/dev where it isn't set. Public, non-secret. */
export const BUILD_SHA = import.meta.env.PUBLIC_BUILD_SHA || 'dev';

/** Cloudflare Turnstile PUBLIC site key (not a secret — it renders in every
 * visitor's page). Hardcoded as the default like GA_ID, because Cloudflare build
 * vars have been dropped in prod before; the PUBLIC_ override still wins if set.
 * The matching Secret Key lives in the TURNSTILE_SECRET Worker secret. Forks/
 * self-host can override with PUBLIC_TURNSTILE_SITE_KEY (Cloudflare test key
 * 1x00000000000000000000AA always passes). */
export const TURNSTILE_SITE_KEY = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY || '0x4AAAAAAFE6EiMkO_xbnWQL';
