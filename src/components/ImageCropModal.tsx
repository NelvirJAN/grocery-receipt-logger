import { useEffect, useRef, useState } from "react";
import { Check, Crop, Loader2, RotateCcw, RotateCw, X } from "lucide-react";
import {
  DEFAULT_CROP_RECT,
  FULL_CROP_RECT,
  cropAndRotateImageFile,
  drawRotatedImageToCanvas,
  loadImageSource,
  resizeCropRect,
  type CropHandle,
  type LoadedImageSource,
  type NormalizedCropRect,
  type RotationDegrees,
} from "../utils/imageCrop.js";

interface ImageCropModalProps {
  file: File;
  isEditingExisting?: boolean;
  onCancel: () => void;
  onUseOriginal?: () => void;
  onConfirm: (croppedFile: File) => void;
}

interface DragState {
  handle: CropHandle;
  startX: number;
  startY: number;
  startRect: NormalizedCropRect;
  stageWidth: number;
  stageHeight: number;
}

function rotateCropClockwise(rect: NormalizedCropRect): NormalizedCropRect {
  return {
    x: Math.max(0, 1 - (rect.y + rect.height)),
    y: rect.x,
    width: rect.height,
    height: rect.width,
  };
}

export function ImageCropModal({
  file,
  isEditingExisting = false,
  onCancel,
  onUseOriginal,
  onConfirm,
}: ImageCropModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sourceRef = useRef<LoadedImageSource | null>(null);

  const [crop, setCrop] = useState<NormalizedCropRect>(DEFAULT_CROP_RECT);
  const [rotation, setRotation] = useState<RotationDegrees>(0);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [previewReady, setPreviewReady] = useState(false);
  const [rotatedDims, setRotatedDims] = useState<{ width: number; height: number } | null>(null);
  const [containerBox, setContainerBox] = useState<{ width: number; height: number } | null>(null);
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const [isApplying, setIsApplying] = useState(false);

  // Measure available stage container box so image always fits inside the mobile viewport
  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.max(120, el.clientWidth - 32);
      const h = Math.max(120, el.clientHeight - 32);
      setContainerBox({ width: w, height: h });
    };
    measure();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // Load image source once per file
  useEffect(() => {
    let active = true;
    setPreviewReady(false);
    setDecodeError(null);
    setCrop(DEFAULT_CROP_RECT);
    setRotation(0);

    loadImageSource(file)
      .then((loaded) => {
        if (!active) {
          loaded.cleanup();
          return;
        }
        sourceRef.current?.cleanup();
        sourceRef.current = loaded;
        setPreviewReady(true);
      })
      .catch(() => {
        if (active) {
          setDecodeError("This photo format cannot be previewed for cropping in this browser.");
        }
      });

    return () => {
      active = false;
      sourceRef.current?.cleanup();
      sourceRef.current = null;
    };
  }, [file]);

  // Draw rotated preview whenever image or rotation changes
  useEffect(() => {
    if (!previewReady || !sourceRef.current || !canvasRef.current) return;
    const dims = drawRotatedImageToCanvas(sourceRef.current, canvasRef.current, rotation, 1200);
    setRotatedDims(dims);
  }, [previewReady, rotation]);

  const stageSize =
    rotatedDims && containerBox
      ? (() => {
          const scale = Math.min(
            containerBox.width / rotatedDims.width,
            containerBox.height / rotatedDims.height
          );
          return {
            width: Math.max(1, Math.floor(rotatedDims.width * scale)),
            height: Math.max(1, Math.floor(rotatedDims.height * scale)),
          };
        })()
      : null;

  // Handle pointer dragging across the viewport
  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      const dx = (e.clientX - dragState.startX) / dragState.stageWidth;
      const dy = (e.clientY - dragState.startY) / dragState.stageHeight;
      setCrop(resizeCropRect(dragState.startRect, dragState.handle, dx, dy));
    };

    const handlePointerUp = () => {
      setDragState(null);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [dragState]);

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isApplying) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isApplying, onCancel]);

  const startDrag = (handle: CropHandle) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!stageRef.current || isApplying) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    setDragState({
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startRect: crop,
      stageWidth: rect.width,
      stageHeight: rect.height,
    });
  };

  const handleRotate = () => {
    if (isApplying) return;
    setRotation((prev) => ((prev + 90) % 360) as RotationDegrees);
    setCrop((prev) => rotateCropClockwise(prev));
  };

  const handleReset = () => {
    if (isApplying) return;
    setRotation(0);
    setCrop(FULL_CROP_RECT);
  };

  const handleApply = async () => {
    setIsApplying(true);
    try {
      const croppedFile = await cropAndRotateImageFile(file, crop, rotation);
      onConfirm(croppedFile);
    } catch {
      // Fallback to original file if canvas export fails
      onConfirm(file);
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Crop Photo"
      className="no-print fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-slate-950/80 p-2 backdrop-blur-sm sm:p-5"
    >
      <div className="flex h-[88dvh] max-h-[760px] w-full max-w-[calc(100vw-1rem)] min-w-0 flex-col overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-2xl sm:max-w-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] border-t-4 border-t-brand-blue px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand-blue-soft text-brand-blue">
              <Crop className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-[#0F172A]">Crop Photo</h2>
              <p className="truncate text-[11px] text-[#334155]">
                Drag corners or edges to frame receipt
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              disabled={!previewReady || isApplying}
              onClick={handleRotate}
              title="Rotate 90° clockwise"
              className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs font-medium text-[#334155] transition hover:border-brand-blue/40 hover:bg-brand-blue-tint hover:text-brand-blue disabled:opacity-50 sm:px-2.5"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Rotate</span>
            </button>

            <button
              type="button"
              disabled={!previewReady || isApplying}
              onClick={handleReset}
              title="Reset to full photo"
              className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs font-medium text-[#334155] transition hover:border-brand-blue/40 hover:bg-brand-blue-tint hover:text-brand-blue disabled:opacity-50 sm:px-2.5"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Full</span>
            </button>

            <button
              type="button"
              disabled={isApplying}
              onClick={onCancel}
              aria-label="Close crop dialog"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Crop Canvas Stage */}
        <div
          ref={stageContainerRef}
          className="flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden bg-slate-900 p-4"
        >
          {decodeError ? (
            <div className="max-w-sm rounded-xl bg-white/10 p-4 text-center text-xs text-white">
              <p>{decodeError}</p>
            </div>
          ) : (
            <div
              ref={stageRef}
              style={{
                width: stageSize ? `${stageSize.width}px` : "0px",
                height: stageSize ? `${stageSize.height}px` : "0px",
              }}
              className="relative shrink-0 select-none rounded shadow-lg"
            >
              <canvas
                ref={canvasRef}
                className={`block h-full w-full rounded select-none ${
                  stageSize ? "opacity-100" : "opacity-0"
                }`}
              />

              {previewReady && stageSize && (
                <>
                  {/* Dark outer scrim bounded strictly to 0%..100% (no 9999px shadow) */}
                  <div className="pointer-events-none absolute inset-0 overflow-hidden rounded">
                    <div
                      style={{
                        top: 0,
                        left: 0,
                        right: 0,
                        height: `${crop.y * 100}%`,
                      }}
                      className="absolute bg-slate-950/60"
                    />
                    <div
                      style={{
                        top: `${(crop.y + crop.height) * 100}%`,
                        left: 0,
                        right: 0,
                        bottom: 0,
                      }}
                      className="absolute bg-slate-950/60"
                    />
                    <div
                      style={{
                        top: `${crop.y * 100}%`,
                        left: 0,
                        width: `${crop.x * 100}%`,
                        height: `${crop.height * 100}%`,
                      }}
                      className="absolute bg-slate-950/60"
                    />
                    <div
                      style={{
                        top: `${crop.y * 100}%`,
                        left: `${(crop.x + crop.width) * 100}%`,
                        right: 0,
                        height: `${crop.height * 100}%`,
                      }}
                      className="absolute bg-slate-950/60"
                    />
                  </div>

                  {/* Interactive crop frame + unclipped edge/corner handles */}
                  <div
                    onPointerDown={startDrag("move")}
                    style={{
                      left: `${crop.x * 100}%`,
                      top: `${crop.y * 100}%`,
                      width: `${crop.width * 100}%`,
                      height: `${crop.height * 100}%`,
                    }}
                    className="absolute cursor-move border-2 border-white touch-none"
                  >
                    {/* Rule of thirds guides */}
                    <div className="pointer-events-none absolute inset-x-0 top-1/3 border-t border-white/30" />
                    <div className="pointer-events-none absolute inset-x-0 top-2/3 border-t border-white/30" />
                    <div className="pointer-events-none absolute inset-y-0 left-1/3 border-l border-white/30" />
                    <div className="pointer-events-none absolute inset-y-0 left-2/3 border-l border-white/30" />

                    {/* Corner Handles */}
                    <button
                      type="button"
                      aria-label="Resize top-left corner"
                      onPointerDown={startDrag("nw")}
                      className="absolute -left-3 -top-3 flex h-7 w-7 cursor-nwse-resize items-center justify-center touch-none"
                    >
                      <span className="h-3.5 w-3.5 rounded-sm border-2 border-white bg-brand-blue shadow" />
                    </button>
                    <button
                      type="button"
                      aria-label="Resize top-right corner"
                      onPointerDown={startDrag("ne")}
                      className="absolute -right-3 -top-3 flex h-7 w-7 cursor-nesw-resize items-center justify-center touch-none"
                    >
                      <span className="h-3.5 w-3.5 rounded-sm border-2 border-white bg-brand-blue shadow" />
                    </button>
                    <button
                      type="button"
                      aria-label="Resize bottom-left corner"
                      onPointerDown={startDrag("sw")}
                      className="absolute -bottom-3 -left-3 flex h-7 w-7 cursor-nesw-resize items-center justify-center touch-none"
                    >
                      <span className="h-3.5 w-3.5 rounded-sm border-2 border-white bg-brand-blue shadow" />
                    </button>
                    <button
                      type="button"
                      aria-label="Resize bottom-right corner"
                      onPointerDown={startDrag("se")}
                      className="absolute -bottom-3 -right-3 flex h-7 w-7 cursor-nwse-resize items-center justify-center touch-none"
                    >
                      <span className="h-3.5 w-3.5 rounded-sm border-2 border-white bg-brand-blue shadow" />
                    </button>

                    {/* Edge Handles */}
                    <button
                      type="button"
                      aria-label="Resize top edge"
                      onPointerDown={startDrag("n")}
                      className="absolute -top-3 left-1/2 flex h-6 w-10 -translate-x-1/2 cursor-ns-resize items-center justify-center touch-none"
                    >
                      <span className="h-1.5 w-6 rounded-full border border-white bg-brand-gold shadow" />
                    </button>
                    <button
                      type="button"
                      aria-label="Resize bottom edge"
                      onPointerDown={startDrag("s")}
                      className="absolute -bottom-3 left-1/2 flex h-6 w-10 -translate-x-1/2 cursor-ns-resize items-center justify-center touch-none"
                    >
                      <span className="h-1.5 w-6 rounded-full border border-white bg-brand-gold shadow" />
                    </button>
                    <button
                      type="button"
                      aria-label="Resize left edge"
                      onPointerDown={startDrag("w")}
                      className="absolute -left-3 top-1/2 flex h-10 w-6 -translate-y-1/2 cursor-ew-resize items-center justify-center touch-none"
                    >
                      <span className="h-6 w-1.5 rounded-full border border-white bg-brand-gold shadow" />
                    </button>
                    <button
                      type="button"
                      aria-label="Resize right edge"
                      onPointerDown={startDrag("e")}
                      className="absolute -right-3 top-1/2 flex h-10 w-6 -translate-y-1/2 cursor-ew-resize items-center justify-center touch-none"
                    >
                      <span className="h-6 w-1.5 rounded-full border border-white bg-brand-gold shadow" />
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 sm:px-4 sm:py-3">
          <button
            type="button"
            disabled={isApplying}
            onClick={onCancel}
            className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#334155] transition hover:bg-slate-100 hover:text-[#0F172A] disabled:opacity-50"
          >
            Cancel
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {onUseOriginal && (
              <button
                type="button"
                disabled={isApplying}
                onClick={onUseOriginal}
                className="rounded-lg border border-brand-gold-dark/45 bg-brand-gold-soft px-3 py-2 text-xs font-semibold text-brand-gold-ink transition hover:border-brand-gold-dark hover:bg-[#FDEBC8] disabled:opacity-50"
              >
                Use Full Photo
              </button>
            )}

            <button
              type="button"
              disabled={!previewReady || isApplying || Boolean(decodeError)}
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-blue px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-blue-dark disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {isApplying ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Cropping...
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" />
                  {isEditingExisting ? "Save Crop" : "Crop & Add"}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
