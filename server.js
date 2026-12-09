import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const STATIC_DIR = path.join(__dirname, 'vela_life_os_fullstack');

const BLOCKED_FILES = new Set([
  '/server_handler.js',
  '/supabase_schema.sql',
  '/netlify.toml',
  '/_redirects',
  '/README_NETLIFY_SUPABASE.md',
]);

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  // Block non-public deployment/database helper files from being served over HTTP
  app.use((req, res, next) => {
    const normalizedPath = path.posix.normalize(req.path);
    if (BLOCKED_FILES.has(normalizedPath)) {
      return res.status(404).send('Not Found');
    }
    next();
  });

  // Serve static frontend assets (index.html, manifest.webmanifest, icons)
  app.use(
    express.static(STATIC_DIR, {
      extensions: ['html'],
      index: 'index.html',
    }),
  );

  // Return 404 for missing static asset requests with file extensions (e.g., .js, .css, .png)
  app.use((req, res, next) => {
    if (req.method === 'GET' && path.posix.extname(req.path)) {
      return res.status(404).send('Not Found');
    }
    next();
  });

  // SPA fallback matching Netlify _redirects (/* -> /index.html 200)
  app.get('*', (_req, res) => {
    res.sendFile(path.join(STATIC_DIR, 'index.html'));
  });

  return app;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isDirectRun) {
  const port = Number(process.env.PORT) || 3000;
  const host = '0.0.0.0';
  const app = createApp();
  app.listen(port, host, () => {
    console.log(`VELA Life OS server running at http://${host}:${port}`);
  });
}
