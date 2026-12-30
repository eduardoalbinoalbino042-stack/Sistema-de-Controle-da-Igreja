import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Send,
  Mail,
  HeartHandshake,
  Printer,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  User,
  Settings2,
} from 'lucide-react';
import { doc, onSnapshot, collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { openPrintPreview, buildStyledDocumentHtml } from '../../lib/printPreviewStore';

type EnvelopeMode = 'dizimo' | 'correspondencia';

interface SizePreset {
  id: string;
  name: string;
  widthMm: number;
  heightMm: number;
}

const SIZE_PRESETS: SizePreset[] = [
  { id: 'dl', name: 'DL (220 × 110 mm)', widthMm: 220, heightMm: 110 },
  { id: 'oficio', name: 'Ofício (230 × 115 mm)', widthMm: 230, heightMm: 115 },
  { id: 'c6', name: 'C6 (162 × 114 mm)', widthMm: 162, heightMm: 114 },
  { id: 'a5', name: 'A5 (210 × 148 mm)', widthMm: 210, heightMm: 148 },
];

const MM_TO_PX = 96 / 25.4;

export default function Envelope() {
  const { user } = useAuth();
  const [churchData, setChurchData] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);

  const [mode, setMode] = useState<EnvelopeMode>('dizimo');
  const [sizeId, setSizeId] = useState<string>('dl');
  const [isConfigOpen, setIsConfigOpen] = useState(true);
  const [accentColor, setAccentColor] = useState('#1d4ed8');
  const [showBorder, setShowBorder] = useState(true);

  // Dízimo fields
  const [titheTitle, setTitheTitle] = useState('Envelope de Dízimos e Ofertas');
  const [titheVerse, setTitheVerse] = useState(
    '"Cada um contribua segundo propôs no seu coração, não com tristeza ou por necessidade; porque Deus ama ao que dá com alegria." — 2 Co 9:7'
  );
  const [pixInfo, setPixInfo] = useState('');
  const [titheFields, setTitheFields] = useState({
    dizimo: true,
    oferta: true,
    missoes: true,
    outros: true,
  });

  // Correspondência fields
  const [memberSearch, setMemberSearch] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientAddress, setRecipientAddress] = useState('');
  const [recipientCity, setRecipientCity] = useState('');
  const [recipientCep, setRecipientCep] = useState('');
  const [senderOverride, setSenderOverride] = useState('');

  const previewRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  const preset = useMemo(
    () => SIZE_PRESETS.find((s) => s.id === sizeId) || SIZE_PRESETS[0],
    [sizeId]
  );

  const canvasW = preset.widthMm * MM_TO_PX;
  const canvasH = preset.heightMm * MM_TO_PX;

  useEffect(() => {
    if (!user?.uid) return;
    const unsubChurch = onSnapshot(doc(db, 'church_data', user.uid), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setChurchData(data);
        if (data.cnpj && !pixInfo) setPixInfo(`CNPJ / PIX: ${data.cnpj}`);
      }
    });

    getDocs(query(collection(db, 'members'), where('userId', '==', user.uid)))
      .then((snap) => {
        setMembers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      })
      .catch(() => {});

    return () => unsubChurch();
  }, [user?.uid]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      const availW = Math.max(200, rect.width - 40);
      const availH = Math.max(120, rect.height - 40);
      setScale(Math.min(availW / canvasW, availH / canvasH, 1.15));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [canvasW, canvasH, isConfigOpen]);

  const filteredMembers = useMemo(() => {
    const term = memberSearch.trim().toLowerCase();
    if (!term) return [];
    return members
      .filter((m) => (m.nome || '').toLowerCase().includes(term))
      .slice(0, 5);
  }, [members, memberSearch]);

  const selectMember = (m: any) => {
    setRecipientName(m.nome || '');
    setMemberSearch(m.nome || '');
    const addr = [m.endereco, m.numero, m.bairro].filter(Boolean).join(', ');
    setRecipientAddress(addr);
    setRecipientCity([m.cidade, m.estado].filter(Boolean).join(' - '));
    setRecipientCep(m.cep || '');
  };

  const churchName = churchData?.socialName || 'Igreja Evangélica';
  const senderAddress =
    senderOverride ||
    [
      churchData?.address,
      churchData?.number,
      churchData?.neighborhood,
      churchData?.city && churchData?.state ? `${churchData.city} - ${churchData.state}` : churchData?.city,
      churchData?.cep ? `CEP: ${churchData.cep}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

  const handlePrint = () => {
    const node = previewRef.current;
    if (!node) return;
    const title =
      mode === 'dizimo'
        ? `Envelope de Dízimos — ${churchName}`
        : `Envelope — ${recipientName || 'Correspondência'}`;

    const html = buildStyledDocumentHtml(
      title,
      `<div class="env-viewport">
        <div class="env-sheet" id="env-sheet">
          ${node.outerHTML}
        </div>
      </div>
      <script>
        (function () {
          var W = ${canvasW};
          var H = ${canvasH};
          function fit() {
            var el = document.getElementById('env-sheet');
            if (!el) return;
            var vw = Math.max(200, window.innerWidth - 32);
            var vh = Math.max(120, window.innerHeight - 32);
            var s = Math.min(vw / W, vh / H, 1.15);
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
        background: #e2e8f0;
      }
      .env-viewport {
        width: 100vw;
        height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
      }
      .env-sheet {
        width: ${canvasW}px;
        height: ${canvasH}px;
        background: #fff;
        box-shadow: 0 18px 40px rgba(15, 23, 42, 0.22);
        transform-origin: center center;
        overflow: hidden;
        flex-shrink: 0;
      }
      @media print {
        @page { size: ${preset.widthMm}mm ${preset.heightMm}mm; margin: 0; }
        html, body {
          width: ${preset.widthMm}mm !important;
          height: ${preset.heightMm}mm !important;
          background: #fff !important;
          overflow: hidden !important;
        }
        .env-viewport {
          width: ${preset.widthMm}mm !important;
          height: ${preset.heightMm}mm !important;
          display: block !important;
        }
        .env-sheet {
          width: ${preset.widthMm}mm !important;
          height: ${preset.heightMm}mm !important;
          transform: none !important;
          box-shadow: none !important;
        }
      }`
    );

    openPrintPreview({
      title,
      subtitle: `Modelo ${preset.name} · Clique em Imprimir para enviar à impressora`,
      html,
      orientation: 'landscape',
    });
  };

  const inputCls =
    'w-full h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-1 focus:ring-blue-500';
  const labelCls =
    'block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1';

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-50 dark:bg-transparent overflow-hidden">
      {/* Top Toolbar */}
      <div className="shrink-0 bg-white dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 z-20">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <div className="w-9 h-9 bg-blue-600 rounded-xl flex items-center justify-center shadow-sm shrink-0">
            <Send className="text-white w-4.5 h-4.5" />
          </div>
          <button
            type="button"
            onClick={() => setMode('dizimo')}
            className={`h-9 px-3.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
              mode === 'dizimo'
                ? 'bg-blue-600/10 border-blue-500 text-blue-700 dark:text-blue-300'
                : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
            }`}
          >
            <HeartHandshake className="w-3.5 h-3.5" />
            <span>Dízimos e Ofertas</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('correspondencia')}
            className={`h-9 px-3.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
              mode === 'correspondencia'
                ? 'bg-blue-600/10 border-blue-500 text-blue-700 dark:text-blue-300'
                : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Correspondência</span>
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-auto">
          <button
            type="button"
            onClick={() => setIsConfigOpen((p) => !p)}
            className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10.5px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            {isConfigOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
            <span>{isConfigOpen ? 'Recolher' : 'Configurações'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[10.5px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span className="hidden sm:inline">Imprimir Envelope</span>
            <span className="sm:hidden">Imprimir</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden min-h-0">
        {isConfigOpen && (
          <aside className="w-full lg:w-80 xl:w-96 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/30 overflow-y-auto max-h-[46vh] lg:max-h-none p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Settings2 className="w-3.5 h-3.5 text-blue-600" />
                Ajustes do Envelope
              </span>
              <span className="text-[10px] font-semibold text-slate-400">{preset.widthMm}×{preset.heightMm}mm</span>
            </div>

            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-8">
                <label className={labelCls}>Tamanho</label>
                <select value={sizeId} onChange={(e) => setSizeId(e.target.value)} className={inputCls}>
                  {SIZE_PRESETS.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div className="col-span-4">
                <label className={labelCls}>Cor</label>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showBorder}
                onChange={(e) => setShowBorder(e.target.checked)}
                className="rounded border-slate-300 accent-blue-600"
              />
              <span>Exibir moldura decorativa</span>
            </label>

            {mode === 'dizimo' ? (
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className={labelCls}>Título do Envelope</label>
                  <input
                    type="text"
                    value={titheTitle}
                    onChange={(e) => setTitheTitle(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Versículo / Mensagem</label>
                  <textarea
                    rows={3}
                    value={titheVerse}
                    onChange={(e) => setTitheVerse(e.target.value)}
                    className="w-full p-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-1 focus:ring-blue-500 resize-none"
                  />
                </div>
                <div>
                  <label className={labelCls}>Campos de Contribuição</label>
                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-700 dark:text-slate-300">
                    {[
                      { k: 'dizimo' as const, label: 'Dízimo' },
                      { k: 'oferta' as const, label: 'Oferta' },
                      { k: 'missoes' as const, label: 'Missões' },
                      { k: 'outros' as const, label: 'Outros' },
                    ].map((f) => (
                      <label key={f.k} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={titheFields[f.k]}
                          onChange={(e) => setTitheFields((prev) => ({ ...prev, [f.k]: e.target.checked }))}
                          className="rounded accent-blue-600"
                        />
                        <span>{f.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Chave PIX / CNPJ (rodapé opcional)</label>
                  <input
                    type="text"
                    value={pixInfo}
                    onChange={(e) => setPixInfo(e.target.value)}
                    placeholder="Ex: PIX: 00.000.000/0001-00"
                    className={inputCls}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="relative">
                  <label className={labelCls}>Buscar Membro no Cadastro</label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => {
                        setMemberSearch(e.target.value);
                        setRecipientName(e.target.value);
                      }}
                      placeholder="Digite o nome do destinatário..."
                      className="w-full h-9 pl-8 pr-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  {filteredMembers.length > 0 && memberSearch !== recipientAddress && (
                    <div className="mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg divide-y divide-slate-100 dark:divide-slate-700 overflow-hidden">
                      {filteredMembers.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => selectMember(m)}
                          className="w-full px-3 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-2 cursor-pointer"
                        >
                          <User className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                          <span className="truncate font-semibold text-slate-800 dark:text-slate-100">{m.nome}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className={labelCls}>Destinatário</label>
                  <input
                    type="text"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="Nome completo"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Endereço</label>
                  <input
                    type="text"
                    value={recipientAddress}
                    onChange={(e) => setRecipientAddress(e.target.value)}
                    placeholder="Rua, nº, bairro"
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-12 gap-2.5">
                  <div className="col-span-7">
                    <label className={labelCls}>Cidade / UF</label>
                    <input
                      type="text"
                      value={recipientCity}
                      onChange={(e) => setRecipientCity(e.target.value)}
                      placeholder="Ex: Assis - SP"
                      className={inputCls}
                    />
                  </div>
                  <div className="col-span-5">
                    <label className={labelCls}>CEP</label>
                    <input
                      type="text"
                      value={recipientCep}
                      onChange={(e) => setRecipientCep(e.target.value)}
                      placeholder="00000-000"
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Remetente (opcional)</label>
                  <input
                    type="text"
                    value={senderOverride}
                    onChange={(e) => setSenderOverride(e.target.value)}
                    placeholder="Usa endereço da igreja automaticamente"
                    className={inputCls}
                  />
                </div>
              </div>
            )}
          </aside>
        )}

        {/* Auto-fitted Live Preview */}
        <div
          ref={containerRef}
          className="flex-1 min-w-0 min-h-0 bg-slate-200/80 dark:bg-slate-900 flex items-center justify-center p-4 overflow-hidden"
        >
          <div
            className="relative shrink-0 overflow-hidden shadow-2xl bg-white"
            style={{ width: `${canvasW * scale}px`, height: `${canvasH * scale}px` }}
          >
            <div
              className="origin-top-left"
              style={{ width: `${canvasW}px`, height: `${canvasH}px`, transform: `scale(${scale})` }}
            >
              <div
                ref={previewRef}
                className="w-full h-full bg-white text-slate-900 relative flex flex-col justify-between p-6 overflow-hidden box-border"
                style={{
                  width: `${canvasW}px`,
                  height: `${canvasH}px`,
                  border: showBorder ? `3px double ${accentColor}` : 'none',
                  fontFamily: '"Segoe UI", Arial, sans-serif',
                }}
              >
                {mode === 'dizimo' ? (
                  <>
                    {/* Header */}
                    <div className="flex items-center justify-between gap-4 border-b pb-3" style={{ borderColor: `${accentColor}40` }}>
                      <div className="flex items-center gap-3 min-w-0">
                        {churchData?.logos?.[0] && (
                          <img src={churchData.logos[0]} alt="Logo" className="h-11 w-11 object-contain shrink-0" />
                        )}
                        <div className="min-w-0">
                          <h2 className="text-sm font-black uppercase tracking-wider truncate" style={{ color: accentColor }}>
                            {churchName}
                          </h2>
                          <p className="text-lg font-bold leading-tight text-slate-900 truncate">
                            {titheTitle}
                          </p>
                        </div>
                      </div>
                      <div className="text-right text-[10px] font-bold text-slate-500 uppercase shrink-0">
                        Data: ___ / ___ / ______
                      </div>
                    </div>

                    {/* Fill-in Grid */}
                    <div className="my-auto space-y-3 py-2">
                      <div className="text-xs font-semibold text-slate-700 border-b border-slate-300 pb-1">
                        Nome:
                      </div>
                      <div className="grid grid-cols-2 gap-x-8 gap-y-2.5 text-xs font-semibold text-slate-700">
                        {titheFields.dizimo && (
                          <div className="flex items-center justify-between border-b border-slate-300 pb-1">
                            <span>[ ] Dízimo</span>
                            <span className="text-slate-400">R$</span>
                          </div>
                        )}
                        {titheFields.oferta && (
                          <div className="flex items-center justify-between border-b border-slate-300 pb-1">
                            <span>[ ] Oferta</span>
                            <span className="text-slate-400">R$</span>
                          </div>
                        )}
                        {titheFields.missoes && (
                          <div className="flex items-center justify-between border-b border-slate-300 pb-1">
                            <span>[ ] Missões</span>
                            <span className="text-slate-400">R$</span>
                          </div>
                        )}
                        {titheFields.outros && (
                          <div className="flex items-center justify-between border-b border-slate-300 pb-1">
                            <span>[ ] Outros: ____________</span>
                            <span className="text-slate-400">R$</span>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-xs font-bold pt-1" style={{ color: accentColor }}>
                        <span>Observações: ________________________________________</span>
                        <span>TOTAL: R$ ______________</span>
                      </div>
                    </div>

                    {/* Footer */}
                    <div className="border-t pt-2 flex items-end justify-between gap-4" style={{ borderColor: `${accentColor}30` }}>
                      <p className="text-[9.5px] italic text-slate-600 leading-snug max-w-[70%]">
                        {titheVerse}
                      </p>
                      {pixInfo && (
                        <span className="text-[9.5px] font-bold px-2.5 py-1 rounded bg-slate-100 text-slate-700 shrink-0">
                          {pixInfo}
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    {/* Sender Top-Left */}
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-2.5 max-w-[68%]">
                        {churchData?.logos?.[0] && (
                          <img src={churchData.logos[0]} alt="Logo" className="h-10 w-10 object-contain shrink-0" />
                        )}
                        <div className="text-[10px] leading-snug text-slate-600">
                          <p className="font-bold uppercase tracking-wide text-[10.5px]" style={{ color: accentColor }}>
                            Remetente: {churchName}
                          </p>
                          <p>{senderAddress || 'Configure o endereço da igreja em Configurações'}</p>
                        </div>
                      </div>
                      <div className="w-16 h-18 border border-dashed border-slate-300 rounded flex items-center justify-center text-[8.5px] uppercase font-bold text-slate-400 shrink-0">
                        Selo
                      </div>
                    </div>

                    {/* Recipient Bottom-Right */}
                    <div className="ml-auto w-[64%] border-l-4 pl-4 py-2 space-y-1" style={{ borderColor: accentColor }}>
                      <p className="text-[9.5px] font-bold uppercase tracking-widest text-slate-400">
                        Destinatário
                      </p>
                      <p className="text-base font-bold text-slate-900 leading-tight">
                        {recipientName || 'Nome do Destinatário'}
                      </p>
                      <p className="text-xs text-slate-700">
                        {recipientAddress || 'Rua, número e bairro'}
                      </p>
                      <p className="text-xs font-semibold text-slate-700">
                        {recipientCity || 'Cidade - UF'}
                        {recipientCep ? ` · CEP: ${recipientCep}` : ''}
                      </p>
                    </div>

                    <div className="h-1" />
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
