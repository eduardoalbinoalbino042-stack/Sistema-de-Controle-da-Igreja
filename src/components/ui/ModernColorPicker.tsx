import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Pipette, X } from 'lucide-react';

interface ModernColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  ariaLabel?: string;
  showHex?: boolean;
  size?: 'sm' | 'md' | 'full';
  className?: string;
  presets?: string[];
}

interface HSV {
  h: number; // 0..360
  s: number; // 0..1
  v: number; // 0..1
}

interface RGB {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
}

const DEFAULT_PRESETS = [
  '#FFFFFF',
  '#FAF7F0',
  '#FEF3C7',
  '#D97706',
  '#7A5328',
  '#1E293B',
  '#0F172A',
  '#2563EB',
  '#0D9488',
  '#059669',
  '#DC2626',
  '#7C3AED',
];

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function normalizeHex(input: string): string | null {
  const raw = input.trim().replace(/^#/, '').toUpperCase();
  if (/^[0-9A-F]{3}$/.test(raw)) {
    return `#${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`;
  }
  if (/^[0-9A-F]{6}$/.test(raw)) {
    return `#${raw}`;
  }
  return null;
}

function hexToRgb(hex: string): RGB {
  const norm = normalizeHex(hex) || '#1E293B';
  return {
    r: parseInt(norm.slice(1, 3), 16),
    g: parseInt(norm.slice(3, 5), 16),
    b: parseInt(norm.slice(5, 7), 16),
  };
}

function rgbToHex({ r, g, b }: RGB): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function rgbToHsv({ r, g, b }: RGB): HSV {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }

  return {
    h,
    s: max === 0 ? 0 : d / max,
    v: max,
  };
}

function hsvToRgb({ h, s, v }: HSV): RGB {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let rn = 0;
  let gn = 0;
  let bn = 0;

  if (h < 60) [rn, gn, bn] = [c, x, 0];
  else if (h < 120) [rn, gn, bn] = [x, c, 0];
  else if (h < 180) [rn, gn, bn] = [0, c, x];
  else if (h < 240) [rn, gn, bn] = [0, x, c];
  else if (h < 300) [rn, gn, bn] = [x, 0, c];
  else [rn, gn, bn] = [c, 0, x];

  return {
    r: (rn + m) * 255,
    g: (gn + m) * 255,
    b: (bn + m) * 255,
  };
}

function isLightColor(hex: string): boolean {
  const { r, g, b } = hexToRgb(hex);
  return (r * 299 + g * 587 + b * 114) / 1000 > 175;
}

