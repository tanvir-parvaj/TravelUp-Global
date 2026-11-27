const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { verifyToken, requireInternalStaff } = require('../middleware/authMiddleware');

router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/pin-login', authController.pinLogin);
router.post('/forgot-password', authController.forgotPassword);
router.post('/reset-password', authController.resetPassword);

router.get('/profile', verifyToken, authController.getProfile);
router.put('/profile', verifyToken, authController.updateProfile);
router.post('/change-password', verifyToken, authController.changePassword);
router.put('/pin', verifyToken, requireInternalStaff, authController.setSecurityPin);
router.post('/logout-all', verifyToken, authController.logoutAll);

module.exports = router;
