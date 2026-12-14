import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  FileText,
  History,
  LogOut,
  Menu,
  ScanSearch,
  Settings,
  ShoppingCart,
  Users,
  X,
} from 'lucide-react';
import {
  ActiveTab,
  AppSettings,
  Citizen,
  FamilyCard,
  PosProduct,
  Transaction,
} from './types';
import {
  createSeedTransactions,
  DEFAULT_POS_PRODUCTS,
  DEFAULT_SETTINGS,
  migrateSettings,
  migrateTransactions,
  SEED_CITIZENS,
} from './data/seed';
import { CheckNikView } from './components/CheckNikView';
import { PosView } from './components/PosView';
import { DashboardView } from './components/DashboardView';
import { TransactionsView } from './components/TransactionsView';
import { CitizensView } from './components/CitizensView';
import { FamilyCardsView } from './components/FamilyCardsView';
import { SettingsView } from './components/SettingsView';
import { ReceiptModal } from './components/ReceiptModal';
import { DailyClosingModal } from './components/DailyClosingModal';
import { ScanDocType } from './components/KtpScannerModal';
import { RemoteCameraPage } from './components/RemoteCameraPage';
import { AuthGate } from './components/AuthGate';
import {
  clearActiveSession,
  getActiveSessionUsername,
  KdkmpAccount,
  loadAccounts,
} from './utils/auth';

const LEGACY_KEYS = {
  settings: 'kmp_settings_v1',
  citizens: 'kmp_citizens_v1',
  familyCards: 'kmp_family_cards_v1',
  transactions: 'kmp_transactions_v1',
};

function getAccountKeys(username: string) {
  return {
    settings: `kmp_acc_${username}_settings_v1`,
    citizens: `kmp_acc_${username}_citizens_v1`,
    familyCards: `kmp_acc_${username}_family_cards_v1`,
    posProducts: `kmp_acc_${username}_pos_products_v1`,
    transactions: `kmp_acc_${username}_transactions_v1`,
  };
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function App() {
  const remoteSessionCode = (() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('remote')?.trim();
    return code && code.length >= 4 ? code : null;
  })();

  const [activeAccount, setActiveAccount] = useState<KdkmpAccount | null>(
    () => {
      const savedUser = getActiveSessionUsername();
      if (!savedUser) return null;
      return loadAccounts().find((a) => a.username === savedUser) || null;
    }
  );

  if (remoteSessionCode) {
    return <RemoteCameraPage sessionCode={remoteSessionCode} />;
  }

  if (!activeAccount) {
    return (
      <AuthGate
        onAuthenticated={(account, isNew) => {
          // If first-ever account on this device and legacy data exists, migrate it seamlessly
          if (isNew && loadAccounts().length === 1) {
            const accKeys = getAccountKeys(account.username);
            const hasLegacy =
              localStorage.getItem(LEGACY_KEYS.settings) ||
              localStorage.getItem(LEGACY_KEYS.citizens) ||
              localStorage.getItem(LEGACY_KEYS.familyCards) ||
              localStorage.getItem(LEGACY_KEYS.transactions);
            if (hasLegacy) {
              (['settings', 'citizens', 'familyCards', 'transactions'] as const).forEach(
                (k) => {
                  const val = localStorage.getItem(LEGACY_KEYS[k]);
                  if (val && !localStorage.getItem(accKeys[k])) {
                    localStorage.setItem(accKeys[k], val);
                  }
                }
              );
            }
          }
          setActiveAccount(account);
        }}
      />
    );
  }

  return (
    <MainApp
      key={activeAccount.username}
      account={activeAccount}
      onLogout={() => {
        clearActiveSession();
        setActiveAccount(null);
      }}
    />
  );
}

