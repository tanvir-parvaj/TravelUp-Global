const express = require('express');
const router = express.Router();
const catalogController = require('../controllers/catalogController');
const { verifyToken, requireCatalogStaff, requireOpsManager, requirePartner } = require('../middleware/authMiddleware');

// Public read endpoints for planners & storefront
router.get('/domains', catalogController.getDomains);
router.get('/operators', catalogController.getOperators);
router.get('/fleet', catalogController.getLiveFleet);

// Protected catalog & fleet write endpoints
router.post('/domains', verifyToken, requireCatalogStaff, catalogController.upsertDomain);
router.post('/operators', verifyToken, requireCatalogStaff, catalogController.createOperator);
router.patch('/operators/:id/status', verifyToken, requireOpsManager, catalogController.updateOperatorStatus);

router.post('/fleet', verifyToken, requirePartner, catalogController.createFleetVehicle);
router.put('/fleet/:id', verifyToken, requirePartner, catalogController.updateFleetVehicle);
router.delete('/fleet/:id', verifyToken, requirePartner, catalogController.deleteFleetVehicle);

module.exports = router;
