import { GoogleGenAI, Type, type Schema } from "@google/genai";
import type { ScanResponse } from "../../shared/types.js";
import { normalizeScanResponse } from "./normalize.js";

export interface UploadedImage {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
}

const EXTRACTION_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    date: {
      type: Type.STRING,
      nullable: true,
      description:
        "Document date normalized to YYYY-MM-DD (e.g. '12/5/26' -> '2026-12-05'), or null if not visible/readable.",
    },
    headerLabel: {
      type: Type.STRING,
      nullable: true,
      description:
        "Top sheet header label if written (e.g. 'Additional'), otherwise 'Additional'.",
    },
    sourceType: {
      type: Type.STRING,
      enum: ["receipt", "handwritten"],
      description:
        "Use 'receipt' for printed store/grocery receipts with prices, or 'handwritten' for handwritten item/quantity sheets.",
    },
    receiptTotal: {
      type: Type.NUMBER,
      nullable: true,
      description:
        "Printed grand total paid on the receipt if present; null for handwritten sheets or when absent.",
    },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          itemDescription: {
            type: Type.STRING,
            description:
              "Clean item name including variant/pack qualifiers if relevant (e.g. 'B-tree choco (twinpack)').",
          },
          qty: {
            type: Type.STRING,
            description:
              "Numeric quantity as string (e.g. '8', '0.45') or pack quantity string when explicitly written (e.g. '2 packs'). Default '1' if omitted on receipt.",
          },
          unitPrice: {
            type: Type.NUMBER,
            nullable: true,
            description:
              "Price per unit (negative for standalone discount rows). Must be null if no prices are shown (handwritten list).",
          },
          amount: {
            type: Type.NUMBER,
            nullable: true,
            description:
              "Line total amount (negative for standalone discount rows). Must be null if no prices are shown.",
          },
          needsReview: {
            type: Type.BOOLEAN,
            nullable: true,
            description: "True if handwriting or print is partially illegible or uncertain.",
          },
          note: {
            type: Type.STRING,
            nullable: true,
            description: "Optional brief note if needsReview is true.",
          },
        },
        required: ["itemDescription", "qty", "unitPrice", "amount"],
      },
    },
  },
  required: ["date", "headerLabel", "sourceType", "receiptTotal", "items"],
};

const EXTRACTION_PROMPT = `You are a high-precision grocery receipt and handwritten restock/order list scanner.
Analyze the provided 1 to 5 images and extract structured data strictly matching the JSON schema.

Rules:
1. Top Header Metadata:
   - Extract the top date and normalize it to YYYY-MM-DD (for example, "12/5/26" becomes "2026-12-05"). If no readable date appears, set date to null.
   - Extract the top header label if written (such as "Additional"); if absent or unclear, set headerLabel to "Additional".
   - Set sourceType to "receipt" for printed store/supermarket receipts or "handwritten" for handwritten lists.

2. Handwritten Paper Lists (including multi-column lined sheets):
   - Read ALL columns completely without skipping items: read the left column top-to-bottom first, then each subsequent column to the right top-to-bottom.
   - Keep pack/variant qualifiers intact. Examples:
     - "B-tree choco (twinpack)" -> itemDescription: "B-tree choco (twinpack)", qty: "1" (or written qty)
     - "Yakult - 2 packs" -> itemDescription: "Yakult", qty: "2 packs"
     - "8 Milo" -> itemDescription: "Milo", qty: "8"
   - When prices are NOT written on the sheet, set unitPrice: null and amount: null. NEVER guess or invent prices.
   - If a word or number is smudged or uncertain, make your best reading, set needsReview: true, and add a short note.

3. Printed Grocery Receipts:
   - Extract each purchased item's itemDescription, qty, unitPrice, and amount accurately.
   - Handle multi-quantity lines ("2 x 45.00 = 90.00", "3 @ 12.50") and weighted lines ("0.45 kg @ 240.00 = 108.00").
   - Record tax-inclusive shelf prices paid.
   - If a discount or markdown appears as a separate line (e.g. "LESS PROMO -15.00"), emit it as an explicit row with qty: "1" and negative unitPrice and amount (e.g. -15.00). If an item line already shows the net discounted price, use that net price.
   - Exclude store headers, cashier/terminal info, SUBTOTAL, VAT/TAX breakdown lines, TOTAL, CASH, and CHANGE from the items array, while capturing the printed grand total in receiptTotal.

4. Multi-Photo Stitching:
   - When 2 to 5 overlapping photos of a long receipt or sheet are uploaded together, merge items in order and deduplicate any repeated lines at photo seams.`;

function isAuthOrConfigError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const record = err as Record<string, unknown>;
  const status = Number(record.status ?? record.code);
  if (status === 401 || status === 403) {
    return true;
  }
  const msg = String(record.message ?? "").toLowerCase();
  return msg.includes("api key") || msg.includes("permission_denied") || msg.includes("unauthenticated");
}

function formatGeminiError(err: unknown): string {
  if (!err || typeof err !== "object") {
    return "Failed to scan images with Gemini.";
  }
  const record = err as Record<string, unknown>;
  const msg = typeof record.message === "string" ? record.message : "";
  if (isAuthOrConfigError(err)) {
    return "Gemini API authentication failed. Check that GEMINI_API_KEY in .env is valid.";
  }
  if (msg.toLowerCase().includes("quota") || msg.includes("429")) {
    return "Gemini API rate limit or quota reached. Please wait a moment and try again.";
  }
  return msg ? `Gemini scan failed: ${msg}` : "Failed to scan images with Gemini.";
}

async function runModelScan(
  ai: GoogleGenAI,
  model: string,
  images: UploadedImage[]
): Promise<ScanResponse> {
  const parts = [
    ...images.map((img) => ({
      inlineData: {
        data: img.buffer.toString("base64"),
        mimeType: img.mimetype,
      },
    })),
    { text: EXTRACTION_PROMPT },
  ];

  const response = await ai.models.generateContent({
    model,
    contents: [{ role: "user", parts }],
    config: {
      temperature: 0.1,
      responseMimeType: "application/json",
      responseSchema: EXTRACTION_SCHEMA,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error(`Model ${model} returned an empty response.`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error(`Model ${model} returned invalid JSON.`);
  }

  const normalized = normalizeScanResponse(parsed);
  return {
    ...normalized,
    modelUsed: model,
  };
}

export async function scanReceiptImages(images: UploadedImage[]): Promise<ScanResponse> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const primaryModel = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
  const fallbackModel = process.env.GEMINI_FALLBACK_MODEL?.trim() || "gemini-2.5-flash";
  const ai = new GoogleGenAI({ apiKey });

  try {
    return await runModelScan(ai, primaryModel, images);
  } catch (primaryErr) {
    if (!isAuthOrConfigError(primaryErr) && fallbackModel && fallbackModel !== primaryModel) {
      console.warn(
        `Primary model "${primaryModel}" failed; retrying with fallback "${fallbackModel}".`,
        primaryErr instanceof Error ? primaryErr.message : primaryErr
      );
      try {
        return await runModelScan(ai, fallbackModel, images);
      } catch (fallbackErr) {
        throw new Error(formatGeminiError(fallbackErr));
      }
    }
    throw new Error(formatGeminiError(primaryErr));
  }
}
