import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Bell, X, Clock, MapPin, List, User, Stethoscope, ArrowUpRight } from 'lucide-react';
import { format, parseISO, addDays, startOfDay } from 'date-fns';
import { Event, getEventStyles } from '../lib/calendar-types';

interface NotificationCenterProps {
  onNavigate: (module: string, event?: Event) => void;
}

const REMINDER_DURATION_MS = 15000;

const ReminderToast = ({ event, onClose, onView }: { event: Event; onClose: () => void; onView: () => void }) => {
  const [isHovered, setIsHovered] = useState(false);
  const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);
  const [progress, setProgress] = useState(1);
  const remainingRef = useRef(REMINDER_DURATION_MS);
  const lastTickRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const tick = (now: number) => {
      if (lastTickRef.current === null) {
        lastTickRef.current = now;
      }
      const delta = now - lastTickRef.current;
      lastTickRef.current = now;

      if (!isHovered && !isInfoModalOpen) {
        remainingRef.current = Math.max(0, remainingRef.current - delta);
        setProgress(remainingRef.current / REMINDER_DURATION_MS);
        if (remainingRef.current <= 0) {
          onClose();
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
  }, [isHovered, isInfoModalOpen, onClose]);

  const start = parseISO(event.start || '');
  if (isNaN(start.getTime())) {
    return null; // Don't show toast for invalid date
  }
  const isOverdue = new Date() >= addDays(startOfDay(start), 1);
  const styles = getEventStyles(event.color || 'bg-cyan-500');

  const metaParts: string[] = [];
  if (event.patientName) metaParts.push(`Paciente: ${event.patientName}`);
  if (event.responsibleName) metaParts.push(`Resp: ${event.responsibleName}`);
  if (!event.patientName && !event.responsibleName && event.doctorName) {
    metaParts.push(`Médico: ${event.doctorName}`);
  }

  return (
    <div
      className="pointer-events-auto relative"
      onMouseEnter={() => {
        setIsHovered(true);
        setIsInfoModalOpen(true);
      }}
      onMouseLeave={() => {
        setIsHovered(false);
        setIsInfoModalOpen(false);
      }}
    >
      <motion.div
        initial={{ x: 40, opacity: 0, scale: 0.96 }}
        animate={{ x: 0, opacity: 1, scale: 1 }}
        exit={{ x: 32, opacity: 0, scale: 0.95, transition: { duration: 0.16 } }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        onClick={onView}
        className="w-[356px] max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 relative overflow-hidden rounded-2xl shadow-[0_16px_40px_-10px_rgba(15,23,42,0.22)] dark:shadow-[0_18px_44px_-10px_rgba(0,0,0,0.68)] flex flex-col cursor-pointer transition-transform hover:scale-[1.01]"
      >
        {/* Colored lateral accent bar */}
        <div className={`absolute left-0 top-0 bottom-0 w-1 ${styles.sidebar}`} />

        <div className="pl-4 pr-3 pt-3 pb-2.5 flex flex-col gap-2">
          {/* Header row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`w-6 h-6 rounded-lg shrink-0 flex items-center justify-center ${styles.bg} ${styles.text}`}>
                <Bell className="w-3.5 h-3.5" />
              </span>
              <span className={`text-[10px] font-bold uppercase tracking-wider truncate ${styles.text}`}>
                Lembrete de compromisso
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isOverdue && (
                <span className="bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/20 px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wide">
                  Atrasado
                </span>
              )}
              <button
                type="button"
                aria-label="Fechar lembrete"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
                className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Title */}
          <h4 className="text-[13px] font-bold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2 pr-1">
            {event.title}
          </h4>

          {/* Metadata: patient / responsible */}
          {metaParts.length > 0 && (
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 min-w-0">
              <User className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
              <span className="truncate">{metaParts.join(' · ')}</span>
            </div>
          )}

          {/* Footer: Date/Time + Quick Open */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
              <Clock className="w-3 h-3 text-indigo-500 dark:text-indigo-400 shrink-0" />
              {format(start, 'dd/MM/yyyy')} às {format(start, 'HH:mm')}
            </span>

            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
              Ver agenda
              <ArrowUpRight className="w-3 h-3" />
            </span>
          </div>
        </div>

        {/* Hover-pause timer bar */}
        <div className="h-[2.5px] w-full bg-slate-100 dark:bg-slate-800/80 overflow-hidden">
          <div
            className={`h-full origin-left ${styles.sidebar} transition-opacity duration-150 ${
              isHovered ? 'opacity-50' : 'opacity-85'
            }`}
            style={{ transform: `scaleX(${progress})` }}
          />
        </div>
      </motion.div>

      <AnimatePresence>
        {isInfoModalOpen && (event.doctorName || event.specialty || event.address || event.description || event.category) && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.14 }}
            className="absolute bottom-full right-0 mb-2.5 w-80 max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 rounded-2xl shadow-2xl p-3.5 z-[210] pointer-events-none"
          >
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <span className={`w-2 h-2 rounded-full ${styles.dot}`} />
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  {event.category || 'Detalhes do compromisso'}
                </span>
              </div>

              {(event.doctorName || event.specialty) && (
                <div className="flex items-start gap-2">
                  <Stethoscope className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    {event.doctorName && (
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{event.doctorName}</p>
                    )}
                    {event.specialty && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{event.specialty}</p>
                    )}
                  </div>
                </div>
              )}

              {event.address && (
                <div className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">{event.address}</p>
                </div>
              )}

              {event.description && (
                <div className="flex items-start gap-2">
                  <List className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                  <div
                    className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-3 prose dark:prose-invert max-w-full overflow-hidden leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: event.description }}
                  />
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

import { useNotifications } from '../context/NotificationContext';

export const NotificationCenter = ({ onNavigate }: NotificationCenterProps) => {
  const { reminders, overdue, isReady } = useNotifications();
  const [activeReminders, setActiveReminders] = useState<Event[]>([]);
  const [shownReminders, setShownReminders] = useState<Set<string | number>>(new Set());

  useEffect(() => {
    if (!isReady) return;

    const checkReminders = () => {
      const allToNotify = [...reminders, ...overdue];
      const currentDue = allToNotify.filter(e => !shownReminders.has(e.id));

      if (currentDue.length > 0) {
        setActiveReminders(prev => {
          const newEntries = currentDue.filter(due => !prev.some(p => p.id === due.id));
          return [...prev, ...newEntries];
        });
        setShownReminders(prev => {
          const next = new Set(prev);
          currentDue.forEach(e => next.add(e.id));
          return next;
        });
      }
    };

    // 10s delay after mount/isReady to show first batch
    const timer = setTimeout(checkReminders, 10000);
    // Interval check every 30s
    const interval = setInterval(checkReminders, 30000);

    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [reminders, overdue, isReady, shownReminders]);

  return (
    <div className="fixed bottom-5 right-5 z-[350] flex flex-col gap-2.5 pointer-events-none">
      <AnimatePresence>
        {activeReminders.map(event => (
          <ReminderToast
            key={event.id}
            event={event}
            onClose={() => setActiveReminders(prev => prev.filter(r => r.id !== event.id))}
            onView={() => {
              onNavigate('agenda', event);
              setActiveReminders(prev => prev.filter(r => r.id !== event.id));
            }}
          />
        ))}
      </AnimatePresence>
    </div>
  );
};
