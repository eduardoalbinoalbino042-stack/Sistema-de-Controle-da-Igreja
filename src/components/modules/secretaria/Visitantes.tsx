import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  UserSquare2,
  Plus,
  Search,
  MessageCircle,
  Edit2,
  Trash2,
  X,
  Phone,
  Heart,
  UserCheck,
  Users,
  Sparkles,
  Loader2,
  Clock,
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
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { useAuth } from '../../../context/AuthContext';
import { handleFirestoreError, OperationType } from '../../../lib/firestoreUtils';
import { confirmDeleteAction, showSuccess, showError } from '../../../lib/alerts';
import ModernDatePicker from '../../ui/ModernDatePicker';

export type VisitorStatus =
  | 'Primeira Visita'
  | 'Em Contato'
  | 'Retornou'
  | 'Virou Membro';

export interface Visitor {
  id: string;
  userId: string;
  name: string;
  phone?: string;
  email?: string;
  visitDate: string; // YYYY-MM-DD
  lastContactDate?: string; // YYYY-MM-DD
  invitedBy?: string;
  prayerRequest?: string;
  notes?: string;
  status: VisitorStatus;
  createdAt?: string;
  updatedAt?: string;
}

const STATUSES: VisitorStatus[] = [
  'Primeira Visita',
  'Em Contato',
  'Retornou',
  'Virou Membro',
];

const STATUS_STYLES: Record<VisitorStatus, string> = {
  'Primeira Visita': 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-200/70 dark:border-sky-500/30',
  'Em Contato': 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-500/30',
  Retornou: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-500/30',
  'Virou Membro': 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-500/30',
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

const buildWhatsAppLink = (phone?: string, fullName?: string, churchName?: string) => {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, '');
  if (digits.length < 10) return null;
  if (digits.length === 10 || digits.length === 11) {
    digits = `55${digits}`;
  }
  const firstName = (fullName || '').trim().split(/\s+/)[0] || '';
  const church = (churchName || 'nossa igreja').trim();
  const message = `Olá${firstName ? `, ${firstName}` : ''}! Que alegria receber você em ${church}. Esperamos que tenha se sentido acolhido(a) e estamos orando por você!`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
};

const EMPTY_FORM = {
  name: '',
  phone: '',
  email: '',
  visitDate: todayISO(),
  lastContactDate: '',
  invitedBy: '',
  prayerRequest: '',
  notes: '',
  status: 'Primeira Visita' as VisitorStatus,
};

interface VisitantesProps {
  focusPending?: boolean;
  triggerKey?: number;
}

