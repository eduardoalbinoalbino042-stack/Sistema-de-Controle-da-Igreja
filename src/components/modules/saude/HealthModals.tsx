import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X, User, Activity, Loader2, CheckCircle2, AlertTriangle, TrendingDown, TrendingUp, Info } from 'lucide-react';
import ModernDatePicker from '../../ui/ModernDatePicker';
import {
  EXAM_CATALOG,
  EXAM_CATEGORIES,
  RELATIONSHIPS,
  BLOOD_TYPES,
  classifyExamResult,
  getExamDefinition,
  type ExamRating,
} from '../../../lib/healthCatalog';

export interface HealthProfile {
  id: string;
  userId: string;
  name: string;
  relationship: string;
  birthDate?: string;
  bloodType?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface HealthExam {
  id: string;
  userId: string;
  profileId: string;
  examKey: string;
  examName: string;
  category: string;
  value: number;
  unit: string;
  examDate: string;
  lab?: string;
  doctor?: string;
  notes?: string;
  rating: ExamRating;
  ratingLabel: string;
  customMin?: number | null;
  customMax?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

const todayISO = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const inputCls =
  'w-full h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none';
const labelCls =
  'block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1';

interface ProfileModalProps {
  open: boolean;
  editing: HealthProfile | null;
  isSaving: boolean;
  onClose: () => void;
  onSave: (data: {
    name: string;
    relationship: string;
    birthDate: string;
    bloodType: string;
    notes: string;
  }) => Promise<void>;
}

export function ProfileModal({ open, editing, isSaving, onClose, onSave }: ProfileModalProps) {
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('Eu');
  const [birthDate, setBirthDate] = useState('');
  const [bloodType, setBloodType] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (open) {
      setName(editing?.name || '');
      setRelationship(editing?.relationship || 'Eu');
      setBirthDate(editing?.birthDate || '');
      setBloodType(editing?.bloodType || '');
      setNotes(editing?.notes || '');
    }
  }, [open, editing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onSave({ name: name.trim(), relationship, birthDate, bloodType, notes: notes.trim() });
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.16 }}
            className="w-full max-w-[440px] max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
          >
            <div className="relative h-22 bg-gradient-to-br from-blue-600 via-cyan-600 to-teal-600 px-5 py-4 flex items-end justify-between overflow-hidden shrink-0">
              <User className="absolute -right-3 -top-3 w-24 h-24 text-white/15 rotate-12 pointer-events-none" />
              <div className="relative z-10 min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-white/80">
                  Controle de Saúde
                </span>
                <h3 className="text-base font-bold text-white leading-tight mt-0.5 truncate">
                  {editing ? 'Editar Pessoa' : 'Cadastrar Pessoa'}
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="relative z-10 self-start w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 space-y-3 overflow-y-auto scrollbar-hide">
              <div>
                <label className={labelCls}>Nome Completo *</label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Eduardo, João (Pai), Maria (Vizinha)..."
                  className={inputCls}
                />
              </div>

