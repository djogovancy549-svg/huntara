import React, { useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Save,
  Search,
} from 'lucide-react';
import { GoogleSheetRow, Unit } from '../types/huntara';
import {
  DEFAULT_DRIVE_FOLDER_ID,
  extractDriveFolderId,
  GOOGLE_APPS_SCRIPT_CODE,
} from '../utils/formatters';

interface GoogleSheetsViewProps {
  webhookUrl: string;
  targetDriveFolderId: string;
  spreadsheetUrl?: string;
  sheetRows: GoogleSheetRow[];
  units: Unit[];
  lastSheetSync: string | null;
  isPulling: boolean;
  onSaveConfig: (cfg: { webhookUrl: string; targetDriveFolderId: string; spreadsheetUrl?: string }) => Promise<void>;
  onPullFromSheets: () => Promise<void>;
  onPushUnitsToSheets: (targetUnits: Unit[]) => Promise<void>;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const GoogleSheetsView: React.FC<GoogleSheetsViewProps> = ({
  webhookUrl,
  targetDriveFolderId,
  spreadsheetUrl,
  sheetRows,
  units,
  lastSheetSync,
  isPulling,
  onSaveConfig,
  onPullFromSheets,
  onPushUnitsToSheets,
  onNotify,
}) => {
  const [folderInput, setFolderInput] = useState(
    `https://drive.google.com/drive/folders/${targetDriveFolderId || DEFAULT_DRIVE_FOLDER_ID}`
  );
  const [urlInput, setUrlInput] = useState(webhookUrl);
  const [sheetLinkInput, setSheetLinkInput] = useState(spreadsheetUrl || '');
  const [search, setSearch] = useState('');
  const [activeSubTab, setActiveSubTab] = useState<'explorer' | 'script'>('explorer');
  const [isPushingAll, setIsPushingAll] = useState(false);

  const normalizedFolderId = extractDriveFolderId(folderInput) || DEFAULT_DRIVE_FOLDER_ID;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveConfig({
      webhookUrl: urlInput.trim(),
      targetDriveFolderId: normalizedFolderId,
      spreadsheetUrl: sheetLinkInput.trim(),
    });
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
      onNotify('Kode Google Apps Script lengkap berhasil disalin ke clipboard.', 'success');
    } catch {
      onNotify('Gagal menyalin otomatis. Silakan blok & salin manual.', 'error');
    }
  };

  const handlePushAll = async () => {
    const activeUnits = units.filter((u) => !u.batal);
    if (activeUnits.length === 0) return;
    setIsPushingAll(true);
    try {
      await onPushUnitsToSheets(activeUnits);
    } finally {
      setIsPushingAll(false);
    }
  };

  const filteredRows = sheetRows.filter((r) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      String(r.ID_UNIT || '').toLowerCase().includes(q) ||
      String(r.NAMA_PENERIMA || '').toLowerCase().includes(q) ||
      String(r.DESA || '').toLowerCase().includes(q) ||
      String(r.KECAMATAN || '').toLowerCase().includes(q)
    );
  });

  const countRowPhotos = (r: GoogleSheetRow) => {
    const keys = [
      'FOTO_0_DEPAN',
      'FOTO_0_SAMPING',
      'FOTO_0_DALAM',
      'FOTO_0_MCK',
      'FOTO_50_DEPAN',
      'FOTO_50_SAMPING',
      'FOTO_50_DALAM',
      'FOTO_50_MCK',
      'FOTO_100_DEPAN',
      'FOTO_100_SAMPING',
      'FOTO_100_DALAM',
      'FOTO_100_MCK',
    ];
    return keys.filter((k) => {
      const v = r[k];
      return typeof v === 'string' && v.trim() !== '' && v !== 'Lihat Foto';
    }).length;
  };

  return (
    <div className="space-y-6">
      {/* Configuration Card (Zero Firebase / Zero Google Console) */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-700 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Koneksi Google Drive &amp; Spreadsheet (Apps Script)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Langsung terhubung tanpa Firebase dan tanpa Google Cloud Console — cukup pasang URL Web App
                Apps Script di Spreadsheet Anda.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setActiveSubTab('explorer')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeSubTab === 'explorer'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Live Data Spreadsheet ({sheetRows.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('script')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeSubTab === 'script'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Kode Apps Script Lengkap
            </button>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4 pt-2 border-t border-slate-100">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Folder Google Drive Tujuan Foto
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={folderInput}
                  onChange={(e) => setFolderInput(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg"
                />
                <a
                  href={`https://drive.google.com/drive/folders/${normalizedFolderId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Buka Drive</span>
                </a>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Link Google Spreadsheet (Opsional untuk pintasan buka)
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={sheetLinkInput}
                  onChange={(e) => setSheetLinkInput(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg"
                />
                {(sheetLinkInput || spreadsheetUrl) && (
                  <a
                    href={sheetLinkInput || spreadsheetUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Buka Sheet</span>
                  </a>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              URL Web App Google Apps Script (Exec Endpoint)
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="url"
                required
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="flex-1 px-3.5 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan Pengaturan</span>
              </button>
            </div>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="text-xs text-slate-500">
            Sinkron terakhir: <strong>{lastSheetSync || 'Belum ditarik'}</strong> · Baris Sheet terbaca:{' '}
            <strong className="font-mono tabular-nums">{sheetRows.length}</strong>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onPullFromSheets}
              disabled={isPulling}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <CloudDownload className="w-4 h-4" />
              <span>{isPulling ? 'Menarik Data...' : 'Tarik & Sinkronkan dari Google Sheet'}</span>
            </button>
            <button
              type="button"
              onClick={handlePushAll}
              disabled={isPushingAll}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <CloudUpload className="w-4 h-4" />
              <span>{isPushingAll ? 'Mengirim ke Sheet...' : 'Dorong Progres Lokal ke Sheet'}</span>
            </button>
          </div>
        </div>
      </div>

      {activeSubTab === 'explorer' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Pratinjau Baris Spreadsheet (doGet)</h3>
              <p className="text-xs text-slate-500">
                Data langsung dari Google Spreadsheet Anda — foto &amp; link Drive tersinkron berdasarkan ID_UNIT
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari di Spreadsheet..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">ID_UNIT</th>
                  <th className="py-2.5 px-3">BNBA</th>
                  <th className="py-2.5 px-3">NAMA_PENERIMA</th>
                  <th className="py-2.5 px-3">DESA / KEC</th>
                  <th className="py-2.5 px-3 text-right">PROGRES</th>
                  <th className="py-2.5 px-3">STATUS_TAGIHAN</th>
                  <th className="py-2.5 px-3 text-right">FOTO</th>
                  <th className="py-2.5 px-4 text-right">DRIVE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {sheetRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500">
                      Belum ada data ditarik dari Google Spreadsheet. Klik{' '}
                      <strong>Tarik &amp; Sinkronkan dari Google Sheet</strong> di atas untuk memuat data live.
                    </td>
                  </tr>
                ) : filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500">
                      Tidak ada baris Spreadsheet yang cocok dengan kata kunci &ldquo;{search}&rdquo;.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row, i) => {
                    const photoCount = countRowPhotos(row);
                    const matchedLocal = units.find((u) => u.id === row.ID_UNIT);
                    return (
                      <tr key={`${row.ID_UNIT || i}`} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono text-slate-800">
                          <div className="flex items-center gap-1.5">
                            <span>{String(row.ID_UNIT || '-')}</span>
                            {matchedLocal && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">{String(row.NO_BNBA || '-')}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">
                          {String(row.NAMA_PENERIMA || '-')}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {String(row.DESA || '-')} · {String(row.KECAMATAN || '-')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                          {String(row.PROGRES_PERSEN ?? '0%')}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{String(row.STATUS_TAGIHAN || '-')}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{photoCount}/12</td>
                        <td className="py-2.5 px-4 text-right">
                          {row.FOLDER_GOOGLE_DRIVE ? (
                            <a
                              href={String(row.FOLDER_GOOGLE_DRIVE)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-700 font-medium hover:underline"
                            >
                              <span>Buka</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Kode Google Apps Script (Sudah Mengarah ke Folder 18xvP9x6zhZZCZjjbmQNgyA5N4ZXIC9vj)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Cukup tempel sekali di Google Spreadsheet &gt; Ekstensi &gt; Apps Script, tanpa perlu Firebase atau
                Google Cloud Console.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyScript}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Salin Kode Script</span>
            </button>
          </div>

          <ol className="list-decimal pl-5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
            <li>
              Buka Google Spreadsheet Anda (impor CSV <span className="font-mono">DATABASE_SIM_HUNTARA_NTT</span> jika
              belum ada).
            </li>
            <li>
              Klik menu <strong>Ekstensi &gt; Apps Script</strong>, hapus kode lama, lalu tempel kode lengkap di bawah.
            </li>
            <li>
              Klik <strong>Terapkan (Deploy) &gt; Penerapan Baru &gt; Aplikasi Web</strong>.
            </li>
            <li>
              Atur <em>Jalankan sebagai</em>: <strong>Saya</strong> dan <em>Yang memiliki akses</em>:{' '}
              <strong>Siapa saja (Anyone)</strong>, lalu salin URL <code>/exec</code> ke kolom di atas.
            </li>
          </ol>

          <pre className="p-4 bg-slate-900 text-slate-100 rounded-xl text-[11px] font-mono overflow-x-auto max-h-96 leading-relaxed">
            {GOOGLE_APPS_SCRIPT_CODE}
          </pre>
        </div>
      )}
    </div>
  );
};
