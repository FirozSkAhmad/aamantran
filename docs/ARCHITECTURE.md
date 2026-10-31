# Architecture: today and at scale

Aamantran sells cinematic invitation websites. A customer picks a template, adds
their details in the studio and pays for a link (`riya-and-dev.yourdomain.in`) that
stays live for their plan. Guests open it from WhatsApp, almost always on a phone.

This document records how it works now (the MVP) and the plan agreed with the owner
for growing to hundreds of templates without the site ever feeling slow.

---

## 1. How it works today (MVP)

```
index.html, site/        landing page (3D phone in three.js, scroll choreography)
studio/, site/studio.*   the studio: form + live phone preview + QR + publish
engagement-palace/       template 1 (index.html, style.css, js/, invite.json sample)
wedding-gatefold/        template 2
shared/invite-source.js  how every template gets its data (studio / draft / live)
site/catalog.json        brand, plans and prices, occasions, templates (+ films/posters)
site/media/              preview films and posters shown on the landing phone
serve.py                 dev server: static files, drafts, publishing, customer links
tools/capture.py         records each template as a film + stills for the landing
tools/visual-check/      headless checks of the landing page (see its README)
data/                    drafts and published sites as JSON (git-ignored)
```

**Data flow**
- The studio loads a template in an iframe with `?studio=1`. It sends the details by
  `postMessage` on every keystroke (`shared/invite-source.js`).
- A draft is saved via `POST/PUT /api/drafts`. The QR code opens `/<template>/?draft=<id>`
  on the customer's phone.
- Publishing is `POST /api/invitations` with `{name, plan, template, data}`. It writes
  `data/sites/<name>.json` with an expiry date, and payment is still `pending`.
- A customer link: `serve.py` reads the subdomain (or `/i/<name>/`), serves the
  template folder, and answers its `invite.json` request with the customer's data. It
  adds WhatsApp preview tags. After expiry it shows a thank-you note (HTTP 410). Every
  link is `noindex`.

**Known limits of the MVP (why the plan below exists)**
1. **Live invitations change when a template changes.** Sites point at the template
   folder, not at a frozen version. Editing a template changes every live invitation
   that uses it. *This is the most important thing to fix before real customers.*
2. Studio forms are hard-coded per template in `site/studio.js` (`FORMS`). Every new
   template means editing the studio.
3. `site/catalog.json` is hand-written, so template metadata lives in two places.
4. Films and posters live in git (4.8 MB for two templates). Hundreds of templates
   would bloat the repo.
5. Drafts and sites are JSON files on one server, with no database, payments or backups.

---

## 2. The plan: one repo, versioned template packages on a CDN, data in a database

**Decision: keep one repository (a monorepo). Do not split templates into separate repos.**

Template *code* is small (110–145 KB each), so even 300 templates is about 40 MB,
which is fine for git. The problems above come from coupling and from media, not
from repo size. Separate repos would add 100 copies of the shared code drifting
apart and 100 build setups. Separate repos only make sense later, if outside
designers sell templates through Aamantran. Even then the contract below lets their
work drop in.

### 2.1 Target layout

```
aamantran/
  apps/web/              landing + studio (today's index.html, site/, studio/)
  apps/api/              drafts, publishing, payments, admin (today's serve.py)
  apps/edge/             the Worker that serves customer links
  packages/invite-sdk/   what every template uses (today's shared/invite-source.js):
                         load data, studio messaging, countdown, maps, calendar,
                         device tier (lighter scene for older phones)
  templates/
    engagement-palace/
      template.json      the contract (below)
      src/               index.html, style.css, js/
      preview/           poster.jpg, film.mp4 (generated, uploaded, not committed)
    wedding-gatefold/ ...
  tools/
    build-template       bundle one template → dist/templates/<id>/<version>/
    capture              record poster + film (today's tools/capture.py)
    visual-check/        headless checks
  docs/
```

### 2.2 The template contract: `template.json`

Every template declares itself. The studio form, the catalogue and the landing
previews are all generated from this file, so template #101 needs no changes
anywhere else.

