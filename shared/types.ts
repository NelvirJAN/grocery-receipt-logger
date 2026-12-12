export type SourceType = "receipt" | "handwritten";

export interface ScannedLineItem {
  itemDescription: string;
  qty: number | string;
  unitPrice: number | null;
  amount: number | null;
  needsReview?: boolean;
  note?: string;
}

export interface LineItem extends ScannedLineItem {
  id: string;
  amountOverridden?: boolean;
}

export interface ScanResponse {
  date: string; // YYYY-MM-DD
  headerLabel: string; // Defaults to "Additional"
  sourceType: SourceType;
  receiptTotal?: number | null;
  items: ScannedLineItem[];
  modelUsed?: string;
}

export interface SheetData {
  date: string; // YYYY-MM-DD
  headerLabel: string; // Defaults to "Additional"
  sourceType: SourceType | null;
  receiptTotal: number | null;
  items: LineItem[];
}
