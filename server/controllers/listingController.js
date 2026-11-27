const Listing = require('../models/Listing');
const Claim = require('../models/Claim');
const { AppError } = require('../middleware/errors');
const { parsePagination, pageMeta, escapeRegex, assertQueryKeys } = require('../utils/pagination');
const { isValidBuilding } = require('../config/campusBuildings');
const imageStorage = require('../services/imageStorage');

const editableFields = ['title', 'description', 'category', 'locationDescription', 'campusBuilding', 'campusBuildingOther', 'occurredAt'];
const validTypes = ['lost', 'found'];

function serializeListing(listing, userId) {
  const record = listing.toObject ? listing.toObject() : listing;
  return {
    id: String(record._id || record.id), title: record.title, description: record.description,
    type: record.type, category: record.category, locationDescription: record.locationDescription,
    campusBuilding: record.campusBuilding, campusBuildingOther: record.campusBuildingOther || null,
    occurredAt: record.occurredAt, status: record.status, isSampleData: Boolean(record.isSampleData),
    imageUrl: record.image ? (record.image.url || `/uploads/${encodeURIComponent(record.image.storageKey)}`) : null,
    createdAt: record.createdAt, updatedAt: record.updatedAt,
    ...(userId ? { isOwner: String(record.reporterId) === String(userId) } : {})
  };
}

function validateFields(input, { creating = false } = {}) {
  const body = input || {};
  const unknown = Object.keys(body).filter((key) => ![...editableFields, ...(creating ? ['type'] : [])].includes(key));
  if (unknown.length) throw new AppError(422, 'VALIDATION_ERROR', 'Request contains unsupported fields.', unknown.map((field) => ({ field, message: 'This field is not allowed.' })));
  const value = { ...body };
  const errors = [];
  const checkText = (key, min, max, required) => {
    if (value[key] === undefined && !creating) return;
    if (typeof value[key] !== 'string') { if (required || value[key] !== undefined) errors.push({ field: key, message: 'Must be text.' }); return; }
    value[key] = value[key].trim();
    if ((required && value[key].length < min) || value[key].length > max) errors.push({ field: key, message: `Must be ${min} to ${max} characters.` });
  };
  checkText('title', 3, 120, creating);
  checkText('description', 10, 2000, creating);
  checkText('category', 1, 40, creating);
  checkText('locationDescription', 2, 160, creating);
  checkText('campusBuilding', 1, 100, creating);
  checkText('campusBuildingOther', 1, 100, false);
  if (creating && !validTypes.includes(value.type)) errors.push({ field: 'type', message: 'Must be lost or found.' });
  if (value.category !== undefined && !Listing.categories.includes(value.category)) errors.push({ field: 'category', message: 'Choose a supported category.' });
  if (value.campusBuilding !== undefined && !isValidBuilding(value.campusBuilding)) errors.push({ field: 'campusBuilding', message: 'Choose a configured campus building.' });
  if (value.campusBuilding === 'OTHER' && !value.campusBuildingOther) errors.push({ field: 'campusBuildingOther', message: 'Describe the building when OTHER is selected.' });
  if (value.campusBuilding !== undefined && value.campusBuilding !== 'OTHER') value.campusBuildingOther = null;
  if (value.occurredAt !== undefined || creating) {
    const date = new Date(value.occurredAt);
    if (!value.occurredAt || Number.isNaN(date.getTime()) || date > new Date(Date.now() + 86400000)) errors.push({ field: 'occurredAt', message: 'Enter a valid date no more than one day in the future.' });
    else value.occurredAt = date;
  }
  if (errors.length) throw new AppError(422, 'VALIDATION_ERROR', 'One or more fields are invalid.', errors);
  return value;
}

function parseEnum(query, key, values) {
  if (query[key] === undefined || query[key] === '') return undefined;
  if (typeof query[key] !== 'string' || !values.includes(query[key])) throw new AppError(422, 'VALIDATION_ERROR', `Invalid ${key} filter.`);
  return query[key];
}

function parseString(query, key, max = 100) {
  if (query[key] === undefined || query[key] === '') return undefined;
  if (typeof query[key] !== 'string' || query[key].trim().length > max) throw new AppError(422, 'VALIDATION_ERROR', `Invalid ${key} filter.`);
  return query[key].trim();
}

async function cleanupOldCloudinaryImage(image) {
  if (image?.storageProvider !== 'cloudinary') return;
  try {
    await imageStorage.destroyCloudinaryImage(image);
  } catch {
    // The listing update is already committed. Avoid exposing provider details or
    // reporting a failed update after the database has changed.
    console.error('Cloudinary image cleanup failed after a listing update.');
  }
}

function isOwnerOrAdmin(listing, user) {
  return user.role === 'admin' || String(listing.reporterId) === String(user._id);
}

