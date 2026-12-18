const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const serverRoot = path.resolve(__dirname, '..', '..');
const rawDataDir = process.env.DATA_DIR || './data';

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  jwtSecret: process.env.JWT_SECRET || 'seatsync_dev_secret_change_me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  librarianInviteCode: process.env.LIBRARIAN_INVITE_CODE || 'SEATSYNC-LIB',
  autoReleaseIntervalMs: Number(process.env.AUTO_RELEASE_INTERVAL_MS || 60000),
  dataDir: path.isAbsolute(rawDataDir) ? rawDataDir : path.resolve(serverRoot, rawDataDir),
  // Booking engine constant: every booking is normalised into 15-minute buckets.
  bucketMinutes: 15,
};

if (env.nodeEnv === 'production' && env.jwtSecret === 'seatsync_dev_secret_change_me') {
  // Fail loud rather than shipping a known dev secret to production.
  throw new Error('JWT_SECRET must be set in production');
}

module.exports = env;
