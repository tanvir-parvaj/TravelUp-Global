const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const { verifyToken, optionalAuth } = require('../middleware/authMiddleware');

router.post('/', verifyToken, bookingController.createBooking);
router.get('/my-bookings', verifyToken, bookingController.getUserBookings);
router.get('/wishlist', verifyToken, bookingController.getWishlist);
router.post('/wishlist', verifyToken, bookingController.toggleWishlist);
router.get('/split/:ref', optionalAuth, bookingController.getSplitBillStatus);
router.post('/split/:ref/pay', verifyToken, bookingController.paySplitShare);

module.exports = router;
