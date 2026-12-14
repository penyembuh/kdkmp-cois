import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  KeyRound,
  Loader2,
  LogOut,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AppSettings,
  Citizen,
  FamilyCard,
  PosProduct,
  ProductColor,
  ProductIcon,
  ProductRule,
  QuotaPeriod,
  Transaction,
} from '../types';
import { exportBackupJson } from '../utils/export';
import { PRODUCT_COLOR_STYLES, ProductIconGlyph } from '../utils/productUi';
import { testGeminiApiKey } from '../utils/ktpOcr';
import { changeAccountPin, sanitizePin } from '../utils/auth';

interface SettingsViewProps {
  accountUsername: string;
  settings: AppSettings;
  citizens: Citizen[];
  familyCards: FamilyCard[];
  posProducts: PosProduct[];
  transactions: Transaction[];
  onSaveSettings: (next: AppSettings) => void;
  onRestoreBackup: (payload: {
    settings?: AppSettings;
    citizens?: Citizen[];
    familyCards?: FamilyCard[];
    posProducts?: PosProduct[];
    transactions?: Transaction[];
  }) => void;
  onResetSeed: () => void;
  onClearAll: () => void;
  onLogout: () => void;
}

const COLOR_OPTIONS: { value: ProductColor; label: string }[] = [
  { value: 'amber', label: 'Oranye' },
  { value: 'emerald', label: 'Hijau' },
  { value: 'yellow', label: 'Kuning' },
  { value: 'sky', label: 'Biru' },
  { value: 'red', label: 'Merah' },
  { value: 'violet', label: 'Ungu' },
];

