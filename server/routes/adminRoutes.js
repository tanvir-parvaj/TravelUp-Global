const express = require('express');
const multer = require('multer');
const router = express.Router();
const adminController = require('../controllers/adminController');
const adminOpsController = require('../controllers/adminOpsController');
const catalogController = require('../controllers/catalogController');
const { imageUpload, handleSingleImageUpload } = require('../controllers/uploadController');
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

// 1. Role-tailored live KPI metrics & Real SQL Analytics
router.get('/metrics', verifyToken, requireInternalStaff, adminController.getMetrics);
router.get('/analytics', verifyToken, requireInternalStaff, adminOpsController.getAnalytics);

// 2. Staff, Partner & Corporate RBAC Management (Super Admin only)
router.get('/staff', verifyToken, requireSuperAdmin, adminController.getStaffList);
router.post('/staff/invite', verifyToken, requireSuperAdmin, adminController.inviteOrAssignStaff);
router.patch('/staff/:id/role', verifyToken, requireSuperAdmin, adminController.updateStaffRole);
router.post('/staff/generate-code', verifyToken, requireSuperAdmin, adminController.generateInviteCode);
router.get('/staff/active-codes', verifyToken, requireSuperAdmin, adminController.getInviteCodes);
router.delete('/staff/code/:id', verifyToken, requireSuperAdmin, adminController.revokeInviteCode);
router.get('/audit-logs', verifyToken, requireSuperAdmin, adminController.getAuditLogs);

// 3. Vehicle, Route & Excel Fleet Management (Super Admin, Ops Manager, Catalog Editor)
router.get('/transit/routes', verifyToken, requireCatalogStaff, adminController.getTransitRoutes);
router.post('/transit/routes', verifyToken, requireCatalogStaff, adminController.createTransitRoute);
router.put('/transit/routes/:id', verifyToken, requireCatalogStaff, adminController.updateTransitRoute);
router.delete('/transit/routes/:id', verifyToken, requireCatalogStaff, adminController.deleteTransitRoute);
router.get('/transit/excel-template', verifyToken, requireCatalogStaff, adminController.downloadExcelTemplate);
router.post('/transit/import-excel', verifyToken, requireCatalogStaff, upload.single('file'), adminController.importExcelRoutes);

// Operator verification from Admin Operations Center
router.patch('/operators/:id/status', verifyToken, requireOpsManager, catalogController.updateOperatorStatus);

// 4. Unified Bookings & Multi-Channel Operations (Bookings, Custom Trips, Split-Bills, Corporate, Visas, Leads, Reviews, Alerts)
router.get('/bookings', verifyToken, requireBookingsStaff, adminController.getAllBookings);
router.patch('/bookings/:id/status', verifyToken, requireOpsManager, adminController.updateBookingStatus);

router.get('/operations/trips', verifyToken, requireBookingsStaff, adminOpsController.getCustomTrips);
router.patch('/operations/trips/:id', verifyToken, requireOpsManager, adminOpsController.updateCustomTripStatus);
router.get('/operations/split-bills', verifyToken, requireBookingsStaff, adminOpsController.getSplitBillsAdmin);
router.get('/operations/quotations', verifyToken, requireBookingsStaff, adminOpsController.getQuotationsAdmin);
router.patch('/operations/quotations/:id', verifyToken, requireFinance, adminOpsController.updateQuotationAdmin);
router.get('/operations/visas', verifyToken, requireBookingsStaff, adminOpsController.getVisasAdmin);
router.patch('/operations/visas/:id', verifyToken, requireOpsManager, adminOpsController.updateVisaStatus);
router.get('/operations/leads-reviews', verifyToken, requireBookingsStaff, adminOpsController.getLeadsAndReviews);
router.patch('/operations/leads/:id', verifyToken, requireBookingsStaff, adminOpsController.updateLeadStatus);
router.delete('/operations/reviews/:id', verifyToken, requireOpsManager, adminOpsController.deleteReview);
router.get('/operations/alerts', verifyToken, requireBookingsStaff, adminOpsController.getAllAlertsAdmin);
router.patch('/operations/alerts/:id/toggle', verifyToken, requireOpsManager, adminOpsController.toggleAlertStatus);

// 5. Finance & Payments Reconciliation (Super Admin, Finance Officer)
router.get('/finance/transactions', verifyToken, requireFinance, adminOpsController.getUnifiedFinance);
router.patch('/finance/:source/:id/payment', verifyToken, requireFinance, adminOpsController.markPaymentStatus);

// 6. Tour Planner Inventory & Component Management
router.get('/inventory/components', verifyToken, requireInternalStaff, adminController.getInventoryComponents);
router.post('/inventory/components', verifyToken, requireCatalogStaff, adminController.createInventoryComponent);
router.put('/inventory/components/:id', verifyToken, requireCatalogStaff, adminController.updateInventoryComponent);
router.patch('/inventory/components/:id/toggle', verifyToken, requireCatalogStaff, adminController.toggleInventoryComponent);
router.delete('/inventory/components/:id', verifyToken, requireCatalogStaff, adminController.deleteInventoryComponent);

// 7. Unified Master Resources CRUD (destinations, hotels, restaurants, foods, activities, attractions, guides, flights, transportation, addons, coupons)
router.get('/resources/:resource', verifyToken, requireInternalStaff, adminOpsController.listResource);
router.post('/resources/:resource', verifyToken, requireCatalogStaff, adminOpsController.createResource);
router.put('/resources/:resource/:id', verifyToken, requireCatalogStaff, adminOpsController.updateResource);
router.delete('/resources/:resource/:id', verifyToken, requireCatalogStaff, adminOpsController.deleteResource);

// 8. Tour Packages Studio & Management
router.get('/packages', verifyToken, requireInternalStaff, adminController.getAdminPackages);
router.post('/packages', verifyToken, requireCatalogStaff, adminController.createAdminPackage);
router.put('/packages/:id', verifyToken, requireCatalogStaff, adminController.updateAdminPackage);
router.patch('/packages/:id/toggle', verifyToken, requireCatalogStaff, adminController.toggleAdminPackage);
router.delete('/packages/:id', verifyToken, requireCatalogStaff, adminController.deleteAdminPackage);

// 9. Image Uploads, Bulk Multi-Select Delete, Demo Purge & Email Audit Logs
router.post('/upload', verifyToken, requireCatalogStaff, imageUpload.single('file'), handleSingleImageUpload);
router.post('/bulk-delete', verifyToken, requireCatalogStaff, adminOpsController.bulkDeleteRecords);
router.get('/demo-summary', verifyToken, requireInternalStaff, adminOpsController.getDemoSummary);
router.post('/demo-purge', verifyToken, requireSuperAdmin, adminOpsController.purgeDemoData);
router.get('/operations/email-logs', verifyToken, requireSuperAdmin, adminOpsController.getEmailLogsAdmin);

module.exports = router;
