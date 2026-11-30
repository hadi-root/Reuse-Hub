# ReUseHub (working version)

Real accounts, a real database, real roles. No packages to install.

## Requirements
Node.js 22.13 or newer (earlier 22.x versions need an extra flag for the built-in SQLite) (check with `node -v`).

## Run it
1. `node server.js make-admin you@example.com "a-strong-password" "Your Name"`  (once, creates the admin)
2. `node server.js`
3. Open http://localhost:3000  (buyers and sellers) and http://localhost:3000/admin/  (admin)

Optional: `node server.js seed` adds 34 example listings (owner "Community Donor") so the marketplace is not empty.
Delete them later from the admin page. Use `PORT=8080` to change the port.

See DEPLOY.md for step-by-step hosting instructions (Render or Railway).

On hosts without a shell, set ADMIN_EMAIL and ADMIN_PASSWORD instead of running make-admin.

## What is real
- Passwords are salted and hashed (scrypt). Sessions use random tokens in HttpOnly cookies.
- Data lives in `data/reusehub.db` (SQLite). Back this file up.
- Every action is checked on the server: only sellers list, only buyers request, only the donor accepts or declines,
  only admins moderate. Public pages never show emails, addresses or phone numbers (first names only).
- Photos are resized in the browser and stored with the listing.

## Before putting it on the internet
- Serve it over HTTPS (for example behind Caddy, nginx or a hosting platform). Cookies become Secure automatically
  when the proxy sends `X-Forwarded-Proto: https`.
- Rename the starter collection centres in Admin to real schools or community centres.
- Add email verification and password reset if you expect public sign-ups.

## Layout
server.js (API + database), public/ (website), public/admin/ (admin console), seed.json (optional examples)

## Privacy and safety notes
- People are shown only as private nicknames (for example "Green Otter 42"). Public pages never show real names, emails,
  addresses or phone numbers. Admins see masked emails (b***@example.com).
- Passwords are hashed. The database file itself is not encrypted, so keep the `data` folder private, use disk encryption
  on the host, and serve the site over HTTPS when it goes online.
- Gift cards are NOT connected to any shopping site. The organiser supplies and pastes the codes in the admin page.

## Phone numbers
Optional and private. A number is shared with an exchange partner only if its owner ticks the share box, only while a
request between the two is Accepted, and never on listings, the tracker, reviews or the public site. Admins see the last 2 digits.

## Fresh start, AI photo check and security (update 3)
- Delete all buyers and sellers: `node server.js reset-users --yes` (keeps admin). `reset-all --yes` removes admins too.
  `node server.js backup` copies the database to data/backups/. `node server.js seed` adds the example listings.
- Optional AI photo check: set `OPENROUTER_API_KEY` (and optionally `AI_MODEL`) before starting. Photos are sent to OpenRouter.
  Photos judged as a problem are held for admin review. Without a key, only the basic in-browser photo check runs.
- Encryption at rest: emails, phone numbers and gift card codes use AES-256-GCM with the key in `data/secret.key`
  (or the `DATA_KEY` setting). Back the key up with the database. Existing data is encrypted automatically on first start.
- Item pictures are illustrations in public/img/items/. Seller photos replace them.

## Hosting note
Behind Render or Railway the server reads the visitor's real IP from `X-Forwarded-For` (switched on automatically there, or set `TRUST_PROXY=1` for other proxies). Without it every visitor would share one rate-limit bucket.

## Update 4: AI quality check, menu, username, buyer address, live tracker
- **Quality check is fully automatic.** Sellers no longer tick boxes or pick a condition. A photo is required; the AI checks clean, undamaged, complete, safe and matches-the-description, and sets the condition. Problems are held for a moderator. This needs `ANTHROPIC_API_KEY` (see above). Without a key listings still publish and show "AI check pending"; set `REQUIRE_AI=1` to hold them for a moderator instead.
- **Navigation** is a Menu button (with an always-visible coin count) instead of a scrolling bar.
- **Username** is optional at sign-up (3 to 20 letters, numbers, `.` `-` `_`, unique). Left blank, a random nickname is assigned.
- **Buyer address** can be saved on the Profile page. It is stored encrypted and shown to the donor only if the buyer ticks the share box, and only while that request is Accepted.
- **Live tracker.** Pages update the moment anything changes (Server-Sent Events, no extra setup). If you put the site behind your own proxy, make sure it does not buffer `/api/stream`.

## Update 5
- Delivery dates: sellers set a date when accepting (changeable); buyers see it in My requests, Track and notifications.
- AI quality check: run `node server.js ai-key YOUR_OPENROUTER_KEY` once (or fill `.env` from `.env.example`).
  Admin dashboard shows the status and a "Test connection" button.
- Header: logo left, menu right (also on /admin/). About / Safety / Privacy open as pop-ups (js/info.js).
- Optional `CONTACT_EMAIL` in `.env` is shown in the About and Privacy pop-ups.

## Update 7: AI now uses OpenRouter
- Create a key at https://openrouter.ai/keys (starts with `sk-or-`) and add credits at https://openrouter.ai/credits.
- Run `node server.js ai-key YOUR_OPENROUTER_KEY` once, or put `OPENROUTER_API_KEY=...` in `.env`.
- By default the server chooses a vision model automatically and falls back to others if one is unavailable. To pick one, set `AI_MODEL` (see https://openrouter.ai/models).
- Old Anthropic keys (`sk-ant-...`) are no longer used; they are ignored with a clear message.
