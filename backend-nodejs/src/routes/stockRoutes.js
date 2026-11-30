const express = require('express');
const router = express.Router();
const {
  listStock,
  createStockItem,
  updateStockItem,
  adjustStock,
  deleteStockItem,
  getStockAlerts,
  getStockChoices,
} = require('../controllers/stockController');
const { protect, admin } = require('../middlewares/auth');

router.route('/')
  .get(protect, admin, listStock)
  .post(protect, admin, createStockItem);

router.get('/alerts', protect, admin, getStockAlerts);
// Waiters need this to show the brand picker (e.g. SODA -> Coca Cola / Fanta / Boga).
router.get('/choices', protect, getStockChoices);

router.route('/:id')
  .put(protect, admin, updateStockItem)
  .delete(protect, admin, deleteStockItem);

router.post('/:id/adjust', protect, admin, adjustStock);

module.exports = router;
