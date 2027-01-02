import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Printer,
  Download,
  X,
  FileText,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import {
  subscribePrintPreview,
  closePrintPreview,
  extractPrintableHtmlParts,
  type PrintPreviewItem,
} from '../../lib/printPreviewStore';
import { renderPdfBlobToPages, type RenderedPdfPage } from '../../lib/pdfRenderer';
import { showInfo } from '../../lib/alerts';

function injectAutoPrintScript(html: string): string {
  const script = `<script>
    window.addEventListener('load', function () {
      setTimeout(function () {
        try {
          window.focus();
          window.print();
        } catch (e) {}
      }, 350);
    });
  </script>`;
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${script}\n</body>`);
  }
  return `${html}\n${script}`;
}

export function PrintPreviewHost() {
  const [item, setItem] = useState<PrintPreviewItem | null>(null);
  const [htmlBlobUrl, setHtmlBlobUrl] = useState<string | null>(null);
  const [autoPrintHtmlBlobUrl, setAutoPrintHtmlBlobUrl] = useState<string | null>(null);

  const [pdfPages, setPdfPages] = useState<RenderedPdfPage[]>([]);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<{ done: number; total: number } | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfZoom, setPdfZoom] = useState<number>(1);
  const [printBlockedBanner, setPrintBlockedBanner] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => subscribePrintPreview(setItem), []);

  // Reset per-item UI flags and create blob URLs for Nova Aba / Auto-print Nova Aba
  useEffect(() => {
    setPrintBlockedBanner(false);
    setPdfZoom(1);

    if (!item || item.kind !== 'html') {
      setHtmlBlobUrl(null);
      setAutoPrintHtmlBlobUrl(null);
      return;
    }

    const viewBlob = new Blob([item.html], { type: 'text/html;charset=utf-8' });
    const viewUrl = URL.createObjectURL(viewBlob);
    setHtmlBlobUrl(viewUrl);

    const autoBlob = new Blob([injectAutoPrintScript(item.html)], {
      type: 'text/html;charset=utf-8',
    });
    const autoUrl = URL.createObjectURL(autoBlob);
    setAutoPrintHtmlBlobUrl(autoUrl);

    return () => {
      try {
        URL.revokeObjectURL(viewUrl);
        URL.revokeObjectURL(autoUrl);
      } catch {
        // Ignore revoke errors
      }
    };
  }, [item]);

  // Render PDF pages onto crisp images via pdfjs-dist (works inside nested iframes & PWAs)
  useEffect(() => {
    if (!item || item.kind !== 'pdf') {
      setPdfPages([]);
      setPdfLoading(false);
      setPdfProgress(null);
      setPdfError(null);
      return;
    }

    const controller = new AbortController();
    setPdfPages([]);
    setPdfLoading(true);
    setPdfProgress(null);
    setPdfError(null);

    renderPdfBlobToPages(
      item.blob,
      (done, total) => {
        if (!controller.signal.aborted) {
          setPdfProgress({ done, total });
        }
      },
      controller.signal
    )
      .then((pages) => {
        if (!controller.signal.aborted) {
          setPdfPages(pages);
          setPdfLoading(false);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        console.error('Erro ao renderizar PDF para visualização:', err);
        setPdfError('Não foi possível exibir o PDF nesta janela. Use "Baixar PDF" ou "Nova aba".');
        setPdfLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [item]);

  // Parse printable body & scoped CSS for HTML items
  const htmlPrintParts = useMemo(() => {
    if (!item || item.kind !== 'html') return null;
    return extractPrintableHtmlParts(item.html);
  }, [item]);

  // Build PDF print stylesheet matching exact physical page dimensions
  const pdfPrintCss = useMemo(() => {
    if (!item || item.kind !== 'pdf' || pdfPages.length === 0) return '';
    const first = pdfPages[0];
    const wMm = Math.max(40, first.widthMm).toFixed(2);
    const hMm = Math.max(40, first.heightMm).toFixed(2);
    return `@page { size: ${wMm}mm ${hMm}mm; margin: 0; }
@media print {
  #app-print-root .app-print-pdf-page {
    width: calc(${wMm}mm - 0.4mm);
    height: calc(${hMm}mm - 0.4mm);
  }
}`;
  }, [item, pdfPages]);

  // Keep body print isolation flag & dynamic print <style> synced while preview is open
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const styleId = 'app-print-dynamic-style';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;

    if (!item) {
      document.body.removeAttribute('data-app-printing');
      if (styleEl) styleEl.remove();
      return;
    }

    document.body.setAttribute('data-app-printing', 'true');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }

    if (item.kind === 'html' && htmlPrintParts) {
      styleEl.textContent = htmlPrintParts.scopedPrintCss;
    } else if (item.kind === 'pdf') {
      styleEl.textContent = pdfPrintCss;
    } else {
      styleEl.textContent = '';
    }

    return () => {
      document.body.removeAttribute('data-app-printing');
      const existing = document.getElementById(styleId);
      if (existing) existing.remove();
    };
  }, [item, htmlPrintParts, pdfPrintCss]);

  // Close with Escape
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePrintPreview();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [item]);

  const handlePrint = () => {
    if (!item) return;

    if (item.kind === 'pdf' && pdfLoading) {
      showInfo('Preparando páginas', 'Aguarde alguns segundos enquanto o documento termina de carregar.');
      return;
    }

    if (item.kind === 'pdf' && pdfPages.length === 0) {
      setPrintBlockedBanner(true);
      showInfo('Documento indisponível para impressão direta', 'Clique em "Baixar PDF" ou "Nova aba" para imprimir.');
      return;
    }

    setPrintBlockedBanner(false);

    let beforePrintFired = false;
    const onBeforePrint = () => {
      beforePrintFired = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });

    try {
      window.focus();
      window.print();
    } catch {
      // Handled by fallback timer below
    }

    window.setTimeout(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      if (beforePrintFired) return;

      // Secondary attempt via nested iframe only for HTML previews
      if (item.kind === 'html') {
        try {
          const win = iframeRef.current?.contentWindow;
          if (win) {
            win.focus();
            win.print();
            return;
          }
        } catch {
          // Ignore iframe print errors
        }
      }

      setPrintBlockedBanner(true);
    }, 260);
  };

  if (typeof document === 'undefined') return null;

  return (
    <>
      {createPortal(
        <AnimatePresence>
          {item && (
            <div className="print-preview-modal fixed inset-0 z-[400] flex items-center justify-center p-2 sm:p-5 bg-slate-950/75 backdrop-blur-xs">
              <motion.div
                initial={{ opacity: 0, scale: 0.98, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98, y: 10 }}
                transition={{ duration: 0.15 }}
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
                        {item.kind === 'pdf' && pdfPages.length > 0
                          ? `${pdfPages.length} página${pdfPages.length > 1 ? 's' : ''} · ${item.subtitle || 'Visualização pronta para impressão'}`
                          : item.subtitle || 'Visualização antes da impressão'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.kind === 'pdf' && pdfPages.length > 0 && (
                      <div className="hidden sm:inline-flex items-center gap-1 px-1.5 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                        <button
                          type="button"
                          onClick={() => setPdfZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
                          title="Diminuir zoom"
                          className="w-7 h-7 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          <ZoomOut className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPdfZoom(1)}
                          title="Restaurar zoom (100%)"
                          className="px-1.5 text-[11px] font-semibold tabular-nums hover:underline cursor-pointer"
                        >
                          {Math.round(pdfZoom * 100)}%
                        </button>
                        <button
                          type="button"
                          onClick={() => setPdfZoom((z) => Math.min(2.0, +(z + 0.15).toFixed(2)))}
                          title="Aumentar zoom"
                          className="w-7 h-7 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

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
                          title="Abrir PDF em nova aba"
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
                        title="Abrir em nova aba"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Nova aba</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={handlePrint}
                      disabled={item.kind === 'pdf' && pdfLoading}
                      className="h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm active:scale-[0.98] transition-all cursor-pointer"
                    >
                      {item.kind === 'pdf' && pdfLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Printer className="w-3.5 h-3.5" />
                      )}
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

                {/* Sandbox fallback banner if outer iframe blocks window.print() */}
                {printBlockedBanner && (
                  <div className="px-4 sm:px-5 py-2.5 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800/60 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200 shrink-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>
                        O navegador bloqueou a janela de impressão direta dentro deste quadro. Use o botão ao lado para imprimir em uma nova aba.
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {item.kind === 'html' && autoPrintHtmlBlobUrl && (
                        <a
                          href={autoPrintHtmlBlobUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Abrir e Imprimir</span>
                        </a>
                      )}
                      {item.kind === 'pdf' && (
                        <a
                          href={item.blobUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Abrir PDF e Imprimir</span>
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {/* Preview Viewport */}
                <div className="flex-1 min-h-0 bg-slate-200/85 dark:bg-slate-950 p-3 sm:p-5 overflow-hidden flex items-center justify-center">
                  {item.kind === 'html' ? (
                    <div className="w-full h-full bg-white rounded-xl shadow-lg overflow-hidden border border-slate-300/70">
                      <iframe
                        ref={iframeRef}
                        title={item.title}
                        srcDoc={item.html}
                        onLoad={() => {
                          const win = iframeRef.current?.contentWindow;
                          if (!win) return;
                          try {
                            win.dispatchEvent(new Event('resize'));
                            window.setTimeout(() => {
                              try {
                                iframeRef.current?.contentWindow?.dispatchEvent(new Event('resize'));
                              } catch {
                                // Ignore cross-origin/unmount
                              }
                            }, 220);
                          } catch {
                            // Ignore dispatch errors
                          }
                        }}
                        className="w-full h-full border-0 bg-white block"
                      />
                    </div>
                  ) : (
                    <div className="w-full h-full rounded-xl border border-slate-300/70 dark:border-slate-800 bg-slate-300/60 dark:bg-slate-900/70 overflow-y-auto overflow-x-auto p-4 sm:p-6">
                      {pdfLoading ? (
                        <div className="h-full flex flex-col items-center justify-center gap-3 text-slate-600 dark:text-slate-300">
                          <Loader2 className="w-8 h-8 animate-spin text-indigo-600 dark:text-indigo-400" />
                          <p className="text-xs font-semibold">
                            Carregando visualização do PDF
                            {pdfProgress ? ` (${pdfProgress.done}/${pdfProgress.total})` : '...'}
                          </p>
                        </div>
                      ) : pdfError ? (
                        <div className="h-full flex flex-col items-center justify-center gap-3 text-center max-w-md mx-auto text-slate-600 dark:text-slate-300">
                          <AlertCircle className="w-9 h-9 text-amber-500" />
                          <p className="text-xs font-medium">{pdfError}</p>
                          <div className="flex items-center gap-2">
                            <a
                              href={item.blobUrl}
                              download={item.fileName}
                              className="h-9 px-4 rounded-xl bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Baixar PDF
                            </a>
                            <a
                              href={item.blobUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="h-9 px-4 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Nova aba
                            </a>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center gap-5 min-w-min">
                          {pdfPages.map((page) => {
                            const isLandscape = page.widthMm > page.heightMm;
                            const baseMaxWidth = isLandscape ? 900 : 720;
                            const displayWidth = Math.round(baseMaxWidth * pdfZoom);
                            return (
                              <div
                                key={page.pageNumber}
                                className="relative bg-white shadow-xl rounded-sm overflow-hidden border border-slate-300/80 shrink-0"
                                style={{
                                  width: `min(100%, ${displayWidth}px)`,
                                  aspectRatio: `${page.widthPx} / ${page.heightPx}`,
                                }}
                              >
                                <img
                                  src={page.dataUrl}
                                  alt={`${item.title} - Página ${page.pageNumber}`}
                                  className="w-full h-full object-contain block select-none"
                                  draggable={false}
                                />
                                {pdfPages.length > 1 && (
                                  <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-slate-900/70 text-white text-[10px] font-semibold tabular-nums">
                                    {page.pageNumber} / {pdfPages.length}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Hidden on screen, sole visible subtree during @media print */}
      {item &&
        createPortal(
          <div id="app-print-root" aria-hidden="true">
            {item.kind === 'html' && htmlPrintParts ? (
              <div dangerouslySetInnerHTML={{ __html: htmlPrintParts.bodyHtml }} />
            ) : item.kind === 'pdf' ? (
              <>
                {pdfPages.map((page) => (
                  <div
                    key={page.pageNumber}
                    className="app-print-pdf-page"
                    style={{
                      width: `${page.widthMm.toFixed(2)}mm`,
                      height: `${page.heightMm.toFixed(2)}mm`,
                    }}
                  >
                    <img src={page.dataUrl} alt="" />
                  </div>
                ))}
              </>
            ) : null}
          </div>,
          document.body
        )}
    </>
  );
}
