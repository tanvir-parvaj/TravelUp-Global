const express = require('express');
const router = express.Router();
const alertController = require('../controllers/alertController');
const { verifyToken, requireOpsManager } = require('../middleware/authMiddleware');

router.get('/', alertController.getActiveAlerts);
router.post('/broadcast', verifyToken, requireOpsManager, alertController.broadcastAlert);

module.exports = router;
