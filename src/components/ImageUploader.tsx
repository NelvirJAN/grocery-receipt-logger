import { useEffect, useRef, useState } from "react";
import { Camera, Crop, FileImage, Loader2, RotateCcw, Sparkles, Upload, X } from "lucide-react";

export interface QueuedImage {
  id: string;
  file: File;
  previewUrl: string;
}

export type ScanMode = "replace" | "append";

interface ImageUploaderProps {
  images: QueuedImage[];
  onAddFiles: (files: FileList | File[]) => void;
  onCapturePhoto: (file: File) => void;
  onCropImage: (id: string) => void;
  onRemoveImage: (id: string) => void;
  onScan: () => void;
  onClearSheet: () => void;
  isScanning: boolean;
  scanMode: ScanMode;
  onChangeScanMode: (mode: ScanMode) => void;
  hasExistingItems: boolean;
  error: string | null;
}

const MAX_PHOTOS = 5;

export function ImageUploader({
  images,
  onAddFiles,
  onCapturePhoto,
  onCropImage,
  onRemoveImage,
  onScan,
  onClearSheet,
  isScanning,
  scanMode,
  onChangeScanMode,
  hasExistingItems,
  error,
}: ImageUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    return () => {
      // Preview URLs are cleaned up individually on remove/clear by parent
    };
  }, []);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isScanning || images.length >= MAX_PHOTOS) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onAddFiles(e.dataTransfer.files);
    }
  };

  const remainingSlots = MAX_PHOTOS - images.length;

  return (
    <section className="no-print rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm sm:p-5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!isScanning && remainingSlots > 0) {
            setIsDragging(true);
          }
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-lg border-2 border-dashed p-4 transition-colors ${
          isDragging
            ? "border-brand-blue bg-brand-blue-soft"
            : "border-[#CBD5E1] bg-brand-blue-tint/70 hover:border-brand-blue/50"
        }`}
      >
        <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
          <div className="flex items-center gap-3 text-center sm:text-left">
            <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-blue-soft text-brand-blue sm:flex">
              <FileImage className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#0F172A]">
                Scan Grocery Receipt or Handwritten List
              </p>
              <p className="text-xs text-[#334155]">
                Drop or select 1–5 photos (supports multi-column handwriting &amp; long receipts)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onAddFiles(e.target.files);
                  e.target.value = "";
                }
              }}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onCapturePhoto(e.target.files[0]);
                  e.target.value = "";
                }
              }}
            />

            <button
              type="button"
              disabled={isScanning || remainingSlots <= 0}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#334155] shadow-sm transition hover:border-brand-blue/40 hover:bg-brand-blue-tint hover:text-brand-blue disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Photos
            </button>

            <button
              type="button"
              disabled={isScanning || remainingSlots <= 0}
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#334155] shadow-sm transition hover:border-brand-blue/40 hover:bg-brand-blue-tint hover:text-brand-blue disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Camera className="h-3.5 w-3.5" />
              Take Photo
            </button>
          </div>
        </div>

        {images.length > 0 && (
          <div className="mt-4 border-t border-[#E2E8F0] pt-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[#334155]">
                Queued photos ({images.length} / {MAX_PHOTOS})
              </span>
              {hasExistingItems && (
                <div className="inline-flex rounded-md border border-[#CBD5E1] bg-white p-0.5 text-xs">
                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={() => onChangeScanMode("replace")}
                    className={`rounded px-2 py-0.5 font-medium transition ${
                      scanMode === "replace"
                        ? "bg-brand-blue text-white"
                        : "text-[#334155] hover:text-brand-blue"
                    }`}
                  >
                    Replace table
                  </button>
                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={() => onChangeScanMode("append")}
                    className={`rounded px-2 py-0.5 font-medium transition ${
                      scanMode === "append"
                        ? "bg-brand-blue text-white"
                        : "text-[#334155] hover:text-brand-blue"
                    }`}
                  >
                    Append rows
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2.5">
              {images.map((img, index) => (
                <div
                  key={img.id}
                  className="group relative h-20 w-20 overflow-hidden rounded-lg border border-[#CBD5E1] bg-white shadow-sm"
                >
                  <img
                    src={img.previewUrl}
                    alt={`Queued photo ${index + 1}`}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute bottom-1 left-1 rounded bg-brand-blue/90 px-1.5 py-0.5 text-[10px] font-medium text-white">
                    {index + 1}
                  </span>
                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={() => onCropImage(img.id)}
                    aria-label={`Crop photo ${index + 1}`}
                    title="Crop photo"
                    className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900/80 text-white transition hover:bg-brand-blue disabled:opacity-50"
                  >
                    <Crop className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={() => onRemoveImage(img.id)}
                    aria-label={`Remove photo ${index + 1}`}
                    className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900/80 text-white transition hover:bg-rose-600 disabled:opacity-50"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
        >
          {error}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          disabled={isScanning}
          onClick={onClearSheet}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#334155] transition hover:bg-slate-100 hover:text-[#0F172A] disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Clear / Start Blank
        </button>

        <button
          type="button"
          disabled={isScanning || images.length === 0}
          onClick={onScan}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-blue px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-blue-dark active:bg-brand-blue-dark disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {isScanning ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Scanning with Gemini...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Scan Receipt / List
            </>
          )}
        </button>
      </div>
    </section>
  );
}
