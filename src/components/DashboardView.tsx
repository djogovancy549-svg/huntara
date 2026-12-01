import React, { useMemo } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  CloudDownload,
  FileSpreadsheet,
  FolderOpen,
  Hammer,
  MapPin,
  Receipt,
  RefreshCw,
} from 'lucide-react';
import { ActiveTab, Batch, Unit, Vendor } from '../types/huntara';
import { formatRupiah, hitungKeuangan } from '../utils/formatters';

interface DashboardViewProps {
  units: Unit[];
  batches: Batch[];
  vendors: Vendor[];
  selectedVendorId: string;
  webhookUrl: string;
  lastSheetSync: string | null;
  isPullingSheets: boolean;
  onPullSheets: () => void;
  onSwitchTab: (tab: ActiveTab) => void;
  onFilterByDesa: (kecamatan: string, desa: string) => void;
  onQuickDemo100: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  units,
  batches,
  vendors,
  selectedVendorId,
  webhookUrl,
  lastSheetSync,
  isPullingSheets,
  onPullSheets,
  onSwitchTab,
  onFilterByDesa,
  onQuickDemo100,
}) => {
  const activeVendor = useMemo(
    () => (selectedVendorId === 'ALL' ? vendors[0] : vendors.find((v) => v.id === selectedVendorId)) || vendors[0],
    [selectedVendorId, vendors]
  );

  const stats = useMemo(() => {
    const active = units.filter((u) => !u.batal);
    const batal = units.filter((u) => u.batal);
    const p100 = active.filter((u) => Number(u.progres) === 100);
    const p50 = active.filter((u) => Number(u.progres) >= 50 && Number(u.progres) < 100);
    const p0 = active.filter((u) => Number(u.progres) < 50);
    const siapTagih = p100.filter((u) => u.statusTagihan === 'BELUM_DITAGIHKAN');
    const sudahDiajukan = active.filter((u) => u.statusTagihan === 'DIAJUKAN');
    const sudahCair = active.filter((u) => u.statusTagihan === 'CAIR');
    const withPhotos = active.filter(
      (u) => Boolean(u.foto0 || u.foto50 || u.foto100_1 || u.foto100_2 || u.foto100_3)
    );
    const withDriveFolder = active.filter((u) => Boolean(u.folderDriveUrl));

    const totalProgresAvg =
      active.length > 0
        ? Math.round(active.reduce((acc, u) => acc + (Number(u.progres) || 0), 0) / active.length)
        : 0;

    const estimasiSiapTagih = hitungKeuangan(siapTagih.length, activeVendor);
    const estimasiTotalKontrak = hitungKeuangan(active.length, activeVendor);

    return {
      total: units.length,
      activeCount: active.length,
      batalCount: batal.length,
      p100Count: p100.length,
      p50Count: p50.length,
      p0Count: p0.length,
      siapTagihCount: siapTagih.length,
      sudahDiajukanCount: sudahDiajukan.length,
      sudahCairCount: sudahCair.length,
      withPhotosCount: withPhotos.length,
      withDriveFolderCount: withDriveFolder.length,
      totalProgresAvg,
      estimasiSiapTagih,
      estimasiTotalKontrak,
    };
  }, [units, activeVendor]);

  const desaBreakdown = useMemo(() => {
    const map = new Map<
      string,
      {
        kecamatan: string;
        desa: string;
        total: number;
        batal: number;
        p0: number;
        p50: number;
        p100: number;
        siapTagih: number;
        avgProgres: number;
      }
    >();

    for (const u of units) {
      const kec = u.kecamatan || 'Lainnya';
      const desa = u.desa || 'Umum';
      const key = `${kec}::${desa}`;
      const existing = map.get(key) || {
        kecamatan: kec,
        desa,
        total: 0,
        batal: 0,
        p0: 0,
        p50: 0,
        p100: 0,
        siapTagih: 0,
        avgProgres: 0,
      };

      if (u.batal) {
        existing.batal += 1;
      } else {
        existing.total += 1;
        const prog = Number(u.progres) || 0;
        if (prog === 100) {
          existing.p100 += 1;
          if (u.statusTagihan === 'BELUM_DITAGIHKAN') existing.siapTagih += 1;
        } else if (prog >= 50) {
          existing.p50 += 1;
        } else {
          existing.p0 += 1;
        }
        existing.avgProgres += prog;
      }
      map.set(key, existing);
    }

    return Array.from(map.values())
      .map((row) => ({
        ...row,
        avgProgres: row.total > 0 ? Math.round(row.avgProgres / row.total) : 0,
      }))
      .sort((a, b) => a.kecamatan.localeCompare(b.kecamatan) || a.desa.localeCompare(b.desa));
  }, [units]);

  return (
    <div className="space-y-6">
      {/* Top Hero / Executive Overview Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <div className="text-xs font-medium text-slate-500">
              Program Percepatan Huntara BNPB · Provinsi Nusa Tenggara Timur
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {selectedVendorId === 'ALL'
                ? 'Konsolidasi Seluruh Kontraktor Pelaksana'
                : activeVendor?.nama || 'Kontraktor Pelaksana'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Pantau realisasi fisik lapangan (0%, 50%, 100%), kelengkapan foto dokumentasi geotagging Google Drive,
              serta kesiapan batch pengajuan termin pencairan dana BNBA.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onPullSheets}
              disabled={isPullingSheets}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isPullingSheets ? 'animate-spin' : ''}`} />
              <span>{isPullingSheets ? 'Menarik Spreadsheet...' : 'Tarik Data Google Sheet'}</span>
            </button>
            <button
              type="button"
              onClick={() => onSwitchTab('batches')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Receipt className="w-4 h-4" />
              <span>Ajukan Pencairan ({stats.siapTagihCount} Unit)</span>
            </button>
          </div>
        </div>

        {/* 5-Column KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mt-6 pt-6 border-t border-slate-100">
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500 font-medium">Total BNBA Aktif</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 tabular-nums">{stats.activeCount}</span>
              <span className="text-xs text-slate-500 tabular-nums">
                unit {stats.batalCount > 0 ? `(${stats.batalCount} batal)` : ''}
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-600 tabular-nums">
              Rata-rata fisik: <strong className="text-slate-900">{stats.totalProgresAvg}%</strong>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500 font-medium">Selesai Fisik 100%</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-emerald-700 tabular-nums">{stats.p100Count}</span>
              <span className="text-xs text-emerald-700 tabular-nums">
                {stats.activeCount > 0 ? `${Math.round((stats.p100Count / stats.activeCount) * 100)}%` : '0%'}
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-600 tabular-nums">
              Siap tagih: <strong className="text-emerald-700">{stats.siapTagihCount} unit</strong>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500 font-medium">Tahap Struktur 50%</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-amber-700 tabular-nums">{stats.p50Count}</span>
              <span className="text-xs text-slate-500">unit</span>
            </div>
            <div className="mt-2 text-xs text-slate-600 tabular-nums">
              Kondisi awal 0%: <strong className="text-slate-800">{stats.p0Count} unit</strong>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500 font-medium">Dokumentasi Foto</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 tabular-nums">{stats.withPhotosCount}</span>
              <span className="text-xs text-slate-500 tabular-nums">/ {stats.activeCount} unit</span>
            </div>
            <div className="mt-2 text-xs text-slate-600 tabular-nums">
              Folder Drive: <strong className="text-slate-800">{stats.withDriveFolderCount} terhubung</strong>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-900 text-white col-span-2 sm:col-span-1">
            <div className="text-xs text-slate-300 font-medium">Potensi Tagih Netto</div>
            <div className="mt-1.5 text-xl font-bold tabular-nums text-white truncate">
              {formatRupiah(stats.estimasiSiapTagih.netto)}
            </div>
            <div className="mt-2 text-xs text-slate-300 tabular-nums">
              Bruto: {formatRupiah(stats.estimasiSiapTagih.totalBruto)}
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid: Wilayah Breakdown & Google Sheets Sync */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Table: Rekapitulasi per Desa & Kecamatan */}
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Rekapitulasi Progres per Wilayah Desa</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik baris desa untuk membuka daftar penerima BNBA dan mengunggah foto dokumentasi
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSwitchTab('units')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-700 hover:text-orange-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Lihat Semua BNBA</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Desa / Kecamatan</th>
                  <th className="py-2.5 px-3 text-right">Aktif</th>
                  <th className="py-2.5 px-3 text-right">0%</th>
                  <th className="py-2.5 px-3 text-right">50%</th>
                  <th className="py-2.5 px-3 text-right">100%</th>
                  <th className="py-2.5 px-3 text-right">Siap Tagih</th>
                  <th className="py-2.5 px-4 w-40">Capaian Fisik</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {desaBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                      Belum ada data unit BNBA untuk filter vendor ini.
                    </td>
                  </tr>
                ) : (
                  desaBreakdown.map((row) => (
                    <tr
                      key={`${row.kecamatan}-${row.desa}`}
                      onClick={() => onFilterByDesa(row.kecamatan, row.desa)}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{row.desa}</span>
                        </div>
                        <div className="text-xs text-slate-500 pl-5">
                          Kec. {row.kecamatan}
                          {row.batal > 0 ? ` · ${row.batal} batal` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">{row.total}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">{row.p0}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700 font-medium">
                        {row.p50}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                        {row.p100}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-orange-700 font-semibold">
                        {row.siapTagih}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                row.avgProgres === 100
                                  ? 'bg-emerald-600'
                                  : row.avgProgres >= 50
                                    ? 'bg-amber-500'
                                    : 'bg-slate-400'
                              }`}
                              style={{ width: `${row.avgProgres}%` }}
                            />
                          </div>
                          <span className="text-xs font-mono tabular-nums text-slate-700 w-9 text-right">
                            {row.avgProgres}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Google Sheets Integration & Quick Tools */}
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Koneksi Google Spreadsheet</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Webhook Apps Script untuk sinkronisasi BNBA &amp; folder Google Drive
                </p>
              </div>
              <FileSpreadsheet className="w-5 h-5 text-emerald-700 shrink-0" />
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
              <div className="text-xs font-medium text-slate-600">Endpoint Web App Aktif</div>
              <div className="text-xs font-mono text-slate-800 break-all line-clamp-2">
                {webhookUrl || 'Belum dikonfigurasi'}
              </div>
              <div className="text-xs text-slate-500 pt-1">
                Sinkron terakhir: {lastSheetSync ? lastSheetSync : 'Belum ditarik sesi ini'}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={onPullSheets}
                disabled={isPullingSheets}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors cursor-pointer disabled:opacity-60"
              >
                <CloudDownload className="w-4 h-4" />
                <span>{isPullingSheets ? 'Mengambil Data...' : 'Tarik Foto & Progres Terbaru'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSwitchTab('sheets')}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <FolderOpen className="w-4 h-4" />
                <span>Buka Explorer &amp; Pengaturan Sheet</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Ringkasan Administrasi &amp; Batch</h2>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-slate-600 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-slate-400" />
                  <span>Harga Satuan Kontrak</span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {formatRupiah(activeVendor?.hargaSatuan || 33998000)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-slate-600 flex items-center gap-2">
                  <Hammer className="w-4 h-4 text-slate-400" />
                  <span>Batch Pencairan Terbit</span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">{batches.length} batch</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-slate-600 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-slate-400" />
                  <span>Unit Sudah Diajukan / Cair</span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {stats.sudahDiajukanCount + stats.sudahCairCount} unit
                </span>
              </div>
            </div>

            <div className="pt-1 flex flex-col gap-2">
              <button
                type="button"
                onClick={onQuickDemo100}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <span>Simulasi Quick Demo: Set 12 Unit Selesai 100%</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
