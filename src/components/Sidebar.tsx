import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Settings,
  Sun,
  Moon,
  BookOpen,
  PanelLeftClose,
  PanelLeftOpen,
  Download,
  LogOut,
  Search,
  X,
} from 'lucide-react';
import { useTheme, Theme } from '../context/ThemeContext';
import { showPwaInstructions } from '../lib/alerts';

interface SidebarItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  [key: string]: any;
}

interface SidebarProps {
  isSidebarOpen: boolean;
  setIsSidebarOpen: (open: boolean) => void;
  activeItem: string;
  setActiveItem: (id: string) => void;
  items: SidebarItem[];
}

interface NavGroupConfig {
  id: string;
  label: string;
  itemIds: string[];
}

const NAV_GROUPS: NavGroupConfig[] = [
  { id: 'principal', label: 'Principal', itemIds: ['home', 'agenda'] },
  { id: 'gestao', label: 'Pessoas e Finanças', itemIds: ['cadastro', 'caixa', 'fornecedor', 'financas'] },
  { id: 'documentos', label: 'Documentos', itemIds: ['credencial', 'cracha', 'carta', 'certificado', 'secretaria', 'envelope'] },
  { id: 'utilidades', label: 'Utilidades', itemIds: ['selecionar', 'saude'] },
];

const RESERVED_IDS = new Set(['tema', 'fechar', 'configuracoes']);

