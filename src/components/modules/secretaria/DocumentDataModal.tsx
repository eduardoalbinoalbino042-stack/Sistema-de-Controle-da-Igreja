import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X, FileText, Check, Sparkles } from 'lucide-react';
import ModernDatePicker from '../../ui/ModernDatePicker';
import type { DocCategory } from './Documentos';

export type DocumentTemplateId =
  | 'ata'
  | 'batismo'
  | 'apresentacao'
  | 'casamento'
  | 'declaracao'
  | 'oficio';

export interface DocumentFormSpec {
  id: DocumentTemplateId;
  label: string;
  defaultTitle: string;
  category: DocCategory;
}

export const DOCUMENT_FORM_SPECS: DocumentFormSpec[] = [
  { id: 'ata', label: 'Ata de Reunião', defaultTitle: 'Ata de Reunião Extraordinária', category: 'Ata' },
  { id: 'batismo', label: 'Cert. de Batismo', defaultTitle: 'Certificado de Batismo nas Águas', category: 'Certificado' },
  { id: 'apresentacao', label: 'Apres. de Criança', defaultTitle: 'Certificado de Apresentação de Criança', category: 'Certificado' },
  { id: 'casamento', label: 'Cert. de Casamento', defaultTitle: 'Certificado de Casamento Religioso', category: 'Certificado' },
  { id: 'declaracao', label: 'Declaração', defaultTitle: 'Declaração de Membro Ativo', category: 'Declaração' },
  { id: 'oficio', label: 'Ofício', defaultTitle: 'Ofício Institucional', category: 'Ofício' },
];

export const categoryToDefaultTemplate = (category: DocCategory): DocumentTemplateId => {
  switch (category) {
    case 'Ata':
      return 'ata';
    case 'Certificado':
      return 'batismo';
    case 'Declaração':
      return 'declaracao';
    case 'Ofício':
      return 'oficio';
    default:
      return 'declaracao';
  }
};

