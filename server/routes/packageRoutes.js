const express = require('express');
const router = express.Router();
const packageController = require('../controllers/packageController');

router.get('/', packageController.getAllPackages);
router.get('/coupons/validate', packageController.validateCoupon);
router.get('/:id', packageController.getPackageById);

module.exports = router;