function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export default function Sidebar({
  isSidebarOpen,
  setIsSidebarOpen,
  activeItem,
  setActiveItem,
  items,
}: SidebarProps) {
  const { theme, setTheme, toggleTheme, sidebarBg, sidebarOverlayColor, sidebarOverlayOpacity } = useTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const [tooltip, setTooltip] = useState<{ label: string; top: number } | null>(null);

  const hasCustomBg = Boolean(sidebarBg);
  const isSepiaShell = !hasCustomBg && theme === 'sepia';

  const handleInstallClick = async () => {
    const promptEvent = (window as any).deferredPrompt;
    if (!promptEvent) {
      showPwaInstructions();
      return;
    }

    try {
      promptEvent.prompt();
      await promptEvent.userChoice;
      (window as any).deferredPrompt = null;
    } catch (err) {
      console.error(err);
      showPwaInstructions();
    }
  };

  const handleThemeSelect = (target: Theme) => {
    setTheme(target);
  };

  const groupedItems = useMemo(() => {
    const navPool = items.filter((item) => !RESERVED_IDS.has(item.id));
    const query = normalizeText(searchQuery.trim());
    const matches = (item: SidebarItem) =>
      !query || normalizeText(item.label).includes(query);

    const assignedIds = new Set<string>();
    const groups = NAV_GROUPS.map((group) => {
      const groupItems = group.itemIds
        .map((id) => navPool.find((item) => item.id === id))
        .filter((item): item is SidebarItem => Boolean(item))
        .filter((item) => {
          assignedIds.add(item.id);
          return matches(item);
        });
      return { id: group.id, label: group.label, items: groupItems };
    }).filter((group) => group.items.length > 0);

    const extras = navPool.filter((item) => !assignedIds.has(item.id) && matches(item));
    if (extras.length > 0) {
      groups.push({ id: 'outros', label: 'Outros', items: extras });
    }

    return groups;
  }, [items, searchQuery]);

  const showCloseItem = items.some((item) => item.id === 'fechar');

  const showTooltip = (event: React.MouseEvent<HTMLElement>, label: string) => {
    if (isSidebarOpen) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setTooltip({ label, top: rect.top + rect.height / 2 });
  };

  const hideTooltip = () => setTooltip(null);

  const asideSurfaceClasses = hasCustomBg
    ? 'bg-transparent border-white/15 text-slate-100'
    : isSepiaShell
      ? 'bg-[#f3ece0] border-[#cbb89d] text-[#231a11]'
      : 'bg-white dark:bg-[#0f172a] border-slate-200/80 dark:border-slate-800/80 text-slate-700 dark:text-slate-200';

  const dividerClasses = hasCustomBg
    ? 'border-white/10'
    : isSepiaShell
      ? 'border-[#cbb89d]/70'
      : 'border-slate-200/75 dark:border-slate-800/80';

  const sectionLabelClasses = hasCustomBg
    ? 'text-slate-300/75'
    : isSepiaShell
      ? 'text-[#7a5328]/80'
      : 'text-slate-400 dark:text-slate-500';

  const getItemClasses = (isActive: boolean, variant: 'default' | 'danger' | 'install' = 'default') => {
    if (variant === 'install') {
      return hasCustomBg
        ? 'text-emerald-300 hover:bg-emerald-500/15 hover:text-emerald-200 border border-emerald-400/25'
        : isSepiaShell
          ? 'text-[#2c522c] bg-[#e6f0e4] hover:bg-[#d8e7d5] border border-[#b7ceb3]'
          : 'text-emerald-700 dark:text-emerald-400 bg-emerald-50/80 dark:bg-emerald-500/10 hover:bg-emerald-100/80 dark:hover:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/20';
    }

    if (variant === 'danger') {
      if (isActive) {
        return hasCustomBg
          ? 'bg-rose-500/20 text-rose-200'
          : isSepiaShell
            ? 'bg-[#f7dfd9] text-[#7b2818]'
            : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300';
      }
      return hasCustomBg
        ? 'text-slate-300 hover:text-rose-300 hover:bg-rose-500/15'
        : isSepiaShell
          ? 'text-[#6b5035] hover:text-[#7b2818] hover:bg-[#f7dfd9]/70'
          : 'text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50/80 dark:hover:bg-rose-500/10';
    }

    if (isActive) {
      return hasCustomBg
        ? 'text-white'
        : isSepiaShell
          ? 'text-[#231a11]'
          : 'text-indigo-700 dark:text-indigo-300';
    }

    return hasCustomBg
      ? 'text-slate-200/80 hover:text-white hover:bg-white/10'
      : isSepiaShell
        ? 'text-[#453424] hover:text-[#231a11] hover:bg-[#e7dcc9]'
        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/90 dark:hover:bg-slate-800/60';
  };

  const renderNavButton = (
    item: SidebarItem,
    isActive: boolean,
    onClick: () => void,
    variant: 'default' | 'danger' = 'default'
  ) => {
    const Icon = item.icon;

    return (
      <button
        key={item.id}
        type="button"
        onClick={onClick}
        onMouseEnter={(e) => showTooltip(e, item.label)}
        onMouseLeave={hideTooltip}
        onFocus={(e) => {
          if (!isSidebarOpen) {
            const rect = e.currentTarget.getBoundingClientRect();
            setTooltip({ label: item.label, top: rect.top + rect.height / 2 });
          }
        }}
        onBlur={hideTooltip}
        aria-current={isActive ? 'page' : undefined}
        aria-label={!isSidebarOpen ? item.label : undefined}
        className={`
          relative w-full h-9 flex items-center rounded-lg transition-colors duration-150 ease-out
          outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 group cursor-pointer
          ${isSidebarOpen ? 'px-2.5 gap-2.5 justify-start' : 'justify-center'}
          ${getItemClasses(isActive, variant)}
        `}
      >
        {isActive && variant === 'default' && (
          <motion.span
            layoutId="modern-sidebar-active-pill"
            transition={{ type: 'spring', stiffness: 460, damping: 36 }}
            className={`absolute inset-0 rounded-lg pointer-events-none ${
              hasCustomBg
                ? 'bg-white/18 backdrop-blur-sm ring-1 ring-inset ring-white/20'
                : isSepiaShell
                  ? 'bg-[#faf7f0] shadow-xs ring-1 ring-inset ring-[#cbb89d]'
                  : 'bg-indigo-50 dark:bg-indigo-500/15 ring-1 ring-inset ring-indigo-500/15 dark:ring-indigo-400/20'
            }`}
          />
        )}

        <Icon
          size={17}
          strokeWidth={isActive ? 2.1 : 1.75}
          className={`relative z-10 shrink-0 transition-transform duration-150 ease-out ${
            isActive
              ? hasCustomBg
                ? 'text-white'
                : isSepiaShell
                  ? 'text-[#7a5328]'
                  : 'text-indigo-600 dark:text-indigo-400'
              : 'opacity-80 group-hover:opacity-100 group-hover:scale-105'
          }`}
        />

        {isSidebarOpen && (
          <span
            className={`relative z-10 text-[13px] truncate whitespace-nowrap leading-none ${
              isActive ? 'font-semibold' : 'font-medium'
            }`}
            translate="no"
          >
            {item.label}
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      <motion.aside
        initial={false}
        animate={{ width: isSidebarOpen ? 256 : 72 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        aria-label="Navegação principal"
        className={`relative h-screen flex flex-col border-r shrink-0 z-50 overflow-hidden select-none transition-colors duration-200 ${asideSurfaceClasses}`}
      >
        {/* Custom Sidebar Background (preserves Settings.tsx customization) */}
        {sidebarBg && (
          <>
            <div
              className="absolute inset-0 z-0 bg-cover bg-center bg-no-repeat pointer-events-none"
              style={{ backgroundImage: `url(${sidebarBg})` }}
            />
            <div
              className="absolute inset-0 z-0 backdrop-blur-[3px] pointer-events-none transition-colors duration-300"
              style={{
                backgroundColor: sidebarOverlayColor,
                opacity: sidebarOverlayOpacity,
              }}
            />
          </>
        )}

        {/* Brand Header */}
        <div
          className={`relative z-10 shrink-0 border-b ${dividerClasses} ${
            isSidebarOpen
              ? 'h-16 px-4 flex items-center justify-between gap-2'
              : 'py-3.5 px-2 flex flex-col items-center gap-2.5'
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveItem('home')}
            onMouseEnter={(e) => showTooltip(e, 'Church Control')}
            onMouseLeave={hideTooltip}
            className="flex items-center gap-2.5 min-w-0 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 rounded-lg cursor-pointer"
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 p-1 overflow-hidden transition-transform duration-150 hover:scale-[1.03] ${
                hasCustomBg
                  ? 'bg-[#faf7f0] shadow-sm'
                  : isSepiaShell
                    ? 'bg-[#faf7f0] border border-[#cbb89d] shadow-xs'
                    : 'bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 shadow-xs'
              }`}
            >
              <img
                src="/assets/aistudio/Logo-Png_ee24b0b5.png"
                alt="Church Control"
                className="w-full h-full object-contain"
              />
            </div>

            {isSidebarOpen && (
              <span
                className={`font-display font-bold text-[15px] tracking-tight truncate whitespace-nowrap ${
                  hasCustomBg
                    ? 'text-[#faf7f0]'
                    : isSepiaShell
                      ? 'text-[#231a11]'
                      : 'text-slate-900 dark:text-white'
                }`}
                translate="no"
              >
                Church Control
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              hideTooltip();
              setIsSidebarOpen(!isSidebarOpen);
            }}
            onMouseEnter={(e) =>
              showTooltip(e, isSidebarOpen ? 'Recolher menu' : 'Expandir menu')
            }
            onMouseLeave={hideTooltip}
            aria-label={isSidebarOpen ? 'Recolher menu lateral' : 'Expandir menu lateral'}
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 cursor-pointer ${
              hasCustomBg
                ? 'text-[#efe7d8]/80 hover:text-[#faf7f0] hover:bg-[#faf7f0]/12'
                : isSepiaShell
                  ? 'text-[#6b5035] hover:text-[#231a11] hover:bg-[#e7dcc9]'
                  : 'text-slate-400 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
            }`}
          >
            {isSidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
          </button>
        </div>

        {/* Quick Search Filter (expanded mode) */}
        {isSidebarOpen && (
          <div className="relative z-10 px-3 pt-3 pb-1 shrink-0">
            <div
              className={`flex items-center gap-2 h-8.5 px-2.5 rounded-lg border transition-colors duration-150 ${
                hasCustomBg
                  ? 'bg-white/10 border-white/15 focus-within:border-white/35 text-white'
                  : isSepiaShell
                    ? 'bg-[#faf7f0] border-[#cbb89d] focus-within:border-[#7a5328] text-[#231a11]'
                    : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 focus-within:border-indigo-400 dark:focus-within:border-indigo-500/60 focus-within:bg-white dark:focus-within:bg-slate-900'
              }`}
            >
              <Search
                size={14}
                className={`shrink-0 ${
                  hasCustomBg
                    ? 'text-slate-300'
                    : isSepiaShell
                      ? 'text-[#7a5328]/75'
                      : 'text-slate-400 dark:text-slate-500'
                }`}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar módulo..."
                aria-label="Buscar módulo no menu"
                className={`w-full bg-transparent text-[12.5px] outline-none ${
                  hasCustomBg
                    ? 'text-white placeholder:text-slate-300/70'
                    : isSepiaShell
                      ? 'text-[#231a11] placeholder:text-[#8f7962]'
                      : 'text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar busca"
                  className={`p-0.5 rounded transition-colors cursor-pointer ${
                    hasCustomBg
                      ? 'text-[#cbb89d] hover:text-[#faf7f0]'
                      : isSepiaShell
                        ? 'text-[#7a5328] hover:text-[#231a11]'
                        : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Scrollable Navigation Groups */}
        <nav className="relative z-10 flex-1 overflow-y-auto scrollbar-hide px-3 py-3 space-y-5">
          {groupedItems.length > 0 ? (
            groupedItems.map((group) => (
              <div key={group.id} className="space-y-0.5">
                {isSidebarOpen ? (
                  <div
                    className={`px-2.5 pb-1.5 text-[11px] font-semibold tracking-tight ${sectionLabelClasses}`}
                  >
                    {group.label}
                  </div>
                ) : (
                  <div
                    className={`mx-auto my-1.5 w-6 h-px ${
                      hasCustomBg
                        ? 'bg-[#cbb89d]/20'
                        : isSepiaShell
                          ? 'bg-[#cbb89d]/80'
                          : 'bg-slate-200 dark:bg-slate-800'
                    }`}
                  />
                )}
                {group.items.map((item) =>
                  renderNavButton(item, activeItem === item.id, () => setActiveItem(item.id))
                )}
              </div>
            ))
          ) : (
            <div className={`px-2.5 py-6 text-center text-[12px] ${sectionLabelClasses}`}>
              Nenhum módulo encontrado.
            </div>
          )}
          {/* System & Preferences (scrolls with navigation) */}
          <div className={`pt-4 border-t ${dividerClasses} space-y-1.5`}>
            {isSidebarOpen && (
              <div
                className={`px-2.5 pb-1 text-[11px] font-semibold tracking-tight ${sectionLabelClasses}`}
              >
                Sistema
              </div>
            )}

            {/* Settings */}
            {renderNavButton(
              { id: 'configuracoes', label: 'Configurações', icon: Settings },
              activeItem === 'configuracoes',
              () => setActiveItem('configuracoes')
            )}

            {/* Install App */}
            <button
              type="button"
              onClick={handleInstallClick}
              onMouseEnter={(e) => showTooltip(e, 'Instalar aplicativo')}
              onMouseLeave={hideTooltip}
              aria-label={!isSidebarOpen ? 'Instalar aplicativo' : undefined}
              className={`w-full h-9 flex items-center rounded-lg transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer ${
                isSidebarOpen ? 'px-2.5 gap-2.5 justify-start' : 'justify-center'
              } ${getItemClasses(false, 'install')}`}
            >
              <Download size={16} strokeWidth={1.9} className="shrink-0" />
              {isSidebarOpen && (
                <span className="text-[13px] font-medium truncate whitespace-nowrap leading-none">
                  Instalar aplicativo
                </span>
              )}
            </button>

            {/* Theme Switcher */}
            {isSidebarOpen ? (
              <div
                role="group"
                aria-label="Tema da interface"
                className={`grid grid-cols-3 gap-1 p-1 rounded-lg border ${
                  hasCustomBg
                    ? 'bg-white/10 border-white/15'
                    : isSepiaShell
                      ? 'bg-[#e7dcc9] border-[#cbb89d]'
                      : 'bg-slate-100/90 dark:bg-slate-900 border-slate-200/70 dark:border-slate-800'
                }`}
              >
                {([
                  { id: 'light', label: 'Claro', icon: Sun },
                  { id: 'sepia', label: 'Sépia', icon: BookOpen },
                  { id: 'dark', label: 'Escuro', icon: Moon },
                ] as const).map(({ id: mode, label, icon: Icon }) => {
                  const selected = theme === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handleThemeSelect(mode)}
                      aria-pressed={selected}
                      className={`relative h-7 rounded-md flex items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 ${
                        selected
                          ? hasCustomBg
                            ? 'text-white'
                            : mode === 'sepia'
                              ? 'text-[#231a11]'
                              : 'text-slate-900 dark:text-white'
                          : hasCustomBg
                            ? 'text-slate-300/80 hover:text-white'
                            : isSepiaShell
                              ? 'text-[#6b5035] hover:text-[#231a11]'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="sidebar-theme-thumb"
                          transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                          className={`absolute inset-0 rounded-md pointer-events-none ${
                            hasCustomBg
                              ? 'bg-white/20'
                              : mode === 'sepia'
                                ? 'bg-[#faf7f0] border border-[#cbb89d] shadow-xs'
                                : 'bg-white dark:bg-slate-800 shadow-xs'
                          }`}
                        />
                      )}
                      <Icon size={12} strokeWidth={2} className="relative z-10 shrink-0" />
                      <span className="relative z-10">{label}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <button
                type="button"
                onClick={toggleTheme}
                onMouseEnter={(e) =>
                  showTooltip(
                    e,
                    theme === 'light'
                      ? 'Mudar para Sépia'
                      : theme === 'sepia'
                        ? 'Mudar para Escuro'
                        : 'Mudar para Claro'
                  )
                }
                onMouseLeave={hideTooltip}
                aria-label="Alternar tema da interface"
                className={`w-full h-9 rounded-lg flex items-center justify-center transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 ${getItemClasses(false)}`}
              >
                {theme === 'dark' ? (
                  <Moon size={17} strokeWidth={1.75} />
                ) : theme === 'sepia' ? (
                  <BookOpen size={17} strokeWidth={1.75} />
                ) : (
                  <Sun size={17} strokeWidth={1.75} />
                )}
              </button>
            )}

            {/* Close / Session Item */}
            {showCloseItem &&
              renderNavButton(
                { id: 'fechar', label: 'Fechar', icon: LogOut },
                activeItem === 'fechar',
                () => setActiveItem('fechar'),
                'danger'
              )}
          </div>
        </nav>
      </motion.aside>

      {/* Fixed-position Tooltip for Collapsed Rail */}
      <AnimatePresence>
        {!isSidebarOpen && tooltip && (
          <motion.div
            initial={{ opacity: 0, x: -4 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -4 }}
            transition={{ duration: 0.12 }}
            style={{ top: tooltip.top, left: 82 }}
            className="fixed -translate-y-1/2 z-[120] pointer-events-none px-2.5 py-1.5 rounded-lg text-[12px] font-medium whitespace-nowrap bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-lg"
          >
            {tooltip.label}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
