# PWA Parity — what the native lawyer app must reach

**Source of truth:** the live lawyer PWA in `legalx-web-live`
(`app/lawyer-dashboard/*`, `app/onboarding/lawyer`, `components/consultation/*`,
`hooks/useWebPush.ts`, `lib/api.ts`). Audited 2026-12-08 for Phase L0.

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
| Role gate — only `role==='lawyer'` enters; others bounced to login | `lawyer-dashboard/layout.tsx:45` via `apiGetMe()` | `GET /api/auth/me` | `AuthGate` mirrors `android-ios`: non-lawyer → a Portal-notice screen ("use the client app / web admin"). Lawyer-only shell. |
| Online/offline toggle (advocate availability intent) | `layout.tsx:69` `handleToggleOnline` | `PATCH /api/lawyers/me/status` `{isOnline}` → `{heartbeatIntervalMs}` | Toggle in Home header / Profile. Body key **must** be `isOnline`. |
| Availability heartbeat (renews the lease while portal open) | `layout.tsx:105` `beat()` | `POST /api/lawyers/me/heartbeat` → `{renewed, heartbeatIntervalMs}` | Foreground interval while online; server owns cadence; `renewed:false` ⇒ flip to offline. Pair with the Android call foreground service for background calls. |
| Session-expiry handling (redirect to login on 401) | `layout.tsx:90` `SESSION_EXPIRED_EVENT` | — | Supabase auto-refresh + `AuthProvider.onAuthStateChange('SIGNED_OUT')` already clears the user (reuse `android-ios`). |
| Verification gate (pending / rejected lawyers can't use the dashboard) | `lawyer-dashboard/page.tsx:91` | `LawyerMe.verification_status` from `GET /api/lawyers/me` | A gate screen for `pending_verification` / `rejected` / incomplete onboarding, pointing to the **web** onboarding (see §7). |
| Incoming call ring (real-time) | `components/consultation/IncomingCallListener.tsx` (SSE) | `GET /api/notifications/stream` (SSE), `GET /api/consultations/incoming` | **Native uses push, not SSE:** FCM/APNs via Expo on the `calls` channel (MAX importance, sound). Reuse `android-ios/src/services/push.service.ts`. Deep-link the tap into the consultation room. |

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
| Greeting + today's date | — | Home header, dark theme. |
| KPI cards: consultations this month, avg rating, earned this month (before commission), minutes this month | `GET /api/lawyers/me/stats` → `LawyerStats` | Stat cards. Numbers come from the server — never computed on device. |
| "Today's Consultations" list (next 6 upcoming) + Join Now on active | `GET /api/consultations/lawyer?status=upcoming` → `PortalConsultation[]` | List with join action; honest empty state ("Go online to start accepting clients"). |
| Push-enable toggle (`PushToggle`) | push routes (§6) | Native push permission prompt + register. |
| Profile strength meter (bio / photo / barNumber) | from `LawyerMe.profile` | Optional; low priority. |
| Quick actions → documents / settings / payouts | — | Nav shortcuts to the other tabs. |
| Refresh on focus (counts were stale after a call) | — | Re-fetch on screen focus (React Navigation `useFocusEffect`). |

## 2. Consultations  →  **Consultations tab**

PWA: `app/lawyer-dashboard/consultations/page.tsx`

| Feature | Backend endpoint | Native equivalent |
|---|---|---|
| Tabbed list: pending / upcoming / completed / cancelled | `GET /api/consultations/lawyer?status=<status>` → `PortalConsultation[]` | Segmented tabs + list, dark cards. |
| Card: client name, type chip (chat/voice/video), status, fee (₹), duration, client's case note | (in `PortalConsultation`) | Card with type/status chips; show `caseNote`. |
| Join call/chat (upcoming/active/pending) | → consultation room (§8) | Navigate to room; fetch `GET /api/consultations/:id/agora-token`. |
| Mark complete (+ post-call note) | `PATCH /api/consultations/:id/complete` `{postCallNote}` | Complete action with a note field. |
| Refresh on focus | — | `useFocusEffect`. |

## 3. Documents  →  **Documents tab**  (L1 + L4, 2026-12-29)

PWA: `app/lawyer-dashboard/documents/*` and `document-services` (W1a). API map:
`legalx-web-live/docs/W1A_API_MAP.md`. The old `/api/applications/lawyer` queue
is gone from the app: the map says not to use it for document orders.

| PWA behaviour | Backend endpoint | Native status |
|---|---|---|
| Order queue, newest first | `GET /api/orders` | **Done.** Tabs New / In progress / Delivered / Completed / Cancelled, pull-to-refresh, rows revealed 15 at a time (the server has no paging, max 100). |
| Order detail: price, client, notes, accept countdown | `GET /api/orders/:id` | **Done.** Client first name only. Countdown from `acceptDeadline`. |
| Accept | `POST /api/orders/:id/accept` | **Done,** with an in-screen confirmation. |
| Start work | `POST /api/orders/:id/start` | **Done.** |
| New-order count | from `GET /api/orders` | **Done.** Badge on the Home tab and a Home card. Refreshed on focus, on return to the app and on a foreground push. |
| Services: list, set up, edit, switch on/off | `GET /api/lawyers/me/document-offerings`, `PUT …/:slug` | **Done.** Price typed in rupees; the server enforces the ₹99 minimum and 1–60 days, and its message is shown. |
| Deliver the document | `POST /api/orders/:id/deliver` | **Not yet** (Session 4). The app says to use the website. |
| Delivered files | `GET /api/orders/:id/deliverables` | **Not yet** (Session 4). |
| Timeline and revision note | `GET /api/orders/:id` → `timeline` | **Not yet** (Session 4). A revision shows a pointer to the website. |
| Chat, calls, add-on quotes | order room routes | **Not yet** (Session 4). |

**Gaps found against the API (backend not changed):**

- No **decline** route. The app says so; an unaccepted order is cancelled and
  refunded by the backend's scheduled job (or cancelled by the client).
- No listed route for **files the client uploaded**; the order carries only
  `customerNotes`. (The unlisted order-room chat can hold attachments.)
- No **delivery due date**: only `acceptDeadline`.
- `accept` does not check `acceptDeadline`, so an expired order can still be
  accepted until it is cancelled.
- `GET /api/orders` has **no paging** (first 100 only) and no client name.
- `counterpartyName` is the full name; the app shows the first word.
- `PUT …/document-offerings/:slug` returns no `title` / `govtDutyNote`, unlike
  the map's "`{ offering }`" suggests (the web page replaces the card with it, so
  its title probably disappears after a save).