```json
{
  "id": "wedding-gatefold",
  "version": "1.3.0",
  "name": "Pearl Gate",
  "occasion": "wedding",
  "line": "A sealed gate opens, and every arch you pass through holds a chapter of your wedding.",
  "ready": true,
  "themes": [{ "id": "blush", "label": "Blush", "swatch": ["#efd6c8", "#a7795f"] }],
  "fields": [
    { "legend": "Your names", "page": "names", "items": [
      { "row": [ { "key": "couple.0.name", "label": "First name", "max": 24, "required": true },
                 { "key": "couple.1.name", "label": "Second name", "max": 24, "required": true } ], "amp": true } ] },
    { "legend": "Wedding day", "page": "date", "items": [ { "kind": "when", "key": "main.date", "required": true } ] }
  ],
  "pages": [["names", "Names"], ["date", "Date"], ["venue", "Venue"]],
  "sample": "invite.json",
  "preview": { "poster": "preview/poster.jpg", "film": "preview/film.mp4" },
  "budget": { "initialJsKB": 300, "firstPaintMs": 1500 }
}
```

The `fields` format is exactly today's `FORMS` entries in `site/studio.js`, moved out
of the studio.

**Rules every template follows**
- Read data only through `invite-sdk` (studio, draft or live). Never fetch on its own.
- Work at any phone size, and have a lighter tier for older phones (both templates
  already do this via `deviceTier()`).
- Accept any script in any field (Hindi, Telugu and so on) and long names without
  breaking the layout.
- Stay within the budget: under 300 KB of JavaScript to start, first paint under
  1.5 s on a mid-range Android.
- Preview films must be standard web video (H.264, yuv420p, BT.709, limited range);
  `tools/visual-check/media.mjs` checks this.

### 2.3 Every release is frozen (versioning)

- Building a template uploads it to `templates/<id>/<version>/` on the CDN, with
  hashed asset names, and **never changes it again**.
- A published site stores `{ template, version, data, plan, expiresAt }`.
- A customer's link always shows the exact version they paid for. A new version
  only affects new invitations, unless you deliberately migrate old ones.

### 2.4 Serving a customer link: one fast step at the edge

A Cloudflare Worker on `*.yourdomain.in`:
1. Reads the subdomain and looks up the site. At publish time the API writes the
   site's details as a small JSON file (`sites/<name>.json`) to R2 or KV. **Guests
   opening a link never touch the database**, so a sleeping free-tier database
   can't slow them down.
2. Fetches `templates/<id>/<version>/index.html` (cached at the edge).
3. Injects the details as inline JSON and the WhatsApp preview tags, so the page
   needs no second request.
4. After expiry, returns the thank-you note.

### 2.5 The landing page stays light

- The landing page never loads template code. It reads the generated catalogue
  (id, name, occasion, poster, preview film, version, ready) and plays preview
  films on the 3D phone.
- It shows 3–5 featured designs. A separate collection page offers filters
  (occasion, style) and pages, so hundreds of templates never load at once.
- Posters load first and films only when they scroll into view, and only the film
  on screen plays. This is already how the 3D phone works.

### 2.6 Data and media

- **Postgres** (Neon free tier to start) with these tables:
  - `templates (id, name, occasion, featured, ready)`
  - `template_versions (template_id, version, released_at, manifest jsonb)`
  - `drafts (id, key, template_id, data jsonb, updated_at)`
  - `sites (name unique, template_id, version, plan, data jsonb, created_at, expires_at, payment_status)`
  - `payments (id, site_name, provider_ref, amount, status)`

  These replace `data/drafts` and `data/sites`.
- **Object storage (Cloudflare R2)** behind the CDN for preview films, posters,
  template builds, published site JSON and customer photos. Downloads are free,
  which matters most with video.

### 2.7 Automatic checks (GitHub Actions)

On every push, only changed templates are rebuilt, and each must pass:
- the size and speed budget;
- screenshots at phone sizes, with long names and Indic scripts;
- `media.mjs` for its preview film;
- for the landing page, `tools/visual-check`: `behave.mjs`, `fling.mjs` (0 jumps)
  and `qr.mjs`.

---

## 3. Getting there (in order; see ROADMAP.md for the checklist)

1. **Now, on the current dev server.** Templates move into `templates/<id>/` with a
   `template.json`. The catalogue and studio forms are generated from those files.
   Published sites record a `version` and are served from a frozen snapshot. This
   alone removes the "live invitations change" risk.
2. **Before launch.**
   - Static files on Cloudflare Pages, media and builds on R2.
   - Drafts and sites in Neon Postgres.
   - The Worker for customer subdomains.
   - Razorpay payments.
3. **At around 20 or more templates.** Per-template builds and checks in CI, a small
   admin page for the catalogue, and the full collection page with filters.

Costs for all of this are in [HOSTING-AND-COSTS.md](HOSTING-AND-COSTS.md).
