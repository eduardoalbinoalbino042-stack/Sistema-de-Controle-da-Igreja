import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  FileText,
  Plus,
  Search,
  Printer,
  Edit2,
  Trash2,
  X,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Archive,
  Sparkles,
  Loader2,
  Calendar as CalendarIcon,
  FolderOpen,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  collection,
  query,
  where,
  limit,
  onSnapshot,
  doc,
  setDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { useAuth } from '../../../context/AuthContext';
import { handleFirestoreError, OperationType } from '../../../lib/firestoreUtils';
import { confirmDeleteAction, showSuccess, showError } from '../../../lib/alerts';
import ModernDatePicker from '../../ui/ModernDatePicker';
import DocumentDataModal, {
  type DocumentTemplateId,
  categoryToDefaultTemplate,
} from './DocumentDataModal';
import { openPrintPreview } from '../../../lib/printPreviewStore';

export type DocCategory =
  | 'Ata'
  | 'Estatuto'
  | 'Certificado'
  | 'Declaração'
  | 'Ofício'
  | 'Outro';

export type DocStatus = 'Vigente' | 'Pendente' | 'Arquivado' | 'Vencido';

export interface SecretaryDocument {
  id: string;
  userId: string;
  title: string;
  category: DocCategory;
  documentDate: string; // YYYY-MM-DD
  expirationDate?: string; // YYYY-MM-DD
  referenceNumber?: string;
  relatedPerson?: string;
  status: DocStatus;
  content?: string;
  externalUrl?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

const CATEGORIES: DocCategory[] = [
  'Ata',
  'Estatuto',
  'Certificado',
  'Declaração',
  'Ofício',
  'Outro',
];

const STATUSES: DocStatus[] = ['Vigente', 'Pendente', 'Arquivado', 'Vencido'];

const CATEGORY_STYLES: Record<DocCategory, string> = {
  Ata: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-500/30',
  Estatuto: 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-200/70 dark:border-violet-500/30',
  Certificado: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-500/30',
  Declaração: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-200/70 dark:border-sky-500/30',
  Ofício: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-500/30',
  Outro: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-200/70 dark:border-slate-600/40',
};

const STATUS_STYLES: Record<DocStatus, string> = {
  Vigente: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  Pendente: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  Arquivado: 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
  Vencido: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
};

const todayISO = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatDateBR = (iso?: string) => {
  if (!iso) return '—';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const isSafeHttpUrl = (raw?: string) => {
  if (!raw) return false;
  const trimmed = raw.trim();
  return /^https?:\/\/.+/i.test(trimmed);
};

const isSafeImageUrl = (raw?: string) => {
  if (!raw) return false;
  const trimmed = raw.trim();
  return /^https?:\/\/.+/i.test(trimmed) || /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed);
};

const daysUntil = (iso?: string): number | null => {
  if (!iso) return null;
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
};

interface TemplateDef {
  id: string;
  label: string;
  title: string;
  category: DocCategory;
  buildContent: (churchName: string, city: string, dateBR: string) => string;
}

const TEMPLATES: TemplateDef[] = [
  {
    id: 'ata',
    label: 'Ata de Reunião',
    title: 'Ata de Reunião Extraordinária',
    category: 'Ata',
    buildContent: (church, city, dateBR) =>
      `Aos ${dateBR}, reuniram-se os membros da diretoria e liderança da ${church}${city ? `, no município de ${city}` : ''}, para tratar da seguinte pauta:\n\n1. Abertura e oração inicial;\n2. Leitura e aprovação da ata anterior;\n3. Assuntos administrativos e financeiros;\n4. Deliberações e encaminhamentos;\n5. Encerramento.\n\nNada mais havendo a tratar, lavrou-se a presente ata que vai assinada pelo(a) Presidente e pelo(a) Secretário(a).`,
  },
  {
    id: 'batismo',
    label: 'Cert. de Batismo',
    title: 'Certificado de Batismo nas Águas',
    category: 'Certificado',
    buildContent: (church, city, dateBR) =>
      `Certificamos, para os devidos fins, que [NOME COMPLETO] foi batizado(a) nas águas em ${dateBR}, segundo o mandamento bíblico (Mateus 28:19), em cerimônia realizada pela ${church}${city ? `, ${city}` : ''}.\n\nQue a graça e a paz do Senhor Jesus Cristo permaneçam sempre sobre sua vida.`,
  },
  {
    id: 'apresentacao',
    label: 'Apres. de Criança',
    title: 'Certificado de Apresentação de Criança',
    category: 'Certificado',
    buildContent: (church, city, dateBR) =>
      `Certificamos que a criança [NOME DA CRIANÇA], nascida em [DATA DE NASCIMENTO], filho(a) de [NOME DO PAI] e [NOME DA MÃE], foi apresentada ao Senhor em culto solene realizado em ${dateBR}, na ${church}${city ? `, ${city}` : ''}.\n\n"Ensina a criança no caminho em que deve andar, e ainda quando for velho não se desviará dele." (Provérbios 22:6)`,
  },
  {
    id: 'casamento',
    label: 'Cert. de Casamento',
    title: 'Certificado de Casamento Religioso',
    category: 'Certificado',
    buildContent: (church, city, dateBR) =>
      `Certificamos que [NOME DO NOIVO] e [NOME DA NOIVA] uniram-se em santo matrimônio diante de Deus e da igreja em ${dateBR}, em cerimônia celebrada pela ${church}${city ? `, ${city}` : ''}.\n\n"Assim já não são mais dois, mas uma só carne. Portanto, o que Deus ajuntou não o separe o homem." (Mateus 19:6)`,
  },
  {
    id: 'declaracao',
    label: 'Declaração',
    title: 'Declaração de Membro Ativo',
    category: 'Declaração',
    buildContent: (church, city, dateBR) =>
      `Declaramos, para os devidos fins e a quem possa interessar, que [NOME COMPLETO], portador(a) do documento [CPF/RG], é membro em plena comunhão da ${church}${city ? `, situada em ${city}` : ''}, mantendo conduta cristã exemplar e participação ativa nas atividades desta congregação.\n\nPor ser verdade, firmamos a presente declaração em ${dateBR}.`,
  },
  {
    id: 'oficio',
    label: 'Ofício',
    title: 'Ofício Institucional',
    category: 'Ofício',
    buildContent: (church, city, dateBR) =>
      `${city ? `${city}, ` : ''}${dateBR}\n\nÀ [DESTINATÁRIO / ÓRGÃO / EMPRESA]\n\nAssunto: [DESCREVA O ASSUNTO]\n\nPrezados Senhores,\n\nA ${church} vem, respeitosamente, por meio deste, [DESCREVA A SOLICITAÇÃO OU COMUNICADO].\n\nColocamo-nos à disposição para quaisquer esclarecimentos adicionais.\n\nAtenciosamente,`,
  },
];

const EMPTY_FORM = {
  title: '',
  category: 'Ata' as DocCategory,
  documentDate: todayISO(),
  expirationDate: '',
  referenceNumber: '',
  relatedPerson: '',
  status: 'Vigente' as DocStatus,
  content: '',
  externalUrl: '',
  notes: '',
};

interface DocumentosProps {
  focusPending?: boolean;
  triggerKey?: number;
}

export default function Documentos({ focusPending, triggerKey }: DocumentosProps) {
  const { user } = useAuth();
  const [documents, setDocuments] = useState<SecretaryDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [churchData, setChurchData] = useState<any>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | DocCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | DocStatus>('all');
  const [onlyExpiringFilter, setOnlyExpiringFilter] = useState(Boolean(focusPending));

  useEffect(() => {
    if (focusPending) {
      setOnlyExpiringFilter(true);
      setSearch('');
      setCategoryFilter('all');
      setStatusFilter('all');
    }
  }, [focusPending, triggerKey]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<SecretaryDocument | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [isSaving, setIsSaving] = useState(false);
  const [activeTemplateId, setActiveTemplateId] = useState<DocumentTemplateId>('ata');
  const [templateData, setTemplateData] = useState<Record<string, string>>({});
  const [isDataModalOpen, setIsDataModalOpen] = useState(false);

  useEffect(() => {
    if (!user?.uid) {
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, 'secretary_documents'),
      where('userId', '==', user.uid),
      limit(200)
    );

    const unsubDocs = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        })) as SecretaryDocument[];
        items.sort((a, b) => (b.documentDate || '').localeCompare(a.documentDate || ''));
        setDocuments(items);
        setLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'secretary_documents');
        setLoading(false);
      }
    );

    const unsubChurch = onSnapshot(
      doc(db, 'church_data', user.uid),
      (snap) => {
        if (snap.exists()) setChurchData(snap.data());
      },
      () => {
        // Non-critical institutional info fallback
      }
    );

    return () => {
      unsubDocs();
      unsubChurch();
    };
  }, [user?.uid]);

  const churchName =
    churchData?.socialName ||
    churchData?.name ||
    churchData?.nome ||
    churchData?.churchName ||
    'Igreja';
  const churchMinistry = (churchData?.ministry || '').trim();
  const churchCnpj = (churchData?.cnpj || '').trim();
  const churchAddress = (churchData?.address || '').trim();
  const churchCityRaw = (churchData?.city || churchData?.cidade || '').trim();
  const churchState = (churchData?.state || churchData?.uf || '').trim();
  const churchCity =
    churchCityRaw && churchState ? `${churchCityRaw}/${churchState}` : churchCityRaw;
  const churchZip = (churchData?.zipCode || '').trim();
  const churchPhone = (churchData?.phone || '').trim();
  const churchEmail = (churchData?.email || '').trim();
  const churchPastor = (churchData?.pastorPresident || '').trim();
  const churchSecretary = (churchData?.secretary1 || '').trim();
  const churchLogo =
    Array.isArray(churchData?.logos) && churchData.logos.length > 0 && isSafeImageUrl(churchData.logos[0])
      ? String(churchData.logos[0]).trim()
      : '';

  const isDocPendingAlert = (d: SecretaryDocument) => {
    if (d.status === 'Arquivado') return false;
    if (d.status === 'Vencido') return true;
    const days = daysUntil(d.expirationDate);
    return days !== null && days <= 30;
  };

  const alertDocs = useMemo(() => {
    return documents
      .filter(isDocPendingAlert)
      .sort((a, b) => {
        const da = daysUntil(a.expirationDate) ?? -9999;
        const db = daysUntil(b.expirationDate) ?? -9999;
        return da - db;
      });
  }, [documents]);

  const filteredDocs = useMemo(() => {
    const term = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (onlyExpiringFilter && !isDocPendingAlert(d)) return false;
      if (categoryFilter !== 'all' && d.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      if (!term) return true;
      return (
        d.title.toLowerCase().includes(term) ||
        (d.relatedPerson || '').toLowerCase().includes(term) ||
        (d.referenceNumber || '').toLowerCase().includes(term) ||
        (d.content || '').toLowerCase().includes(term)
      );
    });
  }, [documents, search, categoryFilter, statusFilter, onlyExpiringFilter]);

  const stats = useMemo(() => {
    let vigentes = 0;
    let pendentes = 0;
    let alertaVencimento = 0;
    documents.forEach((d) => {
      if (d.status === 'Vigente') vigentes++;
      if (d.status === 'Pendente') pendentes++;
      if (isDocPendingAlert(d)) {
        alertaVencimento++;
      }
    });
    return { total: documents.length, vigentes, pendentes, alertaVencimento };
  }, [documents]);

  const openNewModal = (template?: TemplateDef) => {
    setEditingDoc(null);
    setTemplateData({});
    if (template) {
      const dateIso = todayISO();
      setActiveTemplateId(template.id as DocumentTemplateId);
      setForm({
        ...EMPTY_FORM,
        title: template.title,
        category: template.category,
        documentDate: dateIso,
        content: template.buildContent(churchName, churchCity, formatDateBR(dateIso)),
      });
    } else {
      setActiveTemplateId('ata');
      setForm({ ...EMPTY_FORM, documentDate: todayISO() });
    }
    setIsModalOpen(true);
  };

  const openEditModal = (item: SecretaryDocument) => {
    setEditingDoc(item);
    setTemplateData({});
    setActiveTemplateId(categoryToDefaultTemplate(item.category || 'Ata'));
    setForm({
      title: item.title || '',
      category: item.category || 'Ata',
      documentDate: item.documentDate || todayISO(),
      expirationDate: item.expirationDate || '',
      referenceNumber: item.referenceNumber || '',
      relatedPerson: item.relatedPerson || '',
      status: item.status || 'Vigente',
      content: item.content || '',
      externalUrl: item.externalUrl || '',
      notes: item.notes || '',
    });
    setIsModalOpen(true);
  };

  const applyTemplate = (template: TemplateDef) => {
    setActiveTemplateId(template.id as DocumentTemplateId);
    setForm((prev) => ({
      ...prev,
      title: prev.title.trim() ? prev.title : template.title,
      category: template.category,
      content: template.buildContent(churchName, churchCity, formatDateBR(prev.documentDate || todayISO())),
    }));
  };

  const handleApplyFormData = (payload: {
    templateId: DocumentTemplateId;
    values: Record<string, string>;
    content: string;
    title: string;
    documentDate?: string;
    relatedPerson?: string;
    category: DocCategory;
  }) => {
    setActiveTemplateId(payload.templateId);
    setTemplateData(payload.values);
    setForm((prev) => ({
      ...prev,
      title: prev.title.trim() ? prev.title : payload.title,
      category: payload.category,
      documentDate: payload.documentDate || prev.documentDate,
      relatedPerson: payload.relatedPerson || prev.relatedPerson,
      content: payload.content,
    }));
    setIsDataModalOpen(false);
    showSuccess('Dados aplicados!', 'O texto do documento foi preenchido automaticamente.');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) return;

    const title = form.title.trim().slice(0, 200);
    if (!title) {
      showError('Informe o título', 'O título do documento é obrigatório.');
      return;
    }

    const externalUrl = form.externalUrl.trim().slice(0, 1000);
    if (externalUrl && !isSafeHttpUrl(externalUrl)) {
      showError('Link inválido', 'O link externo deve começar com http:// ou https://');
      return;
    }

    setIsSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const docId = editingDoc?.id || `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const payload: Record<string, string> = {
        userId: user.uid,
        title,
        category: form.category,
        documentDate: (form.documentDate || todayISO()).slice(0, 32),
        status: form.status,
        expirationDate: form.expirationDate.trim().slice(0, 32),
        referenceNumber: form.referenceNumber.trim().slice(0, 64),
        relatedPerson: form.relatedPerson.trim().slice(0, 200),
        content: form.content.slice(0, 12000),
        externalUrl,
        notes: form.notes.trim().slice(0, 2000),
        updatedAt: nowIso,
        createdAt: editingDoc?.createdAt || nowIso,
      };

      await setDoc(doc(db, 'secretary_documents', docId), payload);
      showSuccess(
        editingDoc ? 'Documento atualizado!' : 'Documento salvo!',
        editingDoc ? 'As alterações foram salvas na nuvem.' : 'Novo registro adicionado à Secretaria.'
      );
      setIsModalOpen(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'secretary_documents');
      showError('Erro ao salvar', 'Não foi possível salvar o documento.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (item: SecretaryDocument) => {
    const confirmed = await confirmDeleteAction();
    if (!confirmed) return;

    try {
      await deleteDoc(doc(db, 'secretary_documents', item.id));
      showSuccess('Documento excluído', 'O registro foi removido.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `secretary_documents/${item.id}`);
      showError('Erro ao excluir', 'Não foi possível remover o documento.');
    }
  };

  const handlePrint = (item: SecretaryDocument) => {
    const rawContent = (item.content || item.notes || 'Sem conteúdo registrado para impressão.').trim();
    const isCertificate = item.category === 'Certificado';
    const isOficio = item.category === 'Ofício';
    const isAtaOrEstatuto = item.category === 'Ata' || item.category === 'Estatuto';

    const rawLines = rawContent.split('\n');
    const bodyHtmlParts: string[] = [];

    // Extract optional signer names typed into the content (keeps signatures clean without duplicating)
    let inlinePresident = '';
    let inlineSecretary = '';
    let inlineOficioSigner = '';

    rawLines.forEach((origLine, idx) => {
      const line = origLine.trim();
      if (!line) {
        if (bodyHtmlParts.length > 0 && bodyHtmlParts[bodyHtmlParts.length - 1] !== '<div class="spacer"></div>') {
          bodyHtmlParts.push('<div class="spacer"></div>');
        }
        return;
      }

      // Check inline signer labels produced by DocumentDataModal
      if (/^Presidente\/Dirigente\s*:/i.test(line)) {
        inlinePresident = line.replace(/^Presidente\/Dirigente\s*:\s*/i, '').trim();
        return;
      }
      if (/^Secret[aá]rio\(a\)\s*:/i.test(line)) {
        inlineSecretary = line.replace(/^Secret[aá]rio\(a\)\s*:\s*/i, '').trim();
        return;
      }
      if (isOficio && idx > 0 && /^Atenciosamente,?$/i.test(rawLines.slice(0, idx).reverse().find((l) => l.trim())?.trim() || '') && idx >= rawLines.length - 2) {
        inlineOficioSigner = line;
        return;
      }

      const safe = escapeHtml(line);

      if (isOficio) {
        // First non-empty line in Ofício: City, DD/MM/YYYY -> right-aligned date line
        if (bodyHtmlParts.length === 0 && /\d{2}\/\d{2}\/\d{4}$/.test(line) && line.length <= 65) {
          bodyHtmlParts.push(`<p class="oficio-date">${safe}</p>`);
          return;
        }
        if (/^(À|Ao|A|Para)\s+/i.test(line) && bodyHtmlParts.length <= 2) {
          bodyHtmlParts.push(`<p class="oficio-addressee">${safe}</p>`);
          return;
        }
        if (/^Assunto\s*:/i.test(line)) {
          const rest = escapeHtml(line.replace(/^Assunto\s*:\s*/i, ''));
          bodyHtmlParts.push(`<div class="oficio-subject"><strong>Assunto:</strong> ${rest}</div>`);
          return;
        }
        if (/^(Prezados?|Prezado|Prezada|Excelent[ií]ssim|Ilustr[ií]ssim|Caro|Cara)/i.test(line) && line.endsWith(',')) {
          bodyHtmlParts.push(`<p class="oficio-salutation">${safe}</p>`);
          return;
        }
        if (/^(Atenciosamente|Respeitosamente|Cordialmente|At\.te)/i.test(line)) {
          bodyHtmlParts.push(`<p class="oficio-closing">${safe}</p>`);
          return;
        }
        bodyHtmlParts.push(`<p class="paragraph indent">${safe}</p>`);
        return;
      }

      if (isCertificate) {
        // Biblical quote lines
        if (/^[""“].+[""”]/.test(line) || /\([1-3]?\s?[A-Za-zÀ-ÿ]+\s+\d+:\d+/.test(line)) {
          bodyHtmlParts.push(`<blockquote class="verse-quote">${safe}</blockquote>`);
          return;
        }
        if (/^(Cerimônia celebrada por|Testemunhas|Apresentação conduzida por|Celebrante)\s*:/i.test(line)) {
          const [lbl, ...rest] = line.split(':');
          bodyHtmlParts.push(`<p class="cert-detail"><strong>${escapeHtml(lbl)}:</strong> ${escapeHtml(rest.join(':').trim())}</p>`);
          return;
        }
        bodyHtmlParts.push(`<p class="cert-paragraph">${safe}</p>`);
        return;
      }

      if (isAtaOrEstatuto) {
        if (/^(Pauta\s*\/\s*Assuntos tratados|Deliberações\s*\/\s*Decisões|Art\.?\s*\d+|Cap[ií]tulo\s+[IVX0-9]+|Seção\s+[IVX0-9]+)/i.test(line)) {
          bodyHtmlParts.push(`<p class="section-label">${safe}</p>`);
          return;
        }
        if (/^\d+[.)]\s+/.test(line)) {
          bodyHtmlParts.push(`<p class="list-item">${safe}</p>`);
          return;
        }
        bodyHtmlParts.push(`<p class="paragraph indent">${safe}</p>`);
        return;
      }

      // Declaração / Outro
      if (/^(Assunto|Finalidade|Observações?)\s*:/i.test(line)) {
        const [lbl, ...rest] = line.split(':');
        bodyHtmlParts.push(`<p class="detail-line"><strong>${escapeHtml(lbl)}:</strong> ${escapeHtml(rest.join(':').trim())}</p>`);
        return;
      }
      bodyHtmlParts.push(`<p class="paragraph indent">${safe}</p>`);
    });

    // Remove trailing spacer
    while (bodyHtmlParts.length > 0 && bodyHtmlParts[bodyHtmlParts.length - 1] === '<div class="spacer"></div>') {
      bodyHtmlParts.pop();
    }

    const addressLineParts = [
      churchAddress,
      churchCity,
      churchZip ? `CEP ${churchZip}` : '',
    ].filter(Boolean);
    const contactLineParts = [
      churchCnpj ? `CNPJ: ${churchCnpj}` : '',
      churchPhone ? `Tel.: ${churchPhone}` : '',
      churchEmail,
    ].filter(Boolean);

    const primarySignerName = inlineOficioSigner || inlinePresident || churchPastor;
    const secondarySignerName = inlineSecretary || churchSecretary;

    const showTwoSignatures = !(isOficio && inlineOficioSigner && !inlineSecretary);
    const sigHtml = showTwoSignatures
      ? `
        <div class="signatures">
          <div class="sig-box">
            <div class="sig-line"></div>
            ${primarySignerName ? `<div class="sig-name">${escapeHtml(primarySignerName)}</div>` : ''}
            <div class="sig-role">${isOficio && inlineOficioSigner ? 'Responsável / Signatário' : 'Pastor / Presidente'}</div>
          </div>
          <div class="sig-box">
            <div class="sig-line"></div>
            ${secondarySignerName ? `<div class="sig-name">${escapeHtml(secondarySignerName)}</div>` : ''}
            <div class="sig-role">Secretário(a)</div>
          </div>
        </div>`
      : `
        <div class="signatures single">
          <div class="sig-box">
            <div class="sig-line"></div>
            <div class="sig-name">${escapeHtml(inlineOficioSigner)}</div>
            <div class="sig-role">${escapeHtml(churchName)}</div>
          </div>
        </div>`;

    const refBadge = item.referenceNumber
      ? `<span class="ref-badge">Nº ${escapeHtml(item.referenceNumber)}</span>`
      : '';

    const accentColor = isCertificate ? '#8a6d3b' : '#1e3a8a';
    const docClass = isCertificate
      ? 'doc-sheet cert-sheet'
      : isOficio
        ? 'doc-sheet oficio-sheet'
        : 'doc-sheet';

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(item.title)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 14mm 14mm 14mm;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #e2e8f0;
      color: #0f172a;
      font-family: Georgia, "Times New Roman", serif;
      -webkit-font-smoothing: antialiased;
    }
    .page-stage {
      min-height: 100vh;
      padding: 24px 16px 32px;
      display: flex;
      justify-content: center;
      align-items: flex-start;
    }
    .doc-sheet {
      width: 100%;
      max-width: 210mm;
      min-height: 297mm;
      background: #ffffff;
      padding: 20mm 20mm 16mm;
      border-radius: 6px;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.14);
      border: 1px solid #cbd5e1;
      display: flex;
      flex-direction: column;
      position: relative;
    }
    .cert-sheet {
      border: 2px solid ${accentColor};
      padding: 10mm;
    }
    .cert-inner {
      flex: 1;
      display: flex;
      flex-direction: column;
      border: 1px solid #d6c5a3;
      padding: 14mm 16mm 12mm;
    }
    .header {
      display: flex;
      align-items: center;
      gap: 16px;
      border-bottom: 2px solid ${accentColor};
      padding-bottom: 14px;
      margin-bottom: 22px;
    }
    .cert-sheet .header {
      flex-direction: column;
      text-align: center;
      gap: 8px;
      border-bottom: 1px solid #d6c5a3;
      padding-bottom: 16px;
    }
    .header-logo {
      width: 62px;
      height: 62px;
      object-fit: contain;
      flex-shrink: 0;
      border-radius: 8px;
    }
    .header-info {
      flex: 1;
      min-width: 0;
    }
    .church {
      font-size: 18px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: ${accentColor};
      line-height: 1.25;
      margin: 0;
    }
    .ministry {
      font-family: "Segoe UI", Arial, sans-serif;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #475569;
      margin-top: 2px;
    }
    .header-meta {
      font-family: "Segoe UI", Arial, sans-serif;
      font-size: 10.5px;
      color: #64748b;
      margin-top: 4px;
      line-height: 1.45;
    }
    .doc-meta-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 18px;
      font-family: "Segoe UI", Arial, sans-serif;
      font-size: 11px;
      color: #475569;
    }
    .cat-pill {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 4px;
      background: ${isCertificate ? '#fbf6ea' : '#eff6ff'};
      color: ${accentColor};
      border: 1px solid ${isCertificate ? '#e5d4b0' : '#bfdbfe'};
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      font-size: 10px;
    }
    .ref-badge {
      display: inline-block;
      margin-left: 6px;
      padding: 3px 8px;
      border-radius: 4px;
      background: #f1f5f9;
      color: #334155;
      font-weight: 600;
      font-size: 10.5px;
    }
    .title {
      text-align: center;
      font-size: ${isCertificate ? '24px' : '19px'};
      font-weight: 700;
      color: #0f172a;
      margin: ${isCertificate ? '10px 0 8px' : '4px 0 6px'};
      text-transform: uppercase;
      letter-spacing: 0.04em;
      line-height: 1.3;
    }
    .title-divider {
      width: 64px;
      height: 2px;
      background: ${accentColor};
      margin: 0 auto 22px;
      border-radius: 2px;
    }
    .submeta {
      text-align: center;
      font-family: "Segoe UI", Arial, sans-serif;
      font-size: 11.5px;
      color: #64748b;
      margin-bottom: 24px;
    }
    .body {
      flex: 1;
      font-size: ${isCertificate ? '15px' : '13.5px'};
      line-height: ${isCertificate ? '1.85' : '1.72'};
      color: #1e293b;
    }
    .body p {
      margin: 0 0 11px;
    }
    .body p.paragraph {
      text-align: justify;
      hyphens: auto;
    }
    .body p.indent {
      text-indent: 1.25cm;
    }
    .body .spacer {
      height: 8px;
    }
    .body p.oficio-date {
      text-align: right;
      margin-bottom: 20px;
      color: #334155;
      font-size: 13px;
    }
    .body p.oficio-addressee {
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 8px;
      text-align: left;
    }
    .body .oficio-subject {
      background: #f8fafc;
      border-left: 3px solid ${accentColor};
      padding: 8px 12px;
      margin: 10px 0 20px;
      font-family: "Segoe UI", Arial, sans-serif;
      font-size: 12.5px;
      color: #0f172a;
    }
    .body p.oficio-salutation {
      margin-bottom: 14px;
      text-align: left;
    }
    .body p.oficio-closing {
      margin-top: 22px;
      text-indent: 1.25cm;
      text-align: left;
    }
    .body p.section-label {
      font-family: "Segoe UI", Arial, sans-serif;
      font-size: 12.5px;
      font-weight: 700;
      color: #0f172a;
      margin: 14px 0 6px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .body p.list-item {
      padding-left: 20px;
      text-align: justify;
      margin-bottom: 6px;
    }
    .body p.detail-line {
      margin-bottom: 8px;
      text-align: left;
    }
    .body p.cert-paragraph {
      text-align: center;
      max-width: 155mm;
      margin: 0 auto 14px;
    }
    .body p.cert-detail {
      text-align: center;
      font-family: "Segoe UI", Arial, sans-serif;
      font-size: 12.5px;
      color: #334155;
      margin: 8px auto;
    }
    .body blockquote.verse-quote {
      margin: 22px auto 8px;
      max-width: 145mm;
      text-align: center;
      font-style: italic;
      font-size: 13px;
      line-height: 1.65;
      color: #5b4927;
      border-top: 1px solid #e5d4b0;
      border-bottom: 1px solid #e5d4b0;
      padding: 12px 16px;
    }
    .signatures {
      margin-top: auto;
      padding-top: 56px;
      display: flex;
      justify-content: space-between;
      gap: 44px;
      font-family: "Segoe UI", Arial, sans-serif;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .signatures.single {
      justify-content: center;
    }
    .signatures.single .sig-box {
      max-width: 300px;
    }
    .sig-box {
      flex: 1;
      text-align: center;
    }
    .sig-line {
      border-top: 1px solid #334155;
      margin-bottom: 7px;
    }
    .sig-name {
      font-size: 12px;
      font-weight: 700;
      color: #0f172a;
      line-height: 1.3;
    }
    .sig-role {
      font-size: 11px;
      color: #475569;
      margin-top: 2px;
    }
    .doc-footer {
      margin-top: 28px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      font-family: "Segoe UI", Arial, sans-serif;
      font-size: 9.5px;
      color: #94a3b8;
    }
    @media print {
      html, body {
        background: #ffffff !important;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .page-stage {
        min-height: auto;
        padding: 0;
        display: block;
      }
      .doc-sheet {
        width: auto;
        max-width: none;
        min-height: calc(297mm - 28mm);
        margin: 0;
        padding: 4mm 4mm 0;
        border: none;
        border-radius: 0;
        box-shadow: none;
      }
      .cert-sheet {
        border: 2px solid ${accentColor};
        padding: 6mm;
      }
      .cert-inner {
        padding: 12mm 14mm 10mm;
      }
    }
  </style>
</head>
<body>
  <div class="page-stage">
    <div class="${docClass}">
      ${isCertificate ? '<div class="cert-inner">' : ''}
      <header class="header">
        ${churchLogo ? `<img src="${escapeHtml(churchLogo)}" alt="Logo" class="header-logo" />` : ''}
        <div class="header-info">
          <div class="church">${escapeHtml(churchName)}</div>
          ${churchMinistry ? `<div class="ministry">${escapeHtml(churchMinistry)}</div>` : ''}
          ${addressLineParts.length ? `<div class="header-meta">${escapeHtml(addressLineParts.join(' · '))}</div>` : ''}
          ${contactLineParts.length ? `<div class="header-meta">${escapeHtml(contactLineParts.join(' · '))}</div>` : ''}
        </div>
      </header>

      <div class="doc-meta-row">
        <div>
          <span class="cat-pill">${escapeHtml(item.category)}</span>
          ${refBadge}
        </div>
        <div>Emitido em <strong>${escapeHtml(formatDateBR(item.documentDate))}</strong></div>
      </div>

      <h1 class="title">${escapeHtml(item.title)}</h1>
      ${item.relatedPerson && !isOficio ? `<div class="submeta">${escapeHtml(item.relatedPerson)}</div>` : '<div class="title-divider"></div>'}

      <main class="body">
        ${bodyHtmlParts.join('\n        ')}
      </main>

      ${sigHtml}

      <footer class="doc-footer">
        <span>Secretaria · ${escapeHtml(churchName)}</span>
        <span>Documento oficial · ${escapeHtml(formatDateBR(item.documentDate))}</span>
      </footer>
      ${isCertificate ? '</div>' : ''}
    </div>
  </div>
</body>
</html>`;

    openPrintPreview({
      title: item.title,
      subtitle: `${item.category}${item.referenceNumber ? ` · Nº ${item.referenceNumber}` : ''} · Emitido em ${formatDateBR(item.documentDate)}`,
      html,
      orientation: 'portrait',
    });
  };

  return (
    <div className="space-y-4 pb-16">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xs">
          <span className="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <FolderOpen className="w-4.5 h-4.5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Total</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-tight">{stats.total}</p>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xs">
          <span className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4.5 h-4.5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Vigentes</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-tight">{stats.vigentes}</p>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xs">
          <span className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Clock className="w-4.5 h-4.5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Pendentes</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-tight">{stats.pendentes}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOnlyExpiringFilter((prev) => !prev)}
          className={`text-left bg-white dark:bg-slate-900 rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xs transition-all cursor-pointer border ${
            onlyExpiringFilter
              ? 'border-rose-500 ring-2 ring-rose-500/20'
              : 'border-slate-200/70 dark:border-slate-800 hover:border-rose-400/60'
          }`}
          title="Clique para filtrar somente documentos vencidos ou vencendo em até 30 dias"
        >
          <span className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4.5 h-4.5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Vencendo / Venc.</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-tight">{stats.alertaVencimento}</p>
          </div>
        </button>
      </div>

      {/* Expiring / Expired Documents Pending Alert Banner */}
      {alertDocs.length > 0 && (
        <div className="bg-amber-50/90 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-700/50 rounded-2xl p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-amber-950 dark:text-amber-100 leading-tight">
                  {alertDocs.length} documento(s) vencido(s) ou vencendo em até 30 dias
                </p>
                <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                  {onlyExpiringFilter
                    ? 'Exibindo somente os documentos em alerta abaixo.'
                    : 'Clique em um documento para editar ou filtre a tabela.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOnlyExpiringFilter((prev) => !prev)}
              className="h-8 px-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-300/80 dark:border-amber-700/60 text-[11px] font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/30 transition-colors cursor-pointer shrink-0"
            >
              {onlyExpiringFilter ? 'Mostrar todos os documentos' : 'Filtrar só pendentes'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {alertDocs.slice(0, 6).map((docItem) => {
              const expDays = daysUntil(docItem.expirationDate);
              const isExp = docItem.status === 'Vencido' || (expDays !== null && expDays < 0);
              const label =
                expDays === null
                  ? 'Status: Vencido'
                  : expDays < 0
                    ? `Vencido há ${Math.abs(expDays)}d`
                    : expDays === 0
                      ? 'Vence hoje'
                      : `Vence em ${expDays}d`;

              return (
                <button
                  key={docItem.id}
                  type="button"
                  onClick={() => openEditModal(docItem)}
                  className="text-left bg-white/90 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-900 border border-amber-200/80 dark:border-amber-800/50 rounded-xl px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {docItem.title}
                    </p>
                    <p className={`text-[10.5px] font-semibold tabular-nums mt-0.5 ${isExp ? 'text-rose-600 dark:text-rose-400' : 'text-amber-700 dark:text-amber-300'}`}>
                      {label}
                      {docItem.expirationDate ? ` · ${formatDateBR(docItem.expirationDate)}` : ''}
                    </p>
                  </div>
                  <span className="text-[10.5px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                    Abrir
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Filters & Actions Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por título, pessoa ou número..."
              className="w-full h-9 pl-8 pr-3 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-indigo-500 outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | DocCategory)}
            className="h-9 px-3 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
          >
            <option value="all">Todas categorias</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | DocStatus)}
            className="h-9 px-3 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
          >
            <option value="all">Todos status</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => openNewModal()}
            className="h-9 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-all active:scale-[0.98] cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Documento</span>
          </button>
        </div>

        {/* Quick Template Shortcuts */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pt-1 border-t border-slate-100 dark:border-slate-800">
          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-400 uppercase tracking-wider shrink-0 mr-1">
            <Sparkles className="w-3 h-3 text-indigo-500" />
            Modelos:
          </span>
          {TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => openNewModal(tpl)}
              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0"
            >
              + {tpl.label}
            </button>
          ))}
        </div>
      </div>

      {/* Document List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
            <span className="text-xs font-medium">Carregando documentos...</span>
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="py-14 px-6 flex flex-col items-center justify-center text-center">
            <span className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center mb-3">
              <FileText className="w-6 h-6" />
            </span>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              {documents.length === 0 ? 'Nenhum documento cadastrado ainda' : 'Nenhum resultado encontrado'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
              {documents.length === 0
                ? 'Use os modelos acima para gerar atas, certificados e declarações prontos para impressão ou arquive seus documentos oficiais.'
                : 'Tente ajustar a busca ou os filtros selecionados.'}
            </p>
            {documents.length === 0 && (
              <button
                type="button"
                onClick={() => openNewModal(TEMPLATES[0])}
                className="mt-4 h-9 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Criar primeiro documento
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700/80">
                  <th className="py-2.5 px-4 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Documento
                  </th>
                  <th className="py-2.5 px-3 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Categoria
                  </th>
                  <th className="py-2.5 px-3 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Data
                  </th>
                  <th className="py-2.5 px-3 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Vencimento
                  </th>
                  <th className="py-2.5 px-3 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Status
                  </th>
                  <th className="py-2.5 px-4 text-right text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredDocs.map((item) => {
                  const expDays = daysUntil(item.expirationDate);
                  const isExpired = (expDays !== null && expDays < 0 && item.status !== 'Arquivado') || item.status === 'Vencido';
                  const isExpiringSoon = expDays !== null && expDays >= 0 && expDays <= 30 && item.status !== 'Arquivado' && !isExpired;
                  const hasUrl = isSafeHttpUrl(item.externalUrl);

                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        isExpired
                          ? 'bg-rose-50/50 dark:bg-rose-950/15 hover:bg-rose-50/80 dark:hover:bg-rose-950/25 border-l-2 border-l-rose-500'
                          : isExpiringSoon
                            ? 'bg-amber-50/50 dark:bg-amber-950/15 hover:bg-amber-50/80 dark:hover:bg-amber-950/25 border-l-2 border-l-amber-500'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                            {item.title}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            {[
                              item.referenceNumber ? `Nº ${item.referenceNumber}` : '',
                              item.relatedPerson || '',
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'Sem referência'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10.5px] font-semibold whitespace-nowrap ${CATEGORY_STYLES[item.category] || CATEGORY_STYLES.Outro}`}>
                          {item.category}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                          {formatDateBR(item.documentDate)}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        {item.expirationDate ? (
                          <div className="flex flex-col">
                            <span className={`text-xs font-semibold tabular-nums whitespace-nowrap ${
                              isExpired
                                ? 'text-rose-600 dark:text-rose-400'
                                : isExpiringSoon
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-600 dark:text-slate-300'
                            }`}>
                              {formatDateBR(item.expirationDate)}
                            </span>
                            {isExpired && (
                              <span className="text-[10px] font-bold text-rose-500">Vencido há {Math.abs(expDays!)}d</span>
                            )}
                            {isExpiringSoon && (
                              <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                {expDays === 0 ? 'Vence hoje' : `Vence em ${expDays}d`}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold whitespace-nowrap ${STATUS_STYLES[item.status] || STATUS_STYLES.Vigente}`}>
                          {item.status === 'Arquivado' && <Archive className="w-3 h-3" />}
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handlePrint(item)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                            title="Imprimir / Salvar PDF"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {hasUrl && (
                            <a
                              href={item.externalUrl!.trim()}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-500/10 transition-colors"
                              title="Abrir arquivo externo"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors cursor-pointer"
                            title="Editar"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                            title="Excluir"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isModalOpen && (
              <div className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 10 }}
                  transition={{ duration: 0.18 }}
                  className="w-full max-w-[540px] max-h-[92vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                >
                  {/* Gradient Card Header */}
                  <div className="relative h-24 bg-gradient-to-br from-indigo-600 via-blue-600 to-sky-600 px-5 py-4 flex items-end justify-between overflow-hidden shrink-0">
                    <FileText className="absolute -right-4 -top-4 w-28 h-28 text-white/10 rotate-12 pointer-events-none" />
                    <div className="relative z-10 min-w-0">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white/80">
                        <CalendarIcon className="w-3 h-3" />
                        Secretaria · Documentos
                      </span>
                      <h3 className="text-base font-bold text-white leading-tight mt-0.5 truncate">
                        {editingDoc ? 'Editar Documento' : 'Novo Documento'}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="relative z-10 self-start w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
                      aria-label="Fechar"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <form onSubmit={handleSave} className="p-4 space-y-3 overflow-y-auto scrollbar-hide">
                    {/* Quick template pills inside modal */}
                    {!editingDoc && (
                      <div className="flex flex-wrap gap-1.5 pb-2 border-b border-slate-100 dark:border-slate-800">
                        {TEMPLATES.map((tpl) => (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => applyTemplate(tpl)}
                            className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                          >
                            {tpl.label}
                          </button>
                        ))}
                      </div>
                    )}

                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                        Título *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={200}
                        value={form.title}
                        onChange={(e) => setForm({ ...form, title: e.target.value })}
                        placeholder="Ex: Ata da reunião de diretoria..."
                        className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-indigo-500 outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-12 gap-2.5">
                      <div className="col-span-6">
                        <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                          Categoria
                        </label>
                        <select
                          value={form.category}
                          onChange={(e) => {
                            const nextCat = e.target.value as DocCategory;
                            setForm({ ...form, category: nextCat });
                            setActiveTemplateId(categoryToDefaultTemplate(nextCat));
                          }}
                          className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-indigo-500 outline-none"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-6">
                        <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                          Status
                        </label>
                        <select
                          value={form.status}
                          onChange={(e) => setForm({ ...form, status: e.target.value as DocStatus })}
                          className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-indigo-500 outline-none"
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 gap-2.5">
                      <div className="col-span-6">
                        <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                          Data do Documento *
                        </label>
                        <ModernDatePicker
                          value={form.documentDate}
                          onChange={(v) => setForm({ ...form, documentDate: v })}
                          required
                          className="h-9"
                        />
                      </div>
                      <div className="col-span-6">
                        <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                          Vencimento (opcional)
                        </label>
                        <ModernDatePicker
                          value={form.expirationDate}
                          onChange={(v) => setForm({ ...form, expirationDate: v })}
                          placeholder="Sem vencimento"
                          className="h-9"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-12 gap-2.5">
                      <div className="col-span-4">
                        <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                          Nº / Protocolo
                        </label>
                        <input
                          type="text"
                          maxLength={64}
                          value={form.referenceNumber}
                          onChange={(e) => setForm({ ...form, referenceNumber: e.target.value })}
                          placeholder="Ex: 004/2026"
                          className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-indigo-500 outline-none"
                        />
                      </div>
                      <div className="col-span-8">
                        <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                          Pessoa / Destinatário
                        </label>
                        <input
                          type="text"
                          maxLength={200}
                          value={form.relatedPerson}
                          onChange={(e) => setForm({ ...form, relatedPerson: e.target.value })}
                          placeholder="Ex: Nome do batizando, casal ou órgão"
                          className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-indigo-500 outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                          Texto para Impressão / Resumo
                        </label>
                        <button
                          type="button"
                          onClick={() => setIsDataModalOpen(true)}
                          className="h-7 px-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30 text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                          title="Abrir formulário com campos para preencher automaticamente"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Dados</span>
                        </button>
                      </div>
                      <textarea
                        rows={5}
                        maxLength={12000}
                        value={form.content}
                        onChange={(e) => setForm({ ...form, content: e.target.value })}
                        placeholder="Clique em '+ Add Dados' para preencher pelo formulário ou digite aqui..."
                        className="w-full p-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-indigo-500 outline-none resize-y leading-relaxed"
                      />
                    </div>

                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                        Link Externo do Arquivo (Google Drive, PDF, etc.)
                      </label>
                      <input
                        type="url"
                        maxLength={1000}
                        value={form.externalUrl}
                        onChange={(e) => setForm({ ...form, externalUrl: e.target.value })}
                        placeholder="https://..."
                        className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-indigo-500 outline-none"
                      />
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setIsModalOpen(false)}
                        className="h-9 px-4 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={isSaving}
                        className="h-9 px-5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm inline-flex items-center gap-1.5 disabled:opacity-50 transition-all cursor-pointer"
                      >
                        {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{editingDoc ? 'Salvar Alterações' : 'Salvar Documento'}</span>
                      </button>
                    </div>
                  </form>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}

      <DocumentDataModal
        open={isDataModalOpen}
        templateId={activeTemplateId}
        onTemplateChange={setActiveTemplateId}
        values={templateData}
        churchName={churchName}
        churchCity={churchCity}
        onClose={() => setIsDataModalOpen(false)}
        onApply={handleApplyFormData}
      />
    </div>
  );
}
