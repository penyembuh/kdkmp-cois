import { createWorker, PSM } from 'tesseract.js';
import { parseAndValidateNik, sanitizeNik } from './nik';

export interface KtpScanResult {
  nik: string | null;
  nikValid: boolean;
  nikConfidence?: number | null;
  nikCropUrl?: string | null;
  nama: string | null;
  alamat: string | null;
  rtRw: string | null;
  rawText: string;
  engine: 'rapidocr' | 'tesseract' | 'gemini';
}

export interface KkMember {
  nama: string;
  nik: string;
  nikValid: boolean;
}

export interface KkScanResult {
  noKk: string | null;
  kepalaKeluarga: string | null;
  alamat: string | null;
  rtRw: string | null;
  members: KkMember[];
  rawText: string;
  engine: 'rapidocr' | 'tesseract' | 'gemini';
}

export function getLocalOcrBaseUrl(): string {
  if (typeof window !== 'undefined' && window.location.hostname) {
    const h = window.location.hostname;
    // Use same LAN host when running locally/LAN; fallback to localhost when hosted on Netlify/Vercel
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(h)
    ) {
      return `http://${h}:8765`;
    }
  }
  return 'http://localhost:8765';
}

export async function checkLocalOcrHealth(): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1500);
    const res = await fetch(`${getLocalOcrBaseUrl()}/health`, {
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

export async function scanKtpWithLocalAi(
  imageDataUrl: string,
  cropRect: NormalizedRect,
  onProgress?: (status: string, progress: number) => void
): Promise<KtpScanResult> {
  onProgress?.('Menyiapkan potongan gambar KTP...', 20);

  const img = await loadImage(imageDataUrl);
  const sx = Math.max(0, Math.round(cropRect.x * img.naturalWidth));
  const sy = Math.max(0, Math.round(cropRect.y * img.naturalHeight));
  const sw = Math.max(10, Math.round(cropRect.w * img.naturalWidth));
  const sh = Math.max(10, Math.round(cropRect.h * img.naturalHeight));

  const maxW = 1600;
  const scale = sw > maxW ? maxW / sw : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);

  onProgress?.('Membaca KTP dengan AI OCR Lokal (RapidOCR)...', 55);

  const res = await fetch(`${getLocalOcrBaseUrl()}/scan-ktp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64: jpegDataUrl }),
  });

  if (!res.ok) {
    throw new Error(`Server AI OCR lokal merespons error (${res.status})`);
  }

  onProgress?.('Memproses hasil...', 90);
  const data = await res.json();
  const rawNik = data.nik ? sanitizeNik(String(data.nik)) : null;
  const valid = rawNik ? parseAndValidateNik(rawNik).isValid : false;

  onProgress?.('Selesai', 100);
  return {
    nik: rawNik && rawNik.length > 0 ? rawNik : null,
    nikValid: valid,
    nikConfidence:
      typeof data.nikConfidence === 'number' ? data.nikConfidence : null,
    nikCropUrl: typeof data.nikCropUrl === 'string' ? data.nikCropUrl : null,
    nama: data.nama ? String(data.nama).trim() : null,
    alamat: data.alamat ? String(data.alamat).trim() : null,
    rtRw: data.rtRw ? String(data.rtRw).trim() : null,
    rawText: String(data.rawText || ''),
    engine: 'rapidocr',
  };
}

export interface NormalizedRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar KTP'));
    img.src = src;
  });
}

export async function sourceToDataUrl(
  source: HTMLVideoElement | Blob,
  options?: { flipHorizontal?: boolean }
): Promise<string> {
  if (source instanceof Blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
      reader.readAsDataURL(source);
    });
  }

  const canvas = document.createElement('canvas');
  canvas.width = source.videoWidth;
  canvas.height = source.videoHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia');
  if (options?.flipHorizontal) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.95);
}

/**
 * Bradley-Roth local adaptive thresholding using an integral image.
 * Immune to dark hands/table borders and uneven lighting across the KTP card!
 */
function adaptiveThreshold(
  grays: Uint8ClampedArray,
  width: number,
  height: number,
  windowRadius: number,
  tPercent: number // e.g. 0.12 means pixel must be 12% darker than local mean to be black
): Uint8ClampedArray {
  const integral = new Float64Array(width * height);

  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      rowSum += grays[rowOffset + x];
      integral[rowOffset + x] =
        y === 0 ? rowSum : integral[rowOffset - width + x] + rowSum;
    }
  }

  const out = new Uint8ClampedArray(width * height);
  const factor = 1 - tPercent;

  for (let y = 0; y < height; y++) {
    const y1 = Math.max(0, y - windowRadius);
    const y2 = Math.min(height - 1, y + windowRadius);
    const rowOffset = y * width;

    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - windowRadius);
      const x2 = Math.min(width - 1, x + windowRadius);

      const count = (x2 - x1 + 1) * (y2 - y1 + 1);
      const a = integral[y2 * width + x2];
      const b = y1 > 0 ? integral[(y1 - 1) * width + x2] : 0;
      const c = x1 > 0 ? integral[y2 * width + (x1 - 1)] : 0;
      const d = y1 > 0 && x1 > 0 ? integral[(y1 - 1) * width + (x1 - 1)] : 0;

      const localSum = a - b - c + d;
      out[rowOffset + x] = grays[rowOffset + x] * count < localSum * factor ? 0 : 255;
    }
  }

  return out;
}

/**
 * Crop a normalized region from an image and apply e-KTP-optimized preprocessing.
 * Blue/Green-weighted grayscale suppresses the cyan e-KTP background.
 */
async function prepareCropForOcr(
  imageDataUrl: string,
  rect: NormalizedRect,
  options: {
    targetWidth: number;
    mode: 'adaptive' | 'grayscale';
    tPercent?: number;
    windowRadius?: number;
  }
): Promise<string> {
  const img = await loadImage(imageDataUrl);
  const sx = Math.max(0, Math.round(rect.x * img.naturalWidth));
  const sy = Math.max(0, Math.round(rect.y * img.naturalHeight));
  const sw = Math.max(10, Math.round(rect.w * img.naturalWidth));
  const sh = Math.max(10, Math.round(rect.h * img.naturalHeight));

  const scale = options.targetWidth / sw;
  const targetW = Math.max(10, Math.round(sw * scale));
  const targetH = Math.max(10, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  const imageData = ctx.getImageData(0, 0, targetW, targetH);
  const data = imageData.data;
  const pixelCount = targetW * targetH;
  const grays = new Uint8ClampedArray(pixelCount);

  // Blue/Green-weighted grayscale turns cyan KTP background bright white while keeping ink dark
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    grays[p] = Math.min(255, Math.round(0.1 * r + 0.35 * g + 0.55 * b));
  }

  let processed: Uint8ClampedArray;
  if (options.mode === 'adaptive') {
    const radius = options.windowRadius ?? Math.max(12, Math.round(targetW / 45));
    const tPercent = options.tPercent ?? 0.13;
    processed = adaptiveThreshold(grays, targetW, targetH, radius, tPercent);
  } else {
    // Gentle unsharp-like contrast stretch using 5th..95th percentile
    const hist = new Int32Array(256);
    for (let p = 0; p < pixelCount; p++) hist[grays[p]]++;
    let low = 0;
    let high = 255;
    let acc = 0;
    for (let i = 0; i < 256; i++) {
      acc += hist[i];
      if (acc >= pixelCount * 0.05) {
        low = i;
        break;
      }
    }
    acc = 0;
    for (let i = 255; i >= 0; i--) {
      acc += hist[i];
      if (acc >= pixelCount * 0.05) {
        high = i;
        break;
      }
    }
    const range = Math.max(1, high - low);
    processed = new Uint8ClampedArray(pixelCount);
    for (let p = 0; p < pixelCount; p++) {
      processed[p] = Math.max(
        0,
        Math.min(255, Math.round(((grays[p] - low) / range) * 255))
      );
    }
  }

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const v = processed[p];
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

function fixOcrDigits(str: string): string {
  return str
    .replace(/[OoDdQq]/g, '0')
    .replace(/[IiLl|!]/g, '1')
    .replace(/[Zz]/g, '2')
    .replace(/[Aa]/g, '4')
    .replace(/[Ss]/g, '5')
    .replace(/[Gb]/g, '6')
    .replace(/[T]/g, '7')
    .replace(/[B]/g, '8');
}

function findBestNikFromText(text: string): { nik: string | null; valid: boolean } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let fallbackCandidate: string | null = null;

  for (const line of lines) {
    if (/n\s*[i1l]\s*k/i.test(line)) {
      const after = line.replace(/^.*n\s*[i1l]\s*k\s*[:;.\-]?\s*/i, '');
      const digits = fixOcrDigits(after).replace(/\D/g, '');
      if (digits.length >= 16) {
        for (let i = 0; i <= digits.length - 16; i++) {
          const cand = digits.slice(i, i + 16);
          if (parseAndValidateNik(cand).isValid) {
            return { nik: cand, valid: true };
          }
          if (!fallbackCandidate) fallbackCandidate = cand;
        }
      }
    }
  }

  for (const line of lines) {
    const digits = fixOcrDigits(line).replace(/\D/g, '');
    if (digits.length >= 16) {
      for (let i = 0; i <= digits.length - 16; i++) {
        const cand = digits.slice(i, i + 16);
        if (parseAndValidateNik(cand).isValid) {
          return { nik: cand, valid: true };
        }
        if (!fallbackCandidate) fallbackCandidate = cand;
      }
    }
  }

  const allDigits = fixOcrDigits(text).replace(/\D/g, '');
  if (allDigits.length >= 16) {
    for (let i = 0; i <= allDigits.length - 16; i++) {
      const cand = allDigits.slice(i, i + 16);
      if (parseAndValidateNik(cand).isValid) {
        return { nik: cand, valid: true };
      }
    }
    if (!fallbackCandidate) fallbackCandidate = allDigits.slice(0, 16);
  }

  return { nik: fallbackCandidate, valid: false };
}

const NON_NAME_PATTERN =
  /\b(PROVINSI|KABUPATEN|KOTA|NIK|TEMPAT|LAHIR|JENIS|KELAMIN|LAKI|PEREMPUAN|GOL|DARAH|ALAMAT|RT|RW|KEL|DESA|KECAMATAN|AGAMA|ISLAM|KRISTEN|KATOLIK|HINDU|BUDDHA|STATUS|PERKAWINAN|BELUM|KAWIN|CERAI|PEKERJAAN|PELAJAR|MAHASISWA|WIRASWASTA|KARYAWAN|KEWARGANEGARAAN|WNI|BERLAKU|SEUMUR|HIDUP)\b/i;

function cleanNameCandidate(raw: string): string {
  // Remove leading label like "Nama :" or ": "
  let s = raw
    .replace(/^.*?\bnama\b\s*[:;.\-_=]?\s*/i, '')
    .replace(/^[^A-Za-z]+/, '')
    .replace(/[^A-Za-z\s.'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip stray 1-char noise at start
  s = s.replace(/^[A-Za-z]\s+(?=[A-Z]{2,})/, '').trim();
  return s;
}

function cleanAddressCandidate(raw: string): string {
  return raw
    .replace(/^.*?\balamat\b\s*[:;.\-_=]?\s*/i, '')
    .replace(/^[^A-Za-z0-9]+/, '')
    .replace(/[^A-Za-z0-9\s.,/'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPlausibleName(s: string): boolean {
  if (s.length < 4) return false;
  if (NON_NAME_PATTERN.test(s)) return false;
  // Real Indonesian KTP names are mostly uppercase letters
  const letters = s.replace(/[^A-Za-z]/g, '');
  if (letters.length < 4) return false;
  return true;
}

function extractBiodata(text: string): {
  nama: string | null;
  alamat: string | null;
  rtRw: string | null;
} {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Locate key anchor indices on e-KTP
  const nikLineIdx = lines.findIndex(
    (l) => /\bnik\b/i.test(l) || fixOcrDigits(l).replace(/\D/g, '').length >= 14
  );
  const ttlLineIdx = lines.findIndex(
    (l) => /tempat|tgl|lahir|\d{2}\s*[-/]\s*\d{2}\s*[-/]\s*(19|20)\d{2}/i.test(l)
  );
  const genderLineIdx = lines.findIndex(
    (l) => /jenis|kelamin|laki|perempuan|darah/i.test(l)
  );
  const rtRwLineIdx = lines.findIndex((l) =>
    /\brt\b|\brw\b|\d{2,3}\s*[/\\]\s*\d{2,3}/i.test(l)
  );

  // 1. Extract NAMA
  let nama: string | null = null;
  // Pass A: explicit "Nama" label
  for (let i = 0; i < lines.length; i++) {
    if (/\bnama\b/i.test(lines[i])) {
      const cand = cleanNameCandidate(lines[i]);
      if (isPlausibleName(cand)) {
        nama = cand;
        break;
      }
      if (lines[i + 1]) {
        const nextCand = cleanNameCandidate(lines[i + 1]);
        if (isPlausibleName(nextCand)) {
          nama = nextCand;
          break;
        }
      }
    }
  }
  // Pass B: positional — line right after NIK or right before Tempat/Tgl Lahir
  if (!nama) {
    const startIdx = nikLineIdx >= 0 ? nikLineIdx + 1 : 0;
    const endIdx = ttlLineIdx > startIdx ? ttlLineIdx : Math.min(lines.length, startIdx + 3);
    for (let i = startIdx; i < endIdx; i++) {
      const cand = cleanNameCandidate(lines[i]);
      if (isPlausibleName(cand)) {
        nama = cand;
        break;
      }
    }
  }

  // 2. Extract RT/RW
  let rtRw: string | null = null;
  for (const line of lines) {
    const fixed = fixOcrDigits(line);
    const match = fixed.match(/(\d{2,3})\s*[/\\]\s*(\d{2,3})/);
    if (match) {
      rtRw = `${match[1].padStart(3, '0')}/${match[2].padStart(3, '0')}`;
      break;
    }
  }

  // 3. Extract ALAMAT (+ Kel/Desa & Kecamatan if detected)
  let alamat: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    if (/\balamat\b/i.test(lines[i])) {
      const cand = cleanAddressCandidate(lines[i]);
      if (cand.length >= 3 && !NON_NAME_PATTERN.test(cand)) {
        alamat = cand;
        break;
      }
      if (lines[i + 1]) {
        const next = cleanAddressCandidate(lines[i + 1]);
        if (next.length >= 3 && !/rt|rw|\d{3}\/\d{3}/i.test(next)) {
          alamat = next;
          break;
        }
      }
    }
  }
  // Positional fallback for Alamat: between Jenis Kelamin and RT/RW
  if (!alamat && genderLineIdx >= 0) {
    const endIdx =
      rtRwLineIdx > genderLineIdx
        ? rtRwLineIdx
        : Math.min(lines.length, genderLineIdx + 3);
    for (let i = genderLineIdx + 1; i < endIdx; i++) {
      const cand = cleanAddressCandidate(lines[i]);
      if (cand.length >= 3 && !NON_NAME_PATTERN.test(cand)) {
        alamat = cand;
        break;
      }
    }
  }

  // Optionally append Kel/Desa or Kecamatan for clearer address
  let kelDesa: string | null = null;
  let kecamatan: string | null = null;
  for (const line of lines) {
    if (/\bkel\s*[/\\]?\s*desa\b/i.test(line)) {
      const after = line.replace(/^.*?\bkel\s*[/\\]?\s*desa\b\s*[:;.\-]?\s*/i, '');
      const cleaned = cleanAddressCandidate(after);
      if (cleaned.length >= 3) kelDesa = cleaned;
    } else if (/\bkecamatan\b/i.test(line)) {
      const after = line.replace(/^.*?\bkecamatan\b\s*[:;.\-]?\s*/i, '');
      const cleaned = cleanAddressCandidate(after);
      if (cleaned.length >= 3) kecamatan = cleaned;
    }
  }

  const addressParts = [alamat, kelDesa, kecamatan].filter(Boolean);
  const fullAlamat = addressParts.length > 0 ? addressParts.join(', ') : null;

  return { nama, alamat: fullAlamat, rtRw };
}

/**
 * Multi-pass local OCR with Tesseract.js:
 * - focusMode === 'nik-only': crops user's exact NIK box, runs digits-only single-line OCR.
 * - focusMode === 'full-ktp':
 *     Pass 1: Digits-only NIK strip (adaptive + grayscale fallback)
 *     Pass 2: High-res (2000px) adaptive-binarized biodata region for crisp small e-KTP text
 *     Pass 3 (fallback): Grayscale biodata if Nama or Alamat still missing
 */
export async function scanKtpWithTesseract(
  imageDataUrl: string,
  cropRect: NormalizedRect,
  focusMode: 'full-ktp' | 'nik-only',
  onProgress?: (status: string, progress: number) => void
): Promise<KtpScanResult> {
  onProgress?.('Menyiapkan mesin OCR...', 8);

  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'loading tesseract core') {
        onProgress?.('Memuat mesin OCR...', 10 + Math.round((m.progress || 0) * 15));
      } else if (m.status === 'loading language traineddata') {
        onProgress?.(
          'Memuat data OCR (sekali saja)...',
          25 + Math.round((m.progress || 0) * 15)
        );
      }
    },
  });

  try {
    const rawLogs: string[] = [];

    if (focusMode === 'nik-only') {
      onProgress?.('Membaca 16 digit NIK...', 55);
      await worker.setParameters({
        tessedit_char_whitelist: '0123456789',
        tessedit_pageseg_mode: PSM.SINGLE_LINE,
      });

      const adaptiveImg = await prepareCropForOcr(imageDataUrl, cropRect, {
        targetWidth: 1400,
        mode: 'adaptive',
        tPercent: 0.14,
      });
      const pass1 = await worker.recognize(adaptiveImg);
      rawLogs.push(`[NIK Adaptif] ${pass1.data.text.trim()}`);
      let nikRes = findBestNikFromText(pass1.data.text);

      if (!nikRes.valid) {
        onProgress?.('Mencoba ulang pembacaan NIK...', 80);
        const grayImg = await prepareCropForOcr(imageDataUrl, cropRect, {
          targetWidth: 1400,
          mode: 'grayscale',
        });
        const pass2 = await worker.recognize(grayImg);
        rawLogs.push(`[NIK Grayscale] ${pass2.data.text.trim()}`);
        const res2 = findBestNikFromText(pass2.data.text);
        if (res2.valid || (!nikRes.nik && res2.nik)) {
          nikRes = res2;
        }
      }

      onProgress?.('Selesai', 100);
      return {
        nik: nikRes.nik,
        nikValid: nikRes.valid,
        nama: null,
        alamat: null,
        rtRw: null,
        rawText: rawLogs.join('\n'),
        engine: 'tesseract',
      };
    }

    // FULL KTP MODE
    // Pass 1: Dedicated NIK strip
    onProgress?.('Tahap 1/2: Membaca 16 digit NIK...', 45);
    const nikBandRect: NormalizedRect = {
      x: cropRect.x + cropRect.w * 0.08,
      y: cropRect.y + cropRect.h * 0.08,
      w: cropRect.w * 0.68,
      h: cropRect.h * 0.28,
    };

    await worker.setParameters({
      tessedit_char_whitelist: '0123456789',
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    });

    const nikAdaptive = await prepareCropForOcr(imageDataUrl, nikBandRect, {
      targetWidth: 1400,
      mode: 'adaptive',
      tPercent: 0.14,
    });
    const nikPass1 = await worker.recognize(nikAdaptive);
    rawLogs.push(`[Area NIK Adaptif] ${nikPass1.data.text.trim()}`);
    let nikRes = findBestNikFromText(nikPass1.data.text);

    if (!nikRes.valid) {
      const nikGray = await prepareCropForOcr(imageDataUrl, nikBandRect, {
        targetWidth: 1400,
        mode: 'grayscale',
      });
      const nikPass2 = await worker.recognize(nikGray);
      rawLogs.push(`[Area NIK Gray] ${nikPass2.data.text.trim()}`);
      const res2 = findBestNikFromText(nikPass2.data.text);
      if (res2.valid || (!nikRes.nik && res2.nik)) {
        nikRes = res2;
      }
    }

    // Pass 2: High-res Adaptive-Binarized Biodata (left 72% of KTP, excluding photo)
    onProgress?.('Tahap 2/2: Membaca Nama & Alamat...', 70);
    const bioRect: NormalizedRect = {
      x: cropRect.x,
      y: cropRect.y + cropRect.h * 0.08,
      w: cropRect.w * 0.72,
      h: cropRect.h * 0.75,
    };

    await worker.setParameters({
      tessedit_char_whitelist: '',
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      preserve_interword_spaces: '1',
    });

    const bioAdaptive = await prepareCropForOcr(imageDataUrl, bioRect, {
      targetWidth: 2000,
      mode: 'adaptive',
      tPercent: 0.11,
      windowRadius: 28,
    });
    const bioPass1 = await worker.recognize(bioAdaptive);
    rawLogs.push(`[Biodata Adaptif]\n${bioPass1.data.text.trim()}`);

    let bio = extractBiodata(bioPass1.data.text);

    if (!nikRes.valid) {
      const fallbackNik = findBestNikFromText(bioPass1.data.text);
      if (fallbackNik.valid || (!nikRes.nik && fallbackNik.nik)) {
        nikRes = fallbackNik;
      }
    }

    // Pass 3: If Nama or Alamat still missing, try high-res grayscale
    if (!bio.nama || !bio.alamat) {
      onProgress?.('Menyempurnakan pembacaan Nama & Alamat...', 86);
      const bioGray = await prepareCropForOcr(imageDataUrl, bioRect, {
        targetWidth: 2000,
        mode: 'grayscale',
      });
      const bioPass2 = await worker.recognize(bioGray);
      rawLogs.push(`[Biodata Grayscale]\n${bioPass2.data.text.trim()}`);
      const bio2 = extractBiodata(bioPass2.data.text);
      bio = {
        nama: bio.nama || bio2.nama,
        alamat: bio.alamat || bio2.alamat,
        rtRw: bio.rtRw || bio2.rtRw,
      };
    }

    onProgress?.('Selesai', 100);

    return {
      nik: nikRes.nik,
      nikValid: nikRes.valid,
      nama: bio.nama,
      alamat: bio.alamat,
      rtRw: bio.rtRw,
      rawText: rawLogs.join('\n\n'),
      engine: 'tesseract',
    };
  } finally {
    await worker.terminate();
  }
}

const GEMINI_MODEL_CACHE_KEY = 'kmp_gemini_working_model_v1';

async function fetchWithTimeout(
  url: string,
  init?: RequestInit,
  ms = 20000
): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'Koneksi ke Gemini AI melebihi 20 detik (internet lambat). Coba lagi.'
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function listUsableGeminiModels(apiKey: string): Promise<string[]> {
  const keyParam = encodeURIComponent(apiKey.trim());
  const listRes = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${keyParam}`,
    undefined,
    15000
  );
  if (!listRes.ok) {
    if (listRes.status === 400 || listRes.status === 403) {
      throw new Error(
        'API Key AI Studio tidak valid atau ditolak. Pastikan Anda menyalin API Key yang benar dari aistudio.google.com/apikey.'
      );
    }
    throw new Error(`Gagal memeriksa daftar model Gemini (${listRes.status})`);
  }
  const listJson = await listRes.json();
  const models: Array<{
    name?: string;
    supportedGenerationMethods?: string[];
  }> = Array.isArray(listJson?.models) ? listJson.models : [];

  return models
    .filter(
      (m) =>
        m.name &&
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent') &&
        /gemini/i.test(m.name) &&
        !/embedding|tts|imagen|veo|robotics|computer-use/i.test(m.name)
    )
    .map((m) => String(m.name).replace(/^models\//, ''))
    .sort((a, b) => {
      const score = (id: string) => {
        let s = 0;
        if (/flash-lite/i.test(id)) s += 40;
        else if (/flash/i.test(id)) s += 30;
        if (/latest/i.test(id)) s += 10;
        if (/2\.5|3\./i.test(id)) s += 5;
        if (/exp|preview/i.test(id)) s -= 3;
        return s;
      };
      return score(b) - score(a);
    });
}

/**
 * Verify a Gemini AI Studio API Key and cache the fastest working Flash model.
 */
export async function testGeminiApiKey(
  apiKey: string
): Promise<{ ok: boolean; model?: string; error?: string }> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return { ok: false, error: 'API Key masih kosong.' };
  }
  try {
    const models = await listUsableGeminiModels(trimmed);
    if (models.length === 0) {
      return {
        ok: false,
        error: 'Tidak ditemukan model Gemini Vision yang aktif pada API Key ini.',
      };
    }

    const keyParam = encodeURIComponent(trimmed);
    for (const model of models.slice(0, 4)) {
      const res = await fetchWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${keyParam}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'Balas: OK' }] }],
            generationConfig: { maxOutputTokens: 8, temperature: 0 },
          }),
        },
        15000
      );
      if (res.ok) {
        try {
          localStorage.setItem(GEMINI_MODEL_CACHE_KEY, model);
        } catch {
          // ignore storage error
        }
        return { ok: true, model };
      }
      if (res.status === 400 || res.status === 403) {
        return {
          ok: false,
          error: 'API Key ditolak oleh Google AI Studio. Periksa kembali key Anda.',
        };
      }
    }
    return {
      ok: false,
      error:
        'Semua model sedang sibuk atau terkena batas kuota (429). Coba lagi 1 menit lagi.',
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : 'Gagal terhubung ke Google AI Studio.',
    };
  }
}

