import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  Calendar as CalendarIcon, 
  Trash2, 
  Plus, 
  Download, 
  FileJson, 
  FileImage,
  FileText,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Users,
  Check,
  Search,
  Loader2,
  Save,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Share2,
  MessageCircle,
  Globe,
  Copy,
  X
} from 'lucide-react';
import { ModernMonthPicker, ModernYearPicker } from '../../ui/ModernPeriodPicker';
import { 
  format, 
  startOfMonth, 
  endOfMonth, 
  eachDayOfInterval, 
  getDay, 
  addMonths, 
  subMonths,
  getYear,
  getMonth
} from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';
import { motion, AnimatePresence } from 'motion/react';
import { db } from '../../../lib/firebase';
import { useAuth } from '../../../context/AuthContext';
import { collection, query, where, onSnapshot, doc, getDoc, setDoc } from 'firebase/firestore';
import { Member } from '../../../lib/member-types';
import { handleFirestoreError, OperationType } from '../../../lib/firestoreUtils';
import { showSuccess, showError } from '../../../lib/alerts';
import { openPrintPreview } from '../../../lib/printPreviewStore';

interface Deacon {
  id: string;
  name: string;
}

interface ScaleItem {
  date: Date;
  deacon1: { id: string; name: string };
  deacon2: { id: string; name: string };
}

const DAYS_OF_WEEK = [
  { id: 0, label: 'Domingo' },
  { id: 1, label: 'Segunda' },
  { id: 2, label: 'Terça' },
  { id: 3, label: 'Quarta' },
  { id: 4, label: 'Quinta' },
  { id: 5, label: 'Sexta' },
  { id: 6, label: 'Sábado' },
];

