export type QuotaPeriod = 'daily' | 'weekly' | 'monthly';

export type ProductColor = 'amber' | 'emerald' | 'yellow' | 'sky' | 'red' | 'violet';

export type ProductIcon = 'wheat' | 'flame' | 'droplet' | 'package' | 'shopping';

export interface ProductRule {
  id: string;
  enabled: boolean;
  label: string;
  shortName: string;
  unit: string;
  maxQuota: number;
  period: QuotaPeriod;
  pricePerUnit: number;
  step: number;
  color: ProductColor;
  icon: ProductIcon;
}

export interface AppSettings {
  koperasiName: string;
  koperasiAddress: string;
  requireRegisteredCitizen: boolean;
  strictQuotaLimit: boolean;
  quotaPerFamilyCard: boolean;
  addressFilterEnabled: boolean;
  allowedAddresses: string;
  strictAddressFilter: boolean;
  geminiApiKey?: string;
  products: ProductRule[];
}

export interface Citizen {
  nik: string;
  nama: string;
  alamat: string;
  rtRw: string;
  noHp: string;
  kategori: 'Anggota' | 'Warga Umum';
  catatan: string;
  createdAt: string;
}

export interface FamilyCardMember {
  nama: string;
  nik: string;
}

export interface FamilyCard {
  noKk: string;
  kepalaKeluarga: string;
  alamat: string;
  rtRw: string;
  members: FamilyCardMember[];
  catatan: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionItem {
  productId: string;
  label: string;
  shortName: string;
  qty: number;
  unit: string;
  pricePerUnit: number;
  total: number;
}

export type PaymentMethod = 'Tunai' | 'QRIS' | 'Transfer';

export interface PosProduct {
  id: string;
  name: string;
  category: string;
  unit: string;
  price: number;
  stock: number;
  sku?: string;
}

export interface Transaction {
  id: string;
  source?: 'nik' | 'pos';
  nik: string;
  noKk?: string;
  namaPembeli: string;
  alamatPembeli: string;
  items: TransactionItem[];
  grandTotal: number;
  paymentMethod?: PaymentMethod;
  amountPaid?: number;
  changeAmount?: number;
  catatan: string;
  createdAt: string; // ISO string
}

export interface NikInfo {
  raw: string;
  formatted: string;
  isValid: boolean;
  error?: string;
  provinsiCode?: string;
  provinsiName?: string;
  kabupatenCode?: string;
  kecamatanCode?: string;
  tanggalLahir?: string; // DD-MM-YYYY
  usia?: number;
  jenisKelamin?: 'Laki-laki' | 'Perempuan';
}

export interface QuotaStatus {
  productId: string;
  label: string;
  shortName: string;
  enabled: boolean;
  period: QuotaPeriod;
  periodLabel: string;
  maxQuota: number;
  usedQuota: number;
  remainingQuota: number;
  unit: string;
  isAvailable: boolean;
  percentUsed: number;
  lastPurchaseAt: string | null;
}

export type ActiveTab =
  | 'cek-nik'
  | 'pos'
  | 'ringkasan'
  | 'riwayat'
  | 'warga'
  | 'kk'
  | 'pengaturan';
