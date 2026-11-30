const mongoose = require('mongoose');
const StockItem = require('../models/StockItem');
const Product = require('../models/Product');
const Setting = require('../models/Setting');

const round3 = (n) => Math.round(n * 1000) / 1000;

// Coffee drinks that use one espresso dose. Names as they are on the menu.
const SINGLE_SHOT_COFFEES = [
  'ESSPRESSO', 'LUNGO', 'FLAT WHITE', 'MACCHIATO', 'AMERICANO', 'LATTE', 'LATTE AROMATISÉ',
  'OREO LATTE', 'SPECULOOS LATTE', 'CAPPUCCINO', 'SPANNISH LATTE', 'AFFOGATO',
  'ICED AMERICANO', 'ICED LATTE', 'ICED SPANISH LATTE', 'ICED LATTE AROMATISÉ',
  'ICED OREO LATTE', 'ICED SPECULOOS LATTE',
];
const COFFEE_DOSE_KG = 0.008;

// Created once, the first time stock is used. The admin can change or delete all of it.
// "category" narrows the product match for names that appear in several menu categories.
const DEFAULT_STOCK = [
  { group: 'Water', name: 'Water 0.5L', unit: 'bottles', alert_threshold: 10,
    products: [{ name: 'EAU MINÉRALE (0.5L)', amount: 1 }] },
  { group: 'Water', name: 'Water 1L', unit: 'bottles', alert_threshold: 10,
    products: [{ name: 'EAU MINÉRALE (1L)', amount: 1 }] },
  ...['Coca Cola', 'Fanta', 'Boga'].map((name) => ({
    group: 'Soda', name, unit: 'bottles', alert_threshold: 10,
    products: [{ name: 'SODA', amount: 1, choice: true }],
  })),
  ...[['Citronnade', 'CITRON'], ['Orange', 'ORANGE'], ['Fraise', 'FRAISE'], ['Ananas', 'ANANAS']].map(([name, product]) => ({
    group: 'Juice', name, unit: 'bottles', alert_threshold: 10,
    products: [{ name: product, category: 'jus', amount: 1 }],
  })),
  { group: 'Coffee', name: 'Coffee', unit: 'kg', alert_threshold: 1,
    products: [
      ...SINGLE_SHOT_COFFEES.map((name) => ({ name, category: 'coffee', amount: COFFEE_DOSE_KG })),
      { name: 'DOPPIO', category: 'coffee', amount: COFFEE_DOSE_KG * 2 },
      { name: 'EXTRA SHOT', category: 'supplement', amount: COFFEE_DOSE_KG },
    ] },
];

const normalize = (s) => String(s || '').trim().toUpperCase();

const createDefaultStock = async () => {
  const flag = await Setting.findOne({ key: 'stock' });
  if (flag?.value?.defaults_created) return;

  if ((await StockItem.countDocuments()) === 0) {
    const products = await Product.find({}, { name: 1, category: 1 }).lean();
    const findProduct = ({ name, category }) => products.find((p) =>
      normalize(p.name) === normalize(name)
      && (!category || String(p.category || '').toLowerCase().includes(category)));

    const docs = DEFAULT_STOCK.map(({ products: wanted, ...item }, index) => ({
      ...item,
      quantity: 0,
      alert_enabled: true,
      sort_order: index,
      links: wanted
        .map((w) => ({ product: findProduct(w), amount: round3(w.amount), choice: !!w.choice }))
        .filter((l) => l.product)
        .map((l) => ({ product_id: String(l.product._id), amount: l.amount, choice: l.choice })),
    }));
    await StockItem.insertMany(docs);
    await refreshLowSince();
    console.log(`📦 Created ${docs.length} default stock items`);
  }

  await Setting.findOneAndUpdate(
    { key: 'stock' },
    { $set: { 'value.defaults_created': true } },
    { upsert: true },
  );
};

