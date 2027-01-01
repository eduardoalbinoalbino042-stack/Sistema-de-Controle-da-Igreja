import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FolderDown,
  HardDriveDownload,
  Printer,
  Scissors,
  Users,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import {
  buildStyledDocumentHtml,
  openPdfPreview,
  openPrintPreview,
} from '../../../../lib/printPreviewStore';
import { formatCmFixed } from '../geometry/envelopeMath';
import {
  formatFileSize,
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

interface FormularioDizimoTabProps {
  members: MemberItem[];
  selectedKeys: Set<string>;
  onChangeSelectedKeys: React.Dispatch<React.SetStateAction<Set<string>>>;
  includeBlank: boolean;
  onChangeIncludeBlank: (value: boolean) => void;
  anoText: string;
  onChangeAnoText: (value: string) => void;
  panelWidthCm: number;
  panelHeightCm: number;
  onOpenMembersTab: () => void;
}

const MONTHS_BASE = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const HEADER_COLOR = '#6E6E6E';

function getMemberKey(member: MemberItem, index: number): string {
  return String(member.id || `${member.nome || 'membro'}-${index}`);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

function buildSlipHtml(
  memberName: string,
  yearText: string,
  rows: string[],
  showCutGuides: boolean
): string {
  const safeName = escapeHtml(memberName);
  const safeYear = escapeHtml(yearText);
  const rowsHtml = rows
    .map(
      (label) => `
      <tr>
        <td class="col-mes">${escapeHtml(label)}</td>
        <td class="col-val"></td>
        <td class="col-val"></td>
        <td class="col-ass"></td>
      </tr>`
    )
    .join('');

  return `
  <div class="slip-wrap${showCutGuides ? ' has-cut' : ''}">
    <div class="slip">
      <div class="slip-header">DÍZIMO</div>
      <div class="slip-info">
        <div class="slip-info-top">
          <div class="nome-tab">Nome</div>
          <div class="ano-pill">
            <span class="ano-label">ANO</span>
            <span class="ano-val">${safeYear}</span>
          </div>
        </div>
        <div class="slip-name">${safeName || '&nbsp;'}</div>
      </div>
      <div class="slip-gap"></div>
      <table class="slip-table">
        <thead>
          <tr>
            <th class="col-mes">Mês</th>
            <th class="col-val">Dízimo</th>
            <th class="col-val">Oferta</th>
            <th class="col-ass">Ass. Tes.</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>
  </div>`;
}

function drawFormSlipPdf(
  pdf: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  memberName: string,
  yearText: string,
  rows: string[],
  showCutGuides: boolean
) {
  if (showCutGuides) {
    pdf.setDrawColor(160, 160, 160);
    pdf.setLineWidth(0.2);
    pdf.setLineDashPattern([1.5, 1.5], 0);
    pdf.rect(x - 1.2, y - 1.2, w + 2.4, h + 2.4);
    pdf.setLineDashPattern([], 0);
  }

  const headerH = 16.5;
  const infoTopH = 9.5;
  const nameH = 12.5;
  const gapH = 6.5;
  const tableY = y + headerH + infoTopH + nameH + gapH;
  const tableH = h - (headerH + infoTopH + nameH + gapH);
  const theadH = 8.5;
  const rowH = (tableH - theadH) / rows.length;

  // Header box
  pdf.setFillColor(110, 110, 110);
  pdf.setDrawColor(20, 20, 20);
  pdf.setLineWidth(0.4);
  pdf.rect(x, y, w, headerH, 'FD');

  // Header title: DÍZIMO
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('times', 'bold');
  pdf.setFontSize(26);
  const titleText = 'D Í Z I M O';
  pdf.text(titleText, x + w / 2, y + headerH / 2 + 2.8, { align: 'center' });

  // Info block outer border
  const infoY = y + headerH;
  pdf.setFillColor(255, 255, 255);
  pdf.rect(x, infoY, w, infoTopH + nameH, 'FD');

  // Horizontal line between infoTop and name
  const nameLineY = infoY + infoTopH;

  // "Nome" small tab sitting on top of nameLineY
  const tabX = x + 1.8;
  const tabW = 19;
  const tabH = 4.6;
  const tabY = nameLineY - tabH;
  pdf.setDrawColor(20, 20, 20);
  pdf.setLineWidth(0.35);
  pdf.setFillColor(255, 255, 255);
  pdf.roundedRect(tabX, tabY, tabW, tabH + 0.8, 1.3, 1.3, 'FD');
  // Cover bottom rounded corners of tab to sit flat on line
  pdf.setFillColor(255, 255, 255);
  pdf.rect(tabX + 0.15, nameLineY - 1.2, tabW - 0.3, 1.6, 'F');
  pdf.line(x, nameLineY, x + w, nameLineY);
  // Redraw tab left & right vertical strokes down to line
  pdf.line(tabX, nameLineY - 1.4, tabX, nameLineY);
  pdf.line(tabX + tabW, nameLineY - 1.4, tabX + tabW, nameLineY);

  pdf.setTextColor(20, 20, 20);
  pdf.setFont('helvetica', 'bolditalic');
  pdf.setFontSize(8.2);
  pdf.text('Nome', tabX + tabW / 2, tabY + tabH - 1.2, { align: 'center' });

  // "ANO 2027" pill on top right
  const pillW = 36;
  const pillH = 6.6;
  const pillX = x + w - pillW - 1.8;
  const pillY = infoY + 1.4;
  pdf.setDrawColor(20, 20, 20);
  pdf.setLineWidth(0.35);
  pdf.setFillColor(255, 255, 255);
  pdf.roundedRect(pillX, pillY, pillW, pillH, 1.4, 1.4, 'FD');

  pdf.setTextColor(20, 20, 20);
  pdf.setFont('helvetica', 'bolditalic');
  pdf.setFontSize(10.5);
  pdf.text('A N O', pillX + 9.5, pillY + pillH / 2 + 1.3, { align: 'center' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(11.5);
  pdf.text(yearText || '', pillX + pillW - 10, pillY + pillH / 2 + 1.4, { align: 'center' });

  // Member Name (auto-fit font size)
  if (memberName) {
    pdf.setTextColor(20, 20, 20);
    pdf.setFont('helvetica', 'bolditalic');
    let fontSize = 11.2;
    pdf.setFontSize(fontSize);
    while (pdf.getTextWidth(memberName) > w - 6 && fontSize > 7.2) {
      fontSize -= 0.4;
      pdf.setFontSize(fontSize);
    }
    pdf.text(memberName, x + w / 2, nameLineY + nameH / 2 + 1.4, { align: 'center' });
  }

  // Table columns (sum = w = 93 mm)
  const colMesW = 26.5;
  const colValW = (w - colMesW) / 3;
  const colXs = [x, x + colMesW, x + colMesW + colValW, x + colMesW + colValW * 2, x + w];

  // Table header
  pdf.setFillColor(110, 110, 110);
  pdf.setDrawColor(20, 20, 20);
  pdf.setLineWidth(0.35);
  pdf.rect(x, tableY, w, theadH, 'FD');

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.8);
  const headTextY = tableY + theadH / 2 + 1.2;
  pdf.text('Mês', colXs[0] + 2, headTextY, { align: 'left' });
  pdf.text('Dízimo', colXs[1] + colValW / 2, headTextY, { align: 'center' });
  pdf.text('Oferta', colXs[2] + colValW / 2, headTextY, { align: 'center' });
  pdf.text('Ass. Tes.', colXs[3] + colValW / 2, headTextY, { align: 'center' });

  // Table rows
  pdf.setTextColor(20, 20, 20);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.8);
  rows.forEach((label, idx) => {
    const ry = tableY + theadH + idx * rowH;
    pdf.setFillColor(255, 255, 255);
    pdf.rect(x, ry, w, rowH, 'FD');
    pdf.text(label, colXs[0] + 2, ry + rowH / 2 + 1.2, { align: 'left' });
  });

  // Vertical dividers inside table
  pdf.setDrawColor(20, 20, 20);
  pdf.setLineWidth(0.3);
  for (let c = 1; c < 4; c++) {
    pdf.line(colXs[c], tableY + theadH, colXs[c], tableY + tableH);
  }
  // Crisp outer border around table
  pdf.setLineWidth(0.42);
  pdf.rect(x, tableY, w, tableH);
}

export const FormularioDizimoTab: React.FC<FormularioDizimoTabProps> = ({
  members,
  selectedKeys,
  onChangeSelectedKeys,
  includeBlank,
  onChangeIncludeBlank,
  anoText,
  onChangeAnoText,
  panelWidthCm,
  panelHeightCm,
  onOpenMembersTab,
}) => {
  const [lastRowLabel, setLastRowLabel] = useState('10º Terc.');
  const [showCutGuides, setShowCutGuides] = useState(true);
  const [fillLastPageBlank, setFillLastPageBlank] = useState(false);
  const [previewPageIndex, setPreviewPageIndex] = useState(0);
  const [busyAction, setBusyAction] = useState<'idle' | 'print' | 'pc' | 'app' | 'preview'>('idle');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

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

  const selectedMembers = useMemo(
    () => sortedMembers.filter((m) => selectedKeys.has(m._key)),
    [sortedMembers, selectedKeys]
  );

  const rows = useMemo(
    () => [...MONTHS_BASE, lastRowLabel.trim() || '10º Terc.'],
    [lastRowLabel]
  );

  const targetNames = useMemo(() => {
    const list = selectedMembers.map((m) => m._nome);
    if (includeBlank) list.push('');
    if (list.length === 0) return [];
    if (fillLastPageBlank) {
      const rem = list.length % 3;
      if (rem !== 0) {
        const extra = 3 - rem;
        for (let i = 0; i < extra; i++) list.push('');
      }
    }
    return list;
  }, [selectedMembers, includeBlank, fillLastPageBlank]);

  const previewNames = useMemo(() => {
    if (targetNames.length > 0) return targetNames;
    // Empty preview shows 3 clean template slips so the user always sees the layout
    return ['', '', ''];
  }, [targetNames]);

  const pages = useMemo(() => chunkArray(previewNames, 3), [previewNames]);
  const safePageIndex = Math.min(previewPageIndex, Math.max(0, pages.length - 1));
  const currentPageSlips = pages[safePageIndex] || ['', '', ''];

  const yearClean = anoText.trim() || '2027';

  const handleSelectAllMembers = () => {
    onChangeSelectedKeys(new Set(sortedMembers.map((m) => m._key)));
  };

  const generatePdfBlob = (): Blob => {
    const list = targetNames.length > 0 ? targetNames : ['', '', ''];
    const pdfPages = chunkArray(list, 3);
    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const marginX = 4;
    const marginY = 4;
    const gapX = 5;
    const cardW = (297 - marginX * 2 - gapX * 2) / 3; // 93 mm
    const cardH = 160; // fits inside 11 × 17 cm envelope

    pdfPages.forEach((group, pIdx) => {
      if (pIdx > 0) pdf.addPage('a4', 'landscape');
      group.forEach((name, sIdx) => {
        const x = marginX + sIdx * (cardW + gapX);
        drawFormSlipPdf(pdf, x, marginY, cardW, cardH, name, yearClean, rows, showCutGuides);
      });
    });

    return pdf.output('blob');
  };

  const buildFileName = (): string => {
    const count = targetNames.length > 0 ? targetNames.length : 3;
    const ySlug = yearClean.replace(/[^0-9a-zA-Z]+/g, '') || 'ano';
    const stamp = new Date().toISOString().slice(0, 10);
    return `formularios-dizimo-${count}-un-${ySlug}-${stamp}.pdf`;
  };

  const handlePrint = () => {
    setBusyAction('print');
    setFeedback(null);
    try {
      const list = targetNames.length > 0 ? targetNames : ['', '', ''];
      const printPages = chunkArray(list, 3);

      const pagesHtml = printPages
        .map(
          (group) => `
          <div class="form-page">
            <div class="slips-row">
              ${group.map((name) => buildSlipHtml(name, yearClean, rows, showCutGuides)).join('\n')}
            </div>
          </div>`
        )
        .join('\n');

      const html = buildStyledDocumentHtml(
        `Formulários de Dízimo — ANO ${yearClean} (${list.length})`,
        pagesHtml,
        `
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          background: #E4E4E7 !important;
          font-family: Arial, Helvetica, sans-serif !important;
        }
        .form-page {
          width: 297mm;
          height: 210mm;
          margin: 12px auto;
          padding: 4mm;
          box-sizing: border-box;
          background: #FFFFFF;
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.14);
          overflow: hidden;
        }
        .slips-row {
          display: grid;
          grid-template-columns: repeat(3, 93mm);
          column-gap: 5mm;
          align-items: start;
        }
        .slip-wrap {
          box-sizing: border-box;
        }
        .slip-wrap.has-cut {
          outline: 0.25mm dashed #A1A1AA;
          outline-offset: 1mm;
        }
        .slip {
          width: 93mm;
          height: 160mm;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          background: #FFFFFF;
          color: #111111;
        }
        .slip-header {
          height: 16.5mm;
          background: ${HEADER_COLOR};
          border: 0.4mm solid #141414;
          color: #FFFFFF;
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: Georgia, "Times New Roman", serif;
          font-size: 25pt;
          font-weight: 700;
          letter-spacing: 2.2mm;
          text-indent: 2.2mm;
        }
        .slip-info {
          border-left: 0.4mm solid #141414;
          border-right: 0.4mm solid #141414;
          border-bottom: 0.4mm solid #141414;
          background: #FFFFFF;
        }
        .slip-info-top {
          height: 9.5mm;
          border-bottom: 0.35mm solid #141414;
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          padding: 0 1.8mm;
        }
        .nome-tab {
          width: 19mm;
          height: 4.8mm;
          border: 0.35mm solid #141414;
          border-bottom: none;
          border-radius: 1.4mm 1.4mm 0 0;
          background: #FFFFFF;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 8.2pt;
          font-weight: 700;
          font-style: italic;
          color: #141414;
          margin-bottom: -0.35mm;
          z-index: 2;
        }
        .ano-pill {
          height: 6.6mm;
          min-width: 35mm;
          border: 0.35mm solid #141414;
          border-radius: 1.4mm;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 2.6mm;
          margin-bottom: 1.4mm;
          gap: 3mm;
          box-sizing: border-box;
        }
        .ano-label {
          font-size: 10pt;
          font-weight: 700;
          font-style: italic;
          letter-spacing: 0.7mm;
        }
        .ano-val {
          font-size: 11.2pt;
          font-weight: 500;
        }
        .slip-name {
          height: 12.5mm;
          display: flex;
          align-items: center;
          justify-content: center;
          text-align: center;
          padding: 0 2mm;
          font-size: 11pt;
          font-weight: 700;
          font-style: italic;
          line-height: 1.15;
          overflow: hidden;
        }
        .slip-gap {
          height: 6.5mm;
        }
        .slip-table {
          width: 100%;
          flex: 1;
          border-collapse: collapse;
          table-layout: fixed;
          border: 0.42mm solid #141414;
        }
        .slip-table th {
          height: 8.5mm;
          background: ${HEADER_COLOR};
          color: #FFFFFF;
          font-size: 8.8pt;
          font-weight: 700;
          border-bottom: 0.4mm solid #141414;
          padding: 0 1.8mm;
        }
        .slip-table th.col-mes { text-align: left; }
        .slip-table th.col-val,
        .slip-table th.col-ass { text-align: center; }
        .slip-table td {
          border: 0.3mm solid #141414;
          padding: 0 1.8mm;
          font-size: 8.8pt;
          color: #141414;
          height: 8.1mm;
          background: #FFFFFF;
        }
        .col-mes { width: 26.5mm; }
        .col-val { width: 22.16mm; }
        .col-ass { width: 22.16mm; }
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
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .form-page {
            margin: 0 !important;
            box-shadow: none !important;
            page-break-after: always;
            break-after: page;
          }
          .form-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
        `
      );

      openPrintPreview({
        title: `Formulários de Dízimo — ANO ${yearClean}`,
        subtitle: `${list.length} formulário(s) em ${printPages.length} folha(s) A4 paisagem (3 por folha, 9,3 × 16,0 cm).`,
        html,
        orientation: 'landscape',
      });
      setFeedback({
        type: 'ok',
        text: `${list.length} formulário(s) pronto(s) em ${printPages.length} folha(s) A4.`,
      });
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'err', text: 'Erro ao preparar impressão dos formulários.' });
    } finally {
      setBusyAction('idle');
    }
  };

  const handleSavePdfToPc = async () => {
    setBusyAction('pc');
    setFeedback(null);
    try {
      const blob = generatePdfBlob();
      const fileName = buildFileName();
      const result = await saveBlobToPcFolder(blob, fileName);
      if (result === 'cancelled') {
        setFeedback({ type: 'ok', text: 'Salvamento cancelado.' });
      } else if (result === 'picker') {
        setFeedback({ type: 'ok', text: `PDF dos formulários salvo na pasta escolhida.` });
      } else {
        setFeedback({ type: 'ok', text: `PDF dos formulários baixado no computador.` });
      }
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'err', text: 'Erro ao gerar PDF dos formulários.' });
    } finally {
      setBusyAction('idle');
    }
  };

  const handleSavePdfToApp = async () => {
    setBusyAction('app');
    setFeedback(null);
    try {
      const list = targetNames.length > 0 ? targetNames : ['', '', ''];
      const blob = generatePdfBlob();
      const fileName = buildFileName();
      const record = await saveBatchPdfToApp({
        title: `Formulários ANO ${yearClean} — ${list.length} un.`,
        fileName,
        memberCount: list.length,
        memberNames: list.map((n) => n || 'Em branco'),
        yearText: yearClean,
        blob,
      });
      setFeedback({
        type: 'ok',
        text: `PDF salvo na aba Membros → PDFs salvos (${formatFileSize(record.sizeBytes)}).`,
      });
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'err', text: 'Erro ao salvar PDF no app.' });
    } finally {
      setBusyAction('idle');
    }
  };

  const handlePreviewPdf = () => {
    setBusyAction('preview');
    setFeedback(null);
    try {
      const list = targetNames.length > 0 ? targetNames : ['', '', ''];
      const blob = generatePdfBlob();
      const fileName = buildFileName();
      openPdfPreview({
        title: `Formulários de Dízimo — ANO ${yearClean} (${list.length})`,
        subtitle: '3 formulários por folha A4 paisagem — prontos para cortar e colocar no envelope.',
        blob,
        fileName,
      });
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'err', text: 'Erro ao gerar prévia do PDF.' });
    } finally {
      setBusyAction('idle');
    }
  };

  const surfaceStyle: React.CSSProperties = {
    backgroundColor: 'var(--ui-surface)',
    borderColor: 'var(--ui-border)',
    color: 'var(--ui-text)',
  };

  const isBusy = busyAction !== 'idle';
  const totalRealPages = Math.ceil((targetNames.length || 3) / 3);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left: Live A4 Preview (3 slips per sheet) */}
      <section className="xl:col-span-8 rounded-2xl border overflow-hidden" style={surfaceStyle}>
        <div
          className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: 'var(--ui-surface-subtle)',
            borderColor: 'var(--ui-border)',
          }}
        >
          <div className="min-w-0">
            <h2 className="text-sm font-bold leading-tight" style={{ color: 'var(--ui-text)' }}>
              Prévia da folha A4 (3 formulários por folha)
            </h2>
            <p className="text-xs" style={{ color: 'var(--ui-text-muted)' }}>
              {targetNames.length > 0
                ? `${targetNames.length} formulário(s) usando os mesmos nomes e ano dos envelopes`
                : 'Mostrando 3 formulários em branco — selecione membros na aba Membros'}
            </p>
          </div>

          {pages.length > 1 && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewPageIndex((p) => Math.max(0, p - 1))}
                disabled={safePageIndex === 0}
                className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--ui-surface)',
                  borderColor: 'var(--ui-border)',
                  color: 'var(--ui-text)',
                }}
                aria-label="Página anterior"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-mono tabular-nums px-1.5" style={{ color: 'var(--ui-text)' }}>
                {safePageIndex + 1} / {pages.length}
              </span>
              <button
                type="button"
                onClick={() => setPreviewPageIndex((p) => Math.min(pages.length - 1, p + 1))}
                disabled={safePageIndex >= pages.length - 1}
                className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--ui-surface)',
                  borderColor: 'var(--ui-border)',
                  color: 'var(--ui-text)',
                }}
                aria-label="Próxima página"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Sheet Container */}
        <div
          className="p-4 sm:p-5 overflow-x-auto"
          style={{ backgroundColor: 'var(--ui-canvas)' }}
        >
          <div
            className="mx-auto bg-white shadow-[0_14px_38px_-14px_rgba(0,0,0,0.22)] border border-black/10 p-[1.35%]"
            style={{
              aspectRatio: '297 / 210',
              minWidth: 640,
              maxWidth: 920,
              containerType: 'inline-size',
            }}
          >
            <div className="grid grid-cols-3 h-[76.2%]" style={{ gap: '1.7%' }}>
              {currentPageSlips.map((name, idx) => (
                <div
                  key={`${safePageIndex}-${idx}`}
                  className={showCutGuides ? 'outline outline-1 outline-dashed outline-zinc-400 outline-offset-2' : ''}
                >
                  <div className="w-full h-full flex flex-col bg-white text-[#111111] font-sans">
                    {/* Header */}
                    <div
                      className="flex items-center justify-center text-white font-bold border border-[#141414]"
                      style={{
                        height: '10.3%',
                        backgroundColor: HEADER_COLOR,
                        fontFamily: "Georgia, 'Times New Roman', serif",
                        fontSize: '2.9cqi',
                        letterSpacing: '0.75cqi',
                        textIndent: '0.75cqi',
                      }}
                    >
                      DÍZIMO
                    </div>

                    {/* Info Block */}
                    <div className="border-x border-b border-[#141414] flex flex-col" style={{ height: '13.75%' }}>
                      <div
                        className="flex items-end justify-between border-b border-[#141414]"
                        style={{ height: '43%', padding: '0 2%' }}
                      >
                        <div
                          className="border border-b-0 border-[#141414] rounded-t-[3px] bg-white flex items-center justify-center font-bold italic -mb-px z-10"
                          style={{
                            width: '21%',
                            height: '52%',
                            fontSize: '0.92cqi',
                          }}
                        >
                          Nome
                        </div>
                        <div
                          className="border border-[#141414] rounded-[3px] flex items-center justify-between"
                          style={{
                            height: '72%',
                            minWidth: '39%',
                            padding: '0 3%',
                            marginBottom: '1.2%',
                            gap: '1cqi',
                          }}
                        >
                          <span className="font-bold italic" style={{ fontSize: '1.1cqi', letterSpacing: '0.2cqi' }}>
                            ANO
                          </span>
                          <span className="font-medium" style={{ fontSize: '1.22cqi' }}>
                            {yearClean}
                          </span>
                        </div>
                      </div>

                      <div
                        className="flex-1 flex items-center justify-center text-center font-bold italic px-1 leading-tight overflow-hidden"
                        style={{ fontSize: '1.18cqi' }}
                      >
                        <span className="truncate w-full">{name || '\u00A0'}</span>
                      </div>
                    </div>

                    {/* Spacer */}
                    <div style={{ height: '4%' }} />

                    {/* Table */}
                    <table
                      className="w-full flex-1 border-collapse table-fixed border border-[#141414]"
                      style={{ height: '71.95%' }}
                    >
                      <thead>
                        <tr style={{ backgroundColor: HEADER_COLOR, color: '#FFFFFF' }}>
                          <th
                            className="border-b border-[#141414] text-left font-bold px-1.5"
                            style={{ width: '28.5%', fontSize: '0.96cqi', height: '7.5%' }}
                          >
                            Mês
                          </th>
                          <th
                            className="border-b border-[#141414] text-center font-bold px-0.5"
                            style={{ width: '23.8%', fontSize: '0.96cqi' }}
                          >
                            Dízimo
                          </th>
                          <th
                            className="border-b border-[#141414] text-center font-bold px-0.5"
                            style={{ width: '23.8%', fontSize: '0.96cqi' }}
                          >
                            Oferta
                          </th>
                          <th
                            className="border-b border-[#141414] text-center font-bold px-0.5"
                            style={{ width: '23.9%', fontSize: '0.96cqi' }}
                          >
                            Ass. Tes.
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((label, rIdx) => (
                          <tr key={rIdx}>
                            <td
                              className="border border-[#141414] px-1.5 whitespace-nowrap"
                              style={{ fontSize: '0.96cqi' }}
                            >
                              {label}
                            </td>
                            <td className="border border-[#141414]" />
                            <td className="border border-[#141414]" />
                            <td className="border border-[#141414]" />
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Right: Settings & Actions */}
      <div className="xl:col-span-4 space-y-4 xl:sticky xl:top-5">
        <section className="rounded-2xl border p-5 space-y-4" style={surfaceStyle}>
          <div>
            <h3 className="text-sm font-bold" style={{ color: 'var(--ui-text)' }}>
              Formulário interno de dízimo
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ui-text-muted)' }}>
              Medida de cada ficha: <strong>9,3 × 16,0 cm</strong> (cabe dentro do envelope{' '}
              {formatCmFixed(panelWidthCm, 1).replace(' cm', '')} × {formatCmFixed(panelHeightCm, 1)}).
            </p>
          </div>

          {/* Synced Members Info */}
          <div
            className="rounded-xl border p-3 text-xs space-y-2"
            style={{
              backgroundColor: 'var(--ui-surface-subtle)',
              borderColor: 'var(--ui-border)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span style={{ color: 'var(--ui-text-muted)' }}>Membros selecionados</span>
              <span className="font-bold font-mono tabular-nums" style={{ color: 'var(--ui-text)' }}>
                {selectedMembers.length} / {sortedMembers.length}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span style={{ color: 'var(--ui-text-muted)' }}>Folhas A4 necessárias</span>
              <span className="font-bold font-mono tabular-nums" style={{ color: 'var(--ui-text)' }}>
                {totalRealPages}
              </span>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onOpenMembersTab}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: 'var(--ui-surface)',
                  borderColor: 'var(--ui-border)',
                  color: 'var(--ui-text)',
                }}
              >
                <Users className="w-3.5 h-3.5" />
                Escolher membros
              </button>
              {sortedMembers.length > 0 && selectedMembers.length < sortedMembers.length && (
                <button
                  type="button"
                  onClick={handleSelectAllMembers}
                  className="px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer hover:opacity-85 whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--ui-surface)',
                    borderColor: 'var(--ui-border)',
                    color: 'var(--ui-accent-text)',
                  }}
                >
                  Marcar todos
                </button>
              )}
            </div>
          </div>

          {/* Year & Last row label */}
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 block">
              <span className="text-xs font-semibold block" style={{ color: 'var(--ui-text-secondary)' }}>
                Ano (igual envelope)
              </span>
              <input
                type="text"
                value={anoText}
                onChange={(e) => onChangeAnoText(e.target.value)}
                placeholder="2027"
                maxLength={10}
                className="w-full h-9 px-3 rounded-xl border text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                style={{
                  backgroundColor: 'var(--ui-surface-subtle)',
                  borderColor: 'var(--ui-border)',
                  color: 'var(--ui-text)',
                }}
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-xs font-semibold block" style={{ color: 'var(--ui-text-secondary)' }}>
                Última linha
              </span>
              <input
                type="text"
                value={lastRowLabel}
                onChange={(e) => setLastRowLabel(e.target.value)}
                placeholder="10º Terc."
                maxLength={16}
                className="w-full h-9 px-3 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                style={{
                  backgroundColor: 'var(--ui-surface-subtle)',
                  borderColor: 'var(--ui-border)',
                  color: 'var(--ui-text)',
                }}
              />
            </label>
          </div>

          {/* Options */}
          <div className="space-y-2 text-xs">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showCutGuides}
                onChange={(e) => setShowCutGuides(e.target.checked)}
                className="w-4 h-4 rounded accent-[#4F46E5] cursor-pointer shrink-0"
              />
              <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--ui-text-secondary)' }}>
                <Scissors className="w-3.5 h-3.5 opacity-70" />
                Mostrar linha pontilhada de corte
              </span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeBlank}
                onChange={(e) => onChangeIncludeBlank(e.target.checked)}
                className="w-4 h-4 rounded accent-[#4F46E5] cursor-pointer shrink-0"
              />
              <span style={{ color: 'var(--ui-text-secondary)' }}>
                Incluir 1 formulário em branco
              </span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={fillLastPageBlank}
                onChange={(e) => setFillLastPageBlank(e.target.checked)}
                className="w-4 h-4 rounded accent-[#4F46E5] cursor-pointer shrink-0"
              />
              <span style={{ color: 'var(--ui-text-secondary)' }}>
                Completar última folha com fichas em branco
              </span>
            </label>
          </div>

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

          {/* Actions */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={handlePrint}
              disabled={isBusy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-45"
              style={{ backgroundColor: '#4F46E5' }}
            >
              <Printer className="w-4 h-4" />
              {busyAction === 'print'
                ? 'Preparando...'
                : `Imprimir formulários (${targetNames.length || 3})`}
            </button>

            <button
              type="button"
              onClick={handleSavePdfToPc}
              disabled={isBusy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-45"
              style={{
                backgroundColor: 'var(--ui-accent)',
                color: '#FFFFFF',
              }}
            >
              <FolderDown className="w-4 h-4" />
              {busyAction === 'pc' ? 'Gerando PDF...' : 'Salvar PDF em uma pasta no PC'}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleSavePdfToApp}
                disabled={isBusy}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-45"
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
                onClick={handlePreviewPdf}
                disabled={isBusy}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-45"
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
      </div>
    </div>
  );
};
