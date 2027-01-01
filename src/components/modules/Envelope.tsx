import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Globe,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Mail,
  Palette,
  Printer,
  RotateCcw,
  Ruler,
  Save,
  Search,
  Sparkles,
  Trash2,
  Type,
  User,
  Users,
  X,
} from 'lucide-react';
import { collection, doc, getDocs, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { buildStyledDocumentHtml, openPrintPreview } from '../../lib/printPreviewStore';
import { EnvelopeDieLineSvg } from './envelope/components/EnvelopeDieLineSvg';
import { AssembledEnvelopePreview } from './envelope/components/AssembledEnvelopePreview';
import { SideBySidePreview } from './envelope/components/SideBySidePreview';
import { CmStepper, ImageUploadSlot } from './envelope/components/StudioControls';
import { MembrosEnvelopeTab } from './envelope/components/MembrosEnvelopeTab';
import { FormularioDizimoTab } from './envelope/components/FormularioDizimoTab';
import { ImageLinksTab } from './envelope/components/ImageLinksTab';
import { ModernColorPicker } from '../ui/ModernColorPicker';
import { DEFAULT_ENVELOPE_CONFIG, ENVELOPE_ART_PRESETS } from './envelope/constants/assets';
import {
  BottomFlapSize,
  EnvelopeConfig,
  FaceOrder,
  LayerVisibility,
  SideFlapMode,
  TextColorMode,
  VerseFontStyle,
  computeEnvelopeGeometry,
  formatCmFixed,
} from './envelope/geometry/envelopeMath';
import {
  enhanceImageDataUrlForPrint,
  ensureDataUrl,
  hexToRgba,
  rotateImageDataUrl,
  splitSpreadImageDataUrl,
  triggerBlobDownload,
} from './envelope/utils/imageHelpers';

type AppPage = 'estudio' | 'arte' | 'imagens8k' | 'membros' | 'medidas' | 'previa3d' | 'exportar' | 'formulario';
type PreviewMode = 'assembled' | 'faces';

const STORAGE_KEY = 'molde-envelope-a4:saved-settings:v1';
const RECENT_ASSETS_KEY = 'molde-envelope-a4:recent-assets:v1';

interface RecentAssetItem {
  id: string;
  label: string;
  url: string;
  target: 'front' | 'back' | 'logo';
}

function readRecentAssets(): RecentAssetItem[] {
  try {
    const raw = window.localStorage.getItem(RECENT_ASSETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RecentAssetItem =>
          item &&
          typeof item.url === 'string' &&
          typeof item.label === 'string' &&
          (item.target === 'front' || item.target === 'back' || item.target === 'logo')
      )
      .slice(0, 4);
  } catch {
    return [];
  }
}

function persistRecentAssets(items: RecentAssetItem[]): void {
  let list = items.slice(0, 4);
  while (list.length > 0) {
    try {
      window.localStorage.setItem(RECENT_ASSETS_KEY, JSON.stringify(list));
      return;
    } catch {
      list = list.slice(0, -1);
    }
  }
  try {
    window.localStorage.removeItem(RECENT_ASSETS_KEY);
  } catch {
    // Ignore storage errors
  }
}

interface BaseMetrics {
  panelWidthCm: number;
  panelHeightCm: number;
  sideFlapCm: number;
  topFlapCm: number;
  bottomFlapCm: number;
  frontLogoSizeCm: number;
  backLogoSizeCm: number;
}

interface SavedSettingsPayload {
  version: 1;
  savedAt: string;
  config: EnvelopeConfig;
  layers: LayerVisibility;
  frontRotation: number;
  backRotation: number;
  scalePercent: number;
  baseMetrics: BaseMetrics;
  imagesOmitted?: boolean;
}

const DEFAULT_LAYERS: LayerVisibility = {
  images: true,
  texts: true,
  logo: true,
  cutLines: true,
  foldLines: false,
  dimensions: false,
  flapLabels: false,
  printerMargin: false,
  gridCm: false,
  rulers: false,
  calibrationBar: false,
};

const DEFAULT_BASE_METRICS: BaseMetrics = {
  panelWidthCm: DEFAULT_ENVELOPE_CONFIG.panelWidthCm,
  panelHeightCm: DEFAULT_ENVELOPE_CONFIG.panelHeightCm,
  sideFlapCm: DEFAULT_ENVELOPE_CONFIG.sideFlapCm,
  topFlapCm: DEFAULT_ENVELOPE_CONFIG.topFlapCm,
  bottomFlapCm: DEFAULT_ENVELOPE_CONFIG.bottomFlapCm,
  frontLogoSizeCm: DEFAULT_ENVELOPE_CONFIG.frontLogoSizeCm,
  backLogoSizeCm: DEFAULT_ENVELOPE_CONFIG.backLogoSizeCm,
};

function readSavedSettings(): SavedSettingsPayload | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSettingsPayload>;
    if (!parsed || typeof parsed !== 'object' || !parsed.config) return null;
    const mergedConfig: EnvelopeConfig = {
      ...DEFAULT_ENVELOPE_CONFIG,
      ...parsed.config,
    };
    // Automatically upgrade legacy default artwork presets to the new seamless high-res artwork
    if (
      mergedConfig.frontImageDataUrl &&
      mergedConfig.frontImageDataUrl.includes('envelope_front_art_1798420774012_44a59fd4')
    ) {
      mergedConfig.frontImageDataUrl = ENVELOPE_ART_PRESETS.frontArt;
    }
    if (
      mergedConfig.backImageDataUrl &&
      mergedConfig.backImageDataUrl.includes('envelope_back_art_1798420775609_b00e63c4')
    ) {
      mergedConfig.backImageDataUrl = ENVELOPE_ART_PRESETS.backArt;
    }
    const mergedLayers: LayerVisibility = {
      ...DEFAULT_LAYERS,
      ...(parsed.layers ?? {}),
    };
    const baseMetrics: BaseMetrics = {
      panelWidthCm: parsed.baseMetrics?.panelWidthCm ?? mergedConfig.panelWidthCm,
      panelHeightCm: parsed.baseMetrics?.panelHeightCm ?? mergedConfig.panelHeightCm,
      sideFlapCm: parsed.baseMetrics?.sideFlapCm ?? mergedConfig.sideFlapCm,
      topFlapCm: parsed.baseMetrics?.topFlapCm ?? mergedConfig.topFlapCm,
      bottomFlapCm: parsed.baseMetrics?.bottomFlapCm ?? mergedConfig.bottomFlapCm,
      frontLogoSizeCm: parsed.baseMetrics?.frontLogoSizeCm ?? mergedConfig.frontLogoSizeCm,
      backLogoSizeCm: parsed.baseMetrics?.backLogoSizeCm ?? mergedConfig.backLogoSizeCm,
    };
    return {
      version: 1,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
      config: mergedConfig,
      layers: mergedLayers,
      frontRotation: typeof parsed.frontRotation === 'number' ? parsed.frontRotation : 0,
      backRotation: typeof parsed.backRotation === 'number' ? parsed.backRotation : 0,
      scalePercent: typeof parsed.scalePercent === 'number' ? parsed.scalePercent : 100,
      baseMetrics,
      imagesOmitted: Boolean(parsed.imagesOmitted),
    };
  } catch {
    return null;
  }
}

function formatSavedTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

const REGION_DETAILS = (
  geo: ReturnType<typeof computeEnvelopeGeometry>,
  regionId: string | null
): { title: string; dims: string; pos: string } | null => {
  if (!regionId) return null;
  const pDims = `${formatCmFixed(geo.panelW, 1).replace(' cm', '')} × ${formatCmFixed(geo.panelH, 1)}`;
  const sDims = `${formatCmFixed(geo.sideFlapW, 1).replace(' cm', '')} × ${formatCmFixed(geo.panelH, 1)}`;
  switch (regionId) {
    case 'front':
      return {
        title: 'Frente',
        dims: pDims,
        pos: `X ${formatCmFixed(geo.frontRect.x)} · Y ${formatCmFixed(geo.frontRect.y)}`,
      };
    case 'back':
      return {
        title: 'Verso',
        dims: pDims,
        pos: `X ${formatCmFixed(geo.backRect.x)} · Y ${formatCmFixed(geo.backRect.y)}`,
      };
    case 'top-flap':
      return {
        title: 'Tampa superior',
        dims: `${formatCmFixed(geo.panelW, 1).replace(' cm', '')} × ${formatCmFixed(geo.topFlapH, 1)}`,
        pos: `X ${formatCmFixed(geo.topFlapRect.x)} · Y ${formatCmFixed(geo.topFlapRect.y)}`,
      };
    case 'left-flap':
      return geo.leftFlapRect
        ? {
            title: 'Aba esquerda',
            dims: sDims,
            pos: `X ${formatCmFixed(geo.leftFlapRect.x)} · Y ${formatCmFixed(geo.leftFlapRect.y)}`,
          }
        : null;
    case 'right-flap':
      return {
        title: 'Aba direita',
        dims: sDims,
        pos: `X ${formatCmFixed(geo.rightFlapRect.x)} · Y ${formatCmFixed(geo.rightFlapRect.y)}`,
      };
    case 'bottom-flap':
      return geo.bottomFlapRect
        ? {
            title: 'Aba inferior',
            dims: `${formatCmFixed(geo.panelW, 1).replace(' cm', '')} × ${formatCmFixed(geo.bottomFlapH, 1)}`,
            pos: `X ${formatCmFixed(geo.bottomFlapRect.x)} · Y ${formatCmFixed(geo.bottomFlapRect.y)}`,
          }
        : null;
    default:
      return null;
  }
};

const NAV_ITEMS: {
  id: AppPage;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
}[] = [
  {
    id: 'estudio',
    label: 'Estúdio A4',
    description: 'Visualize o molde completo em escala real 100%, camadas e linhas de corte.',
    icon: LayoutGrid,
    iconColor: '#2563EB',
  },
  {
    id: 'arte',
    label: 'Arte e Textos',
    description: 'Envie imagens, gire fotos, ajuste a logo e edite todos os textos da frente e verso.',
    icon: Palette,
    iconColor: '#7C3AED',
  },
  {
    id: 'imagens8k',
    label: 'Imagens 8K',
    description: 'Pesquise em sites de imagens 8K grátis (com tradução para o inglês) e gerencie seus links.',
    icon: Globe,
    iconColor: '#0284C7',
  },
  {
    id: 'membros',
    label: 'Membros',
    description: 'Selecione membros para imprimir envelopes em lote ou salvar PDF único no PC ou no app.',
    icon: Users,
    iconColor: '#DB2777',
  },
  {
    id: 'medidas',
    label: 'Medidas e Escala',
    description: 'Ajuste escala proporcional em %, dimensões de cada aba, margens e confira a folha A4.',
    icon: Ruler,
    iconColor: '#0D9488',
  },
  {
    id: 'previa3d',
    label: 'Prévia 3D',
    description: 'Gire o envelope montado, teste a tampa superior e compare frente e verso lado a lado.',
    icon: Box,
    iconColor: '#D97706',
  },
  {
    id: 'exportar',
    label: 'Exportar e Salvar',
    description: 'Baixe PDF, PowerPoint editável ou SVG em 100%, imprima ou salve suas configurações.',
    icon: Download,
    iconColor: '#059669',
  },
  {
    id: 'formulario',
    label: 'Formulário',
    description: 'Imprima os formulários internos de dízimo (3 por folha A4) com os mesmos nomes e ano.',
    icon: FileText,
    iconColor: '#4F46E5',
  },
];

