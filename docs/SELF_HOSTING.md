# Self-hosting

Oral Exam Studio is a browser application. Its data is stored in the instructor's browser IndexedDB.

## Local Node server

Use Node.js 18 or newer. From the repository root, run:

```sh
npm start
```

Open `http://localhost:3000` (set `PORT` to override). By default the server binds to the loopback interface (`127.0.0.1`) only, so it is reachable only from the exam machine; it is not a LAN service. Demo mode is available at `http://localhost:3000/?demo=1` and seeds synthetic data only. There is no `/api/projector-sync` relay: Studio and the projector sync over `BroadcastChannel` and `localStorage` in the same browser profile. An operator who deliberately exposes the server on a LAN interface does so outside the supported default and must add firewall controls.

## Static hosting

Build the static site with:

```sh
npm run build
```

Host the generated `dist/` directory on a static web host. The repository includes a Netlify configuration (`netlify.toml`) that builds the site and publishes `dist/`.

## GitHub Pages

GitHub Pages can serve the static application. IndexedDB requires an HTTP origin, so do not open the application as a `file://` URL. Check that the deployed application paths and service worker scope match the GitHub Pages project path.

## Speech

Read-aloud uses the browser's built-in speech synthesis (`SpeechSynthesis`) and auto-read defaults OFF. No TTS token, provider key, or server-side TTS proxy is required or shipped in the default build. If a hosted voice is ever needed, it requires a separate approved design with server-side credentials; do not stamp a token into HTML or JavaScript.

## Offline and updates

Load each page (Studio, Roulette, Projector) once while online so the service worker caches the current app shell. New service-worker versions wait for operator confirmation before activating; never accept an update during a live exam. See [OPERATIONS.md](OPERATIONS.md) and [OPERATOR_RUNBOOK.md](OPERATOR_RUNBOOK.md).
