import { useEffect, useRef, useState } from "react";
import { AlertCircle, Plus, RotateCcw, Trash2 } from "lucide-react";
import type { LineItem } from "../../shared/types.js";
import {
  computeLineAmount,
  formatPeso,
  formatPlainDecimal,
  round2,
} from "../utils/calculations.js";

interface ReceiptTableProps {
  items: LineItem[];
  grandTotal: number;
  focusLastRowSignal: number;
  onUpdateItem: (id: string, updated: LineItem) => void;
  onAddRow: () => void;
  onDeleteRow: (id: string) => void;
}

interface CurrencyCellInputProps {
  value: number | null;
  ariaLabel: string;
  placeholder?: string;
  onCommit: (nextValue: number | null) => void;
}

function CurrencyCellInput({
  value,
  ariaLabel,
  placeholder = "0.00",
  onCommit,
}: CurrencyCellInputProps) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => (value !== null ? formatPlainDecimal(value) : ""));

  useEffect(() => {
    if (!focused) {
      setDraft(value !== null ? formatPlainDecimal(value) : "");
    }
  }, [value, focused]);

  const parseAndCommit = (raw: string) => {
    const cleaned = raw.replace(/[₱,\s]/g, "").trim();
    if (!cleaned) {
      onCommit(null);
      return;
    }
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) {
      onCommit(round2(parsed));
    } else {
      setDraft(value !== null ? formatPlainDecimal(value) : "");
    }
  };

  return (
    <div className="relative flex items-center">
      {(focused || value !== null) && (
        <span
          className={`pointer-events-none select-none pl-2 text-xs ${
            value !== null && value < 0 ? "text-rose-600" : "text-slate-400"
          }`}
        >
          ₱
        </span>
      )}
      <input
        type="text"
        inputMode="decimal"
        aria-label={ariaLabel}
        value={focused ? draft : value !== null ? formatPlainDecimal(value) : ""}
        placeholder={placeholder}
        onFocus={(e) => {
          setFocused(true);
          setDraft(value !== null ? String(value) : "");
          e.currentTarget.select();
        }}
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next);
          const cleaned = next.replace(/[₱,\s]/g, "").trim();
          if (!cleaned) {
            onCommit(null);
          } else if (/^[+-]?\d*(?:\.\d{0,2})?$/.test(cleaned) && cleaned !== "-" && cleaned !== "+" && cleaned !== ".") {
            const parsed = Number(cleaned);
            if (Number.isFinite(parsed)) {
              onCommit(round2(parsed));
            }
          }
        }}
        onBlur={() => {
          setFocused(false);
          parseAndCommit(draft);
        }}
        className={`print-input w-full rounded border border-transparent bg-transparent py-1.5 pr-2 text-right text-sm tabular-nums transition hover:border-[#CBD5E1] focus:border-brand-blue focus:bg-white focus:outline-none ${
          focused || value !== null ? "pl-1" : "pl-2"
        } ${value !== null && value < 0 ? "font-medium text-rose-600" : "text-[#0F172A]"}`}
      />
    </div>
  );
}

