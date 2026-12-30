export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  duration: number;
  createdAt: number;
}

type Listener = (items: ToastItem[]) => void;

let toasts: ToastItem[] = [];
const listeners = new Set<Listener>();
let seq = 0;
const MAX_TOASTS = 4;

const notify = () => {
  const snapshot = [...toasts];
  listeners.forEach((fn) => fn(snapshot));
};

export function pushToast(
  type: ToastType,
  title: string,
  message?: string,
  duration?: number
): string {
  const resolvedDuration = duration ?? (type === 'error' ? 4500 : 3400);
  const now = Date.now();

  // Deduplicate identical toast fired within 600ms
  const existing = toasts.find(
    (t) => t.type === type && t.title === title && t.message === message && now - t.createdAt < 600
  );
  if (existing) return existing.id;

  const id = `toast-${++seq}-${now}`;
  const item: ToastItem = {
    id,
    type,
    title,
    message,
    duration: resolvedDuration,
    createdAt: now,
  };

  toasts = [...toasts, item].slice(-MAX_TOASTS);
  notify();
  return id;
}

export function dismissToast(id: string): void {
  const next = toasts.filter((t) => t.id !== id);
  if (next.length !== toasts.length) {
    toasts = next;
    notify();
  }
}

export function subscribeToasts(listener: Listener): () => void {
  listeners.add(listener);
  listener([...toasts]);
  return () => {
    listeners.delete(listener);
  };
}
