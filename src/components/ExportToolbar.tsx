import { Check, Copy, FileDown, FileSpreadsheet, Printer } from "lucide-react";

interface ExportToolbarProps {
  hasItems: boolean;
  copied: boolean;
  onDownloadPdf: () => void;
  onCopyTsv: () => void;
  onDownloadCsv: () => void;
  onPrint: () => void;
}

export function ExportToolbar({
  hasItems,
  copied,
  onDownloadPdf,
  onCopyTsv,
  onDownloadCsv,
  onPrint,
}: ExportToolbarProps) {
  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-sm sm:px-5">
      <span className="text-xs font-semibold text-[#334155]">
        Export &amp; Share
      </span>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!hasItems}
          onClick={onDownloadPdf}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-blue px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-blue-dark disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          <FileDown className="h-3.5 w-3.5" />
          Download PDF
        </button>

        <button
          type="button"
          disabled={!hasItems}
          onClick={onCopyTsv}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50 ${
            copied
              ? "border-brand-blue bg-brand-blue-soft text-brand-blue-dark"
              : "border-brand-gold-dark/45 bg-brand-gold-soft text-brand-gold-ink hover:border-brand-gold-dark hover:bg-[#FDEBC8]"
          }`}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" />
              Copied!
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy for Google Sheets
            </>
          )}
        </button>

        <button
          type="button"
          disabled={!hasItems}
          onClick={onDownloadCsv}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#334155] shadow-sm transition hover:border-brand-blue/40 hover:bg-brand-blue-tint hover:text-brand-blue disabled:cursor-not-allowed disabled:opacity-50"
        >
          <FileSpreadsheet className="h-3.5 w-3.5" />
          Export CSV
        </button>

        <button
          type="button"
          disabled={!hasItems}
          onClick={onPrint}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#334155] shadow-sm transition hover:border-brand-blue/40 hover:bg-brand-blue-tint hover:text-brand-blue disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Printer className="h-3.5 w-3.5" />
          Print
        </button>
      </div>
    </div>
  );
}
