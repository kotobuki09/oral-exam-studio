# Self-hosting

Oral Exam Studio is a browser application. Its data is stored in the instructor's browser IndexedDB.

## Local Node server

Use Node.js 18 or newer. From the repository root, run:

```sh
npm start
```

Open `http://localhost:3000` (set `PORT` to override). Demo mode is available at `http://localhost:3000/?demo=1` and seeds synthetic data only. `server.mjs` also serves the `/api/projector-sync` relay for cross-context projector tabs.

## Static hosting

Build the static site with:

```sh
npm run build
```

Host the generated `dist/` directory on a static web host. The repository includes a Netlify configuration (`netlify.toml`) that builds the site and publishes `dist/`.

## GitHub Pages

GitHub Pages can serve the static application. IndexedDB requires an HTTP origin, so do not open the application as a `file://` URL. Check that the deployed application paths and service worker scope match the GitHub Pages project path.

## Optional TTS proxy

The optional Netlify TTS function is token-gated. Configure `APP_TTS_TOKEN` and the provider key required by the selected TTS provider as deployment environment variables. Never commit these values. Without a configured and available proxy, the browser's own speech synthesis is used.
