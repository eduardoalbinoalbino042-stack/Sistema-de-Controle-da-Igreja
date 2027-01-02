import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Languages,
  Link2,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';

export interface ImageSiteLink {
  id: string;
  name: string;
  url: string;
  category: string;
  previewUrl?: string;
  note?: string;
  isDefault?: boolean;
  createdAt: string;
}

export interface QuickSearchPreset {
  id: string;
  label: string;
  pt: string;
  en: string;
  hint: string;
}

interface ImageLinksTabProps {
  onApplyFront?: (url: string, label: string) => void;
  onApplyBack?: (url: string, label: string) => void;
  onApplyBoth?: (url: string, label: string) => void;
  onApplySingle?: (url: string, label: string) => void;
  applySingleLabel?: string;
  quickPresets?: readonly QuickSearchPreset[];
  searchPlaceholder?: string;
}

const LINKS_STORAGE_KEY = 'molde-envelope-a4:image-links-8k:v1';

const CATEGORIES = [
  'Todos',
  'Sites 8K grátis',
  'Natureza',
  'Texturas',
  'Fundos limpos',
  'Sacra / Igreja',
  'Outro',
];

const DEFAULT_ENVELOPE_PRESETS: readonly QuickSearchPreset[] = [
  {
    id: 'lavoura-uva',
    label: 'Lavoura de uva',
    pt: 'vinhedo ao amanhecer luz dourada paisagem',
    en: 'vineyard golden hour sunlight landscape copy space',
    hint: 'Uvas, parreira e luz suave com espaço para texto',
  },
  {
    id: 'lavoura-trigo',
    label: 'Lavoura de trigo',
    pt: 'campo de trigo ao amanhecer luz dourada paisagem',
    en: 'wheat field golden hour sunrise landscape copy space',
    hint: 'Trigo dourado e horizonte aberto com espaço para texto',
  },
];

const DEFAULT_SITE_LINKS: ImageSiteLink[] = [
  {
    id: 'default-unsplash',
    name: 'Unsplash — Luz Dourada & Natureza',
    url: 'https://unsplash.com/s/photos/golden-light-nature',
    category: 'Sites 8K grátis',
    note: 'Fotos grátis de altíssima resolução, sem marca d’água.',
    isDefault: true,
    createdAt: '2027-01-01T00:00:00.000Z',
  },
  {
    id: 'default-pexels',
    name: 'Pexels — Fundos Claros 4K/8K',
    url: 'https://www.pexels.com/pt-br/procurar/fundo%20claro%20dourado/',
    category: 'Fundos limpos',
    note: 'Ótimo para fundos suaves que destacam versículo e logo.',
    isDefault: true,
    createdAt: '2027-01-01T00:00:01.000Z',
  },
  {
    id: 'default-pixabay',
    name: 'Pixabay — Trigo, Uvas e Texturas',
    url: 'https://pixabay.com/pt/images/search/trigo%20uva/',
    category: 'Natureza',
    note: 'Fotos, ilustrações e vetores grátis para uso em igreja.',
    isDefault: true,
    createdAt: '2027-01-01T00:00:02.000Z',
  },
  {
    id: 'default-pinterest',
    name: 'Pinterest — Ideias e Fundos',
    url: 'https://br.pinterest.com',
    category: 'Sites 8K grátis',
    note: 'Ótimo para buscar referências, molduras e fundos criativos.',
    isDefault: true,
    createdAt: '2027-01-01T00:00:03.000Z',
  },
  {
    id: 'default-adobe-stock',
    name: 'Adobe Stock — Imagens em Alta Resolução',
    url: 'https://stock.adobe.com/br',
    category: 'Sites 8K grátis',
    note: 'Banco de fotos e ilustrações em alta qualidade (possui acervo grátis).',
    isDefault: true,
    createdAt: '2027-01-01T00:00:04.000Z',
  },
  {
    id: 'default-freepik',
    name: 'Freepik Grátis — Artes Sacras',
    url: 'https://br.freepik.com/fotos-vetores-gratis/fundo-igreja-dourado',
    category: 'Sacra / Igreja',
    note: 'Filtre pela opção “Grátis” para baixar fundos e vetores.',
    isDefault: true,
    createdAt: '2027-01-01T00:00:05.000Z',
  },
];

