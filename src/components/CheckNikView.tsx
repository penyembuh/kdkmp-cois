import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileText,
  History,
  MapPin,
  Minus,
  Plus,
  Printer,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AppSettings,
  Citizen,
  FamilyCard,
  Transaction,
  TransactionItem,
} from '../types';
import { formatNik, parseAndValidateNik, sanitizeNik } from '../utils/nik';
import {
  calculateQuotaStatus,
  formatDateTime,
  formatRupiah,
  getPeriodShortLabel,
} from '../utils/quota';
import { PRODUCT_COLOR_STYLES, ProductIconGlyph } from '../utils/productUi';
import { checkAddressEligibility } from '../utils/address';
import { KtpScannerModal, ScanDocType } from './KtpScannerModal';

interface CheckNikViewProps {
  initialNik?: string;
  onClearInitialNik?: () => void;
  openScannerType?: ScanDocType | null;
  onClearOpenScannerType?: () => void;
  settings: AppSettings;
  citizens: Citizen[];
  familyCards: FamilyCard[];
  transactions: Transaction[];
  onAddTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => Transaction;
  onSaveCitizen: (citizen: Citizen) => void;
  onSaveFamilyCard: (card: FamilyCard) => void;
  onImportCitizens: (citizens: Citizen[]) => number;
  onSaveGeminiKey: (key: string) => void;
  onShowReceipt: (tx: Transaction) => void;
}

