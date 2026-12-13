import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express from "express";
import { scanRouter } from "./routes/scan.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const candidateDistDirs = [
  path.resolve(__dirname, "..", "dist"),
  path.resolve(__dirname, "..", "..", "dist"),
  path.resolve(process.cwd(), "dist"),
];
const distDir =
  candidateDistDirs.find((dir) => fs.existsSync(path.join(dir, "index.html"))) ??
  candidateDistDirs[0];
const distIndexPath = path.join(distDir, "index.html");

const app = express();
const port = Number(process.env.PORT) || 3001;
const host = process.env.HOST || "0.0.0.0";

app.set("trust proxy", 1);
app.use(cors());
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    model: process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash",
  });
});

app.use("/api/scan", scanRouter);

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API route not found." });
});

if (fs.existsSync(distIndexPath)) {
  app.use(
    express.static(distDir, {
      setHeaders: (res, filePath) => {
        const normalized = filePath.replace(/\\/g, "/");
        if (normalized.endsWith("/index.html")) {
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        } else if (normalized.endsWith(".webmanifest")) {
          res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
        } else if (normalized.endsWith("/sw.js")) {
          res.setHeader("Content-Type", "application/javascript; charset=utf-8");
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        } else if (normalized.includes("/icons/") && normalized.endsWith(".png")) {
          res.setHeader("Content-Type", "image/png");
          res.setHeader("Cache-Control", "public, max-age=86400");
        } else if (normalized.includes("/assets/")) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        }
      },
    })
  );
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api")) {
      next();
      return;
    }
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.sendFile(distIndexPath);
  });
}

app.listen(port, host, () => {
  console.log(`Grocery Receipt Logger listening on http://${host}:${port}`);
});
