# Product

<!-- impeccable:product-schema 1 -->

<!-- Written 10-12-2026 for the v10 UI redesign from the project brief, the user's decisions of 10-12, HCG's pinned decisions, the screen inventory (hcg-work/v8-followups/inventory.json) and the code. This was a delegated run with no interview: every fact below comes from those sources. Facts marked (to confirm) were inferred and are not yet confirmed by the user. Copied to the UI repo root in v10 slice 1. -->

## Platform

web

## Users

- **HCG Hospitals' pharmacy and procurement leadership.** They review each hospital's formulary compliance, money missed and revenue every month, compare hospitals, and drill into the doctor, item, brand or payer behind a figure. They work on desktop or laptop screens (often 1366×768 or 1440×900) in a lit office, and export tables to Excel and email.
- **HCG's Managing Director.** Reads the overviews: one desktop screen per question, sometimes on a phone between meetings. Needs the answer and whether to trust it at a glance.
- **The HCG data team and the vendor's engineers** (secondary). They publish monthly data and need failures to name what went wrong without exposing it to leadership.
- **Admins** approve new accounts.

## Product Purpose

A pharmacy analytics app for HCG Hospitals, a multi-hospital oncology network. It turns HCG's monthly sales, purchase (GRN), stock and master data into:
- the **Compliance Dashboard**: Formulary Compliance, Spend Analysis (money missed on scheme, cash & TPA and out-of-formulary purchases, prices, generic vs branded, duplicate molecules) and IP & OP Revenue (revenue and margin by item and molecule), sharing one set of 7 filters, drawers and tables;
- **Home**: one screen of KPI cards, one per top-level screen in its own colour, each with its headline figure and links to its views, and a "Find a screen" search over all 64 screens (63 for a member);
- **Other analytics**: Executive overview, Inventory (13 KPI pages), Procurement (9), Consumption & Revenue (5 plus Revenue history), Forecasting (3), Data exports, Admin;
- the **AI Analyst**: a chat that answers questions about the same data in words, figures, charts and tables, with the figures checked against the dashboards' calculations.

Success: leadership finds the hospital, month and figure that needs action in seconds, trusts it, can see how it was computed, and can export or share it.

## Positioning

Its figures are HCG's own method, matched to HCG's reports (for example out-of-formulary spend computed on purchases the way HCG computes it), on HCG's own masters (formulary, MNC and immunotherapy list, brand rules), and the AI Analyst answers from the same calculations and says when a figure was checked.

## Operating Context

- Monthly rhythm: HCG drops new data; the data team runs the ETL; leadership reviews the month across hospitals.
- Filters HCG uses daily: year, month, region, unit (hospital), patients (IP/OP), material, payer, payer group, status, MNC, item, manufacturer, generic, plus brand on Spend.
- Value ↔ Quantity basis on Executive, Formulary, Revenue and Spend.
- Outputs leave the app as CSV/Excel downloads, copied tables, PDFs of AI conversations and shared links with filters in the URL.

## Capabilities and Constraints

- **Front end:** Next.js 15 static export (`output: "export"`) on Azure Static Web Apps, built on GitHub Actions; Tailwind v4; MUI + material-react-table for server-paged tables; the ledger SVG chart kit on the dashboards; Plotly in AI answers; ApexCharts on some legacy pages.
- **Back end:** FastAPI (hcg-analytics-api). The AI chat streams events: `step`, `answer_delta`/`answer_reset`, `answer` (text, `verified`, follow-up `options`, `scope`), `chart` (a Plotly figure), `table` (title, columns with `kind`, up to 50 rows, a "Showing top 50 of N" note), `sql` (purpose, SQL, row count), `clarify`, `followups`, `error` (with a reference), `visuals_done`, `done` (app/ai/orchestrator.py).
- Light theme only (the app forces light).
- Simulated data exists on five KPIs (holding cost, vendor SLA, reorder accuracy, return rate, seasonal forecast) and must always be labelled as such.
- Some real figures are proxies (MRP margin, order completion) and must say so.
- Heavy commands on the shared machine run under `flock ~/Documents/HCG/hcg-work/.heavy.lock`.

## Brand Commitments

