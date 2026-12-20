const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const serverRoot = path.resolve(__dirname, '..', '..');
const rawDataDir = process.env.DATA_DIR || './data';
const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';
const jwtSecret = process.env.JWT_SECRET || 'seatsync_dev_secret_change_me';
const inviteCode = process.env.LIBRARIAN_INVITE_CODE || 'SEATSYNC-LIB';
const mongoUri = String(process.env.MONGO_URI || '').trim();
const rawStore = String(process.env.DATA_STORE || (mongoUri ? 'mongo' : 'json')).toLowerCase();
const dataStore = rawStore === 'mongo' ? 'mongo' : 'json';

if (dataStore === 'mongo' && !mongoUri) {
  throw new Error('DATA_STORE=mongo requires MONGO_URI (see server/.env.example)');
}

const env = {
  nodeEnv,
  isProduction,
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT || 5000),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  librarianInviteCode: inviteCode,
  autoReleaseIntervalMs: Number(process.env.AUTO_RELEASE_INTERVAL_MS || 60000),
  dataDir: path.isAbsolute(rawDataDir) ? rawDataDir : path.resolve(serverRoot, rawDataDir),
  // Persistence: Mongo when MONGO_URI is present, JSON files otherwise.
  dataStore,
  mongoUri,
  mongoDbName: process.env.MONGO_DB_NAME || 'seatsync',
  // Students sign in with their college email: <rollno>@COLLEGE_EMAIL_DOMAIN.
  collegeEmailDomain: String(process.env.COLLEGE_EMAIL_DOMAIN || 'college.ac.in')
    .trim()
    .toLowerCase()
    .replace(/^@/, ''),
  // Booking engine constant: every booking is normalised into 15-minute buckets.
  bucketMinutes: 15,
  defaultTimezone: process.env.DEFAULT_TIMEZONE || 'Asia/Kolkata',
  allowDemoSeed: process.env.SEED_DEMO === 'true' || !isProduction,
  trustProxy: process.env.TRUST_PROXY === 'true' || isProduction,
};

if (isProduction) {
  if (jwtSecret.length < 32 || /change_me|seatsync_dev_secret/i.test(jwtSecret)) {
    throw new Error('JWT_SECRET must be set to a random value of at least 32 characters');
  }
  if (inviteCode === 'SEATSYNC-LIB' || inviteCode.length < 8) {
    throw new Error('LIBRARIAN_INVITE_CODE must be changed to a unique value in production');
  }
  if (process.env.SEED_DEMO === 'true') {
    console.warn('[env] SEED_DEMO=true in production: demo accounts will be created');
  }
}

module.exports = env;
