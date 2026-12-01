import { DOC_SLOTS, DocSlotKey, GoogleSheetRow, Unit, Vendor } from '../types/huntara';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  modifiedTime?: string;
}

export interface DriveFolderInspection {
  folder: DriveFileItem;
  children: DriveFileItem[];
  spreadsheetsInFolder: DriveFileItem[];
  allSpreadsheets: DriveFileItem[];
}

const SHEET_HEADERS = [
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
  'PERUBAHAN_DENAH',
  'KETERANGAN_DENAH',
  'TANGGAL_UPDATE',
  'FOLDER_GOOGLE_DRIVE',
];

function colIndexToLetter(idxZeroBased: number): string {
  let n = idxZeroBased + 1;
  let col = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    col = String.fromCharCode(65 + rem) + col;
    n = Math.floor((n - 1) / 26);
  }
  return col;
}

function getSlotFilenameLabel(slotKey: DocSlotKey): string {
  const map: Record<DocSlotKey, string> = {
    foto0: '0_Depan',
    foto0_samping: '0_Samping',
    foto0_dalam: '0_Dalam',
    foto0_mck: '0_MCK',
    foto50: '50_Depan',
    foto50_samping: '50_Samping',
    foto50_dalam: '50_Dalam',
    foto50_mck: '50_MCK',
    foto100_1: '100_Depan',
    foto100_samping: '100_Samping',
    foto100_2: '100_Dalam',
    foto100_3: '100_MCK',
  };
  return map[slotKey] || slotKey;
}

async function driveJson<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers || {}),
    },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Google API Error (${res.status})`);
  }
  return data as T;
}

export async function inspectDriveFolder(
  folderId: string,
  accessToken: string
): Promise<DriveFolderInspection> {
  const folder = await driveJson<DriveFileItem>(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      folderId
    )}?fields=id,name,mimeType,webViewLink&supportsAllDrives=true`,
    accessToken
  );

  const childrenRes = await driveJson<{ files: DriveFileItem[] }>(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      `'${folderId}' in parents and trashed = false`
    )}&fields=files(id,name,mimeType,webViewLink,modifiedTime)&pageSize=100&orderBy=folder,name&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    accessToken
  );

  const sheetsRes = await driveJson<{ files: DriveFileItem[] }>(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      `mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`
    )}&fields=files(id,name,mimeType,webViewLink,modifiedTime)&pageSize=50&orderBy=modifiedTime desc&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    accessToken
  );

  const children = childrenRes.files || [];
  const spreadsheetsInFolder = children.filter(
    (f) => f.mimeType === 'application/vnd.google-apps.spreadsheet'
  );

  return {
    folder,
    children,
    spreadsheetsInFolder,
    allSpreadsheets: sheetsRes.files || [],
  };
}

