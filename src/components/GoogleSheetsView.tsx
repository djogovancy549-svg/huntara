import React, { useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Copy,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  FolderOpen,
  LogOut,
  RefreshCw,
  Save,
  Search,
} from 'lucide-react';
import { GoogleSheetRow, Unit } from '../types/huntara';
import {
  DEFAULT_DRIVE_FOLDER_ID,
  extractDriveFolderId,
  extractSpreadsheetId,
  GOOGLE_APPS_SCRIPT_CODE,
} from '../utils/formatters';
import { DriveFolderInspection } from '../services/googleWorkspace';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GoogleSheetsViewProps {
  webhookUrl: string;
  targetDriveFolderId: string;
  spreadsheetId: string;
  spreadsheetName: string;
  googleUserEmail: string | null;
  hasGoogleToken: boolean;
  folderInspection: DriveFolderInspection | null;
  sheetRows: GoogleSheetRow[];
  units: Unit[];
  lastSheetSync: string | null;
  isPulling: boolean;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onSaveWorkspaceConfig: (cfg: {
    targetDriveFolderId: string;
    spreadsheetId: string;
    spreadsheetName: string;
    webhookUrl: string;
  }) => Promise<void>;
  onInspectDriveFolder: (folderId?: string) => Promise<void>;
  onCreateSpreadsheetInFolder: () => Promise<void>;
  onPullFromSheets: () => Promise<void>;
  onPushUnitsToSheets: (targetUnits: Unit[]) => Promise<void>;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const GoogleSheetsView: React.FC<GoogleSheetsViewProps> = ({
  webhookUrl,
  targetDriveFolderId,
  spreadsheetId,
  spreadsheetName,
  googleUserEmail,
  hasGoogleToken,
  folderInspection,
  sheetRows,
  units,
  lastSheetSync,
  isPulling,
  onGoogleSignIn,
  onGoogleSignOut,
  onSaveWorkspaceConfig,
  onInspectDriveFolder,
  onCreateSpreadsheetInFolder,
  onPullFromSheets,
  onPushUnitsToSheets,
  onNotify,
}) => {
  const [folderInput, setFolderInput] = useState(
    `https://drive.google.com/drive/folders/${targetDriveFolderId || DEFAULT_DRIVE_FOLDER_ID}`
  );
  const [sheetInput, setSheetInput] = useState(spreadsheetId || '');
  const [urlInput, setUrlInput] = useState(webhookUrl);
  const [search, setSearch] = useState('');
  const [activeSubTab, setActiveSubTab] = useState<'workspace' | 'explorer' | 'script'>('workspace');
  const [isPushingAll, setIsPushingAll] = useState(false);
  const [isInspecting, setIsInspecting] = useState(false);
  const [confirmPushOpen, setConfirmPushOpen] = useState(false);
  const [confirmCreateOpen, setConfirmCreateOpen] = useState(false);

  const normalizedFolderId = extractDriveFolderId(folderInput) || DEFAULT_DRIVE_FOLDER_ID;
  const normalizedSheetId = extractSpreadsheetId(sheetInput);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedFromList = folderInspection?.allSpreadsheets.find((s) => s.id === normalizedSheetId);
    await onSaveWorkspaceConfig({
      targetDriveFolderId: normalizedFolderId,
      spreadsheetId: normalizedSheetId,
      spreadsheetName: selectedFromList?.name || spreadsheetName || 'DATABASE_SIM_HUNTARA_NTT',
      webhookUrl: urlInput.trim(),
    });
  };

  const handleInspect = async () => {
    setIsInspecting(true);
    try {
      await onSaveWorkspaceConfig({
        targetDriveFolderId: normalizedFolderId,
        spreadsheetId: normalizedSheetId,
        spreadsheetName: spreadsheetName || 'DATABASE_SIM_HUNTARA_NTT',
        webhookUrl: urlInput.trim(),
      });
      await onInspectDriveFolder(normalizedFolderId);
    } finally {
      setIsInspecting(false);
    }
  };

  const handleConfirmCreateSheet = async () => {
    setConfirmCreateOpen(false);
    await onCreateSpreadsheetInFolder();
  };

  const handleConfirmPushAll = async () => {
    setConfirmPushOpen(false);
    const activeUnits = units.filter((u) => !u.batal);
    if (activeUnits.length === 0) return;
    setIsPushingAll(true);
    try {
      await onPushUnitsToSheets(activeUnits);
    } finally {
      setIsPushingAll(false);
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
      onNotify('Kode Google Apps Script berhasil disalin ke clipboard.', 'success');
    } catch {
      onNotify('Gagal menyalin otomatis. Silakan blok & salin manual.', 'error');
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
      {/* Header & Google Workspace Sign-In Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-700 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Koneksi Google Drive &amp; Google Spreadsheet
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Folder target:{' '}
                <a
                  href={`https://drive.google.com/drive/folders/${normalizedFolderId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-emerald-700 hover:underline"
                >
                  {normalizedFolderId}
                </a>{' '}
                · Link foto &amp; folder Drive otomatis tercatat ke dalam Google Sheet.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {hasGoogleToken && googleUserEmail ? (
              <div className="flex items-center gap-3 px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-lg">
                <div className="text-xs">
                  <div className="font-semibold text-emerald-900">Terhubung: {googleUserEmail}</div>
                  <div className="text-[11px] text-emerald-700">Akses Google Drive &amp; Sheets aktif</div>
                </div>
                <button
                  type="button"
                  onClick={onGoogleSignOut}
                  className="p-1.5 text-emerald-800 hover:bg-emerald-100 rounded-md cursor-pointer"
                  title="Keluar akun Google"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <GoogleSignInButton onClick={onGoogleSignIn} label="Sign in with Google" />
            )}
          </div>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveSubTab('workspace')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'workspace'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Folder Drive &amp; Sheet Target
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('explorer')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'explorer'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Pratinjau Baris Sheet ({sheetRows.length})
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
            Webhook Apps Script (Alternatif HP)
          </button>
        </div>
      </div>

      {activeSubTab === 'workspace' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Config Form */}
          <form
            onSubmit={handleSaveConfig}
            className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
          >
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Link / ID Folder Google Drive Tujuan (Foto &amp; Subfolder Desa)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    required
                    value={folderInput}
                    onChange={(e) => setFolderInput(e.target.value)}
                    placeholder="https://drive.google.com/drive/folders/18xvP9x6zhZZCZjjbmQNgyA5N4ZXIC9vj"
                    className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg"
                  />
                  <a
                    href={`https://drive.google.com/drive/folders/${normalizedFolderId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Buka Folder</span>
                  </a>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Link / ID Google Spreadsheet Target (DATABASE_SIM_HUNTARA_NTT)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={sheetInput}
                    onChange={(e) => setSheetInput(e.target.value)}
                    placeholder="Tempel link Google Sheets atau pilih dari daftar di kanan..."
                    className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg"
                  />
                  {normalizedSheetId && (
                    <a
                      href={`https://docs.google.com/spreadsheets/d/${normalizedSheetId}/edit`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Buka Sheet</span>
                    </a>
                  )}
                </div>
                {spreadsheetName && normalizedSheetId && (
                  <p className="text-[11px] text-emerald-700 mt-1">
                    Terpilih: <strong>{spreadsheetName}</strong> ({normalizedSheetId})
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  URL Webhook Google Apps Script (Cadangan Tanpa Login Google)
                </label>
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan Konfigurasi</span>
              </button>

              {hasGoogleToken && (
                <>
                  <button
                    type="button"
                    onClick={handleInspect}
                    disabled={isInspecting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isInspecting ? 'animate-spin' : ''}`} />
                    <span>{isInspecting ? 'Memeriksa Folder...' : 'Periksa Isi Folder & Cari Sheet'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmCreateOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-orange-800 bg-orange-50 border border-orange-200 rounded-lg hover:bg-orange-100 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>Buat Sheet Baru di Folder Ini</span>
                  </button>
                </>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500">
                Sinkron terakhir: <strong>{lastSheetSync || 'Belum ditarik'}</strong>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onPullFromSheets}
                  disabled={isPulling}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer disabled:opacity-60"
                >
                  <CloudDownload className="w-4 h-4" />
                  <span>{isPulling ? 'Menarik Data...' : 'Tarik Foto & Data dari Sheet'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmPushOpen(true)}
                  disabled={isPushingAll}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer disabled:opacity-60"
                >
                  <CloudUpload className="w-4 h-4" />
                  <span>{isPushingAll ? 'Mengirim ke Sheet...' : 'Tulis Semua Unit & Link ke Sheet'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Right Panel: Folder Contents & Detected Spreadsheets */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-orange-600" />
                <span>Isi Folder &amp; Daftar Sheet</span>
              </h3>
            </div>

            {!hasGoogleToken ? (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3 text-xs text-slate-600">
                <p>
                  Masuk dengan Google untuk memeriksa isi folder Drive{' '}
                  <span className="font-mono">{normalizedFolderId}</span>, mengunggah foto langsung ke folder
                  tersebut, dan menulis tautan foto ke Google Sheets Anda.
                </p>
                <GoogleSignInButton onClick={onGoogleSignIn} label="Sign in with Google" />
              </div>
            ) : !folderInspection ? (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3 text-xs text-slate-600">
                <p>Klik tombol di bawah untuk memuat folder &amp; daftar Google Spreadsheet Anda.</p>
                <button
                  type="button"
                  onClick={handleInspect}
                  disabled={isInspecting}
                  className="w-full py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  {isInspecting ? 'Memuat...' : 'Muat Folder & Daftar Sheet'}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs">
                  <div className="font-bold text-emerald-900">{folderInspection.folder.name}</div>
                  <div className="text-emerald-700 font-mono text-[11px] mt-0.5">
                    {folderInspection.children.length} item di dalam folder target
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-2">
                    Pilih Google Spreadsheet untuk dihubungkan:
                  </div>
                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {folderInspection.allSpreadsheets.length === 0 ? (
                      <div className="p-3 text-xs text-slate-500">
                        Belum ada Google Spreadsheet ditemukan. Klik &ldquo;Buat Sheet Baru di Folder Ini&rdquo;.
                      </div>
                    ) : (
                      folderInspection.allSpreadsheets.map((s) => {
                        const isSelected = s.id === normalizedSheetId;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={async () => {
                              setSheetInput(s.id);
                              await onSaveWorkspaceConfig({
                                targetDriveFolderId: normalizedFolderId,
                                spreadsheetId: s.id,
                                spreadsheetName: s.name,
                                webhookUrl: urlInput.trim(),
                              });
                            }}
                            className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-slate-50 cursor-pointer ${
                              isSelected ? 'bg-emerald-50 font-semibold text-emerald-900' : 'text-slate-700'
                            }`}
                          >
                            <span className="truncate">{s.name}</span>
                            {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeSubTab === 'explorer' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Pratinjau Baris Google Spreadsheet</h3>
              <p className="text-xs text-slate-500">
                Data langsung dari Google Spreadsheet — foto &amp; link Drive tersinkron berdasarkan ID_UNIT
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
                      <strong>Tarik Foto &amp; Data dari Sheet</strong> di tab Folder Drive &amp; Sheet Target.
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
      )}

      {activeSubTab === 'script' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Kode Google Apps Script (Sudah Mengarah ke Folder 18xvP9x6zhZZCZjjbmQNgyA5N4ZXIC9vj)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Digunakan jika petugas lapangan mengirim foto dari HP tanpa login akun Google.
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
          <pre className="p-4 bg-slate-900 text-slate-100 rounded-xl text-[11px] font-mono overflow-x-auto max-h-96 leading-relaxed">
            {GOOGLE_APPS_SCRIPT_CODE}
          </pre>
        </div>
      )}

      {/* Confirmation Dialog: Create Spreadsheet inside Drive Folder */}
      {confirmCreateOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => setConfirmCreateOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              Buat Spreadsheet Baru di Google Drive?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Aplikasi akan membuat file Google Spreadsheet baru bernama{' '}
              <strong>DATABASE_SIM_HUNTARA_NTT</strong> di dalam folder Drive{' '}
              <span className="font-mono">{normalizedFolderId}</span> dan mengisi{' '}
              <strong>{units.length} baris data penerima BNBA</strong>.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmCreateOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmCreateSheet}
                className="px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer"
              >
                Ya, Buat Spreadsheet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog: Overwrite/Update Rows in Google Sheet */}
      {confirmPushOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => setConfirmPushOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              Konfirmasi Perbarui Data Google Sheet
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Tindakan ini akan memperbarui{' '}
              <strong>{units.filter((u) => !u.batal).length} baris unit BNBA</strong> (progres %, status
              tagihan, denah, tautan foto, dan tautan folder Drive) ke Google Spreadsheet{' '}
              <strong>{spreadsheetName || normalizedSheetId || 'Webhook Sheet'}</strong>.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmPushOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmPushAll}
                className="px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer"
              >
                Ya, Perbarui Sheet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
