import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, MessageCircle, Printer, X } from 'lucide-react';
import { AppSettings, Transaction } from '../types';
import { formatDateTime, formatRupiah } from '../utils/quota';
import { formatNik } from '../utils/nik';

interface ReceiptModalProps {
  transaction: Transaction | null;
  settings: AppSettings;
  onClose: () => void;
}

function buildReceiptText(tx: Transaction, settings: AppSettings): string {
  const lines = [
    `*${settings.koperasiName}*`,
    settings.koperasiAddress ? settings.koperasiAddress : '',
    '------------------------',
    `No: ${tx.id}`,
    `Tanggal: ${formatDateTime(tx.createdAt)}`,
    tx.nik ? `NIK: ${formatNik(tx.nik)}` : '',
    tx.noKk ? `No. KK: ${formatNik(tx.noKk)}` : '',
    `Nama: ${tx.namaPembeli}`,
    tx.alamatPembeli ? `Alamat: ${tx.alamatPembeli}` : '',
    '------------------------',
    ...tx.items.map(
      (i) =>
        `• ${i.label} (${i.qty} ${i.unit}) = ${formatRupiah(i.total)}`
    ),
    '------------------------',
    `*TOTAL: ${formatRupiah(tx.grandTotal)}*`,
    tx.paymentMethod ? `Bayar (${tx.paymentMethod}): ${formatRupiah(tx.amountPaid ?? tx.grandTotal)}` : '',
    tx.paymentMethod === 'Tunai' && typeof tx.changeAmount === 'number' && tx.changeAmount > 0
      ? `Kembalian: ${formatRupiah(tx.changeAmount)}`
      : '',
    tx.catatan ? `Catatan: ${tx.catatan}` : '',
    `Terima kasih telah berbelanja di ${settings.koperasiName}.`,
  ];
  return lines.filter(Boolean).join('\n');
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  transaction,
  settings,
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

  if (!transaction) return null;

  const receiptText = buildReceiptText(transaction, settings);

  const handleSetPaperWidth = (w: '58mm' | '80mm') => {
    setPaperWidth(w);
    try {
      localStorage.setItem('kmp_receipt_width_v1', w);
    } catch {
      // ignore
    }
  };

  const handlePrint = () => {
    document.documentElement.style.setProperty(
      '--receipt-paper-width',
      paperWidth
    );
    window.print();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receiptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleWhatsApp = () => {
    const url = `https://wa.me/?text=${encodeURIComponent(receiptText)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <style>{`@media print { @page { size: ${paperWidth} auto; margin: 0; } }`}</style>
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 bg-emerald-50/70 px-5 py-4">
          <div className="flex items-center gap-2.5 text-emerald-700">
            <CheckCircle2 className="h-5 w-5" />
            <h3 className="font-bold">Struk Transaksi</h3>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-bold">
              {(['58mm', '80mm'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => handleSetPaperWidth(w)}
                  className={`rounded-md px-2 py-0.5 transition ${
                    paperWidth === w
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                  title={`Ukuran kertas struk termal ${w}`}
                >
                  {w}
                </button>
              ))}
            </div>
            <button
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Tutup"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div id="receipt-print-area" className="p-6 text-sm text-slate-700">
          <div className="border-b border-dashed border-slate-300 pb-4 text-center">
            <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-red-600 text-xs font-extrabold text-white">
              KMP
            </div>
            <h4 className="text-base font-extrabold text-slate-900">
              {settings.koperasiName}
            </h4>
            {settings.koperasiAddress && (
              <p className="text-xs text-slate-500">
                {settings.koperasiAddress}
              </p>
            )}
          </div>

          <div className="space-y-1.5 border-b border-dashed border-slate-300 py-4 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">No. Transaksi</span>
              <span className="font-semibold text-slate-900">
                {transaction.id}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Tanggal</span>
              <span className="font-medium text-slate-900">
                {formatDateTime(transaction.createdAt)}
              </span>
            </div>
            {transaction.nik && (
              <div className="flex justify-between">
                <span className="text-slate-500">NIK</span>
                <span className="font-mono-nik font-semibold text-slate-900">
                  {formatNik(transaction.nik)}
                </span>
              </div>
            )}
            {transaction.noKk && (
              <div className="flex justify-between">
                <span className="text-slate-500">No. KK</span>
                <span className="font-mono-nik font-semibold text-slate-900">
                  {formatNik(transaction.noKk)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500">Nama Pembeli</span>
              <span className="font-semibold text-slate-900">
                {transaction.namaPembeli}
              </span>
            </div>
            {transaction.alamatPembeli && (
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Alamat</span>
                <span className="text-right text-slate-800">
                  {transaction.alamatPembeli}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2 border-b border-dashed border-slate-300 py-4">
            {transaction.items.map((item) => (
              <div
                key={item.productId}
                className="flex items-center justify-between"
              >
                <div>
                  <p className="font-semibold text-slate-900">{item.label}</p>
                  <p className="text-xs text-slate-500">
                    {item.qty} {item.unit} × {formatRupiah(item.pricePerUnit)}
                  </p>
                </div>
                <span className="font-semibold text-slate-900">
                  {formatRupiah(item.total)}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-4 text-base font-extrabold text-slate-900">
            <span>TOTAL BAYAR</span>
            <span className="text-red-700">
              {formatRupiah(transaction.grandTotal)}
            </span>
          </div>

          {transaction.paymentMethod && (
            <div className="mt-2 space-y-1 border-t border-dashed border-slate-200 pt-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">
                  Pembayaran ({transaction.paymentMethod})
                </span>
                <span className="font-semibold text-slate-900">
                  {formatRupiah(
                    transaction.amountPaid ?? transaction.grandTotal
                  )}
                </span>
              </div>
              {transaction.paymentMethod === 'Tunai' &&
                typeof transaction.changeAmount === 'number' && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Kembalian</span>
                    <span className="font-bold text-emerald-700">
                      {formatRupiah(transaction.changeAmount)}
                    </span>
                  </div>
                )}
            </div>
          )}

          {transaction.catatan && (
            <p className="mt-3 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
              Catatan: {transaction.catatan}
            </p>
          )}

          <p className="mt-5 text-center text-[11px] text-slate-400">
            Terima kasih telah berbelanja di {settings.koperasiName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3.5">
          <button
            onClick={handlePrint}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-red-700"
          >
            <Printer className="h-4 w-4" />
            Cetak ({paperWidth})
          </button>
          <button
            onClick={handleWhatsApp}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700"
          >
            <MessageCircle className="h-4 w-4" />
            Kirim WA
          </button>
          <button
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            title="Salin teks struk"
          >
            {copied ? (
              <Check className="h-4 w-4 text-emerald-600" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            {copied ? 'Disalin' : 'Salin'}
          </button>
          <button
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
