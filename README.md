# LegalX for Advocates

Native lawyer app for [legalxonline.com](https://legalxonline.com) — the
lawyer-side counterpart to the client app. Advocates go online, take
chat/voice/video consultations, fulfil document orders, and track earnings and
payouts.

Expo (SDK 57) + React Native, **lawyer role only**, **Bearer** auth against the
one shared backend (`legalX-backend`), **dark theme** (black `#0F1115` /
charcoal `#1F232B` / gold `#D4AF37`). Reuses `android-ios`'s `services/` network
pattern, Agora call-service module, metro config and ABI-trim plugin. English
only. Android-first, iOS-ready.

## Getting started

```powershell
npm install
copy .env.example .env   # fill the three EXPO_PUBLIC_ values (git-ignored)
npm start                # expo start
npm run typecheck        # tsc, app and tests
npm test                 # node --test (Node 22.18+), pure logic and API client
npx eslint .             # lint  (npm run lint wraps expo lint; see note below)
```

> `npm run lint` (= `expo lint`) currently fails on this machine because Expo's
> lint wrapper mis-resolves an npm binary path under Node 26. Run ESLint
> directly with `npx eslint .` until that's fixed — the config is the same.

Preview APK and EAS env setup: see [docs/EAS_SETUP.md](docs/EAS_SETUP.md).
Push notifications (Firebase): see [docs/PUSH_SETUP.md](docs/PUSH_SETUP.md).
PWA feature parity checklist: see [docs/PWA_PARITY.md](docs/PWA_PARITY.md).

## Structure

```
src/
  app/            expo-router routes
    (auth)/       login, signup, otp, forgot-password
    (tabs)/       index (Home), consultations, documents, earnings, profile
    orders/[id]   one document order
    services/     the documents a lawyer offers (list, set up, edit)
    consultation/[id]  a live chat, voice or video consultation
    settings/     public profile, consultation rates, tax, bank account
  features/       one folder per area (auth, home, consultations, …)
  services/       the ONLY place that talks to the network (Bearer token)
  providers/      Auth, Lawyer (availability + heartbeat), Work, Incoming (ring), Lock
  shared/         components, format helpers
  theme/          dark design tokens (black / charcoal / gold)
modules/          call-service (foreground service, ringtone), secure-screen
plugins/          withAbiFilters.js (trims the Agora payload)
scripts/          check-native-deps.mjs (verifies the trimmed APK)
```

## Platform rules (shared)

- **No business logic in the app.** Money, rates, earnings and payouts are
  decided by the server; the app only displays server numbers. 1 LX coin = ₹1.
- **No direct Supabase table access** — `supabase-js` for auth only; all data
  through the backend API via `services/`.
- **No mock data** — honest empty states, never invented rows.
- **Bar Council of India:** no advertising/soliciting, no "best lawyer" ranking,
  no outcome guarantees in copy.

## Licence

Proprietary. © LegalXOnline.
