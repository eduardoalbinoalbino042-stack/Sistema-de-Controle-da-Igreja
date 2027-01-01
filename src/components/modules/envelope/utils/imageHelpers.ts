export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore cleanup errors
    }
  }, 1500);
}

export function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.replace('#', '').trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  const a = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 1));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export async function ensureDataUrl(src: string | null): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:')) return src;
  try {
    const resp = await fetch(src);
    if (!resp.ok) return src;
    const blob = await resp.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Invalid data URL'));
      };
      reader.onerror = () => reject(reader.error || new Error('Failed reading blob'));
      reader.readAsDataURL(blob);
    });
  } catch {
    return src;
  }
}

export async function rotateImageDataUrl(src: string, dir: 'ccw' | 'cw'): Promise<string> {
  const resolved = (await ensureDataUrl(src)) || src;
  return await new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalHeight || img.height;
      canvas.height = img.naturalWidth || img.width;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas 2D indisponível'));
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(dir === 'cw' ? Math.PI / 2 : -Math.PI / 2);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Falha ao carregar imagem para girar'));
    img.src = resolved;
  });
}

export async function splitSpreadImageDataUrl(
  src: string,
  panelWidthCm: number,
  panelHeightCm: number,
  fit: 'cover' | 'contain' = 'cover'
): Promise<{ leftDataUrl: string; rightDataUrl: string }> {
  const resolved = (await ensureDataUrl(src)) || src;
  return await new Promise<{ leftDataUrl: string; rightDataUrl: string }>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      if (!iw || !ih) {
        reject(new Error('Dimensões da imagem inválidas'));
        return;
      }

      const panelRatio = Math.max(0.2, (panelWidthCm || 11) / (panelHeightCm || 17));
      let spreadH = Math.min(3200, Math.max(1600, ih));
      let halfW = Math.round(spreadH * panelRatio);
      let spreadW = halfW * 2;
      if (spreadW > 4800) {
        const scale = 4800 / spreadW;
        halfW = Math.round(halfW * scale);
        spreadW = halfW * 2;
        spreadH = Math.round(spreadH * scale);
      }

      const fullCanvas = document.createElement('canvas');
      fullCanvas.width = spreadW;
      fullCanvas.height = spreadH;
      const fctx = fullCanvas.getContext('2d');
      if (!fctx) {
        reject(new Error('Canvas 2D indisponível'));
        return;
      }

      const imgRatio = iw / ih;
      const spreadRatio = spreadW / spreadH;
      let drawW = spreadW;
      let drawH = spreadH;

      if (fit === 'cover') {
        if (imgRatio > spreadRatio) {
          drawH = spreadH;
          drawW = spreadH * imgRatio;
        } else {
          drawW = spreadW;
          drawH = spreadW / imgRatio;
        }
      } else {
        if (imgRatio > spreadRatio) {
          drawW = spreadW;
          drawH = spreadW / imgRatio;
        } else {
          drawH = spreadH;
          drawW = spreadH * imgRatio;
        }
      }

      fctx.imageSmoothingEnabled = true;
      fctx.imageSmoothingQuality = 'high';
      const drawX = (spreadW - drawW) / 2;
      const drawY = (spreadH - drawH) / 2;
      fctx.drawImage(img, drawX, drawY, drawW, drawH);

      const leftCanvas = document.createElement('canvas');
      leftCanvas.width = halfW;
      leftCanvas.height = spreadH;
      const lctx = leftCanvas.getContext('2d');

      const rightCanvas = document.createElement('canvas');
      rightCanvas.width = halfW;
      rightCanvas.height = spreadH;
      const rctx = rightCanvas.getContext('2d');

      if (!lctx || !rctx) {
        reject(new Error('Canvas 2D indisponível'));
        return;
      }

      lctx.imageSmoothingEnabled = true;
      lctx.imageSmoothingQuality = 'high';
      rctx.imageSmoothingEnabled = true;
      rctx.imageSmoothingQuality = 'high';
      lctx.drawImage(fullCanvas, 0, 0, halfW, spreadH, 0, 0, halfW, spreadH);
      rctx.drawImage(fullCanvas, halfW, 0, halfW, spreadH, 0, 0, halfW, spreadH);

      resolve({
        leftDataUrl: leftCanvas.toDataURL('image/png'),
        rightDataUrl: rightCanvas.toDataURL('image/png'),
      });
    };
    img.onerror = () => reject(new Error('Falha ao processar imagem inteira'));
    img.src = resolved;
  });
}

function applyGentleSharpen(ctx: CanvasRenderingContext2D, w: number, h: number, amount = 0.09): void {
  const imageData = ctx.getImageData(0, 0, w, h);
  const src = imageData.data;
  const out = new Uint8ClampedArray(src.length);
  const centerWeight = 1 + 4 * amount;

  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      const idx = (rowOff + x) * 4;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
        out[idx] = src[idx];
        out[idx + 1] = src[idx + 1];
        out[idx + 2] = src[idx + 2];
        out[idx + 3] = src[idx + 3];
        continue;
      }

      const up = idx - w * 4;
      const down = idx + w * 4;
      const left = idx - 4;
      const right = idx + 4;

      for (let c = 0; c < 3; c++) {
        const val =
          src[idx + c] * centerWeight -
          (src[up + c] + src[down + c] + src[left + c] + src[right + c]) * amount;
        out[idx + c] = val < 0 ? 0 : val > 255 ? 255 : val;
      }
      out[idx + 3] = src[idx + 3];
    }
  }

  imageData.data.set(out);
  ctx.putImageData(imageData, 0, 0);
}

/**
 * Automatically optimizes an image for ultra-crisp A4 print output:
 * - Preserves full native resolution for already high-res artwork (up to 4800px).
 * - Smoothly upscales lower-resolution images with high-quality resampling and
 *   a gentle edge-preserving sharpen filter, outputting lossless PNG.
 */
export async function enhanceImageDataUrlForPrint(
  src: string,
  targetMinLongEdge = 2400,
  maxLongEdge = 4800
): Promise<string> {
  const resolved = (await ensureDataUrl(src)) || src;
  return await new Promise<string>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      if (!iw || !ih) {
        resolve(resolved);
        return;
      }

      const longEdge = Math.max(iw, ih);
      let scale = 1;
      if (longEdge < targetMinLongEdge) {
        scale = Math.min(2.5, targetMinLongEdge / longEdge);
      } else if (longEdge > maxLongEdge) {
        scale = maxLongEdge / longEdge;
      }

      const tw = Math.round(iw * scale);
      const th = Math.round(ih * scale);

      // If already crisp and within bounds, keep original lossless/native data directly
      if (scale === 1 && longEdge >= targetMinLongEdge) {
        resolve(resolved);
        return;
      }

      const canvas = document.createElement('canvas');
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(resolved);
        return;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, tw, th);

      if (scale > 1.05 && tw * th <= 8_000_000) {
        try {
          applyGentleSharpen(ctx, tw, th, scale > 1.5 ? 0.11 : 0.08);
        } catch {
          // Ignore canvas readback restriction (tainted CORS image)
        }
      }

      try {
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(resolved);
      }
    };
    img.onerror = () => resolve(resolved);
    img.src = resolved;
  });
}
