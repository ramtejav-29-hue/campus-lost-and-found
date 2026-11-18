const mongoose = require('mongoose');
const Claim = require('../models/Claim');
const Listing = require('../models/Listing');
const { AppError } = require('../middleware/errors');
const { parsePagination, pageMeta, assertQueryKeys } = require('../utils/pagination');

function serializeClaim(claim) {
  const record = claim.toObject ? claim.toObject() : claim;
  const listing = record.listingId && typeof record.listingId === 'object' ? record.listingId : null;
  return {
    id: String(record._id || record.id), listingId: String(listing?._id || record.listingId), claimantId: String(record.claimantId),
    ...(listing?.title ? { listingTitle: listing.title } : {}),
    message: record.message, status: record.status,
    reviewerId: record.reviewerId ? String(record.reviewerId) : null,
    reviewNote: record.reviewNote || null, reviewedAt: record.reviewedAt || null,
    createdAt: record.createdAt, updatedAt: record.updatedAt
  };
}

function validId(id) {
  if (!mongoose.isValidObjectId(id)) throw new AppError(404, 'NOT_FOUND', 'The requested claim was not found.');
}

async function submitClaim(req, res) {
  const listingId = req.params.listingId;
  if (!mongoose.isValidObjectId(listingId)) throw new AppError(404, 'NOT_FOUND', 'The requested listing was not found.');
  if (!req.body || Object.keys(req.body).some((key) => key !== 'message')) throw new AppError(422, 'VALIDATION_ERROR', 'Only a claim message is accepted.');
  const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';
  if (message.length < 20 || message.length > 1000) throw new AppError(422, 'VALIDATION_ERROR', 'Claim message must be between 20 and 1,000 characters.', [{ field: 'message', message: 'Claim message must be between 20 and 1,000 characters.' }]);
  async function createForOpenListing(session) {
    const options = session ? { returnDocument: 'after', session } : { returnDocument: 'after' };
    const listing = await Listing.findOneAndUpdate({ _id: listingId, type: 'found', status: 'open' }, { $inc: { workflowVersion: 1 } }, options);
    if (!listing) throw new AppError(404, 'NOT_FOUND', 'The requested open found listing was not found.');
    if (String(listing.reporterId) === String(req.user._id)) throw new AppError(409, 'OWN_LISTING_CLAIM', 'You cannot submit a claim on your own listing.');
    const record = { listingId: listing._id, claimantId: req.user._id, message };
    if (!session) return Claim.create(record);
    const [claim] = await Claim.create([record], { session });
    return claim;
  }
  let claim;
  const topologyType = mongoose.connection.client?.topology?.description?.type || '';
  const transactionsAvailable = /ReplicaSet|Sharded/.test(topologyType);
  if (!transactionsAvailable) {
    try {
      claim = await createForOpenListing(null);
      return res.status(201).json({ claim: serializeClaim(claim) });
    } catch (error) {
      if (error.code === 11000) throw new AppError(409, 'PENDING_CLAIM_EXISTS', 'You already have a pending claim for this listing.');
      throw error;
    }
  }
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => { claim = await createForOpenListing(session); });
    return res.status(201).json({ claim: serializeClaim(claim) });
  } catch (error) {
    if (error.code === 11000) throw new AppError(409, 'PENDING_CLAIM_EXISTS', 'You already have a pending claim for this listing.');
    const transactionUnsupported = error.code === 20 || /Transaction numbers are only allowed|transactions are not supported/i.test(error.message || '');
    if (transactionUnsupported) {
      try {
        claim = await createForOpenListing(null);
        return res.status(201).json({ claim: serializeClaim(claim) });
      } catch (fallbackError) {
        if (fallbackError.code === 11000) throw new AppError(409, 'PENDING_CLAIM_EXISTS', 'You already have a pending claim for this listing.');
        throw fallbackError;
      }
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

async function getClaim(req, res) {
  validId(req.params.claimId);
  const claim = await Claim.findById(req.params.claimId);
  if (!claim) throw new AppError(404, 'NOT_FOUND', 'The requested claim was not found.');
  const listing = await Listing.findById(claim.listingId).select('reporterId');
  const allowed = req.user.role === 'admin' || String(claim.claimantId) === String(req.user._id) || String(listing?.reporterId) === String(req.user._id);
  if (!allowed) throw new AppError(404, 'NOT_FOUND', 'The requested claim was not found.');
  res.json({ claim: serializeClaim(claim) });
}

async function reviewClaim(req, res) {
  validId(req.params.claimId);
  const status = req.body?.status;
  const reviewNote = req.body?.reviewNote;
  if (!req.body || Object.keys(req.body).some((key) => !['status', 'reviewNote'].includes(key)) || !['approved', 'rejected'].includes(status)) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Review status must be approved or rejected, with an optional review note.');
  }
  if (reviewNote !== undefined && (typeof reviewNote !== 'string' || reviewNote.trim().length > 500)) throw new AppError(422, 'VALIDATION_ERROR', 'Review note must be at most 500 characters.');
  const claim = await Claim.findById(req.params.claimId);
  if (!claim) throw new AppError(404, 'NOT_FOUND', 'The requested claim was not found.');
  const listing = await Listing.findById(claim.listingId);
  if (!listing || (req.user.role !== 'admin' && String(listing.reporterId) !== String(req.user._id))) throw new AppError(404, 'NOT_FOUND', 'The requested claim was not found.');
  if (claim.status !== 'pending') throw new AppError(409, 'CLAIM_ALREADY_REVIEWED', 'Only pending claims can be reviewed.');
  const now = new Date();
  if (status === 'rejected') {
    const updated = await Claim.findOneAndUpdate({ _id: claim._id, status: 'pending' }, {
      $set: { status, reviewerId: req.user._id, reviewNote: reviewNote?.trim() || null, reviewedAt: now }
    }, { returnDocument: 'after', runValidators: true });
    if (!updated) throw new AppError(409, 'CLAIM_ALREADY_REVIEWED', 'This claim has already been reviewed.');
    return res.json({ claim: serializeClaim(updated) });
  }
  const resolved = await Listing.findOneAndUpdate({ _id: listing._id, type: 'found', status: 'open' }, {
    $set: { status: 'resolved', resolvedAt: now, approvedClaimId: claim._id }
  }, { returnDocument: 'after' });
  if (!resolved) throw new AppError(409, 'LISTING_NOT_OPEN', 'The listing is no longer open and cannot accept an approved claim.');
  const updated = await Claim.findOneAndUpdate({ _id: claim._id, status: 'pending' }, {
    $set: { status, reviewerId: req.user._id, reviewNote: reviewNote?.trim() || null, reviewedAt: now }
  }, { returnDocument: 'after', runValidators: true });
  if (!updated) {
    await Listing.updateOne({ _id: listing._id, status: 'resolved', resolvedAt: now, approvedClaimId: claim._id }, { $set: { status: 'open', resolvedAt: null, approvedClaimId: null } });
    throw new AppError(409, 'CLAIM_ALREADY_REVIEWED', 'This claim has already been reviewed.');
  }
  res.json({ claim: serializeClaim(updated) });
}

async function withdrawClaim(req, res) {
  validId(req.params.claimId);
  const claim = await Claim.findOneAndUpdate({ _id: req.params.claimId, claimantId: req.user._id, status: 'pending' }, {
    $set: { status: 'withdrawn', reviewerId: null, reviewNote: null, reviewedAt: null }
  }, { returnDocument: 'after', runValidators: true });
  if (!claim) {
    const exists = await Claim.exists({ _id: req.params.claimId, claimantId: req.user._id });
    if (!exists) throw new AppError(404, 'NOT_FOUND', 'The requested claim was not found.');
    throw new AppError(409, 'CLAIM_ALREADY_REVIEWED', 'Only a pending claim can be withdrawn.');
  }
  res.json({ claim: serializeClaim(claim) });
}

async function adminSearchClaims(req, res) {
  assertQueryKeys(req.query, ['page', 'limit', 'status']);
  const { page, limit, skip } = parsePagination(req.query);
  const status = req.query.status;
  const allowed = ['pending', 'approved', 'rejected', 'withdrawn'];
  if (status !== undefined && status !== '' && !allowed.includes(status)) throw new AppError(422, 'VALIDATION_ERROR', 'Invalid claim status filter.');
  const filter = status ? { status } : {};
  const [items, totalItems] = await Promise.all([
    Claim.find(filter).populate('listingId', 'title').sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(), Claim.countDocuments(filter)
  ]);
  res.json({ items: items.map(serializeClaim), pagination: pageMeta(page, limit, totalItems) });
}

module.exports = { submitClaim, getClaim, reviewClaim, withdrawClaim, adminSearchClaims, serializeClaim };
