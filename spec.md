# Grocery Receipt Logger — Project Specification

## 1. Project Overview

**Grocery Receipt Logger** is a standalone, mobile-first and desktop-friendly web application built for immediate, single-screen scan-to-table/PDF productivity. It converts photos of **printed grocery receipts** and **handwritten item/quantity order sheets** into an editable digital table matching a physical paper order/restock sheet, with instant **PDF Download** and spreadsheet export.

### Scope & Principles (v1)
- **Immediate Utility:** No authentication, user accounts, or external database required.
- **Draft Safety:** Optional `localStorage` draft persistence prevents losing in-progress edits on accidental page refresh or mobile tab switch.
- **Single-Screen Workflow:** Capture/upload photos → Scan with Gemini → Review & inline edit → Download PDF / Copy to Google Sheets / Export CSV.

---

## 2. Page Header & Digital Table Layout

### Top Header Block (Paper Sheet Mirror)
| Field | Type | Default Behavior |
|---|---|---|
| **Date** | Editable date input (`YYYY-MM-DD`) | Defaults to today's local date; automatically updated if a valid date is extracted from a scanned receipt or handwritten sheet. |
| **Header Label** | Editable text input | Defaults to `"Additional"` (matches the physical order/restock sheet header). |

### 4-Column Digital Table (Strict Column Order)
The table must always render these four columns in exact left-to-right order:

1. **`Item Description`**
   - Item name and optional pack/size qualifier (e.g., `"Milo (2 packs)"`, `"Shampoo twinpack"`, `"Fresh Milk 1L"`).
2. **`Qty`**
   - Numeric quantity. Defaults to `1` when omitted on a printed receipt; supports decimals for weighted items (e.g., `0.45` kg).
3. **`Unit Price`**
   - Editable numeric price per unit. Remains blank (`null`) when scanning handwritten lists that do not include prices.
4. **`Amount`**
   - Line total, auto-calculated as `round2(Qty × Unit Price)` whenever both `Qty` and `Unit Price` are numeric.
   - Supports direct manual override for receipt lines with rounding differences (`amountOverridden: true`). If `Qty` or `Unit Price` is later edited, `Amount` resumes auto-calculation (`amountOverridden: false`).

### Summary Footer & Receipt Verification
- Displays **Item Count** and live **`Grand Total`** (sum of all numeric `Amount` values, ignoring blank rows).
- When scanning a printed receipt that includes a printed grand total (`receiptTotal`), compares the computed `Grand Total` against `receiptTotal` and displays a subtle **match badge** or **discrepancy indicator** (showing the difference) so missed items or discounts are immediately visible.

### Visual Theme (MCGI Cares Palette)
- **Primary Royal / Cobalt Blue:** `#0F52BA` (`#0B3D8C` hover/active, `#EBF3FF` / `#F5F9FF` soft tint surfaces) for primary actions (`Scan Receipt / List`, `Download PDF`), active controls, top bar/sheet accents, and table headers.
- **Secondary Warm Gold / Amber:** `#E69500` (`#B87300` border/accent, `#FFF8EB` soft tint, `#78350F` dark ink) for status badges, review highlights, `Copy for Google Sheets` secondary emphasis, and the `Total` summary row.
- **Neutral Light Surfaces & High-Contrast Text:** `#FFFFFF` card/sheet surfaces, `#F8FAFC` app background, `#CBD5E1` / `#E2E8F0` borders, and `#0F172A` / `#334155` slate body text (keeping text contrast `>= 4.5:1`, using `#78350F` or `#0F172A` on light gold surfaces).

---

## 3. Core Behavior & Gemini Extraction Rules

### Image Input (1–5 Photos)
- **Capture & Upload:** Supports drag-and-drop, file picker, and direct mobile camera capture (`capture="environment"`).
- **Supported Formats:** JPEG, PNG, and WebP.
- **Client-Side Optimization:** Images are resized/compressed on the client (max `1600px` on the longest edge) prior to upload to keep mobile uploads fast and stay within payload limits.
- **Preview Strip:** Shows thumbnails for 1–5 queued photos with add/remove controls.
- **Merge Mode:** When the table already contains rows, let the user choose **Replace table** or **Append rows**.