const PT_EN_PHRASES: [string, string][] = [
  ['raios de sol', 'sunbeams'],
  ['pôr do sol', 'sunset'],
  ['por do sol', 'sunset'],
  ['nascer do sol', 'sunrise'],
  ['campo de trigo', 'wheat field'],
  ['ramo de oliveira', 'olive branch'],
  ['ramos de oliveira', 'olive branches'],
  ['bíblia aberta', 'open bible'],
  ['biblia aberta', 'open bible'],
  ['pomba branca', 'white dove'],
  ['fundo claro', 'light background'],
  ['fundo dourado', 'golden background'],
  ['fundo branco', 'white background'],
  ['luz dourada', 'golden light'],
  ['céu dourado', 'golden sky'],
  ['ceu dourado', 'golden sky'],
  ['papel texturizado', 'textured paper'],
  ['flores brancas', 'white flowers'],
];

const PT_EN_WORDS: Record<string, string> = {
  trigo: 'wheat',
  uva: 'grapes',
  uvas: 'grapes',
  parreira: 'vineyard',
  vinhedo: 'vineyard',
  oliveira: 'olive',
  dourado: 'golden',
  dourada: 'golden',
  ouro: 'gold',
  sol: 'sun',
  luz: 'light',
  raios: 'rays',
  céu: 'sky',
  ceu: 'sky',
  nuvem: 'cloud',
  nuvens: 'clouds',
  amanhecer: 'sunrise',
  entardecer: 'sunset',
  noite: 'night',
  estrela: 'star',
  estrelas: 'stars',
  bíblia: 'bible',
  biblia: 'bible',
  cruz: 'cross',
  pomba: 'dove',
  igreja: 'church',
  sagrado: 'sacred',
  sagrada: 'sacred',
  cristão: 'christian',
  cristao: 'christian',
  paz: 'peace',
  esperança: 'hope',
  esperanca: 'hope',
  fé: 'faith',
  fe: 'faith',
  pão: 'bread',
  pao: 'bread',
  vinho: 'wine',
  cálice: 'chalice',
  calice: 'chalice',
  chama: 'flame',
  fogo: 'fire',
  flor: 'flower',
  flores: 'flowers',
  folha: 'leaf',
  folhas: 'leaves',
  árvore: 'tree',
  arvore: 'tree',
  campo: 'field',
  montanha: 'mountain',
  montanhas: 'mountains',
  água: 'water',
  agua: 'water',
  rio: 'river',
  mar: 'ocean',
  natureza: 'nature',
  paisagem: 'landscape',
  fundo: 'background',
  textura: 'texture',
  papel: 'paper',
  mármore: 'marble',
  marmore: 'marble',
  marfim: 'ivory',
  creme: 'cream',
  bege: 'beige',
  branco: 'white',
  branca: 'white',
  azul: 'blue',
  verde: 'green',
  claro: 'light',
  clara: 'light',
  escuro: 'dark',
  escura: 'dark',
  suave: 'soft',
  limpo: 'clean',
  minimalista: 'minimalist',
  elegante: 'elegant',
  clássico: 'classic',
  classico: 'classic',
  moldura: 'frame',
  borda: 'border',
  coroa: 'crown',
  cordeiro: 'lamb',
  leão: 'lion',
  leao: 'lion',
  de: 'of',
  do: 'of',
  da: 'of',
  e: 'and',
  com: 'with',
  em: 'in',
};

function quickDictionaryTranslate(input: string): string {
  let text = input.trim().toLowerCase();
  for (const [pt, en] of PT_EN_PHRASES) {
    if (text.includes(pt)) {
      text = text.split(pt).join(en);
    }
  }
  const tokens = text.split(/\s+/).filter(Boolean);
  const translated = tokens.map((word) => {
    const clean = word.replace(/[.,;!?()]/g, '');
    return PT_EN_WORDS[clean] ?? word;
  });
  return translated.join(' ').trim();
}

function sanitizeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function getHostnameLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return url;
  }
}

function slugifyQuery(q: string): string {
  return encodeURIComponent(
    q
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s-]+/g, '')
      .trim()
      .replace(/\s+/g, '-')
  );
}

