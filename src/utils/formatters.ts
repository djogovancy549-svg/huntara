import { Vendor } from '../types/huntara';

export function getTodayIndonesian(): string {
  const bulan = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  const d = new Date();
  return `${d.getDate()} ${bulan[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDateToIndo(dateStr: string): string {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-');
  if (parts.length === 3) {
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    const bulan = [
      'Januari',
      'Februari',
      'Maret',
      'April',
      'Mei',
      'Juni',
      'Juli',
      'Agustus',
      'September',
      'Oktober',
      'November',
      'Desember',
    ];
    if (!isNaN(y) && !isNaN(m) && !isNaN(d) && bulan[m]) {
      return `${d} ${bulan[m]} ${y}`;
    }
  }
  return String(dateStr);
}

export function generateAutoKuitansiNo(vendor?: Partial<Vendor> | null, seqNum = 1): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  const code = (vendor?.kodeSurat || 'EMKA').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const seq = String(seqNum).padStart(4, '0');
  return `${code}${seq}${mm}${yy}`;
}

export function formatNumber(num: number): string {
  const n = Math.round(Number(num) || 0);
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatNumberDot(num: number): string {
  const n = Math.round(Number(num) || 0);
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatRupiah(num: number): string {
  return `Rp ${formatNumberDot(num)}`;
}

export function toTitleCase(str: string): string {
  if (!str) return '';
  const romanNumerals = new Set(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']);
  const keepUpper = new Set(['RT', 'RW', 'KK', 'NIK', 'BNPB', 'SPK', 'SPP', 'SPS', 'BNBA', 'DSP', 'DTH', 'PPN', 'PPH']);
  return String(str).replace(/[A-Za-zÀ-ÿ0-9]+/g, (match) => {
    const upper = match.toUpperCase();
    if (romanNumerals.has(upper)) return upper;
    if (keepUpper.has(upper)) return upper;
    return match.charAt(0).toUpperCase() + match.slice(1).toLowerCase();
  });
}

function terbilangDasar(n: number): string {
  n = Math.floor(Math.abs(n));
  const angka = [
    '',
    'Satu',
    'Dua',
    'Tiga',
    'Empat',
    'Lima',
    'Enam',
    'Tujuh',
    'Delapan',
    'Sembilan',
    'Sepuluh',
    'Sebelas',
  ];
  if (n < 12) return angka[n];
  if (n < 20) return `${terbilangDasar(n - 10)} Belas`;
  if (n < 100) {
    return `${terbilangDasar(Math.floor(n / 10))} Puluh${n % 10 !== 0 ? ` ${terbilangDasar(n % 10)}` : ''}`;
  }
  if (n < 200) {
    return `Seratus${n - 100 !== 0 ? ` ${terbilangDasar(n - 100)}` : ''}`;
  }
  if (n < 1000) {
    return `${terbilangDasar(Math.floor(n / 100))} Ratus${n % 100 !== 0 ? ` ${terbilangDasar(n % 100)}` : ''}`;
  }
  if (n < 2000) {
    return `Seribu${n - 1000 !== 0 ? ` ${terbilangDasar(n - 1000)}` : ''}`;
  }
  if (n < 1000000) {
    return `${terbilangDasar(Math.floor(n / 1000))} Ribu${n % 1000 !== 0 ? ` ${terbilangDasar(n % 1000)}` : ''}`;
  }
  if (n < 1000000000) {
    return `${terbilangDasar(Math.floor(n / 1000000))} Juta${n % 1000000 !== 0 ? ` ${terbilangDasar(n % 1000000)}` : ''}`;
  }
  if (n < 1000000000000) {
    return `${terbilangDasar(Math.floor(n / 1000000000))} Miliar${
      n % 1000000000 !== 0 ? ` ${terbilangDasar(n % 1000000000)}` : ''
    }`;
  }
  return `${terbilangDasar(Math.floor(n / 1000000000000))} Triliun${
    n % 1000000000000 !== 0 ? ` ${terbilangDasar(n % 1000000000000)}` : ''
  }`;
}

export function terbilangAngka(n: number): string {
  if (!n || Number(n) === 0) return 'Nol';
  return terbilangDasar(n).replace(/\s+/g, ' ').trim();
}

export function terbilangRupiah(n: number): string {
  return `${terbilangAngka(n)} Rupiah`;
}

export interface FinancialBreakdown {
  qty: number;
  hargaSatuan: number;
  ppnPersen: number;
  pphPersen: number;
  totalBruto: number;
  dpp: number;
  ppn: number;
  pph: number;
  totalPotongan: number;
  netto: number;
  terbilangBruto: string;
  terbilangNetto: string;
  terbilangQty: string;
}

export function hitungKeuangan(
  jumlahUnit: number,
  vendor?: Partial<Vendor> | null,
  taxMode: 'DPP' | 'DIRECT' = 'DPP'
): FinancialBreakdown {
  const qty = Number(jumlahUnit) || 0;
  const hargaSatuan = Number(vendor?.hargaSatuan) || 33998000;
  const ppnPersen = Number(vendor?.ppnPersen ?? 11);
  const pphPersen = Number(vendor?.pphPersen ?? 1.5);

  const totalBruto = qty * hargaSatuan;
  const dpp = taxMode === 'DIRECT' ? totalBruto : totalBruto * (100 / (100 + ppnPersen));
  const ppnExact = dpp * (ppnPersen / 100);
  const pphExact = dpp * (pphPersen / 100);
  const ppn = Math.round(ppnExact);
  const pph = Math.round(pphExact);
  const netto = Math.round(totalBruto - ppnExact - pphExact);

  return {
    qty,
    hargaSatuan,
    ppnPersen,
    pphPersen,
    totalBruto,
    dpp,
    ppn,
    pph,
    totalPotongan: ppn + pph,
    netto,
    terbilangBruto: terbilangRupiah(totalBruto),
    terbilangNetto: terbilangRupiah(netto),
    terbilangQty: terbilangAngka(qty),
  };
}

export function normalizeDriveImageUrl(rawUrl: unknown): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const val = rawUrl.trim();
  if (!val || val === 'Lihat Foto') return '';
  if (val.startsWith('data:image/') || val.startsWith('/uploads/') || val.startsWith('/assets/')) {
    return val;
  }
  const driveMatch = val.match(/\/d\/([a-zA-Z0-9_-]+)/) || val.match(/id=([a-zA-Z0-9_-]+)/);
  if (driveMatch && driveMatch[1]) {
    return `https://lh3.googleusercontent.com/d/${driveMatch[1]}`;
  }
  return val;
}