let defaultsReady = null;
// Safe to call on every request: does the work once per server run.
const ensureDefaultStock = () => {
  if (!defaultsReady) {
    defaultsReady = createDefaultStock().catch((err) => {
      defaultsReady = null;
      throw err;
    });
  }
  return defaultsReady;
};

// How much of each stock item these order lines use: Map(stockItemId -> amount).
const computeUsage = (items, stockItems) => {
  const usage = new Map();
  for (const item of items || []) {
    const quantity = Number(item.quantity) || 0;
    if (quantity <= 0) continue;
    for (const stock of stockItems) {
      const stockId = String(stock._id);
      for (const link of stock.links || []) {
        if (link.product_id !== String(item.product_id)) continue;
        if (link.choice && String(item.variant_stock_id || '') !== stockId) continue;
        usage.set(stockId, round3((usage.get(stockId) || 0) + link.amount * quantity));
      }
    }
  }
  return usage;
};

// Adds delta to quantity, rounded to 3 decimals so repeated coffee doses don't drift.
const incOp = (stockId, delta) => ({
  updateOne: {
    filter: { _id: new mongoose.Types.ObjectId(stockId) },
    update: [{ $set: { quantity: { $round: [{ $add: [{ $ifNull: ['$quantity', 0] }, delta] }, 3] } } }],
  },
});

const addToQuantity = async (stockId, delta) => {
  await StockItem.collection.bulkWrite([incOp(stockId, round3(delta))]);
};

const LOW = { alert_enabled: true, $expr: { $lte: ['$quantity', '$alert_threshold'] } };
const NOT_LOW = { $or: [{ alert_enabled: { $ne: true } }, { $expr: { $gt: ['$quantity', '$alert_threshold'] } }] };

/** Starts or ends each item's "running low" period. Call after anything that changes stock. */
const refreshLowSince = async () => {
  await StockItem.updateMany({ ...LOW, low_since: null }, { $set: { low_since: new Date() } });
  await StockItem.updateMany({ ...NOT_LOW, low_since: { $ne: null } }, { $set: { low_since: null } });
};

/**
 * Brings stock in line with what the order should have used, given its items and status
 * (a cancelled order uses nothing). Only the difference from what the order already took
 * (order.stock_usage) is applied, so it is safe to call after every create/edit/cancel.
 * Sets order.stock_usage; the caller saves the order. Orders from before stock tracking
 * (stock_tracked not set) are left alone.
 */
const syncOrderStock = async (order) => {
  if (!order.stock_tracked) return false;

  const stockItems = await StockItem.find({}, { links: 1 }).lean();
  const wanted = order.status === 'cancelled' ? new Map() : computeUsage(order.items, stockItems);
  const taken = new Map((order.stock_usage || []).map((u) => [String(u.stock_item_id), u.amount]));

  const ops = [];
  for (const stockId of new Set([...wanted.keys(), ...taken.keys()])) {
    const extra = round3((wanted.get(stockId) || 0) - (taken.get(stockId) || 0));
    if (extra !== 0 && mongoose.isValidObjectId(stockId)) ops.push(incOp(stockId, -extra));
  }
  if (ops.length === 0) return false;

  await StockItem.collection.bulkWrite(ops, { ordered: false });
  await refreshLowSince();
  order.stock_usage = [...wanted].map(([stock_item_id, amount]) => ({ stock_item_id, amount }));
  return true;
};

/** syncOrderStock + save, never throwing: stock trouble must not stop an order. */
const applyOrderStock = async (order) => {
  try {
    if (await syncOrderStock(order)) await order.save();
  } catch (err) {
    console.error(`[Stock] Could not update stock for order ${order.order_number}: ${err.message}`);
  }
};

const isLow = (item) => item.alert_enabled && item.quantity <= item.alert_threshold;

module.exports = {
  round3,
  ensureDefaultStock,
  computeUsage,
  addToQuantity,
  refreshLowSince,
  syncOrderStock,
  applyOrderStock,
  isLow,
};
