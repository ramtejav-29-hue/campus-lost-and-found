const Listing = require('../models/Listing');
const Claim = require('../models/Claim');
const { AppError } = require('../middleware/errors');
const { parsePagination, pageMeta, assertQueryKeys } = require('../utils/pagination');
const { serializeListing } = require('./listingController');
const { serializeClaim } = require('./claimController');

async function userDashboard(req, res) {
  assertQueryKeys(req.query, ['page', 'limit']);
  const { page, limit, skip } = parsePagination(req.query);
  const userId = req.user._id;
  const owned = await Listing.find({ reporterId: userId }).select('_id');
  const ownedIds = owned.map((listing) => listing._id);
  const ownClaimsFilter = { claimantId: userId };
  const reviewFilter = { listingId: { $in: ownedIds }, status: 'pending' };
  const [listings, listingCount, claims, claimCount, claimsToReview, reviewCount,
    openListings, resolvedListings, pendingClaims, approvedClaims] = await Promise.all([
    Listing.find({ reporterId: userId }).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    Listing.countDocuments({ reporterId: userId }),
    Claim.find(ownClaimsFilter).populate('listingId', 'title').sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    Claim.countDocuments(ownClaimsFilter),
    Claim.find(reviewFilter).populate('listingId', 'title').sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    Claim.countDocuments(reviewFilter),
    Listing.countDocuments({ reporterId: userId, status: 'open' }),
    Listing.countDocuments({ reporterId: userId, status: 'resolved' }),
    Claim.countDocuments({ claimantId: userId, status: 'pending' }),
    Claim.countDocuments({ claimantId: userId, status: 'approved' })
  ]);
  res.json({
    listings: { items: listings.map((item) => serializeListing(item, userId)), pagination: pageMeta(page, limit, listingCount) },
    claims: { items: claims.map(serializeClaim), pagination: pageMeta(page, limit, claimCount) },
    claimsToReview: { items: claimsToReview.map(serializeClaim), pagination: pageMeta(page, limit, reviewCount) },
    summary: { openListings, resolvedListings, pendingClaims, approvedClaims }
  });
}

async function adminDashboard(_req, res) {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const [openListings, resolvedListings, removedListings, pendingClaims, listingCount, reportsThisMonth, recentListings] = await Promise.all([
    Listing.countDocuments({ status: 'open' }), Listing.countDocuments({ status: 'resolved' }), Listing.countDocuments({ status: 'removed' }),
    Claim.countDocuments({ status: 'pending' }), Listing.countDocuments(), Listing.countDocuments({ createdAt: { $gte: monthStart } }),
    Listing.find().sort({ createdAt: -1 }).limit(8).lean()
  ]);
  res.json({ summary: { openListings, resolvedListings, removedListings, pendingClaims, listingCount, reportsThisMonth }, recentActivity: recentListings.map((item) => serializeListing(item)) });
}

async function adminStatistics(req, res) {
  assertQueryKeys(req.query, ['from', 'to']);
  let range = {};
  if (req.query.from || req.query.to) {
    const from = req.query.from ? new Date(`${req.query.from}T00:00:00.000Z`) : new Date(0);
    const to = req.query.to ? new Date(`${req.query.to}T23:59:59.999Z`) : new Date();
    const validDate = (value) => !Number.isNaN(value.getTime());
    if ((req.query.from && (!/^\d{4}-\d{2}-\d{2}$/.test(req.query.from) || !validDate(from))) || (req.query.to && (!/^\d{4}-\d{2}-\d{2}$/.test(req.query.to) || !validDate(to))) || from > to) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Statistics dates must be valid UTC dates and from must not be after to.');
    }
    range = { createdAt: { $gte: from, $lte: to } };
  }
  const [byType, byStatus, byCategory, byClaimStatus] = await Promise.all([
    Listing.aggregate([{ $match: range }, { $group: { _id: '$type', count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Listing.aggregate([{ $match: range }, { $group: { _id: '$status', count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Listing.aggregate([{ $match: range }, { $group: { _id: '$category', count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Claim.aggregate([{ $match: range }, { $group: { _id: '$status', count: { $sum: 1 } } }, { $sort: { _id: 1 } }])
  ]);
  res.json({ listingsByType: byType, listingsByStatus: byStatus, listingsByCategory: byCategory, claimsByStatus: byClaimStatus });
}

module.exports = { userDashboard, adminDashboard, adminStatistics };
