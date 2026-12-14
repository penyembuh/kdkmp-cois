import React, { useMemo, useState } from 'react';
import { Download, Printer, Search, Trash2 } from 'lucide-react';
import { AppSettings, Transaction } from '../types';
import { formatDateTime, formatRupiah, getProductQtyInTx } from '../utils/quota';
import { formatNik } from '../utils/nik';
import { exportTransactionsCsv } from '../utils/export';
import { PRODUCT_COLOR_STYLES } from '../utils/productUi';

interface TransactionsViewProps {
  settings: AppSettings;
  transactions: Transaction[];
  onDeleteTransaction: (id: string) => void;
  onShowReceipt: (tx: Transaction) => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  settings,
  transactions,
  onDeleteTransaction,
  onShowReceipt,
}) => {
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'nik' | 'pos'>(
    'all'
  );
  const [productFilter, setProductFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState('');

  const productColorMap = useMemo(
    () => new Map(settings.products.map((p) => [p.id, p.color])),
    [settings.products]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...transactions]
      .filter((t) => {
        if (sourceFilter === 'pos' && t.source !== 'pos') return false;
        if (sourceFilter === 'nik' && t.source === 'pos') return false;
        if (
          productFilter !== 'all' &&
          getProductQtyInTx(t, productFilter) <= 0
        ) {
          return false;
        }
        if (dateFilter) {
          const txDate = new Date(t.createdAt).toISOString().slice(0, 10);
          if (txDate !== dateFilter) return false;
        }
        if (!q) return true;
        return (
          t.nik.includes(q.replace(/\s+/g, '')) ||
          (t.noKk || '').includes(q.replace(/\s+/g, '')) ||
          t.namaPembeli.toLowerCase().includes(q) ||
          (t.alamatPembeli || '').toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }, [transactions, query, sourceFilter, productFilter, dateFilter]);

  const totalRevenue = useMemo(
    () => filtered.reduce((sum, t) => sum + t.grandTotal, 0),
    [filtered]
  );

  const handleDelete = (tx: Transaction) => {
    if (
      window.confirm(
        `Batalkan transaksi ${tx.id} atas nama ${tx.namaPembeli}? Kuota NIK ini akan otomatis dikembalikan.`
      )
    ) {
      onDeleteTransaction(tx.id);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">
            Riwayat Transaksi
          </h2>
          <p className="text-sm text-slate-500">
            Semua catatan penjualan sembako berdasarkan NIK dan alamat pembeli.
          </p>
        </div>
        <button
          onClick={() => exportTransactionsCsv(filtered)}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-40"
        >
          <Download className="h-4 w-4 text-emerald-600" />
          Ekspor CSV (Excel)
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari NIK, nama, alamat, atau no. transaksi..."
            className="w-full rounded-xl border border-slate-200 py-2 pr-3 pl-10 text-sm focus:border-red-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
          {(
            [
              ['all', 'Semua Jenis'],
              ['nik', 'Subsidi NIK'],
              ['pos', 'Kasir POS'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              onClick={() => setSourceFilter(val)}
              className={`rounded-lg px-3 py-1.5 transition ${
                sourceFilter === val
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
          <button
            onClick={() => setProductFilter('all')}
            className={`rounded-lg px-3 py-1.5 transition ${
              productFilter === 'all'
                ? 'bg-white text-red-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Semua
          </button>
          {settings.products.map((p) => (
            <button
              key={p.id}
              onClick={() => setProductFilter(p.id)}
              className={`rounded-lg px-3 py-1.5 transition ${
                productFilter === p.id
                  ? 'bg-white text-red-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {p.shortName}
            </button>
          ))}
        </div>

        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 focus:border-red-500 focus:outline-none"
        />
        {dateFilter && (
          <button
            onClick={() => setDateFilter('')}
            className="text-xs font-semibold text-red-600 hover:underline"
          >
            Reset tanggal
          </button>
        )}
      </div>

      {/* Summary bar */}
      <div className="flex flex-wrap items-center gap-4 rounded-xl bg-slate-100/80 px-4 py-2.5 text-xs text-slate-600">
        <span>
          Menampilkan <strong className="text-slate-900">{filtered.length}</strong> transaksi
        </span>
        <span>•</span>
        <span>
          Total Nilai:{' '}
          <strong className="text-red-700">{formatRupiah(totalRevenue)}</strong>
        </span>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Tidak ada transaksi yang cocok dengan filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3">No. &amp; Waktu</th>
                  <th className="px-4 py-3">NIK, Pembeli &amp; Alamat</th>
                  <th className="px-4 py-3">Produk Dibeli</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="text-xs font-bold text-slate-900">{tx.id}</p>
                      <p className="text-xs text-slate-500">
                        {formatDateTime(tx.createdAt)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-semibold text-slate-900">
                          {tx.namaPembeli}
                        </p>
                        {tx.source === 'pos' ? (
                          <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                            POS{tx.paymentMethod ? ` • ${tx.paymentMethod}` : ''}
                          </span>
                        ) : (
                          <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700">
                            Subsidi NIK
                          </span>
                        )}
                      </div>
                      {tx.nik && (
                        <p className="font-mono-nik text-xs text-slate-500">
                          NIK: {formatNik(tx.nik)}
                        </p>
                      )}
                      {tx.noKk && (
                        <p className="font-mono-nik text-[11px] text-slate-500">
                          KK: {formatNik(tx.noKk)}
                        </p>
                      )}
                      {tx.alamatPembeli && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          {tx.alamatPembeli}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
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
                              {item.shortName}: {item.qty} {item.unit}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900 whitespace-nowrap">
                      {formatRupiah(tx.grandTotal)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => onShowReceipt(tx)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Lihat / Cetak Struk"
                        >
                          <Printer className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(tx)}
                          className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                          title="Batalkan Transaksi"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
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
