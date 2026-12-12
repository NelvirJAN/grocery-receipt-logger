# GEMINI.md — Grocery Receipt Logger

> **Source of Truth:** Always consult [spec.md](./spec.md) before making architectural, schema, or UX changes.

## Project Identity
- **Name:** `Grocery Receipt Logger`
- **Status:** Standalone project in this workspace, completely separate from any previous projects.
- **Goal:** Fast, single-screen, mobile-first and desktop-friendly web app for scanning grocery receipts and handwritten item/quantity sheets via the Gemini API into an editable, exportable 4-column table with instant PDF download and spreadsheet export.

## Non-Negotiable Domain Rules
1. **Top Header Block:**
   - Editable `Date` (`YYYY-MM-DD`, defaults to today or extracted receipt date).
   - Editable Header Label defaulting to `"Additional"`.
2. **Strict 4-Column Table Order:**
   - `Item Description` | `Qty` | `Unit Price` | `Amount`
   - Never reorder, rename, or drop these columns.
3. **Calculation & Null Handling:**
   - `Amount = round2(Qty × Unit Price)` whenever both `Qty` and `Unit Price` are numeric (unless manually overridden via `amountOverridden`).
   - For handwritten lists without prices, `Unit Price` and `Amount` **must remain `null` (blank)** — never guess or fabricate prices.
4. **Receipt Extraction Accuracy:**
   - Handle multi-quantity (`2 x 45.00`, `3 @ 12.50`) and weighted (`0.45 kg @ 240.00`) lines accurately.
   - Emit separate discount/markdown lines as explicit negative-amount rows (`Qty: 1`, negative `Unit Price` and `Amount`).
   - Record tax-inclusive shelf prices paid; exclude summary/payment lines (`SUBTOTAL`, `VAT`, `TOTAL`, `CASH`, `CHANGE`) from item rows while extracting `receiptDate` and `receiptTotal`.
   - Deduplicate overlapping lines when 2–5 photos of a long receipt are scanned together.

## Tech Stack & Security Guardrails
- **Frontend:** React + TypeScript + Tailwind CSS + Vite + `jspdf` + `jspdf-autotable` (client-side PDF generation).
- **Backend:** Node.js + Express + TypeScript (`POST /api/scan`, `GET /api/health`) using `@google/genai` with Structured Outputs (`responseMimeType: "application/json"` + `responseSchema`).
- **Shared Contracts:** Keep shared TypeScript interfaces in `shared/types.ts`.
- **API Key Protection:** `GEMINI_API_KEY` lives strictly in `.env` (gitignored) and is accessed only in `server/`. Never expose it in client code or `VITE_*` variables.
- **Zero Disk Persistence for Uploads:** Keep `multer` configured with `memoryStorage()`; never write uploaded receipt photos to disk.

## UX & Scope Guardrails
- Keep the UI focused on single-screen scan-to-table/PDF productivity on both mobile and desktop.
- Preserve one-click **Download PDF** (`Grocery_List_YYYY-MM-DD.pdf` with `Date`, Header Label, 4-column table, and `Total` summary row via `jspdf` + `jspdf-autotable`), **Copy Table (TSV for Google Sheets)**, **Export CSV**, and clean **`@media print`** output.
- Avoid scope creep: no login/auth, no external database, and no multi-page navigation unless explicitly requested.

## Development Workflow
- When implementing or modifying code, verify with `npx tsc --noEmit` and run relevant unit tests for calculations, exports, and normalization.
- Keep commits and changes scoped cleanly to `Grocery Receipt Logger`.