- No `clientRequestId` on lawyer routes; accept/start are guarded by status and
  PUT sets absolute values.

## 4. Payouts / Earnings  →  **Earnings tab**

PWA: `app/lawyer-dashboard/payouts/page.tsx`

| Feature | Backend endpoint | Native equivalent |
|---|---|---|
| Summary cards: this-cycle pending (after TDS), total earned (all-time net), TDS rate | `GET /api/lawyers/payouts` → `PayoutSummary` | Stat cards. All figures from the server. |
| PAN-missing warning (20% vs 10% TDS) | `PayoutSummary.hasPan` | Warning banner → deep-link to Profile PAN field. |
| Payout history table, expandable per cycle (consultation / drafting / verification earnings, platform fee, gross, TDS, net, status) | `PayoutSummary.cycles[]` (`PayoutCycle`) | List of expandable rows (a native table is a vertical card list). |
| "Monthly Statement (PDF)" button | ⚠ **non-functional in PWA — Bug B2** | Omit or disable until a real statement endpoint exists. |

## 5. Settings / Profile  →  **Profile tab**

PWA: `app/lawyer-dashboard/settings/page.tsx`

| Feature | Backend endpoint | Native equivalent |
|---|---|---|
| Load profile + services + payout details | `GET /api/lawyers/settings` → `LawyerSettings` | Profile form. |
| Save all | `PATCH /api/lawyers/settings` (partial `LawyerSettings`) | Save button. |
| Professional profile: first/last name, firm, LinkedIn, bio (≤500), courts practiced, languages | (in `LawyerSettings`) | Form fields + chip multi-selects. |
| Profile photo upload | `POST /api/upload/lawyer-doc?docType=profile_photo` → `{path}`; shown via `GET /api/lawyers/:id/photo` | `expo-document-picker`/image picker + `uploadMultipart` (reuse `android-ios/src/services/upload.ts`). |
| Service config: drafting / verification / consultation toggles; consultation types; **per-channel ₹/min rates (chat/voice/video, floor ₹25/min)** | (in `LawyerSettings`) | Toggles + rate inputs. **Validate ≥ ₹25/min client-side for UX, but the server is the authority** — display server numbers, never compute money. |
| Payout & tax: bank account holder name, IFSC, UPI, GST, PAN | (in `LawyerSettings`) | Form. **Bank account number is write-once at onboarding (stored encrypted); not editable here** — mirror the PWA's "contact support" note. |
| Sign out | `POST /api/auth/logout` + Supabase `signOut` | Reuse `AuthProvider.signOut` (also unregisters this device's push token). |

## 6. Notifications

PWA: `app/lawyer-dashboard/notifications/page.tsx` (`NotificationsFeed`) +
`hooks/useWebPush.ts`

| Feature | Backend endpoint | Native equivalent |
|---|---|---|
| Notifications feed (paged, unread count) | `GET /api/notifications?page&pageSize` → `{notifications,total,unread}` | A notifications screen (header bell or a Profile sub-screen). |
| Mark one / all read | `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all` | Tap-to-read + "mark all". |
| **Push subscription** | PWA: `GET /api/notifications/push/key` (VAPID) + `POST /subscribe` + `POST /unsubscribe` | **Native differs:** Expo push token via FCM/APNs → `POST /api/notifications/device/register` `{token,platform,deviceName}` and `POST /api/notifications/device/unregister` `{token}`. Reuse `android-ios/src/services/push.service.ts`. No VAPID on device. |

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
| Fetch call credentials | `GET /api/consultations/:id/agora-token` → `AgoraSession` | Reuse `android-ios` `getAgoraSession` + `useAgoraEngine`. |
| Report media connected (starts billing clock) | `POST /api/consultations/:id/media-connected` | Reuse `reportMediaConnected`. |
| End call | `POST /api/consultations/:id/end` | Reuse `endConsultation`. |
| Chat: messages + send + attachments | `GET/POST /api/consultations/:id/messages`, `POST /api/upload/chat-attachment`, `GET /api/consultations/:id/attachment` | Reuse `android-ios` consultation chat service. |
| Android background capture | — | `modules/call-service` foreground service (reuse). |

**L0 scope note:** the call/chat room is the largest surface and depends on the
Agora native module + foreground service. L0 **scaffolds the app and the 5 tabs
with real data**; wiring the live consultation room is a follow-up phase (the
tabs link to it, and the port reuses `android-ios` wholesale).

---

## PWA bugs noticed (reported, NOT fixed — these live in `legalx-web-live`)

- **B1 — Documents "Upload Deliverable" was a stub.** Fixed on the website by
  W1a (`POST /api/orders/:id/deliver`); native upload is Session 4.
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
