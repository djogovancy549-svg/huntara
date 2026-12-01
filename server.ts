import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  buildSecurityAuditReport,
  DEFAULT_SECURITY_HEADERS,
  runLocalSecurityAnalysis,
} from './src/utils/securityAnalyzer';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DB_PATH = path.join(DATA_DIR, 'database.json');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const UPLOADS_DIR = path.join(PUBLIC_DIR, 'uploads');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

interface DbSchema {
  settings: Record<string, unknown>;
  vendors: unknown[];
  units: unknown[];
  batches: unknown[];
  users: unknown[];
}

function getDefaultDb(): DbSchema {
  return {
    settings: {
      namaAplikasi: 'SIM-HUNTARA BNPB',
      subJudulAplikasi: 'Sistem Informasi Pemantauan Progres & Pencairan Hunian Sementara (Multi-Vendor)',
      namaPaketDefault: 'PEKERJAAN PEMBANGUNAN HUNTARA TYPE SINGLE/INSITU',
      kepadaYth: 'BAPAK KEPALA BADAN NASIONAL PENANGGULANGAN BENCANA',
      cqPejabat: 'Cq. PEJABAT PEMBUAT KOMITMEN',
      satkeruraian:
        'DANA SIAP PAKAI PEMBANGUNAN HUNIAN SEMENTARA, DTH, INFRASTRUKTUR DARURAT DAN OPERASI PENDUKUNG PERCEPATAN PENANGANAN DARURAT BENCANA',
      alamatTujuanSurat: 'Graha BNPB Jl. Pramuka Kav. 38 Matraman - Jakarta Timur',
      minimalUnitTagihan: 10,
      targetDriveFolderId: '18xvP9x6zhZZCZjjbmQNgyA5N4ZXIC9vj',
      webhookUrl:
        'https://script.google.com/macros/s/AKfycbwhI05jYqoebN8Ogw0Krl8dnQ6vAz44ydmT0WsayroyUtN6T8MX62FZz_bNHPzjJH_q/exec',
    },
    vendors: [],
    units: [],
    batches: [],
    users: [],
  };
}

function readDb(): DbSchema {
  try {
    if (!fs.existsSync(DB_PATH)) {
      const def = getDefaultDb();
      fs.writeFileSync(DB_PATH, JSON.stringify(def, null, 2), 'utf8');
      return def;
    }
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DbSchema>;
    return {
      settings: parsed.settings || getDefaultDb().settings,
      vendors: Array.isArray(parsed.vendors) ? parsed.vendors : [],
      units: Array.isArray(parsed.units) ? parsed.units : [],
      batches: Array.isArray(parsed.batches) ? parsed.batches : [],
      users: Array.isArray(parsed.users) ? parsed.users : [],
    };
  } catch (err) {
    console.error('Error reading DB:', err);
    return getDefaultDb();
  }
}

function writeDb(data: DbSchema): void {
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

function getLanUrls(port: number): string[] {
  const nets = os.networkInterfaces();
  const urls: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  return urls;
}

function isValidGasWebhookUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'script.google.com' ||
      parsed.hostname === 'script.googleusercontent.com'
    );
  } catch {
    return false;
  }
}

function resolveWebhookUrl(providedUrl?: unknown): string | null {
  if (isValidGasWebhookUrl(providedUrl)) {
    return providedUrl.trim();
  }
  const db = readDb();
  const saved = db.settings?.webhookUrl;
  if (isValidGasWebhookUrl(saved)) {
    return saved.trim();
  }
  return null;
}

const ACTIVE_SECURITY_HEADERS = DEFAULT_SECURITY_HEADERS;

const apiRateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimitApi(req: express.Request, res: express.Response, next: express.NextFunction) {
  const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 120;
  const existing = apiRateBuckets.get(ip);

  if (!existing || now > existing.resetAt) {
    apiRateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    next();
    return;
  }

  existing.count += 1;
  if (existing.count > maxRequests) {
    res.status(429).json({
      ok: false,
      error: 'Terlalu banyak permintaan API dalam satu menit. Silakan tunggu beberapa detik.',
    });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  });

  app.use('/api', rateLimitApi);
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // Serve uploaded & static assets cleanly
  app.use('/assets', express.static(path.join(PUBLIC_DIR, 'assets')));
  app.use('/uploads', express.static(UPLOADS_DIR));

  // API: Load full application state
  app.get('/api/state', (_req, res) => {
    const db = readDb();
    res.json({
      ...db,
      serverInfo: {
        port: PORT,
        localUrl: `http://localhost:${PORT}`,
        lanUrls: getLanUrls(PORT),
        timestamp: new Date().toISOString(),
      },
    });
  });

  // API: Save full state
  app.post('/api/save-state', (req, res) => {
    try {
      const body = req.body || {};
      const db = readDb();
      if (body.settings && typeof body.settings === 'object') db.settings = body.settings;
      if (Array.isArray(body.vendors)) db.vendors = body.vendors;
      if (Array.isArray(body.units)) db.units = body.units;
      if (Array.isArray(body.batches)) db.batches = body.batches;
      if (Array.isArray(body.users)) db.users = body.users;
      writeDb(db);
      res.json({ ok: true, message: 'Data berhasil disimpan ke server.', savedAt: new Date().toISOString() });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal menyimpan data' });
    }
  });

  // API: Upload local image file (kop surat, logo, stamp, foto)
  app.post('/api/upload', (req, res) => {
    try {
      const { dataUrl, prefix = 'img' } = req.body || {};
      if (!dataUrl || typeof dataUrl !== 'string') {
        res.status(400).json({ ok: false, error: 'dataUrl kosong' });
        return;
      }
      const match = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (!match) {
        res.status(400).json({ ok: false, error: 'Format gambar Base64 tidak valid' });
        return;
      }
      let ext = match[1].toLowerCase();
      if (ext === 'jpeg') ext = 'jpg';
      if (ext === 'svg+xml') ext = 'svg';
      const safeExt = ['jpg', 'png', 'webp', 'svg'].includes(ext) ? ext : 'jpg';
      const base64Data = match[2];
      const safePrefix = String(prefix).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'img';
      const filename = `${safePrefix}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.${safeExt}`;
      const baseUploadsDir = path.resolve(UPLOADS_DIR);
      const filePath = path.resolve(baseUploadsDir, filename);
      if (!filePath.startsWith(baseUploadsDir + path.sep)) {
        res.status(400).json({ ok: false, error: 'Jalur penyimpanan file tidak valid.' });
        return;
      }
      fs.writeFileSync(filePath, Buffer.from(base64Data, 'base64'));
      res.json({ ok: true, url: `/uploads/${filename}` });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Upload gagal' });
    }
  });

  // API: Merge data package from mobile / backup JSON
  app.post('/api/import-merge', (req, res) => {
    try {
      const incoming = req.body || {};
      const db = readDb();

      const mergeById = (target: any[], source: any[]) => {
        for (const item of source) {
          if (!item || !item.id) continue;
          const idx = target.findIndex((x) => x.id === item.id);
          if (idx >= 0) target[idx] = { ...target[idx], ...item };
          else target.push(item);
        }
      };

      if (Array.isArray(incoming.vendors)) mergeById(db.vendors as any[], incoming.vendors);
      if (Array.isArray(incoming.units)) mergeById(db.units as any[], incoming.units);
      if (Array.isArray(incoming.batches)) mergeById(db.batches as any[], incoming.batches);

      writeDb(db);
      res.json({ ok: true, db });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal menggabungkan data' });
    }
  });

  // API: Google Sheets Proxy — Pull rows via Apps Script doGet(e)
  app.get('/api/sheets/pull', async (req, res) => {
    const webhookUrl = resolveWebhookUrl(req.query.webhookUrl);
    if (!webhookUrl) {
      res.status(400).json({
        status: 'error',
        message: 'URL Webhook Google Apps Script tidak valid atau belum diatur (harus https://script.google.com/...).',
      });
      return;
    }

    try {
      const response = await fetch(webhookUrl, {
        method: 'GET',
        redirect: 'follow',
        headers: { Accept: 'application/json' },
      });
      const text = await response.text();
      let json: any;
      try {
        json = JSON.parse(text);
      } catch {
        res.status(502).json({
          status: 'error',
          message:
            'Respon Google Apps Script bukan JSON valid. Pastikan Web App di-deploy dengan akses "Anyone" (Siapa saja).',
          rawSnippet: text.slice(0, 300),
        });
        return;
      }

      if (!response.ok || json?.status === 'error') {
        res.status(502).json({
          status: 'error',
          message: json?.message || `Google Apps Script mengembalikan status HTTP ${response.status}`,
        });
        return;
      }

      res.json(json);
    } catch (err) {
      res.status(502).json({
        status: 'error',
        message: `Gagal terhubung ke Google Sheets: ${err instanceof Error ? err.message : 'Network error'}`,
      });
    }
  });

  // API: Google Sheets & Drive Proxy — Upload photo via Apps Script doPost(e)
  app.post('/api/sheets/upload-photo', async (req, res) => {
    const { webhookUrl: providedUrl, ...payload } = req.body || {};
    const webhookUrl = resolveWebhookUrl(providedUrl);
    if (!webhookUrl) {
      res.status(400).json({
        status: 'error',
        message: 'URL Webhook Google Apps Script tidak valid atau belum diatur.',
      });
      return;
    }

    if (!payload.unitId || !payload.slotKey || !payload.dataUrl) {
      res.status(400).json({
        status: 'error',
        message: 'Parameter wajib (unitId, slotKey, dataUrl) tidak lengkap.',
      });
      return;
    }

    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'upload_photo',
          targetFolderId: payload.targetFolderId,
          unitId: payload.unitId,
          slotKey: payload.slotKey,
          dataUrl: payload.dataUrl,
          recipientName: payload.recipientName || '',
          desa: payload.desa || '',
          kecamatan: payload.kecamatan || '',
          progressPercent: payload.progressPercent ?? 0,
        }),
      });

      const text = await response.text();
      let json: any;
      try {
        json = JSON.parse(text);
      } catch {
        res.status(502).json({
          status: 'error',
          message: 'Respon upload foto dari Google Apps Script tidak valid JSON.',
          rawSnippet: text.slice(0, 300),
        });
        return;
      }

      res.status(json?.status === 'success' ? 200 : 502).json(json);
    } catch (err) {
      res.status(502).json({
        status: 'error',
        message: `Gagal mengirim foto ke Google Drive/Spreadsheet: ${err instanceof Error ? err.message : 'Network error'}`,
      });
    }
  });

  // API: Google Sheets Proxy — Sync unit metadata via Apps Script doPost(e)
  app.post('/api/sheets/sync-unit', async (req, res) => {
    const { webhookUrl: providedUrl, ...payload } = req.body || {};
    const webhookUrl = resolveWebhookUrl(providedUrl);
    if (!webhookUrl) {
      res.status(400).json({
        status: 'error',
        message: 'URL Webhook Google Apps Script tidak valid atau belum diatur.',
      });
      return;
    }

    if (!payload.unitId) {
      res.status(400).json({ status: 'error', message: 'unitId wajib diisi.' });
      return;
    }

    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'sync_unit',
          unitId: payload.unitId,
          progressPercent: payload.progressPercent,
          statusTagihan: payload.statusTagihan,
          perubahanDenah: payload.perubahanDenah,
          keteranganDenah: payload.keteranganDenah,
        }),
      });

      const text = await response.text();
      let json: any;
      try {
        json = JSON.parse(text);
      } catch {
        res.status(502).json({
          status: 'error',
          message: 'Respon sync_unit dari Google Apps Script tidak valid JSON.',
          rawSnippet: text.slice(0, 300),
        });
        return;
      }

      res.status(json?.status === 'success' ? 200 : 502).json(json);
    } catch (err) {
      res.status(502).json({
        status: 'error',
        message: `Gagal sinkronisasi unit ke Google Sheets: ${err instanceof Error ? err.message : 'Network error'}`,
      });
    }
  });

  // API: Cyber Security Audit — Inspect server posture & database hygiene
  app.get('/api/security/audit', (_req, res) => {
    try {
      const db = readDb();
      const uploadCount = fs.existsSync(UPLOADS_DIR) ? fs.readdirSync(UPLOADS_DIR).length : 0;
      const report = buildSecurityAuditReport({
        units: Array.isArray(db.units) ? db.units : [],
        vendors: Array.isArray(db.vendors) ? db.vendors : [],
        batches: Array.isArray(db.batches) ? db.batches : [],
        webhookUrl: db.settings?.webhookUrl,
        activeHeaders: ACTIVE_SECURITY_HEADERS,
        rateLimitRule: '120 permintaan / menit per IP pada seluruh rute /api/*',
        uploadCount,
      });
      res.json(report);
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal menjalankan audit keamanan server',
      });
    }
  });

  // API: Local Smart Security Analysis (Zero External API Key Needed)
  app.post('/api/security/ai-analyze', (req, res) => {
    try {
      const { focusPrompt, clientTelemetry } = req.body || {};
      const focus =
        typeof focusPrompt === 'string' && focusPrompt.trim()
          ? focusPrompt.trim().slice(0, 600)
          : '';
      const db = readDb();
      const result = runLocalSecurityAnalysis({
        focusPrompt: focus,
        units: Array.isArray(db.units) ? db.units : [],
        vendors: Array.isArray(db.vendors) ? db.vendors : [],
        batches: Array.isArray(db.batches) ? db.batches : [],
        webhookUrl: db.settings?.webhookUrl,
        clientTelemetry: clientTelemetry || {},
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal menjalankan analisis keamanan sistem',
      });
    }
  });

  // Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SIM-HUNTARA BNPB NTT running at http://localhost:${PORT}`);
  });
}

startServer();
