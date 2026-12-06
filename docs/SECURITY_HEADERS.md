# Security headers on production

Checked on 2026-12-06 with `curl -sI https://eyesclose.vercel.app<path>`, before any change in this branch.
Only the security headers are kept here.

## Why this was checked

A scanner reported: no Content-Security-Policy, the page can be framed, no Strict-Transport-Security,
no Permissions-Policy, no Referrer-Policy, X-Content-Type-Options not `nosniff`, no robots.txt, no sitemap.xml.

The scanner's own log shows it scanned `http://127.0.0.1:5173`, which is `npm run dev`. The dev server sends
no security headers (only `vite preview` copies them from `vercel.json`), and robots.txt and sitemap.xml are
made only by `npm run build`. So on production all of these were false alarms, except one: there was no
`X-Frame-Options` header. Framing was already blocked by the CSP's `frame-ancestors 'none'`.

## What `vercel.json` matched

- `/(.*)` matches every path. It set Referrer-Policy, X-Content-Type-Options, Permissions-Policy,
  Strict-Transport-Security and Cross-Origin-Opener-Policy.
- `/((?!leave).*)` matches every path that does not start with `/leave`. It set the strict CSP
  (`form-action 'none'`).
- `/leave(.*)` matches `/leave` and everything under it. It set the same CSP with `form-action 'self'`,
  so the plain leave form can post to our own server.
- So every path got exactly one CSP and the other headers. No path got none.

## Responses

The same lines came back for `/`, `/start`, `/help`, `/help/no-nominee`, `/data`, `/og-image.png`,
`/assets/src-FUqugbMv.css`, `/fonts/host-grotesk.woff2`, `/robots.txt` and `/sitemap.xml` (all `200`):

```
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types 'none'; upgrade-insecure-requests
Cross-Origin-Opener-Policy: same-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
Referrer-Policy: no-referrer
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
X-Content-Type-Options: nosniff
```

`/leave` (`200`) sent the same lines, except the CSP had `form-action 'self'` in place of `form-action 'none'`.

`/api/waitlist` with a HEAD request answered `405` with the strict CSP.

No path sent `X-Frame-Options`. The Strict-Transport-Security line is the one in `vercel.json`; Vercel did not
add a second one. robots.txt and sitemap.xml exist, but the sitemap listed `/leave`, a page marked `noindex`.

The site has no PDF path: letters are made in the browser and saved from a `blob:` URL.