async function getOrCreateSubfolder(
  parentId: string,
  folderName: string,
  accessToken: string
): Promise<DriveFileItem> {
  const safeName = folderName.replace(/'/g, "\\'");
  const q = `'${parentId}' in parents and name = '${safeName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const existing = await driveJson<{ files: DriveFileItem[] }>(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      q
    )}&fields=files(id,name,mimeType,webViewLink)&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    accessToken
  );

  if (existing.files && existing.files.length > 0) {
    return existing.files[0];
  }

  return driveJson<DriveFileItem>(
    `https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,webViewLink&supportsAllDrives=true`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [parentId],
      }),
    }
  );
}

export async function uploadPhotoToDriveFolder(
  rootFolderId: string,
  unit: Unit,
  slotKey: DocSlotKey,
  dataUrl: string,
  accessToken: string
): Promise<{
  fileId: string;
  fileUrl: string;
  directThumbnailUrl: string;
  unitFolderUrl: string;
}> {
  const desaFolder = await getOrCreateSubfolder(rootFolderId, unit.desa || 'Umum', accessToken);
  const safeUnitName = `${unit.id}_${(unit.nama || 'Unit').replace(/[^a-zA-Z0-9 ]/g, '').trim()}`;
  const unitFolder = await getOrCreateSubfolder(desaFolder.id, safeUnitName, accessToken);

  const match = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) throw new Error('Format gambar Base64 tidak valid.');

  const rawType = match[1].toLowerCase();
  const ext = rawType === 'jpeg' ? 'jpg' : rawType;
  const mimeType = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
  const binaryStr = atob(match[2]);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  const imageBlob = new Blob([bytes], { type: mimeType });

  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 15);
  const fileName = `${unit.id}_${getSlotFilenameLabel(slotKey)}_${stamp}.${ext}`;

  const metadata = {
    name: fileName,
    parents: [unitFolder.id],
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', imageBlob, fileName);

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink&supportsAllDrives=true',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    }
  );
  const uploaded = await uploadRes.json();
  if (!uploadRes.ok) {
    throw new Error(uploaded?.error?.message || 'Gagal mengunggah file ke Google Drive');
  }

  // Make file viewable by link so =IMAGE() and Sheet thumbnails render cleanly
  try {
    await fetch(
      `https://www.googleapis.com/drive/v3/files/${uploaded.id}/permissions?supportsAllDrives=true`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ role: 'reader', type: 'anyone' }),
      }
    );
  } catch {
    // non-fatal if org policy restricts public link
  }

  return {
    fileId: uploaded.id,
    fileUrl: uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
    directThumbnailUrl: `https://lh3.googleusercontent.com/d/${uploaded.id}`,
    unitFolderUrl: unitFolder.webViewLink || `https://drive.google.com/drive/folders/${unitFolder.id}`,
  };
}

