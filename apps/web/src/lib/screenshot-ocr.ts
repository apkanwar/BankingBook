import type { OcrLine } from "@bankingbook/core";

/**
 * Read the text in a screenshot, in the browser. The image never leaves the
 * device: Tesseract runs as WebAssembly in a worker, and only its engine and
 * English model are fetched (once, then cached by the browser).
 */

type TesseractWorker = Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>>;
let worker: Promise<TesseractWorker> | null = null;

function getWorker(): Promise<TesseractWorker> {
  // Loaded on first use so the OCR engine isn't in the main bundle.
  worker ??= import("tesseract.js").then(async ({ createWorker, PSM }) => {
    const w = await createWorker("eng");
    // App screens are scattered labels, not paragraphs.
    await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    return w;
  });
  worker.catch(() => {
    worker = null;
  });
  return worker;
}

/** Grayscale, and invert dark-mode screenshots: Tesseract wants dark text on light. */
async function prepare(file: Blob): Promise<{ canvas: HTMLCanvasElement; height: number }> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Could not read that image.");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = img.data;
  let sum = 0;
  for (let i = 0; i < px.length; i += 4) {
    const g = 0.299 * px[i]! + 0.587 * px[i + 1]! + 0.114 * px[i + 2]!;
    px[i] = px[i + 1] = px[i + 2] = g;
    sum += g;
  }
  if (sum / (px.length / 4) < 128) {
    for (let i = 0; i < px.length; i += 4) {
      px[i] = px[i + 1] = px[i + 2] = 255 - px[i]!;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { canvas, height: canvas.height };
}

export async function readScreenshot(file: Blob): Promise<{ lines: OcrLine[]; height: number }> {
  const [{ canvas, height }, w] = await Promise.all([prepare(file), getWorker()]);
  const { data } = await w.recognize(canvas, {}, { blocks: true });
  const lines: OcrLine[] = [];
  for (const block of data.blocks ?? []) {
    for (const para of block.paragraphs) {
      for (const line of para.lines) {
        if (line.confidence < 30 || !line.text.trim()) continue;
        lines.push({
          text: line.text.trim(),
          x: line.bbox.x0,
          y: line.bbox.y0,
          width: line.bbox.x1 - line.bbox.x0,
          height: line.bbox.y1 - line.bbox.y0,
        });
      }
    }
  }
  return { lines, height };
}
