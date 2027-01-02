/// <reference types="vite/client" />
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface RenderedPdfPage {
  pageNumber: number;
  widthMm: number;
  heightMm: number;
  widthPx: number;
  heightPx: number;
  dataUrl: string;
}

export async function renderPdfBlobToPages(
  blob: Blob,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal
): Promise<RenderedPdfPage[]> {
  const buffer = await blob.arrayBuffer();
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
  });

  if (signal) {
    const abortHandler = () => {
      try {
        loadingTask.destroy();
      } catch {
        // Ignore cleanup errors
      }
    };
    signal.addEventListener('abort', abortHandler, { once: true });
  }

  const pdf = await loadingTask.promise;
  const pages: RenderedPdfPage[] = [];

  try {
    const total = pdf.numPages;
    for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const page = await pdf.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });

      // Convert PDF points (72 pt/in) to millimeters for accurate @page sizing
      const widthMm = (baseViewport.width * 25.4) / 72;
      const heightMm = (baseViewport.height * 25.4) / 72;

      // Render at high resolution (~1800-2200px longest side) for crisp preview + print
      const longestPt = Math.max(baseViewport.width, baseViewport.height, 1);
      const renderScale = Math.min(3.2, Math.max(2.0, 1950 / longestPt));
      const renderViewport = page.getViewport({ scale: renderScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(renderViewport.width);
      canvas.height = Math.ceil(renderViewport.height);

      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) {
        throw new Error('Contexto 2D indisponível para renderizar o PDF.');
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvas,
        canvasContext: ctx,
        viewport: renderViewport,
      }).promise;

      const dataUrl = canvas.toDataURL('image/png');
      pages.push({
        pageNumber,
        widthMm,
        heightMm,
        widthPx: canvas.width,
        heightPx: canvas.height,
        dataUrl,
      });

      // Release canvas backing memory promptly
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
      onProgress?.(pageNumber, total);
    }
  } finally {
    try {
      await pdf.cleanup();
      await loadingTask.destroy();
    } catch {
      // Ignore cleanup errors
    }
  }

  return pages;
}