export function ReceiptTable({
  items,
  grandTotal,
  focusLastRowSignal,
  onUpdateItem,
  onAddRow,
  onDeleteRow,
}: ReceiptTableProps) {
  const lastDescRef = useRef<HTMLInputElement | null>(null);
  const prevSignalRef = useRef(focusLastRowSignal);

  useEffect(() => {
    if (focusLastRowSignal !== prevSignalRef.current) {
      prevSignalRef.current = focusLastRowSignal;
      lastDescRef.current?.focus();
    }
  }, [focusLastRowSignal, items.length]);

  const handleDescriptionChange = (item: LineItem, description: string) => {
    onUpdateItem(item.id, {
      ...item,
      itemDescription: description,
      needsReview: description.trim() ? item.needsReview : undefined,
    });
  };

  const handleQtyChange = (item: LineItem, rawQty: string) => {
    const trimmed = rawQty.trim();
    const nextQty: number | string =
      trimmed !== "" && /^[+-]?\d+(?:\.\d+)?$/.test(trimmed)
        ? Number(trimmed)
        : rawQty;

    const nextAmount = computeLineAmount(nextQty, item.unitPrice);
    onUpdateItem(item.id, {
      ...item,
      qty: nextQty,
      amount: nextAmount !== null ? nextAmount : item.unitPrice === null ? null : item.amount,
      amountOverridden: false,
    });
  };

  const handleUnitPriceChange = (item: LineItem, nextUnitPrice: number | null) => {
    const nextAmount = computeLineAmount(item.qty, nextUnitPrice);
    onUpdateItem(item.id, {
      ...item,
      unitPrice: nextUnitPrice,
      amount: nextAmount,
      amountOverridden: false,
    });
  };

  const handleAmountOverride = (item: LineItem, nextAmount: number | null) => {
    const autoAmount = computeLineAmount(item.qty, item.unitPrice);
    const isOverridden =
      nextAmount !== null && autoAmount !== null && Math.abs(nextAmount - autoAmount) > 0.01;
    onUpdateItem(item.id, {
      ...item,
      amount: nextAmount,
      amountOverridden: isOverridden || (nextAmount !== null && item.unitPrice === null),
    });
  };

  const handleResetAmount = (item: LineItem) => {
    const autoAmount = computeLineAmount(item.qty, item.unitPrice);
    onUpdateItem(item.id, {
      ...item,
      amount: autoAmount,
      amountOverridden: false,
    });
  };

  return (
    <div className="mt-4 w-full max-w-full min-w-0">
      <div className="w-full max-w-full overflow-x-auto rounded-lg border border-[#CBD5E1]">
        <table className="print-table w-full min-w-[540px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b-2 border-brand-blue/25 bg-brand-blue-soft text-xs font-semibold uppercase tracking-wide text-brand-blue-dark">
              <th className="px-3 py-2.5">Item Description</th>
              <th className="w-24 px-2 py-2.5 text-right sm:w-28">Qty</th>
              <th className="w-28 px-2 py-2.5 text-right sm:w-32">Unit Price</th>
              <th className="w-28 px-2 py-2.5 text-right sm:w-32">Amount</th>
              <th className="no-print w-10 px-2 py-2.5 text-center">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E2E8F0] bg-white">
            {items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-sm text-[#334155]">
                  No items yet. Scan a receipt or handwritten list above, or click{" "}
                  <button
                    type="button"
                    onClick={onAddRow}
                    className="font-semibold text-brand-blue underline-offset-2 hover:text-brand-blue-dark hover:underline"
                  >
                    + Add Row
                  </button>{" "}
                  to enter items manually.
                </td>
              </tr>
            ) : (
              items.map((item, idx) => {
                const isLast = idx === items.length - 1;
                return (
                  <tr
                    key={item.id}
                    className={`group transition-colors ${
                      item.needsReview ? "bg-brand-gold-soft/90" : "hover:bg-brand-blue-tint/70"
                    }`}
                  >
                    <td className="px-2 py-1 align-middle">
                      <div className="flex items-center gap-1.5">
                        {item.needsReview && (
                          <span
                            title={item.note || "Please verify handwriting/print"}
                            className="no-print shrink-0 text-brand-gold-dark"
                          >
                            <AlertCircle className="h-4 w-4" />
                          </span>
                        )}
                        <input
                          ref={isLast ? lastDescRef : undefined}
                          type="text"
                          aria-label={`Item description row ${idx + 1}`}
                          value={item.itemDescription}
                          placeholder="Item description..."
                          onChange={(e) => handleDescriptionChange(item, e.target.value)}
                          className="print-input w-full rounded border border-transparent bg-transparent px-2 py-1.5 text-sm text-[#0F172A] transition hover:border-[#CBD5E1] focus:border-brand-blue focus:bg-white focus:outline-none"
                        />
                      </div>
                      {item.needsReview && item.note && (
                        <p className="no-print px-2 pb-1 text-[11px] font-medium text-brand-gold-ink">
                          Review: {item.note}
                        </p>
                      )}
                    </td>

                    <td className="px-1.5 py-1 align-middle">
                      <input
                        type="text"
                        aria-label={`Quantity row ${idx + 1}`}
                        value={String(item.qty ?? "")}
                        placeholder="1"
                        onChange={(e) => handleQtyChange(item, e.target.value)}
                        onFocus={(e) => e.currentTarget.select()}
                        className="print-input w-full rounded border border-transparent bg-transparent px-2 py-1.5 text-right text-sm tabular-nums text-[#0F172A] transition hover:border-[#CBD5E1] focus:border-brand-blue focus:bg-white focus:outline-none"
                      />
                    </td>

                    <td className="px-1.5 py-1 align-middle">
                      <CurrencyCellInput
                        value={item.unitPrice}
                        ariaLabel={`Unit price row ${idx + 1}`}
                        placeholder="—"
                        onCommit={(val) => handleUnitPriceChange(item, val)}
                      />
                    </td>

                    <td className="px-1.5 py-1 align-middle">
                      <div className="flex items-center justify-end gap-1">
                        {item.amountOverridden && item.unitPrice !== null && (
                          <button
                            type="button"
                            onClick={() => handleResetAmount(item)}
                            title="Recalculate Qty × Unit Price"
                            className="no-print shrink-0 rounded p-1 text-slate-400 transition hover:bg-brand-blue-soft hover:text-brand-blue"
                          >
                            <RotateCcw className="h-3 w-3" />
                          </button>
                        )}
                        <div className="w-full">
                          <CurrencyCellInput
                            value={item.amount}
                            ariaLabel={`Amount row ${idx + 1}`}
                            placeholder="—"
                            onCommit={(val) => handleAmountOverride(item, val)}
                          />
                        </div>
                      </div>
                    </td>

                    <td className="no-print px-1.5 py-1 text-center align-middle">
                      <button
                        type="button"
                        onClick={() => onDeleteRow(item.id)}
                        aria-label={`Delete row ${idx + 1}`}
                        className="rounded p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>

          <tfoot>
            <tr className="border-t-2 border-brand-gold bg-brand-gold-soft/80 font-bold text-[#0F172A]">
              <td className="px-3 py-2.5 text-sm">
                Total{" "}
                <span className="no-print ml-1.5 text-xs font-medium text-brand-gold-ink">
                  ({items.length} {items.length === 1 ? "item" : "items"})
                </span>
              </td>
              <td className="px-2 py-2.5" />
              <td className="px-2 py-2.5" />
              <td className="px-3 py-2.5 text-right text-base tabular-nums text-[#0F172A]">
                {formatPeso(grandTotal)}
              </td>
              <td className="no-print px-2 py-2.5" />
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="no-print mt-3 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onAddRow}
          className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-brand-blue/40 bg-brand-blue-tint/60 px-3 py-1.5 text-xs font-semibold text-brand-blue transition hover:border-brand-blue hover:bg-brand-blue-soft hover:text-brand-blue-dark"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Row
        </button>

        <p className="text-xs text-[#334155]">
          Tip: Click any cell to edit. Blank prices auto-calculate when you enter Unit Price.
        </p>
      </div>
    </div>
  );
}
