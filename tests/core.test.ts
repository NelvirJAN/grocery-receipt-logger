import { describe, expect, it } from "vitest";
import type { SheetData } from "../shared/types.js";
import { normalizeDate, normalizeScanResponse } from "../server/services/normalize.js";
import {
  computeGrandTotal,
  computeLineAmount,
  createLineItem,
  parseNumericQty,
  round2,
} from "../src/utils/calculations.js";
import { buildCsv, buildTsv, getExportFilename } from "../src/utils/export.js";
import { buildPdfTablePayload } from "../src/utils/pdfExport.js";
import {
  MIN_CROP_SIZE,
  clampCropRect,
  computePixelCropRect,
  resizeCropRect,
} from "../src/utils/imageCrop.js";

describe("calculations", () => {
  it("rounds cleanly to 2 decimals without -0", () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(-0)).toBe(0);
    expect(round2(45.125)).toBe(45.13);
  });

  it("parses numeric and pack quantities properly", () => {
    expect(parseNumericQty(8)).toBe(8);
    expect(parseNumericQty(0.45)).toBe(0.45);
    expect(parseNumericQty("2 packs")).toBe(2);
    expect(parseNumericQty("0.5 kg")).toBe(0.5);
    expect(parseNumericQty("twinpack")).toBeNull();
  });

  it("computes line amounts and keeps null when price is missing", () => {
    expect(computeLineAmount("2 packs", 45.5)).toBe(91);
    expect(computeLineAmount(0.45, 240)).toBe(108);
    expect(computeLineAmount(1, -15)).toBe(-15);
    expect(computeLineAmount(2, null)).toBeNull();
    expect(computeLineAmount("twinpack", 50)).toBeNull();
  });

  it("sums grand total ignoring null rows and including discounts", () => {
    const items = [
      createLineItem({ itemDescription: "Milk", qty: 2, unitPrice: 85.5, amount: 171 }),
      createLineItem({ itemDescription: "Promo Discount", qty: 1, unitPrice: -15, amount: -15 }),
      createLineItem({ itemDescription: "Yakult", qty: "2 packs", unitPrice: null, amount: null }),
    ];
    expect(computeGrandTotal(items)).toBe(156);
  });
});

describe("server normalization", () => {
  it("normalizes varied date formats into YYYY-MM-DD", () => {
    expect(normalizeDate("12/5/26", "2026-01-01")).toBe("2026-12-05");
    expect(normalizeDate("2026-12-12", "2026-01-01")).toBe("2026-12-12");
    expect(normalizeDate("25/12/2026", "2026-01-01")).toBe("2026-12-25");
    expect(normalizeDate("Dec 5, 2026", "2026-01-01")).toBe("2026-12-05");
    expect(normalizeDate("2026-02-30", "2026-12-12")).toBe("2026-12-12");
    expect(normalizeDate(null, "2026-12-12")).toBe("2026-12-12");
  });

  it("normalizes handwritten responses with null prices and pack quantities", () => {
    const result = normalizeScanResponse(
      {
        date: "12/5/26",
        headerLabel: "",
        sourceType: "handwritten",
        receiptTotal: null,
        items: [
          {
            itemDescription: "B-tree choco (twinpack)",
            qty: "1",
            unitPrice: null,
            amount: null,
          },
          {
            itemDescription: "Yakult",
            qty: "2 packs",
            unitPrice: null,
            amount: null,
          },
        ],
      },
      "2026-12-12"
    );

    expect(result.date).toBe("2026-12-05");
    expect(result.headerLabel).toBe("Additional");
    expect(result.sourceType).toBe("handwritten");
    expect(result.items).toEqual([
      {
        itemDescription: "B-tree choco (twinpack)",
        qty: 1,
        unitPrice: null,
        amount: null,
      },
      {
        itemDescription: "Yakult",
        qty: "2 packs",
        unitPrice: null,
        amount: null,
      },
    ]);
  });

  it("normalizes receipt responses with negative discounts and missing amounts", () => {
    const result = normalizeScanResponse(
      {
        date: "2026-12-12",
        headerLabel: "Additional",
        sourceType: "receipt",
        receiptTotal: 156,
        items: [
          { itemDescription: "Fresh Milk 1L", qty: "2", unitPrice: 85.5, amount: null },
          { itemDescription: "LESS PROMO", qty: "1", unitPrice: -15, amount: -15 },
        ],
      },
      "2026-12-12"
    );

    expect(result.receiptTotal).toBe(156);
    expect(result.items[0].qty).toBe(2);
    expect(result.items[0].amount).toBe(171);
    expect(result.items[1].amount).toBe(-15);
  });
});

