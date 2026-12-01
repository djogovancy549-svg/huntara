import React, { useMemo, useState } from 'react';
import { Calculator, CheckSquare, FileText, Plus, Printer, Trash2, Users } from 'lucide-react';
import { AppSettings, Batch, Unit, Vendor } from '../types/huntara';
import {
  formatRupiah,
  generateAutoKuitansiNo,
  getTodayIndonesian,
  hitungKeuangan,
} from '../utils/formatters';

interface BatchesViewProps {
  units: Unit[];
  batches: Batch[];
  vendors: Vendor[];
  selectedVendorId: string;
  settings: AppSettings;
  onCreateBatch: (batch: Batch) => Promise<void>;
  onUpdateBatchStatus: (batchId: string, status: Batch['status']) => Promise<void>;
  onDeleteBatch: (batchId: string) => Promise<void>;
  onOpenPrintForBatch: (batchId: string) => void;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const BatchesView: React.FC<BatchesViewProps> = ({
  units,
  batches,
  vendors,
  selectedVendorId,
  settings,
  onCreateBatch,
  onUpdateBatchStatus,
  onDeleteBatch,
  onOpenPrintForBatch,
  onNotify,
}) => {
  const defaultVendor =
    (selectedVendorId === 'ALL' ? vendors[0] : vendors.find((v) => v.id === selectedVendorId)) || vendors[0];

  const [step, setStep] = useState<'vendor' | 'units' | 'calc' | 'list'>('vendor');
  const [vendorId, setVendorId] = useState(defaultVendor?.id || 'vendor-emka-utama');
  const [namaBatch, setNamaBatch] = useState(`Pencairan Gelondongan Tahap ${batches.length + 1}`);
  const [noInvoice, setNoInvoice] = useState(generateAutoKuitansiNo(defaultVendor, batches.length + 1));
  const [tglInvoice, setTglInvoice] = useState(getTodayIndonesian());
  const [noSpp, setNoSpp] = useState(`00${batches.length + 1}/${defaultVendor?.kodeSurat || 'EMKA'}/XI/2026`);
  const [tglSpp, setTglSpp] = useState(getTodayIndonesian());
  const [noSps, setNoSps] = useState(`0${batches.length + 1}/${defaultVendor?.kodeSurat || 'EMKA'}/SPS/XI/2026`);
  const [tglSps, setTglSps] = useState(getTodayIndonesian());
  const [tglCover, setTglCover] = useState(getTodayIndonesian());
  const [catatan, setCatatan] = useState('');

  const [filterDesa, setFilterDesa] = useState('ALL');
  const [only100, setOnly100] = useState(true);
  const [allowUnderMin, setAllowUnderMin] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pickNumbersText, setPickNumbersText] = useState('');
  const [taxMode, setTaxMode] = useState<'DPP' | 'DIRECT'>('DPP');

  const activeVendor = useMemo(
    () => vendors.find((v) => v.id === vendorId) || vendors[0],
    [vendors, vendorId]
  );

  const vendorUnits = useMemo(
    () => units.filter((u) => !u.batal && u.vendorId === vendorId),
    [units, vendorId]
  );

  const eligibleUnits = useMemo(() => {
    return vendorUnits.filter((u) => {
      if (u.statusTagihan !== 'BELUM_DITAGIHKAN') return false;
      if (only100 && Number(u.progres) !== 100) return false;
      if (filterDesa !== 'ALL' && u.desa !== filterDesa) return false;
      return true;
    });
  }, [vendorUnits, only100, filterDesa]);

  const desaOptions = useMemo(
    () => Array.from(new Set(vendorUnits.map((u) => u.desa).filter(Boolean))).sort(),
    [vendorUnits]
  );

  const fin = useMemo(
    () => hitungKeuangan(selectedIds.length, activeVendor, taxMode),
    [selectedIds.length, activeVendor, taxMode]
  );

  const toggleUnit = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleQuickPick = (count: number) => {
    const picked = eligibleUnits.slice(0, count).map((u) => u.id);
    setSelectedIds(picked);
    onNotify(`Memilih ${picked.length} unit siap tagih.`, 'info');
  };

  const handlePickByBnbaRange = () => {
    const tokens = pickNumbersText.split(',').map((s) => s.trim()).filter(Boolean);
    const targetNums = new Set<number>();
    for (const tok of tokens) {
      if (tok.includes('-')) {
        const [a, b] = tok.split('-').map((n) => parseInt(n.trim(), 10));
        if (!isNaN(a) && !isNaN(b)) {
          for (let i = Math.min(a, b); i <= Math.max(a, b); i++) targetNums.add(i);
        }
      } else {
        const n = parseInt(tok, 10);
        if (!isNaN(n)) targetNums.add(n);
      }
    }
    const matched = eligibleUnits.filter((u) => targetNums.has(u.noBnba)).map((u) => u.id);
    setSelectedIds(matched);
    onNotify(`Berhasil memilih ${matched.length} unit sesuai nomor BNBA.`, 'info');
  };

