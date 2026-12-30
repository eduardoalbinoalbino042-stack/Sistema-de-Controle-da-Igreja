export type SideFlapMode = 'both' | 'right-only';
export type FaceOrder = 'front-left' | 'back-left';
export type BottomFlapSize = 0 | 1.0 | 1.5;
export type ImageFitMode = 'cover' | 'contain';
export type TextColorMode = 'dark' | 'light';
export type VerseFontStyle = 'script' | 'serif' | 'sans';

export interface Point2D {
  x: number;
  y: number;
}

export interface RectCm {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LineSegmentCm {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface AuditRow {
  label: string;
  formula: string;
  valueCm: string;
  limitCm: string;
  status: 'ok' | 'tight' | 'overflow';
}

export interface LayerVisibility {
  images: boolean;
  texts: boolean;
  logo: boolean;
  cutLines: boolean;
  foldLines: boolean;
  dimensions: boolean;
  flapLabels: boolean;
  printerMargin: boolean;
  gridCm: boolean;
  rulers: boolean;
  calibrationBar: boolean;
}

export interface EnvelopeConfig {
  panelWidthCm: number;
  panelHeightCm: number;
  sideFlapCm: number;
  topFlapCm: number;
  bottomFlapCm: number;
  sideFlapMode: SideFlapMode;
  faceOrder: FaceOrder;
  marginLeftCm: number;

  frontImageDataUrl: string | null;
  backImageDataUrl: string | null;
  logoDataUrl: string | null;
  frontImageFit: ImageFitMode;
  backImageFit: ImageFitMode;
  frontLogoSizeCm: number;
  backLogoSizeCm: number;
  mirrorBackTopOnFlap: boolean;

  anoText: string;
  nomeText: string;
  verseText: string;
  verseRefText: string;
  verseFontStyle: VerseFontStyle;
  backTitleText: string;
  backSubtitleText: string;

  textColorMode: TextColorMode;
  textShadowEnabled: boolean;
  headerBgEnabled: boolean;
  headerBgColor: string;
  headerBgOpacity: number;
}

export interface EnvelopeGeometryInput {
  panelWidthCm: number;
  panelHeightCm: number;
  sideFlapCm: number;
  topFlapCm: number;
  sideFlapMode: SideFlapMode;
  bottomFlapCm: number;
  faceOrder: FaceOrder;
  marginLeftCm: number;
}

export interface EnvelopeGeometry {
  sheetW: number;
  sheetH: number;
  panelW: number;
  panelH: number;
  sideFlapW: number;
  topFlapH: number;
  bottomFlapH: number;
  totalW: number;
  totalH: number;
  marginLeft: number;
  marginRight: number;
  maxMarginLeft: number;
  topY: number;

  leftFlapRect: RectCm | null;
  rightFlapRect: RectCm;
  topFlapRect: RectCm;
  bottomFlapRect: RectCm | null;

  leftPanelRect: RectCm;
  rightPanelRect: RectCm;
  frontRect: RectCm;
  backRect: RectCm;

  leftFlapPoly: Point2D[] | null;
  rightFlapPoly: Point2D[];
  topFlapPoly: Point2D[];
  bottomFlapPoly: Point2D[] | null;

  foldSegments: LineSegmentCm[];
  cutPathD: string;

