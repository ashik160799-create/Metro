import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  checkProfilePin,
  deleteUserAccount,
  loadUserFinanceState,
  saveUserFinanceState,
  setProfilePin,
} from './src/db/repository.ts';
import type { FinanceState } from './src/types/finance.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env['PORT'] || 3000);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Health check (no DB probe on startup)
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Load authenticated user's complete normalized financial state from Cloud SQL
  app.get('/api/finance/state', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
      const payload = await loadUserFinanceState(uid, email, name);
      res.json(payload);
    } catch (error: unknown) {
      console.error('GET /api/finance/state error:', error);
      const message = error instanceof Error ? error.message : 'Unable to load financial data';
      res.status(500).json({ error: message });
    }
  });

  // Save authenticated user's financial state atomically across PostgreSQL tables
  app.put('/api/finance/state', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const body = req.body as { state?: FinanceState };
      if (!body || !body.state || typeof body.state !== 'object') {
        res.status(400).json({ error: 'Invalid financial state payload' });
        return;
      }
      await saveUserFinanceState(uid, email, body.state);
      res.json({ ok: true, syncedAt: new Date().toISOString() });
    } catch (error: unknown) {
      console.error('PUT /api/finance/state error:', error);
      const message = error instanceof Error ? error.message : 'Unable to save financial data';
      res.status(500).json({ error: message });
    }
  });

  // Set or clear 4-6 digit PIN lock (scrypt hashed on server)
  app.post('/api/security/pin', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const { pin } = (req.body || {}) as { pin?: string | null };
      if (pin !== null && (typeof pin !== 'string' || !/^\d{4,6}$/.test(pin))) {
        res.status(400).json({ error: 'PIN must be 4 to 6 digits.' });
        return;
      }
      const result = await setProfilePin(uid, email, pin);
      res.json(result);
    } catch (error: unknown) {
      console.error('POST /api/security/pin error:', error);
      res.status(500).json({ error: 'Unable to update PIN.' });
    }
  });

  // Verify PIN lock on server
  app.post('/api/security/pin/verify', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const { pin } = (req.body || {}) as { pin?: string };
      if (typeof pin !== 'string' || !/^\d{4,6}$/.test(pin)) {
        res.status(400).json({ error: 'Invalid PIN format.' });
        return;
      }
      const result = await checkProfilePin(uid, pin);
      res.json(result);
    } catch (error: unknown) {
      console.error('POST /api/security/pin/verify error:', error);
      res.status(500).json({ error: 'Unable to verify PIN.' });
    }
  });

  // Delete all cloud financial records for authenticated user
  app.delete('/api/account', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      await deleteUserAccount(uid);
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('DELETE /api/account error:', error);
      res.status(500).json({ error: 'Unable to delete account data.' });
    }
  });

  if (process.env['NODE_ENV'] !== 'production') {
    // Vite 8 injects /@vite/client even when hmr/ws are disabled in middlewareMode,
    // which opens a failing WebSocket to :24678 behind reverse proxies.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay {}
`);
    });

    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MY FINANCE server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MY FINANCE server:', err);
  process.exit(1);
});
