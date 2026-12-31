# PWA Parity — what the native lawyer app must reach

**Source of truth:** the live lawyer PWA in `legalx-web-live`
(`app/lawyer-dashboard/*`, `app/onboarding/lawyer`, `components/consultation/*`,
`hooks/useWebPush.ts`, `lib/api.ts`). Audited 2026-12-08 for Phase L0; every
row brought up to date 2026-12-29 (S4b/S5). What is left is marked **Left out** or
**web only**, with the reason.

This is a **checklist, not a spec to copy pixel-for-pixel**. The PWA is
cookie + CSRF, light-on-dark Tailwind, Next.js. The native app is **Bearer
auth, Expo/React Native, dark theme** (`#0F1115` / `#1F232B` / `#D4AF37`),
reusing `android-ios`'s `services/` + Agora call-service. Same backend, same
endpoints — the backend accepts the Supabase JWT as `Bearer` on the same routes
the web PWA reaches with cookies (see `android-ios/src/services/api.ts`).

**ONE backend:** `https://legalx-backend-gl4b.onrender.com`. No new endpoints are
needed for parity except where §3 lists a gap.

---

## 0. Cross-cutting (shell, auth, real-time)

| PWA behaviour | Where (PWA) | Backend endpoint(s) | Native equivalent |
|---|---|---|---|
| Role gate — only `role==='lawyer'` enters; others bounced to login | `lawyer-dashboard/layout.tsx:45` via `apiGetMe()` | `GET /api/auth/me` | **Done.** A client or admin account sees a notice and can only sign out. |
| Online/offline toggle (advocate availability intent) | `layout.tsx:69` `handleToggleOnline` | `PATCH /api/lawyers/me/status` `{isOnline}` → `{heartbeatIntervalMs}` | **Done** (S5). On Home. Shows what the server confirmed, and says so when a change did not go through. |
| Availability heartbeat (renews the lease while portal open) | `layout.tsx:105` `beat()` | `POST /api/lawyers/me/heartbeat` → `{renewed, heartbeatIntervalMs}` | **Done** (S5). While the app is open and online, at the server's cadence; `renewed:false` shows offline. The lease is about 90 s (`PRESENCE.md`), so leaving the app takes the lawyer offline soon after: there is no background heartbeat, by the backend's design. |
| Opening with no connection | — | — | **Done** (S4). The app opens on the last confirmed profile and checks again later; only a 401 or 403 from the server signs out. |
| Session-expiry handling (redirect to login on 401) | `layout.tsx:90` `SESSION_EXPIRED_EVENT` | — | **Done** (L0). |
| Verification gate (pending / rejected lawyers can't use the dashboard) | `lawyer-dashboard/page.tsx:91` | `LawyerMe.verification_status` from `GET /api/lawyers/me` | **Done.** Pending, rejected and unfinished accounts see why, with a link to the website where one helps. |
| Incoming call ring (real-time) | `components/consultation/IncomingCallListener.tsx` (SSE) | `GET /api/notifications/stream` (SSE), `GET /api/consultations/incoming` | **Built, needs a real phone** (S5). Open: `/incoming` is polled and the ring fills the screen, with accept and decline. Background or closed: a push on the `calls` channel with its own sound. Push needs `docs/PUSH_SETUP.md`. A locked app asks for the unlock first. |

**Auth routes** (all Bearer-able, reuse `android-ios/src/services/auth.service.ts`):
`POST /api/auth/signup/request-otp`, `POST /api/auth/signup/verify-otp`,
`POST /api/auth/forgot-password`, `POST /api/auth/reset-password`,
`GET /api/auth/me`, `POST /api/auth/logout`. Final sign-in is Supabase
`signInWithPassword` (mints the JWT). **Role gate: after sign-in, reject any
account whose `/api/auth/me` role is not `lawyer`.**

---

## 1. Home / Dashboard  →  **Home tab**

PWA: `app/lawyer-dashboard/page.tsx`

| Feature | Backend endpoint | Native equivalent |
|---|---|---|
| Greeting + today's date | — | **Done.** Greeting only; the phone already shows the date. |
| KPI cards: consultations this month, avg rating, earned this month (before commission), minutes this month | `GET /api/lawyers/me/stats` → `LawyerStats` | **Done.** Shows `netThisMonth` (after fee and TDS) instead of the gross figure, so it agrees with Earnings. |
| "Today's Consultations" list (next 6 upcoming) + Join Now on active | `GET /api/consultations/lawyer?status=upcoming` → `PortalConsultation[]` | **Done** (S5). A running consultation is on top of Home with Rejoin. The server has no scheduled consultations, so there is no "upcoming" list. |
| Push-enable toggle (`PushToggle`) | push routes (§6) | **Done** (S5). Asked once after signing in; Home says when notifications are off and opens the phone's settings. |
| Profile strength meter (bio / photo / barNumber) | from `LawyerMe.profile` | **Left out.** It is wrong on the website (B4) and nothing depends on it. |
| Quick actions → documents / settings / payouts | — | **Done.** The tabs and the Profile list. |
| Refresh on focus (counts were stale after a call) | — | **Done.** |

## 2. Consultations  →  **Consultations tab**

PWA: `app/lawyer-dashboard/consultations/page.tsx`

| Feature | Backend endpoint | Native equivalent |
|---|---|---|
| Tabbed list: pending / upcoming / completed / cancelled | `GET /api/consultations/lawyer?status=<status>` → `PortalConsultation[]` | **Done** (S5). Tabs use the server's own statuses. |
| Card: client name, type chip (chat/voice/video), status, fee (₹), duration, client's case note | (in `PortalConsultation`) | **Done** (S5). No case note: the server does not send one. |
| Join call/chat (upcoming/active/pending) | → consultation room (§8) | **Done** (S5). Always asks first, so a link or a tap cannot turn on the microphone. |
| Mark complete (+ post-call note) | `PATCH /api/consultations/:id/complete` `{postCallNote}` | **Left out.** Ending the consultation completes it, and the server ignores the note. |
| Refresh on focus | — | **Done.** |

## 3. Documents  →  **Documents tab**  (L1 + L4 + S4, 2026-12-29)

PWA: `app/lawyer-dashboard/documents/*` and `document-services` (W1a). API map:
`legalx-web-live/docs/W1A_API_MAP.md`. The old `/api/applications/lawyer` queue
is gone from the app: the map says not to use it for document orders. Everything
inside one order follows `legalX-backend/docs/API_ORDER_ROOM.md`.

| PWA behaviour | Backend endpoint | Native status |
|---|---|---|
| Order queue, newest first | `GET /api/orders` | **Done.** Tabs New / In progress / Delivered / Completed / Cancelled, pull-to-refresh, rows revealed 15 at a time (the server has no paging, max 100). |
| Order detail: price, client, notes, accept countdown | `GET /api/orders/:id` | **Done.** Client first name only. Countdown from `acceptDeadline`. |
| Accept | `POST /api/orders/:id/accept` | **Done,** with an in-screen confirmation. |
| Start work | `POST /api/orders/:id/start` | **Done.** |
| Decline with a reason | `POST /api/orders/:id/decline` | **Done.** 3–500 characters; says whether the order was offered on or refunded. |
| Open offers | `GET /api/orders/open-offers`, `POST …/accept-offer` | **Done.** `/offers`, from Home and the New tab. Shows what the client paid and, separately, the lawyer's own listed price. |
| Orders needing action | `GET /api/orders` + `GET /api/notifications` | **Done.** Home card and tab badge: answer, revision, unread message, start. The order list carries no revision or unread flag, so those two come from the latest 100 notifications. |
| Services: list, set up, edit, switch on/off | `GET /api/lawyers/me/document-offerings`, `PUT …/:slug` | **Done.** Price typed in rupees; the server enforces the ₹99 minimum and 1–60 days, and its message is shown. |
| Order room | `GET …/room` | **Done.** Buttons follow the server's `actions`; polled every 25 s while open. |
| Chat, files, read state | `GET/POST …/messages`, `…/messages/read`, `…/attachment` | **Done.** 5 s polling with 10/20/40 s back-off, older pages, resend with the same `clientMessageId`, upload progress, masking warning. |
| Client files | `GET …/files` | **Done.** Files the client sent in the chat; links fetched fresh on tap. |
| Voice call | `POST …/call/token`, `GET …/call`, `POST …/call/:callId/end` | **Built, needs a real phone.** Start, answer, decline, countdown to the free limit, token renewal a minute early (also from Agora's own events in the background). |
| Paid extra work | `GET/POST …/addons`, `…/withdraw` | **Done.** Two boxes (P4): name, price, days, details. Caps come from the room, the minimum from the server's refusal. |
| Filing details | `GET/PUT …/filing-details` | **Done.** Free-form name and value rows: the contract fixes no field list. Read only when opened. |
| Deliver the document | `POST …/deliverables/files`, then `POST …/deliverables` | **Done.** 1–10 PDFs of up to 20 MB as one version, progress, retry. A repeat of the same files is the same version, so nothing is delivered twice. |
| Delivered files | `GET …/deliverables` | **Done.** On the deliver screen. |
| Revision reply | `POST …/revision-reply` | **Done.** "The document is correct" or "still working on it", chosen deliberately; an admin-ordered revision only offers delivery. |
| Further revision, past the free ones | `POST …/revision-choice` | **Done** (P4). Free, a price once, or refuse, as `actions` allows. |
| Report a problem | `POST …/report-problem` | **Done** (P4). |
| Timeline | `GET /api/orders/:id` → `timeline` | **Done.** |

**Gaps found against the API (backend not changed):**

- `GET /api/orders` has **no paging** (first 100 only), no client name, and no
  revision, unread or review flag, so Home has to read the notification feed. A
  revision older than the latest 100 notifications is not shown as an alert; the
  order itself still shows it.
- `POST …/deliver` takes **no request id**. The app works around a lost answer
  (see above); two phones delivering at once are guarded only by the status.
- No **field list for filing details** per service. The app suggests common names
  and saves whatever the lawyer types.
- No **delivery due date**: only `acceptDeadline`.
- `counterpartyName` is the full name; the app shows the first word. The room and
  the call do not carry a name, so those screens say "Client".
- `POST …/request-input` is documented but was not asked for; the app has no
  button for it.

## 4. Payouts / Earnings  →  **Earnings tab**

PWA: `app/lawyer-dashboard/payouts/page.tsx`

| Feature | Backend endpoint | Native equivalent |
|---|---|---|
| Summary cards: this-cycle pending (after TDS), total earned (all-time net), TDS rate | `GET /api/lawyers/payouts` → `PayoutSummary` | **Done** (S5). Also shows money on hold. |
| PAN-missing warning (20% vs 10% TDS) | `PayoutSummary.hasPan` | **Done** (S5). Opens Tax details. A missing bank account is flagged the same way. |
| Payout history table, expandable per cycle (consultation / drafting / verification earnings, platform fee, gross, TDS, net, status) | `PayoutSummary.cycles[]` (`PayoutCycle`) | **Done** (S5). Tap a payout to see gross, fee, TDS and net, and why one is on hold. The per-type split is left out: the server puts order income under "consultation". |
| "Monthly Statement (PDF)" button | ⚠ **non-functional in PWA — Bug B2** | **Left out** until the backend has a statement endpoint (B2). |

## 5. Settings / Profile  →  **Profile tab**

PWA: `app/lawyer-dashboard/settings/page.tsx`

| Feature | Backend endpoint | Native equivalent |
|---|---|---|
| Load profile + services + payout details | `GET /api/lawyers/settings` → `LawyerSettings` | **Done** (S5). One screen each: public profile, consultations, tax, bank. |
| Save all | `PATCH /api/lawyers/settings` (partial `LawyerSettings`) | **Done** (S5). Each screen saves only its own fields; leaving with changes asks first. |
| Professional profile: first/last name, firm, LinkedIn, bio (≤500), courts practiced, languages | (in `LawyerSettings`) | **Done** (S5). |
| Profile photo upload | `POST /api/upload/lawyer-doc?docType=profile_photo` → `{path}`; shown via `GET /api/lawyers/:id/photo` | **Done** (S5). JPG or PNG up to 5 MB. |
| Service config: drafting / verification / consultation toggles; consultation types; **per-channel ₹/min rates (chat/voice/video, floor ₹25/min)** | (in `LawyerSettings`) | **Done** (S5). The server is the authority on rates; its message is shown. |
| Payout & tax: bank account holder name, IFSC, UPI, GST, PAN | (in `LawyerSettings`) | **Done** (S5). The bank account can be replaced through `PUT /api/lawyers/me/bank-details`; only the last four digits come back. It is kept in the screen's memory only, and the bank and tax screens block screenshots. |
| Sign out | `POST /api/auth/logout` + Supabase `signOut` | **Done.** |

## 6. Notifications

PWA: `app/lawyer-dashboard/notifications/page.tsx` (`NotificationsFeed`) +
`hooks/useWebPush.ts`

| Feature | Backend endpoint | Native equivalent |
|---|---|---|
| Notifications feed (unread count) | `GET /api/notifications?page&pageSize` → `{notifications,total,unread}` | **Done** (S4). Bell on Home; latest 100. |
| Mark one / all read | `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all` | **Done** (S4). Tap to read, and "Mark all read". Opening a chat reads its row. |
| Tap opens the right screen | `data` `{orderId, event, screen}`; `link` for older rows | **Done** (S4), for the list and for pushes, including one that starts the app. Unknown screens open the order. A foreground `call_incoming` opens the call screen if it is still ringing. |
| **Push subscription** | PWA: `GET /api/notifications/push/key` (VAPID) + `POST /subscribe` + `POST /unsubscribe` | **Built** (S5), needs Firebase: see `docs/PUSH_SETUP.md`. |

## 7. Lawyer onboarding  →  **web only (for now)**

PWA: `app/onboarding/lawyer/page.tsx` (783 lines) — profile + document capture
(`enrolment_cert`, `bar_id_front`, `bar_id_back`, `govt_id`, `profile_photo` via
`POST /api/upload/lawyer-doc?docType=…`), submitted with
`POST /api/lawyers/onboarding`.

**Native L0 decision:** do **not** rebuild the full onboarding/verification flow
natively in L0. The native app assumes an already-onboarded lawyer; unverified /
rejected / incomplete accounts hit a gate screen that points them to complete
onboarding **on the website**. Revisit porting onboarding in a later phase.

## 8. Consultation room (call/chat)  →  shared Agora surface

PWA: `components/consultation/{ChatRoom,VideoRoom,IncomingCallListener}.tsx`

| Feature | Backend endpoint | Native equivalent |
|---|---|---|
| Fetch call credentials | `GET /api/consultations/:id/agora-token` → `AgoraSession` | **Done** (S5). Renewed before it expires. |
| Report media connected (starts billing clock) | `POST /api/consultations/:id/media-connected` | **Done** (S5). Only once the other side is really heard or seen. |
| End call | `POST /api/consultations/:id/end` | **Done** (S5). Also `peer_left` when the client drops out, and the wait while they add money. |
| Chat: messages + send + attachments | `GET/POST /api/consultations/:id/messages`, `POST /api/upload/chat-attachment`, `GET /api/consultations/:id/attachment` | **Done** (S5). PDF, JPG and PNG. |
| Android background capture | — | **Built, needs a real phone** (S5). |

**Gaps found against the API (backend not changed):**

- `fee` on a listed consultation is the charge when there was one, else the rate
  per minute. The app words the two differently.

---

## PWA bugs noticed (reported, NOT fixed — these live in `legalx-web-live`)

- **B1 — Documents "Upload Deliverable" was a stub.** Fixed on the website by
  W1a (`POST /api/orders/:id/deliver`); native upload was added in S4.
- **B2 — Payouts "Monthly Statement (PDF)" button does nothing.**
  `app/lawyer-dashboard/payouts/page.tsx:72` has no `onClick` — dead control.
- **B3 — Duplicate / stale Agora-token helper.**
  `lib/api.ts:1616` `apiGetAgoraToken` → `/api/consultations/:id/token`
  duplicates `apiGetConsultationToken` → `/agora-token` (the one actually used).
  `apiGetAgoraToken` is imported into `consultations/page.tsx` but unused — a
  trap for a future caller hitting a possibly-nonexistent `/token` route.
- **B4 — Profile-strength meter caps at 99%.**
  `app/lawyer-dashboard/page.tsx:225` uses `…filter(Boolean).length * 33`, so a
  fully complete profile shows 99%, never 100%. Cosmetic.
- **B5 — Backend G8 (tracked in `legalX-backend/CLAUDE.md`): lawyer mutation
  routes mounted without CSRF.** `settings`, `bank-details`, `status`,
  `heartbeat`, `onboarding` have no CSRF guard. Harmless for the Bearer-based
  native app, but the **cookie-based web PWA** needs them CSRF-protected.
  (Security — surfaced only; fix belongs in the backend repo.)

> These are tracked here for visibility. Fixing them is **not** part of L0 and,
> per repo rules, would land in `legalx-web-live` / `legalX-backend`, not here.

---

## Needs a real phone

None of this can be proved by tests or an export:

- Consultations: voice and video both ways, switching camera, the ring in every
  state of the app, and the money clock starting only once both are in.
- Calls on an order: audio both ways, earpiece and speaker, mute, the microphone prompt, and a
  call to and from the website.
- A call left in the background or with the screen off for over three minutes:
  the token must be renewed and the ongoing-call notification must stay.
- The call ending at the free limit, and after losing the network for a while.
- Pushes: ring, chat and order taps with the app open, in the background and
  closed; the ring when the phone is locked.
- Picking and sending files from Files, Drive and the gallery, a 15 MB upload on
  mobile data, and opening received files.
- The keyboard over the chat box and the longer forms.
- Opening the app in flight mode, both soon after and over an hour after last use.