export default function Envelope() {
  const { user } = useAuth();
  const [churchData, setChurchData] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [selectedMemberKeys, setSelectedMemberKeys] = useState<Set<string>>(() => new Set());
  const [includeBlankEnvelope, setIncludeBlankEnvelope] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [showMemberList, setShowMemberList] = useState(false);

  const initialSavedRef = useRef<SavedSettingsPayload | null | undefined>(undefined);
  if (initialSavedRef.current === undefined) {
    initialSavedRef.current = readSavedSettings();
  }
  const initialSaved = initialSavedRef.current;

  const [activePage, setActivePage] = useState<AppPage>('estudio');
  const [previewMode, setPreviewMode] = useState<PreviewMode>('assembled');

  const [config, setConfig] = useState<EnvelopeConfig>(
    initialSaved ? initialSaved.config : DEFAULT_ENVELOPE_CONFIG
  );
  const [selectedRegion, setSelectedRegion] = useState<string | null>(null);
  const [isLayersExpanded, setIsLayersExpanded] = useState<boolean>(false);
  const [useSingleImage, setUseSingleImage] = useState<boolean>(false);
  const [spreadImageDataUrl, setSpreadImageDataUrl] = useState<string | null>(null);
  const [spreadImageFit, setSpreadImageFit] = useState<'cover' | 'contain'>('cover');
  const [spreadRotation, setSpreadRotation] = useState<number>(0);
  const [exportState, setExportState] = useState<'idle' | 'pdf' | 'pptx' | 'svg'>('idle');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [frontRotation, setFrontRotation] = useState<number>(
    initialSaved ? initialSaved.frontRotation : 0
  );
  const [backRotation, setBackRotation] = useState<number>(
    initialSaved ? initialSaved.backRotation : 0
  );
  const [scalePercent, setScalePercent] = useState<number>(
    initialSaved ? initialSaved.scalePercent : 100
  );
  const [savedMeta, setSavedMeta] = useState<{ savedAt: string; imagesOmitted: boolean } | null>(
    initialSaved
      ? { savedAt: initialSaved.savedAt, imagesOmitted: Boolean(initialSaved.imagesOmitted) }
      : null
  );
  const baseMetricsRef = useRef<BaseMetrics>(
    initialSaved ? initialSaved.baseMetrics : { ...DEFAULT_BASE_METRICS }
  );

  const [layers, setLayers] = useState<LayerVisibility>(
    initialSaved ? initialSaved.layers : { ...DEFAULT_LAYERS }
  );
  const [recentAssets, setRecentAssets] = useState<RecentAssetItem[]>(() => readRecentAssets());

  const recordRecentAsset = (target: 'front' | 'back' | 'logo', url: string, label?: string) => {
    const defaultLabel =
      target === 'front' ? 'Frente' : target === 'back' ? 'Verso' : 'Logo';
    const nextItem: RecentAssetItem = {
      id: `${target}-${Date.now()}`,
      label: label || defaultLabel,
      url,
      target,
    };
    setRecentAssets((prev) => {
      const deduped = prev.filter((item) => !(item.target === target && item.url === url));
      const updated = [nextItem, ...deduped].slice(0, 4);
      persistRecentAssets(updated);
      return updated;
    });
  };

  const handleClearRecentAssets = () => {
    setRecentAssets([]);
    try {
      window.localStorage.removeItem(RECENT_ASSETS_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    if (!user?.uid) return;
    const unsubChurch = onSnapshot(doc(db, 'church_data', user.uid), (snap) => {
      if (snap.exists()) {
        setChurchData(snap.data());
      }
    });

    getDocs(query(collection(db, 'members'), where('userId', '==', user.uid)))
      .then((snap) => {
        setMembers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      })
      .catch(() => {});

    return () => unsubChurch();
  }, [user?.uid]);

  const filteredMembers = useMemo(() => {
    const term = memberSearch.trim().toLowerCase();
    if (!term) return [];
    return members
      .filter((m) => (m.nome || '').toLowerCase().includes(term))
      .slice(0, 6);
  }, [members, memberSearch]);

  const geo = useMemo(
    () =>
      computeEnvelopeGeometry({
        panelWidthCm: config.panelWidthCm,
        panelHeightCm: config.panelHeightCm,
        sideFlapCm: config.sideFlapCm,
        topFlapCm: config.topFlapCm,
        sideFlapMode: config.sideFlapMode,
        bottomFlapCm: config.bottomFlapCm,
        faceOrder: config.faceOrder,
        marginLeftCm: config.marginLeftCm,
      }),
    [
      config.panelWidthCm,
      config.panelHeightCm,
      config.sideFlapCm,
      config.topFlapCm,
      config.sideFlapMode,
      config.bottomFlapCm,
      config.faceOrder,
      config.marginLeftCm,
    ]
  );

  const selectedInfo = useMemo(
    () => REGION_DETAILS(geo, selectedRegion),
    [geo, selectedRegion]
  );

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activePage) ?? NAV_ITEMS[0];

  const round1 = (n: number) => Math.round(n * 10) / 10;

  const updateConfig = <K extends keyof EnvelopeConfig>(key: K, value: EnvelopeConfig[K]) => {
    setConfig((prev) => {
      const next = { ...prev, [key]: value };
      if (
        key === 'panelWidthCm' ||
        key === 'panelHeightCm' ||
        key === 'sideFlapCm' ||
        key === 'topFlapCm' ||
        key === 'bottomFlapCm' ||
        key === 'frontLogoSizeCm' ||
        key === 'backLogoSizeCm'
      ) {
        setScalePercent(100);
        baseMetricsRef.current = {
          panelWidthCm: next.panelWidthCm,
          panelHeightCm: next.panelHeightCm,
          sideFlapCm: next.sideFlapCm,
          topFlapCm: next.topFlapCm,
          bottomFlapCm: next.bottomFlapCm,
          frontLogoSizeCm: next.frontLogoSizeCm,
          backLogoSizeCm: next.backLogoSizeCm,
        };
      }
      return next;
    });
  };

  const applyScalePercent = (rawPct: number) => {
    const pct = Math.max(50, Math.min(130, Math.round(rawPct)));
    const factor = pct / 100;
    const base = baseMetricsRef.current;
    setScalePercent(pct);
    setConfig((prev) => ({
      ...prev,
      panelWidthCm: Math.max(4.0, Math.min(14.5, round1(base.panelWidthCm * factor))),
      panelHeightCm: Math.max(6.0, Math.min(20.5, round1(base.panelHeightCm * factor))),
      sideFlapCm: Math.max(0.4, Math.min(4.0, round1(base.sideFlapCm * factor))),
      topFlapCm: Math.max(0.5, Math.min(6.0, round1(base.topFlapCm * factor))),
      bottomFlapCm: Math.max(0, Math.min(5.0, round1(base.bottomFlapCm * factor))),
      frontLogoSizeCm: Math.max(1.5, Math.min(15.0, round1(base.frontLogoSizeCm * factor))),
      backLogoSizeCm: Math.max(1.5, Math.min(15.0, round1(base.backLogoSizeCm * factor))),
    }));
  };

  const toggleLayer = (key: keyof LayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleFrontImageSelect = (url: string, label?: string) => {
    setFrontRotation(0);
    setConfig((prev) => ({
      ...prev,
      frontImageDataUrl: url,
      textColorMode: prev.frontImageDataUrl ? prev.textColorMode : 'light',
    }));
    recordRecentAsset('front', url, label || 'Frente');
    void enhanceImageDataUrlForPrint(url, 2400, 4800).then((enhanced) => {
      if (enhanced !== url) {
        setConfig((prev) =>
          prev.frontImageDataUrl === url ? { ...prev, frontImageDataUrl: enhanced } : prev
        );
      }
    });
  };

  const handleBackImageSelect = (url: string, label?: string) => {
    setBackRotation(0);
    updateConfig('backImageDataUrl', url);
    recordRecentAsset('back', url, label || 'Verso');
    void enhanceImageDataUrlForPrint(url, 2400, 4800).then((enhanced) => {
      if (enhanced !== url) {
        setConfig((prev) =>
          prev.backImageDataUrl === url ? { ...prev, backImageDataUrl: enhanced } : prev
        );
      }
    });
  };

  const applySpreadImageToPanels = async (
    src: string,
    fit: 'cover' | 'contain',
    panelW: number,
    panelH: number,
    faceOrder: FaceOrder
  ) => {
    try {
      const { leftDataUrl, rightDataUrl } = await splitSpreadImageDataUrl(src, panelW, panelH, fit);
      setConfig((prev) => ({
        ...prev,
        frontImageDataUrl: faceOrder === 'front-left' ? leftDataUrl : rightDataUrl,
        backImageDataUrl: faceOrder === 'front-left' ? rightDataUrl : leftDataUrl,
        frontImageFit: 'cover',
        backImageFit: 'cover',
        textColorMode: prev.frontImageDataUrl || prev.backImageDataUrl ? prev.textColorMode : 'light',
      }));
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'err', text: 'Não foi possível dividir a imagem para os dois lados.' });
    }
  };

  useEffect(() => {
    if (!useSingleImage || !spreadImageDataUrl) return;
    void applySpreadImageToPanels(
      spreadImageDataUrl,
      spreadImageFit,
      config.panelWidthCm,
      config.panelHeightCm,
      config.faceOrder
    );
  }, [useSingleImage, spreadImageDataUrl, spreadImageFit, config.panelWidthCm, config.panelHeightCm, config.faceOrder]);

  const handleSharedImageSelect = (url: string, label?: string) => {
    setSpreadRotation(0);
    setFrontRotation(0);
    setBackRotation(0);
    setSpreadImageDataUrl(url);
    recordRecentAsset('front', url, label || 'Imagem inteira (2 lados)');
    void enhanceImageDataUrlForPrint(url, 3200, 4800).then((enhanced) => {
      if (enhanced !== url) {
        setSpreadImageDataUrl((prev) => (prev === url ? enhanced : prev));
      }
    });
  };

  const handleToggleSingleImage = (single: boolean) => {
    setUseSingleImage(single);
  };

  const handleLogoSelect = (url: string, label?: string) => {
    updateConfig('logoDataUrl', url);
    recordRecentAsset('logo', url, label || 'Logo');
  };

  const handleRotateImage = async (side: 'front' | 'back' | 'both', dir: 'ccw' | 'cw') => {
    const src =
      side === 'both'
        ? spreadImageDataUrl
        : side === 'back'
          ? config.backImageDataUrl
          : config.frontImageDataUrl;
    if (!src) return;
    try {
      const rotated = await rotateImageDataUrl(src, dir);
      const delta = dir === 'cw' ? 90 : 270;
      if (side === 'both') {
        setSpreadImageDataUrl(rotated);
        setSpreadRotation((deg) => (deg + delta) % 360);
      } else if (side === 'front') {
        updateConfig('frontImageDataUrl', rotated);
        setFrontRotation((deg) => (deg + delta) % 360);
      } else {
        updateConfig('backImageDataUrl', rotated);
        setBackRotation((deg) => (deg + delta) % 360);
      }
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'err', text: 'Não foi possível girar a imagem.' });
    }
  };

  const handleUseChurchLogo = () => {
    const churchLogo = churchData?.logos?.[0];
    if (!churchLogo) {
      setFeedback({ type: 'err', text: 'Nenhuma logo cadastrada em Configurações da Igreja.' });
      return;
    }
    handleLogoSelect(churchLogo, 'Logo da igreja');
    if (churchData?.socialName) {
      updateConfig('backSubtitleText', churchData.socialName);
    }
    setFeedback({ type: 'ok', text: 'Logo e nome da igreja aplicados ao envelope.' });
  };

  const handleClearAll = () => {
    setSpreadRotation(0);
    setSpreadImageDataUrl(null);
    setFrontRotation(0);
    setBackRotation(0);
    setConfig((prev) => ({
      ...prev,
      nomeText: '',
      anoText: '',
      verseText: '',
      verseRefText: '',
      backSubtitleText: '',
      textColorMode: 'dark',
      frontImageDataUrl: null,
      backImageDataUrl: null,
      logoDataUrl: null,
      frontImageFit: 'cover',
      backImageFit: 'cover',
      frontLogoSizeCm: 5.0,
      backLogoSizeCm: 3.6,
    }));
    setFeedback({ type: 'ok', text: 'Envelope limpo com sucesso.' });
  };

  const handleResetDimensions = () => {
    setScalePercent(100);
    baseMetricsRef.current = { ...DEFAULT_BASE_METRICS };
    setConfig((prev) => ({
      ...prev,
      panelWidthCm: 11.0,
      panelHeightCm: 17.0,
      sideFlapCm: 1.5,
      topFlapCm: 2.0,
      bottomFlapCm: 1.5,
      frontLogoSizeCm: 4.8,
      backLogoSizeCm: 3.4,
      marginLeftCm: 2.35,
    }));
    setFeedback({ type: 'ok', text: 'Medidas restauradas para o padrão (100%).' });
  };

  const handleSaveSettings = () => {
    const savedAt = new Date().toISOString();
    const fullPayload: SavedSettingsPayload = {
      version: 1,
      savedAt,
      config,
      layers,
      frontRotation,
      backRotation,
      scalePercent,
      baseMetrics: { ...baseMetricsRef.current },
      imagesOmitted: false,
    };

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fullPayload));
      setSavedMeta({ savedAt, imagesOmitted: false });
      setFeedback({ type: 'ok', text: 'Configurações salvas neste navegador.' });
      return;
    } catch {
      // Fallback without heavy images
    }

    try {
      const lighterPayload: SavedSettingsPayload = {
        ...fullPayload,
        config: {
          ...config,
          frontImageDataUrl: null,
          backImageDataUrl: null,
        },
        frontRotation: 0,
        backRotation: 0,
        imagesOmitted: Boolean(config.frontImageDataUrl || config.backImageDataUrl),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lighterPayload));
      setSavedMeta({ savedAt, imagesOmitted: Boolean(lighterPayload.imagesOmitted) });
      setFeedback({
        type: 'ok',
        text: lighterPayload.imagesOmitted
          ? 'Medidas, textos, cores e logo salvos (imagens grandes não couberam no navegador).'
          : 'Configurações salvas neste navegador.',
      });
      return;
    } catch {
      // Minimal fallback
    }

    try {
      const minimalPayload: SavedSettingsPayload = {
        ...fullPayload,
        config: {
          ...config,
          frontImageDataUrl: null,
          backImageDataUrl: null,
          logoDataUrl: null,
        },
        frontRotation: 0,
        backRotation: 0,
        imagesOmitted: Boolean(
          config.frontImageDataUrl || config.backImageDataUrl || config.logoDataUrl
        ),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(minimalPayload));
      setSavedMeta({ savedAt, imagesOmitted: Boolean(minimalPayload.imagesOmitted) });
      setFeedback({
        type: 'ok',
        text: 'Medidas, textos e cores salvos (imagens grandes não couberam no navegador).',
      });
    } catch {
      setFeedback({
        type: 'err',
        text: 'Não foi possível salvar no armazenamento deste navegador.',
      });
    }
  };

  const handleRestoreSaved = () => {
    const saved = readSavedSettings();
    if (!saved) {
      setFeedback({ type: 'err', text: 'Nenhuma configuração salva encontrada.' });
      return;
    }
    baseMetricsRef.current = { ...saved.baseMetrics };
    setScalePercent(saved.scalePercent);
    setFrontRotation(saved.frontRotation);
    setBackRotation(saved.backRotation);
    setLayers(saved.layers);
    setConfig((prev) => ({
      ...saved.config,
      frontImageDataUrl: saved.imagesOmitted
        ? saved.config.frontImageDataUrl ?? prev.frontImageDataUrl
        : saved.config.frontImageDataUrl,
      backImageDataUrl: saved.imagesOmitted
        ? saved.config.backImageDataUrl ?? prev.backImageDataUrl
        : saved.config.backImageDataUrl,
      logoDataUrl: saved.imagesOmitted
        ? saved.config.logoDataUrl ?? prev.logoDataUrl
        : saved.config.logoDataUrl,
    }));
    setSavedMeta({ savedAt: saved.savedAt, imagesOmitted: Boolean(saved.imagesOmitted) });
    setFeedback({ type: 'ok', text: 'Configurações salvas restauradas.' });
  };

  const handleDeleteSaved = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      setSavedMeta(null);
      setFeedback({ type: 'ok', text: 'Configurações salvas removidas do navegador.' });
    } catch {
      setFeedback({ type: 'err', text: 'Não foi possível remover as configurações salvas.' });
    }
  };

  const hasAnyContent = Boolean(
    config.nomeText.trim() ||
      config.anoText.trim() ||
      config.verseText.trim() ||
      config.verseRefText.trim() ||
      config.backSubtitleText.trim() ||
      config.frontImageDataUrl ||
      config.backImageDataUrl ||
      config.logoDataUrl
  );

  const handleExportPdf = async (mode: 'preview' | 'download' = 'preview') => {
    setExportState('pdf');
    setFeedback(null);
    try {
      const { exportEnvelopePdf } = await import('./envelope/exporters/exportPdf');
      await exportEnvelopePdf(config, geo, layers, mode);
      setFeedback({
        type: 'ok',
        text:
          mode === 'download'
            ? 'PDF A4 em escala real (100%) baixado.'
            : 'Prévia do PDF A4 em escala real (100%) aberta.',
      });
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'err', text: 'Erro ao gerar o PDF.' });
    } finally {
      setExportState('idle');
    }
  };

  const handleExportPptx = async () => {
    setExportState('pptx');
    setFeedback(null);
    try {
      const { exportEnvelopePptx } = await import('./envelope/exporters/exportPptx');
      await exportEnvelopePptx(config, geo, layers);
      setFeedback({ type: 'ok', text: 'PowerPoint editável (.pptx) gerado em A4 paisagem.' });
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'err', text: 'Erro ao gerar o PowerPoint.' });
    } finally {
      setExportState('idle');
    }
  };

  const handleExportSvg = async () => {
    setExportState('svg');
    setFeedback(null);
    try {
      const svgEl = document.getElementById('envelope-print-svg');
      if (!svgEl) throw new Error('SVG not found');
      const clone = svgEl.cloneNode(true) as SVGSVGElement;
      clone.setAttribute('width', '297mm');
      clone.setAttribute('height', '210mm');
      const imgs = Array.from(clone.querySelectorAll('image'));
      await Promise.all(
        imgs.map(async (img) => {
          const href = img.getAttribute('href') || img.getAttribute('xlink:href');
          if (!href || href.startsWith('data:')) return;
          const dataUrl = await ensureDataUrl(href);
          if (dataUrl) img.setAttribute('href', dataUrl);
        })
      );
      const raw = new XMLSerializer().serializeToString(clone);
      const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${raw}`], {
        type: 'image/svg+xml;charset=utf-8',
      });
      triggerBlobDownload(blob, 'molde-envelope-a4-100pct.svg');
      setFeedback({ type: 'ok', text: 'SVG vetorial exportado (297 × 210 mm).' });
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'err', text: 'Erro ao exportar SVG.' });
    } finally {
      setExportState('idle');
    }
  };

  const handlePrintA4 = () => {
    const svgEl = document.getElementById('envelope-print-svg');
    if (!svgEl) {
      setFeedback({ type: 'err', text: 'Molde A4 indisponível para impressão.' });
      return;
    }
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', '297mm');
    clone.setAttribute('height', '210mm');
    const serialized = new XMLSerializer().serializeToString(clone);

    const html = buildStyledDocumentHtml(
      `Molde de Envelope A4 — ${config.nomeText || 'Dízimo'}`,
      `<div class="a4-viewport">
        <div class="a4-sheet" id="a4-sheet">${serialized}</div>
      </div>
      <script>
        (function () {
          function fit() {
            var el = document.getElementById('a4-sheet');
            if (!el) return;
            var vw = Math.max(200, window.innerWidth - 28);
            var vh = Math.max(150, window.innerHeight - 28);
            var w = 1122.52;
            var h = 793.7;
            var s = Math.min(vw / w, vh / h, 1);
            el.style.transform = 'scale(' + s + ')';
          }
          window.addEventListener('resize', fit);
          window.addEventListener('load', fit);
          fit();
          setTimeout(fit, 100);
        })();
      </script>`,
      `
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        width: 100%;
        height: 100%;
        overflow: hidden !important;
        background: #cbd5e1;
      }
      .a4-viewport {
        width: 100vw;
        height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
      }
      .a4-sheet {
        width: 1122.52px;
        height: 793.7px;
        background: #fff;
        box-shadow: 0 20px 50px rgba(15, 23, 42, 0.25);
        transform-origin: center center;
        overflow: hidden;
        flex-shrink: 0;
      }
      .a4-sheet svg {
        width: 100%;
        height: 100%;
        display: block;
      }
      @media print {
        @page { size: 297mm 210mm; margin: 0mm; }
        html, body {
          width: 297mm !important;
          height: 210mm !important;
          background: #fff !important;
          overflow: hidden !important;
        }
        .a4-viewport {
          width: 297mm !important;
          height: 210mm !important;
          display: block !important;
        }
        .a4-sheet {
          width: 297mm !important;
          height: 210mm !important;
          transform: none !important;
          box-shadow: none !important;
        }
        .a4-sheet svg {
          width: 297mm !important;
          height: 210mm !important;
        }
      }`
    );

    openPrintPreview({
      title: 'Molde de Envelope A4 (100%)',
      subtitle: 'Folha A4 paisagem (29,7 × 21,0 cm) — imprima em escala real 100%, sem margens extras.',
      html,
      orientation: 'landscape',
    });
  };

  const layerItems: { key: keyof LayerVisibility; label: string }[] = [
    { key: 'images', label: 'Imagens' },
    { key: 'texts', label: 'Textos' },
    { key: 'logo', label: 'Logo' },
    { key: 'cutLines', label: 'Corte' },
    { key: 'foldLines', label: 'Dobra' },
    { key: 'dimensions', label: 'Cotas' },
    { key: 'flapLabels', label: 'Abas' },
    { key: 'printerMargin', label: 'Margem 0,5 cm' },
    { key: 'gridCm', label: 'Grade 1 cm' },
    { key: 'rulers', label: 'Régua' },
  ];

  const surfaceStyle: React.CSSProperties = {
    backgroundColor: 'var(--ui-surface)',
    borderColor: 'var(--ui-border)',
  };

  const inputStyle: React.CSSProperties = {
    backgroundColor: 'var(--ui-input)',
    borderColor: 'var(--ui-border-strong)',
    color: 'var(--ui-text)',
  };

  return (
    <div
      className="envelope-studio-theme flex-1 h-full flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--ui-bg)', color: 'var(--ui-text)' }}
    >
      {/* Hidden exact 1:1 297×210 mm SVG for Print, PDF, and SVG export */}
      <div className="hidden" aria-hidden="true">
        <EnvelopeDieLineSvg
          svgId="envelope-print-svg"
          config={config}
          geo={geo}
          layers={{
            ...layers,
            printerMargin: false,
            gridCm: false,
          }}
          showRulers={false}
        />
      </div>

      {/* Single Compact Fixed Header: Tabs + Primary Actions */}
      <div
        className="shrink-0 z-20 border-b px-4 sm:px-6 py-2.5"
        style={{
          backgroundColor: 'var(--ui-bg)',
          borderColor: 'var(--ui-border)',
        }}
      >
        <div
          className="w-full max-w-[1400px] mx-auto flex flex-col gap-2 p-1.5 rounded-2xl border"
          style={surfaceStyle}
        >
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="tablist"
            aria-label="Ferramentas do envelope"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActivePage(item.id)}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0"
                  style={
                    isActive
                      ? { backgroundColor: item.iconColor, color: '#FFFFFF' }
                      : {
                          backgroundColor: 'var(--ui-surface-subtle)',
                          color: 'var(--ui-text-secondary)',
                        }
                  }
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t"
            style={{ borderColor: 'var(--ui-border)' }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActivePage('arte')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white rounded-xl hover:opacity-90 cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: '#7C3AED' }}
              >
                <Palette className="w-3.5 h-3.5" />
                Editar arte
              </button>
              <button
                type="button"
                onClick={() => setActivePage('medidas')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white rounded-xl hover:opacity-90 cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: '#0D9488' }}
              >
                <Ruler className="w-3.5 h-3.5" />
                Ajustar medidas
              </button>
              <button
                type="button"
                onClick={() => setActivePage('previa3d')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white rounded-xl hover:opacity-90 cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: '#D97706' }}
              >
                <Box className="w-3.5 h-3.5" />
                Ver em 3D
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              <button
                type="button"
                onClick={handleSaveSettings}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-all whitespace-nowrap cursor-pointer hover:opacity-90"
                style={{
                  backgroundColor: 'var(--ui-save-soft)',
                  borderColor: 'var(--ui-save)',
                  color: 'var(--ui-save-text)',
                }}
              >
                <Save className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Salvar</span>
              </button>
              <button
                type="button"
                onClick={handlePrintA4}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-all whitespace-nowrap cursor-pointer hover:opacity-90"
                style={{
                  backgroundColor: 'var(--ui-surface-subtle)',
                  borderColor: 'var(--ui-border-strong)',
                  color: 'var(--ui-text)',
                }}
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Imprimir</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportPdf('preview')}
                disabled={exportState !== 'idle'}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white rounded-xl transition-all disabled:opacity-60 whitespace-nowrap cursor-pointer hover:opacity-90"
                style={{ backgroundColor: 'var(--ui-accent)' }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>{exportState === 'pdf' ? 'Gerando...' : 'PDF 100%'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Scrollable Main Content */}
      <div className="flex-1 overflow-y-auto">
      <div className="w-full max-w-[1400px] mx-auto px-4 sm:px-6 py-5 space-y-5">

        {/* Status Feedback */}
        {feedback && (
          <div
            role="status"
            className="flex items-center justify-between gap-4 px-4 py-3 rounded-xl text-xs font-medium border"
            style={
              feedback.type === 'ok'
                ? {
                    backgroundColor: 'var(--ui-ok-bg)',
                    borderColor: 'var(--ui-ok-border)',
                    color: 'var(--ui-ok-text)',
                  }
                : {
                    backgroundColor: 'var(--ui-err-bg)',
                    borderColor: 'var(--ui-err-border)',
                    color: 'var(--ui-err-text)',
                  }
            }
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Fechar aviso"
              className="p-0.5 hover:opacity-70 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* ==================== ESTÚDIO A4 ==================== */}
        {activePage === 'estudio' && (
          <div className="space-y-4">
            <section className="rounded-2xl border overflow-hidden" style={surfaceStyle}>
              <div
                className="border-b"
                style={{
                  backgroundColor: 'var(--ui-surface)',
                  borderColor: 'var(--ui-border)',
                }}
              >
                <div className="px-3.5 sm:px-4 py-1.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setIsLayersExpanded((prev) => !prev)}
                    aria-expanded={isLayersExpanded}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium opacity-75 hover:opacity-100 transition-opacity cursor-pointer select-none"
                    style={{ color: 'var(--ui-text-secondary)' }}
                  >
                    <Layers className="w-3.5 h-3.5" style={{ color: 'var(--ui-accent)' }} />
                    <span>Camadas</span>
                    <span className="font-mono text-[10px] opacity-75 tabular-nums">
                      {layerItems.filter((item) => layers[item.key]).length}/{layerItems.length}
                    </span>
                    {isLayersExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {isLayersExpanded && (
                  <div
                    className="px-3.5 sm:px-4 pb-2.5 pt-1 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs border-t"
                    style={{ borderColor: 'var(--ui-border)' }}
                  >
                    {layerItems.map((item) => (
                      <label
                        key={item.key}
                        className="inline-flex items-center gap-1.5 cursor-pointer select-none font-medium"
                        style={{ color: 'var(--ui-text-secondary)' }}
                      >
                        <input
                          type="checkbox"
                          checked={layers[item.key]}
                          onChange={() => toggleLayer(item.key)}
                          className="w-3.5 h-3.5 rounded cursor-pointer"
                          style={{ accentColor: 'var(--ui-accent)' }}
                        />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-4 sm:p-6 overflow-auto" style={{ backgroundColor: 'var(--ui-canvas)' }}>
                <div className="mx-auto w-full">
                  <div
                    className="bg-white rounded-[3px] overflow-hidden"
                    style={{ boxShadow: 'var(--ui-shadow-sheet)' }}
                  >
                    <EnvelopeDieLineSvg
                      config={config}
                      geo={geo}
                      layers={layers}
                      showRulers={layers.rulers}
                      selectedRegion={selectedRegion}
                      onSelectRegion={(id) => setSelectedRegion((prev) => (prev === id ? null : id))}
                      className="w-full h-auto block"
                    />
                  </div>
                </div>

                <div
                  className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs px-1"
                  style={{ color: 'var(--ui-text-secondary)' }}
                >
                  {selectedInfo ? (
                    <div
                      className="flex items-center gap-2 font-mono tabular-nums font-medium"
                      style={{ color: 'var(--ui-text)' }}
                    >
                      <span className="font-sans font-bold">{selectedInfo.title}</span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedInfo.dims}</span>
                      <span aria-hidden="true">·</span>
                      <span style={{ color: 'var(--ui-text-muted)' }}>{selectedInfo.pos}</span>
                    </div>
                  ) : (
                    <span>Clique em qualquer área do envelope para inspecionar posição e tamanho.</span>
                  )}

                  <div className="flex items-center gap-4 font-mono text-[11px] shrink-0">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block w-4 h-0 border-t border-[#64748B]" />
                      Corte
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block w-4 h-0 border-t-2 border-dashed border-[#9F1239]" />
                      Dobra
                    </span>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ==================== ARTE E TEXTOS ==================== */}
        {activePage === 'arte' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-5 xl:sticky xl:top-5 space-y-4">
              <section className="rounded-2xl border overflow-hidden" style={surfaceStyle}>
                <div
                  className="px-5 py-3.5 border-b flex items-center justify-between"
                  style={{
                    backgroundColor: 'var(--ui-surface-subtle)',
                    borderColor: 'var(--ui-border)',
                  }}
                >
                  <span className="text-xs font-bold" style={{ color: 'var(--ui-text)' }}>
                    Prévia ao vivo
                  </span>
                  <button
                    type="button"
                    onClick={() => setActivePage('estudio')}
                    className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer hover:underline"
                    style={{ color: 'var(--ui-accent-text)' }}
                  >
                    Ver no molde A4
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div style={{ backgroundColor: 'var(--ui-canvas)' }}>
                  <SideBySidePreview config={config} />
                </div>
              </section>
            </div>

            <div className="xl:col-span-7 space-y-5">
              {/* Quick Recent Shortcuts Card */}
              <section className="rounded-2xl border p-5 space-y-3" style={surfaceStyle}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4" style={{ color: '#D97706' }} />
                    <h2 className="text-sm font-bold" style={{ color: 'var(--ui-text)' }}>
                      Atalhos rápidos
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {churchData?.logos?.[0] && (
                      <button
                        type="button"
                        onClick={handleUseChurchLogo}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer hover:opacity-85"
                        style={{
                          backgroundColor: 'var(--ui-accent-soft)',
                          borderColor: 'var(--ui-accent)',
                          color: 'var(--ui-accent-text)',
                        }}
                      >
                        Usar logo da igreja
                      </button>
                    )}
                    {recentAssets.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearRecentAssets}
                        className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer hover:opacity-85"
                        style={{
                          backgroundColor: 'var(--ui-surface-subtle)',
                          borderColor: 'var(--ui-border-strong)',
                          color: 'var(--ui-text-secondary)',
                        }}
                      >
                        Limpar
                      </button>
                    )}
                  </div>
                </div>
                {recentAssets.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    {recentAssets.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          if (p.target === 'front') handleFrontImageSelect(p.url, p.label);
                          else if (p.target === 'back') handleBackImageSelect(p.url, p.label);
                          else handleLogoSelect(p.url, p.label);
                        }}
                        className="p-1.5 rounded-xl border flex flex-col items-center gap-1.5 cursor-pointer hover:opacity-85 transition-opacity"
                        style={{
                          backgroundColor: 'var(--ui-surface-subtle)',
                          borderColor: 'var(--ui-border)',
                        }}
                      >
                        <img
                          src={p.url}
                          alt={p.label}
                          className="w-full h-14 object-cover rounded-lg bg-white"
                        />
                        <span
                          className="text-[10.5px] font-semibold truncate w-full text-center"
                          style={{ color: 'var(--ui-text-secondary)' }}
                        >
                          {p.label}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div
                    className="h-16 rounded-xl border border-dashed"
                    style={{
                      backgroundColor: 'var(--ui-surface-subtle)',
                      borderColor: 'var(--ui-border)',
                    }}
                    aria-label="Nenhum atalho recente"
                  />
                )}
              </section>

              {/* Images & Logo Card */}
              <section className="rounded-2xl border p-5 sm:p-6 space-y-5" style={surfaceStyle}>
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{ backgroundColor: 'rgba(124, 58, 237, 0.14)', color: '#7C3AED' }}
                  >
                    <ImageIcon className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold" style={{ color: 'var(--ui-text)' }}>
                      Imagens e Logo
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--ui-text-muted)' }}>
                      Tamanho ideal: 1299 × 2008 px em 300 DPI (proporção 11:17).
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  {/* Toggle: Separate vs Single shared image for front & back */}
                  <div
                    className="grid grid-cols-2 gap-1 p-1 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--ui-surface-subtle)',
                      borderColor: 'var(--ui-border)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleSingleImage(false)}
                      className="py-1.5 px-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                      style={
                        !useSingleImage
                          ? { backgroundColor: '#7C3AED', color: '#FFFFFF' }
                          : { color: 'var(--ui-text-secondary)' }
                      }
                    >
                      Separadas (Frente e Verso)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleSingleImage(true)}
                      className="py-1.5 px-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                      style={
                        useSingleImage
                          ? { backgroundColor: '#7C3AED', color: '#FFFFFF' }
                          : { color: 'var(--ui-text-secondary)' }
                      }
                    >
                      Imagem inteira (os 2 lados)
                    </button>
                  </div>

                  {useSingleImage ? (
                    <div className="space-y-2">
                      <ImageUploadSlot
                        label="Imagem inteira (cobre frente + verso)"
                        hint={`${formatCmFixed(geo.panelW * 2, 1).replace(' cm', '')} × ${formatCmFixed(geo.panelH, 1)}`}
                        dataUrl={spreadImageDataUrl}
                        fitMode={spreadImageFit}
                        onFitChange={(fit) => setSpreadImageFit(fit)}
                        rotationDeg={spreadRotation}
                        onRotate={(dir) => handleRotateImage('both', dir)}
                        onSelect={handleSharedImageSelect}
                        accentColor="#7C3AED"
                        onClear={() => {
                          setSpreadRotation(0);
                          setSpreadImageDataUrl(null);
                          setConfig((prev) => ({
                            ...prev,
                            frontImageDataUrl: null,
                            backImageDataUrl: null,
                          }));
                        }}
                      />
                      <p className="text-[11px] leading-snug" style={{ color: 'var(--ui-text-muted)' }}>
                        A metade esquerda da imagem é aplicada no lado esquerdo do envelope e a metade direita no lado direito, formando uma arte contínua na dobra.
                      </p>
                    </div>
                  ) : (
                    <>
                      <ImageUploadSlot
                        label="Imagem da Frente (esquerda)"
                        hint={`${formatCmFixed(geo.panelW, 1).replace(' cm', '')} × ${formatCmFixed(geo.panelH, 1)}`}
                        dataUrl={config.frontImageDataUrl}
                        fitMode={config.frontImageFit}
                        onFitChange={(fit) => updateConfig('frontImageFit', fit)}
                        rotationDeg={frontRotation}
                        onRotate={(dir) => handleRotateImage('front', dir)}
                        onSelect={handleFrontImageSelect}
                        accentColor="#7C3AED"
                        onClear={() => {
                          setFrontRotation(0);
                          updateConfig('frontImageDataUrl', null);
                        }}
                      />

                      <ImageUploadSlot
                        label="Imagem do Verso (direita)"
                        hint={`${formatCmFixed(geo.panelW, 1).replace(' cm', '')} × ${formatCmFixed(geo.panelH, 1)}`}
                        dataUrl={config.backImageDataUrl}
                        fitMode={config.backImageFit}
                        onFitChange={(fit) => updateConfig('backImageFit', fit)}
                        rotationDeg={backRotation}
                        onRotate={(dir) => handleRotateImage('back', dir)}
                        onSelect={handleBackImageSelect}
                        accentColor="#2563EB"
                        onClear={() => {
                          setBackRotation(0);
                          updateConfig('backImageDataUrl', null);
                        }}
                      />
                    </>
                  )}

                  <ImageUploadSlot
                    label="Logo (meio da frente + verso)"
                    hint="PNG ou JPG"
                    dataUrl={config.logoDataUrl}
                    accentColor="#0D9488"
                    onSelect={handleLogoSelect}
                    onClear={() => updateConfig('logoDataUrl', null)}
                  />

                  {config.logoDataUrl && (
                    <div
                      className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t"
                      style={{ borderColor: 'var(--ui-border)' }}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span style={{ color: 'var(--ui-text-secondary)' }}>Tamanho na frente</span>
                          <span className="font-mono font-semibold tabular-nums" style={{ color: 'var(--ui-text)' }}>
                            {formatCmFixed(config.frontLogoSizeCm, 1)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1.5}
                          max={15.0}
                          step={0.1}
                          value={config.frontLogoSizeCm}
                          onChange={(e) => updateConfig('frontLogoSizeCm', Number(e.target.value))}
                          className="w-full cursor-pointer"
                          style={{ accentColor: '#0D9488' }}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span style={{ color: 'var(--ui-text-secondary)' }}>Tamanho no verso</span>
                          <span className="font-mono font-semibold tabular-nums" style={{ color: 'var(--ui-text)' }}>
                            {formatCmFixed(config.backLogoSizeCm, 1)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1.5}
                          max={15.0}
                          step={0.1}
                          value={config.backLogoSizeCm}
                          onChange={(e) => updateConfig('backLogoSizeCm', Number(e.target.value))}
                          className="w-full cursor-pointer"
                          style={{ accentColor: '#0D9488' }}
                        />
                      </div>
                    </div>
                  )}

                  <label
                    className="flex items-center gap-2.5 text-xs font-medium cursor-pointer pt-2 border-t"
                    style={{
                      borderColor: 'var(--ui-border)',
                      color: 'var(--ui-text-secondary)',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={config.mirrorBackTopOnFlap}
                      onChange={(e) => updateConfig('mirrorBackTopOnFlap', e.target.checked)}
                      className="w-4 h-4 rounded cursor-pointer"
                      style={{ accentColor: 'var(--ui-accent)' }}
                    />
                    <span>Replicar topo {formatCmFixed(geo.topFlapH, 1)} do verso na tampa superior</span>
                  </label>
                </div>
              </section>

              {/* Front Texts Card */}
              <section className="rounded-2xl border p-5 sm:p-6 space-y-5" style={surfaceStyle}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{ backgroundColor: 'rgba(37, 99, 235, 0.14)', color: '#2563EB' }}
                    >
                      <Type className="w-4 h-4" />
                    </span>
                    <h2 className="text-sm font-bold" style={{ color: 'var(--ui-text)' }}>
                      Textos da Frente
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      className="inline-flex items-center p-0.5 rounded-lg border"
                      style={{
                        backgroundColor: 'var(--ui-surface-subtle)',
                        borderColor: 'var(--ui-border)',
                      }}
                    >
                      {(
                        [
                          { id: false, label: 'Sem sombra' },
                          { id: true, label: 'Com sombra' },
                        ] as { id: boolean; label: string }[]
                      ).map((opt) => (
                        <button
                          key={String(opt.id)}
                          type="button"
                          onClick={() => updateConfig('textShadowEnabled', opt.id)}
                          className="px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap"
                          style={
                            config.textShadowEnabled === opt.id
                              ? { backgroundColor: 'var(--ui-accent)', color: '#FFFFFF' }
                              : { color: 'var(--ui-text-secondary)' }
                          }
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div
                      className="inline-flex items-center p-0.5 rounded-lg border"
                      style={{
                        backgroundColor: 'var(--ui-surface-subtle)',
                        borderColor: 'var(--ui-border)',
                      }}
                    >
                      {(
                        [
                          { id: 'dark', label: 'Escuro', dot: '#0F172A' },
                          { id: 'light', label: 'Branco', dot: '#FFFFFF' },
                        ] as { id: TextColorMode; label: string; dot: string }[]
                      ).map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => updateConfig('textColorMode', mode.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap"
                          style={
                            config.textColorMode === mode.id
                              ? { backgroundColor: 'var(--ui-accent)', color: '#FFFFFF' }
                              : { color: 'var(--ui-text-secondary)' }
                          }
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full border shrink-0"
                            style={{ backgroundColor: mode.dot, borderColor: '#94A3B8' }}
                            aria-hidden="true"
                          />
                          {mode.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Member Quick Pick */}
                {members.length > 0 && (
                  <div className="relative">
                    <label
                      className="block text-xs font-medium mb-1.5"
                      style={{ color: 'var(--ui-text-secondary)' }}
                    >
                      Puxar nome do cadastro de membros (opcional)
                    </label>
                    <div className="relative">
                      <Search
                        className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                        style={{ color: 'var(--ui-text-muted)' }}
                      />
                      <input
                        type="text"
                        value={memberSearch}
                        onFocus={() => setShowMemberList(true)}
                        onChange={(e) => {
                          setMemberSearch(e.target.value);
                          setShowMemberList(true);
                        }}
                        placeholder="Pesquisar membro para preencher o nome..."
                        className="w-full pl-9 pr-3.5 py-2 text-xs border rounded-xl focus:outline-none focus:ring-2"
                        style={inputStyle}
                      />
                    </div>
                    {showMemberList && filteredMembers.length > 0 && (
                      <div
                        className="absolute z-30 left-0 right-0 mt-1 rounded-xl border shadow-lg overflow-hidden divide-y"
                        style={{
                          backgroundColor: 'var(--ui-surface)',
                          borderColor: 'var(--ui-border)',
                        }}
                      >
                        {filteredMembers.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              updateConfig('nomeText', m.nome || '');
                              setMemberSearch(m.nome || '');
                              setShowMemberList(false);
                            }}
                            className="w-full px-3.5 py-2 text-left text-xs flex items-center gap-2 cursor-pointer hover:opacity-80"
                            style={{ color: 'var(--ui-text)' }}
                          >
                            <User className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--ui-accent)' }} />
                            <span className="truncate font-semibold">{m.nome}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="field-ano"
                      className="block text-xs font-medium mb-1.5"
                      style={{ color: 'var(--ui-text-secondary)' }}
                    >
                      Ano (topo)
                    </label>
                    <input
                      id="field-ano"
                      type="text"
                      value={config.anoText}
                      onChange={(e) => updateConfig('anoText', e.target.value)}
                      placeholder="2026"
                      className="w-full px-3.5 py-2.5 text-sm font-mono border rounded-xl focus:outline-none focus:ring-2"
                      style={inputStyle}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="field-nome"
                      className="block text-xs font-medium mb-1.5"
                      style={{ color: 'var(--ui-text-secondary)' }}
                    >
                      Nome (abaixo de Ano)
                    </label>
                    <input
                      id="field-nome"
                      type="text"
                      value={config.nomeText}
                      onChange={(e) => updateConfig('nomeText', e.target.value)}
                      placeholder="Digite o nome"
                      className="w-full px-3.5 py-2.5 text-sm border rounded-xl focus:outline-none focus:ring-2"
                      style={inputStyle}
                    />
                  </div>
                </div>

                {/* Header Background */}
                <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--ui-border)' }}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-xs font-semibold block" style={{ color: 'var(--ui-text)' }}>
                        Fundo atrás de Ano e Nome
                      </span>
                      <span className="text-[11px] block" style={{ color: 'var(--ui-text-muted)' }}>
                        Destaca o cabeçalho sobre fotos ou fundos detalhados
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={config.headerBgEnabled}
                      aria-label="Ativar fundo atrás de Ano e Nome"
                      onClick={() => updateConfig('headerBgEnabled', !config.headerBgEnabled)}
                      className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                      style={{
                        backgroundColor: config.headerBgEnabled
                          ? 'var(--ui-accent)'
                          : 'var(--ui-border-strong)',
                      }}
                    >
                      <span
                        className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-sm transition-transform ${
                          config.headerBgEnabled ? 'translate-x-5.5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {config.headerBgEnabled && (
                    <div
                      className="rounded-xl border p-3.5 space-y-3.5"
                      style={{
                        backgroundColor: 'var(--ui-surface-subtle)',
                        borderColor: 'var(--ui-border)',
                      }}
                    >
                      {/* Row 1: Color swatches + Modern Picker */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs font-medium" style={{ color: 'var(--ui-text-secondary)' }}>
                          Cor do fundo
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[
                            { hex: '#FFFFFF', label: 'Branco' },
                            { hex: '#FAF7F0', label: 'Creme' },
                            { hex: '#FEF3C7', label: 'Dourado suave' },
                            { hex: '#1E293B', label: 'Azul marinho' },
                            { hex: '#000000', label: 'Preto' },
                          ].map(({ hex, label }) => {
                            const active = config.headerBgColor.toUpperCase() === hex;
                            return (
                              <button
                                key={hex}
                                type="button"
                                onClick={() => updateConfig('headerBgColor', hex)}
                                title={label}
                                aria-label={`Cor ${label}`}
                                className="w-6.5 h-6.5 rounded-lg border cursor-pointer transition-transform hover:scale-110"
                                style={{
                                  backgroundColor: hex,
                                  borderColor: active
                                    ? 'var(--ui-accent)'
                                    : 'rgba(15, 23, 42, 0.18)',
                                  boxShadow: active
                                    ? '0 0 0 2px var(--ui-accent-soft)'
                                    : undefined,
                                }}
                              />
                            );
                          })}
                          <div
                            className="h-5 w-px mx-0.5"
                            style={{ backgroundColor: 'var(--ui-border)' }}
                          />
                          <ModernColorPicker
                            value={config.headerBgColor}
                            onChange={(hex) => updateConfig('headerBgColor', hex)}
                            showHex
                            ariaLabel="Escolher cor do fundo de Ano e Nome"
                          />
                        </div>
                      </div>

                      {/* Row 2: Opacity Slider + Mini Preview */}
                      <div
                        className="flex flex-col sm:flex-row sm:items-center gap-3 pt-3 border-t"
                        style={{ borderColor: 'var(--ui-border)' }}
                      >
                        <div className="flex-1 flex items-center gap-3">
                          <span
                            className="text-xs font-medium whitespace-nowrap"
                            style={{ color: 'var(--ui-text-secondary)' }}
                          >
                            Opacidade
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={config.headerBgOpacity}
                            onChange={(e) => updateConfig('headerBgOpacity', Number(e.target.value))}
                            className="flex-1 cursor-pointer"
                            style={{ accentColor: 'var(--ui-accent)' }}
                          />
                          <span
                            className="text-[11px] font-mono font-semibold tabular-nums px-2 py-0.5 rounded-md border min-w-[44px] text-center"
                            style={{
                              backgroundColor: 'var(--ui-surface)',
                              borderColor: 'var(--ui-border)',
                              color: 'var(--ui-text)',
                            }}
                          >
                            {Math.round(config.headerBgOpacity * 100)}%
                          </span>
                        </div>

                        <div
                          className="sm:w-32 h-8 rounded-lg flex items-center justify-center border overflow-hidden shrink-0"
                          style={{
                            borderColor: 'var(--ui-border)',
                            backgroundImage:
                              'linear-gradient(45deg, #d6d3d1 25%, transparent 25%), linear-gradient(-45deg, #d6d3d1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #d6d3d1 75%), linear-gradient(-45deg, transparent 75%, #d6d3d1 75%)',
                            backgroundSize: '10px 10px',
                            backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0',
                            backgroundColor: '#f5f5f4',
                          }}
                          title="Prévia da faixa de fundo"
                        >
                          <div
                            className="w-full h-full flex items-center justify-center text-[10px] font-bold tracking-wider"
                            style={{
                              backgroundColor: hexToRgba(config.headerBgColor, config.headerBgOpacity),
                              color: config.textColorMode === 'light' ? '#FFFFFF' : '#1E293B',
                              fontFamily: "'Cinzel', 'Playfair Display', Georgia, serif",
                            }}
                          >
                            ANO {config.anoText.trim() || '2027'}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Verse & Reference */}
                <div className="space-y-3 pt-4 border-t" style={{ borderColor: 'var(--ui-border)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="field-versiculo"
                      className="text-xs font-semibold"
                      style={{ color: 'var(--ui-text)' }}
                    >
                      Versículo / Texto (embaixo na frente)
                    </label>
                    <div
                      className="inline-flex items-center p-0.5 rounded-lg border"
                      style={{
                        backgroundColor: 'var(--ui-surface-subtle)',
                        borderColor: 'var(--ui-border)',
                      }}
                    >
                      {(
                        [
                          { id: 'script', label: 'Cursiva' },
                          { id: 'serif', label: 'Serifa' },
                          { id: 'sans', label: 'Simples' },
                        ] as { id: VerseFontStyle; label: string }[]
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => updateConfig('verseFontStyle', f.id)}
                          className="px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer"
                          style={
                            config.verseFontStyle === f.id
                              ? { backgroundColor: 'var(--ui-accent)', color: '#FFFFFF' }
                              : { color: 'var(--ui-text-secondary)' }
                          }
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <textarea
                    id="field-versiculo"
                    rows={3}
                    value={config.verseText}
                    onChange={(e) => updateConfig('verseText', e.target.value)}
                    placeholder="Digite o texto ou versículo bíblico"
                    className="w-full px-3.5 py-2.5 text-sm border rounded-xl focus:outline-none focus:ring-2 resize-none leading-relaxed"
                    style={inputStyle}
                  />

                  <div>
                    <label
                      htmlFor="field-versiculo-ref"
                      className="block text-xs font-medium mb-1.5"
                      style={{ color: 'var(--ui-text-secondary)' }}
                    >
                      Referência do versículo
                    </label>
                    <input
                      id="field-versiculo-ref"
                      type="text"
                      value={config.verseRefText}
                      onChange={(e) => updateConfig('verseRefText', e.target.value)}
                      placeholder="Ex: 2 Coríntios 9:7"
                      className="w-full px-3.5 py-2.5 text-sm border rounded-xl focus:outline-none focus:ring-2"
                      style={inputStyle}
                    />
                  </div>
                </div>
              </section>

              {/* Back Texts Card */}
              <section className="rounded-2xl border p-5 sm:p-6 space-y-4" style={surfaceStyle}>
                <h2 className="text-sm font-bold" style={{ color: 'var(--ui-text)' }}>
                  Textos do Verso (vertical)
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="field-back-title"
                      className="block text-xs font-medium mb-1.5"
                      style={{ color: 'var(--ui-text-secondary)' }}
                    >
                      Palavra vertical
                    </label>
                    <input
                      id="field-back-title"
                      type="text"
                      value={config.backTitleText}
                      onChange={(e) => updateConfig('backTitleText', e.target.value)}
                      placeholder="DÍZIMO"
                      className="w-full px-3.5 py-2.5 text-sm border rounded-xl focus:outline-none focus:ring-2"
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="field-back-sub"
                      className="block text-xs font-medium mb-1.5"
                      style={{ color: 'var(--ui-text-secondary)' }}
                    >
                      Legenda lateral (opcional)
                    </label>
                    <input
                      id="field-back-sub"
                      type="text"
                      value={config.backSubtitleText}
                      onChange={(e) => updateConfig('backSubtitleText', e.target.value)}
                      placeholder="Ex: AD Aliança em Cristo"
                      className="w-full px-3.5 py-2.5 text-sm border rounded-xl focus:outline-none focus:ring-2"
                      style={inputStyle}
                    />
                  </div>
                </div>

                {hasAnyContent && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer hover:opacity-85"
                      style={{
                        backgroundColor: 'var(--ui-err-bg)',
                        borderColor: 'var(--ui-err-border)',
                        color: 'var(--ui-err-text)',
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Limpar campos e imagens
                    </button>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* ==================== MEDIDAS E ESCALA ==================== */}
        {activePage === 'medidas' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-5 space-y-5">
              <section className="rounded-2xl border p-5 space-y-4" style={surfaceStyle}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold" style={{ color: 'var(--ui-text)' }}>
                      Escala proporcional
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--ui-text-muted)' }}>
                      Aumenta ou diminui tudo junto mantendo a proporção.
                    </p>
                  </div>
                  <div
                    className="inline-flex items-center border rounded-lg overflow-hidden shrink-0"
                    style={{
                      backgroundColor: 'var(--ui-input)',
                      borderColor: 'var(--ui-border-strong)',
                    }}
                  >
                    <input
                      type="number"
                      min={50}
                      max={130}
                      step={1}
                      value={scalePercent}
                      onChange={(e) => {
                        const parsed = parseInt(e.target.value, 10);
                        if (Number.isFinite(parsed)) applyScalePercent(parsed);
                      }}
                      aria-label="Escala proporcional em porcentagem"
                      className="w-12 px-2 py-1.5 text-xs font-mono font-semibold tabular-nums text-right bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      style={{ color: 'var(--ui-text)' }}
                    />
                    <span className="text-[11px] font-mono pr-2 select-none" style={{ color: 'var(--ui-text-muted)' }}>
                      %
                    </span>
                    <div className="flex flex-col border-l" style={{ borderColor: 'var(--ui-border)' }}>
                      <button
                        type="button"
                        onClick={() => applyScalePercent(scalePercent + 1)}
                        className="px-2 py-0.5 cursor-pointer leading-none border-b hover:opacity-80"
                        style={{
                          backgroundColor: 'var(--ui-accent-soft)',
                          borderColor: 'var(--ui-border)',
                          color: 'var(--ui-accent-text)',
                        }}
                      >
                        <ChevronUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => applyScalePercent(scalePercent - 1)}
                        className="px-2 py-0.5 cursor-pointer leading-none hover:opacity-80"
                        style={{ color: 'var(--ui-text-secondary)' }}
                      >
                        <ChevronDown className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>

                <input
                  type="range"
                  min={50}
                  max={120}
                  step={1}
                  value={Math.min(120, Math.max(50, scalePercent))}
                  onChange={(e) => applyScalePercent(Number(e.target.value))}
                  className="w-full cursor-pointer"
                  style={{ accentColor: 'var(--ui-accent)' }}
                />

                <div className="grid grid-cols-5 gap-1.5">
                  {[85, 95, 100, 102, 105].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => applyScalePercent(pct)}
                      className="py-1.5 text-xs font-mono font-semibold tabular-nums rounded-lg border transition-all cursor-pointer"
                      style={
                        scalePercent === pct
                          ? {
                              backgroundColor: 'var(--ui-accent)',
                              borderColor: 'var(--ui-accent)',
                              color: '#FFFFFF',
                            }
                          : {
                              backgroundColor: 'var(--ui-surface-subtle)',
                              borderColor: 'var(--ui-border)',
                              color: 'var(--ui-text-secondary)',
                            }
                      }
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border p-5 space-y-4" style={surfaceStyle}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold" style={{ color: 'var(--ui-text)' }}>
                    Medidas individuais
                  </h2>
                  <button
                    type="button"
                    onClick={handleResetDimensions}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg border cursor-pointer hover:opacity-80"
                    style={{
                      backgroundColor: 'var(--ui-surface-subtle)',
                      borderColor: 'var(--ui-border)',
                      color: 'var(--ui-text-secondary)',
                    }}
                  >
                    <RotateCcw className="w-3 h-3" />
                    Padrão
                  </button>
                </div>

                <div className="space-y-1.5">
                  <CmStepper
                    label="Largura frente/verso"
                    value={config.panelWidthCm}
                    min={4.0}
                    max={14.5}
                    step={0.1}
                    onChange={(v) => updateConfig('panelWidthCm', v)}
                  />
                  <CmStepper
                    label="Altura frente/verso"
                    value={config.panelHeightCm}
                    min={6.0}
                    max={20.5}
                    step={0.1}
                    onChange={(v) => updateConfig('panelHeightCm', v)}
                  />
                  <CmStepper
                    label="Abas laterais"
                    value={config.sideFlapCm}
                    min={0.4}
                    max={4.0}
                    step={0.1}
                    onChange={(v) => updateConfig('sideFlapCm', v)}
                  />
                  <CmStepper
                    label="Tampa superior"
                    value={config.topFlapCm}
                    min={0.5}
                    max={6.0}
                    step={0.1}
                    onChange={(v) => updateConfig('topFlapCm', v)}
                  />
                  <CmStepper
                    label="Aba inferior"
                    value={config.bottomFlapCm}
                    min={0}
                    max={5.0}
                    step={0.1}
                    onChange={(v) => updateConfig('bottomFlapCm', v)}
                  />
                </div>

                <div className="grid grid-cols-3 gap-1.5 pt-2 border-t" style={{ borderColor: 'var(--ui-border)' }}>
                  {(
                    [
                      { size: 1.5, label: '1,5 cm' },
                      { size: 1.0, label: '1,0 cm' },
                      { size: 0, label: 'Sem aba' },
                    ] as { size: BottomFlapSize; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.size}
                      type="button"
                      onClick={() => updateConfig('bottomFlapCm', opt.size)}
                      className="px-2 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer"
                      style={
                        Math.abs(config.bottomFlapCm - opt.size) < 0.01
                          ? { backgroundColor: '#0D9488', borderColor: '#0D9488', color: '#FFFFFF' }
                          : {
                              backgroundColor: 'var(--ui-surface-subtle)',
                              borderColor: 'var(--ui-border)',
                              color: 'var(--ui-text-secondary)',
                            }
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border p-5 space-y-5" style={surfaceStyle}>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold" style={{ color: 'var(--ui-text)' }}>
                      Margem esquerda / direita
                    </span>
                    <span className="font-mono tabular-nums" style={{ color: 'var(--ui-text-muted)' }}>
                      E {formatCmFixed(geo.marginLeft, 1)} · D {formatCmFixed(geo.marginRight, 1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={geo.maxMarginLeft}
                    step={0.1}
                    value={geo.marginLeft}
                    onChange={(e) => updateConfig('marginLeftCm', Number(e.target.value))}
                    className="w-full cursor-pointer"
                    style={{ accentColor: '#0D9488' }}
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateConfig('marginLeftCm', 0)}
                      className="px-2 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer"
                      style={
                        Math.abs(geo.marginLeft) < 0.05
                          ? { backgroundColor: '#0D9488', borderColor: '#0D9488', color: '#FFFFFF' }
                          : {
                              backgroundColor: 'var(--ui-surface-subtle)',
                              borderColor: 'var(--ui-border)',
                              color: 'var(--ui-text-secondary)',
                            }
                      }
                    >
                      Esquerda
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig('marginLeftCm', Math.round((geo.maxMarginLeft / 2) * 100) / 100)
                      }
                      className="px-2 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer"
                      style={
                        Math.abs(geo.marginLeft - geo.maxMarginLeft / 2) < 0.08
                          ? { backgroundColor: '#0D9488', borderColor: '#0D9488', color: '#FFFFFF' }
                          : {
                              backgroundColor: 'var(--ui-surface-subtle)',
                              borderColor: 'var(--ui-border)',
                              color: 'var(--ui-text-secondary)',
                            }
                      }
                    >
                      Centro
                    </button>
                    <button
                      type="button"
                      onClick={() => updateConfig('marginLeftCm', geo.maxMarginLeft)}
                      className="px-2 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer"
                      style={
                        Math.abs(geo.marginLeft - geo.maxMarginLeft) < 0.05
                          ? { backgroundColor: '#0D9488', borderColor: '#0D9488', color: '#FFFFFF' }
                          : {
                              backgroundColor: 'var(--ui-surface-subtle)',
                              borderColor: 'var(--ui-border)',
                              color: 'var(--ui-text-secondary)',
                            }
                      }
                    >
                      Direita
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t" style={{ borderColor: 'var(--ui-border)' }}>
                  <div className="space-y-2">
                    <span className="block text-xs font-bold" style={{ color: 'var(--ui-text)' }}>
                      Abas laterais
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'both', label: 'Duas' },
                          { id: 'right-only', label: 'Direita' },
                        ] as { id: SideFlapMode; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateConfig('sideFlapMode', opt.id)}
                          className="py-2 text-xs font-semibold rounded-lg border cursor-pointer"
                          style={
                            config.sideFlapMode === opt.id
                              ? { backgroundColor: 'var(--ui-accent)', borderColor: 'var(--ui-accent)', color: '#FFFFFF' }
                              : {
                                  backgroundColor: 'var(--ui-surface-subtle)',
                                  borderColor: 'var(--ui-border)',
                                  color: 'var(--ui-text-secondary)',
                                }
                          }
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="block text-xs font-bold" style={{ color: 'var(--ui-text)' }}>
                      Ordem das faces
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'front-left', label: 'F | V' },
                          { id: 'back-left', label: 'V | F' },
                        ] as { id: FaceOrder; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateConfig('faceOrder', opt.id)}
                          className="py-2 text-xs font-semibold rounded-lg border cursor-pointer"
                          style={
                            config.faceOrder === opt.id
                              ? { backgroundColor: 'var(--ui-accent)', borderColor: 'var(--ui-accent)', color: '#FFFFFF' }
                              : {
                                  backgroundColor: 'var(--ui-surface-subtle)',
                                  borderColor: 'var(--ui-border)',
                                  color: 'var(--ui-text-secondary)',
                                }
                          }
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            </div>

            <div className="xl:col-span-7 space-y-5">
              {geo.warnings.length > 0 && (
                <div
                  className="p-3.5 rounded-xl border text-xs leading-relaxed flex items-start gap-2.5"
                  style={{
                    backgroundColor: 'var(--ui-warn-bg)',
                    borderColor: 'var(--ui-warn-border)',
                    color: 'var(--ui-warn-text)',
                  }}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{geo.warnings[0]}</span>
                </div>
              )}

              <section className="rounded-2xl border overflow-hidden" style={surfaceStyle}>
                <div
                  className="px-5 py-3 border-b flex items-center justify-between text-xs"
                  style={{
                    backgroundColor: 'var(--ui-surface-subtle)',
                    borderColor: 'var(--ui-border)',
                  }}
                >
                  <span className="font-bold" style={{ color: 'var(--ui-text)' }}>
                    Encaixe ao vivo na folha A4
                  </span>
                  <span className="font-mono tabular-nums" style={{ color: 'var(--ui-text-muted)' }}>
                    {formatCmFixed(geo.totalW, 1)} × {formatCmFixed(geo.totalH, 1)}
                  </span>
                </div>
                <div className="p-4 sm:p-5" style={{ backgroundColor: 'var(--ui-canvas)' }}>
                  <div
                    className="bg-white rounded-[3px] overflow-hidden"
                    style={{ boxShadow: 'var(--ui-shadow-sheet)' }}
                  >
                    <EnvelopeDieLineSvg
                      config={config}
                      geo={geo}
                      layers={layers}
                      showRulers={layers.rulers}
                      className="w-full h-auto block"
                    />
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border overflow-hidden" style={surfaceStyle}>
                <div
                  className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2"
                  style={{ borderColor: 'var(--ui-border)' }}
                >
                  <h2 className="text-sm font-bold" style={{ color: 'var(--ui-text)' }}>
                    Conferência das medidas (29,7 × 21,0 cm)
                  </h2>
                  <span className="text-xs font-mono tabular-nums" style={{ color: 'var(--ui-text-muted)' }}>
                    Escala {scalePercent}%
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr
                        className="border-b font-semibold"
                        style={{
                          backgroundColor: 'var(--ui-surface-subtle)',
                          borderColor: 'var(--ui-border)',
                          color: 'var(--ui-text-muted)',
                        }}
                      >
                        <th className="px-5 py-2.5">Parte</th>
                        <th className="px-4 py-2.5">Cálculo</th>
                        <th className="px-4 py-2.5">Medida</th>
                        <th className="px-4 py-2.5">Limite</th>
                        <th className="px-5 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {geo.auditRows.map((row) => (
                        <tr
                          key={row.label}
                          className="border-b last:border-b-0"
                          style={{ borderColor: 'var(--ui-border)' }}
                        >
                          <td className="px-5 py-3 font-semibold whitespace-nowrap" style={{ color: 'var(--ui-text)' }}>
                            {row.label}
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap" style={{ color: 'var(--ui-text-secondary)' }}>
                            {row.formula}
                          </td>
                          <td className="px-4 py-3 font-mono font-bold tabular-nums whitespace-nowrap" style={{ color: 'var(--ui-text)' }}>
                            {row.valueCm}
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap" style={{ color: 'var(--ui-text-muted)' }}>
                            {row.limitCm}
                          </td>
                          <td className="px-5 py-3 whitespace-nowrap font-semibold">
                            {row.status === 'ok' ? (
                              <span className="inline-flex items-center gap-1" style={{ color: 'var(--ui-save-text)' }}>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Exato
                              </span>
                            ) : row.status === 'overflow' ? (
                              <span className="inline-flex items-center gap-1" style={{ color: 'var(--ui-err-text)' }}>
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Ultrapassa A4
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1" style={{ color: 'var(--ui-warn-text)' }}>
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Margem justa
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </div>
        )}

        {/* ==================== PRÉVIA 3D ==================== */}
        {activePage === 'previa3d' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm" style={{ color: 'var(--ui-text-secondary)' }}>
                {activeNavMeta.description}
              </p>

              <div
                className="inline-flex items-center p-1 rounded-xl border shrink-0 self-start"
                style={{
                  backgroundColor: 'var(--ui-surface)',
                  borderColor: 'var(--ui-border)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setPreviewMode('assembled')}
                  className="px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  style={
                    previewMode === 'assembled'
                      ? { backgroundColor: '#D97706', color: '#FFFFFF' }
                      : { color: 'var(--ui-text-secondary)' }
                  }
                >
                  Montado 3D
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('faces')}
                  className="px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  style={
                    previewMode === 'faces'
                      ? { backgroundColor: '#D97706', color: '#FFFFFF' }
                      : { color: 'var(--ui-text-secondary)' }
                  }
                >
                  Frente e Verso
                </button>
              </div>
            </div>

            <section
              className="rounded-2xl border overflow-hidden min-h-[560px] flex items-center justify-center"
              style={{
                backgroundColor: 'var(--ui-canvas)',
                borderColor: 'var(--ui-border)',
              }}
            >
              {previewMode === 'assembled' ? (
                <AssembledEnvelopePreview config={config} />
              ) : (
                <SideBySidePreview config={config} />
              )}
            </section>
          </div>
        )}

        {/* ==================== EXPORTAR E SALVAR ==================== */}
        {activePage === 'exportar' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="rounded-2xl border p-6 flex flex-col justify-between gap-5" style={surfaceStyle}>
                <div className="flex items-start gap-3.5">
                  <span
                    className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: 'var(--ui-accent)' }}
                  >
                    <FileText className="w-5 h-5" />
                  </span>
                  <div className="space-y-1">
                    <h2 className="text-base font-bold" style={{ color: 'var(--ui-text)' }}>
                      PDF para Impressão (.pdf)
                    </h2>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--ui-text-secondary)' }}>
                      Gera folha A4 paisagem (29,7 × 21,0 cm) em alta nitidez, pronta para imprimir em 100% sem redimensionar.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportPdf('preview')}
                    disabled={exportState !== 'idle'}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white rounded-xl hover:opacity-90 disabled:opacity-60 cursor-pointer"
                    style={{ backgroundColor: 'var(--ui-accent)' }}
                  >
                    <Printer className="w-4 h-4" />
                    {exportState === 'pdf' ? 'Gerando...' : 'Visualizar PDF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportPdf('download')}
                    disabled={exportState !== 'idle'}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl border hover:opacity-85 disabled:opacity-60 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--ui-surface-subtle)',
                      borderColor: 'var(--ui-border-strong)',
                      color: 'var(--ui-text)',
                    }}
                  >
                    <Download className="w-4 h-4" />
                    Baixar direto
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border p-6 flex flex-col justify-between gap-5" style={surfaceStyle}>
                <div className="flex items-start gap-3.5">
                  <span
                    className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: 'var(--ui-pptx)' }}
                  >
                    <FileSpreadsheet className="w-5 h-5" />
                  </span>
                  <div className="space-y-1">
                    <h2 className="text-base font-bold" style={{ color: 'var(--ui-text)' }}>
                      PowerPoint Editável (.pptx)
                    </h2>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--ui-text-secondary)' }}>
                      Arquivo editável em A4 paisagem com textos, imagens, logo, abas e linhas de corte e dobra separados.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleExportPptx}
                  disabled={exportState !== 'idle'}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white rounded-xl hover:opacity-90 disabled:opacity-60 cursor-pointer"
                  style={{ backgroundColor: 'var(--ui-pptx)' }}
                >
                  <Download className="w-4 h-4" />
                  {exportState === 'pptx' ? 'Gerando PPTX...' : 'Baixar PowerPoint (.pptx)'}
                </button>
              </div>

              <div className="rounded-2xl border p-6 flex flex-col justify-between gap-5" style={surfaceStyle}>
                <div className="flex items-start gap-3.5">
                  <span
                    className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: 'var(--ui-svg)' }}
                  >
                    <FileCode2 className="w-5 h-5" />
                  </span>
                  <div className="space-y-1">
                    <h2 className="text-base font-bold" style={{ color: 'var(--ui-text)' }}>
                      SVG Vetorial (.svg)
                    </h2>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--ui-text-secondary)' }}>
                      Ideal para CorelDRAW, Illustrator, Silhouette ou plotters de recorte com linhas precisas em milímetros.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleExportSvg}
                  disabled={exportState !== 'idle'}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white rounded-xl hover:opacity-90 disabled:opacity-60 cursor-pointer"
                  style={{ backgroundColor: 'var(--ui-svg)' }}
                >
                  <Download className="w-4 h-4" />
                  Baixar SVG Vetorial
                </button>
              </div>

              <div className="rounded-2xl border p-6 flex flex-col justify-between gap-5" style={surfaceStyle}>
                <div className="flex items-start gap-3.5">
                  <span
                    className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: '#D97706' }}
                  >
                    <Printer className="w-5 h-5" />
                  </span>
                  <div className="space-y-1">
                    <h2 className="text-base font-bold" style={{ color: 'var(--ui-text)' }}>
                      Impressão direta A4
                    </h2>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--ui-text-secondary)' }}>
                      Abre a prévia em escala real A4 paisagem (29,7 × 21,0 cm) para imprimir sem margens extras.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handlePrintA4}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white rounded-xl hover:opacity-90 cursor-pointer"
                  style={{ backgroundColor: '#D97706' }}
                >
                  <Printer className="w-4 h-4" />
                  Imprimir agora
                </button>
              </div>
            </div>

            <section className="rounded-2xl border p-6 space-y-4" style={surfaceStyle}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <span
                    className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: 'var(--ui-save)' }}
                  >
                    <Save className="w-5 h-5" />
                  </span>
                  <div className="space-y-1">
                    <h2 className="text-base font-bold" style={{ color: 'var(--ui-text)' }}>
                      Configurações salvas neste navegador
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--ui-text-secondary)' }}>
                      {savedMeta
                        ? `Último salvamento em ${formatSavedTimestamp(savedMeta.savedAt)}. Carregamento automático ao abrir o estúdio.`
                        : 'Salve suas medidas, textos, cores, escala, camadas e imagens para voltar exatamente de onde parou.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSaveSettings}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white rounded-xl hover:opacity-90 cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: 'var(--ui-save)' }}
                  >
                    <Save className="w-4 h-4" />
                    Salvar agora
                  </button>

                  {savedMeta && (
                    <>
                      <button
                        type="button"
                        onClick={handleRestoreSaved}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-xl border hover:opacity-85 cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: 'var(--ui-surface-subtle)',
                          borderColor: 'var(--ui-border-strong)',
                          color: 'var(--ui-text)',
                        }}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restaurar
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteSaved}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-xl border hover:opacity-85 cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: 'var(--ui-err-bg)',
                          borderColor: 'var(--ui-err-border)',
                          color: 'var(--ui-err-text)',
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Apagar
                      </button>
                    </>
                  )}
                </div>
              </div>
            </section>

            <section className="rounded-2xl border overflow-hidden" style={surfaceStyle}>
              <div className="px-6 py-4 border-b" style={{ borderColor: 'var(--ui-border)' }}>
                <h2 className="text-sm font-bold" style={{ color: 'var(--ui-text)' }}>
                  Resumo do envelope atual
                </h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-px" style={{ backgroundColor: 'var(--ui-border)' }}>
                <div className="p-5 space-y-1" style={{ backgroundColor: 'var(--ui-surface)' }}>
                  <span className="block text-xs" style={{ color: 'var(--ui-text-muted)' }}>Faces (cada)</span>
                  <span className="block text-sm font-mono font-bold tabular-nums" style={{ color: 'var(--ui-text)' }}>
                    {formatCmFixed(geo.panelW, 1).replace(' cm', '')} × {formatCmFixed(geo.panelH, 1)}
                  </span>
                </div>
                <div className="p-5 space-y-1" style={{ backgroundColor: 'var(--ui-surface)' }}>
                  <span className="block text-xs" style={{ color: 'var(--ui-text-muted)' }}>Molde total</span>
                  <span className="block text-sm font-mono font-bold tabular-nums" style={{ color: 'var(--ui-text)' }}>
                    {formatCmFixed(geo.totalW, 1).replace(' cm', '')} × {formatCmFixed(geo.totalH, 1)}
                  </span>
                </div>
                <div className="p-5 space-y-1" style={{ backgroundColor: 'var(--ui-surface)' }}>
                  <span className="block text-xs" style={{ color: 'var(--ui-text-muted)' }}>Escala</span>
                  <span className="block text-sm font-mono font-bold tabular-nums" style={{ color: 'var(--ui-text)' }}>
                    {scalePercent}%
                  </span>
                </div>
                <div className="p-5 space-y-1" style={{ backgroundColor: 'var(--ui-surface)' }}>
                  <span className="block text-xs" style={{ color: 'var(--ui-text-muted)' }}>Margens (E / D)</span>
                  <span className="block text-sm font-mono font-bold tabular-nums" style={{ color: 'var(--ui-text)' }}>
                    {formatCmFixed(geo.marginLeft, 1).replace(' cm', '')} / {formatCmFixed(geo.marginRight, 1)}
                  </span>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ==================== IMAGENS 8K (LINKS & PRÉVIAS) ==================== */}
        {activePage === 'imagens8k' && (
          <ImageLinksTab
            onApplyFront={(url, label) => {
              setUseSingleImage(false);
              handleFrontImageSelect(url, label);
            }}
            onApplyBack={(url, label) => {
              setUseSingleImage(false);
              handleBackImageSelect(url, label);
            }}
            onApplyBoth={(url, label) => {
              setUseSingleImage(true);
              handleSharedImageSelect(url, label);
            }}
          />
        )}

        {/* ==================== MEMBROS (LOTE) ==================== */}
        {activePage === 'membros' && (
          <MembrosEnvelopeTab
            config={config}
            geo={geo}
            layers={layers}
            members={members}
            selectedKeys={selectedMemberKeys}
            onChangeSelectedKeys={setSelectedMemberKeys}
            includeBlank={includeBlankEnvelope}
            onChangeIncludeBlank={setIncludeBlankEnvelope}
            onEditArt={() => setActivePage('arte')}
          />
        )}

        {/* ==================== FORMULÁRIO INTERNO ==================== */}
        {activePage === 'formulario' && (
          <FormularioDizimoTab
            members={members}
            selectedKeys={selectedMemberKeys}
            onChangeSelectedKeys={setSelectedMemberKeys}
            includeBlank={includeBlankEnvelope}
            onChangeIncludeBlank={setIncludeBlankEnvelope}
            anoText={config.anoText}
            onChangeAnoText={(value) => updateConfig('anoText', value)}
            panelWidthCm={geo.panelW}
            panelHeightCm={geo.panelH}
            onOpenMembersTab={() => setActivePage('membros')}
          />
        )}

        {/* ==================== RODAPÉ INFORMATIVO ==================== */}
        <footer
          className="rounded-2xl border p-4 sm:p-5 space-y-3"
          style={surfaceStyle}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="min-w-0 flex items-center gap-2.5">
              <span
                className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: activeNavMeta.iconColor }}
              >
                <activeNavMeta.icon className="w-4.5 h-4.5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-tight truncate" style={{ color: 'var(--ui-text)' }}>
                  Envelope de Dízimo A4 <span className="font-medium opacity-70">/ {activeNavMeta.label}</span>
                </p>
                <p className="text-[11px] font-mono tabular-nums truncate" style={{ color: 'var(--ui-text-muted)' }}>
                  Folha A4 paisagem 29,7 × 21,0 cm · Escala {scalePercent}%
                </p>
              </div>
            </div>

            <div className="space-y-0.5 md:text-right">
              <p className="text-xs sm:text-sm" style={{ color: 'var(--ui-text-secondary)' }}>
                {activeNavMeta.description}
              </p>
              <p className="text-xs font-mono tabular-nums" style={{ color: 'var(--ui-text-muted)' }}>
                Frente/Verso {formatCmFixed(geo.panelW, 1).replace(' cm', '')} × {formatCmFixed(geo.panelH, 1)} · Molde total {formatCmFixed(geo.totalW, 1).replace(' cm', '')} × {formatCmFixed(geo.totalH, 1)} · Margem E {formatCmFixed(geo.marginLeft, 1)}
              </p>
            </div>
          </div>

          {geo.warnings.length > 0 && (
            <div
              className="p-3 rounded-xl border text-xs leading-relaxed flex items-start gap-2.5"
              style={{
                backgroundColor: 'var(--ui-warn-bg)',
                borderColor: 'var(--ui-warn-border)',
                color: 'var(--ui-warn-text)',
              }}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{geo.warnings[0]}</span>
            </div>
          )}
        </footer>
      </div>
      </div>
    </div>
  );
}
