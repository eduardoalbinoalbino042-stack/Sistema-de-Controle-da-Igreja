import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';
import { pushToast } from './toastStore';

const MySwal = withReactContent(Swal);

const getModalTheme = () => {
  const root = document.documentElement;
  if (root.classList.contains('dark')) {
    return {
      isDark: true,
      isSepia: false,
      background: '#1e2636',
      color: '#eef2f7',
      border: '#324056',
      titleColor: '#f1f5f9',
      subtitleColor: '#94a3b8',
      cancelBg: '#273246',
      cancelHoverBg: '#324056',
      cancelText: '#cbd5e1',
      cancelBorder: '#3b4b65',
      shadow: '0 24px 60px -16px rgba(0, 0, 0, 0.65)',
      divider: '#2c384d',
    };
  }
  if (root.classList.contains('theme-sepia')) {
    return {
      isDark: false,
      isSepia: true,
      background: '#f6f2ea',
      color: '#28221c',
      border: '#cdc3b3',
      titleColor: '#28221c',
      subtitleColor: '#665a4d',
      cancelBg: '#eae2d3',
      cancelHoverBg: '#dfd5c3',
      cancelText: '#3e352c',
      cancelBorder: '#cdc3b3',
      shadow: '0 24px 52px -18px rgba(48, 36, 24, 0.28)',
      divider: '#ded6c7',
    };
  }
  return {
    isDark: false,
    isSepia: false,
    background: '#ffffff',
    color: '#0f172a',
    border: '#e2e8f0',
    titleColor: '#0f172a',
    subtitleColor: '#475569',
    cancelBg: '#f1f5f9',
    cancelHoverBg: '#e2e8f0',
    cancelText: '#334155',
    cancelBorder: '#e2e8f0',
    shadow: '0 24px 56px -18px rgba(15, 23, 42, 0.24)',
    divider: '#f1f5f9',
  };
};

type ModalTone = 'primary' | 'success' | 'danger' | 'warning';

const escapeHtml = (value: string): string =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const getToneStyles = (tone: ModalTone) => {
  const root = document.documentElement;
  const isDark = root.classList.contains('dark');
  const isSepia = root.classList.contains('theme-sepia');

  switch (tone) {
    case 'danger':
      return {
        btnClass:
          'bg-rose-600 hover:bg-rose-500 text-white shadow-sm shadow-rose-500/20',
        iconBg: isDark
          ? 'rgba(244, 63, 94, 0.16)'
          : isSepia
            ? '#f5deda'
            : '#fff1f2',
        iconBorder: isDark
          ? 'rgba(244, 63, 94, 0.30)'
          : isSepia
            ? '#e2b5ae'
            : '#ffe4e6',
        iconColor: isDark ? '#fb7185' : isSepia ? '#9f2d23' : '#e11d48',
        svg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>`,
      };
    case 'success':
      return {
        btnClass:
          'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm shadow-emerald-500/20',
        iconBg: isDark
          ? 'rgba(16, 185, 129, 0.16)'
          : isSepia
            ? '#e1ecde'
            : '#ecfdf5',
        iconBorder: isDark
          ? 'rgba(16, 185, 129, 0.30)'
          : isSepia
            ? '#b6cfaf'
            : '#d1fae5',
        iconColor: isDark ? '#34d399' : isSepia ? '#2f6537' : '#059669',
        svg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>`,
      };
    case 'warning':
      return {
        btnClass:
          'bg-amber-600 hover:bg-amber-500 text-white shadow-sm shadow-amber-500/20',
        iconBg: isDark
          ? 'rgba(245, 158, 11, 0.16)'
          : isSepia
            ? '#f4e8ce'
            : '#fffbeb',
        iconBorder: isDark
          ? 'rgba(245, 158, 11, 0.30)'
          : isSepia
            ? '#d9c293'
            : '#fef3c7',
        iconColor: isDark ? '#fbbf24' : isSepia ? '#8a5713' : '#d97706',
        svg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>`,
      };
    case 'primary':
    default:
      return {
        btnClass:
          'bg-cyan-600 hover:bg-cyan-500 text-white shadow-sm shadow-cyan-500/20',
        iconBg: isDark
          ? 'rgba(6, 182, 212, 0.16)'
          : isSepia
            ? '#e7dfd0'
            : '#ecfeff',
        iconBorder: isDark
          ? 'rgba(6, 182, 212, 0.30)'
          : isSepia
            ? '#c9bea9'
            : '#cffafe',
        iconColor: isDark ? '#22d3ee' : isSepia ? '#6d4b2a' : '#0891b2',
        svg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>`,
      };
  }
};

