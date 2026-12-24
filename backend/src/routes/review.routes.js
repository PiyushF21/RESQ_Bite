const express = require('express');
const { createReview, getRestaurantReviews } = require('../controllers/review.controller');
const { verifyToken } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { reviewSchema } = require('../validators/order.schema');

const router = express.Router();

router.post('/', verifyToken, validate(reviewSchema), createReview);
router.get('/restaurant/:restaurant_id', verifyToken, getRestaurantReviews);

module.exports = router;
