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
      blob: Blob;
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
    blob: options.blob,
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
      if (el.id === 'app-print-dynamic-style') return '';
      if (el.tagName === 'LINK') {
        const link = el as HTMLLinkElement;
        const href = (link.href || link.getAttribute('href') || '').replace(/"/g, '&quot;');
        if (!href) return '';
        return `<link rel="stylesheet" href="${href}" data-app-copied-style="1" />`;
      }
      const styleEl = el as HTMLStyleElement;
      const css = styleEl.textContent || '';
      return `<style data-app-copied-style="1">${css}</style>`;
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
  <style data-app-doc-style="1">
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

function rewriteSelectorForPrintRoot(selector: string): string {
  const s = selector.trim();
  if (!s) return s;

  // Replace standalone html / body selectors with #app-print-root
  if (/^(html|body)(\s*,\s*(html|body))*$/i.test(s)) {
    return '#app-print-root';
  }

  let rewritten = s
    .replace(/^(html\s+body|html|body)(?=[\s>+~.:#\[]|$)/i, '#app-print-root')
    .trim();

  if (rewritten.startsWith('#app-print-root')) {
    return rewritten;
  }

  return `#app-print-root ${rewritten}`;
}

function transformCssBlockForPrintRoot(
  cssText: string,
  hoistedAtRules: string[],
  printRulesOut: string[]
) {
  let i = 0;
  const len = cssText.length;

  const skipWhitespaceAndComments = () => {
    while (i < len) {
      if (/\s/.test(cssText[i])) {
        i++;
      } else if (cssText[i] === '/' && cssText[i + 1] === '*') {
        const end = cssText.indexOf('*/', i + 2);
        i = end === -1 ? len : end + 2;
      } else {
        break;
      }
    }
  };

  const readBalancedBlock = (): string => {
    // Assumes cssText[i] === '{'
    let depth = 0;
    const start = i + 1;
    while (i < len) {
      const ch = cssText[i];
      if (ch === '"' || ch === "'") {
        const quote = ch;
        i++;
        while (i < len && cssText[i] !== quote) {
          if (cssText[i] === '\\') i++;
          i++;
        }
        i++;
        continue;
      }
      if (ch === '/' && cssText[i + 1] === '*') {
        const end = cssText.indexOf('*/', i + 2);
        i = end === -1 ? len : end + 2;
        continue;
      }
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          const inner = cssText.slice(start, i);
          i++;
          return inner;
        }
      }
      i++;
    }
    return cssText.slice(start);
  };

  while (i < len) {
    skipWhitespaceAndComments();
    if (i >= len) break;

    if (cssText[i] === '@') {
      const atStart = i;
      while (i < len && cssText[i] !== '{' && cssText[i] !== ';') {
        if (cssText[i] === '"' || cssText[i] === "'") {
          const quote = cssText[i++];
          while (i < len && cssText[i] !== quote) {
            if (cssText[i] === '\\') i++;
            i++;
          }
        }
        i++;
      }
      if (i >= len || cssText[i] === ';') {
        const stmt = cssText.slice(atStart, i + 1).trim();
        if (i < len) i++;
        if (stmt.startsWith('@import') || stmt.startsWith('@charset')) {
          // Skip extra @import/@charset in injected head style
        } else if (stmt) {
          hoistedAtRules.push(stmt);
        }
        continue;
      }

      const prelude = cssText.slice(atStart, i).trim();
      const inner = readBalancedBlock();

      if (/^@page\b/i.test(prelude)) {
        hoistedAtRules.push(`${prelude} { ${inner} }`);
      } else if (/^@media\b/i.test(prelude)) {
        if (/print/i.test(prelude) && !/not\s+print/i.test(prelude)) {
          transformCssBlockForPrintRoot(inner, hoistedAtRules, printRulesOut);
        } else if (/all\b/i.test(prelude)) {
          transformCssBlockForPrintRoot(inner, hoistedAtRules, printRulesOut);
        }
      } else if (/^@keyframes\b/i.test(prelude)) {
        hoistedAtRules.push(`${prelude} { ${inner} }`);
      }
      continue;
    }

    const selStart = i;
    while (i < len && cssText[i] !== '{' && cssText[i] !== '}') {
      if (cssText[i] === '"' || cssText[i] === "'") {
        const quote = cssText[i++];
        while (i < len && cssText[i] !== quote) {
          if (cssText[i] === '\\') i++;
          i++;
        }
      }
      i++;
    }
    if (i >= len) break;
    if (cssText[i] === '}') {
      i++;
      continue;
    }

    const rawSelectors = cssText.slice(selStart, i).trim();
    const declarations = readBalancedBlock();

    if (!rawSelectors || !declarations.trim()) continue;

    const scopedSelectors = rawSelectors
      .split(',')
      .map(rewriteSelectorForPrintRoot)
      .filter(Boolean)
      .join(', ');

    if (scopedSelectors) {
      printRulesOut.push(`${scopedSelectors} { ${declarations} }`);
    }
  }
}

export function extractPrintableHtmlParts(rawHtml: string): {
  bodyHtml: string;
  scopedPrintCss: string;
} {
  if (typeof DOMParser === 'undefined') {
    return { bodyHtml: rawHtml, scopedPrintCss: '' };
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');

  // Remove interactive preview scripts (e.g. fit() resize listeners)
  doc.querySelectorAll('script').forEach((s) => s.remove());

  // Prevent duplicate SVG <defs> IDs in #app-print-root colliding with hidden on-screen SVGs
  let svgIdx = 0;
  doc.querySelectorAll('svg').forEach((svg) => {
    svgIdx++;
    const prefix = `apr${svgIdx}_`;
    const idMap = new Map<string, string>();
    svg.querySelectorAll('[id]').forEach((node) => {
      const oldId = node.getAttribute('id');
      if (!oldId) return;
      const newId = `${prefix}${oldId}`;
      idMap.set(oldId, newId);
      node.setAttribute('id', newId);
    });
    if (idMap.size > 0) {
      const serialized = svg.outerHTML.replace(
        /url\(#([^)]+)\)|((?:xlink:)?href)=["']#([^"']+)["']/g,
        (match, urlId, hrefAttr, hrefId) => {
          if (urlId && idMap.has(urlId)) return `url(#${idMap.get(urlId)})`;
          if (hrefId && idMap.has(hrefId)) return `${hrefAttr}="#${idMap.get(hrefId)}"`;
          return match;
        }
      );
      const wrap = doc.createElement('div');
      wrap.innerHTML = serialized;
      if (wrap.firstElementChild) {
        svg.replaceWith(wrap.firstElementChild);
      }
    }
  });

  const hoistedAtRules: string[] = [];
  const printRulesOut: string[] = [];

  doc.querySelectorAll('style').forEach((styleEl) => {
    if (styleEl.hasAttribute('data-app-copied-style')) return;
    if (styleEl.hasAttribute('data-vite-dev-id')) return;
    const cssText = styleEl.textContent || '';
    if (
      cssText.includes('@custom-variant dark') ||
      cssText.includes('MODERN DARK THEME') ||
      cssText.includes('tailwindcss')
    ) {
      return;
    }
    transformCssBlockForPrintRoot(cssText, hoistedAtRules, printRulesOut);
  });

  const bodyHtml = doc.body ? doc.body.innerHTML : rawHtml;
  const scopedPrintCss = [
    ...hoistedAtRules,
    printRulesOut.length > 0 ? `@media print {\n${printRulesOut.join('\n')}\n}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return { bodyHtml, scopedPrintCss };
}