function buildSearchUrlForSite(baseUrl: string, query: string, useEnglish: boolean): string {
  const cleanQuery = query.trim();
  const safeBase = sanitizeHttpUrl(baseUrl);
  if (!cleanQuery) return safeBase || '#';

  // Custom placeholder support: e.g., https://example.com/search?q={query}
  if (baseUrl.includes('{query}')) {
    const replaced = baseUrl.replace(/\{query\}/g, encodeURIComponent(cleanQuery));
    return sanitizeHttpUrl(replaced) || safeBase || '#';
  }

  if (!safeBase) return '#';

  try {
    const parsed = new URL(safeBase);
    const host = parsed.hostname.toLowerCase();
    const encoded = encodeURIComponent(cleanQuery);
    const slug = slugifyQuery(cleanQuery);

    if (host.includes('unsplash.com')) {
      return `https://unsplash.com/s/photos/${slug || encoded}`;
    }
    if (host.includes('pexels.com')) {
      return useEnglish
        ? `https://www.pexels.com/search/${encoded}/`
        : `https://www.pexels.com/pt-br/procurar/${encoded}/`;
    }
    if (host.includes('pixabay.com')) {
      return useEnglish
        ? `https://pixabay.com/images/search/${encoded}/`
        : `https://pixabay.com/pt/images/search/${encoded}/`;
    }
    if (host.includes('pinterest.com')) {
      return useEnglish
        ? `https://www.pinterest.com/search/pins/?q=${encoded}`
        : `https://br.pinterest.com/search/pins/?q=${encoded}`;
    }
    if (host.includes('stock.adobe.com')) {
      return useEnglish
        ? `https://stock.adobe.com/search?k=${encoded}`
        : `https://stock.adobe.com/br/search?k=${encoded}`;
    }
    if (host.includes('freepik.com')) {
      return useEnglish
        ? `https://www.freepik.com/free-photos-vectors/${slug || encoded}`
        : `https://br.freepik.com/fotos-vetores-gratis/${slug || encoded}`;
    }

    // Generic fallback: update common search query parameter if present
    for (const key of ['q', 'query', 'search', 's', 'k']) {
      if (parsed.searchParams.has(key)) {
        parsed.searchParams.set(key, cleanQuery);
        return parsed.toString();
      }
    }

    return parsed.toString();
  } catch {
    return safeBase;
  }
}

function readSavedLinks(): ImageSiteLink[] {
  try {
    const raw = window.localStorage.getItem(LINKS_STORAGE_KEY);
    if (!raw) return DEFAULT_SITE_LINKS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_SITE_LINKS;
    const filtered = parsed.filter(
      (item): item is ImageSiteLink =>
        Boolean(item && typeof item.id === 'string' && typeof item.name === 'string' && typeof item.url === 'string')
    );
    const adobeStockDefault = DEFAULT_SITE_LINKS.find((d) => d.id === 'default-adobe-stock');
    const pinterestDefault = DEFAULT_SITE_LINKS.find((d) => d.id === 'default-pinterest');
    let migrated = false;
    const next = filtered.map((item) => {
      if (
        adobeStockDefault &&
        (item.id === 'default-wallpaperscraft' || item.url.includes('wallpaperscraft.com/catalog/nature/3840x2160'))
      ) {
        migrated = true;
        return adobeStockDefault;
      }
      if (
        pinterestDefault &&
        (item.id === 'default-4kwallpapers' || item.url.includes('4kwallpapers.com/nature'))
      ) {
        migrated = true;
        return pinterestDefault;
      }
      return item;
    });
    if (migrated) {
      persistLinks(next);
    }
    return next;
  } catch {
    return DEFAULT_SITE_LINKS;
  }
}

function persistLinks(links: ImageSiteLink[]): void {
  try {
    window.localStorage.setItem(LINKS_STORAGE_KEY, JSON.stringify(links));
  } catch {
    // Ignore storage quota errors
  }
}

