import React, { useMemo } from 'react';
import {
  ArrowRight,
  BarChart3,
  ClipboardCheck,
  FileText,
  Receipt,
  TrendingUp,
  Users,
} from 'lucide-react';
import { AppSettings, Citizen, FamilyCard, Transaction } from '../types';
import {
  formatDateTime,
  formatRupiah,
  getPeriodStart,
  getProductQtyInTx,
} from '../utils/quota';
import { formatNik } from '../utils/nik';
import { PRODUCT_COLOR_STYLES, ProductIconGlyph } from '../utils/productUi';

interface DashboardViewProps {
  settings: AppSettings;
  citizens: Citizen[];
  familyCards: FamilyCard[];
  transactions: Transaction[];
  onGoToCheckNik: (nik?: string) => void;
  onOpenDailyClosing: () => void;
  onShowReceipt: (tx: Transaction) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  settings,
  citizens,
  familyCards,
  transactions,
  onGoToCheckNik,
  onOpenDailyClosing,
  onShowReceipt,
}) => {
  const activeProducts = useMemo(
    () => settings.products.filter((p) => p.enabled),
    [settings.products]
  );

  const productColorMap = useMemo(
    () => new Map(settings.products.map((p) => [p.id, p.color])),
    [settings.products]
  );

  const stats = useMemo(() => {
    const todayStart = getPeriodStart('daily');
    const monthStart = getPeriodStart('monthly');

    const todayTxs = transactions.filter(
      (t) => new Date(t.createdAt) >= todayStart
    );
    const monthTxs = transactions.filter(
      (t) => new Date(t.createdAt) >= monthStart
    );

    const productTotals = activeProducts.map((p) => ({
      product: p,
      todayQty: todayTxs.reduce((s, t) => s + getProductQtyInTx(t, p.id), 0),
      monthQty: monthTxs.reduce((s, t) => s + getProductQtyInTx(t, p.id), 0),
    }));

    const todayRevenue = todayTxs.reduce((s, t) => s + t.grandTotal, 0);
    const monthRevenue = monthTxs.reduce((s, t) => s + t.grandTotal, 0);
    const uniqueBuyersToday = new Set(todayTxs.map((t) => t.nik)).size;

    // 7-day daily sales trend
    const dailyTrend = Array.from({ length: 7 }, (_, idx) => {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - (6 - idx));
      const nextDay = new Date(d);
      nextDay.setDate(d.getDate() + 1);

      const dayTxs = transactions.filter((t) => {
        const ts = new Date(t.createdAt);
        return ts >= d && ts < nextDay;
      });
      const revenue = dayTxs.reduce((s, t) => s + t.grandTotal, 0);
      const label = new Intl.DateTimeFormat('id-ID', {
        weekday: 'short',
      }).format(d);
      const dateStr = `${d.getDate()}/${d.getMonth() + 1}`;

      return {
        key: d.toISOString().slice(0, 10),
        label,
        dateStr,
        count: dayTxs.length,
        revenue,
      };
    });
    const maxTrendRevenue = Math.max(1, ...dailyTrend.map((x) => x.revenue));

    return {
      todayCount: todayTxs.length,
      uniqueBuyersToday,
      todayRevenue,
      monthRevenue,
      productTotals,
      dailyTrend,
      maxTrendRevenue,
      recentTxs: [...transactions]
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )
        .slice(0, 6),
    };
  }, [transactions, activeProducts]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">
            Ringkasan Penjualan
          </h2>
          <p className="text-sm text-slate-500">
            Pantau penyaluran sembako {settings.koperasiName} hari ini dan bulan
            ini.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onOpenDailyClosing}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-slate-800"
          >
            <ClipboardCheck className="h-4 w-4 text-emerald-400" />
            Tutup Kasir Hari Ini
          </button>
          <button
            onClick={() => onGoToCheckNik()}
            className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-red-700"
          >
            Cek NIK Baru
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Top Overview KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Omzet Hari Ini
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-100 text-red-700">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-extrabold text-slate-900">
            {formatRupiah(stats.todayRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Bulan ini:{' '}
            <strong className="text-slate-700">
              {formatRupiah(stats.monthRevenue)}
            </strong>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Warga Terdaftar (KTP)
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-extrabold text-slate-900">
            {citizens.length}{' '}
            <span className="text-sm font-semibold text-slate-500">NIK</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Transaksi hari ini:{' '}
            <strong className="text-slate-700">
              {stats.todayCount} ({stats.uniqueBuyersToday} NIK)
            </strong>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Kartu Keluarga (KK)
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <FileText className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-extrabold text-slate-900">
            {familyCards.length}{' '}
            <span className="text-sm font-semibold text-slate-500">KK</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Mode kuota:{' '}
            <strong className="text-slate-700">
              {settings.quotaPerFamilyCard ? 'Gabungan per KK' : 'Per NIK'}
            </strong>
          </p>
        </div>
      </div>

      {/* Per-Product Sales Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.productTotals.map(({ product, todayQty, monthQty }) => {
          const style =
            PRODUCT_COLOR_STYLES[product.color] || PRODUCT_COLOR_STYLES.amber;
          return (
            <div
              key={product.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold text-slate-500">
                  {product.shortName} (Hari Ini)
                </span>
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${style.iconBg}`}
                >
                  <ProductIconGlyph icon={product.icon} className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-extrabold text-slate-900">
                {todayQty}{' '}
                <span className="text-sm font-semibold text-slate-500">
                  {product.unit}
                </span>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Bulan ini:{' '}
                <strong className="text-slate-700">
                  {monthQty} {product.unit}
                </strong>
              </p>
            </div>
          );
        })}
      </div>

      {/* 7-Day Trend Bar Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-red-600" />
            <h3 className="text-base font-extrabold text-slate-900">
              Tren Penjualan 7 Hari Terakhir
            </h3>
          </div>
          <span className="text-xs text-slate-500">Omzet &amp; transaksi/hari</span>
        </div>

        <div className="grid grid-cols-7 items-end gap-2 pt-4">
          {stats.dailyTrend.map((day) => {
            const pct =
              day.revenue > 0
                ? Math.max(12, Math.round((day.revenue / stats.maxTrendRevenue) * 100))
                : 4;
            return (
              <div key={day.key} className="flex flex-col items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-600">
                  {day.count > 0 ? `${day.count} trx` : '—'}
                </span>
                <div className="flex h-28 w-full items-end justify-center rounded-lg bg-slate-50 p-1">
                  <div
                    className={`w-full max-w-[34px] rounded-md transition-all ${
                      day.revenue > 0 ? 'bg-red-600' : 'bg-slate-200'
                    }`}
                    style={{ height: `${pct}%` }}
                    title={`${day.label} (${day.dateStr}): ${formatRupiah(
                      day.revenue
                    )} (${day.count} transaksi)`}
                  />
                </div>
                <div className="text-center leading-tight">
                  <p className="text-[11px] font-bold text-slate-700">
                    {day.label}
                  </p>
                  <p className="text-[10px] text-slate-400">{day.dateStr}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-red-600" />
            <h3 className="text-base font-extrabold text-slate-900">
              Transaksi Terbaru
            </h3>
          </div>
        </div>

        {stats.recentTxs.length === 0 ? (
          <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
            Belum ada transaksi tercatat. Mulai dari menu Cek NIK.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500">
                  <th className="pb-3 pr-4">Waktu</th>
                  <th className="pb-3 pr-4">Pembeli &amp; NIK</th>
                  <th className="pb-3 pr-4">Item</th>
                  <th className="pb-3 pr-4 text-right">Total</th>
                  <th className="pb-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.recentTxs.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 whitespace-nowrap text-xs text-slate-500">
                      {formatDateTime(tx.createdAt)}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-900">
                        {tx.namaPembeli}
                      </p>
                      <p className="font-mono-nik text-xs text-slate-500">
                        NIK: {formatNik(tx.nik)}
                      </p>
                      {tx.noKk && (
                        <p className="font-mono-nik text-[11px] text-slate-400">
                          KK: {formatNik(tx.noKk)}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-wrap gap-1.5">
                        {tx.items.map((item) => {
                          const color =
                            productColorMap.get(item.productId) || 'amber';
                          const style = PRODUCT_COLOR_STYLES[color];
                          return (
                            <span
                              key={item.productId}
                              className={`rounded-md px-2 py-0.5 text-xs font-semibold ${style.badge}`}
                            >
                              {item.shortName} {item.qty} {item.unit}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-right font-bold text-slate-900 whitespace-nowrap">
                      {formatRupiah(tx.grandTotal)}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button
                        onClick={() => onShowReceipt(tx)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                      >
                        Struk
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
