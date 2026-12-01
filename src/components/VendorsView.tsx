import React, { useState } from 'react';
import { Building2, Edit3, Plus, Save, Upload, X } from 'lucide-react';
import { AppSettings, RabItem, Vendor } from '../types/huntara';
import { formatRupiah } from '../utils/formatters';
import { api } from '../services/api';

interface VendorsViewProps {
  vendors: Vendor[];
  settings: AppSettings;
  onSaveVendor: (vendor: Vendor, isNew: boolean) => Promise<void>;
  onSaveRabItems: (items: RabItem[]) => Promise<void>;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const VendorsView: React.FC<VendorsViewProps> = ({
  vendors,
  settings,
  onSaveVendor,
  onSaveRabItems,
  onNotify,
}) => {
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [isNewVendor, setIsNewVendor] = useState(false);
  const [showRabModal, setShowRabModal] = useState(false);
  const [rabDraft, setRabDraft] = useState<RabItem[]>(settings.itemRab || []);

  const openNewVendor = () => {
    setIsNewVendor(true);
    setEditingVendor({
      id: `vendor-${Date.now().toString(36)}`,
      nama: '',
      subJudul: 'KONTRAKTOR - LEVERANSIR',
      direktur: '',
      jabatan: 'Direktur',
      alamat: '',
      telepon: '',
      kotaTtd: 'Mbay',
      kodeSurat: 'VND',
      kabupaten: 'Kabupaten Nagekeo',
      provinsi: 'Provinsi Nusa Tenggara Timur',
      namaBank: 'Bank BRI',
      noRekening: '',
      atasNamaRekening: '',
      hargaSatuan: 33998000,
      ppnPersen: 11,
      pphPersen: 1.5,
      logoUrl: '/assets/logo-emka.svg',
      ttdStempelUrl: '',
    });
  };

  const handleUploadAsset = async (
    file: File | undefined,
    field: 'logoUrl' | 'ttdStempelUrl',
    prefix: string
  ) => {
    if (!file || !editingVendor) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = String(e.target?.result || '');
      try {
        const res = await api.uploadImage(dataUrl, prefix);
        setEditingVendor({ ...editingVendor, [field]: res.url });
        onNotify('Gambar berhasil diunggah ke server.', 'success');
      } catch {
        setEditingVendor({ ...editingVendor, [field]: dataUrl });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveVendorForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVendor || !editingVendor.nama.trim()) return;
    await onSaveVendor(editingVendor, isNewVendor);
    setEditingVendor(null);
  };

  const handleSaveRab = async () => {
    await onSaveRabItems(rabDraft);
    setShowRabModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Profil Perusahaan &amp; Kontraktor Pelaksana</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Kelola identitas perusahaan, rekening pencairan, tarif satuan per unit, PPN/PPh, dan bobot master RAB
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setRabDraft(settings.itemRab || []);
              setShowRabModal(true);
            }}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Edit Bobot Master RAB
          </button>
          <button
            type="button"
            onClick={openNewVendor}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Perusahaan</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {vendors.map((v) => (
          <div
            key={v.id}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                    {v.logoUrl ? (
                      <img
                        src={v.logoUrl}
                        alt={v.nama}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <Building2 className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{v.nama}</h3>
                    <div className="text-xs text-slate-500">{v.subJudul}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsNewVendor(false);
                    setEditingVendor(v);
                  }}
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                  title="Edit profil perusahaan"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              </div>

              <div className="text-xs text-slate-600 space-y-1.5 pt-2 border-t border-slate-100">
                <div>
                  <span className="text-slate-400">Direktur:</span>{' '}
                  <strong className="text-slate-900">{v.direktur}</strong>
                </div>
                <div>
                  <span className="text-slate-400">Wilayah:</span> {v.kabupaten}, {v.provinsi}
                </div>
                <div>
                  <span className="text-slate-400">Bank:</span> {v.namaBank} ·{' '}
                  <span className="font-mono font-semibold text-slate-800">{v.noRekening}</span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <div>
                <div className="text-slate-500">Harga Satuan Unit</div>
                <div className="font-mono font-bold text-slate-900 tabular-nums">{formatRupiah(v.hargaSatuan)}</div>
              </div>
              <div className="text-right font-mono tabular-nums text-slate-600">
                <div>PPN {v.ppnPersen}%</div>
                <div>PPh {v.pphPersen}%</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Edit Vendor Modal */}
      {editingVendor && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => setEditingVendor(null)}
        >
          <form
            onSubmit={handleSaveVendorForm}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {isNewVendor ? 'Tambah Perusahaan Kontraktor' : `Edit ${editingVendor.nama}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingVendor(null)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Perusahaan *</label>
                  <input
                    type="text"
                    required
                    value={editingVendor.nama}
                    onChange={(e) => setEditingVendor({ ...editingVendor, nama: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Direktur / Pimpinan</label>
                  <input
                    type="text"
                    value={editingVendor.direktur}
                    onChange={(e) => setEditingVendor({ ...editingVendor, direktur: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kota Tanda Tangan</label>
                  <input
                    type="text"
                    value={editingVendor.kotaTtd}
                    onChange={(e) => setEditingVendor({ ...editingVendor, kotaTtd: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Surat</label>
                  <input
                    type="text"
                    value={editingVendor.kodeSurat}
                    onChange={(e) => setEditingVendor({ ...editingVendor, kodeSurat: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Lengkap</label>
                <input
                  type="text"
                  value={editingVendor.alamat}
                  onChange={(e) => setEditingVendor({ ...editingVendor, alamat: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Bank</label>
                  <input
                    type="text"
                    value={editingVendor.namaBank}
                    onChange={(e) => setEditingVendor({ ...editingVendor, namaBank: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Rekening</label>
                  <input
                    type="text"
                    value={editingVendor.noRekening}
                    onChange={(e) => setEditingVendor({ ...editingVendor, noRekening: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Atas Nama Rekening</label>
                  <input
                    type="text"
                    value={editingVendor.atasNamaRekening}
                    onChange={(e) => setEditingVendor({ ...editingVendor, atasNamaRekening: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Harga Satuan (Rp)</label>
                  <input
                    type="number"
                    value={editingVendor.hargaSatuan}
                    onChange={(e) => setEditingVendor({ ...editingVendor, hargaSatuan: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">PPN (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editingVendor.ppnPersen}
                    onChange={(e) => setEditingVendor({ ...editingVendor, ppnPersen: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">PPh (%)</label>
                  <input
                    type="number"
                    step="0.05"
                    value={editingVendor.pphPersen}
                    onChange={(e) => setEditingVendor({ ...editingVendor, pphPersen: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-2">
                <div className="p-3 border border-slate-200 rounded-lg space-y-2">
                  <div className="text-xs font-semibold text-slate-700">Logo Perusahaan</div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Logo</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleUploadAsset(e.target.files?.[0], 'logoUrl', 'logo')}
                    />
                  </label>
                </div>
                <div className="p-3 border border-slate-200 rounded-lg space-y-2">
                  <div className="text-xs font-semibold text-slate-700">TTD &amp; Stempel Digital</div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload TTD/Stempel</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleUploadAsset(e.target.files?.[0], 'ttdStempelUrl', 'ttd')}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingVendor(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan Perusahaan</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Master RAB Modal */}
      {showRabModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => setShowRabModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Pengaturan Master Bobot RAB Pekerjaan Huntara</h3>
              <button
                type="button"
                onClick={() => setShowRabModal(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2 px-2 w-10">No</th>
                    <th className="py-2 px-2 text-left">Uraian Pekerjaan</th>
                    <th className="py-2 px-2 text-right w-20">Bobot %</th>
                    <th className="py-2 px-2 text-right w-20">Tahap 50%</th>
                    <th className="py-2 px-2 text-right w-20">Tahap 100%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rabDraft.map((item, idx) => (
                    <tr key={item.no}>
                      <td className="py-2 px-2 text-center font-mono">{item.no}</td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={item.uraian}
                          onChange={(e) => {
                            const next = [...rabDraft];
                            next[idx] = { ...item, uraian: e.target.value };
                            setRabDraft(next);
                          }}
                          className="w-full px-2 py-1 border border-slate-200 rounded"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="0.01"
                          value={item.bobot}
                          onChange={(e) => {
                            const next = [...rabDraft];
                            next[idx] = { ...item, bobot: Number(e.target.value) };
                            setRabDraft(next);
                          }}
                          className="w-full px-2 py-1 text-right font-mono border border-slate-200 rounded"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="0.01"
                          value={item.p50}
                          onChange={(e) => {
                            const next = [...rabDraft];
                            next[idx] = { ...item, p50: Number(e.target.value) };
                            setRabDraft(next);
                          }}
                          className="w-full px-2 py-1 text-right font-mono border border-slate-200 rounded"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="0.01"
                          value={item.p100}
                          onChange={(e) => {
                            const next = [...rabDraft];
                            next[idx] = { ...item, p100: Number(e.target.value) };
                            setRabDraft(next);
                          }}
                          className="w-full px-2 py-1 text-right font-mono border border-slate-200 rounded"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRabModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveRab}
                className="px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer"
              >
                Simpan Master RAB
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
