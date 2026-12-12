import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { scanReceiptImages } from "../services/gemini.js";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB per image
    files: 5,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype.toLowerCase())) {
      cb(null, true);
      return;
    }
    cb(new Error(`Unsupported file type: ${file.mimetype}. Upload JPEG, PNG, or WebP photos.`));
  },
});

export const scanRouter = Router();

function handleUpload(req: Request, res: Response, next: NextFunction): void {
  upload.array("images", 5)(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        res.status(400).json({ error: "Each image must be 10 MB or smaller." });
        return;
      }
      if (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE") {
        res.status(400).json({ error: "You can upload up to 5 images per scan." });
        return;
      }
      res.status(400).json({ error: err.message });
      return;
    }
    const message = err instanceof Error ? err.message : "Invalid file upload.";
    res.status(400).json({ error: message });
  });
}

scanRouter.post("/", handleUpload, async (req: Request, res: Response) => {
  const files = req.files as Express.Multer.File[] | undefined;
  if (!files || files.length === 0) {
    res.status(400).json({ error: "Please upload 1 to 5 photos to scan." });
    return;
  }

  if (!process.env.GEMINI_API_KEY?.trim()) {
    res.status(503).json({
      error:
        "GEMINI_API_KEY is not configured on the server. Add it to your .env file and restart the server.",
    });
    return;
  }

  try {
    const result = await scanReceiptImages(
      files.map((file) => ({
        buffer: file.buffer,
        mimetype: file.mimetype === "image/jpg" ? "image/jpeg" : file.mimetype,
        originalname: file.originalname,
      }))
    );
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to scan receipt images.";
    const status = message.toLowerCase().includes("api") ? 502 : 500;
    res.status(status).json({ error: message });
  }
});
