import React, { useState, useEffect } from 'react';
import { X, Save, User, Phone, Mail, MapPin, Calendar, Briefcase, Camera, ChevronRight, ChevronLeft, CreditCard, Heart, Users as UsersIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Member, ESCOLARIDADES, ESTADOS_CIVIS, FORMAS_RECEBIMENTO, CARGOS } from '../lib/member-types';
import { format, parseISO } from 'date-fns';
import ModernDatePicker from './ui/ModernDatePicker';

interface MemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (member: Member) => void;
  member?: Member | null;
}

const TABS = [
  { id: 'pessoal', label: 'Dados Pessoais', icon: User },
  { id: 'domiciliar', label: 'Dados Domiciliares', icon: MapPin },
  { id: 'familiar', label: 'Dados Familiares', icon: Heart },
  { id: 'eclesiastico', label: 'Dados Eclesiásticos', icon: Briefcase },
];

export default function MemberModal({ isOpen, onClose, onSave, member }: MemberModalProps) {
  const [activeTab, setActiveTab] = useState('pessoal');
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [formData, setFormData] = useState<Partial<Member>>({
    nome: '',
    status: 'Ativo',
    genero: 'Masculino',
    eBatizado: false,
    temCartao: false,
    estadoCivil: 'Solteiro(a)',
    escolaridade: 'Médio Completo',
    formaRecebimento: 'Batismo',
    cargo: 'Membro',
  });

  useEffect(() => {
    if (member) {
      setFormData(member);
    } else {
      setFormData({
        nome: '',
        status: 'Ativo',
        genero: 'Masculino',
        eBatizado: false,
        temCartao: false,
        estadoCivil: 'Solteiro(a)',
        escolaridade: 'Médio Completo',
        formaRecebimento: 'Batismo',
        cargo: 'Membro',
        dataRegistro: new Date().toISOString().split('T')[0],
      });
    }
  }, [member, isOpen]);

  useEffect(() => {
    const fetchAddress = async () => {
      const cep = formData.cep?.replace(/\D/g, '');
      if (cep?.length === 8) {
        try {
          const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
          const data = await response.json();
          if (!data.erro) {
            setFormData(prev => ({
              ...prev,
              endereco: data.logradouro,
              bairro: data.bairro,
              cidade: data.localidade,
              uf: data.uf,
            }));
          }
        } catch (error) {
          console.error("Erro ao buscar CEP:", error);
        }
      }
    };

    fetchAddress();
  }, [formData.cep]);

  useEffect(() => {
    if (formData.dataNascimento) {
      const birthDate = new Date(formData.dataNascimento);
      const today = new Date();
      let age = today.getFullYear() - birthDate.getFullYear();
      const m = today.getMonth() - birthDate.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
        age--;
      }
      if (age >= 0 && age !== formData.idade) {
        setFormData(prev => ({ ...prev, idade: age }));
      }
    }
  }, [formData.dataNascimento]);

  const applyMask = (name: string, value: string) => {
    const rawValue = value.replace(/\D/g, '');
    
    switch (name) {
      case 'cep':
        return rawValue.replace(/(\d{5})(\d)/, '$1-$2').slice(0, 9);
      case 'cpf':
        return rawValue
          .replace(/(\d{3})(\d)/, '$1.$2')
          .replace(/(\d{3})(\d)/, '$1.$2')
          .replace(/(\d{3})(\d{1,2})/, '$1-$2')
          .slice(0, 14);
      case 'celular':
        return rawValue
          .replace(/(\d{2})(\d)/, '($1) $2')
          .replace(/(\d{5})(\d)/, '$1-$2')
          .slice(0, 15);
      case 'telefone':
        return rawValue
          .replace(/(\d{2})(\d)/, '($1) $2')
          .replace(/(\d{4})(\d)/, '$1-$2')
          .slice(0, 14);
      case 'rg':
        return rawValue
          .replace(/(\d{2})(\d)/, '$1.$2')
          .replace(/(\d{3})(\d)/, '$1.$2')
          .replace(/(\d{3})(\d{1})/, '$1-$2')
          .slice(0, 12);
      default:
        return value;
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    let val = type === 'checkbox' ? (e.target as HTMLInputElement).checked : value;

    if (['cep', 'cpf', 'rg', 'celular', 'telefone'].includes(name)) {
      val = applyMask(name, value);
    }

    setFormData(prev => ({ ...prev, [name]: val }));
  };

  const handlePhotoClick = () => {
    fileInputRef.current?.click();
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormData(prev => ({ ...prev, fotoUrl: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData as Member);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3">
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" 
      />
      
      <motion.div 
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[86vh] border border-slate-200/80 dark:border-slate-800"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/10 flex items-center justify-center shrink-0">
              <User className="w-4.5 h-4.5 text-cyan-500" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                  {member ? 'Editar Membro' : 'Novo Cadastro de Membro'}
                </h2>
                {formData.idPlanilha && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-500">
                    ID {formData.idPlanilha}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Preencha os dados conforme a ficha cadastral.</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 transition-colors cursor-pointer">
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-100 dark:border-slate-800 px-3 bg-slate-50/60 dark:bg-slate-900/50 overflow-x-auto scrollbar-hide shrink-0">
          {TABS.map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold transition-all relative whitespace-nowrap cursor-pointer ${
                activeTab === tab.id ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
              }`}
            >
              <tab.icon className="w-3.5 h-3.5" />
              {tab.label}
              {activeTab === tab.id && (
                <motion.div layoutId="tab-active" className="absolute bottom-0 left-0 right-0 h-0.5 bg-cyan-500" />
              )}
            </button>
          ))}
        </div>

        {/* Form Content */}
        <div className="h-[300px] sm:h-[272px] overflow-y-auto p-4 bg-white dark:bg-slate-900">
          <form id="member-form" onSubmit={handleSubmit} className="space-y-3" autoComplete="off">
            {activeTab === 'pessoal' && (
              <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-4 items-start">
                <div className="flex flex-col items-center">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handlePhotoChange}
                    accept="image/*"
                    className="hidden"
                  />
                  <div 
                    onClick={handlePhotoClick}
                    className="w-28 h-28 rounded-2xl bg-slate-100 dark:bg-slate-800 border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center gap-1.5 relative overflow-hidden group cursor-pointer"
                  >
                    {formData.fotoUrl ? (
                      <img src={formData.fotoUrl} alt="Foto" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <>
                        <Camera className="w-6 h-6 text-slate-400" />
                        <span className="text-[9px] font-bold text-slate-400 uppercase text-center px-1">Foto</span>
                      </>
                    )}
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <span className="text-white text-[11px] font-semibold">Alterar</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">ID / Registro</label>
                    <input disabled type="text" placeholder="Auto" value={formData.idPlanilha || ''} className="w-full bg-slate-100 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium text-slate-500 outline-none" />
                  </div>
                  <div className="sm:col-span-6">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Nome Completo</label>
                    <input required type="text" name="nome" value={formData.nome || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Data Registro</label>
                    <ModernDatePicker
                      name="dataRegistro"
                      accent="cyan"
                      className="h-7.5 px-2"
                      value={formData.dataRegistro || ''}
                      onChange={(val) => setFormData(prev => ({ ...prev, dataRegistro: val }))}
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Data Nascimento</label>
                    <ModernDatePicker
                      name="dataNascimento"
                      accent="cyan"
                      className="h-7.5 px-2"
                      value={formData.dataNascimento || ''}
                      onChange={(val) => setFormData(prev => ({ ...prev, dataNascimento: val }))}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Idade</label>
                    <input 
                      type="number" 
                      name="idade" 
                      value={formData.idade || ''} 
                      readOnly
                      className="w-full bg-slate-100 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2 text-xs font-medium text-slate-500 outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" 
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Gênero</label>
                    <select name="genero" value={formData.genero || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none">
                      <option value="Masculino">Masculino</option>
                      <option value="Feminino">Feminino</option>
                      <option value="Outro">Outro</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Escolaridade</label>
                    <select name="escolaridade" value={formData.escolaridade || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none">
                      {ESCOLARIDADES.map(e => <option key={e} value={e}>{e}</option>)}
                    </select>
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">CPF</label>
                    <input type="text" name="cpf" value={formData.cpf || ''} onChange={handleChange} placeholder="000.000.000-00" className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">RG</label>
                    <input type="text" name="rg" value={formData.rg || ''} onChange={handleChange} placeholder="00.000.000-0" className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Natural De</label>
                    <input type="text" name="naturalidade" value={formData.naturalidade || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">UF</label>
                    <input type="text" name="ufNascimento" value={formData.ufNascimento || ''} onChange={handleChange} maxLength={2} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-1.5 text-center text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all uppercase outline-none" />
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Celular</label>
                    <input type="text" name="celular" value={formData.celular || ''} onChange={handleChange} placeholder="(00) 00000-0000" className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Telefone</label>
                    <input type="text" name="telefone" value={formData.telefone || ''} onChange={handleChange} placeholder="(00) 0000-0000" className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">E-mail</label>
                    <input type="email" name="email" value={formData.email || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'domiciliar' && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">CEP</label>
                  <input type="text" name="cep" value={formData.cep || ''} onChange={handleChange} placeholder="00000-000" className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                </div>
                <div className="sm:col-span-7">
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Endereço</label>
                  <input type="text" name="endereco" value={formData.endereco || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Nº</label>
                  <input type="text" name="numero" value={formData.numero || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Bairro</label>
                  <input type="text" name="bairro" value={formData.bairro || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Complemento</label>
                  <input type="text" name="complemento" value={formData.complemento || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Cidade</label>
                  <input type="text" name="cidade" value={formData.cidade || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                </div>
                <div className="sm:col-span-1">
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">UF</label>
                  <input type="text" name="uf" value={formData.uf || ''} onChange={handleChange} maxLength={2} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-1.5 text-center text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all uppercase outline-none" />
                </div>
              </div>
            )}

            {activeTab === 'familiar' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Nome do Pai</label>
                  <input type="text" name="nomePai" value={formData.nomePai || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Nome da Mãe</label>
                  <input type="text" name="nomeMae" value={formData.nomeMae || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Estado Civil</label>
                  <select name="estadoCivil" value={formData.estadoCivil || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none">
                    {ESTADOS_CIVIS.map(e => <option key={e} value={e}>{e}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Nome do Cônjuge</label>
                  <input type="text" name="conjuge" value={formData.conjuge || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                </div>
                {formData.estadoCivil === 'Casado(a)' && (
                  <motion.div initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }}>
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Data do Casamento</label>
                    <ModernDatePicker
                      name="dataCasamento"
                      accent="cyan"
                      className="h-7.5 px-2"
                      value={formData.dataCasamento || ''}
                      onChange={(val) => setFormData(prev => ({ ...prev, dataCasamento: val }))}
                    />
                  </motion.div>
                )}
              </div>
            )}

            {activeTab === 'eclesiastico' && (
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">É Batizado?</label>
                  <select name="eBatizado" value={formData.eBatizado ? 'true' : 'false'} onChange={(e) => setFormData(prev => ({ ...prev, eBatizado: e.target.value === 'true' }))} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none">
                    <option value="true">Sim</option>
                    <option value="false">Não</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Data de Batismo</label>
                  <ModernDatePicker
                    name="dataBatismo"
                    accent="cyan"
                    className="h-7.5 px-2"
                    value={formData.dataBatismo || ''}
                    onChange={(val) => setFormData(prev => ({ ...prev, dataBatismo: val }))}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Status</label>
                  <select name="status" value={formData.status || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none">
                    <option value="Ativo">Ativo</option>
                    <option value="Inativo">Inativo</option>
                    <option value="Afastado">Afastado</option>
                    <option value="Falecido">Falecido</option>
                    <option value="Transferido">Transferido</option>
                    <option value="Visitante">Visitante</option>
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Pastor Que Batizou</label>
                  <input type="text" name="pastorBatismo" value={formData.pastorBatismo || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Igreja Que Batizou</label>
                  <input type="text" name="igrejaBatismo" value={formData.igrejaBatismo || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none" />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Cargo Anterior</label>
                  <select name="cargoAnterior" value={formData.cargoAnterior || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none">
                    <option value="">Nenhum</option>
                    {CARGOS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Recebido Por</label>
                  <select name="formaRecebimento" value={formData.formaRecebimento || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none">
                    <option value="">Selecionar</option>
                    {FORMAS_RECEBIMENTO.map(f => <option key={f} value={f}>{f}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Data Recebido</label>
                  <ModernDatePicker
                    name="dataRecebimento"
                    accent="cyan"
                    className="h-7.5 px-2"
                    value={formData.dataRecebimento || ''}
                    onChange={(val) => setFormData(prev => ({ ...prev, dataRecebimento: val }))}
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Exerce Cargo De</label>
                  <select name="cargo" value={formData.cargo || ''} onChange={handleChange} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2 text-xs font-medium focus:ring-1 focus:ring-cyan-500 transition-all outline-none">
                    <option value="Membro">Membro</option>
                    {CARGOS.filter(c => c !== 'Membro').map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 flex items-center justify-end gap-2 shrink-0">
          <button type="button" onClick={onClose} className="px-4 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-all cursor-pointer">
            Cancelar
          </button>
          <button 
            form="member-form"
            type="submit"
            className="bg-cyan-500 hover:bg-cyan-400 text-white text-xs font-semibold py-1.5 px-5 rounded-lg flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Salvar Membro
          </button>
        </div>
      </motion.div>
    </div>
  );
}