export const CheckNikView: React.FC<CheckNikViewProps> = ({
  initialNik,
  onClearInitialNik,
  openScannerType,
  onClearOpenScannerType,
  settings,
  citizens,
  familyCards,
  transactions,
  onAddTransaction,
  onSaveCitizen,
  onSaveFamilyCard,
  onImportCitizens,
  onSaveGeminiKey,
  onShowReceipt,
}) => {
  const [nikInput, setNikInput] = useState('');
  const [noKkPembeli, setNoKkPembeli] = useState('');
  const [namaPembeli, setNamaPembeli] = useState('');
  const [alamatPembeli, setAlamatPembeli] = useState('');
  const [catatan, setCatatan] = useState('');
  const [saveAsCitizen, setSaveAsCitizen] = useState(true);

  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [savedSuccessMsg, setSavedSuccessMsg] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerDocType, setScannerDocType] = useState<ScanDocType>('ktp');

  const inputRef = useRef<HTMLInputElement>(null);
  const scannedMetaRef = useRef<{
    nik: string;
    nama?: string;
    alamat?: string;
  } | null>(null);

  useEffect(() => {
    if (initialNik) {
      setNikInput(sanitizeNik(initialNik));
      onClearInitialNik?.();
    }
  }, [initialNik, onClearInitialNik]);

  useEffect(() => {
    if (openScannerType) {
      setScannerDocType(openScannerType);
      setScannerOpen(true);
      onClearOpenScannerType?.();
    }
  }, [openScannerType, onClearOpenScannerType]);

  const activeProducts = useMemo(
    () => settings.products.filter((p) => p.enabled),
    [settings.products]
  );

  const nikInfo = useMemo(() => parseAndValidateNik(nikInput), [nikInput]);

  const matchedCitizen = useMemo(() => {
    if (!nikInfo.isValid) return undefined;
    return citizens.find((c) => c.nik === nikInfo.raw);
  }, [citizens, nikInfo]);

  const matchedFamilyCard = useMemo(() => {
    if (!nikInfo.isValid) return undefined;
    return familyCards.find((kk) =>
      kk.members.some((m) => m.nik === nikInfo.raw)
    );
  }, [familyCards, nikInfo]);

  const matchedKkMember = useMemo(() => {
    if (!matchedFamilyCard || !nikInfo.isValid) return undefined;
    return matchedFamilyCard.members.find((m) => m.nik === nikInfo.raw);
  }, [matchedFamilyCard, nikInfo]);

  const familyMemberNiks = useMemo(() => {
    if (!matchedFamilyCard) return undefined;
    return matchedFamilyCard.members
      .map((m) => m.nik)
      .filter((n) => n.length === 16);
  }, [matchedFamilyCard]);

  // Check if another member in the same KK already made a purchase in the last 7 days
  const otherFamilyBuyer = useMemo(() => {
    if (!matchedFamilyCard || !nikInfo.isValid) return null;
    const otherNiks = new Set(
      matchedFamilyCard.members
        .map((m) => m.nik)
        .filter((n) => n && n !== nikInfo.raw)
    );
    if (otherNiks.size === 0) return null;
    const weekAgo = Date.now() - 86400000 * 7;
    return (
      transactions.find(
        (t) => otherNiks.has(t.nik) && new Date(t.createdAt).getTime() >= weekAgo
      ) || null
    );
  }, [matchedFamilyCard, nikInfo, transactions]);

  useEffect(() => {
    setFormError(null);
    setSavedSuccessMsg(null);
    setQuantities({});
    setCatatan('');

    const kkAlamat = matchedFamilyCard
      ? matchedFamilyCard.rtRw
        ? `${matchedFamilyCard.alamat} (RT/RW ${matchedFamilyCard.rtRw})`
        : matchedFamilyCard.alamat
      : '';
    const scannedMeta =
      scannedMetaRef.current && scannedMetaRef.current.nik === nikInfo.raw
        ? scannedMetaRef.current
        : null;

    setNoKkPembeli(matchedFamilyCard?.noKk || '');

    if (matchedCitizen) {
      setNamaPembeli(matchedCitizen.nama);
      const citizenAlamat = matchedCitizen.rtRw
        ? `${matchedCitizen.alamat} (RT/RW ${matchedCitizen.rtRw})`
        : matchedCitizen.alamat;
      setAlamatPembeli(citizenAlamat || kkAlamat || scannedMeta?.alamat || '');
    } else if (matchedKkMember || matchedFamilyCard) {
      setNamaPembeli(matchedKkMember?.nama || scannedMeta?.nama || '');
      setAlamatPembeli(kkAlamat || scannedMeta?.alamat || '');
    } else if (scannedMeta) {
      setNamaPembeli(scannedMeta.nama || '');
      setAlamatPembeli(scannedMeta.alamat || '');
    } else {
      setNamaPembeli('');
      setAlamatPembeli('');
    }
  }, [nikInfo.raw, matchedCitizen, matchedFamilyCard, matchedKkMember]);

  const quotaMap = useMemo(() => {
    const map: Record<string, ReturnType<typeof calculateQuotaStatus>> = {};
    if (!nikInfo.isValid) return map;
    const related = settings.quotaPerFamilyCard ? familyMemberNiks : undefined;
    for (const p of activeProducts) {
      map[p.id] = calculateQuotaStatus(
        nikInfo.raw,
        p,
        transactions,
        new Date(),
        related
      );
    }
    return map;
  }, [
    nikInfo,
    activeProducts,
    transactions,
    settings.quotaPerFamilyCard,
    familyMemberNiks,
  ]);

  const nikHistory = useMemo(() => {
    if (!nikInfo.isValid) return [];
    return transactions
      .filter((t) => t.nik === nikInfo.raw)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }, [nikInfo, transactions]);

  const isBlockedByRegistration =
    nikInfo.isValid &&
    settings.requireRegisteredCitizen &&
    !matchedCitizen &&
    !matchedFamilyCard;

  const addressCheck = useMemo(
    () =>
      checkAddressEligibility(
        alamatPembeli,
        settings.addressFilterEnabled,
        settings.allowedAddresses
      ),
    [alamatPembeli, settings.addressFilterEnabled, settings.allowedAddresses]
  );

  const isBlockedByAddress =
    nikInfo.isValid &&
    addressCheck.enabled &&
    settings.strictAddressFilter &&
    !addressCheck.isMatch;

  const anyExceedsQuota = activeProducts.some((p) => {
    const q = quantities[p.id] || 0;
    const status = quotaMap[p.id];
    return status && q > status.remainingQuota;
  });

  const isBlockedByQuota = settings.strictQuotaLimit && anyExceedsQuota;

  const selectedItems: TransactionItem[] = useMemo(() => {
    const list: TransactionItem[] = [];
    for (const p of activeProducts) {
      const qty = quantities[p.id] || 0;
      if (qty > 0) {
        list.push({
          productId: p.id,
          label: p.label,
          shortName: p.shortName,
          qty,
          unit: p.unit,
          pricePerUnit: p.pricePerUnit,
          total: qty * p.pricePerUnit,
        });
      }
    }
    return list;
  }, [activeProducts, quantities]);

  const grandTotal = useMemo(
    () => selectedItems.reduce((sum, i) => sum + i.total, 0),
    [selectedItems]
  );

  const handleNikChange = (val: string) => {
    setNikInput(sanitizeNik(val));
  };

  const handleClear = () => {
    setNikInput('');
    setNamaPembeli('');
    setAlamatPembeli('');
    setCatatan('');
    setQuantities({});
    setFormError(null);
    inputRef.current?.focus();
  };

  const adjustQty = (productId: string, delta: number) => {
    setFormError(null);
    setQuantities((prev) => {
      const current = prev[productId] || 0;
      const next = Math.max(0, Number((current + delta).toFixed(2)));
      return { ...prev, [productId]: next };
    });
  };

  const processTransaction = (openReceiptAfter: boolean) => {
    setFormError(null);
    setSavedSuccessMsg(null);

    if (!nikInfo.isValid) {
      setFormError('NIK belum valid. Pastikan terdiri dari 16 digit yang benar.');
      return;
    }

    if (isBlockedByRegistration) {
      setFormError(
        'Mode Wajib Terdaftar aktif. NIK ini belum ada di Daftar Warga/KK.'
      );
      return;
    }

    if (isBlockedByAddress) {
      setFormError(
        `Alamat pembeli tidak termasuk wilayah layanan (${addressCheck.allowedKeywords.join(', ')}).`
      );
      return;
    }

    if (selectedItems.length === 0) {
      setFormError('Pilih minimal 1 produk untuk dicatat.');
      return;
    }

    if (isBlockedByQuota) {
      setFormError(
        'Jumlah melebihi sisa kuota periode ini. Kurangi jumlah atau ubah aturan di Pengaturan.'
      );
      return;
    }

    const finalNama = namaPembeli.trim() || 'Warga (Tanpa Nama)';
    const finalAlamat = alamatPembeli.trim();
    const cleanNoKk = sanitizeNik(noKkPembeli);

    const rtMatch = finalAlamat.match(/\(RT\/RW\s*([0-9/]+)\)/i);
    const parsedRtRw = rtMatch ? rtMatch[1].trim() : '';
    const parsedAlamatOnly = rtMatch
      ? finalAlamat.replace(rtMatch[0], '').trim()
      : finalAlamat;

    if (!matchedCitizen && saveAsCitizen && namaPembeli.trim()) {
      onSaveCitizen({
        nik: nikInfo.raw,
        nama: finalNama,
        alamat: parsedAlamatOnly,
        rtRw: parsedRtRw,
        noHp: '',
        kategori: 'Warga Umum',
        catatan: cleanNoKk
          ? `No. KK: ${cleanNoKk}`
          : 'Terdaftar otomatis saat transaksi',
        createdAt: new Date().toISOString(),
      });
    } else if (matchedCitizen && !matchedCitizen.alamat && parsedAlamatOnly) {
      onSaveCitizen({
        ...matchedCitizen,
        alamat: parsedAlamatOnly,
        rtRw: matchedCitizen.rtRw || parsedRtRw,
      });
    }

    const createdTx = onAddTransaction({
      nik: nikInfo.raw,
      noKk: cleanNoKk.length === 16 ? cleanNoKk : undefined,
      namaPembeli: finalNama,
      alamatPembeli: finalAlamat,
      items: selectedItems,
      grandTotal,
      catatan: catatan.trim(),
    });

    setQuantities({});
    setCatatan('');
    if (openReceiptAfter) {
      onShowReceipt(createdTx);
    } else {
      setSavedSuccessMsg(
        `Transaksi ${createdTx.id} atas nama ${createdTx.namaPembeli} (${formatRupiah(
          createdTx.grandTotal
        )}) berhasil disimpan!`
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    processTransaction(true);
  };

  const productSummaryNames = activeProducts.map((p) => p.shortName).join(', ');

  return (
    <div className="space-y-6">
      {/* Hero NIK Search Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 sm:text-xl">
              Cek NIK Pembeli
            </h2>
            <p className="text-sm text-slate-500">
              Masukkan 16 digit NIK atau scan KTP untuk cek kuota{' '}
              {productSummaryNames || 'produk koperasi'}.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              nikInput.length === 16
                ? nikInfo.isValid
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-red-50 text-red-700 ring-1 ring-red-200'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {nikInput.length}/16 digit
          </span>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              inputMode="numeric"
              autoFocus
              value={formatNik(nikInput)}
              onChange={(e) => handleNikChange(e.target.value)}
              placeholder="Contoh: 3273 0115 0885 0001"
              className="font-mono-nik w-full rounded-xl border-2 border-slate-200 bg-slate-50/70 py-4 pr-12 pl-12 text-lg font-bold text-slate-900 placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:text-slate-400 focus:border-red-500 focus:bg-white focus:outline-none sm:text-2xl"
            />
            {nikInput && (
              <button
                type="button"
                onClick={handleClear}
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                title="Hapus NIK"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => {
                setScannerDocType('ktp');
                setScannerOpen(true);
              }}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-4 text-sm font-bold text-white shadow-xs transition hover:bg-red-700 sm:flex-initial sm:px-5"
            >
              <Camera className="h-5 w-5" />
              <span>Scan KTP</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setScannerDocType('kk');
                setScannerOpen(true);
              }}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-4 text-sm font-bold text-white shadow-xs transition hover:bg-slate-800 sm:flex-initial sm:px-5"
            >
              <FileText className="h-5 w-5" />
              <span>Scan KK</span>
            </button>
          </div>
        </div>

        {!nikInput && citizens.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Coba cepat:</span>
            {citizens.slice(0, 3).map((c) => (
              <button
                key={c.nik}
                type="button"
                onClick={() => setNikInput(c.nik)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700"
              >
                {c.nama}{' '}
                <span className="font-mono-nik text-[11px] text-slate-400">
                  ({c.nik.slice(0, 6)}…)
                </span>
              </button>
            ))}
          </div>
        )}

        {nikInput.length > 0 && !nikInfo.isValid && (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <AlertCircle className="h-5 w-5 shrink-0 text-amber-600" />
            <span>{nikInfo.error}</span>
          </div>
        )}
      </div>

      {/* Valid NIK Result Area */}
      {nikInfo.isValid && (
        <>
          {/* Identity Banner */}
          <div
            className={`rounded-2xl border p-5 shadow-xs ${
              isBlockedByRegistration
                ? 'border-red-200 bg-red-50/70'
                : matchedCitizen
                ? 'border-emerald-200 bg-emerald-50/50'
                : 'border-sky-200 bg-sky-50/50'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    isBlockedByRegistration
                      ? 'bg-red-100 text-red-700'
                      : matchedCitizen
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-sky-100 text-sky-700'
                  }`}
                >
                  {isBlockedByRegistration ? (
                    <ShieldAlert className="h-6 w-6" />
                  ) : matchedCitizen ? (
                    <UserCheck className="h-6 w-6" />
                  ) : (
                    <ShieldCheck className="h-6 w-6" />
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-extrabold text-slate-900">
                      {matchedCitizen
                        ? matchedCitizen.nama
                        : matchedKkMember
                        ? matchedKkMember.nama
                        : 'NIK Valid — Belum Terdaftar di Daftar Warga'}
                    </h3>
                    {matchedCitizen && (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                        {matchedCitizen.kategori}
                      </span>
                    )}
                    {!matchedCitizen && matchedKkMember && (
                      <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-bold text-sky-800">
                        Anggota KK
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-0.5">
                    <p className="font-mono-nik text-sm font-semibold text-slate-700">
                      NIK: {nikInfo.formatted}
                    </p>
                    {(noKkPembeli || matchedFamilyCard?.noKk) && (
                      <p className="font-mono-nik text-sm font-semibold text-slate-700">
                        No. KK:{' '}
                        {formatNik(noKkPembeli || matchedFamilyCard?.noKk || '')}
                      </p>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      Prov. {nikInfo.provinsiName}
                    </span>
                    <span>
                      {nikInfo.jenisKelamin} • Lahir {nikInfo.tanggalLahir} (
                      {nikInfo.usia} thn)
                    </span>
                    {matchedCitizen?.alamat && (
                      <span>
                        Alamat: {matchedCitizen.alamat}
                        {matchedCitizen.rtRw
                          ? ` RT/RW ${matchedCitizen.rtRw}`
                          : ''}
                      </span>
                    )}
                  </div>
                  {matchedFamilyCard && (
                    <div className="mt-2 inline-flex flex-wrap items-center gap-2 rounded-lg bg-slate-900/5 px-2.5 py-1 text-xs font-semibold text-slate-800">
                      <FileText className="h-3.5 w-3.5 text-slate-600" />
                      <span>
                        KK:{' '}
                        <span className="font-mono-nik">
                          {formatNik(matchedFamilyCard.noKk)}
                        </span>{' '}
                        ({matchedFamilyCard.kepalaKeluarga},{' '}
                        {matchedFamilyCard.members.length} anggota)
                      </span>
                      {settings.quotaPerFamilyCard && (
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                          Kuota Gabungan 1 KK
                        </span>
                      )}
                    </div>
                  )}
                  {otherFamilyBuyer && (
                    <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">
                      Info KK: Anggota lain di KK yang sama (
                      <strong>{otherFamilyBuyer.namaPembeli}</strong>) sudah
                      bertransaksi pada{' '}
                      {formatDateTime(otherFamilyBuyer.createdAt)}.
                    </p>
                  )}
                </div>
              </div>

              {isBlockedByRegistration && (
                <span className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white">
                  WAJIB TERDAFTAR
                </span>
              )}
            </div>
          </div>

          {/* Dynamic Quota Cards Grid */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {activeProducts.map((product) => {
              const quota = quotaMap[product.id];
              if (!quota) return null;
              const style =
                PRODUCT_COLOR_STYLES[product.color] ||
                PRODUCT_COLOR_STYLES.amber;
              return (
                <div
                  key={product.id}
                  className={`rounded-2xl border bg-white p-5 shadow-xs ${
                    quota.isAvailable
                      ? 'border-slate-200'
                      : 'border-red-200 bg-red-50/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-11 w-11 items-center justify-center rounded-xl ${style.iconBg}`}
                      >
                        <ProductIconGlyph
                          icon={product.icon}
                          className="h-6 w-6"
                        />
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-900">
                          {product.label}
                        </h4>
                        <p className="text-xs text-slate-500">
                          Kuota {quota.periodLabel} •{' '}
                          {formatRupiah(product.pricePerUnit)}/{quota.unit}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                        quota.isAvailable
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {quota.isAvailable ? 'LAYAK BELI' : 'KUOTA HABIS'}
                    </span>
                  </div>

                  <div className="mt-4">
                    <div className="mb-1.5 flex items-baseline justify-between">
                      <span className="text-xs font-medium text-slate-500">
                        Terpakai: {quota.usedQuota} / {quota.maxQuota}{' '}
                        {quota.unit}
                      </span>
                      <span className="text-sm font-extrabold text-slate-900">
                        Sisa: {quota.remainingQuota} {quota.unit}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          quota.percentUsed >= 100
                            ? 'bg-red-500'
                            : quota.percentUsed >= 75
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                        }`}
                        style={{ width: `${quota.percentUsed}%` }}
                      />
                    </div>
                    <p className="mt-2 text-[11px] text-slate-500">
                      {quota.lastPurchaseAt
                        ? `Terakhir beli: ${formatDateTime(
                            quota.lastPurchaseAt
                          )}`
                        : `Belum pernah membeli ${product.shortName.toLowerCase()}`}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Checkout Form */}
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
          >
            <div className="mb-5 flex items-center gap-2.5 border-b border-slate-100 pb-4">
              <ShoppingBag className="h-5 w-5 text-red-600" />
              <h3 className="text-base font-extrabold text-slate-900">
                Catat Penjualan Baru
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Nama Pembeli
                </label>
                <input
                  type="text"
                  value={namaPembeli}
                  onChange={(e) => setNamaPembeli(e.target.value)}
                  placeholder="Masukkan nama sesuai KTP/KK"
                  required
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-red-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  No. KK (Opsional / Otomatis dari KK)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatNik(noKkPembeli)}
                  onChange={(e) => setNoKkPembeli(sanitizeNik(e.target.value))}
                  placeholder="16 digit No. KK"
                  className="font-mono-nik w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-red-500 focus:outline-none"
                />
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-600">
                    Alamat / RT-RW
                  </label>
                  {addressCheck.enabled && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        addressCheck.isMatch
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {addressCheck.isMatch
                        ? `Cocok: ${addressCheck.matchedKeyword}`
                        : `Luar Wilayah (${addressCheck.allowedKeywords.join(', ')})`}
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={alamatPembeli}
                  onChange={(e) => setAlamatPembeli(e.target.value)}
                  placeholder="Contoh: Kp. Sitong, Salira (RT/RW 008/002)"
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none ${
                    addressCheck.enabled && !addressCheck.isMatch
                      ? 'border-red-300 bg-red-50/40 focus:border-red-500'
                      : addressCheck.enabled && addressCheck.isMatch
                      ? 'border-emerald-300 bg-emerald-50/30 focus:border-emerald-500'
                      : 'border-slate-200 focus:border-red-500'
                  }`}
                />
              </div>
            </div>

            {!matchedCitizen && (
              <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
                <input
                  type="checkbox"
                  checked={saveAsCitizen}
                  onChange={(e) => setSaveAsCitizen(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
                />
                <UserPlus className="h-3.5 w-3.5 text-slate-400" />
                Simpan NIK, nama &amp; alamat ini otomatis ke Daftar Warga
              </label>
            )}

            {/* Dynamic Quantity Selectors */}
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {activeProducts.map((product) => {
                const quota = quotaMap[product.id];
                if (!quota) return null;
                const qty = quantities[product.id] || 0;
                const exceeds = qty > quota.remainingQuota;
                const subtotal = qty * product.pricePerUnit;

                return (
                  <div
                    key={product.id}
                    className={`rounded-xl border p-4 ${
                      exceeds
                        ? 'border-red-300 bg-red-50/50'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {product.label}
                      </span>
                      <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                        Maks {product.maxQuota} {product.unit}{' '}
                        {getPeriodShortLabel(product.period)}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => adjustQty(product.id, -product.step)}
                          disabled={qty <= 0}
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <div className="min-w-[72px] text-center">
                          <span className="text-xl font-extrabold text-slate-900">
                            {qty}
                          </span>
                          <span className="ml-1 text-xs font-semibold text-slate-500">
                            {product.unit}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => adjustQty(product.id, product.step)}
                          disabled={
                            settings.strictQuotaLimit &&
                            qty + product.step > quota.remainingQuota
                          }
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                        {quota.remainingQuota > 0 &&
                          qty < quota.remainingQuota && (
                            <button
                              type="button"
                              onClick={() => {
                                setFormError(null);
                                setQuantities((prev) => ({
                                  ...prev,
                                  [product.id]: quota.remainingQuota,
                                }));
                              }}
                              className="rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100"
                              title="Isi sesuai sisa kuota"
                            >
                              Maks
                            </button>
                          )}
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-slate-500">Subtotal</p>
                        <p className="text-sm font-extrabold text-slate-900">
                          {formatRupiah(subtotal)}
                        </p>
                      </div>
                    </div>
                    {exceeds && (
                      <p className="mt-2 text-xs font-semibold text-red-600">
                        Melebihi sisa kuota ({quota.remainingQuota}{' '}
                        {quota.unit})
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Catatan Transaksi (Opsional)
              </label>
              <input
                type="text"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Misal: Bayar tunai / titip tetangga"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-red-500 focus:outline-none"
              />
            </div>

            {formError && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {savedSuccessMsg && (
              <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  {savedSuccessMsg}
                </span>
                <button
                  type="button"
                  onClick={() => setSavedSuccessMsg(null)}
                  className="text-emerald-600 hover:text-emerald-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Total Pembayaran
                </p>
                <p className="text-2xl font-extrabold text-red-700">
                  {formatRupiah(grandTotal)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => processTransaction(false)}
                  disabled={
                    isBlockedByRegistration ||
                    isBlockedByAddress ||
                    isBlockedByQuota ||
                    selectedItems.length === 0
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  <Save className="h-4.5 w-4.5" />
                  Simpan Saja
                </button>
                <button
                  type="submit"
                  disabled={
                    isBlockedByRegistration ||
                    isBlockedByAddress ||
                    isBlockedByQuota ||
                    selectedItems.length === 0
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  <Printer className="h-4.5 w-4.5" />
                  Simpan &amp; Cetak Struk
                </button>
              </div>
            </div>
          </form>

          {/* Recent History for this NIK */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-slate-500" />
                <h3 className="text-sm font-bold text-slate-900">
                  Riwayat Pembelian NIK Ini ({nikHistory.length})
                </h3>
              </div>
            </div>

            {nikHistory.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">
                Belum ada riwayat pembelian tercatat untuk NIK ini.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {nikHistory.slice(0, 5).map((tx) => (
                  <div
                    key={tx.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {tx.items
                          .map((i) => `${i.qty} ${i.unit} ${i.shortName}`)
                          .join(' + ')}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatDateTime(tx.createdAt)} • {tx.id}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-slate-900">
                        {formatRupiah(tx.grandTotal)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onShowReceipt(tx)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                      >
                        Struk
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      <KtpScannerModal
        open={scannerOpen}
        initialDocType={scannerDocType}
        citizens={citizens}
        familyCards={familyCards}
        addressFilterEnabled={settings.addressFilterEnabled}
        allowedAddresses={settings.allowedAddresses}
        geminiApiKey={settings.geminiApiKey}
        onSaveApiKey={onSaveGeminiKey}
        onSaveFamilyCard={onSaveFamilyCard}
        onSaveKkMembers={onImportCitizens}
        onClose={() => setScannerOpen(false)}
        onApplyScan={(data) => {
          scannedMetaRef.current = data;
          setNikInput(sanitizeNik(data.nik));
        }}
      />
    </div>
  );
};