const ICON_OPTIONS: { value: ProductIcon; label: string }[] = [
  { value: 'wheat', label: 'Beras / Padi' },
  { value: 'flame', label: 'Gas / Api' },
  { value: 'droplet', label: 'Minyak / Cair' },
  { value: 'package', label: 'Gula / Kemasan' },
  { value: 'shopping', label: 'Sembako Umum' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  accountUsername,
  settings,
  citizens,
  familyCards,
  posProducts,
  transactions,
  onSaveSettings,
  onRestoreBackup,
  onResetSeed,
  onClearAll,
  onLogout,
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [testingKey, setTestingKey] = useState(false);
  const [keyTestMsg, setKeyTestMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const updateProduct = (id: string, patch: Partial<ProductRule>) => {
    setDraft((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === id ? { ...p, ...patch } : p
      ),
    }));
  };

  const handleAddProduct = () => {
    const newId = `produk-${Date.now()}`;
    const newProduct: ProductRule = {
      id: newId,
      enabled: true,
      label: 'Produk Baru',
      shortName: 'Produk',
      unit: 'kg',
      maxQuota: 2,
      period: 'weekly',
      pricePerUnit: 15000,
      step: 1,
      color: 'violet',
      icon: 'shopping',
    };
    setDraft((prev) => ({
      ...prev,
      products: [...prev.products, newProduct],
    }));
  };

  const handleRemoveProduct = (product: ProductRule) => {
    if (draft.products.length <= 1) {
      window.alert('Minimal harus ada 1 produk aktif di koperasi.');
      return;
    }
    if (
      window.confirm(
        `Hapus produk "${product.label}" dari daftar pengaturan? (Riwayat transaksi lama tetap aman tersimpan)`
      )
    ) {
      setDraft((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== product.id),
      }));
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('Format JSON tidak valid');
        }
        onRestoreBackup({
          settings: parsed.settings,
          citizens: Array.isArray(parsed.citizens)
            ? parsed.citizens
            : undefined,
          familyCards: Array.isArray(parsed.familyCards)
            ? parsed.familyCards
            : undefined,
          posProducts: Array.isArray(parsed.posProducts)
            ? parsed.posProducts
            : undefined,
          transactions: Array.isArray(parsed.transactions)
            ? parsed.transactions
            : undefined,
        });
        setBackupNotice('Backup berhasil dipulihkan!');
      } catch {
        setBackupNotice('Gagal membaca file backup JSON. Pastikan file benar.');
      } finally {
        if (fileRef.current) fileRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">
          Pengaturan Produk, Kuota &amp; Data
        </h2>
        <p className="text-sm text-slate-500">
          Kelola daftar produk (Beras, Gas, Minyak, Gula, atau tambah produk
          baru), batas kuota per NIK, harga jual, dan backup data lokal.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Identitas Koperasi */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="mb-4 text-sm font-extrabold text-slate-900">
            Identitas Koperasi
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Nama Koperasi
              </label>
              <input
                type="text"
                value={draft.koperasiName}
                onChange={(e) =>
                  setDraft({ ...draft, koperasiName: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-medium"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Subjudul / Alamat (Tampil di Struk)
              </label>
              <input
                type="text"
                value={draft.koperasiAddress}
                onChange={(e) =>
                  setDraft({ ...draft, koperasiAddress: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Kelola Produk & Kuota */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Pengaturan Produk &amp; Kuota ({draft.products.length})
              </h3>
              <p className="text-xs text-slate-500">
                Ubah harga, satuan, batas kuota per NIK, atau tambah produk
                sembako baru.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddProduct}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              Tambah Produk Baru
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {draft.products.map((product) => {
              const style =
                PRODUCT_COLOR_STYLES[product.color] ||
                PRODUCT_COLOR_STYLES.amber;
              return (
                <div
                  key={product.id}
                  className={`rounded-2xl border bg-white p-5 shadow-xs ${
                    product.enabled
                      ? 'border-slate-200'
                      : 'border-slate-200 opacity-70'
                  }`}
                >
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${style.iconBg}`}
                      >
                        <ProductIconGlyph
                          icon={product.icon}
                          className="h-5 w-5"
                        />
                      </div>
                      <h4 className="text-sm font-extrabold text-slate-900">
                        {product.label || 'Produk'}
                      </h4>
                    </div>

                    <div className="flex items-center gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-600">
                        <input
                          type="checkbox"
                          checked={product.enabled}
                          onChange={(e) =>
                            updateProduct(product.id, {
                              enabled: e.target.checked,
                            })
                          }
                          className="h-4 w-4 rounded text-red-600"
                        />
                        Aktif
                      </label>
                      <button
                        type="button"
                        onClick={() => handleRemoveProduct(product)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Hapus produk"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Nama Lengkap Produk
                        </label>
                        <input
                          type="text"
                          value={product.label}
                          onChange={(e) =>
                            updateProduct(product.id, { label: e.target.value })
                          }
                          placeholder="Contoh: Minyak Goreng (Minyakita)"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Nama Singkat
                        </label>
                        <input
                          type="text"
                          value={product.shortName}
                          onChange={(e) =>
                            updateProduct(product.id, {
                              shortName: e.target.value,
                            })
                          }
                          placeholder="Minyak"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Maksimal Kuota / NIK
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={product.maxQuota}
                          onChange={(e) =>
                            updateProduct(product.id, {
                              maxQuota: Math.max(1, Number(e.target.value)),
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Satuan
                        </label>
                        <input
                          type="text"
                          value={product.unit}
                          onChange={(e) =>
                            updateProduct(product.id, { unit: e.target.value })
                          }
                          placeholder="kg / liter / tabung / bungkus"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Periode Reset
                        </label>
                        <select
                          value={product.period}
                          onChange={(e) =>
                            updateProduct(product.id, {
                              period: e.target.value as QuotaPeriod,
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-sm"
                        >
                          <option value="daily">Harian</option>
                          <option value="weekly">Mingguan</option>
                          <option value="monthly">Bulanan</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Harga (Rp)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={100}
                          value={product.pricePerUnit}
                          onChange={(e) =>
                            updateProduct(product.id, {
                              pricePerUnit: Math.max(0, Number(e.target.value)),
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Kelipatan (+/-)
                        </label>
                        <input
                          type="number"
                          min={0.5}
                          step={0.5}
                          value={product.step}
                          onChange={(e) =>
                            updateProduct(product.id, {
                              step: Math.max(0.5, Number(e.target.value)),
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Warna Label
                        </label>
                        <select
                          value={product.color}
                          onChange={(e) =>
                            updateProduct(product.id, {
                              color: e.target.value as ProductColor,
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-medium"
                        >
                          {COLOR_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Ikon
                        </label>
                        <select
                          value={product.icon}
                          onChange={(e) =>
                            updateProduct(product.id, {
                              icon: e.target.value as ProductIcon,
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-medium"
                        >
                          {ICON_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Mode Validasi */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2">
            <Shield className="h-4 w-4 text-red-600" />
            <h3 className="text-sm font-extrabold text-slate-900">
              Kebijakan Validasi Kasir &amp; Scan KTP
            </h3>
          </div>

          <div className="space-y-3">
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
              <input
                type="checkbox"
                checked={draft.strictQuotaLimit}
                onChange={(e) =>
                  setDraft({ ...draft, strictQuotaLimit: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 rounded text-red-600"
              />
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Blokir otomatis jika melebihi batas kuota
                </p>
                <p className="text-xs text-slate-500">
                  Jika dimatikan, kasir hanya mendapat peringatan merah namun
                  tetap bisa mencatat transaksi di atas kuota.
                </p>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
              <input
                type="checkbox"
                checked={draft.requireRegisteredCitizen}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    requireRegisteredCitizen: e.target.checked,
                  })
                }
                className="mt-0.5 h-4 w-4 rounded text-red-600"
              />
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Wajib terdaftar di Daftar Warga / Anggota
                </p>
                <p className="text-xs text-slate-500">
                  Hanya NIK yang sudah dimasukkan ke menu Daftar Warga yang
                  diizinkan membeli.
                </p>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-sky-100 bg-sky-50/60 p-3.5">
              <input
                type="checkbox"
                checked={draft.quotaPerFamilyCard}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    quotaPerFamilyCard: e.target.checked,
                  })
                }
                className="mt-0.5 h-4 w-4 rounded text-sky-600"
              />
              <div>
                <p className="text-sm font-bold text-sky-950">
                  Hitung kuota gabungan per Kartu Keluarga (1 KK = 1 Kuota)
                </p>
                <p className="text-xs text-sky-800">
                  Mencegah 1 rumah membeli berkali-kali pakai KTP anggota
                  keluarga berbeda. Berlaku otomatis untuk NIK yang sudah
                  tersimpan di menu <strong>Daftar KK</strong>.
                </p>
              </div>
            </label>

            <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-emerald-950">
                    Pengaturan Wilayah / Alamat KTP
                  </p>
                  <p className="text-xs text-emerald-800">
                    Cocokkan otomatis alamat hasil scan KTP (misal: Salira).
                    Pisahkan dengan koma jika lebih dari satu wilayah.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-emerald-900">
                  <input
                    type="checkbox"
                    checked={draft.addressFilterEnabled}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        addressFilterEnabled: e.target.checked,
                      })
                    }
                    className="h-4 w-4 rounded text-emerald-600"
                  />
                  Aktifkan Filter Alamat
                </label>
              </div>

              {draft.addressFilterEnabled && (
                <div className="space-y-2.5 pt-1">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-emerald-900">
                      Kata Kunci Wilayah / Desa / Kelurahan yang Cocok
                    </label>
                    <input
                      type="text"
                      value={draft.allowedAddresses}
                      onChange={(e) =>
                        setDraft({ ...draft, allowedAddresses: e.target.value })
                      }
                      placeholder="Contoh: Salira, Kp Sitong, Pulo Ampel"
                      className="w-full rounded-xl border border-emerald-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-emerald-900">
                    <input
                      type="checkbox"
                      checked={draft.strictAddressFilter}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          strictAddressFilter: e.target.checked,
                        })
                      }
                      className="h-4 w-4 rounded text-red-600"
                    />
                    Blokir transaksi otomatis jika alamat KTP tidak cocok wilayah
                    di atas
                  </label>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-violet-100 bg-violet-50/50 p-3.5">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-bold text-violet-900">
                  Google AI Studio API Key untuk Scan KTP AI Vision (Rekomendasi
                  untuk Online)
                </label>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-bold text-violet-700 underline hover:text-violet-900"
                >
                  Ambil API Key Gratis →
                </a>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="password"
                  value={draft.geminiApiKey || ''}
                  onChange={(e) => {
                    setDraft({ ...draft, geminiApiKey: e.target.value });
                    setKeyTestMsg(null);
                  }}
                  placeholder="Tempel AIza... dari aistudio.google.com/apikey"
                  className="min-w-[220px] flex-1 rounded-xl border border-violet-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-violet-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={testingKey || !(draft.geminiApiKey || '').trim()}
                  onClick={async () => {
                    setTestingKey(true);
                    setKeyTestMsg(null);
                    const res = await testGeminiApiKey(
                      draft.geminiApiKey || ''
                    );
                    setTestingKey(false);
                    setKeyTestMsg(
                      res.ok
                        ? {
                            ok: true,
                            text: `Terhubung! Model aktif: ${res.model} (jangan lupa klik Simpan Semua Pengaturan)`,
                          }
                        : {
                            ok: false,
                            text: res.error || 'Gagal menguji API Key.',
                          }
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-violet-300 bg-white px-3.5 py-2 text-xs font-bold text-violet-700 hover:bg-violet-100 disabled:opacity-40"
                >
                  {testingKey && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Tes Koneksi
                </button>
              </div>
              {keyTestMsg && (
                <p
                  className={`mt-2 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    keyTestMsg.ok
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-red-100 text-red-700'
                  }`}
                >
                  {keyTestMsg.text}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-red-700"
          >
            <Save className="h-4 w-4" />
            Simpan Semua Pengaturan
          </button>
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              Pengaturan tersimpan!
            </span>
          )}
        </div>
      </form>

      {/* Keamanan Akun KDKMP (Ubah PIN 6 Digit) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-red-600" />
            <h3 className="text-sm font-extrabold text-slate-900">
              Keamanan Akun KDKMP (@{accountUsername})
            </h3>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar / Kunci Layar
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              PIN Lama (6 Digit)
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={oldPin}
              onChange={(e) => {
                setOldPin(sanitizePin(e.target.value));
                setPinMsg(null);
              }}
              placeholder="••••••"
              className="font-mono-nik w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              PIN Baru (6 Digit)
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPin}
              onChange={(e) => {
                setNewPin(sanitizePin(e.target.value));
                setPinMsg(null);
              }}
              placeholder="••••••"
              className="font-mono-nik w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Konfirmasi PIN Baru
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={confirmNewPin}
              onChange={(e) => {
                setConfirmNewPin(sanitizePin(e.target.value));
                setPinMsg(null);
              }}
              placeholder="••••••"
              className="font-mono-nik w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={
              oldPin.length !== 6 ||
              newPin.length !== 6 ||
              confirmNewPin.length !== 6
            }
            onClick={async () => {
              if (newPin !== confirmNewPin) {
                setPinMsg({
                  ok: false,
                  text: 'Konfirmasi PIN baru tidak cocok.',
                });
                return;
              }
              const res = await changeAccountPin(
                accountUsername,
                oldPin,
                newPin
              );
              if (res.ok) {
                setOldPin('');
                setNewPin('');
                setConfirmNewPin('');
                setPinMsg({ ok: true, text: 'PIN 6 digit berhasil diubah!' });
              } else {
                setPinMsg({
                  ok: false,
                  text: res.error || 'Gagal mengubah PIN.',
                });
              }
            }}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40"
          >
            Ubah PIN 6 Digit
          </button>
          {pinMsg && (
            <span
              className={`text-xs font-semibold ${
                pinMsg.ok ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {pinMsg.text}
            </span>
          )}
        </div>
      </div>

      {/* Backup & Restore */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center gap-2">
          <Database className="h-4 w-4 text-slate-600" />
          <h3 className="text-sm font-extrabold text-slate-900">
            Backup &amp; Kelola Data Lokal
          </h3>
        </div>
        <p className="mb-4 text-xs text-slate-500">
          Data tersimpan otomatis di browser perangkat ini. Lakukan backup JSON
          secara berkala agar data aman.
        </p>

        {backupNotice && (
          <div className="mb-4 rounded-xl bg-sky-50 px-4 py-2.5 text-xs font-semibold text-sky-800">
            {backupNotice}
          </div>
        )}

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() =>
              exportBackupJson({
                settings,
                citizens,
                familyCards,
                posProducts,
                transactions,
              })
            }
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-emerald-600" />
            Unduh Backup (JSON)
          </button>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4 text-sky-600" />
            Pulihkan Backup (JSON)
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJson}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  'Reset semua data ke data contoh awal (Beras, Gas, Minyak, Gula)? Data sekarang akan diganti.'
                )
              ) {
                onResetSeed();
              }
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100"
          >
            <RotateCcw className="h-4 w-4" />
            Muat Data Contoh
          </button>

          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  'Hapus SEMUA daftar warga dan riwayat transaksi? Pastikan Anda sudah mengunduh backup terlebih dahulu.'
                )
              ) {
                onClearAll();
              }
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
          >
            <Trash2 className="h-4 w-4" />
            Kosongkan Semua Data
          </button>
        </div>
      </div>
    </div>
  );
};
