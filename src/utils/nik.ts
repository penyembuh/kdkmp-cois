import { NikInfo } from '../types';

const PROVINSI_MAP: Record<string, string> = {
  '11': 'Aceh',
  '12': 'Sumatera Utara',
  '13': 'Sumatera Barat',
  '14': 'Riau',
  '15': 'Jambi',
  '16': 'Sumatera Selatan',
  '17': 'Bengkulu',
  '18': 'Lampung',
  '19': 'Kep. Bangka Belitung',
  '21': 'Kepulauan Riau',
  '31': 'DKI Jakarta',
  '32': 'Jawa Barat',
  '33': 'Jawa Tengah',
  '34': 'DI Yogyakarta',
  '35': 'Jawa Timur',
  '36': 'Banten',
  '51': 'Bali',
  '52': 'Nusa Tenggara Barat',
  '53': 'Nusa Tenggara Timur',
  '61': 'Kalimantan Barat',
  '62': 'Kalimantan Tengah',
  '63': 'Kalimantan Selatan',
  '64': 'Kalimantan Timur',
  '65': 'Kalimantan Utara',
  '71': 'Sulawesi Utara',
  '72': 'Sulawesi Tengah',
  '73': 'Sulawesi Selatan',
  '74': 'Sulawesi Tenggara',
  '75': 'Gorontalo',
  '76': 'Sulawesi Barat',
  '81': 'Maluku',
  '82': 'Maluku Utara',
  '91': 'Papua',
  '92': 'Papua Barat',
  '93': 'Papua Selatan',
  '94': 'Papua Tengah',
  '95': 'Papua Pegunungan',
  '96': 'Papua Barat Daya',
};

export function sanitizeNik(input: string): string {
  return input.replace(/\D/g, '').slice(0, 16);
}

export function formatNik(nik: string): string {
  const clean = sanitizeNik(nik);
  return clean.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function parseAndValidateNik(input: string): NikInfo {
  const raw = sanitizeNik(input);
  const formatted = formatNik(raw);

  if (raw.length === 0) {
    return { raw, formatted, isValid: false, error: 'Masukkan 16 digit NIK' };
  }

  if (raw.length < 16) {
    return {
      raw,
      formatted,
      isValid: false,
      error: `NIK harus 16 digit (saat ini ${raw.length} digit)`,
    };
  }

  const provinsiCode = raw.slice(0, 2);
  const kabupatenCode = raw.slice(2, 4);
  const kecamatanCode = raw.slice(4, 6);
  const provinsiName = PROVINSI_MAP[provinsiCode];

  if (!provinsiName) {
    return {
      raw,
      formatted,
      isValid: false,
      error: `Kode provinsi "${provinsiCode}" tidak dikenali`,
    };
  }

  if (kabupatenCode === '00' || kecamatanCode === '00') {
    return {
      raw,
      formatted,
      isValid: false,
      error: 'Kode kabupaten/kecamatan pada NIK tidak valid (00)',
    };
  }

  const rawDay = parseInt(raw.slice(6, 8), 10);
  const month = parseInt(raw.slice(8, 10), 10);
  const yearTwoDigit = parseInt(raw.slice(10, 12), 10);
  const serial = raw.slice(12, 16);

  if (serial === '0000') {
    return {
      raw,
      formatted,
      isValid: false,
      error: 'Nomor urut NIK tidak valid (0000)',
    };
  }

  const isFemale = rawDay > 40;
  const day = isFemale ? rawDay - 40 : rawDay;

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return {
      raw,
      formatted,
      isValid: false,
      error: 'Format tanggal lahir pada NIK tidak valid',
    };
  }

  const currentYear = new Date().getFullYear();
  const currentTwoDigit = currentYear % 100;
  const fullYear = yearTwoDigit <= currentTwoDigit ? 2000 + yearTwoDigit : 1900 + yearTwoDigit;

  // Validate actual calendar date
  const testDate = new Date(fullYear, month - 1, day);
  if (
    testDate.getFullYear() !== fullYear ||
    testDate.getMonth() !== month - 1 ||
    testDate.getDate() !== day
  ) {
    return {
      raw,
      formatted,
      isValid: false,
      error: 'Tanggal lahir pada NIK tidak valid di kalender',
    };
  }

  const today = new Date();
  let usia = today.getFullYear() - fullYear;
  const mDiff = today.getMonth() - (month - 1);
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < day)) {
    usia--;
  }

  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');

  return {
    raw,
    formatted,
    isValid: true,
    provinsiCode,
    provinsiName,
    kabupatenCode,
    kecamatanCode,
    tanggalLahir: `${dd}-${mm}-${fullYear}`,
    usia: Math.max(0, usia),
    jenisKelamin: isFemale ? 'Perempuan' : 'Laki-laki',
  };
}