export const ImageLinksTab: React.FC<ImageLinksTabProps> = ({
  onApplyFront,
  onApplyBack,
  onApplyBoth,
  onApplySingle,
  applySingleLabel = 'Aplicar como fundo',
  quickPresets,
  searchPlaceholder = 'Ex.: campo de trigo e uvas dourado, céu com raios de sol...',
}) => {
  const activePresets = quickPresets && quickPresets.length > 0 ? quickPresets : DEFAULT_ENVELOPE_PRESETS;
  const [links, setLinks] = useState<ImageSiteLink[]>(() => readSavedLinks());
  const [siteFilterSearch, setSiteFilterSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Todos');

  // Desired image search & optional PT -> EN translation
  const [imageQuery, setImageQuery] = useState('');
  const [translateToEnglish, setTranslateToEnglish] = useState(false);
  const [englishQuery, setEnglishQuery] = useState('');
  const [translating, setTranslating] = useState(false);
  const translateTimerRef = useRef<number | null>(null);

  // Registration form
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('Sites 8K grátis');
  const [previewUrl, setPreviewUrl] = useState('');
  const [note, setNote] = useState('');

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!translateToEnglish || !imageQuery.trim()) {
      setTranslating(false);
      if (!imageQuery.trim()) setEnglishQuery('');
      return;
    }

    // Keep curated English prompt when a quick preset is active
    const matchedPreset = activePresets.find(
      (p) => p.pt.toLowerCase() === imageQuery.trim().toLowerCase()
    );
    if (matchedPreset) {
      if (translateTimerRef.current) {
        window.clearTimeout(translateTimerRef.current);
      }
      setTranslating(false);
      setEnglishQuery(matchedPreset.en);
      return;
    }

    const instant = quickDictionaryTranslate(imageQuery);
    setEnglishQuery(instant);

    if (translateTimerRef.current) {
      window.clearTimeout(translateTimerRef.current);
    }

    const controller = new AbortController();
    translateTimerRef.current = window.setTimeout(async () => {
      setTranslating(true);
      try {
        const res = await fetch(
          `https://api.mymemory.translated.net/get?q=${encodeURIComponent(imageQuery.trim())}&langpair=pt-BR|en`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = await res.json();
          const apiText = String(data?.responseData?.translatedText || '').trim();
          if (apiText && !apiText.toUpperCase().includes('MYMEMORY WARNING')) {
            setEnglishQuery(apiText);
          }
        }
      } catch {
        // Keep instant dictionary translation on offline/abort
      } finally {
        setTranslating(false);
      }
    }, 380);

    return () => {
      if (translateTimerRef.current) window.clearTimeout(translateTimerRef.current);
      controller.abort();
    };
  }, [imageQuery, translateToEnglish, activePresets]);

  const effectiveQuery = translateToEnglish
    ? (englishQuery.trim() || imageQuery.trim())
    : imageQuery.trim();

  const filteredLinks = useMemo(() => {
    const term = siteFilterSearch.trim().toLowerCase();
    return links.filter((item) => {
      if (categoryFilter !== 'Todos' && item.category !== categoryFilter) return false;
      if (!term) return true;
      return (
        item.name.toLowerCase().includes(term) ||
        item.url.toLowerCase().includes(term) ||
        (item.note || '').toLowerCase().includes(term)
      );
    });
  }, [links, siteFilterSearch, categoryFilter]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setUrl('');
    setCategory('Sites 8K grátis');
    setPreviewUrl('');
    setNote('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const validUrl = url.includes('{query}')
      ? sanitizeHttpUrl(url.replace(/\{query\}/g, 'teste'))
        ? url.trim()
        : null
      : sanitizeHttpUrl(url);

    if (!cleanName) {
      setFeedback({ type: 'err', text: 'Informe um nome para o site ou imagem.' });
      return;
    }
    if (!validUrl) {
      setFeedback({ type: 'err', text: 'Informe um link válido (ex.: https://unsplash.com/...).' });
      return;
    }

    const validPreview = previewUrl.trim() ? sanitizeHttpUrl(previewUrl) : null;
    if (previewUrl.trim() && !validPreview) {
      setFeedback({ type: 'err', text: 'O link da imagem de prévia é inválido.' });
      return;
    }

    let next: ImageSiteLink[];
    if (editingId) {
      next = links.map((item) =>
        item.id === editingId
          ? {
              ...item,
              name: cleanName,
              url: validUrl,
              category,
              previewUrl: validPreview || undefined,
              note: note.trim() || undefined,
            }
          : item
      );
      setFeedback({ type: 'ok', text: 'Link atualizado com sucesso.' });
    } else {
      const created: ImageSiteLink = {
        id: `link-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: cleanName,
        url: validUrl,
        category,
        previewUrl: validPreview || undefined,
        note: note.trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      next = [created, ...links];
      setFeedback({ type: 'ok', text: 'Novo link cadastrado na sua lista.' });
    }

    setLinks(next);
    persistLinks(next);
    resetForm();
  };

  const handleEdit = (item: ImageSiteLink) => {
    setIsRegisterOpen(true);
    setEditingId(item.id);
    setName(item.name);
    setUrl(item.url);
    setCategory(item.category);
    setPreviewUrl(item.previewUrl || '');
    setNote(item.note || '');
    setFeedback(null);
  };

  const handleDelete = (id: string) => {
    const next = links.filter((item) => item.id !== id);
    setLinks(next);
    persistLinks(next);
    if (editingId === id) resetForm();
    setFeedback({ type: 'ok', text: 'Link removido.' });
  };

  const handleRestoreDefaults = () => {
    const existingUrls = new Set(links.map((l) => l.url));
    const missing = DEFAULT_SITE_LINKS.filter((d) => !existingUrls.has(d.url));
    if (missing.length === 0) {
      setFeedback({ type: 'ok', text: 'Todos os sites sugeridos já estão na lista.' });
      return;
    }
    const next = [...links, ...missing];
    setLinks(next);
    persistLinks(next);
    setFeedback({ type: 'ok', text: `${missing.length} site(s) sugerido(s) restaurado(s).` });
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      setFeedback({ type: 'err', text: 'Não foi possível copiar o link.' });
    }
  };

  const surfaceStyle: React.CSSProperties = {
    backgroundColor: 'var(--ui-surface)',
    borderColor: 'var(--ui-border)',
    color: 'var(--ui-text)',
  };

  const inputStyle: React.CSSProperties = {
    backgroundColor: 'var(--ui-surface-subtle)',
    borderColor: 'var(--ui-border)',
    color: 'var(--ui-text)',
  };

  return (
    <div className="space-y-5">
      {/* Smart Image Search Bar with PT -> EN Translation Toggle */}
      <section className="rounded-2xl border p-5 space-y-3.5" style={surfaceStyle}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold" style={{ color: 'var(--ui-text)' }}>
              Pesquisar imagem nos sites abaixo
            </h2>
            <p className="text-xs" style={{ color: 'var(--ui-text-muted)' }}>
              Digite a imagem que você procura e clique em <strong>Abrir site</strong> para pesquisar direto
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={translateToEnglish}
            onClick={() => setTranslateToEnglish((prev) => !prev)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all"
            style={
              translateToEnglish
                ? {
                    backgroundColor: 'var(--ui-accent)',
                    borderColor: 'var(--ui-accent)',
                    color: '#FFFFFF',
                  }
                : {
                    backgroundColor: 'var(--ui-surface-subtle)',
                    borderColor: 'var(--ui-border-strong)',
                    color: 'var(--ui-text-secondary)',
                  }
            }
          >
            <Languages className="w-4 h-4 shrink-0" />
            <span>Traduzir para o inglês</span>
            <span
              className="text-[10px] font-bold px-1.5 py-0.5 rounded-md"
              style={{
                backgroundColor: translateToEnglish ? 'rgba(255,255,255,0.2)' : 'rgba(15,23,42,0.08)',
              }}
            >
              {translateToEnglish ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className={translateToEnglish ? 'md:col-span-7' : 'md:col-span-12'}>
            <label className="block space-y-1">
              <span className="text-xs font-semibold" style={{ color: 'var(--ui-text-secondary)' }}>
                Qual imagem você quer?
              </span>
              <div className="relative">
                <Search
                  className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--ui-text-muted)' }}
                />
                <input
                  type="text"
                  value={imageQuery}
                  onChange={(e) => setImageQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full h-10 pl-9 pr-9 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                  style={inputStyle}
                />
                {imageQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageQuery('');
                      setEnglishQuery('');
                    }}
                    aria-label="Limpar pesquisa"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md cursor-pointer hover:opacity-75"
                    style={{ color: 'var(--ui-text-muted)' }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </label>
          </div>

          {translateToEnglish && (
            <div className="md:col-span-5">
              <label className="block space-y-1">
                <span
                  className="text-xs font-semibold flex items-center gap-1.5"
                  style={{ color: 'var(--ui-accent-text)' }}
                >
                  Termo em inglês usado na busca
                  {translating && <Loader2 className="w-3 h-3 animate-spin" />}
                </span>
                <input
                  type="text"
                  value={englishQuery}
                  onChange={(e) => setEnglishQuery(e.target.value)}
                  placeholder="Tradução automática aparece aqui..."
                  className="w-full h-10 px-3 rounded-xl border text-sm font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                  style={{
                    backgroundColor: 'var(--ui-accent-soft)',
                    borderColor: 'var(--ui-accent)',
                    color: 'var(--ui-text)',
                  }}
                />
              </label>
            </div>
          )}
        </div>

        <div
          className="flex flex-wrap items-center gap-2 pt-2 border-t"
          style={{ borderColor: 'var(--ui-border)' }}
        >
          <span
            className="text-[11px] font-semibold inline-flex items-center gap-1 mr-1"
            style={{ color: 'var(--ui-text-muted)' }}
          >
            <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--ui-accent-text)' }} />
            Prompts prontos:
          </span>
          {activePresets.map((preset) => {
            const isActive = imageQuery.trim().toLowerCase() === preset.pt.toLowerCase();
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.hint}
                onClick={() => {
                  setImageQuery(preset.pt);
                  setEnglishQuery(preset.en);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all hover:opacity-90"
                style={
                  isActive
                    ? {
                        backgroundColor: 'var(--ui-accent)',
                        borderColor: 'var(--ui-accent)',
                        color: '#FFFFFF',
                      }
                    : {
                        backgroundColor: 'var(--ui-surface-subtle)',
                        borderColor: 'var(--ui-border-strong)',
                        color: 'var(--ui-text)',
                      }
                }
              >
                {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                <span>{preset.label}</span>
              </button>
            );
          })}
          {activePresets.some((p) => p.pt.toLowerCase() === imageQuery.trim().toLowerCase()) && (
            <span className="text-[11px]" style={{ color: 'var(--ui-text-muted)' }}>
              Prompt pronto — agora clique em <strong>Pesquisar</strong> no site desejado.
            </span>
          )}
        </div>
      </section>

      {/* Register + Saved Sites Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Collapsible Form Card (vertical only, original sidebar format) */}
        <section
          className="xl:col-span-4 rounded-2xl border overflow-hidden xl:sticky xl:top-5"
          style={surfaceStyle}
        >
          <div
            className="px-5 py-4 flex items-center justify-between gap-2 cursor-pointer select-none"
            style={{
              backgroundColor: isRegisterOpen ? 'var(--ui-surface-subtle)' : 'var(--ui-surface)',
            }}
            onClick={() => setIsRegisterOpen((prev) => !prev)}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Link2 className="w-4 h-4 shrink-0" style={{ color: 'var(--ui-accent-text)' }} />
              <h3 className="text-sm font-bold truncate" style={{ color: 'var(--ui-text)' }}>
                {editingId ? 'Editar link salvo' : 'Cadastrar link de site 8K'}
              </h3>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {editingId && isRegisterOpen && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    resetForm();
                  }}
                  className="p-1 rounded-lg cursor-pointer hover:opacity-75"
                  style={{ color: 'var(--ui-text-muted)' }}
                  aria-label="Cancelar edição"
                  title="Cancelar edição"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                aria-expanded={isRegisterOpen}
                onClick={(e) => {
                  e.stopPropagation();
                  setIsRegisterOpen((prev) => !prev);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: 'var(--ui-surface)',
                  borderColor: 'var(--ui-border-strong)',
                  color: 'var(--ui-text-secondary)',
                }}
              >
                {isRegisterOpen ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    Recolher
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    Expandir
                  </>
                )}
              </button>
            </div>
          </div>

          {isRegisterOpen && (
            <form
              onSubmit={handleSubmit}
              className="p-5 border-t space-y-3"
              style={{ borderColor: 'var(--ui-border)' }}
            >
              <label className="block space-y-1">
                <span className="text-xs font-semibold" style={{ color: 'var(--ui-text-secondary)' }}>
                  Nome do site ou coleção
                </span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Unsplash — Céu Dourado"
                  className="w-full h-9 px-3 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                  style={inputStyle}
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold" style={{ color: 'var(--ui-text-secondary)' }}>
                  Link do site (URL)
                </span>
                <input
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://site.com/busca?q={query}"
                  className="w-full h-9 px-3 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                  style={inputStyle}
                />
                <span className="text-[10px] block" style={{ color: 'var(--ui-text-muted)' }}>
                  Opcional: use <code>{'{query}'}</code> onde o termo pesquisado deve entrar.
                </span>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold" style={{ color: 'var(--ui-text-secondary)' }}>
                  Categoria
                </span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border text-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                  style={inputStyle}
                >
                  {CATEGORIES.filter((c) => c !== 'Todos').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold" style={{ color: 'var(--ui-text-secondary)' }}>
                  URL de imagem de prévia (opcional)
                </span>
                <input
                  type="text"
                  value={previewUrl}
                  onChange={(e) => setPreviewUrl(e.target.value)}
                  placeholder="https://.../foto.jpg (para ver miniatura)"
                  className="w-full h-9 px-3 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                  style={inputStyle}
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold" style={{ color: 'var(--ui-text-secondary)' }}>
                  Observação (opcional)
                </span>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ex.: Baixar na opção Original / 8K"
                  className="w-full h-9 px-3 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                  style={inputStyle}
                />
              </label>

              {feedback && (
                <div
                  className="rounded-xl border p-2.5 text-xs flex items-start gap-2"
                  style={
                    feedback.type === 'ok'
                      ? {
                          backgroundColor: 'var(--ui-ok-bg)',
                          borderColor: 'var(--ui-ok-border)',
                          color: 'var(--ui-ok-text)',
                        }
                      : {
                          backgroundColor: 'var(--ui-warn-bg)',
                          borderColor: 'var(--ui-warn-border)',
                          color: 'var(--ui-warn-text)',
                        }
                  }
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{feedback.text}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer transition-opacity hover:opacity-90"
                style={{ backgroundColor: 'var(--ui-accent)' }}
              >
                {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {editingId ? 'Salvar alterações' : 'Adicionar link'}
              </button>
            </form>
          )}
        </section>

        {/* Registered Sites List */}
        <section className="xl:col-span-8 rounded-2xl border overflow-hidden" style={surfaceStyle}>
          <div
            className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2"
            style={{
              backgroundColor: 'var(--ui-surface-subtle)',
              borderColor: 'var(--ui-border)',
            }}
          >
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 shrink-0" style={{ color: 'var(--ui-accent-text)' }} />
              <h3 className="text-sm font-bold" style={{ color: 'var(--ui-text)' }}>
                Sites cadastrados ({filteredLinks.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={handleRestoreDefaults}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: 'var(--ui-surface)',
                borderColor: 'var(--ui-border)',
                color: 'var(--ui-text-secondary)',
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar sugestões
            </button>
          </div>

          <div
            className="px-5 py-3 border-b flex flex-col sm:flex-row gap-2.5"
            style={{ borderColor: 'var(--ui-border)' }}
          >
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--ui-text-muted)' }}
              />
              <input
                type="text"
                value={siteFilterSearch}
                onChange={(e) => setSiteFilterSearch(e.target.value)}
                placeholder="Filtrar sites salvos..."
                className="w-full h-9 pl-9 pr-3 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                style={inputStyle}
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filtrar por categoria"
              className="h-9 px-3 rounded-xl border text-xs font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              style={inputStyle}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredLinks.length === 0 ? (
              <div className="md:col-span-2 py-10 text-center space-y-1">
                <p className="text-sm font-semibold" style={{ color: 'var(--ui-text)' }}>
                  Nenhum link encontrado
                </p>
                <p className="text-xs" style={{ color: 'var(--ui-text-muted)' }}>
                  Cadastre um novo site ao lado ou limpe os filtros de busca.
                </p>
              </div>
            ) : (
              filteredLinks.map((item) => {
                const targetUrl = buildSearchUrlForSite(item.url, effectiveQuery, translateToEnglish);
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border overflow-hidden flex flex-col"
                    style={{
                      backgroundColor: 'var(--ui-surface-subtle)',
                      borderColor: 'var(--ui-border)',
                    }}
                  >
                    {item.previewUrl ? (
                      <div
                        className="relative w-full h-28 overflow-hidden border-b bg-black/5"
                        style={{ borderColor: 'var(--ui-border)' }}
                      >
                        <img
                          src={item.previewUrl}
                          alt={item.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : null}

                    <div className="p-3.5 flex-1 flex flex-col gap-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold leading-snug truncate" style={{ color: 'var(--ui-text)' }}>
                            {item.name}
                          </p>
                          <p className="text-[11px] font-mono truncate mt-0.5" style={{ color: 'var(--ui-text-muted)' }}>
                            {getHostnameLabel(targetUrl)}
                          </p>
                        </div>
                        <span
                          className="text-[10px] font-semibold px-2 py-0.5 rounded-md border shrink-0 whitespace-nowrap"
                          style={{
                            backgroundColor: 'var(--ui-surface)',
                            borderColor: 'var(--ui-border)',
                            color: 'var(--ui-text-secondary)',
                          }}
                        >
                          {item.category}
                        </span>
                      </div>

                      {item.note && (
                        <p className="text-[11px] leading-relaxed" style={{ color: 'var(--ui-text-secondary)' }}>
                          {item.note}
                        </p>
                      )}

                      {item.previewUrl && onApplySingle && (
                        <button
                          type="button"
                          onClick={() => {
                            onApplySingle(item.previewUrl!, item.name);
                            setFeedback({ type: 'ok', text: `Prévia de "${item.name}" aplicada como fundo.` });
                          }}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer hover:opacity-85"
                          style={{
                            backgroundColor: 'var(--ui-surface)',
                            borderColor: 'var(--ui-border)',
                            color: 'var(--ui-text)',
                          }}
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          {applySingleLabel}
                        </button>
                      )}

                      {item.previewUrl && !onApplySingle && (onApplyFront || onApplyBack || onApplyBoth) && (
                        <div className="grid grid-cols-3 gap-1">
                          {onApplyFront && (
                            <button
                              type="button"
                              onClick={() => {
                                onApplyFront(item.previewUrl!, item.name);
                                setFeedback({ type: 'ok', text: `Prévia de "${item.name}" aplicada na frente.` });
                              }}
                              className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-semibold cursor-pointer hover:opacity-85"
                              style={{
                                backgroundColor: 'var(--ui-surface)',
                                borderColor: 'var(--ui-border)',
                                color: 'var(--ui-text)',
                              }}
                            >
                              <ImageIcon className="w-3 h-3" />
                              Frente
                            </button>
                          )}
                          {onApplyBack && (
                            <button
                              type="button"
                              onClick={() => {
                                onApplyBack(item.previewUrl!, item.name);
                                setFeedback({ type: 'ok', text: `Prévia de "${item.name}" aplicada no verso.` });
                              }}
                              className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-semibold cursor-pointer hover:opacity-85"
                              style={{
                                backgroundColor: 'var(--ui-surface)',
                                borderColor: 'var(--ui-border)',
                                color: 'var(--ui-text)',
                              }}
                            >
                              <ImageIcon className="w-3 h-3" />
                              Verso
                            </button>
                          )}
                          {onApplyBoth && (
                            <button
                              type="button"
                              onClick={() => {
                                onApplyBoth(item.previewUrl!, item.name);
                                setFeedback({ type: 'ok', text: `Prévia de "${item.name}" aplicada nos 2 lados.` });
                              }}
                              className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-semibold cursor-pointer hover:opacity-85"
                              style={{
                                backgroundColor: 'var(--ui-surface)',
                                borderColor: 'var(--ui-border)',
                                color: 'var(--ui-text)',
                              }}
                            >
                              2 lados
                            </button>
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-1.5 mt-auto pt-1">
                        <a
                          href={targetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold text-white hover:opacity-90 max-w-[180px]"
                          style={{ backgroundColor: 'var(--ui-accent)' }}
                          title={effectiveQuery ? `Abrir pesquisando: ${effectiveQuery}` : 'Abrir site'}
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            {effectiveQuery ? `Pesquisar` : 'Abrir site'}
                          </span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopy(item.id, targetUrl)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer hover:opacity-85"
                          style={{
                            backgroundColor: 'var(--ui-surface)',
                            borderColor: 'var(--ui-border)',
                            color: 'var(--ui-text)',
                          }}
                        >
                          {copiedId === item.id ? (
                            <>
                              <Check className="w-3 h-3" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copiar
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEdit(item)}
                          aria-label={`Editar ${item.name}`}
                          className="ml-auto p-1.5 rounded-lg border cursor-pointer hover:opacity-85"
                          style={{
                            backgroundColor: 'var(--ui-surface)',
                            borderColor: 'var(--ui-border)',
                            color: 'var(--ui-text-secondary)',
                          }}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          aria-label={`Excluir ${item.name}`}
                          className="p-1.5 rounded-lg border cursor-pointer hover:opacity-85"
                          style={{
                            backgroundColor: 'var(--ui-surface)',
                            borderColor: 'var(--ui-border)',
                            color: '#DC2626',
                          }}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
