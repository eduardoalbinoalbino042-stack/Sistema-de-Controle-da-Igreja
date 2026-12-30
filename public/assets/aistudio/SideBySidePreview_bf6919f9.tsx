import React from 'react';
import { CLEAN_PALETTE, VERSE_FONT_FAMILIES } from '../constants/assets';
import { EnvelopeConfig, formatCmFixed } from '../geometry/envelopeMath';
import { hexToRgba } from '../utils/imageHelpers';

interface SideBySidePreviewProps {
  config: EnvelopeConfig;
}

export const SideBySidePreview: React.FC<SideBySidePreviewProps> = ({ config }) => {
  const isLightText = config.textColorMode === 'light';
  const mainTextColor = isLightText ? CLEAN_PALETTE.textLightHex : CLEAN_PALETTE.textDarkHex;
  const mutedTextColor = isLightText ? CLEAN_PALETTE.textMutedLightHex : CLEAN_PALETTE.textMutedDarkHex;
  const textShadow = config.textShadowEnabled ? '0 1px 2px rgba(0,0,0,0.78)' : undefined;

  const verseFontFamily = VERSE_FONT_FAMILIES[config.verseFontStyle];
  const verseRef = config.verseRefText.trim();
  const backTitle = config.backTitleText.trim().toUpperCase();
  const backSub = config.backSubtitleText.trim();

  const frontLogoPct = (config.frontLogoSizeCm / Math.max(1, config.panelWidthCm)) * 100;
  const backLogoCm = Math.max(1.5, Math.min(15.0, config.backLogoSizeCm));
  const dimsLabel = `${formatCmFixed(config.panelWidthCm, 1).replace(' cm', '')} × ${formatCmFixed(config.panelHeightCm, 1)}`;
  const panelAspect = `${config.panelWidthCm} / ${config.panelHeightCm}`;

  return (
    <div className="flex flex-col items-center gap-6 py-8 px-4 w-full">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start justify-items-center w-full max-w-3xl">
        {/* FRENTE (LEFT) */}
        <div className="flex flex-col items-center gap-3 w-full max-w-[308px]">
          <div
            className="w-full flex items-center justify-between text-xs font-mono px-1"
            style={{ color: 'var(--ui-text-muted)' }}
          >
            <span className="font-semibold font-sans" style={{ color: 'var(--ui-text)' }}>
              Frente (Esquerda)
            </span>
            <span className="tabular-nums">{dimsLabel}</span>
          </div>
          <div
            className="relative w-full border border-[#E4E4E7] shadow-[0_18px_40px_-14px_rgba(0,0,0,0.16)] rounded-[2px] overflow-hidden"
            style={{ backgroundColor: CLEAN_PALETTE.paperHex, aspectRatio: panelAspect }}
          >
            {config.frontImageDataUrl && (
              <img
                src={config.frontImageDataUrl}
                alt="Imagem da frente"
                referrerPolicy="no-referrer"
                className={`absolute inset-0 w-full h-full pointer-events-none ${
                  config.frontImageFit === 'cover' ? 'object-cover' : 'object-contain'
                }`}
              />
            )}

            {config.logoDataUrl && (
              <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none overflow-hidden">
                <img
                  src={config.logoDataUrl}
                  alt="Logo da frente"
                  referrerPolicy="no-referrer"
                  className="object-contain max-w-none"
                  style={{
                    width: `${frontLogoPct}%`,
                    aspectRatio: '1 / 1',
                  }}
                />
              </div>
            )}

            <div
              className="absolute inset-x-0 top-[25px] z-20 flex flex-col items-center text-center px-5"
              style={{ textShadow }}
            >
              <div
                className="flex flex-col items-center px-4 py-1.5 rounded-md w-full"
                style={
                  config.headerBgEnabled
                    ? { backgroundColor: hexToRgba(config.headerBgColor, config.headerBgOpacity) }
                    : undefined
                }
              >
                <div
                  className="font-bold tracking-[0.06em] text-[16px] leading-none"
                  style={{
                    color: mainTextColor,
                    fontFamily: "'Cinzel', 'Playfair Display', Georgia, serif",
                  }}
                >
                  {config.anoText.trim() ? `ANO ${config.anoText.trim()}` : 'ANO'}
                </div>

                {config.nomeText.trim() && (
                  <div
                    className="font-sans font-semibold text-[13px] mt-2 leading-tight break-words max-w-full"
                    style={{ color: mutedTextColor }}
                  >
                    {config.nomeText.trim()}
                  </div>
                )}
              </div>
            </div>

            {(config.verseText.trim() || verseRef) && (
              <div
                className="absolute inset-x-0 bottom-5 z-20 px-5 antialiased"
                style={{ textShadow }}
              >
                {config.verseText.trim() && (
                  <p
                    className="text-center leading-[1.32] whitespace-pre-line"
                    style={{
                      color: mainTextColor,
                      fontFamily: verseFontFamily,
                      fontSize: config.verseFontStyle === 'script' ? 16 : 12.5,
                      fontStyle: config.verseFontStyle === 'serif' ? 'italic' : 'normal',
                      fontWeight: config.verseFontStyle === 'script' ? 700 : 600,
                    }}
                  >
                    {config.verseText.trim()}
                  </p>
                )}
                {verseRef && (
                  <p
                    className="text-right font-sans font-bold text-[10px] tracking-[0.02em] mt-1.5"
                    style={{ color: mutedTextColor }}
                  >
                    {verseRef}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* VERSO (RIGHT) */}
        <div className="flex flex-col items-center gap-3 w-full max-w-[308px]">
          <div
            className="w-full flex items-center justify-between text-xs font-mono px-1"
            style={{ color: 'var(--ui-text-muted)' }}
          >
            <span className="font-semibold font-sans" style={{ color: 'var(--ui-text)' }}>
              Verso (Direita)
            </span>
            <span className="tabular-nums">{dimsLabel}</span>
          </div>
          <div
            className="relative w-full border border-[#E4E4E7] shadow-[0_18px_40px_-14px_rgba(0,0,0,0.16)] rounded-[2px] overflow-hidden"
            style={{ backgroundColor: CLEAN_PALETTE.paperHex, aspectRatio: panelAspect }}
          >
            {config.backImageDataUrl && (
              <img
                src={config.backImageDataUrl}
                alt="Imagem do verso"
                referrerPolicy="no-referrer"
                className={`absolute inset-0 w-full h-full pointer-events-none ${
                  config.backImageFit === 'cover' ? 'object-cover' : 'object-contain'
                }`}
              />
            )}

            <svg
              viewBox="0 0 11 17"
              className="relative z-10 w-full h-full block"
              aria-label="Verso com logo e palavra Dízimo na vertical"
            >
              <defs>
                <linearGradient id="dizimoSideGold" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#FAECAA" />
                  <stop offset="30%" stopColor="#E1B54A" />
                  <stop offset="56%" stopColor="#B47E1E" />
                  <stop offset="82%" stopColor="#E6BD54" />
                  <stop offset="100%" stopColor="#F6E191" />
                </linearGradient>
                <filter id="goldSideShadow" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0.035" dy="0.045" stdDeviation="0.04" floodColor="#000000" floodOpacity="0.45" />
                </filter>
                <filter id="textSideShadow" x="-15%" y="-30%" width="130%" height="160%">
                  <feDropShadow dx="0" dy="0.018" stdDeviation="0.022" floodColor="#000000" floodOpacity="0.82" />
                </filter>
              </defs>

              {config.logoDataUrl && (
                <image
                  href={config.logoDataUrl}
                  x={2.8 - backLogoCm / 2}
                  y={8.5 - backLogoCm / 2}
                  width={backLogoCm}
                  height={backLogoCm}
                  preserveAspectRatio="xMidYMid meet"
                  transform="rotate(-90 2.8 8.5)"
                />
              )}

              {backTitle && (
                <g filter={config.textShadowEnabled ? 'url(#goldSideShadow)' : undefined}>
                  <text
                    x={config.logoDataUrl ? 6.2 : 6.05}
                    y={8.5}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="url(#dizimoSideGold)"
                    stroke="#FFFFFF"
                    strokeWidth={0.068}
                    strokeLinejoin="round"
                    paintOrder="stroke fill"
                    fontFamily="'Playfair Display', Georgia, serif"
                    fontSize={3.05}
                    fontWeight={900}
                    letterSpacing={0.12}
                    transform={`rotate(-90 ${config.logoDataUrl ? 6.2 : 6.05} 8.5)`}
                  >
                    {backTitle}
                  </text>
                </g>
              )}

              {backSub && (
                <text
                  x={config.logoDataUrl ? 8.15 : 7.8}
                  y={8.5}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={mainTextColor}
                  style={{ fill: mainTextColor }}
                  fontFamily="'DM Sans', sans-serif"
                  fontSize={0.58}
                  fontWeight={700}
                  letterSpacing={0.04}
                  filter={config.textShadowEnabled ? 'url(#textSideShadow)' : undefined}
                  transform={`rotate(-90 ${config.logoDataUrl ? 8.15 : 7.8} 8.5)`}
                >
                  {backSub}
                </text>
              )}
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};
