# ThermalTwin website (Next.js)

Next.js 15 (App Router) + TypeScript. No client-side JavaScript is needed; the aurora background is pure CSS.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build
npm start          # serve the production build
```

Needs Node 18.18 or newer.

## Where things are

| To change | Edit |
| --- | --- |
| Colors, fonts, spacing, aurora strength and speed | `app/globals.css` (tokens at the top) |
| Page title and description | `app/layout.tsx` |
| Section order | `app/page.tsx` |
| Text in a section | `components/<Section>.tsx` |
| Team names, roles, bios, photos | `components/Team.tsx` |
| Logo and photos | `assets/` (keep the same file names, or update the imports) |

## Flair spots

Search the project for `FLAIR SLOT`:

1. `components/Aurora.tsx` is the sitewide background. Swap it for a looping video or a Three.js canvas.
2. `components/Demo.tsx` is the demo video placeholder.
3. `components/Process.tsx` has the 3D model slot. A Spline or Sketchfab iframe is the quickest way in.

Fonts (Chakra Petch and IBM Plex Sans) load through `next/font/google`, so they are downloaded at build time and served from your own domain.

## Deploy

Push to GitHub and import the repo in Vercel; no settings are needed.

## 3D model

The test-rig model lives at `public/models/thermaltwin-loop.step` and is read in the
browser by OpenCascade (`occt-import-js`). To update it, replace that file with a new
STEP export and push. `npm install` copies the STEP reader into `public/vendor/`
(see `scripts/copy-occt.mjs`); if that copy is missing the site falls back to a CDN.
The viewer is `components/ModelViewer.tsx` (reset delay: `RESET_AFTER_MS`).
