const express = require('express');
const router = express.Router();
const tourPlannerController = require('../controllers/tourPlannerController');
const { verifyToken, optionalAuth, requireCatalogStaff } = require('../middleware/authMiddleware');

// 1. Live Inventory & Concurrency Endpoints (Public Read)
router.get('/inventory', tourPlannerController.getInventory);
router.get('/held-seats', tourPlannerController.getHeldSeats);

// 2. Save Itinerary / Booking & Retrieve Trips
router.post('/save-trip', optionalAuth, tourPlannerController.saveTrip);
router.get('/my-trips', verifyToken, tourPlannerController.getMyTrips);
router.get('/trip/:tripCode', tourPlannerController.getTripByCode);

// 3. Temporary 10-Minute Seat Hold
router.post('/hold-seat', optionalAuth, tourPlannerController.holdSeat);

// 4. Bangladesh Cascading Location Hierarchy (Public Read, Catalog Staff Write)
router.get('/locations/summary', tourPlannerController.getLocationSummary);
router.get('/locations/divisions', tourPlannerController.getDivisions);
router.get('/locations/districts', tourPlannerController.getDistricts);
router.get('/locations/upazilas', tourPlannerController.getUpazilas);
router.get('/locations/search', tourPlannerController.searchLocations);
router.post('/locations', verifyToken, requireCatalogStaff, tourPlannerController.createLocation);
router.put('/locations/:type/:id', verifyToken, requireCatalogStaff, tourPlannerController.updateLocation);
router.delete('/locations/:type/:id', verifyToken, requireCatalogStaff, tourPlannerController.deleteLocation);
router.patch('/locations/:type/:id/status', verifyToken, requireCatalogStaff, tourPlannerController.toggleLocationStatus);

// 5. Tour Destination Places (Public Read, Catalog Staff Write)
router.get('/destinations', tourPlannerController.getTourDestinations);
router.get('/destinations/places', tourPlannerController.getTourDestinations);
router.get('/destinations/search', tourPlannerController.searchTourDestinations);
router.post('/destinations', verifyToken, requireCatalogStaff, tourPlannerController.createTourDestination);
router.delete('/destinations/:id', verifyToken, requireCatalogStaff, tourPlannerController.deleteTourDestination);

module.exports = router;
