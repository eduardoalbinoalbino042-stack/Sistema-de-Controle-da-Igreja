import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Wallet,
  UserPlus,
  Calendar,
  Activity,
  ChevronRight,
  Database,
  User,
  Loader2,
  Gift,
  AlertTriangle,
  Sun,
  CloudRain,
  Clock,
  HeartPulse,
  Briefcase,
  TrendingDown,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { subscribeToRecentActivity, ActivityLog } from '../../lib/activityService';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';
import { db } from '../../lib/firebase';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../../lib/firestoreUtils';

interface DashboardProps {
  onNavigate?: (module: string, data?: any) => void;
}

const MONTHS_SHORT = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const MONTHS_FULL = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

export default function Dashboard({ onNavigate }: DashboardProps) {
  const { user } = useAuth();
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number | 'ALL'>('ALL');
  const [transactions, setTransactions] = useState<any[]>([]);
  const [membersCount, setMembersCount] = useState(0);
  const [eventsList, setEventsList] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [healthExams, setHealthExams] = useState<any[]>([]);
  const [healthVisits, setHealthVisits] = useState<any[]>([]);
  const [visitors, setVisitors] = useState<any[]>([]);
  const [secDocs, setSecDocs] = useState<any[]>([]);
  const [weather, setWeather] = useState<any>(null);
  const [weatherError, setWeatherError] = useState(false);
  const [weatherRetryKey, setWeatherRetryKey] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const unsubActivity = subscribeToRecentActivity(user.uid, (data) => {
      setActivities(data);
    });

    const qTrans = query(
      collection(db, 'church_transactions'),
      where('userId', '==', user.uid),
      orderBy('date', 'desc')
    );
    const unsubTrans = onSnapshot(
      qTrans,
      (snapshot) => {
        setTransactions(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'church_transactions');
      }
    );

    const qMembers = query(collection(db, 'members'), where('userId', '==', user.uid));
    const unsubMembers = onSnapshot(
      qMembers,
      (snapshot) => {
        const data = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setMembers(data);
        setMembersCount(snapshot.size);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'members');
      }
    );

    const qInvoices = query(collection(db, 'invoices'), where('userId', '==', user.uid));
    const unsubInvoices = onSnapshot(
      qInvoices,
      (snapshot) => {
        setInvoices(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'invoices');
      }
    );

    const qEvents = query(collection(db, 'events'), where('userId', '==', user.uid));
    const unsubEvents = onSnapshot(
      qEvents,
      (snapshot) => {
        setEventsList(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'events');
      }
    );

    const unsubHealthExams = onSnapshot(
      query(collection(db, 'health_exams'), where('userId', '==', user.uid)),
      (snapshot) => setHealthExams(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const unsubHealthVisits = onSnapshot(
      query(collection(db, 'health_visits'), where('userId', '==', user.uid)),
      (snapshot) => setHealthVisits(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );

    const unsubVisitors = onSnapshot(
      query(collection(db, 'visitors'), where('userId', '==', user.uid)),
      (snapshot) => setVisitors(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const unsubSecDocs = onSnapshot(
      query(collection(db, 'secretary_documents'), where('userId', '==', user.uid)),
      (snapshot) => setSecDocs(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );

    return () => {
      unsubActivity();
      unsubTrans();
      unsubMembers();
      unsubInvoices();
      unsubEvents();
      unsubHealthExams();
      unsubHealthVisits();
      unsubVisitors();
      unsubSecDocs();
    };
  }, [user]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);

    const fetchWeather = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (active) setWeatherError(true);
        window.clearTimeout(timeoutId);
        return;
      }

      if (active) setWeatherError(false);

      try {
        const res = await fetch(
          'https://api.open-meteo.com/v1/forecast?latitude=-22.6139&longitude=-50.6384&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=America%2FSao_Paulo',
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) throw new Error('Invalid weather response');

        const data = await res.json();
        const max = data?.daily?.temperature_2m_max?.[0];
        const min = data?.daily?.temperature_2m_min?.[0];
        const rainProb = data?.daily?.precipitation_probability_max?.[0];
        if (active && typeof max === 'number' && typeof min === 'number' && typeof rainProb === 'number') {
          setWeather({ max, min, rainProb });
          setWeatherError(false);
        } else if (active) {
          setWeatherError(true);
        }
      } catch {
        if (active) setWeatherError(true);
      } finally {
        window.clearTimeout(timeoutId);
      }
    };

    fetchWeather();

    const handleOnline = () => setWeatherRetryKey((prev) => prev + 1);
    window.addEventListener('online', handleOnline);

    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timeoutId);
      window.removeEventListener('online', handleOnline);
    };
  }, [weatherRetryKey]);

  const todayData = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const todayMonthDay = todayStr.substring(5);

    const todayEvents = eventsList.filter((e) => {
      const dateStr = e.start || e.date;
      return dateStr && dateStr.startsWith(todayStr);
    });

    const todayBirthdays = members.filter((m) => {
      if (!m.dataNascimento) return false;
      return m.dataNascimento.endsWith(todayMonthDay);
    });

    const overdueInvoices = invoices.filter((i) => i.status !== 'Paga' && i.dueDate && i.dueDate < todayStr);
    const todayInvoices = invoices.filter((i) => i.status !== 'Paga' && i.dueDate && i.dueDate === todayStr);

    const latestExamMap = new Map<string, any>();
    healthExams.forEach((e) => {
      const k = `${e.profileId}:${e.examKey === 'custom' ? e.examName : e.examKey}`;
      const existing = latestExamMap.get(k);
      if (!existing || (e.examDate || '').localeCompare(existing.examDate || '') > 0) {
        latestExamMap.set(k, e);
      }
    });
    let attentionExamsCount = 0;
    latestExamMap.forEach((e) => {
      if (e.rating !== 'otimo' && e.rating !== 'bom') attentionExamsCount++;
    });

    const in30Days = new Date(now.getTime() + 30 * 86400000).toISOString().split('T')[0];
    const upcomingReturns = healthVisits.filter(
      (v) => v.status !== 'Cancelada' && v.nextReturnDate && v.nextReturnDate >= todayStr && v.nextReturnDate <= in30Days
    );

    const pendingVisitors = visitors.filter((v) => v.status === 'Primeira Visita' || v.status === 'Em Contato');
    const expiringDocs = secDocs.filter(
      (d) =>
        d.status !== 'Arquivado' &&
        (d.status === 'Vencido' || Boolean(d.expirationDate && d.expirationDate <= in30Days))
    );

    return {
      events: todayEvents,
      birthdays: todayBirthdays,
      overdue: overdueInvoices,
      todayBills: todayInvoices,
      attentionExamsCount,
      upcomingReturnsCount: upcomingReturns.length,
      pendingVisitorsCount: pendingVisitors.length,
      expiringDocsCount: expiringDocs.length,
    };
  }, [eventsList, members, invoices, healthExams, healthVisits, visitors, secDocs]);

  const years = [new Date().getFullYear() - 1, new Date().getFullYear(), new Date().getFullYear() + 1];

  const { stats, netBalance } = useMemo(() => {
    const filtered = transactions.filter((t) => {
      const [y, m] = (t.date || '').split('-');
      const yearMatch = y === selectedYear.toString();
      const monthMatch = selectedMonth === 'ALL' || parseInt(m, 10) === selectedMonth + 1;
      return yearMatch && monthMatch;
    });

    const filteredEventsCount = eventsList.filter((e) => {
      const dateStr = e.start || e.date;
      if (!dateStr) return false;
      const datePart = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr.split(' ')[0];
      const [y, m] = datePart.split('-');
      const yearMatch = y === selectedYear.toString();
      const monthMatch = selectedMonth === 'ALL' || parseInt(m, 10) === selectedMonth + 1;
      return yearMatch && monthMatch;
    }).length;

    const entries = filtered.filter((t) => t.type === 'entrada').reduce((acc, t) => acc + (t.value || 0), 0);
    const exits = filtered.filter((t) => t.type === 'saida').reduce((acc, t) => acc + (t.value || 0), 0);

    return {
      netBalance: entries - exits,
      stats: [
        {
          id: 'caixa',
          label: 'Entradas Totais',
          value: `R$ ${entries.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
          meta: selectedMonth === 'ALL' ? `Ano ${selectedYear}` : MONTHS_FULL[selectedMonth],
          icon: Wallet,
          color: 'text-emerald-600 dark:text-emerald-400',
          bg: 'bg-emerald-500/10',
          metaColor: 'text-emerald-600 dark:text-emerald-400',
        },
        {
          id: 'caixa',
          label: 'Saídas Totais',
          value: `R$ ${exits.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
          meta: 'Despesas',
          icon: TrendingDown,
          color: 'text-rose-600 dark:text-rose-400',
          bg: 'bg-rose-500/10',
          metaColor: 'text-rose-600 dark:text-rose-400',
        },
        {
          id: 'cadastro',
          label: 'Membros Ativos',
          value: membersCount.toString(),
          meta: 'Cadastrados',
          icon: UserPlus,
          color: 'text-cyan-600 dark:text-cyan-400',
          bg: 'bg-cyan-500/10',
          metaColor: 'text-slate-500 dark:text-slate-400',
        },
        {
          id: 'agenda',
          label: 'Agendamentos',
          value: filteredEventsCount.toString(),
          meta: 'No período',
          icon: Calendar,
          color: 'text-amber-600 dark:text-amber-400',
          bg: 'bg-amber-500/10',
          metaColor: 'text-slate-500 dark:text-slate-400',
        },
        {
          id: 'configuracoes',
          label: 'Banco de Dados',
          value: '0.2%',
          meta: '2.14 MB / 1 GB',
          icon: Database,
          color: 'text-indigo-600 dark:text-indigo-400',
          bg: 'bg-indigo-500/10',
          metaColor: 'text-emerald-600 dark:text-emerald-400',
        },
      ],
    };
  }, [transactions, eventsList, selectedYear, selectedMonth, membersCount]);

  const chartData = useMemo(() => {
    if (selectedMonth === 'ALL') {
      const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
      const data = monthNames.map((name) => ({ name, value1: 0, value2: 0 }));

      transactions.forEach((t) => {
        const [y, m] = (t.date || '').split('-');
        if (y === selectedYear.toString()) {
          const mIdx = parseInt(m, 10) - 1;
          if (data[mIdx]) {
            if (t.type === 'entrada') data[mIdx].value1 += t.value || 0;
            if (t.type === 'saida') data[mIdx].value2 += t.value || 0;
          }
        }
      });
      return data;
    } else {
      const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
      const data = Array.from({ length: daysInMonth }, (_, i) => ({
        name: (i + 1).toString().padStart(2, '0'),
        value1: 0,
        value2: 0,
      }));

      transactions.forEach((t) => {
        const [y, m, d] = (t.date || '').split('-');
        const targetMonth = (selectedMonth + 1).toString().padStart(2, '0');
        if (y === selectedYear.toString() && m === targetMonth) {
          const dIdx = parseInt(d, 10) - 1;
          if (data[dIdx]) {
            if (t.type === 'entrada') data[dIdx].value1 += t.value || 0;
            if (t.type === 'saida') data[dIdx].value2 += t.value || 0;
          }
        }
      });
      return data;
    }
  }, [transactions, selectedYear, selectedMonth]);

  const secAlertsCount = todayData.pendingVisitorsCount + todayData.expiringDocsCount;

  return (
    <div className="h-full overflow-y-auto scrollbar-hide px-3 sm:px-[15px] pb-3 pt-0 bg-slate-50 dark:bg-[#0b1120]">
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/60 dark:border-slate-800/60 shadow-[0_4px_24px_-8px_rgba(0,0,0,0.04)] p-3.5 sm:p-4 lg:p-5 space-y-3 min-h-full flex flex-col justify-between">
        {/* Top Area: Compact Filter Bar + Compact KPI Strip */}
        <div className="space-y-3">
          {/* Date Filters */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2 bg-slate-50/70 dark:bg-slate-900/40 p-1.5 rounded-xl border border-slate-200/60 dark:border-slate-800/50 w-full">
            <div className="flex items-center bg-white dark:bg-slate-950 rounded-lg p-0.5 shrink-0 border border-slate-200/60 dark:border-slate-800/60">
              {years.map((year) => (
                <button
                  key={year}
                  type="button"
                  onClick={() => setSelectedYear(year)}
                  className={`px-3 py-1 rounded-md text-[11px] font-bold tabular-nums transition-all whitespace-nowrap cursor-pointer ${
                    selectedYear === year
                      ? 'bg-cyan-600 text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {year}
                </button>
              ))}
            </div>

            <div className="hidden lg:block w-px h-5 bg-slate-200 dark:bg-slate-800 shrink-0" />

            <div className="flex-1 flex items-center gap-1 overflow-x-auto scrollbar-hide">
              <button
                type="button"
                onClick={() => setSelectedMonth('ALL')}
                className={`px-3 py-1 rounded-lg text-[10.5px] font-bold tracking-wide transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedMonth === 'ALL'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Ano Inteiro
              </button>

              {MONTHS_SHORT.map((month, index) => (
                <button
                  key={month}
                  type="button"
                  onClick={() => setSelectedMonth(index)}
                  className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold tracking-wide transition-all whitespace-nowrap flex-1 text-center min-w-[40px] cursor-pointer ${
                    selectedMonth === index
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {month}
                </button>
              ))}
            </div>
          </div>

          {/* Sleek Compact Horizontal KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2.5">
            {loading ? (
              <div className="col-span-full py-5 flex justify-center">
                <Loader2 className="w-6 h-6 text-cyan-500 animate-spin" />
              </div>
            ) : (
              stats.map((stat, i) => (
                <motion.div
                  key={stat.label}
                  onClick={() => stat.id !== 'configuracoes' && onNavigate && onNavigate(stat.id)}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03, duration: 0.18 }}
                  className={`bg-white dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800/60 px-3 py-2.5 rounded-xl transition-all flex items-center gap-3 ${
                    stat.id !== 'configuracoes' && onNavigate
                      ? 'cursor-pointer hover:border-indigo-400 dark:hover:border-indigo-500/50 hover:shadow-sm'
                      : 'hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-lg ${stat.bg} ${stat.color} flex items-center justify-center shrink-0`}>
                    <stat.icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                        {stat.label}
                      </p>
                      <span className={`text-[10px] font-semibold shrink-0 ${stat.metaColor}`}>
                        {stat.meta}
                      </span>
                    </div>
                    <h3 className="text-base xl:text-[17px] font-bold text-slate-900 dark:text-white leading-tight tracking-tight tabular-nums truncate mt-0.5">
                      {stat.value}
                    </h3>
                  </div>
                </motion.div>
              ))
            )}
          </div>
        </div>

        {/* Middle Stage: Cashflow Area Chart + Recent Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          <div className="lg:col-span-8 bg-white dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800/60 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
              <div className="flex items-baseline gap-2.5 min-w-0">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Fluxo Financeiro
                </h2>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                  {selectedMonth === 'ALL' ? `Ano ${selectedYear}` : `${MONTHS_FULL[selectedMonth]} · ${selectedYear}`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium">
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span className="w-3 h-0.5 rounded-full bg-emerald-500" />
                  Entradas
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span className="w-3 h-0.5 rounded-full bg-rose-500" />
                  Saídas
                </span>
                <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">·</span>
                <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                  Saldo:{' '}
                  <strong className={netBalance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                    R$ {netBalance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </strong>
                </span>
              </div>
            </div>

            <div className="h-[168px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 6, right: 8, left: 4, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dashEntriesGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="dashExitsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    strokeDasharray="3 3"
                    stroke="var(--chart-grid-color)"
                  />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 10, fill: '#94a3b8', fontWeight: 500 }}
                    dy={6}
                    padding={{ left: 6, right: 6 }}
                  />
                  <YAxis hide />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (active && payload && payload.length) {
                        return (
                          <div className="bg-slate-900 px-3 py-2 rounded-lg shadow-xl border border-slate-700/60 text-white min-w-[140px]">
                            <p className="text-[11px] font-semibold text-slate-300 mb-1">
                              {selectedMonth === 'ALL' ? 'Mês: ' : 'Dia: '}
                              {label}
                            </p>
                            <div className="space-y-0.5">
                              {payload.map((entry: any, index: number) => (
                                <p key={index} className="text-[11px] font-medium flex justify-between gap-4 tabular-nums">
                                  <span className="text-slate-300">{entry.name}:</span>
                                  <span className={`font-bold ${entry.dataKey === 'value1' ? 'text-emerald-400' : 'text-rose-400'}`}>
                                    R$ {Number(entry.value).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                  </span>
                                </p>
                              ))}
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                    cursor={{ stroke: '#94a3b8', strokeWidth: 1, strokeDasharray: '3 3' }}
                  />
                  <Area
                    name="Saídas"
                    type="monotone"
                    dataKey="value2"
                    stroke="#f43f5e"
                    strokeWidth={2.2}
                    fillOpacity={1}
                    fill="url(#dashExitsGrad)"
                  />
                  <Area
                    name="Entradas"
                    type="monotone"
                    dataKey="value1"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#dashEntriesGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-4 bg-white dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800/60 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Atividade Recente</h2>
              <span className="text-[11px] text-slate-400 font-medium tabular-nums">
                {activities.length > 0 ? `${Math.min(activities.length, 4)} recentes` : 'Sem registros'}
              </span>
            </div>

            <div className="space-y-2.5 flex-1">
              {activities.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-32 text-slate-400">
                  <Activity className="w-6 h-6 mb-1.5 opacity-40" />
                  <p className="text-xs">Nenhuma atividade registrada</p>
                </div>
              ) : (
                activities.slice(0, 4).map((item, i) => (
                  <div
                    key={item.id}
                    className={`flex items-start justify-between gap-3 ${
                      i < Math.min(activities.length, 4) - 1
                        ? 'pb-2 border-b border-slate-100 dark:border-slate-800/70'
                        : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {item.action}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.userName}
                      </p>
                    </div>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0 tabular-nums mt-0.5">
                      {item.timestamp && typeof item.timestamp.toDate === 'function'
                        ? formatDistanceToNow(item.timestamp.toDate(), { locale: ptBR, addSuffix: true })
                        : 'agora'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Bottom Operational Bento: 4 Today Widgets + 2 Module Summaries */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {/* Compromissos */}
            <div
              onClick={() => onNavigate && onNavigate('agenda')}
              className="bg-white dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800/60 rounded-xl px-3.5 py-2.5 cursor-pointer hover:border-cyan-500/50 hover:shadow-sm transition-all flex flex-col justify-between min-h-[82px]"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
                    <Calendar className="w-3.5 h-3.5" />
                  </span>
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">Compromissos</h3>
                </div>
                <span className="text-[10px] font-medium text-slate-400 shrink-0">Hoje</span>
              </div>
              {todayData.events.length === 0 ? (
                <p className="text-[11px] text-slate-400">Nenhum evento hoje</p>
              ) : (
                <div className="space-y-1">
                  {todayData.events.slice(0, 2).map((event) => (
                    <div key={event.id} className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                      <Clock className="w-3 h-3 text-cyan-500 shrink-0" />
                      <span className="font-medium truncate">{event.title}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Aniversariantes */}
            <div
              onClick={() => onNavigate && onNavigate('cadastro', { view: 'birthday' })}
              className="bg-white dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800/60 rounded-xl px-3.5 py-2.5 cursor-pointer hover:border-cyan-500/50 hover:shadow-sm transition-all flex flex-col justify-between min-h-[82px]"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
                    <Gift className="w-3.5 h-3.5" />
                  </span>
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">Aniversariantes</h3>
                </div>
                <span className="text-[10px] font-medium text-slate-400 shrink-0">Hoje</span>
              </div>
              {todayData.birthdays.length === 0 ? (
                <p className="text-[11px] text-slate-400">Nenhum aniversariante hoje</p>
              ) : (
                <div className="space-y-1">
                  {todayData.birthdays.slice(0, 2).map((m) => (
                    <div key={m.id} className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                      <User className="w-3 h-3 text-cyan-500 shrink-0" />
                      <span className="font-medium truncate">{m.nome}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Pendências */}
            <div
              onClick={() => {
                if (!onNavigate) return;
                const hasInvoiceAlert = todayData.overdue.length + todayData.todayBills.length > 0;
                onNavigate(
                  'financas',
                  hasInvoiceAlert ? { tab: 'invoices', focusPending: true, triggerKey: Date.now() } : undefined
                );
              }}
              className="bg-white dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800/60 rounded-xl px-3.5 py-2.5 cursor-pointer hover:border-orange-500/50 hover:shadow-sm transition-all flex flex-col justify-between min-h-[82px]"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-orange-500/10 text-orange-500 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-3.5 h-3.5" />
                  </span>
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">Pendências</h3>
                </div>
                <span className="text-[10px] font-medium text-slate-400 shrink-0">Contas</span>
              </div>
              <div className="flex items-center justify-between gap-4 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500 dark:text-slate-400">Atrasadas:</span>
                  <span className={`font-bold tabular-nums ${todayData.overdue.length > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {todayData.overdue.length}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500 dark:text-slate-400">Hoje:</span>
                  <span className={`font-bold tabular-nums ${todayData.todayBills.length > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {todayData.todayBills.length}
                  </span>
                </div>
              </div>
            </div>

            {/* Clima */}
            <div className="bg-white dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800/60 rounded-xl px-3.5 py-2.5 flex flex-col justify-between min-h-[82px]">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-500 flex items-center justify-center shrink-0">
                    {weather && weather.rainProb > 40 ? <CloudRain className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                  </span>
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">Clima</h3>
                </div>
                <span className="text-[10px] font-medium text-slate-400 shrink-0">Previsão</span>
              </div>

              {weather ? (
                <div className="flex items-center justify-between gap-3 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 dark:text-slate-400">Temp:</span>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                      {Math.round(weather.min)}° – {Math.round(weather.max)}°
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 dark:text-slate-400">Chuva:</span>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                      {weather.rainProb}%
                    </span>
                  </div>
                </div>
              ) : weatherError ? (
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-400">Sem conexão</span>
                  <button
                    type="button"
                    onClick={() => setWeatherRetryKey((prev) => prev + 1)}
                    className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Recarregar
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <Loader2 className="w-3.5 h-3.5 text-indigo-500 animate-spin" />
                  <span>Atualizando...</span>
                </div>
              )}
            </div>
          </div>

          {/* Saúde & Secretaria Integrated Summary Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div
              onClick={() => {
                if (!onNavigate) return;
                if (todayData.attentionExamsCount > 0) {
                  onNavigate('saude', {
                    tab: 'overview',
                    focusPending: true,
                    pendingType: 'attention',
                    triggerKey: Date.now(),
                  });
                } else if (todayData.upcomingReturnsCount > 0) {
                  onNavigate('saude', {
                    tab: 'visits',
                    focusPending: true,
                    pendingType: 'returns',
                    triggerKey: Date.now(),
                  });
                } else {
                  onNavigate('saude');
                }
              }}
              className="bg-white dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800/60 rounded-xl px-3.5 py-2.5 cursor-pointer hover:border-blue-500/50 hover:shadow-sm transition-all flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <HeartPulse className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-tight">
                      Saúde e Retornos
                    </h3>
                    <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                    <span
                      className={`text-[11px] font-semibold tabular-nums ${
                        todayData.attentionExamsCount > 0 || todayData.upcomingReturnsCount > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {todayData.attentionExamsCount > 0
                        ? `${todayData.attentionExamsCount} atenção`
                        : todayData.upcomingReturnsCount > 0
                          ? `${todayData.upcomingReturnsCount} retorno(s)`
                          : 'Em dia'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                    {todayData.attentionExamsCount} indicador(es) com atenção · {todayData.upcomingReturnsCount} retorno(s) em 30 dias
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </div>

            <div
              onClick={() => {
                if (!onNavigate) return;
                if (todayData.expiringDocsCount > 0) {
                  onNavigate('secretaria', {
                    tab: 'documentos',
                    focusPending: true,
                    triggerKey: Date.now(),
                  });
                } else if (todayData.pendingVisitorsCount > 0) {
                  onNavigate('secretaria', {
                    tab: 'visitantes',
                    focusPending: true,
                    triggerKey: Date.now(),
                  });
                } else {
                  onNavigate('secretaria');
                }
              }}
              className="bg-white dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800/60 rounded-xl px-3.5 py-2.5 cursor-pointer hover:border-indigo-500/50 hover:shadow-sm transition-all flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Briefcase className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-tight">
                      Secretaria e Visitantes
                    </h3>
                    <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                    <span className={`text-[11px] font-semibold tabular-nums ${secAlertsCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                      {secAlertsCount > 0 ? `${secAlertsCount} pendência(s)` : 'Tudo OK'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                    {todayData.pendingVisitorsCount} visitante(s) aguardando retorno · {todayData.expiringDocsCount} doc(s) vencendo em 30 dias
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
