import { DatabaseState, GoogleSheetRow } from '../types/huntara';

export interface SheetPullResponse {
  status: 'success' | 'error';
  total?: number;
  data?: GoogleSheetRow[];
  message?: string;
}

export interface SheetPhotoUploadResponse {
  status: 'success' | 'error';
  message?: string;
  fileUrl?: string;
  directThumbnailUrl?: string;
  folderUrl?: string;
  unitId?: string;
  slotKey?: string;
}

export interface SheetSyncUnitResponse {
  status: 'success' | 'error';
  message?: string;
}

export const api = {
  async loadState(): Promise<DatabaseState> {
    const res = await fetch('/api/state');
    if (!res.ok) throw new Error('Gagal memuat database aplikasi');
    return res.json();
  },

  async saveState(payload: Partial<DatabaseState>): Promise<{ ok: boolean; savedAt?: string }> {
    const res = await fetch('/api/save-state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Gagal menyimpan perubahan ke server');
    return res.json();
  },

  async uploadImage(dataUrl: string, prefix = 'img'): Promise<{ ok: boolean; url: string }> {
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl, prefix }),
    });
    if (!res.ok) throw new Error('Gagal mengunggah gambar ke server');
    return res.json();
  },

  async pullGoogleSheets(webhookUrl?: string): Promise<SheetPullResponse> {
    const qs = webhookUrl ? `?webhookUrl=${encodeURIComponent(webhookUrl)}` : '';
    const res = await fetch(`/api/sheets/pull${qs}`);
    const json = await res.json();
    if (!res.ok || json.status === 'error') {
      throw new Error(json.message || 'Gagal menarik data dari Google Spreadsheet');
    }
    return json;
  },

  async uploadPhotoToGoogleSheet(payload: {
    webhookUrl?: string;
    unitId: string;
    slotKey: string;
    dataUrl: string;
    recipientName: string;
    desa: string;
    kecamatan: string;
    progressPercent: number;
  }): Promise<SheetPhotoUploadResponse> {
    const res = await fetch('/api/sheets/upload-photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok || json.status === 'error') {
      throw new Error(json.message || 'Gagal mengirim foto ke Google Drive & Spreadsheet');
    }
    return json;
  },

  async syncUnitToGoogleSheet(payload: {
    webhookUrl?: string;
    unitId: string;
    progressPercent: number;
    statusTagihan: string;
    perubahanDenah?: boolean;
    keteranganDenah?: string;
  }): Promise<SheetSyncUnitResponse> {
    const res = await fetch('/api/sheets/sync-unit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok || json.status === 'error') {
      throw new Error(json.message || 'Gagal sinkronisasi unit ke Google Spreadsheet');
    }
    return json;
  },
};
