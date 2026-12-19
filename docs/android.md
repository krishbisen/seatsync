# SeatSync on Android (APK)

The web client is wrapped with **Capacitor**, so the APK is the same React app talking to the same
Express API.

## How the APK is built

Local machine has no JDK/Android SDK, so the APK is produced by GitHub Actions
(`.github/workflows/android.yml`), which has both.

1. Push to `main`, or run the workflow manually:
   **Actions → Android APK → Run workflow**.
2. Set `api_url` to the API the phone must reach:
   - real phone on your Wi-Fi → `http://<PC-LAN-IP>:5000/api` (default `http://192.168.1.2:5000/api`)
   - Android emulator → `http://10.0.2.2:5000/api`
3. When the job finishes, download **Artifacts → seatsync-debug-apk → app-debug.apk**.
4. Copy the APK to the phone, allow "install from unknown sources", install, open.

The build bakes `VITE_API_URL` into the bundle, so changing the server address means re-running the
workflow with a different `api_url`.

## Before you install

- Start the API so it is reachable from the phone:
  `cd C:\Users\Krish\seatsync\server && node src/server.js`
  Express listens on all interfaces by default; allow port **5000** through Windows Firewall:
  `New-NetFirewallRule -DisplayName "SeatSync API 5000" -Direction Inbound -Protocol TCP -LocalPort 5000 -Action Allow -Profile Private`
- CORS already allows the Capacitor origins (`https://localhost`, `capacitor://localhost`).
- The manifest is patched in CI with `android:usesCleartextTraffic="true"` because the demo API is
  plain HTTP on the LAN. A production build should use HTTPS and drop that flag.

## Build locally (needs JDK 21 + Android SDK)

```powershell
cd C:\Users\Krish\seatsync
npm install
$env:VITE_API_URL='http://192.168.1.2:5000/api'
npm run build --workspace client
cd client
npx cap add android      # first time only
npx cap sync android
cd android
.\gradlew.bat assembleDebug
# APK: client\android\app\build\outputs\apk\debug\app-debug.apk
```

## What the app does differently from the browser

- Talks directly to `VITE_API_URL` (no Vite proxy).
- Keeps the session token in WebView `localStorage`.
- Shows the same student and librarian screens; the API decides permissions.
- Keeps the WebView below the status bar (`@capacitor/status-bar`) and pads for gesture-bar insets.

## Known constraints

- Debug-signed APK, not Play-Store signed. Fine for demos.
- No offline mode / push notifications (PWA + notifications are roadmap items).
- If the PC's LAN IP changes, rebuild with the new `api_url`.