const buildConfirmHtml = (
  title: string,
  subtitleHtml: string,
  tone: ModalTone,
) => {
  const theme = getModalTheme();
  const toneStyles = getToneStyles(tone);
  return `
    <div style="display:flex;flex-direction:column;align-items:center;text-align:center;padding:4px 4px 0;">
      <div style="width:48px;height:48px;border-radius:14px;display:flex;align-items:center;justify-content:center;background:${toneStyles.iconBg};border:1px solid ${toneStyles.iconBorder};color:${toneStyles.iconColor};margin-bottom:14px;">
        ${toneStyles.svg}
      </div>
      <h3 style="margin:0;font-size:17px;font-weight:700;line-height:1.3;color:${theme.titleColor};letter-spacing:-0.01em;">
        ${escapeHtml(title)}
      </h3>
      ${
        subtitleHtml
          ? `<p style="margin:8px 0 0;font-size:13.5px;font-weight:400;line-height:1.55;color:${theme.subtitleColor};max-width:340px;">${subtitleHtml}</p>`
          : ''
      }
    </div>
  `;
};

const buildPopupStyle = (popup: HTMLElement) => {
  const theme = getModalTheme();
  popup.style.borderRadius = '20px';
  popup.style.border = `1px solid ${theme.border}`;
  popup.style.boxShadow = theme.shadow;
  popup.style.padding = '24px';
  const cancelBtn = popup.querySelector('.swal2-cancel') as HTMLElement | null;
  if (cancelBtn) {
    cancelBtn.style.backgroundColor = theme.cancelBg;
    cancelBtn.style.color = theme.cancelText;
    cancelBtn.style.border = `1px solid ${theme.cancelBorder}`;
  }
};

const getBaseModalConfig = (tone: ModalTone) => {
  const theme = getModalTheme();
  const toneStyles = getToneStyles(tone);
  return {
    background: theme.background,
    color: theme.color,
    width: '410px',
    buttonsStyling: false,
    didOpen: (popup: HTMLElement) => buildPopupStyle(popup),
    customClass: {
      popup: 'font-sans !rounded-[20px]',
      title: 'hidden',
      htmlContainer: '!m-0 !p-0 !overflow-visible',
      actions: '!grid !grid-cols-2 !gap-2.5 !w-full !p-0 !m-0 !mt-6',
      cancelButton:
        'col-span-1 order-1 font-semibold py-2.5 px-4 rounded-xl text-sm transition-all hover:opacity-90 active:scale-[0.98] !w-full !m-0 cursor-pointer',
      confirmButton: `col-span-1 order-2 font-semibold py-2.5 px-4 rounded-xl text-sm transition-all active:scale-[0.98] !w-full !m-0 cursor-pointer ${toneStyles.btnClass}`,
    },
  };
};

export const confirmSaveAction = async (isEdit: boolean = false): Promise<boolean> => {
  const tone: ModalTone = isEdit ? 'primary' : 'success';
  const titleText = isEdit ? 'Confirmar alterações?' : 'Salvar registro?';
  const subtitleText = isEdit
    ? 'Deseja realmente salvar as alterações feitas neste registro?'
    : 'Deseja realmente salvar este novo registro?';

  const result = await MySwal.fire({
    ...getBaseModalConfig(tone),
    showCancelButton: true,
    confirmButtonText: 'Salvar',
    cancelButtonText: 'Cancelar',
    html: buildConfirmHtml(titleText, escapeHtml(subtitleText), tone),
  });
  return result.isConfirmed;
};

