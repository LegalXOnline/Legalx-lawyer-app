# Android push setup (Firebase + EAS)

Push makes the phone ring for a consultation when the app is in the background
or closed. The code is ready. It needs a Firebase project, two files from it, and
a new build. Until then the app builds and works, and rings only while it is open.

Firebase Cloud Messaging is free. No paid plan is needed.

**Never commit or paste in chat** either file below. Both are git-ignored.

| File | What it is | Where it goes |
|---|---|---|
| `google-services.json` | Tells the app which Firebase project it belongs to | EAS file variable, used at build time |
| Service account key (`…-firebase-adminsdk-….json`) | Lets Expo send pushes. A real secret | EAS credentials only |

## 1. Firebase

1. Open <https://console.firebase.google.com>. Use the project the client app
   (`android-ios`) already uses, or choose **Create a project**. Google Analytics
   is not needed.
2. **Project settings (gear) → General → Your apps → Add app → Android.**
3. Android package name: `com.legalx.lawyer`. It must match exactly. Leave SHA-1 empty.
4. **Register app → Download google-services.json.** Skip the remaining steps on
   that page; the build does them.
5. **Project settings → Cloud Messaging**: check that *Firebase Cloud Messaging
   API (V1)* says **Enabled**.
6. **Project settings → Service accounts → Generate new private key.** Save the
   file somewhere private, outside this folder.

## 2. Give EAS the app file

In this folder, once for each environment you build:

```powershell
npx eas-cli@latest env:create --environment preview --name GOOGLE_SERVICES_JSON --type file --visibility secret --value C:\path\to\google-services.json
```

```powershell
npx eas-cli@latest env:create --environment production --name GOOGLE_SERVICES_JSON --type file --visibility secret --value C:\path\to\google-services.json
```

```powershell
npx eas-cli@latest env:create --environment development --name GOOGLE_SERVICES_JSON --type file --visibility secret --value C:\path\to\google-services.json
```

For a build on this computer, put `google-services.json` in this folder instead.
`app.config.js` uses whichever it finds.

## 3. Give Expo the sending key

```powershell
npx eas-cli@latest credentials --platform android
```

Choose: the build profile → **Google Service Account** → **Manage your Google
Service Account Key for Push Notifications (FCM V1)** → **Set up a Google Service
Account Key** → **Upload a new service account key** → the path of the key from
step 1.6. When it has uploaded, delete your copy or keep it in a password manager.

## 4. Build and install

```powershell
npx eas-cli@latest build --platform android --profile preview
```

**Uninstall the old app first.** Android fixes a notification channel's sound when
the channel is first made, so an updated install keeps the old call sound.

## 5. Check it

1. Open the app, sign in, and allow notifications.
2. On <https://expo.dev/notifications> send a test to that phone, or go online and
   start a consultation from a client account.
3. Repeat with the app in the background, then swiped away, then with the phone locked.

If nothing arrives:

- `SenderId mismatch` or `InvalidCredentials` in the Expo receipt: the key in step 3
  is from a different Firebase project than the file in step 2.
- No token is registered: the build did not have `google-services.json`. The build
  log should list `GOOGLE_SERVICES_JSON` among the environment variables.
- Only when closed: Xiaomi, Oppo, Vivo and Realme phones stop closed apps. Turn on
  **Autostart** and set battery use to **No restrictions** for the app.

## Limits to know about

- An online lawyer counts as reachable for about 90 seconds after the app last
  spoke to the server. Android pauses that in the background, so a lawyer who leaves
  the app goes offline soon after, and clients cannot call. This is the backend's
  rule (`legalX-backend/docs/PRESENCE.md`), not a push problem.
- The ring is a high-priority notification with its own sound. A full-screen call
  over the lock screen, like WhatsApp's, is not possible with Expo's push service.
