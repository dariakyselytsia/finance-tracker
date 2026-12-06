# finance-tracker

Money tracking for two: a personal Ledger each, a shared one, receipt scanning with Gemini, Debts between the two of us and a shared Shopping list. All amounts in PLN. The UI is in Ukrainian.

- Domain language: [GLOSSARY.md](GLOSSARY.md)
- Implementation plan: [docs/PLAN.md](docs/PLAN.md)
- Decisions: [docs/adr/](docs/adr/)

## Stack
Vite + React + TypeScript, CSS modules with CSS variables for themes, Firebase (Cloud Firestore with an offline cache, Auth, AI Logic). No backend of our own, and everything stays on free tiers (see [ADR 0001](docs/adr/0001-no-backend-firebase-ai-logic.md)).

## Local development
```sh
cp .env.example .env   # fill in the Firebase web app config
npm install
npm run dev            # http://localhost:5173/finance-tracker/
npm run build
```

## Access
Sign-in is with Google. Only accounts that have a `members/{uid}` document (`{ who: 'her' | 'his' }`) get in. These documents are created by hand in the Firebase console. Any other account sees a "No access" screen that shows its UID, ready to copy into the console.

## Firestore rules and indexes
```sh
npx firebase login
npm run deploy:firestore
```

Rules tests run against the Firestore emulator, which needs Java 21:

```sh
npm run test:rules
```

CI runs them before every deploy, so a failing rules test blocks the deploy.

## Deploy
Pushing to `main` triggers GitHub Actions ([deploy.yml](.github/workflows/deploy.yml)), which builds the site with the `VITE_FIREBASE_*` secrets and publishes it to GitHub Pages.