### Grocery Receipt Extraction Rules
- Extract `Item Description`, `Qty`, `Unit Price`, and `Amount`.
- **Multi-Quantity & Weighted Lines:** Accurately parse patterns such as `2 x 45.00 = 90.00`, `3 @ 12.50`, and `0.45 kg @ 240.00 = 108.00`.
- **Discounts & Markdowns:**
  - If a discount appears as a separate line (e.g., `LESS PROMO -15.00`), emit it as an explicit line item with negative values (`Qty: 1`, `Unit Price: -15.00`, `Amount: -15.00`) so the table arithmetic remains transparent and reconciles with `receiptTotal`.
  - If an item line already prints a net discounted price, use that net price.
- **Tax-Inclusive Grocery Prices:** Record actual shelf/line prices paid. Exclude summary/footer lines (`SUBTOTAL`, `VAT`, `VATABLE SALES`, `TOTAL`, `CASH`, `CHANGE`, store headers, cashier/terminal metadata) from item rows, while capturing `receiptDate` and `receiptTotal` in scan metadata.
- **Multi-Photo Stitching:** When 2–5 overlapping photos of a long receipt are submitted together, merge lines in top-to-bottom order and deduplicate overlapping rows at photo seams.

### Handwritten List Extraction Rules
- **Multi-Column Support:** Read multi-column handwritten sheets column by column, top-to-bottom, left-to-right.
- **Pack & Unit Qualifiers:** Populate `Item Description` and numeric `Qty` cleanly while preserving pack notes:
  - Example: `"2 packs Tissue"` → `Item Description: "Tissue (packs)"`, `Qty: 2`
  - Example: `"Shampoo twinpack"` → `Item Description: "Shampoo (twinpack)"`, `Qty: 1`
- **No Fabricated Prices:** Leave `Unit Price` and `Amount` as `null` (blank) whenever prices are absent on the sheet. Never guess or invent prices.
- **Low-Confidence Flagging:** Flag illegible or uncertain rows with `needsReview: true` and an optional short `note` so the UI highlights them for quick human verification.

