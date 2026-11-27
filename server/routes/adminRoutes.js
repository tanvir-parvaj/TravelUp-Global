const express = require('express');
const multer = require('multer');
const router = express.Router();
const adminController = require('../controllers/adminController');
const catalogController = require('../controllers/catalogController');
const {
    verifyToken,
    requireInternalStaff,
    requireSuperAdmin,
    requireCatalogStaff,
    requireBookingsStaff,
    requireOpsManager,
    requireFinance
} = require('../middleware/authMiddleware');

// Configure multer for in-memory Excel buffer parsing
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }
});

// 1. Role-tailored live KPI metrics
router.get('/metrics', verifyToken, requireInternalStaff, adminController.getMetrics);

// 2. Staff, Partner & Corporate RBAC Management (Super Admin only)
router.get('/staff', verifyToken, requireSuperAdmin, adminController.getStaffList);
router.post('/staff/invite', verifyToken, requireSuperAdmin, adminController.inviteOrAssignStaff);
router.patch('/staff/:id/role', verifyToken, requireSuperAdmin, adminController.updateStaffRole);
router.post('/staff/generate-code', verifyToken, requireSuperAdmin, adminController.generateInviteCode);
router.get('/staff/active-codes', verifyToken, requireSuperAdmin, adminController.getInviteCodes);
router.delete('/staff/code/:id', verifyToken, requireSuperAdmin, adminController.revokeInviteCode);
router.get('/audit-logs', verifyToken, requireSuperAdmin, adminController.getAuditLogs);

// 3. Vehicle & Route Management (Super Admin, Ops Manager, Catalog Editor)
router.get('/transit/routes', verifyToken, requireCatalogStaff, adminController.getTransitRoutes);
router.post('/transit/routes', verifyToken, requireCatalogStaff, adminController.createTransitRoute);
router.put('/transit/routes/:id', verifyToken, requireCatalogStaff, adminController.updateTransitRoute);
router.delete('/transit/routes/:id', verifyToken, requireCatalogStaff, adminController.deleteTransitRoute);
router.post('/transit/import-excel', verifyToken, requireCatalogStaff, upload.single('file'), adminController.importExcelRoutes);

// Operator verification from Admin Operations Center
router.patch('/operators/:id/status', verifyToken, requireOpsManager, catalogController.updateOperatorStatus);

// 4. Bookings & Operations (Super Admin, Ops Manager, Finance Officer, Support Agent)
router.get('/bookings', verifyToken, requireBookingsStaff, adminController.getAllBookings);
router.patch('/bookings/:id/status', verifyToken, requireOpsManager, adminController.updateBookingStatus);

// 5. Finance & Payments (Super Admin, Finance Officer)
router.get('/finance/transactions', verifyToken, requireFinance, adminController.getFinancialTransactions);

// 6. Tour Planner Inventory & Component Management
router.get('/inventory/components', verifyToken, requireInternalStaff, adminController.getInventoryComponents);
router.post('/inventory/components', verifyToken, requireCatalogStaff, adminController.createInventoryComponent);
router.delete('/inventory/components/:id', verifyToken, requireCatalogStaff, adminController.deleteInventoryComponent);

// 7. Tour Packages Studio & Management
router.get('/packages', verifyToken, requireInternalStaff, adminController.getAdminPackages);
router.post('/packages', verifyToken, requireCatalogStaff, adminController.createAdminPackage);
router.delete('/packages/:id', verifyToken, requireCatalogStaff, adminController.deleteAdminPackage);

module.exports = router;
