import {
  AppSettings,
  Citizen,
  FamilyCard,
  PosProduct,
  Transaction,
} from '../types';
import { formatDateTime } from './quota';
import { sanitizeNik } from './nik';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportTransactionsCsv(transactions: Transaction[]) {
  const headers = [
    'ID Transaksi',
    'Tanggal & Waktu',
    'NIK',
    'No. KK',
    'Nama Pembeli',
    'Alamat',
    'Rincian Produk',
    'Grand Total (Rp)',
    'Catatan',
  ];

  const rows = transactions.map((t) => [
    t.id,
    formatDateTime(t.createdAt),
    `'${t.nik}`,
    t.noKk ? `'${t.noKk}` : '',
    t.namaPembeli,
    t.alamatPembeli,
    t.items
      .map((i) => `${i.shortName || i.label}: ${i.qty} ${i.unit} (Rp${i.total})`)
      .join(' | '),
    t.grandTotal,
    t.catatan,
  ]);

  const csv =
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');

  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadFile(
    csv,
    `transaksi-koperasi-merah-putih-${dateStamp}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportCitizensCsv(citizens: Citizen[]) {
  const headers = ['NIK', 'Nama', 'Alamat', 'RT/RW', 'No HP', 'Kategori', 'Catatan'];
  const rows = citizens.map((c) => [
    `'${c.nik}`,
    c.nama,
    c.alamat,
    c.rtRw,
    c.noHp,
    c.kategori,
    c.catatan,
  ]);

  const csv =
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');

  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadFile(
    csv,
    `daftar-warga-koperasi-merah-putih-${dateStamp}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function downloadCitizensCsvTemplate() {
  const headers = ['NIK', 'Nama', 'Alamat', 'RT/RW', 'No HP', 'Kategori', 'Catatan'];
  const sample = [
    [
      "'3273011508850001",
      'Budi Santoso',
      'Jl. Merdeka No. 12',
      '001/002',
      '081234567890',
      'Anggota',
      '',
    ],
    [
      "'3273015204900002",
      'Siti Aminah',
      'Jl. Nusantara No. 5',
      '003/001',
      '081987654321',
      'Warga Umum',
      '',
    ],
  ];
  const csv =
    '\uFEFF' +
    [headers, ...sample].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  downloadFile(csv, 'template-daftar-warga.csv', 'text/csv;charset=utf-8;');
}

export function parseCitizensCsv(csvText: string): Citizen[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  const result: Citizen[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let j = 0; j < lines[i].length; j++) {
      const ch = lines[i][j];
      if (ch === '"') {
        if (inQuotes && lines[i][j + 1] === '"') {
          current += '"';
          j++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if ((ch === ',' || ch === ';') && !inQuotes) {
        cols.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cols.push(current.trim());

    const rawNik = sanitizeNik((cols[0] || '').replace(/^'/, ''));
    const nama = (cols[1] || '').trim();
    if (rawNik.length === 16 && nama) {
      result.push({
        nik: rawNik,
        nama,
        alamat: (cols[2] || '').trim(),
        rtRw: (cols[3] || '').trim(),
        noHp: (cols[4] || '').trim(),
        kategori: (cols[5] || '').toLowerCase().includes('anggota')
          ? 'Anggota'
          : 'Warga Umum',
        catatan: (cols[6] || '').trim(),
        createdAt: new Date().toISOString(),
      });
    }
  }
  return result;
}

export function exportFamilyCardsCsv(familyCards: FamilyCard[]) {
  const headers = [
    'No. KK',
    'Kepala Keluarga',
    'Alamat',
    'RT/RW',
    'Jumlah Anggota',
    'Daftar Anggota (Nama - NIK)',
    'Catatan',
    'Tanggal Disimpan',
  ];

  const rows = familyCards.map((kk) => [
    `'${kk.noKk}`,
    kk.kepalaKeluarga,
    kk.alamat,
    kk.rtRw,
    kk.members.length,
    kk.members.map((m) => `${m.nama} (${m.nik})`).join(' | '),
    kk.catatan,
    formatDateTime(kk.updatedAt || kk.createdAt),
  ]);

  const csv =
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');

  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadFile(
    csv,
    `daftar-kk-koperasi-merah-putih-${dateStamp}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportBackupJson(data: {
  settings: AppSettings;
  citizens: Citizen[];
  familyCards?: FamilyCard[];
  posProducts?: PosProduct[];
  transactions: Transaction[];
}) {
  const payload = {
    app: 'koperasi-merah-putih',
    version: 2,
    exportedAt: new Date().toISOString(),
    ...data,
  };
  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadFile(
    JSON.stringify(payload, null, 2),
    `backup-koperasi-merah-putih-${dateStamp}.json`,
    'application/json'
  );
}
