import React, { useState } from 'react';
import {
  Camera,
  CloudUpload,
  Copy,
  ExternalLink,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DOC_SLOTS, DocSlotKey, Unit } from '../types/huntara';
import { applyBnpbWatermark, getBrowserGpsString } from '../utils/watermark';

interface QuickPhotoModalProps {
  unit: Unit;
  onClose: () => void;
  onUpdateUnit: (updated: Unit, syncMessage?: string) => Promise<void>;
  onUploadSlotToGoogleSheet: (unit: Unit, slotKey: DocSlotKey, dataUrl: string) => Promise<void>;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const QuickPhotoModal: React.FC<QuickPhotoModalProps> = ({
  unit,
  onClose,
  onUpdateUnit,
  onUploadSlotToGoogleSheet,
  onNotify,
}) => {
  const [activeStage, setActiveStage] = useState<'0%' | '50%' | '100%'>('100%');
  const [useWatermark, setUseWatermark] = useState(true);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [gpsText, setGpsText] = useState(unit.koordinatGps || '');
  const [syncingAll, setSyncingAll] = useState(false);

  const stageSlots = DOC_SLOTS.filter((s) => s.stage === activeStage);

  const handleCaptureGps = async () => {
    try {
      const gps = await getBrowserGpsString();
      setGpsText(gps);
      await onUpdateUnit({ ...unit, koordinatGps: gps }, 'Koordinat GPS diperbarui');
      onNotify(`Koordinat GPS diperbarui: ${gps}`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membaca GPS perangkat', 'error');
    }
  };

  const handleFileChange = async (slotKey: DocSlotKey, file: File | undefined) => {
    if (!file) return;
    setUploadingSlot(slotKey);
    try {
      const rawUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(String(e.target?.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
        reader.readAsDataURL(file);
      });

      const slotMeta = DOC_SLOTS.find((s) => s.key === slotKey);
      const finalDataUrl = useWatermark
        ? await applyBnpbWatermark(rawUrl, { ...unit, koordinatGps: gpsText }, slotMeta?.label || slotKey, gpsText)
        : rawUrl;

      let nextProgres = Number(unit.progres) || 0;
      if (slotMeta?.stage === '100%') nextProgres = 100;
      else if (slotMeta?.stage === '50%' && nextProgres < 50) nextProgres = 50;

      const updated: Unit = {
        ...unit,
        koordinatGps: gpsText || unit.koordinatGps,
        [slotKey]: finalDataUrl,
        progres: nextProgres,
      };

      await onUpdateUnit(updated, `Foto ${slotMeta?.label || slotKey} disimpan`);
      onNotify(`Foto ${slotMeta?.label || slotKey} berhasil dipasang. Mengunggah ke Google Drive & Sheet...`, 'info');

      await onUploadSlotToGoogleSheet(updated, slotKey, finalDataUrl);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memproses foto', 'error');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleDeleteSlot = async (slotKey: DocSlotKey) => {
    const updated: Unit = { ...unit, [slotKey]: '' };
    await onUpdateUnit(updated, `Foto ${slotKey} dihapus`);
    onNotify('Foto slot dihapus dari sistem lokal.', 'info');
  };

  const handleReplicateStage = async () => {
    const keys = stageSlots.map((s) => s.key);
    const sourceUrl = keys.map((k) => unit[k]).find((v) => Boolean(v));
    if (!sourceUrl) {
      onNotify(`Belum ada foto di tahap ${activeStage} untuk disalin ke sudut lainnya.`, 'error');
      return;
    }
    const updated: Unit = { ...unit };
    for (const k of keys) {
      if (!updated[k]) updated[k] = sourceUrl;
    }
    if (activeStage === '100%') updated.progres = 100;
    else if (activeStage === '50%' && Number(updated.progres) < 50) updated.progres = 50;

    await onUpdateUnit(updated, `Melengkapi semua sudut foto ${activeStage}`);
    onNotify(`Semua 4 sudut tahap ${activeStage} berhasil dilengkapi!`, 'success');
  };

  const handleSyncAllLocalPhotos = async () => {
    const localSlots = DOC_SLOTS.filter((s) => {
      const val = unit[s.key];
      return typeof val === 'string' && val.startsWith('data:image/');
    });

    if (localSlots.length === 0) {
      onNotify('Tidak ada foto lokal baru (Base64) yang perlu dikirim ke Google Drive.', 'info');
      return;
    }

    setSyncingAll(true);
    let successCount = 0;
    try {
      for (const s of localSlots) {
        const val = unit[s.key];
        if (typeof val === 'string') {
          try {
            await onUploadSlotToGoogleSheet(unit, s.key, val);
            successCount++;
          } catch {
            // continue remaining slots
          }
        }
      }
      onNotify(`Selesai mengirim ${successCount}/${localSlots.length} foto ke Google Drive & Spreadsheet.`, 'success');
    } finally {
      setSyncingAll(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 truncate">
              Dokumentasi Foto &amp; Google Drive Sync — #{unit.noBnba} {unit.nama}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Desa {unit.desa}, Kec. {unit.kecamatan} · ID: <span className="font-mono">{unit.id}</span> · Progres:{' '}
              <strong className="text-slate-900">{unit.progres}%</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls Strip */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(['0%', '50%', '100%'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setActiveStage(st)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeStage === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tahap {st}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={gpsText}
                onChange={(e) => setGpsText(e.target.value)}
                placeholder="Koordinat GPS"
                className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md w-44"
              />
              <button
                type="button"
                onClick={handleCaptureGps}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Ambil GPS
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useWatermark}
                onChange={(e) => setUseWatermark(e.target.checked)}
                className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
              />
              <span>Auto-Watermark BNPB</span>
            </label>
          </div>
        </div>

        {/* Body: 4 Angle Cards for Active Stage */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {unit.folderDriveUrl && (
            <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between gap-3">
              <div className="text-xs text-emerald-900">
                Foto unit ini terhubung ke folder Google Drive <strong>DOKUMENTASI_SIM_HUNTARA_BNPB_NTT</strong>.
              </div>
              <a
                href={unit.folderDriveUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-white border border-emerald-300 rounded-md hover:bg-emerald-100 whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka Folder Drive</span>
              </a>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {stageSlots.map((slot) => {
              const currentUrl = unit[slot.key];
              const isUploading = uploadingSlot === slot.key;
              return (
                <div
                  key={slot.key}
                  className="border border-slate-200 rounded-xl overflow-hidden bg-white flex flex-col"
                >
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-slate-900">{slot.angle}</div>
                      <div className="text-[11px] font-mono text-slate-500">{slot.sheetHeader}</div>
                    </div>
                    {currentUrl && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSlot(slot.key)}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                        title="Hapus foto ini"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="p-3 flex-1 flex flex-col gap-3">
                    <div className="aspect-video bg-slate-100 border border-slate-200 rounded-lg overflow-hidden flex items-center justify-center relative">
                      {currentUrl ? (
                        <img
                          src={currentUrl}
                          alt={`${slot.label} ${unit.nama}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-center p-4">
                          <Camera className="w-7 h-7 text-slate-300 mx-auto mb-1.5" />
                          <div className="text-xs text-slate-400">Belum ada foto {slot.label}</div>
                        </div>
                      )}
                      {isUploading && (
                        <div className="absolute inset-0 bg-slate-900/60 flex items-center justify-center text-white text-xs font-medium gap-2">
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Memproses &amp; Upload ke Drive...</span>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer">
                        <Camera className="w-3.5 h-3.5" />
                        <span>Kamera HP</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => {
                            handleFileChange(slot.key, e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>

                      <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Pilih File</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            handleFileChange(slot.key, e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleReplicateStage}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Lengkapi Sudut Kosong ({activeStage})</span>
            </button>
            <button
              type="button"
              onClick={handleSyncAllLocalPhotos}
              disabled={syncingAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>{syncingAll ? 'Mengirim...' : 'Kirim Foto Lokal ke Google Drive'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer"
          >
            Selesai &amp; Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