export const confirmRecurrentDeleteAction = async (): Promise<'single' | 'series' | null> => {
  const theme = getModalTheme();
  const result = await MySwal.fire({
    background: theme.background,
    color: theme.color,
    width: '410px',
    showCancelButton: true,
    showDenyButton: true,
    confirmButtonText: 'Apenas este',
    denyButtonText: 'Toda a série',
    cancelButtonText: 'Cancelar',
    buttonsStyling: false,
    didOpen: (popup: HTMLElement) => buildPopupStyle(popup),
    customClass: {
      popup: 'font-sans !rounded-[20px]',
      title: 'hidden',
      htmlContainer: '!m-0 !p-0 !overflow-visible',
      actions: '!grid !grid-cols-2 !gap-2.5 !w-full !p-0 !m-0 !mt-6',
      denyButton:
        'col-span-2 order-1 bg-rose-700 hover:bg-rose-600 text-white font-semibold py-2.5 px-4 rounded-xl text-sm transition-all active:scale-[0.98] !w-full !m-0 cursor-pointer shadow-sm',
      cancelButton:
        'col-span-1 order-2 font-semibold py-2.5 px-4 rounded-xl text-sm transition-all hover:opacity-90 active:scale-[0.98] !w-full !m-0 cursor-pointer',
      confirmButton:
        'col-span-1 order-3 bg-rose-600 hover:bg-rose-500 text-white font-semibold py-2.5 px-4 rounded-xl text-sm transition-all active:scale-[0.98] !w-full !m-0 cursor-pointer shadow-sm',
    },
    html: buildConfirmHtml(
      'Excluir recorrência?',
      'Deseja excluir apenas esta transação ou toda a série recorrente?',
      'danger',
    ),
  });

  if (result.isConfirmed) return 'single';
  if (result.isDenied) return 'series';
  return null;
};

export const confirmInstallmentAction = async (mode: 'edit' | 'delete' = 'edit'): Promise<'single' | 'series' | null> => {
  const theme = getModalTheme();
  const isDelete = mode === 'delete';
  const tone: ModalTone = isDelete ? 'danger' : 'primary';

  const titleText = isDelete ? 'Excluir parcelas?' : 'Alterar parcelas?';
  const subtitleText = isDelete
    ? 'Esta compra possui parcelas. Deseja excluir apenas esta ou toda a série?'
    : 'Esta compra possui parcelas. Deseja alterar apenas esta ou toda a série?';

  const primaryBtnClass = isDelete
    ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-sm'
    : 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-sm';
  const secondaryBtnClass = isDelete
    ? 'bg-rose-700 hover:bg-rose-600 text-white shadow-sm'
    : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm';

  const result = await MySwal.fire({
    background: theme.background,
    color: theme.color,
    width: '410px',
    showCancelButton: true,
    showDenyButton: true,
    confirmButtonText: 'Apenas esta',
    denyButtonText: 'Todas as parcelas',
    cancelButtonText: 'Cancelar',
    buttonsStyling: false,
    didOpen: (popup: HTMLElement) => buildPopupStyle(popup),
    customClass: {
      popup: 'font-sans !rounded-[20px]',
      title: 'hidden',
      htmlContainer: '!m-0 !p-0 !overflow-visible',
      actions: '!grid !grid-cols-2 !gap-2.5 !w-full !p-0 !m-0 !mt-6',
      denyButton: `col-span-2 order-1 ${secondaryBtnClass} font-semibold py-2.5 px-4 rounded-xl text-sm transition-all active:scale-[0.98] !w-full !m-0 cursor-pointer`,
      cancelButton:
        'col-span-1 order-2 font-semibold py-2.5 px-4 rounded-xl text-sm transition-all hover:opacity-90 active:scale-[0.98] !w-full !m-0 cursor-pointer',
      confirmButton: `col-span-1 order-3 ${primaryBtnClass} font-semibold py-2.5 px-4 rounded-xl text-sm transition-all active:scale-[0.98] !w-full !m-0 cursor-pointer`,
    },
    html: buildConfirmHtml(titleText, escapeHtml(subtitleText), tone),
  });

  if (result.isConfirmed) return 'single';
  if (result.isDenied) return 'series';
  return null;
};

export const confirmDeleteAction = async (): Promise<boolean> => {
  const result = await MySwal.fire({
    ...getBaseModalConfig('danger'),
    showCancelButton: true,
    confirmButtonText: 'Excluir',
    cancelButtonText: 'Cancelar',
    html: buildConfirmHtml(
      'Excluir registro?',
      'Deseja realmente apagar este registro? Esta ação não poderá ser desfeita.',
      'danger',
    ),
  });
  return result.isConfirmed;
};

