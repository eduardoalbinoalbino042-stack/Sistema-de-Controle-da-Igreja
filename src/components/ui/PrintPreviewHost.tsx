import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Printer, Download, X, FileText, ExternalLink } from 'lucide-react';
import {
  subscribePrintPreview,
  closePrintPreview,
  type PrintPreviewItem,
} from '../../lib/printPreviewStore';
import { showInfo } from '../../lib/alerts';

export function PrintPreviewHost() {
  const [item, setItem] = useState<PrintPreviewItem | null>(null);
  const [htmlBlobUrl, setHtmlBlobUrl] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => subscribePrintPreview(setItem), []);

  useEffect(() => {
    if (!item || item.kind !== 'html') {
      setHtmlBlobUrl(null);
      return;
    }
    const blob = new Blob([item.html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setHtmlBlobUrl(url);
    return () => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke errors
      }
    };
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePrintPreview();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [item]);

  const handlePrint = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) {
      showInfo('Aguarde o carregamento', 'Tente novamente em alguns instantes.');
      return;
    }
    try {
      win.focus();
      win.print();
    } catch {
      try {
        const doc = iframeRef.current?.contentDocument;
        if (doc && typeof doc.execCommand === 'function') {
          const ok = doc.execCommand('print', false);
          if (ok) return;
        }
      } catch {
        // Ignore fallback error
      }
      showInfo(
        'Use o botão "Nova aba" para imprimir',
        item?.kind === 'pdf'
          ? 'Caso o navegador bloqueie a impressão direta, clique em Baixar PDF ou em Nova aba.'
          : 'Caso o navegador bloqueie a impressão direta dentro da janela, clique em "Nova aba" e pressione Ctrl+P.'
      );
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {item && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-xs">
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 12 }}
            transition={{ duration: 0.16 }}
            className="w-full max-w-5xl h-[92vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden"
          >
            {/* Header Toolbar */}
            <div className="px-4 sm:px-5 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <FileText className="w-4.5 h-4.5" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate leading-tight">
                    {item.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {item.subtitle || 'Visualização antes da impressão'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {item.kind === 'pdf' && (
                  <>
                    <a
                      href={item.blobUrl}
                      download={item.fileName}
                      className="h-9 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Baixar PDF</span>
                    </a>
                    <a
                      href={item.blobUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      title="Abrir em nova aba"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Nova aba</span>
                    </a>
                  </>
                )}

                {item.kind === 'html' && htmlBlobUrl && (
                  <a
                    href={htmlBlobUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    title="Abrir em nova aba para imprimir"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Nova aba</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={handlePrint}
                  className="h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir</span>
                </button>

                <button
                  type="button"
                  onClick={closePrintPreview}
                  aria-label="Fechar visualização"
                  className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-500/15 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Preview Viewport */}
            <div className="flex-1 bg-slate-200/80 dark:bg-slate-950 p-3 sm:p-5 overflow-hidden flex items-center justify-center">
              {item.kind === 'html' ? (
                <div className="w-full h-full bg-white rounded-xl shadow-lg overflow-hidden border border-slate-300/70">
                  <iframe
                    ref={iframeRef}
                    title={item.title}
                    src={htmlBlobUrl || undefined}
                    srcDoc={!htmlBlobUrl ? item.html : undefined}
                    className="w-full h-full border-0 bg-white"
                  />
                </div>
              ) : (
                <div className="w-full h-full bg-white rounded-xl shadow-lg overflow-hidden border border-slate-300/70">
                  <iframe
                    ref={iframeRef}
                    title={item.title}
                    src={item.blobUrl}
                    className="w-full h-full border-0 bg-white"
                  />
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
