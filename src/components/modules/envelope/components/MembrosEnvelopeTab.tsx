import React, { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  CheckSquare,
  Download,
  Eye,
  FolderDown,
  FolderOpen,
  HardDriveDownload,
  Loader2,
  Palette,
  Printer,
  Search,
  Square,
  Trash2,
  Users,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import {
  buildStyledDocumentHtml,
  openPdfPreview,
  openPrintPreview,
} from '../../../../lib/printPreviewStore';
import {
  EnvelopeConfig,
  EnvelopeGeometry,
  LayerVisibility,
  formatCmFixed,
} from '../geometry/envelopeMath';
import { EnvelopeDieLineSvg } from './EnvelopeDieLineSvg';
import { inlineSvgImages, renderSvgElementToDataUrl } from '../exporters/exportPdf';
import { ensureDataUrl } from '../utils/imageHelpers';
import {
  SavedBatchPdfRecord,
  deleteSavedBatchPdf,
  formatFileSize,
  listSavedBatchPdfs,
  saveBatchPdfToApp,
  saveBlobToPcFolder,
} from '../utils/savedBatchPdfs';

interface MemberItem {
  id?: string;
  nome?: string;
  cargo?: string;
  status?: string;
  [key: string]: unknown;
}

interface MembrosEnvelopeTabProps {
  config: EnvelopeConfig;
  geo: EnvelopeGeometry;
  layers: LayerVisibility;
  members: MemberItem[];
  selectedKeys: Set<string>;
  onChangeSelectedKeys: React.Dispatch<React.SetStateAction<Set<string>>>;
  includeBlank: boolean;
  onChangeIncludeBlank: (value: boolean) => void;
  onEditArt: () => void;
}

function getMemberKey(member: MemberItem, index: number): string {
  return String(member.id || `${member.nome || 'membro'}-${index}`);
}

function formatSavedDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function rewriteSvgDefsIds(serializedSvg: string, pageIndex: number): string {
  const ids = new Set<string>();
  const idRegex = /\bid="([^"]+)"/g;
  let match: RegExpExecArray | null;
  while ((match = idRegex.exec(serializedSvg)) !== null) {
    if (match[1] && match[1] !== 'envelope-batch-svg') {
      ids.add(match[1]);
    }
  }
  let output = serializedSvg.replace(/\bid="envelope-batch-svg"/, `id="envelope-batch-svg-${pageIndex}"`);
  ids.forEach((id) => {
    const safeId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const replacement = `p${pageIndex}-${id}`;
    output = output.replace(new RegExp(`id="${safeId}"`, 'g'), `id="${replacement}"`);
    output = output.replace(new RegExp(`url\\(#${safeId}\\)`, 'g'), `url(#${replacement})`);
    output = output.replace(new RegExp(`href="#${safeId}"`, 'g'), `href="#${replacement}"`);
  });
  return output;
}

const STATUS_OPTIONS = ['Todos', 'Ativo', 'Visitante', 'Afastado', 'Inativo', 'Transferido'];

