import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import mcgiLogo from "./assets/mcgi-lacson-logo.png";
import type { LineItem, ScanResponse, SheetData } from "../shared/types.js";
import { HeaderBlock } from "./components/HeaderBlock.js";
import { ImageCropModal } from "./components/ImageCropModal.js";
import { ImageUploader, type QueuedImage, type ScanMode } from "./components/ImageUploader.js";
import { ReceiptTable } from "./components/ReceiptTable.js";
import { ExportToolbar } from "./components/ExportToolbar.js";
import {
  computeGrandTotal,
  createLineItem,
  fromScannedItem,
  getTodayIsoDate,
} from "./utils/calculations.js";
import { copyTsvToClipboard, downloadCsv } from "./utils/export.js";
import { compressImageFile } from "./utils/imageCompression.js";
import { downloadSheetPdf } from "./utils/pdfExport.js";

type CropTarget =
  | { mode: "capture"; file: File }
  | { mode: "edit"; imageId: string; file: File };

const DRAFT_STORAGE_KEY = "grocery-receipt-logger:draft:v1";
const MAX_IMAGES = 5;

function createBlankSheet(): SheetData {
  return {
    date: getTodayIsoDate(),
    headerLabel: "Additional",
    sourceType: null,
    receiptTotal: null,
    items: [],
  };
}

function loadDraftSheet(): SheetData {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return createBlankSheet();
    const parsed = JSON.parse(raw) as Partial<SheetData>;
    return {
      date: typeof parsed.date === "string" && parsed.date ? parsed.date : getTodayIsoDate(),
      headerLabel:
        typeof parsed.headerLabel === "string" && parsed.headerLabel
          ? parsed.headerLabel
          : "Additional",
      sourceType:
        parsed.sourceType === "receipt" || parsed.sourceType === "handwritten"
          ? parsed.sourceType
          : null,
      receiptTotal: typeof parsed.receiptTotal === "number" ? parsed.receiptTotal : null,
      items: Array.isArray(parsed.items)
        ? parsed.items.map((item) => createLineItem(item))
        : [],
    };
  } catch {
    return createBlankSheet();
  }
}

