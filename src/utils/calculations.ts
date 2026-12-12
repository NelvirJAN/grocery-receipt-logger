import type { LineItem, ScannedLineItem } from "../../shared/types.js";

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function getTodayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function round2(value: number): number {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function parseNumericQty(qty: number | string): number | null {
  if (typeof qty === "number") {
    return Number.isFinite(qty) ? qty : null;
  }
  const match = /^\s*([+-]?\d+(?:\.\d+)?)/.exec(qty);
  if (!match) {
    return null;
  }
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

export function computeLineAmount(
  qty: number | string,
  unitPrice: number | null
): number | null {
  if (unitPrice === null || !Number.isFinite(unitPrice)) {
    return null;
  }
  const numericQty = parseNumericQty(qty);
  if (numericQty === null) {
    return null;
  }
  return round2(numericQty * unitPrice);
}

export function computeGrandTotal(items: LineItem[]): number {
  let sum = 0;
  for (const item of items) {
    if (item.amount !== null && Number.isFinite(item.amount)) {
      sum += item.amount;
    }
  }
  return round2(sum);
}

export function formatNumber2(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "";
  }
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatPeso(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "";
  }
  const absFormatted = formatNumber2(Math.abs(value));
  return value < 0 ? `-₱${absFormatted}` : `₱${absFormatted}`;
}

export function formatPlainDecimal(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "";
  }
  return round2(value).toFixed(2);
}

export function formatDisplayDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return isoDate;
  }
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthLabel = MONTHS_SHORT[monthIdx];
  if (!monthLabel || day < 1 || day > 31) {
    return isoDate;
  }
  return `${monthLabel} ${day}, ${year}`;
}

export function generateItemId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `item_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createLineItem(partial: Partial<LineItem> = {}): LineItem {
  return {
    id: partial.id ?? generateItemId(),
    itemDescription: partial.itemDescription ?? "",
    qty: partial.qty ?? 1,
    unitPrice: partial.unitPrice ?? null,
    amount: partial.amount ?? null,
    amountOverridden: partial.amountOverridden,
    needsReview: partial.needsReview,
    note: partial.note,
  };
}

export function fromScannedItem(scanned: ScannedLineItem): LineItem {
  const computed =
    scanned.amount !== null
      ? round2(scanned.amount)
      : computeLineAmount(scanned.qty, scanned.unitPrice);

  const autoAmount = computeLineAmount(scanned.qty, scanned.unitPrice);
  const amountOverridden =
    computed !== null && autoAmount !== null && Math.abs(computed - autoAmount) > 0.01;

  return createLineItem({
    itemDescription: scanned.itemDescription,
    qty: scanned.qty,
    unitPrice: scanned.unitPrice,
    amount: computed,
    amountOverridden: amountOverridden ? true : undefined,
    needsReview: scanned.needsReview,
    note: scanned.note,
  });
}
