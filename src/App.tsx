import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Camera,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  Home,
  LayoutDashboard,
  Menu,
  Printer,
  RefreshCw,
  User,
  X,
} from 'lucide-react';
import {
  ActiveTab,
  AppSettings,
  Batch,
  DatabaseState,
  DOC_SLOTS,
  DocSlotKey,
  GoogleSheetRow,
  PrintConfig,
  RabItem,
  Unit,
  UserAccount,
  Vendor,
} from './types/huntara';
import { api } from './services/api';
import {
  DEFAULT_DRIVE_FOLDER_ID,
  getTodayIndonesian,
  normalizeDriveImageUrl,
} from './utils/formatters';
import {
  getCurrentFirebaseUser,
  getGoogleAccessToken,
  googleSignIn,
  googleSignOut,
  initGoogleAuth,
} from './services/googleAuth';
import {
  createHuntaraSpreadsheetInFolder,
  DriveFolderInspection,
  inspectDriveFolder,
  readGoogleSheetDirect,
  syncMultipleUnitsToSheetDirect,
  uploadPhotoToDriveFolder,
  writeUnitPhotoAndLinksToSheet,
} from './services/googleWorkspace';
import { DashboardView } from './components/DashboardView';
import { UnitsView } from './components/UnitsView';
import { GoogleSheetsView } from './components/GoogleSheetsView';
import { BatchesView } from './components/BatchesView';
import { PrintCenterView } from './components/PrintCenterView';
import { VendorsView } from './components/VendorsView';
import { ToolsView } from './components/ToolsView';
import { QuickPhotoModal } from './components/QuickPhotoModal';
import { UnitModal } from './components/UnitModal';
import { AuthModal } from './components/AuthModal';
import { GoogleSignInButton } from './components/GoogleSignInButton';

interface ToastState {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface PendingWorkspaceConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

export default function App() {
  const [db, setDb] = useState<DatabaseState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [selectedVendorId, setSelectedVendorId] = useState<string>('vendor-emka-utama');
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Google Workspace Auth & Drive/Sheets State
  const [googleUserEmail, setGoogleUserEmail] = useState<string | null>(null);
  const [hasGoogleToken, setHasGoogleToken] = useState(false);
  const [folderInspection, setFolderInspection] = useState<DriveFolderInspection | null>(null);
  const [pendingWorkspaceConfirm, setPendingWorkspaceConfirm] =
    useState<PendingWorkspaceConfirm | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Filters passed from Dashboard click -> UnitsView
  const [unitsInitKec, setUnitsInitKec] = useState<string>('ALL');
  const [unitsInitDesa, setUnitsInitDesa] = useState<string>('ALL');

  // Google Sheets state
  const [sheetRows, setSheetRows] = useState<GoogleSheetRow[]>([]);
  const [lastSheetSync, setLastSheetSync] = useState<string | null>(null);
  const [isPullingSheets, setIsPullingSheets] = useState(false);

  // Modals
  const [quickPhotoUnitId, setQuickPhotoUnitId] = useState<string | null>(null);
  const [editingUnit, setEditingUnit] = useState<{ open: boolean; unit: Unit | null }>({
    open: false,
    unit: null,
  });
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const [printConfig, setPrintConfig] = useState<PrintConfig>({
    mode: 'DESA',
    batchId: '',
    vendorId: 'vendor-emka-utama',
    kecamatan: 'ALL',
    desa: 'ALL',
    singleUnitId: '',
    docType: 'DOKUMENTASI',
    taxMode: 'DPP',
    showInvoiceTaxNumbers: true,
    overrideNoInvoice: '',
    overrideTglInvoice: '',
    overrideNoSpp: '',
    overrideTglSpp: '',
    overrideNoSps: '',
    overrideTglSps: '',
    overrideTglCover: '',
  });

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now();
    setToast({ id, message, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 5000);
  }, []);