describe("exports (PDF, TSV, CSV)", () => {
  const sampleSheet: SheetData = {
    date: "2026-12-12",
    headerLabel: "Additional",
    sourceType: "receipt",
    receiptTotal: 156,
    items: [
      createLineItem({ itemDescription: "Fresh Milk 1L", qty: 2, unitPrice: 85.5, amount: 171 }),
      createLineItem({ itemDescription: "Yakult", qty: "2 packs", unitPrice: null, amount: null }),
      createLineItem({ itemDescription: "LESS PROMO", qty: 1, unitPrice: -15, amount: -15 }),
    ],
  };

  it("formats export filenames as Grocery_List_YYYY-MM-DD", () => {
    expect(getExportFilename("2026-12-12", "pdf")).toBe("Grocery_List_2026-12-12.pdf");
    expect(getExportFilename("2026-12-12", "csv")).toBe("Grocery_List_2026-12-12.csv");
  });

  it("builds Google Sheets TSV with strict 4 columns and Total row", () => {
    const tsv = buildTsv(sampleSheet);
    const lines = tsv.split("\n");
    expect(lines[0]).toBe("Date\t2026-12-12");
    expect(lines[1]).toBe("Additional");
    expect(lines[2]).toBe("Item Description\tQty\tUnit Price\tAmount");
    expect(lines[3]).toBe("Fresh Milk 1L\t2\t85.50\t171.00");
    expect(lines[4]).toBe("Yakult\t2 packs\t\t");
    expect(lines[5]).toBe("LESS PROMO\t1\t-15.00\t-15.00");
    expect(lines[6]).toBe("Total\t\t\t156.00");
  });

  it("builds UTF-8 BOM CSV with proper quoting", () => {
    const csv = buildCsv(sampleSheet);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Item Description,Qty,Unit Price,Amount");
    expect(csv).toContain("Total,,,156.00");
  });

  it("builds ASCII-safe PDF payload without unsupported peso glyph", () => {
    const payload = buildPdfTablePayload(sampleSheet);
    expect(payload.filename).toBe("Grocery_List_2026-12-12.pdf");
    expect(payload.dateLine).toBe("Date: Dec 12, 2026");
    expect(payload.headerLabel).toBe("Additional");
    expect(payload.head).toEqual([["Item Description", "Qty", "Unit Price", "Amount"]]);
    expect(payload.body).toEqual([
      ["Fresh Milk 1L", "2", "85.50", "171.00"],
      ["Yakult", "2 packs", "", ""],
      ["LESS PROMO", "1", "-15.00", "-15.00"],
    ]);
    expect(payload.foot).toEqual([["Total", "", "", "PHP 156.00"]]);
    expect(JSON.stringify(payload)).not.toContain("₱");
  });
});

describe("image crop geometry", () => {
  it("clamps crop rectangles within [0..1] and enforces minimum size", () => {
    expect(clampCropRect({ x: -0.2, y: 0.9, width: 0.02, height: 0.5 })).toEqual({
      x: 0,
      y: 0.5,
      width: MIN_CROP_SIZE,
      height: 0.5,
    });
  });

  it("moves and resizes crop rectangles without inverting or leaving bounds", () => {
    const start = { x: 0.2, y: 0.2, width: 0.5, height: 0.5 };
    const moved = resizeCropRect(start, "move", 0.4, -0.3);
    expect(moved.x).toBeCloseTo(0.5);
    expect(moved.y).toBeCloseTo(0);
    expect(moved.width).toBeCloseTo(0.5);
    expect(moved.height).toBeCloseTo(0.5);

    const shrunk = resizeCropRect(start, "nw", 0.6, 0.6);
    expect(shrunk.x).toBeCloseTo(0.7 - MIN_CROP_SIZE);
    expect(shrunk.y).toBeCloseTo(0.7 - MIN_CROP_SIZE);
    expect(shrunk.width).toBeCloseTo(MIN_CROP_SIZE);
    expect(shrunk.height).toBeCloseTo(MIN_CROP_SIZE);
  });

  it("computes clamped pixel crop coordinates from normalized rect", () => {
    expect(
      computePixelCropRect({ x: 0.1, y: 0.25, width: 0.5, height: 0.5 }, 1000, 800)
    ).toEqual({
      sx: 100,
      sy: 200,
      sw: 500,
      sh: 400,
    });
  });
});
