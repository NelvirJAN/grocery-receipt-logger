export interface NormalizedCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type CropHandle =
  | "move"
  | "nw"
  | "n"
  | "ne"
  | "e"
  | "se"
  | "s"
  | "sw"
  | "w";

export type RotationDegrees = 0 | 90 | 180 | 270;

export const DEFAULT_CROP_RECT: NormalizedCropRect = {
  x: 0.04,
  y: 0.04,
  width: 0.92,
  height: 0.92,
};

export const FULL_CROP_RECT: NormalizedCropRect = {
  x: 0,
  y: 0,
  width: 1,
  height: 1,
};

export const MIN_CROP_SIZE = 0.08;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function clampCropRect(rect: NormalizedCropRect): NormalizedCropRect {
  const width = clamp(rect.width, MIN_CROP_SIZE, 1);
  const height = clamp(rect.height, MIN_CROP_SIZE, 1);
  const x = clamp(rect.x, 0, 1 - width);
  const y = clamp(rect.y, 0, 1 - height);
  return { x, y, width, height };
}

/**
 * Computes a new normalized [0..1] crop rectangle from a drag delta (dx, dy)
 * applied to the specified corner, edge, or move handle.
 */
export function resizeCropRect(
  startRect: NormalizedCropRect,
  handle: CropHandle,
  dx: number,
  dy: number
): NormalizedCropRect {
  if (handle === "move") {
    return clampCropRect({
      ...startRect,
      x: startRect.x + dx,
      y: startRect.y + dy,
    });
  }

  let left = startRect.x;
  let top = startRect.y;
  let right = startRect.x + startRect.width;
  let bottom = startRect.y + startRect.height;

  if (handle.includes("w")) {
    left = clamp(startRect.x + dx, 0, right - MIN_CROP_SIZE);
  }
  if (handle.includes("e")) {
    right = clamp(startRect.x + startRect.width + dx, left + MIN_CROP_SIZE, 1);
  }
  if (handle.includes("n")) {
    top = clamp(startRect.y + dy, 0, bottom - MIN_CROP_SIZE);
  }
  if (handle.includes("s")) {
    bottom = clamp(startRect.y + startRect.height + dy, top + MIN_CROP_SIZE, 1);
  }

  return {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  };
}

export function computePixelCropRect(
  norm: NormalizedCropRect,
  imageWidth: number,
  imageHeight: number
): { sx: number; sy: number; sw: number; sh: number } {
  const safe = clampCropRect(norm);
  const sx = clamp(Math.round(safe.x * imageWidth), 0, Math.max(0, imageWidth - 1));
  const sy = clamp(Math.round(safe.y * imageHeight), 0, Math.max(0, imageHeight - 1));
  const sw = clamp(Math.round(safe.width * imageWidth), 1, imageWidth - sx);
  const sh = clamp(Math.round(safe.height * imageHeight), 1, imageHeight - sy);
  return { sx, sy, sw, sh };
}

export interface LoadedImageSource {
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}

export async function loadImageSource(file: File): Promise<LoadedImageSource> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall back to HTMLImageElement below
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image."));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export function drawRotatedImageToCanvas(
  source: LoadedImageSource,
  canvas: HTMLCanvasElement,
  rotation: RotationDegrees,
  maxPreviewDimension?: number
): { width: number; height: number } {
  const isSideways = rotation === 90 || rotation === 270;
  const rawW = isSideways ? source.height : source.width;
  const rawH = isSideways ? source.width : source.height;

  const scale = maxPreviewDimension
    ? Math.min(1, maxPreviewDimension / Math.max(rawW, rawH))
    : 1;

  const outW = Math.max(1, Math.round(rawW * scale));
  const outH = Math.max(1, Math.round(rawH * scale));
  const drawW = Math.max(1, Math.round(source.width * scale));
  const drawH = Math.max(1, Math.round(source.height * scale));

  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return { width: outW, height: outH };
  }

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.translate(-drawW / 2, -drawH / 2);
  source.draw(ctx, drawW, drawH);
  ctx.restore();

  return { width: outW, height: outH };
}

/**
 * Crops and rotates an image File on canvas, returning a compressed JPEG File.
 */
export async function cropAndRotateImageFile(
  file: File,
  crop: NormalizedCropRect,
  rotation: RotationDegrees,
  maxDimension = 1800,
  quality = 0.9
): Promise<File> {
  const source = await loadImageSource(file);
  try {
    const rotatedCanvas = document.createElement("canvas");
    const { width: rotW, height: rotH } = drawRotatedImageToCanvas(
      source,
      rotatedCanvas,
      rotation
    );

    const { sx, sy, sw, sh } = computePixelCropRect(crop, rotW, rotH);
    const scale = Math.min(1, maxDimension / Math.max(sw, sh));
    const outW = Math.max(1, Math.round(sw * scale));
    const outH = Math.max(1, Math.round(sh * scale));

    const outputCanvas = document.createElement("canvas");
    outputCanvas.width = outW;
    outputCanvas.height = outH;
    const outCtx = outputCanvas.getContext("2d");
    if (!outCtx) {
      return file;
    }

    outCtx.drawImage(rotatedCanvas, sx, sy, sw, sh, 0, 0, outW, outH);

    const blob = await new Promise<Blob | null>((resolve) =>
      outputCanvas.toBlob(resolve, "image/jpeg", quality)
    );
    if (!blob) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";
    return new File([blob], `${baseName}-cropped.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } finally {
    source.cleanup();
  }
}