/**
 * High-Accuracy AI Vision OCR using Google AI Studio (Gemini API):
 * - Caches the verified fastest Flash model for instant 1-2s scans
 * - Auto-falls back across available Flash models on 404/429/503
 * - Extracts NIK, Nama, Alamat, RT/RW, Kel/Desa, Kecamatan + generates zoomed NIK strip preview
 */
export async function scanKtpWithGemini(
  imageDataUrl: string,
  cropRect: NormalizedRect,
  apiKey: string,
  onProgress?: (status: string, progress: number) => void
): Promise<KtpScanResult> {
  onProgress?.('Menyiapkan gambar KTP...', 20);

  const img = await loadImage(imageDataUrl);
  const sx = Math.max(0, Math.round(cropRect.x * img.naturalWidth));
  const sy = Math.max(0, Math.round(cropRect.y * img.naturalHeight));
  const sw = Math.max(10, Math.round(cropRect.w * img.naturalWidth));
  const sh = Math.max(10, Math.round(cropRect.h * img.naturalHeight));

  const maxW = 960;
  const scale = sw > maxW ? maxW / sw : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.8);
  const base64Data = jpegDataUrl.split(',')[1];

  // Also generate a zoomed upper-NIK strip crop for cashier visual verification
  let nikCropUrl: string | null = null;
  try {
    const nikCanvas = document.createElement('canvas');
    const nx = Math.round(canvas.width * 0.08);
    const ny = Math.round(canvas.height * 0.12);
    const nw = Math.max(10, Math.round(canvas.width * 0.64));
    const nh = Math.max(10, Math.round(canvas.height * 0.18));
    nikCanvas.width = nw;
    nikCanvas.height = nh;
    const nctx = nikCanvas.getContext('2d');
    if (nctx) {
      nctx.drawImage(canvas, nx, ny, nw, nh, 0, 0, nw, nh);
      nikCropUrl = nikCanvas.toDataURL('image/jpeg', 0.88);
    }
  } catch {
    nikCropUrl = null;
  }

  onProgress?.('Mengirim foto ke Google AI Studio...', 45);

  const keyParam = encodeURIComponent(apiKey.trim());
  const requestBody = JSON.stringify({
    contents: [
      {
        parts: [
          {
            text: 'Baca foto e-KTP Indonesia ini dengan sangat teliti (meski miring atau agak buram). Kembalikan HANYA JSON valid dengan format persis: {"nik":"16 digit angka saja tanpa spasi atau null","nama":"NAMA LENGKAP HURUF KAPITAL atau null","alamat":"alamat jalan/kampung atau null","rtRw":"format 000/000 atau null","kelDesa":"nama kelurahan/desa atau null","kecamatan":"nama kecamatan atau null"}. Jangan tambahkan teks lain.',
          },
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: base64Data,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: 300,
      responseMimeType: 'application/json',
    },
  });

  // Build ordered candidate list starting with cached working model
  let cachedModel: string | null = null;
  try {
    cachedModel = localStorage.getItem(GEMINI_MODEL_CACHE_KEY);
  } catch {
    cachedModel = null;
  }

  const baseCandidates = [
    ...(cachedModel ? [cachedModel] : []),
    'gemini-2.5-flash-lite',
    'gemini-flash-latest',
    'gemini-3-flash-preview',
  ];
  const candidateModels = Array.from(new Set(baseCandidates));

  const tryCallModel = async (modelId: string) => {
    const cleanId = modelId.replace(/^models\//, '');
    return fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        cleanId
      )}:generateContent?key=${keyParam}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody,
      },
      20000
    );
  };

  let response: Response | null = null;
  let usedModel = '';

  for (let i = 0; i < candidateModels.length; i++) {
    const model = candidateModels[i];
    onProgress?.(`Membaca KTP (${model})...`, 55 + i * 10);
    const res = await tryCallModel(model);
    response = res;
    if (res.ok) {
      usedModel = model;
      break;
    }
    if (res.status === 400 || res.status === 403) {
      break;
    }
    // Retry next model on 404 (deprecated), 429 (rate limit), or 503 (overloaded)
    if (res.status !== 404 && res.status !== 429 && res.status !== 503) {
      break;
    }
  }

  // If static list failed with 404/429/503, query account's live usable model list
  if (
    response &&
    !response.ok &&
    (response.status === 404 || response.status === 429 || response.status === 503)
  ) {
    onProgress?.('Mencari model Gemini aktif lainnya...', 80);
    const liveModels = await listUsableGeminiModels(apiKey);
    const unseen = liveModels.filter((m) => !candidateModels.includes(m));
    for (const m of unseen.slice(0, 3)) {
      const res = await tryCallModel(m);
      response = res;
      if (res.ok) {
        usedModel = m;
        break;
      }
      if (res.status === 400 || res.status === 403) break;
    }
  }

  if (!response || !response.ok) {
    const status = response?.status ?? 0;
    const errText = response ? await response.text().catch(() => '') : '';
    if (status === 400 || status === 403) {
      throw new Error(
        'API Key AI Studio tidak valid atau ditolak. Periksa API Key Anda di tombol Mode AI Vision.'
      );
    }
    if (status === 429) {
      throw new Error(
        'Batas kecepatan gratis Google AI Studio sementara tercapai (429). Tunggu 15–30 detik lalu klik Scan Area Kotak lagi.'
      );
    }
    throw new Error(
      `Gagal menghubungi Gemini API (${status}): ${errText.slice(0, 160)}`
    );
  }

  if (usedModel) {
    try {
      localStorage.setItem(GEMINI_MODEL_CACHE_KEY, usedModel);
    } catch {
      // ignore
    }
  }

  onProgress?.('Memproses hasil...', 92);
  const json = await response.json();
  const textOut: string =
    json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';

  const cleanedJson = textOut
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
  const jsonMatch = cleanedJson.match(/\{[\s\S]*\}/);
  const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : cleanedJson);

  const rawNik = parsed.nik ? sanitizeNik(String(parsed.nik)) : null;
  const valid = rawNik ? parseAndValidateNik(rawNik).isValid : false;

  const addrParts: string[] = [];
  for (const field of [parsed.alamat, parsed.kelDesa, parsed.kecamatan]) {
    const s = field && String(field).toLowerCase() !== 'null' ? String(field).trim() : '';
    if (s && !addrParts.some((p) => p.toLowerCase() === s.toLowerCase())) {
      addrParts.push(s);
    }
  }

  const rtRwVal =
    parsed.rtRw && String(parsed.rtRw).toLowerCase() !== 'null'
      ? String(parsed.rtRw).trim()
      : null;

  onProgress?.('Selesai', 100);
  return {
    nik: rawNik && rawNik.length > 0 ? rawNik : null,
    nikValid: valid,
    nikConfidence: valid ? 0.99 : 0.7,
    nikCropUrl,
    nama:
      parsed.nama && String(parsed.nama).toLowerCase() !== 'null'
        ? String(parsed.nama).trim()
        : null,
    alamat: addrParts.length > 0 ? addrParts.join(', ') : null,
    rtRw: rtRwVal,
    rawText: `[Model: ${usedModel}]\n${textOut}`,
    engine: 'gemini',
  };
}