export const MembrosEnvelopeTab: React.FC<MembrosEnvelopeTabProps> = ({
  config,
  geo,
  layers,
  members,
  selectedKeys,
  onChangeSelectedKeys,
  includeBlank,
  onChangeIncludeBlank,
  onEditArt,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');

  const [busyAction, setBusyAction] = useState<'idle' | 'print' | 'pc' | 'app' | 'preview'>('idle');
  const [progress, setProgress] = useState<{ current: number; total: number; label: string } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [savedPdfs, setSavedPdfs] = useState<SavedBatchPdfRecord[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(true);

  const [batchRenderConfig, setBatchRenderConfig] = useState<EnvelopeConfig | null>(null);
  const batchSvgContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    listSavedBatchPdfs()
      .then((rows) => {
        if (active) setSavedPdfs(rows);
      })
      .catch(() => {
        // Ignore IndexedDB load error on restricted environments
      })
      .finally(() => {
        if (active) setLoadingSaved(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const sortedMembers = useMemo(() => {
    return members
      .map((m, i) => ({
        ...m,
        _key: getMemberKey(m, i),
        _nome: String(m.nome || '').trim(),
      }))
      .filter((m) => m._nome.length > 0)
      .sort((a, b) => a._nome.localeCompare(b._nome, 'pt-BR', { sensitivity: 'base' }));
  }, [members]);

  const filteredMembers = useMemo(() => {
    const term = search.trim().toLowerCase();
    return sortedMembers.filter((m) => {
      if (statusFilter !== 'Todos' && (m.status || 'Ativo') !== statusFilter) {
        return false;
      }
      if (term && !m._nome.toLowerCase().includes(term)) {
        return false;
      }
      return true;
    });
  }, [sortedMembers, search, statusFilter]);

  const selectedMembers = useMemo(
    () => sortedMembers.filter((m) => selectedKeys.has(m._key)),
    [sortedMembers, selectedKeys]
  );

  const allFilteredSelected =
    filteredMembers.length > 0 && filteredMembers.every((m) => selectedKeys.has(m._key));

  const targetNames = useMemo(() => {
    const names = selectedMembers.map((m) => m._nome);
    if (includeBlank) names.push('');
    return names;
  }, [selectedMembers, includeBlank]);

  const toggleMember = (key: string) => {
    onChangeSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleToggleAllFiltered = () => {
    onChangeSelectedKeys((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredMembers.forEach((m) => next.delete(m._key));
      } else {
        filteredMembers.forEach((m) => next.add(m._key));
      }
      return next;
    });
  };

  const handleClearSelection = () => {
    onChangeSelectedKeys(new Set());
  };

  const prepareBaseConfigWithInlinedImages = async (): Promise<EnvelopeConfig> => {
    const [frontImg, backImg, logoImg] = await Promise.all([
      config.frontImageDataUrl && !config.frontImageDataUrl.startsWith('data:')
        ? ensureDataUrl(config.frontImageDataUrl)
        : Promise.resolve(config.frontImageDataUrl),
      config.backImageDataUrl && !config.backImageDataUrl.startsWith('data:')
        ? ensureDataUrl(config.backImageDataUrl)
        : Promise.resolve(config.backImageDataUrl),
      config.logoDataUrl && !config.logoDataUrl.startsWith('data:')
        ? ensureDataUrl(config.logoDataUrl)
        : Promise.resolve(config.logoDataUrl),
    ]);
    return {
      ...config,
      frontImageDataUrl: frontImg || config.frontImageDataUrl,
      backImageDataUrl: backImg || config.backImageDataUrl,
      logoDataUrl: logoImg || config.logoDataUrl,
    };
  };

  const getBatchSvgElement = (): SVGSVGElement => {
    const el = batchSvgContainerRef.current?.querySelector('svg') as SVGSVGElement | null;
    if (!el) throw new Error('Molde SVG de lote não encontrado.');
    return el;
  };

  const buildFileName = (count: number): string => {
    const yearSlug = (config.anoText || '').replace(/[^0-9a-zA-Z]+/g, '') || 'lote';
    const stamp = new Date().toISOString().slice(0, 10);
    return `envelopes-dizimo-${count}-nomes-${yearSlug}-${stamp}.pdf`;
  };

  const generateBatchPdfBlob = async (names: string[]): Promise<Blob> => {
    const baseCfg = await prepareBaseConfigWithInlinedImages();
    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    try {
      for (let i = 0; i < names.length; i++) {
        const name = names[i];
        setProgress({
          current: i + 1,
          total: names.length,
          label: name || 'Envelope em branco',
        });

        flushSync(() => {
          setBatchRenderConfig({
            ...baseCfg,
            nomeText: name,
          });
        });

        // Allow one micro-tick for DOM image attribute update if needed
        const svgEl = getBatchSvgElement();
        const imgDataUrl = await renderSvgElementToDataUrl(svgEl, 300, 'image/jpeg', 0.97);

        if (i > 0) pdf.addPage('a4', 'landscape');
        pdf.addImage(imgDataUrl, 'JPEG', 0, 0, 297, 210, undefined, 'SLOW');
      }
    } finally {
      setBatchRenderConfig(null);
    }

    return pdf.output('blob');
  };

  const handlePrintSelected = async () => {
    if (targetNames.length === 0) {
      setFeedback({ type: 'err', text: 'Selecione pelo menos um membro para imprimir.' });
      return;
    }

    setBusyAction('print');
    setFeedback(null);
    try {
      const baseCfg = await prepareBaseConfigWithInlinedImages();
      const pagesHtml: string[] = [];

      try {
        for (let i = 0; i < targetNames.length; i++) {
          const name = targetNames[i];
          setProgress({
            current: i + 1,
            total: targetNames.length,
            label: name || 'Envelope em branco',
          });

          flushSync(() => {
            setBatchRenderConfig({
              ...baseCfg,
              nomeText: name,
            });
          });

          const svgEl = getBatchSvgElement();
          const clone = await inlineSvgImages(svgEl);
          clone.setAttribute('width', '297mm');
          clone.setAttribute('height', '210mm');
          const serialized = rewriteSvgDefsIds(new XMLSerializer().serializeToString(clone), i);
          pagesHtml.push(`<div class="batch-page">${serialized}</div>`);
        }
      } finally {
        setBatchRenderConfig(null);
      }

      const title = `Envelopes de Dízimo (${targetNames.length})`;
      const html = buildStyledDocumentHtml(
        title,
        pagesHtml.join('\n'),
        `
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          background: #E4E4E7 !important;
        }
        .batch-page {
          width: 297mm;
          height: 210mm;
          margin: 12px auto;
          background: #FFFFFF;
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.14);
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .batch-page svg {
          width: 297mm;
          height: 210mm;
          display: block;
        }
        @page {
          size: A4 landscape;
          margin: 0;
        }
        @media print {
          html, body {
            background: #FFFFFF !important;
            width: 297mm !important;
            height: auto !important;
            overflow: visible !important;
          }
          .batch-page {
            margin: 0 !important;
            box-shadow: none !important;
            page-break-after: always;
            break-after: page;
          }
          .batch-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
        `
      );

      openPrintPreview({
        title,
        subtitle: `${targetNames.length} folha(s) A4 paisagem — imprima em escala real 100%, sem ajustar à página.`,
        html,
        orientation: 'landscape',
      });

      setFeedback({
        type: 'ok',
        text: `${targetNames.length} envelope(s) pronto(s) para impressão em lote.`,
      });
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'err', text: 'Erro ao preparar impressão em lote.' });
    } finally {
      setBusyAction('idle');
      setProgress(null);
    }
  };

  const handleSavePdfToPc = async () => {
    if (targetNames.length === 0) {
      setFeedback({ type: 'err', text: 'Selecione pelo menos um membro para gerar o PDF.' });
      return;
    }

    setBusyAction('pc');
    setFeedback(null);
    try {
      const blob = await generateBatchPdfBlob(targetNames);
      const fileName = buildFileName(targetNames.length);
      const result = await saveBlobToPcFolder(blob, fileName);

      if (result === 'cancelled') {
        setFeedback({ type: 'ok', text: 'Salvamento cancelado.' });
      } else if (result === 'picker') {
        setFeedback({ type: 'ok', text: `PDF com ${targetNames.length} envelope(s) salvo na pasta escolhida.` });
      } else {
        setFeedback({ type: 'ok', text: `PDF com ${targetNames.length} envelope(s) baixado no computador.` });
      }
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'err', text: 'Erro ao gerar ou salvar o PDF no PC.' });
    } finally {
      setBusyAction('idle');
      setProgress(null);
    }
  };

  const handleSavePdfToApp = async () => {
    if (targetNames.length === 0) {
      setFeedback({ type: 'err', text: 'Selecione pelo menos um membro para salvar no app.' });
      return;
    }

    setBusyAction('app');
    setFeedback(null);
    try {
      const blob = await generateBatchPdfBlob(targetNames);
      const fileName = buildFileName(targetNames.length);
      const yearLabel = config.anoText.trim() ? `ANO ${config.anoText.trim()}` : 'Envelope';
      const title = `${yearLabel} — ${targetNames.length} envelope${targetNames.length === 1 ? '' : 's'}`;
      const record = await saveBatchPdfToApp({
        title,
        fileName,
        memberCount: targetNames.length,
        memberNames: targetNames.map((n) => n || 'Em branco'),
        yearText: config.anoText.trim(),
        blob,
      });

      setSavedPdfs((prev) => [record, ...prev]);
      setFeedback({ type: 'ok', text: `PDF salvo no app (${formatFileSize(record.sizeBytes)}).` });
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'err', text: 'Erro ao salvar o PDF no app.' });
    } finally {
      setBusyAction('idle');
      setProgress(null);
    }
  };

  const handlePreviewBatchPdf = async () => {
    if (targetNames.length === 0) {
      setFeedback({ type: 'err', text: 'Selecione pelo menos um membro para visualizar o PDF.' });
      return;
    }

    setBusyAction('preview');
    setFeedback(null);
    try {
      const blob = await generateBatchPdfBlob(targetNames);
      const fileName = buildFileName(targetNames.length);
      openPdfPreview({
        title: `Envelopes de Dízimo (${targetNames.length})`,
        subtitle: 'PDF único com uma folha A4 paisagem por membro selecionado.',
        blob,
        fileName,
      });
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'err', text: 'Erro ao gerar a prévia do PDF.' });
    } finally {
      setBusyAction('idle');
      setProgress(null);
    }
  };

  const handleOpenSavedPdf = (record: SavedBatchPdfRecord) => {
    openPdfPreview({
      title: record.title,
      subtitle: `${record.memberCount} envelope(s) · salvo em ${formatSavedDate(record.createdAt)}`,
      blob: record.blob,
      fileName: record.fileName,
    });
  };

  const handleDownloadSavedPdf = async (record: SavedBatchPdfRecord) => {
    try {
      const result = await saveBlobToPcFolder(record.blob, record.fileName);
      if (result === 'picker') {
        setFeedback({ type: 'ok', text: `"${record.fileName}" salvo na pasta escolhida.` });
      } else if (result === 'download') {
        setFeedback({ type: 'ok', text: `"${record.fileName}" baixado no computador.` });
      }
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'err', text: 'Não foi possível salvar o arquivo no PC.' });
    }
  };

  const handleDeleteSavedPdf = async (record: SavedBatchPdfRecord) => {
    try {
      await deleteSavedBatchPdf(record.id);
      setSavedPdfs((prev) => prev.filter((item) => item.id !== record.id));
      setFeedback({ type: 'ok', text: 'PDF removido da lista do app.' });
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'err', text: 'Erro ao excluir o PDF salvo.' });
    }
  };

  const surfaceStyle: React.CSSProperties = {
    backgroundColor: 'var(--ui-surface)',
    borderColor: 'var(--ui-border)',
    color: 'var(--ui-text)',
  };

  const isBusy = busyAction !== 'idle';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Hidden SVG used synchronously for batch rendering */}
      <div
        ref={batchSvgContainerRef}
        className="hidden"
        aria-hidden="true"
      >
        {batchRenderConfig && (
          <EnvelopeDieLineSvg
            svgId="envelope-batch-svg"
            config={batchRenderConfig}
            geo={geo}
            layers={{
              ...layers,
              printerMargin: false,
              gridCm: false,
            }}
            showRulers={false}
          />
        )}
      </div>

      {/* Left: Member Checklist */}
      <section
        className="xl:col-span-8 rounded-2xl border overflow-hidden flex flex-col"
        style={surfaceStyle}
      >
        <div
          className="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--ui-surface-subtle)',
            borderColor: 'var(--ui-border)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <Users className="w-4 h-4 shrink-0" style={{ color: '#DB2777' }} />
            <div>
              <h2 className="text-sm font-bold leading-tight" style={{ color: 'var(--ui-text)' }}>
                Nomes dos membros
              </h2>
              <p className="text-xs" style={{ color: 'var(--ui-text-muted)' }}>
                {selectedMembers.length} selecionado{selectedMembers.length === 1 ? '' : 's'} de{' '}
                {sortedMembers.length} cadastrado{sortedMembers.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleAllFiltered}
              disabled={filteredMembers.length === 0 || isBusy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-opacity hover:opacity-85 disabled:opacity-45 disabled:cursor-not-allowed"
              style={{
                backgroundColor: 'var(--ui-surface)',
                borderColor: 'var(--ui-border)',
                color: 'var(--ui-text)',
              }}
            >
              {allFilteredSelected ? (
                <Square className="w-3.5 h-3.5" />
              ) : (
                <CheckSquare className="w-3.5 h-3.5" />
              )}
              {allFilteredSelected ? 'Desmarcar filtrados' : 'Selecionar todos'}
            </button>

            {selectedKeys.size > 0 && (
              <button
                type="button"
                onClick={handleClearSelection}
                disabled={isBusy}
                className="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-opacity hover:opacity-85 disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--ui-surface)',
                  borderColor: 'var(--ui-border)',
                  color: 'var(--ui-text-secondary)',
                }}
              >
                Limpar
              </button>
            )}
          </div>
        </div>

        {/* Search & Status Filter */}
        <div
          className="px-5 py-3 border-b flex flex-col sm:flex-row gap-2.5"
          style={{ borderColor: 'var(--ui-border)' }}
        >
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--ui-text-muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar membro pelo nome..."
              className="w-full h-9 pl-9 pr-3 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-pink-500/30"
              style={{
                backgroundColor: 'var(--ui-surface-subtle)',
                borderColor: 'var(--ui-border)',
                color: 'var(--ui-text)',
              }}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filtrar por status"
            className="h-9 px-3 rounded-xl border text-xs font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-pink-500/30"
            style={{
              backgroundColor: 'var(--ui-surface-subtle)',
              borderColor: 'var(--ui-border)',
              color: 'var(--ui-text)',
            }}
          >
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st === 'Todos' ? 'Todos os status' : st}
              </option>
            ))}
          </select>
        </div>

        {/* Checklist */}
        <div className="max-h-[520px] overflow-y-auto divide-y" style={{ borderColor: 'var(--ui-border)' }}>
          {sortedMembers.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <Users className="w-8 h-8 mx-auto opacity-35" style={{ color: 'var(--ui-text-muted)' }} />
              <p className="text-sm font-semibold" style={{ color: 'var(--ui-text)' }}>
                Nenhum membro cadastrado
              </p>
              <p className="text-xs" style={{ color: 'var(--ui-text-muted)' }}>
                Cadastre os membros no módulo de Cadastro para selecioná-los aqui.
              </p>
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="px-6 py-10 text-center space-y-1">
              <p className="text-sm font-semibold" style={{ color: 'var(--ui-text)' }}>
                Nenhum resultado encontrado
              </p>
              <p className="text-xs" style={{ color: 'var(--ui-text-muted)' }}>
                Tente limpar a busca ou mudar o filtro de status.
              </p>
            </div>
          ) : (
            filteredMembers.map((member) => {
              const checked = selectedKeys.has(member._key);
              const cargo = typeof member.cargo === 'string' ? member.cargo.trim() : '';
              const status = typeof member.status === 'string' ? member.status.trim() : 'Ativo';
              return (
                <label
                  key={member._key}
                  className="flex items-center gap-3 px-5 py-2.5 cursor-pointer transition-colors select-none"
                  style={{
                    backgroundColor: checked ? 'var(--ui-surface-subtle)' : 'transparent',
                    borderColor: 'var(--ui-border)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isBusy}
                    onChange={() => toggleMember(member._key)}
                    className="w-4 h-4 rounded accent-[#DB2777] cursor-pointer shrink-0"
                  />
                  <div className="min-w-0 flex-1 flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`text-sm truncate ${checked ? 'font-semibold' : 'font-medium'}`}
                      style={{ color: 'var(--ui-text)' }}
                    >
                      {member._nome}
                    </span>
                    <div className="flex items-center gap-2 text-[11px] shrink-0">
                      {cargo && (
                        <span style={{ color: 'var(--ui-text-muted)' }}>{cargo}</span>
                      )}
                      <span
                        className="px-2 py-0.5 rounded-md border font-medium"
                        style={{
                          borderColor: 'var(--ui-border)',
                          color: 'var(--ui-text-secondary)',
                          backgroundColor: 'var(--ui-surface)',
                        }}
                      >
                        {status}
                      </span>
                    </div>
                  </div>
                </label>
              );
            })
          )}
        </div>
      </section>

      {/* Right: Batch Actions & Saved PDFs */}
      <div className="xl:col-span-4 space-y-4 xl:sticky xl:top-5">
        <section className="rounded-2xl border p-5 space-y-4" style={surfaceStyle}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold" style={{ color: 'var(--ui-text)' }}>
                Imprimir / salvar em lote
              </h3>
              <p className="text-xs mt-0.5" style={{ color: 'var(--ui-text-muted)' }}>
                Usa a arte e as medidas atuais do estúdio, trocando apenas o nome em cada folha A4.
              </p>
            </div>
            <button
              type="button"
              onClick={onEditArt}
              className="inline-flex items-center gap-1 text-xs font-semibold shrink-0 cursor-pointer hover:underline"
              style={{ color: 'var(--ui-accent-text)' }}
            >
              <Palette className="w-3.5 h-3.5" />
              Arte
            </button>
          </div>

          <div
            className="rounded-xl border p-3 text-xs space-y-1.5"
            style={{
              backgroundColor: 'var(--ui-surface-subtle)',
              borderColor: 'var(--ui-border)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span style={{ color: 'var(--ui-text-muted)' }}>Envelopes no lote</span>
              <span className="font-bold font-mono tabular-nums" style={{ color: 'var(--ui-text)' }}>
                {targetNames.length}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span style={{ color: 'var(--ui-text-muted)' }}>Ano no topo</span>
              <span className="font-semibold" style={{ color: 'var(--ui-text)' }}>
                {config.anoText.trim() ? `ANO ${config.anoText.trim()}` : 'ANO'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span style={{ color: 'var(--ui-text-muted)' }}>Frente / Verso</span>
              <span className="font-mono tabular-nums" style={{ color: 'var(--ui-text)' }}>
                {formatCmFixed(geo.panelW, 1).replace(' cm', '')} × {formatCmFixed(geo.panelH, 1)}
              </span>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeBlank}
              disabled={isBusy}
              onChange={(e) => onChangeIncludeBlank(e.target.checked)}
              className="w-4 h-4 rounded accent-[#DB2777] cursor-pointer shrink-0"
            />
            <span style={{ color: 'var(--ui-text-secondary)' }}>
              Incluir 1 envelope sem nome (em branco)
            </span>
          </label>

          {progress && (
            <div
              className="rounded-xl border p-3 space-y-1.5"
              style={{
                backgroundColor: 'var(--ui-surface-subtle)',
                borderColor: 'var(--ui-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold flex items-center gap-1.5 truncate" style={{ color: 'var(--ui-text)' }}>
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span className="truncate">{progress.label}</span>
                </span>
                <span className="font-mono tabular-nums shrink-0" style={{ color: 'var(--ui-text-muted)' }}>
                  {progress.current}/{progress.total}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full overflow-hidden bg-black/10">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${Math.round((progress.current / Math.max(1, progress.total)) * 100)}%`,
                    backgroundColor: '#DB2777',
                  }}
                />
              </div>
            </div>
          )}

          {feedback && (
            <div
              className="rounded-xl border p-2.5 text-xs flex items-start gap-2"
              style={
                feedback.type === 'ok'
                  ? {
                      backgroundColor: 'var(--ui-ok-bg)',
                      borderColor: 'var(--ui-ok-border)',
                      color: 'var(--ui-ok-text)',
                    }
                  : {
                      backgroundColor: 'var(--ui-warn-bg)',
                      borderColor: 'var(--ui-warn-border)',
                      color: 'var(--ui-warn-text)',
                    }
              }
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="space-y-2">
            <button
              type="button"
              onClick={handlePrintSelected}
              disabled={isBusy || targetNames.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed"
              style={{ backgroundColor: '#DB2777' }}
            >
              <Printer className="w-4 h-4" />
              {busyAction === 'print'
                ? 'Preparando impressão...'
                : `Imprimir selecionados (${targetNames.length})`}
            </button>

            <button
              type="button"
              onClick={handleSavePdfToPc}
              disabled={isBusy || targetNames.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed"
              style={{
                backgroundColor: 'var(--ui-accent)',
                borderColor: 'var(--ui-accent)',
                color: '#FFFFFF',
              }}
            >
              <FolderDown className="w-4 h-4" />
              {busyAction === 'pc'
                ? 'Gerando PDF...'
                : 'Salvar PDF em uma pasta no PC'}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleSavePdfToApp}
                disabled={isBusy || targetNames.length === 0}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: 'var(--ui-surface-subtle)',
                  borderColor: 'var(--ui-border)',
                  color: 'var(--ui-text)',
                }}
              >
                <HardDriveDownload className="w-3.5 h-3.5" />
                {busyAction === 'app' ? 'Salvando...' : 'Salvar no app'}
              </button>

              <button
                type="button"
                onClick={handlePreviewBatchPdf}
                disabled={isBusy || targetNames.length === 0}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: 'var(--ui-surface-subtle)',
                  borderColor: 'var(--ui-border)',
                  color: 'var(--ui-text)',
                }}
              >
                <Eye className="w-3.5 h-3.5" />
                {busyAction === 'preview' ? 'Abrindo...' : 'Visualizar PDF'}
              </button>
            </div>
          </div>
        </section>

        {/* Saved PDFs in App */}
        <section className="rounded-2xl border overflow-hidden" style={surfaceStyle}>
          <div
            className="px-4 py-3 border-b flex items-center justify-between"
            style={{
              backgroundColor: 'var(--ui-surface-subtle)',
              borderColor: 'var(--ui-border)',
            }}
          >
            <span className="text-xs font-bold flex items-center gap-2" style={{ color: 'var(--ui-text)' }}>
              <FolderOpen className="w-3.5 h-3.5" style={{ color: 'var(--ui-accent-text)' }} />
              PDFs salvos no app
            </span>
            <span className="text-[11px] font-mono tabular-nums" style={{ color: 'var(--ui-text-muted)' }}>
              {savedPdfs.length}
            </span>
          </div>

          <div className="max-h-[280px] overflow-y-auto divide-y" style={{ borderColor: 'var(--ui-border)' }}>
            {loadingSaved ? (
              <div className="p-4 text-xs text-center" style={{ color: 'var(--ui-text-muted)' }}>
                Carregando PDFs salvos...
              </div>
            ) : savedPdfs.length === 0 ? (
              <div className="p-4 text-xs text-center" style={{ color: 'var(--ui-text-muted)' }}>
                Nenhum PDF salvo ainda. Use “Salvar no app” para guardar um lote aqui.
              </div>
            ) : (
              savedPdfs.map((record) => (
                <div
                  key={record.id}
                  className="p-3.5 space-y-2"
                  style={{ borderColor: 'var(--ui-border)' }}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate" style={{ color: 'var(--ui-text)' }}>
                      {record.title}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums truncate" style={{ color: 'var(--ui-text-muted)' }}>
                      {formatSavedDate(record.createdAt)} · {formatFileSize(record.sizeBytes)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenSavedPdf(record)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer hover:opacity-85"
                      style={{
                        backgroundColor: 'var(--ui-surface-subtle)',
                        borderColor: 'var(--ui-border)',
                        color: 'var(--ui-text)',
                      }}
                    >
                      <Eye className="w-3 h-3" />
                      Abrir
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadSavedPdf(record)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer hover:opacity-85"
                      style={{
                        backgroundColor: 'var(--ui-surface-subtle)',
                        borderColor: 'var(--ui-border)',
                        color: 'var(--ui-text)',
                      }}
                    >
                      <Download className="w-3 h-3" />
                      PC
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSavedPdf(record)}
                      aria-label={`Excluir ${record.title}`}
                      className="ml-auto inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer hover:opacity-85"
                      style={{
                        backgroundColor: 'var(--ui-surface)',
                        borderColor: 'var(--ui-border)',
                        color: '#DC2626',
                      }}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
