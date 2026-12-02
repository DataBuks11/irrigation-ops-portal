import * as XLSX from "xlsx";
import type { ChatAttachment } from "@/types/irrigation";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_IMAGE_DIM = 1400;
const MAX_EXTRACTED_CHARS = 24000;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read the selected image."));
    reader.readAsDataURL(file);
  });
}

async function compressImageDataUrl(dataUrl: string, mimeType: string): Promise<string> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return dataUrl;
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const { width, height } = img;
      if (width <= MAX_IMAGE_DIM && height <= MAX_IMAGE_DIM && dataUrl.length < 700_000) {
        resolve(dataUrl);
        return;
      }

      const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(width, height));
      const targetW = Math.max(1, Math.round(width * scale));
      const targetH = Math.max(1, Math.round(height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }

      ctx.drawImage(img, 0, 0, targetW, targetH);
      const outputMime = mimeType === "image/png" ? "image/png" : "image/jpeg";
      const compressed = canvas.toDataURL(outputMime, 0.84);
      resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function parseUploadedFile(file: File): Promise<ChatAttachment> {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(
      `File "${file.name}" exceeds the 10 MB upload limit. Please attach a smaller image or sheet.`
    );
  }

  const lowerName = file.name.toLowerCase();
  const mime = (file.type || "").toLowerCase();
  const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  // 1. Image files (field gauges, logbook photos, screenshots)
  if (
    mime.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif)$/.test(lowerName)
  ) {
    const rawDataUrl = await readFileAsDataUrl(file);
    const optimized = await compressImageDataUrl(rawDataUrl, mime || "image/jpeg");
    return {
      id,
      name: file.name,
      mimeType: mime || "image/jpeg",
      sizeBytes: file.size,
      kind: "image",
      previewUrl: optimized,
      imageDataUrl: optimized,
    };
  }

  // 2. Spreadsheets (.xlsx, .xls, .csv, .tsv)
  if (/\.(xlsx|xls|csv|tsv)$/.test(lowerName)) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: "array" });
    const sheetTexts: string[] = [];

    for (const sheetName of workbook.SheetNames.slice(0, 5)) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;
      const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
      const lines = csv.split(/\r?\n/).slice(0, 200);
      if (lines.length > 0) {
        sheetTexts.push(`Sheet "${sheetName}":\n${lines.join("\n")}`);
      }
    }

    const combined = sheetTexts.join("\n\n").slice(0, MAX_EXTRACTED_CHARS);
    if (!combined.trim()) {
      throw new Error(`Spreadsheet "${file.name}" appears empty.`);
    }

    return {
      id,
      name: file.name,
      mimeType: mime || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      sizeBytes: file.size,
      kind: "spreadsheet",
      extractedText: combined,
    };
  }

  // 3. Text / Log / JSON documents
  if (
    mime.startsWith("text/") ||
    mime === "application/json" ||
    /\.(txt|log|md|json)$/.test(lowerName)
  ) {
    const rawText = (await file.text()).slice(0, MAX_EXTRACTED_CHARS);
    if (!rawText.trim()) {
      throw new Error(`File "${file.name}" appears empty.`);
    }

    return {
      id,
      name: file.name,
      mimeType: mime || "text/plain",
      sizeBytes: file.size,
      kind: "document",
      extractedText: rawText,
    };
  }

  throw new Error(
    `Unsupported file format for "${file.name}". Please upload an image (JPG, PNG, WEBP), spreadsheet (.xlsx, .xls, .csv), or text file (.txt, .json).`
  );
}
