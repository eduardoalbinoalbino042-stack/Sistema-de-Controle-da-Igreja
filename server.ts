import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import { createApiApp } from './server/app';

async function startServer() {
  const app = createApiApp();
  const PORT = 3000;

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const SERVER_BOOT_ID = Date.now().toString(36);
    let cachedVersion = '';
    let cachedAt = 0;

    const getLatestMtime = (dirPath: string): number => {
      let maxMtime = 0;
      try {
        const entries = fs.readdirSync(dirPath, { withFileTypes: true });
        for (const entry of entries) {
          const full = path.join(dirPath, entry.name);
          if (entry.isDirectory()) {
            const sub = getLatestMtime(full);
            if (sub > maxMtime) maxMtime = sub;
          } else {
            const stat = fs.statSync(full);
            if (stat.mtimeMs > maxMtime) maxMtime = stat.mtimeMs;
          }
        }
      } catch {
        // ignore transient read errors during edits
      }
      return maxMtime;
    };

    const getDevVersion = (): string => {
      const now = Date.now();
      if (cachedVersion && now - cachedAt < 1000) return cachedVersion;
      let latest = getLatestMtime(path.join(process.cwd(), 'src'));
      try {
        const htmlStat = fs.statSync(path.join(process.cwd(), 'index.html'));
        if (htmlStat.mtimeMs > latest) latest = htmlStat.mtimeMs;
      } catch {
        // ignore
      }
      cachedVersion = `${SERVER_BOOT_ID}-${Math.floor(latest)}`;
      cachedAt = now;
      return cachedVersion;
    };

    app.get('/api/dev-version', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.json({ version: getDevVersion() });
    });

    app.use((req, res, next) => {
      if (!req.path.startsWith('/node_modules/.vite/deps/')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      }
      next();
    });

    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const buildPath = path.join(process.cwd(), 'dist');
    app.use(express.static(buildPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(buildPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