- Client name first: "HCG Hospitals · Compliance Dashboard" (browser titles already do this).
- **Pure white and one colour, sharper (the user's decision of 15-12-2026):** "this page feels generic … the yellow and blue theme is not good, make it pure white and any another color … everything is looking too smooth, make them sharper"; then "sharp i meant not square": corners a little round (cards 10px, controls 6px, marks 4px), never square and never soft. Every surface is white (page, menu, header, cards, drawers, sign-in), the greys are neutral, and the one colour is **HCG magenta**, the pink of the G in HCG's own logo (#E6457F); the user left the accent to us ("choose which is best for KPIs related to medical drugs"): magenta cannot be mistaken for a status colour (green good, coral bad, amber watch), blue was ruled out, and it is HCG's own. The primary button is charcoal so the magenta stays rare (active menu item, active tab, narrowed filters, links, focus, the AI launcher) and it never marks data. Coral means bad and nothing else. Sharper: 1px hairlines instead of soft shadows, no gradients, glows or blur, semibold at most. The chart pastels stay ("page only").
- *Superseded on 15-12-2026:* the warm "stock-value" look HCG chose on 31-10-2026 (cream, charcoal and coral, rounded warm cards) and HCG's dark-blue left menu asked for on 01-12-2026 (as in HCG's SCM Report Repository). The plain words, the layout and every figure of those screens stay.
- A multi-colour chart palette, validated for colour blindness, with one job per hue; since 14-12-2026 calm pastel families ("more pastel colours … colourful but minimal and neater"), each with an edge that carries its meaning and ink for every word on it.
- Screens uncluttered (14-12-2026, "the screens are little clustered"): more air, each fact said once, the 12px floor kept.
- The % line rides on the bar tops; compliance bars run 0–100; "Total" is shown before OOF.
- A brand filter on Spend, not an Attis tab.
- Overviews are one desktop screen of charts ("graphs, not cards of numbers", HCG, Oct-2026).
- AI answers: tables code-first and shareable; the chat pattern of ChatGPT/Claude (question bubble right, answer as prose, one composer box, centred start screen), approved in v6.
- The user's 10-12 decisions (the look itself replaced on 15-12, above): keep HCG's look and unify it on every screen; better fonts and palette within that identity; AI focus on answer readability; improve the UI wherever it can be better.
- Logo: the HCG wordmark in the header bar, a link to Home (asked for on 14-12-2026, "the head bar is blank, fill it with hcg logo"): `public/images/logo/hcg-wordmark.svg`, the logo's marks without the tagline. The full logo with its tagline, `public/images/logo/hcg-logo.svg`, stays on the sign-in, sign-up and 404 cards.
- Home leads to every available screen (14-12-2026, "make it redirected to all the available screens"), on one screen of colourful KPI cards that does not scroll (15-12-2026, "the home screen is less colourful and make it unscrollable, more like KPI cards").
- Vendor credit ("Bidezy", also spelt "BidEasy" on sign-in): whether and where it appears is **undecided** (to confirm with the user).

## Evidence on Hand

- Real HCG data in the API's master data folder (not to be copied into the UI or shown in mocks).
- The screen inventory: `/home/myarch/Documents/HCG/hcg-work/v8-followups/inventory.json` (every screen, card, KPI, filter and drill-down) and its Excel.
- The v10 audits: `/home/myarch/Documents/HCG/hcg-work/v10-ui-redesign/audit/{foundations,dashboards,other-pages,chat}.md`.
- No testimonials, benchmarks or published case studies exist; none may be invented.

## Product Principles

1. **HCG's numbers, HCG's words.** Every figure follows HCG's method and is labelled in HCG's terms; nothing technical (column names, commands) reaches a reader.
2. **Answer first, detail one click away.** An overview answers on one screen; the drawer, the table and the AI's Sources hold the how.
3. **Trust is stated.** Source, period, "estimated", "simulated", "proxy" and "figures checked" are always visible next to the figure they qualify.
4. **One product.** Every screen shares one frame, one filter row, one table, one drawer and one palette.
5. **Shareable as it stands.** Filters live in the URL; tables copy and export as real numbers.

## Accessibility & Inclusion

- WCAG 2.2 AA: text contrast 4.5:1 (3:1 large text and UI marks), keyboard reach for every drill-down, visible focus, labelled inputs, targets of at least 24px (32px preferred on touch).
- Status never by colour alone; charts readable for colour-blind readers (validated palette plus labels or hatching).
- Respect `prefers-reduced-motion`; no motion that loops.
- Data safety: never show patient names, UHIDs, bill/invoice/GR/PO numbers or doctor names in mocks, previews, screenshots or documentation; mocked data is invented and aggregate-like.