function MainApp({
  account,
  onLogout,
}: {
  account: KdkmpAccount;
  onLogout: () => void;
}) {
  const storageKeys = getAccountKeys(account.username);
  const [activeTab, setActiveTab] = useState<ActiveTab>('cek-nik');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(() => {
    const defaultForAccount: AppSettings = {
      ...DEFAULT_SETTINGS,
      koperasiName: `Koperasi Merah Putih ${account.displayName}`,
      allowedAddresses: account.displayName,
    };
    return migrateSettings(loadJson(storageKeys.settings, defaultForAccount));
  });
  const [citizens, setCitizens] = useState<Citizen[]>(() =>
    loadJson(storageKeys.citizens, SEED_CITIZENS)
  );
  const [familyCards, setFamilyCards] = useState<FamilyCard[]>(() =>
    loadJson(storageKeys.familyCards, [])
  );
  const [posProducts, setPosProducts] = useState<PosProduct[]>(() =>
    loadJson(storageKeys.posProducts, DEFAULT_POS_PRODUCTS)
  );
  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    migrateTransactions(
      loadJson(storageKeys.transactions, createSeedTransactions())
    )
  );

  const [prefillNik, setPrefillNik] = useState<string | undefined>(undefined);
  const [openScannerType, setOpenScannerType] = useState<ScanDocType | null>(
    null
  );
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null);
  const [dailyClosingOpen, setDailyClosingOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem(storageKeys.settings, JSON.stringify(settings));
  }, [settings, storageKeys.settings]);

  useEffect(() => {
    localStorage.setItem(storageKeys.citizens, JSON.stringify(citizens));
  }, [citizens, storageKeys.citizens]);

  useEffect(() => {
    localStorage.setItem(storageKeys.familyCards, JSON.stringify(familyCards));
  }, [familyCards, storageKeys.familyCards]);

  useEffect(() => {
    localStorage.setItem(storageKeys.posProducts, JSON.stringify(posProducts));
  }, [posProducts, storageKeys.posProducts]);

  useEffect(() => {
    localStorage.setItem(
      storageKeys.transactions,
      JSON.stringify(transactions)
    );
  }, [transactions, storageKeys.transactions]);

  const handleAddTransaction = (
    payload: Omit<Transaction, 'id' | 'createdAt'>
  ): Transaction => {
    const nextNum = 1001 + transactions.length;
    const newTx: Transaction = {
      ...payload,
      id: `TRX-${nextNum}-${Math.floor(10 + Math.random() * 89)}`,
      createdAt: new Date().toISOString(),
    };
    setTransactions((prev) => [newTx, ...prev]);
    return newTx;
  };

  const handleDeleteTransaction = (id: string) => {
    setTransactions((prev) => prev.filter((t) => t.id !== id));
  };

  const handleSaveCitizen = (citizen: Citizen) => {
    setCitizens((prev) => {
      const exists = prev.some((c) => c.nik === citizen.nik);
      if (exists) {
        return prev.map((c) => (c.nik === citizen.nik ? citizen : c));
      }
      return [citizen, ...prev];
    });
  };

  const handleImportCitizens = (incoming: Citizen[]): number => {
    let addedOrUpdated = 0;
    setCitizens((prev) => {
      const map = new Map(prev.map((c) => [c.nik, c]));
      for (const item of incoming) {
        map.set(item.nik, item);
        addedOrUpdated++;
      }
      return Array.from(map.values());
    });
    return addedOrUpdated;
  };

  const handleDeleteCitizen = (nik: string) => {
    setCitizens((prev) => prev.filter((c) => c.nik !== nik));
  };

  const handleSaveFamilyCard = (card: FamilyCard) => {
    setFamilyCards((prev) => {
      const exists = prev.some((f) => f.noKk === card.noKk);
      if (exists) {
        return prev.map((f) => (f.noKk === card.noKk ? card : f));
      }
      return [card, ...prev];
    });
  };

  const handleDeleteFamilyCard = (noKk: string) => {
    setFamilyCards((prev) => prev.filter((f) => f.noKk !== noKk));
  };

  const handleSavePosProduct = (product: PosProduct) => {
    setPosProducts((prev) => {
      const exists = prev.some((p) => p.id === product.id);
      if (exists) {
        return prev.map((p) => (p.id === product.id ? product : p));
      }
      return [product, ...prev];
    });
  };

  const handleDeletePosProduct = (id: string) => {
    setPosProducts((prev) => prev.filter((p) => p.id !== id));
  };

  const handleDeductPosStock = (
    deductions: { productId: string; qty: number }[]
  ) => {
    const map = new Map(deductions.map((d) => [d.productId, d.qty]));
    setPosProducts((prev) =>
      prev.map((p) => {
        const dec = map.get(p.id);
        return dec ? { ...p, stock: Math.max(0, p.stock - dec) } : p;
      })
    );
  };

  const handleGoToCheckNik = (nik?: string) => {
    if (nik) setPrefillNik(nik);
    setActiveTab('cek-nik');
    setMobileMenuOpen(false);
  };

  const handleRestoreBackup = (payload: {
    settings?: AppSettings;
    citizens?: Citizen[];
    familyCards?: FamilyCard[];
    posProducts?: PosProduct[];
    transactions?: Transaction[];
  }) => {
    if (payload.settings) setSettings(migrateSettings(payload.settings));
    if (payload.citizens) setCitizens(payload.citizens);
    if (payload.familyCards) setFamilyCards(payload.familyCards);
    if (payload.posProducts) setPosProducts(payload.posProducts);
    if (payload.transactions)
      setTransactions(migrateTransactions(payload.transactions));
  };

  const handleResetSeed = () => {
    setSettings(DEFAULT_SETTINGS);
    setCitizens(SEED_CITIZENS);
    setFamilyCards([]);
    setTransactions(createSeedTransactions());
  };

  const handleClearAll = () => {
    setCitizens([]);
    setFamilyCards([]);
    setTransactions([]);
  };

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'cek-nik', label: 'Cek NIK & Subsidi', icon: ScanSearch },
    { id: 'pos', label: 'Kasir POS', icon: ShoppingCart },
    { id: 'ringkasan', label: 'Ringkasan', icon: BarChart3 },
    {
      id: 'riwayat',
      label: 'Riwayat Transaksi',
      icon: History,
      badge: transactions.length,
    },
    {
      id: 'warga',
      label: 'Daftar Warga (KTP)',
      icon: Users,
      badge: citizens.length,
    },
    {
      id: 'kk',
      label: 'Daftar KK',
      icon: FileText,
      badge: familyCards.length,
    },
    { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
  ];

  return (
    <div className="relative min-h-screen bg-slate-50 text-slate-900">
      {/* Subtle Koperasi Merah Putih watermark background across main workspace */}
      <div
        className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center bg-no-repeat opacity-[0.07]"
        style={{ backgroundImage: "url('/kmp-bg.jpg')" }}
      />
      <div className="relative z-10">
      {/* Top Merah-Putih Accent Bar */}
      <div className="h-1.5 w-full bg-linear-to-r from-red-700 via-red-600 to-red-500" />

      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-600 text-xs font-extrabold text-white shadow-xs">
            KMP
          </div>
          <div>
            <h1 className="text-sm font-extrabold text-slate-900">
              {settings.koperasiName}
            </h1>
            <p className="text-[11px] text-slate-500">Cek NIK Beras &amp; Gas</p>
          </div>
        </div>
        <button
          onClick={() => setMobileMenuOpen((v) => !v)}
          className="rounded-xl border border-slate-200 p-2 text-slate-600"
          aria-label="Menu"
        >
          {mobileMenuOpen ? (
            <X className="h-5 w-5" />
          ) : (
            <Menu className="h-5 w-5" />
          )}
        </button>
      </header>

      <div className="mx-auto flex max-w-7xl">
        {/* Sidebar */}
        <aside
          className={`${
            mobileMenuOpen ? 'fixed inset-y-0 left-0 z-40 block' : 'hidden'
          } w-68 shrink-0 border-r border-slate-200 bg-white lg:sticky lg:top-0 lg:block lg:h-[calc(100vh-6px)]`}
        >
          <div className="flex h-full flex-col p-5">
            <div className="mb-7 flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-600 text-sm font-extrabold text-white shadow-sm">
                KMP
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-base font-extrabold text-slate-900">
                  {settings.koperasiName}
                </h1>
                <p className="truncate text-xs text-slate-500">
                  Cek NIK Sembako &amp; Subsidi
                </p>
              </div>
            </div>

            <nav className="flex-1 space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                      active
                        ? 'bg-red-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4.5 w-4.5" />
                      {item.label}
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          active
                            ? 'bg-red-500 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Quota Summary Card in Sidebar */}
            <div className="mt-6 rounded-2xl border border-red-100 bg-red-50/60 p-4 text-xs">
              <p className="font-extrabold text-red-800">Aturan Kuota Aktif</p>
              <div className="mt-2 space-y-1 text-slate-700">
                {settings.products
                  .filter((p) => p.enabled)
                  .map((p) => (
                    <p key={p.id}>
                      {p.shortName}:{' '}
                      <strong>
                        {p.maxQuota} {p.unit}
                      </strong>{' '}
                      /{' '}
                      {p.period === 'daily'
                        ? 'hari'
                        : p.period === 'weekly'
                        ? 'minggu'
                        : 'bulan'}
                    </p>
                  ))}
                {settings.addressFilterEnabled && settings.allowedAddresses && (
                  <p className="mt-2 border-t border-red-200/70 pt-2 text-red-900">
                    Wilayah: <strong>{settings.allowedAddresses}</strong>
                  </p>
                )}
              </div>
            </div>

            {/* Active KDKMP Account + Logout */}
            <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="truncate font-extrabold text-slate-800">
                  @{account.username}
                </p>
                <p className="text-[10px] text-slate-500">Akun KDKMP Aktif</p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                title="Keluar / Kunci Layar"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </div>
          </div>
        </aside>

        {/* Backdrop for mobile drawer */}
        {mobileMenuOpen && (
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          />
        )}

        {/* Main Content */}
        <main className="min-w-0 flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-8">
          {activeTab === 'cek-nik' && (
            <CheckNikView
              initialNik={prefillNik}
              onClearInitialNik={() => setPrefillNik(undefined)}
              openScannerType={openScannerType}
              onClearOpenScannerType={() => setOpenScannerType(null)}
              settings={settings}
              citizens={citizens}
              familyCards={familyCards}
              transactions={transactions}
              onAddTransaction={handleAddTransaction}
              onSaveCitizen={handleSaveCitizen}
              onSaveFamilyCard={handleSaveFamilyCard}
              onImportCitizens={handleImportCitizens}
              onSaveGeminiKey={(key) =>
                setSettings((prev) => ({ ...prev, geminiApiKey: key }))
              }
              onShowReceipt={setReceiptTx}
            />
          )}

          {activeTab === 'pos' && (
            <PosView
              settings={settings}
              posProducts={posProducts}
              onSavePosProduct={handleSavePosProduct}
              onDeletePosProduct={handleDeletePosProduct}
              onDeductStock={handleDeductPosStock}
              onAddTransaction={handleAddTransaction}
              onShowReceipt={setReceiptTx}
            />
          )}

          {activeTab === 'ringkasan' && (
            <DashboardView
              settings={settings}
              citizens={citizens}
              familyCards={familyCards}
              transactions={transactions}
              onGoToCheckNik={handleGoToCheckNik}
              onOpenDailyClosing={() => setDailyClosingOpen(true)}
              onShowReceipt={setReceiptTx}
            />
          )}

          {activeTab === 'riwayat' && (
            <TransactionsView
              settings={settings}
              transactions={transactions}
              onDeleteTransaction={handleDeleteTransaction}
              onShowReceipt={setReceiptTx}
            />
          )}

          {activeTab === 'warga' && (
            <CitizensView
              citizens={citizens}
              transactions={transactions}
              settings={settings}
              onSaveCitizen={handleSaveCitizen}
              onImportCitizens={handleImportCitizens}
              onDeleteCitizen={handleDeleteCitizen}
              onCheckNik={(nik) => handleGoToCheckNik(nik)}
            />
          )}

          {activeTab === 'kk' && (
            <FamilyCardsView
              familyCards={familyCards}
              settings={settings}
              onSaveFamilyCard={handleSaveFamilyCard}
              onDeleteFamilyCard={handleDeleteFamilyCard}
              onCheckNik={(nik) => handleGoToCheckNik(nik)}
              onOpenScanKk={() => {
                setOpenScannerType('kk');
                setActiveTab('cek-nik');
              }}
            />
          )}

          {activeTab === 'pengaturan' && (
            <SettingsView
              accountUsername={account.username}
              settings={settings}
              citizens={citizens}
              familyCards={familyCards}
              posProducts={posProducts}
              transactions={transactions}
              onSaveSettings={setSettings}
              onRestoreBackup={handleRestoreBackup}
              onResetSeed={handleResetSeed}
              onClearAll={handleClearAll}
              onLogout={onLogout}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-1 py-1.5 backdrop-blur-xs lg:hidden">
        <div className="grid grid-cols-7 gap-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const shortLabel =
              item.id === 'cek-nik'
                ? 'NIK'
                : item.id === 'pos'
                ? 'POS'
                : item.id === 'ringkasan'
                ? 'Grafik'
                : item.id === 'riwayat'
                ? 'Riwayat'
                : item.id === 'warga'
                ? 'Warga'
                : item.id === 'kk'
                ? 'KK'
                : 'Atur';
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex flex-col items-center justify-center rounded-xl py-1.5 text-[10px] font-bold transition ${
                  active
                    ? 'bg-red-50 text-red-700'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="mb-0.5 h-4 w-4" />
                <span>{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <ReceiptModal
        transaction={receiptTx}
        settings={settings}
        onClose={() => setReceiptTx(null)}
      />

      <DailyClosingModal
        open={dailyClosingOpen}
        accountUsername={account.username}
        settings={settings}
        transactions={transactions}
        onClose={() => setDailyClosingOpen(false)}
      />
      </div>
    </div>
  );
}

export default App;
