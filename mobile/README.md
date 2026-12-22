# HealthTrack mobile

React Native app (Expo SDK 58, TypeScript) for patients and physicians. Runs in Expo Go.

## Try it with demo data

```bash
npm install
npx expo start
```

Scan the QR code with Expo Go (phone and computer on the same Wi-Fi). Without a `.env` file the
app uses built-in demo data; the login screen has a link that fills in a demo account.

## Use the Django server

1. In the repo root, install the requirements, migrate, and start Django on your LAN address
   (replace `192.168.1.10` with your computer's IP):

   ```bash
   pip install -r requirements.txt
   python manage.py migrate
   DJANGO_ALLOWED_HOSTS=192.168.1.10 python manage.py runserver 0.0.0.0:8000
   ```

   In Windows PowerShell, run `$env:DJANGO_ALLOWED_HOSTS="192.168.1.10"` first, then `python manage.py runserver 0.0.0.0:8000`.

2. In `mobile/`, copy `.env.example` to `.env`, set `EXPO_PUBLIC_USE_MOCK_API=false` and
   `EXPO_PUBLIC_API_URL=http://192.168.1.10:8000`, then restart with a clean cache:

   ```bash
   npx expo start -c
   ```

A patient login needs a linked patient profile; create both on the physician's Patients tab.

## How hand tracking works

Expo Go cannot run MediaPipe on the phone, so `src/hooks/useTracking.ts` takes a photo, sends it to
`POST /api/exercises/<id>/frame/`, and repeats. The server runs the same detection as the web app
(`tracker/camera.py`). Expect a few frames per second, so reps should be done slowly.
`src/constants/exercises.ts` documents the thresholds and must be kept in step with that file.

## Checks

```bash
npm run typecheck
```
