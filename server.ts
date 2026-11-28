import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createBackendApp } from './backend/src/app.js';
import { env } from './backend/src/config/env.js';

function resolveCliPort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    if (args[i].startsWith('--port=')) {
      const parsed = Number(args[i].slice('--port='.length));
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }
  return Number(process.env.PORT || 3000);
}

async function startUnifiedServer() {
  const app = await createBackendApp();
  const port = resolveCliPort();

  const isProdMode = env.isProduction || process.argv.includes('--prod');

  if (isProdMode) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.use('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api')) {
        next();
        return;
      }
      try {
        const indexHtmlPath = path.resolve(process.cwd(), 'index.html');
        const template = fs.readFileSync(indexHtmlPath, 'utf8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`[Sarwadnya Commerce] Full-stack server running on http://localhost:${port}`);
    console.log(`[Sarwadnya Commerce] Business config: ${env.businessConfigId}`);
  });
}

startUnifiedServer().catch((err) => {
  console.error('[Sarwadnya Commerce] Startup error:', err);
  process.exit(1);
});
