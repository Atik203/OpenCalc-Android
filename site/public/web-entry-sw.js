// Companion service worker for the bare /web entry URL.
// The main worker (/web/sw.js) is registered with scope /web/, which per the
// Service Worker spec does not match /web without a trailing slash. This
// root-hosted script reuses the same implementation, registered with scope
// /web, so /web also opens offline once the calculator has been cached.
importScripts("/web/sw.js");