  auditRows: AuditRow[];
  warnings: string[];
}

export const A4_LANDSCAPE_W_CM = 29.7;
export const A4_LANDSCAPE_H_CM = 21.0;

export function formatCmFixed(value: number, decimals = 1): string {
  return `${value.toFixed(decimals).replace('.', ',')} cm`;
}

export function polygonToPointsAttr(points: Point2D[]): string {
  return points.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' ');
}

function fmtPt(p: Point2D): string {
  return `${p.x.toFixed(3)} ${p.y.toFixed(3)}`;
}

export function computeEnvelopeGeometry(input: EnvelopeGeometryInput): EnvelopeGeometry {
  const sheetW = A4_LANDSCAPE_W_CM;
  const sheetH = A4_LANDSCAPE_H_CM;

  const panelW = Math.max(4.0, Math.min(14.5, input.panelWidthCm));
  const panelH = Math.max(6.0, Math.min(20.5, input.panelHeightCm));
  const sideFlapW = Math.max(0.4, Math.min(4.0, input.sideFlapCm));
  const topFlapH = Math.max(0.5, Math.min(6.0, input.topFlapCm));
  const bottomFlapH = Math.max(0, Math.min(5.0, input.bottomFlapCm));

  const hasLeftFlap = input.sideFlapMode === 'both';
  const leftFlapWidthActual = hasLeftFlap ? sideFlapW : 0;

  const totalW = leftFlapWidthActual + panelW + panelW + sideFlapW;
  const totalH = topFlapH + panelH + bottomFlapH;

  const maxMarginLeft = Math.max(0, Math.round((sheetW - totalW) * 100) / 100);
  const marginLeft = Math.max(0, Math.min(maxMarginLeft, input.marginLeftCm));
  const marginRight = Math.max(0, sheetW - totalW - marginLeft);

  // Vertically center inside A4 sheet
  const topY = Math.max(0, (sheetH - totalH) / 2);
  const bodyY = topY + topFlapH;

  const leftPanelX = marginLeft + leftFlapWidthActual;
  const rightPanelX = leftPanelX + panelW;

  const leftPanelRect: RectCm = { x: leftPanelX, y: bodyY, w: panelW, h: panelH };
  const rightPanelRect: RectCm = { x: rightPanelX, y: bodyY, w: panelW, h: panelH };

  const frontRect = input.faceOrder === 'front-left' ? leftPanelRect : rightPanelRect;
  const backRect = input.faceOrder === 'front-left' ? rightPanelRect : leftPanelRect;

  // Top closure flap goes on the Front panel
  const topFlapRect: RectCm = {
    x: frontRect.x,
    y: topY,
    w: panelW,
    h: topFlapH,
  };

  // Bottom glue flap goes under the Left panel (or Front panel if desired — kept aligned with frontRect for seamless pocket fold)
  const bottomFlapRect: RectCm | null =
    bottomFlapH > 0.01
      ? {
          x: frontRect.x,
          y: bodyY + panelH,
          w: panelW,
          h: bottomFlapH,
        }
      : null;

  const leftFlapRect: RectCm | null = hasLeftFlap
    ? {
        x: marginLeft,
        y: bodyY,
        w: sideFlapW,
        h: panelH,
      }
    : null;

  const rightFlapRect: RectCm = {
    x: rightPanelX + panelW,
    y: bodyY,
    w: sideFlapW,
    h: panelH,
  };

  // Chamfer amounts for clean folding
  const sideChamfer = Math.min(0.65, sideFlapW * 0.42, panelH * 0.08);
  const topChamfer = Math.min(0.55, topFlapH * 0.35, panelW * 0.06);
  const bottomChamfer = Math.min(0.5, bottomFlapH * 0.35, panelW * 0.06);

  const leftFlapPoly: Point2D[] | null = leftFlapRect
    ? [
        { x: leftFlapRect.x + leftFlapRect.w, y: leftFlapRect.y },
        { x: leftFlapRect.x, y: leftFlapRect.y + sideChamfer },
        { x: leftFlapRect.x, y: leftFlapRect.y + leftFlapRect.h - sideChamfer },
        { x: leftFlapRect.x + leftFlapRect.w, y: leftFlapRect.y + leftFlapRect.h },
      ]
    : null;

  const rightFlapPoly: Point2D[] = [
    { x: rightFlapRect.x, y: rightFlapRect.y },
    { x: rightFlapRect.x + rightFlapRect.w, y: rightFlapRect.y + sideChamfer },
    { x: rightFlapRect.x + rightFlapRect.w, y: rightFlapRect.y + rightFlapRect.h - sideChamfer },
    { x: rightFlapRect.x, y: rightFlapRect.y + rightFlapRect.h },
  ];

  const topFlapPoly: Point2D[] = [
    { x: topFlapRect.x, y: topFlapRect.y + topFlapRect.h },
    { x: topFlapRect.x + topChamfer, y: topFlapRect.y },
    { x: topFlapRect.x + topFlapRect.w - topChamfer, y: topFlapRect.y },
    { x: topFlapRect.x + topFlapRect.w, y: topFlapRect.y + topFlapRect.h },
  ];

  const bottomFlapPoly: Point2D[] | null = bottomFlapRect
    ? [
        { x: bottomFlapRect.x, y: bottomFlapRect.y },
        { x: bottomFlapRect.x + bottomFlapRect.w, y: bottomFlapRect.y },
        { x: bottomFlapRect.x + bottomFlapRect.w - bottomChamfer, y: bottomFlapRect.y + bottomFlapRect.h },
        { x: bottomFlapRect.x + bottomChamfer, y: bottomFlapRect.y + bottomFlapRect.h },
      ]
    : null;

  // Build continuous outer cut outline path walking clockwise from left-panel top-left
  const pts: Point2D[] = [];
  const startX = leftPanelX;
  const startY = bodyY;
  pts.push({ x: startX, y: startY });

  if (input.faceOrder === 'front-left') {
    // Top flap on left panel
    pts.push({ x: topFlapRect.x + topChamfer, y: topFlapRect.y });
    pts.push({ x: topFlapRect.x + topFlapRect.w - topChamfer, y: topFlapRect.y });
    pts.push({ x: topFlapRect.x + topFlapRect.w, y: bodyY });
    // Right panel top edge
    pts.push({ x: rightPanelX + panelW, y: bodyY });
  } else {
    // Left panel top edge
    pts.push({ x: rightPanelX, y: bodyY });
    // Top flap on right panel
    pts.push({ x: topFlapRect.x + topChamfer, y: topFlapRect.y });
    pts.push({ x: topFlapRect.x + topFlapRect.w - topChamfer, y: topFlapRect.y });
    pts.push({ x: topFlapRect.x + topFlapRect.w, y: bodyY });
  }

  // Right flap
  pts.push({ x: rightFlapRect.x + rightFlapRect.w, y: rightFlapRect.y + sideChamfer });
  pts.push({ x: rightFlapRect.x + rightFlapRect.w, y: rightFlapRect.y + rightFlapRect.h - sideChamfer });
  pts.push({ x: rightFlapRect.x, y: bodyY + panelH });

  if (input.faceOrder === 'front-left') {
    // Bottom of right panel
    pts.push({ x: rightPanelX, y: bodyY + panelH });
    // Bottom flap under left panel
    if (bottomFlapRect) {
      pts.push({ x: bottomFlapRect.x + bottomFlapRect.w - bottomChamfer, y: bottomFlapRect.y + bottomFlapRect.h });
      pts.push({ x: bottomFlapRect.x + bottomChamfer, y: bottomFlapRect.y + bottomFlapRect.h });
    }
    pts.push({ x: leftPanelX, y: bodyY + panelH });
  } else {
    // Bottom flap under right panel
    if (bottomFlapRect) {
      pts.push({ x: bottomFlapRect.x + bottomFlapRect.w - bottomChamfer, y: bottomFlapRect.y + bottomFlapRect.h });
      pts.push({ x: bottomFlapRect.x + bottomChamfer, y: bottomFlapRect.y + bottomFlapRect.h });
    }
    pts.push({ x: rightPanelX, y: bodyY + panelH });
    pts.push({ x: leftPanelX, y: bodyY + panelH });
  }

  // Left flap (if present)
  if (leftFlapRect) {
    pts.push({ x: leftFlapRect.x, y: leftFlapRect.y + leftFlapRect.h - sideChamfer });
    pts.push({ x: leftFlapRect.x, y: leftFlapRect.y + sideChamfer });
  }

  const cutPathD = `M ${pts.map(fmtPt).join(' L ')} Z`;

  // Fold lines between panels and flaps
  const foldSegments: LineSegmentCm[] = [
    // Center fold between Frente and Verso
    { x1: rightPanelX, y1: bodyY, x2: rightPanelX, y2: bodyY + panelH },
    // Right flap fold
    { x1: rightFlapRect.x, y1: bodyY, x2: rightFlapRect.x, y2: bodyY + panelH },
    // Top flap fold
    { x1: topFlapRect.x, y1: bodyY, x2: topFlapRect.x + topFlapRect.w, y2: bodyY },
  ];

  if (leftFlapRect) {
    foldSegments.push({ x1: leftPanelX, y1: bodyY, x2: leftPanelX, y2: bodyY + panelH });
  }
  if (bottomFlapRect) {
    foldSegments.push({ x1: bottomFlapRect.x, y1: bodyY + panelH, x2: bottomFlapRect.x + bottomFlapRect.w, y2: bodyY + panelH });
  }

  const wStatus: AuditRow['status'] =
    totalW > sheetW + 0.01 ? 'overflow' : sheetW - totalW < 1.0 ? 'tight' : 'ok';
  const hStatus: AuditRow['status'] =
    totalH > sheetH + 0.01 ? 'overflow' : sheetH - totalH < 0.8 ? 'tight' : 'ok';
  const topMarginStatus: AuditRow['status'] =
    topY < 0.01 ? 'overflow' : topY < 0.4 ? 'tight' : 'ok';

  const auditRows: AuditRow[] = [
    {
      label: 'Largura total do molde',
      formula: hasLeftFlap
        ? `${formatCmFixed(sideFlapW, 1)} + 2×${formatCmFixed(panelW, 1)} + ${formatCmFixed(sideFlapW, 1)}`
        : `2×${formatCmFixed(panelW, 1)} + ${formatCmFixed(sideFlapW, 1)}`,
      valueCm: formatCmFixed(totalW, 1),
      limitCm: formatCmFixed(sheetW, 1),
      status: wStatus,
    },
    {
      label: 'Altura total do molde',
      formula: bottomFlapH > 0.01
        ? `${formatCmFixed(topFlapH, 1)} + ${formatCmFixed(panelH, 1)} + ${formatCmFixed(bottomFlapH, 1)}`
        : `${formatCmFixed(topFlapH, 1)} + ${formatCmFixed(panelH, 1)}`,
      valueCm: formatCmFixed(totalH, 1),
      limitCm: formatCmFixed(sheetH, 1),
      status: hStatus,
    },
    {
      label: 'Margens laterais (E / D)',
      formula: `${formatCmFixed(marginLeft, 1)} / ${formatCmFixed(marginRight, 1)}`,
      valueCm: formatCmFixed(marginLeft + marginRight, 1),
      limitCm: '≥ 1,0 cm ideal',
      status: marginLeft < 0.4 || marginRight < 0.4 ? 'tight' : 'ok',
    },
    {
      label: 'Margens verticais (Sup / Inf)',
      formula: `2 × ${formatCmFixed(topY, 1)}`,
      valueCm: formatCmFixed(topY, 1),
      limitCm: '≥ 0,4 cm ideal',
      status: topMarginStatus,
    },
  ];

  const warnings: string[] = [];
  if (totalW > sheetW + 0.01) {
    warnings.push(
      `A largura total (${formatCmFixed(totalW, 1)}) ultrapassa a folha A4 (${formatCmFixed(sheetW, 1)}). Reduza a escala, a largura ou as abas laterais.`
    );
  }
  if (totalH > sheetH + 0.01) {
    warnings.push(
      `A altura total (${formatCmFixed(totalH, 1)}) ultrapassa a folha A4 (${formatCmFixed(sheetH, 1)}). Reduza a altura ou as tampas.`
    );
  }
  if (warnings.length === 0 && (marginLeft < 0.35 || marginRight < 0.35 || topY < 0.35)) {
    warnings.push(
      'As margens estão bem próximas da borda da folha A4. Verifique se sua impressora suporta impressão sem margens.'
    );
  }

  return {
    sheetW,
    sheetH,
    panelW,
    panelH,
    sideFlapW,
    topFlapH,
    bottomFlapH,
    totalW,
    totalH,
    marginLeft,
    marginRight,
    maxMarginLeft,
    topY,
    leftFlapRect,
    rightFlapRect,
    topFlapRect,
    bottomFlapRect,
    leftPanelRect,
    rightPanelRect,
    frontRect,
    backRect,
    leftFlapPoly,
    rightFlapPoly,
    topFlapPoly,
    bottomFlapPoly,
    foldSegments,
    cutPathD,
    auditRows,
    warnings,
  };
}
