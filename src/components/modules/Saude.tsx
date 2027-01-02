import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  HeartPulse,
  Plus,
  UserPlus,
  Edit2,
  Trash2,
  Search,
  Printer,
  TrendingUp,
  TrendingDown,
  Minus,
  Activity,
  BarChart3,
  History,
  GitCompare,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Calendar as CalendarIcon,
  Users,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  ArrowLeft,
  SlidersHorizontal,
  Stethoscope,
  Pill,
  ShieldAlert,
  FileText,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import {
  collection,
  query,
  where,
  limit,
  onSnapshot,
  doc,
  setDoc,
  deleteDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { handleFirestoreError, OperationType } from '../../lib/firestoreUtils';
import { confirmDeleteAction, showSuccess, showError } from '../../lib/alerts';
import { openPrintPreview } from '../../lib/printPreviewStore';
import {
  classifyExamResult,
  getExamDefinition,
  RATING_STYLES,
  type ExamRating,
} from '../../lib/healthCatalog';
import {
  ProfileModal,
  ExamModal,
  VisitModal,
  type HealthProfile,
  type HealthExam,
  type HealthVisit,
} from './saude/HealthModals';

const formatDateBR = (iso?: string) => {
  if (!iso) return '—';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const formatDateShort = (iso?: string) => {
  if (!iso) return '';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0].slice(-2)}`;
};

const formatNumber = (n: number) =>
  Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',');

const calculateAge = (iso?: string): number | null => {
  if (!iso) return null;
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((p) => Number.isNaN(p))) return null;
  const [y, m, d] = parts;
  const now = new Date();
  let age = now.getFullYear() - y;
  const mDiff = now.getMonth() + 1 - m;
  if (mDiff < 0 || (mDiff === 0 && now.getDate() < d)) age--;
  return age >= 0 && age < 130 ? age : null;
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

interface ExamSeries {
  groupKey: string;
  examKey: string;
  examName: string;
  category: string;
  unit: string;
  records: HealthExam[]; // sorted oldest -> newest
  latest: HealthExam;
  previous?: HealthExam;
  delta?: number;
  pctChange?: number;
  trendLabel?: 'melhorou' | 'piorou' | 'estavel';
}

export interface SaudeInitialNav {
  tab?: 'overview' | 'visits';
  focusPending?: boolean;
  pendingType?: 'attention' | 'returns';
  triggerKey?: number;
}

interface SaudeProps {
  initialNav?: SaudeInitialNav | null;
}

export default function Saude({ initialNav }: SaudeProps) {
  const { user } = useAuth();
  const [profiles, setProfiles] = useState<HealthProfile[]>([]);
  const [exams, setExams] = useState<HealthExam[]>([]);
  const [visits, setVisits] = useState<HealthVisit[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'overview' | 'compare' | 'history' | 'visits'>(
    initialNav?.tab || 'overview'
  );
  const [selectedChartKey, setSelectedChartKey] = useState<string>('');
  const pendingAppliedRef = React.useRef<number | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [ratingFilter, setRatingFilter] = useState<'all' | 'good' | 'attention'>('all');

  const [profileSearch, setProfileSearch] = useState('');
  const [profileRelFilter, setProfileRelFilter] = useState('all');
  const [profileStatusFilter, setProfileStatusFilter] = useState<'all' | 'attention' | 'ok' | 'empty'>('all');
  const [isListCollapsed, setIsListCollapsed] = useState(false);
  const [mobileView, setMobileView] = useState<'list' | 'detail'>('list');

  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<HealthProfile | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [isExamModalOpen, setIsExamModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<HealthExam | null>(null);
  const [initialExamKey, setInitialExamKey] = useState<string | undefined>(undefined);
  const [isSavingExam, setIsSavingExam] = useState(false);

  const [isVisitModalOpen, setIsVisitModalOpen] = useState(false);
  const [editingVisit, setEditingVisit] = useState<HealthVisit | null>(null);
  const [isSavingVisit, setIsSavingVisit] = useState(false);

  useEffect(() => {
    if (!user?.uid) {
      setLoading(false);
      return;
    }

    const profilesQ = query(
      collection(db, 'health_profiles'),
      where('userId', '==', user.uid),
      limit(500)
    );
    const examsQ = query(
      collection(db, 'health_exams'),
      where('userId', '==', user.uid),
      limit(2000)
    );
    const visitsQ = query(
      collection(db, 'health_visits'),
      where('userId', '==', user.uid),
      limit(1000)
    );

    const unsubProfiles = onSnapshot(
      profilesQ,
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as HealthProfile[];
        items.sort((a, b) => {
          if (a.relationship === 'Eu' && b.relationship !== 'Eu') return -1;
          if (b.relationship === 'Eu' && a.relationship !== 'Eu') return 1;
          return a.name.localeCompare(b.name);
        });
        setProfiles(items);
        setSelectedProfileId((prev) =>
          prev && items.some((p) => p.id === prev) ? prev : items[0]?.id || ''
        );
        setLoading(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'health_profiles');
        setLoading(false);
      }
    );

    const unsubExams = onSnapshot(
      examsQ,
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as HealthExam[];
        setExams(items);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'health_exams');
      }
    );

    const unsubVisits = onSnapshot(
      visitsQ,
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as HealthVisit[];
        setVisits(items);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'health_visits');
      }
    );

    return () => {
      unsubProfiles();
      unsubExams();
      unsubVisits();
    };
  }, [user?.uid]);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === selectedProfileId) || null,
    [profiles, selectedProfileId]
  );

  const profileStatsMap = useMemo(() => {
    const map: Record<
      string,
      {
        count: number;
        lastDate: string;
        attentionTypes: number;
        latestByType: Map<string, HealthExam>;
      }
    > = {};

    exams.forEach((e) => {
      if (!map[e.profileId]) {
        map[e.profileId] = {
          count: 0,
          lastDate: '',
          attentionTypes: 0,
          latestByType: new Map(),
        };
      }
      const entry = map[e.profileId];
      entry.count += 1;
      if ((e.examDate || '') > entry.lastDate) {
        entry.lastDate = e.examDate || '';
      }
      const groupKey = e.examKey === 'custom' ? `custom:${e.examName.toLowerCase()}` : e.examKey;
      const existing = entry.latestByType.get(groupKey);
      if (
        !existing ||
        (e.examDate || '').localeCompare(existing.examDate || '') > 0 ||
        ((e.examDate || '') === (existing.examDate || '') &&
          (e.createdAt || '').localeCompare(existing.createdAt || '') > 0)
      ) {
        entry.latestByType.set(groupKey, e);
      }
    });

    Object.values(map).forEach((entry) => {
      let attention = 0;
      entry.latestByType.forEach((latest) => {
        if (latest.rating !== 'otimo' && latest.rating !== 'bom') attention += 1;
      });
      entry.attentionTypes = attention;
    });

    return map;
  }, [exams]);

  const relationshipOptions = useMemo(() => {
    const set = new Set<string>();
    profiles.forEach((p) => {
      if (p.relationship) set.add(p.relationship);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [profiles]);

  const filteredProfiles = useMemo(() => {
    const term = profileSearch.trim().toLowerCase();
    return profiles.filter((p) => {
      if (profileRelFilter !== 'all' && p.relationship !== profileRelFilter) return false;
      const st = profileStatsMap[p.id];
      if (profileStatusFilter === 'attention' && (!st || st.attentionTypes === 0)) return false;
      if (profileStatusFilter === 'ok' && (!st || st.count === 0 || st.attentionTypes > 0)) return false;
      if (profileStatusFilter === 'empty' && st && st.count > 0) return false;
      if (!term) return true;
      return (
        p.name.toLowerCase().includes(term) ||
        (p.relationship || '').toLowerCase().includes(term) ||
        (p.bloodType || '').toLowerCase().includes(term) ||
        (p.notes || '').toLowerCase().includes(term)
      );
    });
  }, [profiles, profileSearch, profileRelFilter, profileStatusFilter, profileStatsMap]);

  const activeAge = calculateAge(activeProfile?.birthDate);
  const totalAttentionProfiles = useMemo(
    () =>
      profiles.filter((p) => {
        const st = profileStatsMap[p.id];
        return st && st.attentionTypes > 0;
      }).length,
    [profiles, profileStatsMap]
  );

  const attentionDetails = useMemo(() => {
    const profileMap = new Map(profiles.map((p) => [p.id, p]));
    const items: Array<{
      profileId: string;
      profileName: string;
      groupKey: string;
      examName: string;
      value: number;
      unit: string;
      ratingLabel: string;
      examDate: string;
    }> = [];

    Object.entries(profileStatsMap).forEach(([profileId, entry]) => {
      const profile = profileMap.get(profileId);
      if (!profile) return;
      entry.latestByType.forEach((latest, groupKey) => {
        if (latest.rating !== 'otimo' && latest.rating !== 'bom') {
          items.push({
            profileId,
            profileName: profile.name,
            groupKey,
            examName: latest.examName,
            value: latest.value,
            unit: latest.unit,
            ratingLabel: latest.ratingLabel,
            examDate: latest.examDate,
          });
        }
      });
    });

    return items.sort((a, b) => (b.examDate || '').localeCompare(a.examDate || ''));
  }, [profiles, profileStatsMap]);

  const upcomingReturnDetails = useMemo(() => {
    const profileMap = new Map(profiles.map((p) => [p.id, p]));
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const in30Days = new Date(now.getTime() + 30 * 86400000).toISOString().split('T')[0];

    return visits
      .filter((v) => v.status !== 'Cancelada' && v.nextReturnDate && v.nextReturnDate >= todayStr && v.nextReturnDate <= in30Days)
      .map((v) => ({
        visitId: v.id,
        profileId: v.profileId,
        profileName: profileMap.get(v.profileId)?.name || 'Paciente',
        nextReturnDate: v.nextReturnDate!,
        doctor: v.doctor,
        specialty: v.specialty,
      }))
      .sort((a, b) => a.nextReturnDate.localeCompare(b.nextReturnDate));
  }, [profiles, visits]);

  useEffect(() => {
    if (loading || !initialNav?.focusPending) return;
    const key = initialNav.triggerKey ?? 1;
    if (pendingAppliedRef.current === key) return;

    if (initialNav.pendingType === 'attention' && attentionDetails.length > 0) {
      setProfileStatusFilter('attention');
      setSelectedProfileId(attentionDetails[0].profileId);
      setSelectedChartKey(attentionDetails[0].groupKey);
      setActiveTab('overview');
      setMobileView('detail');
      pendingAppliedRef.current = key;
    } else if (initialNav.pendingType === 'returns' && upcomingReturnDetails.length > 0) {
      setProfileStatusFilter('all');
      setSelectedProfileId(upcomingReturnDetails[0].profileId);
      setActiveTab('visits');
      setMobileView('detail');
      pendingAppliedRef.current = key;
    } else if (profiles.length > 0 && exams.length >= 0) {
      pendingAppliedRef.current = key;
    }
  }, [loading, initialNav, attentionDetails, upcomingReturnDetails, profiles.length, exams.length]);

  const profileExams = useMemo(() => {
    if (!activeProfile) return [];
    return exams
      .filter((e) => e.profileId === activeProfile.id)
      .sort((a, b) => {
        const cmp = (b.examDate || '').localeCompare(a.examDate || '');
        if (cmp !== 0) return cmp;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [exams, activeProfile]);

  const profileVisits = useMemo(() => {
    if (!activeProfile) return [];
    return visits
      .filter((v) => v.profileId === activeProfile.id)
      .sort((a, b) => {
        const cmp = (b.visitDate || '').localeCompare(a.visitDate || '');
        if (cmp !== 0) return cmp;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [visits, activeProfile]);

  const nextUpcomingReturn = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const dates = profileVisits
      .filter((v) => v.status !== 'Cancelada' && v.nextReturnDate && v.nextReturnDate >= today)
      .map((v) => ({ date: v.nextReturnDate!, doctor: v.doctor, specialty: v.specialty }))
      .sort((a, b) => a.date.localeCompare(b.date));
    return dates[0] || null;
  }, [profileVisits]);

  const examSeriesList = useMemo<ExamSeries[]>(() => {
    const grouped = new Map<string, HealthExam[]>();
    profileExams.forEach((e) => {
      const groupKey = e.examKey === 'custom' ? `custom:${e.examName.toLowerCase()}` : e.examKey;
      const arr = grouped.get(groupKey) || [];
      arr.push(e);
      grouped.set(groupKey, arr);
    });

    const list: ExamSeries[] = [];
    grouped.forEach((arr, groupKey) => {
      const asc = [...arr].sort((a, b) => {
        const cmp = (a.examDate || '').localeCompare(b.examDate || '');
        if (cmp !== 0) return cmp;
        return (a.createdAt || '').localeCompare(b.createdAt || '');
      });
      const latest = asc[asc.length - 1];
      const previous = asc.length >= 2 ? asc[asc.length - 2] : undefined;
      const delta = previous ? Number((latest.value - previous.value).toFixed(2)) : undefined;
      const pctChange =
        previous && previous.value !== 0
          ? Number((((latest.value - previous.value) / Math.abs(previous.value)) * 100).toFixed(1))
          : undefined;

      let trendLabel: 'melhorou' | 'piorou' | 'estavel' | undefined;
      if (previous && delta !== undefined) {
        if (delta === 0) {
          trendLabel = 'estavel';
        } else {
          const def = getExamDefinition(latest.examKey);
          if (def?.direction === 'lower') {
            trendLabel = delta < 0 ? 'melhorou' : 'piorou';
          } else if (def?.direction === 'higher') {
            trendLabel = delta > 0 ? 'melhorou' : 'piorou';
          } else {
            const rank: Record<ExamRating, number> = { otimo: 3, bom: 2, regular: 1, abaixo: 0, alto: 0 };
            if (rank[latest.rating] > rank[previous.rating]) trendLabel = 'melhorou';
            else if (rank[latest.rating] < rank[previous.rating]) trendLabel = 'piorou';
            else trendLabel = 'estavel';
          }
        }
      }

      list.push({
        groupKey,
        examKey: latest.examKey,
        examName: latest.examName,
        category: latest.category || 'Geral',
        unit: latest.unit,
        records: asc,
        latest,
        previous,
        delta,
        pctChange,
        trendLabel,
      });
    });

    return list.sort((a, b) => (b.latest.examDate || '').localeCompare(a.latest.examDate || ''));
  }, [profileExams]);

  useEffect(() => {
    if (examSeriesList.length === 0) {
      setSelectedChartKey('');
      return;
    }
    if (!examSeriesList.some((s) => s.groupKey === selectedChartKey)) {
      setSelectedChartKey(examSeriesList[0].groupKey);
    }
  }, [examSeriesList, selectedChartKey]);

  const activeSeries = useMemo(
    () => examSeriesList.find((s) => s.groupKey === selectedChartKey) || examSeriesList[0] || null,
    [examSeriesList, selectedChartKey]
  );

  const chartData = useMemo(() => {
    if (!activeSeries) return [];
    return activeSeries.records.map((r) => ({
      date: formatDateShort(r.examDate),
      fullDate: formatDateBR(r.examDate),
      value: r.value,
      ratingLabel: r.ratingLabel,
      unit: r.unit,
      lab: r.lab || '',
    }));
  }, [activeSeries]);

  const activeSeriesRef = useMemo(() => {
    if (!activeSeries) return null;
    const def = getExamDefinition(activeSeries.examKey);
    const latest = activeSeries.latest;
    const min = typeof latest.customMin === 'number' ? latest.customMin : def?.normalMin;
    const max = typeof latest.customMax === 'number' ? latest.customMax : def?.normalMax;
    return {
      min,
      max,
      referenceText:
        typeof latest.customMin === 'number' && typeof latest.customMax === 'number'
          ? `Faixa personalizada: ${latest.customMin} – ${latest.customMax} ${latest.unit}`
          : def?.referenceText || '',
    };
  }, [activeSeries]);

  const stats = useMemo(() => {
    let good = 0;
    let attention = 0;
    examSeriesList.forEach((s) => {
      if (s.latest.rating === 'otimo' || s.latest.rating === 'bom') good++;
      else attention++;
    });
    return {
      totalExams: profileExams.length,
      typesTracked: examSeriesList.length,
      good,
      attention,
      lastDate: profileExams[0]?.examDate || '',
    };
  }, [profileExams, examSeriesList]);

  const categoriesInProfile = useMemo(
    () => Array.from(new Set(profileExams.map((e) => e.category || 'Geral'))),
    [profileExams]
  );

  const filteredHistory = useMemo(() => {
    const term = search.trim().toLowerCase();
    return profileExams.filter((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (ratingFilter === 'good' && e.rating !== 'otimo' && e.rating !== 'bom') return false;
      if (ratingFilter === 'attention' && (e.rating === 'otimo' || e.rating === 'bom')) return false;
      if (!term) return true;
      return (
        e.examName.toLowerCase().includes(term) ||
        (e.lab || '').toLowerCase().includes(term) ||
        (e.doctor || '').toLowerCase().includes(term) ||
        (e.notes || '').toLowerCase().includes(term)
      );
    });
  }, [profileExams, search, categoryFilter, ratingFilter]);

  const filteredComparison = useMemo(() => {
    return examSeriesList.filter((s) => {
      if (ratingFilter === 'good' && s.latest.rating !== 'otimo' && s.latest.rating !== 'bom') return false;
      if (ratingFilter === 'attention' && (s.latest.rating === 'otimo' || s.latest.rating === 'bom')) return false;
      return true;
    });
  }, [examSeriesList, ratingFilter]);

  const handleSaveProfile = async (data: {
    name: string;
    relationship: string;
    birthDate: string;
    bloodType: string;
    cpf: string;
    susCard: string;
    phone: string;
    allergies: string;
    medications: string;
    conditions: string;
    notes: string;
  }) => {
    if (!user?.uid) return;
    setIsSavingProfile(true);
    try {
      const nowIso = new Date().toISOString();
      const id = editingProfile?.id || `hp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await setDoc(doc(db, 'health_profiles', id), {
        userId: user.uid,
        name: data.name.slice(0, 200),
        relationship: data.relationship.slice(0, 64),
        birthDate: data.birthDate.slice(0, 32),
        bloodType: data.bloodType.slice(0, 12),
        cpf: data.cpf.slice(0, 24),
        susCard: data.susCard.slice(0, 32),
        phone: data.phone.slice(0, 40),
        allergies: data.allergies.slice(0, 1000),
        medications: data.medications.slice(0, 2000),
        conditions: data.conditions.slice(0, 1000),
        notes: data.notes.slice(0, 2000),
        createdAt: editingProfile?.createdAt || nowIso,
        updatedAt: nowIso,
      });
      setSelectedProfileId(id);
      setMobileView('detail');
      setIsProfileModalOpen(false);
      showSuccess(editingProfile ? 'Perfil atualizado!' : 'Pessoa cadastrada!', data.name);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'health_profiles');
      showError('Erro ao salvar', 'Não foi possível salvar o cadastro.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSaveVisit = async (data: {
    visitDate: string;
    nextReturnDate: string;
    doctor: string;
    specialty: string;
    clinic: string;
    reason: string;
    notes: string;
    prescription: string;
    status: 'Agendada' | 'Realizada' | 'Cancelada';
  }) => {
    if (!user?.uid || !activeProfile) return;
    setIsSavingVisit(true);
    try {
      const nowIso = new Date().toISOString();
      const id = editingVisit?.id || `hv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await setDoc(doc(db, 'health_visits', id), {
        userId: user.uid,
        profileId: activeProfile.id,
        visitDate: data.visitDate.slice(0, 32),
        nextReturnDate: data.nextReturnDate.slice(0, 32),
        doctor: data.doctor.slice(0, 200),
        specialty: data.specialty.slice(0, 120),
        clinic: data.clinic.slice(0, 200),
        reason: data.reason.slice(0, 500),
        notes: data.notes.slice(0, 3000),
        prescription: data.prescription.slice(0, 2000),
        status: data.status,
        createdAt: editingVisit?.createdAt || nowIso,
        updatedAt: nowIso,
      });
      setIsVisitModalOpen(false);
      setEditingVisit(null);
      showSuccess(editingVisit ? 'Consulta atualizada!' : 'Consulta registrada!', data.doctor);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'health_visits');
      showError('Erro ao salvar', 'Não foi possível salvar a consulta.');
    } finally {
      setIsSavingVisit(false);
    }
  };

  const handleDeleteVisit = async (visit: HealthVisit) => {
    const confirmed = await confirmDeleteAction();
    if (!confirmed) return;
    try {
      await deleteDoc(doc(db, 'health_visits', visit.id));
      showSuccess('Consulta excluída', 'Registro removido do prontuário.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `health_visits/${visit.id}`);
      showError('Erro ao excluir', 'Não foi possível excluir a consulta.');
    }
  };

  const handlePrintClinicalChart = () => {
    if (!activeProfile) return;
    const examRows = examSeriesList
      .map((s) => {
        const prev = s.previous ? `${formatNumber(s.previous.value)} ${s.unit} (${formatDateBR(s.previous.examDate)})` : '—';
        const cur = `${formatNumber(s.latest.value)} ${s.unit} (${formatDateBR(s.latest.examDate)})`;
        return `<tr>
          <td><strong>${escapeHtml(s.examName)}</strong></td>
          <td>${escapeHtml(prev)}</td>
          <td><strong>${escapeHtml(cur)}</strong></td>
          <td>${escapeHtml(s.latest.ratingLabel)}</td>
        </tr>`;
      })
      .join('');
    const visitRows = profileVisits
      .map(
        (v) => `<tr>
          <td>${escapeHtml(formatDateBR(v.visitDate))}</td>
          <td><strong>${escapeHtml(v.doctor)}</strong>${v.specialty ? ` · ${escapeHtml(v.specialty)}` : ''}</td>
          <td>${escapeHtml(v.reason || v.notes || '—')}</td>
          <td>${escapeHtml(v.nextReturnDate ? formatDateBR(v.nextReturnDate) : '—')}</td>
        </tr>`
      )
      .join('');

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Prontuário Clínico - ${escapeHtml(activeProfile.name)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body { font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; margin: 0; padding: 6px; font-size: 11px; }
    h1 { font-size: 20px; margin: 0 0 2px; color: #1e3a8a; }
    h2 { font-size: 13px; margin: 18px 0 6px; color: #1e40af; border-bottom: 1px solid #cbd5e1; padding-bottom: 3px; }
    .meta { font-size: 11px; color: #475569; margin-bottom: 10px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px; }
    .box { border: 1px solid #e2e8f0; background: #f8fafc; border-radius: 6px; padding: 7px 10px; }
    .box-warn { border-color: #fecaca; background: #fef2f2; color: #991b1b; }
    .lbl { font-size: 9.5px; text-transform: uppercase; font-weight: 700; color: #64748b; }
    table { width: 100%; border-collapse: collapse; border: 1px solid #cbd5e1; margin-top: 4px; }
    th { background: #1e40af; color: #fff; padding: 6px 8px; text-align: left; font-size: 10px; }
    td { padding: 6px 8px; border-top: 1px solid #e2e8f0; vertical-align: top; }
    tr:nth-child(even) td { background: #f8fafc; }
    .foot { margin-top: 16px; font-size: 9.5px; color: #64748b; }
  </style>
</head>
<body>
  <h1>Prontuário Clínico — ${escapeHtml(activeProfile.name)}</h1>
  <div class="meta">
    Vínculo: ${escapeHtml(activeProfile.relationship)}
    ${activeAge !== null ? ` · ${activeAge} anos` : ''}
    ${activeProfile.bloodType ? ` · Sangue: ${escapeHtml(activeProfile.bloodType)}` : ''}
    ${activeProfile.cpf ? ` · CPF: ${escapeHtml(activeProfile.cpf)}` : ''}
    ${activeProfile.susCard ? ` · SUS: ${escapeHtml(activeProfile.susCard)}` : ''}
    ${activeProfile.phone ? ` · Tel: ${escapeHtml(activeProfile.phone)}` : ''}
  </div>
  <div class="grid">
    <div class="box ${activeProfile.allergies ? 'box-warn' : ''}">
      <div class="lbl">Alergias</div>
      <div>${escapeHtml(activeProfile.allergies || 'Nenhuma informada')}</div>
    </div>
    <div class="box">
      <div class="lbl">Condições Crônicas</div>
      <div>${escapeHtml(activeProfile.conditions || 'Nenhuma informada')}</div>
    </div>
  </div>
  <div class="box" style="margin-bottom:8px;">
    <div class="lbl">Medicamentos em Uso Contínuo</div>
    <div>${escapeHtml(activeProfile.medications || 'Nenhum informado')}</div>
  </div>
  <h2>Últimos Exames e Comparação</h2>
  ${examRows ? `<table><thead><tr><th>Exame</th><th>Anterior</th><th>Atual</th><th>Parâmetro</th></tr></thead><tbody>${examRows}</tbody></table>` : '<p>Nenhum exame registrado.</p>'}
  <h2>Consultas e Retornos</h2>
  ${visitRows ? `<table><thead><tr><th>Data</th><th>Médico / Especialidade</th><th>Motivo / Notas</th><th>Retorno</th></tr></thead><tbody>${visitRows}</tbody></table>` : '<p>Nenhuma consulta registrada.</p>'}
  <div class="foot">Emitido em ${formatDateBR(new Date().toISOString().slice(0, 10))} · Documento informativo de acompanhamento pessoal.</div>
</body>
</html>`;

    openPrintPreview({
      title: `Prontuário Clínico — ${activeProfile.name}`,
      subtitle: 'Resumo completo A4 · Clique em Imprimir para gerar PDF ou imprimir',
      html,
      orientation: 'portrait',
    });
  };

  const handleDeleteProfile = async (profile: HealthProfile) => {
    const confirmed = await confirmDeleteAction();
    if (!confirmed) return;

    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'health_profiles', profile.id));
      exams
        .filter((e) => e.profileId === profile.id)
        .forEach((e) => batch.delete(doc(db, 'health_exams', e.id)));
      visits
        .filter((v) => v.profileId === profile.id)
        .forEach((v) => batch.delete(doc(db, 'health_visits', v.id)));
      await batch.commit();
      showSuccess('Perfil removido', `${profile.name} e seus registros foram excluídos.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `health_profiles/${profile.id}`);
      showError('Erro ao excluir', 'Não foi possível excluir o perfil.');
    }
  };

  const handleSaveExam = async (data: {
    examKey: string;
    examName: string;
    category: string;
    value: number;
    unit: string;
    examDate: string;
    lab: string;
    doctor: string;
    notes: string;
    rating: ExamRating;
    ratingLabel: string;
    customMin: number | null;
    customMax: number | null;
  }) => {
    if (!user?.uid || !activeProfile) return;
    setIsSavingExam(true);
    try {
      const nowIso = new Date().toISOString();
      const id = editingExam?.id || `he_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const payload: Record<string, any> = {
        userId: user.uid,
        profileId: activeProfile.id,
        examKey: data.examKey.slice(0, 64),
        examName: data.examName.slice(0, 200),
        category: data.category.slice(0, 80),
        value: data.value,
        unit: data.unit.slice(0, 32),
        examDate: data.examDate.slice(0, 32),
        lab: data.lab.slice(0, 200),
        doctor: data.doctor.slice(0, 200),
        notes: data.notes.slice(0, 2000),
        rating: data.rating,
        ratingLabel: data.ratingLabel.slice(0, 64),
        customMin: data.customMin,
        customMax: data.customMax,
        createdAt: editingExam?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      await setDoc(doc(db, 'health_exams', id), payload);
      setIsExamModalOpen(false);
      const groupKey = data.examKey === 'custom' ? `custom:${data.examName.toLowerCase()}` : data.examKey;
      setSelectedChartKey(groupKey);
      showSuccess(
        editingExam ? 'Exame atualizado!' : `Exame salvo — ${data.ratingLabel}`,
        `${data.examName}: ${formatNumber(data.value)} ${data.unit}`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'health_exams');
      showError('Erro ao salvar', 'Não foi possível registrar o exame.');
    } finally {
      setIsSavingExam(false);
    }
  };

  const handleDeleteExam = async (exam: HealthExam) => {
    const confirmed = await confirmDeleteAction();
    if (!confirmed) return;
    try {
      await deleteDoc(doc(db, 'health_exams', exam.id));
      showSuccess('Exame excluído', 'O registro foi removido do histórico.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `health_exams/${exam.id}`);
      showError('Erro ao excluir', 'Não foi possível remover o exame.');
    }
  };

  const handlePrintComparison = () => {
    if (!activeProfile) return;
    const rows = examSeriesList
      .map((s) => {
        const prevText = s.previous ? `${formatNumber(s.previous.value)} ${s.unit} (${formatDateBR(s.previous.examDate)})` : '—';
        const curText = `${formatNumber(s.latest.value)} ${s.unit} (${formatDateBR(s.latest.examDate)})`;
        const diffText =
          s.delta !== undefined
            ? `${s.delta > 0 ? '+' : ''}${formatNumber(s.delta)} ${s.unit}${s.pctChange !== undefined ? ` (${s.pctChange > 0 ? '+' : ''}${s.pctChange}%)` : ''}`
            : '—';
        return `<tr>
          <td><strong>${escapeHtml(s.examName)}</strong><div class="sub">${escapeHtml(s.category)}</div></td>
          <td>${escapeHtml(prevText)}</td>
          <td><strong>${escapeHtml(curText)}</strong></td>
          <td>${escapeHtml(diffText)}</td>
          <td>${escapeHtml(s.latest.ratingLabel || classifyExamResult(s.examKey, s.latest.value, s.latest.customMin, s.latest.customMax).label)}</td>
        </tr>`;
      })
      .join('');

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Comparação de Exames - ${escapeHtml(activeProfile.name)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; margin: 0; padding: 12px; }
    h1 { font-size: 20px; margin: 0 0 4px; color: #1e3a8a; }
    .meta { font-size: 12px; color: #475569; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; border: 1px solid #cbd5e1; }
    th { background: #1e40af; color: #fff; padding: 9px 12px; text-align: left; font-size: 12px; }
    td { padding: 8px 12px; border-top: 1px solid #e2e8f0; font-size: 12px; vertical-align: top; }
    tr:nth-child(even) td { background: #f8fafc; }
    .sub { font-size: 10px; color: #64748b; }
    .foot { margin-top: 16px; font-size: 10px; color: #64748b; }
  </style>
</head>
<body>
  <h1>Comparação de Exames — ${escapeHtml(activeProfile.name)}</h1>
  <div class="meta">Vínculo: ${escapeHtml(activeProfile.relationship)}${activeProfile.bloodType ? ` · Tipo Sanguíneo: ${escapeHtml(activeProfile.bloodType)}` : ''} · Emitido em ${formatDateBR(new Date().toISOString().slice(0, 10))}</div>
  <table>
    <thead>
      <tr>
        <th>Exame</th>
        <th>Anterior</th>
        <th>Atual</th>
        <th>Diferença</th>
        <th>Parâmetro</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="foot">Valores de referência são apenas informativos e não substituem avaliação médica profissional.</div>
</body>
</html>`;

    openPrintPreview({
      title: `Comparação de Exames — ${activeProfile.name}`,
      subtitle: 'Relatório A4 Paisagem · Clique em Imprimir para gerar PDF ou imprimir',
      html,
      orientation: 'landscape',
    });
  };

  const handlePrintHistory = () => {
    if (!activeProfile) return;
    const rows = filteredHistory
      .map(
        (e) => `<tr>
          <td>${escapeHtml(formatDateBR(e.examDate))}</td>
          <td><strong>${escapeHtml(e.examName)}</strong><div class="sub">${escapeHtml(e.category)}</div></td>
          <td><strong>${escapeHtml(formatNumber(e.value))} ${escapeHtml(e.unit)}</strong></td>
          <td>${escapeHtml(e.ratingLabel)}</td>
          <td>${escapeHtml([e.lab, e.doctor].filter(Boolean).join(' · ') || '—')}</td>
        </tr>`
      )
      .join('');

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Histórico de Exames - ${escapeHtml(activeProfile.name)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body { font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; margin: 0; padding: 8px; }
    h1 { font-size: 20px; margin: 0 0 4px; color: #1e3a8a; }
    .meta { font-size: 12px; color: #475569; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; border: 1px solid #cbd5e1; }
    th { background: #1e40af; color: #fff; padding: 8px 10px; text-align: left; font-size: 11px; }
    td { padding: 7px 10px; border-top: 1px solid #e2e8f0; font-size: 11px; }
    tr:nth-child(even) td { background: #f8fafc; }
    .sub { font-size: 9.5px; color: #64748b; }
    .foot { margin-top: 14px; font-size: 10px; color: #64748b; }
  </style>
</head>
<body>
  <h1>Histórico de Exames — ${escapeHtml(activeProfile.name)}</h1>
  <div class="meta">Vínculo: ${escapeHtml(activeProfile.relationship)}${activeProfile.bloodType ? ` · Tipo Sanguíneo: ${escapeHtml(activeProfile.bloodType)}` : ''} · Total: ${filteredHistory.length} registros</div>
  <table>
    <thead>
      <tr>
        <th>Data</th>
        <th>Exame</th>
        <th>Resultado</th>
        <th>Parâmetro</th>
        <th>Laboratório / Médico</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="foot">Parâmetros de referência são apenas informativos e não substituem avaliação médica.</div>
</body>
</html>`;

    openPrintPreview({
      title: `Histórico de Exames — ${activeProfile.name}`,
      subtitle: 'Relatório A4 · Clique em Imprimir para gerar PDF ou imprimir',
      html,
      orientation: 'portrait',
    });
  };

  if (loading) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-slate-400">
        <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
        <p className="text-xs font-medium">Carregando controle de saúde...</p>
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-y-auto overflow-x-hidden px-4 sm:px-6 py-4">
      <div className="max-w-[1440px] mx-auto space-y-4 pb-16">
        {/* Compact Module Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <HeartPulse className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight truncate">
                Controle de Saúde e Exames
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Prontuários individuais, comparação de exames, gráficos e parâmetros automáticos.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {profiles.length > 0 && isListCollapsed && (
              <button
                type="button"
                onClick={() => setIsListCollapsed(false)}
                className="hidden lg:inline-flex h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold items-center gap-1.5 transition-colors cursor-pointer"
                title="Mostrar lista de pessoas"
              >
                <PanelLeftOpen className="w-3.5 h-3.5" />
                <span>Pessoas ({profiles.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingProfile(null);
                setIsProfileModalOpen(true);
              }}
              className="h-9 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Nova Pessoa</span>
            </button>
            {activeProfile && (
              <button
                type="button"
                onClick={() => {
                  setEditingExam(null);
                  setInitialExamKey(activeSeries?.examKey !== 'custom' ? activeSeries?.examKey : 'glicemia_jejum');
                  setIsExamModalOpen(true);
                }}
                className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo Exame</span>
              </button>
            )}
          </div>
        </div>

        {/* Pending Attention & Upcoming Returns Callout Banner */}
        {(attentionDetails.length > 0 || upcomingReturnDetails.length > 0) && (
          <div className="bg-amber-50/90 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-700/50 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-amber-950 dark:text-amber-100 leading-tight">
                    {[
                      attentionDetails.length > 0 ? `${attentionDetails.length} indicador(es) com atenção` : '',
                      upcomingReturnDetails.length > 0 ? `${upcomingReturnDetails.length} retorno(s) em até 30 dias` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                    Clique em um item para abrir diretamente o prontuário correspondente.
                  </p>
                </div>
              </div>
              {attentionDetails.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setProfileStatusFilter((prev) => (prev === 'attention' ? 'all' : 'attention'))
                  }
                  className="h-8 px-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-300/80 dark:border-amber-700/60 text-[11px] font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/30 transition-colors cursor-pointer shrink-0"
                >
                  {profileStatusFilter === 'attention' ? 'Mostrar todas as pessoas' : 'Filtrar pessoas c/ atenção'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {attentionDetails.slice(0, 6).map((item) => (
                <button
                  key={`${item.profileId}-${item.groupKey}`}
                  type="button"
                  onClick={() => {
                    setSelectedProfileId(item.profileId);
                    setSelectedChartKey(item.groupKey);
                    setActiveTab('overview');
                    setMobileView('detail');
                  }}
                  className="text-left bg-white/90 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-900 border border-amber-200/80 dark:border-amber-800/50 rounded-xl px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {item.profileName} · {item.examName}
                    </p>
                    <p className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums mt-0.5 truncate">
                      {formatNumber(item.value)} {item.unit} ({item.ratingLabel}) · {formatDateBR(item.examDate)}
                    </p>
                  </div>
                  <span className="text-[10.5px] font-bold text-blue-600 dark:text-blue-400 shrink-0">
                    Ver
                  </span>
                </button>
              ))}

              {upcomingReturnDetails.slice(0, 3).map((ret) => (
                <button
                  key={ret.visitId}
                  type="button"
                  onClick={() => {
                    setSelectedProfileId(ret.profileId);
                    setActiveTab('visits');
                    setMobileView('detail');
                  }}
                  className="text-left bg-white/90 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-900 border border-blue-200/80 dark:border-blue-800/50 rounded-xl px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      Retorno · {ret.profileName}
                    </p>
                    <p className="text-[10.5px] font-semibold text-blue-700 dark:text-blue-300 tabular-nums mt-0.5 truncate">
                      {formatDateBR(ret.nextReturnDate)} · {ret.doctor}{ret.specialty ? ` (${ret.specialty})` : ''}
                    </p>
                  </div>
                  <span className="text-[10.5px] font-bold text-blue-600 dark:text-blue-400 shrink-0">
                    Consulta
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Empty State if no person registered yet */}
        {profiles.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl py-16 px-6 flex flex-col items-center justify-center text-center">
            <span className="w-14 h-14 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-4">
              <HeartPulse className="w-7 h-7" />
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Cadastre a primeira pessoa para começar
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mt-1.5 leading-relaxed">
              Você pode cadastrar seu próprio perfil e também o de familiares, amigos ou vizinhos para acompanhar glicemia, colesterol, pressão, vitaminas e muito mais.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingProfile(null);
                setIsProfileModalOpen(true);
              }}
              className="mt-5 h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Cadastrar Primeira Pessoa</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row items-start gap-4">
            {/* LEFT MASTER PANEL — Scalable Vertical ListView */}
            <aside
              className={`${
                mobileView === 'detail' ? 'hidden lg:flex' : 'flex'
              } ${
                isListCollapsed ? 'lg:hidden' : 'lg:flex'
              } w-full lg:w-[300px] xl:w-[320px] shrink-0 flex-col bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden lg:sticky lg:top-0 lg:max-h-[calc(100vh-140px)]`}
            >
              {/* ListView Header */}
              <div className="px-3.5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Users className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0 leading-tight">
                    <h2 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      Lista de Pessoas
                    </h2>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      {profiles.length} {profiles.length === 1 ? 'cadastro' : 'cadastros'}
                      {totalAttentionProfiles > 0 ? ` · ${totalAttentionProfiles} c/ atenção` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProfile(null);
                      setIsProfileModalOpen(true);
                    }}
                    className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 text-blue-600 dark:text-blue-400 flex items-center justify-center transition-colors cursor-pointer"
                    title="Adicionar pessoa"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsListCollapsed(true)}
                    className="hidden lg:flex w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 items-center justify-center transition-colors cursor-pointer"
                    title="Recolher lista"
                  >
                    <PanelLeftClose className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Search & Filter Controls */}
              <div className="p-2.5 space-y-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={profileSearch}
                    onChange={(e) => setProfileSearch(e.target.value)}
                    placeholder="Buscar nome, vínculo ou sangue..."
                    className="w-full h-8 pl-8 pr-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={profileRelFilter}
                    onChange={(e) => setProfileRelFilter(e.target.value)}
                    className="h-7 px-2 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 outline-none cursor-pointer"
                    title="Filtrar por vínculo"
                  >
                    <option value="all">Todos vínculos</option>
                    {relationshipOptions.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                  <select
                    value={profileStatusFilter}
                    onChange={(e) => setProfileStatusFilter(e.target.value as any)}
                    className="h-7 px-2 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 outline-none cursor-pointer"
                    title="Filtrar por status"
                  >
                    <option value="all">Todos status</option>
                    <option value="attention">Com atenção</option>
                    <option value="ok">Tudo normal</option>
                    <option value="empty">Sem exames</option>
                  </select>
                </div>
              </div>

              {/* Vertical ListView Rows */}
              <div className="flex-1 overflow-y-auto max-h-[60vh] lg:max-h-[calc(100vh-310px)] divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredProfiles.length === 0 ? (
                  <div className="py-10 px-4 text-center space-y-1.5">
                    <SlidersHorizontal className="w-5 h-5 text-slate-300 dark:text-slate-600 mx-auto" />
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Nenhuma pessoa encontrada
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Ajuste a busca ou os filtros acima.
                    </p>
                  </div>
                ) : (
                  filteredProfiles.map((p) => {
                    const isActive = p.id === selectedProfileId;
                    const st = profileStatsMap[p.id];
                    const count = st?.count || 0;
                    const hasAttention = (st?.attentionTypes || 0) > 0;
                    const initial = (p.name || '?').trim().charAt(0).toUpperCase();
                    const dotClass =
                      count === 0
                        ? 'bg-slate-300 dark:bg-slate-600'
                        : hasAttention
                          ? 'bg-amber-500'
                          : 'bg-emerald-500';
                    const statusTitle =
                      count === 0
                        ? 'Sem exames ainda'
                        : hasAttention
                          ? `${st.attentionTypes} indicador(es) com atenção`
                          : 'Todos os últimos exames bons/ótimos';

                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedProfileId(p.id);
                          setMobileView('detail');
                        }}
                        className={`w-full text-left px-3 py-2.5 flex items-center gap-2.5 transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-blue-50/90 dark:bg-blue-500/15 border-l-[3px] border-l-blue-600 dark:border-l-blue-400'
                            : 'border-l-[3px] border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="relative shrink-0">
                          <span
                            className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                              isActive
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {initial}
                          </span>
                          <span
                            title={statusTitle}
                            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${dotClass}`}
                          />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1.5">
                            <p
                              className={`text-xs font-bold truncate ${
                                isActive
                                  ? 'text-blue-700 dark:text-blue-300'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {p.name}
                            </p>
                            <span className="text-[10px] font-semibold tabular-nums text-slate-400 shrink-0">
                              {count}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1.5 mt-0.5">
                            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                              {p.relationship}
                              {p.bloodType ? ` · ${p.bloodType}` : ''}
                            </p>
                            {st?.lastDate ? (
                              <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                                {formatDateShort(st.lastDate)}
                              </span>
                            ) : (
                              <span className="text-[9.5px] text-slate-400/80 shrink-0">Novo</span>
                            )}
                          </div>
                        </div>

                        <ChevronRight
                          className={`w-3.5 h-3.5 shrink-0 lg:hidden ${
                            isActive ? 'text-blue-500' : 'text-slate-300'
                          }`}
                        />
                      </button>
                    );
                  })
                )}
              </div>

              {/* Footer Counter + Legend */}
              <div className="px-3 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                <span className="tabular-nums font-medium">
                  {filteredProfiles.length} de {profiles.length}
                </span>
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1" title="Normal">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    OK
                  </span>
                  <span className="inline-flex items-center gap-1" title="Atenção">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    Atenção
                  </span>
                </div>
              </div>
            </aside>

            {/* RIGHT DETAIL PANEL — Selected Person's Clinical Record */}
            {activeProfile && (
              <main
                className={`${
                  mobileView === 'list' ? 'hidden lg:block' : 'block'
                } flex-1 min-w-0 w-full space-y-4`}
              >
                {/* Patient Summary Bar (Prontuário Header) */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => setMobileView('list')}
                        className="lg:hidden mt-1 w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0 cursor-pointer"
                        title="Voltar à lista"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                      <span className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center text-base font-bold shrink-0">
                        {(activeProfile.name || '?').trim().charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight truncate">
                            {activeProfile.name}
                          </h2>
                          <span className="px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-700 dark:text-blue-300 text-[10.5px] font-bold">
                            {activeProfile.relationship}
                          </span>
                          {activeProfile.bloodType && (
                            <span className="px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[10.5px] font-bold">
                              Sangue {activeProfile.bloodType}
                            </span>
                          )}
                        </div>
                        <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-1">
                          {activeAge !== null ? `${activeAge} anos` : ''}
                          {activeAge !== null && activeProfile.birthDate ? ` (${formatDateBR(activeProfile.birthDate)})` : ''}
                          {activeAge !== null ? ' · ' : ''}
                          {stats.totalExams} {stats.totalExams === 1 ? 'exame' : 'exames'}
                          {profileVisits.length > 0 ? ` · ${profileVisits.length} ${profileVisits.length === 1 ? 'consulta' : 'consultas'}` : ''}
                          {activeProfile.cpf ? ` · CPF: ${activeProfile.cpf}` : ''}
                          {activeProfile.susCard ? ` · SUS: ${activeProfile.susCard}` : ''}
                        </p>
                        {(activeProfile.allergies || activeProfile.conditions || activeProfile.medications || nextUpcomingReturn || activeProfile.notes) && (
                          <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            {activeProfile.allergies && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/12 border border-rose-200/80 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-[10.5px] font-bold">
                                <ShieldAlert className="w-3 h-3" />
                                Alergia: {activeProfile.allergies}
                              </span>
                            )}
                            {activeProfile.conditions && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/12 border border-amber-200/80 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10.5px] font-bold">
                                {activeProfile.conditions}
                              </span>
                            )}
                            {activeProfile.medications && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/12 border border-cyan-200/80 dark:border-cyan-500/30 text-cyan-700 dark:text-cyan-300 text-[10.5px] font-semibold">
                                <Pill className="w-3 h-3" />
                                {activeProfile.medications}
                              </span>
                            )}
                            {nextUpcomingReturn && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/12 border border-blue-200/80 dark:border-blue-500/30 text-blue-700 dark:text-blue-300 text-[10.5px] font-bold">
                                <CalendarIcon className="w-3 h-3" />
                                Retorno: {formatDateBR(nextUpcomingReturn.date)}
                              </span>
                            )}
                            {activeProfile.notes && (
                              <span className="text-[10.5px] text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-md px-2 py-0.5">
                                {activeProfile.notes}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handlePrintClinicalChart}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        title="Imprimir prontuário completo"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Prontuário</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProfile(activeProfile);
                          setIsProfileModalOpen(true);
                        }}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        title="Editar pessoa"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProfile(activeProfile)}
                        className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-slate-400 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                        title="Excluir pessoa"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Underline Navigation Tabs */}
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto scrollbar-hide">
                  <div className="flex items-center gap-1">
                    {[
                      { id: 'overview' as const, label: 'Resumo e Gráficos', icon: BarChart3 },
                      { id: 'compare' as const, label: 'Comparação de Exames', icon: GitCompare },
                      { id: 'history' as const, label: 'Histórico Completo', icon: History },
                      { id: 'visits' as const, label: `Consultas (${profileVisits.length})`, icon: Stethoscope },
                    ].map((tab) => {
                      const isActive = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActiveTab(tab.id)}
                          className={`relative flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                            isActive
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          <tab.icon className="w-3.5 h-3.5" />
                          <span>{tab.label}</span>
                          {isActive && (
                            <motion.div
                              layoutId="saude-tab-active"
                              className="absolute left-0 right-0 bottom-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-t-full"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

            {activeTab === 'visits' ? (
              <div className="space-y-3">
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2.5 shadow-xs">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                      Consultas Médicas e Retornos
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Registre atendimentos, receitas e acompanhe a data do próximo retorno.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingVisit(null);
                      setIsVisitModalOpen(true);
                    }}
                    className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nova Consulta</span>
                  </button>
                </div>

                {profileVisits.length === 0 ? (
                  <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl py-12 px-6 text-center">
                    <Stethoscope className="w-8 h-8 text-blue-500/70 mx-auto mb-2.5" />
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      Nenhuma consulta registrada
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Adicione consultas passadas ou agendadas para manter o prontuário completo.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {profileVisits.map((v) => {
                      const statusStyle =
                        v.status === 'Agendada'
                          ? 'bg-blue-500/12 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-500/30'
                          : v.status === 'Cancelada'
                            ? 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                            : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30';
                      return (
                        <div
                          key={v.id}
                          className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-2"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold text-slate-900 dark:text-white">
                                  {v.doctor}
                                </span>
                                {v.specialty && (
                                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                    · {v.specialty}
                                  </span>
                                )}
                                <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${statusStyle}`}>
                                  {v.status}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {formatDateBR(v.visitDate)}
                                {v.clinic ? ` · ${v.clinic}` : ''}
                                {v.nextReturnDate ? ` · Retorno em ${formatDateBR(v.nextReturnDate)}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingVisit(v);
                                  setIsVisitModalOpen(true);
                                }}
                                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors cursor-pointer"
                                title="Editar consulta"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteVisit(v)}
                                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                                title="Excluir consulta"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          {v.reason && (
                            <p className="text-xs text-slate-700 dark:text-slate-200">
                              <strong>Motivo:</strong> {v.reason}
                            </p>
                          )}
                          {v.prescription && (
                            <p className="text-xs text-cyan-800 dark:text-cyan-200 bg-cyan-500/10 rounded-xl px-3 py-2">
                              <strong>Receita / Conduta:</strong> {v.prescription}
                            </p>
                          )}
                          {v.notes && (
                            <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                              {v.notes}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : profileExams.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl py-14 px-6 flex flex-col items-center justify-center text-center">
                <span className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-3">
                  <Activity className="w-6 h-6" />
                </span>
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Nenhum exame registrado para {activeProfile.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
                  Registre o primeiro exame (como Glicemia, Colesterol ou Pressão) para liberar os gráficos, a comparação e a classificação automática.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEditingExam(null);
                    setInitialExamKey('glicemia_jejum');
                    setIsExamModalOpen(true);
                  }}
                  className="mt-4 h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Registrar Primeiro Exame</span>
                </button>
              </div>
            ) : (
              <AnimatePresence mode="wait">
                {activeTab === 'overview' && (
                  <motion.div
                    key="overview"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="space-y-4"
                  >
                    {/* KPI Strip */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xs">
                        <span className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                          <Activity className="w-4.5 h-4.5" />
                        </span>
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Exames Salvos</p>
                          <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-tight">{stats.totalExams}</p>
                        </div>
                      </div>
                      <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xs">
                        <span className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                          <CheckCircle2 className="w-4.5 h-4.5" />
                        </span>
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Ótimos / Bons</p>
                          <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-tight">{stats.good}</p>
                        </div>
                      </div>
                      <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xs">
                        <span className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                          <AlertTriangle className="w-4.5 h-4.5" />
                        </span>
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Atenção / Alterados</p>
                          <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-tight">{stats.attention}</p>
                        </div>
                      </div>
                      <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xs">
                        <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                          <CalendarIcon className="w-4.5 h-4.5" />
                        </span>
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Último Registro</p>
                          <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums leading-tight">
                            {formatDateBR(stats.lastDate)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Chart & Comparison Card */}
                    {activeSeries && (
                      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[10.5px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                              Evolução e Comparação
                            </p>
                            <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight truncate">
                              {activeSeries.examName}
                            </h2>
                            {activeSeriesRef?.referenceText && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {activeSeriesRef.referenceText}
                              </p>
                            )}
                          </div>

                          <select
                            value={activeSeries.groupKey}
                            onChange={(e) => setSelectedChartKey(e.target.value)}
                            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                          >
                            {examSeriesList.map((s) => (
                              <option key={s.groupKey} value={s.groupKey}>
                                {s.examName} ({s.records.length})
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Anterior vs Atual Highlight Cards */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 p-3">
                            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                              Exame Anterior
                            </span>
                            {activeSeries.previous ? (
                              <>
                                <p className="text-lg font-bold text-slate-800 dark:text-slate-100 tabular-nums mt-0.5">
                                  {formatNumber(activeSeries.previous.value)}{' '}
                                  <span className="text-xs font-medium text-slate-500">{activeSeries.unit}</span>
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {formatDateBR(activeSeries.previous.examDate)} · {activeSeries.previous.ratingLabel}
                                </p>
                              </>
                            ) : (
                              <p className="text-xs text-slate-400 italic mt-2">
                                Registre mais um exame para comparar
                              </p>
                            )}
                          </div>

                          <div className="rounded-xl bg-blue-50/70 dark:bg-blue-500/10 border border-blue-200/70 dark:border-blue-500/30 p-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                                Último Exame
                              </span>
                              <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${RATING_STYLES[activeSeries.latest.rating].badgeClass}`}>
                                {activeSeries.latest.ratingLabel}
                              </span>
                            </div>
                            <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                              {formatNumber(activeSeries.latest.value)}{' '}
                              <span className="text-xs font-medium text-slate-500">{activeSeries.unit}</span>
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {formatDateBR(activeSeries.latest.examDate)}
                            </p>
                          </div>

                          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 p-3">
                            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                              Variação
                            </span>
                            {activeSeries.delta !== undefined ? (
                              <>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  {activeSeries.delta > 0 ? (
                                    <TrendingUp className={`w-4 h-4 ${activeSeries.trendLabel === 'melhorou' ? 'text-emerald-500' : activeSeries.trendLabel === 'piorou' ? 'text-rose-500' : 'text-slate-400'}`} />
                                  ) : activeSeries.delta < 0 ? (
                                    <TrendingDown className={`w-4 h-4 ${activeSeries.trendLabel === 'melhorou' ? 'text-emerald-500' : activeSeries.trendLabel === 'piorou' ? 'text-rose-500' : 'text-slate-400'}`} />
                                  ) : (
                                    <Minus className="w-4 h-4 text-slate-400" />
                                  )}
                                  <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                                    {activeSeries.delta > 0 ? '+' : ''}
                                    {formatNumber(activeSeries.delta)}{' '}
                                    <span className="text-xs font-medium text-slate-500">{activeSeries.unit}</span>
                                  </p>
                                </div>
                                <p className={`text-[11px] font-semibold ${
                                  activeSeries.trendLabel === 'melhorou'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : activeSeries.trendLabel === 'piorou'
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-slate-500'
                                }`}>
                                  {activeSeries.pctChange !== undefined ? `${activeSeries.pctChange > 0 ? '+' : ''}${activeSeries.pctChange}% · ` : ''}
                                  {activeSeries.trendLabel === 'melhorou'
                                    ? 'Tendência positiva'
                                    : activeSeries.trendLabel === 'piorou'
                                      ? 'Atenção à elevação/queda'
                                      : 'Estável'}
                                </p>
                              </>
                            ) : (
                              <p className="text-xs text-slate-400 italic mt-2">
                                Aguardando 2º exame
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Recharts Line/Area Graph */}
                        <div className="h-64 w-full pt-2">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                              <defs>
                                <linearGradient id="healthChartFill" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#2563eb" stopOpacity={0.25} />
                                  <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                                </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid-color)" />
                              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} domain={['auto', 'auto']} />
                              <Tooltip
                                contentStyle={{
                                  borderRadius: 12,
                                  border: '1px solid #cbd5e1',
                                  fontSize: 12,
                                }}
                                formatter={(value: any) => [`${formatNumber(Number(value))} ${activeSeries.unit}`, activeSeries.examName]}
                                labelFormatter={(_, payload) => payload?.[0]?.payload?.fullDate || ''}
                              />
                              {typeof activeSeriesRef?.max === 'number' && (
                                <ReferenceLine
                                  y={activeSeriesRef.max}
                                  stroke="#f43f5e"
                                  strokeDasharray="4 4"
                                  label={{ value: `Máx ${activeSeriesRef.max}`, position: 'insideTopRight', fill: '#f43f5e', fontSize: 10 }}
                                />
                              )}
                              {typeof activeSeriesRef?.min === 'number' && (
                                <ReferenceLine
                                  y={activeSeriesRef.min}
                                  stroke="#10b981"
                                  strokeDasharray="4 4"
                                  label={{ value: `Mín ${activeSeriesRef.min}`, position: 'insideBottomRight', fill: '#10b981', fontSize: 10 }}
                                />
                              )}
                              <Area
                                type="monotone"
                                dataKey="value"
                                stroke="#2563eb"
                                strokeWidth={2.5}
                                fill="url(#healthChartFill)"
                                dot={{ r: 4, fill: '#2563eb', stroke: '#fff', strokeWidth: 2 }}
                                activeDot={{ r: 6 }}
                              />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    )}

                    {/* Snapshot Grid of All Tracked Exam Types */}
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5 px-1">
                        Todos os Indicadores de {activeProfile.name}
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {examSeriesList.map((s) => {
                          const isSelected = s.groupKey === activeSeries?.groupKey;
                          const style = RATING_STYLES[s.latest.rating];
                          return (
                            <button
                              key={s.groupKey}
                              type="button"
                              onClick={() => setSelectedChartKey(s.groupKey)}
                              className={`text-left rounded-2xl p-3.5 border transition-all cursor-pointer bg-white dark:bg-slate-900 ${
                                isSelected
                                  ? 'border-blue-500 ring-2 ring-blue-500/15 shadow-sm'
                                  : 'border-slate-200/80 dark:border-slate-800 hover:border-blue-300'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{s.examName}</p>
                                  <p className="text-[10px] text-slate-400 mt-0.5">{s.category}</p>
                                </div>
                                <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${style.badgeClass}`}>
                                  {s.latest.ratingLabel}
                                </span>
                              </div>
                              <div className="flex items-end justify-between gap-2 mt-3">
                                <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-none">
                                  {formatNumber(s.latest.value)}{' '}
                                  <span className="text-[11px] font-medium text-slate-500">{s.unit}</span>
                                </p>
                                {s.delta !== undefined ? (
                                  <span className={`text-[10.5px] font-bold tabular-nums ${
                                    s.trendLabel === 'melhorou'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : s.trendLabel === 'piorou'
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : 'text-slate-400'
                                  }`}>
                                    {s.delta > 0 ? '+' : ''}
                                    {formatNumber(s.delta)} vs ant.
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-slate-400">{formatDateShort(s.latest.examDate)}</span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'compare' && (
                  <motion.div
                    key="compare"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="space-y-3"
                  >
                    <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-xs">
                      <div className="flex items-center gap-1.5">
                        {[
                          { id: 'all' as const, label: 'Todos' },
                          { id: 'attention' as const, label: 'Atenção / Alterados' },
                          { id: 'good' as const, label: 'Ótimos / Bons' },
                        ].map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setRatingFilter(f.id)}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                              ratingFilter === f.id
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={handlePrintComparison}
                        className="h-9 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Imprimir Comparação</span>
                      </button>
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse min-w-[720px]">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700">
                              <th className="py-2.5 px-4 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Exame</th>
                              <th className="py-2.5 px-3 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Anterior</th>
                              <th className="py-2.5 px-3 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Atual</th>
                              <th className="py-2.5 px-3 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Diferença</th>
                              <th className="py-2.5 px-4 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Parâmetro</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {filteredComparison.map((s) => (
                              <tr key={s.groupKey} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                                <td className="py-3 px-4">
                                  <p className="text-xs font-bold text-slate-900 dark:text-white">{s.examName}</p>
                                  <p className="text-[10.5px] text-slate-400">{s.category}</p>
                                </td>
                                <td className="py-3 px-3">
                                  {s.previous ? (
                                    <div>
                                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                                        {formatNumber(s.previous.value)} {s.unit}
                                      </p>
                                      <p className="text-[10px] text-slate-400">{formatDateBR(s.previous.examDate)}</p>
                                    </div>
                                  ) : (
                                    <span className="text-xs text-slate-400">—</span>
                                  )}
                                </td>
                                <td className="py-3 px-3">
                                  <p className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                                    {formatNumber(s.latest.value)} {s.unit}
                                  </p>
                                  <p className="text-[10px] text-slate-400">{formatDateBR(s.latest.examDate)}</p>
                                </td>
                                <td className="py-3 px-3">
                                  {s.delta !== undefined ? (
                                    <div className="inline-flex items-center gap-1.5">
                                      <span className={`text-xs font-bold tabular-nums ${
                                        s.trendLabel === 'melhorou'
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : s.trendLabel === 'piorou'
                                            ? 'text-rose-600 dark:text-rose-400'
                                            : 'text-slate-500'
                                      }`}>
                                        {s.delta > 0 ? '+' : ''}
                                        {formatNumber(s.delta)} {s.unit}
                                      </span>
                                      {s.pctChange !== undefined && (
                                        <span className="text-[10px] text-slate-400 tabular-nums">
                                          ({s.pctChange > 0 ? '+' : ''}{s.pctChange}%)
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-xs text-slate-400">1º registro</span>
                                  )}
                                </td>
                                <td className="py-3 px-4">
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${RATING_STYLES[s.latest.rating].badgeClass}`}>
                                    {s.latest.ratingLabel}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'history' && (
                  <motion.div
                    key="history"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="space-y-3"
                  >
                    <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3 flex flex-wrap items-center gap-2.5 shadow-xs">
                      <div className="relative flex-1 min-w-[180px]">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                        <input
                          type="text"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder="Buscar exame, laboratório ou médico..."
                          className="w-full h-9 pl-8 pr-3 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                      <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="h-9 px-3 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
                      >
                        <option value="all">Todas categorias</option>
                        {categoriesInProfile.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handlePrintHistory}
                        className="h-9 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Imprimir</span>
                      </button>
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse min-w-[700px]">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700">
                              <th className="py-2.5 px-4 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Data</th>
                              <th className="py-2.5 px-3 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Exame</th>
                              <th className="py-2.5 px-3 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Resultado</th>
                              <th className="py-2.5 px-3 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Parâmetro</th>
                              <th className="py-2.5 px-3 text-left text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Local / Médico</th>
                              <th className="py-2.5 px-4 text-right text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Ações</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {filteredHistory.map((item) => (
                              <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                                <td className="py-3 px-4 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                                  {formatDateBR(item.examDate)}
                                </td>
                                <td className="py-3 px-3">
                                  <p className="text-xs font-bold text-slate-900 dark:text-white">{item.examName}</p>
                                  <p className="text-[10.5px] text-slate-400">{item.category}</p>
                                </td>
                                <td className="py-3 px-3 text-xs font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                                  {formatNumber(item.value)} {item.unit}
                                </td>
                                <td className="py-3 px-3">
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10.5px] font-bold whitespace-nowrap ${RATING_STYLES[item.rating].badgeClass}`}>
                                    {item.ratingLabel}
                                  </span>
                                </td>
                                <td className="py-3 px-3 text-[11px] text-slate-500 dark:text-slate-400">
                                  {[item.lab, item.doctor].filter(Boolean).join(' · ') || '—'}
                                </td>
                                <td className="py-3 px-4">
                                  <div className="flex items-center justify-end gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingExam(item);
                                        setIsExamModalOpen(true);
                                      }}
                                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors cursor-pointer"
                                      title="Editar"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteExam(item)}
                                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                                      title="Excluir"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            )}
              </main>
            )}
          </div>
        )}
      </div>

      <ProfileModal
        open={isProfileModalOpen}
        editing={editingProfile}
        isSaving={isSavingProfile}
        onClose={() => setIsProfileModalOpen(false)}
        onSave={handleSaveProfile}
      />

      <ExamModal
        open={isExamModalOpen}
        editing={editingExam}
        profileName={activeProfile?.name || ''}
        initialExamKey={initialExamKey}
        isSaving={isSavingExam}
        onClose={() => setIsExamModalOpen(false)}
        onSave={handleSaveExam}
      />

      <VisitModal
        open={isVisitModalOpen}
        editing={editingVisit}
        profileName={activeProfile?.name || ''}
        isSaving={isSavingVisit}
        onClose={() => {
          setIsVisitModalOpen(false);
          setEditingVisit(null);
        }}
        onSave={handleSaveVisit}
      />
    </div>
  );
}