function assertObjectId(id) {
  const mongoose = require('mongoose');
  if (!mongoose.isValidObjectId(id)) throw new AppError(404, 'NOT_FOUND', 'The requested listing was not found.');
}

async function searchListings(req, res) {
  assertQueryKeys(req.query, ['page', 'limit', 'keyword', 'location', 'type', 'category', 'campusBuilding']);
  const { page, limit, skip } = parsePagination(req.query);
  const filter = { status: 'open' };
  const type = parseEnum(req.query, 'type', validTypes);
  const category = parseEnum(req.query, 'category', Listing.categories);
  const building = parseString(req.query, 'campusBuilding', 100);
  if (building && !isValidBuilding(building)) throw new AppError(422, 'VALIDATION_ERROR', 'Invalid campusBuilding filter.');
  const keyword = parseString(req.query, 'keyword', 120);
  const location = parseString(req.query, 'location', 160);
  if (type) filter.type = type;
  if (category) filter.category = category;
  if (building) filter.campusBuilding = building;
  if (keyword) {
    const regex = new RegExp(escapeRegex(keyword), 'i');
    filter.$or = [{ title: regex }, { description: regex }, { locationDescription: regex }];
  }
  if (location) filter.locationDescription = new RegExp(escapeRegex(location), 'i');
  const [items, totalItems] = await Promise.all([
    Listing.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    Listing.countDocuments(filter)
  ]);
  res.json({ items: items.map((item) => serializeListing(item)), pagination: pageMeta(page, limit, totalItems) });
}

async function createListing(req, res) {
  const body = { ...req.body };
  if (body.campusBuilding === 'OTHER' && body.campusBuildingOther === undefined && listing.campusBuilding === 'OTHER') body.campusBuildingOther = listing.campusBuildingOther;
  if (typeof body.occurredAt === 'string') body.occurredAt = body.occurredAt;
  const values = validateFields(body, { creating: true });
  const image = await imageStorage.storeImage(req.file);
  try {
    const listing = await Listing.create({ ...values, reporterId: req.user._id, ...(image ? { image } : {}) });
    return res.status(201).json({ listing: serializeListing(listing, req.user._id) });
  } catch (error) {
    if (image) await imageStorage.cleanupNewUpload(image).catch(() => {});
    throw error;
  }
}

async function getListing(req, res) {
  assertObjectId(req.params.listingId);
  const listing = await Listing.findById(req.params.listingId);
  if (!listing || (listing.status !== 'open' && (!req.user || !isOwnerOrAdmin(listing, req.user)))) throw new AppError(404, 'NOT_FOUND', 'The requested listing was not found.');
  res.json({ listing: serializeListing(listing, req.user?._id) });
}

async function updateListing(req, res) {
  assertObjectId(req.params.listingId);
  const listing = await Listing.findById(req.params.listingId);
  if (!listing || !isOwnerOrAdmin(listing, req.user)) throw new AppError(404, 'NOT_FOUND', 'The requested listing was not found.');
  if (listing.status === 'removed') throw new AppError(409, 'INVALID_LISTING_STATE', 'Removed listings cannot be edited.');
  const body = { ...req.body };
  const removeImage = body.removeImage;
  delete body.removeImage;
  if (removeImage !== undefined && typeof removeImage !== 'boolean') throw new AppError(422, 'VALIDATION_ERROR', 'removeImage must be a boolean.');
  if (removeImage && req.file) throw new AppError(422, 'VALIDATION_ERROR', 'Choose either an image upload or removeImage=true.');
  const values = validateFields(body);
  const previousImage = listing.image?.toObject ? listing.image.toObject() : listing.image;
  const image = await imageStorage.storeImage(req.file);
  try {
    if (!Object.keys(values).length && !image && removeImage !== true) throw new AppError(422, 'VALIDATION_ERROR', 'Provide at least one field to update.');
    Object.assign(listing, values);
    if (image) listing.image = image;
    if (removeImage === true) listing.image = null;
    await listing.save();
    if ((image || removeImage === true) && previousImage?.storageProvider === 'cloudinary') await cleanupOldCloudinaryImage(previousImage);
    res.json({ listing: serializeListing(listing, req.user._id) });
  } catch (error) {
    if (image) await imageStorage.cleanupNewUpload(image).catch(() => {});
    throw error;
  }
}

