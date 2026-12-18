# SmartCart RiskDesk

**SmartCart RiskDesk** is a lightweight, zero-backend Transaction Risk Monitoring dashboard built for the SmartCart Technologies operations and review team. It evaluates INR payment records using transparent, deterministic scoring rules, prioritizes high-risk records for manual review, and isolates malformed or duplicate rows so operational summaries stay accurate.

---

## Problem

E-commerce operations teams need to triage unusual orders quickly without opaque black-box models or paid infrastructure:
- High-value purchases, repeated failed login attempts, and unrecognized devices increase account and fulfillment risk regardless of payment outcome (`SUCCESS`, `FAILED`, or `PENDING`).
- Even a `SUCCESS` payment can carry high operational risk (for example, `TX105`).
- Malformed CSV imports and duplicate transaction IDs must be quarantined so KPI totals are never corrupted.

---

## Approach

SmartCart RiskDesk is built on a **100% free, zero-build static web stack** (HTML5, CSS3, and native ES modules) using relative paths so it deploys directly on GitHub Pages or any static server:
- **Pure Testable Core**: `scoring.js`, `validation.js`, and `report.js` contain zero DOM references, allowing identical logic to execute in the browser and in Node.js CLI tests.
- **Offline-Resilient UI**: Charts and icons are rendered as crisp inline SVGs, and Google Fonts (`Inter`, `JetBrains Mono`) gracefully fall back to system sans/monospace fonts when offline.
- **Warm Retail-Tech Visual System**: Warm Paper (`#FAF7F2`), Ink Graphite (`#1A1714`), white cards (`1px #E8E2D9`), Saffron Orange (`#E8590C`), and semantic tinted badges for `LOW`, `MEDIUM`, and `HIGH` risk—with dark mode preserving the orange accent.

---

## Scoring Table

Every valid, unique transaction receives a score from **0 to 5**. Payment status (`SUCCESS`, `FAILED`, `PENDING`) **never** alters the score.

| Rule / Signal | Condition | Points |
| :--- | :--- | :---: |
| High amount | `amount >= 10000` (INR) | `+2` |
| Failed logins | `failed_logins >= 3` | `+2` |
| New device | `device == "NEW"` | `+1` |

| Score | Risk Level | Suggested Operational Action |
| :---: | :--- | :--- |
| `0 – 1` | **LOW** | No action required — standard processing |
| `2 – 3` | **MEDIUM** | Monitor transaction / light verification (e.g. OTP or 3DS check) |
| `4 – 5` | **HIGH** | Manual review required — request additional verification |

---

## Features

- **Instant Sample Preload & Reset**: Opens directly into populated KPIs, Business Summary, charts, and Review Queue, with **Load Sample Data** and **Clear / Reset** controls.
- **CSV Batch Import & Single Entry**: Drag-and-drop or paste CSV rows (replace or append mode), load `data/bad-sample.csv` to demo validation, or add a single transaction via form.
- **Transactions Table**: Formatted Indian Rupee amounts (`₹15,000`), score (`n/5`), tinted risk badges, score-reason chips (`High amount`, `Failed logins`, `New device`), column sorting, and Risk/Status filters.
- **High-Risk Review Queue**: Only `HIGH` (4–5) records, sorted by score descending then transaction ID ascending.
- **Global Search**: Press `/` to focus search; case-insensitive, trimmed lookup (`tx103`, ` TX103 `, `TX103` → `Score 3/5, MEDIUM`; `TX999` → `No transaction found for TX999`).
- **Detail Drawer & CSV Exports**: Click any row (press `Esc` to close) for a rule-by-rule breakdown and suggested action; export either the Review Queue or Full Report as CSV.
- **Dark Mode**: Persistent light/dark toggle keeping `#E8590C` accents and WCAG AA contrast.

---

## Expected Sample Output

Preloaded dataset (`data/sample.csv`):

| Transaction ID | Amount (INR) | Payment Status | Failed Logins | Device | Score | Risk Level | Score Reasons |
| :--- | :---: | :--- | :---: | :--- | :---: | :--- | :--- |
| `TX101` | ₹2,500 | `SUCCESS` | 0 | `KNOWN` | `0/5` | `LOW` | No risk signals |
| `TX102` | ₹15,000 | `FAILED` | 4 | `NEW` | `5/5` | `HIGH` | High amount · Failed logins · New device |
| `TX103` | ₹12,000 | `SUCCESS` | 0 | `NEW` | `3/5` | `MEDIUM` | High amount · New device |
| `TX104` | ₹800 | `FAILED` | 3 | `KNOWN` | `2/5` | `MEDIUM` | Failed logins |
| `TX105` | ₹10,000 | `SUCCESS` | 3 | `KNOWN` | `4/5` | `HIGH` | High amount · Failed logins |
| `TX106` | ₹500 | `PENDING` | 0 | `NEW` | `1/5` | `LOW` | New device |
| `TX107` | ₹7,500 | `SUCCESS` | 1 | `KNOWN` | `0/5` | `LOW` | No risk signals |
| `TX108` | ₹20,000 | `FAILED` | 3 | `KNOWN` | `4/5` | `HIGH` | High amount · Failed logins |

### Business Summary