export function App() {
  const [sheet, setSheet] = useState<SheetData>(loadDraftSheet);
  const [images, setImages] = useState<QueuedImage[]>([]);
  const [scanMode, setScanMode] = useState<ScanMode>("replace");
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [focusLastRowSignal, setFocusLastRowSignal] = useState(0);
  const [cropTarget, setCropTarget] = useState<CropTarget | null>(null);

  const imagesRef = useRef<QueuedImage[]>([]);
  imagesRef.current = images;

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(sheet));
    } catch {
      // Ignore storage quota issues
    }
  }, [sheet]);

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { geminiConfigured?: boolean } | null) => {
        if (active && data && typeof data.geminiConfigured === "boolean") {
          setGeminiConfigured(data.geminiConfigured);
        }
      })
      .catch(() => {
        // Ignore transient startup errors
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      for (const img of imagesRef.current) {
        URL.revokeObjectURL(img.previewUrl);
      }
    };
  }, []);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3000);
  };

  const grandTotal = useMemo(() => computeGrandTotal(sheet.items), [sheet.items]);

  const handleAddFiles = (fileList: FileList | File[]) => {
    setError(null);
    const incoming = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
    if (incoming.length === 0) {
      setError("Please select valid image files (JPEG, PNG, or WebP).");
      return;
    }

    setImages((prev) => {
      const slots = MAX_IMAGES - prev.length;
      if (slots <= 0) {
        setError(`Maximum of ${MAX_IMAGES} photos allowed per scan.`);
        return prev;
      }
      const accepted = incoming.slice(0, slots);
      if (incoming.length > slots) {
        setError(`Only the first ${slots} photo(s) were added (max ${MAX_IMAGES} per scan).`);
      }
      const nextQueued: QueuedImage[] = accepted.map((file, idx) => ({
        id: `${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      return [...prev, ...nextQueued];
    });
  };

  const handleRemoveImage = (id: string) => {
    setImages((prev) => {
      const target = prev.find((img) => img.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((img) => img.id !== id);
    });
  };

  const handleCapturePhoto = (file: File) => {
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("Please capture a valid image file (JPEG, PNG, or WebP).");
      return;
    }
    if (images.length >= MAX_IMAGES) {
      setError(`Maximum of ${MAX_IMAGES} photos allowed per scan.`);
      return;
    }
    setCropTarget({ mode: "capture", file });
  };

  const handleCropQueuedImage = (id: string) => {
    const target = images.find((img) => img.id === id);
    if (!target) return;
    setError(null);
    setCropTarget({ mode: "edit", imageId: id, file: target.file });
  };

  const handleConfirmCrop = (croppedFile: File) => {
    if (!cropTarget) return;
    if (cropTarget.mode === "capture") {
      handleAddFiles([croppedFile]);
    } else {
      setImages((prev) =>
        prev.map((img) => {
          if (img.id !== cropTarget.imageId) return img;
          URL.revokeObjectURL(img.previewUrl);
          return {
            ...img,
            file: croppedFile,
            previewUrl: URL.createObjectURL(croppedFile),
          };
        })
      );
    }
    setCropTarget(null);
  };

  const handleUseOriginalCaptured = () => {
    if (!cropTarget || cropTarget.mode !== "capture") return;
    handleAddFiles([cropTarget.file]);
    setCropTarget(null);
  };

  const clearQueuedImages = () => {
    setImages((prev) => {
      for (const img of prev) {
        URL.revokeObjectURL(img.previewUrl);
      }
      return [];
    });
  };

  const handleScan = async () => {
    if (images.length === 0) return;
    setError(null);
    setIsScanning(true);

    try {
      const compressedFiles = await Promise.all(
        images.map((img) => compressImageFile(img.file))
      );

      const formData = new FormData();
      for (const file of compressedFiles) {
        formData.append("images", file, file.name);
      }

      const response = await fetch("/api/scan", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as ScanResponse | { error?: string };
      if (!response.ok) {
        const message =
          "error" in payload && payload.error
            ? payload.error
            : `Scan failed (HTTP ${response.status}).`;
        throw new Error(message);
      }

      const scan = payload as ScanResponse;
      const mappedItems = scan.items.map(fromScannedItem);

      setSheet((prev) => {
        const shouldAppend = scanMode === "append" && prev.items.length > 0;
        if (shouldAppend) {
          return {
            ...prev,
            items: [...prev.items, ...mappedItems],
            receiptTotal: null,
          };
        }
        return {
          date: scan.date || getTodayIsoDate(),
          headerLabel: scan.headerLabel || "Additional",
          sourceType: scan.sourceType,
          receiptTotal: scan.receiptTotal ?? null,
          items: mappedItems,
        };
      });

      clearQueuedImages();
      showToast(
        `Scanned ${mappedItems.length} ${
          mappedItems.length === 1 ? "item" : "items"
        } (${scan.sourceType})`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to scan images.");
    } finally {
      setIsScanning(false);
    }
  };

  const handleClearSheet = () => {
    if (
      sheet.items.length > 0 &&
      !window.confirm("Clear the current list and start a blank sheet?")
    ) {
      return;
    }
    clearQueuedImages();
    setError(null);
    setSheet({
      ...createBlankSheet(),
      items: [createLineItem({ itemDescription: "", qty: 1, unitPrice: null, amount: null })],
    });
    setFocusLastRowSignal((n) => n + 1);
  };

  const handleUpdateItem = (id: string, updated: LineItem) => {
    setSheet((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? updated : item)),
    }));
  };

  const handleAddRow = () => {
    setSheet((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        createLineItem({ itemDescription: "", qty: 1, unitPrice: null, amount: null }),
      ],
    }));
    setFocusLastRowSignal((n) => n + 1);
  };

  const handleDeleteRow = (id: string) => {
    setSheet((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== id),
    }));
  };

  const handleCopyTsv = async () => {
    try {
      await copyTsvToClipboard(sheet);
      setCopied(true);
      showToast("Copied table for Google Sheets!");
      window.setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to copy table.");
    }
  };

  const handleDownloadPdf = () => {
    downloadSheetPdf(sheet);
    showToast("Downloaded PDF!");
  };

  const handleDownloadCsv = () => {
    downloadCsv(sheet);
    showToast("Downloaded CSV!");
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#F8FAFC] pb-12 text-[#0F172A]">
      {/* Top App Bar */}
      <header className="no-print border-b border-[#E2E8F0] border-t-4 border-t-brand-blue bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
            <img
              src={mcgiLogo}
              alt="MCGI Lacson Ingkong Store"
              className="h-9 w-auto shrink-0 select-none object-contain sm:h-12"
            />
            <div className="min-w-0 flex-1 border-l border-[#E2E8F0] pl-3 sm:pl-4">
              <h1 className="text-base font-bold leading-tight text-[#0F172A]">
                Grocery Receipt Logger
              </h1>
              <p className="text-xs text-[#334155]">
                Scan receipts &amp; handwritten lists into an editable sheet &amp; PDF
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto mt-5 min-w-0 max-w-4xl space-y-4 px-3 sm:px-6">
        {geminiConfigured === false && (
          <div className="no-print flex items-start gap-2.5 rounded-xl border border-brand-gold-dark/40 bg-brand-gold-soft px-4 py-3 text-xs text-brand-gold-ink">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-brand-gold-dark" />
            <div>
              <span className="font-semibold">Gemini API key not configured.</span> Copy{" "}
              <code className="rounded bg-brand-gold/20 px-1 py-0.5 text-brand-gold-ink">
                .env.example
              </code>{" "}
              to{" "}
              <code className="rounded bg-brand-gold/20 px-1 py-0.5 text-brand-gold-ink">
                .env
              </code>
              , add{" "}
              <code className="rounded bg-brand-gold/20 px-1 py-0.5 text-brand-gold-ink">
                GEMINI_API_KEY
              </code>
              , and restart the dev server. You can still build and export lists manually right now.
            </div>
          </div>
        )}

        <ImageUploader
          images={images}
          onAddFiles={handleAddFiles}
          onCapturePhoto={handleCapturePhoto}
          onCropImage={handleCropQueuedImage}
          onRemoveImage={handleRemoveImage}
          onScan={handleScan}
          onClearSheet={handleClearSheet}
          isScanning={isScanning}
          scanMode={scanMode}
          onChangeScanMode={setScanMode}
          hasExistingItems={sheet.items.length > 0}
          error={error}
        />

        <ExportToolbar
          hasItems={sheet.items.length > 0}
          copied={copied}
          onDownloadPdf={handleDownloadPdf}
          onCopyTsv={handleCopyTsv}
          onDownloadCsv={handleDownloadCsv}
          onPrint={() => window.print()}
        />

        {/* Digital Paper Sheet */}
        <section className="print-sheet min-w-0 rounded-xl border border-[#E2E8F0] border-t-4 border-t-brand-blue bg-white p-3.5 shadow-sm sm:p-6">
          <HeaderBlock
            date={sheet.date}
            headerLabel={sheet.headerLabel}
            sourceType={sheet.sourceType}
            receiptTotal={sheet.receiptTotal}
            computedTotal={grandTotal}
            onChangeDate={(date) => setSheet((prev) => ({ ...prev, date }))}
            onChangeHeaderLabel={(headerLabel) =>
              setSheet((prev) => ({ ...prev, headerLabel }))
            }
          />

          <ReceiptTable
            items={sheet.items}
            grandTotal={grandTotal}
            focusLastRowSignal={focusLastRowSignal}
            onUpdateItem={handleUpdateItem}
            onAddRow={handleAddRow}
            onDeleteRow={handleDeleteRow}
          />
        </section>
      </main>

      {cropTarget && (
        <ImageCropModal
          file={cropTarget.file}
          isEditingExisting={cropTarget.mode === "edit"}
          onCancel={() => setCropTarget(null)}
          onUseOriginal={cropTarget.mode === "capture" ? handleUseOriginalCaptured : undefined}
          onConfirm={handleConfirmCrop}
        />
      )}

      {toast && (
        <div className="no-print fixed bottom-5 right-5 z-50 max-w-[calc(100vw-2rem)] rounded-lg bg-brand-blue-dark px-4 py-2.5 text-xs font-semibold text-white shadow-lg ring-1 ring-brand-gold/60">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
