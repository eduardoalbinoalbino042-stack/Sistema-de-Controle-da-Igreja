import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { 
  X, 
  Building2, 
  Search, 
  MapPin, 
  Phone, 
  Smartphone, 
  Mail, 
  Loader2,
  Save
} from 'lucide-react';
import axios from 'axios';
import { Supplier } from '../lib/supplier-types';

interface SupplierModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (supplier: Supplier) => Promise<void>;
  supplier: Supplier | null;
}

const TABS = [
  { id: 'dados', label: 'Dados Básicos', icon: Building2 },
  { id: 'localizacao', label: 'Endereço', icon: MapPin },
  { id: 'contato', label: 'Contato', icon: Phone },
] as const;

type SupplierTabId = (typeof TABS)[number]['id'];

const LABEL_CLASS =
  'block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1';
const INPUT_CLASS =
  'w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/50 rounded-lg h-7.5 px-2.5 text-xs font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-1 focus:ring-cyan-500 transition-all outline-none';

export default function SupplierModal({ isOpen, onClose, onSave, supplier }: SupplierModalProps) {
  const [loading, setLoading] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [, setTipo] = useState<'Física' | 'Jurídica'>('Jurídica');
  const [activeTab, setActiveTab] = useState<SupplierTabId>('dados');
  
  const [formData, setFormData] = useState<Partial<Supplier>>({
    tipo: 'Jurídica',
    nome: '',
    cpf: '',
    razaoSocial: '',
    nomeFantasia: '',
    cnpj: '',
    inscricaoEstadual: '',
    inscricaoMunicipal: '',
    servicosProdutos: '',
    email: '',
    telefone: '',
    celular: '',
    cep: '',
    logradouro: '',
    numero: '',
    complemento: '',
    bairro: '',
    cidade: '',
    uf: '',
  });

  useEffect(() => {
    if (supplier) {
      setFormData(supplier);
      setTipo(supplier.tipo);
    } else {
      setFormData({
        tipo: 'Jurídica',
        nome: '',
        cpf: '',
        razaoSocial: '',
        nomeFantasia: '',
        cnpj: '',
        inscricaoEstadual: '',
        inscricaoMunicipal: '',
        servicosProdutos: '',
        email: '',
        telefone: '',
        celular: '',
        cep: '',
        logradouro: '',
        numero: '',
        complemento: '',
        bairro: '',
        cidade: '',
        uf: '',
      });
      setTipo('Jurídica');
    }
    setActiveTab('dados');
  }, [supplier, isOpen]);

  const handleTipoChange = (newTipo: 'Física' | 'Jurídica') => {
    setTipo(newTipo);
    setFormData(prev => ({ ...prev, tipo: newTipo }));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    
    let formattedValue = value;
    
    if (name === 'cnpj') {
      formattedValue = value.replace(/\D/g, '');
      if (formattedValue.length > 14) formattedValue = formattedValue.slice(0, 14);
      formattedValue = formattedValue.replace(/^(\d{2})(\d)/, '$1.$2');
      formattedValue = formattedValue.replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3');
      formattedValue = formattedValue.replace(/\.(\d{3})(\d)/, '.$1/$2');
      formattedValue = formattedValue.replace(/(\d{4})(\d)/, '$1-$2');
      
      const digits = formattedValue.replace(/\D/g, '');
      if (digits.length === 14) {
        setTimeout(() => lookupCNPJ(digits), 100);
      }
    } else if (name === 'cpf') {
      formattedValue = value.replace(/\D/g, '');
      if (formattedValue.length > 11) formattedValue = formattedValue.slice(0, 11);
      formattedValue = formattedValue.replace(/^(\d{3})(\d)/, '$1.$2');
      formattedValue = formattedValue.replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3');
      formattedValue = formattedValue.replace(/\.(\d{3})(\d)/, '.$1-$2');
    } else if (name === 'cep') {
      formattedValue = value.replace(/\D/g, '');
      if (formattedValue.length > 8) formattedValue = formattedValue.slice(0, 8);
      formattedValue = formattedValue.replace(/^(\d{5})(\d)/, '$1-$2');
      
      const digits = formattedValue.replace(/\D/g, '');
      if (digits.length === 8) {
        setTimeout(() => lookupCEP(digits), 100);
      }
    } else if (name === 'telefone' || name === 'celular') {
      formattedValue = value.replace(/\D/g, '');
      if (formattedValue.length > 11) formattedValue = formattedValue.slice(0, 11);
      
      if (formattedValue.length > 10) {
        formattedValue = formattedValue.replace(/^(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
      } else if (formattedValue.length > 2) {
        formattedValue = formattedValue.replace(/^(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3');
      } else if (formattedValue.length > 0) {
        formattedValue = formattedValue.replace(/^(\d*)/, '($1');
      }
    }

    setFormData(prev => ({ ...prev, [name]: formattedValue }));
  };

  const lookupCNPJ = async (cnpjParam?: string) => {
    const cnpj = (cnpjParam || formData.cnpj)?.replace(/\D/g, '');
    if (!cnpj || cnpj.length !== 14) return;

    setLookupLoading(true);
    try {
      const response = await axios.get(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
      const data = response.data;
      
      setFormData(prev => ({
        ...prev,
        razaoSocial: data.razao_social || '',
        nomeFantasia: data.nome_fantasia || data.razao_social || '',
        logradouro: data.logradouro || '',
        numero: data.numero || '',
        complemento: data.complemento || '',
        bairro: data.bairro || '',
        cidade: data.municipio || '',
        uf: data.uf || '',
        cep: data.cep || '',
        telefone: data.ddd_telefone_1 || '',
        email: data.email || '',
      }));
    } catch (error) {
      console.error("Error looking up CNPJ:", error);
    } finally {
      setLookupLoading(false);
    }
  };

  const lookupCEP = async (cepParam?: string) => {
    const cep = (cepParam || formData.cep)?.replace(/\D/g, '');
    if (!cep || cep.length !== 8) return;

    setLookupLoading(true);
    try {
      const response = await axios.get(`https://brasilapi.com.br/api/cep/v1/${cep}`);
      const data = response.data;
      
      setFormData(prev => ({
        ...prev,
        logradouro: data.street || '',
        bairro: data.neighborhood || '',
        cidade: data.city || '',
        uf: data.state || '',
      }));
    } catch (error) {
      console.error("Error looking up CEP:", error);
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await onSave(formData as Supplier);
    } catch (error) {
      console.error("Error saving supplier:", error);
    } finally {
      setLoading(false);
    }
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
        {/* Header — standardized with MemberModal */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/10 flex items-center justify-center shrink-0">
              <Building2 className="w-4.5 h-4.5 text-cyan-500" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                {supplier ? 'Editar Fornecedor' : 'Novo Cadastro de Fornecedor'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Preencha os dados cadastrais do fornecedor.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 transition-colors cursor-pointer"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Horizontal Tabs — standardized with MemberModal */}
        <div className="flex border-b border-slate-100 dark:border-slate-800 px-3 bg-slate-50/60 dark:bg-slate-900/50 overflow-x-auto scrollbar-hide shrink-0">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold transition-all relative whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'text-cyan-600 dark:text-cyan-400'
                  : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
              }`}
            >
              <tab.icon className="w-3.5 h-3.5" />
              {tab.label}
              {activeTab === tab.id && (
                <motion.div
                  layoutId="supplier-tab-active"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-cyan-500"
                />
              )}
            </button>
          ))}
        </div>

        {/* Fixed-height Form Content — identical to MemberModal */}
        <div className="h-[300px] sm:h-[272px] overflow-y-auto p-4 bg-white dark:bg-slate-900">
          <form id="supplier-form" onSubmit={handleSubmit} className="space-y-3" autoComplete="off">
            {activeTab === 'dados' && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-4">
                  <label className={LABEL_CLASS}>Tipo de Fornecedor</label>
                  <select
                    name="tipo"
                    value={formData.tipo}
                    onChange={(e) => handleTipoChange(e.target.value as 'Física' | 'Jurídica')}
                    className={INPUT_CLASS}
                  >
                    <option value="Jurídica">Pessoa Jurídica</option>
                    <option value="Física">Pessoa Física</option>
                  </select>
                </div>

                {formData.tipo === 'Jurídica' ? (
                  <div className="sm:col-span-8">
                    <label className={LABEL_CLASS}>CNPJ</label>
                    <div className="relative">
                      <input
                        type="text"
                        name="cnpj"
                        value={formData.cnpj || ''}
                        onChange={handleInputChange}
                        onBlur={() => lookupCNPJ()}
                        placeholder="00.000.000/0000-00"
                        maxLength={18}
                        className={`${INPUT_CLASS} pr-8`}
                      />
                      <div className="absolute inset-y-0 right-2.5 flex items-center pointer-events-none">
                        {lookupLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-500" />
                        ) : (
                          <Search className="w-3.5 h-3.5 text-slate-400" />
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="sm:col-span-8">
                    <label className={LABEL_CLASS}>CPF</label>
                    <input
                      type="text"
                      name="cpf"
                      value={formData.cpf || ''}
                      onChange={handleInputChange}
                      placeholder="000.000.000-00"
                      className={INPUT_CLASS}
                    />
                  </div>
                )}

                {formData.tipo === 'Jurídica' ? (
                  <>
                    <div className="sm:col-span-12">
                      <label className={LABEL_CLASS}>Razão Social</label>
                      <input
                        type="text"
                        name="razaoSocial"
                        value={formData.razaoSocial || ''}
                        onChange={handleInputChange}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="sm:col-span-7">
                      <label className={LABEL_CLASS}>Nome Fantasia</label>
                      <input
                        type="text"
                        name="nomeFantasia"
                        value={formData.nomeFantasia || ''}
                        onChange={handleInputChange}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label className={LABEL_CLASS}>Inscrição Estadual</label>
                      <input
                        type="text"
                        name="inscricaoEstadual"
                        value={formData.inscricaoEstadual || ''}
                        onChange={handleInputChange}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </>
                ) : (
                  <div className="sm:col-span-12">
                    <label className={LABEL_CLASS}>Nome Completo</label>
                    <input
                      type="text"
                      name="nome"
                      value={formData.nome || ''}
                      onChange={handleInputChange}
                      className={INPUT_CLASS}
                    />
                  </div>
                )}

                <div className="sm:col-span-5">
                  <label className={LABEL_CLASS}>Inscrição Municipal</label>
                  <input
                    type="text"
                    name="inscricaoMunicipal"
                    value={formData.inscricaoMunicipal || ''}
                    onChange={handleInputChange}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-7">
                  <label className={LABEL_CLASS}>O que Fornece? (Serviços/Produtos)</label>
                  <input
                    type="text"
                    name="servicosProdutos"
                    value={formData.servicosProdutos || ''}
                    onChange={handleInputChange}
                    placeholder="Ex: Materiais elétricos, Internet, Pintura..."
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            )}

            {activeTab === 'localizacao' && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-3">
                  <label className={LABEL_CLASS}>CEP</label>
                  <div className="relative">
                    <input
                      type="text"
                      name="cep"
                      value={formData.cep || ''}
                      onChange={handleInputChange}
                      onBlur={() => lookupCEP()}
                      placeholder="00000-000"
                      maxLength={9}
                      className={`${INPUT_CLASS} pr-7`}
                    />
                    <div className="absolute inset-y-0 right-2 flex items-center pointer-events-none">
                      {lookupLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-500" />
                      ) : (
                        <Search className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </div>
                  </div>
                </div>
                <div className="sm:col-span-7">
                  <label className={LABEL_CLASS}>Logradouro</label>
                  <input
                    type="text"
                    name="logradouro"
                    value={formData.logradouro || ''}
                    onChange={handleInputChange}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={LABEL_CLASS}>Nº</label>
                  <input
                    type="text"
                    name="numero"
                    value={formData.numero || ''}
                    onChange={handleInputChange}
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className={LABEL_CLASS}>Bairro</label>
                  <input
                    type="text"
                    name="bairro"
                    value={formData.bairro || ''}
                    onChange={handleInputChange}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className={LABEL_CLASS}>Complemento</label>
                  <input
                    type="text"
                    name="complemento"
                    value={formData.complemento || ''}
                    onChange={handleInputChange}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className={LABEL_CLASS}>Cidade</label>
                  <input
                    type="text"
                    name="cidade"
                    value={formData.cidade || ''}
                    onChange={handleInputChange}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className={LABEL_CLASS}>UF</label>
                  <input
                    type="text"
                    name="uf"
                    value={formData.uf || ''}
                    onChange={handleInputChange}
                    maxLength={2}
                    className={`${INPUT_CLASS} px-1.5 text-center uppercase`}
                  />
                </div>
              </div>
            )}

            {activeTab === 'contato' && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-12">
                  <label className={LABEL_CLASS}>E-mail</label>
                  <div className="relative">
                    <Mail className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                    <input
                      type="email"
                      name="email"
                      value={formData.email || ''}
                      onChange={handleInputChange}
                      placeholder="contato@fornecedor.com.br"
                      className={`${INPUT_CLASS} pl-8`}
                    />
                  </div>
                </div>
                <div className="sm:col-span-6">
                  <label className={LABEL_CLASS}>Telefone Fixo</label>
                  <div className="relative">
                    <Phone className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      name="telefone"
                      value={formData.telefone || ''}
                      onChange={handleInputChange}
                      placeholder="(00) 0000-0000"
                      className={`${INPUT_CLASS} pl-8`}
                    />
                  </div>
                </div>
                <div className="sm:col-span-6">
                  <label className={LABEL_CLASS}>Celular / WhatsApp</label>
                  <div className="relative">
                    <Smartphone className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      name="celular"
                      value={formData.celular || ''}
                      onChange={handleInputChange}
                      placeholder="(00) 00000-0000"
                      className={`${INPUT_CLASS} pl-8`}
                    />
                  </div>
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Footer — standardized with MemberModal */}
        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-all cursor-pointer"
          >
            Cancelar
          </button>
          <button
            form="supplier-form"
            type="submit"
            disabled={loading}
            className="bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-white text-xs font-semibold py-1.5 px-5 rounded-lg flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {supplier ? 'Salvar Alterações' : 'Salvar Fornecedor'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
