import React, { useMemo, useState } from 'react';
import {
  Check,
  ClipboardCheck,
  Copy,
  MessageCircle,
  Printer,
  X,
} from 'lucide-react';
import { AppSettings, Transaction } from '../types';
import { formatDateShort, formatRupiah, getPeriodStart } from '../utils/quota';

interface DailyClosingModalProps {
  open: boolean;
  accountUsername: string;
  settings: AppSettings;
  transactions: Transaction[];
  onClose: () => void;
}

export const DailyClosingModal: React.FC<DailyClosingModalProps> = ({
  open,
  accountUsername,
  settings,
  transactions,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>(() => {
    try {
      return localStorage.getItem('kmp_receipt_width_v1') === '80mm'
        ? '80mm'
        : '58mm';
    } catch {
      return '58mm';
    }
  });

  const report = useMemo(() => {
    const todayStart = getPeriodStart('daily');
    const todayTxs = transactions.filter(
      (t) => new Date(t.createdAt) >= todayStart
    );

    const subsidiTxs = todayTxs.filter((t) => t.source !== 'pos');
    const posTxs = todayTxs.filter((t) => t.source === 'pos');

    const subsidiTotal = subsidiTxs.reduce((s, t) => s + t.grandTotal, 0);
    const posTotal = posTxs.reduce((s, t) => s + t.grandTotal, 0);
    const grandTotal = subsidiTotal + posTotal;

    let tunaiTotal = 0;
    let qrisTotal = 0;
    let transferTotal = 0;

    for (const tx of todayTxs) {
      const method = tx.paymentMethod || 'Tunai';
      if (method === 'QRIS') qrisTotal += tx.grandTotal;
      else if (method === 'Transfer') transferTotal += tx.grandTotal;
      else tunaiTotal += tx.grandTotal;
    }

    const itemSummaryMap = new Map<
      string,
      { label: string; unit: string; qty: number; total: number }
    >();
    for (const tx of todayTxs) {
      for (const item of tx.items) {
        const key = `${item.label}__${item.unit}`;
        const existing = itemSummaryMap.get(key);
        if (existing) {
          existing.qty = Number((existing.qty + item.qty).toFixed(2));
          existing.total += item.total;
        } else {
          itemSummaryMap.set(key, {
            label: item.label,
            unit: item.unit,
            qty: item.qty,
            total: item.total,
          });
        }
      }
    }

    const itemsSold = Array.from(itemSummaryMap.values()).sort(
      (a, b) => b.total - a.total
    );

    const uniqueNiks = new Set(todayTxs.map((t) => t.nik).filter(Boolean)).size;

    return {
      dateLabel: formatDateShort(new Date().toISOString()),
      totalCount: todayTxs.length,
      subsidiCount: subsidiTxs.length,
      subsidiTotal,
      posCount: posTxs.length,
      posTotal,
      grandTotal,
      tunaiTotal,
      qrisTotal,
      transferTotal,
      uniqueNiks,
      itemsSold,
    };
  }, [transactions]);

  if (!open) return null;

  const reportText = [
    `*LAPORAN TUTUP KASIR HARIAN*`,
    `*${settings.koperasiName}*`,
    `Tanggal: ${report.dateLabel}`,
    `Kasir/Akun: @${accountUsername}`,
    `========================`,
    `Total Transaksi: ${report.totalCount} (${report.uniqueNiks} NIK dilayani)`,
    `• Subsidi NIK: ${report.subsidiCount} trx (${formatRupiah(report.subsidiTotal)})`,
    `• Kasir POS: ${report.posCount} trx (${formatRupiah(report.posTotal)})`,
    `------------------------`,
    `*RINCIAN PEMBAYARAN:*`,
    `• Tunai (Laci Kasir): ${formatRupiah(report.tunaiTotal)}`,
    `• QRIS: ${formatRupiah(report.qrisTotal)}`,
    `• Transfer: ${formatRupiah(report.transferTotal)}`,
    `------------------------`,
    `*BARANG KELUAR HARI INI:*`,
    ...(report.itemsSold.length > 0
      ? report.itemsSold.map(
          (i) => `• ${i.label}: ${i.qty} ${i.unit} (${formatRupiah(i.total)})`
        )
      : ['• Belum ada barang terjual hari ini']),
    `========================`,
    `*TOTAL OMZET: ${formatRupiah(report.grandTotal)}*`,
  ].join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleWhatsApp = () => {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(reportText)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const handlePrint = () => {
    document.documentElement.style.setProperty(
      '--receipt-paper-width',
      paperWidth
    );
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
      <style>{`@media print { @page { size: ${paperWidth} auto; margin: 0; } }`}</style>
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-900 px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-extrabold">
                Laporan Tutup Kasir Harian
              </h3>
              <p className="text-[11px] text-slate-300">
                Rekap shift {report.dateLabel} • @{accountUsername}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-slate-700 bg-slate-800 p-0.5 text-[11px] font-bold">
              {(['58mm', '80mm'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => {
                    setPaperWidth(w);
                    try {
                      localStorage.setItem('kmp_receipt_width_v1', w);
                    } catch {
                      // ignore
                    }
                  }}
                  className={`rounded-md px-2 py-0.5 transition ${
                    paperWidth === w
                      ? 'bg-white text-slate-900'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
            <button
              onClick={onClose}
              className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
              aria-label="Tutup"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div
          id="receipt-print-area"
          className="flex-1 space-y-4 overflow-y-auto p-6 text-sm text-slate-700"
        >
          <div className="border-b border-dashed border-slate-300 pb-3 text-center">
            <h4 className="text-base font-extrabold text-slate-900">
              {settings.koperasiName}
            </h4>
            <p className="text-xs text-slate-500">
              Laporan Tutup Kasir • {report.dateLabel} • Akun @{accountUsername}
            </p>
          </div>

          {/* Summary Grid */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-slate-500">Subsidi NIK ({report.subsidiCount} trx)</p>
              <p className="mt-1 text-sm font-extrabold text-slate-900">
                {formatRupiah(report.subsidiTotal)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-slate-500">Kasir POS ({report.posCount} trx)</p>
              <p className="mt-1 text-sm font-extrabold text-slate-900">
                {formatRupiah(report.posTotal)}
              </p>
            </div>
          </div>

          {/* Payment Breakdown */}
          <div className="space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-xs">
            <p className="font-extrabold text-emerald-950">
              Rincian Uang Masuk (Laci &amp; Rekening)
            </p>
            <div className="flex justify-between">
              <span className="text-slate-600">Tunai (Uang Fisik di Laci)</span>
              <span className="font-extrabold text-slate-900">
                {formatRupiah(report.tunaiTotal)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">QRIS</span>
              <span className="font-bold text-slate-900">
                {formatRupiah(report.qrisTotal)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Transfer Bank</span>
              <span className="font-bold text-slate-900">
                {formatRupiah(report.transferTotal)}
              </span>
            </div>
          </div>

          {/* Items Sold */}
          <div className="space-y-2 border-t border-dashed border-slate-300 pt-3">
            <p className="text-xs font-extrabold text-slate-800">
              Rekap Barang Keluar Hari Ini ({report.itemsSold.length} item)
            </p>
            {report.itemsSold.length === 0 ? (
              <p className="rounded-lg bg-slate-50 p-3 text-center text-xs text-slate-400">
                Belum ada transaksi tercatat hari ini.
              </p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {report.itemsSold.map((item) => (
                  <div
                    key={`${item.label}-${item.unit}`}
                    className="flex items-center justify-between"
                  >
                    <span>
                      <strong className="text-slate-900">{item.label}</strong>{' '}
                      <span className="text-slate-500">
                        ({item.qty} {item.unit})
                      </span>
                    </span>
                    <span className="font-bold text-slate-900">
                      {formatRupiah(item.total)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-dashed border-slate-300 pt-3 text-base font-extrabold text-slate-900">
            <span>TOTAL OMZET HARI INI</span>
            <span className="text-red-700">
              {formatRupiah(report.grandTotal)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3.5">
          <button
            onClick={handlePrint}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-red-700"
          >
            <Printer className="h-4 w-4" />
            Cetak ({paperWidth})
          </button>
          <button
            onClick={handleWhatsApp}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <MessageCircle className="h-4 w-4" />
            Kirim WA Pengurus
          </button>
          <button
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            {copied ? (
              <Check className="h-4 w-4 text-emerald-600" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            {copied ? 'Disalin' : 'Salin'}
          </button>
        </div>
      </div>
    </div>
  );
};
