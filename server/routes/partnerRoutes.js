const express = require('express');
const router = express.Router();
const partnerController = require('../controllers/partnerController');
const catalogController = require('../controllers/catalogController');
const { imageUpload, handleSingleImageUpload } = require('../controllers/uploadController');
const { verifyToken, requirePartner } = require('../middleware/authMiddleware');

router.use(verifyToken, requirePartner);

router.post('/upload', imageUpload.single('file'), handleSingleImageUpload);

router.get('/overview', partnerController.getPartnerOverview);
router.get('/vehicles', partnerController.getPartnerVehicles);
router.post('/vehicles', catalogController.createFleetVehicle);
router.put('/vehicles/:id', catalogController.updateFleetVehicle);
router.delete('/vehicles/:id', catalogController.deleteFleetVehicle);

router.get('/inventory', partnerController.getPartnerInventory);
router.post('/inventory', partnerController.createPartnerInventory);
router.delete('/inventory/:id', partnerController.deletePartnerInventory);

router.get('/bookings', partnerController.getPartnerBookings);
router.post('/verify-ticket', partnerController.verifyBoardingTicket);

module.exports = router;
