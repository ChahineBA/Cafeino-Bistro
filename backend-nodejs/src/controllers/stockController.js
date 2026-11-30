const mongoose = require('mongoose');
const StockItem = require('../models/StockItem');
const { round3, ensureDefaultStock, addToQuantity, refreshLowSince, isLow } = require('../services/stockService');

// Express 4 does not catch errors thrown by async handlers.
const handle = (fn) => async (req, res) => {
  try {
    await ensureDefaultStock();
    await fn(req, res);
  } catch (err) {
    console.error(`[Stock] ${err.message}`);
    res.status(500).json({ detail: err.message });
  }
};

const SORT = { sort_order: 1, group: 1, name: 1 };

const toNumber = (value) => (value === '' || value === null || value === undefined ? NaN : Number(value));

// Reads and checks the editable fields. Returns { data } or { error }.
const readItemBody = (body, { partial }) => {
  const data = {};
  for (const field of ['name', 'group', 'unit']) {
    if (body[field] === undefined) {
      if (!partial) return { error: `${field} is required` };
      continue;
    }
    const text = String(body[field]).trim();
    if (!text) return { error: `${field} cannot be empty` };
    data[field] = text;
  }

  if (body.alert_threshold !== undefined) {
    const threshold = toNumber(body.alert_threshold);
    if (!Number.isFinite(threshold) || threshold < 0) return { error: 'The alert level must be 0 or more' };
    data.alert_threshold = round3(threshold);
  }
  if (body.alert_enabled !== undefined) data.alert_enabled = !!body.alert_enabled;
  if (body.sort_order !== undefined && Number.isFinite(Number(body.sort_order))) data.sort_order = Number(body.sort_order);

  if (body.links !== undefined) {
    if (!Array.isArray(body.links)) return { error: 'links must be a list' };
    const links = [];
    for (const link of body.links) {
      const amount = toNumber(link?.amount);
      if (!link?.product_id || !mongoose.isValidObjectId(String(link.product_id))) {
        return { error: 'Pick a menu item for every link' };
      }
      if (!Number.isFinite(amount) || amount <= 0) return { error: 'The amount used per sale must be more than 0' };
      links.push({ product_id: String(link.product_id), amount: round3(amount), choice: !!link.choice });
    }
    data.links = links;
  }
  return { data };
};

const findItem = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(404).json({ detail: 'Stock item not found' });
    return null;
  }
  const item = await StockItem.findById(req.params.id);
  if (!item) res.status(404).json({ detail: 'Stock item not found' });
  return item;
};

// @route   GET /api/stock
// @access  Private/Admin
const listStock = handle(async (req, res) => {
  res.json(await StockItem.find().sort(SORT));
});

// @route   POST /api/stock
// @access  Private/Admin
const createStockItem = handle(async (req, res) => {
  const { data, error } = readItemBody(req.body, { partial: false });
  if (error) return res.status(400).json({ detail: error });

  const quantity = req.body.quantity === undefined ? 0 : toNumber(req.body.quantity);
  if (!Number.isFinite(quantity)) return res.status(400).json({ detail: 'The quantity must be a number' });

  if (data.sort_order === undefined) {
    const last = await StockItem.findOne().sort({ sort_order: -1 });
    data.sort_order = (last?.sort_order ?? -1) + 1;
  }
  const item = await StockItem.create({ ...data, quantity: round3(quantity) });
  await refreshLowSince();
  res.status(201).json(await StockItem.findById(item._id));
});

// @route   PUT /api/stock/:id
// @access  Private/Admin
const updateStockItem = handle(async (req, res) => {
  const { data, error } = readItemBody(req.body, { partial: true });
  if (error) return res.status(400).json({ detail: error });

  const item = await findItem(req, res);
  if (!item) return;
  item.set(data);
  await item.save();
  await refreshLowSince();
  res.json(await StockItem.findById(item._id));
});

// @desc    Add a delivery, take some out, or set the counted amount
// @route   POST /api/stock/:id/adjust   { mode: 'add' | 'remove' | 'set', amount }
// @access  Private/Admin
const adjustStock = handle(async (req, res) => {
  const { mode } = req.body;
  const amount = toNumber(req.body.amount);
  if (!['add', 'remove', 'set'].includes(mode)) return res.status(400).json({ detail: 'mode must be add, remove or set' });
  if (!Number.isFinite(amount) || amount < 0) return res.status(400).json({ detail: 'The amount must be 0 or more' });

  const item = await findItem(req, res);
  if (!item) return;

  if (mode === 'set') {
    item.quantity = round3(amount);
    await item.save();
  } else {
    await addToQuantity(item._id, mode === 'add' ? amount : -amount);
  }
  await refreshLowSince();
  res.json(await StockItem.findById(item._id));
});

// @route   DELETE /api/stock/:id
// @access  Private/Admin
const deleteStockItem = handle(async (req, res) => {
  const item = await findItem(req, res);
  if (!item) return;
  await item.deleteOne();
  res.status(204).end();
});

// @desc    Items at or below their alert level
// @route   GET /api/stock/alerts
// @access  Private/Admin
const getStockAlerts = handle(async (req, res) => {
  const items = await StockItem.find({ alert_enabled: true }).sort(SORT).lean();
  res.json(items.filter(isLow).map(({ _id, name, group, unit, quantity, alert_threshold, low_since }) => ({
    _id, name, group, unit, quantity, alert_threshold, low_since,
  })));
});

// @desc    Products where the waiter picks which stock item was sold (e.g. SODA -> brand)
// @route   GET /api/stock/choices   -> { [product_id]: [{ stock_item_id, name, quantity, unit }] }
// @access  Private
const getStockChoices = handle(async (req, res) => {
  const items = await StockItem.find({ 'links.choice': true }).sort(SORT).lean();
  const choices = {};
  for (const item of items) {
    for (const link of item.links) {
      if (!link.choice) continue;
      const options = (choices[link.product_id] ||= []);
      if (options.some((o) => o.stock_item_id === String(item._id))) continue;
      options.push({ stock_item_id: String(item._id), name: item.name, quantity: item.quantity, unit: item.unit });
    }
  }
  res.json(choices);
});

module.exports = {
  listStock,
  createStockItem,
  updateStockItem,
  adjustStock,
  deleteStockItem,
  getStockAlerts,
  getStockChoices,
};
