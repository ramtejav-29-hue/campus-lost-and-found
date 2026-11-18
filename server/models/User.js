const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  fullName: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 100
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    maxlength: 254,
    unique: true,
  },
  passwordHash: {
    type: String,
    required: true,
    select: false
  },
  role: {
    type: String,
    enum: ['student', 'admin'],
    default: 'student',
    required: true
  },
  accountStatus: {
    type: String,
    enum: ['active', 'suspended'],
    default: 'active',
    required: true
  },
  tokenVersion: {
    type: Number,
    default: 0,
    min: 0,
    validate: Number.isInteger,
    required: true
  }
}, {
  timestamps: true,
  strict: 'throw',
  toJSON: {
    transform(_document, returned) {
      delete returned.passwordHash;
      delete returned.tokenVersion;
      delete returned.__v;
      return returned;
    }
  }
});

userSchema.index({ role: 1, accountStatus: 1 });

module.exports = mongoose.model('User', userSchema);