/**
 * Scan Kartu Keluarga (KK) using Local RapidOCR server (POST /scan-kk).
 */
export async function scanKkWithLocalAi(
  imageDataUrl: string,
  cropRect: NormalizedRect,
  onProgress?: (status: string, progress: number) => void
): Promise<KkScanResult> {
  onProgress?.('Menyiapkan foto Kartu Keluarga...', 20);

  const img = await loadImage(imageDataUrl);
  const sx = Math.max(0, Math.round(cropRect.x * img.naturalWidth));
  const sy = Math.max(0, Math.round(cropRect.y * img.naturalHeight));
  const sw = Math.max(10, Math.round(cropRect.w * img.naturalWidth));
  const sh = Math.max(10, Math.round(cropRect.h * img.naturalHeight));

  const maxW = 1800;
  const scale = sw > maxW ? maxW / sw : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);

  onProgress?.('Membaca Kartu Keluarga dengan AI OCR Lokal...', 55);

  const res = await fetchWithTimeout(
    `${getLocalOcrBaseUrl()}/scan-kk`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: jpegDataUrl }),
    },
    25000
  );

  if (!res.ok) {
    throw new Error(`Server AI OCR lokal merespons error (${res.status})`);
  }

  onProgress?.('Memproses daftar anggota KK...', 90);
  const data = await res.json();
  const members: KkMember[] = Array.isArray(data.members)
    ? data.members
        .map((m: { nama?: string; nik?: string }) => {
          const cleanNik = sanitizeNik(String(m.nik || ''));
          return {
            nama: String(m.nama || '').trim() || 'Anggota Keluarga',
            nik: cleanNik,
            nikValid: parseAndValidateNik(cleanNik).isValid,
          };
        })
        .filter((m: KkMember) => m.nik.length > 0)
    : [];

  const noKk = data.noKk ? sanitizeNik(String(data.noKk)) : null;

  onProgress?.('Selesai', 100);
  return {
    noKk: noKk && noKk.length > 0 ? noKk : null,
    kepalaKeluarga: data.kepalaKeluarga
      ? String(data.kepalaKeluarga).trim()
      : members[0]?.nama || null,
    alamat: data.alamat ? String(data.alamat).trim() : null,
    rtRw: data.rtRw ? String(data.rtRw).trim() : null,
    members,
    rawText: String(data.rawText || ''),
    engine: 'rapidocr',
  };
}

