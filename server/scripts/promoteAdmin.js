const { connectDatabase, disconnectDatabase } = require('../config/database');
const { getConfig } = require('../config/env');
const User = require('../models/User');

async function promoteAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) throw new Error('Set ADMIN_EMAIL to the existing account to promote.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('ADMIN_EMAIL must be a valid email address.');
  const config = getConfig();
  await connectDatabase(config.mongoUri);
  try {
    const user = await User.findOne({ email });
    if (!user) throw new Error('No account matches ADMIN_EMAIL. Register that account first.');
    if (user.accountStatus !== 'active') throw new Error('Suspended accounts cannot be promoted.');
    user.role = 'admin';
    await user.save();
    process.stdout.write('Existing account promoted to admin.\n');
  } finally { await disconnectDatabase(); }
}

if (require.main === module) promoteAdmin().catch((error) => { process.stderr.write(`Admin setup failed: ${error.message}\n`); process.exitCode = 1; });
module.exports = { promoteAdmin };
