const express = require('express');
const router = express.Router();
const catalogController = require('../controllers/catalogController');
const { verifyToken, requireCatalogStaff, requireOpsManager, requirePartner } = require('../middleware/authMiddleware');

// Public read endpoints for planners & storefront
router.get('/domains', catalogController.getDomains);
router.get('/operators', catalogController.getOperators);
router.get('/fleet', catalogController.getLiveFleet);
router.get('/blogs', catalogController.getPublicBlogs);
router.get('/preview/:type/:id', catalogController.getPreviewItem);
router.put('/preview/:type/:id/design', verifyToken, requireCatalogStaff, catalogController.savePreviewDesign);

// Protected catalog & fleet write endpoints
router.post('/domains', verifyToken, requireCatalogStaff, catalogController.upsertDomain);
router.post('/operators', verifyToken, requireCatalogStaff, catalogController.createOperator);
router.put('/operators/:id', verifyToken, requireCatalogStaff, catalogController.updateOperator);
router.delete('/operators/:id', verifyToken, requireCatalogStaff, catalogController.deleteOperator);
router.patch('/operators/:id/status', verifyToken, requireOpsManager, catalogController.updateOperatorStatus);

router.post('/fleet', verifyToken, requirePartner, catalogController.createFleetVehicle);
router.put('/fleet/:id', verifyToken, requirePartner, catalogController.updateFleetVehicle);
router.patch('/fleet/:id/status', verifyToken, requirePartner, catalogController.toggleFleetStatus);
router.delete('/fleet/:id', verifyToken, requirePartner, catalogController.deleteFleetVehicle);

module.exports = router;
