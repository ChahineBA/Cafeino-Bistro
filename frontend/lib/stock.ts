import { StockAlert, StockItem } from '@/types';

/** 24 -> "24", 2.5 -> "2.500" (same 3 decimals as prices). */
export const formatStockAmount = (value: number) => {
  const rounded = Math.round((Number(value) || 0) * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(3);
};

// "1 bottle", not "1 bottles", for the usual plural units.
const SINGULAR: Record<string, string> = { bottles: 'bottle', cans: 'can', packs: 'pack', pieces: 'piece', units: 'unit' };

export const formatStockQuantity = (value: number, unit: string) => {
  const amount = formatStockAmount(value);
  return `${amount} ${amount === '1' ? SINGULAR[unit.toLowerCase()] ?? unit : unit}`;
};

export type StockStatus = 'ok' | 'low' | 'out';

export const getStockStatus = (item: Pick<StockItem, 'quantity' | 'alert_threshold' | 'alert_enabled'>): StockStatus => {
  if (item.quantity <= 0) return 'out';
  if (item.alert_enabled && item.quantity <= item.alert_threshold) return 'low';
  return 'ok';
};

/** "3 bottles left" / "Out of stock" for an alert line. */
export const describeAlert = (alert: StockAlert) =>
  alert.quantity <= 0 ? 'Out of stock' : `${formatStockQuantity(alert.quantity, alert.unit)} left`;
