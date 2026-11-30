"use client";

import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell, BellOff, Boxes, Check, Citrus, ClipboardCheck, Coffee, CupSoda, Droplet, Link2, Minus,
  Package, PackagePlus, Pencil, Plus, Trash2, TriangleAlert, X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useProducts } from '@/hooks/useProducts';
import { useAdjustStock, useCreateStockItem, useDeleteStockItem, useStock, useUpdateStockItem } from '@/hooks/useStock';
import { formatStockAmount, formatStockQuantity, getStockStatus, StockStatus } from '@/lib/stock';
import { Product, StockAdjustMode, StockItem, StockItemInput } from '@/types';

const GROUP_STYLE: Record<string, { icon: LucideIcon; gradient: string }> = {
  water: { icon: Droplet, gradient: 'from-sky-500 to-blue-600' },
  soda: { icon: CupSoda, gradient: 'from-red-500 to-rose-600' },
  juice: { icon: Citrus, gradient: 'from-orange-500 to-amber-600' },
  coffee: { icon: Coffee, gradient: 'from-[#8B5A2B] to-[#C17817]' },
};
const groupStyle = (group: string) =>
  GROUP_STYLE[group.trim().toLowerCase()] ?? { icon: Package, gradient: 'from-gray-500 to-slate-600' };

const STATUS_STYLE: Record<StockStatus, { label: string; badge: string; card: string; amount: string }> = {
  ok: { label: 'In stock', badge: 'bg-green-100 text-green-700', card: 'border-transparent', amount: 'text-[#1A1614]' },
  low: { label: 'Running low', badge: 'bg-amber-100 text-amber-800', card: 'border-amber-300', amount: 'text-amber-700' },
  out: { label: 'Out of stock', badge: 'bg-red-100 text-red-700', card: 'border-red-300', amount: 'text-red-600' },
};

const SUGGESTED_GROUPS = ['Water', 'Soda', 'Juice', 'Coffee'];
const SUGGESTED_UNITS = ['bottles', 'cans', 'kg', 'g', 'L', 'packs', 'pieces'];

const INPUT = 'w-full px-4 py-3 bg-white border-2 border-[#e5e5e5] rounded-xl focus:border-[#c8956e] focus:ring-4 focus:ring-[#c8956e]/10 outline-none transition-all text-[#1a1a1a] placeholder:text-[#a0a0a0]';
const PRIMARY_BUTTON = 'flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-[#C17817] to-[#E8B86D] text-white font-bold rounded-xl shadow-xl shadow-[#C17817]/30 disabled:opacity-50 disabled:cursor-not-allowed transition-all';
const SECONDARY_BUTTON = 'flex items-center justify-center gap-2 px-6 py-3 bg-white border-2 border-gray-300 text-gray-700 font-semibold rounded-xl shadow-md hover:shadow-lg transition-all';

