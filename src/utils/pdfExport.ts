import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { SheetData } from "../../shared/types.js";
import {
  computeGrandTotal,
  formatDisplayDate,
  formatNumber2,
  getTodayIsoDate,
} from "./calculations.js";
import { getExportFilename } from "./export.js";

export interface PdfTablePayload {
  filename: string;
  dateLine: string;
  headerLabel: string;
  head: [[string, string, string, string]];
  body: Array<[string, string, string, string]>;
  foot: [[string, string, string, string]];
}

/**
 * Builds the ASCII-safe table payload for jsPDF (built-in Helvetica does not support U+20B1 ₱).
 */
export function buildPdfTablePayload(sheet: SheetData): PdfTablePayload {
  const dateStr = sheet.date.trim() || getTodayIsoDate();
  const headerLabel = (sheet.headerLabel || "Additional").trim() || "Additional";
  const grandTotal = computeGrandTotal(sheet.items);

  const body: Array<[string, string, string, string]> = sheet.items.map((item) => [
    item.itemDescription || "",
    String(item.qty ?? ""),
    formatNumber2(item.unitPrice),
    formatNumber2(item.amount),
  ]);

  const totalFormatted =
    grandTotal < 0
      ? `-PHP ${formatNumber2(Math.abs(grandTotal))}`
      : `PHP ${formatNumber2(grandTotal)}`;

  return {
    filename: getExportFilename(dateStr, "pdf"),
    dateLine: `Date: ${formatDisplayDate(dateStr)}`,
    headerLabel,
    head: [["Item Description", "Qty", "Unit Price", "Amount"]],
    body,
    foot: [["Total", "", "", totalFormatted]],
  };
}

export function downloadSheetPdf(sheet: SheetData): void {
  const payload = buildPdfTablePayload(sheet);
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const marginLeft = 14;
  const pageWidth = doc.internal.pageSize.getWidth();

  // Top Paper Sheet Header
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(71, 85, 105);
  doc.text(payload.dateLine, marginLeft, 16);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(payload.headerLabel, marginLeft, 23.5);

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(marginLeft, 27, pageWidth - marginLeft, 27);

  autoTable(doc, {
    startY: 31,
    margin: { left: marginLeft, right: marginLeft, bottom: 16 },
    theme: "grid",
    head: payload.head,
    body: payload.body.length > 0 ? payload.body : [["(No items)", "", "", ""]],
    foot: payload.foot,
    showHead: "everyPage",
    showFoot: "lastPage",
    styles: {
      font: "helvetica",
      fontSize: 9.5,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
      cellPadding: { top: 2.5, right: 3, bottom: 2.5, left: 3 },
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: "bold",
      halign: "left",
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: "bold",
    },
    columnStyles: {
      0: { halign: "left", cellWidth: "auto" },
      1: { halign: "right", cellWidth: 26 },
      2: { halign: "right", cellWidth: 32 },
      3: { halign: "right", cellWidth: 34 },
    },
    didParseCell: (data) => {
      if (data.section === "head" && data.column.index > 0) {
        data.cell.styles.halign = "right";
      }
      if (data.section === "foot" && data.column.index === 3) {
        data.cell.styles.halign = "right";
      }
    },
  });

  doc.save(payload.filename);
}
