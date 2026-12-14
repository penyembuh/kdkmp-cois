import {
  AppSettings,
  Citizen,
  PosProduct,
  ProductRule,
  Transaction,
} from '../types';

export const DEFAULT_POS_PRODUCTS: PosProduct[] = [
  {
    id: 'pos-telur',
    name: 'Telur Ayam Negeri',
    category: 'Sembako',
    unit: 'kg',
    price: 28000,
    stock: 40,
  },
  {
    id: 'pos-tepung',
    name: 'Tepung Terigu 1 kg',
    category: 'Sembako',
    unit: 'bungkus',
    price: 12000,
    stock: 30,
  },
  {
    id: 'pos-mie',
    name: 'Mie Instan Goreng/Kuah',
    category: 'Makanan',
    unit: 'bungkus',
    price: 3500,
    stock: 120,
  },
  {
    id: 'pos-kopi',
    name: 'Kopi Sachet Renteng',
    category: 'Minuman',
    unit: 'renteng',
    price: 15000,
    stock: 25,
  },
  {
    id: 'pos-teh',
    name: 'Teh Celup Kotak',
    category: 'Minuman',
    unit: 'kotak',
    price: 7500,
    stock: 35,
  },
  {
    id: 'pos-galon',
    name: 'Air Mineral Galon Isi Ulang',
    category: 'Minuman',
    unit: 'galon',
    price: 6000,
    stock: 50,
  },
  {
    id: 'pos-sabun',
    name: 'Sabun Cuci Piring 700ml',
    category: 'Kebutuhan Rumah',
    unit: 'pouch',
    price: 14000,
    stock: 20,
  },
  {
    id: 'pos-garam',
    name: 'Garam Beryodium 250g',
    category: 'Bumbu',
    unit: 'bungkus',
    price: 3000,
    stock: 45,
  },
];

