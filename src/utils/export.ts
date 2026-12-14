import type { SheetData } from "../../shared/types.js";
import {
  computeGrandTotal,
  formatPlainDecimal,
  getTodayIsoDate,
} from "./calculations.js";

function sanitizeCellForTsv(value: string): string {
  return value.replace(/[\t\r\n]+/g, " ").trim();
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function getExportFilename(date: string, ext: "pdf" | "csv"): string {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(date.trim())
    ? date.trim()
    : getTodayIsoDate();
  return `Grocery_List_${safeDate}.${ext}`;
}

export function buildTsv(sheet: SheetData): string {
  const dateStr = sheet.date.trim() || getTodayIsoDate();
  const label = sanitizeCellForTsv(sheet.headerLabel || "Additional") || "Additional";
  const grandTotal = computeGrandTotal(sheet.items);

  const lines: string[] = [
    `Date\t${sanitizeCellForTsv(dateStr)}`,
    `${label}`,
    "Item Description\tQty\tUnit Price\tAmount",
  ];

  for (const item of sheet.items) {
    lines.push(
      [
        sanitizeCellForTsv(item.itemDescription),
        sanitizeCellForTsv(String(item.qty ?? "")),
        formatPlainDecimal(item.unitPrice),
        formatPlainDecimal(item.amount),
      ].join("\t")
    );
  }

  lines.push(`Total\t\t\t${formatPlainDecimal(grandTotal)}`);
  return lines.join("\n");
}

export async function copyTsvToClipboard(sheet: SheetData): Promise<void> {
  const tsv = buildTsv(sheet);

  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(tsv);
      return;
    } catch {
      // Fallback below for restricted contexts
    }
  }

  const textarea = document.createElement("textarea");
  textarea.value = tsv;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  document.body.appendChild(textarea);
  let ok = false;
  try {
    textarea.select();
    ok = document.execCommand("copy");
  } finally {
    document.body.removeChild(textarea);
  }
  if (!ok) {
    throw new Error("Could not copy to clipboard.");
  }
}

export function buildCsv(sheet: SheetData): string {
  const dateStr = sheet.date.trim() || getTodayIsoDate();
  const label = (sheet.headerLabel || "Additional").trim() || "Additional";
  const grandTotal = computeGrandTotal(sheet.items);

  const rows: string[][] = [
    ["Date", dateStr],
    [label],
    ["Item Description", "Qty", "Unit Price", "Amount"],
  ];

  for (const item of sheet.items) {
    rows.push([
      item.itemDescription,
      String(item.qty ?? ""),
      formatPlainDecimal(item.unitPrice),
      formatPlainDecimal(item.amount),
    ]);
  }

  rows.push(["Total", "", "", formatPlainDecimal(grandTotal)]);

  const csvBody = rows
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(","))
    .join("\r\n");

  return `\uFEFF${csvBody}`;
}

export function downloadCsv(sheet: SheetData): void {
  const csvContent = buildCsv(sheet);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = getExportFilename(sheet.date, "csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
