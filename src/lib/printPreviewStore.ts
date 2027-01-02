export type PrintPreviewItem =
  | {
      kind: 'html';
      title: string;
      subtitle?: string;
      html: string;
      orientation?: 'portrait' | 'landscape';
    }
  | {
      kind: 'pdf';
      title: string;
      subtitle?: string;
      blobUrl: string;
      fileName: string;
    };

type Listener = (item: PrintPreviewItem | null) => void;

let currentItem: PrintPreviewItem | null = null;
const listeners = new Set<Listener>();

const emit = () => {
  listeners.forEach((fn) => fn(currentItem));
};

export function subscribePrintPreview(listener: Listener): () => void {
  listeners.add(listener);
  listener(currentItem);
  return () => {
    listeners.delete(listener);
  };
}

export function closePrintPreview() {
  if (currentItem?.kind === 'pdf' && currentItem.blobUrl) {
    try {
      URL.revokeObjectURL(currentItem.blobUrl);
    } catch {
      // Ignore revoke errors
    }
  }
  currentItem = null;
  emit();
}

export function openPrintPreview(options: {
  title: string;
  subtitle?: string;
  html: string;
  orientation?: 'portrait' | 'landscape';
}) {
  if (currentItem?.kind === 'pdf' && currentItem.blobUrl) {
    try {
      URL.revokeObjectURL(currentItem.blobUrl);
    } catch {
      // Ignore revoke errors
    }
  }
  currentItem = {
    kind: 'html',
    title: options.title,
    subtitle: options.subtitle,
    html: options.html,
    orientation: options.orientation || 'portrait',
  };
  emit();
}

export function openPdfPreview(options: {
  title: string;
  subtitle?: string;
  blob: Blob;
  fileName?: string;
}) {
  if (currentItem?.kind === 'pdf' && currentItem.blobUrl) {
    try {
      URL.revokeObjectURL(currentItem.blobUrl);
    } catch {
      // Ignore revoke errors
    }
  }
  const safeFile =
    options.fileName ||
    `${options.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'documento'}.pdf`;

  currentItem = {
    kind: 'pdf',
    title: options.title,
    subtitle: options.subtitle,
    blobUrl: URL.createObjectURL(options.blob),
    fileName: safeFile,
  };
  emit();
}

export function buildStyledDocumentHtml(
  title: string,
  bodyHtml: string,
  extraCss: string = ''
): string {
  const safeTitle = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin.replace(/"/g, '&quot;')
      : '';

  const headStyles = Array.from(
    document.head.querySelectorAll('style, link[rel="stylesheet"]')
  )
    .map((el) => {
      if (el.tagName === 'LINK') {
        const link = el as HTMLLinkElement;
        const href = (link.href || link.getAttribute('href') || '').replace(/"/g, '&quot;');
        if (!href) return '';
        return `<link rel="stylesheet" href="${href}" />`;
      }
      return el.outerHTML;
    })
    .filter(Boolean)
    .join('\n');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  ${origin ? `<base href="${origin}/" />` : ''}
  <title>${safeTitle}</title>
  ${headStyles}
  <style>
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff !important;
      color: #0f172a !important;
      overflow: auto !important;
      height: auto !important;
      width: auto !important;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
    ${extraCss}
  </style>
</head>
<body>
  ${bodyHtml}
</body>
</html>`;
}
