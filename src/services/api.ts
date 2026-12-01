import seedDatabase from '../data/seedDatabase.json';
import { DatabaseState, GoogleSheetRow } from '../types/huntara';
import { buildSecurityAuditReport, runLocalSecurityAnalysis } from '../utils/securityAnalyzer';

const LOCAL_DB_STORAGE_KEY = 'sim_huntara_db_v1';

export interface SheetPullResponse {
  status: 'success' | 'error';
  total?: number;
  spreadsheetUrl?: string;
  spreadsheetName?: string;
  data?: GoogleSheetRow[];
  message?: string;
}

export interface SheetPhotoUploadResponse {
  status: 'success' | 'error';
  message?: string;
  fileUrl?: string;
  directThumbnailUrl?: string;
  folderUrl?: string;
  spreadsheetUrl?: string;
  unitId?: string;
  slotKey?: string;
}

export interface SheetSyncUnitResponse {
  status: 'success' | 'error';
  message?: string;
}

function getBundledSeed(): DatabaseState {
  return JSON.parse(JSON.stringify(seedDatabase)) as DatabaseState;
}

function readLocalDb(): DatabaseState {
  const seed = getBundledSeed();
  try {
    const raw = localStorage.getItem(LOCAL_DB_STORAGE_KEY);
    if (!raw) return seed;
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    return {
      settings: { ...seed.settings, ...(parsed.settings || {}) },
      vendors: Array.isArray(parsed.vendors) && parsed.vendors.length > 0 ? parsed.vendors : seed.vendors,
      units: Array.isArray(parsed.units) && parsed.units.length > 0 ? parsed.units : seed.units,
      batches: Array.isArray(parsed.batches) ? parsed.batches : seed.batches,
      users: Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : seed.users,
    };
  } catch {
    return seed;
  }
}

function writeLocalDb(partial: Partial<DatabaseState>): DatabaseState {
  const current = readLocalDb();
  const next: DatabaseState = {
    settings: partial.settings ? { ...current.settings, ...partial.settings } : current.settings,
    vendors: Array.isArray(partial.vendors) ? partial.vendors : current.vendors,
    units: Array.isArray(partial.units) ? partial.units : current.units,
    batches: Array.isArray(partial.batches) ? partial.batches : current.batches,
    users: Array.isArray(partial.users) ? partial.users : current.users,
  };
  try {
    localStorage.setItem(LOCAL_DB_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota exceeded
  }
  return next;
}

async function tryJsonFetch<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(url, init);
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return null;
    }
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json?.message || json?.error || `HTTP ${res.status}`);
    }
    return json as T;
  } catch (err) {
    if (err instanceof SyntaxError) {
      return null;
    }
    throw err;
  }
}

