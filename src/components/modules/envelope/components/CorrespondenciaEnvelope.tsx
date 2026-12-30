import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  Search,
  Settings2,
  User,
} from 'lucide-react';
import { buildStyledDocumentHtml, openPrintPreview } from '../../../../lib/printPreviewStore';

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

interface CorrespondenciaEnvelopeProps {
  churchData: any;
  members: any[];
}

export const CorrespondenciaEnvelope: React.FC<CorrespondenciaEnvelopeProps> = ({
  churchData,
  members,
}) => {
  const [sizeId, setSizeId] = useState('dl');
  const [isConfigOpen, setIsConfigOpen] = useState(true);
  const [accentColor, setAccentColor] = useState('#1d4ed8');
  const [showBorder, setShowBorder] = useState(true);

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
      churchData?.city && churchData?.state
        ? `${churchData.city} - ${churchData.state}`
        : churchData?.city,
      churchData?.cep ? `CEP: ${churchData.cep}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

  const handlePrint = () => {
    const node = previewRef.current;
    if (!node) return;
    const title = `Envelope — ${recipientName || 'Correspondência'}`;
    const html = buildStyledDocumentHtml(
      title,
      `<div class="env-viewport">
        <div class="env-sheet" id="env-sheet">${node.outerHTML}</div>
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
            el.style.transform = 'scale(' + Math.min(vw / W, vh / H, 1.15) + ')';
          }
          window.addEventListener('resize', fit);
          window.addEventListener('load', fit);
          fit();
          setTimeout(fit, 100);
        })();
      </script>`,
      `
      html, body { margin: 0 !important; padding: 0 !important; width: 100%; height: 100%; overflow: hidden !important; background: #e2e8f0; }
      .env-viewport { width: 100vw; height: 100vh; display: flex; align-items: center; justify-content: center; overflow: hidden; }
      .env-sheet { width: ${canvasW}px; height: ${canvasH}px; background: #fff; box-shadow: 0 18px 40px rgba(15,23,42,0.22); transform-origin: center center; overflow: hidden; flex-shrink: 0; }
      @media print {
        @page { size: ${preset.widthMm}mm ${preset.heightMm}mm; margin: 0; }
        html, body { width: ${preset.widthMm}mm !important; height: ${preset.heightMm}mm !important; background: #fff !important; overflow: hidden !important; }
        .env-viewport { width: ${preset.widthMm}mm !important; height: ${preset.heightMm}mm !important; display: block !important; }
        .env-sheet { width: ${preset.widthMm}mm !important; height: ${preset.heightMm}mm !important; transform: none !important; box-shadow: none !important; }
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
    'w-full h-9 px-3 text-xs rounded-lg border outline-none focus:ring-2';
  const labelCls = 'block text-[10px] font-bold uppercase tracking-wider mb-1';

  return (
    <div
      className="rounded-2xl border overflow-hidden flex flex-col lg:flex-row min-h-[540px]"
      style={{
        backgroundColor: 'var(--ui-surface)',
        borderColor: 'var(--ui-border)',
      }}
    >
      {!isConfigOpen ? (
        <div
          className="w-full lg:w-11 shrink-0 border-b lg:border-b-0 lg:border-r flex lg:flex-col items-center justify-between lg:justify-start gap-2 p-2"
          style={{
            backgroundColor: 'var(--ui-surface-subtle)',
            borderColor: 'var(--ui-border)',
          }}
        >
          <button
            type="button"
            onClick={() => setIsConfigOpen(true)}
            title="Expandir ajustes"
            className="w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: 'var(--ui-surface)',
              borderColor: 'var(--ui-border-strong)',
              color: 'var(--ui-text)',
            }}
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handlePrint}
            title="Imprimir correspondência"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white cursor-pointer hover:opacity-90"
            style={{ backgroundColor: 'var(--ui-accent)' }}
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <aside
          className="w-full lg:w-80 xl:w-96 shrink-0 border-b lg:border-b-0 lg:border-r p-4 sm:p-5 space-y-4 overflow-y-auto"
          style={{
            backgroundColor: 'var(--ui-surface)',
            borderColor: 'var(--ui-border)',
          }}
        >
          <div
            className="flex items-center justify-between pb-2.5 border-b"
            style={{ borderColor: 'var(--ui-border)' }}
          >
            <span
              className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5"
              style={{ color: 'var(--ui-text)' }}
            >
              <Settings2 className="w-3.5 h-3.5" style={{ color: 'var(--ui-accent)' }} />
              Correspondência
            </span>
            <button
              type="button"
              onClick={() => setIsConfigOpen(false)}
              title="Recolher ajustes"
              className="p-1 rounded-lg border cursor-pointer hover:opacity-80"
              style={{
                borderColor: 'var(--ui-border)',
                color: 'var(--ui-text-secondary)',
              }}
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-12 gap-2.5">
            <div className="col-span-8">
              <label className={labelCls} style={{ color: 'var(--ui-text-muted)' }}>
                Tamanho
              </label>
              <select
                value={sizeId}
                onChange={(e) => setSizeId(e.target.value)}
                className={inputCls}
                style={{
                  backgroundColor: 'var(--ui-input)',
                  borderColor: 'var(--ui-border-strong)',
                  color: 'var(--ui-text)',
                }}
              >
                {SIZE_PRESETS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-4">
              <label className={labelCls} style={{ color: 'var(--ui-text-muted)' }}>
                Cor
              </label>
              <input
                type="color"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="w-full h-9 rounded-lg border bg-transparent cursor-pointer"
                style={{ borderColor: 'var(--ui-border-strong)' }}
              />
            </div>
          </div>

          <label
            className="flex items-center gap-2 text-xs font-medium cursor-pointer"
            style={{ color: 'var(--ui-text-secondary)' }}
          >
            <input
              type="checkbox"
              checked={showBorder}
              onChange={(e) => setShowBorder(e.target.checked)}
              className="rounded cursor-pointer"
              style={{ accentColor: 'var(--ui-accent)' }}
            />
            <span>Exibir moldura decorativa</span>
          </label>

          <div className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--ui-border)' }}>
            <div>
              <label className={labelCls} style={{ color: 'var(--ui-text-muted)' }}>
                Buscar Membro
              </label>
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                  style={{ color: 'var(--ui-text-muted)' }}
                />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => {
                    setMemberSearch(e.target.value);
                    setRecipientName(e.target.value);
                  }}
                  placeholder="Digite o nome do destinatário..."
                  className="w-full h-9 pl-8 pr-3 text-xs rounded-lg border outline-none focus:ring-2"
                  style={{
                    backgroundColor: 'var(--ui-input)',
                    borderColor: 'var(--ui-border-strong)',
                    color: 'var(--ui-text)',
                  }}
                />
              </div>
              {filteredMembers.length > 0 && memberSearch !== recipientName && (
                <div
                  className="mt-1 rounded-xl border shadow-lg divide-y overflow-hidden"
                  style={{
                    backgroundColor: 'var(--ui-surface)',
                    borderColor: 'var(--ui-border)',
                  }}
                >
                  {filteredMembers.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => selectMember(m)}
                      className="w-full px-3 py-2 text-left text-xs flex items-center gap-2 cursor-pointer hover:opacity-80"
                      style={{ color: 'var(--ui-text)' }}
                    >
                      <User className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--ui-accent)' }} />
                      <span className="truncate font-semibold">{m.nome}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className={labelCls} style={{ color: 'var(--ui-text-muted)' }}>
                Destinatário
              </label>
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Nome completo"
                className={inputCls}
                style={{
                  backgroundColor: 'var(--ui-input)',
                  borderColor: 'var(--ui-border-strong)',
                  color: 'var(--ui-text)',
                }}
              />
            </div>

            <div>
              <label className={labelCls} style={{ color: 'var(--ui-text-muted)' }}>
                Endereço
              </label>
              <input
                type="text"
                value={recipientAddress}
                onChange={(e) => setRecipientAddress(e.target.value)}
                placeholder="Rua, nº, bairro"
                className={inputCls}
                style={{
                  backgroundColor: 'var(--ui-input)',
                  borderColor: 'var(--ui-border-strong)',
                  color: 'var(--ui-text)',
                }}
              />
            </div>

            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-7">
                <label className={labelCls} style={{ color: 'var(--ui-text-muted)' }}>
                  Cidade / UF
                </label>
                <input
                  type="text"
                  value={recipientCity}
                  onChange={(e) => setRecipientCity(e.target.value)}
                  placeholder="Ex: Assis - SP"
                  className={inputCls}
                  style={{
                    backgroundColor: 'var(--ui-input)',
                    borderColor: 'var(--ui-border-strong)',
                    color: 'var(--ui-text)',
                  }}
                />
              </div>
              <div className="col-span-5">
                <label className={labelCls} style={{ color: 'var(--ui-text-muted)' }}>
                  CEP
                </label>
                <input
                  type="text"
                  value={recipientCep}
                  onChange={(e) => setRecipientCep(e.target.value)}
                  placeholder="00000-000"
                  className={inputCls}
                  style={{
                    backgroundColor: 'var(--ui-input)',
                    borderColor: 'var(--ui-border-strong)',
                    color: 'var(--ui-text)',
                  }}
                />
              </div>
            </div>

            <div>
              <label className={labelCls} style={{ color: 'var(--ui-text-muted)' }}>
                Remetente (opcional)
              </label>
              <input
                type="text"
                value={senderOverride}
                onChange={(e) => setSenderOverride(e.target.value)}
                placeholder="Usa endereço da igreja automaticamente"
                className={inputCls}
                style={{
                  backgroundColor: 'var(--ui-input)',
                  borderColor: 'var(--ui-border-strong)',
                  color: 'var(--ui-text)',
                }}
              />
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="w-full h-10 rounded-xl text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer hover:opacity-90"
              style={{ backgroundColor: 'var(--ui-accent)' }}
            >
              <Printer className="w-4 h-4" />
              Imprimir Envelope
            </button>
          </div>
        </aside>
      )}

      <div
        ref={containerRef}
        className="flex-1 min-w-0 min-h-[360px] flex items-center justify-center p-4 overflow-hidden"
        style={{ backgroundColor: 'var(--ui-canvas)' }}
      >
        <div
          className="relative shrink-0 overflow-hidden bg-white"
          style={{
            width: `${canvasW * scale}px`,
            height: `${canvasH * scale}px`,
            boxShadow: 'var(--ui-shadow-sheet)',
          }}
        >
          <div
            className="origin-top-left"
            style={{
              width: `${canvasW}px`,
              height: `${canvasH}px`,
              transform: `scale(${scale})`,
            }}
          >
            <div
              ref={previewRef}
              className="w-full h-full bg-white text-slate-900 relative flex flex-col justify-between p-6 overflow-hidden box-border"
              style={{
                width: `${canvasW}px`,
                height: `${canvasH}px`,
                border: showBorder ? `3px double ${accentColor}` : 'none',
                fontFamily: '"DM Sans", Arial, sans-serif',
              }}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-2.5 max-w-[68%]">
                  {churchData?.logos?.[0] && (
                    <img
                      src={churchData.logos[0]}
                      alt="Logo"
                      className="h-10 w-10 object-contain shrink-0"
                    />
                  )}
                  <div className="text-[10px] leading-snug text-slate-600">
                    <p
                      className="font-bold uppercase tracking-wide text-[10.5px]"
                      style={{ color: accentColor }}
                    >
                      Remetente: {churchName}
                    </p>
                    <p>{senderAddress || 'Configure o endereço da igreja em Configurações'}</p>
                  </div>
                </div>
                <div className="w-16 h-18 border border-dashed border-slate-300 rounded flex items-center justify-center text-[8.5px] uppercase font-bold text-slate-400 shrink-0">
                  Selo
                </div>
              </div>

              <div
                className="ml-auto w-[64%] border-l-4 pl-4 py-2 space-y-1"
                style={{ borderColor: accentColor }}
              >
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
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
