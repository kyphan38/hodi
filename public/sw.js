// hodi service worker: settings for the shared core (public/sw-core.js, from
// _shared/modules/pwa). Change `version` when caching rules change.

self.SW = {
  "version": "hodi-v2",
  "pages": [
    "/",
    "/days/",
    "/day/",
    "/review/",
    "/insight/",
    "/settings/",
    "/guide/",
    "/print/",
    "/login/"
  ],
  "assets": [
    "/favicon.svg",
    "/branding/hodi-icon.svg",
    "/manifest.webmanifest"
  ],
  "staticPrefixes": [
    "/_next/static/",
    "/icons/"
  ],
  "skipPrefixes": [
    "/__/"
  ],
  "stripSlash": false,
  "fallback": "/"
};

importScripts('/sw-core.js');
