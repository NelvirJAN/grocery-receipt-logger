import { AlertTriangle, CheckCircle2, FileText, Receipt } from "lucide-react";
import type { SourceType } from "../../shared/types.js";
import { formatDisplayDate, formatPeso, round2 } from "../utils/calculations.js";

interface HeaderBlockProps {
  date: string;
  headerLabel: string;
  sourceType: SourceType | null;
  receiptTotal: number | null;
  computedTotal: number;
  onChangeDate: (date: string) => void;
  onChangeHeaderLabel: (label: string) => void;
}

export function HeaderBlock({
  date,
  headerLabel,
  sourceType,
  receiptTotal,
  computedTotal,
  onChangeDate,
  onChangeHeaderLabel,
}: HeaderBlockProps) {
  const diff = receiptTotal !== null ? round2(computedTotal - receiptTotal) : null;
  const isMatched = diff !== null && Math.abs(diff) <= 0.05;

  return (
    <div className="border-b border-[#E2E8F0] pb-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        {/* Top Paper Header Block (mirrored layout: Date above Header Label) */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <label
              htmlFor="sheet-date"
              className="text-sm font-medium text-[#334155]"
            >
              Date:
            </label>
            <input
              id="sheet-date"
              type="date"
              value={date}
              onChange={(e) => onChangeDate(e.target.value)}
              className="no-print rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-sm font-medium text-[#0F172A] focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20"
            />
            <span className="print-only hidden text-sm font-medium text-slate-900">
              {formatDisplayDate(date)}
            </span>
          </div>

          <div>
            <input
              id="sheet-header-label"
              type="text"
              aria-label="Header Label"
              value={headerLabel}
              placeholder="Additional"
              onChange={(e) => onChangeHeaderLabel(e.target.value)}
              className="print-input w-full max-w-xs rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-xl font-bold tracking-tight text-[#0F172A] transition hover:border-brand-blue/40 focus:border-brand-blue focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/20"
            />
          </div>
        </div>

        {/* Metadata & Receipt Total Reconciliation Badges */}
        <div className="no-print flex flex-wrap items-center gap-2 sm:justify-end">
          {sourceType && (
            <span
              className={`inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
                sourceType === "receipt"
                  ? "bg-brand-blue-soft text-brand-blue-dark ring-brand-blue/25"
                  : "bg-brand-gold-soft text-brand-gold-ink ring-brand-gold-dark/35"
              }`}
            >
              {sourceType === "receipt" ? (
                <>
                  <Receipt className="h-3.5 w-3.5" />
                  Receipt
                </>
              ) : (
                <>
                  <FileText className="h-3.5 w-3.5" />
                  Handwritten List
                </>
              )}
            </span>
          )}

          {receiptTotal !== null && (
            <span
              className={`inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
                isMatched
                  ? "bg-brand-blue-soft text-brand-blue-dark ring-brand-blue/25"
                  : "bg-brand-gold-soft text-brand-gold-ink ring-brand-gold-dark/40"
              }`}
              title={`Printed receipt total: ${formatPeso(receiptTotal)}`}
            >
              {isMatched ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Matches receipt ({formatPeso(receiptTotal)})
                </>
              ) : (
                <>
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Receipt total {formatPeso(receiptTotal)} (diff{" "}
                  {diff !== null && diff > 0 ? "+" : ""}
                  {formatPeso(diff)})
                </>
              )}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