- **Valid Transactions**: `8` (`4` Successful · `3` Failed · `1` Pending)
- **Successful Payment Value**: `₹32,000`
- **Success Rate**: `50%`
- **Risk Distribution**: `Low 3 | Medium 2 | High 3`
- **Highest-Value Transaction**: `TX108` (`₹20,000`)
- **High-Risk Review Queue Order**: `TX102 (5)`, `TX105 (4)`, `TX108 (4)`

---

## How to Run

> **Note on `file://`:** Modern browsers block native ES module imports (`<script type="module">`) when opening `index.html` directly over `file://`. Run a lightweight local HTTP server or open the GitHub Pages deployment:

```bash
# Option 1: Node static server
npx serve .

# Option 2: Python built-in server
python3 -m http.server 8080
```

Then open `http://localhost:3000` (or `http://localhost:8080`) in your browser.

---

## Live Demo

- **Repository**: https://github.com/SANJIVANEE2903/E-commerce-Transaction-Risk-Monitoring-System
- **GitHub Pages (Live Demo)**: https://sanjivanee2903.github.io/E-commerce-Transaction-Risk-Monitoring-System/

To enable GitHub Pages: open **Settings → Pages** in the repository, set **Source** to **Deploy from a branch**, select **`main`** and **`/ (root)`**, and click **Save**.

---

## Screenshots

| View | Preview |
| :--- | :--- |
| Overview & Business Summary | ![Overview](docs/screenshots/overview.png) |
| Transactions Table | ![Transactions](docs/screenshots/transactions.png) |
| High-Risk Review Queue | ![Review Queue](docs/screenshots/review-queue.png) |
| Rejected Records (`bad-sample.csv`) | ![Rejected Records](docs/screenshots/rejected-records.png) |
| Search Match (`TX103`) | ![Search TX103](docs/screenshots/search-tx103.png) |
| Search Empty State (`TX999`) | ![Search TX999](docs/screenshots/search-tx999.png) |
| Dark Mode | ![Dark Mode](docs/screenshots/dark-mode.png) |

---

## Tests

### Node.js CLI
```bash
node tests/run-tests.mjs
```

### Browser Test Runner
Start a local HTTP server and visit `/tests/tests.html` to view the pass/fail summary in the browser.

---

## Validation Rules

- **Amounts**: Strips commas, `₹`, and spaces (e.g., `"10,000"` and `"₹10000"` parse to `10000`); rejects empty, negative (`-500`), or non-numeric (`"abc"`) amounts.
- **Status & Device**: Accepts values case-insensitively (`"success"`, `"new"`) and normalizes to uppercase; rejects unknown values (`"UNKNOWN"`, `"HOLD"`).
- **Failed Logins**: Must be a non-negative integer; rejects negative (`-1`), fractional (`2.5`), empty, or non-numeric values.
- **Duplicate IDs**: Matched case-insensitively and trimmed (`" tx101 "` duplicates `"TX101"`). Keeps the **first valid occurrence** and rejects later occurrences with reason `"Duplicate ID"`.
- **Malformed / Empty CSVs**: Empty files, header-only CSVs, missing columns, and wrong headers display friendly messages without crashing or producing `NaN`/`Infinity`, and preserve existing valid summaries.
- **Validation Demo**: Loading `data/bad-sample.csv` yields **8 valid** and **6 rejected** rows while keeping the valid summary unchanged.

---

## Design Decisions

- **No External Chart/CSS Frameworks**: Custom CSS variables and inline SVG charts eliminate CDN breakage offline and prevent generic blue UI defaults.
- **Zero-Blue Policy**: Focus rings, selection highlights, checkboxes/radios (`accent-color`), buttons, and charts strictly use saffron-orange (`#E8590C`), graphite (`#1A1714`), and semantic risk colors.
- **Auditability Over Automation**: Every row links to a slide-over drawer showing exact rule contributions (`+2`, `+2`, `+1`) so reviewers understand *why* a score was assigned.

---

## Limitations

- **HIGH means review, not confirmed fraud**: Scores indicate elevated operational signals requiring human verification; they do not represent confirmed fraudulent intent.
- **Synthetic Data & Client-Side Scope**: All bundled records (`sample.csv`, `bad-sample.csv`) are synthetic INR examples, and state lives in browser memory for the active session (no server database).

---

## Folder Structure

```text
/
├── index.html                  # Application shell and semantic landmarks
├── css/
│   └── styles.css              # Design tokens, responsive grid, dark mode
├── js/
│   ├── scoring.js              # Pure risk scoring engine & INR formatter
│   ├── validation.js           # CSV parser, field validation & deduplication
│   ├── report.js               # KPIs, review queue, search, sort & CSV export
│   ├── ui.js                   # Escaped DOM renderers & inline SVG charts
│   └── app.js                  # State management, events & keyboard shortcuts
├── data/
│   ├── sample.csv              # 8 valid synthetic INR transactions
│   └── bad-sample.csv          # 8 valid + 6 invalid/duplicate demo rows
├── tests/
│   ├── run-tests.mjs           # Zero-dependency Node CLI test suite
│   └── tests.html              # Browser ES module test runner
├── docs/
│   └── screenshots/            # Screenshot drop-in directory
└── README.md                   # Project documentation
```