/**
 * Scan Kartu Keluarga (KK) using Browser Tesseract.js fallback.
 */
export async function scanKkWithTesseract(
  imageDataUrl: string,
  cropRect: NormalizedRect,
  onProgress?: (status: string, progress: number) => void
): Promise<KkScanResult> {
  onProgress?.('Menyiapkan OCR browser untuk KK...', 15);

  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') {
        onProgress?.(
          'Membaca teks Kartu Keluarga...',
          35 + Math.round((m.progress || 0) * 55)
        );
      }
    },
  });

  try {
    const prepped = await prepareCropForOcr(imageDataUrl, cropRect, {
      targetWidth: 2000,
      mode: 'adaptive',
      tPercent: 0.11,
      windowRadius: 28,
    });

    await worker.setParameters({
      tessedit_char_whitelist: '',
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    });

    const {
      data: { text },
    } = await worker.recognize(prepped);

    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    let noKk: string | null = null;
    const seenNiks = new Set<string>();
    const members: KkMember[] = [];

    for (const line of lines) {
      const fixed = fixOcrDigits(line);
      const digitMatches = fixed.match(/\d{16}/g) || [];
      for (const cand of digitMatches) {
        if (!noKk && /\bno\.?\s*[:.]?\s*\d|kartu\s*keluarga/i.test(line)) {
          noKk = cand;
          continue;
        }
        if (seenNiks.has(cand) || cand === noKk) continue;
        const info = parseAndValidateNik(cand);
        if (info.isValid) {
          seenNiks.add(cand);
          // Try to grab name text before the 16 digits on the same line
          const beforeNik = line
            .split(cand.slice(0, 6))[0]
            .replace(/^\d+[\s.)\-]*/, '')
            .replace(/[^A-Za-z\s.'-]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          members.push({
            nama: beforeNik.length >= 3 ? beforeNik : `Anggota ${members.length + 1}`,
            nik: cand,
            nikValid: true,
          });
        } else if (!noKk) {
          noKk = cand;
        }
      }
    }

    const bio = extractBiodata(text);
    onProgress?.('Selesai', 100);
    return {
      noKk,
      kepalaKeluarga: members[0]?.nama || bio.nama,
      alamat: bio.alamat,
      rtRw: bio.rtRw,
      members,
      rawText: text,
      engine: 'tesseract',
    };
  } finally {
    await worker.terminate();
  }
}

