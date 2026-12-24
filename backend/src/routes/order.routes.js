const express = require('express');
const { claimItem, claimDonation, getOrderHistory, getMerchantOrders, verifyPickup } = require('../controllers/order.controller');
const { verifyToken, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { claimSchema, verifyPickupSchema } = require('../validators/order.schema');

const router = express.Router();

router.post('/claim', verifyToken, requireRole('student'), validate(claimSchema), claimItem);
router.post('/donations/claim', verifyToken, requireRole('ngo'), validate(claimSchema), claimDonation);
router.get('/history', verifyToken, getOrderHistory);
router.get('/merchant', verifyToken, requireRole('merchant'), getMerchantOrders);
router.post('/verify-pickup', verifyToken, requireRole('merchant'), validate(verifyPickupSchema), verifyPickup);

module.exports = router;
