# Implementation plan: first version

Terms come from [GLOSSARY.md](../GLOSSARY.md), and the architecture is described in [ADR 0001](adr/0001-no-backend-firebase-ai-logic.md). Each step is a vertical slice: when it is done, the app is deployed and already usable. Steps marked ✓ are done.

## Data model (Firestore)

All amounts are stored as integers in grosze (1 zł = 100) to avoid rounding errors. Dates are stored as `YYYY-MM-DD` strings.

| Path | Fields | Who reads | Who writes |
|---|---|---|---|
| `members/{uid}` | `who: 'her' \| 'his'` | the user themselves | only by hand in the console |
| `ledgers/{her\|his\|shared}/categories/{id}` | `name, kind: 'expense'\|'income', archived, isOther, order` | both | the Ledger's owner (both for `shared`); Other can't be archived or deleted |
| `transactions/{id}` | `owner, kind, amount, date, categoryId, shared, note, receiptId?, createdAt, updatedAt`, plus `currency, originalAmount, rate` when entered in another currency (`amount` stays in grosze) | `owner == me` or `shared == true` | see below |
| `receipts/{id}` | `owner, store, date, total, hasShared, createdAt` | `owner == me` or `hasShared == true` | `owner` only |
| `transactions/{id}/lines/{id}` | Products: `nameUk, qty, qtyUnit, packAmount, packUnit, total, comparablePrice, comparableUnit, store, date`, plus copies of `owner` and `shared` | `owner == me` or `shared == true` | the Expense's owner, with the Expense; same `shared` and `date` |
| `receipts/{id}/lines/{id}` | `rawName, nameUk, namePl, qty, qtyUnit, packAmount, packUnit, total, deposit, categoryId, comparablePrice, comparableUnit`, plus copies of `owner` and `shared` | `owner == me` or `shared == true` | `owner` only |
| `deposits/{id}` | `owner, shared, amount, store, date, receiptId, status: 'open'\|'returned', returnedAt, returnedBy, createdAt` | `owner == me` or `shared == true` | created with its Receipt; either person marks a shared one returned |
| `debts/{id}` | `debtor, creditor, amount, note, date, status: 'open'\|'repaid'\|'written-off', writtenOff, writtenOffAt, createdBy, repaidAt, createdAt`, plus `transactionId` or `receiptId` when linked | both | anyone creates; only `creditor` marks repaid; `createdBy` edits while open and deletes; anyone writes off a linked one |
| `shopping/{id}` | `text, qty?, done, createdAt` | both | both |

**Transaction permissions.** The owner can do anything. The other person can edit only a Shared expense, and can't change `owner` or `shared` or delete it. If it has a `receiptId`, the other person can change only `note`.

**Expenses from a Receipt** are never edited directly. Every time a Receipt is saved, its Expenses are recomputed from its lines in one `writeBatch`: one Expense per "Ledger + Category" pair.

**Comparable price** is computed in code, not by the model: `total / (qty × Pack size)`, with g converted to kg and ml to l. Weighed goods (0.734 kg of bananas) need no Pack size.

## Steps

### 0. Scaffold ✓
- `finance-tracker` repository. Vite + React + TS + CSS modules, `base: '/finance-tracker/'`.
- New Firebase project on the Spark plan, `.env.example`, `src/firebase.ts` with `persistentLocalCache`, as in pack-list.
- GitHub Actions workflow for deploying to Pages, copied from pack-list.
- Classic theme: CSS variables under the `.classic` class, copied from pack-list and adapted. Responsive layout: phone, then iPad, then desktop.
- **Done when:** an empty page is deployed to GitHub Pages.

### 1. Sign-in and access ✓
- Firebase Auth with the Google provider. The `members/{uid}` documents for both people are created by hand in the console.
- "Sign in" and "No access" screens (for a Google account not in `members`).
- `firestore.rules`: everything denied by default, and a `me()` function that reads `get(/members/uid).who`.
- Rules tests on the Firebase Emulator with `@firebase/rules-unit-testing` (free). Privacy is critical here, so rules tests start in this step and grow with every step after it. They run in CI before every deploy; running them locally needs Java 21.
- The "No access" screen shows the account's UID with a copy button, which is what goes into `members/{uid}`.
- **Done when:** you both sign in, and any other account sees "No access".

### 2. Categories ✓
- Default Categories for all three Ledgers are seeded in a Firestore transaction on first sign-in, including Other (`isOther: true`) for both expenses and income.
- Categories screen: create (with suggestions from all existing names), rename, archive, delete when empty. Other is protected in both the UI and the rules.
- **Done when:** each Ledger has its own set of Categories that can be managed.

