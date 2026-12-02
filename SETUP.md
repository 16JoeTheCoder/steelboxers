# Agentic Deployment

This repository builds to static assets in `dist/`.

## Required build

```bash
npm ci
npm run build
```

Run deployment commands from the repository root.

## Cloudflare Pages

Environment variables:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_PROJECT_NAME`

Deploy:

```bash
npx wrangler@latest pages deploy dist --project-name="$CLOUDFLARE_PROJECT_NAME"
```

Create the project when needed:

```bash
npx wrangler@latest pages project create "$CLOUDFLARE_PROJECT_NAME"
```

## Firebase Hosting

Environment variables:

- `FIREBASE_PROJECT_ID`
- `FIREBASE_TOKEN`

```bash
npx firebase-tools@latest use "$FIREBASE_PROJECT_ID"
npx firebase-tools@latest deploy --only hosting --token "$FIREBASE_TOKEN"
```
