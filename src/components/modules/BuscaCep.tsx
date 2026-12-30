import { useState, useCallback, FormEvent, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  MapPin,
  Copy,
  Check,
  Loader2,
  ExternalLink,
  Compass,
  Clock,
  Trash2,
  Building2,
  Navigation,
} from 'lucide-react';
import {
  smartSearch,
  searchByStreet,
  AddressResult,
  formatCep,
} from '../../services/searchService';
import { showSuccess, showWarning } from '../../lib/alerts';

const BRAZIL_UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
];

const QUICK_EXAMPLES = [
  '19800-010',
  'Av. Paulista, São Paulo',
  '01001-000',
  'Copacabana, Rio de Janeiro',
];

const HISTORY_KEY = 'church_cep_recent_searches';

function loadHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    return [];
  }
}

function saveHistory(items: string[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 6)));
  } catch {
    // Ignore storage errors
  }
}

function buildOsmEmbedUrl(lat: number, lon: number): string {
  const delta = 0.004;
  const bbox = `${(lon - delta).toFixed(5)},${(lat - delta).toFixed(5)},${(lon + delta).toFixed(5)},${(lat + delta).toFixed(5)}`;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat.toFixed(5)},${lon.toFixed(5)}`;
}

function buildGoogleMapsUrl(result: AddressResult): string {
  if (typeof result.lat === 'number' && typeof result.lon === 'number') {
    return `https://www.google.com/maps/search/?api=1&query=${result.lat},${result.lon}`;
  }
  const query = [result.logradouro, result.bairro, result.localidade, result.uf, result.cep]
    .filter((p) => p && p !== 'Não informado')
    .join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export default function BuscaCep() {
  const [mode, setMode] = useState<'quick' | 'street'>('quick');
  const [query, setQuery] = useState('');
  const [uf, setUf] = useState('SP');
  const [city, setCity] = useState('');
  const [street, setStreet] = useState('');

  const [results, setResults] = useState<AddressResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [activeMapIndex, setActiveMapIndex] = useState<number | null>(null);

  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  const pushHistory = (label: string) => {
    const clean = label.trim();
    if (!clean) return;
    setHistory((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      saveHistory(next);
      return next;
    });
  };

  const runQuickSearch = useCallback(async (searchTerm: string) => {
    const term = searchTerm.trim();
    if (!term) {
      showWarning('Digite algo para buscar', 'Informe um CEP, rua ou nome de local.');
      return;
    }

    setIsLoading(true);
    setHasSearched(true);
    setActiveMapIndex(null);
    try {
      const data = await smartSearch(term);
      setResults(data);
      pushHistory(term);
      if (data.length > 0 && typeof data[0].lat === 'number') {
        setActiveMapIndex(0);
      }
    } catch {
      setResults([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleQuickSubmit = (e?: FormEvent) => {
    if (e) e.preventDefault();
    runQuickSearch(query);
  };

  const handleStreetSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (city.trim().length < 2 || street.trim().length < 2) {
      showWarning('Campos incompletos', 'Informe pelo menos a cidade e o nome da rua.');
      return;
    }

    setIsLoading(true);
    setHasSearched(true);
    setActiveMapIndex(null);
    try {
      const data = await searchByStreet(uf, city, street);
      setResults(data);
      pushHistory(`${street.trim()}, ${city.trim()} - ${uf}`);
    } catch {
      setResults([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = async (text: string, key: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showSuccess(message);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      showWarning('Não foi possível copiar', text);
    }
  };

  const handleQueryChange = (val: string) => {
    // Auto-mask when user types only digits up to 8 chars
    const digitsOnly = val.replace(/\D/g, '');
    if (digitsOnly.length > 0 && /^[\d\-]+$/.test(val) && digitsOnly.length <= 8) {
      setQuery(formatCep(digitsOnly));
    } else {
      setQuery(val);
    }
  };

  const clearHistory = () => {
    setHistory([]);
    saveHistory([]);
  };

  return (
    <div className="h-full w-full overflow-y-auto overflow-x-hidden px-4 sm:px-6 py-4 sm:py-6">
      <div className="max-w-5xl mx-auto space-y-5 pb-16">
        {/* Header & Mode Switch */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-5 pt-4 pb-0 border-b border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Compass className="w-5 h-5" />
                </span>
                <div>
                  <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight">
                    Busca CEP e Endereços
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Consulte por CEP, nome da rua, bairro ou localidade — com mapa e link direto.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMode('quick')}
                className={`relative px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'quick'
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                CEP ou Endereço
                {mode === 'quick' && (
                  <motion.div
                    layoutId="cep-mode-tab"
                    className="absolute left-0 right-0 bottom-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-t-full"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => setMode('street')}
                className={`relative px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'street'
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Por Rua e Cidade (ViaCEP)
                {mode === 'street' && (
                  <motion.div
                    layoutId="cep-mode-tab"
                    className="absolute left-0 right-0 bottom-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-t-full"
                  />
                )}
              </button>
            </div>
          </div>

          <div className="p-5 space-y-3.5">
            {mode === 'quick' ? (
              <form onSubmit={handleQuickSubmit} className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => handleQueryChange(e.target.value)}
                    placeholder="Ex: 19800-010 ou Av. Paulista, São Paulo"
                    className="w-full h-11 pl-10 pr-4 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 outline-none transition-all"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="h-11 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-all cursor-pointer shrink-0"
                >
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  <span>Pesquisar</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleStreetSubmit} className="grid grid-cols-12 gap-2.5">
                <div className="col-span-4 sm:col-span-2">
                  <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                    UF
                  </label>
                  <select
                    value={uf}
                    onChange={(e) => setUf(e.target.value)}
                    className="w-full h-10 px-2.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 cursor-pointer"
                  >
                    {BRAZIL_UFS.map((state) => (
                      <option key={state} value={state}>{state}</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-8 sm:col-span-4">
                  <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                    Cidade *
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Ex: Assis"
                    className="w-full h-10 px-3 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  />
                </div>
                <div className="col-span-12 sm:col-span-4">
                  <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                    Logradouro / Rua *
                  </label>
                  <input
                    type="text"
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    placeholder="Ex: Floriano Peixoto"
                    className="w-full h-10 px-3 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  />
                </div>
                <div className="col-span-12 sm:col-span-2 flex items-end">
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50 transition-all cursor-pointer"
                  >
                    {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                    <span>Buscar</span>
                  </button>
                </div>
              </form>
            )}

            {/* Quick Examples & Recent Searches */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] font-semibold text-slate-400 uppercase tracking-wider mr-1">
                  Exemplos:
                </span>
                {QUICK_EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => {
                      setMode('quick');
                      setQuery(ex);
                      runQuickSearch(ex);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-500/15 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    {ex}
                  </button>
                ))}
              </div>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={clearHistory}
                  className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Limpar histórico
                </button>
              )}
            </div>

            {history.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-400 uppercase tracking-wider mr-1">
                  <Clock className="w-3 h-3" />
                  Recentes:
                </span>
                {history.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setMode('quick');
                      setQuery(item);
                      runQuickSearch(item);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-400 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 text-[11px] font-medium transition-colors cursor-pointer"
                  >
                    {item}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Results */}
        <AnimatePresence mode="wait">
          {isLoading ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl py-16 flex flex-col items-center justify-center gap-3"
            >
              <Loader2 className="w-7 h-7 text-blue-600 animate-spin" />
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Consultando endereço...
              </p>
            </motion.div>
          ) : results.length > 0 ? (
            <motion.div
              key="results"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3"
            >
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {results.length} {results.length === 1 ? 'endereço encontrado' : 'endereços encontrados'}
                </span>
              </div>

              {results.map((result, idx) => {
                const fullAddress = [
                  result.logradouro,
                  result.bairro,
                  result.localidade && result.uf
                    ? `${result.localidade} - ${result.uf}`
                    : result.localidade || result.uf,
                  result.cep && result.cep !== 'Não informado' ? `CEP: ${result.cep}` : '',
                ]
                  .filter(Boolean)
                  .join(', ');

                const addrCopied = copiedKey === `addr-${idx}`;
                const cepCopied = copiedKey === `cep-${idx}`;
                const hasCoords = typeof result.lat === 'number' && typeof result.lon === 'number';
                const showMap = activeMapIndex === idx && hasCoords;
                const mapsUrl = buildGoogleMapsUrl(result);

                return (
                  <div
                    key={`${result.cep}-${idx}`}
                    className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-xs hover:border-blue-300 dark:hover:border-blue-500/40 transition-colors space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                          <MapPin className="w-5 h-5" />
                        </span>
                        <div className="min-w-0">
                          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                            {result.logradouro || 'Endereço localizado'}
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {[result.bairro, `${result.localidade}${result.uf ? ` - ${result.uf}` : ''}`]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                          {result.complemento && (
                            <p className="text-[11px] text-slate-400 mt-0.5">{result.complemento}</p>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopy(result.cep, `cep-${idx}`, 'CEP copiado!')}
                        className="self-start sm:self-auto px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-500/15 border border-slate-200 dark:border-slate-700 text-right transition-colors cursor-pointer shrink-0"
                        title="Clique para copiar o CEP"
                      >
                        <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">
                          {cepCopied ? 'Copiado!' : 'CEP'}
                        </span>
                        <span className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                          {result.cep || '—'}
                        </span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => handleCopy(fullAddress, `addr-${idx}`, 'Endereço copiado!')}
                        className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          addrCopied
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {addrCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{addrCopied ? 'Copiado!' : 'Copiar endereço'}</span>
                      </button>

                      {hasCoords && (
                        <button
                          type="button"
                          onClick={() => setActiveMapIndex(showMap ? null : idx)}
                          className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                            showMap
                              ? 'bg-blue-600 text-white'
                              : 'bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 text-blue-700 dark:text-blue-300'
                          }`}
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>{showMap ? 'Ocultar mapa' : 'Ver mapa'}</span>
                        </button>
                      )}

                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-400 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Abrir no Google Maps</span>
                      </a>
                    </div>

                    {showMap && hasCoords && (
                      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 h-64 bg-slate-100 dark:bg-slate-800">
                        <iframe
                          title={`Mapa - ${result.logradouro}`}
                          src={buildOsmEmbedUrl(result.lat!, result.lon!)}
                          className="w-full h-full border-0"
                          loading="lazy"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </motion.div>
          ) : hasSearched ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl py-14 px-6 flex flex-col items-center justify-center text-center"
            >
              <span className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mb-3">
                <Search className="w-6 h-6" />
              </span>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Nenhum endereço encontrado
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
                Verifique o CEP ou tente buscar na aba <strong>Por Rua e Cidade (ViaCEP)</strong> para uma busca mais precisa.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setHasSearched(false);
                }}
                className="mt-4 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Limpar busca
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="idle"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl py-14 px-6 flex flex-col items-center justify-center text-center"
            >
              <span className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-3">
                <Building2 className="w-6 h-6" />
              </span>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Pronto para consultar
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
                Digite um CEP acima ou clique em um dos exemplos para consultar o endereço completo, copiar ou abrir no mapa.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