              <div className="grid grid-cols-12 gap-2.5">
                <div className="col-span-7">
                  <label className={labelCls}>Vínculo / Parentesco *</label>
                  <select
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                    className={inputCls}
                  >
                    {RELATIONSHIPS.map((rel) => (
                      <option key={rel} value={rel}>{rel}</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-5">
                  <label className={labelCls}>Tipo Sanguíneo</label>
                  <select
                    value={bloodType}
                    onChange={(e) => setBloodType(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Não inf.</option>
                    {BLOOD_TYPES.map((bt) => (
                      <option key={bt} value={bt}>{bt}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className={labelCls}>Data de Nascimento (opcional)</label>
                <ModernDatePicker
                  value={birthDate}
                  onChange={setBirthDate}
                  placeholder="DD/MM/AAAA"
                  accent="cyan"
                  className="h-9"
                />
              </div>

              <div>
                <label className={labelCls}>Observações / Alergias / Condições</label>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex: Diabético, hipertenso, toma medicação contínua..."
                  className="w-full p-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-1 focus:ring-blue-500 outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 px-4 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="h-9 px-5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm inline-flex items-center gap-1.5 disabled:opacity-50 transition-all cursor-pointer"
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editing ? 'Salvar Alterações' : 'Cadastrar'}</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

interface ExamModalProps {
  open: boolean;
  editing: HealthExam | null;
  profileName: string;
  initialExamKey?: string;
  isSaving: boolean;
  onClose: () => void;
  onSave: (data: {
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
  }) => Promise<void>;
}

export function ExamModal({
  open,
  editing,
  profileName,
  initialExamKey,
  isSaving,
  onClose,
  onSave,
}: ExamModalProps) {
  const [selectedKey, setSelectedKey] = useState<string>('glicemia_jejum');
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState('Personalizado');
  const [unit, setUnit] = useState('mg/dL');
  const [valueStr, setValueStr] = useState('');
  const [examDate, setExamDate] = useState(todayISO());
  const [lab, setLab] = useState('');
  const [doctor, setDoctor] = useState('');
  const [notes, setNotes] = useState('');
  const [customMinStr, setCustomMinStr] = useState('');
  const [customMaxStr, setCustomMaxStr] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setSelectedKey(editing.examKey);
      setCustomName(editing.examKey === 'custom' ? editing.examName : '');
      setCustomCategory(editing.category || 'Personalizado');
      setUnit(editing.unit || '');
      setValueStr(String(editing.value));
      setExamDate(editing.examDate || todayISO());
      setLab(editing.lab || '');
      setDoctor(editing.doctor || '');
      setNotes(editing.notes || '');
      setCustomMinStr(typeof editing.customMin === 'number' ? String(editing.customMin) : '');
      setCustomMaxStr(typeof editing.customMax === 'number' ? String(editing.customMax) : '');
    } else {
      const key = initialExamKey || 'glicemia_jejum';
      const def = getExamDefinition(key);
      setSelectedKey(key);
      setCustomName('');
      setCustomCategory(def?.category || 'Personalizado');
      setUnit(def?.unit || '');
      setValueStr('');
      setExamDate(todayISO());
      setLab('');
      setDoctor('');
      setNotes('');
      setCustomMinStr('');
      setCustomMaxStr('');
    }
  }, [open, editing, initialExamKey]);

  const handleSelectExamKey = (key: string) => {
    setSelectedKey(key);
    if (key !== 'custom') {
      const def = getExamDefinition(key);
      if (def) {
        setUnit(def.unit);
        setCustomCategory(def.category);
      }
    } else {
      setUnit('');
      setCustomCategory('Personalizado');
    }
  };

  const parsedValue = Number(valueStr.replace(',', '.'));
  const hasValidValue = valueStr.trim() !== '' && !isNaN(parsedValue);
  const parsedMin = customMinStr.trim() !== '' ? Number(customMinStr.replace(',', '.')) : null;
  const parsedMax = customMaxStr.trim() !== '' ? Number(customMaxStr.replace(',', '.')) : null;

  const liveEval = useMemo(() => {
    if (!hasValidValue) return null;
    return classifyExamResult(selectedKey, parsedValue, parsedMin, parsedMax);
  }, [hasValidValue, selectedKey, parsedValue, parsedMin, parsedMax]);

  const activeDef = selectedKey !== 'custom' ? getExamDefinition(selectedKey) : undefined;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasValidValue) return;
    const isCustom = selectedKey === 'custom';
    const examName = isCustom ? customName.trim() : activeDef?.name || customName.trim();
    if (!examName) return;

    const classification = classifyExamResult(selectedKey, parsedValue, parsedMin, parsedMax);

    await onSave({
      examKey: isCustom ? 'custom' : selectedKey,
      examName,
      category: isCustom ? (customCategory.trim() || 'Personalizado') : (activeDef?.category || 'Outro'),
      value: parsedValue,
      unit: unit.trim() || activeDef?.unit || '',
      examDate: examDate || todayISO(),
      lab: lab.trim(),
      doctor: doctor.trim(),
      notes: notes.trim(),
      rating: classification.rating,
      ratingLabel: classification.label,
      customMin: parsedMin !== null && !isNaN(parsedMin) ? parsedMin : null,
      customMax: parsedMax !== null && !isNaN(parsedMax) ? parsedMax : null,
    });
  };

  const RatingIcon =
    liveEval?.rating === 'otimo' || liveEval?.rating === 'bom'
      ? CheckCircle2
      : liveEval?.rating === 'abaixo'
        ? TrendingDown
        : liveEval?.rating === 'alto'
          ? TrendingUp
          : AlertTriangle;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.16 }}
            className="w-full max-w-[520px] max-h-[92vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
          >
            <div className="relative h-22 bg-gradient-to-br from-blue-600 via-indigo-600 to-cyan-600 px-5 py-4 flex items-end justify-between overflow-hidden shrink-0">
              <Activity className="absolute -right-3 -top-3 w-24 h-24 text-white/15 rotate-12 pointer-events-none" />
              <div className="relative z-10 min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-white/80">
                  Paciente: {profileName}
                </span>
                <h3 className="text-base font-bold text-white leading-tight mt-0.5 truncate">
                  {editing ? 'Editar Resultado de Exame' : 'Registrar Novo Exame'}
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="relative z-10 self-start w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 space-y-3 overflow-y-auto scrollbar-hide">
              <div>
                <label className={labelCls}>Tipo de Exame *</label>
                <select
                  value={selectedKey}
                  onChange={(e) => handleSelectExamKey(e.target.value)}
                  className={inputCls}
                >
                  {EXAM_CATEGORIES.map((cat) => (
                    <optgroup key={cat} label={cat}>
                      {EXAM_CATALOG.filter((e) => e.category === cat).map((e) => (
                        <option key={e.key} value={e.key}>
                          {e.name} ({e.unit})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                  <optgroup label="Outro">
                    <option value="custom">Exame personalizado...</option>
                  </optgroup>
                </select>
              </div>

              {selectedKey === 'custom' && (
                <div className="grid grid-cols-12 gap-2.5">
                  <div className="col-span-7">
                    <label className={labelCls}>Nome do Exame *</label>
                    <input
                      type="text"
                      required
                      maxLength={200}
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="Ex: PSA Total, Ferro Sérico..."
                      className={inputCls}
                    />
                  </div>
                  <div className="col-span-5">
                    <label className={labelCls}>Unidade *</label>
                    <input
                      type="text"
                      required
                      maxLength={32}
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      placeholder="Ex: mg/dL, U/L..."
                      className={inputCls}
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-12 gap-2.5">
                <div className="col-span-5">
                  <label className={labelCls}>Resultado ({unit || 'un'}) *</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={valueStr}
                    onChange={(e) => setValueStr(e.target.value)}
                    placeholder="Ex: 94"
                    className={`${inputCls} font-bold text-sm tabular-nums`}
                  />
                </div>
                <div className="col-span-7">
                  <label className={labelCls}>Data do Exame *</label>
                  <ModernDatePicker
                    value={examDate}
                    onChange={setExamDate}
                    required
                    accent="cyan"
                    className="h-9"
                  />
                </div>
              </div>

              {/* LIVE PARAMETER FEEDBACK */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-800/50 p-3 space-y-1.5">
                {liveEval ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                        <RatingIcon className={`w-4 h-4 ${liveEval.textClass}`} />
                        Avaliação automática
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${liveEval.badgeClass}`}>
                        {liveEval.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {liveEval.tip}
                    </p>
                    <p className="text-[10.5px] font-medium text-slate-400">
                      {liveEval.referenceText}
                    </p>
                  </>
                ) : (
                  <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-slate-700 dark:text-slate-200">
                        Digite o resultado para ver a classificação automática
                      </p>
                      {activeDef && <p className="mt-0.5 text-[10.5px]">{activeDef.referenceText}</p>}
                    </div>
                  </div>
                )}
              </div>

              {/* Optional custom reference range override */}
              <div className="grid grid-cols-12 gap-2.5">
                <div className="col-span-6">
                  <label className={labelCls}>Ref. Mín. (opcional)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={customMinStr}
                    onChange={(e) => setCustomMinStr(e.target.value)}
                    placeholder={activeDef ? `Padrão: ${activeDef.normalMin}` : 'Ex: 70'}
                    className={inputCls}
                  />
                </div>
                <div className="col-span-6">
                  <label className={labelCls}>Ref. Máx. (opcional)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={customMaxStr}
                    onChange={(e) => setCustomMaxStr(e.target.value)}
                    placeholder={activeDef ? `Padrão: ${activeDef.normalMax}` : 'Ex: 99'}
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-12 gap-2.5">
                <div className="col-span-6">
                  <label className={labelCls}>Laboratório / Clínica</label>
                  <input
                    type="text"
                    maxLength={200}
                    value={lab}
                    onChange={(e) => setLab(e.target.value)}
                    placeholder="Ex: Lab. São Lucas"
                    className={inputCls}
                  />
                </div>
                <div className="col-span-6">
                  <label className={labelCls}>Médico Solicitante</label>
                  <input
                    type="text"
                    maxLength={200}
                    value={doctor}
                    onChange={(e) => setDoctor(e.target.value)}
                    placeholder="Ex: Dr. Carlos"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>Observações</label>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex: Em jejum de 12h, após início do tratamento..."
                  className="w-full p-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-1 focus:ring-blue-500 outline-none resize-none"
                />
              </div>

              <p className="text-[10px] text-slate-400 leading-relaxed">
                Parâmetros informativos de referência geral — não substituem avaliação médica profissional.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 px-4 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving || !hasValidValue}
                  className="h-9 px-5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm inline-flex items-center gap-1.5 disabled:opacity-50 transition-all cursor-pointer"
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editing ? 'Salvar Alterações' : 'Salvar Exame'}</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