export const DEFAULT_PRODUCTS: ProductRule[] = [
  {
    id: 'beras',
    enabled: true,
    label: 'Beras SPHP / Medium',
    shortName: 'Beras',
    unit: 'kg',
    maxQuota: 10,
    period: 'weekly',
    pricePerUnit: 12500,
    step: 5,
    color: 'amber',
    icon: 'wheat',
  },
  {
    id: 'gas',
    enabled: true,
    label: 'Gas LPG 3 kg',
    shortName: 'Gas LPG',
    unit: 'tabung',
    maxQuota: 2,
    period: 'weekly',
    pricePerUnit: 18000,
    step: 1,
    color: 'emerald',
    icon: 'flame',
  },
  {
    id: 'minyak',
    enabled: true,
    label: 'Minyak Goreng (Minyakita)',
    shortName: 'Minyak',
    unit: 'liter',
    maxQuota: 4,
    period: 'weekly',
    pricePerUnit: 15700,
    step: 1,
    color: 'yellow',
    icon: 'droplet',
  },
  {
    id: 'gula',
    enabled: true,
    label: 'Gula Pasir',
    shortName: 'Gula',
    unit: 'kg',
    maxQuota: 2,
    period: 'weekly',
    pricePerUnit: 17500,
    step: 1,
    color: 'sky',
    icon: 'package',
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  koperasiName: 'Koperasi Merah Putih',
  koperasiAddress: 'Unit Sembako & Distribusi Subsidi',
  requireRegisteredCitizen: false,
  strictQuotaLimit: true,
  quotaPerFamilyCard: false,
  addressFilterEnabled: true,
  allowedAddresses: 'Salira',
  strictAddressFilter: false,
  geminiApiKey: '',
  products: DEFAULT_PRODUCTS,
};

export const SEED_CITIZENS: Citizen[] = [
  {
    nik: '3273011508850001',
    nama: 'Budi Santoso',
    alamat: 'Jl. Merdeka No. 12',
    rtRw: '001/002',
    noHp: '081234567890',
    kategori: 'Anggota',
    catatan: 'Anggota aktif sejak 2024',
    createdAt: new Date(Date.now() - 86400000 * 30).toISOString(),
  },
  {
    nik: '3273015204900002',
    nama: 'Siti Aminah',
    alamat: 'Jl. Nusantara No. 5',
    rtRw: '003/001',
    noHp: '081987654321',
    kategori: 'Anggota',
    catatan: 'Usaha warung rumahan',
    createdAt: new Date(Date.now() - 86400000 * 25).toISOString(),
  },
  {
    nik: '3302052107780004',
    nama: 'Slamet Raharjo',
    alamat: 'Gang Melati No. 8',
    rtRw: '002/004',
    noHp: '085611223344',
    kategori: 'Warga Umum',
    catatan: '',
    createdAt: new Date(Date.now() - 86400000 * 14).toISOString(),
  },
  {
    nik: '3578046411950003',
    nama: 'Dewi Lestari',
    alamat: 'Perum Harapan Blok B4',
    rtRw: '005/003',
    noHp: '082199887766',
    kategori: 'Anggota',
    catatan: '',
    createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
  },
];

export function createSeedTransactions(): Transaction[] {
  const now = Date.now();
  return [
    {
      id: 'TRX-1001',
      nik: '3273011508850001',
      namaPembeli: 'Budi Santoso',
      alamatPembeli: 'Jl. Merdeka No. 12 (RT/RW 001/002)',
      items: [
        {
          productId: 'beras',
          label: 'Beras SPHP / Medium',
          shortName: 'Beras',
          qty: 5,
          unit: 'kg',
          pricePerUnit: 12500,
          total: 62500,
        },
        {
          productId: 'gas',
          label: 'Gas LPG 3 kg',
          shortName: 'Gas LPG',
          qty: 1,
          unit: 'tabung',
          pricePerUnit: 18000,
          total: 18000,
        },
        {
          productId: 'minyak',
          label: 'Minyak Goreng (Minyakita)',
          shortName: 'Minyak',
          qty: 2,
          unit: 'liter',
          pricePerUnit: 15700,
          total: 31400,
        },
      ],
      grandTotal: 111900,
      catatan: 'Pembelian rutin mingguan',
      createdAt: new Date(now - 3600000 * 4).toISOString(),
    },
    {
      id: 'TRX-1002',
      nik: '3273015204900002',
      namaPembeli: 'Siti Aminah',
      alamatPembeli: 'Jl. Nusantara No. 5 (RT/RW 003/001)',
      items: [
        {
          productId: 'beras',
          label: 'Beras SPHP / Medium',
          shortName: 'Beras',
          qty: 10,
          unit: 'kg',
          pricePerUnit: 12500,
          total: 125000,
        },
        {
          productId: 'gas',
          label: 'Gas LPG 3 kg',
          shortName: 'Gas LPG',
          qty: 2,
          unit: 'tabung',
          pricePerUnit: 18000,
          total: 36000,
        },
        {
          productId: 'gula',
          label: 'Gula Pasir',
          shortName: 'Gula',
          qty: 2,
          unit: 'kg',
          pricePerUnit: 17500,
          total: 35000,
        },
      ],
      grandTotal: 196000,
      catatan: 'Kuota penuh minggu ini',
      createdAt: new Date(now - 3600000 * 2).toISOString(),
    },
    {
      id: 'TRX-1003',
      nik: '3302052107780004',
      namaPembeli: 'Slamet Raharjo',
      alamatPembeli: 'Gang Melati No. 8 (RT/RW 002/004)',
      items: [
        {
          productId: 'gas',
          label: 'Gas LPG 3 kg',
          shortName: 'Gas LPG',
          qty: 1,
          unit: 'tabung',
          pricePerUnit: 18000,
          total: 18000,
        },
        {
          productId: 'gula',
          label: 'Gula Pasir',
          shortName: 'Gula',
          qty: 1,
          unit: 'kg',
          pricePerUnit: 17500,
          total: 17500,
        },
      ],
      grandTotal: 35500,
      catatan: '',
      createdAt: new Date(now - 3600000 * 1).toISOString(),
    },
  ];
}

/**
 * Migrate legacy settings (where beras & gas were top-level keys) to dynamic products[].
 */
export function migrateSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_SETTINGS;
  const obj = raw as Record<string, unknown>;

  if (Array.isArray(obj.products) && obj.products.length > 0) {
    return {
      ...DEFAULT_SETTINGS,
      ...(obj as Partial<AppSettings>),
      products: obj.products as ProductRule[],
    };
  }

  // Legacy format migration
  const products: ProductRule[] = [];
  const oldBeras = obj.beras as Partial<ProductRule> | undefined;
  const oldGas = obj.gas as Partial<ProductRule> | undefined;

  products.push({
    ...DEFAULT_PRODUCTS[0],
    ...(oldBeras || {}),
    id: 'beras',
    shortName: 'Beras',
    color: 'amber',
    icon: 'wheat',
  });
  products.push({
    ...DEFAULT_PRODUCTS[1],
    ...(oldGas || {}),
    id: 'gas',
    shortName: 'Gas LPG',
    color: 'emerald',
    icon: 'flame',
  });
  // Add new default Minyak & Gula
  products.push(DEFAULT_PRODUCTS[2], DEFAULT_PRODUCTS[3]);

  return {
    koperasiName:
      typeof obj.koperasiName === 'string'
        ? obj.koperasiName
        : DEFAULT_SETTINGS.koperasiName,
    koperasiAddress:
      typeof obj.koperasiAddress === 'string'
        ? obj.koperasiAddress
        : DEFAULT_SETTINGS.koperasiAddress,
    requireRegisteredCitizen: Boolean(obj.requireRegisteredCitizen),
    strictQuotaLimit:
      obj.strictQuotaLimit !== undefined
        ? Boolean(obj.strictQuotaLimit)
        : DEFAULT_SETTINGS.strictQuotaLimit,
    quotaPerFamilyCard:
      obj.quotaPerFamilyCard !== undefined
        ? Boolean(obj.quotaPerFamilyCard)
        : DEFAULT_SETTINGS.quotaPerFamilyCard,
    addressFilterEnabled:
      obj.addressFilterEnabled !== undefined
        ? Boolean(obj.addressFilterEnabled)
        : DEFAULT_SETTINGS.addressFilterEnabled,
    allowedAddresses:
      typeof obj.allowedAddresses === 'string'
        ? obj.allowedAddresses
        : DEFAULT_SETTINGS.allowedAddresses,
    strictAddressFilter:
      obj.strictAddressFilter !== undefined
        ? Boolean(obj.strictAddressFilter)
        : DEFAULT_SETTINGS.strictAddressFilter,
    geminiApiKey:
      typeof obj.geminiApiKey === 'string' ? obj.geminiApiKey : '',
    products,
  };
}

