import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Link2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ENVELOPE_ART_PRESETS } from '../constants/assets';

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

interface BuiltInPreview {
  id: string;
  title: string;
  subtitle: string;
  url: string;
  recommended: 'front' | 'back' | 'both';
}

interface ImageLinksTabProps {
  onApplyFront: (url: string, label: string) => void;
  onApplyBack: (url: string, label: string) => void;
  onApplyBoth: (url: string, label: string) => void;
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

const BUILT_IN_PREVIEWS: BuiltInPreview[] = [
  {
    id: 'front-classic-8k',
    title: 'Frente Clássica Dourada',
    subtitle: 'Trigo, uvas e raios de sol · centro limpo',
    url: ENVELOPE_ART_PRESETS.frontArt,
    recommended: 'front',
  },
  {
    id: 'back-classic-8k',
    title: 'Verso Clássico Dourado',
    subtitle: 'Ramos de oliveira e uvas · fundo marfim',
    url: ENVELOPE_ART_PRESETS.backArt,
    recommended: 'back',
  },
  {
    id: 'wheat-sunrise-8k',
    title: 'Campo de Trigo ao Amanhecer',
    subtitle: 'Panorâmica 8K · ideal para frente e verso',
    url: '/assets/aistudio/envelope_preview_wheat_8k.jpg',
    recommended: 'both',
  },
  {
    id: 'golden-sky-8k',
    title: 'Céu Dourado & Raios de Luz',
    subtitle: 'Panorâmica 8K · suave para textos escuros',
    url: '/assets/aistudio/envelope_preview_sky_8k.jpg',
    recommended: 'both',
  },
  {
    id: 'wheat-border-classic',
    title: 'Moldura Trigo & Uvas',
    subtitle: 'Arte vertical · borda botânica tradicional',
    url: ENVELOPE_ART_PRESETS.wheatBorder,
    recommended: 'front',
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
    id: 'default-4kwallpapers',
    name: '4KWallpapers — Natureza 4K e 8K',
    url: 'https://4kwallpapers.com/nature/',
    category: 'Sites 8K grátis',
    note: 'Paisagens panorâmicas em resolução 4K/5K/8K.',
    isDefault: true,
    createdAt: '2027-01-01T00:00:03.000Z',
  },
  {
    id: 'default-wallpaperscraft',
    name: 'WallpapersCraft — Paisagens Ultra HD',
    url: 'https://wallpaperscraft.com/catalog/nature/3840x2160',
    category: 'Natureza',
    note: 'Permite escolher a resolução exata antes de baixar.',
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

function readSavedLinks(): ImageSiteLink[] {
  try {
    const raw = window.localStorage.getItem(LINKS_STORAGE_KEY);
    if (!raw) return DEFAULT_SITE_LINKS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_SITE_LINKS;
    return parsed.filter(
      (item): item is ImageSiteLink =>
        Boolean(item && typeof item.id === 'string' && typeof item.name === 'string' && typeof item.url === 'string')
    );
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
}) => {
  const [links, setLinks] = useState<ImageSiteLink[]>(() => readSavedLinks());
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Todos');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('Sites 8K grátis');
  const [previewUrl, setPreviewUrl] = useState('');
  const [note, setNote] = useState('');

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filteredLinks = useMemo(() => {
    const term = search.trim().toLowerCase();
    return links.filter((item) => {
      if (categoryFilter !== 'Todos' && item.category !== categoryFilter) return false;
      if (!term) return true;
      return (
        item.name.toLowerCase().includes(term) ||
        item.url.toLowerCase().includes(term) ||
        (item.note || '').toLowerCase().includes(term)
      );
    });
  }, [links, search, categoryFilter]);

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
    const validUrl = sanitizeHttpUrl(url);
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
      {/* Built-in Ready Previews */}
      <section className="rounded-2xl border overflow-hidden" style={surfaceStyle}>
        <div
          className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: 'var(--ui-surface-subtle)',
            borderColor: 'var(--ui-border)',
          }}
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 shrink-0" style={{ color: '#D97706' }} />
            <div>
              <h2 className="text-sm font-bold leading-tight" style={{ color: 'var(--ui-text)' }}>
                Prévias prontas em alta resolução
              </h2>
              <p className="text-xs" style={{ color: 'var(--ui-text-muted)' }}>
                Clique para aplicar direto na frente, no verso ou como imagem inteira nos 2 lados
              </p>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {BUILT_IN_PREVIEWS.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border overflow-hidden flex flex-col"
              style={{
                backgroundColor: 'var(--ui-surface-subtle)',
                borderColor: 'var(--ui-border)',
              }}
            >
              <div
                className="relative w-full overflow-hidden border-b bg-black/5"
                style={{
                  aspectRatio: item.recommended === 'both' ? '16 / 10' : '3 / 4',
                  maxHeight: 150,
                  borderColor: 'var(--ui-border)',
                }}
              >
                <img
                  src={item.url}
                  alt={item.title}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="p-3 flex-1 flex flex-col gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold leading-snug truncate" style={{ color: 'var(--ui-text)' }}>
                    {item.title}
                  </p>
                  <p className="text-[11px] leading-snug mt-0.5 line-clamp-2" style={{ color: 'var(--ui-text-muted)' }}>
                    {item.subtitle}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-1 mt-auto pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onApplyFront(item.url, item.title);
                      setFeedback({ type: 'ok', text: `"${item.title}" aplicada na frente.` });
                    }}
                    className="px-1.5 py-1.5 rounded-lg border text-[10px] font-semibold cursor-pointer transition-opacity hover:opacity-85"
                    style={
                      item.recommended === 'front'
                        ? {
                            backgroundColor: 'var(--ui-accent)',
                            borderColor: 'var(--ui-accent)',
                            color: '#FFFFFF',
                          }
                        : {
                            backgroundColor: 'var(--ui-surface)',
                            borderColor: 'var(--ui-border)',
                            color: 'var(--ui-text)',
                          }
                    }
                  >
                    Frente
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onApplyBack(item.url, item.title);
                      setFeedback({ type: 'ok', text: `"${item.title}" aplicada no verso.` });
                    }}
                    className="px-1.5 py-1.5 rounded-lg border text-[10px] font-semibold cursor-pointer transition-opacity hover:opacity-85"
                    style={
                      item.recommended === 'back'
                        ? {
                            backgroundColor: 'var(--ui-accent)',
                            borderColor: 'var(--ui-accent)',
                            color: '#FFFFFF',
                          }
                        : {
                            backgroundColor: 'var(--ui-surface)',
                            borderColor: 'var(--ui-border)',
                            color: 'var(--ui-text)',
                          }
                    }
                  >
                    Verso
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onApplyBoth(item.url, item.title);
                      setFeedback({ type: 'ok', text: `"${item.title}" aplicada inteira nos 2 lados.` });
                    }}
                    className="px-1.5 py-1.5 rounded-lg border text-[10px] font-semibold cursor-pointer transition-opacity hover:opacity-85"
                    style={
                      item.recommended === 'both'
                        ? {
                            backgroundColor: 'var(--ui-accent)',
                            borderColor: 'var(--ui-accent)',
                            color: '#FFFFFF',
                          }
                        : {
                            backgroundColor: 'var(--ui-surface)',
                            borderColor: 'var(--ui-border)',
                            color: 'var(--ui-text)',
                          }
                    }
                  >
                    2 lados
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Register + Saved Sites Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Form Card */}
        <section className="xl:col-span-4 rounded-2xl border p-5 space-y-4 xl:sticky xl:top-5" style={surfaceStyle}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 shrink-0" style={{ color: 'var(--ui-accent-text)' }} />
              <h3 className="text-sm font-bold" style={{ color: 'var(--ui-text)' }}>
                {editingId ? 'Editar link salvo' : 'Cadastrar link de site 8K'}
              </h3>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="p-1 rounded-lg cursor-pointer hover:opacity-75"
                style={{ color: 'var(--ui-text-muted)' }}
                aria-label="Cancelar edição"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold" style={{ color: 'var(--ui-text-secondary)' }}>
                Nome do site ou coleção
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Unsplash — Céu Dourado"
                className="w-full h-9 px-3 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-amber-600/30"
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
                placeholder="https://unsplash.com/..."
                className="w-full h-9 px-3 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                style={inputStyle}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold" style={{ color: 'var(--ui-text-secondary)' }}>
                Categoria
              </span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border text-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-600/30"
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
                className="w-full h-9 px-3 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-amber-600/30"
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
                className="w-full h-9 px-3 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-amber-600/30"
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
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar site, categoria ou observação..."
                className="w-full h-9 pl-9 pr-3 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                style={inputStyle}
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filtrar por categoria"
              className="h-9 px-3 rounded-xl border text-xs font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-600/30"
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
                const safeHref = sanitizeHttpUrl(item.url) || '#';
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
                            {getHostnameLabel(item.url)}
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

                      {item.previewUrl && (
                        <div className="grid grid-cols-3 gap-1">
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
                        </div>
                      )}

                      <div className="flex items-center gap-1.5 mt-auto pt-1">
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold text-white hover:opacity-90"
                          style={{ backgroundColor: 'var(--ui-accent)' }}
                        >
                          <ExternalLink className="w-3 h-3" />
                          Abrir site
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopy(item.id, item.url)}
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
