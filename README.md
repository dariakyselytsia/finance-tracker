# finance-tracker ♡✧

Money tracking for two. Each person keeps a personal Ledger, and there is a shared one. Receipts are scanned with Gemini. The app also keeps Deposits for returnable packaging, Debts between the two of you and a shared Shopping list. Totals are in PLN, though an expense or income can be entered in euro, dollars or hryvnias, and the UI is in Ukrainian.

- Domain language: [GLOSSARY.md](GLOSSARY.md)
- Implementation plan and data model: [docs/PLAN.md](docs/PLAN.md)
- Decisions: [docs/adr/](docs/adr/)

## What it does
- **Ledgers.** You have your own Ledger plus a shared one, and you browse them by month. Each month shows totals, expenses by Category and Transactions by day. An Expense can be marked shared: it then appears in both Ledgers, and its owner is the Payer.
- **Categories.** Each Ledger has its own set of Categories, with defaults to start from, managed from the account menu. A Category with Transactions is archived instead of deleted. You can move Transactions from one Category to another, for example to sort out Other.
- **Receipt scan.** Gemini, through Firebase AI Logic, reads a photo of a receipt. Before saving you review the lines: generic names in Ukrainian and Polish, Categories, comparable prices, and a check that the lines add up to the total. You can move any line between your own Ledger and the shared one. A saved Receipt can be edited or deleted later.
- **From the bank.** Screenshots of payments or of the operations list, or a PDF statement: Gemini reads every payment going out (date, amount, merchant) and suggests a Category. You review them, make any shared or split, and save; payments that match a Receipt or Expense you already have start unticked.
- **Currencies.** Turn on euro, dollar or hryvnia in the account menu, and pick one when entering an expense or income: it is converted at the NBP rate for its day (or what you type in złoty), and shown under its złoty amount. Payments read from the bank in another currency are converted the same way. Everything can also be shown in euro, dollar or hryvnia at today's NBP rate; only how amounts look changes.
- **Products on any Expense.** An Expense entered by hand can list what was bought (picked from products seen before, with quantity, pack size and price), so price history works without a Receipt.
- **Deposits.** Lines for returnable packaging (kaucja) become Deposits that wait to be marked returned. They are not counted as Expenses.
- **Debts.** Shows who owes whom, from Debts recorded by hand and from split expenses (50/50 or all on the other person). Debts from splits that you owe each other can be written off against each other.
- **Overview.** The month a Ledger shows: income, spending and what is left, where the money went as a ring of Categories, and each Category against the usual month (the average of the three before).
- **Statistics.** A tab for a Ledger across up to twelve months: expenses and income, Categories by month, the pace of spending against the usual month, a calendar of the month, weekdays, the year's ring, what was left each month and recurring payments found on their own; for the shared Ledger also what each put in and who owed whom over time. Its Prices view shows what a product (by generic name) cost on each Receipt or Expense and which store is cheapest, personal inflation, and the top products.
- **Shopping list.** One list shared by both of you.
- **Themes.** Classic, Retro and Matrix (the looks of pack-list) and Noir, Plum Glass and Sand & Dusk (made in Claude Design), picked in the account menu and remembered on each device. The layout stays the same; a theme changes colours, type and decoration.

## Stack
Vite, React and TypeScript, with CSS modules and CSS variables for themes. Firebase provides Cloud Firestore with an offline cache, Auth (Google sign-in), AI Logic (Gemini) and App Check (Fraud Defense). There is no backend of our own, and everything stays on free tiers. See [ADR 0001](docs/adr/0001-no-backend-firebase-ai-logic.md) for why.

## Setting up a Firebase project
1. Create a project on the Spark plan, add a Web app, and copy its config into `.env` (see [.env.example](.env.example)) and into the repository secrets `VITE_FIREBASE_*`.
2. **Firestore:** create the database (we use `europe-central2`) in production mode, then run `npm run deploy:firestore`.
3. **Authentication:** enable the Google provider and add `<user>.github.io` under Authorized domains.
4. **Members:** each person signs in once and sees a "No access" screen with their UID. Create `members/{UID}` with `who: "her"` or `who: "his"` in the console.
5. **AI Logic:** Get started → Gemini Developer API (free tier, no billing).
6. **App Check:**
   - In Google Cloud → Security → Fraud Defense, create a Web key for `<user>.github.io` and `localhost`.
   - Register it in Firebase → App Check → Apps → Fraud Defense, and put the key in `VITE_RECAPTCHA_SITE_KEY` (in `.env` and the repository secrets).
   - For local testing, add a debug token (App Check → ⋮ → Manage debug tokens) and put it in `.env.development.local` as `VITE_APPCHECK_DEBUG_TOKEN`. Never put it in `.env` or CI.
   - Enforce App Check for Firebase AI Logic and Cloud Firestore once the app sends verified requests.

## Local development
```sh
npm install
npm run dev            # http://localhost:5173/finance-tracker/
npm run typecheck
npm test               # unit tests (Vitest)
npm run test:rules     # Firestore rules on the emulator; needs Java 21
npm run build
```

## Firestore rules and indexes
Rules ([firestore.rules](firestore.rules)) let only the two members in. Each person sees their own Ledger, both people see what is shared, and the data shape is checked on every write. Rules tests live in [tests/rules/](tests/rules/).

```sh
npx firebase login
npm run deploy:firestore
```

## Deploy
Pushing to `main` triggers GitHub Actions ([deploy.yml](.github/workflows/deploy.yml)). The workflow runs the type check, the unit tests and the rules tests on the emulator. If any of them fails, it doesn't deploy. Otherwise it builds the site with the `VITE_*` secrets and publishes it to GitHub Pages. Firestore rules and indexes are deployed separately with `npm run deploy:firestore`.