export const api = {
  async loadState(): Promise<DatabaseState> {
    try {
      const serverDb = await tryJsonFetch<DatabaseState>('/api/state');
      if (serverDb && Array.isArray(serverDb.units)) {
        writeLocalDb(serverDb);
        return serverDb;
      }
    } catch {
      // Static host fallback
    }
    return readLocalDb();
  },

  async saveState(payload: Partial<DatabaseState>): Promise<{ ok: boolean; savedAt?: string }> {
    writeLocalDb(payload);
    try {
      const serverRes = await tryJsonFetch<{ ok: boolean; savedAt?: string }>('/api/save-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (serverRes) return serverRes;
    } catch {
      // Static host fallback
    }
    return { ok: true, savedAt: new Date().toISOString() };
  },

  async uploadImage(dataUrl: string, prefix = 'img'): Promise<{ ok: boolean; url: string }> {
    try {
      const serverRes = await tryJsonFetch<{ ok: boolean; url: string }>('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl, prefix }),
      });
      if (serverRes?.url) return serverRes;
    } catch {
      // Static host fallback
    }
    return { ok: true, url: dataUrl };
  },

  async pullGoogleSheets(webhookUrl?: string): Promise<SheetPullResponse> {
    const qs = webhookUrl ? `?webhookUrl=${encodeURIComponent(webhookUrl)}` : '';
    try {
      const proxyRes = await tryJsonFetch<SheetPullResponse>(`/api/sheets/pull${qs}`);
      if (proxyRes) {
        if (proxyRes.status === 'error') throw new Error(proxyRes.message || 'Apps Script error');
        return proxyRes;
      }
    } catch (err) {
      if (!webhookUrl) throw err;
    }

    if (!webhookUrl) {
      throw new Error('URL Webhook Google Apps Script belum diatur.');
    }

    const directRes = await fetch(webhookUrl, { method: 'GET' });
    const text = await directRes.text();
    let json: SheetPullResponse;
    try {
      json = JSON.parse(text) as SheetPullResponse;
    } catch {
      throw new Error(
        'Respon Google Apps Script bukan JSON valid. Pastikan Web App di-deploy dengan akses "Anyone".'
      );
    }
    if (json.status === 'error') {
      throw new Error(json.message || 'Gagal menarik data dari Google Spreadsheet');
    }
    return json;
  },

  async uploadPhotoToGoogleSheet(payload: {
    webhookUrl?: string;
    targetFolderId?: string;
    unitId: string;
    slotKey: string;
    dataUrl: string;
    recipientName: string;
    desa: string;
    kecamatan: string;
    progressPercent: number;
  }): Promise<SheetPhotoUploadResponse> {
    try {
      const proxyRes = await tryJsonFetch<SheetPhotoUploadResponse>('/api/sheets/upload-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (proxyRes) {
        if (proxyRes.status === 'error') throw new Error(proxyRes.message || 'Gagal upload foto');
        return proxyRes;
      }
    } catch (err) {
      if (!payload.webhookUrl) throw err;
    }

    if (!payload.webhookUrl) {
      throw new Error('URL Webhook Google Apps Script belum diatur.');
    }

    const bodyStr = JSON.stringify({
      action: 'upload_photo',
      targetFolderId: payload.targetFolderId,
      unitId: payload.unitId,
      slotKey: payload.slotKey,
      dataUrl: payload.dataUrl,
      recipientName: payload.recipientName,
      desa: payload.desa,
      kecamatan: payload.kecamatan,
      progressPercent: payload.progressPercent,
    });

    try {
      const directRes = await fetch(payload.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: bodyStr,
      });
      const json = (await directRes.json()) as SheetPhotoUploadResponse;
      if (json.status === 'error') throw new Error(json.message || 'Gagal upload foto');
      return json;
    } catch {
      await fetch(payload.webhookUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: bodyStr,
      });
      return {
        status: 'success',
        message: 'Foto terkirim ke Google Apps Script.',
      };
    }
  },

  async syncUnitToGoogleSheet(payload: {
    webhookUrl?: string;
    unitId: string;
    progressPercent: number;
    statusTagihan: string;
    perubahanDenah?: boolean;
    keteranganDenah?: string;
  }): Promise<SheetSyncUnitResponse> {
    try {
      const proxyRes = await tryJsonFetch<SheetSyncUnitResponse>('/api/sheets/sync-unit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (proxyRes) {
        if (proxyRes.status === 'error') throw new Error(proxyRes.message || 'Gagal sinkronisasi unit');
        return proxyRes;
      }
    } catch (err) {
      if (!payload.webhookUrl) throw err;
    }

    if (!payload.webhookUrl) {
      throw new Error('URL Webhook Google Apps Script belum diatur.');
    }

    const bodyStr = JSON.stringify({
      action: 'sync_unit',
      unitId: payload.unitId,
      progressPercent: payload.progressPercent,
      statusTagihan: payload.statusTagihan,
      perubahanDenah: payload.perubahanDenah,
      keteranganDenah: payload.keteranganDenah,
    });

    try {
      const directRes = await fetch(payload.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: bodyStr,
      });
      const json = (await directRes.json()) as SheetSyncUnitResponse;
      if (json.status === 'error') throw new Error(json.message || 'Gagal sinkronisasi unit');
      return json;
    } catch {
      await fetch(payload.webhookUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: bodyStr,
      });
      return { status: 'success', message: 'Unit terkirim ke Google Apps Script.' };
    }
  },

  async runSecurityAudit() {
    try {
      const res = await tryJsonFetch<import('../types/huntara').ServerAuditReport>('/api/security/audit');
      if (res) return res;
    } catch {
      // Static host fallback
    }
    const localDb = readLocalDb();
    return buildSecurityAuditReport({
      units: localDb.units,
      vendors: localDb.vendors,
      batches: localDb.batches,
      webhookUrl: localDb.settings.webhookUrl,
    });
  },

  async analyzeSecurityWithAi(payload: {
    focusPrompt: string;
    clientTelemetry: import('../types/huntara').SecurityConfig & { blockedAttempts: number };
  }) {
    try {
      const res = await tryJsonFetch<import('../types/huntara').AiSecurityAnalysisResult>(
        '/api/security/ai-analyze',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      if (res) return res;
    } catch {
      // Static host fallback
    }
    const localDb = readLocalDb();
    return runLocalSecurityAnalysis({
      focusPrompt: payload.focusPrompt,
      units: localDb.units,
      vendors: localDb.vendors,
      batches: localDb.batches,
      webhookUrl: localDb.settings.webhookUrl,
      clientTelemetry: payload.clientTelemetry,
    });
  },
};
