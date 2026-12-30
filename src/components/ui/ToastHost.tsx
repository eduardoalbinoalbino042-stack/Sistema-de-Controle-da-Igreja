import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { dismissToast, subscribeToasts, ToastItem, ToastType } from '../../lib/toastStore';

const VARIANT_STYLES: Record<
  ToastType,
  {
    icon: React.ComponentType<{ className?: string }>;
    bar: string;
    badge: string;
    progress: string;
    ring: string;
  }
> = {
  success: {
    icon: CheckCircle2,
    bar: 'bg-emerald-500',
    badge: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
    progress: 'bg-emerald-500/80',
    ring: 'border-emerald-500/20',
  },
  error: {
    icon: XCircle,
    bar: 'bg-rose-500',
    badge: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
    progress: 'bg-rose-500/80',
    ring: 'border-rose-500/20',
  },
  warning: {
    icon: AlertTriangle,
    bar: 'bg-amber-500',
    badge: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
    progress: 'bg-amber-500/80',
    ring: 'border-amber-500/20',
  },
  info: {
    icon: Info,
    bar: 'bg-indigo-500',
    badge: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400',
    progress: 'bg-indigo-500/80',
    ring: 'border-indigo-500/20',
  },
};

const ToastCard: React.FC<{ item: ToastItem }> = ({ item }) => {
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(1);
  const remainingRef = useRef(item.duration);
  const lastTickRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const tick = (now: number) => {
      if (lastTickRef.current === null) {
        lastTickRef.current = now;
      }
      const delta = now - lastTickRef.current;
      lastTickRef.current = now;

      if (!paused) {
        remainingRef.current = Math.max(0, remainingRef.current - delta);
        setProgress(remainingRef.current / item.duration);
        if (remainingRef.current <= 0) {
          dismissToast(item.id);
          return;
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastTickRef.current = null;
    };
  }, [item.id, item.duration, paused]);

  const variant = VARIANT_STYLES[item.type];
  const Icon = variant.icon;

  return (
    <motion.div
      layout
      role={item.type === 'error' ? 'alert' : 'status'}
      aria-live={item.type === 'error' ? 'assertive' : 'polite'}
      initial={{ opacity: 0, x: 32, y: 8, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: 24, scale: 0.95, transition: { duration: 0.16 } }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`pointer-events-auto relative overflow-hidden w-[336px] max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 border ${variant.ring} dark:border-slate-700 rounded-2xl shadow-[0_14px_34px_-10px_rgba(15,23,42,0.22)] dark:shadow-[0_16px_40px_-10px_rgba(0,0,0,0.65)]`}
    >
      {/* Colored lateral accent bar */}
      <span className={`absolute left-0 top-0 bottom-0 w-1 ${variant.bar}`} />

      <div className="flex items-start gap-3 pl-4 pr-3 py-3">
        <div className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center mt-0.5 ${variant.badge}`}>
          <Icon className="w-4.5 h-4.5" />
        </div>

        <div className="flex-1 min-w-0 pt-0.5">
          <p className="text-[12.5px] font-semibold text-slate-900 dark:text-slate-100 leading-snug break-words">
            {item.title}
          </p>
          {item.message && (
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 leading-snug mt-0.5 break-words">
              {item.message}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => dismissToast(item.id)}
          aria-label="Fechar aviso"
          className="w-6 h-6 -mr-0.5 -mt-0.5 rounded-lg shrink-0 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Smooth timer bar */}
      <div className="h-[2.5px] w-full bg-slate-100 dark:bg-slate-800/80 overflow-hidden">
        <div
          className={`h-full origin-left ${variant.progress} transition-opacity duration-150 ${
            paused ? 'opacity-50' : 'opacity-100'
          }`}
          style={{ transform: `scaleX(${progress})` }}
        />
      </div>
    </motion.div>
  );
};

export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    return subscribeToasts(setItems);
  }, []);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed bottom-5 right-5 z-[400] flex flex-col-reverse items-end gap-2.5 pointer-events-none"
      aria-label="Notificações do sistema"
    >
      <AnimatePresence initial={false}>
        {items.map((item) => (
          <ToastCard key={item.id} item={item} />
        ))}
      </AnimatePresence>
    </div>,
    document.body
  );
}
