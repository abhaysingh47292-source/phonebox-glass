import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { THEMES, LANGUAGES, I18N, TEMPLATES, WIDGET_CATALOG } from '../../data/catalog.mjs';
import { store, ROOT_DIR, CUSTOM_WALLPAPERS_DIR } from './store.mjs';
import { telemetry } from './system-telemetry.mjs';
import { getAdbStatus, setupAdbReverse, getPairingInfo } from './adb-pair.mjs';

const PORT = Number(process.env.PORT || 8765);
const WEB_DIR = path.join(ROOT_DIR, 'src', 'web');
const ASSETS_DIR = path.join(ROOT_DIR, 'assets');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2'
};

const sseClients = new Set();

function broadcastState(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try { res.write(payload); } catch { sseClients.delete(res); }
  }
}

telemetry.subscribe((snap) => {
  broadcastState('telemetry', snap);
});

function json(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

async function readJsonBody(req, maxBytes = 6 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new Error('Payload too large');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

function serveFile(res, filePath, cacheSeconds = 0) {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const headers = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': cacheSeconds > 0 ? `public, max-age=${cacheSeconds}` : 'no-store'
  };
  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
}

function safeResolve(baseDir, relPath) {
  const clean = decodeURIComponent(relPath).replace(/^\/+/, '');
  const resolved = path.resolve(baseDir, clean);
  if (!resolved.startsWith(path.resolve(baseDir))) return null;
  return resolved;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const pathname = url.pathname;

  try {
    // ── HTML Entrypoints ──
    if (pathname === '/' || pathname === '/panel' || pathname === '/panel/') {
      return serveFile(res, path.join(WEB_DIR, 'index.html'));
    }
    if (pathname === '/studio' || pathname === '/settings') {
      return serveFile(res, path.join(WEB_DIR, 'studio.html'));
    }
    if (pathname === '/manifest.json') {
      return serveFile(res, path.join(WEB_DIR, 'manifest.json'));
    }

    // ── Static Web & Assets ──
    if (pathname.startsWith('/assets/')) {
      const target = safeResolve(ASSETS_DIR, pathname.slice('/assets/'.length));
      if (!target) return json(res, 403, { error: 'Forbidden' });
      return serveFile(res, target, 86400);
    }
    if (pathname.startsWith('/custom-wallpapers/')) {
      const target = safeResolve(CUSTOM_WALLPAPERS_DIR, pathname.slice('/custom-wallpapers/'.length));
      if (!target) return json(res, 403, { error: 'Forbidden' });
      return serveFile(res, target, 86400);
    }
    if (pathname.startsWith('/css/') || pathname.startsWith('/js/') || pathname.startsWith('/icons/')) {
      const target = safeResolve(WEB_DIR, pathname);
      if (!target) return json(res, 403, { error: 'Forbidden' });
      return serveFile(res, target, 0);
    }

    // ── API: Health & Stream ──
    if (pathname === '/api/health') {
      return json(res, 200, { ok: true, name: 'PhoneBox Glass', version: '1.0.0', port: PORT });
    }

    if (pathname === '/api/stream') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive'
      });
      res.write(`event: init\ndata: ${JSON.stringify({ config: store.get(), telemetry: telemetry.getSnapshot() })}\n\n`);
      sseClients.add(res);
      const ping = setInterval(() => {
        try { res.write(': ping\n\n'); } catch { clearInterval(ping); }
      }, 15000);
      req.on('close', () => {
        clearInterval(ping);
        sseClients.delete(res);
      });
      return;
    }

    if (pathname === '/api/telemetry') {
      return json(res, 200, telemetry.getSnapshot());
    }

    // ── API: Catalog ──
    if (pathname === '/api/catalog') {
      return json(res, 200, {
        themes: THEMES,
        languages: LANGUAGES,
        i18n: I18N,
        templates: TEMPLATES,
        widgets: WIDGET_CATALOG,
        wallpapers: store.listWallpapers()
      });
    }

    if (pathname === '/api/themes') return json(res, 200, THEMES);
    if (pathname === '/api/templates') return json(res, 200, TEMPLATES);
    if (pathname === '/api/widgets') return json(res, 200, WIDGET_CATALOG);
    if (pathname === '/api/wallpapers') return json(res, 200, store.listWallpapers());

    // ── API: Config & Appearance ──
    if (pathname === '/api/config' && req.method === 'GET') {
      return json(res, 200, store.get());
    }

    if (pathname === '/api/config' && req.method === 'PUT') {
      const body = await readJsonBody(req);
      const next = store.update(body);
      broadcastState('config', next);
      return json(res, 200, next);
    }

    if (pathname === '/api/appearance' && req.method === 'PUT') {
      const body = await readJsonBody(req);
      if (body.themeId) {
        store.applyTheme(body.themeId);
        delete body.themeId;
      }
      const next = Object.keys(body).length ? store.updateAppearance(body) : store.get();
      broadcastState('config', next);
      return json(res, 200, next);
    }

    if (pathname === '/api/theme/apply' && req.method === 'POST') {
      const { themeId } = await readJsonBody(req);
      const next = store.applyTheme(themeId);
      if (!next) return json(res, 404, { error: 'Theme not found' });
      broadcastState('config', next);
      return json(res, 200, next);
    }

    if (pathname === '/api/wallpaper' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const { filename, dataUrl } = body;
      const match = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i.exec(dataUrl || '');
      if (!match) return json(res, 400, { error: 'Invalid image dataUrl' });
      const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
      const base = (filename || 'laptop-wallpaper').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 40);
      const outName = `${base}-${Date.now()}.${ext}`;
      fs.writeFileSync(path.join(CUSTOM_WALLPAPERS_DIR, outName), Buffer.from(match[2], 'base64'));
      const wpUrl = `/custom-wallpapers/${encodeURIComponent(outName)}`;
      const next = store.updateAppearance({ wallpaper: wpUrl });
      broadcastState('config', next);
      return json(res, 200, { url: wpUrl, config: next });
    }

    // ── API: Notes, Checklist, Pages, Shortcuts ──
    if (pathname === '/api/note' && req.method === 'PUT') {
      const { text } = await readJsonBody(req);
      const next = store.update({ noteText: String(text ?? '') });
      broadcastState('config', next);
      return json(res, 200, { ok: true });
    }

    if (pathname === '/api/checklist' && req.method === 'PUT') {
      const { items } = await readJsonBody(req);
      if (!Array.isArray(items)) return json(res, 400, { error: 'items must be array' });
      const next = store.update({ checklist: items.slice(0, 50) });
      broadcastState('config', next);
      return json(res, 200, { ok: true, checklist: next.checklist });
    }

    if (pathname === '/api/pages/add-template' && req.method === 'POST') {
      const { templateId, title } = await readJsonBody(req);
      const tpl = TEMPLATES.find(t => t.id === templateId);
      if (!tpl) return json(res, 404, { error: 'Template not found' });
      const cfg = store.get();
      const id = `page-${tpl.id}-${Date.now().toString(36)}`;
      const newPage = {
        id,
        title: title || tpl.title,
        icon: tpl.icon,
        widgets: tpl.widgets.map((w, i) => ({ id: `${id}-w${i}`, ...structuredClone(w) }))
      };
      const next = store.update({ pages: [...cfg.pages, newPage] });
      broadcastState('config', next);
      return json(res, 200, { page: newPage, config: next });
    }

    // ── API: Webhook Push, Notifications & AI Approvals ──
    if (pathname === '/api/push' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const key = String(body.key || '').trim();
      if (!key) return json(res, 400, { error: 'key required' });
      const cfg = store.get();
      const pushValues = {
        ...cfg.pushValues,
        [key]: { value: String(body.value ?? ''), unit: String(body.unit ?? ''), updatedAt: Date.now() }
      };
      const next = store.update({ pushValues });
      broadcastState('config', next);
      return json(res, 200, { ok: true, pushValues });
    }

    if (pathname === '/api/notify' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const cfg = store.get();
      const item = {
        id: `n-${Date.now()}`,
        source: String(body.source || 'Webhook'),
        title: String(body.title || 'Notification'),
        body: String(body.body || ''),
        time: Date.now(),
        read: false
      };
      const next = store.update({ inbox: [item, ...(cfg.inbox || [])].slice(0, 30) });
      broadcastState('config', next);
      return json(res, 200, { ok: true, item });
    }

    if (pathname === '/api/approvals' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const item = {
        id: `ap-${Date.now().toString(36)}`,
        source: String(body.source || 'Claude Code'),
        project: String(body.project || 'PhoneBox-Glass'),
        tool: String(body.tool || 'Bash'),
        detail: String(body.detail || 'npm run verify'),
        risk: String(body.risk || 'medium'),
        createdAt: Date.now()
      };
      telemetry.approvals.push(item);
      broadcastState('telemetry', telemetry.getSnapshot());
      return json(res, 200, { ok: true, item });
    }

    if (pathname === '/api/approvals/respond' && req.method === 'POST') {
      const { id, decision } = await readJsonBody(req);
      const idx = telemetry.approvals.findIndex(a => a.id === id);
      if (idx >= 0) telemetry.approvals.splice(idx, 1);
      broadcastState('telemetry', telemetry.getSnapshot());
      return json(res, 200, { ok: true, id, decision });
    }

    // ── API: Actions (Control Deck, Media, Volume, Processes, Shortcuts) ──
    if (pathname === '/api/actions' && req.method === 'POST') {
      const body = await readJsonBody(req);
      if (body.type === 'theme') {
        const next = store.applyTheme(body.target);
        broadcastState('config', next);
        return json(res, 200, { ok: true, config: next });
      }
      const result = await telemetry.runAction(body.type, body);
      return json(res, result.ok ? 200 : 400, result);
    }

    // ── API: USB ADB & Wi-Fi QR Pairing ──
    if (pathname === '/api/pair') {
      const [adb, pairing] = await Promise.all([
        getAdbStatus(PORT),
        getPairingInfo(PORT, store.get().pairing)
      ]);
      return json(res, 200, { adb, pairing, port: PORT });
    }

    if (pathname === '/api/adb/reverse' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const result = await setupAdbReverse(PORT, Boolean(body.launch));
      return json(res, result.ok ? 200 : 400, result);
    }

    return json(res, 404, { error: 'Route not found' });
  } catch (err) {
    console.error('[http error]', pathname, err);
    return json(res, 500, { error: err.message || 'Internal error' });
  }
});

telemetry.start();
server.listen(PORT, '0.0.0.0', () => {
  console.log(`PhoneBox Glass running at:`);
  console.log(`  Phone Panel : http://127.0.0.1:${PORT}/`);
  console.log(`  Studio UI   : http://127.0.0.1:${PORT}/studio`);
  if (process.argv.includes('--open-studio')) {
    const url = `http://127.0.0.1:${PORT}/studio`;
    const cmd = process.platform === 'win32'
      ? `start "" "${url}"`
      : process.platform === 'linux'
        ? `xdg-open "${url}" >/dev/null 2>&1 &`
        : `open "${url}"`;
    exec(cmd);
  }
});

export { server };
