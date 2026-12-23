# HealthTrack mobile

React Native app (Expo SDK 58, TypeScript) for patients and physicians. Runs in Expo Go.

## Run it

You need Django and Expo running on the same computer, and a phone with Expo Go on the same Wi-Fi.

1. In the repo root, with MySQL running, install, migrate and start Django:

   ```bash
   pip install -r requirements.txt
   python manage.py migrate
   python manage.py runserver
   ```

   Create the first physician account once with `python manage.py createsuperuser`.

2. In `mobile/`, start the app and scan the QR code with Expo Go:

   ```bash
   npm install
   npx expo start
   ```

The phone only talks to Expo, which passes API requests on to Django (`metro.config.js`), so there is
no IP address or firewall rule to set up. For a server elsewhere, set `EXPO_PUBLIC_API_URL` (see `.env.example`).

Sign in on the Physician tab and add patients under Patients. Open a patient to set their exercise
program, write notes and record measurements.

## Demo data

To run without a server, copy `.env.example` to `.env`, set `EXPO_PUBLIC_USE_MOCK_API=true`, and
restart with `npx expo start -c`. The login screen then has a link that fills in a demo account.

## Putting the server online

Set `DJANGO_DEBUG=false`, `DJANGO_SECRET_KEY` (a long random value) and `DJANGO_ALLOWED_HOSTS`, serve
it over HTTPS, and do not use `runserver` or a MySQL root account without a password.

## How hand tracking works

Expo Go cannot run MediaPipe on the phone, so `src/hooks/useTracking.ts` takes a photo, sends it to
`POST /api/exercises/<id>/frame/`, and repeats. The server runs the same detection as the web app
(`tracker/camera.py`). Expect a few frames per second, so hold each position
for about a second. The screen shows which movement it is waiting for and how close the hand is.
`src/constants/exercises.ts` documents the thresholds and must be kept in step with that file.

## Look and motion

- `src/components/Text.tsx`: fonts (Syne for headings, Epilogue for everything else). Use this `Text`, not React Native's.
- `src/components/motion.tsx`: shared animations. They respect the phone's reduced-motion setting.
- `src/components/Hand.tsx` and `src/utils/hand.ts`: the hand drawing, from the same 21 landmarks the tracker uses.

## Checks

```bash
npm run typecheck
```
