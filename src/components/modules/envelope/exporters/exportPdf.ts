import { jsPDF } from 'jspdf';
import { openPdfPreview } from '../../../../lib/printPreviewStore';
import { EnvelopeConfig, EnvelopeGeometry, LayerVisibility } from '../geometry/envelopeMath';
import { ensureDataUrl } from '../utils/imageHelpers';

export async function inlineSvgImages(svgEl: SVGSVGElement): Promise<SVGSVGElement> {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  clone.setAttribute('width', '297mm');
  clone.setAttribute('height', '210mm');

  const images = Array.from(clone.querySelectorAll('image'));
  await Promise.all(
    images.map(async (img) => {
      const href = img.getAttribute('href') || img.getAttribute('xlink:href');
      if (!href || href.startsWith('data:')) return;
      const dataUrl = await ensureDataUrl(href);
      if (dataUrl) {
        img.setAttribute('href', dataUrl);
        img.removeAttribute('xlink:href');
      }
    })
  );

  return clone;
}

export async function renderSvgElementToDataUrl(
  svgEl: SVGSVGElement,
  dpi = 220,
  format: 'image/png' | 'image/jpeg' = 'image/png',
  quality = 0.92
): Promise<string> {
  const clone = await inlineSvgImages(svgEl);
  const pxW = Math.round((297 / 25.4) * dpi);
  const pxH = Math.round((210 / 25.4) * dpi);
  clone.setAttribute('width', `${pxW}`);
  clone.setAttribute('height', `${pxH}`);

  const serialized = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${serialized}`], {
    type: 'image/svg+xml;charset=utf-8',
  });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Falha ao rasterizar SVG do envelope.'));
      el.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = pxW;
    canvas.height = pxH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Contexto 2D indisponível.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pxW, pxH);
    ctx.drawImage(img, 0, 0, pxW, pxH);
    return format === 'image/jpeg'
      ? canvas.toDataURL('image/jpeg', quality)
      : canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

export async function renderEnvelopeSvgToDataUrl(
  svgId = 'envelope-print-svg',
  dpi = 400
): Promise<string> {
  const svgEl = document.getElementById(svgId) as unknown as SVGSVGElement | null;
  if (!svgEl) {
    throw new Error('Molde SVG não encontrado para exportação.');
  }
  return renderSvgElementToDataUrl(svgEl, dpi, 'image/png');
}

export async function exportEnvelopePdf(
  config: EnvelopeConfig,
  _geo: EnvelopeGeometry,
  _layers: LayerVisibility,
  mode: 'preview' | 'download' = 'preview'
): Promise<void> {
  const imgDataUrl = await renderEnvelopeSvgToDataUrl('envelope-print-svg', 400);
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  pdf.addImage(imgDataUrl, 'PNG', 0, 0, 297, 210, undefined, 'SLOW');

  const safeName = (config.nomeText || 'molde')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '');
  const fileName = `envelope-dizimo-a4-${safeName || 'igreja'}.pdf`;

  if (mode === 'download') {
    pdf.save(fileName);
    return;
  }

  const blob = pdf.output('blob');
  openPdfPreview({
    title: 'Envelope de Dízimo A4 (100%)',
    subtitle: 'Folha A4 paisagem (29,7 × 21,0 cm) — imprima em escala real 100%, sem ajustar à página.',
    blob,
    fileName,
  });
}
