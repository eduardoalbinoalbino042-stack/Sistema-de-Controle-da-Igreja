import { createApiApp } from '../server/app';

const app = createApiApp();

export default function handler(req: any, res: any) {
  if (typeof req?.url === 'string') {
    try {
      const urlObj = new URL(req.url, 'http://localhost');
      const rewrittenPath = urlObj.searchParams.get('__vercel_path');
      if (rewrittenPath) {
        urlObj.searchParams.delete('__vercel_path');
        const qs = urlObj.searchParams.toString();
        req.url = `${rewrittenPath}${qs ? `?${qs}` : ''}`;
      }
    } catch {
      // Keep original req.url if parsing fails
    }
  }
  return app(req, res);
}