export async function getSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<{
  spreadsheetId: string;
  title: string;
  sheetTitle: string;
  sheetId: number;
  spreadsheetUrl: string;
}> {
  const meta = await driveJson<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
    sheets: Array<{ properties: { sheetId: number; title: string } }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`,
    accessToken
  );

  const preferred =
    meta.sheets.find((s) => s.properties.title === 'DATABASE_SIM_HUNTARA_NTT') || meta.sheets[0];
  if (!preferred) throw new Error('Spreadsheet tidak memiliki tab sheet.');

  return {
    spreadsheetId: meta.spreadsheetId,
    title: meta.properties.title,
    sheetTitle: preferred.properties.title,
    sheetId: preferred.properties.sheetId,
    spreadsheetUrl: meta.spreadsheetUrl,
  };
}

export async function readGoogleSheetDirect(
  spreadsheetId: string,
  accessToken: string
): Promise<{
  title: string;
  sheetTitle: string;
  spreadsheetUrl: string;
  rows: GoogleSheetRow[];
}> {
  const meta = await getSpreadsheetMetadata(spreadsheetId, accessToken);
  const range = `'${meta.sheetTitle.replace(/'/g, "''")}'!A1:AB1000`;

  const res = await driveJson<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}?valueRenderOption=FORMULA`,
    accessToken
  );

  const values = res.values || [];
  if (values.length < 2) {
    return {
      title: meta.title,
      sheetTitle: meta.sheetTitle,
      spreadsheetUrl: meta.spreadsheetUrl,
      rows: [],
    };
  }

  const headers = values[0];
  const rows: GoogleSheetRow[] = [];

  for (let i = 1; i < values.length; i++) {
    const line = values[i];
    if (!line || line.every((cell) => !String(cell || '').trim())) continue;
    const obj: GoogleSheetRow = {};
    for (let j = 0; j < headers.length; j++) {
      let val: unknown = line[j] ?? '';
      if (typeof val === 'string' && val.startsWith('=')) {
        const m = val.match(/(https?:\/\/[^"';\s)]+)/i);
        if (m && m[1]) val = m[1];
      }
      obj[headers[j]] = val;
    }
    rows.push(obj);
  }

  return {
    title: meta.title,
    sheetTitle: meta.sheetTitle,
    spreadsheetUrl: meta.spreadsheetUrl,
    rows,
  };
}

function buildRowForUnit(u: Unit, vendors: Vendor[]): (string | number)[] {
  const vName = vendors.find((v) => v.id === u.vendorId)?.nama || u.vendorId;
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
  return [
    u.id,
    u.noBnba,
    u.nama,
    u.nik || '',
    u.noKk || '',
    u.rt || '',
    u.desa || '',
    u.kecamatan || '',
    u.kabupaten || '',
    vName,
    `${u.progres || 0}%`,
    u.statusTagihan || 'BELUM_DITAGIHKAN',
    ...DOC_SLOTS.map((s) => {
      const val = u[s.key];
      return typeof val === 'string' && !val.startsWith('data:image/') ? val : '';
    }),
    u.perubahanDenah ? 'YA' : 'TIDAK',
    u.keteranganDenah || '',
    u.tanggalUpdateSheet || nowStr,
    u.folderDriveUrl || '',
  ];
}

export async function createHuntaraSpreadsheetInFolder(
  folderId: string,
  units: Unit[],
  vendors: Vendor[],
  accessToken: string
): Promise<{ spreadsheetId: string; spreadsheetUrl: string; title: string }> {
  const file = await driveJson<DriveFileItem>(
    `https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink&supportsAllDrives=true`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'DATABASE_SIM_HUNTARA_NTT',
        mimeType: 'application/vnd.google-apps.spreadsheet',
        parents: [folderId],
      }),
    }
  );

  const meta = await getSpreadsheetMetadata(file.id, accessToken);
  if (meta.sheetTitle !== 'DATABASE_SIM_HUNTARA_NTT') {
    await driveJson(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(file.id)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: [
            {
              updateSheetProperties: {
                properties: { sheetId: meta.sheetId, title: 'DATABASE_SIM_HUNTARA_NTT' },
                fields: 'title',
              },
            },
          ],
        }),
      }
    );
  }

  const values = [SHEET_HEADERS, ...units.map((u) => buildRowForUnit(u, vendors))];
  await driveJson(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      file.id
    )}/values/${encodeURIComponent("'DATABASE_SIM_HUNTARA_NTT'!A1")}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values }),
    }
  );

  return {
    spreadsheetId: file.id,
    spreadsheetUrl: file.webViewLink || meta.spreadsheetUrl,
    title: 'DATABASE_SIM_HUNTARA_NTT',
  };
}

export async function writeUnitPhotoAndLinksToSheet(
  spreadsheetId: string,
  unit: Unit,
  vendors: Vendor[],
  slotKey: DocSlotKey,
  photoUrl: string,
  folderUrl: string,
  accessToken: string
): Promise<{ updatedRow: number; sheetUrl: string }> {
  const meta = await getSpreadsheetMetadata(spreadsheetId, accessToken);
  const escapedTab = `'${meta.sheetTitle.replace(/'/g, "''")}'`;

  const res = await driveJson<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`${escapedTab}!A1:AB1000`)}`,
    accessToken
  );

  const values = res.values || [];
  const headers = values[0] && values[0].length > 0 ? values[0] : SHEET_HEADERS;

  // Ensure header row exists if sheet was blank
  if (values.length === 0) {
    await driveJson(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(`${escapedTab}!A1`)}?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [SHEET_HEADERS] }),
      }
    );
  }

  const idIdx = headers.indexOf('ID_UNIT');
  let targetRowNum = -1;
  for (let i = 1; i < values.length; i++) {
    if (String(values[i]?.[idIdx] || '').trim().toLowerCase() === unit.id.trim().toLowerCase()) {
      targetRowNum = i + 1;
      break;
    }
  }

  const slotHeader = DOC_SLOTS.find((s) => s.key === slotKey)?.sheetHeader || '';
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);

  if (targetRowNum === -1) {
    // Append new row if unit not yet in Sheet
    const updatedUnit: Unit = {
      ...unit,
      [slotKey]: photoUrl,
      folderDriveUrl: folderUrl,
      tanggalUpdateSheet: nowStr,
    };
    const rowData = buildRowForUnit(updatedUnit, vendors);
    await driveJson(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(`${escapedTab}!A1`)}:append?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [rowData] }),
      }
    );
    return { updatedRow: values.length + 1, sheetUrl: meta.spreadsheetUrl };
  }

  const updates: Array<{ range: string; values: string[][] }> = [];
  const pushCol = (colName: string, val: string) => {
    const colIdx = headers.indexOf(colName);
    if (colIdx !== -1) {
      updates.push({
        range: `${escapedTab}!${colIndexToLetter(colIdx)}${targetRowNum}`,
        values: [[val]],
      });
    }
  };

  if (slotHeader) pushCol(slotHeader, photoUrl);
  pushCol('PROGRES_PERSEN', `${unit.progres || 0}%`);
  pushCol('STATUS_TAGIHAN', unit.statusTagihan || 'BELUM_DITAGIHKAN');
  pushCol('TANGGAL_UPDATE', nowStr);
  if (folderUrl) pushCol('FOLDER_GOOGLE_DRIVE', folderUrl);

  if (updates.length > 0) {
    await driveJson(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: updates,
        }),
      }
    );
  }

  return { updatedRow: targetRowNum, sheetUrl: meta.spreadsheetUrl };
}

export async function syncMultipleUnitsToSheetDirect(
  spreadsheetId: string,
  units: Unit[],
  vendors: Vendor[],
  accessToken: string
): Promise<{ updatedCount: number; appendedCount: number; sheetUrl: string }> {
  const meta = await getSpreadsheetMetadata(spreadsheetId, accessToken);
  const escapedTab = `'${meta.sheetTitle.replace(/'/g, "''")}'`;

  const res = await driveJson<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`${escapedTab}!A1:AB1000`)}`,
    accessToken
  );

  const values = res.values || [];
  const headers = values[0] && values[0].length > 0 ? values[0] : SHEET_HEADERS;

  if (values.length === 0) {
    await driveJson(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(`${escapedTab}!A1`)}?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [SHEET_HEADERS] }),
      }
    );
  }

  const idIdx = headers.indexOf('ID_UNIT');
  const existingRowMap = new Map<string, number>();
  for (let i = 1; i < values.length; i++) {
    const idVal = String(values[i]?.[idIdx] || '').trim().toLowerCase();
    if (idVal) existingRowMap.set(idVal, i + 1);
  }

  const batchUpdates: Array<{ range: string; values: (string | number)[][] }> = [];
  const rowsToAppend: (string | number)[][] = [];
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);

  for (const u of units) {
    const rowNum = existingRowMap.get(u.id.trim().toLowerCase());
    if (!rowNum) {
      rowsToAppend.push(buildRowForUnit(u, vendors));
      continue;
    }

    const pushCol = (colName: string, val: string) => {
      const colIdx = headers.indexOf(colName);
      if (colIdx !== -1) {
        batchUpdates.push({
          range: `${escapedTab}!${colIndexToLetter(colIdx)}${rowNum}`,
          values: [[val]],
        });
      }
    };

    pushCol('PROGRES_PERSEN', `${u.progres || 0}%`);
    pushCol('STATUS_TAGIHAN', u.statusTagihan || 'BELUM_DITAGIHKAN');
    pushCol('PERUBAHAN_DENAH', u.perubahanDenah ? 'YA' : 'TIDAK');
    pushCol('KETERANGAN_DENAH', u.keteranganDenah || '');
    pushCol('TANGGAL_UPDATE', nowStr);
    if (u.folderDriveUrl) pushCol('FOLDER_GOOGLE_DRIVE', u.folderDriveUrl);

    for (const s of DOC_SLOTS) {
      const val = u[s.key];
      if (typeof val === 'string' && val && !val.startsWith('data:image/')) {
        pushCol(s.sheetHeader, val);
      }
    }
  }

  if (batchUpdates.length > 0) {
    await driveJson(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: batchUpdates,
        }),
      }
    );
  }

  if (rowsToAppend.length > 0) {
    await driveJson(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(`${escapedTab}!A1`)}:append?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: rowsToAppend }),
      }
    );
  }

  return {
    updatedCount: units.length - rowsToAppend.length,
    appendedCount: rowsToAppend.length,
    sheetUrl: meta.spreadsheetUrl,
  };
}
