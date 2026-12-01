const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { optionalAuth } = require('../middleware/authMiddleware');

router.post('/initiate', optionalAuth, paymentController.initiatePayment);
router.post('/verify', optionalAuth, paymentController.verifyPayment);
router.post('/ipn', paymentController.handleIpnWebhook);
router.get('/status/:gatewayRef', optionalAuth, paymentController.getPaymentStatus);

module.exports = router;
