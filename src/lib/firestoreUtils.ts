import { auth } from './firebase';

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
} as const;

export type OperationType = typeof OperationType[keyof typeof OperationType];

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string;
    email: string;
    emailVerified: boolean;
    isAnonymous: boolean;
    providerInfo: { providerId: string; displayName: string; email: string; }[];
  }
}

export function handleFirestoreError(error: any, operationType: OperationType, path: string | null = null): void {
  const user = auth.currentUser;
  const errCode = String(error?.code || '').toLowerCase();
  const errMessage = error instanceof Error ? error.message : String(error);

  if (errCode === 'unavailable' || errMessage.toLowerCase().includes('the client is offline')) {
    console.warn('Firestore indisponível temporariamente (modo offline):', { operationType, path });
    return;
  }
  
  const errorInfo: FirestoreErrorInfo = {
    error: errMessage,
    operationType,
    path,
    authInfo: {
      userId: user?.uid || 'anonymous',
      email: user?.email || 'no-email',
      emailVerified: user?.emailVerified || false,
      isAnonymous: user?.isAnonymous || true,
      providerInfo: user?.providerData.map(p => ({
        providerId: p.providerId,
        displayName: p.displayName || '',
        email: p.email || ''
      })) || []
    }
  };

  const errorString = JSON.stringify(errorInfo, null, 2);
  console.error("Firestore Error Detailed:", errorString);
  
  if (error instanceof Error && (error.message.includes('insufficient permissions') || error.message.includes('permission-denied'))) {
    throw new Error(errorString);
  }
  
  throw error;
}
