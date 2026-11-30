const mongoose = require('mongoose');

// A menu product that uses up this stock item each time it is sold.
// "choice": the waiter picks between several stock items for the same product
// (SODA -> Coca Cola / Fanta / Boga) and only the picked one goes down.
const stockLinkSchema = new mongoose.Schema({
  product_id: {
    type: String,
    required: true,
  },
  amount: {
    type: Number,
    required: true,
    min: 0,
  },
  choice: {
    type: Boolean,
    default: false,
  },
}, { _id: false });

const stockItemSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  group: {
    type: String,
    required: true,
    trim: true,
  },
  unit: {
    type: String,
    required: true,
    trim: true,
    default: 'bottles',
  },
  // Can go below zero when more is sold than was counted: that shows the count is off.
  quantity: {
    type: Number,
    default: 0,
  },
  // Alert when quantity is at or below this.
  alert_threshold: {
    type: Number,
    default: 10,
    min: 0,
  },
  alert_enabled: {
    type: Boolean,
    default: true,
  },
  // When it last dropped to its alert level; cleared when it goes back above.
  // Each drop is a new alert, so the admin is told again after a restock runs out.
  low_since: {
    type: Date,
    default: null,
  },
  links: [stockLinkSchema],
  sort_order: {
    type: Number,
    default: 0,
  },
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
});

const StockItem = mongoose.model('StockItem', stockItemSchema);

module.exports = StockItem;
