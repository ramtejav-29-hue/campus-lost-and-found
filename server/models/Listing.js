const mongoose = require('mongoose');

const categories = ['electronics', 'id_cards', 'books_stationery', 'bags', 'clothing_accessories', 'keys', 'water_bottles', 'sports', 'other'];

const imageSchema = new mongoose.Schema({
  storageKey: { type: String, required: true, maxlength: 100 },
  storageProvider: { type: String, enum: ['local', 'cloudinary'], default: 'local', required: true },
  url: { type: String, default: null, maxlength: 2048 },
  mimeType: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp'], required: true },
  sizeBytes: { type: Number, min: 1, max: 5 * 1024 * 1024, required: true }
}, { _id: false, strict: 'throw' });

const listingSchema = new mongoose.Schema({
  reporterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
  description: { type: String, required: true, trim: true, minlength: 10, maxlength: 2000 },
  type: { type: String, enum: ['lost', 'found'], required: true, immutable: true },
  category: { type: String, enum: categories, required: true },
  locationDescription: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  campusBuilding: { type: String, required: true, trim: true, maxlength: 100 },
  campusBuildingOther: { type: String, trim: true, maxlength: 100, default: null },
  occurredAt: { type: Date, required: true, validate: { validator: (date) => date <= new Date(Date.now() + 24 * 60 * 60 * 1000), message: 'Date cannot be more than one day in the future.' } },
  image: { type: imageSchema, default: null },
  status: { type: String, enum: ['open', 'resolved', 'removed'], default: 'open', required: true },
  resolvedAt: { type: Date, default: null },
  approvedClaimId: { type: mongoose.Schema.Types.ObjectId, ref: 'Claim', default: null, select: false },
  workflowVersion: { type: Number, default: 0, min: 0, select: false },
  isSampleData: { type: Boolean, default: false, required: true },
  seedKey: { type: String, select: false }
}, { timestamps: true, strict: 'throw' });

listingSchema.index({ status: 1, type: 1, createdAt: -1 });
listingSchema.index({ status: 1, category: 1, campusBuilding: 1, createdAt: -1 });
listingSchema.index({ reporterId: 1, createdAt: -1 });
listingSchema.index({ status: 1, locationDescription: 1 });
listingSchema.index({ title: 'text', description: 'text', locationDescription: 'text' });
listingSchema.index({ seedKey: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Listing', listingSchema);
module.exports.categories = categories;