  const minReq = settings.minimalUnitTagihan || 10;

  const handleIssueBatch = async () => {
    if (selectedIds.length === 0) {
      onNotify('Pilih minimal 1 unit warga BNBA terlebih dahulu.', 'error');
      return;
    }
    if (!allowUnderMin && selectedIds.length < minReq) {
      onNotify(
        `Minimal pengajuan standar adalah ${minReq} unit (saat ini ${selectedIds.length} unit). Centang opsi "Izinkan di bawah ${minReq} unit" jika tetap ingin menerbitkan.`,
        'error'
      );
      return;
    }

    const batch: Batch = {
      id: `batch-${Date.now().toString(36)}`,
      vendorId,
      namaBatch,
      unitIds: selectedIds,
      jumlahUnit: selectedIds.length,
      hargaSatuan: fin.hargaSatuan,
      totalBruto: fin.totalBruto,
      dpp: fin.dpp,
      ppn: fin.ppn,
      pph: fin.pph,
      netto: fin.netto,
      noInvoice,
      tglInvoice,
      noSpp,
      tglSpp,
      noSps,
      tglSps,
      tglCoverDokumentasi: tglCover,
      catatan,
      status: 'DIAJUKAN',
      createdAt: new Date().toISOString(),
    };

    await onCreateBatch(batch);
    setSelectedIds([]);
    setStep('list');
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation Stepper */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'vendor', label: '1. Perusahaan & Nomor Surat', icon: FileText },
            { id: 'units', label: `2. Pilih Warga BNBA (${selectedIds.length})`, icon: Users },
            { id: 'calc', label: '3. Kalkulator & Terbitkan', icon: Calculator },
            { id: 'list', label: `4. Riwayat Batch (${batches.length})`, icon: CheckSquare },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = step === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setStep(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Step 1: Vendor & Nomor Surat */}
      {step === 'vendor' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">1. Identitas Kontraktor &amp; Penomoran Surat</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Nomor Invoice/Kuitansi, SPP, dan SPS akan terisi otomatis pada lembar cetak resmi.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kontraktor Pelaksana</label>
              <select
                value={vendorId}
                onChange={(e) => {
                  const vId = e.target.value;
                  setVendorId(vId);
                  setSelectedIds([]);
                  const v = vendors.find((x) => x.id === vId);
                  if (v) setNoInvoice(generateAutoKuitansiNo(v, batches.length + 1));
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nama} — {formatRupiah(v.hargaSatuan)}/unit
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Batch Pencairan</label>
              <input
                type="text"
                value={namaBatch}
                onChange={(e) => setNamaBatch(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Kuitansi / Invoice</label>
              <input
                type="text"
                value={noInvoice}
                onChange={(e) => setNoInvoice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Invoice</label>
              <input
                type="text"
                value={tglInvoice}
                onChange={(e) => setTglInvoice(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor SPP (Permohonan Pembayaran)</label>
              <input
                type="text"
                value={noSpp}
                onChange={(e) => setNoSpp(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal SPP</label>
              <input
                type="text"
                value={tglSpp}
                onChange={(e) => setTglSpp(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor SPS (Selesai Pekerjaan)</label>
              <input
                type="text"
                value={noSps}
                onChange={(e) => setNoSps(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Cover Dokumentasi</label>
              <input
                type="text"
                value={tglCover}
                onChange={(e) => setTglCover(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setStep('units')}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer"
            >
              Lanjut: Pilih Warga BNBA
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Pilih Warga BNBA */}
      {step === 'units' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  2. Pilih Penerima BNBA untuk Ditagihkan ({selectedIds.length} terpilih)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tersedia {eligibleUnits.length} unit belum ditagihkan untuk {activeVendor?.nama}.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickPick(10)}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Pilih 10 Unit
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds(eligibleUnits.map((u) => u.id))}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Pilih Semua ({eligibleUnits.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                >
                  Kosongkan
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                value={filterDesa}
                onChange={(e) => setFilterDesa(e.target.value)}
                className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="ALL">Semua Desa</option>
                {desaOptions.map((d) => (
                  <option key={d} value={d}>
                    Desa {d}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={only100}
                  onChange={(e) => setOnly100(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Hanya unit 100% selesai</span>
              </label>

              <div className="flex items-center gap-1.5 ml-auto">
                <input
                  type="text"
                  value={pickNumbersText}
                  onChange={(e) => setPickNumbersText(e.target.value)}
                  placeholder="Pilih No BNBA (mis: 1-10, 15)"
                  className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg w-48"
                />
                <button
                  type="button"
                  onClick={handlePickByBnbaRange}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Terapkan
                </button>
              </div>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
            {eligibleUnits.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Tidak ada unit yang memenuhi filter (pastikan progres unit sudah diset ke 100%).
              </div>
            ) : (
              eligibleUnits.map((u) => {
                const checked = selectedIds.includes(u.id);
                return (
                  <label
                    key={u.id}
                    className={`flex items-center justify-between px-5 py-3 cursor-pointer hover:bg-slate-50 ${
                      checked ? 'bg-orange-50/50' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleUnit(u.id)}
                        className="rounded border-slate-300 text-orange-600"
                      />
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          <span className="font-mono text-slate-500 mr-2">#{u.noBnba}</span>
                          {u.nama}
                        </div>
                        <div className="text-xs text-slate-500">
                          Desa {u.desa}, RT {u.rt} · Kec. {u.kecamatan}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                      {u.progres}%
                    </span>
                  </label>
                );
              })
            )}
          </div>

          <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep('vendor')}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
            >
              Kembali
            </button>
            <button
              type="button"
              onClick={() => setStep('calc')}
              className="px-5 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer"
            >
              Lanjut: Hitung Pajak &amp; Terbitkan ({selectedIds.length} Unit)
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Kalkulator & Terbitkan */}
      {step === 'calc' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">3. Kalkulator Tagihan &amp; Potongan Pajak</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeVendor?.nama} · {selectedIds.length} Unit BNBA terpilih
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setTaxMode('DPP')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  taxMode === 'DPP' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                DPP 100/111 (Standar)
              </button>
              <button
                type="button"
                onClick={() => setTaxMode('DIRECT')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  taxMode === 'DIRECT' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Langsung dari Bruto
              </button>
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-3 px-4 text-slate-600">Jumlah Unit &amp; Harga Satuan</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                    {fin.qty} unit × {formatRupiah(fin.hargaSatuan)}
                  </td>
                </tr>
                <tr className="bg-slate-50">
                  <td className="py-3 px-4 font-semibold text-slate-900">Nilai Bruto Kontrak (Sub Total)</td>
                  <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900">
                    {formatRupiah(fin.totalBruto)}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 text-slate-600">Dasar Pengenaan Pajak (DPP)</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {formatRupiah(fin.dpp)}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 text-slate-600">Potongan PPN ({fin.ppnPersen}%)</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">
                    - {formatRupiah(fin.ppn)}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 text-slate-600">Potongan PPh Final ({fin.pphPersen}%)</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">
                    - {formatRupiah(fin.pph)}
                  </td>
                </tr>
                <tr className="bg-slate-900 text-white">
                  <td className="py-3.5 px-4 font-bold">Total Netto Diterima Rekening</td>
                  <td className="py-3.5 px-4 text-right font-mono text-base font-bold tabular-nums">
                    {formatRupiah(fin.netto)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
            <strong>Terbilang Netto:</strong> <em>{fin.terbilangNetto}</em>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan Tambahan Batch (Opsional)</label>
            <input
              type="text"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Misal: Tahap I Desa Marapokot & Anakoli"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={allowUnderMin}
                onChange={(e) => setAllowUnderMin(e.target.checked)}
                className="rounded border-slate-300 text-orange-600"
              />
              <span>Izinkan terbit di bawah batas minimal ({minReq} unit)</span>
            </label>

            <button
              type="button"
              onClick={handleIssueBatch}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Terbitkan Batch Pencairan</span>
            </button>
          </div>
        </div>
      )}

      {/* Step 4: Riwayat Batch Terbit */}
      {step === 'list' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Riwayat Batch Pencairan Terbit</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik Cetak Paket Dokumen untuk membuka Invoice, SPP, SPS, dan Laporan Dokumentasi Batch
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStep('vendor')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Buat Batch Baru</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {batches.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Belum ada batch pencairan diterbitkan. Mulai dari tab 1 untuk membuat pengajuan termin baru.
              </div>
            ) : (
              batches.map((b) => {
                const v = vendors.find((x) => x.id === b.vendorId);
                return (
                  <div
                    key={b.id}
                    className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50"
                  >
                    <div className="space-y-1">
                      <div className="font-bold text-slate-900 text-sm">{b.namaBatch}</div>
                      <div className="text-xs text-slate-600">
                        {v?.nama || b.vendorId} · <span className="font-mono">{b.noInvoice}</span> ·{' '}
                        <strong className="font-mono tabular-nums">{b.jumlahUnit} unit</strong>
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        Bruto: {formatRupiah(b.totalBruto)} · Netto: {formatRupiah(b.netto)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        value={b.status}
                        onChange={(e) => onUpdateBatchStatus(b.id, e.target.value as Batch['status'])}
                        className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg"
                      >
                        <option value="DIAJUKAN">Diajukan</option>
                        <option value="VERIFIKASI">Verifikasi PPK</option>
                        <option value="CAIR">Sudah Cair</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => onOpenPrintForBatch(b.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Cetak Dokumen</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteBatch(b.id)}
                        title="Hapus Batch & kembalikan status unit"
                        className="p-2 text-red-600 hover:bg-red-50 border border-slate-200 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
