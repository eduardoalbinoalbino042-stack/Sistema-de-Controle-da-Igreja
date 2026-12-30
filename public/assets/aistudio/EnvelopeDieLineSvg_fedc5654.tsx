import React, { useId, useMemo } from 'react';
import { CLEAN_PALETTE, VERSE_FONT_FAMILIES } from '../constants/assets';
import {
  EnvelopeConfig,
  EnvelopeGeometry,
  LayerVisibility,
  formatCmFixed,
  polygonToPointsAttr,
} from '../geometry/envelopeMath';

interface EnvelopeDieLineSvgProps {
  config: EnvelopeConfig;
  geo: EnvelopeGeometry;
  layers: LayerVisibility;
  showRulers?: boolean;
  onSelectRegion?: (regionId: string) => void;
  selectedRegion?: string | null;
  svgId?: string;
  className?: string;
}

function wrapTextLines(text: string, maxCharsPerLine: number): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      if ((current + ' ' + word).trim().length <= maxCharsPerLine) {
        current = (current + ' ' + word).trim();
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export const EnvelopeDieLineSvg: React.FC<EnvelopeDieLineSvgProps> = ({
  config,
  geo,
  layers,
  showRulers = false,
  onSelectRegion,
  selectedRegion,
  svgId,
  className = '',
}) => {
  // Unique per-instance SVG IDs prevent hidden print-only SVG defs from breaking screen clipPaths/filters!
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');

  const idGlueHatch = `${uid}-glueHatch`;
  const idGoldGrad = `${uid}-dizimoGoldGrad`;
  const idTextShadow = `${uid}-softTextShadow`;
  const idGoldShadow = `${uid}-goldDropShadow`;
  const idClipFront = `${uid}-clipFront`;
  const idClipBack = `${uid}-clipBack`;
  const idClipTopFlap = `${uid}-clipTopFlap`;
  const idDimTick = `${uid}-dimTick`;
  const idDimStart = `${uid}-dimArrowStart`;
  const idDimEnd = `${uid}-dimArrowEnd`;

  const rulerPad = showRulers ? 1.15 : 0;
  const vbX = -rulerPad;
  const vbY = -rulerPad;
  const vbW = geo.sheetW + rulerPad;
  const vbH = geo.sheetH + rulerPad;

  const verseFontFamily = VERSE_FONT_FAMILIES[config.verseFontStyle];
  const maxVerseChars = config.verseFontStyle === 'script' ? 38 : 34;

  const verseLines = useMemo(
    () => (config.verseText.trim() ? wrapTextLines(config.verseText, maxVerseChars) : []),
    [config.verseText, maxVerseChars]
  );

  const fx = geo.frontRect.x;
  const fy = geo.frontRect.y;
  const fw = geo.frontRect.w;
  const fh = geo.frontRect.h;

  const bx = geo.backRect.x;
  const by = geo.backRect.y;
  const bw = geo.backRect.w;
  const bh = geo.backRect.h;

  const isLightText = config.textColorMode === 'light';
  const mainTextColor = isLightText ? CLEAN_PALETTE.textLightHex : CLEAN_PALETTE.textDarkHex;
  const mutedTextColor = isLightText ? CLEAN_PALETTE.textMutedLightHex : CLEAN_PALETTE.textMutedDarkHex;
  const textShadowFilter = config.textShadowEnabled ? `url(#${idTextShadow})` : undefined;
  const goldShadowFilter = config.textShadowEnabled ? `url(#${idGoldShadow})` : undefined;

  // Proportional scale factor relative to the default 11 x 17 cm envelope
  const s = Math.min(fw / 11, fh / 17);

  // Front vertical stack: 25px on 27px/cm ≈ 0.93 cm from top (scaled proportionally)
  const anoBaselineY = fy + 1.38 * s;
  const nomeBaselineY = fy + 2.35 * s;
  const frontLogoSize = Math.max(0.5, Math.min(18.0, config.frontLogoSizeCm));
  const backLogoSize = Math.max(0.5, Math.min(18.0, config.backLogoSizeCm));

  const logoCenterY = fy + fh / 2;
  const verseRef = config.verseRefText.trim();
  const verseLineH = (config.verseFontStyle === 'script' ? 0.54 : 0.5) * s;
  const verseBottomOffset = (verseRef ? 1.58 : 1.05) * s;
  const verseStartY = fy + fh - verseBottomOffset - Math.max(0, verseLines.length - 1) * verseLineH;
  const verseRefY = fy + fh - 0.92 * s;

  const backTitle = config.backTitleText.trim().toUpperCase();
  const backSub = config.backSubtitleText.trim();
  const heightDimOnRight = geo.marginLeft < 1.15;
  const rightInfoX = geo.rightFlapRect.x + geo.rightFlapRect.w + (heightDimOnRight ? 0.98 : 0.3);
  const showRightInfo = geo.marginRight >= (heightDimOnRight ? 3.2 : 2.3);

  // Top flap mirrors exact TOP 2.0 cm strip of the Back image rotated 180deg (NO translate!)
  const tfx = geo.topFlapRect.x;
  const tfy = geo.topFlapRect.y;
  const tfw = geo.topFlapRect.w;
  const tfh = geo.topFlapRect.h;
  const flapCenterX = tfx + tfw / 2;
  const flapCenterY = tfy + tfh / 2;

  return (
    <svg
      id={svgId}
      xmlns="http://www.w3.org/2000/svg"
      xmlnsXlink="http://www.w3.org/1999/xlink"
      viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
      textRendering="geometricPrecision"
      shapeRendering="geometricPrecision"
      className={className}
      role="img"
      aria-label="Molde planificado A4 paisagem"
    >
      <defs>
        <pattern
          id={idGlueHatch}
          width="0.45"
          height="0.45"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line
            x1="0"
            y1="0"
            x2="0"
            y2="0.45"
            stroke={CLEAN_PALETTE.glueHatchHex}
            strokeWidth="0.028"
            strokeOpacity="0.65"
          />
        </pattern>

        <linearGradient id={idGoldGrad} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FAECAA" />
          <stop offset="30%" stopColor="#E1B54A" />
          <stop offset="56%" stopColor="#B47E1E" />
          <stop offset="82%" stopColor="#E6BD54" />
          <stop offset="100%" stopColor="#F6E191" />
        </linearGradient>

        <filter id={idTextShadow} x="-15%" y="-30%" width="130%" height="160%">
          <feDropShadow dx="0" dy="0.018" stdDeviation="0.022" floodColor="#000000" floodOpacity="0.82" />
        </filter>

        <filter id={idGoldShadow} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0.035" dy="0.045" stdDeviation="0.04" floodColor="#000000" floodOpacity="0.45" />
        </filter>

        <clipPath id={idClipFront} clipPathUnits="userSpaceOnUse">
          <rect x={fx} y={fy} width={fw} height={fh} />
        </clipPath>
        <clipPath id={idClipBack} clipPathUnits="userSpaceOnUse">
          <rect x={bx} y={by} width={bw} height={bh} />
        </clipPath>
        <clipPath id={idClipTopFlap} clipPathUnits="userSpaceOnUse">
          <polygon points={polygonToPointsAttr(geo.topFlapPoly)} />
        </clipPath>

        <marker
          id={idDimTick}
          viewBox="0 0 6 6"
          refX="3"
          refY="3"
          markerWidth="0.22"
          markerHeight="0.22"
          orient="auto"
        >
          <line x1="3" y1="0" x2="3" y2="6" stroke="#475569" strokeWidth="1.2" />
        </marker>
        <marker
          id={idDimStart}
          viewBox="0 0 6 6"
          refX="1"
          refY="3"
          markerWidth="0.2"
          markerHeight="0.2"
          orient="auto"
        >
          <path d="M 6 0.5 L 0.5 3 L 6 5.5" fill="none" stroke="#475569" strokeWidth="1" />
        </marker>
        <marker
          id={idDimEnd}
          viewBox="0 0 6 6"
          refX="5"
          refY="3"
          markerWidth="0.2"
          markerHeight="0.2"
          orient="auto"
        >
          <path d="M 0 0.5 L 5.5 3 L 0 5.5" fill="none" stroke="#475569" strokeWidth="1" />
        </marker>
      </defs>

      {/* Cm Rulers (screen-only) */}
      {showRulers && (
        <g className="select-none">
          <rect x={-rulerPad} y={-rulerPad} width={vbW} height={vbH} fill="#EAE8E4" />
          <rect x={0} y={-rulerPad} width={geo.sheetW} height={rulerPad} fill="#F7F6F3" />
          <line x1={0} y1={-0.02} x2={geo.sheetW} y2={-0.02} stroke="#CBD5E1" strokeWidth={0.03} />
          {Array.from({ length: 30 }).map((_, cm) => (
            <g key={`tx-${cm}`}>
              <line x1={cm} y1={-0.42} x2={cm} y2={0} stroke="#475569" strokeWidth={0.026} />
              {cm > 0 && cm < 30 && (
                <text
                  x={cm}
                  y={-0.56}
                  textAnchor="middle"
                  fill="#334155"
                  fontSize="0.34"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {cm}
                </text>
              )}
              {cm < 29 && (
                <line x1={cm + 0.5} y1={-0.22} x2={cm + 0.5} y2={0} stroke="#94A3B8" strokeWidth={0.018} />
              )}
            </g>
          ))}
          <text
            x={29.7}
            y={-0.56}
            textAnchor="end"
            fill="#18181B"
            fontSize="0.3"
            fontWeight="600"
            fontFamily="IBM Plex Mono, monospace"
          >
            29,7 cm
          </text>

          <rect x={-rulerPad} y={0} width={rulerPad} height={geo.sheetH} fill="#F7F6F3" />
          <line x1={-0.02} y1={0} x2={-0.02} y2={geo.sheetH} stroke="#CBD5E1" strokeWidth={0.03} />
          {Array.from({ length: 22 }).map((_, cm) => (
            <g key={`ly-${cm}`}>
              <line x1={-0.42} y1={cm} x2={0} y2={cm} stroke="#475569" strokeWidth={0.026} />
              {cm > 0 && cm <= 21 && (
                <text
                  x={-0.54}
                  y={cm + 0.11}
                  textAnchor="end"
                  fill="#334155"
                  fontSize="0.34"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {cm}
                </text>
              )}
              {cm < 21 && (
                <line x1={-0.22} y1={cm + 0.5} x2={0} y2={cm + 0.5} stroke="#94A3B8" strokeWidth={0.018} />
              )}
            </g>
          ))}
          <text
            x={-0.58}
            y={-0.42}
            textAnchor="middle"
            fill="#18181B"
            fontSize="0.31"
            fontWeight="600"
            fontFamily="IBM Plex Mono, monospace"
          >
            cm
          </text>
        </g>
      )}

      {/* A4 White Paper Sheet */}
      <rect x={0} y={0} width={geo.sheetW} height={geo.sheetH} fill="#FFFFFF" />

      {/* Optional 1 cm Grid */}
      {layers.gridCm && (
        <g pointerEvents="none">
          {Array.from({ length: 29 }).map((_, i) => (
            <line
              key={`gx-${i + 1}`}
              x1={i + 1}
              y1={0}
              x2={i + 1}
              y2={geo.sheetH}
              stroke="#ECEEF1"
              strokeWidth={0.018}
            />
          ))}
          {Array.from({ length: 20 }).map((_, i) => (
            <line
              key={`gy-${i + 1}`}
              x1={0}
              y1={i + 1}
              x2={geo.sheetW}
              y2={i + 1}
              stroke="#ECEEF1"
              strokeWidth={0.018}
            />
          ))}
        </g>
      )}

      {/* Printer Safe Margin */}
      {layers.printerMargin && (
        <g pointerEvents="none">
          <rect
            x={0.5}
            y={0.5}
            width={28.7}
            height={20.0}
            fill="none"
            stroke="#2563EB"
            strokeWidth={0.025}
            strokeDasharray="0.22 0.16"
            strokeOpacity={0.75}
          />
          <text
            x={0.72}
            y={0.82}
            fill="#1D4ED8"
            fontSize="0.23"
            fontFamily="IBM Plex Mono, monospace"
          >
            Margem segura 0,5 cm
          </text>
        </g>
      )}

      {/* ==================== FLAPS ==================== */}
      <g>
        {geo.leftFlapPoly && (
          <g
            className={onSelectRegion ? 'cursor-pointer' : ''}
            onClick={() => onSelectRegion?.('left-flap')}
          >
            <polygon points={polygonToPointsAttr(geo.leftFlapPoly)} fill={CLEAN_PALETTE.flapFillHex} />
            {layers.flapLabels && (
              <polygon points={polygonToPointsAttr(geo.leftFlapPoly)} fill={`url(#${idGlueHatch})`} />
            )}
            {selectedRegion === 'left-flap' && (
              <polygon points={polygonToPointsAttr(geo.leftFlapPoly)} fill="#18181B" fillOpacity={0.07} />
            )}
          </g>
        )}

        <g
          className={onSelectRegion ? 'cursor-pointer' : ''}
          onClick={() => onSelectRegion?.('right-flap')}
        >
          <polygon points={polygonToPointsAttr(geo.rightFlapPoly)} fill={CLEAN_PALETTE.flapFillHex} />
          {layers.flapLabels && (
            <polygon points={polygonToPointsAttr(geo.rightFlapPoly)} fill={`url(#${idGlueHatch})`} />
          )}
          {selectedRegion === 'right-flap' && (
            <polygon points={polygonToPointsAttr(geo.rightFlapPoly)} fill="#18181B" fillOpacity={0.07} />
          )}
        </g>

        {/* TOP CLOSURE FLAP (2.0 cm) — exact TOP 2.0 cm strip of Verso image rotated 180° (ZERO translate!) */}
        <g
          className={onSelectRegion ? 'cursor-pointer' : ''}
          onClick={() => onSelectRegion?.('top-flap')}
        >
          <polygon points={polygonToPointsAttr(geo.topFlapPoly)} fill={CLEAN_PALETTE.flapFillHex} />
          {layers.images && config.mirrorBackTopOnFlap && config.backImageDataUrl && (
            <g clipPath={`url(#${idClipTopFlap})`}>
              {/*
                Place full 11x17 cm Verso image starting at (tfx, tfy).
                Its TOP 2.0 cm [tfy .. tfy+2.0] sits inside the flap bounds.
                Rotating 180° around the flap center maps y=tfy (TOP of Verso) to y=tfy+2.0 (FOLD HINGE!)
                and y=tfy+2.0 to y=tfy (OUTER TIP!), while clipPath clips strictly to the chamfered trapezoid.
              */}
              <image
                href={config.backImageDataUrl}
                x={tfx}
                y={tfy}
                width={bw}
                height={bh}
                preserveAspectRatio={config.backImageFit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet'}
                transform={`rotate(180 ${flapCenterX} ${flapCenterY})`}
              />
            </g>
          )}
          {selectedRegion === 'top-flap' && (
            <polygon points={polygonToPointsAttr(geo.topFlapPoly)} fill="#18181B" fillOpacity={0.07} />
          )}
        </g>

        {geo.bottomFlapPoly && (
          <g
            className={onSelectRegion ? 'cursor-pointer' : ''}
            onClick={() => onSelectRegion?.('bottom-flap')}
          >
            <polygon points={polygonToPointsAttr(geo.bottomFlapPoly)} fill={CLEAN_PALETTE.flapFillHex} />
            {layers.flapLabels && (
              <polygon points={polygonToPointsAttr(geo.bottomFlapPoly)} fill={`url(#${idGlueHatch})`} />
            )}
            {selectedRegion === 'bottom-flap' && (
              <polygon points={polygonToPointsAttr(geo.bottomFlapPoly)} fill="#18181B" fillOpacity={0.07} />
            )}
          </g>
        )}
      </g>

      {/* ==================== FRENTE (ANO + NOME + LOGO + VERSÍCULO) ==================== */}
      <g
        clipPath={`url(#${idClipFront})`}
        className={onSelectRegion ? 'cursor-pointer' : ''}
        onClick={() => onSelectRegion?.('front')}
      >
        <rect x={fx} y={fy} width={fw} height={fh} fill={CLEAN_PALETTE.paperHex} />

        {layers.images && config.frontImageDataUrl && (
          <image
            href={config.frontImageDataUrl}
            x={fx}
            y={fy}
            width={fw}
            height={fh}
            preserveAspectRatio={config.frontImageFit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet'}
          />
        )}

        {layers.logo && config.logoDataUrl && (
          <image
            href={config.logoDataUrl}
            x={fx + (fw - frontLogoSize) / 2}
            y={logoCenterY - frontLogoSize / 2}
            width={frontLogoSize}
            height={frontLogoSize}
            preserveAspectRatio="xMidYMid meet"
          />
        )}

        {layers.texts && (
          <>
            {config.headerBgEnabled && (() => {
              const hasNome = Boolean(config.nomeText.trim());
              const bgW = Math.max(2.0 * s, Math.min(fw - 1.0 * s, fw - 2.0 * s));
              const bgH = (hasNome ? 2.05 : 1.0) * s;
              const bgX = fx + (fw - bgW) / 2;
              const bgY = fy + 0.68 * s;
              return (
                <rect
                  x={bgX}
                  y={bgY}
                  width={bgW}
                  height={bgH}
                  rx={0.22 * s}
                  ry={0.22 * s}
                  fill={config.headerBgColor}
                  fillOpacity={config.headerBgOpacity}
                />
              );
            })()}

            <text
              x={fx + fw / 2}
              y={anoBaselineY}
              textAnchor="middle"
              fill={mainTextColor}
              style={{ fill: mainTextColor }}
              fontFamily="'Cinzel', 'Playfair Display', Georgia, serif"
              fontSize={0.62 * s}
              fontWeight={700}
              letterSpacing={0.05 * s}
              filter={textShadowFilter}
            >
              {config.anoText.trim() ? `ANO ${config.anoText.trim()}` : 'ANO'}
            </text>

            {config.nomeText.trim() && (
              <text
                x={fx + fw / 2}
                y={nomeBaselineY}
                textAnchor="middle"
                fill={mutedTextColor}
                style={{ fill: mutedTextColor }}
                fontFamily="'DM Sans', sans-serif"
                fontSize={0.48 * s}
                fontWeight={600}
                filter={textShadowFilter}
              >
                {config.nomeText.trim()}
              </text>
            )}

            {verseLines.length > 0 && (
              <g filter={textShadowFilter}>
                {verseLines.map((line, i) => (
                  <text
                    key={i}
                    x={fx + fw / 2}
                    y={verseStartY + i * verseLineH}
                    textAnchor="middle"
                    fill={mainTextColor}
                    style={{ fill: mainTextColor }}
                    fontFamily={verseFontFamily}
                    fontSize={(config.verseFontStyle === 'script' ? 0.56 : 0.44) * s}
                    fontStyle={config.verseFontStyle === 'serif' ? 'italic' : 'normal'}
                    fontWeight={config.verseFontStyle === 'script' ? 700 : 600}
                  >
                    {line}
                  </text>
                ))}
              </g>
            )}

            {verseRef && (
              <text
                x={fx + fw - 0.72 * s}
                y={verseRefY}
                textAnchor="end"
                fill={mutedTextColor}
                style={{ fill: mutedTextColor }}
                fontFamily="'DM Sans', sans-serif"
                fontSize={0.36 * s}
                fontWeight={700}
                letterSpacing={0.02 * s}
                filter={textShadowFilter}
              >
                {verseRef}
              </text>
            )}
          </>
        )}

        {selectedRegion === 'front' && (
          <rect x={fx} y={fy} width={fw} height={fh} fill="#18181B" fillOpacity={0.04} />
        )}
      </g>

      {/* ==================== VERSO (LOGO + DÍZIMO VERTICAL) ==================== */}
      <g
        clipPath={`url(#${idClipBack})`}
        className={onSelectRegion ? 'cursor-pointer' : ''}
        onClick={() => onSelectRegion?.('back')}
      >
        <rect x={bx} y={by} width={bw} height={bh} fill={CLEAN_PALETTE.paperHex} />

        {layers.images && config.backImageDataUrl && (
          <image
            href={config.backImageDataUrl}
            x={bx}
            y={by}
            width={bw}
            height={bh}
            preserveAspectRatio={config.backImageFit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet'}
          />
        )}

        {layers.logo && config.logoDataUrl && (
          <image
            href={config.logoDataUrl}
            x={bx + bw * (2.8 / 11) - backLogoSize / 2}
            y={by + bh / 2 - backLogoSize / 2}
            width={backLogoSize}
            height={backLogoSize}
            preserveAspectRatio="xMidYMid meet"
            transform={`rotate(-90 ${bx + bw * (2.8 / 11)} ${by + bh / 2})`}
          />
        )}

        {layers.texts && (
          <>
            {backTitle && (
              <g filter={goldShadowFilter}>
                <text
                  x={bx + (config.logoDataUrl ? bw * (6.2 / 11) : bw / 2 + bw * 0.05)}
                  y={by + bh / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={`url(#${idGoldGrad})`}
                  stroke="#FFFFFF"
                  strokeWidth={0.068}
                  strokeLinejoin="round"
                  paintOrder="stroke fill"
                  fontFamily="'Playfair Display', Georgia, serif"
                  fontSize={3.05 * Math.min(bw / 11, bh / 17)}
                  fontWeight={900}
                  letterSpacing={0.12}
                  transform={`rotate(-90 ${bx + (config.logoDataUrl ? bw * (6.2 / 11) : bw / 2 + bw * 0.05)} ${by + bh / 2})`}
                >
                  {backTitle}
                </text>
              </g>
            )}

            {backSub && (
              <text
                x={bx + (config.logoDataUrl ? bw * (8.15 / 11) : bw / 2 + bw * (2.35 / 11))}
                y={by + bh / 2}
                textAnchor="middle"
                dominantBaseline="central"
                fill={mainTextColor}
                style={{ fill: mainTextColor }}
                fontFamily="'DM Sans', sans-serif"
                fontSize={0.58 * s}
                fontWeight={700}
                letterSpacing={0.04 * s}
                filter={textShadowFilter}
                transform={`rotate(-90 ${bx + (config.logoDataUrl ? bw * (8.15 / 11) : bw / 2 + bw * (2.35 / 11))} ${by + bh / 2})`}
              >
                {backSub}
              </text>
            )}
          </>
        )}

        {selectedRegion === 'back' && (
          <rect x={bx} y={by} width={bw} height={bh} fill="#18181B" fillOpacity={0.04} />
        )}
      </g>

      {/* ==================== FLAP LABELS ==================== */}
      {layers.flapLabels && (
        <g pointerEvents="none">
          {geo.leftFlapRect && (
            <text
              x={geo.leftFlapRect.x + geo.leftFlapRect.w / 2 + 0.08}
              y={geo.leftFlapRect.y + geo.leftFlapRect.h / 2}
              textAnchor="middle"
              fill="#64748B"
              fontFamily="DM Sans, sans-serif"
              fontSize={0.25}
              fontWeight={600}
              transform={`rotate(-90 ${geo.leftFlapRect.x + geo.leftFlapRect.w / 2 + 0.08} ${geo.leftFlapRect.y + geo.leftFlapRect.h / 2})`}
            >
              ABA COLAGEM · {formatCmFixed(geo.sideFlapW, 1)}
            </text>
          )}
          <text
            x={geo.rightFlapRect.x + geo.rightFlapRect.w / 2 - 0.08}
            y={geo.rightFlapRect.y + geo.rightFlapRect.h / 2}
            textAnchor="middle"
            fill="#64748B"
            fontFamily="DM Sans, sans-serif"
            fontSize={0.25}
            fontWeight={600}
            transform={`rotate(90 ${geo.rightFlapRect.x + geo.rightFlapRect.w / 2 - 0.08} ${geo.rightFlapRect.y + geo.rightFlapRect.h / 2})`}
          >
            ABA COLAGEM · {formatCmFixed(geo.sideFlapW, 1)}
          </text>
          {geo.bottomFlapRect && (
            <text
              x={geo.bottomFlapRect.x + geo.bottomFlapRect.w / 2}
              y={geo.bottomFlapRect.y + geo.bottomFlapRect.h / 2 + 0.09}
              textAnchor="middle"
              fill="#64748B"
              fontFamily="DM Sans, sans-serif"
              fontSize={0.24}
              fontWeight={600}
            >
              ABA INFERIOR · {formatCmFixed(geo.bottomFlapH, 1)}
            </text>
          )}
        </g>
      )}

      {/* ==================== FOLD LINES ==================== */}
      {layers.foldLines && (
        <g pointerEvents="none">
          {geo.foldSegments.map((seg, idx) => (
            <line
              key={idx}
              x1={seg.x1}
              y1={seg.y1}
              x2={seg.x2}
              y2={seg.y2}
              stroke={CLEAN_PALETTE.foldHex}
              strokeWidth={0.04}
              strokeDasharray="0.28 0.16"
            />
          ))}
        </g>
      )}

      {/* ==================== CUT OUTLINE ==================== */}
      {layers.cutLines && (
        <path
          d={geo.cutPathD}
          fill="none"
          stroke={CLEAN_PALETTE.cutHex}
          strokeWidth={0.018}
          strokeOpacity={0.85}
          strokeLinejoin="round"
          pointerEvents="none"
        />
      )}

      {/* ==================== DIMENSIONS ==================== */}
      {layers.dimensions && (
        <g pointerEvents="none" fontFamily="IBM Plex Mono, monospace">
          <line
            x1={geo.rightPanelRect.x}
            y1={geo.rightPanelRect.y - 0.62}
            x2={geo.rightPanelRect.x + geo.rightPanelRect.w}
            y2={geo.rightPanelRect.y - 0.62}
            stroke="#475569"
            strokeWidth={0.025}
            markerStart={`url(#${idDimStart})`}
            markerEnd={`url(#${idDimEnd})`}
          />
          <rect
            x={geo.rightPanelRect.x + geo.rightPanelRect.w / 2 - 1.85}
            y={geo.rightPanelRect.y - 0.85}
            width={3.7}
            height={0.44}
            fill="#FFFFFF"
          />
          <text
            x={geo.rightPanelRect.x + geo.rightPanelRect.w / 2}
            y={geo.rightPanelRect.y - 0.54}
            textAnchor="middle"
            fill="#1E293B"
            fontSize={0.27}
            fontWeight={600}
          >
            {config.faceOrder === 'front-left'
              ? `VERSO · ${formatCmFixed(geo.panelW, 1)}`
              : `FRENTE · ${formatCmFixed(geo.panelW, 1)}`}
          </text>

          <rect
            x={geo.leftPanelRect.x + geo.leftPanelRect.w / 2 - 2.4}
            y={geo.topFlapRect.y - 0.02}
            width={4.8}
            height={0.34}
            fill="#FFFFFF"
            fillOpacity={0.92}
          />
          <text
            x={geo.leftPanelRect.x + geo.leftPanelRect.w / 2}
            y={geo.topFlapRect.y + 0.23}
            textAnchor="middle"
            fill="#1E293B"
            fontSize={0.24}
            fontWeight={600}
          >
            {config.faceOrder === 'front-left'
              ? `FRENTE · ${formatCmFixed(geo.panelW, 1)} (Tampa ${formatCmFixed(geo.topFlapH, 1)})`
              : `VERSO · ${formatCmFixed(geo.panelW, 1)} (Tampa ${formatCmFixed(geo.topFlapH, 1)})`}
          </text>

          {geo.leftFlapRect && (
            <>
              <line
                x1={geo.leftFlapRect.x}
                y1={geo.leftFlapRect.y - 0.58}
                x2={geo.leftFlapRect.x + geo.leftFlapRect.w}
                y2={geo.leftFlapRect.y - 0.58}
                stroke="#475569"
                strokeWidth={0.022}
                markerStart={`url(#${idDimTick})`}
                markerEnd={`url(#${idDimTick})`}
              />
              <text
                x={geo.leftFlapRect.x + geo.leftFlapRect.w / 2}
                y={geo.leftFlapRect.y - 0.72}
                textAnchor="middle"
                fill="#1E293B"
                fontSize={0.23}
                fontWeight={600}
              >
                {formatCmFixed(geo.sideFlapW, 1)}
              </text>
            </>
          )}

          <line
            x1={geo.rightFlapRect.x}
            y1={geo.rightFlapRect.y - 0.58}
            x2={geo.rightFlapRect.x + geo.rightFlapRect.w}
            y2={geo.rightFlapRect.y - 0.58}
            stroke="#475569"
            strokeWidth={0.022}
            markerStart={`url(#${idDimTick})`}
            markerEnd={`url(#${idDimTick})`}
          />
          <text
            x={geo.rightFlapRect.x + geo.rightFlapRect.w / 2}
            y={geo.rightFlapRect.y - 0.72}
            textAnchor="middle"
            fill="#1E293B"
            fontSize={0.23}
            fontWeight={600}
          >
            {formatCmFixed(geo.sideFlapW, 1)}
          </text>

          {(() => {
            const dimLineX = heightDimOnRight
              ? geo.rightFlapRect.x + geo.rightFlapRect.w + 0.45
              : geo.marginLeft - 0.65;
            const dimTextX = heightDimOnRight ? dimLineX + 0.08 : dimLineX + 0.07;
            return (
              <>
                <line
                  x1={dimLineX}
                  y1={geo.leftPanelRect.y}
                  x2={dimLineX}
                  y2={geo.leftPanelRect.y + geo.panelH}
                  stroke="#475569"
                  strokeWidth={0.025}
                  markerStart={`url(#${idDimStart})`}
                  markerEnd={`url(#${idDimEnd})`}
                />
                <rect
                  x={dimLineX - 0.23}
                  y={geo.leftPanelRect.y + geo.panelH / 2 - 1.95}
                  width={0.44}
                  height={3.9}
                  fill="#FFFFFF"
                />
                <text
                  x={dimTextX}
                  y={geo.leftPanelRect.y + geo.panelH / 2}
                  textAnchor="middle"
                  fill="#1E293B"
                  fontSize={0.26}
                  fontWeight={600}
                  transform={`rotate(-90 ${dimTextX} ${geo.leftPanelRect.y + geo.panelH / 2})`}
                >
                  ALTURA · {formatCmFixed(geo.panelH, 1)}
                </text>
              </>
            );
          })()}

          {showRightInfo && (
            <g>
              <text x={rightInfoX} y={1.25} fill="#18181B" fontSize={0.25} fontWeight={700}>
                A4 PAISAGEM
              </text>
              <text x={rightInfoX} y={1.65} fill="#52525B" fontSize={0.22}>
                29,7 × 21,0 cm
              </text>
              <text x={rightInfoX} y={2.02} fill="#18181B" fontSize={0.21} fontWeight={600}>
                Escala 100%
              </text>
              <line x1={rightInfoX} y1={2.35} x2={Math.min(29.4, rightInfoX + 2.4)} y2={2.35} stroke="#E4E4E7" strokeWidth={0.02} />
              <text x={rightInfoX} y={2.75} fill="#52525B" fontSize={0.21}>
                Molde total:
              </text>
              <text x={rightInfoX} y={3.1} fill="#18181B" fontSize={0.22} fontWeight={600}>
                {formatCmFixed(geo.totalW, 1).replace(' cm', '')} × {formatCmFixed(geo.totalH, 1)}
              </text>
              <text x={rightInfoX} y={3.48} fill="#52525B" fontSize={0.19}>
                Esq. {formatCmFixed(geo.marginLeft, 1)} · Dir. {formatCmFixed(geo.marginRight, 1)}
              </text>
              <line x1={rightInfoX} y1={4.0} x2={rightInfoX + 0.65} y2={4.0} stroke={CLEAN_PALETTE.cutHex} strokeWidth={0.022} />
              <text x={rightInfoX + 0.78} y={4.08} fill="#64748B" fontSize={0.21}>
                Corte
              </text>
              <line
                x1={rightInfoX}
                y1={4.48}
                x2={rightInfoX + 0.65}
                y2={4.48}
                stroke="#9F1239"
                strokeWidth={0.04}
                strokeDasharray="0.18 0.1"
              />
              <text x={rightInfoX + 0.78} y={4.56} fill="#9F1239" fontSize={0.21}>
                Dobra
              </text>
            </g>
          )}
        </g>
      )}

      {/* 5.0 cm Real Calibration Bar */}
      {layers.calibrationBar && (geo.marginLeft >= 1.5 || geo.marginRight >= 2.2) && (() => {
        const onRight = geo.marginLeft < 1.5;
        const barX = onRight ? geo.sheetW - 0.92 : 0.62;
        const labelX = onRight ? barX - 0.24 : barX + 0.54;
        return (
          <g pointerEvents="none">
            {[0, 1, 2, 3, 4].map((cm) => (
              <rect
                key={cm}
                x={barX}
                y={13.5 + cm}
                width={0.26}
                height={1.0}
                fill={cm % 2 === 0 ? '#111827' : '#FFFFFF'}
                stroke="#111827"
                strokeWidth={0.024}
              />
            ))}
            <text
              x={labelX}
              y={16.0}
              textAnchor="middle"
              fill="#18181B"
              fontFamily="IBM Plex Mono, monospace"
              fontSize={0.23}
              fontWeight={600}
              transform={`rotate(-90 ${labelX} 16.0)`}
            >
              ESCALA REAL · 5,0 cm
            </text>
          </g>
        );
      })()}
    </svg>
  );
};
