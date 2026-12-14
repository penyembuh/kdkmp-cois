import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Camera,
  CheckCircle2,
  CreditCard,
  Minus,
  Package,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Save,
  ScanBarcode,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppSettings,
  PaymentMethod,
  PosProduct,
  Transaction,
  TransactionItem,
} from '../types';
import { formatRupiah } from '../utils/quota';

interface PosViewProps {
  settings: AppSettings;
  posProducts: PosProduct[];
  onSavePosProduct: (product: PosProduct) => void;
  onDeletePosProduct: (id: string) => void;
  onDeductStock: (deductions: { productId: string; qty: number }[]) => void;
  onAddTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => Transaction;
  onShowReceipt: (tx: Transaction) => void;
}

interface CatalogItem {
  id: string;
  name: string;
  shortName: string;
  category: string;
  unit: string;
  price: number;
  stock: number | null; // null for unlimited / settings sembako
  sku?: string;
  isCustomPos: boolean;
  rawPos?: PosProduct;
}

export const PosView: React.FC<PosViewProps> = ({
  settings,
  posProducts,
  onSavePosProduct,
  onDeletePosProduct,
  onDeductStock,
  onAddTransaction,
  onShowReceipt,
}) => {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [buyerName, setBuyerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Tunai');
  const [amountPaidStr, setAmountPaidStr] = useState('');
  const [catatan, setCatatan] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Barcode scanner state (USB input + Camera BarcodeDetector)
  const [barcodeInput, setBarcodeInput] = useState('');
  const [camScannerOpen, setCamScannerOpen] = useState(false);
  const [camScannerError, setCamScannerError] = useState<string | null>(null);
  const barcodeVideoRef = useRef<HTMLVideoElement>(null);
  const barcodeStreamRef = useRef<MediaStream | null>(null);

  // Add/Edit POS product modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('Sembako');
  const [prodUnit, setProdUnit] = useState('pcs');
  const [prodPrice, setProdPrice] = useState('10000');
  const [prodStock, setProdStock] = useState('20');
  const [prodSku, setProdSku] = useState('');

  const catalog: CatalogItem[] = useMemo(() => {
    const sembakoItems: CatalogItem[] = settings.products
      .filter((p) => p.enabled)
      .map((p) => ({
        id: p.id,
        name: p.label,
        shortName: p.shortName,
        category: 'Sembako Utama',
        unit: p.unit,
        price: p.pricePerUnit,
        stock: null,
        isCustomPos: false,
      }));

    const storeItems: CatalogItem[] = posProducts.map((p) => ({
      id: p.id,
      name: p.name,
      shortName: p.name,
      category: p.category || 'Lainnya',
      unit: p.unit || 'pcs',
      price: p.price,
      stock: p.stock,
      sku: p.sku,
      isCustomPos: true,
      rawPos: p,
    }));

    return [...sembakoItems, ...storeItems];
  }, [settings.products, posProducts]);

  const lowStockItems = useMemo(
    () => posProducts.filter((p) => p.stock <= 5),
    [posProducts]
  );

  const handleBarcodeLookup = (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;
    const found = catalog.find(
      (item) =>
        (item.sku && item.sku.toLowerCase() === code.toLowerCase()) ||
        item.id.toLowerCase() === code.toLowerCase()
    );
    if (found) {
      updateCart(found.id, 1);
      setToastMsg(`Barcode terbaca: +1 ${found.name}`);
      setBarcodeInput('');
    } else {
      setErrorMsg(
        `Barcode "${code}" belum terdaftar. Klik "+ Tambah Barang POS" untuk mendaftarkannya.`
      );
      setBarcodeInput('');
    }
  };

  // Camera barcode scanner lifecycle
  useEffect(() => {
    if (!camScannerOpen) {
      if (barcodeStreamRef.current) {
        barcodeStreamRef.current.getTracks().forEach((t) => t.stop());
        barcodeStreamRef.current = null;
      }
      return;
    }

    let stopped = false;
    let rafId = 0;

    const start = async () => {
      setCamScannerError(null);
      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts?: { formats?: string[] }) => {
            detect: (
              source: HTMLVideoElement
            ) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;

      if (!BarcodeDetectorCtor) {
        setCamScannerError(
          'Browser ini belum mendukung scan barcode kamera bawaan (gunakan Chrome di Android/Desktop atau gunakan USB Barcode Scanner di kolom sebelah kiri).'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        barcodeStreamRef.current = stream;
        const video = barcodeVideoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        const detector = new BarcodeDetectorCtor({
          formats: ['ean_13', 'ean_8', 'code_128', 'upc_a', 'upc_e', 'qr_code'],
        });

        const tick = async () => {
          if (stopped || !barcodeVideoRef.current) return;
          try {
            const barcodes = await detector.detect(barcodeVideoRef.current);
            const first = barcodes.find((b) => b.rawValue)?.rawValue;
            if (first) {
              setCamScannerOpen(false);
              handleBarcodeLookup(first);
              return;
            }
          } catch {
            // ignore frame errors
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch {
        setCamScannerError('Kamera tidak dapat diakses. Periksa izin kamera.');
      }
    };

    start();
    return () => {
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (barcodeStreamRef.current) {
        barcodeStreamRef.current.getTracks().forEach((t) => t.stop());
        barcodeStreamRef.current = null;
      }
    };
  }, [camScannerOpen]);

  const categories = useMemo(() => {
    const set = new Set<string>(['Semua']);
    catalog.forEach((c) => set.add(c.category));
    return Array.from(set);
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((item) => {
      if (selectedCategory !== 'Semua' && item.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [catalog, query, selectedCategory]);

  const cartItems: TransactionItem[] = useMemo(() => {
    const map = new Map(catalog.map((c) => [c.id, c]));
    const list: TransactionItem[] = [];
    for (const [id, qty] of Object.entries(cart)) {
      if (qty <= 0) continue;
      const item = map.get(id);
      if (!item) continue;
      list.push({
        productId: item.id,
        label: item.name,
        shortName: item.shortName,
        qty,
        unit: item.unit,
        pricePerUnit: item.price,
        total: qty * item.price,
      });
    }
    return list;
  }, [cart, catalog]);

  const grandTotal = useMemo(
    () => cartItems.reduce((sum, i) => sum + i.total, 0),
    [cartItems]
  );

  const parsedPaid = Number(amountPaidStr.replace(/\D/g, '') || '0');
  const changeAmount =
    paymentMethod === 'Tunai' ? parsedPaid - grandTotal : 0;

  const updateCart = (id: string, delta: number) => {
    setErrorMsg(null);
    setToastMsg(null);
    setCart((prev) => {
      const next = Math.max(0, (prev[id] || 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: next };
    });
  };

  const handleCheckout = (openReceipt: boolean) => {
    setErrorMsg(null);
    setToastMsg(null);

    if (cartItems.length === 0) {
      setErrorMsg('Keranjang masih kosong. Klik barang untuk menambahkan.');
      return;
    }

    if (
      paymentMethod === 'Tunai' &&
      parsedPaid > 0 &&
      parsedPaid < grandTotal
    ) {
      setErrorMsg(
        `Uang diterima kurang ${formatRupiah(grandTotal - parsedPaid)}.`
      );
      return;
    }

    const effectivePaid =
      paymentMethod === 'Tunai'
        ? parsedPaid > 0
          ? parsedPaid
          : grandTotal
        : grandTotal;
    const effectiveChange =
      paymentMethod === 'Tunai' ? Math.max(0, effectivePaid - grandTotal) : 0;

    // Deduct stock for custom POS items
    const deductions = cartItems
      .filter((i) => posProducts.some((p) => p.id === i.productId))
      .map((i) => ({ productId: i.productId, qty: i.qty }));
    if (deductions.length > 0) {
      onDeductStock(deductions);
    }

    const createdTx = onAddTransaction({
      source: 'pos',
      nik: '',
      namaPembeli: buyerName.trim() || 'Pembeli Umum',
      alamatPembeli: '',
      items: cartItems,
      grandTotal,
      paymentMethod,
      amountPaid: effectivePaid,
      changeAmount: effectiveChange,
      catatan: catatan.trim(),
    });

    setCart({});
    setBuyerName('');
    setAmountPaidStr('');
    setCatatan('');

    if (openReceipt) {
      onShowReceipt(createdTx);
    } else {
      setToastMsg(
        `Transaksi POS ${createdTx.id} (${formatRupiah(
          createdTx.grandTotal
        )} • ${paymentMethod}) berhasil disimpan!`
      );
    }
  };

  const openAddModal = () => {
    setEditingId(null);
    setProdName('');
    setProdCategory('Sembako');
    setProdUnit('pcs');
    setProdPrice('10000');
    setProdStock('20');
    setProdSku('');
    setModalOpen(true);
  };

  const openEditModal = (p: PosProduct) => {
    setEditingId(p.id);
    setProdName(p.name);
    setProdCategory(p.category);
    setProdUnit(p.unit);
    setProdPrice(String(p.price));
    setProdStock(String(p.stock));
    setProdSku(p.sku || '');
    setModalOpen(true);
  };

  const handleSaveProductModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim()) return;
    onSavePosProduct({
      id: editingId || `pos-${Date.now()}`,
      name: prodName.trim(),
      category: prodCategory.trim() || 'Lainnya',
      unit: prodUnit.trim() || 'pcs',
      price: Math.max(0, Number(prodPrice) || 0),
      stock: Math.max(0, Number(prodStock) || 0),
      sku: prodSku.trim() || undefined,
    });
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">
            Kasir POS (Penjualan Umum)
          </h2>
          <p className="text-sm text-slate-500">
            Transaksi cepat toko koperasi tanpa wajib cek NIK — otomatis masuk
            omzet &amp; riwayat.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          Tambah Barang POS
        </button>
      </div>

      {toastMsg && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            {toastMsg}
          </span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-emerald-600 hover:text-emerald-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {lowStockItems.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Stok menipis:{' '}
            {lowStockItems
              .map((p) => `${p.name} (sisa ${p.stock})`)
              .join(', ')}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left: Product Grid */}
        <div className="space-y-4 xl:col-span-7">
          {/* Barcode Scanner Bar (USB Scanner + Camera) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleBarcodeLookup(barcodeInput);
            }}
            className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
          >
            <div className="relative min-w-[200px] flex-1">
              <ScanBarcode className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-red-500" />
              <input
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Scan barcode (USB Scanner) atau ketik kode lalu Enter..."
                className="font-mono-nik w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-10 text-xs font-bold text-slate-900 placeholder:font-sans placeholder:font-normal focus:border-red-500 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setCamScannerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700"
            >
              <Camera className="h-3.5 w-3.5" />
              Scan Barcode
            </button>
          </form>

          {/* Search + Category Pills */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari barang toko koperasi..."
                className="w-full rounded-xl border border-slate-200 py-2.5 pr-3 pl-10 text-sm focus:border-red-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    selectedCategory === cat
                      ? 'bg-red-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Product Tiles */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {filteredCatalog.map((item) => {
              const inCart = cart[item.id] || 0;
              return (
                <div
                  key={item.id}
                  onClick={() => updateCart(item.id, 1)}
                  className={`group relative flex cursor-pointer flex-col justify-between rounded-2xl border bg-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-red-300 hover:shadow-md ${
                    inCart > 0
                      ? 'border-red-500 ring-1 ring-red-500'
                      : 'border-slate-200'
                  }`}
                >
                  {inCart > 0 && (
                    <span className="absolute -top-2 -right-2 flex h-6 min-w-[24px] items-center justify-center rounded-full bg-red-600 px-1.5 text-xs font-extrabold text-white shadow">
                      {inCart}
                    </span>
                  )}

                  <div>
                    <div className="flex items-start justify-between gap-1">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        {item.category}
                      </span>
                      {item.isCustomPos && item.rawPos && (
                        <div
                          className="flex items-center gap-0.5 opacity-70 transition group-hover:opacity-100"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => openEditModal(item.rawPos!)}
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            title="Edit barang"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(`Hapus barang "${item.name}"?`)
                              ) {
                                onDeletePosProduct(item.id);
                              }
                            }}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            title="Hapus barang"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                    <h4 className="mt-2 line-clamp-2 text-sm font-extrabold text-slate-900">
                      {item.name}
                    </h4>
                  </div>

                  <div className="mt-3 flex items-end justify-between border-t border-slate-100 pt-2.5">
                    <div>
                      <p className="text-sm font-extrabold text-red-700">
                        {formatRupiah(item.price)}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        per {item.unit}
                      </p>
                    </div>
                    {item.stock !== null && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          item.stock <= 5
                            ? 'bg-red-50 text-red-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        Stok: {item.stock}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Cart & Payment */}
        <div className="xl:col-span-5">
          <div className="sticky top-6 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5 text-red-600" />
                <h3 className="text-base font-extrabold text-slate-900">
                  Keranjang Belanja ({cartItems.reduce((s, i) => s + i.qty, 0)})
                </h3>
              </div>
              {cartItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart({})}
                  className="text-xs font-bold text-red-600 hover:underline"
                >
                  Kosongkan
                </button>
              )}
            </div>

            {/* Cart Items */}
            {cartItems.length === 0 ? (
              <div className="rounded-xl bg-slate-50 py-8 text-center">
                <Package className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                <p className="text-xs font-semibold text-slate-500">
                  Klik produk di sebelah kiri untuk menambahkan ke keranjang
                </p>
              </div>
            ) : (
              <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto pr-1">
                {cartItems.map((item) => (
                  <div
                    key={item.productId}
                    className="flex items-center justify-between gap-2 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-slate-900">
                        {item.label}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatRupiah(item.pricePerUnit)} / {item.unit}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateCart(item.productId, -1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-[24px] text-center text-xs font-extrabold text-slate-900">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCart(item.productId, 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="w-20 text-right text-xs font-extrabold text-slate-900">
                      {formatRupiah(item.total)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Buyer name & Payment method */}
            <div className="space-y-3 border-t border-slate-100 pt-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Nama Pembeli (Opsional)
                </label>
                <input
                  type="text"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Pembeli Umum"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium focus:border-red-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Metode Pembayaran
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['Tunai', Banknote],
                      ['QRIS', QrCode],
                      ['Transfer', CreditCard],
                    ] as const
                  ).map(([method, Icon]) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition ${
                        paymentMethod === method
                          ? 'border-red-600 bg-red-50 text-red-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {method}
                    </button>
                  ))}
                </div>
              </div>

              {paymentMethod === 'Tunai' && grandTotal > 0 && (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <label className="block text-xs font-semibold text-slate-600">
                    Uang Diterima (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={amountPaidStr}
                    onChange={(e) =>
                      setAmountPaidStr(e.target.value.replace(/\D/g, ''))
                    }
                    placeholder={String(grandTotal)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-extrabold text-slate-900 focus:border-red-500 focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAmountPaidStr(String(grandTotal))}
                      className="rounded-lg bg-slate-200/80 px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-300"
                    >
                      Uang Pas
                    </button>
                    {[20000, 50000, 100000].map((nom) => (
                      <button
                        key={nom}
                        type="button"
                        onClick={() => setAmountPaidStr(String(nom))}
                        className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
                      >
                        {formatRupiah(nom)}
                      </button>
                    ))}
                  </div>
                  {parsedPaid > 0 && (
                    <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-xs font-bold">
                      <span className="text-slate-600">Kembalian</span>
                      <span
                        className={
                          changeAmount < 0
                            ? 'text-red-600'
                            : 'text-emerald-700'
                        }
                      >
                        {changeAmount < 0
                          ? `Kurang ${formatRupiah(Math.abs(changeAmount))}`
                          : formatRupiah(changeAmount)}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <input
                type="text"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Catatan transaksi (opsional)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-red-500 focus:outline-none"
              />
            </div>

            {errorMsg && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                {errorMsg}
              </p>
            )}

            {/* Total & Actions */}
            <div className="border-t border-slate-100 pt-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">
                  TOTAL BELANJA
                </span>
                <span className="text-2xl font-extrabold text-red-700">
                  {formatRupiah(grandTotal)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={cartItems.length === 0}
                  onClick={() => handleCheckout(false)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:bg-slate-300"
                >
                  <Save className="h-4 w-4" />
                  Simpan Saja
                </button>
                <button
                  type="button"
                  disabled={cartItems.length === 0}
                  onClick={() => handleCheckout(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-600 px-4 py-3 text-xs font-bold text-white shadow-xs transition hover:bg-red-700 disabled:bg-slate-300"
                >
                  <Printer className="h-4 w-4" />
                  Simpan &amp; Cetak
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Add/Edit POS Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                {editingId ? 'Edit Barang POS' : 'Tambah Barang Toko POS'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProductModal} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Nama Barang
                </label>
                <input
                  type="text"
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Contoh: Telur Ayam 1 kg"
                  required
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Kategori
                  </label>
                  <input
                    type="text"
                    value={prodCategory}
                    onChange={(e) => setProdCategory(e.target.value)}
                    placeholder="Sembako / Minuman"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Satuan
                  </label>
                  <input
                    type="text"
                    value={prodUnit}
                    onChange={(e) => setProdUnit(e.target.value)}
                    placeholder="pcs / kg / bungkus"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Harga Jual (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Stok Saat Ini
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={prodStock}
                    onChange={(e) => setProdStock(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Kode Barcode / SKU (Opsional)
                </label>
                <input
                  type="text"
                  value={prodSku}
                  onChange={(e) => setProdSku(e.target.value)}
                  placeholder="Contoh: 8991002101234"
                  className="font-mono-nik w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-semibold"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-red-600 px-5 py-2 text-xs font-bold text-white hover:bg-red-700"
                >
                  Simpan Barang
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Camera Barcode Scanner Modal */}
      {camScannerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <ScanBarcode className="h-5 w-5 text-red-600" />
                <h3 className="text-sm font-extrabold text-slate-900">
                  Scan Barcode Barang
                </h3>
              </div>
              <button
                onClick={() => setCamScannerOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5">
              {camScannerError ? (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-semibold text-amber-800">
                  {camScannerError}
                </p>
              ) : (
                <div className="relative overflow-hidden rounded-xl bg-slate-950 aspect-[4/3]">
                  <video
                    ref={barcodeVideoRef}
                    playsInline
                    muted
                    className="h-full w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="h-24 w-[78%] rounded-xl border-2 border-dashed border-red-400 shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]" />
                  </div>
                </div>
              )}
              <p className="mt-3 text-center text-xs text-slate-500">
                Arahkan kamera ke barcode kemasan produk — barang akan langsung
                masuk ke keranjang.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
