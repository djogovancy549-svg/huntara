import React, { useState } from 'react';
import { Camera, CloudUpload, Download, FileSpreadsheet, MapPin, Upload } from 'lucide-react';
import { DOC_SLOTS, DocSlotKey, Unit, Vendor } from '../types/huntara';
import { applyBnpbWatermark, getBrowserGpsString } from '../utils/watermark';
import { getTodayIndonesian } from '../utils/formatters';

interface ToolsViewProps {
  units: Unit[];
  vendors: Vendor[];
  selectedVendorId: string;
  onSaveWatermarkedToUnit: (unit: Unit, slotKey: DocSlotKey, dataUrl: string) => Promise<void>;
  onExportJson: () => void;
  onExportCsv: () => void;
  onImportJsonPackage: (file: File) => Promise<void>;
  onBulkImportLines: (vendorId: string, text: string) => Promise<void>;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const ToolsView: React.FC<ToolsViewProps> = ({
  units,
  vendors,
  selectedVendorId,
  onSaveWatermarkedToUnit,
  onExportJson,
  onExportCsv,
  onImportJsonPackage,
  onBulkImportLines,
  onNotify,
}) => {
  const [targetUnitId, setTargetUnitId] = useState(units[0]?.id || '');
  const [targetSlot, setTargetSlot] = useState<DocSlotKey>('foto100_1');
  const [gpsText, setGpsText] = useState(`8°40'12.45"S 121°19'38.12"E`);
  const [dateText, setDateText] = useState(`${getTodayIndonesian()} · 10:15 WITA`);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [processing, setProcessing] = useState(false);

  const [bulkVendorId, setBulkVendorId] = useState(
    selectedVendorId === 'ALL' ? vendors[0]?.id || 'vendor-emka-utama' : selectedVendorId
  );
  const [bulkText, setBulkText] = useState('');

  const selectedUnit = units.find((u) => u.id === targetUnitId) || units[0];

  const handleSelectPhoto = async (file: File | undefined) => {
    if (!file || !selectedUnit) return;
    setProcessing(true);
    try {
      const rawUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = (e) => resolve(String(e.target?.result || ''));
        r.onerror = () => reject(new Error('Gagal membaca file'));
        r.readAsDataURL(file);
      });
      const slotMeta = DOC_SLOTS.find((s) => s.key === targetSlot);
      const wm = await applyBnpbWatermark(
        rawUrl,
        selectedUnit,
        slotMeta?.label || targetSlot,
        gpsText,
        dateText
      );
      setPreviewUrl(wm);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membuat watermark', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleFetchGps = async () => {
    try {
      const gps = await getBrowserGpsString();
      setGpsText(gps);
      onNotify(`GPS terdeteksi: ${gps}`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengambil GPS', 'error');
    }
  };

  const handleDownloadPreview = () => {
    if (!previewUrl) return;
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = `WM_${selectedUnit?.id || 'huntara'}_${targetSlot}.jpg`;
    a.click();
  };

  const handleSaveAndSync = async () => {
    if (!previewUrl || !selectedUnit) return;
    setProcessing(true);
    try {
      await onSaveWatermarkedToUnit(selectedUnit, targetSlot, previewUrl);
    } finally {
      setProcessing(false);
    }
  };

  const handleBulkSubmit = async () => {
    if (!bulkText.trim()) return;
    await onBulkImportLines(bulkVendorId, bulkText);
    setBulkText('');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      {/* Studio Watermark BNPB */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-orange-50 border border-orange-200 rounded-lg text-orange-700 shrink-0">
            <Camera className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Studio Auto-Watermark Foto BNPB</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Menempelkan logo BNPB, stempel waktu, koordinat GPS, desa, dan nama penerima BNBA secara otomatis.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Pilih Unit Penerima BNBA</label>
            <select
              value={targetUnitId}
              onChange={(e) => setTargetUnitId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
            >
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  #{u.noBnba} - {u.nama} ({u.desa})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Slot Progres Foto</label>
            <select
              value={targetSlot}
              onChange={(e) => setTargetSlot(e.target.value as DocSlotKey)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
            >
              {DOC_SLOTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label} — {s.angle}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Tanggal &amp; Jam Watermark</label>
            <input
              type="text"
              value={dateText}
              onChange={(e) => setDateText(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Koordinat GPS</label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={gpsText}
                onChange={(e) => setGpsText(e.target.value)}
                className="flex-1 px-2.5 py-2 font-mono bg-white border border-slate-200 rounded-lg"
              />
              <button
                type="button"
                onClick={handleFetchGps}
                className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                title="Ambil GPS Perangkat"
              >
                <MapPin className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div>
          <label className="inline-flex items-center justify-center gap-2 w-full px-4 py-3 text-xs font-semibold text-slate-700 bg-slate-50 border-2 border-dashed border-slate-300 rounded-xl hover:border-orange-500 hover:bg-orange-50/40 transition-colors cursor-pointer">
            <Upload className="w-4 h-4 text-orange-600" />
            <span>Pilih Foto Lapangan untuk Dibubuhi Watermark BNPB</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                handleSelectPhoto(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        <div className="aspect-video bg-slate-100 border border-slate-200 rounded-xl overflow-hidden flex items-center justify-center">
          {previewUrl ? (
            <img src={previewUrl} alt="Preview Watermark BNPB" className="w-full h-full object-contain" />
          ) : (
            <div className="text-xs text-slate-400">
              {processing ? 'Memproses watermark BNPB...' : 'Pratinjau foto hasil watermark akan muncul di sini'}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={!previewUrl || processing}
            onClick={handleSaveAndSync}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
          >
            <CloudUpload className="w-4 h-4" />
            <span>Pasang ke Unit &amp; Kirim ke Google Sheet</span>
          </button>
          <button
            type="button"
            disabled={!previewUrl}
            onClick={handleDownloadPreview}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Unduh JPG</span>
          </button>
        </div>
      </div>

      {/* Backup, Export CSV & Bulk Import */}
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-700 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Ekspor &amp; Backup Database</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Unduh file CSV siap impor ke Google Sheets atau cadangan paket JSON lengkap.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onExportCsv}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Ekspor CSV (Format Sheet NTT)</span>
            </button>

            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Backup Lengkap (.JSON)</span>
            </button>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Gabungkan Paket Foto/Data dari HP Petugas (.JSON)
            </label>
            <input
              type="file"
              accept=".json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportJsonPackage(file);
                e.target.value = '';
              }}
              className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200 cursor-pointer"
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Import Cepat Daftar Warga BNBA</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tempel daftar penerima per baris dengan format: <span className="font-mono">Nama | RT | Desa | Kecamatan | NIK</span>
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Masukkan ke Kontraktor</label>
            <select
              value={bulkVendorId}
              onChange={(e) => setBulkVendorId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            >
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.nama}
                </option>
              ))}
            </select>
          </div>

          <textarea
            rows={4}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={`Contoh:\nYohanes Laka | 004 | Marapokot | Aesesa | 531601000001\nPetrus Dhae | 002 | Anakoli | Wolowae | 531602000002`}
            className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg"
          />

          <button
            type="button"
            onClick={handleBulkSubmit}
            className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer"
          >
            Tambahkan Daftar Warga BNBA
          </button>
        </div>
      </div>
    </div>
  );
};