export const confirmPayAction = async (value: string): Promise<boolean> => {
  const safeValue = escapeHtml(value);
  const result = await MySwal.fire({
    ...getBaseModalConfig('success'),
    showCancelButton: true,
    confirmButtonText: 'Confirmar pagamento',
    cancelButtonText: 'Cancelar',
    html: buildConfirmHtml(
      'Confirmar pagamento?',
      `Deseja marcar a fatura de <strong style="color:#059669;">${safeValue}</strong> como <strong>Paga</strong>?`,
      'success',
    ),
  });
  return result.isConfirmed;
};

export const confirmAction = async (
  title: string,
  text: string,
  confirmButtonText: string = 'Confirmar',
  cancelButtonText: string = 'Cancelar',
  confirmColor: string = '',
): Promise<boolean> => {
  const lowerTitle = title.toLowerCase();
  const lowerConfirm = confirmButtonText.toLowerCase();
  const normalizedColor = confirmColor.toLowerCase().trim();

  let tone: ModalTone = 'primary';

  const isExplicitDanger = ['#ff0000', '#ef4444', '#f43f5e', '#dc2626', '#e11d48'].includes(normalizedColor);
  const isExplicitSuccess = ['#10b981', '#059669', '#00a650', '#16a34a'].includes(normalizedColor);
  const isExplicitWarning = ['#f59e0b', '#d97706', '#eab308'].includes(normalizedColor);

  const looksDestructive =
    lowerTitle.includes('excluir') ||
    lowerTitle.includes('apagar') ||
    lowerTitle.includes('remover') ||
    lowerTitle.includes('desconectar') ||
    lowerConfirm.includes('excluir') ||
    lowerConfirm.includes('apagar') ||
    lowerConfirm.includes('remover') ||
    lowerConfirm.includes('desconectar');

  const looksSaveOrSuccess =
    lowerTitle.includes('salvar') ||
    lowerTitle.includes('criar') ||
    lowerTitle.includes('cadastrar') ||
    lowerTitle.includes('confirmar') ||
    lowerTitle.includes('atualizar');

  if (isExplicitDanger || (!normalizedColor && looksDestructive)) {
    tone = 'danger';
  } else if (isExplicitSuccess || (!normalizedColor && looksSaveOrSuccess)) {
    tone = 'success';
  } else if (isExplicitWarning) {
    tone = 'warning';
  } else {
    tone = 'primary';
  }

  const result = await MySwal.fire({
    ...getBaseModalConfig(tone),
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText,
    html: buildConfirmHtml(title, text ? escapeHtml(text) : '', tone),
  });

  return result.isConfirmed;
};

export const showSuccess = (title: string, text?: string) => {
  pushToast('success', title, text);
};

export const showError = (title: string, text?: string) => {
  pushToast('error', title, text);
};

export const showWarning = (title: string, text?: string) => {
  pushToast('warning', title, text);
};

export const showInfo = (title: string, text?: string) => {
  pushToast('info', title, text);
};

