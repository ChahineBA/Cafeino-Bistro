/** A menu product that uses up a stock item each time it is sold. */
export interface StockLink {
  product_id: string;
  /** How much one sale uses, in the stock item's unit. */
  amount: number;
  /** The waiter picks between the stock items linked this way (e.g. SODA -> Coca Cola / Fanta / Boga). */
  choice: boolean;
}

export interface StockItem {
  _id: string;
  name: string;
  group: string;
  unit: string;
  quantity: number;
  alert_threshold: number;
  alert_enabled: boolean;
  /** When it dropped to its alert level (null when above it). */
  low_since: string | null;
  links: StockLink[];
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface StockItemInput {
  name: string;
  group: string;
  unit: string;
  alert_threshold: number;
  alert_enabled: boolean;
  links: StockLink[];
  /** Only when creating. */
  quantity?: number;
}

export type StockAdjustMode = 'add' | 'remove' | 'set';

export interface StockAlert {
  _id: string;
  name: string;
  group: string;
  unit: string;
  quantity: number;
  alert_threshold: number;
  low_since: string | null;
}

export interface StockChoiceOption {
  stock_item_id: string;
  name: string;
  quantity: number;
  unit: string;
}

/** product_id -> the stock items the waiter picks from when selling that product. */
export type StockChoices = Record<string, StockChoiceOption[]>;