### 3. Personal Ledger: manual Transactions ✓
- "+" form: Expense or Income, amount, date, Category, note.
- Main screen: Ledger switch, month ← →, totals (expenses, income, difference), bars by Category, list of Transactions grouped by day.
- Edit and delete.
- Deleting a Category becomes possible only when it has no Transactions; otherwise the UI offers to archive it. Step 2 allows deleting any ordinary Category, because no Transactions exist yet.
- Composite indexes for the "owner + date" and "shared + date" queries in `firestore.indexes.json`.
- Unit tests (Vitest) for pure logic: money, totals, grouping.
- **Done when:** a personal Ledger can be kept by hand, offline included.

### 4. Shared expenses ✓
- The "shared" toggle on the Expense form switches the Category picker to the shared Ledger's Categories.
- Shared Ledger screen. "+" there creates a Shared expense with "me" as the Payer.
- "Without shared" filter in the personal Ledger.
- Shared expenses in the personal Ledger use shared-set Categories, so `expenseBreakdown` must group by "Ledger + Category" (personal `groceries` and shared `groceries` are different Categories).
- The other person's permissions as in the data model, with rules tests.
- **Done when:** both people's Shared expenses appear in the shared Ledger, and personal ones stay private.

### 5. Moving between Categories ✓
- Select several Transactions (for example from Other) and move them to a new or existing Category.
- Expenses from a Receipt are moved by changing the Category of the matching lines and recomputing, so only the person who scanned it can do this.

### 6. Receipt scan ✓
- Firebase AI Logic (`firebase/ai`, `GoogleAIBackend`), using the current Flash model available on the free tier.
- The photo from the camera or gallery is downscaled on the client (canvas, ~1600 px, JPEG) and sent as `inlineData`.
- The response is structured JSON following a `responseSchema`: Store, date, SUMA and lines with `rawName`, `nameUk`, `namePl`, `qty`, `packAmount`, `packUnit`, `total` after discounts and `categoryId`. The prompt lists the chosen Ledger's Categories with their ids and asks for Other when nothing fits.
- The Ledger is chosen before scanning. Without internet the button is disabled with an explanation.
- Confirmation screen:
  - lines can be edited;
  - a line can be moved to another Ledger, which sets its Category to that Ledger's Other, and it can then be changed;
  - the resulting Expenses are previewed;
  - a mismatch with SUMA is highlighted.
- Saving writes the Receipt, its lines and its Expenses in one `writeBatch`.
- **Done when:** a real Biedronka or Lidl receipt turns into the right Expenses.

### 6b. Deposits ✓
- Gemini marks deposit lines ("Kaucja", "Opakowanie zwrotne", "Tara zwrotna"/"zastawna"); they become one Deposit per Receipt and Ledger instead of Expenses. SUMA is the final amount paid, Deposits included.
- Gemini also reads each line's unit price and discount; the review flags lines where quantity × unit price − discount ≠ total, which catches misread digits.
- `deposits/{id}`: `owner, shared, amount, store, date, receiptId, status: 'open'|'returned', returnedAt, returnedBy, createdAt`. Visible like Transactions; a shared Deposit can be marked returned (or back) by either person.
- The Ledger shows the total awaiting return; the Deposits sheet marks one or several as returned.
- Later: recognise "Zwrot kaucji" on a following Receipt and offer to close open Deposits.

### 7. Viewing and editing a Receipt ✓
- An Expense from a Receipt opens its Receipt. The owner edits lines, and the Expenses are recomputed. Deleting a Receipt deletes all its Expenses.
- The other person sees the Store, date, total and shared lines, and can edit only the note.

### 8. Debts ✓
- List of open and repaid Debts, a "who owes whom how much" balance from open Debts, a create form, and a "repaid" button (for the creditor only).

### 9. Shopping list ✓
- Shared list: add, mark as bought, "clear bought". Works offline.

### 10. Wrap-up ✓
- App Check (Fraud Defense, already used for Firebase AI Logic since step 6) for Firestore too.
- Full review of the rules and tests, and a README in the style of pack-list.

