async function loadImageDimensionsAndDraw(
  file: File,
  maxDimension: number,
  quality: number
): Promise<File> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    try {
      const { width, height } = bitmap;
      const scale = Math.min(1, maxDimension / Math.max(width, height));
      const targetW = Math.max(1, Math.round(width * scale));
      const targetH = Math.max(1, Math.round(height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        return file;
      }
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality)
      );
      if (!blob) {
        return file;
      }

      const baseName = file.name.replace(/\.[^.]+$/, "") || "receipt";
      return new File([blob], `${baseName}.jpg`, {
        type: "image/jpeg",
        lastModified: Date.now(),
      });
    } finally {
      bitmap.close();
    }
  }

  return file;
}

/**
 * Resizes and compresses an image client-side so mobile uploads stay fast and lightweight.
 * Falls back gracefully to the original file if decoding fails (e.g. unsupported HEIC preview).
 */
export async function compressImageFile(
  file: File,
  maxDimension = 1600,
  quality = 0.85
): Promise<File> {
  try {
    return await loadImageDimensionsAndDraw(file, maxDimension, quality);
  } catch {
    return file;
  }
}