export default function Visitantes({ focusPending, triggerKey }: VisitantesProps) {
  const { user } = useAuth();
  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [churchName, setChurchName] = useState('nossa igreja');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | VisitorStatus>('all');
  const [onlyPendingFilter, setOnlyPendingFilter] = useState(Boolean(focusPending));

  useEffect(() => {
    if (focusPending) {
      setOnlyPendingFilter(true);
      setSearch('');
      setStatusFilter('all');
    }
  }, [focusPending, triggerKey]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVisitor, setEditingVisitor] = useState<Visitor | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!user?.uid) {
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, 'visitors'),
      where('userId', '==', user.uid),
      limit(200)
    );

    const unsubVisitors = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        })) as Visitor[];
        items.sort((a, b) => (b.visitDate || '').localeCompare(a.visitDate || ''));
        setVisitors(items);
        setLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'visitors');
        setLoading(false);
      }
    );

    const unsubChurch = onSnapshot(
      doc(db, 'church_data', user.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setChurchName(data?.name || data?.nome || data?.churchName || 'nossa igreja');
        }
      },
      () => {
        // Non-critical fallback
      }
    );

    return () => {
      unsubVisitors();
      unsubChurch();
    };
  }, [user?.uid]);

  const pendingVisitors = useMemo(
    () => visitors.filter((v) => v.status === 'Primeira Visita' || v.status === 'Em Contato'),
    [visitors]
  );

  const filteredVisitors = useMemo(() => {
    const term = search.trim().toLowerCase();
    return visitors.filter((v) => {
      if (onlyPendingFilter && v.status !== 'Primeira Visita' && v.status !== 'Em Contato') return false;
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (!term) return true;
      return (
        v.name.toLowerCase().includes(term) ||
        (v.phone || '').toLowerCase().includes(term) ||
        (v.invitedBy || '').toLowerCase().includes(term) ||
        (v.prayerRequest || '').toLowerCase().includes(term)
      );
    });
  }, [visitors, search, statusFilter, onlyPendingFilter]);

  const stats = useMemo(() => {
    const counts = {
      total: visitors.length,
      primeira: 0,
      contato: 0,
      retornou: 0,
      membro: 0,
    };
    visitors.forEach((v) => {
      if (v.status === 'Primeira Visita') counts.primeira++;
      else if (v.status === 'Em Contato') counts.contato++;
      else if (v.status === 'Retornou') counts.retornou++;
      else if (v.status === 'Virou Membro') counts.membro++;
    });
    return counts;
  }, [visitors]);

  const openNewModal = () => {
    setEditingVisitor(null);
    setForm({ ...EMPTY_FORM, visitDate: todayISO() });
    setIsModalOpen(true);
  };

  const openEditModal = (item: Visitor) => {
    setEditingVisitor(item);
    setForm({
      name: item.name || '',
      phone: item.phone || '',
      email: item.email || '',
      visitDate: item.visitDate || todayISO(),
      lastContactDate: item.lastContactDate || '',
      invitedBy: item.invitedBy || '',
      prayerRequest: item.prayerRequest || '',
      notes: item.notes || '',
      status: item.status || 'Primeira Visita',
    });
    setIsModalOpen(true);
  };

  const handleQuickStatusChange = async (item: Visitor, nextStatus: VisitorStatus) => {
    if (nextStatus === item.status) return;
    try {
      const updates: Record<string, string> = {
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      };
      if (nextStatus === 'Em Contato' && !item.lastContactDate) {
        updates.lastContactDate = todayISO();
      }
      await updateDoc(doc(db, 'visitors', item.id), updates);
      showSuccess('Status atualizado', `${item.name} agora está como "${nextStatus}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `visitors/${item.id}`);
      showError('Erro ao atualizar', 'Não foi possível alterar o status.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) return;

    const name = form.name.trim().slice(0, 200);
    if (!name) {
      showError('Informe o nome', 'O nome do visitante é obrigatório.');
      return;
    }

    setIsSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const visitorId = editingVisitor?.id || `vis_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const payload: Record<string, string> = {
        userId: user.uid,
        name,
        phone: form.phone.trim().slice(0, 40),
        email: form.email.trim().slice(0, 200),
        visitDate: (form.visitDate || todayISO()).slice(0, 32),
        lastContactDate: form.lastContactDate.trim().slice(0, 32),
        invitedBy: form.invitedBy.trim().slice(0, 200),
        prayerRequest: form.prayerRequest.trim().slice(0, 2000),
        notes: form.notes.trim().slice(0, 2000),
        status: form.status,
        updatedAt: nowIso,
        createdAt: editingVisitor?.createdAt || nowIso,
      };

      await setDoc(doc(db, 'visitors', visitorId), payload);
      showSuccess(
        editingVisitor ? 'Visitante atualizado!' : 'Visitante registrado!',
        editingVisitor ? 'Os dados foram salvos.' : 'Agora você pode acompanhar o retorno ou enviar boas-vindas.'
      );
      setIsModalOpen(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'visitors');
      showError('Erro ao salvar', 'Não foi possível salvar o visitante.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (item: Visitor) => {
    const confirmed = await confirmDeleteAction();
    if (!confirmed) return;

    try {
      await deleteDoc(doc(db, 'visitors', item.id));
      showSuccess('Visitante removido', 'O registro foi excluído.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `visitors/${item.id}`);
      showError('Erro ao excluir', 'Não foi possível remover o visitante.');
    }
  };

  return (
    <div className="space-y-4 pb-16">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xs">
          <span className="w-9 h-9 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <Users className="w-4.5 h-4.5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Total</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-tight">{stats.total}</p>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xs">
          <span className="w-9 h-9 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Sparkles className="w-4.5 h-4.5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">1ª Visita</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-tight">{stats.primeira}</p>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xs">
          <span className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Clock className="w-4.5 h-4.5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Em Contato</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-tight">{stats.contato}</p>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xs">
          <span className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <UserCheck className="w-4.5 h-4.5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Retorno / Membro</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-tight">
              {stats.retornou + stats.membro}
            </p>
          </div>
        </div>
      </div>

      {/* Pending Visitors Return Banner */}
      {pendingVisitors.length > 0 && (
        <div className="bg-amber-50/90 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-700/50 rounded-2xl p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-amber-950 dark:text-amber-100 leading-tight">
                  {pendingVisitors.length} visitante(s) aguardando retorno ou acompanhamento
                </p>
                <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                  {onlyPendingFilter
                    ? 'Exibindo apenas visitantes em 1ª Visita ou Em Contato.'
                    : 'Clique em um visitante para atualizar o contato ou filtre a lista.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOnlyPendingFilter((prev) => !prev)}
              className="h-8 px-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-300/80 dark:border-amber-700/60 text-[11px] font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/30 transition-colors cursor-pointer shrink-0"
            >
              {onlyPendingFilter ? 'Mostrar todos os visitantes' : 'Filtrar aguardando retorno'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {pendingVisitors.slice(0, 6).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => openEditModal(v)}
                className="text-left bg-white/90 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-900 border border-amber-200/80 dark:border-amber-800/50 rounded-xl px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{v.name}</p>
                  <p className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums mt-0.5 truncate">
                    {v.status} · Visita em {formatDateBR(v.visitDate)}
                  </p>
                </div>
                <span className="text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                  Abrir
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Filters & Actions Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome, telefone, quem convidou ou pedido..."
              className="w-full h-9 pl-8 pr-3 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-emerald-500 outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | VisitorStatus)}
            className="h-9 px-3 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
          >
            <option value="all">Todos status</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={openNewModal}
            className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-all active:scale-[0.98] cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Visitante</span>
          </button>
        </div>
      </div>

      {/* Visitors List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
            <span className="text-xs font-medium">Carregando visitantes...</span>
          </div>
        ) : filteredVisitors.length === 0 ? (
          <div className="py-14 px-6 flex flex-col items-center justify-center text-center">
            <span className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center mb-3">
              <UserSquare2 className="w-6 h-6" />
            </span>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              {visitors.length === 0 ? 'Nenhum visitante registrado ainda' : 'Nenhum resultado encontrado'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
              {visitors.length === 0
                ? 'Registre os visitantes dos cultos para acompanhar o retorno, orar pelos pedidos e enviar boas-vindas direto no WhatsApp.'
                : 'Tente ajustar a busca ou o filtro de status.'}
            </p>
            {visitors.length === 0 && (
              <button
                type="button"
                onClick={openNewModal}
                className="mt-4 h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Cadastrar primeiro visitante
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[740px]">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700/80">
                  <th className="py-2.5 px-4 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Visitante
                  </th>
                  <th className="py-2.5 px-3 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Contato
                  </th>
                  <th className="py-2.5 px-3 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Data da Visita
                  </th>
                  <th className="py-2.5 px-3 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Pedido de Oração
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
                {filteredVisitors.map((item) => {
                  const initial = (item.name || '?').trim().charAt(0).toUpperCase();
                  const waLink = buildWhatsAppLink(item.phone, item.name, churchName);
                  const isPending = item.status === 'Primeira Visita' || item.status === 'Em Contato';

                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        isPending
                          ? 'bg-amber-50/40 dark:bg-amber-950/15 hover:bg-amber-50/75 dark:hover:bg-amber-950/25 border-l-2 border-l-amber-500'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center shrink-0">
                            {initial}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                              {item.name}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {item.invitedBy ? `Convidado(a) por ${item.invitedBy}` : 'Visita espontânea'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        {item.phone ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                            <Phone className="w-3 h-3 text-slate-400" />
                            {item.phone}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-col">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                            {formatDateBR(item.visitDate)}
                          </span>
                          {item.lastContactDate && (
                            <span className="text-[10px] text-slate-400 tabular-nums whitespace-nowrap">
                              Contato: {formatDateBR(item.lastContactDate)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 max-w-[220px]">
                        {item.prayerRequest ? (
                          <span className="inline-flex items-start gap-1 text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                            <Heart className="w-3 h-3 text-rose-400 shrink-0 mt-0.5" />
                            <span>{item.prayerRequest}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={item.status}
                          onChange={(e) => handleQuickStatusChange(item, e.target.value as VisitorStatus)}
                          aria-label={`Status de ${item.name}`}
                          className={`h-7 px-2 rounded-md border text-[10.5px] font-bold outline-none cursor-pointer transition-colors ${STATUS_STYLES[item.status] || STATUS_STYLES['Primeira Visita']}`}
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          {waLink && (
                            <a
                              href={waLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 transition-colors"
                              title="Enviar boas-vindas no WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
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
                  className="w-full max-w-[460px] max-h-[92vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                >
                  {/* Gradient Card Header */}
                  <div className="relative h-24 bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-600 px-5 py-4 flex items-end justify-between overflow-hidden shrink-0">
                    <UserSquare2 className="absolute -right-4 -top-4 w-28 h-28 text-white/10 rotate-12 pointer-events-none" />
                    <div className="relative z-10 min-w-0">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white/80">
                        Secretaria · Acolhimento
                      </span>
                      <h3 className="text-base font-bold text-white leading-tight mt-0.5 truncate">
                        {editingVisitor ? 'Editar Visitante' : 'Novo Visitante'}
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

                  <form onSubmit={handleSave} className="p-4 space-y-2.5 overflow-y-auto scrollbar-hide">
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                        Nome Completo *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={200}
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        placeholder="Nome do visitante"
                        className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-emerald-500 outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-12 gap-2.5">
                      <div className="col-span-6">
                        <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                          Telefone / WhatsApp
                        </label>
                        <input
                          type="tel"
                          maxLength={40}
                          value={form.phone}
                          onChange={(e) => setForm({ ...form, phone: e.target.value })}
                          placeholder="(11) 99999-9999"
                          className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-emerald-500 outline-none"
                        />
                      </div>
                      <div className="col-span-6">
                        <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                          Status
                        </label>
                        <select
                          value={form.status}
                          onChange={(e) => setForm({ ...form, status: e.target.value as VisitorStatus })}
                          className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-emerald-500 outline-none"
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
                          Data da Visita *
                        </label>
                        <ModernDatePicker
                          value={form.visitDate}
                          onChange={(v) => setForm({ ...form, visitDate: v })}
                          required
                          accent="cyan"
                          className="h-9"
                        />
                      </div>
                      <div className="col-span-6">
                        <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                          Último Contato
                        </label>
                        <ModernDatePicker
                          value={form.lastContactDate}
                          onChange={(v) => setForm({ ...form, lastContactDate: v })}
                          placeholder="Opcional"
                          accent="cyan"
                          className="h-9"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                        Quem Convidou?
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={form.invitedBy}
                        onChange={(e) => setForm({ ...form, invitedBy: e.target.value })}
                        placeholder="Nome do membro ou deixe em branco"
                        className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-emerald-500 outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                        Pedido de Oração
                      </label>
                      <textarea
                        rows={2}
                        maxLength={2000}
                        value={form.prayerRequest}
                        onChange={(e) => setForm({ ...form, prayerRequest: e.target.value })}
                        placeholder="Anote aqui o pedido de oração..."
                        className="w-full p-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-emerald-500 outline-none resize-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                        Observações
                      </label>
                      <textarea
                        rows={2}
                        maxLength={2000}
                        value={form.notes}
                        onChange={(e) => setForm({ ...form, notes: e.target.value })}
                        placeholder="Anotações de acompanhamento..."
                        className="w-full p-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-emerald-500 outline-none resize-none"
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
                        className="h-9 px-5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm inline-flex items-center gap-1.5 disabled:opacity-50 transition-all cursor-pointer"
                      >
                        {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{editingVisitor ? 'Salvar Alterações' : 'Cadastrar Visitante'}</span>
                      </button>
                    </div>
                  </form>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