const todayISO = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const formatDateBR = (iso?: string) => {
  if (!iso) return '___/___/____';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const buildFormattedContent = (
  templateId: DocumentTemplateId,
  v: Record<string, string>,
  churchName: string,
  churchCity: string
): { content: string; documentDate?: string; relatedPerson?: string } => {
  const church = (churchName || 'Igreja').trim();
  const city = (churchCity || '').trim();

  switch (templateId) {
    case 'ata': {
      const dataBR = formatDateBR(v.dataReuniao);
      const horario = v.horario?.trim() ? `, às ${v.horario.trim()}` : '';
      const local = v.local?.trim() || (city ? `${church}, ${city}` : church);
      const pauta = v.pauta?.trim() || 'Assuntos administrativos e deliberações gerais.';
      const decisoes = v.decisoes?.trim() || 'Aprovados os encaminhamentos conforme consenso dos presentes.';
      const assinantes = [
        v.presidente?.trim() ? `Presidente/Dirigente: ${v.presidente.trim()}` : '',
        v.secretario?.trim() ? `Secretário(a): ${v.secretario.trim()}` : '',
      ].filter(Boolean);

      return {
        documentDate: v.dataReuniao || todayISO(),
        relatedPerson: v.presidente?.trim() || v.secretario?.trim() || '',
        content: [
          `Aos ${dataBR}${horario}, reuniram-se os membros da diretoria e liderança da ${church}, no local ${local}, para tratar da seguinte pauta:`,
          '',
          `Pauta / Assuntos tratados:\n${pauta}`,
          '',
          `Deliberações / Decisões:\n${decisoes}`,
          '',
          `Nada mais havendo a tratar, lavrou-se a presente ata que vai assinada pelos responsáveis.`,
          ...(assinantes.length ? ['', ...assinantes] : []),
        ].join('\n'),
      };
    }

    case 'batismo': {
      const nome = v.nome?.trim() || '__________________________';
      const dataBR = formatDateBR(v.dataBatismo);
      const local = v.local?.trim() || (city ? `${church}, ${city}` : church);
      const pastor = v.pastor?.trim();
      const testemunhas = v.testemunhas?.trim();

      return {
        documentDate: v.dataBatismo || todayISO(),
        relatedPerson: v.nome?.trim() || '',
        content: [
          `Certificamos, para os devidos fins, que ${nome} foi batizado(a) nas águas em ${dataBR}, segundo o mandamento bíblico (Mateus 28:19), em cerimônia realizada em ${local}.`,
          pastor ? `\nCerimônia celebrada por: ${pastor}.` : '',
          testemunhas ? `Testemunhas: ${testemunhas}.` : '',
          '',
          'Que a graça e a paz do Senhor Jesus Cristo permaneçam sempre sobre sua vida.',
        ]
          .filter((l, i, arr) => !(l === '' && arr[i - 1] === ''))
          .join('\n'),
      };
    }

    case 'apresentacao': {
      const crianca = v.nomeCrianca?.trim() || '__________________________';
      const nascimentoBR = formatDateBR(v.dataNascimento);
      const apresentacaoBR = formatDateBR(v.dataApresentacao);
      const genero = v.sexo === 'F' ? 'filha' : 'filho';
      const pais = [v.nomePai?.trim(), v.nomeMae?.trim()].filter(Boolean);
      const paisTexto =
        pais.length === 2
          ? `${pais[0]} e ${pais[1]}`
          : pais.length === 1
            ? pais[0]
            : '__________________________';
      const pastor = v.pastor?.trim();

      return {
        documentDate: v.dataApresentacao || todayISO(),
        relatedPerson: v.nomeCrianca?.trim() || '',
        content: [
          `Certificamos que a criança ${crianca}, nascida em ${nascimentoBR}, ${genero} de ${paisTexto}, foi apresentada ao Senhor em culto solene realizado em ${apresentacaoBR}, na ${church}${city ? `, ${city}` : ''}.`,
          pastor ? `\nApresentação conduzida por: ${pastor}.` : '',
          '',
          '"Ensina a criança no caminho em que deve andar, e ainda quando for velho não se desviará dele." (Provérbios 22:6)',
        ]
          .filter((l, i, arr) => !(l === '' && arr[i - 1] === ''))
          .join('\n'),
      };
    }

    case 'casamento': {
      const noivo = v.nomeNoivo?.trim() || '__________________________';
      const noiva = v.nomeNoiva?.trim() || '__________________________';
      const dataBR = formatDateBR(v.dataCasamento);
      const local = v.local?.trim() || (city ? `${church}, ${city}` : church);
      const celebrante = v.celebrante?.trim();
      const testemunhas = v.testemunhas?.trim();

      return {
        documentDate: v.dataCasamento || todayISO(),
        relatedPerson: v.nomeNoivo?.trim() && v.nomeNoiva?.trim()
          ? `${v.nomeNoivo.trim()} e ${v.nomeNoiva.trim()}`
          : v.nomeNoivo?.trim() || v.nomeNoiva?.trim() || '',
        content: [
          `Certificamos que ${noivo} e ${noiva} uniram-se em santo matrimônio diante de Deus e da igreja em ${dataBR}, em cerimônia realizada em ${local}.`,
          celebrante ? `\nCelebrante: ${celebrante}.` : '',
          testemunhas ? `Testemunhas / Padrinhos: ${testemunhas}.` : '',
          '',
          '"Assim já não são mais dois, mas uma só carne. Portanto, o que Deus ajuntou não o separe o homem." (Mateus 19:6)',
        ]
          .filter((l, i, arr) => !(l === '' && arr[i - 1] === ''))
          .join('\n'),
      };
    }

    case 'declaracao': {
      const nome = v.nome?.trim() || '__________________________';
      const documento = v.documento?.trim();
      const cargo = v.cargo?.trim();
      const finalidade = v.finalidade?.trim();
      const dataBR = formatDateBR(v.dataEmissao);

      const docTrecho = documento ? `, portador(a) do documento ${documento},` : '';
      const cargoTrecho = cargo ? `, exercendo a função de ${cargo}` : '';
      const finalidadeTrecho = finalidade ? ` A presente declaração é emitida para fins de ${finalidade}.` : '';

      return {
        documentDate: v.dataEmissao || todayISO(),
        relatedPerson: v.nome?.trim() || '',
        content: [
          `Declaramos, para os devidos fins e a quem possa interessar, que ${nome}${docTrecho} é membro em plena comunhão da ${church}${city ? `, situada em ${city}` : ''}${cargoTrecho}, mantendo conduta cristã exemplar e participação ativa nas atividades desta congregação.${finalidadeTrecho}`,
          '',
          `Por ser verdade, firmamos a presente declaração em ${dataBR}.`,
        ].join('\n'),
      };
    }

    case 'oficio': {
      const dataBR = formatDateBR(v.dataOficio);
      const destinatario = v.destinatario?.trim() || 'A quem possa interessar';
      const assunto = v.assunto?.trim() || 'Comunicado Institucional';
      const mensagem = v.mensagem?.trim() || 'Encaminhamos a presente solicitação para vossa apreciação.';
      const assinante = v.assinante?.trim();

      return {
        documentDate: v.dataOficio || todayISO(),
        relatedPerson: v.destinatario?.trim() || '',
        content: [
          `${city ? `${city}, ` : ''}${dataBR}`,
          '',
          `À ${destinatario}`,
          `Assunto: ${assunto}`,
          '',
          'Prezados Senhores,',
          '',
          `A ${church} vem, respeitosamente, por meio deste, ${mensagem}`,
          '',
          'Colocamo-nos à disposição para quaisquer esclarecimentos adicionais.',
          '',
          'Atenciosamente,',
          ...(assinante ? ['', assinante] : []),
        ].join('\n'),
      };
    }
  }
};

interface DocumentDataModalProps {
  open: boolean;
  templateId: DocumentTemplateId;
  onTemplateChange: (next: DocumentTemplateId) => void;
  values: Record<string, string>;
  churchName: string;
  churchCity: string;
  onClose: () => void;
  onApply: (payload: {
    templateId: DocumentTemplateId;
    values: Record<string, string>;
    content: string;
    title: string;
    documentDate?: string;
    relatedPerson?: string;
    category: DocCategory;
  }) => void;
}

const inputCls =
  'w-full h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-indigo-500 outline-none';
const labelCls =
  'block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1';

export default function DocumentDataModal({
  open,
  templateId,
  onTemplateChange,
  values,
  churchName,
  churchCity,
  onClose,
  onApply,
}: DocumentDataModalProps) {
  const [localValues, setLocalValues] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      const today = todayISO();
      setLocalValues({
        dataReuniao: today,
        dataBatismo: today,
        dataApresentacao: today,
        dataCasamento: today,
        dataEmissao: today,
        dataOficio: today,
        sexo: 'M',
        ...values,
      });
    }
  }, [open, values]);

  const setField = (key: string, val: string) => {
    setLocalValues((prev) => ({ ...prev, [key]: val }));
  };

  const spec = DOCUMENT_FORM_SPECS.find((s) => s.id === templateId) || DOCUMENT_FORM_SPECS[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = buildFormattedContent(templateId, localValues, churchName, churchCity);
    onApply({
      templateId,
      values: localValues,
      content: result.content,
      title: spec.defaultTitle,
      documentDate: result.documentDate,
      relatedPerson: result.relatedPerson,
      category: spec.category,
    });
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[280] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.16 }}
            className="w-full max-w-[500px] max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
          >
            {/* Gradient Header */}
            <div className="relative h-20 bg-gradient-to-br from-violet-600 via-indigo-600 to-blue-600 px-5 py-3.5 flex items-center justify-between overflow-hidden shrink-0">
              <FileText className="absolute -right-3 -top-3 w-24 h-24 text-white/10 rotate-12 pointer-events-none" />
              <div className="relative z-10 min-w-0">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white/80">
                  <Sparkles className="w-3 h-3" />
                  Formulário · {spec.label}
                </span>
                <h3 className="text-base font-bold text-white leading-tight mt-0.5 truncate">
                  Preencher Dados do Documento
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="relative z-10 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Template Switcher */}
            <div className="px-4 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5 shrink-0">
              {DOCUMENT_FORM_SPECS.map((item) => {
                const active = item.id === templateId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTemplateChange(item.id)}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 hover:text-indigo-600 dark:hover:text-indigo-400'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Dynamic Form Body */}
            <form onSubmit={handleSubmit} className="p-4 space-y-3 overflow-y-auto scrollbar-hide">
              {templateId === 'ata' && (
                <>
                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-6">
                      <label className={labelCls}>Data da Reunião *</label>
                      <ModernDatePicker
                        value={localValues.dataReuniao || ''}
                        onChange={(v) => setField('dataReuniao', v)}
                        required
                        className="h-9"
                      />
                    </div>
                    <div className="col-span-6">
                      <label className={labelCls}>Horário</label>
                      <input
                        type="text"
                        value={localValues.horario || ''}
                        onChange={(e) => setField('horario', e.target.value)}
                        placeholder="Ex: 19h30"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Local da Reunião</label>
                    <input
                      type="text"
                      value={localValues.local || ''}
                      onChange={(e) => setField('local', e.target.value)}
                      placeholder={churchCity ? `${churchName}, ${churchCity}` : churchName}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Pauta / Assuntos Tratados</label>
                    <textarea
                      rows={3}
                      value={localValues.pauta || ''}
                      onChange={(e) => setField('pauta', e.target.value)}
                      placeholder="1. Abertura e oração&#10;2. Assuntos financeiros&#10;3. Próximos eventos"
                      className="w-full p-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-indigo-500 outline-none resize-y"
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Deliberações / Decisões</label>
                    <textarea
                      rows={2}
                      value={localValues.decisoes || ''}
                      onChange={(e) => setField('decisoes', e.target.value)}
                      placeholder="O que ficou decidido na reunião..."
                      className="w-full p-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-indigo-500 outline-none resize-y"
                    />
                  </div>
                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-6">
                      <label className={labelCls}>Presidente / Dirigente</label>
                      <input
                        type="text"
                        value={localValues.presidente || ''}
                        onChange={(e) => setField('presidente', e.target.value)}
                        placeholder="Nome do responsável"
                        className={inputCls}
                      />
                    </div>
                    <div className="col-span-6">
                      <label className={labelCls}>Secretário(a)</label>
                      <input
                        type="text"
                        value={localValues.secretario || ''}
                        onChange={(e) => setField('secretario', e.target.value)}
                        placeholder="Nome do(a) secretário(a)"
                        className={inputCls}
                      />
                    </div>
                  </div>
                </>
              )}

              {templateId === 'batismo' && (
                <>
                  <div>
                    <label className={labelCls}>Nome Completo do Batizando *</label>
                    <input
                      type="text"
                      required
                      value={localValues.nome || ''}
                      onChange={(e) => setField('nome', e.target.value)}
                      placeholder="Digite o nome completo"
                      className={inputCls}
                    />
                  </div>
                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-5">
                      <label className={labelCls}>Data do Batismo *</label>
                      <ModernDatePicker
                        value={localValues.dataBatismo || ''}
                        onChange={(v) => setField('dataBatismo', v)}
                        required
                        className="h-9"
                      />
                    </div>
                    <div className="col-span-7">
                      <label className={labelCls}>Pastor / Celebrante</label>
                      <input
                        type="text"
                        value={localValues.pastor || ''}
                        onChange={(e) => setField('pastor', e.target.value)}
                        placeholder="Nome do pastor"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Local / Igreja</label>
                    <input
                      type="text"
                      value={localValues.local || ''}
                      onChange={(e) => setField('local', e.target.value)}
                      placeholder={churchCity ? `${churchName}, ${churchCity}` : churchName}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Testemunhas (opcional)</label>
                    <input
                      type="text"
                      value={localValues.testemunhas || ''}
                      onChange={(e) => setField('testemunhas', e.target.value)}
                      placeholder="Ex: Nome 1 e Nome 2"
                      className={inputCls}
                    />
                  </div>
                </>
              )}

              {templateId === 'apresentacao' && (
                <>
                  <div>
                    <label className={labelCls}>Nome da Criança *</label>
                    <input
                      type="text"
                      required
                      value={localValues.nomeCrianca || ''}
                      onChange={(e) => setField('nomeCrianca', e.target.value)}
                      placeholder="Nome completo da criança"
                      className={inputCls}
                    />
                  </div>
                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-5">
                      <label className={labelCls}>Data de Nascimento *</label>
                      <ModernDatePicker
                        value={localValues.dataNascimento || ''}
                        onChange={(v) => setField('dataNascimento', v)}
                        required
                        className="h-9"
                      />
                    </div>
                    <div className="col-span-4">
                      <label className={labelCls}>Apresentação *</label>
                      <ModernDatePicker
                        value={localValues.dataApresentacao || ''}
                        onChange={(v) => setField('dataApresentacao', v)}
                        required
                        className="h-9"
                      />
                    </div>
                    <div className="col-span-3">
                      <label className={labelCls}>Sexo</label>
                      <select
                        value={localValues.sexo || 'M'}
                        onChange={(e) => setField('sexo', e.target.value)}
                        className="w-full h-9 px-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-indigo-500 outline-none"
                      >
                        <option value="M">Menino</option>
                        <option value="F">Menina</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-6">
                      <label className={labelCls}>Nome do Pai</label>
                      <input
                        type="text"
                        value={localValues.nomePai || ''}
                        onChange={(e) => setField('nomePai', e.target.value)}
                        placeholder="Nome completo do pai"
                        className={inputCls}
                      />
                    </div>
                    <div className="col-span-6">
                      <label className={labelCls}>Nome da Mãe</label>
                      <input
                        type="text"
                        value={localValues.nomeMae || ''}
                        onChange={(e) => setField('nomeMae', e.target.value)}
                        placeholder="Nome completo da mãe"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Pastor / Celebrante</label>
                    <input
                      type="text"
                      value={localValues.pastor || ''}
                      onChange={(e) => setField('pastor', e.target.value)}
                      placeholder="Nome do pastor"
                      className={inputCls}
                    />
                  </div>
                </>
              )}

              {templateId === 'casamento' && (
                <>
                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-6">
                      <label className={labelCls}>Nome do Noivo *</label>
                      <input
                        type="text"
                        required
                        value={localValues.nomeNoivo || ''}
                        onChange={(e) => setField('nomeNoivo', e.target.value)}
                        placeholder="Nome completo"
                        className={inputCls}
                      />
                    </div>
                    <div className="col-span-6">
                      <label className={labelCls}>Nome da Noiva *</label>
                      <input
                        type="text"
                        required
                        value={localValues.nomeNoiva || ''}
                        onChange={(e) => setField('nomeNoiva', e.target.value)}
                        placeholder="Nome completo"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-5">
                      <label className={labelCls}>Data da Cerimônia *</label>
                      <ModernDatePicker
                        value={localValues.dataCasamento || ''}
                        onChange={(v) => setField('dataCasamento', v)}
                        required
                        className="h-9"
                      />
                    </div>
                    <div className="col-span-7">
                      <label className={labelCls}>Celebrante / Pastor</label>
                      <input
                        type="text"
                        value={localValues.celebrante || ''}
                        onChange={(e) => setField('celebrante', e.target.value)}
                        placeholder="Nome do pastor"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Local da Cerimônia</label>
                    <input
                      type="text"
                      value={localValues.local || ''}
                      onChange={(e) => setField('local', e.target.value)}
                      placeholder={churchCity ? `${churchName}, ${churchCity}` : churchName}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Testemunhas / Padrinhos</label>
                    <input
                      type="text"
                      value={localValues.testemunhas || ''}
                      onChange={(e) => setField('testemunhas', e.target.value)}
                      placeholder="Ex: Nome 1 e Nome 2"
                      className={inputCls}
                    />
                  </div>
                </>
              )}

              {templateId === 'declaracao' && (
                <>
                  <div>
                    <label className={labelCls}>Nome Completo do Membro *</label>
                    <input
                      type="text"
                      required
                      value={localValues.nome || ''}
                      onChange={(e) => setField('nome', e.target.value)}
                      placeholder="Digite o nome completo"
                      className={inputCls}
                    />
                  </div>
                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-6">
                      <label className={labelCls}>CPF / RG</label>
                      <input
                        type="text"
                        value={localValues.documento || ''}
                        onChange={(e) => setField('documento', e.target.value)}
                        placeholder="000.000.000-00"
                        className={inputCls}
                      />
                    </div>
                    <div className="col-span-6">
                      <label className={labelCls}>Data da Emissão *</label>
                      <ModernDatePicker
                        value={localValues.dataEmissao || ''}
                        onChange={(v) => setField('dataEmissao', v)}
                        required
                        className="h-9"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-6">
                      <label className={labelCls}>Cargo / Função</label>
                      <input
                        type="text"
                        value={localValues.cargo || ''}
                        onChange={(e) => setField('cargo', e.target.value)}
                        placeholder="Ex: Diácono, Líder..."
                        className={inputCls}
                      />
                    </div>
                    <div className="col-span-6">
                      <label className={labelCls}>Finalidade (opcional)</label>
                      <input
                        type="text"
                        value={localValues.finalidade || ''}
                        onChange={(e) => setField('finalidade', e.target.value)}
                        placeholder="Ex: trabalho, escola..."
                        className={inputCls}
                      />
                    </div>
                  </div>
                </>
              )}

              {templateId === 'oficio' && (
                <>
                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-5">
                      <label className={labelCls}>Data do Ofício *</label>
                      <ModernDatePicker
                        value={localValues.dataOficio || ''}
                        onChange={(v) => setField('dataOficio', v)}
                        required
                        className="h-9"
                      />
                    </div>
                    <div className="col-span-7">
                      <label className={labelCls}>Destinatário / Órgão *</label>
                      <input
                        type="text"
                        required
                        value={localValues.destinatario || ''}
                        onChange={(e) => setField('destinatario', e.target.value)}
                        placeholder="Ex: Prefeitura, Empresa, Escola..."
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Assunto *</label>
                    <input
                      type="text"
                      required
                      value={localValues.assunto || ''}
                      onChange={(e) => setField('assunto', e.target.value)}
                      placeholder="Ex: Solicitação de uso de espaço"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Solicitação / Mensagem *</label>
                    <textarea
                      rows={3}
                      required
                      value={localValues.mensagem || ''}
                      onChange={(e) => setField('mensagem', e.target.value)}
                      placeholder="Descreva a solicitação ou comunicado..."
                      className="w-full p-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-1 focus:ring-indigo-500 outline-none resize-y"
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Quem Assina (Nome / Cargo)</label>
                    <input
                      type="text"
                      value={localValues.assinante || ''}
                      onChange={(e) => setField('assinante', e.target.value)}
                      placeholder="Ex: Pr. João Silva — Presidente"
                      className={inputCls}
                    />
                  </div>
                </>
              )}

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
                  className="h-9 px-5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm inline-flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Aplicar no Documento</span>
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