const errorMessage = (error: unknown, fallback: string) => {
  const detail = (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof detail === 'string' ? detail : fallback;
};

/** Parses a typed amount; '' or junk -> NaN. */
const parseAmount = (text: string) => (text.trim() === '' ? NaN : Number(text.replace(',', '.')));

// ---------------------------------------------------------------------------

export default function StockPage() {
  const { data: items = [], isLoading, isError } = useStock();
  const { data: products = [] } = useProducts();

  const [adjusting, setAdjusting] = useState<{ item: StockItem; mode: StockAdjustMode } | null>(null);
  const [editing, setEditing] = useState<StockItem | 'new' | null>(null);

  const productNames = useMemo(() => new Map(products.map((p) => [p._id, p.name])), [products]);

  // Groups keep the order of their first item (Water, Soda, Juice, Coffee for the defaults).
  const groups = useMemo(() => {
    const map = new Map<string, StockItem[]>();
    for (const item of items) map.set(item.group, [...(map.get(item.group) ?? []), item]);
    return [...map.entries()];
  }, [items]);

  const lowItems = items.filter((i) => getStockStatus(i) !== 'ok');
  const outCount = items.filter((i) => getStockStatus(i) === 'out').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
      >
        <div>
          <h1 className="text-4xl font-bold gradient-text mb-2">Stock</h1>
          <p className="text-[#6B6B63]">Count what you have. It goes down by itself as orders are taken.</p>
        </div>
        <motion.button
          whileHover={{ scale: 1.05, y: -2 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setEditing('new')}
          className={PRIMARY_BUTTON}
        >
          <Plus className="w-5 h-5" />
          Add Item
        </motion.button>
      </motion.div>

      {/* Summary */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
      >
        <SummaryTile icon={Boxes} label="Items tracked" value={items.length} gradient="from-[#C17817] to-[#E8B86D]" />
        <SummaryTile icon={TriangleAlert} label="Running low" value={lowItems.length - outCount} gradient="from-amber-500 to-orange-500" />
        <SummaryTile icon={Package} label="Out of stock" value={outCount} gradient="from-red-500 to-rose-600" />
      </motion.div>

      {/* Low stock banner */}
      {lowItems.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-start gap-3 p-4 rounded-2xl bg-amber-50 border-2 border-amber-200"
        >
          <TriangleAlert className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900">
            <p className="font-bold mb-1">
              {lowItems.length === 1 ? '1 item needs restocking' : `${lowItems.length} items need restocking`}
            </p>
            <p>
              {lowItems.map((i) => `${i.name} (${i.quantity <= 0 ? 'out' : formatStockQuantity(i.quantity, i.unit)})`).join(' · ')}
            </p>
          </div>
        </motion.div>
      )}

      {/* Items */}
      {isLoading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="skeleton h-56 rounded-2xl" />)}
        </div>
      ) : isError ? (
        <div className="bg-white rounded-2xl shadow-lg p-12 text-center text-red-600 font-semibold">
          Could not load the stock. Check that the server is running, then reload the page.
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-lg p-16 text-center">
          <Boxes className="w-20 h-20 mx-auto mb-4 text-[#D1D1CC]" />
          <p className="text-xl font-bold text-[#6B6B63] mb-2">Nothing tracked yet</p>
          <p className="text-[#A8A8A0]">Click &quot;Add Item&quot; to start tracking a drink or ingredient.</p>
        </div>
      ) : (
        groups.map(([group, groupItems], groupIndex) => {
          const { icon: GroupIcon, gradient } = groupStyle(group);
          return (
            <motion.section
              key={group}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + groupIndex * 0.05 }}
              className="space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-xl bg-gradient-to-br ${gradient} shadow-lg`}>
                  <GroupIcon className="w-5 h-5 text-white" />
                </div>
                <h2 className="text-2xl font-bold text-[#1A1614]">{group}</h2>
                <span className="text-sm text-[#6B6B63]">{groupItems.length} item{groupItems.length !== 1 ? 's' : ''}</span>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {groupItems.map((item) => (
                  <StockCard
                    key={item._id}
                    item={item}
                    productNames={productNames}
                    onAdjust={(mode) => setAdjusting({ item, mode })}
                    onEdit={() => setEditing(item)}
                  />
                ))}
              </div>
            </motion.section>
          );
        })
      )}

      <AnimatePresence>
        {adjusting && (
          <AdjustModal
            key="adjust"
            item={adjusting.item}
            initialMode={adjusting.mode}
            onClose={() => setAdjusting(null)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {editing && (
          <EditModal
            key="edit"
            item={editing === 'new' ? null : editing}
            products={products}
            existingGroups={[...new Set([...SUGGESTED_GROUPS, ...items.map((i) => i.group)])]}
            onClose={() => setEditing(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------

function SummaryTile({ icon: Icon, label, value, gradient }: { icon: LucideIcon; label: string; value: number; gradient: string }) {
  return (
    <div className="bg-white rounded-2xl shadow-lg p-5 flex items-center gap-4">
      <div className={`p-3 rounded-xl bg-gradient-to-br ${gradient} shadow-lg`}>
        <Icon className="w-6 h-6 text-white" />
      </div>
      <div>
        <p className="text-sm text-[#6B6B63] font-medium">{label}</p>
        <p className="text-3xl font-bold text-[#1A1614]">{value}</p>
      </div>
    </div>
  );
}

function StockCard({ item, productNames, onAdjust, onEdit }: {
  item: StockItem;
  productNames: Map<string, string>;
  onAdjust: (mode: StockAdjustMode) => void;
  onEdit: () => void;
}) {
  const status = getStockStatus(item);
  const style = STATUS_STYLE[status];
  const usedBy = item.links.map((l) => `${productNames.get(l.product_id) ?? 'Deleted menu item'}${l.choice ? ' (waiter picks)' : ''}`);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`bg-white rounded-2xl shadow-lg hover:shadow-xl transition-shadow border-2 ${style.card} p-6 flex flex-col`}
    >
      <div className="flex items-start justify-between gap-3 mb-4">
        <h3 className="font-bold text-xl text-[#1A1614]">{item.name}</h3>
        <span className={`px-3 py-1 text-xs font-bold rounded-full whitespace-nowrap ${style.badge}`}>{style.label}</span>
      </div>

      <div className="flex items-baseline gap-2 mb-3">
        <span className={`text-4xl font-bold ${style.amount}`}>{formatStockAmount(item.quantity)}</span>
        <span className="text-lg font-semibold text-[#6B6B63]">{item.unit}</span>
      </div>

      <p className="flex items-center gap-2 text-sm text-[#6B6B63] mb-2">
        {item.alert_enabled ? (
          <>
            <Bell className="w-4 h-4 text-[#C17817]" />
            Alert at {formatStockQuantity(item.alert_threshold, item.unit)}
          </>
        ) : (
          <>
            <BellOff className="w-4 h-4" />
            No alert
          </>
        )}
      </p>

      <p className="flex items-start gap-2 text-sm text-[#6B6B63] mb-5" title={usedBy.join(', ')}>
        <Link2 className="w-4 h-4 mt-0.5 flex-shrink-0" />
        <span className="line-clamp-2">
          {usedBy.length === 0 ? 'Not linked to the menu: only changes when you update it here' : `Used by ${usedBy.join(', ')}`}
        </span>
      </p>

      <div className="mt-auto grid grid-cols-[1fr_1fr_auto] gap-2">
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => onAdjust('add')}
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-gradient-to-r from-green-500 to-emerald-600 text-white text-sm font-bold rounded-xl shadow-md"
        >
          <PackagePlus className="w-4 h-4" />
          Add
        </motion.button>
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => onAdjust('set')}
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-white border-2 border-[#e5e5e5] text-[#1A1614] text-sm font-bold rounded-xl hover:border-[#c8956e]"
        >
          <ClipboardCheck className="w-4 h-4 text-[#C17817]" />
          Count
        </motion.button>
        <motion.button
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.9 }}
          onClick={onEdit}
          title="Settings"
          aria-label={`Settings for ${item.name}`}
          className="p-2.5 bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors"
        >
          <Pencil className="w-4 h-4 text-blue-600" />
        </motion.button>
      </div>
    </motion.div>
  );
}

function Modal({ title, icon: Icon, onClose, children, wide = false }: {
  title: string;
  icon: LucideIcon;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        onClick={(e) => e.stopPropagation()}
        className={`bg-white rounded-3xl shadow-2xl p-8 w-full ${wide ? 'max-w-2xl' : 'max-w-md'} max-h-[90vh] overflow-y-auto`}
      >
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-gradient-to-br from-[#C17817] to-[#E8B86D] rounded-xl shadow-lg">
              <Icon className="w-6 h-6 text-white" />
            </div>
            <h2 className="text-2xl font-bold text-[#1A1614]">{title}</h2>
          </div>
          <motion.button
            whileHover={{ scale: 1.1, rotate: 90 }}
            whileTap={{ scale: 0.9 }}
            onClick={onClose}
            aria-label="Close"
            className="p-2 hover:bg-red-50 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-red-600" />
          </motion.button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------

const ADJUST_MODES: { mode: StockAdjustMode; label: string; help: string }[] = [
  { mode: 'add', label: 'Delivery', help: 'How much arrived? It is added to what you have.' },
  { mode: 'set', label: 'Count', help: 'How much is there right now? This replaces the number.' },
  { mode: 'remove', label: 'Remove', help: 'Broken, spilled or given away. It is taken off.' },
];

function AdjustModal({ item, initialMode, onClose }: { item: StockItem; initialMode: StockAdjustMode; onClose: () => void }) {
  const adjust = useAdjustStock();
  const [mode, setMode] = useState(initialMode);
  const [amountText, setAmountText] = useState(initialMode === 'set' ? formatStockAmount(Math.max(item.quantity, 0)) : '');
  const [error, setError] = useState('');

  const amount = parseAmount(amountText);
  const valid = Number.isFinite(amount) && amount >= 0 && (mode === 'set' || amount > 0);
  const result = !valid ? null : mode === 'add' ? item.quantity + amount : mode === 'remove' ? item.quantity - amount : amount;
  const quickAdds = item.unit.toLowerCase() === 'kg' ? [0.5, 1, 2] : [6, 12, 24];

  const switchMode = (next: StockAdjustMode) => {
    setMode(next);
    setError('');
    setAmountText(next === 'set' ? formatStockAmount(Math.max(item.quantity, 0)) : '');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setError('');
    try {
      await adjust.mutateAsync({ id: item._id, mode, amount });
      onClose();
    } catch (err) {
      setError(errorMessage(err, 'Could not save. Please try again.'));
    }
  };

  return (
    <Modal title={item.name} icon={mode === 'add' ? PackagePlus : mode === 'set' ? ClipboardCheck : Minus} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <div className="grid grid-cols-3 gap-2 p-1 bg-[#F5F5F3] rounded-xl">
          {ADJUST_MODES.map((m) => (
            <button
              key={m.mode}
              type="button"
              onClick={() => switchMode(m.mode)}
              className={`py-2 rounded-lg text-sm font-bold transition-all ${
                mode === m.mode ? 'bg-white shadow text-[#1A1614]' : 'text-[#6B6B63] hover:text-[#1A1614]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <p className="text-sm text-[#6B6B63]">
          Now: <span className="font-bold text-[#1A1614]">{formatStockQuantity(item.quantity, item.unit)}</span>
          <br />
          {ADJUST_MODES.find((m) => m.mode === mode)?.help}
        </p>

        <div>
          <div className="relative">
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              autoFocus
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              className={`${INPUT} pr-24 text-2xl font-bold`}
              placeholder="0"
              aria-label={`Amount in ${item.unit}`}
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[#6B6B63] font-semibold">{item.unit}</span>
          </div>
          {mode === 'add' && (
            <div className="flex gap-2 mt-3">
              {quickAdds.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setAmountText(formatStockAmount((Number.isFinite(amount) ? amount : 0) + q))}
                  className="px-3 py-1.5 rounded-lg bg-green-50 text-green-700 text-sm font-bold hover:bg-green-100"
                >
                  +{formatStockAmount(q)}
                </button>
              ))}
            </div>
          )}
        </div>

        {result !== null && (
          <p className="p-3 rounded-xl bg-gradient-to-br from-[#C17817]/10 to-[#E8B86D]/10 border-2 border-[#C17817]/30 text-[#1A1614]">
            New amount: <span className="font-bold">{formatStockQuantity(result, item.unit)}</span>
          </p>
        )}
        {error && <p className="text-sm font-semibold text-red-600">{error}</p>}

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className={`${SECONDARY_BUTTON} flex-1`}>
            <X className="w-5 h-5" />
            Cancel
          </button>
          <button type="submit" disabled={!valid || adjust.isPending} className={`${PRIMARY_BUTTON} flex-1`}>
            <Check className="w-5 h-5" />
            {adjust.isPending ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------

interface LinkRow {
  key: number;
  product_id: string;
  amountText: string;
  choice: boolean;
}

function EditModal({ item, products, existingGroups, onClose }: {
  item: StockItem | null;
  products: Product[];
  existingGroups: string[];
  onClose: () => void;
}) {
  const createItem = useCreateStockItem();
  const updateItem = useUpdateStockItem();
  const deleteItem = useDeleteStockItem();

  const [name, setName] = useState(item?.name ?? '');
  const [group, setGroup] = useState(item?.group ?? '');
  const [unit, setUnit] = useState(item?.unit ?? 'bottles');
  const [quantityText, setQuantityText] = useState('0');
  const [alertEnabled, setAlertEnabled] = useState(item?.alert_enabled ?? true);
  const [thresholdText, setThresholdText] = useState(item ? formatStockAmount(item.alert_threshold) : '10');
  const [links, setLinks] = useState<LinkRow[]>(() =>
    (item?.links ?? []).map((l, i) => ({ key: i, product_id: l.product_id, amountText: formatStockAmount(l.amount), choice: l.choice })));
  const [nextKey, setNextKey] = useState(links.length);
  const [error, setError] = useState('');

  const productsByCategory = useMemo(() => {
    const map = new Map<string, Product[]>();
    for (const p of products) map.set(p.category, [...(map.get(p.category) ?? []), p]);
    return [...map.entries()];
  }, [products]);

  const saving = createItem.isPending || updateItem.isPending || deleteItem.isPending;

  const updateLink = (key: number, patch: Partial<LinkRow>) =>
    setLinks((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const addLink = () => {
    setLinks((rows) => [...rows, { key: nextKey, product_id: '', amountText: '1', choice: false }]);
    setNextKey((k) => k + 1);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const threshold = parseAmount(thresholdText);
    const quantity = parseAmount(quantityText);
    if (alertEnabled && (!Number.isFinite(threshold) || threshold < 0)) {
      setError('Enter the amount at which you want to be alerted.');
      return;
    }
    if (!item && !Number.isFinite(quantity)) {
      setError('Enter how much you have now (0 if you will count later).');
      return;
    }
    if (links.some((l) => !l.product_id)) {
      setError('Pick a menu item on every line, or remove the empty line.');
      return;
    }
    if (links.some((l) => !(parseAmount(l.amountText) > 0))) {
      setError('Each menu item must use more than 0 per sale.');
      return;
    }

    const data: StockItemInput = {
      name: name.trim(),
      group: group.trim(),
      unit: unit.trim(),
      alert_enabled: alertEnabled,
      alert_threshold: Number.isFinite(threshold) ? threshold : item?.alert_threshold ?? 0,
      links: links.map((l) => ({ product_id: l.product_id, amount: parseAmount(l.amountText), choice: l.choice })),
    };
    try {
      if (item) await updateItem.mutateAsync({ id: item._id, data });
      else await createItem.mutateAsync({ ...data, quantity });
      onClose();
    } catch (err) {
      setError(errorMessage(err, 'Could not save. Please try again.'));
    }
  };

  const remove = async () => {
    if (!item) return;
    if (!confirm(`Delete "${item.name}" from stock? Orders will stop counting it. Your menu is not changed.`)) return;
    try {
      await deleteItem.mutateAsync(item._id);
      onClose();
    } catch (err) {
      setError(errorMessage(err, 'Could not delete. Please try again.'));
    }
  };

  return (
    <Modal title={item ? `${item.name} settings` : 'Add stock item'} icon={item ? Pencil : Plus} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="stock-name" className="block text-sm font-semibold text-[#1A1614] mb-2">Name</label>
            <input id="stock-name" value={name} onChange={(e) => setName(e.target.value)} required className={INPUT} placeholder="e.g. Coca Cola" />
          </div>
          <div>
            <label htmlFor="stock-group" className="block text-sm font-semibold text-[#1A1614] mb-2">Group</label>
            <input id="stock-group" list="stock-groups" value={group} onChange={(e) => setGroup(e.target.value)} required className={INPUT} placeholder="e.g. Soda" />
            <datalist id="stock-groups">
              {existingGroups.map((g) => <option key={g} value={g} />)}
            </datalist>
          </div>
          <div>
            <label htmlFor="stock-unit" className="block text-sm font-semibold text-[#1A1614] mb-2">Counted in</label>
            <input id="stock-unit" list="stock-units" value={unit} onChange={(e) => setUnit(e.target.value)} required className={INPUT} placeholder="e.g. bottles" />
            <datalist id="stock-units">
              {SUGGESTED_UNITS.map((u) => <option key={u} value={u} />)}
            </datalist>
          </div>
          {!item && (
            <div>
              <label htmlFor="stock-quantity" className="block text-sm font-semibold text-[#1A1614] mb-2">How much you have now</label>
              <input id="stock-quantity" type="number" inputMode="decimal" step="any" value={quantityText} onChange={(e) => setQuantityText(e.target.value)} className={INPUT} />
            </div>
          )}
        </div>

        {/* Alert */}
        <div className="p-4 rounded-xl bg-gradient-to-br from-[#C17817]/10 to-[#E8B86D]/10 border-2 border-[#C17817]/30 space-y-3">
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={alertEnabled}
              onChange={(e) => setAlertEnabled(e.target.checked)}
              className="w-5 h-5 rounded cursor-pointer accent-[#C17817]"
            />
            <span className="text-sm font-semibold text-[#1A1614]">Alert me when it gets low</span>
          </label>
          {alertEnabled && (
            <div className="flex items-center gap-3 text-sm text-[#1A1614]">
              <label htmlFor="stock-threshold" className="font-medium">Alert when there are</label>
              <input
                id="stock-threshold"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={thresholdText}
                onChange={(e) => setThresholdText(e.target.value)}
                className="w-28 px-3 py-2 bg-white border-2 border-[#e5e5e5] rounded-lg focus:border-[#c8956e] outline-none text-[#1a1a1a] font-bold"
              />
              <span className="font-medium">{unit || 'units'} or less left</span>
            </div>
          )}
        </div>

        {/* Links to the menu */}
        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-bold text-[#1A1614]">Menu items that use it</h3>
            <p className="text-xs text-[#6B6B63] mt-1">
              Each sale takes this amount off the stock. Tick &quot;Waiter picks&quot; when the waiter has to choose
              between several stock items for the same menu item, like SODA: Coca Cola, Fanta or Boga.
            </p>
          </div>

          {links.map((link) => (
            <div key={link.key} className="flex flex-wrap items-center gap-2 p-3 rounded-xl border-2 border-[#e5e5e5]">
              <select
                value={link.product_id}
                onChange={(e) => updateLink(link.key, { product_id: e.target.value })}
                aria-label="Menu item"
                className="flex-1 min-w-[12rem] px-3 py-2 bg-white border-2 border-[#e5e5e5] rounded-lg focus:border-[#c8956e] outline-none text-[#1a1a1a]"
              >
                <option value="">Choose a menu item...</option>
                {link.product_id && !products.some((p) => p._id === link.product_id) && (
                  <option value={link.product_id}>Deleted menu item</option>
                )}
                {productsByCategory.map(([category, categoryProducts]) => (
                  <optgroup key={category} label={category}>
                    {categoryProducts.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
                  </optgroup>
                ))}
              </select>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={link.amountText}
                  onChange={(e) => updateLink(link.key, { amountText: e.target.value })}
                  aria-label={`Amount used per sale, in ${unit || 'units'}`}
                  className="w-24 px-3 py-2 bg-white border-2 border-[#e5e5e5] rounded-lg focus:border-[#c8956e] outline-none text-[#1a1a1a]"
                />
                <span className="text-xs text-[#6B6B63]">{unit || 'units'} each</span>
              </div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1A1614] cursor-pointer">
                <input
                  type="checkbox"
                  checked={link.choice}
                  onChange={(e) => updateLink(link.key, { choice: e.target.checked })}
                  className="w-4 h-4 accent-[#C17817]"
                />
                Waiter picks
              </label>
              <button
                type="button"
                onClick={() => setLinks((rows) => rows.filter((r) => r.key !== link.key))}
                aria-label="Remove this menu item"
                className="p-2 rounded-lg hover:bg-red-50"
              >
                <Trash2 className="w-4 h-4 text-red-600" />
              </button>
            </div>
          ))}

          <button
            type="button"
            onClick={addLink}
            className="flex items-center gap-2 px-4 py-2 rounded-xl border-2 border-dashed border-[#c8956e] text-[#C17817] text-sm font-bold hover:bg-[#C17817]/5"
          >
            <Plus className="w-4 h-4" />
            Link a menu item
          </button>
        </div>

        {error && <p className="text-sm font-semibold text-red-600">{error}</p>}

        <div className="flex flex-wrap gap-3 pt-2">
          {item && (
            <button
              type="button"
              onClick={remove}
              disabled={saving}
              className="flex items-center justify-center gap-2 px-4 py-3 text-red-600 font-semibold rounded-xl hover:bg-red-50 disabled:opacity-50"
            >
              <Trash2 className="w-5 h-5" />
              Delete
            </button>
          )}
          <div className="flex-1" />
          <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
            <X className="w-5 h-5" />
            Cancel
          </button>
          <button type="submit" disabled={saving} className={PRIMARY_BUTTON}>
            <Check className="w-5 h-5" />
            {saving ? 'Saving...' : item ? 'Save' : 'Add'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
