import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Users, 
  Calendar as CalendarIcon, 
  FileText, 
  UserSquare2,
  FileDown,
  Printer,
  ChevronRight,
  Plus
} from 'lucide-react';
import EscalaDiaconos from './secretaria/EscalaDiaconos';

const tabs = [
  { id: 'escala', label: 'Escala de Diáconos', icon: CalendarIcon },
  { id: 'membros', label: 'Membros', icon: Users },
  { id: 'documentos', label: 'Documentos', icon: FileText },
  { id: 'visitantes', label: 'Visitantes', icon: UserSquare2 },
];

export default function Secretaria() {
  const [activeTab, setActiveTab] = useState('escala');

  const renderTabContent = () => {
    switch (activeTab) {
      case 'escala':
        return <EscalaDiaconos />;
      default:
        return (
          <div className="flex flex-col items-center justify-center h-64 text-slate-400">
            <p className="text-lg font-medium">Conteúdo em desenvolvimento</p>
            <p className="text-sm">A aba {tabs.find(t => t.id === activeTab)?.label} estará disponível em breve.</p>
          </div>
        );
    }
  };

  return (
    <div className="h-full flex flex-col px-4 sm:px-6 pt-3 pb-4 gap-4 overflow-hidden">
      {/* Clean Underline Tab Bar */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto scrollbar-hide shrink-0">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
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
