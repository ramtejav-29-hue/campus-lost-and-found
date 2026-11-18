const bcrypt = require('bcryptjs');
const { randomBytes } = require('node:crypto');
const { getConfig } = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/database');
const User = require('../models/User');
const Listing = require('../models/Listing');

const samples = [
  ['notebook', 'Blue linen notebook', 'A blue cloth-bound ruled notebook with a small botanical pattern on the cover.', 'found', 'books_stationery', 'Quiet study area'],
  ['keys', 'Two silver keys', 'Two silver keys attached to a plain navy fabric loop.', 'lost', 'keys', 'Outdoor seating area'],
  ['headphones', 'Wireless headphones', 'Charcoal over-ear wireless headphones in a soft carrying pouch.', 'found', 'electronics', 'Common lounge'],
  ['card-holder', 'Green card holder', 'A small green card holder with a stitched edge. Keep identifying details private.', 'lost', 'id_cards', 'Campus walkway'],
  ['water-bottle', 'Terracotta water bottle', 'Reusable terracotta-colored water bottle with a silver lid.', 'found', 'water_bottles', 'Open courtyard'],
  ['tote', 'Canvas tote bag', 'Natural canvas tote with a simple blue geometric print.', 'lost', 'bags', 'Shared study area'],
  ['calculator', 'Scientific calculator', 'Black scientific calculator in a transparent protective case.', 'found', 'electronics', 'Study table'],
  ['scarf', 'Soft grey scarf', 'A soft grey knit scarf left folded on a chair.', 'lost', 'clothing_accessories', 'Indoor common area'],
  ['sports-bottle', 'Blue sports bottle', 'Navy reusable sports bottle with a flip-top cap.', 'found', 'sports', 'Outdoor recreation area'],
  ['folder', 'Yellow document folder', 'A yellow paper folder containing blank sample sheets only.', 'lost', 'books_stationery', 'Quiet seating area'],
  ['umbrella', 'Compact black umbrella', 'A compact black umbrella with a curved wooden-look handle.', 'found', 'other', 'Covered walkway'],
  ['gloves', 'Pair of red gloves', 'A pair of red fabric gloves with no identifying marks.', 'lost', 'clothing_accessories', 'Shared lounge']
];

async function seedListings() {
  if (process.env.NODE_ENV === 'production') throw new Error('Sample seeding is disabled in production.');
  const uri = getConfig().mongoUri;
  if (!uri) throw new Error('MONGODB_URI is required.');
  let remote = false;
  try { remote = !['localhost', '127.0.0.1', '::1'].includes(new URL(uri).hostname); } catch { throw new Error('MONGODB_URI is invalid.'); }
  if (remote && process.env.ALLOW_REMOTE_SEED !== 'true') throw new Error('Remote sample seeding is disabled by default. Set ALLOW_REMOTE_SEED=true only for a verified development database.');
  await connectDatabase(uri);
  try {
    await Promise.all([User.init(), Listing.init()]);
    const sampleEmail = 'sample-owner@campusconnect.invalid';
    let owner = await User.findOne({ email: sampleEmail });
    if (!owner) {
      const randomHash = await bcrypt.hash(randomBytes(48).toString('base64url'), 12);
      owner = await User.create({ fullName: 'CampusConnect Sample Owner', email: sampleEmail, passwordHash: randomHash, role: 'student' });
    }
    const now = Date.now();
    const records = await Promise.all(samples.map(([key, title, description, type, category, location], index) => Listing.findOneAndUpdate(
      { seedKey: `campusconnect-demo-${key}` },
      { $setOnInsert: {
        seedKey: `campusconnect-demo-${key}`, isSampleData: true, reporterId: owner._id,
        title, description, type, category, locationDescription: location,
        campusBuilding: 'OTHER', campusBuildingOther: 'Unspecified building',
        occurredAt: new Date(now - index * 86400000),
        status: index === 10 ? 'resolved' : (index === 11 ? 'removed' : 'open'),
        resolvedAt: index === 10 ? new Date(now - index * 86400000) : null
      } }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    )));
    return { insertedOrExistingSampleListings: records.length, openSampleListings: records.filter((item) => item.status === 'open').length };
  } finally {
    await disconnectDatabase();
  }
}

if (require.main === module) {
  seedListings().then((result) => process.stdout.write(`Seed complete: ${result.insertedOrExistingSampleListings} sample listings (${result.openSampleListings} open).\n`))
    .catch((error) => { process.stderr.write(`Seed failed: ${error.message}\n`); process.exitCode = 1; });
}

module.exports = { seedListings, samples };