export const showPwaInstructions = async () => {
  const { background, color } = getModalTheme();
  await MySwal.fire({
    background,
    color,
    width: '450px',
    confirmButtonText: 'Entendido',
    buttonsStyling: false,
    customClass: {
      popup: 'border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl px-6 py-8 font-sans',
      title: 'hidden',
      htmlContainer: 'm-0 p-0',
      actions: '!flex !justify-center !w-full !m-0 !mt-6',
      confirmButton: 'bg-emerald-500 hover:bg-emerald-600 text-white font-bold py-2.5 px-8 rounded-xl text-xs uppercase tracking-widest transition-transform active:scale-95 shadow-lg shadow-emerald-100 dark:shadow-none',
    },
    html: `
      <div class="text-[17px] font-black uppercase tracking-wide text-center m-0 p-0 text-emerald-500 flex items-center justify-center gap-2">
         Instalação do Aplicativo
      </div>
      <div class="text-xs text-left text-slate-600 dark:text-slate-300 mt-4 space-y-4 leading-relaxed">
        <p class="font-bold text-center uppercase tracking-wider text-slate-500 dark:text-slate-400">Como instalar na sua Área de Trabalho:</p>
        
        <div class="space-y-3 mt-4">
          <div class="flex gap-2.5">
            <span class="flex items-center justify-center w-5 h-5 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-full font-bold text-[10px] shrink-0">1</span>
            <p>Se você estiver dentro de uma visualização incorporada ou iframe (como no AI Studio), clique no botão de <strong>Nova Aba</strong> (ou abra o link principal diretamente no Chrome/Edge) para ir para o endereço real.</p>
          </div>
          <div class="flex gap-2.5">
            <span class="flex items-center justify-center w-5 h-5 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-full font-bold text-[10px] shrink-0">2</span>
            <p>No topo da barra de navegação do seu navegador (Google Chrome ou Microsoft Edge), procure pelo ícone de <strong>"Instalar Aplicativo"</strong> (computador com uma seta para baixo) ao lado da estrela de favoritos.</p>
          </div>
          <div class="flex gap-2.5">
            <span class="flex items-center justify-center w-5 h-5 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-full font-bold text-[10px] shrink-0">3</span>
            <p>Caso não localize, clique no menu de <strong>Três Pontos</strong> do navegador no canto superior direito e vá em <strong>"Salvar e compartilhar" &gt; "Instalar página como app"</strong>.</p>
          </div>
        </div>

        <div class="mt-4 p-4 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 rounded-2xl text-[11px] text-amber-800 dark:text-amber-300">
          <span class="font-black uppercase tracking-wider block mb-1">💡 Importante (Inatividade do Servidor):</span>
          Como o seu aplicativo está em um servidor compartilhado em nuvem, ele entra em modo de suspensão ("dorme") após períodos de inatividade para economizar recursos. Por isso, <strong>no primeiro acesso do dia, ele pode demorar de 15 a 30 segundos para "acordar"</strong>. Se isso acontecer, basta aguardar um pouco ou recarregar a página que ele carregará perfeitamente!
        </div>
      </div>
    `,
  });
};

export const showGoogleAuthErrorHelp = async (error: any) => {
  const { background, color } = getModalTheme();
  const currentUrl = window.location.href;
  
  await MySwal.fire({
    background,
    color,
    width: '480px',
    confirmButtonText: 'Entendido',
    buttonsStyling: false,
    customClass: {
      popup: 'border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl px-6 py-8 font-sans',
      title: 'hidden',
      htmlContainer: 'm-0 p-0',
      actions: '!flex !justify-center !w-full !m-0 !mt-6',
      confirmButton: 'bg-cyan-500 hover:bg-cyan-600 text-white font-bold py-2.5 px-8 rounded-xl text-xs uppercase tracking-widest transition-transform active:scale-95 shadow-lg shadow-cyan-100 dark:shadow-none',
    },
    html: `
      <div class="text-[17px] font-black uppercase tracking-wide text-center m-0 p-0 text-cyan-500 flex items-center justify-center gap-2">
         Restrição de Segurança do Navegador
      </div>
      <div class="text-xs text-left text-slate-600 dark:text-slate-300 mt-4 space-y-4 leading-relaxed">
        <p class="font-bold text-center uppercase tracking-wider text-slate-500 dark:text-slate-400">Por que o login do Google falhou?</p>
        
        <p>Você encontrou um erro de rede (<code>auth/network-request-failed</code>). Isso ocorre porque <strong>o seu navegador bloqueia a comunicação de login seguro (popup de login externo) dentro de iframes incorporados</strong> (como a janela de pré-visualização do Google AI Studio).</p>

        <div class="space-y-3 mt-4">
          <div class="flex gap-2.5 bg-cyan-50 dark:bg-cyan-950/20 p-3 rounded-2xl border border-cyan-100 dark:border-cyan-900/40">
            <span class="flex items-center justify-center w-5 h-5 bg-cyan-100 dark:bg-cyan-950 text-cyan-600 dark:text-cyan-400 rounded-full font-bold text-[10px] shrink-0 mt-0.5">1</span>
            <div>
              <strong class="text-cyan-600 dark:text-cyan-400 block mb-0.5">Solução Rápida e Definitiva:</strong>
              Use o botão <strong>"Abrir em Nova Aba"</strong> (ícone de seta inclinada no canto superior direito da barra de visualização do AI Studio) ou copie e cole o link direto no seu navegador:
              <div class="mt-2 flex items-center gap-1">
                <input type="text" readonly value="${currentUrl}" class="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-[10px] w-full font-mono select-all focus:outline-none" />
              </div>
            </div>
          </div>
          
          <div class="flex gap-2.5">
            <span class="flex items-center justify-center w-5 h-5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-full font-bold text-[10px] shrink-0">2</span>
            <p>Se você estiver em uma aba separada e persistir, certifique-se de que o domínio <code>${window.location.hostname}</code> está adicionado como um <strong>"Domínio Autorizado"</strong> nas configurações do console do Firebase Authentication.</p>
          </div>
        </div>

        <div class="mt-4 text-[10px] text-slate-400 dark:text-slate-500 text-center italic">
          Detalhes técnicos: ${error.message || error.code || error}
        </div>
      </div>
    `,
  });
};