async function changeListingStatus(listing, status, user) {
  if (!['open', 'resolved', 'removed'].includes(status)) throw new AppError(422, 'VALIDATION_ERROR', 'Invalid listing status.');
  if (status === listing.status) return listing;
  if (status === 'removed') {
    if (listing.status === 'removed') return listing;
    const removed = await Listing.findOneAndUpdate({ _id: listing._id, status: listing.status }, { $set: { status: 'removed' } }, { returnDocument: 'after' });
    if (removed) return removed;
    throw new AppError(409, 'INVALID_LISTING_STATE', 'The listing changed while it was being updated. Refresh and try again.');
  }
  if (status === 'resolved' && listing.status === 'open') {
    const resolvedAt = new Date();
    const resolved = await Listing.findOneAndUpdate({ _id: listing._id, status: 'open' }, { $set: { status: 'resolved', resolvedAt } }, { returnDocument: 'after' });
    if (resolved) return resolved;
    throw new AppError(409, 'INVALID_LISTING_STATE', 'The listing changed while it was being updated. Refresh and try again.');
  }
  if (status === 'open' && (listing.status === 'resolved' || (listing.status === 'removed' && user.role === 'admin'))) {
    if (listing.approvedClaimId || await Claim.exists({ listingId: listing._id, status: 'approved' })) throw new AppError(409, 'APPROVED_CLAIM_EXISTS', 'A listing with an approved claim cannot be reopened.');
    const reopened = await Listing.findOneAndUpdate({ _id: listing._id, status: listing.status, approvedClaimId: null }, { $set: { status: 'open', resolvedAt: null } }, { returnDocument: 'after' });
    if (reopened) return reopened;
    throw new AppError(409, 'INVALID_LISTING_STATE', 'The listing changed while it was being updated. Refresh and try again.');
  }
  throw new AppError(409, 'INVALID_LISTING_STATE', 'This listing status transition is not allowed.');
}

async function updateListingStatus(req, res) {
  assertObjectId(req.params.listingId);
  const listing = await Listing.findById(req.params.listingId);
  if (!listing || !isOwnerOrAdmin(listing, req.user)) throw new AppError(404, 'NOT_FOUND', 'The requested listing was not found.');
  if (!req.body || Object.keys(req.body).some((key) => key !== 'status') || typeof req.body.status !== 'string') throw new AppError(422, 'VALIDATION_ERROR', 'Provide only a valid status.');
  const updated = await changeListingStatus(listing, req.body.status, req.user);
  res.json({ listing: serializeListing(updated, req.user._id) });
}

async function removeListing(req, res) {
  assertObjectId(req.params.listingId);
  const listing = await Listing.findById(req.params.listingId);
  if (!listing || !isOwnerOrAdmin(listing, req.user)) throw new AppError(404, 'NOT_FOUND', 'The requested listing was not found.');
  const updated = await changeListingStatus(listing, 'removed', req.user);
  res.json({ listing: serializeListing(updated, req.user._id) });
}

async function adminSearchListings(req, res) {
  assertQueryKeys(req.query, ['page', 'limit', 'type', 'status', 'category', 'keyword']);
  const { page, limit, skip } = parsePagination(req.query);
  const filter = {};
  const type = parseEnum(req.query, 'type', validTypes);
  const status = parseEnum(req.query, 'status', ['open', 'resolved', 'removed']);
  const category = parseEnum(req.query, 'category', Listing.categories);
  const keyword = parseString(req.query, 'keyword', 120);
  if (type) filter.type = type;
  if (status) filter.status = status;
  if (category) filter.category = category;
  if (keyword) { const regex = new RegExp(escapeRegex(keyword), 'i'); filter.$or = [{ title: regex }, { description: regex }, { locationDescription: regex }]; }
  const [items, totalItems] = await Promise.all([
    Listing.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(), Listing.countDocuments(filter)
  ]);
  res.json({ items: items.map((item) => serializeListing(item, req.user._id)), pagination: pageMeta(page, limit, totalItems) });
}

async function adminUpdateListing(req, res) {
  assertObjectId(req.params.listingId);
  const listing = await Listing.findById(req.params.listingId);
  if (!listing) throw new AppError(404, 'NOT_FOUND', 'The requested listing was not found.');
  const body = { ...req.body };
  const removeImage = body.removeImage;
  delete body.removeImage;
  if (removeImage !== undefined && typeof removeImage !== 'boolean') throw new AppError(422, 'VALIDATION_ERROR', 'removeImage must be a boolean.');
  const { status, ...fields } = body;
  const values = validateFields(fields);
  const previousImage = listing.image?.toObject ? listing.image.toObject() : listing.image;
  if (Object.keys(values).length || removeImage === true) {
    Object.assign(listing, values);
    if (removeImage === true) listing.image = null;
    await listing.save();
    if (removeImage === true && previousImage?.storageProvider === 'cloudinary') await cleanupOldCloudinaryImage(previousImage);
  }
  const updated = status !== undefined ? await changeListingStatus(listing, status, req.user) : listing;
  res.json({ listing: serializeListing(updated, req.user._id) });
}

module.exports = { searchListings, createListing, getListing, updateListing, updateListingStatus, removeListing, adminSearchListings, adminUpdateListing, serializeListing, changeListingStatus };
