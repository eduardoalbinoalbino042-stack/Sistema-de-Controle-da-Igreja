import React, { useRef } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, RotateCw, Trash2, Upload } from 'lucide-react';
import { ImageFitMode } from '../geometry/envelopeMath';

interface CmStepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (next: number) => void;
}

export const CmStepper: React.FC<CmStepperProps> = ({
  label,
  value,
  min,
  max,
  step = 0.1,
  onChange,
}) => {
  const clamp = (n: number) => {
    const rounded = Math.round(n * 100) / 100;
    return Math.min(max, Math.max(min, rounded));
  };

  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span className="text-xs font-medium truncate" style={{ color: 'var(--ui-text-secondary)' }}>
        {label}
      </span>
      <div
        className="inline-flex items-center rounded-lg border overflow-hidden shrink-0"
        style={{
          backgroundColor: 'var(--ui-input)',
          borderColor: 'var(--ui-border-strong)',
        }}
      >
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            const parsed = parseFloat(e.target.value);
            if (Number.isFinite(parsed)) onChange(clamp(parsed));
          }}
          aria-label={label}
          className="w-14 px-2 py-1.5 text-xs font-mono font-medium tabular-nums text-right bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          style={{ color: 'var(--ui-text)' }}
        />
        <span
          className="text-[10px] font-mono pr-2 select-none"
          style={{ color: 'var(--ui-text-muted)' }}
        >
          cm
        </span>
        <div
          className="flex flex-col border-l"
          style={{
            backgroundColor: 'var(--ui-surface)',
            borderColor: 'var(--ui-border)',
          }}
        >
          <button
            type="button"
            onClick={() => onChange(clamp(value + step))}
            aria-label={`Aumentar ${label}`}
            className="px-2 py-0.5 cursor-pointer leading-none border-b transition-colors hover:opacity-80"
            style={{
              color: 'var(--ui-accent-text)',
              borderColor: 'var(--ui-border)',
              backgroundColor: 'var(--ui-accent-soft)',
            }}
          >
            <ChevronUp className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onChange(clamp(value - step))}
            aria-label={`Diminuir ${label}`}
            className="px-2 py-0.5 cursor-pointer leading-none transition-colors hover:opacity-80"
            style={{
              color: 'var(--ui-text-secondary)',
            }}
          >
            <ChevronDown className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface ImageUploadSlotProps {
  label: string;
  dataUrl: string | null;
  onSelect: (dataUrl: string) => void;
  onClear: () => void;
  fitMode?: ImageFitMode;
  onFitChange?: (fit: ImageFitMode) => void;
  rotationDeg?: number;
  onRotate?: (dir: 'ccw' | 'cw') => void;
  hint?: string;
  accentColor?: string;
}

export const ImageUploadSlot: React.FC<ImageUploadSlotProps> = ({
  label,
  dataUrl,
  onSelect,
  onClear,
  fitMode,
  onFitChange,
  rotationDeg = 0,
  onRotate,
  hint,
  accentColor = 'var(--ui-accent)',
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onSelect(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold" style={{ color: 'var(--ui-text)' }}>
          {label}
        </span>
        {hint && (
          <span
            className="text-[11px] font-mono tabular-nums shrink-0"
            style={{ color: 'var(--ui-text-muted)' }}
          >
            {hint}
          </span>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFile}
        className="hidden"
      />

      {dataUrl ? (
        <div
          className="flex items-center gap-3 p-3 rounded-xl border"
          style={{
            backgroundColor: 'var(--ui-surface-subtle)',
            borderColor: 'var(--ui-border)',
          }}
        >
          <img
            src={dataUrl}
            alt={label}
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-lg object-cover border bg-white shrink-0"
            style={{ borderColor: 'var(--ui-border-strong)' }}
          />
          <div className="flex-1 min-w-0 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white rounded-md cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap"
                style={{ backgroundColor: accentColor }}
              >
                <Upload className="w-3 h-3" />
                Trocar
              </button>
              <button
                type="button"
                onClick={onClear}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors hover:opacity-80 whitespace-nowrap"
                style={{
                  color: 'var(--ui-err-text)',
                  backgroundColor: 'var(--ui-err-bg)',
                }}
              >
                <Trash2 className="w-3 h-3" />
                Remover
              </button>
            </div>

            {(fitMode && onFitChange) || onRotate ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                {fitMode && onFitChange && (
                  <div
                    className="inline-flex items-center p-0.5 rounded-lg border"
                    style={{
                      backgroundColor: 'var(--ui-surface)',
                      borderColor: 'var(--ui-border)',
                    }}
                  >
                    {(
                      [
                        { id: 'cover', label: 'Preencher' },
                        { id: 'contain', label: 'Inteira' },
                      ] as { id: ImageFitMode; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onFitChange(opt.id)}
                        className="px-2.5 py-1 text-[10px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap"
                        style={
                          fitMode === opt.id
                            ? { backgroundColor: accentColor, color: '#FFFFFF' }
                            : { color: 'var(--ui-text-secondary)' }
                        }
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {onRotate && (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onRotate('ccw')}
                      title="Girar 90° à esquerda"
                      aria-label={`Girar ${label} para a esquerda`}
                      className="p-1.5 rounded-lg border transition-colors cursor-pointer hover:opacity-80"
                      style={{
                        backgroundColor: 'var(--ui-surface)',
                        borderColor: 'var(--ui-border-strong)',
                        color: 'var(--ui-text)',
                      }}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRotate('cw')}
                      title="Girar 90° à direita"
                      aria-label={`Girar ${label} para a direita`}
                      className="p-1.5 rounded-lg border transition-colors cursor-pointer hover:opacity-80"
                      style={{
                        backgroundColor: 'var(--ui-surface)',
                        borderColor: 'var(--ui-border-strong)',
                        color: 'var(--ui-text)',
                      }}
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <span
                      className="text-[11px] font-mono tabular-nums w-8 text-right font-medium"
                      style={{ color: 'var(--ui-text-muted)' }}
                    >
                      {rotationDeg}°
                    </span>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="w-full flex items-center justify-center gap-2 px-4 py-3.5 text-xs font-semibold border border-dashed rounded-xl transition-all cursor-pointer hover:opacity-90"
          style={{
            backgroundColor: 'var(--ui-surface-subtle)',
            borderColor: 'var(--ui-border-strong)',
            color: accentColor,
          }}
        >
          <Upload className="w-4 h-4" />
          Selecionar imagem
        </button>
      )}
    </div>
  );
};