export const showUnauthorizedDomainHelp = async (domainName: string = window.location.hostname, errorCode: string = 'auth/invalid-continue-uri') => {
  const { background, color } = getModalTheme();
  
  await MySwal.fire({
    background,
    color,
    width: '520px',
    confirmButtonText: 'Entendido',
    buttonsStyling: false,
    customClass: {
      popup: 'border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl px-6 py-8 font-sans',
      title: 'hidden',
      htmlContainer: 'm-0 p-0',
      actions: '!flex !justify-center !w-full !m-0 !mt-6',
      confirmButton: 'bg-amber-500 hover:bg-amber-600 text-white font-bold py-2.5 px-8 rounded-xl text-xs uppercase tracking-widest transition-transform active:scale-95 shadow-lg shadow-amber-100 dark:shadow-none',
    },
    html: `
      <div class="text-[17px] font-black uppercase tracking-wide text-center m-0 p-0 text-amber-500 flex items-center justify-center gap-2">
         Domínio Não Autorizado no Firebase
      </div>
      <div class="text-xs text-left text-slate-600 dark:text-slate-300 mt-4 space-y-4 leading-relaxed">
        <div class="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 p-3 rounded-2xl">
          <p class="font-bold text-amber-800 dark:text-amber-300">Erro: <code>${errorCode}</code></p>
          <p class="text-[11px] text-amber-700 dark:text-amber-400 mt-1">O Firebase bloqueou a autenticação porque o domínio <strong>${domainName}</strong> (ou o seu domínio Vercel/produção) não está na lista de domínios autorizados do seu projeto Firebase.</p>
        </div>

        <p class="font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Como autorizar no Firebase Console (Passo a Passo):</p>

        <div class="space-y-3">
          <div class="flex gap-2.5">
            <span class="flex items-center justify-center w-5 h-5 bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-300 rounded-full font-bold text-[10px] shrink-0 mt-0.5">1</span>
            <p>Acesse o <a href="https://console.firebase.google.com" target="_blank" rel="noopener noreferrer" class="text-amber-600 dark:text-amber-400 font-bold underline">Console do Firebase</a> e selecione seu projeto.</p>
          </div>
          <div class="flex gap-2.5">
            <span class="flex items-center justify-center w-5 h-5 bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-300 rounded-full font-bold text-[10px] shrink-0 mt-0.5">2</span>
            <p>No menu esquerdo, clique em <strong>Authentication</strong> (Autenticação).</p>
          </div>
          <div class="flex gap-2.5">
            <span class="flex items-center justify-center w-5 h-5 bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-300 rounded-full font-bold text-[10px] shrink-0 mt-0.5">3</span>
            <p>Acesse a aba <strong>Settings</strong> (Configurações) no topo e escolha <strong>Authorized domains</strong> (Domínios autorizados).</p>
          </div>
          <div class="flex gap-2.5">
            <span class="flex items-center justify-center w-5 h-5 bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-300 rounded-full font-bold text-[10px] shrink-0 mt-0.5">4</span>
            <div>
              <p>Clique em <strong>Add domain</strong> (Adicionar domínio) e adicione os domínios:</p>
              <code class="block bg-slate-100 dark:bg-slate-900 p-2 rounded-lg font-mono text-[11px] mt-1 text-emerald-600 dark:text-emerald-400 font-bold">project-36sd1.vercel.app</code>
              <code class="block bg-slate-100 dark:bg-slate-900 p-2 rounded-lg font-mono text-[11px] mt-1 text-emerald-600 dark:text-emerald-400 font-bold">church-control-system.vercel.app</code>
              <code class="block bg-slate-100 dark:bg-slate-900 p-2 rounded-lg font-mono text-[11px] mt-1 text-cyan-600 dark:text-cyan-400 font-bold">${domainName}</code>
            </div>
          </div>
        </div>
      </div>
    `,
  });
};