### 11. Debts from Shared expenses ✓
- One "Whose expense" control replaces the shared toggle, on the Expense form and on every Receipt line: **mine** (personal), **shared** (nobody owes), **50/50** (the other owes half), **on him / on her** (the other owes all). A Split always means a Shared expense with a shared-set Category.
- A Split creates a **linked Debt**, other person → Payer: one per manually entered Expense, one per Receipt (summing every split line, note = Store). While open it follows its Expense or Receipt (amount, date, deleted with it); once repaid it is final.
- Only the Payer changes a split Expense's amount, date and Split; the other person can still change its Category and note.
- Linked Debts have fixed ids (`tx_<id>`, `receipt_<id>`); they are edited through their Expense or Receipt, not on the Debts tab.
- No Settlement records: a linked Debt is closed with "repaid" like any Debt.

### 12. Receipt lines inside the Ledger ✓
- An Expense from a Receipt can be expanded in the Ledger to show its Receipt lines, read-only, without opening the Receipt.
- Adding to the Shopping list from a Ledger: from an expanded Receipt line (or an Expense), put that product on the Shopping list in one tap.

### 13. Overview: charts and price history ✓
- An "Огляд" card in the Ledger, under "Expenses by Category", with the last twelve months of expenses in small columns; it opens the Overview sheet for that Ledger, with two tabs.
- **Витрати:** twelve months, paged back to the month of the first Transaction. Columns of expenses and income per month (the shared Ledger: who paid, stacked); tapping a month shows it against the month before; a month-to-month table; each Category's expenses per month in small columns.
- **Ціни:** a dropdown of every product (Generic name) with a search, the Comparable price of each purchase over time coloured by Store, which Store is cheapest by latest price, and every purchase. Lines come from one collection group query over `lines` (own lines, plus shared ones), so the rules gain a matching `{path=**}/lines` read rule and `firestore.indexes.json` a collection group index on `owner` and `shared`.
- Settled: statistics count expenses as paid, not as each person's share. A repaid linked Debt counts as income for the creditor and as an expense for the debtor ("Повернення боргів") in the month it was repaid, computed by the Overview, so no Transaction is written into the other person's Ledger. Manual Debts don't count: lending was never recorded as an expense. Written-off Debts (step 16) won't count either.

### 14. Shared and personal in one Category bar ✓
- In the personal Ledger's "Expenses by Category", a personal Category and a shared one with the same name (ignoring case and spaces) show as one bar, split in two colours (the Ledger's own and the shared Ledger's purple), with "особисті … · спільні …" under it. A Category with only Shared expenses stays one purple bar marked "спільна". Renaming one of the two splits the bar again.
- Tapping a merged bar opens the Category sheet with an "особиста / спільна" switch.
- Only in the Ledger; the Overview's "Категорії по місяцях" is part of step 19. With "без спільних" on, bars are personal only.
- The Category sheet no longer shows a disabled checkbox on an Expense from a Receipt: it shows "Чек →" to open the Receipt, where its lines change Category, and says so; the move button shows only when something can be moved.

### 15. Desktop and mobile polish ✓
- Every screen and sheet checked at 320, 375, 768 and 1280 px with long names, notes and amounts, by a script that flags anything wider than the screen or any element that scrolls sideways, then by eye.
- Sheets never scroll sideways (`overflow-x: hidden`), the page clips sideways overflow (`overflow-x: clip`, so sticky still works), and inputs and selects may shrink in a row (`min-width: 0`); iOS date inputs no longer keep their own width. That was the Receipt sheet scrolling sideways on an iPhone.
- A Receipt line in review: the Generic name gets its own full row, the Category and amount share the next one, quantity and Comparable price under them.
- Narrow phones (≤ 360 px) get less page and card padding. On the Debts tab the amount and "повернуто" stack, so the note keeps its width; Category rows' buttons are narrower.

### 16. Writing off mutual Debts ✓
- When both owe each other through linked Debts, the Debts tab offers "Списати взаємні борги": the overlap is written off on both sides, oldest first (I owe 30, he owes 10 → his 10 and 10 of my 30 written off, 20 still owed). Either person can press it, after a confirmation. Expenses don't change.
- Debts gain `writtenOff` (grosze) and `writtenOffAt`, and the status `written-off`. A Debt written off in full shows "списано" among the closed ones; one written off in part stays open with what is left, and can be repaid.
- A Debt with anything written off is final, like a repaid one: it no longer follows its Expense or Receipt, and isn't deleted with them.
- Rules: anyone may write off a linked open Debt, only ever more of it, closing it exactly when all of it is; the creditor's repaid toggle and the recorder's edits no longer apply to written-off amounts. Manual Debts can't be written off.
- The Overview counts only what was repaid: a written-off part never shows as income or expense.

