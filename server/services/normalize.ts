import type { ScanResponse, ScannedLineItem, SourceType } from "../../shared/types.js";

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

export function getTodayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function round2(value: number): number {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function formatIso(year: number, month: number, day: number): string | null {
  if (!isValidCalendarDate(year, month, day)) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function expandTwoDigitYear(year: number): number {
  if (year >= 100) {
    return year;
  }
  return year <= 69 ? 2000 + year : 1900 + year;
}

/**
 * Normalizes receipt/sheet date strings (e.g. "12/5/26", "25/12/2026", "Dec 5, 2026")
 * into "YYYY-MM-DD", falling back to fallbackDate or today's local date.
 */
export function normalizeDate(
  raw: string | null | undefined,
  fallbackDate: string = getTodayIsoDate()
): string {
  if (typeof raw !== "string") {
    return fallbackDate;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return fallbackDate;
  }

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:\b|T.*)?$/.exec(trimmed);
  if (isoMatch) {
    const iso = formatIso(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
    if (iso) return iso;
  }

  // MM/DD/YY(YY) or DD/MM/YY(YY) with "/" or "-"
  const slashMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/.exec(trimmed);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const year = expandTwoDigitYear(Number(slashMatch[3]));

    // If first > 12 and second <= 12, treat as DD/MM/YYYY; otherwise default MM/DD/YYYY
    const month = first > 12 && second <= 12 ? second : first;
    const day = first > 12 && second <= 12 ? first : second;

    const iso = formatIso(year, month, day);
    if (iso) return iso;
  }

  // "Dec 5, 2026" or "December 5 2026"
  const monthFirstMatch = /^([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{2,4})$/.exec(trimmed);
  if (monthFirstMatch) {
    const month = MONTHS[monthFirstMatch[1].toLowerCase()];
    const day = Number(monthFirstMatch[2]);
    const year = expandTwoDigitYear(Number(monthFirstMatch[3]));
    if (month) {
      const iso = formatIso(year, month, day);
      if (iso) return iso;
    }
  }

  // "5 Dec 2026"
  const dayFirstMatch = /^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+),?\s+(\d{2,4})$/.exec(trimmed);
  if (dayFirstMatch) {
    const day = Number(dayFirstMatch[1]);
    const month = MONTHS[dayFirstMatch[2].toLowerCase()];
    const year = expandTwoDigitYear(Number(dayFirstMatch[3]));
    if (month) {
      const iso = formatIso(year, month, day);
      if (iso) return iso;
    }
  }

  return fallbackDate;
}

export function normalizeQty(raw: unknown): number | string {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : 1;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) {
      return 1;
    }
    if (/^[+-]?\d+(?:\.\d+)?$/.test(trimmed)) {
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
    return trimmed;
  }
  return 1;
}

export function parseLeadingNumericQty(qty: number | string): number | null {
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

export function normalizeNullableNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") {
    return null;
  }
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? round2(raw) : null;
  }
  if (typeof raw === "string") {
    const cleaned = raw.replace(/[₱,\s]|PHP/gi, "").trim();
    if (!cleaned || cleaned === "-" || cleaned.toLowerCase() === "null") {
      return null;
    }
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? round2(parsed) : null;
  }
  return null;
}

export function normalizeScanResponse(
  raw: unknown,
  fallbackDate: string = getTodayIsoDate()
): ScanResponse {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const prelimItems = rawItems
    .map((entry): ScannedLineItem | null => {
      if (!entry || typeof entry !== "object") {
        return null;
      }
      const item = entry as Record<string, unknown>;
      const description = typeof item.itemDescription === "string"
        ? item.itemDescription.trim()
        : typeof item.description === "string"
          ? item.description.trim()
          : "";
      if (!description) {
        return null;
      }

      const qty = normalizeQty(item.qty);
      const unitPrice = normalizeNullableNumber(item.unitPrice);
      const amount = normalizeNullableNumber(item.amount);
      const needsReview = item.needsReview === true ? true : undefined;
      const note = typeof item.note === "string" && item.note.trim() ? item.note.trim() : undefined;

      return {
        itemDescription: description,
        qty,
        unitPrice,
        amount,
        ...(needsReview ? { needsReview } : {}),
        ...(note ? { note } : {}),
      };
    })
    .filter((item): item is ScannedLineItem => item !== null);

  const hasAnyPrice = prelimItems.some(
    (item) => item.unitPrice !== null || item.amount !== null
  );

  let sourceType: SourceType;
  if (obj.sourceType === "receipt" || obj.sourceType === "handwritten") {
    sourceType = obj.sourceType;
  } else {
    sourceType = hasAnyPrice ? "receipt" : "handwritten";
  }

  const items: ScannedLineItem[] = prelimItems.map((item) => {
    const leadingQty = parseLeadingNumericQty(item.qty);

    // Handwritten lists without prices must remain null
    if (sourceType === "handwritten" && item.unitPrice === null && item.amount === null) {
      return item;
    }

    // Fill missing amount if unitPrice and numeric qty exist
    if (item.unitPrice !== null && item.amount === null && leadingQty !== null) {
      return {
        ...item,
        amount: round2(leadingQty * item.unitPrice),
      };
    }

    // Fill missing unitPrice for receipts if amount and positive numeric qty exist
    if (
      sourceType === "receipt" &&
      item.unitPrice === null &&
      item.amount !== null &&
      leadingQty !== null &&
      leadingQty > 0
    ) {
      return {
        ...item,
        unitPrice: round2(item.amount / leadingQty),
      };
    }

    return item;
  });

  const rawHeader = typeof obj.headerLabel === "string" ? obj.headerLabel.trim() : "";
  const headerLabel = rawHeader || "Additional";

  const date = normalizeDate(
    typeof obj.date === "string" ? obj.date : null,
    fallbackDate
  );

  const receiptTotal = normalizeNullableNumber(obj.receiptTotal);

  return {
    date,
    headerLabel,
    sourceType,
    receiptTotal,
    items,
  };
}