  useEffect(() => {
    const unsub = initGoogleAuth(
      (user, token) => {
        setGoogleUserEmail(user.email || user.displayName || 'Google User');
        setHasGoogleToken(Boolean(token));
      },
      () => {
        setHasGoogleToken(false);
        const cur = getCurrentFirebaseUser();
        setGoogleUserEmail(cur?.email || null);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await api.loadState();
        if (!mounted) return;
        if (!data.settings.targetDriveFolderId) {
          data.settings.targetDriveFolderId = DEFAULT_DRIVE_FOLDER_ID;
        }
        setDb(data);
        const defaultAdmin = data.users.find((u) => u.role === 'admin') || data.users[0] || null;
        setCurrentUser(defaultAdmin);
        if (data.vendors.length > 0) {
          setSelectedVendorId(data.vendors[0].id);
          setPrintConfig((prev) => ({
            ...prev,
            vendorId: data.vendors[0].id,
            batchId: data.batches[0]?.id || '',
            singleUnitId: data.units[0]?.id || '',
          }));
        }
      } catch (err) {
        if (mounted) setLoadError(err instanceof Error ? err.message : 'Gagal memuat aplikasi');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const persistState = useCallback(
    async (nextDb: DatabaseState, toastMsg?: string) => {
      setDb(nextDb);
      try {
        await api.saveState({
          settings: nextDb.settings,
          vendors: nextDb.vendors,
          units: nextDb.units,
          batches: nextDb.batches,
          users: nextDb.users,
        });
        if (toastMsg) notify(toastMsg, 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Gagal menyimpan ke server', 'error');
      }
    },
    [notify]
  );

  const handleInspectDriveFolder = useCallback(
    async (folderIdOverride?: string, tokenOverride?: string) => {
      if (!db) return;
      const token = tokenOverride || getGoogleAccessToken();
      if (!token) {
        notify('Silakan Sign in with Google terlebih dahulu.', 'info');
        return;
      }
      const targetId = folderIdOverride || db.settings.targetDriveFolderId || DEFAULT_DRIVE_FOLDER_ID;
      try {
        const info = await inspectDriveFolder(targetId, token);
        setFolderInspection(info);

        // Auto-select spreadsheet inside folder or named DATABASE_SIM_HUNTARA_NTT
        if (!db.settings.spreadsheetId) {
          const matchInFolder =
            info.spreadsheetsInFolder.find((s) =>
              s.name.toUpperCase().includes('DATABASE_SIM_HUNTARA')
            ) || info.spreadsheetsInFolder[0];
          const matchAny =
            matchInFolder ||
            info.allSpreadsheets.find((s) => s.name.toUpperCase().includes('DATABASE_SIM_HUNTARA'));

          if (matchAny) {
            await persistState(
              {
                ...db,
                settings: {
                  ...db.settings,
                  targetDriveFolderId: targetId,
                  spreadsheetId: matchAny.id,
                  spreadsheetName: matchAny.name,
                },
              },
              `Spreadsheet "${matchAny.name}" terdeteksi dan terhubung otomatis!`
            );
          } else {
            notify(`Folder "${info.folder.name}" terhubung (${info.children.length} item).`, 'success');
          }
        } else {
          notify(`Folder "${info.folder.name}" berhasil diperiksa.`, 'success');
        }
      } catch (err) {
        notify(
          err instanceof Error ? err.message : 'Gagal mengakses folder Google Drive tersebut.',
          'error'
        );
      }
    },
    [db, notify, persistState]
  );

  const handleGoogleSignIn = useCallback(async () => {
    try {
      const { user, accessToken } = await googleSignIn();
      setGoogleUserEmail(user.email || user.displayName || 'Google User');
      setHasGoogleToken(true);
      notify(`Terhubung ke Google Drive & Sheets sebagai ${user.email}`, 'success');
      await handleInspectDriveFolder(undefined, accessToken);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal masuk dengan akun Google', 'error');
    }
  }, [handleInspectDriveFolder, notify]);

  const handleGoogleSignOut = useCallback(async () => {
    await googleSignOut();
    setHasGoogleToken(false);
    setGoogleUserEmail(null);
    setFolderInspection(null);
    notify('Koneksi akun Google telah diputus.', 'info');
  }, [notify]);

  const scopedUnits = useMemo(() => {
    if (!db) return [];
    if (currentUser?.role === 'vendor' && currentUser.vendorId) {
      return db.units.filter((u) => u.vendorId === currentUser.vendorId);
    }
    if (selectedVendorId === 'ALL') return db.units;
    return db.units.filter((u) => u.vendorId === selectedVendorId);
  }, [db, currentUser, selectedVendorId]);

  const scopedBatches = useMemo(() => {
    if (!db) return [];
    if (currentUser?.role === 'vendor' && currentUser.vendorId) {
      return db.batches.filter((b) => b.vendorId === currentUser.vendorId);
    }
    if (selectedVendorId === 'ALL') return db.batches;
    return db.batches.filter((b) => b.vendorId === selectedVendorId);
  }, [db, currentUser, selectedVendorId]);

  const applySheetRowsToLocalState = useCallback(
    async (rows: GoogleSheetRow[]) => {
      if (!db) return;
      setSheetRows(rows);
      let updatedCount = 0;
      const nextUnits = db.units.map((u) => {
        const matched = rows.find(
          (r) => String(r.ID_UNIT || '').trim().toLowerCase() === u.id.trim().toLowerCase()
        );
        if (!matched) return u;

        let changed = false;
        const nextUnit: Unit = { ...u };

        for (const slot of DOC_SLOTS) {
          const sheetVal = matched[slot.sheetHeader];
          const normalized = normalizeDriveImageUrl(sheetVal);
          if (
            normalized &&
            normalized !== nextUnit[slot.key] &&
            !String(nextUnit[slot.key] || '').startsWith('data:image/')
          ) {
            nextUnit[slot.key] = normalized;
            changed = true;
          }
        }

        if (matched.PROGRES_PERSEN !== undefined && matched.PROGRES_PERSEN !== '') {
          const parsedProg = parseInt(String(matched.PROGRES_PERSEN), 10);
          if (!isNaN(parsedProg) && parsedProg > (nextUnit.progres || 0)) {
            nextUnit.progres = parsedProg;
            changed = true;
          }
        }

        if (matched.FOLDER_GOOGLE_DRIVE && typeof matched.FOLDER_GOOGLE_DRIVE === 'string') {
          const folderUrl = matched.FOLDER_GOOGLE_DRIVE.trim();
          if (folderUrl && folderUrl !== nextUnit.folderDriveUrl) {
            nextUnit.folderDriveUrl = folderUrl;
            changed = true;
          }
        }

        if (matched.TANGGAL_UPDATE && typeof matched.TANGGAL_UPDATE === 'string') {
          nextUnit.tanggalUpdateSheet = matched.TANGGAL_UPDATE;
        }

        if (changed) updatedCount++;
        return nextUnit;
      });

      const syncTime = `${getTodayIndonesian()} ${new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      })}`;
      setLastSheetSync(syncTime);

      if (updatedCount > 0) {
        await persistState(
          { ...db, units: nextUnits },
          `Berhasil menarik ${rows.length} baris Google Sheet dan memperbarui ${updatedCount} unit!`
        );
      } else {
        notify(`Terhubung ke Google Sheet (${rows.length} baris). Data lokal sudah sinkron.`, 'success');
      }
    },
    [db, notify, persistState]
  );

  const handlePullGoogleSheets = useCallback(async () => {
    if (!db) return;
    const token = getGoogleAccessToken();
    const sheetId = db.settings.spreadsheetId;

    setIsPullingSheets(true);
    try {
      if (token && sheetId) {
        const res = await readGoogleSheetDirect(sheetId, token);
        await applySheetRowsToLocalState(res.rows);
        return;
      }

      const webhookUrl = db.settings.webhookUrl;
      if (!webhookUrl) {
        notify('Silakan Sign in with Google & pilih Spreadsheet, atau isi URL Webhook Apps Script.', 'info');
        setActiveTab('sheets');
        return;
      }
      const res = await api.pullGoogleSheets(webhookUrl);
      await applySheetRowsToLocalState(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menarik data dari Google Spreadsheet', 'error');
    } finally {
      setIsPullingSheets(false);
    }
  }, [db, applySheetRowsToLocalState, notify]);

  const handleCreateSpreadsheetInFolder = async () => {
    if (!db) return;
    const token = getGoogleAccessToken();
    if (!token) {
      notify('Silakan Sign in with Google terlebih dahulu.', 'error');
      return;
    }
    const targetFolderId = db.settings.targetDriveFolderId || DEFAULT_DRIVE_FOLDER_ID;
    try {
      const created = await createHuntaraSpreadsheetInFolder(
        targetFolderId,
        db.units,
        db.vendors,
        token
      );
      await persistState(
        {
          ...db,
          settings: {
            ...db.settings,
            targetDriveFolderId: targetFolderId,
            spreadsheetId: created.spreadsheetId,
            spreadsheetName: created.title,
          },
        },
        `Spreadsheet "${created.title}" berhasil dibuat di folder Drive target dan diisi ${db.units.length} unit!`
      );
      await handleInspectDriveFolder(targetFolderId, token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat Spreadsheet di Google Drive', 'error');
    }
  };

  const handleUploadSlotToGoogleSheet = async (unit: Unit, slotKey: DocSlotKey, dataUrl: string) => {
    if (!db) return;
    const token = getGoogleAccessToken();
    const targetFolderId = db.settings.targetDriveFolderId || DEFAULT_DRIVE_FOLDER_ID;
    const targetSheetId = db.settings.spreadsheetId;

    if (token) {
      // Require explicit user confirmation before writing to Google Drive & Google Sheets via Workspace OAuth
      setPendingWorkspaceConfirm({
        title: `Simpan Foto ${slotKey} ke Google Drive & Spreadsheet?`,
        description: `Foto unit #${unit.noBnba} (${unit.nama}) akan diunggah ke folder Google Drive (${targetFolderId})${
          targetSheetId
            ? ` dan link foto serta link folder Drive akan ditulis ke Google Sheet "${
                db.settings.spreadsheetName || targetSheetId
              }".`
            : '.'
        }`,
        confirmLabel: 'Unggah ke Drive & Catat ke Sheet',
        onConfirm: async () => {
          const uploaded = await uploadPhotoToDriveFolder(
            targetFolderId,
            unit,
            slotKey,
            dataUrl,
            token
          );

          let sheetUpdatedMsg = '';
          if (targetSheetId) {
            await writeUnitPhotoAndLinksToSheet(
              targetSheetId,
              unit,
              db.vendors,
              slotKey,
              uploaded.directThumbnailUrl,
              uploaded.unitFolderUrl,
              token
            );
            sheetUpdatedMsg = ' & link berhasil masuk ke Google Sheet!';
          }

          const nextUnits = db.units.map((u) => {
            if (u.id !== unit.id) return u;
            return {
              ...unit,
              [slotKey]: uploaded.directThumbnailUrl,
              folderDriveUrl: uploaded.unitFolderUrl,
              tanggalUpdateSheet: new Date().toISOString().slice(0, 10),
            };
          });
          await persistState(
            { ...db, units: nextUnits },
            `Foto tersimpan di folder Google Drive${sheetUpdatedMsg}`
          );
        },
      });
      return;
    }

    // Fallback: Apps Script Webhook
    try {
      const res = await api.uploadPhotoToGoogleSheet({
        webhookUrl: db.settings.webhookUrl,
        unitId: unit.id,
        slotKey,
        dataUrl,
        recipientName: unit.nama,
        desa: unit.desa,
        kecamatan: unit.kecamatan,
        progressPercent: unit.progres,
      });

      const nextUnits = db.units.map((u) => {
        if (u.id !== unit.id) return u;
        return {
          ...unit,
          [slotKey]: res.directThumbnailUrl || unit[slotKey],
          folderDriveUrl: res.folderUrl || u.folderDriveUrl,
          tanggalUpdateSheet: new Date().toISOString().slice(0, 10),
        };
      });
      await persistState({ ...db, units: nextUnits });
      notify('Foto tersimpan ke Google Drive & link tercatat di Google Spreadsheet!', 'success');
    } catch (err) {
      notify(
        `Foto tersimpan lokal. Hubungkan akun Google (Sign in with Google) untuk upload langsung ke folder Drive target: ${
          err instanceof Error ? err.message : ''
        }`,
        'info'
      );
    }
  };

  const handleSyncSingleUnitToSheet = async (unit: Unit) => {
    if (!db) return;
    const token = getGoogleAccessToken();
    const targetSheetId = db.settings.spreadsheetId;

    if (token && targetSheetId) {
      setPendingWorkspaceConfirm({
        title: `Perbarui Baris #${unit.noBnba} (${unit.nama}) di Google Sheet?`,
        description: `Progres (${unit.progres}%), status tagihan (${unit.statusTagihan}), dan tautan unit akan ditulis ke Google Spreadsheet "${
          db.settings.spreadsheetName || targetSheetId
        }".`,
        confirmLabel: 'Perbarui Google Sheet',
        onConfirm: async () => {
          await syncMultipleUnitsToSheetDirect(targetSheetId, [unit], db.vendors, token);
          notify(`Unit #${unit.noBnba} (${unit.nama}) berhasil diperbarui di Google Sheet!`, 'success');
        },
      });
      return;
    }

    try {
      await api.syncUnitToGoogleSheet({
        webhookUrl: db.settings.webhookUrl,
        unitId: unit.id,
        progressPercent: unit.progres,
        statusTagihan: unit.statusTagihan,
        perubahanDenah: unit.perubahanDenah,
        keteranganDenah: unit.keteranganDenah,
      });
      notify(`Unit #${unit.noBnba} (${unit.nama}) berhasil disinkronkan ke Google Spreadsheet.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal sinkron ke Google Sheet', 'error');
    }
  };

  const handlePushUnitsToSheets = async (targetUnits: Unit[]) => {
    if (!db) return;
    const token = getGoogleAccessToken();
    const targetSheetId = db.settings.spreadsheetId;

    if (token && targetSheetId) {
      try {
        const res = await syncMultipleUnitsToSheetDirect(
          targetSheetId,
          targetUnits,
          db.vendors,
          token
        );
        notify(
          `Berhasil memperbarui ${res.updatedCount} baris & menambah ${res.appendedCount} baris di Google Sheet!`,
          'success'
        );
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Gagal menulis ke Google Sheet', 'error');
      }
      return;
    }

    let ok = 0;
    for (const u of targetUnits) {
      try {
        await api.syncUnitToGoogleSheet({
          webhookUrl: db.settings.webhookUrl,
          unitId: u.id,
          progressPercent: u.progres,
          statusTagihan: u.statusTagihan,
          perubahanDenah: u.perubahanDenah,
          keteranganDenah: u.keteranganDenah,
        });
        ok++;
      } catch {
        // continue batch
      }
    }
    notify(`Berhasil menyinkronkan ${ok}/${targetUnits.length} unit ke Google Spreadsheet.`, 'success');
  };

  const handleUpdateUnit = async (updated: Unit, msg?: string) => {
    if (!db) return;
    const nextUnits = db.units.map((u) => (u.id === updated.id ? updated : u));
    await persistState({ ...db, units: nextUnits }, msg);
  };

  const handleSaveUnitModal = async (saved: Unit, isNew: boolean, syncToSheet: boolean) => {
    if (!db) return;
    const nextUnits = isNew
      ? [...db.units, saved]
      : db.units.map((u) => (u.id === saved.id ? saved : u));
    await persistState({ ...db, units: nextUnits }, `Data unit #${saved.noBnba} ${saved.nama} disimpan`);
    if (syncToSheet) {
      await handleSyncSingleUnitToSheet(saved);
    }
  };

  const handleQuickSetProgress = async (unitId: string, progres: number) => {
    if (!db) return;
    const target = db.units.find((u) => u.id === unitId);
    if (!target) return;
    const updated: Unit = { ...target, progres };
    const nextUnits = db.units.map((u) => (u.id === unitId ? updated : u));
    await persistState(
      { ...db, units: nextUnits },
      `Progres #${target.noBnba} ${target.nama} diubah ke ${progres}%`
    );
  };

  const handleQuickDemo100 = async () => {
    if (!db) return;
    let count = 0;
    const nextUnits = db.units.map((u) => {
      if (
        !u.batal &&
        (selectedVendorId === 'ALL' || u.vendorId === selectedVendorId) &&
        u.progres < 100 &&
        count < 12
      ) {
        count++;
        return { ...u, progres: 100 };
      }
      return u;
    });
    if (count === 0) {
      notify('Semua unit aktif pada vendor ini sudah mencapai 100%.', 'info');
      return;
    }
    await persistState({ ...db, units: nextUnits }, `Simulasi: ${count} unit diatur ke progres 100% siap tagih.`);
  };

  const handleCreateBatch = async (batch: Batch) => {
    if (!db) return;
    const idSet = new Set(batch.unitIds);
    const nextUnits = db.units.map((u) =>
      idSet.has(u.id) ? { ...u, batchId: batch.id, statusTagihan: 'DIAJUKAN' as const } : u
    );
    await persistState(
      { ...db, batches: [batch, ...db.batches], units: nextUnits },
      `Batch ${batch.namaBatch} (${batch.jumlahUnit} unit) berhasil diterbitkan!`
    );
  };

  const handleUpdateBatchStatus = async (batchId: string, status: Batch['status']) => {
    if (!db) return;
    const target = db.batches.find((b) => b.id === batchId);
    if (!target) return;
    const idSet = new Set(target.unitIds);
    const unitStatus = status === 'CAIR' ? ('CAIR' as const) : ('DIAJUKAN' as const);
    const nextBatches = db.batches.map((b) => (b.id === batchId ? { ...b, status } : b));
    const nextUnits = db.units.map((u) => (idSet.has(u.id) ? { ...u, statusTagihan: unitStatus } : u));
    await persistState({ ...db, batches: nextBatches, units: nextUnits }, `Status batch diperbarui ke ${status}.`);
  };

  const handleDeleteBatch = async (batchId: string) => {
    if (!db) return;
    const target = db.batches.find((b) => b.id === batchId);
    if (!target) return;
    const idSet = new Set(target.unitIds);
    const nextBatches = db.batches.filter((b) => b.id !== batchId);
    const nextUnits = db.units.map((u) =>
      idSet.has(u.id) ? { ...u, batchId: null, statusTagihan: 'BELUM_DITAGIHKAN' as const } : u
    );
    await persistState({ ...db, batches: nextBatches, units: nextUnits }, 'Batch dihapus & unit kembali siap tagih.');
  };

  const handleSaveVendor = async (vendor: Vendor, isNew: boolean) => {
    if (!db) return;
    const nextVendors = isNew
      ? [...db.vendors, vendor]
      : db.vendors.map((v) => (v.id === vendor.id ? vendor : v));
    await persistState({ ...db, vendors: nextVendors }, `Profil ${vendor.nama} berhasil disimpan.`);
  };

  const handleSaveRabItems = async (items: RabItem[]) => {
    if (!db) return;
    const nextSettings: AppSettings = { ...db.settings, itemRab: items };
    await persistState({ ...db, settings: nextSettings }, 'Bobot Master RAB berhasil diperbarui.');
  };

  const handleSaveWorkspaceConfig = async (cfg: {
    targetDriveFolderId: string;
    spreadsheetId: string;
    spreadsheetName: string;
    webhookUrl: string;
  }) => {
    if (!db) return;
    const nextSettings: AppSettings = {
      ...db.settings,
      targetDriveFolderId: cfg.targetDriveFolderId,
      spreadsheetId: cfg.spreadsheetId,
      spreadsheetName: cfg.spreadsheetName,
      webhookUrl: cfg.webhookUrl,
    };
    await persistState({ ...db, settings: nextSettings }, 'Konfigurasi Google Drive & Sheets disimpan.');
  };

  const handleExportJson = () => {
    if (!db) return;
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `BACKUP_SIM_HUNTARA_NTT_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    notify('Backup JSON berhasil diunduh.', 'success');
  };

  const handleExportCsv = () => {
    if (!db) return;
    const headers = [
      'ID_UNIT',
      'NO_BNBA',
      'NAMA_PENERIMA',
      'NIK',
      'NO_KK',
      'RT',
      'DESA',
      'KECAMATAN',
      'KABUPATEN',
      'VENDOR_PELAKSANA',
      'PROGRES_PERSEN',
      'STATUS_TAGIHAN',
      ...DOC_SLOTS.map((s) => s.sheetHeader),
      'PERUBAHAN_DENAH',
      'KETERANGAN_DENAH',
      'TANGGAL_UPDATE',
      'FOLDER_GOOGLE_DRIVE',
    ];

    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = scopedUnits.map((u) => {
      const vName = db.vendors.find((v) => v.id === u.vendorId)?.nama || u.vendorId;
      return [
        u.id,
        u.noBnba,
        u.nama,
        u.nik,
        u.noKk,
        u.rt,
        u.desa,
        u.kecamatan,
        u.kabupaten,
        vName,
        `${u.progres}%`,
        u.statusTagihan,
        ...DOC_SLOTS.map((s) => (String(u[s.key] || '').startsWith('data:') ? 'Foto Lokal' : u[s.key] || '')),
        u.perubahanDenah ? 'YA' : 'TIDAK',
        u.keteranganDenah || '',
        u.tanggalUpdateSheet || new Date().toISOString().slice(0, 10),
        u.folderDriveUrl || '',
      ]
        .map(esc)
        .join(',');
    });

    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `DATABASE_SIM_HUNTARA_NTT_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    notify('File CSV format Google Spreadsheet berhasil diekspor.', 'success');
  };

  const handleImportJsonPackage = async (file: File) => {
    if (!db) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const incomingUnits: Unit[] = Array.isArray(parsed.units) ? parsed.units : [];
      if (incomingUnits.length === 0) {
        notify('File JSON tidak memuat array units yang valid.', 'error');
        return;
      }
      const map = new Map(db.units.map((u) => [u.id, u]));
      for (const u of incomingUnits) {
        if (u.id) map.set(u.id, { ...map.get(u.id), ...u });
      }
      await persistState(
        { ...db, units: Array.from(map.values()) },
        `Berhasil menggabungkan ${incomingUnits.length} unit dari paket JSON.`
      );
    } catch {
      notify('Gagal membaca file paket JSON.', 'error');
    }
  };

  const handleBulkImportLines = async (vendorId: string, text: string) => {
    if (!db) return;
    const lines = text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    let maxBnba = db.units.reduce((m, u) => Math.max(m, u.noBnba || 0), 0);
    const added: Unit[] = lines.map((line, i) => {
      const [nama, rt, desa, kecamatan, nik] = line.split('|').map((s) => (s || '').trim());
      maxBnba += 1;
      return {
        id: `unit-${Date.now().toString(36)}-${i}`,
        vendorId,
        noBnba: maxBnba,
        noInsitu: String(maxBnba).padStart(2, '0'),
        nama: nama || `Penerima #${maxBnba}`,
        nik: nik || '',
        noKk: '',
        rt: rt || '001',
        desa: desa || 'Marapokot',
        kecamatan: kecamatan || 'Aesesa',
        kabupaten: 'Kabupaten Nagekeo',
        provinsi: 'Nusa Tenggara Timur',
        progres: 0,
        check0: true,
        check50: [false, false, false, false],
        check100: [false, false, false, false, false, false],
        foto0: '',
        foto50: '',
        foto100_1: '',
        foto100_2: '',
        foto100_3: '',
        statusTagihan: 'BELUM_DITAGIHKAN',
      };
    });
    await persistState({ ...db, units: [...db.units, ...added] }, `Menambahkan ${added.length} penerima BNBA baru.`);
  };

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard Progres', icon: LayoutDashboard },
    { id: 'units', label: 'Daftar BNBA', icon: Home },
    { id: 'sheets', label: 'Drive & Google Sheets', icon: FileSpreadsheet },
    { id: 'batches', label: 'Pencairan Batch', icon: CreditCard },
    { id: 'print', label: 'Pusat Cetak PDF', icon: Printer },
    { id: 'vendors', label: 'Profil Vendor', icon: Building2 },
    { id: 'tools', label: 'Studio Foto & Backup', icon: Camera },
  ];

  const pageMeta: Record<ActiveTab, { title: string; breadcrumb: string }> = {
    dashboard: { title: 'Dashboard Pemantauan Progres Wilayah', breadcrumb: 'SIM-HUNTARA NTT / Dashboard' },
    units: { title: 'Daftar Penerima Manfaat (BNBA)', breadcrumb: 'SIM-HUNTARA NTT / Daftar BNBA' },
    sheets: { title: 'Koneksi Folder Google Drive & Google Sheets', breadcrumb: 'SIM-HUNTARA NTT / Drive & Sheets' },
    batches: { title: 'Pengajuan Pencairan Dana Termin', breadcrumb: 'SIM-HUNTARA NTT / Pencairan Batch' },
    print: { title: 'Pusat Dokumen & Cetak Resmi A4', breadcrumb: 'SIM-HUNTARA NTT / Pusat Cetak' },
    vendors: { title: 'Profil Kontraktor & Master RAB', breadcrumb: 'SIM-HUNTARA NTT / Profil Vendor' },
    tools: { title: 'Studio Auto-Watermark BNPB & Backup', breadcrumb: 'SIM-HUNTARA NTT / Studio & Backup' },
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-sm w-full text-center space-y-3">
          <RefreshCw className="w-6 h-6 text-orange-600 animate-spin mx-auto" />
          <div className="text-sm font-semibold text-slate-900">Memuat Database SIM-HUNTARA NTT...</div>
        </div>
      </div>
    );
  }

  if (loadError || !db) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-red-200 rounded-xl p-8 max-w-md w-full text-center space-y-3">
          <div className="text-sm font-bold text-red-700">Gagal Memuat Aplikasi</div>
          <p className="text-xs text-slate-600">{loadError || 'Database tidak tersedia'}</p>
        </div>
      </div>
    );
  }

  const activeQuickPhotoUnit = quickPhotoUnitId ? db.units.find((u) => u.id === quickPhotoUnitId) || null : null;
  const maxBnba = db.units.reduce((m, u) => Math.max(m, u.noBnba || 0), 0);

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Sidebar Desktop */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900 text-slate-100 border-r border-slate-800">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800">
          <img src="/assets/logo-bnpb.png" alt="BNPB" className="w-8 h-8 object-contain shrink-0" />
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
            SIM-HUNTARA NTT
          </span>
        </div>

        <div className="p-4 border-b border-slate-800">
          <label className="block text-[11px] font-medium text-slate-400 mb-1.5">Kontraktor Pelaksana</label>
          <select
            value={currentUser?.role === 'vendor' ? currentUser.vendorId : selectedVendorId}
            disabled={currentUser?.role === 'vendor'}
            onChange={(e) => {
              setSelectedVendorId(e.target.value);
              if (e.target.value !== 'ALL') {
                setPrintConfig((p) => ({ ...p, vendorId: e.target.value }));
              }
            }}
            className="w-full px-2.5 py-2 text-xs font-medium bg-slate-800 text-white border border-slate-700 rounded-lg focus:outline-none disabled:opacity-70"
          >
            {currentUser?.role !== 'vendor' && <option value="ALL">Semua Kontraktor</option>}
            {db.vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nama}
              </option>
            ))}
          </select>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-orange-600 text-white font-semibold'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            className="w-full flex items-center gap-3 px-3 py-2 text-left rounded-lg bg-slate-800/70 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-slate-700 flex items-center justify-center text-xs font-bold text-white shrink-0">
              {currentUser?.nama?.charAt(0) || 'A'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">{currentUser?.nama || 'Admin'}</div>
              <div className="text-[11px] text-slate-400 truncate">{currentUser?.perusahaan}</div>
            </div>
            <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 h-full bg-slate-900 text-white p-4 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <span className="font-display font-bold text-base">SIM-HUNTARA NTT</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1.5 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="space-y-1 flex-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      activeTab === item.id ? 'bg-orange-600 text-white' : 'text-slate-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract (3 zones) */}
        <header className="no-print sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 truncate">
                {pageMeta[activeTab].breadcrumb}
              </div>
              <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {pageMeta[activeTab].title}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {!hasGoogleToken ? (
              <GoogleSignInButton onClick={handleGoogleSignIn} label="Sign in with Google" />
            ) : (
              <button
                type="button"
                onClick={handlePullGoogleSheets}
                disabled={isPullingSheets}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isPullingSheets ? 'animate-spin' : ''}`} />
                <span>Tarik Google Sheet</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('batches')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Ajukan Pencairan</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              units={scopedUnits}
              batches={scopedBatches}
              vendors={db.vendors}
              selectedVendorId={selectedVendorId}
              webhookUrl={db.settings.webhookUrl}
              lastSheetSync={lastSheetSync}
              isPullingSheets={isPullingSheets}
              onPullSheets={handlePullGoogleSheets}
              onSwitchTab={setActiveTab}
              onFilterByDesa={(kec, desa) => {
                setUnitsInitKec(kec);
                setUnitsInitDesa(desa);
                setActiveTab('units');
              }}
              onQuickDemo100={handleQuickDemo100}
            />
          )}

          {activeTab === 'units' && (
            <UnitsView
              units={scopedUnits}
              vendors={db.vendors}
              selectedVendorId={selectedVendorId}
              initialFilterKecamatan={unitsInitKec}
              initialFilterDesa={unitsInitDesa}
              onOpenQuickPhoto={(id) => setQuickPhotoUnitId(id)}
              onOpenEditUnit={(u) => setEditingUnit({ open: true, unit: u })}
              onQuickSetProgress={handleQuickSetProgress}
              onSyncSingleUnitToSheet={handleSyncSingleUnitToSheet}
              onPrintSingleUnit={(unitId) => {
                setPrintConfig((p) => ({
                  ...p,
                  mode: 'UNIT',
                  singleUnitId: unitId,
                  docType: 'DOKUMENTASI',
                }));
                setActiveTab('print');
              }}
              onOpenBulkImport={() => setActiveTab('tools')}
            />
          )}

          {activeTab === 'sheets' && (
            <GoogleSheetsView
              webhookUrl={db.settings.webhookUrl}
              targetDriveFolderId={db.settings.targetDriveFolderId || DEFAULT_DRIVE_FOLDER_ID}
              spreadsheetId={db.settings.spreadsheetId || ''}
              spreadsheetName={db.settings.spreadsheetName || ''}
              googleUserEmail={googleUserEmail}
              hasGoogleToken={hasGoogleToken}
              folderInspection={folderInspection}
              sheetRows={sheetRows}
              units={scopedUnits}
              lastSheetSync={lastSheetSync}
              isPulling={isPullingSheets}
              onGoogleSignIn={handleGoogleSignIn}
              onGoogleSignOut={handleGoogleSignOut}
              onSaveWorkspaceConfig={handleSaveWorkspaceConfig}
              onInspectDriveFolder={(folderId) => handleInspectDriveFolder(folderId)}
              onCreateSpreadsheetInFolder={handleCreateSpreadsheetInFolder}
              onPullFromSheets={handlePullGoogleSheets}
              onPushUnitsToSheets={handlePushUnitsToSheets}
              onNotify={notify}
            />
          )}

          {activeTab === 'batches' && (
            <BatchesView
              units={scopedUnits}
              batches={scopedBatches}
              vendors={db.vendors}
              selectedVendorId={selectedVendorId}
              settings={db.settings}
              onCreateBatch={handleCreateBatch}
              onUpdateBatchStatus={handleUpdateBatchStatus}
              onDeleteBatch={handleDeleteBatch}
              onOpenPrintForBatch={(batchId) => {
                setPrintConfig((p) => ({
                  ...p,
                  mode: 'BATCH',
                  batchId,
                  docType: 'FULL_PACKAGE',
                }));
                setActiveTab('print');
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'print' && (
            <PrintCenterView
              units={db.units}
              batches={db.batches}
              vendors={db.vendors}
              settings={db.settings}
              printConfig={printConfig}
              onUpdateConfig={(partial) => setPrintConfig((prev) => ({ ...prev, ...partial }))}
            />
          )}

          {activeTab === 'vendors' && (
            <VendorsView
              vendors={db.vendors}
              settings={db.settings}
              onSaveVendor={handleSaveVendor}
              onSaveRabItems={handleSaveRabItems}
              onNotify={notify}
            />
          )}

          {activeTab === 'tools' && (
            <ToolsView
              units={scopedUnits}
              vendors={db.vendors}
              selectedVendorId={selectedVendorId}
              onSaveWatermarkedToUnit={async (unit, slotKey, dataUrl) => {
                const updated: Unit = {
                  ...unit,
                  [slotKey]: dataUrl,
                  progres: slotKey.startsWith('foto100')
                    ? 100
                    : slotKey.startsWith('foto50') && unit.progres < 50
                      ? 50
                      : unit.progres,
                };
                await handleUpdateUnit(updated, `Foto watermark disimpan ke ${slotKey}`);
                await handleUploadSlotToGoogleSheet(updated, slotKey, dataUrl);
              }}
              onExportJson={handleExportJson}
              onExportCsv={handleExportCsv}
              onImportJsonPackage={handleImportJsonPackage}
              onBulkImportLines={handleBulkImportLines}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {activeQuickPhotoUnit && (
        <QuickPhotoModal
          unit={activeQuickPhotoUnit}
          onClose={() => setQuickPhotoUnitId(null)}
          onUpdateUnit={handleUpdateUnit}
          onUploadSlotToGoogleSheet={handleUploadSlotToGoogleSheet}
          onNotify={notify}
        />
      )}

      {editingUnit.open && (
        <UnitModal
          unit={editingUnit.unit}
          vendors={db.vendors}
          defaultVendorId={selectedVendorId === 'ALL' ? db.vendors[0]?.id : selectedVendorId}
          settings={db.settings}
          nextBnbaNumber={maxBnba + 1}
          onClose={() => setEditingUnit({ open: false, unit: null })}
          onSave={handleSaveUnitModal}
        />
      )}

      {showAuthModal && (
        <AuthModal
          users={db.users}
          currentUser={currentUser}
          onLogin={(u) => {
            setCurrentUser(u);
            if (u.vendorId) setSelectedVendorId(u.vendorId);
            notify(`Masuk sebagai ${u.nama} (${u.perusahaan})`, 'success');
          }}
          onClose={() => setShowAuthModal(false)}
        />
      )}

      {/* Mandatory User Confirmation Dialog for Google Drive / Sheets Mutations */}
      {pendingWorkspaceConfirm && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !confirmBusy && setPendingWorkspaceConfirm(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">{pendingWorkspaceConfirm.title}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {pendingWorkspaceConfirm.description}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setPendingWorkspaceConfirm(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await pendingWorkspaceConfirm.onConfirm();
                    setPendingWorkspaceConfirm(null);
                  } catch (err) {
                    notify(
                      err instanceof Error ? err.message : 'Gagal mengirim ke Google Drive/Sheets',
                      'error'
                    );
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer disabled:opacity-60"
              >
                {confirmBusy ? 'Memproses...' : pendingWorkspaceConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`no-print fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-xl border shadow-lg flex items-center gap-2.5 text-xs font-semibold ${
            toast.type === 'success'
              ? 'bg-emerald-900 text-white border-emerald-700'
              : toast.type === 'error'
                ? 'bg-red-900 text-white border-red-700'
                : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
