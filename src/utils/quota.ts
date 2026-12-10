import { ProductRule, QuotaPeriod, QuotaStatus, Transaction } from '../types';

export function getPeriodLabel(period: QuotaPeriod): string {
  switch (period) {
    case 'daily':
      return 'Hari Ini';
    case 'weekly':
      return 'Minggu Ini';
    case 'monthly':
      return 'Bulan Ini';
  }
}

export function getPeriodShortLabel(period: QuotaPeriod): string {
  switch (period) {
    case 'daily':
      return 'per hari';
    case 'weekly':
      return 'per minggu';
    case 'monthly':
      return 'per bulan';
  }
}

export function getPeriodStart(period: QuotaPeriod, refDate: Date = new Date()): Date {
  const start = new Date(refDate);
  start.setHours(0, 0, 0, 0);

  if (period === 'daily') {
    return start;
  }

  if (period === 'weekly') {
    const day = start.getDay();
    const diffToMonday = day === 0 ? 6 : day - 1;
    start.setDate(start.getDate() - diffToMonday);
    return start;
  }

  start.setDate(1);
  return start;
}

export function getProductQtyInTx(tx: Transaction, productId: string): number {
  return tx.items
    .filter((i) => i.productId === productId)
    .reduce((sum, i) => sum + i.qty, 0);
}

export function calculateQuotaStatus(
  nik: string,
  rule: ProductRule,
  transactions: Transaction[],
  refDate: Date = new Date(),
  relatedNiks?: string[]
): QuotaStatus {
  const periodStart = getPeriodStart(rule.period, refDate);
  const nikSet = new Set(
    relatedNiks && relatedNiks.length > 0 ? [nik, ...relatedNiks] : [nik]
  );

  const nikTransactions = transactions
    .filter((t) => nikSet.has(t.nik))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const lastProductTx = nikTransactions.find(
    (t) => getProductQtyInTx(t, rule.id) > 0
  );

  const usedQuota = nikTransactions
    .filter((t) => new Date(t.createdAt) >= periodStart)
    .reduce((sum, t) => sum + getProductQtyInTx(t, rule.id), 0);

  const remainingQuota = Math.max(0, Number((rule.maxQuota - usedQuota).toFixed(2)));
  const percentUsed =
    rule.maxQuota > 0 ? Math.min(100, Math.round((usedQuota / rule.maxQuota) * 100)) : 0;

  return {
    productId: rule.id,
    label: rule.label,
    shortName: rule.shortName,
    enabled: rule.enabled,
    period: rule.period,
    periodLabel: getPeriodLabel(rule.period),
    maxQuota: rule.maxQuota,
    usedQuota: Number(usedQuota.toFixed(2)),
    remainingQuota,
    unit: rule.unit,
    isAvailable: rule.enabled && remainingQuota > 0,
    percentUsed,
    lastPurchaseAt: lastProductTx ? lastProductTx.createdAt : null,
  };
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatDateShort(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}
