import React, { useState, useEffect, useRef } from 'react';
import { ModernColorPicker } from '../ui/ModernColorPicker';
import { 
  Award, 
  Printer, 
  Settings2, 
  Type, 
  Image as ImageIcon,
  User,
  Calendar,
  Search,
  Check,
  ChevronRight,
  Palette,
  FileText,
  RotateCcw,
  Sparkles,
  PanelLeftClose,
  PanelLeftOpen,
  Globe
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { db, auth } from '../../lib/firebase';
import { collection, query, onSnapshot, getDocs, doc, where } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { GoogleGenAI } from "@google/genai";
import { openPrintPreview, buildStyledDocumentHtml } from '../../lib/printPreviewStore';
import { CARGOS } from '../../lib/member-types';
import { ImageLinksTab, type QuickSearchPreset } from './envelope/components/ImageLinksTab';


interface CertificateConfig {
  fontFamily: string;
  fontSizeTitle: number;
  fontSizeBody: number;
  fontColor: string;
  titleColor: string;
  backgroundImage: string;
  showBorder: boolean;
  borderColor: string;
  signature1Label: string;
  signature2Label: string;
  offsetX: number;
  offsetY: number;
}

const FONT_OPTIONS = [
  { id: 'serif', name: 'Serif (Clássico)', value: 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif' },
  { id: 'sans', name: 'Sans (Moderno)', value: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' },
  { id: 'mono', name: 'Mono (Técnico)', value: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace' },
  { id: 'great-vibes', name: 'Great Vibes (Cursiva)', value: '"Great Vibes", cursive' },
  { id: 'cinzel', name: 'Cinzel (Decorativo)', value: '"Cinzel", serif' },
  { id: 'playfair', name: 'Playfair (Elegante)', value: '"Playfair Display", serif' },
];

const DEFAULT_CHURCH_NAME = 'IGREJA EVANGÉLICA ASSEMBLEIA DE DEUS ALIANÇA EM CRISTO';

const CERTIFICATE_IMAGE_PRESETS: readonly QuickSearchPreset[] = [
  {
    id: 'cert-apresentacao',
    label: 'Apresentação de Bebê',
    pt: 'fundo certificado elegante claro pastel floral suave horizontal',
    en: 'diploma certificate soft light pastel gold border floral background landscape',
    hint: 'Tons suaves e delicados para certificado de apresentação de bebê',
  },
  {
    id: 'cert-batismo',
    label: 'Batismo nas Águas',
    pt: 'fundo certificado água azul clara raios de luz pomba paz horizontal',
    en: 'christian baptism water light rays white dove soft blue certificate background landscape',
    hint: 'Águas tranquilas, luz celestial e pomba para batismo',
  },
  {
    id: 'cert-obreiro',
    label: 'Consagração de Obreiro',
    pt: 'fundo certificado clássico mármore branco moldura dourada elegante horizontal',
    en: 'luxury diploma certificate white marble gold ornate frame background landscape',
    hint: 'Mármore claro com detalhes dourados solenes para consagração',
  },
  {
    id: 'cert-curso',
    label: 'Cursos e Seminários',
    pt: 'fundo certificado acadêmico pergaminho claro moldura dourada horizontal',
    en: 'academic certificate parchment paper clean minimal gold border background landscape',
    hint: 'Textura clássica de diploma/pergaminho claro com espaço para texto',
  },
];

const CATEGORIES = [
  { 
    id: 'apresentacao', 
    name: 'Apresentação de Bebê',
    icon: User,
    defaultTitle: 'Certificado de Apresentação',
    defaultBody: 'Pelo presente certificado, fazemos saber que [NOME], nascido(a) em [DATA_NASC], filho(a) de [PAIS], foi apresentado(a) ao Senhor Deus, em conformidade com as Sagradas Escrituras, para receber a bênção divina e a dedicação de sua vida ao serviço cristão.',
    defaultFooter: '"Ensina a criança no caminho em que deve andar, e, ainda quando estiver velho, não se desviará dele."',
    defaultFooterRef: 'Provérbios 22:6',
    fields: ['dataNasc', 'pais']
  },
  { 
    id: 'batismo', 
    name: 'Batismo nas Águas',
    icon: Award,
    defaultTitle: 'Certificado de Batismo',
    defaultBody: 'Certificamos que [NOME], tendo professado sua fé pública no Senhor Jesus Cristo como seu único e suficiente Salvador, foi batizado(a) nas águas em nome do Pai, do Filho e do Espírito Santo, em cumprimento ao ordenamento bíblico.',
    defaultFooter: '"Quem crer e for batizado será salvo."',
    defaultFooterRef: 'Marcos 16:16',
    fields: []
  },
  { 
    id: 'obreiro', 
    name: 'Consagração de Obreiro',
    icon: Award,
    defaultTitle: 'Certificado de Consagração',
    defaultBody: 'Certificamos que [NOME] foi devidamente consagrado(a) ao cargo de [CARGO] nesta instituição religiosa, após ter demonstrado chamado ministerial, fidelidade doutrinária e testemunho cristão íntegro para o exercício do santo ministério.',
    defaultFooter: '"Procura apresentar-te a Deus aprovado, como obreiro que não tem de que se envergonhar."',
    defaultFooterRef: '2 Timóteo 2:15',
    fields: ['cargo']
  },
  { 
    id: 'curso', 
    name: 'Cursos e Seminários',
    icon: Award,
    defaultTitle: 'Certificado de Conclusão',
    defaultBody: 'Certificamos que [NOME] concluiu com aproveitamento o curso de [CURSO], realizado no período de [PERIODO], com carga horária total de [CARGA_HORARIA], cumprindo todos os requisitos acadêmicos e práticos exigidos.',
    defaultFooter: '"Aperfeiçoando os santos para a obra do ministério."',
    defaultFooterRef: 'Efésios 4:12',
    fields: ['curso', 'periodo', 'cargaHoraria']
  },
];

export default function Certificado() {
  const { user } = useAuth();
  const [churchData, setChurchData] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedMember, setSelectedMember] = useState<any>(null);
  const [manualName, setManualName] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [isGenerating, setIsGenerating] = useState(false);
  
  // State for variables/placeholders
  const [vars, setVars] = useState({
    cargo: '',
    dataNasc: '',
    pais: '',
    curso: '',
    periodo: '',
    cargaHoraria: '',
  });

  // State for config
  const [config, setConfig] = useState<CertificateConfig>({
    fontFamily: 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
    fontSizeTitle: 40,
    fontSizeBody: 18,
    fontColor: '#000000',
    titleColor: '#000000',
    backgroundImage: '',
    showBorder: false,
    borderColor: '#B8860B',
    signature1Label: 'Pastor Presidente',
    signature2Label: 'Secretário(a)',
    offsetX: 0,
    offsetY: 0,
  });

  // State for text content
  const [content, setContent] = useState({
    title: category.defaultTitle,
    body: category.defaultBody,
    footer: category.defaultFooter,
    footerRef: category.defaultFooterRef,
    date: new Date().toLocaleDateString('pt-BR'),
    location: '',
  });
  const [customCargoMode, setCustomCargoMode] = useState(false);

  const [activeView, setActiveView] = useState<'editor' | 'imagens8k'>('editor');
  const [isConfigOpen, setIsConfigOpen] = useState(true);
  const [previewScale, setPreviewScale] = useState(0.75);

  const certificateRef = useRef<HTMLDivElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);

  // Exact A4 landscape dimensions in CSS pixels (297mm x 210mm at 96dpi)
  const CERT_WIDTH = 1122.52;
  const CERT_HEIGHT = 793.7;

  useEffect(() => {
    if (activeView !== 'editor') return;
    const el = previewContainerRef.current;
    if (!el) return;

    const updateScale = () => {
      const rect = el.getBoundingClientRect();
      const padX = 32;
      const padY = 24;
      const availW = Math.max(200, rect.width - padX);
      const availH = Math.max(150, rect.height - padY);
      const nextScale = Math.min(availW / CERT_WIDTH, availH / CERT_HEIGHT, 1);
      setPreviewScale(nextScale);
    };

    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    window.addEventListener('resize', updateScale);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, [isConfigOpen, activeView]);

  useEffect(() => {
    if (!user) return;

    // Load church data
    if (!user) return;
    const churchRef = doc(db, 'church_data', user.uid);
    const unsubChurch = onSnapshot(churchRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setChurchData(data);
        setContent(prev => ({ 
          ...prev, 
          location: data.city || prev.location 
        }));
      }
    });

    // Load members
    const membersQuery = query(collection(db, 'members'), where('userId', '==', user.uid));
    getDocs(membersQuery).then((snap) => {
      const docs = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      console.log('Members found:', docs.length);
      setMembers(docs);
      setLoading(false);
    }).catch(err => {
      console.error('Error loading members:', err);
      setLoading(false);
    });

    return () => unsubChurch();
  }, [user]);

  useEffect(() => {
    // Reset defaults when category changes
    setContent(prev => ({
      ...prev,
      title: category.defaultTitle,
      body: category.defaultBody,
      footer: category.defaultFooter,
      footerRef: category.defaultFooterRef,
    }));
  }, [category]);

  const handleAISuggest = async () => {
    const apiKey = typeof process !== 'undefined' ? process.env.GEMINI_API_KEY : '';
    if (!apiKey) {
      alert('Configuração de IA não disponível.');
      return;
    }

    try {
      setIsGenerating(true);
      const ai = new GoogleGenAI({ apiKey });

      const prompt = `Atuação: Você é um especialista em design de documentos eclesiásticos e acadêmicos. 
      Sua função é gerar o conteúdo textual solene para um certificado.
      
      Categoria: ${category.name}
      Membro selecionado: ${selectedMember?.nome || 'NOME_EXEMPLO'}
      Igreja: ${churchData?.socialName || 'Igreja Evangélica'}
      
      Instruções:
      1. Retorne um texto solene, bíblico e profissional.
      2. Use placeholders [NOME], [CARGO], [DATA_NASC], [PAIS] se aplicável.
      3. O resultado deve ser apenas o corpo do texto, sem introduções.
      
      Estrutura esperada: O texto deve ser formal e adequado para a categoria ${category.id}.`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
      });
      
      const text = response.text;
      
      if (text) {
        setContent(prev => ({ ...prev, body: text.trim() }));
      }
    } catch (error) {
      console.error('Erro na IA:', error);
    } finally {
      setIsGenerating(false);
    }
  };

  const replacePlaceholders = (text: string) => {
    let result = text;
    // Prioritize manual name over selected member
    const targetName = manualName || selectedMember?.nome || '________________________';
    
    result = result.replace(/\[NOME\]/g, targetName);
    
    // Use manual vars if present, otherwise member data or default placeholders
    const targetCargo = vars.cargo || selectedMember?.cargo || '________________________';
    const targetDataNasc = vars.dataNasc || selectedMember?.dataNascimento || '__/__/____';
    
    let parents = vars.pais;
    if (!parents && selectedMember) {
      parents = `${selectedMember.nomePai || '________________'} e ${selectedMember.nomeMae || '________________'}`;
    }
    if (!parents) parents = '________________ e ________________';

    result = result.replace(/\[CARGO\]/g, targetCargo);
    result = result.replace(/\[DATA_NASC\]/g, targetDataNasc);
    result = result.replace(/\[PAIS\]/g, parents);
    
    // Generic placeholders from vars
    result = result.replace(/\[DATA\]/g, content.date);
    result = result.replace(/\[LÍDER\]/g, churchData?.pastorPresident || 'Pastor Presidente');
    result = result.replace(/\[CURSO\]/g, vars.curso || 'Nome do Curso');
    result = result.replace(/\[PERIODO\]/g, vars.periodo || 'Data de Início a Data de Fim');
    result = result.replace(/\[CARGA_HORARIA\]/g, vars.cargaHoraria || 'XX Horas');
    
    return result;
  };

  const handlePrint = () => {
    const printContent = certificateRef.current;
    if (!printContent) return;

    const recipient = manualName || selectedMember?.nome || 'Certificado';
    const html = buildStyledDocumentHtml(
      `Certificado - ${recipient}`,
      `<div class="cert-viewport">
        <div class="cert-sheet" id="cert-sheet">
          ${printContent.outerHTML}
        </div>
      </div>
      <script>
        (function () {
          var W = ${CERT_WIDTH};
          var H = ${CERT_HEIGHT};
          function fit() {
            var el = document.getElementById('cert-sheet');
            if (!el) return;
            var vw = Math.max(200, window.innerWidth - 28);
            var vh = Math.max(150, window.innerHeight - 28);
            var scale = Math.min(vw / W, vh / H, 1);
            el.style.transform = 'scale(' + scale + ')';
          }
          window.addEventListener('beforeprint', function () {
            var el = document.getElementById('cert-sheet');
            if (el) el.style.transform = 'none';
          });
          window.addEventListener('afterprint', fit);
          window.addEventListener('resize', fit);
          window.addEventListener('load', fit);
          fit();
          setTimeout(fit, 120);
        })();
      </script>`,
      `
      * { box-sizing: border-box; }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        width: 100%;
        height: 100%;
        overflow: hidden !important;
        background: #e2e8f0 !important;
        -webkit-font-smoothing: antialiased;
      }
      .cert-viewport {
        width: 100vw;
        height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        box-sizing: border-box;
        background: #e2e8f0;
      }
      .cert-sheet {
        width: ${CERT_WIDTH}px;
        height: ${CERT_HEIGHT}px;
        background: #ffffff;
        box-shadow: 0 18px 45px rgba(15, 23, 42, 0.22);
        transform-origin: center center;
        overflow: hidden;
        flex-shrink: 0;
        position: relative;
      }
      .cert-root {
        width: 100%;
        height: 100%;
        padding: 48px;
        background-color: #ffffff;
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: space-between;
        overflow: hidden;
        box-sizing: border-box;
      }
      .cert-border-outer {
        position: absolute;
        inset: 16px;
        pointer-events: none;
        z-index: 5;
      }
      .cert-border-inner {
        position: absolute;
        inset: 4px;
        pointer-events: none;
      }
      .cert-watermark {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        opacity: 0.04;
        z-index: 0;
        overflow: hidden;
      }
      .cert-watermark-img {
        width: 520px !important;
        height: 520px !important;
        max-width: 68% !important;
        max-height: 68% !important;
        object-fit: contain !important;
        display: block;
      }
      .cert-content {
        width: 88%;
        height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: space-between;
        position: relative;
        z-index: 10;
        padding: 16px 0;
        box-sizing: border-box;
      }
      .cert-header {
        width: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        padding-top: 24px;
        text-align: center;
      }
      .cert-header-logo {
        height: 80px !important;
        width: auto !important;
        max-width: 180px !important;
        margin-bottom: 14px;
        object-fit: contain !important;
        display: block;
      }
      .cert-church-name {
        font-size: 16.5px;
        font-weight: 700;
        letter-spacing: 0.055em;
        text-transform: uppercase;
        margin: 0 0 4px;
        line-height: 1.3;
        white-space: nowrap;
      }
      .cert-ministry {
        font-size: 13px;
        font-weight: 500;
        opacity: 0.8;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        margin: 0;
      }
      .cert-title-wrap {
        text-align: center;
        width: 100%;
        margin-top: 12px;
      }
      .cert-title {
        font-weight: 700;
        letter-spacing: -0.02em;
        margin: 0;
        line-height: 1.15;
      }
      .cert-divider {
        height: 4px;
        width: 128px;
        background: rgba(217, 119, 6, 0.35);
        margin: 14px auto 0;
        border-radius: 999px;
      }
      .cert-body-wrap {
        text-align: center;
        width: 100%;
        margin-top: 24px;
        line-height: 1.65;
      }
      .cert-body {
        font-style: italic;
        margin: 0;
        line-height: 1.65;
      }
      .cert-date-wrap {
        text-align: center;
        width: 100%;
        margin-top: 20px;
      }
      .cert-date {
        font-weight: 700;
        font-size: 13px;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        opacity: 0.78;
        margin: 0;
      }
      .cert-signatures {
        width: 100%;
        display: flex;
        justify-content: space-around;
        align-items: flex-end;
        padding-bottom: 24px;
        margin-top: auto;
        gap: 32px;
      }
      .cert-sig-col {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-end;
        text-align: center;
      }
      .cert-sig-img {
        height: 76px !important;
        width: auto !important;
        max-width: 190px !important;
        margin-bottom: -14px;
        object-fit: contain !important;
        mix-blend-mode: multiply;
        display: block;
        pointer-events: none;
      }
      .cert-sig-spacer {
        height: 62px;
      }
      .cert-sig-line {
        width: 192px;
        border-top: 1px solid #0f172a;
        margin-bottom: 6px;
        position: relative;
        z-index: 1;
      }
      .cert-sig-name {
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        opacity: 0.7;
        min-height: 14px;
      }
      .cert-sig-role {
        font-size: 9px;
        font-weight: 500;
        opacity: 0.5;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        margin-top: 2px;
      }
      .cert-footer {
        text-align: center;
        width: 100%;
        padding-top: 12px;
        padding-bottom: 8px;
      }
      .cert-footer-text {
        font-size: 10px;
        font-weight: 500;
        font-style: italic;
        opacity: 0.65;
        width: 100%;
        border-top: 1px solid #e2e8f0;
        padding-top: 12px;
        margin: 0;
      }
      @media print {
        @page { size: A4 landscape; margin: 0; }
        html, body {
          width: 297mm !important;
          height: 210mm !important;
          margin: 0 !important;
          padding: 0 !important;
          overflow: hidden !important;
          background: #ffffff !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .cert-viewport {
          width: 297mm !important;
          height: 210mm !important;
          display: block !important;
          overflow: hidden !important;
          background: #ffffff !important;
        }
        .cert-sheet {
          width: 297mm !important;
          height: 210mm !important;
          transform: none !important;
          box-shadow: none !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          margin: 0 !important;
        }
        .cert-sheet > .cert-root {
          width: 297mm !important;
          height: 210mm !important;
        }
      }`
    );

    openPrintPreview({
      title: `Certificado - ${recipient}`,
      subtitle: 'Visualização A4 Paisagem ajustada à tela · Clique em Imprimir para enviar à impressora',
      html,
      orientation: 'landscape',
    });
  };

  const handleBackgroundUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setConfig(prev => ({ ...prev, backgroundImage: event.target?.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const filteredMembers = members.filter(m => 
    m.nome?.toLowerCase().includes(search.toLowerCase()) ||
    m.cpf?.includes(search)
  ).slice(0, 5);

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-50 dark:bg-transparent overflow-hidden">
      {/* Horizontal Header for Category Selection */}
      <div className="shrink-0 bg-white dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800/50 px-4 sm:px-5 py-3 flex items-center justify-between gap-2.5 z-30">
        <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
          <div className="w-9 h-9 bg-amber-600 rounded-xl flex items-center justify-center shadow-lg shadow-amber-600/20 shrink-0">
            <Award className="text-white w-4.5 h-4.5" />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {CATEGORIES.map((cat) => {
              const isSelected = activeView === 'editor' && category.id === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategory(cat);
                    setActiveView('editor');
                  }}
                  className={`shrink-0 flex items-center gap-1.5 px-2.5 py-2 rounded-xl border transition-all text-left whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? 'bg-amber-600/10 border-amber-500 text-amber-700 dark:text-amber-400 shadow-sm'
                      : 'bg-slate-50/50 dark:bg-slate-800/30 border-slate-200 dark:border-slate-700/50 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <cat.icon className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-amber-600' : 'text-slate-400'}`} />
                  <span className="text-[10.5px] font-black uppercase tracking-tight">{cat.name}</span>
                  {isSelected && (
                    <motion.div layoutId="activeCat" className="w-1.5 h-1.5 rounded-full bg-amber-600 ml-0.5 shrink-0" />
                  )}
                </button>
              );
            })}

            <div className="hidden sm:block h-6 w-px bg-slate-200 dark:bg-slate-700/70 mx-0.5 shrink-0" />

            <button
              type="button"
              onClick={() => setActiveView('imagens8k')}
              className={`shrink-0 flex items-center gap-1.5 px-2.5 py-2 rounded-xl border transition-all text-left whitespace-nowrap cursor-pointer ${
                activeView === 'imagens8k'
                  ? 'bg-sky-600/10 border-sky-500 text-sky-700 dark:text-sky-400 shadow-sm'
                  : 'bg-slate-50/50 dark:bg-slate-800/30 border-slate-200 dark:border-slate-700/50 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <Globe className={`w-3.5 h-3.5 shrink-0 ${activeView === 'imagens8k' ? 'text-sky-600' : 'text-slate-400'}`} />
              <span className="text-[10.5px] font-black uppercase tracking-tight">Imagens 8K</span>
              {activeView === 'imagens8k' && (
                <motion.div layoutId="activeCat" className="w-1.5 h-1.5 rounded-full bg-sky-600 ml-0.5 shrink-0" />
              )}
            </button>
          </div>
        </div>

        {activeView === 'imagens8k' ? (
          <button
            type="button"
            onClick={() => setActiveView('editor')}
            title="Voltar ao Certificado"
            aria-label="Voltar ao Certificado"
            className="w-10 h-10 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white rounded-xl flex items-center justify-center transition-all shadow-sm shrink-0 cursor-pointer"
          >
            <Award className="w-4.5 h-4.5" />
          </button>
        ) : (
          <button 
            type="button"
            onClick={handlePrint}
            title="Imprimir Certificado"
            aria-label="Imprimir Certificado"
            className="w-10 h-10 bg-amber-600 hover:bg-amber-700 text-white rounded-xl flex items-center justify-center transition-all shadow-lg shadow-amber-600/20 active:scale-95 shrink-0 cursor-pointer"
          >
            <Printer className="w-4.5 h-4.5" />
          </button>
        )}
      </div>

      {activeView === 'imagens8k' ? (
        <div
          className="envelope-studio-theme flex-1 overflow-y-auto p-4 sm:p-6"
          style={{ backgroundColor: 'var(--ui-canvas)' }}
        >
          <div className="max-w-6xl mx-auto">
            <ImageLinksTab
              quickPresets={CERTIFICATE_IMAGE_PRESETS}
              searchPlaceholder="Ex.: fundo certificado dourado mármore, batismo águas luz suave..."
              applySingleLabel="Aplicar como fundo"
              onApplySingle={(url) => {
                setConfig(prev => ({ ...prev, backgroundImage: url }));
                setActiveView('editor');
              }}
            />
          </div>
        </div>
      ) : (
      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* Left: Form or slim collapsed rail matching official sidebar */}
        {!isConfigOpen ? (
          <div className="w-11 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/20 flex flex-col items-center py-3 gap-3">
            <button
              type="button"
              onClick={() => setIsConfigOpen(true)}
              className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400 flex items-center justify-center transition-colors cursor-pointer"
              title="Expandir configurações"
              aria-label="Expandir configurações"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsConfigOpen(true)}
              className="w-8 h-8 rounded-lg text-amber-600/80 hover:bg-amber-500/10 flex items-center justify-center transition-colors cursor-pointer"
              title="Painel de Configurações"
            >
              <Settings2 className="w-4 h-4" />
            </button>
          </div>
        ) : (
        <div className="w-80 xl:w-96 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/20 overflow-y-auto scrollbar-hide p-5 space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <span className="text-[10px] font-black text-slate-500 uppercase tracking-[0.18em] flex items-center gap-1.5">
              <Settings2 className="w-3.5 h-3.5 text-amber-600" /> Painel de Configurações
            </span>
            <button
              type="button"
              onClick={() => setIsConfigOpen(false)}
              className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
              title="Recolher painel"
              aria-label="Recolher painel"
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
          </div>
          
          {/* Unified Name Input */}
          <div className="space-y-4">
            <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] flex items-center gap-2">
              <User className="w-3 h-3" /> Nome do Certificado
            </h3>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Escolha um membro ou digite um nome..." 
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setManualName(e.target.value);
                  if (selectedMember) setSelectedMember(null);
                }}
                className="w-full bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 focus:border-amber-500/50 rounded-xl py-3 pl-10 pr-4 text-sm text-slate-900 dark:text-white transition-all outline-none"
              />
            </div>
            
            {search && !selectedMember && filteredMembers.length > 0 && (
              <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-700">
                {filteredMembers.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => {
                      setSelectedMember(m);
                      setManualName(m.nome);
                      setSearch(m.nome);
                      setVars(prev => ({
                        ...prev,
                        cargo: m.cargo || '',
                        dataNasc: m.dataNascimento || '',
                        pais: m.nomePai && m.nomeMae ? `${m.nomePai} e ${m.nomeMae}` : prev.pais
                      }));
                    }}
                    className="w-full p-3 text-left hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors flex items-center gap-3"
                  >
                    <div className="w-8 h-8 rounded-full bg-amber-500/10 flex items-center justify-center">
                      <User className="w-4 h-4 text-amber-600" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{m.nome}</div>
                      <div className="text-[10px] text-slate-500">{m.cargo || 'Membro'}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Config Controls */}
          <div className="space-y-6">
            <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] flex items-center gap-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <Settings2 className="w-3 h-3" /> Configurações de Estilo
            </h3>
            
            <div className="space-y-4">
              {/* Font Family */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-tight ml-1">Tipografia</label>
                <select 
                  value={config.fontFamily}
                  onChange={(e) => setConfig(prev => ({ ...prev, fontFamily: e.target.value }))}
                  className="w-full bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-lg py-2 px-3 text-xs font-bold outline-none"
                >
                  {FONT_OPTIONS.map((f) => (
                    <option key={f.id} value={f.value} style={{ fontFamily: f.value }}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Sizes & Color */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-tight ml-1">Tam. Título ({config.fontSizeTitle}px)</label>
                  <input 
                    type="range" min="20" max="80" value={config.fontSizeTitle}
                    onChange={(e) => setConfig(prev => ({ ...prev, fontSizeTitle: parseInt(e.target.value) }))}
                    className="w-full h-1 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-600"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-tight ml-1">Tam. Corpo ({config.fontSizeBody}px)</label>
                  <input 
                    type="range" min="12" max="32" value={config.fontSizeBody}
                    onChange={(e) => setConfig(prev => ({ ...prev, fontSizeBody: parseInt(e.target.value) }))}
                    className="w-full h-1 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-600"
                  />
                </div>
              </div>

              {/* Font & Title Colors */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-tight ml-1">Cor da Fonte (Texto)</label>
                    <ModernColorPicker
                      value={config.fontColor}
                      onChange={(hex) => setConfig(prev => ({ ...prev, fontColor: hex }))}
                      showHex
                      className="w-full justify-between"
                      ariaLabel="Cor da fonte do texto"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-tight ml-1">Cor da Fonte (Título)</label>
                    <ModernColorPicker
                      value={config.titleColor}
                      onChange={(hex) => setConfig(prev => ({ ...prev, titleColor: hex }))}
                      showHex
                      className="w-full justify-between"
                      ariaLabel="Cor da fonte do título"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2.5">
                    <ModernColorPicker
                      value={config.borderColor}
                      onChange={(hex) => setConfig(prev => ({ ...prev, borderColor: hex }))}
                      ariaLabel="Cor da borda"
                    />
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-tight">Borda Decorativa</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfig(prev => ({ ...prev, showBorder: !prev.showBorder }))}
                    aria-label="Ativar ou desativar borda"
                    className={`w-9 h-5 rounded-full transition-all relative cursor-pointer ${config.showBorder ? 'bg-amber-600' : 'bg-slate-300 dark:bg-slate-700'}`}
                  >
                    <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all shadow-sm ${config.showBorder ? 'right-0.5' : 'left-0.5'}`} />
                  </button>
                </div>
              </div>

              {/* Position Offsets */}
              <div className="space-y-4">
                <div className="flex items-center justify-between ml-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-tight">Deslocamento (X, Y)</label>
                  {(config.offsetX !== 0 || config.offsetY !== 0) && (
                    <button 
                      onClick={() => setConfig(prev => ({ ...prev, offsetX: 0, offsetY: 0 }))}
                      className="text-[9px] font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1"
                    >
                      <RotateCcw className="w-2.5 h-2.5" /> Centralizar
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[9px] font-medium text-slate-400 uppercase tracking-tight ml-1 text-center block">Horizontal ({config.offsetX}px)</label>
                    <input 
                      type="range" min="-150" max="150" value={config.offsetX}
                      onChange={(e) => setConfig(prev => ({ ...prev, offsetX: parseInt(e.target.value) }))}
                      className="w-full h-1 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-teal-600"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[9px] font-medium text-slate-400 uppercase tracking-tight ml-1 text-center block">Vertical ({config.offsetY}px)</label>
                    <input 
                      type="range" min="-150" max="150" value={config.offsetY}
                      onChange={(e) => setConfig(prev => ({ ...prev, offsetY: parseInt(e.target.value) }))}
                      className="w-full h-1 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-teal-600"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-tight ml-1">Fundo (Textura ou Upload)</label>
                <div className="flex flex-wrap gap-2">
                  <label className="p-1 px-3 rounded-lg border border-dashed border-amber-500 text-[9px] font-bold text-amber-600 hover:bg-amber-50 cursor-pointer flex items-center gap-1">
                    <ImageIcon className="w-3 h-3" />
                    Upload do PC
                    <input type="file" accept="image/*" className="hidden" onChange={handleBackgroundUpload} />
                  </label>
                  {config.backgroundImage && (
                    <button
                      onClick={() => setConfig(prev => ({ ...prev, backgroundImage: '' }))}
                      className="p-1 px-3 rounded-lg border border-slate-200 text-[9px] font-bold text-slate-600 hover:bg-slate-100 flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" /> Remover Fundo
                    </button>
                  )}
                </div>
                <input 
                  type="text" 
                  value={config.backgroundImage}
                  onChange={(e) => setConfig(prev => ({ ...prev, backgroundImage: e.target.value }))}
                  placeholder="URL personalizada..."
                  className="w-full bg-slate-50 dark:bg-slate-800/50 border border-transparent rounded-lg py-1 px-2 text-[10px]"
                />
              </div>
            </div>
          </div>

          {/* Text Content Editors */}
          <div className="space-y-6">
            <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] flex items-center gap-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <FileText className="w-3 h-3" /> Conteúdo do Texto
            </h3>
            
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-tight ml-1">Título</label>
                <input 
                  type="text" value={content.title}
                  onChange={(e) => setContent(prev => ({ ...prev, title: e.target.value }))}
                  className="w-full bg-slate-50 dark:bg-slate-800/50 border border-transparent rounded-xl py-2 px-3 text-xs"
                />
              </div>
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between ml-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-tight">Modelo do Certificado</label>
                    <button 
                      onClick={handleAISuggest}
                      disabled={isGenerating}
                      className="flex items-center gap-1.5 text-[9px] font-bold text-amber-600 hover:text-amber-700 transition-colors disabled:opacity-50"
                    >
                      <Sparkles className={`w-3 h-3 ${isGenerating ? 'animate-pulse' : ''}`} />
                      {isGenerating ? 'Sugerir com IA' : 'Sugerir com IA'}
                    </button>
                  </div>
                  <textarea 
                    value={content.body}
                    onChange={(e) => setContent(prev => ({ ...prev, body: e.target.value }))}
                    rows={4}
                    className="w-full bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl py-2 px-3 text-xs resize-none"
                  />
                  <p className="text-[9px] text-slate-400 italic">O texto acima é o modelo. Preencha os campos abaixo para completar os dados.</p>
                </div>

                {/* Dynamic Variables Fields */}
                <div className="grid grid-cols-1 gap-3 pt-2">
                  {category.fields?.includes('cargo') && (
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-tight ml-1">Cargo (Obreiros)</label>
                      <select
                        value={customCargoMode ? '__custom__' : (CARGOS.includes(vars.cargo) ? vars.cargo : (vars.cargo ? '__custom__' : ''))}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '__custom__') {
                            setCustomCargoMode(true);
                          } else {
                            setCustomCargoMode(false);
                            setVars(prev => ({ ...prev, cargo: val }));
                          }
                        }}
                        className="w-full bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg py-2 px-3 text-xs font-medium outline-none cursor-pointer focus:border-amber-500"
                      >
                        <option value="">Selecione um cargo...</option>
                        {CARGOS.map((cargo) => (
                          <option key={cargo} value={cargo}>{cargo}</option>
                        ))}
                        <option value="__custom__">Outro (digitar manualmente)...</option>
                      </select>
                      {(customCargoMode || (vars.cargo && !CARGOS.includes(vars.cargo))) && (
                        <input
                          type="text"
                          value={vars.cargo}
                          onChange={(e) => setVars(prev => ({ ...prev, cargo: e.target.value }))}
                          placeholder="Digite o cargo desejado..."
                          className="w-full bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg py-1.5 px-3 text-xs outline-none focus:border-amber-500"
                        />
                      )}
                    </div>
                  )}
                  {category.fields?.includes('dataNasc') && (
                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-tight ml-1">Data de Nasc. (Apresentação)</label>
                      <input 
                        type="text" value={vars.dataNasc}
                        onChange={(e) => setVars(prev => ({ ...prev, dataNasc: e.target.value }))}
                        placeholder="Ex: 01/01/2024"
                        className="w-full bg-slate-50 dark:bg-slate-800/50 border border-transparent rounded-lg py-1.5 px-3 text-xs"
                      />
                    </div>
                  )}
                  {category.fields?.includes('pais') && (
                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-tight ml-1">Pais (Apresentação)</label>
                      <input 
                        type="text" value={vars.pais}
                        onChange={(e) => setVars(prev => ({ ...prev, pais: e.target.value }))}
                        placeholder="Ex: João e Maria"
                        className="w-full bg-slate-50 dark:bg-slate-800/50 border border-transparent rounded-lg py-1.5 px-3 text-xs"
                      />
                    </div>
                  )}
                  {category.fields?.includes('curso') && (
                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-tight ml-1">Curso / Seminário</label>
                      <input 
                        type="text" value={vars.curso}
                        onChange={(e) => setVars(prev => ({ ...prev, curso: e.target.value }))}
                        placeholder="Ex: Teologia Básica"
                        className="w-full bg-slate-50 dark:bg-slate-800/50 border border-transparent rounded-lg py-1.5 px-3 text-xs"
                      />
                    </div>
                  )}
                  {(category.fields?.includes('periodo') || category.fields?.includes('cargaHoraria')) && (
                    <div className="grid grid-cols-2 gap-2">
                      {category.fields?.includes('periodo') && (
                        <div className="space-y-1">
                          <label className="text-[9px] font-bold text-slate-400 uppercase tracking-tight ml-1">Período</label>
                          <input 
                            type="text" value={vars.periodo}
                            onChange={(e) => setVars(prev => ({ ...prev, periodo: e.target.value }))}
                            placeholder="Jan/24 a Fev/24"
                            className="w-full bg-slate-50 dark:bg-slate-800/50 border border-transparent rounded-lg py-1.5 px-3 text-xs"
                          />
                        </div>
                      )}
                      {category.fields?.includes('cargaHoraria') && (
                        <div className="space-y-1">
                          <label className="text-[9px] font-bold text-slate-400 uppercase tracking-tight ml-1">Carga Horária</label>
                          <input 
                            type="text" value={vars.cargaHoraria}
                            onChange={(e) => setVars(prev => ({ ...prev, cargaHoraria: e.target.value }))}
                            placeholder="Ex: 40 Horas"
                            className="w-full bg-slate-50 dark:bg-slate-800/50 border border-transparent rounded-lg py-1.5 px-3 text-xs"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-2.5">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-tight ml-1">Versículo / Rodapé</label>
                    <textarea
                      rows={2}
                      value={content.footer}
                      onChange={(e) => setContent(prev => ({ ...prev, footer: e.target.value }))}
                      placeholder="Digite o texto do versículo..."
                      className="w-full bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl py-2 px-3 text-xs resize-none outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-tight ml-1">Referência do Versículo</label>
                    <input
                      type="text"
                      value={content.footerRef}
                      onChange={(e) => setContent(prev => ({ ...prev, footerRef: e.target.value }))}
                      placeholder="Ex: Provérbios 22:6"
                      className="w-full bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl py-2 px-3 text-xs outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-2">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-tight ml-1">Cidade</label>
                    <input 
                      type="text" value={content.location}
                      onChange={(e) => setContent(prev => ({ ...prev, location: e.target.value }))}
                      className="w-full bg-slate-50 dark:bg-slate-800/50 border border-transparent rounded-xl py-2 px-3 text-xs"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-tight ml-1">Data</label>
                    <input 
                      type="text" value={content.date}
                      onChange={(e) => setContent(prev => ({ ...prev, date: e.target.value }))}
                      className="w-full bg-slate-50 dark:bg-slate-800/50 border border-transparent rounded-xl py-2 px-3 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-2">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-tight ml-1">Assinatura 1</label>
                    <input 
                      type="text" value={config.signature1Label}
                      onChange={(e) => setConfig(prev => ({ ...prev, signature1Label: e.target.value }))}
                      className="w-full bg-slate-50 dark:bg-slate-800/50 border border-transparent rounded-xl py-2 px-3 text-xs"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-tight ml-1">Assinatura 2</label>
                    <input 
                      type="text" value={config.signature2Label}
                      onChange={(e) => setConfig(prev => ({ ...prev, signature2Label: e.target.value }))}
                      className="w-full bg-slate-50 dark:bg-slate-800/50 border border-transparent rounded-xl py-2 px-3 text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pb-12 text-center">
             <button 
                onClick={() => setConfig({
                  fontFamily: 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
                  fontSizeTitle: 40,
                  fontSizeBody: 18,
                  fontColor: '#000000',
                  titleColor: '#000000',
                  backgroundImage: '',
                  showBorder: false,
                  borderColor: '#B8860B',
                  signature1Label: 'Pastor Presidente',
                  signature2Label: 'Secretário(a)',
                  offsetX: 0,
                  offsetY: 0,
                })}
                className="text-[10px] font-bold text-slate-400 hover:text-amber-600 flex items-center gap-2 mx-auto justify-center"
             >
               <RotateCcw className="w-3 h-3" /> Restaurar Padrões
             </button>
          </div>
        </div>
        )}

        {/* Right: Auto-fitted Preview (no vertical or horizontal scroll) */}
        <div
          ref={previewContainerRef}
          className="flex-1 min-w-0 min-h-0 bg-slate-200 dark:bg-slate-900 flex items-center justify-center p-4 overflow-hidden relative"
        >
          <div
            className="relative shrink-0 overflow-hidden shadow-2xl bg-white"
            style={{
              width: `${CERT_WIDTH * previewScale}px`,
              height: `${CERT_HEIGHT * previewScale}px`,
            }}
          >
            <div
              className="origin-top-left"
              style={{
                width: `${CERT_WIDTH}px`,
                height: `${CERT_HEIGHT}px`,
                transform: `scale(${previewScale})`,
              }}
            >
            <div 
              ref={certificateRef}
              className="cert-root w-full h-full p-12 bg-white relative flex flex-col items-center justify-between overflow-hidden transition-all duration-300"
              style={{ 
                color: config.fontColor,
                fontFamily: config.fontFamily,
                backgroundImage: config.backgroundImage ? `url(${config.backgroundImage})` : 'none',
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                backgroundColor: 'white'
              }}
            >
              {/* Border */}
              {config.showBorder && (
                <div 
                  className="cert-border-outer absolute inset-4 pointer-events-none"
                  style={{ border: `4px double ${config.borderColor}` }}
                >
                  <div 
                    className="cert-border-inner absolute inset-1 pointer-events-none"
                    style={{ border: `1px solid ${config.borderColor}` }}
                  ></div>
                </div>
              )}

              {/* Watermark Logo (Optional) */}
              {churchData?.logos?.[0] && (
                <div className="cert-watermark absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.03] z-0">
                  <img src={churchData.logos[0]} alt="Watermark" className="cert-watermark-img w-[600px] max-w-[68%] max-h-[68%] object-contain" />
                </div>
              )}

              {/* Content Wrapper */}
              <div 
                className="cert-content w-[88%] h-full flex flex-col items-center justify-between z-10 py-4 relative transition-transform duration-200"
                style={{ 
                  transform: `translate(${config.offsetX}px, ${config.offsetY}px)`
                }}
              >
                {/* Header */}
                <div className="cert-header w-full flex flex-col items-center pt-8">
                  {churchData?.logos?.[0] && (
                    <img src={churchData.logos[0]} alt="Logo" className="cert-header-logo h-20 max-w-[180px] mb-4 object-contain" />
                  )}
                  <div className="text-center w-full">
                    <h2
                      className="cert-church-name font-bold uppercase mb-1 whitespace-nowrap"
                      style={{ fontSize: '16.5px', letterSpacing: '0.055em' }}
                    >
                      {churchData?.socialName || DEFAULT_CHURCH_NAME}
                    </h2>
                    {churchData?.ministry && (
                      <p className="cert-ministry text-[10pt] font-medium opacity-80 uppercase tracking-widest">{churchData.ministry}</p>
                    )}
                  </div>
                </div>

                {/* Title Section */}
                <div className="cert-title-wrap text-center w-full mt-4">
                  <h1 
                    className="cert-title font-bold tracking-tight"
                    style={{ fontSize: `${config.fontSizeTitle}px`, color: config.titleColor }}
                  >
                    {content.title}
                  </h1>
                  <div
                    className="cert-divider h-1 w-32 mx-auto mt-4 rounded-full"
                    style={{ backgroundColor: config.titleColor, opacity: 0.25 }}
                  ></div>
                </div>

                {/* Body Section */}
                <div className="cert-body-wrap text-center w-full max-w-[780px] mt-8 leading-relaxed">
                  <p 
                    className="cert-body italic"
                    style={{ fontSize: `${config.fontSizeBody}px`, color: config.fontColor }}
                  >
                    {replacePlaceholders(content.body)}
                  </p>
                </div>

                {/* Date & Location */}
                <div className="cert-date-wrap text-center w-full mt-6">
                  <p className="cert-date font-bold text-sm tracking-widest uppercase opacity-75">
                    {content.location && `${content.location}, `}{content.date}
                  </p>
                </div>

                {/* Signatures */}
                <div className="cert-signatures w-full max-w-[720px] flex justify-around items-end pb-8 mt-auto">
                  <div className="cert-sig-col flex flex-col items-center justify-end">
                    {churchData?.logos?.[1] ? (
                      <img
                        src={churchData.logos[1]}
                        alt="Assinatura do Pastor Presidente"
                        className="cert-sig-img h-[76px] max-w-[190px] -mb-3.5 object-contain mix-blend-multiply pointer-events-none"
                      />
                    ) : (
                      <div className="cert-sig-spacer h-14" />
                    )}
                    <div className="cert-sig-line relative z-10 w-48 border-t mb-1" style={{ borderColor: config.fontColor }}></div>
                    <span className="cert-sig-name text-[10px] font-bold uppercase tracking-widest opacity-60">
                      {churchData?.pastorPresident || 'Pastor Presidente'}
                    </span>
                    <span className="cert-sig-role text-[8px] font-medium opacity-40 uppercase">
                      {config.signature1Label}
                    </span>
                  </div>
                  <div className="cert-sig-col flex flex-col items-center justify-end">
                    <div className="cert-sig-spacer h-14" />
                    <div className="cert-sig-line w-48 border-t mb-1" style={{ borderColor: config.fontColor }}></div>
                    <span className="cert-sig-name text-[10px] font-bold uppercase tracking-widest opacity-60 h-4">
                      {churchData?.secretary1 || '___________________'}
                    </span>
                    <span className="cert-sig-role text-[8px] font-medium opacity-40 uppercase">
                      {config.signature2Label}
                    </span>
                  </div>
                </div>

                {/* Footer Verse */}
                <div className="cert-footer text-center w-full max-w-[780px] pt-4 pb-4">
                  <p className="cert-footer-text text-[10px] font-medium italic opacity-70 w-full border-t border-slate-200/70 pt-3">
                    <span>{content.footer}</span>
                    {content.footerRef.trim() && (
                      <span
                        className="cert-footer-ref not-italic font-bold ml-1.5"
                        style={{ marginLeft: '6px', fontStyle: 'normal', fontWeight: 700 }}
                      >
                        — {content.footerRef.trim()}
                      </span>
                    )}
                  </p>
                </div>
              </div>
            </div>
            </div>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