export function extractDriveFolderId(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/) || trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (match && match[1]) return match[1];
  return trimmed;
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) return match[1];
  return trimmed;
}

export const DEFAULT_DRIVE_FOLDER_ID = '18xvP9x6zhZZCZjjbmQNgyA5N4ZXIC9vj';

export const GOOGLE_APPS_SCRIPT_CODE = `/**
 * ==============================================================================
 * SISTEM INFORMASI MANAJEMEN HUNTARA BNPB - PROV. NTT
 * SCRIPT JEMBATAN WEBHOOK (GOOGLE APPS SCRIPT)
 * TARGET FOLDER DRIVE: https://drive.google.com/drive/folders/18xvP9x6zhZZCZjjbmQNgyA5N4ZXIC9vj
 * ==============================================================================
 */

const MAIN_FOLDER_ID = "18xvP9x6zhZZCZjjbmQNgyA5N4ZXIC9vj";
const MAIN_FOLDER_NAME = "DOKUMENTASI_SIM_HUNTARA_BNPB_NTT";
const SHEET_NAME = "DATABASE_SIM_HUNTARA_NTT";

function getTargetRootFolder() {
  try {
    if (MAIN_FOLDER_ID) {
      return DriveApp.getFolderById(MAIN_FOLDER_ID);
    }
  } catch (e) {}
  return getOrCreateFolder(DriveApp.getRootFolder(), MAIN_FOLDER_NAME);
}

function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
    const data = sheet.getDataRange().getValues();
    const headers = data[0];
    const rows = [];

    const formulas = sheet.getDataRange().getFormulas();
    for (let i = 1; i < data.length; i++) {
      const row = {};
      for (let j = 0; j < headers.length; j++) {
        let val = data[i][j];
        const form = formulas[i] ? formulas[i][j] : '';
        if (form && typeof form === 'string' && form.startsWith('=')) {
          const matchLink = form.match(/(https?:\\/\\/[^"';\\s)]+)/i);
          if (matchLink && matchLink[1]) {
            val = matchLink[1];
          }
        }
        row[headers[j]] = val;
      }
      rows.push(row);
    }

    return ContentService.createTextOutput(JSON.stringify({
      status: "success",
      total: rows.length,
      data: rows
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  try {
    let payload;
    if (e.postData && e.postData.contents) {
      payload = JSON.parse(e.postData.contents);
    } else {
      payload = e.parameter;
    }

    const action = payload.action || "upload_photo";
    if (action === "upload_photo") {
      return handlePhotoUpload(payload);
    } else if (action === "sync_unit") {
      return handleUnitSync(payload);
    }

    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: "Action tidak dikenal"
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}`;
