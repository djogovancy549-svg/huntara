import React, { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Edit3,
  ExternalLink,
  FileText,
  Plus,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-react';
import { DOC_SLOTS, Unit, Vendor } from '../types/huntara';

interface UnitsViewProps {
  units: Unit[];
  vendors: Vendor[];
  selectedVendorId: string;
  initialFilterKecamatan?: string;
  initialFilterDesa?: string;
  onOpenQuickPhoto: (unitId: string) => void;
  onOpenEditUnit: (unit: Unit | null) => void;
  onQuickSetProgress: (unitId: string, progres: number) => void;
  onSyncSingleUnitToSheet: (unit: Unit) => Promise<void>;
  onPrintSingleUnit: (unitId: string) => void;
  onOpenBulkImport: () => void;
}

export const UnitsView: React.FC<UnitsViewProps> = ({
  units,
  vendors,
  selectedVendorId,
  initialFilterKecamatan = 'ALL',
  initialFilterDesa = 'ALL',
  onOpenQuickPhoto,
  onOpenEditUnit,
  onQuickSetProgress,
  onSyncSingleUnitToSheet,
  onPrintSingleUnit,
  onOpenBulkImport,
}) => {
  const [search, setSearch] = useState('');
  const [kecamatan, setKecamatan] = useState(initialFilterKecamatan);
  const [desa, setDesa] = useState(initialFilterDesa);
  const [progresFilter, setProgresFilter] = useState<'ALL' | '0' | '50' | '100'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'BELUM_DITAGIHKAN' | 'DIAJUKAN' | 'CAIR'>('ALL');
  const [batalFilter, setBatalFilter] = useState<'AKTIF' | 'ALL' | 'BATAL'>('AKTIF');
  const [syncingUnitId, setSyncingUnitId] = useState<string | null>(null);

  const kecamatanList = useMemo(
    () => Array.from(new Set(units.map((u) => u.kecamatan).filter(Boolean))).sort(),
    [units]
  );

  const desaList = useMemo(() => {
    const base = kecamatan === 'ALL' ? units : units.filter((u) => u.kecamatan === kecamatan);
    return Array.from(new Set(base.map((u) => u.desa).filter(Boolean))).sort();
  }, [units, kecamatan]);

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return units.filter((u) => {
      if (batalFilter === 'AKTIF' && u.batal) return false;
      if (batalFilter === 'BATAL' && !u.batal) return false;
      if (kecamatan !== 'ALL' && u.kecamatan !== kecamatan) return false;
      if (desa !== 'ALL' && u.desa !== desa) return false;
      if (progresFilter === '0' && Number(u.progres) >= 50) return false;
      if (progresFilter === '50' && (Number(u.progres) < 50 || Number(u.progres) >= 100)) return false;
      if (progresFilter === '100' && Number(u.progres) !== 100) return false;
      if (statusFilter !== 'ALL' && u.statusTagihan !== statusFilter) return false;
      if (q) {
        const hay = `${u.id} ${u.noBnba} ${u.nama} ${u.nik} ${u.desa} ${u.kecamatan} ${u.rt}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [units, batalFilter, kecamatan, desa, progresFilter, statusFilter, search]);

  const getVendorName = (vendorId: string) =>
    vendors.find((v) => v.id === vendorId)?.nama || vendorId;

  const countPhotosForStage = (u: Unit, stage: '0%' | '50%' | '100%') => {
    const keys = DOC_SLOTS.filter((s) => s.stage === stage).map((s) => s.key);
    return keys.filter((k) => Boolean(u[k])).length;
  };

  const handleSyncClick = async (u: Unit) => {
    setSyncingUnitId(u.id);
    try {
      await onSyncSingleUnitToSheet(u);
    } finally {
      setSyncingUnitId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter & Actions Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Daftar Penerima Manfaat (BNBA)</h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              Menampilkan {filteredUnits.length} dari {units.length} unit tercatat
              {selectedVendorId !== 'ALL' ? ` · ${getVendorName(selectedVendorId)}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenBulkImport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import Massal BNBA</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenEditUnit(null)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Penerima</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, ID unit, No BNBA, NIK, atau desa..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
            />
          </div>

          <select
            value={kecamatan}
            onChange={(e) => {
              setKecamatan(e.target.value);
              setDesa('ALL');
            }}
            className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30"
          >
            <option value="ALL">Semua Kecamatan</option>
            {kecamatanList.map((k) => (
              <option key={k} value={k}>
                Kec. {k}
              </option>
            ))}
          </select>

          <select
            value={desa}
            onChange={(e) => setDesa(e.target.value)}
            className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30"
          >
            <option value="ALL">Semua Desa</option>
            {desaList.map((d) => (
              <option key={d} value={d}>
                Desa {d}
              </option>
            ))}
          </select>

          <select
            value={progresFilter}
            onChange={(e) => setProgresFilter(e.target.value as 'ALL' | '0' | '50' | '100')}
            className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30"
          >
            <option value="ALL">Semua Progres</option>
            <option value="0">0% (Awal)</option>
            <option value="50">50% (Struktur)</option>
            <option value="100">100% (Selesai)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | 'BELUM_DITAGIHKAN' | 'DIAJUKAN' | 'CAIR')
            }
            className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30"
          >
            <option value="ALL">Semua Tagihan</option>
            <option value="BELUM_DITAGIHKAN">Belum Ditagihkan</option>
            <option value="DIAJUKAN">Sudah Diajukan</option>
            <option value="CAIR">Sudah Cair</option>
          </select>
        </div>

        {/* Segmented Active/Batal Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'AKTIF', label: 'Unit Aktif' },
                { id: 'ALL', label: 'Semua Status' },
                { id: 'BATAL', label: 'Unit Batal' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBatalFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  batalFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {(kecamatan !== 'ALL' || desa !== 'ALL' || progresFilter !== 'ALL' || statusFilter !== 'ALL' || search) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setKecamatan('ALL');
                setDesa('ALL');
                setProgresFilter('ALL');
                setStatusFilter('ALL');
              }}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 underline cursor-pointer"
            >
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* Main High-Density BNBA Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-3 w-20">BNBA</th>
                <th className="py-3 px-3">Penerima &amp; Lokasi</th>
                <th className="py-3 px-3">Progres Fisik</th>
                <th className="py-3 px-3">Foto 0% / 50% / 100%</th>
                <th className="py-3 px-3">Status Tagihan</th>
                <th className="py-3 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredUnits.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-sm text-slate-500">
                    Tidak ada penerima BNBA yang cocok dengan kriteria pencarian.
                  </td>
                </tr>
              ) : (
                filteredUnits.map((u) => {
                  const c0 = countPhotosForStage(u, '0%');
                  const c50 = countPhotosForStage(u, '50%');
                  const c100 = countPhotosForStage(u, '100%');
                  const prog = Number(u.progres) || 0;

                  return (
                    <tr
                      key={u.id}
                      className={`hover:bg-slate-50/90 transition-colors ${u.batal ? 'opacity-60 bg-slate-50' : ''}`}
                    >
                      <td className="py-2.5 px-3 align-top">
                        <div className="font-mono font-semibold text-slate-900 tabular-nums">#{u.noBnba}</div>
                        <div className="font-mono text-[11px] text-slate-500">{u.id}</div>
                      </td>

                      <td className="py-2.5 px-3 align-top">
                        <div className="font-semibold text-slate-900">
                          {u.nama}
                          {u.batal ? (
                            <span className="ml-2 text-xs font-medium text-red-600">· Batal</span>
                          ) : null}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Desa {u.desa}, RT {u.rt || '-'} · Kec. {u.kecamatan}
                          {u.perubahanDenah ? ' · Perubahan Denah' : ''}
                        </div>
                        {u.folderDriveUrl && (
                          <a
                            href={u.folderDriveUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:underline mt-1"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Folder Drive</span>
                          </a>
                        )}
                      </td>

                      <td className="py-2.5 px-3 align-top">
                        <div className="flex items-center gap-2 min-w-[160px]">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                prog === 100
                                  ? 'bg-emerald-600'
                                  : prog >= 50
                                    ? 'bg-amber-500'
                                    : 'bg-slate-400'
                              }`}
                              style={{ width: `${prog}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 w-9 text-right">
                            {prog}%
                          </span>
                        </div>

                        <div className="flex items-center gap-1 mt-1.5">
                          {[0, 50, 100].map((val) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => onQuickSetProgress(u.id, val)}
                              className={`px-2 py-0.5 text-[11px] font-mono rounded border transition-colors cursor-pointer ${
                                prog === val
                                  ? 'bg-slate-900 text-white border-slate-900 font-semibold'
                                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                              }`}
                            >
                              {val}%
                            </button>
                          ))}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 align-top">
                        <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                          <span className={c0 > 0 ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
                            0%:{c0}/4
                          </span>
                          <span className="text-slate-300">/</span>
                          <span className={c50 > 0 ? 'text-amber-700 font-semibold' : 'text-slate-400'}>
                            50%:{c50}/4
                          </span>
                          <span className="text-slate-300">/</span>
                          <span className={c100 > 0 ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
                            100%:{c100}/4
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1">
                          Total {c0 + c50 + c100}/12 slot dokumentasi
                        </div>
                      </td>

                      <td className="py-2.5 px-3 align-top">
                        <div
                          className={`text-xs font-semibold ${
                            u.statusTagihan === 'CAIR'
                              ? 'text-emerald-700'
                              : u.statusTagihan === 'DIAJUKAN'
                                ? 'text-amber-700'
                                : prog === 100
                                  ? 'text-orange-700'
                                  : 'text-slate-500'
                          }`}
                        >
                          {u.statusTagihan === 'CAIR'
                            ? 'Sudah Cair'
                            : u.statusTagihan === 'DIAJUKAN'
                              ? 'Diajukan Batch'
                              : prog === 100
                                ? 'Siap Ditagihkan'
                                : 'Belum Ditagihkan'}
                        </div>
                        {u.tanggalUpdateSheet && (
                          <div className="text-[11px] text-slate-400 font-mono mt-0.5">{u.tanggalUpdateSheet}</div>
                        )}
                      </td>

                      <td className="py-2.5 px-3 align-top text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenQuickPhoto(u.id)}
                            title="Upload / Kamera Foto 0%, 50%, 100% + Kirim ke Google Sheet"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-white bg-sky-600 rounded-md hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>Foto</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSyncClick(u)}
                            disabled={syncingUnitId === u.id}
                            title="Sinkronkan progres & status unit ke Google Spreadsheet"
                            className="p-1.5 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {syncingUnitId === u.id ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => onPrintSingleUnit(u.id)}
                            title="Cetak Laporan Progres & Foto Unit Ini"
                            className="p-1.5 text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenEditUnit(u)}
                            title="Edit Data BNBA & Checklist"
                            className="p-1.5 text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