export const ModernColorPicker: React.FC<ModernColorPickerProps> = ({
  value,
  onChange,
  ariaLabel = 'Escolher cor',
  showHex = false,
  size = 'md',
  className = '',
  presets = DEFAULT_PRESETS,
}) => {
  const normalizedValue = normalizeHex(value) || '#1E293B';
  const [open, setOpen] = useState(false);
  const [hsv, setHsv] = useState<HSV>(() => rgbToHsv(hexToRgb(normalizedValue)));
  const [hexDraft, setHexDraft] = useState(normalizedValue);
  const [position, setPosition] = useState<{ top: number; left: number; openUp: boolean }>({
    top: 0,
    left: 0,
    openUp: false,
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const svAreaRef = useRef<HTMLDivElement | null>(null);
  const draggingSvRef = useRef(false);

  const supportsEyeDropper =
    typeof window !== 'undefined' && 'EyeDropper' in window;

  useEffect(() => {
    setHexDraft(normalizedValue);
    if (!draggingSvRef.current) {
      setHsv((prev) => {
        const next = rgbToHsv(hexToRgb(normalizedValue));
        // Keep hue stable when color is grayscale
        if (next.s === 0) return { ...next, h: prev.h };
        return next;
      });
    }
  }, [normalizedValue]);

  const computePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = 264;
    const popH = 332;
    const margin = 10;

    let left = rect.left;
    if (left + popW > window.innerWidth - margin) {
      left = Math.max(margin, rect.right - popW);
    }
    left = clamp(left, margin, Math.max(margin, window.innerWidth - popW - margin));

    const spaceBelow = window.innerHeight - rect.bottom - margin;
    const openUp = spaceBelow < popH && rect.top > popH;
    const top = openUp
      ? Math.max(margin, rect.top - popH - 8)
      : Math.min(window.innerHeight - popH - margin, rect.bottom + 8);

    setPosition({ top, left, openUp });
  }, []);

  useEffect(() => {
    if (!open) return;
    computePosition();

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleReposition = () => computePosition();

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, computePosition]);

  const emitFromHsv = useCallback(
    (nextHsv: HSV) => {
      setHsv(nextHsv);
      const hex = rgbToHex(hsvToRgb(nextHsv));
      setHexDraft(hex);
      onChange(hex);
    },
    [onChange]
  );

  const updateSvFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const area = svAreaRef.current;
      if (!area) return;
      const rect = area.getBoundingClientRect();
      const s = clamp((clientX - rect.left) / rect.width, 0, 1);
      const v = clamp(1 - (clientY - rect.top) / rect.height, 0, 1);
      emitFromHsv({ h: hsv.h, s, v });
    },
    [emitFromHsv, hsv.h]
  );

  useEffect(() => {
    if (!open) return;
    const handleMove = (e: PointerEvent) => {
      if (!draggingSvRef.current) return;
      updateSvFromPointer(e.clientX, e.clientY);
    };
    const handleUp = () => {
      draggingSvRef.current = false;
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [open, updateSvFromPointer]);

  const rgb = hsvToRgb(hsv);
  const pureHueColor = `hsl(${Math.round(hsv.h)}, 100%, 50%)`;

  const handleRgbChange = (channel: keyof RGB, raw: string) => {
    const num = Number(raw);
    if (!Number.isFinite(num)) return;
    const nextRgb: RGB = {
      r: Math.round(rgb.r),
      g: Math.round(rgb.g),
      b: Math.round(rgb.b),
      [channel]: clamp(Math.round(num), 0, 255),
    };
    const hex = rgbToHex(nextRgb);
    setHsv(rgbToHsv(nextRgb));
    setHexDraft(hex);
    onChange(hex);
  };

  const handleHexInput = (raw: string) => {
    const cleaned = raw.startsWith('#') ? raw : `#${raw}`;
    setHexDraft(cleaned.toUpperCase());
    const norm = normalizeHex(cleaned);
    if (norm) {
      setHsv(rgbToHsv(hexToRgb(norm)));
      onChange(norm);
    }
  };

  const handleEyeDropper = async () => {
    try {
      const EyeDropperCtor = (window as unknown as {
        EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
      }).EyeDropper;
      if (!EyeDropperCtor) return;
      const result = await new EyeDropperCtor().open();
      const norm = normalizeHex(result.sRGBHex);
      if (norm) {
        setHsv(rgbToHsv(hexToRgb(norm)));
        setHexDraft(norm);
        onChange(norm);
      }
    } catch {
      // User cancelled eyedropper
    }
  };

  const triggerSizeCls =
    size === 'sm'
      ? 'w-7 h-7 rounded-lg'
      : size === 'full'
        ? 'w-full h-9 px-2.5 rounded-xl justify-between'
        : showHex
          ? 'h-8 pl-1.5 pr-2.5 rounded-xl gap-2'
          : 'w-8 h-8 rounded-xl';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`envelope-studio-theme inline-flex items-center border transition-all cursor-pointer shrink-0 hover:scale-[1.03] active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-amber-600/30 ${triggerSizeCls} ${className}`}
        style={{
          backgroundColor: showHex || size === 'full' ? 'var(--ui-surface, #FFFFFF)' : normalizedValue,
          borderColor: open ? 'var(--ui-accent, #7A5328)' : 'var(--ui-border-strong, rgba(100,116,139,0.28))',
          boxShadow: open
            ? '0 0 0 3px var(--ui-accent-soft, rgba(122,83,40,0.16))'
            : '0 1px 2px rgba(0,0,0,0.06)',
        }}
      >
        {showHex || size === 'full' ? (
          <>
            <span className="flex items-center gap-2 min-w-0">
              <span
                className="w-5 h-5 rounded-md border border-black/15 shrink-0 shadow-inner"
                style={{ backgroundColor: normalizedValue }}
              />
              <span
                className="text-[11px] font-mono font-semibold tabular-nums truncate"
                style={{ color: 'var(--ui-text, #1E293B)' }}
              >
                {normalizedValue}
              </span>
            </span>
            <Pipette
              className="w-3.5 h-3.5 shrink-0 opacity-55"
              style={{ color: 'var(--ui-text-secondary, #475569)' }}
            />
          </>
        ) : (
          <span
            className="w-full h-full rounded-[inherit] flex items-center justify-center"
            style={{ backgroundColor: normalizedValue }}
          >
            <span
              className="sr-only"
            >
              {normalizedValue}
            </span>
          </span>
        )}
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={ariaLabel}
            style={{
              position: 'fixed',
              top: position.top,
              left: position.left,
              width: 264,
              zIndex: 9999,
              backgroundColor: 'var(--ui-surface, #FFFFFF)',
              borderColor: 'var(--ui-border, #E2E8F0)',
              color: 'var(--ui-text, #0F172A)',
              boxShadow: '0 22px 48px -12px rgba(15, 23, 42, 0.28), 0 0 0 1px rgba(15, 23, 42, 0.05)',
            }}
            className="envelope-studio-theme rounded-2xl border p-3.5 space-y-3 select-none backdrop-blur-md"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-6 h-6 rounded-lg border border-black/15 shrink-0 shadow-inner"
                  style={{ backgroundColor: normalizedValue }}
                />
                <span className="text-xs font-bold truncate" style={{ color: 'var(--ui-text, #0F172A)' }}>
                  Escolher cor
                </span>
              </div>
              <div className="flex items-center gap-1">
                {supportsEyeDropper && (
                  <button
                    type="button"
                    onClick={handleEyeDropper}
                    title="Capturar cor da tela"
                    aria-label="Capturar cor da tela"
                    className="w-6 h-6 rounded-lg flex items-center justify-center cursor-pointer transition-colors hover:bg-black/5"
                    style={{ color: 'var(--ui-text-secondary, #475569)' }}
                  >
                    <Pipette className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fechar seletor de cor"
                  className="w-6 h-6 rounded-lg flex items-center justify-center cursor-pointer transition-colors hover:bg-black/5"
                  style={{ color: 'var(--ui-text-secondary, #475569)' }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 2D Saturation / Value Canvas */}
            <div
              ref={svAreaRef}
              onPointerDown={(e) => {
                e.preventDefault();
                draggingSvRef.current = true;
                updateSvFromPointer(e.clientX, e.clientY);
              }}
              className="relative w-full h-[132px] rounded-xl overflow-hidden cursor-crosshair border border-black/10"
              style={{
                backgroundColor: pureHueColor,
                backgroundImage:
                  'linear-gradient(to top, #000000, rgba(0,0,0,0)), linear-gradient(to right, #FFFFFF, rgba(255,255,255,0))',
                touchAction: 'none',
              }}
            >
              <div
                className="w-4 h-4 rounded-full border-2 border-white pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: `${hsv.s * 100}%`,
                  top: `${(1 - hsv.v) * 100}%`,
                  backgroundColor: normalizedValue,
                  boxShadow: '0 0 0 1px rgba(0,0,0,0.45), 0 2px 6px rgba(0,0,0,0.35)',
                }}
              />
            </div>

            {/* Hue Slider */}
            <div className="space-y-1">
              <div
                className="relative w-full h-3 rounded-full border border-black/10"
                style={{
                  background:
                    'linear-gradient(to right, #FF0000, #FFFF00, #00FF00, #00FFFF, #0000FF, #FF00FF, #FF0000)',
                }}
              >
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={1}
                  value={Math.round(hsv.h)}
                  onChange={(e) => emitFromHsv({ ...hsv, h: Number(e.target.value) })}
                  aria-label="Matiz"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <div
                  className="w-4 h-4 rounded-full border-2 border-white pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2"
                  style={{
                    left: `${(hsv.h / 360) * 100}%`,
                    backgroundColor: pureHueColor,
                    boxShadow: '0 0 0 1px rgba(0,0,0,0.35), 0 1px 4px rgba(0,0,0,0.3)',
                  }}
                />
              </div>
            </div>

            {/* HEX + RGB Row */}
            <div className="grid grid-cols-12 gap-1.5 items-end">
              <label className="col-span-5 space-y-1 block">
                <span
                  className="text-[10px] font-bold uppercase tracking-wider block"
                  style={{ color: 'var(--ui-text-muted, #64748B)' }}
                >
                  HEX
                </span>
                <input
                  type="text"
                  value={hexDraft}
                  onChange={(e) => handleHexInput(e.target.value)}
                  maxLength={7}
                  className="w-full h-7 px-2 rounded-lg border text-[11px] font-mono font-semibold uppercase focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                  style={{
                    backgroundColor: 'var(--ui-surface-subtle, #F8FAFC)',
                    borderColor: 'var(--ui-border, #CBD5E1)',
                    color: 'var(--ui-text, #0F172A)',
                  }}
                />
              </label>

              {(['r', 'g', 'b'] as const).map((ch) => (
                <label key={ch} className="col-span-2 space-y-1 block">
                  <span
                    className="text-[10px] font-bold uppercase tracking-wider block text-center"
                    style={{ color: 'var(--ui-text-muted, #64748B)' }}
                  >
                    {ch}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={255}
                    value={Math.round(rgb[ch])}
                    onChange={(e) => handleRgbChange(ch, e.target.value)}
                    className="w-full h-7 px-0.5 rounded-lg border text-[11px] font-mono text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                    style={{
                      backgroundColor: 'var(--ui-surface-subtle, #F8FAFC)',
                      borderColor: 'var(--ui-border, #CBD5E1)',
                      color: 'var(--ui-text, #0F172A)',
                    }}
                  />
                </label>
              ))}
            </div>

            {/* Quick Palette Swatches */}
            <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--ui-border, #E2E8F0)' }}>
              <span
                className="text-[10px] font-bold uppercase tracking-wider block"
                style={{ color: 'var(--ui-text-muted, #64748B)' }}
              >
                Paleta rápida
              </span>
              <div className="grid grid-cols-6 gap-1.5">
                {presets.map((swatch) => {
                  const active = normalizedValue === swatch.toUpperCase();
                  return (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => {
                        const norm = normalizeHex(swatch) || swatch;
                        setHsv(rgbToHsv(hexToRgb(norm)));
                        setHexDraft(norm);
                        onChange(norm);
                      }}
                      aria-label={`Cor ${swatch}`}
                      className="w-full aspect-square rounded-lg border cursor-pointer transition-transform hover:scale-110 flex items-center justify-center"
                      style={{
                        backgroundColor: swatch,
                        borderColor: active ? 'var(--ui-accent, #7A5328)' : 'rgba(15, 23, 42, 0.16)',
                        boxShadow: active ? '0 0 0 2px var(--ui-accent-soft, rgba(122,83,40,0.2))' : undefined,
                      }}
                    >
                      {active && (
                        <Check
                          className="w-3 h-3"
                          style={{ color: isLightColor(swatch) ? '#1E293B' : '#FFFFFF' }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
