import { triggerBlobDownload } from './imageHelpers';

export interface SavedBatchPdfRecord {
  id: string;
  title: string;
  fileName: string;
  createdAt: string;
  memberCount: number;
  memberNames: string[];
  yearText: string;
  sizeBytes: number;
  blob: Blob;
}

const DB_NAME = 'church-control-envelope-pdfs';
const DB_VERSION = 1;
const STORE_NAME = 'pdfs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('Armazenamento local indisponível neste navegador.'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Erro ao abrir armazenamento local.'));
  });
}

export async function saveBatchPdfToApp(
  input: Omit<SavedBatchPdfRecord, 'id' | 'createdAt' | 'sizeBytes'>
): Promise<SavedBatchPdfRecord> {
  const db = await openDb();
  const record: SavedBatchPdfRecord = {
    ...input,
    id: `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    sizeBytes: input.blob.size,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Falha ao salvar PDF no app.'));
    tx.onabort = () => reject(tx.error || new Error('Operação cancelada.'));
  });

  db.close();
  return record;
}

export async function listSavedBatchPdfs(): Promise<SavedBatchPdfRecord[]> {
  const db = await openDb();
  const rows = await new Promise<SavedBatchPdfRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as SavedBatchPdfRecord[]) || []);
    req.onerror = () => reject(req.error || new Error('Falha ao carregar PDFs salvos.'));
  });
  db.close();
  return rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function deleteSavedBatchPdf(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Falha ao excluir PDF salvo.'));
  });
  db.close();
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export async function saveBlobToPcFolder(
  blob: Blob,
  fileName: string
): Promise<'picker' | 'download' | 'cancelled'> {
  const win = window as Window & {
    showSaveFilePicker?: (options?: {
      suggestedName?: string;
      types?: Array<{
        description: string;
        accept: Record<string, string[]>;
      }>;
    }) => Promise<{
      createWritable: () => Promise<{
        write: (data: Blob) => Promise<void>;
        close: () => Promise<void>;
      }>;
    }>;
  };

  if (typeof win.showSaveFilePicker === 'function') {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: fileName,
        types: [
          {
            description: 'Arquivo PDF',
            accept: { 'application/pdf': ['.pdf'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return 'picker';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fallback to direct download if picker is blocked (e.g. inside iframe)
    }
  }

  triggerBlobDownload(blob, fileName);
  return 'download';
}
