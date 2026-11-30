# Junior High School Masvingo — Website

The official website and staff portal for Junior High School, Masvingo (Zimbabwe).
It is a single Cloudflare Worker that serves the public site, a JSON API, an
admin portal, generated event fliers and calendar feeds — no framework, no build
step, no runtime dependencies.

**Stack:** Cloudflare Workers · Workers Static Assets · D1 (SQLite) · Workers KV (uploaded files) · vanilla ES modules + CSS

---

## Features

### Public site (`/`)
- Glassmorphism landing page with a light/dark theme engine and a hero, motto and head's message pulled from the database.
- News listing with categories, search, article pages and view counts.
- Events with generated fliers, plus an `.ics` calendar feed at `/events.ics`.
- Staff and leadership directory with profile photos.
- Gallery albums, testimonials and an FAQ.
- Enquiry form, newsletter subscription and a scrolled announcement bar.
- Online application form with document uploads (Grade 7 slip, Form 4 results, supporting files) and a reference-number status lookup.

### Staff portal (`/admin`)
- Session sign-in with roles (`admin` / `editor`).
- Dashboard with counts, application trend, recent activity and most-read articles.
- CRUD for news, events, staff, testimonials, FAQs, announcements, albums and gallery photos.
- Event flier designer and upload, staff photo upload, CSV exports.
- Application review queue with status changes and secure document downloads.
- Enquiries, subscribers, school details (settings) and portal user management.

## Project structure

```
worker/
  index.js      Router, public API, admin API, entry point
  security.js   Security headers/CSP, CSRF origin checks, rate limiting
  auth.js       Password hashing (PBKDF2), hashed session tokens, cookies
  db.js         D1 schema, migrations, settings and seed data
  media.js      Image validation and serving from the FILES namespace
  flier.js      Server-side event flier rendering
  people.js     Staff photo handling
  calendar.js   iCalendar (ICS) generation
public/
  index.html    Public single-page site
  admin.html    Staff portal shell
  assets/       app.js, admin.js, theme.js, theme-boot.js, styles.css, images
wrangler.toml   Worker, assets, D1 and KV bindings
deploy.json     Deployment manifest
```

## Requirements

- Node.js 18+ and npm
- A Cloudflare account (only needed to deploy)
- Wrangler (installed locally as a dev dependency)

## Local development

```bash
npm install
npm run dev          # wrangler dev --local --port 8787 --ip 127.0.0.1
```

Open <http://127.0.0.1:8787>. Local D1/KV state is written under `.wrangler/`, so
the first request creates the schema and seeds demo content automatically.

Local portal login (development only). The seed reads `ADMIN_PASSWORD` from
`.dev.vars`, so the password is whatever that file holds:

| Username | Password |
| --- | --- |
| `admin` | the value of `ADMIN_PASSWORD` in `.dev.vars` |
| `admin` | `Masvingo2026` — only when `.dev.vars` has no `ADMIN_PASSWORD`, or it is shorter than 10 characters |

The seed only runs while the `admins` table is empty, so add or change the
`ADMIN_PASSWORD=` line in `.dev.vars` (git-ignored) before the first `npm run dev`,
or delete `.wrangler/` state to seed again. Set a real `ADMIN_PASSWORD` before
deploying — see below — and change it on first sign-in.

## Configuration

`wrangler.toml` declares the bindings the Worker expects:

| Binding | Type | Purpose |
| --- | --- | --- |
| `ASSETS` | Static assets | Files in `./public` |
| `DB` | D1 database | All content, applications, sessions, rate-limit counters |
| `FILES` | KV namespace | Application documents, fliers, staff photos |

Before deploying, create the real resources and paste the generated IDs:

```bash
npx wrangler d1 create junior-high-masvingo
npx wrangler kv namespace create junior-high-school-files
```

Then update `database_id` and the KV namespace `id` in `wrangler.toml` (the
committed values are the project's own resources) and set the initial admin
password as a secret:

```bash
npx wrangler secret put ADMIN_PASSWORD
```

Keep secrets in `.dev.vars` locally; it is git-ignored, along with `.env*`, logs
and editor/OS files.

## Deployment

```bash
npm run deploy       # wrangler deploy
```

The Worker applies its own D1 migrations on the first request (`ensureDb`), so a
fresh database is initialised without a separate migration step.

## API overview

All endpoints are JSON. Responses are `no-store`; every response carries the
security headers below.

**Public** — `GET`

| Endpoint | Description |
| --- | --- |
| `/api/site` | School settings plus the active announcement |
| `/api/settings` | Public settings only |
| `/api/news` | Paginated news (`limit`, `offset`, `category`, `q`) |
| `/api/news/:slug` | One article (increments views) |
| `/api/events` | Upcoming events |
| `/api/staff`, `/api/testimonials`, `/api/faqs`, `/api/gallery` | Directories and content |
| `/api/search?q=` | Search across news, events, staff and FAQs |
| `/api/applications/status?ref=` | Application status by reference |

**Public writes** — `POST` (rate-limited per client)

| Endpoint | Limit |
| --- | --- |
| `/api/enquiries` | 5 / hour |
| `/api/subscribers` | 10 / hour |
| `/api/applications` | 6 / hour |
| `GET /api/applications/status` | 30 / hour |

**Staff** — `/api/admin/*`: `login`, `logout`, `me`, `overview`, `news`,
`events`, `staff`, `testimonials`, `faqs`, `announcements`, `albums`, `gallery`,
`applications`, `documents/:id`, `enquiries`, `subscribers`, `users`, `settings`,
`password`.

`/events.ics` returns the events as an iCalendar download, and `/media/fliers/*`
and `/media/people/*` stream images out of the FILES namespace.

## Security

- Strict Content Security Policy (`script-src 'self'`, no inline scripts), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP and HSTS on HTTPS. The admin area is also `noindex`.
- CSRF: non-GET `/api/*` requests with a foreign `Origin` or `Sec-Fetch-Site` are rejected with 403.
- Passwords hashed with PBKDF2; session tokens are random and stored only as SHA-256 digests. Cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` over HTTPS.
- Login lockout per IP (10 / 15 min) and per account (8 / 15 min), with equal work spent on unknown usernames to avoid timing leaks. Throttle counters live in D1 so they survive isolate restarts.
- Passwords must be at least 10 characters with letters and numbers.
- Request bodies are capped at 512 KB, uploads at 20 MB, individual documents at 5 MB, and only PDF/JPG/PNG documents are accepted.
- Uploaded documents are downloaded as attachments with `CSP: default-src 'none'; sandbox`; SVG responses are sandboxed too.
- Portal user management keeps at least one administrator and cannot delete the signed-in account.

## Repository

<https://github.com/chikwadzetatendan/junior-high-school-masvingo>
