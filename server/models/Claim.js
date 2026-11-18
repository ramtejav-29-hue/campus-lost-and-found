const mongoose = require('mongoose');

const claimSchema = new mongoose.Schema({
  listingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', required: true, immutable: true },
  claimantId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  message: { type: String, required: true, trim: true, minlength: 20, maxlength: 1000 },
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'withdrawn'], default: 'pending', required: true },
  reviewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reviewNote: { type: String, trim: true, maxlength: 500, default: null },
  reviewedAt: { type: Date, default: null }
}, { timestamps: true, strict: 'throw' });

claimSchema.index({ listingId: 1, status: 1, createdAt: -1 });
claimSchema.index({ claimantId: 1, createdAt: -1 });
claimSchema.index({ reviewerId: 1, status: 1 });
claimSchema.index({ listingId: 1, claimantId: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });

module.exports = mongoose.model('Claim', claimSchema);
