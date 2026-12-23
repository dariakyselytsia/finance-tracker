# Finance tracker

Money tracking for two people: each has a personal Ledger, and there is a shared one. Every amount is kept and added up in Polish złoty (PLN); an Expense or Income can be entered in another currency and is kept in złoty too, and everything can be shown in another one.

The UI is in Ukrainian, so each term also gives its UI label in parentheses.

## Ledgers

**Ledger** (Журнал):
A record of Transactions. There are three: hers (`her`), his (`his`) and shared (`shared`). A personal Ledger is visible only to its owner. The shared Ledger is visible to both and holds only Shared expenses.
_Avoid_: list, wallet, account

**Shared expense** (Спільна витрата):
An Expense in a personal Ledger that is marked as shared. It exists once, also appears in the shared Ledger, and counts in the statistics of both Ledgers. Income is never shared.
_Avoid_: shared transaction, copy, duplicate

**Split** (Поділ):
How a Shared expense is divided between the two people: not at all (shared, nobody owes), in half (50/50), or all on the other person. A split creates a linked Debt from the other person to the Payer. A personal expense is never split.
_Avoid_: share, settlement

**Transaction** (Транзакція):
One record of money in PLN: an Expense or an Income, assigned to exactly one Category. One entered in another currency also keeps that amount and the rate it was converted at.
_Avoid_: operation, entry, record

**Expense** (Витрата):
A Transaction that decreases money.
_Avoid_: purchase, charge

**Income** (Дохід):
A Transaction that increases money, such as a salary or a refund.
_Avoid_: receipt (that is a Receipt), inflow

**Payer** (Платник):
The person (`her` or `his`) who paid for a Shared expense. Always the owner of the personal Ledger the Expense lives in.
_Avoid_: author, owner

**Category** (Категорія):
A group that Transactions are totalled by, such as "Groceries" or "Transport". Each Ledger has its own set of Categories, and each Category is either an expense or an income Category. Both people can see the names of all Categories, including those in personal Ledgers. A Category that has Transactions is archived instead of deleted: it can't be picked for new Transactions, but history keeps it.
_Avoid_: tag (that is a Tag, inside a Deduction Category), type

**Other** (Інше):
A special Category that every Ledger has and that can never be archived or deleted. Receipt lines that match no other Category go here.
_Avoid_: uncategorized, unsorted

**Deduction** (З доходу):
An Expense in a personal Category marked "з доходу", such as taxes or ZUS: money taken from income rather than spent. Deductions stay out of expenses, the ring and the Categories' bars, and make income net: «Доходи» shows what is left, with the gross amount and each Deduction under it. The difference stays the same.
_Avoid_: tax expense

**Tag** (Вид):
What kind of Deduction an Expense is, such as ZUS, Składka zdrowotna or PIT: free text, offered again once used. Shown as a coloured pill in the Ledger, and summed separately under income.
_Avoid_: label, subcategory

**Category limit** (Ліміт категорії):
The amount planned to be spent in one Category in a calendar month. Planned, not built yet.
_Avoid_: budget (use only for the set of all limits)

**Currency** (Валюта):
What an amount was entered in, when not złoty: euro, dollar or hryvnia, turned on per device in "Валюти", or any NBP currency read from the bank. It is converted at the NBP average rate for the Transaction's day (or the last one before it), which can be corrected to what the bank really took; that rate is stored, so totals never shift. Receipts, Deposits and Debts are always in złoty.

**Display currency** (Показувати суми в):
What every amount on screen is shown in, picked per device in "Валюти": złoty (as kept), or euro, dollar or hryvnia, all at one rate, today's NBP average (the last one known when offline). Only how amounts look: nothing is stored or added up in it, so past months shift a little with the rate. Fields typed in złoty (a Receipt's lines, a Debt, bank rows) keep złoty beside them. A new Expense or Income starts in it.

## Receipts

**Receipt** (Чек):
A scanned till receipt with a Store, a date and a total: the final amount paid, Deposits included. It produces one Expense per "Ledger + Category" pair of its lines. It belongs to the person who scanned it. The other person sees the Store, date, total and the lines of Shared expenses, but not the personal lines.
_Avoid_: invoice, bill

**Store** (Магазин):
The chain where the purchase was made, with a normalized name such as "Biedronka" or "Lidl", without the address or branch number.
_Avoid_: shop location, seller

**Receipt line** (Позиція чека):
One line of a Receipt: the name as printed, quantity, unit price, total and Category. The total is always final, after all discounts. The model has no separate discounts. A deposit line becomes a Deposit, not part of an Expense.
_Avoid_: product, item (a Product is the generalized concept)

