const express = require('express');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const { authenticate, optionalAuthenticate } = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');
const { requireCsrf } = require('../middleware/csrf');
const { requireAllowedOrigin } = require('../middleware/requestContext');
const { getConfig } = require('../config/env');
const { AppError } = require('../middleware/errors');
const listings = require('../controllers/listingController');
const claims = require('../controllers/claimController');
const dashboard = require('../controllers/dashboardController');
const { CAMPUS_BUILDINGS } = require('../config/campusBuildings');

const router = express.Router();
const config = getConfig();
const origins = config.clientOrigins;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadSizeBytes, files: 1 },
  fileFilter(_req, file, callback) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) return callback(new AppError(422, 'INVALID_UPLOAD', 'Upload must be a JPEG, PNG, or WebP image.'));
    callback(null, true);
  }
});
const writeRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: 'draft-8', legacyHeaders: false,
  handler(_req, _res, next) { next(new AppError(429, 'RATE_LIMITED', 'Too many changes were submitted. Please wait and try again.')); }
});
const write = [requireAllowedOrigin(origins), writeRateLimit, authenticate, requireCsrf];

router.get('/config/campus-buildings', (_req, res) => res.json({ items: CAMPUS_BUILDINGS }));
router.get('/listings', listings.searchListings);
router.post('/listings', ...write, upload.single('image'), listings.createListing);
router.get('/listings/:listingId', optionalAuthenticate, listings.getListing);
router.patch('/listings/:listingId', ...write, upload.single('image'), listings.updateListing);
router.delete('/listings/:listingId', ...write, listings.removeListing);
router.patch('/listings/:listingId/status', ...write, listings.updateListingStatus);
router.post('/listings/:listingId/claims', ...write, claims.submitClaim);
router.get('/claims/:claimId', authenticate, claims.getClaim);
router.patch('/claims/:claimId/review', ...write, claims.reviewClaim);
router.patch('/claims/:claimId/withdraw', ...write, claims.withdrawClaim);

router.get('/users/me/dashboard', authenticate, dashboard.userDashboard);
router.get('/admin/dashboard', authenticate, authorize('admin'), dashboard.adminDashboard);
router.get('/admin/statistics', authenticate, authorize('admin'), dashboard.adminStatistics);
router.get('/admin/listings', authenticate, authorize('admin'), listings.adminSearchListings);
router.patch('/admin/listings/:listingId', ...write, authorize('admin'), listings.adminUpdateListing);
router.get('/admin/claims', authenticate, authorize('admin'), claims.adminSearchClaims);

module.exports = router;