### 17. Expenses from banking screenshots and PDFs ✓
- A 🏦 button next to 📷 opens "З банку": pick screenshots (several at once) or a PDF statement, up to 12 MB together. Gemini returns every payment it finds (date, amount, merchant, a suggested Category); only money going out is kept, income is skipped. Screenshots are shrunk to 2400 px, PDFs sent as they are.
- Review: each payment ticked or not, with its date, merchant (the Expense's note), Category, amount and "Whose expense"; a Split creates its linked Debt as usual. An amount in another currency is flagged to check. Saved in batches of 200.
- Duplicates: a payment with the same amount within a day of one of the person's own Receipts (by its total paid) or manual Expenses, or repeated in the same import (overlapping screenshots), is marked "схоже, вже записано: …" and starts unticked. Receipts gain a composite index on `owner` and `date` for this.
- Products on a manual Expense: picked from every product seen before (with its last unit and Pack size filled in) or new, with quantity, Pack size and price; a single product without a price takes the whole Expense, several can't cost more than it. Stored as `transactions/{id}/lines/{id}` with the Store (defaulting to the note) and date copied in, written in the Expense's batch, deleted with it, shared exactly when it is. Price history reads them with Receipt lines through the same collection group query. They aren't Receipt lines, so the Expense stays editable. Payments from the bank get products by opening the saved Expense.

### 18. Currencies ✓
- The account menu has "Валюти: zł …", a sheet like the theme one: złoty is always on, euro, dollar and hryvnia can be turned on, each with today's NBP rate; remembered per device (`finance:currencies`). With none on, nothing changes anywhere.
- With some on, the Transaction form shows "zł € $ ₴" above the amount. A foreign amount is converted at the NBP average rate (table A) for the Transaction's day, or the last one published before it (weekends, holidays, before noon), fetched from `api.nbp.pl` (free, no key, allows requests from the page) and remembered on the device for past days. "= 113,21 zł · курс НБП 4,4395 від 7 гру"; "інша сума в zł" types what the bank really took instead, and the rate it implies is saved.
- A Transaction keeps `amount` in grosze, so totals, statistics, Splits and Debts are unchanged, plus `currency`, `originalAmount` (minor units) and `rate`, all three or none; the rate saved is used again until the currency or date changes. Rules check them, keep them off Expenses from a Receipt, and let the other person change them on a Shared expense that isn't split.
- The Ledger and the Category sheet show the original under the złoty amount ("10 €") for currencies turned on, and always for others (from the bank).
- Bank import: a payment shown only in another currency (any NBP code) is converted the same way on reading, with "10 € за курсом НБП 4,44: перевір, скільки списав банк"; its złoty can be corrected in review.
- Receipts, Deposits and Debts stay in złoty.

### 19. Overview review ✓
- Step 13's Overview read as statistics across months; it is now about the month that is open, and across months moved to a tab of its own. Nothing new is recorded: every chart comes from Transactions, Receipts and Debts as they are. No budgets and no savings.
- **Огляд: the open month.** The Ledger's "Огляд" card shows the month's ring small with what was spent; it opens the sheet for the month shown above it, which can be paged with ← →:
  - Tiles: income, spent, what is left, and a bar "витрачено N% доходу" (red past 100%). The shared Ledger: shared expenses, what each paid, and a bar of their shares.
  - "Куди пішли гроші": the month's expenses by Category as a ring, the total in its middle. The six biggest Categories of the twelve months have colours of their own, the rest share one grey "ще N" slice, which opens below the list. Tapping a slice or a row picks it: the middle shows its name, sum and share.
  - "Порівняно зі звичним": each Category's month beside the usual one (the average of the three months before) as two bars, with "↑ 31%", "як звичайно" or "нове"; eight first, then "усі".
- **One Category, one colour.** A personal and a shared Category of the same name (both "Продукти") are one row everywhere in step 19, their parts in one colour: the shared part a lighter shade (`color-mix` with the card, `--cat-shade`), with no gap between them in the ring; "особисте · спільне" under the row. A Category's colour comes from its place by twelve-month total, so it doesn't change from month to month. Each theme has its own six colours and grey (`--cat-1…6`, `--cat-rest`), picked to suit it, not for colour blindness.
- **«Статистика»: across months.** The section tabs are Журнал, Покупки, Борги, Статистика; Категорії moved to the account menu, beside Тема and Валюти, as a sheet. The Ledger's "Статистика" card (twelve small columns) leads to the tab. It has two views, «Місяці» and «Ціни» (remembered per device, `finance:stats`); «Місяці» has the Мій / Спільний switch and "без спільних", and one picked month shared by its charts:
  - Expenses and income per month (who paid, for the shared Ledger), as before.
  - Categories by month: each Category its own columns on its own scale, split only into personal and shared, with its average dashed and the picked month's sum against it; six first, then "усі".
  - Pace: the picked month's running total day by day against the usual month's (dashed); tapping a day gives both.
  - A calendar of the picked month, deeper colour for the days more was spent; the biggest day and the average per day.
  - Month to month: what was left of income each month as a bar either side of zero (the shared Ledger: each person's share of the shared expenses).
  - The year's ring: the window's expenses by Category, like the month's.
  - Weekdays: the average spent on each weekday over the window.
  - Recurring payments: found, not marked. One Category and note, in at least three months of the window and one of the last two, about once a month, mostly within 20% of their median (5% without a note); Receipts never count. Their sum is "разом щомісяця".
  - Shared Ledger only: each person's Contribution month by month (Shared expenses paid, plus linked Debts repaid or written off by them, minus those repaid to them), and Debts over time: who owed whom at the end of each month after netting, as a line around zero. Debts now read `writtenOffAt` as `writtenOffOn` for this.
  - «Ціни»: price history as before, Personal inflation (for each month, what products bought again cost against their first purchase, weighted by what goes on them, with the biggest rises and falls) and the top products of the last twelve months. Price points load only when this view opens.
- Settled: the tab is «Статистика»; Prices go there; "the usual" is the average of the three months before; no sub-tabs beyond «Місяці | Ціни».
- After the step: picking a slice or row in the Overview shows a card under the ring (its sum and share, personal and shared, how many Expenses) with «Витрати категорії ›», which opens the same Category sheet as the Ledger's bars, over the Overview. In that sheet an Expense from a Receipt opens to its lines and «Відкрити Чек», as in the Ledger, instead of a bare «Чек →». Rows inside "ще …" can be picked too.
- Done ahead of the step: a product priced per different units (per kg with a Pack size, per piece without one) gets an "Ціна за кг | шт" switch, and "Усі покупки" lists every purchase in its own unit. Before, only the most common unit showed, so a purchase without a Pack size seemed missing.
- After the step: anything bought in pieces also has a price per piece (3 × 105 g for 8,10 zł is 2,70 zł/шт), so "за шт" shows packs too, not only purchases without a Pack size. The price chart labels days ("4 гру") when its purchases span about two months or less, joins each Store's purchases with a line (several on one day branch out from the day before and narrow back into the day after), and colours Stores from the theme's palette, like the ring. A Receipt line's quantity and Pack size can be fixed («змінити» under the line), by its owner and, on a shared line, by the other person too (the rules let them change only the name, quantity, Pack size and Comparable price; a deposit line only its name).
- Also fixed: Escape closes only the top sheet when one opens over another; small phones' smaller tab type now applies (it was overridden); Retro's window buttons stay on one line under a long card title.

### 20. Display currency ✓
- Not a separate converter: "Показувати суми в zł · € · $ · ₴" at the top of the "Валюти" sheet picks the Display currency, per device (`finance:display`). Every amount is shown in it (the Ledger, Categories, Receipts, Deposits, Debts, statistics, prices), all at today's NBP rate; the last rate known is kept on the device (`finance:display-rate:…`) for offline and first paint. Nothing stored changes.
- `formatMoney` converts; `formatMoneyWhole` rounds after converting; `formatPln` stays in złoty beside fields typed in złoty (Receipt review, products on an Expense, bank rows, the złoty an entered currency comes to). Charts scale in the Display currency's units, so their axes get round numbers in it.
- Under the totals of the Ledger, Debts and Statistics: "1 € = 4,24 zł · курс НБП від 11 гру" ("1 zł = 10,96 ₴" for a currency worth less than a złoty).
- The Display currency can always be typed in, and a new Expense or Income starts in it.
- Settled: one rate for everything (today's), not each Transaction's own day's, so months compare by spending, not by the rate.

Steps 21–36 came out of two brainstorms on 2026-12-11. The order is the user's, changed on 2026-12-25 and renumbered from 26 on: quick entry first; running low at home, the shared wish list and Deposit returns moved up; Category limits, savings goals, and shortcuts and automations last.

### 21. Month forecast ✓
- The pace already computed for «Темп витрат» projects the month's end: what is spent so far plus what the usual month spends on the days left (so rent paid on the 1st isn't counted again); with no usual month yet, the daily average so far.
- Shown from the 5th of the month: in «Темп витрат» as a dashed line in the month's colour to the month's end, "За прогнозом" for a day still ahead and "На кінець місяця ≈ …"; in the Overview under the month's totals, "таким темпом до кінця грудня ≈ 6 100 zł · звичайно 5 800 zł".

### 22. «Усе 50/50» on a Receipt ✓
- Above the lines in Receipt review, "Усі позиції: моя · спільна · 50/50 · на нього" sets every line to the same "Whose", the ones changed by hand too; any line can be changed back after. The choice all lines share shows as picked.
- A Deposit isn't split: it only follows to the Ledger, so 50/50 or "на нього" makes it shared.

### 23. Search ✓
- 🔍 in the Ledger's toolbar opens «Пошук»: across all months, the person's own Transactions and every Shared expense, by note, Store, product (Receipt lines and products on Expenses), Category, Tag and amount ("84" is 84,00–84,99, "84,50" exactly). Every word must match; Polish letters are found without their marks. The other person's private lines stay out, though the rules let both read them for price history.
- A found product counts on its own (the beer, not the whole Receipt), unless its Receipt's or Expense's whole Transaction is found too, so nothing counts twice.
- On top: spent in all, how many and the average, about how often, personal and shared, the usual Store, income apart. Then month by month, each with its sum and a bar against the biggest month. A tap opens the Expense or the Receipt over the search.

### 24. Export and import ✓
- «Експорт і імпорт» in the account menu. Export by period (this month, last month, this year, everything, or chosen days) to one Excel file with a sheet each for Transactions, products (Receipt lines and products on Expenses), Debts and Deposits, or one of them as CSV (";" and a decimal comma, as Excel opens it here). Only what the person can see: their own and the shared.
- Backup: everything visible, from every month, as one .json file. It isn't restored as a whole; its Transactions come back through import.
- Import: this app's own Excel, CSV or backup is read at once; another app's or a bank's table is read by Gemini, income included. Either way the bank import's review follows, now with income rows; what is recorded already is flagged, and rows the other person paid are left to them.
- Excel files are written and read without a library (a small ZIP writer and reader in `zip.ts`, `xlsx.ts`).

### 25. The month by AI ✓
- "Підсумки листопада ✨": a title for the month ("місяць кав і подарунків"), two or three sentences about it with the spent sum against the usual (and the share of income, or who paid what), then up to five cards, each a finding with its own small picture: what stood out against the usual (Categories, bars now and usual), the unusual Expense (against the usual one in its Category), a pattern (weekdays, weeks or one Store, as columns), what got dearer or cheaper on the Receipts (before → now), and one suggestion for the next month. Category limits (step 34) can join the suggestion later.
- The app works out the facts (`story.ts`); Gemini (free tier) only picks and words them and names which facts each card is about; a card pointing at anything unknown is dropped, and the pictures and sums come from the facts. Saved with its facts in `stories/{ledger}_{month}` (a personal one readable by its owner only, the shared one by both), made again only on «Написати наново».
- For each Ledger apart, personal and shared. In the Ledger, a card for any past month shown, and for last month in a new month's first week; in «Статистика», for the picked past month.

### 26. Quick entry: text and voice ✓
- A line at the top of the form that + opens: type or say "продукти 84 Biedronka навпіл" and the form fills in: amount, currency, Category, note, Whose, date ("вчора"), a tax's Tag, or income. What wasn't said stays as the form had it; what isn't clear stays empty to be picked. Nothing is saved until the person saves.
- Several at once ("кава 12, таксі 30") open the bank import's review list; ones without an amount are named and left out, ones like something recorded are flagged but stay ticked, and «Змінити текст» goes back.
- Gemini (free tier) reads the text, and the voice too: up to 30 seconds, recorded in the browser and turned into 16 kHz WAV (`voice.ts`), because the browser's own speech recognition is unreliable in a home-screen app on iPhone. The recording isn't kept.

### 27. Year in money ✓
- "Рік у грошах": a full-screen show of up to 15 slides: cover, the year in numbers, guess the first Category, the top ones, months, the dearest day, the biggest Expense, weekdays, days without Expenses, the favourite Store, the product of the year, what got dearer, Recurring payments, the two of you, and a "money character". A slide with too little behind it is left out, so a year just begun is short. The person's own Ledger or the shared one; no sharing as a picture.
- The way in is a card in «Статистика», always, for the picked month's year; and in the Ledger from 20 December to 15 January.
- The facts are worked out in `year.ts`, with no AI. `year/YearShow.tsx` is the show itself: a tap or swipe turns, holding pauses, it moves on by itself except where it waits for something to be done; with reduced motion nothing moves by itself. `year/kit.tsx` has what the themes share (sums that run up, a cover to wipe off, balls with weight, press and hold).
- Every theme tells the year its own way, with its own art, transitions and things to touch, loaded only when opened: Noir an old magazine behind a lace curtain, Classic a keepsake album, Retro a computer of 2006, Matrix a break-in, Plum Glass chrome and glass, Sand & Dusk one day from dawn to the stars. A new theme needs one more folder in `year/` and a line in `YearEntry.tsx`.
- The pictures are the user's, cut out and made small; the originals stay in `design/year/`, which git ignores. Retro's digits are Press Start 2P (OFL), as Pixelify Sans's are easy to take for one another.

### 28. Running low at home ✓
- «Мабуть, закінчується» under the Shopping list: products bought on at least three different days, once their usual time between purchases (the median) has passed: "Молоко: раз на тиждень, востаннє 9 днів тому". + puts one on the list; «ще є» hides it for half its usual time, on this device. The most overdue first, five before "ще …".
- Worked out in `restock.ts` from the same history as prices: Receipt lines and products on Expenses, one's own, shared, and the other person's private purchases of the same products (only as "last bought", never whose). Left out: what is on the list already, bought or not, under a longer or shorter name too, and what hasn't been bought for three times its usual time and a week, as likely given up.

### 29. Shared wish list
- Things to buy later ("пилосос ~800 zł"), each with a rough price, who wants it and how much is put aside; the price can be followed from Receipts when it is bought in a Store you scan; "купили" turns it into an Expense.
- To settle first: whether putting money aside here is the same as a savings goal (step 35), and whether the list is shared only.

### 30. Deposit returns on a later Receipt
- When a scanned Receipt has "Zwrot kaucji", offer to mark open Deposits as returned for that amount, instead of by hand.
- To settle first: how to match the amount to Deposits (oldest first, or picked), and what to do when it doesn't add up.

### 31. Recurring payments and reminders
- The Recurring payments found in statistics get their own list: each one's yearly cost ("Spotify 360 zł/рік"), when the next is due, and whether this month's has come; one can be confirmed or dismissed.
- Reminders: "завтра Оренда", "3 Кауції чекають повернення", "ти ще не вносила витрати 3 дні". Push notifications through Firebase Cloud Messaging (free); with no Cloud Functions on the Spark plan, a scheduled GitHub Actions workflow can send them. On iPhone this works only for the app added to the home screen.
- To settle first: which reminders, at what time, and whether in-app reminders (a card in the Ledger) are enough to start with.

### 32. Trips and events
- A tag on Transactions across Categories ("Відень, грудень 2026"): what the trip cost in all, on what, per day, in which currencies, and who owes whom for it alone. Tagging can follow dates: everything between the trip's first and last day, offered for review.
- To settle first: whether a trip is shared only or personal too, and whether its Debts are settled apart from the rest.

### 33. Challenges and achievements
- Challenges taken on together or alone ("тиждень без доставки", "місяць у межах лімітів", "кафе не більше 3 разів"), followed from Transactions, and stickers for what was reached, drawn per theme.
- To settle first: which challenges, who sees whose, and whether there are streaks.

### 34. Category limits
- A monthly limit per Category ("Кафе 400 zł"), shown in the Ledger's bars and the Overview: how much is left, amber from 80%, red past it; with the month forecast (step 21), whether it will be passed at this pace.
- To settle first: limits per person and for the shared Ledger, whether they carry over, and whether there is a limit for the month as a whole.

### 35. Savings goals
- A goal ("Відпустка: 8 000 zł до червня"), personal or shared: money put towards it, who put how much, and when it will be reached at this pace.
- To settle first: whether money put aside is a Transaction (and leaves the month's balance) or only a mark, and whether a goal can be spent from.

### 36. Shortcuts and automations
- A link opens the Expense form filled in (amount, note, Category, Whose), and Apple's Shortcuts call it. The phones are two iPhones and an iPad, where a web app has no long-press shortcuts on its icon.
- Ideas to choose from: "+ Витрата", "Скан Чека" or "Швидкий запис" as a home-screen button, a widget, the Action button or by Siri; the form opened after an Apple Pay payment with its amount and shop; a reminder on some day of the month.
- Leaning towards: the link only fills the form and never saves by itself; the Category comes from the last Expense at the same Store.
- Known limits, from reports rather than Apple's docs: the payment trigger can time out or pass an empty amount, and also fires for a declined payment; a link opens Safari (with its own sign-in) rather than the home-screen app, unless the undocumented `webapp://` prefix works.
- To settle first: which shortcuts would be useful; put last because that isn't clear yet.

### Themes ✓
- Taken out of order, after step 16. The classic design gets themes: the same layout with other colours, type and decoration. Classic (as before), Retro and Matrix, after pack-list's designs. Each person picks one in the account menu; it is remembered per device (`finance:theme` in localStorage).
- Every colour in the classic CSS is a token in `theme.css` (surfaces, plus and minus, each person's and the shared colour, warnings); cards, card titles and accent fills read element tokens (`--card-bg`, `--title-*`, `--accent-fill`). A theme is a file in `src/designs/classic/themes/` overriding them on `.classic[data-theme='…']`. Matrix adds falling glyphs, a grid and scanlines behind the page.
- Decoration from pack-list: Retro's page header and cards as windows (title bar with a ♡ box and window buttons), the month's totals and the Debts balance as the player's LCD screen, an LED, twinkling sparkles and a footer line; Matrix's command-line title with a blinking caret, "+" on frame corners, prompts before titles, segmented bars, the rotating ASCII globe in the month's totals, a vignette and flicker. Markup-level decoration lives in `ThemeChrome.tsx` (by theme context); everything else is CSS on `data-decor` hooks (`header`, `screen`, `art`).
- Classic gets pack-list classic's decoration too: a ✧ before card titles with a line under them, ":˚✧₊" after the page title, the bow on the month's totals, a footer line. The section tabs, the Мій / Спільний switch (`data-decor="tabs"` / `"switch"`) and the loading card (`"loader"`) are drawn per theme: filled pills, glossy retro buttons, a terminal menu. Retro's LCD gets a running ticker.
- The account menu has "Тема: …", which opens a sheet with one button per theme, each drawn in its own theme's look.
- Noir, the first theme from Claude Design: paper, ink, halftone, a wine accent, Playfair Display and PT Serif, lace and ribbons. The design's own CSS is kept as a reference in `design/noir-journal.css`; the theme itself is `themes/noir.css` on the same tokens, with its decoration drawn by `NoirDecor` from `themes/noir/`: ink illustrations given by the user (an ornate lily, watercolour tiger lilies, a flourish with script, swans, cherries, stars, the orb; white turned transparent, WebP) and small symbols from Claude Design's `sprite.svg`. The cherries, inverted, sit on the dark panel of the month's totals. Themes can square pills, fields and sheets (`--pill`, `--field-radius`, `--sheet-radius`).
- The floating buttons (+, Receipt scan, bank import; `data-decor="fab"`, `data-fab`) and the account button (`data-decor="account"`) are drawn per theme too, with icons from `FabIcon` / `AccountMark`: Classic's soft line icons on rimmed stickers, Retro's pixel icons on glossy keys, Matrix's `[$]` `[◎]` `[+]` and `[♡]` on neon squares, Noir's engraved icons on paper squares with hard shadows, its + a wine stamp and its heart an engraved one. Noir's title is in Great Vibes, like its closing line; Classic's page has the + button's pink radial gradient, softer.
- Plum Glass («Сливове скло»), the second from Claude Design: dark frosted glass with soft pink and violet glows (her Ledger pink, his violet, the shared one pale grey), Onest and JetBrains Mono. The reference is kept in `design/plum-glass.css`; the theme is `themes/plum.css` on the same tokens. The glows are layers of `--page-bg` (violet on top on his device), card titles get a glowing dot (`--title-before-shadow`), the month's totals a glow from below and an arc, sheets a grabber and a light from the top in their Ledger's colour.
- Sand & Dusk («Пісок і сутінки»), the third from Claude Design: a landscape photo behind a light veil, one of six in `themes/backgrounds/` (WebP, at most 1920 px) picked at random each time the app opens, with warm glows breathing over it (`SandDecor`); cards of frosted cream glass (`--card-blur`), sheets nearly solid cream, Onest and IBM Plex Mono, lowercase titles after a dot in the Ledger's colour. Her Ledger dusty rose, his sage, the shared one mocha; section tabs a dark glass strip, the month's totals with three dots on a tab above. `--bg` stays solid so charts can cut gaps and mix shades with it. The reference is `design/sand-dusk.css`.
- Sheets open through `Backdrop` into a layer at the end of the themed page (`#sheet-layer`, a React portal), never inside a card or another sheet: a frosted (`backdrop-filter`) element would otherwise hold a sheet opened inside it to its own box.
- More themes will come from designs made in Claude Design: each is one more CSS file and an entry in `themes.ts`.

## Later

- Other designs
- Another brainstorm for new ideas, when steps 21–36 are done or as they go
