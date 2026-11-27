const express = require('express');
const router = express.Router();
const quotationController = require('../controllers/quotationController');
const { verifyToken, optionalAuth, requireFinance } = require('../middleware/authMiddleware');

router.post('/generate', optionalAuth, quotationController.generateCorporateQuotation);
router.get('/my-quotations', verifyToken, quotationController.getMyQuotations);
router.patch('/:id/status', verifyToken, requireFinance, quotationController.updateQuotationStatus);

module.exports = router;