export default function EscalaDiaconos() {
  const { user } = useAuth();
  const [selectedDays, setSelectedDays] = useState<number[]>([0, 3, 6]); // Default: Sun, Wed, Sat
  const [availableMembers, setAvailableMembers] = useState<Member[]>([]);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [memberSearch, setMemberSearch] = useState('');
  const [churchData, setChurchData] = useState<any>(null);
  
  const [manualDeacons, setManualDeacons] = useState<Deacon[]>([]);
  const [newDeaconName, setNewDeaconName] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(new Date());
  const [scale, setScale] = useState<ScaleItem[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isConfigLoading, setIsConfigLoading] = useState(true);
  const [isConfigCollapsed, setIsConfigCollapsed] = useState(false);
  const [showOnlySelectedDays, setShowOnlySelectedDays] = useState(true);
  const scaleRef = useRef<HTMLDivElement>(null);

  // Derived list of all deacons for the scale
  const deacons = [
    ...availableMembers
      .filter(m => selectedMemberIds.includes(m.id!))
      .map(m => ({ id: m.id!, name: m.nome })),
    ...manualDeacons
  ];

  // Auto-generate scale when settings and members are ready
  useEffect(() => {
    if (!isConfigLoading && !loadingMembers && deacons.length > 0 && selectedDays.length > 0 && scale.length === 0) {
      console.log('Dados prontos. Auto-gerando escala inicial...');
      generateScale();
    }
  }, [isConfigLoading, loadingMembers, deacons.length, selectedDays.length, scale.length]);

  // Load configuration from Firestore with real-time sync
  useEffect(() => {
    if (!user?.uid) {
      setIsConfigLoading(false);
      return;
    }

    const docRef = doc(db, 'scale_configurations', user.uid);
    setIsConfigLoading(true);

    // Initial load and real-time sync
    const unsubscribe = onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        console.log('Dados de escala recebidos do Firestore:', data);
        
        // Only update local state if we're not currently in the middle of a save operation
        // to avoid overwriting user's unsaved changes with older DB state
        if (data.selectedDays) setSelectedDays(data.selectedDays);
        if (data.selectedMemberIds) setSelectedMemberIds(data.selectedMemberIds);
        if (data.manualDeacons) setManualDeacons(data.manualDeacons);
      } else {
        console.log('Nenhuma configuração de escala encontrada para este usuário.');
      }
      setIsConfigLoading(false);
    }, (error) => {
      console.error('Erro ao sincronizar configuração de escala:', error);
      setIsConfigLoading(false);
    });

    return () => unsubscribe();
  }, [user?.uid]);

  // Fetch eligible members from Firestore
  useEffect(() => {
    if (!user?.uid) return;

    const q = query(
      collection(db, 'members'),
      where('userId', '==', user.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      // Extended list of roles for better matching
      const eligibleRoles = [
        'diácono', 'diaconisa', 'cooperador', 'cooperadora', 
        'diacono', 'diaconiza', 'ajudante', 'liderança', 'ministro'
      ];
      
      const docs = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() }) as Member)
        .filter(m => {
          if (!m.cargo) return false;
          const cargoLower = m.cargo.toLowerCase();
          return eligibleRoles.some(role => cargoLower.includes(role));
        });
      
      setAvailableMembers(docs);
      setLoadingMembers(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'members');
      setLoadingMembers(false);
    });

    // Fetch church data
    const churchRef = doc(db, 'church_data', user.uid);
    const unsubChurch = onSnapshot(churchRef, (docSnap) => {
      if (docSnap.exists()) {
        setChurchData(docSnap.data());
      }
    });

    return () => {
      unsubscribe();
      unsubChurch();
    };
  }, [user?.uid]);

  const toggleMemberSelection = (id: string) => {
    setSelectedMemberIds(prev => 
      prev.includes(id) ? prev.filter(mid => mid !== id) : [...prev, id]
    );
  };

  const addDeacon = () => {
    if (!newDeaconName.trim()) return;
    const newDeacon = {
      id: Math.random().toString(36).substr(2, 9),
      name: newDeaconName.trim()
    };
    setManualDeacons([...manualDeacons, newDeacon]);
    setNewDeaconName('');
  };

  const removeManualDeacon = (id: string) => {
    setManualDeacons(manualDeacons.filter(d => d.id !== id));
  };

  const saveConfiguration = async () => {
    if (!user) {
      showError('Sessão Inválida', 'Você precisa estar logado para salvar as configurações.');
      return;
    }
    
    setIsSaving(true);
    
    const payload = {
      selectedDays,
      selectedMemberIds,
      manualDeacons: manualDeacons.map(d => ({ id: d.id, name: d.name })),
      updatedAt: new Date().toISOString()
    };
    
    console.log('Persistindo configuração no Firestore para UID:', user.uid, payload);
    
    try {
      const docRef = doc(db, 'scale_configurations', user.uid);
      await setDoc(docRef, payload, { merge: true });
      console.log('Persistência concluída com sucesso!');
      showSuccess('Configuração Salva', 'Seus parâmetros de escala agora estão sincronizados na nuvem.');
    } catch (error) {
      console.error('Falha crítica ao salvar configuração:', error);
      handleFirestoreError(error, OperationType.WRITE, `scale_configurations/${user.uid}`);
      showError('Erro de Sincronização', 'Não foi possível salvar seus dados na nuvem. Verifique sua permissão ou conexão.');
    } finally {
      setIsSaving(false);
    }
  };

  const toggleDay = (dayId: number) => {
    if (selectedDays.includes(dayId)) {
      setSelectedDays(selectedDays.filter(d => d !== dayId));
    } else {
      setSelectedDays([...selectedDays, dayId]);
    }
  };

  const generateScale = () => {
    if (deacons.length === 0) return;
    if (selectedDays.length === 0) return;

    const start = startOfMonth(selectedMonth);
    const end = endOfMonth(selectedMonth);
    const days = eachDayOfInterval({ start, end });

    const filteredDays = days.filter(day => selectedDays.includes(getDay(day)));
    
    const newScale: ScaleItem[] = filteredDays.map((date, index) => {
      // Get two deacons for each day
      const d1Index = (index * 2) % deacons.length;
      const d2Index = (index * 2 + 1) % deacons.length;
      
      const deacon1 = deacons[d1Index];
      const deacon2 = deacons[d2Index] || deacons[0]; // Fallback if only 1 deacon exists

      return {
        date,
        deacon1: { id: deacon1.id, name: deacon1.name },
        deacon2: { id: deacon2.id, name: deacon2.name }
      };
    });

    setScale(newScale);
  };

  const [isExporting, setIsExporting] = useState(false);
  const [shareModalData, setShareModalData] = useState<{
    dataUrl: string;
    fileName: string;
    jpgBlob: Blob;
    pngBlob: Blob | null;
    monthTitle: string;
    shareText: string;
  } | null>(null);
  const [copiedImage, setCopiedImage] = useState(false);

  const canvasToBlob = (canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> =>
    new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), type, quality));

  const buildWhatsAppSummary = (monthTitle: string) => {
    const lines = scale.map((item) => {
      const d = format(item.date, 'dd/MM');
      const wdRaw = format(item.date, 'EEE', { locale: ptBR }).replace('.', '');
      const wd = wdRaw.charAt(0).toUpperCase() + wdRaw.slice(1);
      const marker = getDay(item.date) === 0 ? ' (Dom)' : '';
      return `• ${d} ${wd}${marker}: ${item.deacon1.name} e ${item.deacon2.name}`;
    });
    return `*${monthTitle}*\n\n${lines.join('\n')}`;
  };

  const triggerDownloadDataUrl = (dataUrl: string, fileName: string) => {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleShareWhatsAppApp = async () => {
    if (!shareModalData) return;
    try {
      const file = new File([shareModalData.jpgBlob], shareModalData.fileName, { type: 'image/jpeg' });
      const nav = navigator as Navigator & { canShare?: (data?: ShareData) => boolean };
      if (nav.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          files: [file],
          title: shareModalData.monthTitle,
          text: shareModalData.shareText,
        });
        return;
      }
    } catch (err: any) {
      // User dismissed native share sheet — don't show error
      if (err?.name === 'AbortError') return;
    }

    // Fallback: open WhatsApp App protocol directly with formatted text
    const appUrl = `whatsapp://send?text=${encodeURIComponent(shareModalData.shareText)}`;
    const anchor = document.createElement('a');
    anchor.href = appUrl;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    showSuccess('Abrindo WhatsApp', 'Clique em Baixar JPG no painel se precisar anexar a imagem.');
  };

  const handleCopyScheduleImage = async () => {
    if (!shareModalData?.pngBlob) {
      showError('Não disponível', 'Use o arquivo JPG baixado para enviar a imagem.');
      return;
    }
    try {
      const ClipboardItemCtor = (window as any).ClipboardItem;
      if (!navigator.clipboard?.write || !ClipboardItemCtor) {
        throw new Error('Clipboard API indisponível');
      }
      await navigator.clipboard.write([
        new ClipboardItemCtor({ 'image/png': shareModalData.pngBlob }),
      ]);
      setCopiedImage(true);
      showSuccess('Imagem copiada!', 'Agora pressione Ctrl+V na conversa do WhatsApp Web.');
      setTimeout(() => setCopiedImage(false), 2500);
    } catch {
      showError('Não foi possível copiar', 'Use o arquivo JPG baixado para anexar no WhatsApp.');
    }
  };

  const escapeHtml = (value: string) =>
    value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const wrapCanvasText = (
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number
  ): string[] => {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length === 0) return [''];
    const lines: string[] = [];
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
    return lines;
  };

  const exportJPG = async () => {
    if (scale.length === 0 || isExporting) return;
    setIsExporting(true);

    try {
      const monthLabelRaw = format(selectedMonth, 'MMMM yyyy', { locale: ptBR });
      const monthTitle = `Escala do Mês de ${monthLabelRaw.charAt(0).toUpperCase() + monthLabelRaw.slice(1)}`;
      const fileName = `escala-diaconos-${format(selectedMonth, 'MMMM-yyyy', { locale: ptBR })}.jpg`;

      // Logical width (px), rendered at 2x DPI for crisp print quality
      const pixelRatio = 2;
      const canvasW = 1120;
      const padX = 48;
      const padTop = 44;
      const padBottom = 40;
      const tableW = canvasW - padX * 2;
      const colWidths = [
        Math.round(tableW * 0.16), // Data
        Math.round(tableW * 0.22), // Dia da Semana
        Math.round(tableW * 0.31), // Porta 1
        tableW - Math.round(tableW * 0.16) - Math.round(tableW * 0.22) - Math.round(tableW * 0.31), // Porta 2
      ];
      const cellPadX = 18;
      const cellPadY = 11;
      const lineHeight = 23;
      const headerRowH = 48;
      const titleAreaH = 56;

      // Measure row heights dynamically so long names wrap cleanly
      const measureCanvas = document.createElement('canvas');
      const mCtx = measureCanvas.getContext('2d');
      if (!mCtx) throw new Error('Canvas 2D não disponível');
      mCtx.font = '500 18px "Segoe UI", Arial, sans-serif';

      const rowsLayout = scale.map((item) => {
        const isSunday = getDay(item.date) === 0;
        const dateStr = format(item.date, 'dd/MM/yyyy');
        const weekdayRaw = format(item.date, 'EEEE', { locale: ptBR });
        const weekday = weekdayRaw.charAt(0).toUpperCase() + weekdayRaw.slice(1);
        const d1Lines = wrapCanvasText(mCtx, item.deacon1.name || '', colWidths[2] - cellPadX * 2);
        const d2Lines = wrapCanvasText(mCtx, item.deacon2.name || '', colWidths[3] - cellPadX * 2);
        const maxLines = Math.max(1, d1Lines.length, d2Lines.length);
        const rowH = Math.max(44, maxLines * lineHeight + cellPadY * 2);
        return { isSunday, dateStr, weekday, d1Lines, d2Lines, rowH };
      });

      const tableH = headerRowH + rowsLayout.reduce((acc, r) => acc + r.rowH, 0);
      const canvasH = padTop + titleAreaH + tableH + padBottom;

      const canvas = document.createElement('canvas');
      canvas.width = canvasW * pixelRatio;
      canvas.height = canvasH * pixelRatio;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D não disponível');

      ctx.scale(pixelRatio, pixelRatio);

      // White page background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvasW, canvasH);

      // Serif underlined title (matching printed layout, larger font)
      ctx.fillStyle = '#000000';
      ctx.font = 'bold 28px Georgia, "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const titleY = padTop + 18;
      ctx.fillText(monthTitle, canvasW / 2, titleY);

      const titleWidth = ctx.measureText(monthTitle).width;
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(canvasW / 2 - titleWidth / 2, titleY + 17);
      ctx.lineTo(canvasW / 2 + titleWidth / 2, titleY + 17);
      ctx.stroke();

      // Table header row (#235d91)
      const tableX = padX;
      let y = padTop + titleAreaH;
      ctx.fillStyle = '#235d91';
      ctx.fillRect(tableX, y, tableW, headerRowH);

      const headers = ['Data', 'Dia da Semana', 'Porta 1', 'Porta 2'];
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      let colX = tableX;
      headers.forEach((h, i) => {
        ctx.fillText(h, colX + cellPadX, y + headerRowH / 2);
        colX += colWidths[i];
      });
      y += headerRowH;

      // Table body rows
      ctx.font = '500 18px "Segoe UI", Arial, sans-serif';
      rowsLayout.forEach((row) => {
        ctx.fillStyle = row.isSunday ? '#f5cbae' : '#ffffff';
        ctx.fillRect(tableX, y, tableW, row.rowH);

        // Horizontal divider
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tableX, y + row.rowH);
        ctx.lineTo(tableX + tableW, y + row.rowH);
        ctx.stroke();

        // Vertical column dividers
        let vx = tableX;
        for (let i = 0; i < colWidths.length - 1; i++) {
          vx += colWidths[i];
          ctx.beginPath();
          ctx.moveTo(vx, y);
          ctx.lineTo(vx, y + row.rowH);
          ctx.stroke();
        }

        // Draw texts
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        const midY = y + row.rowH / 2;
        ctx.fillText(row.dateStr, tableX + cellPadX, midY);
        ctx.fillText(row.weekday, tableX + colWidths[0] + cellPadX, midY);

        const d1StartY = midY - ((row.d1Lines.length - 1) * lineHeight) / 2;
        row.d1Lines.forEach((line, li) => {
          ctx.fillText(line, tableX + colWidths[0] + colWidths[1] + cellPadX, d1StartY + li * lineHeight);
        });

        const d2StartY = midY - ((row.d2Lines.length - 1) * lineHeight) / 2;
        row.d2Lines.forEach((line, li) => {
          ctx.fillText(
            line,
            tableX + colWidths[0] + colWidths[1] + colWidths[2] + cellPadX,
            d2StartY + li * lineHeight
          );
        });

        y += row.rowH;
      });

      // Outer table border
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tableX, padTop + titleAreaH, tableW, tableH);

      const imgData = canvas.toDataURL('image/jpeg', 0.96);
      const jpgBlob = (await canvasToBlob(canvas, 'image/jpeg', 0.96)) || new Blob();
      const pngBlob = await canvasToBlob(canvas, 'image/png');
      const shareText = buildWhatsAppSummary(monthTitle);

      setCopiedImage(false);
      setShareModalData({
        dataUrl: imgData,
        fileName,
        jpgBlob,
        pngBlob,
        monthTitle,
        shareText,
      });

      showSuccess('JPG pronto!', 'Escolha se deseja compartilhar ou baixar a imagem.');
    } catch (error: any) {
      console.error('Erro detalhado na exportação JPG:', error);
      showError('Erro de Exportação', 'Não foi possível gerar o JPG. Tente novamente ou use PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  const exportPDF = () => {
    if (scale.length === 0) return;

    const monthLabelRaw = format(selectedMonth, 'MMMM yyyy', { locale: ptBR });
    const monthTitle = `Escala do Mês de ${monthLabelRaw.charAt(0).toUpperCase() + monthLabelRaw.slice(1)}`;
    const monthYear = format(selectedMonth, 'MMMM-yyyy', { locale: ptBR });

    const rowsHtml = scale
      .map((item) => {
        const isSunday = getDay(item.date) === 0;
        const dateStr = format(item.date, 'dd/MM/yyyy');
        const weekdayRaw = format(item.date, 'EEEE', { locale: ptBR });
        const weekday = weekdayRaw.charAt(0).toUpperCase() + weekdayRaw.slice(1);
        return `
          <tr class="${isSunday ? 'sunday' : ''}">
            <td>${escapeHtml(dateStr)}</td>
            <td>${escapeHtml(weekday)}</td>
            <td>${escapeHtml(item.deacon1.name || '')}</td>
            <td>${escapeHtml(item.deacon2.name || '')}</td>
          </tr>
        `;
      })
      .join('');

    const html = `
      <!DOCTYPE html>
      <html lang="pt-BR">
        <head>
          <meta charset="utf-8" />
          <title>Escala de Diáconos - ${escapeHtml(monthYear)}</title>
          <style>
            @page { size: A4 landscape; margin: 10mm; }
            * { box-sizing: border-box; }
            html, body {
              font-family: "Segoe UI", ui-sans-serif, system-ui, -apple-system, Roboto, Arial, sans-serif;
              background: #e2e8f0;
              color: #0f172a;
              margin: 0;
              padding: 0;
            }
            .page-stage {
              min-height: 100vh;
              padding: 20px 16px 28px;
              display: flex;
              justify-content: center;
              align-items: flex-start;
            }
            .sheet {
              width: 100%;
              max-width: 297mm;
              background: #ffffff;
              padding: 14mm 14mm;
              border-radius: 6px;
              border: 1px solid #cbd5e1;
              box-shadow: 0 12px 32px rgba(15, 23, 42, 0.14);
            }
            h2 {
              text-align: center;
              font-family: Georgia, "Times New Roman", serif;
              font-size: 26px;
              font-weight: 700;
              margin: 0 0 18px;
              text-decoration: underline;
              text-underline-offset: 5px;
              text-decoration-thickness: 1.5px;
              color: #000000;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              border: 1px solid #94a3b8;
            }
            thead tr {
              background-color: #235d91;
              color: #ffffff;
            }
            th {
              padding: 11px 16px;
              text-align: left;
              font-size: 16px;
              font-weight: 700;
              border-right: 1px solid #1d4e7a;
            }
            th:last-child { border-right: none; }
            tbody tr {
              background-color: #ffffff;
              border-top: 1px solid #cbd5e1;
            }
            tbody tr.sunday {
              background-color: #f5cbae;
            }
            td {
              padding: 9px 16px;
              font-size: 16px;
              font-weight: 500;
              color: #0f172a;
              border-right: 1px solid #cbd5e1;
              vertical-align: middle;
            }
            td:last-child { border-right: none; }
            @media print {
              html, body { background: #ffffff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
              .page-stage { min-height: auto; padding: 0; display: block; }
              .sheet { max-width: none; padding: 0; border: none; border-radius: 0; box-shadow: none; }
            }
          </style>
        </head>
        <body>
          <div class="page-stage">
            <div class="sheet">
              <h2>${escapeHtml(monthTitle)}</h2>
              <table>
                <thead>
                  <tr>
                    <th style="width: 15%;">Data</th>
                    <th style="width: 21%;">Dia da Semana</th>
                    <th style="width: 32%;">Porta 1</th>
                    <th style="width: 32%;">Porta 2</th>
                  </tr>
                </thead>
                <tbody>
                  ${rowsHtml}
                </tbody>
              </table>
            </div>
          </div>
        </body>
      </html>
    `;

    openPrintPreview({
      title: monthTitle,
      subtitle: 'Escala de Diáconos · Layout de impressão (A4 Paisagem)',
      html,
      orientation: 'landscape',
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-20 relative scrollbar-hide">
      <AnimatePresence>
        {isConfigLoading && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm flex flex-col items-center justify-center rounded-3xl"
          >
            <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mb-4" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">Carregando sua configuração...</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Configuration Column */}
      <div className={isConfigCollapsed ? 'lg:col-span-12' : 'lg:col-span-4 space-y-4'}>
        <section className={`bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200/70 dark:border-slate-800 transition-all ${isConfigCollapsed ? 'px-4 py-3' : 'p-4 sm:p-5'}`}>
          <div className={`flex items-center justify-between gap-3 ${isConfigCollapsed ? '' : 'pb-3 mb-3.5 border-b border-slate-100 dark:border-slate-800'}`}>
            <button
              type="button"
              onClick={() => setIsConfigCollapsed((prev) => !prev)}
              className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
            >
              <span className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <CalendarIcon className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                  Configuração da Escala
                </h2>
                {isConfigCollapsed && (
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 capitalize truncate">
                    {format(selectedMonth, 'MMMM yyyy', { locale: ptBR })} · {selectedDays.length} {selectedDays.length === 1 ? 'dia/sem' : 'dias/sem'} · {deacons.length} {deacons.length === 1 ? 'selecionado' : 'selecionados'}
                  </span>
                )}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setIsConfigCollapsed((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
              aria-expanded={!isConfigCollapsed}
              title={isConfigCollapsed ? 'Expandir configuração' : 'Recolher configuração'}
            >
              <span>{isConfigCollapsed ? 'Expandir' : 'Recolher'}</span>
              {isConfigCollapsed ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          <AnimatePresence initial={false}>
            {!isConfigCollapsed && (
              <motion.div
                key="config-body"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: 'easeInOut' }}
                className="overflow-hidden"
              >
                <div className="space-y-3.5">
            {/* Month/Year Selection */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                Mês e Ano
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedMonth(subMonths(selectedMonth, 1))}
                  className="w-8 h-8 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer shrink-0"
                  aria-label="Mês anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex-1 flex items-center gap-1.5 min-w-0">
                  <ModernMonthPicker
                    value={String(getMonth(selectedMonth) + 1).padStart(2, '0')}
                    onChange={(val) => {
                      const next = new Date(selectedMonth);
                      next.setMonth(Number(val) - 1);
                      setSelectedMonth(next);
                    }}
                    includeAll={false}
                    align="left"
                    className="flex-1 min-w-0 justify-between px-2.5"
                  />
                  <ModernYearPicker
                    value={getYear(selectedMonth)}
                    onChange={(yr) => {
                      const next = new Date(selectedMonth);
                      next.setFullYear(yr);
                      setSelectedMonth(next);
                    }}
                    align="right"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500/60 shadow-xs text-[11px] font-bold tabular-nums text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMonth(addMonths(selectedMonth, 1))}
                  className="w-8 h-8 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer shrink-0"
                  aria-label="Próximo mês"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Days of Week */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">
                  Dias da Semana
                </label>
                <button
                  type="button"
                  onClick={() => setShowOnlySelectedDays((prev) => !prev)}
                  className="shrink-0 whitespace-nowrap px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 text-[10px] font-semibold transition-colors cursor-pointer"
                  title={showOnlySelectedDays ? 'Exibir todos os dias da semana' : 'Exibir apenas os dias selecionados'}
                >
                  {showOnlySelectedDays ? 'Mostrar todos' : 'Somente selecionados'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(() => {
                  const visibleDays = showOnlySelectedDays
                    ? DAYS_OF_WEEK.filter((d) => selectedDays.includes(d.id))
                    : DAYS_OF_WEEK;

                  if (visibleDays.length === 0) {
                    return (
                      <div className="w-full py-2 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
                        <span>Nenhum dia selecionado.</span>
                        <button
                          type="button"
                          onClick={() => setShowOnlySelectedDays(false)}
                          className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer shrink-0"
                        >
                          Mostrar todos
                        </button>
                      </div>
                    );
                  }

                  return visibleDays.map((day) => (
                    <button
                      key={day.id}
                      type="button"
                      onClick={() => toggleDay(day.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                        selectedDays.includes(day.id)
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {day.label}
                    </button>
                  ));
                })()}
              </div>
            </div>

            {/* Deacon List Selection */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">
                  Lideranças Disponíveis
                </label>
                <span className="shrink-0 whitespace-nowrap px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold tabular-nums">
                  {deacons.length} selecionados
                </span>
              </div>
              
              <div className="relative mb-2.5">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Filtrar por nome..."
                  className="w-full h-8 pl-8 pr-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div className="max-h-60 overflow-auto scrollbar-hide border border-slate-100 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 mb-4">
                {loadingMembers ? (
                  <div className="p-8 flex flex-col items-center justify-center gap-2">
                    <Loader2 className="w-5 h-5 text-indigo-500 animate-spin" />
                    <span className="text-xs text-slate-400">Buscando no cadastro...</span>
                  </div>
                ) : availableMembers.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400 italic">
                    Nenhum diácono/cooperador encontrado no cadastro.
                  </div>
                ) : (
                  availableMembers
                    .filter(m => m.nome.toLowerCase().includes(memberSearch.toLowerCase()))
                    .map((member) => (
                      <button
                        key={member.id}
                        onClick={() => toggleMemberSelection(member.id!)}
                        className={`w-full flex items-center justify-between p-2.5 text-left transition-colors group ${
                          selectedMemberIds.includes(member.id!) 
                            ? 'bg-indigo-50 dark:bg-indigo-500/10' 
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex flex-col">
                          <span className={`text-sm font-medium ${selectedMemberIds.includes(member.id!) ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-700 dark:text-slate-300'}`}>
                            {member.nome}
                          </span>
                          <span className="text-[10px] text-slate-400 font-bold uppercase">{member.cargo}</span>
                        </div>
                        <div className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all ${
                          selectedMemberIds.includes(member.id!)
                            ? 'bg-indigo-600 border-indigo-600'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                        }`}>
                          {selectedMemberIds.includes(member.id!) && <Check className="w-3.5 h-3.5 text-white" />}
                        </div>
                      </button>
                    ))
                )}
              </div>
            </div>

            {/* Manual Deacon Entry List */}
            {manualDeacons.length > 0 && (
              <div className="space-y-1 ring-1 ring-slate-100 dark:ring-slate-800 p-2 rounded-lg">
                <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Adicionados Manualmente</span>
                {manualDeacons.map(d => (
                  <div key={d.id} className="flex items-center justify-between p-2 text-xs bg-slate-50 dark:bg-slate-800/30 rounded-lg">
                    <span className="text-slate-700 dark:text-slate-300 font-medium">{d.name}</span>
                    <button onClick={() => removeManualDeacon(d.id)} className="text-slate-400 hover:text-red-500 transition-colors">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Manual Deacon Entry (Optional now but keeping it compact) */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                Adicionar Diácono Manualmente
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newDeaconName}
                  onChange={(e) => setNewDeaconName(e.target.value)}
                  placeholder="Nome..."
                  className="flex-1 h-8 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-indigo-500 outline-none"
                  onKeyDown={(e) => e.key === 'Enter' && addDeacon()}
                />
                <button
                  type="button"
                  onClick={addDeacon}
                  aria-label="Adicionar diácono"
                  className="w-8 h-8 shrink-0 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={saveConfiguration}
                disabled={isSaving}
                className="h-10 px-3 bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/40 rounded-xl font-semibold text-xs whitespace-nowrap shadow-xs hover:bg-indigo-50 dark:hover:bg-indigo-500/10 active:scale-[0.98] transition-all disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                title="Salvar esta configuração para uso futuro"
              >
                {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : <Save className="w-3.5 h-3.5 shrink-0" />}
                <span>Salvar</span>
              </button>
              <button
                type="button"
                onClick={generateScale}
                disabled={deacons.length === 0 || selectedDays.length === 0}
                className="h-10 px-3 bg-indigo-600 text-white rounded-xl font-semibold text-xs whitespace-nowrap shadow-md shadow-indigo-500/20 dark:shadow-none hover:bg-indigo-700 active:scale-[0.98] transition-all disabled:opacity-50 disabled:grayscale disabled:cursor-not-allowed flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CalendarIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Criar Escala</span>
              </button>
            </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </div>

      {/* Preview/Scale Column */}
      <div className={isConfigCollapsed ? 'lg:col-span-12' : 'lg:col-span-8'}>
        {scale.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-12 bg-slate-50/50 dark:bg-slate-800/20 rounded-3xl border-2 border-dashed border-slate-200 dark:border-slate-700 text-slate-400">
            <div className="bg-white dark:bg-slate-800 p-4 rounded-full shadow-sm mb-4">
              <CalendarIcon className="w-8 h-8 text-slate-300" />
            </div>
            <h3 className="text-lg font-medium text-slate-600 dark:text-slate-300">Nenhuma escala gerada</h3>
            <p className="text-sm text-center max-w-xs mt-1">Configure os diáconos e dias da semana ao lado para gerar a escala mensal.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl px-4 py-3 shadow-xs">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">Visualização da Escala</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Na impressão (PDF/JPG), o layout clássico é mantido com fonte maior.</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <AnimatePresence>
                  {isExporting && (
                    <motion.span 
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0 }}
                      className="text-[10px] font-bold text-indigo-500 animate-pulse mr-2"
                    >
                      Exportando...
                    </motion.span>
                  )}
                </AnimatePresence>
                <button
                  onClick={exportJPG}
                  disabled={isExporting}
                  className="flex items-center justify-center gap-2 py-2 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-black transition-all disabled:opacity-50 shadow-sm active:scale-95"
                  title="Exportar como Imagem"
                >
                  {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" /> : <FileImage className="w-3.5 h-3.5 text-orange-500" />}
                  JPG
                </button>
                <button
                  onClick={exportPDF}
                  disabled={isExporting}
                  className="flex items-center justify-center gap-2 py-2 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-black transition-all disabled:opacity-50 shadow-sm active:scale-95"
                  title="Imprimir ou Salvar PDF"
                >
                  {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" /> : <FileText className="w-3.5 h-3.5 text-red-500" />}
                  PDF
                </button>
              </div>
            </div>

            {/* Modern On-Screen Scale Preview (PDF/JPG keep classic print table layout with larger font) */}
            <div
              id="scale-document"
              ref={scaleRef}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden"
            >
              {/* Gradient Banner Header */}
              <div className="bg-gradient-to-r from-[#1e4f7d] via-[#235d91] to-[#2d6fa8] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-base font-bold tracking-tight capitalize leading-tight">
                    Escala do Mês de {format(selectedMonth, 'MMMM yyyy', { locale: ptBR })}
                  </h2>
                  <p className="text-[11px] text-white/80 mt-0.5 tabular-nums">
                    {scale.length} {scale.length === 1 ? 'dia escalado' : 'dias escalados'} ·{' '}
                    {scale.filter((it) => getDay(it.date) === 0).length} domingos
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-sm border border-white/20 text-[10.5px] font-semibold">
                  <span className="w-2 h-2 rounded-full bg-[#f5cbae]" />
                  Domingos em destaque
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse min-w-[540px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700/80">
                      <th className="py-2.5 px-4 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 w-[16%]">
                        Data
                      </th>
                      <th className="py-2.5 px-4 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 w-[20%]">
                        Dia da Semana
                      </th>
                      <th className="py-2.5 px-4 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 w-[32%]">
                        Porta 1
                      </th>
                      <th className="py-2.5 px-4 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 w-[32%]">
                        Porta 2
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {scale.map((item, index) => {
                      const isSunday = getDay(item.date) === 0;
                      const initial1 = (item.deacon1.name || '?').trim().charAt(0).toUpperCase();
                      const initial2 = (item.deacon2.name || '?').trim().charAt(0).toUpperCase();
                      return (
                        <tr
                          key={index}
                          className={`transition-colors ${
                            isSunday
                              ? 'bg-[#fde9d9]/75 dark:bg-amber-500/10 hover:bg-[#fbdcc3]/80 dark:hover:bg-amber-500/15'
                              : 'bg-white dark:bg-slate-900 hover:bg-slate-50/90 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <td className={`py-2.5 px-4 ${isSunday ? 'border-l-[3px] border-l-orange-400' : 'border-l-[3px] border-l-transparent'}`}>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold tabular-nums ${
                                isSunday
                                  ? 'bg-orange-500/15 text-orange-800 dark:text-amber-300'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {format(item.date, 'dd/MM/yyyy')}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`text-xs capitalize ${
                                isSunday
                                  ? 'font-bold text-orange-800 dark:text-amber-300'
                                  : 'font-medium text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {format(item.date, 'EEEE', { locale: ptBR })}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold ${
                                isSunday
                                  ? 'bg-orange-500/20 text-orange-800 dark:text-amber-200'
                                  : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                              }`}>
                                {initial1}
                              </span>
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                                {item.deacon1.name}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold ${
                                isSunday
                                  ? 'bg-orange-500/20 text-orange-800 dark:text-amber-200'
                                  : 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400'
                              }`}>
                                {initial2}
                              </span>
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                                {item.deacon2.name}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* WhatsApp Share Modal after JPG export */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {shareModalData && (
              <div className="fixed inset-0 z-[250] flex items-center justify-center p-4">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setShareModalData(null)}
                  className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
                />
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 16 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 16 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="relative w-full max-w-[420px] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden border border-slate-200/80 dark:border-slate-700/80"
                >
                  {/* Gradient Card Header */}
                  <div className="px-5 py-3.5 h-22 text-white relative overflow-hidden flex items-center justify-between bg-gradient-to-br from-emerald-600 via-emerald-500 to-teal-600">
                    <div className="absolute top-0 right-0 w-28 h-28 bg-white/15 rounded-full -mr-12 -mt-12 blur-2xl pointer-events-none" />
                    <div className="absolute right-8 top-1/2 -translate-y-1/2 rotate-[-12deg] opacity-[0.16] pointer-events-none">
                      <MessageCircle className="w-20 h-20 text-white" strokeWidth={1.75} />
                    </div>
                    <button
                      type="button"
                      onClick={() => setShareModalData(null)}
                      aria-label="Fechar"
                      className="absolute top-2.5 right-2.5 z-20 w-6 h-6 rounded-lg bg-black/25 hover:bg-black/40 backdrop-blur-sm flex items-center justify-center text-white/90 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>

                    <div className="relative z-10 flex items-center gap-3 min-w-0 pr-8">
                      <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-sm border border-white/25 flex items-center justify-center shrink-0">
                        <Share2 className="w-5 h-5 text-white" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-bold tracking-tight leading-tight truncate">
                          Compartilhar Escala
                        </h3>
                        <p className="text-white/90 text-[10px] font-bold uppercase tracking-widest mt-0.5 truncate">
                          Imagem pronta para enviar ou baixar
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Body */}
                  <div className="p-4 space-y-3.5">
                    {/* Thumbnail Preview */}
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/60 p-2 overflow-hidden">
                      <img
                        src={shareModalData.dataUrl}
                        alt={shareModalData.monthTitle}
                        className="w-full max-h-44 object-contain rounded-lg bg-white"
                      />
                    </div>

                    <p className="text-[11.5px] text-slate-500 dark:text-slate-400 text-center leading-relaxed">
                      Escolha como deseja compartilhar ou baixar a escala em JPG:
                    </p>

                    {/* Primary WhatsApp Options */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={handleShareWhatsAppApp}
                        className="h-11 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-md shadow-emerald-500/20 dark:shadow-none active:scale-[0.98] transition-all cursor-pointer"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>WhatsApp App</span>
                      </button>

                      <a
                        href={`https://web.whatsapp.com/send?text=${encodeURIComponent(shareModalData.shareText)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-11 px-3 rounded-xl bg-[#128C7E] hover:bg-[#0e7468] text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-md shadow-teal-500/20 dark:shadow-none active:scale-[0.98] transition-all"
                      >
                        <Globe className="w-4 h-4 shrink-0" />
                        <span>WhatsApp Web</span>
                      </a>
                    </div>

                    {/* Utility Actions */}
                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={handleCopyScheduleImage}
                        className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-[11.5px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {copiedImage ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Copiada!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar imagem</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => triggerDownloadDataUrl(shareModalData.dataUrl, shareModalData.fileName)}
                        className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-[11.5px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Baixar JPG</span>
                      </button>
                    </div>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
