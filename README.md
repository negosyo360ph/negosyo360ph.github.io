# Negosyo360

**Your business. Your numbers. Your growth.**
An all-in-one business app for Philippine small businesses (sari-sari stores, retail shops, food businesses, online sellers, resellers, freelancers) by Jessie Cajandab.

## The ₱0 rule
If it requires payment to develop, operate, or use, it is not included. No cloud database, no sync server,
no paid APIs, no SMS, no payment gateway, no subscriptions, no paid domain or hosting. Everything runs on the
device; the owner keeps their own backup files.

## What's in this repo

| Path | What it is |
|---|---|
| `web/` | Source of the app: React + TypeScript + Vite, Tailwind CSS, Lucide icons, Recharts, Dexie.js (IndexedDB), jsPDF + jspdf-autotable (PDF), write-excel-file (Excel) — all MIT-licensed |
| `docs/app/` | The built app served by GitHub Pages at `/app/`, installable as a PWA and packaged into the APK |
| `docs/classic/` | The previous pilot app (Phase 1–2), kept so existing pilot data can still be opened and backed up |
| `docs/index.html` | Landing page with the APK download |
| `app/` | Android WebView shell that packages `docs/app` as an APK (save text/PDF/Excel to Downloads, A4 report printing, receipt printing, share sheet, back button, camera) |
| `.github/workflows/build-apk.yml` | Builds `Negosyo360.apk` on every push to `main` and publishes it as a GitHub Release |

## Update the live app
```
cd web
npm install
npm run build
rm -rf ../docs/app && cp -r dist ../docs/app
```
Commit and push to `main`: GitHub Pages updates `/app/` and the workflow builds a new APK.

## One system for every business
Setup asks for the business type (Retail, Food & Beverage, Services, Repair & Maintenance, Online, Wholesale,
Agriculture, Other — 16 types). The type only sets defaults: which modules are on, and whether new items are
products (with stock) or services (no stock). Owners can switch modules on/off and change the type in Settings.

## Built so far (new ₱0 version)
- Foundation: first-time setup, owner/manager/cashier accounts with hashed PINs, auto-lock, audit log
- Local database for every module (sales, inventory, expenses, utang, suppliers, employees, attendance)
- Dashboard: sales today/month, estimated profit, expenses, cash on hand, customer utang, best sellers, low stock, 14-day trend, payment mix
- Offline engine (own service worker), installable PWA, update banner
- Backup/restore to a local file, sample store data
- POS / Sales: product grid with categories, search, barcode (typed or camera via the built-in BarcodeDetector), cart with quantities and ₱/% discount, Cash with change, GCash / Maya / bank with reference no., Utang with customer and due date, printable receipt, sales history by day, cancellation with reason that restores stock
- Products and services: services (haircut, wash & fold, repair labor) sell through POS without stock
- Customer utang: balances, payments applied oldest-first, overdue tracking, manual utang (e.g. old notebook balance), customer ledger, utang limit warning in POS, reminder message via the share sheet (no SMS fees)
- Expenses: categories, paid from cash/GCash/Maya/bank, edit/delete with audit, monthly breakdown; cash drawer (opening cash, cash in, cash out)
- Suppliers: directory, purchase orders (fill from low-stock list, send via share sheet), receive into stock with short deliveries and new costs, pay on delivery or later, balance owed per supplier
- Employees: profiles, time-in/time-out board, time corrections with audit, monthly report (days, hours, average time-in, estimated wages, sales by linked cashier account), attendance CSV
- Reports: sales (by day, payment, item, category, cashier, cancellations), profit estimate (P&L), expenses, inventory valuation, stock movement, customer balances, employee attendance; periods today/yesterday/7 days/this month/last month/custom; export PDF, Excel, CSV, print; all reports in one Excel workbook
- Inventory: products, categories, price and cost with margin, stock-in, stock-out, count adjustment, damaged goods, low-stock thresholds, per-product stock history, hide discontinued items

## Status
All planned ₱0 modules are built: Dashboard, POS, Inventory, Expenses, Customer utang, Suppliers, Employees, Reports, Settings & backup.

Note: SheetJS Community Edition is only distributed from its own CDN (the npm copy is outdated), so Excel export uses write-excel-file, which is also free and open source.

## Install the APK
Open the latest release on an Android phone, download `Negosyo360.apk`, and allow "Install unknown apps" when asked.

The signing key in `app/` is a pilot key. Create a private key and move it to GitHub Secrets before a Google Play release.