**Product** (Продукт):
Something bought, by its Generic name, with quantity, Pack size and price. Every Receipt line is one; an Expense entered by hand or from the bank can have Products too, so price history works without a Receipt. A Product on an Expense keeps its Store and date.
_Avoid_: item

**Generic name** (Загальна назва):
A product name without the brand, in Ukrainian and Polish, such as «молоко» / «mleko». Receipt lines from different Receipts are compared by it.
_Avoid_: brand, printed name

**Pack size** (Фасування):
How much product one unit of purchase holds, with a unit: pcs, g, kg, ml or l. For example 1 l or 500 g.
_Avoid_: weight, volume

**Comparable price** (Порівняльна ціна):
The price of a Receipt line brought to 1 kg, 1 l or 1 pc, so different Pack sizes and Receipts can be compared.
_Avoid_: unit price (that is the price printed on the Receipt)

**Deposit** (Кауція):
Money paid on a Receipt for returnable packaging (Polish "kaucja", "opakowanie zwrotne"), held until the packaging is returned. It is either awaiting return or returned. One Deposit per Receipt and Ledger. It is not an Expense and doesn't affect statistics. A shared Deposit can be marked returned by either person.
_Avoid_: expense, bottle tax, «тара»

**Bank import** (Імпорт з банку):
Expenses read by Gemini from screenshots or a PDF statement of a banking app: only money going out, each reviewed before saving. A payment with the same amount as a Receipt or Expense of the same person within a day is flagged as likely recorded already and starts unticked.
_Avoid_: sync, bank connection (nothing connects to the bank)

## Between us

**Debt** (Борг):
An amount one of the two owes the other, with a note and a date. It is open, repaid or written off. It is recorded by hand, or comes from a Split: then it is linked to its Expense or Receipt (one Debt per Receipt), follows their changes while open, and is final once repaid. A manual Debt doesn't affect statistics. A linked Debt does once repaid: the Overview counts it as income for the creditor and as an expense for the debtor, in the month it was repaid. No Transaction is written for it.
_Avoid_: loan, a "Debts" Category

**Write-off** (Списання):
Cancelling linked Debts that the two owe each other, instead of paying them: as much as both owe is written off on both sides, oldest Debts first, so one Debt may be written off in part and stay open for the rest. Either person can do it. Expenses don't change, and a written-off amount never counts in the Overview. A Debt written off in full or in part no longer follows its Expense or Receipt. Manual Debts are never written off.
_Avoid_: settle, cancel, repaid (a written-off Debt was not paid)

## Statistics

**Overview** (Огляд):
One month of one Ledger, the one the Ledger shows: its totals (or, in the shared Ledger, who paid how much), its expenses by Category as a ring, and each Category against the usual month. Expenses count as paid: a 50/50 Expense counts in full for the Payer, and evens out when its Debt is repaid. A personal and a shared Category of the same name read as one, the shared part in a lighter shade of its colour.
_Avoid_: dashboard, report, "my share"

**Usual month** (Звичне):
The average of the three months before (fewer at the start of the history), what a month is compared with.
_Avoid_: budget, norm, plan

**Statistics** (Статистика):
The section tab for a Ledger across months (twelve at most, paged back to its first Transaction): expenses and income, month to month, Categories by month, the pace of spending, a calendar, weekdays, the year's ring and Recurring payments; for the shared Ledger also each person's Contribution and Debts over time. Its second view holds prices: Price history, Personal inflation and the top products. Nothing in it is recorded: everything comes from Transactions, Receipts and Debts.
_Avoid_: reports, analytics

**Recurring payment** (Регулярний платіж):
An Expense that comes back about once a month for about the same amount, with the same Category and note, found from the Transactions (never marked by hand). Expenses from Receipts are shopping and never count.
_Avoid_: subscription (only some are), bill

**Contribution** (Внесок у спільне):
What one person put into the shared Ledger in a month: the Shared expenses they paid, plus linked Debts they repaid or had written off, minus those repaid to them.
_Avoid_: share, balance

**Personal inflation** (Особиста інфляція):
How much more the products you buy again cost than at their first purchase, weighted by what goes on each.
_Avoid_: CPI, inflation rate

**Price history** (Історія цін):
The Comparable prices of one product (by Generic name) over time, from every Product of the person's own and shared ones, plus the other person's private purchases of a product the person or the shared Ledger also bought (Receipt lines and Products on Expenses), with the Store of each purchase and which Store is cheapest now.
_Avoid_: price tracking

## Shopping

**Shopping list** (Список покупок):
A single list, shared by both, of things to buy. A separate feature, not connected to Ledgers.
_Avoid_: "list" without qualification