/**
 * Migrate legacy transactions (berasQty / gasQty) to dynamic items[].
 */
export function migrateTransactions(raw: unknown): Transaction[] {
  if (!Array.isArray(raw)) return createSeedTransactions();

  return raw.map((entry) => {
    const t = entry as Record<string, unknown>;
    if (Array.isArray(t.items)) {
      return entry as Transaction;
    }

    const items = [];
    const berasQty = Number(t.berasQty || 0);
    if (berasQty > 0) {
      const berasTotal = Number(t.berasTotal || 0);
      items.push({
        productId: 'beras',
        label: 'Beras SPHP / Medium',
        shortName: 'Beras',
        qty: berasQty,
        unit: String(t.berasUnit || 'kg'),
        pricePerUnit: berasQty > 0 ? Math.round(berasTotal / berasQty) : 12500,
        total: berasTotal,
      });
    }
    const gasQty = Number(t.gasQty || 0);
    if (gasQty > 0) {
      const gasTotal = Number(t.gasTotal || 0);
      items.push({
        productId: 'gas',
        label: 'Gas LPG 3 kg',
        shortName: 'Gas LPG',
        qty: gasQty,
        unit: String(t.gasUnit || 'tabung'),
        pricePerUnit: gasQty > 0 ? Math.round(gasTotal / gasQty) : 18000,
        total: gasTotal,
      });
    }

    return {
      id: String(t.id || `TRX-${Date.now()}`),
      nik: String(t.nik || ''),
      namaPembeli: String(t.namaPembeli || 'Warga'),
      alamatPembeli: String(t.alamatPembeli || ''),
      items,
      grandTotal: Number(t.grandTotal || 0),
      catatan: String(t.catatan || ''),
      createdAt: String(t.createdAt || new Date().toISOString()),
    };
  });
}