### Inline Editing & Productivity Exports
- **Inline Editing:** Click/tap any cell to edit with keyboard navigation (`Tab` / `Enter`), `+ Add Item`, individual row delete, and `Clear Sheet` (with confirmation).
- **Download PDF:** Client-side PDF generation (`jspdf` + `jspdf-autotable`) so PDF creation is instant on both mobile and desktop without a server round-trip:
  - Outputs a clean, crisp, printable A4/Letter sheet displaying `Date` and the Header Label (default `"Additional"`) at the top.
  - Renders the strict 4-column table (`Item Description` | `Qty` | `Unit Price` | `Amount`), with left-aligned descriptions, right-aligned numbers, blank cells when `Unit Price`/`Amount` are `null`, and repeating column headers on multi-page lists.
  - Ends with a bold `Total` summary row at the bottom.
  - Downloads as `Grocery_List_YYYY-MM-DD.pdf` (derived from the sheet's `Date` field).
- **Copy Table (TSV for Google Sheets):** One-click clipboard copy formatted with tab delimiters:
  - Header block (`Date`, `Header Label`), 4-column header row (`Item Description\tQty\tUnit Price\tAmount`), item rows, and `Grand Total` row.
  - Pastes cleanly into Google Sheets columns without extra formatting, accompanied by a toast confirmation.
- **Export CSV:** Downloads a UTF-8 (with BOM) `.csv` file named `grocery-receipt-YYYY-MM-DD.csv`.
- **Print:** Dedicated `@media print` stylesheet hides uploaders, buttons, and action columns to output a clean paper sheet matching the physical layout (`Date`, `Header Label`, bordered 4-column table, `Grand Total`).

---

## 4. Technical Architecture & API Contract

### Tech Stack
- **Frontend:** React + TypeScript + Tailwind CSS + Vite + `jspdf` + `jspdf-autotable` (client-side PDF export)
- **Backend:** Lightweight Node.js + Express + TypeScript proxy server (`server/`)
- **AI SDK:** `@google/genai` (default model: `gemini-3.8-flash`, configurable via `GEMINI_MODEL`, with `gemini-2.5-flash` secondary fallback via `GEMINI_FALLBACK_MODEL`) using Structured Outputs (`responseMimeType: "application/json"` + `responseSchema`)

### Backend Endpoints
- `GET /api/health`
  - Returns `{ status: "ok", geminiConfigured: boolean }`.
- `POST /api/scan`
  - Accepts `multipart/form-data` with 1–5 image files under field name `images`.
  - Uses `multer.memoryStorage()` so uploaded images remain in memory only and are never written to disk.
  - Validates file count (1–5), MIME allowlist (`image/jpeg`, `image/png`, `image/webp`), and per-file size limit (`10 MB`).
  - Sends images + structured extraction prompt to Gemini and returns a validated `ScanResponse`.

### Shared Data Model (`shared/types.ts`)
```ts
export type DocumentType = "receipt" | "handwritten" | "mixed";

export interface LineItem {
  id: string;
  description: string;
  qty: number;
  unitPrice: number | null;
  amount: number | null;
  amountOverridden?: boolean;
  needsReview?: boolean;
  note?: string;
}

export interface SheetData {
  date: string; // YYYY-MM-DD
  label: string; // Defaults to "Additional"
  items: LineItem[];
  receiptTotal: number | null;
  documentType: DocumentType;
}

export interface ScanResponse {
  documentType: DocumentType;
  receiptDate: string | null; // YYYY-MM-DD if detected
  receiptTotal: number | null;
  items: Array<{
    description: string;
    qty: number;
    unitPrice: number | null;
    amount: number | null;
    needsReview?: boolean;
    note?: string;
  }>;
}
```

### Security & Guardrails
- `GEMINI_API_KEY` is stored strictly in `.env` (gitignored) and read only by the Express server.
- Never expose `GEMINI_API_KEY` in frontend code or `VITE_*` environment variables.
- Commit `.env.example` containing:
  ```env
  GEMINI_API_KEY=
  GEMINI_MODEL=gemini-3.8-flash
  GEMINI_FALLBACK_MODEL=gemini-2.5-flash
  PORT=3001
  ```

### Planned Directory Structure
```text
├── .env.example
├── .gitignore
├── GEMINI.md
├── spec.md
├── package.json
├── tsconfig.json
├── vite.config.ts
├── tailwind.config.ts
├── shared/
│   └── types.ts
├── server/
│   ├── index.ts
│   ├── routes/
│   │   └── scan.ts
│   └── services/
│       └── gemini.ts
└── src/
    ├── App.tsx
    ├── main.tsx
    ├── index.css
    ├── components/
    │   ├── HeaderBlock.tsx
    │   ├── ImageUploader.tsx
    │   ├── ReceiptTable.tsx
    │   └── ExportToolbar.tsx
    └── utils/
        ├── calculations.ts
        ├── export.ts
        ├── imageCompression.ts
        └── pdfExport.ts
```

### Development & Build Workflow
- **Development (`npm run dev`):** Runs Vite dev server (proxying `/api/*` to `http://localhost:3001`) alongside the Express server.
- **Production (`npm run build`):** Bundles the frontend into `dist/` and serves both static assets and `/api/*` from Express.

---

## 5. Verification Plan (Post-Scaffolding)
1. **Type Checking:** `npx tsc --noEmit` passes with zero errors across `src/`, `server/`, and `shared/`.
2. **Unit Tests:** Verify `round2(Qty × Unit Price)`, manual `Amount` override behavior, `Grand Total` summation, PDF export helpers (filename formatting `Grocery_List_YYYY-MM-DD.pdf`, row/total formatting including `null` prices and negative discount rows), TSV formatting (Google Sheets compatibility), CSV escaping/BOM generation, and Gemini response normalization.
3. **Manual Smoke Tests:**
   - Health check via `GET /api/health`.
   - Printed grocery receipt scan (multi-quantity items, discount line, tax-inclusive totals, receipt total reconciliation).
   - Handwritten order sheet scan (multi-column layout, pack qualifiers, blank `Unit Price`/`Amount` until edited).
   - Generated PDF layout (`Date`, `"Additional"` label, 4 columns, and `Total` row), clipboard TSV paste into Google Sheets, CSV download, and print preview layout.
