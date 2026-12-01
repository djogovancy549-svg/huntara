import React, { useMemo } from 'react';
import { CloudDownload, FileSpreadsheet, FolderOpen, MapPin, Receipt, RefreshCw } from 'lucide-react';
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

/* ---------- Helper & komponen kecil ---------- */

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2';

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);

const progressTone = (v: number) => (v === 100 ? 'bg-emerald-600' : v >= 50 ? 'bg-amber-500' : 'bg-slate-400');

interface Segment {
  label: string;
  value: number;
  tone: string;
}

const SegmentedBar: React.FC<{ title: string; total: number; segments: Segment[] }> = ({
  title,
  total,
  segments,
}) => (
  <div>
    <div className="flex items-baseline justify-between gap-3">
      <h3 className="text-sm font-medium text-slate-900">{title}</h3>
      <span className="text-xs tabular-nums text-slate-500">{total} unit aktif</span>
    </div>
    <div
      className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-slate-100"
      role="img"
      aria-label={`${title}: ${segments.map((s) => `${s.label} ${s.value}`).join(', ')}`}
    >
      {segments.map(
        (s) =>
          s.value > 0 && (
            <div
              key={s.label}
              className={s.tone}
              style={{ width: `${total > 0 ? (s.value / total) * 100 : 0}%` }}
            />
          )
      )}
    </div>
    <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
      {segments.map((s) => (
        <li key={s.label} className="flex items-start gap-2">
          <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${s.tone}`} aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-xs leading-tight text-slate-500">{s.label}</div>
            <div className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">{s.value}</div>
          </div>
        </li>
      ))}
    </ul>
  </div>
);

const Metric: React.FC<{ label: string; value: React.ReactNode; note: React.ReactNode }> = ({
  label,
  value,
  note,
}) => (
  <div className="bg-white px-5 py-4">
    <div className="text-xs font-medium text-slate-500">{label}</div>
    <div className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{value}</div>
    <div className="mt-1 text-xs tabular-nums text-slate-500">{note}</div>
  </div>
);

const Row: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="flex items-center justify-between gap-4 py-2.5">
    <dt className="text-slate-600">{label}</dt>
    <dd className="text-right font-medium tabular-nums text-slate-900">{value}</dd>
  </div>
);

/* ---------- Komponen utama ---------- */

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
      belumSelesaiCount: Math.max(0, active.length - sudahCair.length - sudahDiajukan.length - siapTagih.length),
      withPhotosCount: withPhotos.length,
      withDriveFolderCount: withDriveFolder.length,
      totalProgresAvg,
      estimasiSiapTagih: hitungKeuangan(siapTagih.length, activeVendor),
      estimasiTotalKontrak: hitungKeuangan(active.length, activeVendor),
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

  const hargaSatuan = activeVendor?.hargaSatuan || 33998000;

  return (
    <div className="space-y-6">
      {/* Header halaman */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-sm text-slate-500">
            Program Percepatan Huntara BNPB, Provinsi Nusa Tenggara Timur
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            {selectedVendorId === 'ALL'
              ? 'Konsolidasi seluruh kontraktor pelaksana'
              : activeVendor?.nama || 'Kontraktor pelaksana'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Pantau realisasi fisik di lapangan, kelengkapan foto dokumentasi, dan kesiapan pengajuan termin
            pencairan dana BNBA.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onPullSheets}
            disabled={isPullingSheets}
            className={`inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS}`}
          >
            <RefreshCw className={`h-4 w-4 ${isPullingSheets ? 'animate-spin' : ''}`} />
            <span>{isPullingSheets ? 'Menarik data...' : 'Tarik data Google Sheet'}</span>
          </button>
          <button
            type="button"
            onClick={() => onSwitchTab('batches')}
            className={`inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-md bg-orange-600 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-orange-700 ${FOCUS}`}
          >
            <Receipt className="h-4 w-4" />
            <span>Ajukan pencairan ({stats.siapTagihCount} unit)</span>
          </button>
        </div>
      </header>

      {/* Ringkasan utama: sebaran progres, alur penagihan, dan nilai tagih */}
      <section
        aria-label="Ringkasan progres dan penagihan"
        className="grid grid-cols-1 gap-6 rounded-lg border border-slate-200 bg-white p-6 lg:grid-cols-3"
      >
        <div className="space-y-7 lg:col-span-2">
          <SegmentedBar
            title="Progres fisik"
            total={stats.activeCount}
            segments={[
              { label: 'Selesai 100%', value: stats.p100Count, tone: 'bg-emerald-600' },
              { label: 'Tahap struktur (50–99%)', value: stats.p50Count, tone: 'bg-amber-500' },
              { label: 'Tahap awal (di bawah 50%)', value: stats.p0Count, tone: 'bg-slate-300' },
            ]}
          />
          <SegmentedBar
            title="Alur penagihan"
            total={stats.activeCount}
            segments={[
              { label: 'Sudah cair', value: stats.sudahCairCount, tone: 'bg-emerald-600' },
              { label: 'Sudah diajukan', value: stats.sudahDiajukanCount, tone: 'bg-sky-600' },
              { label: 'Siap ditagih', value: stats.siapTagihCount, tone: 'bg-orange-500' },
              { label: 'Belum selesai', value: stats.belumSelesaiCount, tone: 'bg-slate-300' },
            ]}
          />
        </div>

        <div className="rounded-lg bg-slate-900 p-5 text-white">
          <div className="text-sm text-slate-300">Potensi tagih netto</div>
          <div className="mt-1 break-words text-2xl font-semibold tabular-nums">
            {formatRupiah(stats.estimasiSiapTagih.netto)}
          </div>
          <div className="mt-0.5 text-xs text-slate-400">dari {stats.siapTagihCount} unit siap ditagih</div>
          <dl className="mt-5 space-y-2.5 border-t border-white/10 pt-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-400">Bruto siap tagih</dt>
              <dd className="tabular-nums">{formatRupiah(stats.estimasiSiapTagih.totalBruto)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-400">Bruto seluruh unit aktif</dt>
              <dd className="tabular-nums">{formatRupiah(stats.estimasiTotalKontrak.totalBruto)}</dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Indikator ringkas */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 lg:grid-cols-4">
        <Metric
          label="Total BNBA aktif"
          value={stats.activeCount}
          note={stats.batalCount > 0 ? `${stats.batalCount} unit dibatalkan` : 'Tidak ada pembatalan'}
        />
        <Metric
          label="Rata-rata capaian fisik"
          value={`${stats.totalProgresAvg}%`}
          note={`${pct(stats.p100Count, stats.activeCount)}% unit sudah selesai`}
        />
        <Metric
          label="Unit berfoto dokumentasi"
          value={stats.withPhotosCount}
          note={`dari ${stats.activeCount} unit aktif`}
        />
        <Metric
          label="Folder Drive terhubung"
          value={stats.withDriveFolderCount}
          note={`dari ${stats.activeCount} unit aktif`}
        />
      </div>

      {/* Tabel wilayah dan panel samping */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Progres per desa</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Pilih satu desa untuk melihat daftar penerima BNBA dan mengunggah foto dokumentasi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSwitchTab('units')}
              className={`shrink-0 cursor-pointer whitespace-nowrap rounded text-sm font-medium text-orange-700 hover:text-orange-800 hover:underline ${FOCUS}`}
            >
              Lihat semua BNBA
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th scope="col" className="px-6 py-2.5">
                    Desa
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    Aktif
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    0%
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    50%
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    100%
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    Siap tagih
                  </th>
                  <th scope="col" className="w-44 px-6 py-2.5">
                    Capaian fisik
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {desaBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-sm text-slate-500">
                      Belum ada data unit BNBA untuk vendor ini. Tarik data dari Google Sheet untuk memuatnya.
                    </td>
                  </tr>
                ) : (
                  desaBreakdown.map((row) => (
                    <tr
                      key={`${row.kecamatan}-${row.desa}`}
                      tabIndex={0}
                      onClick={() => onFilterByDesa(row.kecamatan, row.desa)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onFilterByDesa(row.kecamatan, row.desa);
                        }
                      }}
                      className="cursor-pointer transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500"
                    >
                      <td className="px-6 py-3">
                        <div className="flex items-center gap-1.5 font-medium text-slate-900">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          <span>{row.desa}</span>
                        </div>
                        <div className="mt-0.5 pl-5 text-xs text-slate-500">
                          Kec. {row.kecamatan}
                          {row.batal > 0 && (
                            <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                              {row.batal} batal
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-900">{row.total}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-600">{row.p0}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-amber-700">{row.p50}</td>
                      <td className="px-3 py-3 text-right tabular-nums font-medium text-emerald-700">
                        {row.p100}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums font-medium text-orange-700">
                        {row.siapTagih}
                      </td>
                      <td className="px-6 py-3">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"
                            role="progressbar"
                            aria-valuenow={row.avgProgres}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`Capaian fisik desa ${row.desa}`}
                          >
                            <div
                              className={`h-full rounded-full ${progressTone(row.avgProgres)}`}
                              style={{ width: `${row.avgProgres}%` }}
                            />
                          </div>
                          <span className="w-9 text-right text-xs tabular-nums text-slate-700">
                            {row.avgProgres}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {desaBreakdown.length > 0 && (
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900">
                    <th scope="row" className="px-6 py-3 text-left">
                      Total
                    </th>
                    <td className="px-3 py-3 text-right tabular-nums">{stats.activeCount}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{stats.p0Count}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{stats.p50Count}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{stats.p100Count}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{stats.siapTagihCount}</td>
                    <td className="px-6 py-3 text-right text-xs tabular-nums text-slate-700">
                      Rata-rata {stats.totalProgresAvg}%
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>

        {/* Kolom kanan */}
        <div className="space-y-6">
          <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Koneksi Google Spreadsheet</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Sinkronisasi data BNBA dan folder Google Drive melalui Apps Script.
                </p>
              </div>
              <FileSpreadsheet className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
            </div>

            <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">Endpoint web app</span>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                    webhookUrl ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${webhookUrl ? 'bg-emerald-600' : 'bg-amber-500'}`}
                    aria-hidden="true"
                  />
                  {webhookUrl ? 'Terhubung' : 'Belum dikonfigurasi'}
                </span>
              </div>
              <div className="line-clamp-2 break-all font-mono text-xs text-slate-700">
                {webhookUrl || 'Atur endpoint di halaman pengaturan sheet.'}
              </div>
              <div className="text-xs text-slate-500">
                Sinkron terakhir: {lastSheetSync ? lastSheetSync : 'belum ada pada sesi ini'}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={onPullSheets}
                disabled={isPullingSheets}
                className={`inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS}`}
              >
                <CloudDownload className="h-4 w-4" />
                <span>{isPullingSheets ? 'Mengambil data...' : 'Tarik foto dan progres terbaru'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSwitchTab('sheets')}
                className={`inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 ${FOCUS}`}
              >
                <FolderOpen className="h-4 w-4" />
                <span>Buka explorer dan pengaturan sheet</span>
              </button>
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">Administrasi dan batch</h2>
            <dl className="mt-2 divide-y divide-slate-100 text-sm">
              <Row label="Harga satuan kontrak" value={formatRupiah(hargaSatuan)} />
              <Row label="Batch pencairan terbit" value={`${batches.length} batch`} />
              <Row
                label="Unit diajukan atau cair"
                value={`${stats.sudahDiajukanCount + stats.sudahCairCount} unit`}
              />
            </dl>

            <div className="mt-4 border-t border-slate-200 pt-4">
              <p className="text-xs text-slate-500">Khusus untuk demonstrasi aplikasi.</p>
              <button
                type="button"
                onClick={onQuickDemo100}
                className={`mt-2 w-full cursor-pointer rounded-md border border-dashed border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-slate-400 hover:bg-slate-50 ${FOCUS}`}
              >
                Set 12 unit selesai 100% (demo)
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};