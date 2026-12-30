import React, { useState } from 'react';
import { RotateCw, MailOpen, Mail } from 'lucide-react';
import { CLEAN_PALETTE, VERSE_FONT_FAMILIES } from '../constants/assets';
import { EnvelopeConfig, formatCmFixed } from '../geometry/envelopeMath';
import { hexToRgba } from '../utils/imageHelpers';

interface AssembledEnvelopePreviewProps {
  config: EnvelopeConfig;
}

export const AssembledEnvelopePreview: React.FC<AssembledEnvelopePreviewProps> = ({
  config,
}) => {
  const [side, setSide] = useState<'front' | 'back'>('back');
  const [flapOpen, setFlapOpen] = useState(false);

  const pxPerCm = 27;
  const envW = config.panelWidthCm * pxPerCm;
  const envH = config.panelHeightCm * pxPerCm;
  const flapH = config.topFlapCm * pxPerCm;

  const frontLogoPx = Math.max(40, Math.min(405, config.frontLogoSizeCm * pxPerCm));
  const backLogoPx = Math.max(40, Math.min(405, config.backLogoSizeCm * pxPerCm));

  const isLightText = config.textColorMode === 'light';
  const mainTextColor = isLightText ? CLEAN_PALETTE.textLightHex : CLEAN_PALETTE.textDarkHex;
  const mutedTextColor = isLightText ? CLEAN_PALETTE.textMutedLightHex : CLEAN_PALETTE.textMutedDarkHex;
  const textShadow = config.textShadowEnabled ? '0 1px 2px rgba(0,0,0,0.78)' : undefined;

  const verseFontFamily = VERSE_FONT_FAMILIES[config.verseFontStyle];
  const verseRef = config.verseRefText.trim();
  const backTitle = config.backTitleText.trim().toUpperCase();
  const backSub = config.backSubtitleText.trim();

  return (
    <div className="flex flex-col items-center justify-between gap-8 py-6 px-4 w-full">
      <div className="flex flex-wrap items-center justify-center gap-3">
        <div
          className="inline-flex items-center p-1 rounded-xl border"
          style={{
            backgroundColor: 'var(--ui-surface-subtle)',
            borderColor: 'var(--ui-border)',
          }}
        >
          <button
            type="button"
            onClick={() => setSide('front')}
            className="px-4 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer"
            style={
              side === 'front'
                ? {
                    backgroundColor: 'var(--ui-accent)',
                    color: '#FFFFFF',
                  }
                : { color: 'var(--ui-text-secondary)' }
            }
          >
            Frente (ANO · Nome · Logo · Texto)
          </button>
          <button
            type="button"
            onClick={() => setSide('back')}
            className="px-4 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer"
            style={
              side === 'back'
                ? {
                    backgroundColor: 'var(--ui-accent)',
                    color: '#FFFFFF',
                  }
                : { color: 'var(--ui-text-secondary)' }
            }
          >
            Verso (Tampa · DÍZIMO)
          </button>
        </div>

        <button
          type="button"
          onClick={() => setSide((s) => (s === 'front' ? 'back' : 'front'))}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90"
          style={{
            backgroundColor: 'var(--ui-surface)',
            borderColor: 'var(--ui-border-strong)',
            color: 'var(--ui-text)',
          }}
        >
          <RotateCw className="w-3.5 h-3.5" />
          Girar envelope
        </button>

        <button
          type="button"
          onClick={() => {
            setSide('back');
            setFlapOpen((v) => !v);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-xl transition-opacity whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90"
          style={{
            backgroundColor: flapOpen ? 'var(--ui-save)' : '#D97706',
          }}
        >
          {flapOpen ? (
            <>
              <Mail className="w-3.5 h-3.5" />
              Fechar tampa ({formatCmFixed(config.topFlapCm, 1)})
            </>
          ) : (
            <>
              <MailOpen className="w-3.5 h-3.5" />
              Abrir tampa ({formatCmFixed(config.topFlapCm, 1)})
            </>
          )}
        </button>
      </div>

      <div className="relative flex flex-col items-center justify-center py-8 min-h-[540px] w-full">
        <div className="perspective-1600 relative" style={{ width: envW, height: envH }}>
          <div
            className="preserve-3d relative w-full h-full transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{
              transform: side === 'front' ? 'rotateY(0deg)' : 'rotateY(180deg)',
            }}
          >
            {/* ==================== FRONT FACE ==================== */}
            <div
              className="backface-hidden absolute inset-0 shadow-[0_24px_55px_-18px_rgba(0,0,0,0.22)] rounded-[2px] border border-[#E4E4E7] overflow-hidden"
              style={{ backgroundColor: CLEAN_PALETTE.paperHex }}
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

              {/* Center Logo (behind text so large sizes up to 15cm never cover ANO/Nome/Verse) */}
              {config.logoDataUrl && (
                <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none overflow-hidden">
                  <img
                    src={config.logoDataUrl}
                    alt="Logo da frente"
                    referrerPolicy="no-referrer"
                    className="object-contain max-w-none"
                    style={{ width: frontLogoPx, height: frontLogoPx }}
                  />
                </div>
              )}

              {/* Exact 25px from top: ANO + year, Nome below */}
              <div
                className="absolute inset-x-0 top-[25px] z-20 flex flex-col items-center text-center px-5"
                style={{ textShadow }}
              >
                <div
                  className="flex flex-col items-center px-4 py-1.5 rounded-md max-w-full"
                  style={
                    config.headerBgEnabled
                      ? {
                          backgroundColor: hexToRgba(config.headerBgColor, config.headerBgOpacity),
                          minWidth: Math.max(80, envW - 54),
                        }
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

              {/* Bottom: Versículo / Texto + Referência */}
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

            {/* ==================== BACK FACE (with hinged 2 cm closure flap!) ==================== */}
            <div
              className="backface-hidden absolute inset-0 shadow-[0_24px_55px_-18px_rgba(0,0,0,0.22)] rounded-[2px] border border-[#E4E4E7] overflow-visible"
              style={{
                backgroundColor: CLEAN_PALETTE.paperHex,
                transform: 'rotateY(180deg)',
              }}
            >
              {/* Inner back artwork clipped to panel bounds */}
              <div className="relative w-full h-full overflow-hidden rounded-[2px]">
                {/* Soft dark pocket lip revealed when flap opens */}
                <div
                  className="absolute inset-x-0 top-0 h-2.5 z-10 pointer-events-none transition-opacity duration-500"
                  style={{
                    background: 'linear-gradient(to bottom, rgba(0,0,0,0.28), transparent)',
                    opacity: flapOpen ? 1 : 0,
                  }}
                />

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
                    <linearGradient id="dizimo3dGold" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#FAECAA" />
                      <stop offset="30%" stopColor="#E1B54A" />
                      <stop offset="56%" stopColor="#B47E1E" />
                      <stop offset="82%" stopColor="#E6BD54" />
                      <stop offset="100%" stopColor="#F6E191" />
                    </linearGradient>
                    <filter id="gold3dShadow" x="-20%" y="-20%" width="140%" height="140%">
                      <feDropShadow dx="0.035" dy="0.045" stdDeviation="0.04" floodColor="#000000" floodOpacity="0.45" />
                    </filter>
                    <filter id="text3dShadow" x="-15%" y="-30%" width="130%" height="160%">
                      <feDropShadow dx="0" dy="0.018" stdDeviation="0.022" floodColor="#000000" floodOpacity="0.82" />
                    </filter>
                  </defs>

                  {config.logoDataUrl && (
                    <image
                      href={config.logoDataUrl}
                      x={2.8 - backLogoPx / pxPerCm / 2}
                      y={8.5 - backLogoPx / pxPerCm / 2}
                      width={backLogoPx / pxPerCm}
                      height={backLogoPx / pxPerCm}
                      preserveAspectRatio="xMidYMid meet"
                      transform="rotate(-90 2.8 8.5)"
                    />
                  )}

                  {backTitle && (
                    <g filter={config.textShadowEnabled ? 'url(#gold3dShadow)' : undefined}>
                      <text
                        x={config.logoDataUrl ? 6.2 : 6.05}
                        y={8.5}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="url(#dizimo3dGold)"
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
                      filter={config.textShadowEnabled ? 'url(#text3dShadow)' : undefined}
                      transform={`rotate(-90 ${config.logoDataUrl ? 8.15 : 7.8} 8.5)`}
                    >
                      {backSub}
                    </text>
                  )}
                </svg>
              </div>

              {/* HINGED TOP CLOSURE FLAP (2.0 cm) — FIXED trapezoid orientation + seamless top 2 cm of Verso image! */}
              <div
                className="preserve-3d absolute left-0 right-0 top-0 origin-top transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] z-30"
                style={{
                  height: flapH,
                  transform: flapOpen ? 'rotateX(162deg)' : 'rotateX(0deg)',
                }}
              >
                {/* OUTER face (visible when CLOSED): wide at top hinge (y=0), chamfered narrow at tip (y=100%) */}
                <div
                  className="backface-hidden absolute inset-0 overflow-hidden shadow-[0_6px_14px_-4px_rgba(0,0,0,0.2)]"
                  style={{
                    backgroundColor: CLEAN_PALETTE.flapFillHex,
                    clipPath: 'polygon(0 0, 100% 0, 95% 100%, 5% 100%)',
                    borderBottom: '1px solid rgba(0,0,0,0.12)',
                  }}
                >
                  {config.mirrorBackTopOnFlap && config.backImageDataUrl && (
                    <img
                      src={config.backImageDataUrl}
                      alt="Continuação da imagem do verso na tampa"
                      referrerPolicy="no-referrer"
                      className={`pointer-events-none block absolute top-0 left-0 ${
                        config.backImageFit === 'cover' ? 'object-cover object-center' : 'object-contain object-center'
                      }`}
                      style={{ width: envW, height: envH }}
                    />
                  )}
                </div>

                {/* INNER face (visible when OPEN): INVERTED clipPath so after rotateX(180deg) the wide edge stays on the top hinge! */}
                <div
                  className="backface-hidden absolute inset-0"
                  style={{
                    backgroundColor: '#F3F2EE',
                    clipPath: 'polygon(5% 0, 95% 0, 100% 100%, 0 100%)',
                    transform: 'rotateX(180deg)',
                    borderTop: '1px solid #D4D4D8',
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        <div
          className="flex items-center gap-3 mt-7 text-xs font-mono tabular-nums"
          style={{ color: 'var(--ui-text-muted)' }}
        >
          <span>
            {formatCmFixed(config.panelWidthCm, 1)} (L) × {formatCmFixed(config.panelHeightCm, 1)} (A)
          </span>
          <span aria-hidden="true">·</span>
          <span>Tampa ({formatCmFixed(config.topFlapCm, 1)}) fecha sobre o Verso completando o topo</span>
        </div>
      </div>
    </div>
  );
};
