import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Calendar as CalendarIcon,
  FileText,
  UserSquare2,
} from 'lucide-react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import EscalaDiaconos from './secretaria/EscalaDiaconos';
import Documentos from './secretaria/Documentos';
import Visitantes from './secretaria/Visitantes';

export interface SecretariaInitialNav {
  tab?: 'escala' | 'documentos' | 'visitantes';
  focusPending?: boolean;
  triggerKey?: number;
}

interface SecretariaProps {
  initialNav?: SecretariaInitialNav | null;
}

const tabs = [
  { id: 'escala', label: 'Escala de Diáconos', icon: CalendarIcon },
  { id: 'documentos', label: 'Documentos', icon: FileText },
  { id: 'visitantes', label: 'Visitantes', icon: UserSquare2 },
] as const;

export default function Secretaria({ initialNav }: SecretariaProps) {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'escala' | 'documentos' | 'visitantes'>(
    initialNav?.tab || 'escala'
  );
  const [pendingDocsCount, setPendingDocsCount] = useState(0);
  const [pendingVisitorsCount, setPendingVisitorsCount] = useState(0);

  useEffect(() => {
    if (initialNav?.tab) {
      setActiveTab(initialNav.tab);
    }
  }, [initialNav?.tab, initialNav?.triggerKey]);

  useEffect(() => {
    if (!user?.uid) return;
    const in30Days = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];

    const unsubDocs = onSnapshot(
      query(collection(db, 'secretary_documents'), where('userId', '==', user.uid)),
      (snap) => {
        const count = snap.docs.filter((d) => {
          const data = d.data();
          return (
            data.status !== 'Arquivado' &&
            (data.status === 'Vencido' || Boolean(data.expirationDate && data.expirationDate <= in30Days))
          );
        }).length;
        setPendingDocsCount(count);
      },
      () => {}
    );

    const unsubVisitors = onSnapshot(
      query(collection(db, 'visitors'), where('userId', '==', user.uid)),
      (snap) => {
        const count = snap.docs.filter((d) => {
          const status = d.data().status;
          return status === 'Primeira Visita' || status === 'Em Contato';
        }).length;
        setPendingVisitorsCount(count);
      },
      () => {}
    );

    return () => {
      unsubDocs();
      unsubVisitors();
    };
  }, [user?.uid]);

  const renderTabContent = () => {
    switch (activeTab) {
      case 'escala':
        return <EscalaDiaconos />;
      case 'documentos':
        return (
          <Documentos
            focusPending={Boolean(initialNav?.focusPending && initialNav?.tab === 'documentos')}
            triggerKey={initialNav?.triggerKey}
          />
        );
      case 'visitantes':
        return (
          <Visitantes
            focusPending={Boolean(initialNav?.focusPending && initialNav?.tab === 'visitantes')}
            triggerKey={initialNav?.triggerKey}
          />
        );
      default:
        return <EscalaDiaconos />;
    }
  };

  return (
    <div className="h-full flex flex-col px-4 sm:px-6 pt-3 pb-4 gap-4 overflow-hidden">
      {/* Clean Underline Tab Bar */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto scrollbar-hide shrink-0">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const badgeCount =
            tab.id === 'documentos'
              ? pendingDocsCount
              : tab.id === 'visitantes'
                ? pendingVisitorsCount
                : 0;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                isActive
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <tab.icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
              {badgeCount > 0 && (
                <span
                  title={`${badgeCount} pendência(s)`}
                  className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold tabular-nums leading-none"
                >
                  {badgeCount}
                </span>
              )}
              {isActive && (
                <motion.div
                  layoutId="secretaria-tab-active"
                  className="absolute left-0 right-0 bottom-0 h-0.5 bg-indigo-600 dark:bg-indigo-400 rounded-t-full"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-auto scrollbar-hide">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="h-full"
          >
            {renderTabContent()}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
