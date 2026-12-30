import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export const PERIOD_MONTHS_FULL = [
  'JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO',
  'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO',
];

export const PERIOD_MONTHS_SHORT = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
];

function usePortalPosition(triggerRef: React.RefObject<HTMLElement | null>, open: boolean, popW: number, popH: number, align: 'left' | 'right' = 'left') {
  const [coords, setCoords] = useState<{ top: number; left: number; placeAbove: boolean }>({
    top: 0,
    left: 0,
    placeAbove: false,
  });

  const update = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const gap = 6;
    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < popH && rect.top > popH;
    const top = placeAbove ? Math.max(8, rect.top - popH - gap) : Math.min(window.innerHeight - popH - 8, rect.bottom + gap);
    const rawLeft = align === 'right' ? rect.right - popW : rect.left;
    const left = Math.max(8, Math.min(window.innerWidth - popW - 8, rawLeft));
    setCoords({ top, left, placeAbove });
  };

  useLayoutEffect(() => {
    if (open) update();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open]);

  return coords;
}

interface ModernMonthPickerProps {
  value: string; // 'all' or '01'..'12'
  onChange: (value: string) => void;
  includeAll?: boolean;
  align?: 'left' | 'right';
  className?: string;
  accent?: 'indigo' | 'cyan';
}

export function ModernMonthPicker({
  value,
  onChange,
  includeAll = true,
  align = 'left',
  className = '',
  accent = 'indigo',
}: ModernMonthPickerProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const coords = usePortalPosition(triggerRef, open, 240, includeAll ? 236 : 196, align);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || popRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const monthIdx = value === 'all' ? -1 : Number(value) - 1;
  const label = value === 'all' ? 'ANO INTEIRO' : PERIOD_MONTHS_FULL[monthIdx] || 'MÊS';
  const activeBg = accent === 'cyan' ? 'bg-cyan-500 text-white shadow-sm' : 'bg-indigo-600 text-white shadow-sm';
  const accentText = accent === 'cyan' ? 'text-cyan-500' : 'text-indigo-500';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500/60 shadow-xs text-[11px] font-bold text-slate-700 dark:text-slate-200 tracking-wide transition-colors cursor-pointer whitespace-nowrap ${className}`}
      >
        <CalendarIcon className={`w-3.5 h-3.5 shrink-0 ${accentText}`} />
        <span>{label}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={popRef}
                initial={{ opacity: 0, scale: 0.96, y: coords.placeAbove ? 6 : -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: coords.placeAbove ? 4 : -4 }}
                transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                style={{ top: coords.top, left: coords.left, width: 240 }}
                className="fixed z-[300] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-3 select-none"
              >
                {includeAll && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange('all');
                      setOpen(false);
                    }}
                    className={`w-full h-8 mb-2 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                      value === 'all'
                        ? activeBg
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    Ano Inteiro
                  </button>
                )}
                <div className="grid grid-cols-3 gap-1.5">
                  {PERIOD_MONTHS_SHORT.map((m, idx) => {
                    const code = String(idx + 1).padStart(2, '0');
                    const selected = value === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => {
                          onChange(code);
                          setOpen(false);
                        }}
                        className={`h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          selected
                            ? activeBg
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}

interface ModernYearPickerProps {
  value: number;
  onChange: (year: number) => void;
  align?: 'left' | 'right';
  className?: string;
  accent?: 'indigo' | 'cyan';
  children?: (args: { open: boolean }) => React.ReactNode;
}

export function ModernYearPicker({
  value,
  onChange,
  align = 'right',
  className = '',
  accent = 'indigo',
  children,
}: ModernYearPickerProps) {
  const [open, setOpen] = useState(false);
  const [pageStart, setPageStart] = useState(value - 5);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const coords = usePortalPosition(triggerRef, open, 224, 212, align);

  useEffect(() => {
    if (!open) return;
    setPageStart(value - 5);
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || popRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, value]);

  const activeBg = accent === 'cyan' ? 'bg-cyan-500 text-white shadow-sm' : 'bg-indigo-600 text-white shadow-sm';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={
          className ||
          'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500/60 shadow-xs text-[11px] font-bold tabular-nums text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap'
        }
      >
        {children ? (
          children({ open })
        ) : (
          <>
            <span>{value}</span>
            <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
          </>
        )}
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={popRef}
                initial={{ opacity: 0, scale: 0.96, y: coords.placeAbove ? 6 : -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: coords.placeAbove ? 4 : -4 }}
                transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                style={{ top: coords.top, left: coords.left, width: 224 }}
                className="fixed z-[300] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-3 select-none"
              >
                <div className="flex items-center justify-between mb-2">
                  <button
                    type="button"
                    onClick={() => setPageStart((s) => s - 12)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    aria-label="Anos anteriores"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-bold tabular-nums text-slate-800 dark:text-slate-100">
                    {pageStart} – {pageStart + 11}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPageStart((s) => s + 12)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    aria-label="Próximos anos"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {Array.from({ length: 12 }, (_, i) => pageStart + i).map((yr) => {
                    const selected = yr === value;
                    return (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => {
                          onChange(yr);
                          setOpen(false);
                        }}
                        className={`h-8 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                          selected
                            ? activeBg
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {yr}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