/**
 * High-Accuracy Kartu Keluarga (KK) scanner using Google AI Studio (Gemini API).
 * Extracts No. KK, Kepala Keluarga, Alamat, RT/RW, Desa/Kelurahan, Kecamatan, and ALL family members (Nama + NIK).
 */
export async function scanKkWithGemini(
  imageDataUrl: string,
  cropRect: NormalizedRect,
  apiKey: string,
  onProgress?: (status: string, progress: number) => void
): Promise<KkScanResult> {
  onProgress?.('Menyiapkan foto Kartu Keluarga...', 20);

  const img = await loadImage(imageDataUrl);
  const sx = Math.max(0, Math.round(cropRect.x * img.naturalWidth));
  const sy = Math.max(0, Math.round(cropRect.y * img.naturalHeight));
  const sw = Math.max(10, Math.round(cropRect.w * img.naturalWidth));
  const sh = Math.max(10, Math.round(cropRect.h * img.naturalHeight));

  // KK has smaller table text than KTP, so use 1280px width with good quality
  const maxW = 1280;
  const scale = sw > maxW ? maxW / sw : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.84);
  const base64Data = jpegDataUrl.split(',')[1];

  onProgress?.('Mengirim foto KK ke Google AI Studio...', 45);

  const keyParam = encodeURIComponent(apiKey.trim());
  const requestBody = JSON.stringify({
    contents: [
      {
        parts: [
          {
            text: 'Baca foto Kartu Keluarga (KK) Indonesia ini dengan sangat teliti. Kembalikan HANYA JSON valid dengan format persis: {"noKk":"16 digit nomor KK atau null","kepalaKeluarga":"nama kepala keluarga huruf kapital atau null","alamat":"alamat jalan/kampung atau null","rtRw":"format 000/000 atau null","kelDesa":"nama desa/kelurahan atau null","kecamatan":"nama kecamatan atau null","members":[{"nama":"NAMA LENGKAP","nik":"16 digit NIK angka saja"}]}. Sertakan semua anggota keluarga yang terlihat di tabel KK. Jangan tambahkan teks lain.',
          },
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: base64Data,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: 1024,
      responseMimeType: 'application/json',
    },
  });

  let cachedModel: string | null = null;
  try {
    cachedModel = localStorage.getItem(GEMINI_MODEL_CACHE_KEY);
  } catch {
    cachedModel = null;
  }

  const candidateModels = Array.from(
    new Set([
      ...(cachedModel ? [cachedModel] : []),
      'gemini-2.5-flash-lite',
      'gemini-flash-latest',
      'gemini-3-flash-preview',
    ])
  );

  const tryCallModel = async (modelId: string) => {
    const cleanId = modelId.replace(/^models\//, '');
    return fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        cleanId
      )}:generateContent?key=${keyParam}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody,
      },
      25000
    );
  };

  let response: Response | null = null;
  let usedModel = '';

  for (let i = 0; i < candidateModels.length; i++) {
    const model = candidateModels[i];
    onProgress?.(`Membaca KK (${model})...`, 55 + i * 10);
    const res = await tryCallModel(model);
    response = res;
    if (res.ok) {
      usedModel = model;
      break;
    }
    if (res.status === 400 || res.status === 403) break;
    if (res.status !== 404 && res.status !== 429 && res.status !== 503) break;
  }

  if (
    response &&
    !response.ok &&
    (response.status === 404 || response.status === 429 || response.status === 503)
  ) {
    onProgress?.('Mencari model Gemini aktif lainnya...', 80);
    const liveModels = await listUsableGeminiModels(apiKey);
    const unseen = liveModels.filter((m) => !candidateModels.includes(m));
    for (const m of unseen.slice(0, 3)) {
      const res = await tryCallModel(m);
      response = res;
      if (res.ok) {
        usedModel = m;
        break;
      }
      if (res.status === 400 || res.status === 403) break;
    }
  }

  if (!response || !response.ok) {
    const status = response?.status ?? 0;
    const errText = response ? await response.text().catch(() => '') : '';
    if (status === 400 || status === 403) {
      throw new Error(
        'API Key AI Studio tidak valid atau ditolak. Periksa API Key Anda di tombol Mode AI Vision.'
      );
    }
    if (status === 429) {
      throw new Error(
        'Batas kecepatan gratis Google AI Studio sementara tercapai (429). Tunggu 15–30 detik lalu coba lagi.'
      );
    }
    throw new Error(
      `Gagal menghubungi Gemini API (${status}): ${errText.slice(0, 160)}`
    );
  }

  if (usedModel) {
    try {
      localStorage.setItem(GEMINI_MODEL_CACHE_KEY, usedModel);
    } catch {
      // ignore
    }
  }

  onProgress?.('Memproses daftar anggota KK...', 92);
  const json = await response.json();
  const textOut: string =
    json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';

  const cleanedJson = textOut
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
  const jsonMatch = cleanedJson.match(/\{[\s\S]*\}/);
  const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : cleanedJson);

  const noKkRaw =
    parsed.noKk && String(parsed.noKk).toLowerCase() !== 'null'
      ? sanitizeNik(String(parsed.noKk))
      : null;

  const addrParts: string[] = [];
  for (const field of [parsed.alamat, parsed.kelDesa, parsed.kecamatan]) {
    const s =
      field && String(field).toLowerCase() !== 'null'
        ? String(field).trim()
        : '';
    if (s && !addrParts.some((p) => p.toLowerCase() === s.toLowerCase())) {
      addrParts.push(s);
    }
  }

  const rtRwVal =
    parsed.rtRw && String(parsed.rtRw).toLowerCase() !== 'null'
      ? String(parsed.rtRw).trim()
      : null;

  const members: KkMember[] = Array.isArray(parsed.members)
    ? parsed.members
        .map((m: { nama?: unknown; nik?: unknown }) => {
          const cleanNik = sanitizeNik(String(m?.nik || ''));
          const nama = String(m?.nama || '').trim();
          return {
            nama: nama || 'Anggota Keluarga',
            nik: cleanNik,
            nikValid: parseAndValidateNik(cleanNik).isValid,
          };
        })
        .filter((m: KkMember) => m.nik.length > 0)
    : [];

  onProgress?.('Selesai', 100);
  return {
    noKk: noKkRaw && noKkRaw.length > 0 ? noKkRaw : null,
    kepalaKeluarga:
      parsed.kepalaKeluarga &&
      String(parsed.kepalaKeluarga).toLowerCase() !== 'null'
        ? String(parsed.kepalaKeluarga).trim()
        : members[0]?.nama || null,
    alamat: addrParts.length > 0 ? addrParts.join(', ') : null,
    rtRw: rtRwVal,
    members,
    rawText: `[Model: ${usedModel}]\n${textOut}`,
    engine: 'gemini',
  };
}
