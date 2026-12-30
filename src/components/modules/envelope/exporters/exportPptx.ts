import PptxGenJS from 'pptxgenjs';
import { CLEAN_PALETTE } from '../constants/assets';
import { EnvelopeConfig, EnvelopeGeometry, LayerVisibility } from '../geometry/envelopeMath';
import { ensureDataUrl } from '../utils/imageHelpers';

const CM_TO_IN = 1 / 2.54;

function cm(v: number): number {
  return Math.round(v * CM_TO_IN * 1000) / 1000;
}

function stripHash(hex: string): string {
  return hex.replace('#', '').toUpperCase().slice(0, 6);
}

export async function exportEnvelopePptx(
  config: EnvelopeConfig,
  geo: EnvelopeGeometry,
  layers: LayerVisibility
): Promise<void> {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'A4_LANDSCAPE', width: cm(29.7), height: cm(21.0) });
  pptx.layout = 'A4_LANDSCAPE';
  pptx.title = 'Molde de Envelope de Dízimo A4 (29,7 × 21,0 cm)';

  const slide = pptx.addSlide();
  slide.background = { color: 'FFFFFF' };

  const [frontImg, backImg, logoImg] = await Promise.all([
    layers.images ? ensureDataUrl(config.frontImageDataUrl) : Promise.resolve(null),
    layers.images ? ensureDataUrl(config.backImageDataUrl) : Promise.resolve(null),
    layers.logo ? ensureDataUrl(config.logoDataUrl) : Promise.resolve(null),
  ]);

  const flapFill = stripHash(CLEAN_PALETTE.flapFillHex);
  const cutColor = stripHash(CLEAN_PALETTE.cutHex);
  const foldColor = stripHash(CLEAN_PALETTE.foldHex);
  const textColor = stripHash(
    config.textColorMode === 'light' ? CLEAN_PALETTE.textLightHex : CLEAN_PALETTE.textDarkHex
  );
  const mutedTextColor = stripHash(
    config.textColorMode === 'light' ? CLEAN_PALETTE.textMutedLightHex : CLEAN_PALETTE.textMutedDarkHex
  );

  // Flaps
  if (geo.leftFlapRect) {
    slide.addShape(pptx.ShapeType.rect, {
      x: cm(geo.leftFlapRect.x),
      y: cm(geo.leftFlapRect.y),
      w: cm(geo.leftFlapRect.w),
      h: cm(geo.leftFlapRect.h),
      fill: { color: flapFill },
      line: layers.cutLines ? { color: cutColor, width: 0.5 } : { type: 'none' },
    });
  }

  slide.addShape(pptx.ShapeType.rect, {
    x: cm(geo.rightFlapRect.x),
    y: cm(geo.rightFlapRect.y),
    w: cm(geo.rightFlapRect.w),
    h: cm(geo.rightFlapRect.h),
    fill: { color: flapFill },
    line: layers.cutLines ? { color: cutColor, width: 0.5 } : { type: 'none' },
  });

  slide.addShape(pptx.ShapeType.rect, {
    x: cm(geo.topFlapRect.x),
    y: cm(geo.topFlapRect.y),
    w: cm(geo.topFlapRect.w),
    h: cm(geo.topFlapRect.h),
    fill: { color: flapFill },
    line: layers.cutLines ? { color: cutColor, width: 0.5 } : { type: 'none' },
  });

  if (geo.bottomFlapRect) {
    slide.addShape(pptx.ShapeType.rect, {
      x: cm(geo.bottomFlapRect.x),
      y: cm(geo.bottomFlapRect.y),
      w: cm(geo.bottomFlapRect.w),
      h: cm(geo.bottomFlapRect.h),
      fill: { color: flapFill },
      line: layers.cutLines ? { color: cutColor, width: 0.5 } : { type: 'none' },
    });
  }

  // Front Panel
  const f = geo.frontRect;
  slide.addShape(pptx.ShapeType.rect, {
    x: cm(f.x),
    y: cm(f.y),
    w: cm(f.w),
    h: cm(f.h),
    fill: { color: 'FFFFFF' },
    line: layers.cutLines ? { color: cutColor, width: 0.5 } : { type: 'none' },
  });

  if (frontImg && frontImg.startsWith('data:')) {
    slide.addImage({
      data: frontImg,
      x: cm(f.x),
      y: cm(f.y),
      w: cm(f.w),
      h: cm(f.h),
      sizing: { type: config.frontImageFit === 'cover' ? 'cover' : 'contain', w: cm(f.w), h: cm(f.h) },
    });
  }

  if (logoImg && logoImg.startsWith('data:')) {
    const fl = Math.min(config.frontLogoSizeCm, f.w * 0.92, f.h * 0.92);
    slide.addImage({
      data: logoImg,
      x: cm(f.x + (f.w - fl) / 2),
      y: cm(f.y + (f.h - fl) / 2),
      w: cm(fl),
      h: cm(fl),
      sizing: { type: 'contain', w: cm(fl), h: cm(fl) },
    });
  }

  if (layers.texts) {
    if (config.headerBgEnabled) {
      const bgW = Math.max(2, f.w - 2.0);
      const bgH = config.nomeText.trim() ? 2.05 : 1.0;
      slide.addShape(pptx.ShapeType.roundRect, {
        x: cm(f.x + (f.w - bgW) / 2),
        y: cm(f.y + 0.68),
        w: cm(bgW),
        h: cm(bgH),
        fill: {
          color: stripHash(config.headerBgColor),
          transparency: Math.round((1 - config.headerBgOpacity) * 100),
        },
        line: { type: 'none' },
        rectRadius: 0.12,
      });
    }

    slide.addText(config.anoText.trim() ? `ANO ${config.anoText.trim()}` : 'ANO', {
      x: cm(f.x + 0.5),
      y: cm(f.y + 0.8),
      w: cm(f.w - 1.0),
      h: cm(0.85),
      fontFace: 'Cinzel',
      fontSize: 16,
      bold: true,
      color: textColor,
      align: 'center',
      valign: 'middle',
    });

    if (config.nomeText.trim()) {
      slide.addText(config.nomeText.trim(), {
        x: cm(f.x + 0.6),
        y: cm(f.y + 1.65),
        w: cm(f.w - 1.2),
        h: cm(0.8),
        fontFace: 'DM Sans',
        fontSize: 12,
        bold: true,
        color: mutedTextColor,
        align: 'center',
        valign: 'middle',
      });
    }

    if (config.verseText.trim()) {
      slide.addText(config.verseText.trim(), {
        x: cm(f.x + 0.7),
        y: cm(f.y + f.h - 3.6),
        w: cm(f.w - 1.4),
        h: cm(2.2),
        fontFace:
          config.verseFontStyle === 'script'
            ? 'Dancing Script'
            : config.verseFontStyle === 'serif'
              ? 'Cormorant Garamond'
              : 'DM Sans',
        fontSize: config.verseFontStyle === 'script' ? 13 : 10,
        italic: config.verseFontStyle === 'serif',
        color: textColor,
        align: 'center',
        valign: 'bottom',
      });
    }

    if (config.verseRefText.trim()) {
      slide.addText(config.verseRefText.trim(), {
        x: cm(f.x + 0.7),
        y: cm(f.y + f.h - 1.35),
        w: cm(f.w - 1.4),
        h: cm(0.65),
        fontFace: 'DM Sans',
        fontSize: 9,
        bold: true,
        color: mutedTextColor,
        align: 'right',
        valign: 'middle',
      });
    }
  }

  // Back Panel
  const b = geo.backRect;
  slide.addShape(pptx.ShapeType.rect, {
    x: cm(b.x),
    y: cm(b.y),
    w: cm(b.w),
    h: cm(b.h),
    fill: { color: 'FFFFFF' },
    line: layers.cutLines ? { color: cutColor, width: 0.5 } : { type: 'none' },
  });

  if (backImg && backImg.startsWith('data:')) {
    slide.addImage({
      data: backImg,
      x: cm(b.x),
      y: cm(b.y),
      w: cm(b.w),
      h: cm(b.h),
      sizing: { type: config.backImageFit === 'cover' ? 'cover' : 'contain', w: cm(b.w), h: cm(b.h) },
    });
  }

  if (logoImg && logoImg.startsWith('data:')) {
    const bl = Math.min(config.backLogoSizeCm, 6.0);
    slide.addImage({
      data: logoImg,
      x: cm(b.x + b.w * (2.8 / 11) - bl / 2),
      y: cm(b.y + b.h / 2 - bl / 2),
      w: cm(bl),
      h: cm(bl),
      rotate: 270,
      sizing: { type: 'contain', w: cm(bl), h: cm(bl) },
    });
  }

  if (layers.texts && config.backTitleText.trim()) {
    slide.addText(config.backTitleText.trim().toUpperCase(), {
      x: cm(b.x + b.w / 2 - 4.8),
      y: cm(b.y + b.h / 2 - 1.8),
      w: cm(9.6),
      h: cm(3.6),
      fontFace: 'Playfair Display',
      fontSize: 48,
      bold: true,
      color: 'C89B2E',
      align: 'center',
      valign: 'middle',
      rotate: 270,
    });
  }

  if (layers.texts && config.backSubtitleText.trim()) {
    slide.addText(config.backSubtitleText.trim(), {
      x: cm(b.x + b.w * (8.15 / 11) - 4.0),
      y: cm(b.y + b.h / 2 - 0.5),
      w: cm(8.0),
      h: cm(1.0),
      fontFace: 'DM Sans',
      fontSize: 12,
      bold: true,
      color: textColor,
      align: 'center',
      valign: 'middle',
      rotate: 270,
    });
  }

  // Fold lines
  if (layers.foldLines) {
    for (const seg of geo.foldSegments) {
      const dx = seg.x2 - seg.x1;
      const dy = seg.y2 - seg.y1;
      slide.addShape(pptx.ShapeType.line, {
        x: cm(seg.x1),
        y: cm(seg.y1),
        w: cm(dx),
        h: cm(dy),
        line: {
          color: foldColor,
          width: 1.0,
          dashType: 'dash',
        },
      });
    }
  }

  const safeName = (config.nomeText || 'molde')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '');
  await pptx.writeFile({ fileName: `molde-envelope-a4-${safeName || 'dizimo'}.pptx` });
}
