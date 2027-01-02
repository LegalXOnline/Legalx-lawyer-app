# CLAUDE.md — Legalx-lawyer-app  (NEW native lawyer Android app)

github.com/LegalXOnline/Legalx-lawyer-app. This repo holds the
**native lawyer Android app**.

---

## What we are building

A **native lawyer app** (Android first), the lawyer-side counterpart to the
client app in `android-ios`.

- **Stack:** Expo — **same as `android-ios`** (Expo SDK 57, React Native 0.86,
  expo-router, `react-native-agora` native calls). Mirror its project shape.
- **Reuse, don't reinvent:** port `android-ios`'s **Agora call-service module**
  and its `services/` network pattern rather than writing parallel versions.
  Keep screens free of `fetch`; all network goes through `services/` with the
  Bearer token.
- **Lawyer role only.** Accounts that are not lawyers get a notice, not a
  dashboard (mirror of how `android-ios` shows `PortalNoticeScreen` to
  non-clients).
- **Auth:** Supabase sign-in → send the token as **Bearer** to the backend.
- **Theme:** **dark** — black `#0F1115` / charcoal `#1F232B` / gold `#D4AF37`
  (NOT the client app's light cream/gold).
- **ONE backend** (`legalX-backend`) serves everything — the same endpoints the
  web lawyer PWA uses (`/api/lawyers/*`, `/api/consultations/*`,
  `/api/upload/*`, `/api/notifications/*`). No new backend for this app.

The web lawyer PWA in `legalx-web-live` (`app/lawyer-dashboard`) keeps working;
this native app is an additional lawyer surface, not a replacement.

## Non-negotiable rules (shared platform rules)

- **No business logic in the app.** Money is decided by the server; the app only
  displays server numbers (per-minute rate, earnings, payouts). 1 LX coin = ₹1.
- **No direct Supabase table access** — `supabase-js` for auth only; all data
  through the backend API.
- **Nothing is a fixture** — honest empty states, never invented rows.
- Comments say WHY; small functions; no secrets in code; no `console.log` with
  PII. Reuse existing components/services/helpers.
- **Bar Council of India:** no advertising/soliciting framing, no "best lawyer"
  ranking, no outcome guarantees in copy.
- **Indian context:** INR, Indian phone formats, DPDP Act 2023.

## Ask Prince before

Adding a paid service, changing a price/money rule, deleting data, changing
auth, or anything irreversible. One feature at a time:
plan → implement → typecheck → test → commit. Feature branch; never push `main`
without his OK.

---

## Repo → commit rules (never mix repos; each change in its own repo)

- Backend changes → `legalX-backend`
- Client app changes → `android-ios`
- Website / admin / lawyer PWA changes → `legalx-web-live`
- New native lawyer Android app → **`Legalx-lawyer-app`** (this repo)

## Status

**Phase L0 done (branch `feat/L0-lawyer-app-setup`):** Expo SDK 57 app
scaffolded mirroring `android-ios` — dark theme, Bearer auth (login, signup via
email OTP, forgot-password), lawyer-only role gate, and all five tabs (Home,
Consultations, Documents, Earnings, Profile) wired to the real backend with
honest empty states. Ported `services/` pattern, call-service module,
`withAbiFilters` and metro config. Optional biometric app lock. EAS profiles
set; Supabase env kept out of git (see `docs/EAS_SETUP.md`). `tsc` and ESLint
clean; Metro bundles. See `docs/PWA_PARITY.md` for the parity checklist.

**L1 + L4 done (branch `feat/L1-L4-orders-services`):** document orders
(list, detail, accept, start) and the lawyer's document services, with a
new-order badge. `npm test` covers the pure rules and the API client.

**S4 done (branch `feat/S4-order-room`):** the order room per
`legalX-backend/docs/API_ORDER_ROOM.md` (chat, files, voice, add-on quotes,
filing details, delivery, revisions), decline and open offers, orders needing
action on Home, the notifications list and push routing. Rules live in
`src/features/room/*.ts` (no React, tested); screens only draw them.

**S4b + S5 done (branch `feat/S4b-S5-consult-earnings`):** online switch and
heartbeat, incoming consultations and the chat/voice/video room, earnings and
payouts, bank/tax/profile settings, push setup (`docs/PUSH_SETUP.md`), and one
design pass over every screen. Bank details live in screen memory only: never
store, log or cache them. A screen's main action goes in `Screen`'s `footer`.

**P4 done (branch `fix/P4-cleanup`):** paid extra work is two boxes an order (up to
75%, then up to 50% of the order price; the caps come from the server), single use
unless withdrawn before an answer; asking for documents in the chat stays free. Two
revisions are free; past them the lawyer does it free, names a price once (up to the
order price) or, once that is declined, refuses. Either side can report a problem.
Every consultation minute earns, whatever the client pays with. `UpdateGate` asks
`GET /api/app/version?app=lawyer` at launch and stops a build that is too old: raise
`version` in `app.json` with every release. Both chats load older messages on a button.

**Not yet built:** native onboarding (web only). Calls, video and push still need
a check on a real phone. See `docs/PWA_PARITY.md`.
