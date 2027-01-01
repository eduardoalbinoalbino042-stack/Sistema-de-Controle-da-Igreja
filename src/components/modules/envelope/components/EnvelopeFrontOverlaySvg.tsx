import React, { useId, useMemo } from 'react';
import { CLEAN_PALETTE, VERSE_FONT_FAMILIES } from '../constants/assets';
import { EnvelopeConfig } from '../geometry/envelopeMath';

interface EnvelopeFrontOverlaySvgProps {
  config: EnvelopeConfig;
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

export const EnvelopeFrontOverlaySvg: React.FC<EnvelopeFrontOverlaySvgProps> = ({
  config,
  className = 'relative z-10 w-full h-full block',
}) => {
  const rawUid = useId();
  const idTextShadow = `${rawUid.replace(/[^a-zA-Z0-9_-]/g, '')}-frontTextShadow`;

  const fw = Math.max(1, config.panelWidthCm);
  const fh = Math.max(1, config.panelHeightCm);
  const s = Math.min(fw / 11, fh / 17);

  const isLightText = config.textColorMode === 'light';
  const mainTextColor = isLightText ? CLEAN_PALETTE.textLightHex : CLEAN_PALETTE.textDarkHex;
  const mutedTextColor = isLightText ? CLEAN_PALETTE.textMutedLightHex : CLEAN_PALETTE.textMutedDarkHex;
  const textShadowFilter = config.textShadowEnabled ? `url(#${idTextShadow})` : undefined;

  const verseFontFamily = VERSE_FONT_FAMILIES[config.verseFontStyle];
  const maxVerseChars = config.verseFontStyle === 'script' ? 38 : 34;

  const verseLines = useMemo(
    () => (config.verseText.trim() ? wrapTextLines(config.verseText, maxVerseChars) : []),
    [config.verseText, maxVerseChars]
  );

  const anoBaselineY = 1.38 * s;
  const nomeBaselineY = 2.35 * s;
  const frontLogoSize = Math.max(0.5, Math.min(18.0, config.frontLogoSizeCm));
  const logoCenterY = fh / 2;

  const verseRef = config.verseRefText.trim();
  const verseLineH = (config.verseFontStyle === 'script' ? 0.54 : 0.5) * s;
  const verseBottomOffset = (verseRef ? 1.58 : 1.05) * s;
  const verseStartY = fh - verseBottomOffset - Math.max(0, verseLines.length - 1) * verseLineH;
  const verseRefY = fh - 0.92 * s;

  const hasNome = Boolean(config.nomeText.trim());
  const bgW = Math.max(2.0 * s, Math.min(fw - 1.0 * s, fw - 2.0 * s));
  const bgH = (hasNome ? 2.05 : 1.0) * s;
  const bgX = (fw - bgW) / 2;
  const bgY = 0.68 * s;

  return (
    <svg
      viewBox={`0 0 ${fw} ${fh}`}
      textRendering="geometricPrecision"
      className={className}
      aria-label="Frente com ano, nome, logo e versículo"
    >
      <defs>
        <filter id={idTextShadow} x="-15%" y="-30%" width="130%" height="160%">
          <feDropShadow dx="0" dy="0.018" stdDeviation="0.022" floodColor="#000000" floodOpacity="0.82" />
        </filter>
      </defs>

      {config.logoDataUrl && (
        <image
          href={config.logoDataUrl}
          x={(fw - frontLogoSize) / 2}
          y={logoCenterY - frontLogoSize / 2}
          width={frontLogoSize}
          height={frontLogoSize}
          preserveAspectRatio="xMidYMid meet"
        />
      )}

      {config.headerBgEnabled && (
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
      )}

      <text
        x={fw / 2}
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

      {hasNome && (
        <text
          x={fw / 2}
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
              x={fw / 2}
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
          x={fw - 0.72 * s}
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
    </svg>
  );
};
