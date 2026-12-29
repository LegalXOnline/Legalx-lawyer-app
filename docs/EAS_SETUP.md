# EAS setup & preview APK

The app is wired for EAS with three profiles (`development`, `preview`,
`production`) in `eas.json`. The non-secret `EXPO_PUBLIC_API_URL` is committed
there; the Supabase pair is **not** committed (per the repo's secrets rule) and
must be provided as EAS environment variables.

## 1. Log in (you do this — never paste a token in chat)

```powershell
npx eas-cli@latest login
```

(or set `EXPO_TOKEN` in your own shell). Then link/create the EAS project:

```powershell
npx eas-cli@latest init
```

This writes `extra.eas.projectId` into `app.json`. Commit that change.

## 2. Add the Supabase env vars to EAS (once per environment)

The values are the publishable Supabase URL + anon key — the same ones in
`android-ios` (its `eas.json` / your local `.env`). They are safe to ship in the
bundle but are kept out of git. Create them for each environment you build:

```powershell
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value "<supabase url>" --visibility plaintext --type string
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "<anon key>" --visibility plaintext --type string
```

Repeat with `--environment development` and `--environment production` as needed.
`EXPO_PUBLIC_API_URL` is already in `eas.json`, so you do not need to add it.

## 3. Build the preview APK

```powershell
npx eas-cli@latest build --platform android --profile preview
```

EAS prints a build URL and, when it finishes, an installable `.apk` link. The
`preview` profile is a plain release APK (ABI-trimmed to arm64-v8a, ~37 MB like
the client app) — no dev client needed.

## 4. Verify the trimmed native libraries (after the build)

Agora's `.so` extensions are trimmed by `plugins/withAbiFilters.js`. After a
build, confirm nothing required was dropped:

```powershell
node scripts/check-native-deps.mjs path\to\downloaded.apk
```

## Notes

- `EXPO_PUBLIC_*` values are inlined into the JS bundle at build time — none is a
  true secret, but we still keep the Supabase pair out of git.
- For local development, copy `.env.example` to `.env` and fill the three values
  (this file is git-ignored). `npx expo start` reads `.env`; EAS does not.
- Push notifications need Firebase as well: see [PUSH_SETUP.md](PUSH_SETUP.md). Without
  it the build still works, only without push.
