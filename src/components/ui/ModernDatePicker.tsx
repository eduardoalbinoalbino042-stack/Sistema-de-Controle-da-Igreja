import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface ModernDatePickerProps {
  id?: string;
  name?: string;
  value?: string; // YYYY-MM-DD
  onChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  accent?: 'indigo' | 'cyan';
  variant?: 'default' | 'minimal';
}

const MONTHS_FULL = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const MONTHS_SHORT = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
];

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function parseISO(iso?: string): Date | null {
  if (!iso) return null;
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

function toISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatBR(iso?: string): string {
  const dt = parseISO(iso);
  if (!dt) return '';
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
}

export default function ModernDatePicker({
  id,
  name,
  value = '',
  onChange,
  placeholder = 'DD/MM/AAAA',
  disabled = false,
  required = false,
  className = '',
  accent = 'indigo',
  variant = 'default',
}: ModernDatePickerProps) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'days' | 'months' | 'years'>('days');
  const parsed = parseISO(value);
  const today = new Date();
  const [viewYear, setViewYear] = useState<number>(parsed?.getFullYear() ?? today.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(parsed?.getMonth() ?? today.getMonth());
  const [yearPageStart, setYearPageStart] = useState<number>((parsed?.getFullYear() ?? today.getFullYear()) - 5);
  const [coords, setCoords] = useState<{ top: number; left: number; placeAbove: boolean }>({
    top: 0,
    left: 0,
    placeAbove: false,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const activeBg = accent === 'cyan' ? 'bg-cyan-500 text-white shadow-sm' : 'bg-indigo-600 text-white shadow-sm';
  const activeText = accent === 'cyan' ? 'text-cyan-600 dark:text-cyan-400' : 'text-indigo-600 dark:text-indigo-400';
  const todayRing = accent === 'cyan'
    ? 'ring-1 ring-cyan-500/60 text-cyan-600 dark:text-cyan-400 font-semibold'
    : 'ring-1 ring-indigo-500/60 text-indigo-600 dark:text-indigo-400 font-semibold';
  const focusRing = accent === 'cyan'
    ? 'focus-visible:ring-1 focus-visible:ring-cyan-500 focus-visible:border-cyan-500'
    : 'focus-visible:ring-1 focus-visible:ring-indigo-500 focus-visible:border-indigo-500';

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = 276;
    const popH = 316;
    const gap = 6;
    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < popH && rect.top > popH;
    const top = placeAbove ? Math.max(8, rect.top - popH - gap) : Math.min(window.innerHeight - popH - 8, rect.bottom + gap);
    const left = Math.max(8, Math.min(window.innerWidth - popW - 8, rect.left));
    setCoords({ top, left, placeAbove });
  };

  useLayoutEffect(() => {
    if (open) {
      updatePosition();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const dt = parseISO(value);
    if (dt) {
      setViewYear(dt.getFullYear());
      setViewMonth(dt.getMonth());
      setYearPageStart(dt.getFullYear() - 5);
    }
    setView('days');

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open]);

  const buildCalendarDays = () => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrev = new Date(viewYear, viewMonth, 0).getDate();
    const cells: { date: Date; outside: boolean }[] = [];

    for (let i = firstDay - 1; i >= 0; i--) {
      cells.push({ date: new Date(viewYear, viewMonth - 1, daysInPrev - i), outside: true });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ date: new Date(viewYear, viewMonth, d), outside: false });
    }
    const remaining = 42 - cells.length;
    for (let d = 1; d <= remaining; d++) {
      cells.push({ date: new Date(viewYear, viewMonth + 1, d), outside: true });
    }
    return cells;
  };

  const handleSelectDate = (date: Date) => {
    onChange?.(toISO(date));
    setOpen(false);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const displayText = formatBR(value);
  const selectedISO = parsed ? toISO(parsed) : '';
  const todayISO = toISO(today);

  const defaultButtonStyle =
    variant === 'minimal'
      ? `inline-flex items-center gap-1.5 bg-transparent text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none cursor-pointer`
      : `w-full h-8 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 text-xs font-medium flex items-center justify-between gap-2 outline-none transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${focusRing}`;

  return (
    <>
      <input type="hidden" id={id} name={name} value={value || ''} required={required} />
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={`${defaultButtonStyle} ${className}`}
      >
        <span
          className={`tabular-nums truncate ${
            displayText ? 'text-slate-800 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500'
          }`}
        >
          {displayText || placeholder}
        </span>
        <CalendarIcon
          className={`w-3.5 h-3.5 shrink-0 transition-colors ${
            open ? activeText : 'text-slate-400 dark:text-slate-500'
          }`}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={popoverRef}
                initial={{ opacity: 0, scale: 0.96, y: coords.placeAbove ? 6 : -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: coords.placeAbove ? 4 : -4 }}
                transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                style={{ top: coords.top, left: coords.left, width: 276 }}
                className="fixed z-[300] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-3 select-none"
              >
                {/* Header */}
                <div className="flex items-center justify-between gap-1 mb-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (view === 'days') handlePrevMonth();
                      else if (view === 'months') setViewYear((y) => y - 1);
                      else setYearPageStart((s) => s - 12);
                    }}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    aria-label="Anterior"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <div className="flex items-center gap-1">
                    {view === 'days' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setView('months')}
                          className="px-2 py-1 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          {MONTHS_FULL[viewMonth]}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setYearPageStart(viewYear - 5);
                            setView('years');
                          }}
                          className="px-2 py-1 rounded-lg text-xs font-bold tabular-nums text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          {viewYear}
                        </button>
                      </>
                    )}
                    {view === 'months' && (
                      <button
                        type="button"
                        onClick={() => {
                          setYearPageStart(viewYear - 5);
                          setView('years');
                        }}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        {viewYear}
                      </button>
                    )}
                    {view === 'years' && (
                      <span className="px-2 py-1 text-xs font-bold tabular-nums text-slate-800 dark:text-slate-100">
                        {yearPageStart} – {yearPageStart + 11}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (view === 'days') handleNextMonth();
                      else if (view === 'months') setViewYear((y) => y + 1);
                      else setYearPageStart((s) => s + 12);
                    }}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    aria-label="Próximo"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Days Grid */}
                {view === 'days' && (
                  <>
                    <div className="grid grid-cols-7 mb-1">
                      {WEEKDAYS.map((wd, idx) => (
                        <div
                          key={idx}
                          className="h-7 flex items-center justify-center text-[10px] font-bold text-slate-400 dark:text-slate-500"
                        >
                          {wd}
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 gap-0.5">
                      {buildCalendarDays().map(({ date, outside }, idx) => {
                        const iso = toISO(date);
                        const isSelected = iso === selectedISO;
                        const isToday = iso === todayISO;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleSelectDate(date)}
                            className={`h-8 w-full rounded-lg text-xs tabular-nums flex items-center justify-center transition-colors cursor-pointer ${
                              isSelected
                                ? `${activeBg} font-bold`
                                : isToday
                                  ? `${todayRing} hover:bg-slate-100 dark:hover:bg-slate-800`
                                  : outside
                                    ? 'text-slate-300 dark:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                                    : 'text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            {date.getDate()}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* Months Grid */}
                {view === 'months' && (
                  <div className="grid grid-cols-3 gap-1.5 py-2">
                    {MONTHS_SHORT.map((label, idx) => {
                      const isSelected = idx === viewMonth;
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => {
                            setViewMonth(idx);
                            setView('days');
                          }}
                          className={`h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            isSelected
                              ? activeBg
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Years Grid */}
                {view === 'years' && (
                  <div className="grid grid-cols-3 gap-1.5 py-2">
                    {Array.from({ length: 12 }, (_, i) => yearPageStart + i).map((year) => {
                      const isSelected = year === viewYear;
                      return (
                        <button
                          key={year}
                          type="button"
                          onClick={() => {
                            setViewYear(year);
                            setView('months');
                          }}
                          className={`h-9 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                            isSelected
                              ? activeBg
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {year}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Footer */}
                <div className="flex items-center justify-between pt-2.5 mt-2 border-t border-slate-100 dark:border-slate-800">
                  {!required ? (
                    <button
                      type="button"
                      onClick={() => {
                        onChange?.('');
                        setOpen(false);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      Limpar
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={() => handleSelectDate(today)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 ${activeText}`}
                  >
                    Hoje
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
